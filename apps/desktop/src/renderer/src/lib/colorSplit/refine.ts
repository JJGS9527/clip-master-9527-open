/**
 * 色彩分割遮罩修边：把长边 480 上分割出来的粗多边形，在接近原图分辨率的裁块上贴到画面里真实的边上。
 * 纯像素运算（不碰 DOM），读图 / 裁块在 regions.ts 的 refineColorSplitShapes。
 *
 * 粗轮廓的毛病（见 regions.ts 的 fitShape）：分析图一个像素 = 原图 6–12 个像素，轮廓还特意外扩了一圈，
 * 成片里留色区域外面常带一圈别的颜色（荷叶外一条深色叶子、窗框外一条墙），边也是一级级的台阶。
 *
 * 做法：不重新分割，只在粗边附近重新判每个像素归里还是归外——
 * 1. 粗多边形栅格化，算有符号距离（里面为正，零点在边上）；
 * 2. 窄带（粗边 ±2.5 个分析像素）里外两侧再往外 3 个分析像素各取一圈，合起来 k-means（k=8），
 *    每类颜色记「更常在里面还是外面」（−1..1）。只在一边出现的颜色说了算，两边都有的颜色
 *    （石雕花窗里外都是石头、虚化的绿叶、门板和门框同一种木头）接近 0；
 * 3. 窄带里每个像素按颜色软分到这几类取加权平均，再加一点距离先验（越深越偏原来那边）；
 * 4. 分数场两个尺度平滑，两个都同意才改：细尺度（≈ 高斯 σ = 0.35 个分析像素）贴边，
 *    粗尺度（σ = 1.2）只认成片的偏差——整条边外扩了一圈两个都同意；门板边上一小口阴影、虚化背景里的噪声不改；
 * 5. 只留和粗遮罩重叠最多的一块、填洞，追轮廓，道格拉斯-普克化简到 160 个点以内；
 * 6. 收不收（宁可不修也别修坏，不过关就用原来的形状；拟合成矩形 / 椭圆的区域从它原本的轮廓起步，「旧边」是那个矩形 / 椭圆）：
 *    - 用这套颜色量「里面贴边一圈（0.75 个分析像素宽）像外面的比例」，新边要比旧边少 0.02 以上；
 *    - 再用更深的里外两圈（4–7 个分析像素）另做一套颜色量同一个比例，新边不能多 0.04 以上（防止自己量自己）；
 *    - 周长 / √面积 不能涨到 1.5 倍以上（修出来是毛边）；
 *    - 面积只能变到 0.5–2 倍（小块整块都在窄带里，修出来是换了一块）。
 *
 * 参数是在 23 张测试图的 98 个多边形上逐张看对比图定的（tmp-audit/color-split-edges）。
 * 坐标约定：裁块像素 (x, y) 占 [x, x+1) × [y, y+1)，中心在 (x+0.5, y+0.5)；多边形用连续坐标。
 */

// ── 参数（长度单位是「分析像素」= 长边 480 的分析图上的一个像素；乘 f 换成裁块像素） ──

/** 粗边可能偏多远：粗轮廓外扩了 1 个分析像素，分割边界本身还有 1 个左右的误差 */
const BAND = 2.5
/** 采两边颜色的那一圈有多宽（在窄带外侧） */
const RING = 3
/** 里外两圈合起来分几类颜色 */
const K = 8
/** 一类颜色占一边不到这个比例就往 0 收 */
const PURITY_DAMP = 0.02
/** 软分类的高斯 σ（Lab 距离）上下限 */
const SIGMA_MIN = 2
const SIGMA_MAX = 20
/** 距离先验：窄带最深处 ±0.35 */
const PRIOR = 0.35
/** 分数场平滑（≈ 高斯 σ）：细尺度贴边，粗尺度确认 */
const SMOOTH = 0.35
const SMOOTH_WIDE = 1.2
/** 轮廓化简的容差 */
const EPS = 0.2
/** 一个多边形最多几个点（masks 参数写进工程，别太长） */
export const REFINE_MAX_POINTS = 160
/** 量「贴边一圈像外面」的那一圈宽度 */
const FRINGE_W = 0.75
/** 校验用的更深里外两圈 */
const REF_FROM = 4
const REF_TO = 7
/** 收新边的门槛 */
const GAIN = 0.02
const REF_TOL = 0.04
const ROUGH_MAX = 1.5
const ROUGH_ADD = 0.3
/**
 * 面积只能变到原来的 0.5–2 倍：小块（门把手连着一圈红门板）整块都在窄带里，修出来只剩把手——
 * 那是换了一块，不是修边；留色也从红变成了灰，卡点看不出来
 */
const AREA_MIN = 0.5
const AREA_MAX = 2
/** 每圈最多采多少个像素做 k-means（等间隔取，3000 个分 8 类足够；再多只是更慢） */
const SAMPLE_CAP = 3000
/** k-means 最多迭代几轮（k-means++ 起步，6 轮基本收敛） */
const KMEANS_ITERS = 6

/** 裁块的哪几条边就是原图的边（贴着这几条边的轮廓点推到画外一个像素，免得原图边上留一条灰线） */
export type RefineEdges = { left: boolean; top: boolean; right: boolean; bottom: boolean }

export type RefineStats = {
  /** 里面贴边一圈像外面的比例：修边那套颜色量的 [旧（现在用的形状）, 新] */
  fringe: [number, number]
  /** 同一个比例，更深两圈的颜色量的 [旧, 新]（-1 = 外面没有那一圈，没量） */
  refFringe: [number, number]
  /** 周长 / √面积 [起步轮廓, 新] */
  rough: [number, number]
  /** 里外两圈按这套颜色分对的比例（0.5 = 分不开，1 = 完全分开），诊断用 */
  sep: number
  points: number
  /** 新面积 / 旧面积 */
  area: number
}

export type RefineResult = { poly: number[]; stats: RefineStats } | { poly: null; reason: string; stats?: RefineStats }

// ── 颜色 ──────────────────────────────────────────────────────────────

const LIN = new Float32Array(256)
for (let i = 0; i < 256; i += 1) {
  const c = i / 255
  LIN[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
}
const labF = (t: number): number => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)

/** 第 i 个像素的 Lab 写进 out[o..o+2]（和 regions.ts 同一口径：sRGB D65） */
function labOf(rgba: Uint8ClampedArray, i: number, out: Float32Array, o: number): void {
  labOfRGB(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2], out, o)
}

function labOfRGB(r8: number, g8: number, b8: number, out: Float32Array, o: number): void {
  const r = LIN[r8]
  const g = LIN[g8]
  const b = LIN[b8]
  const fx = labF((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047)
  const fy = labF(0.2126 * r + 0.7152 * g + 0.0722 * b)
  const fz = labF((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883)
  out[o] = 116 * fy - 16
  out[o + 1] = 500 * (fx - fy)
  out[o + 2] = 200 * (fy - fz)
}

/**
 * 里外两圈合起来聚类，每一类记「更常出现在里面还是外面」（v = −1..1）：
 * 只在里面出现的颜色（荷花的粉）→ +1，只在外面的（荷叶的深绿）→ −1，两边都有的（石雕花窗里外都是石头）→ 0。
 * 判一个像素 = 按颜色距离软分到这几类（高斯权重，σ = 类内平均半径），v 加权平均。
 */
type ColorModel = { c: Float32Array; v: Float32Array; inv2s2: number }

function colorModel(sin: Float32Array, sout: Float32Array, k: number, rnd: () => number): ColorModel | null {
  const n1 = sin.length / 3
  const n2 = sout.length / 3
  if (!n1 || !n2) return null
  const all = new Float32Array(sin.length + sout.length)
  all.set(sin, 0)
  all.set(sout, sin.length)
  const c = kmeans(all, k, rnd, KMEANS_ITERS)
  const kc = c.length / 3
  const cin = new Float64Array(kc)
  const cout = new Float64Array(kc)
  let sq = 0
  for (let i = 0; i < n1 + n2; i += 1) {
    let best = 0
    let bd = Infinity
    for (let j = 0; j < kc; j += 1) {
      const dl = all[i * 3] - c[j * 3]
      const da = all[i * 3 + 1] - c[j * 3 + 1]
      const db = all[i * 3 + 2] - c[j * 3 + 2]
      const d = dl * dl + da * da + db * db
      if (d < bd) {
        bd = d
        best = j
      }
    }
    if (i < n1) cin[best] += 1
    else cout[best] += 1
    sq += bd
  }
  const v = new Float32Array(kc)
  for (let j = 0; j < kc; j += 1) {
    const a = cin[j] / n1
    const b = cout[j] / n2
    // 很少见的颜色（占一边不到百分之几）往 0 收：几个像素说明不了它属于哪边
    v[j] = (a - b) / (a + b + PURITY_DAMP)
  }
  const sigma = Math.min(SIGMA_MAX, Math.max(SIGMA_MIN, Math.sqrt(sq / (n1 + n2))))
  return { c, v, inv2s2: 1 / (2 * sigma * sigma) }
}

/** 这个颜色像里面（+1）还是像外面（−1） */
function evidence(m: ColorModel, L: number, a: number, b: number): number {
  const { c, v, inv2s2 } = m
  const kc = v.length
  let dmin = Infinity
  for (let j = 0; j < kc; j += 1) {
    const dl = L - c[j * 3]
    const da = a - c[j * 3 + 1]
    const db = b - c[j * 3 + 2]
    const d = dl * dl + da * da + db * db
    if (d < dmin) dmin = d
  }
  let sw = 0
  let sv = 0
  for (let j = 0; j < kc; j += 1) {
    const dl = L - c[j * 3]
    const da = a - c[j * 3 + 1]
    const db = b - c[j * 3 + 2]
    const wj = Math.exp(-(dl * dl + da * da + db * db - dmin) * inv2s2)
    sw += wj
    sv += wj * v[j]
  }
  return sw > 0 ? sv / sw : 0
}

/** 按 RGB 各 6 位（每格 4 级，Lab 里 ≤ 2 左右）缓存 evidence：一条边上的像素颜色大量重复，省掉 Lab 换算和软分类 */
type EvCache = { model: ColorModel; lut: Float32Array; lab: Float32Array }

function evCache(model: ColorModel): EvCache {
  return { model, lut: new Float32Array(1 << 18).fill(Number.NaN), lab: new Float32Array(3) }
}

function evidenceAt(ec: EvCache, rgba: Uint8ClampedArray, i: number): number {
  const r = rgba[i * 4] >> 2
  const g = rgba[i * 4 + 1] >> 2
  const b = rgba[i * 4 + 2] >> 2
  const key = (r << 12) | (g << 6) | b
  let v = ec.lut[key]
  if (v !== v) {
    // 用格子中心的颜色算（和像素扫描顺序无关）
    labOfRGB((r << 2) + 2, (g << 2) + 2, (b << 2) + 2, ec.lab, 0)
    v = evidence(ec.model, ec.lab[0], ec.lab[1], ec.lab[2])
    ec.lut[key] = v
  }
  return v
}

/** 确定性的伪随机（同一张图每次修出来一样） */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * 四圈像素各等间隔取 cap 个（cls 的第 b 位 = 属于第 b 圈，counts[b] = 这圈多少像素），转成 Lab（n×3）。
 * 等间隔（按扫描顺序第 ⌊j·count/cap⌋ 个）比随机抽铺得匀，也不用随机数。
 */
function pickRings(rgba: Uint8ClampedArray, cls: Uint8Array, N: number, counts: number[], cap: number): Float32Array[] {
  const want = counts.map((c) => Math.min(cap, c))
  const out = want.map((n) => new Float32Array(n * 3))
  const got = [0, 0, 0, 0]
  const seen = [0, 0, 0, 0]
  for (let i = 0; i < N; i += 1) {
    const c = cls[i]
    if (!c) continue
    for (let b = 0; b < 4; b += 1) {
      if (!(c & (1 << b))) continue
      const sb = seen[b]
      const nb = want[b]
      if (got[b] < nb && Math.floor(((sb + 1) * nb) / counts[b]) > Math.floor((sb * nb) / counts[b])) {
        labOf(rgba, i, out[b], got[b] * 3)
        got[b] += 1
      }
      seen[b] = sb + 1
    }
  }
  return out.map((o, b) => (got[b] < want[b] ? o.slice(0, got[b] * 3) : o))
}

/** k-means++ 初始化 + 最多 iters 轮 Lloyd（分配不再变就提前停，结果和跑满一样）；返回中心（≤ k 个，×3） */
function kmeans(pts: Float32Array, k: number, rnd: () => number, iters: number): Float32Array {
  const n = pts.length / 3
  if (!n) return new Float32Array(0)
  const kk = Math.min(k, n)
  const c = new Float32Array(kk * 3)
  const d2 = new Float64Array(n)
  const toCenter = (j: number): void => {
    const cl = c[j * 3]
    const ca = c[j * 3 + 1]
    const cb = c[j * 3 + 2]
    for (let i = 0; i < n; i += 1) {
      const dl = pts[i * 3] - cl
      const da = pts[i * 3 + 1] - ca
      const db = pts[i * 3 + 2] - cb
      const d = dl * dl + da * da + db * db
      if (j === 0 || d < d2[i]) d2[i] = d
    }
  }
  const first = Math.floor(rnd() * n)
  c[0] = pts[first * 3]
  c[1] = pts[first * 3 + 1]
  c[2] = pts[first * 3 + 2]
  let have = 1
  toCenter(0)
  while (have < kk) {
    let sum = 0
    for (let i = 0; i < n; i += 1) sum += d2[i]
    if (sum <= 0) break
    let r = rnd() * sum
    let pick = n - 1
    for (let i = 0; i < n; i += 1) {
      r -= d2[i]
      if (r <= 0) {
        pick = i
        break
      }
    }
    c[have * 3] = pts[pick * 3]
    c[have * 3 + 1] = pts[pick * 3 + 1]
    c[have * 3 + 2] = pts[pick * 3 + 2]
    toCenter(have)
    have += 1
  }
  const sums = new Float64Array(have * 4)
  const label = new Int8Array(n).fill(-1)
  for (let it = 0; it < iters; it += 1) {
    sums.fill(0)
    let moved = 0
    for (let i = 0; i < n; i += 1) {
      const L = pts[i * 3]
      const A = pts[i * 3 + 1]
      const B = pts[i * 3 + 2]
      let best = 0
      let bd = Infinity
      for (let j = 0; j < have; j += 1) {
        const dl = L - c[j * 3]
        const da = A - c[j * 3 + 1]
        const db = B - c[j * 3 + 2]
        const d = dl * dl + da * da + db * db
        if (d < bd) {
          bd = d
          best = j
        }
      }
      if (label[i] !== best) {
        label[i] = best
        moved += 1
      }
      sums[best * 4] += L
      sums[best * 4 + 1] += A
      sums[best * 4 + 2] += B
      sums[best * 4 + 3] += 1
    }
    // 分配没变 = 中心也不会变（上一轮已经是这些点的均值），后面几轮都是原地踏步
    if (!moved) break
    for (let j = 0; j < have; j += 1) {
      const m = sums[j * 4 + 3]
      if (m > 0) {
        c[j * 3] = sums[j * 4] / m
        c[j * 3 + 1] = sums[j * 4 + 1] / m
        c[j * 3 + 2] = sums[j * 4 + 2] / m
      }
    }
  }
  return have < kk ? c.slice(0, have * 3) : c
}

// ── 栅格 ──────────────────────────────────────────────────────────────

/** 多边形（连续坐标）→ 遮罩：像素中心落在里面算里面（奇偶规则） */
export function fillPoly(poly: number[], W: number, H: number): Uint8Array {
  const m = new Uint8Array(W * H)
  const n = poly.length / 2
  const xs: number[] = []
  for (let y = 0; y < H; y += 1) {
    const yc = y + 0.5
    xs.length = 0
    for (let i = 0, j = n - 1; i < n; j = i, i += 1) {
      const yi = poly[i * 2 + 1]
      const yj = poly[j * 2 + 1]
      if (yi > yc !== yj > yc) {
        const xi = poly[i * 2]
        const xj = poly[j * 2]
        xs.push(xi + ((yc - yi) * (xj - xi)) / (yj - yi))
      }
    }
    if (xs.length < 2) continue
    xs.sort((a, b) => a - b)
    const row = y * W
    for (let k = 0; k + 1 < xs.length; k += 2) {
      // 像素中心 x + 0.5 ∈ [xa, xb)
      const x0 = Math.max(0, Math.ceil(xs[k] - 0.5))
      const x1 = Math.min(W - 1, Math.ceil(xs[k + 1] - 0.5) - 1)
      for (let x = x0; x <= x1; x += 1) m[row + x] = 1
    }
  }
  return m
}

const FAR = 1e6

/** 两遍倒角距离（1 / √2）：m[i] === on 的像素到最近的 m !== on 像素有多远（贴着的 = 1；裁块外不算） */
function chamfer(m: Uint8Array, W: number, H: number, on: number, out?: Float32Array): Float32Array {
  const N = W * H
  const d = out ?? new Float32Array(N)
  const D2 = Math.SQRT2
  for (let i = 0; i < N; i += 1) d[i] = m[i] === on ? FAR : 0
  for (let y = 0; y < H; y += 1) {
    const row = y * W
    for (let x = 0; x < W; x += 1) {
      const i = row + x
      let v = d[i]
      if (v === 0) continue
      if (x > 0 && d[i - 1] + 1 < v) v = d[i - 1] + 1
      if (y > 0) {
        const u = i - W
        if (d[u] + 1 < v) v = d[u] + 1
        if (x > 0 && d[u - 1] + D2 < v) v = d[u - 1] + D2
        if (x < W - 1 && d[u + 1] + D2 < v) v = d[u + 1] + D2
      }
      d[i] = v
    }
  }
  for (let y = H - 1; y >= 0; y -= 1) {
    const row = y * W
    for (let x = W - 1; x >= 0; x -= 1) {
      const i = row + x
      let v = d[i]
      if (v === 0) continue
      if (x < W - 1 && d[i + 1] + 1 < v) v = d[i + 1] + 1
      if (y < H - 1) {
        const u = i + W
        if (d[u] + 1 < v) v = d[u] + 1
        if (x < W - 1 && d[u + 1] + D2 < v) v = d[u + 1] + D2
        if (x > 0 && d[u - 1] + D2 < v) v = d[u - 1] + D2
      }
      d[i] = v
    }
  }
  return d
}

/** 盒滤波 passes 次（3 次 ≈ 高斯；每次横竖各一遍，边界按就近取）；结果写回 a */
function boxBlur(a: Float32Array, tmp: Float32Array, W: number, H: number, r: number, passes: number): void {
  const inv = 1 / (2 * r + 1)
  const acc = new Float64Array(W)
  for (let pass = 0; pass < passes; pass += 1) {
    for (let y = 0; y < H; y += 1) {
      const row = y * W
      let s = a[row] * (r + 1)
      for (let k = 1; k <= r; k += 1) s += a[row + Math.min(k, W - 1)]
      for (let x = 0; x < W; x += 1) {
        tmp[row + x] = s * inv
        s += a[row + Math.min(x + r + 1, W - 1)] - a[row + Math.max(x - r, 0)]
      }
    }
    for (let x = 0; x < W; x += 1) {
      let s = tmp[x] * (r + 1)
      for (let k = 1; k <= r; k += 1) s += tmp[Math.min(k, H - 1) * W + x]
      acc[x] = s
    }
    for (let y = 0; y < H; y += 1) {
      const row = y * W
      const add = Math.min(y + r + 1, H - 1) * W
      const sub = Math.max(y - r, 0) * W
      for (let x = 0; x < W; x += 1) {
        a[row + x] = acc[x] * inv
        acc[x] += tmp[add + x] - tmp[sub + x]
      }
    }
  }
}

/** 只留和 ref 重叠最多的那个 8 连通块；再把不通到裁块边上的洞填上。返回新遮罩和它的像素数 */
function keepBest(m: Uint8Array, ref: Uint8Array, W: number, H: number): { mask: Uint8Array; count: number } {
  // 四周垫一圈空像素：邻居不用判界，下标直接加减
  const PW = W + 2
  const PN = PW * (H + 2)
  /** 0 = 空，1 = 有（没走过），2 = 走过，3 = 选中的那块 */
  const g = new Uint8Array(PN)
  const r = new Uint8Array(PN)
  for (let y = 0; y < H; y += 1) {
    const src = y * W
    const dst = (y + 1) * PW + 1
    for (let x = 0; x < W; x += 1) {
      g[dst + x] = m[src + x]
      r[dst + x] = ref[src + x]
    }
  }
  const NB8 = [-PW - 1, -PW, -PW + 1, -1, 1, PW - 1, PW, PW + 1]
  const queue = new Int32Array(PN)
  let bestSeed = -1
  let bestOv = 0
  for (let s = PW; s < PN - PW; s += 1) {
    if (g[s] !== 1) continue
    let head = 0
    let tail = 0
    queue[tail++] = s
    g[s] = 2
    let ov = 0
    while (head < tail) {
      const p = queue[head++]
      ov += r[p]
      for (let k = 0; k < 8; k += 1) {
        const q = p + NB8[k]
        if (g[q] === 1) {
          g[q] = 2
          queue[tail++] = q
        }
      }
    }
    if (ov > bestOv) {
      bestOv = ov
      bestSeed = s
    }
  }
  const out = new Uint8Array(W * H)
  if (bestSeed < 0) return { mask: out, count: 0 }
  // 选中的那块标 3
  let head = 0
  let tail = 0
  queue[tail++] = bestSeed
  g[bestSeed] = 3
  while (head < tail) {
    const p = queue[head++]
    for (let k = 0; k < 8; k += 1) {
      const q = p + NB8[k]
      if (g[q] === 2) {
        g[q] = 3
        queue[tail++] = q
      }
    }
  }
  // 填洞：别的块都当空；从垫的那圈（全空、连成一圈）往里走（4 连通），走不到的空像素就是洞
  for (let i = 0; i < PN; i += 1) g[i] = g[i] === 3 ? 1 : 0
  head = 0
  tail = 0
  queue[tail++] = 0
  g[0] = 2
  while (head < tail) {
    const p = queue[head++]
    // 左右越过行尾只会落到垫的那圈上（本来就连着），不用判界
    if (p > 0 && g[p - 1] === 0) {
      g[p - 1] = 2
      queue[tail++] = p - 1
    }
    if (p + 1 < PN && g[p + 1] === 0) {
      g[p + 1] = 2
      queue[tail++] = p + 1
    }
    if (p >= PW && g[p - PW] === 0) {
      g[p - PW] = 2
      queue[tail++] = p - PW
    }
    if (p + PW < PN && g[p + PW] === 0) {
      g[p + PW] = 2
      queue[tail++] = p + PW
    }
  }
  let count = 0
  for (let y = 0; y < H; y += 1) {
    const src = (y + 1) * PW + 1
    const dst = y * W
    for (let x = 0; x < W; x += 1) {
      const on = g[src + x] !== 2 ? 1 : 0
      out[dst + x] = on
      count += on
    }
  }
  return { mask: out, count }
}

// Moore 邻域轮廓追踪（8 连通，屏幕上顺时针：西、西北、北、东北、东、东南、南、西南），和 regions.ts 同一套
const DX = [-1, -1, 0, 1, 1, 1, 0, -1]
const DY = [0, -1, -1, -1, 0, 1, 1, 1]
const DIR_OF = new Int8Array(9).fill(-1)
for (let d = 0; d < 8; d += 1) DIR_OF[(DY[d] + 1) * 3 + DX[d] + 1] = d

/** 外轮廓（像素下标，x0,y0,x1,y1,…） */
function traceOuter(m: Uint8Array, W: number, H: number): number[] {
  let start = -1
  for (let i = 0; i < W * H; i += 1)
    if (m[i]) {
      start = i
      break
    }
  if (start < 0) return []
  const sx = start % W
  const sy = (start - sx) / W
  let cx = sx
  let cy = sy
  let back = 0
  const out: number[] = [sx, sy]
  let second = -1
  const limit = W * H * 4 + 16
  for (let guard = 0; guard < limit; guard += 1) {
    let nx = -1
    let ny = -1
    let nb = 0
    for (let s = 1; s <= 8; s += 1) {
      const d = (back + s) % 8
      const x = cx + DX[d]
      const y = cy + DY[d]
      if (x >= 0 && y >= 0 && x < W && y < H && m[y * W + x]) {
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
    const id = ny * W + nx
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

/** 闭合折线化简：从离起点最远的点切成两段各自道格拉斯-普克（显式栈，长轮廓不爆调用栈） */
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
  const ring = pts.concat(pts[0], pts[1])
  const keep = new Uint8Array(n + 1)
  keep[0] = 1
  keep[far] = 1
  keep[n] = 1
  const stack: number[] = [0, far, far, n]
  while (stack.length) {
    const to = stack.pop() as number
    const from = stack.pop() as number
    const ax = ring[from * 2]
    const ay = ring[from * 2 + 1]
    const bx = ring[to * 2]
    const by = ring[to * 2 + 1]
    const len = Math.hypot(bx - ax, by - ay) || 1
    let worst = -1
    let at = -1
    for (let i = from + 1; i < to; i += 1) {
      const d = Math.abs((bx - ax) * (ay - ring[i * 2 + 1]) - (ax - ring[i * 2]) * (by - ay)) / len
      if (d > worst) {
        worst = d
        at = i
      }
    }
    if (at >= 0 && worst > eps) {
      keep[at] = 1
      stack.push(from, at, at, to)
    }
  }
  const out: number[] = []
  for (let i = 0; i < n; i += 1) if (keep[i]) out.push(pts[i * 2], pts[i * 2 + 1])
  return out
}

/** 周长 / √面积（圆 ≈ 3.5，越大越毛糙） */
function roughness(poly: number[]): number {
  const n = poly.length / 2
  let per = 0
  let area = 0
  for (let i = 0, j = n - 1; i < n; j = i, i += 1) {
    per += Math.hypot(poly[i * 2] - poly[j * 2], poly[i * 2 + 1] - poly[j * 2 + 1])
    area += poly[j * 2] * poly[i * 2 + 1] - poly[i * 2] * poly[j * 2 + 1]
  }
  return per / Math.sqrt(Math.max(1, Math.abs(area) / 2))
}

// ── 修边 ──────────────────────────────────────────────────────────────

/**
 * 一个粗多边形在一块裁块上修边。
 * @param rgba 裁块像素（W×H）
 * @param poly 粗多边形（裁块连续坐标）：修边从这条轮廓起步
 * @param f 一个分析像素 = 几个裁块像素
 * @param baseline 现在实际用的形状（裁块连续坐标；矩形 / 椭圆拟合的区域传它的四角 / 一圈采样点，poly 是区域原本的轮廓）。
 *   收不收按「新边比它好」判；不传 = 就是 poly
 * @returns 收了新边 → poly（裁块连续坐标，≤ REFINE_MAX_POINTS 个点）；没收 → poly: null + 原因（调用方保留原来的形状）
 */
export function refinePolygon(rgba: Uint8ClampedArray, W: number, H: number, poly: number[], f: number, edges: RefineEdges, baseline?: number[]): RefineResult {
  const N = W * H
  if (W < 8 || H < 8 || poly.length < 6 || !(f > 0) || rgba.length < N * 4) return { poly: null, reason: '裁块太小' }
  if (baseline && baseline.length < 6) return { poly: null, reason: '原形状不成形' }
  const p = fillPoly(poly, W, H)
  let area0 = 0
  for (let i = 0; i < N; i += 1) area0 += p[i]
  if (area0 < 16) return { poly: null, reason: '形状太小' }

  // 有符号距离（裁块像素，里面为正、零点在边上）
  const buf = chamfer(p, W, H, 1)
  const s = chamfer(p, W, H, 0)
  for (let i = 0; i < N; i += 1) s[i] = p[i] ? buf[i] - 0.5 : 0.5 - s[i]

  const w = BAND * f
  const ring = RING * f
  const r0 = REF_FROM * f
  const r1 = REF_TO * f
  // 采颜色的四圈：1 = 里（窄带内侧再往里 3 个分析像素）、2 = 外，4 / 8 = 校验用的更深里外两圈
  const cls = new Uint8Array(N)
  const counts = [0, 0, 0, 0]
  let c0 = 0
  let c1 = 0
  let c2 = 0
  let c3 = 0
  for (let i = 0; i < N; i += 1) {
    const v = s[i]
    let c = 0
    if (v > w && v <= w + ring) {
      c = 1
      c0 += 1
    } else if (v < -w && v >= -w - ring) {
      c = 2
      c1 += 1
    }
    if (v > r0 && v < r1) {
      c |= 4
      c2 += 1
    } else if (v < -r0 && v > -r1) {
      c |= 8
      c3 += 1
    }
    cls[i] = c
  }
  counts[0] = c0
  counts[1] = c1
  counts[2] = c2
  counts[3] = c3
  // 细长的形状没有那么深：里面一圈退成「离边 0.4 个窄带以上」，校验那圈退成「离边 1.5 个分析像素以上」
  if (counts[0] < 50) {
    const lo = Math.max(1, 0.4 * w)
    counts[0] = 0
    for (let i = 0; i < N; i += 1) {
      cls[i] = (cls[i] & ~1) | (s[i] > lo ? 1 : 0)
      counts[0] += cls[i] & 1
    }
  }
  if (counts[2] < 50) {
    counts[2] = 0
    for (let i = 0; i < N; i += 1) {
      cls[i] = (cls[i] & ~4) | (s[i] > 1.5 * f ? 4 : 0)
      if (cls[i] & 4) counts[2] += 1
    }
  }
  if (counts[0] < 8 || counts[1] < 8) return { poly: null, reason: '里外采不到颜色' }
  const [sin, sout, srefIn, srefOut] = pickRings(rgba, cls, N, counts, SAMPLE_CAP)

  const rnd = mulberry32(0x5eed1234)
  const model = colorModel(sin, sout, K, rnd)
  if (!model) return { poly: null, reason: '里外采不到颜色' }
  const ev = evCache(model)
  let right = 0
  for (let k = 0; k < sin.length; k += 3) if (evidence(model, sin[k], sin[k + 1], sin[k + 2]) > 0) right += 1
  let rightOut = 0
  for (let k = 0; k < sout.length; k += 3) if (evidence(model, sout[k], sout[k + 1], sout[k + 2]) < 0) rightOut += 1
  const sep = 0.5 * (right / Math.max(1, sin.length / 3) + rightOut / Math.max(1, sout.length / 3))

  // 分数场：窄带里按颜色 + 先验打分，窄带外就是粗遮罩（±1）
  const score = buf
  for (let i = 0; i < N; i += 1) {
    const v = s[i]
    if (v > w) score[i] = 1
    else if (v < -w) score[i] = -1
    else {
      const t = evidenceAt(ev, rgba, i) + PRIOR * (v / w)
      score[i] = t > 1 ? 1 : t < -1 ? -1 : t
    }
  }
  // 两个尺度平滑，都同意才改：细的贴边（三次盒滤波 ≈ 高斯），粗的（一次盒滤波，σ = 1.2 个分析像素）只认成片的偏差——
  // 整条边外扩了一圈这种两边都同意；门板边上一小口阴影、虚化背景里的噪声，粗尺度上抹平了，就不改
  const radiusOf = (sg: number, passes: number): number => Math.max(1, Math.round(Math.sqrt((12 * sg * sg) / passes + 1) / 2 - 0.5))
  const tmp = new Float32Array(N)
  const wide = Float32Array.from(score)
  boxBlur(score, tmp, W, H, radiusOf(Math.max(0.5, SMOOTH * f), 3), 3)
  boxBlur(wide, tmp, W, H, radiusOf(Math.max(1, SMOOTH_WIDE * f), 1), 1)
  const m = new Uint8Array(N)
  for (let i = 0; i < N; i += 1) {
    const a = score[i] > 0
    const b = wide[i] > 0
    m[i] = a === b ? (a ? 1 : 0) : p[i]
  }
  const { mask, count } = keepBest(m, p, W, H)
  if (count < 16) return { poly: null, reason: '修完没剩下' }

  // 轮廓 → 连续坐标（像素中心）；贴着原图边的点推到画外一个像素
  const ring0 = traceOuter(mask, W, H)
  if (ring0.length < 6) return { poly: null, reason: '轮廓太短' }
  const pts: number[] = new Array(ring0.length)
  for (let k = 0; k < ring0.length; k += 2) {
    const x = ring0[k]
    const y = ring0[k + 1]
    pts[k] = edges.left && x === 0 ? -1 : edges.right && x === W - 1 ? W + 1 : x + 0.5
    pts[k + 1] = edges.top && y === 0 ? -1 : edges.bottom && y === H - 1 ? H + 1 : y + 0.5
  }
  let eps = Math.max(0.6, EPS * f)
  let next = simplifyClosed(pts, eps)
  while (next.length / 2 > REFINE_MAX_POINTS && eps < 40) {
    eps *= 1.3
    next = simplifyClosed(pts, eps)
  }
  if (next.length < 6) return { poly: null, reason: '化简后不成形' }

  // 校验：里面贴边一圈（0.75 个分析像素）像外面的比例，新旧各量两套颜色（旧 = 现在实际用的形状）
  const q = fillPoly(next, W, H)
  const dq = chamfer(q, W, H, 1, tmp)
  const fw = FRINGE_W * f
  const old = baseline ? fillPoly(baseline, W, H) : p
  // 旧形状里面离边多远：就是起步那条轮廓时直接用 s（s + 0.5 = 倒角距离），否则另算一份
  const dOld = baseline ? chamfer(old, W, H, 1, wide) : null
  const refModel = colorModel(srefIn, srefOut, K, rnd)
  const evRef = refModel ? evCache(refModel) : null
  const haveRef = evRef !== null
  let nOld = 0
  let nNew = 0
  let gOld = 0
  let gNew = 0
  let hOld = 0
  let hNew = 0
  let aOld = 0
  let aNew = 0
  for (let i = 0; i < N; i += 1) {
    aOld += old[i]
    aNew += q[i]
  }
  for (let i = 0; i < N; i += 1) {
    const inOld = old[i] === 1 && (dOld ? dOld[i] : s[i] + 0.5) <= fw
    const inNew = q[i] === 1 && dq[i] <= fw
    if (!inOld && !inNew) continue
    const g = evidenceAt(ev, rgba, i) < 0 ? 1 : 0
    const h = evRef && evidenceAt(evRef, rgba, i) < 0 ? 1 : 0
    if (inOld) {
      nOld += 1
      gOld += g
      hOld += h
    }
    if (inNew) {
      nNew += 1
      gNew += g
      hNew += h
    }
  }
  if (!nOld || !nNew) return { poly: null, reason: '量不出贴边' }
  const r2 = (v: number): number => Math.round(v * 1000) / 1000
  const stats: RefineStats = {
    fringe: [r2(gOld / nOld), r2(gNew / nNew)],
    refFringe: haveRef ? [r2(hOld / nOld), r2(hNew / nNew)] : [-1, -1],
    // 毛不毛跟起步轮廓比（拟合成矩形的字母、花盆，本来就比矩形「毛」）
    rough: [r2(roughness(poly)), r2(roughness(next))],
    sep: r2(sep),
    points: next.length / 2,
    area: r2(aNew / Math.max(1, aOld))
  }
  if (stats.area < AREA_MIN || stats.area > AREA_MAX) return { poly: null, reason: '面积变化太大', stats }
  if (stats.fringe[1] > stats.fringe[0] - GAIN) return { poly: null, reason: '贴边没变好', stats }
  if (haveRef && stats.refFringe[1] > stats.refFringe[0] + REF_TOL) return { poly: null, reason: '换一套颜色量变差了', stats }
  if (stats.rough[1] > stats.rough[0] * ROUGH_MAX + ROUGH_ADD) return { poly: null, reason: '边变毛了', stats }
  return { poly: next, stats }
}
