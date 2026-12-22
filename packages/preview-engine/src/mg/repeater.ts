/**
 * 重复器：把一个图层复制 n 份，每份带自己的变换矩阵、不透明度、时间延迟和序号 / 比例，给 DSL 逐份绘制。
 * 模式：step（AE / Lottie 重复器：每份在前一份基础上再叠一次「位移·旋转·缩放」，连乘出弧线 / 螺旋）、
 * linear（线性铺开到最后一份的目标值）、radial（环形，0° = 12 点、顺时针）、grid（网格 / 蜂窝）、
 * path（沿路径等距排开，可让整列沿路径行进）、points（给定点或泊松散点，带随机缩放 / 旋转）。
 * 另有 mo.js Burst：从一点向外放射飞出的小元素（庆祝、爆点、火花），纯函数求任意时刻位置。
 *
 * 一切随机都走 rand(seed, i, k)；结果按参数缓存（与时间无关的部分）。
 *
 * 来源：99b §17–20（Lottie Repeater、Graphite Repeat / Copy to Points、mo.js Burst / ShapeSwirl，报告 09、10、12）。
 */

import type { PathSampler, Pt } from './types'
import { rand, poissonDisk } from './random'
import { distribute, type StaggerSpec } from './timeline'
import { easeFn, type EaseSpec } from './ease'

/** 2D 仿射 [a b c d e f]（与 canvas setTransform 同序） */
export type Mat = [number, number, number, number, number, number]

export interface CopyXform {
  i: number
  n: number
  /** i/(n−1) */
  u: number
  /** 变换矩阵（乘在图层原点处） */
  m: Mat
  x: number
  y: number
  /** 弧度 */
  rotate: number
  scaleX: number
  scaleY: number
  opacity: number
  /** 相对第一份的延迟（秒） */
  delay: number
}

export interface RepeaterSpec {
  mode?: 'step' | 'linear' | 'radial' | 'grid' | 'path' | 'points'
  count?: number
  /** step：起始偏移（可小数、负数） */
  offset?: number
  order?: 'above' | 'below'
  seed?: number
  /** 每份延迟（秒）或完整错开规则 */
  stagger?: number | StaggerSpec
  // step
  position?: readonly [number, number]
  rotate?: number
  scale?: number | readonly [number, number]
  anchor?: readonly [number, number]
  startOpacity?: number
  endOpacity?: number
  compound?: boolean
  // linear
  to?: { x?: number; y?: number; rotate?: number; scale?: number; opacity?: number }
  // radial
  radius?: number
  radiusX?: number
  radiusY?: number
  startAngle?: number
  sweep?: number
  orient?: boolean
  // grid
  cols?: number
  rows?: number
  gap?: readonly [number, number]
  hex?: boolean
  // path
  startOffset?: number
  spacing?: number
  // points
  points?: ReadonlyArray<readonly [number, number]> | 'poisson'
  area?: readonly [number, number]
  separation?: number
  scaleMin?: number
  scaleMax?: number
  rotRange?: number
}

const I: Mat = [1, 0, 0, 1, 0, 0]
const mm = (A: Mat, B: Mat): Mat => [
  A[0] * B[0] + A[2] * B[1],
  A[1] * B[0] + A[3] * B[1],
  A[0] * B[2] + A[2] * B[3],
  A[1] * B[2] + A[3] * B[3],
  A[0] * B[4] + A[2] * B[5] + A[4],
  A[1] * B[4] + A[3] * B[5] + A[5]
]
const T = (x: number, y: number): Mat => [1, 0, 0, 1, x, y]
const R = (rad: number): Mat => [Math.cos(rad), Math.sin(rad), -Math.sin(rad), Math.cos(rad), 0, 0]
const Sc = (sx: number, sy: number): Mat => [sx, 0, 0, sy, 0, 0]
const inv = (m: Mat): Mat => {
  const det = m[0] * m[3] - m[1] * m[2] || 1e-12
  const a = m[3] / det
  const b = -m[1] / det
  const c = -m[2] / det
  const d = m[0] / det
  return [a, b, c, d, -(a * m[4] + c * m[5]), -(b * m[4] + d * m[5])]
}
const rad = (deg: number): number => (deg * Math.PI) / 180
const nn = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : d)

function decompose(m: Mat): { x: number; y: number; rotate: number; scaleX: number; scaleY: number } {
  const sx = Math.hypot(m[0], m[1])
  const rot = Math.atan2(m[1], m[0])
  const sy = sx > 1e-12 ? (m[0] * m[3] - m[1] * m[2]) / sx : Math.hypot(m[2], m[3])
  return { x: m[4], y: m[5], rotate: rot, scaleX: sx, scaleY: sy }
}

/** AE 重复器的一步：T(p)·T(a)·R(r)·S(s)·T(−a)；frac 用于小数份数 */
function stepMat(spec: RepeaterSpec, frac = 1): Mat {
  const p = spec.position ?? [0, 0]
  const a = spec.anchor ?? [0, 0]
  const s = spec.scale ?? 1
  const sx = Array.isArray(s) ? nn(s[0], 1) : nn(s as number, 1)
  const sy = Array.isArray(s) ? nn(s[1], 1) : nn(s as number, 1)
  return mm(mm(mm(mm(T(p[0] * frac, p[1] * frac), T(a[0], a[1])), R(rad(nn(spec.rotate, 0)) * frac)), Sc(Math.pow(Math.max(1e-6, sx), frac), Math.pow(Math.max(1e-6, sy), frac))), T(-a[0], -a[1]))
}

function stepCopies(spec: RepeaterSpec, n: number): Mat[] {
  const offset = nn(spec.offset, 0)
  const one = stepMat(spec)
  const out: Mat[] = []
  for (let i = 0; i < n; i += 1) {
    const k = i + offset
    if (spec.compound === false) {
      const p = spec.position ?? [0, 0]
      const a = spec.anchor ?? [0, 0]
      const s = spec.scale ?? 1
      const sx = Array.isArray(s) ? nn(s[0], 1) : nn(s as number, 1)
      const sy = Array.isArray(s) ? nn(s[1], 1) : nn(s as number, 1)
      out.push(mm(mm(mm(mm(T(p[0] * k, p[1] * k), T(a[0], a[1])), R(rad(nn(spec.rotate, 0)) * k)), Sc(Math.pow(Math.max(1e-6, sx), k), Math.pow(Math.max(1e-6, sy), k))), T(-a[0], -a[1])))
      continue
    }
    const whole = Math.floor(k)
    const base = whole >= 0 ? one : inv(one)
    let m = I
    for (let j = 0; j < Math.abs(whole); j += 1) m = mm(m, base)
    out.push(mm(m, stepMat(spec, k - whole)))
  }
  return out
}

const cache = new Map<string, CopyXform[]>()

/**
 * 算出每一份的变换（绘制顺序 = 数组顺序；order:'below' 时倒序）。长度单位全是像素，角度是度。
 * 路径模式需要 env.path（按弧长取样器）；points 模式可用 env.points 覆盖。
 */
export function repeaterCopies(spec: RepeaterSpec, env: { path?: PathSampler; points?: readonly Pt[] } = {}): CopyXform[] {
  const key = env.path || env.points ? '' : JSON.stringify(spec)
  if (key) {
    const hit = cache.get(key)
    if (hit) return hit
  }
  const mode = spec.mode ?? 'step'
  const seed = Math.round(nn(spec.seed, 0))
  const countRaw = Math.max(0, nn(spec.count, mode === 'grid' ? nn(spec.cols, 3) * nn(spec.rows, 3) : 5))
  let n = Math.min(500, Math.ceil(countRaw))
  const mats: Mat[] = []
  const alphas: number[] = []
  if (mode === 'step') {
    mats.push(...stepCopies(spec, n))
    for (let i = 0; i < n; i += 1) alphas.push(nn(spec.startOpacity, 1) + (nn(spec.endOpacity, 1) - nn(spec.startOpacity, 1)) * (n > 1 ? i / (n - 1) : 0))
  } else if (mode === 'linear') {
    const to = spec.to ?? { x: 100 }
    for (let i = 0; i < n; i += 1) {
      const f = n > 1 ? i / (n - 1) : 0
      const s = 1 + (nn(to.scale, 1) - 1) * f
      mats.push(mm(mm(T(nn(to.x, 0) * f, nn(to.y, 0) * f), R(rad(nn(to.rotate, 0)) * f)), Sc(s, s)))
      alphas.push(1 + (nn(to.opacity, 1) - 1) * f)
    }
  } else if (mode === 'radial') {
    const sweep = nn(spec.sweep, 360)
    const cnt = Math.abs(sweep % 360) < 1e-9 ? n : Math.max(n - 1, 1)
    const rx = nn(spec.radiusX, nn(spec.radius, 100))
    const ry = nn(spec.radiusY, nn(spec.radius, 100))
    for (let i = 0; i < n; i += 1) {
      const th = rad(nn(spec.startAngle, 0) + (i * sweep) / cnt)
      const pos = T(rx * Math.sin(th), -ry * Math.cos(th))
      mats.push(spec.orient === false ? pos : mm(pos, R(th)))
      alphas.push(1)
    }
  } else if (mode === 'grid') {
    const cols = Math.max(1, Math.round(nn(spec.cols, 3)))
    const rows = Math.max(1, Math.round(nn(spec.rows, Math.ceil(n / cols))))
    n = Math.min(n, cols * rows)
    const gx = nn(spec.gap?.[0], 60)
    const gy = nn(spec.gap?.[1], gx)
    for (let i = 0; i < n; i += 1) {
      const c = i % cols
      const r = Math.floor(i / cols)
      mats.push(T((c - (cols - 1) / 2) * gx + (spec.hex && r % 2 ? gx / 2 : 0), (r - (rows - 1) / 2) * gy))
      alphas.push(1)
    }
  } else if (mode === 'path') {
    const path = env.path
    if (path && path.length > 0) {
      const L = path.length
      const spacing = spec.spacing && spec.spacing > 0 ? spec.spacing : null
      if (spacing) n = Math.min(500, Math.max(1, Math.floor(L / spacing) + 1))
      for (let i = 0; i < n; i += 1) {
        const f = spacing ? (i * spacing) / L : n > 1 ? i / (n - 1) : 0
        let s = (f + nn(spec.startOffset, 0)) * L
        s = ((s % L) + L) % L
        const q = path.at(s)
        mats.push(spec.orient === false ? T(q.x, q.y) : mm(T(q.x, q.y), R(q.angle)))
        alphas.push(1)
      }
    }
  } else {
    const pts: Pt[] = env.points
      ? [...env.points]
      : spec.points === 'poisson' || !spec.points
        ? poissonDisk(nn(spec.area?.[0], 400), nn(spec.area?.[1], 300), Math.max(2, nn(spec.separation, 40)), seed).map((p) => ({ x: p.x - nn(spec.area?.[0], 400) / 2, y: p.y - nn(spec.area?.[1], 300) / 2 }))
        : spec.points.map((p) => ({ x: nn(p[0], 0), y: nn(p[1], 0) }))
    n = Math.min(pts.length, spec.count !== undefined ? n : pts.length)
    for (let i = 0; i < n; i += 1) {
      const s = nn(spec.scaleMin, 1) + (nn(spec.scaleMax, 1) - nn(spec.scaleMin, 1)) * rand(seed, i, 1)
      mats.push(mm(mm(T(pts[i].x, pts[i].y), R(rad((rand(seed, i, 2) - 0.5) * nn(spec.rotRange, 0)))), Sc(s, s)))
      alphas.push(1)
    }
  }
  const count = mats.length
  // 小数份数：最后一份按小数部分淡入（count 可以平滑地做动画）
  const fracPart = countRaw - Math.floor(countRaw)
  if (fracPart > 1e-6 && count === Math.ceil(countRaw)) alphas[count - 1] *= fracPart
  const st = spec.stagger
  const delays = typeof st === 'number' ? mats.map((_, i) => i * st) : st && typeof st === 'object' ? distribute(st, count) : mats.map(() => 0)
  const out: CopyXform[] = mats.map((m, i) => ({ i, n: count, u: count > 1 ? i / (count - 1) : 0, m, ...decompose(m), opacity: Math.max(0, Math.min(1, alphas[i] ?? 1)), delay: delays[i] ?? 0 }))
  if (spec.order === 'below') out.reverse()
  if (key) {
    if (cache.size > 128) cache.clear()
    cache.set(key, out)
  }
  return out
}

type MP = { def: unknown; doc: string }
const mp = (def: unknown, doc: string): MP => ({ def, doc })

/** 模式目录（中文名 + 给 AI 的说明 + 参数；长度在 DSL 里是短边 S 的比例） */
export const REPEATER_MODES: Record<NonNullable<RepeaterSpec['mode']>, { label: string; doc: string; params: Record<string, MP> }> = {
  step: { label: '步进复制', doc: 'AE-style repeater: each copy applies position/rotate/scale again on top of the previous (compound) → arcs, spirals, tunnels; startOpacity→endOpacity fades the trail.', params: { count: mp(5, '份数'), position: mp([0.05, 0], '每步位移 [x,y]（S）'), rotate: mp(0, '每步旋转（度）'), scale: mp(1, '每步缩放'), anchor: mp([0, 0], '旋转缩放锚点（S）'), startOpacity: mp(1, '第一份不透明度'), endOpacity: mp(1, '最后一份不透明度'), offset: mp(0, '起始偏移（份）'), compound: mp(true, '是否连乘') } },
  linear: { label: '线性铺开', doc: 'Copies spread linearly; `to` = offset/rotate/scale/opacity reached by the LAST copy (fans, trails, ladders).', params: { count: mp(5, '份数'), to: mp({ x: 0.3, y: 0, rotate: 0, scale: 1, opacity: 1 }, '最后一份的目标（x/y 为 S）') } },
  radial: { label: '环形排列', doc: 'Copies around a circle (0° = 12 o\'clock, clockwise); orient rotates each copy to face outward (art drawn pointing up).', params: { count: mp(8, '份数'), radius: mp(0.15, '半径（S）'), startAngle: mp(0, '起始角（度）'), sweep: mp(360, '张角（度）'), orient: mp(true, '朝外旋转') } },
  grid: { label: '网格', doc: 'cols×rows grid centred on the layer; hex:true offsets odd rows; pair with stagger {from:"center", grid:[cols,rows]} for ripples.', params: { cols: mp(4, '列'), rows: mp(3, '行'), gap: mp([0.08, 0.08], '间距 [x,y]（S）'), hex: mp(false, '蜂窝错位') } },
  path: { label: '沿路径', doc: 'Copies spaced along `d` (SVG path in the layer box, 0..100); animate startOffset to march them along; orient follows the tangent.', params: { count: mp(8, '份数'), spacing: mp(0, '间距（S，给了就按间距）'), startOffset: mp(0, '起点偏移 0..1（可动画）'), orient: mp(true, '沿切线旋转') } },
  points: { label: '散点', doc: 'Copies at given points or Poisson-disc scattered inside `area` (S); random scale between scaleMin/Max and rotation ±rotRange/2.', params: { points: mp('poisson', '点列表 [[x,y]…]（S）或 "poisson"'), area: mp([0.6, 0.4], '散布范围 [w,h]（S）'), separation: mp(0.06, '最小间距（S）'), scaleMin: mp(1, '最小缩放'), scaleMax: mp(1, '最大缩放'), rotRange: mp(0, '随机旋转范围（度）'), seed: mp(0, '种子') } }
}

export function repeaterIssues(spec: unknown): string[] {
  if (spec === undefined || spec === null) return []
  if (typeof spec !== 'object' || Array.isArray(spec)) return ['repeat 要是 { mode, count, ... } 对象']
  const s = spec as Record<string, unknown>
  const mode = String(s.mode ?? 'step')
  const def = (REPEATER_MODES as Record<string, { params: Record<string, MP> }>)[mode]
  if (!def) return [`repeat.mode「${mode}」不存在；可用：${Object.keys(REPEATER_MODES).join(' / ')}`]
  const allowed = new Set([...Object.keys(def.params), 'mode', 'count', 'order', 'seed', 'stagger'])
  const out: string[] = []
  for (const k of Object.keys(s)) if (!allowed.has(k)) out.push(`repeat（${mode}）没有参数「${k}」；可用：${[...allowed].join(', ')}`)
  const count = s.count
  if (count !== undefined && (typeof count !== 'number' || count < 0 || count > 500)) out.push('repeat.count 要是 0..500 的数字')
  return out
}

// ── mo.js Burst ──────────────────────────────────────────────────────

export interface BurstSpec {
  count?: number
  /** 张角（度） */
  degree?: number
  /** 起始角（度，0 = 12 点） */
  angle?: number
  /** 半径 [起, 止]（像素） */
  radius?: readonly [number, number]
  radiusX?: readonly [number, number]
  radiusY?: readonly [number, number]
  ease?: EaseSpec
  /** 缩放 / 不透明度 / 自转（度） [起, 止] */
  scale?: readonly [number, number]
  opacity?: readonly [number, number]
  spin?: readonly [number, number]
  /** 每个粒子方向随机偏差（度） */
  angleJitter?: number
  /** 每个粒子飞行距离随机倍数 [min, max] */
  pathScale?: readonly [number, number]
  /** 每个粒子起跑延迟随机（0..1 的比例） */
  delayJitter?: number
  /** 螺旋摆动：size 度、frequency 次 */
  swirl?: { size?: number; frequency?: number }
  /** 粒子朝向：radial = 沿放射方向 */
  orient?: 'radial' | 'none'
  seed?: number
}

export interface BurstParticle {
  i: number
  x: number
  y: number
  /** 弧度 */
  angle: number
  scale: number
  opacity: number
  /** 0..1 自己的进度 */
  q: number
}

/** u = 爆发进度 0..1（0 = 刚发射）；返回每个粒子此刻的位置（像素，以爆发中心为原点） */
export function burstParticles(spec: BurstSpec, u: number): BurstParticle[] {
  const n = Math.max(1, Math.min(200, Math.round(nn(spec.count, 5))))
  const degree = nn(spec.degree, 360)
  const cnt = Math.abs(degree % 360) < 1e-9 ? n : Math.max(n - 1, 1)
  const step = degree / cnt
  const r = spec.radius ?? [0, 80]
  const rX = spec.radiusX ?? r
  const rY = spec.radiusY ?? r
  const e = easeFn(spec.ease ?? 'sine.out')
  const seed = Math.round(nn(spec.seed, 0))
  const out: BurstParticle[] = []
  for (let i = 0; i < n; i += 1) {
    const th = rad(nn(spec.angle, 0) + i * step + (nn(spec.angleJitter, 0) ? (rand(seed, i, 1) - 0.5) * 2 * nn(spec.angleJitter, 0) : 0))
    const dj = Math.max(0, Math.min(0.9, nn(spec.delayJitter, 0))) * rand(seed, i, 2)
    const psi = (u - dj) / (1 - dj || 1)
    if (psi < 0) continue
    const q = e(Math.min(1, psi))
    const ps = spec.pathScale ? spec.pathScale[0] + (spec.pathScale[1] - spec.pathScale[0]) * rand(seed, i, 3) : 1
    const sx = rX[0] * Math.sin(th)
    const sy = -rY[0] * Math.cos(th)
    const ex = rX[1] * Math.sin(th)
    const ey = -rY[1] * Math.cos(th)
    const L = Math.hypot(ex - sx, ey - sy) * ps
    let phi = Math.atan2(ey - sy, ex - sx)
    if (spec.swirl) phi += rad(nn(spec.swirl.size, 10) * Math.sin(nn(spec.swirl.frequency, 3) * q * Math.PI * 2) * (i % 2 ? -1 : 1))
    const sc = spec.scale ?? [1, 0]
    const op = spec.opacity ?? [1, 1]
    const sp = spec.spin ?? [0, 0]
    out.push({
      i,
      x: sx + q * L * Math.cos(phi),
      y: sy + q * L * Math.sin(phi),
      angle: (spec.orient === 'none' ? 0 : th) + rad(sp[0] + (sp[1] - sp[0]) * q),
      scale: sc[0] + (sc[1] - sc[0]) * q,
      opacity: Math.max(0, Math.min(1, op[0] + (op[1] - op[0]) * q)),
      q
    })
  }
  return out
}
