/**
 * 曲线的几何：「曲线」节点的形状、「曲线实例」沿曲线摆东西和把卡片顺着曲线弯。纯数学，不碰 three.js ——
 * 求值（evaluate.ts）、成片渲染（render.ts 算弯卡片的顶点）、3D 视口（画曲线、拖点）共用一份；自检 tmp-audit/curve-check.cjs 直接在 node 里跑。
 *
 * 三种坐标：
 * - 形状坐标：平面形状画在 XY 里（Y 朝上），法线是 +Z；螺旋绕 +Z 往上转；自由曲线的点可以带 Z（离开所在的面）。
 * - 曲线局部坐标：形状按「所在的面」摆好 —— 画面 = 不动（正对摄像机）；地面 = 绕 X 转 -90°（形状的 -Y 朝前、法线朝上）；
 *   侧面 = 绕 Y 转 90°（法线朝 +X）。视口里曲线的线画在这个坐标里，外面套曲线节点的位置 / 旋转 / 缩放。
 * - 实例器坐标：再套上曲线节点的变换。曲线实例节点自己的整体变换在这外面（场景树里它那一层组）。
 *
 * 曲线按弧长 s（毫米）取点。直线、圆弧（多边形 / 矩形的圆角也是圆弧）是解析的 —— 地面上的正圆和复制器的圆环逐像素一样；
 * 椭圆、螺旋、波浪、平滑的自由曲线密密地采样（带解析切线），按弧长插值。闭合的曲线 s 绕回来；不闭合的超出两头沿端点的切线直着延长。
 */
import { rotationToEulerYXZ } from './cameraTrack'
import type { Vec3 } from './evaluate'

export type CurveShape = 'line' | 'arc' | 'circle' | 'spiral' | 'wave' | 'polygon' | 'rect' | 'free'
export type CurvePlane = 'xy' | 'xz' | 'yz'
/** stand = 立在曲线上（实例的 Y 朝曲线所在面的法线）；flat = 贴着曲线所在的面（实例的 Z 朝法线） */
export type CurveAlign = 'stand' | 'flat'
export type CurveSize = { width: number; height: number }

export const CURVE_SHAPE_IDS: readonly CurveShape[] = ['line', 'arc', 'circle', 'spiral', 'wave', 'polygon', 'rect', 'free']

// ── 参数默认值（界面的参数表 scene3dGraph.ts 用同一份） ──

export const CURVE_DEFAULTS = {
  shape: 'circle',
  plane: 'xy',
  reverse: false,
  sweep: 180,
  centerAngle: -90,
  turns: 2,
  cycles: 2,
  phase: 0,
  sides: 6,
  inner: 100,
  cornerRadius: 0,
  smooth: true,
  closed: false
} as const

/** 跟着画面尺寸、形状走的默认值（W = 画面宽、H = 画面高） */
export function curveDefaults(
  shape: CurveShape,
  size: CurveSize
): { length: number; radius: number; startAngle: number; rise: number; amplitude: number; rectWidth: number; rectHeight: number } {
  const W = size.width
  const H = size.height
  return {
    length: Math.round(shape === 'wave' ? W * 1.2 : W),
    radius: Math.round(shape === 'polygon' ? W * 0.6 : shape === 'spiral' ? W * 0.5 : W * 0.8),
    // 圆、螺旋从正下方（地面上 = 正前方）开始；多边形一个角朝上
    startAngle: shape === 'polygon' ? 90 : -90,
    rise: Math.round(H * 0.6),
    amplitude: Math.round(W * 0.08),
    rectWidth: Math.round(W * 0.8),
    rectHeight: Math.round(H * 0.8)
  }
}

export const CURVE_INSTANCE_DEFAULTS = {
  distribute: 'count',
  count: 8,
  start: 0,
  end: 100,
  offset: 0,
  loop: false,
  align: 'auto',
  roll: 0,
  bend: false,
  bendAmount: 100,
  instanceScale: 30,
  opacity: 100,
  pick: 'cycle',
  stagger: 0,
  staggerOrder: 'forward',
  seed: 1
} as const

/** 曲线实例「按间距」的默认间距：画面宽的四分之一 */
export function curveInstanceSpacing(size: CurveSize): number {
  return Math.round(size.width * 0.25)
}

/** 曲线节点这一帧解出来的形状参数（求值时按节点参数和上面的默认值填好） */
export type CurveSpec = {
  shape: CurveShape
  plane: CurvePlane
  reverse: boolean
  /** 直线、波浪的长度 */
  length: number
  /** 圆弧、圆环、螺旋（起点）、多边形的半径 */
  radius: number
  /** 圆环的纵向半径（≠ 半径就是椭圆） */
  radiusY: number
  /** 圆弧张开的角度（度） */
  sweep: number
  /** 圆弧正中朝哪（度，形状坐标里从 +X 逆时针量） */
  centerAngle: number
  /** 圆环、螺旋的起点角度；多边形第一个角的角度（度） */
  startAngle: number
  /** 螺旋终点的半径 */
  endRadius: number
  turns: number
  /** 螺旋一共升多高（沿法线） */
  rise: number
  amplitude: number
  cycles: number
  /** 波浪的相位（度） */
  phase: number
  sides: number
  /** 星形：内角半径占外角的百分比（100 = 正多边形） */
  inner: number
  rectWidth: number
  rectHeight: number
  /** 折线拐角的圆角半径（多边形、矩形、不平滑的自由曲线） */
  cornerRadius: number
  smooth: boolean
  closed: boolean
  /** 自由曲线的点（形状坐标） */
  points: Vec3[]
}

// ── 小工具 ──

const RAD = Math.PI / 180
const TAU = Math.PI * 2
const clamp = (value: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, value))
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k]
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = (a: Vec3): number => Math.hypot(a[0], a[1], a[2])
const lerp3 = (a: Vec3, b: Vec3, f: number): Vec3 => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]
const mod = (value: number, m: number): number => ((value % m) + m) % m

function unit(a: Vec3, fallback: Vec3 = [1, 0, 0]): Vec3 {
  const l = norm(a)
  return l > 1e-12 ? [a[0] / l, a[1] / l, a[2] / l] : [fallback[0], fallback[1], fallback[2]]
}

/** 两个单位向量的夹角（小角度也准） */
function angleOf(a: Vec3, b: Vec3): number {
  return Math.atan2(norm(cross(a, b)), dot(a, b))
}

/** 和 a 垂直的随便一个单位向量（挑 a 分量最小的那根轴去叉乘） */
function anyPerp(a: Vec3): Vec3 {
  const ax = Math.abs(a[0])
  const ay = Math.abs(a[1])
  const az = Math.abs(a[2])
  const axis: Vec3 = ax <= ay && ax <= az ? [1, 0, 0] : ay <= az ? [0, 1, 0] : [0, 0, 1]
  return unit(cross(a, axis))
}

// ── 矩阵（3×3 行主序；4×4 列主序，和 three.js 的 Matrix4.elements 一样） ──

/** 旋转（度，Y → X → Z，和 three.js Euler 'YXZ' 同一个公式）→ 3×3 行主序 */
export function eulerYXZMatrix(rotation: Vec3): number[] {
  const x = rotation[0] * RAD
  const y = rotation[1] * RAD
  const z = rotation[2] * RAD
  const a = Math.cos(x)
  const b = Math.sin(x)
  const c = Math.cos(y)
  const d = Math.sin(y)
  const e = Math.cos(z)
  const f = Math.sin(z)
  const ce = c * e
  const cf = c * f
  const de = d * e
  const df = d * f
  return [ce + df * b, de * b - cf, a * d, a * f, a * e, -b, cf * b - de, df + ce * b, a * c]
}

export function mul3(a: readonly number[], b: readonly number[]): number[] {
  const out = new Array<number>(9)
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 3; c += 1) {
      out[r * 3 + c] = (a[r * 3] as number) * (b[c] as number) + (a[r * 3 + 1] as number) * (b[3 + c] as number) + (a[r * 3 + 2] as number) * (b[6 + c] as number)
    }
  }
  return out
}

export function apply3(m: readonly number[], v: Vec3): Vec3 {
  return [
    (m[0] as number) * v[0] + (m[1] as number) * v[1] + (m[2] as number) * v[2],
    (m[3] as number) * v[0] + (m[4] as number) * v[1] + (m[5] as number) * v[2],
    (m[6] as number) * v[0] + (m[7] as number) * v[1] + (m[8] as number) * v[2]
  ]
}

/** 三根轴（列）组成的旋转 → 旋转（度，YXZ） */
export function basisToEulerYXZ(x: Vec3, y: Vec3, z: Vec3): Vec3 {
  return rotationToEulerYXZ([x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]])
}

/** 「所在的面」：形状坐标 → 曲线局部坐标的旋转（3×3 行主序） */
export function curvePlaneMatrix(plane: CurvePlane): number[] {
  // 地面 = 绕 X 转 -90°：(x, y, z) → (x, z, -y)；侧面 = 绕 Y 转 90°：(x, y, z) → (z, y, -x)
  if (plane === 'xz') return [1, 0, 0, 0, 0, 1, 0, -1, 0]
  if (plane === 'yz') return [0, 0, 1, 0, 1, 0, -1, 0, 0]
  return [1, 0, 0, 0, 1, 0, 0, 0, 1]
}

export type Mat4 = number[]

/** 位置 / 旋转（度，YXZ）/ 等比缩放 → 4×4（列主序，和 three.js 的 compose 一样） */
export function trsMatrix(position: Vec3, rotation: Vec3, scale: number): Mat4 {
  const R = eulerYXZMatrix(rotation)
  const s = scale
  return [
    (R[0] as number) * s, (R[3] as number) * s, (R[6] as number) * s, 0,
    (R[1] as number) * s, (R[4] as number) * s, (R[7] as number) * s, 0,
    (R[2] as number) * s, (R[5] as number) * s, (R[8] as number) * s, 0,
    position[0], position[1], position[2], 1
  ]
}

export function mulMat4(a: readonly number[], b: readonly number[]): Mat4 {
  const out = new Array<number>(16).fill(0)
  for (let c = 0; c < 4; c += 1) {
    for (let r = 0; r < 4; r += 1) {
      let sum = 0
      for (let k = 0; k < 4; k += 1) sum += (a[k * 4 + r] as number) * (b[c * 4 + k] as number)
      out[c * 4 + r] = sum
    }
  }
  return out
}

export function applyMat4(m: readonly number[], p: Vec3): Vec3 {
  return [
    (m[0] as number) * p[0] + (m[4] as number) * p[1] + (m[8] as number) * p[2] + (m[12] as number),
    (m[1] as number) * p[0] + (m[5] as number) * p[1] + (m[9] as number) * p[2] + (m[13] as number),
    (m[2] as number) * p[0] + (m[6] as number) * p[1] + (m[10] as number) * p[2] + (m[14] as number)
  ]
}

// ── 曲线：一段段（直线 / 圆弧 / 采样）接起来 ──

type LineSeg = { kind: 'line'; a: Vec3; d: Vec3; length: number }
/** 圆弧：c + r·(cos θ·u + sin θ·v)，θ = s / r；u、v 是弧所在面里互相垂直的单位向量（v = 起点处前进的方向） */
type ArcSeg = { kind: 'arc'; c: Vec3; u: Vec3; v: Vec3; r: number; length: number }
/** 采样段：点、单位切线（xyz 连续存放）、每个点在段里的弧长 */
type SampleSeg = { kind: 'samples'; p: Float64Array; t: Float64Array; s: Float64Array; length: number }
export type CurveSeg = LineSeg | ArcSeg | SampleSeg

export type CurvePath = {
  segs: CurveSeg[]
  /** 每段起点在整条曲线上的弧长 */
  starts: number[]
  length: number
  closed: boolean
  /** 曲线所在面的法线（螺旋 = 它的轴），单位向量：实例的朝向按它定 */
  normal: Vec3
  /** 控制点（视口里画成小点；「放在控制点上」就放这些位置），按沿曲线的先后 */
  controls: Vec3[]
  controlS: number[]
  /** 自由曲线：存着的点（存的顺序）在曲线上的弧长，反转方向也算好了；别的形状没有 */
  pointS?: number[]
}

type Sampled = { p: Vec3; t: Vec3 }

function makePath(segs: CurveSeg[], closed: boolean, normal: Vec3, controls: Vec3[], controlS: number[], pointS?: number[]): CurvePath {
  const starts: number[] = []
  let length = 0
  for (const seg of segs) {
    starts.push(length)
    length += seg.length
  }
  const path: CurvePath = { segs, starts, length, closed, normal, controls, controlS }
  if (pointS) path.pointS = pointS
  return path
}

function lineSeg(a: Vec3, b: Vec3): LineSeg | null {
  const d = sub(b, a)
  const length = norm(d)
  if (!(length > 1e-9)) return null
  return { kind: 'line', a: [a[0], a[1], a[2]], d: mul(d, 1 / length), length }
}

function arcSeg(c: Vec3, u: Vec3, v: Vec3, r: number, sweep: number): ArcSeg | null {
  if (!(r > 1e-9) || !(sweep > 1e-12)) return null
  return { kind: 'arc', c, u, v, r, length: r * sweep }
}

/**
 * 一串密的点 → 一个采样段（相邻重合的点并掉）。tangents 不给就按前后两个点算（closed = 首尾相接，端点的切线绕过去算）。
 * at = 每个输入点在段里的弧长（并掉的点和前一个一样）
 */
function sampleSeg(points: Vec3[], tangents: Vec3[] | null, closed: boolean): { seg: SampleSeg | null; at: number[] } {
  const keep: number[] = []
  const at = new Array<number>(points.length).fill(0)
  let acc = 0
  for (let i = 0; i < points.length; i += 1) {
    const p = points[i] as Vec3
    const last = keep.length ? (points[keep[keep.length - 1] as number] as Vec3) : null
    if (last) {
      const d = Math.hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2])
      if (d < 1e-9) {
        at[i] = acc
        continue
      }
      acc += d
    }
    at[i] = acc
    keep.push(i)
  }
  const m = keep.length
  if (m < 2) return { seg: null, at }
  const P = new Float64Array(m * 3)
  const T = new Float64Array(m * 3)
  const S = new Float64Array(m)
  keep.forEach((index, k) => {
    P.set(points[index] as Vec3, k * 3)
    S[k] = at[index] as number
  })
  const pointOf = (k: number): Vec3 => [P[k * 3] as number, P[k * 3 + 1] as number, P[k * 3 + 2] as number]
  for (let k = 0; k < m; k += 1) {
    let t: Vec3
    const given = tangents ? tangents[keep[k] as number] : undefined
    if (given && norm(given) > 1e-12) t = unit(given)
    else {
      const prev = k > 0 ? k - 1 : closed && m > 2 ? m - 2 : 0
      const next = k < m - 1 ? k + 1 : closed && m > 2 ? 1 : m - 1
      t = unit(sub(pointOf(next), pointOf(prev)))
    }
    T.set(t, k * 3)
  }
  return { seg: { kind: 'samples', p: P, t: T, s: S, length: acc }, at }
}

function segAt(seg: CurveSeg, s: number): Sampled {
  if (seg.kind === 'line') return { p: add(seg.a, mul(seg.d, s)), t: [seg.d[0], seg.d[1], seg.d[2]] }
  if (seg.kind === 'arc') {
    const th = seg.r > 0 ? s / seg.r : 0
    const c = Math.cos(th)
    const sn = Math.sin(th)
    return { p: add(seg.c, add(mul(seg.u, seg.r * c), mul(seg.v, seg.r * sn))), t: add(mul(seg.u, -sn), mul(seg.v, c)) }
  }
  const S = seg.s
  const n = S.length
  let lo = 0
  let hi = n - 1
  if (s <= 0) hi = 1
  else if (s >= seg.length) lo = n - 2
  else {
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if ((S[mid] as number) <= s) lo = mid
      else hi = mid
    }
  }
  const span = (S[hi] as number) - (S[lo] as number)
  const f = span > 0 ? clamp((s - (S[lo] as number)) / span, 0, 1) : 0
  const P = seg.p
  const T = seg.t
  const a: Vec3 = [P[lo * 3] as number, P[lo * 3 + 1] as number, P[lo * 3 + 2] as number]
  const b: Vec3 = [P[hi * 3] as number, P[hi * 3 + 1] as number, P[hi * 3 + 2] as number]
  const ta: Vec3 = [T[lo * 3] as number, T[lo * 3 + 1] as number, T[lo * 3 + 2] as number]
  const tb: Vec3 = [T[hi * 3] as number, T[hi * 3 + 1] as number, T[hi * 3 + 2] as number]
  return { p: lerp3(a, b, f), t: unit(lerp3(ta, tb, f), unit(sub(b, a))) }
}

/**
 * 曲线上弧长 s 处的点和切线（单位向量）。wrap = s 绕回来（闭合的曲线默认绕）；不绕时超出两头沿端点的切线直着延长。
 * 空曲线（半径 0 之类）：第一个控制点（没有就原点），切线 +X
 */
export function curveAt(path: CurvePath, s: number, wrap: boolean = path.closed): Sampled {
  const segs = path.segs
  if (!segs.length) {
    const c = path.controls[0]
    return { p: c ? [c[0], c[1], c[2]] : [0, 0, 0], t: [1, 0, 0] }
  }
  const L = path.length
  let x = s
  if (wrap && L > 1e-9) x = mod(x, L)
  if (x <= 0) {
    const at = segAt(segs[0] as CurveSeg, 0)
    if (x < 0) at.p = add(at.p, mul(at.t, x))
    return at
  }
  if (x >= L) {
    const last = segs[segs.length - 1] as CurveSeg
    const at = segAt(last, last.length)
    if (x > L) at.p = add(at.p, mul(at.t, x - L))
    return at
  }
  let lo = 0
  let hi = segs.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if ((path.starts[mid] as number) <= x) lo = mid
    else hi = mid - 1
  }
  return segAt(segs[lo] as CurveSeg, x - (path.starts[lo] as number))
}

export type CurveFrame = { p: Vec3; x: Vec3; y: Vec3; z: Vec3 }

/**
 * 切线 t、曲线所在面的法线 n → 实例的三根轴：X 永远顺着曲线走；
 * stand：Y = 法线（扣掉沿切线的那一份），Z = X × Y（朝外）；flat：Z = 法线，Y = Z × X（面里朝左）。
 * roll = 再绕切线转几度
 */
export function curveBasis(t: Vec3, n: Vec3, align: CurveAlign, roll: number): { x: Vec3; y: Vec3; z: Vec3 } {
  const x = unit(t)
  let w = sub(n, mul(x, dot(n, x)))
  w = norm(w) > 1e-9 ? unit(w) : anyPerp(x)
  let y: Vec3
  let z: Vec3
  if (align === 'stand') {
    y = w
    z = cross(x, y)
  } else {
    z = w
    y = cross(z, x)
  }
  if (roll) {
    const c = Math.cos(roll * RAD)
    const s = Math.sin(roll * RAD)
    const y2 = add(mul(y, c), mul(z, s))
    z = add(mul(y, -s), mul(z, c))
    y = y2
  }
  return { x, y, z }
}

/** 曲线上 s 处实例的位置和三根轴；none = 不转（三根轴就是实例器坐标的轴） */
export function curveFrameAt(path: CurvePath, s: number, align: CurveAlign | 'none', roll: number, wrap: boolean = path.closed): CurveFrame {
  const at = curveAt(path, s, wrap)
  if (align === 'none') return { p: at.p, x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }
  return { p: at.p, ...curveBasis(at.t, path.normal, align, roll) }
}

/** 整条曲线套一个相似变换：先转 R（3×3 行主序）、再等比缩放 k、再平移 t */
export function transformCurve(path: CurvePath, R: readonly number[], k: number, t: Vec3): CurvePath {
  const P = (p: Vec3): Vec3 => add(mul(apply3(R, p), k), t)
  const V = (v: Vec3): Vec3 => apply3(R, v)
  const segs = path.segs.map((seg): CurveSeg => {
    if (seg.kind === 'line') return { kind: 'line', a: P(seg.a), d: V(seg.d), length: seg.length * k }
    if (seg.kind === 'arc') return { kind: 'arc', c: P(seg.c), u: V(seg.u), v: V(seg.v), r: seg.r * k, length: seg.length * k }
    const n = seg.s.length
    const p = new Float64Array(n * 3)
    const tt = new Float64Array(n * 3)
    const s = new Float64Array(n)
    for (let i = 0; i < n; i += 1) {
      p.set(P([seg.p[i * 3] as number, seg.p[i * 3 + 1] as number, seg.p[i * 3 + 2] as number]), i * 3)
      tt.set(V([seg.t[i * 3] as number, seg.t[i * 3 + 1] as number, seg.t[i * 3 + 2] as number]), i * 3)
      s[i] = (seg.s[i] as number) * k
    }
    return { kind: 'samples', p, t: tt, s, length: seg.length * k }
  })
  return makePath(
    segs,
    path.closed,
    unit(V(path.normal), [0, 0, 1]),
    path.controls.map(P),
    path.controlS.map((s) => s * k),
    path.pointS?.map((s) => s * k)
  )
}

function reverseSeg(seg: CurveSeg): CurveSeg {
  if (seg.kind === 'line') return { kind: 'line', a: add(seg.a, mul(seg.d, seg.length)), d: mul(seg.d, -1), length: seg.length }
  if (seg.kind === 'arc') {
    const phi = seg.r > 0 ? seg.length / seg.r : 0
    const c = Math.cos(phi)
    const s = Math.sin(phi)
    // 新起点 = 原终点；新的前进方向 = 原终点切线反过来
    return { ...seg, u: add(mul(seg.u, c), mul(seg.v, s)), v: sub(mul(seg.u, s), mul(seg.v, c)) }
  }
  const n = seg.s.length
  const p = new Float64Array(n * 3)
  const t = new Float64Array(n * 3)
  const s = new Float64Array(n)
  for (let i = 0; i < n; i += 1) {
    const j = n - 1 - i
    p[i * 3] = seg.p[j * 3] as number
    p[i * 3 + 1] = seg.p[j * 3 + 1] as number
    p[i * 3 + 2] = seg.p[j * 3 + 2] as number
    t[i * 3] = -(seg.t[j * 3] as number)
    t[i * 3 + 1] = -(seg.t[j * 3 + 1] as number)
    t[i * 3 + 2] = -(seg.t[j * 3 + 2] as number)
    s[i] = seg.length - (seg.s[j] as number)
  }
  return { kind: 'samples', p, t, s, length: seg.length }
}

/** 反转方向：从另一头走到这一头（闭合的起点不变，转的方向反过来） */
export function reverseCurve(path: CurvePath): CurvePath {
  const L = path.length
  const flip = (s: number): number => (path.closed && L > 1e-9 ? mod(L - s, L) : L - s)
  const order = path.controls.map((p, i) => ({ p, s: flip(path.controlS[i] as number) })).reverse()
  // 闭合的：原来在起点（s = 0）的控制点翻过来还是 0，排到最前面
  if (path.closed) order.sort((a, b) => a.s - b.s)
  return makePath(
    [...path.segs].reverse().map(reverseSeg),
    path.closed,
    path.normal,
    order.map((item) => item.p),
    order.map((item) => item.s),
    path.pointS?.map(flip)
  )
}

/**
 * 折线（可以闭合）+ 圆角：圆角是和两条边都相切的圆弧（半径太大时按两条边各一半的长度收小）。
 * 闭合的从第 0 个点开始（它有圆角就从圆角正中开始）。at = 每个点在曲线上的弧长（有圆角的点算圆角正中）
 */
function cornerSegs(input: Vec3[], closedIn: boolean, radius: number): { segs: CurveSeg[]; at: number[] } {
  const pts: Vec3[] = []
  let map: number[] = []
  for (const p of input) {
    const last = pts[pts.length - 1]
    if (last && norm(sub(p, last)) < 1e-9) {
      map.push(pts.length - 1)
      continue
    }
    map.push(pts.length)
    pts.push(p)
  }
  let closed = closedIn
  if (closed && pts.length > 1 && norm(sub(pts[0] as Vec3, pts[pts.length - 1] as Vec3)) < 1e-9) {
    pts.pop()
    const gone = pts.length
    map = map.map((i) => (i === gone ? 0 : i))
  }
  const n = pts.length
  if (n < 2) return { segs: [], at: input.map(() => 0) }
  if (closed && n < 3) closed = false
  type Corner = { a: Vec3; b: Vec3; c: Vec3; u: Vec3; v: Vec3; r: number; phi: number } | null
  const corner = (i: number): Corner => {
    if (!closed && (i === 0 || i === n - 1)) return null
    const p = pts[i] as Vec3
    const prev = pts[(i - 1 + n) % n] as Vec3
    const next = pts[(i + 1) % n] as Vec3
    const inV = sub(p, prev)
    const outV = sub(next, p)
    const lenIn = norm(inV)
    const lenOut = norm(outV)
    const dIn = mul(inV, 1 / lenIn)
    const dOut = mul(outV, 1 / lenOut)
    const phi = angleOf(dIn, dOut)
    if (!(radius > 0) || phi < 1e-6 || phi > Math.PI - 1e-4) return null
    const tanHalf = Math.tan(phi / 2)
    let t = radius * tanHalf
    let r = radius
    const tMax = Math.min(lenIn, lenOut) / 2
    if (t > tMax) {
      t = tMax
      r = t / tanHalf
    }
    if (!(t > 1e-9) || !(r > 1e-9)) return null
    const inward = unit(sub(dOut, mul(dIn, dot(dOut, dIn))))
    const a = sub(p, mul(dIn, t))
    return { a, b: add(p, mul(dOut, t)), c: add(a, mul(inward, r)), u: mul(inward, -1), v: dIn, r, phi }
  }
  const corners = pts.map((_, i) => corner(i))
  const segs: CurveSeg[] = []
  const vAt = new Array<number>(n).fill(0)
  let acc = 0
  const push = (seg: CurveSeg | null): void => {
    if (!seg) return
    segs.push(seg)
    acc += seg.length
  }
  /** 圆角的前半 / 后半段（闭合曲线从第 0 个角的正中劈开） */
  const half = (k: NonNullable<Corner>, second: boolean): ArcSeg | null => {
    if (!second) return arcSeg(k.c, k.u, k.v, k.r, k.phi / 2)
    const h = k.phi / 2
    const ch = Math.cos(h)
    const sh = Math.sin(h)
    return arcSeg(k.c, add(mul(k.u, ch), mul(k.v, sh)), add(mul(k.u, -sh), mul(k.v, ch)), k.r, k.phi / 2)
  }
  const first = corners[0] ?? null
  let cur: Vec3 = pts[0] as Vec3
  if (closed && first) {
    push(half(first, true))
    cur = first.b
  }
  for (let i = 1; i < n; i += 1) {
    const k = corners[i] ?? null
    if (k) {
      push(lineSeg(cur, k.a))
      vAt[i] = acc + (k.r * k.phi) / 2
      push(arcSeg(k.c, k.u, k.v, k.r, k.phi))
      cur = k.b
    } else {
      push(lineSeg(cur, pts[i] as Vec3))
      vAt[i] = acc
      cur = pts[i] as Vec3
    }
  }
  if (closed) {
    push(lineSeg(cur, first ? first.a : (pts[0] as Vec3)))
    if (first) push(half(first, false))
  }
  return { segs, at: map.map((i) => vAt[i] as number) }
}

/**
 * 平滑曲线：向心 Catmull-Rom（α = 0.5，不会打结、不会在点上冒尖），穿过每一个点。
 * 不闭合的两头按镜像补一个虚点（端点处自然地直着出去）。返回密的点，和每个输入点在里面的序号；不到 3 个不同的点返回 null
 */
function splinePoints(input: Vec3[], closedIn: boolean): { pts: Vec3[]; at: number[] } | null {
  const P: Vec3[] = []
  let map: number[] = []
  for (const p of input) {
    const last = P[P.length - 1]
    if (last && norm(sub(p, last)) < 1e-9) {
      map.push(P.length - 1)
      continue
    }
    map.push(P.length)
    P.push(p)
  }
  const closed = closedIn
  if (closed && P.length > 1 && norm(sub(P[0] as Vec3, P[P.length - 1] as Vec3)) < 1e-9) {
    P.pop()
    const gone = P.length
    map = map.map((i) => (i === gone ? 0 : i))
  }
  const n = P.length
  if (n < 3) return null
  const knot = (a: Vec3, b: Vec3): number => Math.sqrt(Math.max(norm(sub(b, a)), 1e-6))
  const lerpT = (a: Vec3, b: Vec3, ta: number, tb: number, t: number): Vec3 =>
    tb - ta < 1e-12 ? a : add(mul(a, (tb - t) / (tb - ta)), mul(b, (t - ta) / (tb - ta)))
  const pts: Vec3[] = []
  const index = new Array<number>(n).fill(0)
  const spans = closed ? n : n - 1
  for (let i = 0; i < spans; i += 1) {
    const p1 = P[i] as Vec3
    const p2 = P[(i + 1) % n] as Vec3
    const p0 = closed ? (P[(i - 1 + n) % n] as Vec3) : i > 0 ? (P[i - 1] as Vec3) : sub(mul(p1, 2), p2)
    const p3 = closed ? (P[(i + 2) % n] as Vec3) : i + 2 < n ? (P[i + 2] as Vec3) : sub(mul(p2, 2), p1)
    const t0 = 0
    const t1 = t0 + knot(p0, p1)
    const t2 = t1 + knot(p1, p2)
    const t3 = t2 + knot(p2, p3)
    const steps = clamp(Math.ceil(norm(sub(p2, p1)) / 3), 16, 256)
    index[i] = pts.length
    for (let k = 0; k < steps; k += 1) {
      const t = t1 + ((t2 - t1) * k) / steps
      const a1 = lerpT(p0, p1, t0, t1, t)
      const a2 = lerpT(p1, p2, t1, t2, t)
      const a3 = lerpT(p2, p3, t2, t3, t)
      const b1 = lerpT(a1, a2, t0, t2, t)
      const b2 = lerpT(a2, a3, t1, t3, t)
      pts.push(lerpT(b1, b2, t1, t2, t))
    }
  }
  if (closed) pts.push(P[0] as Vec3)
  else {
    index[n - 1] = pts.length
    pts.push(P[n - 1] as Vec3)
  }
  return { pts, at: map.map((i) => index[i] as number) }
}

/**
 * 参数曲线 f(u)（u: 0..1，给点和切线）均匀采 steps 份，marks（几个 u）也正好落在采样点上。
 * 返回采样段、每个 mark 的位置和弧长
 */
function paramSamples(f: (u: number) => Sampled, steps: number, marks: number[], closed: boolean): { seg: SampleSeg | null; points: Vec3[]; s: number[] } {
  const items: Array<{ u: number; mark: number }> = []
  for (let k = 0; k <= steps; k += 1) items.push({ u: k / steps, mark: -1 })
  marks.forEach((u, i) => items.push({ u: clamp(u, 0, 1), mark: i }))
  items.sort((a, b) => a.u - b.u || a.mark - b.mark)
  const us: number[] = []
  const markIndex = new Array<number>(marks.length).fill(0)
  for (const item of items) {
    const last = us[us.length - 1]
    if (last === undefined || item.u - last > 1e-12) us.push(item.u)
    if (item.mark >= 0) markIndex[item.mark] = us.length - 1
  }
  const sampled = us.map(f)
  const built = sampleSeg(
    sampled.map((item) => item.p),
    sampled.map((item) => item.t),
    closed
  )
  return { seg: built.seg, points: markIndex.map((i) => (sampled[i] as Sampled).p), s: markIndex.map((i) => built.at[i] as number) }
}

function circlePath(rx: number, ry: number, startDeg: number): CurvePath {
  const th0 = startDeg * RAD
  const N: Vec3 = [0, 0, 1]
  const quarter = [0, 0.25, 0.5, 0.75]
  const pointAt = (f: number): Vec3 => [rx * Math.cos(th0 + TAU * f), ry * Math.sin(th0 + TAU * f), 0]
  if (Math.abs(rx - ry) <= 1e-9 * Math.max(1, rx, ry)) {
    // 正圆：一整段解析的圆弧
    const seg = arcSeg([0, 0, 0], [Math.cos(th0), Math.sin(th0), 0], [-Math.sin(th0), Math.cos(th0), 0], rx, TAU)
    const L = seg ? seg.length : 0
    return makePath(seg ? [seg] : [], true, N, quarter.map(pointAt), quarter.map((f) => f * L))
  }
  const built = paramSamples(
    (u) => {
      const th = th0 + TAU * u
      return { p: [rx * Math.cos(th), ry * Math.sin(th), 0], t: [-rx * Math.sin(th), ry * Math.cos(th), 0] }
    },
    1024,
    quarter,
    true
  )
  return makePath(built.seg ? [built.seg] : [], true, N, built.points, built.s)
}

/** 曲线节点的形状 → 曲线（形状坐标；反转方向已经算进去） */
export function buildCurve(spec: CurveSpec): CurvePath {
  const N: Vec3 = [0, 0, 1]
  let path: CurvePath
  switch (spec.shape) {
    case 'line': {
      const h = spec.length / 2
      const pts: Vec3[] = [
        [-h, 0, 0],
        [h, 0, 0]
      ]
      const built = cornerSegs(pts, false, 0)
      path = makePath(built.segs, false, N, pts, built.at)
      break
    }
    case 'arc': {
      const sweep = clamp(spec.sweep, 0, 360)
      if (sweep >= 359.999) {
        path = circlePath(spec.radius, spec.radius, spec.centerAngle - 180)
        break
      }
      const r = spec.radius
      const th0 = (spec.centerAngle - sweep / 2) * RAD
      const seg = arcSeg([0, 0, 0], [Math.cos(th0), Math.sin(th0), 0], [-Math.sin(th0), Math.cos(th0), 0], r, sweep * RAD)
      const L = seg ? seg.length : 0
      const at = (f: number): Vec3 => [r * Math.cos(th0 + sweep * RAD * f), r * Math.sin(th0 + sweep * RAD * f), 0]
      path = makePath(seg ? [seg] : [], false, N, [at(0), at(0.5), at(1)], [0, L / 2, L])
      break
    }
    case 'circle':
      path = circlePath(spec.radius, spec.radiusY, spec.startAngle)
      break
    case 'spiral': {
      const turns = Math.max(0, spec.turns)
      const r0 = spec.radius
      const r1 = spec.endRadius
      const h = spec.rise
      const th0 = spec.startAngle * RAD
      const span = turns * TAU
      const f = (u: number): Sampled => {
        const th = th0 + span * u
        const r = r0 + (r1 - r0) * u
        const c = Math.cos(th)
        const s = Math.sin(th)
        return { p: [r * c, r * s, -h / 2 + h * u], t: [(r1 - r0) * c - r * s * span, (r1 - r0) * s + r * c * span, h] }
      }
      // 每四分之一圈一个控制点
      const quarters = Math.floor(turns * 4 + 1e-9)
      const marks = turns > 0 ? Array.from({ length: quarters + 1 }, (_, k) => Math.min(1, k / (turns * 4))) : [0]
      if ((marks[marks.length - 1] as number) < 1 - 1e-9) marks.push(1)
      const built = paramSamples(f, clamp(Math.ceil(turns * 256), 64, 8192), marks, false)
      path = makePath(built.seg ? [built.seg] : [], false, N, built.points, built.s)
      break
    }
    case 'wave': {
      const L = spec.length
      const A = spec.amplitude
      const cycles = Math.max(0, spec.cycles)
      const ph = spec.phase * RAD
      const w = TAU * cycles
      const f = (u: number): Sampled => ({ p: [-L / 2 + L * u, A * Math.sin(w * u + ph), 0], t: [L, A * w * Math.cos(w * u + ph), 0] })
      // 每四分之一个周期一个控制点（波峰、波谷、过零点）
      const quarters = Math.floor(cycles * 4 + 1e-9)
      const marks = cycles > 0 ? Array.from({ length: quarters + 1 }, (_, j) => Math.min(1, j / (cycles * 4))) : [0]
      if ((marks[marks.length - 1] as number) < 1 - 1e-9) marks.push(1)
      const built = paramSamples(f, clamp(Math.ceil(cycles * 128), 128, 8192), marks, false)
      path = makePath(built.seg ? [built.seg] : [], false, N, built.points, built.s)
      break
    }
    case 'polygon': {
      const sides = Math.round(clamp(spec.sides, 3, 64))
      const star = spec.inner < 99.999
      const th0 = spec.startAngle * RAD
      const count = star ? sides * 2 : sides
      const pts: Vec3[] = []
      for (let k = 0; k < count; k += 1) {
        const th = th0 + (TAU * k) / count
        const r = star && k % 2 === 1 ? (spec.radius * spec.inner) / 100 : spec.radius
        pts.push([r * Math.cos(th), r * Math.sin(th), 0])
      }
      const built = cornerSegs(pts, true, spec.cornerRadius)
      path = makePath(built.segs, true, N, pts, built.at)
      break
    }
    case 'rect': {
      const w = spec.rectWidth / 2
      const h = spec.rectHeight / 2
      // 从底边正中开始（和圆环一样从「下面」开始），逆时针
      const pts: Vec3[] = [
        [0, -h, 0],
        [w, -h, 0],
        [w, h, 0],
        [-w, h, 0],
        [-w, -h, 0]
      ]
      const built = cornerSegs(pts, true, spec.cornerRadius)
      path = makePath(built.segs, true, N, pts.slice(1), built.at.slice(1))
      break
    }
    default: {
      const pts = spec.points
      const closed = spec.closed && pts.length >= 3
      const spline = spec.smooth ? splinePoints(pts, closed) : null
      if (spline) {
        const built = sampleSeg(spline.pts, null, closed)
        const at = spline.at.map((i) => built.at[i] ?? 0)
        path = makePath(built.seg ? [built.seg] : [], closed, N, pts, at, at)
      } else {
        const built = cornerSegs(pts, closed, spec.cornerRadius)
        path = makePath(built.segs, closed && built.segs.length > 0, N, pts, built.at, built.at)
      }
    }
  }
  return spec.reverse ? reverseCurve(path) : path
}

/**
 * 画曲线用的折线（3D 视口）：直线两头、圆弧每 2° 一个点、采样段按采样点（太密就隔几个取一个）；闭合的最后回到起点。
 * s = 每个点的弧长（点线加点时用）
 */
export function curvePolyline(path: CurvePath): { points: Float32Array; s: Float32Array } {
  const xyz: number[] = []
  const ss: number[] = []
  const push = (p: Vec3, s: number): void => {
    xyz.push(p[0], p[1], p[2])
    ss.push(s)
  }
  path.segs.forEach((seg, i) => {
    const start = path.starts[i] as number
    if (seg.kind === 'line') push(seg.a, start)
    else if (seg.kind === 'arc') {
      const sweep = seg.r > 0 ? seg.length / seg.r : 0
      const n = Math.max(1, Math.ceil(sweep / (2 * RAD)))
      for (let k = 0; k < n; k += 1) push(segAt(seg, (seg.length * k) / n).p, start + (seg.length * k) / n)
    } else {
      const count = seg.s.length
      const stride = Math.max(1, Math.floor(count / 2048))
      for (let k = 0; k < count - 1; k += stride) push([seg.p[k * 3] as number, seg.p[k * 3 + 1] as number, seg.p[k * 3 + 2] as number], start + (seg.s[k] as number))
    }
  })
  if (path.segs.length) push(curveAt(path, path.length, false).p, path.length)
  else push(path.controls[0] ?? [0, 0, 0], 0)
  return { points: Float32Array.from(xyz), s: Float32Array.from(ss) }
}

// ── 切线一共转了多少（弯卡片切几段按它定） ──

function segTurn(seg: CurveSeg, a: number, b: number): number {
  if (!(b > a) || seg.kind === 'line') return 0
  if (seg.kind === 'arc') return seg.r > 0 ? (b - a) / seg.r : 0
  const S = seg.s
  const T = seg.t
  let total = 0
  let prev = segAt(seg, a).t
  // 第一个弧长 > a 的采样点
  let lo = 0
  let hi = S.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if ((S[mid] as number) <= a) lo = mid + 1
    else hi = mid
  }
  for (let k = lo; k < S.length && (S[k] as number) < b; k += 1) {
    const t: Vec3 = [T[k * 3] as number, T[k * 3 + 1] as number, T[k * 3 + 2] as number]
    total += angleOf(prev, t)
    prev = t
  }
  return total + angleOf(prev, segAt(seg, b).t)
}

function turnRange(path: CurvePath, a: number, b: number): number {
  let total = 0
  path.segs.forEach((seg, i) => {
    const start = path.starts[i] as number
    const end = start + seg.length
    if (end > a && start < b) total += segTurn(seg, Math.max(a, start) - start, Math.min(b, end) - start)
    // 段和段之间的拐角（没倒圆角的折线）
    if (i > 0 && start > a && start < b) {
      const before = path.segs[i - 1] as CurveSeg
      total += angleOf(segAt(before, before.length).t, segAt(seg, 0).t)
    }
  })
  return total
}

/** 弧长从 a 到 b 这一段，切线一共转了多少弧度（闭合的绕过接口算；不闭合的两头外面是直的，不转） */
export function curveTurn(path: CurvePath, a: number, b: number): number {
  const L = path.length
  if (!path.segs.length || !(L > 1e-9)) return 0
  let lo = Math.min(a, b)
  let hi = Math.max(a, b)
  if (!path.closed) {
    lo = Math.max(0, lo)
    hi = Math.min(L, hi)
    return hi > lo ? turnRange(path, lo, hi) : 0
  }
  const first = path.segs[0] as CurveSeg
  const last = path.segs[path.segs.length - 1] as CurveSeg
  const seam = angleOf(segAt(last, last.length).t, segAt(first, 0).t)
  const loops = Math.floor((hi - lo) / L)
  const rest = hi - lo - loops * L
  const once = loops ? turnRange(path, 0, L) + seam : 0
  const x = mod(lo, L)
  const y = x + rest
  const part = y <= L ? turnRange(path, x, y) : turnRange(path, x, L) + seam + turnRange(path, 0, y - L)
  return Math.min(loops, 4) * once + part
}

// ── 沿曲线摆放 ──

export type CurveSpread = {
  mode: 'count' | 'spacing' | 'points'
  count: number
  /** 按间距时相邻两个隔多远（毫米） */
  spacing: number
  /** 从曲线的百分之几放到百分之几 */
  start: number
  end: number
}

/** 最多摆多少个（防止间距填得太小卡死） */
export const CURVE_INSTANCE_MAX = 500

/**
 * 每个实例在曲线上的弧长（还没加「沿曲线偏移」）。
 * 按数量：闭合的曲线整圈均分（首尾不重合），否则两头都放；按间距：从起点每隔一段放一个；放在控制点上：范围里的每个控制点
 */
export function curveSpots(path: CurvePath, spread: CurveSpread): number[] {
  const L = path.length
  const a = (clamp(spread.start, 0, 100) / 100) * L
  const b = (clamp(spread.end, 0, 100) / 100) * L
  const span = b - a
  const full = path.closed && Math.abs(span) >= L - 1e-6 && L > 1e-9
  if (spread.mode === 'points') {
    const lo = Math.min(a, b) - 1e-6
    const hi = Math.max(a, b) + 1e-6
    const list = path.controlS.filter((s) => s >= lo && s <= hi)
    // 整圈时终点和起点是同一个地方：别放两个
    const kept = full ? list.filter((s) => s < L - 1e-6) : list
    return (b < a ? [...kept].reverse() : kept).slice(0, CURVE_INSTANCE_MAX)
  }
  if (spread.mode === 'spacing') {
    const step = Math.max(1, spread.spacing)
    const fit = Math.floor(Math.abs(span) / step + 1e-6)
    const n = Math.min(CURVE_INSTANCE_MAX, Math.abs(span) < 1e-9 ? 1 : full ? Math.max(1, fit) : fit + 1)
    const dir = span < 0 ? -1 : 1
    return Array.from({ length: n }, (_, k) => a + dir * k * step)
  }
  const n = Math.round(clamp(spread.count, 1, CURVE_INSTANCE_MAX))
  if (n === 1) return [a]
  const step = full ? span / n : span / (n - 1)
  return Array.from({ length: n }, (_, k) => a + k * step)
}

// ── 弯曲：卡片顺着曲线弯过去 ──

export type CurveBend = {
  /** 曲线（实例器坐标） */
  path: CurvePath
  /** 实例原点在曲线上的弧长 */
  s0: number
  /** 0..1：0 = 不弯（刚性摆放），1 = 完全贴着曲线 */
  amount: number
  align: CurveAlign
  /** 绕曲线转（度） */
  roll: number
  /** 平面自己的坐标 → 实例局部坐标（4×4 列主序）：实例大小、偏移、随机、子树里各层的变换都在里面 */
  local: Mat4
}

/** 弯曲的刚性参考：实例原点处的标架（每张卡片算一次，所有顶点共用） */
export function bendRigid(bend: CurveBend): CurveFrame {
  return curveFrameAt(bend.path, bend.s0, bend.align, bend.roll, bend.path.closed)
}

/**
 * 实例局部坐标里的一点 q → 实例器坐标。
 * 刚性：C(s0) + X·qx + Y·qy + Z·qz；弯过去：qx 换成沿曲线走的弧长 —— C(s0 + qx) + Y(s0 + qx)·qy + Z(s0 + qx)·qz；
 * amount 在两者之间线性过渡
 */
export function bendPoint(bend: CurveBend, rigid: CurveFrame, q: Vec3): Vec3 {
  const pr = add(rigid.p, add(mul(rigid.x, q[0]), add(mul(rigid.y, q[1]), mul(rigid.z, q[2]))))
  if (!(bend.amount > 0)) return pr
  const f = curveFrameAt(bend.path, bend.s0 + q[0], bend.align, bend.roll, bend.path.closed)
  const pb = add(f.p, add(mul(f.y, q[1]), mul(f.z, q[2])))
  return bend.amount >= 1 ? pb : lerp3(pr, pb, bend.amount)
}

// ── 自由曲线的点 ──

/** 自由曲线的点存成 JSON：[[x, y], [x, y, z], …]（形状坐标，毫米）。坏了 / 空的返回 null */
export function decodeCurvePoints(text: string): Vec3[] | null {
  if (!text) return null
  try {
    const raw = JSON.parse(text) as unknown
    if (!Array.isArray(raw)) return null
    const out: Vec3[] = []
    for (const item of raw) {
      if (!Array.isArray(item) || item.length < 2) return null
      const x = Number(item[0])
      const y = Number(item[1])
      const z = item.length > 2 ? Number(item[2]) : 0
      if (![x, y, z].every(Number.isFinite)) return null
      out.push([x, y, z])
    }
    return out.length ? out : null
  } catch {
    return null
  }
}

export function encodeCurvePoints(points: readonly Vec3[]): string {
  const r = (value: number): number => Math.round(value * 10) / 10 || 0
  return JSON.stringify(points.map((p) => (Math.abs(p[2]) < 0.05 ? [r(p[0]), r(p[1])] : [r(p[0]), r(p[1]), r(p[2])])))
}

/** 新建的自由曲线：横穿画面的一道 S 弯 */
export function defaultFreePoints(size: CurveSize): Vec3[] {
  const W = size.width
  const at = (x: number, y: number): Vec3 => [Math.round(W * x), Math.round(W * y), 0]
  return [at(-0.4, -0.22), at(-0.13, 0.2), at(0.13, -0.2), at(0.4, 0.22)]
}

/**
 * 「转成自由曲线」：现在的形状换成一串点（形状坐标，不含反转方向 —— 节点上的「反转方向」照样起作用）。
 * 圆弧、圆、螺旋、波浪按平滑曲线穿过一圈点（看上去和原来几乎一样），多边形、矩形按折线（圆角照旧）
 */
export function curveToFree(spec: CurveSpec): { points: Vec3[]; smooth: boolean; closed: boolean } {
  const ring = (rx: number, ry: number, startDeg: number, sweepDeg: number, steps: number, closed: boolean): Vec3[] => {
    const out: Vec3[] = []
    const n = closed ? steps : steps + 1
    for (let j = 0; j < n; j += 1) {
      const th = (startDeg + (sweepDeg * j) / steps) * RAD
      out.push([rx * Math.cos(th), ry * Math.sin(th), 0])
    }
    return out
  }
  switch (spec.shape) {
    case 'line':
      return { points: [[-spec.length / 2, 0, 0], [spec.length / 2, 0, 0]], smooth: false, closed: false }
    case 'arc': {
      const sweep = clamp(spec.sweep, 0, 360)
      const full = sweep >= 359.999
      const steps = Math.max(2, Math.ceil(sweep / 45))
      return { points: ring(spec.radius, spec.radius, spec.centerAngle - sweep / 2, sweep, steps, full), smooth: true, closed: full }
    }
    case 'circle':
      return { points: ring(spec.radius, spec.radiusY, spec.startAngle, 360, 8, true), smooth: true, closed: true }
    case 'spiral': {
      const turns = Math.max(0, spec.turns)
      const steps = Math.max(2, Math.ceil(turns * 8))
      const points: Vec3[] = []
      for (let j = 0; j <= steps; j += 1) {
        const u = j / steps
        const th = spec.startAngle * RAD + turns * TAU * u
        const r = spec.radius + (spec.endRadius - spec.radius) * u
        points.push([r * Math.cos(th), r * Math.sin(th), -spec.rise / 2 + spec.rise * u])
      }
      return { points, smooth: true, closed: false }
    }
    case 'wave': {
      const cycles = Math.max(0, spec.cycles)
      const steps = Math.max(2, Math.ceil(cycles * 4))
      const points: Vec3[] = []
      for (let j = 0; j <= steps; j += 1) {
        const u = j / steps
        points.push([-spec.length / 2 + spec.length * u, spec.amplitude * Math.sin(TAU * cycles * u + spec.phase * RAD), 0])
      }
      return { points, smooth: true, closed: false }
    }
    case 'polygon': {
      const path = buildCurve({ ...spec, reverse: false })
      return { points: path.controls.map((p) => [p[0], p[1], p[2]]), smooth: false, closed: true }
    }
    case 'rect': {
      const w = spec.rectWidth / 2
      const h = spec.rectHeight / 2
      return { points: [[0, -h, 0], [w, -h, 0], [w, h, 0], [-w, h, 0], [-w, -h, 0]], smooth: false, closed: true }
    }
    default:
      return { points: spec.points.map((p) => [p[0], p[1], p[2]]), smooth: spec.smooth, closed: spec.closed }
  }
}

/**
 * 在自由曲线上 sHit（弧长）处加一个点：返回新点该插在存着的第几个（插进去之后它就是那个序号）。
 * pointS = 存着的每个点的弧长（CurvePath.pointS）。按沿曲线的先后找 sHit 前后两个点，插在它们中间
 */
export function curveInsertIndex(pointS: readonly number[], closed: boolean, sHit: number): number {
  const n = pointS.length
  if (n < 2) return n
  const order = pointS.map((s, i) => ({ s, i })).sort((a, b) => a.s - b.s || a.i - b.i)
  let p = -1
  for (let k = 0; k < n; k += 1) if ((order[k] as { s: number }).s <= sHit) p = k
  const before = p >= 0 ? (order[p] as { i: number }).i : null
  const after = p + 1 < n ? (order[p + 1] as { i: number }).i : closed ? (order[0] as { i: number }).i : null
  if (before === null) return after === 0 ? 0 : n
  if (after === null) return before === n - 1 ? n : before
  if (after === before + 1) return after
  if (before === after + 1) return before
  // 闭合曲线首尾之间（最后一个点和第 0 个点之间）：接在最后
  return n
}
