/**
 * 「比例接近但不相等」的素材怎么填满画幅。
 *
 * ## 问题
 *
 * 预览把每一层画面按 **contain**（等比缩放、留黑边、居中）贴进工程画幅 ——
 * 见 preview-engine 的 `containRect`，它用的是 `Math.min`。导出走同一套引擎，
 * 所以成片和预览一致。
 *
 * 这对「16:9 素材放进 9:16 工程」是对的：裁掉 68% 的画面是导演决策，不能自动做。
 * 但对**比例几乎一样**的素材就很烦人：1080×1918 放进 1080×1920 的工程，
 * 上下各留 1 个像素的黑边 —— 这种明显该直接填满，没人想要那两条黑线。
 *
 * ## 判据：按「要裁掉多少」来分，而不是按「比例差多少」
 *
 * 用户能感知的是裁掉了多少画面，不是比例数值差了几个小数位。所以阈值直接定在
 * 裁切比例上：
 *
 * | 素材 | 工程 | 填满要裁掉 | 该不该自动填满 |
 * | --- | --- | --- | --- |
 * | 1080×1918 | 1080×1920 | 0.1% | 该 —— 那是两条黑线 |
 * | 1080×2048 | 1080×1920 | 6.3% | 该 —— 裁掉一点边缘，观众看不出 |
 * | 2160×4096 | 2160×3840 | 6.3% | 该 |
 * | 1920×1080 | 1080×1920 | 68.4% | **不该** —— 这是重新构图，要人来决定 |
 *
 * ## 为什么是「加一条变换效果」而不是改 containRect
 *
 * 改 `containRect` 会一次性影响所有素材、所有工程、所有转场与分屏路径 ——
 * 那是把留黑边这个默认行为整体换掉，风险远超收益，而且用户明确说了
 * 「不是把所有片段都进行比例缩放填满」。
 *
 * 而片段级没有 scale 字段（`ClipSchema` 里没有 scale / offset / rotate / crop），
 * 画面变换在这个引擎里的唯一表达就是**挂一条 `fx-transform` 效果片段**。
 * 它的 `scale` 参数作用在「已经 contain 进画布的那一层」上、以画面中心为锚点，
 * 所以乘上 `fillScale` 正好把 contain 变成 cover，多出来的部分被画布边界裁掉。
 */

/** 一次填满判定的结果 */
export type AspectFillPlan = {
  /** 素材自身比例（宽/高） */
  assetAspect: number
  /** 工程画幅比例（宽/高） */
  projectAspect: number
  /**
   * 从 contain 变成 cover 要乘的缩放倍数。
   * 1 表示比例完全一致，不需要缩放。
   */
  fillScale: number
  /** 填满之后会裁掉画面的百分之几（0–100） */
  cropPercent: number
  /**
   * 现在（contain 状态下）黑边一共多少像素 —— 按工程画幅算，两侧之和。
   *
   * 这是**该不该动手**的判据：有黑边才有要解决的问题。
   * 比例完全一致时是 0；1080×1918 放进 1080×1920 是 2.2px（上下各 1.1px）；
   * 1080×2048 放进 1080×1920 是 67.5px（左右各 33.75px）。
   */
  barPixels: number
  /** 黑边在上下还是左右 */
  barAxis: 'horizontal' | 'vertical' | 'none'
  /** 该不该自动填满 */
  verdict: 'fill' | 'already-matches' | 'needs-reframe'
}

export type AspectFillOptions = {
  /**
   * 最多允许裁掉画面的百分之几。超过就判为 `needs-reframe`（要人来决定构图）。
   *
   * 默认 12：够覆盖 1080×2048 → 9:16 这类（裁 6.3%），又拦得住 16:9 → 9:16（裁 68%）。
   */
  maxCropPercent?: number
  /**
   * 黑边小于这么多像素就认为「本来就一样」，不值得为它挂一条效果片段。
   *
   * 默认 1：**有一个像素的黑边就算有问题**。
   *
   * 为什么按像素而不是按百分比：1080×1918 放进 1080×1920 只差 0.1%，
   * 按百分比会被当成「一致」放过去 —— 但它实实在在有上下各 1px 的黑线，
   * 正是要修的那种情况。而比例真正一致时黑边恒为 0，用像素判据不会误伤。
   */
  minBarPixels?: number
}

export const DEFAULT_ASPECT_FILL: Required<AspectFillOptions> = {
  maxCropPercent: 12,
  minBarPixels: 1
}

/**
 * 算出这个素材要不要、以及怎么填满工程画幅。
 *
 * `fillScale` 的推导：
 * - contain 的缩放是 `min(pw/aw, ph/ah)`，cover 是 `max(pw/aw, ph/ah)`
 * - 两者之比 = `max(pw/aw, ph/ah) / min(pw/aw, ph/ah)`
 * - 把 `(pw/aw)/(ph/ah)` 化简成 `p/a`（p、a 是两个比例），于是
 *   `fillScale = max(a/p, p/a)`，恒 ≥ 1
 *
 * 裁切比例 = `1 - 1/fillScale`（放大之后超出画布的那部分）。
 */
export function planAspectFill(
  assetWidth: number,
  assetHeight: number,
  projectWidth: number,
  projectHeight: number,
  options: AspectFillOptions = {}
): AspectFillPlan | null {
  const opts = { ...DEFAULT_ASPECT_FILL, ...options }
  if (
    !Number.isFinite(assetWidth) ||
    !Number.isFinite(assetHeight) ||
    assetWidth <= 0 ||
    assetHeight <= 0 ||
    projectWidth <= 0 ||
    projectHeight <= 0
  ) {
    // 拿不到素材尺寸（纯音频、探测失败）时不猜，交给调用方跳过
    return null
  }
  const assetAspect = assetWidth / assetHeight
  const projectAspect = projectWidth / projectHeight
  const fillScale = Math.max(assetAspect / projectAspect, projectAspect / assetAspect)
  const cropPercent = (1 - 1 / fillScale) * 100

  /**
   * 现在有多少黑边：把素材按 contain 贴进画幅，算出没被填上的那部分。
   *
   * 素材比画幅**宽**（比例更大）→ 宽度先撑满，上下留黑边；
   * 素材比画幅**高**（比例更小）→ 高度先撑满，左右留黑边。
   * 两者恰好一个为 0。
   */
  const drawnWidth = Math.min(projectWidth, projectHeight * assetAspect)
  const drawnHeight = Math.min(projectHeight, projectWidth / assetAspect)
  const barX = Math.max(0, projectWidth - drawnWidth)
  const barY = Math.max(0, projectHeight - drawnHeight)
  const barPixels = Math.max(barX, barY)
  const barAxis =
    barPixels < opts.minBarPixels ? ('none' as const) : barY > barX ? ('horizontal' as const) : ('vertical' as const)

  /**
   * 两道闸门，方向相反：
   * - `minBarPixels` 管「**值不值得**动手」—— 没有黑边就没有问题要解决
   * - `maxCropPercent` 管「**能不能**自动动手」—— 裁太多就是重新构图，得人来决定
   */
  const verdict =
    barPixels < opts.minBarPixels
      ? ('already-matches' as const)
      : cropPercent > opts.maxCropPercent
        ? ('needs-reframe' as const)
        : ('fill' as const)

  return {
    assetAspect: Number(assetAspect.toFixed(4)),
    projectAspect: Number(projectAspect.toFixed(4)),
    // scale 写到 4 位小数就够：fx-transform 的 step 是 0.01，再精确没有意义
    fillScale: Number(fillScale.toFixed(4)),
    cropPercent: Number(cropPercent.toFixed(2)),
    barPixels: Number(barPixels.toFixed(1)),
    barAxis,
    verdict
  }
}

/** 把比例写成人能读的形式，例如 0.5625 → 9:16 */
export function aspectLabel(width: number, height: number): string {
  const w = Math.max(1, Math.round(width))
  const h = Math.max(1, Math.round(height))
  let a = w
  let b = h
  while (b) {
    const t = a % b
    a = b
    b = t
  }
  const g = Math.max(1, a)
  const rw = Math.round(w / g)
  const rh = Math.round(h / g)
  // 约分之后还是大数（比如 1918 这种非标准尺寸）就直接给小数，别写 540:959
  if (rw > 40 || rh > 40) return (w / h).toFixed(3)
  return `${rw}:${rh}`
}
