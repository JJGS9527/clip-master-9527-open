import { useEffect } from 'react'

/**
 * 素材面板缩略图的共用小工具：CPU 画布、空闲时排队画静帧、拖动开始时停掉悬停动画。
 * 动效 / 视频效果 / 转场 / 贴纸 / 外部资产几个面板共用，避免各写一份、各漏一处。
 */

/**
 * 缩略图画布用 CPU 画布（`willReadFrequently` 是 Chromium 里唯一能关掉 2D 画布 GPU 加速的开关）。
 *
 * GPU 画布每一块都是一个独立的合成层：面板里几十上百块，每一帧的层化和 GPU 进程的合成提交都要
 * 把它们过一遍 —— 测速台对照：只把这些画布藏掉，4K 原片慢拖离手指的距离从 15 帧降到 3 帧左右。
 * 视频效果的封面还要 getImageData 挑帧，GPU 画布上每读一次都是一次同步回读。
 * 必须在第一次 getContext 时就带上，之后再传不生效 —— 所以统一走这个函数。
 */
export function thumbContext(canvas: HTMLCanvasElement | null | undefined): CanvasRenderingContext2D | null {
  return canvas?.getContext('2d', { willReadFrequently: true }) ?? null
}

/**
 * 静帧排队、趁主线程空闲时画。
 *
 * 换画幅、装载自定义资产、面板第一次打开时，几十上百张缩略图会同时要画。视频效果的一张封面要跑
 * 好几遍整管线（挑一帧最能看出效果的），同步画完会把主线程占住一两秒。缩略图晚一点出来没人在意，
 * 界面卡一下一眼就看得出，所以排进空闲回调，每次只用掉空闲时间，最迟半秒也会画上一张。
 * 同一块画布排了多次只画最后一次。
 */
const posterQueue = new Map<HTMLCanvasElement, () => void>()
let posterIdle = 0

export function queuePoster(canvas: HTMLCanvasElement, paint: () => void): void {
  posterQueue.set(canvas, paint)
  if (!posterIdle) posterIdle = requestIdleCallback(runPosters, { timeout: 500 })
}

export function cancelPoster(canvas: HTMLCanvasElement): void {
  posterQueue.delete(canvas)
}

function runPosters(deadline: IdleDeadline): void {
  posterIdle = 0
  for (const [canvas, paint] of posterQueue) {
    posterQueue.delete(canvas)
    try {
      paint()
    } catch {
      // 单张画坏了不影响后面的；各面板的绘制函数自己会记日志
    }
    // 超时进来的（一直没空闲）这一轮只画一张，剩下的接着等空闲
    if (deadline.didTimeout || deadline.timeRemaining() < 2) break
  }
  if (posterQueue.size) posterIdle = requestIdleCallback(runPosters, { timeout: 500 })
}

/**
 * 悬停动画在开始拖动时停掉。
 *
 * HTML5 拖放期间 Chromium 不派发 mouseleave：卡片一被拖走，它的悬停动画（每帧整套重画，
 * 外部资产还是原片解码）就一直跑到松手，拖动过程整段都在跟它抢主线程。
 * 监听挂在 window 的冒泡阶段：卡片自己的 onDragStart（画拖动预览图）先跑完，再停动画。
 */
export function useStopHoverOnDrag(hover: boolean, setHover: (value: boolean) => void): void {
  useEffect(() => {
    if (!hover) return
    const onDrag = (): void => setHover(false)
    window.addEventListener('dragstart', onDrag)
    return () => window.removeEventListener('dragstart', onDrag)
  }, [hover, setHover])
}
