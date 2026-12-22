/**
 * 时间线：贴纸/动效的生命周期（入场 / 停留(循环) / 出场，单位秒），任意节点的本地时间
 * （延迟 / 重复 / 往返 / 间歇 / 变速），错开与分布（GSAP / anime 语义），时间重映射与变速，
 * 抽帧（一拍二），节拍工具。
 *
 * 核心约定：入场保持自己的秒数，出场锚定片段末尾，只有中间的停留段随片段长短伸缩；
 * 片段太短时按比例压缩入场/出场，保证至少留一小段看得清的停留。循环只在停留段播放，
 * 并调整成整数个周期 —— 进入和离开停留段时都停在静止姿态，接缝处不会跳。
 *
 * 来源：anime phase-aware stretch、Lottie markers / aseprite tags（出场锚定末尾）、GSAP/anime
 * repeat/yoyo/stagger/distribute、manim lag_ratio、animxyz 错开、Lottie 预合成时间重映射、
 * Skycons 无缝循环规则（报告 01、06、12、16b、22、27、28）。
 */

import { easeFn, smoothstep, clamp01, type EaseSpec } from './ease'
import { rand, shuffle } from './random'
import type { Pt } from './types'

// ── L1 生命周期 ─────────────────────────────────────────────────────

export interface LifeSpec {
  enter?: { dur?: number; delay?: number }
  exit?: { dur?: number; lead?: number }
  loop?: { period?: number; fit?: 'cycles' | 'stretch' | 'free'; delay?: number; ramp?: number }
  /** 整体速度倍数（>1 更快） */
  speed?: number
}

export type LifePhase = 'before' | 'enter' | 'hold' | 'exit' | 'after'

export interface LifeState {
  phase: LifePhase
  /** 片段内秒数 */
  T: number
  clipSec: number
  /** 入场进度 0..1（入场结束后恒为 1） */
  enterU: number
  /** 出场进度 0..1（出场开始前恒为 0） */
  exitU: number
  /** 停留段已过秒数 / 停留段总长 */
  holdT: number
  holdDur: number
  /** 循环进度 0..1、第几圈、此刻是否在循环、包络（free 模式淡入淡出） */
  loopU: number
  loopIndex: number
  loopOn: boolean
  env: number
  /** 入场结束 / 出场开始的秒数 */
  enterEnd: number
  exitStart: number
}

const smoothEdge = (e0: number, e1: number, x: number): number => smoothstep(clamp01((x - e0) / (e1 - e0 || 1e-9)))

/**
 * 生命周期：p = 片段进度，clipSec = 片段秒数（引擎注入的 __clipSec）。
 * 默认入场 0.5 s、出场 = 入场 × 0.75。
 */
export function life(p: number, clipSec: number, spec: LifeSpec = {}): LifeState {
  const sec = clipSec > 0 ? clipSec : 5
  const speed = spec.speed && spec.speed > 0 ? spec.speed : 1
  const T = p * sec
  const enterDur = spec.enter?.dur ?? 0.5
  let E = enterDur / speed
  let X = (spec.exit?.dur ?? enterDur * 0.75) / speed
  const d0 = Math.max(0, spec.enter?.delay ?? 0)
  const lead = Math.max(0, spec.exit?.lead ?? 0)
  const Hmin = Math.min(0.3, 0.2 * sec)
  if (d0 + E + X + Hmin + lead > sec && E + X > 0) {
    const k = Math.max(0, sec - Hmin - d0 - lead) / (E + X)
    E *= k
    X *= k
  }
  if (sec < 0.25) {
    X = 0
    E = 0.6 * sec
  }
  const enterEnd = d0 + E
  const exitStart = Math.max(enterEnd, sec - lead - X)
  const H = Math.max(0, exitStart - enterEnd)
  let phase: LifePhase
  if (T < d0) phase = 'before'
  else if (T < enterEnd) phase = 'enter'
  else if (T < exitStart || X <= 0) phase = T >= sec ? 'after' : 'hold'
  else if (T < exitStart + X) phase = 'exit'
  else phase = 'after'
  const enterU = E > 0 ? clamp01((T - d0) / E) : T >= d0 ? 1 : 0
  const exitU = X > 0 ? clamp01((T - exitStart) / X) : 0
  const holdT = Math.max(0, Math.min(H, T - enterEnd))
  // 循环
  let loopU = 0
  let loopIndex = 0
  let loopOn = false
  let env = 0
  const loop = spec.loop
  if (loop && phase === 'hold') {
    const delay = Math.max(0, loop.delay ?? 0)
    const Hl = H - delay
    const ht = holdT - delay
    const period = Math.max(0.05, (loop.period ?? 1) / speed)
    const fit = loop.fit ?? 'cycles'
    if (ht >= 0 && Hl > 0) {
      if (fit === 'stretch') {
        loopOn = true
        loopU = clamp01(ht / Hl)
        env = 1
      } else if (fit === 'free') {
        loopOn = true
        const q = ht / period
        loopIndex = Math.floor(q)
        loopU = q - loopIndex
        const ramp = Math.max(0.01, loop.ramp ?? 0.12)
        env = smoothEdge(0, ramp, ht) * smoothEdge(0, ramp, Hl - ht)
      } else if (Hl >= period * 0.5) {
        loopOn = true
        const n = Math.max(1, Math.round(Hl / period))
        const pp = Hl / n
        const q = Math.min(n - 1e-9, ht / pp)
        loopIndex = Math.floor(q)
        loopU = q - loopIndex
        env = 1
      }
    }
  }
  return { phase, T, clipSec: sec, enterU, exitU, holdT, holdDur: H, loopU, loopIndex, loopOn, env, enterEnd, exitStart }
}

// ── L2 本地时间 ─────────────────────────────────────────────────────

export interface RepeatSpec {
  /** 开始时间（与 t 同单位） */
  start?: number
  /** 一次的时长（与 t 同单位） */
  dur: number
  /** 重复次数（不含第一次）；−1 = 无限 */
  repeat?: number
  yoyo?: boolean
  /** 每次重复之间的停顿 */
  wait?: number
  /** 停顿放在每次重复之前（mo.js） */
  waitBefore?: boolean
  reversed?: boolean
  timeScale?: number
  ease?: EaseSpec
  /** 回程用的缓动（不给就把去程缓动时间镜像） */
  yoyoEase?: EaseSpec
  direction?: 'normal' | 'reverse' | 'alternate' | 'alternate-reverse'
}

export interface LocalTime {
  /** 缓动后的进度 */
  u: number
  /** 线性进度 */
  s: number
  iter: number
  phase: 'before' | 'active' | 'after'
}

const round7 = (v: number): number => Math.round(v * 1e7) / 1e7

/** 任意节点的本地时间（fill both：之前停在起点姿态，之后停在终点姿态） */
export function localTime(t: number, spec: RepeatSpec): LocalTime {
  const dur = Math.max(1e-9, spec.dur)
  const repeat = spec.repeat ?? 0
  const wait = Math.max(0, spec.wait ?? 0)
  let yoyo = Boolean(spec.yoyo)
  let reversed = Boolean(spec.reversed)
  if (spec.direction === 'reverse') reversed = true
  else if (spec.direction === 'alternate') yoyo = true
  else if (spec.direction === 'alternate-reverse') {
    yoyo = true
    reversed = true
  }
  const e = easeFn(spec.ease ?? 'linear')
  const ye = spec.yoyoEase !== undefined ? easeFn(spec.yoyoEase) : null
  const T = (t - (spec.start ?? 0)) * (spec.timeScale ?? 1)
  let iter = 0
  let local = 0
  let phase: LocalTime['phase'] = 'active'
  const cycle = dur + wait
  const total = repeat < 0 ? Infinity : dur * (repeat + 1) + wait * repeat
  if (T < 0) {
    phase = 'before'
  } else if (T >= total) {
    phase = 'after'
    iter = Math.max(0, repeat)
    local = dur
  } else if (spec.waitBefore && wait > 0) {
    if (T < dur) local = T
    else {
      const T2 = T - dur
      iter = 1 + Math.floor(round7(T2 / cycle))
      local = Math.max(0, Math.min(dur, T2 - (iter - 1) * cycle - wait))
    }
  } else {
    iter = Math.floor(round7(T / cycle))
    local = Math.min(T - iter * cycle, dur)
  }
  const s = clamp01(local / dur)
  const mirror = reversed !== (yoyo && iter % 2 === 1)
  const u = mirror ? (ye ? 1 - ye(s) : e(1 - s)) : e(s)
  return { u, s, iter, phase }
}

// ── L3 错开 / 分布 ──────────────────────────────────────────────────

export type StaggerFrom = 'start' | 'center' | 'end' | 'edges' | 'random' | number | readonly [number, number]
export type StaggerOrder = 'index' | 'reverse' | 'topToBottom' | 'bottomToTop' | 'leftToRight' | 'rightToLeft' | 'radial' | 'inverseRadial'

export interface StaggerSpec {
  /** 每单位距离错开多少（相邻两个之间的间隔） */
  each?: number
  /** 或者：从第一个到最后一个一共错开多少 */
  amount?: number
  /** 或者：值分布区间 [a,b]（分布属性值而不是延迟时用） */
  range?: readonly [number, number]
  base?: number
  from?: StaggerFrom
  /** 网格 [列, 行]；'auto' = 用传入的位置 */
  grid?: readonly [number, number] | 'auto'
  axis?: 'x' | 'y'
  ease?: EaseSpec
  reversed?: boolean
  /** 随机抖动幅度（number 或 [起点幅度, 终点幅度]） */
  jitter?: number | readonly [number, number]
  seed?: number
  order?: StaggerOrder
}

const staggerCache = new Map<string, number[]>()

/**
 * 算出 n 个元素各自的值（通常是延迟）。each = 每单位距离的间隔（anime 语义），
 * amount = 总跨度（GSAP 语义），range = 把值分布到 [a,b]。
 */
export function distribute(spec: StaggerSpec, n: number, positions?: readonly Pt[]): number[] {
  if (n <= 0) return []
  const key = positions ? '' : `${n}|${JSON.stringify(spec)}`
  if (key) {
    const hit = staggerCache.get(key)
    if (hit) return hit
  }
  const from = spec.from ?? 'start'
  const order = spec.order ?? 'index'
  const grid = spec.grid
  const d: number[] = new Array(n).fill(0)
  if (from === 'random') {
    const perm = shuffle(n, spec.seed ?? 0)
    for (let r = 0; r < n; r += 1) d[perm[r]] = r
  } else if (order !== 'index' && order !== 'reverse' && positions && positions.length >= n) {
    let cx = 0
    let cy = 0
    for (let i = 0; i < n; i += 1) {
      cx += positions[i].x / n
      cy += positions[i].y / n
    }
    for (let i = 0; i < n; i += 1) {
      const pos = positions[i]
      switch (order) {
        case 'topToBottom':
          d[i] = pos.y
          break
        case 'bottomToTop':
          d[i] = -pos.y
          break
        case 'leftToRight':
          d[i] = pos.x
          break
        case 'rightToLeft':
          d[i] = -pos.x
          break
        case 'radial':
          d[i] = Math.hypot(pos.x - cx, pos.y - cy)
          break
        default:
          d[i] = -Math.hypot(pos.x - cx, pos.y - cy)
      }
    }
  } else if (grid) {
    let pts: Pt[]
    if (grid === 'auto' && positions && positions.length >= n) {
      pts = positions.slice(0, n).map((q) => ({ x: q.x, y: q.y }))
    } else {
      const cols = Math.max(1, Math.round(grid === 'auto' ? Math.ceil(Math.sqrt(n)) : grid[0]))
      pts = Array.from({ length: n }, (_, i) => ({ x: i % cols, y: Math.floor(i / cols) }))
    }
    let ox: number
    let oy: number
    const minX = Math.min(...pts.map((q) => q.x))
    const maxX = Math.max(...pts.map((q) => q.x))
    const minY = Math.min(...pts.map((q) => q.y))
    const maxY = Math.max(...pts.map((q) => q.y))
    if (Array.isArray(from)) {
      ox = minX + (maxX - minX) * (from as readonly [number, number])[0]
      oy = minY + (maxY - minY) * (from as readonly [number, number])[1]
    } else if (from === 'center' || from === 'edges') {
      ox = (minX + maxX) / 2
      oy = (minY + maxY) / 2
    } else if (from === 'end') {
      ox = pts[n - 1].x
      oy = pts[n - 1].y
    } else if (typeof from === 'number') {
      const k = Math.max(0, Math.min(n - 1, Math.round(from)))
      ox = pts[k].x
      oy = pts[k].y
    } else {
      ox = pts[0].x
      oy = pts[0].y
    }
    for (let i = 0; i < n; i += 1) {
      const dx = pts[i].x - ox
      const dy = pts[i].y - oy
      d[i] = spec.axis === 'x' ? Math.abs(dx) : spec.axis === 'y' ? Math.abs(dy) : Math.hypot(dx, dy)
    }
    if (grid === 'auto') {
      // 按最小非零间距归一，让 each 仍是「相邻一格」的间隔
      let minGap = Infinity
      for (const v of d) if (v > 1e-9 && v < minGap) minGap = v
      if (Number.isFinite(minGap)) for (let i = 0; i < n; i += 1) d[i] /= minGap
    }
  } else {
    let origin: number
    if (from === 'center' || from === 'edges') origin = (n - 1) / 2
    else if (from === 'end') origin = n - 1
    else if (typeof from === 'number') origin = Math.max(0, Math.min(n - 1, from))
    else if (Array.isArray(from)) origin = (from as readonly [number, number])[0] * (n - 1)
    else origin = 0
    for (let i = 0; i < n; i += 1) d[i] = Math.abs(i - origin)
    if (order === 'reverse') for (let i = 0; i < n; i += 1) d[i] = n - 1 - i
  }
  let minD = Infinity
  let maxD = -Infinity
  for (const v of d) {
    if (v < minD) minD = v
    if (v > maxD) maxD = v
  }
  const spanD = maxD - minD
  const ease = spec.ease !== undefined ? easeFn(spec.ease) : null
  const base = spec.base ?? 0
  const out: number[] = []
  for (let i = 0; i < n; i += 1) {
    let norm = spanD > 1e-12 ? (d[i] - minD) / spanD : 0
    if (from === 'edges') norm = 1 - norm
    let shaped = ease ? ease(norm) : norm
    if (spec.reversed) shaped = 1 - shaped
    let v: number
    if (spec.range) v = spec.range[0] + shaped * (spec.range[1] - spec.range[0])
    else if (spec.amount !== undefined) v = base + shaped * spec.amount
    else v = base + shaped * (spec.each ?? 0.1) * spanD
    if (spec.jitter !== undefined) {
      const j = typeof spec.jitter === 'number' ? spec.jitter : spec.jitter[0] + (spec.jitter[1] - spec.jitter[0]) * norm
      v += j * (2 * rand(spec.seed ?? 0, i, 11) - 1)
    }
    out.push(v)
  }
  if (key) {
    if (staggerCache.size > 256) staggerCache.clear()
    staggerCache.set(key, out)
  }
  return out
}

/**
 * manim 式重叠错开：lag∈[0,1]（0 = 同时，1 = 一个接一个），
 * 返回第 rank 个元素在整体进度 p 时的本地进度 0..1。
 */
export function lagLocal(p: number, rank: number, n: number, lag: number): number {
  if (n <= 1) return clamp01(p)
  const l = clamp01(lag)
  const full = (n - 1) * l + 1
  return clamp01(p * full - rank * l)
}

// ── L4 时间重映射 / 变速 ─────────────────────────────────────────────

/**
 * 分段线性速度曲线的积分（精确梯形前缀和）：T' = ∫₀ᵀ speed(τ)dτ。
 * times 升序；超出范围按端点速度延伸。
 */
export function integrateSpeed(T: number, times: readonly number[], speeds: readonly number[]): number {
  const n = Math.min(times.length, speeds.length)
  if (n === 0) return T
  if (n === 1) return T * speeds[0]
  let acc = 0
  if (T <= times[0]) return T * speeds[0]
  acc = times[0] * speeds[0]
  for (let i = 0; i < n - 1; i += 1) {
    const t0 = times[i]
    const t1 = times[i + 1]
    const s0 = speeds[i]
    const s1 = speeds[i + 1]
    if (T <= t1) {
      const dt = T - t0
      const sT = t1 > t0 ? s0 + ((s1 - s0) * dt) / (t1 - t0) : s1
      return acc + ((s0 + sT) / 2) * dt
    }
    acc += ((s0 + s1) / 2) * (t1 - t0)
  }
  return acc + (T - times[n - 1]) * speeds[n - 1]
}

/** 变速预设（speed 关键帧，时间为 0..1 比例） */
export const SPEED_RAMPS: Record<string, { times: number[]; speeds: number[] }> = {
  bulletTime: { times: [0, 0.4, 0.6, 1], speeds: [1, 0.3, 0.1, 1] },
  rampIn: { times: [0, 1], speeds: [0, 2] },
  rampOut: { times: [0, 1], speeds: [2, 0] },
  vortex: { times: [0, 0.5, 1], speeds: [0, 0, 4] }
}

/** 把进度 p 按变速预设重映射（结果归一到 [0,1]） */
export function speedRampP(p: number, ramp: { times: readonly number[]; speeds: readonly number[] }): number {
  const total = integrateSpeed(1, ramp.times, ramp.speeds)
  if (total <= 1e-9) return clamp01(p)
  return clamp01(integrateSpeed(clamp01(p), ramp.times, ramp.speeds) / total)
}

// ── L5 抽帧 ──────────────────────────────────────────────────────────

/** 按 fps 抽帧（一拍二 / 定格动画感）：t 为秒 */
export function stepTime(t: number, fps: number): number {
  if (!(fps > 0)) return t
  return Math.floor(t * fps + 1e-9) / fps
}

/** 循环相位按 n 格跳变 */
export function stepP(p: number, n: number): number {
  const k = Math.max(1, Math.round(n))
  return Math.min(1, Math.floor((k + 1) * p) / k)
}

// ── L6 节拍 ──────────────────────────────────────────────────────────

/** 节拍相位：第几拍 k、拍内进度 u */
export function beatPhase(t: number, bpm: number, offset = 0): { k: number; u: number } {
  const x = ((t - offset) * bpm) / 60
  const k = Math.floor(x)
  return { k, u: x - k }
}

/** 打点包络：每个时刻 t_k 触发一次（快速起、指数落），取最大值；可寻址 */
export function pulse(t: number, times: readonly number[], opts: { attack?: number; release?: number } = {}): number {
  const attack = Math.max(1e-3, opts.attack ?? 0.08)
  const release = Math.max(1e-3, opts.release ?? 0.35)
  let best = 0
  for (const tk of times) {
    const tau = t - tk
    if (tau < 0) continue
    const v = tau < attack ? smoothstep(tau / attack) : Math.exp((-(tau - attack) / release) * 3)
    if (v > best) best = v
  }
  return best
}
