/**
 * 跟踪 / 智能框选的算法核心：平面跟踪（特征点光流 + 单应）、人脸检测与跟随（YuNet）、GrabCut 抠图。
 *
 * 这里只认「一帧像素」和一个 opencv.js 实例，不碰解码、不碰 DOM —— Worker（cvWorker.ts）喂真视频帧，
 * 自检（tmp-audit/track-check.cjs）喂合成帧，两边跑的是同一份代码。
 *
 * 坐标：这一层全是**分析帧像素**（解码时缩到长边 640~960 的那张图），归一化留给调用方。
 */
import type { CvFaceDetector, CvLike, CvMat } from './cvTypes'
import type { MaskData } from '../../../../../../../packages/preview-engine/src/tracking'

export type GrayFrame = { w: number; h: number; data: Uint8Array }
export type RgbaFrame = { w: number; h: number; data: Uint8ClampedArray | Uint8Array }

type Mat3 = [number, number, number, number, number, number, number, number, number]
const IDENTITY: Mat3 = [1, 0, 0, 0, 1, 0, 0, 0, 1]

export function rgbaToGray(frame: RgbaFrame): GrayFrame {
  const n = frame.w * frame.h
  const out = new Uint8Array(n)
  const d = frame.data
  for (let i = 0, o = 0; i < n; i += 1, o += 4) out[i] = (d[o] * 77 + d[o + 1] * 150 + d[o + 2] * 29) >> 8
  return { w: frame.w, h: frame.h, data: out }
}

function grayMat(cv: CvLike, frame: GrayFrame): CvMat {
  const m = new cv.Mat(frame.h, frame.w, cv.CV_8UC1)
  m.data.set(frame.data)
  return m
}

function rgbaMat(cv: CvLike, frame: RgbaFrame): CvMat {
  const m = new cv.Mat(frame.h, frame.w, cv.CV_8UC4)
  m.data.set(frame.data)
  return m
}

function apply(m: Mat3, x: number, y: number): [number, number] {
  const w = m[6] * x + m[7] * y + m[8]
  const k = Math.abs(w) < 1e-12 ? 1e12 : 1 / w
  return [(m[0] * x + m[1] * y + m[2]) * k, (m[3] * x + m[4] * y + m[5]) * k]
}

function invert(m: Mat3): Mat3 | null {
  const [a, b, c, d, e, f, g, h, i] = m
  const A = e * i - f * h
  const B = -(d * i - f * g)
  const C = d * h - e * g
  const det = a * A + b * B + c * C
  if (!Number.isFinite(det) || Math.abs(det) < 1e-12) return null
  const k = 1 / det
  return [A * k, -(b * i - c * h) * k, (b * f - c * e) * k, B * k, (a * i - c * g) * k, -(a * f - c * d) * k, C * k, -(a * h - b * g) * k, (a * e - b * d) * k]
}

function mapQuadPx(m: Mat3, q: number[]): number[] {
  const out: number[] = []
  for (let i = 0; i < 4; i += 1) out.push(...apply(m, q[i * 2], q[i * 2 + 1]))
  return out
}

function signedArea(q: number[]): number {
  let s = 0
  for (let i = 0; i < 4; i += 1) {
    const j = (i + 1) % 4
    s += q[i * 2] * q[j * 2 + 1] - q[j * 2] * q[i * 2 + 1]
  }
  return s / 2
}

function convexQuad(q: number[]): boolean {
  if (q.length !== 8 || q.some((v) => !Number.isFinite(v))) return false
  let sign = 0
  for (let i = 0; i < 4; i += 1) {
    const a = i * 2
    const b = ((i + 1) % 4) * 2
    const c = ((i + 2) % 4) * 2
    const cross = (q[b] - q[a]) * (q[c + 1] - q[b + 1]) - (q[b + 1] - q[a + 1]) * (q[c] - q[b])
    if (Math.abs(cross) < 1e-9) continue
    const s = Math.sign(cross)
    if (sign === 0) sign = s
    else if (s !== sign) return false
  }
  return sign !== 0
}

/** 可复现的伪随机（RANSAC 抽样用）：同样的输入每次跑出同样的结果，自检才稳定。 */
function lcg(seed: number): () => number {
  let s = seed >>> 0 || 1
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

/** 把凸四边形涂进 w×h 的掩码（扫描线，每行求和四条边的交点） */
export function fillConvexQuad(mask: Uint8Array, w: number, h: number, quad: number[], value = 255): void {
  const ys = [quad[1], quad[3], quad[5], quad[7]]
  const y0 = Math.max(0, Math.floor(Math.min(...ys)))
  const y1 = Math.min(h - 1, Math.ceil(Math.max(...ys)))
  for (let y = y0; y <= y1; y += 1) {
    const cy = y + 0.5
    let lo = Infinity
    let hi = -Infinity
    for (let i = 0; i < 4; i += 1) {
      const ax = quad[i * 2]
      const ay = quad[i * 2 + 1]
      const bx = quad[((i + 1) % 4) * 2]
      const by = quad[((i + 1) % 4) * 2 + 1]
      if ((ay <= cy && by > cy) || (by <= cy && ay > cy)) {
        const x = ax + ((cy - ay) / (by - ay)) * (bx - ax)
        if (x < lo) lo = x
        if (x > hi) hi = x
      }
    }
    if (!(hi >= lo)) continue
    const xa = Math.max(0, Math.ceil(lo - 0.5))
    const xb = Math.min(w - 1, Math.floor(hi - 0.5))
    if (xb >= xa) mask.fill(value, y * w + xa, y * w + xb + 1)
  }
}

function shrinkQuad(q: number[], k: number): number[] {
  const cx = (q[0] + q[2] + q[4] + q[6]) / 4
  const cy = (q[1] + q[3] + q[5] + q[7]) / 4
  return q.map((v, i) => (i % 2 === 0 ? cx + (v - cx) * k : cy + (v - cy) * k))
}

// ---------------------------------------------------------------------------
// 平面跟踪
// ---------------------------------------------------------------------------

export type PlanarModel = 'perspective' | 'affine' | 'similarity' | 'translation'

/** 每种模型至少要几对点才去估计（比数学最少值多留余量，点太少时 RANSAC 不可信） */
const MIN_POINTS: Record<PlanarModel, number> = { perspective: 10, affine: 8, similarity: 5, translation: 3 }

export type PlanarStep = {
  /** 当帧区域四角（分析帧像素） */
  quad: number[]
  /** 这一帧估计成功（false = 沿用上一帧的区域，算跟丢） */
  ok: boolean
  inliers: number
  points: number
}

/**
 * 平面跟踪器（KLT + 单应）。
 *
 * - 参考帧上在区域里挑角点（goodFeaturesToTrack），之后逐帧金字塔 LK 光流跟这些点；
 * - 前后向一致性检查：正着跟过去、再倒着跟回来，回不到原位（> 1 像素）的点扔掉 ——
 *   遮挡、出画、落在弱纹理上的点几乎都死在这一步；
 * - 单应**直接从参考帧坐标估到当帧**（不是逐帧相乘）：逐帧乘的话每帧的小误差会一路累积成漂移；
 * - 每帧再对着参考帧校正一次（refine）：把当帧拉回参考帧坐标、和参考帧本身比，消掉逐帧光流的累积漂移；
 * - RANSAC 剔除外点，外点不再跟；剩下的点不够了，就在当前区域里补点
 *   （新点的参考帧坐标用当前单应的逆算回去）；
 * - 算出来的四边形翻折、面积暴涨暴缩、一帧跳太远 → 这一帧不认，沿用上一帧，记为跟丢。
 */
export class PlanarTracker {
  private prev: CvMat | null = null
  /** 参考帧本身（去漂移校正用），跟踪器活多久它就留多久 */
  private refGray: CvMat | null = null
  private ref: number[] = []
  private cur: number[] = []
  private H: Mat3 = IDENTITY
  private refQuad: number[] = []
  private lastQuad: number[] = []
  private initial = 0
  private readonly maxPoints: number
  private readonly minDist: number
  private readonly fbLimit: number
  private readonly ransac: number
  private readonly rand = lcg(12345)

  constructor(
    private readonly cv: CvLike,
    private readonly opts: { model: PlanarModel; w: number; h: number; maxPoints?: number }
  ) {
    const long = Math.max(opts.w, opts.h)
    this.maxPoints = opts.maxPoints ?? 400
    this.minDist = Math.max(4, long * 0.009)
    // 前后向误差门限、RANSAC 重投影门限都按分析帧尺寸缩放（960 长边时约 1 / 2.9 像素）
    this.fbLimit = Math.max(0.6, long / 960)
    this.ransac = Math.max(1.5, (long / 960) * 2.9)
  }

  get pointCount(): number {
    return this.cur.length / 2
  }

  /**
   * 在参考帧上选区域、挑点。返回挑到的点数（太少说明区域里没有纹理，跟不住）。
   * `featureMask`（w×h，非 0 = 可以挑点）：自定义抠像传主体遮罩进来，只在主体上挑，
   * 外框里的背景点不参与（人在动、背景不动时，背景点会把框拖住）。
   */
  start(frame: GrayFrame, quad: number[], featureMask?: Uint8Array | null): number {
    this.dispose()
    this.prev = grayMat(this.cv, frame)
    this.refGray = grayMat(this.cv, frame)
    this.refQuad = quad.slice()
    this.lastQuad = quad.slice()
    this.H = IDENTITY
    let pts = this.detect(this.prev, quad, [], this.maxPoints, featureMask)
    // 主体上纹理太少（纯色衣服）：退回整个外框里挑
    if (featureMask && pts.length / 2 < 16) pts = this.detect(this.prev, quad, [], this.maxPoints)
    this.ref = pts.slice()
    this.cur = pts.slice()
    this.initial = pts.length / 2
    return this.initial
  }

  /** 在四边形（略收一点，避开边缘上属于背景的点）里挑角点，避开已有点附近 */
  private detect(gray: CvMat, quad: number[], existing: number[], want: number, featureMask?: Uint8Array | null): number[] {
    if (want <= 0) return []
    const { cv } = this
    const w = gray.cols
    const h = gray.rows
    const maskData = new Uint8Array(w * h)
    fillConvexQuad(maskData, w, h, shrinkQuad(quad, 0.96))
    if (featureMask && featureMask.length === w * h) {
      for (let i = 0; i < w * h; i += 1) if (!featureMask[i]) maskData[i] = 0
    }
    const r = Math.ceil(this.minDist)
    for (let i = 0; i < existing.length; i += 2) {
      const px = Math.round(existing[i])
      const py = Math.round(existing[i + 1])
      for (let y = Math.max(0, py - r); y <= Math.min(h - 1, py + r); y += 1) {
        for (let x = Math.max(0, px - r); x <= Math.min(w - 1, px + r); x += 1) maskData[y * w + x] = 0
      }
    }
    const mask = new cv.Mat(h, w, cv.CV_8UC1)
    const corners = new cv.Mat()
    try {
      mask.data.set(maskData)
      cv.goodFeaturesToTrack(gray, corners, Math.max(1, Math.round(want)), 0.004, this.minDist, mask, 7, false, 0.04)
      return Array.from(corners.data32F.subarray(0, corners.rows * 2))
    } catch {
      return []
    } finally {
      mask.delete()
      corners.delete()
    }
  }

  /**
   * 前后向 LK：from 图上的点 pts 跟到 to 图上。
   * 返回保住的点在 to 图上的位置（以及它们在输入里的序号），出画 / 回不到原位的丢掉。
   * `init`：to 图上的初始猜测（同长度）；给了就从猜测处开始找（OPTFLOW_USE_INITIAL_FLOW 的效果，这里靠
   * 预先把 to 图对齐来实现，见 refine）。
   */
  private lk(from: CvMat, to: CvMat, pts: number[], levels: number, maxMove = Infinity): { idx: number[]; at: number[] } {
    const { cv } = this
    const n = pts.length / 2
    const out = { idx: [] as number[], at: [] as number[] }
    if (n === 0) return out
    const p0 = cv.matFromArray(n, 1, cv.CV_32FC2, pts)
    const p1 = new cv.Mat()
    const st = new cv.Mat()
    const err = new cv.Mat()
    const pb = new cv.Mat()
    const st2 = new cv.Mat()
    const err2 = new cv.Mat()
    try {
      const win = new cv.Size(21, 21)
      const crit = new cv.TermCriteria(cv.TermCriteria_COUNT + cv.TermCriteria_EPS, 30, 0.01)
      cv.calcOpticalFlowPyrLK(from, to, p0, p1, st, err, win, levels, crit)
      cv.calcOpticalFlowPyrLK(to, from, p1, pb, st2, err2, win, levels, crit)
      const W = to.cols
      const Hh = to.rows
      const lim = this.fbLimit * this.fbLimit
      for (let i = 0; i < n; i += 1) {
        if (!st.data[i] || !st2.data[i]) continue
        const x = p1.data32F[i * 2]
        const y = p1.data32F[i * 2 + 1]
        if (!(x >= 1 && y >= 1 && x < W - 1 && y < Hh - 1)) continue
        const dx = pb.data32F[i * 2] - pts[i * 2]
        const dy = pb.data32F[i * 2 + 1] - pts[i * 2 + 1]
        if (dx * dx + dy * dy > lim) continue
        if (Math.hypot(x - pts[i * 2], y - pts[i * 2 + 1]) > maxMove) continue
        out.idx.push(i)
        out.at.push(x, y)
      }
      return out
    } finally {
      p0.delete()
      p1.delete()
      st.delete()
      err.delete()
      pb.delete()
      st2.delete()
      err2.delete()
    }
  }

  /** 估计模型并只留内点；四边形不可信就返回 null */
  private fit(ref: number[], cur: number[]): { H: Mat3; quad: number[]; ref: number[]; cur: number[] } | null {
    if (cur.length / 2 < MIN_POINTS[this.opts.model]) return null
    const est = this.estimate(ref, cur)
    if (!est) return null
    const quad = mapQuadPx(est.H, this.refQuad)
    if (!this.sane(quad)) return null
    const r: number[] = []
    const c: number[] = []
    for (let i = 0; i < est.inliers.length; i += 1) {
      if (!est.inliers[i]) continue
      r.push(ref[i * 2], ref[i * 2 + 1])
      c.push(cur[i * 2], cur[i * 2 + 1])
    }
    if (c.length / 2 < MIN_POINTS[this.opts.model]) return null
    return { H: est.H, quad, ref: r, cur: c }
  }

  /**
   * 对着参考帧校正（去漂移）：把当帧按估出来的单应「拉回」参考帧坐标系，
   * 再和参考帧本身做一次 LK —— 单应准的话两张图几乎重合，残差就是逐帧光流攒下来的漂移。
   * 用「参考点 → 当帧位置」重新估一次模型。逐帧光流的误差每帧都在累积，这一步让它归零。
   * 外观变了（光线、遮挡）对不上的点会被前后向检查和 RANSAC 去掉；整体对不上就返回 null，沿用光流的结果。
   */
  private refine(next: CvMat, H: Mat3, refPts: number[]): { H: Mat3; quad: number[]; ref: number[]; cur: number[] } | null {
    const { cv } = this
    if (!this.refGray || refPts.length / 2 < MIN_POINTS[this.opts.model]) return null
    const warped = new cv.Mat()
    const M = cv.matFromArray(3, 3, cv.CV_64F, H)
    try {
      // WARP_INVERSE_MAP：warped(x) = next(H·x)，即当帧内容摆回参考帧坐标
      cv.warpPerspective(next, warped, M, new cv.Size(this.refGray.cols, this.refGray.rows), cv.INTER_LINEAR + cv.WARP_INVERSE_MAP, cv.BORDER_CONSTANT, new cv.Scalar(0))
      const hit = this.lk(this.refGray, warped, refPts, 2, Math.max(4, this.fbLimit * 8))
      const ref: number[] = []
      const cur: number[] = []
      for (let k = 0; k < hit.idx.length; k += 1) {
        const i = hit.idx[k]
        const [x, y] = apply(H, hit.at[k * 2], hit.at[k * 2 + 1])
        ref.push(refPts[i * 2], refPts[i * 2 + 1])
        cur.push(x, y)
      }
      // 至少一半的点要对得上，否则说明外观已经变了，不拿它校正
      if (ref.length < refPts.length * 0.5) return null
      return this.fit(ref, cur)
    } catch {
      return null
    } finally {
      warped.delete()
      M.delete()
    }
  }

  step(frame: GrayFrame): PlanarStep {
    const next = grayMat(this.cv, frame)
    const minPts = MIN_POINTS[this.opts.model]
    try {
      // 1) 逐帧光流：上一帧 → 这一帧
      let flow: ReturnType<PlanarTracker['fit']> = null
      if (this.prev && this.cur.length / 2 >= minPts) {
        const hit = this.lk(this.prev, next, this.cur, 3)
        const ref: number[] = []
        for (const i of hit.idx) ref.push(this.ref[i * 2], this.ref[i * 2 + 1])
        flow = this.fit(ref, hit.at)
      }
      // 2) 对着参考帧校正。光流这帧没算出来时用上一帧的单应当初值试一次 —— 短暂模糊 / 遮挡之后能接回来
      const guess = flow ? flow.H : this.H
      const fixed = this.refine(next, guess, flow ? flow.ref : this.ref)
      const best = fixed ?? flow
      const ok = Boolean(best)
      if (best) {
        this.H = best.H
        this.lastQuad = best.quad
        this.ref = best.ref
        this.cur = best.cur
      } else {
        // 这一帧不认：点集作废，下面在上一帧的区域里重新补点（参考坐标按上一个可信的单应算回去）
        this.ref = []
        this.cur = []
      }
      const inliers = this.cur.length / 2
      if (inliers < Math.max(minPts * 3, this.initial * 0.5)) {
        const inv = invert(this.H)
        if (inv) {
          const fresh = this.detect(next, this.lastQuad, this.cur, this.maxPoints - inliers)
          for (let i = 0; i < fresh.length; i += 2) {
            const [rx, ry] = apply(inv, fresh[i], fresh[i + 1])
            if (!Number.isFinite(rx) || !Number.isFinite(ry)) continue
            this.ref.push(rx, ry)
            this.cur.push(fresh[i], fresh[i + 1])
          }
        }
      }
      this.prev?.delete()
      this.prev = next
      return { quad: this.lastQuad.slice(), ok, inliers, points: this.cur.length / 2 }
    } catch (error) {
      next.delete()
      throw error
    }
  }

  /** 新四边形可不可信：凸、面积在参考帧的 1/25~25 倍之间、一帧之内没跳出半个区域那么远 */
  private sane(q: number[]): boolean {
    if (!convexQuad(q)) return false
    const a0 = Math.abs(signedArea(this.refQuad))
    const a1 = Math.abs(signedArea(q))
    if (!(a1 > 1) || a1 > a0 * 25 || a1 < a0 / 25) return false
    const diag = Math.hypot(this.lastQuad[4] - this.lastQuad[0], this.lastQuad[5] - this.lastQuad[1])
    const limit = diag * 0.6 + Math.max(this.opts.w, this.opts.h) * 0.02
    for (let i = 0; i < 8; i += 2) {
      if (Math.hypot(q[i] - this.lastQuad[i], q[i + 1] - this.lastQuad[i + 1]) > limit) return false
    }
    return true
  }

  private estimate(ref: number[], cur: number[]): { H: Mat3; inliers: Uint8Array } | null {
    const { cv } = this
    const n = ref.length / 2
    const model = this.opts.model
    if (model === 'translation') return this.estimateTranslation(ref, cur)
    if (model === 'similarity') return this.estimateSimilarity(ref, cur)
    const a = cv.matFromArray(n, 1, cv.CV_32FC2, ref)
    const b = cv.matFromArray(n, 1, cv.CV_32FC2, cur)
    const mask = new cv.Mat()
    let out: CvMat | null = null
    try {
      if (model === 'perspective') {
        out = cv.findHomography(a, b, cv.RANSAC, this.ransac, mask, 2000, 0.995)
        if (!out || out.empty() || out.rows !== 3 || out.cols !== 3) return null
        const H = Array.from(out.data64F.subarray(0, 9)) as Mat3
        if (H.some((v) => !Number.isFinite(v)) || Math.abs(H[8]) < 1e-12) return null
        const k = 1 / H[8]
        return { H: H.map((v) => v * k) as Mat3, inliers: Uint8Array.from(mask.data.subarray(0, n)) }
      }
      out = cv.estimateAffine2D(a, b, mask, cv.RANSAC, this.ransac, 2000, 0.99, 10)
      if (!out || out.empty() || out.rows !== 2 || out.cols !== 3) return null
      const m = out.data64F
      const H: Mat3 = [m[0], m[1], m[2], m[3], m[4], m[5], 0, 0, 1]
      if (H.some((v) => !Number.isFinite(v))) return null
      return { H, inliers: Uint8Array.from(mask.data.subarray(0, n)) }
    } catch {
      return null
    } finally {
      a.delete()
      b.delete()
      mask.delete()
      out?.delete()
    }
  }

  /** 只平移：位移取中位数，离中位数太远的算外点 */
  private estimateTranslation(ref: number[], cur: number[]): { H: Mat3; inliers: Uint8Array } | null {
    const n = ref.length / 2
    const dx: number[] = []
    const dy: number[] = []
    for (let i = 0; i < n; i += 1) {
      dx.push(cur[i * 2] - ref[i * 2])
      dy.push(cur[i * 2 + 1] - ref[i * 2 + 1])
    }
    const med = (v: number[]): number => {
      const s = [...v].sort((p, q) => p - q)
      return s[Math.floor(s.length / 2)]
    }
    const mx = med(dx)
    const my = med(dy)
    const inliers = new Uint8Array(n)
    let sx = 0
    let sy = 0
    let k = 0
    for (let i = 0; i < n; i += 1) {
      if (Math.hypot(dx[i] - mx, dy[i] - my) > this.ransac) continue
      inliers[i] = 1
      sx += dx[i]
      sy += dy[i]
      k += 1
    }
    if (k < 3) return null
    return { H: [1, 0, sx / k, 0, 1, sy / k, 0, 0, 1], inliers }
  }

  /**
   * 相似变换（位移 + 等比缩放 + 旋转）：opencv.js 没编进 estimateAffinePartial2D，自己做。
   * 复数写法 z' = a·z + b：两点定一个模型做 RANSAC，再拿全部内点做最小二乘。
   */
  private estimateSimilarity(ref: number[], cur: number[]): { H: Mat3; inliers: Uint8Array } | null {
    const n = ref.length / 2
    const thr2 = this.ransac * this.ransac
    const fit = (idx: number[]): [number, number, number, number] | null => {
      let rx = 0
      let ry = 0
      let cx = 0
      let cy = 0
      for (const i of idx) {
        rx += ref[i * 2]
        ry += ref[i * 2 + 1]
        cx += cur[i * 2]
        cy += cur[i * 2 + 1]
      }
      const m = idx.length
      rx /= m
      ry /= m
      cx /= m
      cy /= m
      let num0 = 0
      let num1 = 0
      let den = 0
      for (const i of idx) {
        const ax = ref[i * 2] - rx
        const ay = ref[i * 2 + 1] - ry
        const bx = cur[i * 2] - cx
        const by = cur[i * 2 + 1] - cy
        // (b)(a*) 的实部 / 虚部
        num0 += bx * ax + by * ay
        num1 += by * ax - bx * ay
        den += ax * ax + ay * ay
      }
      if (den < 1e-9) return null
      const ar = num0 / den
      const ai = num1 / den
      return [ar, ai, cx - (ar * rx - ai * ry), cy - (ai * rx + ar * ry)]
    }
    const inliersOf = (p: [number, number, number, number]): Uint8Array => {
      const out = new Uint8Array(n)
      for (let i = 0; i < n; i += 1) {
        const x = p[0] * ref[i * 2] - p[1] * ref[i * 2 + 1] + p[2]
        const y = p[1] * ref[i * 2] + p[0] * ref[i * 2 + 1] + p[3]
        const ex = x - cur[i * 2]
        const ey = y - cur[i * 2 + 1]
        if (ex * ex + ey * ey <= thr2) out[i] = 1
      }
      return out
    }
    let best: Uint8Array | null = null
    let bestCount = 0
    for (let it = 0; it < 200; it += 1) {
      const i = Math.floor(this.rand() * n)
      let j = Math.floor(this.rand() * n)
      if (j === i) j = (i + 1) % n
      const p = fit([i, j])
      if (!p) continue
      const inl = inliersOf(p)
      let count = 0
      for (let k = 0; k < n; k += 1) count += inl[k]
      if (count > bestCount) {
        bestCount = count
        best = inl
        if (count > n * 0.9) break
      }
    }
    if (!best || bestCount < 3) return null
    const idx: number[] = []
    for (let i = 0; i < n; i += 1) if (best[i]) idx.push(i)
    const p = fit(idx)
    if (!p) return null
    return { H: [p[0], -p[1], p[2], p[1], p[0], p[3], 0, 0, 1], inliers: inliersOf(p) }
  }

  dispose(): void {
    this.prev?.delete()
    this.prev = null
    this.refGray?.delete()
    this.refGray = null
  }
}

// ---------------------------------------------------------------------------
// 人脸
// ---------------------------------------------------------------------------

/** 一张脸（分析帧像素）。lm = 五个关键点：右眼、左眼、鼻尖、右嘴角、左嘴角（人物自己的左右） */
export type FaceBox = { x: number; y: number; w: number; h: number; score: number; lm: number[] }

/** YuNet 检测器：模型文件要先写进 opencv.js 的虚拟文件系统（见 cvWorker 的 loadFaceModel） */
export function createFaceDetector(cv: CvLike, modelPath: string): CvFaceDetector {
  return new cv.FaceDetectorYN(modelPath, '', new cv.Size(320, 320), 0.55, 0.3, 50, 0, 0)
}

/**
 * 在一帧（或其中一块 roi）里找脸。roi 内的图缩到长边 maxSide 再送模型 ——
 * 跟随时只在上一帧脸的周围找，缩到 320 就够，比整帧检测快好几倍。
 */
export function detectFaces(
  cv: CvLike,
  det: CvFaceDetector,
  frame: RgbaFrame,
  roi: { x: number; y: number; w: number; h: number } | null = null,
  maxSide = 640
): FaceBox[] {
  const src = rgbaMat(cv, frame)
  let region: CvMat | null = null
  const small = new cv.Mat()
  const bgr = new cv.Mat()
  const faces = new cv.Mat()
  try {
    let ox = 0
    let oy = 0
    let view = src
    if (roi) {
      const x0 = Math.max(0, Math.floor(roi.x))
      const y0 = Math.max(0, Math.floor(roi.y))
      const x1 = Math.min(frame.w, Math.ceil(roi.x + roi.w))
      const y1 = Math.min(frame.h, Math.ceil(roi.y + roi.h))
      if (x1 - x0 < 16 || y1 - y0 < 16) return []
      region = src.roi(new cv.Rect(x0, y0, x1 - x0, y1 - y0))
      view = region
      ox = x0
      oy = y0
    }
    const scale = Math.min(1, maxSide / Math.max(view.cols, view.rows))
    const w = Math.max(16, Math.round(view.cols * scale))
    const h = Math.max(16, Math.round(view.rows * scale))
    cv.resize(view, small, new cv.Size(w, h), 0, 0, cv.INTER_AREA)
    cv.cvtColor(small, bgr, cv.COLOR_RGBA2BGR)
    det.setInputSize(new cv.Size(w, h))
    det.detect(bgr, faces)
    const out: FaceBox[] = []
    const sx = view.cols / w
    const sy = view.rows / h
    for (let r = 0; r < faces.rows; r += 1) {
      const row = faces.data32F.subarray(r * faces.cols, (r + 1) * faces.cols)
      if (row.length < 15) continue
      const lm: number[] = []
      for (let k = 0; k < 5; k += 1) lm.push(ox + row[4 + k * 2] * sx, oy + row[5 + k * 2] * sy)
      out.push({ x: ox + row[0] * sx, y: oy + row[1] * sy, w: row[2] * sx, h: row[3] * sy, score: row[14], lm })
    }
    return out.filter((f) => f.w > 2 && f.h > 2)
  } finally {
    region?.delete()
    src.delete()
    small.delete()
    bgr.delete()
    faces.delete()
  }
}

export function faceIou(a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }): number {
  const x0 = Math.max(a.x, b.x)
  const y0 = Math.max(a.y, b.y)
  const x1 = Math.min(a.x + a.w, b.x + b.w)
  const y1 = Math.min(a.y + a.h, b.y + b.h)
  const inter = Math.max(0, x1 - x0) * Math.max(0, y1 - y0)
  const union = a.w * a.h + b.w * b.h - inter
  return union > 0 ? inter / union : 0
}

/** 从候选里挑「还是上一帧那张脸」的：重叠最多 / 中心最近，尺寸不能突变 */
export function pickSameFace(faces: FaceBox[], last: FaceBox): FaceBox | null {
  let best: FaceBox | null = null
  let bestScore = -Infinity
  const size = Math.max(last.w, last.h)
  for (const f of faces) {
    const iou = faceIou(f, last)
    const dc = Math.hypot(f.x + f.w / 2 - (last.x + last.w / 2), f.y + f.h / 2 - (last.y + last.h / 2)) / size
    const ratio = (f.w * f.h) / Math.max(1, last.w * last.h)
    if (iou < 0.1 && (dc > 0.8 || ratio < 0.45 || ratio > 2.2)) continue
    const score = iou + (1 - Math.min(1, dc)) * 0.5 + f.score * 0.1
    if (score > bestScore) {
      bestScore = score
      best = f
    }
  }
  return best
}

/**
 * 逐帧跟一张脸：先在上一帧脸周围的小块里找（快），找不到再整帧找；连续找不到就记跟丢，
 * 搜索范围逐帧放大（人走出去又回来也能接上）。
 */
export class FaceFollower {
  private last: FaceBox
  private missing = 0

  constructor(
    private readonly cv: CvLike,
    private readonly det: CvFaceDetector,
    seed: FaceBox
  ) {
    this.last = seed
  }

  step(frame: RgbaFrame): FaceBox | null {
    const last = this.last
    const size = Math.max(last.w, last.h)
    const half = size * (1.4 + Math.min(this.missing, 6) * 0.35)
    const cx = last.x + last.w / 2
    const cy = last.y + last.h / 2
    let hit = pickSameFace(detectFaces(this.cv, this.det, frame, { x: cx - half, y: cy - half, w: half * 2, h: half * 2 }, 320), last)
    if (!hit) hit = pickSameFace(detectFaces(this.cv, this.det, frame, null, 640), last)
    if (hit) {
      this.last = hit
      this.missing = 0
      return hit
    }
    this.missing += 1
    return null
  }
}

/** 脸的位姿：中心、大小、倾斜角（两眼连线） */
export type FacePose = { cx: number; cy: number; size: number; angle: number }

export function facePose(f: FaceBox): FacePose {
  const angle = f.lm.length >= 4 ? Math.atan2(f.lm[3] - f.lm[1], f.lm[2] - f.lm[0]) : 0
  return { cx: f.x + f.w / 2, cy: f.y + f.h / 2, size: (f.w + f.h) / 2, angle: Number.isFinite(angle) ? angle : 0 }
}

/**
 * 逐帧位姿 → 逐帧区域四角。
 *
 * 1. 没检测到的帧：两头都有好帧就线性插值，否则沿用最近的好帧（都记为跟丢）；
 * 2. 位姿做高斯平滑（检测框本身每帧会抖 2~3%，不平滑的话马赛克会跟着「呼吸」）；
 * 3. 每帧相对参考帧做相似变换：q' = c_t + (s_t / s_ref)·R(θ_t − θ_ref)·(q − c_ref)。
 */
export function faceTrackQuads(
  poses: Array<FacePose | null>,
  refIndex: number,
  regionPx: number[],
  sigma = 1.5
): { quads: number[][]; lost: Uint8Array } | null {
  const n = poses.length
  const lost = new Uint8Array(n)
  const good: number[] = []
  for (let i = 0; i < n; i += 1) {
    if (poses[i]) good.push(i)
    else lost[i] = 1
  }
  if (!good.length || !poses[refIndex]) return null
  const filled: FacePose[] = new Array(n)
  let gi = 0
  for (let i = 0; i < n; i += 1) {
    const p = poses[i]
    if (p) {
      filled[i] = { ...p }
      continue
    }
    while (gi < good.length - 1 && good[gi + 1] < i) gi += 1
    const a = good[gi] < i ? good[gi] : -1
    const bIdx = good.findIndex((g) => g > i)
    const b = bIdx >= 0 ? good[bIdx] : -1
    if (a >= 0 && b >= 0) {
      const pa = poses[a] as FacePose
      const pb = poses[b] as FacePose
      const t = (i - a) / (b - a)
      let da = pb.angle - pa.angle
      while (da > Math.PI) da -= Math.PI * 2
      while (da < -Math.PI) da += Math.PI * 2
      filled[i] = {
        cx: pa.cx + (pb.cx - pa.cx) * t,
        cy: pa.cy + (pb.cy - pa.cy) * t,
        size: pa.size + (pb.size - pa.size) * t,
        angle: pa.angle + da * t
      }
    } else {
      filled[i] = { ...(poses[a >= 0 ? a : b] as FacePose) }
    }
  }
  // 角度解卷绕，免得 ±π 附近平均出一个反方向
  for (let i = 1; i < n; i += 1) {
    let d = filled[i].angle - filled[i - 1].angle
    while (d > Math.PI) d -= Math.PI * 2
    while (d < -Math.PI) d += Math.PI * 2
    filled[i].angle = filled[i - 1].angle + d
  }
  const smooth: FacePose[] = new Array(n)
  const radius = Math.max(0, Math.ceil(sigma * 2.5))
  for (let i = 0; i < n; i += 1) {
    if (sigma <= 0) {
      smooth[i] = filled[i]
      continue
    }
    let w = 0
    const acc = { cx: 0, cy: 0, size: 0, angle: 0 }
    for (let d = -radius; d <= radius; d += 1) {
      const j = i + d
      if (j < 0 || j >= n) continue
      const k = Math.exp(-(d * d) / (2 * sigma * sigma)) * (lost[j] ? 0.25 : 1)
      acc.cx += filled[j].cx * k
      acc.cy += filled[j].cy * k
      acc.size += filled[j].size * k
      acc.angle += filled[j].angle * k
      w += k
    }
    smooth[i] = { cx: acc.cx / w, cy: acc.cy / w, size: acc.size / w, angle: acc.angle / w }
  }
  const ref = smooth[refIndex]
  const quads: number[][] = []
  for (let i = 0; i < n; i += 1) {
    const p = smooth[i]
    const s = p.size / Math.max(1e-6, ref.size)
    const th = p.angle - ref.angle
    const c = Math.cos(th) * s
    const sn = Math.sin(th) * s
    const q: number[] = []
    for (let k = 0; k < 4; k += 1) {
      const dx = regionPx[k * 2] - ref.cx
      const dy = regionPx[k * 2 + 1] - ref.cy
      q.push(p.cx + c * dx - sn * dy, p.cy + sn * dx + c * dy)
    }
    quads.push(q)
  }
  return { quads, lost }
}

// ---------------------------------------------------------------------------
// 智能框选（GrabCut）
// ---------------------------------------------------------------------------

export type GrabCutInput = {
  /** 框（源画面归一化 x0, y0, x1, y1）；没有就只靠笔迹 */
  rect: [number, number, number, number] | null
  /** 前景 / 背景笔迹（归一化） */
  fg: Array<Array<[number, number]>>
  bg: Array<Array<[number, number]>>
  /** 笔刷半径（以源画面短边为 1） */
  brush: number
  iterations?: number
  /** 抠图区域缩到的长边上限（GrabCut 耗时和像素数成正比） */
  maxSide?: number
}

function strokeBounds(list: Array<Array<[number, number]>>): [number, number, number, number] | null {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const s of list) {
    for (const [x, y] of s) {
      x0 = Math.min(x0, x)
      y0 = Math.min(y0, y)
      x1 = Math.max(x1, x)
      y1 = Math.max(y1, y)
    }
  }
  return x1 >= x0 ? [x0, y0, x1, y1] : null
}

/** 在 w×h 的标签图上沿笔迹涂一条粗线（px 坐标的函数由调用方给） */
function paintStroke(
  labels: Uint8Array,
  w: number,
  h: number,
  points: Array<[number, number]>,
  toPx: (p: [number, number]) => [number, number],
  radius: number,
  value: number
): void {
  const r = Math.max(1, radius)
  for (let i = 0; i < points.length; i += 1) {
    const [ax, ay] = toPx(points[i])
    const [bx, by] = toPx(points[Math.min(points.length - 1, i + 1)])
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / Math.max(1, r * 0.5)))
    for (let s = 0; s <= steps; s += 1) {
      const cx = ax + ((bx - ax) * s) / steps
      const cy = ay + ((by - ay) * s) / steps
      for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(h - 1, Math.ceil(cy + r)); y += 1) {
        for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(w - 1, Math.ceil(cx + r)); x += 1) {
          if ((x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r) labels[y * w + x] = value
        }
      }
    }
  }
}

/** 4 邻域连通块标号（-1 = 背景），返回每块的像素数 */
function components(bits: Uint8Array, w: number, h: number): { label: Int32Array; sizes: number[] } {
  const label = new Int32Array(w * h).fill(-1)
  const sizes: number[] = []
  const queue = new Int32Array(w * h)
  for (let i = 0; i < w * h; i += 1) {
    if (!bits[i] || label[i] >= 0) continue
    const id = sizes.length
    let head = 0
    let tail = 0
    queue[tail++] = i
    label[i] = id
    let size = 0
    while (head < tail) {
      const p = queue[head++]
      size += 1
      const x = p % w
      const y = (p - x) / w
      if (x > 0 && bits[p - 1] && label[p - 1] < 0) {
        label[p - 1] = id
        queue[tail++] = p - 1
      }
      if (x < w - 1 && bits[p + 1] && label[p + 1] < 0) {
        label[p + 1] = id
        queue[tail++] = p + 1
      }
      if (y > 0 && bits[p - w] && label[p - w] < 0) {
        label[p - w] = id
        queue[tail++] = p - w
      }
      if (y < h - 1 && bits[p + w] && label[p + w] < 0) {
        label[p + w] = id
        queue[tail++] = p + w
      }
    }
    sizes.push(size)
  }
  return { label, sizes }
}

/**
 * 整理 GrabCut 的结果：
 * - 只留和前景笔迹相连的块（没有笔迹就留最大块，以及不小于它 15% 的块）—— 去掉背景里的零星误判；
 * - 补洞：前景包住的、碰不到边的背景小块填上（眼镜反光、衣服花纹常被挖空）；
 * - 3×3 多数表决磨一遍锯齿。
 */
export function cleanMask(bits: Uint8Array, w: number, h: number, keepSeeds: Uint8Array | null): Uint8Array {
  const { label, sizes } = components(bits, w, h)
  if (!sizes.length) return bits
  const keep = new Uint8Array(sizes.length)
  let seeded = false
  if (keepSeeds) {
    for (let i = 0; i < w * h; i += 1) {
      if (keepSeeds[i] && label[i] >= 0) {
        keep[label[i]] = 1
        seeded = true
      }
    }
  }
  if (!seeded) {
    const max = Math.max(...sizes)
    sizes.forEach((s, id) => {
      if (s >= max * 0.15) keep[id] = 1
    })
  }
  const out = new Uint8Array(w * h)
  for (let i = 0; i < w * h; i += 1) if (label[i] >= 0 && keep[label[i]]) out[i] = 1
  // 补洞：从边上能走到的背景才是真背景
  const inv = new Uint8Array(w * h)
  for (let i = 0; i < w * h; i += 1) inv[i] = out[i] ? 0 : 1
  const holes = components(inv, w, h)
  const touches = new Uint8Array(holes.sizes.length)
  for (let x = 0; x < w; x += 1) {
    if (holes.label[x] >= 0) touches[holes.label[x]] = 1
    const b = (h - 1) * w + x
    if (holes.label[b] >= 0) touches[holes.label[b]] = 1
  }
  for (let y = 0; y < h; y += 1) {
    const l = y * w
    const r = y * w + w - 1
    if (holes.label[l] >= 0) touches[holes.label[l]] = 1
    if (holes.label[r] >= 0) touches[holes.label[r]] = 1
  }
  let area = 0
  for (let i = 0; i < w * h; i += 1) area += out[i]
  for (let i = 0; i < w * h; i += 1) {
    const id = holes.label[i]
    if (id >= 0 && !touches[id] && holes.sizes[id] < area * 0.3) out[i] = 1
  }
  const smooth = new Uint8Array(w * h)
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      let s = 0
      let c = 0
      for (let dy = -1; dy <= 1; dy += 1) {
        const yy = y + dy
        if (yy < 0 || yy >= h) continue
        for (let dx = -1; dx <= 1; dx += 1) {
          const xx = x + dx
          if (xx < 0 || xx >= w) continue
          s += out[yy * w + xx]
          c += 1
        }
      }
      smooth[y * w + x] = s * 2 > c ? 1 : 0
    }
  }
  return smooth
}

/**
 * 智能框选：框 → GrabCut 按颜色模型把框里的主体分出来；再画前景 / 背景笔就在上一次的基础上修。
 *
 * 只抠框（或笔迹外框）外扩一圈的那一块，缩到长边 `maxSide` —— GrabCut 每轮都要跑一次图割，
 * 整帧 1080p 要好几秒，裁剪 + 缩小后几百毫秒。结果是这一块上的二值遮罩，引擎画的时候再放大羽化。
 */
export function grabCutMask(cv: CvLike, frame: RgbaFrame, input: GrabCutInput): MaskData | null {
  const W = frame.w
  const H = frame.h
  const strokes = [...input.fg, ...input.bg]
  let roi: [number, number, number, number]
  if (input.rect) {
    const [x0, y0, x1, y1] = input.rect
    const mx = (x1 - x0) * 0.15 + 0.01
    const my = (y1 - y0) * 0.15 + 0.01
    roi = [x0 - mx, y0 - my, x1 + mx, y1 + my]
  } else {
    const b = strokeBounds(input.fg.length ? strokes : [])
    if (!b) return null
    const mx = Math.max(0.12, (b[2] - b[0]) * 0.6)
    const my = Math.max(0.12, (b[3] - b[1]) * 0.6)
    roi = [b[0] - mx, b[1] - my, b[2] + mx, b[3] + my]
  }
  roi = [Math.max(0, roi[0]), Math.max(0, roi[1]), Math.min(1, roi[2]), Math.min(1, roi[3])]
  const px0 = Math.floor(roi[0] * W)
  const py0 = Math.floor(roi[1] * H)
  const px1 = Math.min(W, Math.ceil(roi[2] * W))
  const py1 = Math.min(H, Math.ceil(roi[3] * H))
  if (px1 - px0 < 8 || py1 - py0 < 8) return null
  const scale = Math.min(1, (input.maxSide ?? 420) / Math.max(px1 - px0, py1 - py0))
  const w = Math.max(8, Math.round((px1 - px0) * scale))
  const h = Math.max(8, Math.round((py1 - py0) * scale))
  const exact: [number, number, number, number] = [px0 / W, py0 / H, px1 / W, py1 / H]
  const toPx = (p: [number, number]): [number, number] => [
    ((p[0] - exact[0]) / (exact[2] - exact[0])) * w,
    ((p[1] - exact[1]) / (exact[3] - exact[1])) * h
  ]
  const short = Math.min(W, H) * scale
  const brushPx = Math.max(1.5, input.brush * short)

  const src = rgbaMat(cv, frame)
  let crop: CvMat | null = null
  const small = new cv.Mat()
  const rgb = new cv.Mat()
  const mask = new cv.Mat()
  const bgd = new cv.Mat()
  const fgd = new cv.Mat()
  try {
    crop = src.roi(new cv.Rect(px0, py0, px1 - px0, py1 - py0))
    cv.resize(crop, small, new cv.Size(w, h), 0, 0, cv.INTER_AREA)
    cv.cvtColor(small, rgb, cv.COLOR_RGBA2RGB)
    const iterations = Math.max(1, Math.min(10, input.iterations ?? 4))
    const hasStrokes = input.fg.length > 0 || input.bg.length > 0
    let rectPx: [number, number, number, number] | null = null
    if (input.rect) {
      const a = toPx([input.rect[0], input.rect[1]])
      const b = toPx([input.rect[2], input.rect[3]])
      const rx = Math.max(1, Math.floor(a[0]))
      const ry = Math.max(1, Math.floor(a[1]))
      rectPx = [rx, ry, Math.max(2, Math.min(w - 2, Math.ceil(b[0])) - rx), Math.max(2, Math.min(h - 2, Math.ceil(b[1])) - ry)]
    }
    const labels = new Uint8Array(w * h)
    if (rectPx && !hasStrokes) {
      cv.grabCut(rgb, mask, new cv.Rect(rectPx[0], rectPx[1], rectPx[2], rectPx[3]), bgd, fgd, iterations, cv.GC_INIT_WITH_RECT)
    } else {
      if (rectPx) {
        // 框 + 笔迹：先按框跑一遍拿到初始分割，笔迹再把它改对
        cv.grabCut(rgb, mask, new cv.Rect(rectPx[0], rectPx[1], rectPx[2], rectPx[3]), bgd, fgd, Math.min(3, iterations), cv.GC_INIT_WITH_RECT)
        labels.set(mask.data.subarray(0, w * h))
      } else {
        // 只有笔迹：前景笔附近是「可能前景」，其余「可能背景」，外圈一定是背景
        labels.fill(cv.GC_PR_BGD)
        for (const s of input.fg) paintStroke(labels, w, h, s, toPx, brushPx * 5, cv.GC_PR_FGD)
        const edge = Math.max(1, Math.round(Math.min(w, h) * 0.03))
        for (let y = 0; y < h; y += 1) {
          for (let x = 0; x < w; x += 1) {
            if (x < edge || y < edge || x >= w - edge || y >= h - edge) labels[y * w + x] = cv.GC_BGD
          }
        }
      }
      for (const s of input.fg) paintStroke(labels, w, h, s, toPx, brushPx, cv.GC_FGD)
      for (const s of input.bg) paintStroke(labels, w, h, s, toPx, brushPx, cv.GC_BGD)
      let fgCount = 0
      let bgCount = 0
      for (let i = 0; i < w * h; i += 1) {
        const v = labels[i]
        if (v === cv.GC_FGD || v === cv.GC_PR_FGD) fgCount += 1
        else bgCount += 1
      }
      if (!fgCount || !bgCount) return null
      const labelled = new cv.Mat(h, w, cv.CV_8UC1)
      labelled.data.set(labels)
      try {
        cv.grabCut(rgb, labelled, new cv.Rect(0, 0, w, h), bgd, fgd, iterations, cv.GC_INIT_WITH_MASK)
        labels.set(labelled.data.subarray(0, w * h))
      } finally {
        labelled.delete()
      }
      const bits = new Uint8Array(w * h)
      for (let i = 0; i < w * h; i += 1) bits[i] = labels[i] === cv.GC_FGD || labels[i] === cv.GC_PR_FGD ? 1 : 0
      const seeds = new Uint8Array(w * h)
      for (const s of input.fg) paintStroke(seeds, w, h, s, toPx, brushPx, 1)
      return { w, h, rect: exact, bits: cleanMask(bits, w, h, input.fg.length ? seeds : null) }
    }
    const bits = new Uint8Array(w * h)
    const data = mask.data
    for (let i = 0; i < w * h; i += 1) bits[i] = data[i] === cv.GC_FGD || data[i] === cv.GC_PR_FGD ? 1 : 0
    return { w, h, rect: exact, bits: cleanMask(bits, w, h, null) }
  } catch {
    return null
  } finally {
    crop?.delete()
    src.delete()
    small.delete()
    rgb.delete()
    mask.delete()
    bgd.delete()
    fgd.delete()
  }
}
