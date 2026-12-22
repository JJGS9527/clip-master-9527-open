/**
 * 人像排版 风格24「爆款开场」：粗斜体白字压黑描边、柠檬黄色块、贴纸感（粗黑边 + 偏移实色投影）、爆炸框、斜切条。
 * 关键词砸在头顶被头挡住一点，或贴纸一样贴在头侧；MG 是贴纸卡和粗线条图表；甩镜进出 B-roll。
 */
import { alpha, clamp, countText, cx, cy, Ez, items, kv, lerp, line, measure, numOf, txt, type Box, type Ctx } from './fxE10HalfKit'
import { A, chunks, clean, fit, jitter, reveal, runLine, splitKey, typed } from './fxE2tKit'
import type { AnimFn, E2tStyleMod, Env, G, KwFn, MgFn, SubFn } from './fxE2tTypes'
import { boolParam, numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'
import { effectFont, effectFontOptions } from './effectFonts'

const fonts = effectFontOptions()
const col = (key: string, label: string, def: string): MotionParamDef => ({ key, label, type: 'color', group: 'look', default: def })
const P: MotionParamDef[] = [
  col('yellow', '柠檬黄（主色块）', '#ffe14a'), col('ink', '描边 / 投影黑', '#111111'), col('white', '字白', '#ffffff'), col('hot', '点缀红', '#ff3b30'), col('blue', '点缀蓝', '#2f6bff'),
  { key: 'headFont', label: '大字字体', type: 'select', group: 'look', default: 'heavy', options: fonts.map(([value, label]) => ({ value, label })) },
  { key: 'numFont', label: '数字字体', type: 'select', group: 'look', default: 'anton', options: fonts.map(([value, label]) => ({ value, label })) },
  { key: 'italic', label: '大字斜体', type: 'toggle', group: 'look', default: true },
  { key: 'strokeW', label: '黑描边粗细', type: 'range', group: 'look', default: 1, min: 0, max: 2.5, step: 0.05 },
  { key: 'drop', label: '贴纸偏移投影距离', type: 'range', group: 'look', default: 1, min: 0, max: 3, step: 0.05 },
  { key: 'punch', label: '主画面对比加强', type: 'range', group: 'look', default: 0.5, min: 0, max: 1.5, step: 0.05 },
  { key: 'vignette', label: '主画面暗角', type: 'range', group: 'look', default: 0.35, min: 0, max: 1, step: 0.05 }
]
type Pal = { yellow: string; ink: string; white: string; hot: string; blue: string; head: string; num: string; italic: boolean; sw: number; drop: number; punch: number; vig: number }
function palette(v: MotionValues): Pal {
  const s = (k: string, d: string): string => strParam(v, k, d) || d
  return {
    yellow: s('yellow', '#ffe14a'), ink: s('ink', '#111111'), white: s('white', '#ffffff'), hot: s('hot', '#ff3b30'), blue: s('blue', '#2f6bff'),
    head: s('headFont', 'heavy'), num: s('numFont', 'anton'), italic: boolParam(v, 'italic', true), sw: numParam(v, 'strokeW', 1), drop: numParam(v, 'drop', 1),
    punch: numParam(v, 'punch', 0.5), vig: numParam(v, 'vignette', 0.35)
  }
}
const pal = (e: Env): Pal => e.p as unknown as Pal
const grow = (g: G, d: number, dur: number): number => Ez.out3(clamp((g.lt - d) / dur))

/** 白字黑描边（粗斜体） */
function W(g: Env, s: string, x: number, y: number, size: number, color?: string, o: { align?: CanvasTextAlign; maxW?: number; alpha?: number; font?: string; nostroke?: boolean } = {}): number {
  const p = pal(g)
  return txt(g.c, s, x, y, o.font ?? p.head, size, color ?? p.white, {
    align: o.align, maxW: o.maxW, alpha: o.alpha, italic: p.italic,
    ...(o.nostroke || p.sw <= 0 ? {} : { stroke: p.ink, strokeW: size * 0.16 * p.sw })
  })
}
/** 贴纸块：粗黑边 + 偏移实色投影 */
function sticker(g: Env, b: Box, fill: string, r = 0.18, rot = 0): void {
  const p = pal(g)
  const c = g.c
  const d = g.S * 0.009 * p.drop
  c.save()
  if (rot) A.rotate(c, b, rot)
  const rad = Math.min(b.w, b.h) * r
  const path = (dx: number, dy: number): void => {
    c.beginPath()
    c.roundRect(b.x + dx, b.y + dy, b.w, b.h, rad)
  }
  if (d > 0) {
    path(d, d)
    c.fillStyle = p.ink
    c.fill()
  }
  path(0, 0)
  c.fillStyle = fill
  c.fill()
  c.lineWidth = Math.max(2, g.S * 0.005 * Math.max(0.4, p.sw))
  c.strokeStyle = p.ink
  c.stroke()
  c.restore()
}
function burst(c: Ctx, x: number, y: number, r1: number, r2: number, n: number, fill: string, stroke: string, lw: number, rot = 0): void {
  c.beginPath()
  for (let i = 0; i < n * 2; i += 1) {
    const a = rot + (i / (n * 2)) * Math.PI * 2
    const r = i % 2 ? r2 : r1
    c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
  }
  c.closePath()
  c.fillStyle = fill
  c.fill()
  c.lineWidth = lw
  c.strokeStyle = stroke
  c.stroke()
}
const joinW = (ws: string[]): string => ws.join('')
const fs = (g: Env, b: Box, s: string, font: string, max: number, frac = 0.92): number => fit(g.c, s, font, Math.min(max, b.h), b.w * frac)

// ── 关键词（20）：人后头顶 10、头侧 10 ───────────────────────────────

const KW: Record<string, KwFn> = {
  stack: (g, b, ws) => {
    const [a = '', c2 = ''] = ws.length > 1 ? ws : [ws[0] ?? '', '']
    const s1 = fs(g, { ...b, h: b.h * 0.4 }, a, pal(g).head, g.S * 0.11)
    const s2 = c2 ? fs(g, { ...b, h: b.h * 0.6 }, c2, pal(g).head, g.S * 0.2) : 0
    W(g, a, cx(b), b.y + b.h - s2 * 1.05 - s1 * 0.55, s1, pal(g).white, { alpha: grow(g, 0, 0.2) })
    if (c2) W(g, c2, cx(b), b.y + b.h - s2 * 0.5, s2 * lerp(1.3, 1, Ez.back(grow(g, 0.12, 0.3))), pal(g).yellow)
  },
  slab: (g, b, ws) => {
    const p = pal(g)
    const s = joinW(ws)
    const size = fs(g, b, s, p.head, g.S * 0.16, 0.8)
    const w = measure(g.c, s, p.head, size) + size * 0.9
    const k = grow(g, 0, 0.3)
    const bb = { x: cx(b) - (w * k) / 2, y: b.y + b.h - size * 1.45, w: w * k, h: size * 1.35 }
    sticker(g, bb, p.yellow, 0.12, -0.03)
    if (k > 0.6) txt(g.c, s, cx(b), cy(bb), p.head, size, p.ink, { italic: p.italic, alpha: clamp((k - 0.6) / 0.4) })
  },
  arc: (g, b, ws) => {
    const p = pal(g)
    const s = joinW(ws)
    const n = Array.from(s).length
    const R = Math.max(b.w * 0.4, g.head.w * 1.1)
    const x0 = g.head.x + g.head.w / 2
    const y0 = b.y + b.h + R * 0.55
    const size = Math.min(g.S * 0.1, (R * 1.7) / Math.max(1, n))
    const span = Math.min(Math.PI * 0.85, (n * size * 1.05) / R)
    Array.from(s).forEach((ch, i) => {
      const kk = grow(g, i * 0.04, 0.2)
      const a = -Math.PI / 2 - span / 2 + (span * (i + 0.5)) / n
      g.c.save()
      g.c.translate(x0 + Math.cos(a) * R, y0 + Math.sin(a) * R)
      g.c.rotate(a + Math.PI / 2)
      g.c.scale(kk, kk)
      W(g, ch, 0, 0, size, i % 3 === 1 ? p.yellow : p.white)
      g.c.restore()
    })
  },
  giant: (g, b, ws) => {
    const p = pal(g)
    const s = joinW(ws)
    const size = fs(g, b, s, p.head, g.S * 0.34, 0.98)
    W(g, s, cx(b), b.y + b.h - size * 0.42, size * lerp(1.25, 1, Ez.out3(grow(g, 0, 0.3))), p.white, { alpha: grow(g, 0, 0.15) })
  },
  outline: (g, b, ws) => {
    const p = pal(g)
    const s = joinW(ws)
    const size = fs(g, b, s, p.head, g.S * 0.3, 0.96)
    const c = g.c
    c.save()
    c.font = (p.italic ? 'italic ' : '') + effectFont(p.head, size)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.lineWidth = size * 0.05
    c.strokeStyle = p.yellow
    c.setLineDash([size * 2, size * 2])
    c.lineDashOffset = size * 2 * (1 - grow(g, 0, 0.6))
    c.strokeText(s, cx(b), b.y + b.h - size * 0.45)
    c.restore()
  },
  duo: (g, b, ws) => {
    const p = pal(g)
    const [a = '', c2 = ''] = ws.length > 1 ? ws : [ws[0] ?? '', '']
    const s1 = fs(g, { ...b, h: b.h * 0.5 }, a, p.head, g.S * 0.13, 0.7)
    W(g, a, b.x + b.w * 0.34 - (1 - grow(g, 0, 0.25)) * b.w * 0.3, b.y + b.h * 0.36, s1, p.white)
    if (c2) W(g, c2, b.x + b.w * 0.62 + (1 - grow(g, 0.12, 0.25)) * b.w * 0.3, b.y + b.h - s1 * 0.6, fs(g, { ...b, h: b.h * 0.5 }, c2, p.head, g.S * 0.15, 0.7), p.yellow)
  },
  count: (g, b, ws) => {
    const p = pal(g)
    const [v0 = '', lab = ''] = ws
    const size = fs(g, { ...b, h: b.h * 0.85 }, v0, p.num, g.S * 0.32, 0.7)
    const y = b.y + b.h - size * 0.5
    W(g, countText(v0, grow(g, 0, 0.8)), cx(b), y, size, p.yellow, { font: p.num })
    if (lab) W(g, lab, cx(b) + measure(g.c, v0, p.num, size) * 0.5 + g.S * 0.02, y - size * 0.32, size * 0.24, p.white, { align: 'left' })
  },
  tilt: (g, b, ws) => {
    const p = pal(g)
    const s = joinW(ws)
    const size = fs(g, b, s, p.head, g.S * 0.11, 0.72)
    const bb = { x: b.x + b.w * 0.08, y: b.y + b.h - size * 1.5, w: b.w * 0.84 * grow(g, 0, 0.28), h: size * 1.3 }
    g.c.save()
    A.rotate(g.c, bb, -0.07)
    g.c.beginPath()
    g.c.moveTo(bb.x + size * 0.4, bb.y)
    g.c.lineTo(bb.x + bb.w, bb.y)
    g.c.lineTo(bb.x + bb.w - size * 0.4, bb.y + bb.h)
    g.c.lineTo(bb.x, bb.y + bb.h)
    g.c.closePath()
    g.c.fillStyle = p.hot
    g.c.fill()
    g.c.lineWidth = g.S * 0.005
    g.c.strokeStyle = p.ink
    g.c.stroke()
    W(g, s, cx(bb), cy(bb), size, p.white, { alpha: grow(g, 0.15, 0.2) })
    g.c.restore()
  },
  shadow: (g, b, ws) => {
    const p = pal(g)
    const s = joinW(ws)
    const size = fs(g, b, s, p.head, g.S * 0.2, 0.9)
    const y = b.y + b.h - size * 0.48
    const depth = Math.round(8 * grow(g, 0, 0.4))
    for (let i = depth; i > 0; i -= 1) txt(g.c, s, cx(b) + i * g.k * 1.6, y + i * g.k * 1.6, p.head, size, p.ink, { italic: p.italic })
    txt(g.c, s, cx(b), y, p.head, size, p.yellow, { italic: p.italic })
  },
  burst: (g, b, ws) => {
    const p = pal(g)
    const s = joinW(ws)
    const k = Ez.back(grow(g, 0, 0.35))
    const r = Math.min(b.w * 0.36, b.h * 0.62)
    const x = cx(b)
    const y = b.y + b.h - r * 0.8
    burst(g.c, x, y, r * k, r * 0.72 * k, 12, p.yellow, p.ink, g.S * 0.005, g.t * 0.3)
    txt(g.c, s, x, y, p.head, fit(g.c, s, p.head, r * 0.55, r * 1.2) * k, p.ink, { italic: p.italic })
  },
  tag: (g, b, ws, side) => {
    const p = pal(g)
    const s = joinW(ws)
    const size = fit(g.c, s, p.head, g.S * 0.075, b.w * 0.8)
    const w = measure(g.c, s, p.head, size) + size * 1.2
    const x = side === 'L' ? b.x + b.w - w : b.x
    const bb = { x, y: g.head.y + g.head.h * 0.35, w, h: size * 1.6 }
    g.c.save()
    A.scale(g.c, bb, grow(g, 0, 0.28), 0.3, Ez.back)
    sticker(g, bb, p.yellow, 0.25, side === 'L' ? -0.06 : 0.06)
    txt(g.c, s, cx(bb), cy(bb), p.head, size, p.ink, { italic: p.italic })
    g.c.restore()
  },
  list: (g, b, ws, side) => {
    const p = pal(g)
    const n = Math.max(1, ws.length)
    const rh = Math.min(b.h / n, g.S * 0.11)
    const top = cy(b) - (rh * n) / 2
    ws.forEach((w, i) => {
      const k = grow(g, i * 0.15, 0.25)
      const size = fit(g.c, w, p.head, rh * 0.62, b.w * 0.9)
      const x = side === 'L' ? b.x + b.w : b.x
      g.c.save()
      g.c.translate((side === 'L' ? 1 : -1) * (1 - k) * g.S * 0.08, 0)
      W(g, w, x, top + rh * (i + 0.5), size, i === 0 ? p.yellow : p.white, { align: side === 'L' ? 'right' : 'left', alpha: k })
      g.c.restore()
    })
  },
  arrow: (g, b, ws, side) => {
    const p = pal(g)
    const s = joinW(ws)
    const size = fit(g.c, s, p.head, g.S * 0.08, b.w * 0.85)
    const tx = side === 'L' ? b.x + b.w * 0.5 : b.x + b.w * 0.5
    const ty = g.head.y + g.head.h * 0.15
    W(g, s, tx, ty, size, p.yellow, { alpha: grow(g, 0, 0.2) })
    const k = grow(g, 0.15, 0.4)
    const x0 = tx + (side === 'L' ? 1 : -1) * measure(g.c, s, p.head, size) * 0.25
    const y0 = ty + size * 0.7
    const x1 = side === 'L' ? g.head.x - g.S * 0.01 : g.head.x + g.head.w + g.S * 0.01
    const y1 = g.head.y + g.head.h * 0.55
    const mx = lerp(x0, x1, 0.4)
    const my = y0 + (y1 - y0) * 0.9
    g.c.save()
    g.c.lineCap = 'round'
    g.c.lineWidth = g.S * 0.012
    g.c.strokeStyle = p.ink
    g.c.beginPath()
    g.c.moveTo(x0, y0)
    g.c.quadraticCurveTo(mx, my, lerp(x0, x1, k), lerp(y0, y1, k))
    g.c.stroke()
    g.c.lineWidth = g.S * 0.007
    g.c.strokeStyle = p.white
    g.c.stroke()
    if (k > 0.95) {
      const a = Math.atan2(y1 - my, x1 - mx)
      const h = g.S * 0.03
      g.c.fillStyle = p.white
      g.c.beginPath()
      g.c.moveTo(x1, y1)
      g.c.lineTo(x1 - Math.cos(a - 0.5) * h, y1 - Math.sin(a - 0.5) * h)
      g.c.lineTo(x1 - Math.cos(a + 0.5) * h, y1 - Math.sin(a + 0.5) * h)
      g.c.closePath()
      g.c.fill()
    }
    g.c.restore()
  },
  bubble: (g, b, ws, side) => {
    const p = pal(g)
    const s = joinW(ws)
    const size = fit(g.c, s, p.head, g.S * 0.065, b.w * 0.75)
    const w = Math.min(b.w, measure(g.c, s, p.head, size) + size * 1.6)
    const h = size * 2
    const bb = { x: side === 'L' ? b.x + b.w - w : b.x, y: g.head.y - h * 0.2, w, h }
    const k = Ez.back(grow(g, 0, 0.3))
    g.c.save()
    A.scale(g.c, bb, k, 0, (x) => x, side === 'L' ? 1 : 0, 1)
    sticker(g, bb, p.white, 0.45)
    const tipX = side === 'L' ? bb.x + bb.w * 0.85 : bb.x + bb.w * 0.15
    g.c.beginPath()
    g.c.moveTo(tipX - size * 0.3, bb.y + bb.h - 2)
    g.c.lineTo(tipX + (side === 'L' ? size : -size), bb.y + bb.h + size * 0.7)
    g.c.lineTo(tipX + size * 0.3, bb.y + bb.h - 2)
    g.c.fillStyle = p.white
    g.c.fill()
    g.c.strokeStyle = p.ink
    g.c.lineWidth = g.S * 0.005
    g.c.stroke()
    txt(g.c, reveal(s, grow(g, 0.15, 0.4)), cx(bb), cy(bb), p.head, size, p.ink, { italic: p.italic })
    g.c.restore()
  },
  ladder: (g, b, ws, side) => {
    const p = pal(g)
    const xs = ws.slice(0, 4)
    const rh = Math.min(b.h / Math.max(1, xs.length), g.S * 0.12)
    xs.forEach((w, i) => {
      const k = grow(g, i * 0.18, 0.25)
      const size = fit(g.c, w, p.head, rh * (0.5 + i * 0.08), b.w * 0.7)
      const step = (b.w * 0.18 * i) / Math.max(1, xs.length - 1)
      const x = side === 'L' ? b.x + b.w - step : b.x + step
      W(g, w, x, b.y + rh * (i + 0.6), size * k, i === xs.length - 1 ? p.yellow : p.white, { align: side === 'L' ? 'right' : 'left' })
    })
  },
  versus: (g, b, ws) => {
    const p = pal(g)
    const [a = '', c2 = ''] = ws
    const size = fit(g.c, a.length > c2.length ? a : c2, p.head, g.S * 0.08, b.w * 0.8)
    const y = cy(b)
    W(g, a, cx(b), y - size * 0.95, size, p.white, { alpha: grow(g, 0, 0.2) })
    const r = size * 0.55
    burst(g.c, cx(b), y, r * grow(g, 0.12, 0.2), r * 0.7 * grow(g, 0.12, 0.2), 8, p.hot, p.ink, g.S * 0.004)
    txt(g.c, 'VS', cx(b), y, p.num, r * 0.8, p.white, { alpha: grow(g, 0.15, 0.2) })
    W(g, c2, cx(b), y + size * 0.95, size, p.yellow, { alpha: grow(g, 0.25, 0.2) })
  },
  tick: (g, b, ws, side) => {
    const p = pal(g)
    const rh = Math.min(b.h / Math.max(1, ws.length), g.S * 0.1)
    const top = cy(b) - (rh * ws.length) / 2
    ws.forEach((w, i) => {
      const k = grow(g, 0.1 + i * 0.25, 0.2)
      const y = top + rh * (i + 0.5)
      const bs = rh * 0.6
      const bx = side === 'L' ? b.x + b.w - bs : b.x
      sticker(g, { x: bx, y: y - bs / 2, w: bs, h: bs }, k > 0.5 ? p.yellow : p.white, 0.2)
      if (k > 0.5) {
        g.c.save()
        g.c.lineWidth = bs * 0.16
        g.c.lineCap = 'round'
        g.c.strokeStyle = p.ink
        g.c.beginPath()
        g.c.moveTo(bx + bs * 0.22, y)
        g.c.lineTo(bx + bs * 0.44, y + bs * 0.22)
        g.c.lineTo(bx + bs * 0.8, y - bs * 0.24)
        g.c.stroke()
        g.c.restore()
      }
      const size = fit(g.c, w, p.head, rh * 0.5, b.w - bs * 1.5)
      W(g, w, side === 'L' ? bx - bs * 0.35 : bx + bs * 1.35, y, size, p.white, { align: side === 'L' ? 'right' : 'left', alpha: grow(g, i * 0.25, 0.2) })
    })
  },
  pill: (g, b, ws, side) => {
    const p = pal(g)
    const rh = Math.min(b.h / Math.max(1, ws.length), g.S * 0.1)
    const top = cy(b) - (rh * ws.length) / 2
    ws.forEach((w, i) => {
      const k = Ez.back(grow(g, i * 0.12, 0.28))
      const size = fit(g.c, w, p.head, rh * 0.46, b.w * 0.8)
      const ww = measure(g.c, w, p.head, size) + size * 1.4
      const bb = { x: side === 'L' ? b.x + b.w - ww : b.x, y: top + rh * i + rh * 0.1, w: ww, h: rh * 0.8 }
      g.c.save()
      A.scale(g.c, bb, k, 0, (x) => x)
      sticker(g, bb, [p.yellow, p.white, p.hot, p.blue][i % 4] as string, 0.5, (i % 2 ? 1 : -1) * 0.04)
      txt(g.c, w, cx(bb), cy(bb), p.head, size, i % 4 >= 2 ? p.white : p.ink, { italic: p.italic })
      g.c.restore()
    })
  },
  stamp: (g, b, ws) => {
    const p = pal(g)
    const s = joinW(ws)
    const k = grow(g, 0, 0.18)
    const sc = lerp(1.6, 1, Ez.out3(k))
    const size = fit(g.c, s, p.head, g.S * 0.07, b.w * 0.7)
    const w = measure(g.c, s, p.head, size) + size * 1.2
    const bb = { x: cx(b) - w / 2, y: g.head.y + g.head.h * 0.3, w, h: size * 1.7 }
    g.c.save()
    A.scale(g.c, bb, k, 1.6, (x) => x)
    A.rotate(g.c, bb, -0.18)
    g.c.globalAlpha *= clamp(k * 2) * 0.95
    g.c.lineWidth = g.S * 0.007
    g.c.strokeStyle = p.hot
    g.c.strokeRect(bb.x, bb.y, bb.w, bb.h)
    txt(g.c, s, cx(bb), cy(bb), p.head, size * (sc > 1.01 ? 1 : 1), p.hot, { italic: p.italic })
    g.c.restore()
  },
  meter: (g, b, ws, side) => {
    const p = pal(g)
    const [lab = '', pct = '80'] = ws.length > 1 ? ws : [ws[0] ?? '', '80']
    const size = fit(g.c, lab, p.head, g.S * 0.06, b.w * 0.9)
    const y = cy(b)
    W(g, lab, side === 'L' ? b.x + b.w : b.x, y - size * 0.9, size, p.white, { align: side === 'L' ? 'right' : 'left' })
    const bw = b.w * 0.9
    const bb = { x: side === 'L' ? b.x + b.w - bw : b.x, y: y, w: bw, h: g.S * 0.04 }
    sticker(g, bb, p.white, 0.5)
    const fr = clamp(numOf(pct) / 100) * grow(g, 0.15, 0.8)
    g.c.save()
    g.c.beginPath()
    g.c.roundRect(bb.x + 3, bb.y + 3, Math.max(0, (bb.w - 6) * fr), bb.h - 6, bb.h / 2)
    g.c.fillStyle = p.yellow
    g.c.fill()
    g.c.restore()
    txt(g.c, `${Math.round(fr * 100)}%`, side === 'L' ? bb.x : bb.x + bb.w, bb.y + bb.h + size * 0.7, p.num, size * 0.9, p.yellow, { align: side === 'L' ? 'left' : 'right' })
  }
}

// ── 字幕排版（20） ───────────────────────────────────────────────────

const subFont = (g: G): string => strParam(g.v, 'subFont', 'heavy') || 'heavy'
const subSize = (g: G): number => g.S * 0.058 * numParam(g.v, 'subSize', 1)
const subCol = (g: G): string => strParam(g.v, 'subColor', '#ffffff') || '#ffffff'
const subInk = (g: G): string => strParam(g.v, 'subStroke', '#111111') || '#111111'
const sIn = (g: G, d = 0, dur = 0.18): number => Ez.out3(clamp((g.lt - d) / dur))
function S1(g: G, s: string, x: number, y: number, size: number, color?: string, o: { align?: CanvasTextAlign; alpha?: number; maxW?: number } = {}): number {
  return txt(g.c, s, x, y, subFont(g), size, color ?? subCol(g), { stroke: subInk(g), strokeW: size * 0.2, italic: pal(g).italic, ...o })
}
const SUBS: Record<string, SubFn> = {
  pop: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = subSize(g)
    const big = s * 1.5 * lerp(1.35, 1, Ez.back(sIn(g, 0.05, 0.25)))
    runLine(g.c, [
      { s: a, font: subFont(g), size: s, color: subCol(g), o: { stroke: subInk(g), strokeW: s * 0.2, italic: p.italic } },
      { s: k, font: subFont(g), size: big, color: p.yellow, o: { stroke: subInk(g), strokeW: big * 0.18, italic: p.italic } },
      { s: c2, font: subFont(g), size: s, color: subCol(g), o: { stroke: subInk(g), strokeW: s * 0.2, italic: p.italic } }
    ], cx(b), cy(b), b.w, s * 0.15)
  },
  under: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = subSize(g)
    if (!k) return void S1(g, a, cx(b), cy(b), s, undefined, { maxW: b.w })
    S1(g, k, cx(b), cy(b) - s * 0.4, fit(g.c, k, subFont(g), s * 2, b.w), p.yellow, { alpha: sIn(g) })
    S1(g, a + c2, cx(b), cy(b) + s * 0.95, s * 0.62, undefined, { maxW: b.w, alpha: sIn(g, 0.1) })
  },
  over: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = subSize(g)
    if (!k) return void S1(g, a, cx(b), cy(b), s, undefined, { maxW: b.w })
    S1(g, a + c2, cx(b), cy(b) - s * 0.95, s * 0.62, undefined, { maxW: b.w, alpha: sIn(g) })
    S1(g, k, cx(b), cy(b) + s * 0.35, fit(g.c, k, subFont(g), s * 2, b.w), p.yellow, { alpha: sIn(g, 0.1) })
  },
  sandwich: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = subSize(g)
    if (!k) return void S1(g, a, cx(b), cy(b), s, undefined, { maxW: b.w })
    if (a) S1(g, a, cx(b), cy(b) - s * 1.15, s * 0.6, undefined, { maxW: b.w, alpha: sIn(g) })
    S1(g, k, cx(b), cy(b), fit(g.c, k, subFont(g), s * 1.8, b.w), p.yellow, { alpha: sIn(g, 0.08) })
    if (c2) S1(g, c2, cx(b), cy(b) + s * 1.15, s * 0.6, undefined, { maxW: b.w, alpha: sIn(g, 0.16) })
  },
  block: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = subSize(g)
    const boxes = runLine(g.c, [
      { s: a, font: subFont(g), size: s, color: subCol(g), o: { stroke: subInk(g), strokeW: s * 0.2, italic: p.italic } },
      { s: k ? ` ${k} ` : '', font: subFont(g), size: s * 1.15, color: 'rgba(0,0,0,0)' },
      { s: c2, font: subFont(g), size: s, color: subCol(g), o: { stroke: subInk(g), strokeW: s * 0.2, italic: p.italic } }
    ], cx(b), cy(b), b.w, 0)
    const kb = k ? boxes[a ? 1 : 0] : undefined
    if (kb && k) {
      const kk = sIn(g, 0.05, 0.2)
      sticker(g, { x: kb.x, y: kb.y + kb.h * 0.05, w: kb.w * kk, h: kb.h * 0.9 }, p.yellow, 0.15, -0.02)
      if (kk > 0.5) txt(g.c, k, cx(kb), cy(kb), subFont(g), s * 1.15 * 0.98, p.ink, { italic: p.italic })
    }
  },
  line2: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = subSize(g)
    if (!k) return void S1(g, a, cx(b), cy(b), s, undefined, { maxW: b.w })
    S1(g, a, cx(b), cy(b) - s * 0.85, s * 0.8, undefined, { maxW: b.w })
    S1(g, k + c2, cx(b), cy(b) + s * 0.45, fit(g.c, k + c2, subFont(g), s * 1.7, b.w), p.yellow, { alpha: sIn(g, 0.1) })
  },
  karaoke: (g, t0, key, b) => {
    const p = pal(g)
    const cs = chunks(clean(t0))
    const s = subSize(g)
    const per = 0.28
    runLine(g.c, cs.map((x, i) => {
      const on = g.lt >= i * per
      const isK = Boolean(key) && x.includes(key)
      return { s: x, font: subFont(g), size: on && isK ? s * 1.25 : s, color: on ? (isK ? p.yellow : subCol(g)) : alpha(subCol(g), 0.45), o: { stroke: subInk(g), strokeW: s * 0.2, italic: p.italic } }
    }), cx(b), cy(b), b.w, s * 0.1)
  },
  slant: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = subSize(g)
    g.c.save()
    A.rotate(g.c, b, -0.05)
    runLine(g.c, [
      { s: a, font: subFont(g), size: s, color: subCol(g), o: { stroke: subInk(g), strokeW: s * 0.2, italic: true } },
      { s: k, font: subFont(g), size: s * 1.45, color: p.yellow, dy: -s * 0.08, o: { stroke: subInk(g), strokeW: s * 0.25, italic: true } },
      { s: c2, font: subFont(g), size: s, color: subCol(g), o: { stroke: subInk(g), strokeW: s * 0.2, italic: true } }
    ], cx(b), cy(b), b.w, s * 0.12)
    g.c.restore()
  },
  stroke: (g, t0, key, b) => {
    const s = subSize(g) * 1.05
    const text = clean(t0)
    txt(g.c, text, cx(b), cy(b), subFont(g), fit(g.c, text, subFont(g), s, b.w), subCol(g), { stroke: subInk(g), strokeW: s * 0.34, italic: pal(g).italic, alpha: sIn(g) })
    void key
  },
  bounce: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = subSize(g)
    const hop = Math.abs(Math.sin(clamp(g.lt / 0.45) * Math.PI)) * s * 0.35 * (1 - clamp(g.lt / 0.9))
    runLine(g.c, [
      { s: a, font: subFont(g), size: s, color: subCol(g), o: { stroke: subInk(g), strokeW: s * 0.2, italic: p.italic } },
      { s: k, font: subFont(g), size: s * 1.3, color: p.yellow, dy: -hop, o: { stroke: subInk(g), strokeW: s * 0.22, italic: p.italic } },
      { s: c2, font: subFont(g), size: s, color: subCol(g), o: { stroke: subInk(g), strokeW: s * 0.2, italic: p.italic } }
    ], cx(b), cy(b), b.w, s * 0.1)
  },
  boxed: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = subSize(g)
    const boxes = runLine(g.c, [
      { s: a, font: subFont(g), size: s, color: subCol(g), o: { stroke: subInk(g), strokeW: s * 0.2, italic: p.italic } },
      { s: k, font: subFont(g), size: s * 1.1, color: p.white, o: { italic: p.italic } },
      { s: c2, font: subFont(g), size: s, color: subCol(g), o: { stroke: subInk(g), strokeW: s * 0.2, italic: p.italic } }
    ], cx(b), cy(b), b.w * 0.92, s * 0.3)
    const kb = k ? boxes[a ? 1 : 0] : undefined
    if (kb) {
      g.c.save()
      g.c.globalCompositeOperation = 'destination-over'
      g.c.fillStyle = p.ink
      g.c.fillRect(kb.x - s * 0.18, kb.y, (kb.w + s * 0.36) * sIn(g, 0, 0.2), kb.h)
      g.c.restore()
    }
  },
  ghost: (g, t0, key, b) => {
    const p = pal(g)
    const text = clean(t0)
    const s = subSize(g)
    if (key) txt(g.c, key, cx(b), cy(b) - s * 0.1, subFont(g), fit(g.c, key, subFont(g), s * 3.2, b.w), alpha(p.yellow, 0.35 * sIn(g, 0, 0.3)), { italic: p.italic })
    S1(g, text, cx(b), cy(b), fit(g.c, text, subFont(g), s, b.w))
  },
  marker: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = subSize(g)
    const boxes = runLine(g.c, [
      { s: a, font: subFont(g), size: s, color: subCol(g), o: { stroke: subInk(g), strokeW: s * 0.2, italic: p.italic } },
      { s: k, font: subFont(g), size: s, color: subCol(g), o: { stroke: subInk(g), strokeW: s * 0.2, italic: p.italic } },
      { s: c2, font: subFont(g), size: s, color: subCol(g), o: { stroke: subInk(g), strokeW: s * 0.2, italic: p.italic } }
    ], cx(b), cy(b), b.w, 0)
    const kb = k ? boxes[a ? 1 : 0] : undefined
    if (kb) {
      g.c.save()
      g.c.globalCompositeOperation = 'destination-over'
      g.c.fillStyle = alpha(p.yellow, 0.95)
      g.c.beginPath()
      g.c.roundRect(kb.x - s * 0.1, kb.y + kb.h * 0.5, (kb.w + s * 0.2) * sIn(g, 0.1, 0.3), kb.h * 0.42, s * 0.1)
      g.c.fill()
      g.c.restore()
    }
  },
  split: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = subSize(g)
    if (!k) return void S1(g, a, cx(b), cy(b), s, undefined, { maxW: b.w })
    const ks = fit(g.c, k, subFont(g), s * 1.7, b.w * 0.45)
    const kw = measure(g.c, k, subFont(g), ks)
    S1(g, k, cx(b), cy(b), ks, p.yellow, { alpha: sIn(g) })
    const off = (1 - sIn(g, 0.05, 0.25)) * s
    S1(g, a, cx(b) - kw / 2 - s * 0.3 - off, cy(b) + s * 0.1, s * 0.62, undefined, { align: 'right', maxW: b.w * 0.27 })
    S1(g, c2, cx(b) + kw / 2 + s * 0.3 + off, cy(b) + s * 0.1, s * 0.62, undefined, { align: 'left', maxW: b.w * 0.27 })
  },
  quote: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = subSize(g)
    const boxes = runLine(g.c, [
      { s: a, font: subFont(g), size: s, color: subCol(g), o: { stroke: subInk(g), strokeW: s * 0.2, italic: p.italic } },
      { s: k ? `“${k}”` : '', font: subFont(g), size: s * 1.3, color: p.yellow, o: { stroke: subInk(g), strokeW: s * 0.22, italic: p.italic } },
      { s: c2, font: subFont(g), size: s, color: subCol(g), o: { stroke: subInk(g), strokeW: s * 0.2, italic: p.italic } }
    ], cx(b), cy(b), b.w, s * 0.1)
    void boxes
  },
  stack3: (g, t0, key, b) => {
    const p = pal(g)
    const cs = chunks(clean(t0))
    const n = Math.min(3, cs.length)
    const per = Math.ceil(cs.length / n)
    const lines = Array.from({ length: n }, (_, i) => cs.slice(i * per, (i + 1) * per).join(''))
    const s = subSize(g) * 0.85
    lines.forEach((ln, i) => {
      const isK = Boolean(key) && ln.includes(key)
      const x = cx(b) + (i - (n - 1) / 2) * s * 1.2
      S1(g, ln, x, cy(b) + (i - (n - 1) / 2) * s * 1.05, isK ? s * 1.2 : s, isK ? p.yellow : undefined, { alpha: sIn(g, i * 0.08), maxW: b.w * 0.8 })
    })
  },
  number: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = subSize(g)
    const isNum = /\d/.test(k)
    runLine(g.c, [
      { s: a, font: subFont(g), size: s, color: subCol(g), o: { stroke: subInk(g), strokeW: s * 0.2, italic: p.italic } },
      { s: isNum ? countText(k, clamp(g.lt / 0.6)) : k, font: isNum ? p.num : subFont(g), size: s * 1.6, color: p.yellow, o: { stroke: subInk(g), strokeW: s * 0.22 } },
      { s: c2, font: subFont(g), size: s, color: subCol(g), o: { stroke: subInk(g), strokeW: s * 0.2, italic: p.italic } }
    ], cx(b), cy(b), b.w, s * 0.15)
  },
  sticker: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = subSize(g)
    const rest = a + (k ? '' : '') + c2
    S1(g, k ? rest : a, cx(b), cy(b) + (k ? s * 0.5 : 0), s * (k ? 0.75 : 1), undefined, { maxW: b.w })
    if (k) {
      const ks = fit(g.c, k, subFont(g), s * 1.1, b.w * 0.6)
      const w = measure(g.c, k, subFont(g), ks) + ks * 0.9
      const bb = { x: cx(b) - w / 2, y: cy(b) - s * 1.25, w, h: ks * 1.4 }
      g.c.save()
      A.scale(g.c, bb, Ez.back(sIn(g, 0, 0.25)), 0.2, (x) => x)
      sticker(g, bb, p.yellow, 0.2, -0.06)
      txt(g.c, k, cx(bb), cy(bb), subFont(g), ks, p.ink, { italic: p.italic })
      g.c.restore()
    }
  },
  type: (g, t0, key, b) => {
    const p = pal(g)
    const text = clean(t0)
    const shown = typed(text, g.lt, 18)
    const [a, k, c2] = splitKey(shown, key && shown.includes(key) ? key : '')
    const s = subSize(g)
    runLine(g.c, [
      { s: a, font: subFont(g), size: s, color: subCol(g), o: { stroke: subInk(g), strokeW: s * 0.2, italic: p.italic } },
      { s: k, font: subFont(g), size: s * 1.2, color: p.yellow, o: { stroke: subInk(g), strokeW: s * 0.2, italic: p.italic } },
      { s: c2 + (Math.floor(g.t * 3) % 2 && shown.length < text.length ? '|' : ''), font: subFont(g), size: s, color: subCol(g), o: { stroke: subInk(g), strokeW: s * 0.2, italic: p.italic } }
    ], cx(b), cy(b), b.w, 0)
  },
  shake: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = subSize(g)
    const [jx, jy] = jitter(clamp(g.lt / 0.5), g.seed, s * 0.12)
    runLine(g.c, [
      { s: a, font: subFont(g), size: s, color: subCol(g), o: { stroke: subInk(g), strokeW: s * 0.2, italic: p.italic } },
      { s: k, font: subFont(g), size: s * 1.35, color: p.hot, dy: jy, o: { stroke: subInk(g), strokeW: s * 0.22, italic: p.italic } },
      { s: c2, font: subFont(g), size: s, color: subCol(g), o: { stroke: subInk(g), strokeW: s * 0.2, italic: p.italic } }
    ], cx(b) + jx, cy(b), b.w, s * 0.1)
  }
}

// ── MG（21）：贴纸卡 + 粗线图表；透明叠加时不画大底，全屏时画在黄黑条纹底上 ──

/** MG 的卡：叠加时用白贴纸卡，全屏时直接画（底已经是风格的全屏底） */
function card(g: G, b: Box, full: boolean): Box {
  if (full) return b
  sticker(g, b, pal(g).white, 0.08)
  return { x: b.x + b.w * 0.05, y: b.y + b.h * 0.08, w: b.w * 0.9, h: b.h * 0.84 }
}
const inkOn = (full: boolean, p: Pal): string => (full ? p.white : p.ink)
const head = (g: G, b: Box, s: string, full: boolean): number => {
  const p = pal(g)
  const size = fit(g.c, s, p.head, Math.min(g.S * 0.06, b.h * 0.16), b.w)
  if (full) W(g, s, b.x, b.y + size * 0.6, size, p.yellow, { align: 'left' })
  else txt(g.c, s, b.x, b.y + size * 0.6, p.head, size, p.ink, { align: 'left', italic: p.italic })
  return size * 1.4
}
const fitIn = (b: Box, ar: number): Box => {
  const w = Math.min(b.w, b.h * ar)
  const h = w / ar
  return { x: cx(b) - w / 2, y: cy(b) - h / 2, w, h }
}
const MG: Record<string, MgFn> = {
  timeline: (g, b0, d, full) => {
    const p = pal(g)
    const b = card(g, fitIn(b0, 2.6), full)
    const [lab = '开场', frac = '0.1'] = d
    const y = cy(b)
    const h = b.h * 0.26
    const bar = { x: b.x, y: y - h / 2, w: b.w, h }
    sticker(g, bar, full ? '#2a2a2a' : '#e6e6e6', 0.3)
    const fr = clamp(numOf(frac) || 0.1)
    const hk = grow(g, 0.2, 0.4)
    sticker(g, { x: bar.x, y: bar.y - h * 0.2 * hk, w: bar.w * fr, h: h * (1 + 0.4 * hk) }, p.hot, 0.3)
    const ph = bar.x + bar.w * clamp((g.lt * 0.08) % 1)
    line(g.c, ph, bar.y - h * 0.5, ph, bar.y + h * 1.5, p.yellow, g.S * 0.005)
    const ls = fit(g.c, lab, p.head, b.h * 0.2, b.w * 0.4)
    W(g, lab, bar.x + (bar.w * fr) / 2 + ls * 0.3, bar.y - h * 0.9, ls, p.yellow, { align: 'left', alpha: hk })
  },
  dropoff: (g, b0, d, full) => {
    const p = pal(g)
    const b = card(g, fitIn(b0, 1.7), full)
    const [title = '观众留存', pct = '50'] = d
    const top = b.y + head(g, b, title, full)
    const pl = { x: b.x, y: top, w: b.w, h: b.y + b.h - top }
    const k = grow(g, 0.2, 1.1)
    const drop = clamp(numOf(pct) / 100)
    g.c.save()
    g.c.lineWidth = g.S * 0.012
    g.c.lineCap = 'round'
    g.c.strokeStyle = p.hot
    g.c.beginPath()
    const n = 40
    for (let i = 0; i <= n * k; i += 1) {
      const x = i / n
      const yv = x < 0.15 ? 1 - (1 - drop) * (x / 0.15) : drop - 0.12 * (x - 0.15)
      const px = pl.x + pl.w * x
      const py = pl.y + pl.h * (1 - yv) * 0.9
      if (i === 0) g.c.moveTo(px, py)
      else g.c.lineTo(px, py)
    }
    g.c.stroke()
    g.c.restore()
    line(g.c, pl.x, pl.y + pl.h, pl.x + pl.w, pl.y + pl.h, inkOn(full, p), g.S * 0.005)
    if (k > 0.3) {
      const x = pl.x + pl.w * 0.15
      const y = pl.y + pl.h * (1 - drop) * 0.9
      burst(g.c, x + pl.w * 0.12, y - pl.h * 0.12, g.S * 0.06, g.S * 0.045, 10, p.yellow, p.ink, g.S * 0.004)
      txt(g.c, `-${100 - Math.round(drop * 100)}%`, x + pl.w * 0.12, y - pl.h * 0.12, p.num, g.S * 0.04, p.ink)
    }
  },
  formula: (g, b0, d, full) => {
    const p = pal(g)
    const xs = items(d, 0).slice(0, 4)
    const n = Math.max(1, xs.length)
    const b = fitIn(b0, n * 1.1)
    const cw = b.w / n
    xs.forEach((s, i) => {
      const k = Ez.back(grow(g, i * 0.25, 0.3))
      const bb = { x: b.x + cw * i + cw * 0.06, y: cy(b) - cw * 0.45, w: cw * 0.88, h: cw * 0.9 }
      g.c.save()
      A.scale(g.c, bb, k, 0, (x) => x)
      sticker(g, bb, i === Math.min(n - 1, Math.floor(g.lt / 0.9) % (n + 1)) ? p.yellow : p.white, 0.14, (i % 2 ? 1 : -1) * 0.03)
      txt(g.c, String(i + 1), bb.x + bb.w * 0.16, bb.y + bb.h * 0.18, p.num, bb.h * 0.22, p.hot)
      txt(g.c, s, cx(bb), cy(bb) + bb.h * 0.1, p.head, fit(g.c, s, p.head, bb.h * 0.2, bb.w * 0.86), p.ink, { italic: p.italic })
      g.c.restore()
    })
    void full
  },
  promise: (g, b0, d, full) => {
    const p = pal(g)
    const [t1 = '标题', t2 = '封面', res = '剧情承诺'] = d
    const b = fitIn(b0, 2.6)
    const cw = b.w / 5
    const parts: Array<[string, string]> = [[t1, p.white], ['+', ''], [t2, p.white], ['=', ''], [res, p.yellow]]
    parts.forEach(([s, fill], i) => {
      const k = Ez.back(grow(g, i * 0.18, 0.28))
      const x = b.x + cw * (i + 0.5)
      if (!fill) return void W(g, s, x, cy(b), cw * 0.6 * k, inkOn(full, p) === p.ink ? p.white : p.white)
      const bb = { x: x - cw * 0.47, y: cy(b) - cw * 0.32, w: cw * 0.94, h: cw * 0.64 }
      g.c.save()
      A.scale(g.c, bb, k, 0, (q) => q)
      sticker(g, bb, fill, 0.12)
      txt(g.c, s, cx(bb), cy(bb), p.head, fit(g.c, s, p.head, bb.h * 0.32, bb.w * 0.86), p.ink, { italic: p.italic })
      g.c.restore()
    })
  },
  fivesec: (g, b0, d) => {
    const p = pal(g)
    const [sec = '5', lab = '前 5 秒'] = d
    const r = Math.min(b0.w, b0.h) * 0.36
    const x = cx(b0)
    const y = cy(b0)
    const total = Math.max(1, numOf(sec))
    const left = Math.max(0, total - Math.floor(g.lt))
    burst(g.c, x, y, r * Ez.back(grow(g, 0, 0.3)), r * 0.82, 14, p.yellow, p.ink, g.S * 0.005, -g.t * 0.2)
    txt(g.c, String(left), x, y - r * 0.08, p.num, r * 0.9, p.ink)
    W(g, lab, x, y + r * 1.25, fit(g.c, lab, p.head, r * 0.35, b0.w), p.white)
  },
  gap: (g, b0, d, full) => {
    const p = pal(g)
    const [kn = '知道的', want = '想知道的'] = d
    const b = fitIn(b0, 2.4)
    const w = b.w * 0.36
    const L = { x: b.x, y: cy(b) - w * 0.35, w, h: w * 0.7 }
    const R = { x: b.x + b.w - w, y: L.y, w, h: L.h }
    sticker(g, L, p.white, 0.12, -0.03)
    txt(g.c, kn, cx(L), cy(L), p.head, fit(g.c, kn, p.head, L.h * 0.28, L.w * 0.86), p.ink, { italic: p.italic })
    const k = grow(g, 0.3, 0.3)
    sticker(g, { ...R, x: R.x + (1 - k) * w * 0.5 }, p.yellow, 0.12, 0.03)
    txt(g.c, want, cx(R) + (1 - k) * w * 0.5, cy(R), p.head, fit(g.c, want, p.head, R.h * 0.28, R.w * 0.86), p.ink, { italic: p.italic })
    const gx0 = L.x + L.w + g.S * 0.02
    const gx1 = R.x - g.S * 0.02
    const pulse = 1 + 0.15 * Math.sin(g.t * 6)
    W(g, '?', (gx0 + gx1) / 2, cy(b), Math.min(gx1 - gx0, b.h) * 0.6 * pulse, p.hot)
    g.c.save()
    g.c.setLineDash([g.S * 0.015, g.S * 0.012])
    line(g.c, gx0, cy(b) + b.h * 0.3, gx1, cy(b) + b.h * 0.3, full ? p.white : p.ink, g.S * 0.005)
    g.c.restore()
  },
  stopwatch: (g, b0, d) => {
    const p = pal(g)
    const [sec = '8', lab = '价值到达时间'] = d
    const r = Math.min(b0.w, b0.h) * 0.34
    const x = cx(b0)
    const y = cy(b0) - r * 0.1
    g.c.save()
    sticker(g, { x: x - r * 0.18, y: y - r * 1.25, w: r * 0.36, h: r * 0.25 }, p.ink, 0.2)
    g.c.beginPath()
    g.c.arc(x + g.S * 0.008 * pal(g).drop, y + g.S * 0.008 * pal(g).drop, r, 0, Math.PI * 2)
    g.c.fillStyle = p.ink
    g.c.fill()
    g.c.beginPath()
    g.c.arc(x, y, r, 0, Math.PI * 2)
    g.c.fillStyle = p.white
    g.c.fill()
    g.c.lineWidth = g.S * 0.008
    g.c.strokeStyle = p.ink
    g.c.stroke()
    const fr = clamp(g.lt / Math.max(1, numOf(sec)))
    g.c.beginPath()
    g.c.moveTo(x, y)
    g.c.arc(x, y, r * 0.86, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * fr)
    g.c.closePath()
    g.c.fillStyle = alpha(p.hot, 0.85)
    g.c.fill()
    g.c.restore()
    txt(g.c, `${(fr * numOf(sec)).toFixed(1)}s`, x, y, p.num, r * 0.5, p.ink)
    W(g, lab, x, y + r * 1.35, fit(g.c, lab, p.head, r * 0.3, b0.w), p.white)
  },
  usp: (g, b0, d, full) => {
    const p = pal(g)
    const xs = items(d, 0).slice(0, 4)
    const n = Math.max(1, xs.length)
    const b = fitIn(b0, 1.8)
    const cw = b.w / n
    xs.forEach((s, i) => {
      const k = grow(g, i * 0.2, 0.5)
      const h = b.h * (0.55 + 0.1 * (i % 2)) * k
      const bb = { x: b.x + cw * i + cw * 0.12, y: b.y + b.h - h, w: cw * 0.76, h }
      sticker(g, bb, [p.yellow, p.white, p.hot, p.blue][i % 4] as string, 0.08)
      const size = fit(g.c, s, p.head, cw * 0.2, cw * 0.72)
      txt(g.c, s, cx(bb), bb.y - size * 0.8, p.head, size, full ? p.white : p.white, { stroke: p.ink, strokeW: size * 0.18, italic: p.italic, alpha: k })
    })
  },
  jenga: (g, b0, d) => {
    const p = pal(g)
    const [title = '积木塔', lab = '怎么倒才好看'] = d
    const b = fitIn(b0, 0.9)
    const bw = b.w * 0.5
    const bh = b.h * 0.07
    const rows = 9
    const fall = clamp((g.lt - 1.5) / 1.2)
    for (let i = 0; i < rows; i += 1) {
      const y = b.y + b.h - bh * (i + 1)
      const k = grow(g, i * 0.06, 0.2)
      const tilt = i > 5 ? fall * (i - 5) * 0.08 : 0
      const bb = { x: cx(b) - bw / 2 + (i > 5 ? fall * (i - 5) * bw * 0.1 : 0), y: y - (1 - k) * b.h * 0.3, w: bw, h: bh * 0.92 }
      g.c.save()
      A.rotate(g.c, bb, tilt)
      sticker(g, bb, i % 2 ? p.yellow : p.white, 0.1)
      g.c.restore()
    }
    W(g, title, cx(b), b.y + bh, fit(g.c, title, p.head, g.S * 0.06, b.w), p.white)
    W(g, lab, cx(b), b.y + bh * 2.3, fit(g.c, lab, p.head, g.S * 0.035, b.w), p.yellow)
  },
  script: (g, b0, d, full) => {
    const p = pal(g)
    const rows = items(d, 0).map(kv)
    const b = card(g, b0, full)
    const hh = b.h * 0.14
    const cw = b.w / 2
    ;[['耳朵听到', 0], ['眼睛看到', 1]].forEach(([s, i]) => {
      sticker(g, { x: b.x + cw * (i as number) + 4, y: b.y, w: cw - 8, h: hh }, (i as number) ? p.yellow : p.white, 0.15)
      txt(g.c, s as string, b.x + cw * ((i as number) + 0.5), b.y + hh / 2, p.head, hh * 0.45, p.ink, { italic: p.italic })
    })
    const rh = Math.min((b.h - hh * 1.3) / Math.max(1, rows.length), g.S * 0.09)
    rows.forEach(([a, v0], i) => {
      const k = grow(g, 0.2 + i * 0.25, 0.25)
      const y = b.y + hh * 1.3 + rh * (i + 0.5)
      const size = Math.min(rh * 0.36, g.S * 0.032)
      W(g, a, b.x + cw * 0.5, y, size, full ? p.white : p.white, { alpha: k, maxW: cw * 0.9 })
      W(g, v0, b.x + cw * 1.5, y, size, p.yellow, { alpha: grow(g, 0.35 + i * 0.25, 0.25), maxW: cw * 0.9 })
    })
  },
  hover: (g, b0, d, full) => {
    const p = pal(g)
    const [title = '静音预览', lab = '没声音也要看得懂'] = d
    const b = fitIn(b0, 1.5)
    const th = { x: b.x, y: b.y, w: b.w, h: b.h * 0.72 }
    sticker(g, th, '#333', 0.05)
    const pict = g.image(g.slot)
    if (pict) {
      g.c.save()
      g.c.beginPath()
      g.c.roundRect(th.x + 4, th.y + 4, th.w - 8, th.h - 8, 8)
      g.c.clip()
      const s = Math.max(th.w / pict.iw, th.h / pict.ih)
      g.c.drawImage(pict.img, cx(th) - (pict.iw * s) / 2, cy(th) - (pict.ih * s) / 2, pict.iw * s, pict.ih * s)
      g.c.restore()
    }
    const pr = clamp(g.lt / 4)
    sticker(g, { x: th.x + th.w * 0.04, y: th.y + th.h - g.S * 0.03, w: th.w * 0.92 * pr, h: g.S * 0.012 }, p.hot, 0.5)
    // 鼠标
    const mx = lerp(b.x + b.w * 1.05, cx(th), grow(g, 0, 0.6))
    const my = lerp(b.y + b.h, cy(th), grow(g, 0, 0.6))
    g.c.save()
    g.c.translate(mx, my)
    g.c.beginPath()
    const ms = g.S * 0.04
    g.c.moveTo(0, 0)
    g.c.lineTo(0, ms)
    g.c.lineTo(ms * 0.3, ms * 0.75)
    g.c.lineTo(ms * 0.65, ms * 0.7)
    g.c.closePath()
    g.c.fillStyle = p.white
    g.c.fill()
    g.c.lineWidth = g.S * 0.004
    g.c.strokeStyle = p.ink
    g.c.stroke()
    g.c.restore()
    W(g, title, b.x, b.y + b.h * 0.84, fit(g.c, title, p.head, b.h * 0.1, b.w * 0.6), p.white, { align: 'left' })
    W(g, lab, b.x, b.y + b.h * 0.96, fit(g.c, lab, p.head, b.h * 0.06, b.w), p.yellow, { align: 'left' })
    void full
  },
  sidebar: (g, b0, d, full) => {
    const p = pal(g)
    const [title = '推荐栏', mine = '你的视频'] = d
    const b = card(g, b0, full)
    const n = 4
    const rh = b.h / (n + 0.6)
    W(g, title, b.x, b.y + rh * 0.3, rh * 0.3, p.yellow, { align: 'left' })
    for (let i = 0; i < n; i += 1) {
      const y = b.y + rh * (0.6 + i)
      const me = i === 1
      const k = grow(g, i * 0.12, 0.25)
      g.c.save()
      g.c.translate((1 - k) * b.w * 0.2, 0)
      sticker(g, { x: b.x, y: y + rh * 0.08, w: rh * 1.5, h: rh * 0.84 }, me ? p.yellow : '#9a9a9a', 0.08)
      sticker(g, { x: b.x + rh * 1.7, y: y + rh * 0.2, w: b.w - rh * 1.8, h: rh * 0.18 }, me ? p.white : '#cfcfcf', 0.5)
      sticker(g, { x: b.x + rh * 1.7, y: y + rh * 0.5, w: (b.w - rh * 1.8) * 0.6, h: rh * 0.14 }, '#cfcfcf', 0.5)
      if (me) W(g, mine, b.x + rh * 1.7, y + rh * 0.86, rh * 0.24, p.yellow, { align: 'left' })
      g.c.restore()
    }
  },
  chain: (g, b0, d) => {
    const p = pal(g)
    const xs = items(d, 0).slice(0, 4)
    const n = Math.max(1, xs.length)
    const b = fitIn(b0, n * 1.3)
    const cw = b.w / n
    xs.forEach((s, i) => {
      const k = Ez.back(grow(g, i * 0.35, 0.3))
      const x = b.x + cw * (i + 0.5)
      const r = cw * 0.34
      g.c.save()
      g.c.translate(x, cy(b))
      g.c.scale(k, k)
      burst(g.c, 0, 0, r, r * 0.8, 10, i === n - 1 ? p.hot : p.yellow, p.ink, g.S * 0.004, i)
      txt(g.c, s, 0, 0, p.head, fit(g.c, s, p.head, r * 0.42, r * 1.4), i === n - 1 ? p.white : p.ink, { italic: p.italic })
      g.c.restore()
      if (i < n - 1 && grow(g, i * 0.35 + 0.2, 0.2) > 0) {
        const ax = x + r * 1.05
        line(g.c, ax, cy(b), ax + (cw - r * 2.1) * grow(g, i * 0.35 + 0.2, 0.2), cy(b), p.white, g.S * 0.01)
      }
    })
  },
  meter45: (g, b0, d) => {
    const p = pal(g)
    const [sec = '45', lab = '最有效的开场'] = d
    const b = fitIn(b0, 3)
    const y = cy(b)
    const max = 60
    const fr = clamp(numOf(sec) / max)
    sticker(g, { x: b.x, y: y - b.h * 0.12, w: b.w, h: b.h * 0.24 }, p.white, 0.5)
    const k = grow(g, 0.1, 0.9)
    sticker(g, { x: b.x + 4, y: y - b.h * 0.12 + 4, w: (b.w - 8) * fr * k, h: b.h * 0.24 - 8 }, p.yellow, 0.5)
    for (let s = 0; s <= max; s += 15) {
      const x = b.x + (b.w * s) / max
      line(g.c, x, y + b.h * 0.16, x, y + b.h * 0.26, p.white, g.S * 0.004)
      txt(g.c, `${s}s`, x, y + b.h * 0.38, p.num, b.h * 0.13, p.white, { stroke: p.ink, strokeW: g.S * 0.004 })
    }
    W(g, `≤ ${sec} 秒`, b.x + b.w * fr, y - b.h * 0.32, b.h * 0.2, p.yellow, { alpha: k })
    W(g, lab, b.x, y - b.h * 0.32, b.h * 0.14, p.white, { align: 'left' })
  },
  counter: (g, b0, d) => {
    const p = pal(g)
    const [v0 = '50%', lab = ''] = d
    const size = fit(g.c, v0, p.num, Math.min(b0.h * 0.6, g.S * 0.3), b0.w * 0.9)
    W(g, countText(v0, grow(g, 0, 0.9)), cx(b0), cy(b0) - size * 0.1, size, p.yellow, { font: p.num })
    if (lab) W(g, lab, cx(b0), cy(b0) + size * 0.55, fit(g.c, lab, p.head, size * 0.22, b0.w), p.white, { alpha: grow(g, 0.4, 0.3) })
  },
  checklist: (g, b0, d, full) => {
    const p = pal(g)
    const xs = items(d, 0).slice(0, 5)
    const b = card(g, fitIn(b0, 1.5), full)
    const rh = Math.min(b.h / Math.max(1, xs.length), g.S * 0.1)
    xs.forEach((s, i) => {
      const k = grow(g, 0.15 + i * 0.3, 0.2)
      const y = b.y + rh * (i + 0.5)
      const bs = rh * 0.6
      sticker(g, { x: b.x, y: y - bs / 2, w: bs, h: bs }, k > 0.5 ? p.yellow : p.white, 0.2)
      if (k > 0.5) {
        g.c.save()
        g.c.lineWidth = bs * 0.16
        g.c.lineCap = 'round'
        g.c.strokeStyle = p.ink
        g.c.beginPath()
        g.c.moveTo(b.x + bs * 0.2, y)
        g.c.lineTo(b.x + bs * 0.42, y + bs * 0.22)
        g.c.lineTo(b.x + bs * 0.82, y - bs * 0.26)
        g.c.stroke()
        g.c.restore()
      }
      const size = fit(g.c, s, p.head, rh * 0.45, b.w - bs * 1.5)
      if (full) W(g, s, b.x + bs * 1.4, y, size, p.white, { align: 'left', alpha: grow(g, i * 0.3, 0.2) })
      else txt(g.c, s, b.x + bs * 1.4, y, p.head, size, p.ink, { align: 'left', italic: p.italic, alpha: grow(g, i * 0.3, 0.2) })
    })
  },
  vs: (g, b0, d) => {
    const p = pal(g)
    const [l, r] = [kv(d[0] ?? ''), kv(d[1] ?? '')]
    const b = fitIn(b0, 2.2)
    const w = b.w * 0.42
    ;[l, r].forEach(([t1, t2], i) => {
      const k = grow(g, i * 0.2, 0.3)
      const bb = { x: i ? b.x + b.w - w : b.x, y: b.y + b.h * 0.1, w, h: b.h * 0.8 }
      g.c.save()
      g.c.translate((i ? 1 : -1) * (1 - k) * w * 0.4, 0)
      sticker(g, bb, i ? p.yellow : p.white, 0.1, (i ? 1 : -1) * 0.025)
      txt(g.c, t1, cx(bb), bb.y + bb.h * 0.34, p.head, fit(g.c, t1, p.head, bb.h * 0.2, bb.w * 0.86), p.ink, { italic: p.italic })
      txt(g.c, t2, cx(bb), bb.y + bb.h * 0.66, p.head, fit(g.c, t2, p.head, bb.h * 0.12, bb.w * 0.86), alpha(p.ink, 0.75), { italic: p.italic })
      g.c.restore()
    })
    const r0 = b.h * 0.2 * Ez.back(grow(g, 0.35, 0.25))
    burst(g.c, cx(b), cy(b), r0, r0 * 0.72, 9, p.hot, p.ink, g.S * 0.004)
    txt(g.c, 'VS', cx(b), cy(b), p.num, r0 * 0.75, p.white)
  },
  quote: (g, b0, d, full) => {
    const p = pal(g)
    const [q = '', who = ''] = d
    const b = card(g, fitIn(b0, 2), full)
    W(g, '“', b.x + b.h * 0.1, b.y + b.h * 0.2, b.h * 0.5, p.yellow)
    const size = fit(g.c, q, p.head, Math.min(b.h * 0.2, g.S * 0.07), b.w * 0.86)
    if (full) W(g, reveal(q, grow(g, 0.1, 0.6)), cx(b), cy(b), size, p.white)
    else txt(g.c, reveal(q, grow(g, 0.1, 0.6)), cx(b), cy(b), p.head, size, p.ink, { italic: p.italic })
    if (who) txt(g.c, `— ${who}`, b.x + b.w, b.y + b.h * 0.88, p.head, size * 0.45, full ? p.yellow : p.hot, { align: 'right', italic: p.italic })
  },
  steps: (g, b0, d) => {
    const p = pal(g)
    const xs = items(d, 0).slice(0, 4)
    const n = Math.max(1, xs.length)
    const b = fitIn(b0, 1.6)
    const rh = b.h / n
    xs.forEach((s, i) => {
      const k = grow(g, i * 0.25, 0.25)
      const y = b.y + rh * i
      const r = rh * 0.38
      const x = b.x + r + i * b.w * 0.08
      g.c.save()
      g.c.translate((1 - k) * -b.w * 0.2, 0)
      g.c.globalAlpha *= k
      burst(g.c, x, y + rh / 2, r, r * 0.8, 8, p.yellow, p.ink, g.S * 0.004)
      txt(g.c, String(i + 1), x, y + rh / 2, p.num, r * 0.9, p.ink)
      W(g, s, x + r * 1.4, y + rh / 2, fit(g.c, s, p.head, rh * 0.42, b.w - r * 3 - i * b.w * 0.08), p.white, { align: 'left' })
      g.c.restore()
    })
  },
  arrowflow: (g, b0, d) => {
    const p = pal(g)
    const xs = items(d, 0).slice(0, 4)
    const n = Math.max(1, xs.length)
    const b = fitIn(b0, n * 1.25)
    const cw = b.w / n
    xs.forEach((s, i) => {
      const k = grow(g, i * 0.3, 0.25)
      const bb = { x: b.x + cw * i, y: cy(b) - cw * 0.22, w: cw * 0.95 * k, h: cw * 0.44 }
      g.c.save()
      g.c.beginPath()
      g.c.moveTo(bb.x, bb.y)
      g.c.lineTo(bb.x + bb.w - bb.h * 0.35, bb.y)
      g.c.lineTo(bb.x + bb.w, bb.y + bb.h / 2)
      g.c.lineTo(bb.x + bb.w - bb.h * 0.35, bb.y + bb.h)
      g.c.lineTo(bb.x, bb.y + bb.h)
      g.c.lineTo(bb.x + (i ? bb.h * 0.35 : 0), bb.y + bb.h / 2)
      g.c.closePath()
      g.c.fillStyle = i === n - 1 ? p.yellow : p.white
      g.c.fill()
      g.c.lineWidth = g.S * 0.005
      g.c.strokeStyle = p.ink
      g.c.stroke()
      if (k > 0.8) txt(g.c, s, bb.x + bb.w / 2 + bb.h * 0.08, cy(bb), p.head, fit(g.c, s, p.head, bb.h * 0.36, bb.w * 0.66), p.ink, { italic: p.italic })
      g.c.restore()
    })
  },
  reaction: (g, b0, d) => {
    const p = pal(g)
    const [big = '什么？', small = ''] = d
    const r = Math.min(b0.w * 0.4, b0.h * 0.48)
    const k = Ez.back(grow(g, 0, 0.3))
    const shakeA = Math.sin(g.t * 30) * (1 - clamp(g.lt / 0.6)) * g.S * 0.01
    burst(g.c, cx(b0) + shakeA, cy(b0), r * k, r * 0.7 * k, 16, p.hot, p.ink, g.S * 0.006, g.t * 0.5)
    W(g, big, cx(b0) + shakeA, cy(b0) - (small ? r * 0.08 : 0), fit(g.c, big, p.head, r * 0.45, r * 1.25) * k, p.white)
    if (small) W(g, small, cx(b0), cy(b0) + r * 0.32, fit(g.c, small, p.head, r * 0.18, r * 1.2), p.yellow, { alpha: grow(g, 0.2, 0.3) })
  }
}

// ── 入场动画（20）：冲、砸、弹，夸张但快 ─────────────────────────────

const AN: Record<string, AnimFn> = {
  pop: (c, b, p) => (A.scale(c, b, p, 0.2, Ez.back), A.fade(c, p * 3), 1),
  slam: (c, b, p) => (A.scale(c, b, p, 2.2, Ez.out4), A.fade(c, p * 4), 1),
  punch: (c, b, p) => (A.scale(c, b, clamp(p * 1.2), 1.35, (x) => 1 - Math.sin(x * Math.PI) * 0.3 - (1 - x) * 0.7), A.fade(c, p * 3), 1),
  spinin: (c, b, p) => (A.rotate(c, b, (1 - Ez.out3(p)) * -0.6), A.scale(c, b, p, 0.3, Ez.back), A.fade(c, p * 3), 1),
  swing: (c, b, p) => (A.rotate(c, b, Math.sin((1 - p) * Math.PI * 2) * (1 - p) * 0.3, 0.5, 0), A.fade(c, p * 3), 1),
  zoomout: (c, b, p) => (A.scale(c, b, p, 1.6, Ez.out3), A.fade(c, p * 2), 1),
  rise: (c, _b, p, S) => (A.move(c, p, 0, S * 0.08, Ez.back), A.fade(c, p * 3), 1),
  drop: (c, _b, p, S) => (A.move(c, p, 0, -S * 0.12, Ez.back), A.fade(c, p * 3), 1),
  slidel: (c, b, p, S) => (A.move(c, p, -(b.w * 0.4 + S * 0.05), 0, Ez.back), A.fade(c, p * 3), 1),
  slider: (c, b, p, S) => (A.move(c, p, b.w * 0.4 + S * 0.05, 0, Ez.back), A.fade(c, p * 3), 1),
  stretch: (c, b, p) => {
    const q = Ez.back(p)
    A.scaleXY(c, b, lerp(1.6, 1, q), lerp(0.3, 1, q))
    A.fade(c, p * 3)
    return 1
  },
  squash: (c, b, p) => {
    const q = clamp(p)
    A.scaleXY(c, b, 1 + Math.sin(q * Math.PI) * 0.25, 1 - Math.sin(q * Math.PI) * 0.25, 0.5, 1)
    A.fade(c, p * 4)
    return 1
  },
  flash: (c, b, p) => {
    A.fade(c, p * 2)
    if (p < 0.35) {
      c.save()
      c.globalAlpha = (0.35 - p) / 0.35
      c.fillStyle = '#fff'
      c.fillRect(b.x - 20, b.y - 20, b.w + 40, b.h + 40)
      c.restore()
    }
    return 1
  },
  jolt: (c, _b, p, S, seed) => {
    const [jx, jy] = jitter(p, seed, S * 0.03)
    c.translate(jx, jy)
    A.fade(c, p * 4)
    return 1
  },
  flipx: (c, b, p) => (A.scaleXY(c, b, Math.max(0.02, Ez.back(p)), 1), 1),
  flipy: (c, b, p) => (A.scaleXY(c, b, 1, Math.max(0.02, Ez.back(p))), 1),
  wipe: (c, b, p) => (A.clip(c, b, Ez.io3(p), 'l'), 1),
  unfold: (c, b, p) => (A.clip(c, b, Ez.out3(p), 'd'), A.scaleXY(c, b, 1, lerp(0.6, 1, Ez.out3(p)), 0.5, 0), 1),
  bounce: (c, _b, p, S) => {
    const q = clamp(p)
    c.translate(0, -Math.abs(Math.sin(q * Math.PI * 2.5)) * (1 - q) * S * 0.08)
    A.fade(c, p * 4)
    return 1
  },
  scaleup: (c, b, p) => (A.scale(c, b, p, 0.6, Ez.out4), A.fade(c, p * 2), Ez.out2(p))
}

// ── 全屏底、主画面调子 ───────────────────────────────────────────────

function fullBg(e: Env): void {
  const p = pal(e)
  const c = e.c
  c.fillStyle = '#151515'
  c.fillRect(0, 0, e.W, e.H)
  // 斜条纹 + 半调网点
  c.save()
  c.globalAlpha = 0.18
  c.strokeStyle = p.yellow
  c.lineWidth = e.S * 0.03
  for (let x = -e.H; x < e.W + e.H; x += e.S * 0.12) {
    c.beginPath()
    c.moveTo(x + (e.t * e.S * 0.04) % (e.S * 0.12), 0)
    c.lineTo(x - e.H + (e.t * e.S * 0.04) % (e.S * 0.12), e.H)
    c.stroke()
  }
  c.restore()
  const gr = c.createRadialGradient(e.W / 2, e.H / 2, 0, e.W / 2, e.H / 2, Math.max(e.W, e.H) * 0.6)
  gr.addColorStop(0, 'rgba(0,0,0,0)')
  gr.addColorStop(1, 'rgba(0,0,0,0.55)')
  c.fillStyle = gr
  c.fillRect(0, 0, e.W, e.H)
}
function hostTone(e: Env): void {
  const p = pal(e)
  const c = e.c
  if (p.punch > 0) {
    c.save()
    c.globalCompositeOperation = 'soft-light'
    c.globalAlpha = Math.min(1, p.punch * 0.5)
    c.fillStyle = '#808080'
    c.fillRect(0, 0, e.W, e.H)
    c.globalCompositeOperation = 'overlay'
    c.globalAlpha = Math.min(1, p.punch * 0.18)
    c.fillStyle = p.yellow
    c.fillRect(0, 0, e.W, e.H)
    c.restore()
  }
  if (p.vig > 0) {
    const gr = c.createRadialGradient(e.W / 2, e.H * 0.45, Math.min(e.W, e.H) * 0.3, e.W / 2, e.H * 0.45, Math.max(e.W, e.H) * 0.75)
    gr.addColorStop(0, 'rgba(0,0,0,0)')
    gr.addColorStop(1, `rgba(0,0,0,${p.vig.toFixed(3)})`)
    c.fillStyle = gr
    c.fillRect(0, 0, e.W, e.H)
  }
}
function brollCaption(g: G, s: string): void {
  if (!s) return
  const p = pal(g)
  const size = fit(g.c, s, p.head, g.S * 0.045, g.W * 0.5)
  const w = measure(g.c, s, p.head, size) + size * 1.2
  const bb = { x: g.W * 0.04, y: g.H * 0.06, w: w * grow(g, 0.1, 0.25), h: size * 1.6 }
  sticker(g, bb, p.yellow, 0.2, -0.03)
  if (bb.w > w * 0.7) txt(g.c, s, bb.x + size * 0.6, cy(bb), p.head, size, p.ink, { align: 'left', italic: p.italic })
}

/** 句子拆到头两边时用的素字：只有这一风格的大字（字体、颜色、描边 / 阴影），不画色块、框、圆点这些装饰 */
const plain: KwFn = (g, b, ws) => {
  const p = pal(g)
  const s = joinW(ws)
  const size = fs(g, b, s, p.head, g.S * 0.3, 0.96)
  W(g, s, cx(b), b.y + b.h - size * 0.45, size, p.white, { alpha: grow(g, 0, 0.15) })
}

export const POP: E2tStyleMod = {
  number: 24,
  params: P,
  palette: (v) => palette(v) as unknown as Record<string, string | number | boolean>,
  sub: { font: 'heavy', color: '#ffffff', stroke: '#111111' },
  kws: KW,
  plain,
  subs: SUBS,
  mgs: MG,
  anims: AN,
  fullBg,
  hostTone,
  brollCaption,
  whipTint: '#ffe14a',
  thumbPlan: '0.2 K slab 爆款开场'
}
