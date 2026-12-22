/**
 * 模型表面查询（「包裹吸附」节点用）：三角形包围盒层次（BVH）、射线求交、最近点，以及把一批点包到模型表面上（wrapPoints）。
 *
 * 纯函数，不碰 three.js：顶点、索引是普通数组，成片渲染、导出、3D 视口共用（渲染那边把模型网格的顶点抄进来建一次，按几何体缓存）。
 * 表面在模型自己的坐标里建（文件单位，模型挪、转、缩放都不用重建）；查询时把点、方向换到模型坐标里，结果再换回来。
 * 按轴缩放不一样时「最近点」是在模型自己的坐标里量的（和 Blender 的缩裹一样），差一点点
 *
 * 4×4 矩阵都是列主序（和 three.js 的 Matrix4.elements、curve.ts 的 trsMatrix 一样）
 */

type Vec3 = [number, number, number]

/** 一个叶子最多放几个三角形 */
const LEAF = 4

export type Surface = {
  /** 顶点（xyz 连续存放，模型自己的坐标） */
  pos: Float32Array
  /** 三角形（每个三个顶点序号），按叶子的先后排好 */
  tri: Uint32Array
  /** 三角形个数 */
  count: number
  /** 每个节点的包围盒：minx miny minz maxx maxy maxz */
  box: Float32Array
  /** 每个节点两格：里面的节点 = 左、右孩子；叶子 = -(第一个三角形 + 1)、三角形个数 */
  kids: Int32Array
  nodes: number
}

export type SurfaceHit = {
  /** 射线：沿方向走了多少（方向向量的倍数）；最近点：0 */
  t: number
  x: number
  y: number
  z: number
  /** 三角形的法线（按顶点顺序的右手方向，单位长度） */
  nx: number
  ny: number
  nz: number
  /** 最近点：离查询点的距离平方 */
  d2: number
}

export function emptyHit(): SurfaceHit {
  return { t: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 1, d2: 0 }
}

/** 按 axis 方向的重心，把 order[lo, hi) 里第 k 小的放到 k 上（左边的都不比它大、右边的都不比它小） */
function select(order: Uint32Array, cen: Float32Array, axis: number, lo: number, hi: number, k: number): void {
  let l = lo
  let r = hi - 1
  while (r > l) {
    const pivot = cen[(order[(l + r) >> 1] as number) * 3 + axis] as number
    let i = l
    let j = r
    while (i <= j) {
      while ((cen[(order[i] as number) * 3 + axis] as number) < pivot) i += 1
      while ((cen[(order[j] as number) * 3 + axis] as number) > pivot) j -= 1
      if (i <= j) {
        const t = order[i] as number
        order[i] = order[j] as number
        order[j] = t
        i += 1
        j -= 1
      }
    }
    if (k <= j) r = j
    else if (k >= i) l = i
    else return
  }
}

/**
 * 建表面：pos = 顶点，index = 三角形索引（null = 每三个顶点一个三角形），start / count = 只取这一段（几何体的 drawRange，一个网格分了几种材质时每块只是其中一段）。
 * 没有三角形返回 null
 */
export function buildSurface(pos: Float32Array, index: ArrayLike<number> | null, start = 0, count = Number.POSITIVE_INFINITY): Surface | null {
  const vertexCount = Math.floor(pos.length / 3)
  const total = index ? index.length : vertexCount
  const s = Math.max(0, Math.floor(start))
  const e = Math.min(total, Number.isFinite(count) ? s + Math.max(0, Math.floor(count)) : total)
  const triMax = Math.floor((e - s) / 3)
  if (triMax <= 0) return null
  const raw = new Uint32Array(triMax * 3)
  let n = 0
  for (let t = 0; t < triMax; t += 1) {
    const k = s + t * 3
    const a = index ? (index[k] as number) : k
    const b = index ? (index[k + 1] as number) : k + 1
    const c = index ? (index[k + 2] as number) : k + 2
    if (a >= vertexCount || b >= vertexCount || c >= vertexCount || a === b || b === c || a === c) continue
    // 面积是 0 的（三个点重合 / 共线）：射线碰不到、法线也没有，不要
    const e1x = (pos[b * 3] as number) - (pos[a * 3] as number)
    const e1y = (pos[b * 3 + 1] as number) - (pos[a * 3 + 1] as number)
    const e1z = (pos[b * 3 + 2] as number) - (pos[a * 3 + 2] as number)
    const e2x = (pos[c * 3] as number) - (pos[a * 3] as number)
    const e2y = (pos[c * 3 + 1] as number) - (pos[a * 3 + 1] as number)
    const e2z = (pos[c * 3 + 2] as number) - (pos[a * 3 + 2] as number)
    const cx = e1y * e2z - e1z * e2y
    const cy = e1z * e2x - e1x * e2z
    const cz = e1x * e2y - e1y * e2x
    if (cx * cx + cy * cy + cz * cz === 0) continue
    raw[n * 3] = a
    raw[n * 3 + 1] = b
    raw[n * 3 + 2] = c
    n += 1
  }
  if (!n) return null
  const cen = new Float32Array(n * 3)
  for (let t = 0; t < n; t += 1) {
    for (let axis = 0; axis < 3; axis += 1) {
      cen[t * 3 + axis] =
        ((pos[(raw[t * 3] as number) * 3 + axis] as number) + (pos[(raw[t * 3 + 1] as number) * 3 + axis] as number) + (pos[(raw[t * 3 + 2] as number) * 3 + axis] as number)) / 3
    }
  }
  const order = new Uint32Array(n)
  for (let t = 0; t < n; t += 1) order[t] = t
  const maxNodes = 2 * n + 1
  const box = new Float32Array(maxNodes * 6)
  const kids = new Int32Array(maxNodes * 2)
  let nodes = 0
  const build = (lo: number, hi: number): number => {
    const id = nodes
    nodes += 1
    let x0 = Infinity
    let y0 = Infinity
    let z0 = Infinity
    let x1 = -Infinity
    let y1 = -Infinity
    let z1 = -Infinity
    let c0x = Infinity
    let c0y = Infinity
    let c0z = Infinity
    let c1x = -Infinity
    let c1y = -Infinity
    let c1z = -Infinity
    for (let i = lo; i < hi; i += 1) {
      const t = order[i] as number
      for (let v = 0; v < 3; v += 1) {
        const p = (raw[t * 3 + v] as number) * 3
        const px = pos[p] as number
        const py = pos[p + 1] as number
        const pz = pos[p + 2] as number
        if (px < x0) x0 = px
        if (py < y0) y0 = py
        if (pz < z0) z0 = pz
        if (px > x1) x1 = px
        if (py > y1) y1 = py
        if (pz > z1) z1 = pz
      }
      const cx = cen[t * 3] as number
      const cy = cen[t * 3 + 1] as number
      const cz = cen[t * 3 + 2] as number
      if (cx < c0x) c0x = cx
      if (cy < c0y) c0y = cy
      if (cz < c0z) c0z = cz
      if (cx > c1x) c1x = cx
      if (cy > c1y) c1y = cy
      if (cz > c1z) c1z = cz
    }
    box[id * 6] = x0
    box[id * 6 + 1] = y0
    box[id * 6 + 2] = z0
    box[id * 6 + 3] = x1
    box[id * 6 + 4] = y1
    box[id * 6 + 5] = z1
    const ex = c1x - c0x
    const ey = c1y - c0y
    const ez = c1z - c0z
    // 三角形不多了，或者重心全挤在一处（分不开）：当叶子
    if (hi - lo <= LEAF || Math.max(ex, ey, ez) <= 0) {
      kids[id * 2] = -(lo + 1)
      kids[id * 2 + 1] = hi - lo
      return id
    }
    const axis = ex >= ey && ex >= ez ? 0 : ey >= ez ? 1 : 2
    const mid = (lo + hi) >> 1
    select(order, cen, axis, lo, hi, mid)
    const left = build(lo, mid)
    const right = build(mid, hi)
    kids[id * 2] = left
    kids[id * 2 + 1] = right
    return id
  }
  build(0, n)
  const tri = new Uint32Array(n * 3)
  for (let i = 0; i < n; i += 1) {
    const t = order[i] as number
    tri[i * 3] = raw[t * 3] as number
    tri[i * 3 + 1] = raw[t * 3 + 1] as number
    tri[i * 3 + 2] = raw[t * 3 + 2] as number
  }
  return { pos, tri, count: n, box: box.slice(0, nodes * 6), kids: kids.slice(0, nodes * 2), nodes }
}

const stack = new Int32Array(256)

/** 三角形的单位法线写进 out（退化的三角形给 0 0 1） */
function triNormal(s: Surface, t: number, out: SurfaceHit): void {
  const a = (s.tri[t * 3] as number) * 3
  const b = (s.tri[t * 3 + 1] as number) * 3
  const c = (s.tri[t * 3 + 2] as number) * 3
  const p = s.pos
  const e1x = (p[b] as number) - (p[a] as number)
  const e1y = (p[b + 1] as number) - (p[a + 1] as number)
  const e1z = (p[b + 2] as number) - (p[a + 2] as number)
  const e2x = (p[c] as number) - (p[a] as number)
  const e2y = (p[c + 1] as number) - (p[a + 1] as number)
  const e2z = (p[c + 2] as number) - (p[a + 2] as number)
  const nx = e1y * e2z - e1z * e2y
  const ny = e1z * e2x - e1x * e2z
  const nz = e1x * e2y - e1y * e2x
  const len = Math.hypot(nx, ny, nz)
  if (len > 0) {
    out.nx = nx / len
    out.ny = ny / len
    out.nz = nz / len
  } else {
    out.nx = 0
    out.ny = 0
    out.nz = 1
  }
}

/** 方向分量是 0 时用一个极小的数代替（包围盒的板面测试不出 NaN） */
const inverse = (d: number): number => 1 / (Math.abs(d) < 1e-12 ? (d < 0 ? -1e-12 : 1e-12) : d)

/**
 * 射线 o + t·d（t 在 0..tMax）碰到的最近一个三角形（两面都算）。碰到了写进 out 返回 true
 */
export function raySurface(s: Surface, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, tMax: number, out: SurfaceHit): boolean {
  const ix = inverse(dx)
  const iy = inverse(dy)
  const iz = inverse(dz)
  const p = s.pos
  let best = tMax
  let hit = -1
  let top = 0
  stack[top++] = 0
  while (top > 0) {
    const node = stack[--top] as number
    const b = node * 6
    let t0 = ((s.box[b] as number) - ox) * ix
    let t1 = ((s.box[b + 3] as number) - ox) * ix
    let lo = Math.min(t0, t1)
    let hi = Math.max(t0, t1)
    t0 = ((s.box[b + 1] as number) - oy) * iy
    t1 = ((s.box[b + 4] as number) - oy) * iy
    lo = Math.max(lo, Math.min(t0, t1))
    hi = Math.min(hi, Math.max(t0, t1))
    t0 = ((s.box[b + 2] as number) - oz) * iz
    t1 = ((s.box[b + 5] as number) - oz) * iz
    lo = Math.max(lo, Math.min(t0, t1))
    hi = Math.min(hi, Math.max(t0, t1))
    if (hi < Math.max(lo, 0) || lo > best) continue
    const k0 = s.kids[node * 2] as number
    const k1 = s.kids[node * 2 + 1] as number
    if (k0 >= 0) {
      if (top + 2 > stack.length) continue
      stack[top++] = k1
      stack[top++] = k0
      continue
    }
    const first = -k0 - 1
    for (let t = first; t < first + k1; t += 1) {
      const a = (s.tri[t * 3] as number) * 3
      const bb = (s.tri[t * 3 + 1] as number) * 3
      const c = (s.tri[t * 3 + 2] as number) * 3
      const ax = p[a] as number
      const ay = p[a + 1] as number
      const az = p[a + 2] as number
      const e1x = (p[bb] as number) - ax
      const e1y = (p[bb + 1] as number) - ay
      const e1z = (p[bb + 2] as number) - az
      const e2x = (p[c] as number) - ax
      const e2y = (p[c + 1] as number) - ay
      const e2z = (p[c + 2] as number) - az
      const px = dy * e2z - dz * e2y
      const py = dz * e2x - dx * e2z
      const pz = dx * e2y - dy * e2x
      const det = e1x * px + e1y * py + e1z * pz
      if (det === 0 || !Number.isFinite(det)) continue
      const inv = 1 / det
      const tx = ox - ax
      const ty = oy - ay
      const tz = oz - az
      const u = (tx * px + ty * py + tz * pz) * inv
      if (u < -1e-9 || u > 1 + 1e-9) continue
      const qx = ty * e1z - tz * e1y
      const qy = tz * e1x - tx * e1z
      const qz = tx * e1y - ty * e1x
      const v = (dx * qx + dy * qy + dz * qz) * inv
      if (v < -1e-9 || u + v > 1 + 1e-9) continue
      const dist = (e2x * qx + e2y * qy + e2z * qz) * inv
      if (dist >= 0 && dist < best) {
        best = dist
        hit = t
      }
    }
  }
  if (hit < 0) return false
  out.t = best
  out.x = ox + dx * best
  out.y = oy + dy * best
  out.z = oz + dz * best
  out.d2 = 0
  triNormal(s, hit, out)
  return true
}

/** 点到包围盒的距离平方 */
function boxDist2(s: Surface, node: number, px: number, py: number, pz: number): number {
  const b = node * 6
  const dx = Math.max((s.box[b] as number) - px, 0, px - (s.box[b + 3] as number))
  const dy = Math.max((s.box[b + 1] as number) - py, 0, py - (s.box[b + 4] as number))
  const dz = Math.max((s.box[b + 2] as number) - pz, 0, pz - (s.box[b + 5] as number))
  return dx * dx + dy * dy + dz * dz
}

const closest = new Float64Array(3)

/** 三角形 abc 上离 p 最近的点写进 closest（Ericson《Real-Time Collision Detection》5.1.5） */
function closestOnTriangle(
  px: number, py: number, pz: number,
  ax: number, ay: number, az: number,
  bx: number, by: number, bz: number,
  cx: number, cy: number, cz: number
): void {
  const abx = bx - ax
  const aby = by - ay
  const abz = bz - az
  const acx = cx - ax
  const acy = cy - ay
  const acz = cz - az
  const apx = px - ax
  const apy = py - ay
  const apz = pz - az
  const d1 = abx * apx + aby * apy + abz * apz
  const d2 = acx * apx + acy * apy + acz * apz
  if (d1 <= 0 && d2 <= 0) {
    closest[0] = ax
    closest[1] = ay
    closest[2] = az
    return
  }
  const bpx = px - bx
  const bpy = py - by
  const bpz = pz - bz
  const d3 = abx * bpx + aby * bpy + abz * bpz
  const d4 = acx * bpx + acy * bpy + acz * bpz
  if (d3 >= 0 && d4 <= d3) {
    closest[0] = bx
    closest[1] = by
    closest[2] = bz
    return
  }
  const vc = d1 * d4 - d3 * d2
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3)
    closest[0] = ax + abx * v
    closest[1] = ay + aby * v
    closest[2] = az + abz * v
    return
  }
  const cpx = px - cx
  const cpy = py - cy
  const cpz = pz - cz
  const d5 = abx * cpx + aby * cpy + abz * cpz
  const d6 = acx * cpx + acy * cpy + acz * cpz
  if (d6 >= 0 && d5 <= d6) {
    closest[0] = cx
    closest[1] = cy
    closest[2] = cz
    return
  }
  const vb = d5 * d2 - d1 * d6
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6)
    closest[0] = ax + acx * w
    closest[1] = ay + acy * w
    closest[2] = az + acz * w
    return
  }
  const va = d3 * d6 - d5 * d4
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6))
    closest[0] = bx + (cx - bx) * w
    closest[1] = by + (cy - by) * w
    closest[2] = bz + (cz - bz) * w
    return
  }
  const denom = 1 / (va + vb + vc)
  const v = vb * denom
  const w = vc * denom
  closest[0] = ax + abx * v + acx * w
  closest[1] = ay + aby * v + acy * w
  closest[2] = az + abz * v + acz * w
}

/** 表面上离点 p 最近的点（距离平方小于 maxD2 才算）。找到了写进 out 返回 true */
export function nearestOnSurface(s: Surface, px: number, py: number, pz: number, maxD2: number, out: SurfaceHit): boolean {
  const p = s.pos
  let best = maxD2
  let hit = -1
  let bx = 0
  let by = 0
  let bz = 0
  let top = 0
  stack[top++] = 0
  while (top > 0) {
    const node = stack[--top] as number
    if (boxDist2(s, node, px, py, pz) >= best) continue
    const k0 = s.kids[node * 2] as number
    const k1 = s.kids[node * 2 + 1] as number
    if (k0 >= 0) {
      if (top + 2 > stack.length) continue
      // 近的那个后压（先弹出来先找），找到的近点能剪掉远的那一支
      const d0 = boxDist2(s, k0, px, py, pz)
      const d1 = boxDist2(s, k1, px, py, pz)
      if (d0 <= d1) {
        stack[top++] = k1
        stack[top++] = k0
      } else {
        stack[top++] = k0
        stack[top++] = k1
      }
      continue
    }
    const first = -k0 - 1
    for (let t = first; t < first + k1; t += 1) {
      const a = (s.tri[t * 3] as number) * 3
      const b = (s.tri[t * 3 + 1] as number) * 3
      const c = (s.tri[t * 3 + 2] as number) * 3
      closestOnTriangle(
        px, py, pz,
        p[a] as number, p[a + 1] as number, p[a + 2] as number,
        p[b] as number, p[b + 1] as number, p[b + 2] as number,
        p[c] as number, p[c + 1] as number, p[c + 2] as number
      )
      const dx = (closest[0] as number) - px
      const dy = (closest[1] as number) - py
      const dz = (closest[2] as number) - pz
      const d2 = dx * dx + dy * dy + dz * dz
      if (d2 < best) {
        best = d2
        hit = t
        bx = closest[0] as number
        by = closest[1] as number
        bz = closest[2] as number
      }
    }
  }
  if (hit < 0) return false
  out.t = 0
  out.x = bx
  out.y = by
  out.z = bz
  out.d2 = best
  triNormal(s, hit, out)
  return true
}

// ── 4×4 矩阵（列主序） ──

/** 逆矩阵；不可逆（缩放成 0 了）返回 null */
export function invertMat4(m: ArrayLike<number>): number[] | null {
  const a00 = m[0] as number, a01 = m[1] as number, a02 = m[2] as number, a03 = m[3] as number
  const a10 = m[4] as number, a11 = m[5] as number, a12 = m[6] as number, a13 = m[7] as number
  const a20 = m[8] as number, a21 = m[9] as number, a22 = m[10] as number, a23 = m[11] as number
  const a30 = m[12] as number, a31 = m[13] as number, a32 = m[14] as number, a33 = m[15] as number
  const b00 = a00 * a11 - a01 * a10
  const b01 = a00 * a12 - a02 * a10
  const b02 = a00 * a13 - a03 * a10
  const b03 = a01 * a12 - a02 * a11
  const b04 = a01 * a13 - a03 * a11
  const b05 = a02 * a13 - a03 * a12
  const b06 = a20 * a31 - a21 * a30
  const b07 = a20 * a32 - a22 * a30
  const b08 = a20 * a33 - a23 * a30
  const b09 = a21 * a32 - a22 * a31
  const b10 = a21 * a33 - a23 * a31
  const b11 = a22 * a33 - a23 * a32
  const det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06
  if (!det || !Number.isFinite(det)) return null
  const k = 1 / det
  return [
    (a11 * b11 - a12 * b10 + a13 * b09) * k,
    (a02 * b10 - a01 * b11 - a03 * b09) * k,
    (a31 * b05 - a32 * b04 + a33 * b03) * k,
    (a22 * b04 - a21 * b05 - a23 * b03) * k,
    (a12 * b08 - a10 * b11 - a13 * b07) * k,
    (a00 * b11 - a02 * b08 + a03 * b07) * k,
    (a32 * b02 - a30 * b05 - a33 * b01) * k,
    (a20 * b05 - a22 * b02 + a23 * b01) * k,
    (a10 * b10 - a11 * b08 + a13 * b06) * k,
    (a01 * b08 - a00 * b10 - a03 * b06) * k,
    (a30 * b04 - a31 * b02 + a33 * b00) * k,
    (a21 * b02 - a20 * b04 - a23 * b00) * k,
    (a11 * b07 - a10 * b09 - a12 * b06) * k,
    (a00 * b09 - a01 * b07 + a02 * b06) * k,
    (a31 * b01 - a30 * b03 - a32 * b00) * k,
    (a20 * b03 - a21 * b01 + a22 * b00) * k
  ]
}

// ── 包到表面上 ──

/** 一个包裹目标：表面 + 「模型坐标 → 包裹节点坐标」的矩阵和它的逆 */
export type WrapSurface = { surface: Surface; matrix: ArrayLike<number>; inverse: ArrayLike<number> }

export type WrapPointOptions = {
  /** project = 沿平面的法线投到表面上；nearest = 吸到最近的表面点 */
  mode: 'project' | 'nearest'
  /** 投的方向：both = 两边都找（取近的）、back = 只往平面背后（-法线）、front = 只往平面正面 */
  direction: 'both' | 'back' | 'front'
  /** 包好以后沿表面法线离开表面多远（和点同一个单位） */
  offset: number
  /** 0..1：0 = 原地不动，1 = 贴到表面上 */
  amount: number
}

const hitA = emptyHit()
const hitB = emptyHit()

/** 在一个目标上沿 ±方向找（方向是包裹节点坐标里的单位向量）：返回碰到的点离 q 多远，碰不到 Infinity；碰到的写进 out（包裹节点坐标） */
function projectOn(target: WrapSurface, q: Vec3, dir: Vec3, both: boolean, out: SurfaceHit): number {
  const inv = target.inverse
  const ox = (inv[0] as number) * q[0] + (inv[4] as number) * q[1] + (inv[8] as number) * q[2] + (inv[12] as number)
  const oy = (inv[1] as number) * q[0] + (inv[5] as number) * q[1] + (inv[9] as number) * q[2] + (inv[13] as number)
  const oz = (inv[2] as number) * q[0] + (inv[6] as number) * q[1] + (inv[10] as number) * q[2] + (inv[14] as number)
  const dx = (inv[0] as number) * dir[0] + (inv[4] as number) * dir[1] + (inv[8] as number) * dir[2]
  const dy = (inv[1] as number) * dir[0] + (inv[5] as number) * dir[1] + (inv[9] as number) * dir[2]
  const dz = (inv[2] as number) * dir[0] + (inv[6] as number) * dir[1] + (inv[10] as number) * dir[2]
  // 方向换到模型坐标里没归一化：t 正好是包裹节点坐标里走的距离
  let best = Infinity
  if (raySurface(target.surface, ox, oy, oz, dx, dy, dz, Infinity, hitA)) best = hitA.t
  let from: SurfaceHit = hitA
  if (both && raySurface(target.surface, ox, oy, oz, -dx, -dy, -dz, best, hitB) && hitB.t < best) {
    best = hitB.t
    from = hitB
  }
  if (!Number.isFinite(best)) return Infinity
  toWrapSpace(target, from, out)
  return best
}

/** 表面上的点、法线：模型坐标 → 包裹节点坐标（法线按逆矩阵的转置换，再归一化） */
function toWrapSpace(target: WrapSurface, hit: SurfaceHit, out: SurfaceHit): void {
  const m = target.matrix
  const inv = target.inverse
  out.t = hit.t
  out.d2 = hit.d2
  out.x = (m[0] as number) * hit.x + (m[4] as number) * hit.y + (m[8] as number) * hit.z + (m[12] as number)
  out.y = (m[1] as number) * hit.x + (m[5] as number) * hit.y + (m[9] as number) * hit.z + (m[13] as number)
  out.z = (m[2] as number) * hit.x + (m[6] as number) * hit.y + (m[10] as number) * hit.z + (m[14] as number)
  const nx = (inv[0] as number) * hit.nx + (inv[1] as number) * hit.ny + (inv[2] as number) * hit.nz
  const ny = (inv[4] as number) * hit.nx + (inv[5] as number) * hit.ny + (inv[6] as number) * hit.nz
  const nz = (inv[8] as number) * hit.nx + (inv[9] as number) * hit.ny + (inv[10] as number) * hit.nz
  const len = Math.hypot(nx, ny, nz)
  out.nx = len > 0 ? nx / len : 0
  out.ny = len > 0 ? ny / len : 0
  out.nz = len > 0 ? nz / len : 1
}

const local = emptyHit()
const found = emptyHit()
const bestHit = emptyHit()

/**
 * 一批点（包裹节点坐标，xyz 连续存放）包到目标表面上：
 * project 沿 normal（平面正面朝向，单位向量）投，nearest 吸到最近点；碰到的点再沿表面法线（朝着点原来那一边）离开 offset，
 * 按 amount 从原位置往那里挪。几个目标取离得最近的那个。
 * 返回包好的点和每个点碰没碰到（没碰到的留在原地）
 */
export function wrapPoints(points: ArrayLike<number>, normal: Vec3, targets: readonly WrapSurface[], opts: WrapPointOptions): { out: Float64Array; hit: Uint8Array } {
  const n = Math.floor(points.length / 3)
  const out = new Float64Array(n * 3)
  const hit = new Uint8Array(n)
  const amount = Math.max(0, Math.min(1, opts.amount))
  const dir: Vec3 = opts.direction === 'front' ? [normal[0], normal[1], normal[2]] : [-normal[0], -normal[1], -normal[2]]
  const both = opts.direction === 'both'
  const q: Vec3 = [0, 0, 0]
  // 吸附：上一个点吸到的位置（每个目标一份，模型坐标）—— 相邻的点离得近，最近点不会比到它更远，拿它当上限能剪掉大半棵树
  const last = targets.map(() => [Number.NaN, 0, 0] as Vec3)
  for (let i = 0; i < n; i += 1) {
    q[0] = points[i * 3] as number
    q[1] = points[i * 3 + 1] as number
    q[2] = points[i * 3 + 2] as number
    let best = Infinity
    for (let k = 0; k < targets.length; k += 1) {
      const target = targets[k] as WrapSurface
      let dist = Infinity
      if (opts.mode === 'project') {
        dist = projectOn(target, q, dir, both, found)
      } else {
        const inv = target.inverse
        const lx = (inv[0] as number) * q[0] + (inv[4] as number) * q[1] + (inv[8] as number) * q[2] + (inv[12] as number)
        const ly = (inv[1] as number) * q[0] + (inv[5] as number) * q[1] + (inv[9] as number) * q[2] + (inv[13] as number)
        const lz = (inv[2] as number) * q[0] + (inv[6] as number) * q[1] + (inv[10] as number) * q[2] + (inv[14] as number)
        const prev = last[k] as Vec3
        const bound = Number.isNaN(prev[0]) ? Infinity : ((prev[0] - lx) ** 2 + (prev[1] - ly) ** 2 + (prev[2] - lz) ** 2) * 1.000001 + 1e-9
        if (nearestOnSurface(target.surface, lx, ly, lz, bound, local) || (Number.isFinite(bound) && nearestOnSurface(target.surface, lx, ly, lz, Infinity, local))) {
          prev[0] = local.x
          prev[1] = local.y
          prev[2] = local.z
          toWrapSpace(target, local, found)
          dist = Math.hypot(found.x - q[0], found.y - q[1], found.z - q[2])
        }
      }
      if (dist < best) {
        best = dist
        Object.assign(bestHit, found)
      }
    }
    if (!Number.isFinite(best)) {
      out[i * 3] = q[0]
      out[i * 3 + 1] = q[1]
      out[i * 3 + 2] = q[2]
      continue
    }
    hit[i] = 1
    // 往哪边离开表面：投射 = 朝着点原来那一边（模型的面朝向不一定靠得住）；
    // 吸附 = 面自己的朝向（点可能在模型里面，朝它那边就离进模型里了），点正好在表面上时都朝平面的正面
    let nx = bestHit.nx
    let ny = bestHit.ny
    let nz = bestHit.nz
    const vx = q[0] - bestHit.x
    const vy = q[1] - bestHit.y
    const vz = q[2] - bestHit.z
    const away = Math.hypot(vx, vy, vz) > 1e-6 && opts.mode === 'project'
    const side = away ? nx * vx + ny * vy + nz * vz : opts.mode === 'project' ? nx * normal[0] + ny * normal[1] + nz * normal[2] : 1
    if (side < 0) {
      nx = -nx
      ny = -ny
      nz = -nz
    }
    const tx = bestHit.x + nx * opts.offset
    const ty = bestHit.y + ny * opts.offset
    const tz = bestHit.z + nz * opts.offset
    out[i * 3] = q[0] + (tx - q[0]) * amount
    out[i * 3 + 1] = q[1] + (ty - q[1]) * amount
    out[i * 3 + 2] = q[2] + (tz - q[2]) * amount
  }
  return { out, hit }
}
