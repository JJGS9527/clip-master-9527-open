import { numParam as num, strParam as str, type MotionValues, type MotionParamDef } from './motionParams'
import { clamp, R, C, type Box, type Ctx } from './fxWgKit'
import { rgba } from './motionLib/kit'

export const DECK_PAGE_PARAMS: MotionParamDef[] = [
  R('pageRadius', '底板与窗口圆角（占短边）', 'look', 0, 0.10, 0.002, 0.042),
  R('pageBorder', '外围框线粗细（占短边）', 'look', 0, 0.009, 0.0005, 0.002),
  { ...C('pageBorderColor', '外围框线颜色（空 = 取底板墨色）', ''), when: [{ key: 'pageBorder', not: [0] }] }
]

export function roundPath(g: Ctx, b: Box, radius: number): void {
  g.beginPath()
  g.roundRect(b.x, b.y, Math.max(0, b.w), Math.max(0, b.h), Math.max(0, Math.min(radius, b.w * 0.5, b.h * 0.5)))
}

export function roundedFill(g: Ctx, b: Box, radius: number): void {
  roundPath(g, b, radius)
  g.fill()
}

export function roundedStroke(g: Ctx, b: Box, radius: number): void {
  roundPath(g, b, radius)
  g.stroke()
}

export function roundedPage(g: Ctx, v: MotionValues, W: number, H: number, paper: string, ink: string) {
  const short = Math.min(W, H)
  const radius = clamp(num(v, 'pageRadius', 0.042), 0, 0.10) * short
  const line = clamp(num(v, 'pageBorder', 0.002), 0, 0.009) * short
  const outer = { x: 0, y: 0, w: W, h: H }
  // Paint the corners before clipping. A video layer underneath must not show through.
  g.fillStyle = paper
  g.fillRect(0, 0, W, H)
  g.fillStyle = rgba(ink, 0.085)
  g.fillRect(0, 0, W, H)
  roundPath(g, outer, radius)
  g.clip()
  return {
    radius,
    finish() {
      if (line <= 0.01) return
      const margin = Math.max(short * 0.013, line)
      g.strokeStyle = str(v, 'pageBorderColor', '').trim() || rgba(ink, 0.24)
      g.lineWidth = line
      roundedStroke(g, { x: margin, y: margin, w: W - margin * 2, h: H - margin * 2 }, Math.max(radius - margin * 0.65, line))
    }
  }
}

export function outlineLabel(g: Ctx, b: Box, color: string, radius: number, line: number): void {
  if (b.w < 2 || b.h < 2 || line <= 0) return
  g.save()
  g.strokeStyle = color
  g.lineWidth = line
  roundedStroke(g, b, radius)
  g.restore()
}

