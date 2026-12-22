/**
 * 缓动注册表 + 统一的缓动写法（ease-spec 语法）。
 *
 * 一个缓动就是 `(p) => number`：输入 p∈[0,1]（调用方负责夹紧），输出不夹紧（可以过冲）。
 * 除「往返型」缓动（wiggle / yoyo / thereAndBack…，两端都是 0）外保证 f(0)=0、f(1)=1。
 *
 * 写法（字符串 / 数组 / 对象三种，全部解析一次后缓存）：
 *   "linear" "hold" "easeOutBack" "cubic.out" "back.out(2.2)" "elastic.out(1,0.35)" "power.inOut(3)"
 *   "cubic-bezier(.16,1,.3,1)"  [0.34,1.56,0.64,1]  "steps(6)" "steps(4,jump-none)"
 *   "spring(bounce=0.3)" "spring(wobbly)" "spring(k=300,c=10)" "wiggle(8,easeOut)"
 *   "reverse(expo.in)" "squish(0.2,0.8,cubic.out)" "bez(0,0,-0.5,-0.5,1,1,1)"
 *   "linear(0, 0.25 40%, 1)" "curve(M0,0 C0.2,0 0.1,1.2 1,1)"  {type:"rough", points:20, seed:3}
 * 裸族名 = `.out`（GSAP 规则）。认不出的名字是**校验错误**（附最接近的 5 个名字），
 * 不再像旧实现那样悄悄退回 smoothstep。
 *
 * 旧名字保持原义（兼容优先于 CSS 一致性）：`ease` = smoothstep，`easeIn/Out/InOut` = 二次，
 * `hold` = 停在左值，`spring`（裸写）= 1 − e^(−6.5p)·cos(9.5p)。要精确的 CSS 曲线用 `css.*`。
 *
 * 来源：GSAP / anime / Motion / react-spring / Velocity / manim / dynamics.js / mo.js（报告 01–06、09、16b、22、24、25）。
 */

import { rand } from './random'
import { springEase, springPreset, type SpringParams } from './spring'

export type EaseFn = (p: number) => number
export type EaseSpec = string | readonly number[] | { type: string;[key: string]: unknown }

export interface EaseInfo {
  fn: EaseFn
  /** 往返型：两端都是 0（值 = 起点 + (终点−起点)·f，最后回到起点） */
  returns: boolean
}

export class EaseError extends Error { }

export const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v)
export const smoothstep: EaseFn = (p) => p * p * (3 - 2 * p)
export const smootherstep: EaseFn = (p) => p * p * p * (p * (p * 6 - 15) + 10)
const linearFn: EaseFn = (p) => p

/** 旧版 MotionDoc 的 19 个缓动名（存量文档里只会出现这些） */
export const LEGACY_EASES = [
  'linear',
  'ease',
  'easeIn',
  'easeOut',
  'easeOutBack',
  'hold',
  'easeInOut',
  'easeInCubic',
  'easeOutCubic',
  'easeInOutCubic',
  'easeOutQuart',
  'easeInOutQuart',
  'easeOutExpo',
  'easeInOutExpo',
  'easeInBack',
  'easeInOutBack',
  'easeOutElastic',
  'easeOutBounce',
  'spring'
] as const

// ── 三次贝塞尔 ───────────────────────────────────────────────────────

const bezierCache = new Map<string, EaseFn>()

/**
 * CSS cubic-bezier(x1,y1,x2,y2)：x 夹到 [0,1]，y 不限（可过冲）。
 * 求 x→t：11 点表 + 线性猜测 → 牛顿迭代 ≤8 次（斜率 ≥1e−3 且误差 >1e−7）→ 否则二分 ≤20 次。
 */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): EaseFn {
  const ax1 = clamp01(x1)
  const ax2 = clamp01(x2)
  const key = `${ax1},${y1},${ax2},${y2}`
  const hit = bezierCache.get(key)
  if (hit) return hit
  if (ax1 === y1 && ax2 === y2) return linearFn
  const cx = 3 * ax1
  const bx = 3 * (ax2 - ax1) - cx
  const axx = 1 - cx - bx
  const cy = 3 * y1
  const by = 3 * (y2 - y1) - cy
  const ayy = 1 - cy - by
  const sx = (t: number): number => ((axx * t + bx) * t + cx) * t
  const sy = (t: number): number => ((ayy * t + by) * t + cy) * t
  const dx = (t: number): number => (3 * axx * t + 2 * bx) * t + cx
  const table = new Float64Array(11)
  for (let i = 0; i <= 10; i += 1) table[i] = sx(i / 10)
  const solve = (x: number): number => {
    let i = 0
    while (i < 9 && table[i + 1] <= x) i += 1
    const span = table[i + 1] - table[i]
    let t = (i + (span > 1e-12 ? (x - table[i]) / span : 0)) / 10
    for (let it = 0; it < 8; it += 1) {
      const err = sx(t) - x
      if (Math.abs(err) <= 1e-7) return t
      const d = dx(t)
      if (Math.abs(d) < 1e-3) break
      t -= err / d
    }
    let lo = 0
    let hi = 1
    t = clamp01(t)
    for (let it = 0; it < 20; it += 1) {
      const v = sx(t)
      if (Math.abs(v - x) <= 1e-7) break
      if (v < x) lo = t
      else hi = t
      t = (lo + hi) / 2
    }
    return t
  }
  const fn: EaseFn = (p) => (p <= 0 ? 0 : p >= 1 ? 1 : sy(solve(p)))
  if (bezierCache.size > 512) bezierCache.clear()
  bezierCache.set(key, fn)
  return fn
}

/** CSS steps(n, jump)：jump = end（默认）/ start / none / both / round（Velocity） */
export function stepsEase(n: number, jump = 'end'): EaseFn {
  const j = jump.toLowerCase().replace(/^jump-?/, '')
  let steps = Math.max(1, Math.round(n))
  if (j === 'round') return (p) => (p >= 1 ? 1 : Math.round(p * steps) / steps)
  if (j === 'none' && steps < 2) steps = 2
  const J = j === 'none' ? steps - 1 : j === 'both' ? steps + 1 : steps
  const early = j === 'start' || j === 'both'
  return (p) => {
    if (p >= 1) return 1
    let k = Math.floor(p * steps)
    if (early) k += 1
    return Math.max(0, Math.min(J, k)) / J
  }
}

// ── Penner 族 ───────────────────────────────────────────────────────

type Dir = 'in' | 'out' | 'inOut' | 'outIn'

const bounceOut: EaseFn = (p) => {
  const n = 7.5625
  const d = 2.75
  if (p < 1 / d) return n * p * p
  if (p < 2 / d) {
    const q = p - 1.5 / d
    return n * q * q + 0.75
  }
  if (p < 2.5 / d) {
    const q = p - 2.25 / d
    return n * q * q + 0.9375
  }
  const q = p - 2.625 / d
  return n * q * q + 0.984375
}

function elasticOut(a: number, P: number): EaseFn {
  const A = Math.max(1, a)
  const S = (P / (2 * Math.PI)) * Math.asin(1 / A)
  return (p) => (p <= 0 ? 0 : p >= 1 ? 1 : A * Math.pow(2, -10 * p) * Math.sin(((p - S) * 2 * Math.PI) / P) + 1)
}

function elasticInOut(a: number, P: number): EaseFn {
  const A = Math.max(1, a)
  const S = (P / (2 * Math.PI)) * Math.asin(1 / A)
  return (p) => {
    if (p <= 0) return 0
    if (p >= 1) return 1
    const q = 2 * p - 1
    const s = Math.sin(((q - S) * 2 * Math.PI) / P)
    return q < 0 ? -0.5 * A * Math.pow(2, 10 * q) * s : 0.5 * A * Math.pow(2, -10 * q) * s + 1
  }
}

const FAMILIES = ['linear', 'power', 'quad', 'cubic', 'quart', 'quint', 'sine', 'expo', 'circ', 'back', 'elastic', 'bounce'] as const
type Family = (typeof FAMILIES)[number]

const FAMILY_ALIAS: Record<string, Family> = {
  linear: 'linear',
  power: 'power',
  quad: 'quad',
  cubic: 'cubic',
  quart: 'quart',
  quint: 'quint',
  strong: 'quint',
  sine: 'sine',
  sin: 'sine',
  expo: 'expo',
  exp: 'expo',
  circ: 'circ',
  circle: 'circ',
  back: 'back',
  elastic: 'elastic',
  bounce: 'bounce'
}

function inForm(fam: Family, n: number, s: number): EaseFn {
  switch (fam) {
    case 'linear':
      return linearFn
    case 'power':
    case 'quad':
    case 'cubic':
    case 'quart':
    case 'quint':
      return (p) => Math.pow(Math.max(0, p), n)
    case 'sine':
      return (p) => 1 - Math.cos((Math.PI * p) / 2)
    case 'expo':
      return (p) => (p <= 0 ? 0 : Math.pow(2, 10 * p - 10))
    case 'circ':
      return (p) => 1 - Math.sqrt(Math.max(0, 1 - clamp01(p) * clamp01(p)))
    case 'back':
      return (p) => p * p * ((s + 1) * p - s)
    case 'bounce':
      return (p) => 1 - bounceOut(1 - p)
    case 'elastic':
      return linearFn
  }
}

function withDir(f: EaseFn, dir: Dir, out?: EaseFn): EaseFn {
  const o = out ?? ((p: number) => 1 - f(1 - p))
  switch (dir) {
    case 'in':
      return f
    case 'out':
      return o
    case 'inOut':
      return (p) => (p < 0.5 ? f(2 * p) / 2 : 1 - f(2 - 2 * p) / 2)
    case 'outIn':
      return (p) => (p < 0.5 ? o(2 * p) / 2 : 0.5 + f(2 * p - 1) / 2)
  }
}

function familyEase(fam: Family, dir: Dir, args: { n?: number; s?: number; a?: number; P?: number }): EaseFn {
  const exps: Record<string, number> = { quad: 2, cubic: 3, quart: 4, quint: 5 }
  if (fam === 'linear') return linearFn
  if (fam === 'elastic') {
    const a = args.a ?? 1
    const P = args.P ?? (dir === 'inOut' ? 0.45 : 0.3)
    const out = elasticOut(a, P)
    const inn: EaseFn = (p) => 1 - out(1 - p)
    if (dir === 'inOut') return elasticInOut(a, P)
    return withDir(inn, dir, out)
  }
  if (fam === 'bounce') return withDir(inForm('bounce', 0, 0), dir, bounceOut)
  if (fam === 'back') {
    const s = args.s ?? 1.70158
    if (dir === 'inOut') return withDir(inForm('back', 0, s * 1.525), 'inOut')
    return withDir(inForm('back', 0, s), dir)
  }
  const n = fam === 'power' ? args.n ?? 2 : exps[fam] ?? 2
  const f = inForm(fam, n, 0)
  if (fam === 'expo') {
    const out: EaseFn = (p) => (p >= 1 ? 1 : 1 - Math.pow(2, -10 * p))
    if (dir === 'inOut') {
      return (p) =>
        p <= 0 ? 0 : p >= 1 ? 1 : p < 0.5 ? Math.pow(2, 20 * p - 10) / 2 : (2 - Math.pow(2, -20 * p + 10)) / 2
    }
    return withDir(f, dir, out)
  }
  return withDir(f, dir)
}

// ── 命名贝塞尔 ───────────────────────────────────────────────────────

/** 命名的三次贝塞尔（全部解析为 cubic-bezier） */
export const NAMED_BEZIERS: Record<string, readonly [number, number, number, number]> = {
  'css.ease': [0.25, 0.1, 0.25, 1],
  'css.easeIn': [0.42, 0, 1, 1],
  'css.easeOut': [0, 0, 0.58, 1],
  'css.easeInOut': [0.42, 0, 0.58, 1],
  'md.standard': [0.4, 0, 0.2, 1],
  'md.decelerate': [0, 0, 0.2, 1],
  'md.accelerate': [0.4, 0, 1, 1],
  'md.sharp': [0.4, 0, 0.6, 1],
  'ui.enter': [0.16, 1, 0.3, 1],
  'ui.move': [0.65, 0, 0.35, 1],
  'ui.pop': [0.34, 1.56, 0.64, 1],
  'ui.smoothOut': [0.22, 1, 0.36, 1],
  'ui.swift': [0.2, 0.8, 0.2, 1],
  'ui.shutter': [0.76, 0, 0.24, 1],
  'ui.tiles': [0.45, 0, 0.55, 1],
  'ui.minorSpring': [0.76, 0.34, 0.38, 1.64],
  'ui.slow': [0.405, 0, 0.025, 1],
  'lg.out': [0, 0, 0.25, 1],
  reveal: [0.5, 0, 0, 1],
  'back.css.in': [0.6, -0.28, 0.735, 0.045],
  'back.css.out': [0.175, 0.885, 0.32, 1.275],
  'back.css.inOut': [0.68, -0.55, 0.265, 1.55],
  'motion.backOut': [0.33, 1.53, 0.69, 0.99],
  'zoom.in': [0.55, 0.055, 0.675, 0.19],
  'zoom.out': [0.175, 0.885, 0.32, 1],
  'loader.pulse': [0.2, 0.68, 0.18, 1.08],
  'loader.clip': [0.09, 0.57, 0.49, 0.9],
  'loader.ripple': [0.21, 0.53, 0.56, 0.8],
  'loader.anticip': [0.7, -0.13, 0.22, 0.86],
  'loader.pulseOut': [0.85, 0.25, 0.37, 0.85],
  'loader.rapid': [0.11, 0.49, 0.38, 0.78],
  'loader.rise': [0.15, 0.46, 0.9, 0.6],
  'penner.easeInSine': [0.47, 0, 0.745, 0.715],
  'penner.easeOutSine': [0.39, 0.575, 0.565, 1],
  'penner.easeInOutSine': [0.445, 0.05, 0.55, 0.95],
  'penner.easeInQuad': [0.55, 0.085, 0.68, 0.53],
  'penner.easeOutQuad': [0.25, 0.46, 0.45, 0.94],
  'penner.easeInOutQuad': [0.455, 0.03, 0.515, 0.955],
  'penner.easeInCubic': [0.55, 0.055, 0.675, 0.19],
  'penner.easeOutCubic': [0.215, 0.61, 0.355, 1],
  'penner.easeInOutCubic': [0.645, 0.045, 0.355, 1],
  'penner.easeInQuart': [0.895, 0.03, 0.685, 0.22],
  'penner.easeOutQuart': [0.165, 0.84, 0.44, 1],
  'penner.easeInOutQuart': [0.77, 0, 0.175, 1],
  'penner.easeInQuint': [0.755, 0.05, 0.855, 0.06],
  'penner.easeOutQuint': [0.23, 1, 0.32, 1],
  'penner.easeInOutQuint': [0.86, 0, 0.07, 1],
  'penner.easeInExpo': [0.95, 0.05, 0.795, 0.035],
  'penner.easeOutExpo': [0.19, 1, 0.22, 1],
  'penner.easeInOutExpo': [1, 0, 0, 1],
  'penner.easeInCirc': [0.6, 0.04, 0.98, 0.335],
  'penner.easeOutCirc': [0.075, 0.82, 0.165, 1],
  'penner.easeInOutCirc': [0.785, 0.135, 0.15, 0.86]
}

/** 转场节奏预设：(缓动, 秒) */
export const TRANSITION_TIMINGS: Record<string, { ease: string; sec: number }> = {
  't.snappy': { ease: 'quint.inOut', sec: 0.2 },
  't.smooth': { ease: 'cubic.inOut', sec: 0.4 },
  't.gentle': { ease: 'sine.inOut', sec: 0.6 },
  't.dramatic': { ease: 'quart.inOut', sec: 0.5 },
  't.instant': { ease: 'expo.inOut', sec: 0.15 },
  't.luxe': { ease: 'quad.inOut', sec: 0.7 }
}

const norm = (name: string): string => name.toLowerCase().replace(/[-_\s]/g, '')

const NAMED_BEZIER_KEYS = new Map<string, readonly [number, number, number, number]>(
  Object.entries(NAMED_BEZIERS).map(([k, v]) => [norm(k), v])
)

/** 名字别名 → 规范写法（查找键 = 小写并去掉 - _ 空格） */
const ALIASES: Record<string, string> = {
  none: 'linear',
  power0: 'linear',
  linearity: 'linear',
  ease: 'smooth',
  smoothstep: 'smooth',
  default: 'smooth',
  swing: 'sine.inOut',
  easein: 'quad.in',
  in: 'quad.in',
  easeout: 'quad.out',
  out: 'quad.out',
  easeinout: 'quad.inOut',
  inout: 'quad.inOut',
  smootherstep: 'smoother',
  'manim.smooth': 'smoother',
  easesmoother: 'smoother',
  step: 'hold',
  steps: 'hold',
  step1: 'hold',
  stepend: 'steps(1,end)',
  stepstart: 'steps(1,start)',
  step0: 'steps(1,start)',
  sin: 'sine.in',
  exp: 'expo.in',
  circle: 'circ.in',
  lingering: 'squish(0,0.8,linear)'
}
for (const [k, v] of Object.entries(TRANSITION_TIMINGS)) ALIASES[norm(k)] = v.ease

const DIRS: Record<string, Dir> = {
  in: 'in',
  out: 'out',
  inout: 'inOut',
  outin: 'outIn',
  easein: 'in',
  easeout: 'out',
  easeinout: 'inOut',
  easeoutin: 'outIn'
}

const FAMILY_RE = '(quad|cubic|quart|quint|strong|sine|sin|expo|exp|circ|circle|back|elastic|bounce)'
const PENNER_A = new RegExp(`^(?:ease)?(in|out|inout|outin)${FAMILY_RE}$`)
const PENNER_B = new RegExp(`^${FAMILY_RE}(in|out|inout|outin)$`)

/** 把一个（无括号的）名字拆成 族 + 方向；认不出返回 null */
function splitFamily(key: string): { fam: Family; dir: Dir; n?: number } | null {
  let m = PENNER_A.exec(key)
  if (m) return { fam: FAMILY_ALIAS[m[2]], dir: DIRS[m[1]] }
  m = PENNER_B.exec(key)
  if (m) return { fam: FAMILY_ALIAS[m[1]], dir: DIRS[m[2]] }
  let famPart = key
  let dir: Dir = 'out'
  const dot = key.lastIndexOf('.')
  if (dot > 0) {
    const d = DIRS[key.slice(dot + 1)]
    if (!d) return null
    dir = d
    famPart = key.slice(0, dot)
  }
  const pm = /^power(\d)$/.exec(famPart)
  if (pm) {
    const n = Number(pm[1]) + 1
    return n <= 1 ? { fam: 'linear', dir } : { fam: 'power', dir, n }
  }
  const fam = FAMILY_ALIAS[famPart]
  if (!fam) return null
  // Remotion 的 sin / exp / circle 裸写是 .in
  if (dot < 0 && (famPart === 'sin' || famPart === 'exp' || famPart === 'circle')) dir = 'in'
  return { fam, dir }
}

// ── 带参数的调用 ─────────────────────────────────────────────────────

type Kind = 'num' | 'ease' | 'ident' | 'bool'
interface ParamDef {
  n: string
  k: Kind
  d?: number | string | boolean
  alias?: string[]
  /** 必填（没有默认值且不能省略） */
  req?: boolean
}
type Bound = Record<string, unknown>
interface CallDef {
  params: ParamDef[]
  /** 多余的位置参数全部当数字收进 rest（bez） */
  rest?: boolean
  make: (a: Bound) => EaseInfo
}

const numOf = (a: Bound, k: string): number => a[k] as number
const easeOf = (a: Bound, k: string): EaseInfo => a[k] as EaseInfo
const identOf = (a: Bound, k: string): string => String(a[k] ?? '')
const boolOf = (a: Bound, k: string): boolean => Boolean(a[k])
const plain = (fn: EaseFn): EaseInfo => ({ fn, returns: false })
const smoothInfo: EaseInfo = plain(smoothstep)
/** 去了再回：前半程走 f，后半程倒放 */
const there =
  (f: EaseFn): EaseFn =>
    (p) =>
      f(p < 0.5 ? 2 * p : 2 - 2 * p)

function bernstein(cs: number[]): EaseFn {
  const n = cs.length - 1
  const binom: number[] = [1]
  for (let k = 1; k <= n; k += 1) binom[k] = (binom[k - 1] * (n - k + 1)) / k
  return (p) => {
    let y = 0
    for (let k = 0; k <= n; k += 1) y += binom[k] * Math.pow(1 - p, n - k) * Math.pow(p, k) * cs[k]
    return y
  }
}

/** 过 (x_i, y_i) 的分段线性（x 单调） */
function polyline(xs: number[], ys: number[]): EaseFn {
  return (p) => {
    if (p <= xs[0]) return ys[0]
    const last = xs.length - 1
    if (p >= xs[last]) return ys[last]
    let lo = 0
    let hi = last
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if (xs[mid] <= p) lo = mid
      else hi = mid
    }
    const span = xs[hi] - xs[lo]
    return span > 1e-12 ? ys[lo] + ((ys[hi] - ys[lo]) * (p - xs[lo])) / span : ys[hi]
  }
}

const wiggleEnvelope = (env: string): { fn: EaseFn; sign: number } => {
  const outB = cubicBezier(0.7, 0, 0.6, 1)
  const inOutA = cubicBezier(0.225, 0, 0.541, 1)
  const inOutB = cubicBezier(0.36, 0, 0.281, 1)
  switch (norm(env)) {
    case 'uniform':
      return { fn: () => 1, sign: 1 }
    case 'easeinout':
      return { fn: (p) => (p < 0.444 ? inOutA(p / 0.444) : 1 - inOutB((p - 0.444) / 0.556)), sign: 1 }
    case 'anticipate':
      return { fn: (p) => 1 - outB(p), sign: -1 }
    default:
      return { fn: (p) => 1 - outB(p), sign: 1 }
  }
}

function dynGravity(bounciness: number, elasticity: number, returns: boolean): EaseFn {
  const r = Math.max(0.01, Math.min(bounciness / 1250, 0.8))
  const e = elasticity / 1000
  const N = Math.max(1, Math.ceil(Math.log(0.001) / (2 * Math.log(r))))
  let S = 0
  for (let k = 1; k <= N; k += 1) S += Math.pow(r, k)
  const len0 = returns ? 1 / (1 + S) : 2 / (1 + 2 * S)
  const segs: Array<{ a: number; len: number; H: number }> = []
  let a = returns ? 0 : -len0 / 2
  for (let k = 0; k <= N + 1; k += 1) {
    const len = len0 * Math.pow(r, k)
    const H = Math.pow(e, k)
    if (a >= 1 || (k > 0 && Math.pow(e, k - 1) <= 0.001)) break
    segs.push({ a, len, H })
    a += len
  }
  return (t) => {
    for (const s of segs) {
      if (t >= s.a && t <= s.a + s.len) {
        const w = (2 * (t - s.a)) / s.len - 1
        return returns ? s.H * (1 - w * w) : 1 - s.H * (1 - w * w)
      }
    }
    return returns ? 0 : 1
  }
}

const SPRING_PARAM_NAMES = [
  'preset',
  'bounce',
  'k',
  'c',
  'm',
  'v0',
  'stiffness',
  'damping',
  'mass',
  'velocity',
  'tension',
  'friction',
  'period',
  'dampingRatio',
  'zeta',
  'frequency',
  'duration',
  'visualDuration',
  'overshoot',
  'clamp',
  'overdamp'
]

const CALLS: Record<string, CallDef> = {
  cubicbezier: {
    params: [
      { n: 'x1', k: 'num', req: true },
      { n: 'y1', k: 'num', req: true },
      { n: 'x2', k: 'num', req: true },
      { n: 'y2', k: 'num', req: true }
    ],
    make: (a) => plain(cubicBezier(numOf(a, 'x1'), numOf(a, 'y1'), numOf(a, 'x2'), numOf(a, 'y2')))
  },
  steps: {
    params: [
      { n: 'n', k: 'num', d: 4 },
      { n: 'jump', k: 'ident', d: 'end' }
    ],
    make: (a) => plain(stepsEase(numOf(a, 'n'), identOf(a, 'jump')))
  },
  power: {
    params: [{ n: 'n', k: 'num', d: 2 }],
    make: (a) => plain(familyEase('power', 'out', { n: numOf(a, 'n') }))
  },
  wiggle: {
    params: [
      { n: 'n', k: 'num', d: 10, alias: ['wiggles', 'count'] },
      { n: 'env', k: 'ident', d: 'easeOut', alias: ['type'] },
      { n: 'seed', k: 'num', d: 0 }
    ],
    make: (a) => {
      const n = Math.max(1, numOf(a, 'n'))
      const env = identOf(a, 'env')
      if (norm(env) === 'random') {
        const seed = numOf(a, 'seed')
        const count = Math.max(1, Math.round(n))
        const xs = [0]
        const ys = [0]
        for (let k = 0; k < count; k += 1) {
          xs.push((k + 0.5) / count)
          ys.push(2 * rand(seed, k, 3) - 1)
        }
        xs.push(1)
        ys.push(0)
        return {
          fn: (p) => {
            if (p <= 0 || p >= 1) return 0
            let i = 0
            while (i < xs.length - 2 && xs[i + 1] <= p) i += 1
            const u = (p - xs[i]) / (xs[i + 1] - xs[i])
            return ys[i] + (ys[i + 1] - ys[i]) * smoothstep(u)
          },
          returns: true
        }
      }
      const { fn: envFn, sign } = wiggleEnvelope(env)
      return { fn: (p) => (p <= 0 || p >= 1 ? 0 : sign * envFn(p) * Math.sin(Math.PI * n * p)), returns: true }
    }
  },
  wobbleto: {
    params: [
      { n: 'n', k: 'num', d: 3 },
      { n: 'env', k: 'ident', d: 'easeOut' },
      { n: 'amp', k: 'num' }
    ],
    make: (a) => {
      const n = Math.max(1, Math.round(numOf(a, 'n')))
      const env = norm(identOf(a, 'env'))
      const table: Record<string, { f: EaseFn; amp: number; sign: number }> = {
        easeout: { f: (p) => 1 - p, amp: 0.16, sign: 1 },
        easeinout: { f: (p) => Math.sin(Math.PI * p), amp: 0.08, sign: 1 },
        uniform: { f: () => 1, amp: 0.14, sign: 1 },
        anticipate: { f: (p) => 1 - p, amp: 0.12, sign: -1 }
      }
      const e = table[env] ?? table.easeout
      const amp = typeof a.amp === 'number' ? (a.amp as number) : e.amp
      return plain((p) => (p <= 0 ? 0 : p >= 1 ? 1 : p + e.sign * e.f(p) * amp * Math.sin(2 * Math.PI * n * p)))
    }
  },
  anticipate: {
    params: [{ n: 's', k: 'num', d: 1.70158 }],
    make: (a) => {
      const s = numOf(a, 's')
      const backIn = inForm('back', 0, s)
      const k = 1 - Math.pow(2, -10)
      return plain((p) => (p < 0.5 ? 0.5 * backIn(2 * p) : 0.5 + (0.5 * (1 - Math.pow(2, -10 * (2 * p - 1)))) / k))
    }
  },
  slowmo: {
    params: [
      { n: 'L', k: 'num', d: 0.7, alias: ['linearRatio'] },
      { n: 'power', k: 'num', d: 0.7 },
      { n: 'yoyo', k: 'bool', d: false }
    ],
    make: (a) => {
      const L = clamp01(numOf(a, 'L'))
      const pw = numOf(a, 'power')
      const yoyo = boolOf(a, 'yoyo')
      const p1 = (1 - L) / 2
      const p3 = p1 + L
      const fn: EaseFn = (p) => {
        const r = p + (0.5 - p) * pw
        if (p < p1) {
          const q = 1 - p / p1
          return yoyo ? 1 - q * q : r - q * q * q * q * r
        }
        if (p > p3) {
          const q = (p - p3) / p1
          return yoyo ? (p >= 1 ? 0 : 1 - q * q) : r + (p - r) * q * q * q * q
        }
        return yoyo ? 1 : r
      }
      return { fn, returns: yoyo }
    }
  },
  exposcale: {
    params: [
      { n: 'from', k: 'num', d: 1 },
      { n: 'to', k: 'num', d: 2 },
      { n: 'e', k: 'ease', d: 'linear' }
    ],
    make: (a) => {
      const from = numOf(a, 'from')
      const to = numOf(a, 'to')
      const e = easeOf(a, 'e').fn
      if (!(from > 0 && to > 0) || Math.abs(to - from) < 1e-9) return plain(e)
      const l = Math.log(to / from)
      return plain((p) => (from * Math.exp(l * e(p)) - from) / (to - from))
    }
  },
  rough: {
    params: [
      { n: 'points', k: 'num', d: 20 },
      { n: 'strength', k: 'num', d: 1 },
      { n: 'taper', k: 'ident', d: 'none' },
      { n: 'clamp', k: 'bool', d: false },
      { n: 'seed', k: 'num', d: 0 },
      { n: 'template', k: 'ease', d: 'linear' }
    ],
    make: (a) => {
      const pts = Math.max(2, Math.min(200, Math.round(numOf(a, 'points'))))
      const strength = numOf(a, 'strength')
      const taper = norm(identOf(a, 'taper'))
      const clampIt = boolOf(a, 'clamp')
      const seed = numOf(a, 'seed')
      const tpl = easeOf(a, 'template').fn
      const tap = (x: number): number =>
        taper === 'out' ? (1 - x) * (1 - x) : taper === 'in' ? x * x : taper === 'both' ? (x < 0.5 ? 0.5 * (2 * x) ** 2 : 0.5 * (2 * (1 - x)) ** 2) : 1
      const list: Array<[number, number]> = [[0, 0]]
      for (let i = 1; i < pts; i += 1) {
        const x = clamp01((i + 0.8 * (rand(seed, i, 1) - 0.5)) / pts)
        const b = 0.4 * strength * tap(x)
        let y = tpl(x) + (rand(seed, i, 2) * b - b / 2)
        if (clampIt) y = clamp01(y)
        list.push([x, y])
      }
      list.push([1, 1])
      list.sort((u, v) => u[0] - v[0])
      return plain(polyline(list.map((q) => q[0]), list.map((q) => q[1])))
    }
  },
  irregular: {
    params: [
      { n: 'n', k: 'num', d: 10 },
      { n: 'randomness', k: 'num', d: 1 },
      { n: 'seed', k: 'num', d: 0 }
    ],
    make: (a) => {
      const len = Math.max(3, Math.round(numOf(a, 'n')))
      const rnd = numOf(a, 'randomness')
      const seed = numOf(a, 'seed')
      const total = len - 1
      const ys = [0]
      for (let i = 1; i < total; i += 1) {
        const sp = i / total
        const next = (i + 1) / total
        const v = sp * (1 - rnd) + (sp + (next - sp) * rand(seed, i, 5)) * rnd
        ys.push(Math.max(ys[i - 1], Math.min(1, v)))
      }
      ys.push(1)
      return plain(polyline(ys.map((_, i) => i / total), ys))
    }
  },
  bez: {
    params: [],
    rest: true,
    make: (a) => {
      const cs = (a.rest as number[]) ?? []
      if (cs.length < 2) throw new EaseError('bez(...) 至少要 2 个控制值，例如 bez(0,0,1.5,1.5,1,1)')
      if (cs.length > 9) throw new EaseError('bez(...) 最多 9 个控制值')
      return plain(bernstein(cs))
    }
  },
  reverse: { params: [{ n: 'e', k: 'ease' }], make: (a) => mod(easeOf(a, 'e'), (f) => (p) => 1 - f(1 - p)) },
  mirror: {
    params: [{ n: 'e', k: 'ease' }],
    make: (a) => mod(easeOf(a, 'e'), (f) => (p) => (p < 0.5 ? f(2 * p) / 2 : 1 - f(2 - 2 * p) / 2))
  },
  outin: {
    params: [{ n: 'e', k: 'ease' }],
    make: (a) => mod(easeOf(a, 'e'), (f) => (p) => (p < 0.5 ? (1 - f(1 - 2 * p)) / 2 : 0.5 + f(2 * p - 1) / 2))
  },
  squish: {
    params: [
      { n: 'a', k: 'num', d: 0.4 },
      { n: 'b', k: 'num', d: 0.6 },
      { n: 'e', k: 'ease', d: 'smooth' }
    ],
    make: (a) => {
      const lo = numOf(a, 'a')
      const hi = Math.max(lo + 1e-6, numOf(a, 'b'))
      return mod(easeOf(a, 'e'), (f) => (p) => (p < lo ? f(0) : p > hi ? f(1) : f((p - lo) / (hi - lo))))
    }
  },
  bias: {
    params: [
      { n: 'e', k: 'ease' },
      { n: 'r', k: 'num', d: 0 }
    ],
    make: (a) => {
      const r = Math.max(-1, Math.min(1, numOf(a, 'r')))
      return mod(easeOf(a, 'e'), (f) => (p) => f(2 * (1 - p) * p * (0.5 + r / 2) + p * p))
    }
  },
  yoyo: {
    params: [{ n: 'e', k: 'ease', d: 'smoother' }],
    make: (a) => ({ fn: there(easeOf(a, 'e').fn), returns: true })
  },
  timescale: {
    params: [
      { n: 'e', k: 'ease' },
      { n: 'k', k: 'num', d: 1 }
    ],
    make: (a) => {
      const k = Math.max(1e-6, numOf(a, 'k'))
      return mod(easeOf(a, 'e'), (f) => (p) => f(Math.min(1, p * k)))
    }
  },
  runningstart: {
    params: [{ n: 'pull', k: 'num', d: -0.5 }],
    make: (a) => plain(bernstein([0, 0, numOf(a, 'pull'), numOf(a, 'pull'), 1, 1, 1]))
  },
  overshoot: {
    params: [{ n: 'pull', k: 'num', d: 1.5 }],
    make: (a) => plain(bernstein([0, 0, numOf(a, 'pull'), numOf(a, 'pull'), 1, 1]))
  },
  notquitethere: {
    params: [
      { n: 'e', k: 'ease', d: 'smoother' },
      { n: 'prop', k: 'num', d: 0.7 }
    ],
    make: (a) => {
      const prop = numOf(a, 'prop')
      return mod(easeOf(a, 'e'), (f) => (p) => prop * f(p))
    }
  },
  expdecay: {
    params: [{ n: 'tau', k: 'num', d: 0.1 }],
    make: (a) => {
      const tau = Math.max(1e-3, numOf(a, 'tau'))
      const k = 1 - Math.exp(-1 / tau)
      return plain((p) => (1 - Math.exp(-p / tau)) / k)
    }
  },
  thereandback: {
    params: [{ n: 'e', k: 'ease', d: 'smoother' }],
    make: (a) => ({ fn: there(easeOf(a, 'e').fn), returns: true })
  },
  thereandbackpause: {
    params: [{ n: 'pause', k: 'num', d: 1 / 3 }],
    make: (a) => {
      const pause = Math.max(0, Math.min(0.95, numOf(a, 'pause')))
      const k = 2 / (1 - pause)
      return {
        fn: (p) => (p < 0.5 - pause / 2 ? smootherstep(clamp01(k * p)) : p < 0.5 + pause / 2 ? 1 : smootherstep(clamp01(k - k * p))),
        returns: true
      }
    }
  },
  'dyn.spring': {
    params: [
      { n: 'frequency', k: 'num', d: 300 },
      { n: 'friction', k: 'num', d: 200 },
      { n: 'anticipationSize', k: 'num', d: 0 },
      { n: 'anticipationStrength', k: 'num', d: 0 }
    ],
    make: (a) => {
      const w = Math.max(1, numOf(a, 'frequency') / 20)
      const kd = (numOf(a, 'friction') / 100) * Math.log(20) - Math.log(10)
      const s = Math.max(0, Math.min(0.9, numOf(a, 'anticipationSize') / 1000))
      const c = numOf(a, 'anticipationStrength') / 500
      const th0 = Math.acos(1 / (1 + c))
      return plain((t) => {
        if (t <= 0) return 0
        if (t >= 1) return 1
        if (t < s) {
          const v = (s - t) / s
          return 1 - (1 + c * v) * Math.cos(v * th0)
        }
        const u = (t - s) / (1 - s)
        return 1 - Math.exp(-kd * u) * (1 - u) * Math.cos(w * (t - s))
      })
    }
  },
  'dyn.bounce': {
    params: [
      { n: 'frequency', k: 'num', d: 300 },
      { n: 'friction', k: 'num', d: 200 }
    ],
    make: (a) => {
      const w = Math.max(1, numOf(a, 'frequency') / 20)
      const kd = (numOf(a, 'friction') / 100) * Math.log(20) - Math.log(10)
      return { fn: (t) => (t <= 0 || t >= 1 ? 0 : Math.exp(-kd * t) * (1 - t) * Math.sin(w * t)), returns: true }
    }
  },
  'dyn.gravity': {
    params: [
      { n: 'bounciness', k: 'num', d: 400 },
      { n: 'elasticity', k: 'num', d: 200 },
      { n: 'returns', k: 'bool', d: false }
    ],
    make: (a) => {
      const ret = boolOf(a, 'returns')
      return { fn: dynGravity(numOf(a, 'bounciness'), numOf(a, 'elasticity'), ret), returns: ret }
    }
  },
  'dyn.forcewithgravity': {
    params: [
      { n: 'bounciness', k: 'num', d: 400 },
      { n: 'elasticity', k: 'num', d: 200 }
    ],
    make: (a) => ({ fn: dynGravity(numOf(a, 'bounciness'), numOf(a, 'elasticity'), true), returns: true })
  },
  'dyn.easeinout': {
    params: [{ n: 'friction', k: 'num', d: 500 }],
    make: (a) => {
      const f = Math.max(0, Math.min(920, numOf(a, 'friction'))) / 1000
      return plain(cubicBezier(0.92 - f, 0, 0.08 + f, 1))
    }
  },
  'remotion.elastic': {
    params: [{ n: 'b', k: 'num', d: 1, alias: ['bounciness'] }],
    make: (a) => {
      const b = numOf(a, 'b')
      return plain((p) => 1 - Math.pow(Math.cos((p * Math.PI) / 2), 3) * Math.cos(p * b * Math.PI))
    }
  },
  spring: {
    params: SPRING_PARAM_NAMES.map((n) => ({ n, k: n === 'preset' || n === 'overdamp' ? 'ident' : n === 'clamp' ? 'bool' : 'num' }) as ParamDef),
    make: (a) => {
      const sp: Record<string, unknown> = {}
      for (const [k, v] of Object.entries(a)) if (v !== undefined && k !== 'rest') sp[k] = v
      if (typeof sp.preset === 'string') {
        const hit = springPreset(sp.preset)
        if (!hit) throw new EaseError(`spring 预设「${sp.preset}」不存在；可用 classic gentle wobbly stiff slow molasses smooth snappy bouncy plate pop heavy jelly noWobble`)
      }
      return plain(springEase(sp as SpringParams))
    }
  }
}

// anime 的 in(p) / out(p) / inOut(p) / outIn(p) = power 族；power.in(n) 等同
for (const [key, dir] of [
  ['in', 'in'],
  ['out', 'out'],
  ['inout', 'inOut'],
  ['outin', 'outIn']
] as const) {
  const def: CallDef = {
    params: [{ n: 'n', k: 'num', d: 1.68, alias: ['exponent'] }],
    make: (a) => plain(familyEase('power', dir, { n: numOf(a, 'n') }))
  }
  CALLS[`power.${key}`] = def
  CALLS[key] = def
}
CALLS.bezier = CALLS.cubicbezier

/** spring(0.3) 的位置参数：数字 = bounce，名字 = 预设 */
function springPositional(args: RawArg[]): RawArg[] {
  return args.map((arg, i) => {
    if (arg.key || i > 0) return arg
    if (typeof arg.raw === 'number') return { key: 'bounce', raw: arg.raw }
    return { key: 'preset', raw: arg.raw }
  })
}

function mod(inner: EaseInfo, wrap: (f: EaseFn) => EaseFn): EaseInfo {
  return { fn: wrap(inner.fn), returns: inner.returns }
}

// ── 解析 ────────────────────────────────────────────────────────────

interface RawArg {
  key?: string
  raw: unknown
}

function splitTop(src: string): string[] {
  const out: string[] = []
  let depth = 0
  let cur = ''
  for (const ch of src) {
    if (ch === '(' || ch === '[' || ch === '{') depth += 1
    else if (ch === ')' || ch === ']' || ch === '}') depth -= 1
    if (ch === ',' && depth === 0) {
      out.push(cur)
      cur = ''
    } else cur += ch
  }
  if (cur.trim() || out.length) out.push(cur)
  return out.map((s) => s.trim())
}

const NUM_RE = /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i

function rawArgs(inner: string): RawArg[] {
  if (!inner.trim()) return []
  return splitTop(inner).map((part) => {
    const named = /^([A-Za-z_][\w.]*)\s*=\s*([\s\S]+)$/.exec(part)
    const key = named ? named[1] : undefined
    const text = (named ? named[2] : part).trim().replace(/^['"]|['"]$/g, '')
    if (!text) throw new EaseError(`参数列表里有空参数：(${inner})`)
    return { key, raw: NUM_RE.test(text) ? Number(text) : text }
  })
}

function coerce(fnName: string, p: ParamDef, raw: unknown): unknown {
  switch (p.k) {
    case 'num': {
      const v = typeof raw === 'number' ? raw : typeof raw === 'string' && NUM_RE.test(raw.trim()) ? Number(raw) : NaN
      if (!Number.isFinite(v)) throw new EaseError(`${fnName}() 的参数 ${p.n} 要是数字，收到「${String(raw)}」`)
      return v
    }
    case 'bool':
      if (typeof raw === 'boolean') return raw
      if (raw === 1 || raw === 'true' || raw === 'yes') return true
      if (raw === 0 || raw === 'false' || raw === 'no') return false
      throw new EaseError(`${fnName}() 的参数 ${p.n} 要是 true/false`)
    case 'ident':
      if (typeof raw !== 'string' && typeof raw !== 'number') throw new EaseError(`${fnName}() 的参数 ${p.n} 要是名字`)
      return String(raw)
    case 'ease':
      return compileEase(raw as EaseSpec)
  }
}

function bind(fnName: string, def: CallDef, args: RawArg[]): Bound {
  const out: Bound = {}
  const rest: number[] = []
  let pos = 0
  for (const arg of args) {
    let pd: ParamDef | undefined
    if (arg.key) {
      const kk = norm(arg.key)
      pd = def.params.find((p) => norm(p.n) === kk || p.alias?.some((al) => norm(al) === kk))
      if (!pd) {
        const names = def.params.map((p) => p.n).join(', ')
        throw new EaseError(`${fnName}() 没有参数「${arg.key}」${names ? `；可用：${names}` : ''}`)
      }
    } else {
      pd = def.params[pos]
      pos += 1
      if (!pd) {
        if (def.rest) {
          const v = typeof arg.raw === 'number' ? arg.raw : Number(arg.raw)
          if (!Number.isFinite(v)) throw new EaseError(`${fnName}() 的参数要是数字，收到「${String(arg.raw)}」`)
          rest.push(v)
          continue
        }
        throw new EaseError(`${fnName}() 最多 ${def.params.length} 个参数`)
      }
    }
    out[pd.n] = coerce(fnName, pd, arg.raw)
  }
  for (const p of def.params) {
    if (out[p.n] !== undefined) continue
    if (p.d !== undefined) out[p.n] = coerce(fnName, p, p.d)
    else if (p.k === 'ease' || p.req) throw new EaseError(`${fnName}() 缺参数 ${p.n}`)
  }
  if (def.rest) out.rest = rest
  return out
}

/** CSS linear(0, 0.25 40%, 1)：每个停靠点 = y 或 y x%（最多两个 x%） */
function cssLinear(inner: string): EaseInfo {
  const ys: number[] = []
  const xs: Array<number | undefined> = []
  for (const part of splitTop(inner)) {
    const toks = part.split(/\s+/).filter(Boolean)
    if (!toks.length) continue
    const y = Number(toks[0])
    if (!Number.isFinite(y)) throw new EaseError(`linear(...) 的停靠点「${part}」不是数字`)
    const pcts = toks.slice(1).map((t) => {
      if (!/%$/.test(t) || !Number.isFinite(Number(t.slice(0, -1)))) throw new EaseError(`linear(...) 的位置「${t}」要写成百分比，如 40%`)
      return Number(t.slice(0, -1)) / 100
    })
    if (!pcts.length) {
      ys.push(y)
      xs.push(undefined)
    } else
      for (const x of pcts.slice(0, 2)) {
        ys.push(y)
        xs.push(x)
      }
  }
  if (ys.length < 2) throw new EaseError('linear(...) 至少要 2 个停靠点')
  if (xs[0] === undefined) xs[0] = 0
  if (xs[xs.length - 1] === undefined) xs[xs.length - 1] = 1
  // 位置单调：后一个不能小于前面的最大值
  let maxX = 0
  for (let i = 0; i < xs.length; i += 1) {
    const v = xs[i]
    if (v !== undefined) {
      maxX = Math.max(maxX, v)
      xs[i] = maxX
    }
  }
  // 没写位置的在已知邻居之间均分
  for (let i = 1; i < xs.length; i += 1) {
    if (xs[i] !== undefined) continue
    let j = i
    while (xs[j] === undefined) j += 1
    const a = xs[i - 1] as number
    const b = xs[j] as number
    const count = j - i + 1
    for (let k = i; k < j; k += 1) xs[k] = a + ((b - a) * (k - i + 1)) / count
    i = j
  }
  return plain(polyline(xs as number[], ys))
}

/** 极简 SVG 路径展平（M L H V C S Q T Z，大小写皆可）→ 折线点 */
function flattenPath(d: string): Array<[number, number]> {
  const toks = d.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? []
  const pts: Array<[number, number]> = []
  let i = 0
  let cmd = ''
  let x = 0
  let y = 0
  let sx = 0
  let sy = 0
  let lcx = 0
  let lcy = 0
  let lastCmd = ''
  const n = (): number => {
    const v = Number(toks[i])
    i += 1
    if (!Number.isFinite(v)) throw new EaseError(`curve(...) 的路径数据不合法：${d}`)
    return v
  }
  const cubic = (x1: number, y1: number, x2: number, y2: number, x3: number, y3: number): void => {
    for (let s = 1; s <= 48; s += 1) {
      const t = s / 48
      const u = 1 - t
      pts.push([
        u * u * u * x + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3,
        u * u * u * y + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3
      ])
    }
    lcx = x2
    lcy = y2
    x = x3
    y = y3
  }
  while (i < toks.length) {
    if (/[a-zA-Z]/.test(toks[i])) {
      cmd = toks[i]
      i += 1
    } else if (cmd.toUpperCase() === 'Z') throw new EaseError(`curve(...) 的路径数据不合法：Z 后面不能直接跟数字`)
    if (i >= toks.length && cmd.toUpperCase() !== 'Z') break
    const rel = cmd === cmd.toLowerCase()
    const ox = rel ? x : 0
    const oy = rel ? y : 0
    switch (cmd.toUpperCase()) {
      case 'M':
        x = ox + n()
        y = oy + n()
        sx = x
        sy = y
        pts.push([x, y])
        cmd = rel ? 'l' : 'L'
        break
      case 'L':
        x = ox + n()
        y = oy + n()
        pts.push([x, y])
        break
      case 'H':
        x = ox + n()
        pts.push([x, y])
        break
      case 'V':
        y = oy + n()
        pts.push([x, y])
        break
      case 'C': {
        const x1 = ox + n()
        const y1 = oy + n()
        const x2 = ox + n()
        const y2 = oy + n()
        cubic(x1, y1, x2, y2, ox + n(), oy + n())
        break
      }
      case 'S': {
        const r = /[CS]/i.test(lastCmd)
        const x1 = r ? 2 * x - lcx : x
        const y1 = r ? 2 * y - lcy : y
        const x2 = ox + n()
        const y2 = oy + n()
        cubic(x1, y1, x2, y2, ox + n(), oy + n())
        break
      }
      case 'Q':
      case 'T': {
        let qx: number
        let qy: number
        if (cmd.toUpperCase() === 'Q') {
          qx = ox + n()
          qy = oy + n()
        } else {
          const r = /[QT]/i.test(lastCmd)
          qx = r ? 2 * x - lcx : x
          qy = r ? 2 * y - lcy : y
        }
        const ex = ox + n()
        const ey = oy + n()
        cubic(x + (2 / 3) * (qx - x), y + (2 / 3) * (qy - y), ex + (2 / 3) * (qx - ex), ey + (2 / 3) * (qy - ey), ex, ey)
        lcx = qx
        lcy = qy
        break
      }
      case 'Z':
        x = sx
        y = sy
        pts.push([x, y])
        break
      default:
        throw new EaseError(`curve(...) 不支持路径命令「${cmd}」`)
    }
    lastCmd = cmd
  }
  return pts
}

function curveEase(inner: string): EaseInfo {
  let d = inner.trim()
  let box = 'unit'
  const m = /,\s*box\s*=\s*([\w]+)\s*$/i.exec(d)
  if (m) {
    box = m[1].toLowerCase()
    d = d.slice(0, m.index).trim()
  }
  d = d.replace(/^['"]|['"]$/g, '')
  const raw = flattenPath(d)
  if (raw.length < 2) throw new EaseError('curve(...) 至少要两个点')
  const pts = raw.map(([px, py]) => (box === 'svg100' ? [px / 100, 1 - py / 100] : [px, py]) as [number, number])
  const N = 1024
  const xs = new Float64Array(N + 1)
  const ys = new Float64Array(N + 1)
  // 先强制 x 单调，再按 x 均匀重采样成查找表
  let maxX = -Infinity
  const mono = pts.map(([px, py]) => {
    maxX = Math.max(maxX, px)
    return [maxX, py] as [number, number]
  })
  const x0 = mono[0][0]
  const x1 = mono[mono.length - 1][0]
  const span = x1 - x0 || 1
  let j = 0
  for (let s = 0; s <= N; s += 1) {
    const tx = x0 + (span * s) / N
    while (j < mono.length - 2 && mono[j + 1][0] < tx) j += 1
    const a = mono[j]
    const b = mono[Math.min(mono.length - 1, j + 1)]
    const w = b[0] - a[0] > 1e-12 ? (tx - a[0]) / (b[0] - a[0]) : 1
    xs[s] = s / N
    ys[s] = a[1] + (b[1] - a[1]) * clamp01(w)
  }
  return plain((p) => {
    const f = clamp01(p) * N
    const k = Math.min(N - 1, Math.floor(f))
    return ys[k] + (ys[k + 1] - ys[k]) * (f - k)
  })
}

const ATOMS: Record<string, EaseInfo> = {
  linear: plain(linearFn),
  hold: plain((p) => (p < 1 ? 0 : 1)),
  smooth: smoothInfo,
  smoother: plain(smootherstep),
  // 旧版 spring：一次明显过冲、一次轻微回摆后停稳
  spring: plain((p) => (p >= 1 ? 1 : 1 - Math.exp(-6.5 * p) * Math.cos(9.5 * p))),
  rushinto: plain((p) => 2 * smootherstep(p / 2)),
  rushfrom: plain((p) => 2 * smootherstep((p + 1) / 2) - 1),
  slowinto: plain((p) => Math.sqrt(Math.max(0, 1 - (1 - p) * (1 - p)))),
  doublesmooth: plain((p) => (p < 0.5 ? 0.5 * smootherstep(2 * p) : 0.5 * (1 + smootherstep(2 * p - 1))))
}

function compileName(name: string, depth: number): EaseInfo {
  const key = norm(name)
  const atom = ATOMS[key]
  if (atom) return atom
  const bz = NAMED_BEZIER_KEYS.get(key)
  if (bz) return plain(cubicBezier(bz[0], bz[1], bz[2], bz[3]))
  const alias = ALIASES[key]
  if (alias) {
    if (depth > 4) throw new EaseError(`ease 别名循环：${name}`)
    return compileString(alias, depth + 1)
  }
  const fam = splitFamily(key)
  if (fam) return plain(familyEase(fam.fam, fam.dir, { n: fam.n }))
  const call = CALLS[key]
  if (call) return call.make(bind(name, call, []))
  throw new EaseError(unknownMessage(name))
}

function compileCall(name: string, inner: string, suffixDir: string | undefined, depth: number): EaseInfo {
  const key = norm(name)
  if (key === 'linear') return cssLinear(inner)
  if (key === 'curve') return curveEase(inner)
  let args = rawArgs(inner)
  const call = CALLS[key]
  if (call) {
    if (key === 'spring') args = springPositional(args)
    const info = call.make(bind(name, call, args))
    if (suffixDir) {
      const dir = DIRS[norm(suffixDir)]
      if (!dir) throw new EaseError(`方向「${suffixDir}」不认识；只能是 in / out / inOut / outIn`)
      if (key === 'power') return plain(familyEase('power', dir, { n: bind(name, call, args).n as number }))
    }
    return info
  }
  const fullKey = suffixDir ? `${key}.${norm(suffixDir)}` : key
  const fam = splitFamily(fullKey)
  if (fam) {
    const famParams: Record<string, ParamDef[]> = {
      power: [{ n: 'n', k: 'num', d: fam.n ?? 2, alias: ['exponent'] }],
      back: [{ n: 's', k: 'num', d: 1.70158, alias: ['overshoot'] }],
      elastic: [
        { n: 'a', k: 'num', d: 1, alias: ['amplitude', 'amp'] },
        { n: 'P', k: 'num', alias: ['period'] }
      ]
    }
    const defs = famParams[fam.fam] ?? []
    const bound = bind(name, { params: defs, make: () => smoothInfo }, args)
    return plain(
      familyEase(fam.fam, fam.dir, {
        n: (bound.n as number | undefined) ?? fam.n,
        s: bound.s as number | undefined,
        a: bound.a as number | undefined,
        P: bound.P as number | undefined
      })
    )
  }
  if (depth > 6) throw new EaseError('ease 嵌套太深')
  throw new EaseError(unknownMessage(name))
}

function compileString(src: string, depth = 0): EaseInfo {
  const s = src.trim()
  if (!s) throw new EaseError('ease 不能是空字符串')
  if (/^[-+]?[\d.]/.test(s)) {
    const nums = s.split(/[\s,]+/).filter(Boolean).map(Number)
    if (nums.length === 4 && nums.every(Number.isFinite)) return plain(cubicBezier(nums[0], nums[1], nums[2], nums[3]))
    throw new EaseError(`ease「${s}」：纯数字写法要正好 4 个数（cubic-bezier 的 x1,y1,x2,y2）`)
  }
  if (/^[Mm]\s*[-+\d.]/.test(s)) return curveEase(s)
  const m = /^([A-Za-z_$][\w$.\-]*)\s*(\(([\s\S]*)\))?\s*(?:\.\s*([A-Za-z]+))?$/.exec(s)
  if (!m) throw new EaseError(`ease「${s}」写法不对；例：cubic.out、back.out(1.7)、cubic-bezier(.16,1,.3,1)、steps(6)`)
  const [, name, paren, inner, suffix] = m
  if (paren === undefined) {
    if (suffix) throw new EaseError(`ease「${s}」写法不对`)
    return compileName(name, depth)
  }
  // 括号必须配对
  let depthP = 0
  for (const ch of inner) {
    if (ch === '(') depthP += 1
    else if (ch === ')') depthP -= 1
    if (depthP < 0) throw new EaseError(`ease「${s}」括号不配对`)
  }
  if (depthP !== 0) throw new EaseError(`ease「${s}」括号不配对`)
  return compileCall(name, inner, suffix, depth + 1)
}

function compileObject(obj: Record<string, unknown>): EaseInfo {
  const type = obj.type
  if (typeof type !== 'string' || !type) throw new EaseError('对象写法的 ease 要有 type 字段，例如 {type:"spring", bounce:0.3}')
  const key = norm(type)
  const args: RawArg[] = []
  for (const [k, v] of Object.entries(obj)) {
    if (k === 'type') continue
    if (Array.isArray(v) && key === 'bez') {
      for (const c of v) args.push({ raw: c })
      continue
    }
    args.push({ key: k, raw: v })
  }
  const call = CALLS[key]
  if (call) return call.make(bind(type, call, args))
  if (key === 'linear' && Array.isArray(obj.stops)) return cssLinear((obj.stops as unknown[]).map(String).join(','))
  if (key === 'curve' && typeof obj.d === 'string') return curveEase(`${obj.d}${obj.box ? `, box=${String(obj.box)}` : ''}`)
  if (!args.length) return compileName(type, 0)
  const inner = args.map((a) => `${a.key ? `${a.key}=` : ''}${String(a.raw)}`).join(',')
  return compileCall(type, inner, undefined, 1)
}

const cache = new Map<string, EaseInfo>()

/** 解析一个 ease 写法；不合法时抛 EaseError（中文、可照着改） */
export function compileEase(spec: EaseSpec | null | undefined): EaseInfo {
  if (spec === undefined || spec === null) return smoothInfo
  if (typeof spec === 'function') return plain(spec as EaseFn)
  const key = typeof spec === 'string' ? spec : JSON.stringify(spec)
  const hit = cache.get(key)
  if (hit) return hit
  let info: EaseInfo
  if (typeof spec === 'string') info = compileString(spec)
  else if (Array.isArray(spec)) {
    if (spec.length !== 4 || !spec.every((v) => typeof v === 'number' && Number.isFinite(v))) {
      throw new EaseError('数组写法的 ease 要正好 4 个数字：[x1, y1, x2, y2]（cubic-bezier）')
    }
    info = plain(cubicBezier(spec[0], spec[1], spec[2], spec[3]))
  } else if (typeof spec === 'object') info = compileObject(spec as Record<string, unknown>)
  else throw new EaseError(`ease 要是字符串 / 4 个数字的数组 / {type:…} 对象，收到 ${typeof spec}`)
  if (cache.size > 512) cache.clear()
  cache.set(key, info)
  return info
}

/** 不抛错版本：认不出就用 fallback（渲染路径用；校验路径请用 easeCheck） */
export function easeFn(spec: unknown, fallback: EaseFn = smoothstep): EaseFn {
  try {
    return compileEase(spec as EaseSpec).fn
  } catch {
    return fallback
  }
}

export function easeInfo(spec: unknown): EaseInfo {
  try {
    return compileEase(spec as EaseSpec)
  } catch {
    return smoothInfo
  }
}

/** 校验：合法返回 null，否则返回中文原因 */
export function easeCheck(spec: unknown): string | null {
  try {
    compileEase(spec as EaseSpec)
    return null
  } catch (err) {
    return err instanceof Error ? err.message : String(err)
  }
}

export function applyEase(spec: unknown, p: number): number {
  return easeFn(spec)(clamp01(p))
}

const rangeCache = new Map<string, [number, number]>()

/** 采样 257 点得到输出范围（缓存） */
export function easeRange(spec: unknown): [number, number] {
  const key = typeof spec === 'string' ? spec : JSON.stringify(spec ?? null)
  const hit = rangeCache.get(key)
  if (hit) return hit
  const fn = easeFn(spec)
  let lo = Infinity
  let hi = -Infinity
  for (let i = 0; i <= 256; i += 1) {
    const v = fn(i / 256)
    if (v < lo) lo = v
    if (v > hi) hi = v
  }
  const out: [number, number] = [lo, hi]
  if (rangeCache.size > 512) rangeCache.clear()
  rangeCache.set(key, out)
  return out
}

/** 会冲出 [0,1] 或往返的缓动：有上界的量（不透明度、裁剪）不该用 */
export function isOvershootEase(spec: unknown): boolean {
  if (easeInfo(spec).returns) return true
  const [lo, hi] = easeRange(spec)
  return lo < -1e-4 || hi > 1 + 1e-4
}

export function isReturningEase(spec: unknown): boolean {
  return easeInfo(spec).returns
}

/** 烘焙成查找表（导出 / 调试） */
export function bakeEase(fn: EaseFn, n = 64): Float32Array {
  const count = Math.max(2, Math.round(n))
  const out = new Float32Array(count)
  for (let i = 0; i < count; i += 1) out[i] = Math.round(fn(i / (count - 1)) * 1e4) / 1e4
  return out
}

/** 缓动在 p 处的斜率（交接给弹簧时保持速度连续） */
export function easeVelocity(fn: EaseFn, p: number): number {
  const h = 1e-4
  return (fn(Math.min(1, p + h)) - fn(Math.max(0, p - h))) / (Math.min(1, p + h) - Math.max(0, p - h))
}

// ── 提示用的名字表 ───────────────────────────────────────────────────

const SUGGEST_NAMES: string[] = [
  ...LEGACY_EASES,
  'smooth',
  'smoother',
  ...FAMILIES.filter((f) => f !== 'linear' && f !== 'power').flatMap((f) => [`${f}.in`, `${f}.out`, `${f}.inOut`]),
  ...Object.keys(NAMED_BEZIERS).filter((k) => !k.startsWith('penner.')),
  'cubic-bezier(x1,y1,x2,y2)',
  'steps(n)',
  'spring(bounce=0.3)',
  'spring(wobbly)',
  'wiggle(n)',
  'anticipate',
  'slowMo',
  'reverse(e)',
  'mirror(e)',
  'squish(a,b,e)',
  'thereAndBack',
  'runningStart',
  'overshoot',
  'rushInto',
  'rushFrom'
]

function levenshtein(a: string, b: string): number {
  const m = a.length
  const n = b.length
  const row = Array.from({ length: n + 1 }, (_, j) => j)
  for (let i = 1; i <= m; i += 1) {
    let prev = row[0]
    row[0] = i
    for (let j = 1; j <= n; j += 1) {
      const tmp = row[j]
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1))
      prev = tmp
    }
  }
  return row[n]
}

const DIR_WORDS: ReadonlyArray<readonly [RegExp, string]> = [
  [/inout/, 'inOut'],
  [/outin/, 'outIn'],
  [/out/, 'out'],
  [/in/, 'in']
]

/** 最接近的若干个合法名字：先拆「方向 + 家族」（outBak → back.out），其余按相对编辑距离排 */
export function nearestEaseNames(input: string, count = 5): string[] {
  const k = norm(input)
  const picks: string[] = []
  const body = k.replace(/\./g, '').replace(/^ease/, '')
  for (const [re, dir] of DIR_WORDS) {
    if (!re.test(body)) continue
    const rest = body.replace(re, '')
    const fam = FAMILIES.filter((f) => f !== 'linear')
      .map((f) => ({ f, d: levenshtein(rest, f) }))
      .sort((a, b) => a.d - b.d)[0]
    if (rest && fam && fam.d <= Math.max(1, Math.floor(fam.f.length / 3))) picks.push(`${fam.f}.${dir}`)
    break
  }
  const ranked = SUGGEST_NAMES.map((name) => {
    const n = norm(name.replace(/\(.*$/, ''))
    return { name, d: levenshtein(k, n) / Math.max(1, k.length, n.length) }
  })
    .sort((a, b) => a.d - b.d)
    .map((x) => x.name)
  for (const name of ranked) if (!picks.includes(name)) picks.push(name)
  return picks.slice(0, count)
}

function unknownMessage(name: string): string {
  return `ease「${name}」不认识；最接近的是 ${nearestEaseNames(name).join(' / ')}。也可以写 cubic-bezier(x1,y1,x2,y2)、steps(n)、spring(bounce=0.3)`
}

/** 给 AI 看的常用缓动（核心写法说明用） */
export const EASE_GUIDE_NAMES = {
  families: ['quad', 'cubic', 'quart', 'quint', 'sine', 'expo', 'circ', 'back', 'elastic', 'bounce'],
  dirs: ['in', 'out', 'inOut', 'outIn'],
  named: Object.keys(NAMED_BEZIERS).filter((k) => !k.startsWith('penner.') && !k.startsWith('loader.')),
  special: ['linear', 'hold', 'smooth', 'smoother', 'steps(n,jump)', 'spring(preset|bounce=…)', 'wiggle(n,env)', 'anticipate(s)', 'slowMo(L,power)', 'rough(points,strength,seed=…)', 'bez(c0,…,cn)', 'linear(y x%, …)', 'curve(M0,0 C…)'],
  modifiers: ['reverse(e)', 'mirror(e)', 'outIn(e)', 'squish(a,b,e)', 'bias(e,r)', 'yoyo(e)', 'thereAndBack(e)']
}
