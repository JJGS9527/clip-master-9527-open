export const MOTION_COLS = 6
export const MOTION_GAP = 5
export const MOTION_CARD_CHROME = 8
/**
 * 卡片最窄多宽。素材面板左边加了分类栏之后，窄窗口里 6 列会被挤到看不清缩略图、甚至最后一列被裁掉，
 * 这时宁可少一列（最少 3 列）。
 */
const MIN_CARD_W = 58
const MIN_COLS = 3

export type MotionGridMetrics = {
  /** 列数（通常 6，窄了往下减），对应 CSS 变量 --motion-cols */
  cols: number
  cardW: number
  thumbW: number
  thumbH: number
}

export function motionGridMetrics(availableWidth: number): MotionGridMetrics {
  let cols = MOTION_COLS
  while (cols > MIN_COLS && (availableWidth - MOTION_GAP * (cols - 1)) / cols < MIN_CARD_W) cols -= 1
  const cardW = Math.max(48, Math.floor((availableWidth - MOTION_GAP * (cols - 1)) / cols))
  const thumbW = Math.max(32, cardW - MOTION_CARD_CHROME)
  const thumbH = Math.round((thumbW * 9) / 16)
  return { cols, cardW, thumbW, thumbH }
}

export function measureMotionScroll(el: HTMLElement): number {
  const style = getComputedStyle(el)
  const pad = Number.parseFloat(style.paddingLeft) + Number.parseFloat(style.paddingRight)
  return Math.max(0, el.clientWidth - pad)
}

export function sameMotionGridMetrics(a: MotionGridMetrics, b: MotionGridMetrics): boolean {
  return a.cols === b.cols && a.cardW === b.cardW && a.thumbW === b.thumbW && a.thumbH === b.thumbH
}

/**
 * 盯着素材网格的滚动容器量尺寸，真变了才回调。所有素材面板（项目 / 动效 / 音效 / 效果 / 贴纸 / 字幕 / 外部资产）共用。
 *
 * - **宽度为 0 不算数**：flexlayout 把没选中的页签设成 display:none，切走那一下量到的是 0，
 *   按 0 算出来是最窄的 3 列小卡片。原来每切走 / 切回一次页签，几百张缩略图的 canvas 都要先按 0 宽
 *   重新分配位图、重画一遍，再按真实宽度重来一遍 —— 切到视频效果 / 动效 / 外部资产窗口那一下的卡顿主要就是它。
 * - 合并到一帧：窗口最大化、拖分隔条时 ResizeObserver 一帧能来好几次。
 * - 值没变不回调：metrics 流到每张卡片的 canvas 宽高上，一变就是整面板重画。
 */
export function observeMotionGrid(el: HTMLElement, apply: (next: MotionGridMetrics) => void): () => void {
  let raf = 0
  let last: MotionGridMetrics | null = null
  const measure = (): void => {
    raf = 0
    // 藏起来的页签：clientWidth 先判，省一次 getComputedStyle
    if (el.clientWidth <= 0) return
    const width = measureMotionScroll(el)
    if (width <= 0) return
    const next = motionGridMetrics(width)
    if (last && sameMotionGridMetrics(last, next)) return
    last = next
    apply(next)
  }
  measure()
  const observer = new ResizeObserver(() => {
    if (!raf) raf = requestAnimationFrame(measure)
  })
  observer.observe(el)
  return () => {
    if (raf) cancelAnimationFrame(raf)
    observer.disconnect()
  }
}

/** setState 用：新值和旧值一样就返回旧对象，React 直接跳过这次重渲染 */
export function keepMotionGridMetrics(next: MotionGridMetrics): (prev: MotionGridMetrics) => MotionGridMetrics {
  return (prev) => (sameMotionGridMetrics(prev, next) ? prev : next)
}
