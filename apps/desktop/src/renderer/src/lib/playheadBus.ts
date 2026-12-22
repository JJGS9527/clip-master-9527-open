/**
 * 播放头广播。
 *
 * 为什么要有这个东西 —— 这是「时间线预览卡」的根因所在。
 *
 * 改造前：预览引擎的时钟每推进一帧就调 `useEditor.setPlayhead(frame)`，于是 30fps 播放时
 * 每秒发生 30 次：
 *   1. zustand set → trackedSet 包装层把整个 state 的一百多个键逐个比一遍；
 *   2. 通知所有订阅者 → Timeline（一千多行、要把全部轨道/片段/波形/标记重新构建 vdom）、
 *      TransportBar、Inspector、KeyframePanel 全部重渲染；
 *   3. 播放头元素用 `left` 定位 → 每帧触发 layout（回流），而不是只走合成器。
 * 主线程被 React 提交和回流占满，剩给「解码 + Canvas 合成」的预算就没了，画面自然掉帧。
 *
 * 参考项目（OpenChatCut / videoeditor 都基于 Remotion Player）的做法是：
 * 播放头**不进 React 状态**，用 ref 直接改 `transform: translate3d()`（只走 GPU 合成，
 * 不触发 layout），并且把高频事件合并成「每个动画帧最多画一次」。
 *
 * 这里就是那套机制：
 * - 引擎时钟只往这个总线发帧号，不写 store；
 * - 需要显示播放头的组件订阅总线，命令式改 transform，自身不重渲染；
 * - store 只在暂停、跳转、以及播放期间低频（4Hz）同步，供那些真的需要「当前帧」的
 *   业务逻辑（加标记、分割、AI 工具）读取。
 */

type PlayheadListener = (timelineId: string, frame: number) => void

const frames = new Map<string, number>()
const listeners = new Set<PlayheadListener>()

/** 广播新的播放头位置。同一帧重复广播会被忽略。 */
export function publishPlayhead(timelineId: string, frame: number): void {
  const next = Math.max(0, Math.round(frame))
  if (frames.get(timelineId) === next) return
  frames.set(timelineId, next)
  for (const listener of listeners) {
    try {
      listener(timelineId, next)
    } catch {
      // 一个订阅者画崩了不能连带停掉播放（这里在 rAF 热路径上，不做日志）
    }
  }
}

/**
 * 读当前播放头。
 *
 * 播放期间这个值比 store 更新（store 是 4Hz 同步的），所以「在播放头加标记」
 * 「在播放头分割」这类操作必须走这里，否则会落在几十毫秒前的位置上。
 */
export function livePlayhead(timelineId: string, fallback = 0): number {
  return frames.get(timelineId) ?? fallback
}

export function subscribePlayhead(listener: PlayheadListener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/**
 * 换工程时清空。**必须调**，否则上一份工程的播放头会漏进新工程。
 *
 * `frames` 是模块级的，跨工程存活。而 store 的 `playheads` 在 `setProject` 里是整表清零的，
 * 两者立刻分叉，于是出现这一类问题：
 * - `livePlayhead()` 返回上个工程的帧号（比如 500），而新工程只有 100 帧 →
 *   起播点越界，`clock.play()` 的 `frame >= maxFrame` 判定成立，静默跳回第 0 帧；
 * - `publishPlayhead` 有同帧去重，新工程第一次广播 0 时如果总线里恰好也是 0，
 *   订阅者一个都不会被通知，预览就不会去画第一帧。
 *
 * 监听者不清：订阅是组件生命周期管的，和工程无关。
 */
export function resetPlayheadBus(): void {
  frames.clear()
}

/**
 * 订阅并把绘制合并到每个动画帧最多一次。
 *
 * 指针设备和时钟的上报频率可以高于屏幕刷新率（120Hz 鼠标 / 高刷屏），
 * 每次上报都画一遍，除了最后一次全是白做的功。
 *
 * 返回的取消函数会把在途的 rAF 一起取消 —— 漏掉这一步会出现「切换实例后播放头永久卡住」：
 * 旧的 rAF 还挂着，句柄没清零，新的上报以为「已经排过了」就再也不排了。
 */
export function subscribePlayheadPaint(
  getTimelineId: () => string,
  paint: (frame: number) => void
): () => void {
  let pending: number | null = null
  let handle = 0
  const flush = (): void => {
    handle = 0
    if (pending === null) return
    const frame = pending
    pending = null
    paint(frame)
  }
  const stop = subscribePlayhead((timelineId, frame) => {
    if (timelineId !== getTimelineId()) return
    pending = frame
    if (!handle) handle = requestAnimationFrame(flush)
  })
  // 挂上就先按当前值画一次，避免首帧空白
  paint(livePlayhead(getTimelineId()))
  return () => {
    stop()
    if (handle) {
      cancelAnimationFrame(handle)
      handle = 0
    }
    pending = null
  }
}

/**
 * 时间码这类文本的节流器。
 *
 * 文本更新会触发文字排版，比改 transform 贵得多，而且人眼看不出 30fps 和 12fps 的
 * 时间码差别。80ms 一次（约 12fps）是参考项目里用的值。
 */
export function createTextThrottle(intervalMs = 80): (paint: () => void, force?: boolean) => void {
  let last = 0
  let timer = 0
  let pending: (() => void) | null = null
  return (paint, force = false) => {
    const now = performance.now()
    if (!force && now - last < intervalMs) {
      /**
       * 窗口里来的最后一次不能丢：暂停时连按 ←/→ 逐帧（按键重复比 80ms 快）只改总线、不改面板订阅的状态，
       * 原来最后一步被节流吃掉，时间码停在上一帧，要等别的原因重渲染才对上。窗口到点补画最新那一次。
       */
      pending = paint
      if (!timer) {
        timer = window.setTimeout(() => {
          timer = 0
          const next = pending
          pending = null
          if (!next) return
          last = performance.now()
          next()
        }, intervalMs - (now - last))
      }
      return
    }
    if (timer) {
      window.clearTimeout(timer)
      timer = 0
    }
    pending = null
    last = now
    paint()
  }
}
