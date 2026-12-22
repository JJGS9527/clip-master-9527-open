import type { GlassPreset } from '@kb/project-schema'
import { coverPict, type Box, type Pict } from './fxCleanKit'
import { clamp, E, hash, rgba } from './motionLib/kit'

type Ctx = CanvasRenderingContext2D
type Rect = readonly [number, number, number, number]
type Point = readonly [number, number]

export type GlassStage = {
  c: Ctx
  w: number
  h: number
  box: Box
  accent: string
  opacity: number
  corner: number
  frost: number
  edge: number
  glow: number
  titleScale: number
  font: string
  fit: string
  time: number
  entry: number
  backdrop?: Pict | null
}

export const GLASS_COLORS = ['#adcfff', '#efceaa', '#d2dce6', '#c8b5fb', '#acdcca']
const ink = '#f6f9ff'
const softInk = '#d1deec'

export function projectBox(b: Box, [x, y, w, h]: Rect): Box {
  return { x: b.x + x * b.w, y: b.y + y * b.h, w: b.w * w, h: b.h * h }
}

function platePath(c: Ctx, b: Box, r: number): void {
  c.beginPath()
  c.roundRect(b.x, b.y, b.w, b.h, Math.min(r, b.w / 2, b.h / 2))
}

export function glassPlate(s: GlassStage, b: Box, alpha = 1, picture?: Pict | null, fill = true): void {
  const { c, accent, corner, backdrop } = s
  c.save()
  c.globalAlpha *= alpha
  if (fill) {
    c.save()
    platePath(c, b, corner)
    c.clip()
    if (backdrop) {
      c.filter = `blur(${s.frost}px) saturate(0.77)`
      const pad = Math.max(1, s.frost * 2)
      c.globalAlpha *= s.opacity
      c.drawImage(backdrop.img, -pad, -pad, s.w + pad * 2, s.h + pad * 2)
      c.globalAlpha /= s.opacity
      c.filter = 'none'
    }
    const shade = c.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h)
    shade.addColorStop(0, rgba(accent, s.opacity * 0.53))
    shade.addColorStop(0.34, rgba('#2c4057', s.opacity * 0.74))
    shade.addColorStop(1, rgba('#121d2e', s.opacity))
    c.fillStyle = shade
    c.fillRect(b.x, b.y, b.w, b.h)
    if (picture) coverPict(c, picture, b)
    else {
      c.fillStyle = rgba(ink, 0.1)
      for (let i = 0; i < 44; i += 1) {
        const size = Math.max(0.4, Math.min(s.w, s.h) * 0.0011)
        c.fillRect(b.x + b.w * hash(i, 1), b.y + b.h * hash(i, 2), size, size)
      }
    }
    c.restore()
  }
  const edge = c.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h)
  edge.addColorStop(0, rgba(ink, 0.85))
  edge.addColorStop(0.45, rgba(accent, 0.32))
  edge.addColorStop(1, rgba(ink, 0.64))
  c.strokeStyle = edge
  c.lineWidth = Math.max(0.7, Math.min(s.w, s.h) * 0.00135) * s.edge
  c.shadowColor = rgba(accent, 0.65)
  c.shadowBlur = c.lineWidth * 4 * s.glow
  platePath(c, b, corner)
  c.stroke()
  c.restore()
}

export function glassType(c: Ctx, value: string, x: number, y: number, size: number, max: number, opts: {
  color?: string; align?: CanvasTextAlign; weight?: number; font?: string; tracking?: number
} = {}): void {
  if (!value.trim() || max < 2 || size < 1) return
  const font = opts.font === 'serif' ? '"Noto Serif SC", SimSun, serif' : '"Microsoft YaHei", "Noto Sans SC", sans-serif'
  const applyFont = (px: number): void => { c.font = `${opts.weight ?? 650} ${px}px ${font}` }
  c.save()
  applyFont(size)
  const text = Array.from(value.replace(/\s+/g, ' ').trim()).slice(0, 90).join('')
  const tracking = opts.tracking ?? 0
  const fit = Math.min(1, max / Math.max(1, c.measureText(text).width + tracking * Array.from(text).length))
  applyFont(size * fit)
  c.letterSpacing = `${tracking * fit}px`
  c.fillStyle = opts.color ?? ink
  c.textAlign = opts.align ?? 'center'
  c.textBaseline = 'middle'
  c.shadowColor = '#08101b'
  c.shadowBlur = size * 0.12
  c.fillText(text, x, y, max)
  c.restore()
}

export function glassLine(c: Ctx, points: readonly Point[], k = 1): void {
  const distances = points.slice(1).map(([x, y], i) => Math.hypot(x - points[i]![0], y - points[i]![1]))
  let remaining = distances.reduce((a, b) => a + b, 0) * clamp(k)
  c.beginPath()
  c.moveTo(...points[0]!)
  for (const [i, length] of distances.entries()) {
    if (remaining <= 0) break
    const [x, y] = points[i]!
    const [tx, ty] = points[i + 1]!
    const f = length ? Math.min(1, remaining / length) : 1
    c.lineTo(x + (tx - x) * f, y + (ty - y) * f)
    remaining -= length
  }
  c.stroke()
}

export function spark(c: Ctx, x: number, y: number, r: number): void {
  c.beginPath()
  for (let n = 0; n < 8; n += 1) {
    const a = n * Math.PI / 4
    const d = n % 2 === 0 ? r : r * 0.19
    c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d)
  }
  c.closePath()
  c.fill()
}

const tl: Point = [0, 0], tr: Point = [1, 0], br: Point = [1, 1], bl: Point = [0, 1]
const loop = [tl, tr, br, bl, tl]
const corners: Point[][] = [
  [[0, 0.24], tl, [0.24, 0]], [[0.76, 0], tr, [1, 0.24]],
  [[1, 0.76], br, [0.76, 1]], [[0.24, 1], bl, [0, 0.76]]
]

export function wireFrame(s: GlassStage, b: Box, mode: number): void {
  const { c, entry } = s
  const k = E.io2(clamp(entry))
  const draw = (points: readonly Point[], p = k): void =>
    glassLine(c, points.map(([x, y]) => [b.x + x * b.w, b.y + y * b.h]), p)
  c.save()
  c.strokeStyle = rgba(s.accent, 0.88)
  c.fillStyle = ink
  c.lineWidth = Math.max(0.8, Math.min(s.w, s.h) * 0.0014) * s.edge
  c.shadowColor = s.accent
  c.shadowBlur = c.lineWidth * 3 * s.glow
  switch (mode) {
    case 0: draw(loop); break
    case 1: draw([...loop].reverse()); break
    case 2: draw([tl, tr, br]); draw([br, bl, tl]); break
    case 3: draw([[0.5, 0], tr, br, [0.5, 1]]); draw([[0.5, 0], tl, bl, [0.5, 1]]); break
    case 4: corners.forEach((p) => draw(p)); break
    case 5:
      draw([[-0.1, k * 0.5], [1.1, k * 0.5]], 1)
      draw([[1.1, 1 - k * 0.5], [-0.1, 1 - k * 0.5]], 1)
      draw([tl, bl]); draw([tr, br]); break
    case 6:
      draw([[k, -0.2], [k, 1.2]], 1)
      draw([tl, tr]); draw([bl, br]); break
    case 7:
      draw([[-0.14, 0.5], [1.14, 0.5]]); draw([[0.5, -0.22], [0.5, 1.22]]); draw(loop); break
    case 8:
      corners.forEach((p) => draw(p))
      for (let i = 1; i < 9; i += 1) draw([[i / 9, 0], [i / 9, i % 2 ? 0.035 : 0.09]])
      break
    case 9:
      for (const x of [0, 0.33, 0.67, 1]) draw([[x, -0.24], [x, 1.24]])
      for (const y of [0, 0.5, 1]) draw([[-0.12, y], [1.12, y]])
      break
    case 10: draw([[-0.1, -0.13], [0.5, 0.5]]); draw([[1.1, 1.13], [0.5, 0.5]]); draw(loop, k * k); break
    case 11:
      for (const i of [0, 1, 2]) {
        const d = i * 0.035
        draw(loop.map(([x, y]) => [x + d, y + d]), (k - d) / (1 - d))
      }
      break
    case 12: c.setLineDash([c.lineWidth * 4, c.lineWidth * 5]); draw(loop); break
    case 13: loop.slice(1).forEach((p, i) => draw([loop[i]!, p], 4 * k - i)); break
    case 14: draw([[0.5 * k, 0], tl, bl, [0.5 * k, 1]]); draw([[1 - 0.5 * k, 0], tr, br, [1 - 0.5 * k, 1]]); break
    case 15: draw([[-0.12, 0.8], [0.14, 0.8], [0.27, 0.6], [0.74, 0.6], [1.12, 0.14]]); draw(loop, k ** 2); break
    case 16:
      c.beginPath()
      c.ellipse(b.x + b.w * 0.5, b.y + b.h * 0.5, b.w * 0.5, b.h * 0.5, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k)
      c.stroke(); break
    case 17:
      for (let i = 0; i <= 6; i += 1) draw([[i / 6, 0], [i / 6, 1]], k * 1.5 - i / 12)
      draw([tl, tr]); draw([bl, br]); break
    case 18:
      draw(loop.map(([x, y]) => [0.5 + (x - 0.5) * k, 0.5 + (y - 0.5) * k]), 1)
      break
    case 19:
      corners.forEach((p) => draw(p))
      if (k > 0.5) spark(c, b.x + b.w, b.y, b.w * 0.024 * k)
      break
  }
  c.restore()
}

export function glassRows(value: string): string[] {
  return value.split(/[|；;\n]/).map((x) => x.trim()).filter(Boolean).slice(0, 6)
}

export function reveal(s: GlassStage, delay = 0): number {
  return E.out3(clamp((s.entry - delay) / Math.max(0.01, 1 - delay)))
}

export function glassTitle(s: GlassStage, b: Box, title: string, note: string, kicker: string, preset: GlassPreset): void {
  const { c } = s
  const i = preset.index
  const center = ![1, 2, 4, 7, 8, 12, 14, 17, 19].includes(i)
  const S = Math.min(s.w, s.h)
  const x = b.x + b.w * (center ? 0.5 : 0.1)
  const align = center ? 'center' : 'left'
  const y = b.y + b.h * 0.5
  c.save()
  c.globalAlpha *= reveal(s, 0.22)
  glassType(c, kicker, x, y - b.h * 0.29, Math.min(b.h * 0.14, S * 0.032), b.w * 0.79, { align, color: s.accent, tracking: S * 0.003 })
  glassType(c, title, x, y - (note ? b.h * 0.045 : 0), Math.min(b.h * 0.38, S * 0.13) * s.titleScale, b.w * 0.81,
    { align, font: s.font === 'preset' ? ([3, 6, 15, 19].includes(i) ? 'serif' : 'sans') : s.font, weight: 780 })
  glassType(c, note, x, y + b.h * 0.29, Math.min(b.h * 0.16, S * 0.036), b.w * 0.82, { align, color: softInk })
  c.restore()
}
