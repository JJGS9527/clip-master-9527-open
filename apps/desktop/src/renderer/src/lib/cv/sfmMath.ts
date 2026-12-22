/**
 * 点云跟踪求解用到的小矩阵运算（纯 TS，不碰 OpenCV）：3×3 / 3 维向量、旋转（轴角 ↔ 矩阵 ↔ 四元数）、
 * 对称矩阵特征分解（Jacobi）、3×3 SVD、Cholesky 解方程、可复现的伪随机数。
 *
 * 矩阵一律按行存（Float64Array，row-major）。
 */

export type V3 = [number, number, number]
/** 3×3，按行 */
export type M3 = Float64Array

export const I3 = (): M3 => new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1])

export function m3(values: ArrayLike<number>): M3 {
  return Float64Array.from(values)
}

export function mul3(a: M3, b: M3): M3 {
  const o = new Float64Array(9)
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 3; c += 1) {
      o[r * 3 + c] = (a[r * 3] as number) * (b[c] as number) + (a[r * 3 + 1] as number) * (b[3 + c] as number) + (a[r * 3 + 2] as number) * (b[6 + c] as number)
    }
  }
  return o
}

export function tr3(a: M3): M3 {
  return new Float64Array([a[0] as number, a[3] as number, a[6] as number, a[1] as number, a[4] as number, a[7] as number, a[2] as number, a[5] as number, a[8] as number])
}

export function mv3(a: M3, v: V3): V3 {
  return [
    (a[0] as number) * v[0] + (a[1] as number) * v[1] + (a[2] as number) * v[2],
    (a[3] as number) * v[0] + (a[4] as number) * v[1] + (a[5] as number) * v[2],
    (a[6] as number) * v[0] + (a[7] as number) * v[1] + (a[8] as number) * v[2]
  ]
}

export function det3(a: M3): number {
  const g = (i: number): number => a[i] as number
  return g(0) * (g(4) * g(8) - g(5) * g(7)) - g(1) * (g(3) * g(8) - g(5) * g(6)) + g(2) * (g(3) * g(7) - g(4) * g(6))
}

export function skew(v: V3): M3 {
  return new Float64Array([0, -v[2], v[1], v[2], 0, -v[0], -v[1], v[0], 0])
}

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const scale = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s]
export const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const norm = (a: V3): number => Math.hypot(a[0], a[1], a[2])
export const unit = (a: V3): V3 => {
  const n = norm(a)
  return n > 1e-300 ? [a[0] / n, a[1] / n, a[2] / n] : [0, 0, 1]
}

/** 轴角 → 旋转矩阵（Rodrigues） */
export function expRot(w: V3): M3 {
  const th = norm(w)
  if (th < 1e-12) {
    return new Float64Array([1, -w[2], w[1], w[2], 1, -w[0], -w[1], w[0], 1])
  }
  const k = scale(w, 1 / th)
  const c = Math.cos(th)
  const s = Math.sin(th)
  const v = 1 - c
  const [x, y, z] = k
  return new Float64Array([
    c + x * x * v, x * y * v - z * s, x * z * v + y * s,
    y * x * v + z * s, c + y * y * v, y * z * v - x * s,
    z * x * v - y * s, z * y * v + x * s, c + z * z * v
  ])
}

/** 旋转矩阵 → 轴角 */
export function logRot(R: M3): V3 {
  const tr = (R[0] as number) + (R[4] as number) + (R[8] as number)
  const c = Math.min(1, Math.max(-1, (tr - 1) / 2))
  const th = Math.acos(c)
  const vx = (R[7] as number) - (R[5] as number)
  const vy = (R[2] as number) - (R[6] as number)
  const vz = (R[3] as number) - (R[1] as number)
  if (th < 1e-7) return [vx / 2, vy / 2, vz / 2]
  if (Math.PI - th < 1e-5) {
    // 接近 180°：从对角线取轴
    const xx = Math.sqrt(Math.max(0, ((R[0] as number) + 1) / 2))
    const yy = Math.sqrt(Math.max(0, ((R[4] as number) + 1) / 2))
    const zz = Math.sqrt(Math.max(0, ((R[8] as number) + 1) / 2))
    const axis = unit([xx * Math.sign(vx || 1), yy * Math.sign(vy || 1), zz * Math.sign(vz || 1)])
    return scale(axis, th)
  }
  const k = th / (2 * Math.sin(th))
  return [vx * k, vy * k, vz * k]
}

/** 旋转矩阵 → 四元数 (x, y, z, w) */
export function rotToQuat(R: M3): [number, number, number, number] {
  const m00 = R[0] as number
  const m11 = R[4] as number
  const m22 = R[8] as number
  const tr = m00 + m11 + m22
  let x: number
  let y: number
  let z: number
  let w: number
  if (tr > 0) {
    const s = Math.sqrt(tr + 1) * 2
    w = 0.25 * s
    x = ((R[7] as number) - (R[5] as number)) / s
    y = ((R[2] as number) - (R[6] as number)) / s
    z = ((R[3] as number) - (R[1] as number)) / s
  } else if (m00 > m11 && m00 > m22) {
    const s = Math.sqrt(1 + m00 - m11 - m22) * 2
    w = ((R[7] as number) - (R[5] as number)) / s
    x = 0.25 * s
    y = ((R[1] as number) + (R[3] as number)) / s
    z = ((R[2] as number) + (R[6] as number)) / s
  } else if (m11 > m22) {
    const s = Math.sqrt(1 + m11 - m00 - m22) * 2
    w = ((R[2] as number) - (R[6] as number)) / s
    x = ((R[1] as number) + (R[3] as number)) / s
    y = 0.25 * s
    z = ((R[5] as number) + (R[7] as number)) / s
  } else {
    const s = Math.sqrt(1 + m22 - m00 - m11) * 2
    w = ((R[3] as number) - (R[1] as number)) / s
    x = ((R[2] as number) + (R[6] as number)) / s
    y = ((R[5] as number) + (R[7] as number)) / s
    z = 0.25 * s
  }
  const n = Math.hypot(x, y, z, w) || 1
  return [x / n, y / n, z / n, w / n]
}

export function quatToRot(q: ArrayLike<number>): M3 {
  const x = q[0] as number
  const y = q[1] as number
  const z = q[2] as number
  const w = q[3] as number
  return new Float64Array([
    1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w),
    2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w),
    2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)
  ])
}

/** 两个四元数球面插值（走短的那一边） */
export function slerp(a: ArrayLike<number>, b: ArrayLike<number>, t: number): [number, number, number, number] {
  let bx = b[0] as number
  let by = b[1] as number
  let bz = b[2] as number
  let bw = b[3] as number
  const ax = a[0] as number
  const ay = a[1] as number
  const az = a[2] as number
  const aw = a[3] as number
  let d = ax * bx + ay * by + az * bz + aw * bw
  if (d < 0) {
    d = -d
    bx = -bx
    by = -by
    bz = -bz
    bw = -bw
  }
  if (d > 0.9995) {
    const out: [number, number, number, number] = [ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t, aw + (bw - aw) * t]
    const n = Math.hypot(...out) || 1
    return [out[0] / n, out[1] / n, out[2] / n, out[3] / n]
  }
  const th = Math.acos(d)
  const s = Math.sin(th)
  const ka = Math.sin((1 - t) * th) / s
  const kb = Math.sin(t * th) / s
  return [ax * ka + bx * kb, ay * ka + by * kb, az * ka + bz * kb, aw * ka + bw * kb]
}

/** 正交化：最接近的旋转矩阵（SVD：U·Vᵀ，行列式取正） */
export function orthonormalize(A: M3): M3 {
  const { U, V } = svd3(A)
  let R = mul3(U, tr3(V))
  if (det3(R) < 0) {
    const Uf = Float64Array.from(U)
    Uf[2] = -(Uf[2] as number)
    Uf[5] = -(Uf[5] as number)
    Uf[8] = -(Uf[8] as number)
    R = mul3(Uf, tr3(V))
  }
  return R
}

/**
 * 对称矩阵的特征分解（循环 Jacobi）。A 按行 n×n；返回特征值升序、特征向量按列存（vectors[r * n + k] = 第 k 个向量的第 r 维）。
 * n 小（≤ 12）时又准又稳，八点法、三角化、DLT 都只要最小的那个特征向量。
 */
export function symEig(A: ArrayLike<number>, n: number): { values: Float64Array; vectors: Float64Array } {
  const a = Float64Array.from(A as ArrayLike<number>)
  const v = new Float64Array(n * n)
  for (let i = 0; i < n; i += 1) v[i * n + i] = 1
  for (let sweep = 0; sweep < 60; sweep += 1) {
    let off = 0
    for (let p = 0; p < n; p += 1) for (let q = p + 1; q < n; q += 1) off += (a[p * n + q] as number) ** 2
    if (off < 1e-30) break
    for (let p = 0; p < n; p += 1) {
      for (let q = p + 1; q < n; q += 1) {
        const apq = a[p * n + q] as number
        if (Math.abs(apq) < 1e-300) continue
        const app = a[p * n + p] as number
        const aqq = a[q * n + q] as number
        const theta = (aqq - app) / (2 * apq)
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1))
        const c = 1 / Math.sqrt(t * t + 1)
        const s = t * c
        for (let k = 0; k < n; k += 1) {
          const akp = a[k * n + p] as number
          const akq = a[k * n + q] as number
          a[k * n + p] = c * akp - s * akq
          a[k * n + q] = s * akp + c * akq
        }
        for (let k = 0; k < n; k += 1) {
          const apk = a[p * n + k] as number
          const aqk = a[q * n + k] as number
          a[p * n + k] = c * apk - s * aqk
          a[q * n + k] = s * apk + c * aqk
        }
        for (let k = 0; k < n; k += 1) {
          const vkp = v[k * n + p] as number
          const vkq = v[k * n + q] as number
          v[k * n + p] = c * vkp - s * vkq
          v[k * n + q] = s * vkp + c * vkq
        }
      }
    }
  }
  const order = Array.from({ length: n }, (_, i) => i).sort((x, y) => (a[x * n + x] as number) - (a[y * n + y] as number))
  const values = new Float64Array(n)
  const vectors = new Float64Array(n * n)
  order.forEach((src, k) => {
    values[k] = a[src * n + src] as number
    for (let r = 0; r < n; r += 1) vectors[r * n + k] = v[r * n + src] as number
  })
  return { values, vectors }
}

/** 最小特征值对应的特征向量（最小二乘 Ax = 0 的解：传 AᵀA 进来） */
export function smallestEigvec(AtA: ArrayLike<number>, n: number): Float64Array {
  const { vectors } = symEig(AtA, n)
  const out = new Float64Array(n)
  for (let r = 0; r < n; r += 1) out[r] = vectors[r * n] as number
  return out
}

/**
 * 3×3 SVD：A = U·diag(s)·Vᵀ，奇异值降序（s 都 ≥ 0，U、V 正交，行列式不保证为正）。
 *
 * V 来自 AᵀA 的特征分解；U 的前两列 = A·v / s（第二列再对第一列正交一次），第三列直接取前两列的叉积、
 * 奇异值按投影算。不能三列都用 A·v / s：AᵀA 开方以后，小奇异值只准到 √ε·s₀（约 1e-8），本质矩阵那个
 * 「理论上是 0」的奇异值算出来是一点噪声，除过去 U 的第三列就是噪声方向 —— 不正交，分解出来的平移全错。
 */
export function svd3(A: M3): { U: M3; s: V3; V: M3 } {
  const AtA = mul3(tr3(A), A)
  const { vectors } = symEig(AtA, 3)
  // 降序
  const idx = [2, 1, 0]
  const V = new Float64Array(9)
  idx.forEach((k, col) => {
    for (let r = 0; r < 3; r += 1) V[r * 3 + col] = vectors[r * 3 + k] as number
  })
  const vcol = (col: number): V3 => [V[col] as number, V[3 + col] as number, V[6 + col] as number]
  const a0 = mv3(A, vcol(0))
  const a1 = mv3(A, vcol(1))
  const a2 = mv3(A, vcol(2))
  const s0 = norm(a0)
  let u0: V3
  let u1: V3
  if (s0 > 1e-300) u0 = scale(a0, 1 / s0)
  else u0 = [1, 0, 0]
  // 第二列：去掉在第一列上的分量（数值上更正交）
  const p1 = sub(a1, scale(u0, dot(u0, a1)))
  const s1 = norm(p1)
  if (s1 > 1e-12 * Math.max(s0, 1e-300)) u1 = scale(p1, 1 / s1)
  else {
    // A 的秩 ≤ 1：随便挑一个和 u0 垂直的方向
    const helper: V3 = Math.abs(u0[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]
    u1 = unit(cross(u0, helper))
  }
  let u2 = cross(u0, u1)
  let s2 = dot(u2, a2)
  if (s2 < 0) {
    u2 = scale(u2, -1)
    s2 = -s2
  }
  const U = new Float64Array([u0[0], u1[0], u2[0], u0[1], u1[1], u2[1], u0[2], u1[2], u2[2]])
  return { U, s: [s0, Math.max(0, dot(u1, a1)), s2], V }
}

/** 对称正定矩阵 Cholesky 解 A·x = b（A 会被改写）。不正定返回 null */
export function cholSolve(A: Float64Array, n: number, b: Float64Array): Float64Array | null {
  for (let j = 0; j < n; j += 1) {
    let d = A[j * n + j] as number
    for (let k = 0; k < j; k += 1) d -= (A[j * n + k] as number) ** 2
    if (!(d > 1e-300)) return null
    const ljj = Math.sqrt(d)
    A[j * n + j] = ljj
    for (let i = j + 1; i < n; i += 1) {
      let s = A[i * n + j] as number
      for (let k = 0; k < j; k += 1) s -= (A[i * n + k] as number) * (A[j * n + k] as number)
      A[i * n + j] = s / ljj
    }
  }
  const y = new Float64Array(n)
  for (let i = 0; i < n; i += 1) {
    let s = b[i] as number
    for (let k = 0; k < i; k += 1) s -= (A[i * n + k] as number) * (y[k] as number)
    y[i] = s / (A[i * n + i] as number)
  }
  const x = new Float64Array(n)
  for (let i = n - 1; i >= 0; i -= 1) {
    let s = y[i] as number
    for (let k = i + 1; k < n; k += 1) s -= (A[k * n + i] as number) * (x[k] as number)
    x[i] = s / (A[i * n + i] as number)
  }
  return x
}

/** 3×3 对称矩阵求逆（不可逆返回 null） */
export function inv3sym(a: ArrayLike<number>): Float64Array | null {
  const a00 = a[0] as number
  const a01 = a[1] as number
  const a02 = a[2] as number
  const a11 = a[4] as number
  const a12 = a[5] as number
  const a22 = a[8] as number
  const c00 = a11 * a22 - a12 * a12
  const c01 = a02 * a12 - a01 * a22
  const c02 = a01 * a12 - a02 * a11
  const det = a00 * c00 + a01 * c01 + a02 * c02
  if (!(Math.abs(det) > 1e-300)) return null
  const k = 1 / det
  const c11 = a00 * a22 - a02 * a02
  const c12 = a01 * a02 - a00 * a12
  const c22 = a00 * a11 - a01 * a01
  return new Float64Array([c00 * k, c01 * k, c02 * k, c01 * k, c11 * k, c12 * k, c02 * k, c12 * k, c22 * k])
}

/** 可复现的伪随机（RANSAC 抽样）：同样的输入每次跑出同样的结果 */
export function rng(seed: number): () => number {
  let t = seed >>> 0 || 1
  return () => {
    t = (t + 0x6d2b79f5) >>> 0
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

export function median(values: number[]): number {
  if (!values.length) return 0
  const s = [...values].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)] as number
}
