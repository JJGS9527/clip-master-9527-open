/**
 * 内置动效库的绘制工具箱。
 *
 * 每个内置动效是一个 `motion({...})`：声明参数（ownParams）+ 一个 `draw(m)`。
 * `m` 把画布、画幅、时间（秒）、出场进度、参数读取都包好了，动效本身只管「画什么、什么时候动」。
 *
 * 约定（所有内置动效都遵守）：
 * - 尺寸按短边的百分之一（`m.u`）算，同一个动效在 1080p / 4K / 竖屏 / 横屏里比例一致；
 * - 动作按秒写（`m.k(开始秒, 时长秒, 缓动)`），片段拉长只是多停一会儿，入场节奏不变；
 *   片段比入场还短时整条时间线等比压缩（见 `build`），不会入场没放完就开始出场；
 * - 出场默认是最后 0.45 秒整体淡出（`exit: 'self'` 时由动效自己处理 `m.X`）；
 * - 只用 source-over / lighter / screen 合成：动效可能直接画在主画布上，
 *   source-atop / destination-* 会把底下的视频一起抠掉。要遮罩用 clip 或 `layer()` 离屏画布；
 * - 不用 Math.random：随机一律走 `rng(seed)` / `hash(i)`，任意时刻 seek 结果一致（导出逐帧确定）。
 */
import type { MotionAssetDef, MotionCategory } from '../motion'
import type { MotionParamDef, MotionParamValue, MotionValues } from '../motionParams'
import { fontFamilyOf } from '../fontKit'
import { drawPhotoCover } from '../motionImages'
import { ICON_FILLED, ICON_OUTLINE } from './icons'
import { registerPaintViewport } from '../paintObjects'

export type C = CanvasRenderingContext2D
export type Pt = [number, number]

// ── 数学 ─────────────────────────────────────────────────────────────

export const TAU = Math.PI * 2
export const clamp = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v)
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
/** v 在 [a, b] 里走到哪了（0..1，夹住） */
export const seg = (v: number, a: number, b: number): number => clamp((v - a) / (b - a || 1e-6))
export const fract = (v: number): number => v - Math.floor(v)
/** 确定性的 0..1 伪随机（按下标取，不用 Math.random） */
export const hash = (i: number, s = 0): number => fract(Math.sin(i * 12.9898 + s * 78.233 + 0.5) * 43758.5453)
/** 先升后降的钟形 0..1..0 */
export const bell = (t: number): number => Math.sin(clamp(t) * Math.PI)

/** mulberry32：同一个 seed 永远给同一串数 */
export function rng(seed: number): () => number {
  let a = seed | 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ── 缓动 ─────────────────────────────────────────────────────────────

export type Ease = (t: number) => number

export const E = {
  lin: (t: number) => t,
  in2: (t: number) => t * t,
  out2: (t: number) => 1 - (1 - t) * (1 - t),
  io2: (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  in3: (t: number) => t * t * t,
  out3: (t: number) => 1 - Math.pow(1 - t, 3),
  io3: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  in4: (t: number) => t * t * t * t,
  out4: (t: number) => 1 - Math.pow(1 - t, 4),
  io4: (t: number) => (t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2),
  out5: (t: number) => 1 - Math.pow(1 - t, 5),
  outExpo: (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  inExpo: (t: number) => (t <= 0 ? 0 : Math.pow(2, 10 * t - 10)),
  ioExpo: (t: number) =>
    t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2,
  outBack: (t: number) => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2),
  /** 回弹更大的 back */
  outBack2: (t: number) => 1 + 3.6 * Math.pow(t - 1, 3) + 2.6 * Math.pow(t - 1, 2),
  inBack: (t: number) => 2.70158 * t * t * t - 1.70158 * t * t,
  outElastic: (t: number) =>
    t <= 0 ? 0 : t >= 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1,
  outBounce: (t: number) => {
    const n = 7.5625
    const d = 2.75
    if (t < 1 / d) return n * t * t
    if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75
    if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375
    return n * (t -= 2.625 / d) * t + 0.984375
  },
  ioSine: (t: number) => -(Math.cos(Math.PI * t) - 1) / 2,
  outSine: (t: number) => Math.sin((t * Math.PI) / 2),
  inSine: (t: number) => 1 - Math.cos((t * Math.PI) / 2),
  outCirc: (t: number) => Math.sqrt(1 - Math.pow(t - 1, 2))
}

/** 欠阻尼弹簧（t 秒，0 → 1，先冲过头再回落） */
export function spring(t: number, w = 15, z = 0.38): number {
  if (t <= 0) return 0
  const wd = w * Math.sqrt(1 - z * z)
  return 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + ((z * w) / wd) * Math.sin(wd * t))
}

// ── 颜色 ─────────────────────────────────────────────────────────────

const colorCache = new Map<string, [number, number, number, number] | null>()

export function parseColor(input: string): [number, number, number, number] | null {
  const key = input.trim()
  if (colorCache.has(key)) return colorCache.get(key) ?? null
  let out: [number, number, number, number] | null = null
  if (key.startsWith('#')) {
    let hex = key.slice(1)
    if (hex.length === 3 || hex.length === 4) hex = [...hex].map((ch) => ch + ch).join('')
    if (/^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(hex)) {
      out = [
        parseInt(hex.slice(0, 2), 16),
        parseInt(hex.slice(2, 4), 16),
        parseInt(hex.slice(4, 6), 16),
        hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1
      ]
    }
  } else {
    const m = key.match(/^rgba?\(([^)]+)\)$/i)
    if (m) {
      const parts = m[1].split(/[\s,/]+/).filter(Boolean).map(Number)
      if (parts.length >= 3 && parts.slice(0, 3).every(Number.isFinite)) {
        out = [parts[0], parts[1], parts[2], Number.isFinite(parts[3]) ? parts[3] : 1]
      }
    }
  }
  if (colorCache.size > 512) colorCache.clear()
  colorCache.set(key, out)
  return out
}

/** 同一个颜色换不透明度（解析不了的原样返回） */
export function rgba(color: string, a: number): string {
  const p = parseColor(color)
  if (!p) return color
  return `rgba(${p[0]},${p[1]},${p[2]},${clamp(p[3] * a).toFixed(3)})`
}

/** amt > 0 往白里调，< 0 往黑里调 */
export function shade(color: string, amt: number): string {
  const p = parseColor(color)
  if (!p) return color
  const t = amt > 0 ? 255 : 0
  const k = Math.abs(amt)
  const ch = (v: number): number => Math.round(v + (t - v) * k)
  return `rgba(${ch(p[0])},${ch(p[1])},${ch(p[2])},${p[3]})`
}

export function mixColor(a: string, b: string, t: number): string {
  const pa = parseColor(a)
  const pb = parseColor(b)
  if (!pa || !pb) return t < 0.5 ? a : b
  const ch = (i: number): number => Math.round(lerp(pa[i], pb[i], t))
  return `rgba(${ch(0)},${ch(1)},${ch(2)},${lerp(pa[3], pb[3], t).toFixed(3)})`
}

/** 相对亮度 0..1 */
export function luma(color: string): number {
  const p = parseColor(color)
  if (!p) return 0.5
  const f = (v: number): number => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * f(p[0]) + 0.7152 * f(p[1]) + 0.0722 * f(p[2])
}

/** 压在这个底色上的字用黑还是白 */
export const onColor = (bg: string, dark = '#14161C', light = '#FFFFFF'): string => (luma(bg) > 0.42 ? dark : light)

// ── 字体 ─────────────────────────────────────────────────────────────

/** marker = 随程序自带的霞鹜漫黑（中文手写感），没加载上时回落楷体 */
export type Fam = 'sans' | 'serif' | 'kai' | 'mono' | 'round' | 'num' | 'cond' | 'en' | 'script' | 'impact' | 'hand' | 'marker'

let FAMS: Record<Fam, string> | null = null

/** 字体族串。中文全部回落到 fontKit 的档位；拉丁数字 / 衬线 / 手写用系统自带的西文字体打头 */
export function fam(kind: Fam): string {
  if (!FAMS) {
    const sans = fontFamilyOf('sans')
    const serif = fontFamilyOf('serif')
    const kai = fontFamilyOf('kai')
    FAMS = {
      sans,
      serif,
      kai,
      mono: fontFamilyOf('mono'),
      round: fontFamilyOf('round'),
      num: `"Bahnschrift", "DIN Alternate", "Segoe UI", ${sans}`,
      cond: `"Bahnschrift Condensed", "Bahnschrift", "Arial Narrow", ${sans}`,
      en: `"Georgia", "Times New Roman", ${serif}`,
      script: `"Segoe Script", "Brush Script MT", "Lucida Handwriting", ${kai}`,
      impact: `"Impact", "Haettenschweiler", "Arial Black", ${sans}`,
      hand: `"Segoe Print", "Comic Sans MS", ${kai}`,
      marker: `${fontFamilyOf('marker')}, ${kai}`
    }
  }
  return FAMS[kind]
}

export function setFont(c: C, size: number, weight = 700, kind: Fam = 'sans', italic = false): void {
  c.font = `${italic ? 'italic ' : ''}${Math.round(clamp(weight, 100, 900))} ${Math.max(1, Math.round(size))}px ${fam(kind)}`
}

type Spaced = C & { letterSpacing?: string }

function setSpacing(c: C, px: number): void {
  const s = c as Spaced
  if (typeof s.letterSpacing === 'string') s.letterSpacing = `${px.toFixed(2)}px`
}

export type TO = {
  size: number
  weight?: number
  fam?: Fam
  color?: string | CanvasGradient | CanvasPattern
  align?: CanvasTextAlign
  base?: CanvasTextBaseline
  /** 超宽先缩字号（最多缩到 55%），还放不下再截断加省略号 */
  maxW?: number
  /** 字间距（像素） */
  ls?: number
  stroke?: string
  sw?: number
  shadow?: string
  blur?: number
  oy?: number
  italic?: boolean
  /** 这一笔的不透明度（乘在当前 globalAlpha 上） */
  a?: number
  /** 行高倍数：text / chars / rich 遇到带换行的文案时默认 1.2；para / richPara 默认 1.5 */
  lh?: number
}

/**
 * 把文案按换行拆成行（\r\n、\r 先统一成 \n）。
 * 面板的文本框可以输入多行，而 canvas 的 fillText 会把 \n 当成空格画在同一行，所以画字前都先拆。
 * 没有换行时原样返回 [s]：单行文案继续走原来的代码路径，渲染逐像素不变。
 */
export function splitLines(s: string): string[] {
  if (s.indexOf('\n') < 0 && s.indexOf('\r') < 0) return [s]
  return s.replace(/\r\n?/g, '\n').split('\n')
}

/**
 * 多行整块按 textBaseline 对齐时第一行相对 y 的偏移（每一行仍按同一个 baseline 画）：
 * middle 整块以 y 为中心；top / hanging 第一行在 y；alphabetic / bottom / ideographic 最后一行在 y。
 * 动效版式都是按单行的落点摆的，这样换行后字块仍然围着原来的锚点长，单行时偏移恒为 0。
 */
export function linesTop(n: number, lh: number, base: CanvasTextBaseline = 'middle'): number {
  if (n <= 1) return 0
  if (base === 'middle') return (-(n - 1) * lh) / 2
  if (base === 'top' || base === 'hanging') return 0
  return -(n - 1) * lh
}

/** 当前字体下量宽度（含字间距）。多行文案量最宽的一行 */
export function measure(c: C, s: string, o: TO): number {
  setFont(c, o.size, o.weight, o.fam, o.italic)
  setSpacing(c, o.ls ?? 0)
  const lines = splitLines(s)
  // 单行照旧只量一次；多行时外框 / 对齐都该按最宽的那一行算
  const w = lines.length > 1 ? lines.reduce((max, line) => Math.max(max, c.measureText(line).width), 0) : c.measureText(s).width
  setSpacing(c, 0)
  return w
}

function ellipsize(c: C, s: string, maxW: number): string {
  if (c.measureText(s).width <= maxW) return s
  const chars = Array.from(s)
  while (chars.length > 1 && c.measureText(`${chars.join('')}…`).width > maxW) chars.pop()
  return `${chars.join('')}…`
}

/**
 * text() 的多行版：先按最宽的一行统一缩字号（同单行：最多缩到 55%，再退一两号抵消取整误差），
 * 还超宽的行各自截断加省略号；行高 size × (o.lh ?? 1.2)，整块按 linesTop 对齐。
 * 所有行先描边、再统一填充，下一行的描边不压上一行的字面。返回最宽一行的宽度。
 */
function textLines(c: C, src: string[], x: number, y: number, o: TO, a: number): number {
  let lines = src
  let size = o.size
  const ls = o.ls ?? 0
  setFont(c, size, o.weight, o.fam, o.italic)
  setSpacing(c, ls)
  const widest = (): number => lines.reduce((max, line) => Math.max(max, c.measureText(line).width), 0)
  let w = widest()
  if (o.maxW && w > o.maxW) {
    const maxW = o.maxW
    const floor = o.size * 0.55
    size = Math.max(floor, size * (maxW / w))
    setFont(c, size, o.weight, o.fam, o.italic)
    w = widest()
    for (let n = 0; n < 3 && w > maxW && size - 1 >= floor; n++) {
      size -= 1
      setFont(c, size, o.weight, o.fam, o.italic)
      w = widest()
    }
    if (w > maxW) {
      lines = lines.map((line) => ellipsize(c, line, maxW))
      w = widest()
    }
  }
  const base = o.base ?? 'middle'
  const lh = size * (o.lh ?? 1.2)
  const y0 = y + linesTop(lines.length, lh, base)
  const align = o.align ?? 'center'
  c.textAlign = align
  c.textBaseline = base
  const dx = ls ? (align === 'center' ? ls / 2 : align === 'right' || align === 'end' ? ls : 0) : 0
  const prev = c.globalAlpha
  if (a < 1) c.globalAlpha = prev * a
  if (o.shadow) {
    c.shadowColor = o.shadow
    c.shadowBlur = o.blur ?? size * 0.25
    c.shadowOffsetY = o.oy ?? 0
  }
  if (o.stroke) {
    c.lineJoin = 'round'
    c.lineWidth = o.sw ?? size * 0.12
    c.strokeStyle = o.stroke
    lines.forEach((line, i) => {
      if (line) c.strokeText(line, x + dx, y0 + i * lh)
    })
    c.shadowColor = 'rgba(0,0,0,0)'
    c.shadowBlur = 0
  }
  c.fillStyle = o.color ?? '#FFFFFF'
  lines.forEach((line, i) => {
    if (line) c.fillText(line, x + dx, y0 + i * lh)
  })
  c.shadowColor = 'rgba(0,0,0,0)'
  c.shadowBlur = 0
  c.shadowOffsetY = 0
  setSpacing(c, 0)
  c.globalAlpha = prev
  return w
}

/** 画一行字，返回实际宽度。文案带换行时逐行画（见 textLines），返回最宽一行的宽度 */
export function text(c: C, s: string, x: number, y: number, o: TO): number {
  if (!s) return 0
  const a = o.a ?? 1
  if (a <= 0.002) return 0
  const lines = splitLines(s)
  if (lines.length > 1) return textLines(c, lines, x, y, o, a)
  let size = o.size
  const ls = o.ls ?? 0
  setFont(c, size, o.weight, o.fam, o.italic)
  setSpacing(c, ls)
  let w = c.measureText(s).width
  let str = s
  if (o.maxW && w > o.maxW) {
    const floor = o.size * 0.55
    size = Math.max(floor, size * (o.maxW / w))
    setFont(c, size, o.weight, o.fam, o.italic)
    w = c.measureText(str).width
    // setFont 会把字号四舍五入取整：按比例缩完常常还多出一两个像素。再退一两号，
    // 别为了取整误差把「Anthropic」截成「Anthro…」
    for (let n = 0; n < 3 && w > o.maxW && size - 1 >= floor; n++) {
      size -= 1
      setFont(c, size, o.weight, o.fam, o.italic)
      w = c.measureText(str).width
    }
    if (w > o.maxW) {
      str = ellipsize(c, str, o.maxW)
      w = c.measureText(str).width
    }
  }
  const align = o.align ?? 'center'
  c.textAlign = align
  c.textBaseline = o.base ?? 'middle'
  // letterSpacing 会在最后一个字后面也留一格：居中 / 右对齐时补回来
  const dx = ls ? (align === 'center' ? ls / 2 : align === 'right' || align === 'end' ? ls : 0) : 0
  const prev = c.globalAlpha
  if (a < 1) c.globalAlpha = prev * a
  if (o.shadow) {
    c.shadowColor = o.shadow
    c.shadowBlur = o.blur ?? size * 0.25
    c.shadowOffsetY = o.oy ?? 0
  }
  if (o.stroke) {
    c.lineJoin = 'round'
    c.lineWidth = o.sw ?? size * 0.12
    c.strokeStyle = o.stroke
    c.strokeText(str, x + dx, y)
    c.shadowColor = 'rgba(0,0,0,0)'
    c.shadowBlur = 0
  }
  c.fillStyle = o.color ?? '#FFFFFF'
  c.fillText(str, x + dx, y)
  c.shadowColor = 'rgba(0,0,0,0)'
  c.shadowBlur = 0
  c.shadowOffsetY = 0
  setSpacing(c, 0)
  c.globalAlpha = prev
  return w
}

/** 行首禁则（这些标点不放到行首）/ 行尾禁则（开括号不留在行尾） */
const NO_START = '，。！？；：、）》」』】,.!?;:)…%”’'
const NO_END = '（《「『【(“‘'

/** 按当前 c.font 折行：中文逐字可断，英文按词断；带简单的标点禁则 */
export function wrap(c: C, s: string, maxW: number): string[] {
  const out: string[] = []
  for (const para of s.split(/\n/)) {
    const tokens = para.match(/[A-Za-z0-9][A-Za-z0-9.,'’%\-+#@_/]*\s*|\s+|./gu) ?? []
    let line = ''
    for (let tk of tokens) {
      // 单个英文词比一整行还宽：拆成字母
      if (!line && tk.length > 1 && c.measureText(tk).width > maxW) {
        for (const ch of Array.from(tk)) {
          if (line && c.measureText(line + ch).width > maxW) {
            out.push(line)
            line = ''
          }
          line += ch
        }
        continue
      }
      const next = line + tk
      if (line && c.measureText(next.trimEnd()).width > maxW) {
        if (NO_START.includes(tk[0] ?? '')) {
          line = next
          continue
        }
        let carry = ''
        const last = line[line.length - 1] ?? ''
        if (NO_END.includes(last)) {
          carry = last
          line = line.slice(0, -1)
        }
        out.push(line.trimEnd())
        tk = tk.trimStart()
        line = carry + tk
      } else line = next
    }
    out.push(line.trimEnd())
  }
  return out
}

export type ParaO = TO & {
  maxW: number
  /** 行高倍数 */
  lh?: number
  /** 最多几行（最后一行截断） */
  lines?: number
  /** 逐行出现的总进度 0..1（不给 = 直接全显示） */
  reveal?: number
}

/** 画一段多行文字：y 是第一行的中线，返回占用高度 */
export function para(c: C, s: string, x: number, y: number, o: ParaO): number {
  if (!s) return 0
  setFont(c, o.size, o.weight, o.fam, o.italic)
  setSpacing(c, o.ls ?? 0)
  let lines = wrap(c, s, o.maxW)
  setSpacing(c, 0)
  if (o.lines && lines.length > o.lines) {
    lines = lines.slice(0, o.lines)
    setFont(c, o.size, o.weight, o.fam, o.italic)
    setSpacing(c, o.ls ?? 0)
    const last = Array.from(lines[lines.length - 1])
    while (last.length > 1 && c.measureText(`${last.join('')}…`).width > o.maxW) last.pop()
    lines[lines.length - 1] = `${last.join('')}…`
    setSpacing(c, 0)
  }
  const lh = o.size * (o.lh ?? 1.5)
  const n = lines.length
  lines.forEach((line, i) => {
    let a = o.a ?? 1
    let dy = 0
    if (o.reveal !== undefined) {
      const k = clamp(o.reveal * (n + 0.8) - i)
      a *= k
      dy = (1 - E.out3(k)) * o.size * 0.6
    }
    text(c, line, x, y + i * lh + dy, { ...o, maxW: undefined, a })
  })
  return n * lh
}

/** 折行后的行数（不画） */
export function lineCount(c: C, s: string, o: TO & { maxW: number }): number {
  setFont(c, o.size, o.weight, o.fam, o.italic)
  setSpacing(c, o.ls ?? 0)
  const n = wrap(c, s, o.maxW).length
  setSpacing(c, 0)
  return n
}

/** 均衡折行用的行宽：行数不变的前提下把 maxW 收到最窄，免得最后一行只剩一两个字 */
export function balanceW(c: C, s: string, o: TO & { maxW: number }): number {
  const n = lineCount(c, s, o)
  if (n <= 1) return o.maxW
  let lo = o.maxW * 0.4
  let hi = o.maxW
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) / 2
    if (lineCount(c, s, { ...o, maxW: mid }) <= n) hi = mid
    else lo = mid
  }
  return Math.min(o.maxW, Math.ceil(hi) + 1)
}

export type CharFx = { a?: number; dx?: number; dy?: number; s?: number; sx?: number; sy?: number; r?: number; color?: string } | null

/**
 * 逐字画（每个字自己的位移 / 缩放 / 旋转 / 透明度），返回总宽度。
 * 用于逐字砸下、波浪、打字机、逐字变色这类动态排版。文案带换行时逐行排（见 charsLines），返回最宽一行的宽度。
 */
export function chars(c: C, s: string, x: number, y: number, o: TO, fx: (i: number, n: number, ch: string) => CharFx): number {
  const list = Array.from(s)
  const n = list.length
  if (!n) return 0
  const lines = splitLines(s)
  if (lines.length > 1) return charsLines(c, lines, x, y, o, fx)
  let size = o.size
  const ls = o.ls ?? 0
  setFont(c, size, o.weight, o.fam, o.italic)
  setSpacing(c, 0)
  let widths = list.map((ch) => c.measureText(ch).width)
  let total = widths.reduce((sum, v) => sum + v, 0) + ls * (n - 1)
  if (o.maxW && total > o.maxW) {
    const f = o.maxW / total
    size *= f
    setFont(c, size, o.weight, o.fam, o.italic)
    widths = list.map((ch) => c.measureText(ch).width)
    total = widths.reduce((sum, v) => sum + v, 0) + ls * f * (n - 1)
  }
  const gap = o.maxW && total > 0 && size < o.size ? ls * (size / o.size) : ls
  const align = o.align ?? 'center'
  let cx = align === 'center' ? x - total / 2 : align === 'right' || align === 'end' ? x - total : x
  c.textAlign = 'center'
  c.textBaseline = o.base ?? 'middle'
  const base = c.globalAlpha
  for (let i = 0; i < n; i++) {
    const cw = widths[i]
    const f = fx(i, n, list[i])
    if (f !== null) {
      const a = (o.a ?? 1) * (f.a ?? 1)
      if (a > 0.002) {
        c.save()
        c.globalAlpha = base * clamp(a)
        c.translate(cx + cw / 2 + (f.dx ?? 0), y + (f.dy ?? 0))
        if (f.r) c.rotate(f.r)
        const sx = (f.s ?? 1) * (f.sx ?? 1)
        const sy = (f.s ?? 1) * (f.sy ?? 1)
        if (sx !== 1 || sy !== 1) c.scale(sx, sy)
        if (o.shadow) {
          c.shadowColor = o.shadow
          c.shadowBlur = o.blur ?? size * 0.25
          c.shadowOffsetY = o.oy ?? 0
        }
        if (o.stroke) {
          c.lineJoin = 'round'
          c.lineWidth = o.sw ?? size * 0.12
          c.strokeStyle = o.stroke
          c.strokeText(list[i], 0, 0)
          c.shadowColor = 'rgba(0,0,0,0)'
          c.shadowBlur = 0
        }
        c.fillStyle = f.color ?? o.color ?? '#FFFFFF'
        c.fillText(list[i], 0, 0)
        c.restore()
      }
    }
    cx += cw + gap
  }
  c.globalAlpha = base
  return total
}

/**
 * chars() 的多行版：按最宽的一行统一缩字号（同单行，不设下限），每行按 align 各自对齐，行高 / 整块对齐同 text()。
 * 字序号 i / 总数 n 跨行连续，按统一换行后的 Array.from(s) 下标算（换行符自己占一个号、不画）：
 * 调用方普遍拿 i 做逐字错拍（打字机、逐字砸下），连续编号才能让第二行接在第一行后面出现，
 * 而不是所有行同时开演；richChars 之类按下标取「是不是重点字」的数组也对得上。
 */
function charsLines(c: C, lines: string[], x: number, y: number, o: TO, fx: (i: number, n: number, ch: string) => CharFx): number {
  const rows = lines.map((line) => Array.from(line))
  const n = rows.reduce((sum, row) => sum + row.length, 0) + rows.length - 1
  let size = o.size
  const ls = o.ls ?? 0
  setFont(c, size, o.weight, o.fam, o.italic)
  setSpacing(c, 0)
  const measureRows = (): number[][] => rows.map((row) => row.map((ch) => c.measureText(ch).width))
  const totalOf = (ws: number[], gap: number): number => ws.reduce((sum, v) => sum + v, 0) + gap * Math.max(0, ws.length - 1)
  let widths = measureRows()
  let gap = ls
  const widest0 = widths.reduce((max, ws) => Math.max(max, totalOf(ws, ls)), 0)
  if (o.maxW && widest0 > o.maxW) {
    const f = o.maxW / widest0
    size *= f
    setFont(c, size, o.weight, o.fam, o.italic)
    widths = measureRows()
    gap = ls * f
  }
  const totals = widths.map((ws) => totalOf(ws, gap))
  const widest = totals.reduce((max, v) => Math.max(max, v), 0)
  const lh = size * (o.lh ?? 1.2)
  const y0 = y + linesTop(rows.length, lh, o.base ?? 'middle')
  const align = o.align ?? 'center'
  c.textAlign = 'center'
  c.textBaseline = o.base ?? 'middle'
  const base = c.globalAlpha
  let idx = 0
  rows.forEach((row, li) => {
    const total = totals[li]
    let cx = align === 'center' ? x - total / 2 : align === 'right' || align === 'end' ? x - total : x
    const ly = y0 + li * lh
    row.forEach((ch, k) => {
      const cw = widths[li][k]
      const f = fx(idx + k, n, ch)
      const a = f === null ? 0 : (o.a ?? 1) * (f.a ?? 1)
      if (f !== null && a > 0.002) {
        c.save()
        c.globalAlpha = base * clamp(a)
        c.translate(cx + cw / 2 + (f.dx ?? 0), ly + (f.dy ?? 0))
        if (f.r) c.rotate(f.r)
        const sx = (f.s ?? 1) * (f.sx ?? 1)
        const sy = (f.s ?? 1) * (f.sy ?? 1)
        if (sx !== 1 || sy !== 1) c.scale(sx, sy)
        if (o.shadow) {
          c.shadowColor = o.shadow
          c.shadowBlur = o.blur ?? size * 0.25
          c.shadowOffsetY = o.oy ?? 0
        }
        if (o.stroke) {
          c.lineJoin = 'round'
          c.lineWidth = o.sw ?? size * 0.12
          c.strokeStyle = o.stroke
          c.strokeText(ch, 0, 0)
          c.shadowColor = 'rgba(0,0,0,0)'
          c.shadowBlur = 0
        }
        c.fillStyle = f.color ?? o.color ?? '#FFFFFF'
        c.fillText(ch, 0, 0)
        c.restore()
      }
      cx += cw + gap
    })
    idx += row.length + 1
  })
  c.globalAlpha = base
  return widest
}

/** 拆出 `**重点**` 标记 */
export function richParts(s: string): Array<{ t: string; hi: boolean }> {
  const out: Array<{ t: string; hi: boolean }> = []
  const re = /\*\*(.+?)\*\*/g
  let last = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(s))) {
    if (m.index > last) out.push({ t: s.slice(last, m.index), hi: false })
    out.push({ t: m[1], hi: true })
    last = m.index + m[0].length
  }
  if (last < s.length) out.push({ t: s.slice(last), hi: false })
  return out
}

/** 去掉 `**` 标记的纯文本 */
export const plain = (s: string): string => s.replace(/\*\*/g, '')

export type RichO = TO & {
  /** 重点词的颜色 */
  hi: string
  /** 重点词背后的马克笔底色（不给就不画） */
  mark?: string
  /** 马克笔扫过的进度 0..1 */
  markK?: number
  /** 'full' 整块底色 / 'under' 下半截荧光笔 */
  markStyle?: 'full' | 'under'
  hiWeight?: number
}

/**
 * rich() 的多行版：先按原字号量出最宽的一行，统一缩字号（同单行，最多缩到 50%），再逐行按单行画法画；
 * 行高 / 整块对齐同 text()。`**` 重点标记按行配对（跨行的标记不生效，原样显示）。返回最宽一行的宽度。
 */
function richLines(c: C, lines: string[], x: number, y: number, o: RichO): number {
  const widthAt = (line: string, size: number): number =>
    richParts(line).reduce((sum, p) => {
      setFont(c, size, p.hi ? (o.hiWeight ?? o.weight) : o.weight, o.fam, o.italic)
      return sum + c.measureText(p.t).width
    }, 0)
  let size = o.size
  const widest = lines.reduce((max, line) => Math.max(max, widthAt(line, size)), 0)
  if (o.maxW && widest > o.maxW) size *= Math.max(0.5, o.maxW / widest)
  const lh = size * (o.lh ?? 1.2)
  const y0 = y + linesTop(lines.length, lh, o.base ?? 'middle')
  let w = 0
  lines.forEach((line, i) => {
    w = Math.max(w, rich(c, line, x, y0 + i * lh, { ...o, size, maxW: undefined }))
  })
  return w
}

/** 一行带重点词的文字（`**词**` 用强调色，可选马克笔底色），返回总宽度。文案带换行时逐行画（见 richLines） */
export function rich(c: C, s: string, x: number, y: number, o: RichO): number {
  const lines = splitLines(s)
  if (lines.length > 1) return richLines(c, lines, x, y, o)
  const parts = richParts(s)
  if (!parts.length) return 0
  let size = o.size
  const measureAll = (): number[] =>
    parts.map((p) => {
      setFont(c, size, p.hi ? (o.hiWeight ?? o.weight) : o.weight, o.fam, o.italic)
      return c.measureText(p.t).width
    })
  let widths = measureAll()
  let total = widths.reduce((a, b) => a + b, 0)
  if (o.maxW && total > o.maxW) {
    size *= Math.max(0.5, o.maxW / total)
    widths = measureAll()
    total = widths.reduce((a, b) => a + b, 0)
  }
  const align = o.align ?? 'center'
  let px = align === 'center' ? x - total / 2 : align === 'right' || align === 'end' ? x - total : x
  const k = clamp(o.markK ?? 1)
  parts.forEach((p, i) => {
    if (p.hi && o.mark && k > 0) {
      const pad = size * 0.12
      const top = o.markStyle === 'under' ? y + size * 0.02 : y - size * 0.56
      const hh = o.markStyle === 'under' ? size * 0.46 : size * 1.12
      c.fillStyle = o.mark
      rr(c, px - pad, top, (widths[i] + pad * 2) * k, hh, size * 0.12)
      c.fill()
    }
    text(c, p.t, px, y, {
      ...o,
      size,
      maxW: undefined,
      align: 'left',
      weight: p.hi ? (o.hiWeight ?? o.weight) : o.weight,
      color: p.hi ? o.hi : o.color
    })
    px += widths[i]
  })
  return total
}

/** 打字机：按进度截取前 n 个字 */
export function typed(s: string, k: number): string {
  const a = Array.from(s)
  return a.slice(0, Math.round(a.length * clamp(k))).join('')
}

const SCRAMBLE = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#%&@$*+=<>?/'

/** 乱码揭示：已揭示的字保持原样，后面的用随机字符占位（按时间跳动）。换行符始终保留，揭示过程中行数不跳 */
export function scramble(s: string, k: number, T: number, seed = 1): string {
  const a = Array.from(s)
  const shown = Math.floor(a.length * clamp(k))
  const tick = Math.floor(T * 18)
  return a
    .map((ch, i) => {
      if (i < shown || ch === ' ' || ch === '\n' || ch === '\r') return ch
      if (i > shown + 6) return ''
      return SCRAMBLE[Math.floor(hash(i + tick * 7, seed) * SCRAMBLE.length)]
    })
    .join('')
}

// ── 数字 ─────────────────────────────────────────────────────────────

function trimZeros(s: string): string {
  return s.includes('.') ? s.replace(/\.?0+$/, '') : s
}

function commas(s: string): string {
  const [int, dec] = s.split('.')
  const sign = int.startsWith('-') ? '-' : ''
  const body = sign ? int.slice(1) : int
  const grouped = body.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${sign}${grouped}${dec !== undefined ? `.${dec}` : ''}`
}

/** 数字格式：dec 位小数；wan=true 时大数写成 12.8万 / 3.2亿；sep 千分位 */
export function fmtNum(v: number, o: { dec?: number; wan?: boolean; sep?: boolean; sign?: boolean; trim?: boolean } = {}): string {
  if (!Number.isFinite(v)) return '—'
  const dec = o.dec ?? 0
  const a = Math.abs(v)
  let s: string
  if (o.wan && a >= 1e8) s = trimZeros((v / 1e8).toFixed(Math.max(1, dec))) + '亿'
  else if (o.wan && a >= 1e4) s = trimZeros((v / 1e4).toFixed(Math.max(1, dec))) + '万'
  else {
    s = v.toFixed(dec)
    if (o.trim) s = trimZeros(s)
    if (o.sep !== false) s = commas(s)
  }
  if (o.sign && v > 0) s = `+${s}`
  return s
}

/** 一个数字串里写了几位小数（让滚动中的数字和目标值位数一致） */
export function decimalsOf(s: string): number {
  const m = s.match(/\.(\d+)/)
  return m ? m[1].length : 0
}

/** 宽松地把一段文字读成数：支持 1,234 / 12.5% / 3.2万 / 1.5亿 / 2k / -8 */
export function toNum(s: string, fallback = 0): number {
  const t = String(s).replace(/[,，\s]/g, '')
  const m = t.match(/-?\d+(\.\d+)?/)
  if (!m) return fallback
  let v = Number(m[0])
  if (/亿/.test(t)) v *= 1e8
  else if (/万/.test(t)) v *= 1e4
  else if (/[kK]\b|千/.test(t)) v *= 1e3
  return Number.isFinite(v) ? v : fallback
}

/** 数值的「单位后缀」（% / 万 / 元 …），给滚动数字拼回去 */
export function numSuffix(s: string): { prefix: string; suffix: string; dec: number } {
  const m = String(s).match(/^([^\d-]*)(-?[\d,]+(?:\.\d+)?)(.*)$/)
  if (!m) return { prefix: '', suffix: '', dec: 0 }
  return { prefix: m[1], suffix: m[3], dec: decimalsOf(m[2]) }
}

// ── 数据 ─────────────────────────────────────────────────────────────

export type Row = { label: string; v: number; vs: number[]; note: string }

/** 把一串文字切成条目：优先按 ; / 换行 / | 切，只有一条时再按逗号切（这样 1,234 这种千分位不会被切碎） */
export function splitItems(s: string): string[] {
  const strong = s.split(/[;；\n|]+/).map((x) => x.trim()).filter(Boolean)
  if (strong.length > 1) return strong
  return s.split(/[,，、]+/).map((x) => x.trim()).filter(Boolean)
}

export const parseList = (s: string): string[] => splitItems(s)

/**
 * 解析数据串：`一月:32, 二月:45` / `一月 32；二月 45` / 多系列 `Q1:32/28/10`。
 * 冒号后面括号里的字作为备注：`华东:420(同比+12%)`。
 */
export function parseRows(s: string): Row[] {
  const out: Row[] = []
  for (const item of splitItems(s)) {
    let label = ''
    let rest = ''
    const m = item.match(/^(.*?)[:：=]\s*(.+)$/)
    if (m) {
      label = m[1].trim()
      rest = m[2].trim()
    } else {
      const sp = item.match(/^(.*\S)\s+(-?[\d.,]+.*)$/)
      if (sp) {
        label = sp[1].trim()
        rest = sp[2].trim()
      } else {
        label = ''
        rest = item
      }
    }
    let note = ''
    const nm = rest.match(/[(（](.*?)[)）]/)
    if (nm) {
      note = nm[1]
      rest = rest.replace(nm[0], '')
    }
    const vs = rest.split(/[/／]/).map((x) => toNum(x, Number.NaN))
    if (!vs.length || vs.every((v) => !Number.isFinite(v))) continue
    const clean = vs.map((v) => (Number.isFinite(v) ? v : 0))
    out.push({ label, v: clean[0], vs: clean, note })
  }
  return out
}

export const parseNums = (s: string): number[] =>
  splitItems(s)
    .map((x) => toNum(x, Number.NaN))
    .filter((v) => Number.isFinite(v))

// ── 路径与形状 ───────────────────────────────────────────────────────

/** 圆角矩形路径（自带 beginPath）。r 可以是数字或四角 [左上, 右上, 右下, 左下] */
export function rr(c: C, x: number, y: number, w: number, h: number, r: number | number[] = 0): void {
  c.beginPath()
  const ww = Math.abs(w)
  const hh = Math.abs(h)
  const lim = Math.min(ww, hh) / 2
  const fix = (v: number): number => clamp(v, 0, lim)
  const radii = Array.isArray(r) ? r.map(fix) : fix(r)
  const x0 = w < 0 ? x + w : x
  const y0 = h < 0 ? y + h : y
  if (typeof c.roundRect === 'function') c.roundRect(x0, y0, ww, hh, radii)
  else c.rect(x0, y0, ww, hh)
}

export function fillRR(c: C, x: number, y: number, w: number, h: number, r: number | number[], fill: string | CanvasGradient | CanvasPattern): void {
  rr(c, x, y, w, h, r)
  c.fillStyle = fill
  c.fill()
}

export function strokeRR(c: C, x: number, y: number, w: number, h: number, r: number | number[], stroke: string | CanvasGradient, lw: number): void {
  rr(c, x, y, w, h, r)
  c.strokeStyle = stroke
  c.lineWidth = lw
  c.stroke()
}

/** 圆角矩形描边按进度画出来（从左上角顺时针） */
export function drawRR(c: C, x: number, y: number, w: number, h: number, r: number, k: number, stroke: string, lw: number): void {
  if (k <= 0) return
  const rad = clamp(r, 0, Math.min(w, h) / 2)
  const len = 2 * (w + h) - 8 * rad + TAU * rad
  c.save()
  c.setLineDash(k >= 1 ? [] : [len * k, len])
  c.beginPath()
  c.moveTo(x + rad, y)
  c.arcTo(x + w, y, x + w, y + h, rad)
  c.arcTo(x + w, y + h, x, y + h, rad)
  c.arcTo(x, y + h, x, y, rad)
  c.arcTo(x, y, x + w, y, rad)
  c.closePath()
  c.strokeStyle = stroke
  c.lineWidth = lw
  c.stroke()
  c.restore()
}

export function circle(c: C, x: number, y: number, r: number): void {
  c.beginPath()
  c.arc(x, y, Math.max(0, r), 0, TAU)
}

export function dot(c: C, x: number, y: number, r: number, fill: string | CanvasGradient): void {
  if (r <= 0) return
  circle(c, x, y, r)
  c.fillStyle = fill
  c.fill()
}

/** 进度环：k 0..1，从 start 角开始顺时针 */
export function ring(
  c: C,
  cx: number,
  cy: number,
  r: number,
  k: number,
  lw: number,
  color: string | CanvasGradient,
  track?: string,
  start = -Math.PI / 2,
  cap: CanvasLineCap = 'round'
): void {
  c.lineWidth = lw
  if (track) {
    c.strokeStyle = track
    circle(c, cx, cy, r)
    c.stroke()
  }
  if (k <= 0) return
  c.lineCap = cap
  c.strokeStyle = color
  c.beginPath()
  c.arc(cx, cy, r, start, start + TAU * clamp(k))
  c.stroke()
  c.lineCap = 'butt'
}

/** 星形路径 */
export function star(c: C, cx: number, cy: number, ro: number, ri: number, n = 5, rot = -Math.PI / 2): void {
  c.beginPath()
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? ri : ro
    const a = rot + (i * Math.PI) / n
    if (i) c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r)
    else c.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r)
  }
  c.closePath()
}

/** 心形路径：s 是宽度 */
export function heart(c: C, cx: number, cy: number, s: number): void {
  const k = s / 2
  c.beginPath()
  c.moveTo(cx, cy + k * 0.95)
  c.bezierCurveTo(cx - k * 1.35, cy + k * 0.15, cx - k * 1.05, cy - k * 1.05, cx, cy - k * 0.42)
  c.bezierCurveTo(cx + k * 1.05, cy - k * 1.05, cx + k * 1.35, cy + k * 0.15, cx, cy + k * 0.95)
  c.closePath()
}

/** 正多边形路径 */
export function ngon(c: C, cx: number, cy: number, r: number, n: number, rot = -Math.PI / 2): void {
  c.beginPath()
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * TAU
    if (i) c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r)
    else c.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r)
  }
  c.closePath()
}

export function poly(c: C, pts: Pt[], close = true): void {
  c.beginPath()
  pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])))
  if (close) c.closePath()
}

export function line(c: C, x0: number, y0: number, x1: number, y1: number, color: string, lw: number, dash?: number[]): void {
  c.beginPath()
  c.moveTo(x0, y0)
  c.lineTo(x1, y1)
  c.strokeStyle = color
  c.lineWidth = lw
  if (dash) c.setLineDash(dash)
  c.stroke()
  if (dash) c.setLineDash([])
}

export function pathLength(pts: Pt[]): number {
  let len = 0
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
  return len
}

/** 折线按长度取前 k 部分的点列（最后一点插值），用于「画出来」的线 */
export function partial(pts: Pt[], k: number): Pt[] {
  if (pts.length < 2 || k >= 1) return pts.slice()
  if (k <= 0) return [pts[0]]
  const total = pathLength(pts)
  let left = total * k
  const out: Pt[] = [pts[0]]
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
    if (d >= left) {
      const t = d ? left / d : 0
      out.push([lerp(pts[i - 1][0], pts[i][0], t), lerp(pts[i - 1][1], pts[i][1], t)])
      return out
    }
    left -= d
    out.push(pts[i])
  }
  return out
}

/** 画折线的前 k 部分，返回笔头位置 */
export function polyline(c: C, pts: Pt[], k: number, color: string | CanvasGradient, lw: number, smooth = false): Pt {
  const part = partial(pts, k)
  if (part.length < 2) return part[0] ?? [0, 0]
  c.beginPath()
  c.moveTo(part[0][0], part[0][1])
  if (smooth && part.length > 2) {
    for (let i = 1; i < part.length - 1; i++) {
      const mx = (part[i][0] + part[i + 1][0]) / 2
      const my = (part[i][1] + part[i + 1][1]) / 2
      c.quadraticCurveTo(part[i][0], part[i][1], mx, my)
    }
    const last = part[part.length - 1]
    c.lineTo(last[0], last[1])
  } else for (let i = 1; i < part.length; i++) c.lineTo(part[i][0], part[i][1])
  c.strokeStyle = color
  c.lineWidth = lw
  c.lineJoin = 'round'
  c.lineCap = 'round'
  c.stroke()
  c.lineCap = 'butt'
  return part[part.length - 1]
}

/** 平滑曲线（Catmull-Rom 采样），用于把少数关键点变成顺滑的折线点列 */
export function smoothPts(pts: Pt[], steps = 10): Pt[] {
  if (pts.length < 3) return pts.slice()
  const out: Pt[] = []
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[Math.min(pts.length - 1, i + 2)]
    for (let s = 0; s < steps; s++) {
      const t = s / steps
      const t2 = t * t
      const t3 = t2 * t
      const f = (a: number, b: number, cc: number, d: number): number =>
        0.5 * (2 * b + (-a + cc) * t + (2 * a - 5 * b + 4 * cc - d) * t2 + (-a + 3 * b - 3 * cc + d) * t3)
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])])
    }
  }
  out.push(pts[pts.length - 1])
  return out
}

/** 二次贝塞尔采样成点列 */
export function quadPts(x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, n = 32): Pt[] {
  const out: Pt[] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const u = 1 - t
    out.push([u * u * x0 + 2 * u * t * cx + t * t * x1, u * u * y0 + 2 * u * t * cy + t * t * y1])
  }
  return out
}

/** 圆弧采样成点列 */
export function arcPts(cx: number, cy: number, r: number, a0: number, a1: number, n = 48): Pt[] {
  const out: Pt[] = []
  for (let i = 0; i <= n; i++) {
    const a = lerp(a0, a1, i / n)
    out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r])
  }
  return out
}

export function arrowHead(c: C, x: number, y: number, ang: number, size: number, color: string): void {
  c.save()
  c.translate(x, y)
  c.rotate(ang)
  c.beginPath()
  c.moveTo(size * 0.35, 0)
  c.lineTo(-size * 0.75, -size * 0.55)
  c.lineTo(-size * 0.45, 0)
  c.lineTo(-size * 0.75, size * 0.55)
  c.closePath()
  c.fillStyle = color
  c.fill()
  c.restore()
}

/** 沿点列画出带箭头的线（k 进度） */
export function arrowPath(c: C, pts: Pt[], k: number, color: string, lw: number, head = lw * 3.2): void {
  if (k <= 0 || pts.length < 2) return
  const part = partial(pts, k)
  const tip = polyline(c, part, 1, color, lw)
  const prev = part.length > 1 ? part[part.length - 2] : pts[0]
  const ang = Math.atan2(tip[1] - prev[1], tip[0] - prev[0])
  arrowHead(c, tip[0], tip[1], ang, head, color)
}

/** 对勾（k 进度画出来） */
export function check(c: C, x: number, y: number, s: number, k: number, color: string, lw = s * 0.16): void {
  if (k <= 0) return
  polyline(c, [[x - s * 0.42, y + s * 0.02], [x - s * 0.12, y + s * 0.32], [x + s * 0.45, y - s * 0.3]], k, color, lw)
}

/** 叉（k 进度画出来） */
export function cross(c: C, x: number, y: number, s: number, k: number, color: string, lw = s * 0.16): void {
  const h = s * 0.36
  polyline(c, [[x - h, y - h], [x + h, y + h]], clamp(k * 2), color, lw)
  polyline(c, [[x + h, y - h], [x - h, y + h]], clamp(k * 2 - 1), color, lw)
}

/** 四角取景括号 */
export function brackets(c: C, x: number, y: number, w: number, h: number, len: number, color: string, lw: number, k = 1): void {
  const l = len * clamp(k)
  if (l <= 0) return
  c.strokeStyle = color
  c.lineWidth = lw
  c.lineCap = 'square'
  c.beginPath()
  c.moveTo(x, y + l)
  c.lineTo(x, y)
  c.lineTo(x + l, y)
  c.moveTo(x + w - l, y)
  c.lineTo(x + w, y)
  c.lineTo(x + w, y + l)
  c.moveTo(x + w, y + h - l)
  c.lineTo(x + w, y + h)
  c.lineTo(x + w - l, y + h)
  c.moveTo(x + l, y + h)
  c.lineTo(x, y + h)
  c.lineTo(x, y + h - l)
  c.stroke()
  c.lineCap = 'butt'
}

/** 斜条纹（警示带 / 进度条纹理），限定在矩形里 */
export function stripes(c: C, x: number, y: number, w: number, h: number, gap: number, color: string, offset = 0, ratio = 0.5): void {
  c.save()
  c.beginPath()
  c.rect(x, y, w, h)
  c.clip()
  c.fillStyle = color
  const span = w + h
  const start = x - h + (fract(offset / gap) - 1) * gap
  c.beginPath()
  for (let px = start; px < x + span; px += gap) {
    c.moveTo(px, y + h)
    c.lineTo(px + h, y)
    c.lineTo(px + h + gap * ratio, y)
    c.lineTo(px + gap * ratio, y + h)
    c.closePath()
  }
  c.fill()
  c.restore()
}

/** 点阵 */
export function dots(c: C, x: number, y: number, w: number, h: number, gap: number, r: number, color: string): void {
  c.fillStyle = color
  c.beginPath()
  for (let py = y + gap / 2; py < y + h; py += gap) {
    for (let px = x + gap / 2; px < x + w; px += gap) {
      c.moveTo(px + r, py)
      c.arc(px, py, r, 0, TAU)
    }
  }
  c.fill()
}

/** 放射光芒（扇形条） */
export function rays(c: C, cx: number, cy: number, r0: number, r1: number, n: number, rot: number, color: string | CanvasGradient, wr = 0.5): void {
  c.beginPath()
  for (let i = 0; i < n; i++) {
    const a0 = rot + (i / n) * TAU
    const a1 = a0 + (TAU / n) * wr
    c.moveTo(cx + Math.cos(a0) * r0, cy + Math.sin(a0) * r0)
    c.lineTo(cx + Math.cos(a0) * r1, cy + Math.sin(a0) * r1)
    c.lineTo(cx + Math.cos(a1) * r1, cy + Math.sin(a1) * r1)
    c.lineTo(cx + Math.cos(a1) * r0, cy + Math.sin(a1) * r0)
    c.closePath()
  }
  c.fillStyle = color
  c.fill()
}

/** 漫画放射线（随时间轻微闪动） */
export function speedLines(c: C, cx: number, cy: number, r0: number, r1: number, n: number, T: number, color: string, seed = 3): void {
  c.fillStyle = color
  c.beginPath()
  const tick = Math.floor(T * 12)
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + hash(i, seed) * 0.12
    const len = 0.55 + 0.45 * hash(i + tick * 13, seed + 1)
    const rs = lerp(r0, r1, 1 - len)
    const wa = 0.004 + 0.012 * hash(i, seed + 2)
    c.moveTo(cx + Math.cos(a - wa) * r1 * 1.4, cy + Math.sin(a - wa) * r1 * 1.4)
    c.lineTo(cx + Math.cos(a) * rs, cy + Math.sin(a) * rs)
    c.lineTo(cx + Math.cos(a + wa) * r1 * 1.4, cy + Math.sin(a + wa) * r1 * 1.4)
    c.closePath()
  }
  c.fill()
}

/** 向外扩散的涟漪圈 */
export function ripples(c: C, cx: number, cy: number, T: number, period: number, maxR: number, color: string, lw: number, n = 3): void {
  for (let i = 0; i < n; i++) {
    const f = fract(T / period + i / n)
    c.strokeStyle = rgba(color, (1 - f) * 0.9)
    c.lineWidth = lw * (1 - f * 0.6)
    circle(c, cx, cy, maxR * E.out2(f))
    c.stroke()
  }
}

/** 一次性的冲击波圈（k 0..1） */
export function shock(c: C, cx: number, cy: number, k: number, r0: number, r1: number, color: string, lw: number): void {
  if (k <= 0 || k >= 1) return
  c.strokeStyle = rgba(color, 1 - k)
  c.lineWidth = lw * (1 - k * 0.7)
  circle(c, cx, cy, lerp(r0, r1, E.out3(k)))
  c.stroke()
}

// ── 光影与底板 ───────────────────────────────────────────────────────

export function lin(c: C, x0: number, y0: number, x1: number, y1: number, stops: Array<string | [number, string]>): CanvasGradient {
  const g = c.createLinearGradient(x0, y0, x1, y1)
  stops.forEach((s, i) => (Array.isArray(s) ? g.addColorStop(s[0], s[1]) : g.addColorStop(stops.length > 1 ? i / (stops.length - 1) : 0, s)))
  return g
}

export function radial(c: C, x: number, y: number, r0: number, r1: number, stops: Array<string | [number, string]>): CanvasGradient {
  const g = c.createRadialGradient(x, y, Math.max(0, r0), x, y, Math.max(0.01, r1))
  stops.forEach((s, i) => (Array.isArray(s) ? g.addColorStop(s[0], s[1]) : g.addColorStop(stops.length > 1 ? i / (stops.length - 1) : 0, s)))
  return g
}

export function shadow(c: C, color: string, blur: number, oy = 0, ox = 0): void {
  c.shadowColor = color
  c.shadowBlur = blur
  c.shadowOffsetX = ox
  c.shadowOffsetY = oy
}

export function noShadow(c: C): void {
  c.shadowColor = 'rgba(0,0,0,0)'
  c.shadowBlur = 0
  c.shadowOffsetX = 0
  c.shadowOffsetY = 0
}

/** 深色毛玻璃底板：同色系渐变 + 顶边高光 + 投影（压在实拍画面上不「贴」） */
export function glass(
  c: C,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  o: { a?: number; tint?: string; edge?: string; shadow?: boolean } = {}
): void {
  const a = o.a ?? 0.86
  const tint = o.tint ?? '#151821'
  if (o.shadow !== false) shadow(c, 'rgba(0,0,0,0.42)', Math.min(w, h) * 0.12, Math.min(w, h) * 0.03)
  fillRR(c, x, y, w, h, r, lin(c, x, y, x, y + h, [rgba(shade(tint, 0.06), a), rgba(shade(tint, -0.35), a + 0.06)]))
  noShadow(c)
  rr(c, x + 0.5, y + 0.5, w - 1, h - 1, r)
  c.strokeStyle = lin(c, x, y, x, y + h, [o.edge ?? 'rgba(255,255,255,0.16)', 'rgba(255,255,255,0.03)'])
  c.lineWidth = 1.2
  c.stroke()
}

/** 实色卡片 + 投影 */
export function card(
  c: C,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number | number[],
  fill: string | CanvasGradient,
  o: { shadow?: string; blur?: number; oy?: number; stroke?: string; lw?: number } = {}
): void {
  if (o.shadow !== 'none') shadow(c, o.shadow ?? 'rgba(0,0,0,0.3)', o.blur ?? Math.min(w, h) * 0.1, o.oy ?? Math.min(w, h) * 0.025)
  fillRR(c, x, y, w, h, r, fill)
  noShadow(c)
  if (o.stroke) {
    rr(c, x, y, w, h, r)
    c.strokeStyle = o.stroke
    c.lineWidth = o.lw ?? 1.5
    c.stroke()
  }
}

/** 在一块区域里扫过一道高光（k 0..1 从左扫到右） */
export function sheen(c: C, x: number, y: number, w: number, h: number, k: number, r: number | number[] = 0, color = 'rgba(255,255,255,0.32)', width = 0.22): void {
  if (k <= 0 || k >= 1) return
  c.save()
  rr(c, x, y, w, h, r)
  c.clip()
  const bw = Math.max(w, h) * width
  const cx = lerp(x - bw * 2, x + w + bw * 2, k)
  c.beginPath()
  c.moveTo(cx - bw, y + h)
  c.lineTo(cx, y)
  c.lineTo(cx + bw, y)
  c.lineTo(cx, y + h)
  c.closePath()
  c.fillStyle = lin(c, cx - bw, 0, cx + bw, 0, ['rgba(255,255,255,0)', color, 'rgba(255,255,255,0)'])
  c.fill()
  c.restore()
}

/** 文字扫光用的填充：底色 + 一道随 k 移动的亮带（直接当 fillStyle 用） */
export function shineFill(c: C, x0: number, x1: number, base: string, glint: string, k: number, band = 0.18): CanvasGradient {
  const g = c.createLinearGradient(x0, 0, x1, 0)
  const p = lerp(-band, 1 + band, clamp(k))
  g.addColorStop(0, base)
  g.addColorStop(clamp(p - band), base)
  g.addColorStop(clamp(p), glint)
  g.addColorStop(clamp(p + band), base)
  g.addColorStop(1, base)
  return g
}

/** 柔光晕（径向渐变点） */
export function glow(c: C, x: number, y: number, r: number, color: string, a = 1): void {
  if (r <= 0 || a <= 0) return
  c.fillStyle = radial(c, x, y, 0, r, [rgba(color, a), rgba(color, a * 0.35), rgba(color, 0)])
  c.fillRect(x - r, y - r, r * 2, r * 2)
}

// ── 图标 ─────────────────────────────────────────────────────────────

const iconCache = new Map<string, Path2D>()

function iconPath(key: string, d: string): Path2D | null {
  if (typeof Path2D === 'undefined') return null
  let p = iconCache.get(key)
  if (!p) {
    p = new Path2D(d)
    registerPaintViewport(p,[0,0,24,24])
    iconCache.set(key, p)
  }
  return p
}

export function hasIcon(name: string): boolean {
  return Boolean(ICON_OUTLINE[name] || ICON_FILLED[name])
}

/**
 * 画一个 Tabler 图标（居中在 x, y，size 是边长）。
 * fill=true 用实心版（没有实心版的退回描边）；k < 1 时线条按进度画出来。
 */
export function icon(
  c: C,
  name: string,
  x: number,
  y: number,
  size: number,
  color: string,
  o: { lw?: number; k?: number; fill?: boolean; a?: number; rot?: number } = {}
): void {
  const filled = Boolean(o.fill && ICON_FILLED[name])
  const d = filled ? ICON_FILLED[name] : (ICON_OUTLINE[name] ?? ICON_FILLED[name])
  if (!d || size <= 0) return
  const solid = filled || !ICON_OUTLINE[name]
  const p = iconPath(`${solid ? 'f' : 'o'}:${name}`, d)
  if (!p) return
  c.save()
  if (o.a !== undefined) c.globalAlpha *= clamp(o.a)
  c.translate(x, y)
  if (o.rot) c.rotate(o.rot)
  c.scale(size / 24, size / 24)
  c.translate(-12, -12)
  if (solid) {
    c.fillStyle = color
    c.fill(p)
  } else {
    c.strokeStyle = color
    c.lineWidth = o.lw ?? 2
    c.lineCap = 'round'
    c.lineJoin = 'round'
    if (o.k !== undefined && o.k < 1) c.setLineDash([Math.max(0.001, clamp(o.k) * 70), 400])
    c.stroke(p)
  }
  c.restore()
}

/** 圆底图标徽章 */
export function iconBadge(c: C, name: string, x: number, y: number, r: number, bg: string, fg: string, o: { k?: number; fill?: boolean; ring?: string } = {}): void {
  dot(c, x, y, r, bg)
  if (o.ring) {
    c.strokeStyle = o.ring
    c.lineWidth = r * 0.08
    circle(c, x, y, r * 1.18)
    c.stroke()
  }
  icon(c, name, x, y, r * 1.08, fg, { k: o.k, fill: o.fill })
}

// ── 粒子 ─────────────────────────────────────────────────────────────

/** 四角星闪光 */
export function sparkle(c: C, x: number, y: number, r: number, color: string, a = 1, rot = 0): void {
  if (r <= 0 || a <= 0) return
  c.save()
  c.translate(x, y)
  c.rotate(rot)
  c.globalAlpha *= clamp(a)
  c.fillStyle = color
  c.beginPath()
  c.moveTo(0, -r)
  c.quadraticCurveTo(r * 0.12, -r * 0.12, r, 0)
  c.quadraticCurveTo(r * 0.12, r * 0.12, 0, r)
  c.quadraticCurveTo(-r * 0.12, r * 0.12, -r, 0)
  c.quadraticCurveTo(-r * 0.12, -r * 0.12, 0, -r)
  c.fill()
  c.restore()
}

/** 区域里随机闪烁的小星星 */
export function twinkles(c: C, seed: number, n: number, x: number, y: number, w: number, h: number, T: number, color: string, size: number): void {
  for (let i = 0; i < n; i++) {
    const px = x + hash(i, seed) * w
    const py = y + hash(i, seed + 1) * h
    const period = 0.9 + hash(i, seed + 2) * 1.4
    const f = fract(T / period + hash(i, seed + 3))
    const a = Math.pow(bell(f), 2)
    sparkle(c, px, py, size * (0.5 + hash(i, seed + 4) * 0.8) * (0.4 + 0.6 * a), color, a, f * 0.6)
  }
}

export type ConfettiO = {
  seed: number
  n: number
  /** 发射后经过的秒数 */
  t: number
  x: number
  y: number
  /** 发射方向（弧度，-π/2 朝上） */
  ang?: number
  spread?: number
  /** 初速度（像素/秒） */
  speed: number
  /** 重力（像素/秒²） */
  g: number
  colors: string[]
  size: number
  /** 空气阻力 */
  drag?: number
  /** rain：从 x..x+w 顶上飘落 */
  mode?: 'burst' | 'rain'
  w?: number
  life?: number
}

/** 彩纸：burst 从一点喷出（有阻力的抛体），rain 从顶部飘落；纸片翻转靠纵向缩放 */
export function confetti(c: C, o: ConfettiO): void {
  const R = rng(o.seed)
  const k = o.drag ?? 1.8
  const life = o.life ?? 3
  for (let i = 0; i < o.n; i++) {
    const r1 = R()
    const r2 = R()
    const r3 = R()
    const r4 = R()
    const r5 = R()
    const r6 = R()
    let t = o.t
    let px: number
    let py: number
    if (o.mode === 'rain') {
      t = o.t - r6 * life * 0.7
      if (t <= 0) continue
      px = o.x + r1 * (o.w ?? 0) + Math.sin(t * (1.4 + r2) + r3 * 6) * o.size * 2.2
      py = o.y + t * o.speed * (0.55 + 0.45 * r2)
    } else {
      t = o.t - r6 * 0.06
      if (t <= 0) continue
      const a = (o.ang ?? -Math.PI / 2) + (r1 - 0.5) * (o.spread ?? 1.2)
      const sp = o.speed * (0.35 + 0.65 * r2)
      const vx = Math.cos(a) * sp
      const vy = Math.sin(a) * sp
      const e = (1 - Math.exp(-k * t)) / k
      px = o.x + vx * e + Math.sin(t * 4 + i) * o.size * 0.5
      py = o.y + (o.g / k) * t + (vy - o.g / k) * e
    }
    const fade = clamp((life - t) / 0.5)
    if (fade <= 0) continue
    const rot = r3 * TAU + t * (r4 * 9 - 4.5)
    const flip = Math.cos(t * (7 + r5 * 7) + r1 * 6)
    const col = o.colors[Math.floor(r4 * o.colors.length) % o.colors.length]
    c.save()
    c.globalAlpha *= fade
    c.translate(px, py)
    c.rotate(rot)
    c.fillStyle = col
    const s = o.size * (0.6 + r5 * 0.7)
    if (r5 < 0.62) {
      c.scale(1, Math.max(0.08, Math.abs(flip)))
      c.fillRect(-s / 2, -s * 0.3, s, s * 0.6)
    } else if (r5 < 0.82) {
      c.scale(Math.max(0.1, Math.abs(flip)), 1)
      circle(c, 0, 0, s * 0.32)
      c.fill()
    } else {
      c.scale(1, Math.max(0.1, Math.abs(flip)))
      c.fillRect(-s * 0.9, -s * 0.12, s * 1.8, s * 0.24)
    }
    c.restore()
  }
}

export type FloatKind = 'heart' | 'bubble' | 'petal' | 'dot' | 'star' | 'snow' | 'note' | 'leaf' | 'spark'

/** 飘浮粒子：循环无缝（按时间取模），up 往上飘 / down 往下落 */
export function floaters(
  c: C,
  o: {
    seed: number
    n: number
    T: number
    x: number
    y: number
    w: number
    h: number
    kind: FloatKind
    colors: string[]
    size: number
    /** 每秒走完区域高度的几分之几 */
    speed: number
    dir?: 'up' | 'down'
    sway?: number
    a?: number
  }
): void {
  const base = c.globalAlpha
  for (let i = 0; i < o.n; i++) {
    const r1 = hash(i, o.seed)
    const r2 = hash(i, o.seed + 1)
    const r3 = hash(i, o.seed + 2)
    const r4 = hash(i, o.seed + 3)
    const f = fract(r1 + o.T * o.speed * (0.6 + 0.8 * r2))
    const py = o.dir === 'down' ? o.y + f * o.h : o.y + o.h - f * o.h
    const px = o.x + r3 * o.w + Math.sin(o.T * (0.8 + r4 * 1.2) + r1 * 9) * (o.sway ?? 1) * o.size * 1.6
    const s = o.size * (0.55 + r4 * 0.8)
    const a = (o.a ?? 1) * Math.min(1, bell(f) * 2.2)
    if (a <= 0.01) continue
    const col = o.colors[Math.floor(r2 * o.colors.length) % o.colors.length]
    c.globalAlpha = base * a
    const rot = Math.sin(o.T * (1 + r1) + r3 * 5) * 0.6
    switch (o.kind) {
      case 'heart':
        c.save()
        c.translate(px, py)
        c.rotate(rot * 0.5)
        heart(c, 0, 0, s)
        c.fillStyle = col
        c.fill()
        c.restore()
        break
      case 'bubble':
        circle(c, px, py, s * 0.5)
        c.strokeStyle = col
        c.lineWidth = Math.max(1, s * 0.06)
        c.stroke()
        dot(c, px - s * 0.17, py - s * 0.17, s * 0.09, 'rgba(255,255,255,0.8)')
        break
      case 'petal':
      case 'leaf':
        c.save()
        c.translate(px, py)
        c.rotate(rot * 2 + o.T * (r2 - 0.5) * 2)
        c.scale(1, 0.55 + 0.45 * Math.abs(Math.cos(o.T * 2 + r1 * 6)))
        c.beginPath()
        c.moveTo(0, -s * 0.5)
        c.quadraticCurveTo(s * 0.45, 0, 0, s * 0.5)
        c.quadraticCurveTo(-s * 0.45, 0, 0, -s * 0.5)
        c.fillStyle = col
        c.fill()
        c.restore()
        break
      case 'star':
        star(c, px, py, s * 0.5, s * 0.22, 5, -Math.PI / 2 + rot)
        c.fillStyle = col
        c.fill()
        break
      case 'spark':
        sparkle(c, px, py, s * 0.5, col, 1, rot)
        break
      case 'snow':
        glow(c, px, py, s * 0.5, col, 0.9)
        break
      case 'note':
        text(c, r1 > 0.5 ? '♪' : '♫', px, py, { size: s, weight: 400, color: col })
        break
      default:
        dot(c, px, py, s * 0.3, col)
    }
  }
  c.globalAlpha = base
}

// ── 杂项部件 ─────────────────────────────────────────────────────────

/** 条形码 */
export function barcode(c: C, x: number, y: number, w: number, h: number, seed: number, color: string): void {
  const R = rng(seed)
  const unit = w / 96
  let px = x
  c.fillStyle = color
  let bar = true
  while (px < x + w - unit) {
    const bw = unit * (1 + Math.floor(R() * (bar ? 3 : 2)))
    if (bar) c.fillRect(px, y, Math.min(bw, x + w - px), h)
    px += bw
    bar = !bar
  }
}

/** 示意二维码（定位角 + 随机模块，不是真码） */
export function qr(c: C, x: number, y: number, s: number, seed: number, color: string): void {
  const n = 21
  const m = s / n
  const R = rng(seed)
  c.fillStyle = color
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const inFinder = (i < 8 && j < 8) || (i > n - 9 && j < 8) || (i < 8 && j > n - 9)
      if (!inFinder && R() > 0.52) c.fillRect(x + i * m, y + j * m, m + 0.3, m + 0.3)
    }
  }
  // 定位角画成「环 + 中心块」（不能 clearRect：动效可能直接画在主画布上，会把底下的视频抠掉）
  const ring3 = (fx: number, fy: number): void => {
    c.fillRect(x + fx * m, y + fy * m, 7 * m, m)
    c.fillRect(x + fx * m, y + (fy + 6) * m, 7 * m, m)
    c.fillRect(x + fx * m, y + fy * m, m, 7 * m)
    c.fillRect(x + (fx + 6) * m, y + fy * m, m, 7 * m)
    c.fillRect(x + (fx + 2) * m, y + (fy + 2) * m, 3 * m, 3 * m)
  }
  ring3(0, 0)
  ring3(n - 7, 0)
  ring3(0, n - 7)
}

/** 圆角图片位（没选图时画占位） */
export function photo(c: C, path: string, x: number, y: number, w: number, h: number, r: number | number[] = 0, tone = 210): void {
  c.save()
  rr(c, x, y, w, h, r)
  c.clip()
  drawPhotoCover(c, x, y, w, h, tone, path.trim())
  c.restore()
}

/** 圆形图片位 */
export function photoCircle(c: C, path: string, cx: number, cy: number, r: number, tone = 210): void {
  c.save()
  circle(c, cx, cy, r)
  c.clip()
  drawPhotoCover(c, cx - r, cy - r, r * 2, r * 2, tone, path.trim())
  c.restore()
}

/** 胶囊标签：返回宽度 */
export function pill(
  c: C,
  s: string,
  x: number,
  y: number,
  o: { size: number; bg: string; color: string; weight?: number; fam?: Fam; padX?: number; h?: number; align?: 'left' | 'center' | 'right'; stroke?: string; r?: number; a?: number; ls?: number }
): number {
  const tw = measure(c, s, { size: o.size, weight: o.weight ?? 700, fam: o.fam, ls: o.ls })
  const padX = o.padX ?? o.size * 0.7
  const w = tw + padX * 2
  // 多行文案：每多一行底板加高一个行高（同 text 的 1.2 倍字号），圆角仍按单行高度算，不会胀成椭圆
  const h1 = o.h ?? o.size * 1.75
  const h = h1 + (splitLines(s).length - 1) * o.size * 1.2
  const x0 = o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x
  const prev = c.globalAlpha
  if (o.a !== undefined) c.globalAlpha = prev * clamp(o.a)
  fillRR(c, x0, y - h / 2, w, h, o.r ?? h1 / 2, o.bg)
  if (o.stroke) strokeRR(c, x0, y - h / 2, w, h, o.r ?? h1 / 2, o.stroke, Math.max(1, o.size * 0.08))
  text(c, s, x0 + w / 2, y + o.size * 0.03, { size: o.size, weight: o.weight ?? 700, fam: o.fam, color: o.color, ls: o.ls })
  c.globalAlpha = prev
  return w
}

/** 编号圆 */
export function numDot(c: C, n: number | string, x: number, y: number, r: number, bg: string, fg: string, fam: Fam = 'num'): void {
  dot(c, x, y, r, bg)
  text(c, String(n), x, y + r * 0.04, { size: r * 1.15, weight: 800, fam, color: fg })
}

/** 离屏画布（按 key 复用），给需要擦除 / 混合的局部效果用；画完 drawImage 回主画布 */
const layers = new Map<string, HTMLCanvasElement>()

export function layer(key: string, w: number, h: number): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null
  const W = Math.max(1, Math.ceil(w))
  const H = Math.max(1, Math.ceil(h))
  let cv = layers.get(key)
  if (!cv) {
    cv = document.createElement('canvas')
    if (layers.size > 24) {
      const first = layers.keys().next().value
      if (first) layers.delete(first)
    }
    layers.set(key, cv)
  }
  if (cv.width !== W || cv.height !== H) {
    cv.width = W
    cv.height = H
  }
  const ctx = cv.getContext('2d')
  if (!ctx) return null
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.clearRect(0, 0, W, H)
  return ctx
}
/**
 * 静态画面缓存成图案：paint 只在 key（参数 / 尺寸）变了时才重画一次，
 * 之后每帧用 `fillStyle = pattern; fillRect(...)` 贴回主画布（可以先 clip 做遮罩）。
 * 比「每帧重画离屏层再 drawImage」便宜得多，后者在 Chromium 里会周期性卡几百毫秒。
 * 图案原点在调用 fillRect 时的坐标原点：先 translate 到要贴的位置再 fillRect(0, 0, w, h)。
 */
const staticPats = new Map<string, { key: string; pat: CanvasPattern }>()
export function staticPattern(c: C, slot: string, key: string, w: number, h: number, paint: (g: CanvasRenderingContext2D) => void): CanvasPattern | null {
  const hit = staticPats.get(slot)
  if (hit && hit.key === key) return hit.pat
  if (typeof document === 'undefined') return null
  const cv = document.createElement('canvas')
  cv.width = Math.max(1, Math.ceil(w))
  cv.height = Math.max(1, Math.ceil(h))
  const g = cv.getContext('2d')
  if (!g) return null
  paint(g)
  const pat = c.createPattern(cv, 'no-repeat')
  if (!pat) return null
  if (staticPats.size > 32 && !staticPats.has(slot)) {
    const first = staticPats.keys().next().value
    if (first) staticPats.delete(first)
  }
  staticPats.set(slot, { key, pat })
  return pat
}

// ── 参数声明 ─────────────────────────────────────────────────────────

export const P = {
  text: (key: string, label: string, def: string): MotionParamDef => ({ key, label, type: 'text', group: 'text', default: def }),
  color: (key: string, label: string, def: string): MotionParamDef => ({ key, label, type: 'color', group: 'look', default: def }),
  accent: (def: string, label = '强调色'): MotionParamDef => ({ key: 'accent', label, type: 'color', group: 'look', default: def }),
  num: (key: string, label: string, def: number, min: number, max: number, step: number, unit?: string, group: 'look' | 'anim' | 'text' = 'look'): MotionParamDef => ({
    key,
    label,
    type: 'range',
    group,
    default: def,
    min,
    max,
    step,
    ...(unit ? { unit } : {})
  }),
  pick: (key: string, label: string, def: string, options: Array<[string, string]>): MotionParamDef => ({
    key,
    label,
    type: 'select',
    group: 'look',
    default: def,
    options: options.map(([value, name]) => ({ value, label: name }))
  }),
  flag: (key: string, label: string, def: boolean): MotionParamDef => ({ key, label, type: 'toggle', group: 'look', default: def }),
  image: (key: string, label: string): MotionParamDef => ({ key, label, type: 'image', group: 'image', default: '' })
}

// ── 定义一个动效 ─────────────────────────────────────────────────────

export type M = {
  c: C
  w: number
  h: number
  /** 短边 */
  S: number
  /** 短边的 1%：所有尺寸按它算 */
  u: number
  /** 竖屏（高 > 宽 × 1.08） */
  P: boolean
  /** 宽屏（宽 > 高 × 1.2） */
  L: boolean
  /** 入场时间轴上的秒（片段太短时已等比压缩） */
  T: number
  /** 真实经过的秒（循环动画用它，不受压缩影响） */
  t: number
  /** 片段秒数 */
  D: number
  /** 进度 0..1 */
  p: number
  /** 出场进度 0..1（最后一小段才从 0 走到 1） */
  X: number
  /** 局部进度：从 start 秒开始、经过 dur 秒，套缓动 */
  k: (start: number, dur: number, ease?: Ease) => number
  /** 0..1 循环（period 秒一圈，用真实时间） */
  loop: (period: number) => number
  v: MotionValues
  s: (key: string, fallback?: string) => string
  n: (key: string, fallback?: number) => number
  b: (key: string, fallback?: boolean) => boolean
  col: (key: string, fallback?: string) => string
  /** 设这一层的不透明度（已乘上整体淡出） */
  alpha: (a: number) => void
  /** 整体不透明度（入场 / 淡出之后的基准） */
  A: number
}

export type MotionSpec = {
  id: string
  name: string
  cat: MotionCategory
  /** 默认时长（秒，按 30fps 换算成帧） */
  sec?: number
  note: string
  params?: MotionParamDef[]
  /** 入场到「完整画面」需要的秒数（片段比 build + 出场还短时整条时间轴等比压缩） */
  build?: number
  /** 出场时长（秒） */
  exit?: number
  /** 'fade'（默认）整体淡出；'self' 动效自己用 m.X 处理 */
  exitMode?: 'fade' | 'self'
  draw: (m: M) => void
}

function readStr(v: MotionValues, key: string, fallback = ''): string {
  const x = v[key]
  return typeof x === 'string' ? x : typeof x === 'number' ? String(x) : fallback
}

function readNum(v: MotionValues, key: string, fallback = 0): number {
  const x: MotionParamValue | undefined = v[key]
  if (typeof x === 'number' && Number.isFinite(x)) return x
  if (typeof x === 'string' && x.trim() && Number.isFinite(Number(x))) return Number(x)
  return fallback
}

/**
 * 外层通用控制占用的参数名（motionParams 的 PLACE_PARAMS / 速度 / 淡入淡出 / 主色染字 / 整体旋转）。
 * 动效自己的参数用了这些名字会被外层那一份顶掉（读到的是缩放 1、位移 0 之类），必须换名。
 */
export const RESERVED_PARAM_KEYS = new Set(['intensity', 'scale', 'x', 'y', 'rotate', 'speed', 'fadeIn', 'fadeOut', 'offset', 'follow', 'pose', 'color', 'tint', 'brightness'])

/** 把一份 MotionSpec 包成 MotionAssetDef（面板 / 时间线 / 导出 / AI 都按普通内置动效认它） */
export function motion(spec: MotionSpec): MotionAssetDef {
  const sec = spec.sec ?? 5
  const durationFrames = Math.round(sec * 30)
  const params = spec.params ?? []
  const clash = params.filter((item) => RESERVED_PARAM_KEYS.has(item.key)).map((item) => item.key)
  if (clash.length) console.warn(`[motionLib] ${spec.id} 的参数名和外层通用控制重名：${clash.join(', ')}`)
  const defaults: MotionValues = Object.fromEntries(params.map((item) => [item.key, item.default]))
  return {
    id: spec.id,
    name: spec.name,
    category: spec.cat,
    durationFrames,
    ownsText: true,
    ownParams: params,
    note: spec.note,
    draw: (c, p, w, h, values) => {
      const v: MotionValues = { ...defaults, ...(values ?? {}) }
      const clip = readNum(v, '__clipSec', 0)
      const D = clip > 0 ? clip : sec
      const t = clamp(p) * D
      const exitSec = Math.min(spec.exit ?? 0.45, D * 0.22)
      const build = spec.build ?? 1.6
      const room = Math.max(0.25, D - exitSec - 0.2)
      const squeeze = room < build ? room / build : 1
      const T = t / squeeze
      const X = E.io2(seg(t, D - exitSec, D))
      const S = Math.min(w, h)
      const A0 = c.globalAlpha
      const A = spec.exitMode === 'self' ? A0 : A0 * (1 - X)
      if (A <= 0.002) return
      const m: M = {
        c,
        w,
        h,
        S,
        u: S / 100,
        P: h > w * 1.08,
        L: w > h * 1.2,
        T,
        t,
        D,
        p,
        X,
        k: (start, dur, ease = E.out3) => ease(clamp((T - start) / Math.max(1e-4, dur))),
        loop: (period) => fract(t / Math.max(1e-4, period)),
        v,
        s: (key, fallback = '') => readStr(v, key, fallback),
        n: (key, fallback = 0) => readNum(v, key, fallback),
        b: (key, fallback = false) => {
          const x = v[key]
          return typeof x === 'boolean' ? x : fallback
        },
        col: (key, fallback = '#FFFFFF') => {
          const x = readStr(v, key).trim()
          return x || fallback
        },
        alpha: (a) => {
          c.globalAlpha = A * clamp(a)
        },
        A
      }
      c.save()
      c.globalAlpha = A
      try {
        spec.draw(m)
      } finally {
        c.restore()
      }
    }
  }
}

// ── 版式与动作小工具（题材动效共用）────────────────────────────────

export type Zone = {
  /** 左右安全边 */
  L: number
  R: number
  /** 安全宽度 */
  W: number
  cx: number
  /** 顶部标题 / 眉题 */
  top: number
  /** 大标题 */
  title: number
  /** 画面中部 */
  mid: number
  /** 人物条 / 下三分之一（竖屏在字幕区上方） */
  low: number
  /** 底部（竖屏是平台文案区上沿，慎用） */
  bottom: number
}

/**
 * 版式锚点。竖屏避开顶部状态栏（< 0.115）、右侧按钮列（> 0.83 且在中下部）、
 * 字幕区（0.68–0.78）和底部文案区（> 0.8）；横屏按电视安全框留 6% 边。
 */
export function zone(m: M): Zone {
  const { w, h } = m
  if (m.P) return { L: w * 0.06, R: w * 0.94, W: w * 0.88, cx: w / 2, top: h * 0.15, title: h * 0.235, mid: h * 0.47, low: h * 0.6, bottom: h * 0.78 }
  return { L: w * 0.06, R: w * 0.94, W: w * 0.88, cx: w / 2, top: h * 0.12, title: h * 0.22, mid: h * 0.5, low: h * 0.8, bottom: h * 0.88 }
}

/** 冲击震动：t0 起 dur 秒内衰减的抖动位移 */
export function shakeAt(T: number, t0: number, amp: number, dur = 0.35): [number, number] {
  const k = (T - t0) / dur
  if (k < 0 || k > 1) return [0, 0]
  const a = amp * (1 - k) * (1 - k)
  return [Math.sin(T * 91) * a, Math.cos(T * 73) * a]
}

/** 矩形裁切（自带 save；用完 c.restore()） */
export function clipRect(c: C, x: number, y: number, w: number, h: number): void {
  c.save()
  c.beginPath()
  c.rect(x, y, w, h)
  c.clip()
}

/** 压在视频上的字默认投影 */
export const HALO = 'rgba(0,0,0,0.55)'

/** 手绘感的圈（不闭合、起笔落笔错开，按 k 画出来） */
export function scribbleRing(c: C, cx: number, cy: number, rx: number, ry: number, k: number, color: string, lw: number, seed = 1): void {
  if (k <= 0) return
  const pts: Pt[] = []
  const turns = 1.12
  const n = 64
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const a = -Math.PI * 0.62 + t * TAU * turns
    const wob = 1 + (hash(i, seed) - 0.5) * 0.035 + t * 0.05
    pts.push([cx + Math.cos(a) * rx * wob, cy + Math.sin(a) * ry * wob])
  }
  polyline(c, pts, k, color, lw, true)
}

/** 手绘箭头：二次曲线 + 两笔箭头 */
export function scribbleArrow(c: C, x0: number, y0: number, x1: number, y1: number, bend: number, k: number, color: string, lw: number): void {
  if (k <= 0) return
  const mx = (x0 + x1) / 2 - (y1 - y0) * bend
  const my = (y0 + y1) / 2 + (x1 - x0) * bend
  const pts = quadPts(x0, y0, mx, my, x1, y1, 30)
  const tip = polyline(c, pts, clamp(k * 1.25), color, lw)
  const kh = clamp(k * 5 - 4)
  if (kh > 0) {
    const prev = pts[pts.length - 3]
    const ang = Math.atan2(y1 - prev[1], x1 - prev[0])
    const hl = lw * 4.2 * kh
    polyline(c, [[tip[0] - Math.cos(ang - 0.5) * hl, tip[1] - Math.sin(ang - 0.5) * hl], tip, [tip[0] - Math.cos(ang + 0.5) * hl, tip[1] - Math.sin(ang + 0.5) * hl]], 1, color, lw)
  }
}

/** 把带 `**重点**` 的文案拆成逐字数组 + 每个字是不是重点 */
export function richChars(s: string): { str: string; list: string[]; hi: boolean[] } {
  const list: string[] = []
  const hi: boolean[] = []
  for (const p of richParts(s)) {
    for (const ch of Array.from(p.t)) {
      list.push(ch)
      hi.push(p.hi)
    }
  }
  return { str: list.join(''), list, hi }
}

/** 闪烁光标是否可见（真实时间，0.5 秒一亮一灭） */
export const blink = (t: number, period = 1): boolean => fract(t / period) < 0.55

/** 带前后缀的数字文案按进度 k 滚动：「¥36,500」「3.2万」「+128%」都保留原样式 */
export function countUp(raw: string, k: number): string {
  const mm = raw.match(/^(.*?)(-?\d[\d,]*(?:\.\d+)?)(.*)$/)
  if (!mm) return raw
  const num = Number(mm[2].replace(/,/g, ''))
  if (!Number.isFinite(num)) return raw
  return `${mm[1]}${fmtNum(num * clamp(k), { dec: decimalsOf(mm[2]), sep: mm[2].includes(',') })}${mm[3]}`
}

type RichLine = { chars: string[]; his: boolean[] }

/** 带 `**重点**` 的段落按字折行（中文逐字断，带行首禁则），保留每个字的重点标记 */
function richWrap(c: C, s: string, o: TO & { maxW: number }): RichLine[] {
  const { list, hi } = richChars(s)
  setFont(c, o.size, o.weight, o.fam, o.italic)
  const out: RichLine[] = []
  let cur: RichLine = { chars: [], his: [] }
  let w = 0
  for (let i = 0; i < list.length; i++) {
    const ch = list[i]
    if (ch === '\n') {
      out.push(cur)
      cur = { chars: [], his: [] }
      w = 0
      continue
    }
    const cw = c.measureText(ch).width
    if (w + cw > o.maxW && cur.chars.length && !NO_START.includes(ch)) {
      out.push(cur)
      cur = { chars: [], his: [] }
      w = 0
    }
    cur.chars.push(ch)
    cur.his.push(hi[i])
    w += cw
  }
  if (cur.chars.length) out.push(cur)
  return out
}

export function richLineCount(c: C, s: string, o: TO & { maxW: number }): number {
  return Math.max(1, richWrap(c, s, o).length)
}

export type RichParaO = ParaO & {
  /** 重点字颜色 */
  hi: string
  /** 重点字下面画线的颜色（不给不画） */
  under?: string
  /** 下划线画出来的进度 */
  underK?: number
  /** 重点字背后的底色（不给不画） */
  mark?: string
  markK?: number
}

/** 多行、带重点词的段落：y 是第一行中线，返回占用高度 */
export function richPara(c: C, s: string, x: number, y: number, o: RichParaO): number {
  let lines = richWrap(c, s, o)
  if (o.lines && lines.length > o.lines) lines = lines.slice(0, o.lines)
  const lh = o.size * (o.lh ?? 1.5)
  const n = lines.length
  const align = o.align ?? 'left'
  lines.forEach((ln, li) => {
    let a = o.a ?? 1
    let dy = 0
    if (o.reveal !== undefined) {
      const k = clamp(o.reveal * (n + 0.8) - li)
      a *= k
      dy = (1 - E.out3(k)) * o.size * 0.6
    }
    if (a <= 0.002) return
    setFont(c, o.size, o.weight, o.fam, o.italic)
    const widths = ln.chars.map((ch) => c.measureText(ch).width)
    const total = widths.reduce((p, q) => p + q, 0)
    let px = align === 'center' ? x - total / 2 : align === 'right' || align === 'end' ? x - total : x
    const ly = y + li * lh + dy
    let i = 0
    while (i < ln.chars.length) {
      let j = i
      while (j < ln.chars.length && ln.his[j] === ln.his[i]) j++
      const run = ln.chars.slice(i, j).join('')
      const rw = widths.slice(i, j).reduce((p, q) => p + q, 0)
      const isHi = ln.his[i]
      if (isHi && o.mark && (o.markK ?? 1) > 0) {
        const prev = c.globalAlpha
        c.globalAlpha = prev * a
        fillRR(c, px - o.size * 0.08, ly - o.size * 0.56, (rw + o.size * 0.16) * clamp(o.markK ?? 1), o.size * 1.12, o.size * 0.14, o.mark)
        c.globalAlpha = prev
      }
      text(c, run, px, ly, { ...o, maxW: undefined, align: 'left', color: isHi ? o.hi : o.color, a })
      if (isHi && o.under && (o.underK ?? 1) > 0) {
        const prev = c.globalAlpha
        c.globalAlpha = prev * a
        line(c, px, ly + o.size * 0.62, px + rw * clamp(o.underK ?? 1), ly + o.size * 0.62, o.under, Math.max(1, o.size * 0.09))
        c.globalAlpha = prev
      }
      px += rw
      i = j
    }
  })
  return n * lh
}

/**
 * 沿圆弧排字（印章外圈字），a0 → a1 顺时针，字头朝外。
 * 有意保持单行：字沿着章的外圈排，换行没有第二条弧可放，换行符按空格占位（和原来 canvas 把 \n 画成空格一致）
 */
export function arcText(c: C, s: string, cx: number, cy: number, r: number, a0: number, a1: number, o: TO): void {
  const list = Array.from(s.replace(/\r\n?|\n/g, ' '))
  const n = list.length
  if (!n) return
  setFont(c, o.size, o.weight, o.fam, o.italic)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillStyle = o.color ?? '#FFFFFF'
  const prev = c.globalAlpha
  if (o.a !== undefined) c.globalAlpha = prev * clamp(o.a)
  list.forEach((ch, i) => {
    const a = n === 1 ? (a0 + a1) / 2 : lerp(a0, a1, i / (n - 1))
    c.save()
    c.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r)
    c.rotate(a + Math.PI / 2)
    c.fillText(ch, 0, 0)
    c.restore()
  })
  c.globalAlpha = prev
}

/** 纸张底（米白渐变 + 细微纸纹 + 投影），法律 / 学习 / 历史类卡片用 */
export function paper(c: C, x: number, y: number, w: number, h: number, r: number, o: { tone?: [string, string]; seed?: number; shadow?: boolean } = {}): void {
  if (o.shadow !== false) shadow(c, 'rgba(0,0,0,0.35)', Math.min(w, h) * 0.08, Math.min(w, h) * 0.02)
  fillRR(c, x, y, w, h, r, lin(c, x, y, x, y + h, o.tone ?? ['#FBF8F1', '#F0E9DA']))
  noShadow(c)
  const R = rng(o.seed ?? 5)
  c.save()
  rr(c, x, y, w, h, r)
  c.clip()
  c.fillStyle = 'rgba(120,96,60,0.05)'
  for (let i = 0; i < 40; i++) c.fillRect(x + R() * w, y + R() * h, w * (0.05 + R() * 0.2), Math.max(1, h * 0.003))
  c.restore()
}
