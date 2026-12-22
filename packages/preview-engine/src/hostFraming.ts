/**
 * 主画面取景（所有带小窗 / 主画面框的剪辑风格共用）。
 *
 * - 人脸框按段量（Clip.faceSpans，引擎按当前素材时间给到效果的 face 上，见 project-schema faceSpans.ts）；
 * - 取景只能在「源画面真正有画的那一块」里取：本层画在 box 里，再和画布求交（contentRect）。
 *   竖拍素材（9:16）放进横屏画布时两边是空的；缩小主画面（取景放大 < 1、人脸太大要缩回）时
 *   原来会把这两条空白也拉进小窗 / 主画面框，看起来像「框里有一块没画面」。现在缩放最小只到「有画的那块铺满窗口」；
 * - 窗口比源画面宽得多、按头取景又必须缩回时，清楚的人放中间，两边垫同一画面的模糊放大版，不露空。
 */
export type Box = { x: number; y: number; w: number; h: number }
type Ctx = CanvasRenderingContext2D

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v))

/** 源画面在画布上真正有画的那一块：box 和画布 [0, W] × [0, H] 的交集（没有交集时退回 box） */
export function contentRect(box: Box, W: number, H: number): Box {
  const x0 = Math.max(0, box.x)
  const y0 = Math.max(0, box.y)
  const x1 = Math.min(W, box.x + box.w)
  const y1 = Math.min(H, box.y + box.h)
  if (x1 - x0 < 2 || y1 - y0 < 2) return box
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

/** 有画的那块（src）铺满窗口（win）的最小缩放 */
export const coverScale = (src: Box, win: Box): number => Math.max(win.w / Math.max(1, src.w), win.h / Math.max(1, src.h))

/**
 * 把画布按缩放 s 画进窗口时的偏移（p' = p × s + d），夹在「有画的那块盖满窗口」的范围里：
 * 想要的位置是让画布上的点 (fx, fy) 落到窗口里的 (ax, ay)。s 先夹到不小于 coverScale。
 */
export function coverPlace(src: Box, win: Box, s0: number, fx: number, fy: number, ax: number, ay: number): { s: number; dx: number; dy: number } {
  const s = Math.max(s0, coverScale(src, win))
  const dx = clamp(ax - fx * s, win.x + win.w - (src.x + src.w) * s, win.x - src.x * s)
  const dy = clamp(ay - fy * s, win.y + win.h - (src.y + src.h) * s, win.y - src.y * s)
  return { s, dx, dy }
}

/** 返回等比取景框。框允许越出源区，越出部分只用同源虚化填充，绝不读到素材以外的图层。 */
export function solveHostCrop(src: Box, win: Box, face: Box, opt: {
  softBounds?: boolean; headFrac?: number; headroom?: number; zoom?: number; faceAt?: number; panX?: number; circle?: boolean
} = {}): Box {
  const W = Math.max(1e-6, win.w), H = Math.max(1e-6, win.h)
  const cover = Math.max(W / src.w, H / src.h)
  const cx = clamp(face.x + face.w / 2, src.x, src.x + src.w)
  const cy = clamp(face.y + face.h / 2, src.y, src.y + src.h)
  const top = clamp(face.y - .55 * face.h, src.y, src.y + src.h)
  const bottom = clamp(face.y + 1.09 * face.h, src.y, src.y + src.h)
  const hh = Math.max(1e-7, bottom - top)
  const hw = Math.max(1e-7, 1.42 * face.w)
  const round = !!opt.circle
  // 圆窗用内接安全矩形。不可为了填满或居中，把头顶、下巴或两侧推到框外。
  const safe = round ? .68 : .84
  const margin = (1 - safe) / 2
  const limit = Math.min(safe * W / hw, safe * H / hh)
  const wanted = (opt.headFrac ?? .5) * H / hh
  const zoom = clamp(opt.zoom ?? 1, .25, 5)
  const contained = Math.min(limit, Math.max(Math.min(W/src.w,H/src.h), (wanted || H*.56/hh) * zoom))
  const fill = Math.min(limit, Math.max(cover, Math.min(cover*3.5, Math.max(cover,wanted)) * zoom))
  // 在临界比例附近连续变化，避免人物轻微前倾就突然切换景别。
  const scale = fill + (contained-fill) * clamp((cover/limit - 1)*2.5,0,1)
  const w = W / scale, h = H / scale
  const x = cx - (.5 + (opt.panX ?? 0)) * w
  // 用头顶留白决定竖向位置，显式传入的脸部高度仍保留给版式与手动微调。
  const y = opt.faceAt === undefined ? top - (opt.headroom ?? .10) * h : cy - opt.faceAt * h
  // 允许几像素的调整以消除细边，过大的挤偏则保留中心，交给虚化补边。
  const fit = (v: number, a: number, d: number, size: number, tolerance: number) => {
    const snapped = clamp(v, a, a + d - size)
    if(opt.softBounds){
      // Attenuate edge snapping continuously near the cover and tolerance thresholds.
      const k=clamp((d-size)/Math.max(.055*d,1e-6),0,1)*clamp(2-Math.abs(snapped-v)/Math.max(tolerance*size,1e-6),0,1)
      return v+(snapped-v)*k*k*(3-2*k)
    }
    return size <= d && Math.abs(snapped - v) <= tolerance * size ? snapped : v
  }
  return {
    x: clamp(x, cx + hw/2 - (1-margin)*w, cx - hw/2 - margin*w),
    y: clamp(opt.faceAt === undefined ? y : fit(y, src.y, src.h, h, .06), bottom - (1-margin)*h, top - margin*h), w, h
  }
}

export function drawHostCrop(c: Ctx, snap: CanvasImageSource, src: Box, crop: Box, win: Box): void {
  if (!(win.w > 0 && win.h > 0 && crop.w > 0 && crop.h > 0)) return
  const x = Math.max(src.x, crop.x), y = Math.max(src.y, crop.y)
  const w = Math.min(src.x + src.w, crop.x + crop.w) - x
  const h = Math.min(src.y + src.h, crop.y + crop.h) - y
  if (w < crop.w - .001 || h < crop.h - .001) {
    c.save()
    const rect = new Path2D()
    rect.rect(win.x, win.y, win.w, win.h)
    c.clip(rect)
    const blur = Math.max(3, Math.min(win.h, win.w) * .047)
    c.filter = 'blur(' + blur.toFixed(1) + 'px) brightness(0.78) saturate(0.85)'
    const s = Math.max((win.w + blur * 6) / src.w, (win.h + blur * 6) / src.h)
    c.drawImage(snap, src.x, src.y, src.w, src.h, win.x+(win.w-src.w*s)/2, win.y+(win.h-src.h*s)/2, src.w*s, src.h*s)
    c.restore()
  }
  if (w <= 0 || h <= 0) return
  const kx = win.w / crop.w, ky = win.h / crop.h
  c.drawImage(snap, x, y, w, h, win.x+(x-crop.x)*kx, win.y+(y-crop.y)*ky, w*kx, h*ky)
}

export function drawHostFramed(c: Ctx, snap: CanvasImageSource, box: Box, canvasW: number, canvasH: number, face: Box, win: Box, headFrac: number, headroom: number, zoom: number): void {
  const src = contentRect(box, canvasW, canvasH)
  const crop = solveHostCrop(src, win, face, { headFrac, headroom, zoom, faceAt: headFrac === 0 ? .4 : undefined })
  drawHostCrop(c, snap, src, crop, win)
}

/** 风格小窗专用入口，保留各版式自己的圆角、变换、入场和脸中心高度。 */
export function paintSpeaker(c: Ctx, snap: HTMLCanvasElement, box: Box, face: Box, win: Box, faceAt=.42, headFrac=.5, zoom=1, circle=false): void {
  if (win.w < .01 || win.h < .01) return
  const src = contentRect(box,snap.width,snap.height)
  drawHostCrop(c,snap,src,solveHostCrop(src,win,face,{headFrac,faceAt,zoom,circle}),win)
}

/** 头高占窗口高多少：小窗里人大一点；窗口很小（短边不到画面短边的 22%）时再缩回一点 */
export function headFracOf(win: Box, windowish: boolean, S: number): number {
  if (!windowish) return 0.36
  return Math.min(win.w, win.h) / S < 0.22 ? 0.42 : 0.5
}
