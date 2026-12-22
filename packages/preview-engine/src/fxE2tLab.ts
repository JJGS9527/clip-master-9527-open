/**
 * 人像排版 风格26「心理实验室」：白色实验记录纸感，墨蓝细线、薄荷绿标记、等距小标（编号 / 单位），
 * 坐标网格、方括号、引线标注；关键词像实验标签贴在人后头顶，或用引线标在头侧；MG 是脑图、读数和对照实验。
 */
import { alpha, clamp, countText, cx, cy, Ez, items, kv, lerp, line, measure, numOf, para, txt, type Box } from './fxE10HalfKit'
import { A, chunks, clean, fit, reveal, runLine, splitKey, typed } from './fxE2tKit'
import type { AnimFn, E2tStyleMod, Env, G, KwFn, MgFn, SubFn } from './fxE2tTypes'
import { boolParam, numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'
import { effectFontOptions } from './effectFonts'

const fonts = effectFontOptions()
const col = (key: string, label: string, def: string): MotionParamDef => ({ key, label, type: 'color', group: 'look', default: def })
const P: MotionParamDef[] = [
  col('paper', '标签纸白', '#fbfcfa'), col('ink', '墨蓝', '#16243b'), col('mint', '薄荷绿（标记）', '#2ed6a0'), col('red', '红笔（批注）', '#ff5a4e'), col('gridc', '网格线', '#9fb4c8'),
  { key: 'headFont', label: '标题字体', type: 'select', group: 'look', default: 'heavy', options: fonts.map(([value, label]) => ({ value, label })) },
  { key: 'monoFont', label: '编号 / 读数字体', type: 'select', group: 'look', default: 'poppins', options: fonts.map(([value, label]) => ({ value, label })) },
  { key: 'gridAmt', label: '坐标网格浓度', type: 'range', group: 'look', default: 0.6, min: 0, max: 1.5, step: 0.05 },
  { key: 'cool', label: '主画面冷调', type: 'range', group: 'look', default: 0.35, min: 0, max: 1, step: 0.05 },
  { key: 'shadowAmt', label: '标签投影', type: 'range', group: 'look', default: 1, min: 0, max: 2, step: 0.05 },
  { key: 'ids', label: '标签上的编号（No.01…）', type: 'toggle', group: 'look', default: true }
]
type Pal = { paper: string; ink: string; mint: string; red: string; gridc: string; head: string; mono: string; grid: number; cool: number; sh: number; ids: boolean }
function palette(v: MotionValues): Pal {
  const s = (k: string, d: string): string => strParam(v, k, d) || d
  return {
    paper: s('paper', '#fbfcfa'), ink: s('ink', '#16243b'), mint: s('mint', '#2ed6a0'), red: s('red', '#ff5a4e'), gridc: s('gridc', '#9fb4c8'),
    head: s('headFont', 'heavy'), mono: s('monoFont', 'poppins'), grid: numParam(v, 'gridAmt', 0.6), cool: numParam(v, 'cool', 0.35), sh: numParam(v, 'shadowAmt', 1), ids: boolParam(v, 'ids', true)
  }
}
const pal = (e: Env): Pal => e.p as unknown as Pal
const grow = (g: G, d: number, dur: number): number => Ez.out3(clamp((g.lt - d) / dur))
const jw = (ws: string[]): string => ws.join('')
const id2 = (n: number): string => `No.${String(n).padStart(2, '0')}`

/** 白标签卡：细墨蓝边 + 软投影 + 左上角编号 */
function tag(g: Env, b: Box, o: { fill?: string; edge?: string; no?: number; r?: number } = {}): void {
  const p = pal(g)
  const c = g.c
  c.save()
  if (p.sh > 0) {
    c.shadowColor = `rgba(16,30,50,${(0.22 * p.sh).toFixed(3)})`
    c.shadowBlur = g.S * 0.02 * p.sh
    c.shadowOffsetY = g.S * 0.006 * p.sh
  }
  c.beginPath()
  c.roundRect(b.x, b.y, b.w, b.h, (o.r ?? 0.04) * Math.min(b.w, b.h))
  c.fillStyle = o.fill ?? p.paper
  c.fill()
  c.restore()
  c.save()
  c.beginPath()
  c.roundRect(b.x, b.y, b.w, b.h, (o.r ?? 0.04) * Math.min(b.w, b.h))
  c.lineWidth = Math.max(1, g.S * 0.0018)
  c.strokeStyle = o.edge ?? p.ink
  c.stroke()
  c.restore()
  if (o.no !== undefined && p.ids) txt(c, id2(o.no), b.x + g.S * 0.012, b.y + g.S * 0.016, p.mono, g.S * 0.016, alpha(p.ink, 0.6), { align: 'left' })
}
const T = (g: Env, s: string, x: number, y: number, size: number, color?: string, o: { align?: CanvasTextAlign; maxW?: number; a?: number; font?: string; spacing?: number } = {}): number =>
  txt(g.c, s, x, y, o.font ?? pal(g).head, size, color ?? pal(g).ink, { align: o.align, maxW: o.maxW, alpha: o.a, spacing: o.spacing })
const M = (g: Env, s: string, x: number, y: number, size: number, color?: string, o: { align?: CanvasTextAlign; a?: number } = {}): number =>
  txt(g.c, s, x, y, pal(g).mono, size, color ?? pal(g).ink, { align: o.align, alpha: o.a, spacing: 0.1 })
function bracket(g: Env, b: Box, color: string, k = 1): void {
  const c = g.c
  const L = Math.min(b.h * 0.25, g.S * 0.03)
  c.save()
  c.strokeStyle = color
  c.lineWidth = Math.max(2, g.S * 0.004)
  const off = (1 - k) * b.w * 0.15
  c.beginPath()
  c.moveTo(b.x + L + off, b.y)
  c.lineTo(b.x + off, b.y)
  c.lineTo(b.x + off, b.y + b.h)
  c.lineTo(b.x + L + off, b.y + b.h)
  c.moveTo(b.x + b.w - L - off, b.y)
  c.lineTo(b.x + b.w - off, b.y)
  c.lineTo(b.x + b.w - off, b.y + b.h)
  c.lineTo(b.x + b.w - L - off, b.y + b.h)
  c.stroke()
  c.restore()
}
function hilite(g: Env, b: Box, k: number, color?: string): void {
  const c = g.c
  c.save()
  c.globalAlpha *= 0.85
  c.fillStyle = color ?? pal(g).mint
  c.beginPath()
  c.moveTo(b.x, b.y + b.h * 0.2)
  c.lineTo(b.x + b.w * k, b.y + b.h * 0.12)
  c.lineTo(b.x + b.w * k, b.y + b.h * 0.95)
  c.lineTo(b.x, b.y + b.h)
  c.closePath()
  c.fill()
  c.restore()
}
function grid(g: Env, b: Box, k = 1): void {
  const p = pal(g)
  if (p.grid <= 0) return
  const c = g.c
  const step = g.S * 0.03
  c.save()
  c.globalAlpha *= 0.4 * Math.min(1, p.grid) * k
  c.strokeStyle = p.gridc
  c.lineWidth = 1
  for (let x = b.x; x <= b.x + b.w; x += step) {
    c.beginPath()
    c.moveTo(x, b.y)
    c.lineTo(x, b.y + b.h)
    c.stroke()
  }
  for (let y = b.y; y <= b.y + b.h; y += step) {
    c.beginPath()
    c.moveTo(b.x, y)
    c.lineTo(b.x + b.w, y)
    c.stroke()
  }
  c.restore()
}

// ── 关键词（20）────────────────────────────────────────────────────────

const KW: Record<string, KwFn> = {
  label: (g, b, ws) => {
    const p = pal(g)
    const s = jw(ws)
    const size = fit(g.c, s, p.head, Math.min(b.h * 0.42, g.S * 0.11), b.w * 0.7)
    const w = measure(g.c, s, p.head, size) + size * 1.4
    const k = grow(g, 0, 0.35)
    const bb = { x: cx(b) - w / 2, y: b.y + b.h - size * 1.9 - (1 - k) * g.S * 0.04, w, h: size * 1.7 }
    g.c.save()
    g.c.globalAlpha *= k
    tag(g, bb, { no: g.seed % 40 + 1 })
    T(g, s, cx(bb), cy(bb) + size * 0.08, size)
    g.c.fillStyle = p.mint
    g.c.fillRect(bb.x, bb.y + bb.h - g.S * 0.008, bb.w * grow(g, 0.2, 0.4), g.S * 0.008)
    g.c.restore()
  },
  formula: (g, b, ws) => {
    const p = pal(g)
    const xs = ws.length > 1 ? ws : [ws[0] ?? '']
    const parts: string[] = []
    xs.forEach((w, i) => {
      if (i) parts.push(i === xs.length - 1 ? '=' : '+')
      parts.push(w)
    })
    const size = fit(g.c, parts.join(' '), p.head, Math.min(b.h * 0.5, g.S * 0.1), b.w * 0.92)
    runLine(g.c, parts.map((s, i) => ({ s: reveal(s, grow(g, i * 0.12, 0.2)), font: /[=+]/.test(s) ? p.mono : p.head, size, color: /[=+]/.test(s) ? p.mint : i === parts.length - 1 ? p.ink : p.ink, o: { stroke: p.paper, strokeW: size * 0.16 } })), cx(b), b.y + b.h - size * 0.7, b.w, size * 0.25)
  },
  bracket: (g, b, ws) => {
    const p = pal(g)
    const s = jw(ws)
    const size = fit(g.c, s, p.head, Math.min(b.h * 0.6, g.S * 0.15), b.w * 0.78)
    const w = measure(g.c, s, p.head, size) + size * 1.1
    const bb = { x: cx(b) - w / 2, y: b.y + b.h - size * 1.5, w, h: size * 1.3 }
    bracket(g, bb, p.mint, grow(g, 0, 0.3))
    g.c.save()
    txt(g.c, s, cx(bb), cy(bb), p.head, size, p.paper, { stroke: p.ink, strokeW: size * 0.12, alpha: grow(g, 0.15, 0.25) })
    g.c.restore()
  },
  specimen: (g, b, ws) => {
    const p = pal(g)
    const s = jw(ws)
    const size = fit(g.c, s, p.head, Math.min(b.h * 0.45, g.S * 0.1), b.w * 0.62)
    const w = measure(g.c, s, p.head, size) + size * 2
    const bb = { x: cx(b) - w / 2, y: b.y + b.h - size * 2.3, w, h: size * 2.1 }
    tag(g, bb, { fill: alpha(p.paper, 0.92) })
    g.c.save()
    g.c.setLineDash([g.S * 0.008, g.S * 0.006])
    g.c.strokeStyle = p.ink
    g.c.strokeRect(bb.x + size * 0.25, bb.y + size * 0.25, bb.w - size * 0.5, bb.h - size * 0.5)
    g.c.restore()
    M(g, 'SPECIMEN', bb.x + size * 0.4, bb.y + size * 0.45, size * 0.22, p.red, { align: 'left' })
    T(g, reveal(s, grow(g, 0.1, 0.4)), cx(bb), cy(bb) + size * 0.15, size)
  },
  plot: (g, b, ws) => {
    const p = pal(g)
    const s = jw(ws)
    const ax = { x: b.x + b.w * 0.15, y: b.y + b.h * 0.1, w: b.w * 0.7, h: b.h * 0.8 }
    const k = grow(g, 0, 0.4)
    line(g.c, ax.x, ax.y + ax.h, ax.x + ax.w * k, ax.y + ax.h, p.ink, g.S * 0.003)
    line(g.c, ax.x, ax.y + ax.h, ax.x, ax.y + ax.h * (1 - k), p.ink, g.S * 0.003)
    const kk = grow(g, 0.2, 0.6)
    g.c.save()
    g.c.strokeStyle = p.mint
    g.c.lineWidth = g.S * 0.006
    g.c.beginPath()
    for (let i = 0; i <= 30 * kk; i += 1) {
      const x = i / 30
      const y = 1 - x ** 1.8
      const px = ax.x + ax.w * x
      const py = ax.y + ax.h * (1 - (1 - y) * 0.85)
      if (i === 0) g.c.moveTo(px, py)
      else g.c.lineTo(px, py)
    }
    g.c.stroke()
    g.c.restore()
    txt(g.c, s, ax.x + ax.w * 0.5, ax.y + ax.h * 0.35, p.head, fit(g.c, s, p.head, b.h * 0.3, ax.w), p.paper, { stroke: p.ink, strokeW: g.S * 0.008, alpha: grow(g, 0.4, 0.3) })
  },
  tape: (g, b, ws) => {
    const p = pal(g)
    const s = jw(ws)
    const size = fit(g.c, s, p.head, Math.min(b.h * 0.4, g.S * 0.09), b.w * 0.7)
    const w = (measure(g.c, s, p.head, size) + size * 2.6) * grow(g, 0, 0.3)
    const bb = { x: cx(b) - w / 2, y: b.y + b.h - size * 1.6, w, h: size * 1.4 }
    g.c.save()
    A.rotate(g.c, bb, -0.025)
    g.c.fillStyle = p.mint
    g.c.fillRect(bb.x, bb.y, bb.w, bb.h)
    for (let x = bb.x; x < bb.x + bb.w; x += size * 0.25) {
      g.c.fillStyle = alpha(p.paper, 0.25)
      g.c.fillRect(x, bb.y, 1, bb.h)
    }
    M(g, id2(g.seed % 40 + 1), bb.x + size * 0.3, cy(bb), size * 0.3, p.ink, { align: 'left' })
    T(g, s, cx(bb) + size * 0.4, cy(bb), size, p.ink)
    g.c.restore()
  },
  brainlabel: (g, b, ws) => {
    const p = pal(g)
    const s = jw(ws)
    const hx = g.head.x + g.head.w / 2
    const hy = g.head.y + g.head.h * 0.22
    const size = fit(g.c, s, p.head, g.S * 0.065, b.w * 0.5)
    const tx = hx + b.w * 0.28
    const ty = b.y + b.h * 0.35
    const k = grow(g, 0, 0.4)
    g.c.save()
    g.c.strokeStyle = p.paper
    g.c.lineWidth = g.S * 0.004
    g.c.beginPath()
    g.c.moveTo(hx, hy)
    g.c.lineTo(lerp(hx, tx - size, k), lerp(hy, ty, k))
    g.c.lineTo(lerp(hx, tx - size, k) + (k > 0.98 ? size * 0.6 : 0), lerp(hy, ty, k))
    g.c.stroke()
    g.c.fillStyle = p.mint
    g.c.beginPath()
    g.c.arc(hx, hy, g.S * 0.01, 0, Math.PI * 2)
    g.c.fill()
    g.c.restore()
    const w = measure(g.c, s, p.head, size) + size
    tag(g, { x: tx - size * 0.5, y: ty - size * 0.75, w, h: size * 1.5 })
    T(g, s, tx - size * 0.5 + w / 2, ty, size, p.ink, { a: grow(g, 0.3, 0.2) })
  },
  stamp: (g, b, ws) => {
    const p = pal(g)
    const s = jw(ws)
    const k = grow(g, 0, 0.18)
    const size = fit(g.c, s, p.head, Math.min(b.h * 0.4, g.S * 0.09), b.w * 0.6)
    const w = measure(g.c, s, p.head, size) + size * 1.4
    const bb = { x: cx(b) - w / 2, y: b.y + b.h - size * 1.8, w, h: size * 1.6 }
    g.c.save()
    A.scale(g.c, bb, k, 1.5, (x) => x)
    A.rotate(g.c, bb, -0.12)
    g.c.globalAlpha *= 0.92
    g.c.lineWidth = g.S * 0.006
    g.c.strokeStyle = p.red
    g.c.strokeRect(bb.x, bb.y, bb.w, bb.h)
    g.c.strokeRect(bb.x + 5, bb.y + 5, bb.w - 10, bb.h - 10)
    T(g, s, cx(bb), cy(bb), size, p.red)
    g.c.restore()
  },
  hilite: (g, b, ws) => {
    const p = pal(g)
    const s = jw(ws)
    const size = fit(g.c, s, p.head, Math.min(b.h * 0.6, g.S * 0.16), b.w * 0.86)
    const w = measure(g.c, s, p.head, size)
    const y = b.y + b.h - size * 0.7
    hilite(g, { x: cx(b) - w / 2 - size * 0.15, y: y - size * 0.25, w: w + size * 0.3, h: size * 0.75 }, grow(g, 0, 0.35))
    txt(g.c, s, cx(b), y, p.head, size, p.paper, { stroke: p.ink, strokeW: size * 0.1, alpha: grow(g, 0.1, 0.2) })
  },
  stack: (g, b, ws) => {
    const p = pal(g)
    const xs = ws.slice(0, 3)
    const n = Math.max(1, xs.length)
    const size = Math.min(g.S * 0.065, b.h / (n + 1))
    xs.forEach((w, i) => {
      const k = grow(g, i * 0.15, 0.3)
      const ww = Math.min(b.w * 0.7, measure(g.c, w, p.head, size) + size * 2)
      const bb = { x: cx(b) - ww / 2 + (i - (n - 1) / 2) * size * 0.6, y: b.y + b.h - size * 1.6 * (n - i) - (1 - k) * size, w: ww, h: size * 1.45 }
      g.c.save()
      g.c.globalAlpha *= k
      tag(g, bb, { no: i + 1 })
      T(g, w, cx(bb), cy(bb) + size * 0.06, size, p.ink, { maxW: ww * 0.86 })
      g.c.restore()
    })
  },
  readout: (g, b, ws, side) => {
    const p = pal(g)
    const pairs = ws.map(kv)
    const rh = Math.min(b.h / Math.max(1, pairs.length), g.S * 0.075)
    const top = cy(b) - (rh * pairs.length) / 2
    pairs.forEach(([n0, v0], i) => {
      const k = grow(g, i * 0.15, 0.3)
      const y = top + rh * (i + 0.5)
      const bb = { x: side === 'L' ? b.x + b.w * 0.1 : b.x, y: y - rh * 0.42, w: b.w * 0.9, h: rh * 0.84 }
      g.c.save()
      g.c.globalAlpha *= k
      tag(g, bb)
      T(g, n0, bb.x + rh * 0.3, y, rh * 0.34, p.ink, { align: 'left', maxW: bb.w * 0.5 })
      M(g, v0 ? countText(v0, k) : '—', bb.x + bb.w - rh * 0.3, y, rh * 0.4, p.mint, { align: 'right' })
      g.c.restore()
    })
  },
  list: (g, b, ws, side) => {
    const p = pal(g)
    const rh = Math.min(b.h / Math.max(1, ws.length), g.S * 0.085)
    const top = cy(b) - (rh * ws.length) / 2
    const x = side === 'L' ? b.x + b.w * 0.08 : b.x
    const bb = { x, y: top - rh * 0.2, w: b.w * 0.92, h: rh * ws.length + rh * 0.4 }
    tag(g, bb)
    ws.forEach((w, i) => {
      const k = grow(g, 0.1 + i * 0.2, 0.25)
      const y = top + rh * (i + 0.5)
      M(g, `0${i + 1}`, bb.x + rh * 0.25, y, rh * 0.3, p.mint, { align: 'left', a: k })
      T(g, reveal(w, k), bb.x + rh * 0.95, y, rh * 0.38, p.ink, { align: 'left', maxW: bb.w - rh * 1.2 })
      if (i < ws.length - 1) line(g.c, bb.x + rh * 0.25, y + rh / 2, bb.x + bb.w - rh * 0.25, y + rh / 2, alpha(p.ink, 0.15), 1)
    })
  },
  leader: (g, b, ws, side) => {
    const p = pal(g)
    const s = jw(ws)
    const size = fit(g.c, s, p.head, g.S * 0.06, b.w * 0.8)
    const w = measure(g.c, s, p.head, size) + size
    const tx = side === 'L' ? b.x + b.w - w - g.S * 0.04 : b.x + g.S * 0.04
    const ty = g.head.y + g.head.h * 0.2
    const hx = side === 'L' ? g.head.x + g.head.w * 0.1 : g.head.x + g.head.w * 0.9
    const hy = g.head.y + g.head.h * 0.45
    const k = grow(g, 0, 0.4)
    const ex = side === 'L' ? tx + w : tx
    g.c.save()
    g.c.strokeStyle = p.paper
    g.c.lineWidth = g.S * 0.0035
    g.c.beginPath()
    g.c.moveTo(hx, hy)
    g.c.lineTo(lerp(hx, ex, k), lerp(hy, ty, k))
    g.c.stroke()
    g.c.fillStyle = p.mint
    g.c.beginPath()
    g.c.arc(hx, hy, g.S * 0.008, 0, Math.PI * 2)
    g.c.fill()
    g.c.restore()
    if (k > 0.9) {
      tag(g, { x: tx, y: ty - size * 0.75, w, h: size * 1.5 })
      T(g, s, tx + w / 2, ty, size)
    }
  },
  scale: (g, b, ws, side) => {
    const p = pal(g)
    const [lab = '', v0 = '70'] = ws.length > 1 ? ws : [ws[0] ?? '', '70']
    const bw = b.w * 0.9
    const x0 = side === 'L' ? b.x + b.w - bw : b.x
    const y = cy(b)
    T(g, lab, side === 'L' ? x0 + bw : x0, y - g.S * 0.06, fit(g.c, lab, p.head, g.S * 0.055, bw), p.paper, { align: side === 'L' ? 'right' : 'left' })
    tag(g, { x: x0, y: y - g.S * 0.015, w: bw, h: g.S * 0.03 }, { r: 0.5 })
    const fr = clamp(numOf(v0) / 100) * grow(g, 0.1, 0.7)
    for (let i = 0; i <= 10; i += 1) line(g.c, x0 + (bw * i) / 10, y + g.S * 0.02, x0 + (bw * i) / 10, y + g.S * (i % 5 ? 0.03 : 0.04), p.paper, 1.5)
    g.c.fillStyle = p.mint
    g.c.beginPath()
    g.c.roundRect(x0 + 3, y - g.S * 0.012, Math.max(0, (bw - 6) * fr), g.S * 0.024, g.S * 0.012)
    g.c.fill()
    M(g, `${Math.round(fr * 100)}`, x0 + bw * fr, y - g.S * 0.04, g.S * 0.03, p.paper)
  },
  pair: (g, b, ws, side) => {
    const p = pal(g)
    const [a = '', c2 = ''] = ws
    const w = b.w * 0.9
    const x = side === 'L' ? b.x + b.w * 0.1 : b.x
    const h = Math.min(b.h * 0.3, g.S * 0.1)
    ;[[a, '对照组', 0], [c2, '实验组', 1]].forEach(([s, lab, i]) => {
      const k = grow(g, (i as number) * 0.25, 0.3)
      const bb = { x, y: cy(b) - h * 1.1 + (i as number) * h * 1.2, w: w * k, h }
      tag(g, bb, { fill: (i as number) ? alpha(p.mint, 0.25) : p.paper })
      M(g, lab as string, bb.x + h * 0.25, bb.y + h * 0.25, h * 0.18, alpha(p.ink, 0.6), { align: 'left' })
      if (k > 0.8) T(g, s as string, bb.x + h * 0.25, bb.y + h * 0.62, h * 0.36, p.ink, { align: 'left', maxW: bb.w - h * 0.5 })
    })
  },
  flow: (g, b, ws, side) => {
    const p = pal(g)
    const xs = ws.slice(0, 3)
    const rh = Math.min(b.h / Math.max(1, xs.length), g.S * 0.1)
    const top = cy(b) - (rh * xs.length) / 2
    const x = side === 'L' ? b.x + b.w * 0.15 : b.x
    xs.forEach((w, i) => {
      const k = grow(g, i * 0.3, 0.25)
      const bb = { x, y: top + rh * i + rh * 0.12, w: b.w * 0.85, h: rh * 0.62 }
      g.c.save()
      g.c.globalAlpha *= k
      tag(g, bb, { r: 0.5 })
      T(g, w, cx(bb), cy(bb), rh * 0.3, p.ink, { maxW: bb.w * 0.86 })
      g.c.restore()
      if (i < xs.length - 1 && k > 0.8) {
        const ax = cx(bb)
        line(g.c, ax, bb.y + bb.h, ax, bb.y + bb.h + rh * 0.26, p.mint, g.S * 0.005)
      }
    })
  },
  note: (g, b, ws, side) => {
    const p = pal(g)
    const s = jw(ws)
    const bb = { x: side === 'L' ? b.x + b.w * 0.1 : b.x, y: cy(b) - b.h * 0.22, w: b.w * 0.9, h: b.h * 0.44 }
    g.c.save()
    A.rotate(g.c, bb, side === 'L' ? -0.025 : 0.025)
    tag(g, bb, { fill: '#fffbe6', edge: alpha(p.ink, 0.5) })
    for (let i = 1; i < 5; i += 1) line(g.c, bb.x + 10, bb.y + (bb.h * i) / 5, bb.x + bb.w - 10, bb.y + (bb.h * i) / 5, alpha(p.gridc, 0.6), 1)
    M(g, 'NOTE', bb.x + g.S * 0.015, bb.y + g.S * 0.02, g.S * 0.018, p.red, { align: 'left' })
    para(g.c, typed(s, g.lt, 12), { x: bb.x + g.S * 0.02, y: bb.y + bb.h * 0.22, w: bb.w - g.S * 0.04, h: bb.h * 0.7 }, p.head, Math.min(g.S * 0.045, bb.h * 0.2), p.ink, 3)
    g.c.restore()
  },
  percent: (g, b, ws, side) => {
    const p = pal(g)
    const [v0 = '90%', lab = ''] = ws
    const size = fit(g.c, v0, p.mono, g.S * 0.14, b.w * 0.8)
    const x = side === 'L' ? b.x + b.w : b.x
    txt(g.c, countText(v0, grow(g, 0, 0.8)), x, cy(b) - size * 0.1, p.mono, size, p.paper, { align: side === 'L' ? 'right' : 'left', stroke: p.ink, strokeW: size * 0.06 })
    if (lab) {
      const ls = fit(g.c, lab, p.head, size * 0.26, b.w)
      const lw = measure(g.c, lab, p.head, ls) + ls
      const bb = { x: side === 'L' ? x - lw : x, y: cy(b) + size * 0.45, w: lw, h: ls * 1.5 }
      tag(g, bb)
      T(g, lab, cx(bb), cy(bb), ls, p.ink)
    }
  },
  cell: (g, b, ws, side) => {
    const p = pal(g)
    const xs = ws.slice(0, 4)
    const cols = xs.length > 2 ? 2 : xs.length
    const rows = Math.ceil(xs.length / Math.max(1, cols))
    const cw = (b.w * 0.9) / Math.max(1, cols)
    const ch = Math.min(b.h / Math.max(1, rows), g.S * 0.12)
    const x0 = side === 'L' ? b.x + b.w * 0.1 : b.x
    const y0 = cy(b) - (ch * rows) / 2
    xs.forEach((w, i) => {
      const k = grow(g, i * 0.12, 0.25)
      const bb = { x: x0 + cw * (i % cols), y: y0 + ch * Math.floor(i / cols), w: cw, h: ch }
      g.c.save()
      g.c.globalAlpha *= k
      g.c.fillStyle = i === 0 ? alpha(p.mint, 0.35) : p.paper
      g.c.fillRect(bb.x, bb.y, bb.w, bb.h)
      g.c.strokeStyle = p.ink
      g.c.lineWidth = Math.max(1, g.S * 0.0018)
      g.c.strokeRect(bb.x, bb.y, bb.w, bb.h)
      T(g, w, cx(bb), cy(bb), fit(g.c, w, p.head, ch * 0.32, cw * 0.84))
      g.c.restore()
    })
  },
  pin: (g, b, ws, side) => {
    const p = pal(g)
    const rh = Math.min(b.h / Math.max(1, ws.length), g.S * 0.09)
    const top = cy(b) - (rh * ws.length) / 2
    ws.forEach((w, i) => {
      const k = grow(g, i * 0.2, 0.25)
      const size = fit(g.c, w, p.head, rh * 0.38, b.w * 0.7)
      const ww = measure(g.c, w, p.head, size) + size * 1.8
      const bb = { x: side === 'L' ? b.x + b.w - ww : b.x, y: top + rh * i + rh * 0.12 - (1 - k) * rh * 0.5, w: ww, h: rh * 0.72 }
      g.c.save()
      g.c.globalAlpha *= k
      A.rotate(g.c, bb, (i % 2 ? 1 : -1) * 0.03)
      tag(g, bb)
      g.c.fillStyle = p.red
      g.c.beginPath()
      g.c.arc(bb.x + size * 0.55, cy(bb), size * 0.2, 0, Math.PI * 2)
      g.c.fill()
      T(g, w, bb.x + size * 1.05, cy(bb), size, p.ink, { align: 'left' })
      g.c.restore()
    })
  }
}

// ── 字幕（20）────────────────────────────────────────────────────────

const sf = (g: G): string => strParam(g.v, 'subFont', 'heavy') || 'heavy'
const ss = (g: G): number => g.S * 0.052 * numParam(g.v, 'subSize', 1)
const sc = (g: G): string => strParam(g.v, 'subColor', '#ffffff') || '#ffffff'
const sk = (g: G): string => strParam(g.v, 'subStroke', '#16243b') || '#16243b'
const sIn = (g: G, d = 0, dur = 0.2): number => Ez.out3(clamp((g.lt - d) / dur))
const R = (g: G, s: string, size: number, color?: string, font?: string) => ({ s, font: font ?? sf(g), size, color: color ?? sc(g), o: { stroke: sk(g), strokeW: size * 0.16 } })
function one(g: G, s: string, x: number, y: number, size: number, maxW: number, color?: string): void {
  txt(g.c, s, x, y, sf(g), fit(g.c, s, sf(g), size, maxW), color ?? sc(g), { stroke: sk(g), strokeW: size * 0.16 })
}
/** 三段排一行，返回关键词的框（让各排版在它上面加东西） */
function row3(g: G, t0: string, key: string, b: Box, kmul: number, kcol?: string, kfont?: string): Box | null {
  const [a, k, c2] = splitKey(clean(t0), key)
  const s = ss(g)
  const boxes = runLine(g.c, [R(g, a, s), R(g, k, s * kmul, kcol ?? sc(g), kfont), R(g, c2, s)], cx(b), cy(b), b.w, s * 0.18)
  return k ? (boxes[a ? 1 : 0] ?? null) : null
}
const SUBS: Record<string, SubFn> = {
  mono: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    runLine(g.c, [R(g, a, s * 0.9, undefined, p.mono), R(g, k, s * 1.35), R(g, c2, s * 0.9, undefined, p.mono)], cx(b), cy(b), b.w, s * 0.2)
  },
  label: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    const boxes = runLine(g.c, [R(g, a, s), { s: k ? ` ${k} ` : '', font: sf(g), size: s * 1.15, color: 'rgba(0,0,0,0)' }, R(g, c2, s)], cx(b), cy(b), b.w, s * 0.1)
    const kb = k ? boxes[a ? 1 : 0] : null
    if (kb && k) {
      const kk = sIn(g, 0.05)
      tag(g, { x: kb.x, y: kb.y - (1 - kk) * s * 0.3, w: kb.w, h: kb.h }, { r: 0.12 })
      txt(g.c, k, cx(kb), cy(kb) - (1 - kk) * s * 0.3, sf(g), s * 1.15 * (kb.w / Math.max(1, measure(g.c, ` ${k} `, sf(g), s * 1.15))), p.ink)
    }
  },
  under: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    if (!k) return one(g, a, cx(b), cy(b), s, b.w)
    one(g, k, cx(b), cy(b) - s * 0.42, s * 1.8, b.w, p.mint)
    one(g, a + c2, cx(b), cy(b) + s * 0.92, s * 0.6, b.w)
  },
  over: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    if (!k) return one(g, a, cx(b), cy(b), s, b.w)
    one(g, a + c2, cx(b), cy(b) - s * 0.95, s * 0.6, b.w)
    one(g, k, cx(b), cy(b) + s * 0.35, s * 1.8, b.w, p.mint)
  },
  sandwich: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    if (!k) return one(g, a, cx(b), cy(b), s, b.w)
    if (a) one(g, a, cx(b), cy(b) - s * 1.1, s * 0.58, b.w)
    one(g, k, cx(b), cy(b), s * 1.6, b.w, p.mint)
    if (c2) one(g, c2, cx(b), cy(b) + s * 1.1, s * 0.58, b.w)
  },
  hilite: (g, t0, key, b) => {
    const kb = row3(g, t0, key, b, 1.1)
    if (!kb) return
    g.c.save()
    g.c.globalCompositeOperation = 'destination-over'
    hilite(g, { x: kb.x - 4, y: kb.y + kb.h * 0.25, w: kb.w + 8, h: kb.h * 0.6 }, sIn(g, 0.1, 0.3))
    g.c.restore()
  },
  bracket: (g, t0, key, b) => {
    const kb = row3(g, t0, key, b, 1.2, pal(g).mint)
    if (kb) bracket(g, { x: kb.x - ss(g) * 0.25, y: kb.y, w: kb.w + ss(g) * 0.5, h: kb.h }, pal(g).mint, sIn(g, 0.05, 0.25))
  },
  underline: (g, t0, key, b) => {
    const kb = row3(g, t0, key, b, 1.15)
    if (!kb) return
    const p = pal(g)
    const k = sIn(g, 0.1, 0.35)
    g.c.save()
    g.c.strokeStyle = p.mint
    g.c.lineWidth = ss(g) * 0.09
    g.c.beginPath()
    for (let x = 0; x <= kb.w * k; x += 2) {
      const y = kb.y + kb.h * 0.98 + Math.sin(x / (ss(g) * 0.18)) * ss(g) * 0.06
      if (x === 0) g.c.moveTo(kb.x + x, y)
      else g.c.lineTo(kb.x + x, y)
    }
    g.c.stroke()
    g.c.restore()
  },
  num: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    runLine(g.c, [R(g, a, s), R(g, /\d/.test(k) ? countText(k, sIn(g, 0, 0.6)) : k, s * 1.5, p.mint, p.mono), R(g, c2, s)], cx(b), cy(b), b.w, s * 0.15)
  },
  field: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    if (!k) return one(g, a, cx(b), cy(b), s, b.w)
    const lab = (a + c2).slice(0, 18)
    runLine(g.c, [R(g, `${lab}：`, s * 0.75, alpha(sc(g), 0.85)), R(g, k, s * 1.35, p.mint)], cx(b), cy(b), b.w, s * 0.1)
  },
  line2: (g, t0, key, b) => {
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    if (!k) return one(g, a, cx(b), cy(b), s, b.w)
    one(g, a, cx(b), cy(b) - s * 0.85, s * 0.78, b.w)
    one(g, k + c2, cx(b), cy(b) + s * 0.45, s * 1.55, b.w, pal(g).mint)
  },
  karaoke: (g, t0, key, b) => {
    const p = pal(g)
    const cs = chunks(clean(t0))
    const s = ss(g)
    const boxes = runLine(g.c, cs.map((x, i) => R(g, x, s, g.lt >= i * 0.26 ? sc(g) : alpha(sc(g), 0.4))), cx(b), cy(b), b.w, s * 0.08)
    const cur = Math.min(cs.length - 1, Math.floor(g.lt / 0.26))
    const bb = boxes[cur]
    if (bb) {
      g.c.save()
      g.c.globalCompositeOperation = 'destination-over'
      g.c.fillStyle = alpha(p.mint, 0.75)
      g.c.fillRect(bb.x, bb.y + bb.h * 0.85, bb.w, s * 0.1)
      g.c.restore()
    }
    void key
  },
  strike: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    const boxes = runLine(g.c, [R(g, a, s), R(g, k, s * 1.25, p.mint), R(g, c2, s)], cx(b), cy(b), b.w, s * 0.15)
    const kb = k ? boxes[a ? 1 : 0] : null
    if (kb) {
      txt(g.c, '?', kb.x + kb.w / 2, kb.y - s * 0.4, p.mono, s * 0.6, p.red, { alpha: 1 - sIn(g, 0.4, 0.2) })
      line(g.c, kb.x, kb.y - s * 0.4, kb.x + kb.w * sIn(g, 0.2, 0.2), kb.y - s * 0.4, p.red, s * 0.05)
    }
  },
  tag: (g, t0, key, b) => {
    const kb = row3(g, t0, key, b, 1.1)
    if (!kb) return
    g.c.save()
    g.c.globalCompositeOperation = 'destination-over'
    g.c.fillStyle = alpha(pal(g).ink, 0.75)
    g.c.beginPath()
    g.c.roundRect(kb.x - ss(g) * 0.15, kb.y, (kb.w + ss(g) * 0.3) * sIn(g, 0.05, 0.25), kb.h, ss(g) * 0.12)
    g.c.fill()
    g.c.restore()
  },
  cite: (g, t0, key, b) => {
    const p = pal(g)
    const kb = row3(g, t0, key, b, 1.15)
    if (kb) txt(g.c, `[${(g.seed % 9) + 1}]`, kb.x + kb.w + 2, kb.y + kb.h * 0.15, p.mono, ss(g) * 0.4, p.mint, { align: 'left', alpha: sIn(g, 0.2) })
  },
  type: (g, t0, key, b) => {
    const text = clean(t0)
    const shown = typed(text, g.lt, 16)
    const kb = row3(g, shown + (shown.length < text.length && Math.floor(g.t * 3) % 2 ? '_' : ''), key && shown.includes(key) ? key : '', b, 1.15, pal(g).mint)
    void kb
  },
  split: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    if (!k) return one(g, a, cx(b), cy(b), s, b.w)
    const ks = fit(g.c, k, sf(g), s * 1.6, b.w * 0.45)
    const kw = measure(g.c, k, sf(g), ks)
    one(g, k, cx(b), cy(b), ks, b.w, p.mint)
    txt(g.c, a, cx(b) - kw / 2 - s * 0.35, cy(b), sf(g), fit(g.c, a, sf(g), s * 0.6, b.w * 0.27), sc(g), { align: 'right', stroke: sk(g), strokeW: s * 0.1 })
    txt(g.c, c2, cx(b) + kw / 2 + s * 0.35, cy(b), sf(g), fit(g.c, c2, sf(g), s * 0.6, b.w * 0.27), sc(g), { align: 'left', stroke: sk(g), strokeW: s * 0.1 })
  },
  frame: (g, t0, key, b) => {
    const p = pal(g)
    const s = ss(g)
    const text = clean(t0)
    const w = Math.min(b.w, measure(g.c, text, sf(g), s) + s * 1.6)
    const bb = { x: cx(b) - w / 2, y: cy(b) - s * 0.8, w, h: s * 1.6 }
    g.c.save()
    g.c.strokeStyle = sc(g)
    g.c.lineWidth = Math.max(1, s * 0.04)
    g.c.strokeRect(bb.x, bb.y, bb.w * sIn(g, 0, 0.3), bb.h)
    g.c.restore()
    row3(g, t0, key, { ...b, w: w - s }, 1.1, p.mint)
  },
  box: (g, t0, key, b) => {
    const kb = row3(g, t0, key, b, 1.1, pal(g).paper)
    if (!kb) return
    g.c.save()
    g.c.globalCompositeOperation = 'destination-over'
    g.c.fillStyle = pal(g).ink
    g.c.fillRect(kb.x - ss(g) * 0.15, kb.y, (kb.w + ss(g) * 0.3) * sIn(g, 0, 0.25), kb.h)
    g.c.restore()
  },
  caps: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    if (!k) return one(g, a, cx(b), cy(b), s, b.w)
    txt(g.c, (a + c2).slice(0, 24), cx(b), cy(b) - s * 0.75, sf(g), fit(g.c, a + c2, sf(g), s * 0.5, b.w), sc(g), { spacing: 0.35, stroke: sk(g), strokeW: s * 0.08 })
    one(g, k, cx(b), cy(b) + s * 0.3, s * 1.45, b.w, p.mint)
  }
}

// ── MG（21）──────────────────────────────────────────────────────────

const fitIn = (b: Box, ar: number): Box => {
  const w = Math.min(b.w, b.h * ar)
  const h = w / ar
  return { x: cx(b) - w / 2, y: cy(b) - h / 2, w, h }
}
/** MG 卡：叠加和全屏都用白标签卡（全屏时更大更平） */
function card(g: G, b: Box, full: boolean, no?: number): Box {
  tag(g, b, { r: full ? 0.02 : 0.04, ...(no !== undefined ? { no } : {}) })
  if (full) grid(g, b, 0.6)
  return { x: b.x + b.w * 0.06, y: b.y + b.h * 0.12, w: b.w * 0.88, h: b.h * 0.8 }
}
const title = (g: G, b: Box, s: string): number => {
  const size = fit(g.c, s, pal(g).head, Math.min(g.S * 0.048, b.h * 0.14), b.w)
  T(g, s, b.x, b.y + size * 0.5, size, pal(g).ink, { align: 'left' })
  return size * 1.4
}
const MG: Record<string, MgFn> = {
  brain: (g, b0, d, full) => {
    const p = pal(g)
    const [area = '前额叶', lab = ''] = d
    const b = card(g, fitIn(b0, 1.5), full, 1)
    const x = b.x + b.w * 0.38
    const y = cy(b)
    const r = Math.min(b.w * 0.32, b.h * 0.42)
    const k = grow(g, 0, 0.6)
    g.c.save()
    g.c.strokeStyle = p.ink
    g.c.lineWidth = g.S * 0.004
    g.c.beginPath()
    g.c.ellipse(x, y, r * 1.15, r * 0.85, 0, Math.PI * 0.95, Math.PI * 0.95 + Math.PI * 2 * k)
    g.c.stroke()
    for (let i = 0; i < 4; i += 1) {
      g.c.beginPath()
      g.c.arc(x - r * 0.5 + i * r * 0.35, y - r * 0.1, r * 0.25, Math.PI * 1.1, Math.PI * 1.9)
      g.c.stroke()
    }
    const lit = 0.6 + 0.4 * Math.sin(g.t * 4)
    g.c.fillStyle = alpha(p.mint, 0.55 * lit * grow(g, 0.5, 0.3))
    g.c.beginPath()
    g.c.ellipse(x - r * 0.65, y - r * 0.2, r * 0.42, r * 0.5, 0.3, 0, Math.PI * 2)
    g.c.fill()
    g.c.restore()
    const tx = b.x + b.w * 0.78
    line(g.c, x - r * 0.6, y - r * 0.2, tx - b.w * 0.08, y - r * 0.5, p.ink, 1.5)
    T(g, area, tx, y - r * 0.5, fit(g.c, area, p.head, b.h * 0.12, b.w * 0.3), p.ink, { a: grow(g, 0.6, 0.3) })
    if (lab) M(g, lab, tx, y - r * 0.5 + b.h * 0.12, b.h * 0.06, alpha(p.ink, 0.6), { a: grow(g, 0.7, 0.3) })
  },
  filter: (g, b0, d, full) => {
    const p = pal(g)
    const xs = items(d, 0)
    const keep = xs.length > 1 ? (xs[xs.length - 1] as string) : '重点'
    const ins = xs.length > 1 ? xs.slice(0, -1) : ['声音', '颜色', '运动']
    const b = card(g, fitIn(b0, 1.6), full, 2)
    const top = b.y
    const fw = b.w * 0.5
    g.c.save()
    g.c.strokeStyle = p.ink
    g.c.lineWidth = g.S * 0.004
    g.c.beginPath()
    g.c.moveTo(cx(b) - fw / 2, top + b.h * 0.35)
    g.c.lineTo(cx(b) + fw / 2, top + b.h * 0.35)
    g.c.lineTo(cx(b) + fw * 0.1, top + b.h * 0.7)
    g.c.lineTo(cx(b) - fw * 0.1, top + b.h * 0.7)
    g.c.closePath()
    g.c.stroke()
    g.c.restore()
    ins.forEach((s, i) => {
      const t = (g.lt * 0.6 + i / ins.length) % 1
      const y = top + b.h * 0.05 + t * b.h * 0.3
      const x = cx(b) + (i - (ins.length - 1) / 2) * fw * 0.32 * (1 - t * 0.6)
      T(g, s, x, y, b.h * 0.06, alpha(p.ink, 0.7 * (1 - t)))
    })
    const k = grow(g, 0.5, 0.3)
    tag(g, { x: cx(b) - b.w * 0.15, y: top + b.h * 0.76, w: b.w * 0.3, h: b.h * 0.18 }, { fill: alpha(p.mint, 0.4) })
    T(g, keep, cx(b), top + b.h * 0.85, fit(g.c, keep, p.head, b.h * 0.09, b.w * 0.26), p.ink, { a: k })
  },
  updown: (g, b0, d, full) => {
    const p = pal(g)
    const [l, r] = [kv(d[0] ?? '自下而上:被刺激吸引'), kv(d[1] ?? '自上而下:主动去找')]
    const b = card(g, b0, full, 3)
    const w = b.w * 0.45
    ;[l, r].forEach(([t1, t2], i) => {
      const x = i ? b.x + b.w - w : b.x
      const k = grow(g, i * 0.3, 0.4)
      const ax = x + w / 2
      const y0 = i ? b.y + b.h * 0.2 : b.y + b.h * 0.75
      const y1 = i ? b.y + b.h * 0.55 : b.y + b.h * 0.4
      g.c.save()
      g.c.strokeStyle = i ? p.ink : p.mint
      g.c.lineWidth = g.S * 0.012
      g.c.lineCap = 'round'
      g.c.beginPath()
      g.c.moveTo(ax, y0)
      g.c.lineTo(ax, lerp(y0, y1, k))
      g.c.stroke()
      g.c.restore()
      T(g, t1, ax, b.y + b.h * 0.08, fit(g.c, t1, p.head, b.h * 0.08, w), p.ink)
      T(g, t2, ax, b.y + b.h * 0.9, fit(g.c, t2, p.head, b.h * 0.055, w), alpha(p.ink, 0.65), { a: grow(g, 0.5 + i * 0.3, 0.3) })
    })
  },
  contrast: (g, b0, d, full) => {
    const p = pal(g)
    const xs = items(d, 0).slice(0, 3)
    const b = card(g, fitIn(b0, 2.2), full, 4)
    const cw = b.w / Math.max(1, xs.length)
    xs.forEach((s, i) => {
      const k = grow(g, i * 0.2, 0.3)
      const x = b.x + cw * (i + 0.5)
      const y = b.y + b.h * 0.42
      const big = i === 1 ? 1.6 : 1
      const pop = 0.5 + 0.5 * Math.sin(g.t * 3 + i)
      for (let j = 0; j < 9; j += 1) {
        const px = x + ((j % 3) - 1) * cw * 0.22
        const py = y + (Math.floor(j / 3) - 1) * cw * 0.22
        const odd = j === 4
        g.c.fillStyle = odd ? (i === 0 ? p.red : p.mint) : alpha(p.ink, 0.25)
        g.c.beginPath()
        g.c.arc(px, py, cw * 0.06 * k * (odd && i === 1 ? big : 1) * (odd ? 1 + pop * 0.15 : 1), 0, Math.PI * 2)
        g.c.fill()
      }
      T(g, s, x, b.y + b.h * 0.88, fit(g.c, s, p.head, b.h * 0.08, cw * 0.9), p.ink, { a: k })
    })
  },
  motion: (g, b0, d) => {
    const p = pal(g)
    const [lab = '大脑对运动很敏感', tip = ''] = d
    const r = Math.min(b0.w, b0.h) * 0.38
    const x = cx(b0)
    const y = cy(b0)
    g.c.save()
    for (let i = 1; i <= 3; i += 1) {
      g.c.strokeStyle = alpha(p.paper, 0.6)
      g.c.lineWidth = 1.5
      g.c.beginPath()
      g.c.arc(x, y, (r * i) / 3, 0, Math.PI * 2)
      g.c.stroke()
    }
    const a = g.t * 2
    g.c.fillStyle = alpha(p.mint, 0.35)
    g.c.beginPath()
    g.c.moveTo(x, y)
    g.c.arc(x, y, r, a - 0.6, a)
    g.c.closePath()
    g.c.fill()
    const bx = x + Math.cos(g.t * 0.8) * r * 0.6
    const by = y + Math.sin(g.t * 1.3) * r * 0.4
    g.c.fillStyle = p.red
    g.c.beginPath()
    g.c.arc(bx, by, r * 0.06, 0, Math.PI * 2)
    g.c.fill()
    g.c.restore()
    const lw = Math.min(b0.w, measure(g.c, lab, p.head, r * 0.18) + r * 0.3)
    tag(g, { x: x - lw / 2, y: y + r * 1.08, w: lw, h: r * 0.3 })
    T(g, lab, x, y + r * 1.23, fit(g.c, lab, p.head, r * 0.16, lw * 0.9))
    if (tip) M(g, tip, x, y - r * 1.12, r * 0.12, p.paper)
  },
  overload: (g, b0, d, full) => {
    const p = pal(g)
    const [lab = '信息过载', tip = ''] = d
    const b = card(g, fitIn(b0, 1.7), full, 6)
    const words = ['嗡嗡声', '交谈', '电视', '杂物', '车辆', '行人', '消息', '灯光']
    words.forEach((w, i) => {
      const k = grow(g, i * 0.1, 0.25)
      const x = b.x + b.w * (0.1 + ((i * 37) % 80) / 100)
      const y = b.y + b.h * (0.15 + ((i * 53) % 60) / 100)
      tag(g, { x: x - b.w * 0.07, y: y - b.h * 0.05, w: b.w * 0.14 * k, h: b.h * 0.1 })
      if (k > 0.8) T(g, w, x, y, b.h * 0.045, alpha(p.ink, 0.8))
    })
    const kk = grow(g, 1, 0.3)
    T(g, lab, cx(b), b.y + b.h * 0.92, fit(g.c, lab, p.head, b.h * 0.1, b.w), p.red, { a: kk })
    if (tip) M(g, tip, cx(b), b.y + b.h * 1.0, b.h * 0.05, alpha(p.ink, 0.6), { a: kk })
  },
  emotion: (g, b0, d, full) => {
    const p = pal(g)
    const xs = items(d, 0).slice(0, 6)
    const b = card(g, fitIn(b0, 1.4), full, 7)
    const x = cx(b)
    const y = cy(b)
    const r = Math.min(b.w, b.h) * 0.4
    const n = Math.max(3, xs.length)
    const hi = Math.floor(g.lt / 0.8) % n
    xs.forEach((s, i) => {
      const a0 = (i / n) * Math.PI * 2 - Math.PI / 2
      const a1 = a0 + (Math.PI * 2) / n
      const k = grow(g, i * 0.1, 0.3)
      g.c.fillStyle = i === hi ? p.mint : alpha(p.ink, 0.08 + (i % 2) * 0.06)
      g.c.beginPath()
      g.c.moveTo(x, y)
      g.c.arc(x, y, r * k, a0 + 0.02, a1 - 0.02)
      g.c.closePath()
      g.c.fill()
      const am = (a0 + a1) / 2
      T(g, s, x + Math.cos(am) * r * 0.65, y + Math.sin(am) * r * 0.65, fit(g.c, s, p.head, r * 0.14, r * 0.6), p.ink, { a: k })
    })
  },
  memory: (g, b0, d, full) => {
    const p = pal(g)
    const [t1 = '遗忘曲线', lab = ''] = d
    const b = card(g, fitIn(b0, 1.7), full, 8)
    const top = b.y + title(g, b, t1)
    const pl = { x: b.x + b.w * 0.06, y: top, w: b.w * 0.9, h: b.y + b.h - top - b.h * 0.08 }
    grid(g, pl, 1)
    line(g.c, pl.x, pl.y + pl.h, pl.x + pl.w, pl.y + pl.h, p.ink, 2)
    line(g.c, pl.x, pl.y, pl.x, pl.y + pl.h, p.ink, 2)
    const k = grow(g, 0.2, 1)
    g.c.save()
    g.c.strokeStyle = p.red
    g.c.lineWidth = g.S * 0.006
    g.c.beginPath()
    for (let i = 0; i <= 40 * k; i += 1) {
      const x = i / 40
      const y = Math.exp(-x * 3.2)
      const px = pl.x + pl.w * x
      const py = pl.y + pl.h * (1 - y * 0.92)
      if (i === 0) g.c.moveTo(px, py)
      else g.c.lineTo(px, py)
    }
    g.c.stroke()
    g.c.restore()
    if (lab) M(g, lab, pl.x + pl.w, pl.y + pl.h + b.h * 0.05, b.h * 0.045, alpha(p.ink, 0.6), { align: 'right' })
  },
  dopamine: (g, b0, d) => {
    const p = pal(g)
    const [v0 = '85%', lab = '多巴胺'] = d
    const b = fitIn(b0, 2.2)
    tag(g, b, { no: 9 })
    M(g, 'READOUT', b.x + b.w * 0.06, b.y + b.h * 0.2, b.h * 0.08, alpha(p.ink, 0.55), { align: 'left' })
    T(g, lab, b.x + b.w * 0.06, b.y + b.h * 0.42, fit(g.c, lab, p.head, b.h * 0.16, b.w * 0.4), p.ink, { align: 'left' })
    txt(g.c, countText(v0, grow(g, 0, 0.8)), b.x + b.w * 0.94, b.y + b.h * 0.42, p.mono, b.h * 0.32, p.mint, { align: 'right' })
    const n = 60
    g.c.save()
    g.c.strokeStyle = p.ink
    g.c.lineWidth = 2
    g.c.beginPath()
    for (let i = 0; i <= n; i += 1) {
      const x = b.x + b.w * 0.06 + (b.w * 0.88 * i) / n
      const ph = (i / n) * 8 - g.t * 3
      const y = b.y + b.h * 0.78 - Math.max(0, Math.sin(ph)) ** 6 * b.h * 0.18
      if (i === 0) g.c.moveTo(x, y)
      else g.c.lineTo(x, y)
    }
    g.c.stroke()
    g.c.restore()
  },
  persuade: (g, b0, d, full) => {
    const p = pal(g)
    const xs = items(d, 0).slice(0, 3)
    const b = card(g, fitIn(b0, 1.3), full, 10)
    const x = cx(b)
    const y = cy(b) + b.h * 0.05
    const r = Math.min(b.w, b.h) * 0.36
    const pts = [0, 1, 2].map((i) => [x + Math.cos(-Math.PI / 2 + (i * Math.PI * 2) / 3) * r, y + Math.sin(-Math.PI / 2 + (i * Math.PI * 2) / 3) * r] as const)
    const k = grow(g, 0, 0.6)
    g.c.save()
    g.c.strokeStyle = p.ink
    g.c.lineWidth = g.S * 0.004
    g.c.beginPath()
    pts.forEach(([px, py], i) => (i ? g.c.lineTo(lerp(x, px, k), lerp(y, py, k)) : g.c.moveTo(lerp(x, px, k), lerp(y, py, k))))
    g.c.closePath()
    g.c.stroke()
    g.c.fillStyle = alpha(p.mint, 0.25)
    g.c.fill()
    g.c.restore()
    xs.forEach((s, i) => {
      const [px, py] = pts[i] as readonly [number, number]
      const kk = grow(g, 0.4 + i * 0.2, 0.25)
      const w = Math.min(b.w * 0.36, measure(g.c, s, p.head, b.h * 0.07) + b.h * 0.08)
      tag(g, { x: px - w / 2, y: py - b.h * 0.06, w: w * kk, h: b.h * 0.12 }, { fill: alpha(p.mint, 0.5) })
      if (kk > 0.8) T(g, s, px, py, fit(g.c, s, p.head, b.h * 0.06, w * 0.9))
    })
  },
  heatmap: (g, b0, d, full) => {
    const p = pal(g)
    const [lab = '眼睛先看哪', tip = ''] = d
    const b = card(g, fitIn(b0, 1.6), full, 11)
    const pict = g.image(g.slot)
    const ib = { x: b.x, y: b.y, w: b.w, h: b.h * 0.82 }
    if (pict) {
      g.c.save()
      g.c.beginPath()
      g.c.rect(ib.x, ib.y, ib.w, ib.h)
      g.c.clip()
      const s = Math.max(ib.w / pict.iw, ib.h / pict.ih)
      g.c.drawImage(pict.img, cx(ib) - (pict.iw * s) / 2, cy(ib) - (pict.ih * s) / 2, pict.iw * s, pict.ih * s)
      g.c.restore()
    } else {
      g.c.fillStyle = alpha(p.ink, 0.12)
      g.c.fillRect(ib.x, ib.y, ib.w, ib.h)
    }
    const spots: Array<[number, number, number]> = [[0.35, 0.35, 1], [0.65, 0.4, 0.7], [0.5, 0.7, 0.45]]
    spots.forEach(([sx, sy, w], i) => {
      const k = grow(g, i * 0.25, 0.4)
      const R0 = ib.w * 0.18 * w * k
      const gr = g.c.createRadialGradient(ib.x + ib.w * sx, ib.y + ib.h * sy, 0, ib.x + ib.w * sx, ib.y + ib.h * sy, R0 + 1)
      gr.addColorStop(0, alpha(p.red, 0.7))
      gr.addColorStop(0.5, alpha('#ffd23f', 0.45))
      gr.addColorStop(1, alpha(p.mint, 0))
      g.c.fillStyle = gr
      g.c.fillRect(ib.x, ib.y, ib.w, ib.h)
    })
    T(g, lab, b.x, b.y + b.h * 0.92, fit(g.c, lab, p.head, b.h * 0.08, b.w * 0.6), p.ink, { align: 'left' })
    if (tip) M(g, tip, b.x + b.w, b.y + b.h * 0.92, b.h * 0.05, alpha(p.ink, 0.6), { align: 'right' })
  },
  neuron: (g, b0, d) => {
    const p = pal(g)
    const [lab = '', tip = ''] = d
    const b = fitIn(b0, 2)
    const nodes = Array.from({ length: 7 }, (_, i) => [b.x + b.w * (0.08 + ((i * 41) % 86) / 100), b.y + b.h * (0.15 + ((i * 67) % 70) / 100)] as const)
    g.c.save()
    nodes.forEach(([x0, y0], i) => {
      const [x1, y1] = nodes[(i + 2) % nodes.length] as readonly [number, number]
      line(g.c, x0, y0, x1, y1, alpha(p.paper, 0.6), 1.5)
      const t = (g.t * 0.8 + i * 0.3) % 1
      g.c.fillStyle = p.mint
      g.c.beginPath()
      g.c.arc(lerp(x0, x1, t), lerp(y0, y1, t), g.S * 0.006, 0, Math.PI * 2)
      g.c.fill()
    })
    nodes.forEach(([x, y], i) => {
      g.c.fillStyle = i % 3 ? p.paper : p.mint
      g.c.beginPath()
      g.c.arc(x, y, g.S * 0.014 * grow(g, i * 0.06, 0.25), 0, Math.PI * 2)
      g.c.fill()
    })
    g.c.restore()
    if (lab) {
      const w = measure(g.c, lab, p.head, g.S * 0.04) + g.S * 0.04
      tag(g, { x: cx(b) - w / 2, y: b.y + b.h + g.S * 0.01, w, h: g.S * 0.06 })
      T(g, lab, cx(b), b.y + b.h + g.S * 0.04, g.S * 0.04)
    }
    if (tip) M(g, tip, cx(b), b.y - g.S * 0.02, g.S * 0.022, p.paper)
  },
  experiment: (g, b0, d, full) => {
    const p = pal(g)
    const [hyp = '', res = ''] = d
    const b = card(g, b0, full, 13)
    M(g, 'HYPOTHESIS 假设', b.x, b.y + b.h * 0.06, b.h * 0.045, p.mint, { align: 'left' })
    para(g.c, reveal(hyp, grow(g, 0.1, 0.8)), { x: b.x, y: b.y + b.h * 0.12, w: b.w, h: b.h * 0.3 }, p.head, Math.min(g.S * 0.05, b.h * 0.09), p.ink, 3)
    line(g.c, b.x, b.y + b.h * 0.52, b.x + b.w * grow(g, 0.8, 0.4), b.y + b.h * 0.52, alpha(p.ink, 0.3), 1.5)
    M(g, 'RESULT 结果', b.x, b.y + b.h * 0.6, b.h * 0.045, p.red, { align: 'left', a: grow(g, 1, 0.3) })
    para(g.c, reveal(res, grow(g, 1.1, 0.8)), { x: b.x, y: b.y + b.h * 0.66, w: b.w, h: b.h * 0.3 }, p.head, Math.min(g.S * 0.05, b.h * 0.09), p.ink, 3)
  },
  bars: (g, b0, d, full) => {
    const p = pal(g)
    const [t1 = '', ...rest] = d
    const xs = rest.map(kv)
    const b = card(g, fitIn(b0, 1.6), full, 14)
    const top = b.y + title(g, b, t1)
    const max = Math.max(...xs.map(([, v0]) => numOf(v0)), 1)
    const rh = Math.min((b.y + b.h - top) / Math.max(1, xs.length), g.S * 0.08)
    xs.forEach(([n0, v0], i) => {
      const k = grow(g, 0.2 + i * 0.15, 0.6)
      const y = top + rh * (i + 0.5)
      T(g, n0, b.x, y, rh * 0.34, p.ink, { align: 'left', maxW: b.w * 0.28 })
      const bw = b.w * 0.55 * (numOf(v0) / max) * k
      g.c.fillStyle = i === 0 ? p.mint : alpha(p.ink, 0.3)
      g.c.fillRect(b.x + b.w * 0.3, y - rh * 0.2, bw, rh * 0.4)
      M(g, countText(v0, k), b.x + b.w * 0.3 + bw + 8, y, rh * 0.32, p.ink, { align: 'left' })
    })
  },
  pie: (g, b0, d) => {
    const p = pal(g)
    const [t1 = '', pct = '50'] = d
    const r = Math.min(b0.w, b0.h) * 0.32
    const x = cx(b0)
    const y = cy(b0) - r * 0.1
    const fr = clamp(numOf(pct) / 100) * grow(g, 0.1, 0.9)
    g.c.save()
    g.c.fillStyle = p.paper
    g.c.beginPath()
    g.c.arc(x, y, r, 0, Math.PI * 2)
    g.c.fill()
    g.c.fillStyle = p.mint
    g.c.beginPath()
    g.c.moveTo(x, y)
    g.c.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * fr)
    g.c.closePath()
    g.c.fill()
    g.c.strokeStyle = p.ink
    g.c.lineWidth = 2
    g.c.beginPath()
    g.c.arc(x, y, r, 0, Math.PI * 2)
    g.c.stroke()
    g.c.restore()
    txt(g.c, `${Math.round(fr * 100)}%`, x, y, p.mono, r * 0.42, p.ink)
    if (t1) {
      const w = Math.min(b0.w, measure(g.c, t1, p.head, r * 0.2) + r * 0.3)
      tag(g, { x: x - w / 2, y: y + r * 1.1, w, h: r * 0.34 })
      T(g, t1, x, y + r * 1.27, fit(g.c, t1, p.head, r * 0.18, w * 0.9))
    }
  },
  counter: (g, b0, d) => {
    const p = pal(g)
    const [v0 = '50%', lab = ''] = d
    const b = fitIn(b0, 2.2)
    tag(g, b, { no: 16 })
    txt(g.c, countText(v0, grow(g, 0, 0.9)), cx(b), b.y + b.h * 0.45, p.mono, fit(g.c, v0, p.mono, b.h * 0.48, b.w * 0.86), p.ink)
    if (lab) T(g, lab, cx(b), b.y + b.h * 0.82, fit(g.c, lab, p.head, b.h * 0.12, b.w * 0.86), alpha(p.ink, 0.7))
    g.c.fillStyle = p.mint
    g.c.fillRect(b.x, b.y + b.h - g.S * 0.008, b.w * grow(g, 0.3, 0.6), g.S * 0.008)
  },
  checklist: (g, b0, d, full) => {
    const p = pal(g)
    const xs = items(d, 0).slice(0, 5)
    const b = card(g, fitIn(b0, 1.5), full, 17)
    const rh = Math.min(b.h / Math.max(1, xs.length), g.S * 0.09)
    xs.forEach((s, i) => {
      const k = grow(g, 0.15 + i * 0.3, 0.2)
      const y = b.y + rh * (i + 0.5)
      const bs = rh * 0.5
      g.c.strokeStyle = p.ink
      g.c.lineWidth = 2
      g.c.strokeRect(b.x, y - bs / 2, bs, bs)
      if (k > 0.5) {
        g.c.strokeStyle = p.mint
        g.c.lineWidth = bs * 0.18
        g.c.beginPath()
        g.c.moveTo(b.x + bs * 0.18, y)
        g.c.lineTo(b.x + bs * 0.42, y + bs * 0.24)
        g.c.lineTo(b.x + bs * 0.88, y - bs * 0.3)
        g.c.stroke()
      }
      T(g, s, b.x + bs * 1.5, y, fit(g.c, s, p.head, rh * 0.42, b.w - bs * 1.6), p.ink, { align: 'left', a: grow(g, i * 0.3, 0.2) })
    })
  },
  quote: (g, b0, d, full) => {
    const p = pal(g)
    const [q = '', who = ''] = d
    const b = card(g, fitIn(b0, 2), full, 18)
    T(g, '“', b.x, b.y + b.h * 0.12, b.h * 0.3, p.mint, { align: 'left' })
    para(g.c, reveal(q, grow(g, 0.1, 0.7)), { x: b.x + b.w * 0.05, y: b.y + b.h * 0.2, w: b.w * 0.9, h: b.h * 0.6 }, p.head, Math.min(g.S * 0.055, b.h * 0.15), p.ink, 3)
    if (who) M(g, `— ${who}`, b.x + b.w, b.y + b.h * 0.92, b.h * 0.06, alpha(p.ink, 0.6), { align: 'right' })
  },
  steps: (g, b0, d, full) => {
    const p = pal(g)
    const xs = items(d, 0).slice(0, 4)
    const b = card(g, fitIn(b0, 1.7), full, 19)
    const rh = b.h / Math.max(1, xs.length)
    xs.forEach((s, i) => {
      const k = grow(g, i * 0.25, 0.25)
      const y = b.y + rh * (i + 0.5)
      M(g, `STEP ${i + 1}`, b.x, y, rh * 0.22, p.mint, { align: 'left', a: k })
      T(g, reveal(s, k), b.x + b.w * 0.25, y, fit(g.c, s, p.head, rh * 0.38, b.w * 0.74), p.ink, { align: 'left' })
      if (i < xs.length - 1) line(g.c, b.x, y + rh / 2, b.x + b.w * k, y + rh / 2, alpha(p.ink, 0.15), 1)
    })
  },
  vs: (g, b0, d, full) => {
    const p = pal(g)
    const [l, r] = [kv(d[0] ?? ''), kv(d[1] ?? '')]
    const b = card(g, fitIn(b0, 2), full, 20)
    const w = b.w / 2
    ;[l, r].forEach(([t1, t2], i) => {
      const k = grow(g, i * 0.25, 0.3)
      const x = b.x + w * (i + 0.5)
      M(g, i ? 'B 组' : 'A 组', x, b.y + b.h * 0.12, b.h * 0.06, i ? p.mint : alpha(p.ink, 0.6), { a: k })
      T(g, t1, x, b.y + b.h * 0.42, fit(g.c, t1, p.head, b.h * 0.14, w * 0.86), p.ink, { a: k })
      T(g, t2, x, b.y + b.h * 0.7, fit(g.c, t2, p.head, b.h * 0.08, w * 0.86), alpha(p.ink, 0.7), { a: k })
    })
    line(g.c, cx(b), b.y + b.h * 0.08, cx(b), b.y + b.h * (0.08 + 0.84 * grow(g, 0, 0.4)), p.ink, 1.5)
  },
  scatter: (g, b0, d, full) => {
    const p = pal(g)
    const [t1 = '', lab = ''] = d
    const b = card(g, fitIn(b0, 1.6), full, 21)
    const top = b.y + title(g, b, t1)
    const pl = { x: b.x + b.w * 0.05, y: top, w: b.w * 0.9, h: b.y + b.h - top - b.h * 0.06 }
    line(g.c, pl.x, pl.y + pl.h, pl.x + pl.w, pl.y + pl.h, p.ink, 2)
    line(g.c, pl.x, pl.y, pl.x, pl.y + pl.h, p.ink, 2)
    for (let i = 0; i < 26; i += 1) {
      const x = ((i * 37) % 100) / 100
      const y = clamp(x * 0.8 + (((i * 53) % 40) - 20) / 100)
      const k = grow(g, i * 0.03, 0.2)
      g.c.fillStyle = alpha(p.ink, 0.55)
      g.c.beginPath()
      g.c.arc(pl.x + pl.w * x, pl.y + pl.h * (1 - y), g.S * 0.006 * k, 0, Math.PI * 2)
      g.c.fill()
    }
    const k = grow(g, 0.8, 0.5)
    line(g.c, pl.x, pl.y + pl.h * 0.95, pl.x + pl.w * k, pl.y + pl.h * (0.95 - 0.8 * k), p.mint, g.S * 0.006)
    if (lab) M(g, lab, pl.x + pl.w, pl.y + pl.h + b.h * 0.04, b.h * 0.045, alpha(p.ink, 0.6), { align: 'right' })
  }
}

// ── 入场动画（20）────────────────────────────────────────────────────

const AN: Record<string, AnimFn> = {
  type: (c, _b, p) => (A.fade(c, p * 4), p),
  wipe: (c, b, p) => (A.clip(c, b, Ez.io3(p), 'l'), 1),
  fade: (c, _b, p) => (A.fade(c, p), 1),
  rise: (c, _b, p, S) => (A.move(c, p, 0, S * 0.03), A.fade(c, p * 2), 1),
  plot: (c, b, p) => (A.clip(c, b, Ez.out2(p), 'l', 4), Ez.out2(p)),
  scan: (c, b, p) => (A.clip(c, b, Ez.io3(p), 'd'), 1),
  mask: (c, b, p) => {
    c.beginPath()
    c.rect(b.x - 20, b.y - 20, b.w + 40, b.h + 40)
    c.clip()
    c.translate(0, (1 - Ez.out4(p)) * (b.h + 40))
    return 1
  },
  grid: (c, b, p) => (A.blinds(c, b, Ez.out3(p), 6, true), 1),
  slidel: (c, b, p) => (A.move(c, p, -b.w * 0.15, 0, Ez.out4), A.fade(c, p * 2), 1),
  slider: (c, b, p) => (A.move(c, p, b.w * 0.15, 0, Ez.out4), A.fade(c, p * 2), 1),
  reveal: (c, b, p) => (A.clip(c, b, Ez.out3(p), 'r'), 1),
  tick: (c, _b, p) => (c.globalAlpha *= Math.floor(clamp(p) * 5) / 5 + 0.2, 1),
  blinds: (c, b, p) => (A.blinds(c, b, Ez.out3(p), 5), 1),
  fold: (c, b, p) => (A.scaleXY(c, b, 1, Math.max(0.02, Ez.out3(p)), 0.5, 0), 1),
  focus: (c, _b, p, S) => {
    const px = (1 - Ez.out3(p)) * S * 0.01
    if (px > 0.3) c.filter = `blur(${px.toFixed(1)}px)`
    A.fade(c, p * 3)
    return 1
  },
  zoom: (c, b, p) => (A.scale(c, b, p, 0.85), A.fade(c, p * 2), 1),
  drop: (c, _b, p, S) => (A.move(c, p, 0, -S * 0.03), A.fade(c, p * 2), 1),
  stamp: (c, b, p) => (A.scale(c, b, clamp(p * 1.6), 1.5, (x) => x), A.fade(c, p * 4), 1),
  pulse: (c, b, p) => (A.scale(c, b, 1, 1 + Math.sin(clamp(p) * Math.PI) * 0.08), A.fade(c, p * 3), 1),
  count: (c, _b, p) => (A.fade(c, p * 4), p)
}

// ── 全屏底、主画面调子 ───────────────────────────────────────────────

function fullBg(e: Env): void {
  const p = pal(e)
  const c = e.c
  c.fillStyle = '#eef2f3'
  c.fillRect(0, 0, e.W, e.H)
  grid(e, { x: 0, y: 0, w: e.W, h: e.H }, 1)
  M(e, `LAB · ${strParam(e.v, 'brand', '') || '实验记录'}`, e.W * 0.04, e.H * 0.05, e.S * 0.02, alpha(p.ink, 0.6), { align: 'left' })
}
function hostTone(e: Env): void {
  const p = pal(e)
  if (p.cool <= 0) return
  const c = e.c
  c.save()
  c.globalCompositeOperation = 'soft-light'
  c.globalAlpha = Math.min(1, p.cool * 0.8)
  c.fillStyle = '#5aa8c8'
  c.fillRect(0, 0, e.W, e.H)
  c.restore()
}
function brollCaption(g: G, s: string): void {
  if (!s) return
  const p = pal(g)
  const size = fit(g.c, s, p.head, g.S * 0.038, g.W * 0.5)
  const w = measure(g.c, s, p.head, size) + size * 3.6
  const bb = { x: g.W * 0.04, y: g.H * 0.05, w: w * grow(g, 0.1, 0.3), h: size * 1.7 }
  tag(g, bb, { no: g.slot + 1 })
  if (bb.w > w * 0.8) T(g, s, bb.x + size * 2.8, cy(bb), size, p.ink, { align: 'left' })
}

/** 句子拆到头两边时用的素字：只有这一风格的大字（字体、颜色、描边 / 阴影），不画色块、框、圆点这些装饰 */
const plain: KwFn = (g, b, ws) => {
  const p = pal(g)
  const s = jw(ws)
  const size = fit(g.c, s, p.head, Math.min(g.S * 0.3, b.h), b.w * 0.96)
  const c = g.c
  c.save()
  c.shadowColor = alpha(p.ink, 0.6)
  c.shadowBlur = size * 0.22
  c.shadowOffsetY = size * 0.05
  T(g, s, cx(b), b.y + b.h - size * 0.45, size, p.paper, { a: grow(g, 0, 0.15) })
  c.restore()
}

export const LAB: E2tStyleMod = {
  number: 26,
  params: P,
  palette: (v) => palette(v) as unknown as Record<string, string | number | boolean>,
  sub: { font: 'heavy', color: '#ffffff', stroke: '#16243b' },
  kws: KW,
  plain,
  subs: SUBS,
  mgs: MG,
  anims: AN,
  fullBg,
  hostTone,
  brollCaption,
  whipTint: '#2ed6a0',
  thumbPlan: '0.2 K label 注意力'
}
