/** 风格15「像素黑板课」的画面分区和粉笔笔触（字、线、圈、框、箭头、磁铁） */
import { editorCaptionRange, isShortVideoPortrait } from './subtitleLayout'
import { clamp01, dither, inset, lerp, mix, pxLine, pxPanel, pxText, shade, snap, type Box, type Ctx } from './pixelKit'
import type { PxFrameIn } from './pixelScene'

export type HCtx = { g: Ctx; p: number; f: PxFrameIn; S: number; board: string }
export const hpal = (f: PxFrameIn) => f.look.pal
export const HTITLE = (f: PxFrameIn): string => f.look.th.titleFont
export const HBODY = (f: PxFrameIn): string => f.look.bodyFont
export const WHITE = '#F4F4EE'
export const YELLOW = '#F6E27A'
export const PINK = '#F4A6B8'
export const BLUE = '#9ED3F0'
export const CHALKS = [WHITE, YELLOW, PINK, BLUE]
export const PAPERS = ['#FFF7D6', '#DDF0E2', '#FBE1E8', '#E2EEF9', '#FFF0DC']
export const MAGNETS = ['#E2574C', '#4FA3E0', '#F2B632']
/** 黑板颜色随配色变一点 */
export const boardOf = (f: PxFrameIn): string => mix('#2B4A3A', hpal(f).line, 0.28)
export const hctx = (g: Ctx, f: PxFrameIn): HCtx => ({ g, p: f.look.p, f, S: Math.min(f.W, f.H), board: boardOf(f) })

export function hframe(f: PxFrameIn): { boards: Box[]; work: Box; strip: Box; tray: Box; lower: Box | null; portrait: boolean } {
  const { W, H } = f
  const S = Math.min(W, H)
  const p = f.look.p
  const portrait = isShortVideoPortrait(W / H)
  const fw = snap(S * 0.022, p)
  const sh = snap(Math.max(p * 10, S * (portrait ? 0.085 : 0.09) * f.look.capBand), p)
  const th = snap(Math.max(p * 4, S * 0.025), p)
  const gap = snap(S * 0.02, p)
  if (!portrait) {
    const board: Box = { x: W * 0.025, y: H * 0.035, w: W * 0.95, h: H * 0.86 }
    const tray: Box = { x: board.x - fw, y: board.y + board.h, w: board.w + fw * 2, h: th }
    const strip: Box = { x: board.x + fw * 2, y: board.y + board.h - sh - fw, w: board.w - fw * 4, h: sh }
    const top = board.y + fw * 2 + S * 0.045
    return { boards: [board], work: { x: board.x + fw * 2, y: top, w: board.w - fw * 4, h: strip.y - gap - top }, strip, tray, lower: null, portrait }
  }
  const [c0, c1] = editorCaptionRange(W / H)
  const cy = ((c0 + c1) / 2) * H
  const b1: Box = { x: W * 0.03, y: H * 0.025, w: W * 0.94, h: cy + sh / 2 - H * 0.025 }
  const tray: Box = { x: b1.x - fw, y: b1.y + b1.h, w: b1.w + fw * 2, h: th }
  const strip: Box = { x: b1.x + fw * 2, y: cy - sh / 2, w: b1.w - fw * 4, h: sh - fw }
  const b2: Box = { x: W * 0.03, y: tray.y + tray.h + gap, w: W * 0.94, h: H * 0.975 - (tray.y + tray.h + gap) }
  const top = b1.y + fw * 2 + S * 0.06
  return { boards: [b1, b2], work: { x: b1.x + fw * 2, y: top, w: b1.w - fw * 4, h: strip.y - gap - top }, strip, tray, lower: inset(b2, fw * 2), portrait }
}

/** 粉笔字：写完再撒一层黑板色颗粒 */
export function chalkText(c: HCtx, text: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'left', maxW?: number, font?: string): number {
  const { g, p } = c
  const w = pxText(g, text, x, y, size, { family: font ?? HBODY(c.f), weight: 900, color, align, maxW })
  const x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x
  dither(g, { x: x0, y: y - size * 0.6, w, h: size * 1.2 }, Math.max(1, p * 0.5), c.board, 0.07, Math.round(x + y))
  return w
}
/** 粉笔线：只画到 k（0–1） */
export function chalkLine(c: HCtx, x0: number, y0: number, x1: number, y1: number, color: string, k = 1): void {
  if (k <= 0) return
  pxLine(c.g, x0, y0, lerp(x0, x1, clamp01(k)), lerp(y0, y1, clamp01(k)), c.p, color)
}
/** 粉笔椭圆：从顶上顺时针画到 k */
export function chalkRing(c: HCtx, cx: number, cy: number, rx: number, ry: number, color: string, k = 1, wob = 0): void {
  const { g, p } = c
  const n = Math.max(12, Math.round((Math.PI * (rx + ry)) / p))
  g.fillStyle = color
  for (let i = 0; i < n * clamp01(k); i += 1) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2
    const j = wob ? Math.sin(i * 0.7) * wob : 0
    g.fillRect(snap(cx + Math.cos(a) * (rx + j), p), snap(cy + Math.sin(a) * (ry + j), p), p, p)
  }
}
export function chalkBox(c: HCtx, b: Box, color: string, k = 1): void {
  const per = 2 * (b.w + b.h)
  let left = per * clamp01(k)
  const seg: Array<[number, number, number, number, number]> = [
    [b.x, b.y, b.x + b.w, b.y, b.w],
    [b.x + b.w, b.y, b.x + b.w, b.y + b.h, b.h],
    [b.x + b.w, b.y + b.h, b.x, b.y + b.h, b.w],
    [b.x, b.y + b.h, b.x, b.y, b.h]
  ]
  for (const [x0, y0, x1, y1, len] of seg) {
    if (left <= 0) break
    chalkLine(c, x0, y0, x1, y1, color, left / len)
    left -= len
  }
}
export function chalkArrow(c: HCtx, x0: number, y0: number, x1: number, y1: number, color: string, k = 1): void {
  chalkLine(c, x0, y0, x1, y1, color, k)
  if (k < 1) return
  const a = Math.atan2(y1 - y0, x1 - x0)
  const L = c.p * 4
  chalkLine(c, x1, y1, x1 - Math.cos(a - 0.6) * L, y1 - Math.sin(a - 0.6) * L, color)
  chalkLine(c, x1, y1, x1 - Math.cos(a + 0.6) * L, y1 - Math.sin(a + 0.6) * L, color)
}
/** 粉笔五角星 */
export function chalkStar(c: HCtx, cx: number, cy: number, r: number, color: string, k = 1): void {
  for (let j = 0; j < 5; j += 1) {
    const a0 = (j / 5) * Math.PI * 2 - Math.PI / 2,
      a1 = ((j + 2) / 5) * Math.PI * 2 - Math.PI / 2
    chalkLine(c, cx + Math.cos(a0) * r, cy + Math.sin(a0) * r, cx + Math.cos(a1) * r, cy + Math.sin(a1) * r, color, k * 5 - j)
  }
}
export function magnet(c: HCtx, x: number, y: number, col: string): void {
  const d = snap(Math.max(c.p * 4, c.S * 0.022), c.p)
  pxPanel(c.g, { x: x - d / 2, y: y - d / 2, w: d, h: d }, c.p, { fill: col, line: shade(col, -0.4), notch: 2, hi: '#FFFFFF' })
}
/** 磁铁吸住的一张纸卡，返回纸面 */
export function paperCard(c: HCtx, b: Box, i: number): Box {
  const ci = pxPanel(c.g, b, c.p, { fill: PAPERS[i % PAPERS.length]!, line: '#BBB', notch: 0, shadow: 'rgba(0,0,0,0.3)' })
  magnet(c, b.x + b.w / 2, b.y, MAGNETS[i % MAGNETS.length]!)
  return ci
}
