/**
 * 带种子的噪声：simplex 2D/3D/4D、1D 梯度噪声、值噪声、细胞噪声，
 * 分形叠加（fbm / ridged / turbulence / pingpong）、域扭曲、curl 流场、可循环噪声、AE 式 wiggle。
 *
 * 全部是 (seed, 坐标) 的纯函数。置换表按 seed 缓存（真正的 0..255 置换 —— three 的
 * SimplexNoise 允许重复值，那样会出现可见的格子痕迹，这里不照抄）。
 *
 * 来源：Gustavson simplex（three SimplexNoise）、FastNoiseLite 分形参数（Graphite）、
 * AE wiggle 语义、Skycons 的无缝循环规则。
 */

import { rand, stream, mixSeed } from './random'

const F2 = 0.5 * (Math.sqrt(3) - 1)
const G2 = (3 - Math.sqrt(3)) / 6
const F3 = 1 / 3
const G3 = 1 / 6
const F4 = (Math.sqrt(5) - 1) / 4
const G4 = (5 - Math.sqrt(5)) / 20

const GRAD3 = new Float64Array([
  1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0, 1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, -1, 0, 1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1
])

const GRAD4 = new Float64Array([
  0, 1, 1, 1, 0, 1, 1, -1, 0, 1, -1, 1, 0, 1, -1, -1, 0, -1, 1, 1, 0, -1, 1, -1, 0, -1, -1, 1, 0, -1, -1, -1,
  1, 0, 1, 1, 1, 0, 1, -1, 1, 0, -1, 1, 1, 0, -1, -1, -1, 0, 1, 1, -1, 0, 1, -1, -1, 0, -1, 1, -1, 0, -1, -1,
  1, 1, 0, 1, 1, 1, 0, -1, 1, -1, 0, 1, 1, -1, 0, -1, -1, 1, 0, 1, -1, 1, 0, -1, -1, -1, 0, 1, -1, -1, 0, -1,
  1, 1, 1, 0, 1, 1, -1, 0, 1, -1, 1, 0, 1, -1, -1, 0, -1, 1, 1, 0, -1, 1, -1, 0, -1, -1, 1, 0, -1, -1, -1, 0
])

type Perm = { p: Uint8Array; m12: Uint8Array; m32: Uint8Array }
const permCache = new Map<number, Perm>()

function permOf(seed: number): Perm {
  const key = seed | 0
  const hit = permCache.get(key)
  if (hit) return hit
  const base = Array.from({ length: 256 }, (_, i) => i)
  const next = stream(mixSeed(key, 0x51e7))
  for (let i = 255; i > 0; i -= 1) {
    const j = Math.floor(next() * (i + 1))
    const t = base[i]
    base[i] = base[j]
    base[j] = t
  }
  const p = new Uint8Array(512)
  const m12 = new Uint8Array(512)
  const m32 = new Uint8Array(512)
  for (let i = 0; i < 512; i += 1) {
    p[i] = base[i & 255]
    m12[i] = p[i] % 12
    m32[i] = p[i] % 32
  }
  const perm = { p, m12, m32 }
  if (permCache.size > 64) permCache.clear()
  permCache.set(key, perm)
  return perm
}

/** 2D simplex ∈ [−1,1] */
export function simplex2(seed: number, x: number, y: number): number {
  const { p, m12 } = permOf(seed)
  const s = (x + y) * F2
  const i = Math.floor(x + s)
  const j = Math.floor(y + s)
  const t = (i + j) * G2
  const x0 = x - (i - t)
  const y0 = y - (j - t)
  const i1 = x0 > y0 ? 1 : 0
  const j1 = x0 > y0 ? 0 : 1
  const x1 = x0 - i1 + G2
  const y1 = y0 - j1 + G2
  const x2 = x0 - 1 + 2 * G2
  const y2 = y0 - 1 + 2 * G2
  const ii = i & 255
  const jj = j & 255
  let n = 0
  let t0 = 0.5 - x0 * x0 - y0 * y0
  if (t0 > 0) {
    const g = m12[ii + p[jj]] * 3
    t0 *= t0
    n += t0 * t0 * (GRAD3[g] * x0 + GRAD3[g + 1] * y0)
  }
  let t1 = 0.5 - x1 * x1 - y1 * y1
  if (t1 > 0) {
    const g = m12[ii + i1 + p[jj + j1]] * 3
    t1 *= t1
    n += t1 * t1 * (GRAD3[g] * x1 + GRAD3[g + 1] * y1)
  }
  let t2 = 0.5 - x2 * x2 - y2 * y2
  if (t2 > 0) {
    const g = m12[ii + 1 + p[jj + 1]] * 3
    t2 *= t2
    n += t2 * t2 * (GRAD3[g] * x2 + GRAD3[g + 1] * y2)
  }
  return 70 * n
}

/** 3D simplex ∈ [−1,1] */
export function simplex3(seed: number, x: number, y: number, z: number): number {
  const { p, m12 } = permOf(seed)
  const s = (x + y + z) * F3
  const i = Math.floor(x + s)
  const j = Math.floor(y + s)
  const k = Math.floor(z + s)
  const t = (i + j + k) * G3
  const x0 = x - (i - t)
  const y0 = y - (j - t)
  const z0 = z - (k - t)
  let i1: number, j1: number, k1: number, i2: number, j2: number, k2: number
  if (x0 >= y0) {
    if (y0 >= z0) [i1, j1, k1, i2, j2, k2] = [1, 0, 0, 1, 1, 0]
    else if (x0 >= z0) [i1, j1, k1, i2, j2, k2] = [1, 0, 0, 1, 0, 1]
    else [i1, j1, k1, i2, j2, k2] = [0, 0, 1, 1, 0, 1]
  } else if (y0 < z0) [i1, j1, k1, i2, j2, k2] = [0, 0, 1, 0, 1, 1]
  else if (x0 < z0) [i1, j1, k1, i2, j2, k2] = [0, 1, 0, 0, 1, 1]
  else [i1, j1, k1, i2, j2, k2] = [0, 1, 0, 1, 1, 0]
  const ii = i & 255
  const jj = j & 255
  const kk = k & 255
  const corner = (dx: number, dy: number, dz: number, gi: number): number => {
    let tt = 0.6 - dx * dx - dy * dy - dz * dz
    if (tt <= 0) return 0
    const g = gi * 3
    tt *= tt
    return tt * tt * (GRAD3[g] * dx + GRAD3[g + 1] * dy + GRAD3[g + 2] * dz)
  }
  const n =
    corner(x0, y0, z0, m12[ii + p[jj + p[kk]]]) +
    corner(x0 - i1 + G3, y0 - j1 + G3, z0 - k1 + G3, m12[ii + i1 + p[jj + j1 + p[kk + k1]]]) +
    corner(x0 - i2 + 2 * G3, y0 - j2 + 2 * G3, z0 - k2 + 2 * G3, m12[ii + i2 + p[jj + j2 + p[kk + k2]]]) +
    corner(x0 - 1 + 3 * G3, y0 - 1 + 3 * G3, z0 - 1 + 3 * G3, m12[ii + 1 + p[jj + 1 + p[kk + 1]]])
  return 32 * n
}

/** 4D simplex ∈ [−1,1]（可循环的 2D 场：后两维走圆） */
export function simplex4(seed: number, x: number, y: number, z: number, w: number): number {
  const { p, m32 } = permOf(seed)
  const s = (x + y + z + w) * F4
  const i = Math.floor(x + s)
  const j = Math.floor(y + s)
  const k = Math.floor(z + s)
  const l = Math.floor(w + s)
  const t = (i + j + k + l) * G4
  const x0 = x - (i - t)
  const y0 = y - (j - t)
  const z0 = z - (k - t)
  const w0 = w - (l - t)
  let rx = 0
  let ry = 0
  let rz = 0
  let rw = 0
  if (x0 > y0) rx++
  else ry++
  if (x0 > z0) rx++
  else rz++
  if (x0 > w0) rx++
  else rw++
  if (y0 > z0) ry++
  else rz++
  if (y0 > w0) ry++
  else rw++
  if (z0 > w0) rz++
  else rw++
  const ii = i & 255
  const jj = j & 255
  const kk = k & 255
  const ll = l & 255
  const corner = (dx: number, dy: number, dz: number, dw: number, gi: number): number => {
    let tt = 0.6 - dx * dx - dy * dy - dz * dz - dw * dw
    if (tt <= 0) return 0
    const g = gi * 4
    tt *= tt
    return tt * tt * (GRAD4[g] * dx + GRAD4[g + 1] * dy + GRAD4[g + 2] * dz + GRAD4[g + 3] * dw)
  }
  let n = corner(x0, y0, z0, w0, m32[ii + p[jj + p[kk + p[ll]]]])
  for (let c = 3; c >= 1; c -= 1) {
    const a = rx >= c ? 1 : 0
    const b = ry >= c ? 1 : 0
    const cc = rz >= c ? 1 : 0
    const d = rw >= c ? 1 : 0
    const o = (4 - c) * G4
    n += corner(x0 - a + o, y0 - b + o, z0 - cc + o, w0 - d + o, m32[ii + a + p[jj + b + p[kk + cc + p[ll + d]]]])
  }
  n += corner(x0 - 1 + 4 * G4, y0 - 1 + 4 * G4, z0 - 1 + 4 * G4, w0 - 1 + 4 * G4, m32[ii + 1 + p[jj + 1 + p[kk + 1 + p[ll + 1]]]])
  return 27 * n
}

const fade5 = (f: number): number => f * f * f * (f * (f * 6 - 15) + 10)

/** 1D 梯度噪声 ≈[−1,1]（wiggle 用；整数点上为 0，调用方加 0.5 偏移） */
export function noise1(seed: number, x: number): number {
  const i = Math.floor(x)
  const f = x - i
  const g0 = 2 * rand(seed, i, 31) - 1
  const g1 = 2 * rand(seed, i + 1, 31) - 1
  const a = g0 * f
  const b = g1 * (f - 1)
  return 2 * (a + (b - a) * fade5(f))
}

/** 值噪声 2D ∈ [−1,1]（格点随机值 + 五次平滑双线性） */
export function valueNoise2(seed: number, x: number, y: number): number {
  const i = Math.floor(x)
  const j = Math.floor(y)
  const fx = fade5(x - i)
  const fy = fade5(y - j)
  const v = (a: number, b: number): number => 2 * rand(seed, a * 7919 + b, 37) - 1
  const top = v(i, j) + (v(i + 1, j) - v(i, j)) * fx
  const bot = v(i, j + 1) + (v(i + 1, j + 1) - v(i, j + 1)) * fx
  return top + (bot - top) * fy
}

/** 细胞噪声（Worley）F1 距离 ≈[0,1]，jitter 1，欧氏距离 */
export function cellular2(seed: number, x: number, y: number, mode: 'f1' | 'f2' | 'f2-f1' = 'f1'): number {
  const i = Math.floor(x)
  const j = Math.floor(y)
  let d1 = 9
  let d2 = 9
  for (let yy = j - 1; yy <= j + 1; yy += 1) {
    for (let xx = i - 1; xx <= i + 1; xx += 1) {
      const id = xx * 7919 + yy
      const px = xx + rand(seed, id, 41)
      const py = yy + rand(seed, id, 43)
      const d = Math.hypot(px - x, py - y)
      if (d < d1) {
        d2 = d1
        d1 = d
      } else if (d < d2) d2 = d
    }
  }
  if (mode === 'f2') return Math.min(1, d2)
  if (mode === 'f2-f1') return Math.min(1, d2 - d1)
  return Math.min(1, d1)
}

// ── 分形 ────────────────────────────────────────────────────────────

export type FractalType = 'fbm' | 'ridged' | 'turbulence' | 'pingpong'

export interface FractalOpts {
  type?: FractalType
  /** 叠几层，默认 4 */
  octaves?: number
  /** 每层频率倍数，默认 2 */
  lacunarity?: number
  /** 每层振幅倍数，默认 0.5 */
  gain?: number
  /** ridged/pingpong 的加权强度 0..1（FastNoiseLite） */
  weightedStrength?: number
  pingPong?: number
}

function pingpong(x: number): number {
  return 1 - Math.abs((((x % 2) + 2) % 2) - 1)
}

/**
 * 通用分形叠加：sample(o, 频率倍数) 返回第 o 层的原始噪声（[−1,1]）。
 * fbm / ridged / pingpong 输出 ≈[−1,1]；turbulence 输出 [0,1]。
 */
function fractal(sample: (octave: number, freq: number) => number, opts: FractalOpts): number {
  const type = opts.type ?? 'fbm'
  const octaves = Math.max(1, Math.min(8, Math.round(opts.octaves ?? 4)))
  const lac = opts.lacunarity ?? 2
  const gain = opts.gain ?? 0.5
  const ws = opts.weightedStrength ?? 0
  const pp = opts.pingPong ?? 2
  let amp = 1
  let freq = 1
  let sum = 0
  let norm = 0
  for (let o = 0; o < octaves; o += 1) {
    const n = sample(o, freq)
    if (type === 'ridged') {
      const nA = Math.abs(n)
      sum += (nA * -2 + 1) * amp
      norm += amp
      amp *= 1 + (1 - nA - 1) * ws
    } else if (type === 'turbulence') {
      sum += Math.abs(n) * amp
      norm += amp
    } else if (type === 'pingpong') {
      const nP = pingpong((n + 1) * pp)
      sum += (nP - 0.5) * 2 * amp
      norm += amp
      amp *= 1 + (nP - 1) * ws
    } else {
      sum += n * amp
      norm += amp
    }
    amp *= gain
    freq *= lac
  }
  return norm > 0 ? sum / norm : 0
}

export function fractal1(seed: number, x: number, opts: FractalOpts = {}): number {
  return fractal((o, f) => noise1(seed + o * 1013, x * f + 0.5), opts)
}

export function fractal2(seed: number, x: number, y: number, opts: FractalOpts = {}): number {
  return fractal((o, f) => simplex2(seed + o * 1013, x * f, y * f), opts)
}

export function fractal3(seed: number, x: number, y: number, z: number, opts: FractalOpts = {}): number {
  return fractal((o, f) => simplex3(seed + o * 1013, x * f, y * f, z * f), opts)
}

/** 域扭曲：先用两份 fbm 偏移坐标，再取 fbm（烟雾 / 大理石 / 流体感） */
export function domainWarp2(seed: number, x: number, y: number, amount = 1, opts: FractalOpts = {}): number {
  const qx = fractal2(seed + 17, x, y, opts)
  const qy = fractal2(seed + 29, x + 5.2, y + 1.3, opts)
  return fractal2(seed, x + amount * qx, y + amount * qy, opts)
}

/** curl 流场（无散度）：返回速度方向，粒子沿它走不会堆积也不会散开 */
export function curl2(seed: number, x: number, y: number, z = 0, eps = 1e-3): { x: number; y: number } {
  const f = (a: number, b: number): number => (z === 0 ? simplex2(seed, a, b) : simplex3(seed, a, b, z))
  const dy = (f(x, y + eps) - f(x, y - eps)) / (2 * eps)
  const dx = (f(x + eps, y) - f(x - eps, y)) / (2 * eps)
  return { x: dy, y: -dx }
}

// ── 可循环 ───────────────────────────────────────────────────────────

/** 周期为 1 的 1D 噪声（p 走一圈回到原值）：R 越大一圈内变化越多 */
export function loop1(seed: number, p: number, R = 1): number {
  const a = 2 * Math.PI * p
  return simplex2(seed, R * Math.cos(a), R * Math.sin(a))
}

/** 在时间上周期为 1 的 2D 噪声场（4D simplex，后两维走圆） */
export function loop2(seed: number, x: number, y: number, p: number, R = 1): number {
  const a = 2 * Math.PI * p
  return simplex4(seed, x, y, R * Math.cos(a), R * Math.sin(a))
}

/** 无缝循环规则：把任意周期调成能整除循环长度的最近周期 */
export function seamlessPeriod(period: number, loopLen: number): number {
  if (!(period > 0) || !(loopLen > 0)) return period
  return loopLen / Math.max(1, Math.round(loopLen / period))
}

export interface WiggleOpts {
  /** 每秒摆几次（Hz），默认 2 */
  freq?: number
  /** 第一层的峰值幅度（单位随属性） */
  amp?: number
  octaves?: number
  /** 每层振幅倍数，默认 0.5（AE 同名参数） */
  ampMult?: number
  seed?: number
  /** 循环长度（秒）：给了就首尾无缝 */
  loop?: number
}

/**
 * AE 式 wiggle：t 用**秒**（与 AE 参数含义一致：freq=每秒几次，amp=第一层峰值）。
 * dim 区分 x/y/旋转等不同维度（各自独立的种子）。AE 不对多层归一化，这里也不归一化。
 */
export function wiggle(t: number, opts: WiggleOpts = {}, dim = 0): number {
  const freq = opts.freq ?? 2
  const amp = opts.amp ?? 1
  const octaves = Math.max(1, Math.min(6, Math.round(opts.octaves ?? 1)))
  const ampMult = opts.ampMult ?? 0.5
  const seed = (opts.seed ?? 0) + dim * 1013
  const L = opts.loop
  let sum = 0
  let a = 1
  for (let o = 0; o < octaves; o += 1) {
    const f = freq * Math.pow(2, o)
    const s = seed + o * 7919
    sum += a * (L && L > 0 ? loop1(s, t / L, (f * L) / (2 * Math.PI)) : noise1(s, t * f + 0.5))
    a *= ampMult
  }
  return amp * sum
}
