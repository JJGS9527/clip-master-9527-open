/**
 * 讲解板白板风场景的公共件：标题（居中 + 手绘双线，重点词红色手绘圈）、手写字（牛皮纸 / 软木板上加浅色描边）、印章与小图标的预设位置。
 * 场景按整页画：1080 宽、内容到 y 1190（下面是字幕和右下人物相框）。
 */
import { boardMark } from './fxBoardKit'
import { jit, ramp, setFace, type C, type White } from './fxBoardTheme'
import { handCircle, inkPath, stampRound } from './fxBoardHand'
import { drawSegs, fitRich, segsOf, textWidth, type Seg, type TStyle } from './fxBoardText'
import type { BoardSpec } from './fxBoardSpec'

export const PAGE_W = 1080
export const PAGE_H = 1190

/** 标题：居中马克笔字，下面一条手绘双线；** 包住的字在 hlAt 被红色手绘圈框住。返回占到的底边 y */
export function whiteTitle(c: C, w: White, s: BoardSpec, cx = 540, y = 150, size = 76, maxW = 900): number {
  const p = ramp(s.t, s.times.titleAt ?? 0, 0.4)
  if (p <= 0 || !s.title) return y
  const st: TStyle = { family: w.titleFont, size, color: w.ink }
  const fit = fitRich(c, s.title, st, maxW, 2, 44)
  const hl = ramp(s.t, s.times.hlAt ?? 0.55, 0.45, (q) => q)
  const lh = fit.size * 1.25
  const sst = { ...st, size: fit.size }
  let widest = 0
  c.save()
  c.globalAlpha *= p
  fit.lines.forEach((line, i) => {
    const ly = y + i * lh
    const lw = line.reduce((a, g) => a + textWidth(c, g.s, sst), 0)
    widest = Math.max(widest, lw)
    drawSegs(c, line.map((g): Seg => ({ s: g.s, hot: false })), cx, ly, sst, 'center')
    let x = cx - lw / 2
    line.forEach((g, j) => {
      const gw = textWidth(c, g.s, sst)
      if (g.hot && g.s.trim()) handCircle(c, x + gw / 2, ly, gw / 2 + fit.size * 0.32, fit.size * 0.62, hl, w.red, 5, 'tt' + i + '-' + j)
      x += gw
    })
  })
  const by = y + (fit.lines.length - 1) * lh + fit.size * 0.78
  const half = Math.min(maxW, widest + 60) / 2
  const lp = ramp(s.t, (s.times.titleAt ?? 0) + 0.15, 0.5, (q) => q)
  inkPath(c, [[cx - half, by + jit(w, 'tl1', 2)], [cx, by + 3], [cx + half, by - 2]], lp, w.ink, 4)
  inkPath(c, [[cx - half + 24, by + 13], [cx + 10, by + 15], [cx + half - 16, by + 11 + jit(w, 'tl2', 2)]], ramp(s.t, (s.times.titleAt ?? 0) + 0.3, 0.5, (q) => q), w.ink, 3)
  c.restore()
  return by + 20
}
/** 手写字（智莽行 / 龙藏体…），在牛皮纸上加浅色描边 */
export function handText(c: C, w: White, text: string, x: number, y: number, size: number, color: string, p = 1, align: CanvasTextAlign = 'left', maxW = 900): void {
  if (!text || p <= 0) return
  setFace(c, w.handFont, size, 400)
  c.textAlign = align
  c.textBaseline = 'middle'
  const chars = Array.from(text)
  const n = Math.max(1, Math.round(chars.length * Math.min(1, p)))
  const shown = chars.slice(0, n).join('')
  const full = c.measureText(text).width
  const k = full > maxW ? maxW / full : 1
  // 一个字一个字写出来：左端固定，写出来的部分不跟着挪
  const ox = align === 'center' ? -full / 2 : align === 'right' ? -full : 0
  c.save()
  c.translate(x, y)
  c.rotate(-0.03)
  c.scale(k, k)
  c.textAlign = 'left'
  if (w.halo) {
    c.lineWidth = size * 0.16
    c.lineJoin = 'round'
    c.strokeStyle = 'rgba(255,248,232,0.92)'
    c.strokeText(shown, ox, 0)
  }
  c.fillStyle = color
  c.fillText(shown, ox, 0)
  c.restore()
}
/** 多行手写：按每行最多 per 个字断行，从上往下逐字写出来（p 0→1 是整段的进度） */
export function handLines(c: C, w: White, text: string, x: number, y: number, size: number, color: string, p: number, per: number, align: CanvasTextAlign = 'left', maxW = 900): number {
  const chars = Array.from(text)
  const rows: string[] = []
  for (let i = 0; i < chars.length; i += per) rows.push(chars.slice(i, i + per).join(''))
  let left = Math.round(chars.length * Math.min(1, Math.max(0, p)))
  rows.forEach((r, i) => {
    const n = Math.min(Array.from(r).length, left)
    left -= n
    if (n > 0) handText(c, w, r, x, y + i * size * 1.3, size, color, n / Array.from(r).length, align, maxW)
  })
  return rows.length
}
/** 便签上的字：马克笔字，自动缩小到放得下 */
export function noteText(c: C, w: White, text: string, cx: number, cy: number, maxW: number, size: number, color = w.ink, lines = 2): void {
  const st: TStyle = { family: w.titleFont, size, color, hot: w.red }
  const fit = fitRich(c, text, st, maxW, lines, size * 0.5)
  const lh = fit.size * 1.2
  fit.lines.forEach((l, i) => drawSegs(c, l, cx, cy - ((fit.lines.length - 1) * lh) / 2 + i * lh, { ...st, size: fit.size }, 'center'))
}
const POS: Record<string, [number, number]> = { title: [975, 105], tr: [940, 330], tl: [140, 330], mr: [975, 700], ml: [105, 700], bl: [140, 1110], mid: [540, 700] }
/** 场景通用：小图标（灯泡 / 问号 / 火…）和印章（右上角圆形双圈章） */
export function decorations(c: C, w: White, s: BoardSpec): void {
  for (const d of s.doodles) {
    const p = ramp(s.t, d.at, 0.5)
    const [x, y] = POS[d.pos] ?? POS.title!
    const kind = d.kind === 'check' ? 'check' : d.kind
    boardMark(c, kind as Parameters<typeof boardMark>[1], x + jit(w, 'dx' + d.kind, 8), y, 90, p, w.red)
  }
  if (s.stamp) {
    const [x, y] = POS[s.stamp.pos] ?? POS.tr!
    stampRound(c, w, x, y, 74, s.stamp.text, ramp(s.t, s.stamp.at, 0.35, (q) => q), w.red)
  }
}
export const plainSegs = segsOf
