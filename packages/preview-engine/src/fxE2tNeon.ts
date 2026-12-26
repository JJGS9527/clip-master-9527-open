/**
 * 人像排版 风格25「片场取景器」（2026-12-09 按用户意见重写：原来的霓虹灯管字发糊、画面压暗显脏，整套推掉重做）。
 *
 * 画面像透过相机取景器看：真人整屏不压暗，四角白色取景角标、左上 REC 计时、右上电量 / 帧率常驻；
 * 字是暖白粗黑字 + 柔阴影（不发光、不描粗边），只用录制红和琥珀两种点缀色；面板是炭灰半透明圆角卡 + 1 px 细白边。
 * 关键词像拍摄现场的东西：场记板、对焦框、时间码、提词器、姓名条、镜头清单；MG 是镜头、录制键、通话网格、能量表、场记板。
 */
import { alpha, clamp, countText, cx, cy, Ez, items, kv, lerp, measure, numOf, para, txt, type Box, type Ctx } from './fxE10HalfKit'
import { A, chunks, clean, fit, reveal, runLine, splitKey, typed } from './fxE2tKit'
import type { AnimFn, E2tStyleMod, Env, G, KwFn, MgFn, SubFn } from './fxE2tTypes'
import { boolParam, numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'
import { effectFontOptions } from './effectFonts'

const fonts = effectFontOptions()
const col = (key: string, label: string, def: string): MotionParamDef => ({ key, label, type: 'color', group: 'look', default: def })
const hudOn = [{ key: 'hud', is: [true] }]
const P: MotionParamDef[] = [
  col('white', '字色（暖白）', '#fffaf2'), col('rec', '录制红', '#ff3b30'), col('amber', '琥珀点缀', '#ffb020'), col('panel', '面板炭灰', '#16171b'),
  { key: 'headFont', label: '大字字体', type: 'select', group: 'look', default: 'heavy', options: fonts.map(([value, label]) => ({ value, label })) },
  { key: 'monoFont', label: '界面小字 / 时间码字体', type: 'select', group: 'look', default: 'bebas', options: fonts.map(([value, label]) => ({ value, label })) },
  { key: 'panelAlpha', label: '面板不透明度', type: 'range', group: 'look', default: 0.78, min: 0.3, max: 1, step: 0.01 },
  { key: 'shadow', label: '字的柔阴影', type: 'range', group: 'look', default: 1, min: 0, max: 2, step: 0.05 },
  { key: 'radius', label: '面板圆角', type: 'range', group: 'look', default: 1, min: 0, max: 2.5, step: 0.05 },
  { key: 'hud', label: '取景器角标和 REC 计时常驻', type: 'toggle', group: 'look', default: true },
  { key: 'hudTextScale', label: '取景器时间码和参数字号倍数', type: 'range', group: 'look', default: 1, min: .85, max: 1.4, step: .05, when: hudOn },
  { key: 'hudAlpha', label: '取景器元素不透明度', type: 'range', group: 'look', default: 0.85, min: 0.2, max: 1, step: 0.01, when: hudOn },
  { key: 'grid', label: '取景器三分线', type: 'toggle', group: 'look', default: false, when: hudOn },
  { key: 'vignette', label: '主画面暗角', type: 'range', group: 'look', default: 0.25, min: 0, max: 1, step: 0.05 }
]
type Pal = { white: string; rec: string; amber: string; panel: string; head: string; mono: string; pa: number; sh: number; rad: number; hud: boolean; hudTextScale: number; hudA: number; grid: boolean; vig: number }
function palette(v: MotionValues): Pal {
  const s = (k: string, d: string): string => strParam(v, k, d) || d
  return {
    white: s('white', '#fffaf2'), rec: s('rec', '#ff3b30'), amber: s('amber', '#ffb020'), panel: s('panel', '#16171b'),
    head: s('headFont', 'heavy'), mono: s('monoFont', 'bebas'), pa: numParam(v, 'panelAlpha', 0.78), sh: numParam(v, 'shadow', 1), rad: numParam(v, 'radius', 1),
    hud: boolParam(v, 'hud', true), hudTextScale: numParam(v,'hudTextScale',1), hudA: numParam(v, 'hudAlpha', 0.85), grid: boolParam(v, 'grid', false), vig: numParam(v, 'vignette', 0.25)
  }
}
const pal = (e: Env): Pal => e.p as unknown as Pal
const grow = (g: G, d: number, dur: number): number => Ez.out3(clamp((g.lt - d) / dur))
const jw = (ws: string[]): string => ws.join('')
const isNum = (s: string): boolean => /^[\d\s.,:%+×x/]+$/.test(s)

// ── 画法零件 ─────────────────────────────────────────────────────────

/** 暖白粗黑字 + 柔阴影（不描粗边，阴影让它在亮画面上也读得出） */
function W(g: Env, s: string, x: number, y: number, size: number, color?: string, o: { align?: CanvasTextAlign; a?: number; font?: string; maxW?: number } = {}): number {
  const p = pal(g)
  const c = g.c
  c.save()
  if (p.sh > 0) {
    c.shadowColor = `rgba(0,0,0,${(0.55 * Math.min(1, p.sh)).toFixed(3)})`
    c.shadowBlur = size * 0.28 * p.sh
    c.shadowOffsetY = size * 0.05 * p.sh
  }
  const w = txt(c, s, x, y, o.font ?? (isNum(s) ? p.mono : p.head), size, color ?? p.white, { align: o.align, alpha: o.a, maxW: o.maxW })
  c.restore()
  return w
}
/** 界面小字（时间码、标签）：窄体、字距拉开 */
const M = (g: Env, s: string, x: number, y: number, size: number, color?: string, o: { align?: CanvasTextAlign; a?: number } = {}): number =>
  txt(g.c, s, x, y, pal(g).mono, size, color ?? pal(g).white, { align: o.align, alpha: o.a, spacing: 0.14 })
/** 炭灰半透明圆角面板 + 细白边 */
function panel(g: Env, b: Box, o: { fill?: string; edge?: string; r?: number; a?: number } = {}): void {
  const p = pal(g)
  const c = g.c
  const r = Math.min(b.w, b.h) * 0.5 * clamp((o.r ?? 0.14) * p.rad, 0, 1)
  c.save()
  c.globalAlpha *= o.a ?? 1
  c.shadowColor = 'rgba(0,0,0,0.28)'
  c.shadowBlur = g.S * 0.02
  c.shadowOffsetY = g.S * 0.006
  c.beginPath()
  c.roundRect(b.x, b.y, b.w, b.h, r)
  c.fillStyle = o.fill ?? alpha(p.panel, p.pa)
  c.fill()
  c.shadowColor = 'transparent'
  c.lineWidth = Math.max(1, g.S * 0.0014)
  c.strokeStyle = o.edge ?? alpha(p.white, 0.22)
  c.stroke()
  c.restore()
}
/** 取景器角标 */
function corners(g: Env, b: Box, color: string, len: number, lw: number): void {
  const c = g.c
  c.save()
  c.strokeStyle = color
  c.lineWidth = lw
  c.lineCap = 'square'
  for (const [x, y, sx, sy] of [[b.x, b.y, 1, 1], [b.x + b.w, b.y, -1, 1], [b.x, b.y + b.h, 1, -1], [b.x + b.w, b.y + b.h, -1, -1]] as const) {
    c.beginPath()
    c.moveTo(x + sx * len, y)
    c.lineTo(x, y)
    c.lineTo(x, y + sy * len)
    c.stroke()
  }
  c.restore()
}
function recDot(g: Env, x: number, y: number, r: number, blink = true): void {
  const c = g.c
  c.save()
  c.globalAlpha *= blink && Math.floor(g.t * 1.6) % 2 ? 0.35 : 1
  c.fillStyle = pal(g).rec
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.fill()
  c.restore()
}
const tc = (sec: number): string => {
  const s = Math.max(0, sec)
  const f = Math.floor((s % 1) * 25)
  return `00:${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}:${String(f).padStart(2, '0')}`
}
/** 琥珀下划线（长出来） */
function underline(g: Env, x: number, y: number, w: number, k: number, color?: string): void {
  const c = g.c
  c.save()
  c.fillStyle = color ?? pal(g).amber
  c.beginPath()
  c.roundRect(x, y, Math.max(0, w * k), Math.max(3, g.S * 0.007), g.S * 0.004)
  c.fill()
  c.restore()
}
const fitIn = (b: Box, ar: number): Box => {
  const w = Math.min(b.w, b.h * ar)
  const h = w / ar
  return { x: cx(b) - w / 2, y: cy(b) - h / 2, w, h }
}
/** 一个圆环（细） */
function ring(g: Env, x: number, y: number, r: number, frac: number, color: string, lw: number): void {
  const c = g.c
  c.save()
  c.lineCap = 'round'
  c.lineWidth = lw
  c.strokeStyle = alpha(pal(g).white, 0.18)
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.stroke()
  c.strokeStyle = color
  c.beginPath()
  c.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(frac))
  c.stroke()
  c.restore()
}
/** 场记板（拍板 + 板身），返回板身框 */
function slateBox(g: G, b: Box, ang: number): Box {
  const p = pal(g)
  const c = g.c
  const top = { x: b.x, y: b.y, w: b.w, h: b.h * 0.22 }
  c.save()
  A.rotate(c, top, ang, 0, 1)
  panel(g, top, { fill: '#1b1b1f', r: 0.1 })
  c.save()
  c.beginPath()
  c.roundRect(top.x, top.y, top.w, top.h, Math.min(top.w, top.h) * 0.1)
  c.clip()
  for (let i = -1; i < 8; i += 1) {
    c.fillStyle = p.white
    c.beginPath()
    c.moveTo(top.x + (top.w / 7) * i, top.y + top.h)
    c.lineTo(top.x + (top.w / 7) * (i + 0.5), top.y)
    c.lineTo(top.x + (top.w / 7) * (i + 0.85), top.y)
    c.lineTo(top.x + (top.w / 7) * (i + 0.35), top.y + top.h)
    c.fill()
  }
  c.restore()
  c.restore()
  const body = { x: b.x, y: b.y + b.h * 0.25, w: b.w, h: b.h * 0.75 }
  panel(g, body, { fill: '#1b1b1f', r: 0.06 })
  c.save()
  c.strokeStyle = alpha(p.white, 0.3)
  c.lineWidth = 1
  c.beginPath()
  c.moveTo(body.x, body.y + body.h * 0.62)
  c.lineTo(body.x + body.w, body.y + body.h * 0.62)
  c.moveTo(body.x + body.w * 0.5, body.y + body.h * 0.62)
  c.lineTo(body.x + body.w * 0.5, body.y + body.h)
  c.stroke()
  c.restore()
  return body
}
const slateAngle = (g: G, d = 0.15): number => -(1 - Ez.out3(clamp((g.lt - d) / 0.22))) * 0.45

// ── 关键词（20）────────────────────────────────────────────────────────

const KW: Record<string, KwFn> = {
  headline: (g, b, ws) => {
    const s = jw(ws)
    const p = pal(g)
    const size = fit(g.c, s, p.head, Math.min(b.h * 0.6, g.S * 0.13), b.w * 0.9)
    const y = b.y + b.h - size * 0.95
    const w = W(g, s, cx(b), y, size, p.white, { a: grow(g, 0, 0.25) })
    underline(g, cx(b) - w / 2, y + size * 0.62, w, grow(g, 0.12, 0.35))
  },
  slate: (g, b, ws) => {
    const p = pal(g)
    const s = jw(ws)
    const w = Math.min(b.w * 0.8, g.S * 0.60)
    const h = Math.min(b.h * 0.95, w * 0.5)
    const body = slateBox(g, { x: cx(b) - w / 2, y: b.y + b.h - h, w, h }, slateAngle(g))
    M(g, 'SCENE', body.x + body.w * 0.05, body.y + body.h * 0.16, body.h * 0.15, alpha(p.white, 0.88), { align: 'left' })
    W(g, s, cx(body), body.y + body.h * 0.36, fit(g.c, s, p.head, body.h * 0.3, body.w * 0.9), p.white)
    M(g, `TAKE ${(g.seed % 9) + 1}`, body.x + body.w * 0.25, body.y + body.h * 0.82, body.h * 0.16, p.amber)
    M(g, tc(g.t), body.x + body.w * 0.75, body.y + body.h * 0.82, body.h * 0.147, p.white)
  },
  framed: (g, b, ws) => {
    const p = pal(g)
    const s = jw(ws)
    const size = fit(g.c, s, p.head, Math.min(b.h * 0.5, g.S * 0.11), b.w * 0.78)
    const w = measure(g.c, s, p.head, size) + size * 1.2
    const h = size * 1.6
    const k = lerp(1.5, 1, Ez.out3(grow(g, 0, 0.35)))
    const fb = { x: cx(b) - (w * k) / 2, y: b.y + b.h - h * 0.5 - (h * k) / 2 - size * 0.2, w: w * k, h: h * k }
    corners(g, fb, p.white, size * 0.4, Math.max(2, g.S * 0.004))
    W(g, s, cx(b), cy(fb), size, p.white, { a: grow(g, 0.15, 0.25) })
  },
  timecode: (g, b, ws) => {
    const p = pal(g)
    const s = jw(ws)
    const size = fit(g.c, s, p.head, Math.min(b.h * 0.5, g.S * 0.12), b.w * 0.9)
    const y = b.y + b.h - size * 0.7
    W(g, s, cx(b), y, size, p.white, { a: grow(g, 0.1, 0.25) })
    const ts = size * 0.3
    const tw = measure(g.c, tc(g.t), p.mono, ts) + ts * 2.2
    panel(g, { x: cx(b) - tw / 2, y: y - size * 0.75 - ts * 1.3, w: tw, h: ts * 1.6 }, { r: 0.5 })
    recDot(g, cx(b) - tw / 2 + ts * 0.9, y - size * 0.75 - ts * 0.5, ts * 0.3)
    M(g, tc(g.t), cx(b) + ts * 0.4, y - size * 0.75 - ts * 0.5, ts, p.white)
  },
  duo: (g, b, ws) => {
    const p = pal(g)
    const [a = '', c2 = ''] = ws.length > 1 ? ws : ['', ws[0] ?? '']
    const s2 = fit(g.c, c2, p.head, Math.min(b.h * 0.55, g.S * 0.14), b.w * 0.92)
    const s1 = Math.min(s2 * 0.42, fit(g.c, a, p.head, g.S * 0.05, b.w * 0.8))
    const y2 = b.y + b.h - s2 * 0.6
    if (a) W(g, a, cx(b), y2 - s2 * 0.5 - s1 * 0.8, s1, p.amber, { a: grow(g, 0, 0.2) })
    g.c.save()
    g.c.translate(0, (1 - grow(g, 0.1, 0.35)) * s2 * 0.3)
    W(g, c2, cx(b), y2, s2, p.white, { a: grow(g, 0.1, 0.25) })
    g.c.restore()
  },
  record: (g, b, ws) => {
    const p = pal(g)
    const s = jw(ws)
    const size = fit(g.c, s, p.head, Math.min(b.h * 0.5, g.S * 0.11), b.w * 0.75)
    const w = measure(g.c, s, p.head, size)
    const y = b.y + b.h - size * 0.75
    const x0 = cx(b) - (w + size * 1.1) / 2
    recDot(g, x0 + size * 0.32, y, size * 0.26)
    M(g, 'REC', x0 + size * 0.32, y - size * 0.62, size * 0.26, p.rec)
    W(g, reveal(s, grow(g, 0.1, 0.4)), x0 + size * 1.1, y, size, p.white, { align: 'left' })
  },
  stripe: (g, b, ws) => {
    const p = pal(g)
    const s = jw(ws)
    const h = Math.min(b.h * 0.5, g.S * 0.1)
    const k = Ez.io3(grow(g, 0, 0.35))
    const bb = { x: b.x + b.w * (1 - k) * 0.5, y: b.y + b.h - h * 1.1, w: b.w * k, h }
    g.c.save()
    g.c.beginPath()
    g.c.roundRect(bb.x, bb.y, bb.w, bb.h, h * 0.12 * p.rad)
    g.c.clip()
    g.c.fillStyle = '#1b1b1f'
    g.c.fillRect(bb.x, bb.y, bb.w, bb.h)
    for (let x = bb.x - h; x < bb.x + bb.w; x += h * 0.9) {
      g.c.fillStyle = alpha(p.white, 0.9)
      g.c.beginPath()
      g.c.moveTo(x, bb.y + bb.h)
      g.c.lineTo(x + h * 0.45, bb.y)
      g.c.lineTo(x + h * 0.7, bb.y)
      g.c.lineTo(x + h * 0.25, bb.y + bb.h)
      g.c.fill()
    }
    g.c.restore()
    const size = fit(g.c, s, p.head, h * 0.6, b.w * 0.6)
    const tw = measure(g.c, s, p.head, size) + size
    panel(g, { x: cx(b) - tw / 2, y: bb.y + h * 0.12, w: tw, h: h * 0.76 }, { fill: p.amber, edge: 'transparent', r: 0.2 })
    txt(g.c, s, cx(b), cy(bb), p.head, size, '#1b1b1f', { alpha: grow(g, 0.25, 0.2) })
  },
  focus: (g, b, ws) => {
    const p = pal(g)
    const s = jw(ws)
    const size = fit(g.c, s, p.head, Math.min(b.h * 0.5, g.S * 0.12), b.w * 0.8)
    const y = b.y + b.h - size * 0.85
    const k = grow(g, 0, 0.5)
    const blur = (1 - k) * size * 0.12
    g.c.save()
    if (blur > 0.4) g.c.filter = `blur(${blur.toFixed(1)}px)`
    W(g, s, cx(b), y, size, p.white)
    g.c.restore()
    const w = measure(g.c, s, p.head, size) + size * 0.8
    const sc = lerp(1.35, 1, k)
    const fb = { x: cx(b) - (w * sc) / 2, y: y - (size * 1.3 * sc) / 2, w: w * sc, h: size * 1.3 * sc }
    corners(g, fb, k >= 1 ? p.amber : p.white, size * 0.28, Math.max(2, g.S * 0.0035))
    if (k >= 1) M(g, 'AF ●', fb.x + fb.w, fb.y - size * 0.18, size * 0.22, p.amber, { align: 'right' })
  },
  countdown: (g, b, ws) => {
    const p = pal(g)
    const s = jw(ws)
    const r = Math.min(b.h * 0.42, g.S * 0.075)
    const size = fit(g.c, s, p.head, r * 1.2, b.w - r * 3)
    const total = measure(g.c, s, p.head, size) + r * 2.6
    const x0 = cx(b) - total / 2
    const y = b.y + b.h - r * 1.15
    panel(g, { x: x0, y: y - r, w: r * 2, h: r * 2 }, { r: 1 })
    const n = Math.max(1, 3 - Math.floor(g.lt / 0.5))
    ring(g, x0 + r, y, r * 0.78, 1 - ((g.lt / 0.5) % 1), p.amber, r * 0.12)
    M(g, String(n), x0 + r, y, r * 0.9, p.white)
    W(g, s, x0 + r * 2.6, y, size, p.white, { align: 'left', a: grow(g, 0.2, 0.25) })
  },
  ticker: (g, b, ws) => {
    const p = pal(g)
    const s = `${jw(ws)}`
    const h = Math.min(b.h * 0.45, g.S * 0.085)
    const bb = { x: b.x, y: b.y + b.h - h * 1.1, w: b.w, h }
    panel(g, bb, { r: 0.5 })
    g.c.save()
    g.c.beginPath()
    g.c.rect(bb.x + h * 1.6, bb.y, bb.w - h * 1.8, bb.h)
    g.c.clip()
    const size = h * 0.5
    const unit = measure(g.c, s, p.head, size) + h * 1.5
    const off = (g.lt * g.S * 0.12) % unit
    for (let x = bb.x + h * 1.8 - off; x < bb.x + bb.w; x += unit) {
      W(g, s, x, cy(bb), size, p.white, { align: 'left' })
      g.c.fillStyle = p.amber
      g.c.beginPath()
      g.c.arc(x + unit - h * 0.75, cy(bb), h * 0.08, 0, Math.PI * 2)
      g.c.fill()
    }
    g.c.restore()
    panel(g, { x: bb.x + h * 0.15, y: bb.y + h * 0.15, w: h * 1.3, h: h * 0.7 }, { fill: p.rec, edge: 'transparent', r: 0.5 })
    M(g, 'LIVE', bb.x + h * 0.8, cy(bb), h * 0.32, p.white)
  },
  lower: (g, b, ws, side) => {
    const p = pal(g)
    const [a = '', c2 = ''] = ws.length > 1 ? ws : [ws[0] ?? '', '']
    const s1 = fit(g.c, a, p.head, g.S * 0.06, b.w * 0.82)
    const w = Math.min(b.w, Math.max(measure(g.c, a, p.head, s1), measure(g.c, c2, p.head, s1 * 0.5)) + s1 * 1.2)
    const h = s1 * (c2 ? 2.3 : 1.6)
    const x = side === 'L' ? b.x + b.w - w : b.x
    const y = g.head.y + g.head.h * 0.55
    const k = Ez.out3(grow(g, 0, 0.35))
    g.c.save()
    A.clip(g.c, { x, y, w, h }, k, side === 'L' ? 'r' : 'l', 4)
    panel(g, { x, y, w, h }, { r: 0.12 })
    g.c.fillStyle = p.amber
    g.c.fillRect(side === 'L' ? x + w - s1 * 0.16 : x, y, s1 * 0.16, h)
    W(g, a, x + s1 * 0.6, y + s1 * 0.82, s1, p.white, { align: 'left' })
    if (c2) M(g, c2, x + s1 * 0.6, y + s1 * 1.75, s1 * 0.45, alpha(p.white, 0.75), { align: 'left' })
    g.c.restore()
  },
  chips: (g, b, ws, side) => {
    const p = pal(g)
    const rh = Math.min(b.h / Math.max(1, ws.length), g.S * 0.085)
    const top = cy(b) - (rh * ws.length) / 2
    ws.forEach((w, i) => {
      const size = fit(g.c, w, p.head, rh * 0.42, b.w * 0.85)
      const ww = measure(g.c, w, p.head, size) + size * 1.6
      const bb = { x: side === 'L' ? b.x + b.w - ww : b.x, y: top + rh * i + rh * 0.12, w: ww, h: rh * 0.76 }
      const k = grow(g, i * 0.12, 0.28)
      g.c.save()
      g.c.globalAlpha *= k
      g.c.translate((side === 'L' ? 1 : -1) * (1 - k) * g.S * 0.04, 0)
      panel(g, bb, { r: 1 })
      g.c.fillStyle = i === 0 ? p.amber : alpha(p.white, 0.5)
      g.c.beginPath()
      g.c.arc(bb.x + size * 0.55, cy(bb), size * 0.16, 0, Math.PI * 2)
      g.c.fill()
      txt(g.c, w, bb.x + size * 0.95, cy(bb), p.head, size, p.white, { align: 'left' })
      g.c.restore()
    })
  },
  cue: (g, b, ws, side) => {
    const p = pal(g)
    const w = Math.min(b.w * 0.95, g.S * 0.46)
    const rh = Math.min(g.S * 0.07, (b.h * 0.8) / (ws.length + 1))
    const h = rh * (ws.length + 1.1)
    const x = side === 'L' ? b.x + b.w - w : b.x
    const bb = { x, y: cy(b) - h / 2, w, h }
    panel(g, bb)
    M(g, 'PROMPTER', bb.x + rh * 0.4, bb.y + rh * 0.45, rh * 0.26, alpha(p.white, 0.55), { align: 'left' })
    const cur = Math.min(ws.length - 1, Math.floor(g.lt / 0.8))
    ws.forEach((s, i) => {
      const y = bb.y + rh * (i + 1.25)
      if (i === cur) g.c.fillStyle = alpha(p.amber, 0.18)
      if (i === cur) g.c.fillRect(bb.x + 2, y - rh * 0.42, bb.w - 4, rh * 0.84)
      txt(g.c, s, bb.x + rh * 0.4, y, p.head, fit(g.c, s, p.head, rh * 0.42, bb.w - rh * 0.8), i === cur ? p.white : alpha(p.white, 0.45), { align: 'left', alpha: grow(g, i * 0.1, 0.25) })
    })
  },
  levels: (g, b, ws, side) => {
    const p = pal(g)
    const s = jw(ws)
    const size = fit(g.c, s, p.head, g.S * 0.06, b.w * 0.9)
    const x = side === 'L' ? b.x + b.w : b.x
    const y = cy(b)
    W(g, s, x, y - size * 0.9, size, p.white, { align: side === 'L' ? 'right' : 'left', a: grow(g, 0, 0.2) })
    const n = 16
    const bw = Math.min(b.w * 0.9, g.S * 0.36)
    const x0 = side === 'L' ? x - bw : x
    for (let i = 0; i < n; i += 1) {
      const lvl = 0.55 + 0.4 * Math.sin(g.t * 7 + i * 0.6) * Math.sin(g.t * 2.3 + i * 0.2)
      const on = i / n < lvl * grow(g, 0.1, 0.4)
      g.c.fillStyle = on ? (i > n * 0.8 ? p.rec : i > n * 0.6 ? p.amber : p.white) : alpha(p.white, 0.18)
      g.c.beginPath()
      g.c.roundRect(x0 + (bw / n) * i, y, bw / n - 3, g.S * 0.03, 2)
      g.c.fill()
    }
    M(g, '-12 dB', side === 'L' ? x0 : x0 + bw, y + g.S * 0.055, g.S * 0.02, alpha(p.white, 0.7), { align: side === 'L' ? 'left' : 'right' })
  },
  memo: (g, b, ws, side) => {
    const p = pal(g)
    const s = jw(ws)
    const w = Math.min(b.w * 0.95, g.S * 0.42)
    const h = Math.min(b.h * 0.6, w * 0.6)
    const x = side === 'L' ? b.x + b.w - w : b.x
    const bb = { x, y: cy(b) - h / 2, w, h }
    panel(g, bb)
    g.c.fillStyle = p.amber
    g.c.fillRect(bb.x + h * 0.1, bb.y + h * 0.14, h * 0.06, h * 0.2)
    M(g, 'NOTE · 拍摄备注', bb.x + h * 0.24, bb.y + h * 0.24, h * 0.1, alpha(p.white, 0.7), { align: 'left' })
    para(g.c, typed(s, g.lt, 12), { x: bb.x + h * 0.12, y: bb.y + h * 0.42, w: bb.w - h * 0.24, h: h * 0.5 }, p.head, Math.min(g.S * 0.045, h * 0.17), p.white, 2)
  },
  shotlist: (g, b, ws, side) => {
    const p = pal(g)
    const w = Math.min(b.w * 0.95, g.S * 0.44)
    const rh = Math.min(g.S * 0.075, (b.h * 0.8) / (ws.length + 1))
    const h = rh * (ws.length + 1)
    const x = side === 'L' ? b.x + b.w - w : b.x
    const bb = { x, y: cy(b) - h / 2, w, h }
    panel(g, bb)
    M(g, 'SHOT LIST', bb.x + rh * 0.4, bb.y + rh * 0.45, rh * 0.26, alpha(p.white, 0.55), { align: 'left' })
    ws.forEach((s, i) => {
      const y = bb.y + rh * (i + 1.35)
      const k = grow(g, 0.2 + i * 0.3, 0.2)
      const bs = rh * 0.42
      g.c.strokeStyle = alpha(p.white, 0.6)
      g.c.lineWidth = 1.5
      g.c.strokeRect(bb.x + rh * 0.4, y - bs / 2, bs, bs)
      if (k > 0.5) {
        g.c.strokeStyle = p.amber
        g.c.lineWidth = bs * 0.2
        g.c.lineCap = 'round'
        g.c.beginPath()
        g.c.moveTo(bb.x + rh * 0.4 + bs * 0.2, y)
        g.c.lineTo(bb.x + rh * 0.4 + bs * 0.45, y + bs * 0.25)
        g.c.lineTo(bb.x + rh * 0.4 + bs * 0.9, y - bs * 0.3)
        g.c.stroke()
      }
      txt(g.c, s, bb.x + rh * 0.4 + bs * 1.7, y, p.head, fit(g.c, s, p.head, rh * 0.42, bb.w - rh - bs * 1.7), p.white, { align: 'left', alpha: 0.5 + 0.5 * k })
    })
  },
  pointer: (g, b, ws, side) => {
    const p = pal(g)
    const s = jw(ws)
    const size = fit(g.c, s, p.head, g.S * 0.06, b.w * 0.8)
    const w = measure(g.c, s, p.head, size) + size * 1.2
    const tx = side === 'L' ? b.x + b.w - w - g.S * 0.06 : b.x + g.S * 0.06
    const ty = g.head.y + g.head.h * 0.05
    panel(g, { x: tx, y: ty - size * 0.8, w, h: size * 1.6 }, { r: 0.4 })
    txt(g.c, s, tx + w / 2, ty, p.head, size, p.white, { alpha: grow(g, 0.2, 0.2) })
    const k = grow(g, 0.15, 0.4)
    const x0 = side === 'L' ? tx + w : tx
    const y0 = ty + size * 0.4
    const x1 = side === 'L' ? g.head.x + g.head.w * 0.05 : g.head.x + g.head.w * 0.95
    const y1 = g.head.y + g.head.h * 0.45
    g.c.save()
    g.c.strokeStyle = p.white
    g.c.lineWidth = Math.max(2, g.S * 0.003)
    g.c.beginPath()
    g.c.moveTo(x0, y0)
    g.c.lineTo(lerp(x0, x1, k), lerp(y0, y1, k))
    g.c.stroke()
    g.c.fillStyle = p.amber
    g.c.beginPath()
    g.c.arc(lerp(x0, x1, k), lerp(y0, y1, k), g.S * 0.008, 0, Math.PI * 2)
    g.c.fill()
    g.c.restore()
  },
  stat: (g, b, ws, side) => {
    const p = pal(g)
    const [v0 = '10', lab = ''] = ws
    const size = fit(g.c, v0, p.mono, g.S * 0.16, b.w * 0.85)
    const x = side === 'L' ? b.x + b.w : b.x
    const y = cy(b) - size * 0.1
    W(g, countText(v0, grow(g, 0, 0.8)), x, y, size, p.white, { align: side === 'L' ? 'right' : 'left', font: p.mono })
    const lw = measure(g.c, v0, p.mono, size)
    underline(g, side === 'L' ? x - lw : x, y + size * 0.5, lw, grow(g, 0.3, 0.3))
    if (lab) W(g, lab, x, y + size * 0.85, fit(g.c, lab, p.head, size * 0.24, b.w), alpha(p.white, 0.9), { align: side === 'L' ? 'right' : 'left', a: grow(g, 0.4, 0.3) })
  },
  corner: (g, b, ws, side) => {
    const p = pal(g)
    const s = jw(ws)
    const size = fit(g.c, s, p.head, g.S * 0.065, b.w * 0.75)
    const w = measure(g.c, s, p.head, size) + size * 1.2
    const h = size * 1.55
    const x = side === 'L' ? b.x + b.w - w : b.x
    const y = g.head.y + g.head.h * 0.3
    const k = Ez.back(grow(g, 0, 0.3))
    g.c.save()
    A.scale(g.c, { x, y, w, h }, k, 0.4, (q) => q, side === 'L' ? 1 : 0, 0.5)
    panel(g, { x, y, w, h }, { fill: p.amber, edge: 'transparent', r: 0.18 })
    txt(g.c, s, x + w / 2, y + h / 2, p.head, size, '#1b1b1f')
    g.c.restore()
  },
  steps: (g, b, ws, side) => {
    const p = pal(g)
    const xs = ws.slice(0, 4)
    const rh = Math.min(b.h / Math.max(1, xs.length), g.S * 0.09)
    const top = cy(b) - (rh * xs.length) / 2
    xs.forEach((s, i) => {
      const k = grow(g, i * 0.2, 0.25)
      const y = top + rh * (i + 0.5)
      const r = rh * 0.3
      const x = side === 'L' ? b.x + b.w - r : b.x + r
      g.c.save()
      g.c.globalAlpha *= k
      panel(g, { x: x - r, y: y - r, w: r * 2, h: r * 2 }, { fill: i === 0 ? p.amber : alpha(p.panel, p.pa), r: 1 })
      M(g, String(i + 1), x, y, r * 1.1, i === 0 ? '#1b1b1f' : p.white)
      W(g, s, side === 'L' ? x - r * 1.6 : x + r * 1.6, y, fit(g.c, s, p.head, rh * 0.42, b.w - r * 3.4), p.white, { align: side === 'L' ? 'right' : 'left' })
      g.c.restore()
    })
  }
}

// ── 字幕（20）────────────────────────────────────────────────────────

const sf = (g: G): string => strParam(g.v, 'subFont', 'heavy') || 'heavy'
const ss = (g: G): number => g.S * 0.054 * numParam(g.v, 'subSize', 1)
const sc = (g: G): string => strParam(g.v, 'subColor', '#fffaf2') || '#fffaf2'
const sk = (g: G): string => strParam(g.v, 'subStroke', '#16171b') || '#16171b'
const sIn = (g: G, d = 0, dur = 0.2): number => Ez.out3(clamp((g.lt - d) / dur))
/** 字幕：柔阴影 + 很细的描边（深底色），亮画面上读得清 */
const R = (g: G, s: string, size: number, color?: string, font?: string, dy = 0) => ({ s, font: font ?? sf(g), size, color: color ?? sc(g), dy, o: { stroke: alpha(sk(g), 0.85), strokeW: size * 0.1 } })
function shadowed(g: G, fn: () => void): void {
  const c = g.c
  c.save()
  c.shadowColor = 'rgba(0,0,0,0.6)'
  c.shadowBlur = ss(g) * 0.3
  c.shadowOffsetY = ss(g) * 0.05
  fn()
  c.restore()
}
function one(g: G, s: string, x: number, y: number, size: number, maxW: number, color?: string, font?: string): void {
  shadowed(g, () => txt(g.c, s, x, y, font ?? sf(g), fit(g.c, s, font ?? sf(g), size, maxW), color ?? sc(g), { stroke: alpha(sk(g), 0.85), strokeW: size * 0.1 }))
}
function row(g: G, t0: string, key: string, b: Box, kmul: number, kcol?: string, kfont?: string): { kb: Box | null; boxes: Box[] } {
  const [a, k, c2] = splitKey(clean(t0), key)
  const s = ss(g)
  let boxes: Box[] = []
  shadowed(g, () => {
    boxes = runLine(g.c, [R(g, a, s), R(g, k, s * kmul, kcol ?? pal(g).amber, kfont), R(g, c2, s)], cx(b), cy(b), b.w, s * 0.15)
  })
  return { kb: k ? (boxes[a ? 1 : 0] ?? null) : null, boxes }
}
const behind = (g: G, fn: () => void): void => {
  g.c.save()
  g.c.globalCompositeOperation = 'destination-over'
  fn()
  g.c.restore()
}
const SUBS: Record<string, SubFn> = {
  clean: (g, t, key, b) => void row(g, t, key, b, 1.3 * lerp(1.2, 1, Ez.out3(sIn(g, 0, 0.3)))),
  under: (g, t0, key, b) => {
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    if (!k) return one(g, a, cx(b), cy(b), s, b.w)
    one(g, k, cx(b), cy(b) - s * 0.42, s * 1.8, b.w, pal(g).amber)
    one(g, a + c2, cx(b), cy(b) + s * 0.92, s * 0.6, b.w)
  },
  over: (g, t0, key, b) => {
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    if (!k) return one(g, a, cx(b), cy(b), s, b.w)
    one(g, a + c2, cx(b), cy(b) - s * 0.95, s * 0.6, b.w)
    one(g, k, cx(b), cy(b) + s * 0.35, s * 1.8, b.w, pal(g).amber)
  },
  sandwich: (g, t0, key, b) => {
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    if (!k) return one(g, a, cx(b), cy(b), s, b.w)
    if (a) one(g, a, cx(b), cy(b) - s * 1.1, s * 0.58, b.w)
    one(g, k, cx(b), cy(b), s * 1.6, b.w, sc(g))
    const kw = measure(g.c, k, sf(g), fit(g.c, k, sf(g), s * 1.6, b.w))
    underline(g, cx(b) - kw / 2, cy(b) + s * 0.62, kw, sIn(g, 0.1, 0.3))
    if (c2) one(g, c2, cx(b), cy(b) + s * 1.2, s * 0.58, b.w)
  },
  recbar: (g, t0, key, b) => {
    const s = ss(g)
    const { boxes } = row(g, t0, key, { ...b, x: b.x + s, w: b.w - s }, 1.2, pal(g).white)
    const x = (boxes[0]?.x ?? cx(b)) - s * 0.5
    recDot(g, x, cy(b), s * 0.18)
  },
  boxkey: (g, t0, key, b) => {
    const { kb } = row(g, t0, key, b, 1.15, sc(g))
    if (kb) behind(g, () => panel(g, { x: kb.x - ss(g) * 0.2, y: kb.y, w: (kb.w + ss(g) * 0.4) * sIn(g, 0, 0.25), h: kb.h }, { r: 0.3 }))
  },
  underline: (g, t0, key, b) => {
    const { kb } = row(g, t0, key, b, 1.15, sc(g))
    if (kb) underline(g, kb.x, kb.y + kb.h * 0.95, kb.w, sIn(g, 0.05, 0.35))
  },
  karaoke: (g, t0, key, b) => {
    const cs = chunks(clean(t0))
    const s = ss(g)
    shadowed(g, () => runLine(g.c, cs.map((x, i) => R(g, x, s, g.lt >= i * 0.26 ? (key && x.includes(key) ? pal(g).amber : sc(g)) : alpha(sc(g), 0.4))), cx(b), cy(b), b.w, s * 0.08))
  },
  line2: (g, t0, key, b) => {
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    if (!k) return one(g, a, cx(b), cy(b), s, b.w)
    one(g, a, cx(b), cy(b) - s * 0.85, s * 0.76, b.w)
    one(g, k + c2, cx(b), cy(b) + s * 0.45, s * 1.55, b.w, pal(g).amber)
  },
  split: (g, t0, key, b) => {
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    if (!k) return one(g, a, cx(b), cy(b), s, b.w)
    const ks = fit(g.c, k, sf(g), s * 1.6, b.w * 0.42)
    const kw = measure(g.c, k, sf(g), ks)
    one(g, k, cx(b), cy(b), ks, b.w, pal(g).amber)
    shadowed(g, () => {
      txt(g.c, a, cx(b) - kw / 2 - s * 0.35, cy(b), sf(g), fit(g.c, a, sf(g), s * 0.6, b.w * 0.27), sc(g), { align: 'right' })
      txt(g.c, c2, cx(b) + kw / 2 + s * 0.35, cy(b), sf(g), fit(g.c, c2, sf(g), s * 0.6, b.w * 0.27), sc(g), { align: 'left' })
    })
  },
  cinema: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    shadowed(g, () => runLine(g.c, [{ s: a, font: p.mono, size: s * 0.9, color: sc(g), o: { spacing: 0.06 } }, { s: k, font: sf(g), size: s * 1.2, color: sc(g) }, { s: c2, font: p.mono, size: s * 0.9, color: sc(g), o: { spacing: 0.06 } }], cx(b), cy(b), b.w, s * 0.2))
  },
  timecode: (g, t0, key, b) => {
    const p = pal(g)
    const s = ss(g)
    M(g, tc(g.t), cx(b), cy(b) - s * 0.95, s * 0.36, alpha(p.white, 0.85))
    row(g, t0, key, { ...b, y: b.y + s * 0.15 }, 1.2)
  },
  prompter: (g, t0, key, b) => {
    const s = ss(g)
    const text = clean(t0)
    const w = Math.min(b.w, measure(g.c, text, sf(g), s) * 1.15 + s * 2)
    const bb = { x: cx(b) - w / 2, y: cy(b) - s * 0.9, w, h: s * 1.8 }
    panel(g, bb, { r: 0.3 })
    g.c.save()
    g.c.beginPath()
    g.c.rect(bb.x, bb.y, bb.w, bb.h)
    g.c.clip()
    g.c.translate(0, (1 - sIn(g, 0, 0.35)) * s * 1.4)
    row(g, t0, key, { ...b, w: w - s }, 1.15)
    g.c.restore()
  },
  focus: (g, t0, key, b) => {
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    let boxes: Box[] = []
    shadowed(g, () => {
      boxes = runLine(g.c, [R(g, a, s), { s: k, font: sf(g), size: s * 1.3, color: 'rgba(0,0,0,0)' }, R(g, c2, s)], cx(b), cy(b), b.w, s * 0.15)
    })
    const kb = k ? boxes[a ? 1 : 0] : null
    if (!kb) return
    const blur = (1 - sIn(g, 0, 0.5)) * s * 0.18
    g.c.save()
    if (blur > 0.4) g.c.filter = `blur(${blur.toFixed(1)}px)`
    one(g, k, cx(kb), cy(kb), s * 1.3 * (kb.w / Math.max(1, measure(g.c, k, sf(g), s * 1.3))), kb.w * 1.1, pal(g).amber)
    g.c.restore()
  },
  bracket: (g, t0, key, b) => {
    const { kb } = row(g, t0, key, b, 1.15, sc(g))
    if (!kb) return
    const k = lerp(1.4, 1, sIn(g, 0, 0.3))
    const w = kb.w + ss(g) * 0.5
    const h = kb.h * 1.05
    corners(g, { x: cx(kb) - (w * k) / 2, y: cy(kb) - (h * k) / 2, w: w * k, h: h * k }, pal(g).amber, ss(g) * 0.25, Math.max(2, ss(g) * 0.06))
  },
  redkey: (g, t0, key, b) => void row(g, t0, key, b, 1.25, pal(g).rec),
  stack3: (g, t0, key, b) => {
    const cs = chunks(clean(t0))
    const n = Math.min(3, cs.length)
    const per = Math.ceil(cs.length / n)
    const lines = Array.from({ length: n }, (_, i) => cs.slice(i * per, (i + 1) * per).join(''))
    const s = ss(g) * 0.85
    lines.forEach((ln, i) => {
      const isK = Boolean(key) && ln.includes(key)
      one(g, ln, cx(b) + (i - (n - 1) / 2) * s * 1.2, cy(b) + (i - (n - 1) / 2) * s * 1.05, isK ? s * 1.2 : s, b.w * 0.8, isK ? pal(g).amber : undefined)
    })
  },
  type: (g, t0, key, b) => {
    const text = clean(t0)
    const shown = typed(text, g.lt, 16)
    row(g, shown + (shown.length < text.length && Math.floor(g.t * 3) % 2 ? '▍' : ''), key && shown.includes(key) ? key : '', b, 1.15)
  },
  count: (g, t0, key, b) => {
    const p = pal(g)
    const [a, k, c2] = splitKey(clean(t0), key)
    const s = ss(g)
    const num = /\d/.test(k)
    shadowed(g, () => runLine(g.c, [R(g, a, s), R(g, num ? countText(k, sIn(g, 0, 0.7)) : k, s * 1.5, p.amber, num ? p.mono : undefined), R(g, c2, s)], cx(b), cy(b), b.w, s * 0.15))
  },
  pop: (g, t0, key, b) => void row(g, t0, key, b, 1.3 * lerp(0.6, 1, Ez.back(sIn(g, 0, 0.3))), pal(g).amber)
}

// ── MG（21）──────────────────────────────────────────────────────────

/** MG 的面板：叠加时炭灰圆角卡；全屏时更大一点、加取景角标 */
function card(g: G, b: Box, full: boolean): Box {
  panel(g, b, { r: full ? 0.06 : 0.1 })
  if (full) corners(g, { x: b.x - g.S * 0.015, y: b.y - g.S * 0.015, w: b.w + g.S * 0.03, h: b.h + g.S * 0.03 }, alpha(pal(g).white, 0.5), g.S * 0.03, 2)
  return { x: b.x + b.w * 0.07, y: b.y + b.h * 0.1, w: b.w * 0.86, h: b.h * 0.8 }
}
const head = (g: G, b: Box, s: string): number => {
  const p = pal(g)
  const size = fit(g.c, s, p.head, Math.min(g.S * 0.05, b.h * 0.15), b.w)
  g.c.fillStyle = p.amber
  g.c.fillRect(b.x, b.y + size * 0.15, size * 0.12, size * 0.8)
  txt(g.c, s, b.x + size * 0.35, b.y + size * 0.55, p.head, size, p.white, { align: 'left', alpha: grow(g, 0, 0.25) })
  return size * 1.5
}
const MG: Record<string, MgFn> = {
  lens: (g, b0, d) => {
    const p = pal(g)
    const [lab = '看镜头', tip = ''] = d
    const r = Math.min(b0.w, b0.h) * 0.32
    const x = cx(b0)
    const y = cy(b0) - r * 0.15
    panel(g, { x: x - r, y: y - r, w: r * 2, h: r * 2 }, { r: 1 })
    for (let i = 1; i <= 3; i += 1) ring(g, x, y, r * (0.25 + i * 0.2), grow(g, i * 0.1, 0.4), i === 3 ? p.amber : alpha(p.white, 0.7), Math.max(2, g.S * 0.003))
    g.c.fillStyle = p.white
    g.c.beginPath()
    g.c.arc(x, y, r * 0.08 * (1 + 0.25 * Math.sin(g.t * 4)), 0, Math.PI * 2)
    g.c.fill()
    W(g, lab, x, y + r * 1.3, fit(g.c, lab, p.head, r * 0.28, b0.w), p.white)
    if (tip) M(g, tip, x, y - r * 1.18, r * 0.15, p.amber)
  },
  recbtn: (g, b0, d) => {
    const p = pal(g)
    const [, lab = ''] = d
    const r = Math.min(b0.w, b0.h) * 0.22
    const x = cx(b0)
    const y = cy(b0) - r * 0.4
    g.c.save()
    g.c.strokeStyle = p.white
    g.c.lineWidth = r * 0.1
    g.c.beginPath()
    g.c.arc(x, y, r, 0, Math.PI * 2)
    g.c.stroke()
    g.c.restore()
    const press = clamp((g.lt - 0.3) / 0.15)
    g.c.fillStyle = p.rec
    g.c.beginPath()
    const ir = r * lerp(0.78, 0.62, press)
    g.c.roundRect(x - ir, y - ir, ir * 2, ir * 2, ir * lerp(1, 0.35, press))
    g.c.fill()
    const tw = r * 2.6
    panel(g, { x: x - tw / 2, y: y + r * 1.35, w: tw, h: r * 0.6 }, { r: 0.5 })
    recDot(g, x - tw / 2 + r * 0.35, y + r * 1.65, r * 0.1)
    M(g, tc(Math.max(0, g.lt - 0.3)), x + r * 0.15, y + r * 1.65, r * 0.32, p.white)
    if (lab) W(g, lab, x, y + r * 2.4, fit(g.c, lab, p.head, r * 0.3, b0.w), p.white)
  },
  freetalk: (g, b0, d, full) => {
    const p = pal(g)
    const [mins = '10', lab = '先随便聊'] = d
    const b = card(g, fitIn(b0, 2.6), full)
    const top = b.y + head(g, b, lab)
    const n = Math.max(1, Math.min(20, numOf(mins) || 10))
    const fr = grow(g, 0.2, 1.6)
    const bar = { x: b.x, y: top + (b.y + b.h - top) * 0.2, w: b.w, h: (b.y + b.h - top) * 0.32 }
    g.c.fillStyle = alpha(p.white, 0.12)
    g.c.beginPath()
    g.c.roundRect(bar.x, bar.y, bar.w, bar.h, bar.h / 2)
    g.c.fill()
    g.c.fillStyle = p.amber
    g.c.beginPath()
    g.c.roundRect(bar.x, bar.y, Math.max(bar.h, bar.w * fr), bar.h, bar.h / 2)
    g.c.fill()
    for (let i = 0; i <= n; i += Math.max(1, Math.round(n / 5))) M(g, `${i}′`, bar.x + (bar.w * i) / n, bar.y + bar.h + g.S * 0.025, g.S * 0.02, alpha(p.white, 0.7))
    M(g, `${Math.round(n * fr)} 分钟`, bar.x + bar.w, top - g.S * 0.005, g.S * 0.03, p.white, { align: 'right' })
  },
  callgrid: (g, b0, d, full) => {
    const p = pal(g)
    const [lab = '视频通话', ...names] = d
    const b = fitIn(b0, 1.6)
    const cw = b.w / 2
    const ch = (b.h - g.S * 0.06) / 2
    for (let i = 0; i < 4; i += 1) {
      const k = grow(g, i * 0.12, 0.3)
      const cb = { x: b.x + cw * (i % 2) + 4, y: b.y + g.S * 0.06 + ch * Math.floor(i / 2) + 4, w: cw - 8, h: ch - 8 }
      g.c.save()
      g.c.globalAlpha *= k
      panel(g, cb, { r: 0.08 })
      const pict = i === 0 ? g.image(g.slot) : null
      if (pict) {
        g.c.save()
        g.c.beginPath()
        g.c.roundRect(cb.x + 2, cb.y + 2, cb.w - 4, cb.h - 4, 6)
        g.c.clip()
        const s = Math.max(cb.w / pict.iw, cb.h / pict.ih)
        g.c.drawImage(pict.img, cx(cb) - (pict.iw * s) / 2, cy(cb) - (pict.ih * s) / 2, pict.iw * s, pict.ih * s)
        g.c.restore()
      } else {
        g.c.fillStyle = alpha(p.white, 0.25)
        g.c.beginPath()
        g.c.arc(cx(cb), cy(cb) - cb.h * 0.08, cb.h * 0.15, 0, Math.PI * 2)
        g.c.fill()
        g.c.beginPath()
        g.c.ellipse(cx(cb), cb.y + cb.h * 0.9, cb.h * 0.26, cb.h * 0.2, 0, Math.PI, 0)
        g.c.fill()
      }
      if (i === 0) {
        g.c.strokeStyle = p.amber
        g.c.lineWidth = 2.5
        g.c.strokeRect(cb.x + 1, cb.y + 1, cb.w - 2, cb.h - 2)
      }
      M(g, names[i] ?? ['你', 'A', 'B', 'C'][i] ?? '', cb.x + 10, cb.y + cb.h - g.S * 0.02, g.S * 0.02, p.white, { align: 'left' })
      g.c.restore()
    }
    W(g, lab, b.x, b.y + g.S * 0.025, fit(g.c, lab, p.head, g.S * 0.038, b.w), p.white, { align: 'left' })
    void full
  },
  energy: (g, b0, d, full) => {
    const p = pal(g)
    const [pct = '120', lab = '能量拉满'] = d
    const b = card(g, fitIn(b0, 2.6), full)
    const top = b.y + head(g, b, lab)
    const max = 150
    const v = numOf(pct) || 120
    const fr = clamp(v / max) * grow(g, 0.2, 1)
    const bar = { x: b.x, y: top + (b.y + b.h - top) * 0.2, w: b.w, h: (b.y + b.h - top) * 0.32 }
    const n = 30
    for (let i = 0; i < n; i += 1) {
      const on = i / n < fr
      const over = i / n > 100 / max
      g.c.fillStyle = on ? (over ? p.rec : i / n > 0.5 ? p.amber : p.white) : alpha(p.white, 0.12)
      g.c.beginPath()
      g.c.roundRect(bar.x + (bar.w / n) * i, bar.y, bar.w / n - 3, bar.h, 2)
      g.c.fill()
    }
    const x100 = bar.x + (bar.w * 100) / max
    g.c.fillStyle = p.white
    g.c.fillRect(x100 - 1, bar.y - g.S * 0.012, 2, bar.h + g.S * 0.024)
    M(g, '平时 100%', x100, bar.y + bar.h + g.S * 0.025, g.S * 0.02, alpha(p.white, 0.75))
    W(g, `${Math.round(fr * max)}%`, bar.x + bar.w, top - g.S * 0.01, g.S * 0.045, fr * max > 100 ? p.rec : p.white, { align: 'right', font: p.mono })
  },
  cue: (g, b0, d) => {
    const p = pal(g)
    const [l, r] = [kv(d[0] ?? '逐字稿:念出来像机器'), kv(d[1] ?? '要点:像聊天')]
    const b = fitIn(b0, 2)
    const w = b.w * 0.47
      ;[l, r].forEach(([t1, t2], i) => {
        const bb = { x: i ? b.x + b.w - w : b.x, y: b.y, w, h: b.h }
        const k = grow(g, i * 0.25, 0.3)
        g.c.save()
        g.c.globalAlpha *= k
        panel(g, bb, { r: 0.05 })
        g.c.fillStyle = i ? p.amber : alpha(p.white, 0.4)
        g.c.fillRect(bb.x, bb.y, bb.w, Math.max(4, bb.h * 0.015))
        W(g, t1, bb.x + bb.w * 0.08, bb.y + bb.h * 0.13, fit(g.c, t1, p.head, bb.h * 0.09, bb.w * 0.84), i ? p.amber : p.white, { align: 'left' })
        const lines = i ? 3 : 7
        for (let j = 0; j < lines; j += 1) {
          const y = bb.y + bb.h * (0.3 + j * (i ? 0.15 : 0.075))
          g.c.fillStyle = alpha(p.white, i ? 0.8 : 0.3)
          if (i) {
            g.c.beginPath()
            g.c.arc(bb.x + bb.w * 0.11, y + bb.h * 0.012, bb.h * 0.015, 0, Math.PI * 2)
            g.c.fill()
          }
          g.c.fillRect(bb.x + bb.w * (i ? 0.17 : 0.08), y, bb.w * (i ? 0.45 : 0.8 - (j % 3) * 0.1), bb.h * (i ? 0.025 : 0.018))
        }
        W(g, t2, cx(bb), bb.y + bb.h * 0.88, fit(g.c, t2, p.head, bb.h * 0.07, bb.w * 0.86), alpha(p.white, 0.9))
        g.c.restore()
      })
  },
  posture: (g, b0, d, full) => {
    const p = pal(g)
    const xs = items(d, 0).slice(0, 3)
    const b = card(g, fitIn(b0, 1.6), full)
    const x = b.x + b.w * 0.25
    const k = grow(g, 0, 0.8)
    g.c.save()
    g.c.strokeStyle = alpha(p.white, 0.85)
    g.c.lineWidth = Math.max(3, g.S * 0.006)
    g.c.lineCap = 'round'
    g.c.beginPath()
    g.c.arc(x, b.y + b.h * 0.2, b.h * 0.11, 0, Math.PI * 2 * k)
    g.c.moveTo(x, b.y + b.h * 0.32)
    g.c.lineTo(x, b.y + b.h * lerp(0.32, 0.8, k))
    g.c.moveTo(x - b.h * 0.22, b.y + b.h * 0.42)
    g.c.lineTo(x - b.h * 0.22 + b.h * 0.44 * k, b.y + b.h * 0.42)
    g.c.stroke()
    g.c.restore()
    const ys = [0.2, 0.42, 0.66]
    xs.forEach((s, i) => {
      const kk = grow(g, 0.4 + i * 0.25, 0.25)
      const y = b.y + b.h * (ys[i] ?? 0.5)
      g.c.fillStyle = p.amber
      g.c.beginPath()
      g.c.arc(x + b.h * 0.13, y, g.S * 0.008 * kk, 0, Math.PI * 2)
      g.c.fill()
      g.c.fillStyle = alpha(p.amber, 0.8)
      g.c.fillRect(x + b.h * 0.15, y - 1, b.w * 0.15 * kk, 2)
      W(g, s, x + b.h * 0.15 + b.w * 0.18, y, fit(g.c, s, p.head, b.h * 0.09, b.w * 0.48), p.white, { align: 'left', a: kk })
    })
  },
  reps: (g, b0, d) => {
    const p = pal(g)
    const [n0 = '30', lab = '次练习'] = d
    const size = fit(g.c, n0, p.mono, Math.min(b0.h * 0.55, g.S * 0.24), b0.w * 0.7)
    W(g, countText(n0, grow(g, 0, 1)), cx(b0), cy(b0) - size * 0.12, size, p.white, { font: p.mono })
    const lw = measure(g.c, n0, p.mono, size)
    underline(g, cx(b0) - lw / 2, cy(b0) + size * 0.38, lw, grow(g, 0.4, 0.4))
    W(g, lab, cx(b0), cy(b0) + size * 0.68, fit(g.c, lab, p.head, size * 0.22, b0.w), p.white)
  },
  awkward: (g, b0, d, full) => {
    const p = pal(g)
    const [lo = '尴尬', hi = '自然', pos = '0.85'] = d
    const b = card(g, fitIn(b0, 3), full)
    const y = cy(b) + b.h * 0.1
    const k = grow(g, 0.2, 1) * clamp(numOf(pos) || 0.85)
    g.c.fillStyle = alpha(p.white, 0.2)
    g.c.beginPath()
    g.c.roundRect(b.x, y - 3, b.w, 6, 3)
    g.c.fill()
    g.c.fillStyle = p.amber
    g.c.beginPath()
    g.c.roundRect(b.x, y - 3, b.w * k, 6, 3)
    g.c.fill()
    g.c.fillStyle = p.white
    g.c.beginPath()
    g.c.arc(b.x + b.w * k, y, g.S * 0.022, 0, Math.PI * 2)
    g.c.fill()
    W(g, lo, b.x, y - g.S * 0.065, fit(g.c, lo, p.head, g.S * 0.045, b.w * 0.45), alpha(p.white, 0.7), { align: 'left' })
    W(g, hi, b.x + b.w, y - g.S * 0.065, fit(g.c, hi, p.head, g.S * 0.045, b.w * 0.45), p.amber, { align: 'right' })
  },
  checkout: (g, b0, d, full) => {
    const p = pal(g)
    const [q = '请扫第一件商品', joke = ''] = d
    const b = fitIn(b0, 2.2)
    const bb = { x: b.x, y: b.y, w: b.w, h: b.h * 0.68 }
    panel(g, bb, { r: 0.15 })
    M(g, 'BEEP ·', bb.x + bb.h * 0.15, bb.y + bb.h * 0.18, bb.h * 0.1, p.rec, { align: 'left' })
    para(g.c, typed(q, g.lt, 10), { x: bb.x + bb.h * 0.15, y: bb.y + bb.h * 0.32, w: bb.w - bb.h * 0.3, h: bb.h * 0.6 }, p.head, Math.min(bb.h * 0.2, g.S * 0.05), p.white, 2)
    g.c.fillStyle = alpha(p.panel, p.pa)
    g.c.beginPath()
    g.c.moveTo(bb.x + bb.w * 0.16, bb.y + bb.h - 1)
    g.c.lineTo(bb.x + bb.w * 0.1, bb.y + bb.h + b.h * 0.1)
    g.c.lineTo(bb.x + bb.w * 0.26, bb.y + bb.h - 1)
    g.c.fill()
    if (joke) W(g, joke, b.x + b.w, b.y + b.h * 0.92, fit(g.c, joke, p.head, b.h * 0.1, b.w * 0.7), p.amber, { align: 'right', a: grow(g, 1, 0.3) })
    void full
  },
  tipno: (g, b0, d) => {
    const p = pal(g)
    // 编号要短（数字或「一 / 二」）；第一格写成了一句话时，那句当技能名，编号用 1
    const short = (d[0] ?? '').replace(/^#/, '').length <= 3
    const no = short ? (d[0] ?? '1').replace(/^#/, '') || '1' : '1'
    const name = short ? (d[1] ?? '') : (d[0] ?? '')
    const b = fitIn(b0, 2.4)
    const body = slateBox(g, { x: b.x, y: b.y, w: b.w, h: b.h }, slateAngle(g))
    M(g, 'TIP', body.x + body.w * 0.05, body.y + body.h * 0.16, body.h * 0.12, alpha(p.white, 0.6), { align: 'left' })
    W(g, `#${String(no).replace(/^#/, '')}`, body.x + body.w * 0.06, body.y + body.h * 0.38, body.h * 0.34, p.amber, { align: 'left', font: p.mono })
    W(g, name, body.x + body.w * 0.3, body.y + body.h * 0.38, fit(g.c, name, p.head, body.h * 0.24, body.w * 0.66), p.white, { align: 'left', a: grow(g, 0.25, 0.25) })
    M(g, `TAKE ${no}`, body.x + body.w * 0.25, body.y + body.h * 0.82, body.h * 0.13, p.white)
    M(g, tc(g.t), body.x + body.w * 0.75, body.y + body.h * 0.82, body.h * 0.13, p.white)
  },
  mirror: (g, b0, d) => {
    const p = pal(g)
    const [lab = '镜头里的你', tip = ''] = d
    const r = Math.min(b0.w, b0.h) * 0.3
    const x = cx(b0)
    const y = cy(b0) - r * 0.15
    panel(g, { x: x - r, y: y - r, w: r * 2, h: r * 2 }, { r: 1 })
    ring(g, x, y, r * 0.82, 1, alpha(p.white, 0.5), 2)
    g.c.save()
    g.c.beginPath()
    g.c.arc(x, y, r * 0.7, 0, Math.PI * 2)
    g.c.clip()
    g.c.globalAlpha *= 0.55
    g.c.fillStyle = p.white
    g.c.beginPath()
    g.c.arc(x, y - r * 0.12, r * 0.15, 0, Math.PI * 2)
    g.c.fill()
    g.c.beginPath()
    g.c.ellipse(x, y + r * 0.42, r * 0.3, r * 0.24, 0, Math.PI, 0)
    g.c.fill()
    g.c.restore()
    W(g, lab, x, y + r * 1.3, fit(g.c, lab, p.head, r * 0.26, b0.w), p.white)
    if (tip) M(g, tip, x, y - r * 1.18, r * 0.15, p.amber)
  },
  wave: (g, b0, d) => {
    const p = pal(g)
    const [lab = '', tip = ''] = d
    const b = fitIn(b0, 3)
    panel(g, { x: b.x - g.S * 0.02, y: b.y - g.S * 0.02, w: b.w + g.S * 0.04, h: b.h + g.S * 0.04 }, { r: 0.2 })
    const n = 48
    for (let i = 0; i < n; i += 1) {
      const a = Math.abs(Math.sin(g.t * 6 + i * 0.45) * Math.sin(i * 0.27 + g.t * 1.7)) * grow(g, i * 0.008, 0.3)
      const h = b.h * 0.75 * a + 3
      g.c.fillStyle = i > n * 0.4 && i < n * 0.6 ? p.amber : alpha(p.white, 0.85)
      g.c.beginPath()
      g.c.roundRect(b.x + (b.w / n) * i, cy(b) - h / 2, Math.max(2, b.w / n - 3), h, 2)
      g.c.fill()
    }
    if (lab) W(g, lab, cx(b), b.y - g.S * 0.05, fit(g.c, lab, p.head, g.S * 0.045, b.w), p.white)
    if (tip) M(g, tip, cx(b), b.y + b.h + g.S * 0.045, g.S * 0.024, p.amber)
  },
  clap: (g, b0, d) => {
    const p = pal(g)
    const [scene = 'TAKE 1', lab = ''] = d
    const b = fitIn(b0, 1.5)
    const body = slateBox(g, b, slateAngle(g, 0.2))
    M(g, 'SCENE', body.x + body.w * 0.05, body.y + body.h * 0.16, body.h * 0.11, alpha(p.white, 0.6), { align: 'left' })
    W(g, scene, cx(body), body.y + body.h * 0.36, fit(g.c, scene, p.head, body.h * 0.26, body.w * 0.9), p.white)
    M(g, lab || 'ROLL 01', body.x + body.w * 0.25, body.y + body.h * 0.82, body.h * 0.12, p.amber)
    M(g, tc(g.t), body.x + body.w * 0.75, body.y + body.h * 0.82, body.h * 0.12, p.white)
  },
  compare: (g, b0, d, full) => MG.cue?.(g, b0, d, full),
  counter: (g, b0, d) => {
    const p = pal(g)
    const [v0 = '10', lab = ''] = d
    const size = fit(g.c, v0, p.mono, Math.min(b0.h * 0.6, g.S * 0.26), b0.w * 0.85)
    W(g, countText(v0, grow(g, 0, 0.9)), cx(b0), cy(b0) - size * 0.1, size, p.white, { font: p.mono })
    const lw = measure(g.c, v0, p.mono, size)
    underline(g, cx(b0) - lw / 2, cy(b0) + size * 0.4, lw, grow(g, 0.4, 0.4))
    if (lab) W(g, lab, cx(b0), cy(b0) + size * 0.7, fit(g.c, lab, p.head, size * 0.22, b0.w), p.white, { a: grow(g, 0.3, 0.3) })
  },
  checklist: (g, b0, d, full) => {
    const p = pal(g)
    const xs = items(d, 0).slice(0, 5)
    const b = card(g, fitIn(b0, 1.6), full)
    const top = b.y + head(g, b, '拍摄清单')
    const rh = Math.min((b.y + b.h - top) / Math.max(1, xs.length), g.S * 0.085)
    xs.forEach((s, i) => {
      const k = grow(g, 0.2 + i * 0.3, 0.2)
      const y = top + rh * (i + 0.5)
      const bs = rh * 0.45
      g.c.strokeStyle = alpha(p.white, 0.6)
      g.c.lineWidth = 1.5
      g.c.strokeRect(b.x, y - bs / 2, bs, bs)
      if (k > 0.5) {
        g.c.strokeStyle = p.amber
        g.c.lineWidth = bs * 0.2
        g.c.lineCap = 'round'
        g.c.beginPath()
        g.c.moveTo(b.x + bs * 0.2, y)
        g.c.lineTo(b.x + bs * 0.45, y + bs * 0.25)
        g.c.lineTo(b.x + bs * 0.9, y - bs * 0.3)
        g.c.stroke()
      }
      txt(g.c, s, b.x + bs * 1.7, y, p.head, fit(g.c, s, p.head, rh * 0.42, b.w - bs * 1.8), p.white, { align: 'left', alpha: 0.5 + 0.5 * k })
    })
  },
  quote: (g, b0, d, full) => {
    const p = pal(g)
    const [q = '', who = ''] = d
    const b = card(g, fitIn(b0, 2.2), full)
    txt(g.c, '“', b.x, b.y + b.h * 0.18, p.head, b.h * 0.4, p.amber, { align: 'left' })
    para(g.c, reveal(q, grow(g, 0.1, 0.7)), { x: b.x + b.w * 0.06, y: b.y + b.h * 0.22, w: b.w * 0.9, h: b.h * 0.6 }, p.head, Math.min(g.S * 0.055, b.h * 0.18), p.white, 2)
    if (who) M(g, `— ${who}`, b.x + b.w, b.y + b.h * 0.95, b.h * 0.09, alpha(p.white, 0.7), { align: 'right' })
  },
  steps: (g, b0, d, full) => {
    const p = pal(g)
    const xs = items(d, 0).slice(0, 4)
    const b = card(g, fitIn(b0, 1.8), full)
    const rh = b.h / Math.max(1, xs.length)
    xs.forEach((s, i) => {
      const k = grow(g, i * 0.25, 0.25)
      const y = b.y + rh * (i + 0.5)
      const r = rh * 0.3
      g.c.save()
      g.c.globalAlpha *= k
      panel(g, { x: b.x, y: y - r, w: r * 2, h: r * 2 }, { fill: i === 0 ? p.amber : alpha(p.white, 0.12), r: 1 })
      M(g, String(i + 1), b.x + r, y, r * 1.1, i === 0 ? '#1b1b1f' : p.white)
      txt(g.c, s, b.x + r * 2.6, y, p.head, fit(g.c, s, p.head, rh * 0.4, b.w - r * 2.8), p.white, { align: 'left' })
      g.c.restore()
    })
  },
  timer: (g, b0, d) => {
    const p = pal(g)
    const [sec = '3', lab = ''] = d
    const r = Math.min(b0.w, b0.h) * 0.3
    const total = Math.max(1, numOf(sec) || 3)
    const left = Math.max(0, total - g.lt)
    panel(g, { x: cx(b0) - r * 1.15, y: cy(b0) - r * 1.15, w: r * 2.3, h: r * 2.3 }, { r: 1 })
    ring(g, cx(b0), cy(b0), r * 0.85, left / total, p.amber, r * 0.12)
    M(g, String(Math.ceil(left)), cx(b0), cy(b0), r * 0.8, p.white)
    if (lab) W(g, lab, cx(b0), cy(b0) + r * 1.45, fit(g.c, lab, p.head, r * 0.26, b0.w), p.white)
  },
  spotlight: (g, b0, d, full) => {
    const p = pal(g)
    const [w = '', lab = ''] = d
    const k = grow(g, 0, 0.5)
    const c = g.c
    c.save()
    const gr = c.createRadialGradient(cx(b0), cy(b0), 0, cx(b0), cy(b0), Math.max(b0.w, b0.h) * 0.55)
    gr.addColorStop(0, `rgba(255,236,200,${(0.28 * k).toFixed(3)})`)
    gr.addColorStop(1, 'rgba(255,236,200,0)')
    c.fillStyle = gr
    c.fillRect(b0.x, b0.y, b0.w, b0.h)
    c.restore()
    const size = fit(g.c, w, p.head, b0.h * 0.32, b0.w * 0.8)
    W(g, w, cx(b0), cy(b0), size, p.white, { a: k })
    const lw = measure(g.c, w, p.head, size)
    underline(g, cx(b0) - lw / 2, cy(b0) + size * 0.62, lw, grow(g, 0.3, 0.4))
    if (lab) W(g, lab, cx(b0), cy(b0) + size * 1.05, fit(g.c, lab, p.head, size * 0.28, b0.w), alpha(p.white, 0.85))
    void full
  }
}

// ── 入场动画（20）────────────────────────────────────────────────────

const blurIn = (c: Ctx, p: number, S: number, amt: number): void => {
  const px = (1 - Ez.out3(p)) * S * amt
  if (px > 0.3) c.filter = `blur(${px.toFixed(1)}px)`
}
const AN: Record<string, AnimFn> = {
  focus: (c, b, p, S) => (blurIn(c, p, S, 0.012), A.scale(c, b, p, 1.06), A.fade(c, p * 2.5), 1),
  fade: (c, _b, p) => (A.fade(c, p), 1),
  rise: (c, _b, p, S) => (A.move(c, p, 0, S * 0.04), A.fade(c, p * 2), 1),
  drop: (c, _b, p, S) => (A.move(c, p, 0, -S * 0.04), A.fade(c, p * 2), 1),
  slidel: (c, b, p) => (A.move(c, p, -b.w * 0.2, 0, Ez.out4), A.fade(c, p * 2), 1),
  slider: (c, b, p) => (A.move(c, p, b.w * 0.2, 0, Ez.out4), A.fade(c, p * 2), 1),
  iris: (c, b, p) => (A.iris(c, b, Ez.out3(p)), 1),
  shutter: (c, b, p) => {
    const q = Ez.out3(p)
    c.beginPath()
    c.rect(b.x - 20, cy(b) - (b.h / 2 + 20) * q, b.w + 40, (b.h + 40) * q)
    c.clip()
    return 1
  },
  wipe: (c, b, p) => (A.clip(c, b, Ez.io3(p), 'l'), 1),
  zoomin: (c, b, p) => (A.scale(c, b, p, 0.82), A.fade(c, p * 2), 1),
  zoomout: (c, b, p) => (A.scale(c, b, p, 1.25), A.fade(c, p * 2), 1),
  rack: (c, b, p, S) => (blurIn(c, p, S, 0.02), A.move(c, p, b.w * 0.04, 0), A.fade(c, p * 2), 1),
  flash: (c, b, p) => {
    A.fade(c, p * 3)
    if (p < 0.3) {
      c.save()
      c.globalAlpha = (0.3 - p) / 0.3 * 0.8
      c.fillStyle = '#fff'
      c.fillRect(b.x - 20, b.y - 20, b.w + 40, b.h + 40)
      c.restore()
    }
    return 1
  },
  blink: (c, _b, p) => (c.globalAlpha *= p < 0.12 || (p > 0.24 && p < 0.36) ? 0.15 : 1, 1),
  pan: (c, b, p, S) => (A.move(c, p, -(b.w * 0.08 + S * 0.04), 0, Ez.io3), A.fade(c, p * 2), 1),
  dolly: (c, b, p) => (A.scale(c, b, p, 0.6, Ez.out4), A.fade(c, p * 2), 1),
  scan: (c, b, p) => (A.clip(c, b, Ez.io3(p), 'd'), 1),
  type: (c, _b, p) => (A.fade(c, p * 4), p),
  pop: (c, b, p) => (A.scale(c, b, p, 0.5, Ez.back), A.fade(c, p * 3), 1),
  cut: (c, _b, p) => (c.globalAlpha *= p > 0.02 ? 1 : 0, 1)
}

// ── 全屏底、主画面调子（取景器常驻层）─────────────────────────────────

function fullBg(e: Env): void {
  const p = pal(e)
  const c = e.c
  const gr = c.createRadialGradient(e.W * 0.5, e.H * 0.35, 0, e.W * 0.5, e.H * 0.4, Math.max(e.W, e.H) * 0.8)
  gr.addColorStop(0, '#34343a')
  gr.addColorStop(0.55, '#1c1c20')
  gr.addColorStop(1, '#0c0c0e')
  c.fillStyle = gr
  c.fillRect(0, 0, e.W, e.H)
  hud(e, true)
  // 全屏底下方一条细琥珀线（取景器的录制状态条）
  c.fillStyle = alpha(p.amber, 0.6)
  c.fillRect(e.W * 0.035, e.H - e.S * 0.035, (e.W - e.S * 0.07) * ((e.t * 0.05) % 1), Math.max(2, e.S * 0.003))
}
/** 取景器：四角白角标、左上 REC 计时、右上电量和帧率、可选三分线 */
function hud(e: Env, onFull = false): void {
  const p = pal(e)
  if (!p.hud) return
  const c = e.c
  const m = e.S * 0.035
  const b = { x: m, y: m, w: e.W - m * 2, h: e.H - m * 2 }
  c.save()
  c.globalAlpha *= p.hudA * (onFull ? 0.7 : 1)
  c.shadowColor = 'rgba(0,0,0,0.35)'
  c.shadowBlur = e.S * 0.006
  corners(e, b, p.white, e.S * 0.05, Math.max(2, e.S * 0.003))
  if (p.grid) {
    c.strokeStyle = alpha(p.white, 0.25)
    c.lineWidth = 1
    for (let i = 1; i < 3; i += 1) {
      c.beginPath()
      c.moveTo((e.W * i) / 3, b.y)
      c.lineTo((e.W * i) / 3, b.y + b.h)
      c.moveTo(b.x, (e.H * i) / 3)
      c.lineTo(b.x + b.w, (e.H * i) / 3)
      c.stroke()
    }
  }
  const s = e.S * (e.H>e.W ? .029 : .024) * p.hudTextScale
  recDot(e, b.x + s * 1.3, b.y + s * 1.4, s * 0.38)
  M(e, `REC  ${tc(e.t)}`, b.x + s * 2.1, b.y + s * 1.4, s, p.white, { align: 'left' })
  M(e, '4K · 25P', b.x + b.w - s * 3.6, b.y + s * 1.4, s, p.white, { align: 'right' })
  // 电量
  const bw = s * 2
  const bx = b.x + b.w - s * 3
  c.strokeStyle = p.white
  c.lineWidth = Math.max(1.5, e.S * 0.0018)
  c.strokeRect(bx, b.y + s * 0.95, bw, s * 0.9)
  c.fillStyle = p.white
  c.fillRect(bx + bw, b.y + s * 1.2, s * 0.15, s * 0.4)
  c.fillRect(bx + 2, b.y + s * 0.95 + 2, (bw - 4) * 0.72, s * 0.9 - 4)
  c.restore()
}
function hostTone(e: Env): void {
  const p = pal(e)
  if (p.vig > 0) {
    const c = e.c
    const gr = c.createRadialGradient(e.W / 2, e.H * 0.45, Math.min(e.W, e.H) * 0.35, e.W / 2, e.H * 0.45, Math.max(e.W, e.H) * 0.75)
    gr.addColorStop(0, 'rgba(0,0,0,0)')
    gr.addColorStop(1, `rgba(0,0,0,${p.vig.toFixed(3)})`)
    c.fillStyle = gr
    c.fillRect(0, 0, e.W, e.H)
  }
  hud(e)
}
function brollCaption(g: G, s: string): void {
  hud(g)
  if (!s) return
  const p = pal(g)
  const size = fit(g.c, s, p.head, g.S * 0.04, g.W * 0.5)
  const w = measure(g.c, s, p.head, size) + size * 1.6
  const x = g.W * 0.05
  const y = g.H * 0.86 - size * 2.2
  const k = Ez.out3(grow(g, 0.1, 0.35))
  g.c.save()
  A.clip(g.c, { x, y, w, h: size * 1.7 }, k, 'l', 4)
  panel(g, { x, y, w, h: size * 1.7 }, { r: 0.2 })
  g.c.fillStyle = p.amber
  g.c.fillRect(x, y, size * 0.14, size * 1.7)
  txt(g.c, s, x + size * 0.6, y + size * 0.85, p.head, size, p.white, { align: 'left' })
  g.c.restore()
}

/** 句子拆到头两边时用的素字：只有这一风格的大字（字体、颜色、描边 / 阴影），不画色块、框、圆点这些装饰 */
const plain: KwFn = (g, b, ws) => {
  const p = pal(g)
  const s = jw(ws)
  const size = fit(g.c, s, p.head, Math.min(g.S * 0.3, b.h), b.w * 0.96)
  W(g, s, cx(b), b.y + b.h - size * 0.45, size, p.white, { a: grow(g, 0, 0.15), font: p.head })
}

export const NEON: E2tStyleMod = {
  number: 25,
  params: P,
  palette: (v) => palette(v) as unknown as Record<string, string | number | boolean>,
  sub: { font: 'heavy', color: '#fffaf2', stroke: '#16171b' },
  kws: KW,
  plain,
  subs: SUBS,
  mgs: MG,
  anims: AN,
  fullBg,
  hostTone,
  brollCaption,
  whipTint: '#fffaf2',
  thumbPlan: '0.2 K headline 看镜头'
}
