/**
 * 风格12「手绘剪辑台」：整片像发生在一个手绘的剪辑软件里。
 * 主画面装在监视器里（真实时间码 + REC），旁边是素材箱、检查器、图层、曲线编辑器、分镜格这些面板（一直在，像软件界面）；
 * 时间线面板挂的是这条片子真实的编排：每一步一块镜头块，关键词那一刀插一面小旗写着它挂的词，播放头走过刀口时剪刀跳一下；
 * 场记板形状的吉祥物负责举牌、指东西。
 * 画法：暖米色点阵手账纸，墨黑抖动线（固定种子、按定格频率换形），偏移实色阴影，糖果色色块加斜线排线。
 */
import { alpha, around, arrow, clamp, countText, cx, cy, Ez, fitSize, hash, inset, items, kv, lerp, line, measure, numOf, para, parsePlan, roundPath, txt, wobblyLine, wobblyRect, wrapLines, type Box, type Ctx, type LSpec, type Row, type Zone } from './fxE10HalfKit'
import type { AnimFn, CardFn, Env, G, HostState, KwFn, KwPlan, Pict, StyleMod } from './fxE10hTypes'
import { boolParam, numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'
import { effectFontOptions } from './effectFonts'

const fonts = effectFontOptions()
const col = (key: string, label: string, def: string): MotionParamDef => ({ key, label, type: 'color', group: 'look', default: def })
const P: MotionParamDef[] = [
  col('paper', '手账纸底色', '#f4ecd8'), col('ink', '墨线颜色', '#232020'), col('panel', '面板底色', '#fffaf0'),
  col('red', '番茄红', '#e4553e'), col('yellow', '芥末黄', '#f3b23c'), col('mint', '薄荷绿', '#7dc9a7'), col('sky', '天蓝', '#86bfe8'), col('lilac', '淡紫', '#b7a3e3'),
  { key: 'headFont', label: '标题字体', type: 'select', group: 'look', default: 'kuaile', options: fonts.map(([value, label]) => ({ value, label })) },
  { key: 'handFont', label: '手写字体', type: 'select', group: 'look', default: 'marker', options: fonts.map(([value, label]) => ({ value, label })) },
  { key: 'numFont', label: '数字字体', type: 'select', group: 'look', default: 'poppins', options: fonts.map(([value, label]) => ({ value, label })) },
  { key: 'dots', label: '点阵强度', type: 'range', group: 'look', default: 1, min: 0, max: 3, step: 0.05 },
  { key: 'boil', label: '抖线幅度', type: 'range', group: 'look', default: 1, min: 0, max: 3, step: 0.05 },
  { key: 'boilFps', label: '抖线换形频率', type: 'range', group: 'anim', default: 8, min: 0, max: 24, step: 1, unit: '次/秒' },
  { key: 'offset', label: '偏移阴影距离', type: 'range', group: 'look', default: 1, min: 0, max: 3, step: 0.05 },
  { key: 'hatch', label: '色块斜线排线', type: 'toggle', group: 'look', default: true },
  { key: 'panels', label: '空面板也显示（剪辑软件界面）', type: 'toggle', group: 'look', default: true }
]
type Pal = { paper: string; ink: string; panel: string; red: string; yellow: string; mint: string; sky: string; lilac: string; head: string; hand: string; num: string; dots: number; boil: number; boilFps: number; offset: number; hatch: boolean; panels: boolean }
function palette(v: MotionValues): Pal {
  const s = (k: string, d: string): string => strParam(v, k, d) || d
  return {
    paper: s('paper', '#f4ecd8'), ink: s('ink', '#232020'), panel: s('panel', '#fffaf0'), red: s('red', '#e4553e'), yellow: s('yellow', '#f3b23c'), mint: s('mint', '#7dc9a7'), sky: s('sky', '#86bfe8'), lilac: s('lilac', '#b7a3e3'),
    head: s('headFont', 'kuaile'), hand: s('handFont', 'marker'), num: s('numFont', 'poppins'), dots: numParam(v, 'dots', 1), boil: numParam(v, 'boil', 1), boilFps: numParam(v, 'boilFps', 8), offset: numParam(v, 'offset', 1), hatch: boolParam(v, 'hatch', true), panels: boolParam(v, 'panels', true)
  }
}
const pal = (e: Env): Pal => e.p as unknown as Pal
const candy = (p: Pal, i: number): string => [p.red, p.yellow, p.mint, p.sky, p.lilac][((i % 5) + 5) % 5] as string

// ── 版式：监视器 + 面板 ───────────────────────────────────────────────

const b = (m: number, c: number, ml: number, cl: number) => ({ b: [m, c, ml, cl] as [number, number, number, number] })
const o = (m: number, c: number, d: number) => ({ c: [m, c, d] as [number, number, number] })
const S_ = (id: string, host: LSpec['host'], shape: string, zones: LSpec['zones']): LSpec => ({ id, host, shape, zones })
const SPECS: LSpec[] = [
  S_('f01', b(0.01, 0.02, 0.6, 0.96), 'monitor', [[0.64, 0.02, 0.35, 0.96, 'bin']]),
  S_('f02', b(0.12, 0.01, 0.76, 0.66), 'monitor', [[0.02, 0.71, 0.96, 0.28, 'timeline']]),
  S_('f03', b(0.36, 0.02, 0.63, 0.96), 'monitor', [[0.01, 0.02, 0.32, 0.96, 'inspector']]),
  S_('f04', b(0.01, 0.02, 0.52, 0.66), 'monitor', [[0.56, 0.02, 0.43, 0.96, 'storyboard'], [0.01, 0.72, 0.52, 0.26, 'timeline']]),
  S_('f05', b(0.51, 0.04, 0.48, 0.62), 'monitor', [[0.01, 0.04, 0.48, 0.62, 'source'], [0.01, 0.72, 0.98, 0.26, 'timeline']]),
  S_('f06', b(0.01, 0.02, 0.62, 0.96), 'monitor', [[0.66, 0.02, 0.33, 0.96, 'layers']]),
  S_('f07', b(0.16, 0.01, 0.68, 0.56), 'monitor', [[0.02, 0.62, 0.96, 0.37, 'curve']]),
  S_('f08', b(0.4, 0.02, 0.59, 0.96), 'monitor', [[0.01, 0.02, 0.36, 0.96, 'canvas']]),
  S_('f09', b(0.01, 0.02, 0.56, 0.96), 'monitor', [[0.6, 0.06, 0.39, 0.88, 'export']]),
  S_('f10', b(0.02, 0.01, 0.96, 0.56), 'monitor', [[0.02, 0.61, 0.47, 0.38, 'panel'], [0.51, 0.61, 0.47, 0.38, 'panel']]),
  S_('f11', b(0.2, 0.02, 0.6, 0.96), 'monitor', [[0.01, 0.02, 0.16, 0.96, 'tools'], [0.83, 0.02, 0.16, 0.96, 'tools']]),
  S_('f12', b(0.01, 0.02, 0.6, 0.96), 'monitor', [[0.64, 0.02, 0.35, 0.96, 'wheels']]),
  S_('f13', b(0.45, 0.02, 0.54, 0.62), 'monitor', [[0.01, 0.02, 0.41, 0.62, 'notes'], [0.01, 0.68, 0.98, 0.3, 'timeline']]),
  S_('f14', b(0.01, 0.32, 0.5, 0.66), 'monitor', [[0.54, 0.02, 0.45, 0.96, 'notes'], [0.01, 0.02, 0.5, 0.26, 'panel']]),
  S_('f15', b(0.01, 0.02, 0.58, 0.96), 'monitor', [[0.62, 0.02, 0.37, 0.96, 'keys']]),
  S_('f16', b(0.38, 0.02, 0.61, 0.96), 'monitor', [[0.01, 0.02, 0.34, 0.96, 'markers']]),
  S_('f17', b(0.01, 0.02, 0.6, 0.96), 'monitor', [[0.64, 0.02, 0.35, 0.96, 'wave']]),
  S_('f18', b(0.01, 0.02, 0.6, 0.96), 'monitor', [[0.64, 0.02, 0.35, 0.44, 'tip'], [0.64, 0.5, 0.35, 0.48, 'progress']]),
  S_('f19', b(0.14, 0.01, 0.72, 0.56), 'monitor', [[0.02, 0.62, 0.31, 0.37, 'shot'], [0.345, 0.62, 0.31, 0.37, 'shot'], [0.67, 0.62, 0.31, 0.37, 'shot']]),
  S_('f20', b(0.4, 0.02, 0.59, 0.96), 'monitor', [[0.01, 0.02, 0.36, 0.96, 'nodes']]),
  S_('f21', b(0.01, 0.02, 0.6, 0.96), 'monitor', [[0.64, 0.02, 0.35, 0.96, 'histo']]),
  S_('f22', b(0, 0, 1, 0.7), 'monitor', [[0.02, 0.74, 0.96, 0.25, 'timeline']]),
  S_('w01', o(0.9, 0.18, 0.28), 'marker', [[0.01, 0.02, 0.76, 0.96, 'canvas']]),
  S_('w02', o(0.1, 0.18, 0.28), 'marker', [[0.23, 0.02, 0.76, 0.96, 'canvas']]),
  S_('w03', b(0.76, 0.02, 0.23, 0.34), 'pip', [[0.01, 0.02, 0.72, 0.6, 'canvas'], [0.01, 0.66, 0.98, 0.32, 'timeline']]),
  S_('w04', b(0.01, 0.62, 0.23, 0.36), 'pip', [[0.27, 0.02, 0.72, 0.96, 'bin']]),
  S_('w05', b(0.78, 0.04, 0.21, 0.5), 'pip', [[0.01, 0.02, 0.74, 0.96, 'storyboard']]),
  S_('w06', b(0.01, 0.04, 0.21, 0.5), 'pip', [[0.25, 0.02, 0.74, 0.96, 'curve']]),
  S_('w07', b(0.38, 0.01, 0.24, 0.36), 'pip', [[0.01, 0.42, 0.485, 0.57, 'panel'], [0.505, 0.42, 0.485, 0.57, 'panel']]),
  S_('w08', o(0.88, 0.74, 0.26), 'marker', [[0.01, 0.02, 0.74, 0.96, 'notes']]),
  S_('w09', b(0.01, 0.04, 0.14, 0.62), 'pip', [[0.18, 0.02, 0.26, 0.96, 'panel'], [0.455, 0.02, 0.26, 0.96, 'panel'], [0.73, 0.02, 0.26, 0.96, 'panel']]),
  S_('w10', b(0.78, 0.02, 0.21, 0.34), 'pip', [[0.01, 0.02, 0.74, 0.6, 'notes'], [0.01, 0.66, 0.98, 0.32, 'timeline']]),
  S_('w11', b(0.01, 0.62, 0.22, 0.36), 'pip', [[0.26, 0.06, 0.73, 0.9, 'export']]),
  S_('w12', b(0.38, 0.64, 0.24, 0.34), 'pip', [[0.02, 0.02, 0.96, 0.58, 'canvas']]),
  S_('w13', b(0.6, 0.14, 0.38, 0.56), 'pip', [[0.01, 0.02, 0.56, 0.96, 'wheels']]),
  S_('w14', b(0.01, 0.02, 0.22, 0.34), 'pip', [[0.26, 0.02, 0.73, 0.6, 'nodes'], [0.26, 0.66, 0.73, 0.32, 'progress']]),
  S_('w15', b(0.8, 0.58, 0.18, 0.4), 'clapper', [[0.01, 0.02, 0.76, 0.96, 'canvas']]),
  S_('w16', b(0.01, 0.24, 0.18, 0.42), 'pip', [[0.22, 0.02, 0.38, 0.47, 'panel'], [0.61, 0.02, 0.38, 0.47, 'panel'], [0.22, 0.51, 0.38, 0.47, 'panel'], [0.61, 0.51, 0.38, 0.47, 'panel']]),
  S_('w17', b(0.78, 0.02, 0.21, 0.34), 'pip', [[0.01, 0.02, 0.74, 0.6, 'storyboard'], [0.01, 0.66, 0.74, 0.32, 'markers']]),
  S_('w18', o(0.11, 0.76, 0.26), 'mascot', [[0.26, 0.02, 0.73, 0.96, 'canvas']]),
  S_('w19', b(0.82, 0.02, 0.17, 0.5), 'pip', [[0.01, 0.02, 0.78, 0.7, 'panel'], [0.01, 0.76, 0.98, 0.22, 'timeline']]),
  S_('w20', b(0.78, 0.3, 0.21, 0.4), 'pip', [[0.01, 0.02, 0.74, 0.96, 'layers']]),
  S_('w21', o(0.95, 0.86, 0.15), 'marker', [[0.01, 0.02, 0.86, 0.96, 'canvas']]),
  S_('w22', o(0.12, 0.5, 0.32), 'marker', [[0.28, 0.02, 0.71, 0.47, 'panel'], [0.28, 0.51, 0.71, 0.47, 'panel']]),
  S_('mg', null, 'monitor', [[0.02, 0.02, 0.96, 0.96, 'canvas']]),
  S_('mg2', null, 'monitor', [[0.01, 0.02, 0.485, 0.96, 'panel'], [0.505, 0.02, 0.485, 0.96, 'panel']]),
  S_('mg3', null, 'monitor', [[0.01, 0.02, 0.98, 0.66, 'canvas'], [0.01, 0.72, 0.98, 0.26, 'timeline']])
]
const PANEL_NAME: Record<string, string> = {
  bin: '素材箱', timeline: '时间线', inspector: '检查器', storyboard: '分镜', source: '源监视器', layers: '图层', curve: '曲线编辑器', canvas: '画布', export: '导出',
  panel: '面板', tools: '工具', wheels: '调色', notes: '便签板', keys: '快捷键', markers: '标记', wave: '音频波形', tip: '提示', progress: '渲染', shot: '镜头', nodes: '节点', histo: '直方图', below: '面板'
}

// ── 线条小工具 ───────────────────────────────────────────────────────

/** 抖线的种子：按「定格频率」每秒换几次形（0 = 不抖） */
const boilSeed = (e: Env, base: number): number => {
  const p = pal(e)
  return base + (p.boilFps > 0 ? Math.floor(e.t * p.boilFps) % 3 : 0) * 17
}
function inkBox(e: Env, bb: Box, fill: string | null, seed: number, lw = 3): void {
  const p = pal(e)
  const { c, k } = e
  const off = 8 * k * p.offset
  if (fill && off > 0) {
    wobblyRect(c, { ...bb, x: bb.x + off, y: bb.y + off }, boilSeed(e, seed + 7), 1.6 * k * p.boil)
    c.fillStyle = p.ink
    c.fill()
  }
  wobblyRect(c, bb, boilSeed(e, seed), 1.6 * k * p.boil)
  if (fill) {
    c.fillStyle = fill
    c.fill()
  }
  c.lineWidth = lw * k
  c.strokeStyle = p.ink
  c.lineJoin = 'round'
  c.stroke()
}
function hatch(e: Env, bb: Box, color: string): void {
  if (!pal(e).hatch) return
  const { c, k } = e
  c.save()
  c.beginPath()
  c.rect(bb.x, bb.y, bb.w, bb.h)
  c.clip()
  c.strokeStyle = alpha(color === '#ffffff' ? '#000000' : '#000000', 0.12)
  c.lineWidth = 2 * k
  for (let x = bb.x - bb.h; x < bb.x + bb.w; x += 12 * k) {
    c.beginPath()
    c.moveTo(x, bb.y + bb.h)
    c.lineTo(x + bb.h, bb.y)
    c.stroke()
  }
  c.restore()
}
const hand = (e: Env, s: string, x: number, y: number, size: number, color?: string, o2: { align?: CanvasTextAlign; maxW?: number; alpha?: number } = {}): number =>
  txt(e.c, s, x, y, pal(e).hand, size, color ?? pal(e).ink, o2)
const grow = (g: G, d: number, dur: number): number => Ez.out3(clamp((g.lt - d) / dur))
/** 场记板吉祥物：场记板身子 + 一双眼睛 + 两只手（可以举牌） */
function mascot(e: Env, x: number, y: number, s: number, wave = 0, sign?: string): void {
  const p = pal(e)
  const { c, k } = e
  c.save()
  c.translate(x, y)
  const body = { x: -s * 0.5, y: -s * 0.4, w: s, h: s * 0.8 }
  inkBox(e, body, '#2b2b2b', 91, 3)
  // 板头斜纹
  const top = { x: -s * 0.5, y: -s * 0.62, w: s, h: s * 0.2 }
  c.save()
  c.translate(top.x, top.y + top.h)
  c.rotate(-0.18 - Math.max(0, Math.sin(e.t * 3)) * 0.1 * wave)
  c.translate(-top.x, -(top.y + top.h))
  inkBox(e, top, '#ffffff', 92, 3)
  for (let i = 0; i < 5; i += 1) {
    c.fillStyle = '#2b2b2b'
    c.beginPath()
    c.moveTo(top.x + (s / 5) * i, top.y + top.h)
    c.lineTo(top.x + (s / 5) * i + s * 0.1, top.y)
    c.lineTo(top.x + (s / 5) * i + s * 0.2, top.y)
    c.lineTo(top.x + (s / 5) * i + s * 0.1, top.y + top.h)
    c.fill()
  }
  c.restore()
  // 眼睛
  const blink = (Math.floor(e.t * 1.3) % 4 === 0 && (e.t * 1.3) % 1 < 0.12) ? 0.1 : 1
  for (const ex of [-0.18, 0.18]) {
    c.fillStyle = '#ffffff'
    c.beginPath()
    c.ellipse(ex * s, -s * 0.08, s * 0.11, s * 0.13 * blink, 0, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = p.ink
    c.beginPath()
    c.arc(ex * s + s * 0.02, -s * 0.06, s * 0.05 * blink, 0, Math.PI * 2)
    c.fill()
  }
  c.strokeStyle = '#ffffff'
  c.lineWidth = 3 * k
  c.beginPath()
  c.arc(0, s * 0.1, s * 0.1, 0.2, Math.PI - 0.2)
  c.stroke()
  // 手
  c.strokeStyle = p.ink
  c.lineWidth = 4 * k
  const lift = sign ? 1 : Math.sin(e.t * 4) * wave
  c.beginPath()
  c.moveTo(-s * 0.5, s * 0.05)
  c.quadraticCurveTo(-s * 0.8, -s * 0.1 - lift * s * 0.2, -s * 0.7, -s * (sign ? 0.75 : 0.3))
  c.moveTo(s * 0.5, s * 0.05)
  c.quadraticCurveTo(s * 0.8, -s * 0.1, s * 0.7, -s * (sign ? 0.75 : 0.25))
  c.stroke()
  if (sign) {
    const sw = Math.min(s * 2.4, measure(c, sign, p.head, s * 0.3) + s * 0.6)
    const bb = { x: -sw / 2, y: -s * 1.35, w: sw, h: s * 0.6 }
    line(c, 0, bb.y + bb.h, 0, -s * 0.62, p.ink, 4 * k)
    inkBox(e, bb, p.yellow, 93, 3)
    txt(c, sign, 0, cy(bb), p.head, Math.min(s * 0.3, (bb.w / sign.length) * 0.9), p.ink, { maxW: bb.w * 0.9 })
  }
  c.restore()
}

// ── 背景 ─────────────────────────────────────────────────────────────

const bgCache = new Map<string, HTMLCanvasElement>()
function bg(e: Env): void {
  const p = pal(e)
  const key = `${e.W}x${e.H}|${p.paper}|${p.ink}|${p.dots}`
  let cv = bgCache.get(key)
  if (!cv) {
    cv = document.createElement('canvas')
    cv.width = e.W
    cv.height = e.H
    const g = cv.getContext('2d') as Ctx
    g.fillStyle = p.paper
    g.fillRect(0, 0, e.W, e.H)
    const st = e.S * 0.036
    g.fillStyle = alpha(p.ink, 0.16 * Math.min(2, p.dots))
    for (let y = st / 2; y < e.H; y += st) for (let x = st / 2; x < e.W; x += st) {
      g.beginPath()
      g.arc(x, y, 1.6 * e.k, 0, Math.PI * 2)
      g.fill()
    }
    if (bgCache.size > 12) bgCache.clear()
    bgCache.set(key, cv)
  }
  e.c.drawImage(cv, 0, 0)
  // 软件菜单栏
  const { c, W, H, k } = e
  const mh = H * 0.045
  c.fillStyle = alpha(p.ink, 0.06)
  c.fillRect(0, 0, W, mh)
  wobblyLine(c, 0, mh, W, mh, boilSeed(e, 3), 1.2 * k * p.boil)
  c.strokeStyle = p.ink
  c.lineWidth = 2 * k
  c.stroke()
  const brand = strParam(e.v, 'brand', '') || '剪辑台'
  ;[brand, '文件', '编辑', '剪辑', '标记', '窗口'].forEach((m, i) => hand(e, m, e.S * 0.03 + i * e.S * 0.09, mh / 2, mh * 0.42, i ? alpha(p.ink, 0.65) : p.red, { align: 'left' }))
  ;[p.red, p.yellow, p.mint].forEach((cc, i) => {
    c.fillStyle = cc
    c.beginPath()
    c.arc(W - e.S * 0.03 - i * mh * 0.6, mh / 2, mh * 0.17, 0, Math.PI * 2)
    c.fill()
  })
}

// ── 主画面：监视器 / 画中画 / 马克笔圈 / 场记板 / 吉祥物抱着 ─────────

function hostPath(c: Ctx, hs: HostState): void {
  roundPath(c, hs.box, hs.radii)
}
function hostBefore(e: Env, hs: HostState): void {
  const p = pal(e)
  const { c, k } = e
  const b0 = hs.box
  c.save()
  c.globalAlpha *= hs.alpha
  const round = ['marker', 'mascot'].includes(hs.shape) && hs.morph >= 1
  const pad = (hs.shape === 'monitor' ? 10 : 6) * k
  if (round) {
    c.fillStyle = p.ink
    c.beginPath()
    c.arc(cx(b0) + 8 * k * p.offset, cy(b0) + 8 * k * p.offset, Math.min(b0.w, b0.h) / 2 + pad, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = p.panel
    c.beginPath()
    c.arc(cx(b0), cy(b0), Math.min(b0.w, b0.h) / 2 + pad, 0, Math.PI * 2)
    c.fill()
  } else if (hs.shape === 'clapper' && hs.morph >= 1) {
    inkBox(e, { x: b0.x - pad, y: b0.y - b0.h * 0.28, w: b0.w + pad * 2, h: b0.h * 1.28 + pad }, '#2b2b2b', 61, 3)
  } else {
    const top = hs.shape === 'monitor' || hs.shape === 'pip' ? Math.min(b0.h * 0.09, 34 * k) : 0
    inkBox(e, { x: b0.x - pad, y: b0.y - pad - top, w: b0.w + pad * 2, h: b0.h + pad * 2 + top }, hs.shape === 'monitor' ? '#3a3734' : p.panel, 63, 3.5)
  }
  c.restore()
}
function timecode(t: number): string {
  const f = Math.floor((t % 1) * 30)
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}:${String(f).padStart(2, '0')}`
}
function hostAfter(e: Env, hs: HostState): void {
  const p = pal(e)
  const { c, k } = e
  const b0 = hs.box
  c.save()
  c.globalAlpha *= hs.alpha
  if (['marker', 'mascot'].includes(hs.shape) && hs.morph >= 1) {
    // 马克笔圈两圈
    c.strokeStyle = p.red
    c.lineWidth = 5 * k
    c.lineCap = 'round'
    for (let i = 0; i < 2; i += 1) {
      c.beginPath()
      c.ellipse(cx(b0), cy(b0), b0.w / 2 + 12 * k + i * 5 * k, b0.h / 2 + 10 * k + i * 4 * k, -0.1 + i * 0.15, -0.3, Math.PI * 1.85)
      c.stroke()
    }
    if (hs.shape === 'mascot') mascot(e, b0.x + b0.w * 0.95, b0.y + b0.h * 0.9, Math.min(b0.w * 0.42, 90 * k), 1)
  } else if (hs.shape === 'clapper' && hs.morph >= 1) {
    const top = { x: b0.x - 6 * k, y: b0.y - b0.h * 0.28, w: b0.w + 12 * k, h: b0.h * 0.16 }
    c.save()
    c.translate(top.x, top.y + top.h)
    c.rotate(-0.12 * (1 + Math.max(0, Math.sin(e.t * 2.5))))
    c.translate(-top.x, -(top.y + top.h))
    inkBox(e, top, '#ffffff', 64, 3)
    for (let i = 0; i < 6; i += 1) {
      c.fillStyle = '#2b2b2b'
      c.fillRect(top.x + (top.w / 6) * i + top.w / 24, top.y + 2, top.w / 12, top.h - 4)
    }
    c.restore()
    hand(e, `TAKE ${Math.floor(e.t / 6) + 1}`, cx(b0), b0.y - b0.h * 0.06, b0.h * 0.08, '#ffffff')
  } else {
    wobblyRect(c, b0, boilSeed(e, 65), 1.4 * k * p.boil)
    c.strokeStyle = p.ink
    c.lineWidth = 3 * k
    c.stroke()
    if (hs.shape === 'monitor' || hs.shape === 'pip') {
      const top = Math.min(b0.h * 0.09, 34 * k)
      const y = b0.y - top / 2 - 6 * k
      c.fillStyle = p.red
      c.beginPath()
      c.arc(b0.x + top * 0.6, y, top * 0.22 * (0.75 + 0.25 * Math.sin(e.t * 5)), 0, Math.PI * 2)
      c.fill()
      hand(e, hs.shape === 'monitor' ? 'REC  节目' : 'REC', b0.x + top * 1.1, y, top * 0.55, '#fffaf0', { align: 'left' })
      hand(e, timecode(e.t), b0.x + b0.w - top * 0.4, y, top * 0.55, '#fffaf0', { align: 'right' })
    }
  }
  c.restore()
}

// ── 面板（一直在） ───────────────────────────────────────────────────

const planCache = new Map<string, Row[]>()
function rowsOf(e: Env): Row[] {
  const plan = strParam(e.v, 'plan', '')
  let r = planCache.get(plan)
  if (!r) {
    r = parsePlan(plan)
    if (planCache.size > 20) planCache.clear()
    planCache.set(plan, r)
  }
  return r
}
/** 时间线面板：这条片子的真实编排，播放头在中间，前后各看 6 秒；关键词那一刀插小旗 */
function timelineTrack(g: G, bb: Box): void {
  const p = pal(g)
  const { c, k } = g
  const rows = rowsOf(g).filter((r) => r.op !== 'L')
  const span = 12
  const x0 = bb.x + bb.w * 0.08
  const w = bb.w * 0.9
  const toX = (t: number): number => x0 + ((t - g.t + span / 2) / span) * w
  const lanes = [bb.y + bb.h * 0.42, bb.y + bb.h * 0.72]
  hand(g, 'V1', bb.x + bb.w * 0.04, lanes[0] as number, bb.h * 0.14, alpha(p.ink, 0.6))
  hand(g, 'A1', bb.x + bb.w * 0.04, lanes[1] as number, bb.h * 0.14, alpha(p.ink, 0.6))
  c.save()
  c.beginPath()
  c.rect(x0, bb.y, w, bb.h)
  c.clip()
  // 刻度
  for (let s = Math.floor(g.t - span / 2); s <= g.t + span / 2; s += 1) {
    const x = toX(s)
    line(c, x, bb.y + bb.h * 0.12, x, bb.y + bb.h * (s % 5 === 0 ? 0.24 : 0.18), alpha(p.ink, 0.5), 1.5 * k, 'butt')
  }
  // 镜头块
  const list = rows.length ? rows : Array.from({ length: 8 }, (_, i) => ({ t: i * 3, op: 'C' } as Row))
  list.forEach((r, i) => {
    const next = list[i + 1]?.t ?? r.t + 3
    const a = toX(r.t)
    const z = toX(next)
    if (z < x0 - 10 || a > x0 + w + 10) return
    const blk = { x: a + 2, y: (lanes[0] as number) - bb.h * 0.13, w: Math.max(4, z - a - 4), h: bb.h * 0.26 }
    inkBox(g, blk, candy(p, i), 300 + i, 2)
  })
  // 波形
  c.strokeStyle = alpha(p.ink, 0.7)
  c.lineWidth = 1.5 * k
  c.beginPath()
  for (let x = x0; x < x0 + w; x += 3 * k) {
    const tt = g.t - span / 2 + ((x - x0) / w) * span
    const amp = (0.3 + 0.7 * Math.abs(Math.sin(tt * 3.1) * Math.sin(tt * 1.7 + 1))) * bb.h * 0.1
    c.moveTo(x, (lanes[1] as number) - amp)
    c.lineTo(x, (lanes[1] as number) + amp)
  }
  c.stroke()
  // 小旗
  rows.filter((r) => r.op === 'K' || r.op === 'C').forEach((r) => {
    const x = toX(r.t)
    if (x < x0 || x > x0 + w) return
    const top = bb.y + bb.h * 0.06
    line(c, x, top, x, (lanes[0] as number) + bb.h * 0.13, p.red, 2 * k, 'butt')
    const word = (r.data[0] ?? r.kind).slice(0, 6)
    const s = bb.h * 0.11
    const fw = measure(c, word, p.hand, s) + s * 0.8
    c.fillStyle = p.red
    c.beginPath()
    c.moveTo(x, top)
    c.lineTo(x + fw, top)
    c.lineTo(x + fw - s * 0.4, top + s * 0.75)
    c.lineTo(x + fw, top + s * 1.5)
    c.lineTo(x, top + s * 1.5)
    c.closePath()
    c.fill()
    hand(g, word, x + s * 0.3, top + s * 0.75, s, '#fffaf0', { align: 'left' })
  })
  c.restore()
  // 播放头 + 剪刀：播放头刚走过一刀时剪刀跳一下
  const ph = x0 + w / 2
  line(c, ph, bb.y + bb.h * 0.05, ph, bb.y + bb.h * 0.95, p.red, 3 * k, 'butt')
  const justCut = rows.some((r) => g.t - r.t >= 0 && g.t - r.t < 0.35)
  const jump = justCut ? Math.sin(clamp((g.t - (rows.filter((r) => r.t <= g.t).slice(-1)[0]?.t ?? 0)) / 0.35) * Math.PI) * bb.h * 0.12 : 0
  txt(c, '✂', ph, bb.y + bb.h * 0.05 - jump, 'heavy', bb.h * 0.2, p.ink)
}
function furniture(g: G, zone: Zone, active: boolean): Box {
  const p = pal(g)
  if (!active && !p.panels && zone.furn !== 'timeline') return zone
  if (g.lt === 99) {
    // 常驻那一遍：面板外壳 + 标题栏
    const name = PANEL_NAME[zone.furn] ?? '面板'
    const th = Math.min(zone.h * 0.12, 34 * g.k)
    inkBox(g, zone, p.panel, 200 + Math.round(zone.x), 3)
    g.c.fillStyle = alpha(p.ink, 0.08)
    g.c.fillRect(zone.x + 3, zone.y + 3, zone.w - 6, th)
    hand(g, name, zone.x + th * 0.4, zone.y + th * 0.55, th * 0.55, p.ink, { align: 'left' })
    ;[0, 1].forEach((i) => {
      g.c.fillStyle = alpha(p.ink, 0.35)
      g.c.beginPath()
      g.c.arc(zone.x + zone.w - th * (0.5 + i * 0.6), zone.y + th * 0.55, th * 0.13, 0, Math.PI * 2)
      g.c.fill()
    })
    if (zone.furn === 'timeline') timelineTrack(g, { x: zone.x, y: zone.y + th, w: zone.w, h: zone.h - th })
    else if (!active && zone.furn !== 'below') {
      // 空面板里的占位（像软件里的空列表）
      for (let i = 0; i < 4; i += 1) {
        g.c.fillStyle = alpha(p.ink, 0.07)
        g.c.fillRect(zone.x + th * 0.4, zone.y + th * (1.6 + i * 0.9), (zone.w - th * 0.8) * (0.9 - (i % 2) * 0.3), th * 0.4)
      }
    }
    return zone
  }
  const th = Math.min(zone.h * 0.12, 34 * g.k)
  if (zone.furn === 'timeline') return { x: zone.x, y: zone.y + th, w: zone.w, h: zone.h - th }
  // 元素那一遍：盖住占位，返回面板内框
  const inner = inset({ x: zone.x, y: zone.y + th, w: zone.w, h: zone.h - th }, 10 * g.k)
  g.c.fillStyle = p.panel
  g.c.fillRect(inner.x - 4, inner.y - 4, inner.w + 8, inner.h + 8)
  return inner
}

// ── 演示卡（21） ─────────────────────────────────────────────────────

const timeline: CardFn = (g, box, d) => {
  const p = pal(g)
  const ws = items(d, 0)
  const lane = { x: box.x, y: box.y + box.h * 0.45, w: box.w, h: box.h * 0.3 }
  const n = Math.max(1, ws.length)
  const kk = grow(g, 0, 1)
  ws.forEach((w, i) => {
    const a = lane.x + (lane.w / n) * i
    const blk = { x: a + 3, y: lane.y, w: lane.w / n - 6, h: lane.h }
    if (i / n > kk) return
    inkBox(g, blk, candy(p, i), 400 + i, 2.5)
    hatch(g, blk, candy(p, i))
    const s = Math.min(box.h * 0.1, g.S * 0.03)
    const fx = a + 2
    line(g.c, fx, box.y + box.h * 0.08, fx, lane.y + lane.h, p.red, 2.5 * g.k, 'butt')
    const fw = measure(g.c, w, p.hand, s) + s
    g.c.fillStyle = p.red
    g.c.fillRect(fx, box.y + box.h * 0.08, fw, s * 1.6)
    hand(g, w, fx + s * 0.5, box.y + box.h * 0.08 + s * 0.8, s, '#fffaf0', { align: 'left' })
  })
  const ph = box.x + box.w * kk
  line(g.c, ph, box.y, ph, box.y + box.h, p.red, 3 * g.k, 'butt')
  txt(g.c, '✂', ph, lane.y + lane.h + box.h * 0.12, 'heavy', box.h * 0.12, p.ink)
}
const clapper: CardFn = (g, box, d) => {
  const p = pal(g)
  const [scene = '', take = '', note = ''] = d
  const w = Math.min(box.w * 0.9, box.h * 1.3)
  const h = w * 0.7
  const bb = { x: cx(box) - w / 2, y: box.y + box.h - h, w, h: h * 0.8 }
  const snap = clamp(g.lt / 0.35)
  inkBox(g, bb, '#2b2b2b', 500, 3)
  const top = { x: bb.x, y: bb.y - h * 0.2, w, h: h * 0.18 }
  g.c.save()
  g.c.translate(top.x, top.y + top.h)
  g.c.rotate(-0.5 * (1 - Ez.bounce(snap)))
  g.c.translate(-top.x, -(top.y + top.h))
  inkBox(g, top, '#ffffff', 501, 3)
  for (let i = 0; i < 6; i += 1) {
    g.c.fillStyle = '#2b2b2b'
    g.c.fillRect(top.x + (w / 6) * i + w / 24, top.y + 3, w / 12, top.h - 6)
  }
  g.c.restore()
  const s = bb.h * 0.15
  hand(g, '场次', bb.x + bb.w * 0.06, bb.y + bb.h * 0.22, s * 0.7, '#cfc8bb', { align: 'left' })
  hand(g, scene, bb.x + bb.w * 0.06, bb.y + bb.h * 0.42, s * 1.3, '#fffaf0', { align: 'left', maxW: bb.w * 0.45 })
  hand(g, '镜头', bb.x + bb.w * 0.55, bb.y + bb.h * 0.22, s * 0.7, '#cfc8bb', { align: 'left' })
  hand(g, take, bb.x + bb.w * 0.55, bb.y + bb.h * 0.42, s * 1.3, p.yellow, { align: 'left', maxW: bb.w * 0.4 })
  line(g.c, bb.x, bb.y + bb.h * 0.6, bb.x + bb.w, bb.y + bb.h * 0.6, '#fffaf0', 2 * g.k, 'butt')
  hand(g, note, cx(bb), bb.y + bb.h * 0.8, s * 0.85, '#fffaf0', { maxW: bb.w * 0.9, alpha: grow(g, 0.4, 0.4) })
}
const monitor: CardFn = (g, box, d) => {
  const p = pal(g)
  const [title = '', note = ''] = d
  const bb = { x: box.x, y: box.y + box.h * 0.04, w: box.w, h: box.h * 0.78 }
  inkBox(g, bb, '#3a3734', 510, 3)
  const scr = inset(bb, 10 * g.k)
  g.c.fillStyle = '#1e1c1b'
  g.c.fillRect(scr.x, scr.y, scr.w, scr.h)
  txt(g.c, title, cx(scr), cy(scr), p.head, fitSize(g.c, title, p.head, scr.h * 0.3, scr.w * 0.9), p.yellow, { alpha: grow(g, 0.1, 0.4) })
  line(g.c, cx(bb), bb.y + bb.h, cx(bb), box.y + box.h * 0.9, p.ink, 6 * g.k)
  line(g.c, cx(bb) - box.w * 0.15, box.y + box.h * 0.92, cx(bb) + box.w * 0.15, box.y + box.h * 0.92, p.ink, 6 * g.k)
  if (note) hand(g, note, cx(box), box.y + box.h * 0.98, Math.min(g.S * 0.026, box.h * 0.06), p.ink, { maxW: box.w })
}
const curve: CardFn = (g, box, d) => {
  const p = pal(g)
  const [title = ''] = d
  const vals = (d[1] ?? '').split(/[,，]/).map(numOf)
  const labs = (d[2] ?? '').split(/[,，]/)
  hand(g, title, box.x, box.y + g.S * 0.022, Math.min(g.S * 0.034, box.h * 0.1), p.ink, { align: 'left', maxW: box.w })
  if (vals.length < 2) return
  const a = { x: box.x + box.w * 0.05, y: box.y + box.h * 0.18, w: box.w * 0.9, h: box.h * 0.62 }
  for (let i = 0; i <= 4; i += 1) line(g.c, a.x, a.y + (a.h * i) / 4, a.x + a.w, a.y + (a.h * i) / 4, alpha(p.ink, 0.12), g.k, 'butt')
  const mx = Math.max(...vals)
  const pt = (i: number): [number, number] => [a.x + (a.w * i) / (vals.length - 1), a.y + a.h - ((vals[i] as number) / (mx || 1)) * a.h]
  const kk = grow(g, 0.1, 1.2)
  g.c.save()
  g.c.beginPath()
  g.c.rect(a.x - 10, a.y - 20, (a.w + 20) * kk, a.h + 40)
  g.c.clip()
  g.c.beginPath()
  vals.forEach((_, i) => {
    const [x, y] = pt(i)
    if (!i) g.c.moveTo(x, y)
    else {
      const [px, py] = pt(i - 1)
      g.c.bezierCurveTo((px + x) / 2, py, (px + x) / 2, y, x, y)
    }
  })
  g.c.strokeStyle = p.red
  g.c.lineWidth = 5 * g.k
  g.c.stroke()
  vals.forEach((_, i) => {
    const [x, y] = pt(i)
    g.c.save()
    g.c.translate(x, y)
    g.c.rotate(Math.PI / 4)
    g.c.fillStyle = p.yellow
    g.c.fillRect(-7 * g.k, -7 * g.k, 14 * g.k, 14 * g.k)
    g.c.strokeStyle = p.ink
    g.c.lineWidth = 2 * g.k
    g.c.strokeRect(-7 * g.k, -7 * g.k, 14 * g.k, 14 * g.k)
    g.c.restore()
    if (labs[i]) hand(g, (labs[i] as string).trim(), x, a.y + a.h + g.S * 0.025, g.S * 0.022, alpha(p.ink, 0.7))
  })
  g.c.restore()
}
const bin: CardFn = (g, box, d) => {
  const p = pal(g)
  const [title = '', ...files] = d
  hand(g, title, box.x, box.y + g.S * 0.022, Math.min(g.S * 0.032, box.h * 0.1), p.ink, { align: 'left', maxW: box.w })
  const rh = Math.min((box.h * 0.8) / Math.max(1, files.length), g.S * 0.075)
  files.forEach((f, i) => {
    const kk = grow(g, 0.15 + i * 0.18, 0.3)
    if (kk <= 0) return
    const y = box.y + box.h * 0.15 + rh * i
    const thumb = { x: box.x, y: y + rh * 0.1, w: rh * 1.3, h: rh * 0.8 }
    g.c.save()
    g.c.globalAlpha *= kk
    g.c.translate((1 - kk) * g.S * 0.04, 0)
    inkBox(g, thumb, candy(p, i + 1), 520 + i, 2)
    txt(g.c, '▶', cx(thumb), cy(thumb), 'heavy', rh * 0.3, p.ink)
    hand(g, f, thumb.x + thumb.w + rh * 0.3, cy(thumb), rh * 0.36, p.ink, { align: 'left', maxW: box.w - thumb.w - rh * 0.4 })
    g.c.restore()
  })
}
const inspector: CardFn = (g, box, d) => {
  const p = pal(g)
  const [title = '', ...rows] = d
  hand(g, title, box.x, box.y + g.S * 0.022, Math.min(g.S * 0.032, box.h * 0.1), p.ink, { align: 'left', maxW: box.w })
  const rh = Math.min((box.h * 0.82) / Math.max(1, rows.length), g.S * 0.11)
  rows.forEach((r, i) => {
    const [n = '', cur = '0', mx = '100'] = r.replace(/：/g, ':').split(':')
    const y = box.y + box.h * 0.16 + rh * i
    const kk = grow(g, 0.2 + i * 0.25, 0.8)
    const frac = clamp(numOf(cur) / Math.max(1e-6, numOf(mx))) * kk
    hand(g, n, box.x, y + rh * 0.25, rh * 0.26, p.ink, { align: 'left', maxW: box.w * 0.6 })
    hand(g, countText(cur, kk), box.x + box.w, y + rh * 0.25, rh * 0.26, p.red, { align: 'right' })
    const tr = { x: box.x, y: y + rh * 0.5, w: box.w, h: rh * 0.16 }
    inkBox(g, tr, alpha(p.ink, 0.08), 530 + i, 2)
    if (frac > 0.01) inkBox(g, { ...tr, w: tr.w * frac }, candy(p, i), 540 + i, 2)
    g.c.fillStyle = '#ffffff'
    g.c.beginPath()
    g.c.arc(tr.x + tr.w * frac, tr.y + tr.h / 2, rh * 0.14, 0, Math.PI * 2)
    g.c.fill()
    g.c.strokeStyle = p.ink
    g.c.lineWidth = 2.5 * g.k
    g.c.stroke()
  })
}
const wheels: CardFn = (g, box, d) => {
  const p = pal(g)
  const xs = items(d, 0).map(kv).slice(0, 3)
  const n = Math.max(1, xs.length)
  const r = Math.min(box.w / n * 0.4, box.h * 0.32)
  const total = xs.reduce((s, [, v]) => s + numOf(v), 0) || 1
  xs.forEach(([name, v], i) => {
    const x = box.x + (box.w / n) * (i + 0.5)
    const y = box.y + box.h * 0.45
    const grd = g.c.createConicGradient(0, x, y)
    ;['#ff6b6b', '#ffd93d', '#6bcB77', '#4d96ff', '#c77dff', '#ff6b6b'].forEach((cc, j) => grd.addColorStop(j / 5, cc))
    g.c.fillStyle = grd
    g.c.beginPath()
    g.c.arc(x, y, r, 0, Math.PI * 2)
    g.c.fill()
    g.c.strokeStyle = p.ink
    g.c.lineWidth = 3 * g.k
    g.c.stroke()
    const kk = grow(g, i * 0.2, 0.8)
    const a = -Math.PI / 2 + (numOf(v) / total) * Math.PI * 2 * kk
    g.c.fillStyle = '#ffffff'
    g.c.beginPath()
    g.c.arc(x + Math.cos(a) * r * 0.7, y + Math.sin(a) * r * 0.7, r * 0.12, 0, Math.PI * 2)
    g.c.fill()
    g.c.stroke()
    hand(g, name, x, y + r * 1.35, Math.min(r * 0.3, g.S * 0.03), p.ink, { maxW: box.w / n })
    hand(g, `${Math.round((numOf(v) / total) * 100 * kk)}%`, x, y + r * 1.75, Math.min(r * 0.32, g.S * 0.032), p.red)
  })
}
const wave: CardFn = (g, box, d) => {
  const p = pal(g)
  const [val = '', note = ''] = d
  const y = box.y + box.h * 0.6
  g.c.strokeStyle = p.ink
  g.c.lineWidth = 2 * g.k
  g.c.beginPath()
  for (let x = box.x; x < box.x + box.w; x += 4 * g.k) {
    const tt = (x - box.x) / box.w
    const amp = (0.2 + 0.8 * Math.abs(Math.sin(tt * 17 + g.t * 2) * Math.sin(tt * 5))) * box.h * 0.2
    g.c.moveTo(x, y - amp)
    g.c.lineTo(x, y + amp)
  }
  g.c.stroke()
  const mx = box.x + box.w * grow(g, 0, 0.8) * 0.6
  line(g.c, mx, box.y + box.h * 0.2, mx, box.y + box.h * 0.95, p.red, 3 * g.k, 'butt')
  const s = Math.min(box.h * 0.24, g.S * 0.09)
  const bb = { x: mx + 8 * g.k, y: box.y + box.h * 0.05, w: measure(g.c, val, p.num, s) + s * 0.6, h: s * 1.3 }
  inkBox(g, bb, p.yellow, 550, 2.5)
  txt(g.c, countText(val, grow(g, 0.2, 0.8)), cx(bb), cy(bb), p.num, s, p.ink)
  hand(g, note, cx(box), box.y + box.h * 0.97, Math.min(g.S * 0.026, box.h * 0.07), p.ink, { maxW: box.w })
}
const scissor: CardFn = (g, box, d) => {
  const p = pal(g)
  const [an, ad] = kv(d[0] ?? '')
  const [bn, bd] = kv(d[1] ?? '')
  const cut = grow(g, 0.2, 0.6)
  const gap = cut * box.w * 0.06
  const w = (box.w - gap) / 2
  ;[[an, ad, 0], [bn, bd, 1]].forEach(([n, t, i]) => {
    const bb = { x: box.x + (i as number) * (w + gap), y: box.y + box.h * 0.2, w, h: box.h * 0.6 }
    inkBox(g, bb, i ? p.mint : p.sky, 560 + (i as number), 3)
    hatch(g, bb, '#ffffff')
    hand(g, n as string, cx(bb), bb.y + bb.h * 0.3, Math.min(bb.h * 0.16, g.S * 0.045), p.ink, { maxW: bb.w * 0.9 })
    para(g.c, t as string, { x: bb.x + 10 * g.k, y: bb.y + bb.h * 0.5, w: bb.w - 20 * g.k, h: bb.h }, pal(g).hand, Math.min(bb.h * 0.11, g.S * 0.028), p.ink, 2, 'center')
  })
  txt(g.c, '✂', box.x + w + gap / 2, box.y + box.h * (0.1 + 0.8 * cut), 'heavy', g.S * 0.06, p.red)
  g.c.setLineDash([8 * g.k, 6 * g.k])
  line(g.c, box.x + w + gap / 2, box.y + box.h * 0.12, box.x + w + gap / 2, box.y + box.h * (0.12 + 0.76 * cut), p.red, 2 * g.k, 'butt')
  g.c.setLineDash([])
}
const render: CardFn = (g, box, d) => {
  const p = pal(g)
  const [title = '', pct = '100', note = ''] = d
  const frac = clamp(numOf(pct) / 100) * grow(g, 0.1, 1.5)
  const narrow = box.w < g.S * 0.32
  hand(g, title, box.x, box.y + box.h * 0.2, Math.min(box.h * 0.16, g.S * 0.04), p.ink, { align: 'left', maxW: narrow ? box.w : box.w * 0.66 })
  const tr = { x: box.x, y: box.y + box.h * 0.42, w: box.w, h: Math.min(box.h * 0.22, g.S * 0.06) }
  inkBox(g, tr, '#ffffff', 570, 3)
  if (frac > 0.01) {
    const fb = { ...tr, w: tr.w * frac }
    inkBox(g, fb, p.mint, 571, 3)
    hatch(g, fb, p.mint)
  }
  const ps = Math.min(box.h * 0.16, g.S * 0.04)
  hand(g, `${Math.round(frac * 100)}%`, narrow ? box.x : box.x + box.w, narrow ? box.y + box.h * 0.42 + Math.min(box.h * 0.22, g.S * 0.06) + ps : box.y + box.h * 0.2, ps, p.red, { align: narrow ? 'left' : 'right' })
  hand(g, note, box.x, box.y + box.h * 0.82, Math.min(box.h * 0.12, g.S * 0.028), alpha(p.ink, 0.7), { align: 'left', maxW: box.w })
}
const storyboard: CardFn = (g, box, d) => {
  const p = pal(g)
  const xs = items(d, 0).map(kv).slice(0, 4)
  const n = Math.max(1, xs.length)
  const horiz = box.w > box.h * 1.1
  const cw = horiz ? box.w / n : box.w
  const ch = horiz ? box.h : box.h / n
  xs.forEach(([cap, note], i) => {
    const kk = grow(g, i * 0.3, 0.35)
    if (kk <= 0) return
    const cell = horiz ? { x: box.x + cw * i, y: box.y, w: cw, h: ch } : { x: box.x, y: box.y + ch * i, w: cw, h: ch }
    const frame = { x: cell.x + 6 * g.k, y: cell.y + 6 * g.k, w: cell.w - 12 * g.k, h: (cell.h - 12 * g.k) * 0.66 }
    g.c.save()
    g.c.globalAlpha *= kk
    inkBox(g, frame, '#ffffff', 580 + i, 2.5)
    // 简笔画：小人 / 方块 / 箭头三选一
    const fx = cx(frame)
    const fy = cy(frame)
    const r = Math.min(frame.w, frame.h) * 0.16
    g.c.strokeStyle = p.ink
    g.c.lineWidth = 3 * g.k
    if (i % 3 === 0) {
      g.c.beginPath()
      g.c.arc(fx, fy - r, r * 0.6, 0, Math.PI * 2)
      g.c.moveTo(fx, fy - r * 0.4)
      g.c.lineTo(fx, fy + r)
      g.c.moveTo(fx - r, fy)
      g.c.lineTo(fx + r, fy)
      g.c.stroke()
    } else if (i % 3 === 1) {
      inkBox(g, { x: fx - r, y: fy - r, w: r * 2, h: r * 2 }, candy(p, i), 590 + i, 2)
    } else arrow(g.c, fx - r * 1.4, fy, fx + r * 1.4, fy, p.red, 3 * g.k, 14 * g.k)
    txt(g.c, String(i + 1), frame.x + 12 * g.k, frame.y + 14 * g.k, p.num, g.S * 0.022, p.red, { align: 'left' })
    hand(g, note ? cap : '', cx(cell), frame.y + frame.h + cell.h * 0.12, Math.min(cell.h * 0.1, g.S * 0.026), p.ink, { maxW: cell.w * 0.9 })
    hand(g, note || cap, cx(cell), frame.y + frame.h + cell.h * 0.24, Math.min(cell.h * 0.08, g.S * 0.022), alpha(p.ink, 0.7), { maxW: cell.w * 0.9 })
    g.c.restore()
  })
}
const mascotCard: CardFn = (g, box, d) => {
  const [big = '', small = ''] = d
  const s = Math.min(box.h * 0.32, box.w * 0.26)
  const pop = Ez.back(grow(g, 0, 0.5))
  g.c.save()
  g.c.translate(0, (1 - pop) * box.h * 0.3)
  mascot(g, cx(box), box.y + box.h * 0.78, s, 0.4, big)
  g.c.restore()
  if (small) hand(g, small, cx(box), box.y + box.h * 0.98, Math.min(g.S * 0.026, box.h * 0.07), pal(g).ink, { maxW: box.w, alpha: grow(g, 0.4, 0.3) })
}
const layers: CardFn = (g, box, d) => {
  const p = pal(g)
  const [title = '', ...rest] = d
  const xs = rest.map(kv)
  hand(g, title, box.x, box.y + g.S * 0.022, Math.min(g.S * 0.032, box.h * 0.1), p.ink, { align: 'left', maxW: box.w })
  const rh = Math.min((box.h * 0.82) / Math.max(1, xs.length), g.S * 0.08)
  const max = Math.max(...xs.map(([, v]) => numOf(v)), 1)
  xs.forEach(([n, v], i) => {
    const kk = grow(g, 0.15 + i * 0.2, 0.35)
    if (kk <= 0) return
    const y = box.y + box.h * 0.16 + rh * i
    const row = { x: box.x, y: y + rh * 0.08, w: box.w, h: rh * 0.84 }
    g.c.save()
    g.c.globalAlpha *= kk
    inkBox(g, row, i === 0 ? alpha(p.yellow, 0.5) : '#ffffff', 600 + i, 2)
    txt(g.c, '👁', row.x + rh * 0.4, cy(row), 'heavy', rh * 0.3, p.ink)
    hand(g, n, row.x + rh * 0.8, cy(row), rh * 0.34, p.ink, { align: 'left', maxW: row.w * 0.5 })
    const bw = (row.w * 0.3) * (numOf(v) / max) * kk
    g.c.fillStyle = candy(p, i)
    g.c.fillRect(row.x + row.w * 0.62, cy(row) - rh * 0.12, bw, rh * 0.24)
    hand(g, v, row.x + row.w - 8 * g.k, cy(row), rh * 0.3, p.red, { align: 'right' })
    g.c.restore()
  })
}
const exportCard: CardFn = (g, box, d) => {
  const p = pal(g)
  const [title = '', val = '', note = ''] = d
  const bb = inset(box, box.w * 0.04)
  inkBox(g, bb, '#ffffff', 610, 3)
  hand(g, title || '导出完成', bb.x + bb.w * 0.06, bb.y + bb.h * 0.14, Math.min(bb.h * 0.1, g.S * 0.032), p.ink, { align: 'left', maxW: bb.w * 0.88 })
  const s = fitSize(g.c, val, p.num, Math.min(bb.h * 0.32, g.S * 0.12), bb.w * 0.86)
  txt(g.c, countText(val, grow(g, 0.2, 1)), cx(bb), bb.y + bb.h * 0.45, p.num, s, p.red)
  hand(g, note, cx(bb), bb.y + bb.h * 0.66, Math.min(bb.h * 0.08, g.S * 0.026), alpha(p.ink, 0.7), { maxW: bb.w * 0.9 })
  const btn = { x: bb.x + bb.w * 0.62, y: bb.y + bb.h * 0.76, w: bb.w * 0.32, h: bb.h * 0.15 }
  const press = g.lt > 1.1 && g.lt < 1.3 ? 3 * g.k : 0
  inkBox(g, { ...btn, x: btn.x + press, y: btn.y + press }, p.mint, 611, 2.5)
  hand(g, '好的', cx(btn) + press, cy(btn) + press, btn.h * 0.45, p.ink)
}
const keys: CardFn = (g, box, d) => {
  const p = pal(g)
  const xs = items(d, 0)
  const isOp = (s: string): boolean => /^[×x÷+\-−=≈＝*/]$/.test(s)
  const n = xs.length
  const cell = Math.min(box.w / Math.max(1, n), box.h * 0.5)
  xs.forEach((s, i) => {
    const kk = grow(g, i * 0.18, 0.3)
    if (kk <= 0) return
    const x = box.x + (box.w - cell * n) / 2 + cell * i
    const y = cy(box) - cell / 2
    const press = g.lt - i * 0.18 > 0.3 && g.lt - i * 0.18 < 0.45 ? 4 * g.k : 0
    if (isOp(s)) txt(g.c, s, x + cell / 2, cy(box), 'heavy', cell * 0.5, p.ink)
    else {
      const kb = { x: x + 4 * g.k, y: y + press, w: cell - 8 * g.k, h: cell * 0.9 }
      inkBox(g, kb, i === n - 1 ? p.yellow : '#ffffff', 620 + i, 3)
      g.c.strokeStyle = alpha(p.ink, 0.3)
      g.c.lineWidth = 2 * g.k
      g.c.strokeRect(kb.x + kb.w * 0.1, kb.y + kb.h * 0.08, kb.w * 0.8, kb.h * 0.7)
      txt(g.c, s, cx(kb), kb.y + kb.h * 0.42, p.num, fitSize(g.c, s, p.num, kb.h * 0.32, kb.w * 0.75), p.ink)
    }
  })
}
const markers: CardFn = (g, box, d) => {
  const p = pal(g)
  const [title = '', ...rest] = d
  hand(g, title, box.x, box.y + g.S * 0.022, Math.min(g.S * 0.032, box.h * 0.1), p.ink, { align: 'left', maxW: box.w })
  const rh = Math.min((box.h * 0.82) / Math.max(1, rest.length), g.S * 0.075)
  rest.forEach((it, i) => {
    const kk = grow(g, 0.2 + i * 0.25, 0.3)
    if (kk <= 0) return
    const y = box.y + box.h * 0.18 + rh * (i + 0.5)
    const s = rh * 0.4
    g.c.save()
    g.c.globalAlpha *= kk
    line(g.c, box.x + s * 0.3, y - s, box.x + s * 0.3, y + s, p.ink, 2.5 * g.k, 'butt')
    g.c.fillStyle = candy(p, i)
    g.c.beginPath()
    g.c.moveTo(box.x + s * 0.3, y - s)
    g.c.lineTo(box.x + s * 1.6, y - s * 0.55)
    g.c.lineTo(box.x + s * 0.3, y - s * 0.1)
    g.c.closePath()
    g.c.fill()
    hand(g, `${timecode(i * 7.4 + 3)}  ${it}`, box.x + s * 2, y, s, p.ink, { align: 'left', maxW: box.w - s * 2 })
    g.c.restore()
  })
}
const abmon: CardFn = (g, box, d) => {
  const p = pal(g)
  const [an, ad] = kv(d[0] ?? '')
  const [bn, bd] = kv(d[1] ?? '')
  const w = box.w * 0.48
  ;[[an, ad, 0], [bn, bd, 1]].forEach(([n, t, i]) => {
    const kk = grow(g, (i as number) * 0.3, 0.35)
    if (kk <= 0) return
    const bb = { x: box.x + (i as number) * (box.w - w), y: box.y + box.h * 0.12, w, h: box.h * 0.64 }
    g.c.save()
    g.c.globalAlpha *= kk
    inkBox(g, bb, '#3a3734', 630 + (i as number), 3)
    const scr = inset(bb, 8 * g.k)
    g.c.fillStyle = i ? alpha(p.mint, 0.85) : alpha(p.sky, 0.85)
    g.c.fillRect(scr.x, scr.y, scr.w, scr.h)
    hand(g, i ? 'B' : 'A', scr.x + 14 * g.k, scr.y + 16 * g.k, g.S * 0.026, p.ink, { align: 'left' })
    txt(g.c, n as string, cx(scr), cy(scr), pal(g).head, fitSize(g.c, n as string, pal(g).head, scr.h * 0.24, scr.w * 0.88), p.ink)
    hand(g, t as string, cx(bb), bb.y + bb.h + box.h * 0.12, Math.min(g.S * 0.028, box.h * 0.08), p.ink, { maxW: bb.w })
    g.c.restore()
  })
}
const histo: CardFn = (g, box, d) => {
  const p = pal(g)
  const [title = '', ...rest] = d
  const xs = rest.map(kv)
  hand(g, title, box.x, box.y + g.S * 0.022, Math.min(g.S * 0.032, box.h * 0.1), p.ink, { align: 'left', maxW: box.w })
  const max = Math.max(...xs.map(([, v]) => numOf(v)), 1)
  const a = { x: box.x, y: box.y + box.h * 0.16, w: box.w, h: box.h * 0.66 }
  const gap = a.w / Math.max(1, xs.length)
  xs.forEach(([n, v], i) => {
    const kk = grow(g, 0.15 + i * 0.15, 0.6)
    const h = (a.h * numOf(v)) / max * kk
    const bb = { x: a.x + gap * i + gap * 0.15, y: a.y + a.h - h, w: gap * 0.7, h }
    if (h > 2) {
      inkBox(g, bb, candy(p, i), 640 + i, 2.5)
      hatch(g, bb, candy(p, i))
    }
    hand(g, countText(v, kk), cx(bb), bb.y - g.S * 0.02, Math.min(gap * 0.3, g.S * 0.032), p.ink)
    hand(g, n, cx(bb), a.y + a.h + g.S * 0.025, Math.min(gap * 0.24, g.S * 0.026), alpha(p.ink, 0.75), { maxW: gap })
  })
}
const tip: CardFn = (g, box, d) => {
  const p = pal(g)
  const [term = '', mean = ''] = d
  const bb = { x: box.x, y: box.y + box.h * 0.04, w: box.w, h: box.h * 0.8 }
  inkBox(g, bb, '#fff7d6', 650, 3)
  g.c.fillStyle = '#fff7d6'
  g.c.beginPath()
  g.c.moveTo(bb.x + bb.w * 0.2, bb.y + bb.h - 2)
  g.c.lineTo(bb.x + bb.w * 0.16, box.y + box.h * 0.98)
  g.c.lineTo(bb.x + bb.w * 0.3, bb.y + bb.h - 2)
  g.c.fill()
  g.c.strokeStyle = p.ink
  g.c.lineWidth = 3 * g.k
  g.c.stroke()
  const r = Math.min(bb.h * 0.12, g.S * 0.03)
  g.c.fillStyle = p.sky
  g.c.beginPath()
  g.c.arc(bb.x + r * 1.6, bb.y + r * 1.6, r, 0, Math.PI * 2)
  g.c.fill()
  txt(g.c, 'i', bb.x + r * 1.6, bb.y + r * 1.6, 'heavy', r * 1.2, '#ffffff')
  txt(g.c, term, bb.x + r * 3, bb.y + r * 1.6, pal(g).head, Math.min(bb.h * 0.14, g.S * 0.045), p.ink, { align: 'left', maxW: bb.w - r * 3.5 })
  para(g.c, mean, { x: bb.x + r, y: bb.y + r * 3.2, w: bb.w - r * 2, h: bb.h }, pal(g).hand, Math.min(bb.h * 0.1, g.S * 0.03), p.ink, 4, 'left', clamp((g.lt - 0.3) / 1) * g.rv)
}
const nodes: CardFn = (g, box, d) => {
  const p = pal(g)
  const xs = items(d, 0)
  const n = Math.max(1, xs.length)
  const horiz = box.w > box.h
  const nw = horiz ? box.w / n * 0.7 : box.w * 0.6
  const nh = horiz ? Math.min(box.h * 0.36, g.S * 0.11) : box.h / n * 0.62
  xs.forEach((s, i) => {
    const kk = grow(g, i * 0.3, 0.35)
    const x = horiz ? box.x + (box.w / n) * (i + 0.5) - nw / 2 : cx(box) - nw / 2 + (i % 2 ? nw * 0.2 : -nw * 0.2)
    const y = horiz ? cy(box) - nh / 2 + (i % 2 ? nh * 0.4 : -nh * 0.4) : box.y + (box.h / n) * (i + 0.5) - nh / 2
    const nb = { x, y, w: nw, h: nh }
    if (i > 0 && kk > 0) {
      const pv = horiz ? { x: box.x + (box.w / n) * (i - 0.5) + nw / 2, y: cy(box) + ((i - 1) % 2 ? nh * 0.4 : -nh * 0.4) } : { x: cx(box) + ((i - 1) % 2 ? nw * 0.2 : -nw * 0.2), y: box.y + (box.h / n) * (i - 0.5) + nh / 2 }
      g.c.strokeStyle = p.ink
      g.c.lineWidth = 3 * g.k
      g.c.beginPath()
      g.c.moveTo(pv.x, pv.y)
      const tx = horiz ? nb.x : cx(nb)
      const ty = horiz ? cy(nb) : nb.y
      g.c.bezierCurveTo(lerp(pv.x, tx, 0.5), pv.y, lerp(pv.x, tx, 0.5), ty, lerp(pv.x, tx, kk), lerp(pv.y, ty, kk))
      g.c.stroke()
    }
    if (kk <= 0) return
    g.c.save()
    g.c.globalAlpha *= kk
    inkBox(g, nb, candy(p, i), 660 + i, 3)
    g.c.fillStyle = p.ink
    g.c.beginPath()
    g.c.arc(nb.x, cy(nb), 6 * g.k, 0, Math.PI * 2)
    g.c.arc(nb.x + nb.w, cy(nb), 6 * g.k, 0, Math.PI * 2)
    g.c.fill()
    hand(g, s, cx(nb), cy(nb), Math.min(nh * 0.34, g.S * 0.032), p.ink, { maxW: nb.w * 0.9 })
    g.c.restore()
  })
}
const doodlechat: CardFn = (g, box, d) => {
  const p = pal(g)
  const xs = items(d, 0).map(kv)
  const n = Math.max(1, xs.length)
  xs.forEach(([who, sayRaw], i) => {
    const kk = grow(g, i * 0.6, 0.35)
    if (kk <= 0) return
    const say = sayRaw || who
    const right = i % 2 === 1
    const s = Math.min(box.h / n * 0.26, g.S * 0.034)
    const tw = Math.min(measure(g.c, say, p.hand, s) + s * 1.6, box.w * 0.75)
    const bh = s * 2.2
    const y = box.y + (box.h / n) * (i + 0.5) - bh / 2
    const x = right ? box.x + box.w - tw - s * 2 : box.x + s * 2
    const bb = { x, y, w: tw, h: bh }
    g.c.save()
    around(g.c, bb, Ez.back(kk), Ez.back(kk))
    inkBox(g, bb, right ? p.mint : '#ffffff', 670 + i, 2.5)
    hand(g, say, cx(bb), cy(bb), s, p.ink, { maxW: tw - s })
    g.c.restore()
    const fx = right ? box.x + box.w - s : box.x + s
    g.c.strokeStyle = p.ink
    g.c.lineWidth = 2.5 * g.k
    g.c.beginPath()
    g.c.arc(fx, cy(bb), s * 0.7, 0, Math.PI * 2)
    g.c.stroke()
    if (sayRaw) hand(g, who.slice(0, 1), fx, cy(bb), s * 0.7, p.ink)
  })
}

// ── 关键词摆法（20） ─────────────────────────────────────────────────

const inZone = (zone: Zone, draw: (p: number) => void): KwPlan => ({ boxes: [zone], draw })
function nearHost(g: G, w: number, h: number): Box | null {
  const hb = g.host
  if (!hb) return null
  const m = g.S * 0.025
  const c0: Box[] = [
    { x: hb.x + hb.w + m, y: hb.y + hb.h * 0.15, w, h }, { x: hb.x - w - m, y: hb.y + hb.h * 0.15, w, h },
    { x: cx(hb) - w / 2, y: hb.y + hb.h + m, w, h }, { x: hb.x + hb.w + m, y: hb.y + hb.h - h, w, h }, { x: cx(hb) - w / 2, y: hb.y - h - m * 2, w, h }
  ]
  return c0.find((bb) => bb.x >= m && bb.y >= g.H * 0.06 && bb.x + bb.w <= g.W - m && bb.y + bb.h <= g.band.y - m) ?? null
}
const KW: Record<string, KwFn> = {
  flag: (g, zone, ws) => {
    const p = pal(g)
    const hb = g.host ?? zone
    const s = Math.min(g.S * 0.034, hb.h * 0.08)
    const widths = ws.map((w) => measure(g.c, w, p.hand, s) + s * 1.6)
    const total = widths.reduce((a, w) => a + w + s, 0)
    const bb = { x: cx(hb) - total / 2, y: hb.y + hb.h + g.S * 0.02, w: total, h: s * 2.6 }
    const bx = bb.y + bb.h < g.band.y ? bb : { ...bb, y: hb.y - bb.h - g.S * 0.03 }
    return {
      boxes: [bx],
      draw: (k) => {
        let x = bx.x
        ws.forEach((w, i) => {
          const kk = clamp(k * 2 - i * 0.25)
          const fw = widths[i] as number
          if (kk > 0) {
            line(g.c, x, bx.y, x, bx.y + bx.h, p.ink, 2.5 * g.k, 'butt')
            g.c.save()
            g.c.translate(x, bx.y)
            g.c.scale(Ez.back(kk), 1)
            g.c.fillStyle = candy(p, i)
            g.c.beginPath()
            g.c.moveTo(0, 0)
            g.c.lineTo(fw, 0)
            g.c.lineTo(fw - s * 0.5, s * 0.8)
            g.c.lineTo(fw, s * 1.6)
            g.c.lineTo(0, s * 1.6)
            g.c.closePath()
            g.c.fill()
            g.c.strokeStyle = p.ink
            g.c.lineWidth = 2 * g.k
            g.c.stroke()
            hand(g, w, s * 0.4, s * 0.8, s, p.ink, { align: 'left' })
            g.c.restore()
          }
          x += fw + s
        })
      }
    }
  },
  marker: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    const text = ws.join(' ')
    const s = fitSize(g.c, text, p.hand, Math.min(zone.h * 0.42, g.S * 0.12), zone.w * 0.9)
    const w = measure(g.c, text, p.hand, s)
    g.c.save()
    g.c.beginPath()
    g.c.rect(cx(zone) - w / 2 - 10, cy(zone) - s, (w + 20) * Ez.out3(k), s * 2.2)
    g.c.clip()
    hand(g, text, cx(zone), cy(zone), s, p.red)
    g.c.strokeStyle = p.ink
    g.c.lineWidth = 4 * g.k
    g.c.beginPath()
    for (let x = 0; x <= w; x += 4) g.c.lineTo(cx(zone) - w / 2 + x, cy(zone) + s * 0.7 + Math.sin(x * 0.08) * s * 0.08)
    g.c.stroke()
    g.c.restore()
  }),
  sticker: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    const n = Math.max(1, ws.length)
    const s = Math.min(zone.h * 0.22, g.S * 0.04)
    ws.forEach((w, i) => {
      const kk = clamp(k * 2 - i * 0.2)
      if (kk <= 0) return
      const tw = measure(g.c, w, p.head, s) + s * 1.4
      const x = zone.x + (zone.w / n) * (i + 0.5)
      const bb = { x: x - tw / 2, y: cy(zone) - s, w: tw, h: s * 2 }
      g.c.save()
      around(g.c, bb, Ez.back(kk), Ez.back(kk), (hash(i + g.seed) - 0.5) * 0.2)
      inkBox(g, bb, candy(p, i), 700 + i, 2.5)
      txt(g.c, w, x, cy(bb), p.head, s, p.ink, { maxW: tw })
      g.c.restore()
    })
  }),
  sign: (g, zone, ws) => inZone(zone, (k) => {
    const s = Math.min(zone.h * 0.3, zone.w * 0.2)
    g.c.save()
    g.c.translate(0, (1 - Ez.back(k)) * zone.h * 0.3)
    mascot(g, cx(zone), zone.y + zone.h * 0.82, s, 0.3, ws.join(' '))
    g.c.restore()
  }),
  tooltip: (g, zone, ws) => {
    const p = pal(g)
    const s = Math.min(g.S * 0.032, zone.h * 0.14)
    const text = ws.join(' ')
    const w = measure(g.c, text, p.hand, s) + s * 2.4
    const bb = nearHost(g, w, s * 2.2) ?? { x: zone.x, y: zone.y, w, h: s * 2.2 }
    return {
      boxes: [bb],
      draw: (k) => {
        g.c.save()
        g.c.globalAlpha *= k
        inkBox(g, bb, '#fff7d6', 710, 2.5)
        g.c.fillStyle = p.sky
        g.c.beginPath()
        g.c.arc(bb.x + s * 0.9, cy(bb), s * 0.45, 0, Math.PI * 2)
        g.c.fill()
        txt(g.c, '?', bb.x + s * 0.9, cy(bb), 'heavy', s * 0.6, '#ffffff')
        hand(g, text, bb.x + s * 1.7, cy(bb), s, p.ink, { align: 'left', maxW: bb.w - s * 2 })
        g.c.restore()
      }
    }
  },
  keycap: (g, zone, ws) => inZone(zone, () => keys(g, zone, ws.flatMap((w, i) => (i ? ['+', w] : [w])))),
  layers: (g, zone, ws) => inZone(zone, () => layers(g, zone, ['', ...ws.map((w, i) => `${w}:${ws.length - i}`)])),
  track: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    const n = Math.max(1, ws.length)
    const h = Math.min(zone.h * 0.32, g.S * 0.07)
    const y = cy(zone) - h / 2
    line(g.c, zone.x, y + h / 2, zone.x + zone.w, y + h / 2, alpha(p.ink, 0.25), h, 'butt')
    ws.forEach((w, i) => {
      const kk = clamp(k * 2 - i * 0.25)
      if (kk <= 0) return
      const bw = zone.w / n - 8 * g.k
      const bb = { x: zone.x + (zone.w / n) * i + 4 * g.k, y, w: bw * Ez.out3(kk), h }
      inkBox(g, bb, '#ffffff', 720 + i, 2.5)
      hand(g, w, bb.x + 10 * g.k, cy(bb), h * 0.45, p.ink, { align: 'left', maxW: bb.w - 14 * g.k })
    })
    hand(g, 'T1 字幕', zone.x, y - h * 0.35, h * 0.32, alpha(p.ink, 0.6), { align: 'left' })
  }),
  scribble: (g, zone, ws) => {
    const p = pal(g)
    const hb = g.host ?? zone
    const s = Math.min(g.S * 0.045, zone.h * 0.18)
    const text = ws.join(' ')
    const w = measure(g.c, text, p.hand, s) + s * 2
    const bb = nearHost(g, w, s * 2.6) ?? { x: zone.x, y: zone.y, w, h: s * 2.6 }
    return {
      boxes: [bb],
      draw: (k) => {
        hand(g, text, cx(bb), cy(bb), s, p.ink, { alpha: clamp(k * 2) })
        g.c.strokeStyle = p.red
        g.c.lineWidth = 4 * g.k
        g.c.beginPath()
        const n0 = 40
        for (let i = 0; i <= n0 * Ez.out3(k); i += 1) {
          const a = (i / n0) * Math.PI * 2.3
          const x = cx(bb) + Math.cos(a) * (bb.w / 2) * (1 + (hash(i) - 0.5) * 0.06)
          const y = cy(bb) + Math.sin(a) * (bb.h / 2) * (1 + (hash(i + 3) - 0.5) * 0.1)
          if (i) g.c.lineTo(x, y)
          else g.c.moveTo(x, y)
        }
        g.c.stroke()
        void hb
      }
    }
  },
  arrow: (g, zone, ws) => {
    const p = pal(g)
    const hb = g.host ?? zone
    const s = Math.min(g.S * 0.04, zone.h * 0.15)
    const text = ws.join(' ')
    const w = measure(g.c, text, p.hand, s) + s
    const bb = nearHost(g, w, s * 3.2) ?? { x: zone.x, y: zone.y, w, h: s * 3.2 }
    return {
      boxes: [bb],
      draw: (k) => {
        hand(g, text, cx(bb), bb.y + s * 0.6, s, p.ink, { alpha: k })
        const tx = clamp(cx(bb), hb.x + hb.w * 0.15, hb.x + hb.w * 0.85)
        const ty = clamp(cy(bb), hb.y + hb.h * 0.2, hb.y + hb.h * 0.8)
        const kk = Ez.out3(clamp(k * 1.6 - 0.4))
        if (kk > 0) {
          g.c.strokeStyle = p.red
          g.c.lineWidth = 4 * g.k
          g.c.beginPath()
          const sx = cx(bb)
          const sy = bb.y + s * 1.5
          g.c.moveTo(sx, sy)
          g.c.quadraticCurveTo(sx + (tx - sx) * 0.2, sy + s * 2, lerp(sx, tx, kk * 0.85), lerp(sy, ty, kk * 0.85))
          g.c.stroke()
          if (kk > 0.9) arrow(g.c, lerp(sx, tx, 0.8), lerp(sy, ty, 0.8), lerp(sx, tx, 0.85), lerp(sy, ty, 0.85), p.red, 4 * g.k, 18 * g.k)
        }
      }
    }
  },
  tab: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    const s = Math.min(zone.h * 0.18, g.S * 0.034)
    let x = zone.x
    const active = Math.min(ws.length - 1, Math.floor(clamp(g.lt / 0.7) * ws.length))
    ws.forEach((w, i) => {
      const tw = measure(g.c, w, p.hand, s) + s * 1.6
      const bb = { x, y: zone.y + zone.h * 0.3, w: tw, h: s * 2 }
      g.c.save()
      g.c.globalAlpha *= clamp(k * 2 - i * 0.2)
      inkBox(g, bb, i === active ? p.yellow : '#ffffff', 730 + i, 2.5)
      hand(g, w, cx(bb), cy(bb), s, p.ink)
      g.c.restore()
      x += tw - 3 * g.k
    })
    inkBox(g, { x: zone.x, y: zone.y + zone.h * 0.3 + s * 2 - 3 * g.k, w: zone.w, h: zone.h * 0.4 }, '#ffffff', 739, 2.5)
  }),
  button: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    const n = Math.max(1, ws.length)
    const s = Math.min(zone.h * 0.2, g.S * 0.034)
    ws.forEach((w, i) => {
      const kk = clamp(k * 2 - i * 0.2)
      if (kk <= 0) return
      const bw = zone.w / n - 12 * g.k
      const bb = { x: zone.x + (zone.w / n) * i + 6 * g.k, y: cy(zone) - s * 1.1, w: bw, h: s * 2.2 }
      const pressed = g.lt > 0.6 + i * 0.3 && g.lt < 0.75 + i * 0.3
      inkBox(g, pressed ? { ...bb, x: bb.x + 4 * g.k, y: bb.y + 4 * g.k } : bb, candy(p, i), 740 + i, 2.5)
      hand(g, w, cx(bb), cy(bb), s, p.ink, { maxW: bw * 0.9, alpha: kk })
    })
  }),
  slider: (g, zone, ws) => inZone(zone, (k) => {
    const [n = '', v = '50'] = ws
    inspector({ ...g, lt: g.lt }, zone, ['', `${n}:${v}:100`])
    void k
  }),
  clapper: (g, zone, ws) => inZone(zone, () => clapper(g, zone, [ws[0] ?? '', ws[1] ?? '', ws[2] ?? ''])),
  pencil: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    const text = ws.join(' ')
    const s = fitSize(g.c, text, p.hand, Math.min(zone.h * 0.32, g.S * 0.08), zone.w * 0.85)
    const w = measure(g.c, text, p.hand, s)
    const x0 = cx(zone) - w / 2
    const shown = w * Ez.io3(k)
    g.c.save()
    g.c.beginPath()
    g.c.rect(x0 - 5, cy(zone) - s, shown + 5, s * 2)
    g.c.clip()
    hand(g, text, x0, cy(zone), s, alpha(p.ink, 0.85), { align: 'left' })
    g.c.restore()
    if (k < 1) {
      g.c.save()
      g.c.translate(x0 + shown, cy(zone) + s * 0.2)
      g.c.rotate(-0.7)
      g.c.fillStyle = p.yellow
      g.c.fillRect(0, -s * 0.12, s * 1.6, s * 0.24)
      g.c.fillStyle = p.ink
      g.c.beginPath()
      g.c.moveTo(0, -s * 0.12)
      g.c.lineTo(-s * 0.3, 0)
      g.c.lineTo(0, s * 0.12)
      g.c.fill()
      g.c.restore()
    }
  }),
  badge: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    const text = ws.join(' ')
    const r = Math.min(zone.h * 0.42, zone.w * 0.3)
    const q = clamp(k)
    const s = q < 0.6 ? lerp(1.8, 1, Ez.out4(q / 0.6)) : 1
    g.c.save()
    g.c.translate(cx(zone), cy(zone))
    g.c.rotate(-0.15)
    g.c.scale(s, s)
    g.c.fillStyle = p.red
    g.c.beginPath()
    for (let i = 0; i < 24; i += 1) {
      const a = (i / 24) * Math.PI * 2
      const rr0 = i % 2 ? r : r * 0.9
      g.c.lineTo(Math.cos(a) * rr0, Math.sin(a) * rr0)
    }
    g.c.closePath()
    g.c.fill()
    g.c.strokeStyle = p.ink
    g.c.lineWidth = 3 * g.k
    g.c.stroke()
    txt(g.c, text, 0, 0, p.head, fitSize(g.c, text, p.head, r * 0.4, r * 1.5), '#fffaf0')
    g.c.restore()
  }),
  chalk: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    const n = Math.max(1, ws.length)
    ws.forEach((w, i) => {
      const chars = Array.from(w)
      const colW = zone.w / n
      const s = Math.min(colW * 0.7, (zone.h * 0.92) / Math.max(1, chars.length), g.S * 0.09)
      chars.forEach((ch, j) => {
        const kk = clamp(k * (chars.length + n) - i * 1.5 - j * 0.5)
        if (kk <= 0) return
        hand(g, ch, zone.x + colW * (i + 0.5), zone.y + (zone.h - s * 1.1 * chars.length) / 2 + s * 1.1 * (j + 0.5), s, i === 0 ? p.red : p.ink, { alpha: kk })
      })
    })
  }),
  speech: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    const s = Math.min(zone.h * 0.3, zone.w * 0.22)
    mascot(g, zone.x + s * 0.9, zone.y + zone.h * 0.78, s, 1)
    const text = ws.join(' ')
    const fs = Math.min(g.S * 0.04, zone.h * 0.16)
    const bw = Math.min(measure(g.c, text, p.hand, fs) + fs * 1.6, zone.w - s * 2)
    const bb = { x: zone.x + s * 1.8, y: zone.y + zone.h * 0.12, w: bw, h: fs * 2.4 }
    g.c.save()
    around(g.c, bb, Ez.back(k), Ez.back(k), 0, bb.x, bb.y + bb.h)
    inkBox(g, bb, '#ffffff', 750, 2.5)
    hand(g, text, cx(bb), cy(bb), fs, p.ink, { maxW: bw - fs })
    g.c.restore()
  }),
  rec: (g, zone, ws) => {
    const p = pal(g)
    const hb = g.host ?? zone
    const s = Math.min(g.S * 0.032, hb.h * 0.08)
    const text = ws.join(' ')
    const w = measure(g.c, text, p.hand, s) + s * 3
    const bb = { x: hb.x, y: hb.y + hb.h + g.S * 0.02, w, h: s * 2 }
    const bx = bb.y + bb.h < g.band.y ? bb : { ...bb, y: hb.y - bb.h - g.S * 0.06 }
    return {
      boxes: [bx],
      draw: (k) => {
        g.c.save()
        g.c.globalAlpha *= k
        inkBox(g, bx, '#2b2b2b', 760, 2.5)
        g.c.fillStyle = p.red
        g.c.beginPath()
        g.c.arc(bx.x + s, cy(bx), s * 0.4 * (0.7 + 0.3 * Math.sin(g.t * 6)), 0, Math.PI * 2)
        g.c.fill()
        hand(g, text, bx.x + s * 1.8, cy(bx), s, '#fffaf0', { align: 'left' })
        g.c.restore()
      }
    }
  },
  menu: (g, zone, ws) => inZone(zone, (k) => {
    const p = pal(g)
    const s = Math.min(zone.h / (ws.length + 2) * 0.5, g.S * 0.034)
    const w = Math.min(zone.w * 0.8, Math.max(...ws.map((w0) => measure(g.c, w0, p.hand, s))) + s * 3)
    const head0 = { x: zone.x, y: zone.y, w, h: s * 2 }
    inkBox(g, head0, p.yellow, 770, 2.5)
    hand(g, `${ws[0] ?? ''}  ▾`, head0.x + s * 0.6, cy(head0), s, p.ink, { align: 'left' })
    const open = Ez.out3(k)
    const list = { x: zone.x, y: head0.y + head0.h, w, h: s * 2 * (ws.length - 1) * open }
    if (list.h > 2) {
      inkBox(g, list, '#ffffff', 771, 2.5)
      g.c.save()
      g.c.beginPath()
      g.c.rect(list.x, list.y, list.w, list.h)
      g.c.clip()
      ws.slice(1).forEach((w0, i) => {
        const y = list.y + s * (1 + i * 2)
        if (i === 0) {
          g.c.fillStyle = alpha(p.sky, 0.5)
          g.c.fillRect(list.x + 4, y - s * 0.9, list.w - 8, s * 1.8)
        }
        hand(g, w0, list.x + s * 0.6, y, s, p.ink, { align: 'left' })
      })
      g.c.restore()
    }
  })
}

// ── 动画（20） ───────────────────────────────────────────────────────

const A: Record<string, AnimFn> = {
  draw: (c, b0, p) => {
    c.beginPath()
    c.rect(b0.x - 20, b0.y - 20, (b0.w + 40) * Ez.io3(p), b0.h + 40)
    c.clip()
    return p
  },
  boil: (c, _b0, p, S) => {
    const f = Math.floor(p * 6)
    c.globalAlpha *= clamp(p * 3)
    c.translate(((f % 2) - 0.5) * S * 0.004 * (1 - p), 0)
    return 1
  },
  pop: (c, b0, p) => {
    const s = lerp(0.55, 1, Ez.back(p))
    c.globalAlpha *= clamp(p * 3)
    around(c, b0, s, s)
    return 1
  },
  scrib: (c, b0, p) => {
    c.beginPath()
    const n = 8
    for (let i = 0; i < n; i += 1) {
      const k2 = clamp(p * 1.6 - i * 0.07)
      c.rect(b0.x - 10, b0.y - 10 + ((b0.h + 20) / n) * i, (b0.w + 20) * Ez.out3(k2), (b0.h + 20) / n + 1)
    }
    c.clip()
    return 1
  },
  stopmo: (c, _b0, p, S) => {
    const f = Math.min(3, Math.floor(p * 4))
    c.globalAlpha *= f === 0 ? 0 : 1
    c.translate(0, (3 - f) * S * 0.015)
    return 1
  },
  bounce: (c, _b0, p, S) => {
    c.globalAlpha *= clamp(p * 3)
    c.translate(0, -(1 - Ez.bounce(p)) * S * 0.08)
    return 1
  },
  snap: (c, b0, p) => {
    const s = p < 0.3 ? lerp(1.2, 0.95, p / 0.3) : lerp(0.95, 1, Ez.back((p - 0.3) / 0.7))
    c.globalAlpha *= clamp(p * 5)
    around(c, b0, s, s)
    return 1
  },
  peel: (c, b0, p) => {
    const q = Ez.out3(p)
    around(c, b0, lerp(1.1, 1, q), lerp(0.7, 1, q), (1 - q) * 0.2, b0.x, b0.y)
    c.globalAlpha *= clamp(p * 3)
    return 1
  },
  marker: (c, b0, p) => {
    c.beginPath()
    c.rect(b0.x - 10, b0.y - 10, (b0.w + 20) * Ez.out3(p), b0.h + 20)
    c.clip()
    return 1
  },
  sketch: (c, _b0, p) => {
    c.globalAlpha *= clamp(p * 3)
    if (p < 0.8) c.filter = `grayscale(${(1 - p / 0.8).toFixed(2)}) contrast(${(1 + (1 - p) * 0.6).toFixed(2)})`
    return 1
  },
  wobble: (c, b0, p) => {
    c.globalAlpha *= clamp(p * 3)
    around(c, b0, 1, 1, Math.sin(p * 18) * (1 - p) * 0.12, cx(b0), b0.y + b0.h)
    return 1
  },
  drag: (c, _b0, p, S) => {
    const q = Ez.io3(p)
    c.globalAlpha *= clamp(p * 3)
    c.translate((1 - q) * S * 0.3, (1 - q) * S * 0.15)
    if (p < 0.95) {
      c.save()
      c.fillStyle = '#232020'
      c.beginPath()
      c.moveTo(0, 0)
      c.restore()
    }
    return 1
  },
  click: (c, b0, p) => {
    const s = p < 0.25 ? 0.01 : lerp(0.7, 1, Ez.back((p - 0.25) / 0.75))
    around(c, b0, s, s)
    return 1
  },
  zoomin: (c, b0, p) => {
    const s = lerp(0.3, 1, Ez.io3(p))
    c.globalAlpha *= clamp(p * 2)
    around(c, b0, s, s)
    return 1
  },
  cut: (c, b0, p) => {
    const q = Ez.out3(p)
    c.beginPath()
    c.rect(cx(b0) - (b0.w / 2 + 20) * q, b0.y - 20, (b0.w + 40) * q, b0.h + 40)
    c.clip()
    return 1
  },
  slide: (c, b0, p) => {
    c.beginPath()
    c.rect(b0.x - 10, b0.y - 10, b0.w + 20, b0.h + 20)
    c.clip()
    c.translate(0, -(1 - Ez.out4(p)) * b0.h)
    return 1
  },
  typeon: (c, _b0, p) => {
    c.globalAlpha *= clamp(p * 6)
    return p
  },
  fold: (c, b0, p) => {
    around(c, b0, 1, Math.max(0.02, Ez.back(p)), 0, cx(b0), b0.y)
    return 1
  },
  stamp: (c, b0, p) => {
    const s = p < 0.55 ? lerp(1.9, 1, Ez.out4(p / 0.55)) : 1
    c.globalAlpha *= clamp(p * 3)
    around(c, b0, s, s, (1 - clamp(p / 0.55)) * 0.15)
    return 1
  },
  spring: (c, b0, p) => {
    around(c, b0, 1, Math.max(0.02, Ez.elastic(p)), 0, cx(b0), b0.y + b0.h)
    return 1
  }
}

// ── 素材窗、章节页 ───────────────────────────────────────────────────

function material(g: G, box: Box, pict: Pict | null, caption: string): void {
  const p = pal(g)
  const capH = caption ? Math.min(box.h * 0.14, g.S * 0.045) : 0
  const pb = { x: box.x, y: box.y, w: box.w, h: box.h - capH }
  inkBox(g, pb, '#ffffff', 800 + g.seed, 3)
  const pic = inset(pb, 6 * g.k)
  g.c.save()
  g.c.beginPath()
  g.c.rect(pic.x, pic.y, pic.w, pic.h)
  g.c.clip()
  if (pict) {
    const s = Math.max(pic.w / pict.iw, pic.h / pict.ih) * (1 + 0.05 * clamp(g.lt / Math.max(1, g.span)))
    g.c.drawImage(pict.img, cx(pic) - (pict.iw * s) / 2, cy(pic) - (pict.ih * s) / 2, pict.iw * s, pict.ih * s)
  } else {
    g.c.fillStyle = alpha(p.ink, 0.1)
    g.c.fillRect(pic.x, pic.y, pic.w, pic.h)
  }
  g.c.restore()
  // 素材在剪辑软件里：左上角片段名、底边小进度条
  const s = Math.min(pic.h * 0.08, g.S * 0.022)
  const tag = { x: pic.x + 6 * g.k, y: pic.y + 6 * g.k, w: measure(g.c, 'CLIP_01.MP4', p.hand, s) + s, h: s * 1.6 }
  g.c.fillStyle = alpha('#232020', 0.7)
  g.c.fillRect(tag.x, tag.y, tag.w, tag.h)
  hand(g, `CLIP_${String(g.slot + 1).padStart(2, '0')}.MP4`, tag.x + s * 0.5, cy(tag), s, '#fffaf0', { align: 'left' })
  g.c.fillStyle = p.red
  g.c.fillRect(pic.x, pic.y + pic.h - 5 * g.k, pic.w * clamp(g.lt / Math.max(1, g.span)), 5 * g.k)
  if (caption) hand(g, caption, cx(box), pb.y + pb.h + capH * 0.6, capH * 0.6, p.ink, { maxW: box.w })
}
function chapter(g: G, d: string[]): void {
  const p = pal(g)
  const [no = '', title = '', sub = ''] = d
  bg(g)
  const tall = g.H >= g.W * 1.5
  const y0 = tall ? g.H * 0.36 : g.H * 0.46
  const s = g.S * 0.16
  g.c.save()
  g.c.translate(0, (1 - Ez.back(clamp(g.lt / 0.5))) * g.S * 0.3)
  mascot(g, g.W * (tall ? 0.5 : 0.28), y0 + s * 0.6, s, 0.6, no ? `第 ${no} 段` : '开拍')
  g.c.restore()
  const x0 = tall ? g.W * 0.1 : g.W * 0.42
  const w = tall ? g.W * 0.8 : g.W * 0.5
  const ty = tall ? y0 + s * 1.4 : y0 - s * 0.2
  const kk = Ez.out3(clamp((g.lt - 0.2) / 0.5))
  g.c.save()
  g.c.beginPath()
  g.c.rect(x0 - 10, ty - s, (w + 20) * kk, s * 2.2)
  g.c.clip()
  hand(g, title, x0, ty, fitSize(g.c, title, p.head, s * 0.55, w), p.ink, { align: tall ? 'left' : 'left' })
  g.c.restore()
  if (sub) hand(g, sub, x0, ty + s * 0.6, s * 0.22, alpha(p.ink, 0.7), { align: 'left', maxW: w, alpha: kk })
}

export const DESK: StyleMod = {
  number: 12,
  params: P,
  palette: (v) => palette(v) as unknown as Record<string, string | number | boolean>,
  sub: { font: 'marker', color: '#232020', stroke: '#fffaf0' },
  specs: SPECS,
  bg,
  hostPath,
  hostBefore,
  hostAfter,
  furniture,
  persistent: true,
  anims: A,
  kws: KW,
  cards: { timeline, clapper, monitor, curve, bin, inspector, wheels, wave, scissor, render, storyboard, mascot: mascotCard, layers, export: exportCard, keys, markers, abmon, histo, tip, nodes, doodlechat },
  material,
  chapter,
  fillKw: 'marker',
  thumbPlan: '0 L f02\n0.1 C storyboard 开场:钩子/中段:干货/结尾:行动'
}
void wrapLines
