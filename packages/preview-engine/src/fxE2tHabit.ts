/**
 * 人像排版 风格28「习惯打卡」：奶油色胶囊和圆角卡，橙色 + 草绿，圆润粗体；打勾、进度环、连续打卡日历、闹钟。
 * 关键词像打卡贴纸贴在头顶和两侧；MG 是闹钟、每天十个点子、漏斗、打卡日历、关注数进度。
 */
import { alpha, clamp, countText, cx, cy, Ez, items, kv, lerp, measure, numOf, txt, type Box } from './fxE10HalfKit'
import { A, chunks, clean, fit, reveal, runLine, splitKey, spring } from './fxE2tKit'
import type { AnimFn, E2tStyleMod, Env, G, KwFn, MgFn, SubFn } from './fxE2tTypes'
import { numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'
import { effectFontOptions } from './effectFonts'

const fonts = effectFontOptions()
const col = (key: string, label: string, def: string): MotionParamDef => ({ key, label, type: 'color', group: 'look', default: def })
const P: MotionParamDef[] = [
  col('cream', '奶油底', '#fff6e8'), col('orange', '橙色', '#ff8a2a'), col('green', '草绿', '#5cc46a'), col('ink', '字色', '#2b2622'), col('sky', '浅蓝点缀', '#7bb8ff'),
  { key: 'headFont', label: '圆润大字字体', type: 'select', group: 'look', default: 'douyin', options: fonts.map(([value, label]) => ({ value, label })) },
  { key: 'numFont', label: '数字字体', type: 'select', group: 'look', default: 'poppins', options: fonts.map(([value, label]) => ({ value, label })) },
  { key: 'round', label: '圆角大小', type: 'range', group: 'look', default: 1, min: 0.2, max: 1.5, step: 0.05 },
  { key: 'soft', label: '柔阴影', type: 'range', group: 'look', default: 1, min: 0, max: 2, step: 0.05 },
  { key: 'warm', label: '主画面暖调', type: 'range', group: 'look', default: 0.35, min: 0, max: 1, step: 0.05 },
  { key: 'bouncy', label: '弹跳幅度', type: 'range', group: 'anim', default: 1, min: 0, max: 2, step: 0.05 }
]
type Pal = { cream: string; orange: string; green: string; ink: string; sky: string; head: string; num: string; round: number; soft: number; warm: number; bouncy: number }
function palette(v: MotionValues): Pal {
  const s = (k: string, d: string): string => strParam(v, k, d) || d
  return {
    cream: s('cream', '#fff6e8'), orange: s('orange', '#ff8a2a'), green: s('green', '#5cc46a'), ink: s('ink', '#2b2622'), sky: s('sky', '#7bb8ff'),
    head: s('headFont', 'douyin'), num: s('numFont', 'poppins'), round: numParam(v, 'round', 1), soft: numParam(v, 'soft', 1), warm: numParam(v, 'warm', 0.35), bouncy: numParam(v, 'bouncy', 1)
  }
}
const pal = (e: Env): Pal => e.p as unknown as Pal
const grow = (g: G, d: number, dur: number): number => Ez.out3(clamp((g.lt - d) / dur))
const bounce = (g: G, d: number, dur: number): number => {
  const p = pal(g)
  const k = clamp((g.lt - d) / dur)
  return k <= 0 ? 0 : 1 + (Ez.back(k) - 1) * p.bouncy
}
const jw = (ws: string[]): string => ws.join('')
const isNum = (s: string): boolean => /^[\d\s.,%+×x/万千]+$/.test(s)
const fo = (p: Pal, s: string): string => (isNum(s) ? p.num : p.head)

/** 圆角胶囊 / 卡（柔阴影） */
function pill(g: Env, b: Box, fill: string, r = 0.5): void {
  const p = pal(g)
  const c = g.c
  c.save()
  if (p.soft > 0) {
    c.shadowColor = `rgba(60,40,20,${(0.25 * p.soft).toFixed(3)})`
    c.shadowBlur = g.S * 0.02 * p.soft
    c.shadowOffsetY = g.S * 0.008 * p.soft
  }
  c.beginPath()
  c.roundRect(b.x, b.y, b.w, b.h, Math.min(b.w, b.h) * clamp(r * p.round, 0, 0.5))
  c.fillStyle = fill
  c.fill()
  c.restore()
}
function check(g: Env, x: number, y: number, s: number, k: number, color: string): void {
  const c = g.c
  c.save()
  c.strokeStyle = color
  c.lineWidth = s * 0.18
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.beginPath()
  const p1 = [x - s * 0.35, y]
  const p2 = [x - s * 0.08, y + s * 0.28]
  const p3 = [x + s * 0.4, y - s * 0.3]
  c.moveTo(p1[0] as number, p1[1] as number)
  const a = clamp(k * 2)
  c.lineTo(lerp(p1[0] as number, p2[0] as number, a), lerp(p1[1] as number, p2[1] as number, a))
  if (k > 0.5) c.lineTo(lerp(p2[0] as number, p3[0] as number, (k - 0.5) * 2), lerp(p2[1] as number, p3[1] as number, (k - 0.5) * 2))
  c.stroke()
  c.restore()
}
function ringArc(g: Env, x: number, y: number, r: number, frac: number, color: string, lw: number, track?: string): void {
  const c = g.c
  c.save()
  c.lineCap = 'round'
  c.lineWidth = lw
  c.strokeStyle = track ?? alpha(color, 0.18)
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.stroke()
  c.strokeStyle = color
  c.beginPath()
  c.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(frac))
  c.stroke()
  c.restore()
}
const T = (g: Env, s: string, x: number, y: number, size: number, color?: string, o: { align?: CanvasTextAlign; a?: number; font?: string; maxW?: number } = {}): number =>
  txt(g.c, s, x, y, o.font ?? fo(pal(g), s), size, color ?? pal(g).ink, { align: o.align, alpha: o.a, maxW: o.maxW })
const OUT = (g: Env, s: string, x: number, y: number, size: number, color: string, o: { align?: CanvasTextAlign; a?: number; font?: string } = {}): number =>
  txt(g.c, s, x, y, o.font ?? fo(pal(g), s), size, color, { align: o.align, alpha: o.a, stroke: pal(g).ink, strokeW: size * 0.14 })

// ── 关键词（20）────────────────────────────────────────────────────────

const KW: Record<string, KwFn> = {
  pill: (g, b, ws) => {
    const p = pal(g)
    const s = jw(ws)
    const size = fit(g.c, s, fo(p, s), Math.min(b.h * 0.5, g.S * 0.12), b.w * 0.72)
    const w = measure(g.c, s, fo(p, s), size) + size * 1.4
    const bb = { x: cx(b) - w / 2, y: b.y + b.h - size * 1.7, w, h: size * 1.55 }
    g.c.save()
    A.scale(g.c, bb, clamp(grow(g, 0, 0.3)), 0, () => bounce(g, 0, 0.35), 0.5, 1)
    pill(g, bb, p.orange)
    T(g, s, cx(bb), cy(bb), size, p.cream)
    g.c.restore()
  },
  ring: (g, b, ws) => {
    const p = pal(g)
    const [s = '', pct = '80'] = ws.length > 1 ? ws : [ws[0] ?? '', '80']
    const r = Math.min(b.h * 0.45, g.S * 0.11)
    const x = clamp(cx(b) + g.head.w * 0.85, b.x + r * 1.2, b.x + b.w - r * 1.2)
    const y = b.y + b.h - r * 1.1
    pill(g, { x: x - r * 1.15, y: y - r * 1.15, w: r * 2.3, h: r * 2.3 }, p.cream)
    ringArc(g, x, y, r * 0.9, (numOf(pct) / 100) * grow(g, 0.1, 0.8), p.green, r * 0.16)
    T(g, s, x, y, fit(g.c, s, fo(p, s), r * 0.5, r * 1.4))
  },
  streak: (g, b, ws) => {
    const p = pal(g)
    const [n0 = '30', lab = '天'] = ws
    const size = fit(g.c, n0, p.num, Math.min(b.h * 0.6, g.S * 0.16), b.w * 0.4)
    const x = cx(b)
    const y = b.y + b.h - size * 0.65
    const fl = size * 0.75 * (1 + 0.06 * Math.sin(g.t * 8)) * bounce(g, 0, 0.35)
    g.c.save()
    g.c.fillStyle = p.orange
    g.c.beginPath()
    g.c.moveTo(x - size * 1.1, y + fl * 0.5)
    g.c.quadraticCurveTo(x - size * 1.1 - fl * 0.6, y - fl * 0.2, x - size * 1.1, y - fl)
    g.c.quadraticCurveTo(x - size * 1.1 + fl * 0.6, y - fl * 0.2, x - size * 1.1, y + fl * 0.5)
    g.c.fill()
    g.c.restore()
    OUT(g, countText(n0, grow(g, 0, 0.8)), x, y, size, p.cream, { font: p.num })
    OUT(g, lab, x + measure(g.c, n0, p.num, size) / 2 + size * 0.15, y + size * 0.15, size * 0.35, p.orange, { align: 'left' })
  },
  calendar: (g, b, ws) => {
    const p = pal(g)
    const s = jw(ws)
    const w = Math.min(b.w * 0.5, g.S * 0.3)
    const h = Math.min(b.h * 0.9, w * 0.8)
    const bb = { x: cx(b) - w / 2, y: b.y + b.h - h, w, h }
    g.c.save()
    A.scale(g.c, bb, 1, 1, () => 1)
    g.c.translate(0, (1 - bounce(g, 0, 0.35)) * g.S * 0.05)
    pill(g, bb, p.cream, 0.12)
    pill(g, { x: bb.x, y: bb.y, w: bb.w, h: h * 0.25 }, p.orange, 0.2)
    T(g, '今天', cx(bb), bb.y + h * 0.125, h * 0.13, p.cream)
    T(g, s, cx(bb), bb.y + h * 0.62, fit(g.c, s, fo(p, s), h * 0.35, w * 0.86))
    g.c.restore()
  },
  badge: (g, b, ws) => {
    const p = pal(g)
    const s = jw(ws)
    const r = Math.min(b.h * 0.46, g.S * 0.1) * bounce(g, 0, 0.4)
    const x = clamp(cx(b) - g.head.w * 0.85, b.x + Math.abs(r) * 1.2, b.x + b.w - Math.abs(r) * 1.2)
    const y = b.y + b.h - Math.abs(r) * 1.1
    g.c.save()
    g.c.translate(x, y)
    g.c.rotate(Math.sin(g.t * 1.5) * 0.06)
    g.c.fillStyle = p.green
    g.c.beginPath()
    g.c.moveTo(-r * 0.5, r * 0.6)
    g.c.lineTo(-r * 0.7, r * 1.4)
    g.c.lineTo(-r * 0.2, r * 1.15)
    g.c.lineTo(0, r * 0.6)
    g.c.lineTo(r * 0.2, r * 1.15)
    g.c.lineTo(r * 0.7, r * 1.4)
    g.c.lineTo(r * 0.5, r * 0.6)
    g.c.fill()
    g.c.beginPath()
    g.c.arc(0, 0, Math.abs(r), 0, Math.PI * 2)
    g.c.fillStyle = p.orange
    g.c.fill()
    g.c.lineWidth = Math.abs(r) * 0.1
    g.c.strokeStyle = p.cream
    g.c.stroke()
    T(g, s, 0, 0, fit(g.c, s, fo(p, s), Math.abs(r) * 0.5, Math.abs(r) * 1.5), p.cream)
    g.c.restore()
  },
  rounded: (g, b, ws) => {
    const p = pal(g)
    const [a = '', c2 = ''] = ws.length > 1 ? ws : [ws[0] ?? '', '']
    const s1 = fit(g.c, a, fo(p, a), Math.min(b.h * 0.36, g.S * 0.08), b.w * 0.7)
    const s2 = c2 ? fit(g.c, c2, fo(p, c2), Math.min(b.h * 0.6, g.S * 0.16), b.w * 0.9) : 0
    const y2 = b.y + b.h - s2 * 0.6
    if (c2) OUT(g, c2, cx(b), y2 + (1 - bounce(g, 0.15, 0.35)) * s2, s2, p.orange)
    OUT(g, a, cx(b), y2 - s2 * 0.5 - s1 * 0.7, s1, p.cream, { a: grow(g, 0, 0.2) })
  },
  bubble: (g, b, ws) => {
    const p = pal(g)
    const s = jw(ws)
    const size = fit(g.c, s, fo(p, s), Math.min(b.h * 0.4, g.S * 0.08), b.w * 0.7)
    const w = measure(g.c, s, fo(p, s), size) + size * 1.6
    const h = size * 2
    const bb = { x: cx(b) - w / 2, y: b.y + b.h - h * 1.25, w, h }
    g.c.save()
    A.scale(g.c, bb, 1, 1, () => 1)
    const k = bounce(g, 0, 0.35)
    A.scaleXY(g.c, bb, k, k, 0.5, 1)
    pill(g, bb, p.cream, 0.5)
    g.c.fillStyle = p.cream
    g.c.beginPath()
    g.c.arc(cx(bb) - w * 0.15, bb.y + h * 1.08, size * 0.2, 0, Math.PI * 2)
    g.c.arc(cx(bb) - w * 0.22, bb.y + h * 1.25, size * 0.12, 0, Math.PI * 2)
    g.c.fill()
    T(g, s, cx(bb), cy(bb), size)
    g.c.restore()
  },
  clock: (g, b, ws) => {
    const p = pal(g)
    const s = jw(ws)
    const r = Math.min(b.h * 0.42, g.S * 0.09)
    const x = cx(b) - (measure(g.c, s, fo(p, s), r * 0.8) + r * 2.4) / 2 + r
    const y = b.y + b.h - r * 1.15
    const shake = g.lt < 1.2 ? Math.sin(g.t * 50) * 0.12 : 0
    g.c.save()
    g.c.translate(x, y)
    g.c.rotate(shake)
    g.c.fillStyle = p.orange
    for (const sx of [-1, 1]) {
      g.c.beginPath()
      g.c.arc(sx * r * 0.65, -r * 0.85, r * 0.32, 0, Math.PI * 2)
      g.c.fill()
    }
    g.c.beginPath()
    g.c.arc(0, 0, r, 0, Math.PI * 2)
    g.c.fill()
    g.c.fillStyle = p.cream
    g.c.beginPath()
    g.c.arc(0, 0, r * 0.82, 0, Math.PI * 2)
    g.c.fill()
    g.c.strokeStyle = p.ink
    g.c.lineWidth = r * 0.1
    g.c.lineCap = 'round'
    g.c.beginPath()
    g.c.moveTo(0, 0)
    g.c.lineTo(0, -r * 0.55)
    g.c.moveTo(0, 0)
    g.c.lineTo(Math.cos(g.t) * r * 0.4, Math.sin(g.t) * r * 0.4)
    g.c.stroke()
    g.c.restore()
    OUT(g, s, x + r * 1.4, y, fit(g.c, s, fo(p, s), r * 0.8, b.w - r * 3), p.cream, { align: 'left', a: grow(g, 0.15, 0.25) })
  },
  level: (g, b, ws) => {
    const p = pal(g)
    const [s = '', lv = '7'] = ws.length > 1 ? ws : [ws[0] ?? '', '7']
    const size = fit(g.c, s, fo(p, s), Math.min(b.h * 0.3, g.S * 0.07), b.w * 0.7)
    const w = Math.min(b.w * 0.8, g.S * 0.55)
    const y = b.y + b.h - size * 0.8
    OUT(g, s, cx(b), y - size * 1.3, size, p.cream, { a: grow(g, 0, 0.2) })
    const bb = { x: cx(b) - w / 2, y: y - size * 0.35, w, h: size * 0.7 }
    pill(g, bb, alpha(p.cream, 0.9))
    const fr = clamp((numOf(lv) % 10) / 10 + 0.05) * grow(g, 0.2, 0.8)
    pill(g, { x: bb.x + 4, y: bb.y + 4, w: Math.max(bb.h - 8, (bb.w - 8) * fr), h: bb.h - 8 }, p.green)
    T(g, `Lv.${lv}`, bb.x + bb.w - size * 0.3, cy(bb), size * 0.5, p.ink, { align: 'right', font: p.num })
  },
  arc: (g, b, ws) => {
    const p = pal(g)
    const s = jw(ws)
    const n = Math.max(1, Array.from(s).length)
    const R = Math.max(g.head.w * 1.0, b.w * 0.34)
    const x0 = g.head.x + g.head.w / 2
    const y0 = b.y + b.h + R * 0.5
    const size = Math.min(g.S * 0.09, (R * 1.6) / n)
    const span = Math.min(Math.PI * 0.8, (n * size * 1.1) / R)
    Array.from(s).forEach((ch, i) => {
      const a = -Math.PI / 2 - span / 2 + (span * (i + 0.5)) / n
      const k = bounce(g, i * 0.05, 0.3)
      g.c.save()
      g.c.translate(x0 + Math.cos(a) * R, y0 + Math.sin(a) * R)
      g.c.rotate(a + Math.PI / 2)
      g.c.scale(k, k)
      OUT(g, ch, 0, 0, size, i % 2 ? p.green : p.orange)
      g.c.restore()
    })
  },
  checks: (g, b, ws, side) => {
    const p = pal(g)
    const rh = Math.min(b.h / Math.max(1, ws.length), g.S * 0.1)
    const top = cy(b) - (rh * ws.length) / 2
    const w = b.w * 0.92
    const x = side === 'L' ? b.x + b.w - w : b.x
    pill(g, { x, y: top - rh * 0.15, w, h: rh * ws.length + rh * 0.3 }, p.cream, 0.12)
    ws.forEach((s, i) => {
      const y = top + rh * (i + 0.5)
      const bs = rh * 0.5
      const k = grow(g, 0.2 + i * 0.35, 0.3)
      pill(g, { x: x + rh * 0.25, y: y - bs / 2, w: bs, h: bs }, k > 0 ? p.green : alpha(p.ink, 0.12), 0.3)
      check(g, x + rh * 0.25 + bs / 2, y, bs * 0.8, k, p.cream)
      T(g, s, x + rh * 0.25 + bs * 1.4, y, fit(g.c, s, fo(p, s), rh * 0.4, w - bs * 2 - rh * 0.4), k >= 1 ? alpha(p.ink, 0.6) : p.ink, { align: 'left' })
    })
  },
  chips: (g, b, ws, side) => {
    const p = pal(g)
    const rh = Math.min(b.h / Math.max(1, ws.length), g.S * 0.09)
    const top = cy(b) - (rh * ws.length) / 2
    ws.forEach((s, i) => {
      const size = fit(g.c, s, fo(p, s), rh * 0.42, b.w * 0.8)
      const w = measure(g.c, s, fo(p, s), size) + size * 1.4
      const bb = { x: side === 'L' ? b.x + b.w - w : b.x, y: top + rh * i + rh * 0.1, w, h: rh * 0.8 }
      g.c.save()
      const k = bounce(g, i * 0.12, 0.3)
      A.scaleXY(g.c, bb, k, k, side === 'L' ? 1 : 0, 0.5)
      pill(g, bb, [p.orange, p.green, p.sky, p.cream][i % 4] as string)
      T(g, s, cx(bb), cy(bb), size, i % 4 === 3 ? p.ink : p.cream)
      g.c.restore()
    })
  },
  steps: (g, b, ws, side) => {
    const p = pal(g)
    const xs = ws.slice(0, 4)
    const n = Math.max(1, xs.length)
    const sw = b.w * 0.9 / n
    const x0 = side === 'L' ? b.x + b.w * 0.1 : b.x
    xs.forEach((s, i) => {
      const h = (b.h * 0.25) * (i + 1)
      const k = bounce(g, i * 0.15, 0.3)
      const bb = { x: x0 + sw * i + 2, y: cy(b) + b.h * 0.4 - h * k, w: sw - 4, h: h * k }
      pill(g, bb, i === n - 1 ? p.orange : p.cream, 0.15)
      T(g, s, cx(bb), bb.y - sw * 0.2, fit(g.c, s, fo(p, s), sw * 0.28, sw * 1.2), p.cream, {})
      txt(g.c, s, cx(bb), bb.y - sw * 0.2, fo(p, s), fit(g.c, s, fo(p, s), sw * 0.28, sw * 1.2), p.cream, { stroke: p.ink, strokeW: sw * 0.035 })
    })
  },
  counter: (g, b, ws, side) => {
    const p = pal(g)
    const [v0 = '10', lab = ''] = ws
    const size = fit(g.c, v0, p.num, g.S * 0.15, b.w * 0.8)
    const x = side === 'L' ? b.x + b.w : b.x
    OUT(g, countText(v0, grow(g, 0, 0.9)), x, cy(b) - size * 0.15, size * bounce(g, 0, 0.3), p.orange, { align: side === 'L' ? 'right' : 'left', font: p.num })
    if (lab) {
      const ls = fit(g.c, lab, fo(p, lab), size * 0.3, b.w)
      const lw = measure(g.c, lab, fo(p, lab), ls) + ls
      const bb = { x: side === 'L' ? x - lw : x, y: cy(b) + size * 0.42, w: lw, h: ls * 1.5 }
      pill(g, bb, p.cream)
      T(g, lab, cx(bb), cy(bb), ls)
    }
  },
  todo: (g, b, ws, side) => {
    const p = pal(g)
    const w = b.w * 0.9
    const x = side === 'L' ? b.x + b.w - w : b.x
    const rh = Math.min((b.h * 0.8) / (ws.length + 1), g.S * 0.08)
    const h = rh * (ws.length + 1.2)
    const bb = { x, y: cy(b) - h / 2, w, h }
    g.c.save()
    g.c.translate(0, (1 - bounce(g, 0, 0.35)) * g.S * 0.05)
    pill(g, bb, p.cream, 0.1)
    T(g, '今日待办', bb.x + rh * 0.4, bb.y + rh * 0.6, rh * 0.38, p.orange, { align: 'left' })
    ws.forEach((s, i) => {
      const y = bb.y + rh * (i + 1.5)
      const k = grow(g, 0.4 + i * 0.4, 0.3)
      g.c.strokeStyle = p.ink
      g.c.lineWidth = 2
      g.c.beginPath()
      g.c.arc(bb.x + rh * 0.6, y, rh * 0.18, 0, Math.PI * 2)
      g.c.stroke()
      if (k > 0) check(g, bb.x + rh * 0.6, y, rh * 0.36, k, p.green)
      T(g, s, bb.x + rh * 1.0, y, fit(g.c, s, fo(p, s), rh * 0.36, w - rh * 1.3), p.ink, { align: 'left' })
      if (k >= 1) {
        g.c.fillStyle = alpha(p.ink, 0.5)
        g.c.fillRect(bb.x + rh, y - 1, Math.min(w - rh * 1.3, measure(g.c, s, fo(p, s), rh * 0.36)), 2)
      }
    })
    g.c.restore()
  },
  bar: (g, b, ws, side) => {
    const p = pal(g)
    const [s = '', pct = '70'] = ws.length > 1 ? ws : [ws[0] ?? '', '70']
    const w = b.w * 0.9
    const x = side === 'L' ? b.x + b.w - w : b.x
    const size = fit(g.c, s, fo(p, s), g.S * 0.06, w)
    OUT(g, s, side === 'L' ? x + w : x, cy(b) - size * 0.9, size, p.cream, { align: side === 'L' ? 'right' : 'left' })
    const bb = { x, y: cy(b), w, h: g.S * 0.045 }
    pill(g, bb, p.cream)
    const fr = clamp(numOf(pct) / 100) * grow(g, 0.2, 0.8)
    pill(g, { x: bb.x + 4, y: bb.y + 4, w: Math.max(bb.h - 8, (bb.w - 8) * fr), h: bb.h - 8 }, p.green)
    T(g, `${Math.round(fr * 100)}%`, side === 'L' ? bb.x : bb.x + bb.w, bb.y + bb.h + size * 0.6, size * 0.6, p.cream, { align: side === 'L' ? 'left' : 'right', font: p.num })
  },
  tally: (g, b, ws, side) => {
    const p = pal(g)
    const [s = '', n0 = '7'] = ws.length > 1 ? ws : [ws[0] ?? '', '7']
    const n = Math.max(1, Math.min(20, numOf(n0)))
    const w = b.w * 0.9
    const x = side === 'L' ? b.x + b.w - w : b.x
    const bb = { x, y: cy(b) - b.h * 0.2, w, h: b.h * 0.4 }
    pill(g, bb, p.cream, 0.15)
    const shown = Math.floor(n * grow(g, 0.1, 1.2))
    const sw = (w - g.S * 0.06) / Math.ceil(n / 5) / 5
    for (let i = 0; i < shown; i += 1) {
      const grp = Math.floor(i / 5)
      const j = i % 5
      const gx = bb.x + g.S * 0.03 + grp * sw * 5.2
      g.c.strokeStyle = p.orange
      g.c.lineWidth = g.S * 0.006
      g.c.lineCap = 'round'
      g.c.beginPath()
      if (j < 4) {
        g.c.moveTo(gx + j * sw, bb.y + bb.h * 0.25)
        g.c.lineTo(gx + j * sw, bb.y + bb.h * 0.6)
      } else {
        g.c.moveTo(gx - sw * 0.4, bb.y + bb.h * 0.55)
        g.c.lineTo(gx + sw * 3.4, bb.y + bb.h * 0.3)
      }
      g.c.stroke()
    }
    T(g, s, cx(bb), bb.y + bb.h * 0.82, fit(g.c, s, fo(p, s), bb.h * 0.18, w * 0.9))
  },
  note: (g, b, ws, side) => {
    const p = pal(g)
    const s = jw(ws)
    const w = b.w * 0.9
    const x = side === 'L' ? b.x + b.w - w : b.x
    const h = Math.min(b.h * 0.55, w * 0.7)
    const bb = { x, y: cy(b) - h / 2, w, h }
    g.c.save()
    A.rotate(g.c, bb, (side === 'L' ? -1 : 1) * 0.03 * Math.sin(g.t * 1.2))
    pill(g, bb, '#fff2a8', 0.06)
    T(g, '备忘录', bb.x + h * 0.1, bb.y + h * 0.15, h * 0.1, p.orange, { align: 'left' })
    for (let i = 0; i < 3; i += 1) {
      g.c.fillStyle = alpha(p.ink, 0.12)
      g.c.fillRect(bb.x + h * 0.1, bb.y + h * (0.48 + i * 0.18), bb.w - h * 0.2, 1.5)
    }
    T(g, reveal(s, grow(g, 0.1, 0.6)), bb.x + h * 0.1, bb.y + h * 0.4, fit(g.c, s, fo(p, s), h * 0.16, bb.w - h * 0.2), p.ink, { align: 'left' })
    g.c.restore()
  },
  arrow: (g, b, ws, side) => {
    const p = pal(g)
    const s = jw(ws)
    const size = fit(g.c, s, fo(p, s), g.S * 0.065, b.w * 0.85)
    const tx = cx(b)
    const ty = g.head.y + g.head.h * 0.15
    const w = measure(g.c, s, fo(p, s), size) + size * 1.2
    pill(g, { x: tx - w / 2, y: ty - size * 0.75, w, h: size * 1.5 }, p.green)
    T(g, s, tx, ty, size, p.cream)
    const k = grow(g, 0.2, 0.4)
    const x0 = tx + (side === 'L' ? 1 : -1) * w * 0.3
    const y0 = ty + size * 0.8
    const x1 = side === 'L' ? g.head.x : g.head.x + g.head.w
    const y1 = g.head.y + g.head.h * 0.5
    g.c.save()
    g.c.strokeStyle = p.cream
    g.c.lineWidth = g.S * 0.008
    g.c.lineCap = 'round'
    g.c.setLineDash([g.S * 0.001, g.S * 0.018])
    g.c.beginPath()
    g.c.moveTo(x0, y0)
    g.c.quadraticCurveTo(x0, y1, lerp(x0, x1, k), lerp(y0, y1, k))
    g.c.stroke()
    g.c.restore()
    g.c.fillStyle = p.cream
    g.c.beginPath()
    g.c.arc(lerp(x0, x1, k), lerp(y0, y1, k), g.S * 0.01, 0, Math.PI * 2)
    g.c.fill()
  },
  versus: (g, b, ws, side) => {
    const p = pal(g)
    const [a = '', c2 = ''] = ws
    const w = b.w * 0.9
    const x = side === 'L' ? b.x + b.w - w : b.x
    const h = Math.min(b.h * 0.25, g.S * 0.09)
    ;[[a, '之前', alpha(p.ink, 0.15), p.ink], [c2, '之后', p.orange, p.cream]].forEach(([s, lab, fill, ink], i) => {
      const k = bounce(g, i * 0.25, 0.3)
      const bb = { x, y: cy(b) - h * 1.1 + i * h * 1.25, w, h }
      g.c.save()
      A.scaleXY(g.c, bb, k, k, side === 'L' ? 1 : 0, 0.5)
      pill(g, bb, i ? (fill as string) : p.cream)
      T(g, lab as string, bb.x + h * 0.4, cy(bb), h * 0.3, i ? (ink as string) : alpha(p.ink, 0.55), { align: 'left' })
      T(g, s as string, bb.x + bb.w - h * 0.4, cy(bb), fit(g.c, s as string, fo(p, s as string), h * 0.45, w * 0.6), i ? (ink as string) : p.ink, { align: 'right' })
      g.c.restore()
    })
  }
}

// ── 字幕（20）────────────────────────────────────────────────────────

const sf = (g: G): string => strParam(g.v, 'subFont', 'douyin') || 'douyin'
const ss = (g: G): number => g.S * 0.056 * numParam(g.v, 'subSize', 1)
const sc = (g: G): string => strParam(g.v, 'subColor', '#ffffff') || '#ffffff'
const sk = (g: G): string => strParam(g.v, 'subStroke', '#2b2622') || '#2b2622'
const sIn = (g: G, d = 0, dur = 0.22): number => Ez.out3(clamp((g.lt - d) / dur))
const R = (g: G, s: string, size: number, color?: string, font?: string, dy = 0) => ({ s, font: font ?? sf(g), size, color: color ?? sc(g), dy, o: { stroke: sk(g), strokeW: size * 0.16 } })
function one(g: G, s: string, x: number, y: number, size: number, maxW: number, color?: string): void {
  txt(g.c, s, x, y, sf(g), fit(g.c, s, sf(g), size, maxW), color ?? sc(g), { stroke: sk(g), strokeW: size * 0.16 })
}
/** 关键词占位（透明），返回它的框，各排版在框上画自己的样子 */
function slot(g: G, t0: string, key: string, b: Box, kmul: number, pad = ''): { kb: Box | null; k: string; size: number } {
  const [a, k, c2] = splitKey(clean(t0), key)
  const s = ss(g)
  const boxes = runLine(g.c, [R(g, a, s), { s: k ? `${pad}${k}${pad}` : '', font: sf(g), size: s * kmul, color: 'rgba(0,0,0,0)' }, R(g, c2, s)], cx(b), cy(b), b.w, s * 0.15)
  const kb = k ? (boxes[a ? 1 : 0] ?? null) : null
  const size = kb ? s * kmul * (kb.w / Math.max(1, measure(g.c, `${pad}${k}${pad}`, sf(g), s * kmul))) : s
  return { kb, k, size }
}
const SUBS: Record<string, SubFn> = {
  pill: (g, t0, key, b) => {
    const p = pal(g)
    const { kb, k, size } = slot(g, t0, key, b, 1.15, ' ')
    if (!kb) return
    g.c.save()
    const kk = bounce(g, 0, 0.3)
    A.scaleXY(g.c, kb, kk, kk)
    pill(g, kb, p.orange)
    txt(g.c, k, cx(kb), cy(kb), sf(g), size, p.cream)
    g.c.restore()
  },
  check: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    const boxes = runLine(g.c, [R(g, a, s), { s: k ? '    ' : '', font: sf(g), size: s, color: 'rgba(0,0,0,0)' }, R(g, k, s * 1.15, p.green), R(g, c2, s)], cx(b), cy(b), b.w, s * 0.1)
    const cb = k ? boxes[a ? 1 : 0] : null
    if (cb) {
      pill(g, { x: cx(cb) - s * 0.42, y: cy(cb) - s * 0.42, w: s * 0.84, h: s * 0.84 }, p.green, 0.3)
      check(g, cx(cb), cy(cb), s * 0.6, sIn(g, 0, 0.35), p.cream)
    }
  },
  under: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    if (!k) return one(g, a, cx(b), cy(b), s, b.w)
    one(g, k, cx(b), cy(b) - s * 0.42 + (1 - bounce(g, 0, 0.3)) * s * 0.5, s * 1.85, b.w, p.orange)
    one(g, a + c2, cx(b), cy(b) + s * 0.95, s * 0.6, b.w)
  },
  over: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    if (!k) return one(g, a, cx(b), cy(b), s, b.w)
    one(g, a + c2, cx(b), cy(b) - s * 0.95, s * 0.6, b.w)
    one(g, k, cx(b), cy(b) + s * 0.35, s * 1.85, b.w, p.green)
  },
  sandwich: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    if (!k) return one(g, a, cx(b), cy(b), s, b.w)
    if (a) one(g, a, cx(b), cy(b) - s * 1.12, s * 0.58, b.w)
    const ks = fit(g.c, k, sf(g), s * 1.5, b.w)
    const kw = measure(g.c, k, sf(g), ks) + ks * 0.8
    pill(g, { x: cx(b) - (kw * sIn(g)) / 2, y: cy(b) - ks * 0.62, w: kw * sIn(g), h: ks * 1.24 }, p.orange)
    txt(g.c, k, cx(b), cy(b), sf(g), ks, p.cream, { alpha: sIn(g, 0.1) })
    if (c2) one(g, c2, cx(b), cy(b) + s * 1.12, s * 0.58, b.w)
  },
  round: (g, t0, key, b) => {
    const p = pal(g)
    const text = clean(t0)
    const s = ss(g)
    const w = Math.min(b.w, measure(g.c, text, sf(g), s) * 1.15 + s * 1.6)
    pill(g, { x: cx(b) - w / 2, y: cy(b) - s * 0.85, w: w * sIn(g, 0, 0.25), h: s * 1.7 }, p.cream)
    const [a, k, c2] = splitKey(text, key)
    runLine(g.c, [{ s: a, font: sf(g), size: s, color: p.ink }, { s: k, font: sf(g), size: s * 1.15, color: p.orange }, { s: c2, font: sf(g), size: s, color: p.ink }], cx(b), cy(b), w - s, s * 0.1)
  },
  bar: (g, t0, key, b) => {
    const p = pal(g)
    const { kb } = slot(g, t0, key, b, 1.1)
    if (kb) {
      const [a, k, c2] = splitKey(clean(t0), key)
      runLine(g.c, [R(g, a, ss(g)), R(g, k, ss(g) * 1.1, p.green), R(g, c2, ss(g))], cx(b), cy(b), b.w, ss(g) * 0.15)
      pill(g, { x: kb.x, y: kb.y + kb.h * 0.98, w: kb.w * sIn(g, 0.1, 0.6), h: ss(g) * 0.16 }, p.green)
    }
  },
  line2: (g, t0, key, b) => {
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    if (!k) return one(g, a, cx(b), cy(b), s, b.w)
    one(g, a, cx(b), cy(b) - s * 0.88, s * 0.76, b.w)
    one(g, k + c2, cx(b), cy(b) + s * 0.45 + (1 - bounce(g, 0.1, 0.3)) * s * 0.4, s * 1.55, b.w, pal(g).orange)
  },
  karaoke: (g, t0, key, b) => {
    const p = pal(g)
    const cs = chunks(clean(t0))
    const s = ss(g)
    runLine(g.c, cs.map((x, i) => {
      const on = g.lt >= i * 0.26
      const hop = on && g.lt < i * 0.26 + 0.2 ? -s * 0.15 * Math.sin(((g.lt - i * 0.26) / 0.2) * Math.PI) : 0
      return R(g, x, s, on ? (key && x.includes(key) ? p.orange : sc(g)) : alpha(sc(g), 0.4), undefined, hop)
    }), cx(b), cy(b), b.w, s * 0.08)
  },
  count: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    const num = /\d/.test(k)
    runLine(g.c, [R(g, a, s), R(g, num ? countText(k, sIn(g, 0, 0.7)) : k, s * 1.5, p.orange, num ? p.num : undefined), R(g, c2, s)], cx(b), cy(b), b.w, s * 0.15)
  },
  bubble: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    one(g, a + c2, cx(b), cy(b) + (k ? s * 0.55 : 0), s * (k ? 0.78 : 1), b.w)
    if (!k) return
    const ks = fit(g.c, k, sf(g), s * 1.05, b.w * 0.6)
    const w = measure(g.c, k, sf(g), ks) + ks * 1.2
    const bb = { x: cx(b) - w / 2, y: cy(b) - s * 1.4, w, h: ks * 1.5 }
    g.c.save()
    const kk = bounce(g, 0, 0.3)
    A.scaleXY(g.c, bb, kk, kk, 0.5, 1)
    pill(g, bb, p.cream)
    txt(g.c, k, cx(bb), cy(bb), sf(g), ks, p.ink)
    g.c.restore()
  },
  tick: (g, t0, key, b) => {
    const p = pal(g)
    const cs = chunks(clean(t0))
    const s = ss(g)
    const boxes = runLine(g.c, cs.map((x, i) => R(g, x, s, g.lt >= i * 0.3 ? sc(g) : alpha(sc(g), 0.45))), cx(b), cy(b), b.w, s * 0.35)
    boxes.forEach((bb, i) => {
      if (g.lt < i * 0.3) return
      check(g, bb.x + bb.w + s * 0.15, bb.y + bb.h * 0.2, s * 0.32, clamp((g.lt - i * 0.3) / 0.25), cs[i] && key && cs[i]?.includes(key) ? p.orange : p.green)
    })
  },
  soft: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    g.c.save()
    g.c.shadowColor = 'rgba(60,40,20,0.45)'
    g.c.shadowBlur = s * 0.4
    g.c.shadowOffsetY = s * 0.08
    runLine(g.c, [{ s: a, font: sf(g), size: s, color: sc(g) }, { s: k, font: sf(g), size: s * 1.25, color: p.orange }, { s: c2, font: sf(g), size: s, color: sc(g) }], cx(b), cy(b), b.w, s * 0.15)
    g.c.restore()
  },
  split: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    if (!k) return one(g, a, cx(b), cy(b), s, b.w)
    const ks = fit(g.c, k, sf(g), s * 1.6, b.w * 0.42)
    const kw = measure(g.c, k, sf(g), ks)
    pill(g, { x: cx(b) - kw / 2 - ks * 0.35, y: cy(b) - ks * 0.62, w: kw + ks * 0.7, h: ks * 1.24 }, p.green)
    txt(g.c, k, cx(b), cy(b), sf(g), ks * bounce(g, 0, 0.3), p.cream)
    txt(g.c, a, cx(b) - kw / 2 - ks * 0.55, cy(b), sf(g), fit(g.c, a, sf(g), s * 0.6, b.w * 0.27), sc(g), { align: 'right', stroke: sk(g), strokeW: s * 0.1 })
    txt(g.c, c2, cx(b) + kw / 2 + ks * 0.55, cy(b), sf(g), fit(g.c, c2, sf(g), s * 0.6, b.w * 0.27), sc(g), { align: 'left', stroke: sk(g), strokeW: s * 0.1 })
  },
  badge: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    one(g, a + c2, cx(b) - (k ? s * 1.1 : 0), cy(b), s * (k ? 0.85 : 1), b.w - s * 2.6)
    if (!k) return
    const r = s * 1.05 * bounce(g, 0.05, 0.35)
    const x = Math.min(b.x + b.w - Math.abs(r), cx(b) + measure(g.c, a + c2, sf(g), s * 0.85) / 2 + Math.abs(r) * 0.3)
    g.c.save()
    g.c.fillStyle = p.orange
    g.c.beginPath()
    g.c.arc(x, cy(b), Math.abs(r), 0, Math.PI * 2)
    g.c.fill()
    g.c.lineWidth = s * 0.08
    g.c.strokeStyle = p.cream
    g.c.stroke()
    txt(g.c, k, x, cy(b), sf(g), fit(g.c, k, sf(g), Math.abs(r) * 0.65, Math.abs(r) * 1.6), p.cream)
    g.c.restore()
  },
  dot: (g, t0, key, b) => {
    const p = pal(g)
    const { kb } = slot(g, t0, key, b, 1.15)
    if (!kb) return
    const [a, k, c2] = splitKey(clean(t0), key)
    runLine(g.c, [R(g, a, ss(g)), R(g, k, ss(g) * 1.15, p.orange), R(g, c2, ss(g))], cx(b), cy(b), b.w, ss(g) * 0.15)
    Array.from(k).forEach((_, i) => {
      g.c.fillStyle = p.orange
      g.c.beginPath()
      g.c.arc(kb.x + (kb.w * (i + 0.5)) / Array.from(k).length, kb.y - ss(g) * 0.15, ss(g) * 0.07 * sIn(g, i * 0.05, 0.2), 0, Math.PI * 2)
      g.c.fill()
    })
  },
  ring: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    if (!k) return one(g, a, cx(b), cy(b), s, b.w)
    const r = s * 0.95
    const total = measure(g.c, a + c2, sf(g), s * 0.85) + r * 2.6
    const x0 = cx(b) - total / 2
    ringArc(g, x0 + r, cy(b), r * 0.86, sIn(g, 0, 0.8), p.green, r * 0.16, alpha(p.cream, 0.6))
    txt(g.c, k, x0 + r, cy(b), sf(g), fit(g.c, k, sf(g), r * 0.7, r * 1.5), sc(g), { stroke: sk(g), strokeW: s * 0.1 })
    txt(g.c, a + c2, x0 + r * 2.4, cy(b), sf(g), fit(g.c, a + c2, sf(g), s * 0.85, b.w - r * 2.6), sc(g), { align: 'left', stroke: sk(g), strokeW: s * 0.14 })
  },
  stack3: (g, t0, key, b) => {
    const p = pal(g)
    const cs = chunks(clean(t0))
    const n = Math.min(3, cs.length)
    const per = Math.ceil(cs.length / n)
    const lines = Array.from({ length: n }, (_, i) => cs.slice(i * per, (i + 1) * per).join(''))
    const s = ss(g) * 0.85
    lines.forEach((ln, i) => {
      const isK = Boolean(key) && ln.includes(key)
      const y = cy(b) + (i - (n - 1) / 2) * s * 1.1
      const x = cx(b) + (i - (n - 1) / 2) * s * 1.1
      if (isK) {
        const w = measure(g.c, ln, sf(g), s * 1.1) + s * 0.8
        pill(g, { x: x - w / 2, y: y - s * 0.68, w, h: s * 1.36 }, p.orange)
        txt(g.c, ln, x, y, sf(g), s * 1.1, p.cream, { alpha: sIn(g, i * 0.1) })
      } else one(g, ln, x, y, s, b.w * 0.8)
    })
  },
  note: (g, t0, key, b) => {
    const p = pal(g)
    const text = clean(t0)
    const s = ss(g)
    const w = Math.min(b.w, measure(g.c, text, sf(g), s) * 1.15 + s * 1.6)
    const bb = { x: cx(b) - w / 2, y: cy(b) - s * 0.85, w, h: s * 1.7 }
    g.c.save()
    A.rotate(g.c, bb, -0.015)
    pill(g, bb, '#fff2a8', 0.15)
    const [a, k, c2] = splitKey(text, key)
    runLine(g.c, [{ s: a, font: sf(g), size: s, color: p.ink }, { s: k, font: sf(g), size: s * 1.15, color: p.orange }, { s: c2, font: sf(g), size: s, color: p.ink }], cx(b), cy(b), w - s, s * 0.1)
    g.c.restore()
  },
  bounce: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    const hop = Math.abs(Math.sin(clamp(g.lt / 0.5) * Math.PI * 2)) * s * 0.3 * (1 - clamp(g.lt / 0.9)) * p.bouncy
    runLine(g.c, [R(g, a, s), R(g, k, s * 1.3, p.green, undefined, -hop), R(g, c2, s)], cx(b), cy(b), b.w, s * 0.12)
  }
}

// ── MG（21）──────────────────────────────────────────────────────────

const fitIn = (b: Box, ar: number): Box => {
  const w = Math.min(b.w, b.h * ar)
  const h = w / ar
  return { x: cx(b) - w / 2, y: cy(b) - h / 2, w, h }
}
function card(g: G, b: Box, full: boolean): Box {
  pill(g, b, full ? '#fffaf2' : pal(g).cream, 0.08)
  return { x: b.x + b.w * 0.07, y: b.y + b.h * 0.1, w: b.w * 0.86, h: b.h * 0.8 }
}
const title = (g: G, b: Box, s: string): number => {
  const size = fit(g.c, s, fo(pal(g), s), Math.min(g.S * 0.05, b.h * 0.14), b.w)
  T(g, s, b.x, b.y + size * 0.5, size, pal(g).ink, { align: 'left' })
  return size * 1.5
}
const MG: Record<string, MgFn> = {
  tenmin: (g, b0, d, full) => {
    const p = pal(g)
    const [mins = '10', lab = '每天想点子'] = d
    const b = card(g, fitIn(b0, 1.8), full)
    const r = Math.min(b.h * 0.42, b.w * 0.22)
    const x = b.x + r * 1.1
    const y = cy(b)
    ringArc(g, x, y, r, grow(g, 0.1, 1.5), p.orange, r * 0.16)
    T(g, mins, x, y - r * 0.08, r * 0.7, p.ink, { font: p.num })
    T(g, '分钟', x, y + r * 0.45, r * 0.2, alpha(p.ink, 0.6))
    T(g, lab, b.x + r * 2.6, y - r * 0.2, fit(g.c, lab, fo(p, lab), r * 0.35, b.w - r * 2.7), p.ink, { align: 'left' })
    const k = grow(g, 0.6, 0.3)
    pill(g, { x: b.x + r * 2.6, y: y + r * 0.2, w: r * 1.6 * k, h: r * 0.4 }, p.green)
    T(g, '每天', b.x + r * 3.4, y + r * 0.4, r * 0.22, p.cream, { a: k })
  },
  ideas10: (g, b0, d, full) => {
    const p = pal(g)
    const [n0 = '10', lab = '个点子 / 天'] = d
    const b = card(g, fitIn(b0, 1.9), full)
    const n = Math.max(1, Math.min(12, numOf(n0)))
    const cols = Math.ceil(n / 2)
    const cw = b.w / cols
    const ch = b.h * 0.3
    for (let i = 0; i < n; i += 1) {
      const k = bounce(g, i * 0.08, 0.3)
      const bb = { x: b.x + cw * (i % cols) + 4, y: b.y + (ch + 6) * Math.floor(i / cols), w: cw - 8, h: ch }
      g.c.save()
      A.scaleXY(g.c, bb, k, k)
      pill(g, bb, i % 3 === 0 ? p.orange : '#fff2a8', 0.15)
      T(g, String(i + 1), cx(bb), cy(bb), ch * 0.4, i % 3 === 0 ? p.cream : p.ink, { font: p.num })
      g.c.restore()
    }
    T(g, `${n0} ${lab}`, cx(b), b.y + b.h * 0.86, fit(g.c, `${n0} ${lab}`, p.head, b.h * 0.12, b.w), p.ink)
  },
  funnel: (g, b0, d, full) => {
    const p = pal(g)
    const [top0, bot0] = [kv(d[0] ?? '一年:3650'), kv(d[1] ?? '爆款潜力:36')]
    const lab = d[2] ?? ''
    const b = card(g, fitIn(b0, 1.4), full)
    const k = grow(g, 0, 0.6)
    const tw = b.w * 0.9
    const bw = b.w * 0.25
    const y0 = b.y + b.h * 0.12
    const y1 = b.y + b.h * 0.72
    g.c.save()
    g.c.fillStyle = alpha(p.orange, 0.85)
    g.c.beginPath()
    g.c.moveTo(cx(b) - tw / 2, y0)
    g.c.lineTo(cx(b) + tw / 2, y0)
    g.c.lineTo(cx(b) + bw / 2, lerp(y0, y1, k))
    g.c.lineTo(cx(b) - bw / 2, lerp(y0, y1, k))
    g.c.closePath()
    g.c.fill()
    g.c.restore()
    T(g, countText(top0[1], k), cx(b), y0 + b.h * 0.12, b.h * 0.14, p.cream, { font: p.num })
    T(g, top0[0], cx(b), y0 + b.h * 0.24, b.h * 0.06, p.cream)
    const kk = bounce(g, 0.6, 0.35)
    pill(g, { x: cx(b) - bw * 0.8 * kk, y: y1 + b.h * 0.02, w: bw * 1.6 * kk, h: b.h * 0.17 }, p.green)
    T(g, `${bot0[1]} ${bot0[0]}`, cx(b), y1 + b.h * 0.105, fit(g.c, `${bot0[1]} ${bot0[0]}`, p.head, b.h * 0.07, bw * 1.5), p.cream, { a: clamp(kk) })
    if (lab) T(g, lab, cx(b), b.y + b.h * 0.98, fit(g.c, lab, p.head, b.h * 0.05, b.w), alpha(p.ink, 0.6))
  },
  mirror: (g, b0, d, full) => {
    const p = pal(g)
    const xs = items(d, 0).slice(0, 4)
    const b = card(g, b0, full)
    const n = Math.max(1, xs.length)
    const pw = Math.min(b.w / n - g.S * 0.02, b.h * 0.55)
    const ph = pw * 1.8
    xs.forEach((s, i) => {
      const k = bounce(g, i * 0.15, 0.35)
      const x = b.x + (b.w / n) * (i + 0.5)
      const bb = { x: x - pw / 2, y: cy(b) - ph / 2 + (1 - clamp(k)) * ph * 0.3, w: pw, h: Math.min(ph, b.h * 0.92) }
      pill(g, bb, p.ink, 0.12)
      const scr = { x: bb.x + pw * 0.07, y: bb.y + pw * 0.12, w: pw * 0.86, h: bb.h - pw * 0.24 }
      pill(g, scr, [p.orange, p.green, p.sky, '#f6c' as string][i % 4] as string, 0.06)
      for (let j = 0; j < 3; j += 1) pill(g, { x: scr.x + scr.w * 0.1, y: scr.y + scr.h * (0.3 + j * 0.22), w: scr.w * 0.8, h: scr.h * 0.14 }, alpha(p.cream, 0.85), 0.2)
      T(g, s, cx(scr), scr.y + scr.h * 0.13, fit(g.c, s, fo(p, s), scr.h * 0.08, scr.w * 0.9), p.cream)
    })
  },
  habits7: (g, b0, d, full) => {
    const p = pal(g)
    const xs = items(d, 0).slice(0, 7)
    const b = card(g, fitIn(b0, 1.3), full)
    const rh = Math.min(b.h / Math.max(1, xs.length), g.S * 0.075)
    xs.forEach((s, i) => {
      const y = b.y + rh * (i + 0.5)
      const k = grow(g, 0.15 + i * 0.25, 0.3)
      pill(g, { x: b.x, y: y - rh * 0.4, w: rh * 0.8, h: rh * 0.8 }, k >= 1 ? p.green : alpha(p.ink, 0.1), 0.5)
      if (k >= 1) check(g, b.x + rh * 0.4, y, rh * 0.5, 1, p.cream)
      else T(g, String(i + 1), b.x + rh * 0.4, y, rh * 0.4, p.ink, { font: p.num })
      T(g, s, b.x + rh, y, fit(g.c, s, fo(p, s), rh * 0.42, b.w - rh * 1.1), p.ink, { align: 'left', a: 0.4 + 0.6 * k })
    })
  },
  streak: (g, b0, d, full) => {
    const p = pal(g)
    const [n0 = '21', lab = '天连续'] = d
    const b = card(g, fitIn(b0, 1.5), full)
    const top = b.y + title(g, b, `${n0} ${lab}`)
    const cols = 7
    const rows = 4
    const cw = b.w / cols
    const ch = Math.min((b.y + b.h - top) / rows, cw)
    const done = Math.floor(Math.min(cols * rows, numOf(n0)) * grow(g, 0.2, 1.4))
    for (let i = 0; i < cols * rows; i += 1) {
      const bb = { x: b.x + cw * (i % cols) + 3, y: top + ch * Math.floor(i / cols) + 3, w: cw - 6, h: ch - 6 }
      pill(g, bb, i < done ? p.orange : alpha(p.ink, 0.07), 0.25)
      if (i < done) check(g, cx(bb), cy(bb), Math.min(bb.w, bb.h) * 0.5, 1, p.cream)
    }
  },
  subs100k: (g, b0, d, full) => {
    const p = pal(g)
    const [v0 = '100000', lab = '关注'] = d
    const b = card(g, fitIn(b0, 2.4), full)
    const target = numOf(v0) || 100000
    const k = grow(g, 0.1, 1.6)
    const cur = Math.round(target * k)
    T(g, cur >= 10000 ? `${(cur / 10000).toFixed(cur >= 100000 ? 0 : 1)} 万` : String(cur), b.x, b.y + b.h * 0.3, b.h * 0.3, p.ink, { align: 'left', font: p.num })
    T(g, lab, b.x + b.w, b.y + b.h * 0.3, b.h * 0.14, alpha(p.ink, 0.6), { align: 'right' })
    const bar = { x: b.x, y: b.y + b.h * 0.62, w: b.w, h: b.h * 0.18 }
    pill(g, bar, alpha(p.ink, 0.08))
    pill(g, { x: bar.x + 4, y: bar.y + 4, w: Math.max(bar.h - 8, (bar.w - 8) * k), h: bar.h - 8 }, p.green)
    if (k >= 1) {
      const kk = bounce(g, 1.7, 0.3)
      pill(g, { x: bar.x + bar.w - b.h * 0.6 * kk, y: bar.y - b.h * 0.35, w: b.h * 0.6 * kk, h: b.h * 0.28 }, p.orange)
      T(g, '达成', bar.x + bar.w - b.h * 0.3, bar.y - b.h * 0.21, b.h * 0.12, p.cream, { a: clamp(kk) })
    }
  },
  ringprog: (g, b0, d) => {
    const p = pal(g)
    const [pct = '70', lab = ''] = d
    const r = Math.min(b0.w, b0.h) * 0.32
    pill(g, { x: cx(b0) - r * 1.25, y: cy(b0) - r * 1.25, w: r * 2.5, h: r * 2.5 }, p.cream, 0.5)
    ringArc(g, cx(b0), cy(b0), r, (numOf(pct) / 100) * grow(g, 0.1, 1), p.orange, r * 0.2)
    T(g, `${Math.round(numOf(pct) * grow(g, 0.1, 1))}%`, cx(b0), cy(b0) - (lab ? r * 0.12 : 0), r * 0.5, p.ink, { font: p.num })
    if (lab) T(g, lab, cx(b0), cy(b0) + r * 0.4, fit(g.c, lab, fo(p, lab), r * 0.2, r * 1.5), alpha(p.ink, 0.6))
  },
  notes: (g, b0, d, full) => {
    const p = pal(g)
    const [t1 = '点子', ...rest] = d
    const h = Math.min(b0.h, b0.w * 1.1)
    const w = h * 0.56
    const b = { x: cx(b0) - w / 2, y: cy(b0) - h / 2, w, h }
    pill(g, b, p.ink, 0.12)
    const scr = { x: b.x + w * 0.06, y: b.y + w * 0.1, w: w * 0.88, h: h - w * 0.2 }
    pill(g, scr, '#fffbe8', 0.06)
    T(g, t1, scr.x + scr.w * 0.08, scr.y + scr.h * 0.08, scr.h * 0.06, p.orange, { align: 'left' })
    rest.slice(0, 8).forEach((s, i) => {
      const k = grow(g, 0.2 + i * 0.25, 0.25)
      const y = scr.y + scr.h * (0.18 + i * 0.09)
      g.c.fillStyle = p.orange
      g.c.beginPath()
      g.c.arc(scr.x + scr.w * 0.1, y, scr.h * 0.012, 0, Math.PI * 2)
      g.c.fill()
      T(g, reveal(s, k), scr.x + scr.w * 0.16, y, fit(g.c, s, fo(p, s), scr.h * 0.045, scr.w * 0.78), p.ink, { align: 'left' })
    })
    void full
  },
  top1: (g, b0, d) => {
    const p = pal(g)
    const [pct = '1%', lab = '顶尖创作者'] = d
    const r = Math.min(b0.w, b0.h) * 0.3 * bounce(g, 0, 0.4)
    const x = cx(b0)
    const y = cy(b0) - Math.abs(r) * 0.15
    g.c.save()
    g.c.translate(x, y)
    g.c.rotate(Math.sin(g.t * 1.4) * 0.05)
    g.c.fillStyle = p.green
    for (const sx of [-1, 1]) {
      g.c.beginPath()
      g.c.moveTo(sx * r * 0.3, r * 0.6)
      g.c.lineTo(sx * r * 0.55, r * 1.45)
      g.c.lineTo(sx * r * 0.15, r * 1.2)
      g.c.lineTo(0, r * 0.7)
      g.c.fill()
    }
    g.c.fillStyle = p.orange
    g.c.beginPath()
    for (let i = 0; i < 16; i += 1) {
      const a = (i / 16) * Math.PI * 2
      const rr = i % 2 ? Math.abs(r) : Math.abs(r) * 0.86
      g.c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr)
    }
    g.c.closePath()
    g.c.fill()
    T(g, `前 ${pct}`, 0, 0, fit(g.c, `前 ${pct}`, p.head, Math.abs(r) * 0.42, Math.abs(r) * 1.5), p.cream)
    g.c.restore()
    if (lab) OUT(g, lab, x, y + Math.abs(r) * 1.75, fit(g.c, lab, fo(p, lab), Math.abs(r) * 0.3, b0.w), p.cream)
  },
  compound: (g, b0, d, full) => {
    const p = pal(g)
    const [t1 = '每天 1% 的累积', lab = ''] = d
    const b = card(g, fitIn(b0, 1.7), full)
    const top = b.y + title(g, b, t1)
    const pl = { x: b.x, y: top, w: b.w, h: b.y + b.h - top - b.h * 0.06 }
    const k = grow(g, 0.2, 1.4)
    g.c.save()
    g.c.strokeStyle = p.orange
    g.c.lineWidth = g.S * 0.008
    g.c.lineCap = 'round'
    g.c.beginPath()
    for (let i = 0; i <= 50 * k; i += 1) {
      const x = i / 50
      const y = (Math.exp(x * 3) - 1) / (Math.exp(3) - 1)
      const px = pl.x + pl.w * x
      const py = pl.y + pl.h * (1 - y)
      if (i === 0) g.c.moveTo(px, py)
      else g.c.lineTo(px, py)
    }
    g.c.stroke()
    g.c.strokeStyle = alpha(p.ink, 0.3)
    g.c.setLineDash([g.S * 0.01, g.S * 0.01])
    g.c.beginPath()
    g.c.moveTo(pl.x, pl.y + pl.h)
    g.c.lineTo(pl.x + pl.w * k, pl.y + pl.h * (1 - 0.15 * k))
    g.c.stroke()
    g.c.restore()
    if (lab) T(g, lab, pl.x + pl.w, pl.y + pl.h + b.h * 0.04, b.h * 0.05, alpha(p.ink, 0.6), { align: 'right' })
  },
  phonefeed: (g, b0, d, full) => {
    const p = pal(g)
    const [lab = '推荐给你的', tip = ''] = d
    const b = card(g, b0, full)
    const h = b.h
    const w = h * 0.52
    const ph = { x: b.x, y: b.y, w, h }
    pill(g, ph, p.ink, 0.12)
    const scr = { x: ph.x + w * 0.06, y: ph.y + w * 0.1, w: w * 0.88, h: h - w * 0.2 }
    g.c.save()
    g.c.beginPath()
    g.c.roundRect(scr.x, scr.y, scr.w, scr.h, w * 0.05)
    g.c.clip()
    g.c.fillStyle = '#fffaf2'
    g.c.fillRect(scr.x, scr.y, scr.w, scr.h)
    const off = (g.lt * scr.h * 0.12) % (scr.h * 0.34)
    for (let i = -1; i < 4; i += 1) {
      const y = scr.y + scr.h * 0.34 * i - off + 6
      pill(g, { x: scr.x + 6, y, w: scr.w - 12, h: scr.h * 0.2 }, [p.orange, p.sky, p.green][((i % 3) + 3) % 3] as string, 0.1)
      pill(g, { x: scr.x + 6, y: y + scr.h * 0.22, w: (scr.w - 12) * 0.8, h: scr.h * 0.04 }, alpha(p.ink, 0.2))
    }
    g.c.restore()
    T(g, lab, ph.x + w * 1.15, b.y + b.h * 0.35, fit(g.c, lab, fo(p, lab), b.h * 0.1, b.w - w * 1.2), p.ink, { align: 'left' })
    if (tip) T(g, tip, ph.x + w * 1.15, b.y + b.h * 0.5, fit(g.c, tip, fo(p, tip), b.h * 0.06, b.w - w * 1.2), alpha(p.ink, 0.6), { align: 'left' })
  },
  counter: (g, b0, d) => {
    const p = pal(g)
    const [v0 = '10', lab = ''] = d
    const size = fit(g.c, v0, p.num, Math.min(b0.h * 0.6, g.S * 0.26), b0.w * 0.85)
    OUT(g, countText(v0, grow(g, 0, 0.9)), cx(b0), cy(b0) - size * 0.1, size * bounce(g, 0, 0.35), p.orange, { font: p.num })
    if (lab) {
      const ls = fit(g.c, lab, fo(p, lab), size * 0.22, b0.w * 0.8)
      const lw = measure(g.c, lab, fo(p, lab), ls) + ls * 1.2
      pill(g, { x: cx(b0) - lw / 2, y: cy(b0) + size * 0.42, w: lw, h: ls * 1.6 }, p.cream)
      T(g, lab, cx(b0), cy(b0) + size * 0.42 + ls * 0.8, ls)
    }
  },
  checklist: (g, b0, d, full) => MG.habits7?.(g, b0, d, full),
  vs: (g, b0, d, full) => {
    const p = pal(g)
    const [l, r] = [kv(d[0] ?? ''), kv(d[1] ?? '')]
    const b = fitIn(b0, 2)
    const w = b.w * 0.47
    ;[[l, p.cream, p.ink, '之前'], [r, p.orange, p.cream, '之后']].forEach(([[t1, t2], fill, ink, tagS], i) => {
      const k = bounce(g, (i as number) * 0.2, 0.35)
      const bb = { x: (i as number) ? b.x + b.w - w : b.x, y: b.y, w, h: b.h }
      g.c.save()
      A.scaleXY(g.c, bb, k, k)
      pill(g, bb, fill as string, 0.1)
      T(g, tagS as string, bb.x + bb.w * 0.1, bb.y + bb.h * 0.15, bb.h * 0.08, alpha(ink as string, 0.7), { align: 'left' })
      T(g, t1 as string, cx(bb), bb.y + bb.h * 0.45, fit(g.c, t1 as string, fo(p, t1 as string), bb.h * 0.16, bb.w * 0.84), ink as string)
      T(g, t2 as string, cx(bb), bb.y + bb.h * 0.72, fit(g.c, t2 as string, fo(p, t2 as string), bb.h * 0.09, bb.w * 0.84), alpha(ink as string, 0.75))
      g.c.restore()
    })
    void full
  },
  quote: (g, b0, d, full) => {
    const p = pal(g)
    const [q = '', who = ''] = d
    const b = fitIn(b0, 2)
    g.c.save()
    A.rotate(g.c, b, -0.02)
    pill(g, b, '#fff2a8', 0.06)
    T(g, '“', b.x + b.h * 0.12, b.y + b.h * 0.22, b.h * 0.35, p.orange, { font: p.num })
    T(g, reveal(q, grow(g, 0.1, 0.6)), cx(b), cy(b), fit(g.c, q, fo(p, q), b.h * 0.18, b.w * 0.84), p.ink)
    if (who) T(g, `— ${who}`, b.x + b.w * 0.92, b.y + b.h * 0.85, b.h * 0.07, alpha(p.ink, 0.6), { align: 'right' })
    g.c.restore()
    void full
  },
  steps: (g, b0, d, full) => {
    const p = pal(g)
    const xs = items(d, 0).slice(0, 4)
    const n = Math.max(1, xs.length)
    const b = fitIn(b0, n * 1.1)
    const cw = b.w / n
    xs.forEach((s, i) => {
      const k = bounce(g, i * 0.25, 0.35)
      const bb = { x: b.x + cw * i + 6, y: b.y + b.h * 0.15, w: cw - 12, h: b.h * 0.7 }
      g.c.save()
      A.scaleXY(g.c, bb, k, k, 0.5, 1)
      pill(g, bb, i === n - 1 ? p.orange : p.cream, 0.12)
      pill(g, { x: cx(bb) - bb.w * 0.18, y: bb.y - bb.w * 0.18, w: bb.w * 0.36, h: bb.w * 0.36 }, p.green, 0.5)
      T(g, String(i + 1), cx(bb), bb.y, bb.w * 0.2, p.cream, { font: p.num })
      T(g, s, cx(bb), cy(bb) + bb.h * 0.08, fit(g.c, s, fo(p, s), bb.h * 0.14, bb.w * 0.86), i === n - 1 ? p.cream : p.ink)
      g.c.restore()
    })
    void full
  },
  timer: (g, b0, d) => {
    const p = pal(g)
    const [sec = '10', lab = ''] = d
    const r = Math.min(b0.w, b0.h) * 0.3
    const total = Math.max(1, numOf(sec))
    const left = Math.max(0, total - g.lt)
    pill(g, { x: cx(b0) - r * 1.25, y: cy(b0) - r * 1.25, w: r * 2.5, h: r * 2.5 }, p.cream, 0.5)
    ringArc(g, cx(b0), cy(b0), r, left / total, p.green, r * 0.2)
    T(g, String(Math.ceil(left)), cx(b0), cy(b0), r * 0.75, p.ink, { font: p.num })
    if (lab) OUT(g, lab, cx(b0), cy(b0) + r * 1.55, fit(g.c, lab, fo(p, lab), r * 0.26, b0.w), p.cream)
  },
  bars: (g, b0, d, full) => {
    const p = pal(g)
    const [t1 = '', ...rest] = d
    const xs = rest.map(kv)
    const b = card(g, fitIn(b0, 1.6), full)
    const top = b.y + (t1 ? title(g, b, t1) : 0)
    const max = Math.max(...xs.map(([, v0]) => numOf(v0)), 1)
    const n = Math.max(1, xs.length)
    const cw = b.w / n
    const baseY = b.y + b.h - b.h * 0.1
    xs.forEach(([n0, v0], i) => {
      const k = grow(g, 0.2 + i * 0.1, 0.7)
      const h = (baseY - top - b.h * 0.08) * (numOf(v0) / max) * k
      pill(g, { x: b.x + cw * i + cw * 0.18, y: baseY - h, w: cw * 0.64, h: Math.max(cw * 0.2, h) }, i === n - 1 ? p.orange : p.green, 0.3)
      T(g, countText(v0, k), b.x + cw * (i + 0.5), baseY - h - b.h * 0.05, b.h * 0.06, p.ink, { font: p.num })
      T(g, n0, b.x + cw * (i + 0.5), baseY + b.h * 0.05, fit(g.c, n0, fo(p, n0), b.h * 0.05, cw * 0.9), alpha(p.ink, 0.65))
    })
  },
  pie: (g, b0, d) => MG.ringprog?.(g, b0, [d[1] ?? '50', d[0] ?? ''], false),
  routine: (g, b0, d, full) => {
    const p = pal(g)
    const xs = items(d, 0).map(kv).slice(0, 6)
    const b = card(g, b0, full)
    const rh = b.h / Math.max(1, xs.length)
    xs.forEach(([tm, ev], i) => {
      const k = grow(g, i * 0.18, 0.3)
      const y = b.y + rh * i
      T(g, tm, b.x, y + rh / 2, rh * 0.34, alpha(p.ink, 0.65), { align: 'left', font: p.num })
      pill(g, { x: b.x + b.w * 0.22, y: y + rh * 0.12, w: b.w * 0.78 * k, h: rh * 0.76 }, [p.orange, p.green, p.sky][i % 3] as string, 0.25)
      if (k > 0.8) T(g, ev, b.x + b.w * 0.25, y + rh / 2, fit(g.c, ev, fo(p, ev), rh * 0.36, b.w * 0.7), p.cream, { align: 'left' })
    })
  }
}

// ── 入场动画（20）────────────────────────────────────────────────────

const AN: Record<string, AnimFn> = {
  bounce: (c, _b, p, S) => {
    const q = clamp(p)
    c.translate(0, -Math.abs(Math.sin(q * Math.PI * 2)) * (1 - q) * S * 0.06)
    A.fade(c, p * 4)
    return 1
  },
  pop: (c, b, p) => (A.scale(c, b, p, 0.3, Ez.back), A.fade(c, p * 3), 1),
  rise: (c, _b, p, S) => (A.move(c, p, 0, S * 0.06, Ez.back), A.fade(c, p * 3), 1),
  drop: (c, _b, p, S) => (A.move(c, p, 0, -S * 0.08, Ez.back), A.fade(c, p * 3), 1),
  slidel: (c, b, p) => (A.move(c, p, -b.w * 0.35, 0, Ez.back), A.fade(c, p * 3), 1),
  slider: (c, b, p) => (A.move(c, p, b.w * 0.35, 0, Ez.back), A.fade(c, p * 3), 1),
  spring: (c, b, p) => (A.scale(c, b, 1, 1), A.scaleXY(c, b, spring(p), spring(p)), 1),
  squash: (c, b, p) => {
    const q = clamp(p)
    A.scaleXY(c, b, 1 + Math.sin(q * Math.PI) * 0.2, 1 - Math.sin(q * Math.PI) * 0.2, 0.5, 1)
    A.fade(c, p * 4)
    return 1
  },
  wobble: (c, b, p) => (A.rotate(c, b, Math.sin(clamp(p) * Math.PI * 4) * (1 - clamp(p)) * 0.12), A.fade(c, p * 3), 1),
  roll: (c, b, p, S) => (A.move(c, p, -S * 0.2, 0), A.rotate(c, b, -(1 - Ez.out3(p)) * Math.PI), A.fade(c, p * 3), 1),
  fade: (c, _b, p) => (A.fade(c, p), 1),
  check: (c, _b, p) => (A.fade(c, clamp((p - 0.3) / 0.4)), clamp((p - 0.3) / 0.7)),
  fill: (c, b, p) => (A.clip(c, b, Ez.io3(p), 'u'), 1),
  grow: (c, b, p) => (A.scale(c, b, p, 0, Ez.out3, 0.5, 1), 1),
  flip: (c, b, p) => (A.scaleXY(c, b, Math.max(0.02, Ez.back(p)), 1), 1),
  swing: (c, b, p) => (A.rotate(c, b, Math.sin((1 - clamp(p)) * Math.PI * 1.5) * (1 - clamp(p)) * 0.4, 0.5, 0), A.fade(c, p * 3), 1),
  zoom: (c, b, p) => (A.scale(c, b, p, 0.6), A.fade(c, p * 2), 1),
  wipe: (c, b, p) => (A.clip(c, b, Ez.io3(p), 'l'), 1),
  tick: (c, _b, p) => (A.fade(c, p * 4), Math.floor(clamp(p) * 6) / 6),
  jelly: (c, b, p) => {
    const q = clamp(p)
    const w = Math.sin(q * Math.PI * 3) * (1 - q) * 0.25
    A.scaleXY(c, b, 1 + w, 1 - w)
    A.fade(c, p * 4)
    return 1
  }
}

// ── 全屏底、主画面调子 ───────────────────────────────────────────────

function fullBg(e: Env): void {
  const p = pal(e)
  const c = e.c
  c.fillStyle = p.cream
  c.fillRect(0, 0, e.W, e.H)
  c.save()
  c.fillStyle = alpha(p.orange, 0.1)
  const r = e.S * 0.02
  for (let y = r * 3; y < e.H; y += r * 6) for (let x = r * 3 + ((y / (r * 6)) % 2) * r * 3; x < e.W; x += r * 6) {
    c.beginPath()
    c.arc(x, y, r * 0.6, 0, Math.PI * 2)
    c.fill()
  }
  c.restore()
}
function hostTone(e: Env): void {
  const p = pal(e)
  if (p.warm <= 0) return
  const c = e.c
  c.save()
  c.globalCompositeOperation = 'soft-light'
  c.globalAlpha = Math.min(1, p.warm * 0.8)
  c.fillStyle = '#ffb066'
  c.fillRect(0, 0, e.W, e.H)
  c.restore()
}
function brollCaption(g: G, s: string): void {
  if (!s) return
  const p = pal(g)
  const size = fit(g.c, s, fo(p, s), g.S * 0.042, g.W * 0.5)
  const w = measure(g.c, s, fo(p, s), size) + size * 2.4
  const bb = { x: g.W * 0.04, y: g.H * 0.05, w, h: size * 1.7 }
  g.c.save()
  A.scaleXY(g.c, bb, bounce(g, 0.1, 0.3), bounce(g, 0.1, 0.3), 0, 0.5)
  pill(g, bb, p.cream)
  pill(g, { x: bb.x + size * 0.3, y: bb.y + size * 0.3, w: size * 1.1, h: size * 1.1 }, p.green, 0.5)
  check(g, bb.x + size * 0.85, cy(bb), size * 0.7, 1, p.cream)
  T(g, s, bb.x + size * 1.8, cy(bb), size, p.ink, { align: 'left' })
  g.c.restore()
}

/** 句子拆到头两边时用的素字：只有这一风格的大字（字体、颜色、描边 / 阴影），不画色块、框、圆点这些装饰 */
const plain: KwFn = (g, b, ws) => {
  const p = pal(g)
  const s = jw(ws)
  const size = fit(g.c, s, fo(p, s), Math.min(g.S * 0.3, b.h), b.w * 0.96)
  OUT(g, s, cx(b), b.y + b.h - size * 0.45, size, p.cream, { a: grow(g, 0, 0.15) })
}

export const HABIT: E2tStyleMod = {
  number: 28,
  params: P,
  palette: (v) => palette(v) as unknown as Record<string, string | number | boolean>,
  sub: { font: 'douyin', color: '#ffffff', stroke: '#2b2622' },
  kws: KW,
  plain,
  subs: SUBS,
  mgs: MG,
  anims: AN,
  fullBg,
  hostTone,
  brollCaption,
  whipTint: '#ff8a2a',
  thumbPlan: '0.2 K pill 每天十分钟'
}
