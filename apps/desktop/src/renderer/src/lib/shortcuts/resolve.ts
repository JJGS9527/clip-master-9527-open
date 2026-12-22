/**
 * 一次按键该不该触发命令、触发哪条。纯函数：焦点环境由分发器从 DOM 量好传进来，自检在 Node 里直接跑。
 *
 * 判定顺序（前面的先拦）：
 * 1. 别人已经处理过（defaultPrevented）、输入法正在组字、只按了修饰键 → 不管；
 * 2. 正在录制快捷键、有弹窗开着 → 不管（弹窗有自己的按键）；
 * 3. 输入框里的 Ctrl+A → 只全选这个输入框的文字（原生菜单的全选加速器被注销了，见 main/editMenu.ts）；
 * 4. 没绑命令的键 → 不管；
 * 5. 焦点在输入框 / 下拉框 / 可编辑区里：只放行标了 inInput、并且带 Ctrl / Alt（或是 F 键）的 ——
 *    打字用的键（字母、空格、退格、方向键）在输入框里永远是打字；
 * 6. 焦点在滑块上：方向键 / Home / End / PgUp / PgDn 归滑块；
 * 7. 焦点在用 Tab 走到的按钮上：Space / Enter 是「按下这个按钮」（键盘用户的基本操作）；
 *    用鼠标点过的按钮不算 —— 点完「分割」再按空格，要的是播放，而不是再分割一次；
 * 8. 剪辑命令（scope = editor）在自带按键的窗口里（AI 对话 / 画布 / 动效设计…）不生效；
 * 9. 长按自动重复：只有标了 repeat 的命令（逐帧步进、缩放）连续触发，其余吞掉不执行。
 */
import { buildKeymap, commandById, type CommandDef, type KeyOverrides } from './commands'
import { chordFromEvent, type KeyLike } from './keys'

export type KeyEventLike = KeyLike & {
  repeat?: boolean
  isComposing?: boolean
  keyCode?: number
  defaultPrevented?: boolean
}

export type FocusEnv = {
  /** 焦点所在的输入控件：text = 输入框 / 文本域 / 下拉框 / 可编辑区；range = 滑块；null = 不是输入控件 */
  field: 'text' | 'range' | null
  /** 焦点在自带按键的窗口里（AI 对话 / 画布 / 音乐 / 故事板 / 动效设计 / 手绘动画 / 封面，含浮窗） */
  local: boolean
  /** 有弹窗开着 */
  modal: boolean
  /** 焦点在用键盘（Tab）走到的按钮 / 复选框这类控件上 */
  keyboardControl: boolean
  /** 正在录制快捷键 */
  recording: boolean
}

export type Resolution =
  | { kind: 'run'; id: string; chord: string; command: CommandDef }
  /** 输入框里的 Ctrl+A：全选这个输入框 */
  | { kind: 'selectField'; chord: string }
  /** 是快捷键，但这次不执行（长按的自动重复）：拦掉默认行为，免得空格去滚动面板 */
  | { kind: 'swallow'; id: string; chord: string; reason: string }
  | { kind: 'skip'; reason: string; chord?: string }

/** 滑块自己用的键 */
const RANGE_KEYS = new Set(['Left', 'Right', 'Up', 'Down', 'Home', 'End', 'PageUp', 'PageDown'])
/** 按钮的「按下」键 */
const ACTIVATE_KEYS = new Set(['Space', 'Enter'])

/** 输入框里也能触发的键位：带 Ctrl / Alt，或者是 F 键。Shift+字母是打大写，不算 */
export function firesInField(chord: string): boolean {
  const parts = chord.split('+')
  const key = parts[parts.length - 1]
  if (/^F\d+$/.test(key)) return true
  return parts.includes('Ctrl') || parts.includes('Alt')
}

export function resolveShortcut(event: KeyEventLike, env: FocusEnv, keymap: ReadonlyMap<string, string>): Resolution {
  if (event.defaultPrevented) return { kind: 'skip', reason: '已被面板自己处理' }
  if (event.isComposing || event.keyCode === 229) return { kind: 'skip', reason: '输入法组字中' }
  const chord = chordFromEvent(event)
  if (!chord) return { kind: 'skip', reason: '只按了修饰键或认不出的键' }
  if (env.recording) return { kind: 'skip', reason: '正在录制快捷键', chord }
  if (env.modal) return { kind: 'skip', reason: '弹窗开着', chord }
  if (env.field === 'text' && chord === 'Ctrl+A') return { kind: 'selectField', chord }
  const id = keymap.get(chord)
  const command = id ? commandById(id) : undefined
  if (!id || !command) return { kind: 'skip', reason: '没有绑定命令', chord }
  if (env.field === 'text' && !(command.inInput && firesInField(chord))) {
    return { kind: 'skip', reason: '焦点在输入框里', chord }
  }
  if (env.field === 'range' && RANGE_KEYS.has(chord)) return { kind: 'skip', reason: '方向键归滑块', chord }
  if (env.keyboardControl && ACTIVATE_KEYS.has(chord)) return { kind: 'skip', reason: '键盘焦点在按钮上', chord }
  if (command.scope === 'editor' && env.local) return { kind: 'skip', reason: '焦点在自带按键的窗口里', chord }
  if (event.repeat && !command.repeat) return { kind: 'swallow', id, chord, reason: '长按不重复触发' }
  return { kind: 'run', id, chord, command }
}

/** 按 overrides 的引用缓存键位表：每次按键都现建一张没必要，改键之后引用会变 */
export function createKeymapCache(): (overrides: KeyOverrides) => ReturnType<typeof buildKeymap> {
  let last: KeyOverrides | null = null
  let built: ReturnType<typeof buildKeymap> = { map: new Map(), conflicts: [] }
  return (overrides) => {
    if (overrides !== last) {
      built = buildKeymap(overrides)
      last = overrides
    }
    return built
  }
}
