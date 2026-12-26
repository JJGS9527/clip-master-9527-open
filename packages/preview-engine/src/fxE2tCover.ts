/**
 * 人像排版 风格27「封面工坊」：海报色块（正红 / 钴蓝 / 白 / 黑），巨号窄粗字、裁切标记、半调网点、套印错位、斜贴卡片。
 * 关键词像封面大字压在人后，或像价签、红圈、排行贴在头侧；MG 是封面、电视首页、遥控器、A/B 测试。
 */
import { alpha, clamp, countText, cx, cy, Ez, items, kv, lerp, measure, numOf, txt, type Box } from './fxE10HalfKit'
import { A, chunks, clean, fit, reveal, runLine, splitKey, typed } from './fxE2tKit'
import type { AnimFn, E2tStyleMod, Env, G, KwFn, MgFn, SubFn } from './fxE2tTypes'
import { boolParam, numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'
import { effectFontOptions } from './effectFonts'

const fonts = effectFontOptions()
const col = (key: string, label: string, def: string): MotionParamDef => ({ key, label, type: 'color', group: 'look', default: def })
const P: MotionParamDef[] = [
  col('red', '海报红', '#e8262c'), col('blue', '钴蓝', '#1f4fff'), col('white', '纸白', '#ffffff'), col('black', '印刷黑', '#121212'), col('cream', '底纸', '#f3eee3'),
  { key: 'headFont', label: '中文大字字体', type: 'select', group: 'look', default: 'heavy', options: fonts.map(([value, label]) => ({ value, label })) },
  { key: 'numFont', label: '数字 / 英文字体', type: 'select', group: 'look', default: 'anton', options: fonts.map(([value, label]) => ({ value, label })) },
  { key: 'dots', label: '半调网点大小', type: 'range', group: 'look', default: 1, min: 0, max: 2.5, step: 0.05 },
  { key: 'misreg', label: '套印错位距离', type: 'range', group: 'look', default: 1, min: 0, max: 3, step: 0.05 },
  { key: 'marks', label: '裁切标记', type: 'toggle', group: 'look', default: true },
  { key: 'contrast', label: '主画面海报对比', type: 'range', group: 'look', default: 0.5, min: 0, max: 1.5, step: 0.05 }
]
type Pal = { red: string; blue: string; white: string; black: string; cream: string; head: string; num: string; dots: number; mis: number; marks: boolean; con: number }
function palette(v: MotionValues): Pal {
  const s = (k: string, d: string): string => strParam(v, k, d) || d
  return {
    red: s('red', '#e8262c'), blue: s('blue', '#1f4fff'), white: s('white', '#ffffff'), black: s('black', '#121212'), cream: s('cream', '#f3eee3'),
    head: s('headFont', 'heavy'), num: s('numFont', 'anton'), dots: numParam(v, 'dots', 1), mis: numParam(v, 'misreg', 1), marks: boolParam(v, 'marks', true), con: numParam(v, 'contrast', 0.5)
  }
}
const pal = (e: Env): Pal => e.p as unknown as Pal
const grow = (g: G, d: number, dur: number): number => Ez.out3(clamp((g.lt - d) / dur))
const jw = (ws: string[]): string => ws.join('')
// The outer animation works in the final measured screen rectangle. Reserve
// top clearance here, independent of the stamp's own radial expansion.
export function coverSlamStart(b: Pick<Box,'y'|'h'>, shortSide:number, max:number) {
  return Math.max(1,Math.min(max,1 + 2*(b.y - shortSide*.043)/Math.max(b.h,1)))
}
let badgeSegmenter: Intl.Segmenter | undefined
// Long Chinese phrases should use the middle two chords of the seal. Never
// split a Latin identifier or a number to make the seal look fuller.
export function coverBadgeLines(s: string): string[] {
  if (s.length < 5 || !/^[\u3400-\u9fff]+$/.test(s) || typeof Intl.Segmenter !== 'function') return [s]
  badgeSegmenter ??= new Intl.Segmenter('zh', {granularity:'word'})
  const cuts = Array.from(badgeSegmenter.segment(s), w => w.index)
    .filter(i => i >= 2 && i <= s.length - 2 && Math.max(i,s.length-i)<=Math.ceil(s.length*.68))
    .sort((a,b) => Math.abs(2*a-s.length)-Math.abs(2*b-s.length) || b-a)
  const at = cuts[0]
  return at ? [s.slice(0,at),s.slice(at)] : [s]
}
const isNum = (s: string): boolean => /^[\d\s.,%$¥+\-×x/]+$/.test(s)
const fontOf = (p: Pal, s: string): string => (isNum(s) ? p.num : p.head)

/** 套印字：错位的红 / 蓝两层 + 主色一层 */
function print(g: Env, s: string, x: number, y: number, size: number, color: string, o: { align?: CanvasTextAlign; font?: string; a?: number; ghost?: boolean } = {}): number {
  const p = pal(g)
  const font = o.font ?? fontOf(p, s)
  const d = g.S * 0.004 * p.mis
  if (o.ghost !== false && d > 0) {
    txt(g.c, s, x - d, y - d * 0.6, font, size, alpha(p.blue, 0.8), { align: o.align, alpha: o.a })
    txt(g.c, s, x + d, y + d * 0.6, font, size, alpha(p.red, 0.8), { align: o.align, alpha: o.a })
  }
  return txt(g.c, s, x, y, font, size, color, { align: o.align, alpha: o.a })
}
function block(g: Env, b: Box, fill: string, rot = 0): void {
  const c = g.c
  c.save()
  if (rot) A.rotate(c, b, rot)
  c.fillStyle = fill
  c.fillRect(b.x, b.y, b.w, b.h)
  c.restore()
}
function marks(g: Env, b: Box, color: string): void {
  if (!pal(g).marks) return
  const c = g.c
  const L = g.S * 0.025
  const o = g.S * 0.008
  c.save()
  c.strokeStyle = color
  c.lineWidth = Math.max(1, g.S * 0.0016)
  for (const [x, y, sx, sy] of [[b.x, b.y, -1, -1], [b.x + b.w, b.y, 1, -1], [b.x, b.y + b.h, -1, 1], [b.x + b.w, b.y + b.h, 1, 1]] as const) {
    c.beginPath()
    c.moveTo(x + sx * o, y)
    c.lineTo(x + sx * (o + L), y)
    c.moveTo(x, y + sy * o)
    c.lineTo(x, y + sy * (o + L))
    c.stroke()
  }
  c.restore()
}
function halftone(g: Env, b: Box, color: string, k = 1, dir: 'diag' | 'down' = 'diag'): void {
  const p = pal(g)
  if (p.dots <= 0) return
  const c = g.c
  const step = g.S * 0.014 * p.dots
  c.save()
  c.beginPath()
  c.rect(b.x, b.y, b.w, b.h)
  c.clip()
  c.fillStyle = color
  for (let y = b.y; y < b.y + b.h; y += step) {
    for (let x = b.x + ((Math.round((y - b.y) / step) % 2) * step) / 2; x < b.x + b.w; x += step) {
      const t = dir === 'diag' ? ((x - b.x) / b.w + (y - b.y) / b.h) / 2 : (y - b.y) / b.h
      const r = step * 0.45 * clamp(t * 1.2) * k
      if (r < 0.4) continue
      c.beginPath()
      c.arc(x, y, r, 0, Math.PI * 2)
      c.fill()
    }
  }
  c.restore()
}
/** 斜贴卡片（2D 斜切 + 投影，不是 3D） */
function slant(g: Env, b: Box, fill: string, skew = -0.12): void {
  const c = g.c
  c.save()
  c.translate(cx(b), cy(b))
  c.transform(1, 0, skew, 1, 0, 0)
  c.shadowColor = 'rgba(0,0,0,0.35)'
  c.shadowBlur = g.S * 0.02
  c.shadowOffsetY = g.S * 0.01
  c.fillStyle = fill
  c.fillRect(-b.w / 2, -b.h / 2, b.w, b.h)
  c.restore()
}

// ── 关键词（20）────────────────────────────────────────────────────────

const KW: Record<string, KwFn> = {
  giant: (g, b, ws) => {
    const p = pal(g)
    const s = jw(ws)
    const size = fit(g.c, s, fontOf(p, s), Math.min(b.h * 0.95, g.S * 0.32), b.w * 0.96)
    const k = grow(g, 0, 0.25)
    const w = measure(g.c, s, fontOf(p, s), size)
    if (!s || k<=0) return
    g.c.save()
    g.c.globalAlpha *= k
    block(g, { x: cx(b) - (w * 0.55 + size * 0.2) * k, y: b.y + b.h - size * 0.98, w: (w * 1.1 + size * 0.4) * k, h: size * 0.86 }, p.red)
    print(g, s, cx(b), b.y + b.h - size * 0.53, size, p.white, { a: 1 })
    g.c.restore()
  },
  crop: (g, b, ws) => {
    const p = pal(g)
    const s = jw(ws)
    const size = fit(g.c, s, fontOf(p, s), Math.min(b.h * 0.7, g.S * 0.2), b.w * 0.8)
    const w = measure(g.c, s, fontOf(p, s), size)
    const bb = { x: cx(b) - w / 2 - size * 0.25, y: b.y + b.h - size * 1.2, w: w + size * 0.5, h: size * 1.05 }
    marks(g, bb, p.white)
    print(g, s, cx(bb), cy(bb), size, p.white, { a: grow(g, 0, 0.2) })
  },
  halftone: (g, b, ws) => {
    const p = pal(g)
    const s = jw(ws)
    const size = fit(g.c, s, fontOf(p, s), Math.min(b.h * 0.8, g.S * 0.24), b.w * 0.9)
    const w = measure(g.c, s, fontOf(p, s), size)
    const bb = { x: cx(b) - w / 2 - size * 0.3, y: b.y + b.h - size * 1.15, w: w + size * 0.6, h: size }
    block(g, bb, p.blue)
    halftone(g, bb, alpha(p.white, 0.4), grow(g, 0, 0.5))
    print(g, s, cx(bb), cy(bb), size * 0.9, p.white, { ghost: false })
  },
  badge: (g, b, ws) => {
    const p = pal(g)
    const s = jw(ws)
    const r = Math.min(b.h / 2.16, Math.min(b.h * .45, g.S * .16, b.w * .35) * Ez.back(grow(g, 0, .3)))
    if (r < 1) return
    const x = clamp(cx(b) + g.head.w * 0.9, b.x + r * 1.1, b.x + b.w - r * 1.1)
    const y = b.y + b.h - r * 1.1
    g.c.save()
    g.c.translate(x, y)
    g.c.rotate(-0.25 + Math.sin(g.t) * 0.03)
    g.c.beginPath()
    for (let i = 0; i < 48; i += 1) {
      const a = (i / 48) * Math.PI * 2
      const rr = i % 2 ? r : r * 0.92
      g.c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr)
    }
    g.c.closePath()
    g.c.fillStyle = p.red
    g.c.fill()
    const lines = coverBadgeLines(s)
    const font = fontOf(p,s)
    if (lines.length === 1) {
      txt(g.c, s, 0, 0, font, fit(g.c, s, font, r * .67, r * 1.64), p.white)
    } else {
      const size = Math.min(...lines.map(line=>fit(g.c, line, font, r * .52, r * 1.48)))
      lines.forEach((line,i)=>txt(g.c, line, 0, (i-.5)*size*1.11, font, size, p.white))
    }
    g.c.restore()
  },
  band: (g, b, ws) => {
    const p = pal(g)
    const s = jw(ws)
    const h = Math.min(b.h * 0.42, g.S * 0.12)
    // 色带横贯人后的区（区比画面窄时只在区里，不横穿脸）
    const wide = b.w > g.W * 0.7
    const bx = wide ? 0 : b.x
    const bw = wide ? g.W : b.w
    const bb = { x: bx, y: b.y + b.h - h * 1.05, w: bw, h }
    const k = Ez.io3(grow(g, 0, 0.4))
    block(g, { ...bb, w: bw * k }, p.blue, -0.02)
    print(g, s, bx + bw / 2, cy(bb), fit(g.c, s, fontOf(p, s), h * 0.72, bw * 0.9), p.white, { a: grow(g, 0.25, 0.2) })
  },
  stencil: (g, b, ws) => {
    const p = pal(g)
    const s = jw(ws)
    const size = fit(g.c, s, fontOf(p, s), Math.min(b.h * 0.7, g.S * 0.2), b.w * 0.82)
    const w = measure(g.c, s, fontOf(p, s), size)
    const bb = { x: cx(b) - w / 2 - size * 0.3, y: b.y + b.h - size * 1.2, w: (w + size * 0.6) * grow(g, 0, 0.3), h: size * 1.05 }
    const c = g.c
    const cv = document.createElement('canvas')
    cv.width = Math.max(1, Math.ceil(bb.w))
    cv.height = Math.max(1, Math.ceil(bb.h))
    const t = cv.getContext('2d') as CanvasRenderingContext2D
    t.fillStyle = p.white
    t.fillRect(0, 0, cv.width, cv.height)
    t.globalCompositeOperation = 'destination-out'
    txt(t, s, w / 2 + size * 0.3, bb.h / 2, fontOf(p, s), size, '#000')
    c.drawImage(cv, bb.x, bb.y)
  },
  cut: (g, b, ws) => {
    const p = pal(g)
    const s = jw(ws)
    const size = fit(g.c, s, fontOf(p, s), Math.min(b.h * 0.8, g.S * 0.22), b.w * 0.9)
    const y = b.y + b.h - size * 0.55
    const k = grow(g, 0, 0.3)
    const c = g.c
    c.save()
    c.beginPath()
    c.moveTo(b.x, y - size)
    c.lineTo(b.x + b.w, y - size)
    c.lineTo(b.x + b.w, y - size * 0.1)
    c.lineTo(b.x, y + size * 0.1)
    c.clip()
    c.translate(-(1 - k) * g.S * 0.06, 0)
    print(g, s, cx(b), y, size, p.white, { ghost: false })
    c.restore()
    c.save()
    c.beginPath()
    c.moveTo(b.x, y + size * 0.1)
    c.lineTo(b.x + b.w, y - size * 0.1)
    c.lineTo(b.x + b.w, y + size)
    c.lineTo(b.x, y + size)
    c.clip()
    c.translate((1 - k) * g.S * 0.06, 0)
    print(g, s, cx(b), y, size, p.red, { ghost: false })
    c.restore()
  },
  tilt3d: (g, b, ws) => {
    const p = pal(g)
    const s = jw(ws)
    const size = fit(g.c, s, fontOf(p, s), Math.min(b.h * 0.5, g.S * 0.13), b.w * 0.7)
    const w = measure(g.c, s, fontOf(p, s), size) + size * 1.2
    const bb = { x: cx(b) - w / 2, y: b.y + b.h - size * 1.7, w, h: size * 1.45 }
    const k = Ez.back(grow(g, 0, 0.35))
    g.c.save()
    A.scale(g.c, bb, k, 0.3, (x) => x)
    slant(g, bb, p.white, -0.18)
    g.c.translate(cx(bb), cy(bb))
    g.c.transform(1, 0, -0.18, 1, 0, 0)
    txt(g.c, s, 0, 0, fontOf(p, s), size, p.black)
    g.c.restore()
  },
  number: (g, b, ws) => {
    const p = pal(g)
    const [v0 = '', lab = ''] = ws
    const size = fit(g.c, v0, p.num, Math.min(b.h * 1.05, g.S * 0.36), b.w * 0.75)
    const y = b.y + b.h - size * 0.45
    print(g, countText(v0, grow(g, 0, 0.7)), cx(b), y, size, p.white, { font: p.num })
    if (lab) {
      const ls = fit(g.c, lab, p.head, size * 0.18, b.w * 0.3)
      const lw = measure(g.c, lab, p.head, ls) + ls
      const bx = cx(b) + measure(g.c, v0, p.num, size) / 2 - lw * 0.3
      block(g, { x: bx, y: y - size * 0.45, w: lw, h: ls * 1.5 }, p.red, 0.05)
      txt(g.c, lab, bx + lw / 2, y - size * 0.45 + ls * 0.75, p.head, ls, p.white)
    }
  },
  poster: (g, b, ws) => {
    const p = pal(g)
    const [a = '', c2 = ''] = ws.length > 1 ? ws : [ws[0] ?? '', '']
    const s1 = fit(g.c, a, fontOf(p, a), Math.min(b.h * 0.42, g.S * 0.11), b.w * 0.8)
    const s2 = c2 ? fit(g.c, c2, fontOf(p, c2), Math.min(b.h * 0.58, g.S * 0.2), b.w * 0.96) : 0
    const y2 = b.y + b.h - s2 * 0.5
    if (c2) {
      block(g, { x: b.x + b.w * 0.05, y: y2 - s2 * 0.45, w: b.w * 0.9 * grow(g, 0.1, 0.3), h: s2 * 0.9 }, p.blue)
      print(g, c2, cx(b), y2, s2, p.white)
    }
    block(g, { x: cx(b) - measure(g.c, a, fontOf(p, a), s1) / 2 - s1 * 0.3, y: y2 - s2 * 0.5 - s1 * 1.25, w: (measure(g.c, a, fontOf(p, a), s1) + s1 * 0.6) * grow(g, 0, 0.3), h: s1 * 1.15 }, p.red)
    txt(g.c, a, cx(b), y2 - s2 * 0.5 - s1 * 0.68, fontOf(p, a), s1, p.white, { alpha: grow(g, 0.15, 0.2) })
  },
  tag: (g, b, ws, side) => {
    const p = pal(g)
    const s = jw(ws)
    const size = fit(g.c, s, fontOf(p, s), g.S * 0.08, b.w * 0.7)
    const w = measure(g.c, s, fontOf(p, s), size) + size * 1.8
    const h = size * 1.6
    const x = side === 'L' ? b.x + b.w - w : b.x
    const y = g.head.y + g.head.h * 0.3
    const k = grow(g, 0, 0.3)
    g.c.save()
    A.rotate(g.c, { x, y, w, h }, (side === 'L' ? 1 : -1) * (0.08 + (1 - k) * 0.4), side === 'L' ? 1 : 0, 0)
    g.c.beginPath()
    g.c.moveTo(x + h * 0.4, y)
    g.c.lineTo(x + w, y)
    g.c.lineTo(x + w, y + h)
    g.c.lineTo(x + h * 0.4, y + h)
    g.c.lineTo(x, y + h / 2)
    g.c.closePath()
    g.c.fillStyle = p.red
    g.c.fill()
    g.c.fillStyle = p.white
    g.c.beginPath()
    g.c.arc(x + h * 0.4, y + h / 2, h * 0.1, 0, Math.PI * 2)
    g.c.fill()
    txt(g.c, s, x + h * 0.45 + (w - h * 0.45) / 2, y + h / 2, fontOf(p, s), size, p.white)
    g.c.restore()
  },
  stack: (g, b, ws, side) => {
    const p = pal(g)
    const rh = Math.min(b.h / Math.max(1, ws.length), g.S * 0.1)
    const top = cy(b) - (rh * ws.length) / 2
    ws.forEach((w, i) => {
      const k = Ez.io3(grow(g, i * 0.12, 0.3))
      const size = fit(g.c, w, fontOf(p, w), rh * 0.6, b.w * 0.85)
      const ww = (measure(g.c, w, fontOf(p, w), size) + size * 0.8) * k
      const x = side === 'L' ? b.x + b.w - ww : b.x
      block(g, { x, y: top + rh * i + rh * 0.08, w: ww, h: rh * 0.84 }, [p.red, p.blue, p.white, p.black][i % 4] as string)
      if (k > 0.8) txt(g.c, w, x + ww / 2, top + rh * (i + 0.5), fontOf(p, w), size, i % 4 === 2 ? p.black : p.white)
    })
  },
  arrow: (g, b, ws, side) => {
    const p = pal(g)
    const s = jw(ws)
    const size = fit(g.c, s, fontOf(p, s), g.S * 0.075, b.w * 0.85)
    const y = g.head.y + g.head.h * 0.5
    const k = grow(g, 0, 0.35)
    const len = b.w * 0.85 * k
    const dir = side === 'L' ? 1 : -1
    const x0 = side === 'L' ? b.x + b.w - len : b.x + len
    const x1 = side === 'L' ? b.x + b.w : b.x
    const h = size * 1.4
    g.c.save()
    g.c.fillStyle = p.red
    g.c.beginPath()
    g.c.moveTo(x0, y - h * 0.35)
    g.c.lineTo(x1 - dir * h * 0.6, y - h * 0.35)
    g.c.lineTo(x1 - dir * h * 0.6, y - h * 0.6)
    g.c.lineTo(x1, y)
    g.c.lineTo(x1 - dir * h * 0.6, y + h * 0.6)
    g.c.lineTo(x1 - dir * h * 0.6, y + h * 0.35)
    g.c.lineTo(x0, y + h * 0.35)
    g.c.closePath()
    g.c.fill()
    g.c.restore()
    if (k > 0.7) txt(g.c, s, (x0 + x1 - dir * h * 0.6) / 2, y, fontOf(p, s), size * 0.8, p.white)
  },
  circle: (g, b, ws, side) => {
    const p = pal(g)
    const s = jw(ws)
    const size = fit(g.c, s, fontOf(p, s), g.S * 0.075, b.w * 0.7)
    const x = side === 'L' ? b.x + b.w * 0.5 : b.x + b.w * 0.5
    const y = g.head.y + g.head.h * 0.4
    print(g, s, x, y, size, p.white)
    const w = measure(g.c, s, fontOf(p, s), size) * 0.7 + size
    const k = grow(g, 0.15, 0.45)
    g.c.save()
    g.c.strokeStyle = p.red
    g.c.lineWidth = g.S * 0.008
    g.c.lineCap = 'round'
    g.c.beginPath()
    g.c.ellipse(x, y, w, size * 0.95, -0.08, -0.4, -0.4 + Math.PI * 2.1 * k)
    g.c.stroke()
    g.c.restore()
  },
  ticket: (g, b, ws, side) => {
    const p = pal(g)
    const [a = '', c2 = ''] = ws
    const w = Math.min(b.w * 0.9, g.S * 0.4)
    const h = w * 0.42
    const x = side === 'L' ? b.x + b.w - w : b.x
    const y = cy(b) - h / 2
    const k = grow(g, 0, 0.3)
    g.c.save()
    g.c.translate((side === 'L' ? 1 : -1) * (1 - k) * w * 0.3, 0)
    A.rotate(g.c, { x, y, w, h }, (side === 'L' ? 1 : -1) * 0.05)
    g.c.fillStyle = p.cream
    g.c.fillRect(x, y, w, h)
    g.c.fillStyle = p.red
    g.c.fillRect(x, y, w * 0.28, h)
    g.c.setLineDash([g.S * 0.006, g.S * 0.006])
    g.c.strokeStyle = p.black
    g.c.beginPath()
    g.c.moveTo(x + w * 0.28, y + 4)
    g.c.lineTo(x + w * 0.28, y + h - 4)
    g.c.stroke()
    g.c.setLineDash([])
    txt(g.c, String((g.seed % 9) + 1).padStart(2, '0'), x + w * 0.14, y + h / 2, p.num, h * 0.45, p.white)
    txt(g.c, a, x + w * 0.64, y + h * 0.38, fontOf(p, a), fit(g.c, a, fontOf(p, a), h * 0.3, w * 0.66), p.black)
    if (c2) txt(g.c, c2, x + w * 0.64, y + h * 0.72, fontOf(p, c2), fit(g.c, c2, fontOf(p, c2), h * 0.18, w * 0.66), p.red)
    g.c.restore()
  },
  rank: (g, b, ws, side) => {
    const p = pal(g)
    const rh = Math.min(b.h / Math.max(1, ws.length), g.S * 0.09)
    const top = cy(b) - (rh * ws.length) / 2
    ws.forEach((w, i) => {
      const k = grow(g, i * 0.15, 0.25)
      const y = top + rh * (i + 0.5)
      const x = side === 'L' ? b.x + b.w * 0.05 : b.x
      g.c.save()
      g.c.globalAlpha *= k
      block(g, { x, y: y - rh * 0.4, w: rh * 0.8, h: rh * 0.8 }, i === 0 ? p.red : p.black)
      txt(g.c, String(i + 1), x + rh * 0.4, y, p.num, rh * 0.6, p.white)
      print(g, w, x + rh, y, fit(g.c, w, fontOf(p, w), rh * 0.5, b.w * 0.95 - rh), p.white, { align: 'left', ghost: i === 0 })
      g.c.restore()
    })
  },
  compare: (g, b, ws, side) => {
    const p = pal(g)
    const [a = '', c2 = ''] = ws
    const w = b.w * 0.44
    const h = Math.min(b.h * 0.5, w * 1.1)
    const x0 = side === 'L' ? b.x + b.w - w * 2 - g.S * 0.01 : b.x
    ;[[a, '前', p.white, p.black], [c2, '后', p.red, p.white]].forEach(([s, lab, fill, ink], i) => {
      const k = grow(g, i * 0.2, 0.3)
      const bb = { x: x0 + i * (w + g.S * 0.01), y: cy(b) - h / 2 + (1 - k) * h * 0.3, w, h }
      g.c.save()
      g.c.globalAlpha *= k
      block(g, bb, fill as string)
      txt(g.c, lab as string, bb.x + w * 0.15, bb.y + h * 0.15, p.head, h * 0.12, ink as string)
      txt(g.c, s as string, cx(bb), cy(bb) + h * 0.1, fontOf(p, s as string), fit(g.c, s as string, fontOf(p, s as string), h * 0.26, w * 0.86), ink as string)
      g.c.restore()
    })
  },
  checks: (g, b, ws, side) => {
    const p = pal(g)
    const rh = Math.min(b.h / Math.max(1, ws.length), g.S * 0.09)
    const top = cy(b) - (rh * ws.length) / 2
    ws.forEach((w0, i) => {
      const bad = /^[✗×x]/.test(w0)
      const w = w0.replace(/^[✓✗×x][:：]?\s*/, '')
      const k = grow(g, i * 0.2, 0.2)
      const y = top + rh * (i + 0.5)
      const x = side === 'L' ? b.x + b.w * 0.05 : b.x
      block(g, { x, y: y - rh * 0.35, w: rh * 0.7, h: rh * 0.7 }, bad ? p.black : p.red)
      txt(g.c, bad ? '✕' : '✓', x + rh * 0.35, y, p.head, rh * 0.5 * k, p.white)
      print(g, w, x + rh * 0.9, y, fit(g.c, w, fontOf(p, w), rh * 0.48, b.w * 0.95 - rh), p.white, { align: 'left', ghost: false, a: k })
    })
  },
  strip: (g, b, ws, side) => {
    const p = pal(g)
    const xs = ws.slice(0, 3)
    const fw = Math.min(b.w * 0.9, g.S * 0.36)
    const fh = Math.min(b.h * 0.8, fw * 0.4 * xs.length + fw * 0.1)
    const x = side === 'L' ? b.x + b.w - fw : b.x
    const y = cy(b) - fh / 2
    block(g, { x, y, w: fw, h: fh * grow(g, 0, 0.4) }, p.black)
    for (let i = 0; i < 10; i += 1) {
      g.c.fillStyle = p.cream
      g.c.fillRect(x + fw * 0.03, y + (fh * (i + 0.3)) / 10, fw * 0.05, fh * 0.04)
      g.c.fillRect(x + fw * 0.92, y + (fh * (i + 0.3)) / 10, fw * 0.05, fh * 0.04)
    }
    const fhh = (fh - fw * 0.1) / Math.max(1, xs.length)
    xs.forEach((w, i) => {
      const k = grow(g, 0.2 + i * 0.2, 0.25)
      const bb = { x: x + fw * 0.12, y: y + fw * 0.05 + fhh * i + 3, w: fw * 0.76, h: fhh - 6 }
      g.c.save()
      g.c.globalAlpha *= k
      block(g, bb, i % 2 ? p.blue : p.red)
      txt(g.c, w, cx(bb), cy(bb), fontOf(p, w), fit(g.c, w, fontOf(p, w), bb.h * 0.4, bb.w * 0.86), p.white)
      g.c.restore()
    })
  },
  frame: (g, b, ws, side) => {
    const p = pal(g)
    const s = jw(ws)
    const w = Math.min(b.w * 0.9, g.S * 0.32)
    const h = w * 0.62
    const x = side === 'L' ? b.x + b.w - w : b.x
    const y = cy(b) - h / 2
    const k = grow(g, 0, 0.35)
    marks(g, { x: x + (w * (1 - k)) / 2, y: y + (h * (1 - k)) / 2, w: w * k, h: h * k }, p.white)
    g.c.save()
    g.c.strokeStyle = alpha(p.white, 0.8)
    g.c.lineWidth = 1
    g.c.strokeRect(x + w / 3, y, 0.01, h)
    g.c.strokeRect(x + (w * 2) / 3, y, 0.01, h)
    g.c.strokeRect(x, y + h / 3, w, 0.01)
    g.c.strokeRect(x, y + (h * 2) / 3, w, 0.01)
    g.c.restore()
    print(g, s, x + w / 2, y + h / 3, fit(g.c, s, fontOf(p, s), h * 0.25, w * 0.9), p.white, { a: grow(g, 0.2, 0.2) })
  }
}

// ── 字幕（20）────────────────────────────────────────────────────────

const sf = (g: G): string => strParam(g.v, 'subFont', 'heavy') || 'heavy'
const ss = (g: G): number => g.S * 0.056 * numParam(g.v, 'subSize', 1)
const sc = (g: G): string => strParam(g.v, 'subColor', '#ffffff') || '#ffffff'
const sk = (g: G): string => strParam(g.v, 'subStroke', '#121212') || '#121212'
const sIn = (g: G, d = 0, dur = 0.2): number => Ez.out3(clamp((g.lt - d) / dur))
const R = (g: G, s: string, size: number, color?: string, font?: string) => ({ s, font: font ?? sf(g), size, color: color ?? sc(g), o: { stroke: sk(g), strokeW: size * 0.18 } })
function one(g: G, s: string, x: number, y: number, size: number, maxW: number, color?: string, font?: string): void {
  txt(g.c, s, x, y, font ?? sf(g), fit(g.c, s, font ?? sf(g), size, maxW), color ?? sc(g), { stroke: sk(g), strokeW: size * 0.18 })
}
function row3(g: G, t0: string, key: string, b: Box, kmul: number, kcol?: string, plainKey = false): Box | null {
  const p = pal(g)
  const [a, k, c2] = splitKey(clean(t0), key)
  const s = ss(g)
  const kf = isNum(k) ? p.num : sf(g)
  const boxes = runLine(g.c, [R(g, a, s), plainKey ? { s: k, font: kf, size: s * kmul, color: kcol ?? sc(g) } : R(g, k, s * kmul, kcol, kf), R(g, c2, s)], cx(b), cy(b), b.w, s * 0.18)
  return k ? (boxes[a ? 1 : 0] ?? null) : null
}
const behind = (g: G, fn: () => void): void => {
  g.c.save()
  g.c.globalCompositeOperation = 'destination-over'
  fn()
  g.c.restore()
}
const SUBS: Record<string, SubFn> = {
  block: (g, t0, key, b) => {
    const kb = row3(g, t0, key, b, 1.15, pal(g).white, true)
    if (kb) behind(g, () => block(g, { x: kb.x - ss(g) * 0.2, y: kb.y + kb.h * 0.04, w: (kb.w + ss(g) * 0.4) * sIn(g, 0, 0.22), h: kb.h * 0.92 }, pal(g).red))
  },
  cut: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    const boxes = runLine(g.c, [R(g, a, s), { s: k, font: sf(g), size: s * 1.4, color: 'rgba(0,0,0,0)' }, R(g, c2, s)], cx(b), cy(b), b.w, s * 0.18)
    const kb = k ? boxes[a ? 1 : 0] : null
    if (!kb) return
    const size = s * 1.4 * (kb.w / Math.max(1, measure(g.c, k, sf(g), s * 1.4)))
    const d = (1 - sIn(g, 0, 0.3)) * s * 0.4
    g.c.save()
    g.c.beginPath()
    g.c.rect(kb.x - 4, kb.y - 4, kb.w + 8, kb.h * 0.52)
    g.c.clip()
    txt(g.c, k, cx(kb) - d, cy(kb), sf(g), size, p.white, { stroke: sk(g), strokeW: size * 0.14 })
    g.c.restore()
    g.c.save()
    g.c.beginPath()
    g.c.rect(kb.x - 4, kb.y + kb.h * 0.52, kb.w + 8, kb.h)
    g.c.clip()
    txt(g.c, k, cx(kb) + d, cy(kb), sf(g), size, p.red, { stroke: sk(g), strokeW: size * 0.14 })
    g.c.restore()
  },
  under: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    if (!k) return one(g, a, cx(b), cy(b), s, b.w)
    one(g, k, cx(b), cy(b) - s * 0.42, s * 1.9, b.w, p.white, isNum(k) ? p.num : undefined)
    one(g, a + c2, cx(b), cy(b) + s * 0.95, s * 0.6, b.w)
  },
  over: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    if (!k) return one(g, a, cx(b), cy(b), s, b.w)
    one(g, a + c2, cx(b), cy(b) - s * 0.95, s * 0.6, b.w)
    one(g, k, cx(b), cy(b) + s * 0.35, s * 1.9, b.w, p.red, isNum(k) ? p.num : undefined)
  },
  sandwich: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    if (!k) return one(g, a, cx(b), cy(b), s, b.w)
    if (a) one(g, a, cx(b), cy(b) - s * 1.12, s * 0.58, b.w)
    const ks = fit(g.c, k, isNum(k) ? p.num : sf(g), s * 1.6, b.w)
    const kw = measure(g.c, k, isNum(k) ? p.num : sf(g), ks)
    block(g, { x: cx(b) - kw / 2 - s * 0.2, y: cy(b) - ks * 0.5, w: (kw + s * 0.4) * sIn(g, 0.05, 0.2), h: ks }, p.blue)
    txt(g.c, k, cx(b), cy(b), isNum(k) ? p.num : sf(g), ks, p.white)
    if (c2) one(g, c2, cx(b), cy(b) + s * 1.12, s * 0.58, b.w)
  },
  giant: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    if (!k) return one(g, a, cx(b), cy(b), s, b.w)
    const ks = fit(g.c, k, isNum(k) ? p.num : sf(g), s * 2.2, b.w * 0.5)
    const kw = measure(g.c, k, isNum(k) ? p.num : sf(g), ks)
    const x0 = cx(b) - b.w * 0.42
    print(g, k, x0, cy(b), ks, p.white, { align: 'left', font: isNum(k) ? p.num : sf(g) })
    const rest = (a + ' ' + c2).trim()
    one(g, rest, x0 + kw + s * 0.3 + measure(g.c, rest, sf(g), s * 0.62) / 2, cy(b) + ks * 0.2, s * 0.62, b.w * 0.84 - kw)
  },
  halftone: (g, t0, key, b) => {
    const kb = row3(g, t0, key, b, 1.25, pal(g).white)
    if (kb) behind(g, () => halftone(g, { x: kb.x + ss(g) * 0.12, y: kb.y + ss(g) * 0.12, w: kb.w, h: kb.h }, pal(g).red, sIn(g, 0, 0.4), 'down'))
  },
  crop: (g, t0, key, b) => {
    const kb = row3(g, t0, key, b, 1.2)
    if (kb) marks(g, { x: kb.x - ss(g) * 0.15, y: kb.y, w: kb.w + ss(g) * 0.3, h: kb.h }, pal(g).red)
  },
  stencil: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    const boxes = runLine(g.c, [R(g, a, s), { s: k ? ` ${k} ` : '', font: sf(g), size: s * 1.2, color: 'rgba(0,0,0,0)' }, R(g, c2, s)], cx(b), cy(b), b.w, s * 0.1)
    const kb = k ? boxes[a ? 1 : 0] : null
    if (!kb || typeof document === 'undefined') return
    const cv = document.createElement('canvas')
    cv.width = Math.max(1, Math.ceil(kb.w))
    cv.height = Math.max(1, Math.ceil(kb.h))
    const t = cv.getContext('2d') as CanvasRenderingContext2D
    t.fillStyle = p.white
    t.fillRect(0, 0, cv.width * sIn(g, 0, 0.25), cv.height)
    t.globalCompositeOperation = 'destination-out'
    txt(t, k, kb.w / 2, kb.h / 2, sf(g), s * 1.2 * (kb.w / Math.max(1, measure(g.c, ` ${k} `, sf(g), s * 1.2))), '#000')
    g.c.drawImage(cv, kb.x, kb.y)
  },
  line2: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    if (!k) return one(g, a, cx(b), cy(b), s, b.w)
    one(g, a, cx(b), cy(b) - s * 0.88, s * 0.75, b.w)
    print(g, k + c2, cx(b), cy(b) + s * 0.45, fit(g.c, k + c2, sf(g), s * 1.6, b.w), p.white, { font: sf(g) })
  },
  karaoke: (g, t0, key, b) => {
    const p = pal(g)
    const cs = chunks(clean(t0))
    const s = ss(g)
    runLine(g.c, cs.map((x, i) => R(g, x, s, g.lt >= i * 0.26 ? (key && x.includes(key) ? p.red : sc(g)) : alpha(sc(g), 0.35))), cx(b), cy(b), b.w, s * 0.08)
  },
  band: (g, t0, key, b) => {
    const p = pal(g)
    const s = ss(g)
    const k = Ez.io3(sIn(g, 0, 0.3))
    block(g, { x: 0, y: cy(b) - s * 0.85, w: g.W * k, h: s * 1.7 }, p.black)
    row3(g, t0, key, b, 1.2, p.red)
  },
  tilt: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    if (!k) return one(g, a, cx(b), cy(b), s, b.w)
    one(g, a + c2, cx(b), cy(b) + s * 0.6, s * 0.7, b.w)
    const ks = fit(g.c, k, sf(g), s * 1.2, b.w * 0.6)
    const w = measure(g.c, k, sf(g), ks) + ks * 0.8
    const bb = { x: cx(b) - w / 2, y: cy(b) - s * 1.35, w, h: ks * 1.4 }
    g.c.save()
    A.scale(g.c, bb, Ez.back(sIn(g, 0, 0.28)), 0.3, (x) => x)
    slant(g, bb, p.white)
    g.c.translate(cx(bb), cy(bb))
    g.c.transform(1, 0, -0.12, 1, 0, 0)
    txt(g.c, k, 0, 0, sf(g), ks, p.black)
    g.c.restore()
  },
  two: (g, t0, key, b) => {
    const p = pal(g)
    const text = clean(t0)
    const s = ss(g)
    const cs = chunks(text)
    runLine(g.c, cs.map((x, i) => R(g, x, s, i % 2 ? p.red : sc(g))), cx(b), cy(b), b.w, s * 0.06)
    void key
  },
  badge: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    one(g, a + c2, cx(b) - (k ? s * 1.1 : 0), cy(b), s * (k ? 0.85 : 1), b.w - s * 2.6)
    if (!k) return
    const r = s * 1.15 * Ez.back(sIn(g, 0.05, 0.3))
    const x = Math.min(b.x + b.w - r, cx(b) + measure(g.c, a + c2, sf(g), s * 0.85) / 2 + r * 0.4)
    g.c.save()
    g.c.translate(x, cy(b))
    g.c.rotate(-0.2)
    g.c.fillStyle = p.red
    g.c.beginPath()
    g.c.arc(0, 0, r, 0, Math.PI * 2)
    g.c.fill()
    txt(g.c, k, 0, 0, isNum(k) ? p.num : sf(g), fit(g.c, k, isNum(k) ? p.num : sf(g), r * 0.7, r * 1.6), p.white)
    g.c.restore()
  },
  outline: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    runLine(g.c, [R(g, a, s), { s: k, font: sf(g), size: s * 1.4, color: 'rgba(0,0,0,0)', o: { stroke: p.red, strokeW: s * 0.08 } }, R(g, c2, s)], cx(b), cy(b), b.w, s * 0.18)
  },
  arrow: (g, t0, key, b) => {
    const p = pal(g)
    const kb = row3(g, t0, key, b, 1.15)
    if (!kb) return
    const k = sIn(g, 0.1, 0.25)
    const x = cx(kb)
    const y = kb.y - ss(g) * 0.2
    g.c.fillStyle = p.red
    g.c.beginPath()
    g.c.moveTo(x, y)
    g.c.lineTo(x - ss(g) * 0.3, y - ss(g) * 0.45 * k)
    g.c.lineTo(x + ss(g) * 0.3, y - ss(g) * 0.45 * k)
    g.c.closePath()
    g.c.fill()
  },
  split: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    if (!k) return one(g, a, cx(b), cy(b), s, b.w)
    const kf = isNum(k) ? p.num : sf(g)
    const ks = fit(g.c, k, kf, s * 1.7, b.w * 0.45)
    const kw = measure(g.c, k, kf, ks)
    print(g, k, cx(b), cy(b), ks, p.white, { font: kf })
    txt(g.c, a, cx(b) - kw / 2 - s * 0.35, cy(b), sf(g), fit(g.c, a, sf(g), s * 0.6, b.w * 0.27), sc(g), { align: 'right', stroke: sk(g), strokeW: s * 0.1 })
    txt(g.c, c2, cx(b) + kw / 2 + s * 0.35, cy(b), sf(g), fit(g.c, c2, sf(g), s * 0.6, b.w * 0.27), sc(g), { align: 'left', stroke: sk(g), strokeW: s * 0.1 })
  },
  redcircle: (g, t0, key, b) => {
    const p = pal(g)
    const kb = row3(g, t0, key, b, 1.1)
    if (!kb) return
    const k = sIn(g, 0.1, 0.4)
    g.c.save()
    g.c.strokeStyle = p.red
    g.c.lineWidth = ss(g) * 0.09
    g.c.lineCap = 'round'
    g.c.beginPath()
    g.c.ellipse(cx(kb), cy(kb), kb.w * 0.62, kb.h * 0.72, -0.06, -0.5, -0.5 + Math.PI * 2.1 * k)
    g.c.stroke()
    g.c.restore()
  },
  stamp: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    one(g, a + c2, cx(b), cy(b) + (k ? s * 0.55 : 0), s * (k ? 0.72 : 1), b.w)
    if (!k) return
    const kk = sIn(g, 0, 0.15)
    const ks = fit(g.c, k, sf(g), s * 1.1, b.w * 0.5)
    const w = measure(g.c, k, sf(g), ks) + ks
    const bb = { x: cx(b) - w / 2, y: cy(b) - s * 1.4, w, h: ks * 1.45 }
    g.c.save()
    A.scale(g.c, bb, kk, 1.8, (x) => x)
    A.rotate(g.c, bb, -0.1)
    g.c.strokeStyle = p.red
    g.c.lineWidth = s * 0.08
    g.c.strokeRect(bb.x, bb.y, bb.w, bb.h)
    txt(g.c, k, cx(bb), cy(bb), sf(g), ks, p.red)
    g.c.restore()
  }
}
void typed

// ── MG（21）──────────────────────────────────────────────────────────

const fitIn = (b: Box, ar: number): Box => {
  const w = Math.min(b.w, b.h * ar)
  const h = w / ar
  return { x: cx(b) - w / 2, y: cy(b) - h / 2, w, h }
}
/** 叠加时 MG 底是白纸 + 裁切标记，全屏时直接在底纸上 */
function sheet(g: G, b: Box, full: boolean): Box {
  if (!full) {
    const p = pal(g)
    g.c.save()
    g.c.shadowColor = 'rgba(0,0,0,0.3)'
    g.c.shadowBlur = g.S * 0.02
    g.c.fillStyle = p.cream
    g.c.fillRect(b.x, b.y, b.w, b.h)
    g.c.restore()
    marks(g, b, p.black)
  }
  return { x: b.x + b.w * 0.06, y: b.y + b.h * 0.1, w: b.w * 0.88, h: b.h * 0.8 }
}
const H1 = (g: G, b: Box, s: string): number => {
  const p = pal(g)
  const size = fit(g.c, s, fontOf(p, s), Math.min(g.S * 0.055, b.h * 0.15), b.w)
  block(g, { x: b.x, y: b.y, w: (measure(g.c, s, fontOf(p, s), size) + size * 0.6) * grow(g, 0, 0.25), h: size * 1.3 }, p.red)
  txt(g.c, s, b.x + size * 0.3, b.y + size * 0.65, fontOf(p, s), size, p.white, { align: 'left', alpha: grow(g, 0.1, 0.2) })
  return size * 1.6
}
/** 一张缩略图（素材或色块占位） */
function thumb(g: G, b: Box, n: number, label = ''): void {
  const p = pal(g)
  const pict = g.image(g.slot + n)
  g.c.save()
  g.c.beginPath()
  g.c.rect(b.x, b.y, b.w, b.h)
  g.c.clip()
  if (pict) {
    const s = Math.max(b.w / pict.iw, b.h / pict.ih)
    g.c.drawImage(pict.img, cx(b) - (pict.iw * s) / 2, cy(b) - (pict.ih * s) / 2, pict.iw * s, pict.ih * s)
  } else {
    g.c.fillStyle = [p.blue, p.red, p.black, '#8a8a8a'][n % 4] as string
    g.c.fillRect(b.x, b.y, b.w, b.h)
    halftone(g, b, alpha(p.white, 0.25))
  }
  if (label) txt(g.c, label, b.x + b.w * 0.06, b.y + b.h * 0.22, p.head, b.h * 0.2, p.white, { align: 'left', stroke: p.black, strokeW: b.h * 0.03 })
  g.c.restore()
}
const MG: Record<string, MgFn> = {
  tvgrid: (g, b0, d, full) => {
    const p = pal(g)
    const [lab = '电视首页只看得到上半', tip = ''] = d
    const b = sheet(g, b0, full)
    const tv = { x: b.x, y: b.y, w: b.w, h: b.h * 0.82 }
    block(g, tv, p.black)
    const cols = 4
    const cw = (tv.w - g.S * 0.04) / cols
    const ch = cw * 0.56
    for (let r = 0; r < 2; r += 1) {
      for (let c0 = 0; c0 < cols; c0 += 1) {
        const k = grow(g, (r * cols + c0) * 0.05, 0.25)
        const tb = { x: tv.x + g.S * 0.02 + cw * c0 + 4, y: tv.y + g.S * 0.03 + (ch + g.S * 0.03) * r, w: (cw - 8) * k, h: ch }
        thumb(g, tb, r * cols + c0)
      }
    }
    // 下半被裁掉
    const cutY = tv.y + g.S * 0.03 + ch * 1.55
    g.c.fillStyle = alpha(p.black, 0.85)
    g.c.fillRect(tv.x, cutY, tv.w, tv.y + tv.h - cutY)
    g.c.strokeStyle = p.red
    g.c.setLineDash([g.S * 0.01, g.S * 0.008])
    g.c.lineWidth = g.S * 0.004
    g.c.beginPath()
    g.c.moveTo(tv.x, cutY)
    g.c.lineTo(tv.x + tv.w * grow(g, 0.5, 0.4), cutY)
    g.c.stroke()
    g.c.setLineDash([])
    txt(g.c, lab, b.x, b.y + b.h * 0.93, p.head, fit(g.c, lab, p.head, b.h * 0.07, b.w * 0.7), full ? p.white : p.black, { align: 'left' })
    if (tip) txt(g.c, tip, b.x + b.w, b.y + b.h * 0.93, p.head, b.h * 0.05, p.red, { align: 'right' })
  },
  test50: (g, b0, d, full) => {
    const p = pal(g)
    const [lab = '遮住下半还想点吗', tip = ''] = d
    const b = sheet(g, fitIn(b0, 1.6), full)
    const tb = { x: b.x, y: b.y, w: b.w, h: b.w * 0.5625 > b.h * 0.8 ? b.h * 0.8 : b.w * 0.5625 }
    thumb(g, tb, 0, '封面')
    const k = grow(g, 0.3, 0.5)
    g.c.fillStyle = alpha(p.black, 0.9)
    g.c.fillRect(tb.x, tb.y + tb.h * (1 - 0.5 * k), tb.w, tb.h * 0.5 * k)
    txt(g.c, '50%', tb.x + tb.w - g.S * 0.01, tb.y + tb.h * 0.75, p.num, tb.h * 0.22 * k, p.red, { align: 'right' })
    txt(g.c, lab, b.x, tb.y + tb.h + g.S * 0.04, p.head, fit(g.c, lab, p.head, g.S * 0.04, b.w), full ? p.white : p.black, { align: 'left' })
    if (tip) txt(g.c, tip, b.x, tb.y + tb.h + g.S * 0.08, p.head, g.S * 0.026, p.red, { align: 'left' })
  },
  device: (g, b0, d, full) => {
    const p = pal(g)
    const xs = items(d, 0).map(kv)
    const [[n1, v1] = ['电视', '45'], [n2, v2] = ['手机', '40']] = xs
    const b = sheet(g, fitIn(b0, 1.8), full)
    const max = Math.max(numOf(v1), numOf(v2), 1)
    ;[[n1, v1, p.red], [n2, v2, p.blue]].forEach(([n0, v0, cl], i) => {
      const k = grow(g, 0.2 + i * 0.2, 0.7)
      const h = b.h * 0.65 * (numOf(v0 as string) / max) * k
      const bb = { x: b.x + b.w * (0.15 + i * 0.45), y: b.y + b.h * 0.78 - h, w: b.w * 0.3, h }
      block(g, bb, cl as string)
      txt(g.c, `${Math.round(numOf(v0 as string) * k)}%`, cx(bb), bb.y - g.S * 0.03, p.num, g.S * 0.06, full ? p.white : p.black)
      txt(g.c, n0 as string, cx(bb), b.y + b.h * 0.9, p.head, b.h * 0.08, full ? p.white : p.black)
    })
  },
  remote: (g, b0, d) => {
    const p = pal(g)
    const [lab = '按下键才看得到', tip = ''] = d
    const h = Math.min(b0.h * 0.9, g.S * 0.4)
    const w = h * 0.4
    const x = cx(b0) - w / 2
    const y = cy(b0) - h / 2
    g.c.save()
    g.c.fillStyle = p.black
    g.c.beginPath()
    g.c.roundRect(x, y, w, h, w * 0.35)
    g.c.fill()
    const r = w * 0.36
    const ccx = x + w / 2
    const ccy = y + h * 0.32
    g.c.fillStyle = '#333'
    g.c.beginPath()
    g.c.arc(ccx, ccy, r, 0, Math.PI * 2)
    g.c.fill()
    const press = Math.floor(g.lt * 1.5) % 2 === 1
    g.c.fillStyle = press ? p.red : p.white
    g.c.beginPath()
    g.c.moveTo(ccx, ccy + r * 0.85 + (press ? 2 : 0))
    g.c.lineTo(ccx - r * 0.25, ccy + r * 0.55)
    g.c.lineTo(ccx + r * 0.25, ccy + r * 0.55)
    g.c.closePath()
    g.c.fill()
    for (let i = 0; i < 6; i += 1) {
      g.c.fillStyle = '#444'
      g.c.beginPath()
      g.c.arc(x + w * (0.3 + (i % 2) * 0.4), y + h * (0.6 + Math.floor(i / 2) * 0.1), w * 0.1, 0, Math.PI * 2)
      g.c.fill()
    }
    g.c.restore()
    print(g, lab, cx(b0) + w * 0.8, cy(b0), fit(g.c, lab, p.head, g.S * 0.05, b0.w / 2 - w), p.white, { align: 'left' })
    if (tip) txt(g.c, tip, cx(b0) + w * 0.8, cy(b0) + g.S * 0.05, p.head, g.S * 0.028, p.red, { align: 'left' })
  },
  titleshrink: (g, b0, d, full) => {
    const p = pal(g)
    const [old = '旧版', neu = '新版'] = d
    const b = sheet(g, b0, full)
    const w = b.w * 0.46
    ;[[old, 0.2], [neu, 0.09]].forEach(([lab, ts], i) => {
      const x = b.x + i * (b.w - w)
      const k = grow(g, i * 0.3, 0.3)
      g.c.save()
      g.c.globalAlpha *= k
      txt(g.c, lab as string, x, b.y + b.h * 0.06, p.head, b.h * 0.07, p.red, { align: 'left' })
      const th = { x, y: b.y + b.h * 0.14, w, h: w * (i ? 0.64 : 0.45) }
      thumb(g, th, i)
      const lh = (ts as number) * w * 0.3
      for (let j = 0; j < 2; j += 1) block(g, { x, y: th.y + th.h + g.S * 0.015 + j * lh * 1.4, w: w * (j ? 0.6 : 0.9), h: lh }, full ? alpha(p.white, 0.85) : p.black)
      g.c.restore()
    })
  },
  thirds: (g, b0, d, full) => {
    const p = pal(g)
    const [word = '三分之一处', lab = ''] = d
    const b = sheet(g, fitIn(b0, 1.6), full)
    const tb = { x: b.x, y: b.y, w: b.w, h: b.h * 0.85 }
    thumb(g, tb, 0)
    g.c.save()
    g.c.strokeStyle = alpha(p.white, 0.7)
    g.c.lineWidth = 1
    for (let i = 1; i < 3; i += 1) {
      g.c.beginPath()
      g.c.moveTo(tb.x, tb.y + (tb.h * i) / 3)
      g.c.lineTo(tb.x + tb.w, tb.y + (tb.h * i) / 3)
      g.c.moveTo(tb.x + (tb.w * i) / 3, tb.y)
      g.c.lineTo(tb.x + (tb.w * i) / 3, tb.y + tb.h)
      g.c.stroke()
    }
    g.c.restore()
    const k = Ez.back(grow(g, 0.3, 0.3))
    print(g, word, tb.x + tb.w / 2, tb.y + tb.h / 3, fit(g.c, word, p.head, tb.h * 0.18, tb.w * 0.8) * k, p.white)
    if (lab) txt(g.c, lab, b.x, b.y + b.h * 0.95, p.head, b.h * 0.06, full ? p.white : p.black, { align: 'left' })
  },
  elements: (g, b0, d, full) => {
    const p = pal(g)
    const xs = items(d, 0).slice(0, 3)
    const b = sheet(g, fitIn(b0, 2.2), full)
    const cw = b.w / 3
    xs.forEach((s, i) => {
      const k = Ez.back(grow(g, i * 0.2, 0.3))
      const r = cw * 0.32
      const x = b.x + cw * (i + 0.5)
      const y = b.y + b.h * 0.42
      g.c.save()
      g.c.translate(x, y)
      g.c.scale(k, k)
      g.c.fillStyle = [p.red, p.blue, p.black][i] as string
      if (i === 0) {
        g.c.beginPath()
        g.c.arc(0, 0, r, 0, Math.PI * 2)
        g.c.fill()
      } else if (i === 1) g.c.fillRect(-r, -r, r * 2, r * 2)
      else {
        g.c.beginPath()
        g.c.moveTo(0, -r)
        g.c.lineTo(r, r)
        g.c.lineTo(-r, r)
        g.c.closePath()
        g.c.fill()
      }
      txt(g.c, String(i + 1), 0, 0, p.num, r, p.white)
      g.c.restore()
      txt(g.c, s, x, b.y + b.h * 0.88, fontOf(p, s), fit(g.c, s, fontOf(p, s), b.h * 0.1, cw * 0.9), full ? p.white : p.black, { alpha: k })
    })
  },
  contrastchk: (g, b0, d, full) => {
    const p = pal(g)
    const [lab = '对比够不够', tip = ''] = d
    const b = sheet(g, fitIn(b0, 1.8), full)
    const w = b.w * 0.46
    ;[0, 1].forEach((i) => {
      const bb = { x: b.x + i * (b.w - w), y: b.y, w, h: b.h * 0.7 }
      g.c.fillStyle = i ? p.black : '#8d8d8d'
      g.c.fillRect(bb.x, bb.y, bb.w, bb.h)
      txt(g.c, '标题', cx(bb), cy(bb), p.head, bb.h * 0.25, i ? p.white : '#a4a4a4')
      const ok = grow(g, 0.4 + i * 0.3, 0.2)
      txt(g.c, i ? '✓' : '✕', bb.x + bb.w - bb.h * 0.15, bb.y + bb.h * 0.15, p.head, bb.h * 0.2 * ok, i ? p.red : p.white)
    })
    txt(g.c, lab, b.x, b.y + b.h * 0.85, p.head, fit(g.c, lab, p.head, b.h * 0.09, b.w * 0.6), full ? p.white : p.black, { align: 'left' })
    if (tip) txt(g.c, tip, b.x + b.w, b.y + b.h * 0.85, p.head, b.h * 0.06, p.red, { align: 'right' })
  },
  mobile: (g, b0, d) => {
    const p = pal(g)
    const [lab = '缩到手机大小还看得清', tip = ''] = d
    const h = Math.min(b0.h * 0.95, g.S * 0.45)
    const w = h * 0.5
    const x = cx(b0) - w / 2 - b0.w * 0.15
    const y = cy(b0) - h / 2
    g.c.save()
    g.c.fillStyle = p.black
    g.c.beginPath()
    g.c.roundRect(x, y, w, h, w * 0.12)
    g.c.fill()
    g.c.restore()
    const sc0 = lerp(1, 0.4, grow(g, 0.2, 0.8))
    const tb = { x: x + w * 0.08, y: y + h * 0.1, w: w * 0.84 * sc0 + w * 0.84 * (1 - sc0) * 0, h: w * 0.84 * 0.5625 * sc0 }
    thumb(g, tb, 0, '标题')
    print(g, lab, x + w * 1.2, cy(b0), fit(g.c, lab, p.head, g.S * 0.045, b0.w * 0.5), p.white, { align: 'left' })
    if (tip) txt(g.c, tip, x + w * 1.2, cy(b0) + g.S * 0.05, p.head, g.S * 0.026, p.red, { align: 'left' })
  },
  abtest: (g, b0, d, full) => {
    const p = pal(g)
    const [a, bb0] = [kv(d[0] ?? 'A:4.2%'), kv(d[1] ?? 'B:7.9%')]
    const b = sheet(g, b0, full)
    const w = b.w * 0.45
    ;[a, bb0].forEach(([n0, v0], i) => {
      const x = b.x + i * (b.w - w)
      const k = grow(g, i * 0.25, 0.3)
      const win = numOf(v0) >= numOf((i ? a : bb0)[1])
      g.c.save()
      g.c.globalAlpha *= k
      thumb(g, { x, y: b.y, w, h: w * 0.5625 }, i, n0)
      txt(g.c, '点击率', x, b.y + w * 0.5625 + g.S * 0.035, p.head, g.S * 0.028, full ? p.white : p.black, { align: 'left' })
      txt(g.c, countText(v0, grow(g, 0.3, 0.8)), x + w, b.y + w * 0.5625 + g.S * 0.05, p.num, g.S * 0.07, win ? p.red : full ? p.white : p.black, { align: 'right' })
      if (win && grow(g, 1, 0.3) > 0) {
        g.c.strokeStyle = p.red
        g.c.lineWidth = g.S * 0.008
        g.c.strokeRect(x - 4, b.y - 4, w + 8, w * 0.5625 + 8)
      }
      g.c.restore()
    })
  },
  feedback: (g, b0, d) => {
    const p = pal(g)
    const [v0 = '90%', lab = '都是同一条反馈'] = d
    const b = fitIn(b0, 2.2)
    print(g, countText(v0, grow(g, 0, 0.9)), b.x + b.w * 0.3, cy(b), fit(g.c, v0, p.num, b.h * 0.7, b.w * 0.55), p.white, { font: p.num })
    const lw = b.w * 0.42
    block(g, { x: b.x + b.w * 0.58, y: cy(b) - b.h * 0.18, w: lw * grow(g, 0.3, 0.3), h: b.h * 0.36 }, p.red, 0.03)
    txt(g.c, lab, b.x + b.w * 0.58 + lw / 2, cy(b), p.head, fit(g.c, lab, p.head, b.h * 0.14, lw * 0.9), p.white, { alpha: grow(g, 0.5, 0.2) })
  },
  thumbcard: (g, b0, d, full) => {
    const p = pal(g)
    const [word = '', lab = ''] = d
    const b = fitIn(b0, 1.6)
    const tb = { x: b.x, y: b.y, w: b.w, h: b.w / 1.78 }
    g.c.save()
    g.c.translate(cx(tb), cy(tb))
    g.c.transform(1, 0, -0.08 * (1 - grow(g, 0, 0.5)), 1, 0, 0)
    g.c.translate(-cx(tb), -cy(tb))
    g.c.shadowColor = 'rgba(0,0,0,0.4)'
    g.c.shadowBlur = g.S * 0.03
    thumb(g, tb, 0)
    g.c.restore()
    if (word) print(g, word, tb.x + tb.w * 0.06, tb.y + tb.h * 0.25, fit(g.c, word, p.head, tb.h * 0.2, tb.w * 0.6), p.white, { align: 'left' })
    if (lab) txt(g.c, lab, b.x, tb.y + tb.h + g.S * 0.04, p.head, g.S * 0.032, full ? p.white : p.white, { align: 'left', stroke: p.black, strokeW: g.S * 0.005 })
  },
  counter: (g, b0, d) => {
    const p = pal(g)
    const [v0 = '10', lab = ''] = d
    const size = fit(g.c, v0, p.num, Math.min(b0.h * 0.7, g.S * 0.32), b0.w * 0.9)
    print(g, countText(v0, grow(g, 0, 0.9)), cx(b0), cy(b0) - size * 0.08, size, p.white, { font: p.num })
    if (lab) {
      const ls = fit(g.c, lab, p.head, size * 0.2, b0.w * 0.8)
      const lw = measure(g.c, lab, p.head, ls) + ls
      block(g, { x: cx(b0) - lw / 2, y: cy(b0) + size * 0.42, w: lw * grow(g, 0.3, 0.3), h: ls * 1.5 }, p.red)
      txt(g.c, lab, cx(b0), cy(b0) + size * 0.42 + ls * 0.75, p.head, ls, p.white, { alpha: grow(g, 0.4, 0.2) })
    }
  },
  checklist: (g, b0, d, full) => {
    const p = pal(g)
    const xs = items(d, 0).slice(0, 5)
    const b = sheet(g, fitIn(b0, 1.5), full)
    const rh = Math.min(b.h / Math.max(1, xs.length), g.S * 0.09)
    xs.forEach((w0, i) => {
      const bad = /^[✗×x]/.test(w0)
      const s = w0.replace(/^[✓✗×x][:：]?\s*/, '')
      const k = grow(g, 0.15 + i * 0.28, 0.2)
      const y = b.y + rh * (i + 0.5)
      block(g, { x: b.x, y: y - rh * 0.33, w: rh * 0.66, h: rh * 0.66 }, bad ? p.black : p.red)
      txt(g.c, bad ? '✕' : '✓', b.x + rh * 0.33, y, p.head, rh * 0.45 * k, p.white)
      txt(g.c, s, b.x + rh, y, fontOf(p, s), fit(g.c, s, fontOf(p, s), rh * 0.44, b.w - rh), full ? p.white : p.black, { align: 'left', alpha: grow(g, i * 0.28, 0.2) })
    })
  },
  vs: (g, b0, d, full) => {
    const p = pal(g)
    const [l, r] = [kv(d[0] ?? ''), kv(d[1] ?? '')]
    const b = fitIn(b0, 2)
    const w = b.w / 2
    ;[[l, p.blue], [r, p.red]].forEach(([[t1, t2], cl], i) => {
      const k = Ez.io3(grow(g, i * 0.15, 0.35))
      const bb = { x: b.x + w * (i as number), y: b.y, w, h: b.h }
      block(g, { x: i ? bb.x + bb.w * (1 - k) : bb.x, y: bb.y, w: bb.w * k, h: bb.h }, cl as string)
      if (k > 0.8) {
        txt(g.c, t1 as string, cx(bb), bb.y + bb.h * 0.38, fontOf(p, t1 as string), fit(g.c, t1 as string, fontOf(p, t1 as string), bb.h * 0.18, bb.w * 0.84), p.white)
        txt(g.c, t2 as string, cx(bb), bb.y + bb.h * 0.62, p.head, fit(g.c, t2 as string, p.head, bb.h * 0.09, bb.w * 0.84), alpha(p.white, 0.85))
      }
    })
    const r0 = b.h * 0.16 * Ez.back(grow(g, 0.35, 0.25))
    g.c.fillStyle = p.white
    g.c.beginPath()
    g.c.arc(cx(b), cy(b), r0, 0, Math.PI * 2)
    g.c.fill()
    txt(g.c, 'VS', cx(b), cy(b), p.num, r0 * 0.9, p.black)
    void full
  },
  quote: (g, b0, d, full) => {
    const p = pal(g)
    const [q = '', who = ''] = d
    const b = sheet(g, fitIn(b0, 2), full)
    txt(g.c, '“', b.x, b.y + b.h * 0.2, p.num, b.h * 0.45, p.red, { align: 'left' })
    print(g, reveal(q, grow(g, 0.1, 0.6)), cx(b), cy(b), fit(g.c, q, p.head, b.h * 0.2, b.w * 0.86), full ? p.white : p.black, { font: p.head })
    if (who) txt(g.c, `— ${who}`, b.x + b.w, b.y + b.h * 0.9, p.head, b.h * 0.07, p.red, { align: 'right' })
  },
  steps: (g, b0, d, full) => {
    const p = pal(g)
    const xs = items(d, 0).slice(0, 4)
    const b = sheet(g, fitIn(b0, 1.8), full)
    const rh = b.h / Math.max(1, xs.length)
    xs.forEach((s, i) => {
      const k = grow(g, i * 0.25, 0.25)
      const y = b.y + rh * (i + 0.5)
      g.c.save()
      g.c.globalAlpha *= k
      txt(g.c, String(i + 1).padStart(2, '0'), b.x, y, p.num, rh * 0.7, i % 2 ? p.blue : p.red, { align: 'left' })
      txt(g.c, s, b.x + rh * 1.1, y, fontOf(p, s), fit(g.c, s, fontOf(p, s), rh * 0.4, b.w - rh * 1.2), full ? p.white : p.black, { align: 'left' })
      g.c.restore()
    })
  },
  rank: (g, b0, d, full) => {
    const p = pal(g)
    const xs = items(d, 0).map(kv).slice(0, 5)
    const b = sheet(g, fitIn(b0, 1.6), full)
    const max = Math.max(...xs.map(([, v0]) => numOf(v0)), 1)
    const rh = b.h / Math.max(1, xs.length)
    xs.forEach(([n0, v0], i) => {
      const k = grow(g, i * 0.15, 0.6)
      const y = b.y + rh * i + rh * 0.12
      block(g, { x: b.x, y, w: rh * 0.76, h: rh * 0.76 }, i === 0 ? p.red : p.black)
      txt(g.c, String(i + 1), b.x + rh * 0.38, y + rh * 0.38, p.num, rh * 0.55, p.white)
      const bw = (b.w - rh) * 0.75 * (numOf(v0) / max) * k
      block(g, { x: b.x + rh, y: y + rh * 0.15, w: bw, h: rh * 0.46 }, i === 0 ? p.red : alpha(full ? p.white : p.black, 0.35))
      txt(g.c, n0, b.x + rh * 1.1, y + rh * 0.38, p.head, rh * 0.28, p.white, { align: 'left', stroke: p.black, strokeW: rh * 0.05 })
      txt(g.c, countText(v0, k), b.x + rh + bw + 8, y + rh * 0.38, p.num, rh * 0.38, full ? p.white : p.black, { align: 'left' })
    })
  },
  pie: (g, b0, d, full) => {
    const p = pal(g)
    const [t1 = '', ...rest] = d
    const xs = rest.map(kv)
    const b = sheet(g, fitIn(b0, 1.7), full)
    const top = b.y + (t1 ? H1(g, b, t1) : 0)
    const total = xs.reduce((s, [, v0]) => s + numOf(v0), 0) || 1
    let x = b.x
    const h = Math.min(b.h * 0.4, b.y + b.h - top - g.S * 0.05)
    xs.forEach(([n0, v0], i) => {
      const w = b.w * (numOf(v0) / total) * grow(g, 0.1 + i * 0.15, 0.5)
      block(g, { x, y: top, w, h }, [p.red, p.blue, p.black, '#8a8a8a'][i % 4] as string)
      if (w > g.S * 0.08) {
        txt(g.c, `${Math.round((numOf(v0) / total) * 100)}%`, x + w / 2, top + h * 0.45, p.num, h * 0.4, p.white)
        txt(g.c, n0, x + w / 2, top + h + g.S * 0.03, p.head, g.S * 0.028, full ? p.white : p.black)
      }
      x += w
    })
  },
  grid4: (g, b0, d, full) => {
    const p = pal(g)
    const xs = items(d, 0).slice(0, 4)
    const b = sheet(g, b0, full)
    const cw = b.w / 2
    const ch = b.h / 2
    for (let i = 0; i < 4; i += 1) {
      const k = grow(g, i * 0.12, 0.3)
      const tb = { x: b.x + cw * (i % 2) + 4, y: b.y + ch * Math.floor(i / 2) + 4, w: (cw - 8) * k, h: ch - 8 }
      thumb(g, tb, i, xs[i] ?? '')
    }
    void p
  },
  zoomfocus: (g, b0, d) => {
    const p = pal(g)
    const [lab = '看这里', tip = ''] = d
    const r = Math.min(b0.w, b0.h) * 0.32
    const x = cx(b0)
    const y = cy(b0)
    const k = Ez.back(grow(g, 0, 0.35))
    g.c.save()
    g.c.strokeStyle = p.red
    g.c.lineWidth = g.S * 0.01
    g.c.beginPath()
    g.c.arc(x, y, r * k, 0, Math.PI * 2)
    g.c.stroke()
    g.c.beginPath()
    g.c.moveTo(x + r * 0.7 * k, y + r * 0.7 * k)
    g.c.lineTo(x + r * 1.2 * k, y + r * 1.2 * k)
    g.c.lineWidth = g.S * 0.02
    g.c.stroke()
    g.c.restore()
    print(g, lab, x, y - r * 1.25, fit(g.c, lab, p.head, r * 0.3, b0.w), p.white)
    if (tip) txt(g.c, tip, x, y + r * 1.4, p.head, r * 0.16, p.red)
  }
}

// ── 入场动画（20）────────────────────────────────────────────────────

const AN: Record<string, AnimFn> = {
  slam: (c, b, p, S) => (A.scale(c, b, p, coverSlamStart(b,S,1.8), Ez.out4), A.fade(c, p * 5), 1),
  tilt: (c, b, p) => (A.rotate(c, b, (1 - Ez.back(p)) * 0.25, 0, 1), A.fade(c, p * 3), 1),
  cut: (c, b, p) => {
    const q = Ez.out3(p)
    c.beginPath()
    c.moveTo(b.x - 30, b.y - 30)
    c.lineTo(b.x - 30 + (b.w + 60 + b.h) * q, b.y - 30)
    c.lineTo(b.x - 30 + (b.w + 60 + b.h) * q - b.h - 60, b.y + b.h + 30)
    c.lineTo(b.x - 30, b.y + b.h + 30)
    c.closePath()
    c.clip()
    return 1
  },
  wipe: (c, b, p) => (A.clip(c, b, Ez.io3(p), 'l'), 1),
  stamp: (c, b, p, S) => (A.scale(c, b, clamp(p * 1.8), coverSlamStart(b,S,2), (x) => x), A.fade(c, p * 5), 1),
  flip: (c, b, p) => (A.scaleXY(c, b, Math.max(0.02, Math.abs(Math.cos((1 - Ez.out3(p)) * Math.PI * 0.5))), 1), 1),
  drop: (c, _b, p, S) => (A.move(c, p, 0, -S * 0.1, Ez.out4), A.fade(c, p * 3), 1),
  slidel: (c, b, p) => (A.move(c, p, -b.w * 0.5, 0, Ez.out4), 1),
  slider: (c, b, p) => (A.move(c, p, b.w * 0.5, 0, Ez.out4), 1),
  rise: (c, _b, p, S) => (A.move(c, p, 0, S * 0.06, Ez.out4), A.fade(c, p * 3), 1),
  zoom: (c, b, p) => (A.scale(c, b, p, 0.7, Ez.out4), A.fade(c, p * 2), 1),
  halftone: (c, _b, p) => (A.fade(c, Math.round(p * 6) / 6), 1),
  print: (c, _b, p, S) => {
    const d = (1 - Ez.out3(p)) * S * 0.02
    c.translate(d, -d * 0.6)
    A.fade(c, p * 3)
    return 1
  },
  pop: (c, b, p) => (A.scale(c, b, p, 0.3, Ez.back), A.fade(c, p * 3), 1),
  tear: (c, b, p) => {
    const q = Ez.out3(p)
    c.beginPath()
    const n = 10
    c.moveTo(b.x - 30, b.y - 30)
    for (let i = 0; i <= n; i += 1) c.lineTo(b.x - 30 + ((b.w + 60) * i) / n, b.y - 30 + (b.h + 60) * q + (i % 2 ? 12 : -12))
    c.lineTo(b.x + b.w + 30, b.y - 30)
    c.closePath()
    c.clip()
    return 1
  },
  shutter: (c, b, p) => {
    const q = Ez.out3(p)
    c.beginPath()
    c.rect(b.x - 20, cy(b) - (b.h / 2 + 20) * q, b.w + 40, (b.h + 40) * q)
    c.clip()
    return 1
  },
  band: (c, b, p) => (A.clip(c, b, Ez.io3(p), 'r'), 1),
  spin: (c, b, p) => (A.rotate(c, b, (1 - Ez.out3(p)) * Math.PI * 0.5), A.scale(c, b, p, 0.5), A.fade(c, p * 3), 1),
  stretch: (c, b, p) => (A.scaleXY(c, b, lerp(0.2, 1, Ez.back(p)), 1, 0, 0.5), 1),
  iris: (c, b, p) => (A.iris(c, b, Ez.out3(p)), 1)
}

// ── 全屏底、主画面调子 ───────────────────────────────────────────────

function fullBg(e: Env): void {
  const p = pal(e)
  const c = e.c
  c.fillStyle = p.black
  c.fillRect(0, 0, e.W, e.H)
  halftone(e, { x: 0, y: 0, w: e.W, h: e.H }, alpha(p.blue, 0.45), 1)
  c.fillStyle = p.red
  c.fillRect(0, 0, e.W * 0.012, e.H)
  marks(e, { x: e.W * 0.05, y: e.H * 0.06, w: e.W * 0.9, h: e.H * 0.88 }, alpha(p.white, 0.5))
}
function hostTone(e: Env): void {
  const p = pal(e)
  if (p.con <= 0) return
  const c = e.c
  c.save()
  c.globalCompositeOperation = 'soft-light'
  c.globalAlpha = Math.min(1, p.con * 0.6)
  c.fillStyle = '#7a7a7a'
  c.fillRect(0, 0, e.W, e.H)
  c.globalCompositeOperation = 'multiply'
  c.globalAlpha = Math.min(1, p.con * 0.12)
  c.fillStyle = p.red
  c.fillRect(0, e.H * 0.78, e.W, e.H * 0.22)
  c.restore()
}
function brollCaption(g: G, s: string): void {
  if (!s) return
  const p = pal(g)
  const size = fit(g.c, s, p.head, g.S * 0.045, g.W * 0.5)
  const w = measure(g.c, s, p.head, size) + size
  block(g, { x: g.W * 0.04, y: g.H * 0.05, w: w * grow(g, 0.1, 0.25), h: size * 1.5 }, p.red)
  txt(g.c, s, g.W * 0.04 + size * 0.5, g.H * 0.05 + size * 0.75, p.head, size, p.white, { align: 'left', alpha: grow(g, 0.2, 0.2) })
  marks(g, { x: g.W * 0.03, y: g.H * 0.04, w: g.W * 0.94, h: g.H * 0.92 }, alpha(p.white, 0.6))
}

/** 句子拆到头两边时用的素字：只有这一风格的大字（字体、颜色、描边 / 阴影），不画色块、框、圆点这些装饰 */
const plain: KwFn = (g, b, ws) => {
  const p = pal(g)
  const s = jw(ws)
  const size = fit(g.c, s, fontOf(p, s), Math.min(g.S * 0.3, b.h), b.w * 0.96)
  const c = g.c
  c.save()
  c.shadowColor = 'rgba(0,0,0,0.4)'
  c.shadowBlur = size * 0.18
  c.shadowOffsetY = size * 0.04
  print(g, s, cx(b), b.y + b.h - size * 0.45, size, p.white, { a: grow(g, 0, 0.15) })
  c.restore()
}

export const COVER: E2tStyleMod = {
  number: 27,
  params: P,
  palette: (v) => palette(v) as unknown as Record<string, string | number | boolean>,
  sub: { font: 'heavy', color: '#ffffff', stroke: '#121212' },
  kws: KW,
  plain,
  subs: SUBS,
  mgs: MG,
  anims: AN,
  fullBg,
  hostTone,
  brollCaption,
  whipTint: '#e8262c',
  thumbPlan: '0.2 K giant 封面'
}
