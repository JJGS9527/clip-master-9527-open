/**
 * 手绘动画的画法（编辑窗口、缩略图、时间线预览、导出、AI 截图全用这一份）。
 *
 * - 笔迹 → 变宽笔带：拐角（转向 > 约 65°）处拆开保持尖角，各段去手抖、Catmull-Rom 过点平滑，
 *   笔宽 = 基础笔宽 × 压感曲线 × 两头收锋（短笔少收、闭合笔不收），圆头；
 *   急弯内侧的偏移线会打结（nonzero 下结里成洞），偏移点只保留沿笔向前进的那些
 * - 平涂 → 奇偶填充的闭合轮廓；同一层里平涂永远垫在线稿下面（填色桶的边缘藏在线下）
 * - 橡皮 → 擦掉这一格里在它之前画的东西（destination-out）
 * - 部件实例 → 按矩阵画部件的某个变体；表演轨（对口型 / 眨眼）按拍覆盖变体
 * - 每层先画在离屏画布上，再按不透明度叠；只有线稿、不透明度 1 的层直接画（快）
 * - 镜头（推拉摇移）和活线（线条和平涂按同一个位移场轻抖）只在成片里套，编辑窗口默认看静态画面
 *
 * 笔带的 Path2D 按笔迹对象缓存（WeakMap）：笔迹是不可变的，改一笔就是换一个新对象。
 */
import type { ObjectChange } from './objectLayers'
import {
  animFrameStarts,
  animInstanceMatrix,
  animPart,
  animPartVariant,
  animTrackVariantAt,
  animUnionBounds,
  type AnimBrush,
  type AnimCameraKey,
  type AnimDoc,
  type AnimFill,
  type AnimInstance,
  type AnimItem,
  type AnimLayer,
  type AnimStroke
} from './animDoc'

type P3 = [number, number, number]

function hash1(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123
  return x - Math.floor(x)
}

function hash2(ix: number, iy: number, seed: number): number {
  const x = Math.sin(ix * 127.1 + iy * 311.7 + seed * 74.7) * 43758.5453123
  return x - Math.floor(x)
}

/** 平滑二维值噪声 -1..1 */
function noise2(x: number, y: number, seed: number): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const ux = fx * fx * (3 - 2 * fx)
  const uy = fy * fy * (3 - 2 * fy)
  const a = hash2(ix, iy, seed)
  const b = hash2(ix + 1, iy, seed)
  const c = hash2(ix, iy + 1, seed)
  const d = hash2(ix + 1, iy + 1, seed)
  return ((a + (b - a) * ux) * (1 - uy) + (c + (d - c) * ux) * uy) * 2 - 1
}

/**
 * 活线位移场：按**位置**取位移（不按笔取）—— 同一处的线和平涂一起动，
 * 两笔接在一起的地方抖完还接着、平涂不会和线错开露白。seed 换一个就是另一张「重描」
 */
function boilAt(x: number, y: number, amp: number, seed: number): [number, number] {
  const s = seed * 13 + 1
  return [
    amp * (0.7 * noise2(x / 38, y / 38, s) + 0.3 * noise2(x / 13, y / 13, s + 5)),
    amp * (0.7 * noise2(x / 38 + 31.4, y / 38 - 17.9, s + 2) + 0.3 * noise2(x / 13 + 7.7, y / 13 + 3.3, s + 9))
  ]
}

function readPts(flat: number[]): P3[] {
  const out: P3[] = []
  for (let i = 0; i + 2 < flat.length; i += 3) {
    const p: P3 = [flat[i], flat[i + 1], Math.min(1, Math.max(0, flat[i + 2]))]
    const last = out[out.length - 1]
    if (last && Math.hypot(p[0] - last[0], p[1] - last[1]) < 0.25) {
      last[2] = Math.max(last[2], p[2])
      continue
    }
    out.push(p)
  }
  return out
}

/** 笔刷手感：压感曲线、两头收锋到多细、整体透明度 */
const BRUSH: Record<AnimBrush, { press: (p: number) => number; tip: number; alpha: number }> = {
  pen: { press: (p) => 0.3 + 0.7 * p, tip: 0.32, alpha: 1 },
  marker: { press: (p) => 0.85 + 0.15 * p, tip: 1, alpha: 0.82 },
  pencil: { press: (p) => 0.45 + 0.55 * p, tip: 0.5, alpha: 0.92 },
  brush: { press: (p) => 0.1 + 0.9 * Math.pow(p, 1.3), tip: 0.12, alpha: 1 }
}

const dist = (a: P3, b: P3): number => Math.hypot(b[0] - a[0], b[1] - a[1])

function arcLengths(p: P3[]): number[] {
  const s = [0]
  for (let i = 1; i < p.length; i += 1) s.push(s[i - 1] + dist(p[i - 1], p[i]))
  return s
}

/** 转向超过约 65° 算拐角（矩形的直角、锯齿、头发尖都保持尖角；曲线上相邻点转向在 45° 以内就是顺的） */
const CORNER_COS = 0.42

/**
 * 找拐角：每个点和前后各隔开 L 弧长（≈ 笔宽，至少 6 像素）的点比方向 —— 稀疏的点（AI 笔迹）比的就是相邻点，
 * 密集的点（鼠标 / 数位板）不会被手抖的小折角误判；挨在一起的一串候选只留最尖的那个。
 * cyclic = 闭合笔（首尾相接），接缝处也判
 */
function findCorners(p: P3[], L: number, cyclic: boolean): number[] {
  const n = p.length
  if (n < 3) return []
  const ext = cyclic ? [...p, ...p, ...p] : p
  const off = cyclic ? n : 0
  const s = arcLengths(ext)
  const cand: Array<{ i: number; c: number; at: number }> = []
  for (let i = cyclic ? n : 1; i < (cyclic ? 2 * n : n - 1); i += 1) {
    let j = i - 1
    while (j > 0 && s[i] - s[j] < L) j -= 1
    let k = i + 1
    while (k < ext.length - 1 && s[k] - s[i] < L) k += 1
    const ax = ext[i][0] - ext[j][0]
    const ay = ext[i][1] - ext[j][1]
    const bx = ext[k][0] - ext[i][0]
    const by = ext[k][1] - ext[i][1]
    const la = Math.hypot(ax, ay)
    const lb = Math.hypot(bx, by)
    if (la < 1e-6 || lb < 1e-6) continue
    const c = (ax * bx + ay * by) / (la * lb)
    if (c < CORNER_COS) cand.push({ i: i - off, c, at: s[i] })
  }
  const groups: Array<typeof cand> = []
  for (const x of cand) {
    const g = groups[groups.length - 1]
    if (g && x.at - g[g.length - 1].at < L) g.push(x)
    else groups.push([x])
  }
  if (cyclic && groups.length > 1) {
    const loop = s[2 * n] - s[n]
    const first = groups[0]
    const last = groups[groups.length - 1]
    if (first[0].at + loop - last[last.length - 1].at < L) {
      groups[0] = [...last, ...first]
      groups.pop()
    }
  }
  return groups.map((g) => g.reduce((a, b) => (b.c < a.c ? b : a)).i).sort((a, b) => a - b)
}

/**
 * 手抖去噪：按弧长 ±R 的三角权重平均位置和压感（R ≈ 笔宽，线宽以内的抖动本来就看不清）。
 * 开放的一段两端不动、靠近端点时窗口对称收窄；点距都大于 R 的（AI 的稀疏笔迹）原样返回
 */
function denoise(p: P3[], R: number, cyclic: boolean): P3[] {
  const n = p.length
  if (n < 3 || R < 0.5) return p
  const seg: number[] = []
  for (let i = 0; i < (cyclic ? n : n - 1); i += 1) seg.push(dist(p[i], p[(i + 1) % n]))
  if (!seg.some((d) => d < R)) return p
  const s = arcLengths(p)
  const loopLen = cyclic ? s[n - 1] + seg[n - 1] : s[n - 1]
  const out: P3[] = new Array(n)
  for (let i = 0; i < n; i += 1) {
    if (!cyclic && (i === 0 || i === n - 1)) {
      out[i] = p[i]
      continue
    }
    const r = cyclic ? Math.min(R, loopLen / 4) : Math.min(R, s[i], s[n - 1] - s[i])
    if (r < 0.5) {
      out[i] = p[i]
      continue
    }
    let wx = p[i][0]
    let wy = p[i][1]
    let wp = p[i][2]
    let sum = 1
    for (const dir of [-1, 1]) {
      let d = 0
      for (let k = 1; k < n; k += 1) {
        const idx = i + dir * k
        if (!cyclic && (idx < 0 || idx >= n)) break
        const jj = ((idx % n) + n) % n
        d += dir < 0 ? seg[jj] : seg[(jj - 1 + n) % n]
        if (d >= r) break
        const wt = 1 - d / r
        wx += p[jj][0] * wt
        wy += p[jj][1] * wt
        wp += p[jj][2] * wt
        sum += wt
      }
    }
    out[i] = [wx / sum, wy / sum, wp / sum]
  }
  return out
}

/**
 * 向心 Catmull-Rom 过点平滑 + 加密（每段最长约 3 像素），压感线性插值。
 * prev / next = 两端外侧的参考点（闭合笔接缝处用前后真实的点，接缝就是顺的；不给 = 沿端点方向外推）
 */
function smoothChain(p: P3[], prev?: P3, next?: P3): P3[] {
  if (p.length < 2) return p.slice()
  if (p.length === 2 && !prev && !next) {
    const n = Math.min(64, Math.max(1, Math.ceil(Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]) / 3)))
    const out: P3[] = []
    for (let k = 0; k <= n; k += 1) {
      const t = k / n
      out.push([p[0][0] + (p[1][0] - p[0][0]) * t, p[0][1] + (p[1][1] - p[0][1]) * t, p[0][2] + (p[1][2] - p[0][2]) * t])
    }
    return out
  }
  const first: P3 = prev ?? [2 * p[0][0] - p[1][0], 2 * p[0][1] - p[1][1], p[0][2]]
  const last: P3 = next ?? [2 * p[p.length - 1][0] - p[p.length - 2][0], 2 * p[p.length - 1][1] - p[p.length - 2][1], p[p.length - 1][2]]
  const ext: P3[] = [first, ...p, last]
  const tj = (ti: number, a: P3, b: P3): number => ti + Math.max(1e-4, Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])))
  const out: P3[] = [p[0]]
  for (let i = 1; i < ext.length - 2; i += 1) {
    const p0 = ext[i - 1]
    const p1 = ext[i]
    const p2 = ext[i + 1]
    const p3 = ext[i + 2]
    const n = Math.min(24, Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 3)))
    const t0 = 0
    const t1 = tj(t0, p0, p1)
    const t2 = tj(t1, p1, p2)
    const t3 = tj(t2, p2, p3)
    for (let k = 1; k <= n; k += 1) {
      const t = t1 + ((t2 - t1) * k) / n
      const lerp = (a: P3, b: P3, ta: number, tb: number): [number, number] => {
        const d = tb - ta || 1e-9
        return [((tb - t) * a[0] + (t - ta) * b[0]) / d, ((tb - t) * a[1] + (t - ta) * b[1]) / d]
      }
      const A1 = lerp(p0, p1, t0, t1)
      const A2 = lerp(p1, p2, t1, t2)
      const A3 = lerp(p2, p3, t2, t3)
      const d02 = t2 - t0 || 1e-9
      const d13 = t3 - t1 || 1e-9
      const B1: [number, number] = [((t2 - t) * A1[0] + (t - t0) * A2[0]) / d02, ((t2 - t) * A1[1] + (t - t0) * A2[1]) / d02]
      const B2: [number, number] = [((t3 - t) * A2[0] + (t - t1) * A3[0]) / d13, ((t3 - t) * A2[1] + (t - t1) * A3[1]) / d13]
      const d12 = t2 - t1 || 1e-9
      out.push([((t2 - t) * B1[0] + (t - t1) * B2[0]) / d12, ((t2 - t) * B1[1] + (t - t1) * B2[1]) / d12, p1[2] + (p2[2] - p1[2]) * (k / n)])
    }
  }
  return out
}

function normalsOf(pts: P3[]): Array<[number, number]> {
  const n = pts.length
  const out: Array<[number, number]> = []
  for (let i = 0; i < n; i += 1) {
    const a = pts[Math.max(0, i - 1)]
    const b = pts[Math.min(n - 1, i + 1)]
    const tx = b[0] - a[0]
    const ty = b[1] - a[1]
    const l = Math.hypot(tx, ty) || 1
    out.push([-ty / l, tx / l])
  }
  return out
}

/** 偏移边去「燕尾」：只保留沿笔向前进的偏移点（同 handLetter 的做法） */
function pruneSide(side: Array<[number, number]>, pts: P3[]): Array<[number, number]> {
  const n = side.length
  const out: Array<[number, number]> = [side[0]]
  for (let i = 1; i < n; i += 1) {
    const a = pts[Math.max(0, i - 1)]
    const b = pts[Math.min(n - 1, i + 1)]
    const last = out[out.length - 1]
    if ((side[i][0] - last[0]) * (b[0] - a[0]) + (side[i][1] - last[1]) * (b[1] - a[1]) > 0 || i === n - 1) out.push(side[i])
  }
  return out
}

/** 变宽笔带（左右偏移 + 两端圆头）加进 path */
function addRibbon(path: Path2D, pts: P3[], ws: number[]): void {
  const n = pts.length
  if (n < 2) {
    if (n === 1) {
      path.moveTo(pts[0][0] + ws[0] / 2, pts[0][1])
      path.arc(pts[0][0], pts[0][1], Math.max(0.05, ws[0] / 2), 0, Math.PI * 2)
    }
    return
  }
  const nm = normalsOf(pts)
  const left0: Array<[number, number]> = []
  const right0: Array<[number, number]> = []
  for (let i = 0; i < n; i += 1) {
    const h = Math.max(0.05, ws[i] / 2)
    left0.push([pts[i][0] + nm[i][0] * h, pts[i][1] + nm[i][1] * h])
    right0.push([pts[i][0] - nm[i][0] * h, pts[i][1] - nm[i][1] * h])
  }
  const left = pruneSide(left0, pts)
  const right = pruneSide(right0, pts)
  path.moveTo(left[0][0], left[0][1])
  for (let i = 1; i < left.length; i += 1) path.lineTo(left[i][0], left[i][1])
  const tEnd = Math.atan2(pts[n - 1][1] - pts[n - 2][1], pts[n - 1][0] - pts[n - 2][0])
  path.arc(pts[n - 1][0], pts[n - 1][1], Math.max(0.05, ws[n - 1] / 2), tEnd + Math.PI / 2, tEnd - Math.PI / 2, true)
  for (let i = right.length - 1; i >= 0; i -= 1) path.lineTo(right[i][0], right[i][1])
  const t0 = Math.atan2(pts[1][1] - pts[0][1], pts[1][0] - pts[0][0])
  path.arc(pts[0][0], pts[0][1], Math.max(0.05, ws[0] / 2), t0 - Math.PI / 2, t0 - (Math.PI * 3) / 2, true)
  path.closePath()
}

/**
 * 笔迹 → 拐角处拆开、各自去噪 + 平滑后的几段点列。
 * 首尾相接（终点落回起点附近）的是闭合笔：一圈里有拐角就从拐角起算（接缝藏在拐角里），
 * 没有拐角就整圈循环平滑（接缝处也是顺的）
 */
function strokeGeometry(raw: P3[], w: number): { groups: P3[][]; closed: boolean } {
  const L = Math.max(6, w * 1.2)
  const R = Math.min(10, Math.max(1.5, w * 1.1))
  const n = raw.length
  const closed = n >= 4 && dist(raw[0], raw[n - 1]) <= Math.max(1.5, w * 0.6) && arcLengths(raw)[n - 1] > w * 4
  const split = (line: P3[], cuts: number[]): P3[][] => {
    const out: P3[][] = []
    for (let k = 0; k + 1 < cuts.length; k += 1) out.push(smoothChain(denoise(line.slice(cuts[k], cuts[k + 1] + 1), R, false)))
    return out
  }
  if (!closed) return { groups: split(raw, [0, ...findCorners(raw, L, false), n - 1]), closed }
  const loop = raw.slice(0, n - 1)
  const m = loop.length
  const corners = findCorners(loop, L, true)
  if (!corners.length) {
    const d = denoise(loop, R, true)
    return { groups: [smoothChain([...d, d[0]], d[m - 1], d[1])], closed }
  }
  const c0 = corners[0]
  const rot = [...loop.slice(c0), ...loop.slice(0, c0), loop[c0]]
  return { groups: split(rot, [0, ...corners.slice(1).map((c) => c - c0), m]), closed }
}

/** 收锋曲线：从笔尖很快变粗、再平缓到全宽（凸的笔尖，不是细长的针） */
const easeOut = (t: number): number => 1 - (1 - t) * (1 - t)

/**
 * 一笔的笔带轮廓（文档坐标）。
 * erase = 橡皮（等宽、不收锋）；boil = [幅度, 种子]：活线位移（按位置取，见 boilAt）
 */
export function buildAnimStrokePath(stroke: { pts: number[]; w: number; b?: AnimBrush }, erase = false, boil?: [number, number]): Path2D {
  const path = new Path2D()
  const raw = readPts(stroke.pts)
  if (!raw.length) return path
  const spec = BRUSH[stroke.b ?? 'pen']
  const press = erase ? (): number => 1 : spec.press
  const geo = raw.length === 1 ? { groups: [raw], closed: false } : strokeGeometry(raw, stroke.w)
  let total = 0
  const arcs = geo.groups.map((g) => {
    const s = [total]
    for (let k = 1; k < g.length; k += 1) s.push(s[k - 1] + dist(g[k - 1], g[k]))
    total = s[s.length - 1]
    return s
  })
  const shake = boil && boil[0] > 0 ? (p: P3): P3 => {
    const d = boilAt(p[0], p[1], boil[0], boil[1])
    return [p[0] + d[0], p[1] + d[1], p[2]]
  } : null
  if (raw.length === 1 || total < stroke.w * 0.5) {
    const pmax = raw.reduce((m, p) => Math.max(m, p[2]), 0)
    const r = Math.max(0.3, (stroke.w * press(pmax)) / 2)
    const c = shake ? shake(raw[0]) : raw[0]
    path.moveTo(c[0] + r, c[1])
    path.arc(c[0], c[1], r, 0, Math.PI * 2)
    return path
  }
  // 收锋：笔越短收得越少（不到笔宽的短笔就是圆头胶囊 —— 点点眼）；闭合笔和橡皮不收
  const k = erase || geo.closed ? 0 : Math.min(1, Math.max(0, (total - stroke.w) / (stroke.w * 3)))
  const tip = 1 - (1 - spec.tip) * k
  const ramp = Math.max(1, Math.min(total * 0.25, stroke.w * 4))
  geo.groups.forEach((g, gi) => {
    const s = arcs[gi]
    const pts = shake ? g.map(shake) : g
    const ws = pts.map((p, j) => {
      const t = Math.min(1, Math.max(0, Math.min(s[j], total - s[j]) / ramp))
      return stroke.w * press(p[2]) * (tip + (1 - tip) * easeOut(t))
    })
    addRibbon(path, pts, ws)
  })
  return path
}

const centerCache = new WeakMap<object, { lines: number[][]; closed: boolean }>()

/** 一笔画出来的中线（拐角处拆成几段，每段扁平 x,y）—— 和笔带同一条线；填色桶找线头缺口用 */
export function animStrokeCenterline(stroke: { pts: number[]; w: number }): { lines: number[][]; closed: boolean } {
  const hit = centerCache.get(stroke)
  if (hit) return hit
  const raw = readPts(stroke.pts)
  const geo = raw.length < 2 ? { groups: [raw], closed: false } : strokeGeometry(raw, stroke.w)
  const out = { lines: geo.groups.map((g) => g.flatMap((p) => [p[0], p[1]])), closed: geo.closed }
  centerCache.set(stroke, out)
  return out
}

const strokeCache = new WeakMap<object, Map<number, Path2D>>()

const boilSlot = (boil?: [number, number]): number => (boil && boil[0] > 0 ? boil[1] * 1000 + Math.round(boil[0] * 10) : -1)

function strokePathOf(item: AnimStroke | { t: 'e'; id: string; pts: number[]; w: number }, boil?: [number, number]): Path2D {
  const slot = boilSlot(boil)
  let byKey = strokeCache.get(item)
  if (!byKey) {
    byKey = new Map()
    strokeCache.set(item, byKey)
  }
  let path = byKey.get(slot)
  if (!path) {
    path = buildAnimStrokePath(item, item.t === 'e', slot >= 0 ? boil : undefined)
    byKey.set(slot, path)
  }
  return path
}

const fillCache = new WeakMap<AnimFill, Map<number, Path2D>>()

/** 平涂轮廓；活线时边加密到 ≤ 6 像素再按同一个位移场抖（和线一起动） */
function fillPathOf(item: AnimFill, boil?: [number, number]): Path2D {
  const slot = boilSlot(boil)
  let byKey = fillCache.get(item)
  if (!byKey) {
    byKey = new Map()
    fillCache.set(item, byKey)
  }
  let path = byKey.get(slot)
  if (path) return path
  path = new Path2D()
  for (const loop of item.paths) {
    if (loop.length < 6) continue
    if (slot < 0 || !boil) {
      path.moveTo(loop[0], loop[1])
      for (let i = 2; i + 1 < loop.length; i += 2) path.lineTo(loop[i], loop[i + 1])
    } else {
      const m = loop.length / 2
      for (let i = 0; i < m; i += 1) {
        const ax = loop[i * 2]
        const ay = loop[i * 2 + 1]
        const bx = loop[((i + 1) % m) * 2]
        const by = loop[((i + 1) % m) * 2 + 1]
        const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 6))
        for (let k = 0; k < steps; k += 1) {
          const x = ax + ((bx - ax) * k) / steps
          const y = ay + ((by - ay) * k) / steps
          const d = boilAt(x, y, boil[0], boil[1])
          if (i === 0 && k === 0) path.moveTo(x + d[0], y + d[1])
          else path.lineTo(x + d[0], y + d[1])
        }
      }
    }
    path.closePath()
  }
  byKey.set(slot, path)
  return path
}

/** 铅笔颗粒：同色、带随机透明小孔的平铺图（按颜色缓存；一个图案像素 = 一个文档像素） */
const grainCache = new Map<string, CanvasPattern | null>()

function pencilFill(ctx: CanvasRenderingContext2D, color: string): CanvasPattern | string {
  if (grainCache.has(color)) return grainCache.get(color) ?? color
  let pattern: CanvasPattern | null = null
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas')
    c.width = 48
    c.height = 48
    const g = c.getContext('2d')
    if (g) {
      g.fillStyle = color
      g.fillRect(0, 0, 48, 48)
      g.globalCompositeOperation = 'destination-out'
      for (let k = 0; k < 420; k += 1) {
        g.fillStyle = `rgba(0,0,0,${(0.25 + 0.55 * hash1(k * 7.7)).toFixed(3)})`
        g.fillRect(Math.floor(hash1(k * 1.7) * 48), Math.floor(hash1(k * 3.1) * 48), 1 + Math.floor(hash1(k * 5.3) * 2), 1)
      }
      pattern = ctx.createPattern(c, 'repeat')
    }
  }
  if (grainCache.size > 64) grainCache.clear()
  grainCache.set(color, pattern)
  return pattern ?? color
}

export type AnimPaintItem = AnimItem & { adjust?: ObjectChange }

type Pens = { fill: CanvasRenderingContext2D; line: CanvasRenderingContext2D }

function drawItems(doc: AnimDoc, pens: Pens, items: AnimPaintItem[], tick: number, boil: [number, number] | undefined, depth: number): void {
  for (const item of items) {
    const edit=item.adjust
    if(edit){
      const targets=pens.fill===pens.line?[pens.fill]:[pens.fill,pens.line]
      for(const ctx of targets){
        ctx.save()
        ctx.translate(doc.width*(.5+(edit.x??0)),doc.height*(.5+(edit.y??0)))
        ctx.rotate((edit.angle??0)*Math.PI/180)
        ctx.scale(edit.size??1,edit.size??1)
        ctx.translate(-doc.width/2,-doc.height/2)
        ctx.globalAlpha*=edit.alpha??1
      }
      try{
        if(item.t==='i'&&depth<4)drawInstance(doc,pens.line,item,tick,boil,depth,edit.tint)
        else {
          const copy={...item,adjust:undefined}
          if(edit.tint&&(copy.t==='f'||copy.t==='s'))copy.c=edit.tint
          drawItems(doc,pens,[copy],tick,boil,depth)
        }
      }finally{for(const ctx of targets)ctx.restore()}
      continue
    }
    if (item.t === 's') {
      const spec = BRUSH[item.b ?? 'pen']
      const g = pens.line
      const a0 = g.globalAlpha
      g.globalAlpha = a0 * (item.a ?? 1) * spec.alpha
      g.fillStyle = item.b === 'pencil' ? pencilFill(g, item.c) : item.c
      g.fill(strokePathOf(item, boil))
      g.globalAlpha = a0
    } else if (item.t === 'f') {
      const g = pens.fill
      const a0 = g.globalAlpha
      g.globalAlpha = a0 * (item.a ?? 1)
      g.fillStyle = item.c
      g.fill(fillPathOf(item, boil), 'evenodd')
      g.globalAlpha = a0
    } else if (item.t === 'e') {
      const path = strokePathOf(item, undefined)
      for (const g of pens.fill === pens.line ? [pens.line] : [pens.fill, pens.line]) {
        const op = g.globalCompositeOperation
        g.globalCompositeOperation = 'destination-out'
        g.fillStyle = '#000'
        g.fill(path)
        g.globalCompositeOperation = op
      }
    } else if (depth < 4) drawInstance(doc, pens.line, item, tick, boil, depth)
  }
}

/** 每层嵌套一对子画布（部件里还能放部件） */
const instScratch: Array<[HTMLCanvasElement, HTMLCanvasElement]> = []

/**
 * 部件实例自成一层：先在子画布上画（自己的平涂垫在自己的线下、自己的橡皮只擦自己），再按顺序叠到线稿画布上。
 * 角色是一组互相压着的部件（头压着身体、手压着衣服），不这样的话身体的线会从脸的平涂上透出来
 */
function drawInstance(doc: AnimDoc, target: CanvasRenderingContext2D, inst: AnimInstance, tick: number, boil: [number, number] | undefined, depth: number, tint?:string): void {
  const part = animPart(doc, inst.part)
  if (!part) return
  const variant = animPartVariant(part, animTrackVariantAt(doc, part.id, tick) ?? inst.v)
  const local = animUnionBounds(doc, variant.items)
  if (!local) return
  const pad = 2 + (boil ? boil[0] * 1.5 : 0)
  const m = animInstanceMatrix(inst)
  const t = target.getTransform().multiply(new DOMMatrix([m[0], m[1], m[2], m[3], m[4], m[5]]))
  const xs: number[] = []
  const ys: number[] = []
  for (const [lx, ly] of [
    [local[0] - pad, local[1] - pad],
    [local[2] + pad, local[1] - pad],
    [local[0] - pad, local[3] + pad],
    [local[2] + pad, local[3] + pad]
  ]) {
    xs.push(t.a * lx + t.c * ly + t.e)
    ys.push(t.b * lx + t.d * ly + t.f)
  }
  const x0 = Math.max(0, Math.floor(Math.min(...xs)))
  const y0 = Math.max(0, Math.floor(Math.min(...ys)))
  const x1 = Math.min(target.canvas.width, Math.ceil(Math.max(...xs)))
  const y1 = Math.min(target.canvas.height, Math.ceil(Math.max(...ys)))
  if (x1 <= x0 || y1 <= y0 || typeof document === 'undefined') return
  const w = x1 - x0
  const h = y1 - y0
  const pair = (instScratch[depth] = instScratch[depth] ?? [document.createElement('canvas'), document.createElement('canvas')])
  for (const c of pair) {
    if (c.width < w || c.height < h) {
      c.width = Math.max(c.width, w)
      c.height = Math.max(c.height, h)
    }
    const g = c.getContext('2d')
    g?.setTransform(1, 0, 0, 1, 0, 0)
    g?.clearRect(0, 0, w, h)
  }
  const fg = pair[0].getContext('2d')
  const lg = pair[1].getContext('2d')
  if (!fg || !lg) return
  for (const g of [fg, lg]) g.setTransform(t.a, t.b, t.c, t.d, t.e - x0, t.f - y0)
  const members=tint?variant.items.map(it=>it.t==='f'||it.t==='s'?{...it,c:tint}:it):variant.items
  drawItems(doc, { fill: fg, line: lg }, members, tick, boil, depth + 1)
  target.save()
  target.setTransform(1, 0, 0, 1, 0, 0)
  target.drawImage(pair[0], 0, 0, w, h, x0, y0, w, h)
  target.drawImage(pair[1], 0, 0, w, h, x0, y0, w, h)
  target.restore()
}

export type AnimCameraState = { x: number; y: number; zoom: number; rot: number }

/** 第 tick 拍的镜头（关键帧之间插值；推拉按对数插值，速度均匀） */
export function animCameraAt(doc: AnimDoc, tick: number): AnimCameraState {
  const keys: AnimCameraKey[] = doc.camera
  const base = { x: doc.width / 2, y: doc.height / 2, zoom: 1, rot: 0 }
  if (!keys.length) return base
  const at = (k: AnimCameraKey): AnimCameraState => ({ x: k.x, y: k.y, zoom: k.zoom, rot: k.rot ?? 0 })
  if (tick <= keys[0].tick) return at(keys[0])
  const last = keys[keys.length - 1]
  if (tick >= last.tick) return at(last)
  let i = 0
  while (i < keys.length - 2 && keys[i + 1].tick <= tick) i += 1
  const a = keys[i]
  const b = keys[i + 1]
  let u = (tick - a.tick) / Math.max(1, b.tick - a.tick)
  if (a.ease === 'hold') u = 0
  else if (a.ease !== 'linear') u = u * u * (3 - 2 * u)
  const lz = Math.log(Math.max(0.05, a.zoom)) + (Math.log(Math.max(0.05, b.zoom)) - Math.log(Math.max(0.05, a.zoom))) * u
  return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, zoom: Math.exp(lz), rot: (a.rot ?? 0) + ((b.rot ?? 0) - (a.rot ?? 0)) * u }
}

/** 镜头矩阵：内容坐标 → 画面坐标（画面中心对准 cam.x/cam.y，再缩放、旋转） */
function cameraMatrix(doc: AnimDoc, cam: AnimCameraState): [number, number, number, number, number, number] {
  const r = (-cam.rot * Math.PI) / 180
  const cos = Math.cos(r) * cam.zoom
  const sin = Math.sin(r) * cam.zoom
  return [cos, sin, -sin, cos, doc.width / 2 - (cos * cam.x - sin * cam.y), doc.height / 2 - (sin * cam.x + cos * cam.y)]
}

export type AnimPaintOpts = {
  timeline?:{layer:AnimLayer;items:AnimPaintItem[];tick:number}[]
  cameraPose?:AnimCameraState
  boilAmount?:number
  boilTick?:number
  paper?:ObjectChange
  /** 第几拍（决定表演轨变体、活线种子、镜头）。不传 = 这张画的第一拍 */
  tick?: number
  /** 只画这些层（截某一层 / 填色参考） */
  layerIds?: string[]
  /** 连隐藏的层也画 */
  includeHidden?: boolean
  /** 不铺背景色 */
  noBg?: boolean
  /** 套镜头（成片 = true；编辑窗口默认 false） */
  camera?: boolean
  /** 活线（成片 = true；编辑窗口默认 false） */
  boil?: boolean
  /** 用这些内容替换某层（编辑中：选区挪动的实时预览） */
  override?: { layerId: string; items: AnimItem[] }
}

let scratchA: HTMLCanvasElement | null = null
let scratchB: HTMLCanvasElement | null = null

function scratch(w: number, h: number): [HTMLCanvasElement, HTMLCanvasElement] {
  scratchA = scratchA ?? document.createElement('canvas')
  scratchB = scratchB ?? document.createElement('canvas')
  for (const c of [scratchA, scratchB]) {
    if (c.width !== w || c.height !== h) {
      c.width = w
      c.height = h
    } else {
      const g = c.getContext('2d')
      g?.setTransform(1, 0, 0, 1, 0, 0)
      g?.clearRect(0, 0, w, h)
    }
  }
  return [scratchA, scratchB]
}

function layerItems(doc: AnimDoc, frameIndex: number, layer: AnimLayer, opts: AnimPaintOpts): AnimItem[] {
  if (opts.override && opts.override.layerId === layer.id) return opts.override.items
  if (layer.shared) return layer.items
  return doc.frames[frameIndex]?.cels[layer.id] ?? []
}

/**
 * 把第 frameIndex 张画画到 ctx 上。ctx 的**当前变换**把文档坐标映射到画布像素（调用方先缩放 / 平移好），
 * 离屏层按画布像素分辨率画，放大不糊；只画画面范围内（画外的内容被裁掉）。
 */
export function paintAnimFrame(ctx: CanvasRenderingContext2D, doc: AnimDoc, frameIndex: number, opts: AnimPaintOpts = {}): void {
  if (!doc.frames[frameIndex]) return
  const tick = opts.tick ?? animFrameStarts(doc)[frameIndex]
  const m = ctx.getTransform()
  const W = doc.width
  const H = doc.height
  const xs = [0, W, 0, W].map((x, i) => m.a * x + m.c * (i < 2 ? 0 : H) + m.e)
  const ys = [0, W, 0, W].map((x, i) => m.b * x + m.d * (i < 2 ? 0 : H) + m.f)
  const bx0 = Math.max(0, Math.floor(Math.min(...xs)))
  const by0 = Math.max(0, Math.floor(Math.min(...ys)))
  const bx1 = Math.min(ctx.canvas.width, Math.ceil(Math.max(...xs)))
  const by1 = Math.min(ctx.canvas.height, Math.ceil(Math.max(...ys)))
  if (bx1 <= bx0 || by1 <= by0) return
  const cam = opts.cameraPose ? cameraMatrix(doc,opts.cameraPose) : opts.camera ? cameraMatrix(doc, animCameraAt(doc, tick)) : null
  const boil: [number, number] | undefined =
    opts.boil && doc.boil.amp > 0 ? [doc.boil.amp*(opts.boilAmount??1), Math.floor(((opts.boilTick??tick) / Math.max(1, doc.fps)) * doc.boil.fps) % 3] : undefined
  const only = opts.layerIds ? new Set(opts.layerIds) : null
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, W, H)
  ctx.clip()
  if (doc.bg && !opts.noBg) {
    ctx.save()
    const paper=opts.paper
    if(paper&&(paper.x||paper.y||paper.angle||paper.size!=null)){
      ctx.translate(W*(.5+(paper.x??0)),H*(.5+(paper.y??0)))
      ctx.rotate((paper.angle??0)*Math.PI/180)
      ctx.scale(paper.size??1,paper.size??1)
      ctx.translate(-W/2,-H/2)
    }
    ctx.globalAlpha*=paper?.alpha??1
    ctx.fillStyle = paper?.tint??doc.bg
    ctx.fillRect(0, 0, W, H)
    ctx.restore()
  }
  for (let i=0;i<(opts.timeline??doc.layers).length;i++) {
    const timed=opts.timeline?.[i]
    const layer=timed?.layer??doc.layers[i]
    if (only && !only.has(layer.id)) continue
    if (!layer.visible && !opts.includeHidden) continue
    const items = timed?.items??layerItems(doc, frameIndex, layer, opts)
    if (!items.length) continue
    // 只有线稿、不透明的层直接画（平涂 / 橡皮 / 部件 / 半透明层才要离屏合成）
    if (layer.opacity >= 0.999 && items.every((item) => item.t === 's')) {
      ctx.save()
      if (cam) ctx.transform(cam[0], cam[1], cam[2], cam[3], cam[4], cam[5])
      drawItems(doc, { fill: ctx, line: ctx }, items, timed?.tick??tick, boil, 0)
      ctx.restore()
      continue
    }
    const bw = bx1 - bx0
    const bh = by1 - by0
    const [fc, lc] = scratch(bw, bh)
    const fg = fc.getContext('2d')
    const lg = lc.getContext('2d')
    if (!fg || !lg) continue
    for (const g of [fg, lg]) {
      g.setTransform(m.a, m.b, m.c, m.d, m.e - bx0, m.f - by0)
      if (cam) g.transform(cam[0], cam[1], cam[2], cam[3], cam[4], cam[5])
    }
    drawItems(doc, { fill: fg, line: lg }, items, timed?.tick??tick, boil, 0)
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha *= layer.opacity
    ctx.drawImage(fc, bx0, by0)
    ctx.drawImage(lc, bx0, by0)
    ctx.restore()
  }
  ctx.restore()
}

/** 画成一张新画布（w×h 像素，整幅画面缩放进去） */
export function renderAnimFrame(doc: AnimDoc, frameIndex: number, w: number, h: number, opts: AnimPaintOpts = {}): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(w))
  canvas.height = Math.max(1, Math.round(h))
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas
  ctx.setTransform(canvas.width / doc.width, 0, 0, canvas.height / doc.height, 0, 0)
  paintAnimFrame(ctx, doc, frameIndex, opts)
  return canvas
}
