/**
 * 快捷键运行层：window 上唯一的全局 keydown → 键位表 → 命令处理函数。
 *
 * - 命令「做什么」由各处登记（bindCommands）：剪辑命令在 editorCommands.ts，开窗口这类要用 App 里
 *   布局句柄的在 App.tsx。菜单项也走 runCommand，键盘和菜单永远是同一段代码；
 * - 键位「是什么」由 commands.ts 的默认值 + 用户改过的（shortcutStore）决定，菜单 / 按钮上的提示文字
 *   用 shortcutLabel / withShortcut 现取，改键之后处处一致。
 *
 * 挂在 **冒泡阶段** 的 window 上：钢琴卷帘、手绘动画、封面编辑这些自带按键的面板先处理、
 * 处理了就 stopPropagation / preventDefault，这里不会再执行一遍。
 */
import { useShortcuts } from '../../store/shortcutStore'
import { uiAction, uiFail, uiWarn } from '../uiLog'
import { bindingsOf, commandById, type KeyOverrides } from './commands'
import { formatChord } from './keys'
import { createKeymapCache, resolveShortcut, type FocusEnv } from './resolve'

export type ShortcutContext = {
  /** 键盘触发时的原始事件；从菜单 / 按钮触发时没有 */
  event?: KeyboardEvent
  /** 用户现在在哪：拿着焦点的元素；焦点落在 body 上时退回最后点过的元素（见 anchorOf） */
  target: HTMLElement | null
  /** 触发的键位（规范串） */
  chord?: string
}

/**
 * 返回 false = 这次不归我（不拦浏览器默认行为、不记日志）：
 * 比如选中了文字时的 Ctrl+C 要让浏览器去复制文字，已经是选择工具时的 Esc 留给别人。
 */
export type CommandHandler = (ctx: ShortcutContext) => boolean | void

/** 同一条命令可以被登记多次（StrictMode 下 effect 会挂两遍），后登记的生效，撤掉后退回前一个 */
const handlers = new Map<string, CommandHandler[]>()

export function bindCommands(map: Record<string, CommandHandler>): () => void {
  const entries = Object.entries(map)
  for (const [id, handler] of entries) {
    if (!commandById(id)) uiWarn('shortcut', '登记了命令目录里没有的命令', { 命令: id })
    handlers.set(id, [...(handlers.get(id) ?? []), handler])
  }
  return () => {
    for (const [id, handler] of entries) {
      const list = (handlers.get(id) ?? []).filter((item) => item !== handler)
      if (list.length) handlers.set(id, list)
      else handlers.delete(id)
    }
  }
}

export function hasCommandHandler(id: string): boolean {
  return Boolean(handlers.get(id)?.length)
}

/**
 * 命令闸门：返回 false 的命令不执行（当成处理过，不让浏览器接着做默认行为）。
 * 快捷工作流跑一批时用它锁住编辑：只放行播放、定位、看时间线这几类（见 lib/quickFlow/bridge.ts）。
 */
let commandGate: ((id: string) => boolean) | null = null
export function setCommandGate(gate: ((id: string) => boolean) | null): void {
  commandGate = gate
}

/** 执行一条命令。返回 true = 处理了 */
export function runCommand(id: string, ctx?: Partial<ShortcutContext>): boolean {
  if (commandGate && !commandGate(id)) {
    uiWarn('shortcut', '快捷工作流正在跑，编辑操作暂时锁住了（可以在横幅上点「暂停」）', { 命令: id })
    return true
  }
  const list = handlers.get(id)
  const handler = list?.[list.length - 1]
  if (!handler) {
    uiWarn('shortcut', '命令还没有处理函数（对应的面板没挂上？）', { 命令: id })
    return false
  }
  const target = ctx?.target ?? anchorOf(asElement(typeof document === 'undefined' ? null : document.activeElement))
  try {
    return handler({ event: ctx?.event, chord: ctx?.chord, target }) !== false
  } catch (error) {
    // 处理函数抛错也算「处理过」：不然浏览器会接着执行默认行为（空格滚动面板之类），错上加错
    uiFail('shortcut', `命令执行失败：${commandById(id)?.label ?? id}`, error, { 命令: id })
    return true
  }
}

const keymapOf = createKeymapCache()
let reportedConflicts: KeyOverrides | null = null

function keymap(): ReadonlyMap<string, string> {
  const overrides = useShortcuts.getState().overrides
  const built = keymapOf(overrides)
  if (built.conflicts.length && reportedConflicts !== overrides) {
    reportedConflicts = overrides
    // 只有手改存档才会出现（界面改键时冲突已经让用户选过了）：先到先得，记一笔
    uiWarn('shortcut', '存档里有重复的键位，按命令目录顺序先到先得', { 冲突: built.conflicts })
  }
  return built.map
}

/** 一条命令现在真正生效的键位（被目录里靠前的命令抢走的不算） */
export function effectiveBindings(id: string, overrides: KeyOverrides = useShortcuts.getState().overrides): string[] {
  const map = keymapOf(overrides).map
  return bindingsOf(id, overrides).filter((chord) => map.get(chord) === id)
}

/** 菜单右侧显示的键位：第一个生效的键位；没绑键返回 '' */
export function shortcutLabel(id: string, overrides?: KeyOverrides): string {
  const first = effectiveBindings(id, overrides)[0]
  return first ? formatChord(first) : ''
}

/** 按钮提示：「标题（S / Ctrl+K）」。没绑键原样返回标题 */
export function withShortcut(title: string, id: string, overrides?: KeyOverrides): string {
  const all = effectiveBindings(id, overrides).map(formatChord)
  return all.length ? `${title}（${all.join(' / ')}）` : title
}

// ── 焦点环境 ──

const MODAL_SELECTOR =
  '.music-dialog__backdrop, .export-dialog-backdrop, .api-dialog-backdrop, .startup-backdrop, [aria-modal="true"]'
/** 自带按键的窗口：停靠的面板在 App.renderPanel 里标 data-shortcuts="local"，浮窗统一是 .agent-float */
const LOCAL_SELECTOR = '[data-shortcuts="local"], .agent-float'
/** 不是用来打字的 input */
const NON_TEXT_INPUTS = new Set(['checkbox', 'radio', 'button', 'submit', 'reset', 'color', 'file', 'image', 'range'])
const CONTROL_ROLES = new Set([
  'button',
  'checkbox',
  'radio',
  'switch',
  'tab',
  'menuitem',
  'menuitemcheckbox',
  'menuitemradio',
  'option',
  'link'
])

/**
 * 最近一次是不是用 Tab 移动的焦点。
 * 鼠标一按下就清掉：用鼠标点过的按钮，空格应该是「播放」而不是「再按一次这个按钮」。
 */
let keyboardNavigated = false
/**
 * 最近一次鼠标按下的元素。点的是不可聚焦的地方（对话里的一段文字、预览画面）时焦点落回 body，
 * 只看焦点就分不出「用户在哪个面板里」—— 这时按最后点过的地方算：点了 AI 对话里的字再按 Delete，
 * 不该删掉时间线上的片段；在对话里按 Ctrl+A 也该只选这段对话。
 */
let lastPointerTarget: HTMLElement | null = null

/** 「用户现在在哪」：真有焦点就是焦点元素，焦点在 body 上就退回最后点过的元素 */
function anchorOf(target: HTMLElement | null): HTMLElement | null {
  const idle = !target || target === document.body || target === document.documentElement
  if (idle && lastPointerTarget?.isConnected) return lastPointerTarget
  return target
}

function fieldKind(el: HTMLElement | null): FocusEnv['field'] {
  if (!el) return null
  if (el.isContentEditable) return 'text'
  const tag = el.tagName
  if (tag === 'TEXTAREA' || tag === 'SELECT') return 'text'
  if (tag === 'INPUT') {
    const type = (el as HTMLInputElement).type
    if (type === 'range') return 'range'
    return NON_TEXT_INPUTS.has(type) ? null : 'text'
  }
  return null
}

/**
 * 焦点是不是用 Tab 走过来的。给自己处理 Space 的 role="button" 卡片用：
 * 键盘走到的 → 空格 = 按下它；鼠标点过的 → 空格留给全局的「播放 / 暂停」。
 */
export function focusCameFromKeyboard(): boolean {
  return keyboardNavigated
}

function isActivatable(el: HTMLElement | null): boolean {
  if (!el) return false
  const tag = el.tagName
  if (tag === 'BUTTON' || tag === 'SUMMARY' || (tag === 'A' && el.hasAttribute('href'))) return true
  if (tag === 'INPUT') return NON_TEXT_INPUTS.has((el as HTMLInputElement).type)
  return CONTROL_ROLES.has(el.getAttribute('role') ?? '')
}

/**
 * focused：真正拿着焦点的元素（判断「是不是在输入框里打字」只能看它）；
 * anchor：用户现在在哪个面板（见 anchorOf，判断「是不是自带按键的窗口」看它）。
 */
function focusEnv(focused: HTMLElement | null, anchor: HTMLElement | null): FocusEnv {
  return {
    field: fieldKind(focused),
    local: Boolean(anchor?.closest(LOCAL_SELECTOR)),
    modal: Boolean(document.querySelector(MODAL_SELECTOR)),
    keyboardControl: keyboardNavigated && isActivatable(focused),
    recording: useShortcuts.getState().recording !== null
  }
}

function asElement(target: EventTarget | null): HTMLElement | null {
  return target instanceof HTMLElement ? target : null
}

/** 输入框里的 Ctrl+A：只全选这个输入框 */
function selectFieldText(el: HTMLElement | null): void {
  if (!el) return
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    el.select()
    return
  }
  // 可编辑区：selectAll 在焦点所在的可编辑根里执行，不会选到外面去
  if (el.isContentEditable) document.execCommand('selectAll')
}

/** 全局 keydown 的入口。返回 true = 当成快捷键处理掉了 */
export function handleShortcutKey(event: KeyboardEvent): boolean {
  const focused = asElement(event.target)
  const target = anchorOf(focused)
  const result = resolveShortcut(event, focusEnv(focused, target), keymap())
  if (result.kind === 'skip') return false
  if (result.kind === 'swallow') {
    event.preventDefault()
    return true
  }
  if (result.kind === 'selectField') {
    event.preventDefault()
    selectFieldText(focused)
    return true
  }
  const handled = runCommand(result.id, { event, target, chord: result.chord })
  if (!handled) return false
  event.preventDefault()
  uiAction('shortcut', `${formatChord(result.chord)} ${result.command.label}`, { 命令: result.id })
  return true
}

/** 挂上全局分发器。返回卸载函数（App 的 effect 里用） */
export function installShortcutDispatcher(): () => void {
  const onKey = (event: KeyboardEvent): void => {
    handleShortcutKey(event)
  }
  // 捕获阶段只记「是不是在用 Tab 走焦点」，不拦任何东西
  const onKeyCapture = (event: KeyboardEvent): void => {
    if (event.key === 'Tab') keyboardNavigated = true
  }
  const onPointer = (event: PointerEvent): void => {
    keyboardNavigated = false
    lastPointerTarget = asElement(event.target)
  }
  window.addEventListener('keydown', onKey)
  window.addEventListener('keydown', onKeyCapture, true)
  window.addEventListener('pointerdown', onPointer, true)
  return () => {
    window.removeEventListener('keydown', onKey)
    window.removeEventListener('keydown', onKeyCapture, true)
    window.removeEventListener('pointerdown', onPointer, true)
  }
}
