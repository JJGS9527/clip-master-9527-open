import { previewLog } from '@kb/preview-engine'
import type { Project } from '@kb/project-schema'
import { create } from 'zustand'

/**
 * 全局撤销 / 重做。
 *
 * ## 为什么是快照式而不是命令式
 *
 * editor store 有 120 多个 action，全都是**不可变更新**（`{ ...project, ... }`）。
 * 这意味着「上一版工程」本身就是一个还活着的对象，把它的引用存进栈里几乎不花内存
 * （结构共享：没被改动的时间线 / 片段 / 素材数组都是同一份）。
 * 命令式历史（记录逆操作）要为每个 action 写一个 undo 分支，120 个 action 就是 120 处
 * 可能写错的地方，而且跨 store 的调用（分镜排版、AI 工具、画布出图都会 `addAssets`）
 * 根本拦不住 —— 漏一个就是历史与实际状态不一致，比没有撤销更糟。
 *
 * ## 零侵入的接入方式
 *
 * 不改那 120 个 action，而是订阅 store：只要 `project` 的引用变了，就把**变更前**的快照
 * 压栈。于是任何改了工程的路径（包括子 store 和 AI 工具绕过来的）都自动进历史。
 *
 * action 侧只需要（可选地）做两件事：
 * - `markHistory('移动片段', { coalesceKey })` —— 给这一步起个名字，顺手声明连续操作合并；
 * - `skipNextHistory()` —— 声明「这次工程变更不是用户编辑」（代理回写、转写结果回填）。
 *
 * 没声明也不会丢历史，只是标签退化成「编辑」。这是刻意的取舍：宁可标签不精确，
 * 也不能因为漏标而丢掉一步撤销。
 */

/** 参与撤销的状态。选中态和播放头一起回滚，否则撤销后选中的是一个已经不存在的片段。 */
export type HistorySnapshot = {
  project: Project
  playheads: Record<string, number>
  selectedClipId: string | null
  selectedClipIds: string[]
  selectedTrackId: string | null
  selectedAssetId: string | null
  /**
   * 选中的转场（载体片段 + 哪一端）。
   *
   * 结构类型而不是从 preview-engine 导 `TransitionSlot`：这个模块只依赖
   * project-schema，为一个两字段的对象引入新的包依赖不值当。
   *
   * 为什么必须回滚：它和 `selectedClipId` 是互斥的两种选中态（store 的 `set` 包装
   * 专门收口这件事），但原来不在快照里。于是「加转场 → 撤销」之后，选中的转场
   * 指向一个已经不存在的交接点 —— 属性面板还在显示它的参数，改参数改不到任何东西，
   * 按 Del 删的是一条幽灵。
   */
  selectedTransition: { clipId: string; edge: string } | null
  /**
   * 关键帧曲线窗口正在编辑哪条参数轨道。
   *
   * 同上：它记着 `{clipId, key}`，撤销掉那个片段或那条参数轨道之后仍然指着旧 id，
   * 曲线面板的焦点悬空（显示一条空曲线，拖点没反应）。
   */
  focusedParamTrack: { clipId: string; key: string } | null
}

export type HistoryHost = {
  /** 读当前快照 */
  snapshot: () => HistorySnapshot
  /** 把快照写回 store。实现里必须绕开会重置播放头 / 选中的 setProject。 */
  apply: (snapshot: HistorySnapshot) => void
  /** 订阅「工程变了」，回调参数是变更**之前**的快照 */
  onProjectChange: (listener: (before: HistorySnapshot) => void) => () => void
}

type Entry = {
  label: string
  snapshot: HistorySnapshot
  /** 记录时刻（performance.now()），合并窗口用 */
  at: number
  /** 同键且在窗口内的连续操作合并成一步（拖滑块、连续按方向键） */
  coalesceKey?: string
  /** 记录时鼠标按着的那一次按下的序号（见 pointerSeq）；不是在拖动中记的为 undefined */
  gesture?: number
}

// ---------------------------------------------------------------------------
// 手势边界：鼠标按着期间的连续变更算同一次拖动
// ---------------------------------------------------------------------------

/**
 * 鼠标（主指针）是否按着、这是第几次按下。
 *
 * 合并原来只看时间（600ms 窗口）：拖动中停顿超过 600ms 再接着拖，一次拖动被拆成好几步撤销；
 * 600ms 内对同一个滑块松手再拖一次，两次拖动又被并成一步。按下 / 松开才是「一次拖动」真正的边界。
 */
let pointerHeld = false
let pointerSeq = 0
if (typeof window !== 'undefined') {
  const release = (): void => {
    pointerHeld = false
  }
  window.addEventListener(
    'pointerdown',
    (event) => {
      if (!event.isPrimary) return
      pointerHeld = true
      pointerSeq += 1
    },
    true
  )
  window.addEventListener('pointerup', release, true)
  window.addEventListener('pointercancel', release, true)
  window.addEventListener('blur', release)
  // 在窗口外松开时收不到 pointerup：下一次移动发现没有键按着就收掉，免得「按着」一直挂着
  window.addEventListener(
    'pointermove',
    (event) => {
      if (pointerHeld && event.buttons === 0) pointerHeld = false
    },
    { capture: true, passive: true }
  )
}

/** 鼠标按着时返回这一次按下的序号，没按着返回 undefined（面板自己的撤销栈判断「同一次拖动」用） */
export function currentPointerGesture(): number | undefined {
  return pointerHeld ? pointerSeq : undefined
}

/** 用户亲手操作的事件类型：正在派发这些事件时发生的工程变更，算用户自己做的 */
const USER_INPUT_EVENTS = new Set([
  'pointerdown',
  'pointerup',
  'pointermove',
  'mousedown',
  'mouseup',
  'mousemove',
  'click',
  'dblclick',
  'contextmenu',
  'keydown',
  'keyup',
  'input',
  'change',
  'beforeinput',
  'paste',
  'cut',
  'wheel',
  'drop',
  'dragend',
  'touchstart',
  'touchmove',
  'touchend'
])

/**
 * 当前是不是正在处理一次用户输入（浏览器在派发事件期间把它放在 window.event 上）。
 * 只认真实输入（isTrusted），脚本里 dispatchEvent 出来的不算。
 */
function currentUserEvent(): Event | null {
  if (typeof window === 'undefined') return null
  const event = (window as unknown as { event?: Event }).event
  return event && event.isTrusted && USER_INPUT_EVENTS.has(event.type) ? event : null
}

/** 正在处理一次真实的用户输入（鼠标 / 键盘 / 输入框…）。剪辑前先出效果图的试剪期间，store 用它把用户的操作改到真实工程上 */
export function isUserInputNow(): boolean {
  return currentUserEvent() !== null
}

/**
 * 历史容量。
 *
 * 快照是结构共享的引用，单步增量通常只有几 KB；200 步在长时间剪辑里够用，
 * 内存也可控。真正的大头是 `asset.transcript`（整份 ASR 结果），但它同样是
 * 共享引用 —— 只有改过转写的那几步才会各自持有一份。
 */
const HISTORY_MAX = 200

/** 默认合并窗口：连续拖动滑块每帧都在 set，600ms 内算同一次操作。 */
const DEFAULT_COALESCE_MS = 600

/** markHistory 的标签在多久内有效。超时说明那次调用没改工程（空操作），标签不该串到下一次。 */
const LABEL_TTL_MS = 1500

const DEFAULT_LABEL = '编辑'

let host: HistoryHost | null = null
let unsubscribe: (() => void) | null = null

let past: Entry[] = []
let future: Entry[] = []

/** 正在应用历史快照：此时的 project 变化不能再进历史，否则撤销会自我嵌套。 */
let applying = false
/** 下一次工程变更不记历史（后台回写用） */
let skipNext = false

let pendingLabel: string | null = null
let pendingLabelAt = 0
let pendingCoalesceKey: string | undefined
let pendingCoalesceMs = DEFAULT_COALESCE_MS

/** 分组深度：组内多次 set 只算一步（定格画面、复合片段、分镜排版都是多步 set） */
let groupDepth = 0
let groupLabel = DEFAULT_LABEL
let groupRecorded = false
/**
 * 开组那一刻正在派发的用户事件（点「添加字幕」的那次 click）。组内来自**同一个事件**的变更属于这一组；
 * 来自别的用户事件的（AI 工具 await 期间用户自己拖了一下）不属于，见 record 里「分组外的用户编辑」。
 */
let groupEvent: Event | null = null

type HistoryUiState = {
  canUndo: boolean
  canRedo: boolean
  /** 下一次撤销会撤掉什么（菜单里显示成「撤销 移动片段」） */
  undoLabel: string
  redoLabel: string
  depth: number
}

/** 给界面用的只读投影。历史本体是模块内的数组，不放进 store（避免每步都做引用比较）。 */
export const useHistory = create<HistoryUiState>(() => ({
  canUndo: false,
  canRedo: false,
  undoLabel: '',
  redoLabel: '',
  depth: 0
}))

function notify(): void {
  const top = past[past.length - 1]
  const next = future[future.length - 1]
  useHistory.setState({
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    undoLabel: top?.label ?? '',
    redoLabel: next?.label ?? '',
    depth: past.length
  })
}

/**
 * 给下一次工程变更起个名字。
 *
 * @param label 用户能看懂的动作名，会出现在「撤销 xxx」里
 * @param options.coalesceKey 同键的连续操作合并成一步。拖滑块务必传（否则一次拖动能塞满整个历史栈）
 * @param options.coalesceMs 合并窗口，默认 600ms
 */
export function markHistory(
  label: string,
  options?: { coalesceKey?: string; coalesceMs?: number }
): void {
  pendingLabel = label
  pendingLabelAt = performance.now()
  pendingCoalesceKey = options?.coalesceKey
  pendingCoalesceMs = options?.coalesceMs ?? DEFAULT_COALESCE_MS
  /**
   * 同步块结束就作废这个标注。
   *
   * 绝大多数 action 都是「先 markHistory，再校验参数」的写法（找不到片段、轨道锁定、
   * 值没变…都会早退）。早退时标注没人消费，而残留的 `coalesceKey` 在合并窗口内
   * 会把**下一次完全无关的变更**合并进上一条历史里 —— 那不只是标签串了，
   * 是实实在在少一步撤销。
   *
   * 用微任务而不是 TTL：一个 action 的 set 一定在同一个同步块内完成，
   * 微任务排在它之后、排在下一个用户动作之前，边界正好。
   * （LABEL_TTL_MS 仍然保留，兜住「跨 await 才 set」这种少见写法。）
   */
  queueMicrotask(() => {
    if (pendingLabel !== label) return
    pendingLabel = null
    pendingCoalesceKey = undefined
    pendingCoalesceMs = DEFAULT_COALESCE_MS
  })
}

/**
 * 声明「接下来这次工程变更不是用户编辑」。
 *
 * 用在后台回写上：预览代理路径、ASR 转写结果、启动时补轨。
 * 这些东西进了历史栈，用户按一次 Ctrl+Z 撤销掉的会是一个他压根没做过的动作。
 *
 * ## 标记会在同步块结束时自动作废
 *
 * 和 `markHistory` 用的是同一套自愈机制，理由也一样：调用点普遍是
 * 「先置标记，再校验 / 判断要不要真的改」的写法，而早退时标记就没人消费了。
 * 一个悬空的标记会把用户**下一次真实编辑**从历史里吃掉 —— 那是最难查的一类丢历史：
 * 现象是「我刚拖完一刀，Ctrl+Z 却跳回了更早的状态」，而且要复现得先做一次那个早退动作。
 *
 * 实测有两个调用点就是这样（修这个机制之前）：
 * - `setActiveTimeline`：已经在这条时间线上时不 set，标记留着；
 * - `enterCompound`：找不到片段 / 不是复合片段 / 已经在里面，三个早退全都不 set。
 *
 * 用微任务而不是超时：一个 action 的所有 `set` 一定在同一个同步块内完成，
 * 微任务排在它之后、排在下一个用户动作之前，边界正好。
 * 跨 await 才回写的异步路径不能靠它 —— 那种情况要在真正 set 之前再调一次。
 */
export function skipNextHistory(): void {
  armSkipNext('skipNextHistory')
}

function armSkipNext(source: string): void {
  skipNext = true
  queueMicrotask(() => {
    if (!skipNext) return
    skipNext = false
    // 没人消费说明调用点早退了。这不是错误（早退本身是对的），但要能看见，
    // 否则「为什么这个标记有时不起作用」永远查不清
    previewLog.count('history.skipExpired')
    previewLog.debug('history', '「非用户编辑」标记没有被消费，已自动作废', {
      来源: source,
      说明: '调用点置了标记但这一轮没有真的改动工程（提前 return 了）。标记不作废会吃掉用户的下一次编辑'
    })
  })
}

/** 开一个历史分组：组内所有工程变更合并成一步。必须与 endHistoryGroup 配对（用 try/finally）。 */
export function beginHistoryGroup(label: string): void {
  if (groupDepth === 0) {
    groupLabel = label
    groupRecorded = false
    groupEvent = currentUserEvent()
  }
  groupDepth += 1
}

export function endHistoryGroup(): void {
  groupDepth = Math.max(0, groupDepth - 1)
  if (groupDepth === 0) {
    groupLabel = DEFAULT_LABEL
    groupRecorded = false
    groupEvent = null
  }
}

/**
 * 暂时跳出当前分组，返回「回到分组里」的函数（必须配对调用，用 try/finally）。
 *
 * 给软件教程录屏用：AI 工具 编排工具 整个是一组「AI · …」，可录屏时软件在自己演示操作，
 * 演示里按一下 Ctrl+Z 应该只撤上一步演示动作 —— 还在组里的话会把整个工具（连演示时间线一起）撤掉。
 * 跳出期间每个演示动作自己开组算一步；回到组里后，后面的改动另记一步（还是这个工具的标签）。
 */
export function suspendHistoryGroup(): () => void {
  const saved = { depth: groupDepth, label: groupLabel, event: groupEvent }
  groupDepth = 0
  groupLabel = DEFAULT_LABEL
  groupRecorded = false
  groupEvent = null
  let done = false
  return () => {
    if (done) return
    done = true
    groupDepth = saved.depth
    groupLabel = saved.depth ? saved.label : DEFAULT_LABEL
    groupRecorded = false
    groupEvent = saved.depth ? saved.event : null
  }
}

/** 同步版分组糖。异步多步操作请用 beginHistoryGroup / endHistoryGroup。 */
export function historyGroup<T>(label: string, run: () => T): T {
  beginHistoryGroup(label)
  try {
    return run()
  } finally {
    endHistoryGroup()
  }
}

/**
 * 「这一个 action 算一步」的最省事写法：在 action 开头调一次即可。
 *
 * 原理：一个同步 action 里的多次 `set` 全在同一个同步块内完成，而微任务一定排在
 * 同步块之后 —— 所以到微任务跑的时候，这个 action 的所有 set 都已经记完（且只记了一条）。
 * 适用于「内部还会调别的 action」的组合动作（添加字幕会先建字幕轨、复合片段会先建时间线）。
 *
 * 跨 await 的异步动作不能用它（微任务会在第一个 await 之前就关组），请用
 * beginHistoryGroup / endHistoryGroup 手动配对。
 */
export function historyStep(label: string): void {
  beginHistoryGroup(label)
  queueMicrotask(endHistoryGroup)
}
/**
 * 拷一份撤销 / 重做栈，返回的函数把它原样放回去。
 *
 * 给「剪辑前先出效果图」用：试剪时把 store 的工程临时换成试剪副本、跑完再换回来，
 * 这两次换引用都会被订阅记成一步撤销（还会清空重做栈）。换回来以后用它把栈恢复成换之前的样子，
 * 用户的撤销历史就像什么都没发生过。
 */
export function stashHistory(): () => void {
  const savedPast = past.slice()
  const savedFuture = future.slice()
  return () => {
    past = savedPast
    future = savedFuture
    notify()
  }
}

/**
 * 剪辑前先出效果图的一次试剪调用期间（store 里临时是试剪工程，界面和用户操作对着「真实这一侧」）：
 * 撤销栈就是真实工程的那份。
 * - store 里工程的变化（换进试剪工程、工具改试剪副本、换回）一律不记；
 * - 用户在真实这一侧的编辑由 store 调 recordRealSideEdit 记成一步；
 * - 用户的撤销 / 重做（键盘、按钮）作用在真实这一侧；不在用户输入里发起的（MCP、菜单 IPC、AI 工具）这几秒里拒绝，
 *   因为它们读写的是 store 里的试剪工程。
 * 返回结束函数（必须配对调用，用 try/finally）。2026-12-01
 */
let realSideHeld = false
/** 上一次记进真实撤销栈的那次用户输入事件 */
let realSideEvent: Event | null = null
export function holdHistoryForRealSide(): () => void {
  realSideHeld = true
  realSideEvent = null
  let done = false
  return () => {
    if (done) return
    done = true
    realSideHeld = false
    realSideEvent = null
  }
}

/** 试剪调用期间用户在真实这一侧改了工程：记一步（before 是改之前真实这一侧的快照） */
export function recordRealSideEdit(before: HistorySnapshot): void {
  if (!realSideHeld || applying) return
  // 同一个输入事件里的多次写入（添加字幕先建轨再加字幕这类组合动作）只算一步，和分组的规矩一样
  const event = currentUserEvent()
  if (event && event === realSideEvent) return
  realSideEvent = event
  recordSingle(before)
  previewLog.debug('history', '试剪期间用户在真实这一侧的编辑记一步', { 栈深: past.length })
}

/** 试剪调用期间、不是用户亲手发起的撤销 / 重做：拒绝 */
function heldOutsideUser(kind: '撤销' | '重做'): HistoryResult | null {
  if (!realSideHeld || currentUserEvent()) return null
  previewLog.debug('history', `${kind}：AI 正在试剪，非用户输入发起的${kind}先不做`, {})
  return { ok: false, message: `AI 正在试剪（剪辑前先出效果图），过几秒再${kind}` }
}

/**
 * 清空历史。
 *
 * 换了一份完全不同的工程（打开存档、新建）之后，旧工程的快照没有任何意义 ——
 * 留着只会让用户按一次撤销就跳回上一个工程，那是数据丢失级别的意外。
 * 同时吞掉这一次切换本身。
 */
/**
 * @param swallowNext 是否连带吞掉紧随其后的那次工程变更。
 *   打开/新建工程时要吞（那次 `set` 就是切换本身）；但如果调用点**之后没有** set，
 *   这个标记就会一直挂着，把用户的第一次真实编辑吃掉 —— 那才是最难查的丢历史。
 */
export function resetHistory(reason: string, swallowNext = true): void {
  const had = past.length + future.length
  past = []
  future = []
  // 走同一套自动作废：调用点之后没有 set 时，标记不会一直挂着吃掉用户的第一次编辑
  if (swallowNext) armSkipNext(`resetHistory:${reason}`)
  else skipNext = false
  pendingLabel = null
  groupDepth = 0
  groupRecorded = false
  groupEvent = null
  notify()
  if (had) previewLog.info('history', `历史已清空：${reason}`, { 原有步数: had, 吞掉下一次变更: swallowNext })
}

/**
 * 后台回写的派生数据（代理路径、ASR 转写、镜头切分、素材理解…）同步进历史里的每一份快照。
 *
 * ## 为什么
 *
 * 这些数据住在 `project` 里，而撤销是整份快照回滚。回写走 skipNextHistory 不占步数没错，
 * 但历史栈里**更早的快照里没有它**：用户导入素材后马上开始剪（ASR 要跑几十秒），转写回来以后
 * 撤销一步 —— 回到的那份快照还没有转写，于是转写凭空消失，字幕 / AI 粗剪 / 查重全都没了数据，
 * 只能重跑一遍 ASR；代理路径同理（预览退回原片，要等代理队列再回写一次）。
 *
 * 派生数据只取决于素材文件本身（和用户的编辑无关），所以「把它补进每一份还有这个素材的快照」是对的：
 * 撤销 / 重做只回滚用户的编辑，后台算出来的东西留着。
 *
 * @param transform 对一份工程打补丁；不需要改就原样返回同一个引用（快照里没有这个素材的就是这样）
 */
export function rebaseHistory(reason: string, transform: (project: Project) => Project): void {
  if (!past.length && !future.length) return
  // 相邻快照可能共用同一个 project 引用：每个引用只算一次，补完后仍然共用
  const memo = new Map<Project, Project>()
  rebaseEntries(reason, memo, transform)
  const changed = new Map<Project, Project>()
  for (const [from, to] of memo) if (from !== to) changed.set(from, to)
  if (!changed.size) return
  // 「已保存」基准（projectFile 的 savedRef）多半就是历史里的某一份快照：跟着换成补过的那份，
  // 否则撤销回保存点时引用对不上，明明没改却显示「未保存」
  for (const listener of rebaseListeners) {
    try {
      listener(changed)
    } catch (error) {
      previewLog.error('history', '历史补数据的监听回调出错', error, { reason })
    }
  }
}

const rebaseListeners = new Set<(map: ReadonlyMap<Project, Project>) => void>()

/** 订阅「历史快照被补了数据」：拿到 旧工程引用 → 补过的引用 的对照表 */
export function onHistoryRebase(listener: (map: ReadonlyMap<Project, Project>) => void): () => void {
  rebaseListeners.add(listener)
  return () => rebaseListeners.delete(listener)
}

function rebaseEntries(reason: string, memo: Map<Project, Project>, transform: (project: Project) => Project): void {
  let touched = 0
  for (const list of [past, future]) {
    for (const entry of list) {
      const from = entry.snapshot.project
      let next = memo.get(from)
      if (!next) {
        next = transform(from)
        memo.set(from, next)
      }
      if (next !== from) {
        entry.snapshot = { ...entry.snapshot, project: next }
        touched += 1
      }
    }
  }
  if (touched) {
    previewLog.count('history.rebased')
    previewLog.debug('history', `后台数据已补进历史快照：${reason}`, { 快照数: touched, 可撤销: past.length, 可重做: future.length })
  }
}

/** 把一次变更记成独立的一步（带标签 / 合并），分组外的普通路径和「分组期间用户自己的编辑」共用 */
function recordSingle(before: HistorySnapshot): void {
  const now = performance.now()
  const labelFresh = pendingLabel !== null && now - pendingLabelAt <= LABEL_TTL_MS
  const label = labelFresh ? (pendingLabel as string) : DEFAULT_LABEL
  const coalesceKey = labelFresh ? pendingCoalesceKey : undefined
  const coalesceMs = labelFresh ? pendingCoalesceMs : DEFAULT_COALESCE_MS
  pendingLabel = null
  pendingCoalesceKey = undefined
  pendingCoalesceMs = DEFAULT_COALESCE_MS

  const top = past[past.length - 1]
  const gesture = pointerHeld ? pointerSeq : undefined
  if (top && coalesceKey && top.coalesceKey === coalesceKey) {
    /**
     * 同一次拖动（鼠标一直按着）里的变更不受 600ms 窗口限制：拖到一半停下来想一想再接着拖，仍是一步。
     * 反过来，鼠标按着、但栈顶那步是**上一次**按下时记的：这是新的一次拖动，不并进去。
     * 鼠标没按着（键盘连按、松手后才到的 change 事件）照旧按时间窗口合并。
     */
    const sameDrag = gesture !== undefined && top.gesture === gesture
    const otherDrag = gesture !== undefined && top.gesture !== undefined && top.gesture !== gesture
    if (!otherDrag && (sameDrag || now - top.at <= coalesceMs)) {
      // 合并：保留更早的那个快照，撤销一次直接回到整段连续操作之前
      top.at = now
      if (gesture !== undefined) top.gesture = gesture
      future = []
      notify()
      return
    }
  }

  past.push({ label, snapshot: before, at: now, coalesceKey, gesture })
  trim()
  // 有新编辑就没有「重做」可言了
  if (future.length) {
    previewLog.debug('history', '有新编辑，重做栈作废', { 作废步数: future.length })
    future = []
  }
  notify()
}

function record(before: HistorySnapshot): void {
  if (applying) return
  // 试剪调用期间 store 里的工程变化都是试剪副本 / 换引用，不进真实的撤销栈（见 holdHistoryForRealSide）
  if (realSideHeld) return
  if (skipNext) {
    skipNext = false
    previewLog.debug('history', '本次工程变更按「非用户编辑」跳过', {})
    return
  }

  if (groupDepth > 0) {
    /**
     * 分组开着，但这次变更是用户在**别的**输入事件里亲手做的。
     *
     * 典型场景：AI 工具 / 插件命令在 await（联网、抽帧、等确认）期间分组一直开着，用户这时在时间线上拖了一刀。
     * 原来组内一律只记第一次：用户这一刀被吞进「AI · xxx」那一步 —— 撤销 AI 会连带撤掉用户的手动编辑，
     * 而用户这一刀本身撤销不了。
     *
     * 现在：用户这一下单独记一步，分组后面的改动另起一步（同一个标签）。历史仍然是一条直线，
     * 每一步撤销都回到它之前的真实状态，谁的改动都不会被别人的撤销连带。
     */
    const userEvent = currentUserEvent()
    if (userEvent && userEvent !== groupEvent) {
      recordSingle(before)
      groupRecorded = false
      previewLog.count('history.userEditInGroup')
      previewLog.debug('history', `分组「${groupLabel}」进行中用户手动编辑，单独记一步`, { 事件: userEvent.type, 栈深: past.length })
      return
    }
    if (groupRecorded) return
    groupRecorded = true
    past.push({ label: groupLabel, snapshot: before, at: performance.now() })
    trim()
    future = []
    notify()
    previewLog.debug('history', `记一步（分组）：${groupLabel}`, { 栈深: past.length })
    return
  }

  recordSingle(before)
}

function trim(): void {
  if (past.length > HISTORY_MAX) {
    const dropped = past.length - HISTORY_MAX
    past.splice(0, dropped)
    previewLog.count('history.trimmed')
  }
}

function applySnapshot(snapshot: HistorySnapshot): void {
  if (!host) return
  applying = true
  try {
    host.apply(snapshot)
  } finally {
    // 同步 set 一定在 apply 内部完成，这里解锁是安全的
    applying = false
  }
}

export type HistoryResult = { ok: boolean; message: string }

/**
 * 正在拖动、而且栈顶那步就是这次拖动记的：这时撤销没有意义 ——
 * 下一个 pointermove 会以拖动起点为基准把改动原样再做一遍，还顺手把刚撤出来的重做作废。
 */
function draggingTopEntry(): boolean {
  const top = past[past.length - 1]
  return Boolean(pointerHeld && top && top.gesture !== undefined && top.gesture === pointerSeq)
}

/**
 * 撤销 / 重做发生在一个还开着的分组（AI 工具 / 插件命令在 await 中）期间：
 * 组内「已经记过一步」的标记必须清掉，否则这一组后面的改动一步都不记，而且重做栈也不会作废 ——
 * 之后点重做会恢复到撤销那一刻的快照，把 AI 后来的改动整个覆盖掉。
 */
function afterHistoryJump(kind: '撤销' | '重做'): void {
  if (groupDepth <= 0) return
  groupRecorded = false
  previewLog.count('history.jumpInGroup')
  previewLog.info('history', `分组「${groupLabel}」进行中${kind}，这一组后面的改动另记一步`, { 栈深: past.length })
}

export function undo(): HistoryResult {
  if (!host) return { ok: false, message: '历史系统未就绪' }
  const held = heldOutsideUser('撤销')
  if (held) return held
  if (draggingTopEntry()) {
    previewLog.debug('history', '撤销：正在拖动，等松手', {})
    return { ok: false, message: '正在拖动，松开鼠标后再撤销' }
  }
  const entry = past.pop()
  if (!entry) {
    previewLog.debug('history', '撤销：已经在最早状态', {})
    return { ok: false, message: '没有可撤销的操作' }
  }
  future.push({ label: entry.label, snapshot: host.snapshot(), at: performance.now() })
  applySnapshot(entry.snapshot)
  afterHistoryJump('撤销')
  notify()
  previewLog.info('history', `撤销：${entry.label}`, { 剩余可撤销: past.length, 可重做: future.length })
  previewLog.count('history.undo')
  return { ok: true, message: `已撤销「${entry.label}」` }
}

export function redo(): HistoryResult {
  if (!host) return { ok: false, message: '历史系统未就绪' }
  const held = heldOutsideUser('重做')
  if (held) return held
  const entry = future.pop()
  if (!entry) {
    previewLog.debug('history', '重做：已经在最新状态', {})
    return { ok: false, message: '没有可重做的操作' }
  }
  past.push({ label: entry.label, snapshot: host.snapshot(), at: performance.now() })
  applySnapshot(entry.snapshot)
  afterHistoryJump('重做')
  notify()
  previewLog.info('history', `重做：${entry.label}`, { 可撤销: past.length, 剩余可重做: future.length })
  previewLog.count('history.redo')
  return { ok: true, message: `已重做「${entry.label}」` }
}

/** 由 store.ts 在创建 store 之后调用一次。重复调用会先解开上一次的订阅。 */
export function installHistory(next: HistoryHost): void {
  unsubscribe?.()
  host = next
  past = []
  future = []
  notify()
  unsubscribe = next.onProjectChange(record)
  previewLog.info('history', '撤销/重做已接入 editor store', { 容量: HISTORY_MAX })
}

/** 诊断报告用：当前历史概况。 */
export function historyDiagnostics(): Record<string, unknown> {
  return {
    可撤销: past.length,
    可重做: future.length,
    最近几步: past.slice(-8).map((item) => item.label),
    容量: HISTORY_MAX,
    分组: groupDepth > 0 ? `「${groupLabel}」进行中（深度 ${groupDepth}，${groupRecorded ? '已记' : '未记'}）` : '无',
    鼠标按着: pointerHeld
  }
}
