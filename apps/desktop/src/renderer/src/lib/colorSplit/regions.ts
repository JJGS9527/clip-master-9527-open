/**
 * 色彩分割卡点的「看图」：在一张图上找出适合单独留色的区域（窗户、门、花、伞、招牌、果子…），
 * 编号画在一张缩略图上给模型挑；挑中的拟合成矩形 / 椭圆 / 多边形，写进 fx-color-split 的遮罩参数。
 *
 * 全部在本地确定性地算（同一张图每次结果一样），不靠模型凭感觉画框：
 * 1. 缩到长边 480 → Lab → 轻微高斯模糊；
 * 2. Felzenszwalb 图分割（8 邻域）得到几百块超像素；
 * 3. 选择性搜索（selective search）式层次合并：按颜色直方图 / 大小 / 填充度两两合并，合并过程中出现过的每一块都是候选；
 * 4. 候选打分：色彩鲜艳度 + 边界对比 + 大小 + 紧凑度 + 颜色稀有度 − 贴边惩罚；层级里互相包含、大小差不多的只留一个；
 * 5. 重复出现的相似小块（一排窗户、一盘果子）聚成一组：一拍里一起亮；
 * 6. 每个候选拟合形状：填充度高 → 矩形；像椭圆 → 椭圆；否则轮廓追踪 + 道格拉斯-普克化简成多边形（外扩 1 像素）；
 * 7. 几何分割（参考片茶园 / 小船 / 光束那几张）：梯度霍夫变换找画面里最明显的那条直线（茶垄、道路、光束、地平线，strongestLine），
 *    沿这条线切成两半，各是一个候选（kind=split）；画面里没有像样的线，才按结构张量求的主方向过画面中心切；
 *    颜色区域不够两组时用它补，不再补居中的椭圆；
 * 8. 推荐 2–4 组遮罩（从小到大，颜色 / 位置错开）；最后一拍的整张原色由效果自己做。
 * 9. 修边（refineColorSplitShapes，算法在 refine.ts）：480 上的轮廓偏粗、还外扩了一圈，落地前在接近原图分辨率（长边 2880）的裁块上
 *    把边贴到物体真实的边；拟合成矩形 / 椭圆的区域从它原本的轮廓起步。分析时顺手把推荐的那几组修好放进缓存（原图已经解码了）。
 *
 * 坐标一律是源画面归一化（0..1），和 fx-color-split 的遮罩同一口径。
 */
import type { ColorSplitShape } from '@kb/preview-engine'
import type { AgentImagePart } from '../../../../shared/agentChat'
import { yieldToUi } from '../uiYield'
import { refinePolygon } from './refine'

/** 分析用的长边（像素）：窗户这种小块在 480 上还有十几像素，分割一张 30ms 量级 */
const ANALYSIS_LONG = 480
/** 给模型看的拼图长边 */
const SHEET_LONG = 768
const MAX_REGIONS = 12
const MAX_GROUPS = 2
/** 候选面积范围（占整张图）：太小看不出来，太大就不是「局部留色」了 */
const MIN_AREA = 0.003
const MAX_AREA = 0.45

export type RegionCandidate = {
  /** 编号（拼图上标的数字，从 1 起） */
  no: number
  /**
   * region = 一块；group = 几块相似的小块（逐个点亮 / 一拍里一起亮）；
   * split = 沿画面主方向的斜线切开的一半（几何遮罩）；fallback = 没找到合适区域时补的居中形状
   */
  kind: 'region' | 'group' | 'split' | 'fallback'
  /** 形状（源画面归一化）：一块一个，组里几块几个 */
  shapes: ColorSplitShape[]
  /** 外接框（0..1） */
  box: [number, number, number, number]
  /** 面积占整张图的比例 */
  area: number
  /** 主色（中文颜色名）和色值 */
  color: string
  hex: string
  /** 形状说明（矩形 / 椭圆 / 多边形 / 6 个矩形） */
  shape: string
  score: number
  count?: number
  /** split：分割线在画面里的两个端点（0..1），拼图上画这条线 */
  line?: [number, number, number, number]
  /** split：这一半的重心（0..1），拼图上编号标在这 */
  at?: [number, number]
  /** sam = 智能抠像找到的完整物体（不是颜色拼出来的） */
  by?: 'sam'
  /** by=sam：每个形状是在哪个点上问出来的（归一化，和 shapes 一一对应）；落地时在原图上按这个点重新切一遍，边更准 */
  seeds?: Array<[number, number]>
  /** 自检用（analyzePixels debug:true）：打分的几项 */
  dbg?: Record<string, number>
}

export type ColorSplitAnalysis = {
  path: string
  width: number
  height: number
  candidates: RegionCandidate[]
  /** 推荐的几组遮罩（候选编号；一组里几个编号 = 一起亮），按从小到大排 */
  suggested: number[][]
  /** 斜切线的方向（度，画面像素空间，0 = 水平，正 = 往右下斜）；coherence = 画面主方向有多明显（0..1） */
  lineAngle: number
  coherence: number
  /** 斜切线是画面里真的一条线（地平线、路边…）；false = 过画面中心沿主方向切 */
  lineReal: boolean
  /** 编号拼图（看图挑区域用） */
  sheet: AgentImagePart | null
  ms: number
  /** 问过智能抠像：它找到的物体里用上了几个、问它花了多久（没问过 = 没有这两项） */
  objects?: number
  samMs?: number
}

// ── 颜色 ──────────────────────────────────────────────────────────────

const LIN = new Float32Array(256)
for (let i = 0; i < 256; i += 1) {
  const c = i / 255
  LIN[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
}
const labF = (t: number): number => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)

function toLab(rgba: Uint8ClampedArray, N: number): { L: Float32Array; A: Float32Array; B: Float32Array } {
  const L = new Float32Array(N)
  const A = new Float32Array(N)
  const B = new Float32Array(N)
  for (let i = 0; i < N; i += 1) {
    const r = LIN[rgba[i * 4]]
    const g = LIN[rgba[i * 4 + 1]]
    const b = LIN[rgba[i * 4 + 2]]
    const fx = labF((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047)
    const fy = labF(0.2126 * r + 0.7152 * g + 0.0722 * b)
    const fz = labF((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883)
    L[i] = 116 * fy - 16
    A[i] = 500 * (fx - fy)
    B[i] = 200 * (fy - fz)
  }
  return { L, A, B }
}

function labToHex(L: number, a: number, b: number): string {
  const fy = (L + 16) / 116
  const fx = fy + a / 500
  const fz = fy - b / 200
  const inv = (t: number): number => (t * t * t > 0.008856 ? t * t * t : (t - 16 / 116) / 7.787)
  const X = inv(fx) * 0.95047
  const Y = inv(fy)
  const Z = inv(fz) * 1.08883
  const lin = [3.2406 * X - 1.5372 * Y - 0.4986 * Z, -0.9689 * X + 1.8758 * Y + 0.0415 * Z, 0.0557 * X - 0.204 * Y + 1.057 * Z]
  return `#${lin
    .map((c) => {
      const v = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(Math.max(0, c), 1 / 2.4) - 0.055
      return Math.round(Math.min(1, Math.max(0, v)) * 255)
        .toString(16)
        .padStart(2, '0')
    })
    .join('')}`
}

/** Lab 平均色 → 中文颜色名（给模型读的，粗分就够） */
function colorName(L: number, a: number, b: number): string {
  const C = Math.hypot(a, b)
  if (C < 9) return L < 22 ? '黑' : L > 78 ? '白' : '灰'
  const h = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360
  if (h < 30 || h >= 345) return L >= 65 ? '粉' : '红'
  if (h < 55) return L < 40 ? '棕' : '红'
  if (h < 85) return L < 55 ? '棕' : '橙'
  if (h < 115) return L < 60 ? '棕' : '黄'
  if (h < 170) return '绿'
  if (h < 240) return '青'
  if (h < 315) return '蓝'
  return '紫'
}

// ── 预处理 ────────────────────────────────────────────────────────────

/** σ≈0.8 的 5 点高斯（可分离），边界按就近取 */
const GK = [0.0219, 0.2285, 0.4992, 0.2285, 0.0219]

function blur(src: Float32Array, W: number, H: number): Float32Array {
  const tmp = new Float32Array(W * H)
  const out = new Float32Array(W * H)
  for (let y = 0; y < H; y += 1) {
    const row = y * W
    for (let x = 0; x < W; x += 1) {
      let s = 0
      for (let k = -2; k <= 2; k += 1) s += GK[k + 2] * src[row + Math.min(W - 1, Math.max(0, x + k))]
      tmp[row + x] = s
    }
  }
  for (let y = 0; y < H; y += 1)
    for (let x = 0; x < W; x += 1) {
      let s = 0
      for (let k = -2; k <= 2; k += 1) s += GK[k + 2] * tmp[Math.min(H - 1, Math.max(0, y + k)) * W + x]
      out[y * W + x] = s
    }
  return out
}

/**
 * 照片里的线有多强：三个通道 Sobel 的合成模长 ÷ 4（一道 ΔE 的硬台阶 ≈ ΔE；渐变的光影每像素只有一两个 ΔE）。
 * 层次合并和打分都按它看「两块之间隔着的是一道真的边，还是同一个东西上的明暗」。
 */
function edgeMap(L: Float32Array, A: Float32Array, B: Float32Array, W: number, H: number): Float32Array {
  const G = new Float32Array(W * H)
  for (let y = 0; y < H; y += 1) {
    const ym = Math.max(0, y - 1) * W
    const y0 = y * W
    const yp = Math.min(H - 1, y + 1) * W
    for (let x = 0; x < W; x += 1) {
      const xm = Math.max(0, x - 1)
      const xp = Math.min(W - 1, x + 1)
      let s = 0
      for (const C of [L, A, B]) {
        const gx = C[ym + xp] + 2 * C[y0 + xp] + C[yp + xp] - C[ym + xm] - 2 * C[y0 + xm] - C[yp + xm]
        const gy = C[yp + xm] + 2 * C[yp + x] + C[yp + xp] - C[ym + xm] - 2 * C[ym + x] - C[ym + xp]
        s += gx * gx + gy * gy
      }
      G[y0 + x] = Math.sqrt(s) / 4
    }
  }
  return G
}

// ── Felzenszwalb 图分割 ───────────────────────────────────────────────

function segment(L: Float32Array, A: Float32Array, B: Float32Array, W: number, H: number, k: number, minSize: number): { seg: Int32Array; R: number } {
  const N = W * H
  const maxE = (W - 1) * H + W * (H - 1) + 2 * (W - 1) * (H - 1)
  const ea = new Int32Array(maxE)
  const eb = new Int32Array(maxE)
  const ew = new Float32Array(maxE)
  let E = 0
  const add = (p: number, q: number): void => {
    const dl = L[p] - L[q]
    const da = A[p] - A[q]
    const db = B[p] - B[q]
    ea[E] = p
    eb[E] = q
    ew[E] = Math.sqrt(dl * dl + da * da + db * db)
    E += 1
  }
  for (let y = 0; y < H; y += 1)
    for (let x = 0; x < W; x += 1) {
      const p = y * W + x
      if (x + 1 < W) add(p, p + 1)
      if (y + 1 < H) {
        add(p, p + W)
        if (x + 1 < W) add(p, p + W + 1)
        if (x > 0) add(p, p + W - 1)
      }
    }
  // 计数排序（1/16 ΔE 一档，128 以上并一档）：算法只要求按权重从小到大
  const BINS = 2048
  const SCALE = 16
  const count = new Int32Array(BINS + 1)
  const bin = new Uint16Array(E)
  for (let e = 0; e < E; e += 1) {
    const b = Math.min(BINS - 1, (ew[e] * SCALE) | 0)
    bin[e] = b
    count[b + 1] += 1
  }
  for (let b = 0; b < BINS; b += 1) count[b + 1] += count[b]
  const order = new Int32Array(E)
  for (let e = 0; e < E; e += 1) {
    order[count[bin[e]]] = e
    count[bin[e]] += 1
  }
  const parent = new Int32Array(N)
  const size = new Int32Array(N).fill(1)
  const thr = new Float32Array(N).fill(k)
  for (let i = 0; i < N; i += 1) parent[i] = i
  const find = (x0: number): number => {
    let x = x0
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]]
      x = parent[x]
    }
    return x
  }
  for (let i = 0; i < E; i += 1) {
    const e = order[i]
    let a = find(ea[e])
    let b = find(eb[e])
    if (a === b) continue
    const w = ew[e]
    if (w <= thr[a] && w <= thr[b]) {
      if (size[a] < size[b]) {
        const t = a
        a = b
        b = t
      }
      parent[b] = a
      size[a] += size[b]
      thr[a] = w + k / size[a]
    }
  }
  // 太小的块并进权重最小的邻居
  for (let i = 0; i < E; i += 1) {
    const e = order[i]
    let a = find(ea[e])
    let b = find(eb[e])
    if (a === b || (size[a] >= minSize && size[b] >= minSize)) continue
    if (size[a] < size[b]) {
      const t = a
      a = b
      b = t
    }
    parent[b] = a
    size[a] += size[b]
  }
  const seg = new Int32Array(N)
  const map = new Int32Array(N).fill(-1)
  let R = 0
  for (let i = 0; i < N; i += 1) {
    const r = find(i)
    if (map[r] < 0) {
      map[r] = R
      R += 1
    }
    seg[i] = map[r]
  }
  return { seg, R }
}

// ── 层次合并（选择性搜索） ────────────────────────────────────────────

const HB = 25
const HD = HB * 3

class MaxHeap {
  private s: number[] = []
  private a: number[] = []
  private b: number[] = []
  get size(): number {
    return this.s.length
  }
  push(s: number, a: number, b: number): void {
    const { s: S, a: A, b: B } = this
    let i = S.length
    S.push(s)
    A.push(a)
    B.push(b)
    while (i > 0) {
      const p = (i - 1) >> 1
      if (S[p] >= S[i]) break
        ;[S[p], S[i]] = [S[i], S[p]]
        ;[A[p], A[i]] = [A[i], A[p]]
        ;[B[p], B[i]] = [B[i], B[p]]
      i = p
    }
  }
  pop(): [number, number, number] | null {
    const { s: S, a: A, b: B } = this
    if (!S.length) return null
    const top: [number, number, number] = [S[0], A[0], B[0]]
    const ls = S.pop() as number
    const la = A.pop() as number
    const lb = B.pop() as number
    if (S.length) {
      S[0] = ls
      A[0] = la
      B[0] = lb
      let i = 0
      for (; ;) {
        const l = i * 2 + 1
        const r = l + 1
        let m = i
        if (l < S.length && S[l] > S[m]) m = l
        if (r < S.length && S[r] > S[m]) m = r
        if (m === i) break
          ;[S[m], S[i]] = [S[i], S[m]]
          ;[A[m], A[i]] = [A[i], A[m]]
          ;[B[m], B[i]] = [B[i], B[m]]
        i = m
      }
    }
    return top
  }
}

type Tree = {
  W: number
  H: number
  N: number
  R: number
  seg: Int32Array
  count: number
  size: Float64Array
  sumL: Float64Array
  sumA: Float64Array
  sumB: Float64Array
  sumC: Float64Array
  minX: Int32Array
  minY: Int32Array
  maxX: Int32Array
  maxY: Int32Array
  border: Float64Array
  bndC: Float64Array
  bndW: Float64Array
  left: Int32Array
  right: Int32Array
  parent: Int32Array
  /**
   * 合并成这个节点的那一刀「缝」有多明显：左右两半共享边界上的平均色差（ΔE）。
   * 南瓜受光面和背光面之间是渐变（缝很软），车门和翼子板之间有一道深色的缝（缝很硬）——
   * 颜色一样时，靠它区分「同一个物体被光影切开了」和「两个挨着的同色部件」。叶子节点是 0。
   */
  seam: Float64Array
  /** 外边界上照片线的强度之和（edgeMap，取两边较大的）和其中「没有线」（< WEAK_EDGE）的像素对数 */
  bndE: Float64Array
  bndWeak: Float64Array
  /** 合并成这个节点的那条缝上照片线的平均强度（edgeMap 口径；叶子节点是 0） */
  seamE: Float64Array
  global: [number, number, number]
}

/** 边界上的线弱于这个（ΔE / 像素）算「没有线」：同一个东西上的明暗渐变 */
const WEAK_EDGE = 4.5
/** 层次合并里「两块之间的线」的口径：线的平均强度到这么大，就完全不因为线去合并 */
const EDGE_MERGE = 14
/** 层次合并里线的权重（颜色直方图那一项最多 1）：两块之间没有线，颜色差一些也先合 —— 一个苹果的红面和黄面 */
const EDGE_WEIGHT = 1.6

function buildTree(L: Float32Array, A: Float32Array, B: Float32Array, W: number, H: number, seg: Int32Array, R: number, G: Float32Array): Tree {
  const N = W * H
  const M = Math.max(1, 2 * R - 1)
  const size = new Float64Array(M)
  const sumL = new Float64Array(M)
  const sumA = new Float64Array(M)
  const sumB = new Float64Array(M)
  const sumC = new Float64Array(M)
  const minX = new Int32Array(M).fill(W)
  const minY = new Int32Array(M).fill(H)
  const maxX = new Int32Array(M).fill(-1)
  const maxY = new Int32Array(M).fill(-1)
  const border = new Float64Array(M)
  const bndC = new Float64Array(M)
  const bndW = new Float64Array(M)
  const left = new Int32Array(M).fill(-1)
  const right = new Int32Array(M).fill(-1)
  const parent = new Int32Array(M).fill(-1)
  const seam = new Float64Array(M)
  const bndE = new Float64Array(M)
  const bndWeak = new Float64Array(M)
  const seamE = new Float64Array(M)
  const hist = new Float32Array(M * HD)
  let gL = 0
  let gA = 0
  let gB = 0
  for (let y = 0; y < H; y += 1)
    for (let x = 0; x < W; x += 1) {
      const i = y * W + x
      const r = seg[i]
      const l = L[i]
      const a = A[i]
      const b = B[i]
      size[r] += 1
      sumL[r] += l
      sumA[r] += a
      sumB[r] += b
      sumC[r] += Math.hypot(a, b)
      gL += l
      gA += a
      gB += b
      if (x < minX[r]) minX[r] = x
      if (x > maxX[r]) maxX[r] = x
      if (y < minY[r]) minY[r] = y
      if (y > maxY[r]) maxY[r] = y
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) border[r] += 1
      const base = r * HD
      hist[base + Math.min(HB - 1, Math.max(0, Math.floor((l / 100) * HB)))] += 1
      hist[base + HB + Math.min(HB - 1, Math.max(0, Math.floor(((a + 80) / 160) * HB)))] += 1
      hist[base + HB * 2 + Math.min(HB - 1, Math.max(0, Math.floor(((b + 80) / 160) * HB)))] += 1
    }
  for (let r = 0; r < R; r += 1) {
    const inv = 1 / Math.max(1, size[r])
    for (let k = 0; k < HD; k += 1) hist[r * HD + k] *= inv
  }
  // 相邻关系：4 邻域上标签不同的像素对 = 边界；边界上的平均色差 = 对比；
  // 边界上照片线的强度（edgeMap）和没有线的像素对数 = 两块之间隔着的是不是一道真的边
  type Edge = [count: number, dE: number, line: number, weak: number]
  const nbr: Array<Map<number, Edge> | null> = Array.from({ length: M }, () => null)
  for (let r = 0; r < R; r += 1) nbr[r] = new Map()
  const touch = (p: number, q: number): void => {
    const rp = seg[p]
    const rq = seg[q]
    if (rp === rq) return
    const dl = L[p] - L[q]
    const da = A[p] - A[q]
    const db = B[p] - B[q]
    const w = Math.sqrt(dl * dl + da * da + db * db)
    const g = Math.max(G[p], G[q])
    const mp = nbr[rp] as Map<number, Edge>
    let e = mp.get(rq)
    if (!e) {
      e = [0, 0, 0, 0]
      mp.set(rq, e)
        ; (nbr[rq] as Map<number, Edge>).set(rp, e)
    }
    e[0] += 1
    e[1] += w
    e[2] += g
    if (g < WEAK_EDGE) e[3] += 1
  }
  for (let y = 0; y < H; y += 1)
    for (let x = 0; x < W; x += 1) {
      const i = y * W + x
      if (x + 1 < W) touch(i, i + 1)
      if (y + 1 < H) touch(i, i + W)
    }
  for (let r = 0; r < R; r += 1)
    for (const e of (nbr[r] as Map<number, Edge>).values()) {
      bndC[r] += e[0]
      bndW[r] += e[1]
      bndE[r] += e[2]
      bndWeak[r] += e[3]
    }
  /**
   * 合并的先后：颜色直方图像不像 + 小的先合 + 合起来紧凑 + 两块之间没有线。
   * 最后一项让合并沿着照片里的线走：一个苹果的红面和黄面之间是渐变（没有线），先合成一个苹果；
   * 两个挨着的红苹果之间有一道暗缝（线很强），颜色再像也要等到很后面才合。
   */
  const sim = (i: number, j: number, e: Edge): number => {
    let sc = 0
    const bi = i * HD
    const bj = j * HD
    for (let k = 0; k < HD; k += 1) sc += Math.min(hist[bi + k], hist[bj + k])
    const ss = 1 - (size[i] + size[j]) / N
    const bw = Math.max(maxX[i], maxX[j]) - Math.min(minX[i], minX[j]) + 1
    const bh = Math.max(maxY[i], maxY[j]) - Math.min(minY[i], minY[j]) + 1
    const sf = 1 - (bw * bh - size[i] - size[j]) / N
    const line = e[0] > 0 ? e[2] / e[0] : EDGE_MERGE
    return sc / 3 + ss + sf + EDGE_WEIGHT * (1 - clamp01(line / EDGE_MERGE))
  }
  const heap = new MaxHeap()
  for (let r = 0; r < R; r += 1) for (const [k, e] of nbr[r] as Map<number, Edge>) if (k > r) heap.push(sim(r, k, e), r, k)
  const alive = new Uint8Array(M)
  alive.fill(1, 0, R)
  let next = R
  while (heap.size && next < M) {
    const top = heap.pop()
    if (!top) break
    const [, i, j] = top
    if (!alive[i] || !alive[j]) continue
    const n = next
    next += 1
    size[n] = size[i] + size[j]
    sumL[n] = sumL[i] + sumL[j]
    sumA[n] = sumA[i] + sumA[j]
    sumB[n] = sumB[i] + sumB[j]
    sumC[n] = sumC[i] + sumC[j]
    minX[n] = Math.min(minX[i], minX[j])
    minY[n] = Math.min(minY[i], minY[j])
    maxX[n] = Math.max(maxX[i], maxX[j])
    maxY[n] = Math.max(maxY[i], maxY[j])
    border[n] = border[i] + border[j]
    left[n] = i
    right[n] = j
    parent[i] = n
    parent[j] = n
    const wi = size[i] / size[n]
    const wj = size[j] / size[n]
    for (let k = 0; k < HD; k += 1) hist[n * HD + k] = hist[i * HD + k] * wi + hist[j * HD + k] * wj
    const mi = nbr[i] as Map<number, Edge>
    const mj = nbr[j] as Map<number, Edge>
    const shared = mi.get(j)
    seam[n] = shared && shared[0] > 0 ? shared[1] / shared[0] : 0
    seamE[n] = shared && shared[0] > 0 ? shared[2] / shared[0] : 0
    const mn = new Map<number, Edge>()
    for (const [k, e] of mi) if (k !== j) mn.set(k, [e[0], e[1], e[2], e[3]])
    for (const [k, e] of mj) {
      if (k === i) continue
      const had = mn.get(k)
      if (had) {
        had[0] += e[0]
        had[1] += e[1]
        had[2] += e[2]
        had[3] += e[3]
      } else mn.set(k, [e[0], e[1], e[2], e[3]])
    }
    nbr[n] = mn
    nbr[i] = null
    nbr[j] = null
    alive[i] = 0
    alive[j] = 0
    alive[n] = 1
    for (const [k, e] of mn) {
      const mk = nbr[k] as Map<number, Edge>
      mk.delete(i)
      mk.delete(j)
      mk.set(n, e)
      bndC[n] += e[0]
      bndW[n] += e[1]
      bndE[n] += e[2]
      bndWeak[n] += e[3]
      heap.push(sim(n, k, e), n, k)
    }
  }
  return {
    W,
    H,
    N,
    R,
    seg,
    count: next,
    size,
    sumL,
    sumA,
    sumB,
    sumC,
    minX,
    minY,
    maxX,
    maxY,
    border,
    bndC,
    bndW,
    left,
    right,
    parent,
    seam,
    bndE,
    bndWeak,
    seamE,
    global: [gL / N, gA / N, gB / N]
  }
}

// ── 打分 ──────────────────────────────────────────────────────────────

type NodeInfo = {
  node: number
  area: number
  fill: number
  chroma: number
  contrast: number
  rarity: number
  borderFrac: number
  aspect: number
  lab: [number, number, number]
  /** 外边界（不算画面边）里没有线的比例：0 = 一圈都是清楚的边（一个完整的东西），大 = 和旁边是渐变连着的（某个东西的一块） */
  weakFrac: number
  /** 凸度（面积 / 凸包面积），只给分数靠前的算 */
  solidity?: number
  /** 平均厚度（2 × 面积 / 周长）占画面短边的比例：一道地平线、一条水边只有 1% 上下 */
  thick: number
  score: number
}

/** 算凸度的候选个数（按分数取前这么多） */
const SOLID_POOL = 160
/** 凸度低于 LOW 扣满 SOLID_PENALTY，高于 HIGH 不扣，中间线性。
 *  一束花、一棵树本来就不凸（0.6 上下），扣得太狠会只剩一个个小方块；月牙 / 星形的缝（0.5 上下）照样扣掉大半 */
const SOLID_LOW = 0.45
const SOLID_HIGH = 0.9
const SOLID_PENALTY = 1.3

/** 碰到画面边就另扣一笔（外边界里画面边占到 TOUCH_FULL 扣满）：被画面切掉一角的苹果不如画面里一个完整的苹果，
 *  天空、地面这种大片也靠它往后排；按比例的那一项（1.4 × 占比）对只碰一点边的块几乎不起作用 */
const TOUCH_PENALTY = 0.35
const TOUCH_FULL = 0.05

/** 很小的块（一块牌子、一个钟面）另扣一笔：最小面积扣满 SMALL_PENALTY，到 SMALL_FULL 不扣。
 *  只靠大小先验压不住它们：小块一圈都是清楚的边、又方又满，物体那几项分反而高 */
const SMALL_PENALTY = 0.4
const SMALL_FULL = 0.01

/** 太细的条（地平线、水边、晾衣绳）：厚度低于 LO 扣满 THIN_PENALTY，高于 HI 不扣 */
const THIN_LO = 0.012
const THIN_HI = 0.03
const THIN_PENALTY = 1.0

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v))

/** 大小的先验：5% 左右最好；更小的掉得快（一粒高光、一个钟面），更大的掉得慢（近景里的一顶帽子、一座塔） */
function sizePriorOf(area: number): number {
  const d = Math.log10(area) - Math.log10(0.05)
  const sigma = d < 0 ? 0.45 : 0.6
  return Math.exp(-(d * d) / (2 * sigma * sigma))
}

function infoOf(t: Tree, n: number): NodeInfo {
  const s = Math.max(1, t.size[n])
  const bw = t.maxX[n] - t.minX[n] + 1
  const bh = t.maxY[n] - t.minY[n] + 1
  const lab: [number, number, number] = [t.sumL[n] / s, t.sumA[n] / s, t.sumB[n] / s]
  const chroma = t.sumC[n] / s
  const contrast = t.bndC[n] > 0 ? t.bndW[n] / t.bndC[n] : 0
  const rarity = Math.hypot(lab[0] - t.global[0], lab[1] - t.global[1], lab[2] - t.global[2])
  const borderFrac = t.border[n] / Math.max(1, t.border[n] + t.bndC[n])
  const area = s / t.N
  const fill = s / Math.max(1, bw * bh)
  const weakFrac = t.bndC[n] > 0 ? t.bndWeak[n] / t.bndC[n] : 1
  const thick = (2 * s) / Math.max(1, t.bndC[n] + t.border[n]) / Math.min(t.W, t.H)
  const stats = { area, fill, chroma, contrast, rarity, borderFrac, weakFrac, thick }
  return { node: n, ...stats, aspect: bw / bh, lab, score: scoreOf(stats) }
}

type RegionStats = Pick<NodeInfo, 'area' | 'fill' | 'chroma' | 'contrast' | 'rarity' | 'borderFrac' | 'weakFrac' | 'thick'>

/** 一块区域的分（颜色分割的节点和智能抠像找到的物体同一个口径） */
function scoreOf(s: RegionStats): number {
  return (
    1.2 * clamp01(s.chroma / 45) +
    1.0 * clamp01(s.contrast / 22) +
    0.8 * sizePriorOf(s.area) +
    0.4 * s.fill +
    0.6 * clamp01(s.rarity / 40) -
    1.4 * s.borderFrac -
    TOUCH_PENALTY * clamp01(s.borderFrac / TOUCH_FULL) -
    SMALL_PENALTY * (1 - clamp01(Math.log(s.area / MIN_AREA) / Math.log(SMALL_FULL / MIN_AREA))) -
    WEAK_PENALTY * s.weakFrac -
    THIN_PENALTY * (1 - clamp01((s.thick - THIN_LO) / (THIN_HI - THIN_LO)))
  )
}

/** 凸度扣分（凸度低于 LOW 扣满，高于 HIGH 不扣） */
const solidityPenalty = (solidity: number): number => SOLID_PENALTY * (1 - clamp01((solidity - SOLID_LOW) / (SOLID_HIGH - SOLID_LOW)))

/** 外边界上没有线的比例扣多少分：一块的边一大半是渐变（苹果的亮面、南瓜的一瓣）就不是一个完整的东西 */
const WEAK_PENALTY = 1.6

// ── 物体完整度：减少「只分到物体的一部分」 ─────────────────────────────
//
// 之前只按颜色打分：南瓜的受光面又亮又艳、分数最高，背光面被当成另一块，于是只亮半个南瓜；
// 一整片同色的东西（车身、花丛）也常被高光 / 阴影切成几块，挑中的只是其中一块。
// 这里在层次合并树上看每一次合并：合并的两半「同一种颜色（只看色相和彩度，不看明暗）」而且
// 中间的缝很软（渐变的光影，不是一道清楚的边），那这两半就是同一个物体的两部分 ——
// 两半各自降分（PART），合起来的那个节点加分（WHOLE），挑区域时优先挑整个的。
// 缝很硬的同色相邻块（车门 / 翼子板、一扇扇窗）不合并：那是用户要的「一整块车窗、一整扇门」。

/** 节点标记：0 普通 / 1 某个物体被光影切开的局部 / 2 一个完整的物体 */
const PART = 1
const WHOLE = 2
/** 缝的平均色差（ΔE）低于这个算「软缝」：渐变的明暗，不是物体之间的边 */
const SOFT_SEAM = 10
/** 完整物体可以比普通区域大一些（近景里的一个大南瓜、一把伞） */
const MAX_OBJECT_AREA = 0.6
/** 按颜色拼起来的「一个物体」最大占多少（再大就是天空、地面那种大片） */
const MAX_FUSED_AREA = 0.3
/** 一个物体最多有这么多外边界贴着画面边。再多就是被画面切掉的半个苹果，或者天空、水面、桌面一角 */
const OBJECT_BORDER = 0.12
/** 一个物体的外边界里最多这么多是「没有线」的 */
const OBJECT_WEAK = 0.3
/** 物体加分按大小打折：小于 LO 不加，大于 HI 加满（一粒高光、一个钟面拼完整了也不是要留色的主体） */
const WHOLE_SIZE_LO = 0.004
const WHOLE_SIZE_HI = 0.02
const wholeWeight = (area: number): number =>
  clamp01((Math.log10(Math.max(1e-9, area)) - Math.log10(WHOLE_SIZE_LO)) / (Math.log10(WHOLE_SIZE_HI) - Math.log10(WHOLE_SIZE_LO)))

/** 同一种颜色：都偏灰就比明暗；都有颜色就比色相（≤ 20°）和彩度（差不到 2.2 倍） */
function sameFamily(a: [number, number, number], b: [number, number, number]): boolean {
  const ca = Math.hypot(a[1], a[2])
  const cb = Math.hypot(b[1], b[2])
  if (ca < 10 && cb < 10) return Math.abs(a[0] - b[0]) < 22
  if (ca < 10 || cb < 10) return false
  const ha = (Math.atan2(a[2], a[1]) * 180) / Math.PI
  const hb = (Math.atan2(b[2], b[1]) * 180) / Math.PI
  let dh = Math.abs(ha - hb) % 360
  if (dh > 180) dh = 360 - dh
  return dh <= 20 && Math.max(ca, cb) / Math.min(ca, cb) <= 2.2
}

/** 给每个节点标 PART / WHOLE，并按标记改分数（就地改 infos[n].score）。返回标记表 */
function scoreObjectness(t: Tree, infos: NodeInfo[]): Uint8Array {
  const mark = new Uint8Array(t.count)
  // 一个节点「由同一个物体的几块软缝拼起来」：它的两个孩子同色、缝软（叶子节点本身就是一块，也算）
  const fusedSoftly = (n: number): boolean =>
    n < t.R || (t.seam[n] < SOFT_SEAM && sameFamily(infos[t.left[n]].lab, infos[t.right[n]].lab))
  for (let n = 0; n < t.count; n += 1) {
    const p = t.parent[n]
    if (p < 0) continue
    const sibling = t.left[p] === n ? t.right[p] : t.left[p]
    if (sibling < 0) continue
    const whole = infos[p]
    // 父节点太大（大半张图）或者贴着画面边（天空、地面）就不当成「一个物体」。
    // 和下面给 WHOLE 的条件一致：局部只在它的整体会被加分、能被挑中时才降分，不然两头都落空（只剩更碎的小块）
    if (whole.area > MAX_FUSED_AREA || whole.borderFrac >= OBJECT_BORDER || whole.weakFrac > OBJECT_WEAK) continue
    if (t.seam[p] < SOFT_SEAM && sameFamily(infos[n].lab, infos[sibling].lab)) mark[n] = PART
  }
  for (let n = 0; n < t.count; n += 1) {
    if (mark[n] === PART) {
      // 越是「一小块」越不该单独亮
      const p = t.parent[n]
      const share = p >= 0 ? infos[n].area / Math.max(1e-9, infos[p].area) : 1
      infos[n].score -= 0.35 + 0.4 * (1 - share)
      continue
    }
    // 只给「画面里的一个东西」加分：贴着画面边的大片（天空、水面倒影、地面）合起来再完整也不是要留色的主体
    // 外边界三成以上没有线的（和旁边糊成一片，比如天空和楼之间）也不算
    const x = infos[n]
    if (n >= t.R && fusedSoftly(n) && x.borderFrac < OBJECT_BORDER && x.area <= MAX_FUSED_AREA && x.weakFrac <= OBJECT_WEAK) {
      mark[n] = WHOLE
      infos[n].score += 0.35 * wholeWeight(infos[n].area)
    }
  }
  return mark
}

// ── 物体完整度（二）：按形状和线补全 ───────────────────────────────────
//
// 光看颜色补不全：一个苹果红的一面和黄的一面颜色差得远（不是「同一种颜色」），中间的过渡在 480 上也算一条线，
// 于是黄的那片月牙单独成了一块、分数还最高。可是看形状和线就清楚了：
// 月牙并上旁边那片（层次合并树上的兄弟），合起来是一个鼓鼓的圆（凸度明显变高），
// 而且两片之间那条缝比合起来那个圆的外轮廓弱得多（外轮廓是苹果和苹果之间的暗缝）——
// 那这片月牙就是一个苹果的一部分：它降分（PART），合起来那个苹果加分（WHOLE）。顺着树往上走，一直走到不满足为止。
// 两个挨着的苹果合起来不行：合起来是个「8」字，凸度变低；苹果和它旁边的暗缝合起来也不行：缝很硬。

/** 缝的线强度不超过合起来那块外轮廓的这么多倍，才算「里面的缝」 */
const INNER_SEAM_RATIO = 0.75
/** 合起来那块至少这么凸，才算「一个完整的东西」（帽子带帽檐、南瓜带蒂在 0.85 上下） */
const OBJECT_SOLIDITY = 0.82
/** 往上合一层凸度最多掉这么多：一顶帽子并上受光的那片会掉一点；两个苹果并成「8」字掉得多（另外还有缝的线挡着） */
const SOLIDITY_DROP = 0.06
/** 往上最多补几层；补出来的整体最多是这一块的几倍大 */
const COMPLETE_LEVELS = 4
const COMPLETE_GROW = 6
/** 补全后：局部扣分、整体加分 */
const PART_PENALTY = 0.9
const WHOLE_BONUS = 0.45

function completeObjects(
  t: Tree,
  infos: NodeInfo[],
  mark: Uint8Array,
  solid: (n: number) => number,
  inRange: (x: NodeInfo) => boolean
): void {
  const outerLine = (n: number): number => (t.bndC[n] > 0 ? t.bndE[n] / t.bndC[n] : 0)
  const seeds = infos.filter(inRange).sort((a, b) => b.score - a.score).slice(0, SOLID_POOL)
  const boosted = new Uint8Array(t.count)
  for (const c of seeds) {
    const n0 = c.node
    let best = -1
    let p = t.parent[n0]
    let below = n0
    for (let level = 0; level < COMPLETE_LEVELS && p >= 0; level += 1) {
      const whole = infos[p]
      if (whole.area > MAX_OBJECT_AREA || whole.area > COMPLETE_GROW * c.area || whole.borderFrac >= OBJECT_BORDER) break
      const inner = t.seamE[p] <= INNER_SEAM_RATIO * outerLine(p)
      const sp = solid(p)
      if (!inner || sp < OBJECT_SOLIDITY || sp < solid(below) - SOLIDITY_DROP) break
      best = p
      below = p
      p = t.parent[p]
    }
    if (best < 0) continue
    if (mark[n0] !== PART) {
      mark[n0] = PART
      c.score -= PART_PENALTY
    }
    if (!boosted[best]) {
      boosted[best] = 1
      if (mark[best] !== WHOLE) mark[best] = WHOLE
      infos[best].score += WHOLE_BONUS * wholeWeight(infos[best].area)
    }
  }
}

function isAncestor(t: Tree, a: number, b: number): boolean {
  let x = t.parent[b]
  while (x >= 0) {
    if (x === a) return true
    x = t.parent[x]
  }
  return false
}

function leavesOf(t: Tree, n: number, into: Uint8Array): void {
  const stack = [n]
  while (stack.length) {
    const x = stack.pop() as number
    if (x < t.R) into[x] = 1
    else {
      stack.push(t.left[x])
      stack.push(t.right[x])
    }
  }
}

// ── 形状拟合 ──────────────────────────────────────────────────────────

type Mask = { m: Uint8Array; w: number; h: number; ox: number; oy: number; count: number }

function maskOf(t: Tree, n: number): Mask {
  const leaf = new Uint8Array(t.R)
  leavesOf(t, n, leaf)
  const ox = t.minX[n]
  const oy = t.minY[n]
  const w = t.maxX[n] - ox + 1
  const h = t.maxY[n] - oy + 1
  const m = new Uint8Array(w * h)
  let count = 0
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1)
      if (leaf[t.seg[(oy + y) * t.W + ox + x]]) {
        m[y * w + x] = 1
        count += 1
      }
  return { m, w, h, ox, oy, count }
}

/** 凸度：面积 / 凸包面积（每行最左、最右两个像素的角点求凸包，单调链） */
function solidityOf(k: Mask): number {
  const xs: number[] = []
  const ys: number[] = []
  for (let y = 0; y < k.h; y += 1) {
    let a = -1
    let b = -1
    const row = y * k.w
    for (let x = 0; x < k.w; x += 1)
      if (k.m[row + x]) {
        if (a < 0) a = x
        b = x
      }
    if (a < 0) continue
    xs.push(a, b + 1, a, b + 1)
    ys.push(y, y, y + 1, y + 1)
  }
  const n = xs.length
  if (n < 3 || !k.count) return 0
  const idx = Array.from({ length: n }, (_, i) => i).sort((i, j) => xs[i] - xs[j] || ys[i] - ys[j])
  const cross = (o: number, a: number, b: number): number => (xs[a] - xs[o]) * (ys[b] - ys[o]) - (ys[a] - ys[o]) * (xs[b] - xs[o])
  const hull: number[] = []
  for (const i of idx) {
    while (hull.length >= 2 && cross(hull[hull.length - 2], hull[hull.length - 1], i) <= 0) hull.pop()
    hull.push(i)
  }
  const lower = hull.length
  for (let t = idx.length - 2; t >= 0; t -= 1) {
    const i = idx[t]
    while (hull.length > lower && cross(hull[hull.length - 2], hull[hull.length - 1], i) <= 0) hull.pop()
    hull.push(i)
  }
  hull.pop()
  let area = 0
  for (let t = 0; t < hull.length; t += 1) {
    const a = hull[t]
    const b = hull[(t + 1) % hull.length]
    area += xs[a] * ys[b] - xs[b] * ys[a]
  }
  area = Math.abs(area) / 2
  return area > 0 ? Math.min(1, k.count / area) : 0
}

/** 3×3 膨胀一圈，外面再垫一圈 0（轮廓追踪不用判界） */
function dilatePad(k: Mask): Mask {
  const w = k.w + 4
  const h = k.h + 4
  const m = new Uint8Array(w * h)
  let count = 0
  for (let y = 1; y < h - 1; y += 1)
    for (let x = 1; x < w - 1; x += 1) {
      let on = 0
      for (let dy = -1; dy <= 1 && !on; dy += 1)
        for (let dx = -1; dx <= 1; dx += 1) {
          const sx = x + dx - 2
          const sy = y + dy - 2
          if (sx >= 0 && sy >= 0 && sx < k.w && sy < k.h && k.m[sy * k.w + sx]) {
            on = 1
            break
          }
        }
      if (on) {
        m[y * w + x] = 1
        count += 1
      }
    }
  return { m, w, h, ox: k.ox - 2, oy: k.oy - 2, count }
}

/** 只留最大的那个 8 连通块 */
function largestComponent(k: Mask): Mask {
  const { w, h } = k
  const lab = new Int32Array(w * h).fill(-1)
  let best = -1
  let bestN = 0
  let id = 0
  const queue = new Int32Array(w * h)
  for (let s = 0; s < w * h; s += 1) {
    if (!k.m[s] || lab[s] >= 0) continue
    let head = 0
    let tail = 0
    queue[tail++] = s
    lab[s] = id
    let n = 0
    while (head < tail) {
      const p = queue[head++]
      n += 1
      const px = p % w
      const py = (p / w) | 0
      for (let dy = -1; dy <= 1; dy += 1)
        for (let dx = -1; dx <= 1; dx += 1) {
          const nx = px + dx
          const ny = py + dy
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
          const q = ny * w + nx
          if (k.m[q] && lab[q] < 0) {
            lab[q] = id
            queue[tail++] = q
          }
        }
    }
    if (n > bestN) {
      bestN = n
      best = id
    }
    id += 1
  }
  if (id <= 1) return k
  const m = new Uint8Array(w * h)
  for (let i = 0; i < w * h; i += 1) if (lab[i] === best) m[i] = 1
  return { ...k, m, count: bestN }
}

// Moore 邻域轮廓追踪（8 连通，屏幕上顺时针：西、西北、北、东北、东、东南、南、西南）
const DX = [-1, -1, 0, 1, 1, 1, 0, -1]
const DY = [0, -1, -1, -1, 0, 1, 1, 1]
const DIR_OF = new Int8Array(9).fill(-1)
for (let d = 0; d < 8; d += 1) DIR_OF[(DY[d] + 1) * 3 + DX[d] + 1] = d

function traceContour(k: Mask): number[] {
  const { m, w, h } = k
  let start = -1
  for (let i = 0; i < w * h; i += 1)
    if (m[i]) {
      start = i
      break
    }
  if (start < 0) return []
  const sx = start % w
  const sy = (start / w) | 0
  let cx = sx
  let cy = sy
  let back = 0
  const out: number[] = [sx, sy]
  let second = -1
  const limit = w * h * 4 + 16
  for (let guard = 0; guard < limit; guard += 1) {
    let nx = -1
    let ny = -1
    let nb = 0
    for (let s = 1; s <= 8; s += 1) {
      const d = (back + s) % 8
      const x = cx + DX[d]
      const y = cy + DY[d]
      if (x >= 0 && y >= 0 && x < w && y < h && m[y * w + x]) {
        const pd = (d + 7) % 8
        const bx = cx + DX[pd] - x
        const by = cy + DY[pd] - y
        nx = x
        ny = y
        nb = Math.max(0, DIR_OF[(by + 1) * 3 + bx + 1])
        break
      }
    }
    if (nx < 0) break
    const id = ny * w + nx
    if (second < 0) second = id
    else if (cx === sx && cy === sy && id === second) {
      out.length -= 2
      break
    }
    cx = nx
    cy = ny
    back = nb
    out.push(cx, cy)
  }
  return out
}

function rdp(pts: number[], from: number, to: number, eps: number, keep: Uint8Array): void {
  const ax = pts[from * 2]
  const ay = pts[from * 2 + 1]
  const bx = pts[to * 2]
  const by = pts[to * 2 + 1]
  const len = Math.hypot(bx - ax, by - ay) || 1
  let worst = -1
  let at = -1
  for (let i = from + 1; i < to; i += 1) {
    const d = Math.abs((bx - ax) * (ay - pts[i * 2 + 1]) - (ax - pts[i * 2]) * (by - ay)) / len
    if (d > worst) {
      worst = d
      at = i
    }
  }
  if (at >= 0 && worst > eps) {
    keep[at] = 1
    rdp(pts, from, at, eps, keep)
    rdp(pts, at, to, eps, keep)
  }
}

/** 闭合折线化简：从离起点最远的点切成两段各自 RDP */
function simplifyClosed(pts: number[], eps: number): number[] {
  const n = pts.length / 2
  if (n <= 4) return pts.slice()
  let far = 0
  let best = -1
  for (let i = 1; i < n; i += 1) {
    const d = Math.hypot(pts[i * 2] - pts[0], pts[i * 2 + 1] - pts[1])
    if (d > best) {
      best = d
      far = i
    }
  }
  const ring = [...pts, pts[0], pts[1]]
  const keep = new Uint8Array(n + 1)
  keep[0] = 1
  keep[far] = 1
  keep[n] = 1
  rdp(ring, 0, far, eps, keep)
  rdp(ring, far, n, eps, keep)
  const out: number[] = []
  for (let i = 0; i < n; i += 1) if (keep[i]) out.push(pts[i * 2], pts[i * 2 + 1])
  return out
}

const r4 = (v: number): number => Math.round(v * 10000) / 10000

type Fit = { shape: ColorSplitShape; kind: 'rect' | 'ellipse' | 'poly' }

/**
 * 拟合成矩形 / 椭圆的区域，原本的轮廓（多边形，归一化坐标）：修边从这条轮廓起步、贴到真实的边
 * （矩形 / 椭圆只是近似，花瓣、草垛、杯子拟合成椭圆会带进一圈背景）。按形状对象记，分析结果缓存多久它就活多久。
 */
const refineSeed = new WeakMap<ColorSplitShape, number[]>()

/** 外扩一圈后追轮廓，化简到 80 个点以内（归一化坐标）；太小追不出来就 null */
function contourPoly(k: Mask, W: number, H: number): number[] | null {
  const d = dilatePad(k)
  const ring = traceContour(d)
  let eps = 0.9
  let pts = simplifyClosed(ring, eps)
  while (pts.length / 2 > 80 && eps < 40) {
    eps *= 1.35
    pts = simplifyClosed(ring, eps)
  }
  if (pts.length < 6) return null
  const p: number[] = []
  for (let i = 0; i < pts.length; i += 2) p.push(r4((d.ox + pts[i] + 0.5) / W), r4((d.oy + pts[i + 1] + 0.5) / H))
  return p
}

/**
 * 一张软边遮罩（0–255，w×h，比如智能抠像给的）→ 一个多边形（归一化坐标）。
 * 只留最大的那一块；遮罩是空的或太碎就 null。给「按物体切」用：物体的轮廓由智能抠像给，这里只负责描成多边形。
 */
export function polygonFromAlpha(alpha: Uint8Array, w: number, h: number, threshold = 128): { shape: ColorSplitShape; area: number } | null {
  const m = new Uint8Array(w * h)
  let count = 0
  for (let i = 0; i < w * h; i += 1)
    if (alpha[i] >= threshold) {
      m[i] = 1
      count += 1
    }
  if (count < 16) return null
  const k = largestComponent({ m, w, h, ox: 0, oy: 0, count })
  const p = contourPoly(k, w, h)
  if (!p) return null
  return { shape: { t: 'poly', p }, area: k.count / (w * h) }
}

/** traced = true：直接描轮廓（智能抠像给的物体边本来就贴着东西，套成椭圆 / 矩形反而把背景带进来） */
function fitShape(k0: Mask, W: number, H: number, traced = false): Fit {
  const k = largestComponent(k0)
  const fill = k.count / Math.max(1, k.w * k.h)
  const nb = (x0: number, y0: number, x1: number, y1: number): [number, number, number, number] => [r4(x0 / W), r4(y0 / H), r4(x1 / W), r4(y1 / H)]
  const seeded = (fit: Fit): Fit => {
    const seed = contourPoly(k, W, H)
    if (seed) refineSeed.set(fit.shape, seed)
    return fit
  }
  if (traced) {
    const p = contourPoly(k, W, H)
    if (p) return { kind: 'poly', shape: { t: 'poly', p } }
  }
  // 外扩 1 像素：分割边界落在过渡像素上，留色区域宁可略大不要露出一圈灰边
  if (fill >= 0.86) return seeded({ kind: 'rect', shape: { t: 'rect', b: nb(k.ox - 1, k.oy - 1, k.ox + k.w + 1, k.oy + k.h + 1) } })
  // 椭圆：二阶矩 → 主轴；和区域的交并比够高就用椭圆
  let sx = 0
  let sy = 0
  for (let y = 0; y < k.h; y += 1)
    for (let x = 0; x < k.w; x += 1)
      if (k.m[y * k.w + x]) {
        sx += x
        sy += y
      }
  const mx = sx / Math.max(1, k.count)
  const my = sy / Math.max(1, k.count)
  let cxx = 0
  let cyy = 0
  let cxy = 0
  for (let y = 0; y < k.h; y += 1)
    for (let x = 0; x < k.w; x += 1)
      if (k.m[y * k.w + x]) {
        const dx = x - mx
        const dy = y - my
        cxx += dx * dx
        cyy += dy * dy
        cxy += dx * dy
      }
  cxx /= Math.max(1, k.count)
  cyy /= Math.max(1, k.count)
  cxy /= Math.max(1, k.count)
  const tr = (cxx + cyy) / 2
  const disc = Math.sqrt(Math.max(0, ((cxx - cyy) / 2) ** 2 + cxy * cxy))
  const ra = 2 * Math.sqrt(Math.max(0.25, tr + disc))
  const rb = 2 * Math.sqrt(Math.max(0.25, tr - disc))
  const th = 0.5 * Math.atan2(2 * cxy, cxx - cyy)
  const cos = Math.cos(th)
  const sin = Math.sin(th)
  const ex = Math.sqrt(ra * ra * cos * cos + rb * rb * sin * sin)
  const ey = Math.sqrt(ra * ra * sin * sin + rb * rb * cos * cos)
  const x0 = Math.floor(Math.min(0, mx - ex))
  const x1 = Math.ceil(Math.max(k.w - 1, mx + ex))
  const y0 = Math.floor(Math.min(0, my - ey))
  const y1 = Math.ceil(Math.max(k.h - 1, my + ey))
  let inter = 0
  let uni = 0
  for (let y = y0; y <= y1; y += 1)
    for (let x = x0; x <= x1; x += 1) {
      const dx = x - mx
      const dy = y - my
      const u = (dx * cos + dy * sin) / ra
      const v = (-dx * sin + dy * cos) / rb
      const inE = u * u + v * v <= 1
      const inM = x >= 0 && y >= 0 && x < k.w && y < k.h && k.m[y * k.w + x] === 1
      if (inE && inM) inter += 1
      if (inE || inM) uni += 1
    }
  if (uni > 0 && inter / uni >= 0.86) {
    const cx = k.ox + mx + 0.5
    const cy = k.oy + my + 0.5
    const deg = Math.round(((th * 180) / Math.PI) * 10) / 10
    const b = nb(cx - ra - 1, cy - rb - 1, cx + ra + 1, cy + rb + 1)
    return seeded({ kind: 'ellipse', shape: Math.abs(deg) > 0.5 ? { t: 'ellipse', b, a: deg } : { t: 'ellipse', b } })
  }
  // 多边形：外扩一圈后追轮廓，化简到 80 个点以内
  const p = contourPoly(k, W, H)
  if (!p) return { kind: 'rect', shape: { t: 'rect', b: nb(k.ox - 1, k.oy - 1, k.ox + k.w + 1, k.oy + k.h + 1) } }
  return { kind: 'poly', shape: { t: 'poly', p } }
}

const SHAPE_ZH: Record<Fit['kind'], string> = { rect: '矩形', ellipse: '椭圆', poly: '多边形' }

// ── 几何分割：画面主方向 ───────────────────────────────────────────────

/** 主方向不明显时用的斜线（往右上走，参考片里最常见的那种斜切） */
const DEFAULT_LINE_ANGLE = -28
/** 低于这个就当没有主方向（楼房这种横竖线一样多的） */
const MIN_COHERENCE = 0.1

/**
 * 结构张量求画面主方向：梯度外积在整张图上求和，主特征向量是梯度主方向，线（茶垄、道路、光束、地平线）和它垂直。
 * coherence = (λ1 − λ2) / (λ1 + λ2)：0 = 各个方向一样多，1 = 全是一个方向的线。
 */
export function dominantLine(L: Float32Array, W: number, H: number): { angle: number; coherence: number } {
  let jxx = 0
  let jyy = 0
  let jxy = 0
  for (let y = 1; y < H - 1; y += 1)
    for (let x = 1; x < W - 1; x += 1) {
      const i = y * W + x
      const gx = L[i + 1] - L[i - 1]
      const gy = L[i + W] - L[i - W]
      jxx += gx * gx
      jyy += gy * gy
      jxy += gx * gy
    }
  const tr = jxx + jyy
  if (tr <= 1e-6) return { angle: DEFAULT_LINE_ANGLE, coherence: 0 }
  const coherence = Math.sqrt((jxx - jyy) ** 2 + 4 * jxy * jxy) / tr
  const phi = 0.5 * Math.atan2(2 * jxy, jxx - jyy)
  let angle = (phi * 180) / Math.PI + 90
  while (angle > 90) angle -= 180
  while (angle <= -90) angle += 180
  return { angle: Math.round(angle * 10) / 10, coherence: Math.round(coherence * 1000) / 1000 }
}

/** 画面里一条真的线：方向（度，同 dominantLine 的口径）、线上一点（分析像素）、线上有边的比例 */
export type ImageLine = { angle: number; px: number; py: number; coverage: number }

/** 切开的两半，小的那半至少占整张这么多 */
const LINE_MIN_SIDE = 0.15
/** 线上至少这么大比例的长度是真的边（地平线、路边、茶垄、光束的边），才算一条线 */
const LINE_MIN_COVERAGE = 0.4

/** 凸多边形的面积（鞋带公式） */
function polyArea(poly: Array<[number, number]>): number {
  let s = 0
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    s += a[0] * b[1] - b[0] * a[1]
  }
  return Math.abs(s) / 2
}

/**
 * 画面里最明显的一条直线（梯度霍夫变换）：梯度够强的像素按自己的梯度方向（±2°）投票，
 * 票落在（线的方向 θ，线到画面中心的有向距离 ρ）上，票数 = 梯度模长（封顶，免得几个很硬的小边占满）。
 * 票最多的 40 条里，切开的两半都不小于 15%、沿线走一遍有 40% 以上的长度真的是边的才算，挑「有边的比例 × √票数」最高的。没有返回 null。
 */
export function strongestLine(L: Float32Array, W: number, H: number): ImageLine | null {
  const N = W * H
  const gx = new Float32Array(N)
  const gy = new Float32Array(N)
  const mag = new Float32Array(N)
  const sample: number[] = []
  for (let y = 1; y < H - 1; y += 1)
    for (let x = 1; x < W - 1; x += 1) {
      const i = y * W + x
      const a = L[i + 1] - L[i - 1]
      const b = L[i + W] - L[i - W]
      gx[i] = a
      gy[i] = b
      mag[i] = Math.hypot(a, b)
      if ((x & 3) === 0 && (y & 3) === 0) sample.push(mag[i])
    }
  if (!sample.length) return null
  sample.sort((a, b) => a - b)
  // 梯度最强的 15%（至少 4 个 L 单位：一道 ΔL ≈ 8 的台阶）
  const thr = Math.max(4, sample[Math.floor(sample.length * 0.85)])
  const T = 180
  const D = Math.ceil(Math.hypot(W, H) / 2) + 1
  const R = 2 * D + 1
  const acc = new Float32Array(T * R)
  const cx = W / 2
  const cy = H / 2
  for (let y = 1; y < H - 1; y += 1)
    for (let x = 1; x < W - 1; x += 1) {
      const i = y * W + x
      const m = mag[i]
      if (m < thr) continue
      const vote = Math.min(m, 40)
      // 法向角 φ（梯度方向）∈ [0, 180)：线的法向
      let phi = (Math.atan2(gy[i], gx[i]) * 180) / Math.PI
      if (phi < 0) phi += 180
      if (phi >= 180) phi -= 180
      const t0 = Math.round(phi)
      for (let dt = -2; dt <= 2; dt += 1) {
        let t = t0 + dt
        if (t < 0) t += T
        if (t >= T) t -= T
        const r = (t * Math.PI) / 180
        const rho = (x - cx) * Math.cos(r) + (y - cy) * Math.sin(r)
        acc[t * R + Math.round(rho) + D] += vote
      }
    }
  // ρ 方向 [1, 2, 1] 平滑：一条线的票落在相邻两格里
  const sm = new Float32Array(T * R)
  for (let t = 0; t < T; t += 1)
    for (let k = 1; k < R - 1; k += 1) {
      const o = t * R + k
      sm[o] = acc[o - 1] + 2 * acc[o] + acc[o + 1]
    }
  // 局部极大值（3×3），按票数从多到少
  const peaks: number[] = []
  for (let t = 0; t < T; t += 1)
    for (let k = 1; k < R - 1; k += 1) {
      const o = t * R + k
      const v = sm[o]
      if (v <= 0) continue
      let top = true
      for (let dt = -1; dt <= 1 && top; dt += 1) {
        const tt = (t + dt + T) % T
        for (let dk = -1; dk <= 1; dk += 1) {
          if (!dt && !dk) continue
          if (sm[tt * R + k + dk] > v) {
            top = false
            break
          }
        }
      }
      if (top) peaks.push(o)
    }
  peaks.sort((a, b) => sm[b] - sm[a])
  const rect: Array<[number, number]> = [
    [0, 0],
    [W, 0],
    [W, H],
    [0, H]
  ]
  const total = W * H
  const cosTol = Math.cos((12 * Math.PI) / 180)
  const top = peaks.length ? sm[peaks[0]] : 0
  // 前 40 个峰都量一遍，挑「线上有边的比例 × √票数」最高的：票最多的常常是一道很硬的短边（楼角），
  // 一整条地平线 / 水岸线票少一点、但整条都是边
  let best: ImageLine | null = null
  let bestScore = -1
  for (const o of peaks.slice(0, 40)) {
    const t = Math.floor(o / R)
    const rho = (o % R) - D
    const r = (t * Math.PI) / 180
    const nx = Math.cos(r)
    const ny = Math.sin(r)
    const px = cx + rho * nx
    const py = cy + rho * ny
    const side = polyArea(clipHalf(rect, nx, ny, px, py)) / total
    if (Math.min(side, 1 - side) < LINE_MIN_SIDE) continue
    // 沿线走一遍：每一步看线两边各 1 像素里有没有方向对得上的边
    const dx = -ny
    const dy = nx
    const seg = lineInRect(px, py, dx, dy, W, H)
    const x0 = seg[0] * W
    const y0 = seg[1] * H
    const len = Math.hypot(seg[2] * W - x0, seg[3] * H - y0)
    if (len < 8) continue
    let hit = 0
    let steps = 0
    for (let s = 0; s <= len; s += 1) {
      const sx = x0 + dx * s
      const sy = y0 + dy * s
      steps += 1
      for (let off = -1; off <= 1; off += 1) {
        const x = Math.round(sx + nx * off)
        const y = Math.round(sy + ny * off)
        if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue
        const i = y * W + x
        const m = mag[i]
        if (m < thr) continue
        if (Math.abs(gx[i] * nx + gy[i] * ny) / m >= cosTol) {
          hit += 1
          break
        }
      }
    }
    const coverage = hit / Math.max(1, steps)
    if (coverage < LINE_MIN_COVERAGE) continue
    const score = coverage * Math.sqrt(sm[o] / Math.max(1e-6, top))
    if (score <= bestScore) continue
    let angle = t + 90
    while (angle > 90) angle -= 180
    while (angle <= -90) angle += 180
    bestScore = score
    best = { angle, px, py, coverage: Math.round(coverage * 1000) / 1000 }
  }
  return best
}

/** 凸多边形被半平面 n·(p − c) ≥ 0 裁剪（Sutherland–Hodgman，一条边） */
function clipHalf(poly: Array<[number, number]>, nx: number, ny: number, cx: number, cy: number): Array<[number, number]> {
  const out: Array<[number, number]> = []
  const side = (p: [number, number]): number => nx * (p[0] - cx) + ny * (p[1] - cy)
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    const sa = side(a)
    const sb = side(b)
    if (sa >= 0) out.push(a)
    if ((sa >= 0) !== (sb >= 0)) {
      const t = sa / (sa - sb)
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
    }
  }
  return out
}

/** 过 (cx, cy)、方向 (dx, dy) 的直线在 [0,W]×[0,H] 里的那一段（Liang–Barsky） */
function lineInRect(cx: number, cy: number, dx: number, dy: number, W: number, H: number): [number, number, number, number] {
  let t0 = -Infinity
  let t1 = Infinity
  for (const [p, d, lo, hi] of [
    [cx, dx, 0, W],
    [cy, dy, 0, H]
  ] as Array<[number, number, number, number]>) {
    if (Math.abs(d) < 1e-9) continue
    const a = (lo - p) / d
    const b = (hi - p) / d
    t0 = Math.max(t0, Math.min(a, b))
    t1 = Math.min(t1, Math.max(a, b))
  }
  if (!Number.isFinite(t0) || !Number.isFinite(t1)) return [0, cy / H, 1, cy / H]
  return [(cx + dx * t0) / W, (cy + dy * t0) / H, (cx + dx * t1) / W, (cy + dy * t1) / H]
}

function sideZh(x: number, y: number): string {
  const h = x < 0.42 ? '左' : x > 0.58 ? '右' : ''
  const v = y < 0.42 ? '上' : y > 0.58 ? '下' : ''
  return `${h}${v}` || '中间'
}

// ── 主流程（纯像素，不碰 DOM） ─────────────────────────────────────────

export type PixelAnalysis = {
  candidates: RegionCandidate[]
  suggested: number[][]
  lineAngle: number
  coherence: number
  /** 斜切线是画面里真的一条线（strongestLine 找到的）；false = 过画面中心的主方向 / 默认斜线 */
  lineReal: boolean
  /** 智能抠像给的物体里用得上的有几个（没问 = 0） */
  objects: number
}

/**
 * 智能抠像找到的一个物体（分析图的像素坐标，裁到外接框；m 里 1 = 物体）。
 * 由 main/sam/samPropose.ts 给：撒一批点、每个点问一次 SAM，留下模型有把握、边界稳定的那些。
 */
export type ObjectMask = {
  ox: number
  oy: number
  w: number
  h: number
  m: Uint8Array
  /** 模型估的 IoU、稳定度（阈值挪一挪遮罩不变形） */
  iou: number
  stability: number
  /** 问出它的那个点（归一化） */
  point: [number, number]
}

/**
 * 颜色分析做完的那一步：拿 seeds 去问智能抠像（异步，在主进程），找到的物体交给 finish 和颜色区域一起排。
 * 没装智能抠像就直接 finish()。
 */
export type PixelStage = {
  /** 问智能抠像用的点（归一化，按优先级排）：颜色区域的中心在前、粗网格在后 */
  seeds: Array<[number, number]>
  finish: (objects?: ObjectMask[] | null) => PixelAnalysis
}

/** objectness=false：不做物体完整度；debug：候选带上打分的几项（都只给自检用） */
type AnalyzeOptions = { maxStates?: number; objectness?: boolean; debug?: boolean }

/** 一张图（RGBA，W×H，长边约 480）→ 候选区域 + 推荐的几组遮罩（objects = 智能抠像找到的物体，可以不给） */
export function analyzePixels(rgba: Uint8ClampedArray, W: number, H: number, opts: AnalyzeOptions & { objects?: ObjectMask[] | null } = {}): PixelAnalysis {
  return beginPixelAnalysis(rgba, W, H, opts).finish(opts.objects)
}

/** 第一步：纯颜色的分割、打分、找成组的小块，外加问智能抠像用的点 */
export function beginPixelAnalysis(rgba: Uint8ClampedArray, W: number, H: number, opts: AnalyzeOptions = {}): PixelStage {
  const N = W * H
  const lab = toLab(rgba, N)
  const L = blur(lab.L, W, H)
  const A = blur(lab.A, W, H)
  const B = blur(lab.B, W, H)
  const minSize = Math.max(40, Math.round(N * 0.0005))
  const { seg, R } = segment(L, A, B, W, H, 150, minSize)
  const G = edgeMap(L, A, B, W, H)
  const tree = buildTree(L, A, B, W, H, seg, R, G)
  const infos: NodeInfo[] = []
  for (let n = 0; n < tree.count; n += 1) infos.push(infoOf(tree, n))
  const parts = opts.objectness === false ? new Uint8Array(tree.count) : scoreObjectness(tree, infos)

  // 区域：大小合适的节点按分数取，层级里互相包含、大小差不多（> 0.6）的只留分高的；
  // 已经选了整个物体，就不再选它被光影切出来的局部（一个南瓜只亮整个，不亮半个）
  const inRange = (x: NodeInfo): boolean => x.area >= MIN_AREA && x.area <= (parts[x.node] === WHOLE ? MAX_OBJECT_AREA : MAX_AREA)
  const solid = (n: number): number => {
    const x = infos[n]
    if (x.solidity === undefined) x.solidity = solidityOf(maskOf(tree, n))
    return x.solidity
  }
  if (opts.objectness !== false) completeObjects(tree, infos, parts, solid, inRange)
  const pool = infos.filter(inRange).sort((a, b) => b.score - a.score)
  // 凸度：分数靠前的那些算一下凸包。一个苹果、一扇窗、一盏灯笼是鼓的（凸度 0.9 以上），
  // 苹果的亮面、两个苹果之间的缝、南瓜的一瓣是月牙 / 星形（0.3–0.7）：按凸度扣分再排一次
  for (const c of pool.slice(0, SOLID_POOL)) c.score -= solidityPenalty(solid(c.node))
  pool.sort((a, b) => b.score - a.score)

  // 组：重复出现的相似小块（窗户、格子、一盘果子）
  // 局部（PART）不参加：一盘果子要的是一个个完整的果子，不是每个果子的亮面
  const small = infos
    .filter(
      (x) =>
        parts[x.node] !== PART &&
        x.area >= 0.0005 &&
        x.area <= (parts[x.node] === WHOLE ? 0.05 : 0.03) &&
        x.fill >= 0.55 &&
        x.aspect >= 0.2 &&
        x.aspect <= 5 &&
        x.borderFrac < 0.3 &&
        x.contrast >= 6
    )
    .sort((a, b) => b.fill * clamp01(b.contrast / 20) - a.fill * clamp01(a.contrast / 20))
  const used = new Uint8Array(tree.R)
  const leaf = new Uint8Array(tree.R)
  const members: NodeInfo[] = []
  for (const c of small) {
    if (members.length >= 160) break
    leaf.fill(0)
    leavesOf(tree, c.node, leaf)
    let clash = false
    for (let r = 0; r < tree.R && !clash; r += 1) if (leaf[r] && used[r]) clash = true
    if (clash) continue
    for (let r = 0; r < tree.R; r += 1) if (leaf[r]) used[r] = 1
    members.push(c)
  }
  const up = members.map((_, i) => i)
  const findUp = (x0: number): number => {
    let x = x0
    while (up[x] !== x) {
      up[x] = up[up[x]]
      x = up[x]
    }
    return x
  }
  for (let i = 0; i < members.length; i += 1)
    for (let j = i + 1; j < members.length; j += 1) {
      const a = members[i]
      const b = members[j]
      const dE = Math.hypot(a.lab[0] - b.lab[0], a.lab[1] - b.lab[1], a.lab[2] - b.lab[2])
      const sr = Math.max(a.area, b.area) / Math.min(a.area, b.area)
      const ar = Math.max(a.aspect, b.aspect) / Math.min(a.aspect, b.aspect)
      if (dE <= 14 && sr <= 2.5 && ar <= 1.7 && Math.abs(a.fill - b.fill) <= 0.25) up[findUp(i)] = findUp(j)
    }
  const clusters = new Map<number, NodeInfo[]>()
  members.forEach((m, i) => {
    const r = findUp(i)
    const list = clusters.get(r) ?? []
    list.push(m)
    clusters.set(r, list)
  })
  const pixelGroups: GroupPick[] = [...clusters.values()]
    .filter((g) => g.length >= 3 && g.reduce((s, m) => s + m.area, 0) <= 0.4)
    .map((g) => ({ g: g.sort((a, b) => b.area - a.area).slice(0, 40), score: g.reduce((s, m) => s + m.score, 0) / g.length + 0.15 * Math.log2(g.length) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_GROUPS)
    .map(({ g, score }) => ({ score, sam: false, members: g.map((m) => ({ mask: maskOf(tree, m.node), lab: m.lab, area: m.area, seed: null })) }))

  const ctx: StageCtx = { W, H, L, A, B, G, tree, infos, parts, pool, pixelGroups }
  return { seeds: seedPoints(ctx), finish: (objects) => finishAnalysis(ctx, objects ?? [], opts) }
}

// ── 智能抠像找到的物体：和颜色区域同一个口径打分，一起排 ──────────────────
//
// 颜色分割再怎么调，一堆苹果里「一个苹果」、一面墙上「一扇窗」还是会被光影切碎或者连成一片：它只看颜色和边。
// SAM 认的是「东西」：在苹果上点一下，它给的就是这一整个苹果。所以撒一批点（颜色区域的中心 + 一张粗网格）问 SAM，
// 每个找到的物体按和颜色区域一样的几项打分（颜色、对比、大小、边清不清楚、凸不凸、贴不贴画面边），再加一笔「完整物体」的分，
// 和颜色区域放在一起挑：同一个东西只留一个（SAM 的整个苹果 vs 颜色分出来的半个苹果，留分高的，一般是整个的），
// 几个长得像的物体（一堆苹果、一排灯笼）凑成一组逐个点亮。

/** 智能抠像找到的物体另加的分（按模型的把握和大小打折）：完整的东西优先于颜色拼出来的块 */
const OBJECT_BONUS = 0.6
/** 加分按凸度打折：低于 LO 不加、高于 HI 加满（整个苹果 0.95 以上，苹果的半边 / 缝 0.75–0.84） */
const OBJECT_SOLID_LO = 0.8
const OBJECT_SOLID_HI = 0.92
/** 外边界里画面边占到这么多就不加分（碰一点边已经少加了） */
const OBJECT_BORDER_FULL = 0.04
/** 一个遮罩的最大连通块不到全部的这么多 = 碎成好几块（多半是「同一类东西」），不当成一个物体 */
const OBJECT_MIN_SOLID_PART = 0.6
/** 颜色区域的中心最多取几个、网格长边几个点、总共最多几个 */
const SEED_REGIONS = 16
const SEED_GROUP_MEMBERS = 6
const SEED_GRID = 8
const MAX_SEEDS = 96

type Piece = { mask: Mask; lab: [number, number, number]; area: number; seed: [number, number] | null }
type GroupPick = { members: Piece[]; score: number; sam: boolean }

type StageCtx = {
  W: number
  H: number
  L: Float32Array
  A: Float32Array
  B: Float32Array
  G: Float32Array
  tree: Tree
  infos: NodeInfo[]
  parts: Uint8Array
  pool: NodeInfo[]
  pixelGroups: GroupPick[]
}

type ObjectInfo = RegionStats & {
  k: Mask
  lab: [number, number, number]
  aspect: number
  solidity: number
  iou: number
  stability: number
  point: [number, number]
  score: number
}

/** 外接框收紧到真正有像素的范围 */
function tighten(k: Mask): Mask {
  let x0 = k.w
  let y0 = k.h
  let x1 = -1
  let y1 = -1
  for (let y = 0; y < k.h; y += 1)
    for (let x = 0; x < k.w; x += 1)
      if (k.m[y * k.w + x]) {
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
  if (x1 < 0) return { ...k, count: 0 }
  if (x0 === 0 && y0 === 0 && x1 === k.w - 1 && y1 === k.h - 1) return k
  const w = x1 - x0 + 1
  const h = y1 - y0 + 1
  const m = new Uint8Array(w * h)
  for (let y = 0; y < h; y += 1) m.set(k.m.subarray((y0 + y) * k.w + x0, (y0 + y) * k.w + x0 + w), y * w)
  return { m, w, h, ox: k.ox + x0, oy: k.oy + y0, count: k.count }
}

/** 两块（各自裁到外接框）重叠的像素数 */
function overlapOf(a: Mask, b: Mask): number {
  const x0 = Math.max(a.ox, b.ox)
  const y0 = Math.max(a.oy, b.oy)
  const x1 = Math.min(a.ox + a.w, b.ox + b.w)
  const y1 = Math.min(a.oy + a.h, b.oy + b.h)
  if (x0 >= x1 || y0 >= y1) return 0
  let n = 0
  for (let y = y0; y < y1; y += 1) {
    const ra = (y - a.oy) * a.w - a.ox
    const rb = (y - b.oy) * b.w - b.ox
    for (let x = x0; x < x1; x += 1) if (a.m[ra + x] && b.m[rb + x]) n += 1
  }
  return n
}

/** 一块里离重心最近的那个像素（凹的形状重心可能在外面）→ 归一化坐标 */
function interiorOf(k: Mask, W: number, H: number): [number, number] | null {
  let sx = 0
  let sy = 0
  let n = 0
  for (let y = 0; y < k.h; y += 1)
    for (let x = 0; x < k.w; x += 1)
      if (k.m[y * k.w + x]) {
        sx += x
        sy += y
        n += 1
      }
  if (!n) return null
  const cx = sx / n
  const cy = sy / n
  let best = -1
  let bestD = Infinity
  for (let y = 0; y < k.h; y += 1)
    for (let x = 0; x < k.w; x += 1) {
      if (!k.m[y * k.w + x]) continue
      const d = (x - cx) ** 2 + (y - cy) ** 2
      if (d < bestD) {
        bestD = d
        best = y * k.w + x
      }
    }
  return [(k.ox + (best % k.w) + 0.5) / W, (k.oy + ((best / k.w) | 0) + 0.5) / H]
}

/** 问智能抠像的点：分数靠前的颜色区域的中心、成组小块里的前几块（窗户这种小东西网格点不到）、再撒一张粗网格 */
function seedPoints(ctx: StageCtx): Array<[number, number]> {
  const { W, H, tree, pool, pixelGroups } = ctx
  const out: Array<[number, number]> = []
  const L0 = Math.max(W, H)
  const add = (p: [number, number] | null, minGap: number): void => {
    if (!p || out.length >= MAX_SEEDS) return
    if (out.some((q) => Math.hypot((q[0] - p[0]) * W, (q[1] - p[1]) * H) / L0 < minGap)) return
    out.push(p)
  }
  let regions = 0
  for (const c of pool) {
    if (regions >= SEED_REGIONS) break
    const before = out.length
    add(interiorOf(maskOf(tree, c.node), W, H), 0.04)
    if (out.length > before) regions += 1
  }
  for (const g of pixelGroups) for (const m of g.members.slice(0, SEED_GROUP_MEMBERS)) add(interiorOf(m.mask, W, H), 0.015)
  const aspect = W / H
  const cols = aspect >= 1 ? SEED_GRID : Math.max(2, Math.round(SEED_GRID * aspect))
  const rows = aspect >= 1 ? Math.max(2, Math.round(SEED_GRID / aspect)) : SEED_GRID
  for (let y = 0; y < rows; y += 1) for (let x = 0; x < cols; x += 1) add([(x + 0.5) / cols, (y + 0.5) / rows], 0.015)
  return out
}

/** 智能抠像的一个遮罩 → 和颜色区域同一套的几项 + 分；碎成几块 / 是空的 → null */
function objectInfoOf(o: ObjectMask, ctx: StageCtx): ObjectInfo | null {
  const { W, H, L, A, B, G, tree } = ctx
  if (!(o.w > 0 && o.h > 0 && o.m.length === o.w * o.h)) return null
  let total = 0
  for (let i = 0; i < o.m.length; i += 1) if (o.m[i]) total += 1
  if (!total) return null
  const k = tighten(largestComponent({ m: o.m, w: o.w, h: o.h, ox: o.ox, oy: o.oy, count: total }))
  if (k.count < OBJECT_MIN_SOLID_PART * total) return null
  const N = W * H
  const inside = (gx: number, gy: number): boolean => {
    const x = gx - k.ox
    const y = gy - k.oy
    return x >= 0 && y >= 0 && x < k.w && y < k.h && k.m[y * k.w + x] === 1
  }
  let sL = 0
  let sA = 0
  let sB = 0
  let sC = 0
  let border = 0
  let bnd = 0
  let bndW = 0
  let weak = 0
  for (let y = 0; y < k.h; y += 1)
    for (let x = 0; x < k.w; x += 1) {
      if (!k.m[y * k.w + x]) continue
      const gx = k.ox + x
      const gy = k.oy + y
      const i = gy * W + gx
      sL += L[i]
      sA += A[i]
      sB += B[i]
      sC += Math.hypot(A[i], B[i])
      if (gx === 0 || gy === 0 || gx === W - 1 || gy === H - 1) border += 1
      for (let d = 0; d < 4; d += 1) {
        const nx = gx + (d === 0 ? 1 : d === 1 ? -1 : 0)
        const ny = gy + (d === 2 ? 1 : d === 3 ? -1 : 0)
        if (nx < 0 || ny < 0 || nx >= W || ny >= H || inside(nx, ny)) continue
        const j = ny * W + nx
        bnd += 1
        bndW += Math.hypot(L[i] - L[j], A[i] - A[j], B[i] - B[j])
        if (Math.max(G[i], G[j]) < WEAK_EDGE) weak += 1
      }
    }
  const n = k.count
  const lab: [number, number, number] = [sL / n, sA / n, sB / n]
  const stats: RegionStats = {
    area: n / N,
    fill: n / Math.max(1, k.w * k.h),
    chroma: sC / n,
    contrast: bnd ? bndW / bnd : 0,
    rarity: Math.hypot(lab[0] - tree.global[0], lab[1] - tree.global[1], lab[2] - tree.global[2]),
    borderFrac: border / Math.max(1, border + bnd),
    weakFrac: bnd ? weak / bnd : 1,
    thick: (2 * n) / Math.max(1, bnd + border) / Math.min(W, H)
  }
  const solidity = solidityOf(k)
  // 「完整物体」的加分只给像一个完整东西的：模型有把握、鼓鼓的（月牙形的是苹果的半边、两个苹果之间的缝）、
  // 没贴着画面边（被画面切掉一角的苹果、天空、地面）
  const sure = clamp01((o.iou * o.stability - 0.6) / 0.3)
  const round = clamp01((solidity - OBJECT_SOLID_LO) / (OBJECT_SOLID_HI - OBJECT_SOLID_LO))
  const inFrame = 1 - clamp01(stats.borderFrac / OBJECT_BORDER_FULL)
  const score = scoreOf(stats) - solidityPenalty(solidity) + OBJECT_BONUS * wholeWeight(stats.area) * sure * round * inFrame
  return { ...stats, k, lab, aspect: k.w / k.h, solidity, iou: o.iou, stability: o.stability, point: o.point, score }
}

/** 智能抠像找到的物体里长得像的几个（一堆苹果、一排灯笼、一面墙上的窗）凑成组 */
function objectGroups(objs: ObjectInfo[]): GroupPick[] {
  const pool = objs
    .filter((o) => o.area >= 0.0008 && o.area <= 0.06 && o.fill >= 0.4 && o.borderFrac < 0.3 && o.solidity >= 0.7)
    .sort((a, b) => b.score - a.score)
  // 互相重叠的只留分高的（一个苹果和它上面的一片高光不能算两个）
  const members: ObjectInfo[] = []
  for (const o of pool) if (!members.some((m) => overlapOf(m.k, o.k) >= 0.2 * Math.min(m.k.count, o.k.count))) members.push(o)
  const up = members.map((_, i) => i)
  const findUp = (x0: number): number => {
    let x = x0
    while (up[x] !== x) {
      up[x] = up[up[x]]
      x = up[x]
    }
    return x
  }
  for (let i = 0; i < members.length; i += 1)
    for (let j = i + 1; j < members.length; j += 1) {
      const a = members[i]
      const b = members[j]
      const dE = Math.hypot(a.lab[0] - b.lab[0], a.lab[1] - b.lab[1], a.lab[2] - b.lab[2])
      const sr = Math.max(a.area, b.area) / Math.min(a.area, b.area)
      const ar = Math.max(a.aspect, b.aspect) / Math.min(a.aspect, b.aspect)
      if (dE <= 18 && sr <= 2.5 && ar <= 1.8) up[findUp(i)] = findUp(j)
    }
  const clusters = new Map<number, ObjectInfo[]>()
  members.forEach((m, i) => {
    const r = findUp(i)
    const list = clusters.get(r) ?? []
    list.push(m)
    clusters.set(r, list)
  })
  return [...clusters.values()]
    .filter((g) => g.length >= 3 && g.reduce((s, m) => s + m.area, 0) <= 0.4)
    .map((g) => ({
      sam: true,
      score: g.reduce((s, m) => s + m.score, 0) / g.length + 0.15 * Math.log2(g.length),
      members: g
        .sort((a, b) => b.area - a.area)
        .slice(0, 40)
        .map((m) => ({ mask: m.k, lab: m.lab, area: m.area, seed: m.point }))
    }))
}

/** 第二步：颜色区域 + 智能抠像找到的物体一起排，编号、拟合形状、加上斜切的两半 */
function finishAnalysis(ctx: StageCtx, objects: ObjectMask[], opts: AnalyzeOptions): PixelAnalysis {
  const { W, H, L, A, B, tree, parts, pool } = ctx
  const objs: ObjectInfo[] = []
  for (const o of objects) {
    const info = objectInfoOf(o, ctx)
    if (info && info.area >= MIN_AREA && info.area <= MAX_OBJECT_AREA && info.borderFrac < 0.35) objs.push(info)
  }

  // 区域：颜色区域和物体按分数一起挑。颜色区域之间照旧看层次树（互相包含、大小差不多的只留分高的；
  // 选了整个物体就不选它的局部）；牵涉到物体的按遮罩比：重叠一半以上、或者小的那块几乎整个在大的里面而且不算太小
  // （物体的一部分），只留分高的。一面墙上的一扇窗只占墙的一小块，两个都能留。
  type Item = { score: number; area: number; node: number; obj: ObjectInfo | null }
  const items: Item[] = [...pool.map((x) => ({ score: x.score, area: x.area, node: x.node, obj: null })), ...objs.map((o) => ({ score: o.score, area: o.area, node: -1, obj: o }))].sort(
    (a, b) => b.score - a.score
  )
  const nodeMasks = new Map<number, Mask>()
  const maskOfItem = (it: Item): Mask => {
    if (it.obj) return it.obj.k
    let k = nodeMasks.get(it.node)
    if (!k) {
      k = maskOf(tree, it.node)
      nodeMasks.set(it.node, k)
    }
    return k
  }
  const sameThing = (a: Mask, b: Mask): boolean => {
    const inter = overlapOf(a, b)
    if (!inter) return false
    if (inter / (a.count + b.count - inter) > 0.5) return true
    const small = Math.min(a.count, b.count)
    return inter / small >= 0.85 && small / Math.max(a.count, b.count) >= 0.15
  }
  const picked: Item[] = []
  for (const c of items) {
    if (picked.length >= MAX_REGIONS) break
    const dup = picked.some((p) => {
      if (p.obj || c.obj) return sameThing(maskOfItem(p), maskOfItem(c))
      const pAbove = isAncestor(tree, p.node, c.node)
      const cAbove = isAncestor(tree, c.node, p.node)
      if (!pAbove && !cAbove) return false
      if (Math.min(p.area, c.area) / Math.max(p.area, c.area) > 0.6) return true
      // 局部和它所属的整体不同时出现
      return (pAbove && parts[c.node] === PART) || (cAbove && parts[p.node] === PART)
    })
    if (!dup) picked.push(c)
  }

  // 组：颜色分出来的成组小块 + 物体凑成的组，分高的在前；和已选的组成员大半重叠的不要（同一排窗户只要一组）
  const groups: GroupPick[] = []
  for (const g of [...ctx.pixelGroups, ...objectGroups(objs)].sort((a, b) => b.score - a.score)) {
    if (groups.length >= MAX_GROUPS) break
    const clash = g.members.filter((m) => groups.some((q) => q.members.some((o) => overlapOf(o.mask, m.mask) >= 0.5 * Math.min(o.mask.count, m.mask.count)))).length
    if (clash * 2 >= g.members.length) continue
    groups.push(g)
  }

  // 编号 + 拟合形状
  const candidates: RegionCandidate[] = []
  const describe = (lab0: [number, number, number]): { color: string; hex: string } => ({ color: colorName(lab0[0], lab0[1], lab0[2]), hex: labToHex(lab0[0], lab0[1], lab0[2]) })
  const boxOfMask = (k: Mask): [number, number, number, number] => [r4(k.ox / W), r4(k.oy / H), r4((k.ox + k.w) / W), r4((k.oy + k.h) / H)]
  const r2 = (v: number): number => Math.round(v * 100) / 100
  for (const c of picked) {
    const k = maskOfItem(c)
    const o = c.obj
    const fit = fitShape(k, W, H, Boolean(o))
    const info = o ?? ctx.infos[c.node]
    candidates.push({
      no: candidates.length + 1,
      kind: 'region',
      shapes: [fit.shape],
      box: boxOfMask(k),
      area: Math.round(info.area * 10000) / 10000,
      ...describe(info.lab),
      shape: SHAPE_ZH[fit.kind],
      score: Math.round(c.score * 1000) / 1000,
      ...(o ? { by: 'sam' as const, seeds: [o.point] } : {}),
      ...(opts.debug
        ? {
          dbg: {
            弱: r2(info.weakFrac),
            凸: r2(o ? o.solidity : ctx.infos[c.node].solidity ?? -1),
            彩: r2(info.chroma),
            对比: r2(info.contrast),
            填: r2(info.fill),
            边: r2(info.borderFrac),
            厚: Math.round(info.thick * 1000) / 10,
            ...(o ? { sam: r2(o.iou * o.stability) } : { 标: parts[c.node] })
          }
        }
        : {})
    })
  }
  for (const g of groups) {
    const fits = g.members.map((m) => fitShape(m.mask, W, H, g.sam))
    const areaSum = g.members.reduce((s, m) => s + m.area, 0)
    const lab0: [number, number, number] = [0, 1, 2].map((k) => g.members.reduce((s, m) => s + m.lab[k] * m.area, 0) / areaSum) as [number, number, number]
    const kinds = new Set(fits.map((f) => f.kind))
    const boxes = g.members.map((m) => boxOfMask(m.mask))
    candidates.push({
      no: candidates.length + 1,
      kind: 'group',
      shapes: fits.map((f) => f.shape),
      box: [Math.min(...boxes.map((b) => b[0])), Math.min(...boxes.map((b) => b[1])), Math.max(...boxes.map((b) => b[2])), Math.max(...boxes.map((b) => b[3]))].map(r4) as [
        number,
        number,
        number,
        number
      ],
      area: Math.round(areaSum * 10000) / 10000,
      ...describe(lab0),
      shape: `${g.members.length} 个${kinds.size === 1 ? SHAPE_ZH[fits[0].kind] : '小块'}`,
      score: Math.round(g.score * 1000) / 1000,
      count: g.members.length,
      ...(g.sam ? { by: 'sam' as const, seeds: g.members.map((m) => m.seed as [number, number]) } : {})
    })
  }

  // 几何分割：沿画面里最明显的那条线（地平线、路边、茶垄、光束的边）切成两半；
  // 画面里没有像样的线才退回老办法：沿画面主方向过中心切（主方向不明显就用一条斜线）
  const dom = dominantLine(L, W, H)
  const real = strongestLine(L, W, H)
  const lineAngle = real ? real.angle : dom.coherence >= MIN_COHERENCE ? dom.angle : DEFAULT_LINE_ANGLE
  const lineWhat = real ? '画面里的线' : dom.coherence >= MIN_COHERENCE ? '画面主方向' : '斜线'
  const rad = (lineAngle * Math.PI) / 180
  const dx = Math.cos(rad)
  const dy = Math.sin(rad)
  const cx = real ? real.px : W / 2
  const cy = real ? real.py : H / 2
  const pad = Math.max(W, H) * 0.01
  const rect: Array<[number, number]> = [
    [-pad, -pad],
    [W + pad, -pad],
    [W + pad, H + pad],
    [-pad, H + pad]
  ]
  const line = lineInRect(cx, cy, dx, dy, W, H).map(r4) as [number, number, number, number]
  for (const sign of [1, -1]) {
    // 法向量 (−dy, dx) 指向线的下方（屏幕坐标 y 朝下）；sign=1 → 下 / 左那一半在前
    const nx = -dy * sign
    const ny = dx * sign
    const poly = clipHalf(rect, nx, ny, cx, cy)
    if (poly.length < 3) continue
    let n = 0
    let sx = 0
    let sy = 0
    const acc = [0, 0, 0]
    for (let y = 0; y < H; y += 2)
      for (let x = 0; x < W; x += 2) {
        if (nx * (x - cx) + ny * (y - cy) < 0) continue
        const i = y * W + x
        n += 1
        sx += x
        sy += y
        acc[0] += L[i]
        acc[1] += A[i]
        acc[2] += B[i]
      }
    if (!n) continue
    const total = Math.ceil(W / 2) * Math.ceil(H / 2)
    const at: [number, number] = [r4(sx / n / W), r4(sy / n / H)]
    const xs = poly.map((p) => p[0] / W)
    const ys = poly.map((p) => p[1] / H)
    candidates.push({
      no: candidates.length + 1,
      kind: 'split',
      shapes: [{ t: 'poly', p: poly.flatMap((p) => [r4(p[0] / W), r4(p[1] / H)]) }],
      box: [r4(Math.max(0, Math.min(...xs))), r4(Math.max(0, Math.min(...ys))), r4(Math.min(1, Math.max(...xs))), r4(Math.min(1, Math.max(...ys)))],
      area: Math.round((n / total) * 10000) / 10000,
      ...describe([acc[0] / n, acc[1] / n, acc[2] / n]),
      shape: `沿${lineWhat}切开的${sideZh(at[0], at[1])}半边`,
      score: 0,
      line,
      at
    })
  }
  return {
    candidates,
    suggested: suggestStates(candidates, opts.maxStates ?? 3),
    lineAngle,
    coherence: dom.coherence,
    lineReal: Boolean(real),
    objects: objs.length
  }
}

/** 两个外接框的交并比 */
function boxIou(a: [number, number, number, number], b: [number, number, number, number]): number {
  const ix = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0]))
  const iy = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]))
  const inter = ix * iy
  const ua = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter
  return ua > 0 ? inter / ua : 0
}

/**
 * 推荐的几组遮罩：分最高的区域起，颜色或位置要和已选的错开、框不能大面积重叠；有一组相似小块就让它占一拍（一起亮最有卡点感）。
 * 按面积从小到大排（越亮越多，最后一拍整张原色）。候选不够两组就补居中的椭圆 / 圆角矩形。
 */
export function suggestStates(cands: RegionCandidate[], maxStates: number): number[][] {
  const want = Math.max(2, Math.min(4, Math.floor(maxStates)))
  const regions = cands.filter((c) => c.kind === 'region').sort((a, b) => b.score - a.score)
  const group = cands.filter((c) => c.kind === 'group').sort((a, b) => b.score - a.score)[0]
  const slots = group ? want - 1 : want
  const chosen: RegionCandidate[] = []
  const center = (c: RegionCandidate): [number, number] => [(c.box[0] + c.box[2]) / 2, (c.box[1] + c.box[3]) / 2]
  for (const c of regions) {
    if (chosen.length >= slots) break
    const ok = chosen.every((p) => {
      if (boxIou(p.box, c.box) > 0.3) return false
      const [ax, ay] = center(p)
      const [bx, by] = center(c)
      return p.color !== c.color || Math.hypot(ax - bx, ay - by) > 0.22
    })
    if (ok) chosen.push(c)
  }
  // 错开的不够就放宽：只要框别大面积重叠
  for (const c of regions) {
    if (chosen.length >= slots) break
    if (!chosen.includes(c) && chosen.every((p) => boxIou(p.box, c.box) <= 0.5)) chosen.push(c)
  }
  if (group) chosen.push(group)
  const out = chosen.sort((a, b) => a.area - b.area).map((c) => [c.no])
  // 颜色区域不够两组：用沿画面主线切开的两半补（参考片茶园那种：左边一带亮 → 右边一带亮）
  if (out.length < 2) {
    for (const c of cands.filter((x) => x.kind === 'split')) {
      if (out.length >= 2) break
      out.push([c.no])
    }
  }
  // 还不够（没有分割候选，只在单测里构造候选时会走到）：补居中的形状（标成 fallback，编号接在后面；已经补过的直接复用，重复调用不会越补越多）
  const fallbacks: Array<{ b: [number, number, number, number]; t: 'ellipse' | 'rect' }> = [
    { b: [0.3, 0.3, 0.7, 0.7], t: 'ellipse' },
    { b: [0.14, 0.2, 0.86, 0.8], t: 'rect' }
  ]
  for (const f of fallbacks) {
    if (out.length >= 2) break
    const had = cands.find((c) => c.kind === 'fallback' && c.box.every((v, i) => v === f.b[i]))
    if (had) {
      out.push([had.no])
      continue
    }
    const no = cands.reduce((m, c) => Math.max(m, c.no), 0) + 1
    cands.push({
      no,
      kind: 'fallback',
      shapes: [f.t === 'rect' ? { t: 'rect', b: f.b, r: 0.08 } : { t: 'ellipse', b: f.b }],
      box: f.b,
      area: Math.round((f.b[2] - f.b[0]) * (f.b[3] - f.b[1]) * (f.t === 'ellipse' ? Math.PI / 4 : 1) * 10000) / 10000,
      color: '—',
      hex: '#888888',
      shape: f.t === 'rect' ? '圆角矩形（居中补的）' : '椭圆（居中补的）',
      score: 0
    })
    out.push([no])
  }
  return out
}

// ── 读图 / 拼图（DOM） ─────────────────────────────────────────────────

function loadImage(path: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    const timer = window.setTimeout(() => reject(new Error('图片解码超时')), 30_000)
    image.crossOrigin = 'anonymous'
    image.decoding = 'async'
    image.onload = () => {
      window.clearTimeout(timer)
      resolve(image)
    }
    image.onerror = () => {
      window.clearTimeout(timer)
      reject(new Error('图片读不出来'))
    }
    image.src = window.desktop.toMediaUrl(path)
  })
}

const PALETTE = ['#FF3B30', '#34C759', '#0A84FF', '#FF9500', '#BF5AF2', '#FFD60A', '#00C7BE', '#FF2D55', '#64D2FF', '#AC8E68', '#30D158', '#FF6482', '#5E5CE6', '#FFB340']

function shapeToPath(sh: ColorSplitShape, w: number, h: number): Path2D {
  const p = new Path2D()
  if (sh.t === 'poly') {
    for (let i = 0; i + 1 < sh.p.length; i += 2) {
      if (i) p.lineTo(sh.p[i] * w, sh.p[i + 1] * h)
      else p.moveTo(sh.p[i] * w, sh.p[i + 1] * h)
    }
    p.closePath()
    return p
  }
  const [x0, y0, x1, y1] = sh.b
  const cx = ((x0 + x1) / 2) * w
  const cy = ((y0 + y1) / 2) * h
  const rw = ((x1 - x0) / 2) * w
  const rh = ((y1 - y0) / 2) * h
  const ang = ((sh.a ?? 0) * Math.PI) / 180
  if (sh.t === 'ellipse') {
    p.ellipse(cx, cy, Math.max(0.5, rw), Math.max(0.5, rh), ang, 0, Math.PI * 2)
    return p
  }
  const local = new Path2D()
  const r = Math.min(rw, rh, Math.min(rw, rh) * 2 * (sh.r ?? 0))
  if (r > 0.5) {
    local.moveTo(-rw + r, -rh)
    local.arcTo(rw, -rh, rw, rh, r)
    local.arcTo(rw, rh, -rw, rh, r)
    local.arcTo(-rw, rh, -rw, -rh, r)
    local.arcTo(-rw, -rh, rw, -rh, r)
    local.closePath()
  } else local.rect(-rw, -rh, rw * 2, rh * 2)
  p.addPath(local, new DOMMatrix().translate(cx, cy).rotate(sh.a ?? 0))
  return p
}

/** 编号拼图：原图 + 10% 网格 + 每个候选的轮廓和编号（组里每块都描、编号标在前几块上） */
function drawSheet(image: CanvasImageSource, iw: number, ih: number, cands: RegionCandidate[], title: string): AgentImagePart | null {
  const s = SHEET_LONG / Math.max(iw, ih)
  const w = Math.max(64, Math.round(iw * Math.min(1, s)))
  const h = Math.max(64, Math.round(ih * Math.min(1, s)))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const g = canvas.getContext('2d')
  if (!g) return null
  g.imageSmoothingQuality = 'high'
  g.drawImage(image, 0, 0, w, h)
  // 网格：每 10% 一条，边上标 10…90（模型自己框区域时按这个读坐标）
  g.save()
  g.strokeStyle = 'rgba(255,255,255,0.32)'
  g.lineWidth = 1
  g.beginPath()
  for (let k = 1; k < 10; k += 1) {
    g.moveTo(Math.round((k * w) / 10) + 0.5, 0)
    g.lineTo(Math.round((k * w) / 10) + 0.5, h)
    g.moveTo(0, Math.round((k * h) / 10) + 0.5)
    g.lineTo(w, Math.round((k * h) / 10) + 0.5)
  }
  g.stroke()
  g.font = '600 11px "Microsoft YaHei", sans-serif'
  g.textBaseline = 'top'
  for (let k = 1; k < 10; k += 1) {
    const label = String(k * 10)
    const tw = g.measureText(label).width
    g.fillStyle = 'rgba(0,0,0,0.55)'
    g.fillRect((k * w) / 10 + 2, 2, tw + 4, 14)
    g.fillRect(2, (k * h) / 10 + 2, tw + 4, 14)
    g.fillStyle = '#ffffff'
    g.fillText(label, (k * w) / 10 + 4, 3)
    g.fillText(label, 4, (k * h) / 10 + 3)
  }
  g.restore()
  const labelAt = (no: number, x: number, y: number, color: string, r: number): void => {
    g.save()
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fillStyle = color
    g.fill()
    g.lineWidth = 2
    g.strokeStyle = '#000000'
    g.stroke()
    g.fillStyle = '#ffffff'
    g.font = `800 ${Math.round(r * 1.15)}px "Microsoft YaHei", sans-serif`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.lineWidth = 3
    g.strokeStyle = 'rgba(0,0,0,0.8)'
    g.strokeText(String(no), x, y + 0.5)
    g.fillText(String(no), x, y + 0.5)
    g.restore()
  }
  // 几何分割：只画那条分割线（两半的轮廓就是整张图的边，描出来只会添乱），编号标在每一半的重心
  const splitLine = cands.find((c) => c.kind === 'split' && c.line)?.line
  if (splitLine) {
    g.save()
    g.lineWidth = 5
    g.strokeStyle = 'rgba(0,0,0,0.7)'
    g.setLineDash([14, 9])
    g.beginPath()
    g.moveTo(splitLine[0] * w, splitLine[1] * h)
    g.lineTo(splitLine[2] * w, splitLine[3] * h)
    g.stroke()
    g.lineWidth = 2.5
    g.strokeStyle = '#FFFFFF'
    g.stroke()
    g.restore()
  }
  // 大的先画、小的后画：小区域的轮廓和编号压在上面
  const order = [...cands].filter((c) => c.kind !== 'split').sort((a, b) => b.area - a.area)
  for (const c of order) {
    const color = PALETTE[(c.no - 1) % PALETTE.length]
    g.save()
    g.lineJoin = 'round'
    for (const sh of c.shapes) {
      const path = shapeToPath(sh, w, h)
      g.strokeStyle = 'rgba(0,0,0,0.7)'
      g.lineWidth = 5
      g.stroke(path)
      g.strokeStyle = color
      g.lineWidth = 2.5
      if (c.kind === 'fallback') g.setLineDash([8, 6])
      g.stroke(path)
      g.setLineDash([])
    }
    g.restore()
  }
  for (const c of order) {
    const color = PALETTE[(c.no - 1) % PALETTE.length]
    if (c.kind === 'group') {
      c.shapes.slice(0, 4).forEach((sh) => {
        const b = sh.t === 'poly' ? polyBox(sh.p) : sh.b
        labelAt(c.no, ((b[0] + b[2]) / 2) * w, ((b[1] + b[3]) / 2) * h, color, 9)
      })
    } else labelAt(c.no, ((c.box[0] + c.box[2]) / 2) * w, ((c.box[1] + c.box[3]) / 2) * h, color, 12)
  }
  for (const c of cands) {
    if (c.kind !== 'split' || !c.at) continue
    // 方块编号：和区域的圆形编号区分开（这是几何的半边，不是画面里的某样东西）
    const x = Math.min(w - 16, Math.max(16, c.at[0] * w))
    const y = Math.min(h - 40, Math.max(16, c.at[1] * h))
    g.save()
    g.fillStyle = 'rgba(255,255,255,0.92)'
    g.strokeStyle = '#000000'
    g.lineWidth = 2
    g.fillRect(x - 13, y - 11, 26, 22)
    g.strokeRect(x - 13, y - 11, 26, 22)
    g.fillStyle = '#000000'
    g.font = '800 14px "Microsoft YaHei", sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(String(c.no), x, y + 0.5)
    g.restore()
  }
  if (title) {
    g.save()
    g.font = '700 14px "Microsoft YaHei", sans-serif'
    const tw = Math.min(w - 16, g.measureText(title).width)
    g.fillStyle = 'rgba(0,0,0,0.72)'
    g.fillRect(6, h - 30, tw + 14, 24)
    g.fillStyle = '#ffffff'
    g.textBaseline = 'middle'
    g.fillText(title, 13, h - 18, w - 26)
    g.restore()
  }
  const url = canvas.toDataURL('image/jpeg', 0.82)
  const comma = url.indexOf(',')
  return comma > 0 ? { mime: 'image/jpeg', data: url.slice(comma + 1) } : null
}

function polyBox(p: number[]): [number, number, number, number] {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (let i = 0; i + 1 < p.length; i += 2) {
    x0 = Math.min(x0, p[i])
    x1 = Math.max(x1, p[i])
    y0 = Math.min(y0, p[i + 1])
    y1 = Math.max(y1, p[i + 1])
  }
  return [x0, y0, x1, y1]
}

const cache = new Map<string, ColorSplitAnalysis>()
const CACHE_MAX = 64

/**
 * 智能抠像找物体：分析图尺寸 + 一批点 → 物体遮罩（分析图像素坐标）；null = 没装 / 失败（照旧只用颜色分析）。
 * 由调用方给（objectSeg.ts 的 samObjectProposer），这里不碰 IPC。
 */
export type ObjectProposer = (seeds: Array<[number, number]>, w: number, h: number) => Promise<ObjectMask[] | null>

/**
 * 分析一张图（按路径缓存）：候选区域、推荐的几组遮罩、编号拼图。
 * title 只影响拼图左下角那一行字（缓存命中时拼图不重画）。
 * propose 给了（装了智能抠像）：颜色分析之后再问一遍 SAM 画面里有哪些完整的东西，和颜色区域一起排。
 * 缓存里是没问过 SAM 的结果、这次又能问了（刚下完模型），就重新分析。
 */
export async function analyzeColorSplitImage(path: string, title = '', opts: { propose?: ObjectProposer } = {}): Promise<ColorSplitAnalysis> {
  const hit = cache.get(path)
  if (hit && (hit.objects !== undefined || !opts.propose)) {
    cache.delete(path)
    cache.set(path, hit)
    return hit
  }
  const started = performance.now()
  const image = await loadImage(path)
  const iw = image.naturalWidth
  const ih = image.naturalHeight
  if (iw <= 0 || ih <= 0) throw new Error('图片尺寸读不出来')
  const s = Math.min(1, ANALYSIS_LONG / Math.max(iw, ih))
  const W = Math.max(16, Math.round(iw * s))
  const H = Math.max(16, Math.round(ih * s))
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const g = canvas.getContext('2d', { willReadFrequently: true })
  if (!g) throw new Error('没有画布')
  g.imageSmoothingQuality = 'high'
  g.drawImage(image, 0, 0, W, H)
  const { data } = g.getImageData(0, 0, W, H)
  const stage = beginPixelAnalysis(data, W, H)
  let objects: ObjectMask[] | null = null
  let samMs = 0
  if (opts.propose) {
    await yieldToUi()
    const t0 = performance.now()
    objects = await opts.propose(stage.seeds, W, H).catch(() => null)
    samMs = Math.round(performance.now() - t0)
  }
  const px = stage.finish(objects)
  const sheet = drawSheet(image, iw, ih, px.candidates, title)
  await warmRefine(path, image, px).catch(() => undefined)
  const result: ColorSplitAnalysis = {
    path,
    width: iw,
    height: ih,
    candidates: px.candidates,
    suggested: px.suggested,
    // 分析图和原图同比例，像素空间的角度不变
    lineAngle: px.lineAngle,
    coherence: px.coherence,
    lineReal: px.lineReal,
    sheet,
    ms: Math.round(performance.now() - started),
    // 问过就记下（问失败了也算问过：同一张图不反复重试）
    ...(opts.propose ? { objects: px.objects, samMs } : {})
  }
  cache.set(path, result)
  while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value as string)
  return result
}

export type StatesSheetOptions = {
  /** 开头先整张黑白一拍 */
  intro?: boolean
  /** 累加：每一格是前面几组 + 这一组 */
  stack?: boolean
  /** 黑白底的滤镜（和效果同一个口径，比如 'grayscale(1) contrast(1.1) brightness(0.45)'） */
  grayFilter?: string
  /** 每一组的说明（「6 个逐个亮」之类），和 states 一一对应 */
  notes?: string[]
}

/** 把挑好的几组遮罩画在原图上（make 之后给模型核对用：开头黑白 + 每组一格 + 原图） */
export async function renderStatesSheet(path: string, states: ColorSplitShape[][], title: string, opts: StatesSheetOptions = {}): Promise<AgentImagePart | null> {
  if (!states.length) return null
  const image = await loadImage(path)
  const iw = image.naturalWidth
  const ih = image.naturalHeight
  if (iw <= 0 || ih <= 0) return null
  const cell = 300
  const s = cell / Math.max(iw, ih)
  const cw = Math.max(32, Math.round(iw * s))
  const ch = Math.max(32, Math.round(ih * s))
  const gap = 6
  const lead = opts.intro ? 1 : 0
  const n = lead + states.length + 1
  const grayFilter = opts.grayFilter || 'grayscale(1)'
  const canvas = document.createElement('canvas')
  canvas.width = n * cw + (n - 1) * gap
  canvas.height = ch + 26
  const g = canvas.getContext('2d')
  if (!g) return null
  g.fillStyle = '#101010'
  g.fillRect(0, 0, canvas.width, canvas.height)
  g.imageSmoothingQuality = 'high'
  for (let k = 0; k < n; k += 1) {
    const x = k * (cw + gap)
    const si = k - lead
    g.save()
    g.translate(x, 0)
    if (si < 0 || si < states.length) {
      g.filter = grayFilter
      g.drawImage(image, 0, 0, cw, ch)
      g.filter = 'none'
      if (si >= 0) {
        const clip = new Path2D()
        const shown = opts.stack ? states.slice(0, si + 1).flat() : states[si]
        for (const sh of shown) clip.addPath(shapeToPath(sh, cw, ch))
        g.save()
        g.clip(clip)
        g.drawImage(image, 0, 0, cw, ch)
        g.restore()
      }
    } else g.drawImage(image, 0, 0, cw, ch)
    g.restore()
    g.fillStyle = '#ffffff'
    g.font = '600 13px "Microsoft YaHei", sans-serif'
    g.textBaseline = 'middle'
    const label = si < 0 ? '开头：整张黑白' : si < states.length ? `第 ${si + 1} 组${opts.notes?.[si] ? `（${opts.notes[si]}）` : ''}` : '最后一拍：原图'
    g.fillText(label, x + 4, ch + 13, cw - 8)
  }
  if (title) {
    g.font = '700 12px "Microsoft YaHei", sans-serif'
    const tw = g.measureText(title).width
    g.fillStyle = 'rgba(0,0,0,0.7)'
    g.fillRect(4, 4, tw + 10, 20)
    g.fillStyle = '#ffffff'
    g.fillText(title, 9, 14)
  }
  const url = canvas.toDataURL('image/jpeg', 0.8)
  const comma = url.indexOf(',')
  return comma > 0 ? { mime: 'image/jpeg', data: url.slice(comma + 1) } : null
}

// ── 修边：分析出来的多边形在接近原图分辨率上贴到真实的边（算法见 refine.ts） ──────────────

/** 修边用的等效长边：竖图铺满 1080p 横屏时显示约 1920×2880，再细成片里也看不出来 */
const REFINE_LONG = 2880
/** 一个裁块最多多少像素（天空这种大块按这个降分辨率，内存和耗时有上限） */
const REFINE_MAX_PX = 2_400_000
/** 裁块在多边形外接框外再留几个分析像素（够采外面那圈颜色） */
const REFINE_MARGIN = 6

/** 路径 + 形状 → 修好的多边形（null = 修了没过关，用原来的） */
const refineCache = new Map<string, ColorSplitShape | null>()
const REFINE_CACHE_MAX = 1024
/** 椭圆描成多边形（量「原来贴不贴边」用）取几个点 */
const ELLIPSE_SAMPLES = 72

export type RefineShapesResult = {
  /** 原形状对象 → 修好的形状（只有修过关的才在里面） */
  map: Map<ColorSplitShape, ColorSplitShape>
  /** 这次要修的形状个数 / 修过关的个数 / 耗时（毫秒，含读图） */
  polys: number
  refined: number
  ms: number
}

/**
 * 修边：把分析得到的形状（长边 480 上的粗轮廓）在原图裁块上贴到真实的边，修好的都是多边形。
 * - 多边形：从它自己起步；
 * - 分析时拟合成矩形 / 椭圆的区域：从区域原本的轮廓起步，新边要比矩形 / 椭圆本身更贴才收（招牌上的字母、花盆、草垛、杯子）；
 * - 自己框的矩形 / 椭圆、补的居中形状没有原本的轮廓，原样不动（调用方别把斜切半边这种几何直线传进来）。
 * 按「路径 + 形状」缓存，同一张图重复落地不会再算；读图失败就抛出（调用方退回原来的形状）。
 */
export async function refineColorSplitShapes(path: string, shapes: ColorSplitShape[]): Promise<RefineShapesResult> {
  const started = performance.now()
  const map = new Map<ColorSplitShape, ColorSplitShape>()
  const { todo, polys } = refineLookup(path, shapes, map)
  if (todo.length) await refineMissing(await loadImage(path), todo, map)
  return { map, polys, refined: map.size, ms: Math.round(performance.now() - started) }
}

/** seed = 起步的轮廓（归一化坐标）；fitted = 现在用的是拟合出来的矩形 / 椭圆（收不收要跟它比，不是跟 seed 比） */
type RefineTodo = { sh: ColorSplitShape; key: string; seed: number[]; fitted: boolean }

/** 矩形 / 椭圆描成多边形（归一化坐标；角度按画面像素空间，和 shapeToPath 同一口径） */
function outlineOf(sh: ColorSplitShape, iw: number, ih: number): number[] {
  if (sh.t === 'poly') return sh.p
  const [x0, y0, x1, y1] = sh.b
  const cx = ((x0 + x1) / 2) * iw
  const cy = ((y0 + y1) / 2) * ih
  const rw = ((x1 - x0) / 2) * iw
  const rh = ((y1 - y0) / 2) * ih
  const ang = ((sh.a ?? 0) * Math.PI) / 180
  const cos = Math.cos(ang)
  const sin = Math.sin(ang)
  const at = (u: number, v: number): [number, number] => [(cx + u * cos - v * sin) / iw, (cy + u * sin + v * cos) / ih]
  const out: number[] = []
  if (sh.t === 'ellipse') {
    for (let k = 0; k < ELLIPSE_SAMPLES; k += 1) {
      const t = (k / ELLIPSE_SAMPLES) * Math.PI * 2
      out.push(...at(rw * Math.cos(t), rh * Math.sin(t)))
    }
    return out
  }
  // 圆角矩形只出现在自己框的形状上（没有起步轮廓，不会走到这）；这里按直角描
  for (const [u, v] of [
    [-rw, -rh],
    [rw, -rh],
    [rw, rh],
    [-rw, rh]
  ])
    out.push(...at(u, v))
  return out
}

/** 查修边缓存：命中且过关的写进 map，没算过的列出来 */
function refineLookup(path: string, shapes: ColorSplitShape[], map: Map<ColorSplitShape, ColorSplitShape>): { todo: RefineTodo[]; polys: number } {
  const todo: RefineTodo[] = []
  let polys = 0
  for (const sh of shapes) {
    const seed = sh.t === 'poly' ? sh.p : refineSeed.get(sh)
    if (!seed || seed.length < 6) continue
    polys += 1
    const key = `${path}\n${JSON.stringify(sh)}${sh.t === 'poly' ? '' : `\n${seed.join(',')}`}`
    const hit = refineCache.get(key)
    if (hit === undefined) todo.push({ sh, key, seed, fitted: sh.t !== 'poly' })
    else if (hit) map.set(sh, hit)
  }
  return { todo, polys }
}

/** 用已经读好的原图把没算过的几个多边形修了（结果进缓存；过关的写进 map） */
async function refineMissing(image: HTMLImageElement, todo: RefineTodo[], map: Map<ColorSplitShape, ColorSplitShape>): Promise<void> {
  const iw = image.naturalWidth
  const ih = image.naturalHeight
  if (iw <= 0 || ih <= 0) throw new Error('图片尺寸读不出来')
  const long = Math.max(iw, ih)
  /** 一个分析像素 = 几个原图像素 */
  const aPx = Math.max(1, long / ANALYSIS_LONG)
  const rs = Math.min(1, REFINE_LONG / long)
  const canvas = document.createElement('canvas')
  const g = canvas.getContext('2d', { willReadFrequently: true })
  if (!g) throw new Error('没有画布')
  for (const { sh, key, seed, fitted } of todo) {
    let out: ColorSplitShape | null = null
    try {
      out = refineOne(image, iw, ih, aPx, rs, canvas, g, seed, fitted ? outlineOf(sh, iw, ih) : null)
    } catch {
      out = null
    }
    refineCache.set(key, out)
    while (refineCache.size > REFINE_CACHE_MAX) refineCache.delete(refineCache.keys().next().value as string)
    if (out) map.set(sh, out)
    await yieldToUi()
  }
  canvas.width = 0
  canvas.height = 0
}

/**
 * 修边预热：分析时原图已经解码，顺手把推荐那几组里的多边形修好放进缓存——
 * 落地（make_color_split_beats）用推荐时直接命中，不用再把原图读一遍（大图解码 + 首次绘制一张 0.1–0.5 秒）。
 * 斜切半边 / 补的居中形状是几何形状，不修。失败不影响分析。
 */
async function warmRefine(path: string, image: HTMLImageElement, px: PixelAnalysis): Promise<void> {
  const nos = new Set(px.suggested.flat())
  // 智能抠像找到的物体不修：落地时按问出它的那个点在原图上重新切一遍（objectSeg.recutObject）
  const shapes = px.candidates.filter((c) => nos.has(c.no) && (c.kind === 'region' || c.kind === 'group') && c.by !== 'sam').flatMap((c) => c.shapes)
  const { todo } = refineLookup(path, shapes, new Map())
  if (todo.length) await refineMissing(image, todo, new Map())
}

/**
 * 一个形状：裁块（起步轮廓和原形状的外接框 + 6 个分析像素，最长 2880 等效、最多 240 万像素）→ refinePolygon → 归一化坐标。
 * p = 起步轮廓；base = 原形状描成的多边形（null = 原形状就是 p）
 */
function refineOne(
  image: HTMLImageElement,
  iw: number,
  ih: number,
  aPx: number,
  rs: number,
  canvas: HTMLCanvasElement,
  g: CanvasRenderingContext2D,
  p: number[],
  base: number[] | null
): ColorSplitShape | null {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const q of base ? [p, base] : [p])
    for (let i = 0; i + 1 < q.length; i += 2) {
      x0 = Math.min(x0, q[i] * iw)
      x1 = Math.max(x1, q[i] * iw)
      y0 = Math.min(y0, q[i + 1] * ih)
      y1 = Math.max(y1, q[i + 1] * ih)
    }
  const mg = REFINE_MARGIN * aPx
  const sx0 = Math.max(0, Math.floor(x0 - mg))
  const sy0 = Math.max(0, Math.floor(y0 - mg))
  const sx1 = Math.min(iw, Math.ceil(x1 + mg))
  const sy1 = Math.min(ih, Math.ceil(y1 + mg))
  const sw = sx1 - sx0
  const sh = sy1 - sy0
  if (sw < 8 || sh < 8) return null
  let scale = rs
  if (sw * sh * scale * scale > REFINE_MAX_PX) scale = Math.sqrt(REFINE_MAX_PX / (sw * sh))
  const dw = Math.max(8, Math.round(sw * scale))
  const dh = Math.max(8, Math.round(sh * scale))
  canvas.width = dw
  canvas.height = dh
  g.imageSmoothingEnabled = true
  g.imageSmoothingQuality = 'high'
  g.drawImage(image, sx0, sy0, sw, sh, 0, 0, dw, dh)
  const { data } = g.getImageData(0, 0, dw, dh)
  const kx = dw / sw
  const ky = dh / sh
  const toRoi = (q: number[]): number[] => {
    const o: number[] = []
    for (let i = 0; i + 1 < q.length; i += 2) o.push((q[i] * iw - sx0) * kx, (q[i + 1] * ih - sy0) * ky)
    return o
  }
  const r = refinePolygon(data, dw, dh, toRoi(p), aPx * ((kx + ky) / 2), { left: sx0 === 0, top: sy0 === 0, right: sx1 === iw, bottom: sy1 === ih }, base ? toRoi(base) : undefined)
  if (!r.poly) return null
  const out: number[] = []
  for (let i = 0; i + 1 < r.poly.length; i += 2) out.push(r4((sx0 + r.poly[i] / kx) / iw), r4((sy0 + r.poly[i + 1] / ky) / ih))
  return { t: 'poly', p: out }
}

/** 测试 / 诊断：清掉分析缓存（连同修边缓存） */
export function clearColorSplitCache(): void {
  cache.clear()
  refineCache.clear()
}
