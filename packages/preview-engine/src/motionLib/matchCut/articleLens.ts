import { clamp, layer, type M } from '../kit'

// 只在自己的离屏层读像素。按输出坐标反查原稿，边缘不会露出透明缝。
// 归一化半径用画幅短边度量，避免横屏和竖屏的鱼眼被拉成椭圆。
function barrel(ctx: CanvasRenderingContext2D, ax: number, ay: number, k: number) {
  const { width: w, height: h } = ctx.canvas
  const src = ctx.getImageData(0, 0, w, h)
  const dst = ctx.createImageData(w, h)
  const s = src.data, d = dst.data
  const radius = Math.min(w, h) * 1.06
  const inv = 1 / (radius * radius)
  for (let y = 0, p = 0; y < h; y++) {
    const dy = y + 0.5 - ay
    const a = 1 - dy * dy * inv
    for (let x = 0; x < w; x++, p += 4) {
      const dx = x + 0.5 - ax
      const z = Math.max(0, a - dx * dx * inv)
      const delta = k * z * z
      const u = x - dx * delta, v = y - dy * delta
      const ix = u | 0, iy = v | 0
      const l = (ix + iy * w) * 4
      const r = ix < w - 1 ? l + 4 : l
      const row = iy < h - 1 ? w * 4 : 0
      const fx = u - ix, fy = v - iy
      const tl = (1 - fx) * (1 - fy), tr = fx * (1 - fy)
      const bl = (1 - fx) * fy, br = fx * fy
      for (let j = 0; j < 3; j++)
        d[p + j] = s[l + j] * tl + s[r + j] * tr + s[l + row + j] * bl + s[r + row + j] * br
      d[p + 3] = 255
    }
  }
  ctx.putImageData(dst, 0, 0)
}

let surface: HTMLCanvasElement | undefined
export function articleLens(m: M, paint: (page: M) => number): number {
  const { c, w, h, S } = m
  const strength = clamp(m.n('fisheye')) * 0.42
  const blur = clamp(m.n('edgeBlur'), 0, 12) * S / 1080
  if ((!strength && !blur) || typeof document === 'undefined') return paint(m)
  surface ??= document.createElement('canvas')
  if (surface.width !== Math.ceil(w) || surface.height !== Math.ceil(h)) {
    surface.width = Math.ceil(w)
    surface.height = Math.ceil(h)
  }
  const page = surface.getContext('2d', { willReadFrequently: true })
  if (!page) return paint(m)
  const ax = w / 2, ay = h * m.n('wordY')
  const span = paint({ ...m, c: page })
  if (strength > 0) barrel(page, ax, ay, strength)
  c.drawImage(surface, 0, 0)
  const actual = span / (1 - strength)
  const soft = blur > 0 ? layer('match-cut-edge-blur', w, h) : null
  if (soft) {
    soft.save()
    soft.filter = 'blur(' + blur.toFixed(2) + 'px)'
    soft.drawImage(surface, 0, 0)
    soft.filter = 'none'
    // 清晰区跟随词的位置及宽度。两侧的虚化比上下慢一点，保住同一行的语境。
    const half = Math.max(actual * 0.54, S * m.n('clearRadius'))
    const stretch = Math.max(1, Math.min(1.85, w / S * 0.82), half / (S * 0.32))
    soft.translate(ax, ay)
    soft.scale(stretch, 1)
    const start = half / stretch
    const mask = soft.createRadialGradient(0, 0, start, 0, 0, start + S * 0.42)
    mask.addColorStop(0, 'rgba(0,0,0,0)')
    mask.addColorStop(0.24, 'rgba(0,0,0,0.15)')
    mask.addColorStop(0.75, 'rgba(0,0,0,0.86)')
    mask.addColorStop(1, '#000')
    soft.globalCompositeOperation = 'destination-in'
    soft.fillStyle = mask
    soft.fillRect(-w, -h, w * 2, h * 2)
    soft.restore()
    c.drawImage(soft.canvas, 0, 0)
  }
  return actual
}
