/**
 * 笔画艺术字引擎（handText）。
 *
 * ## 这不是换字体
 *
 * 以前的「书法 / 手写」花字全是 fillText 换个楷体、再叠描边阴影 —— 字形是字库的，笔触是假的。
 * 这里把每个字拆成**笔画**，再按「一笔一笔」去画：
 * - 汉字：hanzi-writer-data（Make Me a Hanzi，9000+ 字）的笔画中线 medians + 笔画轮廓，按标准笔顺；
 * - 拉丁字母 / 数字 / 常用标点：内置单线手写体字形表（LATIN，一笔一画）；
 * - 自定义图形：SVG 路径（每个子路径 = 一笔），手绘爱心、箭头、签名都用同一套笔刷画。
 *
 * 笔触按笔画类型变化（横的顿笔、撇的出锋、捺的捺脚、钩的提笔），叠加飞白、手抖、错落、拆字装饰
 * （点画换成爱心 / 星星）、立体厚度、逐笔书写动画、手绘抖动（boil）。九种笔刷是九种不同的画法，
 * 不是同一个字形换颜色。
 *
 * 字形数据由宿主注入（setHandGlyphProvider；桌面端是同步 IPC 读 node_modules/hanzi-writer-data），
 * 渲染同步、逐帧确定：预览和导出同一套画法。没有笔画数据的字（emoji、生僻字）才退回字库文字兜底。
 */

import { previewLog } from './previewLog'

type Pt = [number, number]

import type { ObjectChange, ObjectState } from './objectLayers'

export type HanziRaw = { strokes: string[]; medians: number[][][] }
/** 一次取一批字（字符串里每个字一项）；查不到的字给 null */
export type HandGlyphProvider = (chars: string) => Record<string, HanziRaw | null | undefined> | null | undefined

export const HAND_STYLES = ['brush', 'kai', 'marker', 'crayon', 'pen', 'bubble', 'neon', 'dots', 'block'] as const
export type HandStyle = (typeof HAND_STYLES)[number]
export const HAND_STYLE_LABEL: Record<HandStyle, string> = {
  brush: '毛笔书法（顿笔·出锋·飞白）',
  kai: '描红原笔画（真实笔画轮廓+手抖）',
  marker: '马克笔（斜切笔头·叠色）',
  crayon: '蜡笔粉笔（叠笔+颗粒）',
  pen: '手账签字笔（细线草稿双描）',
  bubble: '泡泡胖字（圆头粗笔+高光）',
  neon: '霓虹灯管（发光管+白芯）',
  dots: '灯泡点阵（沿笔画排灯珠）',
  block: '立体块字（厚笔+立体侧面）'
}
export const HAND_DOTS = ['none', 'heart', 'star', 'circle', 'sparkle', 'flower'] as const
export type HandDot = (typeof HAND_DOTS)[number]
export const HAND_DOT_LABEL: Record<HandDot, string> = {
  none: '不替换',
  heart: '爱心',
  star: '星星',
  circle: '圆点',
  sparkle: '闪光',
  flower: '小花'
}
export const HAND_REVEALS = ['stroke', 'char', 'fade', 'none'] as const
export type HandReveal = (typeof HAND_REVEALS)[number]
export const HAND_REVEAL_LABEL: Record<HandReveal, string> = {
  stroke: '逐笔书写',
  char: '逐字弹出',
  fade: '整体淡入',
  none: '直接出现'
}

export interface HandTextSpec {
  text: string
  /** 自定义笔画：SVG 路径（0..100 框，每个子路径一笔）。给了就只画它（text 不画） */
  d: string
  /** 字号（本地单位，一个汉字的宽高） */
  size: number
  style: HandStyle
  fill: string
  /** 渐变终色（每个字自上而下） */
  fill2: string
  /** 逐字（或逐笔）轮换的颜色 */
  palette: string[]
  paletteMode: 'char' | 'stroke'
  /** 笔画粗细倍数 */
  weight: number
  /** 手抖幅度（em） */
  jitter: number
  /** 错落：每个字随机旋转 / 大小 / 上下 */
  messy: number
  /** 基线波浪 */
  wave: number
  /** 倾斜（度，正 = 右斜） */
  slant: number
  /** 笔锋（0 = 等粗，1 = 顿笔出锋很重） */
  taper: number
  /** 飞白 / 颗粒 */
  dry: number
  /** 字距（em） */
  spacing: number
  lineHeight: number
  vertical: boolean
  align: 'left' | 'center' | 'right'
  /** 外描边（贴纸感白边 / 黑边）；空 = 不描 */
  edge: string
  edgeWidth: number
  /** 立体厚度（em）与方向 */
  depth: number
  depthColor: string
  depthAngle: number
  /** 点画替换成装饰 */
  dots: HandDot
  decorColor: string
  /** 字下一笔毛笔拖尾 */
  swoosh: boolean
  swooshColor: string
  reveal: HandReveal
  seed: number
  /** 手绘抖动帧率（0 = 不抖，8–12 像逐帧手绘） */
  boil: number
  /** 外发光（em）与颜色 */
  glow: number
  glowColor: string
}

export function handSpec(partial: Partial<HandTextSpec>): HandTextSpec {
  return {
    text: '',
    d: '',
    size: 100,
    style: 'brush',
    fill: '#111111',
    fill2: '',
    palette: [],
    paletteMode: 'char',
    weight: 1,
    jitter: 0.004,
    messy: 0,
    wave: 0,
    slant: 0,
    taper: 0.85,
    dry: 0.35,
    spacing: 0.02,
    lineHeight: 1.12,
    vertical: false,
    align: 'center',
    edge: '',
    edgeWidth: 0.05,
    depth: 0,
    depthColor: '',
    depthAngle: 45,
    dots: 'none',
    decorColor: '',
    swoosh: false,
    swooshColor: '',
    reveal: 'stroke',
    seed: 1,
    boil: 0,
    glow: 0,
    glowColor: '',
    ...partial
  }
}

export interface HandFrame {
  /** 书写进度 0..1（1 = 写完） */
  write: number
  /** 秒（手绘抖动用） */
  time: number
}

// ---------------------------------------------------------------------------
// 字形来源
// ---------------------------------------------------------------------------

const CJK = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/
let provider: HandGlyphProvider | null = null
const hanziRaw = new Map<string, HanziRaw | null>()

/** 宿主注入汉字笔画数据来源（同步）。换来源会清掉「查不到」的记录和渲染缓存。 */
export function setHandGlyphProvider(next: HandGlyphProvider | null): void {
  provider = next
  for (const [ch, raw] of [...hanziRaw]) if (!raw) hanziRaw.delete(ch)
  for (const [ch, g] of [...glyphCache]) if (!g || g.fallback) glyphCache.delete(ch)
  renderCache.clear()
}

export function hasHandGlyphProvider(): boolean {
  return provider !== null
}

function ensureHanzi(chars: string[]): void {
  const need = [...new Set(chars.filter((ch) => CJK.test(ch) && !hanziRaw.has(ch)))]
  if (!need.length) return
  if (!provider) {
    previewLog.warnOnce('hand-no-provider', 'motion', '笔画艺术字：没有汉字笔画数据来源，汉字暂用字库兜底')
    return
  }
  let got: Record<string, HanziRaw | null | undefined> | null | undefined = null
  try {
    got = provider(need.join(''))
  } catch (error) {
    previewLog.warnOnce('hand-provider-fail', 'motion', '笔画艺术字：读取汉字笔画数据失败，汉字暂用字库兜底', {
      detail: error instanceof Error ? error.message : String(error)
    })
    return
  }
  for (const ch of need) {
    const raw = got?.[ch]
    hanziRaw.set(ch, raw && Array.isArray(raw.medians) && Array.isArray(raw.strokes) && raw.medians.length ? raw : null)
  }
}

// ---------------------------------------------------------------------------
// 内置单线字形（拉丁 / 数字 / 标点）
// 坐标 0..100：基线 y=78，x 高 45，大写顶 18，降部到 96。E cx cy rx ry 起角 终角 = 椭圆弧（度，y 向下）
// ---------------------------------------------------------------------------

const LATIN: Record<string, [number, string]> = {
  A: [66, 'M8 78 L33 18 L58 78 M17 57 L49 57'],
  B: [60, 'M12 78 L12 18 L34 18 C50 18 50 46 34 46 L12 46 M34 46 C55 46 55 78 34 78 L12 78'],
  C: [66, 'E40 48 27 30 318 42'],
  D: [62, 'M12 78 L12 18 L28 18 C62 18 62 78 28 78 L12 78'],
  E: [56, 'M50 18 L12 18 L12 78 L50 78 M12 47 L42 47'],
  F: [52, 'M50 18 L12 18 L12 78 M12 47 L42 47'],
  G: [70, 'E40 48 27 30 318 25 L67 50 L48 50'],
  H: [66, 'M12 18 L12 78 M54 18 L54 78 M12 47 L54 47'],
  I: [26, 'M13 18 L13 78'],
  J: [56, 'M46 18 L46 62 C46 82 16 82 12 64'],
  K: [60, 'M12 18 L12 78 M52 18 L13 54 M26 42 L54 78'],
  L: [52, 'M12 18 L12 78 L48 78'],
  M: [74, 'M10 78 L12 18 L37 60 L62 18 L64 78'],
  N: [66, 'M12 78 L12 18 L54 78 L54 18'],
  O: [72, 'E38 48 27 30 270 -90'],
  P: [58, 'M12 78 L12 18 L34 18 C54 18 54 50 34 50 L12 50'],
  Q: [72, 'E38 48 27 30 270 -90 M46 62 L66 82'],
  R: [60, 'M12 78 L12 18 L34 18 C54 18 54 50 34 50 L12 50 M30 50 L56 78'],
  S: [60, 'M52 26 C44 14 14 14 14 32 C14 50 52 44 52 62 C52 82 18 84 10 70'],
  T: [60, 'M8 18 L58 18 M33 18 L33 78'],
  U: [66, 'M12 18 L12 58 C12 84 54 84 54 58 L54 18'],
  V: [62, 'M8 18 L32 78 L56 18'],
  W: [76, 'M6 18 L20 78 L38 30 L56 78 L70 18'],
  X: [62, 'M10 18 L54 78 M54 18 L10 78'],
  Y: [62, 'M8 18 L32 50 L56 18 M32 50 L32 78'],
  Z: [62, 'M10 18 L54 18 L10 78 L54 78'],
  a: [56, 'E30 61 17 17 330 -30 M47 45 L47 78'],
  b: [54, 'M12 16 L12 78 M12 61 E29 61 17 17 180 540'],
  c: [50, 'E30 61 17 17 320 40'],
  d: [56, 'E30 61 17 17 0 360 M47 16 L47 78'],
  e: [54, 'M13 62 L47 62 E30 62 17 17 0 -305'],
  f: [42, 'M42 20 C34 12 22 16 22 30 L22 78 M10 46 L36 46'],
  g: [56, 'E30 61 17 17 330 -30 M47 45 L47 86 C47 102 18 102 14 92'],
  h: [56, 'M12 16 L12 78 M12 58 C14 42 46 40 46 58 L46 78'],
  i: [26, 'M13 46 L13 78 M13 30 L13 32'],
  j: [32, 'M22 46 L22 88 C22 100 10 100 6 94 M22 30 L22 32'],
  k: [50, 'M12 16 L12 78 M42 45 L13 66 M24 58 L46 78'],
  l: [26, 'M13 16 L13 78'],
  m: [68, 'M10 78 L10 46 M10 56 C12 42 34 42 34 56 L34 78 M34 56 C36 42 58 42 58 56 L58 78'],
  n: [56, 'M12 78 L12 46 M12 58 C14 42 46 40 46 58 L46 78'],
  o: [58, 'E29 61 17 17 270 -90'],
  p: [56, 'M12 46 L12 96 M12 61 E29 61 17 17 180 540'],
  q: [56, 'E30 61 17 17 0 360 M47 46 L47 96'],
  r: [42, 'M12 78 L12 46 M12 58 C16 44 30 42 40 47'],
  s: [50, 'M42 50 C36 42 14 42 14 53 C14 63 42 58 42 69 C42 82 16 82 10 72'],
  t: [42, 'M22 24 L22 70 C22 80 32 80 38 76 M10 46 L36 46'],
  u: [56, 'M12 46 L12 64 C12 82 46 82 46 64 M46 46 L46 78'],
  v: [54, 'M8 46 L28 78 L48 46'],
  w: [64, 'M6 46 L18 78 L32 52 L46 78 L58 46'],
  x: [52, 'M10 46 L44 78 M44 46 L10 78'],
  y: [54, 'M8 46 L29 78 M50 46 L24 97'],
  z: [52, 'M10 46 L44 46 L10 78 L44 78'],
  '0': [64, 'E32 48 21 30 270 -90'],
  '1': [48, 'M16 30 L30 18 L30 78'],
  '2': [62, 'M12 32 C14 12 52 12 52 32 C52 50 12 62 12 78 L54 78'],
  '3': [62, 'M14 24 C24 12 52 14 50 32 C48 46 30 46 28 46 C50 46 56 58 52 68 C46 84 16 82 12 70'],
  '4': [62, 'M42 78 L42 18 L8 60 L56 60'],
  '5': [62, 'M50 18 L18 18 L14 46 C34 38 54 46 52 62 C50 82 18 82 12 70'],
  '6': [62, 'M48 22 C40 14 16 14 14 42 C12 70 20 80 33 80 C46 80 52 70 52 61 C52 50 44 43 33 43 C22 43 14 52 14 60'],
  '7': [60, 'M10 18 L54 18 L26 78'],
  '8': [64, 'E32 32 15 14 90 450 E32 62 19 16 270 630'],
  '9': [62, 'E32 36 19 18 0 360 C51 62 42 80 18 78'],
  '!': [28, 'M14 18 L14 60 M14 75 L14 77'],
  '?': [56, 'M12 28 C14 10 48 10 48 30 C48 46 28 46 28 60 M28 75 L28 77'],
  '.': [26, 'M13 75 L13 77'],
  ',': [26, 'M15 73 L9 88'],
  ':': [26, 'M13 48 L13 50 M13 75 L13 77'],
  ';': [28, 'M15 48 L15 50 M15 73 L9 88'],
  '-': [48, 'M10 54 L38 54'],
  '+': [56, 'M10 52 L46 52 M28 34 L28 70'],
  '=': [56, 'M10 44 L46 44 M10 60 L46 60'],
  '%': [64, 'E16 28 9 10 270 -90 M52 18 L12 78 E48 68 9 10 270 -90'],
  '(': [34, 'M28 12 C10 32 10 70 28 92'],
  ')': [34, 'M6 12 C24 32 24 70 6 92'],
  '"': [38, 'M12 18 L12 32 M26 18 L26 32'],
  "'": [26, 'M13 18 L13 32'],
  '/': [52, 'M44 14 L10 88'],
  '~': [62, 'M8 54 C16 42 26 42 32 52 C38 62 48 62 56 50'],
  '*': [54, 'M27 24 L27 52 M15 31 L39 45 M39 31 L15 45'],
  '_': [58, 'M4 84 L54 84'],
  '<': [52, 'M44 30 L10 52 L44 74'],
  '>': [52, 'M8 30 L42 52 L8 74'],
  '&': [62, 'M54 78 C30 56 14 40 22 26 C30 12 46 18 42 30 C38 42 12 50 12 64 C12 82 40 84 54 58'],
  '#': [62, 'M22 22 L16 78 M44 22 L38 78 M8 40 L56 40 M6 60 L54 60'],
  '@': [80, 'E40 52 12 13 0 360 M52 44 L52 60 C52 70 66 70 68 56 C72 34 56 20 40 20 C22 20 10 36 10 52 C10 70 24 84 42 84 C52 84 60 80 64 76']
}
/** 全角标点 → 半角字形，按一个汉字宽排（居中或靠左下） */
const FULLWIDTH: Record<string, [string, 'center' | 'low']> = {
  '，': [',', 'low'],
  '。': ['°', 'low'],
  '、': [',', 'low'],
  '！': ['!', 'center'],
  '？': ['?', 'center'],
  '：': [':', 'center'],
  '；': [';', 'center'],
  '“': ['"', 'center'],
  '”': ['"', 'center'],
  '‘': ["'", 'center'],
  '’': ["'", 'center'],
  '（': ['(', 'center'],
  '）': [')', 'center'],
  '—': ['-', 'center'],
  '～': ['~', 'center'],
  '…': ['…', 'center'],
  '·': ['·', 'center'],
  '《': ['<', 'center'],
  '》': ['>', 'center']
}
const EXTRA_LATIN: Record<string, [number, string]> = {
  '°': [26, 'E13 70 7 7 270 -90'],
  '…': [70, 'M14 75 L14 77 M35 75 L35 77 M56 75 L56 77'],
  '·': [26, 'M13 50 L13 52']
}

// ---------------------------------------------------------------------------
// 路径解析：SVG（M L H V Q T C S A Z，大小写都认）+ 扩展 E（椭圆弧）
// ---------------------------------------------------------------------------

function arcPoints(x1: number, y1: number, rx: number, ry: number, phiDeg: number, fa: number, fs: number, x2: number, y2: number): Pt[] {
  if (!rx || !ry) return [[x2, y2]]
  const phi = (phiDeg * Math.PI) / 180
  const cos = Math.cos(phi)
  const sin = Math.sin(phi)
  const dx = (x1 - x2) / 2
  const dy = (y1 - y2) / 2
  const x1p = cos * dx + sin * dy
  const y1p = -sin * dx + cos * dy
  let Rx = Math.abs(rx)
  let Ry = Math.abs(ry)
  const lam = (x1p * x1p) / (Rx * Rx) + (y1p * y1p) / (Ry * Ry)
  if (lam > 1) {
    Rx *= Math.sqrt(lam)
    Ry *= Math.sqrt(lam)
  }
  const num = Rx * Rx * Ry * Ry - Rx * Rx * y1p * y1p - Ry * Ry * x1p * x1p
  const den = Rx * Rx * y1p * y1p + Ry * Ry * x1p * x1p
  let co = den > 0 ? Math.sqrt(Math.max(0, num / den)) : 0
  if (fa === fs) co = -co
  const cxp = (co * Rx * y1p) / Ry
  const cyp = (-co * Ry * x1p) / Rx
  const cx = cos * cxp - sin * cyp + (x1 + x2) / 2
  const cy = sin * cxp + cos * cyp + (y1 + y2) / 2
  const ang = (ux: number, uy: number, vx: number, vy: number): number => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)
  const th1 = ang(1, 0, (x1p - cxp) / Rx, (y1p - cyp) / Ry)
  let dth = ang((x1p - cxp) / Rx, (y1p - cyp) / Ry, (-x1p - cxp) / Rx, (-y1p - cyp) / Ry)
  if (!fs && dth > 0) dth -= Math.PI * 2
  else if (fs && dth < 0) dth += Math.PI * 2
  const n = Math.max(4, Math.ceil(Math.abs(dth) / (Math.PI / 12)))
  const out: Pt[] = []
  for (let k = 1; k <= n; k += 1) {
    const t = th1 + (dth * k) / n
    out.push([cx + Rx * Math.cos(t) * cos - Ry * Math.sin(t) * sin, cy + Rx * Math.cos(t) * sin + Ry * Math.sin(t) * cos])
  }
  return out
}

/** 解析成若干笔（子路径 → 折线），坐标原样（调用方再换算） */
function parsePathStrokes(d: string): Pt[][] {
  const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) ?? []
  const out: Pt[][] = []
  let cur: Pt[] | null = null
  let x = 0
  let y = 0
  let sx = 0
  let sy = 0
  let lcx = 0
  let lcy = 0
  let lastCmd = ''
  let cmd = ''
  let i = 0
  const isCmd = (t: string | undefined): boolean => t !== undefined && /^[a-zA-Z]$/.test(t)
  const more = (): boolean => i < tokens.length && !isCmd(tokens[i])
  const num = (): number => {
    const v = Number(tokens[i])
    i += 1
    return Number.isFinite(v) ? v : 0
  }
  const ensure = (): Pt[] => {
    if (!cur) {
      cur = [[x, y]]
      out.push(cur)
    }
    return cur
  }
  const push = (px: number, py: number): void => {
    ensure().push([px, py])
    x = px
    y = py
  }
  while (i < tokens.length) {
    if (isCmd(tokens[i])) {
      cmd = tokens[i]
      i += 1
    } else if (!cmd) {
      i += 1
      continue
    }
    const rel = cmd !== cmd.toUpperCase()
    const C = cmd.toUpperCase()
    const ox = rel ? x : 0
    const oy = rel ? y : 0
    if (C === 'Z') {
      if (cur && (Math.abs(x - sx) > 1e-6 || Math.abs(y - sy) > 1e-6)) push(sx, sy)
      x = sx
      y = sy
      cur = null
      lastCmd = 'Z'
      cmd = ''
      continue
    }
    if (!more()) {
      cmd = ''
      continue
    }
    switch (C) {
      case 'M': {
        x = ox + num()
        y = oy + (more() ? num() : 0)
        sx = x
        sy = y
        cur = [[x, y]]
        out.push(cur)
        cmd = rel ? 'l' : 'L'
        break
      }
      case 'L':
        push(ox + num(), oy + (more() ? num() : 0))
        break
      case 'H':
        push(ox + num(), y)
        break
      case 'V':
        push(x, (rel ? y : 0) + num())
        break
      case 'Q':
      case 'T': {
        let cx: number
        let cy: number
        if (C === 'Q') {
          cx = ox + num()
          cy = oy + num()
        } else {
          const smooth = lastCmd === 'Q' || lastCmd === 'T'
          cx = smooth ? 2 * x - lcx : x
          cy = smooth ? 2 * y - lcy : y
        }
        const ex = ox + num()
        const ey = oy + (more() ? num() : 0)
        const x0 = x
        const y0 = y
        for (let k = 1; k <= 10; k += 1) {
          const t = k / 10
          const u = 1 - t
          push(u * u * x0 + 2 * u * t * cx + t * t * ex, u * u * y0 + 2 * u * t * cy + t * t * ey)
        }
        lcx = cx
        lcy = cy
        break
      }
      case 'C':
      case 'S': {
        let c1x: number
        let c1y: number
        if (C === 'C') {
          c1x = ox + num()
          c1y = oy + num()
        } else {
          const smooth = lastCmd === 'C' || lastCmd === 'S'
          c1x = smooth ? 2 * x - lcx : x
          c1y = smooth ? 2 * y - lcy : y
        }
        const c2x = ox + num()
        const c2y = oy + num()
        const ex = ox + num()
        const ey = oy + (more() ? num() : 0)
        const x0 = x
        const y0 = y
        for (let k = 1; k <= 14; k += 1) {
          const t = k / 14
          const u = 1 - t
          push(
            u * u * u * x0 + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t * t * t * ex,
            u * u * u * y0 + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t * t * t * ey
          )
        }
        lcx = c2x
        lcy = c2y
        break
      }
      case 'A': {
        const rx = num()
        const ry = num()
        const rot = num()
        const fa = num()
        const fs = num()
        const ex = ox + num()
        const ey = oy + (more() ? num() : 0)
        for (const p of arcPoints(x, y, rx, ry, rot, fa ? 1 : 0, fs ? 1 : 0, ex, ey)) push(p[0], p[1])
        break
      }
      case 'E': {
        // 扩展：E cx cy rx ry 起角 终角（度）——离当前点远就另起一笔
        const cx = num()
        const cy = num()
        const rx = num()
        const ry = num()
        const a0 = num()
        const a1 = more() ? num() : a0 + 360
        const n = Math.max(8, Math.ceil(Math.abs(a1 - a0) / 9))
        const sxp = cx + rx * Math.cos((a0 * Math.PI) / 180)
        const syp = cy + ry * Math.sin((a0 * Math.PI) / 180)
        if (!cur || Math.hypot(sxp - x, syp - y) > 1.5) {
          cur = [[sxp, syp]]
          out.push(cur)
          sx = sxp
          sy = syp
        }
        x = sxp
        y = syp
        for (let k = 1; k <= n; k += 1) {
          const a = ((a0 + ((a1 - a0) * k) / n) * Math.PI) / 180
          push(cx + rx * Math.cos(a), cy + ry * Math.sin(a))
        }
        break
      }
      default:
        // 不认识的命令：吃掉一个数，避免死循环
        num()
        break
    }
    lastCmd = C
  }
  return out.filter((s) => s.length >= 1)
}

// ---------------------------------------------------------------------------
// 几何
// ---------------------------------------------------------------------------

/** 均匀弧长重采样（em） */
const STEP = 0.008

function cumulative(p: Pt[]): number[] {
  const out = [0]
  for (let i = 1; i < p.length; i += 1) out.push(out[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]))
  return out
}

function resample(p: Pt[], step: number): Pt[] {
  if (p.length < 2) return p.slice()
  const cum = cumulative(p)
  const total = cum[cum.length - 1]
  if (total < step) return [p[0], p[p.length - 1]]
  const n = Math.max(2, Math.round(total / step) + 1)
  const out: Pt[] = []
  let j = 1
  for (let k = 0; k < n; k += 1) {
    const s = (total * k) / (n - 1)
    while (j < cum.length - 1 && cum[j] < s) j += 1
    const seg = cum[j] - cum[j - 1] || 1e-9
    const t = Math.min(1, Math.max(0, (s - cum[j - 1]) / seg))
    out.push([p[j - 1][0] + (p[j][0] - p[j - 1][0]) * t, p[j - 1][1] + (p[j][1] - p[j - 1][1]) * t])
  }
  return out
}

/** 向心 Catmull-Rom：过控制点的平滑曲线（汉字中线点很稀，要它才不僵） */
function smoothCR(p: Pt[], per: number): Pt[] {
  if (p.length < 3) return p.slice()
  const ext: Pt[] = [
    [2 * p[0][0] - p[1][0], 2 * p[0][1] - p[1][1]],
    ...p,
    [2 * p[p.length - 1][0] - p[p.length - 2][0], 2 * p[p.length - 1][1] - p[p.length - 2][1]]
  ]
  const tj = (ti: number, a: Pt, b: Pt): number => ti + Math.max(1e-5, Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])))
  const out: Pt[] = [p[0]]
  for (let i = 1; i < ext.length - 2; i += 1) {
    const p0 = ext[i - 1]
    const p1 = ext[i]
    const p2 = ext[i + 1]
    const p3 = ext[i + 2]
    const t0 = 0
    const t1 = tj(t0, p0, p1)
    const t2 = tj(t1, p1, p2)
    const t3 = tj(t2, p2, p3)
    for (let k = 1; k <= per; k += 1) {
      const t = t1 + ((t2 - t1) * k) / per
      const lerp2 = (a: Pt, b: Pt, ta: number, tb: number): Pt => {
        const d = tb - ta || 1e-9
        return [((tb - t) * a[0] + (t - ta) * b[0]) / d, ((tb - t) * a[1] + (t - ta) * b[1]) / d]
      }
      const A1 = lerp2(p0, p1, t0, t1)
      const A2 = lerp2(p1, p2, t1, t2)
      const A3 = lerp2(p2, p3, t2, t3)
      const B1 = lerp2(A1, A2, t0, t2)
      const B2 = lerp2(A2, A3, t1, t3)
      out.push(lerp2(B1, B2, t1, t2))
    }
  }
  return out
}

/** 折线前 len 长度那一段 */
function prefix(p: Pt[], cum: number[], len: number): Pt[] {
  if (len >= cum[cum.length - 1]) return p
  const out: Pt[] = [p[0]]
  for (let i = 1; i < p.length; i += 1) {
    if (cum[i] >= len) {
      const seg = cum[i] - cum[i - 1] || 1e-9
      const t = (len - cum[i - 1]) / seg
      out.push([p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t])
      return out
    }
    out.push(p[i])
  }
  return out
}

function normals(p: Pt[]): Pt[] {
  const n = p.length
  const out: Pt[] = []
  for (let i = 0; i < n; i += 1) {
    const a = p[Math.max(0, i - 1)]
    const b = p[Math.min(n - 1, i + 1)]
    const tx = b[0] - a[0]
    const ty = b[1] - a[1]
    const l = Math.hypot(tx, ty) || 1
    out.push([-ty / l, tx / l])
  }
  return out
}

function hash1(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123
  return x - Math.floor(x)
}

/** 平滑一维噪声 -1..1 */
function noise1(x: number, seed: number): number {
  const i = Math.floor(x)
  const f = x - i
  const u = f * f * (3 - 2 * f)
  const a = hash1(i + seed * 17.31)
  const b = hash1(i + 1 + seed * 17.31)
  return (a + (b - a) * u) * 2 - 1
}

function rand(i: number, k: number, seed: number): number {
  return hash1(i * 13.37 + k * 71.71 + seed * 3.913)
}

const smooth01 = (t: number): number => {
  const u = Math.min(1, Math.max(0, t))
  return u * u * (3 - 2 * u)
}

// ---------------------------------------------------------------------------
// 字形
// ---------------------------------------------------------------------------

type Kind = 'dot' | 'h' | 'v' | 'pie' | 'na' | 'ti' | 'hook' | 'curve' | 'swoosh'

interface GStroke {
  pts: Pt[]
  cum: number[]
  len: number
  kind: Kind
  /** 真实笔画轮廓（汉字，em） */
  outline: Pt[] | null
}

interface Glyph {
  strokes: GStroke[]
  /** 字宽（em） */
  adv: number
  /** 没有笔画数据，用字库文字兜底 */
  fallback: boolean
}

function classify(p: Pt[], len: number): Kind {
  if (len < 0.075) return 'dot'
  const a = p[0]
  const b = p[p.length - 1]
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  if (len > 0.25 && p.length > 8) {
    const m = p[Math.floor(p.length * 0.5)]
    const q = p[Math.floor(p.length * 0.84)]
    const d1x = q[0] - m[0]
    const d1y = q[1] - m[1]
    const d2x = b[0] - q[0]
    const d2y = b[1] - q[1]
    const l1 = Math.hypot(d1x, d1y)
    const l2 = Math.hypot(d2x, d2y)
    if (l1 > 1e-4 && l2 > 1e-4 && (d1x * d2x + d1y * d2y) / (l1 * l2) < 0.25) return 'hook'
  }
  if (len < 0.14 && dx > 0 && dy > 0) return 'dot'
  if (Math.abs(dy) <= Math.abs(dx) * 0.42) return dx > 0 ? 'h' : 'curve'
  if (Math.abs(dx) <= Math.abs(dy) * 0.36) return dy > 0 ? 'v' : 'curve'
  if (dy < 0) return dx > 0 ? 'ti' : 'curve'
  return dx < 0 ? 'pie' : 'na'
}

function makeStroke(raw: Pt[], smoothIt: boolean, outline: Pt[] | null): GStroke | null {
  const pts0: Pt[] = []
  for (const p of raw) {
    const last = pts0[pts0.length - 1]
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 1e-5) pts0.push(p)
  }
  if (!pts0.length) return null
  let pts = pts0.length === 1 ? [pts0[0], [pts0[0][0] + 0.004, pts0[0][1] + 0.004] as Pt] : pts0
  if (smoothIt && pts.length >= 3) pts = smoothCR(pts, 6)
  pts = resample(pts, STEP)
  const cum = cumulative(pts)
  const len = cum[cum.length - 1]
  return { pts, cum, len, kind: classify(pts, len), outline }
}

const glyphCache = new Map<string, Glyph | null>()

function latinGlyph(def: [number, string], dx = 0, dy = 0, adv?: number): Glyph {
  const strokes: GStroke[] = []
  for (const s of parsePathStrokes(def[1])) {
    const st = makeStroke(
      s.map((p) => [(p[0] + dx) / 100, (p[1] + dy) / 100] as Pt),
      false,
      null
    )
    if (st) strokes.push(st)
  }
  return { strokes, adv: adv ?? def[0] / 100, fallback: false }
}

function glyphOf(ch: string): Glyph | null {
  if (glyphCache.has(ch)) return glyphCache.get(ch) ?? null
  let g: Glyph | null = null
  if (ch === ' ') g = { strokes: [], adv: 0.32, fallback: false }
  else if (ch === '\u3000') g = { strokes: [], adv: 1, fallback: false }
  else if (LATIN[ch]) g = latinGlyph(LATIN[ch])
  else if (EXTRA_LATIN[ch]) g = latinGlyph(EXTRA_LATIN[ch])
  else if (FULLWIDTH[ch]) {
    const [base, place] = FULLWIDTH[ch]
    const def = LATIN[base] ?? EXTRA_LATIN[base]
    if (def) g = latinGlyph(def, place === 'low' ? 14 : (100 - def[0]) / 2, place === 'low' ? 6 : 0, 1)
  } else if (CJK.test(ch)) {
    const raw = hanziRaw.get(ch)
    if (!raw) {
      // 查过确实没有 → 字库兜底并记住；还没查到（没有数据源）→ 兜底但不记，装上来源后重查
      const fb: Glyph = { strokes: [], adv: 1, fallback: true }
      if (hanziRaw.has(ch)) glyphCache.set(ch, fb)
      return fb
    }
    const strokes: GStroke[] = []
    raw.medians.forEach((median, index) => {
      const pts = median.map((p) => [p[0] / 1024, (900 - p[1]) / 1024] as Pt)
      const outlinePolys = raw.strokes[index] ? parsePathStrokes(raw.strokes[index]) : []
      const outline = outlinePolys.length ? outlinePolys[0].map((p) => [p[0] / 1024, (900 - p[1]) / 1024] as Pt) : null
      const st = makeStroke(pts, true, outline)
      if (st) strokes.push(st)
    })
    g = { strokes, adv: 1, fallback: false }
  } else {
    // emoji / 其它文字：字库兜底
    g = { strokes: [], adv: /[\u0000-\u024f]/.test(ch) ? 0.6 : 1, fallback: true }
  }
  glyphCache.set(ch, g)
  return g
}

/** 一段文字（或自定义路径）共多少笔：给「书写时长」估算用 */
export function handStrokeCount(text: string, d = ''): number {
  if (d.trim()) return parsePathStrokes(d).length
  const chars = [...text].filter((ch) => ch !== '\n')
  ensureHanzi(chars)
  let n = 0
  for (const ch of chars) {
    const g = glyphOf(ch)
    n += g ? Math.max(g.fallback ? 1 : 0, g.strokes.length) : 0
  }
  return n
}

/** 默认书写时长（秒）：每笔约 0.07 秒，0.6..3.2 秒之间 */
export function handWriteSeconds(text: string, d = ''): number {
  return Math.min(3.2, Math.max(0.6, handStrokeCount(text, d) * 0.07 + 0.2))
}

// ---------------------------------------------------------------------------
// 排版
// ---------------------------------------------------------------------------

interface LItem {
  ch: string
  glyph: Glyph
  x: number
  y: number
  ci: number
  li: number
}

interface Layout {
  items: LItem[]
  w: number
  h: number
  lines: Array<{ x0: number; x1: number; y: number }>
}

function layoutOf(spec: HandTextSpec): Layout {
  if (spec.d.trim()) {
    const strokes: GStroke[] = []
    for (const s of parsePathStrokes(spec.d)) {
      const st = makeStroke(s.map((p) => [p[0] / 100, p[1] / 100] as Pt), false, null)
      if (st) strokes.push(st)
    }
    return { items: [{ ch: '', glyph: { strokes, adv: 1, fallback: false }, x: 0, y: 0, ci: 0, li: 0 }], w: 1, h: 1, lines: [{ x0: 0, x1: 1, y: 0 }] }
  }
  const rows = spec.text.split('\n')
  ensureHanzi([...spec.text])
  const items: LItem[] = []
  const lines: Layout['lines'] = []
  let ci = 0
  if (spec.vertical) {
    // 竖排：一列一行文案，列从右往左
    const cols = rows.map((row) => [...row].map((ch) => glyphOf(ch) ?? { strokes: [], adv: 1, fallback: true }))
    const colW = 1 + spec.spacing + 0.18
    const heights = cols.map((col) => col.length * (1 + spec.spacing) - spec.spacing)
    const h = Math.max(1, ...heights)
    const w = cols.length * colW - 0.18
    cols.forEach((col, li) => {
      const x = w - 1 - li * colW
      const y0 = spec.align === 'left' ? 0 : spec.align === 'right' ? h - heights[li] : (h - heights[li]) / 2
      col.forEach((glyph, k) => {
        items.push({ ch: [...rows[li]][k], glyph, x: x + (1 - glyph.adv) / 2, y: y0 + k * (1 + spec.spacing), ci, li })
        ci += 1
      })
      lines.push({ x0: x, x1: x + 1, y: y0 + heights[li] - 1 })
    })
    return { items, w: Math.max(1, w), h, lines }
  }
  const widths: number[] = []
  const glyphRows = rows.map((row) => {
    const gs = [...row].map((ch) => ({ ch, glyph: glyphOf(ch) ?? { strokes: [], adv: 1, fallback: true } }))
    widths.push(gs.reduce((sum, g) => sum + g.glyph.adv, 0) + Math.max(0, gs.length - 1) * spec.spacing)
    return gs
  })
  const w = Math.max(0.2, ...widths)
  const h = (rows.length - 1) * spec.lineHeight + 1
  glyphRows.forEach((gs, li) => {
    let x = spec.align === 'left' ? 0 : spec.align === 'right' ? w - widths[li] : (w - widths[li]) / 2
    const x0 = x
    const y = li * spec.lineHeight
    for (const g of gs) {
      items.push({ ch: g.ch, glyph: g.glyph, x, y, ci, li })
      ci += 1
      x += g.glyph.adv + spec.spacing
    }
    lines.push({ x0, x1: x0 + widths[li], y })
  })
  return { items, w, h, lines }
}

/** 文字块的尺寸（本地单位，和 size 同一单位） */
export function measureHandText(spec: HandTextSpec): { w: number; h: number } {
  const L = layoutOf(spec)
  return { w: L.w * spec.size, h: L.h * spec.size }
}

// ---------------------------------------------------------------------------
// 绘制
// ---------------------------------------------------------------------------

type M6 = [number, number, number, number, number, number]

function mul(m: M6, n: M6): M6 {
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5]
  ]
}

function apply(m: M6, p: Pt): Pt {
  return [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]]
}

/** 一个字的 em → 画布像素矩阵（错落、波浪、倾斜都在这里） */
function charMatrix(spec: HandTextSpec, item: LItem, em: number, ox: number, oy: number): { m: M6; scale: number } {
  const s = spec.seed
  const messy = Math.max(0, spec.messy)
  const rot = messy * (rand(item.ci, 1, s) - 0.5) * 2 * 0.26
  const sc = 1 + messy * (rand(item.ci, 2, s) - 0.5) * 2 * 0.18
  const dy = messy * (rand(item.ci, 3, s) - 0.5) * 2 * 0.1 + spec.wave * 0.12 * Math.sin(item.ci * 1.15 + 0.6)
  const dx = messy * (rand(item.ci, 4, s) - 0.5) * 0.05
  const adv = item.glyph.adv
  const skew = Math.tan((Math.max(-40, Math.min(40, spec.slant)) * Math.PI) / 180)
  const cos = Math.cos(rot)
  const sin = Math.sin(rot)
  const T: M6 = [1, 0, 0, 1, ox + (item.x + adv / 2 + dx) * em, oy + (item.y + 0.5 + dy) * em]
  const R: M6 = [cos, sin, -sin, cos, 0, 0]
  const S: M6 = [sc * em, 0, 0, sc * em, 0, 0]
  const K: M6 = [1, 0, -skew, 1, 0, 0]
  const P: M6 = [1, 0, 0, 1, -adv / 2, -0.5]
  return { m: mul(mul(mul(mul(T, R), S), K), P), scale: sc * em }
}

const PROFILES: Record<Kind, Array<[number, number]>> = {
  dot: [[0, 0.5], [0.55, 1.3], [0.85, 1.15], [1, 0.8]],
  h: [[0, 1.18], [0.12, 0.86], [0.7, 0.8], [0.9, 1.02], [1, 0.92]],
  v: [[0, 1.15], [0.12, 0.95], [0.85, 0.9], [1, 0.7]],
  pie: [[0, 1.08], [0.2, 0.98], [1, 0.12]],
  ti: [[0, 1.25], [1, 0.15]],
  na: [[0, 0.55], [0.35, 0.9], [0.8, 1.42], [0.92, 1.05], [1, 0.25]],
  hook: [[0, 1.1], [0.12, 0.92], [0.8, 0.92], [0.86, 1.02], [1, 0.12]],
  curve: [[0, 0.95], [0.15, 1], [0.85, 0.95], [1, 0.55]],
  swoosh: [[0, 0.25], [0.3, 1.25], [0.75, 0.9], [1, 0.04]]
}

function profileAt(kind: Kind, t: number): number {
  const ks = PROFILES[kind]
  if (t <= ks[0][0]) return ks[0][1]
  for (let i = 1; i < ks.length; i += 1) {
    if (t <= ks[i][0]) {
      const u = (t - ks[i - 1][0]) / (ks[i][0] - ks[i - 1][0] || 1)
      return ks[i - 1][1] + (ks[i][1] - ks[i - 1][1]) * u
    }
  }
  return ks[ks.length - 1][1]
}

/**
 * 偏移边去「燕尾」：急转弯内侧的偏移线会往回打结，nonzero 填充下结里会变成空洞。
 * 只保留沿笔画方向前进的点，内角被一条短斜边切平（看起来就是笔锋转折）。
 */
function pruneSide(side: Pt[], pts: Pt[]): Pt[] {
  const n = side.length
  const out: Pt[] = [side[0]]
  for (let i = 1; i < n; i += 1) {
    const a = pts[Math.max(0, i - 1)]
    const b = pts[Math.min(n - 1, i + 1)]
    const last = out[out.length - 1]
    if ((side[i][0] - last[0]) * (b[0] - a[0]) + (side[i][1] - last[1]) * (b[1] - a[1]) > 0 || i === n - 1) out.push(side[i])
  }
  return out
}

/** 变宽笔带（左右偏移 + 圆头），画布像素 */
function ribbonPath(pts: Pt[], ws: number[], roundStart: boolean, roundEnd: boolean): Path2D {
  const n = pts.length
  const path = new Path2D()
  if (n < 2) return path
  const nm = normals(pts)
  const left0: Pt[] = []
  const right0: Pt[] = []
  for (let i = 0; i < n; i += 1) {
    const h = Math.max(0.05, ws[i] / 2)
    left0.push([pts[i][0] + nm[i][0] * h, pts[i][1] + nm[i][1] * h])
    right0.push([pts[i][0] - nm[i][0] * h, pts[i][1] - nm[i][1] * h])
  }
  const left = pruneSide(left0, pts)
  const right = pruneSide(right0, pts)
  path.moveTo(left[0][0], left[0][1])
  for (let i = 1; i < left.length; i += 1) path.lineTo(left[i][0], left[i][1])
  const tEnd = Math.atan2(pts[n - 1][1] - pts[n - 2][1], pts[n - 1][0] - pts[n - 2][0])
  if (roundEnd) path.arc(pts[n - 1][0], pts[n - 1][1], Math.max(0.05, ws[n - 1] / 2), tEnd + Math.PI / 2, tEnd - Math.PI / 2, true)
  else path.lineTo(right[right.length - 1][0], right[right.length - 1][1])
  for (let i = right.length - 1; i >= 0; i -= 1) path.lineTo(right[i][0], right[i][1])
  const t0 = Math.atan2(pts[1][1] - pts[0][1], pts[1][0] - pts[0][0])
  if (roundStart) path.arc(pts[0][0], pts[0][1], Math.max(0.05, ws[0] / 2), t0 - Math.PI / 2, t0 - (Math.PI * 3) / 2, true)
  path.closePath()
  return path
}

function polyPath(pts: Pt[]): Path2D {
  const path = new Path2D()
  if (!pts.length) return path
  path.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < pts.length; i += 1) path.lineTo(pts[i][0], pts[i][1])
  if (pts.length === 1) path.lineTo(pts[0][0] + 0.01, pts[0][1])
  return path
}

function closedPath(pts: Pt[]): Path2D {
  const path = polyPath(pts)
  path.closePath()
  return path
}

function hexRgb(color: string): [number, number, number] | null {
  const m = color.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i)
  if (m) {
    const raw = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1]
    const n = Number.parseInt(raw, 16)
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  }
  const r = color.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i)
  return r ? [Number(r[1]), Number(r[2]), Number(r[3])] : null
}

function mixColor(a: string, b: string, t: number): string {
  const x = hexRgb(a) ?? [255, 255, 255]
  const y = hexRgb(b) ?? [255, 255, 255]
  const k = Math.min(1, Math.max(0, t))
  return `rgb(${Math.round(x[0] + (y[0] - x[0]) * k)},${Math.round(x[1] + (y[1] - x[1]) * k)},${Math.round(x[2] + (y[2] - x[2]) * k)})`
}

/** 装饰形状（点画替换） */
function decorPath(kind: HandDot, cx: number, cy: number, r: number, rot: number): Path2D {
  const p = new Path2D()
  const cos = Math.cos(rot)
  const sin = Math.sin(rot)
  const at = (x: number, y: number): Pt => [cx + x * cos - y * sin, cy + x * sin + y * cos]
  const poly = (pts: Pt[]): void => {
    pts.forEach((q, i) => (i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1])))
    p.closePath()
  }
  if (kind === 'heart') {
    const pts: Pt[] = []
    for (let k = 0; k < 40; k += 1) {
      const t = (k / 40) * Math.PI * 2
      const x = 16 * Math.sin(t) ** 3
      const y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))
      pts.push(at((x / 17) * r, (y / 17) * r + r * 0.08))
    }
    poly(pts)
  } else if (kind === 'star' || kind === 'sparkle') {
    const pts: Pt[] = []
    const n = kind === 'star' ? 5 : 4
    const inner = kind === 'star' ? 0.45 : 0.22
    for (let k = 0; k < n * 2; k += 1) {
      const a = -Math.PI / 2 + (k * Math.PI) / n
      const rr = k % 2 ? r * inner : r
      pts.push(at(Math.cos(a) * rr, Math.sin(a) * rr))
    }
    poly(pts)
  } else if (kind === 'flower') {
    for (let k = 0; k < 5; k += 1) {
      const a = (k / 5) * Math.PI * 2 + rot
      p.moveTo(cx + Math.cos(a) * r * 0.5 + r * 0.42, cy + Math.sin(a) * r * 0.5)
      p.arc(cx + Math.cos(a) * r * 0.5, cy + Math.sin(a) * r * 0.5, r * 0.42, 0, Math.PI * 2)
    }
  } else {
    p.moveTo(cx + r, cy)
    p.arc(cx, cy, r, 0, Math.PI * 2)
  }
  return p
}

const DECOR_DEFAULT: Record<HandDot, string> = {
  none: '#ff4d6d',
  heart: '#ff4d6d',
  star: '#ffd23a',
  circle: '#ff7a00',
  sparkle: '#ffffff',
  flower: '#ff8fc4'
}

interface Job {
  /** 已变换、已抖动、已按书写进度截断的中线（画布像素） */
  pts: Pt[]
  /** 每点笔宽（画布像素，含笔锋） */
  ws: number[]
  /** 本笔已写出比例 */
  f: number
  kind: Kind
  /** 基础笔宽（画布像素） */
  w: number
  color: string | CanvasGradient
  /** 汉字真实轮廓（画布像素） */
  outline: Pt[] | null
  /** 完整中线（描红揭示用） */
  full: Pt[]
  /** 这一笔替换成装饰 */
  decor: HandDot
  decorColor: string
  ci: number
  si: number
  scale: number
  /** 逐字弹出 / 淡入时这一笔的不透明度 */
  alpha: number
}

type StyleFace = 'ribbon' | 'line'
const FACE_OF: Record<HandStyle, StyleFace> = {
  brush: 'ribbon',
  kai: 'ribbon',
  marker: 'ribbon',
  crayon: 'line',
  pen: 'line',
  bubble: 'line',
  neon: 'line',
  dots: 'line',
  block: 'line'
}
/** 线型笔刷的面宽（基础笔宽的倍数） */
const LINE_W: Record<HandStyle, number> = {
  brush: 1,
  kai: 0.95,
  marker: 0.95,
  crayon: 1.05,
  pen: 0.4,
  bubble: 2.05,
  neon: 0.72,
  dots: 1.25,
  block: 1.6
}

/** 剪影：外描边 / 立体侧面都用它（grow = 往外扩的像素） */
function drawSilhouette(g: CanvasRenderingContext2D, job: Job, style: HandStyle, color: string, grow: number): void {
  if (job.pts.length < 1 || job.f <= 0) return
  g.fillStyle = color
  g.strokeStyle = color
  g.lineJoin = 'round'
  g.lineCap = 'round'
  if (job.decor !== 'none') {
    const path = decorJobPath(job)
    g.fill(path)
    if (grow > 0) {
      g.lineWidth = grow * 2
      g.stroke(path)
    }
    return
  }
  if (style === 'kai' && job.outline && job.f >= 0.999) {
    const path = closedPath(job.outline)
    g.fill(path)
    if (grow > 0) {
      g.lineWidth = grow * 2
      g.stroke(path)
    }
    return
  }
  if (FACE_OF[style] === 'ribbon' && style !== 'kai') {
    const round = style !== 'marker' || job.kind === 'dot'
    const path = ribbonPath(job.pts, job.ws, round, round)
    g.fill(path)
    if (grow > 0) {
      g.lineWidth = grow * 2
      g.stroke(path)
    }
    return
  }
  g.lineWidth = Math.max(0.5, job.w * LINE_W[style] + grow * 2)
  g.stroke(polyPath(job.pts))
}

function decorJobPath(job: Job): Path2D {
  const a = job.full[0]
  const b = job.full[job.full.length - 1]
  const cx = (a[0] + b[0]) / 2
  const cy = (a[1] + b[1]) / 2
  const span = Math.hypot(b[0] - a[0], b[1] - a[1])
  const pop = job.f >= 1 ? 1 : 1 + 0.25 * Math.sin(job.f * Math.PI) - (1 - job.f) * 0.9
  const r = Math.max(job.w * 1.25, span * 0.62) * Math.max(0.05, pop)
  return decorPath(job.decor, cx, cy, r, (rand(job.ci, job.si, 7) - 0.5) * 0.6)
}

/** 飞白：沿笔向的细缝，越到笔尾越干 */
function dryStreaks(g: CanvasRenderingContext2D, job: Job, path: Path2D, amount: number, seed: number): void {
  const n = job.pts.length
  if (amount <= 0.01 || n < 5) return
  const nm = normals(job.pts)
  g.save()
  g.clip(path)
  g.globalCompositeOperation = 'destination-out'
  g.lineCap = 'round'
  const K = 9
  for (let k = 0; k < K; k += 1) {
    const o = (k + 0.5) / K - 0.5
    g.lineWidth = Math.max(0.4, job.w * (0.05 + 0.07 * rand(k, job.si, seed)))
    g.beginPath()
    let pen = false
    for (let i = 0; i < n; i += 1) {
      const t = i / Math.max(1, n - 1)
      const tail = job.f * t
      const thr = 1 - amount * (0.18 + 1.05 * tail * tail) * (0.55 + 1.1 * Math.abs(o) * 2)
      const on = noise1(i * 0.17 + k * 9.7 + job.si * 3.3, seed + job.ci) * 0.5 + 0.5 > thr
      const q: Pt = [job.pts[i][0] + nm[i][0] * o * job.ws[i], job.pts[i][1] + nm[i][1] * o * job.ws[i]]
      if (on) {
        if (!pen) g.moveTo(q[0], q[1])
        else g.lineTo(q[0], q[1])
        pen = true
      } else pen = false
    }
    g.stroke()
  }
  g.restore()
}

let grainCanvas: HTMLCanvasElement | null = null
function grainPattern(g: CanvasRenderingContext2D): CanvasPattern | null {
  if (typeof document === 'undefined') return null
  if (!grainCanvas) {
    grainCanvas = document.createElement('canvas')
    grainCanvas.width = 96
    grainCanvas.height = 96
    const c = grainCanvas.getContext('2d')
    if (c) {
      for (let k = 0; k < 900; k += 1) {
        const a = hash1(k * 3.1)
        c.fillStyle = `rgba(0,0,0,${0.35 + 0.65 * hash1(k * 7.7)})`
        const s = 0.6 + 1.6 * hash1(k * 5.3)
        c.fillRect(hash1(k * 1.7) * 96, a * 96, s, s * (0.6 + hash1(k * 9.1)))
      }
    }
  }
  return g.createPattern(grainCanvas, 'repeat')
}

/** 一笔的面（各笔刷的真正画法） */
function drawFace(g: CanvasRenderingContext2D, job: Job, spec: HandTextSpec, seed: number): void {
  if (job.f <= 0 || !job.pts.length) return
  const style = spec.style
  g.lineJoin = 'round'
  g.lineCap = 'round'
  if (job.decor !== 'none') {
    g.fillStyle = job.decorColor
    g.fill(decorJobPath(job))
    return
  }
  switch (style) {
    case 'brush': {
      const path = ribbonPath(job.pts, job.ws, true, true)
      g.fillStyle = job.color
      g.fill(path)
      dryStreaks(g, job, path, spec.dry, seed)
      return
    }
    case 'kai': {
      g.fillStyle = job.color
      if (job.outline) {
        const path = closedPath(job.outline)
        if (job.f >= 0.999) {
          g.fill(path)
          if (spec.weight > 1.02) {
            g.strokeStyle = job.color
            g.lineWidth = (spec.weight - 1) * job.scale * 0.05
            g.stroke(path)
          }
        } else {
          // 描红：裁在真实笔画里，用很粗的中线逐段揭开（和 hanzi-writer 同一个思路）
          g.save()
          g.clip(path)
          g.strokeStyle = job.color
          g.lineWidth = job.scale * 0.26
          g.stroke(polyPath(job.pts))
          g.restore()
        }
        return
      }
      g.strokeStyle = job.color
      g.lineWidth = job.w * LINE_W.kai
      g.stroke(polyPath(job.pts))
      return
    }
    case 'marker': {
      // 斜切笔头是平头；点画太短，平头会画成一道横杠，点画用圆头
      const round = job.kind === 'dot'
      const path = ribbonPath(job.pts, job.ws, round, round)
      g.save()
      g.globalAlpha *= 0.9
      g.fillStyle = job.color
      g.fill(path)
      g.restore()
      return
    }
    case 'crayon': {
      const nm = normals(job.pts)
      const K = 6
      for (let k = 0; k < K; k += 1) {
        const o = ((k + 0.5) / K - 0.5) * 0.78
        g.save()
        g.globalAlpha *= 0.55 + 0.4 * rand(k, job.si, seed)
        g.strokeStyle = job.color
        g.lineWidth = Math.max(0.6, job.w * 0.36)
        g.beginPath()
        job.pts.forEach((p, i) => {
          const wob = noise1(i * 0.21 + k * 5.1, seed + job.si) * job.w * 0.16
          const off = o * job.w * 1.05 + wob
          const x = p[0] + nm[i][0] * off
          const y = p[1] + nm[i][1] * off
          if (i) g.lineTo(x, y)
          else g.moveTo(x, y)
        })
        g.stroke()
        g.restore()
      }
      return
    }
    case 'pen': {
      g.strokeStyle = job.color
      g.lineWidth = Math.max(0.6, job.w * LINE_W.pen)
      g.stroke(polyPath(job.pts))
      // 第二遍：轻微错位的草稿线
      const nm = normals(job.pts)
      g.save()
      g.globalAlpha *= 0.55
      g.lineWidth = Math.max(0.5, job.w * LINE_W.pen * 0.65)
      g.beginPath()
      job.pts.forEach((p, i) => {
        const off = noise1(i * 0.09 + 3.3, seed + job.si * 2 + 11) * job.w * 0.55
        const x = p[0] + nm[i][0] * off + job.w * 0.12
        const y = p[1] + nm[i][1] * off + job.w * 0.08
        if (i) g.lineTo(x, y)
        else g.moveTo(x, y)
      })
      g.stroke()
      g.restore()
      return
    }
    case 'bubble': {
      g.strokeStyle = job.color
      g.lineWidth = job.w * LINE_W.bubble
      g.stroke(polyPath(job.pts))
      return
    }
    case 'neon': {
      const tube = job.w * LINE_W.neon
      g.save()
      g.strokeStyle = job.color
      g.shadowColor = typeof job.color === 'string' ? job.color : spec.fill
      g.shadowBlur = job.scale * 0.22
      g.lineWidth = tube
      g.globalAlpha *= 0.85
      g.stroke(polyPath(job.pts))
      g.shadowBlur = job.scale * 0.08
      g.stroke(polyPath(job.pts))
      g.restore()
      g.save()
      g.strokeStyle = mixColor(typeof job.color === 'string' ? job.color : spec.fill, '#ffffff', 0.78)
      g.lineWidth = tube * 0.36
      g.stroke(polyPath(job.pts))
      g.restore()
      return
    }
    case 'dots': {
      const gap = job.w * 1.6
      const r = job.w * 0.6
      const cum = cumulative(job.pts)
      const total = cum[cum.length - 1]
      const base = typeof job.color === 'string' ? job.color : spec.fill
      for (let s = 0; s <= total + 1e-6; s += gap) {
        const p = prefix(job.pts, cum, s)
        const q = p[p.length - 1]
        const grad = g.createRadialGradient(q[0] - r * 0.3, q[1] - r * 0.3, r * 0.1, q[0], q[1], r)
        grad.addColorStop(0, mixColor(base, '#ffffff', 0.75))
        grad.addColorStop(1, base)
        g.save()
        g.fillStyle = grad
        g.shadowColor = base
        g.shadowBlur = r * 1.4
        g.beginPath()
        g.arc(q[0], q[1], r, 0, Math.PI * 2)
        g.fill()
        g.restore()
      }
      return
    }
    case 'block': {
      g.strokeStyle = job.color
      g.lineWidth = job.w * LINE_W.block
      g.stroke(polyPath(job.pts))
      return
    }
  }
}

/** 高光（泡泡 / 立体）：笔画左上方的一道亮线 */
function drawHighlight(g: CanvasRenderingContext2D, job: Job, spec: HandTextSpec): void {
  if (job.decor !== 'none' || job.kind === 'dot' || job.pts.length < 4) return
  const base = typeof job.color === 'string' ? job.color : spec.fill
  const off = job.w * (spec.style === 'bubble' ? 0.45 : 0.35)
  const n = Math.max(2, Math.floor(job.pts.length * 0.7))
  const pts = job.pts.slice(Math.floor(job.pts.length * 0.08), n).map((p) => [p[0] - off * 0.7, p[1] - off] as Pt)
  if (pts.length < 2) return
  g.save()
  g.strokeStyle = spec.style === 'bubble' ? 'rgba(255,255,255,0.62)' : mixColor(base, '#ffffff', 0.55)
  g.lineWidth = job.w * (spec.style === 'bubble' ? 0.42 : 0.26)
  g.lineCap = 'round'
  g.stroke(polyPath(pts))
  g.restore()
}

/** 字库兜底（没有笔画数据的字）：仍然套用同一套颜色 / 描边 / 立体，只是字形来自字库 */
function drawFallbackChar(g: CanvasRenderingContext2D, ch: string, m: M6, color: string | CanvasGradient, grow: number, edge: string): void {
  if (!ch.trim()) return
  // 矩阵里拆出缩放：字号用真实像素，变换只留旋转 / 倾斜（亚像素字号放大会糊）
  const s = Math.max(1e-6, Math.hypot(m[0], m[1]))
  const adv = /[\u0000-\u024f]/.test(ch) ? 0.6 : 1
  g.save()
  g.setTransform(m[0] / s, m[1] / s, m[2] / s, m[3] / s, m[4], m[5])
  g.font = `900 ${(0.86 * s).toFixed(2)}px "Noto Sans SC","Microsoft YaHei","PingFang SC",sans-serif`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  if (grow > 0 && edge) {
    g.strokeStyle = edge
    g.lineJoin = 'round'
    g.lineWidth = grow * 2
    g.strokeText(ch, (adv / 2) * s, 0.52 * s)
  }
  g.fillStyle = color
  g.fillText(ch, (adv / 2) * s, 0.52 * s)
  g.restore()
}

interface Rendered {
  canvas: HTMLCanvasElement
  /** 画布左上角在本地坐标里的位置（本地单位） */
  x: number
  y: number
  /** 本地单位下的宽高 */
  w: number
  h: number
}

const renderCache = new Map<string, Rendered>()
const RENDER_CACHE_MAX = 14

function cacheKey(spec: HandTextSpec, write: number, boilFrame: number, dev: number): string {
  return `${JSON.stringify(spec)}|${write.toFixed(4)}|${boilFrame}|${dev.toFixed(3)}`
}

/** 书写时间表：每笔在 0..1 里的起止（按笔长加权，字与字之间停一下） */
function writeTable(L: Layout, swoosh: boolean): { strokes: Array<[number, number]>; chars: Array<[number, number]>; swoosh: [number, number] } {
  const strokes: Array<[number, number]> = []
  const chars: Array<[number, number]> = []
  let t = 0
  for (const item of L.items) {
    const c0 = t
    const list = item.glyph.fallback ? [{ len: 0.6 } as GStroke] : item.glyph.strokes
    for (const st of list) {
      const dur = 0.16 + Math.min(1.2, st.len) * 1.1
      strokes.push([t, t + dur])
      t += dur + 0.03
    }
    chars.push([c0, t])
    t += 0.12
  }
  const sw: [number, number] = [t, t + (swoosh ? 0.55 : 0)]
  t = sw[1]
  const total = Math.max(1e-6, t)
  return {
    strokes: strokes.map(([a, b]) => [a / total, b / total]),
    chars: chars.map(([a, b]) => [a / total, b / total]),
    swoosh: [sw[0] / total, sw[1] / total]
  }
}

function render(spec: HandTextSpec, frame: HandFrame, dev: number, selected?: ReadonlySet<string>): Rendered | null {
  if (typeof document === 'undefined') return null
  const L = layoutOf(spec)
  if (!L.items.length) return null
  const em = spec.size * dev
  if (!(em > 0.5)) return null
  const write = spec.reveal === 'none' ? 1 : Math.min(1, Math.max(0, frame.write))
  const boilFrame = spec.boil > 0 ? Math.floor(frame.time * spec.boil + 1e-6) : 0
  const key = cacheKey(spec, write, boilFrame, dev) + (selected ? '|' + [...selected].join(',') : '')
  const hit = renderCache.get(key)
  if (hit) {
    renderCache.delete(key)
    renderCache.set(key, hit)
    return hit
  }

  // 包围盒：字框按各自矩阵变换后的并集 + 描边 / 立体 / 发光的余量
  const pad = (spec.edgeWidth * (spec.edge ? 1 : 0) + Math.max(0, spec.depth) + 0.35 + spec.jitter * 4 + spec.messy * 0.25) * em
  const mats = L.items.map((item) => charMatrix(spec, item, em, 0, 0))
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  L.items.forEach((item, i) => {
    for (const c of [[0, 0], [item.glyph.adv, 0], [0, 1], [item.glyph.adv, 1]] as Pt[]) {
      const q = apply(mats[i].m, c)
      x0 = Math.min(x0, q[0])
      y0 = Math.min(y0, q[1])
      x1 = Math.max(x1, q[0])
      y1 = Math.max(y1, q[1])
    }
  })
  if (spec.swoosh) {
    y1 += 0.3 * em
    x1 += 0.3 * em
  }
  x0 -= pad
  y0 -= pad
  x1 += pad
  y1 += pad
  const MAX = 4096
  const cw = Math.ceil(x1 - x0)
  const chh = Math.ceil(y1 - y0)
  if (cw > MAX || chh > MAX) {
    // 太大就降分辨率重画（极端放大时）
    return render(spec, frame, (dev * MAX) / Math.max(cw, chh) * 0.98, selected)
  }
  const canvas = pooledCanvas(Math.max(1, cw), Math.max(1, chh))
  const g = canvas.getContext('2d')
  if (!g) return null
  const ox = -x0
  const oy = -y0

  const seed = spec.seed + boilFrame * 31
  const jitterEm = spec.boil > 0 ? Math.max(spec.jitter, 0.006) : spec.jitter
  const table = writeTable(L, spec.swoosh)
  const baseW = 0.085 * Math.max(0.2, spec.weight)
  const jobs: Job[] = []
  const fallbacks: Array<{ ch: string; m: M6; color: string | CanvasGradient; alpha: number }> = []
  const palette = spec.palette.filter((c) => c.trim())
  let gsi = 0
  let tableIndex = 0
  L.items.forEach((item, ii) => {
    const { m: m0, scale: scale0 } = charMatrix(spec, item, em, ox, oy)
    let m = m0
    let scale = scale0
    let alpha = 1
    if (spec.reveal === 'char') {
      const [a, b] = table.chars[ii]
      const span = Math.max(0.08, (b - a) * 0.9)
      const u = Math.min(1, Math.max(0, (write - a) / span))
      if (u <= 0) {
        const n = item.glyph.fallback ? 1 : item.glyph.strokes.length
        tableIndex += n
        gsi += n
        return
      }
      const c1 = 1.70158
      const k = u - 1
      const pop = 1 + (c1 + 1) * k * k * k + c1 * k * k
      const pivot = apply(m0, [item.glyph.adv / 2, 0.5])
      const sc = 0.35 + 0.65 * pop
      m = mul([sc, 0, 0, sc, pivot[0] * (1 - sc), pivot[1] * (1 - sc)], m0)
      scale = scale0 * sc
      alpha = Math.min(1, u * 3)
    } else if (spec.reveal === 'fade') alpha = smooth01(write)
    const colorOf = (si: number): string => {
      if (palette.length) return palette[(spec.paletteMode === 'stroke' ? si : item.ci) % palette.length]
      return spec.fill
    }
    const gradOf = (base: string): string | CanvasGradient => {
      if (!spec.fill2.trim() || palette.length) return base
      const top = apply(m, [item.glyph.adv / 2, 0.05])
      const bot = apply(m, [item.glyph.adv / 2, 0.95])
      const grad = g.createLinearGradient(top[0], top[1], bot[0], bot[1])
      grad.addColorStop(0, base)
      grad.addColorStop(1, spec.fill2)
      return grad
    }
    if (item.glyph.fallback) {
      const [a, b] = table.strokes[tableIndex] ?? [0, 1]
      tableIndex += 1
      const f = spec.reveal === 'stroke' ? smooth01((write - a) / Math.max(1e-6, b - a)) : 1
      if (f > 0 && (!selected || selected.has('letter-' + item.ci + '/0'))) fallbacks.push({ ch: item.ch, m, color: gradOf(colorOf(gsi)), alpha: alpha * f })
      gsi += 1
      return
    }
    item.glyph.strokes.forEach((st, stroke) => {
      const [a, b] = table.strokes[tableIndex] ?? [0, 1]
      tableIndex += 1
      const f = spec.reveal === 'stroke' ? smooth01((write - a) / Math.max(1e-6, b - a)) : 1
      const strokeIndex = gsi
      gsi += 1
      if (f <= 0 || (selected && !selected.has('letter-' + item.ci + '/' + stroke))) return
      // 手抖：沿法线的低频 + 高频噪声（em）
      const nm = normals(st.pts)
      const jit = st.pts.map((p, i) => {
        const s = st.cum[i]
        const off = jitterEm * (0.7 * noise1(s / 0.3 + strokeIndex * 7.3, seed) + 0.3 * noise1(s / 0.08 + strokeIndex * 3.1, seed + 5))
        return [p[0] + nm[i][0] * off, p[1] + nm[i][1] * off] as Pt
      })
      const full = jit.map((p) => apply(m, p))
      const fullCum = cumulative(full)
      const fullLen = fullCum[fullCum.length - 1]
      const pts = f >= 0.999 ? full : prefix(full, fullCum, fullLen * f)
      const w = baseW * scale
      const cutCum = cumulative(pts)
      const ws = pts.map((_, i) => {
        const t = fullLen > 0 ? cutCum[i] / fullLen : 0
        let prof = profileAt(st.kind, t)
        if (spec.style === 'marker') {
          const j = Math.min(pts.length - 1, i + 1)
          const k2 = Math.max(0, i - 1)
          const ang = Math.atan2(pts[j][1] - pts[k2][1], pts[j][0] - pts[k2][0])
          prof = 0.55 + 0.45 * Math.abs(Math.sin(ang + 0.62))
          return w * LINE_W.marker * 1.35 * prof
        }
        const pressure = 1 + 0.08 * noise1(t * 6 + strokeIndex, seed + 9)
        // 毛笔侧锋：横细竖粗（笔杆斜握），这是书法字「有粗细」的主要来源
        let contrast = 1
        if (spec.style === 'brush' && st.kind !== 'dot') {
          const j = Math.min(pts.length - 1, i + 2)
          const k2 = Math.max(0, i - 2)
          const ang = Math.atan2(pts[j][1] - pts[k2][1], pts[j][0] - pts[k2][0])
          contrast = 0.8 + 0.34 * Math.abs(Math.sin(ang))
        }
        const brushBody = spec.style === 'brush' ? 1.18 : 1
        return w * (1 + (prof - 1) * Math.min(1, Math.max(0, spec.taper))) * pressure * contrast * brushBody
      })
      const outline = spec.style === 'kai' && st.outline
        ? st.outline.map((p, i) => apply(m, [p[0] + jitterEm * 0.6 * noise1(i * 0.37, seed + strokeIndex), p[1] + jitterEm * 0.6 * noise1(i * 0.37 + 50, seed + strokeIndex)]))
        : null
      const isDot = st.kind === 'dot' && spec.dots !== 'none'
      jobs.push({
        pts,
        ws,
        f,
        kind: st.kind,
        w,
        color: gradOf(colorOf(strokeIndex)),
        outline,
        full,
        decor: isDot ? spec.dots : 'none',
        decorColor: spec.decorColor.trim() || DECOR_DEFAULT[spec.dots],
        ci: item.ci,
        si: strokeIndex,
        scale,
        alpha
      })
    })
  })

  // 字下拖尾：每行一笔毛笔扫过
  if (spec.swoosh) {
    const [a, b] = table.swoosh
    const f = spec.reveal === 'stroke' ? smooth01((write - a) / Math.max(1e-6, b - a)) : 1
    if (f > 0) {
      L.lines.forEach((line, li) => {
        if (selected && !selected.has('letter-tail/' + li)) return
        const yb = line.y + 1.02
        const raw: Pt[] = []
        for (let k = 0; k <= 24; k += 1) {
          const t = k / 24
          raw.push([line.x0 - 0.08 + (line.x1 - line.x0 + 0.34) * t, yb + 0.05 * Math.sin(t * Math.PI) - 0.1 * t * t])
        }
        const st = makeStroke(raw, false, null)
        if (!st) return
        const m: M6 = [em, 0, 0, em, ox, oy]
        const full = st.pts.map((p) => apply(m, p))
        const fullCum = cumulative(full)
        const fullLen = fullCum[fullCum.length - 1]
        const pts = f >= 0.999 ? full : prefix(full, fullCum, fullLen * f)
        const cutCum = cumulative(pts)
        const w = baseW * em * 1.15
        jobs.push({
          pts,
          ws: pts.map((_, i) => w * profileAt('swoosh', fullLen > 0 ? cutCum[i] / fullLen : 0)),
          f,
          kind: 'swoosh',
          w,
          color: spec.swooshColor.trim() || spec.fill,
          outline: null,
          full,
          decor: 'none',
          decorColor: '',
          ci: 1000 + li,
          si: 5000 + li,
          scale: em,
          alpha: 1
        })
      })
    }
  }

  const alphaOf = (job: Job): number => job.alpha
  const edgePx = spec.edge.trim() ? Math.max(0, spec.edgeWidth) * em : 0
  const depthEm = spec.style === 'block' && spec.depth <= 0 ? 0.07 : Math.max(0, spec.depth)
  const depthPx = depthEm * em
  // 立体侧面：剪影画到临时层，沿方向叠印
  if (depthPx > 0.5) {
    const sil = silhouetteCanvas(canvas.width, canvas.height)
    const sg = sil?.getContext('2d') ?? null
    if (sil && sg) {
      const dcol = spec.depthColor.trim() || mixColor(spec.edge.trim() || (palette[0] ?? spec.fill), '#000000', 0.45)
      for (const job of jobs) {
        sg.globalAlpha = alphaOf(job)
        drawSilhouette(sg, job, spec.style, dcol, edgePx)
      }
      sg.globalAlpha = 1
      for (const fb of fallbacks) drawFallbackChar(sg, fb.ch, fb.m, dcol, edgePx, dcol)
      const ang = (spec.depthAngle * Math.PI) / 180
      const n = Math.min(48, Math.ceil(depthPx / 1.2))
      for (let k = n; k >= 1; k -= 1) {
        const d = (depthPx * k) / n
        g.drawImage(sil, Math.cos(ang) * d, Math.sin(ang) * d)
      }
    }
  }
  // 外描边
  if (edgePx > 0) {
    for (const job of jobs) {
      g.globalAlpha = alphaOf(job)
      drawSilhouette(g, job, spec.style, spec.edge, edgePx)
    }
    g.globalAlpha = 1
  } else if (spec.style === 'block' || spec.style === 'bubble') {
    // 泡泡 / 立体不给描边也要一圈深色轮廓，不然像没画完
    const ring = mixColor(palette[0] ?? spec.fill, '#000000', 0.55)
    for (const job of jobs) {
      g.globalAlpha = alphaOf(job)
      drawSilhouette(g, job, spec.style, ring, job.w * 0.18)
    }
    g.globalAlpha = 1
  }
  // 面
  for (const job of jobs) {
    g.globalAlpha = alphaOf(job)
    drawFace(g, job, spec, seed)
  }
  g.globalAlpha = 1
  for (const fb of fallbacks) {
    g.globalAlpha = fb.alpha
    drawFallbackChar(g, fb.ch, fb.m, fb.color, edgePx, spec.edge)
  }
  g.globalAlpha = 1
  if (spec.style === 'bubble' || spec.style === 'block') for (const job of jobs) drawHighlight(g, job, spec)
  // 颗粒（蜡笔 / 粉笔）
  if (spec.style === 'crayon') {
    const pat = grainPattern(g)
    if (pat) {
      g.save()
      g.globalCompositeOperation = 'destination-out'
      g.globalAlpha = Math.min(0.9, 0.3 + spec.dry * 0.55)
      const k = Math.max(0.4, em / 140)
      pat.setTransform(new DOMMatrix([k, 0, 0, k, 0, 0]))
      g.fillStyle = pat
      g.fillRect(0, 0, canvas.width, canvas.height)
      g.restore()
    }
  }

  const out: Rendered = {
    canvas,
    x: (x0 - (L.w * em) / 2) / dev,
    y: (y0 - (L.h * em) / 2) / dev,
    w: canvas.width / dev,
    h: canvas.height / dev
  }
  renderCache.set(key, out)
  while (renderCache.size > RENDER_CACHE_MAX) {
    const first = renderCache.keys().next()
    if (first.done) break
    const old = renderCache.get(first.value)
    renderCache.delete(first.value)
    if (old && canvasPool.length < 6) canvasPool.push(old.canvas)
  }
  return out
}

/** 书写过程中每帧都要新画一张：淘汰下来的画布回收复用，免得逐帧申请大画布 */
const canvasPool: HTMLCanvasElement[] = []
function pooledCanvas(w: number, h: number): HTMLCanvasElement {
  const canvas = canvasPool.pop() ?? document.createElement('canvas')
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w
    canvas.height = h
  } else {
    const c = canvas.getContext('2d')
    if (c) {
      c.setTransform(1, 0, 0, 1, 0, 0)
      c.globalAlpha = 1
      c.globalCompositeOperation = 'source-over'
      c.clearRect(0, 0, w, h)
    }
  }
  return canvas
}

let silCanvas: HTMLCanvasElement | null = null
function silhouetteCanvas(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  silCanvas = silCanvas ?? document.createElement('canvas')
  if (silCanvas.width !== w || silCanvas.height !== h) {
    silCanvas.width = w
    silCanvas.height = h
  } else {
    const c = silCanvas.getContext('2d')
    c?.setTransform(1, 0, 0, 1, 0, 0)
    c?.clearRect(0, 0, w, h)
  }
  return silCanvas
}

/**
 * 画一段笔画艺术字：文字块**中心**在本地坐标原点（调用方先 translate 到位置）。
 * 分辨率跟着 ctx 当前变换走（放大不糊）。
 */
export function paintHandText(ctx: CanvasRenderingContext2D, spec: HandTextSpec, frame: HandFrame, selected?: ReadonlySet<string>): void {
  if (!spec.text.trim() && !spec.d.trim()) return
  const m = ctx.getTransform()
  const dev = Math.min(8, Math.max(0.05, Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) || 1))
  const r = render(spec, frame, dev, selected)
  if (!r) return
  ctx.save()
  if (spec.glow > 0) {
    ctx.shadowColor = spec.glowColor.trim() || spec.fill
    ctx.shadowBlur = spec.glow * spec.size * dev
    ctx.shadowOffsetX = 0
    ctx.shadowOffsetY = 0
  }
  ctx.imageSmoothingEnabled = true
  ctx.drawImage(r.canvas, r.x, r.y, r.w, r.h)
  ctx.restore()
}

/** 把逗号 / 空格分隔的颜色串拆成数组 */
export function parsePalette(raw: string): string[] {
  return raw
    .split(/[,，\s]+/)
    .map((item) => item.trim())
    .filter((item) => /^#|^rgb|^hsl|^[a-z]+$/i.test(item))
}

/** Identify the visible glyphs and the actual stroke order used by the painter. */
export function handElements(spec: HandTextSpec, member?: string, override?: string) {
  const layout = layoutOf(spec)
  const entries: Array<{ key: string; name: string; text?: string; kind: string; children: string[] }> = []
  for (const item of layout.items) {
    if (item.ch && !item.ch.trim()) continue
    const prefix = 'letter-' + item.ci + '/'
    if (member && !member.startsWith(prefix)) continue
    const ch = member && override !== undefined ? override : item.ch
    const title = ch ? '手写字 · ' + ch : '手绘图案'
    const count = member && ch !== item.ch
      ? handStrokeCount(ch)
      : item.glyph.fallback ? 1 : item.glyph.strokes.length
    if (member) {
      for (let i = 0; i < count; i++) {
        entries.push({ key: prefix + i, kind: 'shape', name: (title + ' · 第 ' + (i + 1) + ' 笔').slice(0, 94), children: [] })
      }
    } else if (count) {
      entries.push({ key: prefix + '*', kind: 'batch', name: (title + ' · ' + count + ' 笔').slice(0, 94),
        text: ch || undefined, children: [] })
    }
  }
  if (!member && spec.swoosh) {
    layout.lines.forEach((_, i) => entries.push({ key: 'letter-tail/' + i, kind: 'shape', name: '拖尾 · ' + (i + 1), children: [] }))
  }
  return entries
}

function replaceHandGlyph(spec: HandTextSpec, index: number, text: string): HandTextSpec {
  if (spec.d || !text) return spec
  let ci = 0
  const next = Array.from(spec.text, ch => ch === '\n' || ci++ !== index ? ch : text).join('')
  return { ...spec, text: next }
}

/** Render intact runs together to preserve shared shadow, outline and grain.
 * Exact stroke keys reserve their place after extraction, including when hidden. */
export function paintLetterElements(ctx: CanvasRenderingContext2D, spec: HandTextSpec, frame: HandFrame,
  state: ObjectState, at: (time: number) => HandFrame): void {
  const { items, keys } = state
  const original = layoutOf(spec)
  // An inspector reset may keep an explicit copy of the original text.
  // Rejoin its strokes into the same ink surface to preserve grain and outlines.
  const current = (x: ObjectChange) => {
    if (Math.abs(x.time - frame.time) >= 1e-5) return false
    if (Object.keys(x).length === 2) return true
    const index = /^letter-(\d+)\//.exec(x.key)
    return Object.keys(x).length === 3 && x.text !== undefined && !!index && x.text === original.items[Number(index[1])]?.ch
  }
  const seen = new Set(items.map(e => e.key))
  if (!state.reordered && items.length === keys.length && seen.size === keys.length && keys.every(k => seen.has(k)) && items.every(current)) {
    return paintHandText(ctx, spec, frame)
  }
  const reserved = new Set(keys)
  const pending = new Set<string>()
  const flush = () => {
    if (!pending.size) return
    paintHandText(ctx, spec, frame, pending)
    pending.clear()
  }
  const matrix = ctx.getTransform()
  const inv = matrix.inverse()
  const samePaint = (a: ObjectChange, b: ObjectChange) =>
    a.time === b.time && a.text === b.text && a.alpha === b.alpha && a.tint === b.tint &&
    a.x === b.x && a.y === b.y && a.size === b.size && a.angle === b.angle
  for (let j = 0; j < items.length; j++) {
    const edit = items[j]
    if (edit.alpha === 0) continue
    const match = /^letter-(tail|\d+)\/(\*|\d+)$/.exec(edit.key)
    if (!match) continue
    const index = Number(match[1])
    const glyph = original.items[index]
    const tail = match[1] === 'tail'
    if (!tail && (!glyph || edit.text === '')) continue
    const text = (edit.text ?? '').replace(/[\r\n]/g, '')
    const changed = !tail && text && text !== glyph.ch
    let local = changed ? replaceHandGlyph(spec, index, text) : spec
    const active = changed ? layoutOf(local) : original
    const selected: string[] = []
    if (tail) selected.push(edit.key)
    else {
      // A hand-drawn glyph has a shared outline, paper grain and shadow.
      // Painting each of its unchanged strokes separately double-composites
      // anti-aliased edges after a per-character text replacement.
      const prefix = 'letter-' + index + '/'
      const pieces = new Set([edit.key])
      while (!state.reordered && j + 1 < items.length) {
        const next = items[j + 1]
        if (!next.key.startsWith(prefix) || !samePaint(edit, next) || pieces.has(next.key)) break
        pieces.add(next.key)
        j++
      }
      const remaining = pieces.has(prefix + '*')
      const count = changed ? Array.from(text).length : 1
      let part = 0
      for (let pos = index; pos < index + count; pos++) {
        const item = active.items[pos]
        if (!item) continue
        const strokes = item.glyph.fallback ? 1 : item.glyph.strokes.length
        for (let i = 0; i < strokes; i++, part++) {
          const exact = 'letter-' + index + '/' + part
          if (!pieces.has(exact) && (!remaining || reserved.has(exact))) continue
          selected.push('letter-' + pos + '/' + i)
        }
      }
    }
    if (!selected.length) continue
    if (!state.reordered && current(edit) && !selected.some(k => pending.has(k))) {
      for (const key of selected) pending.add(key)
      continue
    }
    flush()
    if (edit.tint) local = { ...local, fill: edit.tint, fill2: '', palette: [], swooshColor: edit.tint }
    const pivot = glyph ? apply(charMatrix(spec, glyph, spec.size, 0, 0).m, [glyph.glyph.adv / 2, 0.5]) : [0, 0]
    const x = glyph ? pivot[0] - original.w * spec.size / 2 : 0
    const y = glyph ? pivot[1] - original.h * spec.size / 2 : 0
    const dx = (edit.x ?? 0) * ctx.canvas.width
    const dy = (edit.y ?? 0) * ctx.canvas.height
    ctx.save()
    try {
      ctx.translate(x + inv.a * dx + inv.c * dy, y + inv.b * dx + inv.d * dy)
      ctx.rotate((edit.angle ?? 0) * Math.PI / 180)
      ctx.scale(edit.size ?? 1, edit.size ?? 1)
      ctx.translate(-x, -y)
      ctx.globalAlpha *= edit.alpha ?? 1
      paintHandText(ctx, local, at(edit.time), new Set(selected))
    } finally {
      ctx.restore()
    }
  }
  flush()
}
