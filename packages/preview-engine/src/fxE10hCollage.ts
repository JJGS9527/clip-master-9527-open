/**
 * 风格11「拼贴手账」：每个镜头是一张桌面上的小场景——剪报、撕页日历、便利贴、橡皮章、纸牌、票根、小票、邮票、信封；
 * 元素都带手作的不完美（撕边、胶带、网点、马克笔批注），「拍」上来先大一点歪一点、过冲后落定，落定后每 0.1 秒轻抖一下（定格感）。
 * 主画面是贴在纸上的照片（白边相纸 / 拍立得 / 邮票齿边 / 圆形贴纸 / 撕边纸窗），正放不倾斜；换版式时纸角卷起揭开。
 * 底是纸：牛皮纸 / 报纸灰白 / 蓝纸 / 粉纸，可以每章换一种。
 */
import { alpha, around, arrow, clamp, countText, cx, cy, Ez, fitSize, hash, inset, items, kv, lerp, line, measure, numOf, para, roundPath, shade, tape, tornRect, txt, wrapLines, type Box, type Ctx, type LSpec, type Zone } from './fxE10HalfKit'
import type { AnimFn, CardFn, Env, G, HostState, KwFn, KwPlan, Pict, StyleMod } from './fxE10hTypes'
import { boolParam, numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'
import { effectFontOptions } from './effectFonts'
import type { Seg } from './fxE10HalfKit'

const fonts = effectFontOptions()
const PAPERS: Record<string, [string, string]> = { kraft: ['#c6a47b', '#b08d63'], news: ['#dcd8cf', '#c9c4b8'], blue: ['#a9c2dd', '#93aeca'], pink: ['#f0c4c8', '#e2adb3'] }
const P: MotionParamDef[] = [
  { key: 'paper', label: '底纸', type: 'select', group: 'look', default: 'kraft', options: [['kraft', '牛皮纸'], ['news', '报纸灰白'], ['blue', '蓝纸'], ['pink', '粉纸']].map(([value, label]) => ({ value: value as string, label: label as string })) },
  { key: 'paperCycle', label: '每换一章换一种底纸', type: 'toggle', group: 'look', default: true },
  { key: 'ink', label: '墨色（字、笔迹）', type: 'color', group: 'look', default: '#1f1b17' },
  { key: 'red', label: '马克笔红', type: 'color', group: 'look', default: '#d8432f' },
  { key: 'blue2', label: '圆珠笔蓝', type: 'color', group: 'look', default: '#2f5d9e' },
  { key: 'note', label: '便利贴黄', type: 'color', group: 'look', default: '#f6df6e' },
  { key: 'tape', label: '胶带颜色', type: 'color', group: 'look', default: '#efe2b4' },
  { key: 'headFont', label: '标题字体', type: 'select', group: 'look', default: 'heavy', options: fonts.map(([value, label]) => ({ value, label })) },
  { key: 'handFont', label: '手写字体', type: 'select', group: 'look', default: 'marker', options: fonts.map(([value, label]) => ({ value, label })) },
  { key: 'numFont', label: '数字字体', type: 'select', group: 'look', default: 'anton', options: fonts.map(([value, label]) => ({ value, label })) },
  { key: 'jitter', label: '落定后定格抖动', type: 'range', group: 'anim', default: 1, min: 0, max: 3, step: 0.05 },
  { key: 'torn', label: '撕边幅度', type: 'range', group: 'look', default: 1, min: 0, max: 3, step: 0.05 },
  { key: 'dots', label: '网点套印强度', type: 'range', group: 'look', default: 1, min: 0, max: 3, step: 0.05 },
  { key: 'shadow', label: '纸片投影', type: 'range', group: 'look', default: 1, min: 0, max: 2, step: 0.05 },
  { key: 'tilt', label: '纸片歪斜程度', type: 'range', group: 'look', default: 1, min: 0, max: 3, step: 0.05 }
]
type Pal = { paper: string; cycle: boolean; ink: string; red: string; blue2: string; note: string; tape: string; head: string; hand: string; num: string; jitter: number; torn: number; dots: number; shadow: number; tilt: number }
function palette(v: MotionValues): Pal {
  const s = (k: string, d: string): string => strParam(v, k, d) || d
  return {
    paper: s('paper', 'kraft'), cycle: boolParam(v, 'paperCycle', true), ink: s('ink', '#1f1b17'), red: s('red', '#d8432f'), blue2: s('blue2', '#2f5d9e'), note: s('note', '#f6df6e'), tape: s('tape', '#efe2b4'),
    head: s('headFont', 'heavy'), hand: s('handFont', 'marker'), num: s('numFont', 'anton'), jitter: numParam(v, 'jitter', 1), torn: numParam(v, 'torn', 1), dots: numParam(v, 'dots', 1), shadow: numParam(v, 'shadow', 1), tilt: numParam(v, 'tilt', 1)
  }
}
const pal = (e: Env): Pal => e.p as unknown as Pal
const SCRAPS = ['#f7f4ea', '#efe9da', '#f2c1c6', '#a9c2dd', '#f1dc8c', '#d7e8cf']

// ── 版式（照片贴在不同位置；纸片区错落） ──────────────────────────────

const b = (m: number, c: number, ml: number, cl: number) => ({ b: [m, c, ml, cl] as [number, number, number, number] })
const o = (m: number, c: number, d: number) => ({ c: [m, c, d] as [number, number, number] })
const S_ = (id: string, host: LSpec['host'], shape: string, zones: LSpec['zones']): LSpec => ({ id, host, shape, zones })
const SPECS: LSpec[] = [
  S_('f01', b(0.02, 0.06, 0.5, 0.86), 'photo', [[0.56, 0.02, 0.42, 0.96]]),
  S_('f02', b(0.48, 0.04, 0.5, 0.88), 'photo', [[0.02, 0.02, 0.42, 0.96]]),
  S_('f03', b(0.3, 0.05, 0.4, 0.9), 'polaroid', [[0.01, 0.12, 0.26, 0.76], [0.73, 0.06, 0.26, 0.8]]),
  S_('f04', b(0.02, 0.02, 0.46, 0.64), 'photo', [[0.52, 0.02, 0.46, 0.6], [0.04, 0.72, 0.9, 0.26]]),
  S_('f05', b(0.5, 0.06, 0.48, 0.86), 'polaroid', [[0.02, 0.06, 0.44, 0.88]]),
  S_('f06', b(0.02, 0.03, 0.6, 0.92), 'photo', [[0.66, 0.02, 0.32, 0.96]]),
  S_('f07', b(0.03, 0.36, 0.44, 0.62), 'photo', [[0.52, 0.02, 0.46, 0.54], [0.04, 0.02, 0.42, 0.3], [0.56, 0.6, 0.4, 0.38]]),
  S_('f08', b(0.08, 0.02, 0.84, 0.5), 'photo', [[0.04, 0.56, 0.44, 0.42], [0.52, 0.58, 0.44, 0.4]]),
  S_('f09', b(0.54, 0.02, 0.44, 0.6), 'polaroid', [[0.02, 0.02, 0.48, 0.96]]),
  S_('f10', b(0.02, 0.08, 0.5, 0.84), 'torn', [[0.56, 0.1, 0.42, 0.8]]),
  S_('f11', b(0.12, 0.05, 0.42, 0.9), 'polaroid', [[0.6, 0.04, 0.38, 0.92]]),
  S_('f12', b(0.36, 0.03, 0.62, 0.94), 'photo', [[0.02, 0.02, 0.3, 0.96]]),
  S_('f13', b(0.02, 0.05, 0.5, 0.9), 'torn', [[0.56, 0.06, 0.42, 0.88]]),
  S_('f14', b(0.12, 0.4, 0.76, 0.58), 'photo', [[0.06, 0.02, 0.88, 0.34]]),
  S_('f15', b(0.02, 0.04, 0.48, 0.92), 'photo', [[0.54, 0.04, 0.44, 0.92]]),
  S_('f16', b(0.36, 0.02, 0.62, 0.96), 'postage', [[0.02, 0.06, 0.3, 0.88]]),
  S_('f17', b(0.02, 0.06, 0.52, 0.88), 'polaroid', [[0.58, 0.06, 0.4, 0.88]]),
  S_('f18', b(0.28, 0.12, 0.44, 0.76), 'photo', [[0, 0, 0.25, 0.46], [0.75, 0, 0.25, 0.46], [0, 0.54, 0.25, 0.46], [0.75, 0.54, 0.25, 0.46]]),
  S_('f19', b(0.5, 0.04, 0.48, 0.9), 'torn', [[0.02, 0.04, 0.44, 0.92]]),
  S_('f20', b(0.02, 0.02, 0.44, 0.58), 'photo', [[0.5, 0.02, 0.48, 0.5], [0.04, 0.64, 0.6, 0.34], [0.68, 0.56, 0.3, 0.42]]),
  S_('f21', b(0.5, 0.38, 0.48, 0.6), 'polaroid', [[0.02, 0.02, 0.62, 0.34], [0.02, 0.4, 0.44, 0.58]]),
  S_('f22', b(0.02, 0.05, 0.5, 0.9), 'photo', [[0.56, 0.03, 0.42, 0.94]]),
  S_('w01', b(0.02, 0.6, 0.18, 0.38), 'polaroid', [[0.24, 0.02, 0.74, 0.96]]),
  S_('w02', b(0.8, 0.02, 0.18, 0.38), 'polaroid', [[0.02, 0.02, 0.74, 0.96]]),
  S_('w03', b(0.82, 0.62, 0.16, 0.36), 'postage', [[0.02, 0.02, 0.76, 0.96]]),
  S_('w04', b(0.02, 0.02, 0.16, 0.36), 'postage', [[0.22, 0.02, 0.76, 0.96]]),
  S_('w05', b(0.78, 0.2, 0.2, 0.46), 'photo', [[0.02, 0.02, 0.72, 0.96]]),
  S_('w06', b(0.02, 0.58, 0.22, 0.4), 'photo', [[0.02, 0.02, 0.96, 0.52], [0.3, 0.6, 0.68, 0.38]]),
  S_('w07', b(0.4, 0.02, 0.2, 0.36), 'photo', [[0.02, 0.44, 0.47, 0.54], [0.51, 0.44, 0.47, 0.54]]),
  S_('w08', o(0.9, 0.78, 0.26), 'sticker', [[0.02, 0.02, 0.76, 0.96]]),
  S_('w09', b(0.02, 0.04, 0.16, 0.6), 'photo', [[0.22, 0.04, 0.24, 0.9], [0.48, 0.04, 0.24, 0.9], [0.74, 0.04, 0.24, 0.9]]),
  S_('w10', b(0.78, 0.04, 0.2, 0.34), 'photo', [[0.02, 0.02, 0.72, 0.96], [0.78, 0.44, 0.2, 0.54]]),
  S_('w11', b(0.03, 0.62, 0.2, 0.36), 'photo', [[0.28, 0.04, 0.7, 0.92]]),
  S_('w12', b(0.4, 0.64, 0.2, 0.34), 'polaroid', [[0.04, 0.02, 0.92, 0.56]]),
  S_('w13', b(0.6, 0.14, 0.38, 0.62), 'torn', [[0.02, 0.02, 0.54, 0.96]]),
  S_('w14', o(0.1, 0.16, 0.26), 'sticker', [[0.24, 0.02, 0.74, 0.5], [0.24, 0.56, 0.74, 0.42]]),
  S_('w15', b(0.82, 0.6, 0.16, 0.38), 'photo', [[0.02, 0.02, 0.76, 0.96]]),
  S_('w16', b(0.02, 0.2, 0.18, 0.46), 'photo', [[0.24, 0.02, 0.36, 0.47], [0.62, 0.02, 0.36, 0.47], [0.24, 0.51, 0.36, 0.47], [0.62, 0.51, 0.36, 0.47]]),
  S_('w17', b(0.8, 0.02, 0.18, 0.36), 'photo', [[0.02, 0.02, 0.74, 0.6], [0.02, 0.66, 0.74, 0.32]]),
  S_('w18', b(0.02, 0.6, 0.16, 0.38), 'postage', [[0.22, 0.02, 0.76, 0.96]]),
  S_('w19', b(0.83, 0.02, 0.15, 0.52), 'photo', [[0.02, 0.02, 0.76, 0.7], [0.02, 0.76, 0.96, 0.22]]),
  S_('w20', b(0.78, 0.3, 0.2, 0.4), 'photo', [[0.02, 0.02, 0.72, 0.96]]),
  S_('w21', o(0.95, 0.86, 0.15), 'sticker', [[0.02, 0.02, 0.86, 0.96]]),
  S_('w22', o(0.12, 0.5, 0.32), 'sticker', [[0.28, 0.02, 0.7, 0.47], [0.28, 0.51, 0.7, 0.47]]),
  S_('mg', null, 'photo', [[0.04, 0.03, 0.92, 0.94]]),
  S_('mg2', null, 'photo', [[0.02, 0.04, 0.47, 0.92], [0.51, 0.04, 0.47, 0.92]]),
  S_('mg3', null, 'photo', [[0.02, 0.02, 0.62, 0.96], [0.68, 0.06, 0.3, 0.88]])
]

// ── 底纸 ─────────────────────────────────────────────────────────────

const chapterCache = new Map<string, number[]>()
function paperAt(e: Env): string {
  const p = pal(e)
  if (!p.cycle) return p.paper
  const plan = strParam(e.v, 'plan', '')
  let ts = chapterCache.get(plan)
  if (!ts) {
    ts = plan.split(/\n|\|/).map((l) => /^\s*(\d+(?:\.\d+)?)\s+T\b/.exec(l)).filter(Boolean).map((m) => parseFloat((m as RegExpExecArray)[1] as string))
    if (chapterCache.size > 20) chapterCache.clear()
    chapterCache.set(plan, ts)
  }
  const order = ['kraft', 'news', 'blue', 'pink']
  const start = Math.max(0, order.indexOf(p.paper))
  const n = ts.filter((x) => x <= e.t + 0.3).length
  return order[(start + n) % order.length] as string
}
const bgCache = new Map<string, HTMLCanvasElement>()
function bg(e: Env): void {
  const p = pal(e)
  const kind = paperAt(e)
  const [c1, c2] = PAPERS[kind] ?? (PAPERS.kraft as [string, string])
  const key = `${e.W}x${e.H}|${kind}|${p.dots}`
  let cv = bgCache.get(key)
  if (!cv) {
    cv = document.createElement('canvas')
    cv.width = e.W
    cv.height = e.H
    const g = cv.getContext('2d') as Ctx
    const gr = g.createLinearGradient(0, 0, e.W, e.H)
    gr.addColorStop(0, c1)
    gr.addColorStop(1, c2)
    g.fillStyle = gr
    g.fillRect(0, 0, e.W, e.H)
    for (let i = 0; i < 1400; i += 1) {
      const x = hash(i * 3.3) * e.W
      const y = hash(i * 5.1 + 2) * e.H
      const a = hash(i * 1.9) * Math.PI
      const l = (6 + hash(i) * 22) * e.k
      g.strokeStyle = hash(i * 7) > 0.5 ? 'rgba(90,60,30,0.1)' : 'rgba(255,245,220,0.12)'
      g.lineWidth = e.k
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l)
      g.stroke()
    }
    if (kind === 'news') {
      g.fillStyle = 'rgba(0,0,0,0.06)'
      for (let col = 0; col < 6; col += 1) for (let r = 0; r < 40; r += 1) g.fillRect(e.W * (0.03 + col * 0.165), e.H * (0.03 + r * 0.024), e.W * (0.14 - hash(col * 40 + r) * 0.04), e.H * 0.008)
    }
    if (bgCache.size > 16) bgCache.clear()
    bgCache.set(key, cv)
  }
  e.c.drawImage(cv, 0, 0)
  const brand = strParam(e.v, 'brand', '')
  if (brand) dymo(e, brand, e.S * 0.03, e.H * 0.03, e.S * 0.02)
}

// ── 小工具：纸、标签、定格抖动 ───────────────────────────────────────

/** 落定后的定格抖动（每 0.1 秒换一下位置） */
function jit(g: G): void {
  const p = pal(g)
  if (p.jitter <= 0 || g.lt < 0.5) return
  const f = Math.floor(g.t * 10)
  g.c.translate((hash(f + g.seed * 13) - 0.5) * g.S * 0.0025 * p.jitter, (hash(f * 1.7 + g.seed) - 0.5) * g.S * 0.0025 * p.jitter)
}
const rot = (g: G, seed: number, amt = 0.06): number => (hash(seed) - 0.5) * amt * pal(g).tilt
/** 撕边纸片（投影 + 网点），返回内框 */
function scrap(g: G, box: Box, fill: string, seed: number, torn = true): Box {
  const p = pal(g)
  const { c, k } = g
  c.save()
  c.shadowColor = `rgba(40,25,10,${(0.35 * p.shadow).toFixed(3)})`
  c.shadowBlur = 14 * k * p.shadow
  c.shadowOffsetX = 5 * k * p.shadow
  c.shadowOffsetY = 8 * k * p.shadow
  if (torn) tornRect(c, box, seed * 13 + 3, 10 * k * p.torn)
  else {
    c.beginPath()
    c.rect(box.x, box.y, box.w, box.h)
  }
  c.fillStyle = fill
  c.fill()
  c.restore()
  if (p.dots > 0) {
    c.save()
    c.globalAlpha *= 0.07 * p.dots
    c.fillStyle = p.ink
    const st = 9 * k
    for (let y = box.y + st; y < box.y + box.h * 0.2; y += st) for (let x = box.x + st; x < box.x + box.w - st; x += st) c.fillRect(x, y, 1.6 * k, 1.6 * k)
    c.restore()
  }
  return inset(box, 22 * k)
}
function tapeOn(g: G, x: number, y: number, w: number, r: number): void {
  tape(g.c, x, y, w, 28 * g.k, r, alpha(pal(g).tape, 0.82))
}
/** 黑底凸字标签（标签机） */
function dymo(e: Env, text: string, x: number, y: number, size: number, rotA = 0): Box {
  const w = measure(e.c, text, 'heavy', size) + size * 1.2
  const bb = { x, y: y - size * 0.8, w, h: size * 1.6 }
  e.c.save()
  around(e.c, bb, 1, 1, rotA)
  e.c.fillStyle = '#151515'
  e.c.fillRect(bb.x, bb.y, bb.w, bb.h)
  e.c.fillStyle = 'rgba(255,255,255,0.08)'
  e.c.fillRect(bb.x, bb.y, bb.w, bb.h * 0.35)
  txt(e.c, text, cx(bb), cy(bb), 'heavy', size, '#f7f2e6', { spacing: 0.08 })
  e.c.restore()
  return bb
}
const hand = (g: G, s: string, x: number, y: number, size: number, color?: string, o2: { align?: CanvasTextAlign; maxW?: number; alpha?: number } = {}): number =>
  txt(g.c, s, x, y, pal(g).hand, size, color ?? pal(g).ink, o2)
const grow = (g: G, d: number, dur: number): number => Ez.out3(clamp((g.lt - d) / dur))

// ── 主画面：贴在纸上的照片 ───────────────────────────────────────────

function hostPath(c: Ctx, hs: HostState): void {
  const b0 = hs.box
  if (hs.shape === 'torn' && hs.morph >= 1) {
    tornRect(c, b0, 41, Math.min(b0.w, b0.h) * 0.03)
    return
  }
  roundPath(c, b0, hs.shape === 'sticker' ? hs.radii : hs.radii.map(() => 2))
}
function hostBefore(e: Env, hs: HostState): void {
  const p = pal(e)
  const { c, k } = e
  const b0 = hs.box
  c.save()
  c.globalAlpha *= hs.alpha
  c.shadowColor = `rgba(40,25,10,${(0.4 * p.shadow).toFixed(3)})`
  c.shadowBlur = 18 * k
  c.shadowOffsetX = 6 * k
  c.shadowOffsetY = 10 * k
  const pad = 12 * k
  if (hs.shape === 'sticker') {
    c.beginPath()
    c.arc(cx(b0), cy(b0), Math.min(b0.w, b0.h) / 2 + pad, 0, Math.PI * 2)
    c.fillStyle = '#fbfaf5'
    c.fill()
  } else if (hs.shape === 'postage') {
    const pb = inset(b0, -pad * 1.4)
    c.fillStyle = '#fbfaf5'
    c.fillRect(pb.x, pb.y, pb.w, pb.h)
    c.shadowColor = 'transparent'
    // 齿边
    c.fillStyle = PAPERS[paperAt(e)]?.[0] ?? '#c6a47b'
    const r = 5 * k
    for (let x = pb.x; x <= pb.x + pb.w; x += r * 3) {
      c.beginPath()
      c.arc(x, pb.y, r, 0, Math.PI * 2)
      c.arc(x, pb.y + pb.h, r, 0, Math.PI * 2)
      c.fill()
    }
    for (let y = pb.y; y <= pb.y + pb.h; y += r * 3) {
      c.beginPath()
      c.arc(pb.x, y, r, 0, Math.PI * 2)
      c.arc(pb.x + pb.w, y, r, 0, Math.PI * 2)
      c.fill()
    }
  } else if (hs.shape === 'torn' && hs.morph >= 1) {
    tornRect(c, inset(b0, -pad), 43, 14 * k * p.torn)
    c.fillStyle = '#f7f3e8'
    c.fill()
  } else {
    const pb = hs.shape === 'polaroid' ? { x: b0.x - pad, y: b0.y - pad, w: b0.w + pad * 2, h: b0.h + pad * 4.5 } : inset(b0, -pad)
    c.fillStyle = '#fbfaf5'
    c.fillRect(pb.x, pb.y, pb.w, pb.h)
  }
  c.restore()
}
function hostAfter(e: Env, hs: HostState): void {
  const p = pal(e)
  const { c, k } = e
  const b0 = hs.box
  c.save()
  c.globalAlpha *= hs.alpha
  if (hs.shape === 'sticker') tape(c, cx(b0), b0.y + 4 * k, Math.min(b0.w * 0.5, 150 * k), 32 * k, -0.08, alpha(p.tape, 0.82))
  else if (hs.shape !== 'postage') {
    tape(c, b0.x + 10 * k, b0.y + 6 * k, Math.min(b0.w * 0.3, 150 * k), 32 * k, -0.7, alpha(p.tape, 0.82))
    tape(c, b0.x + b0.w - 10 * k, b0.y + 6 * k, Math.min(b0.w * 0.3, 150 * k), 32 * k, 0.7, alpha(p.tape, 0.82))
  }
  if (hs.shape === 'polaroid') {
    const brand = strParam(e.v, 'brand', '')
    txt(c, brand || '今天 · 记录', cx(b0), b0.y + b0.h + 12 * k * 2.3, p.hand, Math.min(b0.w * 0.08, 30 * k), p.ink, { maxW: b0.w })
  }
  c.restore()
}
/** 换版式：一张纸从右下角卷起揭开 */
function morphFx(e: Env, _seg: Seg, k0: number): void {
  const p = pal(e)
  const { c, W, H } = e
  const k = Ez.io3(k0)
  if (k <= 0.02 || k >= 0.98) return
  const x = W * (1 - k * 1.3)
  const y = H * (1 - k * 1.3)
  c.save()
  c.beginPath()
  c.moveTo(W, y)
  c.lineTo(W, H)
  c.lineTo(x, H)
  c.closePath()
  const gr = c.createLinearGradient(x, H, W, y)
  gr.addColorStop(0, '#fbfaf5')
  gr.addColorStop(1, shade(PAPERS[paperAt(e)]?.[0] ?? '#c6a47b', 0.35))
  c.fillStyle = gr
  c.shadowColor = `rgba(40,25,10,${(0.4 * p.shadow).toFixed(3)})`
  c.shadowBlur = 30 * e.k
  c.fill()
  c.restore()
}
function furniture(g: G, zone: Zone): Box {
  jit(g)
  return { x: zone.x, y: zone.y, w: zone.w, h: zone.h }
}

// ── 演示卡（22） ─────────────────────────────────────────────────────

const clipping: CardFn = (g, box, d) => {
  const p = pal(g)
  const [name = '', title = '', body = ''] = d
  g.c.save()
  around(g.c, box, 1, 1, rot(g, g.seed))
  const b0 = scrap(g, box, '#ece7dc', g.seed)
  txt(g.c, name, cx(b0), b0.y + g.S * 0.022, 'serif', Math.min(g.S * 0.035, b0.h * 0.09), p.ink, { maxW: b0.w })
  line(g.c, b0.x, b0.y + g.S * 0.045, b0.x + b0.w, b0.y + g.S * 0.045, p.ink, 2 * g.k, 'butt')
  const th = para(g.c, title, { x: b0.x, y: b0.y + g.S * 0.06, w: b0.w, h: b0.h }, p.head, Math.min(g.S * 0.06, b0.h * 0.16), p.ink, 2, 'left', clamp(g.lt / 0.6))
  para(g.c, body, { x: b0.x, y: b0.y + g.S * 0.07 + th, w: b0.w, h: b0.h }, 'serif', Math.min(g.S * 0.026, b0.h * 0.07), alpha(p.ink, 0.8), 5, 'left', clamp((g.lt - 0.4) / 1.2))
  tapeOn(g, cx(box), box.y + 4 * g.k, Math.min(box.w * 0.34, 150 * g.k), rot(g, g.seed + 4, 0.3))
  g.c.restore()
}
const calendar: CardFn = (g, box, d) => {
  const p = pal(g)
  const [mon = '', day = '', note = ''] = d
  const w = Math.min(box.w, box.h * 0.9)
  const bb = { x: cx(box) - w / 2, y: box.y, w, h: box.h }
  g.c.save()
  around(g.c, bb, 1, 1, rot(g, g.seed, 0.08))
  scrap(g, bb, '#fbfaf5', g.seed, false)
  g.c.fillStyle = p.red
  g.c.fillRect(bb.x, bb.y, bb.w, bb.h * 0.22)
  for (let i = 0; i < 6; i += 1) {
    g.c.fillStyle = '#6b6156'
    g.c.beginPath()
    g.c.arc(bb.x + bb.w * (0.15 + i * 0.14), bb.y + bb.h * 0.03, 5 * g.k, 0, Math.PI * 2)
    g.c.fill()
  }
  txt(g.c, mon, cx(bb), bb.y + bb.h * 0.12, p.head, bb.h * 0.11, '#ffffff', { maxW: bb.w * 0.9 })
  const kk = Ez.back(grow(g, 0.15, 0.5))
  txt(g.c, day, cx(bb), bb.y + bb.h * 0.55, p.num, bb.h * 0.42 * kk, p.ink, { maxW: bb.w * 0.9 })
  hand(g, note, cx(bb), bb.y + bb.h * 0.88, Math.min(bb.h * 0.08, g.S * 0.03), p.red, { maxW: bb.w * 0.9, alpha: grow(g, 0.5, 0.4) })
  // 撕下的上一页飘走
  const f = clamp(g.lt / 0.8)
  if (f < 1) {
    g.c.save()
    g.c.globalAlpha *= 1 - f
    g.c.translate(bb.w * f * 0.6, -bb.h * f * 0.4)
    g.c.rotate(f * 0.6)
    g.c.fillStyle = '#fbfaf5'
    g.c.fillRect(bb.x, bb.y + bb.h * 0.22, bb.w, bb.h * 0.78)
    g.c.restore()
  }
  g.c.restore()
}
const stickies: CardFn = (g, box, d) => {
  const p = pal(g)
  const xs = items(d, 0)
  const n = Math.max(1, xs.length)
  const cols = n > 3 ? 2 : n
  const rows = Math.ceil(n / cols)
  const s = Math.min(box.w / cols, box.h / rows) * 0.86
  const colors = [p.note, '#f9b8c4', '#a8dcc8', '#b8d3f2']
  xs.forEach((tx, i) => {
    const kk = grow(g, i * 0.2, 0.35)
    if (kk <= 0) return
    const x = box.x + (box.w * ((i % cols) + 0.5)) / cols
    const y = box.y + (box.h * (Math.floor(i / cols) + 0.5)) / rows
    const bb = { x: x - s / 2, y: y - s / 2, w: s, h: s }
    g.c.save()
    around(g.c, bb, lerp(1.3, 1, Ez.back(kk)), lerp(1.3, 1, Ez.back(kk)), rot(g, g.seed + i, 0.16))
    g.c.globalAlpha *= clamp(kk * 3)
    g.c.shadowColor = 'rgba(0,0,0,0.25)'
    g.c.shadowBlur = 12 * g.k
    g.c.shadowOffsetY = 6 * g.k
    g.c.fillStyle = colors[i % colors.length] as string
    g.c.fillRect(bb.x, bb.y, bb.w, bb.h)
    g.c.shadowColor = 'transparent'
    g.c.fillStyle = 'rgba(0,0,0,0.06)'
    g.c.fillRect(bb.x, bb.y, bb.w, bb.h * 0.12)
    const { lines, size } = wrapLines(g.c, tx, p.hand, s * 0.15, s * 0.82, 3)
    lines.forEach((ln, j) => hand(g, ln, cx(bb), cy(bb) + (j - (lines.length - 1) / 2) * size * 1.3, size))
    g.c.restore()
  })
}
const rubber: CardFn = (g, box, d) => {
  const p = pal(g)
  const [n0 = '', ring = ''] = d
  const r = Math.min(box.w, box.h) * 0.42
  const q = clamp(g.lt / 0.45)
  const s = q < 0.6 ? lerp(1.8, 1, Ez.out4(q / 0.6)) : 1
  g.c.save()
  g.c.translate(cx(box), cy(box))
  g.c.rotate(rot(g, g.seed, 0.4))
  g.c.scale(s, s)
  g.c.globalAlpha *= clamp(q * 3) * 0.88
  g.c.strokeStyle = p.red
  g.c.lineWidth = r * 0.07
  g.c.beginPath()
  g.c.arc(0, 0, r, 0, Math.PI * 2)
  g.c.stroke()
  g.c.lineWidth = r * 0.025
  g.c.beginPath()
  g.c.arc(0, 0, r * 0.72, 0, Math.PI * 2)
  g.c.stroke()
  txt(g.c, n0, 0, 0, p.num, fitSize(g.c, n0, p.num, r * 0.62, r * 1.3), p.red)
  const chars = Array.from(`${ring || 'APPROVED'} ★ `.repeat(2))
  chars.forEach((ch, i) => {
    const a = (i / chars.length) * Math.PI * 2
    g.c.save()
    g.c.translate(Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86)
    g.c.rotate(a + Math.PI / 2)
    txt(g.c, ch, 0, 0, p.head, r * 0.13, p.red)
    g.c.restore()
  })
  // 墨不匀：几个白点
  g.c.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 30; i += 1) {
    g.c.beginPath()
    g.c.arc((hash(i + g.seed) - 0.5) * r * 2, (hash(i * 3 + g.seed) - 0.5) * r * 2, r * 0.02 * hash(i * 7), 0, Math.PI * 2)
    g.c.fill()
  }
  g.c.restore()
}
const cardfan: CardFn = (g, box, d) => {
  const p = pal(g)
  const xs = items(d, 0).map(kv).slice(0, 5)
  const n = Math.max(1, xs.length)
  const ch = Math.min(box.h * 0.86, box.w * 0.6)
  const cw = ch * 0.68
  const k0 = grow(g, 0, 0.8)
  xs.forEach(([name, v], i) => {
    const a = (i - (n - 1) / 2) * 0.22 * k0
    g.c.save()
    g.c.translate(cx(box), box.y + box.h * 0.98)
    g.c.rotate(a)
    const bb = { x: -cw / 2, y: -ch, w: cw, h: ch }
    g.c.shadowColor = 'rgba(0,0,0,0.3)'
    g.c.shadowBlur = 10 * g.k
    g.c.fillStyle = '#fbfaf5'
    g.c.beginPath()
    g.c.roundRect(bb.x, bb.y, bb.w, bb.h, cw * 0.08)
    g.c.fill()
    g.c.shadowColor = 'transparent'
    g.c.strokeStyle = alpha(p.ink, 0.3)
    g.c.lineWidth = 2 * g.k
    g.c.stroke()
    const red = i % 2 === 0
    txt(g.c, v || String(i + 1), bb.x + cw * 0.14, bb.y + ch * 0.1, p.num, cw * 0.18, red ? p.red : p.ink, { align: 'left' })
    txt(g.c, red ? '♥' : '♠', bb.x + cw * 0.14, bb.y + ch * 0.22, 'heavy', cw * 0.14, red ? p.red : p.ink, { align: 'left' })
    txt(g.c, name, 0, bb.y + ch * 0.55, p.head, cw * 0.15, p.ink, { maxW: cw * 0.8 })
    g.c.restore()
  })
}
const polaroid: CardFn = (g, box, d) => {
  const p = pal(g)
  const pict = g.image(g.slot)
  const w = Math.min(box.w * 0.9, box.h * 0.78)
  const bb = { x: cx(box) - w / 2, y: box.y + box.h * 0.04, w, h: w * 1.18 }
  g.c.save()
  around(g.c, bb, 1, 1, rot(g, g.seed, 0.12))
  scrap(g, bb, '#fbfaf5', g.seed, false)
  const pic = { x: bb.x + w * 0.06, y: bb.y + w * 0.06, w: w * 0.88, h: w * 0.88 }
  g.c.save()
  g.c.beginPath()
  g.c.rect(pic.x, pic.y, pic.w, pic.h)
  g.c.clip()
  if (pict) {
    const s = Math.max(pic.w / pict.iw, pic.h / pict.ih)
    // 拍立得显影：先发白再出颜色
    g.c.drawImage(pict.img, cx(pic) - (pict.iw * s) / 2, cy(pic) - (pict.ih * s) / 2, pict.iw * s, pict.ih * s)
    g.c.fillStyle = `rgba(250,248,240,${(1 - grow(g, 0.1, 1.2)).toFixed(3)})`
    g.c.fillRect(pic.x, pic.y, pic.w, pic.h)
  } else {
    g.c.fillStyle = '#3a3530'
    g.c.fillRect(pic.x, pic.y, pic.w, pic.h)
  }
  g.c.restore()
  hand(g, d[0] ?? '', cx(bb), bb.y + bb.h * 0.92, Math.min(w * 0.08, g.S * 0.03), p.ink, { maxW: w * 0.9 })
  tapeOn(g, cx(bb), bb.y, Math.min(w * 0.4, 140 * g.k), rot(g, g.seed + 3, 0.3))
  g.c.restore()
}
const ticket: CardFn = (g, box, d) => {
  const p = pal(g)
  const [title = '', n0 = '', sub = ''] = d
  const h = Math.min(box.h * 0.7, box.w * 0.45)
  const bb = { x: box.x, y: cy(box) - h / 2, w: box.w, h }
  g.c.save()
  around(g.c, bb, 1, 1, rot(g, g.seed, 0.08))
  g.c.shadowColor = 'rgba(40,25,10,0.3)'
  g.c.shadowBlur = 12 * g.k
  g.c.fillStyle = '#f3dfb3'
  g.c.beginPath()
  const r = h * 0.12
  g.c.moveTo(bb.x, bb.y)
  g.c.lineTo(bb.x + bb.w, bb.y)
  g.c.lineTo(bb.x + bb.w, bb.y + bb.h)
  g.c.lineTo(bb.x, bb.y + bb.h)
  g.c.closePath()
  g.c.fill()
  g.c.shadowColor = 'transparent'
  g.c.globalCompositeOperation = 'destination-out'
  g.c.beginPath()
  g.c.arc(bb.x + bb.w * 0.72, bb.y, r, 0, Math.PI * 2)
  g.c.arc(bb.x + bb.w * 0.72, bb.y + bb.h, r, 0, Math.PI * 2)
  g.c.fill()
  g.c.globalCompositeOperation = 'source-over'
  g.c.setLineDash([6 * g.k, 6 * g.k])
  line(g.c, bb.x + bb.w * 0.72, bb.y + r, bb.x + bb.w * 0.72, bb.y + bb.h - r, alpha(p.ink, 0.5), 2 * g.k, 'butt')
  g.c.setLineDash([])
  txt(g.c, title, bb.x + bb.w * 0.06, bb.y + bb.h * 0.25, p.head, h * 0.13, p.ink, { align: 'left', maxW: bb.w * 0.6 })
  txt(g.c, countText(n0, grow(g, 0.1, 0.9)), bb.x + bb.w * 0.06, bb.y + bb.h * 0.62, p.num, h * 0.36, p.red, { align: 'left', maxW: bb.w * 0.6 })
  g.c.save()
  g.c.translate(bb.x + bb.w * 0.86, cy(bb))
  g.c.rotate(-Math.PI / 2)
  txt(g.c, sub || 'ADMIT ONE', 0, 0, p.head, h * 0.12, p.ink, { maxW: h * 0.9 })
  g.c.restore()
  g.c.restore()
}
const receipt: CardFn = (g, box, d) => {
  const p = pal(g)
  const [title = '', ...rest] = d
  const rows = rest.map(kv)
  const w = Math.min(box.w * 0.8, box.h * 0.62)
  const lh = Math.min(g.S * 0.04, (box.h * 0.78) / Math.max(4, rows.length + 3))
  const fullH = lh * (rows.length + 3.5)
  const shown = fullH * grow(g, 0, 1)
  const bb = { x: cx(box) - w / 2, y: box.y, w, h: shown }
  g.c.save()
  around(g.c, { ...bb, h: fullH }, 1, 1, rot(g, g.seed, 0.06))
  g.c.shadowColor = 'rgba(40,25,10,0.3)'
  g.c.shadowBlur = 10 * g.k
  g.c.fillStyle = '#fbfbf7'
  g.c.beginPath()
  g.c.moveTo(bb.x, bb.y)
  g.c.lineTo(bb.x + w, bb.y)
  for (let i = 0; i <= 12; i += 1) g.c.lineTo(bb.x + w - (w * i) / 12, bb.y + shown - (i % 2 ? 0 : 8 * g.k))
  g.c.closePath()
  g.c.fill()
  g.c.shadowColor = 'transparent'
  g.c.save()
  g.c.beginPath()
  g.c.rect(bb.x, bb.y, w, shown)
  g.c.clip()
  txt(g.c, title, cx(bb), bb.y + lh, 'heavy', lh * 0.7, p.ink, { maxW: w * 0.9 })
  g.c.setLineDash([4 * g.k, 4 * g.k])
  line(g.c, bb.x + w * 0.06, bb.y + lh * 1.7, bb.x + w * 0.94, bb.y + lh * 1.7, alpha(p.ink, 0.6), g.k * 1.5, 'butt')
  g.c.setLineDash([])
  rows.forEach(([n, v], i) => {
    const y = bb.y + lh * (2.5 + i)
    const last = i === rows.length - 1 && rows.length > 1
    txt(g.c, n, bb.x + w * 0.06, y, 'heavy', lh * 0.55, p.ink, { align: 'left', maxW: w * 0.55 })
    txt(g.c, v, bb.x + w * 0.94, y, 'bebas', lh * (last ? 0.85 : 0.62), last ? p.red : p.ink, { align: 'right' })
  })
  g.c.restore()
  g.c.restore()
}
const envelope: CardFn = (g, box, d) => {
  const p = pal(g)
  const [to = '', body = ''] = d
  const w = Math.min(box.w, box.h * 1.5)
  const h = w * 0.62
  const bb = { x: cx(box) - w / 2, y: box.y + box.h - h, w, h }
  const pull = grow(g, 0.2, 0.8)
  g.c.save()
  around(g.c, bb, 1, 1, rot(g, g.seed, 0.05))
  const letter = { x: bb.x + w * 0.07, y: bb.y - (box.h - h) * pull - h * 0.1, w: w * 0.86, h: h * 0.95 }
  g.c.fillStyle = '#fbfaf5'
  g.c.fillRect(letter.x, letter.y, letter.w, letter.h)
  hand(g, to, letter.x + letter.w * 0.06, letter.y + letter.h * 0.14, Math.min(h * 0.1, g.S * 0.032), p.blue2, { align: 'left' })
  g.c.save()
  g.c.beginPath()
  g.c.rect(letter.x, letter.y, letter.w, Math.max(0, bb.y - letter.y + h * 0.35))
  g.c.clip()
  para(g.c, body, { x: letter.x + letter.w * 0.06, y: letter.y + letter.h * 0.26, w: letter.w * 0.88, h: letter.h }, p.hand, Math.min(h * 0.08, g.S * 0.028), p.blue2, 4, 'left', clamp((g.lt - 0.5) / 1))
  g.c.restore()
  g.c.shadowColor = 'rgba(40,25,10,0.3)'
  g.c.shadowBlur = 12 * g.k
  g.c.fillStyle = '#d9b987'
  g.c.beginPath()
  g.c.moveTo(bb.x, bb.y + h * 0.35)
  g.c.lineTo(bb.x + w / 2, bb.y + h * 0.7)
  g.c.lineTo(bb.x + w, bb.y + h * 0.35)
  g.c.lineTo(bb.x + w, bb.y + h)
  g.c.lineTo(bb.x, bb.y + h)
  g.c.closePath()
  g.c.fill()
  g.c.restore()
}
const mapscrap: CardFn = (g, box, d) => {
  const p = pal(g)
  const [a = '', z = '', note = ''] = d
  g.c.save()
  around(g.c, box, 1, 1, rot(g, g.seed))
  const b0 = scrap(g, box, '#e8e0c6', g.seed)
  g.c.strokeStyle = alpha('#6f8a6a', 0.45)
  g.c.lineWidth = 1.5 * g.k
  for (let i = 0; i < 9; i += 1) {
    g.c.beginPath()
    for (let x = 0; x <= 20; x += 1) {
      const xx = b0.x + (b0.w * x) / 20
      const yy = b0.y + b0.h * (0.1 + i * 0.1) + Math.sin(x * 0.7 + i) * b0.h * 0.02
      if (x) g.c.lineTo(xx, yy)
      else g.c.moveTo(xx, yy)
    }
    g.c.stroke()
  }
  const p0 = { x: b0.x + b0.w * 0.12, y: b0.y + b0.h * 0.75 }
  const p1 = { x: b0.x + b0.w * 0.85, y: b0.y + b0.h * 0.22 }
  const kk = grow(g, 0.2, 1.1)
  g.c.setLineDash([10 * g.k, 8 * g.k])
  g.c.strokeStyle = p.red
  g.c.lineWidth = 4 * g.k
  g.c.beginPath()
  g.c.moveTo(p0.x, p0.y)
  const mx = lerp(p0.x, p1.x, 0.5)
  g.c.quadraticCurveTo(mx, b0.y + b0.h * 0.95, lerp(p0.x, p1.x, kk), lerp(p0.y, p1.y, kk))
  g.c.stroke()
  g.c.setLineDash([])
  hand(g, a, p0.x, p0.y + g.S * 0.03, g.S * 0.03, p.ink)
  if (kk > 0.95) {
    txt(g.c, '✕', p1.x, p1.y, 'heavy', g.S * 0.05, p.red)
    hand(g, z, p1.x, p1.y - g.S * 0.045, g.S * 0.032, p.red)
  }
  hand(g, note, cx(b0), b0.y + b0.h * 0.95, g.S * 0.024, alpha(p.ink, 0.8), { maxW: b0.w })
  g.c.restore()
}
const dymoCard: CardFn = (g, box, d) => {
  const xs = items(d, 0)
  const s = Math.min(box.h / Math.max(1, xs.length) * 0.38, g.S * 0.04)
  xs.forEach((tx, i) => {
    const kk = grow(g, i * 0.22, 0.3)
    if (kk <= 0) return
    g.c.save()
    g.c.globalAlpha *= kk
    g.c.translate((1 - kk) * -g.S * 0.05, 0)
    dymo(g, tx, box.x + (hash(i + g.seed) * 0.1) * box.w, box.y + box.h * ((i + 0.5) / xs.length), s, rot(g, g.seed + i, 0.08))
    g.c.restore()
  })
}
const pricetag: CardFn = (g, box, d) => {
  const p = pal(g)
  const [price = '', note = ''] = d
  const h = Math.min(box.h * 0.8, box.w * 0.6)
  const w = h * 0.62
  const sw = Math.sin(g.t * 2.2 + g.seed) * 0.08 * clamp(g.lt)
  g.c.save()
  g.c.translate(cx(box), box.y + box.h * 0.08)
  line(g.c, 0, 0, 0, h * 0.1, p.ink, 2 * g.k)
  g.c.rotate(sw)
  g.c.shadowColor = 'rgba(40,25,10,0.3)'
  g.c.shadowBlur = 10 * g.k
  g.c.fillStyle = '#f7efdc'
  g.c.beginPath()
  g.c.moveTo(0, h * 0.1)
  g.c.lineTo(w / 2, h * 0.28)
  g.c.lineTo(w / 2, h)
  g.c.lineTo(-w / 2, h)
  g.c.lineTo(-w / 2, h * 0.28)
  g.c.closePath()
  g.c.fill()
  g.c.shadowColor = 'transparent'
  g.c.fillStyle = (PAPERS[paperAt(g)] ?? PAPERS.kraft)?.[0] as string
  g.c.beginPath()
  g.c.arc(0, h * 0.24, w * 0.07, 0, Math.PI * 2)
  g.c.fill()
  txt(g.c, countText(price, grow(g, 0.1, 0.8)), 0, h * 0.55, p.num, fitSize(g.c, price, p.num, h * 0.22, w * 0.86), p.red)
  hand(g, note, 0, h * 0.8, Math.min(w * 0.14, g.S * 0.03), p.ink, { maxW: w * 0.9 })
  g.c.restore()
}
const postage: CardFn = (g, box, d) => {
  const p = pal(g)
  const [val = '', small = ''] = d
  const w = Math.min(box.w * 0.7, box.h * 0.6)
  const h = w * 1.2
  const bb = { x: cx(box) - w / 2, y: cy(box) - h / 2, w, h }
  g.c.save()
  around(g.c, bb, 1, 1, rot(g, g.seed, 0.12))
  g.c.shadowColor = 'rgba(40,25,10,0.3)'
  g.c.shadowBlur = 10 * g.k
  g.c.fillStyle = '#fbfaf5'
  g.c.fillRect(bb.x, bb.y, bb.w, bb.h)
  g.c.shadowColor = 'transparent'
  const r = w * 0.03
  g.c.fillStyle = (PAPERS[paperAt(g)] ?? PAPERS.kraft)?.[0] as string
  for (let x = bb.x; x <= bb.x + w; x += r * 3) {
    g.c.beginPath()
    g.c.arc(x, bb.y, r, 0, Math.PI * 2)
    g.c.arc(x, bb.y + h, r, 0, Math.PI * 2)
    g.c.fill()
  }
  for (let y = bb.y; y <= bb.y + h; y += r * 3) {
    g.c.beginPath()
    g.c.arc(bb.x, y, r, 0, Math.PI * 2)
    g.c.arc(bb.x + w, y, r, 0, Math.PI * 2)
    g.c.fill()
  }
  const inner = inset(bb, w * 0.1)
  g.c.fillStyle = alpha(p.blue2, 0.85)
  g.c.fillRect(inner.x, inner.y, inner.w, inner.h)
  txt(g.c, val, cx(inner), cy(inner), p.num, fitSize(g.c, val, p.num, inner.h * 0.4, inner.w * 0.9), '#fbfaf5')
  txt(g.c, small || 'POST', cx(inner), inner.y + inner.h * 0.88, p.head, inner.h * 0.08, '#fbfaf5', { maxW: inner.w })
  // 邮戳
  g.c.globalAlpha *= 0.6 * grow(g, 0.4, 0.3)
  g.c.strokeStyle = p.ink
  g.c.lineWidth = 2 * g.k
  g.c.beginPath()
  g.c.arc(bb.x + w * 0.9, bb.y + h * 0.15, w * 0.24, 0, Math.PI * 2)
  g.c.stroke()
  for (let i = 0; i < 4; i += 1) {
    g.c.beginPath()
    for (let x = 0; x <= 10; x += 1) g.c.lineTo(bb.x + w * 0.5 + x * w * 0.08, bb.y + h * (0.06 + i * 0.05) + Math.sin(x) * 3 * g.k)
    g.c.stroke()
  }
  g.c.restore()
}
const paperpie: CardFn = (g, box, d) => {
  const p = pal(g)
  const [title = '', ...rest] = d
  const xs = rest.map(kv)
  const total = xs.reduce((s, [, v]) => s + numOf(v), 0) || 1
  const R = Math.min(box.w * 0.32, box.h * 0.38)
  const x0 = box.x + R * 1.15
  const y0 = box.y + box.h * 0.55
  hand(g, title, box.x, box.y + g.S * 0.03, Math.min(g.S * 0.04, box.h * 0.1), p.ink, { align: 'left', maxW: box.w })
  let a0 = -Math.PI / 2
  xs.forEach(([n, v], i) => {
    const a = (numOf(v) / total) * Math.PI * 2
    const kk = grow(g, i * 0.25, 0.4)
    if (kk > 0) {
      const mid = a0 + a / 2
      const off = (1 - Ez.back(kk)) * R * 0.6
      g.c.save()
      g.c.translate(Math.cos(mid) * (off + R * 0.04), Math.sin(mid) * (off + R * 0.04))
      g.c.shadowColor = 'rgba(40,25,10,0.3)'
      g.c.shadowBlur = 8 * g.k
      g.c.beginPath()
      g.c.moveTo(x0, y0)
      g.c.arc(x0, y0, R, a0, a0 + a)
      g.c.closePath()
      g.c.fillStyle = SCRAPS[(i + 2) % SCRAPS.length] as string
      g.c.fill()
      g.c.shadowColor = 'transparent'
      hand(g, `${n} ${v}`, x0 + Math.cos(mid) * R * 0.6, y0 + Math.sin(mid) * R * 0.6, Math.min(R * 0.16, g.S * 0.028), p.ink, { maxW: R })
      g.c.restore()
    }
    a0 += a
  })
}
const paperbar: CardFn = (g, box, d) => {
  const p = pal(g)
  const [title = '', ...rest] = d
  const xs = rest.map(kv)
  const max = Math.max(...xs.map(([, v]) => numOf(v)), 1)
  hand(g, title, box.x, box.y + g.S * 0.03, Math.min(g.S * 0.04, box.h * 0.1), p.ink, { align: 'left', maxW: box.w })
  const a = { x: box.x, y: box.y + g.S * 0.07, w: box.w, h: box.h - g.S * 0.13 }
  const gap = a.w / Math.max(1, xs.length)
  xs.forEach(([n, v], i) => {
    const kk = grow(g, i * 0.2, 0.5)
    const h = (a.h * numOf(v)) / max * kk
    const x = a.x + gap * i + gap * 0.18
    const bb = { x, y: a.y + a.h - h, w: gap * 0.64, h }
    g.c.save()
    g.c.shadowColor = 'rgba(40,25,10,0.3)'
    g.c.shadowBlur = 6 * g.k
    tornRect(g.c, bb, g.seed + i * 7, 4 * g.k)
    g.c.fillStyle = SCRAPS[(i + 2) % SCRAPS.length] as string
    g.c.fill()
    g.c.restore()
    if (kk > 0.3) tapeOn(g, cx(bb), bb.y, gap * 0.5, rot(g, i, 0.4))
    txt(g.c, countText(v, kk), cx(bb), bb.y - g.S * 0.03, p.num, Math.min(gap * 0.3, g.S * 0.04), p.red)
    hand(g, n, cx(bb), a.y + a.h + g.S * 0.03, Math.min(gap * 0.22, g.S * 0.026), p.ink, { maxW: gap })
  })
}
const notebook: CardFn = (g, box, d) => {
  const p = pal(g)
  const [title = '', ...rest] = d
  g.c.save()
  around(g.c, box, 1, 1, rot(g, g.seed, 0.04))
  g.c.shadowColor = 'rgba(40,25,10,0.3)'
  g.c.shadowBlur = 12 * g.k
  g.c.fillStyle = '#fdfcf6'
  g.c.fillRect(box.x, box.y, box.w, box.h)
  g.c.shadowColor = 'transparent'
  const lh = Math.min(box.h / (rest.length + 2.2), g.S * 0.07)
  for (let y = box.y + lh * 1.4; y < box.y + box.h; y += lh) line(g.c, box.x, y, box.x + box.w, y, alpha('#7aa7d8', 0.5), g.k, 'butt')
  line(g.c, box.x + box.w * 0.1, box.y, box.x + box.w * 0.1, box.y + box.h, alpha(p.red, 0.6), g.k * 1.5, 'butt')
  hand(g, title, box.x + box.w * 0.14, box.y + lh * 0.8, lh * 0.55, p.ink, { align: 'left', maxW: box.w * 0.82 })
  rest.forEach((it, i) => {
    const y = box.y + lh * (1.95 + i)
    const kk = grow(g, 0.2 + i * 0.3, 0.3)
    g.c.strokeStyle = p.ink
    g.c.lineWidth = 2 * g.k
    g.c.strokeRect(box.x + box.w * 0.14, y - lh * 0.22, lh * 0.38, lh * 0.38)
    if (kk > 0) {
      g.c.strokeStyle = p.red
      g.c.lineWidth = 4 * g.k
      g.c.beginPath()
      g.c.moveTo(box.x + box.w * 0.14 + lh * 0.05, y)
      g.c.lineTo(box.x + box.w * 0.14 + lh * 0.18, y + lh * 0.15 * kk)
      g.c.lineTo(box.x + box.w * 0.14 + lh * (0.18 + 0.3 * kk), y - lh * 0.3 * kk)
      g.c.stroke()
    }
    hand(g, it, box.x + box.w * 0.14 + lh * 0.6, y, lh * 0.48, kk >= 1 ? p.ink : alpha(p.ink, 0.6), { align: 'left', maxW: box.w * 0.74 })
  })
  g.c.restore()
}
const passnote: CardFn = (g, box, d) => {
  const p = pal(g)
  const xs = items(d, 0).map(kv)
  const n = Math.max(1, xs.length)
  xs.forEach(([who, sayRaw], i) => {
    const kk = grow(g, i * 0.6, 0.4)
    if (kk <= 0) return
    const say = sayRaw || who
    const right = i % 2 === 1
    const w = box.w * 0.62
    const h = box.h / n * 0.8
    const bb = { x: right ? box.x + box.w - w : box.x, y: box.y + (box.h / n) * i + (box.h / n - h) / 2, w, h }
    g.c.save()
    around(g.c, bb, lerp(0.6, 1, Ez.back(kk)), lerp(0.6, 1, Ez.back(kk)), rot(g, g.seed + i, 0.1))
    scrap(g, bb, right ? '#fbfaf5' : '#fff3c4', g.seed + i)
    // 折痕
    line(g.c, bb.x + bb.w * 0.5, bb.y, bb.x + bb.w * 0.5, bb.y + bb.h, 'rgba(0,0,0,0.06)', 2 * g.k, 'butt')
    hand(g, sayRaw ? who : '', bb.x + 14 * g.k, bb.y + 18 * g.k, g.S * 0.02, alpha(p.ink, 0.6), { align: 'left' })
    para(g.c, say, { x: bb.x + 16 * g.k, y: bb.y + h * 0.28, w: bb.w - 32 * g.k, h: bb.h }, p.hand, Math.min(h * 0.24, g.S * 0.034), right ? p.blue2 : p.ink, 2)
    g.c.restore()
  })
}
const magquote: CardFn = (g, box, d) => {
  const p = pal(g)
  const [q = '', src = ''] = d
  const chars = Array.from(q).slice(0, 24)
  const cols = Math.min(chars.length, Math.max(4, Math.ceil(Math.sqrt(chars.length * (box.w / box.h)))))
  const rows = Math.ceil(chars.length / cols)
  const cell = Math.min(box.w / cols, (box.h * 0.82) / rows)
  chars.forEach((ch, i) => {
    const kk = grow(g, i * 0.05, 0.25)
    if (kk <= 0) return
    const x = box.x + (box.w - cell * cols) / 2 + (i % cols) * cell + cell / 2
    const y = box.y + Math.floor(i / cols) * cell + cell / 2
    g.c.save()
    g.c.translate(x, y)
    g.c.rotate(rot(g, g.seed + i, 0.3))
    g.c.scale(Ez.back(kk), Ez.back(kk))
    const bg2 = SCRAPS[(i * 3 + g.seed) % SCRAPS.length] as string
    const dark = hash(i + g.seed) > 0.7
    g.c.fillStyle = dark ? p.ink : bg2
    g.c.fillRect(-cell * 0.44, -cell * 0.46, cell * 0.88, cell * 0.92)
    const fk = ['heavy', 'serif', 'anton', 'kuaile'][(i + g.seed) % 4] as string
    txt(g.c, ch, 0, cell * 0.02, fk, cell * 0.62, dark ? '#fbfaf5' : i % 5 === 0 ? p.red : p.ink)
    g.c.restore()
  })
  if (src) hand(g, `—— ${src}`, box.x + box.w, box.y + box.h - g.S * 0.02, g.S * 0.026, p.ink, { align: 'right', alpha: grow(g, chars.length * 0.05, 0.4) })
}
const versus: CardFn = (g, box, d) => {
  const p = pal(g)
  const [an, ad] = kv(d[0] ?? '')
  const [bn, bd] = kv(d[1] ?? '')
  const w = box.w * 0.47
  ;[[an, ad, 0], [bn, bd, 1]].forEach(([n, t, i]) => {
    const kk = grow(g, (i as number) * 0.35, 0.4)
    if (kk <= 0) return
    const bb = { x: box.x + (i as number) * (box.w - w), y: box.y + box.h * 0.06, w, h: box.h * 0.88 }
    g.c.save()
    around(g.c, bb, lerp(1.3, 1, Ez.back(kk)), lerp(1.3, 1, Ez.back(kk)), (i ? 1 : -1) * 0.04 * pal(g).tilt)
    g.c.globalAlpha *= clamp(kk * 3)
    const b0 = scrap(g, bb, (i ? SCRAPS[2] : SCRAPS[3]) as string, g.seed + (i as number) * 5)
    txt(g.c, n as string, cx(b0), b0.y + b0.h * 0.2, p.head, Math.min(b0.h * 0.16, g.S * 0.055), p.ink, { maxW: b0.w })
    para(g.c, t as string, { x: b0.x, y: b0.y + b0.h * 0.4, w: b0.w, h: b0.h }, p.hand, Math.min(b0.h * 0.11, g.S * 0.032), p.ink, 3, 'center')
    g.c.restore()
  })
  const kv2 = grow(g, 0.7, 0.35)
  if (kv2 > 0) {
    const r = g.S * 0.06
    g.c.save()
    g.c.translate(cx(box), cy(box))
    g.c.rotate(-0.2)
    g.c.scale(lerp(1.8, 1, Ez.out4(kv2)), lerp(1.8, 1, Ez.out4(kv2)))
    g.c.strokeStyle = p.red
    g.c.lineWidth = 4 * g.k
    g.c.beginPath()
    g.c.arc(0, 0, r, 0, Math.PI * 2)
    g.c.stroke()
    txt(g.c, 'VS', 0, 0, 'anton', r * 0.9, p.red)
    g.c.restore()
  }
}
const indexCard: CardFn = (g, box, d) => {
  const p = pal(g)
  const [title = '', ...rest] = d
  const h = Math.min(box.h, box.w * 0.62)
  const bb = { x: box.x, y: cy(box) - h / 2, w: box.w, h }
  g.c.save()
  around(g.c, bb, 1, 1, rot(g, g.seed, 0.05))
  g.c.shadowColor = 'rgba(40,25,10,0.3)'
  g.c.shadowBlur = 10 * g.k
  g.c.fillStyle = '#fdfdf8'
  g.c.fillRect(bb.x, bb.y, bb.w, bb.h)
  g.c.shadowColor = 'transparent'
  line(g.c, bb.x, bb.y + h * 0.2, bb.x + bb.w, bb.y + h * 0.2, alpha(p.red, 0.7), 2 * g.k, 'butt')
  const lh = (h * 0.75) / Math.max(1, rest.length)
  for (let i = 1; i <= rest.length; i += 1) line(g.c, bb.x, bb.y + h * 0.2 + lh * i, bb.x + bb.w, bb.y + h * 0.2 + lh * i, alpha('#7aa7d8', 0.5), g.k, 'butt')
  txt(g.c, title, bb.x + bb.w * 0.05, bb.y + h * 0.1, p.head, h * 0.1, p.ink, { align: 'left', maxW: bb.w * 0.9 })
  rest.forEach((it, i) => {
    const kk = grow(g, 0.2 + i * 0.25, 0.3)
    hand(g, `${String(i + 1).padStart(2, '0')}  ${it}`, bb.x + bb.w * 0.05, bb.y + h * 0.2 + lh * (i + 0.55), Math.min(lh * 0.5, g.S * 0.032), p.blue2, { align: 'left', alpha: kk, maxW: bb.w * 0.9 })
  })
  g.c.restore()
}
const stampsum: CardFn = (g, box, d) => {
  const p = pal(g)
  const xs = items(d, 0)
  const isOp = (s: string): boolean => /^[×x÷+\-−=≈＝*/]$/.test(s)
  const n = xs.length
  const cell = Math.min(box.w / Math.max(1, n), box.h * 0.6)
  xs.forEach((s, i) => {
    const kk = clamp((g.lt - i * 0.25) / 0.3)
    if (kk <= 0) return
    const x = box.x + (box.w - cell * n) / 2 + cell * (i + 0.5)
    const y = cy(box)
    const sc = kk < 0.6 ? lerp(1.8, 1, Ez.out4(kk / 0.6)) : 1
    g.c.save()
    g.c.translate(x, y)
    g.c.rotate(rot(g, g.seed + i, 0.25))
    g.c.scale(sc, sc)
    if (isOp(s)) txt(g.c, s, 0, 0, 'anton', cell * 0.6, p.ink)
    else {
      const last = i === n - 1
      g.c.strokeStyle = last ? p.red : p.blue2
      g.c.lineWidth = 3 * g.k
      g.c.strokeRect(-cell * 0.46, -cell * 0.36, cell * 0.92, cell * 0.72)
      txt(g.c, s, 0, 0, p.num, fitSize(g.c, s, p.num, cell * 0.36, cell * 0.84), last ? p.red : p.blue2)
    }
    g.c.restore()
  })
}
const scrapline: CardFn = (g, box, d) => {
  const p = pal(g)
  const xs = items(d, 0).map(kv)
  const n = Math.max(1, xs.length)
  const y = cy(box)
  g.c.strokeStyle = p.ink
  g.c.lineWidth = 3 * g.k
  g.c.setLineDash([12 * g.k, 8 * g.k])
  line(g.c, box.x, y, box.x + box.w * grow(g, 0, 1), y, p.ink, 3 * g.k, 'butt')
  g.c.setLineDash([])
  xs.forEach(([tm, ev], i) => {
    const kk = grow(g, 0.2 + i * 0.3, 0.35)
    if (kk <= 0) return
    const x = box.x + (box.w / n) * (i + 0.5)
    const up = i % 2 === 0
    const w = box.w / n * 0.9
    const h = box.h * 0.38
    const bb = { x: x - w / 2, y: up ? y - h - g.S * 0.02 : y + g.S * 0.02, w, h }
    g.c.save()
    around(g.c, bb, lerp(1.3, 1, Ez.back(kk)), lerp(1.3, 1, Ez.back(kk)), rot(g, g.seed + i, 0.12))
    const b0 = scrap(g, bb, SCRAPS[(i + 1) % SCRAPS.length] as string, g.seed + i)
    txt(g.c, tm, cx(b0), b0.y + b0.h * 0.22, p.num, Math.min(b0.h * 0.3, g.S * 0.04), p.red, { maxW: b0.w })
    para(g.c, ev, { x: b0.x, y: b0.y + b0.h * 0.45, w: b0.w, h: b0.h }, p.hand, Math.min(b0.h * 0.2, g.S * 0.026), p.ink, 2, 'center')
    g.c.restore()
    g.c.fillStyle = p.red
    g.c.beginPath()
    g.c.arc(x, y, 7 * g.k, 0, Math.PI * 2)
    g.c.fill()
  })
}

// ── 关键词摆法（20） ─────────────────────────────────────────────────

const inZone = (zone: Zone, draw: (p: number) => void): KwPlan => ({ boxes: [zone], draw })
function nearHost(g: G, w: number, h: number): Box | null {
  const hb = g.host
  if (!hb) return null
  const m = g.S * 0.02
  const c0: Box[] = [
    { x: hb.x + hb.w + m, y: hb.y + hb.h * 0.1, w, h }, { x: hb.x - w - m, y: hb.y + hb.h * 0.1, w, h },
    { x: hb.x + hb.w + m, y: hb.y + hb.h - h, w, h }, { x: hb.x - w - m, y: hb.y + hb.h - h, w, h },
    { x: cx(hb) - w / 2, y: hb.y + hb.h + m * 2.5, w, h }, { x: cx(hb) - w / 2, y: hb.y - h - m * 1.5, w, h }
  ]
  return c0.find((bb) => bb.x >= m && bb.y >= g.H * 0.05 && bb.x + bb.w <= g.W - m && bb.y + bb.h <= g.band.y - m) ?? null
}
const KW: Record<string, KwFn> = {
  ransom: (g, zone, ws) => inZone(zone, () => magquote(g, zone, [ws.join(''), ''])),
  dymo: (g, zone, ws) => inZone(zone, (k) => {
    const s = Math.min(zone.h * 0.2, g.S * 0.045)
    ws.forEach((w, i) => {
      const kk = clamp(k * 2 - i * 0.3)
      if (kk <= 0) return
      g.c.save()
      g.c.globalAlpha *= kk
      dymo(g, w, zone.x + zone.w * 0.05 + hash(i + 2) * zone.w * 0.2, zone.y + zone.h * ((i + 0.5) / ws.length), s, rot(g, i + g.seed, 0.1))
      g.c.restore()
    })
  }),
  sticky: (g, zone, ws) => inZone(zone, () => stickies(g, zone, ws)),
  tape: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    ws.forEach((w, i) => {
      const s = Math.min(zone.h / Math.max(1, ws.length) * 0.4, g.S * 0.05)
      const tw = measure(g.c, w, p.hand, s) + s * 1.5
      const kk = clamp(k * 2 - i * 0.3)
      const y = zone.y + zone.h * ((i + 0.5) / ws.length)
      const x = cx(zone) + (hash(i) - 0.5) * zone.w * 0.2
      g.c.save()
      g.c.beginPath()
      g.c.rect(x - tw / 2, y - s, tw * Ez.out3(kk), s * 2)
      g.c.clip()
      tape(g.c, x, y, tw, s * 1.6, rot(g, i, 0.1), alpha(pal(g).tape, 0.9))
      hand(g, w, x, y, s, p.ink)
      g.c.restore()
    })
  }),
  stamp: (g, zone, ws) => inZone(zone, () => rubber(g, zone, [ws[0] ?? '', ws[1] ?? ''])),
  circle: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    const text = ws.join(' ')
    const s = fitSize(g.c, text, p.head, Math.min(zone.h * 0.32, g.S * 0.08), zone.w * 0.7)
    txt(g.c, text, cx(zone), cy(zone), p.head, s, p.ink)
    const w = measure(g.c, text, p.head, s)
    g.c.strokeStyle = p.red
    g.c.lineWidth = 6 * g.k
    g.c.lineCap = 'round'
    g.c.beginPath()
    g.c.ellipse(cx(zone), cy(zone), w * 0.62, s * 0.95, -0.06, -0.4, -0.4 + Math.PI * 2.15 * Ez.out3(k))
    g.c.stroke()
  }),
  arrow: (g, zone, ws) => {
    const p = pal(g)
    const s = Math.min(g.S * 0.045, zone.h * 0.2)
    const text = ws.join(' ')
    const w = measure(g.c, text, p.hand, s) + s
    const bb = nearHost(g, w, s * 3) ?? { x: zone.x, y: zone.y, w, h: s * 3 }
    return {
      boxes: [bb],
      draw: (k) => {
        hand(g, text, cx(bb), bb.y + s * 0.7, s, p.red, { alpha: k })
        const hb = g.host
        if (!hb) return
        const tx = clamp(cx(bb), hb.x + hb.w * 0.1, hb.x + hb.w * 0.9)
        const ty = clamp(cy(bb), hb.y + hb.h * 0.1, hb.y + hb.h * 0.9)
        const kk = Ez.out3(clamp(k * 1.6 - 0.4))
        if (kk > 0) arrow(g.c, cx(bb), bb.y + s * 1.6, lerp(cx(bb), tx, kk * 0.8), lerp(bb.y + s * 1.6, ty, kk * 0.8), p.red, 4 * g.k, 16 * g.k)
      }
    }
  },
  note: (g, zone, ws) => {
    const p = pal(g)
    const s = Math.min(g.S * 0.034, zone.h * 0.14)
    const lines = ws.slice(0, 3)
    const w = Math.max(...lines.map((l) => measure(g.c, l, p.hand, s))) + s
    const bb = nearHost(g, w, s * 1.5 * lines.length) ?? { x: zone.x, y: zone.y, w, h: s * 1.5 * lines.length }
    return { boxes: [bb], draw: (k) => lines.forEach((l, i) => hand(g, l, bb.x, bb.y + s * (0.7 + i * 1.5), s, p.blue2, { align: 'left', alpha: clamp(k * 2 - i * 0.3), maxW: bb.w })) }
  },
  cutout: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    const text = ws.join('')
    const s = fitSize(g.c, text, p.head, Math.min(zone.h * 0.5, g.S * 0.13), zone.w * 0.85)
    const w = measure(g.c, text, p.head, s)
    g.c.save()
    around(g.c, zone, lerp(1.25, 1, Ez.back(k)), lerp(1.25, 1, Ez.back(k)), rot(g, g.seed, 0.08))
    g.c.globalAlpha *= clamp(k * 3)
    g.c.fillStyle = '#fbfaf5'
    tornRect(g.c, { x: cx(zone) - w / 2 - s * 0.3, y: cy(zone) - s * 0.65, w: w + s * 0.6, h: s * 1.3 }, g.seed, 8 * g.k)
    g.c.fill()
    txt(g.c, text, cx(zone), cy(zone), p.head, s, p.red)
    g.c.restore()
  }),
  tags: (g, zone, ws) => inZone(zone, (k) => {
    const n = ws.length
    ws.forEach((w, i) => {
      const kk = clamp(k * 2 - i * 0.25)
      if (kk <= 0) return
      const sub = { x: zone.x + (zone.w / n) * i, y: zone.y, w: zone.w / n, h: zone.h }
      g.c.save()
      g.c.globalAlpha *= kk
      pricetag({ ...g, lt: g.lt + 1, seed: g.seed + i }, sub, [w, ''])
      g.c.restore()
    })
  }),
  scatter: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    ws.forEach((w, i) => {
      const kk = clamp(k * 2 - i * 0.2)
      if (kk <= 0) return
      const s = Math.min(g.S * 0.04, zone.h * 0.14)
      const tw = measure(g.c, w, p.head, s) + s * 1.2
      const x = zone.x + tw / 2 + hash(i * 3.1 + g.seed) * Math.max(1, zone.w - tw)
      const y = zone.y + s + hash(i * 5.7 + g.seed) * Math.max(1, zone.h - s * 2)
      const bb = { x: x - tw / 2, y: y - s, w: tw, h: s * 2 }
      g.c.save()
      around(g.c, bb, lerp(1.4, 1, Ez.back(kk)), lerp(1.4, 1, Ez.back(kk)), rot(g, i * 9, 0.3))
      g.c.globalAlpha *= clamp(kk * 3)
      scrap(g, bb, SCRAPS[i % SCRAPS.length] as string, i)
      txt(g.c, w, x, y, p.head, s, p.ink)
      g.c.restore()
    })
  }),
  strip: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    const n = Math.max(1, ws.length)
    const h = Math.min(zone.h / n * 0.8, g.S * 0.08)
    ws.forEach((w, i) => {
      const kk = clamp(k * 2 - i * 0.3)
      if (kk <= 0) return
      const y = zone.y + (zone.h / n) * (i + 0.5)
      const bb = { x: zone.x, y: y - h / 2, w: zone.w * Ez.out3(kk), h }
      g.c.save()
      around(g.c, bb, 1, 1, rot(g, i + g.seed, 0.06))
      scrap(g, bb, '#fbfaf5', i + 30)
      txt(g.c, w, zone.x + zone.w * 0.06, y, p.head, h * 0.5, p.ink, { align: 'left', maxW: bb.w * 0.9 })
      g.c.restore()
    })
  }),
  cards: (g, zone, ws) => inZone(zone, () => cardfan(g, zone, ws.map((w, i) => `${w}:${'AKQJ'[i % 4]}`))),
  ticket: (g, zone, ws) => inZone(zone, () => ticket(g, zone, [ws[1] ?? '', ws[0] ?? '', ws[2] ?? ''])),
  postit: (g, zone, ws) => {
    const p = pal(g)
    const hb = g.host ?? zone
    const s = Math.min(hb.w * 0.42, g.S * 0.18)
    const bb = { x: hb.x + hb.w - s * 0.7, y: hb.y + hb.h - s * 0.75, w: s, h: s }
    const ok = bb.x + bb.w < g.W && bb.y + bb.h < g.band.y
    const bx = ok ? bb : { ...bb, x: hb.x - s * 0.3, y: hb.y - s * 0.3 }
    return {
      boxes: [bx],
      draw: (k) => {
        g.c.save()
        around(g.c, bx, lerp(1.4, 1, Ez.back(k)), lerp(1.4, 1, Ez.back(k)), 0.08)
        g.c.globalAlpha *= clamp(k * 3)
        g.c.shadowColor = 'rgba(0,0,0,0.3)'
        g.c.shadowBlur = 12 * g.k
        g.c.fillStyle = p.note
        g.c.fillRect(bx.x, bx.y, bx.w, bx.h)
        g.c.shadowColor = 'transparent'
        const { lines, size } = wrapLines(g.c, ws.join(' '), p.hand, s * 0.16, s * 0.84, 3)
        lines.forEach((ln, j) => hand(g, ln, cx(bx), cy(bx) + (j - (lines.length - 1) / 2) * size * 1.3, size))
        g.c.restore()
      }
    }
  },
  highlighter: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    const text = ws.join(' ')
    const s = fitSize(g.c, text, p.hand, Math.min(zone.h * 0.32, g.S * 0.07), zone.w * 0.9)
    const w = measure(g.c, text, p.hand, s)
    g.c.fillStyle = alpha(p.note, 0.85)
    g.c.fillRect(cx(zone) - w / 2 - s * 0.2, cy(zone) - s * 0.15, (w + s * 0.4) * Ez.out3(k), s * 0.6)
    hand(g, text, cx(zone), cy(zone), s, p.ink)
  }),
  washi: (g, zone, ws) => {
    const p = pal(g)
    const hb = g.host ?? zone
    const s = Math.min(g.S * 0.04, hb.h * 0.08)
    const text = ws.join(' ')
    const w = Math.min(measure(g.c, text, p.hand, s) + s * 2, hb.w * 1.1)
    const bb = { x: cx(hb) - w / 2, y: hb.y + hb.h + g.S * 0.04, w, h: s * 1.8 }
    const bx = bb.y + bb.h < g.band.y ? bb : { ...bb, y: hb.y - s * 2.4 }
    return {
      boxes: [bx],
      draw: (k) => {
        g.c.save()
        g.c.beginPath()
        g.c.rect(bx.x - 10, bx.y - s, bx.w * Ez.out3(k) + 20, bx.h + 2 * s)
        g.c.clip()
        tape(g.c, cx(bx), cy(bx), bx.w, bx.h, -0.02, alpha('#f2a7b5', 0.88))
        hand(g, text, cx(bx), cy(bx), s, p.ink, { maxW: bx.w * 0.92 })
        g.c.restore()
      }
    }
  },
  letters: (g, zone, ws) => inZone(zone, (k) => {
    const chars = Array.from(ws.join('')).slice(0, 12)
    const cell = Math.min(zone.w / Math.max(1, chars.length), zone.h * 0.6)
    const cols = ['#d8432f', '#2f5d9e', '#e9b730', '#3f8f5b', '#c77aa0']
    chars.forEach((ch, i) => {
      const kk = clamp(k * 2.5 - i * 0.12)
      if (kk <= 0) return
      const x = cx(zone) + (i - (chars.length - 1) / 2) * cell
      g.c.save()
      g.c.translate(x, cy(zone) - (1 - Ez.bounce(kk)) * g.S * 0.1)
      g.c.rotate(rot(g, i + g.seed, 0.3))
      g.c.shadowColor = 'rgba(0,0,0,0.3)'
      g.c.shadowBlur = 6 * g.k
      txt(g.c, ch, 0, 0, 'luckiest', cell * 0.85, cols[i % cols.length] as string, { stroke: '#ffffff', strokeW: cell * 0.06 })
      g.c.restore()
    })
  }),
  badge: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    const n = Math.max(1, ws.length)
    const r = Math.min(zone.w / n * 0.42, zone.h * 0.42)
    ws.forEach((w, i) => {
      const kk = clamp(k * 2 - i * 0.25)
      if (kk <= 0) return
      const x = zone.x + (zone.w / n) * (i + 0.5)
      g.c.save()
      g.c.translate(x, cy(zone))
      g.c.rotate(rot(g, i + g.seed, 0.4))
      g.c.scale(Ez.back(kk), Ez.back(kk))
      g.c.shadowColor = 'rgba(0,0,0,0.3)'
      g.c.shadowBlur = 8 * g.k
      g.c.fillStyle = '#ffffff'
      g.c.beginPath()
      g.c.arc(0, 0, r, 0, Math.PI * 2)
      g.c.fill()
      g.c.shadowColor = 'transparent'
      g.c.fillStyle = [p.red, p.blue2, '#e9b730', '#3f8f5b'][i % 4] as string
      g.c.beginPath()
      g.c.arc(0, 0, r * 0.86, 0, Math.PI * 2)
      g.c.fill()
      txt(g.c, w, 0, 0, p.head, fitSize(g.c, w, p.head, r * 0.42, r * 1.5), '#ffffff')
      g.c.restore()
    })
  }),
  torn: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    const text = ws.join(' ')
    const s = fitSize(g.c, text, p.head, Math.min(zone.h * 0.4, g.S * 0.1), zone.w * 0.8)
    const w = measure(g.c, text, p.head, s) + s
    const bb = { x: cx(zone) - w / 2, y: cy(zone) - s * 0.8, w, h: s * 1.6 }
    // 从中间撕开：两半分开再合上
    const gap = (1 - Ez.out3(k)) * s
    ;[0, 1].forEach((half) => {
      g.c.save()
      g.c.beginPath()
      g.c.rect(half ? cx(bb) : bb.x - 10, bb.y - 20, bb.w / 2 + 10, bb.h + 40)
      g.c.clip()
      g.c.translate(half ? gap : -gap, 0)
      g.c.fillStyle = p.ink
      tornRect(g.c, bb, g.seed + 3, 6 * g.k)
      g.c.fill()
      txt(g.c, text, cx(bb), cy(bb), p.head, s, '#fbfaf5')
      g.c.restore()
    })
  })
}

// ── 动画（20） ───────────────────────────────────────────────────────

const A: Record<string, AnimFn> = {
  slap: (c, b0, p, _S, sd) => {
    const s = lerp(1.28, 1, Ez.back(p))
    c.globalAlpha *= clamp(p * 4)
    around(c, b0, s, s, (1 - Ez.out3(p)) * (hash(sd) > 0.5 ? -0.14 : 0.14))
    return 1
  },
  peel: (c, b0, p) => {
    const q = Ez.out3(p)
    c.beginPath()
    c.moveTo(b0.x - 20, b0.y - 20)
    c.lineTo(b0.x - 20 + (b0.w + b0.h + 60) * q, b0.y - 20)
    c.lineTo(b0.x - 20, b0.y - 20 + (b0.w + b0.h + 60) * q)
    c.closePath()
    c.clip()
    return 1
  },
  tapeon: (c, b0, p, S) => {
    c.globalAlpha *= clamp(p * 3)
    c.translate(0, -(1 - Ez.out3(p)) * S * 0.03)
    if (p < 1) tape(c, cx(b0), b0.y, b0.w * 0.4, S * 0.03, -0.05, `rgba(240,226,180,${(0.9 * (1 - p)).toFixed(2)})`)
    return 1
  },
  flutter: (c, b0, p, S, sd) => {
    const q = Ez.out3(p)
    c.globalAlpha *= clamp(p * 2)
    c.translate(Math.sin(p * 9 + sd) * (1 - q) * S * 0.04, -(1 - q) * S * 0.15)
    around(c, b0, 1, 1, Math.sin(p * 7) * (1 - q) * 0.3)
    return 1
  },
  press: (c, b0, p) => {
    const s = p < 0.6 ? lerp(1.8, 1, Ez.out4(p / 0.6)) : 1 + Math.sin((p - 0.6) * 30) * (1 - p) * 0.02
    c.globalAlpha *= clamp(p * 3)
    around(c, b0, s, s)
    return 1
  },
  cutin: (c, b0, p) => {
    c.beginPath()
    const w = b0.w * Ez.io3(p)
    for (let i = 0; i <= 12; i += 1) c.lineTo(b0.x + (w * i) / 12, b0.y + (i % 2 ? 0 : 10) - 10)
    c.lineTo(b0.x + w, b0.y + b0.h + 10)
    c.lineTo(b0.x, b0.y + b0.h + 10)
    c.closePath()
    c.clip()
    return 1
  },
  pageflip: (c, b0, p) => {
    const q = Ez.io3(p)
    c.translate(b0.x, 0)
    c.scale(Math.max(0.02, q), 1)
    c.translate(-b0.x, 0)
    c.globalAlpha *= clamp(p * 2)
    return 1
  },
  slidepaper: (c, b0, p) => {
    c.beginPath()
    c.rect(b0.x - 20, b0.y - 20, b0.w + 40, b0.h + 40)
    c.clip()
    c.translate(0, (1 - Ez.out4(p)) * b0.h * 1.1)
    return 1
  },
  pindrop: (c, b0, p, S) => {
    c.globalAlpha *= clamp(p * 3)
    c.translate(0, -(1 - Ez.bounce(p)) * S * 0.08)
    if (p > 0.3) {
      c.fillStyle = '#d8432f'
      c.beginPath()
      c.arc(cx(b0), b0.y + 6, 8, 0, Math.PI * 2)
      c.fill()
    }
    return 1
  },
  unfold: (c, b0, p) => {
    const q = Ez.out3(p)
    around(c, b0, 1, Math.max(0.02, q), 0, cx(b0), b0.y)
    c.globalAlpha *= clamp(p * 2)
    if (q < 1) c.filter = `brightness(${(0.8 + 0.2 * q).toFixed(2)})`
    return 1
  },
  crumple: (c, b0, p, _S, sd) => {
    const q = Ez.out3(p)
    const s = lerp(0.3, 1, q)
    around(c, b0, s * (1 + Math.sin(sd) * (1 - q) * 0.2), s, (1 - q) * 0.6)
    c.globalAlpha *= clamp(p * 2)
    return 1
  },
  shuffle: (c, b0, p, S, sd) => {
    c.globalAlpha *= clamp(p * 3)
    c.translate((hash(sd) - 0.5) * (1 - Ez.out3(p)) * S * 0.3, -(1 - Ez.out3(p)) * S * 0.08)
    around(c, b0, 1, 1, (hash(sd + 1) - 0.5) * (1 - Ez.out3(p)) * 0.8)
    return 1
  },
  tear: (c, b0, p) => {
    const q = Ez.out3(p)
    c.beginPath()
    const y = b0.y + b0.h * (1 - q) - 10
    for (let i = 0; i <= 14; i += 1) c.lineTo(b0.x - 10 + ((b0.w + 20) * i) / 14, y + (hash(i) - 0.5) * 16)
    c.lineTo(b0.x + b0.w + 10, b0.y + b0.h + 20)
    c.lineTo(b0.x - 10, b0.y + b0.h + 20)
    c.closePath()
    c.clip()
    return 1
  },
  scribble: (c, b0, p) => {
    c.beginPath()
    c.rect(b0.x - 10, b0.y - 10, (b0.w + 20) * Ez.io3(p), b0.h + 20)
    c.clip()
    return p
  },
  stack: (c, _b0, p, S) => {
    c.globalAlpha *= clamp(p * 3)
    c.translate(-(1 - Ez.out3(p)) * S * 0.02, -(1 - Ez.out3(p)) * S * 0.05)
    return p
  },
  toss: (c, b0, p, S, sd) => {
    const q = Ez.out3(p)
    c.globalAlpha *= clamp(p * 3)
    c.translate((1 - q) * S * 0.4 * (hash(sd) > 0.5 ? 1 : -1), (1 - q) * S * 0.1)
    around(c, b0, 1, 1, (1 - q) * 2.4)
    return 1
  },
  stopmo: (c, _b0, p, S) => {
    const f = Math.min(3, Math.floor(p * 4))
    c.globalAlpha *= f === 0 ? 0 : 1
    c.translate(0, (3 - f) * S * 0.02)
    return 1
  },
  sticker: (c, b0, p) => {
    const q = Ez.out3(p)
    around(c, b0, lerp(1.15, 1, q), lerp(0.85, 1, q))
    c.globalAlpha *= clamp(p * 3)
    return 1
  },
  wobble: (c, b0, p) => {
    c.globalAlpha *= clamp(p * 3)
    around(c, b0, 1, 1, Math.sin(p * 16) * (1 - p) * 0.15, cx(b0), b0.y + b0.h)
    return 1
  },
  drop: (c, _b0, p, S) => {
    c.globalAlpha *= clamp(p * 3)
    c.translate(0, -(1 - Ez.bounce(p)) * S * 0.12)
    return 1
  }
}

// ── 素材窗、章节页 ───────────────────────────────────────────────────

function material(g: G, box: Box, pict: Pict | null, caption: string): void {
  const p = pal(g)
  g.c.save()
  around(g.c, box, 1, 1, rot(g, g.seed, 0.05))
  const inner = inset(box, 14 * g.k)
  g.c.save()
  g.c.shadowColor = `rgba(40,25,10,${(0.4 * p.shadow).toFixed(3)})`
  g.c.shadowBlur = 16 * g.k
  g.c.shadowOffsetY = 8 * g.k
  g.c.fillStyle = '#fbfaf5'
  g.c.fillRect(box.x, box.y, box.w, box.h)
  g.c.restore()
  const pic = { ...inner, h: inner.h - (caption ? g.S * 0.05 : 0) }
  g.c.save()
  g.c.beginPath()
  g.c.rect(pic.x, pic.y, pic.w, pic.h)
  g.c.clip()
  if (pict) {
    const s = Math.max(pic.w / pict.iw, pic.h / pict.ih) * (1 + 0.05 * clamp(g.lt / Math.max(1, g.span)))
    g.c.drawImage(pict.img, cx(pic) - (pict.iw * s) / 2, cy(pic) - (pict.ih * s) / 2, pict.iw * s, pict.ih * s)
  } else {
    g.c.fillStyle = '#3a3530'
    g.c.fillRect(pic.x, pic.y, pic.w, pic.h)
  }
  g.c.restore()
  if (caption) hand(g, caption, cx(box), pic.y + pic.h + g.S * 0.028, g.S * 0.03, p.ink, { maxW: box.w * 0.9 })
  tapeOn(g, box.x + 8 * g.k, box.y + 4 * g.k, Math.min(box.w * 0.25, 120 * g.k), -0.6)
  tapeOn(g, box.x + box.w - 8 * g.k, box.y + 4 * g.k, Math.min(box.w * 0.25, 120 * g.k), 0.6)
  g.c.restore()
}
function chapter(g: G, d: string[]): void {
  const p = pal(g)
  const [no = '', title = '', sub = ''] = d
  bg(g)
  const tall = g.H >= g.W * 1.5
  const yy = tall ? g.H * 0.34 : g.H * 0.42
  const k = (dl: number): number => clamp((g.lt - dl) / 0.4)
  if (no) {
    g.c.save()
    g.c.globalAlpha *= clamp(k(0) * 3)
    rubber({ ...g, lt: g.lt }, { x: g.W * 0.5 - g.S * 0.12, y: yy - g.S * 0.32, w: g.S * 0.24, h: g.S * 0.24 }, [no, sub || 'CHAPTER'])
    g.c.restore()
  }
  const box = { x: g.W * 0.1, y: yy - g.S * 0.04, w: g.W * 0.8, h: g.S * 0.2 }
  if (k(0.25) > 0) magquote({ ...g, lt: g.lt - 0.25 }, box, [title, ''])
  if (sub) dymo(g, sub, g.W / 2 - measure(g.c, sub, 'heavy', g.S * 0.028) / 2, yy + g.S * 0.22, g.S * 0.028)
  void p
}

export const COLLAGE: StyleMod = {
  number: 11,
  params: P,
  palette: (v) => palette(v) as unknown as Record<string, string | number | boolean>,
  sub: { font: 'heavy', color: '#1f1b17', stroke: '#f7f2e6' },
  specs: SPECS,
  bg,
  hostPath,
  hostBefore,
  hostAfter,
  furniture,
  persistent: false,
  anims: A,
  kws: KW,
  cards: { clipping, calendar, stickies, rubber, cardfan, polaroid, ticket, receipt, envelope, mapscrap, dymo: dymoCard, pricetag, postage, paperpie, paperbar, notebook, passnote, magquote, versus, index: indexCard, stampsum, scrapline },
  material,
  chapter,
  morphFx,
  fillKw: 'torn',
  thumbPlan: '0 L f01\n0.1 C clipping 今日要闻/一年只发十个视频/去年收入超过二十九万美元'
}
