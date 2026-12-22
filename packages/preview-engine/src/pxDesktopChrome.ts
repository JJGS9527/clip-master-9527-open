/** 风格12「像素窗口台」的窗口、任务栏、画面分区（词排法、演示、整帧都用） */
import { editorCaptionRange, isShortVideoPortrait } from './subtitleLayout'
import { drawPxIconC } from './pixelIcons'
import { pxPanel, pxText, shade, snap, type Box, type Ctx } from './pixelKit'
import type { PxFrameIn } from './pixelScene'

export type DCtx = { g: Ctx; p: number; f: PxFrameIn; S: number }
export const dpal = (f: PxFrameIn) => f.look.pal
export const DFONT = (f: PxFrameIn): string => f.look.th.titleFont
export const DBODY = (f: PxFrameIn): string => f.look.bodyFont
export const SEL = 'rgba(80,140,230,0.3)'
export const SEL_LINE = 'rgba(60,110,210,0.95)'

export function dframe(f: PxFrameIn): { bar: Box; work: Box; lower: Box | null; icons: Box | null; portrait: boolean } {
  const { W, H } = f
  const S = Math.min(W, H)
  const p = f.look.p
  const portrait = isShortVideoPortrait(W / H)
  const bh = snap(Math.max(p * 10, S * (portrait ? 0.1 : 0.085) * f.look.capBand), p)
  const [c0, c1] = editorCaptionRange(W / H)
  const cy = portrait ? ((c0 + c1) / 2) * H : H - bh / 2
  const bar: Box = portrait ? { x: W * 0.03, y: cy - bh / 2, w: W * 0.94, h: bh } : { x: 0, y: H - bh, w: W, h: bh }
  const gap = snap(S * 0.025, p)
  const iconsW = portrait ? 0 : S * 0.13
  const x0 = portrait ? W * 0.035 : iconsW + W * 0.012
  const work: Box = { x: x0, y: H * 0.04, w: W - x0 - W * 0.025, h: bar.y - gap - H * 0.04 }
  const lower = portrait ? { x: W * 0.035, y: bar.y + bar.h + gap, w: W * 0.93, h: H * 0.965 - (bar.y + bar.h + gap) } : null
  return { bar, work, lower, icons: portrait ? null : { x: W * 0.01, y: H * 0.05, w: iconsW, h: bar.y - H * 0.08 }, portrait }
}

/** 标题栏高 */
export const titleH = (c: DCtx, b: Box): number => snap(Math.max(c.p * 7, Math.min(c.S * 0.04, b.h * 0.18)), c.p)
/** 一个窗口：标题栏（图标 + 标题 + 三个按钮）+ 内容区，返回内容区 */
export function win(c: DCtx, b: Box, title: string, icon: string, active = true, fill = '#FFFFFF'): Box {
  const { g, p, f } = c
  const P = dpal(f)
  const inner = pxPanel(g, b, p, { fill, line: P.line, notch: 1, shadow: P.shadow, shadowK: 2 })
  const th = titleH(c, b)
  g.fillStyle = active ? P.tab : shade(P.tab, 0.45)
  g.fillRect(inner.x, inner.y, inner.w, th)
  g.fillStyle = P.line
  g.fillRect(inner.x, inner.y + th, inner.w, p)
  drawPxIconC(g, icon, inner.x + th * 0.6, inner.y + th / 2, th * 0.72, { ...f.look.ip, o: '#FFFFFF' })
  pxText(g, title, inner.x + th * 1.15, inner.y + th / 2, th * 0.55, { family: DFONT(f), weight: 700, color: '#FFFFFF', maxW: inner.w - th * 4.2 })
  const bs = snap(th * 0.6, p)
  ;['_', '□', '×'].forEach((s, i) => {
    const bx = { x: inner.x + inner.w - (3 - i) * (bs + p * 2) - p, y: inner.y + (th - bs) / 2, w: bs + p, h: bs }
    pxPanel(g, bx, p, { fill: i === 2 ? '#E2574C' : shade(P.tab, 0.25), notch: 0 })
    pxText(g, s, bx.x + bx.w / 2, bx.y + bx.h / 2, bs * 0.8, { family: DFONT(f), color: '#FFFFFF', align: 'center' })
  })
  return { x: inner.x + p * 2, y: inner.y + th + p * 3, w: inner.w - p * 4, h: inner.h - th - p * 5 }
}
/** 普通按钮 */
export function button(c: DCtx, b: Box, label: string, pressed = false): void {
  const { g, p, f } = c
  const P = dpal(f)
  pxPanel(g, { ...b, y: b.y + (pressed ? p : 0) }, p, { fill: pressed ? shade(P.panel, -0.15) : P.panel, line: P.line, notch: 1, shadow: pressed ? undefined : P.shadow })
  pxText(g, label, b.x + b.w / 2, b.y + b.h / 2 + (pressed ? p : 0), b.h * 0.5, { family: DFONT(f), weight: 700, color: P.ink, align: 'center', maxW: b.w - p * 2 })
}
/** 进度条（一格格的块） */
export function blocks(c: DCtx, b: Box, k: number): void {
  const { g, p, f } = c
  const P = dpal(f)
  pxPanel(g, b, p, { fill: '#FFFFFF', line: P.line, notch: 0 })
  for (let x = 0; x < (b.w - p * 2) * Math.max(0, Math.min(1, k)); x += p * 3) {
    g.fillStyle = P.accent
    g.fillRect(snap(b.x + p + x, p), b.y + p, p * 2, b.h - p * 2)
  }
}
/** 一行字，**重点** 换色，居中（按实际画出来的宽度往后排） */
export function segText(g: Ctx, text: string, cx: number, cy: number, fs: number, font: string, ink: string, hot: string): void {
  const parts = text.split('**')
  // 像素字体只在 12 的整数倍上清楚；字小于 24 时不取整，字号参数在小画面上也拧得动
  const exact = fs < 24 ? { maxW: 1e9 } : {}
  let w = 0
  g.save()
  g.globalAlpha = 0
  parts.forEach((s) => {
    if (s) w += pxText(g, s, 0, 0, fs, { family: font, weight: 800, ...exact })
  })
  g.restore()
  let x = cx - w / 2
  parts.forEach((s, i) => {
    if (!s) return
    x += pxText(g, s, x, cy, fs, { family: font, weight: 800, color: i % 2 ? hot : ink, ...exact })
  })
}
/** 像素光标（箭头） */
export function cursor(g: Ctx, x: number, y: number, p: number): void {
  const rows = ['o.......', 'oo......', 'owo.....', 'owwo....', 'owwwo...', 'owwwwo..', 'owwwwwo.', 'owwwoooo', 'owoowo..', 'oo..owo.', 'o...owo.', '.....oo.']
  const cell = Math.max(1, Math.round(p * 0.9))
  rows.forEach((row, j) =>
    [...row].forEach((ch, i) => {
      if (ch === '.') return
      g.fillStyle = ch === 'o' ? '#111' : '#FFF'
      g.fillRect(snap(x, cell) + i * cell, snap(y, cell) + j * cell, cell, cell)
    })
  )
}
