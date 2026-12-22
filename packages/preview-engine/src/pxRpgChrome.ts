/** 风格13「像素冒险榜」的 RPG 窗口、能量条、HUD、画面分区 */
import { editorCaptionRange, isShortVideoPortrait } from './subtitleLayout'
import { drawPxIconC } from './pixelIcons'
import { clamp01, inset, pxPanel, pxText, setFont, shade, snap, type Box, type Ctx } from './pixelKit'
import type { PxFrameIn } from './pixelScene'
import { chapterAt } from './pxStyleKit'

export type RCtx = { g: Ctx; p: number; f: PxFrameIn; S: number }
export const rpal = (f: PxFrameIn) => f.look.pal
export const RUI = (f: PxFrameIn): string => f.look.th.titleFont
export const RBODY = (f: PxFrameIn): string => f.look.bodyFont
/** 窗口底色（藏青）、金边 */
export const NAVY = (f: PxFrameIn): string => shade(rpal(f).line, 0.08)
export const GOLD = (f: PxFrameIn): string => rpal(f).accent2
export const WHITE = '#FFFFFF'
export const dimOf = (f: PxFrameIn): string => shade(NAVY(f), 0.45)

export function rframe(f: PxFrameIn): { hud: Box; work: Box; dlg: Box; lower: Box | null; portrait: boolean } {
  const { W, H } = f
  const S = Math.min(W, H)
  const p = f.look.p
  const portrait = isShortVideoPortrait(W / H)
  const hudH = snap(Math.max(p * 12, S * (portrait ? 0.075 : 0.095)), p)
  const hud: Box = { x: W * 0.02, y: H * 0.015, w: W * 0.96, h: hudH }
  const dh = snap(Math.max(p * 14, S * (portrait ? 0.15 : 0.16) * f.look.capBand), p)
  const gap = snap(S * 0.022, p)
  if (!portrait) {
    const dlg: Box = { x: W * 0.06, y: H - dh - H * 0.025, w: W * 0.88, h: dh }
    return { hud, dlg, work: { x: W * 0.025, y: hud.y + hud.h + gap, w: W * 0.95, h: dlg.y - gap * 1.6 - (hud.y + hud.h + gap) }, lower: null, portrait }
  }
  const [c0, c1] = editorCaptionRange(W / H)
  const cy = ((c0 + c1) / 2) * H
  const dlg: Box = { x: W * 0.04, y: cy - dh / 2, w: W * 0.92, h: dh }
  const work: Box = { x: W * 0.03, y: hud.y + hud.h + gap, w: W * 0.94, h: dlg.y - gap * 1.6 - (hud.y + hud.h + gap) }
  const ly = dlg.y + dlg.h + gap
  return { hud, dlg, work, lower: { x: W * 0.03, y: ly, w: W * 0.94, h: H * 0.975 - ly }, portrait }
}

/** RPG 窗口：金色外框 + 藏青底 + 白色内线；有标题时左上压一块金色名牌。返回内容区 */
export function rwin(c: RCtx, b: Box, title = '', icon = ''): Box {
  const { g, p, f } = c
  const P = rpal(f)
  const o = pxPanel(g, b, p, { fill: GOLD(f), line: shade(P.line, -0.3), notch: 2, shadow: P.shadow, shadowK: 2 })
  const i = pxPanel(g, inset(o, p), p, { fill: NAVY(f), line: WHITE, notch: 1 })
  const top = title ? snap(Math.max(p * 7, Math.min(c.S * 0.045, b.h * 0.2)), p) : 0
  if (title) {
    setFont(g, top * 0.62, 700, RUI(f))
    const tw = Math.min(i.w - p * 4, g.measureText(title).width + top * (icon ? 1.9 : 1))
    const tb = { x: i.x + p * 2, y: i.y + p, w: tw, h: top }
    pxPanel(g, tb, p, { fill: GOLD(f), line: shade(P.line, -0.3), notch: 1 })
    if (icon) drawPxIconC(g, icon, tb.x + top * 0.55, tb.y + top / 2, top * 0.75, f.look.ip)
    pxText(g, title, tb.x + (icon ? top * 1.05 : top * 0.5), tb.y + top / 2, top * 0.62, { family: RUI(f), weight: 700, color: P.line, maxW: tw - top })
  }
  return { x: i.x + p * 3, y: i.y + p * 3 + (title ? top + p : 0), w: i.w - p * 6, h: i.h - p * 6 - (title ? top + p : 0) }
}
/** 一格一格的能量条 */
export function segBar(g: Ctx, b: Box, p: number, k: number, on: string, off: string): void {
  const n = Math.max(3, Math.floor(b.w / (p * 3)))
  const cw = b.w / n
  for (let i = 0; i < n; i += 1) {
    g.fillStyle = i < Math.round(n * clamp01(k)) ? on : off
    g.fillRect(snap(b.x + i * cw, p), b.y, Math.max(p, snap(cw - p, p)), b.h)
  }
}
/** 宝箱（open 0–1 盖子翻开） */
export function chest(g: Ctx, cx: number, cy: number, s: number, open: number, gold: string, p: number): void {
  const w = snap(s, p),
    h = snap(s * 0.7, p)
  const x = snap(cx - w / 2, p),
    y = snap(cy - h / 2, p)
  g.fillStyle = '#8A5A2B'
  g.fillRect(x, y + h * 0.35, w, h * 0.65)
  g.fillStyle = '#5E3A17'
  g.fillRect(x, y + h * 0.35, w, p)
  const lid = snap(h * 0.35, p)
  g.fillStyle = '#A06A35'
  g.fillRect(x, snap(y + h * 0.35 - lid - open * lid * 0.8, p), w, lid)
  g.fillStyle = gold
  g.fillRect(snap(cx - p * 2, p), y + h * 0.3, p * 4, p * 4)
  g.fillRect(x, y + h * 0.65, w, p)
  if (open > 0.5) {
    g.fillStyle = 'rgba(255,230,120,0.6)'
    g.fillRect(x + p * 2, snap(y - h * 0.8 * open, p), w - p * 4, snap(h * 0.8 * open + h * 0.35, p))
  }
}
/** 往右下的小三角（对话框的 ▼） */
export function tri(g: Ctx, x: number, y: number, p: number, color: string): void {
  g.fillStyle = color
  for (let r = 0; r < 3; r += 1) g.fillRect(snap(x - (3 - r) * p, p), snap(y - (3 - r) * p, p), (3 - r) * 2 * p, p)
}
export function hud(g: Ctx, f: PxFrameIn): void {
  const fr = rframe(f)
  const p = f.look.p
  const P = rpal(f)
  const c: RCtx = { g, p, f, S: Math.min(f.W, f.H) }
  const i = rwin(c, fr.hud)
  const { list, i: ci } = chapterAt(f)
  const av = snap(i.h, p)
  pxPanel(g, { x: i.x, y: i.y, w: av, h: av }, p, { fill: P.accentSoft, line: GOLD(f), notch: 1 })
  drawPxIconC(g, 'user', i.x + av / 2, i.y + av / 2, av * 0.8, f.look.ip)
  const fs = i.h * 0.36
  pxText(g, `主播  LV.${ci + 1}`, i.x + av + p * 3, i.y + i.h * 0.25, fs, { family: RUI(f), weight: 700, color: WHITE })
  const bw = Math.min(i.w * 0.22, c.S * 0.3)
  const k = clamp01(f.t / Math.max(0.1, f.dur))
  pxText(g, 'HP', i.x + av + p * 3, i.y + i.h * 0.72, fs * 0.8, { family: RUI(f), color: '#FF8A80' })
  segBar(g, { x: i.x + av + p * 3 + fs * 1.4, y: i.y + i.h * 0.6, w: bw, h: snap(i.h * 0.22, p) }, p, 1 - k * 0.15, '#E2574C', shade(NAVY(f), 0.2))
  const mx = i.x + av + p * 6 + fs * 1.4 + bw
  pxText(g, 'XP', mx, i.y + i.h * 0.72, fs * 0.8, { family: RUI(f), color: '#8EC6EA' })
  segBar(g, { x: mx + fs * 1.4, y: i.y + i.h * 0.6, w: bw, h: snap(i.h * 0.22, p) }, p, k, '#4FA3E0', shade(NAVY(f), 0.2))
  const stage = `第 ${ci + 1} 关 · ${f.look.subtitle || list[ci]?.name || ''}`
  pxText(g, f.look.title, i.x + i.w * 0.72, i.y + i.h * 0.3, fs * 1.0, { family: RUI(f), weight: 700, color: GOLD(f), align: 'center', maxW: i.w * 0.26 })
  pxText(g, stage, i.x + i.w * 0.72, i.y + i.h * 0.74, fs * 0.85, { family: RUI(f), weight: 700, color: WHITE, align: 'center', maxW: i.w * 0.26 })
  let n = 0
  f.scenes.forEach((s) => {
    if (s.t <= f.t) n += 1
  })
  drawPxIconC(g, 'coin', i.x + i.w - i.h * 1.9, i.y + i.h / 2 - (Math.floor(f.t * 2) % 2) * p, i.h * 0.7, f.look.ip)
  pxText(g, String(n * 10).padStart(4, '0'), i.x + i.w - p, i.y + i.h / 2, fs * 1.05, { family: RUI(f), weight: 700, color: WHITE, align: 'right' })
}
