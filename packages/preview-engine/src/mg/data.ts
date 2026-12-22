/**
 * 数据可视化：比例尺（linear / band / point + d3 刻度算法与 nice）、阈值 / 连续色、饼 / 环几何（padAngle 等宽缝 +
 * 精确相切圆角）、圆角柱、堆叠、单调曲线，以及带入场动画的图表 drawChart 与数据贴纸（进度环 / 条 / 转圈、仪表盘、
 * 条形仪表、KPI 大数字、迷你折线）。
 *
 * 为什么：口播里「数据标注」是核心用法：柱子从基线长出来、折线画出来、饼图从 12 点扫开，数字用 万 / 亿。
 * 动画遵循「相位模型」：坐标轴 / 网格在入场前 25 % 画出，图形在 25–100 %，逐项错开；数值标签在单项 ≥ 0.85 时弹出；
 * 数据值本身从不循环动画（诚实原则）。
 *
 * 决策：
 * - 角度用时钟约定（0 = 12 点、顺时针，DSL 用度，这里内部弧度）；canvas 角 = a − π/2。
 * - 刻度 = d3 tickSpec 精确移植：p < 0 时用「整数 / 倒数」形式，ticks(0,1,5) 得到 0.6 而不是 0.6000000000000001。
 * - 数字一律走 format.ts 的 formatNumber（默认中文 万 / 亿）；坐标轴整轴一个单位，标签不带单位，另写「单位：万」。
 * - 饼图默认按数据顺序（不排序，讲故事顺序）；环图默认 inner 0.6R、padAngle 0.7°、圆角 0.1·(R − r)。
 * - 柱子入场默认 easeOutCubic（D = enter.dur，默认 1 s），折线 easeInOutCubic，饼图 easeOutQuart。
 * - 纯函数：同样输入同样像素；stagger 的 hash 顺序只用 random.ts rand(seed, i)。
 *
 * 来源：99d-particles-fx-data「data.ts」；d3-array ticks / d3-scale / d3-shape arc·pie·monotoneX（17）、echarts 饼图标签与
 * 动画（18）、grafana 阈值 / 仪表 / stat（29）、MPAndroidChart 两相位动画（29）、Material 转圈（24）。
 */

import type { Box, PathData, Pt, SubPath } from './types'
import { formatNumber, countText, type NumberFormat } from './format'
import { darken, lighten, mixColor, parseColor, rotateHue, sampleStops, withAlpha } from './color'
import { clamp01, easeFn, type EaseFn, type EaseSpec } from './ease'
import { rand } from './random'

type Sink = CanvasRenderingContext2D | Path2D

const TAU = Math.PI * 2
const rad = (deg: number): number => (deg * Math.PI) / 180
const num = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : d)
const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v)
const lerp = (a: number, b: number, u: number): number => a + (b - a) * u
const easeOutCubic: EaseFn = (p) => 1 - Math.pow(1 - p, 3)
const easeInOutCubic: EaseFn = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2)
const easeOutQuart: EaseFn = (p) => 1 - Math.pow(1 - p, 4)
const easeOutBack = (p: number, s = 1.70158): number => 1 + (s + 1) * Math.pow(p - 1, 3) + s * Math.pow(p - 1, 2)
/** 时钟角 → 点 */
const polar = (cx: number, cy: number, r: number, a: number): Pt => ({ x: cx + r * Math.sin(a), y: cy - r * Math.cos(a) })
/** 没写 ease 时用本模块的默认（easeFn(undefined) 会返回 smoothstep，不是 fallback） */
const easeOr = (spec: unknown, fb: EaseFn): EaseFn => (spec === undefined || spec === null ? fb : easeFn(spec, fb))

/**
 * 计数文字：终值带 万 / 亿 时整个补间固定用同一单位和同样小数位（3.6万：0.0万 → 3.6万，宽度不跳）；
 * 其余交给 format.ts countText（小数位固定为两端最大值）。
 */
function countLabel(from: number, to: number, e: number, fmt: NumberFormat): string {
  if ((fmt.mode ?? 'auto') === 'auto' && fmt.decimals === undefined) {
    const m = /([\d.]+)(万亿|亿|万)/.exec(formatNumber(to, fmt))
    if (m && m[2] !== '万亿') {
      const decimals = (m[1].split('.')[1] ?? '').length
      return formatNumber(lerp(from, to, e), { ...fmt, mode: m[2] === '亿' ? 'yi' : 'wan', decimals, trim: false })
    }
  }
  return countText(from, to, e, fmt)
}

// ── 刻度（d3 tickSpec 精确移植）────────────────────────────────────────

const E10 = Math.sqrt(50)
const E5 = Math.sqrt(10)
const E2 = Math.sqrt(2)

function tickSpec(start: number, stop: number, count: number): [number, number, number] {
  const step = (stop - start) / Math.max(0, count)
  const power = Math.floor(Math.log10(step))
  const error = step / Math.pow(10, power)
  const factor = error >= E10 ? 10 : error >= E5 ? 5 : error >= E2 ? 2 : 1
  let i1: number
  let i2: number
  let inc: number
  if (power < 0) {
    inc = Math.pow(10, -power) / factor
    i1 = Math.round(start * inc)
    i2 = Math.round(stop * inc)
    if (i1 / inc < start) ++i1
    if (i2 / inc > stop) --i2
    inc = -inc
  } else {
    inc = Math.pow(10, power) * factor
    i1 = Math.round(start / inc)
    i2 = Math.round(stop / inc)
    if (i1 * inc < start) ++i1
    if (i2 * inc > stop) --i2
  }
  if (i2 < i1 && count >= 0.5 && count < 2) return tickSpec(start, stop, count * 2)
  return [i1, i2, inc]
}

/** d3 ticks：[start, stop] 内约 count 个「好看」的刻度（无浮点噪声） */
export function ticks(start: number, stop: number, count = 5): number[] {
  if (!(count > 0) || !Number.isFinite(start) || !Number.isFinite(stop)) return []
  if (start === stop) return [start]
  const reverse = stop < start
  const [i1, i2, inc] = reverse ? tickSpec(stop, start, count) : tickSpec(start, stop, count)
  if (!(i2 >= i1)) return []
  const n = i2 - i1 + 1
  const out = new Array<number>(n)
  for (let i = 0; i < n; i += 1) {
    const j = reverse ? i2 - i : i1 + i
    out[i] = inc < 0 ? j / -inc : j * inc
  }
  return out
}

/** d3 tickIncrement：步长 ≥ 1 时为正数步长，< 1 时为负的倒数（−5 表示 0.2） */
export function tickIncrement(a: number, b: number, count = 5): number {
  return tickSpec(a, b, count)[2]
}

/** 真实步长（带方向） */
export function tickStep(a: number, b: number, count = 5): number {
  const reverse = b < a
  const inc = reverse ? tickIncrement(b, a, count) : tickIncrement(a, b, count)
  return (reverse ? -1 : 1) * (inc < 0 ? 1 / -inc : inc)
}

/** d3 nice：把定义域扩到刻度整数倍（≤ 10 次迭代） */
export function niceDomain(a: number, b: number, count = 5): [number, number] {
  let start = a
  let stop = b
  const rev = stop < start
  if (rev) [start, stop] = [stop, start]
  let prestep: number | undefined
  for (let it = 0; it < 10; it += 1) {
    const step = tickIncrement(start, stop, count)
    if (step === prestep) break
    if (step > 0) {
      start = Math.floor(start / step) * step
      stop = Math.ceil(stop / step) * step
    } else if (step < 0) {
      start = Math.ceil(start * step) / step
      stop = Math.floor(stop * step) / step
    } else break
    prestep = step
  }
  return rev ? [stop, start] : [start, stop]
}

// ── 比例尺 ─────────────────────────────────────────────────────────

export interface LinearScale {
  (v: number): number
  domain: [number, number]
  range: [number, number]
  invert(px: number): number
  ticks(count?: number): number[]
  /** 刻度标签格式器（按步长定小数位；万 / 亿单位规则见 axisFormat） */
  tickFormat(count?: number, fmt?: NumberFormat): (v: number) => string
  nice(count?: number): LinearScale
}

export interface LinearScaleOptions {
  domain?: [number, number]
  range?: [number, number]
  /** true = nice(5)，数字 = nice(count) */
  nice?: boolean | number
  clamp?: boolean
  /** 定义域扩到包含 0（柱状图必须） */
  zero?: boolean
  /** 最大值上方留白比例（Chart.js grace，视频默认 0.05） */
  grace?: number
}

/** 线性比例尺 f(v) = r0 + (v − a)/(b − a)·(r1 − r0)；a == b 时 ±10 %（为 0 时 ±1，grafana 规则） */
export function scaleLinear(o: LinearScaleOptions = {}): LinearScale {
  let [a, b] = o.domain ?? [0, 1]
  a = num(a, 0)
  b = num(b, 1)
  if (o.zero) {
    a = Math.min(a, 0)
    b = Math.max(b, 0)
  }
  if (a === b) {
    const d = a === 0 ? 1 : Math.abs(a) * 0.1
    a -= d
    b += d
  }
  const g = num(o.grace, 0)
  if (g > 0) {
    if (b > 0) b += (b - a) * g
    else if (a < 0) a -= (b - a) * g
  }
  if (o.nice) [a, b] = niceDomain(a, b, typeof o.nice === 'number' ? o.nice : 5)
  const [r0, r1] = o.range ?? [0, 1]
  const doClamp = !!o.clamp
  const f = ((v: number): number => {
    let t = (v - a) / (b - a)
    if (doClamp) t = clamp01(t)
    return r0 + t * (r1 - r0)
  }) as LinearScale
  f.domain = [a, b]
  f.range = [r0, r1]
  f.invert = (px) => a + ((px - r0) / (r1 - r0 || 1)) * (b - a)
  f.ticks = (count = 5) => ticks(a, b, count)
  f.tickFormat = (count = 5, fmt = {}) => axisFormat(Math.max(Math.abs(a), Math.abs(b)), tickStep(a, b, count), fmt).format
  f.nice = (count = 5) => scaleLinear({ ...o, domain: [a, b], grace: 0, zero: false, nice: count })
  return f
}

export interface BandScale {
  (key: string): number
  domain: string[]
  range: [number, number]
  bandwidth: number
  step: number
  index(key: string): number
}

/** 分类带比例尺（柱状图）：step = L/max(1, n − pIn + 2·pOut)，bandwidth = step·(1 − pIn) */
export function scaleBand(o: { domain: string[]; range?: [number, number]; paddingInner?: number; paddingOuter?: number; align?: number }): BandScale {
  const domain = [...(o.domain ?? [])]
  const n = domain.length
  const [r0, r1] = o.range ?? [0, 1]
  const reverse = r1 < r0
  let start = reverse ? r1 : r0
  const stop = reverse ? r0 : r1
  const pIn = clamp01(num(o.paddingInner, 0.28))
  const pOut = Math.max(0, num(o.paddingOuter, 0.14))
  const align = clamp01(num(o.align, 0.5))
  const step = (stop - start) / Math.max(1, n - pIn + pOut * 2)
  start += (stop - start - step * (n - pIn)) * align
  const values = domain.map((_, i) => start + step * i)
  if (reverse) values.reverse()
  const idx = new Map(domain.map((k, i) => [k, i]))
  const f = ((key: string): number => {
    const i = idx.get(key)
    return i === undefined ? NaN : values[i]
  }) as BandScale
  f.domain = domain
  f.range = [r0, r1]
  f.step = step
  f.bandwidth = step * (1 - pIn)
  f.index = (key) => idx.get(key) ?? -1
  return f
}

/** 点比例尺（折线的分类 x）= paddingInner 1 的带比例尺，padding = 两端留白（step 的倍数） */
export function scalePoint(o: { domain: string[]; range?: [number, number]; padding?: number; align?: number }): BandScale {
  return scaleBand({ domain: o.domain, range: o.range, paddingInner: 1, paddingOuter: num(o.padding, 0), align: o.align })
}

/**
 * 坐标轴数字：整轴一个单位（由 max|domain| 决定），标签不带单位，unit 用于「单位：万」标题。
 * 精度（d3-format）：普通 max(0, −exp10(step))；万 / 亿 max(0, unitExp − exp10(step))；pct 按 ×100 后的步长。
 */
export function axisFormat(maxAbs: number, step: number, fmt: NumberFormat = {}): { unit: string; format: (v: number) => string } {
  const mode = fmt.mode ?? 'auto'
  const e = Math.floor(Math.log10(Math.abs(step) || 1))
  const pre = fmt.prefix ?? ''
  if (mode === 'pct') {
    const decimals = Math.max(0, -e - 2)
    return { unit: '', format: (v) => formatNumber(v, { mode: 'pct', decimals, trim: false, prefix: pre }) }
  }
  if (mode === 'si') {
    const decimals = Math.max(0, (maxAbs >= 1e12 ? 12 : maxAbs >= 1e9 ? 9 : maxAbs >= 1e6 ? 6 : maxAbs >= 1e3 ? 3 : 0) - e)
    return { unit: '', format: (v) => formatNumber(v, { mode: 'si', decimals, trim: false, prefix: pre }) }
  }
  const threshold = num(fmt.unitThreshold, 1e4)
  let ue = 0
  if (mode === 'yi') ue = 8
  else if (mode === 'wan') ue = 4
  else if (mode === 'auto' && maxAbs >= threshold) ue = maxAbs >= 1e12 ? 12 : maxAbs >= 1e8 ? 8 : maxAbs >= 1e4 ? 4 : 0
  const decimals = Math.max(0, ue - e)
  if (ue > 0) {
    const div = Math.pow(10, ue)
    const unit = ue === 12 ? '万亿' : ue === 8 ? '亿' : '万'
    return { unit, format: (v) => formatNumber(v / div, { mode: 'plain', decimals: Math.min(decimals, 6), trim: false, prefix: pre }) }
  }
  return { unit: '', format: (v) => formatNumber(v, { mode: 'full', decimals: Math.min(Math.max(0, -e), 8), trim: false, prefix: pre }) }
}

// ── 颜色：分类色板 / 阈值 / 连续色 / 涨跌 ─────────────────────────────────

export const CATEGORICAL: Record<string, string[]> = {
  tableau10: ['#4E79A7', '#F28E2B', '#E15759', '#76B7B2', '#59A14F', '#EDC948', '#B07AA1', '#FF9DA7', '#9C755F', '#BAB0AC'],
  echarts: ['#5070dd', '#b6d634', '#505372', '#ff994d', '#0ca8df', '#ffd10a', '#fb628b', '#785db0', '#3fbe95'],
  grafana: ['#73BF69', '#F2CC0C', '#8AB8FF', '#FF780A', '#F2495C', '#5794F2', '#B877D9', '#705DA0', '#37872D', '#FADE2A'],
  vivid: ['#FF4D6D', '#FFB703', '#2EC4B6', '#3A86FF', '#8338EC', '#FB5607', '#06D6A0', '#EF476F']
}

/** 连续色方案（piecewise-linear，OKLab 插值） */
export const SCHEMES: Record<string, string[]> = {
  GrYlRd: ['#73BF69', '#FADE2A', '#F2495C'],
  RdYlGr: ['#F2495C', '#FADE2A', '#73BF69'],
  BlYlRd: ['#5794F2', '#FADE2A', '#F2495C'],
  YlRd: ['#FADE2A', '#F2495C'],
  BlPu: ['#5794F2', '#B877D9'],
  YlBl: ['#FADE2A', '#5794F2'],
  Blues: ['#DEEBF7', '#9ECAE1', '#3182BD'],
  Reds: ['#FEE0D2', '#FC9272', '#DE2D26'],
  Greens: ['#E5F5E0', '#A1D99B', '#31A354'],
  Purples: ['#EFEDF5', '#BCBDDC', '#756BB1'],
  Viridis: ['#440154', '#3B528B', '#21918C', '#5EC962', '#FDE725'],
  Magma: ['#000004', '#51127C', '#B73779', '#FC8961', '#FCFDBF'],
  Plasma: ['#0D0887', '#7E03A8', '#CC4778', '#F89540', '#F0F921'],
  Inferno: ['#000004', '#57106E', '#BC3754', '#F98E09', '#FCFFA4'],
  Cividis: ['#00224E', '#434E6C', '#7D7C78', '#BCAF6F', '#FEE838']
}

export interface ThresholdStep {
  v?: number
  value?: number
  color: string
}
export interface ThresholdSpec {
  mode?: 'absolute' | 'percentage'
  steps: ThresholdStep[]
}

export interface ColorForOptions {
  min?: number
  max?: number
  thresholds?: ThresholdSpec | ThresholdStep[]
  /** 'fixed' | 'thresholds' | 'continuous:<方案>' | 'gradient2' */
  colorMode?: string
  /** fixed / gradient2 第一色 */
  color?: string
  /** gradient2 第二色 */
  color2?: string
}

const stepV = (s: ThresholdStep): number => num(s.v ?? s.value, -Infinity)

/** 值 → 颜色（grafana 阈值模型 + 连续方案）；默认 min 0、max 100 */
export function colorFor(value: number, o: ColorForOptions = {}): string {
  const min = num(o.min, 0)
  const max = num(o.max, 100)
  const pct = max > min ? clamp01((value - min) / (max - min)) : 0
  const mode = o.colorMode ?? (o.thresholds ? 'thresholds' : 'fixed')
  if (mode.startsWith('continuous')) {
    const name = mode.split(':')[1] ?? 'GrYlRd'
    const cols = SCHEMES[name] ?? SCHEMES.GrYlRd
    return sampleStops(cols.map((color, i) => ({ at: i / Math.max(1, cols.length - 1), color })), pct, 'oklab')
  }
  if (mode === 'gradient2') return mixColor(o.color ?? '#5794F2', o.color2 ?? '#F2495C', pct, 'oklab')
  if (mode === 'thresholds' && o.thresholds) {
    const spec: ThresholdSpec = Array.isArray(o.thresholds) ? { steps: o.thresholds } : o.thresholds
    const steps = [...(spec.steps ?? [])].sort((a, b) => stepV(a) - stepV(b))
    const x = spec.mode === 'percentage' ? 100 * pct : value
    let col = steps[0]?.color ?? o.color ?? '#73BF69'
    for (const s of steps) if (x >= stepV(s)) col = s.color
    return col
  }
  return o.color ?? CATEGORICAL.tableau10[0]
}

/** 涨跌色：zh（默认，A 股习惯）涨红跌绿；intl 涨绿跌红；invert 翻转 */
export function trendColor(delta: number, o: { locale?: 'zh' | 'intl'; invert?: boolean } = {}): string {
  const zh = (o.locale ?? 'zh') === 'zh'
  let up = delta >= 0
  if (o.invert) up = !up
  return zh ? (up ? '#e5484d' : '#30a46c') : up ? '#73BF69' : '#F2495C'
}

/** 彩色底上的字色：亮度 (299R + 587G + 114B)/1000 > 180 → 深字 */
export function textOnFill(fill: string): string {
  const c = parseColor(fill)
  if (!c) return '#F7F8FA'
  const y = (299 * c.r + 587 * c.g + 114 * c.b) * 255 / 1000
  return y > 180 ? '#202226' : '#F7F8FA'
}

function paletteOf(p: unknown): string[] {
  if (Array.isArray(p) && p.length && p.every((c) => typeof c === 'string')) return p as string[]
  if (typeof p === 'string' && CATEGORICAL[p]) return CATEGORICAL[p]
  return CATEGORICAL.tableau10
}

// ── 饼 / 环几何 ──────────────────────────────────────────────────────

export interface PieArc {
  /** 原数组下标 */
  i: number
  /** 绘制顺序（排序后） */
  rank: number
  value: number
  /** 时钟弧度（含 pad） */
  a0: number
  a1: number
  /** 每片 pad（弧度），交给 arcSector 的 padAngle */
  pad: number
}

/**
 * d3 pie：k = (da − n·pa)/Σv；片 i 占 [a0, a0 + v_i·k] + pad。全 0 → 等分；负值当 0。
 * startAngle / sweep / padAngle / minAngle 用度（时钟约定），输出弧度。sort：false（默认，数据顺序）| true/'desc' | 'asc'。
 */
export function pieArcs(
  values: number[],
  o: { startAngle?: number; sweep?: number; padAngle?: number; sort?: boolean | 'asc' | 'desc'; minAngle?: number } = {}
): PieArc[] {
  const n = values.length
  if (!n) return []
  const v = values.map((x) => (Number.isFinite(x) && x > 0 ? x : 0))
  let sum = v.reduce((s, x) => s + x, 0)
  const w = sum > 0 ? v : v.map(() => 1)
  if (sum <= 0) sum = n
  const start = rad(num(o.startAngle, 0))
  const da = clamp(rad(num(o.sweep, 360)), -TAU, TAU)
  const p = Math.min(Math.abs(da) / n, Math.max(0, rad(num(o.padAngle, 0))))
  const pa = p * (da < 0 ? -1 : 1)
  const order = v.map((_, i) => i)
  if (o.sort === true || o.sort === 'desc') order.sort((i, j) => w[j] - w[i] || i - j)
  else if (o.sort === 'asc') order.sort((i, j) => w[i] - w[j] || i - j)
  const avail = da - n * pa
  let ang = w.map((x) => (x * avail) / sum)
  const minA = rad(num(o.minAngle, 0)) * Math.sign(da || 1)
  if (Math.abs(minA) > 0 && Math.abs(minA) * n < Math.abs(avail)) {
    // echarts：小片抬到 minAngle，其余按值分剩下的角度
    const small = ang.map((a, i) => w[i] > 0 && Math.abs(a) < Math.abs(minA))
    const rest = avail - small.filter(Boolean).length * minA
    const restSum = w.reduce((s, x, i) => s + (small[i] ? 0 : x), 0)
    ang = ang.map((_, i) => (small[i] ? minA : restSum > 0 ? (w[i] * rest) / restSum : 0))
  }
  const out = new Array<PieArc>(n)
  let a = start
  order.forEach((j, rank) => {
    const a1 = a + ang[j] + pa
    out[j] = { i: j, rank, value: v[j], a0: a, a1, pad: p }
    a = a1
  })
  return out
}

/** 扇区质心（中角、(r0 + r1)/2） */
export function arcCentroid(cx: number, cy: number, r0: number, r1: number, a0: number, a1: number): Pt {
  return polar(cx, cy, (r0 + r1) / 2, (a0 + a1) / 2)
}

/** 圆心 (cx,cy) 半径 r 上从点 p 到点 q 的短弧（圆角用） */
function cornerArc(t: Sink, cx: number, cy: number, r: number, p: Pt, q: Pt): void {
  const s = Math.atan2(p.y - cy, p.x - cx)
  const e = Math.atan2(q.y - cy, q.x - cx)
  let d = e - s
  while (d > Math.PI) d -= TAU
  while (d < -Math.PI) d += TAU
  t.arc(cx, cy, r, s, s + d, d < 0)
}

/**
 * 扇区 / 环形片（时钟弧度 a0 < a1）。padAngle（弧度）= 等宽直缝 q = padRadius·sin(pad/2)，每环角度 asin(q/r)；
 * cornerRadius = 精确相切圆角：外角圆心距 r1 − rc、偏角 asin((rc + q)/(r1 − rc))；内角 r0 + rc、asin((rc + q)/(r0 + rc))；
 * 放不下时二分缩小 rc。r0 ≈ 0 或内缝过大时收成顶点（两条缝线交点）。
 */
export function arcSector(
  target: Sink,
  cx: number,
  cy: number,
  r0: number,
  r1: number,
  a0: number,
  a1: number,
  o: { cornerRadius?: number; padAngle?: number; padRadius?: number } = {}
): void {
  if (r1 < r0) [r0, r1] = [r1, r0]
  if (a1 < a0) [a0, a1] = [a1, a0]
  r0 = Math.max(0, r0)
  const da = a1 - a0
  if (!(r1 > 1e-6) || !(da > 1e-9)) return
  const toCanvas = (a: number): number => a - Math.PI / 2
  if (da >= TAU - 1e-6) {
    target.moveTo(cx, cy - r1)
    target.arc(cx, cy, r1, -Math.PI / 2, (3 * Math.PI) / 2, false)
    if (r0 > 1e-6) {
      target.moveTo(cx, cy - r0)
      target.arc(cx, cy, r0, -Math.PI / 2, -Math.PI / 2 - TAU, true)
    }
    target.closePath()
    return
  }
  const pad = Math.max(0, num(o.padAngle, 0))
  const q = pad > 0 ? num(o.padRadius, Math.sqrt(r0 * r0 + r1 * r1)) * Math.sin(pad / 2) : 0
  const half = da / 2
  if (q > 0 && q / r1 >= Math.sin(Math.min(half, Math.PI / 2))) return // 缝比片还宽：不画
  const ray = (a: number, d: number, side: 1 | -1): Pt => {
    // 沿射线 a 距离 d，再朝片内侧平移 q
    const u = { x: Math.sin(a), y: -Math.cos(a) }
    const nn = { x: Math.cos(a), y: Math.sin(a) }
    return { x: cx + u.x * d + nn.x * q * side, y: cy + u.y * d + nn.y * q * side }
  }
  const innerCollapsed = r0 <= 1e-6 || q / r0 >= Math.sin(Math.min(half, Math.PI / 2))
  let rc = Math.max(0, Math.min(num(o.cornerRadius, 0), (r1 - r0) / 2))
  const fitO = (r: number): boolean => (r + q) / (r1 - r) <= 1 && Math.asin((r + q) / (r1 - r)) <= half
  const fitI = (r: number): boolean => innerCollapsed || ((r + q) / (r0 + r) <= 1 && Math.asin((r + q) / (r0 + r)) <= half)
  const shrink = (ok: (r: number) => boolean): number => {
    if (rc <= 0 || ok(rc)) return rc
    let lo = 0
    let hi = rc
    for (let i = 0; i < 14; i += 1) {
      const m = (lo + hi) / 2
      if (ok(m)) lo = m
      else hi = m
    }
    return lo
  }
  const rcO = shrink(fitO)
  const rcI = innerCollapsed ? 0 : shrink(fitI)
  // 外弧
  const dO = Math.asin((rcO + q) / (r1 - rcO))
  const cO = r1 - rcO
  const F0 = ray(a0, cO * Math.cos(dO), 1)
  const T0 = polar(cx, cy, r1, a0 + dO)
  const T1 = polar(cx, cy, r1, a1 - dO)
  const F1 = ray(a1, cO * Math.cos(dO), -1)
  target.moveTo(F0.x, F0.y)
  if (rcO > 0.05) {
    const C0 = polar(cx, cy, cO, a0 + dO)
    cornerArc(target, C0.x, C0.y, rcO, F0, T0)
  }
  target.arc(cx, cy, r1, toCanvas(a0 + dO), toCanvas(a1 - dO), false)
  if (rcO > 0.05) {
    const C1 = polar(cx, cy, cO, a1 - dO)
    cornerArc(target, C1.x, C1.y, rcO, T1, F1)
  }
  // 内弧（或顶点）
  if (innerCollapsed) {
    const d = q > 0 ? q / Math.sin(half) : 0
    const apex = polar(cx, cy, Math.min(d, r1), (a0 + a1) / 2)
    target.lineTo(apex.x, apex.y)
  } else {
    const dI = Math.asin((rcI + q) / (r0 + rcI))
    const cI = r0 + rcI
    const G1 = ray(a1, cI * Math.cos(dI), -1)
    const U1 = polar(cx, cy, r0, a1 - dI)
    const U0 = polar(cx, cy, r0, a0 + dI)
    const G0 = ray(a0, cI * Math.cos(dI), 1)
    target.lineTo(G1.x, G1.y)
    if (rcI > 0.05) {
      const C = polar(cx, cy, cI, a1 - dI)
      cornerArc(target, C.x, C.y, rcI, G1, U1)
    }
    target.arc(cx, cy, r0, toCanvas(a1 - dI), toCanvas(a0 + dI), true)
    if (rcI > 0.05) {
      const C = polar(cx, cy, cI, a0 + dI)
      cornerArc(target, C.x, C.y, rcI, U0, G0)
    }
  }
  target.closePath()
}

// ── 柱 / 堆叠 / 曲线 ─────────────────────────────────────────────────

export type BarBase = 'bottom' | 'top' | 'left' | 'right'

/**
 * 圆角柱：半径夹到 min(w,h)/2；skipBase（默认）时基线那条边不圆角。radius 数字 = 四角同值，或 {tl,tr,br,bl}。
 */
export function roundedBar(
  target: Sink,
  x: number,
  y: number,
  w: number,
  h: number,
  o: { radius?: number | { tl?: number; tr?: number; br?: number; bl?: number }; skipBase?: boolean; base?: BarBase } = {}
): void {
  if (w < 0) {
    x += w
    w = -w
  }
  if (h < 0) {
    y += h
    h = -h
  }
  if (w <= 0 || h <= 0) return
  const R = o.radius ?? 0
  const lim = Math.min(w, h) / 2
  let tl = clamp(typeof R === 'number' ? R : num(R.tl, 0), 0, lim)
  let tr = clamp(typeof R === 'number' ? R : num(R.tr, 0), 0, lim)
  let br = clamp(typeof R === 'number' ? R : num(R.br, 0), 0, lim)
  let bl = clamp(typeof R === 'number' ? R : num(R.bl, 0), 0, lim)
  if (o.skipBase !== false) {
    const base = o.base ?? 'bottom'
    if (base === 'bottom') br = bl = 0
    else if (base === 'top') tl = tr = 0
    else if (base === 'left') tl = bl = 0
    else tr = br = 0
  }
  target.moveTo(x + tl, y)
  target.lineTo(x + w - tr, y)
  if (tr > 0) target.arcTo(x + w, y, x + w, y + tr, tr)
  target.lineTo(x + w, y + h - br)
  if (br > 0) target.arcTo(x + w, y + h, x + w - br, y + h, br)
  target.lineTo(x + bl, y + h)
  if (bl > 0) target.arcTo(x, y + h, x, y + h - bl, bl)
  target.lineTo(x, y + tl)
  if (tl > 0) target.arcTo(x, y, x + tl, y, tl)
  target.closePath()
}

/**
 * 堆叠：values[series][item] → [series][item] = [y0, y1]。offset：diverging（默认，正值向上叠、负值向下叠）| none | expand（归一到 0..1）
 */
export function stackSeries(values: number[][], o: { offset?: 'none' | 'diverging' | 'expand' } = {}): Array<Array<[number, number]>> {
  const ns = values.length
  const ni = Math.max(0, ...values.map((s) => s.length))
  const out = values.map(() => new Array<[number, number]>(ni))
  for (let i = 0; i < ni; i += 1) {
    let pos = 0
    let neg = 0
    let total = 0
    for (let s = 0; s < ns; s += 1) total += Math.abs(num(values[s][i], 0))
    for (let s = 0; s < ns; s += 1) {
      let v = num(values[s][i], 0)
      if (o.offset === 'expand') v = total > 0 ? Math.abs(v) / total : 0
      if (o.offset === 'none' || v >= 0) {
        out[s][i] = [pos, pos + v]
        pos += v
      } else {
        out[s][i] = [neg + v, neg]
        neg += v
      }
    }
  }
  return out
}

const P = (x: number, y: number): Pt => ({ x, y })

/** d3 monotoneX（Steffen 1990）：不过冲的平滑折线（x 需单调） */
export function monotonePath(pts: Pt[]): PathData {
  const n = pts.length
  if (n < 2) return { subs: n ? [{ segs: [{ k: 'L', p0: P(pts[0].x, pts[0].y), p1: P(pts[0].x, pts[0].y) }], closed: false }] : [] }
  if (n === 2) return { subs: [{ segs: [{ k: 'L', p0: P(pts[0].x, pts[0].y), p1: P(pts[1].x, pts[1].y) }], closed: false }] }
  const sign = (x: number): number => (x < 0 ? -1 : 1)
  const t = new Array<number>(n).fill(0)
  for (let i = 1; i < n - 1; i += 1) {
    const h0 = pts[i].x - pts[i - 1].x
    const h1 = pts[i + 1].x - pts[i].x
    const s0 = (pts[i].y - pts[i - 1].y) / (h0 || (h1 < 0 ? -0 : 0))
    const s1 = (pts[i + 1].y - pts[i].y) / (h1 || (h0 < 0 ? -0 : 0))
    const p = (s0 * h1 + s1 * h0) / (h0 + h1)
    t[i] = (sign(s0) + sign(s1)) * Math.min(Math.abs(s0), Math.abs(s1), 0.5 * Math.abs(p)) || 0
  }
  const slope2 = (i0: number, i1: number, tt: number): number => {
    const h = pts[i1].x - pts[i0].x
    return h ? (3 * (pts[i1].y - pts[i0].y) / h - tt) / 2 : tt
  }
  t[0] = slope2(0, 1, t[1])
  t[n - 1] = slope2(n - 2, n - 1, t[n - 2])
  const segs: SubPath['segs'] = []
  for (let i = 0; i < n - 1; i += 1) {
    const a = pts[i]
    const b = pts[i + 1]
    const dx = (b.x - a.x) / 3
    segs.push({ k: 'C', p0: P(a.x, a.y), c1: P(a.x + dx, a.y + dx * t[i]), c2: P(b.x - dx, b.y - dx * t[i + 1]), p1: P(b.x, b.y) })
  }
  return { subs: [{ segs, closed: false }] }
}

export type CurveKind = 'monotone' | 'linear' | 'step' | 'stepBefore' | 'stepAfter' | 'horizontalBezier'

/** 折线的曲线化：monotone（默认，不过冲）| linear | step 系列 | horizontalBezier（控制点在中点 x，端点 y） */
export function curvePath(pts: Pt[], curve: CurveKind | string = 'monotone'): PathData {
  if (curve === 'monotone' || curve === 'monotoneX' || pts.length < 2) return monotonePath(pts)
  const segs: SubPath['segs'] = []
  for (let i = 0; i < pts.length - 1; i += 1) {
    const a = P(pts[i].x, pts[i].y)
    const b = P(pts[i + 1].x, pts[i + 1].y)
    if (curve === 'horizontalBezier') {
      const mx = (a.x + b.x) / 2
      segs.push({ k: 'C', p0: a, c1: P(mx, a.y), c2: P(mx, b.y), p1: b })
    } else if (curve === 'step' || curve === 'stepBefore' || curve === 'stepAfter') {
      const mx = curve === 'step' ? (a.x + b.x) / 2 : curve === 'stepAfter' ? b.x : a.x
      const m1 = P(mx, a.y)
      const m2 = P(mx, b.y)
      segs.push({ k: 'L', p0: a, p1: m1 }, { k: 'L', p0: m1, p1: m2 }, { k: 'L', p0: m2, p1: b })
    } else segs.push({ k: 'L', p0: a, p1: b })
  }
  return { subs: [{ segs, closed: false }] }
}

function flatten(path: PathData, step = 3): Pt[] {
  const out: Pt[] = []
  for (const sub of path.subs) {
    for (const s of sub.segs) {
      if (!out.length) out.push(P(s.p0.x, s.p0.y))
      if (s.k === 'L') out.push(P(s.p1.x, s.p1.y))
      else {
        const len = Math.hypot(s.c1.x - s.p0.x, s.c1.y - s.p0.y) + Math.hypot(s.c2.x - s.c1.x, s.c2.y - s.c1.y) + Math.hypot(s.p1.x - s.c2.x, s.p1.y - s.c2.y)
        const n = clamp(Math.ceil(len / step), 2, 80)
        for (let i = 1; i <= n; i += 1) {
          const t = i / n
          const m = 1 - t
          out.push(P(
            m * m * m * s.p0.x + 3 * m * m * t * s.c1.x + 3 * m * t * t * s.c2.x + t * t * t * s.p1.x,
            m * m * m * s.p0.y + 3 * m * m * t * s.c1.y + 3 * m * t * t * s.c2.y + t * t * t * s.p1.y
          ))
        }
      }
    }
  }
  return out
}

/** 折线前缀：画出弧长 s 以内的部分，返回头部点 */
function polyPrefix(pts: Pt[], s: number): { pts: Pt[]; head: Pt; angle: number } {
  const out: Pt[] = [pts[0]]
  let acc = 0
  for (let i = 1; i < pts.length; i += 1) {
    const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
    if (acc + d >= s) {
      const u = d > 1e-9 ? (s - acc) / d : 1
      const h = P(lerp(pts[i - 1].x, pts[i].x, u), lerp(pts[i - 1].y, pts[i].y, u))
      out.push(h)
      return { pts: out, head: h, angle: Math.atan2(pts[i].y - pts[i - 1].y, pts[i].x - pts[i - 1].x) }
    }
    acc += d
    out.push(pts[i])
  }
  const n = pts.length
  return { pts: out, head: pts[n - 1], angle: n > 1 ? Math.atan2(pts[n - 1].y - pts[n - 2].y, pts[n - 1].x - pts[n - 2].x) : 0 }
}

const polyLen = (pts: Pt[]): number => {
  let l = 0
  for (let i = 1; i < pts.length; i += 1) l += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
  return l
}

// ── 图表规格 / 目录 / 校验 ─────────────────────────────────────────────

export type ChartType = 'bar' | 'column' | 'line' | 'area' | 'pie' | 'donut' | 'stackedBar' | 'scatter'

export interface ChartDatum {
  label?: string
  value?: number
  /** 多系列 / 堆叠：系列名 */
  series?: string
  color?: string
  /** scatter */
  x?: number
  y?: number
  size?: number
}

export interface ChartSpec {
  type: ChartType
  /** [{label, value, series?}] 或纯数字数组；scatter 用 [{x, y, size?}] */
  data: ChartDatum[] | number[]
  /** 纯数字数组时的分类名 */
  labels?: string[]
  /** stackedBar 横向 */
  horizontal?: boolean
  scale?: { min?: number; max?: number; nice?: boolean | number; count?: number; zero?: boolean }
  curve?: CurveKind
  format?: NumberFormat
  /** 色板名（tableau10 / echarts / grafana / vivid）或颜色数组 */
  palette?: string | string[]
  /** 单系列统一色（优先于色板） */
  color?: string
  /** series（默认）= 每系列一色；item = 每项一色 */
  colorBy?: 'series' | 'item'
  thresholds?: ThresholdSpec | ThresholdStep[]
  colorMode?: string
  /** 饼 / 环：inner = R 的比例；padAngle 度；cornerRadius = 环厚 (R − r) 的比例；startAngle / sweep 度 */
  arc?: { inner?: number; padAngle?: number; cornerRadius?: number; startAngle?: number; sweep?: number }
  /** 入场：preset 见 CHART_TYPES[type].presets；dur 秒（相位换算用，默认 1）；order 错开顺序 */
  enter?: { preset?: string; dur?: number; ease?: EaseSpec; order?: 'index' | 'reverse' | 'centerOut' | 'value' | 'hash' }
  /** 文字 / 轴线颜色（默认白） */
  ink?: string
  font?: string
  /** 字号（S 的比例）；默认按盒子大小自动 */
  fontSize?: number
  grid?: boolean
  axis?: boolean
  valueLabels?: boolean
  legend?: boolean
  /** 柱圆角 = 柱宽的比例（默认 0.15） */
  radius?: number
  pieLabels?: 'both' | 'percent' | 'value' | 'label' | 'none'
  /** 环图中心小标题（默认「总计」） */
  centerLabel?: string
  /** 单位后缀（轴标题「单位：万元」里的「元」） */
  unit?: string
  /** 高亮第 i 项，其余 35 % 透明 */
  highlight?: number
  seed?: number
  /** 折线宽（S 的比例，默认 0.006） */
  lineWidth?: number
  sort?: boolean
  markers?: boolean
}

export const CHART_TYPES: Record<ChartType, { label: string; doc: string; presets: string[] }> = {
  bar: { label: '条形图（横向）', doc: 'Horizontal bars for rankings: labels left, values pop at the bar end; bars grow from 0.', presets: ['grow', 'pop'] },
  column: { label: '柱状图', doc: 'Vertical columns grow from the baseline; y axis labels + 单位 title; value labels pop on top.', presets: ['grow', 'pop'] },
  line: { label: '折线图', doc: 'Line draws on left→right with a glowing head (monotone curve, no overshoot); preset rise lifts points from the baseline.', presets: ['draw', 'rise'] },
  area: { label: '面积图', doc: 'Line + filled area revealed with the head; growth trends.', presets: ['draw', 'rise'] },
  pie: { label: '饼图', doc: 'Pie sweeping from 12 o\'clock (rotate|clock|radial|pop); outer labels show label + %.', presets: ['rotate', 'clock', 'radial', 'pop'] },
  donut: { label: '环形图', doc: 'Donut (inner 0.6R, padded rounded slices); centre total counts up.', presets: ['rotate', 'clock', 'radial', 'pop'] },
  stackedBar: { label: '堆叠柱状图', doc: 'Columns stacked by the `series` field; the whole stack grows; legend on top; horizontal:true for bars.', presets: ['grow'] },
  scatter: { label: '散点图', doc: 'Points {x, y, size?} pop in one by one; size maps to area.', presets: ['pop'] }
}

export const DATA_KINDS: Record<string, { label: string; doc: string }> = {
  chart: {
    label: '图表',
    doc: 'Bar/column/line/area/pie/donut/stackedBar/scatter with enter animation: bars grow from the baseline, lines draw on, pies sweep from 12 o\'clock. Use format.mode:"wan" for 万/亿; hold ≥ 1 s.'
  },
  gauge: { label: '仪表盘', doc: 'Radial gauge; shape gauge|dial|half|circle; value animates from min on enter; thresholds colour the arc; segments > 0 = LED ring.' },
  barGauge: { label: '条形仪表', doc: 'Horizontal/vertical meter: mode gradient | basic | lcd cells; fills to value on enter.' },
  stat: { label: 'KPI 大数字', doc: 'Big KPI number with ▲/▼ delta badge and mini trend line; counts up on enter. One hero stat per scene.' },
  sparkline: { label: '迷你折线', doc: 'Tiny trend line without axes that draws on; last point highlighted.' },
  progress: { label: '进度', doc: 'Progress ring, bar or indeterminate spinner: {kind:"ring"|"bar"|"spinner", value}.' }
}

const FORMAT_MODES = ['auto', 'full', 'wan', 'yi', 'si', 'pct', 'plain']

function formatIssues(f: unknown, where: string): string[] {
  if (f === undefined) return []
  if (!f || typeof f !== 'object') return [`${where}.format 要是对象，例：{mode:'wan', digits:3, prefix:'¥'}`]
  const m = (f as NumberFormat).mode
  return m !== undefined && !FORMAT_MODES.includes(m) ? [`${where}.format.mode 只能是 ${FORMAT_MODES.join(' / ')}（中文数字用 wan）`] : []
}

/** 校验图表规格（中文提示，AI 可照着改） */
export function chartIssues(spec: unknown): string[] {
  if (!spec || typeof spec !== 'object') return ['chart 要是对象：{type, data}']
  const s = spec as Record<string, unknown>
  const out: string[] = []
  const type = String(s.type)
  const info = CHART_TYPES[type as ChartType]
  if (!info) out.push(`chart.type「${type}」不支持；可用：${Object.keys(CHART_TYPES).join(' / ')}`)
  const data = s.data
  if (!Array.isArray(data) || !data.length) out.push('chart.data 不能为空：[{label, value}] 或 [12, 30, 25]')
  else if (type === 'scatter') {
    data.forEach((d, i) => {
      const o = d as ChartDatum
      if (!o || typeof o !== 'object' || !Number.isFinite(o.x) || !Number.isFinite(o.y)) out.push(`chart.data[${i}] 散点要有数字 x 和 y`)
    })
  } else {
    const nums = data.map((d) => (typeof d === 'number' ? d : (d as ChartDatum)?.value))
    nums.forEach((v, i) => {
      if (typeof v !== 'number' || !Number.isFinite(v)) out.push(`chart.data[${i}].value 要是数字`)
    })
    if (type === 'pie' || type === 'donut') {
      if (nums.some((v) => typeof v === 'number' && v < 0)) out.push('饼图 / 环图的值不能为负数')
      if (nums.every((v) => !v)) out.push('饼图 / 环图的值全是 0，会画成等分；请给真实数据')
    }
    if (type === 'stackedBar' && !data.some((d) => typeof d === 'object' && d && (d as ChartDatum).series)) {
      out.push('stackedBar 需要 data[i].series（每个分类下按系列堆叠）')
    }
    const nd = normalizeData(s as unknown as ChartSpec)
    if (nd.series.length > 1) {
      nd.series.forEach((name, si) => {
        const missing = nd.values[si].filter((v) => !Number.isFinite(v)).length
        if (missing) out.push(`系列「${name}」缺 ${missing} 个分类的数据（各系列分类要一致）`)
      })
    }
    if (Array.isArray(s.labels) && data.every((d) => typeof d === 'number') && s.labels.length !== data.length) {
      out.push(`chart.labels 有 ${s.labels.length} 个，data 有 ${data.length} 个，数量要一致`)
    }
  }
  const enter = s.enter as ChartSpec['enter']
  if (enter && info && enter.preset && !info.presets.includes(enter.preset)) {
    out.push(`chart.enter.preset「${enter.preset}」不适用于 ${type}；可用：${info.presets.join(' / ')}`)
  }
  if (enter?.ease !== undefined) {
    const f = easeFn(enter.ease, (p) => -999 + p)
    if (f(0.5) < -900) out.push('chart.enter.ease 写法不对，例：cubic.out / back.out(1.3)')
  }
  if (typeof s.palette === 'string' && !CATEGORICAL[s.palette]) out.push(`chart.palette「${s.palette}」不存在；可用：${Object.keys(CATEGORICAL).join(' / ')}，或给颜色数组`)
  out.push(...formatIssues(s.format, 'chart'))
  return out
}

interface Norm {
  labels: string[]
  series: string[]
  /** [series][label]，缺失为 NaN */
  values: number[][]
  /** [series][label] 自定义颜色 */
  colors: Array<Array<string | undefined>>
}

function normalizeData(spec: ChartSpec): Norm {
  const d = Array.isArray(spec.data) ? spec.data : []
  if (d.every((x) => typeof x === 'number')) {
    const vals = d as number[]
    return { labels: vals.map((_, i) => spec.labels?.[i] ?? String(i + 1)), series: [''], values: [vals.map((v) => num(v, NaN))], colors: [vals.map(() => undefined)] }
  }
  const items = d as ChartDatum[]
  const labels: string[] = []
  const series: string[] = []
  items.forEach((it, i) => {
    const l = it?.label ?? String(i + 1)
    const s = it?.series ?? ''
    if (!labels.includes(l)) labels.push(l)
    if (!series.includes(s)) series.push(s)
  })
  const values = series.map(() => labels.map(() => NaN))
  const colors = series.map(() => labels.map((): string | undefined => undefined))
  items.forEach((it, i) => {
    const si = series.indexOf(it?.series ?? '')
    const li = labels.indexOf(it?.label ?? String(i + 1))
    values[si][li] = num(it?.value, NaN)
    colors[si][li] = it?.color
  })
  return { labels, series, values, colors }
}

// ── 绘制公共件 ───────────────────────────────────────────────────────

const DEFAULT_FONT = '"PingFang SC", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif'

function setFont(ctx: CanvasRenderingContext2D, size: number, weight: number | string = 500, family = DEFAULT_FONT): void {
  ctx.font = `${weight} ${Math.max(1, size).toFixed(2)}px ${family}`
}

function fontPx(spec: { fontSize?: number }, box: Box, S: number): number {
  if (num(spec.fontSize, 0) > 0) return num(spec.fontSize, 0.03) * S
  return clamp(Math.min(box.w, box.h) * 0.055, 0.016 * S, 0.034 * S)
}

/** 相位模型：rank 项在标记阶段 uM 下的进度（单项占 0.6，错开总量 ≤ 0.4，且每项 ≤ 0.08 s） */
function itemU(uM: number, rank: number, n: number, D: number): number {
  const d = 0.6
  const step = n > 1 ? Math.min((1 - d) / (n - 1), 0.08 / Math.max(0.05, D)) : 0
  return clamp01((uM - rank * step) / d)
}

function orderRanks(n: number, order: string | undefined, values: number[], seed: number): number[] {
  const idx = Array.from({ length: n }, (_, i) => i)
  if (order === 'reverse') idx.reverse()
  else if (order === 'centerOut') {
    const c = (n - 1) / 2
    idx.sort((a, b) => Math.abs(a - c) - Math.abs(b - c) || a - b)
  } else if (order === 'value') idx.sort((a, b) => num(values[b], 0) - num(values[a], 0) || a - b)
  else if (order === 'hash') idx.sort((a, b) => rand(seed, a, 3) - rand(seed, b, 3))
  const rank = new Array<number>(n)
  idx.forEach((i, r) => (rank[i] = r))
  return rank
}

function fitFont(ctx: CanvasRenderingContext2D, text: string, maxW: number, maxSize: number, weight: number | string, family: string): number {
  setFont(ctx, 100, weight, family)
  const w = ctx.measureText(text).width
  return Math.max(1, Math.min(maxSize, w > 0 ? (100 * maxW) / w : maxSize))
}

/** 数值标签弹出：u ≥ 0.85 后 0.15 内淡入 + 回弹放大 */
function popU(ui: number): number {
  return clamp01((ui - 0.85) / 0.15)
}

// ── drawChart：直角坐标类 ─────────────────────────────────────────────

function drawCartesian(ctx: CanvasRenderingContext2D, spec: ChartSpec, box: Box, u: number, env: { S: number; t: number; seed?: number }, nd: Norm): void {
  const S = env.S
  const type = spec.type
  const horiz = type === 'bar' || (type === 'stackedBar' && !!spec.horizontal)
  const stacked = type === 'stackedBar'
  const isLine = type === 'line' || type === 'area'
  const fs = fontPx(spec, box, S)
  const family = spec.font ?? DEFAULT_FONT
  const ink = spec.ink ?? '#FFFFFF'
  const fmt: NumberFormat = spec.format ?? {}
  const pal = paletteOf(spec.palette)
  const D = Math.max(0.05, num(spec.enter?.dur, 1))
  const E = easeOr(spec.enter?.ease, isLine ? easeInOutCubic : easeOutCubic)
  const preset = spec.enter?.preset ?? (isLine ? 'draw' : 'grow')
  const uM = clamp01((u - 0.25) / 0.75)
  const axisU = (i: number): number => easeOutCubic(clamp01((u - (i * 0.03) / D) / 0.25))
  const ns = nd.series.length
  const ni = nd.labels.length
  const seed = num(spec.seed ?? env.seed, 1)
  const stacks = stacked ? stackSeries(nd.values.map((s) => s.map((v) => num(v, 0)))) : null
  let lo = Infinity
  let hi = -Infinity
  if (stacks) {
    for (const s of stacks) for (const [a, b] of s) {
      lo = Math.min(lo, a)
      hi = Math.max(hi, b)
    }
  } else for (const s of nd.values) for (const v of s) if (Number.isFinite(v)) {
    lo = Math.min(lo, v)
    hi = Math.max(hi, v)
  }
  if (!Number.isFinite(lo)) {
    lo = 0
    hi = 1
  }
  const zero = spec.scale?.zero ?? type !== 'line'
  const dom: [number, number] = [num(spec.scale?.min, lo), num(spec.scale?.max, hi)]
  const grace = spec.scale?.max === undefined ? 0.05 : 0
  const showAxis = spec.axis !== false
  const legendH = ns > 1 && spec.legend !== false ? fs * 1.9 : 0
  const totals = nd.labels.map((_, i) => nd.values.reduce((sum, s) => sum + num(s[i], 0), 0))
  const valueOf = (si: number, li: number): number => nd.values[si][li]
  const colorOf = (si: number, li: number, v: number): string => {
    const own = nd.colors[si][li]
    if (own) return own
    if (spec.thresholds || spec.colorMode) return colorFor(v, { min: dom[0], max: dom[1], thresholds: spec.thresholds, colorMode: spec.colorMode, color: spec.color })
    if (spec.colorBy === 'item' && ns === 1) return pal[li % pal.length]
    return ns === 1 && spec.color ? spec.color : pal[si % pal.length]
  }
  const ranks = orderRanks(ni, spec.enter?.order, totals, seed)
  const dim = (li: number): number => (spec.highlight !== undefined && spec.highlight !== li ? 0.35 : 1)

  ctx.save()
  ctx.textBaseline = 'middle'
  // 图例
  if (legendH > 0) {
    setFont(ctx, fs * 0.85, 500, family)
    let lx = box.x
    const ly = box.y + legendH * 0.45
    ctx.globalAlpha = axisU(0)
    nd.series.forEach((name, si) => {
      ctx.fillStyle = pal[si % pal.length]
      ctx.beginPath()
      roundedBar(ctx, lx, ly - fs * 0.35, fs * 0.7, fs * 0.7, { radius: fs * 0.15, skipBase: false })
      ctx.fill()
      ctx.fillStyle = ink
      ctx.textAlign = 'left'
      ctx.fillText(name || `系列${si + 1}`, lx + fs, ly)
      lx += fs * 1.6 + ctx.measureText(name || `系列${si + 1}`).width
    })
    ctx.globalAlpha = 1
  }
  const plotY = box.y + legendH
  const plotH = box.h - legendH
  setFont(ctx, fs, 500, family)
  const lw = num(spec.lineWidth, 0.006) * S
  const radiusK = num(spec.radius, 0.15)

  if (horiz) {
    // ── 横向条形（排行榜）──
    const catW = Math.max(0, ...nd.labels.map((l) => ctx.measureText(l).width)) + fs * 0.6
    const valTexts = nd.labels.map((_, i) => formatNumber(stacked ? totals[i] : num(valueOf(0, i), 0), fmt))
    const valW = spec.valueLabels === false ? fs * 0.3 : Math.max(0, ...valTexts.map((t) => ctx.measureText(t).width)) + fs * 0.6
    const px0 = box.x + (showAxis ? catW : 0)
    const px1 = box.x + box.w - valW
    const x = scaleLinear({ domain: dom, range: [px0, px1], zero: true, grace: 0 })
    const band = scaleBand({ domain: nd.labels, range: [plotY, plotY + plotH], paddingInner: 0.3, paddingOuter: 0.1 })
    const base = x(0)
    if (spec.grid) {
      ctx.strokeStyle = withAlpha(ink, 0.15)
      ctx.lineWidth = Math.max(1, S * 0.0012)
      for (const t of x.ticks(4)) {
        const gx = x(t)
        ctx.beginPath()
        ctx.moveTo(gx, plotY + plotH)
        ctx.lineTo(gx, plotY + plotH - plotH * axisU(0))
        ctx.stroke()
      }
    }
    nd.labels.forEach((label, li) => {
      const y0 = band(label)
      const bw = band.bandwidth
      const ui = itemU(uM, ranks[li], ni, D)
      const e = Math.max(0, E(ui))
      ctx.globalAlpha = dim(li)
      if (showAxis) {
        const a = axisU(li)
        ctx.globalAlpha = a * dim(li)
        ctx.fillStyle = ink
        ctx.textAlign = 'right'
        ctx.fillText(label, px0 - fs * 0.4, y0 + bw / 2 + 0.02 * S * (1 - a))
      }
      ctx.globalAlpha = dim(li)
      let head = base
      if (stacks) {
        const outerPos = nd.series.map((_, si) => si).filter((si) => stacks[si][li][1] > stacks[si][li][0]).pop()
        nd.series.forEach((_, si) => {
          const [a0, a1] = stacks[si][li]
          if (a1 - a0 <= 0) return
          const xa = x(a0 * e)
          const xb = x(a1 * e)
          ctx.fillStyle = colorOf(si, li, a1 - a0)
          ctx.beginPath()
          roundedBar(ctx, xa, y0, xb - xa + (si === outerPos ? 0 : 0.33), bw, { radius: si === outerPos ? bw * radiusK : 0, base: 'left' })
          ctx.fill()
          head = Math.max(head, xb)
        })
      } else {
        const v = num(valueOf(0, li), 0)
        head = lerp(base, x(v), e)
        ctx.fillStyle = colorOf(0, li, v)
        ctx.beginPath()
        roundedBar(ctx, Math.min(base, head), y0, Math.abs(head - base), bw, { radius: bw * radiusK, base: v >= 0 ? 'left' : 'right' })
        ctx.fill()
      }
      if (spec.valueLabels !== false) {
        const pu = popU(ui)
        if (pu > 0) {
          ctx.globalAlpha = pu * dim(li)
          setFont(ctx, fs * (0.7 + 0.3 * easeOutBack(pu)), 600, family)
          ctx.fillStyle = ink
          ctx.textAlign = 'left'
          ctx.fillText(valTexts[li], head + fs * 0.35, y0 + bw / 2)
          setFont(ctx, fs, 500, family)
        }
      }
    })
    ctx.restore()
    return
  }

  // ── 纵向：柱 / 堆叠柱 / 折线 / 面积 ──
  const maxAbsV = Math.max(Math.abs(dom[0]), Math.abs(dom[1]))
  const hasUnitTitle = showAxis && (!!spec.unit || axisFormat(maxAbsV, maxAbsV / 5 || 1, fmt).unit !== '')
  const topM = fs * (hasUnitTitle ? 2.1 : 1.5)
  const botM = showAxis ? fs * 1.7 : fs * 0.3
  const py0 = plotY + topM
  const py1 = plotY + plotH - botM
  const count = Math.max(2, Math.min(num(spec.scale?.count, 5), Math.floor((py1 - py0) / (0.09 * S))))
  const nice = spec.scale?.nice ?? true
  const y = scaleLinear({ domain: dom, range: [py1, py0], zero, grace, nice: nice === false ? false : typeof nice === 'number' ? nice : count })
  const tks = y.ticks(count)
  const af = axisFormat(Math.max(Math.abs(y.domain[0]), Math.abs(y.domain[1])), tickStep(y.domain[0], y.domain[1], count), fmt)
  const tickTexts = tks.map((t) => af.format(t))
  const leftM = showAxis ? Math.max(0, ...tickTexts.map((t) => ctx.measureText(t).width)) + fs * 0.6 : 0
  const px0 = box.x + leftM
  const px1 = box.x + box.w - fs * 0.3
  const band = isLine
    ? scalePoint({ domain: nd.labels, range: [px0, px1], padding: 0.5 })
    : scaleBand({ domain: nd.labels, range: [px0, px1], paddingInner: 0.28, paddingOuter: 0.14 })
  const base = y.domain[0] <= 0 && y.domain[1] >= 0 ? y(0) : py1
  // 网格 + 刻度标签（前 25 %）
  if (showAxis) {
    const gu = axisU(0)
    ctx.lineWidth = Math.max(1, S * 0.0012)
    tks.forEach((t, i) => {
      const gy = y(t)
      ctx.strokeStyle = withAlpha(ink, Math.abs(gy - base) < 0.5 ? 0.35 : 0.15)
      if (spec.grid !== false || Math.abs(gy - base) < 0.5) {
        ctx.beginPath()
        ctx.moveTo(px0, gy)
        ctx.lineTo(px0 + (px1 - px0) * gu, gy)
        ctx.stroke()
      }
      const a = axisU(i)
      ctx.globalAlpha = a
      ctx.fillStyle = withAlpha(ink, 0.75)
      ctx.textAlign = 'right'
      ctx.fillText(tickTexts[i], px0 - fs * 0.35, gy + 0.02 * S * (1 - a))
      ctx.globalAlpha = 1
    })
    if (af.unit || spec.unit) {
      setFont(ctx, fs * 0.8, 500, family)
      ctx.globalAlpha = axisU(0)
      ctx.fillStyle = withAlpha(ink, 0.7)
      ctx.textAlign = 'left'
      ctx.fillText(`单位：${af.unit}${spec.unit ?? ''}`, box.x, plotY + fs * 0.5)
      ctx.globalAlpha = 1
      setFont(ctx, fs, 500, family)
    }
    // 分类标签：宽度放不下时每隔 k 个保留一个（首尾保留）
    const step = isLine ? band.step : band.step
    const maxW = Math.max(1, ...nd.labels.map((l) => ctx.measureText(l).width))
    const k = Math.max(1, Math.ceil((maxW + fs * 0.5) / Math.max(1, step)))
    nd.labels.forEach((label, i) => {
      if (i % k !== 0 && i !== ni - 1) return
      if (i === ni - 1 && i % k !== 0 && ni - 1 - Math.floor((ni - 1) / k) * k < k * 0.6) return
      const a = axisU(i)
      ctx.globalAlpha = a * dim(i)
      ctx.fillStyle = withAlpha(ink, 0.85)
      ctx.textAlign = 'center'
      const cx = isLine ? band(label) : band(label) + band.bandwidth / 2
      ctx.fillText(label, cx, py1 + fs * 0.9 + 0.02 * S * (1 - a))
    })
    ctx.globalAlpha = 1
  }

  if (!isLine) {
    const bw = band.bandwidth
    nd.labels.forEach((label, li) => {
      const ui = itemU(uM, ranks[li], ni, D)
      const e = Math.max(0, E(ui))
      const bx = band(label)
      ctx.globalAlpha = dim(li)
      let top = base
      if (stacks) {
        const outerPos = nd.series.map((_, si) => si).filter((si) => stacks[si][li][1] > stacks[si][li][0] && stacks[si][li][0] >= 0).pop()
        nd.series.forEach((_, si) => {
          const [a0, a1] = stacks[si][li]
          if (a1 - a0 <= 0) return
          const ya = y(a0 * e)
          const yb = y(a1 * e)
          ctx.fillStyle = colorOf(si, li, a1 - a0)
          ctx.beginPath()
          const r = si === outerPos ? bw * radiusK : 0
          roundedBar(ctx, bx, yb, bw, ya - yb + (si === outerPos ? 0 : 0.33), { radius: r, base: 'bottom' })
          ctx.fill()
          top = Math.min(top, yb)
        })
      } else {
        const sw = bw / ns
        nd.series.forEach((_, si) => {
          const v = valueOf(si, li)
          if (!Number.isFinite(v)) return
          const head = lerp(base, y(v), e)
          ctx.fillStyle = colorOf(si, li, v)
          ctx.beginPath()
          roundedBar(ctx, bx + si * sw + sw * 0.04, Math.min(head, base), sw * 0.92, Math.abs(head - base), { radius: sw * radiusK, base: v >= 0 ? 'bottom' : 'top' })
          ctx.fill()
          if (spec.valueLabels !== false && ns === 1) {
            const pu = popU(ui)
            if (pu > 0) {
              ctx.globalAlpha = pu * dim(li)
              setFont(ctx, fs * (0.7 + 0.3 * easeOutBack(pu)), 600, family)
              ctx.fillStyle = ink
              ctx.textAlign = 'center'
              ctx.fillText(formatNumber(v, fmt), bx + bw / 2, v >= 0 ? head - fs * 0.6 : head + fs * 0.6)
              setFont(ctx, fs, 500, family)
              ctx.globalAlpha = dim(li)
            }
          }
        })
      }
      if (stacks && spec.valueLabels !== false) {
        const pu = popU(ui)
        if (pu > 0) {
          ctx.globalAlpha = pu * dim(li)
          setFont(ctx, fs * (0.7 + 0.3 * easeOutBack(pu)), 600, family)
          ctx.fillStyle = ink
          ctx.textAlign = 'center'
          ctx.fillText(formatNumber(totals[li], fmt), bx + bw / 2, top - fs * 0.6)
          setFont(ctx, fs, 500, family)
        }
      }
    })
    ctx.restore()
    return
  }

  // ── 折线 / 面积 ──
  nd.series.forEach((_, si) => {
    const color = spec.color && ns === 1 ? spec.color : pal[si % pal.length]
    const us = clamp01(uM * (1 + 0.15 * (ns - 1)) - 0.15 * si)
    const raw: Array<{ x: number; y: number; v: number; i: number }> = []
    nd.labels.forEach((label, li) => {
      const v = valueOf(si, li)
      if (Number.isFinite(v)) raw.push({ x: band(label), y: y(v), v, i: li })
    })
    if (!raw.length) return
    const rise = preset === 'rise'
    const pts = raw.map((p, k) => (rise ? P(p.x, lerp(base, p.y, Math.max(0, E(itemU(us, k, raw.length, D))))) : P(p.x, p.y)))
    const flat = flatten(curvePath(pts, spec.curve ?? 'monotone'))
    const L = polyLen(flat)
    const e = rise ? (us > 0 ? 1 : 0) : clamp01(E(us))
    if (e <= 0) return
    const pre = polyPrefix(flat, L * e)
    const headX = pre.head.x
    if (type === 'area') {
      const g = ctx.createLinearGradient(0, py0, 0, base)
      g.addColorStop(0, withAlpha(color, 0.38))
      g.addColorStop(1, withAlpha(color, 0.03))
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.moveTo(pre.pts[0].x, base)
      for (const p of pre.pts) ctx.lineTo(p.x, p.y)
      ctx.lineTo(headX, base)
      ctx.closePath()
      ctx.fill()
    }
    ctx.strokeStyle = color
    ctx.lineWidth = lw
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    pre.pts.forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
    ctx.stroke()
    // 顶点弹出（头部经过时）
    const showMarkers = spec.markers ?? raw.length <= 12
    raw.forEach((p, k) => {
      const mk = rise ? itemU(us, k, raw.length, D) : clamp01((headX - p.x) / (0.03 * S) + (e >= 1 ? 1 : 0))
      if (mk <= 0) return
      const py = pts[k].y
      if (showMarkers) {
        const r = lw * 1.25 * Math.max(0, easeOutBack(mk))
        ctx.fillStyle = color
        ctx.beginPath()
        ctx.arc(p.x, py, r, 0, TAU)
        ctx.fill()
        ctx.fillStyle = ink
        ctx.beginPath()
        ctx.arc(p.x, py, r * 0.45, 0, TAU)
        ctx.fill()
      }
      const labelIt = spec.valueLabels !== false && (ns === 1 ? raw.length <= 8 || k === raw.length - 1 : k === raw.length - 1)
      const pu = popU(mk)
      if (labelIt && pu > 0) {
        ctx.globalAlpha = pu
        setFont(ctx, fs * (0.7 + 0.3 * easeOutBack(pu)), 600, family)
        ctx.fillStyle = ink
        ctx.textAlign = 'center'
        ctx.fillText(formatNumber(p.v, fmt), p.x, py - fs * 0.9)
        setFont(ctx, fs, 500, family)
        ctx.globalAlpha = 1
      }
    })
    // 头部光点
    if (!rise && e < 1) {
      ctx.save()
      ctx.shadowColor = color
      ctx.shadowBlur = lw * 3
      ctx.fillStyle = ink
      ctx.beginPath()
      ctx.arc(pre.head.x, pre.head.y, lw * 1.1, 0, TAU)
      ctx.fill()
      ctx.restore()
    }
  })
  ctx.restore()
}

function drawScatter(ctx: CanvasRenderingContext2D, spec: ChartSpec, box: Box, u: number, env: { S: number; t: number; seed?: number }): void {
  const S = env.S
  const pts = (Array.isArray(spec.data) ? spec.data : []).filter((d): d is ChartDatum => !!d && typeof d === 'object' && Number.isFinite((d as ChartDatum).x) && Number.isFinite((d as ChartDatum).y))
  if (!pts.length) return
  const fs = fontPx(spec, box, S)
  const family = spec.font ?? DEFAULT_FONT
  const ink = spec.ink ?? '#FFFFFF'
  const pal = paletteOf(spec.palette)
  const D = Math.max(0.05, num(spec.enter?.dur, 1))
  const E = easeOr(spec.enter?.ease, easeOutCubic)
  const uM = clamp01((u - 0.25) / 0.75)
  const aU = easeOutCubic(clamp01(u / 0.25))
  const xs = pts.map((p) => p.x as number)
  const ys = pts.map((p) => p.y as number)
  const botM = fs * 1.7
  ctx.save()
  setFont(ctx, fs, 500, family)
  const yS = scaleLinear({ domain: [Math.min(...ys), Math.max(...ys)], range: [box.y + box.h - botM, box.y + fs], nice: 5 })
  const yTexts = yS.ticks(5).map((t) => yS.tickFormat(5, spec.format)(t))
  const leftM = Math.max(0, ...yTexts.map((t) => ctx.measureText(t).width)) + fs * 0.6
  const xS = scaleLinear({ domain: [Math.min(...xs), Math.max(...xs)], range: [box.x + leftM + fs, box.x + box.w - fs], nice: 5 })
  const maxSize = Math.max(0, ...pts.map((p) => num(p.size, 0)))
  const ranks = orderRanks(pts.length, spec.enter?.order, pts.map((p) => num(p.size, 0)), num(spec.seed ?? env.seed, 1))
  ctx.textBaseline = 'middle'
  ctx.lineWidth = Math.max(1, S * 0.0012)
  ctx.globalAlpha = aU
  yS.ticks(5).forEach((t, i) => {
    ctx.strokeStyle = withAlpha(ink, 0.15)
    ctx.beginPath()
    ctx.moveTo(box.x + leftM, yS(t))
    ctx.lineTo(box.x + leftM + (box.w - leftM) * aU, yS(t))
    ctx.stroke()
    ctx.fillStyle = withAlpha(ink, 0.75)
    ctx.textAlign = 'right'
    ctx.fillText(yTexts[i], box.x + leftM - fs * 0.35, yS(t))
  })
  ctx.textAlign = 'center'
  for (const t of xS.ticks(5)) ctx.fillText(xS.tickFormat(5, spec.format)(t), xS(t), box.y + box.h - fs * 0.8)
  pts.forEach((p, i) => {
    const ui = itemU(uM, ranks[i], pts.length, D)
    if (ui <= 0) return
    // 面积 ∝ size（r ∝ √size），最大半径受图表尺寸限制
    const rMax = Math.min(0.024 * S, 0.055 * Math.min(box.w, box.h))
    const r0 = maxSize > 0 ? 0.005 * S + rMax * Math.sqrt(num(p.size, 0) / maxSize) : Math.min(0.012 * S, rMax)
    const r = r0 * Math.max(0, easeOutBack(Math.max(0, E(ui))))
    ctx.globalAlpha = 0.85
    ctx.fillStyle = p.color ?? (spec.colorBy === 'item' ? pal[i % pal.length] : spec.color ?? pal[0])
    ctx.beginPath()
    ctx.arc(xS(p.x as number), yS(p.y as number), r, 0, TAU)
    ctx.fill()
  })
  ctx.restore()
}

// ── drawChart：饼 / 环 ───────────────────────────────────────────────

function drawPie(ctx: CanvasRenderingContext2D, spec: ChartSpec, box: Box, u: number, env: { S: number; t: number; seed?: number }, nd: Norm): void {
  const S = env.S
  const donut = spec.type === 'donut'
  const values = nd.values[0].map((v) => Math.max(0, num(v, 0)))
  const n = values.length
  if (!n) return
  const fs = fontPx(spec, box, S)
  const family = spec.font ?? DEFAULT_FONT
  const ink = spec.ink ?? '#FFFFFF'
  const fmt: NumberFormat = spec.format ?? {}
  const pal = paletteOf(spec.palette)
  const D = Math.max(0.05, num(spec.enter?.dur, 1))
  const preset = spec.enter?.preset ?? 'rotate'
  const E = easeOr(spec.enter?.ease, easeOutQuart)
  const uM = clamp01((u - 0.25) / 0.75)
  const mode = spec.pieLabels ?? 'both'
  const sum = values.reduce((s, v) => s + v, 0) || 1
  const labelText = (i: number): string => {
    const share = values[i] / sum
    const pct = formatNumber(share, { mode: 'pct', decimals: share < 0.095 ? 1 : 0 })
    if (mode === 'percent') return pct
    if (mode === 'value') return formatNumber(values[i], fmt)
    if (mode === 'label') return nd.labels[i]
    return `${nd.labels[i]} ${pct}`
  }
  ctx.save()
  setFont(ctx, fs, 500, family)
  const texts = nd.labels.map((_, i) => labelText(i))
  const maxLW = mode === 'none' ? 0 : Math.max(0, ...texts.map((t) => ctx.measureText(t).width))
  const cx = box.x + box.w / 2
  const cy = box.y + box.h / 2
  let R = Math.min(box.w, box.h) / 2 * 0.96
  if (mode !== 'none') R = Math.max(Math.min(box.w, box.h) * 0.15, Math.min((box.h / 2) * 0.8, (box.w / 2 - maxLW - fs * 0.4) / 1.33))
  const r0 = clamp01(num(spec.arc?.inner, donut ? 0.6 : 0)) * R
  const padDeg = num(spec.arc?.padAngle, donut ? 0.7 : 0)
  const rc = num(spec.arc?.cornerRadius, donut ? 0.1 : 0) * (R - r0)
  const start = rad(num(spec.arc?.startAngle, 0))
  const sweep = rad(num(spec.arc?.sweep, 360))
  const arcs = pieArcs(values, { startAngle: num(spec.arc?.startAngle, 0), sweep: num(spec.arc?.sweep, 360), padAngle: padDeg, sort: spec.sort })
  const ranks = arcs.map((a) => a.rank)
  ctx.textBaseline = 'middle'
  const labelUs: number[] = []
  arcs.forEach((a, i) => {
    let b0 = a.a0
    let b1 = a.a1
    let q0 = r0
    let q1 = R
    let off = 0
    let alpha = spec.highlight !== undefined && spec.highlight !== i ? 0.35 : 1
    let lu = clamp01((uM - 0.8) / 0.2)
    if (preset === 'clock') {
      const lim = start + sweep * E(uM)
      b1 = Math.min(a.a1, lim)
      lu = clamp01(((lim - a.a1) / Math.max(1e-6, sweep)) * 6)
    } else if (preset === 'radial') {
      const e = Math.max(0, easeOutBack(uM))
      q0 = r0 * e
      q1 = R * e
    } else if (preset === 'pop') {
      const ui = itemU(uM, ranks[i], n, D)
      const e = E(ui)
      off = 0.04 * R * (1 - e)
      alpha *= clamp01(ui * 3)
      q1 = R * (0.9 + 0.1 * e)
      lu = popU(ui)
    } else {
      const e = E(uM)
      b0 = start + e * (a.a0 - start)
      b1 = start + e * (a.a1 - start)
    }
    labelUs.push(lu)
    if (b1 - b0 <= 1e-6 || q1 <= 0.5 || alpha <= 0) return
    const mid = (a.a0 + a.a1) / 2
    ctx.globalAlpha = alpha
    ctx.fillStyle = nd.colors[0][i] ?? pal[i % pal.length]
    ctx.beginPath()
    arcSector(ctx, cx + off * Math.sin(mid), cy - off * Math.cos(mid), q0, q1, b0, b1, { cornerRadius: rc, padAngle: a.pad })
    ctx.fill()
  })
  ctx.globalAlpha = 1
  // 外标签 + 引导线（echarts：p1 在圆周，p2 = p1 + n·0.1R，p3 水平 0.2R；每侧按 y 排开防重叠）
  if (mode !== 'none') {
    const lineH = fs * 1.25
    const items = arcs.map((a, i) => {
      const mid = (a.a0 + a.a1) / 2
      const right = Math.sin(mid) >= 0
      const p1 = polar(cx, cy, R, mid)
      const p2 = polar(cx, cy, R * 1.1, mid)
      return { i, right, p1, p2, y: p2.y }
    })
    for (const side of [true, false]) {
      const list = items.filter((it) => it.right === side && values[it.i] > 0).sort((a, b) => a.y - b.y)
      for (let k = 1; k < list.length; k += 1) list[k].y = Math.max(list[k].y, list[k - 1].y + lineH)
      const over = list.length ? list[list.length - 1].y - (box.y + box.h - lineH / 2) : 0
      if (over > 0) for (const it of list) it.y -= over
      for (let k = list.length - 2; k >= 0; k -= 1) list[k].y = Math.min(list[k].y, list[k + 1].y - lineH)
    }
    items.forEach((it) => {
      const lu = labelUs[it.i]
      if (lu <= 0 || values[it.i] <= 0) return
      const sx = it.right ? 1 : -1
      const x3 = cx + sx * R * 1.3
      ctx.globalAlpha = lu
      ctx.strokeStyle = withAlpha(ink, 0.6)
      ctx.lineWidth = Math.max(1, S * 0.0015)
      ctx.beginPath()
      ctx.moveTo(it.p1.x, it.p1.y)
      ctx.lineTo(it.p2.x, it.p2.y)
      ctx.lineTo(it.p2.x + (x3 - it.p2.x) * 0.3, it.y)
      ctx.lineTo(x3, it.y)
      ctx.stroke()
      ctx.fillStyle = ink
      ctx.textAlign = it.right ? 'left' : 'right'
      setFont(ctx, fs, 500, family)
      ctx.fillText(texts[it.i], x3 + sx * R * 0.03, it.y + 0.02 * S * (1 - lu))
    })
    ctx.globalAlpha = 1
  }
  // 环心总数（计数动画）
  if (donut && r0 > fs) {
    const e = E(uM)
    const total = countLabel(0, values.reduce((s, v) => s + v, 0), e, fmt)
    const size = fitFont(ctx, total, r0 * 1.5, r0 * 0.5, 700, family)
    ctx.globalAlpha = clamp01(uM * 4)
    ctx.fillStyle = ink
    ctx.textAlign = 'center'
    setFont(ctx, size, 700, family)
    ctx.fillText(total, cx, cy + size * 0.2)
    setFont(ctx, Math.max(fs * 0.7, size * 0.36), 500, family)
    ctx.fillStyle = withAlpha(ink, 0.7)
    ctx.fillText(spec.centerLabel ?? '总计', cx, cy - size * 0.62)
  }
  ctx.restore()
}

/**
 * 画一个图表。box = 图表区域（px，当前用户坐标）；u = 入场进度 0..1（整个入场窗口，线性时间；内部按相位模型分配：
 * 坐标轴 0–25 %、图形 25–100 %、逐项错开、数值标签 ≥ 0.85 弹出）；env.S = 画面短边 px。u = 1 即完成态。
 */
export function drawChart(ctx: CanvasRenderingContext2D, spec: ChartSpec, box: Box, u: number, env: { S: number; t: number; seed?: number }): void {
  if (!spec || !CHART_TYPES[spec.type] || !(box.w > 1 && box.h > 1)) return
  const uu = clamp01(num(u, 1))
  if (spec.type === 'scatter') return drawScatter(ctx, spec, box, uu, env)
  const nd = normalizeData(spec)
  if (!nd.labels.length) return
  if (spec.type === 'pie' || spec.type === 'donut') drawPie(ctx, spec, box, uu, env, nd)
  else drawCartesian(ctx, spec, box, uu, env, nd)
}

// ── 数据贴纸：进度 / 仪表 / 条形仪表 / 迷你折线 / KPI ────────────────────

export interface ProgressSpec {
  kind?: 'ring' | 'bar' | 'spinner'
  value?: number
  /** 多环（从外到内） */
  values?: number[]
  min?: number
  /** 默认：value > 1 时 100，否则 1 */
  max?: number
  color?: string
  colors?: string[]
  track?: string
  /** 环 / 条粗细（S 的比例）；默认按盒子 */
  thickness?: number
  /** true = 显示百分比；字符串 = 自定义文字；false 不显示 */
  label?: boolean | string
  format?: NumberFormat
  ink?: string
  glow?: boolean
  font?: string
  ease?: EaseSpec
}

/** 进度环 / 进度条 / 无限转圈（Material）。u = 入场进度（值从 0 长到 value）；spinner 用 env.t 转 */
export function drawProgress(ctx: CanvasRenderingContext2D, spec: ProgressSpec, box: Box, u: number, env: { S: number; t: number; seed?: number }): void {
  const kind = spec.kind ?? 'ring'
  const ink = spec.ink ?? '#FFFFFF'
  const family = spec.font ?? DEFAULT_FONT
  const e = easeOr(spec.ease, easeOutCubic)(clamp01(num(u, 1)))
  const pctOf = (v: number): number => {
    const min = num(spec.min, 0)
    const max = num(spec.max, v > 1 ? 100 : 1)
    return max > min ? clamp01((v - min) / (max - min)) : 0
  }
  const base = spec.color ?? '#3A86FF'
  const cx = box.x + box.w / 2
  const cy = box.y + box.h / 2
  const m = Math.min(box.w, box.h)
  ctx.save()
  ctx.setLineDash([])
  if (kind === 'spinner') {
    const th = num(spec.thickness, 0) > 0 ? num(spec.thickness, 0) * env.S : 0.1 * m
    const R = m / 2 - th / 2
    const C = 125.66
    const k = TAU / C
    const phase = (((env.t % 1.5) + 1.5) % 1.5) / 1.5
    let vis: number
    let offU: number
    if (phase < 0.5) {
      const q = easeInOutCubic(phase / 0.5)
      vis = 1 + 89 * q
      offU = 35 * q
    } else {
      const q = easeInOutCubic((phase - 0.5) / 0.5)
      vis = 90
      offU = 35 + 89 * q
    }
    const rot = (TAU * env.t) / 2
    ctx.strokeStyle = spec.track ?? withAlpha(base, 0.15)
    ctx.lineWidth = th
    ctx.beginPath()
    ctx.arc(cx, cy, R, 0, TAU)
    ctx.stroke()
    ctx.strokeStyle = base
    ctx.lineCap = 'round'
    ctx.beginPath()
    const a0 = rot + offU * k - Math.PI / 2
    ctx.arc(cx, cy, R, a0, a0 + vis * k)
    ctx.stroke()
    ctx.restore()
    return
  }
  const vals = spec.values && spec.values.length ? spec.values : [num(spec.value, 0)]
  const cols = spec.colors && spec.colors.length ? spec.colors : [base, ...CATEGORICAL.vivid]
  if (kind === 'bar') {
    const h = num(spec.thickness, 0) > 0 ? Math.min(box.h, num(spec.thickness, 0) * env.S) : box.h
    const y = cy - h / 2
    const shown = pctOf(vals[0]) * e
    const col = cols[0]
    ctx.fillStyle = spec.track ?? withAlpha(col, 0.18)
    ctx.beginPath()
    roundedBar(ctx, box.x, y, box.w, h, { radius: h / 2, skipBase: false })
    ctx.fill()
    const fw = shown * box.w
    if (fw > 0.3) {
      ctx.save()
      const track = new Path2D()
      roundedBar(track, box.x, y, box.w, h, { radius: h / 2, skipBase: false })
      ctx.clip(track)
      const bw = Math.max(fw, h)
      ctx.fillStyle = col
      ctx.beginPath()
      roundedBar(ctx, box.x + fw - bw, y, bw, h, { radius: h / 2, skipBase: false })
      ctx.fill()
      if (spec.glow !== false && shown < 1) {
        const g = ctx.createRadialGradient(box.x + fw - h / 2, cy, 0, box.x + fw - h / 2, cy, h * 1.2)
        g.addColorStop(0, withAlpha('#FFFFFF', 0.55))
        g.addColorStop(1, withAlpha('#FFFFFF', 0))
        ctx.fillStyle = g
        ctx.fillRect(box.x + fw - h * 1.7, y, h * 1.7, h)
      }
      ctx.restore()
    }
    if (spec.label !== false) {
      const text = typeof spec.label === 'string' ? spec.label : formatNumber(shown, { mode: 'pct', decimals: 0 })
      setFont(ctx, h * 0.6, 600, family)
      const tw = ctx.measureText(text).width
      ctx.textBaseline = 'middle'
      if (fw > tw + h) {
        ctx.fillStyle = textOnFill(col)
        ctx.textAlign = 'right'
        ctx.fillText(text, box.x + fw - h * 0.4, cy)
      } else {
        ctx.fillStyle = ink
        ctx.textAlign = 'left'
        ctx.fillText(text, box.x + fw + h * 0.4, cy)
      }
    }
    ctx.restore()
    return
  }
  // ring（多环：从外到内）
  const th = num(spec.thickness, 0) > 0 ? num(spec.thickness, 0) * env.S : (vals.length > 1 ? 0.07 : 0.09) * m
  const gap = th * 0.25
  ctx.lineWidth = th
  vals.forEach((v, i) => {
    const r = m / 2 - th / 2 - i * (th + gap)
    if (r <= th / 2) return
    const col = cols[i % cols.length]
    ctx.strokeStyle = spec.track ?? withAlpha(col, 0.18)
    ctx.lineCap = 'butt'
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, TAU)
    ctx.stroke()
    const shown = pctOf(v) * e
    if (shown <= 0.0005) return
    ctx.strokeStyle = col
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + TAU * shown)
    ctx.stroke()
  })
  if (spec.label !== false) {
    const inner = m / 2 - vals.length * (th + gap)
    const text = typeof spec.label === 'string' ? spec.label : spec.format ? countLabel(0, vals[0], e, spec.format) : formatNumber(pctOf(vals[0]) * e, { mode: 'pct', decimals: 0 })
    const size = fitFont(ctx, text, inner * 1.5, inner * 0.62, 700, family)
    setFont(ctx, size, 700, family)
    ctx.fillStyle = ink
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, cx, cy + size * 0.04)
  }
  ctx.restore()
}

export interface GaugeSpec {
  value: number
  min?: number
  max?: number
  shape?: 'gauge' | 'dial' | 'half' | 'circle'
  thresholds?: ThresholdSpec | ThresholdStep[]
  colorMode?: string
  color?: string
  track?: string
  /** > 0 = LED 分段 */
  segments?: number
  glow?: boolean
  spotlight?: boolean
  /** 单色时的锥形渐变（lighten + 色相 +20° → darken） */
  gradient?: boolean
  /** 名称（数值下方） */
  label?: string
  format?: NumberFormat
  ink?: string
  font?: string
  ease?: EaseSpec
  /** 起点值（从 neutral 到 value 画弧） */
  neutral?: number
  /** dial 刻度 / 指针（shape dial 默认 true） */
  ticks?: boolean
}

const GAUGE_SHAPES: Record<string, [number, number]> = { gauge: [-110, 220], dial: [-135, 270], half: [-90, 180], circle: [0, 360] }

/** 仪表盘（grafana 几何）：值从 min 动到 value（easeOutCubic），数字同步计数；阈值 / 连续色给弧着色 */
export function drawGauge(ctx: CanvasRenderingContext2D, spec: GaugeSpec, box: Box, u: number, _env: { S: number; t: number; seed?: number }): void {
  const shape = GAUGE_SHAPES[spec.shape ?? 'gauge'] ? spec.shape ?? 'gauge' : 'gauge'
  const [startDeg, sweepDeg] = GAUGE_SHAPES[shape]
  const endDeg = startDeg + sweepDeg
  const s = Math.sin(rad(Math.min(endDeg, 180) - 90))
  let R = Math.min(box.w / 2, box.h / (1 + s))
  const cx = box.x + box.w / 2
  let cy = box.y + (box.h - R * (1 + s)) / 2 + R
  // 非整圆：圆头会伸出弧端，R 收 th/4（顶部对齐不变）
  if (shape !== 'circle') {
    const th0 = 0.133 * R
    R -= th0 / 4
    cy -= th0 / 4
  }
  const th = 0.133 * R
  const r = R - th / 2
  if (r <= 1) return
  const min = num(spec.min, 0)
  const max = num(spec.max, 100)
  const e = easeOr(spec.ease, easeOutCubic)(clamp01(num(u, 1)))
  const v = lerp(min, num(spec.value, min), e)
  const pct = max > min ? clamp01((v - min) / (max - min)) : 0
  const ink = spec.ink ?? '#FFFFFF'
  const family = spec.font ?? DEFAULT_FONT
  const colOf = (x: number): string => colorFor(x, { min, max, thresholds: spec.thresholds, colorMode: spec.colorMode, color: spec.color ?? '#5794F2' })
  const col = colOf(v)
  const a0 = rad(startDeg)
  const sw = rad(sweepDeg)
  const cv = (a: number): number => a - Math.PI / 2
  ctx.save()
  ctx.setLineDash([])
  ctx.lineWidth = th
  ctx.lineCap = shape === 'circle' ? 'butt' : 'round'
  ctx.strokeStyle = spec.track ?? withAlpha(ink, 0.12)
  const nSeg = Math.max(0, Math.round(num(spec.segments, 0)))
  if (nSeg > 0) {
    const N = Math.max(1, Math.min(nSeg, Math.floor((r * sw) / 4)))
    const gap = rad(0.1 * Math.max(sweepDeg / 1.5 / N, 2))
    const segA = sw / N
    ctx.lineCap = 'butt'
    for (let j = 0; j < N; j += 1) {
      const sv = min + ((max - min) * j) / N
      const lit = v > sv || (j === 0 && v > min)
      ctx.strokeStyle = lit ? colOf(sv + (max - min) / N / 2) : spec.track ?? withAlpha(ink, 0.12)
      ctx.beginPath()
      ctx.arc(cx, cy, r, cv(a0 + j * segA + gap / 2), cv(a0 + (j + 1) * segA - gap / 2))
      ctx.stroke()
    }
  } else {
    ctx.beginPath()
    ctx.arc(cx, cy, r, cv(a0), cv(a0 + sw))
    ctx.stroke()
    const from = spec.neutral !== undefined && max > min ? clamp01((spec.neutral - min) / (max - min)) : 0
    const b0 = a0 + sw * Math.min(from, pct)
    const b1 = a0 + sw * Math.max(from, pct)
    if (b1 - b0 > 1e-4) {
      let stroke: string | CanvasGradient = col
      const capA = th / (2 * r)
      if (spec.gradient && !spec.thresholds && typeof ctx.createConicGradient === 'function') {
        const g = ctx.createConicGradient(cv(a0) - capA, cx, cy)
        const frac = Math.min(1, (sw + 2 * capA) / TAU)
        g.addColorStop(0, rotateHue(lighten(col, 0.1), 20))
        g.addColorStop(frac * 0.6, darken(col, 0.05))
        g.addColorStop(frac, darken(col, 0.05))
        stroke = g
      }
      ctx.save()
      if (spec.glow !== false) {
        ctx.shadowColor = withAlpha(col, 0.8)
        ctx.shadowBlur = 2 * (0.75 + 0.08 * th)
      }
      ctx.strokeStyle = stroke
      ctx.beginPath()
      ctx.arc(cx, cy, r, cv(b0), cv(b1))
      ctx.stroke()
      ctx.restore()
      if (spec.spotlight) {
        const tip = polar(cx, cy, r, b1 + capA * 0.5)
        const g = ctx.createRadialGradient(tip.x, tip.y, 0, tip.x, tip.y, 1.5 * th)
        g.addColorStop(0, withAlpha(lighten(col, 0.35), 0.85))
        g.addColorStop(1, withAlpha(lighten(col, 0.35), 0))
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.arc(tip.x, tip.y, 1.5 * th, 0, TAU)
        ctx.fill()
      }
    }
  }
  // dial：刻度 + 风筝指针
  const dial = spec.ticks ?? shape === 'dial'
  if (dial) {
    const rt = R - th - 0.04 * R
    ctx.strokeStyle = withAlpha(ink, 0.8)
    ctx.lineCap = 'butt'
    for (let j = 0; j <= 50; j += 1) {
      const a = a0 + (sw * j) / 50
      const major = j % 5 === 0
      const len = major ? 0.1 * R : 0.06 * R
      ctx.lineWidth = major ? 0.03 * R : 0.01 * R
      const p = polar(cx, cy, rt, a)
      const q = polar(cx, cy, rt - len, a)
      ctx.beginPath()
      ctx.moveTo(p.x, p.y)
      ctx.lineTo(q.x, q.y)
      ctx.stroke()
      if (major && j % 10 === 0) {
        const lp = polar(cx, cy, rt - 0.1 * R - 0.12 * R, a)
        setFont(ctx, 0.1 * R, 500, family)
        ctx.fillStyle = withAlpha(ink, 0.75)
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(axisFormat(Math.max(Math.abs(min), Math.abs(max)), (max - min) / 5, spec.format).format(min + ((max - min) * j) / 50), lp.x, lp.y)
      }
    }
    const pa = a0 + sw * pct
    const uX = Math.sin(pa)
    const uY = -Math.cos(pa)
    const w = 0.06 * R
    ctx.fillStyle = col
    ctx.beginPath()
    ctx.moveTo(cx + uX * 0.6 * R, cy + uY * 0.6 * R)
    ctx.lineTo(cx - uY * w, cy + uX * w)
    ctx.lineTo(cx - uX * w * 2, cy - uY * w * 2)
    ctx.lineTo(cx + uY * w, cy - uX * w)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = ink
    ctx.beginPath()
    ctx.arc(cx, cy, 0.06 * R * 0.6, 0, TAU)
    ctx.fill()
  }
  // 数值文字（与弧同一缓动计数）
  const fmt = spec.format ?? {}
  const text = countLabel(min, num(spec.value, min), e, fmt)
  const size = fitFont(ctx, text, 2 * r - th - r / 7, 0.36 * r, 700, family)
  const nameH = spec.label ? Math.min(0.2 * r, size * 0.45) : 0
  let ty = cy
  if (shape === 'half') ty = cy - size * 0.45
  else if (shape === 'gauge') ty = cy - (size + nameH) / 4 + size * 0.1
  else if (dial) ty = cy + 0.42 * R
  setFont(ctx, dial ? size * 0.6 : size, 700, family)
  ctx.fillStyle = spec.thresholds || spec.colorMode ? col : ink
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, cx, ty)
  if (spec.label) {
    setFont(ctx, nameH, 500, family)
    ctx.fillStyle = withAlpha(ink, 0.65)
    ctx.fillText(spec.label, cx, ty + (dial ? size * 0.6 : size) * 0.55 + nameH * 0.6)
  }
  ctx.restore()
}

export interface BarGaugeSpec {
  value: number
  min?: number
  max?: number
  mode?: 'gradient' | 'basic' | 'lcd'
  orientation?: 'h' | 'v'
  thresholds?: ThresholdSpec | ThresholdStep[]
  colorMode?: string
  color?: string
  showUnfilled?: boolean
  showValue?: boolean
  format?: NumberFormat
  ink?: string
  font?: string
  ease?: EaseSpec
}

/** 条形仪表（grafana bar gauge）：gradient（渐变铺满轨道、条露出）/ basic（半透明 + 实色前沿）/ lcd（逐格点亮） */
export function drawBarGauge(ctx: CanvasRenderingContext2D, spec: BarGaugeSpec, box: Box, u: number, _env: { S: number; t: number; seed?: number }): void {
  const min = num(spec.min, 0)
  const max = num(spec.max, 100)
  const e = easeOr(spec.ease, easeOutCubic)(clamp01(num(u, 1)))
  const v = lerp(min, num(spec.value, min), e)
  const pct = max > min ? clamp01((v - min) / (max - min)) : 0
  const vert = spec.orientation === 'v'
  const ink = spec.ink ?? '#FFFFFF'
  const family = spec.font ?? DEFAULT_FONT
  const colOf = (x: number): string => colorFor(x, { min, max, thresholds: spec.thresholds, colorMode: spec.colorMode, color: spec.color ?? '#73BF69' })
  const col = colOf(v)
  const text = countLabel(min, num(spec.value, min), e, spec.format ?? {})
  const showValue = spec.showValue !== false
  ctx.save()
  ctx.textBaseline = 'middle'
  // 数值文字区
  let bar: Box = { ...box }
  let fsz = 0
  if (showValue) {
    if (vert) {
      const th = clamp(0.1 * box.h, 8, box.h * 0.3)
      fsz = fitFont(ctx, text, box.w, th * 0.85, 700, family)
      bar = { x: box.x, y: box.y + th, w: box.w, h: box.h - th }
    } else {
      fsz = Math.min(box.h * 0.7, fitFont(ctx, text, box.w * 0.2, box.h * 0.7, 700, family))
      setFont(ctx, fsz, 700, family)
      const tw = Math.max(Math.min(0.2 * box.w, ctx.measureText(text).width + fsz), ctx.measureText(text).width + 0.4 * fsz)
      bar = { x: box.x, y: box.y, w: box.w - tw, h: box.h }
    }
  }
  const len = vert ? bar.h : bar.w
  const thick = vert ? bar.w : bar.h
  const rr = 0.02 * thick
  const cell = (a: number, b: number): Box => (vert ? { x: bar.x, y: bar.y + bar.h - b, w: bar.w, h: b - a } : { x: bar.x + a, y: bar.y, w: b - a, h: bar.h })
  if (spec.showUnfilled !== false && spec.mode !== 'lcd') {
    ctx.fillStyle = withAlpha(ink, 0.07)
    ctx.beginPath()
    roundedBar(ctx, bar.x, bar.y, bar.w, bar.h, { radius: rr, skipBase: false })
    ctx.fill()
  }
  const fillLen = pct * len
  if (spec.mode === 'lcd') {
    const pitch = len / 20
    const gap = pitch / 6
    const cells = Math.max(1, Math.floor(len / pitch))
    for (let j = 0; j < cells; j += 1) {
      const cv = min + ((max - min) * (j + 0.5)) / cells
      const c = colOf(cv)
      const b = cell(j * pitch + gap / 2, (j + 1) * pitch - gap / 2)
      const lit = cv - (max - min) / cells / 2 <= v && v > min
      if (lit) {
        const g = ctx.createRadialGradient(b.x + b.w / 2, b.y + b.h / 2, 0, b.x + b.w / 2, b.y + b.h / 2, Math.max(b.w, b.h) / 2)
        g.addColorStop(0.1, withAlpha(c, 0.95))
        g.addColorStop(1, withAlpha(c, 0.55))
        ctx.fillStyle = g
      } else ctx.fillStyle = withAlpha(c, 0.18)
      ctx.beginPath()
      roundedBar(ctx, b.x, b.y, b.w, b.h, { radius: rr, skipBase: false })
      ctx.fill()
    }
  } else if (fillLen > 0.3) {
    const b = cell(0, fillLen)
    if (spec.mode === 'basic') {
      ctx.fillStyle = withAlpha(col, 0.35)
      ctx.beginPath()
      roundedBar(ctx, b.x, b.y, b.w, b.h, { radius: rr, skipBase: false })
      ctx.fill()
      ctx.fillStyle = col
      const edge = 0.04 * thick
      const eb = vert ? { x: b.x, y: b.y, w: b.w, h: Math.min(edge, b.h) } : { x: b.x + b.w - Math.min(edge, b.w), y: b.y, w: Math.min(edge, b.w), h: b.h }
      ctx.fillRect(eb.x, eb.y, eb.w, eb.h)
    } else {
      const g = vert ? ctx.createLinearGradient(0, bar.y + bar.h, 0, bar.y) : ctx.createLinearGradient(bar.x, 0, bar.x + bar.w, 0)
      if (spec.thresholds) {
        const steps = (Array.isArray(spec.thresholds) ? spec.thresholds : spec.thresholds.steps).slice().sort((p, q) => stepV(p) - stepV(q))
        steps.forEach((st, k) => {
          const next = steps[k + 1]
          const at0 = k === 0 ? 0 : clamp01((stepV(st) - min) / (max - min))
          const at1 = next ? clamp01((stepV(next) - min) / (max - min)) : 1
          g.addColorStop(at0, st.color)
          g.addColorStop(at1, st.color)
        })
      } else {
        g.addColorStop(0, withAlpha(col, 0.35))
        g.addColorStop(1, col)
      }
      ctx.fillStyle = g
      ctx.beginPath()
      roundedBar(ctx, b.x, b.y, b.w, b.h, { radius: rr, skipBase: false })
      ctx.fill()
    }
  }
  if (showValue) {
    setFont(ctx, fsz, 700, family)
    ctx.fillStyle = col
    if (vert) {
      ctx.textAlign = 'center'
      ctx.fillText(text, box.x + box.w / 2, box.y + (bar.y - box.y) / 2)
    } else {
      ctx.textAlign = 'right'
      ctx.fillText(text, box.x + box.w, box.y + box.h / 2)
    }
  }
  ctx.restore()
}

export interface SparklineSpec {
  data: number[]
  color?: string
  fill?: 'none' | 'area'
  /** 线宽（S 的比例，默认 0.006） */
  lineWidth?: number
  /** 高亮点下标（默认最后一个；−1 不画） */
  highlight?: number
  min?: number
  max?: number
  curve?: CurveKind
  ease?: EaseSpec
}

/** 迷你折线：无坐标轴，trim 画出 + 面积裁剪到 x ≤ phaseX·w，高亮点最后弹出 */
export function drawSparkline(ctx: CanvasRenderingContext2D, spec: SparklineSpec, box: Box, u: number, env: { S: number; t: number; seed?: number }): void {
  const d = (spec.data ?? []).filter((v) => Number.isFinite(v))
  if (d.length < 2) return
  const S = env.S
  const lw = num(spec.lineWidth, 0.006) * S
  const dot = 0.006 * S
  const lo = Math.min(...d)
  const hi = Math.max(...d)
  const span = hi - lo || Math.abs(hi) || 1
  const y0 = num(spec.min, lo - 0.05 * span)
  const y1 = num(spec.max, hi + 0.05 * span)
  const pad = dot + lw / 2
  const ys = scaleLinear({ domain: [y0, y1], range: [box.y + box.h - pad, box.y + pad] })
  const xs = (i: number): number => box.x + pad + ((box.w - 2 * pad) * i) / (d.length - 1)
  const pts = d.map((v, i) => P(xs(i), ys(v)))
  const flat = flatten(curvePath(pts, spec.curve ?? 'horizontalBezier'))
  const L = polyLen(flat)
  const phase = easeOr(spec.ease, easeInOutCubic)(clamp01(num(u, 1)))
  if (phase <= 0) return
  const pre = polyPrefix(flat, L * phase)
  const col = spec.color ?? '#73BF69'
  ctx.save()
  if (spec.fill === 'area') {
    const g = ctx.createLinearGradient(0, box.y, 0, box.y + box.h)
    g.addColorStop(0, withAlpha(col, 0.2))
    g.addColorStop(1, withAlpha(col, 0))
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.moveTo(pre.pts[0].x, box.y + box.h)
    for (const p of pre.pts) ctx.lineTo(p.x, p.y)
    ctx.lineTo(pre.head.x, box.y + box.h)
    ctx.closePath()
    ctx.fill()
  }
  ctx.strokeStyle = col
  ctx.lineWidth = lw
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  pre.pts.forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
  ctx.stroke()
  const hiIdx = spec.highlight === undefined ? d.length - 1 : spec.highlight
  if (hiIdx >= 0 && hiIdx < d.length) {
    const reach = (pts[hiIdx].x - box.x) / Math.max(1, box.w)
    const du = clamp01((phase - reach + 0.001) / 0.08 + (phase >= 1 ? 1 : 0))
    if (du > 0) {
      ctx.fillStyle = col
      ctx.beginPath()
      ctx.arc(pts[hiIdx].x, pts[hiIdx].y, dot * Math.max(0, easeOutBack(du)), 0, TAU)
      ctx.fill()
    }
  }
  ctx.restore()
}

export interface StatSpec {
  value: number
  /** 起始值（计数起点，默认 0） */
  from?: number
  title?: string
  /** 变化量（▲ / ▼ 徽章）；deltaFormat 默认 pct */
  delta?: number
  deltaFormat?: NumberFormat
  sparkline?: number[]
  format?: NumberFormat
  color?: string
  thresholds?: ThresholdSpec | ThresholdStep[]
  /** value = 彩色数字（默认）/ background = 彩色底板 / none */
  colorMode?: 'value' | 'background' | 'none'
  ink?: string
  font?: string
  locale?: 'zh' | 'intl'
  ease?: EaseSpec
}

/** KPI 大数字：标题 + 计数数字（终值小数位固定）+ ▲/▼ 徽章 + 迷你折线（先画出再弹末点） */
export function drawStat(ctx: CanvasRenderingContext2D, spec: StatSpec, box: Box, u: number, env: { S: number; t: number; seed?: number }): void {
  const S = env.S
  const ink = spec.ink ?? '#FFFFFF'
  const family = spec.font ?? DEFAULT_FONT
  const e = easeOr(spec.ease, easeOutCubic)(clamp01(num(u, 1)))
  const target = num(spec.value, 0)
  const col = spec.thresholds ? colorFor(target, { thresholds: spec.thresholds, color: spec.color }) : spec.color ?? '#73BF69'
  const mode = spec.colorMode ?? 'value'
  const pad = 0.06 * Math.min(box.w, box.h)
  const wide = box.w / box.h > 2.5
  ctx.save()
  ctx.textBaseline = 'middle'
  if (mode === 'background') {
    const g = ctx.createLinearGradient(box.x, box.y, box.x + box.w, box.y + box.h)
    g.addColorStop(0, rotateHue(darken(col, 0.12), 8))
    g.addColorStop(1, rotateHue(darken(col, 0.04), -8))
    ctx.fillStyle = g
    ctx.beginPath()
    roundedBar(ctx, box.x, box.y, box.w, box.h, { radius: pad, skipBase: false })
    ctx.fill()
  }
  const inner: Box = { x: box.x + pad, y: box.y + pad, w: box.w - 2 * pad, h: box.h - 2 * pad }
  const chartBand = spec.sparkline && spec.sparkline.length > 1 ? (wide ? 0.5 : 0.25) : 0
  if (chartBand > 0) {
    const cb: Box = { x: inner.x, y: inner.y + inner.h * (1 - chartBand), w: inner.w, h: inner.h * chartBand }
    const lineCol = mode === 'background' ? lighten(col, 0.25) : col
    drawSparkline(ctx, { data: spec.sparkline as number[], color: lineCol, fill: 'area' }, cb, clamp01(num(u, 1) * 1.15), env)
  }
  const titleH = spec.title ? (wide ? inner.h * 0.3 : inner.h * 0.15) : 0
  const valueText = countLabel(num(spec.from, 0), target, e, spec.format ?? {})
  const valueArea: Box = wide
    ? { x: inner.x + inner.w * 0.4, y: inner.y, w: inner.w * 0.6, h: inner.h * (1 - chartBand) }
    : { x: inner.x, y: inner.y + titleH, w: inner.w, h: inner.h * (1 - chartBand) - titleH }
  const finalText = formatNumber(target, spec.format ?? {})
  const widest = finalText.length >= valueText.length ? finalText : valueText
  const hasDelta = spec.delta !== undefined && Number.isFinite(spec.delta)
  const dtext = hasDelta ? formatNumber(Math.abs(spec.delta as number), spec.deltaFormat ?? { mode: 'pct', digits: 2 }) : ''
  // 先按整宽估字号，再扣掉徽章宽度重算（徽章字号 max(valueFont/2.5, 0.03 S)）
  let vsize = fitFont(ctx, widest, valueArea.w * 0.98, valueArea.h * 0.8, 700, family)
  if (hasDelta) {
    const badgeW = (bf: number): number => {
      setFont(ctx, bf, 600, family)
      return bf * 0.9 + ctx.measureText(dtext).width + bf * 0.6
    }
    const bw = badgeW(Math.max(vsize / 2.5, 0.03 * S))
    vsize = fitFont(ctx, widest, Math.max(valueArea.w * 0.4, valueArea.w * 0.98 - bw), valueArea.h * 0.8, 700, family)
  }
  if (spec.title) {
    const tsize = Math.min(vsize * 0.7, fitFont(ctx, spec.title, wide ? inner.w * 0.38 : inner.w, titleH * 0.85, 500, family))
    setFont(ctx, tsize, 500, family)
    ctx.fillStyle = withAlpha(mode === 'background' ? textOnFill(col) : ink, 0.75)
    ctx.textAlign = 'left'
    ctx.fillText(spec.title, inner.x, wide ? inner.y + valueArea.h / 2 : inner.y + titleH / 2)
  }
  setFont(ctx, vsize, 700, family)
  ctx.fillStyle = mode === 'value' ? col : mode === 'background' ? textOnFill(col) : ink
  ctx.textAlign = 'left'
  const vy = valueArea.y + valueArea.h / 2
  ctx.fillText(valueText, valueArea.x, vy)
  if (hasDelta && spec.delta !== undefined) {
    const vw = ctx.measureText(widest).width
    const bf = Math.max(vsize / 2.5, 0.03 * S)
    const dcol = trendColor(spec.delta, { locale: spec.locale })
    const ax = valueArea.x + vw + bf / 3 + bf * 0.2
    const a = clamp01((num(u, 1) - 0.6) / 0.4)
    ctx.globalAlpha = a
    ctx.fillStyle = dcol
    const as = vsize / 3
    ctx.beginPath()
    if (spec.delta >= 0) {
      ctx.moveTo(ax, vy - as * 0.3)
      ctx.lineTo(ax + as / 2, vy - as * 0.3 - as * 0.8)
      ctx.lineTo(ax + as, vy - as * 0.3)
    } else {
      ctx.moveTo(ax, vy - as * 0.9)
      ctx.lineTo(ax + as / 2, vy - as * 0.9 + as * 0.8)
      ctx.lineTo(ax + as, vy - as * 0.9)
    }
    ctx.closePath()
    ctx.fill()
    setFont(ctx, bf, 600, family)
    ctx.fillText(dtext, ax + as + bf / 3, vy - as * 0.5)
  }
  ctx.restore()
}
