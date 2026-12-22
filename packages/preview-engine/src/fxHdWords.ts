/**
 * 手绘讲解台的关键词摆放方式 K01–K24：管的是字怎么排（环绕、并列、阶梯、导图、圈出引线、公式、箭头链、便签墙、金字塔…），颜色走主题。
 * 每个画法只在给的格子里排；P16「中央环绕」那种版式会把主画面小窗作为 avoid 传进来，词绕着小窗排。
 * 条目逐个出现（itemAt），「逐条出现」入场时更慢。
 */
import type { Box } from './fxCleanKit'
import {
  arrow, back, chars, charsW, clamp, clamp01, cols, ellShape, hdBox, hdLine, hdPara, hits, inkFill, inkStroke, itemAt, marker, pill, polyShape, prog, rnd, rows, scribbleRing, waveLine,
  type Ctx, type HdEnv
} from './fxHdKit'
export type HdItem = { id: string; title: string; items: string[]; note: string; value: string; tag: string; mood: string; media?: number; anim: string; out: string; sec?: number }
export type HdExtra = { avoid: Box | null; pics: Array<{ img: CanvasImageSource; iw: number; ih: number } | null> }
export type HdPainter = (c: Ctx, b: Box, d: HdItem, e: HdEnv, x: HdExtra) => void
const PI = Math.PI
/** 第 i 个词出现的进度（0..1，带回弹） */
const at = (e: HdEnv, i: number, d = 0.32): number => back(prog(e.t, itemAt(i), d))
const fsOf = (b: Box, e: HdEnv, k = 1): number => clamp(Math.min(b.w, b.h) * 0.12 * k, e.S * 0.034, e.S * 0.088)
/** 以 (cx, cy) 为中心按 k 缩放画 */
function grow(c: Ctx, cx: number, cy: number, k: number, fn: () => void): void {
  if (k <= 0.01) return
  c.save()
  c.translate(cx, cy)
  c.scale(k, k)
  c.translate(-cx, -cy)
  c.globalAlpha *= clamp01(k * 2)
  fn()
  c.restore()
}
const accOf = (e: HdEnv, i: number): string => e.th.acc[i % e.th.acc.length] as string
/** 标题（格子顶上一行马克笔大字，末尾问号染红），返回下面剩的框 */
function heading(c: Ctx, b: Box, d: HdItem, e: HdEnv, size: number): Box {
  if (!d.title) return b
  const t = d.title.replace(/([？?])$/, '**$1**')
  hdLine(c, t, b.x, b.y + size * 0.6, size, e, { maxW: b.w })
  const w = Math.min(b.w, charsW(c, chars(t), size, e.font))
  waveLine(c, b.x, b.x + w * 0.72, b.y + size * 1.25, e, e.th.red, prog(e.t, 0.15, 0.5), e.S * 0.003)
  return { x: b.x, y: b.y + size * 1.7, w: b.w, h: b.h - size * 1.7 }
}
const words = (d: HdItem, def: string[]): string[] => (d.items.length ? d.items : def)
const K01: HdPainter = (c, b, d, e, x) => {
  const ws = words(d, ['硬切', '叠化', '字卡', '转场', '音效'])
  const ring = x.avoid
  const cx = ring ? ring.x + ring.w / 2 : b.x + b.w / 2
  const cy = ring ? ring.y + ring.h / 2 : b.y + b.h / 2
  const fs = fsOf(b, e, ring ? 0.75 : 0.85)
  const rx = ring ? Math.min(cx - b.x, b.x + b.w - cx) - fs * 2.6 : b.w * 0.34
  const ry = ring ? Math.min(cy - b.y, b.y + b.h - cy) - fs * 1.1 : b.h * 0.34
  ws.forEach((w, i) => {
    const a = -PI / 2 + (i / ws.length) * PI * 2
    const px = cx + Math.cos(a) * rx
    const py = cy + Math.sin(a) * ry
    const k = at(e, i)
    arrow(c, cx + Math.cos(a) * (ring ? ring.w * 0.62 : fs * 2.2), cy + Math.sin(a) * (ring ? ring.h * 0.62 : fs * 1.4), px - Math.cos(a) * fs * 1.4, py - Math.sin(a) * fs * 0.9, e, { k: prog(e.t, itemAt(i), 0.3), bend: 0.08, head: fs * 0.3, lw: e.lw * 0.7 })
    grow(c, px, py, k, () => pill(c, w, px, py, fs, accOf(e, i), e, 'center', { maxW: b.w * 0.42 }))
  })
  if (!ring) {
    const t = d.title || '剪辑点'
    const r = Math.max(fs * 1.9, charsW(c, chars(t), fs * 1.1, e.font) * 0.62)
    grow(c, cx, cy, back(prog(e.t, 0.05, 0.35)), () => {
      const sh = ellShape(cx, cy, r, r * 0.72, e, e.seed + 3)
      inkFill(c, sh, '#ffffff', e)
      inkStroke(c, sh, e)
      hdLine(c, t, cx, cy, fs * 1.1, e, { align: 'center', maxW: r * 1.8 })
    })
  }
}
const K02: HdPainter = (c, b, d, e) => {
  const ws = words(d, ['硬切？', '叠化？', '字卡？'])
  const fs = fsOf(b, e, 0.8)
  const rest = heading(c, b, d, e, fs * 1.35)
  const per = Math.min(ws.length, Math.max(1, Math.floor(rest.w / (fs * 5.2))))
  const nr = Math.ceil(ws.length / per)
  rows(rest, nr, fs * 0.6).forEach((row, r) => {
    const cs = cols(row, per, fs * 0.6)
    cs.forEach((cb, j) => {
      const i = r * per + j
      const w = ws[i]
      if (!w) return
      const px = cb.x + cb.w / 2
      const py = cb.y + Math.min(cb.h / 2, fs * 1.6)
      inkStroke(c, polyShape([{ x: px, y: rest.y - fs * 0.2 }, { x: px, y: py - fs * 0.85 }], false, e, e.seed + i, 0.2), e, e.th.red, e.lw * 0.6)
      grow(c, px, py, at(e, i), () => pill(c, w.replace(/([？?])$/, '**$1**'), px, py, fs, accOf(e, i), e, 'center', { maxW: cb.w }))
    })
  })
}
const K03: HdPainter = (c, b, d, e) => {
  const ws = words(d, ['先定结构', '再定节奏', '最后包装'])
  const fs = fsOf(b, e, 0.8)
  const rest = heading(c, b, d, e, fs * 1.3)
  const rs = rows(rest, ws.length, fs * 0.5)
  rs.forEach((r, i) => {
    const h = Math.min(r.h, fs * 2.1)
    const bb = { x: r.x, y: r.y + (r.h - h) / 2, w: r.w, h }
    const k = prog(e.t, itemAt(i), 0.35)
    if (k <= 0) return
    c.save()
    c.translate(-(1 - k) * e.S * 0.08, 0)
    c.globalAlpha *= k
    hdBox(c, bb, e, { fill: '#ffffff', r: h * 0.25, shadow: 0.6 })
    const tab = { x: bb.x, y: bb.y, w: h * 0.42, h }
    c.save()
    c.fillStyle = accOf(e, i)
    c.fillRect(tab.x + e.lw, tab.y + e.lw, tab.w - e.lw, tab.h - e.lw * 2)
    c.restore()
    hdLine(c, ws[i] ?? '', bb.x + h * 0.7, bb.y + h / 2, fs, e, { maxW: bb.w - h })
    c.restore()
  })
}
const K04: HdPainter = (c, b, d, e) => {
  const ws = words(d, ['看数据', '找原因', '改封面', '再测试'])
  const n = ws.length
  const fs = fsOf(b, e, 0.72)
  const stepW = b.w / (n + 0.6)
  const stepH = (b.h - fs * 2) / Math.max(1, n - 1)
  ws.forEach((w, i) => {
    const px = b.x + stepW * (i + 0.8)
    const py = b.y + fs * 1.1 + stepH * i
    if (i > 0) arrow(c, px - stepW + fs * 1.6, py - stepH + fs * 0.6, px - fs * 1.6, py - fs * 0.5, e, { k: prog(e.t, itemAt(i) - 0.1, 0.25), head: fs * 0.3, lw: e.lw * 0.7 })
    grow(c, px, py, at(e, i), () => pill(c, w, px, py, fs, accOf(e, i), e, 'center', { maxW: stepW * 1.5 }))
  })
}
const K05: HdPainter = (c, b, d, e) => {
  const ws = words(d, ['问题', '情绪', '对比', '反差'])
  const fs = fsOf(b, e, 0.75)
  const wide = b.w > b.h * 1.2
  const cx = b.x + (wide ? b.w * 0.24 : b.w / 2)
  const cy = b.y + (wide ? b.h / 2 : b.h * 0.2)
  const t = d.title || '好封面'
  const n = ws.length
  ws.forEach((w, i) => {
    const u = n > 1 ? i / (n - 1) : 0.5
    const px = wide ? b.x + b.w * 0.74 : b.x + b.w * (0.16 + 0.68 * u)
    const py = wide ? b.y + b.h * (0.12 + 0.76 * u) : b.y + b.h * (0.62 + 0.22 * (i % 2))
    arrow(c, cx + (wide ? fs * 2.4 : 0), cy + (wide ? 0 : fs * 1.2), px - (wide ? fs * 2.4 : 0), py - (wide ? 0 : fs * 0.9), e, { k: prog(e.t, itemAt(i), 0.3), bend: wide ? (u - 0.5) * -0.3 : 0.1, head: fs * 0.3, lw: e.lw * 0.7 })
    grow(c, px, py, at(e, i), () => pill(c, w, px, py, fs, accOf(e, i), e, 'center', { maxW: wide ? b.w * 0.44 : b.w / Math.max(2, n) * 1.6 }))
  })
  grow(c, cx, cy, back(prog(e.t, 0.05, 0.35)), () => {
    const bb = { x: cx - fs * 2.6, y: cy - fs * 1.1, w: fs * 5.2, h: fs * 2.2 }
    hdBox(c, bb, e, { fill: e.th.red, r: fs * 0.5 })
    hdLine(c, t, cx, cy, fs * 1.05, e, { align: 'center', color: '#ffffff', maxW: bb.w * 0.9 })
  })
}
const K06: HdPainter = (c, b, d, e) => {
  const ws = words(d, ['标题', '缩略图', '被忽略', '先被看到'])
  const fs = fsOf(b, e, 1.1)
  const half = cols(b, 2, fs * 1.2)
  waveLine(c, b.x + b.w / 2, b.x + b.w / 2 + 1, b.y, e, e.th.ink, 0)
  inkStroke(c, polyShape([{ x: b.x + b.w / 2, y: b.y + b.h * 0.1 }, { x: b.x + b.w / 2, y: b.y + b.h * 0.9 }], false, e, e.seed + 2, 0.8), e, e.th.ink, e.lw * 0.8)
  half.forEach((h, i) => {
    const k = at(e, i)
    grow(c, h.x + h.w / 2, h.y + h.h / 2, k, () => {
      hdLine(c, ws[i] ?? '', h.x + h.w / 2, h.y + h.h * 0.42, fs, e, { align: 'center', maxW: h.w, color: i ? e.th.red : e.th.ink })
      const note = ws[i + 2]
      if (note) hdLine(c, note, h.x + h.w / 2, h.y + h.h * 0.42 + fs * 1.3, fs * 0.5, e, { align: 'center', maxW: h.w, color: e.th.muted, font: e.body })
    })
  })
}
const K07: HdPainter = (c, b, d, e) => {
  const ws = words(d, ['不是越多越好', '而是越准越好'])
  const t = d.title || '少即是多'
  const fs = fsOf(b, e, 1.3)
  const cy = b.y + b.h / 2
  grow(c, b.x + b.w / 2, cy, back(prog(e.t, 0.05, 0.4)), () => hdLine(c, t, b.x + b.w / 2, cy, fs, e, { align: 'center', maxW: b.w * 0.92 }))
  const k0 = prog(e.t, itemAt(1), 0.3)
  const k1 = prog(e.t, itemAt(2), 0.3)
  hdLine(c, ws[0] ?? '', b.x + b.w / 2, cy - fs * 1.15 - (1 - k0) * fs, fs * 0.42, e, { align: 'center', maxW: b.w, alpha: k0, color: e.th.muted, font: e.body })
  hdLine(c, ws[1] ?? '', b.x + b.w / 2, cy + fs * 1.15 + (1 - k1) * fs, fs * 0.42, e, { align: 'center', maxW: b.w, alpha: k1, color: e.th.muted, font: e.body })
}
const K08: HdPainter = (c, b, d, e) => {
  const t = d.title || '一句话一个动作'
  const note = d.note || d.items[0] || 'AI 自己定的规矩'
  const fs = fsOf(b, e, 0.9)
  const tw = Math.min(b.w * 0.82, charsW(c, chars(t), fs, e.font))
  const tx = b.x + b.w * 0.06
  const ty = b.y + b.h * 0.32
  hdLine(c, t, tx, ty, fs, e, { maxW: b.w * 0.82 })
  scribbleRing(c, { x: tx - fs * 0.4, y: ty - fs * 0.85, w: tw + fs * 0.8, h: fs * 1.7 }, e, e.th.red, prog(e.t, 0.3, 0.6), e.lw * 1.1)
  const nx = b.x + b.w * 0.94
  const ny = b.y + b.h * 0.78
  arrow(c, tx + tw * 0.55, ty + fs * 0.95, nx - fs * 3, ny - fs * 0.5, e, { k: prog(e.t, 0.8, 0.3), bend: 0.25, head: fs * 0.3 })
  grow(c, nx, ny, back(prog(e.t, 1.05, 0.35)), () => pill(c, note, nx, ny, fs * 0.7, e.th.orange, e, 'right', { maxW: b.w * 0.7 }))
}
const K09: HdPainter = (c, b, d, e) => {
  const ws = words(d, ['清晰', '有疑问', '有情绪', '主角突出', '不杂乱', '能读懂'])
  const fs = fsOf(b, e, 0.72)
  const n = ws.length
  const cc = Math.ceil(Math.sqrt(n * (b.w / b.h)))
  const rr = Math.ceil(n / cc)
  const cw = b.w / cc
  const ch = b.h / rr
  ws.forEach((w, i) => {
    const cx = b.x + cw * ((i % cc) + 0.5 + (rnd(i + e.seed) - 0.5) * 0.25)
    const cy = b.y + ch * (Math.floor(i / cc) + 0.5 + (rnd(i * 3 + e.seed) - 0.5) * 0.3)
    c.save()
    c.translate(cx, cy)
    c.rotate((rnd(i * 7) - 0.5) * 0.12)
    c.translate(-cx, -cy)
    grow(c, cx, cy, at(e, i), () => pill(c, w, cx, cy, fs, accOf(e, i), e, 'center', { maxW: cw * 0.94 }))
    c.restore()
  })
}
/** 一排方块，中间夹着符号（公式 / 箭头链共用） */
function chain(c: Ctx, b: Box, ws: string[], ops: string[], e: HdEnv, arrowOps: boolean): void {
  const n = ws.length
  const vertical = b.w < b.h * 0.9 && n > 2
  const fs = fsOf(b, e, vertical ? 0.8 : 0.75)
  const gap = fs * (arrowOps ? 2.2 : 1.6)
  const cells = vertical ? rows(b, n, gap) : cols(b, n, gap)
  cells.forEach((cb, i) => {
    const bh = Math.min(cb.h, fs * 2.6)
    const bb = { x: cb.x, y: cb.y + (cb.h - bh) / 2, w: cb.w, h: bh }
    const last = i === n - 1
    grow(c, bb.x + bb.w / 2, bb.y + bb.h / 2, at(e, i), () => {
      hdBox(c, bb, e, { fill: last ? e.th.yellow : '#ffffff', r: fs * 0.4 })
      hdPara(c, ws[i] ?? '', { x: bb.x + fs * 0.4, y: bb.y + fs * 0.2, w: bb.w - fs * 0.8, h: bb.h - fs * 0.4 }, fs, e, { align: 'center', valign: 'middle', maxLines: 2 })
    })
    if (last) return
    const nx = cells[i + 1] as Box
    const k = prog(e.t, itemAt(i) + 0.15, 0.25)
    if (arrowOps) {
      if (vertical) arrow(c, bb.x + bb.w / 2, bb.y + bb.h + fs * 0.2, nx.x + nx.w / 2, nx.y + (nx.h - Math.min(nx.h, fs * 2.6)) / 2 - fs * 0.2, e, { k, bend: 0, head: fs * 0.32 })
      else arrow(c, bb.x + bb.w + fs * 0.25, bb.y + bb.h / 2, nx.x - fs * 0.25, bb.y + bb.h / 2, e, { k, bend: 0.15, head: fs * 0.32 })
    } else {
      const ox = vertical ? bb.x + bb.w / 2 : (bb.x + bb.w + nx.x) / 2
      const oy = vertical ? (bb.y + bb.h + nx.y + (nx.h - Math.min(nx.h, fs * 2.6)) / 2) / 2 : bb.y + bb.h / 2
      hdLine(c, ops[i] ?? '+', ox, oy, fs * 1.3, e, { align: 'center', alpha: k, color: e.th.red })
    }
  })
}
const K10: HdPainter = (c, b, d, e) => {
  const ws = words(d, ['问题', '情绪', '想点开'])
  chain(c, b, ws, ws.map((_, i) => (i === ws.length - 2 ? '=' : '+')), e, false)
}
const K11: HdPainter = (c, b, d, e) => chain(c, b, words(d, ['找参考', '拆机制', '用到自己']), [], e, true)
const K12: HdPainter = (c, b, d, e) => {
  const t = d.title || d.items[0] || '一目了然'
  const fs = fsOf(b, e, 1.6)
  const cy = b.y + b.h * 0.42
  grow(c, b.x + b.w / 2, cy, back(prog(e.t, 0.05, 0.4)), () => hdLine(c, t, b.x + b.w / 2, cy, fs, e, { align: 'center', maxW: b.w * 0.9 }))
  const tw = Math.min(b.w * 0.9, charsW(c, chars(t), fs, e.font))
  waveLine(c, b.x + (b.w - tw) / 2, b.x + (b.w + tw) / 2, cy + fs * 0.72, e, e.th.red, prog(e.t, 0.4, 0.5), e.S * 0.006)
  const note = d.note || d.items[1] || ''
  if (note) hdLine(c, note, b.x + b.w / 2, cy + fs * 1.4, fs * 0.36, e, { align: 'center', maxW: b.w * 0.9, alpha: prog(e.t, 0.8, 0.3), color: e.th.muted, font: e.body })
}
const K13: HdPainter = (c, b, d, e) => {
  const ws = words(d, ['靠标题吸引', '靠缩略图吸引'])
  const fs = fsOf(b, e, 0.9)
  const vertical = b.w < b.h * 1.1
  const a = vertical ? { x: b.x + b.w / 2, y: b.y + b.h * 0.25 } : { x: b.x + b.w * 0.25, y: b.y + b.h / 2 }
  const z = vertical ? { x: b.x + b.w / 2, y: b.y + b.h * 0.75 } : { x: b.x + b.w * 0.75, y: b.y + b.h / 2 }
  const maxW = vertical ? b.w * 0.9 : b.w * 0.42
  const s0 = hdLine(c, ws[0] ?? '', a.x, a.y, fs, e, { align: 'center', maxW, color: e.th.muted })
  const w0 = Math.min(maxW, charsW(c, chars(ws[0] ?? ''), s0, e.font))
  const k = prog(e.t, 0.35, 0.35)
  if (k > 0) inkStroke(c, polyShape([{ x: a.x - w0 / 2 - fs * 0.2, y: a.y + fs * 0.05 }, { x: a.x - w0 / 2 + (w0 + fs * 0.4) * k, y: a.y - fs * 0.08 }], false, e, e.seed + 1, 0.4), e, e.th.red, e.lw * 1.4)
  arrow(c, vertical ? a.x : a.x + w0 / 2 + fs * 0.4, vertical ? a.y + fs * 0.9 : a.y, vertical ? z.x : z.x - maxW * 0.5, vertical ? z.y - fs * 0.9 : z.y, e, { k: prog(e.t, 0.7, 0.3), bend: 0.2, head: fs * 0.32 })
  const k2 = prog(e.t, 1, 0.4)
  if (k2 > 0) {
    const s1 = fs * 1.08
    const w1 = Math.min(maxW, charsW(c, chars(ws[1] ?? ''), s1, e.font))
    marker(c, { x: z.x - w1 / 2 - s1 * 0.1, y: z.y - s1 * 0.1, w: w1 + s1 * 0.2, h: s1 * 0.55 }, e.th.yellow, k2, 0.8)
    hdLine(c, ws[1] ?? '', z.x, z.y, s1, e, { align: 'center', maxW, alpha: clamp01(k2 * 2) })
  }
}
const K14: HdPainter = (c, b, d, e) => {
  const ws = words(d, ['新手', '老手', '数百位', '数千张'])
  const n = ws.length
  const cc = Math.min(n, Math.max(1, Math.round(Math.sqrt(n * (b.w / b.h)))))
  const rr = Math.ceil(n / cc)
  const fs = fsOf(b, e, 0.7)
  rows(b, rr, fs * 0.7).forEach((row, r) => cols(row, cc, fs * 0.7).forEach((cb, j) => {
    const i = r * cc + j
    if (!ws[i]) return
    const s = Math.min(cb.w, cb.h)
    const nb = { x: cb.x + (cb.w - s) / 2, y: cb.y + (cb.h - s) / 2, w: s, h: s }
    c.save()
    c.translate(nb.x + s / 2, nb.y)
    c.rotate((rnd(i + 3) - 0.5) * 0.08)
    c.translate(-(nb.x + s / 2), -nb.y)
    grow(c, nb.x + s / 2, nb.y + s / 2, at(e, i), () => {
      hdBox(c, nb, e, { fill: accOf(e, i), r: 2, shadow: 0.6 })
      hdPara(c, ws[i] ?? '', { x: nb.x + s * 0.1, y: nb.y + s * 0.14, w: s * 0.8, h: s * 0.76 }, s * 0.22, e, { align: 'center', valign: 'middle', maxLines: 3 })
    })
    c.restore()
  }))
}
const K15: HdPainter = (c, b, d, e) => {
  const ws = words(d, ['适配电视端', '别靠标题', '不要从零开始'])
  const fs = fsOf(b, e, 0.82)
  const rest = heading(c, b, d, e, fs * 1.2)
  rows(rest, ws.length, fs * 0.45).forEach((r, i) => {
    const k = at(e, i)
    const cy = r.y + r.h / 2
    const rr = Math.min(r.h * 0.42, fs * 0.85)
    grow(c, r.x + rr, cy, k, () => {
      const sh = ellShape(r.x + rr, cy, rr, rr, e, e.seed + i)
      inkFill(c, sh, accOf(e, i), e)
      inkStroke(c, sh, e)
      hdLine(c, String(i + 1), r.x + rr, cy + rr * 0.05, rr * 1.15, e, { align: 'center' })
    })
    hdLine(c, ws[i] ?? '', r.x + rr * 2.6, cy, fs, e, { maxW: r.w - rr * 2.8, alpha: clamp01(k * 1.5) })
  })
}
const K16: HdPainter = (c, b, d, e) => {
  const ws = words(d, ['点击', '标题', '缩略图', '问题', '情绪', '参考'])
  const levels: string[][] = []
  let i = 0
  for (let n = 1; i < ws.length; n++) {
    levels.push(ws.slice(i, i + n))
    i += n
  }
  const fs = fsOf(b, e, 0.72)
  let idx = 0
  rows(b, levels.length, fs * 0.5).forEach((r, li) => {
    const row = levels[li] ?? []
    const w = r.w * (0.38 + 0.62 * ((li + 1) / levels.length))
    cols({ x: r.x + (r.w - w) / 2, y: r.y, w, h: r.h }, row.length, fs * 0.4).forEach((cb, j) => {
      const k = at(e, idx++)
      const bb = { x: cb.x, y: cb.y + Math.max(0, (cb.h - fs * 2) / 2), w: cb.w, h: Math.min(cb.h, fs * 2) }
      grow(c, bb.x + bb.w / 2, bb.y + bb.h / 2, k, () => {
        hdBox(c, bb, e, { fill: li === 0 ? e.th.red : accOf(e, li + j), r: fs * 0.35 })
        hdLine(c, row[j] ?? '', bb.x + bb.w / 2, bb.y + bb.h / 2, fs, e, { align: 'center', maxW: bb.w * 0.9, color: li === 0 ? '#ffffff' : e.th.ink })
      })
    })
  })
}
const K17: HdPainter = (c, b, d, e) => {
  const ws = words(d, ['标题大', '先读标题', '缩略图大', '先看封面'])
  const [lt, rt] = (d.note || '旧版/新版').split('/')
  const half = Math.ceil(ws.length / 2)
  const fs = fsOf(b, e, 0.7)
  const cs = cols(b, 2, fs * 2.4)
    ;[ws.slice(0, half), ws.slice(half)].forEach((list, s) => {
      const cb = cs[s] as Box
      const k = prog(e.t, 0.1 + s * 0.3, 0.35)
      if (k <= 0) return
      c.save()
      c.globalAlpha *= k
      const sh = hdBox(c, cb, e, { fill: s ? '#ffffff' : e.th.soft, r: fs * 0.5 })
      void sh
      hdLine(c, (s ? rt : lt) ?? '', cb.x + cb.w / 2, cb.y + fs * 1.1, fs * 1.1, e, { align: 'center', maxW: cb.w * 0.9, color: s ? e.th.red : e.th.ink })
      const inner = { x: cb.x + fs * 0.6, y: cb.y + fs * 2.3, w: cb.w - fs * 1.2, h: cb.h - fs * 2.8 }
      rows(inner, Math.max(1, list.length), fs * 0.3).forEach((r, i) => hdLine(c, '· ' + (list[i] ?? ''), r.x, r.y + Math.min(r.h, fs * 1.6) / 2, fs * 0.85, e, { maxW: r.w, alpha: prog(e.t, itemAt(i) + s * 0.3, 0.3), font: e.body }))
      c.restore()
    })
  const vx = b.x + b.w / 2
  grow(c, vx, b.y + b.h / 2, back(prog(e.t, 0.6, 0.3)), () => {
    const sh = ellShape(vx, b.y + b.h / 2, fs * 1.05, fs * 1.05, e, e.seed + 9)
    inkFill(c, sh, e.th.yellow, e)
    inkStroke(c, sh, e)
    hdLine(c, 'VS', vx, b.y + b.h / 2 + fs * 0.05, fs * 0.85, e, { align: 'center' })
  })
}
const K18: HdPainter = (c, b, d, e) => {
  const ws = words(d, ['起步', '迷茫', '找方法', '突破'])
  const n = ws.length
  const fs = fsOf(b, e, 0.68)
  const y = b.y + b.h / 2
  const k0 = prog(e.t, 0.05, 0.6)
  inkStroke(c, polyShape([{ x: b.x + fs, y }, { x: b.x + fs + (b.w - fs * 2) * k0, y }], false, e, e.seed + 1, 0.5), e, e.th.ink, e.lw * 1.1)
  ws.forEach((w, i) => {
    const px = b.x + fs + ((b.w - fs * 2) * (i + 0.5)) / n
    const k = at(e, i)
    grow(c, px, y, k, () => {
      const sh = ellShape(px, y, fs * 0.42, fs * 0.42, e, e.seed + i)
      inkFill(c, sh, accOf(e, i), e)
      inkStroke(c, sh, e)
    })
    const up = i % 2 === 0
    hdLine(c, w, px, y + (up ? -1 : 1) * fs * 1.5, fs, e, { align: 'center', maxW: (b.w / n) * 1.7, alpha: clamp01(k * 1.4) })
  })
}
const K19: HdPainter = (c, b, d, e) => {
  const ws = words(d, ['自己', '同行', '跨领域', '平台外'])
  const n = ws.length
  const fs = fsOf(b, e, 0.62)
  const cx = b.x + b.w / 2
  const cy = b.y + b.h / 2
  for (let i = n - 1; i >= 0; i--) {
    const u = (i + 1) / n
    const k = at(e, i)
    if (k <= 0.01) continue
    const rx = (b.w / 2) * u * 0.96 * Math.min(1, k)
    const ry = (b.h / 2) * u * 0.94 * Math.min(1, k)
    const sh = ellShape(cx, cy, rx, ry, e, e.seed + i)
    inkFill(c, sh, accOf(e, i), e)
    inkStroke(c, sh, e, e.th.ink, e.lw * 0.8)
  }
  ws.forEach((w, i) => {
    const ry = (k: number): number => (b.h / 2) * (k / n) * 0.94
    const y = i === 0 ? cy : cy - (ry(i) + ry(i + 1)) / 2
    hdLine(c, w, cx, y, fs, e, { align: 'center', maxW: b.w * 0.5, alpha: prog(e.t, itemAt(i) + 0.15, 0.3) })
  })
}
const K20: HdPainter = (c, b, d, e) => {
  const ws = words(d, ['这张图讲什么？', '让我想知道答案', '那就点开看看'])
  const fs = fsOf(b, e, 0.66)
  rows(b, ws.length, fs * 0.45).forEach((r, i) => {
    const left = i % 2 === 0
    const k = at(e, i)
    const w = Math.min(r.w * 0.78, charsW(c, chars(ws[i] ?? ''), fs, e.font) + fs * 1.6)
    const h = Math.min(r.h, fs * 2)
    const bb = { x: left ? r.x + fs * 0.4 : r.x + r.w - w - fs * 0.4, y: r.y + (r.h - h) / 2, w, h }
    grow(c, bb.x + (left ? 0 : bb.w), bb.y + bb.h, k, () => {
      const tail = polyShape([{ x: left ? bb.x + fs * 0.5 : bb.x + bb.w - fs * 0.5, y: bb.y + bb.h - 1 }, { x: left ? bb.x - fs * 0.25 : bb.x + bb.w + fs * 0.25, y: bb.y + bb.h + fs * 0.35 }, { x: left ? bb.x + fs * 1.2 : bb.x + bb.w - fs * 1.2, y: bb.y + bb.h - 1 }], true, e, e.seed + i, 0.3)
      hdBox(c, bb, e, { fill: left ? '#ffffff' : e.th.green, r: h * 0.4, shadow: 0.6 })
      inkFill(c, tail, left ? '#ffffff' : e.th.green, e)
      inkStroke(c, tail, e)
      hdLine(c, ws[i] ?? '', bb.x + bb.w / 2, bb.y + bb.h / 2, fs, e, { align: 'center', maxW: bb.w - fs })
    })
  })
}
const K21: HdPainter = (c, b, d, e) => {
  const t = d.title || '问题和情绪，每次都比**相关性**更重要'
  const fs = fsOf(b, e, 1)
  // 荧光笔从左往右涂过重点词：用 mark 选项画底色，按时间露出
  const k = prog(e.t, 0.4, 0.6)
  c.save()
  hdPara(c, t, { x: b.x + fs * 0.2, y: b.y, w: b.w - fs * 0.4, h: b.h }, fs, e, { valign: 'middle', maxLines: 3, mark: k > 0.05 ? `rgba(245,196,69,${(0.85 * k).toFixed(2)})` : undefined, hot: e.th.ink })
  c.restore()
}
const K22: HdPainter = (c, b, d, e) => {
  const ws = words(d, ['减少杂乱', '主角突出', '多版文字'])
  const fs = fsOf(b, e, 0.85)
  cols(b, ws.length, fs * 0.8).forEach((cb, i) => {
    const s = Math.min(cb.w, cb.h * 0.8)
    const p = prog(e.t, itemAt(i, 0.3, 0.35), 0.28)
    if (p <= 0) return
    const sc = 1 + (1 - p) * 0.8
    const cx = cb.x + cb.w / 2
    const cy = cb.y + cb.h / 2
    c.save()
    c.translate(cx, cy)
    c.rotate((rnd(i + 1) - 0.5) * 0.22)
    c.scale(sc, sc)
    c.translate(-cx, -cy)
    c.globalAlpha *= clamp01(p * 2) * 0.92
    const bb = { x: cx - s / 2, y: cy - s * 0.32, w: s, h: s * 0.64 }
    inkStroke(c, ellShape(cx, cy, s / 2, s * 0.34, e, e.seed + i), e, e.th.red, e.lw * 1.4)
    inkStroke(c, ellShape(cx, cy, s / 2 - e.lw * 2.2, s * 0.34 - e.lw * 2.2, e, e.seed + i + 5), e, e.th.red, e.lw * 0.6)
    hdPara(c, ws[i] ?? '', { x: bb.x + s * 0.12, y: bb.y + s * 0.05, w: s * 0.76, h: bb.h - s * 0.1 }, s * 0.2, e, { align: 'center', valign: 'middle', maxLines: 2, color: e.th.red, hot: e.th.red })
    c.restore()
  })
}
const K23: HdPainter = (c, b, d, e) => {
  const ws = words(d, ['适配电视', '唤起问题', '多找参考'])
  const res = d.note || d.title || '点击率提升'
  const fs = fsOf(b, e, 0.72)
  const lw = { x: b.x, y: b.y, w: b.w * 0.5, h: b.h }
  rows(lw, ws.length, fs * 0.45).forEach((r, i) => {
    const h = Math.min(r.h, fs * 1.8)
    grow(c, r.x + r.w / 2, r.y + r.h / 2, at(e, i), () => pill(c, ws[i] ?? '', r.x + r.w, r.y + r.h / 2, fs, accOf(e, i), e, 'right', { maxW: r.w }))
    void h
  })
  const bx = b.x + b.w * 0.55
  const k = prog(e.t, itemAt(ws.length), 0.4)
  if (k > 0) {
    const y0 = b.y + b.h * 0.08
    const y1 = b.y + b.h * 0.92
    const ym = (y0 + y1) / 2
    const w = fs * 0.7
    const pts = [{ x: bx, y: y0 }, { x: bx + w * 0.6, y: y0 + fs * 0.4 }, { x: bx + w * 0.6, y: ym - fs * 0.5 }, { x: bx + w * 1.2, y: ym }, { x: bx + w * 0.6, y: ym + fs * 0.5 }, { x: bx + w * 0.6, y: y1 - fs * 0.4 }, { x: bx, y: y1 }]
    inkStroke(c, polyShape(pts.slice(0, Math.max(2, Math.round(pts.length * k))), false, e, e.seed + 3, 0.4), e, e.th.ink, e.lw * 1.1)
  }
  const rx = bx + fs * 1.4
  grow(c, rx + (b.x + b.w - rx) / 2, b.y + b.h / 2, back(prog(e.t, itemAt(ws.length) + 0.35, 0.35)), () => {
    const bb = { x: rx, y: b.y + b.h / 2 - fs * 1.3, w: b.x + b.w - rx, h: fs * 2.6 }
    hdBox(c, bb, e, { fill: e.th.red, r: fs * 0.5 })
    hdPara(c, res, { x: bb.x + fs * 0.4, y: bb.y + fs * 0.2, w: bb.w - fs * 0.8, h: bb.h - fs * 0.4 }, fs, e, { align: 'center', valign: 'middle', color: '#ffffff', maxLines: 2 })
  })
}
const K24: HdPainter = (c, b, d, e) => {
  const t = d.title || d.items[0] || '标题'
  const fs = fsOf(b, e, 1.2)
  const tw = Math.min(b.w * 0.5, charsW(c, chars(t), fs, e.font))
  const x0 = b.x + (b.w - tw - fs * 3.6) / 2
  const cy = b.y + b.h / 2
  grow(c, x0 + tw / 2, cy, back(prog(e.t, 0.05, 0.35)), () => hdLine(c, t, x0, cy, fs, e, { maxW: b.w * 0.5 }))
  for (let i = 0; i < 3; i++) {
    const k = back(prog(e.t, itemAt(i, 0.4, 0.3), 0.3))
    const s = fs * (0.7 + i * 0.35)
    const px = x0 + tw + fs * (0.6 + i * 1.05)
    grow(c, px, cy, k, () => hdLine(c, '?', px, cy - i * fs * 0.15, s, e, { align: 'center', color: i === 2 ? e.th.red : e.th.ink }))
  }
}
export const HD_WORD_PAINTERS: Record<string, HdPainter> = { K01, K02, K03, K04, K05, K06, K07, K08, K09, K10, K11, K12, K13, K14, K15, K16, K17, K18, K19, K20, K21, K22, K23, K24 }
void hits
