/**
 * 三维动效 风格16「青柠手绘」的画法工具箱（零件在 fxEb7HandText / fxEb7HandDemo / fxEb7HandPack，注册在 fxEb7Hand.ts）。
 *
 * 画风取自一张孔版（riso）手绘海报的配色和笔触，不搬它的内容：
 * - 四个专色平涂：青柠绿底、奶油黄块面 / 大字、玫红手绘描边、薄荷绿线稿（线稿里面再平涂一层浅薄荷），不用渐变、不用模糊、不用投影；
 * - 套色不准：玫红描边和奶油黄块面错开一点点（像两次印上去的），大字是奶油黄填色 + 错开的玫红勾边，字是一个个剪下来贴上去的，略歪；
 * - 线条粗细不均、边缘微微抖（一秒 8 张「沸腾线」），四角星、小圆点做点缀，整张纸上有一层很淡的孔版颗粒。
 * 动作语言：贴纸「啪」一下贴上去（back-out 回弹 + 一点旋转回正），线稿一笔一笔画出来，退场缩一下淡掉。
 *
 * 约定：尺寸按短边 / 60（u）算；随机一律 hash()（任意时刻 seek 结果一致）；只用 source-over 合成。
 */
import type { MotionParamDef, MotionValues } from './motionParams'
import type { MotionSoundCue } from './motionSound'
import { fontFamilyOf } from './fontKit'
import { B, C, R, Sel } from './fxWgKit'
import { EZ, H, TAU, c01, clamp, colorParam, lerp, mix, str, type Ctx, type Pt } from './fxEb7SaasKit'
import { kIcon } from './fxEb7KeyKit'

// ── 缓动 ─────────────────────────────────────────────────────────────

/** back-out：贴纸贴上去那一下的回弹 */
export const backOut =
  (s = 1.9) =>
    (t: number): number => {
      const x = c01(t) - 1
      return x * x * ((s + 1) * x + s) + 1
    }
export const bk = backOut(2.1)
export const p2in = (t: number): number => {
  const x = c01(t)
  return x * x
}
/** 噪声（-1..1），x 每走 1 换一个随机值，中间平滑过渡（一维值噪声） */
export function n1(x: number, s = 0): number {
  const i = Math.floor(x)
  const f = x - i
  const e = f * f * (3 - 2 * f)
  return lerp(H(i, s), H(i + 1, s), e) * 2 - 1
}

// ── 配色 ─────────────────────────────────────────────────────────────

export type HPal = {
  id: string
  dark: boolean
  /** 底色 */
  bg: string
  /** 内框 */
  frame: string
  /** 块面 / 大字填色（奶油黄） */
  paper: string
  /** 错版描边（玫红） */
  line: string
  /** 线稿（薄荷绿）/ 线稿里平涂的浅色 / 线稿压在浅色上时用的深一点的线 */
  art: string
  artFill: string
  artInk: string
  /** 小字、代码（深墨绿）/ 次要小字 */
  ink: string
  inkSoft: string
  /** 直接写在底色上的小字 */
  onBg: string
  /** 重点（玫红）：块面上的重点字、勾、强调 */
  pop: string
  /** 大字里 **重点词** 的填色 / 勾边 */
  hiFill: string
  hiLine: string
  /** 深色块面（命令行窗口）和它上面的字 */
  slab: string
  slabFg: string
}

export const H_THEMES: Array<{ id: string; cn: string; dark: boolean }> = [
  { id: 'lime', cn: '青柠（青柠绿底 + 奶油黄 + 玫红 + 薄荷，默认）', dark: false },
  { id: 'cream', cn: '奶油（奶油黄底 + 青柠块面）', dark: false },
  { id: 'mint', cn: '薄荷（薄荷绿底）', dark: false },
  { id: 'pink', cn: '玫红（玫红底 + 奶油黄 + 青柠）', dark: false },
  { id: 'night', cn: '夜墨（深墨绿底，灯暗下来那几句）', dark: true }
]

const LIME = '#c6ee5a'
const CREAM = '#fbf6c4'
const PINK = '#e2356f'
const MINT = '#3fd99a'
const INK = '#1c4a3b'

export function hPal(v: MotionValues): HPal {
  const id = str(v, 'theme', 'lime')
  const line = colorParam(v, 'accent', PINK)
  const art = colorParam(v, 'accent2', MINT)
  const base = {
    id,
    dark: false,
    bg: LIME,
    frame: CREAM,
    paper: CREAM,
    line,
    art,
    artFill: mix(art, CREAM, 0.58),
    artInk: mix(art, INK, 0.55),
    ink: INK,
    inkSoft: mix(INK, CREAM, 0.42),
    onBg: INK,
    pop: line,
    hiFill: line,
    hiLine: CREAM,
    slab: INK,
    slabFg: CREAM
  }
  switch (id) {
    case 'cream':
      return { ...base, bg: CREAM, frame: LIME, paper: '#fffdf0', artFill: mix(art, '#ffffff', 0.55) }
    case 'mint':
      return { ...base, bg: art, frame: CREAM, artFill: LIME, artInk: INK }
    case 'pink':
      return { ...base, bg: line, frame: CREAM, line: LIME, hiFill: LIME, hiLine: INK, onBg: CREAM }
    case 'night':
      return { ...base, dark: true, bg: '#16352d', frame: '#24493e', onBg: CREAM, inkSoft: mix(INK, CREAM, 0.42), slab: '#0e231d' }
    default:
      return { ...base, id: 'lime' }
  }
}

// ── 公共参数 ─────────────────────────────────────────────────────────

export const P_HTHEME: MotionParamDef = Sel(
  'theme',
  '配色',
  'look',
  'lime',
  H_THEMES.map((t) => [t.id, t.cn])
)
export const P_HACCENT: MotionParamDef = C('accent', '描边 / 重点色（玫红）', PINK)
export const P_HACCENT2: MotionParamDef = C('accent2', '线稿色（薄荷）', MINT)
export const P_HBOIL: MotionParamDef = R('boil', '手绘抖动（0 = 不抖）', 'look', 0, 1, 0.05, 0.6)
export const P_HFILL: MotionParamDef = B('fill', '铺满底色（盖住下面的画面）', 'look', false)
/** 铺满底色时开头淡进来要几秒（前面压着转场时工具写 0） */
export const P_HFILLIN: MotionParamDef = { ...R('fillIn', '底色淡入（秒）', 'anim', 0, 1, 0.05, 0.3), hidden: true }

/** 卡片 / 节点可选的图标 */
export const H_ICONS: Array<[string, string]> = [
  ['code', '代码'],
  ['movie', '影片'],
  ['scissors', '剪刀'],
  ['wand', '魔法棒'],
  ['sparkles', '星光（AI）'],
  ['robot', '机器人'],
  ['terminal-2', '命令行'],
  ['browser', '浏览器'],
  ['player-play', '播放'],
  ['captions', '字幕'],
  ['microphone', '话筒'],
  ['music', '音乐'],
  ['eye', '预览'],
  ['pencil', '写'],
  ['puzzle', '插件'],
  ['plug', '接口'],
  ['star', '星'],
  ['license', '许可'],
  ['users', '团队'],
  ['cloud', '云'],
  ['cpu', '本地'],
  ['bolt', '闪电'],
  ['chart-line', '曲线'],
  ['math-function', '公式'],
  ['layout-grid', '网格'],
  ['topology-star-3', '节点'],
  ['book', '文档'],
  ['rocket', '火箭']
]

// ── 零件定义 ─────────────────────────────────────────────────────────

/** 面板分类：大字文字 / MG 演示 / 背景与转场 */
export type HCat = 'text' | 'demo' | 'pack'

export type HSx = {
  c: Ctx
  /** 这块区域的宽高（零件只管在 0..w × 0..h 里排）、短边、短边 / 60 */
  w: number
  h: number
  S: number
  u: number
  /** 竖（高 > 宽 × 1.08）/ 宽（宽 > 高 × 1.3） */
  P: boolean
  W: boolean
  /** 入场时间轴（秒，片段太短时已等比压缩）/ 真实秒 / 片段秒数 / 退场进度 */
  T: number
  t: number
  D: number
  X: number
  k: (a: number, d: number, ease?: (x: number) => number) => number
  v: MotionValues
  s: (key: string, def?: string) => string
  n: (key: string, def?: number) => number
  b: (key: string, def?: boolean) => boolean
  pal: HPal
  /** 退场开始以后过了几秒（还没到退场时是负数）/ 退场一共几秒 */
  o: number
  ex: number
  /** 第 i 个（共 n 个）的退场进度 0..1：逐个错开掉下去 */
  out: (i: number, n: number, dur?: number) => number
  /** 整个画面的宽高、这块区域在画面里的左上角 */
  fw: number
  fh: number
  bx: number
  by: number
  /** 沸腾线：现在是第几张（一秒 8 张）、抖动幅度（像素） */
  bo: number
  amp: number
}

export type HandDesign = {
  id: string
  cn: string
  note: string
  cat: HCat
  sec: number
  /** 画完整的那一刻（缩略图取这一帧） */
  still: number
  /** 入场要多久（片段比它短时整条时间轴等比压缩），默认 still */
  build?: number
  /** bg 铺满的背景 / tr 转场（铺满，自己收尾）/ ov 叠在上面的小件 */
  role?: 'bg' | 'tr' | 'ov'
  /** 'self'：零件自己逐个退场（大字类）；默认整体「缩一下 + 淡掉」 */
  exit?: 'self' | 'fade'
  /** 不按区域，铺满整个画面 */
  full?: boolean
  params: MotionParamDef[]
  sounds: MotionSoundCue[]
  draw: (sx: HSx) => void
}

// ── 字体 ─────────────────────────────────────────────────────────────

/** dy 抖音美好体（粗圆，大字默认）/ wide Unbounded（西文宽粗，中文落到抖音美好体）/ kuaile 站酷快乐体 / mk 霞鹜漫黑（手写感小字）/ mono 等宽（代码） */
export type HFont = 'dy' | 'wide' | 'kuaile' | 'mk' | 'mono'
let FONTS: Record<HFont, string> | null = null
export function hFont(kind: HFont): string {
  if (!FONTS)
    FONTS = {
      dy: fontFamilyOf('douyin'),
      wide: fontFamilyOf('unbounded'),
      kuaile: fontFamilyOf('kuaile'),
      mk: fontFamilyOf('marker'),
      mono: fontFamilyOf('mono')
    }
  return FONTS[kind]
}
const WEIGHT: Record<HFont, number> = { dy: 700, wide: 800, kuaile: 400, mk: 400, mono: 600 }
type Spaced = Ctx & { letterSpacing?: string }
export function setH(c: Ctx, size: number, kind: HFont = 'dy', ls = 0): void {
  c.font = `${WEIGHT[kind]} ${Math.max(1, Math.round(size))}px ${hFont(kind)}`
  const s = c as Spaced
  if (typeof s.letterSpacing === 'string') s.letterSpacing = `${(ls * size).toFixed(2)}px`
}
function noLs(c: Ctx): void {
  const s = c as Spaced
  if (typeof s.letterSpacing === 'string' && s.letterSpacing !== '0px') s.letterSpacing = '0px'
}
export const FONT_OPTIONS: Array<[string, string]> = [
  ['dy', '抖音美好体（粗圆，默认）'],
  ['wide', 'Unbounded（西文宽粗）'],
  ['kuaile', '站酷快乐体'],
  ['mk', '霞鹜漫黑（手写感）']
]
export const fontOf = (sx: HSx, def: HFont = 'dy'): HFont => {
  const f = sx.s('font', def)
  return f === 'wide' || f === 'kuaile' || f === 'mk' || f === 'dy' ? f : def
}

/** 「a/b/c」「a|b|c」拆成条目 */
export function list(raw: string): string[] {
  return raw
    .split(/\s*[\/|｜\n]\s*/)
    .map((s) => s.trim())
    .filter(Boolean)
}
/** 代码 / 多行文字：按换行（或 ⏎）拆 */
export function linesOf(raw: string): string[] {
  return raw.replace(/\r/g, '').split(/\n|⏎/)
}
/** 「名字：说明」拆两半 */
export const pair = (s: string): [string, string] => {
  const i = s.search(/[：:]/)
  return i < 0 ? [s.trim(), ''] : [s.slice(0, i).trim(), s.slice(i + 1).trim()]
}

// ── 手绘路径 ─────────────────────────────────────────────────────────

/** 圆角矩形周长上每隔 step 取一个点 */
export function rrPts(x: number, y: number, w: number, h: number, r: number, step: number): Pt[] {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2))
  const pts: Pt[] = []
  const seg = (x0: number, y0: number, x1: number, y1: number): void => {
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / step))
    for (let i = 0; i < n; i++) pts.push([lerp(x0, x1, i / n), lerp(y0, y1, i / n)])
  }
  const arc = (cx: number, cy: number, a0: number): void => {
    if (rr <= 0.5) return
    const n = Math.max(2, Math.round((rr * Math.PI) / 2 / step))
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * (Math.PI / 2)
      pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr])
    }
  }
  seg(x + rr, y, x + w - rr, y)
  arc(x + w - rr, y + rr, -Math.PI / 2)
  seg(x + w, y + rr, x + w, y + h - rr)
  arc(x + w - rr, y + h - rr, 0)
  seg(x + w - rr, y + h, x + rr, y + h)
  arc(x + rr, y + h - rr, Math.PI / 2)
  seg(x, y + h - rr, x, y + rr)
  arc(x + rr, y + rr, Math.PI)
  return pts
}

/** 椭圆上的点（a0 起，转 turns 圈，半径带一点不规则） */
export function ovalPts(cx: number, cy: number, rx: number, ry: number, n: number, o: { a0?: number; turns?: number; irr?: number; seed?: number } = {}): Pt[] {
  const a0 = o.a0 ?? -Math.PI / 2
  const turns = o.turns ?? 1
  const irr = o.irr ?? 0.04
  const seed = o.seed ?? 1
  const pts: Pt[] = []
  for (let i = 0; i <= n; i++) {
    const f = i / n
    const a = a0 + f * TAU * turns
    const k = 1 + irr * n1(f * 5 + seed * 3.1, seed)
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k])
  }
  return pts
}

/**
 * 手抖：每个点挪一点。一部分是固定的（形状本来就不规整），一部分每一张都换（沸腾线）。
 * amp 像素；seed 区分不同的形状；bo 第几张。
 */
export function wob(pts: Pt[], amp: number, seed: number, bo: number): Pt[] {
  if (amp <= 0.01) return pts
  return pts.map(([x, y], i) => [
    x + n1(i * 0.31, seed * 5.7) * amp * 1.1 + (H(i * 1.37 + seed * 17.3, bo * 3 + 1) - 0.5) * amp,
    y + n1(i * 0.31 + 40, seed * 5.7 + 1) * amp * 1.1 + (H(i * 1.91 + seed * 11.9, bo * 3 + 2) - 0.5) * amp
  ])
}

/** 穿过中点的二次曲线（让抖过的折线变圆润） */
export function smooth(c: Ctx, pts: Pt[], closed: boolean): void {
  const n = pts.length
  c.beginPath()
  if (n < 2) return
  if (!closed) {
    c.moveTo(pts[0][0], pts[0][1])
    for (let i = 1; i < n - 1; i++) c.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2)
    c.lineTo(pts[n - 1][0], pts[n - 1][1])
    return
  }
  c.moveTo((pts[n - 1][0] + pts[0][0]) / 2, (pts[n - 1][1] + pts[0][1]) / 2)
  for (let i = 0; i < n; i++) {
    const p = pts[i]
    const q = pts[(i + 1) % n]
    c.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2)
  }
  c.closePath()
}

/** 折线按等距重新取点 */
export function resample(pts: Pt[], step: number): Pt[] {
  if (pts.length < 2) return pts.slice()
  const out: Pt[] = [pts[0]]
  let carry = 0
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1]
    const [x1, y1] = pts[i]
    const L = Math.hypot(x1 - x0, y1 - y0)
    if (L < 1e-6) continue
    let d = step - carry
    while (d <= L) {
      out.push([lerp(x0, x1, d / L), lerp(y0, y1, d / L)])
      d += step
    }
    carry = L - (d - step)
  }
  const last = pts[pts.length - 1]
  const tail = out[out.length - 1]
  if (Math.hypot(last[0] - tail[0], last[1] - tail[1]) > step * 0.25) out.push(last)
  return out
}

/** 只要前 k（0..1）那一段 */
export function headOf(pts: Pt[], k: number): Pt[] {
  if (k >= 1 || pts.length < 2) return pts
  const f = c01(k) * (pts.length - 1)
  const i = Math.floor(f)
  const out = pts.slice(0, i + 1)
  if (i + 1 < pts.length) {
    const r = f - i
    out.push([lerp(pts[i][0], pts[i + 1][0], r), lerp(pts[i][1], pts[i + 1][1], r)])
  }
  return out
}

/**
 * 一笔墨线：粗细不均（中段粗、两头收一点），边缘抖。k = 画到哪（0..1）。
 * 画成填充的带子（不是 stroke），所以一条线自己就有手绘的粗细变化。
 */
export function inkLine(sx: HSx, pts: Pt[], color: string, lw: number, o: { k?: number; seed?: number; amp?: number; taper?: number; a?: number } = {}): void {
  const k = o.k ?? 1
  if (k <= 0.002 || pts.length < 2 || lw <= 0.2) return
  const seed = o.seed ?? 1
  let P = resample(pts, Math.max(1.5, lw * 1.1))
  if (P.length < 2) return
  P = wob(P, sx.amp * (o.amp ?? 0.55), seed, sx.bo)
  P = headOf(P, k)
  const n = P.length
  if (n < 2) return
  const taper = o.taper ?? 0.45
  const L: Pt[] = []
  const Rr: Pt[] = []
  for (let i = 0; i < n; i++) {
    const p0 = P[Math.max(0, i - 1)]
    const p1 = P[Math.min(n - 1, i + 1)]
    let nx = -(p1[1] - p0[1])
    let ny = p1[0] - p0[0]
    const nl = Math.hypot(nx, ny) || 1
    nx /= nl
    ny /= nl
    const f = n > 1 ? i / (n - 1) : 0
    const ends = Math.min(1, Math.min(f, 1 - f) * 7)
    const wv = 0.8 + 0.36 * (n1(i * 0.08 + seed * 2.3, seed + 9) * 0.5 + 0.5)
    const hw = (lw / 2) * wv * lerp(1 - taper, 1, ends)
    L.push([P[i][0] + nx * hw, P[i][1] + ny * hw])
    Rr.push([P[i][0] - nx * hw, P[i][1] - ny * hw])
  }
  const { c } = sx
  c.save()
  if (o.a !== undefined) c.globalAlpha *= c01(o.a)
  c.fillStyle = color
  c.beginPath()
  c.moveTo(L[0][0], L[0][1])
  for (let i = 1; i < n; i++) c.lineTo(L[i][0], L[i][1])
  for (let i = n - 1; i >= 0; i--) c.lineTo(Rr[i][0], Rr[i][1])
  c.closePath()
  c.fill()
  // 两头圆一点
  const capR = (lw / 2) * (1 - taper) * 0.95
  if (capR > 0.4) {
    c.beginPath()
    c.arc(P[0][0], P[0][1], capR, 0, TAU)
    c.arc(P[n - 1][0], P[n - 1][1], capR, 0, TAU)
    c.fill()
  }
  c.restore()
}

/** 套色错位：描边相对块面挪多少（像两次印上去的） */
export const misreg = (sx: HSx, f = 1): Pt => [sx.u * 0.42 * f, -sx.u * 0.34 * f]

/**
 * 块面：奶油黄（或给的颜色）手绘圆角块，外面一圈错开的玫红墨线。
 * hatch = 里面再加一层斜网线（颜色）；line=null 不要描边；fill=null 只要描边。
 */
export function plate(
  sx: HSx,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  o: { fill?: string | null; line?: string | null; lw?: number; seed?: number; a?: number; off?: number; hatch?: string; hatchGap?: number; amp?: number; k?: number } = {}
): void {
  const { c, u, pal } = sx
  if (w <= 1 || h <= 1) return
  const a = o.a ?? 1
  if (a <= 0.003) return
  const seed = o.seed ?? 1
  const step = clamp(Math.min(w, h) * 0.2, u * 1.1, u * 3.4)
  const amp = sx.amp * (o.amp ?? 1)
  c.save()
  c.globalAlpha *= c01(a)
  const fill = o.fill === undefined ? pal.paper : o.fill
  if (fill) {
    const pts = wob(rrPts(x, y, w, h, r, step), amp, seed, sx.bo)
    smooth(c, pts, true)
    c.fillStyle = fill
    c.fill()
    if (o.hatch) {
      c.save()
      c.clip()
      hatch(c, x - u, y - u, w + u * 2, h + u * 2, o.hatchGap ?? u * 1.1, o.hatch, Math.max(1, u * 0.22))
      c.restore()
    }
  }
  const line = o.line === undefined ? pal.line : o.line
  if (line) {
    const [dx, dy] = misreg(sx, o.off ?? 1)
    const pts = rrPts(x + dx, y + dy, w, h, r, step)
    // 从左上角稍微往里开始，多画一点点盖住接口（手画的框总是首尾搭一下）
    const loop = [...pts, ...pts.slice(0, 3)]
    inkLine(sx, loop, line, o.lw ?? u * 0.42, { seed: seed + 7, amp: 0.8, taper: 0.6, k: o.k })
  }
  c.restore()
}

/** 手绘圆（填色 + 错开的墨线圈） */
export function blob(sx: HSx, cx: number, cy: number, r: number, o: { fill?: string | null; line?: string | null; lw?: number; seed?: number; a?: number; off?: number; ry?: number } = {}): void {
  const { c, u, pal } = sx
  if (r <= 0.5) return
  const a = o.a ?? 1
  if (a <= 0.003) return
  const seed = o.seed ?? 1
  const ry = o.ry ?? r
  const n = Math.max(10, Math.round((TAU * r) / Math.max(u * 1.2, r * 0.22)))
  c.save()
  c.globalAlpha *= c01(a)
  const fill = o.fill === undefined ? pal.paper : o.fill
  if (fill) {
    const pts = wob(ovalPts(cx, cy, r, ry, n, { seed, irr: 0.035 }).slice(0, n), sx.amp, seed, sx.bo)
    smooth(c, pts, true)
    c.fillStyle = fill
    c.fill()
  }
  const line = o.line === undefined ? pal.line : o.line
  if (line) {
    const [dx, dy] = misreg(sx, o.off ?? 1)
    inkLine(sx, ovalPts(cx + dx, cy + dy, r, ry, n, { seed: seed + 3, irr: 0.035, turns: 1.06, a0: -2.1 }), line, o.lw ?? u * 0.4, { seed: seed + 5, taper: 0.6 })
  }
  c.restore()
}

/** 手画的圈（圈住一个词 / 一个数）：k 画到哪 */
export function scribbleRing(sx: HSx, cx: number, cy: number, rx: number, ry: number, color: string, lw: number, k: number, seed = 1): void {
  if (k <= 0.002) return
  const n = Math.max(24, Math.round((TAU * Math.max(rx, ry)) / (sx.u * 1.4)))
  inkLine(sx, ovalPts(cx, cy, rx, ry, n, { a0: -2.5, turns: 1.12, irr: 0.07, seed }), color, lw, { k, seed: seed + 2, taper: 0.7 })
}

/** 波浪下划线（x0 → x1）：k 画到哪 */
export function squiggle(sx: HSx, x0: number, x1: number, y: number, color: string, lw: number, k: number, o: { amp?: number; period?: number; seed?: number } = {}): void {
  if (k <= 0.002 || x1 <= x0) return
  const per = o.period ?? sx.u * 3.2
  const amp = o.amp ?? sx.u * 0.55
  const pts: Pt[] = []
  const n = Math.max(8, Math.round(((x1 - x0) / per) * 8))
  for (let i = 0; i <= n; i++) {
    const x = lerp(x0, x1, i / n)
    pts.push([x, y + Math.sin(((x - x0) / per) * TAU) * amp])
  }
  inkLine(sx, pts, color, lw, { k, seed: o.seed ?? 3, taper: 0.7 })
}

/** 手画箭头（沿 pts 画，最后两笔是箭头） */
export function inkArrow(sx: HSx, pts: Pt[], color: string, lw: number, k = 1, seed = 1): void {
  if (k <= 0.002 || pts.length < 2) return
  inkLine(sx, pts, color, lw, { k: c01(k / 0.82), seed, taper: 0.5 })
  const hk = c01((k - 0.8) / 0.2)
  if (hk <= 0.002) return
  const P = resample(pts, lw)
  const e = P[P.length - 1]
  const b = P[Math.max(0, P.length - 4)]
  const ang = Math.atan2(e[1] - b[1], e[0] - b[0])
  const L = lw * 3.6 * hk
  for (const s of [-1, 1]) {
    const a = ang + Math.PI + s * 0.52
    inkLine(sx, [e, [e[0] + Math.cos(a) * L, e[1] + Math.sin(a) * L]], color, lw * 0.92, { seed: seed + 4 + s, taper: 0.5 })
  }
}

/** 弯一点的连线（a → b，bend 往法线方向鼓多少，按长度比例） */
export function bendPts(a: Pt, b: Pt, bend = 0.12, n = 18): Pt[] {
  const mx = (a[0] + b[0]) / 2
  const my = (a[1] + b[1]) / 2
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const cx = mx - dy * bend
  const cy = my + dx * bend
  const pts: Pt[] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    pts.push([(1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * cx + t * t * b[0], (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * cy + t * t * b[1]])
  }
  return pts
}

/** 手画的勾（k 画到哪） */
export function tick(sx: HSx, x: number, y: number, s: number, color: string, k: number, seed = 1): void {
  inkLine(sx, [[x - s * 0.38, y + s * 0.02], [x - s * 0.1, y + s * 0.3], [x + s * 0.42, y - s * 0.32]], color, Math.max(2, s * 0.17), { k, seed, taper: 0.55 })
}
/** 手画的叉 */
export function cross(sx: HSx, x: number, y: number, s: number, color: string, k: number, seed = 1): void {
  const lw = Math.max(2, s * 0.16)
  inkLine(sx, [[x - s * 0.34, y - s * 0.34], [x + s * 0.34, y + s * 0.34]], color, lw, { k: c01(k * 2), seed, taper: 0.5 })
  inkLine(sx, [[x + s * 0.34, y - s * 0.34], [x - s * 0.34, y + s * 0.34]], color, lw, { k: c01(k * 2 - 1), seed: seed + 3, taper: 0.5 })
}

/** 斜网线（孔版的「网点」平涂替代）：画在当前裁剪区里 */
export function hatch(c: Ctx, x: number, y: number, w: number, h: number, gap: number, color: string, lw: number, ang = -Math.PI / 4): void {
  const d = Math.hypot(w, h)
  const cx = x + w / 2
  const cy = y + h / 2
  c.save()
  c.translate(cx, cy)
  c.rotate(ang)
  c.strokeStyle = color
  c.lineWidth = lw
  c.beginPath()
  for (let p = -d / 2; p <= d / 2; p += gap) {
    c.moveTo(p, -d / 2)
    c.lineTo(p, d / 2)
  }
  c.stroke()
  c.restore()
}

/** 四角星（海报上那种点缀）：fill 填色、line 错开的细描边；k = 弹出来的进度（0..1，带回弹） */
export function sparkle(sx: HSx, x: number, y: number, r: number, fill: string, o: { line?: string | null; rot?: number; a?: number; k?: number; seed?: number } = {}): void {
  const k = o.k ?? 1
  const a = o.a ?? 1
  if (k <= 0.002 || a <= 0.003 || r <= 0.5) return
  const { c, u } = sx
  const s = bk(k)
  const rot = (o.rot ?? 0) + (1 - k) * 0.9 + (H(o.seed ?? 1, sx.bo) - 0.5) * 0.05
  const path = (ox: number, oy: number): void => {
    c.beginPath()
    for (let i = 0; i < 4; i++) {
      const at = rot + (i * Math.PI) / 2 - Math.PI / 2
      const tx = ox + Math.cos(at) * r * s
      const ty = oy + Math.sin(at) * r * s
      const mid = at + Math.PI / 4
      const ix = ox + Math.cos(mid) * r * s * 0.15
      const iy = oy + Math.sin(mid) * r * s * 0.15
      if (i === 0) c.moveTo(tx, ty)
      else c.lineTo(tx, ty)
      const next = at + Math.PI / 2
      c.quadraticCurveTo(ix, iy, ox + Math.cos(next) * r * s, oy + Math.sin(next) * r * s)
    }
    c.closePath()
  }
  c.save()
  c.globalAlpha *= c01(a) * c01(k * 3)
  path(x, y)
  c.fillStyle = fill
  c.fill()
  const line = o.line === undefined ? sx.pal.line : o.line
  if (line) {
    const [dx, dy] = misreg(sx, 0.7)
    path(x + dx, y + dy)
    c.strokeStyle = line
    c.lineWidth = Math.max(1.2, Math.min(u * 0.3, r * 0.12))
    c.lineJoin = 'round'
    c.stroke()
  }
  c.restore()
}

/** 小圆点 */
export function dot(c: Ctx, x: number, y: number, r: number, color: string): void {
  if (r <= 0.2) return
  c.beginPath()
  c.arc(x, y, r, 0, TAU)
  c.fillStyle = color
  c.fill()
}

/** 一圈点缀：几颗四角星 + 小圆点，围着 (cx, cy) 的一个框散开；k 弹出进度，tw 闪 */
export function confetti(sx: HSx, cx: number, cy: number, rx: number, ry: number, n: number, k: number, seed = 1): void {
  if (k <= 0.002) return
  const { pal, u, t } = sx
  const cols = [pal.paper, pal.art, pal.pop]
  for (let i = 0; i < n; i++) {
    // 只散在左右两边（上下常有标签 / 小字，星星压上去看不清）
    const a = (i % 2 ? 0 : Math.PI) + (H(i, seed) - 0.5) * 1.7
    const rr = 0.9 + 0.35 * H(i, seed + 1)
    const x = cx + Math.cos(a) * rx * rr
    const y = cy + Math.sin(a) * ry * rr
    const ki = c01((k - i * 0.05) / 0.6)
    if (i % 3 === 2) dot(sx.c, x, y, u * (0.4 + 0.3 * H(i, seed + 2)) * bk(ki), pal.ink)
    else sparkle(sx, x, y, u * (1.1 + 1.1 * H(i, seed + 3)) * (1 + 0.08 * Math.sin(t * 5 + i)), cols[i % cols.length], { k: ki, seed: seed + i, rot: H(i, seed + 4) * 0.5 })
  }
}

// ── 孔版颗粒 ─────────────────────────────────────────────────────────

let GRAIN: HTMLCanvasElement | null | undefined
function grainCanvas(): HTMLCanvasElement | null {
  if (GRAIN !== undefined) return GRAIN
  GRAIN = null
  if (typeof document === 'undefined') return null
  const cv = document.createElement('canvas')
  cv.width = 192
  cv.height = 192
  const g = cv.getContext('2d')
  if (!g) return null
  const img = g.createImageData(192, 192)
  for (let i = 0; i < 192 * 192; i++) {
    const r = H(i * 1.013, 77)
    const on = r > 0.8
    const light = H(i * 0.77, 78) > 0.42
    img.data[i * 4] = light ? 255 : 20
    img.data[i * 4 + 1] = light ? 250 : 50
    img.data[i * 4 + 2] = light ? 220 : 40
    img.data[i * 4 + 3] = on ? Math.round(((r - 0.8) / 0.2) * 255) : 0
  }
  g.putImageData(img, 0, 0)
  GRAIN = cv
  return cv
}
/** 一层很淡的孔版颗粒（静止的，像印在纸上） */
export function grain(sx: HSx, amt: number, w = sx.w, h = sx.h): void {
  if (amt <= 0.01) return
  const cv = grainCanvas()
  if (!cv) return
  const { c } = sx
  const p = c.createPattern(cv, 'repeat')
  if (!p) return
  c.save()
  c.globalAlpha *= clamp(amt, 0, 1) * 0.22
  c.fillStyle = p
  c.fillRect(0, 0, w, h)
  c.restore()
}

// ── 字 ───────────────────────────────────────────────────────────────

type HTok = { s: string; w: number; hi: boolean; br: boolean }
export type HLaidTok = { s: string; x: number; y: number; w: number; hi: boolean; i: number; line: number }
export type HLaid = { toks: HLaidTok[]; size: number; lineH: number; box: { x: number; y: number; w: number; h: number }; rows: number }

function htoks(c: Ctx, s: string, size: number, font: HFont, ls: number): HTok[] {
  const out: HTok[] = []
  s.split(/\*\*/).forEach((part, pi) => {
    const hi = pi % 2 === 1
    const re = /\n|\/(?!\/)|[A-Za-z0-9][A-Za-z0-9.,'’%+#@_&\-:]*\s*|\s+|[^\sA-Za-z0-9]/gu
    let m: RegExpExecArray | null
    while ((m = re.exec(part))) {
      const t = m[0]
      if (t === '\n' || t === '/') {
        out.push({ s: '', w: 0, hi, br: true })
        continue
      }
      if (/^[，。！？；：、,.!?;:)）」』》%…”]$/.test(t) && out.length && !out[out.length - 1].br) {
        out[out.length - 1].s += t
        continue
      }
      if (/^\s+$/.test(t) && (!out.length || out[out.length - 1].br)) continue
      out.push({ s: t, w: 0, hi, br: false })
    }
  })
  setH(c, size, font, ls)
  for (const t of out) t.w = t.br ? 0 : c.measureText(t.s).width
  noLs(c)
  return out
}

/**
 * 排版（不画）：放得下一行就一行（稍超一点缩字号）；放不下按两三行均分（每行差不多长）；写了 / 或换行的按写的断。
 * y = 整块的竖向中心。
 */
/** fit1 = 稍超宽多少以内缩字号放一行（默认 1.22；竖屏宁可分两行大一点，传 1.06） */
export function layH(c: Ctx, s: string, x: number, y: number, o: { size: number; font?: HFont; maxW: number; lines?: number; align?: CanvasTextAlign; lh?: number; ls?: number; fit1?: number }): HLaid {
  const font = o.font ?? 'dy'
  const ls = o.ls ?? 0
  const maxLines = o.lines ?? 3
  let size = o.size
  const forced = /\n|\/(?!\/)/.test(s.replace(/\*\*/g, ''))
  let toks = htoks(c, s, size, font, ls)
  const sum = (): number => toks.reduce((a, t) => a + t.w, 0)
  const wrap = (limit: number): HTok[][] => {
    const rows: HTok[][] = [[]]
    let w = 0
    for (const t of toks) {
      if (t.br) {
        rows.push([])
        w = 0
        continue
      }
      const row = rows[rows.length - 1]
      if (row.length && w + t.w > limit) {
        rows.push([t])
        w = t.w
      } else {
        row.push(t)
        w += t.w
      }
    }
    return rows.filter((r, i) => r.length || i === 0)
  }
  const rowW = (r: HTok[]): number => r.reduce((a, t) => a + t.w, 0) - (r.length && /\s$/.test(r[r.length - 1].s) ? size * 0.25 : 0)
  let rows: HTok[][] = []
  for (let pass = 0; pass < 7; pass++) {
    if (forced) rows = wrap(o.maxW)
    else {
      const w0 = sum()
      if (w0 <= o.maxW) rows = wrap(Infinity)
      else if (w0 <= o.maxW * (o.fit1 ?? 1.22) && maxLines >= 1 && pass === 0) {
        size *= (o.maxW / w0) * 0.99
        toks = htoks(c, s, size, font, ls)
        rows = wrap(Infinity)
      } else {
        const n = Math.ceil(w0 / o.maxW)
        rows = wrap(Math.min(o.maxW, (w0 / n) * 1.12))
        if (rows.length > n && n < maxLines) rows = wrap(Math.min(o.maxW, (w0 / (n + 1)) * 1.12))
      }
    }
    const widest = Math.max(0, ...rows.map(rowW))
    if (rows.length <= maxLines && widest <= o.maxW * 1.001) break
    size *= rows.length > maxLines ? 0.86 : Math.max(0.7, (o.maxW / widest) * 0.99)
    toks = htoks(c, s, size, font, ls)
  }
  const lineH = size * (o.lh ?? 1.16)
  const totalH = rows.length * lineH
  const align = o.align ?? 'center'
  const out: HLaidTok[] = []
  let idx = 0
  let minX = Infinity
  let maxX = -Infinity
  rows.forEach((row, ri) => {
    const rw = rowW(row)
    let px = align === 'center' ? x - rw / 2 : align === 'right' ? x - rw : x
    const py = y - totalH / 2 + lineH * (ri + 0.5)
    minX = Math.min(minX, px)
    maxX = Math.max(maxX, px + rw)
    for (const t of row) {
      out.push({ s: t.s, x: px, y: py, w: t.w, hi: t.hi, i: idx, line: ri })
      idx += 1
      px += t.w
    }
  })
  if (!Number.isFinite(minX)) minX = maxX = x
  return { toks: out, size, lineH, box: { x: minX, y: y - totalH / 2, w: Math.max(0, maxX - minX), h: totalH }, rows: rows.length }
}

export type BlockO = {
  size: number
  maxW?: number
  lines?: number
  align?: CanvasTextAlign
  font?: HFont
  lh?: number
  /** 第几秒开始、每个字错开、每个字走多久 */
  at?: number
  st?: number
  dur?: number
  /** cut 奶油黄 + 错开的玫红勾边（默认）/ ink 深墨字 + 错开的薄荷底影 / pop 玫红字 + 奶油黄勾边 */
  tone?: 'cut' | 'ink' | 'pop'
  /** 退场：'auto' 跟着片段结尾逐个掉下去（默认）/ 'none' 不退 / 数字 = 入场时间轴第几秒开始退 */
  outAt?: number | 'auto' | 'none'
  a?: number
}

/**
 * 剪纸大字：每个字（英文按词）像剪下来贴上去 —— 从上面落下来、带回弹，贴好以后略歪，跟着沸腾线微微抖；
 * 先印一遍填色，再印一遍错开的勾边。**重点词** 换重点色。y = 整块的竖向中心，返回排版结果。
 */
export function blockWords(sx: HSx, s: string, x: number, y: number, o: BlockO): HLaid {
  const { c, pal, u } = sx
  const font = o.font ?? 'dy'
  const L = layH(c, s, x, y, { size: o.size, font, maxW: o.maxW ?? sx.w * 0.84, lines: o.lines ?? 3, align: o.align, lh: o.lh, fit1: sx.P ? 1.06 : 1.22 })
  const n = L.toks.length
  const at = o.at ?? 0
  const st = o.st ?? Math.min(0.06, 1.1 / Math.max(1, n))
  const dur = o.dur ?? 0.5
  const tone = o.tone ?? 'cut'
  const size = L.size
  type Placed = { t: HLaidTok; x: number; y: number; rot: number; sc: number; a: number }
  const placed: Placed[] = []
  for (const t of L.toks) {
    const raw = c01((sx.T - at - t.i * st) / dur)
    if (raw <= 0.002) continue
    let ko = 0
    if (typeof o.outAt === 'number') ko = p2in(c01((sx.T - o.outAt - t.i * 0.025) / 0.35))
    else if (o.outAt !== 'none') ko = sx.out(t.i, n)
    if (ko >= 0.998) continue
    const kin = bk(raw)
    const tilt = (H(t.i * 3.1 + s.length, 21) - 0.5) * 0.07 + (H(t.i * 1.7, sx.bo + 5) - 0.5) * 0.018 * (sx.amp > 0 ? 1 : 0)
    placed.push({
      t,
      x: t.x + t.w / 2,
      y: t.y - (1 - kin) * size * 0.32 + ko * size * 0.4 + (H(t.i * 2.3, sx.bo + 9) - 0.5) * sx.amp * 0.5,
      rot: tilt + (1 - raw) * (H(t.i, 23) - 0.5) * 0.5,
      sc: lerp(0.35, 1, kin) * (1 - ko * 0.35),
      a: c01(raw * 4) * (1 - ko) * (o.a ?? 1)
    })
  }
  if (!placed.length) return L
  const [mx, my] = misreg(sx, Math.max(0.6, size / (u * 7)))
  const pass = (fill: (p: Placed) => string | null, stroke: (p: Placed) => string | null, dx: number, dy: number, lw: number): void => {
    for (const p of placed) {
      const f = fill(p)
      const k = stroke(p)
      if (!f && !k) continue
      c.save()
      c.globalAlpha *= c01(p.a)
      c.translate(p.x + dx, p.y + dy)
      c.rotate(p.rot)
      c.scale(p.sc, p.sc)
      setH(c, size, font)
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      if (f) {
        c.fillStyle = f
        c.fillText(p.t.s.trimEnd(), 0, 0)
      }
      if (k) {
        c.strokeStyle = k
        c.lineWidth = lw
        c.lineJoin = 'round'
        c.strokeText(p.t.s.trimEnd(), 0, 0)
      }
      c.restore()
    }
  }
  const lw = Math.max(1.5, size * 0.052)
  if (tone === 'ink') {
    pass((p) => (p.t.hi ? pal.pop : pal.art), () => null, -mx * 1.2, -my * 1.2, lw)
    pass((p) => (p.t.hi ? pal.pop : pal.ink), () => null, 0, 0, lw)
  } else if (tone === 'pop') {
    pass((p) => (p.t.hi ? pal.ink : pal.pop), () => null, 0, 0, lw)
    pass(() => null, () => pal.paper, mx, my, lw)
  } else {
    pass((p) => (p.t.hi ? pal.hiFill : pal.paper), () => null, 0, 0, lw)
    pass(() => null, (p) => (p.t.hi ? pal.hiLine : pal.line), mx, my, lw)
  }
  return L
}

/** 一行小字（超宽缩字号），返回实际宽度 */
export function note(sx: HSx, s: string, x: number, y: number, o: { size: number; color?: string; align?: CanvasTextAlign; font?: HFont; maxW?: number; a?: number; base?: CanvasTextBaseline }): number {
  if (!s) return 0
  const a = o.a ?? 1
  if (a <= 0.003) return 0
  const { c } = sx
  const font = o.font ?? 'mk'
  let size = o.size
  setH(c, size, font)
  let w = c.measureText(s).width
  if (o.maxW && w > o.maxW) {
    size = Math.max(o.size * 0.55, (size * o.maxW) / w)
    setH(c, size, font)
    w = c.measureText(s).width
  }
  c.save()
  c.globalAlpha *= c01(a)
  c.textAlign = o.align ?? 'left'
  c.textBaseline = o.base ?? 'middle'
  c.fillStyle = o.color ?? sx.pal.ink
  c.fillText(s, x, y)
  c.restore()
  return w
}

/** 量一行小字 */
export function noteW(c: Ctx, s: string, size: number, font: HFont = 'mk'): number {
  setH(c, size, font)
  return c.measureText(s).width
}

/** 多行小字（按宽度折行，最多 lines 行），返回用掉的高度 */
export function para(sx: HSx, s: string, x: number, y: number, o: { size: number; maxW: number; color?: string; align?: CanvasTextAlign; font?: HFont; lines?: number; lh?: number; a?: number; n?: number }): number {
  if (!s) return 0
  const { c } = sx
  const font = o.font ?? 'mk'
  setH(c, o.size, font)
  const rows: string[] = []
  let cur = ''
  for (const ch of Array.from(s)) {
    if (ch === '\n') {
      rows.push(cur)
      cur = ''
      continue
    }
    if (c.measureText(cur + ch).width > o.maxW && cur) {
      if (/^[，。！？；：、,.!?;:)）」』》]$/.test(ch)) {
        cur += ch
        continue
      }
      rows.push(cur)
      cur = ch
    } else cur += ch
  }
  if (cur) rows.push(cur)
  const lines = rows.slice(0, o.lines ?? 3)
  const lh = o.size * (o.lh ?? 1.35)
  let shown = o.n ?? Infinity
  lines.forEach((row, i) => {
    const part = shown >= row.length ? row : Array.from(row).slice(0, Math.max(0, Math.floor(shown))).join('')
    shown -= row.length
    if (part) note(sx, part, x, y + i * lh, { size: o.size, color: o.color, align: o.align, font, a: o.a })
  })
  return lines.length * lh
}

// ── 窗口 / 图标 / 入场 ───────────────────────────────────────────────

/**
 * 手画的软件窗口：块面 + 错开描边，顶上一条标题栏（左边三个小圆点、中间标题），返回内容区。
 * dark = 深色块面（命令行）。
 */
export function win(sx: HSx, x: number, y: number, w: number, h: number, o: { title?: string; dark?: boolean; seed?: number; a?: number; fill?: string } = {}): { x: number; y: number; w: number; h: number } {
  const { c, u, pal } = sx
  const bar = Math.max(u * 3.2, Math.min(u * 4.4, h * 0.13))
  const r = u * 1.6
  const fill = o.fill ?? (o.dark ? pal.slab : pal.paper)
  plate(sx, x, y, w, h, r, { fill, seed: o.seed ?? 3, a: o.a })
  const a = o.a ?? 1
  if (a <= 0.003) return { x: x + u * 1.6, y: y + bar + u, w: w - u * 3.2, h: h - bar - u * 2 }
  c.save()
  c.globalAlpha *= c01(a)
  const cols = [pal.pop, pal.art, o.dark ? pal.slabFg : pal.inkSoft]
  cols.forEach((col, i) => dot(c, x + u * 2.2 + i * u * 1.6, y + bar / 2, u * 0.55, col))
  if (o.title) note(sx, o.title, x + w / 2, y + bar / 2 + u * 0.1, { size: u * 1.7, color: o.dark ? pal.slabFg : pal.ink, align: 'center', font: 'mono', maxW: w - u * 14 })
  inkLine(sx, [[x + u * 0.8, y + bar], [x + w - u * 0.8, y + bar]], o.dark ? pal.slabFg : pal.ink, Math.max(1, u * 0.16), { seed: (o.seed ?? 3) + 11, taper: 0.3, a: 0.35 })
  c.restore()
  return { x: x + u * 1.6, y: y + bar + u * 0.9, w: w - u * 3.2, h: h - bar - u * 1.9 }
}

/** 线稿图标：后面一团错开的浅薄荷平涂，前面深一点的线 */
export function artIcon(sx: HSx, name: string, x: number, y: number, size: number, o: { blob?: boolean; color?: string; fill?: string; seed?: number; a?: number; lw?: number } = {}): void {
  const a = o.a ?? 1
  if (a <= 0.003 || size <= 1) return
  const { c, u, pal } = sx
  c.save()
  c.globalAlpha *= c01(a)
  if (o.blob !== false) blob(sx, x + u * 0.35, y + u * 0.3, size * 0.62, { fill: o.fill ?? pal.artFill, line: null, seed: o.seed ?? 2 })
  const dx = (H(o.seed ?? 2, sx.bo) - 0.5) * sx.amp * 0.4
  kIcon(c, name, x + dx, y, size, o.color ?? pal.artInk, { lw: o.lw ?? 2.3 })
  c.restore()
}

/** 入场进度（at 秒开始、dur 秒走完，0..1，不带缓动） */
export const kin = (sx: HSx, at: number, dur = 0.5): number => c01((sx.T - at) / Math.max(1e-3, dur))

/** 贴纸贴上去：以 (cx, cy) 为中心从小弹到 1、旋转回正、淡入（k 0..1 原始进度） */
export function stick(sx: HSx, cx: number, cy: number, k: number, fn: () => void, o: { rot?: number; from?: number } = {}): void {
  if (k <= 0.002) return
  const { c } = sx
  const s = lerp(o.from ?? 0.35, 1, bk(k))
  c.save()
  c.globalAlpha *= c01(k * 3.5)
  c.translate(cx, cy)
  c.rotate((o.rot ?? 0.12) * (1 - EZ.out(k)))
  c.scale(s, s)
  c.translate(-cx, -cy)
  fn()
  c.restore()
}

/** 每个零件固定的一点歪（-amt..amt 弧度） */
export const tiltOf = (seed: number, amt = 0.03): number => (H(seed, 31) - 0.5) * 2 * amt

/** 大字字号（1080p 横屏 ≈ 133px、竖屏 ≈ 112px：放进太空手机的屏幕缩到 0.62 也要看得清） */
export const BIG = (sx: HSx, f = 1): number => sx.u * (sx.P ? 6.2 : 7.4) * f
