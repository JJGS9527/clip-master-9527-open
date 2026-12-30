/**
 * 风格13「白棚测评」：浅灰白棚无缝背景 + 地面倒影，实物（素材）居中，放大镜圆圈点出细节，
 * 参数表高亮一列，左右两件并排对比；白卡软阴影，全片只有一个橙色强调；字最少、硬切为主。
 */
import { alpha, around, clamp, countText, cx, cy, Ez, fitSize, items, kv, lerp, line, measure, numOf, para, roundPath, rr, txt, type Box, type Ctx, type LSpec, type Zone } from './fxE10HalfKit'
import type { AnimFn, CardFn, Env, G, HostState, KwFn, KwPlan, Pict, StyleMod } from './fxE10hTypes'
import { boolParam, numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'
import { effectFontOptions } from './effectFonts'

const fonts = effectFontOptions()
const col = (key: string, label: string, def: string): MotionParamDef => ({ key, label, type: 'color', group: 'look', default: def })
const P: MotionParamDef[] = [
  col('bg', '白棚顶部颜色', '#eceef1'), col('bg2', '白棚地面颜色', '#dde1e7'), col('ink', '字色', '#15181c'), col('accent', '强调色（全片一个）', '#ff6a1a'),
  col('hi', '参数表高亮列颜色', '#d8f1de'), col('card', '卡片颜色', '#ffffff'), col('line', '细线颜色', '#d3d8de'),
  { key: 'headFont', label: '标题字体', type: 'select', group: 'look', default: 'heavy', options: fonts.map(([value, label]) => ({ value, label })) },
  { key: 'numFont', label: '数字字体', type: 'select', group: 'look', default: 'poppins', options: fonts.map(([value, label]) => ({ value, label })) },
  { key: 'floor', label: '地面倒影强度', type: 'range', group: 'look', default: 1, min: 0, max: 2, step: 0.05 },
  { key: 'soft', label: '软阴影强度', type: 'range', group: 'look', default: 1, min: 0, max: 2, step: 0.05 },
  { key: 'round', label: '卡片圆角', type: 'range', group: 'look', default: 0.022, min: 0, max: 0.06, step: 0.002 },
  { key: 'model', label: '素材卡片显示型号', type: 'toggle', group: 'look', default: true },
  { key: 'modelLabel', label: '素材卡片型号（可按素材单独填写）', type: 'text', group: 'text', default: '',
    when:[{key:'model',is:[true]}] }
]
type Pal = { bg: string; bg2: string; ink: string; accent: string; hi: string; card: string; line: string; head: string; num: string; floor: number; soft: number; round: number; model: boolean; modelLabel: string }
function palette(v: MotionValues): Pal {
  const s = (k: string, d: string): string => strParam(v, k, d) || d
  return {
    bg: s('bg', '#eceef1'), bg2: s('bg2', '#dde1e7'), ink: s('ink', '#15181c'), accent: s('accent', '#ff6a1a'), hi: s('hi', '#d8f1de'), card: s('card', '#ffffff'), line: s('line', '#d3d8de'),
    head: s('headFont', 'heavy'), num: s('numFont', 'poppins'), floor: numParam(v, 'floor', 1), soft: numParam(v, 'soft', 1), round: numParam(v, 'round', 0.022), model: boolParam(v, 'model', true), modelLabel: s('modelLabel', '').trim()
  }
}
const pal = (e: Env): Pal => e.p as unknown as Pal
const muted = (p: Pal): string => alpha(p.ink, 0.55)

// ── 版式：实物居中，参数贴边 ─────────────────────────────────────────

const full = { full: true as const }
const b = (m: number, c: number, ml: number, cl: number) => ({ b: [m, c, ml, cl] as [number, number, number, number] })
const o = (m: number, c: number, d: number) => ({ c: [m, c, d] as [number, number, number] })
const S_ = (id: string, host: LSpec['host'], shape: string, zones: LSpec['zones']): LSpec => ({ id, host, shape, zones })
const SPECS: LSpec[] = [
  S_('f01', b(0.28, 0.02, 0.44, 0.96), 'card', [[0, 0.3, 0.26, 0.4], [0.74, 0.3, 0.26, 0.4]]),
  S_('f02', b(0, 0.02, 0.5, 0.96), 'card', [[0.53, 0.06, 0.47, 0.88]]),
  S_('f03', b(0.58, 0.02, 0.42, 0.96), 'card', [[0, 0.04, 0.55, 0.92, 'stage']]),
  S_('f04', b(0, 0.02, 0.52, 0.96), 'card', [[0.55, 0.04, 0.45, 0.92, 'stage']]),
  S_('f05', b(0.34, 0.02, 0.32, 0.96), 'card', [[0, 0.06, 0.32, 0.88, 'stage'], [0.68, 0.06, 0.32, 0.88, 'stage']]),
  S_('f06', b(0.06, 0, 0.88, 0.62), 'card', [[0.06, 0.67, 0.88, 0.33]]),
  S_('f07', b(0, 0.02, 0.5, 0.96), 'card', [[0.53, 0.1, 0.47, 0.8]]),
  S_('f08', b(0.52, 0.02, 0.48, 0.96), 'card', [[0, 0.06, 0.49, 0.88]]),
  S_('f09', b(0, 0.02, 0.62, 0.96), 'card', [[0.65, 0.2, 0.35, 0.6]]),
  S_('f10', b(0.55, 0.02, 0.45, 0.96), 'card', [[0, 0.04, 0.52, 0.92, 'stage']]),
  S_('f11', b(0, 0.02, 0.48, 0.96), 'card', [[0.51, 0.04, 0.49, 0.92, 'stage']]),
  S_('f12', b(0.1, 0.36, 0.8, 0.64), 'card', [[0.02, 0, 0.31, 0.3], [0.345, 0, 0.31, 0.3], [0.67, 0, 0.31, 0.3]]),
  S_('f13', b(0, 0.02, 0.52, 0.96), 'card', [[0.55, 0.06, 0.45, 0.88]]),
  S_('f14', b(0.5, 0.02, 0.5, 0.96), 'card', [[0, 0.2, 0.47, 0.6]]),
  S_('f15', b(0, 0.02, 0.6, 0.96), 'card', [[0.63, 0.18, 0.37, 0.64]]),
  S_('f16', b(0.2, 0, 0.6, 0.7), 'card', [[0.02, 0.74, 0.96, 0.26]]),
  S_('f17', b(0, 0.02, 0.5, 0.96), 'card', [[0.53, 0.04, 0.47, 0.92]]),
  S_('f18', b(0.52, 0.02, 0.48, 0.96), 'card', [[0, 0.06, 0.49, 0.88]]),
  S_('f19', b(0, 0.02, 0.44, 0.96), 'card', [[0.47, 0.02, 0.53, 0.96, 'stage']]),
  S_('f20', b(0.55, 0.02, 0.45, 0.96), 'card', [[0, 0.04, 0.52, 0.92]]),
  S_('f21', b(0, 0.02, 0.56, 0.96), 'card', [[0.59, 0.25, 0.41, 0.5]]),
  S_('f22', full, 'rect', [[0.66, 0.8, 0.34, 0.2]]),
  S_('w01', o(0.9, 0.2, 0.28), 'circle', [[0.04, 0.02, 0.72, 0.96, 'stage']]),
  S_('w02', o(0.1, 0.2, 0.28), 'circle', [[0.24, 0.02, 0.72, 0.96, 'stage']]),
  S_('w03', b(0.8, 0.62, 0.2, 0.38), 'card', [[0, 0, 0.77, 1]]),
  S_('w04', b(0, 0.62, 0.2, 0.38), 'card', [[0.23, 0, 0.77, 1, 'stage']]),
  S_('w05', b(0.82, 0.04, 0.18, 0.58), 'card', [[0, 0.02, 0.79, 0.96, 'stage']]),
  S_('w06', b(0, 0.04, 0.18, 0.58), 'card', [[0.21, 0.06, 0.79, 0.88]]),
  S_('w07', b(0.39, 0, 0.22, 0.34), 'card', [[0, 0.4, 0.49, 0.6, 'stage'], [0.51, 0.4, 0.49, 0.6, 'stage']]),
  S_('w08', o(0.9, 0.76, 0.26), 'circle', [[0.02, 0.02, 0.74, 0.96, 'stage']]),
  S_('w09', b(0, 0.06, 0.16, 0.6), 'card', [[0.19, 0.06, 0.26, 0.88], [0.465, 0.06, 0.26, 0.88], [0.74, 0.06, 0.26, 0.88]]),
  S_('w10', b(0.8, 0, 0.2, 0.34), 'card', [[0, 0.02, 0.77, 0.6, 'stage'], [0, 0.66, 0.77, 0.34]]),
  S_('w11', b(0, 0.62, 0.2, 0.38), 'card', [[0.24, 0.04, 0.76, 0.92]]),
  S_('w12', b(0.39, 0.66, 0.22, 0.34), 'card', [[0.04, 0, 0.92, 0.6, 'stage']]),
  S_('w13', b(0.62, 0.14, 0.38, 0.56), 'card', [[0, 0.04, 0.59, 0.92]]),
  S_('w14', b(0, 0, 0.2, 0.34), 'card', [[0.23, 0.02, 0.77, 0.6], [0.23, 0.66, 0.77, 0.34]]),
  S_('w15', o(0.9, 0.78, 0.24), 'circle', [[0.02, 0.02, 0.76, 0.96, 'stage']]),
  S_('w16', b(0, 0.22, 0.17, 0.46), 'card', [[0.2, 0.02, 0.39, 0.47], [0.61, 0.02, 0.39, 0.47], [0.2, 0.51, 0.39, 0.47], [0.61, 0.51, 0.39, 0.47]]),
  S_('w17', b(0.8, 0, 0.2, 0.34), 'card', [[0, 0.02, 0.77, 0.56], [0, 0.62, 0.77, 0.36]]),
  S_('w18', o(0.1, 0.78, 0.28), 'circle', [[0.24, 0.04, 0.76, 0.92]]),
  S_('w19', b(0.84, 0, 0.16, 0.5), 'card', [[0, 0.02, 0.81, 0.72, 'stage'], [0, 0.78, 1, 0.22]]),
  S_('w20', b(0.8, 0.3, 0.2, 0.4), 'card', [[0, 0.04, 0.77, 0.92]]),
  S_('w21', o(0.95, 0.86, 0.15), 'circle', [[0.02, 0.02, 0.86, 0.96, 'stage']]),
  S_('w22', o(0.12, 0.5, 0.32), 'circle', [[0.28, 0.02, 0.72, 0.47], [0.28, 0.51, 0.72, 0.47]]),
  S_('mg', null, 'card', [[0.1, 0.04, 0.8, 0.92, 'stage']]),
  S_('mg2', null, 'card', [[0.02, 0.04, 0.47, 0.92, 'stage'], [0.51, 0.04, 0.47, 0.92, 'stage']]),
  S_('mg3', null, 'card', [[0, 0.02, 0.64, 0.96, 'stage'], [0.67, 0.02, 0.33, 0.96]])
]

// ── 白棚 ─────────────────────────────────────────────────────────────

const bgCache = new Map<string, HTMLCanvasElement>()
function bg(e: Env): void {
  const p = pal(e)
  const key = `${e.W}x${e.H}|${p.bg}|${p.bg2}|${p.floor}`
  let cv = bgCache.get(key)
  if (!cv) {
    cv = document.createElement('canvas')
    cv.width = e.W
    cv.height = e.H
    const g = cv.getContext('2d') as Ctx
    const gr = g.createLinearGradient(0, 0, 0, e.H)
    gr.addColorStop(0, p.bg)
    gr.addColorStop(0.62, p.bg)
    gr.addColorStop(1, p.bg2)
    g.fillStyle = gr
    g.fillRect(0, 0, e.W, e.H)
    const rg = g.createRadialGradient(e.W / 2, e.H * 0.35, 0, e.W / 2, e.H * 0.35, Math.max(e.W, e.H) * 0.7)
    rg.addColorStop(0, 'rgba(255,255,255,0.75)')
    rg.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = rg
    g.fillRect(0, 0, e.W, e.H)
    // 地面和墙的弯角（无缝背景）
    const fy = e.H * 0.72
    const fg = g.createLinearGradient(0, fy - e.H * 0.05, 0, fy + e.H * 0.05)
    fg.addColorStop(0, 'rgba(0,0,0,0)')
    fg.addColorStop(0.5, `rgba(0,0,0,${(0.04 * p.floor).toFixed(3)})`)
    fg.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = fg
    g.fillRect(0, fy - e.H * 0.05, e.W, e.H * 0.1)
    if (bgCache.size > 12) bgCache.clear()
    bgCache.set(key, cv)
  }
  e.c.drawImage(cv, 0, 0)
  const brand = strParam(e.v, 'brand', '')
  if (brand) {
    e.c.fillStyle = p.accent
    e.c.fillRect(e.S * 0.035, e.H * 0.03, e.S * 0.008, e.S * 0.026)
    txt(e.c, brand, e.S * 0.05, e.H * 0.03 + e.S * 0.013, p.head, e.S * 0.02, p.ink, { align: 'left' })
  }
}
/** 白卡（软阴影 + 细线），返回内框 */
function card(e: Env, bb: Box, fill?: string): Box {
  const p = pal(e)
  e.c.save()
  e.c.shadowColor = `rgba(20,30,45,${(0.16 * p.soft).toFixed(3)})`
  e.c.shadowBlur = 36 * e.k * p.soft
  e.c.shadowOffsetY = 12 * e.k * p.soft
  rr(e.c, bb, p.round * e.S, fill ?? p.card)
  e.c.restore()
  rr(e.c, bb, p.round * e.S, undefined, p.line, 1.4 * e.k)
  return inset2(bb, 28 * e.k)
}
const inset2 = (b0: Box, d: number): Box => ({ x: b0.x + d, y: b0.y + d, w: Math.max(1, b0.w - 2 * d), h: Math.max(1, b0.h - 2 * d) })
function modelTag(e: Env, bb: Box, s: string): void {
  const p = pal(e)
  if (!p.model || !s) return
  txt(e.c, s.toUpperCase(), bb.x + bb.w - 14 * e.k, bb.y + 14 * e.k, p.head, e.S * 0.014, muted(p), { align: 'right', base: 'top', spacing: 0.2, maxW: Math.max(1,bb.w - 28*e.k) })
}
const grow = (g: G, d: number, dur: number): number => Ez.out3(clamp((g.lt - d) / dur))

// ── 主画面 ───────────────────────────────────────────────────────────

function hostPath(c: Ctx, hs: HostState): void {
  roundPath(c, hs.box, hs.radii)
}
function hostBefore(e: Env, hs: HostState): void {
  if (hs.full >= 0.99) return
  const p = pal(e)
  e.c.save()
  e.c.globalAlpha *= hs.alpha
  e.c.shadowColor = `rgba(20,30,45,${(0.28 * p.soft).toFixed(3)})`
  e.c.shadowBlur = 50 * e.k * p.soft
  e.c.shadowOffsetY = 18 * e.k * p.soft
  roundPath(e.c, { x: hs.box.x - 8 * e.k, y: hs.box.y - 8 * e.k, w: hs.box.w + 16 * e.k, h: hs.box.h + 16 * e.k }, hs.radii.map((r) => r + 8 * e.k))
  e.c.fillStyle = p.card
  e.c.fill()
  e.c.restore()
}
function hostAfter(e: Env, hs: HostState): void {
  const p = pal(e)
  if (hs.full >= 0.99 || p.floor <= 0) return
  // 地面倒影：主画面底边往下一小段淡淡的镜像
  const b0 = hs.box
  if (b0.y + b0.h > e.band.y - 10) return
  const h = Math.min(b0.h * 0.18, e.band.y - (b0.y + b0.h) - 10)
  if (h <= 4) return
  const c = e.c
  c.save()
  c.globalAlpha *= 0.12 * p.floor * hs.alpha
  const gr = c.createLinearGradient(0, b0.y + b0.h + 12 * e.k, 0, b0.y + b0.h + 12 * e.k + h)
  gr.addColorStop(0, '#000000')
  gr.addColorStop(1, 'rgba(0,0,0,0)')
  c.fillStyle = gr
  rr(c, { x: b0.x + b0.w * 0.04, y: b0.y + b0.h + 12 * e.k, w: b0.w * 0.92, h }, 8 * e.k, undefined)
  c.fill()
  c.restore()
}
function furniture(_g: G, zone: Zone): Box {
  return { x: zone.x, y: zone.y, w: zone.w, h: zone.h }
}
/** 实物：素材铺在白棚上（抠不了像就按白卡托着），地面一道椭圆阴影 */
function product(g: G, box: Box, pict: Pict | null, rotY = 0): Box {
  const p = pal(g)
  const pb = { x: box.x + box.w * 0.08, y: box.y + box.h * 0.04, w: box.w * 0.84, h: box.h * 0.78 }
  const c = g.c
  c.save()
  c.globalAlpha *= 0.25 * p.floor
  const sh = c.createRadialGradient(cx(pb), pb.y + pb.h + box.h * 0.06, 0, cx(pb), pb.y + pb.h + box.h * 0.06, pb.w * 0.5)
  sh.addColorStop(0, '#000')
  sh.addColorStop(1, 'rgba(0,0,0,0)')
  c.fillStyle = sh
  c.fillRect(pb.x, pb.y + pb.h, pb.w, box.h * 0.14)
  c.restore()
  c.save()
  if (rotY) {
    c.translate(cx(pb), 0)
    c.scale(Math.max(0.05, Math.cos(rotY)), 1)
    c.translate(-cx(pb), 0)
  }
  card(g, pb)
  const pic = inset2(pb, 10 * g.k)
  c.save()
  roundPath(c, pic, [8 * g.k, 8 * g.k, 8 * g.k, 8 * g.k])
  c.clip()
  if (pict) {
    const s = Math.max(pic.w / pict.iw, pic.h / pict.ih)
    c.drawImage(pict.img, cx(pic) - (pict.iw * s) / 2, cy(pic) - (pict.ih * s) / 2, pict.iw * s, pict.ih * s)
  } else {
    const gr = c.createLinearGradient(pic.x, pic.y, pic.x + pic.w, pic.y + pic.h)
    gr.addColorStop(0, '#c9ced6')
    gr.addColorStop(1, '#9aa1ab')
    c.fillStyle = gr
    c.fillRect(pic.x, pic.y, pic.w, pic.h)
  }
  c.restore()
  c.restore()
  return pic
}

// ── 演示卡（21） ─────────────────────────────────────────────────────

const spectable: CardFn = (g, box, d) => {
  const p = pal(g)
  const b0 = card(g, box)
  const rows = items(d, 0).map((r) => r.split(/，|,(?!\d{3})/).map((s) => s.trim()))
  if (!rows.length) return
  const cols = Math.max(...rows.map((r) => r.length))
  const rh = b0.h / rows.length
  const cw = b0.w / cols
  const hi = cols - 1
  const kk = grow(g, 0.4, 0.4)
  rr(g.c, { x: b0.x + cw * hi, y: b0.y - 6 * g.k, w: cw, h: (rh * rows.length + 12 * g.k) * kk }, 8 * g.k, p.hi)
  rows.forEach((r, i) => {
    r.forEach((cell, j) => txt(g.c, cell, b0.x + cw * (j + 0.5), b0.y + rh * (i + 0.5), i === 0 ? p.head : j === 0 ? p.head : p.num, Math.min(rh * 0.36, g.S * 0.032), i === 0 ? muted(p) : p.ink, { maxW: cw * 0.92 }))
    if (i > 0) line(g.c, b0.x, b0.y + rh * i, b0.x + b0.w, b0.y + rh * i, p.line, 1.2 * g.k, 'butt')
  })
}
const magnifier: CardFn = (g, box, d) => {
  const p = pal(g)
  const pict = g.image(g.slot)
  const pic = product(g, box, pict)
  const [note = '', pos = '0.65,0.4'] = d
  const [fx, fy] = pos.split(',').map((s) => clamp(parseFloat(s) || 0.5))
  const kk = grow(g, 0.3, 0.6)
  const px = pic.x + pic.w * (fx as number)
  const py = pic.y + pic.h * (fy as number)
  const R = Math.min(pic.w, pic.h) * 0.3 * Ez.back(kk)
  const lx = clamp(px + pic.w * 0.25, box.x + R, box.x + box.w - R)
  const ly = clamp(py - pic.h * 0.15, box.y + R, box.y + box.h - R)
  if (R <= 1) return
  line(g.c, px, py, lx, ly, p.accent, 2 * g.k)
  g.c.save()
  g.c.beginPath()
  g.c.arc(lx, ly, R, 0, Math.PI * 2)
  g.c.clip()
  if (pict) {
    const s = Math.max(pic.w / pict.iw, pic.h / pict.ih) * 2.4
    const ox = (px - pic.x) / pic.w
    const oy = (py - pic.y) / pic.h
    g.c.drawImage(pict.img, lx - pict.iw * s * ox, ly - pict.ih * s * oy, pict.iw * s, pict.ih * s)
  } else {
    g.c.fillStyle = '#b5bcc6'
    g.c.fillRect(lx - R, ly - R, R * 2, R * 2)
  }
  g.c.restore()
  g.c.strokeStyle = '#ffffff'
  g.c.lineWidth = 6 * g.k
  g.c.beginPath()
  g.c.arc(lx, ly, R, 0, Math.PI * 2)
  g.c.stroke()
  g.c.strokeStyle = p.accent
  g.c.lineWidth = 2.5 * g.k
  g.c.stroke()
  g.c.fillStyle = p.accent
  g.c.beginPath()
  g.c.arc(px, py, 6 * g.k, 0, Math.PI * 2)
  g.c.fill()
  if (note) txt(g.c, note, lx, ly + R + g.S * 0.03, p.head, g.S * 0.028, p.ink, { maxW: box.w * 0.6, alpha: grow(g, 0.7, 0.3) })
}
const sidebyside: CardFn = (g, box, d) => {
  const p = pal(g)
  const [ln = '', rn = ''] = d
  const w = box.w * 0.48
  ;[0, 1].forEach((i) => {
    const kk = grow(g, i * 0.15, 0.3)
    if (kk <= 0) return
    const bb = { x: box.x + i * (box.w - w), y: box.y, w, h: box.h * 0.86 }
    g.c.save()
    g.c.globalAlpha *= kk
    product(g, bb, g.image(g.slot + i))
    txt(g.c, i ? rn : ln, cx(bb), box.y + box.h * 0.93, p.head, Math.min(g.S * 0.032, box.h * 0.06), i ? p.accent : p.ink, { maxW: w })
    g.c.restore()
  })
  line(g.c, cx(box), box.y + box.h * 0.1, cx(box), box.y + box.h * 0.8, p.line, 1.5 * g.k, 'butt')
}
const score: CardFn = (g, box, d) => {
  const p = pal(g)
  const b0 = card(g, box)
  const xs = items(d, 0).map(kv)
  const rh = Math.min(b0.h / Math.max(1, xs.length), g.S * 0.1)
  const top = b0.y + (b0.h - rh * xs.length) / 2
  xs.forEach(([n, v], i) => {
    const y = top + rh * (i + 0.5)
    const kk = grow(g, 0.1 + i * 0.15, 0.8)
    const frac = clamp(numOf(v) / 10) * kk
    const s = Math.min(rh * 0.32, g.S * 0.03)
    txt(g.c, n, b0.x, y - s * 0.8, p.head, s, p.ink, { align: 'left', maxW: b0.w * 0.6 })
    txt(g.c, (numOf(v) * kk).toFixed(1), b0.x + b0.w, y - s * 0.8, p.num, s * 1.25, i === 0 ? p.accent : p.ink, { align: 'right' })
    const tr = { x: b0.x, y: y + s * 0.3, w: b0.w, h: Math.max(4, s * 0.35) }
    rr(g.c, tr, tr.h / 2, alpha(p.ink, 0.08))
    rr(g.c, { ...tr, w: tr.w * frac }, tr.h / 2, i === 0 ? p.accent : p.ink)
  })
}
const proscons: CardFn = (g, box, d) => {
  const p = pal(g)
  const b0 = card(g, box)
  const pros = d.filter((s) => /^优/.test(s)).map((s) => s.replace(/^优[:：]?/, ''))
  const cons = d.filter((s) => /^缺/.test(s)).map((s) => s.replace(/^缺[:：]?/, ''))
  const w = b0.w / 2
  ;[[pros, '+', p.accent, 0], [cons, '−', p.ink, 1]].forEach(([list, sign, cc, i]) => {
    const x = b0.x + (i as number) * w
    txt(g.c, (i as number) ? '缺点' : '优点', x, b0.y + g.S * 0.02, p.head, g.S * 0.026, muted(p), { align: 'left' })
    ;(list as string[]).forEach((it, j) => {
      const kk = grow(g, 0.15 + j * 0.15 + (i as number) * 0.3, 0.25)
      const y = b0.y + g.S * 0.07 + j * g.S * 0.065
      txt(g.c, sign as string, x, y, p.num, g.S * 0.04, cc as string, { align: 'left', alpha: kk })
      txt(g.c, it, x + g.S * 0.04, y, p.head, Math.min(g.S * 0.03, w * 0.09), p.ink, { align: 'left', alpha: kk, maxW: w - g.S * 0.05 })
    })
  })
  line(g.c, cx(b0), b0.y, cx(b0), b0.y + b0.h, p.line, 1.2 * g.k, 'butt')
}
const bignum: CardFn = (g, box, d) => {
  const p = pal(g)
  const b0 = card(g, box)
  const [val = '', lab = ''] = d
  const s = fitSize(g.c, val, p.num, Math.min(b0.h * 0.5, g.S * 0.2), b0.w * 0.94)
  txt(g.c, countText(val, grow(g, 0, 0.8)), cx(b0), b0.y + b0.h * 0.44, p.num, s, p.ink)
  g.c.fillStyle = p.accent
  g.c.fillRect(cx(b0) - g.S * 0.02, b0.y + b0.h * 0.44 + s * 0.58, g.S * 0.04, 4 * g.k)
  txt(g.c, lab, cx(b0), b0.y + b0.h * 0.44 + s * 0.85, p.head, Math.min(b0.h * 0.09, g.S * 0.03), muted(p), { maxW: b0.w })
}
const dimension: CardFn = (g, box, d) => {
  const p = pal(g)
  const [wv = '', hv = '', note = ''] = d
  const pic = product(g, { x: box.x + box.w * 0.08, y: box.y, w: box.w * 0.84, h: box.h * 0.86 }, g.image(g.slot))
  const kk = grow(g, 0.2, 0.6)
  const y = pic.y + pic.h + g.S * 0.045
  line(g.c, pic.x, y, pic.x + pic.w * kk, y, p.accent, 2 * g.k, 'butt')
  ;[pic.x, pic.x + pic.w * kk].forEach((x) => line(g.c, x, y - 8 * g.k, x, y + 8 * g.k, p.accent, 2 * g.k, 'butt'))
  txt(g.c, wv, cx(pic), y + g.S * 0.025, p.num, g.S * 0.026, p.ink, { alpha: kk })
  const x = pic.x - g.S * 0.04
  line(g.c, x, pic.y + pic.h, x, pic.y + pic.h - pic.h * kk, p.accent, 2 * g.k, 'butt')
  g.c.save()
  g.c.translate(x - g.S * 0.022, cy(pic))
  g.c.rotate(-Math.PI / 2)
  txt(g.c, hv, 0, 0, p.num, g.S * 0.026, p.ink, { alpha: kk })
  g.c.restore()
  if (note) txt(g.c, note, cx(box), box.y + box.h * 0.99, p.head, g.S * 0.022, muted(p), { maxW: box.w })
}
const turntable: CardFn = (g, box, d) => {
  const p = pal(g)
  const [name = '', note = ''] = d
  const spin = (1 - Ez.out3(clamp(g.lt / 1.2))) * Math.PI * 1.2
  const bb = { x: box.x + box.w * 0.1, y: box.y, w: box.w * 0.8, h: box.h * 0.8 }
  // 转台
  g.c.save()
  g.c.fillStyle = '#ffffff'
  g.c.shadowColor = 'rgba(20,30,45,0.2)'
  g.c.shadowBlur = 20 * g.k
  g.c.beginPath()
  g.c.ellipse(cx(bb), bb.y + bb.h * 0.97, bb.w * 0.48, bb.h * 0.07, 0, 0, Math.PI * 2)
  g.c.fill()
  g.c.restore()
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2 + g.t * 0.6
    g.c.fillStyle = i === 0 ? p.accent : alpha(p.ink, 0.15)
    g.c.beginPath()
    g.c.arc(cx(bb) + Math.cos(a) * bb.w * 0.42, bb.y + bb.h * 0.97 + Math.sin(a) * bb.h * 0.05, 3 * g.k, 0, Math.PI * 2)
    g.c.fill()
  }
  product(g, { ...bb, h: bb.h * 0.92 }, g.image(g.slot), spin)
  txt(g.c, name, cx(box), box.y + box.h * 0.9, p.head, Math.min(g.S * 0.034, box.h * 0.07), p.ink, { maxW: box.w })
  txt(g.c, note, cx(box), box.y + box.h * 0.97, p.head, Math.min(g.S * 0.022, box.h * 0.05), muted(p), { maxW: box.w })
}
const bench: CardFn = (g, box, d) => {
  const p = pal(g)
  const b0 = card(g, box)
  const [title = '', ...rest] = d
  const xs = rest.map(kv)
  txt(g.c, title, b0.x, b0.y + g.S * 0.015, p.head, g.S * 0.026, muted(p), { align: 'left', maxW: b0.w })
  const max = Math.max(...xs.map(([, v]) => numOf(v)), 1)
  const rh = Math.min((b0.h - g.S * 0.04) / Math.max(1, xs.length), g.S * 0.085)
  xs.forEach(([n, v], i) => {
    const y = b0.y + g.S * 0.05 + rh * (i + 0.5)
    const kk = grow(g, 0.15 + i * 0.12, 0.9)
    const s = Math.min(rh * 0.34, g.S * 0.028)
    txt(g.c, n, b0.x, y, p.head, s, p.ink, { align: 'left', maxW: b0.w * 0.28 })
    const bw = (b0.w * 0.55) * (numOf(v) / max) * kk
    rr(g.c, { x: b0.x + b0.w * 0.3, y: y - rh * 0.18, w: bw, h: rh * 0.36 }, 4 * g.k, i === 0 ? p.accent : alpha(p.ink, 0.25))
    txt(g.c, countText(v, kk), b0.x + b0.w * 0.3 + bw + 8 * g.k, y, p.num, s * 1.1, p.ink, { align: 'left' })
  })
}
const checklist: CardFn = (g, box, d) => {
  const p = pal(g)
  const b0 = card(g, box)
  const xs = items(d, 0)
  const rh = Math.min(b0.h / Math.max(1, xs.length), g.S * 0.085)
  const top = b0.y + (b0.h - rh * xs.length) / 2
  xs.forEach((it, i) => {
    const ok = !/^✗|^x[:：]|^×/.test(it)
    const tx = it.replace(/^[✓✗×x][:：]?\s*/, '')
    const kk = grow(g, 0.1 + i * 0.2, 0.2)
    const y = top + rh * (i + 0.5)
    const r = rh * 0.22
    g.c.save()
    g.c.globalAlpha *= kk
    rr(g.c, { x: b0.x, y: y - r, w: r * 2, h: r * 2 }, r, ok ? p.accent : alpha(p.ink, 0.15))
    txt(g.c, ok ? '✓' : '✕', b0.x + r, y, 'heavy', r * 1.2, ok ? '#ffffff' : p.ink)
    txt(g.c, tx, b0.x + r * 3, y, p.head, Math.min(rh * 0.36, g.S * 0.03), ok ? p.ink : muted(p), { align: 'left', maxW: b0.w - r * 3.2 })
    g.c.restore()
  })
}
const verdict: CardFn = (g, box, d) => {
  const p = pal(g)
  const [word = '推荐', line0 = ''] = d
  const neg = /不推荐|别买|不建议/.test(word)
  const h = Math.min(box.h * 0.5, g.S * 0.16)
  const bb = { x: box.x, y: cy(box) - h / 2, w: box.w, h }
  const kk = grow(g, 0, 0.25)
  rr(g.c, { ...bb, w: bb.w * kk }, h / 2, neg ? p.ink : p.accent)
  txt(g.c, word, bb.x + h * 0.6, cy(bb), p.head, h * 0.36, '#ffffff', { align: 'left', alpha: clamp(kk * 2 - 0.6) })
  txt(g.c, line0, bb.x + bb.w - h * 0.5, cy(bb), p.head, h * 0.2, alpha('#ffffff', 0.85), { align: 'right', maxW: bb.w * 0.5, alpha: clamp(kk * 2 - 0.8) })
}
const days: CardFn = (g, box, d) => {
  const p = pal(g)
  const xs = items(d, 0).map(kv)
  const y = cy(box)
  const max = Math.max(...xs.map(([t]) => numOf(t)), 1)
  line(g.c, box.x, y, box.x + box.w * grow(g, 0, 0.8), y, alpha(p.ink, 0.3), 2 * g.k, 'butt')
  xs.forEach(([tm, ev], i) => {
    const kk = grow(g, 0.2 + i * 0.2, 0.3)
    if (kk <= 0) return
    const x = box.x + box.w * (numOf(tm) / max) * 0.92 + box.w * 0.04
    g.c.save()
    g.c.globalAlpha *= kk
    g.c.fillStyle = i === xs.length - 1 ? p.accent : p.ink
    g.c.beginPath()
    g.c.arc(x, y, 7 * g.k, 0, Math.PI * 2)
    g.c.fill()
    txt(g.c, `${tm} 天`, x, y - g.S * 0.04, p.num, g.S * 0.028, p.ink)
    txt(g.c, ev, x, y + g.S * 0.04, p.head, g.S * 0.024, muted(p), { maxW: box.w / Math.max(1, xs.length) })
    g.c.restore()
  })
}
const battery: CardFn = (g, box, d) => {
  const p = pal(g)
  const [title = '', pct = '100', note = ''] = d
  const b0 = card(g, box)
  txt(g.c, title, b0.x, b0.y + g.S * 0.02, p.head, g.S * 0.026, muted(p), { align: 'left', maxW: b0.w })
  const bat = { x: b0.x, y: b0.y + b0.h * 0.35, w: b0.w * 0.86, h: Math.min(b0.h * 0.35, g.S * 0.1) }
  rr(g.c, bat, 8 * g.k, undefined, p.ink, 3 * g.k)
  rr(g.c, { x: bat.x + bat.w + 4 * g.k, y: cy(bat) - bat.h * 0.18, w: bat.w * 0.03, h: bat.h * 0.36 }, 3 * g.k, p.ink)
  const frac = clamp(numOf(pct) / 100) * grow(g, 0.1, 1)
  rr(g.c, { x: bat.x + 5 * g.k, y: bat.y + 5 * g.k, w: (bat.w - 10 * g.k) * frac, h: bat.h - 10 * g.k }, 5 * g.k, frac < 0.2 ? '#e2603f' : p.accent)
  txt(g.c, `${Math.round(frac * 100)}%`, cx(bat), cy(bat), p.num, bat.h * 0.45, '#ffffff')
  txt(g.c, note, b0.x, b0.y + b0.h * 0.88, p.head, g.S * 0.024, p.ink, { align: 'left', maxW: b0.w })
}
const radar: CardFn = (g, box, d) => {
  const p = pal(g)
  const xs = items(d, 0).map(kv).slice(0, 6)
  const n = Math.max(3, xs.length)
  const R = Math.min(box.w, box.h) * 0.36
  const x0 = cx(box)
  const y0 = cy(box)
  for (let ring = 1; ring <= 4; ring += 1) {
    g.c.beginPath()
    for (let i = 0; i <= n; i += 1) {
      const a = -Math.PI / 2 + (i / n) * Math.PI * 2
      g.c.lineTo(x0 + Math.cos(a) * R * (ring / 4), y0 + Math.sin(a) * R * (ring / 4))
    }
    g.c.strokeStyle = p.line
    g.c.lineWidth = 1.2 * g.k
    g.c.stroke()
  }
  const kk = grow(g, 0.1, 0.9)
  g.c.beginPath()
  xs.forEach(([, v], i) => {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2
    const r = R * clamp(numOf(v) / 10) * kk
    g.c.lineTo(x0 + Math.cos(a) * r, y0 + Math.sin(a) * r)
  })
  g.c.closePath()
  g.c.fillStyle = alpha(p.accent, 0.25)
  g.c.fill()
  g.c.strokeStyle = p.accent
  g.c.lineWidth = 3 * g.k
  g.c.stroke()
  xs.forEach(([nm, v], i) => {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2
    txt(g.c, `${nm} ${v}`, x0 + Math.cos(a) * R * 1.22, y0 + Math.sin(a) * R * 1.18, p.head, g.S * 0.024, p.ink)
  })
}
const inbox: CardFn = (g, box, d) => {
  const p = pal(g)
  const xs = items(d, 0)
  const n = Math.max(1, xs.length)
  const cols = Math.min(n, 4)
  const rows = Math.ceil(n / cols)
  const cw = box.w / cols
  const ch = box.h / rows
  xs.forEach((it, i) => {
    const kk = grow(g, i * 0.12, 0.25)
    if (kk <= 0) return
    const cell = { x: box.x + cw * (i % cols) + 8 * g.k, y: box.y + ch * Math.floor(i / cols) + 8 * g.k, w: cw - 16 * g.k, h: ch - 16 * g.k }
    g.c.save()
    g.c.globalAlpha *= kk
    g.c.translate(0, (1 - kk) * g.S * 0.02)
    const b0 = card(g, cell)
    rr(g.c, { x: cx(b0) - b0.w * 0.25, y: b0.y, w: b0.w * 0.5, h: b0.h * 0.5 }, 6 * g.k, alpha(p.ink, 0.08))
    txt(g.c, it, cx(b0), b0.y + b0.h * 0.78, p.head, Math.min(b0.h * 0.2, g.S * 0.026), p.ink, { maxW: b0.w })
    g.c.restore()
  })
}
const annot: CardFn = (g, box, d) => {
  const p = pal(g)
  const pic = product(g, { x: box.x + box.w * 0.18, y: box.y, w: box.w * 0.64, h: box.h }, g.image(g.slot))
  const labs = items(d, 0).slice(0, 4)
  labs.forEach((l, i) => {
    const kk = grow(g, 0.3 + i * 0.25, 0.35)
    if (kk <= 0) return
    const left = i % 2 === 0
    const px = pic.x + pic.w * (left ? 0.3 : 0.7)
    const py = pic.y + pic.h * (0.25 + Math.floor(i / 2) * 0.4)
    const lx = left ? box.x + box.w * 0.02 : box.x + box.w * 0.98
    const ly = py
    g.c.fillStyle = p.accent
    g.c.beginPath()
    g.c.arc(px, py, 5 * g.k, 0, Math.PI * 2)
    g.c.fill()
    line(g.c, px, py, lerp(px, left ? box.x + box.w * 0.17 : box.x + box.w * 0.83, kk), ly, p.ink, 1.5 * g.k, 'butt')
    txt(g.c, l, lx, ly - g.S * 0.018, p.head, g.S * 0.026, p.ink, { align: left ? 'left' : 'right', alpha: kk, maxW: box.w * 0.16 })
  })
}
const scatter: CardFn = (g, box, d) => {
  const p = pal(g)
  const b0 = card(g, box)
  const xs = items(d, 0).map((s) => s.replace(/：/g, ':').split(':'))
  const prices = xs.map((x) => numOf(x[1] ?? '0'))
  const perfs = xs.map((x) => numOf(x[2] ?? '0'))
  const px = Math.max(...prices, 1)
  const py = Math.max(...perfs, 1)
  line(g.c, b0.x, b0.y + b0.h, b0.x + b0.w, b0.y + b0.h, p.ink, 1.5 * g.k, 'butt')
  line(g.c, b0.x, b0.y, b0.x, b0.y + b0.h, p.ink, 1.5 * g.k, 'butt')
  txt(g.c, '价格 →', b0.x + b0.w, b0.y + b0.h + g.S * 0.02, p.head, g.S * 0.02, muted(p), { align: 'right' })
  txt(g.c, '性能 ↑', b0.x + 6 * g.k, b0.y - g.S * 0.01, p.head, g.S * 0.02, muted(p), { align: 'left' })
  xs.forEach((x, i) => {
    const kk = Ez.back(grow(g, 0.2 + i * 0.15, 0.35))
    const X = b0.x + (b0.w * (prices[i] as number)) / px * 0.9
    const Y = b0.y + b0.h - (b0.h * (perfs[i] as number)) / py * 0.9
    g.c.fillStyle = i === 0 ? p.accent : p.ink
    g.c.beginPath()
    g.c.arc(X, Y, 9 * g.k * kk, 0, Math.PI * 2)
    g.c.fill()
    txt(g.c, x[0] ?? '', X, Y - g.S * 0.03, p.head, g.S * 0.024, p.ink, { alpha: clamp(kk) })
  })
}
const price: CardFn = (g, box, d) => {
  const p = pal(g)
  const [val = '', note = ''] = d
  const h = Math.min(box.h * 0.6, g.S * 0.2)
  const bb = { x: box.x, y: cy(box) - h / 2, w: box.w, h }
  const b0 = card(g, bb)
  txt(g.c, '¥ / $', b0.x, b0.y + g.S * 0.012, p.head, g.S * 0.018, muted(p), { align: 'left' })
  txt(g.c, countText(val, grow(g, 0, 0.7)), b0.x, cy(b0) + g.S * 0.01, p.num, fitSize(g.c, val, p.num, b0.h * 0.6, b0.w * 0.7), p.ink, { align: 'left' })
  txt(g.c, note, b0.x + b0.w, cy(b0), p.head, g.S * 0.024, p.accent, { align: 'right', maxW: b0.w * 0.4 })
}
const donut: CardFn = (g, box, d) => {
  const p = pal(g)
  const [title = '', pct = '0'] = d
  const R = Math.min(box.w, box.h) * 0.32
  const x0 = cx(box)
  const y0 = box.y + box.h * 0.45
  const frac = clamp(numOf(pct) / 100) * grow(g, 0.1, 1)
  g.c.lineCap = 'round'
  g.c.lineWidth = R * 0.14
  g.c.strokeStyle = alpha(p.ink, 0.08)
  g.c.beginPath()
  g.c.arc(x0, y0, R, 0, Math.PI * 2)
  g.c.stroke()
  g.c.strokeStyle = p.accent
  g.c.beginPath()
  g.c.arc(x0, y0, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac)
  g.c.stroke()
  txt(g.c, `${Math.round(frac * 100)}%`, x0, y0, p.num, R * 0.5, p.ink)
  txt(g.c, title, x0, y0 + R * 1.45, p.head, Math.min(R * 0.24, g.S * 0.028), muted(p), { maxW: box.w })
}
const steps: CardFn = (g, box, d) => {
  const p = pal(g)
  const xs = items(d, 0)
  const n = Math.max(1, xs.length)
  const cw = box.w / n
  xs.forEach((s, i) => {
    const kk = grow(g, i * 0.25, 0.25)
    if (kk <= 0) return
    const cell = { x: box.x + cw * i + 8 * g.k, y: box.y + box.h * 0.2, w: cw - 16 * g.k, h: box.h * 0.6 }
    g.c.save()
    g.c.globalAlpha *= kk
    const b0 = card(g, cell)
    txt(g.c, String(i + 1).padStart(2, '0'), b0.x, b0.y + g.S * 0.025, p.num, g.S * 0.04, i === n - 1 ? p.accent : alpha(p.ink, 0.3), { align: 'left' })
    para(g.c, s, { x: b0.x, y: b0.y + g.S * 0.065, w: b0.w, h: b0.h }, p.head, Math.min(g.S * 0.03, b0.w * 0.12), p.ink, 3)
    g.c.restore()
  })
}
const compare: CardFn = (g, box, d) => {
  const p = pal(g)
  const b0 = card(g, box)
  const [an, av] = kv(d[0] ?? '')
  const [bn, bv] = kv(d[1] ?? '')
  const w = b0.w / 2
  txt(g.c, an, b0.x + w / 2, b0.y + b0.h * 0.18, p.head, g.S * 0.024, muted(p))
  txt(g.c, bn, b0.x + w * 1.5, b0.y + b0.h * 0.18, p.head, g.S * 0.024, p.accent)
  const s = Math.min(b0.h * 0.36, w * 0.4)
  txt(g.c, av, b0.x + w / 2, b0.y + b0.h * 0.52, p.num, fitSize(g.c, av, p.num, s, w * 0.9), alpha(p.ink, 0.5))
  txt(g.c, countText(bv, grow(g, 0.3, 0.7)), b0.x + w * 1.5, b0.y + b0.h * 0.52, p.num, fitSize(g.c, bv, p.num, s, w * 0.9), p.ink)
  line(g.c, cx(b0), b0.y + b0.h * 0.1, cx(b0), b0.y + b0.h * 0.8, p.line, 1.2 * g.k, 'butt')
  txt(g.c, d[2] ?? '', cx(b0), b0.y + b0.h * 0.9, p.head, g.S * 0.022, muted(p), { maxW: b0.w })
}

// ── 关键词摆法（20）：字最少，放得规矩 ───────────────────────────────

const inZone = (zone: Zone, draw: (p: number) => void): KwPlan => ({ boxes: [zone], draw })
function sideOfHost(g: G, w: number, h: number, where: 'side' | 'under' | 'corner'): Box | null {
  const hb = g.host
  if (!hb) return null
  const m = g.S * 0.025
  const list: Box[] = where === 'under'
    ? [{ x: cx(hb) - w / 2, y: hb.y + hb.h + m, w, h }, { x: cx(hb) - w / 2, y: hb.y - h - m, w, h }]
    : where === 'corner'
      ? [{ x: hb.x + hb.w - w, y: hb.y - h - m * 0.6, w, h }, { x: hb.x, y: hb.y + hb.h + m * 0.6, w, h }]
      : [{ x: hb.x + hb.w + m, y: cy(hb) - h / 2, w, h }, { x: hb.x - w - m, y: cy(hb) - h / 2, w, h }]
  return list.find((bb) => bb.x >= m && bb.y >= g.H * 0.06 && bb.x + bb.w <= g.W - m && bb.y + bb.h <= g.band.y - m) ?? null
}
const KW: Record<string, KwFn> = {
  spec: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    const [n, v] = ws.length > 1 ? [ws[0] ?? '', ws[1] ?? ''] : kv(ws[0] ?? '')
    const s = Math.min(zone.h * 0.3, g.S * 0.05)
    txt(g.c, n, zone.x, cy(zone), p.head, s * 0.6, muted(p), { align: 'left', alpha: k })
    txt(g.c, v, zone.x + zone.w, cy(zone), p.num, s, p.ink, { align: 'right', alpha: k })
    line(g.c, zone.x, cy(zone) + s * 0.7, zone.x + zone.w * Ez.out3(k), cy(zone) + s * 0.7, p.line, 1.2 * g.k, 'butt')
  }),
  callout: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    ws.slice(0, 3).forEach((w, i) => {
      const kk = clamp(k * 2 - i * 0.3)
      const y = zone.y + zone.h * ((i + 0.5) / Math.min(3, ws.length))
      g.c.fillStyle = p.accent
      g.c.beginPath()
      g.c.arc(zone.x + zone.w * 0.08, y, 5 * g.k, 0, Math.PI * 2)
      g.c.fill()
      line(g.c, zone.x + zone.w * 0.08, y, zone.x + zone.w * (0.08 + 0.3 * Ez.out3(kk)), y, p.ink, 1.5 * g.k, 'butt')
      txt(g.c, w, zone.x + zone.w * 0.42, y, p.head, Math.min(g.S * 0.032, zone.h * 0.14), p.ink, { align: 'left', alpha: kk, maxW: zone.w * 0.56 })
    })
  }),
  score: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    const [v = '9.0', n = ''] = ws
    const s = fitSize(g.c, v, p.num, Math.min(zone.h * 0.6, g.S * 0.2), zone.w * 0.6)
    txt(g.c, (numOf(v) * Ez.out3(k)).toFixed(1), cx(zone), cy(zone) - s * 0.1, p.num, s, p.accent)
    txt(g.c, n || '/ 10', cx(zone), cy(zone) + s * 0.6, p.head, s * 0.2, muted(p), { alpha: k })
  }),
  pill: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    const s = Math.min(zone.h * 0.2, g.S * 0.032)
    const widths = ws.map((w) => measure(g.c, w, p.head, s) + s * 1.6)
    const total = widths.reduce((a, w) => a + w + s * 0.5, 0)
    let x = cx(zone) - total / 2
    ws.forEach((w, i) => {
      const ww = widths[i] as number
      const kk = clamp(k * 2 - i * 0.15)
      rr(g.c, { x, y: cy(zone) - s, w: ww, h: s * 2 }, s, alpha(p.ink, 0.07 * kk))
      txt(g.c, w, x + ww / 2, cy(zone), p.head, s, p.ink, { alpha: kk })
      x += ww + s * 0.5
    })
  }),
  check: (g, zone, ws) => inZone(zone, () => checklist({ ...g }, zone, ws.map((w) => `✓${w}`))),
  cross: (g, zone, ws) => inZone(zone, () => checklist({ ...g }, zone, ws.map((w) => `✗${w}`))),
  label: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    const [small = '', big = ''] = ws.length > 1 ? ws : ['', ws[0] ?? '']
    line(g.c, zone.x, cy(zone) - g.S * 0.03, zone.x + zone.w * 0.3 * Ez.out3(k), cy(zone) - g.S * 0.03, p.accent, 3 * g.k, 'butt')
    txt(g.c, small, zone.x, cy(zone) - g.S * 0.055, p.head, g.S * 0.02, muted(p), { align: 'left', alpha: k, spacing: 0.2 })
    txt(g.c, big, zone.x, cy(zone) + g.S * 0.01, p.head, fitSize(g.c, big, p.head, Math.min(zone.h * 0.3, g.S * 0.065), zone.w), p.ink, { align: 'left', alpha: k })
  }),
  side: (g, zone, ws) => {
    const p = pal(g)
    const s = Math.min(g.S * 0.03, zone.h * 0.1)
    const pairs = ws.map(kv)
    const w = Math.max(...pairs.map(([n, v]) => measure(g.c, `${n}  ${v}`, p.head, s))) + s
    const h = pairs.length * s * 2.6
    const bb = sideOfHost(g, w, h, 'side') ?? { x: zone.x, y: zone.y, w, h }
    return {
      boxes: [bb],
      draw: (k) => pairs.forEach(([n, v], i) => {
        const y = bb.y + s * (1.3 + i * 2.6)
        const kk = clamp(k * 2 - i * 0.2)
        txt(g.c, n, bb.x, y - s * 0.5, p.head, s * 0.65, muted(p), { align: 'left', alpha: kk })
        txt(g.c, v || n, bb.x, y + s * 0.5, p.num, s * 1.1, p.ink, { align: 'left', alpha: kk })
      })
    }
  },
  under: (g, zone, ws) => {
    const p = pal(g)
    const s = Math.min(g.S * 0.028, zone.h * 0.1)
    const pairs = ws.map(kv)
    const cell = Math.max(...pairs.map(([n, v]) => Math.max(measure(g.c, n, p.head, s * 0.7), measure(g.c, v, p.num, s)))) + s * 1.5
    const w = cell * pairs.length
    const bb = sideOfHost(g, w, s * 2.6, 'under') ?? { x: zone.x, y: zone.y, w, h: s * 2.6 }
    return {
      boxes: [bb],
      draw: (k) => pairs.forEach(([n, v], i) => {
        const x = bb.x + cell * (i + 0.5)
        const kk = clamp(k * 2 - i * 0.15)
        txt(g.c, v || n, x, bb.y + s * 0.8, p.num, s, p.ink, { alpha: kk })
        txt(g.c, v ? n : '', x, bb.y + s * 2, p.head, s * 0.6, muted(p), { alpha: kk })
        if (i) line(g.c, bb.x + cell * i, bb.y + s * 0.3, bb.x + cell * i, bb.y + s * 2.3, p.line, 1.2 * g.k, 'butt')
      })
    }
  },
  tag: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    const s = Math.min(zone.h * 0.26, g.S * 0.045)
    const text = ws.join(' ')
    const w = measure(g.c, text, p.head, s)
    g.c.fillStyle = p.accent
    g.c.beginPath()
    g.c.arc(cx(zone) - w / 2 - s * 0.6, cy(zone), s * 0.22 * Ez.back(k), 0, Math.PI * 2)
    g.c.fill()
    txt(g.c, text, cx(zone) + s * 0.2, cy(zone), p.head, s, p.ink, { alpha: k })
  }),
  verdict: (g, zone, ws) => inZone(zone, () => verdict(g, zone, [ws[0] ?? '推荐', ws[1] ?? ''])),
  dim: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    const y = cy(zone)
    const w = zone.w * 0.8 * Ez.out3(k)
    const x0 = cx(zone) - w / 2
    line(g.c, x0, y, x0 + w, y, p.accent, 2 * g.k, 'butt')
    ;[x0, x0 + w].forEach((x) => line(g.c, x, y - 10 * g.k, x, y + 10 * g.k, p.accent, 2 * g.k, 'butt'))
    rr(g.c, { x: cx(zone) - g.S * 0.07, y: y - g.S * 0.022, w: g.S * 0.14, h: g.S * 0.044 }, 4 * g.k, pal(g).card)
    txt(g.c, ws.join(' '), cx(zone), y, p.num, Math.min(g.S * 0.03, zone.h * 0.2), p.ink, { maxW: g.S * 0.13, alpha: k })
  }),
  versus: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    const [a = '', b0 = ''] = ws
    const s = Math.min(zone.h * 0.3, g.S * 0.06)
    txt(g.c, a, cx(zone) - s * 0.5, cy(zone), p.head, s, muted(p), { align: 'right', alpha: k, maxW: zone.w * 0.42 })
    txt(g.c, '/', cx(zone), cy(zone), p.num, s * 1.2, p.accent, { alpha: k })
    txt(g.c, b0, cx(zone) + s * 0.5, cy(zone), p.head, s, p.ink, { align: 'left', alpha: k, maxW: zone.w * 0.42 })
  }),
  big: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    const text = ws.join('')
    txt(g.c, text, cx(zone), cy(zone), p.head, fitSize(g.c, text, p.head, Math.min(zone.h * 0.5, g.S * 0.13), zone.w * 0.94), p.ink, { alpha: k })
  }),
  plus: (g, zone, ws) => inZone(zone, () => proscons(g, zone, ws.map((w) => `优:${w}`))),
  minus: (g, zone, ws) => inZone(zone, () => proscons(g, zone, ws.map((w) => `缺:${w}`))),
  range: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    const [lo = '', hi = ''] = ws
    const y = cy(zone)
    const x0 = zone.x + zone.w * 0.08
    const x1 = zone.x + zone.w * 0.92
    rr(g.c, { x: x0, y: y - 4 * g.k, w: (x1 - x0) * Ez.out3(k), h: 8 * g.k }, 4 * g.k, alpha(p.accent, 0.35))
    ;[[x0, lo], [x1, hi]].forEach(([x, s]) => {
      g.c.fillStyle = p.accent
      g.c.beginPath()
      g.c.arc(x as number, y, 8 * g.k, 0, Math.PI * 2)
      g.c.fill()
      txt(g.c, s as string, x as number, y - g.S * 0.035, p.num, Math.min(g.S * 0.034, zone.h * 0.2), p.ink, { alpha: k })
    })
  }),
  corner: (g, zone, ws) => {
    const p = pal(g)
    const s = Math.min(g.S * 0.022, zone.h * 0.1)
    const text = ws.join(' ').toUpperCase()
    const w = measure(g.c, text, p.head, s) + s * 1.6
    const bb = sideOfHost(g, w, s * 2, 'corner') ?? { x: zone.x, y: zone.y, w, h: s * 2 }
    return { boxes: [bb], draw: (k) => {
      rr(g.c, bb, s, alpha(p.ink, 0.88 * k))
      txt(g.c, text, cx(bb), cy(bb), p.head, s, '#ffffff', { spacing: 0.15, alpha: k })
    } }
  },
  line: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    const text = ws.join(' ')
    const s = Math.min(zone.h * 0.26, g.S * 0.045)
    const lw = zone.w * 0.3 * Ez.out3(k)
    line(g.c, zone.x, cy(zone), zone.x + lw, cy(zone), p.accent, 2 * g.k, 'butt')
    txt(g.c, text, zone.x + zone.w * 0.34, cy(zone), p.head, s, p.ink, { align: 'left', alpha: clamp(k * 2 - 0.5), maxW: zone.w * 0.64 })
  }),
  stack: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    const n = Math.max(1, ws.length)
    const rh = Math.min(zone.h / n, g.S * 0.07)
    const top = zone.y + (zone.h - rh * n) / 2
    ws.forEach((w, i) => {
      const [nm, v] = kv(w)
      const kk = clamp(k * 2 - i * 0.2)
      txt(g.c, v ? `${nm}` : w, zone.x, top + rh * (i + 0.5), p.head, rh * 0.38, i === 0 ? p.ink : muted(p), { align: 'left', alpha: kk, maxW: zone.w * 0.6 })
      if (v) txt(g.c, v, zone.x + zone.w, top + rh * (i + 0.5), p.num, rh * 0.42, p.ink, { align: 'right', alpha: kk })
    })
  })
}

// ── 动画（20）：干净、短、硬切为主 ──────────────────────────────────

const A: Record<string, AnimFn> = {
  cut: (c, _b0, p) => {
    c.globalAlpha *= p > 0.02 ? 1 : 0
    return 1
  },
  soft: (c, _b0, p) => {
    c.globalAlpha *= Ez.out2(p)
    return 1
  },
  tray: (c, b0, p) => {
    c.beginPath()
    c.rect(b0.x - 30, b0.y - 30, b0.w + 60, b0.h + 60)
    c.clip()
    c.translate(0, (1 - Ez.out4(p)) * b0.h * 0.5)
    c.globalAlpha *= clamp(p * 2)
    return 1
  },
  turn: (c, b0, p) => {
    around(c, b0, Math.max(0.03, Math.cos((1 - Ez.out3(p)) * Math.PI * 0.5)), 1)
    return 1
  },
  focus: (c, _b0, p, S) => {
    const px = (1 - Ez.out3(p)) * S * 0.012
    if (px > 0.3) c.filter = `blur(${px.toFixed(1)}px)`
    c.globalAlpha *= clamp(p * 3)
    return 1
  },
  lift: (c, _b0, p, S) => {
    c.globalAlpha *= clamp(p * 3)
    c.translate(0, (1 - Ez.out3(p)) * S * 0.015)
    c.shadowColor = 'rgba(20,30,45,0.2)'
    c.shadowBlur = S * 0.04 * Ez.out3(p)
    return 1
  },
  slide: (c, b0, p, S) => {
    c.globalAlpha *= clamp(p * 2.5)
    c.translate((1 - Ez.out4(p)) * (b0.w * 0.2 + S * 0.03), 0)
    return 1
  },
  scale: (c, b0, p) => {
    const s = lerp(0.88, 1, Ez.out3(p))
    c.globalAlpha *= clamp(p * 2.5)
    around(c, b0, s, s)
    return 1
  },
  line: (c, b0, p) => {
    c.beginPath()
    c.rect(b0.x - 10, b0.y - 10, b0.w + 20, (b0.h + 20) * Ez.out3(clamp(p * 1.3 - 0.2)) + 4)
    c.clip()
    return p
  },
  mask: (c, b0, p) => {
    const q = Ez.out3(p)
    c.beginPath()
    c.rect(cx(b0) - (b0.w / 2 + 20) * q, cy(b0) - (b0.h / 2 + 20) * q, (b0.w + 40) * q, (b0.h + 40) * q)
    c.clip()
    return 1
  },
  count: (c, _b0, p) => {
    c.globalAlpha *= clamp(p * 4)
    return p
  },
  bar: (c, b0, p) => {
    c.beginPath()
    c.rect(b0.x - 10, b0.y - 10, (b0.w + 20) * Ez.out3(p), b0.h + 20)
    c.clip()
    return 1
  },
  blink: (c, _b0, p) => {
    c.globalAlpha *= p < 0.15 ? 1 : p < 0.3 ? 0.2 : 1
    return 1
  },
  dolly: (c, b0, p) => {
    const s = lerp(1.08, 1, Ez.out3(p))
    c.globalAlpha *= clamp(p * 3)
    around(c, b0, s, s)
    return 1
  },
  rack: (c, _b0, p, S) => {
    const px = Math.abs(Math.sin(p * Math.PI)) * S * 0.01 * (1 - p)
    if (px > 0.3) c.filter = `blur(${px.toFixed(1)}px)`
    c.globalAlpha *= clamp(p * 3)
    return 1
  },
  stagger: (c, _b0, p) => {
    c.globalAlpha *= clamp(p * 4)
    return p
  },
  flip: (c, b0, p) => {
    around(c, b0, 1, Math.max(0.03, Ez.out3(p)))
    return 1
  },
  drop: (c, _b0, p, S) => {
    c.globalAlpha *= clamp(p * 3)
    c.translate(0, -(1 - Ez.out3(p)) * S * 0.03)
    return 1
  },
  wipe: (c, b0, p) => {
    c.beginPath()
    c.rect(b0.x - 10, b0.y - 10, (b0.w + 20) * Ez.io3(p), b0.h + 20)
    c.clip()
    return 1
  },
  zoom: (c, b0, p) => {
    c.beginPath()
    c.arc(cx(b0), cy(b0), Math.hypot(b0.w, b0.h) * 0.56 * Ez.out3(p) + 1, 0, Math.PI * 2)
    c.clip()
    return 1
  }
}

function material(g: G, box: Box, pict: Pict | null, caption: string, model?: string): void {
  const p = pal(g)
  product(g, { ...box, h: box.h - (caption ? g.S * 0.04 : 0) }, pict)
  if (caption) txt(g.c, caption, cx(box), box.y + box.h - g.S * 0.02, p.head, g.S * 0.026, p.ink, { maxW: box.w })
  modelTag(g, box, model?.trim() || p.modelLabel)
}
function chapter(g: G, d: string[]): void {
  const p = pal(g)
  const [no = '', title = '', sub = ''] = d
  bg(g)
  const tall = g.H >= g.W * 1.5
  const y0 = tall ? g.H * 0.36 : g.H * 0.44
  // 硬切：一行小编号 + 一行大字 + 一条橙线，什么都不多
  txt(g.c, no ? `PART ${no}` : '', g.W / 2, y0 - g.S * 0.1, p.head, g.S * 0.024, muted(p), { spacing: 0.3 })
  txt(g.c, title, g.W / 2, y0, p.head, fitSize(g.c, title, p.head, g.S * 0.09, g.W * 0.84), p.ink)
  g.c.fillStyle = p.accent
  g.c.fillRect(g.W / 2 - g.S * 0.04, y0 + g.S * 0.07, g.S * 0.08, 5 * g.k)
  if (sub) txt(g.c, sub, g.W / 2, y0 + g.S * 0.13, p.head, g.S * 0.026, muted(p), { maxW: g.W * 0.8 })
}

export const REVIEW: StyleMod = {
  number: 13,
  params: P,
  palette: (v) => palette(v) as unknown as Record<string, string | number | boolean>,
  sub: { font: 'heavy', color: '#15181c', stroke: '#ffffff' },
  specs: SPECS,
  bg,
  hostPath,
  hostBefore,
  hostAfter,
  furniture,
  persistent: false,
  anims: A,
  kws: KW,
  cards: { spectable, magnifier, sidebyside, score, proscons, bignum, dimension, turntable, bench, checklist, verdict, days, battery, radar, inbox, annot, scatter, price, donut, steps, compare },
  material,
  chapter,
  fillKw: 'line',
  thumbPlan: '0 L f02\n0.1 C spectable 参数,旧款,新款/价格,3999,4299/存储,128,256'
}
void para
