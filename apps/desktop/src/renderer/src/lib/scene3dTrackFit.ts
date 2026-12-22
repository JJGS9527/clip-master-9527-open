/**
 * 摄像机跟踪的点云上「在这里放平面 / 设为地面 / 对焦到这里」用到的几何：纯函数，不碰界面。
 *
 * - 局部平面：右键点中的那个点周围最近的几十个点，RANSAC 找出最多点落在上面的平面（路面边上的树、
 *   墙角另一面的点不算进来），再用落在上面的点做一次主成分拟合；点太少或不成面时返回 null，调用方改成正对摄像机。
 * - 地面对齐：地面法线摆成 +Y，参考帧摄像机的朝向投到地面上摆成 −Z（往前看还是往前），点中的那个点放到原点。
 * - 平面朝向：卡片的法线（局部 +Z）对着摄像机；平躺的卡片上边朝远处（从摄像机看过去字是正的），立着的卡片上边朝上。
 * 坐标都是跟踪数据的坐标（画面宽为单位，3D合成约定：Y 朝上、Z 朝向参考帧摄像机）。
 */
export type V3 = [number, number, number]

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const scale = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s]
export const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const len = (a: V3): number => Math.hypot(a[0], a[1], a[2])
export const unit = (a: V3): V3 => {
  const n = len(a)
  return n > 1e-12 ? [a[0] / n, a[1] / n, a[2] / n] : [0, 0, 0]
}

function pointAt(points: ArrayLike<number>, i: number): V3 {
  return [points[i * 3] as number, points[i * 3 + 1] as number, points[i * 3 + 2] as number]
}

/** 3×3 对称矩阵的特征分解（Jacobi 旋转）：特征值从小到大，向量按列对应 */
export function symEig3(m: number[]): { values: V3; vectors: [V3, V3, V3] } {
  const a = m.slice()
  const v = [1, 0, 0, 0, 1, 0, 0, 0, 1]
  for (let sweep = 0; sweep < 50; sweep += 1) {
    const off = Math.abs(a[1] as number) + Math.abs(a[2] as number) + Math.abs(a[5] as number)
    if (off < 1e-15) break
    for (const [p, q] of [
      [0, 1],
      [0, 2],
      [1, 2]
    ] as const) {
      const apq = a[p * 3 + q] as number
      if (Math.abs(apq) < 1e-18) continue
      const app = a[p * 3 + p] as number
      const aqq = a[q * 3 + q] as number
      const theta = (aqq - app) / (2 * apq)
      const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1))
      const c = 1 / Math.sqrt(t * t + 1)
      const s = t * c
      for (let k = 0; k < 3; k += 1) {
        const akp = a[k * 3 + p] as number
        const akq = a[k * 3 + q] as number
        a[k * 3 + p] = c * akp - s * akq
        a[k * 3 + q] = s * akp + c * akq
      }
      for (let k = 0; k < 3; k += 1) {
        const apk = a[p * 3 + k] as number
        const aqk = a[q * 3 + k] as number
        a[p * 3 + k] = c * apk - s * aqk
        a[q * 3 + k] = s * apk + c * aqk
      }
      for (let k = 0; k < 3; k += 1) {
        const vkp = v[k * 3 + p] as number
        const vkq = v[k * 3 + q] as number
        v[k * 3 + p] = c * vkp - s * vkq
        v[k * 3 + q] = s * vkp + c * vkq
      }
    }
  }
  const order = [0, 1, 2].sort((i, j) => (a[i * 4] as number) - (a[j * 4] as number))
  const col = (j: number): V3 => [v[j] as number, v[3 + j] as number, v[6 + j] as number]
  return {
    values: order.map((i) => a[i * 4] as number) as V3,
    vectors: order.map(col) as [V3, V3, V3]
  }
}

export type PlaneFit = {
  /** 点中的那个点投到平面上 */
  point: V3
  /** 单位法线（方向未定：调用方按摄像机在哪一侧翻过来） */
  normal: V3
  inliers: number
  total: number
  /** 邻域半径（第 k 近的点有多远） */
  radius: number
}

/** 简单的确定性随机数（同一次右键每次结果一样） */
function rng(seed: number): () => number {
  let s = seed >>> 0 || 1
  return () => {
    s ^= s << 13
    s ^= s >>> 17
    s ^= s << 5
    return (s >>> 0) / 4294967296
  }
}

/**
 * 点中的第 index 个点周围的局部平面。k = 取最近的多少个点；不成面（落在平面上的不到一半、或者点太少）返回 null。
 */
export function fitLocalPlane(points: ArrayLike<number>, index: number, k = 48): PlaneFit | null {
  const n = Math.floor(points.length / 3)
  if (index < 0 || index >= n || n < 6) return null
  const p = pointAt(points, index)
  // 最近的 k 个（一万来个点，暴力找就够快）
  const near: Array<{ i: number; d: number }> = []
  for (let i = 0; i < n; i += 1) {
    const q = pointAt(points, i)
    const d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2
    if (!Number.isFinite(d)) continue
    if (near.length < k) {
      near.push({ i, d })
      if (near.length === k) near.sort((a, b) => a.d - b.d)
    } else if (d < (near[k - 1] as { d: number }).d) {
      near[k - 1] = { i, d }
      for (let j = k - 1; j > 0 && (near[j] as { d: number }).d < (near[j - 1] as { d: number }).d; j -= 1) {
        const tmp = near[j] as { i: number; d: number }
        near[j] = near[j - 1] as { i: number; d: number }
        near[j - 1] = tmp
      }
    }
  }
  near.sort((a, b) => a.d - b.d)
  if (near.length < 6) return null
  const pts = near.map((item) => pointAt(points, item.i))
  const radius = Math.sqrt((near[near.length - 1] as { d: number }).d)
  if (!(radius > 0)) return null
  // RANSAC：三点定平面，离平面 8% 邻域半径以内算落在上面
  const tol = radius * 0.08
  const rand = rng(index * 2654435761 + n)
  let best: { a: V3; u: V3; count: number } | null = null
  for (let it = 0; it < 160; it += 1) {
    const a = pts[Math.floor(rand() * pts.length)] as V3
    const b = pts[Math.floor(rand() * pts.length)] as V3
    const c = pts[Math.floor(rand() * pts.length)] as V3
    const nrm = cross(sub(b, a), sub(c, a))
    if (len(nrm) < radius * radius * 1e-3) continue
    const u = unit(nrm)
    // 平面要过点中的那个点附近（不然可能挑到旁边另一片更大的面）
    if (Math.abs(dot(sub(p, a), u)) > tol * 2) continue
    let count = 0
    for (const q of pts) if (Math.abs(dot(sub(q, a), u)) <= tol) count += 1
    if (!best || count > best.count) best = { a, u, count }
  }
  if (!best || best.count < Math.max(5, pts.length * 0.5)) return null
  // 落在 RANSAC 平面上的点：主成分拟合（最小特征值的方向是法线）
  const plane = best
  const inl = pts.filter((q) => Math.abs(dot(sub(q, plane.a), plane.u)) <= tol)
  const use = inl.length >= 5 ? inl : pts
  let c: V3 = [0, 0, 0]
  for (const q of use) c = add(c, q)
  c = scale(c, 1 / use.length)
  const cov = [0, 0, 0, 0, 0, 0, 0, 0, 0]
  for (const q of use) {
    const d = sub(q, c)
    for (let r = 0; r < 3; r += 1) for (let s = 0; s < 3; s += 1) cov[r * 3 + s] = (cov[r * 3 + s] as number) + (d[r] as number) * (d[s] as number)
  }
  const eig = symEig3(cov)
  // 最小的两个特征值差不多（成条、成团）就不算面
  if (!(eig.values[0] <= eig.values[1] * 0.35)) return null
  const normal = unit(eig.vectors[0])
  const point = sub(p, scale(normal, dot(sub(p, c), normal)))
  return { point, normal, inliers: inl.length, total: pts.length, radius }
}

/**
 * 地面法线翻到摄像机那一侧（摄像机在地面上方）。只问离这一点最近的那些帧的摄像机（最近的 15%，至少 5 个）：
 * 推进镜头开出去几十米，路有起伏，一小片路面拟合的平面延伸到远处，远处的摄像机可能在它「下面」，不能让它们投票。
 * centers：每帧摄像机中心（x y z 依次排）。
 */
export function orientGroundNormal(point: V3, normal: V3, centers: ArrayLike<number>, stride = 3, offset = 0): V3 {
  const n = Math.floor((centers.length - offset) / stride)
  const near: Array<{ d: number; side: number }> = []
  for (let k = 0; k < n; k += 1) {
    const c: V3 = [centers[k * stride + offset] as number, centers[k * stride + offset + 1] as number, centers[k * stride + offset + 2] as number]
    if (!c.every(Number.isFinite)) continue
    const v = sub(c, point)
    near.push({ d: len(v), side: dot(v, normal) })
  }
  near.sort((a, b) => a.d - b.d)
  const take = near.slice(0, Math.max(5, Math.ceil(near.length * 0.15)))
  const vote = take.reduce((sum, item) => sum + item.side, 0)
  return vote < 0 ? [-normal[0], -normal[1], -normal[2]] : normal
}

/**
 * 地面对齐：返回 R（按行）和 t，X' = R·X + t —— 地面法线 → +Y、参考帧摄像机的朝向（投到地面上）→ −Z、origin → 原点。
 * forward = 参考帧摄像机看的方向（跟踪数据坐标）；normal 要已经翻到摄像机那一侧（朝上）。
 */
export function groundAlign(origin: V3, normal: V3, forward: V3): { R: number[]; t: V3 } {
  const up = unit(normal)
  let f = sub(forward, scale(up, dot(forward, up)))
  if (len(f) < 1e-6) {
    // 摄像机正对着地面往下看：拿任意一个和法线不平行的方向
    const any: V3 = Math.abs(up[0]) < 0.9 ? [1, 0, 0] : [0, 0, 1]
    f = sub(any, scale(up, dot(any, up)))
  }
  f = unit(f)
  const zAxis = scale(f, -1)
  const xAxis = unit(cross(up, zAxis))
  const R = [...xAxis, ...up, ...zAxis]
  const Ro = [dot(xAxis, origin), dot(up, origin), dot(zAxis, origin)]
  return { R, t: [-(Ro[0] as number), -(Ro[1] as number), -(Ro[2] as number)] }
}

export type RayHit = {
  /** 两条射线最近的两点的中点 */
  point: V3
  /** 两条射线的夹角（度）：越小深度越不准 */
  angle: number
  /** 两条射线最近处隔多远（和坐标同一个单位） */
  gap: number
}

/**
 * 两条射线（起点 o、单位方向 d）三角化：取两条线上离得最近的两点的中点（「加一个点」：两帧上各点一下同一个东西）。
 * 两条射线平行、交点在任一个摄像机背后、两个起点几乎重合（摄像机没挪地方，没有深度）时返回 null。
 */
export function triangulateRays(o1: V3, d1: V3, o2: V3, d2: V3): RayHit | null {
  const r = sub(o1, o2)
  const base = len(r)
  if (!(base > 1e-9)) return null
  const b = dot(d1, d2)
  const den = 1 - b * b
  if (!(den > 1e-10)) return null
  const d = dot(d1, r)
  const e = dot(d2, r)
  // 两条线上的参数：o1 + t·d1、o2 + s·d2（d 是单位向量时 a = c = 1）
  const t = (b * e - d) / den
  const s = (e - b * d) / den
  if (!(t > 0) || !(s > 0)) return null
  const p1 = add(o1, scale(d1, t))
  const p2 = add(o2, scale(d2, s))
  return {
    point: scale(add(p1, p2), 0.5),
    angle: (Math.acos(Math.min(1, Math.max(-1, b))) * 180) / Math.PI,
    gap: len(sub(p1, p2))
  }
}

/**
 * 卡片的旋转矩阵（按行，列 = 卡片的局部 X / Y / Z 在世界里的方向）：局部 +Z = normal（已经翻到对着摄像机），
 * 平躺（法线接近世界上方）时局部 +Y 朝远离摄像机的方向，立着时局部 +Y 朝世界上方。
 */
export function cardBasis(normal: V3, toCamera: V3, worldUp: V3): number[] {
  const z = unit(normal)
  const upish = Math.abs(dot(z, unit(worldUp))) > 0.7
  let y: V3 = upish ? scale(toCamera, -1) : worldUp
  y = sub(y, scale(z, dot(y, z)))
  if (len(y) < 1e-6) {
    const any: V3 = Math.abs(z[1]) < 0.9 ? [0, 1, 0] : [0, 0, -1]
    y = sub(any, scale(z, dot(any, z)))
  }
  y = unit(y)
  const x = cross(y, z)
  return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]]
}
