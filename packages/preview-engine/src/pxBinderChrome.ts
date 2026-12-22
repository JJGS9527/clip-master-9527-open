/** 风格14「像素资料夹」的画面分区、箭头标签、胶带、回形针、红勾 */
import { editorCaptionRange, isShortVideoPortrait } from './subtitleLayout'
import { alpha, measure, pxText, shade, snap, type Box, type Ctx } from './pixelKit'
import type { PxFrameIn } from './pixelScene'
import type { PxRole } from './pixelThemes'

export type BCtx = { g: Ctx; p: number; f: PxFrameIn; S: number }
export const bpal = (f: PxFrameIn) => f.look.pal
export const BTITLE = (f: PxFrameIn): string => f.look.th.titleFont
export const BBODY = (f: PxFrameIn): string => f.look.bodyFont
export const RED = '#C8372D'
export const TAPES = ['#F2D48A', '#BFE0C8', '#F4C2CC', '#BFDDF5']
export const NOTES = ['#FFE97A', '#BFE0C8', '#F4C2CC', '#BFDDF5']

export function bframe(f: PxFrameIn): { cover: Box; page: Box; tabs: Box; work: Box; strip: Box; lower: Box | null; portrait: boolean } {
  const { W, H } = f
  const S = Math.min(W, H)
  const p = f.look.p
  const portrait = isShortVideoPortrait(W / H)
  const tabW = snap(S * (portrait ? 0.08 : 0.07), p)
  const cover: Box = { x: W * 0.025, y: H * (portrait ? 0.03 : 0.05), w: W * 0.95 - tabW, h: H * (portrait ? 0.95 : 0.92) }
  const ring = snap(S * 0.055, p)
  const page: Box = { x: cover.x + ring, y: cover.y + p * 3, w: cover.w - ring - p * 3, h: cover.h - p * 6 }
  const tabs: Box = { x: cover.x + cover.w, y: page.y + S * 0.06, w: tabW, h: page.h - S * 0.12 }
  const m = snap(S * 0.03, p)
  const sh = snap(Math.max(p * 10, S * (portrait ? 0.085 : 0.09) * f.look.capBand), p)
  const gap = snap(S * 0.022, p)
  const top = page.y + snap(S * 0.06, p)
  if (!portrait) {
    const strip: Box = { x: page.x + m * 2, y: page.y + page.h - sh - m, w: page.w - m * 4, h: sh }
    return { cover, page, tabs, strip, work: { x: page.x + m, y: top, w: page.w - m * 2, h: strip.y - gap - top }, lower: null, portrait }
  }
  const [c0, c1] = editorCaptionRange(W / H)
  const cy = ((c0 + c1) / 2) * H
  const strip: Box = { x: page.x + m, y: cy - sh / 2, w: page.w - m * 2, h: sh }
  const ly = strip.y + strip.h + gap
  return { cover, page, tabs, strip, work: { x: page.x + m, y: top, w: page.w - m * 2, h: strip.y - gap - top }, lower: { x: page.x + m, y: ly, w: page.w - m * 2, h: page.y + page.h - m - ly }, portrait }
}
/** 箭头色块（方块 + 尖头），返回宽 */
export function arrowBlock(g: Ctx, x: number, y: number, w: number, h: number, p: number, col: string, line: string): void {
  g.fillStyle = col
  g.fillRect(snap(x, p), snap(y, p), snap(w, p), snap(h, p))
  for (let k = 0; k < h / 2; k += p) g.fillRect(snap(x + w + k, p), snap(y + k, p), p, snap(h - k * 2, p))
  g.fillStyle = line
  g.fillRect(snap(x, p), snap(y, p), p, snap(h, p))
}
/** 箭头标签：写分区名；返回标签右边（宽块）或下面（窄块）留给内容的区域 */
export function arrowTag(c: BCtx, b: Box, r: PxRole): Box {
  const { g, p, f } = c
  const P = bpal(f)
  if (!f.look.labels) return b
  const text = f.look.labelText[r] || ''
  if (!text) return b
  const wide = b.w > b.h * 1.5
  const cols = [P.accent, P.accent2, '#4FA3E0', '#E98AA0', shade(P.accent, 0.3)]
  const col = cols[Math.max(0, ['H', 'K', 'E', 'L', 'P', 'G', 'N'].indexOf(r)) % cols.length]!
  const th = snap(Math.max(p * 8, Math.min(c.S * 0.05, wide ? b.h * 0.42 : b.h * 0.16)), p)
  const fs = th * 0.55
  const tw = Math.min(wide ? b.w * 0.26 : b.w * 0.7, measure(g, text, fs, 800, BTITLE(f)) + th * 1.1)
  const y = wide ? b.y + Math.min(b.h * 0.12, p * 4) : b.y
  g.fillStyle = P.shadow
  g.fillRect(snap(b.x + p, p), snap(y + p, p), snap(tw, p), th)
  arrowBlock(g, b.x, y, tw, th, p, col, P.line)
  pxText(g, text, b.x + p * 3, y + th / 2, fs, { family: BTITLE(f), weight: 800, color: P.line, maxW: tw - p * 4 })
  if (wide) return { x: b.x + tw + th * 0.5 + p * 3, y: b.y, w: b.w - tw - th * 0.5 - p * 3, h: b.h }
  return { x: b.x, y: y + th + p * 2, w: b.w, h: b.h - th - p * 2 }
}
export function tape(g: Ctx, x: number, y: number, w: number, p: number, col: string): void {
  g.fillStyle = col
  g.fillRect(snap(x - w / 2, p), snap(y - p * 2, p), snap(w, p), p * 4)
  g.fillStyle = 'rgba(255,255,255,0.35)'
  g.fillRect(snap(x - w / 2, p), snap(y - p * 2, p), snap(w, p), p)
}
export function clip(g: Ctx, x: number, y: number, h: number, p: number): void {
  const w = snap(h * 0.35, p)
  g.fillStyle = '#7D8590'
  const X = snap(x, p),
    Y = snap(y, p)
  g.fillRect(X, Y, p, h)
  g.fillRect(X + w, Y + p * 2, p, h - p * 2)
  g.fillRect(X, Y, w, p)
  g.fillRect(X, Y + h, w + p, p)
  g.fillRect(X + p * 2, Y + p * 3, p, h * 0.6)
}
/** 红笔勾 */
export function tick(g: Ctx, x: number, y: number, s: number, p: number): void {
  g.fillStyle = RED
  const q = Math.max(p, snap(s / 6, p))
  for (let k = 0; k < 3; k += 1) g.fillRect(snap(x + q * k, p), snap(y + q * k, p), q, q)
  for (let k = 0; k < 5; k += 1) g.fillRect(snap(x + q * (2 + k), p), snap(y + q * (2 - k), p), q, q)
}
/** 方格纸底纹 */
export function grid(c: BCtx, bx: Box): void {
  const { g, p } = c
  g.fillStyle = alpha('#4FA3E0', 0.18)
  const cell = snap(Math.max(p * 3, c.S * 0.02), p)
  for (let x = bx.x; x <= bx.x + bx.w; x += cell) g.fillRect(snap(x, p), bx.y, Math.max(1, p * 0.5), bx.h)
  for (let y = bx.y; y <= bx.y + bx.h; y += cell) g.fillRect(bx.x, snap(y, p), bx.w, Math.max(1, p * 0.5))
}
/** 印章（不放大：墨一点点渗出来） */
export function stampInk(g: Ctx, b: Box, k: number, p: number, paper: string, draw: () => void): void {
  if (k <= 0) return
  g.save()
  g.globalAlpha *= k < 1 ? 0.35 + 0.55 * k : 0.9
  g.translate(0, k < 0.4 ? -p : 0)
  draw()
  g.restore()
  // 墨没渗满的地方用纸色盖掉一部分
  const left = 1 - Math.min(1, k)
  if (left > 0) {
    g.save()
    g.fillStyle = paper
    const n = Math.round((b.w * b.h) / (p * p) * 0.6 * left)
    for (let i = 0; i < n; i += 1) {
      const h1 = Math.sin(i * 12.9898 + 78.233) * 43758.5453
      const h2 = Math.sin(i * 39.3468 + 11.135) * 24634.6345
      g.fillRect(snap(b.x + (h1 - Math.floor(h1)) * b.w, p), snap(b.y + (h2 - Math.floor(h2)) * b.h, p), p, p)
    }
    g.restore()
  }
}
