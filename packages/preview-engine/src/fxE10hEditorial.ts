/**
 * 风格14「杂志社论」：米白纸 + 12 栏细网格，衬线大标题、细黑线分栏、红色栏目小标；
 * 页眉（刊名 · 期号 · 页码）一直在；首字下沉、大号引语抽出单独排；图注、页边注、脚注齐全；换版式时整页翻过去。
 */
import { alpha, around, clamp, countText, cx, cy, Ez, fitSize, hash, items, kv, lerp, line, measure, numOf, para, roundPath, txt, type Box, type Ctx, type LSpec, type Seg, type Zone } from './fxE10HalfKit'
import type { AnimFn, CardFn, Env, G, HostState, KwFn, KwPlan, Pict, StyleMod } from './fxE10hTypes'
import { boolParam, numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'
import { effectFontOptions } from './effectFonts'

const fonts = effectFontOptions()
const col = (key: string, label: string, def: string): MotionParamDef => ({ key, label, type: 'color', group: 'look', default: def })
const font = (key: string, label: string, def: string): MotionParamDef => ({ key, label, type: 'select', group: 'look', default: def, options: fonts.map(([value, label2]) => ({ value, label: label2 })) })
const P: MotionParamDef[] = [
  col('paper', '纸张底色', '#f2ede2'), col('ink', '墨色（正文和细线）', '#1b1814'), col('accent', '栏目红', '#c8102e'), col('gridc', '网格线颜色', '#cdbfa6'), col('tint', '边栏底色', '#e7dfcd'),
  font('headFont', '标题字体', 'serif'), font('bodyFont', '正文字体', 'serif'), font('numFont', '数字字体', 'fraunces'),
  { key: 'grid', label: '12 栏网格线浓度', type: 'range', group: 'look', default: 0.5, min: 0, max: 1.5, step: 0.05 },
  { key: 'grain', label: '纸张颗粒', type: 'range', group: 'look', default: 1, min: 0, max: 2, step: 0.05 },
  { key: 'header', label: '页眉（刊名 · 期号 · 页码）', type: 'toggle', group: 'look', default: true },
  { key: 'issue', label: '期号', type: 'text', group: 'text', default: 'No.14', when: [{ key: 'header', is: [true] }] },
  { key: 'section', label: '栏目名（页眉、标题小标、章节页）', type: 'text', group: 'text', default: '观点' },
  { key: 'folio', label: '起始页码', type: 'range', group: 'look', default: 24, min: 1, max: 400, step: 1, when: [{ key: 'header', is: [true] }] },
  { key: 'credit', label: '图片边上的摄影署名', type: 'toggle', group: 'look', default: true }
]
type Pal = {
  paper: string; ink: string; accent: string; gridc: string; tint: string; head: string; body: string; num: string
  grid: number; grain: number; header: boolean; issue: string; section: string; folio: number; credit: boolean
}
function palette(v: MotionValues): Pal {
  const s = (k: string, d: string): string => strParam(v, k, d) || d
  return {
    paper: s('paper', '#f2ede2'), ink: s('ink', '#1b1814'), accent: s('accent', '#c8102e'), gridc: s('gridc', '#cdbfa6'), tint: s('tint', '#e7dfcd'),
    head: s('headFont', 'serif'), body: s('bodyFont', 'serif'), num: s('numFont', 'fraunces'),
    grid: numParam(v, 'grid', 0.5), grain: numParam(v, 'grain', 1), header: boolParam(v, 'header', true), issue: strParam(v, 'issue', 'No.14'),
    section: strParam(v, 'section', '观点'), folio: Math.round(numParam(v, 'folio', 24)), credit: boolParam(v, 'credit', true)
  }
}
const pal = (e: Env): Pal => e.p as unknown as Pal
const muted = (p: Pal): string => alpha(p.ink, 0.6)
const grow = (g: G, d: number, dur: number): number => Ez.out3(clamp((g.lt - d) / dur))
const hair = (e: Env): number => Math.max(1, 1.3 * e.k)

// ── 版式：12 栏网格（1 栏 ≈ 0.083） ──────────────────────────────────

const b = (m: number, c: number, ml: number, cl: number) => ({ b: [m, c, ml, cl] as [number, number, number, number] })
const o = (m: number, c: number, d: number) => ({ c: [m, c, d] as [number, number, number] })
const S_ = (id: string, host: LSpec['host'], shape: string, zones: LSpec['zones']): LSpec => ({ id, host, shape, zones })
const SPECS: LSpec[] = [
  S_('f01', b(0, 0.02, 0.49, 0.96), 'rect', [[0.52, 0.04, 0.48, 0.92]]),
  S_('f02', b(0.51, 0.02, 0.49, 0.96), 'rect', [[0, 0.04, 0.48, 0.92]]),
  S_('f03', b(0.34, 0.02, 0.32, 0.96), 'rect', [[0, 0.04, 0.31, 0.92], [0.69, 0.04, 0.31, 0.92]]),
  S_('f04', b(0, 0.02, 0.655, 0.96), 'rect', [[0.69, 0.04, 0.31, 0.92, 'side']]),
  S_('f05', b(0.345, 0.02, 0.655, 0.96), 'rect', [[0, 0.04, 0.31, 0.92, 'side']]),
  S_('f06', b(0, 0, 1, 0.56), 'rect', [[0, 0.62, 0.32, 0.38, 'rule'], [0.34, 0.62, 0.32, 0.38, 'rule'], [0.68, 0.62, 0.32, 0.38, 'rule']]),
  S_('f07', b(0, 0.4, 1, 0.6), 'rect', [[0, 0, 1, 0.35, 'rule']]),
  S_('f08', b(0.04, 0.02, 0.29, 0.96), 'rect', [[0.37, 0.08, 0.63, 0.84]]),
  S_('f09', b(0.67, 0.02, 0.29, 0.96), 'rect', [[0, 0.06, 0.63, 0.88]]),
  S_('f10', b(0, 0, 0.49, 0.6), 'rect', [[0.52, 0, 0.48, 0.96, 'side'], [0, 0.65, 0.49, 0.35, 'rule']]),
  S_('f11', b(0, 0.02, 0.735, 0.96), 'rect', [[0.765, 0.06, 0.235, 0.88, 'rule']]),
  S_('f12', b(0, 0.02, 0.24, 0.96), 'rect', [[0.27, 0.02, 0.73, 0.96]]),
  S_('f13', b(0.5, 0, 0.5, 1), 'rect', [[0.02, 0.1, 0.44, 0.8]]),
  S_('f14', b(0, 0, 0.5, 1), 'rect', [[0.54, 0.06, 0.44, 0.88]]),
  S_('f15', b(0, 0.02, 0.49, 0.96), 'rect', [[0.52, 0.02, 0.48, 0.34, 'rule'], [0.52, 0.4, 0.48, 0.58]]),
  S_('f16', b(0.51, 0.02, 0.49, 0.96), 'rect', [[0, 0.02, 0.48, 0.3, 'rule'], [0, 0.36, 0.48, 0.62]]),
  S_('f17', b(0.255, 0.02, 0.49, 0.96), 'rect', [[0, 0.1, 0.225, 0.8, 'rule'], [0.775, 0.1, 0.225, 0.8, 'rule']]),
  S_('f18', b(0, 0.36, 0.49, 0.64), 'rect', [[0, 0, 1, 0.3, 'rule'], [0.52, 0.36, 0.48, 0.64]]),
  S_('f19', b(0.345, 0, 0.655, 0.64), 'rect', [[0, 0.02, 0.31, 0.96, 'side'], [0.345, 0.7, 0.655, 0.3, 'rule']]),
  S_('f20', b(0, 0.02, 0.655, 0.96), 'rect', [[0.69, 0.02, 0.31, 0.3, 'rule'], [0.69, 0.35, 0.31, 0.3, 'rule'], [0.69, 0.68, 0.31, 0.3, 'rule']]),
  S_('f21', b(0, 0.02, 0.49, 0.96), 'rect', [[0.52, 0.04, 0.48, 0.92]]),
  S_('f22', b(0, 0.2, 1, 0.58), 'rect', [[0, 0, 1, 0.16, 'rule'], [0, 0.82, 1, 0.18]]),
  S_('w01', b(0.835, 0, 0.165, 0.34), 'rect', [[0, 0.02, 0.8, 0.96]]),
  S_('w02', b(0, 0, 0.165, 0.34), 'rect', [[0.2, 0.02, 0.8, 0.96]]),
  S_('w03', b(0.835, 0.62, 0.165, 0.38), 'rect', [[0, 0.04, 0.8, 0.92]]),
  S_('w04', b(0, 0.62, 0.165, 0.38), 'rect', [[0.2, 0.04, 0.8, 0.92]]),
  S_('w05', b(0.835, 0.04, 0.165, 0.6), 'rect', [[0, 0.02, 0.8, 0.96]]),
  S_('w06', b(0, 0.04, 0.165, 0.6), 'rect', [[0.2, 0.04, 0.8, 0.92]]),
  S_('w07', b(0.4, 0, 0.2, 0.34), 'rect', [[0, 0.4, 0.32, 0.6, 'rule'], [0.34, 0.4, 0.32, 0.6, 'rule'], [0.68, 0.4, 0.32, 0.6, 'rule']]),
  S_('w08', o(0.9, 0.76, 0.26), 'circle', [[0, 0.02, 0.72, 0.96]]),
  S_('w09', b(0, 0.06, 0.165, 0.6), 'rect', [[0.2, 0.04, 0.255, 0.92, 'rule'], [0.473, 0.04, 0.255, 0.92, 'rule'], [0.745, 0.04, 0.255, 0.92, 'rule']]),
  S_('w10', b(0.8, 0, 0.2, 0.36), 'rect', [[0, 0, 0.76, 0.36, 'rule'], [0, 0.42, 1, 0.58]]),
  S_('w11', b(0, 0.62, 0.2, 0.38), 'rect', [[0.24, 0.02, 0.76, 0.96, 'side']]),
  S_('w12', b(0.4, 0.64, 0.2, 0.36), 'rect', [[0.04, 0, 0.92, 0.58, 'rule']]),
  S_('w13', b(0.62, 0.16, 0.38, 0.56), 'rect', [[0, 0.04, 0.58, 0.92, 'side']]),
  S_('w14', b(0, 0, 0.2, 0.36), 'rect', [[0.24, 0, 0.76, 0.56, 'side'], [0, 0.62, 1, 0.38, 'rule']]),
  S_('w15', o(0.9, 0.8, 0.24), 'circle', [[0.02, 0.02, 0.7, 0.96]]),
  S_('w16', b(0, 0.22, 0.165, 0.46), 'rect', [[0.2, 0.02, 0.39, 0.47, 'rule'], [0.61, 0.02, 0.39, 0.47, 'rule'], [0.2, 0.51, 0.39, 0.47, 'rule'], [0.61, 0.51, 0.39, 0.47, 'rule']]),
  S_('w17', b(0.8, 0, 0.2, 0.34), 'rect', [[0, 0, 0.76, 0.62], [0, 0.68, 1, 0.32, 'rule']]),
  S_('w18', o(0.1, 0.78, 0.28), 'circle', [[0.32, 0.04, 0.68, 0.92]]),
  S_('w19', b(0.86, 0, 0.14, 0.5), 'rect', [[0, 0.02, 0.82, 0.74], [0, 0.8, 1, 0.2, 'rule']]),
  S_('w20', b(0.8, 0.3, 0.2, 0.4), 'rect', [[0, 0.04, 0.76, 0.92]]),
  S_('w21', o(0.95, 0.86, 0.15), 'circle', [[0.02, 0.02, 0.78, 0.96]]),
  S_('w22', o(0.12, 0.5, 0.3), 'circle', [[0.34, 0.02, 0.66, 0.47], [0.34, 0.51, 0.66, 0.47, 'rule']]),
  S_('mg', null, 'rect', [[0.04, 0.04, 0.92, 0.92]]),
  S_('mg2', null, 'rect', [[0.02, 0.04, 0.46, 0.92], [0.52, 0.04, 0.46, 0.92]]),
  S_('mg3', null, 'rect', [[0, 0.02, 0.64, 0.96], [0.67, 0.02, 0.33, 0.96, 'side']])
]
const pageOf = (e: Env): number => pal(e).folio + Math.max(0, SPECS.findIndex((s) => s.id === e.layout.id))

// ── 纸、网格、页眉 ───────────────────────────────────────────────────

const grainCache = new Map<string, HTMLCanvasElement>()
function grainTile(ink: string): HTMLCanvasElement {
  let cv = grainCache.get(ink)
  if (cv) return cv
  cv = document.createElement('canvas')
  cv.width = 256
  cv.height = 256
  const g = cv.getContext('2d') as Ctx
  for (let i = 0; i < 2600; i += 1) {
    const a = hash(i * 3.1 + 1)
    g.fillStyle = alpha(ink, 0.05 + 0.07 * hash(i * 1.7 + 9))
    g.fillRect(a * 256, hash(i * 5.3 + 4) * 256, 1 + hash(i) * 1.2, 1 + hash(i + 2) * 1.2)
  }
  if (grainCache.size > 8) grainCache.clear()
  grainCache.set(ink, cv)
  return cv
}
function contentX(e: Env): [number, number] {
  return e.H >= e.W * 1.5 ? [e.W * 0.05, e.W * 0.95] : [e.W * 0.04, e.W * 0.96]
}
function bg(e: Env): void {
  const p = pal(e)
  const { c, W, H, S } = e
  c.fillStyle = p.paper
  c.fillRect(0, 0, W, H)
  if (p.grain > 0) {
    const pat = c.createPattern(grainTile(p.ink), 'repeat')
    if (pat) {
      c.save()
      c.globalAlpha *= Math.min(1, p.grain)
      c.fillStyle = pat
      c.fillRect(0, 0, W, H)
      if (p.grain > 1) {
        c.globalAlpha = p.grain - 1
        c.fillRect(0, 0, W, H)
      }
      c.restore()
    }
  }
  const [x0, x1] = contentX(e)
  if (p.grid > 0) {
    c.save()
    c.globalAlpha *= Math.min(1, p.grid * 0.5)
    for (let i = 0; i <= 12; i += 1) {
      const x = Math.round(lerp(x0, x1, i / 12)) + 0.5
      line(c, x, H * 0.07, x, e.band.y - S * 0.01, p.gridc, hair(e) * (p.grid > 1 ? p.grid : 1), 'butt')
    }
    c.restore()
  }
  if (!p.header) return
  const y = H * 0.035
  const s = S * 0.018
  const brand = strParam(e.v, 'brand', '')
  const left = brand || p.section
  txt(c, left, x0, y, p.head, s, p.ink, { align: 'left', spacing: 0.12 })
  if (brand && p.section) {
    const w = measure(c, left, p.head, s) * 1.15
    c.fillStyle = p.accent
    c.fillRect(x0 + w + s * 0.6, y - s * 0.3, s * 0.6, s * 0.6)
    txt(c, p.section, x0 + w + s * 1.6, y, p.head, s, p.accent, { align: 'left' })
  }
  txt(c, `${p.issue}${p.issue ? '  ·  ' : ''}${pageOf(e)}`, x1, y, p.num, s * 1.05, p.ink, { align: 'right' })
  line(c, x0, H * 0.055, x1, H * 0.055, p.ink, hair(e), 'butt')
  line(c, x0, H * 0.055 + 3 * e.k, x1, H * 0.055 + 3 * e.k, p.ink, hair(e) * 0.5, 'butt')
}

// ── 主画面：方正的照片 / 圆形肖像 ───────────────────────────────────

function hostPath(c: Ctx, hs: HostState): void {
  roundPath(c, hs.box, hs.shape === 'rect' ? [0, 0, 0, 0] : hs.radii)
}
function hostBefore(e: Env, hs: HostState): void {
  if (hs.full >= 0.99 || hs.shape !== 'circle') return
  const p = pal(e)
  e.c.save()
  e.c.globalAlpha *= hs.alpha
  e.c.beginPath()
  e.c.arc(cx(hs.box), cy(hs.box), hs.box.w / 2 + 7 * e.k, 0, Math.PI * 2)
  e.c.fillStyle = p.tint
  e.c.fill()
  e.c.restore()
}
function hostAfter(e: Env, hs: HostState): void {
  if (hs.full >= 0.99) return
  const p = pal(e)
  const { c, k } = e
  const b0 = hs.box
  c.save()
  c.globalAlpha *= hs.alpha
  if (hs.shape === 'circle') {
    c.beginPath()
    c.arc(cx(b0), cy(b0), b0.w / 2 + 7 * k, 0, Math.PI * 2)
    c.strokeStyle = p.accent
    c.lineWidth = 2 * k
    c.stroke()
  } else {
    roundPath(c, b0, [0, 0, 0, 0])
    c.strokeStyle = alpha(p.ink, 0.5)
    c.lineWidth = hair(e) * 0.8
    c.stroke()
    if (p.credit && b0.h > e.S * 0.2) {
      const s = e.S * 0.012
      const right = b0.x + b0.w + s * 1.4 < e.W - e.W * 0.02
      c.translate(right ? b0.x + b0.w + s * 0.9 : b0.x - s * 0.9, b0.y + b0.h)
      c.rotate(-Math.PI / 2)
      txt(c, `摄影 / ${strParam(e.v, 'brand', '') || '本刊'}`, 0, 0, p.body, s, muted(p), { align: 'left', spacing: 0.15 })
    }
  }
  c.restore()
}
/** 换版式：一页纸从右往左翻过去，书脊处有一道阴影 */
function morphFx(e: Env, _seg: Seg, k0: number): void {
  const p = pal(e)
  const { c, W, H } = e
  const k = Ez.io3(k0)
  if (k <= 0.01 || k >= 0.99) return
  const edge = W * (1 - k)
  const pw = W * 0.5 * Math.sin(Math.PI * k)
  c.save()
  const gr = c.createLinearGradient(edge, 0, edge + pw, 0)
  gr.addColorStop(0, p.paper)
  gr.addColorStop(0.7, p.paper)
  gr.addColorStop(1, alpha(p.ink, 0.25))
  c.shadowColor = alpha(p.ink, 0.35)
  c.shadowBlur = 40 * e.k
  c.shadowOffsetX = -12 * e.k
  c.fillStyle = gr
  c.fillRect(edge, 0, pw, H)
  c.restore()
  // 纸背上隐约的网格
  c.save()
  c.globalAlpha *= 0.25
  for (let i = 1; i < 6; i += 1) line(c, edge + (pw * i) / 6, H * 0.07, edge + (pw * i) / 6, H * 0.9, p.gridc, hair(e), 'butt')
  c.restore()
}
function furniture(g: G, zone: Zone): Box {
  const p = pal(g)
  if (zone.furn === 'side') {
    g.c.fillStyle = p.tint
    g.c.fillRect(zone.x, zone.y, zone.w, zone.h)
    g.c.fillStyle = p.accent
    g.c.fillRect(zone.x, zone.y, zone.w, 4 * g.k)
    const d = Math.min(22 * g.k, zone.w * 0.08)
    return { x: zone.x + d, y: zone.y + d + 4 * g.k, w: zone.w - 2 * d, h: zone.h - 2 * d - 4 * g.k }
  }
  if (zone.furn === 'rule') {
    line(g.c, zone.x, zone.y, zone.x + zone.w, zone.y, p.ink, hair(g) * 1.4, 'butt')
    return { x: zone.x, y: zone.y + 12 * g.k, w: zone.w, h: zone.h - 12 * g.k }
  }
  return { x: zone.x, y: zone.y, w: zone.w, h: zone.h }
}

// ── 排字工具 ─────────────────────────────────────────────────────────

const PUNCT = /[，。、；：！？,.;:!?）」』”》]/
/** 按行宽逐字折行（每行宽度可以不同：首字下沉旁边的几行更窄） */
function wrapVar(c: Ctx, text: string, fontKey: string, size: number, widthAt: (i: number) => number, maxLines: number): string[] {
  const out: string[] = []
  let cur = ''
  for (const ch of text.replace(/\s*\n\s*/g, '\n')) {
    if (out.length >= maxLines) break
    if (ch === '\n') {
      out.push(cur)
      cur = ''
      continue
    }
    if (cur && !PUNCT.test(ch) && measure(c, cur + ch, fontKey, size) > widthAt(out.length)) {
      out.push(cur)
      cur = ch
    } else cur += ch
  }
  if (cur && out.length < maxLines) out.push(cur)
  return out
}
function dropPara(g: G, text: string, box: Box, size: number, reveal: number, color?: string): void {
  const p = pal(g)
  if (!text) return
  const lh = size * 1.6
  const first = Array.from(text)[0] ?? ''
  const rest = text.slice(first.length)
  const dcS = lh * 2.5
  const dcW = measure(g.c, first, p.head, dcS) + size * 0.5
  const n = Math.max(1, Math.floor(box.h / lh))
  const lines = wrapVar(g.c, rest, p.body, size, (i) => (i < 3 ? box.w - dcW : box.w), n)
  txt(g.c, first, box.x, box.y + lh * 1.5, p.head, dcS, p.accent, { align: 'left', alpha: Ez.out3(clamp(reveal * 4)) })
  let shown = Math.round(lines.join('').length * clamp(reveal))
  lines.forEach((ln, i) => {
    if (shown <= 0) return
    txt(g.c, ln.slice(0, shown), box.x + (i < 3 ? dcW : 0), box.y + lh * (i + 0.5), p.body, size, color ?? p.ink, { align: 'left' })
    shown -= ln.length
  })
}
/** 红色小方块 + 字距拉开的栏目小标，返回宽 */
function kicker(g: G, s: string, x: number, y: number, size: number, k = 1): number {
  const p = pal(g)
  if (!s) return 0
  g.c.save()
  g.c.globalAlpha *= k
  g.c.fillStyle = p.accent
  g.c.fillRect(x, y - size * 0.35, size * 0.7, size * 0.7)
  const w = txt(g.c, s, x + size * 1.1, y, p.head, size, p.accent, { align: 'left', spacing: 0.25 })
  g.c.restore()
  return w + size * 1.1
}
const body = (g: G, text: string, bb: Box, size: number, lines: number, reveal = 1, align: CanvasTextAlign = 'left'): number =>
  para(g.c, text, bb, pal(g).body, size, pal(g).ink, lines, align, reveal, 1.6)
function picture(g: G, bb: Box, pict: Pict | null, k = 1): void {
  const c = g.c
  c.save()
  c.beginPath()
  c.rect(bb.x, bb.y, bb.w, bb.h * clamp(k) + 0.5)
  c.clip()
  if (pict) {
    const s = Math.max(bb.w / pict.iw, bb.h / pict.ih)
    c.drawImage(pict.img, cx(bb) - (pict.iw * s) / 2, cy(bb) - (pict.ih * s) / 2, pict.iw * s, pict.ih * s)
  } else {
    const gr = c.createLinearGradient(bb.x, bb.y, bb.x + bb.w, bb.y + bb.h)
    gr.addColorStop(0, '#c9bfae')
    gr.addColorStop(1, '#8f8576')
    c.fillStyle = gr
    c.fillRect(bb.x, bb.y, bb.w, bb.h)
  }
  c.restore()
  c.strokeStyle = alpha(pal(g).ink, 0.5)
  c.lineWidth = hair(g) * 0.8
  c.strokeRect(bb.x, bb.y, bb.w, bb.h * clamp(k))
}
function captionLine(g: G, n: number, s: string, x: number, y: number, w: number, k = 1): void {
  const p = pal(g)
  const size = Math.min(g.S * 0.02, w * 0.06)
  const lab = `图 ${n}`
  const lw = txt(g.c, lab, x, y, p.head, size, p.accent, { align: 'left', alpha: k })
  line(g.c, x + lw + size * 0.6, y - size * 0.5, x + lw + size * 0.6, y + size * 0.5, p.ink, hair(g), 'butt')
  txt(g.c, s, x + lw + size * 1.2, y, p.body, size, p.ink, { align: 'left', alpha: k, maxW: w - lw - size * 1.2 })
}

// ── 演示卡（21） ─────────────────────────────────────────────────────

const dropcap: CardFn = (g, box, d) => {
  const text = d.join('')
  const size = clamp(Math.sqrt((box.w * box.h) / Math.max(20, text.length * 3.4)), g.S * 0.016, g.S * 0.034)
  dropPara(g, text, box, size, grow(g, 0.1, 0.4 + text.length * 0.035))
}
const pullquote: CardFn = (g, box, d) => {
  const p = pal(g)
  const [q = '', who = ''] = d
  const k = grow(g, 0, 0.5)
  g.c.fillStyle = p.accent
  g.c.fillRect(box.x, box.y, box.w * 0.18 * k, 6 * g.k)
  const qs = Math.min(box.h * 0.32, g.S * 0.16)
  txt(g.c, '“', box.x - qs * 0.05, box.y + qs * 0.55, p.head, qs, p.accent, { align: 'left', alpha: k })
  const size = clamp(Math.sqrt((box.w * box.h * 0.5) / Math.max(4, q.length * 2.2)), g.S * 0.026, g.S * 0.07)
  const h = para(g.c, q, { x: box.x, y: box.y + qs * 0.75, w: box.w, h: box.h }, p.head, size, p.ink, 5, 'left', grow(g, 0.2, 0.5 + q.length * 0.03), 1.3)
  if (who) txt(g.c, `—— ${who}`, box.x + box.w, Math.min(box.y + box.h - g.S * 0.015, box.y + qs * 0.75 + h + g.S * 0.03), p.body, g.S * 0.022, muted(p), { align: 'right', alpha: grow(g, 0.6, 0.4), maxW: box.w })
}
const headline: CardFn = (g, box, d) => {
  const p = pal(g)
  const [title = '', deck = '', by = ''] = d
  kicker(g, p.section, box.x, box.y + g.S * 0.015, g.S * 0.018, grow(g, 0, 0.3))
  const ts = clamp(Math.sqrt((box.w * box.h * 0.32) / Math.max(2, title.length * 1.3)), g.S * 0.04, g.S * 0.11)
  const th = para(g.c, title, { x: box.x, y: box.y + g.S * 0.045, w: box.w, h: box.h }, p.head, ts, p.ink, 3, 'left', grow(g, 0.1, 0.6), 1.15)
  const y1 = box.y + g.S * 0.05 + th
  const dh = deck ? para(g.c, deck, { x: box.x, y: y1, w: box.w * 0.9, h: box.h }, p.body, Math.min(ts * 0.36, g.S * 0.028), muted(p), 3, 'left', grow(g, 0.5, 0.6), 1.5) : 0
  if (by) {
    const y2 = Math.min(box.y + box.h - g.S * 0.012, y1 + dh + g.S * 0.03)
    const k = grow(g, 0.8, 0.4)
    line(g.c, box.x, y2, box.x + g.S * 0.04 * k, y2, p.ink, hair(g), 'butt')
    txt(g.c, by, box.x + g.S * 0.05, y2, p.body, g.S * 0.018, p.ink, { align: 'left', alpha: k, spacing: 0.1 })
  }
}
const twocol: CardFn = (g, box, d) => {
  const p = pal(g)
  const [l = '', r = ''] = d
  const gap = g.S * 0.03
  const w = (box.w - gap) / 2
  const size = clamp(Math.sqrt((w * box.h) / Math.max(20, Math.max(l.length, r.length) * 3)), g.S * 0.015, g.S * 0.03)
  const k = grow(g, 0, 0.5 + (l.length + r.length) * 0.02)
  const n = Math.max(1, Math.floor(box.h / (size * 1.6)))
  const total = l.length + r.length || 1
  body(g, l, { x: box.x, y: box.y, w, h: box.h }, size, n, clamp((k * total) / Math.max(1, l.length)))
  body(g, r, { x: box.x + w + gap, y: box.y, w, h: box.h }, size, n, clamp((k * total - l.length) / Math.max(1, r.length)))
  line(g.c, cx(box), box.y, cx(box), box.y + box.h * grow(g, 0, 0.5), p.ink, hair(g), 'butt')
}
const sidebar: CardFn = (g, box, d) => {
  const p = pal(g)
  const [title = '', ...rest] = d
  const xs = rest.filter(Boolean)
  const inside = g.layout.zones.some((z) => z.furn === 'side' && box.x >= z.x - 1 && box.x + box.w <= z.x + z.w + 1 && box.y >= z.y - 1)
  let bb = box
  if (!inside) {
    g.c.fillStyle = p.tint
    g.c.fillRect(box.x, box.y, box.w, box.h * grow(g, 0, 0.35))
    g.c.fillStyle = p.accent
    g.c.fillRect(box.x, box.y, box.w, 4 * g.k)
    bb = { x: box.x + 20 * g.k, y: box.y + 22 * g.k, w: box.w - 40 * g.k, h: box.h - 40 * g.k }
  }
  const ts = Math.min(bb.w * 0.09, g.S * 0.038)
  txt(g.c, title, bb.x, bb.y + ts * 0.6, p.head, ts, p.ink, { align: 'left', maxW: bb.w, alpha: grow(g, 0.1, 0.3) })
  const rh = Math.min((bb.h - ts * 1.6) / Math.max(1, xs.length), g.S * 0.09)
  const s = Math.min(rh * 0.36, g.S * 0.028)
  xs.forEach((it, i) => {
    const k = grow(g, 0.25 + i * 0.18, 0.3)
    const y = bb.y + ts * 1.6 + rh * i
    g.c.save()
    g.c.globalAlpha *= k
    g.c.fillStyle = p.accent
    g.c.fillRect(bb.x, y + s * 0.4, s * 0.45, s * 0.45)
    para(g.c, it, { x: bb.x + s * 1.1, y, w: bb.w - s * 1.1, h: rh }, p.body, s, p.ink, 2, 'left', 1, 1.45)
    g.c.restore()
  })
}
const figure: CardFn = (g, box, d) => {
  const cap = d.join(' ')
  const ch = cap ? Math.min(g.S * 0.05, box.h * 0.14) : 0
  picture(g, { x: box.x, y: box.y, w: box.w, h: box.h - ch }, g.image(g.slot), grow(g, 0, 0.6))
  if (cap) captionLine(g, g.slot + 1, cap, box.x, box.y + box.h - ch * 0.45, box.w, grow(g, 0.4, 0.3))
}
const table: CardFn = (g, box, d) => {
  const p = pal(g)
  const rows = items(d, 0).map((r) => r.split(/，|,(?!\d{3})/).map((s) => s.trim()))
  if (!rows.length) return
  const cols = Math.max(...rows.map((r) => r.length))
  const rh = Math.min(box.h / rows.length, g.S * 0.1)
  const top = box.y + (box.h - rh * rows.length) / 2
  const firstW = box.w * (cols > 1 ? 0.4 : 1)
  const cw = cols > 1 ? (box.w - firstW) / (cols - 1) : 0
  line(g.c, box.x, top, box.x + box.w * grow(g, 0, 0.4), top, p.ink, 3 * g.k, 'butt')
  rows.forEach((r, i) => {
    const k = grow(g, 0.15 + i * 0.12, 0.3)
    const y = top + rh * (i + 0.5)
    const s = Math.min(rh * 0.36, g.S * 0.028)
    r.forEach((cell, j) => {
      const x = j === 0 ? box.x : box.x + firstW + cw * j
      const head = i === 0
      txt(g.c, cell, x, y, head ? p.head : j === 0 ? p.body : p.num, head ? s * 0.8 : s, head ? p.accent : p.ink, { align: j === 0 ? 'left' : 'right', alpha: k, maxW: j === 0 ? firstW * 0.95 : cw * 0.95, spacing: head ? 0.12 : 0 })
    })
    if (i > 0 && i < rows.length) line(g.c, box.x, top + rh * i, box.x + box.w * k, top + rh * i, alpha(p.ink, i === 1 ? 0.9 : 0.25), hair(g), 'butt')
  })
  line(g.c, box.x, top + rh * rows.length, box.x + box.w * grow(g, 0.2, 0.4), top + rh * rows.length, p.ink, 3 * g.k, 'butt')
}
const chronology: CardFn = (g, box, d) => {
  const p = pal(g)
  const xs = items(d, 0).map(kv)
  const n = Math.max(1, xs.length)
  const rh = Math.min(box.h / n, g.S * 0.12)
  const top = box.y + (box.h - rh * n) / 2
  const lx = box.x + box.w * 0.28
  line(g.c, lx, top, lx, top + rh * n * grow(g, 0, 0.5 + n * 0.15), p.ink, hair(g), 'butt')
  xs.forEach(([tm, ev], i) => {
    const k = grow(g, 0.15 + i * 0.2, 0.3)
    const y = top + rh * (i + 0.5)
    const s = Math.min(rh * 0.36, g.S * 0.032)
    txt(g.c, tm, lx - s * 0.7, y, p.num, s * 1.25, p.accent, { align: 'right', alpha: k, maxW: lx - box.x - s })
    g.c.fillStyle = p.ink
    g.c.fillRect(lx - 4 * g.k * k, y - 4 * g.k * k, 8 * g.k * k, 8 * g.k * k)
    para(g.c, ev, { x: lx + s * 0.8, y: y - s * 0.75, w: box.x + box.w - lx - s * 0.8, h: rh }, p.body, s * 0.85, p.ink, 2, 'left', k, 1.45)
  })
}
const stat: CardFn = (g, box, d) => {
  const p = pal(g)
  const [val = '', lab = '', note = ''] = d
  const s = fitSize(g.c, val, p.num, Math.min(box.h * 0.45, g.S * 0.22), box.w * 0.82)
  const y = box.y + box.h * 0.4
  const w = txt(g.c, countText(val, grow(g, 0, 0.9)), box.x, y, p.num, s, p.ink, { align: 'left' })
  if (note) txt(g.c, '¹', box.x + w + s * 0.05, y - s * 0.32, p.num, s * 0.32, p.accent, { align: 'left', alpha: grow(g, 0.6, 0.3) })
  para(g.c, lab, { x: box.x, y: y + s * 0.55, w: box.w, h: box.h * 0.3 }, p.head, Math.min(g.S * 0.034, box.h * 0.08), p.ink, 2, 'left', grow(g, 0.3, 0.5), 1.35)
  if (note) {
    const fy = box.y + box.h - g.S * 0.02
    line(g.c, box.x, fy - g.S * 0.025, box.x + box.w * 0.25 * grow(g, 0.6, 0.3), fy - g.S * 0.025, p.ink, hair(g), 'butt')
    txt(g.c, `¹ ${note}`, box.x, fy, p.body, g.S * 0.017, muted(p), { align: 'left', maxW: box.w, alpha: grow(g, 0.7, 0.3) })
  }
}
const chart: CardFn = (g, box, d) => {
  const p = pal(g)
  const [title = '', ...rest] = d
  const last = rest[rest.length - 1] ?? ''
  const src = last && (/^(来源|source)/i.test(last) || !kv(last)[1]) ? last.replace(/^(来源|source)[:：]?\s*/i, '') : ''
  const xs = (src ? rest.slice(0, -1) : rest).filter(Boolean).map(kv)
  const ts = Math.min(g.S * 0.032, box.h * 0.08)
  txt(g.c, title, box.x, box.y + ts * 0.6, p.head, ts, p.ink, { align: 'left', maxW: box.w, alpha: grow(g, 0, 0.3) })
  const base = box.y + box.h - g.S * (src ? 0.075 : 0.045)
  const top = box.y + ts * 2.2
  const max = Math.max(...xs.map(([, v]) => numOf(v)), 1)
  const n = Math.max(1, xs.length)
  const cw = box.w / n
  const hi = xs.reduce((m, [, v], i) => (numOf(v) > numOf(xs[m]?.[1] ?? '0') ? i : m), 0)
  xs.forEach(([nm, v], i) => {
    const k = grow(g, 0.2 + i * 0.1, 0.7)
    const h = (base - top - g.S * 0.04) * (numOf(v) / max) * k
    const x = box.x + cw * i + cw * 0.22
    g.c.fillStyle = i === hi ? p.accent : p.ink
    g.c.fillRect(x, base - h, cw * 0.56, h)
    txt(g.c, countText(v, k), x + cw * 0.28, base - h - g.S * 0.018, p.num, Math.min(g.S * 0.026, cw * 0.3), p.ink, { maxW: cw })
    txt(g.c, nm, x + cw * 0.28, base + g.S * 0.02, p.body, Math.min(g.S * 0.02, cw * 0.2), p.ink, { maxW: cw * 0.95 })
  })
  line(g.c, box.x, base, box.x + box.w, base, p.ink, hair(g) * 1.4, 'butt')
  if (src) txt(g.c, `来源：${src}`, box.x, box.y + box.h - g.S * 0.015, p.body, g.S * 0.016, muted(p), { align: 'left', italic: true, maxW: box.w, alpha: grow(g, 0.8, 0.3) })
}
const qa: CardFn = (g, box, d) => {
  const p = pal(g)
  const pairs: [string, string][] = []
  for (let i = 0; i < d.length; i += 2) pairs.push([d[i] ?? '', d[i + 1] ?? ''])
  const ph = box.h / Math.max(1, pairs.length)
  const s = Math.min(g.S * 0.028, ph * 0.16)
  pairs.forEach(([q, a], i) => {
    const y = box.y + ph * i
    const kq = grow(g, i * 0.6, 0.3)
    const ka = grow(g, i * 0.6 + 0.3, 0.3 + a.length * 0.02)
    txt(g.c, '问', box.x, y + s * 0.8, p.head, s * 1.1, p.accent, { align: 'left', alpha: kq })
    para(g.c, q, { x: box.x + s * 1.8, y: y + s * 0.1, w: box.w - s * 1.8, h: ph }, p.head, s, p.ink, 2, 'left', kq, 1.4)
    txt(g.c, '答', box.x, y + s * 3.6, p.head, s * 1.1, alpha(p.ink, 0.45 * ka), { align: 'left' })
    para(g.c, a, { x: box.x + s * 1.8, y: y + s * 2.9, w: box.w - s * 1.8, h: ph - s * 3 }, p.body, s * 0.9, p.ink, Math.max(1, Math.floor((ph - s * 3) / (s * 1.4))), 'left', ka, 1.5)
    if (i) line(g.c, box.x, y - s * 0.3, box.x + box.w, y - s * 0.3, alpha(p.ink, 0.3), hair(g), 'butt')
  })
}
const glossary: CardFn = (g, box, d) => {
  const p = pal(g)
  const xs = items(d, 0).map(kv)
  const rh = Math.min(box.h / Math.max(1, xs.length), g.S * 0.13)
  const s = Math.min(rh * 0.28, g.S * 0.03)
  xs.forEach(([w, def], i) => {
    const k = grow(g, 0.1 + i * 0.2, 0.3)
    const y = box.y + rh * i
    const ww = txt(g.c, w, box.x, y + s * 0.8, p.head, s * 1.1, p.ink, { align: 'left', alpha: k, maxW: box.w * 0.4 })
    txt(g.c, '（名）', box.x + ww + s * 0.3, y + s * 0.85, p.body, s * 0.6, p.accent, { align: 'left', alpha: k, italic: true })
    para(g.c, def, { x: box.x, y: y + s * 1.6, w: box.w, h: rh - s * 1.6 }, p.body, s * 0.78, muted(p), 2, 'left', k, 1.45)
    line(g.c, box.x, y + rh - s * 0.2, box.x + box.w * k, y + rh - s * 0.2, alpha(p.ink, 0.25), hair(g), 'butt')
  })
}
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X']
const roman: CardFn = (g, box, d) => {
  const p = pal(g)
  const xs = items(d, 0)
  const rh = Math.min(box.h / Math.max(1, xs.length), g.S * 0.11)
  const top = box.y + (box.h - rh * xs.length) / 2
  const s = Math.min(rh * 0.36, g.S * 0.032)
  const nw = s * 2.4
  xs.forEach((it, i) => {
    const k = grow(g, 0.1 + i * 0.22, 0.35)
    const y = top + rh * (i + 0.5)
    txt(g.c, ROMAN[i] ?? String(i + 1), box.x + nw - s * 0.4, y, p.head, s * 1.25, p.accent, { align: 'right', alpha: k })
    g.c.save()
    g.c.beginPath()
    g.c.rect(box.x + nw, y - rh / 2, (box.w - nw) * k, rh)
    g.c.clip()
    txt(g.c, it, box.x + nw + s * 0.3, y, p.head, s, p.ink, { align: 'left', maxW: box.w - nw - s * 0.3 })
    g.c.restore()
    if (i < xs.length - 1) line(g.c, box.x + nw, top + rh * (i + 1), box.x + box.w, top + rh * (i + 1), alpha(p.ink, 0.2), hair(g), 'butt')
  })
}
const contents: CardFn = (g, box, d) => {
  const p = pal(g)
  const xs = items(d, 0).map(kv)
  const ts = Math.min(g.S * 0.05, box.h * 0.12)
  txt(g.c, '目录', box.x, box.y + ts * 0.6, p.head, ts, p.ink, { align: 'left', alpha: grow(g, 0, 0.3) })
  txt(g.c, 'CONTENTS', box.x + box.w, box.y + ts * 0.7, p.num, ts * 0.35, p.accent, { align: 'right', spacing: 0.3, alpha: grow(g, 0, 0.3) })
  line(g.c, box.x, box.y + ts * 1.4, box.x + box.w, box.y + ts * 1.4, p.ink, 3 * g.k, 'butt')
  const rh = Math.min((box.h - ts * 1.8) / Math.max(1, xs.length), g.S * 0.085)
  const s = Math.min(rh * 0.38, g.S * 0.03)
  xs.forEach(([nm, pg], i) => {
    const k = grow(g, 0.2 + i * 0.15, 0.3)
    const y = box.y + ts * 1.8 + rh * (i + 0.5)
    const w = txt(g.c, nm, box.x, y, p.head, s, i === 0 ? p.accent : p.ink, { align: 'left', alpha: k, maxW: box.w * 0.7 })
    const pw = txt(g.c, pg || String(pal(g).folio + i * 6), box.x + box.w, y, p.num, s, p.ink, { align: 'right', alpha: k })
    g.c.save()
    g.c.globalAlpha *= k
    g.c.fillStyle = alpha(p.ink, 0.5)
    for (let x = box.x + w + s * 0.6; x < box.x + box.w - pw - s * 0.6; x += s * 0.5) g.c.fillRect(x, y + s * 0.3, 2 * g.k, 2 * g.k)
    g.c.restore()
  })
}
const masthead: CardFn = (g, box, d) => {
  const p = pal(g)
  const [name = '', no = '', date = ''] = d
  const s = fitSize(g.c, name, p.head, Math.min(box.h * 0.5, g.S * 0.2), box.w)
  const y = box.y + box.h * 0.42
  g.c.save()
  g.c.beginPath()
  g.c.rect(box.x, y - s, box.w * grow(g, 0, 0.6), s * 2)
  g.c.clip()
  txt(g.c, name, cx(box), y, p.head, s, p.ink, { spacing: 0.04 })
  g.c.restore()
  const ry = y + s * 0.62
  const k = grow(g, 0.3, 0.4)
  line(g.c, box.x, ry, box.x + box.w * k, ry, p.ink, 4 * g.k, 'butt')
  line(g.c, box.x, ry + 7 * g.k, box.x + box.w * k, ry + 7 * g.k, p.ink, hair(g), 'butt')
  const ss = Math.min(g.S * 0.022, box.h * 0.07)
  txt(g.c, no, box.x, ry + ss * 1.6, p.num, ss, p.ink, { align: 'left', alpha: grow(g, 0.5, 0.3) })
  txt(g.c, p.section, cx(box), ry + ss * 1.6, p.head, ss, p.accent, { alpha: grow(g, 0.5, 0.3), spacing: 0.25 })
  txt(g.c, date, box.x + box.w, ry + ss * 1.6, p.num, ss, p.ink, { align: 'right', alpha: grow(g, 0.5, 0.3) })
}
const footnote: CardFn = (g, box, d) => {
  const p = pal(g)
  const [mark = '1', note = ''] = d
  const big = Math.min(box.h * 0.45, g.S * 0.16)
  txt(g.c, mark, box.x, box.y + big * 0.55, p.num, big, p.accent, { align: 'left', alpha: grow(g, 0, 0.3) })
  const y = box.y + big * 1.2
  line(g.c, box.x, y, box.x + box.w * 0.3 * grow(g, 0.2, 0.4), y, p.ink, hair(g), 'butt')
  para(g.c, note, { x: box.x, y: y + g.S * 0.015, w: box.w, h: box.y + box.h - y }, p.body, Math.min(g.S * 0.026, box.w * 0.07), p.ink, 6, 'left', grow(g, 0.3, 0.4 + note.length * 0.03), 1.6)
}
const spread: CardFn = (g, box, d) => {
  const p = pal(g)
  const [l, r] = [kv(d[0] ?? ''), kv(d[1] ?? '')]
  const gx = cx(box)
  const k = grow(g, 0, 0.6)
  const gr = g.c.createLinearGradient(gx - box.w * 0.06, 0, gx + box.w * 0.06, 0)
  gr.addColorStop(0, alpha(p.ink, 0))
  gr.addColorStop(0.5, alpha(p.ink, 0.16))
  gr.addColorStop(1, alpha(p.ink, 0))
  g.c.fillStyle = gr
  g.c.fillRect(gx - box.w * 0.06, box.y, box.w * 0.12, box.h * k)
  const w = box.w / 2 - box.w * 0.08
    ;[l, r].forEach(([t, s], i) => {
      const x = i ? gx + box.w * 0.06 : box.x
      const ki = grow(g, 0.2 + i * 0.35, 0.4)
      const ts = Math.min(g.S * 0.06, w * 0.2)
      txt(g.c, i ? 'B' : 'A', x, box.y + ts * 0.5, p.num, ts * 0.5, p.accent, { align: 'left', alpha: ki })
      para(g.c, t, { x, y: box.y + ts, w, h: box.h }, p.head, ts, p.ink, 2, 'left', ki, 1.2)
      para(g.c, s, { x, y: box.y + ts * 3.6, w, h: box.h - ts * 3.6 }, p.body, Math.min(g.S * 0.026, w * 0.08), muted(p), 6, 'left', ki, 1.6)
    })
}
const statstrip: CardFn = (g, box, d) => {
  const p = pal(g)
  const xs = items(d, 0).map(kv).slice(0, 4)
  const n = Math.max(1, xs.length)
  const tallBox = box.h > box.w * 1.1
  xs.forEach(([v, lab], i) => {
    const k = grow(g, 0.1 + i * 0.2, 0.7)
    const cell = tallBox ? { x: box.x, y: box.y + (box.h / n) * i, w: box.w, h: box.h / n } : { x: box.x + (box.w / n) * i, y: box.y, w: box.w / n, h: box.h }
    const s = fitSize(g.c, v, p.num, Math.min(cell.h * 0.42, g.S * 0.11), cell.w * 0.82)
    txt(g.c, countText(v, k), cell.x + cell.w * 0.08, cy(cell) - s * 0.2, p.num, s, i === 0 ? p.accent : p.ink, { align: 'left' })
    txt(g.c, lab, cell.x + cell.w * 0.08, cy(cell) + s * 0.55, p.body, Math.min(g.S * 0.022, cell.w * 0.09), muted(p), { align: 'left', maxW: cell.w * 0.86, alpha: k })
    if (i) {
      if (tallBox) line(g.c, cell.x, cell.y, cell.x + cell.w * k, cell.y, p.ink, hair(g), 'butt')
      else line(g.c, cell.x, cell.y + cell.h * 0.15, cell.x, cell.y + cell.h * (0.15 + 0.7 * k), p.ink, hair(g), 'butt')
    }
  })
}
const correction: CardFn = (g, box, d) => {
  const p = pal(g)
  const [title = '', note = ''] = d
  const k = grow(g, 0, 0.4)
  g.c.strokeStyle = p.ink
  g.c.lineWidth = 2 * g.k
  g.c.strokeRect(box.x, box.y, box.w, box.h * k)
  const inb = { x: box.x + 24 * g.k, y: box.y + 22 * g.k, w: box.w - 48 * g.k, h: box.h - 44 * g.k }
  kicker(g, '更正', inb.x, inb.y + g.S * 0.012, g.S * 0.02, grow(g, 0.2, 0.3))
  const ts = Math.min(g.S * 0.04, inb.w * 0.1)
  para(g.c, title, { x: inb.x, y: inb.y + g.S * 0.04, w: inb.w, h: inb.h }, p.head, ts, p.ink, 2, 'left', grow(g, 0.3, 0.4), 1.25)
  para(g.c, note, { x: inb.x, y: inb.y + g.S * 0.05 + ts * 2.6, w: inb.w, h: inb.h - ts * 2.6 }, p.body, Math.min(g.S * 0.024, inb.w * 0.07), muted(p), 5, 'left', grow(g, 0.6, 0.4 + note.length * 0.02), 1.6)
}
const portrait: CardFn = (g, box, d) => {
  const p = pal(g)
  const [name = '', role = '', quote = ''] = d
  const tallBox = box.h > box.w
  const R = Math.min(tallBox ? box.w * 0.32 : box.h * 0.36, g.S * 0.14)
  const pcx = tallBox ? cx(box) : box.x + R + 6 * g.k
  const pcy = box.y + R + 6 * g.k
  const k = grow(g, 0, 0.5)
  g.c.save()
  g.c.beginPath()
  g.c.arc(pcx, pcy, R * Ez.back(k), 0, Math.PI * 2)
  g.c.clip()
  const pict = g.image(g.slot)
  if (pict) {
    const s = Math.max((R * 2) / pict.iw, (R * 2) / pict.ih)
    g.c.drawImage(pict.img, pcx - (pict.iw * s) / 2, pcy - (pict.ih * s) / 2, pict.iw * s, pict.ih * s)
  } else {
    g.c.fillStyle = p.tint
    g.c.fillRect(pcx - R, pcy - R, R * 2, R * 2)
    txt(g.c, Array.from(name)[0] ?? '', pcx, pcy, p.head, R, alpha(p.ink, 0.35))
  }
  g.c.restore()
  g.c.beginPath()
  g.c.arc(pcx, pcy, R * Ez.back(k) + 5 * g.k, 0, Math.PI * 2)
  g.c.strokeStyle = p.accent
  g.c.lineWidth = 2 * g.k
  g.c.stroke()
  const tx = tallBox ? box.x : pcx + R + g.S * 0.03
  const ty = tallBox ? pcy + R + g.S * 0.05 : box.y + g.S * 0.04
  const tw = box.x + box.w - tx
  const kt = grow(g, 0.3, 0.4)
  const ns = Math.min(g.S * 0.05, tw * 0.16)
  txt(g.c, name, tx, ty, p.head, ns, p.ink, { align: 'left', alpha: kt, maxW: tw })
  txt(g.c, role, tx, ty + ns * 0.95, p.head, ns * 0.42, p.accent, { align: 'left', alpha: kt, spacing: 0.15, maxW: tw })
  if (quote) para(g.c, `“${quote}”`, { x: tx, y: ty + ns * 1.5, w: tw, h: box.y + box.h - ty - ns * 1.5 }, p.body, Math.min(g.S * 0.026, tw * 0.08), p.ink, 5, 'left', grow(g, 0.6, 0.4 + quote.length * 0.03), 1.6)
}
const equation: CardFn = (g, box, d) => {
  const p = pal(g)
  const xs = items(d, 0)
  const isOp = (s: string): boolean => /^[×x÷+\-−=＋＝/]$/.test(s)
  const base = Math.min(box.h * 0.3, g.S * 0.08)
  const ws = xs.map((s) => measure(g.c, s, isOp(s) ? p.num : p.head, base) + base * 0.5)
  const total = ws.reduce((a, w) => a + w, 0)
  const sc = Math.min(1, (box.w * 0.96) / Math.max(1, total))
  const s = base * sc
  let x = cx(box) - (total * sc) / 2
  const y = cy(box)
  xs.forEach((it, i) => {
    const k = grow(g, i * 0.2, 0.3)
    const w = (ws[i] as number) * sc
    const last = i === xs.length - 1
    g.c.save()
    g.c.globalAlpha *= k
    g.c.translate(0, (1 - k) * -s * 0.4)
    txt(g.c, it, x + w / 2, y, isOp(it) ? p.num : p.head, s, isOp(it) ? p.accent : p.ink)
    if (last && xs.length > 1) {
      line(g.c, x + s * 0.1, y + s * 0.65, x + w - s * 0.1, y + s * 0.65, p.accent, 3 * g.k, 'butt')
      line(g.c, x + s * 0.1, y + s * 0.65 + 6 * g.k, x + w - s * 0.1, y + s * 0.65 + 6 * g.k, p.accent, hair(g), 'butt')
    }
    g.c.restore()
    x += w
  })
}

// ── 关键词摆法（20） ─────────────────────────────────────────────────

const inZone = (zone: Zone, draw: (p: number) => void): KwPlan => ({ boxes: [zone], draw })
/** 围着主画面找一块空地（页眉线以下、字幕带以上、不出画） */
function nearHost(g: G, w: number, h: number, order: ('under' | 'over' | 'right' | 'left')[]): Box | null {
  const hb = g.host
  if (!hb) return null
  const m = g.S * 0.016
  const [x0, x1] = contentX(g)
  const at = {
    under: { x: hb.x, y: hb.y + hb.h + m, w, h },
    over: { x: hb.x, y: hb.y - h - m, w, h },
    right: { x: hb.x + hb.w + m * 1.6, y: hb.y + hb.h - h, w, h },
    left: { x: hb.x - w - m * 1.6, y: hb.y + hb.h - h, w, h }
  }
  for (const k of order) {
    const bb = at[k]
    if (bb.x >= x0 - 1 && bb.x + bb.w <= x1 + 1 && bb.y >= g.H * 0.065 && bb.y + bb.h <= g.band.y - m) return bb
  }
  return null
}
const KW: Record<string, KwFn> = {
  kicker: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    const [a, t] = ws.length > 1 ? [ws[0] ?? '', ws.slice(1).join(' ')] : [p.section, ws[0] ?? '']
    const s = fitSize(g.c, t, p.head, Math.min(zone.h * 0.32, g.S * 0.075), zone.w)
    const y = cy(zone)
    kicker(g, a, zone.x, y - s * 0.95, Math.max(g.S * 0.016, s * 0.28), k)
    txt(g.c, t, zone.x, y + s * 0.15, p.head, s, p.ink, { align: 'left', alpha: clamp(k * 2 - 0.4) })
  }),
  dropcap: (g, zone, ws) => inZone(zone, (k) => {
    const text = ws.join('')
    dropPara(g, text, zone, clamp(Math.sqrt((zone.w * zone.h) / Math.max(20, text.length * 3.4)), g.S * 0.016, g.S * 0.034), k)
  }),
  pull: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    const text = ws.join('')
    const s = clamp(Math.sqrt((zone.w * zone.h * 0.45) / Math.max(4, text.length * 1.8)), g.S * 0.03, g.S * 0.085)
    const rw = zone.w * 0.6 * Ez.out3(k)
    line(g.c, cx(zone) - rw / 2, zone.y + s * 0.2, cx(zone) + rw / 2, zone.y + s * 0.2, p.accent, 4 * g.k, 'butt')
    para(g.c, text, { x: zone.x, y: zone.y + s * 0.7, w: zone.w, h: zone.h }, p.head, s, p.ink, 4, 'center', k, 1.3)
  }),
  deck: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    const [t = '', dk = ''] = ws
    const s = fitSize(g.c, t, p.head, Math.min(zone.h * 0.3, g.S * 0.07), zone.w)
    txt(g.c, t, zone.x, cy(zone) - s * 0.45, p.head, s, p.ink, { align: 'left', alpha: k })
    para(g.c, dk, { x: zone.x, y: cy(zone) + s * 0.35, w: zone.w * 0.92, h: zone.h / 2 }, p.body, Math.min(s * 0.4, g.S * 0.028), muted(p), 2, 'left', clamp(k * 1.6 - 0.4), 1.5)
  }),
  byline: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    const [who = '', when = ''] = ws
    const s = Math.min(zone.h * 0.18, g.S * 0.026)
    const y = cy(zone)
    line(g.c, zone.x, y, zone.x + s * 2.4 * Ez.out3(k), y, p.ink, hair(g) * 1.4, 'butt')
    const w = txt(g.c, `文 ｜ ${who}`, zone.x + s * 3, y, p.head, s, p.ink, { align: 'left', alpha: k, spacing: 0.1 })
    if (when) txt(g.c, when, zone.x + s * 3.8 + w, y, p.num, s * 0.9, p.accent, { align: 'left', alpha: clamp(k * 2 - 0.6) })
  }),
  rule: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    const text = ws.join('  ·  ')
    const s = fitSize(g.c, text, p.head, Math.min(zone.h * 0.22, g.S * 0.05), zone.w * 0.9)
    const w = zone.w * Ez.out3(k)
    line(g.c, cx(zone) - w / 2, cy(zone) - s * 1.05, cx(zone) + w / 2, cy(zone) - s * 1.05, p.ink, hair(g) * 1.6, 'butt')
    line(g.c, cx(zone) - w / 2, cy(zone) + s * 1.05, cx(zone) + w / 2, cy(zone) + s * 1.05, p.ink, hair(g) * 1.6, 'butt')
    txt(g.c, text, cx(zone), cy(zone), p.head, s, p.ink, { alpha: clamp(k * 2 - 0.5), spacing: 0.2 })
  }),
  smallcaps: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    const text = ws.join(' · ').toUpperCase()
    const s = fitSize(g.c, text, p.head, Math.min(zone.h * 0.16, g.S * 0.034), zone.w * 0.7)
    const w = kicker(g, text, zone.x, cy(zone), s, k)
    line(g.c, zone.x + w + s, cy(zone), zone.x + w + s + (zone.w - w - s) * Ez.out3(k), cy(zone), alpha(p.ink, 0.5), hair(g), 'butt')
  }),
  folio: (g, zone, ws) => {
    const p = pal(g)
    const s = Math.min(g.S * 0.02, zone.h * 0.12)
    const text = `${ws.join(' ')}`
    const w = measure(g.c, text, p.head, s) + s * 5
    const bb = nearHost(g, w, s * 2, ['under', 'over']) ?? { x: zone.x, y: zone.y, w, h: s * 2 }
    return {
      boxes: [bb], draw: (k) => {
        txt(g.c, text, bb.x + bb.w - s * 3, cy(bb), p.head, s, p.ink, { align: 'right', alpha: k, spacing: 0.1 })
        g.c.fillStyle = p.accent
        g.c.fillRect(bb.x + bb.w - s * 2.4, cy(bb) - s * 0.5, s * 0.08 + 2 * g.k, s)
        txt(g.c, String(pageOf(g)), bb.x + bb.w, cy(bb), p.num, s * 1.1, p.accent, { align: 'right', alpha: k })
      }
    }
  },
  header: (g, zone, ws) => {
    const p = pal(g)
    const s = g.S * 0.018
    const text = ws.join(' · ')
    const w = measure(g.c, text, p.head, s) * 1.2 + s * 4
    const bb = g.host ? { x: g.W / 2 - w / 2, y: g.H * 0.035 - s, w, h: s * 2 } : { x: zone.x, y: zone.y, w, h: s * 2 }
    return {
      boxes: [bb], draw: (k) => {
        g.c.fillStyle = p.paper
        g.c.fillRect(bb.x, bb.y, bb.w, bb.h)
        txt(g.c, text, cx(bb), cy(bb), p.head, s, p.accent, { alpha: k, spacing: 0.2 })
        line(g.c, cx(bb) - (bb.w / 2) * Ez.out3(k), bb.y + bb.h + 2 * g.k, cx(bb) + (bb.w / 2) * Ez.out3(k), bb.y + bb.h + 2 * g.k, p.accent, 2 * g.k, 'butt')
      }
    }
  },
  margin: (g, zone, ws) => {
    const p = pal(g)
    const text = ws.join('')
    const s = g.S * 0.018
    const w = Math.min(g.S * 0.13, Math.max(s * 4, measure(g.c, text, p.body, s) / 3 + s))
    const lines = Math.max(1, Math.ceil(measure(g.c, text, p.body, s) / w) + 1)
    const h = Math.min(g.S * 0.4, s * 1.5 * lines + s * 1.6)
    const bb = nearHost(g, w, h, ['right', 'left']) ?? { x: zone.x, y: zone.y, w: Math.min(zone.w, w * 2), h: Math.min(zone.h, h) }
    return {
      boxes: [bb], draw: (k) => {
        g.c.fillStyle = p.accent
        g.c.fillRect(bb.x, bb.y, s * 1.6 * Ez.out3(k), 3 * g.k)
        txt(g.c, '注', bb.x, bb.y + s * 0.9, p.head, s * 0.8, p.accent, { align: 'left', alpha: k })
        para(g.c, text, { x: bb.x, y: bb.y + s * 1.5, w: bb.w, h: bb.h - s * 1.5 }, p.body, s, p.ink, 20, 'left', k, 1.5)
      }
    }
  },
  column: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    const chars = Array.from(ws.join(''))
    const per = Math.max(1, Math.ceil(chars.length / 2))
    const colsN = chars.length > 9 ? 2 : 1
    const n = colsN === 2 ? per : chars.length
    const s = Math.min((zone.h * 0.9) / Math.max(1, n), g.S * 0.07, zone.w / (colsN * 1.6))
    const top = cy(zone) - (s * 1.1 * n) / 2
    const shown = Math.round(chars.length * clamp(k))
    for (let ci = 0; ci < colsN; ci += 1) {
      const x = cx(zone) + (colsN === 2 ? (ci === 0 ? s * 0.8 : -s * 0.8) : 0)
      for (let j = 0; j < n; j += 1) {
        const idx = ci * n + j
        if (idx >= Math.min(shown, chars.length)) break
        txt(g.c, chars[idx] ?? '', x, top + s * 1.1 * (j + 0.5), p.head, s, p.ink)
      }
    }
    const lx = cx(zone) + (colsN === 2 ? s * 1.8 : s)
    line(g.c, lx, top, lx, top + s * 1.1 * n * Ez.out3(k), p.accent, 2 * g.k, 'butt')
  }),
  italic: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    const text = ws.join('')
    const s = clamp(Math.sqrt((zone.w * zone.h * 0.4) / Math.max(4, text.length * 1.6)), g.S * 0.026, g.S * 0.06)
    const { x, y } = { x: zone.x, y: cy(zone) - s }
    txt(g.c, '—', x, y + s * 0.5, p.head, s, p.accent, { align: 'left', alpha: k })
    g.c.save()
    g.c.beginPath()
    g.c.rect(zone.x, zone.y, zone.w * Ez.out3(k) + 2, zone.h)
    g.c.clip()
    const lines = wrapVar(g.c, text, p.body, s, () => zone.w - s * 1.4, 3)
    lines.forEach((ln, i) => txt(g.c, ln, x + s * 1.4, y + s * (0.5 + i * 1.35), p.body, s, p.ink, { align: 'left', italic: true }))
    g.c.restore()
  }),
  number: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    const [v = '', note = ''] = ws
    const s = fitSize(g.c, v, p.num, Math.min(zone.h * 0.5, g.S * 0.18), zone.w * 0.8)
    const w = txt(g.c, countText(v, k), zone.x, cy(zone) - s * 0.1, p.num, s, p.ink, { align: 'left' })
    if (note) {
      txt(g.c, '*', zone.x + w + s * 0.06, cy(zone) - s * 0.45, p.num, s * 0.4, p.accent, { align: 'left', alpha: k })
      txt(g.c, `* ${note}`, zone.x, cy(zone) + s * 0.6, p.body, Math.min(g.S * 0.02, s * 0.2), muted(p), { align: 'left', alpha: clamp(k * 2 - 1), maxW: zone.w })
    }
  }),
  split: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    let [a = '', b0 = ''] = ws
    if (!b0) {
      const ch = Array.from(a)
      const h = Math.ceil(ch.length / 2)
      b0 = ch.slice(h).join('')
      a = ch.slice(0, h).join('')
    }
    const s = Math.min(fitSize(g.c, a, p.head, Math.min(zone.h * 0.34, g.S * 0.11), zone.w * 0.82), fitSize(g.c, b0, p.head, Math.min(zone.h * 0.34, g.S * 0.11), zone.w * 0.82))
    const k1 = Ez.out3(clamp(k * 2))
    const k2 = Ez.out3(clamp(k * 2 - 0.7))
    txt(g.c, a, zone.x + (1 - k1) * -s, cy(zone) - s * 0.55, p.head, s, p.ink, { align: 'left', alpha: k1 })
    txt(g.c, b0, zone.x + zone.w + (1 - k2) * s, cy(zone) + s * 0.55, p.head, s, p.accent, { align: 'right', alpha: k2 })
  }),
  strike: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    const [old = '', neu = ''] = ws
    const s = Math.min(fitSize(g.c, `${old}  ${neu}`, p.head, Math.min(zone.h * 0.3, g.S * 0.07), zone.w), g.S * 0.07)
    const w = txt(g.c, old, zone.x, cy(zone), p.head, s, alpha(p.ink, 0.55), { align: 'left' })
    const ks = Ez.out3(clamp(k * 2.2))
    line(g.c, zone.x - s * 0.1, cy(zone) + s * 0.05, zone.x - s * 0.1 + (w + s * 0.2) * ks, cy(zone) - s * 0.05, p.accent, Math.max(3 * g.k, s * 0.08), 'butt')
    txt(g.c, neu, zone.x + w + s * 0.5, cy(zone), p.head, s, p.accent, { align: 'left', alpha: clamp(k * 2.2 - 1.1) })
  }),
  highlight: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    const sent = ws.length > 1 ? ws.slice(0, -1).join('') : ws[0] ?? ''
    const word = ws.length > 1 ? ws[ws.length - 1] ?? '' : Array.from(sent).slice(-2).join('')
    const full2 = sent.includes(word) ? sent : sent + word
    const s = fitSize(g.c, full2, p.head, Math.min(zone.h * 0.3, g.S * 0.06), zone.w)
    const x0 = cx(zone) - measure(g.c, full2, p.head, s) / 2
    txt(g.c, full2, x0, cy(zone), p.head, s, p.ink, { align: 'left', alpha: clamp(k * 3) })
    const i = full2.lastIndexOf(word)
    const wx = x0 + measure(g.c, full2.slice(0, i), p.head, s)
    const ww = measure(g.c, word, p.head, s)
    line(g.c, wx, cy(zone) + s * 0.62, wx + ww * Ez.out3(clamp(k * 1.6 - 0.4)), cy(zone) + s * 0.62, p.accent, Math.max(3 * g.k, s * 0.1), 'butt')
  }),
  index: (g, zone, ws) => inZone(zone, (k) => contents({ ...g, rv: k }, zone, ws.map((w, i) => (kv(w)[1] ? w : `${w}:${pal(g).folio + i * 4}`)))),
  caption: (g, zone, ws) => {
    const p = pal(g)
    const s = Math.min(g.S * 0.02, zone.h * 0.12)
    const text = ws.join(' ')
    const w = Math.min(g.host ? g.host.w : zone.w, measure(g.c, text, p.body, s) + s * 5)
    const bb = nearHost(g, w, s * 2, ['under', 'over']) ?? { x: zone.x, y: zone.y, w: Math.min(w, zone.w), h: s * 2 }
    return { boxes: [bb], draw: (k) => captionLine(g, 1, text, bb.x, cy(bb), bb.w, k) }
  },
  tag: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    const [a = '', t = ''] = ws
    const s = Math.min(zone.h * 0.22, g.S * 0.04)
    const tw = measure(g.c, a, p.head, s) + s * 1.2
    g.c.fillStyle = p.accent
    g.c.fillRect(zone.x, cy(zone) - s * 0.85, tw * Ez.out3(k), s * 1.7)
    txt(g.c, a, zone.x + s * 0.6, cy(zone), p.head, s, p.paper, { align: 'left', alpha: clamp(k * 2 - 0.5) })
    txt(g.c, t, zone.x + tw + s * 0.6, cy(zone), p.head, s, p.ink, { align: 'left', alpha: clamp(k * 2 - 0.8), maxW: zone.w - tw - s * 0.6 })
  }),
  quoteMark: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    const text = ws.join('')
    const s = fitSize(g.c, text, p.head, Math.min(zone.h * 0.4, g.S * 0.1), zone.w * 0.66)
    const w = measure(g.c, text, p.head, s)
    const q = s * 1.8
    txt(g.c, '“', cx(zone) - w / 2 - q * 0.35 - (1 - Ez.out3(k)) * s, cy(zone) + q * 0.1, p.head, q, p.accent, { alpha: k })
    txt(g.c, '”', cx(zone) + w / 2 + q * 0.35 + (1 - Ez.out3(k)) * s, cy(zone) + q * 0.1, p.head, q, p.accent, { alpha: k })
    txt(g.c, text, cx(zone), cy(zone), p.head, s, p.ink, { alpha: clamp(k * 2 - 0.5) })
  })
}

// ── 动画（20）：排版味，克制 ─────────────────────────────────────────

const INK = 'rgba(27,24,20,0.85)'
const A: Record<string, AnimFn> = {
  wipe: (c, b0, p) => {
    const q = Ez.io3(p)
    if (q < 1) line(c, b0.x + b0.w * q, b0.y - 6, b0.x + b0.w * q, b0.y + b0.h + 6, INK, 1.5, 'butt')
    c.beginPath()
    c.rect(b0.x - 10, b0.y - 10, (b0.w + 20) * q, b0.h + 20)
    c.clip()
    return 1
  },
  column: (c, b0, p) => {
    c.beginPath()
    for (let i = 0; i < 3; i += 1) {
      const q = Ez.out3(clamp(p * 1.6 - i * 0.3))
      c.rect(b0.x - 10 + ((b0.w + 20) * i) / 3, b0.y - 10, (b0.w + 20) / 3 + 1, (b0.h + 20) * q)
    }
    c.clip()
    return 1
  },
  pageturn: (c, b0, p) => {
    around(c, b0, Math.max(0.02, Ez.out3(p)), 1, 0, b0.x, cy(b0))
    c.globalAlpha *= clamp(p * 3)
    return 1
  },
  ink: (c, _b0, p, S) => {
    const px = (1 - Ez.out3(p)) * S * 0.008
    if (px > 0.3) c.filter = `blur(${px.toFixed(1)}px)`
    c.globalAlpha *= Ez.out2(p)
    return 1
  },
  cascade: (c, _b0, p, S) => {
    c.globalAlpha *= clamp(p * 3)
    c.translate(0, -(1 - Ez.out3(p)) * S * 0.01)
    return p
  },
  rule: (c, b0, p) => {
    const q = Ez.out3(clamp(p * 2.5))
    line(c, b0.x, b0.y - 4, b0.x + b0.w * q, b0.y - 4, INK, 2, 'butt')
    c.globalAlpha *= clamp(p * 2 - 0.4)
    return clamp(p * 1.6 - 0.4)
  },
  fold: (c, b0, p) => {
    around(c, b0, 1, Math.max(0.02, Ez.out3(p)), 0, cx(b0), b0.y)
    return 1
  },
  mask: (c, b0, p) => {
    c.beginPath()
    c.rect(b0.x - 20, b0.y - 20, b0.w + 40, b0.h + 40)
    c.clip()
    c.translate(0, (1 - Ez.out4(p)) * (b0.h + 40))
    return 1
  },
  crossfade: (c, _b0, p) => {
    c.globalAlpha *= Ez.io3(p)
    return 1
  },
  typeset: (c, _b0, p) => {
    c.globalAlpha *= clamp(p * 4)
    return Ez.out2(p)
  },
  slide: (c, b0, p, S) => {
    c.globalAlpha *= clamp(p * 2.5)
    c.translate(-(1 - Ez.out4(p)) * (b0.w * 0.15 + S * 0.03), 0)
    return 1
  },
  drop: (c, _b0, p, S) => {
    c.globalAlpha *= clamp(p * 3)
    c.translate(0, -(1 - Ez.back(p)) * S * 0.05)
    return 1
  },
  fade: (c, _b0, p) => {
    c.globalAlpha *= Ez.out2(p)
    return 1
  },
  blinds: (c, b0, p) => {
    c.beginPath()
    const n = 6
    const h = (b0.h + 20) / n
    for (let i = 0; i < n; i += 1) c.rect(b0.x - 10, b0.y - 10 + h * i, b0.w + 20, h * Ez.out3(clamp(p * 1.5 - i * 0.08)) + 0.5)
    c.clip()
    return 1
  },
  reveal: (c, b0, p) => {
    const q = Ez.out3(p)
    c.beginPath()
    c.rect(b0.x - 10, b0.y - 10, (b0.w + 20) * q, b0.h + 20)
    c.clip()
    c.translate(-(1 - q) * b0.w * 0.08, 0)
    return 1
  },
  spread: (c, b0, p) => {
    const q = Ez.io3(p)
    c.beginPath()
    c.rect(cx(b0) - ((b0.w + 20) / 2) * q, b0.y - 10, (b0.w + 20) * q, b0.h + 20)
    c.clip()
    return 1
  },
  press: (c, b0, p) => {
    const q = clamp(p * 1.5)
    const s = q < 0.6 ? lerp(1.05, 0.985, Ez.out3(q / 0.6)) : lerp(0.985, 1, Ez.out2((q - 0.6) / 0.4))
    around(c, b0, s, s)
    c.globalAlpha *= clamp(p * 5)
    return 1
  },
  tilt: (c, b0, p) => {
    around(c, b0, 1, 1, -(1 - Ez.back(p)) * 0.05, b0.x, b0.y + b0.h)
    c.globalAlpha *= clamp(p * 3)
    return 1
  },
  scroll: (c, b0, p) => {
    const q = Ez.out3(p)
    c.beginPath()
    c.rect(b0.x - 10, b0.y - 10, b0.w + 20, (b0.h + 20) * q)
    c.clip()
    if (q < 1) line(c, b0.x - 6, b0.y - 10 + (b0.h + 20) * q, b0.x + b0.w + 6, b0.y - 10 + (b0.h + 20) * q, INK, 3, 'round')
    return 1
  },
  zoom: (c, b0, p) => {
    const s = lerp(0.7, 1, Ez.out4(p))
    around(c, b0, s, s)
    c.globalAlpha *= clamp(p * 2.5)
    return 1
  }
}

function material(g: G, box: Box, pict: Pict | null, caption: string): void {
  const ch = caption ? Math.min(g.S * 0.045, box.h * 0.14) : 0
  picture(g, { x: box.x, y: box.y, w: box.w, h: box.h - ch }, pict)
  if (caption) captionLine(g, g.slot + 1, caption, box.x, box.y + box.h - ch * 0.42, box.w)
}
function chapter(g: G, d: string[]): void {
  const p = pal(g)
  const [no = '', title = '', sub = ''] = d
  bg(g)
  const tall = g.H >= g.W * 1.5
  const [x0, x1] = contentX(g)
  const w = x1 - x0
  const big = tall ? g.S * 0.42 : g.S * 0.5
  // 大号章节数字压在左边的网格上，标题排在右侧八栏
  if (no) txt(g.c, no, x0 - big * 0.04, tall ? g.H * 0.28 : g.H * 0.48, p.num, fitSize(g.c, no, p.num, big, tall ? w * 0.8 : w * 0.3), alpha(p.accent, 0.9), { align: 'left' })
  const tx = tall ? x0 : x0 + w * (4 / 12)
  const tw = tall ? w : w * (8 / 12)
  const ty = tall ? g.H * 0.46 : g.H * 0.3
  kicker(g, `${p.section}${no ? ` · 第 ${no} 部分` : ''}`, tx, ty, g.S * 0.022, grow(g, 0.05, 0.3))
  line(g.c, tx, ty + g.S * 0.03, tx + tw * grow(g, 0.1, 0.5), ty + g.S * 0.03, p.ink, 4 * g.k, 'butt')
  const ts = clamp(Math.sqrt((tw * g.H * 0.16) / Math.max(2, title.length * 1.2)), g.S * 0.05, g.S * 0.12)
  const th = para(g.c, title, { x: tx, y: ty + g.S * 0.06, w: tw, h: g.H }, p.head, ts, p.ink, 3, 'left', grow(g, 0.2, 0.6), 1.15)
  if (sub) para(g.c, sub, { x: tx, y: ty + g.S * 0.08 + th, w: tw * 0.85, h: g.H }, p.body, g.S * 0.028, muted(p), 3, 'left', grow(g, 0.6, 0.6), 1.6)
}

export const EDITORIAL: StyleMod = {
  number: 14,
  params: P,
  palette: (v) => palette(v) as unknown as Record<string, string | number | boolean>,
  sub: { font: 'serif', color: '#1b1814', stroke: '#f2ede2' },
  specs: SPECS,
  bg,
  hostPath,
  hostBefore,
  hostAfter,
  furniture,
  persistent: false,
  anims: A,
  kws: KW,
  cards: { dropcap, pullquote, headline, twocol, sidebar, figure, table, chronology, stat, chart, qa, glossary, roman, contents, masthead, footnote, spread, statstrip, correction, portrait, equation },
  material,
  chapter,
  morphFx,
  fillKw: 'rule',
  thumbPlan: '0 L f01\n0.1 C pullquote 好的观点，经得起反复读/本刊编辑部'
}
