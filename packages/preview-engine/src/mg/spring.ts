/**
 * 解析弹簧：三种阻尼区间的闭式解（位置 + 速度，含初速度 v0），稳定时间，
 * 各家参数写法的换算，合并后的预设表，以及「弹簧当缓动用」的拟合。
 *
 * 为什么是闭式：动效必须能随机跳帧，数值积分要从 0 重放才能得到第 t 秒的状态；
 * 闭式解直接给出任意时刻的值，天然可寻址。
 *
 * 过阻尼策略（与 Remotion 兼容）：`overdamp:'critical'`（默认）时 ζ>1 也用临界阻尼公式
 * （Remotion 的 `{damping:200}` 惯用写法依赖这个；真按过阻尼算 k100/c200 要 14 秒才停）。
 * 本来就想要慢吞吞的预设（slow / molasses）带 `overdamp:'exact'`。
 *
 * 来源：Motion / anime / react-spring / Remotion / Motion Canvas / svg.js 的弹簧实现（报告 01–05、09、28）。
 */

export interface SpringParams {
  /** 预设名（见 SPRING_PRESETS），其余字段覆盖预设 */
  preset?: string
  /** 刚度 */
  k?: number
  stiffness?: number
  tension?: number
  /** 阻尼 */
  c?: number
  damping?: number
  friction?: number
  /** 质量，默认 1 */
  m?: number
  mass?: number
  /** 初速度（单位/秒；作缓动时是「每秒多少个全程」） */
  v0?: number
  velocity?: number
  /** 周期（秒）+ 阻尼比 */
  period?: number
  dampingRatio?: number
  zeta?: number
  /** 固有频率（Hz） */
  frequency?: number
  /** 弹性 −1..1：0 = 刚好不过冲，越大越弹，负数 = 过阻尼（Motion / SwiftUI 写法） */
  bounce?: number
  /** 稳定时间（秒）：配合 bounce 使用，决定刚度 */
  duration?: number
  /** Motion 的 visualDuration（秒） */
  visualDuration?: number
  /** svg.js 写法：过冲百分比（配合 duration） */
  overshoot?: number
  /** 不冲过目标 */
  overshootClamp?: boolean
  clamp?: boolean
  overdamp?: 'critical' | 'exact'
}

export interface SpringCanon {
  k: number
  c: number
  m: number
  v0: number
  clamp: boolean
  overdamp: 'critical' | 'exact'
}

/** 合并后的预设表（m=1 除非另写；OS=过冲量；T=稳定时间 ε=1e−3） */
export const SPRING_PRESETS: Record<string, Partial<SpringCanon>> = {
  classic: { k: 100, c: 10 }, // ζ .50 OS 16% T 1.41s（Remotion/Motion/anime 默认）
  default: { k: 170, c: 26 }, // react-spring 默认 = noWobble
  nowobble: { k: 170, c: 26 },
  gentle: { k: 120, c: 14 }, // OS 7.4%
  verygentle: { k: 130, c: 17 },
  wobbly: { k: 180, c: 12 }, // OS 20.8%
  stiff: { k: 210, c: 20 }, // OS 5%
  slow: { k: 280, c: 60, overdamp: 'exact' },
  molasses: { k: 280, c: 120, overdamp: 'exact' },
  smooth: { k: 100, c: 200, clamp: true }, // 现有 SPRING_SMOOTH / Remotion {damping:200}
  snappy: { k: 200, c: 20, m: 0.8, clamp: true }, // 现有 SPRING_SNAPPY
  bouncy: { k: 180, c: 12, m: 0.9 }, // 现有 SPRING_BOUNCY
  plate: { k: 130, c: 17, m: 0.8 }, // 现有 SPRING_PLATE
  pop: { k: 150, c: 8 }, // OS 33.8%
  heavy: { k: 80, c: 15, m: 2 },
  jelly: { k: 300, c: 10 }, // OS 38.8%
  velocity: { k: 500, c: 20 },
  transform: { k: 500, c: 25 },
  'swift.smooth': { k: 157.9, c: 25.13 },
  'swift.snappy': { k: 157.9, c: 21.36 },
  'swift.bouncy': { k: 157.9, c: 17.59 },
  cascade: { k: 100, c: 50, m: 0.5 },
  logopop: { k: 100, c: 200, m: 0.7 },
  throw: { k: 100, c: 1000, m: 4 },
  trailerheavy: { k: 100, c: 200, m: 10 },
  comet: { k: 50, c: 200, m: 6 },
  'mc.default': { m: 0.05, k: 10, c: 0.5 },
  'mc.beat': { m: 0.13, k: 5.7, c: 1.2, v0: 10 },
  'mc.plop': { m: 0.2, k: 20, c: 0.68 },
  'mc.bounce': { m: 0.08, k: 4.75, c: 0.05 },
  'mc.swing': { m: 0.39, k: 19.85, c: 2.82 },
  'mc.jump': { m: 0.04, k: 10, c: 0.7, v0: 8 },
  'mc.strike': { m: 0.03, k: 20, c: 0.9, v0: 4.8 },
  'mc.smooth': { m: 0.16, k: 15.35, c: 1.88 },
  'flip.nowobble': { k: 200, c: 26 },
  'flip.stiff': { k: 260, c: 26 }
}

/** AI / 面板里展示的常用预设名 */
export const SPRING_PRESET_NAMES = [
  'classic',
  'gentle',
  'wobbly',
  'stiff',
  'slow',
  'molasses',
  'smooth',
  'snappy',
  'bouncy',
  'plate',
  'pop',
  'heavy',
  'jelly',
  'noWobble'
] as const

const presetKey = (name: string): string => name.toLowerCase().replace(/[-_\s]/g, '')

export function springPreset(name: string): Partial<SpringCanon> | undefined {
  return SPRING_PRESETS[presetKey(name)] ?? SPRING_PRESETS[name.toLowerCase()]
}

/** bounce → ζ（Motion / SwiftUI）：b≥0 → 1−b（至少 .05），b<0 → 1/(1+b) */
export function bounceToZeta(b: number): number {
  const bb = Math.max(-0.95, Math.min(0.95, b))
  return bb >= 0 ? Math.max(0.05, 1 - bb) : 1 / (1 + bb)
}

/** 过冲比例（0..1）→ ζ */
export function overshootToZeta(os: number): number {
  const l = Math.log(Math.max(1e-10, os))
  return -l / Math.sqrt(Math.PI * Math.PI + l * l)
}

/** 临界阻尼 v0=0 时：(1+u)e^(−u) = ε 的根 u（ω0·T） */
function criticalU(eps: number): number {
  let lo = 0
  let hi = 60
  for (let i = 0; i < 80; i += 1) {
    const mid = (lo + hi) / 2
    if ((1 + mid) * Math.exp(-mid) > eps) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

/** 各家写法 → 规范 {k, c, m, v0}。物理参数优先于时长参数。 */
export function springCanon(input: SpringParams = {}): SpringCanon {
  const base = input.preset ? springPreset(input.preset) ?? {} : {}
  let m = input.m ?? input.mass ?? base.m ?? 1
  if (!(m > 0)) m = 1
  let k = input.k ?? input.stiffness ?? input.tension ?? base.k
  let c = input.c ?? input.damping ?? input.friction ?? base.c
  const v0 = input.v0 ?? input.velocity ?? base.v0 ?? 0
  const clamp = Boolean(input.overshootClamp ?? input.clamp ?? base.clamp ?? false)
  let overdamp: 'critical' | 'exact' = input.overdamp ?? base.overdamp ?? 'critical'
  if (k === undefined || c === undefined) {
    let zeta: number | undefined = input.dampingRatio ?? input.zeta
    if (zeta === undefined && input.bounce !== undefined) zeta = bounceToZeta(input.bounce)
    if (zeta === undefined && input.overshoot !== undefined) zeta = overshootToZeta(input.overshoot / 100)
    let w0: number | undefined
    if (input.period !== undefined) w0 = (2 * Math.PI) / Math.max(0.01, input.period)
    else if (input.frequency !== undefined) w0 = 2 * Math.PI * Math.max(0.01, input.frequency)
    else if (input.visualDuration !== undefined) w0 = (2 * Math.PI) / (1.2 * Math.max(0.01, input.visualDuration))
    else if (input.duration !== undefined) {
      const z = zeta ?? 1
      const d = Math.max(0.01, input.duration)
      const eps = 1e-3
      if (z < 1 - 1e-4) w0 = Math.log(1 / (eps * Math.sqrt(1 - z * z))) / (z * d)
      else if (z <= 1 + 1e-4) w0 = criticalU(eps) / d
      else {
        // 过阻尼（精确）：稳定时间 ≈ ln(1/ε)/r1，r1 = ω0(ζ−√(ζ²−1))
        const r1n = z - Math.sqrt(z * z - 1)
        w0 = Math.log(1 / eps) / (r1n * d)
        overdamp = 'exact'
      }
    }
    if (w0 !== undefined || zeta !== undefined) {
      const w = w0 ?? Math.sqrt((k ?? 100) / m)
      const z = zeta ?? (c !== undefined && k !== undefined ? c / (2 * Math.sqrt(k * m)) : 0.5)
      if (k === undefined) k = w * w * m
      if (c === undefined) c = 2 * z * w * m
      if (z > 1 + 1e-4 && input.overdamp === undefined && input.bounce !== undefined) overdamp = 'exact'
    }
  }
  return {
    k: Math.max(1e-4, k ?? 100),
    c: Math.max(0, c ?? 10),
    m,
    v0,
    clamp,
    overdamp
  }
}

/** ω0 与 ζ */
export function springOmegaZeta(sp: SpringCanon): { w0: number; z: number } {
  const w0 = Math.sqrt(sp.k / sp.m)
  const z = sp.c / (2 * Math.sqrt(sp.k * sp.m))
  return { w0, z }
}

/**
 * 弹簧在 t 秒时的位置与速度：从 x0 出发、目标 x1、初速度 v0（单位/秒）。
 * 三种阻尼各自的闭式解；过阻尼用指数形式（不会像 cosh/sinh 那样溢出）。
 */
export function springState(
  t: number,
  params: SpringParams | SpringCanon,
  x0 = 0,
  x1 = 1,
  v0?: number
): { x: number; v: number } {
  const sp = isCanon(params) ? params : springCanon(params)
  const vel = v0 ?? sp.v0
  if (t <= 0) return { x: x0, v: vel }
  const { w0 } = springOmegaZeta(sp)
  let { z } = springOmegaZeta(sp)
  if (z > 1 && sp.overdamp === 'critical') z = 1
  const y0 = x0 - x1
  let x: number
  let v: number
  if (Math.abs(z - 1) < 1e-4) {
    const C2 = vel + w0 * y0
    const e = Math.exp(-w0 * t)
    x = x1 + (y0 + C2 * t) * e
    v = (vel - w0 * C2 * t) * e
  } else if (z < 1) {
    const s = z * w0
    const wd = w0 * Math.sqrt(1 - z * z)
    const C2 = (vel + s * y0) / wd
    const e = Math.exp(-s * t)
    const cs = Math.cos(wd * t)
    const sn = Math.sin(wd * t)
    x = x1 + e * (y0 * cs + C2 * sn)
    v = e * (vel * cs - ((s * vel + w0 * w0 * y0) / wd) * sn)
  } else {
    const q = Math.sqrt(z * z - 1)
    const r2 = w0 * (z + q)
    const r1 = (w0 * w0) / r2
    const A = (vel + r2 * y0) / (r2 - r1)
    const B = y0 - A
    const e1 = Math.exp(-r1 * t)
    const e2 = Math.exp(-r2 * t)
    x = x1 + A * e1 + B * e2
    v = -r1 * A * e1 - r2 * B * e2
  }
  if (sp.clamp) {
    if (x1 >= x0 ? x > x1 : x < x1) {
      x = x1
      v = 0
    }
  }
  return { x, v }
}

function isCanon(p: SpringParams | SpringCanon): p is SpringCanon {
  return (
    typeof (p as SpringCanon).k === 'number' &&
    typeof (p as SpringCanon).c === 'number' &&
    typeof (p as SpringCanon).m === 'number' &&
    typeof (p as SpringCanon).clamp === 'boolean' &&
    typeof (p as SpringCanon).overdamp === 'string' &&
    typeof (p as SpringCanon).v0 === 'number'
  )
}

/**
 * 稳定时间（秒）：误差包络降到 ε·|起点偏移| 以下的时刻。连续函数，不做 50ms 量化。
 */
export function settleTime(params: SpringParams | SpringCanon, eps = 1e-3, v0?: number): number {
  const sp = isCanon(params) ? params : springCanon(params)
  const vel = v0 ?? sp.v0
  const { w0 } = springOmegaZeta(sp)
  let { z } = springOmegaZeta(sp)
  if (z > 1 && sp.overdamp === 'critical') z = 1
  const y0 = -1
  const scale = Math.abs(y0) > 0 ? Math.abs(y0) : Math.abs(vel) / w0
  const tol = eps * Math.max(1e-9, scale)
  if (Math.abs(z - 1) < 1e-4) {
    const C2 = vel + w0 * y0
    const b = (t: number): number => (Math.abs(y0) + Math.abs(C2) * t) * Math.exp(-w0 * t)
    let lo = Math.abs(C2) > 1e-12 ? Math.max(0, 1 / w0 - Math.abs(y0) / Math.abs(C2)) : 0
    let hi = Math.max(lo, 1 / w0)
    let guard = 0
    while (b(hi) > tol && guard < 60) {
      hi *= 2
      guard += 1
    }
    for (let i = 0; i < 50; i += 1) {
      const mid = (lo + hi) / 2
      if (b(mid) > tol) lo = mid
      else hi = mid
    }
    return hi
  }
  if (z < 1) {
    const s = z * w0
    const wd = w0 * Math.sqrt(1 - z * z)
    const C2 = (vel + s * y0) / wd
    const R = Math.sqrt(y0 * y0 + C2 * C2)
    return Math.max(0, Math.log(R / tol)) / s
  }
  const q = Math.sqrt(z * z - 1)
  const r2 = w0 * (z + q)
  const r1 = (w0 * w0) / r2
  const A = (vel + r2 * y0) / (r2 - r1)
  const B = y0 - A
  return Math.max(0, Math.log((Math.abs(A) + Math.abs(B)) / tol)) / r1
}

export type SpringFit = 'segment' | 'natural'

const springEaseCache = new Map<string, (p: number) => number>()

/**
 * 弹簧当缓动用：
 * - `fit:'segment'`（默认）：把稳定时间拉伸到整段，形状只由 ζ（和 v0）决定；
 *   端点精确（减去 p·y(T) 的残差修正，不会在段尾跳一下）。
 * - `fit:'natural'`：按真实秒数走（需要 segSec），段太短就在末尾吸附到 1。
 */
export function springEase(
  params: SpringParams = {},
  opts: { fit?: SpringFit; segSec?: number; eps?: number } = {}
): (p: number) => number {
  const sp = springCanon(params)
  const fit = opts.fit ?? 'segment'
  const key = `${sp.k}|${sp.c}|${sp.m}|${sp.v0}|${sp.clamp}|${sp.overdamp}|${fit}|${opts.segSec ?? ''}|${opts.eps ?? ''}`
  const hit = springEaseCache.get(key)
  if (hit) return hit
  let fn: (p: number) => number
  if (fit === 'natural' && opts.segSec && opts.segSec > 0) {
    const seg = opts.segSec
    fn = (p) => (p <= 0 ? 0 : p >= 1 ? 1 : springState(p * seg, sp, 0, 1).x)
  } else {
    const T = Math.max(1e-3, settleTime(sp, opts.eps ?? 1e-3))
    const yT = springState(T, sp, 0, 1).x - 1
    fn = (p) => (p <= 0 ? 0 : p >= 1 ? 1 : springState(p * T, sp, 0, 1).x - p * yT)
  }
  if (springEaseCache.size > 256) springEaseCache.clear()
  springEaseCache.set(key, fn)
  return fn
}

/** 惯性衰减：x = from + v0·τ(1−e^(−t/τ)) */
export function decayAt(t: number, from: number, v0: number, tau = 0.5): { x: number; v: number } {
  if (t <= 0) return { x: from, v: v0 }
  const e = Math.exp(-t / tau)
  return { x: from + v0 * tau * (1 - e), v: v0 * e }
}

/** 指数趋近：target + (x0 − target)·e^(−λt) */
export function dampTo(x0: number, target: number, lambda: number, t: number): number {
  return target + (x0 - target) * Math.exp(-lambda * Math.max(0, t))
}
