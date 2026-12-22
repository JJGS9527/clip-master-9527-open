/**
 * 三维动效 风格9「动效卡片」的绘制工具箱（零件画法在 fxEb7Mv<类>.ts，注册在 fxEb7Mv.ts，中文名和参数表在 fxEb7MvMeta.ts）。
 *
 * 画风：真人口播上叠一张「有实体感」的卡片 —— 烟熏玻璃面（顶边高光、1px 亮边、长软投影）、一次掠过的高光、
 * 品牌主色只点在一个重点上、成功态一律语义绿；每张卡片有一下「落点」（盖章、点击、对勾、数字停住）对在说到的词上。
 * 运动：入场 expo-out 长尾、弹簧只给位移和缩放、退场在最后 0.35 秒加速离开；第 0 帧是空的（卡片切在词上）。
 * 版式、尺寸和动作参考 Motion Director 的 moves 库（Sharbel，MIT），在本软件的画布引擎里重画。
 *
 * 约定：
 * - 坐标一律是整个画面的像素坐标；R 是这张卡能用的区域（叠加时避开人脸 / 字幕位，整屏插入时是居中的安全框）；
 * - 尺寸单位 U = 画面短边 / 1080（1080p 下 1 像素），原库里写 34 * u 的地方这里写 34 * U；
 * - 区域的形状决定版式：x.P 竖条 / x.SQ 近方 / 都不是就是横条；
 * - 随机一律走 x.rand(seed)，任意时刻 seek 结果一致。
 */
import type { MotionParamDef, MotionValues } from './motionParams'
import type { MotionSoundCue } from './motionSound'
import type { MotionPicture } from './motionImages'
import { fam, hasIcon, icon as tablerIcon, layer } from './motionLib/kit'
import { EZ, al, bezier, c01, clamp, lerp, mix, rgbOf, rrect, fillR, strokeR, circ, line, shadowOn, shadowOff, coverImg, TAU, type Box, type Pt } from './fxEb7SaasKit'

export { EZ, al, bezier, c01, clamp, lerp, mix, rgbOf, rrect, fillR, strokeR, circ, line, shadowOn, shadowOff, coverImg, TAU, type Box, type Pt }
export type Ctx = CanvasRenderingContext2D

// ── 类型 ─────────────────────────────────────────────────────────────

export type MvCat = 'social' | 'creator' | 'ai' | 'dev' | 'productivity' | 'business' | 'data' | 'paper' | 'system' | 'explain'

/** 中文名、用法、默认时长、自己的参数（fxEb7MvMeta.ts） */
export type MvMeta = {
  cn: string
  cat: MvCat
  sec: number
  /** 能透明叠在口播上；false = 只能整屏插入（自带底） */
  alpha: boolean
  /** 用到的品牌图：mark 头像标 / logo 标志 / screens 产品截图 1、2 / people 人物照片 1、2 / screen 只有截图 1 / person 只有照片 1 */
  imgs?: string[]
  note: string
  params: MotionParamDef[]
}

/** 画法（fxEb7Mv<类>.ts） */
export type MvArt = {
  id: string
  /** 画完整的那一刻（缩略图取这一帧） */
  still: number
  /** 入场要多久（片段比它短时整条时间轴等比压缩），默认 still */
  build?: number
  sounds: MotionSoundCue[]
  draw: (x: Mx) => void
  /**
   * 这张卡用到的公共参数：brand 品牌名（x.brand、markTile / avatar 没给图时的首字）· handle 账号（x.handle）· accent 主色 · accent2 辅色。
   * fxEb7Mv.ts 只给这张卡拼上列出来的几个（[名字, when] = 只在某个模式下才起作用；[名字, when, whenAny] = 几个条件满足一个就起作用）；不写 = 四个都拼（还没按参数体检整理过的卡）。
   * look 卡面明暗（只在整屏插入时起作用的卡写 ['look', [{ key: 'bg', is: ['look'] }]]）。放在哪 / 底每张都有，不用写。
   */
  uses?: Array<MvCommon | [MvCommon, NonNullable<MotionParamDef['when']>, NonNullable<MotionParamDef['whenAny']>?]>
}
export type MvCommon = 'brand' | 'handle' | 'accent' | 'accent2' | 'look'

export type MvPal = {
  dark: boolean
  accent: string
  accent2: string
  /** 字 / 弱字 / 卡面 / 卡面亮一档 / 整屏底 / 纸 */
  ink: string
  muted: string
  surface: string
  surface2: string
  ground: string
  paper: string
  paperInk: string
  ok: string
  bad: string
  warn: string
  /** 卡面上的亮边 / 分隔线 */
  rim: string
  sep: string
}

export type Mx = {
  c: Ctx
  /** 画面宽高 */
  W: number
  H: number
  /** 这张卡能用的区域（画面坐标） */
  R: Box
  /** 零件开画时的变换（R 所在的坐标系）；入场位移 / 光标按它收在区域里，没有就不收 */
  base?: DOMMatrix
  /** 画面短边 / 1080 */
  U: number
  /** 区域是竖条 / 近方；画面是竖屏 */
  P: boolean
  SQ: boolean
  FP: boolean
  /** true = 叠在口播上（透明）；false = 整屏插入（已经画了底） */
  alpha: boolean
  /** 入场时间轴上的秒（片段太短时已等比压缩）/ 真实秒 / 片段秒数 / 退场进度 */
  T: number
  t: number
  D: number
  X: number
  /** 局部进度：从 a 秒开始 d 秒走完（默认 expo-out） */
  k: (a: number, d: number, ease?: Ease) => number
  v: MotionValues
  s: (key: string, def?: string) => string
  n: (key: string, def?: number) => number
  b: (key: string, def?: boolean) => boolean
  /** 逗号 / 顿号 / | 分开的列表（空项去掉） */
  list: (key: string, def?: string) => string[]
  pal: MvPal
  /** 品牌名 / 账号（没给账号就是 @品牌名） */
  brand: string
  handle: string
  /** 图片参数对应的画面（没选图 / 没加载好返回 null） */
  pic: (key: string) => MotionPicture | null
  rand: (seed: number) => () => number
}

// ── 缓动（和 GSAP 的同名曲线一致）────────────────────────────────────

export type Ease = (t: number) => number
const pow = (p: number): { o: Ease; i: Ease; io: Ease } => ({
  o: (t) => 1 - Math.pow(1 - c01(t), p),
  i: (t) => Math.pow(c01(t), p),
  io: (t) => {
    const x = c01(t)
    return x < 0.5 ? Math.pow(2 * x, p) / 2 : 1 - Math.pow(2 - 2 * x, p) / 2
  }
})
const P1 = pow(2)
const P2 = pow(3)
const P3 = pow(4)
const P4 = pow(5)
/** back.out(s)：冲过头一点再回来 */
export const backOut =
  (s = 1.7): Ease =>
    (t) => {
      const x = c01(t) - 1
      return 1 + (s + 1) * x * x * x + s * x * x
    }
export const backIn =
  (s = 1.7): Ease =>
    (t) => {
      const x = c01(t)
      return (s + 1) * x * x * x - s * x * x
    }
/** elastic.out(a, p)：GSAP 默认 1, 0.3 */
export const elasticOut =
  (a = 1, p = 0.3): Ease =>
    (t) => {
      const x = c01(t)
      if (x === 0 || x === 1) return x
      const amp = Math.max(1, a)
      const s = (p / TAU) * Math.asin(1 / amp)
      return amp * Math.pow(2, -10 * x) * Math.sin(((x - s) * TAU) / p) + 1
    }
/** steps(n)：纸片 / 定格的「一拍两帧」 */
export const steps =
  (n: number): Ease =>
    (t) =>
      Math.min(1, Math.floor(c01(t) * Math.max(1, n)) / Math.max(1, n))
export const E = {
  expo: EZ.out,
  expoIn: bezier(0.95, 0.05, 0.795, 0.035),
  expoIO: bezier(0.87, 0, 0.13, 1),
  p1: P1.o,
  p1i: P1.i,
  p1io: P1.io,
  p2: P2.o,
  p2i: P2.i,
  p2io: P2.io,
  p3: P3.o,
  p3i: P3.i,
  p3io: P3.io,
  p4: P4.o,
  p4i: P4.i,
  sine: (t: number): number => -(Math.cos(Math.PI * c01(t)) - 1) / 2,
  sineO: (t: number): number => Math.sin((c01(t) * Math.PI) / 2),
  circ: (t: number): number => Math.sqrt(1 - Math.pow(c01(t) - 1, 2)),
  back: backOut(1.7),
  back2: backOut(2),
  back3: backOut(3),
  lin: (t: number): number => c01(t)
}

// ── 小工具 ───────────────────────────────────────────────────────────

/** 种子随机（同一个种子任何时刻结果一致） */
export function rng(seed: number): () => number {
  let s = seed | 0
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let r = Math.imul(s ^ (s >>> 15), 1 | s)
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}
/** 逗号 / 顿号 / 竖线 / 换行分开 */
export function splitList(raw: string): string[] {
  return String(raw ?? '')
    .split(/\s*(?:[,，、|｜\n])\s*/)
    .map((s) => s.trim())
    .filter(Boolean)
}
/** 数值列表：逗号分开，但「1,240」这种千分位不拆 */
export function valueList(raw: string): string[] {
  return String(raw ?? '')
    .split(/\s*(?:[，、|｜\n]|,(?!\d{3}(?:\D|$)))\s*/)
    .map((s) => s.trim())
    .filter(Boolean)
}
/** 「名字: 值; 名字: 值」这类成对的项（分号 / 换行分开，冒号分名值） */
export function pairs(raw: string): Array<[string, string]> {
  return String(raw ?? '')
    .split(/\s*[;；\n]\s*/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const i = s.search(/[:：]/)
      return i < 0 ? [s, ''] : [s.slice(0, i).trim(), s.slice(i + 1).trim()]
    })
}
/** 第一个字（中文首字 / 英文首字母大写），做头像、品牌标 */
export function initial(s: string, def = '我'): string {
  const ch = Array.from(String(s ?? '').replace(/^[@#\s]+/, '').trim())[0]
  return ch ? ch.toUpperCase() : def
}
/** 品牌名里的 {brand} 换掉 */
export const withBrand = (s: string, brand: string): string => String(s ?? '').split('{brand}').join(brand)

// ── 颜色 ─────────────────────────────────────────────────────────────

/** 颜色往白（t > 0）或往黑（t < 0）推 */
export function tint(color: string, t: number): string {
  return t >= 0 ? mix(color, '#ffffff', c01(t)) : mix(color, '#000000', c01(-t))
}
export const luma = (color: string): number => {
  const [r, g, b] = rgbOf(color)
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
}
/** 压在这个底色上的字 */
export const onColor = (bg: string): string => (luma(bg) > 0.6 ? '#16151A' : '#FFFFFF')

const HEX = /^#[0-9a-f]{3,8}$/i
export function palOf(v: MotionValues): MvPal {
  const pick = (key: string, def: string): string => {
    const x = typeof v[key] === 'string' ? String(v[key]).trim() : ''
    return HEX.test(x) ? x : def
  }
  const accent = pick('accent', '#FF6A3D')
  const accent2 = pick('accent2', '#7C5CFF')
  const light = v.look === 'light'
  if (light)
    return {
      dark: false,
      accent,
      accent2,
      ink: '#17161C',
      muted: '#77747F',
      surface: '#FBFAF8',
      surface2: '#FFFFFF',
      ground: '#ECEAE6',
      paper: '#F3EFE6',
      paperInk: '#1E1B18',
      ok: '#16B862',
      bad: '#F0484E',
      warn: '#F59E0B',
      rim: 'rgba(20,18,28,0.10)',
      sep: 'rgba(20,18,28,0.08)'
    }
  return {
    dark: true,
    accent,
    accent2,
    ink: '#F4F2EE',
    muted: '#8D8A96',
    surface: '#1A1820',
    surface2: '#25232C',
    ground: '#0E0D12',
    paper: '#F3EFE6',
    paperInk: '#1E1B18',
    ok: '#2BD67B',
    bad: '#FF5A5F',
    warn: '#FFB020',
    rim: 'rgba(255,255,255,0.11)',
    sep: 'rgba(255,255,255,0.08)'
  }
}

// ── 字 ───────────────────────────────────────────────────────────────

/** disp 标题 / 大数字（黑体最粗）· body 正文 · num 西文数字 · mono 代码 · serif 衬线（纸面）· hand 手写 · cond 窄体 */
export type FontKind = 'disp' | 'body' | 'num' | 'mono' | 'serif' | 'hand' | 'cond' | 'kai'
let FONTS: Record<FontKind, string> | null = null
export function fontOf(kind: FontKind): string {
  if (!FONTS) {
    const sans = fam('sans')
    FONTS = {
      disp: sans,
      body: sans,
      num: `"Segoe UI Variable Display", "Segoe UI", ${sans}`,
      mono: fam('mono'),
      serif: `"Georgia", ${fam('serif')}`,
      hand: fam('marker'),
      cond: fam('cond'),
      kai: fam('kai')
    }
  }
  return FONTS[kind]
}
type Spaced = Ctx & { letterSpacing?: string }
export function setFont(c: Ctx, size: number, weight = 700, kind: FontKind = 'body', ls = 0, italic = false): void {
  c.font = `${italic ? 'italic ' : ''}${Math.round(clamp(weight, 100, 900))} ${Math.max(1, Math.round(size * 10) / 10)}px ${fontOf(kind)}`
  const s = c as Spaced
  if (typeof s.letterSpacing === 'string') s.letterSpacing = ls ? `${(ls * size).toFixed(2)}px` : '0px'
}
function resetLs(c: Ctx): void {
  const s = c as Spaced
  if (typeof s.letterSpacing === 'string' && s.letterSpacing !== '0px') s.letterSpacing = '0px'
}

export type TextO = {
  size: number
  weight?: number
  kind?: FontKind
  color?: string | CanvasGradient
  align?: CanvasTextAlign
  base?: CanvasTextBaseline
  /** 字距（em） */
  ls?: number
  /** 超过这个宽度先缩字（最小到 min × size），再截断加省略号 */
  maxW?: number
  min?: number
  a?: number
  italic?: boolean
}

export function measure(c: Ctx, s: string, o: TextO): number {
  setFont(c, o.size, o.weight, o.kind, o.ls, o.italic)
  const w = c.measureText(s).width
  resetLs(c)
  return w
}
/** 放得下 maxW 的字号（不小于 size × min） */
export function fitSize(c: Ctx, s: string, o: TextO): number {
  if (!o.maxW || !s) return o.size
  const w = measure(c, s, o)
  if (w <= o.maxW) return o.size
  return Math.max(o.size * (o.min ?? 0.5), (o.size * o.maxW) / w)
}

/** 一行字，返回实际宽度（超宽先缩字号再截断） */
export function text(c: Ctx, s: string, x: number, y: number, o: TextO): number {
  if (!s) return 0
  const a = o.a ?? 1
  const size = fitSize(c, s, o)
  setFont(c, size, o.weight, o.kind, o.ls, o.italic)
  let str = s
  let w = c.measureText(str).width
  if (o.maxW && w > o.maxW + 0.5) {
    const ch = Array.from(str)
    while (ch.length > 1 && c.measureText(`${ch.join('')}…`).width > o.maxW) ch.pop()
    str = `${ch.join('')}…`
    w = c.measureText(str).width
  }
  if (a > 0.003) {
    c.textAlign = o.align ?? 'left'
    c.textBaseline = o.base ?? 'middle'
    const prev = c.globalAlpha
    c.globalAlpha = prev * c01(a)
    c.fillStyle = o.color ?? '#fff'
    c.fillText(str, x, y)
    c.globalAlpha = prev
  }
  resetLs(c)
  return w
}

const CJK = /[\u2e80-\u2fff\u3000-\u303f\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\uff00-\uffef]/
export const isCjk = (s: string): boolean => CJK.test(s)
/** 拆成逐个出场的小块：中文一个字一块（标点贴前一个字），西文一个词一块（带后面的空格） */
export function tokens(s: string): string[] {
  const out: string[] = []
  const re = /[A-Za-z0-9][A-Za-z0-9.,'’%+#@_&\-:/$¥€£]*\s*|\s+|[^\sA-Za-z0-9]/gu
  let m: RegExpExecArray | null
  while ((m = re.exec(s))) {
    const t = m[0]
    if (/^\s+$/.test(t)) {
      if (out.length) out[out.length - 1] += t
      continue
    }
    if (/^[，。！？；：、,.!?;:)）」』》%…]$/.test(t) && out.length) {
      out[out.length - 1] += t
      continue
    }
    out.push(t)
  }
  return out
}
/** 按宽度折行（中文按字、西文按词），返回每行的字 */
export function wrap(c: Ctx, s: string, maxW: number, o: TextO): string[] {
  setFont(c, o.size, o.weight, o.kind, o.ls, o.italic)
  const lines: string[] = []
  for (const para of String(s ?? '').split(/\n|\\n/)) {
    let cur = ''
    for (const tk of tokens(para)) {
      const next = cur + tk
      if (cur && c.measureText(next.trimEnd()).width > maxW) {
        lines.push(cur.trimEnd())
        cur = tk.trimStart()
      } else cur = next
    }
    lines.push(cur.trimEnd())
  }
  resetLs(c)
  return lines.filter((l, i) => l || i < lines.length - 1)
}
/** 多行字（顶对齐），返回总高度；lines 超过上限时整体缩字号 */
export function para(c: Ctx, s: string, x: number, y: number, maxW: number, o: TextO & { lh?: number; lines?: number }): number {
  let size = o.size
  let ls = wrap(c, s, maxW, { ...o, size })
  const cap = o.lines ?? 99
  while (ls.length > cap && size > o.size * 0.6) {
    size *= 0.92
    ls = wrap(c, s, maxW, { ...o, size })
  }
  const lh = size * (o.lh ?? 1.32)
  ls.slice(0, cap).forEach((l, i) => text(c, l, x, y + lh * (i + 0.5), { ...o, size, maxW: undefined, base: 'middle' }))
  return lh * Math.min(cap, ls.length)
}

export type WordsO = TextO & {
  /** 第几秒开始、每块错开、每块走多久 */
  at: number
  stagger?: number
  dur?: number
  /** blur 由模糊变清楚 · up 从下面升起 · fade 只淡入 · pop 放大落定 · type 逐字打出 */
  mode?: 'blur' | 'up' | 'fade' | 'pop' | 'type'
  /** 重点（**词**）的颜色 */
  hi?: string
}
/**
 * 逐字 / 逐词出场的一行（超宽先缩字号）。**包起来的**是重点，用 hi 色。返回 { w, size, end }（end = 最后一块走完的秒）。
 */
export function words(x: Mx, s: string, px: number, py: number, o: WordsO): { w: number; size: number; end: number } {
  const c = x.c
  const parts = String(s ?? '').split(/\*\*/)
  const toks: Array<{ s: string; hi: boolean }> = []
  parts.forEach((p, i) => tokens(p).forEach((t) => toks.push({ s: t, hi: i % 2 === 1 })))
  const plain = toks.map((t) => t.s).join('')
  const size = fitSize(c, plain, o)
  const st = o.stagger ?? (isCjk(plain) ? 0.045 : 0.075)
  const dur = o.dur ?? 0.5
  setFont(c, size, o.weight ?? 800, o.kind ?? 'disp', o.ls, o.italic)
  const ws = toks.map((t) => c.measureText(t.s).width)
  const total = ws.reduce((a, b) => a + b, 0)
  resetLs(c)
  const align = o.align ?? 'left'
  let cx = align === 'center' ? px - total / 2 : align === 'right' ? px - total : px
  const mode = o.mode ?? 'blur'
  const a0 = o.a ?? 1
  toks.forEach((t, i) => {
    const at = o.at + i * st
    const k = mode === 'type' ? (x.T >= at ? 1 : 0) : x.k(at, dur, mode === 'pop' ? E.back2 : E.expo)
    if (k > 0.002) {
      c.save()
      const color = t.hi ? (o.hi ?? x.pal.accent) : (o.color ?? x.pal.ink)
      if (mode === 'blur' && k < 0.98) c.filter = `blur(${((1 - k) * size * 0.16).toFixed(2)}px)`
      let dy = 0
      if (mode === 'up') dy = (1 - k) * size * 0.45
      if (mode === 'blur') dy = (1 - k) * size * 0.08
      if (mode === 'pop') {
        const cxm = cx + ws[i] / 2
        c.translate(cxm, py)
        const sc = 0.4 + 0.6 * k
        c.scale(sc, sc)
        c.translate(-cxm, -py)
      }
      text(c, t.s, cx, py + dy, { ...o, size, weight: o.weight ?? 800, kind: o.kind ?? 'disp', align: 'left', maxW: undefined, color, a: a0 * c01(mode === 'pop' ? k * 2 : k) })
      c.restore()
    }
    cx += ws[i]
  })
  return { w: total, size, end: o.at + Math.max(0, toks.length - 1) * st + dur }
}

// ── 数字 ─────────────────────────────────────────────────────────────

export type NumFmt = { pre: string; n: number; dec: number; grp: boolean; post: string }
/** 「¥48.2K」「12,400」「4.8%」拆成前缀 / 数 / 小数位 / 千分位 / 后缀 */
export function parseNum(raw: string | number): NumFmt {
  const s = String(raw ?? '0').trim()
  const m = /^([^\d-]*)(-?[\d,]*\.?\d+)(.*)$/.exec(s)
  if (!m) return { pre: '', n: 0, dec: 0, grp: false, post: s }
  const r = m[2]
  const dec = (r.split('.')[1] || '').length
  const n = parseFloat(r.replace(/,/g, ''))
  return { pre: m[1], n, dec, grp: r.includes(',') || (Math.abs(n) >= 10000 && !dec), post: m[3] }
}
export function fmtNum(p: NumFmt, v: number): string {
  const body = p.grp ? v.toLocaleString('en-US', { minimumFractionDigits: p.dec, maximumFractionDigits: p.dec }) : v.toFixed(p.dec)
  return p.pre + body + p.post
}
/** 数到 raw 的 k（0..1）处 */
export function countTo(raw: string | number, k: number, from = 0): string {
  const p = parseNum(raw)
  return fmtNum(p, lerp(from, p.n, c01(k)))
}
/** 1234 → 1,234 */
export const grp = (n: number): string => Math.round(n).toLocaleString('en-US')
/** 大数字缩写：1.2万 / 3.4亿 */
export function wan(n: number): string {
  const a = Math.abs(n)
  if (a >= 1e8) return `${(n / 1e8).toFixed(a >= 1e9 ? 0 : 1).replace(/\.0$/, '')}亿`
  if (a >= 1e4) return `${(n / 1e4).toFixed(a >= 1e5 ? 0 : 1).replace(/\.0$/, '')}万`
  return grp(n)
}

// ── 入场 / 变换 ──────────────────────────────────────────────────────

/** 以 (cx, cy) 为中心缩放 / 旋转（调用前后自己 save / restore） */
export function about(c: Ctx, cx: number, cy: number, sc: number, rot = 0, sy = sc): void {
  c.translate(cx, cy)
  if (rot) c.rotate(rot)
  c.scale(sc, sy)
  c.translate(-cx, -cy)
}
/** 透明底卡：当前变换相对 x.base（区域 R 的坐标系）的缩放 + 平移；整屏插入、没记 base、带旋转 / 斜切时返回 null */
function toBase(x: Mx): DOMMatrix | null {
  if (!x.alpha || !x.base || typeof x.c.getTransform !== 'function') return null
  const m = x.base.inverse().multiply(x.c.getTransform())
  if (Math.abs(m.b) > 1e-6 || Math.abs(m.c) > 1e-6 || m.a <= 1e-6 || m.d <= 1e-6) return null
  return m
}
/**
 * 透明底卡入场位移（dx / dy，单位 U，当前坐标系里的框 b）按这块到区域边的空隙收小，入场时不出区域；
 * shrink = 入场时以框中心缩小的比例（让出的那点也算进空隙）。停稳后位移本来就是 0，画面不变。整屏插入原样返回。
 */
export function roomShift(x: Mx, b: Box, dx: number, dy: number, shrink = 0): [number, number] {
  const m = dx || dy ? toBase(x) : null
  if (!m) return [dx, dy]
  const { R, U } = x
  const x0 = m.a * b.x + m.e
  const y0 = m.d * b.y + m.f
  const roomX = (gap: number): number => Math.max(0, gap / (m.a * U) + (shrink * b.w) / (2 * U))
  const roomY = (gap: number): number => Math.max(0, gap / (m.d * U) + (shrink * b.h) / (2 * U))
  if (dy > 0) dy = Math.min(dy, roomY(R.y + R.h - y0 - m.d * b.h))
  else if (dy < 0) dy = -Math.min(-dy, roomY(y0 - R.y))
  if (dx > 0) dx = Math.min(dx, roomX(R.x + R.w - x0 - m.a * b.w))
  else if (dx < 0) dx = -Math.min(-dx, roomX(x0 - R.x))
  return [dx, dy]
}
export type EnterO = { dur?: number; dy?: number; dx?: number; from?: number; blur?: number; ease?: Ease; rot?: number }
/**
 * 一块东西入场：淡入 + 从下面浮上来 + 由小到大 + 由模糊变清楚（原库最常见的那一下）。
 * 在当前变换上叠加（调用前 save，画完 restore）；返回进度（0 = 还没出来，调用方直接跳过别画）。
 */
export function enter(x: Mx, at: number, b: Box, o: EnterO = {}): number {
  const k = x.k(at, o.dur ?? 0.7, o.ease ?? E.expo)
  if (k <= 0.002) return 0
  const c = x.c
  c.globalAlpha *= c01(k * 1.4)
  const cx = b.x + b.w / 2
  const cy = b.y + b.h / 2
  const [dx, dy] = roomShift(x, b, o.dx ?? 0, o.dy ?? 40, 1 - (o.from ?? 0.94))
  c.translate(dx * (1 - k) * x.U, dy * (1 - k) * x.U)
  const sc = lerp(o.from ?? 0.94, 1, k)
  about(c, cx, cy, sc, (o.rot ?? 0) * (1 - k))
  const bl = (o.blur ?? 10) * (1 - k) * x.U
  if (bl > 0.3) c.filter = `blur(${bl.toFixed(1)}px)`
  return k
}
/** 弹出（back 缓动的缩放，从 from 到 1），返回进度 */
export function popIn(x: Mx, at: number, cx: number, cy: number, o: { dur?: number; from?: number; s?: number; rot?: number } = {}): number {
  const t = c01((x.T - at) / (o.dur ?? 0.5))
  if (t <= 0) return 0
  const k = backOut(o.s ?? 2.2)(t)
  const c = x.c
  c.globalAlpha *= c01(t * 3)
  about(c, cx, cy, lerp(o.from ?? 0.3, 1, k), (o.rot ?? 0) * (1 - t))
  return t
}
/** 盖章 / 砸下：从 big 倍大猛地落到 1，落定那一刻有一点过冲 */
export function slam(x: Mx, at: number, cx: number, cy: number, o: { dur?: number; big?: number; rot?: number } = {}): number {
  const t = c01((x.T - at) / (o.dur ?? 0.32))
  if (t <= 0) return 0
  const big = o.big ?? 1.8
  const sc = t < 0.7 ? lerp(big, 0.94, E.p2i(t / 0.7)) : lerp(0.94, 1, E.p2((t - 0.7) / 0.3))
  const c = x.c
  c.globalAlpha *= c01(t * 4)
  about(c, cx, cy, sc, (o.rot ?? 0) * (1 - t * 0.3))
  return t
}
/** 落地那一下的震动（从 at 开始衰减），给盖章 / 砸下的整张卡用 */
export function shake(x: Mx, at: number, amp = 6, dur = 0.3): Pt {
  const t = x.T - at
  if (t < 0 || t > dur) return [0, 0]
  const f = (1 - t / dur) * amp * x.U
  return [Math.sin(t * 90) * f, Math.cos(t * 77) * f * 0.6]
}

// ── 材质 ─────────────────────────────────────────────────────────────

/** 圆角矩形路径（半径自动收到半边以内） */
export function rr(c: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  rrect(c, x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2)))
}
/** 往当前路径里再加一个圆角矩形（不清路径；做月牙、挖洞这类 evenodd 组合形） */
export function rrAdd(c: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const rad = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2))
  if (typeof c.roundRect === 'function') c.roundRect(x, y, w, h, rad)
  else c.rect(x, y, w, h)
}
export type PaneO = {
  /** surface 烟熏玻璃（默认）· light 亮面 · paper 纸 · accent 主色面 · ok 绿 · ink 深色字面 */
  tone?: 'surface' | 'light' | 'paper' | 'accent' | 'ok' | 'ink' | 'flat'
  /** 投影强度 0..1（默认 1） */
  shadow?: number
  /** 左上角的主色泛光 0..1 */
  wash?: number
  /** 主色描边 0..1 */
  rim?: number
  /** 外发光（主色）0..1 */
  halo?: number
  /** 掠过的高光位置 -0.3..1.3（不传 = 不画） */
  sheen?: number
  a?: number
  /** 自定义面色（盖过 tone） */
  fill?: string
}
/**
 * 一块卡面：渐变面 + 顶边一道高光 + 1px 亮边 + 长软投影（原库 .tile 的烟熏玻璃）。
 * 叠在口播上时面是实的（任何画面上都看得清），整屏插入时一样。
 */
export function pane(x: Mx, bx: number, by: number, w: number, h: number, r: number, o: PaneO = {}): void {
  const { c, U, pal } = x
  const a = o.a ?? 1
  if (a <= 0.003 || w <= 1 || h <= 1) return
  const prev = c.globalAlpha
  c.globalAlpha = prev * a
  const tone = o.tone ?? 'surface'
  const lightFace = tone === 'light' || tone === 'paper' || (!pal.dark && tone === 'surface')
  if (o.halo && o.halo > 0.01) {
    c.save()
    c.globalAlpha = prev * a * c01(o.halo)
    shadowOn(c, al(pal.accent, 0.8), 70 * U, 0)
    rr(c, bx, by, w, h, r)
    c.fillStyle = al(pal.accent, 0.9)
    c.fill()
    shadowOff(c)
    c.restore()
  }
  const sh = o.shadow ?? 1
  if (sh > 0.01) {
    c.save()
    shadowOn(c, `rgba(0,0,0,${((lightFace ? 0.32 : 0.62) * sh).toFixed(3)})`, 46 * U, 22 * U)
    rr(c, bx + w * 0.04, by + h * 0.04, w * 0.92, h * 0.92, r)
    c.fillStyle = '#000'
    c.fill()
    c.restore()
  }
  let fill: string | CanvasGradient
  const g = (c0: string, c1: string): CanvasGradient => {
    const gr = c.createLinearGradient(bx, by, bx + w * 0.38, by + h)
    gr.addColorStop(0, c0)
    gr.addColorStop(1, c1)
    return gr
  }
  if (o.fill) fill = o.fill
  else if (tone === 'accent') fill = g(tint(pal.accent, 0.22), tint(pal.accent, -0.12))
  else if (tone === 'ok') fill = g(tint(pal.ok, 0.15), tint(pal.ok, -0.15))
  else if (tone === 'paper') fill = g('#FBF8F1', pal.paper)
  else if (tone === 'light') fill = g('#FFFFFF', '#F1F0EE')
  else if (tone === 'ink') fill = g('#2A2830', '#141318')
  else if (tone === 'flat') fill = pal.surface
  else fill = pal.dark ? g(mix(pal.surface, '#ffffff', 0.14), mix(pal.surface, '#000000', 0.06)) : g('#FFFFFF', '#F4F3F1')
  rr(c, bx, by, w, h, r)
  c.fillStyle = fill
  c.fill()
  c.save()
  rr(c, bx, by, w, h, r)
  c.clip()
  if (o.wash && o.wash > 0.01) {
    const gw = c.createRadialGradient(bx + w * 0.2, by + h * 0.1, 0, bx + w * 0.2, by + h * 0.1, Math.max(w, h) * 0.9)
    gw.addColorStop(0, al(pal.accent, 0.38 * c01(o.wash)))
    gw.addColorStop(1, al(pal.accent, 0))
    c.fillStyle = gw
    c.fillRect(bx, by, w, h)
  }
  // 顶边高光：沿上沿的一道月牙
  c.beginPath()
  rrAdd(c, bx, by, w, h, r)
  rrAdd(c, bx, by + 2 * U, w, h, r)
  c.fillStyle = lightFace || tone === 'accent' || tone === 'ok' ? 'rgba(255,255,255,0.7)' : 'rgba(255,255,255,0.42)'
  c.fill('evenodd')
  if (o.sheen !== undefined) sheenBand(c, bx, by, w, h, o.sheen, lightFace ? 0.45 : 0.28)
  c.restore()
  strokeR(c, bx + 0.75 * U, by + 0.75 * U, w - 1.5 * U, h - 1.5 * U, Math.max(0, r - 0.75 * U), lightFace ? 'rgba(20,18,28,0.10)' : 'rgba(255,255,255,0.11)', 1.5 * U)
  if (o.rim && o.rim > 0.01) strokeR(c, bx + 1.5 * U, by + 1.5 * U, w - 3 * U, h - 3 * U, Math.max(0, r - 1.5 * U), al(tint(pal.accent, 0.2), 0.85 * c01(o.rim)), 3 * U)
  c.globalAlpha = prev
}
/** 斜着掠过的一道高光（p 从 -0.3 走到 1.3 扫完）；在已经 clip 好的区域里画 */
export function sheenBand(c: Ctx, bx: number, by: number, w: number, h: number, p: number, a = 0.3): void {
  if (p <= -0.35 || p >= 1.35) return
  const span = w + h * 0.45
  const cx = bx - h * 0.2 + span * p
  const g = c.createLinearGradient(cx - w * 0.16, by, cx + w * 0.16, by + h * 0.4)
  g.addColorStop(0, 'rgba(255,255,255,0)')
  g.addColorStop(0.5, `rgba(255,255,255,${a})`)
  g.addColorStop(1, 'rgba(255,255,255,0)')
  c.fillStyle = g
  c.fillRect(bx, by, w, h)
}
/** 高光掠过的进度：at 秒开始、dur 秒扫完 */
export const sweep = (x: Mx, at: number, dur = 0.9): number => -0.3 + 1.6 * E.p2io(c01((x.T - at) / dur))

/** 软发光（径向渐变） */
export function glowAt(c: Ctx, cx: number, cy: number, r: number, color: string, a = 1): void {
  if (a <= 0.003 || r <= 0) return
  const g = c.createRadialGradient(cx, cy, 0, cx, cy, r)
  g.addColorStop(0, al(color, 0.55 * a))
  g.addColorStop(0.45, al(color, 0.22 * a))
  g.addColorStop(1, al(color, 0))
  c.fillStyle = g
  c.fillRect(cx - r, cy - r, r * 2, r * 2)
}

// ── 图标 ─────────────────────────────────────────────────────────────

/** 原库的线条图标名 → Tabler 图标名 */
const GLYPH_ALIAS: Record<string, string> = {
  mail: 'mail', calendar: 'calendar', doc: 'file-text', docs: 'file-text', chat: 'message-circle', code: 'code', chart: 'chart-bar', search: 'search',
  cart: 'shopping-cart', video: 'video', phone: 'phone', pen: 'pencil', image: 'photo', photo: 'photo', mic: 'microphone', db: 'database', target: 'target',
  send: 'send', idea: 'bulb', agent: 'robot', check: 'check', user: 'user', users: 'users', world: 'world', task: 'list-check', tool: 'tool', bolt: 'bolt',
  heart: 'heart', star: 'star', bell: 'bell', lock: 'lock', link: 'link', play: 'player-play', gear: 'settings', settings: 'settings', folder: 'folder',
  clock: 'clock', cloud: 'cloud', eye: 'eye', money: 'cash', cash: 'cash', card: 'credit-card', gift: 'gift', rocket: 'rocket', brain: 'brain', cpu: 'cpu',
  terminal: 'terminal-2', git: 'git-branch', server: 'server', shield: 'shield-check', key: 'key', music: 'music', camera: 'camera', map: 'map-pin',
  home: 'home', file: 'file', note: 'notes', list: 'list', trend: 'trending-up', up: 'trending-up', down: 'trending-down', fire: 'flame', trophy: 'trophy',
  store: 'building-store', book: 'book', news: 'news', sparkle: 'sparkles', magic: 'wand', filter: 'filter', grid: 'layout-grid', globe: 'world'
}
/** 中文标签 → 图标（标签里含这些字就配这个图标） */
const GLYPH_ZH: Array<[RegExp, string]> = [
  [/邮件|邮箱|收件|周刊|简报|订阅/, 'mail'], [/日历|日程|会议|预约|排期/, 'calendar'], [/聊天|消息|私信|客服|回复|群|评论|弹幕/, 'message-circle'],
  [/代码|开发|编程|构建|接口|程序|部署/, 'code'], [/数据|分析|图表|报表|增长|统计|指标|涨粉|收入|营收/, 'chart-bar'], [/调研|搜索|查找|网页|研究|检索/, 'search'],
  [/购物|商店|销售|订单|结账|支付|带货|网店|下单|收款/, 'shopping-cart'], [/视频|影片|剪辑|切片|直播|拍摄|镜头|播放/, 'video'], [/电话|手机|短信|通话/, 'phone'],
  [/编辑|草稿|写作|写稿|文案|撰写|脚本/, 'pencil'], [/文档|笔记|文件|页面|总结|博客|文章|报告|资料/, 'file-text'], [/设计|图片|照片|封面|配图|视觉|海报/, 'photo'],
  [/语音|音频|播客|麦克风|配音|录音/, 'microphone'], [/记忆|数据库|存储/, 'database'], [/目标|靶/, 'target'], [/发布|发送|上线|交付|投放|分享/, 'send'],
  [/模型|大脑|提示词|灵感|想法|创意|选题/, 'bulb'], [/智能体|机器人|助手|自动化|AI/i, 'robot'], [/完成|审核|批准|检查|通过|核对|验收/, 'check'],
  [/用户|客户|粉丝|团队|成员|访客|人/, 'users'], [/社交|全球|网站|世界|官网/, 'world'], [/任务|计划|规划|清单/, 'list-check'], [/工具|效率|快速/, 'tool'],
  [/钱|收益|佣金|价格|金额|成本|预算|利润/, 'cash'], [/时间|时长|小时|分钟/, 'clock'], [/安全|隐私|保护/, 'shield-check'], [/音乐|歌/, 'music']
]
const GLYPH_EN: Array<[RegExp, string]> = [
  [/mail|email|inbox|newsletter/i, 'mail'], [/calendar|meeting|schedule/i, 'calendar'], [/chat|message|comment|reply|dm/i, 'message-circle'],
  [/code|dev|build|api|deploy/i, 'code'], [/revenue|data|chart|analytic|growth|stat|metric/i, 'chart-bar'], [/search|research|web/i, 'search'],
  [/shop|cart|sale|order|checkout|pay/i, 'shopping-cart'], [/video|clip|film|watch|stream/i, 'video'], [/phone|sms|call/i, 'phone'],
  [/write|draft|edit|script|copy/i, 'pencil'], [/doc|note|file|page|summary|blog|report/i, 'file-text'], [/design|image|photo|cover|thumb/i, 'photo'],
  [/voice|audio|podcast|mic/i, 'microphone'], [/memory|database|storage/i, 'database'], [/goal|target|conversion/i, 'target'], [/post|send|publish|ship|share/i, 'send'],
  [/model|brain|prompt|idea/i, 'bulb'], [/agent|bot|assistant|auto/i, 'robot'], [/done|review|approve|check/i, 'check'], [/user|subscriber|customer|fan|team|visitor/i, 'users']
]
const PICK_CYCLE = ['sparkles', 'bolt', 'target', 'layout-grid', 'star', 'rocket']
/** 按标签挑图标：明确给了图标名就用它，否则按中英文关键词猜；used 里已经用过的尽量不重复 */
export function pickGlyph(label: string, explicit = '', i = 0, used?: Set<string>): string {
  const e = String(explicit ?? '').trim().toLowerCase()
  if (e) {
    const n = GLYPH_ALIAS[e] ?? e
    if (hasIcon(n)) {
      used?.add(n)
      return n
    }
  }
  const l = String(label ?? '')
  for (const [re, n] of isCjk(l) ? GLYPH_ZH : GLYPH_EN)
    if (re.test(l) && !(used && used.has(n))) {
      used?.add(n)
      return n
    }
  for (let j = 0; j < PICK_CYCLE.length; j++) {
    const n = PICK_CYCLE[(i + j) % PICK_CYCLE.length]
    if (!used || !used.has(n)) {
      used?.add(n)
      return n
    }
  }
  return PICK_CYCLE[i % PICK_CYCLE.length]
}
/** 画一个线条图标（以 (cx, cy) 为中心，size 是边长） */
export function glyph(c: Ctx, name: string, cx: number, cy: number, size: number, color: string, o: { lw?: number; a?: number; fill?: boolean } = {}): void {
  const n = GLYPH_ALIAS[name] ?? name
  tablerIcon(c, hasIcon(n) ? n : 'sparkles', cx, cy, size, color, { lw: o.lw ?? 2, a: o.a, fill: o.fill })
}
/** 图标方块（玻璃小方块 + 图标）；accent 0..1 时由玻璃变成主色实心 */
export function glyphTile(x: Mx, name: string, bx: number, by: number, s: number, o: { accent?: number; a?: number; r?: number; color?: string } = {}): void {
  const { c, U, pal } = x
  const a = o.a ?? 1
  if (a <= 0.003) return
  const prev = c.globalAlpha
  c.globalAlpha = prev * a
  const r = o.r ?? s * 0.28
  const g = c.createLinearGradient(bx, by, bx + s, by + s)
  g.addColorStop(0, pal.dark ? 'rgba(255,255,255,0.22)' : 'rgba(20,18,28,0.08)')
  g.addColorStop(1, pal.dark ? 'rgba(255,255,255,0.05)' : 'rgba(20,18,28,0.03)')
  fillR(c, bx, by, s, s, r, g)
  const ak = c01(o.accent ?? 0)
  if (ak > 0.01) {
    c.globalAlpha = prev * a * ak
    const ga = c.createLinearGradient(bx, by, bx + s, by + s)
    ga.addColorStop(0, tint(pal.accent, 0.38))
    ga.addColorStop(0.55, pal.accent)
    ga.addColorStop(1, tint(pal.accent, -0.28))
    fillR(c, bx, by, s, s, r, ga)
    c.globalAlpha = prev * a
  }
  c.save()
  rr(c, bx, by, s, s, r)
  c.clip()
  c.beginPath()
  rrAdd(c, bx, by, s, s, r)
  rrAdd(c, bx, by + 1.5 * U, s, s, r)
  c.fillStyle = `rgba(255,255,255,${(0.5 + 0.15 * ak).toFixed(2)})`
  c.fill('evenodd')
  c.restore()
  strokeR(c, bx + 0.5 * U, by + 0.5 * U, s - U, s - U, r, pal.dark ? 'rgba(255,255,255,0.12)' : 'rgba(20,18,28,0.10)', U)
  glyph(c, name, bx + s / 2, by + s / 2, s * 0.52, o.color ?? (ak > 0.5 ? '#FFFFFF' : pal.ink), { lw: 2 })
  c.globalAlpha = prev
}

// ── 胶囊 / 按钮 / 头像 ───────────────────────────────────────────────

export type ChipO = { size: number; align?: 'left' | 'center' | 'right'; bg?: string; fg?: string; border?: string; icon?: string; dot?: string; weight?: number; a?: number; padX?: number; h?: number; maxW?: number }
/** 胶囊标签，(x, y) 是左 / 中 / 右边的竖向中心；返回宽度 */
export function chip(x: Mx, s: string, px: number, py: number, o: ChipO): number {
  const { c, pal } = x
  const a = o.a ?? 1
  const size = o.maxW ? fitSize(c, s, { size: o.size, weight: o.weight ?? 800, maxW: o.maxW - o.size * 1.6, min: 0.6 }) : o.size
  const h = o.h ?? size * 1.9
  const padX = o.padX ?? size * 0.7
  const lead = o.icon || o.dot ? size * 1.15 : 0
  const tw = measure(c, s, { size, weight: o.weight ?? 800 })
  const w = padX * 2 + lead + tw
  const x0 = o.align === 'center' ? px - w / 2 : o.align === 'right' ? px - w : px
  if (a > 0.003) {
    const prev = c.globalAlpha
    c.globalAlpha = prev * a
    fillR(c, x0, py - h / 2, w, h, h / 2, o.bg ?? (pal.dark ? 'rgba(255,255,255,0.10)' : 'rgba(20,18,28,0.06)'))
    if (o.border) strokeR(c, x0 + 0.5, py - h / 2 + 0.5, w - 1, h - 1, h / 2, o.border, Math.max(1, size * 0.06))
    const fg = o.fg ?? pal.ink
    if (o.dot) circ(c, x0 + padX + size * 0.35, py, size * 0.28, o.dot)
    if (o.icon) glyph(c, o.icon, x0 + padX + size * 0.4, py, size * 0.95, fg, { lw: 2.2 })
    text(c, s, x0 + padX + lead, py + size * 0.03, { size, weight: o.weight ?? 800, color: fg })
    c.globalAlpha = prev
  }
  return w
}
/** 涨跌胶囊（+32% 绿 / -4% 红，带三角） */
export function delta(x: Mx, s: string, px: number, py: number, size: number, o: { align?: 'left' | 'center' | 'right'; a?: number } = {}): number {
  const { c, pal, U } = x
  const down = /^\s*[-−]/.test(s)
  const col = down ? pal.bad : pal.ok
  const body = s.replace(/^\s*[+\-−]/, '')
  const tw = measure(c, body, { size, weight: 800, kind: 'num' })
  const h = size * 1.64
  const w = size * 0.45 + size * 0.78 + size * 0.22 + tw + size * 0.55
  const x0 = o.align === 'center' ? px - w / 2 : o.align === 'right' ? px - w : px
  const a = o.a ?? 1
  if (a > 0.003) {
    const prev = c.globalAlpha
    c.globalAlpha = prev * a
    fillR(c, x0, py - h / 2, w, h, h / 2, al(col, 0.15))
    strokeR(c, x0 + 0.75 * U, py - h / 2 + 0.75 * U, w - 1.5 * U, h - 1.5 * U, h / 2, al(col, 0.35), 1.5 * U)
    const tx0 = x0 + size * 0.45
    const ts = size * 0.39
    c.beginPath()
    if (down) {
      c.moveTo(tx0, py - ts * 0.6)
      c.lineTo(tx0 + ts * 2, py - ts * 0.6)
      c.lineTo(tx0 + ts, py + ts * 0.75)
    } else {
      c.moveTo(tx0, py + ts * 0.6)
      c.lineTo(tx0 + ts * 2, py + ts * 0.6)
      c.lineTo(tx0 + ts, py - ts * 0.75)
    }
    c.closePath()
    c.fillStyle = col
    c.fill()
    text(c, body, tx0 + size * 1.0, py + size * 0.02, { size, weight: 800, kind: 'num', color: col })
    c.globalAlpha = prev
  }
  return w
}
export type ButtonO = { size: number; press?: number; fill?: string; fg?: string; done?: number; doneText?: string; doneFill?: string; r?: number; a?: number; icon?: string; ghost?: boolean }
/** 按钮：press 0..1 按下（缩一点、变暗），done 0..1 换成完成态（绿底 + 对勾 + doneText） */
export function button(x: Mx, s: string, bx: number, by: number, w: number, h: number, o: ButtonO): void {
  const { c, pal, U } = x
  const a = o.a ?? 1
  if (a <= 0.003) return
  const prev = c.globalAlpha
  c.globalAlpha = prev * a
  const press = c01(o.press ?? 0)
  const done = c01(o.done ?? 0)
  c.save()
  about(c, bx + w / 2, by + h / 2, 1 - press * 0.05)
  const r = o.r ?? h / 2
  const base = o.fill ?? pal.accent
  const col = done > 0 ? mix(base, o.doneFill ?? pal.ok, done) : base
  if (!o.ghost) {
    shadowOn(c, al(col, 0.45 * (1 - press)), 22 * U, 8 * U)
    fillR(c, bx, by, w, h, r, col)
    shadowOff(c)
    c.save()
    rr(c, bx, by, w, h, r)
    c.clip()
    const g = c.createLinearGradient(0, by, 0, by + h)
    g.addColorStop(0, 'rgba(255,255,255,0.28)')
    g.addColorStop(0.5, 'rgba(255,255,255,0)')
    g.addColorStop(1, 'rgba(0,0,0,0.12)')
    c.fillStyle = g
    c.fillRect(bx, by, w, h)
    if (press > 0) {
      c.fillStyle = `rgba(0,0,0,${(0.18 * press).toFixed(3)})`
      c.fillRect(bx, by, w, h)
    }
    c.restore()
  } else strokeR(c, bx, by, w, h, r, al(pal.ink, 0.25), 2 * U)
  const fg = o.fg ?? onColor(base)
  const cy = by + h / 2
  if (done < 1) {
    c.globalAlpha = prev * a * (1 - done)
    const lead = o.icon ? o.size * 1.25 : 0
    const tw = measure(c, s, { size: o.size, weight: 800 })
    const fs = fitSize(c, s, { size: o.size, weight: 800, maxW: w - h * 0.6 - lead })
    const ww = Math.min(tw, w - h * 0.6 - lead)
    if (o.icon) glyph(c, o.icon, bx + w / 2 - (ww + lead) / 2 + o.size * 0.45, cy, o.size * 1.05, fg, { lw: 2.4 })
    text(c, s, bx + w / 2 + lead / 2, cy + o.size * 0.03, { size: fs, weight: 800, color: fg, align: 'center' })
  }
  if (done > 0) {
    c.globalAlpha = prev * a * done
    const ds = o.doneText ?? ''
    const fs = fitSize(c, ds, { size: o.size, weight: 800, maxW: w - h * 1.2 })
    const tw = measure(c, ds, { size: fs, weight: 800 })
    const total = tw + o.size * 1.3
    const x0 = bx + w / 2 - total / 2
    check(c, x0 + o.size * 0.45, cy, o.size * 0.95, c01(done * 1.4), '#FFFFFF', o.size * 0.16)
    text(c, ds, x0 + o.size * 1.3, cy + o.size * 0.03, { size: fs, weight: 800, color: '#FFFFFF' })
  }
  c.restore()
  c.globalAlpha = prev
}
/** 对勾（k 0..1 画到哪） */
export function check(c: Ctx, cx: number, cy: number, s: number, k: number, color: string, lw: number): void {
  if (k <= 0.002) return
  const p: Pt[] = [
    [cx - s * 0.42, cy + s * 0.02],
    [cx - s * 0.12, cy + s * 0.3],
    [cx + s * 0.44, cy - s * 0.3]
  ]
  const l1 = Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1])
  const l2 = Math.hypot(p[2][0] - p[1][0], p[2][1] - p[1][1])
  const L = (l1 + l2) * c01(k)
  c.beginPath()
  c.moveTo(p[0][0], p[0][1])
  if (L <= l1) c.lineTo(lerp(p[0][0], p[1][0], L / l1), lerp(p[0][1], p[1][1], L / l1))
  else {
    c.lineTo(p[1][0], p[1][1])
    const f = (L - l1) / l2
    c.lineTo(lerp(p[1][0], p[2][0], f), lerp(p[1][1], p[2][1], f))
  }
  c.strokeStyle = color
  c.lineWidth = lw
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.stroke()
}
/** 绿色圆形对勾徽章：k 0..1（圆先弹出，勾随后画上） */
export function okBadge(x: Mx, cx: number, cy: number, r: number, k: number, color?: string): void {
  if (k <= 0.002) return
  const { c, pal } = x
  const col = color ?? pal.ok
  c.save()
  about(c, cx, cy, backOut(2.4)(c01(k / 0.6)))
  shadowOn(c, al(col, 0.5), r * 0.8, r * 0.15)
  circ(c, cx, cy, r, col)
  shadowOff(c)
  check(c, cx, cy + r * 0.03, r * 1.05, c01((k - 0.3) / 0.6), '#FFFFFF', r * 0.2)
  c.restore()
}
/** 红叉徽章 */
export function noBadge(x: Mx, cx: number, cy: number, r: number, k: number): void {
  if (k <= 0.002) return
  const { c, pal } = x
  c.save()
  about(c, cx, cy, backOut(2.4)(c01(k / 0.6)))
  circ(c, cx, cy, r, pal.bad)
  const d = r * 0.38 * c01((k - 0.3) / 0.5)
  line(c, cx - d, cy - d, cx + d, cy + d, '#fff', r * 0.2)
  line(c, cx + d, cy - d, cx - d, cy + d, '#fff', r * 0.2)
  c.restore()
}

const AVA = ['#FF7A59', '#7C5CFF', '#2BB5FF', '#2BD67B', '#FFB020', '#FF5FA2', '#22C3B5', '#9B8CFF']
export const avaColor = (i: number): string => AVA[Math.abs(Math.floor(i)) % AVA.length]
/** 圆头像：有图用图，没图画渐变底 + 首字 */
export function avatar(x: Mx, cx: number, cy: number, r: number, seed: number, label = '', o: { pic?: MotionPicture | null; ring?: string; a?: number; ringW?: number } = {}): void {
  const { c, U } = x
  const a = o.a ?? 1
  if (a <= 0.003 || r <= 0.5) return
  const prev = c.globalAlpha
  c.globalAlpha = prev * a
  if (o.ring) circ(c, cx, cy, r + (o.ringW ?? 3 * U), o.ring)
  c.save()
  c.beginPath()
  c.arc(cx, cy, r, 0, TAU)
  c.clip()
  if (o.pic) coverImg(c, o.pic, cx - r, cy - r, r * 2, r * 2, 0.3)
  else {
    const col = avaColor(seed)
    const g = c.createLinearGradient(cx - r, cy - r, cx + r, cy + r)
    g.addColorStop(0, tint(col, 0.25))
    g.addColorStop(1, tint(col, -0.2))
    c.fillStyle = g
    c.fillRect(cx - r, cy - r, r * 2, r * 2)
    if (label) text(c, initial(label), cx, cy + r * 0.04, { size: r * 0.95, weight: 800, color: '#FFFFFF', align: 'center' })
    else {
      // 剪影
      circ(c, cx, cy - r * 0.18, r * 0.36, 'rgba(255,255,255,0.85)')
      c.beginPath()
      c.ellipse(cx, cy + r * 0.72, r * 0.68, r * 0.5, 0, 0, TAU)
      c.fillStyle = 'rgba(255,255,255,0.85)'
      c.fill()
    }
  }
  c.restore()
  c.globalAlpha = prev
}
/** 品牌标（头像标）：有 mark 图用图，没有画主色渐变方块 + 品牌名首字 */
export function markTile(x: Mx, bx: number, by: number, s: number, o: { r?: number; a?: number; key?: string } = {}): void {
  const { c, pal, U } = x
  const a = o.a ?? 1
  if (a <= 0.003) return
  const prev = c.globalAlpha
  c.globalAlpha = prev * a
  const r = o.r ?? s * 0.26
  const pic = x.pic(o.key ?? 'mark')
  c.save()
  rr(c, bx, by, s, s, r)
  c.clip()
  if (pic) coverImg(c, pic, bx, by, s, s, 0.5)
  else {
    const g = c.createLinearGradient(bx, by, bx + s, by + s)
    g.addColorStop(0, pal.accent)
    g.addColorStop(1, pal.accent2)
    c.fillStyle = g
    c.fillRect(bx, by, s, s)
    text(c, initial(x.brand), bx + s / 2, by + s / 2 + s * 0.03, { size: s * 0.52, weight: 900, kind: 'disp', color: '#FFFFFF', align: 'center' })
  }
  c.restore()
  strokeR(c, bx + 0.5 * U, by + 0.5 * U, s - U, s - U, r, 'rgba(255,255,255,0.18)', U)
  c.globalAlpha = prev
}

// ── 品牌图：产品截图 / 人物（没给就画占位） ──────────────────────────

/** 第 n 张产品截图（1 起；没给 → null，用 fakeScreen 画） */
export const screenPic = (x: Mx, n = 1): MotionPicture | null => x.pic(`screen${n <= 1 ? 1 : 2}`) ?? (n > 1 ? x.pic('screen1') : null)
/** 第 n 个人物照片（1 起） */
export const personPic = (x: Mx, n = 1): MotionPicture | null => x.pic(`person${n <= 1 ? 1 : 2}`) ?? (n > 1 ? x.pic('person1') : null)

/** 产品界面：给了截图就铺截图，没给画一个深色后台界面（侧栏、标题、柱状图、折线、列表） */
export function screen(x: Mx, bx: number, by: number, w: number, h: number, seed: number, o: { pic?: MotionPicture | null; r?: number; focusY?: number } = {}): void {
  const { c, pal } = x
  c.save()
  rr(c, bx, by, w, h, o.r ?? 0)
  c.clip()
  const pic = o.pic === undefined ? screenPic(x, seed) : o.pic
  if (pic) {
    coverImg(c, pic, bx, by, w, h, o.focusY ?? 0)
    c.restore()
    return
  }
  const S = Math.min(w, h)
  c.fillStyle = pal.dark ? '#121117' : '#F6F5F3'
  c.fillRect(bx, by, w, h)
  const side = w > h * 1.15 ? w * 0.18 : 0
  if (side) {
    c.fillStyle = pal.dark ? '#1C1A22' : '#ECEAE6'
    c.fillRect(bx, by, side, h)
    fillR(c, bx + side * 0.18, by + S * 0.07, S * 0.06, S * 0.06, S * 0.015, pal.accent)
    for (let i = 0; i < 4; i++) fillR(c, bx + side * 0.18, by + S * (0.2 + i * 0.07), side * (0.62 - (i % 2) * 0.16), S * 0.022, S * 0.011, al(pal.ink, i ? 0.22 : 0.45))
  }
  const cx0 = bx + side + w * 0.05
  const cw = w - side - w * 0.1
  fillR(c, cx0, by + S * 0.07, cw * 0.42, S * 0.04, S * 0.02, al(pal.ink, 0.75))
  fillR(c, cx0, by + S * 0.14, cw * 0.28, S * 0.025, S * 0.012, al(pal.ink, 0.3))
  const py = by + S * 0.22
  const ph = h - (py - by) - S * 0.07
  const chartW = side ? cw * 0.64 : cw
  fillR(c, cx0, py, chartW, ph, S * 0.03, pal.dark ? '#1C1A22' : '#FFFFFF')
  const r = rng(seed * 131 + 7)
  const n = 7
  const hot = (seed + 3) % n
  for (let i = 0; i < n; i++) {
    const bh = ph * (0.22 + r() * 0.55)
    const bw = (chartW * 0.7) / n
    fillR(c, cx0 + chartW * 0.1 + i * (chartW * 0.82) / n, py + ph * 0.92 - bh, bw * 0.62, bh, bw * 0.12, i === hot ? pal.accent : al(pal.muted, 0.38))
  }
  c.beginPath()
  for (let i = 0; i <= 12; i++) {
    const px = cx0 + chartW * 0.06 + (chartW * 0.88 * i) / 12
    const yy = py + ph * (0.75 - 0.5 * (i / 12) + 0.08 * Math.sin(i * 1.7 + seed))
    if (i) c.lineTo(px, yy)
    else c.moveTo(px, yy)
  }
  c.strokeStyle = pal.accent2
  c.lineWidth = Math.max(1.5, S * 0.008)
  c.stroke()
  if (side) {
    const lx = cx0 + chartW + cw * 0.04
    const lw = cw - chartW - cw * 0.04
    for (let i = 0; i < 5; i++) {
      const yy = py + i * (ph / 5)
      fillR(c, lx, yy, lw, ph / 5 - S * 0.02, S * 0.02, pal.dark ? '#1C1A22' : '#FFFFFF')
      circ(c, lx + S * 0.035, yy + ph / 10 - S * 0.01, S * 0.016, i === seed % 5 ? pal.accent2 : al(pal.muted, 0.6))
      fillR(c, lx + S * 0.07, yy + ph / 10 - S * 0.02, lw * (0.55 - i * 0.05), S * 0.018, S * 0.009, al(pal.ink, 0.45))
    }
  }
  c.restore()
}
/** 人物照片：给了就铺照片，没给画一个暖色背景上的人像剪影（不冒充真人） */
export function person(x: Mx, bx: number, by: number, w: number, h: number, seed: number, o: { pic?: MotionPicture | null; r?: number; focusY?: number } = {}): void {
  const { c, pal } = x
  c.save()
  rr(c, bx, by, w, h, o.r ?? 0)
  c.clip()
  const pic = o.pic === undefined ? personPic(x, seed) : o.pic
  if (pic) {
    coverImg(c, pic, bx, by, w, h, o.focusY ?? 0.25)
    c.restore()
    return
  }
  const tones = [
    [pal.accent, pal.accent2],
    [pal.accent2, '#2BB5FF'],
    ['#FFB020', pal.accent]
  ][Math.abs(seed) % 3]
  const g = c.createLinearGradient(bx, by, bx, by + h)
  g.addColorStop(0, '#3A2A28')
  g.addColorStop(1, '#141218')
  c.fillStyle = g
  c.fillRect(bx, by, w, h)
  const S = Math.min(w, h)
  const pg = c.createLinearGradient(bx, by + h * 0.15, bx, by + h)
  pg.addColorStop(0, tones[0])
  pg.addColorStop(1, tones[1])
  c.fillStyle = pg
  c.beginPath()
  c.arc(bx + w / 2, by + h * 0.38, S * 0.2, 0, TAU)
  c.fill()
  c.beginPath()
  c.ellipse(bx + w / 2, by + h * 1.02, S * 0.42, h * 0.38, 0, 0, TAU)
  c.fill()
  c.restore()
}

// ── 光标 / 点击 / 盖章 ───────────────────────────────────────────────

/** 系统箭头光标，尖端在 (px, py)；press 0..1 按下时缩一点 */
export function cursor(x: Mx, px: number, py: number, o: { size?: number; press?: number; a?: number; dark?: boolean } = {}): void {
  const { c, U } = x
  const a = o.a ?? 1
  if (a <= 0.003) return
  const s = (o.size ?? 54) * U * (1 - c01(o.press ?? 0) * 0.12)
  // 透明底卡：光标从区域外滑进来 / 滑出去时收在区域边上，不出区域
  const m = toBase(x)
  if (m) {
    const { R } = x
    const gw = s * 0.68 * m.a
    const gh = s * 1.04 * m.d
    if (R.w > gw && R.h > gh) {
      px = (clamp(m.a * px + m.e, R.x, R.x + R.w - gw) - m.e) / m.a
      py = (clamp(m.d * py + m.f, R.y, R.y + R.h - gh) - m.f) / m.d
    }
  }
  const prev = c.globalAlpha
  c.globalAlpha = prev * a
  c.save()
  c.translate(px, py)
  c.beginPath()
  c.moveTo(0, 0)
  c.lineTo(0, s * 0.92)
  c.lineTo(s * 0.24, s * 0.7)
  c.lineTo(s * 0.4, s * 1.04)
  c.lineTo(s * 0.54, s * 0.97)
  c.lineTo(s * 0.38, s * 0.64)
  c.lineTo(s * 0.68, s * 0.64)
  c.closePath()
  shadowOn(c, 'rgba(0,0,0,0.45)', s * 0.25, s * 0.08)
  c.fillStyle = o.dark ? '#111' : '#FFFFFF'
  c.fill()
  shadowOff(c)
  c.lineWidth = s * 0.06
  c.strokeStyle = o.dark ? '#fff' : '#111'
  c.lineJoin = 'round'
  c.stroke()
  c.restore()
  c.globalAlpha = prev
}
/** 点击涟漪（k 0..1） */
export function ripple(x: Mx, px: number, py: number, k: number, color?: string, r0 = 60): void {
  if (k <= 0 || k >= 1) return
  const { c, U, pal } = x
  c.beginPath()
  c.arc(px, py, r0 * U * E.p2(k), 0, TAU)
  c.strokeStyle = al(color ?? pal.ink, 0.8 * (1 - k))
  c.lineWidth = 4 * U * (1 - k) + U
  c.stroke()
}
/** 光标关键帧：[秒, x, y, 点击?]，返回此刻位置和按下程度 */
export function cursorPath(keys: Array<[number, number, number, boolean?]>, T: number): { x: number; y: number; press: number; since: number } {
  if (!keys.length) return { x: 0, y: 0, press: 0, since: -1 }
  let i = 0
  while (i < keys.length - 1 && T > keys[i + 1][0]) i++
  const a = keys[i]
  const b = keys[Math.min(keys.length - 1, i + 1)]
  const f = b[0] > a[0] ? E.p3io(c01((T - a[0]) / (b[0] - a[0]))) : 1
  let since = -1
  for (const k of keys) if (k[3] && T >= k[0]) since = T - k[0]
  const press = since >= 0 && since < 0.22 ? Math.sin((since / 0.22) * Math.PI) : 0
  return { x: lerp(a[1], b[1], f), y: lerp(a[2], b[2], f), press, since }
}
/** 橡皮章：带框的大字，斑驳的墨（k 0..1：砸下来） */
export function stamp(x: Mx, s: string, cx: number, cy: number, k: number, o: { size?: number; color?: string; rot?: number; round?: boolean } = {}): void {
  if (k <= 0.002) return
  const { c, U, pal } = x
  const col = o.color ?? pal.bad
  const size = (o.size ?? 90) * U
  c.save()
  const sc = k < 0.7 ? lerp(1.9, 0.94, E.p2i(k / 0.7)) : lerp(0.94, 1, E.p2((k - 0.7) / 0.3))
  c.globalAlpha *= c01(k * 4) * 0.92
  about(c, cx, cy, sc, o.rot ?? -0.16)
  const tw = measure(c, s, { size, weight: 900, kind: 'disp' })
  const w = tw + size * 0.9
  const h = size * 1.55
  const side = Math.ceil((o.round ? Math.max(w, h) : Math.max(w, h)) + size * 0.4)
  const lw = Math.ceil(side)
  const lh = Math.ceil(o.round ? side : h + size * 0.4)
  const g = layer('eb7d-stamp', lw, lh)
  if (!g) {
    c.restore()
    return
  }
  g.clearRect(0, 0, lw, lh)
  const gx = lw / 2
  const gy = lh / 2
  if (o.round) {
    g.beginPath()
    g.arc(gx, gy, Math.max(w, h) / 2, 0, TAU)
    g.lineWidth = size * 0.1
    g.strokeStyle = col
    g.stroke()
  } else strokeR(g, gx - w / 2, gy - h / 2, w, h, size * 0.18, col, size * 0.1)
  text(g, s, gx, gy + size * 0.04, { size, weight: 900, kind: 'disp', color: col, align: 'center' })
  // 斑驳：在离屏层里挖掉一些小点（不碰下面的画面）
  g.globalCompositeOperation = 'destination-out'
  const r = rng(s.length * 97 + 13)
  for (let i = 0; i < 70; i++) {
    g.beginPath()
    g.arc(gx + (r() - 0.5) * w, gy + (r() - 0.5) * h, (0.6 + r() * 2.2) * U * (size / (90 * U)), 0, TAU)
    g.fillStyle = `rgba(0,0,0,${(0.35 + r() * 0.5).toFixed(2)})`
    g.fill()
  }
  g.globalCompositeOperation = 'source-over'
  c.drawImage(g.canvas, 0, 0, lw, lh, cx - lw / 2, cy - lh / 2, lw, lh)
  c.restore()
}

// ── 线 / 曲线 ────────────────────────────────────────────────────────

/** 过所有点的平滑曲线（Catmull-Rom 转三次贝塞尔，原库折线卡的画法），离散成足够密的点 */
export function smooth(pts: Pt[], seg = 10): Pt[] {
  if (pts.length < 3) return pts.slice()
  const out: Pt[] = [pts[0]]
  for (let k = 0; k < pts.length - 1; k++) {
    const p0 = pts[Math.max(0, k - 1)]
    const p1 = pts[k]
    const p2 = pts[k + 1]
    const p3 = pts[Math.min(pts.length - 1, k + 2)]
    const c1: Pt = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
    const c2: Pt = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    for (let i = 1; i <= seg; i++) {
      const t = i / seg
      const u = 1 - t
      out.push([u * u * u * p1[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * p2[0], u * u * u * p1[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * p2[1]])
    }
  }
  return out
}
/** 折线按长度截到 k（0..1），返回截好的点和末端位置 */
export function upTo(pts: Pt[], k: number): { pts: Pt[]; end: Pt } {
  if (pts.length < 2) return { pts: pts.slice(), end: pts[0] ?? [0, 0] }
  let total = 0
  const seg: number[] = []
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
    seg.push(d)
    total += d
  }
  let left = total * c01(k)
  const out: Pt[] = [pts[0]]
  for (let i = 1; i < pts.length; i++) {
    if (left >= seg[i - 1]) {
      out.push(pts[i])
      left -= seg[i - 1]
      continue
    }
    const f = seg[i - 1] ? left / seg[i - 1] : 0
    const p: Pt = [lerp(pts[i - 1][0], pts[i][0], f), lerp(pts[i - 1][1], pts[i][1], f)]
    out.push(p)
    return { pts: out, end: p }
  }
  return { pts: out, end: pts[pts.length - 1] }
}
/** 画折线 */
export function stroke(c: Ctx, pts: Pt[], color: string | CanvasGradient, lw: number, o: { cap?: CanvasLineCap; dash?: number[]; close?: boolean } = {}): void {
  if (pts.length < 2) return
  c.beginPath()
  c.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1])
  if (o.close) c.closePath()
  c.strokeStyle = color
  c.lineWidth = lw
  c.lineCap = o.cap ?? 'round'
  c.lineJoin = 'round'
  c.setLineDash(o.dash ?? [])
  c.stroke()
  c.setLineDash([])
}
/** 折线下面的面积渐变（color 在上、透明在下） */
export function area(c: Ctx, pts: Pt[], baseY: number, color: string, a = 0.34): void {
  if (pts.length < 2) return
  const top = Math.min(...pts.map((p) => p[1]))
  const g = c.createLinearGradient(0, top, 0, baseY)
  g.addColorStop(0, al(color, a))
  g.addColorStop(1, al(color, 0))
  c.beginPath()
  c.moveTo(pts[0][0], baseY)
  for (const p of pts) c.lineTo(p[0], p[1])
  c.lineTo(pts[pts.length - 1][0], baseY)
  c.closePath()
  c.fillStyle = g
  c.fill()
}
/** 手绘圈（马克笔圈住一块，k 画到哪；有一点不闭合的尾巴） */
export function scribbleRing(x: Mx, cx: number, cy: number, rx: number, ry: number, k: number, o: { color?: string; lw?: number; seed?: number; turns?: number } = {}): void {
  if (k <= 0.002) return
  const r = rng(o.seed ?? 7)
  const turns = o.turns ?? 1.12
  const n = 64
  const pts: Pt[] = []
  const j = [r(), r(), r()]
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * turns
    const a = -Math.PI * 0.62 + t * TAU
    const wob = 1 + 0.05 * Math.sin(t * 9 + j[0] * 6) + 0.04 * (t - 0.5)
    pts.push([cx + Math.cos(a) * rx * wob, cy + Math.sin(a) * ry * wob * (1 + 0.04 * Math.sin(t * 5 + j[1] * 6))])
  }
  stroke(x.c, upTo(pts, k).pts, o.color ?? x.pal.bad, (o.lw ?? 7) * x.U)
}

// ── 整屏插入的底 / 区域 ───────────────────────────────────────────────

/** 整屏插入的底：深色底 + 两团主色 / 辅色的柔光 + 暗角 + 颗粒（浅色版是暖灰底） */
export function ground(x: Mx): void {
  const { c, W, H, pal } = x
  c.fillStyle = pal.ground
  c.fillRect(0, 0, W, H)
  const blob = (cx: number, cy: number, rw: number, rh: number, color: string, a: number): void => {
    c.save()
    c.translate(cx, cy)
    c.scale(1, rh / rw)
    const g = c.createRadialGradient(0, 0, 0, 0, 0, rw)
    g.addColorStop(0, al(color, a))
    g.addColorStop(1, al(color, 0))
    c.fillStyle = g
    c.fillRect(-rw, -rw, rw * 2, rw * 2)
    c.restore()
  }
  const drift = Math.sin(x.t * 0.35) * 0.02
  blob(W * (0.72 + drift), H * 0.22, W * 0.55, H * 0.32, pal.accent, pal.dark ? 0.55 : 0.28)
  blob(W * (0.1 - drift), H * 0.82, W * 0.6, H * 0.34, pal.accent2, pal.dark ? 0.42 : 0.2)
  const v = c.createRadialGradient(W / 2, H * 0.45, Math.min(W, H) * 0.35, W / 2, H * 0.45, Math.max(W, H) * 0.75)
  v.addColorStop(0, 'rgba(0,0,0,0)')
  v.addColorStop(1, `rgba(0,0,0,${pal.dark ? 0.45 : 0.12})`)
  c.fillStyle = v
  c.fillRect(0, 0, W, H)
}

/** 区域（叠加在口播上时避开人脸和字幕；整屏插入时是居中的安全框） */
export const ZONES: Array<[string, string]> = [
  ['auto', '自动（竖屏放下半部分、横屏放右半边）'],
  ['lower', '下半部分（人脸在上方时）'],
  ['top', '上半部分（人脸在下方时）'],
  ['left', '左半边（人在右边）'],
  ['right', '右半边（人在左边）'],
  ['full', '整个画面（盖住人，短暂插一下）']
]
/**
 * 「避开」参数（隐藏参数 avoid = "x0,y0,x1,y1"，画面比例 0..1，通常是人脸框，由 编排工具 按人脸算好写进来）。
 * 解析不出来返回 null。
 */
export function parseAvoid(raw: string): { x0: number; y0: number; x1: number; y1: number } | null {
  const n = String(raw ?? '')
    .split(/[,，\s]+/)
    .map(Number)
  if (n.length !== 4 || n.some((v) => !Number.isFinite(v))) return null
  const [x0, y0, x1, y1] = n as [number, number, number, number]
  return x1 > x0 && y1 > y0 ? { x0: c01(x0), y0: c01(y0), x1: c01(x1), y1: c01(y1) } : null
}
/**
 * 叠加卡片的区域，按「避开」框（人脸）收窄：竖屏放下半就从脸下沿往下、放上半就到脸上沿为止；横屏放左 / 右就到脸的左 / 右沿为止。
 * 收窄后太小（竖屏不到 0.2 个画面高、横屏不到 0.3 个画面宽）先往字幕区上沿方向放宽，还不够就只收到最小尺寸（宁可压一点脸也不把卡片缩没）。
 */
function avoidIn(b: Box, zone: string, W: number, H: number, P: boolean, av: { x0: number; y0: number; x1: number; y1: number }): Box {
  const gap = Math.min(W, H) * 0.02
  if (P || zone === 'lower' || zone === 'top') {
    const minH = H * (P ? 0.2 : 0.3)
    if (zone === 'top') {
      let y1 = Math.min(b.y + b.h, av.y0 * H - gap)
      if (y1 - b.y < minH) y1 = b.y + minH
      return { ...b, h: Math.max(minH, y1 - b.y) }
    }
    if (zone === 'lower') {
      let y0 = Math.max(b.y, av.y1 * H + gap)
      // 往下放宽到字幕区上沿（竖屏字幕在 0.83 左右）
      const y1 = Math.max(b.y + b.h, Math.min(H * (P ? 0.8 : 0.86), y0 + minH))
      if (y1 - y0 < minH) y0 = y1 - minH
      return { ...b, y: y0, h: y1 - y0 }
    }
    return b
  }
  const minW = W * 0.3
  if (zone === 'left') {
    let x1 = Math.min(b.x + b.w, av.x0 * W - gap)
    if (x1 - b.x < minW) x1 = b.x + minW
    return { ...b, w: Math.max(minW, x1 - b.x) }
  }
  if (zone === 'right') {
    let x0 = Math.max(b.x, av.x1 * W + gap)
    if (b.x + b.w - x0 < minW) x0 = b.x + b.w - minW
    return { ...b, x: x0, w: b.x + b.w - x0 }
  }
  return b
}
export function regionOf(zone: string, W: number, H: number, overlay: boolean, avoid = ''): Box {
  const P = H > W * 1.08
  const R = regionBase(zone, W, H, overlay)
  const av = overlay ? parseAvoid(avoid) : null
  if (!av) return R
  let z = zone
  if (z === 'auto' || !z) z = P ? 'lower' : 'right'
  return avoidIn(R, z, W, H, P, av)
}
function regionBase(zone: string, W: number, H: number, overlay: boolean): Box {
  const P = H > W * 1.08
  const k = Math.min(W, H) / 1080
  const box = (x0: number, y0: number, x1: number, y1: number): Box => ({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 })
  if (!overlay) return P ? box(80 * k, 240 * k, W - 80 * k, H - 240 * k) : box(W * 0.065, H * 0.09, W * 0.935, H * 0.91)
  let z = zone
  if (z === 'auto' || !z) z = P ? 'lower' : 'right'
  if (P) {
    switch (z) {
      case 'top':
        return box(60 * k, H * 0.07, W - 60 * k, H * 0.43)
      case 'left':
      case 'right':
      case 'full':
        return box(60 * k, H * 0.12, W - 60 * k, H * 0.7)
      default:
        return box(60 * k, H * 0.47, W - 60 * k, H * 0.74)
    }
  }
  switch (z) {
    case 'left':
      return box(W * 0.045, H * 0.09, W * 0.475, H * 0.82)
    case 'top':
      return box(W * 0.08, H * 0.06, W * 0.92, H * 0.46)
    case 'lower':
      return box(W * 0.08, H * 0.5, W * 0.92, H * 0.84)
    case 'full':
      return box(W * 0.06, H * 0.08, W * 0.94, H * 0.84)
    default:
      return box(W * 0.525, H * 0.09, W * 0.955, H * 0.82)
  }
}
/** 在区域里放一块 w × h（不超过区域，等比缩），返回放好的框和缩放 */
export function fitIn(R: Box, w: number, h: number, o: { ax?: number; ay?: number; max?: number } = {}): Box & { s: number } {
  const s = Math.min(o.max ?? 1, R.w / Math.max(1, w), R.h / Math.max(1, h))
  const bw = w * s
  const bh = h * s
  return { x: R.x + (R.w - bw) * (o.ax ?? 0.5), y: R.y + (R.h - bh) * (o.ay ?? 0.5), w: bw, h: bh, s }
}

// ── 设备外壳 ─────────────────────────────────────────────────────────

/** 手机外壳（黑色边框 + 灵动岛），返回屏幕区域；内容自己画在返回的框里（已经 clip 好，画完调 done()） */
export function phone(x: Mx, bx: number, by: number, w: number, h: number, o: { screenFill?: string } = {}): { s: Box; done: () => void } {
  const { c, U } = x
  const r = w * 0.15
  c.save()
  c.shadowColor = 'rgba(0,0,0,0.6)'
  c.shadowBlur = 60 * U
  c.shadowOffsetY = 30 * U
  rr(c, bx, by, w, h, r)
  const g = c.createLinearGradient(bx, by, bx + w, by + h)
  g.addColorStop(0, '#3A3940')
  g.addColorStop(0.5, '#16151A')
  g.addColorStop(1, '#2B2A30')
  c.fillStyle = g
  c.fill()
  c.restore()
  const bz = w * 0.035
  const s: Box = { x: bx + bz, y: by + bz, w: w - bz * 2, h: h - bz * 2 }
  c.save()
  rr(c, s.x, s.y, s.w, s.h, r - bz)
  c.clip()
  c.fillStyle = o.screenFill ?? '#0B0B0E'
  c.fillRect(s.x, s.y, s.w, s.h)
  return {
    s,
    done: () => {
      // 灵动岛 + 屏幕反光
      rr(c, s.x + s.w / 2 - s.w * 0.15, s.y + s.w * 0.035, s.w * 0.3, s.w * 0.085, s.w * 0.045)
      c.fillStyle = '#000'
      c.fill()
      const gl = c.createLinearGradient(s.x, s.y, s.x + s.w, s.y + s.h * 0.6)
      gl.addColorStop(0, 'rgba(255,255,255,0.07)')
      gl.addColorStop(0.4, 'rgba(255,255,255,0)')
      c.fillStyle = gl
      c.fillRect(s.x, s.y, s.w, s.h)
      c.restore()
    }
  }
}
/** 电脑窗口（三个圆点的标题栏 + 可选网址），返回内容区域；画完调 done() */
export function windowBox(x: Mx, bx: number, by: number, w: number, h: number, o: { title?: string; url?: string; tone?: 'dark' | 'light' } = {}): { s: Box; done: () => void } {
  const { c, U, pal } = x
  const light = o.tone === 'light'
  const r = 20 * U
  pane(x, bx, by, w, h, r, { tone: light ? 'light' : 'ink' })
  const tb = 44 * U
    ;['#FF5F57', '#FEBC2E', '#28C840'].forEach((col, i) => circ(c, bx + 26 * U + i * 22 * U, by + tb / 2, 7 * U, col))
  if (o.url) {
    const uw = Math.min(w * 0.5, 420 * U)
    fillR(c, bx + w / 2 - uw / 2, by + tb / 2 - 14 * U, uw, 28 * U, 14 * U, light ? 'rgba(20,18,28,0.06)' : 'rgba(255,255,255,0.07)')
    text(c, o.url, bx + w / 2, by + tb / 2, { size: 17 * U, weight: 600, color: light ? 'rgba(20,18,28,0.55)' : al(pal.ink, 0.55), align: 'center', maxW: uw - 20 * U })
  } else if (o.title) text(c, o.title, bx + w / 2, by + tb / 2, { size: 19 * U, weight: 700, color: light ? 'rgba(20,18,28,0.7)' : al(pal.ink, 0.7), align: 'center', maxW: w * 0.5 })
  const s: Box = { x: bx + 2 * U, y: by + tb, w: w - 4 * U, h: h - tb - 2 * U }
  c.save()
  c.beginPath()
  c.roundRect(s.x, s.y, s.w, s.h, [0, 0, r - 2 * U, r - 2 * U])
  c.clip()
  return { s, done: () => c.restore() }
}
// ── 卡片舞台（按设计稿尺寸画，整体缩放进区域） ───────────────────────

/**
 * 按设计稿尺寸（nw × nh，单位 U）画一张卡：把坐标原点移到卡的左上角并缩放到放得进区域 R，再做入场。
 * 调用前 c.save()，画完 c.restore()；返回入场进度（0 = 还没出来，直接跳过）。卡里的坐标从 (0, 0) 到 (nw * U, nh * U)。
 */
export function stage(x: Mx, nw: number, nh: number, at = 0.02, o: EnterO & { ax?: number; ay?: number; max?: number } = {}): number {
  const { c, U, R } = x
  const f = fitIn(R, nw * U, nh * U, { ax: o.ax, ay: o.ay, max: o.max ?? 1.75 })
  c.translate(f.x, f.y)
  c.scale(f.s, f.s)
  // 透明底卡在区域里塞满时，入场的上浮 / 平移由 enter() 的 roomShift 按剩下的空隙收小，入场不出区域
  return enter(x, at, { x: 0, y: 0, w: nw * U, h: nh * U }, o)
}
/** 帖子头：头像 + 名字（带认证点）+ 下面一行；mark = 用品牌头像标 */
export function postHead(x: Mx, px: number, py: number, w: number, o: { name: string; sub?: string; seed?: number; mark?: boolean; r?: number; dark?: boolean; verified?: boolean; pic?: MotionPicture | null }): void {
  const { c, U, pal } = x
  const r = o.r ?? 28 * U
  if (o.mark) markTile(x, px, py, r * 2, { r })
  else avatar(x, px + r, py + r, r, o.seed ?? 1, o.name, { pic: o.pic })
  const ink = o.dark === false ? '#17161C' : pal.ink
  const nx = px + r * 2 + 16 * U
  const nw = text(c, o.name, nx, py + r * (o.sub ? 0.66 : 1), { size: r * 0.95, weight: 800, color: ink, maxW: w - r * 2 - 40 * U })
  if (o.verified !== false) circ(c, nx + nw + r * 0.4, py + r * (o.sub ? 0.66 : 1), r * 0.22, pal.accent)
  if (o.sub) text(c, o.sub, nx, py + r * 1.5, { size: r * 0.7, weight: 600, color: o.dark === false ? 'rgba(23,22,28,0.5)' : al(pal.ink, 0.5), maxW: w - r * 2 - 30 * U })
}
/** 一排图标 + 数字（点赞、评论、转发……），返回总宽 */
export function iconCounts(x: Mx, px: number, py: number, items: Array<[string, string, string?]>, size: number, color?: string): number {
  const { c, pal } = x
  let cx = px
  for (const [ic, s, col] of items) {
    glyph(c, ic, cx + size * 0.5, py, size, col ?? color ?? al(pal.ink, 0.6), { lw: 2 })
    cx += size * 1.25
    cx += text(c, s, cx, py, { size: size * 0.78, weight: 700, color: col ?? color ?? al(pal.ink, 0.6) }) + size * 0.9
  }
  return cx - px
}