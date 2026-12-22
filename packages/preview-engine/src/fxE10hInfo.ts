/**
 * 风格10「信息图财经台」：主讲人整屏出镜、卡片浮在旁边；白板斜放成 3D 图表，条跟着说到的数字长出来；
 * 金色数据卡竖排在主讲旁边；截图斜放在模糊底上，红框圈出重点；酒红卡细金双线框；左下主题徽标。
 * 底：炭蓝深色 + 很淡的等高线 + 颗粒 + 暗角（烤成静态图）。
 */
import { alpha, around, arrow, clamp, countText, cx, cy, Ez, fitSize, hash, inset, items, kv, lerp, line, measure, numOf, para, rr, shade, txt, wrapLines, type Box, type Ctx, type LSpec, type Zone } from './fxE10HalfKit'
import { roundPath } from './fxE10HalfKit'
import type { AnimFn, CardFn, Env, G, HostState, KwFn, KwPlan, Pict, StyleMod } from './fxE10hTypes'
import { boolParam, numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'
import { effectFontOptions } from './effectFonts'

const fonts = effectFontOptions()
const P: MotionParamDef[] = [
  { key: 'bg', label: '底色', type: 'color', group: 'look', default: '#1c2330' },
  { key: 'bg2', label: '底色渐变色', type: 'color', group: 'look', default: '#2b3546' },
  { key: 'ink', label: '底上的字色', type: 'color', group: 'look', default: '#f3eee4' },
  { key: 'gold', label: '金色（数字、细线框）', type: 'color', group: 'look', default: '#d6a84e' },
  { key: 'wine', label: '酒红卡底色', type: 'color', group: 'look', default: '#5b1925' },
  { key: 'board', label: '白板颜色', type: 'color', group: 'look', default: '#f4efe4' },
  { key: 'boardInk', label: '白板上的字色', type: 'color', group: 'look', default: '#1d232c' },
  { key: 'red', label: '红框 / 红笔颜色', type: 'color', group: 'look', default: '#d8382c' },
  { key: 'headFont', label: '标题字体', type: 'select', group: 'look', default: 'heavy', options: fonts.map(([value, label]) => ({ value, label })) },
  { key: 'numFont', label: '数字字体', type: 'select', group: 'look', default: 'bebas', options: fonts.map(([value, label]) => ({ value, label })) },
  { key: 'enFont', label: '英文小字字体', type: 'select', group: 'look', default: 'bebas', options: fonts.map(([value, label]) => ({ value, label })) },
  { key: 'contour', label: '等高线强度', type: 'range', group: 'look', default: 1, min: 0, max: 3, step: 0.05 },
  { key: 'grain', label: '颗粒强度', type: 'range', group: 'look', default: 1, min: 0, max: 3, step: 0.05 },
  { key: 'vignette', label: '暗角', type: 'range', group: 'look', default: 0.45, min: 0, max: 1, step: 0.01 },
  { key: 'tilt', label: '白板倾斜角度', type: 'range', group: 'look', default: 7, min: 0, max: 18, step: 0.5, unit: '°' },
  { key: 'floatDim', label: '整屏出镜时浮卡一侧压暗', type: 'range', group: 'look', default: 0.55, min: 0, max: 1, step: 0.01 },
  { key: 'enLine', label: '卡片上的英文小字', type: 'toggle', group: 'look', default: true }
]
type Pal = { bg: string; bg2: string; ink: string; gold: string; wine: string; board: string; boardInk: string; red: string; head: string; num: string; en: string; contour: number; grain: number; vignette: number; tilt: number; floatDim: number; enLine: boolean }
function palette(v: MotionValues): Pal {
  const s = (k: string, d: string): string => strParam(v, k, d) || d
  return {
    bg: s('bg', '#1c2330'), bg2: s('bg2', '#2b3546'), ink: s('ink', '#f3eee4'), gold: s('gold', '#d6a84e'), wine: s('wine', '#5b1925'),
    board: s('board', '#f4efe4'), boardInk: s('boardInk', '#1d232c'), red: s('red', '#d8382c'), head: s('headFont', 'heavy'), num: s('numFont', 'bebas'), en: s('enFont', 'bebas'),
    contour: numParam(v, 'contour', 1), grain: numParam(v, 'grain', 1), vignette: numParam(v, 'vignette', 0.45), tilt: numParam(v, 'tilt', 7), floatDim: numParam(v, 'floatDim', 0.55), enLine: boolParam(v, 'enLine', true)
  }
}
const pal = (e: Env): Pal => e.p as unknown as Pal

// ── 版式 ─────────────────────────────────────────────────────────────

const full = { full: true as const }
const b = (m: number, c: number, ml: number, cl: number) => ({ b: [m, c, ml, cl] as [number, number, number, number] })
const o = (m: number, c: number, d: number) => ({ c: [m, c, d] as [number, number, number] })
const S_ = (id: string, host: LSpec['host'], shape: string, zones: LSpec['zones']): LSpec => ({ id, host, shape, zones })
const SPECS: LSpec[] = [
  S_('f01', full, 'rect', [[0.6, 0.08, 0.38, 0.84]]),
  S_('f02', full, 'rect', [[0.02, 0.08, 0.38, 0.84]]),
  S_('f03', full, 'rect', [[0.75, 0.02, 0.24, 0.96, 'column']]),
  S_('f04', full, 'rect', [[0.62, 0.04, 0.36, 0.62], [0.02, 0.76, 0.96, 0.22, 'ticker']]),
  S_('f05', b(0.42, 0, 0.58, 1), 'round', [[0, 0.04, 0.4, 0.92, 'board']]),
  S_('f06', b(0, 0, 0.58, 1), 'round', [[0.6, 0.04, 0.4, 0.92, 'board']]),
  S_('f07', b(0.5, 0, 0.5, 1), 'round', [[0, 0, 0.48, 1, 'screen']]),
  S_('f08', b(0.31, 0, 0.38, 1), 'round', [[0, 0.06, 0.29, 0.88, 'column'], [0.71, 0.06, 0.29, 0.88, 'column']]),
  S_('f09', b(0, 0, 0.62, 1), 'round', [[0.64, 0, 0.36, 0.56], [0.64, 0.6, 0.36, 0.4]]),
  S_('f10', b(0, 0, 1, 0.5), 'round', [[0.1, 0.53, 0.8, 0.47, 'board']]),
  S_('f11', b(0, 0, 0.3, 1), 'round', [[0.33, 0.02, 0.67, 0.96, 'board']]),
  S_('f12', b(0.7, 0, 0.3, 1), 'round', [[0, 0.02, 0.67, 0.96, 'board']]),
  S_('f13', o(0.24, 0.5, 0.62), 'rect', [[0.52, 0, 0.48, 0.48], [0.52, 0.52, 0.48, 0.48]]),
  S_('f14', b(0.05, 0, 0.36, 1), 'arch', [[0.45, 0.12, 0.55, 0.76]]),
  S_('f15', b(0, 0, 0.5, 1), 'round', [[0.53, 0.02, 0.47, 0.96, 'paper']]),
  S_('f16', full, 'rect', [[0.63, 0.04, 0.35, 0.58], [0.02, 0.7, 0.42, 0.28, 'badge']]),
  S_('f17', b(0.36, 0, 0.64, 1), 'round', [[0, 0, 0.34, 1, 'column']]),
  S_('f18', b(0, 0.34, 1, 0.66), 'round', [[0, 0, 1, 0.31, 'ticker']]),
  S_('f19', b(0, 0, 0.55, 1), 'round', [[0.58, 0.02, 0.42, 0.96]]),
  S_('f20', b(0.35, 0, 0.3, 1), 'round', [[0, 0.04, 0.33, 0.92, 'board'], [0.67, 0.04, 0.33, 0.92, 'column']]),
  S_('f21', b(0, 0, 0.42, 1), 'round', [[0.44, 0, 0.56, 1, 'dark']]),
  S_('f22', full, 'rect', [[0.02, 0.1, 0.3, 0.8], [0.68, 0.1, 0.3, 0.8]]),
  S_('w01', o(0.1, 0.8, 0.3), 'circle', [[0.22, 0, 0.78, 1, 'board']]),
  S_('w02', o(0.9, 0.8, 0.3), 'circle', [[0, 0, 0.78, 1, 'board']]),
  S_('w03', o(0.9, 0.2, 0.3), 'circle', [[0, 0, 0.78, 1, 'screen']]),
  S_('w04', b(0, 0, 0.22, 0.42), 'rect', [[0.25, 0, 0.75, 1, 'paper'], [0, 0.46, 0.22, 0.54, 'column']]),
  S_('w05', o(0.66, 0.76, 0.22), 'circle', [[0, 0, 0.58, 1, 'board'], [0.75, 0, 0.25, 0.52]]),
  S_('w06', b(0.8, 0.06, 0.2, 0.62), 'round', [[0, 0, 0.26, 1, 'column'], [0.28, 0, 0.5, 1, 'board']]),
  S_('w07', b(0, 0.6, 0.24, 0.4), 'rect', [[0, 0, 1, 0.24, 'ticker'], [0.27, 0.28, 0.73, 0.72, 'board']]),
  S_('w08', o(0.5, 0.15, 0.26), 'circle', [[0, 0.36, 0.49, 0.64, 'board'], [0.51, 0.36, 0.49, 0.64, 'board']]),
  S_('w09', b(0.78, 0.62, 0.22, 0.38), 'round', [[0, 0, 0.37, 1, 'board'], [0.39, 0, 0.37, 1, 'board']]),
  S_('w10', o(0.13, 0.5, 0.36), 'circle', [[0.3, 0, 0.7, 1, 'screen']]),
  S_('w11', b(0.8, 0, 0.2, 0.36), 'rect', [[0, 0, 0.77, 1, 'board'], [0.8, 0.4, 0.2, 0.6, 'column']]),
  S_('w12', o(0.5, 0.82, 0.26), 'circle', [[0, 0, 1, 0.58, 'board']]),
  S_('w13', o(0.86, 0.5, 0.36), 'circle', [[0, 0, 0.7, 1, 'paper']]),
  S_('w14', o(0.1, 0.17, 0.26), 'circle', [[0.24, 0, 0.18, 1, 'column'], [0.45, 0, 0.55, 1, 'board']]),
  S_('w15', o(0.9, 0.78, 0.22), 'stamp', [[0, 0, 0.8, 1, 'dark']]),
  S_('w16', b(0, 0.04, 0.15, 0.6), 'round', [[0.18, 0, 0.26, 1], [0.46, 0, 0.26, 1], [0.74, 0, 0.26, 1]]),
  S_('w17', o(0.9, 0.2, 0.3), 'circle', [[0, 0, 0.38, 0.49], [0.4, 0, 0.38, 0.49], [0, 0.51, 0.38, 0.49], [0.4, 0.51, 0.38, 0.49]]),
  S_('w18', o(0.1, 0.8, 0.3), 'circle', [[0.24, 0.28, 0.76, 0.72, 'paper'], [0, 0, 1, 0.24, 'ticker']]),
  S_('w19', b(0.82, 0, 0.18, 0.5), 'rect', [[0, 0, 0.79, 0.74, 'board'], [0, 0.78, 1, 0.22, 'ticker']]),
  S_('w20', b(0.6, 0.12, 0.4, 0.56), 'round', [[0, 0, 0.57, 1, 'screen']]),
  S_('w21', o(0.95, 0.86, 0.15), 'circle', [[0, 0, 0.87, 1, 'board']]),
  S_('w22', o(0.12, 0.5, 0.34), 'circle', [[0.28, 0, 0.72, 0.49, 'board'], [0.28, 0.51, 0.72, 0.49, 'board']]),
  S_('mg', null, 'rect', [[0.06, 0.04, 0.88, 0.92, 'board']]),
  S_('mg2', null, 'rect', [[0, 0.04, 0.49, 0.92, 'board'], [0.51, 0.04, 0.49, 0.92]]),
  S_('mg3', null, 'rect', [[0, 0, 0.66, 1, 'board'], [0.69, 0, 0.31, 1, 'column']])
]

// ── 背景 ─────────────────────────────────────────────────────────────

const bgCache = new Map<string, HTMLCanvasElement>()
function bg(e: Env): void {
  const p = pal(e)
  const key = `${e.W}x${e.H}|${p.bg}|${p.bg2}|${p.contour}|${p.grain}|${p.vignette}`
  let cv = bgCache.get(key)
  if (!cv) {
    cv = document.createElement('canvas')
    cv.width = Math.round(e.W * 1.06)
    cv.height = Math.round(e.H * 1.06)
    const g = cv.getContext('2d') as Ctx
    const W = cv.width
    const H = cv.height
    const gr = g.createLinearGradient(0, 0, W, H)
    gr.addColorStop(0, p.bg)
    gr.addColorStop(1, p.bg2)
    g.fillStyle = gr
    g.fillRect(0, 0, W, H)
    g.strokeStyle = `rgba(255,255,255,${(0.05 * p.contour).toFixed(3)})`
    g.lineWidth = 1.4 * e.k
    for (const [ox, oy, sd] of [[0.74, 0.3, 1], [0.16, 0.8, 5], [0.48, 1.05, 9]] as Array<[number, number, number]>) {
      for (let r = 1; r <= 16; r += 1) {
        g.beginPath()
        for (let a = 0; a <= 64; a += 1) {
          const ang = (a / 64) * Math.PI * 2
          const rad = r * e.S * 0.035 * (1 + 0.18 * Math.sin(ang * 3 + sd + r * 0.3) + 0.08 * Math.sin(ang * 7 + sd * 2))
          const x = ox * W + Math.cos(ang) * rad * 1.25
          const y = oy * H + Math.sin(ang) * rad
          if (a) g.lineTo(x, y)
          else g.moveTo(x, y)
        }
        g.stroke()
      }
    }
    for (let i = 0; i < W * H * 0.002 * p.grain; i += 1) {
      g.fillStyle = `rgba(255,255,255,${(0.08 * hash(i + 1.3)).toFixed(3)})`
      g.fillRect(hash(i * 1.17) * W, hash(i * 2.31 + 5) * H, 1.5 * e.k + 0.5, 1.5 * e.k + 0.5)
    }
    const vg = g.createRadialGradient(W / 2, H / 2, e.S * 0.3, W / 2, H / 2, Math.hypot(W, H) * 0.6)
    vg.addColorStop(0, 'rgba(0,0,0,0)')
    vg.addColorStop(1, `rgba(0,0,0,${p.vignette.toFixed(3)})`)
    g.fillStyle = vg
    g.fillRect(0, 0, W, H)
    if (bgCache.size > 12) bgCache.clear()
    bgCache.set(key, cv)
  }
  const drift = numParam(e.v, 'drift', 1)
  e.c.drawImage(cv, -e.W * 0.03 + Math.sin(e.t * 0.07) * e.W * 0.01 * drift, -e.H * 0.03 + Math.cos(e.t * 0.05) * e.H * 0.008 * drift)
  const brand = strParam(e.v, 'brand', '')
  if (brand) txt(e.c, brand, e.S * 0.035, e.H * 0.035, p.head, e.S * 0.022, p.gold, { align: 'left', maxW: e.W * 0.4 })
}

// ── 主画面 ───────────────────────────────────────────────────────────

function hostPath(c: Ctx, hs: HostState): void {
  roundPath(c, hs.box, hs.radii)
}
function hostBefore(e: Env, hs: HostState): void {
  if (hs.full >= 0.99) return
  const { c, k } = e
  c.save()
  c.globalAlpha *= hs.alpha
  c.shadowColor = 'rgba(0,0,0,0.55)'
  c.shadowBlur = 40 * k
  c.shadowOffsetY = 14 * k
  roundPath(c, hs.box, hs.radii)
  c.fillStyle = '#0d1016'
  c.fill()
  c.restore()
}
function hostAfter(e: Env, hs: HostState): void {
  const p = pal(e)
  const { c, k, W, H } = e
  c.save()
  if (hs.full >= 0.99) {
    // 整屏出镜：浮卡那一侧压暗，卡片读得清
    for (const z of hs.layout.zones) {
      if (z.furn === 'ticker' || z.furn === 'badge') continue
      const left = z.x + z.w / 2 < W / 2
      const gr = c.createLinearGradient(left ? 0 : W, 0, left ? W * 0.55 : W * 0.45, 0)
      gr.addColorStop(0, `rgba(10,12,18,${(0.82 * p.floatDim).toFixed(3)})`)
      gr.addColorStop(1, 'rgba(10,12,18,0)')
      c.fillStyle = gr
      c.fillRect(0, 0, W, H)
    }
    c.restore()
    return
  }
  c.globalAlpha *= hs.alpha
  c.strokeStyle = p.gold
  c.lineWidth = 2.4 * k
  roundPath(c, hs.box, hs.radii)
  c.stroke()
  c.globalAlpha *= 0.55
  c.lineWidth = 1.2 * k
  roundPath(c, inset(hs.box, -7 * k), hs.radii.map((r) => r + 7 * k))
  c.stroke()
  if (hs.shape === 'stamp') {
    const R = Math.min(hs.box.w, hs.box.h) / 2 + 22 * k
    const chars = Array.from(`${strParam(e.v, 'brand', '') || 'MARKET WATCH'} · `.repeat(3))
    chars.forEach((ch, i) => {
      const a = (i / chars.length) * Math.PI * 2 + e.t * 0.25
      c.save()
      c.translate(cx(hs.box) + Math.cos(a) * R, cy(hs.box) + Math.sin(a) * R)
      c.rotate(a + Math.PI / 2)
      txt(c, ch, 0, 0, p.en, 22 * k, p.gold)
      c.restore()
    })
  }
  c.restore()
}

// ── 卡片底 ───────────────────────────────────────────────────────────

/** 酒红卡 + 细金双线框 + 四角菱形，返回内框 */
function wineCard(g: G, box: Box, fill?: string): Box {
  const p = pal(g)
  const { c, k } = g
  c.save()
  c.shadowColor = 'rgba(0,0,0,0.45)'
  c.shadowBlur = 30 * k
  c.shadowOffsetY = 10 * k
  const gr = c.createLinearGradient(box.x, box.y, box.x, box.y + box.h)
  gr.addColorStop(0, fill ?? p.wine)
  gr.addColorStop(1, shade(fill ?? p.wine, -0.25))
  rr(c, box, 4 * k, undefined)
  c.fillStyle = gr
  c.fill()
  c.shadowColor = 'transparent'
  c.strokeStyle = p.gold
  c.lineWidth = 2 * k
  c.strokeRect(box.x + 7 * k, box.y + 7 * k, box.w - 14 * k, box.h - 14 * k)
  c.globalAlpha *= 0.7
  c.lineWidth = 1 * k
  c.strokeRect(box.x + 12 * k, box.y + 12 * k, box.w - 24 * k, box.h - 24 * k)
  c.globalAlpha /= 0.7
  c.fillStyle = p.gold
  const d = 7 * k
  for (const [x, y] of [[box.x + 7 * k, box.y + 7 * k], [box.x + box.w - 7 * k, box.y + 7 * k], [box.x + box.w - 7 * k, box.y + box.h - 7 * k], [box.x + 7 * k, box.y + box.h - 7 * k]] as Array<[number, number]>) {
    c.beginPath()
    c.moveTo(x, y - d)
    c.lineTo(x + d, y)
    c.lineTo(x, y + d)
    c.lineTo(x - d, y)
    c.closePath()
    c.fill()
  }
  c.restore()
  g.light = false
  return inset(box, 28 * k)
}
/** 斜放的白板（3D 透视：左边远右边近），之后画的内容跟着斜 */
function board(g: G, box: Box): Box {
  const p = pal(g)
  const { c, k } = g
  const a = (p.tilt * Math.PI) / 180
  const ox = box.x + box.w / 2
  const oy = box.y + box.h / 2
  const w = box.w * 0.92
  const h = box.h * 0.86
  c.translate(ox, oy)
  c.transform(1, -Math.sin(a) * 0.35, Math.sin(a) * 0.6, 1, 0, 0)
  c.translate(-ox, -oy)
  const bb = { x: ox - w / 2, y: oy - h / 2, w, h }
  c.save()
  c.shadowColor = 'rgba(0,0,0,0.5)'
  c.shadowBlur = 36 * k
  c.shadowOffsetX = 10 * k
  c.shadowOffsetY = 18 * k
  rr(c, bb, 6 * k, p.board)
  c.restore()
  // 板上淡淡的大水印字
  txt(c, 'DATA', bb.x + bb.w * 0.97, bb.y + bb.h * 0.86, p.en, bb.h * 0.32, alpha(p.boardInk, 0.05), { align: 'right' })
  g.light = true
  return inset(bb, 26 * k)
}
function furniture(g: G, zone: Zone): Box {
  g.light = false
  return { x: zone.x, y: zone.y, w: zone.w, h: zone.h }
}
const inkOf = (g: G): string => (g.light ? pal(g).boardInk : pal(g).ink)
const muted = (g: G): string => alpha(inkOf(g), 0.62)
const grow = (g: G, d: number, dur: number): number => Ez.out3(clamp((g.lt - d) / dur))
function enLine(g: G, s: string, x: number, y: number, size: number, align: CanvasTextAlign = 'left', maxW?: number): void {
  if (!pal(g).enLine || !s) return
  txt(g.c, s.toUpperCase(), x, y, pal(g).en, size, pal(g).gold, { align, spacing: 0.2, maxW })
}
function head(g: G, b0: Box, title: string, en: string): Box {
  const p = pal(g)
  const ts = fitSize(g.c, title, p.head, Math.min(b0.h * 0.13, g.S * 0.05), b0.w)
  if (title) txt(g.c, title, b0.x, b0.y + ts * 0.62, p.head, ts, inkOf(g), { align: 'left' })
  let y = b0.y + (title ? ts * 1.35 : 0)
  if (en && p.enLine) {
    enLine(g, en, b0.x, y + g.S * 0.01, Math.min(b0.h * 0.06, g.S * 0.02), 'left', b0.w)
    y += g.S * 0.03
  }
  return { x: b0.x, y, w: b0.w, h: Math.max(1, b0.y + b0.h - y) }
}

// ── 演示卡（22） ─────────────────────────────────────────────────────

const goldnum: CardFn = (g, box, d) => {
  const p = pal(g)
  const b0 = wineCard(g, box)
  const [value = '0', label = '', en = ''] = d
  const kk = grow(g, 0.05, 0.9)
  const vs = fitSize(g.c, value, p.num, Math.min(b0.h * 0.5, g.S * 0.22), b0.w * 0.94)
  const yy = b0.y + b0.h * 0.42
  txt(g.c, countText(value, kk), cx(b0), yy, p.num, vs, p.gold)
  const lw = b0.w * 0.36 * grow(g, 0.3, 0.6)
  g.c.fillStyle = p.gold
  g.c.fillRect(cx(b0) - lw / 2, yy + vs * 0.55, lw, Math.max(2, g.k * 3))
  txt(g.c, label, cx(b0), yy + vs * 0.55 + b0.h * 0.13, p.head, Math.min(b0.h * 0.11, g.S * 0.044), p.ink, { maxW: b0.w })
  enLine(g, en || 'ANNUAL REVENUE', cx(b0), yy + vs * 0.55 + b0.h * 0.25, Math.min(b0.h * 0.06, g.S * 0.022), 'center', b0.w)
}
/** 竖排金色数据卡组：每张一个数据，一张张从下往上叠出来 */
const datastack: CardFn = (g, box, d) => {
  const p = pal(g)
  const list = items(d, 0).map(kv)
  const n = Math.max(1, list.length)
  const gap = g.S * 0.018
  const h = (box.h - gap * (n - 1)) / n
  list.forEach(([val, lab], i) => {
    const kk = grow(g, i * 0.25, 0.45)
    if (kk <= 0) return
    const bb = { x: box.x, y: box.y + i * (h + gap) + (1 - kk) * g.S * 0.04, w: box.w, h }
    g.c.save()
    g.c.globalAlpha *= kk
    g.c.fillStyle = alpha('#0b0e14', 0.72)
    g.c.fillRect(bb.x, bb.y, bb.w, bb.h)
    g.c.fillStyle = p.gold
    g.c.fillRect(bb.x, bb.y, g.k * 5, bb.h)
    const vs = fitSize(g.c, val, p.num, bb.h * 0.5, bb.w * 0.88)
    txt(g.c, countText(val, grow(g, i * 0.25, 0.9)), bb.x + g.k * 18, bb.y + bb.h * 0.4, p.num, vs, p.gold, { align: 'left' })
    txt(g.c, lab, bb.x + g.k * 18, bb.y + bb.h * 0.78, p.head, Math.min(bb.h * 0.17, g.S * 0.028), p.ink, { align: 'left', maxW: bb.w - g.k * 24 })
    g.c.restore()
  })
}
function boardBars(g: G, b0: Box, list: Array<[string, string]>, horizontal: boolean): void {
  const p = pal(g)
  const max = Math.max(...list.map(([, v]) => numOf(v)), 1)
  const ls = Math.min(b0.h * 0.08, g.S * 0.03)
  if (!horizontal) {
    const a = { x: b0.x, y: b0.y + ls * 1.4, w: b0.w, h: b0.h - ls * 3 }
    const gap = a.w / list.length
    list.forEach(([name, v], i) => {
      const kk = grow(g, 0.15 + i * 0.12, 0.8)
      const hh = (a.h * numOf(v)) / max * kk
      const x = a.x + gap * i + gap * 0.2
      const gr = g.c.createLinearGradient(0, a.y + a.h - hh, 0, a.y + a.h)
      gr.addColorStop(0, p.red)
      gr.addColorStop(1, shade(p.red, -0.35))
      g.c.fillStyle = gr
      g.c.fillRect(x, a.y + a.h - hh, gap * 0.6, hh)
      txt(g.c, countText(v, kk), x + gap * 0.3, a.y + a.h - hh - ls * 0.8, p.num, ls * 1.3, p.boardInk, { maxW: gap })
      txt(g.c, name, x + gap * 0.3, a.y + a.h + ls * 1.1, p.head, ls * 0.85, alpha(p.boardInk, 0.7), { maxW: gap })
    })
    line(g.c, a.x, a.y + a.h, a.x + a.w, a.y + a.h, alpha(p.boardInk, 0.4), g.k * 2, 'butt')
  } else {
    const total = list.reduce((s, [, v]) => s + numOf(v), 0) || 1
    const y = b0.y + b0.h * 0.3
    const bh = Math.min(b0.h * 0.22, g.S * 0.08)
    let x = b0.x
    const kk = grow(g, 0.1, 1)
    const cols = [p.red, shade(p.red, -0.3), p.gold, alpha(p.boardInk, 0.45), alpha(p.boardInk, 0.25)]
    list.forEach(([, v], i) => {
      const w = (b0.w * numOf(v)) / total * kk
      g.c.fillStyle = cols[i % cols.length] as string
      g.c.fillRect(x, y, Math.max(0, w - 2), bh)
      x += w
    })
    const ls2 = Math.min(g.S * 0.03, b0.h * 0.08)
    list.forEach(([name, v], i) => {
      const yy = y + bh + ls2 * 1.4 + i * ls2 * 1.6
      g.c.fillStyle = cols[i % cols.length] as string
      g.c.fillRect(b0.x, yy - ls2 * 0.35, ls2 * 0.7, ls2 * 0.7)
      txt(g.c, `${name}  ${Math.round((numOf(v) / total) * 100)}%`, b0.x + ls2 * 1.1, yy, p.head, ls2, p.boardInk, { align: 'left', alpha: grow(g, 0.4 + i * 0.1, 0.4) })
    })
  }
}
const boardbar: CardFn = (g, box, d) => {
  const b0 = head(g, board(g, box), d[0] ?? '', 'BY THE NUMBERS')
  boardBars(g, b0, items(d, 1).map(kv), false)
}
const boardshare: CardFn = (g, box, d) => {
  const b0 = head(g, board(g, box), d[0] ?? '', 'SHARE')
  boardBars(g, b0, items(d, 1).map(kv), true)
}
const boardline: CardFn = (g, box, d) => {
  const p = pal(g)
  const b0 = head(g, board(g, box), d[0] ?? '', 'TREND')
  const vals = (d[1] ?? '').split(/[,，]/).map(numOf)
  const labs = (d[2] ?? '').split(/[,，]/)
  if (vals.length < 2) return
  const ls = Math.min(b0.h * 0.08, g.S * 0.028)
  const a = { x: b0.x + ls, y: b0.y + ls, w: b0.w - ls * 2, h: b0.h - ls * 3 }
  const mx = Math.max(...vals)
  const pt = (i: number): [number, number] => [a.x + (a.w * i) / (vals.length - 1), a.y + a.h - (vals[i] as number) / (mx || 1) * a.h]
  const kk = grow(g, 0.1, 1.3) * (vals.length - 1)
  g.c.beginPath()
  const fi = Math.floor(kk)
  for (let i = 0; i <= Math.min(fi, vals.length - 1); i += 1) {
    const [x, y] = pt(i)
    if (i) g.c.lineTo(x, y)
    else g.c.moveTo(x, y)
  }
  if (fi < vals.length - 1) {
    const [x0, y0] = pt(fi)
    const [x1, y1] = pt(fi + 1)
    g.c.lineTo(lerp(x0, x1, kk - fi), lerp(y0, y1, kk - fi))
  }
  g.c.strokeStyle = p.red
  g.c.lineWidth = g.k * 6
  g.c.lineJoin = 'round'
  g.c.stroke()
  vals.forEach((_, i) => {
    if (i > kk + 0.01) return
    const [x, y] = pt(i)
    g.c.fillStyle = p.red
    g.c.beginPath()
    g.c.arc(x, y, g.k * 7, 0, Math.PI * 2)
    g.c.fill()
    if (i === vals.length - 1) txt(g.c, String((d[1] ?? '').split(/[,，]/)[i] ?? '').trim(), x, y - ls * 1.3, p.num, ls * 1.5, p.boardInk)
    if (labs[i]) txt(g.c, (labs[i] as string).trim(), x, a.y + a.h + ls * 1.2, p.head, ls * 0.8, alpha(p.boardInk, 0.65))
  })
}
/** 斜放截图：模糊底 + 斜放白纸（素材画面）+ 红框圈出说到的那一块 */
const shot: CardFn = (g, box, d) => {
  const p = pal(g)
  const { c, k } = g
  const pict = g.image(g.slot)
  c.save()
  c.beginPath()
  c.rect(box.x, box.y, box.w, box.h)
  c.clip()
  if (pict) {
    c.filter = `blur(${(g.S * 0.02).toFixed(1)}px) brightness(0.5)`
    const s = Math.max(box.w / pict.iw, box.h / pict.ih) * 1.1
    c.drawImage(pict.img, cx(box) - (pict.iw * s) / 2, cy(box) - (pict.ih * s) / 2, pict.iw * s, pict.ih * s)
    c.filter = 'none'
  } else {
    c.fillStyle = '#0d1016'
    c.fillRect(box.x, box.y, box.w, box.h)
  }
  c.restore()
  const w = box.w * 0.82
  const h = Math.min(box.h * 0.8, w * 0.62)
  const pb = { x: cx(box) - w / 2, y: cy(box) - h / 2, w, h }
  c.save()
  around(c, pb, 1, 1, (-4 * Math.PI) / 180)
  c.shadowColor = 'rgba(0,0,0,0.6)'
  c.shadowBlur = 30 * k
  c.fillStyle = '#ffffff'
  c.fillRect(pb.x - 8 * k, pb.y - 8 * k, pb.w + 16 * k, pb.h + 16 * k)
  c.shadowColor = 'transparent'
  if (pict) {
    c.save()
    c.beginPath()
    c.rect(pb.x, pb.y, pb.w, pb.h)
    c.clip()
    const s = Math.max(pb.w / pict.iw, pb.h / pict.ih) * (1 + 0.05 * clamp(g.lt / 4))
    c.drawImage(pict.img, cx(pb) - (pict.iw * s) / 2, cy(pb) - (pict.ih * s) / 2, pict.iw * s, pict.ih * s)
    c.restore()
  } else {
    c.fillStyle = '#e8e2d6'
    c.fillRect(pb.x, pb.y, pb.w, pb.h)
    for (let i = 0; i < 7; i += 1) {
      c.fillStyle = alpha('#1d232c', 0.18)
      c.fillRect(pb.x + pb.w * 0.08, pb.y + pb.h * (0.15 + i * 0.11), pb.w * (0.84 - (i % 3) * 0.15), pb.h * 0.04)
    }
  }
  const kk = grow(g, 0.4, 0.5)
  if (kk > 0) {
    const rb = { x: pb.x + pb.w * 0.12, y: pb.y + pb.h * 0.4, w: pb.w * 0.6, h: pb.h * 0.24 }
    c.strokeStyle = p.red
    c.lineWidth = 5 * k
    c.beginPath()
    c.ellipse(cx(rb), cy(rb), (rb.w / 2) * kk + 4, (rb.h / 2) * kk + 4, -0.03, 0, Math.PI * 2 * kk)
    c.stroke()
    if (d[1]) txt(c, d[1], rb.x + rb.w + 12 * k, rb.y - 6 * k, p.head, Math.min(g.S * 0.034, pb.h * 0.09), p.red, { align: 'left', stroke: '#ffffff', strokeW: 6 * k, alpha: grow(g, 0.7, 0.3) })
  }
  c.restore()
  if (d[0]) txt(c, d[0], cx(box), box.y + box.h - g.S * 0.022, p.head, Math.min(g.S * 0.026, box.h * 0.06), p.gold, { maxW: box.w * 0.9 })
}
const term: CardFn = (g, box, d) => {
  const p = pal(g)
  const b0 = wineCard(g, box)
  const [t0 = '', en = '', mean = ''] = d
  const ts = fitSize(g.c, t0, p.head, Math.min(b0.h * 0.22, g.S * 0.075), b0.w)
  txt(g.c, t0, b0.x, b0.y + ts * 0.62, p.head, ts, p.gold, { align: 'left' })
  enLine(g, en, b0.x, b0.y + ts * 1.32, Math.min(b0.h * 0.07, g.S * 0.024), 'left', b0.w)
  const lw = b0.w * grow(g, 0.2, 0.5)
  g.c.fillStyle = p.gold
  g.c.fillRect(b0.x, b0.y + ts * 1.62, lw, Math.max(1, g.k * 1.5))
  para(g.c, mean, { x: b0.x, y: b0.y + ts * 1.85, w: b0.w, h: b0.h - ts * 1.85 }, p.head, Math.min(b0.h * 0.1, g.S * 0.036), p.ink, 4, 'left', clamp((g.lt - 0.35) / 1.2) * g.rv)
}
const ledger: CardFn = (g, box, d) => {
  const p = pal(g)
  const b0 = head(g, wineCard(g, box), d[0] ?? '', 'LEDGER')
  const rows = items(d, 1).map(kv)
  const rh = Math.min(b0.h / Math.max(1, rows.length), g.S * 0.075)
  rows.forEach(([n, v], i) => {
    const kk = grow(g, 0.15 + i * 0.18, 0.35)
    const y = b0.y + rh * (i + 0.5)
    const last = i === rows.length - 1 && /合计|总|净|total/i.test(n)
    if (last) line(g.c, b0.x, y - rh * 0.5, b0.x + b0.w, y - rh * 0.5, p.gold, g.k * 2, 'butt')
    const sz = Math.min(rh * 0.42, g.S * 0.032)
    txt(g.c, n, b0.x, y, p.head, sz, p.ink, { align: 'left', alpha: kk, maxW: b0.w * 0.5 })
    const neg = /^[-−]/.test(v)
    txt(g.c, v, b0.x + b0.w, y, p.num, sz * 1.25, last ? p.gold : neg ? '#ff8a7a' : p.ink, { align: 'right', alpha: kk })
    // 点线连接
    g.c.save()
    g.c.globalAlpha *= 0.35 * kk
    g.c.setLineDash([2 * g.k, 6 * g.k])
    line(g.c, b0.x + measure(g.c, n, p.head, sz) + 10 * g.k, y, b0.x + b0.w - measure(g.c, v, p.num, sz * 1.25) - 10 * g.k, y, p.ink, g.k * 2, 'butt')
    g.c.restore()
  })
}
const ticker: CardFn = (g, box, d) => {
  const p = pal(g)
  const [name = '', val = '', chg = ''] = d
  const { c, k } = g
  c.fillStyle = alpha('#090b10', 0.86)
  c.fillRect(box.x, box.y, box.w, box.h)
  c.fillStyle = p.gold
  c.fillRect(box.x, box.y, box.w, 3 * k)
  const up = !/^[-−]/.test(chg)
  const col = up ? '#4cc38a' : '#ff6b5b'
  if (box.h > box.w * 0.6) {
    // 竖着的区：名称、数值、涨跌上下排
    const s = Math.min(box.w * 0.09, g.S * 0.034)
    txt(c, name, cx(box), box.y + box.h * 0.22, p.head, s, p.ink, { maxW: box.w * 0.9 })
    const vs = fitSize(c, val, p.num, Math.min(box.h * 0.3, g.S * 0.12), box.w * 0.86)
    txt(c, countText(val, grow(g, 0.1, 1)), cx(box), box.y + box.h * 0.5, p.num, vs, p.gold)
    txt(c, ` ${chg}`, cx(box), box.y + box.h * 0.78, p.num, s * 1.2, col, { maxW: box.w * 0.9, alpha: grow(g, 0.5, 0.3) })
    return
  }
  const h = box.h
  txt(c, name, box.x + h * 0.25, box.y + h * 0.5, p.head, Math.min(h * 0.32, g.S * 0.04), p.ink, { align: 'left', maxW: box.w * 0.4 })
  const vs = Math.min(h * 0.55, g.S * 0.08)
  txt(c, countText(val, grow(g, 0.1, 1)), box.x + box.w * 0.62, box.y + h * 0.52, p.num, vs, p.gold, { align: 'right' })
  const ax = box.x + box.w * 0.68
  const ay = box.y + h * 0.5
  const s = Math.min(h * 0.18, g.S * 0.025)
  c.fillStyle = col
  c.beginPath()
  c.moveTo(ax, ay + (up ? s : -s))
  c.lineTo(ax + s, ay + (up ? s : -s))
  c.lineTo(ax + s / 2, ay + (up ? -s : s))
  c.closePath()
  c.fill()
  txt(c, chg, ax + s * 1.6, ay, p.num, s * 2.2, col, { align: 'left' })
}
const podium: CardFn = (g, box, d) => {
  const p = pal(g)
  const b0 = head(g, wineCard(g, box), d[0] ?? '', 'RANKING')
  const list = items(d, 1).map(kv).slice(0, 3)
  const order = [1, 0, 2]
  const cols = [p.gold, '#c9ccd2', '#c0814d']
  const w = b0.w / 3
  order.forEach((idx, j) => {
    const it = list[idx]
    if (!it) return
    const hh = b0.h * [0.62, 0.46, 0.34][idx]!
    const kk = grow(g, 0.2 + (2 - idx) * 0.2, 0.5)
    const x = b0.x + w * j + w * 0.08
    const y = b0.y + b0.h - hh * kk
    g.c.fillStyle = alpha(cols[idx] as string, 0.9)
    g.c.fillRect(x, y, w * 0.84, hh * kk)
    txt(g.c, String(idx + 1), x + w * 0.42, y + Math.min(hh * kk, g.S * 0.06) * 0.5, p.num, Math.min(w * 0.4, g.S * 0.06), '#1b1410')
    txt(g.c, it[0], x + w * 0.42, y - g.S * 0.05, p.head, Math.min(w * 0.18, g.S * 0.03), p.ink, { maxW: w * 0.95, alpha: kk })
    txt(g.c, it[1], x + w * 0.42, y - g.S * 0.018, p.num, Math.min(w * 0.2, g.S * 0.032), cols[idx] as string, { alpha: kk })
  })
}
const split: CardFn = (g, box, d) => {
  const p = pal(g)
  const b0 = wineCard(g, box)
  const [an, av] = kv(d[0] ?? '')
  const [bn, bv] = kv(d[1] ?? '')
  const fa = numOf(av) / Math.max(1e-6, numOf(av) + numOf(bv))
  const kk = grow(g, 0.1, 1)
  const bar = { x: b0.x, y: b0.y + b0.h * 0.58, w: b0.w, h: Math.min(b0.h * 0.14, g.S * 0.05) }
  const gr = g.c.createLinearGradient(bar.x, 0, bar.x + bar.w * fa, 0)
  gr.addColorStop(0, shade(p.gold, 0.2))
  gr.addColorStop(1, p.gold)
  g.c.fillStyle = gr
  g.c.fillRect(bar.x, bar.y, bar.w * fa * kk, bar.h)
  g.c.fillStyle = alpha(p.ink, 0.22)
  g.c.fillRect(bar.x + bar.w * fa * kk, bar.y, bar.w * (1 - fa * kk), bar.h)
  const vs = Math.min(b0.h * 0.34, g.S * 0.12)
  txt(g.c, `${countText(av, kk)}%`, b0.x, b0.y + b0.h * 0.28, p.num, vs, p.gold, { align: 'left' })
  txt(g.c, `${countText(bv, kk)}%`, b0.x + b0.w, b0.y + b0.h * 0.28, p.num, vs * 0.8, p.ink, { align: 'right' })
  txt(g.c, an, b0.x, bar.y + bar.h + b0.h * 0.12, p.head, Math.min(b0.h * 0.09, g.S * 0.032), p.ink, { align: 'left' })
  txt(g.c, bn, b0.x + b0.w, bar.y + bar.h + b0.h * 0.12, p.head, Math.min(b0.h * 0.09, g.S * 0.032), muted(g), { align: 'right' })
}
const formula: CardFn = (g, box, d) => {
  const p = pal(g)
  const b0 = wineCard(g, box)
  const xs = items(d, 0)
  const isOp = (s: string): boolean => /^[×x÷+\-−=≈＝*/]$/.test(s)
  let size = Math.min(b0.h * 0.22, g.S * 0.06)
  const ws = (sz: number): number[] => xs.map((s) => (isOp(s) ? measure(g.c, s, p.num, sz * 1.2) + sz * 0.6 : measure(g.c, s, p.num, sz) + sz * 0.8))
  let wl = ws(size)
  const tot = wl.reduce((a, w) => a + w, 0)
  if (tot > b0.w) {
    size *= b0.w / tot
    wl = ws(size)
  }
  let x = cx(b0) - wl.reduce((a, w) => a + w, 0) / 2
  xs.forEach((s, i) => {
    const kk = grow(g, i * 0.16, 0.3)
    const w = wl[i] as number
    if (kk > 0) {
      const last = i === xs.length - 1
      if (!isOp(s)) {
        g.c.strokeStyle = alpha(p.gold, last ? 1 : 0.5)
        g.c.lineWidth = g.k * (last ? 3 : 1.5)
        g.c.strokeRect(x + size * 0.1, cy(b0) - size * 0.8, w - size * 0.2, size * 1.6)
      }
      txt(g.c, s, x + w / 2, cy(b0) + (1 - kk) * size * 0.4, p.num, isOp(s) ? size * 1.2 : size, last || isOp(s) ? p.gold : p.ink, { alpha: kk })
    }
    x += w
  })
}
const month: CardFn = (g, box, d) => {
  const p = pal(g)
  const b0 = head(g, wineCard(g, box), d[0] ?? '', 'CALENDAR')
  const [lo, hi] = (d[1] ?? '').split(/[-–~]/).map((s) => parseInt(s, 10))
  const cols = 7
  const rows = 5
  const cw = b0.w / cols
  const ch = (b0.h - (d[2] ? g.S * 0.045 : 0)) / rows
  for (let i = 0; i < 31; i += 1) {
    const x = b0.x + (i % cols) * cw
    const y = b0.y + Math.floor(i / cols) * ch
    const on = lo !== undefined && !Number.isNaN(lo) && i + 1 >= lo && i + 1 <= (hi ?? lo)
    const kk = on ? grow(g, 0.3 + (i + 1 - (lo ?? 0)) * 0.04, 0.3) : 1
    if (on) {
      g.c.fillStyle = alpha(p.gold, 0.2 + 0.8 * kk)
      g.c.fillRect(x + 2, y + 2, cw - 4, ch - 4)
    }
    txt(g.c, String(i + 1), x + cw / 2, y + ch / 2, p.num, Math.min(ch * 0.45, g.S * 0.03), on && kk > 0.5 ? '#1b1410' : p.ink)
  }
  if (d[2]) txt(g.c, d[2], cx(b0), b0.y + b0.h - g.S * 0.02, p.head, g.S * 0.026, p.gold, { maxW: b0.w, alpha: grow(g, 0.8, 0.4) })
}
const era: CardFn = (g, box, d) => {
  const p = pal(g)
  const b0 = wineCard(g, box)
  const xs = items(d, 0).map(kv)
  const y = b0.y + b0.h * 0.46
  line(g.c, b0.x, y, b0.x + b0.w * grow(g, 0, 1), y, p.gold, g.k * 2, 'butt')
  const step = b0.w / Math.max(1, xs.length)
  xs.forEach(([tm, ev], i) => {
    const kk = grow(g, 0.2 + i * 0.25, 0.4)
    if (kk <= 0) return
    const x = b0.x + step * (i + 0.5)
    g.c.save()
    g.c.globalAlpha *= kk
    g.c.fillStyle = p.gold
    g.c.beginPath()
    g.c.moveTo(x, y - 9 * g.k)
    g.c.lineTo(x + 9 * g.k, y)
    g.c.lineTo(x, y + 9 * g.k)
    g.c.lineTo(x - 9 * g.k, y)
    g.c.fill()
    txt(g.c, tm, x, y - b0.h * 0.18, p.num, Math.min(b0.h * 0.16, g.S * 0.05), p.gold, { maxW: step * 0.95 })
    para(g.c, ev, { x: x - step * 0.46, y: y + b0.h * 0.08, w: step * 0.92, h: b0.h * 0.4 }, p.head, Math.min(b0.h * 0.08, g.S * 0.028), p.ink, 2, 'center')
    g.c.restore()
  })
}
const quote: CardFn = (g, box, d) => {
  const p = pal(g)
  const b0 = wineCard(g, box)
  const qs = Math.min(b0.h * 0.42, g.S * 0.16)
  txt(g.c, '“', b0.x + qs * 0.2, b0.y + qs * 0.45, 'serif', qs, p.gold, { align: 'left' })
  const hh = para(g.c, d[0] ?? '', { x: b0.x + qs * 0.1, y: b0.y + qs * 0.62, w: b0.w - qs * 0.2, h: b0.h }, p.head, Math.min(b0.h * 0.13, g.S * 0.05), p.ink, 4, 'left', clamp(g.lt / 1.4) * g.rv)
  if (d[1]) txt(g.c, `—— ${d[1]}`, b0.x + b0.w, Math.min(b0.y + b0.h - g.S * 0.01, b0.y + qs * 0.62 + hh + g.S * 0.035), p.head, Math.min(b0.h * 0.07, g.S * 0.026), p.gold, { align: 'right', alpha: grow(g, 1.1, 0.4) })
}
const delta: CardFn = (g, box, d) => {
  const p = pal(g)
  const b0 = wineCard(g, box)
  const [an, av] = kv(d[0] ?? '')
  const [bn, bv] = kv(d[1] ?? '')
  const vs = Math.min(b0.h * 0.32, b0.w * 0.17)
  const y = b0.y + b0.h * 0.42
  txt(g.c, av, b0.x + b0.w * 0.2, y, p.num, vs, alpha(p.ink, 0.55), { maxW: b0.w * 0.38 })
  txt(g.c, an, b0.x + b0.w * 0.2, y + vs * 0.8, p.head, vs * 0.28, muted(g), { maxW: b0.w * 0.38 })
  const ka = grow(g, 0.4, 0.4)
  if (ka > 0) arrow(g.c, b0.x + b0.w * 0.42, y, b0.x + b0.w * 0.42 + b0.w * 0.14 * ka, y, p.gold, g.k * 5, g.k * 18)
  const kb = grow(g, 0.6, 0.5)
  txt(g.c, countText(bv, kb), b0.x + b0.w * 0.78, y, p.num, vs * 1.2, p.gold, { maxW: b0.w * 0.42 })
  txt(g.c, bn, b0.x + b0.w * 0.78, y + vs * 0.85, p.head, vs * 0.28, p.ink, { maxW: b0.w * 0.42, alpha: kb })
  if (d[2]) txt(g.c, d[2], cx(b0), b0.y + b0.h * 0.9, p.head, Math.min(b0.h * 0.08, g.S * 0.03), p.gold, { maxW: b0.w, alpha: grow(g, 1, 0.4) })
}
const ring: CardFn = (g, box, d) => {
  const p = pal(g)
  const b0 = head(g, wineCard(g, box), d[0] ?? '', 'SHARE')
  const list = items(d, 1).map(kv)
  const total = list.reduce((s, [, v]) => s + numOf(v), 0) || 1
  const R = Math.min(b0.w * 0.26, b0.h * 0.44)
  const x0 = b0.x + R * 1.1
  const y0 = cy(b0)
  const kk = grow(g, 0.1, 1.1)
  let a0 = -Math.PI / 2
  const cols = [p.gold, shade(p.gold, -0.35), '#c9ccd2', alpha(p.ink, 0.35)]
  list.forEach(([, v], i) => {
    const a = (numOf(v) / total) * Math.PI * 2 * kk
    g.c.beginPath()
    g.c.arc(x0, y0, R, a0, a0 + a)
    g.c.strokeStyle = cols[i % cols.length] as string
    g.c.lineWidth = R * 0.3
    g.c.stroke()
    a0 += a
  })
  txt(g.c, `${Math.round((numOf(list[0]?.[1] ?? '0') / total) * 100 * kk)}%`, x0, y0, p.num, R * 0.55, p.gold)
  list.forEach(([n, v], i) => {
    const yy = b0.y + b0.h * 0.2 + i * g.S * 0.05
    g.c.fillStyle = cols[i % cols.length] as string
    g.c.fillRect(x0 + R * 1.4, yy - g.S * 0.01, g.S * 0.02, g.S * 0.02)
    txt(g.c, `${n}  ${v}`, x0 + R * 1.4 + g.S * 0.03, yy, p.head, g.S * 0.028, p.ink, { align: 'left', maxW: b0.x + b0.w - x0 - R * 1.5, alpha: grow(g, 0.3 + i * 0.12, 0.4) })
  })
}
const headline: CardFn = (g, box, d) => {
  const { c, k } = g
  const [name = '', title = '', date = ''] = d
  c.save()
  around(c, box, 1, 1, (-2.5 * Math.PI) / 180)
  c.shadowColor = 'rgba(0,0,0,0.5)'
  c.shadowBlur = 24 * k
  c.fillStyle = '#ece6d8'
  c.fillRect(box.x, box.y, box.w, box.h)
  c.shadowColor = 'transparent'
  const b0 = inset(box, 22 * k)
  txt(c, name, cx(b0), b0.y + g.S * 0.03, 'serif', Math.min(g.S * 0.05, b0.h * 0.12), '#1b1b1b', { maxW: b0.w })
  line(c, b0.x, b0.y + g.S * 0.065, b0.x + b0.w, b0.y + g.S * 0.065, '#1b1b1b', 2 * k, 'butt')
  txt(c, date, b0.x, b0.y + g.S * 0.082, 'serif', g.S * 0.018, '#555', { align: 'left' })
  para(c, title, { x: b0.x, y: b0.y + g.S * 0.105, w: b0.w, h: b0.h }, 'heavy', Math.min(g.S * 0.055, b0.h * 0.15), '#121212', 3, 'left', clamp(g.lt / 0.9))
  for (let i = 0; i < 5; i += 1) {
    c.fillStyle = 'rgba(0,0,0,0.14)'
    c.fillRect(b0.x + (i % 2) * b0.w * 0.51, b0.y + b0.h * (0.68 + Math.floor(i / 2) * 0.1), b0.w * 0.47, b0.h * 0.035)
  }
  c.restore()
}
const risk: CardFn = (g, box, d) => {
  const p = pal(g)
  const b0 = head(g, wineCard(g, box), d[0] ?? '', 'RISK METER')
  const [cur = '0', mx = '10'] = (d[1] ?? '').replace(/：/g, ':').split(':')
  const frac = clamp(numOf(cur) / Math.max(1e-6, numOf(mx)))
  const R = Math.min(b0.w * 0.42, b0.h * 0.78)
  const x0 = cx(b0)
  const y0 = b0.y + R * 1.02
  const cols = ['#4cc38a', '#e7c24b', '#e2603f']
  for (let i = 0; i < 3; i += 1) {
    g.c.beginPath()
    g.c.arc(x0, y0, R, Math.PI + (Math.PI * i) / 3, Math.PI + (Math.PI * (i + 1)) / 3 - 0.03)
    g.c.strokeStyle = cols[i] as string
    g.c.lineWidth = R * 0.16
    g.c.stroke()
  }
  const a = Math.PI + Math.PI * frac * grow(g, 0.1, 1.1)
  line(g.c, x0, y0, x0 + Math.cos(a) * R * 0.8, y0 + Math.sin(a) * R * 0.8, p.ink, g.k * 5)
  g.c.fillStyle = p.gold
  g.c.beginPath()
  g.c.arc(x0, y0, g.k * 10, 0, Math.PI * 2)
  g.c.fill()
  if (d[2]) txt(g.c, d[2], x0, Math.min(b0.y + b0.h - g.S * 0.01, y0 + R * 0.22), p.head, Math.min(R * 0.15, g.S * 0.028), p.ink, { maxW: b0.w })
}
const coins: CardFn = (g, box, d) => {
  const p = pal(g)
  const b0 = wineCard(g, box)
  const kk = grow(g, 0, 1.2)
  const r = Math.min(b0.w * 0.09, b0.h * 0.09)
  const base = b0.y + b0.h * 0.92
  ;[6, 9, 7].forEach((n0, ci) => {
    const x = b0.x + b0.w * 0.12 + ci * r * 2.5
    for (let j = 0; j < Math.round(n0 * kk); j += 1) {
      g.c.beginPath()
      g.c.ellipse(x, base - j * r * 0.42, r, r * 0.38, 0, 0, Math.PI * 2)
      g.c.fillStyle = shade(p.gold, j % 2 ? -0.1 : 0)
      g.c.fill()
      g.c.strokeStyle = shade(p.gold, -0.45)
      g.c.lineWidth = g.k * 2
      g.c.stroke()
    }
  })
  const vx = b0.x + b0.w * 0.12 + 3 * r * 2.5
  const vs = fitSize(g.c, d[0] ?? '', p.num, Math.min(b0.h * 0.3, g.S * 0.11), b0.x + b0.w - vx)
  txt(g.c, countText(d[0] ?? '', kk), vx, b0.y + b0.h * 0.42, p.num, vs, p.gold, { align: 'left' })
  txt(g.c, d[1] ?? '', vx, b0.y + b0.h * 0.42 + vs * 0.85, p.head, Math.min(b0.h * 0.1, g.S * 0.034), p.ink, { align: 'left', maxW: b0.x + b0.w - vx })
}
const funnel: CardFn = (g, box, d) => {
  const p = pal(g)
  const b0 = head(g, wineCard(g, box), d[0] ?? '', 'FUNNEL')
  const xs = items(d, 1).map(kv)
  const n = Math.max(1, xs.length)
  const rh = b0.h / n
  xs.forEach(([name, v], i) => {
    const kk = grow(g, i * 0.25, 0.45)
    if (kk <= 0) return
    const w0 = b0.w * 0.8 * (1 - (i / n) * 0.6)
    const w1 = b0.w * 0.8 * (1 - ((i + 1) / n) * 0.6)
    const x0 = b0.x + b0.w * 0.4
    const y = b0.y + rh * i
    g.c.save()
    g.c.globalAlpha *= kk
    g.c.beginPath()
    g.c.moveTo(x0 - w0 / 2, y + 2)
    g.c.lineTo(x0 + w0 / 2, y + 2)
    g.c.lineTo(x0 + w1 / 2, y + rh - 2)
    g.c.lineTo(x0 - w1 / 2, y + rh - 2)
    g.c.closePath()
    g.c.fillStyle = i === n - 1 ? p.gold : alpha(p.gold, 0.25 + 0.15 * i)
    g.c.fill()
    txt(g.c, name, x0, y + rh / 2, p.head, Math.min(rh * 0.34, g.S * 0.03), i === n - 1 ? '#1b1410' : p.ink, { maxW: w1 * 0.85 })
    txt(g.c, v, b0.x + b0.w, y + rh / 2, p.num, Math.min(rh * 0.45, g.S * 0.04), p.gold, { align: 'right' })
    g.c.restore()
  })
}
const seal: CardFn = (g, box, d) => {
  const p = pal(g)
  const [no = '', zh = '', en = ''] = d
  const r = Math.min(box.h * 0.4, box.w * 0.22)
  const x0 = box.x + r * 1.1
  const y0 = cy(box)
  const kk = Ez.back(grow(g, 0, 0.5))
  g.c.save()
  g.c.translate(x0, y0)
  g.c.scale(kk, kk)
  g.c.fillStyle = p.wine
  g.c.beginPath()
  g.c.arc(0, 0, r, 0, Math.PI * 2)
  g.c.fill()
  g.c.strokeStyle = p.gold
  g.c.lineWidth = g.k * 3
  g.c.stroke()
  g.c.beginPath()
  g.c.arc(0, 0, r * 0.82, 0, Math.PI * 2)
  g.c.lineWidth = g.k * 1.2
  g.c.stroke()
  txt(g.c, no, 0, 0, p.num, r * 0.9, p.gold)
  g.c.restore()
  txt(g.c, zh, x0 + r * 1.3, y0 - r * 0.2, p.head, Math.min(r * 0.6, g.S * 0.05), p.ink, { align: 'left', maxW: box.x + box.w - x0 - r * 1.3, alpha: grow(g, 0.2, 0.4) })
  enLine(g, en, x0 + r * 1.3, y0 + r * 0.42, Math.min(r * 0.26, g.S * 0.022), 'left', box.x + box.w - x0 - r * 1.3)
}

// ── 关键词摆法（20） ─────────────────────────────────────────────────

const inZone = (_g: G, zone: Zone, draw: (p: number) => void): KwPlan => ({ boxes: [zone], draw })
/** 主讲旁边找一块空地放一个框（围着主画面摆的几种用） */
function besideHost(g: G, w: number, h: number, prefer: 'side' | 'top' = 'side'): Box | null {
  const hb = g.host
  const m = g.S * 0.02
  const cands: Box[] = []
  if (hb) {
    const sides: Array<[number, number]> = prefer === 'top'
      ? [[cx(hb) - w / 2, hb.y - h - m], [hb.x + hb.w + m, hb.y], [hb.x - w - m, hb.y], [cx(hb) - w / 2, hb.y + hb.h + m]]
      : [[hb.x + hb.w + m, cy(hb) - h / 2], [hb.x - w - m, cy(hb) - h / 2], [hb.x + hb.w + m, hb.y], [hb.x - w - m, hb.y], [cx(hb) - w / 2, hb.y - h - m], [cx(hb) - w / 2, hb.y + hb.h + m]]
    for (const [x, y] of sides) cands.push({ x, y, w, h })
  }
  return cands.find((bb) => bb.x >= m && bb.y >= g.H * 0.06 && bb.x + bb.w <= g.W - m && bb.y + bb.h <= g.band.y - m) ?? null
}
const KW: Record<string, KwFn> = {
  gold: (g, zone, ws) => {
    const p = pal(g)
    const text = ws.join(' ')
    const size = Math.min(g.S * 0.12, zone.h * 0.5)
    const w = Math.min(measure(g.c, text, p.num, size), g.W * 0.4)
    const h = size * 1.1
    const zw = Math.min(w, zone.w)
    const bb = besideHost(g, w, h) ?? { x: cx(zone) - zw / 2, y: cy(zone) - h / 2, w: zw, h }
    return { boxes: [bb], draw: (k) => txt(g.c, text, cx(bb), cy(bb), p.num, size, p.gold, { maxW: bb.w, alpha: k, stroke: 'rgba(0,0,0,0.35)', strokeW: size * 0.05 }) }
  },
  en: (g, zone, ws) => inZone(g, zone, (k) => {
    const p = pal(g)
    const [zh = '', en = ''] = ws
    const s = fitSize(g.c, zh, p.head, Math.min(zone.h * 0.4, g.S * 0.1), zone.w * 0.94)
    txt(g.c, zh, cx(zone), cy(zone) - s * 0.15, p.head, s, p.ink, { alpha: k })
    txt(g.c, (en || 'KEY POINT').toUpperCase(), cx(zone), cy(zone) + s * 0.65, p.en, s * 0.3, p.gold, { spacing: 0.3, alpha: clamp(k * 2 - 0.5), maxW: zone.w })
  }),
  badge: (g, zone, ws) => inZone(g, zone, (k) => {
    const p = pal(g)
    const [zh = '', en = ''] = ws
    const r = Math.min(zone.h * 0.32, g.S * 0.05)
    const x0 = zone.x + r * 1.2
    const y0 = zone.y + zone.h - r * 1.4
    g.c.save()
    g.c.globalAlpha *= k
    g.c.fillStyle = p.wine
    g.c.beginPath()
    g.c.arc(x0, y0, r, 0, Math.PI * 2)
    g.c.fill()
    g.c.strokeStyle = p.gold
    g.c.lineWidth = g.k * 2
    g.c.stroke()
    txt(g.c, zh.slice(0, 1), x0, y0, p.head, r, p.gold)
    txt(g.c, zh, x0 + r * 1.4, y0 - r * 0.3, p.head, r * 0.62, p.ink, { align: 'left' })
    txt(g.c, (en || 'TOPIC').toUpperCase(), x0 + r * 1.4, y0 + r * 0.45, p.en, r * 0.36, p.gold, { align: 'left', spacing: 0.2 })
    g.c.restore()
  }),
  ribbon: (g, zone, ws) => inZone(g, zone, (k) => {
    const p = pal(g)
    const text = ws.join('  ')
    const h = Math.min(zone.h * 0.4, g.S * 0.08)
    const w = zone.w * Ez.out3(k)
    const y = cy(zone) - h / 2
    g.c.fillStyle = p.wine
    g.c.beginPath()
    g.c.moveTo(zone.x, y)
    g.c.lineTo(zone.x + w, y)
    g.c.lineTo(zone.x + w - h * 0.4, y + h)
    g.c.lineTo(zone.x - h * 0.4 + 1, y + h)
    g.c.closePath()
    g.c.fill()
    g.c.fillStyle = p.gold
    g.c.fillRect(zone.x, y, w, g.k * 2)
    txt(g.c, text, zone.x + zone.w * 0.48, y + h / 2, p.head, h * 0.52, p.ink, { maxW: zone.w * 0.85, alpha: clamp(k * 2 - 0.6) })
  }),
  pin: (g, zone, ws) => inZone(g, zone, (k) => {
    const p = pal(g)
    ws.slice(0, 4).forEach((w, i) => {
      const kk = clamp(k * 2 - i * 0.3)
      if (kk <= 0) return
      const x = zone.x + zone.w * (0.2 + (i % 2) * 0.5 + hash(i) * 0.1)
      const y = zone.y + zone.h * (0.3 + Math.floor(i / 2) * 0.4)
      line(g.c, x, y, x, y + zone.h * 0.16 * kk, p.gold, g.k * 2)
      g.c.fillStyle = p.red
      g.c.beginPath()
      g.c.arc(x, y + zone.h * 0.16 * kk, g.k * 6, 0, Math.PI * 2)
      g.c.fill()
      const s = Math.min(g.S * 0.036, zone.h * 0.13)
      const tw = measure(g.c, w, p.head, s) + s
      rr(g.c, { x: x - tw / 2, y: y - s * 1.6, w: tw, h: s * 1.5 }, 4 * g.k, p.wine, p.gold, g.k * 1.5)
      txt(g.c, w, x, y - s * 0.85, p.head, s, p.ink, { alpha: kk })
    })
  }),
  column: (g, zone, ws) => inZone(g, zone, (k) => {
    const p = pal(g)
    const n = Math.max(1, ws.length)
    const h = zone.h / n
    ws.forEach((w, i) => {
      const kk = clamp(k * 2 - i * 0.25)
      const s = Math.min(h * 0.45, g.S * 0.06)
      txt(g.c, w, zone.x + zone.w, zone.y + h * (i + 0.5) + (1 - kk) * s, p.num, s, i === 0 ? p.gold : p.ink, { align: 'right', alpha: kk, maxW: zone.w })
      line(g.c, zone.x + zone.w * 0.3, zone.y + h * (i + 1) - 2, zone.x + zone.w, zone.y + h * (i + 1) - 2, alpha(p.gold, 0.4 * kk), g.k)
    })
  }),
  ticker: (g, zone, ws) => {
    const p = pal(g)
    const h = Math.min(zone.h, g.S * 0.07)
    const bb = { x: zone.x, y: zone.y + zone.h - h, w: zone.w, h }
    return {
      boxes: [bb],
      draw: (k) => {
        g.c.save()
        g.c.globalAlpha *= k
        g.c.fillStyle = alpha('#06080c', 0.85)
        g.c.fillRect(bb.x, bb.y, bb.w, bb.h)
        g.c.fillStyle = p.gold
        g.c.fillRect(bb.x, bb.y, bb.w, g.k * 2)
        g.c.beginPath()
        g.c.rect(bb.x, bb.y, bb.w, bb.h)
        g.c.clip()
        const str = ws.map((w, i) => `${w}  ${i % 2 ? '▼' : '▲'}  `).join('   ')
        const s = h * 0.48
        const sw = measure(g.c, str, p.head, s) + s * 4
        const off = (g.t * g.S * 0.12) % Math.max(1, sw)
        for (let x = bb.x - off; x < bb.x + bb.w; x += sw) txt(g.c, str, x, cy(bb), p.head, s, p.gold, { align: 'left' })
        g.c.restore()
      }
    }
  },
  seal: (g, zone, ws) => inZone(g, zone, (k) => {
    const p = pal(g)
    const text = ws.join(' ')
    const s = Math.min(zone.h * 0.3, g.S * 0.065)
    const w = Math.min(measure(g.c, text, p.head, s) + s * 1.6, zone.w)
    const bb = { x: cx(zone) - w / 2, y: cy(zone) - s, w, h: s * 2 }
    g.c.save()
    around(g.c, bb, lerp(1.6, 1, Ez.out4(k)), lerp(1.6, 1, Ez.out4(k)), -0.05)
    g.c.globalAlpha *= clamp(k * 3)
    g.c.strokeStyle = p.gold
    g.c.lineWidth = g.k * 3
    g.c.strokeRect(bb.x, bb.y, bb.w, bb.h)
    g.c.strokeRect(bb.x + 5 * g.k, bb.y + 5 * g.k, bb.w - 10 * g.k, bb.h - 10 * g.k)
    txt(g.c, text, cx(bb), cy(bb), p.head, s, p.gold, { maxW: bb.w - s })
    g.c.restore()
  }),
  bracket: (g, zone, ws) => inZone(g, zone, (k) => {
    const p = pal(g)
    const text = ws.join(' ')
    const s = fitSize(g.c, text, p.head, Math.min(zone.h * 0.3, g.S * 0.07), zone.w * 0.78)
    const w = measure(g.c, text, p.head, s)
    const x0 = cx(zone) - w / 2 - s * 0.6
    const x1 = cx(zone) + w / 2 + s * 0.6
    const y0 = cy(zone) - s * 0.9
    const y1 = cy(zone) + s * 0.9
    const kk = Ez.out3(k)
    const L = s * 0.5 * kk
    g.c.strokeStyle = p.gold
    g.c.lineWidth = g.k * 3
    g.c.beginPath()
    g.c.moveTo(x0 + L, y0)
    g.c.lineTo(x0, y0)
    g.c.lineTo(x0, y1)
    g.c.lineTo(x0 + L, y1)
    g.c.moveTo(x1 - L, y0)
    g.c.lineTo(x1, y0)
    g.c.lineTo(x1, y1)
    g.c.lineTo(x1 - L, y1)
    g.c.stroke()
    txt(g.c, text, cx(zone), cy(zone), p.head, s, p.ink, { alpha: clamp(k * 2 - 0.4) })
  }),
  dual: (g, zone, ws) => inZone(g, zone, (k) => {
    const p = pal(g)
    const [a = '', b0 = ''] = ws
    const s = Math.min(zone.h * 0.3, g.S * 0.07)
    const lh = zone.h * 0.5 * Ez.out3(k)
    line(g.c, cx(zone), cy(zone) - lh / 2, cx(zone), cy(zone) + lh / 2, p.gold, g.k * 3, 'butt')
    txt(g.c, a, cx(zone) - s * 0.6, cy(zone), p.head, s, p.ink, { align: 'right', maxW: zone.w * 0.45, alpha: clamp(k * 2 - 0.3) })
    txt(g.c, b0, cx(zone) + s * 0.6, cy(zone), p.head, s, p.gold, { align: 'left', maxW: zone.w * 0.45, alpha: clamp(k * 2 - 0.6) })
  }),
  counter: (g, zone, ws) => inZone(g, zone, (k) => {
    const p = pal(g)
    const [n0 = '0', unit = ''] = ws
    const s = fitSize(g.c, n0, p.num, Math.min(zone.h * 0.6, g.S * 0.2), zone.w * 0.7)
    const w = measure(g.c, n0, p.num, s)
    txt(g.c, countText(n0, Ez.out3(clamp(g.lt / 1.1))), cx(zone) + w / 2, cy(zone), p.num, s, p.gold, { align: 'right', alpha: k })
    txt(g.c, unit, cx(zone) + w / 2 + s * 0.1, cy(zone) + s * 0.25, p.head, s * 0.28, p.ink, { align: 'left', alpha: k })
  }),
  headline: (g, zone, ws) => inZone(g, zone, (k) => {
    const p = pal(g)
    const text = ws[0] ?? ''
    const lw = zone.w * Ez.out3(k)
    line(g.c, cx(zone) - lw / 2, zone.y + zone.h * 0.25, cx(zone) + lw / 2, zone.y + zone.h * 0.25, p.gold, g.k * 2, 'butt')
    line(g.c, cx(zone) - lw / 2, zone.y + zone.h * 0.75, cx(zone) + lw / 2, zone.y + zone.h * 0.75, p.gold, g.k * 2, 'butt')
    txt(g.c, text, cx(zone), cy(zone), 'serif', Math.min(zone.h * 0.32, g.S * 0.075), p.ink, { maxW: zone.w * 0.95, alpha: clamp(k * 2 - 0.5) })
    txt(g.c, ws[1] ?? new Date(2026, 11, 8).toLocaleDateString('zh-CN'), zone.x + zone.w, zone.y + zone.h * 0.18, p.en, g.S * 0.018, p.gold, { align: 'right', alpha: k })
  }),
  up: (g, zone, ws) => inZone(g, zone, (k) => {
    const p = pal(g)
    const s = Math.min(zone.h * 0.35, g.S * 0.08)
    const ax = cx(zone) - measure(g.c, ws.join(' '), p.head, s) / 2 - s
    const y = cy(zone)
    arrow(g.c, ax, y + s * 0.6, ax, y + s * 0.6 - s * 1.3 * Ez.out3(k), '#4cc38a', g.k * 6, s * 0.5)
    txt(g.c, ws.join(' '), ax + s * 0.6, y, p.head, s, p.ink, { align: 'left', alpha: k, maxW: zone.w * 0.85 })
  }),
  down: (g, zone, ws) => inZone(g, zone, (k) => {
    const p = pal(g)
    const s = Math.min(zone.h * 0.35, g.S * 0.08)
    const ax = cx(zone) - measure(g.c, ws.join(' '), p.head, s) / 2 - s
    const y = cy(zone)
    arrow(g.c, ax, y - s * 0.6, ax, y - s * 0.6 + s * 1.3 * Ez.out3(k), '#ff6b5b', g.k * 6, s * 0.5)
    txt(g.c, ws.join(' '), ax + s * 0.6, y, p.head, s, p.ink, { align: 'left', alpha: k, maxW: zone.w * 0.85 })
  }),
  chips: (g, zone, ws) => inZone(g, zone, (k) => {
    const p = pal(g)
    const s = Math.min(zone.h * 0.2, g.S * 0.034)
    const widths = ws.map((w) => measure(g.c, w, p.head, s) + s * 1.4)
    const total = widths.reduce((a, w) => a + w + s * 0.5, 0)
    let x = cx(zone) - total / 2
    ws.forEach((w, i) => {
      const kk = clamp(k * 2 - i * 0.2)
      const ww = widths[i] as number
      rr(g.c, { x, y: cy(zone) - s * 0.9 + (1 - kk) * s, w: ww, h: s * 1.8 }, 3 * g.k, alpha('#0b0e14', 0.8 * kk), alpha(p.gold, kk), g.k * 1.5)
      txt(g.c, w, x + ww / 2, cy(zone) + (1 - kk) * s, p.head, s, p.gold, { alpha: kk })
      x += ww + s * 0.5
    })
  }),
  corner: (g, zone, ws) => {
    const p = pal(g)
    const hb = g.host ?? zone
    const s = Math.min(g.S * 0.034, hb.h * 0.08)
    const text = ws.join(' ')
    const w = measure(g.c, text, p.head, s) + s * 1.6
    const bb = { x: hb.x + hb.w - w, y: hb.y - s * 2.2 - g.S * 0.01, w, h: s * 2.2 }
    const ok = bb.y > g.H * 0.05
    const bx = ok ? bb : { ...bb, y: hb.y + hb.h + g.S * 0.01 }
    return {
      boxes: [bx],
      draw: (k) => {
        g.c.save()
        g.c.globalAlpha *= k
        g.c.fillStyle = p.gold
        g.c.fillRect(bx.x, bx.y, bx.w, bx.h)
        txt(g.c, text, cx(bx), cy(bx), p.head, s, '#1b1410')
        g.c.restore()
      }
    }
  },
  halo: (g, zone, ws) => {
    const p = pal(g)
    const hb = g.host ?? zone
    const text = ws.join(' · ')
    const chars = Array.from(text)
    const R = Math.max(hb.w, hb.h) * 0.5 + g.S * 0.04
    const s = Math.min(g.S * 0.04, (Math.PI * R * 0.8) / Math.max(1, chars.length))
    const bb = { x: cx(hb) - R - s, y: cy(hb) - R - s * 1.4, w: (R + s) * 2, h: R * 0.7 }
    return {
      boxes: [bb],
      draw: (k) => {
        const span = (chars.length * s * 1.05) / R
        chars.forEach((ch, j) => {
          const kk = clamp(k * chars.length * 0.5 - j * 0.4)
          if (kk <= 0) return
          const a = -Math.PI / 2 + (j - (chars.length - 1) / 2) * (span / Math.max(1, chars.length - 1))
          g.c.save()
          g.c.translate(cx(hb) + Math.cos(a) * R, cy(hb) + Math.sin(a) * R)
          g.c.rotate(a + Math.PI / 2)
          txt(g.c, ch, 0, 0, p.head, s, p.gold, { alpha: kk })
          g.c.restore()
        })
      }
    }
  },
  caption: (g, zone, ws) => {
    const p = pal(g)
    const hb = g.host ?? zone
    const s = Math.min(g.S * 0.03, hb.h * 0.07)
    const text = ws.join(' ')
    const w = Math.min(measure(g.c, text, p.head, s) + s, g.W * 0.36)
    const bb = besideHost(g, w, s * 2.2) ?? { x: zone.x, y: zone.y, w, h: s * 2.2 }
    return {
      boxes: [bb],
      draw: (k) => {
        const left = bb.x < cx(hb)
        const px = left ? hb.x + hb.w * 0.08 : hb.x + hb.w * 0.92
        const py = hb.y + hb.h * 0.6
        const ex = left ? bb.x + bb.w : bb.x
        line(g.c, px, py, lerp(px, ex, Ez.out3(k)), lerp(py, cy(bb), Ez.out3(k)), p.gold, g.k * 1.5)
        txt(g.c, text, left ? bb.x + bb.w : bb.x, cy(bb), p.head, s, p.ink, { align: left ? 'right' : 'left', alpha: clamp(k * 2 - 0.8), maxW: bb.w })
      }
    }
  },
  redcircle: (g, zone, ws) => inZone(g, zone, (k) => {
    const p = pal(g)
    const text = ws.join(' ')
    const s = fitSize(g.c, text, p.head, Math.min(zone.h * 0.32, g.S * 0.075), zone.w * 0.7)
    txt(g.c, text, cx(zone), cy(zone), p.head, s, p.ink)
    const w = measure(g.c, text, p.head, s)
    g.c.strokeStyle = p.red
    g.c.lineWidth = g.k * 5
    g.c.beginPath()
    g.c.ellipse(cx(zone), cy(zone), w * 0.62, s * 0.95, -0.04, -0.3, -0.3 + Math.PI * 2.1 * Ez.out3(k))
    g.c.stroke()
  }),
  ledger: (g, zone, ws) => inZone(g, zone, (k) => {
    const p = pal(g)
    const pairs = ws.map(kv)
    const rh = Math.min(zone.h / Math.max(1, pairs.length), g.S * 0.07)
    pairs.forEach(([n, v], i) => {
      const kk = clamp(k * 2 - i * 0.25)
      const y = zone.y + rh * (i + 0.5)
      const s = rh * 0.42
      txt(g.c, n, zone.x, y, p.head, s, p.ink, { align: 'left', alpha: kk })
      txt(g.c, v || '—', zone.x + zone.w, y, p.num, s * 1.25, p.gold, { align: 'right', alpha: kk })
      g.c.save()
      g.c.globalAlpha *= 0.4 * kk
      g.c.setLineDash([2 * g.k, 6 * g.k])
      line(g.c, zone.x + measure(g.c, n, p.head, s) + 10 * g.k, y, zone.x + zone.w - measure(g.c, v || '—', p.num, s * 1.25) - 10 * g.k, y, p.ink, g.k * 2, 'butt')
      g.c.restore()
    })
  })
}

// ── 动画（20） ───────────────────────────────────────────────────────

const A: Record<string, AnimFn> = {
  rise: (c, _b, p, S) => {
    c.globalAlpha *= Ez.out2(p * 1.4)
    c.translate(0, (1 - Ez.out3(p)) * S * 0.06)
    return 1
  },
  fade: (c, _b, p) => {
    c.globalAlpha *= Ez.out2(p)
    return 1
  },
  goldwipe: (c, b0, p, S) => {
    const w = (b0.w + S * 0.1) * Ez.out3(p)
    c.beginPath()
    c.rect(b0.x - S * 0.05, b0.y - S * 0.05, w, b0.h + S * 0.1)
    c.clip()
    return 1
  },
  tilt: (c, b0, p) => {
    const q = Ez.out3(p)
    c.globalAlpha *= clamp(p * 2.5)
    c.translate(cx(b0), cy(b0))
    c.transform(lerp(0.6, 1, q), lerp(-0.25, 0, q), 0, 1, 0, 0)
    c.translate(-cx(b0), -cy(b0))
    return 1
  },
  count: (c, _b, p) => {
    c.globalAlpha *= clamp(p * 3)
    return p
  },
  slidel: (c, b0, p, S) => {
    c.globalAlpha *= clamp(p * 2.5)
    c.translate(-(1 - Ez.out4(p)) * (b0.w * 0.35 + S * 0.05), 0)
    return 1
  },
  slider: (c, b0, p, S) => {
    c.globalAlpha *= clamp(p * 2.5)
    c.translate((1 - Ez.out4(p)) * (b0.w * 0.35 + S * 0.05), 0)
    return 1
  },
  blur: (c, _b, p, S) => {
    c.globalAlpha *= Ez.out2(p)
    const px = (1 - Ez.out3(p)) * S * 0.014
    if (px > 0.4) c.filter = `blur(${px.toFixed(1)}px)`
    return 1
  },
  punch: (c, b0, p) => {
    const s = p < 0.5 ? lerp(0.92, 1.05, Ez.out3(p * 2)) : lerp(1.05, 1, Ez.out3((p - 0.5) * 2))
    c.globalAlpha *= clamp(p * 3)
    around(c, b0, s, s)
    return 1
  },
  curtain: (c, b0, p, S) => {
    const h = (b0.h / 2 + S * 0.05) * Ez.out3(p)
    c.beginPath()
    c.rect(b0.x - S * 0.05, cy(b0) - h, b0.w + S * 0.1, h * 2)
    c.clip()
    return 1
  },
  shine: (c, _b, p) => {
    c.globalAlpha *= Ez.out2(p * 1.5)
    if (p < 1) c.filter = `brightness(${(1 + 0.6 * Math.sin(Math.PI * p)).toFixed(2)})`
    return 1
  },
  drop: (c, _b, p, S) => {
    c.globalAlpha *= clamp(p * 3)
    c.translate(0, -(1 - Ez.bounce(p)) * S * 0.1)
    return 1
  },
  flipx: (c, b0, p) => {
    around(c, b0, Math.max(0.02, Ez.out3(p)), 1)
    c.globalAlpha *= clamp(p * 2)
    return 1
  },
  iris: (c, b0, p) => {
    c.beginPath()
    c.arc(cx(b0), cy(b0), Math.hypot(b0.w, b0.h) * 0.56 * Ez.out3(p) + 1, 0, Math.PI * 2)
    c.clip()
    return 1
  },
  stagger: (c, _b, p) => {
    c.globalAlpha *= clamp(p * 4)
    return p
  },
  type: (c, _b, p) => {
    c.globalAlpha *= clamp(p * 6)
    return p
  },
  unroll: (c, b0, p, S) => {
    const w = (b0.w + S * 0.1) * Ez.io3(p)
    c.beginPath()
    c.rect(b0.x - S * 0.05, b0.y - S * 0.05, w, b0.h + S * 0.1)
    c.clip()
    c.translate((1 - Ez.out3(p)) * -S * 0.02, 0)
    return 1
  },
  grow: (c, b0, p) => {
    around(c, b0, 1, Math.max(0.02, Ez.out3(p)), 0, cx(b0), b0.y + b0.h)
    return 1
  },
  pushup: (c, b0, p) => {
    c.beginPath()
    c.rect(b0.x - 4, b0.y - 4, b0.w + 8, b0.h + 8)
    c.clip()
    c.translate(0, (1 - Ez.out4(p)) * b0.h)
    return 1
  },
  glow: (c, _b, p, S) => {
    c.globalAlpha *= Ez.out2(p)
    c.shadowColor = 'rgba(214,168,78,0.9)'
    c.shadowBlur = (1 - Ez.out3(p)) * S * 0.05
    return 1
  }
}

// ── 素材窗、章节页 ───────────────────────────────────────────────────

function material(g: G, box: Box, pict: Pict | null, caption: string): void {
  const p = pal(g)
  const { c, k } = g
  const capH = caption ? Math.min(box.h * 0.12, g.S * 0.045) : 0
  const pb = { x: box.x, y: box.y, w: box.w, h: box.h - capH }
  c.save()
  c.shadowColor = 'rgba(0,0,0,0.5)'
  c.shadowBlur = 30 * k
  c.fillStyle = '#000'
  c.fillRect(pb.x, pb.y, pb.w, pb.h)
  c.restore()
  c.save()
  c.beginPath()
  c.rect(pb.x, pb.y, pb.w, pb.h)
  c.clip()
  if (pict) {
    const s = Math.max(pb.w / pict.iw, pb.h / pict.ih) * (1 + 0.06 * clamp(g.lt / Math.max(1, g.span)))
    c.drawImage(pict.img, cx(pb) - (pict.iw * s) / 2, cy(pb) - (pict.ih * s) / 2, pict.iw * s, pict.ih * s)
  } else {
    c.fillStyle = '#20262f'
    c.fillRect(pb.x, pb.y, pb.w, pb.h)
  }
  c.restore()
  c.strokeStyle = p.gold
  c.lineWidth = 2 * k
  c.strokeRect(pb.x, pb.y, pb.w, pb.h)
  txt(c, '素材源于网络', pb.x + 10 * k, pb.y + 16 * k, p.head, g.S * 0.014, alpha('#ffffff', 0.7), { align: 'left' })
  if (caption) {
    c.fillStyle = p.gold
    c.fillRect(pb.x, pb.y + pb.h + capH * 0.25, 4 * k, capH * 0.55)
    txt(c, caption, pb.x + 14 * k, pb.y + pb.h + capH * 0.55, p.head, capH * 0.5, p.ink, { align: 'left', maxW: pb.w })
  }
}
function chapter(g: G, d: string[]): void {
  const p = pal(g)
  const [no = '', title = '', sub = ''] = d
  bg(g)
  const w = Math.min(g.W * 0.68, g.S * 1.15)
  const h = g.S * 0.44
  const box = { x: g.W / 2 - w / 2, y: (tallOf(g) ? g.H * 0.36 : g.H * 0.44) - h / 2, w, h }
  const b0 = wineCard(g, box)
  const a = (dl: number): number => Ez.out3(clamp((g.lt - dl) / 0.5))
  txt(g.c, no, cx(b0), b0.y + b0.h * 0.18, p.num, g.S * 0.1 * Ez.back(a(0)), p.gold)
  txt(g.c, title, cx(b0), b0.y + b0.h * 0.56, p.head, g.S * 0.08, p.ink, { alpha: a(0.15), maxW: b0.w })
  enLine(g, sub || 'CHAPTER', cx(b0), b0.y + b0.h * 0.86, g.S * 0.026, 'center', b0.w)
}
const tallOf = (e: Env): boolean => e.H >= e.W * 1.5

export const INFO: StyleMod = {
  number: 10,
  params: P,
  palette: (v) => palette(v) as unknown as Record<string, string | number | boolean>,
  sub: { font: 'heavy', color: '#ffffff', stroke: '#0b0d12' },
  specs: SPECS,
  bg,
  hostPath,
  hostBefore,
  hostAfter,
  furniture,
  persistent: false,
  anims: A,
  kws: KW,
  cards: { goldnum, datastack, boardbar, boardline, boardshare, shot, term, ledger, ticker, podium, split, formula, month, era, quote, delta, ring, headline, risk, coins, funnel, seal },
  material,
  chapter,
  fillKw: 'bracket',
  thumbPlan: '0 L f06\n0.1 C boardbar 七个收入来源/赞助:133/团队:125/广告:14/联盟:7'
}
// 只在别的文件用到时才导出：避免未用
void wrapLines
