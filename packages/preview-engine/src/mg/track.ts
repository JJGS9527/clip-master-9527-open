/**
 * 关键帧轨道：数字 / 颜色 / 向量 / 字符串（阶跃），每段自己的缓动，hold，贝塞尔手柄，
 * 秒数定位（`s`，负数 = 从片段末尾往回数），外推与循环，平滑插值。
 *
 * 向后兼容旧的 `{keys:[{t,v,ease}]}`：缓动记在**左边**的关键帧上、控制它到下一个关键帧这一段；
 * 首帧之前 / 末帧之后取端点值；没写 ease = smoothstep（旧默认）。
 *
 * 编译一次（解析 t/s、排序、预转颜色、编好每段缓动），之后每帧求值只做查段 + 插值，
 * 数字轨道每帧零分配。查段缓存（上一次命中的段）只是加速，不影响结果 —— 仍是 p 的纯函数。
 *
 * 来源：Motion 关键帧/循环、Theatre 类型化关键帧与 hold、Lottie 关键帧 v2 手柄、GSAP 角度模式、
 * Remotion interpolate / 感知缩放、three CubicInterpolant（报告 01、02、04、10、12、23）。
 */

import { compileEase, cubicBezier, easeFn, smoothstep, clamp01, type EaseFn, type EaseSpec } from './ease'
import { mixRgba, parseColor, toCss, type ColorSpace, type HueMode, type RGBA } from './color'

export type TrackValue = number | string | readonly number[] | null

export interface TrackKey {
  /** 进度 0..1（片段内） */
  t?: number
  /** 或者秒；负数 = 距片段结束多少秒 */
  s?: number
  /** 值；null = 保持上一个值 */
  v: TrackValue
  /** 这一段（到下一个关键帧）的缓动 */
  ease?: EaseSpec
  /** = ease:"hold" */
  hold?: boolean
  /** 贝塞尔出手柄（本帧）[x,y]，与下一帧的 i 组成 cubic-bezier(o.x,o.y,i.x,i.y) */
  o?: readonly [number, number]
  /** 贝塞尔入手柄（本帧作为右端时） */
  i?: readonly [number, number]
}

export type Extrap = 'clamp' | 'extend' | 'hold' | 'cycle' | 'pingpong' | 'offset' | 'continue'

export interface TrackLoop {
  /** 重复次数（不含第一次）；−1 = 无限 */
  count?: number
  /** loop 从头 / reverse 倒放（缓动也倒过来）/ mirror 值倒过来、缓动方向不变 */
  type?: 'loop' | 'reverse' | 'mirror'
  /** 每次重复之间停多久（进度比例） */
  delay?: number
}

export interface TrackSpec {
  keys: readonly TrackKey[]
  type?: 'number' | 'color' | 'vec2' | 'vec3' | 'string' | 'angle'
  /** 关键帧没写 ease 时用的缓动（默认 smooth = 旧默认 smoothstep） */
  easeEach?: EaseSpec
  /** 整条轨道的时间扭曲（先作用在 p 上再查段） */
  warp?: EaseSpec
  colorSpace?: ColorSpace
  hue?: HueMode
  /** 缩放类属性的插值方式：linear（默认，兼容）/ perceptual（面积线性）/ log（相机推拉） */
  scale?: 'linear' | 'perceptual' | 'log'
  /** 角度：none（默认，0→720 转两圈）/ short 走近路 / cw 顺时针 / ccw 逆时针 */
  rotate?: 'none' | 'short' | 'cw' | 'ccw'
  extrapolate?: Extrap | readonly [Extrap, Extrap]
  loop?: TrackLoop | boolean
  /** smooth = 过所有关键帧的平滑曲线（Catmull 式，忽略逐段缓动） */
  interp?: 'segment' | 'smooth'
  /** 字符串轨道什么时候切换：end（默认，到右关键帧才换）/ start / mid */
  switch?: 'start' | 'mid' | 'end'
}

export interface TrackContext {
  /** 片段秒数（解析 `s` 用）；缺省 5 秒 */
  clipSec?: number
  /** 默认缓动（覆盖 easeEach 的默认） */
  defaultEase?: EaseSpec
}

type Kind = 'number' | 'color' | 'vec' | 'string'
type Val = number | RGBA | number[] | string

interface Seg {
  t0: number
  t1: number
  inv: number
  from: Val
  to: Val
  ease: EaseFn
}

export interface CompiledTrack {
  kind: Kind
  /** 求值：数字轨道返回 number，颜色返回 css 字符串，向量返回 number[]，字符串返回 string */
  at(p: number): number | string | number[]
  tFirst: number
  tLast: number
}

function inferKind(spec: TrackSpec): Kind {
  if (spec.type === 'color') return 'color'
  if (spec.type === 'vec2' || spec.type === 'vec3') return 'vec'
  if (spec.type === 'string') return 'string'
  if (spec.type === 'number' || spec.type === 'angle') return 'number'
  for (const k of spec.keys) {
    const v = k.v
    if (v === null || v === undefined) continue
    if (typeof v === 'number') return 'number'
    if (Array.isArray(v)) return 'vec'
    if (typeof v === 'string') {
      if (parseColor(v)) return 'color'
      if (v.trim() !== '' && Number.isFinite(Number(v))) return 'number'
      return 'string'
    }
  }
  return 'number'
}

function toVal(kind: Kind, v: TrackValue, prev: Val | undefined): Val | undefined {
  if (v === null || v === undefined) return prev
  switch (kind) {
    case 'number': {
      const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : Array.isArray(v) ? Number(v[0]) : NaN
      return Number.isFinite(n) ? n : prev
    }
    case 'color': {
      const c = typeof v === 'string' ? parseColor(v) : null
      return c ?? prev
    }
    case 'vec': {
      if (Array.isArray(v)) return v.map((x) => (Number.isFinite(Number(x)) ? Number(x) : 0))
      if (typeof v === 'number') return [v, v]
      return prev
    }
    default:
      return typeof v === 'string' ? v : String(v)
  }
}

/** 解析关键帧时间：t / s 混写，缺的在已知邻居之间均分 */
function resolveTimes(keys: readonly TrackKey[], clipSec: number): number[] {
  const n = keys.length
  const ts: Array<number | undefined> = keys.map((k) => {
    if (typeof k.t === 'number' && Number.isFinite(k.t)) return k.t
    if (typeof k.s === 'number' && Number.isFinite(k.s)) return (k.s < 0 ? clipSec + k.s : k.s) / clipSec
    return undefined
  })
  if (ts.every((t) => t === undefined)) return keys.map((_, i) => (n > 1 ? i / (n - 1) : 0))
  if (ts[0] === undefined) ts[0] = Math.min(0, ...(ts.filter((t) => t !== undefined) as number[]))
  if (ts[n - 1] === undefined) ts[n - 1] = Math.max(1, ...(ts.filter((t) => t !== undefined) as number[]))
  for (let i = 1; i < n; i += 1) {
    if (ts[i] !== undefined) continue
    let j = i
    while (ts[j] === undefined) j += 1
    const a = ts[i - 1] as number
    const b = ts[j] as number
    for (let k = i; k < j; k += 1) ts[k] = a + ((b - a) * (k - i + 1)) / (j - i + 1)
    i = j
  }
  return ts as number[]
}

function angleAdjust(a: number, b: number, mode: TrackSpec['rotate']): number {
  if (!mode || mode === 'none') return b
  const d = b - a
  if (mode === 'short') return a + ((((d + 180) % 360) + 360) % 360) - 180
  if (mode === 'cw') return a + (((d % 360) + 360) % 360)
  return a - ((((-d) % 360) + 360) % 360)
}

/** 编译一条轨道 */
export function compileTrack(spec: TrackSpec, ctx: TrackContext = {}): CompiledTrack {
  const clipSec = ctx.clipSec && ctx.clipSec > 0 ? ctx.clipSec : 5
  const kind = inferKind(spec)
  const times = resolveTimes(spec.keys, clipSec)
  // 稳定排序（同 t 保持书写顺序：后写的在 t 处生效 = 瞬间跳变）
  const order = spec.keys.map((_, i) => i).sort((a, b) => times[a] - times[b] || a - b)
  const keys = order.map((i) => spec.keys[i])
  const ts = order.map((i) => times[i])
  // 值：null 继承前一个；开头的 null 继承后面第一个
  const vals: Array<Val | undefined> = []
  let prev: Val | undefined
  for (const k of keys) {
    prev = toVal(kind, k.v, prev)
    vals.push(prev)
  }
  const firstDefined = vals.find((v) => v !== undefined)
  const fallback: Val = firstDefined ?? (kind === 'color' ? { r: 0, g: 0, b: 0, a: 0 } : kind === 'vec' ? [0, 0] : kind === 'string' ? '' : 0)
  for (let i = 0; i < vals.length; i += 1) if (vals[i] === undefined) vals[i] = fallback
  const values = vals as Val[]
  // 角度模式：逐段修正终点，并把修正后的终点当下一段起点
  if (kind === 'number' && spec.rotate && spec.rotate !== 'none') {
    for (let i = 1; i < values.length; i += 1) values[i] = angleAdjust(values[i - 1] as number, values[i] as number, spec.rotate)
  }
  const defEase = spec.easeEach ?? ctx.defaultEase
  const segEase = (i: number): EaseFn => {
    const k = keys[i]
    const next = keys[i + 1]
    if (k.hold) return (p) => (p < 1 ? 0 : 1)
    if (k.ease !== undefined) return easeFn(k.ease)
    if (k.o || next?.i) {
      const o = k.o ?? [1 / 3, 1 / 3]
      const ii = next?.i ?? [2 / 3, 2 / 3]
      return cubicBezier(o[0], o[1], ii[0], ii[1])
    }
    return defEase !== undefined ? easeFn(defEase) : smoothstep
  }
  const segs: Seg[] = []
  for (let i = 0; i < keys.length - 1; i += 1) {
    const span = ts[i + 1] - ts[i]
    segs.push({ t0: ts[i], t1: ts[i + 1], inv: span > 1e-12 ? 1 / span : 0, from: values[i], to: values[i + 1], ease: segEase(i) })
  }
  const tFirst = ts[0] ?? 0
  const tLast = ts[ts.length - 1] ?? 0
  const vFirst = values[0] ?? fallback
  const vLast = values[values.length - 1] ?? fallback
  const space = spec.colorSpace ?? 'oklab'
  const hue = spec.hue ?? 'shorter'
  const scaleMode = spec.scale ?? 'linear'
  const sw = spec.switch ?? 'end'

  const mixNum = (a: number, b: number, e: number): number => {
    if (scaleMode === 'perceptual') {
      const A = Math.sign(a) * a * a + (Math.sign(b) * b * b - Math.sign(a) * a * a) * e
      return Math.sign(A) * Math.sqrt(Math.abs(A))
    }
    if (scaleMode === 'log' && a > 0 && b > 0) return a * Math.pow(b / a, e)
    return (1 - e) * a + e * b
  }
  const mix = (a: Val, b: Val, e: number, w: number): Val => {
    switch (kind) {
      case 'number':
        return mixNum(a as number, b as number, e)
      case 'color':
        return mixRgba(a as RGBA, b as RGBA, e, space, hue)
      case 'vec': {
        const va = a as number[]
        const vb = b as number[]
        const n = Math.max(va.length, vb.length)
        const out: number[] = []
        for (let d = 0; d < n; d += 1) out.push(mixNum(va[d] ?? 0, vb[d] ?? va[d] ?? 0, e))
        return out
      }
      default:
        return sw === 'start' ? (w > 0 ? b : a) : sw === 'mid' ? (w < 0.5 ? a : b) : w >= 1 ? b : a
    }
  }
  const out = (v: Val): number | string | number[] => (kind === 'color' ? toCss(v as RGBA) : (v as number | string | number[]))

  // 平滑插值：非均匀 Catmull（three CubicInterpolant 的权重），只对数字 / 向量
  const smooth = spec.interp === 'smooth' && (kind === 'number' || kind === 'vec') && ts.length >= 3
  const comp = (v: Val, d: number): number => (kind === 'number' ? (v as number) : ((v as number[])[d] ?? 0))
  const dims = kind === 'vec' ? Math.max(...values.map((v) => (v as number[]).length)) : 1
  const hermite = (k: number, u: number): Val => {
    const i0 = Math.max(0, k - 1)
    const i3 = Math.min(ts.length - 1, k + 2)
    const t0 = ts[k]
    const t1 = ts[k + 1]
    const s = t1 - t0 || 1e-9
    const w = (u - t0) / s
    const res: number[] = []
    for (let d = 0; d < dims; d += 1) {
      const p0 = comp(values[i0], d)
      const p1 = comp(values[k], d)
      const p2 = comp(values[k + 1], d)
      const p3 = comp(values[i3], d)
      const m1 = k > 0 ? ((p2 - p0) / (ts[k + 1] - ts[i0] || 1e-9)) * s : p2 - p1
      const m2 = k + 2 < ts.length ? ((p3 - p1) / (ts[i3] - ts[k] || 1e-9)) * s : p2 - p1
      const w2 = w * w
      const w3 = w2 * w
      res.push((2 * w3 - 3 * w2 + 1) * p1 + (w3 - 2 * w2 + w) * m1 + (-2 * w3 + 3 * w2) * p2 + (w3 - w2) * m2)
    }
    return kind === 'number' ? res[0] : res
  }

  let lastSeg = 0
  const inside = (u: number): Val => {
    if (!segs.length) return vFirst
    let k = lastSeg
    const s0 = segs[k]
    if (!(s0 && u >= s0.t0 && u < s0.t1)) {
      let lo = 0
      let hi = segs.length - 1
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1
        if (segs[mid].t0 <= u) lo = mid
        else hi = mid - 1
      }
      k = lo
      lastSeg = k
    }
    const seg = segs[k]
    if (seg.inv === 0) return seg.to
    if (smooth) return hermite(k, u)
    const w = clamp01((u - seg.t0) * seg.inv)
    return mix(seg.from, seg.to, seg.ease(w), w)
  }

  const L = tLast - tFirst
  const ex = spec.extrapolate
  const exL: Extrap = Array.isArray(ex) ? ex[0] : ((ex as Extrap | undefined) ?? 'clamp')
  const exR: Extrap = Array.isArray(ex) ? ex[1] : ((ex as Extrap | undefined) ?? 'clamp')
  const numericDelta = kind === 'number' ? (vLast as number) - (vFirst as number) : 0

  const extrap = (u: number, mode: Extrap, left: boolean): Val => {
    if (L <= 1e-12 || !segs.length) return left ? vFirst : vLast
    const x = (u - tFirst) / L
    switch (mode) {
      case 'cycle':
        return inside(tFirst + L * (x - Math.floor(x)))
      case 'pingpong': {
        const q = 1 - Math.abs((((x % 2) + 2) % 2) - 1)
        return inside(tFirst + L * q)
      }
      case 'offset': {
        const v = inside(tFirst + L * (x - Math.floor(x)))
        return kind === 'number' ? (v as number) + Math.floor(x) * numericDelta : v
      }
      case 'extend': {
        if (kind !== 'number' && kind !== 'vec') return left ? vFirst : vLast
        const seg = left ? segs[0] : segs[segs.length - 1]
        const w = (u - seg.t0) * seg.inv
        return mix(seg.from, seg.to, w, w)
      }
      case 'continue': {
        if (kind !== 'number') return left ? vFirst : vLast
        const h = Math.min(1e-3, L / 4)
        const edge = left ? tFirst : tLast
        const a = inside(left ? edge : edge - h) as number
        const b = inside(left ? edge + h : edge) as number
        const vel = (b - a) / h
        return (left ? (vFirst as number) : (vLast as number)) + vel * (u - edge)
      }
      default:
        return left ? vFirst : vLast
    }
  }

  // Motion 式循环：整段关键帧重复 count 次，可倒放 / 镜像，中间可停顿
  const loopSpec: TrackLoop | null = spec.loop === true ? { count: -1 } : spec.loop && typeof spec.loop === 'object' ? spec.loop : null
  const loopMap = (u: number): { u: number; mirror: boolean } => {
    if (!loopSpec || L <= 1e-12) return { u, mirror: false }
    const count = loopSpec.count ?? -1
    const delay = Math.max(0, loopSpec.delay ?? 0)
    const R = L + delay
    const T = u - tFirst
    if (T <= 0) return { u, mirror: false }
    const total = count < 0 ? Infinity : R * (count + 1) - delay
    const q = Math.min(T, total) / R
    let it = Math.floor(q)
    let ip = (q - it) * (R / L)
    if (ip > 1) ip = 1
    if (ip === 0 && q >= 1) {
      ip = 1
      it -= 1
    }
    const odd = it % 2 === 1
    const type = loopSpec.type ?? 'loop'
    if (odd && type === 'reverse') ip = 1 - ip
    return { u: tFirst + ip * L, mirror: odd && type === 'mirror' }
  }

  const warp = spec.warp !== undefined ? compileEase(spec.warp).fn : null

  const evalAt = (p: number): Val => {
    let u = warp ? warp(clamp01(p)) : p
    let mirror = false
    if (loopSpec) {
      const m = loopMap(u)
      u = m.u
      mirror = m.mirror
    }
    if (mirror && segs.length) {
      // 值倒过来走、每段缓动方向不变
      const uu = tFirst + tLast - u
      let k = segs.findIndex((s) => uu >= s.t0 && uu <= s.t1)
      if (k < 0) k = uu < tFirst ? 0 : segs.length - 1
      const seg = segs[k]
      const w = seg.inv === 0 ? 1 : clamp01(1 - (uu - seg.t0) * seg.inv)
      return mix(seg.to, seg.from, seg.ease(w), w)
    }
    if (u <= tFirst) return u === tFirst || exL === 'clamp' || exL === 'hold' ? vFirst : extrap(u, exL, true)
    if (u >= tLast) return u === tLast || exR === 'clamp' || exR === 'hold' ? vLast : extrap(u, exR, false)
    return inside(u)
  }

  return { kind, tFirst, tLast, at: (p: number) => out(evalAt(p)) }
}

const trackCache = new WeakMap<object, Map<string, CompiledTrack>>()

/** 带缓存的求值（同一个 spec 对象 + 同一个片段时长只编译一次） */
export function evalTrack(spec: TrackSpec, p: number, ctx: TrackContext = {}): number | string | number[] {
  const key = `${ctx.clipSec ?? ''}|${typeof ctx.defaultEase === 'string' ? ctx.defaultEase : JSON.stringify(ctx.defaultEase ?? null)}`
  let byKey = trackCache.get(spec)
  if (!byKey) {
    byKey = new Map()
    trackCache.set(spec, byKey)
  }
  let ct = byKey.get(key)
  if (!ct) {
    ct = compileTrack(spec, ctx)
    if (byKey.size > 8) byKey.clear()
    byKey.set(key, ct)
  }
  return ct.at(p)
}

export function isTrackSpec(value: unknown): value is TrackSpec {
  return Boolean(value && typeof value === 'object' && Array.isArray((value as TrackSpec).keys))
}

export type InterpExtrap = 'clamp' | 'extend' | 'identity' | 'wrap'

/**
 * Remotion / Motion 兼容的 interpolate：输入区间 → 输出区间，可逐段缓动（数组长度 n−1），
 * 支持降序输入、零宽区间保护。默认两端夹紧。
 */
export function interpolate(
  x: number,
  input: readonly number[],
  output: readonly number[],
  opts: { ease?: EaseSpec | readonly EaseSpec[]; extrapolateLeft?: InterpExtrap; extrapolateRight?: InterpExtrap; clamp?: boolean } = {}
): number {
  const n = Math.min(input.length, output.length)
  if (n === 0) return 0
  if (n === 1) return output[0]
  const descending = input[0] > input[n - 1]
  const inp = descending ? [...input.slice(0, n)].reverse() : input.slice(0, n)
  const outp = descending ? [...output.slice(0, n)].reverse() : output.slice(0, n)
  const clampBoth = opts.clamp ?? true
  const left = opts.extrapolateLeft ?? (clampBoth ? 'clamp' : 'extend')
  const right = opts.extrapolateRight ?? (clampBoth ? 'clamp' : 'extend')
  const eases = Array.isArray(opts.ease) ? (opts.ease as readonly EaseSpec[]) : null
  const single = !Array.isArray(opts.ease) && opts.ease !== undefined ? easeFn(opts.ease) : (p: number) => p
  const segAt = (k: number): EaseFn => {
    if (!eases) return single
    const idx = descending ? n - 2 - k : k
    const e = eases[idx]
    return e === undefined ? (p: number) => p : easeFn(e)
  }
  let v = x
  if (v < inp[0]) {
    if (left === 'clamp') return outp[0]
    if (left === 'identity') return v
    if (left === 'wrap') {
      const span = inp[n - 1] - inp[0]
      v = span > 0 ? inp[0] + ((((v - inp[0]) % span) + span) % span) : inp[0]
    }
  } else if (v > inp[n - 1]) {
    if (right === 'clamp') return outp[n - 1]
    if (right === 'identity') return v
    if (right === 'wrap') {
      const span = inp[n - 1] - inp[0]
      v = span > 0 ? inp[0] + ((((v - inp[0]) % span) + span) % span) : inp[n - 1]
    }
  }
  let k = 0
  while (k < n - 2 && v > inp[k + 1]) k += 1
  const span = inp[k + 1] - inp[k]
  if (Math.abs(span) < 1e-12) return outp[k + 1]
  const w = (v - inp[k]) / span
  const e = w >= 0 && w <= 1 ? segAt(k)(w) : w
  return outp[k] + (outp[k + 1] - outp[k]) * e
}
