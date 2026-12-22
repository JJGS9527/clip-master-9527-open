import type { Box } from './fxCleanKit'
import { glassLine, glassPlate, glassType, type GlassStage } from './fxGlassDrawing'
import { clamp, E, rgba } from './motionLib/kit'

export type Pt = [number, number]

export function revealAt(p: number, i: number, count: number): number {
  return E.out3(clamp((p - i * 0.64 / Math.max(1, count - 1)) * 2.65))
}

export function label(s: GlassStage, text: string, b: Box, scale = 0.44, color?: string): void {
  glassType(s.c, text, b.x + b.w / 2, b.y + b.h / 2, Math.min(b.w * 0.26, b.h * scale), b.w * 0.86, { color })
}

export function link(s: GlassStage, pts: Pt[], p: number, arrow = false): void {
  const { c, accent } = s
  const width = Math.min(s.w, s.h) * 0.0027 * s.edge
  c.save()
  c.strokeStyle = rgba(accent, 0.86)
  c.shadowColor = accent
  c.shadowBlur = width * 3 * s.glow
  c.lineWidth = Math.max(0.8, width)
  c.lineCap = 'round'
  glassLine(c, pts, p)
  if (arrow && p > 0.98) {
    const [x, y] = pts[pts.length - 1]!
    const [sx, sy] = pts[pts.length - 2]!
    const a = Math.atan2(y - sy, x - sx)
    const d = width * 4
    glassLine(c, [[x - Math.cos(a - 0.5) * d, y - Math.sin(a - 0.5) * d], [x, y],
      [x - Math.cos(a + 0.5) * d, y - Math.sin(a + 0.5) * d]])
  }
  c.restore()
}

export const center = (b: Box): Pt => [b.x + b.w / 2, b.y + b.h / 2]

export function edgeToward(b: Box, [x, y]: Pt): Pt {
  const [cx, cy] = center(b)
  const dx = x - cx
  const dy = y - cy
  const t = Math.min(1, (b.w / 2) / Math.max(0.01, Math.abs(dx)), (b.h / 2) / Math.max(0.01, Math.abs(dy)))
  return [cx + dx * t, cy + dy * t]
}

export function connect(s: GlassStage, from: Box, to: Box, progress: number, arrow = false): void {
  const a = edgeToward(from, center(to))
  const b = edgeToward(to, center(from))
  if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 1) link(s, [a, b], progress, arrow)
}

export function node(s: GlassStage, b: Box, value: string, p: number, active = false): void {
  if (p <= 0.002) return
  const { c } = s
  c.save()
  c.globalAlpha *= p
  glassPlate({ ...s, corner: s.corner * 0.52 }, b)
  if (active) {
    c.fillStyle = rgba(s.accent, 0.16)
    c.beginPath()
    c.roundRect(b.x, b.y, b.w, b.h, Math.min(b.h / 2, s.corner * 0.52))
    c.fill()
  }
  label(s, value, b, 0.5, active ? s.accent : undefined)
  c.restore()
}

export function dot(s: GlassStage, [x, y]: Pt, radius: number, p: number): void {
  s.c.fillStyle = rgba(s.accent, p)
  s.c.beginPath()
  s.c.arc(x, y, Math.max(0.8, radius * p), 0, Math.PI * 2)
  s.c.fill()
}
