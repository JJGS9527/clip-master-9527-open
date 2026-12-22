/**
 * 点云跟踪的求解（Structure-from-Motion）：特征轨迹 → 每一帧的摄像机 + 场景里的三维点。
 *
 * 照 COLMAP 的增量式重建（Schönberger & Frahm, "Structure-from-Motion Revisited", CVPR 2016；
 * colmap/src/colmap/sfm/incremental_mapper.h）走，针对「一段视频」改了几处：
 *
 *   COLMAP                                   这里
 *   特征提取 + 两两匹配（SIFT）           →   KLT 光流逐帧跟出轨迹（featureTracks.ts）：视频是有序的，轨迹又长又准
 *   几何验证：E / F / H 三种模型都估      →   本质矩阵（八点法 + RANSAC）和单应都估，单应内点占比太高 = 平面或纯转动，不拿来起头
 *   选起始图像对（内点多、三角化角度够）  →   在关键帧里挑：内点多、单应占比低、三角化中位角 ≥ 2°
 *   下一张图：可见三维点最多的            →   挨着已解出关键帧、能看到的三维点最多的那一帧（PnP RANSAC，OpenCV）
 *   三角化 + 局部 BA + 定期全局 BA        →   一样（自己写的 LM + Schur 补；Huber 鲁棒核；焦距可以一起优化）
 *   过滤：重投影误差 > 阈值、角度 < 1.5°  →   一样，过滤完再补三角化一遍（retriangulate）
 *   不是每张图都要                         →   视频每一帧都要：关键帧解完以后，其余帧拿三维点做 PnP + 位姿优化，解不出的插值
 *
 * 另外两种情况单独处理：镜头基本没动（三脚架）→ 不用跟；只转不移（原地摇镜头）→ 解不出深度，
 * 只用单应求转动，点放在同一个距离的球面上（远景贴图、天空这类够用）。
 * 镜头在变焦（opts.zoom）：只转不移这一路每帧单独解一个焦距（三脚架上边摇边推变焦那种；
 * 又移动又变焦的镜头焦距和推拉分不太开，这里不解，交给 COLMAP）。
 *
 * 坐标：像素是分析帧像素（OpenCV 约定，像素中心是整数点），主点在画面中心；
 * 摄像机是 OpenCV 约定（x 右、y 下、z 朝前），R / t 把世界点变到摄像机坐标：Xc = R·X + t。
 */
import type { CvLike, CvMat } from './cvTypes'
import type { FeatureTrack, FeatureTrackSet } from './featureTracks'
import {
  add,
  cholSolve,
  cross,
  det3,
  dot,
  expRot,
  I3,
  inv3sym,
  logRot,
  median,
  mul3,
  mv3,
  norm,
  orthonormalize,
  quatToRot,
  rng,
  rotToQuat,
  scale,
  skew,
  slerp,
  smallestEigvec,
  sub,
  svd3,
  tr3,
  unit,
  type M3,
  type V3
} from './sfmMath'

export type SfmMode = 'full' | 'rotation' | 'static'
export type SfmCamera = { R: M3; t: V3 }
export type SfmPoint = { X: V3; color: number; track: number; error: number }

export type SfmResult = {
  mode: SfmMode
  /** 焦距（分析帧像素）；变焦时是各帧焦距的中位数 */
  focalPx: number
  /** 变焦（只转不移的镜头才解）：每一帧的焦距（分析帧像素），没真解出来的帧是 NaN。不变焦没有这一项 */
  focalsPx?: Float64Array
  /** 每一帧（分析帧序号）的摄像机；解不出、也插不出来的是 null */
  cams: Array<SfmCamera | null>
  points: SfmPoint[]
  keyframes: number[]
  /** 关键帧上的重投影误差均方根（分析帧像素） */
  rmsPx: number
  /** 每一帧是不是真解出来的（不是插值） */
  solved: Uint8Array
  message: string
}

export type SfmOptions = {
  /** 已知焦距（分析帧像素）；null = 自动估（起步按常见手机镜头猜，BA 里一起优化） */
  focalPx: number | null
  /**
   * 镜头在变焦：只转不移的镜头每一帧单独解一个焦距（相邻关键帧之间带一点平滑，第一帧拉向起步的猜测 ——
   * 转得少时绝对焦距本来就定不准，变了多少倍定得准）。镜头在移动（完整跟踪）时仍是整段一个焦距
   */
  zoom?: boolean
  /**
   * 只试只转不移（核对用）：解释得了就给结果，解释不了（镜头在移动、有视差）就报 SfmError，不做完整跟踪。
   * COLMAP 变焦的结果要核一下：画面整体放大用「往前推、场景是一面墙」也解释得通（误差一样小、路径全错）
   */
  rotationOnly?: boolean
  check?: () => void
  progress?: (stage: string, done: number, total: number) => void
  /** 求解过程的诊断（起头试了哪些帧对、为什么不行）：自检和日志用 */
  log?: (message: string) => void
}

const DEG = 180 / Math.PI
/** 只转不移算「对得上」（tryRotation）：误差不超过过滤阈值的这么多倍、关键帧上的观测至少留下这么多 */
const ROT_FIT_RMS = 0.5
const ROT_FIT_KEPT = 0.8
/** 全局 BA 一段最多几台摄像机、相邻两段重叠几台（见 globalBA） */
const BA_WINDOW = 40
const BA_OVERLAP = 10

type Obs = { t: number; x: number; y: number }

/** 两帧之间的对应：同一条轨迹在两帧里的位置 */
type Pair = { tracks: number[]; a: Float64Array; b: Float64Array }

/** 起头候选：两帧、b 相对 a 的位姿（基线长 1）、对应和本质矩阵内点 */
type InitPair = { a: number; b: number; R: M3; t: V3; pair: Pair; inliers: Uint8Array; angle: number; score: number }

/** 换一种起头重建之前存下的状态 */
type SolverState = {
  cams: Map<number, SfmCamera>
  pts: Map<number, V3>
  bad: Map<number, Set<number>>
  f: number
  anchors: [number, number, number]
}

export class SfmError extends Error { }

/** 单位向量 d 的切平面基（两个和 d、彼此都垂直的单位向量）：点的方向只有两个自由度 */
function tangentBasis(d: V3): [V3, V3] {
  const helper: V3 = Math.abs(d[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]
  const b1 = unit(cross(d, helper))
  return [b1, cross(d, b1)]
}

export function solveCamera(cv: CvLike, set: FeatureTrackSet, opts: SfmOptions): SfmResult {
  return new Solver(cv, set, opts).run()
}

class Solver {
  private readonly cx: number
  private readonly cy: number
  private readonly long: number
  private f: number
  private readonly autoFocal: boolean
  private readonly f0: number
  /** 变焦：只转不移时每帧单独解焦距 */
  private readonly zoom: boolean
  /** 上一次只转不移求解对得多好：误差（关键帧上的好观测）、关键帧上的观测里没被当外点扔掉的占比 */
  private rotationFit: { rms: number; kept: number } | null = null
  private readonly tracks: FeatureTrack[]
  private readonly frames: number
  private readonly byFrame: Obs[][]
  /** 已解出的摄像机（关键帧阶段只有关键帧；最后是全部帧） */
  private readonly cams = new Map<number, SfmCamera>()
  /** 轨迹 → 三维点 */
  private readonly pts = new Map<number, V3>()
  /** 被过滤掉的观测：轨迹 → 帧 */
  private readonly bad = new Map<number, Set<number>>()
  private anchorA = -1
  private anchorB = -1
  private anchorAxis = 0
  private readonly rand = rng(20261026)
  // 阈值（按分析帧长边 960 定，换尺寸按比例缩）
  private readonly thrE: number
  private readonly thrPnp: number
  private readonly thrFilter: number
  private readonly huber: number

  constructor(
    private readonly cv: CvLike,
    set: FeatureTrackSet,
    private readonly opts: SfmOptions
  ) {
    this.cx = (set.w - 1) / 2
    this.cy = (set.h - 1) / 2
    this.long = Math.max(set.w, set.h)
    // 没给焦距：按常见手机主摄（等效 26mm 上下）猜，长边视角六十多度
    this.f0 = opts.focalPx ?? this.long * 0.85
    this.f = this.f0
    this.autoFocal = opts.focalPx === null
    this.zoom = Boolean(opts.zoom)
    this.tracks = set.tracks
    this.frames = set.frames
    this.byFrame = Array.from({ length: set.frames }, () => [])
    set.tracks.forEach((track, t) => {
      track.frames.forEach((frame, k) => {
        this.byFrame[frame]?.push({ t, x: track.xs[k] as number, y: track.ys[k] as number })
      })
    })
    const k = this.long / 960
    this.thrE = 1.5 * k
    this.thrPnp = 4 * k
    this.thrFilter = 2.5 * k
    this.huber = 2 * k
  }

  private check(): void {
    this.opts.check?.()
  }

  private progress(stage: string, done: number, total: number): void {
    this.opts.progress?.(stage, done, total)
  }

  private log(message: string): void {
    this.opts.log?.(message)
  }

  // ── 小工具 ──

  private obsOf(t: number, frame: number): [number, number] | null {
    const track = this.tracks[t] as FeatureTrack
    const frames = track.frames
    let lo = 0
    let hi = frames.length - 1
    while (lo <= hi) {
      const mid = (lo + hi) >> 1
      const v = frames[mid] as number
      if (v === frame) return this.bad.get(t)?.has(frame) ? null : [track.xs[mid] as number, track.ys[mid] as number]
      if (v < frame) lo = mid + 1
      else hi = mid - 1
    }
    return null
  }

  private markBad(t: number, frame: number): void {
    let set = this.bad.get(t)
    if (!set) this.bad.set(t, (set = new Set()))
    set.add(frame)
  }

  private pairOf(fa: number, fb: number): Pair {
    const tracks: number[] = []
    const a: number[] = []
    const b: number[] = []
    for (const o of this.byFrame[fb] ?? []) {
      const p = this.obsOf(o.t, fa)
      if (!p) continue
      tracks.push(o.t)
      a.push(p[0], p[1])
      b.push(o.x, o.y)
    }
    return { tracks, a: Float64Array.from(a), b: Float64Array.from(b) }
  }

  private norm2(x: number, y: number): [number, number] {
    return [(x - this.cx) / this.f, (y - this.cy) / this.f]
  }

  private project(cam: SfmCamera, X: V3): [number, number, number] {
    const P = add(mv3(cam.R, X), cam.t)
    const z = P[2]
    return [this.f * (P[0] / z) + this.cx, this.f * (P[1] / z) + this.cy, z]
  }

  private center(cam: SfmCamera): V3 {
    return scale(mv3(tr3(cam.R), cam.t), -1)
  }

  // ── 0. 关键帧 ──

  private medianShift(fa: number, fb: number): { shift: number; shared: number } {
    const d: number[] = []
    for (const o of this.byFrame[fb] ?? []) {
      const p = this.obsOf(o.t, fa)
      if (p) d.push(Math.hypot(o.x - p[0], o.y - p[1]))
    }
    return { shift: median(d), shared: d.length }
  }

  /**
   * 镜头基本没动（三脚架）：每一帧和第一帧比，画面的中位位移都不到长边的 0.25%（960 宽约 2.4 像素）。
   * 用中位数：画面里走动的人只要不占一半以上的点就不影响。手持的轻微晃动不算没动 —— 那几个像素的晃动
   * 正是合成上去的东西要跟着走的。
   */
  private isStatic(): boolean {
    const limit = this.long * 0.0025
    // 和「锚点帧」比；共同的点掉到 20 个以下就把锚点挪到上一帧（它相对第 0 帧的位移已经知道），位移接着累加
    let anchor = 0
    let ox = 0
    let oy = 0
    let prev = { dx: 0, dy: 0 }
    // 变焦：画面中心不动、四周往外扩，中位位移还是 0 —— 再看画面放大了多少（换算成 0.3 倍长边处挪的像素）
    let zs = 1
    let prevScale = 1
    for (let i = 1; i < this.frames; i += 1) {
      let s = this.shiftVec(anchor, i)
      if (s.shared < 20 && i - 1 > anchor) {
        ox += prev.dx
        oy += prev.dy
        zs *= prevScale
        anchor = i - 1
        s = this.shiftVec(anchor, i)
      }
      if (s.shared < 20) return false
      if (Math.hypot(ox + s.dx, oy + s.dy) > limit) return false
      if (this.zoom) {
        const k = this.relScale(anchor, i) ?? 1
        if (Math.abs(zs * k - 1) * this.long * 0.3 > limit) return false
        prevScale = k
      }
      prev = s
    }
    return true
  }

  /** 两帧之间画面的中位位移（x、y 各取中位数） */
  private shiftVec(fa: number, fb: number): { dx: number; dy: number; shared: number } {
    const xs: number[] = []
    const ys: number[] = []
    for (const o of this.byFrame[fb] ?? []) {
      const p = this.obsOf(o.t, fa)
      if (!p) continue
      xs.push(o.x - p[0])
      ys.push(o.y - p[1])
    }
    return { dx: median(xs), dy: median(ys), shared: xs.length }
  }

  /**
   * 关键帧：和上一个关键帧之间画面挪够了（视差够）、或者共有的点掉了三成、或者隔了 12 帧。
   * 宁多勿少：BA 只在关键帧上做，焦距（自动估时）要靠多个视角一起才定得住。
   */
  private selectKeyframes(): number[] {
    const kf = [0]
    let last = 0
    for (let i = 1; i < this.frames; i += 1) {
      const { shift, shared } = this.medianShift(last, i)
      const lastCount = Math.max(1, (this.byFrame[last] ?? []).length)
      if (shared < 30 || shift > this.long * 0.02 || shared < lastCount * 0.7 || i - last >= 12) {
        kf.push(i)
        last = i
      }
    }
    if (kf[kf.length - 1] !== this.frames - 1 && this.frames > 1) kf.push(this.frames - 1)
    return kf
  }

  // ── 1. 两视图几何 ──

  /** 八点法估本质矩阵（归一化坐标）+ RANSAC，内点用 Sampson 距离 */
  private essential(pair: Pair): { E: M3; inliers: Uint8Array; count: number } | null {
    const n = pair.tracks.length
    if (n < 12) return null
    const a = new Float64Array(n * 2)
    const b = new Float64Array(n * 2)
    for (let i = 0; i < n; i += 1) {
      const p = this.norm2(pair.a[i * 2] as number, pair.a[i * 2 + 1] as number)
      const q = this.norm2(pair.b[i * 2] as number, pair.b[i * 2 + 1] as number)
      a[i * 2] = p[0]
      a[i * 2 + 1] = p[1]
      b[i * 2] = q[0]
      b[i * 2 + 1] = q[1]
    }
    const thr = (this.thrE / this.f) ** 2
    const fit = (idx: ArrayLike<number>): M3 | null => {
      const AtA = new Float64Array(81)
      const row = new Float64Array(9)
      for (let k = 0; k < idx.length; k += 1) {
        const i = idx[k] as number
        const x1 = a[i * 2] as number
        const y1 = a[i * 2 + 1] as number
        const x2 = b[i * 2] as number
        const y2 = b[i * 2 + 1] as number
        row[0] = x2 * x1
        row[1] = x2 * y1
        row[2] = x2
        row[3] = y2 * x1
        row[4] = y2 * y1
        row[5] = y2
        row[6] = x1
        row[7] = y1
        row[8] = 1
        for (let r = 0; r < 9; r += 1) {
          const v = row[r] as number
          for (let c = r; c < 9; c += 1) AtA[r * 9 + c] = (AtA[r * 9 + c] as number) + v * (row[c] as number)
        }
      }
      for (let r = 0; r < 9; r += 1) for (let c = 0; c < r; c += 1) AtA[r * 9 + c] = AtA[c * 9 + r] as number
      const e = smallestEigvec(AtA, 9)
      const E0 = Float64Array.from(e)
      // 本质矩阵约束：两个奇异值相等、第三个为 0
      const { U, s, V } = svd3(E0)
      const m = (s[0] + s[1]) / 2
      if (!(m > 1e-12)) return null
      const D = new Float64Array([m, 0, 0, 0, m, 0, 0, 0, 0])
      return mul3(mul3(U, D), tr3(V))
    }
    const sampson = (E: M3, i: number): number => {
      const x1 = a[i * 2] as number
      const y1 = a[i * 2 + 1] as number
      const x2 = b[i * 2] as number
      const y2 = b[i * 2 + 1] as number
      const Ex = [
        (E[0] as number) * x1 + (E[1] as number) * y1 + (E[2] as number),
        (E[3] as number) * x1 + (E[4] as number) * y1 + (E[5] as number),
        (E[6] as number) * x1 + (E[7] as number) * y1 + (E[8] as number)
      ]
      const Etx = [
        (E[0] as number) * x2 + (E[3] as number) * y2 + (E[6] as number),
        (E[1] as number) * x2 + (E[4] as number) * y2 + (E[7] as number)
      ]
      const num = x2 * (Ex[0] as number) + y2 * (Ex[1] as number) + (Ex[2] as number)
      const den = (Ex[0] as number) ** 2 + (Ex[1] as number) ** 2 + (Etx[0] as number) ** 2 + (Etx[1] as number) ** 2
      return den > 1e-30 ? (num * num) / den : Infinity
    }
    const countOf = (E: M3, limit: number): number => {
      let count = 0
      for (let i = 0; i < n; i += 1) if (sampson(E, i) < limit) count += 1
      return count
    }
    /**
     * LO-RANSAC（Chum 2003）：八个点估出来的模型受噪声影响大，内点数偏少 —— 真模型可能输给一个
     * 「一半静止场景 + 一半画面里在动的东西」的错模型。每次刷新最好成绩时，拿（稍放宽阈值的）内点重新估几轮。
     */
    const optimize = (E0: M3, count0: number): { E: M3; count: number } => {
      let E = E0
      let count = count0
      for (let round = 0; round < 4; round += 1) {
        const idx: number[] = []
        for (let i = 0; i < n; i += 1) if (sampson(E, i) < thr * 4) idx.push(i)
        if (idx.length < 8) break
        const E2 = fit(idx)
        if (!E2) break
        const c2 = countOf(E2, thr)
        if (c2 <= count) break
        E = E2
        count = c2
      }
      return { E, count }
    }
    let best: M3 | null = null
    let bestCount = 0
    let iterations = 400
    const sample = new Int32Array(8)
    for (let it = 0; it < iterations && it < 2000; it += 1) {
      for (let k = 0; k < 8; k += 1) {
        let pick: number
        do pick = Math.floor(this.rand() * n)
        while (sample.subarray(0, k).includes(pick))
        sample[k] = pick
      }
      const E = fit(sample)
      if (!E) continue
      const count = countOf(E, thr)
      if (count > bestCount) {
        const lo = optimize(E, count)
        bestCount = lo.count
        best = lo.E
        // 自适应停止：内点率 w 时要试 log(1-p)/log(1-w^8) 次
        const w = bestCount / n
        const need = Math.log(1 - 0.999) / Math.log(Math.max(1e-12, 1 - w ** 8))
        iterations = Math.max(100, Math.min(2000, Math.ceil(need)))
      }
    }
    if (!best || bestCount < 12) return null
    // 拿全部内点再估一次（不比原来好就不要）
    const inl: number[] = []
    for (let i = 0; i < n; i += 1) if (sampson(best, i) < thr) inl.push(i)
    const again = fit(inl)
    const refined = again && countOf(again, thr) >= bestCount ? again : best
    const inliers = new Uint8Array(n)
    let count = 0
    for (let i = 0; i < n; i += 1) {
      if (sampson(refined, i) < thr) {
        inliers[i] = 1
        count += 1
      }
    }
    return { E: refined, inliers, count }
  }

  /** OpenCV 估单应，只要内点数（和本质矩阵比，判断是不是平面 / 纯转动） */
  private homography(pair: Pair): { H: M3; count: number; inliers: Uint8Array } | null {
    const { cv } = this
    const n = pair.tracks.length
    if (n < 8) return null
    const A = cv.matFromArray(n, 1, cv.CV_32FC2, Array.from(pair.a))
    const B = cv.matFromArray(n, 1, cv.CV_32FC2, Array.from(pair.b))
    const mask = new cv.Mat()
    let out: CvMat | null = null
    try {
      out = cv.findHomography(A, B, cv.RANSAC, this.thrE * 1.5, mask, 2000, 0.995)
      if (!out || out.empty()) return null
      const H = Float64Array.from(out.data64F.subarray(0, 9))
      const inliers = Uint8Array.from(mask.data.subarray(0, n))
      let count = 0
      for (let i = 0; i < n; i += 1) count += inliers[i] ? 1 : 0
      return { H, count, inliers }
    } catch {
      return null
    } finally {
      A.delete()
      B.delete()
      mask.delete()
      out?.delete()
    }
  }

  /** 线性三角化（DLT，多视图，归一化坐标）。返回齐次坐标除完的点；退化返回 null */
  private triangulate(views: Array<{ cam: SfmCamera; x: number; y: number }>): V3 | null {
    const AtA = new Float64Array(16)
    const row = new Float64Array(4)
    const addRow = (): void => {
      for (let r = 0; r < 4; r += 1) for (let c = 0; c < 4; c += 1) AtA[r * 4 + c] = (AtA[r * 4 + c] as number) + (row[r] as number) * (row[c] as number)
    }
    for (const v of views) {
      const [u, w] = this.norm2(v.x, v.y)
      const R = v.cam.R
      const t = v.cam.t
      // u·P3 − P1，w·P3 − P2
      for (let c = 0; c < 3; c += 1) row[c] = u * (R[6 + c] as number) - (R[c] as number)
      row[3] = u * t[2] - t[0]
      addRow()
      for (let c = 0; c < 3; c += 1) row[c] = w * (R[6 + c] as number) - (R[3 + c] as number)
      row[3] = w * t[2] - t[1]
      addRow()
    }
    const X = smallestEigvec(AtA, 4)
    const wh = X[3] as number
    if (!(Math.abs(wh) > 1e-12)) return null
    const P: V3 = [(X[0] as number) / wh, (X[1] as number) / wh, (X[2] as number) / wh]
    if (!P.every(Number.isFinite)) return null
    return P
  }

  /** 两条视线之间最大的夹角（度）：三角化的「基线」够不够 */
  private triAngle(X: V3, cams: SfmCamera[]): number {
    let best = 0
    const rays = cams.map((cam) => unit(sub(X, this.center(cam))))
    for (let i = 0; i < rays.length; i += 1) {
      for (let j = i + 1; j < rays.length; j += 1) {
        const c = Math.min(1, Math.max(-1, dot(rays[i] as V3, rays[j] as V3)))
        best = Math.max(best, Math.acos(c) * DEG)
      }
    }
    return best
  }

  /** 本质矩阵分解成四种 (R, t)，挑三角化出来的点在两台摄像机前面最多的那一种 */
  private recoverPose(E: M3, pair: Pair, inliers: Uint8Array): { R: M3; t: V3; good: number } | null {
    let { U, V } = svd3(E)
    if (det3(U) < 0) U = U.map((v) => -v) as M3
    if (det3(V) < 0) V = V.map((v) => -v) as M3
    const W = new Float64Array([0, -1, 0, 1, 0, 0, 0, 0, 1])
    const R1 = mul3(mul3(U, W), tr3(V))
    const R2 = mul3(mul3(U, tr3(W)), tr3(V))
    const u3: V3 = [U[2] as number, U[5] as number, U[8] as number]
    const candidates: Array<{ R: M3; t: V3 }> = [
      { R: R1, t: u3 },
      { R: R1, t: scale(u3, -1) },
      { R: R2, t: u3 },
      { R: R2, t: scale(u3, -1) }
    ]
    const camA: SfmCamera = { R: I3(), t: [0, 0, 0] }
    let best: { R: M3; t: V3; good: number } | null = null
    for (const cand of candidates) {
      const camB: SfmCamera = { R: cand.R, t: cand.t }
      let good = 0
      for (let i = 0; i < pair.tracks.length; i += 1) {
        if (!inliers[i]) continue
        const X = this.triangulate([
          { cam: camA, x: pair.a[i * 2] as number, y: pair.a[i * 2 + 1] as number },
          { cam: camB, x: pair.b[i * 2] as number, y: pair.b[i * 2 + 1] as number }
        ])
        if (!X) continue
        const za = X[2]
        const zb = add(mv3(cand.R, X), cand.t)[2]
        if (za > 0 && zb > 0) good += 1
      }
      if (!best || good > best.good) best = { R: cand.R, t: cand.t, good }
    }
    return best
  }

  // ── 2. 起头的一对 ──

  /**
   * 起头的候选帧对，按得分从高到低（最多 limit 个）。得分 = 本质矩阵内点数 × min(1, 中位夹角 / 4°)。
   * 碰到一对又好又大（夹角 ≥ 5°、内点 ≥ 150）就不再往下试（视频的关键帧多，挨个试太慢）。
   */
  private findInitPairs(kf: number[], limit: number): InitPair[] {
    const found: InitPair[] = []
    const starts = Math.max(1, kf.length - 1)
    // 起点在关键帧里均匀挑几个（开头没动、后面才动的镜头也能起得了头），每个起点往后试几种间隔
    const stride = Math.max(1, Math.floor(starts / 10))
    let enough = false
    for (let ai = 0; ai < kf.length - 1 && !enough; ai += stride) {
      for (let gap = 1; gap <= 8 && ai + gap < kf.length; gap += 1) {
        this.check()
        const fa = kf[ai] as number
        const fb = kf[ai + gap] as number
        const pair = this.pairOf(fa, fb)
        const tag = `起头 ${fa}–${fb}：共有 ${pair.tracks.length}`
        if (pair.tracks.length < 40) {
          this.log(`${tag}，太少`)
          continue
        }
        const est = this.essential(pair)
        if (!est || est.count < 30) {
          this.log(`${tag}，本质矩阵内点 ${est?.count ?? 0}，太少`)
          continue
        }
        const hom = this.homography(pair)
        // 单应能解释大部分对应：平面或者只转不移，起不了头（COLMAP 的 max_H_inlier_ratio）
        if (hom && hom.count > est.count * 0.85) {
          this.log(`${tag}，本质矩阵内点 ${est.count}、单应内点 ${hom.count}，像平面 / 纯转动`)
          continue
        }
        const pose = this.recoverPose(est.E, pair, est.inliers)
        if (!pose || pose.good < 30) {
          this.log(`${tag}，本质矩阵内点 ${est.count}、单应 ${hom?.count ?? 0}，分解出的位姿前方点 ${pose?.good ?? 0}，太少`)
          continue
        }
        const camA: SfmCamera = { R: I3(), t: [0, 0, 0] }
        const camB: SfmCamera = { R: pose.R, t: pose.t }
        const angles: number[] = []
        for (let i = 0; i < pair.tracks.length; i += 1) {
          if (!est.inliers[i]) continue
          const X = this.triangulate([
            { cam: camA, x: pair.a[i * 2] as number, y: pair.a[i * 2 + 1] as number },
            { cam: camB, x: pair.b[i * 2] as number, y: pair.b[i * 2 + 1] as number }
          ])
          if (X && X[2] > 0) angles.push(this.triAngle(X, [camA, camB]))
        }
        const angle = median(angles)
        this.log(`${tag}，本质矩阵内点 ${est.count}、单应 ${hom?.count ?? 0}、前方点 ${pose.good}、中位夹角 ${angle.toFixed(2)}°`)
        if (angle < 1.2) continue
        const score = est.count * Math.min(1, angle / 4)
        found.push({ a: fa, b: fb, R: pose.R, t: pose.t, pair, inliers: est.inliers, angle, score })
        if (angle >= 5 && est.count >= 150) {
          enough = true
          break
        }
      }
      this.progress('起头', Math.min(ai + 1, kf.length), kf.length)
    }
    return found.sort((x, y) => y.score - x.score).slice(0, limit)
  }

  /**
   * 重建解释了多少轨迹：有三维点的轨迹 / 在至少两台已解摄像机上出现过的轨迹（不管有没有被过滤标坏）。
   * 起头被画面里在动的东西带偏时，重建照样「自洽」（误差很小），只是大部分静止场景的轨迹对不上、被过滤掉了 —— 这个比例很低。
   * 不拿全部轨迹当分母：长素材里有一大半是只活了几帧的短轨迹，本来就三角化不了。
   */
  private explainedRatio(): number {
    let candidates = 0
    this.tracks.forEach((track) => {
      let seen = 0
      for (const frame of track.frames) {
        if (this.cams.has(frame) && (seen += 1) >= 2) break
      }
      if (seen >= 2) candidates += 1
    })
    return candidates ? this.pts.size / candidates : 0
  }

  private resetState(): void {
    this.cams.clear()
    this.pts.clear()
    this.bad.clear()
    this.anchorA = -1
    this.anchorB = -1
    this.anchorAxis = 0
    this.f = this.f0
  }

  private saveState(): SolverState {
    return {
      cams: new Map(this.cams),
      pts: new Map(this.pts),
      bad: new Map([...this.bad].map(([t, frames]) => [t, new Set(frames)])),
      f: this.f,
      anchors: [this.anchorA, this.anchorB, this.anchorAxis]
    }
  }

  private restoreState(state: SolverState): void {
    this.resetState()
    for (const [k, v] of state.cams) this.cams.set(k, v)
    for (const [k, v] of state.pts) this.pts.set(k, v)
    for (const [k, v] of state.bad) this.bad.set(k, v)
    this.f = state.f
      ;[this.anchorA, this.anchorB, this.anchorAxis] = state.anchors
  }

  // ── 3. BA（LM + Schur 补） ──

  /**
   * 束调整：最小化全部观测的重投影误差（Huber 鲁棒核）。
   * camIds = 要优化的摄像机，其它出现在观测里的已解摄像机当常量（onlyListed = 只用 camIds 上的观测）；pointIds = 要优化的点。
   * 规范自由度：起头那一对里第一台全固定，第二台的平移固定最大的那一维（定住尺度）。
   */
  private bundleAdjust(camIds: number[], pointIds: number[], opts: { iterations: number; focal: boolean; onlyListed?: boolean }): number {
    const camIndex = new Map<number, number>()
    camIds.forEach((id, i) => camIndex.set(id, i))
    const nc = camIds.length
    const nf = opts.focal && this.autoFocal ? 1 : 0
    const n = nc * 6 + nf
    // 每个点的观测（只要已解摄像机上的、没被过滤掉的）
    type PObs = { cam: number; c: number; x: number; y: number }
    const obsList: PObs[][] = pointIds.map((t) => {
      const track = this.tracks[t] as FeatureTrack
      const out: PObs[] = []
      track.frames.forEach((frame, k) => {
        if (!this.cams.has(frame) || this.bad.get(t)?.has(frame)) return
        if (opts.onlyListed && !camIndex.has(frame)) return
        out.push({ cam: frame, c: camIndex.get(frame) ?? -1, x: track.xs[k] as number, y: track.ys[k] as number })
      })
      return out
    })
    const fixedMask = (cam: number, p: number): boolean => {
      if (cam === this.anchorA) return true
      if (cam === this.anchorB && p === 3 + this.anchorAxis) return true
      return false
    }
    // 焦距的弱先验：别跑太远（log 尺度上的二次项），代价和法方程里用同一个
    const wPrior = 0.5 * pointIds.length
    const cost = (): number => {
      let s = nf ? wPrior * Math.log(this.f / this.f0) ** 2 : 0
      obsList.forEach((list, pi) => {
        const X = this.pts.get(pointIds[pi] as number)
        if (!X) return
        for (const o of list) {
          const cam = this.cams.get(o.cam) as SfmCamera
          const [u, v, z] = this.project(cam, X)
          if (!(z > 1e-9)) {
            s += this.huber * this.huber * 50
            continue
          }
          const e = Math.hypot(u - o.x, v - o.y)
          s += e <= this.huber ? e * e : 2 * this.huber * e - this.huber * this.huber
        }
      })
      return s
    }
    let lambda = 1e-3
    let current = cost()
    for (let iter = 0; iter < opts.iterations; iter += 1) {
      this.check()
      const S = new Float64Array(n * n)
      const bvec = new Float64Array(n)
      // 每个点：V（3×3）、gp（3）、和各可变摄像机 / 焦距的耦合块
      const pointBlocks: Array<{ Vinv: Float64Array; gp: V3; blocks: Array<{ idx: number; size: number; W: Float64Array }> } | null> = []
      obsList.forEach((list, pi) => {
        const t = pointIds[pi] as number
        const X = this.pts.get(t)
        if (!X) {
          pointBlocks.push(null)
          return
        }
        const V = new Float64Array(9)
        const gp: V3 = [0, 0, 0]
        const blocks = new Map<number, { idx: number; size: number; W: Float64Array }>()
        for (const o of list) {
          const cam = this.cams.get(o.cam) as SfmCamera
          const RX = mv3(cam.R, X)
          const P = add(RX, cam.t)
          const z = P[2]
          if (!(z > 1e-9)) continue
          const iz = 1 / z
          const u = this.f * P[0] * iz + this.cx
          const v = this.f * P[1] * iz + this.cy
          const r0 = u - o.x
          const r1 = v - o.y
          const e = Math.hypot(r0, r1)
          const wgt = e <= this.huber ? 1 : this.huber / e
          // ∂(u,v)/∂P
          const j00 = this.f * iz
          const j02 = -this.f * P[0] * iz * iz
          const j11 = this.f * iz
          const j12 = -this.f * P[1] * iz * iz
          const JP = [j00, 0, j02, 0, j11, j12]
          // 对点：JP·R
          const JX = new Float64Array(6)
          for (let r = 0; r < 2; r += 1) {
            for (let c = 0; c < 3; c += 1) {
              JX[r * 3 + c] = (JP[r * 3] as number) * (cam.R[c] as number) + (JP[r * 3 + 1] as number) * (cam.R[3 + c] as number) + (JP[r * 3 + 2] as number) * (cam.R[6 + c] as number)
            }
          }
          for (let r = 0; r < 3; r += 1) {
            for (let c = 0; c < 3; c += 1) V[r * 3 + c] = (V[r * 3 + c] as number) + wgt * ((JX[r] as number) * (JX[c] as number) + (JX[3 + r] as number) * (JX[3 + c] as number))
            gp[r] -= wgt * ((JX[r] as number) * r0 + (JX[3 + r] as number) * r1)
          }
          const parts: Array<{ idx: number; size: number; J: Float64Array }> = []
          if (o.c >= 0) {
            // 对摄像机：旋转（左乘小扰动）−JP·[RX]×，平移 JP
            const sk = skew(RX)
            const Jc = new Float64Array(12)
            for (let r = 0; r < 2; r += 1) {
              for (let c = 0; c < 3; c += 1) {
                Jc[r * 6 + c] = -((JP[r * 3] as number) * (sk[c] as number) + (JP[r * 3 + 1] as number) * (sk[3 + c] as number) + (JP[r * 3 + 2] as number) * (sk[6 + c] as number))
                Jc[r * 6 + 3 + c] = JP[r * 3 + c] as number
              }
            }
            for (let p = 0; p < 6; p += 1) {
              if (fixedMask(o.cam, p)) {
                Jc[p] = 0
                Jc[6 + p] = 0
              }
            }
            parts.push({ idx: o.c * 6, size: 6, J: Jc })
          }
          if (nf) parts.push({ idx: nc * 6, size: 1, J: new Float64Array([P[0] * iz, P[1] * iz]) })
          for (const part of parts) {
            // 摄像机块对角（U）、梯度
            for (let r = 0; r < part.size; r += 1) {
              const jr0 = part.J[r] as number
              const jr1 = part.J[part.size + r] as number
              bvec[part.idx + r] = (bvec[part.idx + r] as number) - wgt * (jr0 * r0 + jr1 * r1)
              for (let c = 0; c < part.size; c += 1) {
                const at = (part.idx + r) * n + part.idx + c
                S[at] = (S[at] as number) + wgt * (jr0 * (part.J[c] as number) + jr1 * (part.J[part.size + c] as number))
              }
            }
            // 摄像机 × 焦距 的交叉块（同一个观测里）
            for (const other of parts) {
              if (other === part || other.idx < part.idx) continue
              for (let r = 0; r < part.size; r += 1) {
                for (let c = 0; c < other.size; c += 1) {
                  const v = wgt * ((part.J[r] as number) * (other.J[c] as number) + (part.J[part.size + r] as number) * (other.J[other.size + c] as number))
                  const a1 = (part.idx + r) * n + other.idx + c
                  const a2 = (other.idx + c) * n + part.idx + r
                  S[a1] = (S[a1] as number) + v
                  S[a2] = (S[a2] as number) + v
                }
              }
            }
            // W = Jcᵀ·JX
            let blk = blocks.get(part.idx)
            if (!blk) blocks.set(part.idx, (blk = { idx: part.idx, size: part.size, W: new Float64Array(part.size * 3) }))
            for (let r = 0; r < part.size; r += 1) {
              for (let c = 0; c < 3; c += 1) {
                blk.W[r * 3 + c] = (blk.W[r * 3 + c] as number) + wgt * ((part.J[r] as number) * (JX[c] as number) + (part.J[part.size + r] as number) * (JX[3 + c] as number))
              }
            }
          }
        }
        // 阻尼加在点块上
        for (let d = 0; d < 3; d += 1) V[d * 4] = (V[d * 4] as number) * (1 + lambda) + 1e-9
        const Vinv = inv3sym(V)
        if (!Vinv) {
          pointBlocks.push(null)
          return
        }
        pointBlocks.push({ Vinv, gp, blocks: [...blocks.values()] })
      })
      if (nf) {
        const at = nc * 6
        const lr = Math.log(this.f / this.f0)
        S[at * n + at] = (S[at * n + at] as number) + wPrior / (this.f * this.f)
        bvec[at] = (bvec[at] as number) - (wPrior * lr) / this.f
      }
      // Schur 补：S −= W V⁻¹ Wᵀ，b −= W V⁻¹ gp
      for (const pb of pointBlocks) {
        if (!pb) continue
        const { Vinv, gp, blocks } = pb
        const WV = blocks.map((blk) => {
          const out = new Float64Array(blk.size * 3)
          for (let r = 0; r < blk.size; r += 1) {
            for (let c = 0; c < 3; c += 1) {
              out[r * 3 + c] = (blk.W[r * 3] as number) * (Vinv[c] as number) + (blk.W[r * 3 + 1] as number) * (Vinv[3 + c] as number) + (blk.W[r * 3 + 2] as number) * (Vinv[6 + c] as number)
            }
          }
          return out
        })
        blocks.forEach((bi, i) => {
          const wv = WV[i] as Float64Array
          for (let r = 0; r < bi.size; r += 1) {
            bvec[bi.idx + r] = (bvec[bi.idx + r] as number) - ((wv[r * 3] as number) * gp[0] + (wv[r * 3 + 1] as number) * gp[1] + (wv[r * 3 + 2] as number) * gp[2])
          }
          blocks.forEach((bj) => {
            if (bj.idx < bi.idx) return
            for (let r = 0; r < bi.size; r += 1) {
              for (let c = 0; c < bj.size; c += 1) {
                const v = (wv[r * 3] as number) * (bj.W[c * 3] as number) + (wv[r * 3 + 1] as number) * (bj.W[c * 3 + 1] as number) + (wv[r * 3 + 2] as number) * (bj.W[c * 3 + 2] as number)
                const a1 = (bi.idx + r) * n + bj.idx + c
                S[a1] = (S[a1] as number) - v
                if (bj.idx !== bi.idx) {
                  const a2 = (bj.idx + c) * n + bi.idx + r
                  S[a2] = (S[a2] as number) - v
                }
              }
            }
          })
        })
      }
      // 固定的参数：对应行列清零、对角给 1
      for (let ci = 0; ci < nc; ci += 1) {
        for (let p = 0; p < 6; p += 1) {
          if (!fixedMask(camIds[ci] as number, p)) continue
          const k = ci * 6 + p
          for (let j = 0; j < n; j += 1) {
            S[k * n + j] = 0
            S[j * n + k] = 0
          }
          S[k * n + k] = 1
          bvec[k] = 0
        }
      }
      // 阻尼加在摄像机块上（LM）
      for (let d = 0; d < n; d += 1) S[d * n + d] = (S[d * n + d] as number) * (1 + lambda) + 1e-9
      const dc = n ? cholSolve(S, n, bvec) : new Float64Array(0)
      if (!dc) {
        lambda *= 10
        continue
      }
      // 回代：dp = V⁻¹ (gp − Wᵀ dc)
      const backupCams = new Map<number, SfmCamera>()
      const backupPts = new Map<number, V3>()
      const backupF = this.f
      camIds.forEach((id, ci) => {
        const cam = this.cams.get(id) as SfmCamera
        backupCams.set(id, cam)
        const o = ci * 6
        const dw: V3 = [dc[o] as number, dc[o + 1] as number, dc[o + 2] as number]
        const dt: V3 = [dc[o + 3] as number, dc[o + 4] as number, dc[o + 5] as number]
        this.cams.set(id, { R: mul3(expRot(dw), cam.R), t: add(cam.t, dt) })
      })
      if (nf) this.f = Math.min(this.long * 3, Math.max(this.long * 0.3, this.f + (dc[nc * 6] as number)))
      pointBlocks.forEach((pb, pi) => {
        if (!pb) return
        const t = pointIds[pi] as number
        const X = this.pts.get(t) as V3
        const rhs: V3 = [pb.gp[0], pb.gp[1], pb.gp[2]]
        for (const blk of pb.blocks) {
          for (let c = 0; c < 3; c += 1) {
            let s = 0
            for (let r = 0; r < blk.size; r += 1) s += (blk.W[r * 3 + c] as number) * (dc[blk.idx + r] as number)
            rhs[c] -= s
          }
        }
        const dp = mv3(pb.Vinv, rhs)
        backupPts.set(t, X)
        this.pts.set(t, add(X, dp))
      })
      const next = cost()
      if (next < current) {
        const gain = (current - next) / Math.max(1e-12, current)
        current = next
        lambda = Math.max(1e-7, lambda / 3)
        if (gain < 1e-6) break
      } else {
        for (const [id, cam] of backupCams) this.cams.set(id, cam)
        for (const [t, X] of backupPts) this.pts.set(t, X)
        this.f = backupF
        lambda *= 4
        if (lambda > 1e6) break
      }
    }
    // 旋转矩阵数值上保持正交
    for (const id of camIds) {
      const cam = this.cams.get(id) as SfmCamera
      this.cams.set(id, { R: orthonormalize(cam.R), t: cam.t })
    }
    return current
  }

  /** 只优化一台摄像机的位姿（点不动）：全部帧注册时用 */
  private refinePose(cam: SfmCamera, obs: Array<{ X: V3; x: number; y: number }>, iterations = 12): SfmCamera {
    let cur = cam
    let lambda = 1e-3
    const costOf = (c: SfmCamera): number => {
      let s = 0
      for (const o of obs) {
        const [u, v, z] = this.project(c, o.X)
        if (!(z > 1e-9)) {
          s += this.huber * this.huber * 50
          continue
        }
        const e = Math.hypot(u - o.x, v - o.y)
        s += e <= this.huber ? e * e : 2 * this.huber * e - this.huber * this.huber
      }
      return s
    }
    let current = costOf(cur)
    for (let iter = 0; iter < iterations; iter += 1) {
      const A = new Float64Array(36)
      const g = new Float64Array(6)
      for (const o of obs) {
        const RX = mv3(cur.R, o.X)
        const P = add(RX, cur.t)
        const z = P[2]
        if (!(z > 1e-9)) continue
        const iz = 1 / z
        const r0 = this.f * P[0] * iz + this.cx - o.x
        const r1 = this.f * P[1] * iz + this.cy - o.y
        const e = Math.hypot(r0, r1)
        const wgt = e <= this.huber ? 1 : this.huber / e
        const JP = [this.f * iz, 0, -this.f * P[0] * iz * iz, 0, this.f * iz, -this.f * P[1] * iz * iz]
        const sk = skew(RX)
        const J = new Float64Array(12)
        for (let r = 0; r < 2; r += 1) {
          for (let c = 0; c < 3; c += 1) {
            J[r * 6 + c] = -((JP[r * 3] as number) * (sk[c] as number) + (JP[r * 3 + 1] as number) * (sk[3 + c] as number) + (JP[r * 3 + 2] as number) * (sk[6 + c] as number))
            J[r * 6 + 3 + c] = JP[r * 3 + c] as number
          }
        }
        for (let r = 0; r < 6; r += 1) {
          g[r] = (g[r] as number) - wgt * ((J[r] as number) * r0 + (J[6 + r] as number) * r1)
          for (let c = 0; c < 6; c += 1) A[r * 6 + c] = (A[r * 6 + c] as number) + wgt * ((J[r] as number) * (J[c] as number) + (J[6 + r] as number) * (J[6 + c] as number))
        }
      }
      for (let d = 0; d < 6; d += 1) A[d * 7] = (A[d * 7] as number) * (1 + lambda) + 1e-9
      const dx = cholSolve(A, 6, g)
      if (!dx) break
      const cand: SfmCamera = {
        R: mul3(expRot([dx[0] as number, dx[1] as number, dx[2] as number]), cur.R),
        t: add(cur.t, [dx[3] as number, dx[4] as number, dx[5] as number])
      }
      const next = costOf(cand)
      if (next < current) {
        const gain = (current - next) / Math.max(1e-12, current)
        cur = cand
        current = next
        lambda = Math.max(1e-7, lambda / 3)
        if (gain < 1e-7) break
      } else {
        lambda *= 5
        if (lambda > 1e6) break
      }
    }
    return { R: orthonormalize(cur.R), t: cur.t }
  }

  // ── 4. 注册 / 三角化 / 过滤 ──

  /** 这一帧上能用的「二维 ↔ 三维」对应 */
  private correspondences(frame: number): Array<{ t: number; X: V3; x: number; y: number }> {
    const out: Array<{ t: number; X: V3; x: number; y: number }> = []
    for (const o of this.byFrame[frame] ?? []) {
      const X = this.pts.get(o.t)
      if (!X || this.bad.get(o.t)?.has(frame)) continue
      out.push({ t: o.t, X, x: o.x, y: o.y })
    }
    return out
  }

  /** PnP RANSAC（OpenCV）+ 位姿优化。guess = 邻近关键帧的位姿，给了就从它开始 */
  private register(frame: number, guess: SfmCamera | null, minInliers: number): SfmCamera | null {
    const corr = this.correspondences(frame)
    if (corr.length < Math.max(8, minInliers)) return null
    const { cv } = this
    const n = corr.length
    const obj: number[] = []
    const img: number[] = []
    for (const c of corr) {
      obj.push(c.X[0], c.X[1], c.X[2])
      img.push(c.x, c.y)
    }
    const O = cv.matFromArray(n, 1, cv.CV_64FC3, obj)
    const I = cv.matFromArray(n, 1, cv.CV_64FC2, img)
    const K = cv.matFromArray(3, 3, cv.CV_64F, [this.f, 0, this.cx, 0, this.f, this.cy, 0, 0, 1])
    const dist = cv.Mat.zeros(4, 1, cv.CV_64F)
    const rvecInit = guess ? logRot(guess.R) : [0, 0, 0]
    const rvec = cv.matFromArray(3, 1, cv.CV_64F, rvecInit)
    const tvec = cv.matFromArray(3, 1, cv.CV_64F, guess ? guess.t : [0, 0, 0])
    const inl = new cv.Mat()
    let cam: SfmCamera | null = null
    try {
      const ok = cv.solvePnPRansac(O, I, K, dist, rvec, tvec, Boolean(guess), 300, this.thrPnp, 0.999, inl, cv.SOLVEPNP_ITERATIVE ?? 0)
      const count = inl.rows
      if (!ok || count < minInliers || count < n * 0.25) return null
      const r = rvec.data64F
      const t = tvec.data64F
      cam = { R: expRot([r[0] as number, r[1] as number, r[2] as number]), t: [t[0] as number, t[1] as number, t[2] as number] }
    } catch {
      return null
    } finally {
      O.delete()
      I.delete()
      K.delete()
      dist.delete()
      rvec.delete()
      tvec.delete()
      inl.delete()
    }
    if (!cam || !cam.t.every(Number.isFinite)) return null
    // 位姿优化（全部对应，Huber 核自己压外点），再把离谱的对应标成坏观测
    const refined = this.refinePose(
      cam,
      corr.map((c) => ({ X: c.X, x: c.x, y: c.y }))
    )
    let inliers = 0
    for (const c of corr) {
      const [u, v, z] = this.project(refined, c.X)
      const e = Math.hypot(u - c.x, v - c.y)
      if (z > 0 && e < this.thrPnp) inliers += 1
      else if (z <= 0 || e > this.thrPnp * 3) this.markBad(c.t, frame)
    }
    if (inliers < minInliers) return null
    return refined
  }

  /** 给还没有三维点的轨迹三角化（用所有已解摄像机上的观测） */
  private triangulateTracks(trackIds: Iterable<number>): number {
    let made = 0
    for (const t of trackIds) {
      if (this.pts.has(t)) continue
      const track = this.tracks[t] as FeatureTrack
      const views: Array<{ cam: SfmCamera; x: number; y: number; frame: number }> = []
      track.frames.forEach((frame, k) => {
        const cam = this.cams.get(frame)
        if (!cam || this.bad.get(t)?.has(frame)) return
        views.push({ cam, x: track.xs[k] as number, y: track.ys[k] as number, frame })
      })
      if (views.length < 2) continue
      // 太长的轨迹挑一部分做线性三角化（首尾 + 均匀），够准、也快
      const pick = views.length > 12 ? views.filter((_, i) => i === 0 || i === views.length - 1 || i % Math.ceil(views.length / 10) === 0) : views
      const X = this.triangulate(pick)
      if (!X) continue
      let okViews = 0
      for (const v of views) {
        const [u, w, z] = this.project(v.cam, X)
        if (z > 0 && Math.hypot(u - v.x, w - v.y) < this.thrFilter * 1.5) okViews += 1
      }
      if (okViews < 2 || okViews < views.length * 0.6) continue
      if (this.triAngle(X, views.map((v) => v.cam)) < 1.5) continue
      this.pts.set(t, X)
      made += 1
    }
    return made
  }

  /** COLMAP 的 FilterPoints：重投影误差太大的观测标坏；剩下不到两个观测、或者夹角太小的点删掉 */
  private filterPoints(): number {
    let removed = 0
    for (const [t, X] of [...this.pts]) {
      const track = this.tracks[t] as FeatureTrack
      const cams: SfmCamera[] = []
      track.frames.forEach((frame, k) => {
        const cam = this.cams.get(frame)
        if (!cam || this.bad.get(t)?.has(frame)) return
        const [u, v, z] = this.project(cam, X)
        if (!(z > 0) || Math.hypot(u - (track.xs[k] as number), v - (track.ys[k] as number)) > this.thrFilter) {
          this.markBad(t, frame)
          return
        }
        cams.push(cam)
      })
      if (cams.length < 2 || this.triAngle(X, cams) < 1.5) {
        this.pts.delete(t)
        removed += 1
      }
    }
    return removed
  }

  /** 重投影误差均方根（已解摄像机上全部好观测） */
  private rms(frames?: Iterable<number>): number {
    const only = frames ? new Set(frames) : null
    let s = 0
    let k = 0
    for (const [t, X] of this.pts) {
      const track = this.tracks[t] as FeatureTrack
      track.frames.forEach((frame, i) => {
        if (only && !only.has(frame)) return
        const cam = this.cams.get(frame)
        if (!cam || this.bad.get(t)?.has(frame)) return
        const [u, v] = this.project(cam, X)
        s += (u - (track.xs[i] as number)) ** 2 + (v - (track.ys[i] as number)) ** 2
        k += 1
      })
    }
    return k ? Math.sqrt(s / k) : 0
  }

  // ── 5. 全过程 ──

  run(): SfmResult {
    if (this.frames < 2 || this.tracks.length < 30) {
      throw new SfmError('画面里能跟住的点太少（纯色、太暗、太糊或太短），点云跟踪做不了')
    }
    const kf = this.selectKeyframes()
    this.progress('选关键帧', 1, 1)
    if (this.isStatic()) return this.staticResult(kf)
    // 变焦：先试只转不移 + 每帧焦距。画面整体放大用「往前推、场景是一面墙」也解释得通（误差一样小、路径和结构全错），
    // 完整跟踪又只解整段一个焦距 —— 只转的模型对得上就用它；对不上（真的在移动、有视差）再按完整跟踪来。核对时只试这一样
    if (this.zoom || this.opts.rotationOnly) {
      const rot = this.tryRotation(kf)
      if (rot) return rot
      if (this.opts.rotationOnly) throw new SfmError('只转不移的模型解释不了这段：镜头在移动、有视差')
    }

    this.log(`关键帧 ${kf.length} 个：${kf.join(', ')}`)
    const inits = this.findInitPairs(kf, 3)
    if (!inits.length) {
      this.log('没有能起头的一对关键帧 → 按只转不移处理')
      return this.rotationResult(kf)
    }
    // COLMAP 的 init_num_trials：一种起头建不起来、或者建出来只解释了一小部分轨迹（多半是那一对的本质矩阵
    // 被画面里在动的东西带偏了 —— 重投影误差照样很小，只是点少），换下一种；都试过就挑三角化出点最多的
    let best: { state: SolverState; points: number } | null = null
    let registerFailed = false
    for (const init of inits) {
      this.resetState()
      this.log(`起头：${init.a}–${init.b}，中位夹角 ${init.angle.toFixed(2)}°`)
      const outcome = this.reconstructKeyframes(kf, init)
      const solvedCount = kf.filter((frame) => this.cams.has(frame)).length
      const explained = this.explainedRatio()
      this.log(
        `  → 关键帧解出 ${solvedCount} / ${kf.length}，${this.pts.size} 个点（能三角化的轨迹里占 ${(explained * 100).toFixed(0)}%），焦距 ${this.f.toFixed(1)}` +
        (outcome === 'ok' ? '' : `（${outcome === 'init' ? '起头点太少' : '接不下去'}）`)
      )
      if (outcome === 'register') registerFailed = true
      if (outcome !== 'ok') continue
      if (!best || this.pts.size > best.points) best = { state: this.saveState(), points: this.pts.size }
      // 被带偏的起头一般只解释两三成；正常的长素材里短轨迹多（基线不够、三角化不了），也就五成上下
      if (explained >= 0.4) break
    }
    if (!best) {
      if (registerFailed) {
        throw new SfmError('只解出了很少几个关键帧：镜头里静止的东西太少（多半是人占了大半个画面），或者运动太快太糊')
      }
      this.log('起头都只三角化出很少的点 → 按只转不移处理')
      this.resetState()
      return this.rotationResult(kf)
    }
    this.restoreState(best.state)
    const solvedKf = kf.filter((frame) => this.cams.has(frame))
    return this.finishAllFrames(solvedKf)
  }

  /**
   * 从一对起头开始，把关键帧一个一个接上（PnP → 三角化 → 局部 BA → 过滤，每接八个做一次全局 BA），最后全局 BA。
   * 'init' = 起头三角化出的点太少；'register' = 接上的关键帧太少。
   */
  private reconstructKeyframes(kf: number[], init: InitPair): 'ok' | 'init' | 'register' {
    // 起头：第一台在原点，第二台由本质矩阵分解来（基线长度 = 1）
    this.cams.set(init.a, { R: I3(), t: [0, 0, 0] })
    this.cams.set(init.b, { R: init.R, t: init.t })
    this.anchorA = init.a
    this.anchorB = init.b
    this.anchorAxis = [0, 1, 2].reduce((best, i) => (Math.abs(init.t[i] as number) > Math.abs(init.t[best] as number) ? i : best), 0)
    this.triangulateTracks(init.pair.tracks.filter((_, i) => init.inliers[i]))
    if (this.pts.size < 20) return 'init'
    this.bundleAdjust([init.a, init.b], [...this.pts.keys()], { iterations: 20, focal: false })
    this.filterPoints()

    // 往两边一帧一帧接：每次挑挨着已解关键帧、能看到的三维点最多的那个
    const order = new Map(kf.map((frame, i) => [frame, i]))
    const pending = new Set(kf.filter((frame) => !this.cams.has(frame)))
    const failed = new Set<number>()
    let lastGlobal = this.cams.size
    const total = kf.length
    while (pending.size) {
      this.check()
      let next = -1
      let bestCount = -1
      for (const frame of pending) {
        if (failed.has(frame)) continue
        const i = order.get(frame) as number
        const left = kf[i - 1]
        const right = kf[i + 1]
        if (!(left !== undefined && this.cams.has(left)) && !(right !== undefined && this.cams.has(right))) continue
        const count = this.correspondences(frame).length
        if (count > bestCount) {
          bestCount = count
          next = frame
        }
      }
      if (next < 0) break
      const i = order.get(next) as number
      const left = kf[i - 1]
      const right = kf[i + 1]
      const guess = (left !== undefined ? this.cams.get(left) : undefined) ?? (right !== undefined ? this.cams.get(right) : undefined) ?? null
      const cam = this.register(next, guess, 15)
      if (!cam) {
        failed.add(next)
        pending.delete(next)
        continue
      }
      this.cams.set(next, cam)
      pending.delete(next)
      // 这一帧上还没三维点的轨迹三角化
      this.triangulateTracks((this.byFrame[next] ?? []).map((o) => o.t))
      // 局部 BA：这一帧和离它最近的五个已解关键帧
      const window = kf
        .filter((frame) => this.cams.has(frame))
        .sort((a, b) => Math.abs((order.get(a) as number) - i) - Math.abs((order.get(b) as number) - i))
        .slice(0, 6)
      const local = new Set<number>()
      for (const frame of window) for (const o of this.byFrame[frame] ?? []) if (this.pts.has(o.t)) local.add(o.t)
      this.bundleAdjust(window, [...local], { iterations: 8, focal: false })
      this.filterPoints()
      // 定期全局 BA：解出的关键帧比上次全局 BA 时多了两成（至少 8 个）才再做（COLMAP 的 ba_global_images_ratio 一个意思）：
      // 长素材越往后做得越稀，总耗时不跟着关键帧数的平方涨
      if (this.cams.size >= Math.max(lastGlobal + 8, lastGlobal * 1.2)) {
        lastGlobal = this.cams.size
        this.globalRefine(2, 8)
      }
      this.progress('解关键帧', total - pending.size, total)
    }
    const solvedCount = kf.filter((frame) => this.cams.has(frame)).length
    if (solvedCount < Math.max(3, kf.length * 0.3)) return 'register'
    this.globalRefine(this.autoFocal ? 3 : 2)
    return 'ok'
  }

  /** 关键帧都解完以后：其余每一帧拿三维点做位姿优化；解不出的两头插值。整理成结果 */
  private finishAllFrames(solvedKf: number[]): SfmResult {
    // 全部帧：拿三维点做 PnP + 位姿优化；解不出的两头插值
    const solved = new Uint8Array(this.frames)
    for (const frame of solvedKf) solved[frame] = 1
    const keyCams = new Map(this.cams)
    let prev: SfmCamera | null = null
    for (let frame = 0; frame < this.frames; frame += 1) {
      this.check()
      if (keyCams.has(frame)) {
        prev = keyCams.get(frame) as SfmCamera
        continue
      }
      const guess = prev ?? this.interpolate(keyCams, frame)
      const corr = this.correspondences(frame)
      if (guess && corr.length >= 10) {
        const cam = this.refinePose(guess, corr.map((c) => ({ X: c.X, x: c.x, y: c.y })))
        let good = 0
        for (const c of corr) {
          const [u, v, z] = this.project(cam, c.X)
          if (z > 0 && Math.hypot(u - c.x, v - c.y) < this.thrPnp) good += 1
        }
        if (good >= 8 && good >= corr.length * 0.4) {
          this.cams.set(frame, cam)
          solved[frame] = 1
          prev = cam
          if (frame % 10 === 0) this.progress('解每一帧', frame, this.frames)
          continue
        }
      }
      prev = null
    }
    const cams: Array<SfmCamera | null> = []
    const done = new Map<number, SfmCamera>()
    for (let frame = 0; frame < this.frames; frame += 1) if (solved[frame]) done.set(frame, this.cams.get(frame) as SfmCamera)
    for (let frame = 0; frame < this.frames; frame += 1) cams.push(done.get(frame) ?? this.interpolate(done, frame))
    const points: SfmPoint[] = []
    for (const [t, X] of this.pts) {
      const track = this.tracks[t] as FeatureTrack
      let s = 0
      let k = 0
      track.frames.forEach((frame, i) => {
        const cam = done.get(frame)
        if (!cam || this.bad.get(t)?.has(frame)) return
        const [u, v] = this.project(cam, X)
        s += Math.hypot(u - (track.xs[i] as number), v - (track.ys[i] as number))
        k += 1
      })
      points.push({ X, color: track.color, track: t, error: k ? s / k : 0 })
    }
    const rmsPx = this.rms(solvedKf)
    let solvedCount = 0
    for (let i = 0; i < this.frames; i += 1) solvedCount += solved[i] as number
    return {
      mode: 'full',
      focalPx: this.f,
      cams,
      points,
      keyframes: solvedKf,
      rmsPx,
      solved,
      message: `解出 ${solvedCount} / ${this.frames} 帧、${points.length} 个点，误差 ${rmsPx.toFixed(2)} 像素`
    }
  }

  /**
   * 全部已解摄像机 + 全部点的 BA。法方程是稠密的（6 × 摄像机数那么大，解一次 O(n³)），摄像机多了（长素材）就分段：
   * 按帧序每段 BA_WINDOW 台、和上一段重叠 BA_OVERLAP 台，段外的已解摄像机当常量。视频里一个点只被前后一段时间的帧看到，
   * 分段做和整体做结果几乎一样，耗时从按摄像机数的三次方涨变成按一次方涨。
   */
  private globalBA(iterations: number): void {
    const camIds = [...this.cams.keys()].sort((a, b) => a - b)
    const focal = this.autoFocal && camIds.length >= 3
    if (camIds.length <= BA_WINDOW) {
      this.bundleAdjust(camIds, [...this.pts.keys()], { iterations, focal })
      return
    }
    if (focal) {
      // 焦距是全局的：分段做时段外的摄像机当常量，会把焦距钉在原来的值上（实测 6% 的初始误差几乎不动）。
      // 先做一遍「骨架 BA」（Snavely 2008 的 skeletal graph 一个意思）：整段里均匀挑 BA_WINDOW 台（带上起头那一对），
      // 只用这些摄像机上的观测，焦距、这些摄像机、点一起放开；其余关键帧再对着新的点重新求位姿
      const skeleton = new Set<number>()
      const stride = (camIds.length - 1) / (BA_WINDOW - 1)
      for (let i = 0; i < BA_WINDOW; i += 1) skeleton.add(camIds[Math.round(i * stride)] as number)
      for (const anchor of [this.anchorA, this.anchorB]) if (this.cams.has(anchor)) skeleton.add(anchor)
      const points: number[] = []
      for (const t of this.pts.keys()) {
        let seen = 0
        for (const frame of (this.tracks[t] as FeatureTrack).frames) if (skeleton.has(frame) && (seen += 1) >= 2) break
        if (seen >= 2) points.push(t)
      }
      this.bundleAdjust([...skeleton].sort((a, b) => a - b), points, { iterations, focal: true, onlyListed: true })
      for (const id of camIds) {
        if (skeleton.has(id)) continue
        const corr = this.correspondences(id)
        if (corr.length >= 8) this.cams.set(id, this.refinePose(this.cams.get(id) as SfmCamera, corr.map((c) => ({ X: c.X, x: c.x, y: c.y }))))
      }
    }
    // 分段精调（焦距不动）
    for (let s = 0; ; s += BA_WINDOW - BA_OVERLAP) {
      const window = camIds.slice(s, s + BA_WINDOW)
      const points = new Set<number>()
      for (const frame of window) for (const o of this.byFrame[frame] ?? []) if (this.pts.has(o.t)) points.add(o.t)
      this.bundleAdjust(window, [...points], { iterations, focal: false })
      if (s + BA_WINDOW >= camIds.length) break
    }
  }

  /** 全局 BA（焦距自动时一起优化）+ 过滤 + 补三角化，来回几轮 */
  private globalRefine(rounds: number, iterations = 12): void {
    for (let r = 0; r < rounds; r += 1) {
      this.globalBA(iterations)
      this.log(`全局 BA：${this.cams.size} 台摄像机、${this.pts.size} 个点，焦距 ${this.f.toFixed(1)}`)
      const removed = this.filterPoints()
      const unknown: number[] = []
      for (let t = 0; t < this.tracks.length; t += 1) if (!this.pts.has(t)) unknown.push(t)
      const made = this.triangulateTracks(unknown)
      if (!removed && !made) break
    }
  }

  /** 两个已解帧之间插值（旋转球面插值、摄像机中心线性插值）；只有一边就沿用 */
  private interpolate(known: Map<number, SfmCamera>, frame: number): SfmCamera | null {
    let before = -1
    let after = -1
    for (const k of known.keys()) {
      if (k <= frame && k > before) before = k
      if (k >= frame && (after < 0 || k < after)) after = k
    }
    if (before < 0 && after < 0) return null
    if (before < 0) return known.get(after) as SfmCamera
    if (after < 0 || after === before) return known.get(before) as SfmCamera
    const a = known.get(before) as SfmCamera
    const b = known.get(after) as SfmCamera
    const s = (frame - before) / (after - before)
    const q = slerp(rotToQuat(a.R), rotToQuat(b.R), s)
    const R = quatToRot(q)
    const ca = this.center(a)
    const cb = this.center(b)
    const c: V3 = [ca[0] + (cb[0] - ca[0]) * s, ca[1] + (cb[1] - ca[1]) * s, ca[2] + (cb[2] - ca[2]) * s]
    return { R, t: scale(mv3(R, c), -1) }
  }

  /**
   * 镜头没动：全部帧同一个摄像机。点照样给（视口里有个参照）：只要跟得够久、一直没挪地方的轨迹（画面里走动的人、车不要），
   * 方向 = 它在画面里的位置，放在单位距离上。
   */
  private staticResult(kf: number[]): SfmResult {
    const cam: SfmCamera = { R: I3(), t: [0, 0, 0] }
    const minLength = Math.min(this.frames, 12)
    const points: SfmPoint[] = []
    this.tracks.forEach((track, t) => {
      if (track.frames.length < minLength) return
      const x0 = track.xs[0] as number
      const y0 = track.ys[0] as number
      for (let i = 1; i < track.xs.length; i += 1) {
        if (Math.hypot((track.xs[i] as number) - x0, (track.ys[i] as number) - y0) > this.thrFilter) return
      }
      const k = Math.floor(track.frames.length / 2)
      points.push({ X: this.ray(track.xs[k] as number, track.ys[k] as number), color: track.color, track: t, error: 0 })
    })
    return {
      mode: 'static',
      focalPx: this.f,
      cams: Array.from({ length: this.frames }, () => cam),
      points,
      keyframes: kf,
      rmsPx: 0,
      solved: new Uint8Array(this.frames).fill(1),
      message: `镜头基本没动（三脚架 / 固定机位）：摄像机不用动，直接摆平面就和画面对得上；${points.length} 个点放在同一个距离上当参照`
    }
  }

  // ── 6. 只转不移 ──

  /** 像素 → 摄像机坐标系里的单位视线（f 不给 = 整段的焦距；变焦时传这一帧的） */
  private ray(x: number, y: number, f = this.f): V3 {
    return unit([(x - this.cx) / f, (y - this.cy) / f, 1])
  }

  /** 只转模型的重投影误差（像素）：方向 d 转到摄像机里再投影；转到身后算无穷大。f 同上 */
  private rotError(R: M3, d: V3, x: number, y: number, f = this.f): number {
    const P = mv3(R, d)
    if (!(P[2] > 1e-9)) return Infinity
    return Math.hypot((f * P[0]) / P[2] + this.cx - x, (f * P[1]) / P[2] + this.cy - y)
  }

  /** 变焦时焦距的范围（分析帧长边的倍数）：广角到三百多毫米等效 */
  private clampZoom(f: number): number {
    return Math.min(this.long * 12, Math.max(this.long * 0.25, f))
  }

  /**
   * 变焦：b 帧比 a 帧画面放大了多少 —— 同一对点在两帧里的距离之比取中位数（只转不移时 ≈ 两帧焦距之比，
   * 摇镜头本身只让距离变一点点；画面里走动的东西只要不占一半以上就不影响）。点太少、都挤在一块时 null
   */
  private relScale(fa: number, fb: number): number | null {
    const pair = this.pairOf(fa, fb)
    const n = pair.tracks.length
    if (n < 8) return null
    const minD = this.long * 0.08
    const ratios: number[] = []
    for (let k = 0; k < 900 && ratios.length < 300; k += 1) {
      const i = Math.floor(this.rand() * n)
      const j = Math.floor(this.rand() * n)
      if (i === j) continue
      const da = Math.hypot((pair.a[i * 2] as number) - (pair.a[j * 2] as number), (pair.a[i * 2 + 1] as number) - (pair.a[j * 2 + 1] as number))
      if (da < minD) continue
      const db = Math.hypot((pair.b[i * 2] as number) - (pair.b[j * 2] as number), (pair.b[i * 2 + 1] as number) - (pair.b[j * 2 + 1] as number))
      ratios.push(db / da)
    }
    return ratios.length >= 12 ? median(ratios) : null
  }

  /**
   * 两帧之间的相对转动（只转不移的模型）：两组单位视线 a → b，b ≈ R·a。
   * 两点 RANSAC，每次用 Kabsch（正交 Procrustes：H = Σ b·aᵀ 做 SVD，R = U·Vᵀ）；内点再一起估。
   * 比「单应 → K⁻¹HK 正交化」稳：不用先估一个 8 自由度的单应，点少的时候也不容易跑飞。
   */
  private relRotation(fa: number, fb: number, focalA = this.f, focalB = this.f): { R: M3; count: number } | null {
    const pair = this.pairOf(fa, fb)
    const n = pair.tracks.length
    if (n < 8) return null
    const A: V3[] = []
    const B: V3[] = []
    for (let i = 0; i < n; i += 1) {
      A.push(this.ray(pair.a[i * 2] as number, pair.a[i * 2 + 1] as number, focalA))
      B.push(this.ray(pair.b[i * 2] as number, pair.b[i * 2 + 1] as number, focalB))
    }
    const kabsch = (idx: ArrayLike<number>): M3 => {
      const H = new Float64Array(9)
      for (let k = 0; k < idx.length; k += 1) {
        const a = A[idx[k] as number] as V3
        const b = B[idx[k] as number] as V3
        for (let r = 0; r < 3; r += 1) for (let c = 0; c < 3; c += 1) H[r * 3 + c] = (H[r * 3 + c] as number) + (b[r] as number) * (a[c] as number)
      }
      const { U, V } = svd3(H)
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
    // 视线之间的距离 ≈ 角度（弧度）≈ 像素 / 焦距
    const thr = (this.thrE * 2) / focalB
    const countOf = (R: M3, limit: number): number => {
      let c = 0
      for (let i = 0; i < n; i += 1) if (norm(sub(mv3(R, A[i] as V3), B[i] as V3)) < limit) c += 1
      return c
    }
    let best: M3 | null = null
    let bestCount = -1
    for (let it = 0; it < 150; it += 1) {
      const i = Math.floor(this.rand() * n)
      let j = Math.floor(this.rand() * n)
      if (j === i) j = (j + 1) % n
      const R = kabsch([i, j])
      const c = countOf(R, thr)
      if (c > bestCount) {
        bestCount = c
        best = R
      }
    }
    if (!best || bestCount < 6) return null
    let R = best
    for (let round = 0; round < 2; round += 1) {
      const inl: number[] = []
      for (let i = 0; i < n; i += 1) if (norm(sub(mv3(R, A[i] as V3), B[i] as V3)) < thr * 1.5) inl.push(i)
      if (inl.length < 3) break
      R = kabsch(inl)
    }
    const count = countOf(R, thr)
    if (count < Math.max(6, n * 0.3)) return null
    return { R, count }
  }

  /**
   * 只优化一帧的转动（点的方向不动）：其余帧注册时用。
   * zoomFrom 给了 = 变焦：这一帧的焦距（对数）也一起解，从 zoomFrom 起步，带一个很弱的先验拉向它
   * （约等于两个观测：点少、挤在一块、放大倍数定不住时不跑飞）。不变焦时 f 就是整段的焦距
   */
  private refineRotation(R0: M3, obs: Array<{ d: V3; x: number; y: number }>, iterations = 10, zoomFrom?: number): { R: M3; f: number } {
    const H = this.huber
    const zoom = zoomFrom !== undefined
    const np = zoom ? 4 : 3
    const lPrior = zoom ? Math.log(zoomFrom) : 0
    const wPrior = 2 * (0.3 * this.long) ** 2
    const costOf = (R: M3, f: number): number => {
      let s = zoom ? wPrior * (Math.log(f) - lPrior) ** 2 : 0
      for (const o of obs) {
        const e = this.rotError(R, o.d, o.x, o.y, f)
        s += Number.isFinite(e) ? (e <= H ? e * e : 2 * H * e - H * H) : H * H * 50
      }
      return s
    }
    let R = R0
    let f = zoom ? zoomFrom : this.f
    let lambda = 1e-3
    let current = costOf(R, f)
    for (let iter = 0; iter < iterations; iter += 1) {
      const A = new Float64Array(np * np)
      const g = new Float64Array(np)
      for (const o of obs) {
        const P = mv3(R, o.d)
        const z = P[2]
        if (!(z > 1e-9)) continue
        const iz = 1 / z
        const r0 = f * P[0] * iz + this.cx - o.x
        const r1 = f * P[1] * iz + this.cy - o.y
        const e = Math.hypot(r0, r1)
        const wgt = e <= H ? 1 : H / e
        const JP = [f * iz, 0, -f * P[0] * iz * iz, 0, f * iz, -f * P[1] * iz * iz]
        const sk = skew(P)
        const J = new Float64Array(2 * np)
        for (let r = 0; r < 2; r += 1) {
          for (let c = 0; c < 3; c += 1) {
            J[r * np + c] = -((JP[r * 3] as number) * (sk[c] as number) + (JP[r * 3 + 1] as number) * (sk[3 + c] as number) + (JP[r * 3 + 2] as number) * (sk[6 + c] as number))
          }
          // 焦距（对数）：∂r/∂ln f = f·P/z
          if (zoom) J[r * np + 3] = f * (P[r] as number) * iz
        }
        for (let r = 0; r < np; r += 1) {
          g[r] = (g[r] as number) - wgt * ((J[r] as number) * r0 + (J[np + r] as number) * r1)
          for (let c = 0; c < np; c += 1) A[r * np + c] = (A[r * np + c] as number) + wgt * ((J[r] as number) * (J[c] as number) + (J[np + r] as number) * (J[np + c] as number))
        }
      }
      if (zoom) {
        A[15] = (A[15] as number) + wPrior
        g[3] = (g[3] as number) - wPrior * (Math.log(f) - lPrior)
      }
      for (let d = 0; d < np; d += 1) A[d * (np + 1)] = (A[d * (np + 1)] as number) * (1 + lambda) + 1e-9
      const dx = cholSolve(A, np, g)
      if (!dx) break
      const cand = mul3(expRot([dx[0] as number, dx[1] as number, dx[2] as number]), R)
      const candF = zoom ? this.clampZoom(f * Math.exp(dx[3] as number)) : f
      const next = costOf(cand, candF)
      if (next < current) {
        const gain = (current - next) / Math.max(1e-12, current)
        R = cand
        f = candF
        current = next
        lambda = Math.max(1e-7, lambda / 3)
        if (gain < 1e-7) break
      } else {
        lambda *= 5
        if (lambda > 1e6) break
      }
    }
    return { R: orthonormalize(R), f }
  }

  /**
   * 只转不移的 BA（全景拼接那种）：关键帧的转动（第一台固定）+ 每个点的方向（单位向量，切平面上两个自由度）
   * + 焦距（自动时，带同样的弱先验）。LM + Schur 补，Huber 核。
   * opts.zoom（变焦，帧 → 焦距，原地改）：不再是整段一个焦距，每个关键帧一个（对数）：第一帧带同样的弱先验
   * 拉向起步的猜测（定绝对焦距：只转不移时只有画面边上的透视变形管它，转得少就定不住），相邻关键帧之间带一个
   * 很弱的平滑项（约等于两个观测，按隔了几帧摊开）—— 变了多少倍由画面缩放直接定，平滑只防点少的帧跑飞
   */
  private rotationBA(
    frames: number[],
    rots: Map<number, M3>,
    dirs: Map<number, V3>,
    opts: { iterations: number; focal: boolean; zoom?: Map<number, number> }
  ): number {
    const camIndex = new Map<number, number>()
    frames.forEach((frame, i) => camIndex.set(frame, i))
    const fixed = frames[0] as number
    const nc = frames.length
    const zoom = opts.zoom ?? null
    const nf = !zoom && opts.focal && this.autoFocal ? 1 : 0
    const nz = zoom ? nc : 0
    const n = nc * 3 + nf + nz
    const focalOf = (frame: number): number => (zoom ? (zoom.get(frame) as number) : this.f)
    // 变焦的平滑项：按帧号排好的相邻两个关键帧
    const order = [...frames].sort((a, b) => a - b)
    const wSmooth = 2 * (0.3 * this.long) ** 2
    const lf0 = Math.log(this.f0)
    const pointIds = [...dirs.keys()]
    type O = { c: number; frame: number; x: number; y: number }
    const obsList: O[][] = pointIds.map((t) => {
      const track = this.tracks[t] as FeatureTrack
      const out: O[] = []
      track.frames.forEach((frame, k) => {
        const c = camIndex.get(frame)
        if (c === undefined || this.bad.get(t)?.has(frame)) return
        out.push({ c, frame, x: track.xs[k] as number, y: track.ys[k] as number })
      })
      return out
    })
    const H = this.huber
    const wPrior = 0.5 * pointIds.length
    const priorCost = (): number => {
      if (nf) return wPrior * Math.log(this.f / this.f0) ** 2
      if (!zoom) return 0
      let s = wPrior * (Math.log(focalOf(fixed)) - lf0) ** 2
      for (let i = 1; i < order.length; i += 1) {
        const a = order[i - 1] as number
        const b = order[i] as number
        s += (wSmooth / Math.max(1, b - a)) * (Math.log(focalOf(b)) - Math.log(focalOf(a))) ** 2
      }
      return s
    }
    const cost = (): number => {
      let s = priorCost()
      obsList.forEach((list, pi) => {
        const d = dirs.get(pointIds[pi] as number) as V3
        for (const o of list) {
          const e = this.rotError(rots.get(o.frame) as M3, d, o.x, o.y, focalOf(o.frame))
          s += Number.isFinite(e) ? (e <= H ? e * e : 2 * H * e - H * H) : H * H * 50
        }
      })
      return s
    }
    type Blk = { idx: number; size: number; W: Float64Array }
    let lambda = 1e-3
    let current = cost()
    for (let iter = 0; iter < opts.iterations; iter += 1) {
      this.check()
      const S = new Float64Array(n * n)
      const bvec = new Float64Array(n)
      const pts: Array<{ Vinv: Float64Array; gp: [number, number]; blocks: Blk[]; basis: [V3, V3] } | null> = []
      obsList.forEach((list, pi) => {
        const d = dirs.get(pointIds[pi] as number) as V3
        const basis = tangentBasis(d)
        const V = new Float64Array(4)
        const gp: [number, number] = [0, 0]
        const blocks = new Map<number, Blk>()
        for (const o of list) {
          const R = rots.get(o.frame) as M3
          const P = mv3(R, d)
          const z = P[2]
          if (!(z > 1e-9)) continue
          const iz = 1 / z
          const fc = focalOf(o.frame)
          const r0 = fc * P[0] * iz + this.cx - o.x
          const r1 = fc * P[1] * iz + this.cy - o.y
          const e = Math.hypot(r0, r1)
          const wgt = e <= H ? 1 : H / e
          const JP = [fc * iz, 0, -fc * P[0] * iz * iz, 0, fc * iz, -fc * P[1] * iz * iz]
          // 点：∂P/∂δ = R·[b1 b2]
          const Rb1 = mv3(R, basis[0])
          const Rb2 = mv3(R, basis[1])
          const Jd = [
            (JP[0] as number) * Rb1[0] + (JP[1] as number) * Rb1[1] + (JP[2] as number) * Rb1[2],
            (JP[0] as number) * Rb2[0] + (JP[1] as number) * Rb2[1] + (JP[2] as number) * Rb2[2],
            (JP[3] as number) * Rb1[0] + (JP[4] as number) * Rb1[1] + (JP[5] as number) * Rb1[2],
            (JP[3] as number) * Rb2[0] + (JP[4] as number) * Rb2[1] + (JP[5] as number) * Rb2[2]
          ] as [number, number, number, number]
          V[0] = (V[0] as number) + wgt * (Jd[0] * Jd[0] + Jd[2] * Jd[2])
          V[1] = (V[1] as number) + wgt * (Jd[0] * Jd[1] + Jd[2] * Jd[3])
          V[3] = (V[3] as number) + wgt * (Jd[1] * Jd[1] + Jd[3] * Jd[3])
          gp[0] -= wgt * (Jd[0] * r0 + Jd[2] * r1)
          gp[1] -= wgt * (Jd[1] * r0 + Jd[3] * r1)
          const parts: Array<{ idx: number; size: number; J: Float64Array }> = []
          if (o.frame !== fixed) {
            // 摄像机（左乘小转动）：∂P/∂ω = −[P]×
            const sk = skew(P)
            const Jc = new Float64Array(6)
            for (let r = 0; r < 2; r += 1) {
              for (let c = 0; c < 3; c += 1) {
                Jc[r * 3 + c] = -((JP[r * 3] as number) * (sk[c] as number) + (JP[r * 3 + 1] as number) * (sk[3 + c] as number) + (JP[r * 3 + 2] as number) * (sk[6 + c] as number))
              }
            }
            parts.push({ idx: o.c * 3, size: 3, J: Jc })
          }
          if (nf) parts.push({ idx: nc * 3, size: 1, J: new Float64Array([P[0] * iz, P[1] * iz]) })
          // 变焦：这一帧焦距的对数，∂r/∂ln f = f·P/z
          if (zoom) parts.push({ idx: nc * 3 + o.c, size: 1, J: new Float64Array([fc * P[0] * iz, fc * P[1] * iz]) })
          for (const part of parts) {
            for (let r = 0; r < part.size; r += 1) {
              const j0 = part.J[r] as number
              const j1 = part.J[part.size + r] as number
              bvec[part.idx + r] = (bvec[part.idx + r] as number) - wgt * (j0 * r0 + j1 * r1)
              for (let c = 0; c < part.size; c += 1) {
                const at = (part.idx + r) * n + part.idx + c
                S[at] = (S[at] as number) + wgt * (j0 * (part.J[c] as number) + j1 * (part.J[part.size + c] as number))
              }
            }
            for (const other of parts) {
              if (other === part || other.idx < part.idx) continue
              for (let r = 0; r < part.size; r += 1) {
                for (let c = 0; c < other.size; c += 1) {
                  const v = wgt * ((part.J[r] as number) * (other.J[c] as number) + (part.J[part.size + r] as number) * (other.J[other.size + c] as number))
                  const a1 = (part.idx + r) * n + other.idx + c
                  const a2 = (other.idx + c) * n + part.idx + r
                  S[a1] = (S[a1] as number) + v
                  S[a2] = (S[a2] as number) + v
                }
              }
            }
            let blk = blocks.get(part.idx)
            if (!blk) blocks.set(part.idx, (blk = { idx: part.idx, size: part.size, W: new Float64Array(part.size * 2) }))
            for (let r = 0; r < part.size; r += 1) {
              for (let c = 0; c < 2; c += 1) {
                blk.W[r * 2 + c] = (blk.W[r * 2 + c] as number) + wgt * ((part.J[r] as number) * (Jd[c] as number) + (part.J[part.size + r] as number) * (Jd[2 + c] as number))
              }
            }
          }
        }
        V[2] = V[1] as number
        V[0] = (V[0] as number) * (1 + lambda) + 1e-9
        V[3] = (V[3] as number) * (1 + lambda) + 1e-9
        const det = (V[0] as number) * (V[3] as number) - (V[1] as number) * (V[2] as number)
        if (!(Math.abs(det) > 1e-300)) {
          pts.push(null)
          return
        }
        const Vinv = new Float64Array([(V[3] as number) / det, -(V[1] as number) / det, -(V[2] as number) / det, (V[0] as number) / det])
        pts.push({ Vinv, gp, blocks: [...blocks.values()], basis })
      })
      if (nf) {
        const at = nc * 3
        const lr = Math.log(this.f / this.f0)
        S[at * n + at] = (S[at * n + at] as number) + wPrior / (this.f * this.f)
        bvec[at] = (bvec[at] as number) - (wPrior * lr) / this.f
      }
      if (zoom) {
        // 第一帧的先验 + 相邻关键帧的平滑项（都在焦距的对数上）
        const base = nc * 3
        const at = base + (camIndex.get(fixed) as number)
        S[at * n + at] = (S[at * n + at] as number) + wPrior
        bvec[at] = (bvec[at] as number) - wPrior * (Math.log(focalOf(fixed)) - lf0)
        for (let i = 1; i < order.length; i += 1) {
          const a = order[i - 1] as number
          const b = order[i] as number
          const w = wSmooth / Math.max(1, b - a)
          const ia = base + (camIndex.get(a) as number)
          const ib = base + (camIndex.get(b) as number)
          const dl = Math.log(focalOf(b)) - Math.log(focalOf(a))
          S[ia * n + ia] = (S[ia * n + ia] as number) + w
          S[ib * n + ib] = (S[ib * n + ib] as number) + w
          S[ia * n + ib] = (S[ia * n + ib] as number) - w
          S[ib * n + ia] = (S[ib * n + ia] as number) - w
          bvec[ia] = (bvec[ia] as number) + w * dl
          bvec[ib] = (bvec[ib] as number) - w * dl
        }
      }
      // Schur 补：S −= W V⁻¹ Wᵀ，b −= W V⁻¹ gp
      for (const pb of pts) {
        if (!pb) continue
        const { Vinv, gp, blocks } = pb
        const WV = blocks.map((blk) => {
          const out = new Float64Array(blk.size * 2)
          for (let r = 0; r < blk.size; r += 1) {
            for (let c = 0; c < 2; c += 1) out[r * 2 + c] = (blk.W[r * 2] as number) * (Vinv[c] as number) + (blk.W[r * 2 + 1] as number) * (Vinv[2 + c] as number)
          }
          return out
        })
        blocks.forEach((bi, i) => {
          const wv = WV[i] as Float64Array
          for (let r = 0; r < bi.size; r += 1) bvec[bi.idx + r] = (bvec[bi.idx + r] as number) - ((wv[r * 2] as number) * gp[0] + (wv[r * 2 + 1] as number) * gp[1])
          blocks.forEach((bj) => {
            if (bj.idx < bi.idx) return
            for (let r = 0; r < bi.size; r += 1) {
              for (let c = 0; c < bj.size; c += 1) {
                const v = (wv[r * 2] as number) * (bj.W[c * 2] as number) + (wv[r * 2 + 1] as number) * (bj.W[c * 2 + 1] as number)
                const a1 = (bi.idx + r) * n + bj.idx + c
                S[a1] = (S[a1] as number) - v
                if (bj.idx !== bi.idx) {
                  const a2 = (bj.idx + c) * n + bi.idx + r
                  S[a2] = (S[a2] as number) - v
                }
              }
            }
          })
        })
      }
      // 固定的第一台：那几行没有任何项，对角给 1
      const fc = camIndex.get(fixed) as number
      for (let p = 0; p < 3; p += 1) {
        const k = fc * 3 + p
        S[k * n + k] = 1
        bvec[k] = 0
      }
      for (let d = 0; d < n; d += 1) S[d * n + d] = (S[d * n + d] as number) * (1 + lambda) + 1e-9
      const dc = cholSolve(S, n, bvec)
      if (!dc) {
        lambda *= 10
        continue
      }
      const backupRots = new Map(rots)
      const backupDirs = new Map(dirs)
      const backupF = this.f
      const backupZoom = zoom ? new Map(zoom) : null
      frames.forEach((frame, ci) => {
        if (frame === fixed) return
        const o = ci * 3
        rots.set(frame, mul3(expRot([dc[o] as number, dc[o + 1] as number, dc[o + 2] as number]), rots.get(frame) as M3))
      })
      if (nf) this.f = Math.min(this.long * 3, Math.max(this.long * 0.3, this.f + (dc[nc * 3] as number)))
      if (zoom) frames.forEach((frame, ci) => zoom.set(frame, this.clampZoom(focalOf(frame) * Math.exp(dc[nc * 3 + ci] as number))))
      pts.forEach((pb, pi) => {
        if (!pb) return
        const t = pointIds[pi] as number
        const rhs: [number, number] = [pb.gp[0], pb.gp[1]]
        for (const blk of pb.blocks) {
          for (let c = 0; c < 2; c += 1) {
            let s = 0
            for (let r = 0; r < blk.size; r += 1) s += (blk.W[r * 2 + c] as number) * (dc[blk.idx + r] as number)
            rhs[c] -= s
          }
        }
        const d0 = (pb.Vinv[0] as number) * rhs[0] + (pb.Vinv[1] as number) * rhs[1]
        const d1 = (pb.Vinv[2] as number) * rhs[0] + (pb.Vinv[3] as number) * rhs[1]
        const d = dirs.get(t) as V3
        dirs.set(t, unit(add(d, add(scale(pb.basis[0], d0), scale(pb.basis[1], d1)))))
      })
      const next = cost()
      if (next < current) {
        const gain = (current - next) / Math.max(1e-12, current)
        current = next
        lambda = Math.max(1e-7, lambda / 3)
        if (gain < 1e-6) break
      } else {
        for (const [k, v] of backupRots) rots.set(k, v)
        for (const [k, v] of backupDirs) dirs.set(k, v)
        this.f = backupF
        if (zoom && backupZoom) for (const [k, v] of backupZoom) zoom.set(k, v)
        lambda *= 4
        if (lambda > 1e6) break
      }
    }
    for (const frame of frames) rots.set(frame, orthonormalize(rots.get(frame) as M3))
    return current
  }

  /**
   * 试一下只转不移（变焦时先试、核对时只试）：解得出、误差小、关键帧上绝大部分观测都对得上才算数；不算数的把状态清掉、返回 null。
   * 光看误差不够：镜头其实在移动时，近处有视差的点被当外点整片扔掉，剩下的远处点照样对得很齐
   */
  private tryRotation(kf: number[]): SfmResult | null {
    this.rotationFit = null
    const pct = (v: number): string => `${(v * 100).toFixed(0)}%`
    try {
      const res = this.rotationResult(kf)
      const fit = this.rotationFit as { rms: number; kept: number } | null
      if (fit && fit.rms <= this.thrFilter * ROT_FIT_RMS && fit.kept >= ROT_FIT_KEPT) {
        this.log(`只转不移对得上：误差 ${fit.rms.toFixed(2)} 像素，关键帧上的观测留下 ${pct(fit.kept)}`)
        return res
      }
      if (fit) this.log(`只转不移对不上：误差 ${fit.rms.toFixed(2)} 像素，关键帧上的观测留下 ${pct(fit.kept)}`)
    } catch (error) {
      if (!(error instanceof SfmError)) throw error
      const fit = this.rotationFit as { rms: number; kept: number } | null
      this.log(`只转不移解不出：${error.message}${fit ? `（误差 ${fit.rms.toFixed(2)}，留下 ${pct(fit.kept)}）` : ''}`)
    }
    this.resetState()
    return null
  }

  /** 只转模式的过滤：误差超过阈值的观测标坏（画面里在动的东西），剩下不到两个观测的点删掉。focalAt：变焦时每帧的焦距 */
  private filterRotation(rots: Map<number, M3>, dirs: Map<number, V3>, focalAt: (frame: number) => number = () => this.f): number {
    let removed = 0
    for (const [t, d] of [...dirs]) {
      const track = this.tracks[t] as FeatureTrack
      let good = 0
      track.frames.forEach((frame, k) => {
        const R = rots.get(frame)
        if (!R || this.bad.get(t)?.has(frame)) return
        if (this.rotError(R, d, track.xs[k] as number, track.ys[k] as number, focalAt(frame)) > this.thrFilter) this.markBad(t, frame)
        else good += 1
      })
      if (good < 2) {
        dirs.delete(t)
        removed += 1
      }
    }
    return removed
  }

  /**
   * 只转不移（原地摇镜头、三脚架上转、手持时位置基本没变）：深度解不出来，只解每一帧的转动。照全景拼接的做法：
   *   1. 相邻关键帧之间视线对齐（Kabsch + 两点 RANSAC）求相对转动，串起来当初值；
   *   2. 每条轨迹一个方向（单位向量），关键帧上看到的视线平均当初值；
   *   3. 只转的 BA：关键帧转动 + 点的方向 + 焦距一起优化，过滤外点（画面里走动的人、车、水面反光），再优化一遍；
   *   4. 其余帧：点不动，从前一帧的转动开始只优化这一帧；解不出的两头插值。
   * 点放在离摄像机单位距离的球面上（远景、天空、墙面够用）。整段转动不到一个多像素 → 判成固定机位（点照样给）。
   * 变焦（opts.zoom）：1 的初值先按点对距离之比估每个关键帧放大了多少（relScale），3 里每个关键帧一个焦距，4 里这一帧的焦距也一起解；
   * 转得少、但焦距变了的不算固定机位（机位不动只变焦）。
   */
  private rotationResult(kf: number[]): SfmResult {
    this.resetState()
    const zoom = this.zoom
    // 变焦：每个关键帧一个焦距 —— 第一帧按整段的猜法，往后按画面放大了多少乘上去（BA 里再一起优化）
    const fz = new Map<number, number>()
    const rots = new Map<number, M3>()
    rots.set(kf[0] as number, I3())
    fz.set(kf[0] as number, this.f)
    const focalAt = (frame: number): number => (zoom ? (fz.get(frame) ?? this.f) : this.f)
    let lastGood = kf[0] as number
    for (let i = 1; i < kf.length; i += 1) {
      this.check()
      const fb = kf[i] as number
      const prevKf = kf[i - 1] as number
      // 先和前一个关键帧接；前一个没接上就和最近一个接上的接
      const from = rots.has(prevKf) ? prevKf : lastGood
      const relTo = (base: number): { R: M3; f: number } | null => {
        const fA = focalAt(base)
        const fB = zoom ? this.clampZoom(fA * (this.relScale(base, fb) ?? 1)) : this.f
        const rel = this.relRotation(base, fb, fA, fB)
        return rel ? { R: rel.R, f: fB } : null
      }
      let rel = relTo(from)
      let base = from
      if (!rel && from !== lastGood) {
        rel = relTo(lastGood)
        base = lastGood
      }
      if (!rel) continue
      rots.set(fb, mul3(rel.R, rots.get(base) as M3))
      if (zoom) fz.set(fb, rel.f)
      lastGood = fb
      this.progress('解转动', i, kf.length)
    }
    const frames = [...rots.keys()].sort((a, b) => a - b)
    const dirs = new Map<number, V3>()
    this.tracks.forEach((track, t) => {
      let dir: V3 = [0, 0, 0]
      let count = 0
      track.frames.forEach((frame, i) => {
        const R = rots.get(frame)
        if (!R) return
        dir = add(dir, mv3(tr3(R), this.ray(track.xs[i] as number, track.ys[i] as number, focalAt(frame))))
        count += 1
      })
      if (count >= 2 && norm(dir) > 1e-9) dirs.set(t, unit(dir))
    })
    if (frames.length < 2 || dirs.size < 20) {
      throw new SfmError('画面里能跟住的点太少（纹理少、太暗、太糊，或者人占满了画面）：固定机位的镜头不用跟踪，直接用默认摄像机')
    }
    const focal = this.autoFocal && frames.length >= 3
    const zoomMap = zoom ? fz : undefined
    this.rotationBA(frames, rots, dirs, { iterations: 15, focal, zoom: zoomMap })
    this.filterRotation(rots, dirs, focalAt)
    this.rotationBA(frames, rots, dirs, { iterations: 10, focal, zoom: zoomMap })
    this.filterRotation(rots, dirs, focalAt)
    if (dirs.size < 12) throw new SfmError('镜头只转不移，但能对上的点太少：画面里在动的东西太多（人、车、水面），或者太糊')
    // 其余帧（allF：每帧的焦距；不变焦时都是整段那一个）
    const all = new Map<number, M3>()
    const allF = new Map<number, number>()
    const solved = new Uint8Array(this.frames)
    for (const frame of frames) {
      all.set(frame, rots.get(frame) as M3)
      allF.set(frame, focalAt(frame))
      solved[frame] = 1
    }
    // 变焦：其余帧的焦距从前后两个关键帧（按对数）插出来起步
    const keyFocal = (frame: number): number => {
      let lo = -1
      let hi = -1
      for (const k of frames) {
        if (k <= frame) lo = k
        if (k >= frame && hi < 0) hi = k
      }
      if (lo < 0) return focalAt(hi)
      if (hi < 0 || hi === lo) return focalAt(lo)
      const t = (frame - lo) / (hi - lo)
      return Math.exp(Math.log(focalAt(lo)) * (1 - t) + Math.log(focalAt(hi)) * t)
    }
    let prev: M3 | null = null
    for (let frame = 0; frame < this.frames; frame += 1) {
      this.check()
      const key = rots.get(frame)
      if (key) {
        prev = key
        continue
      }
      const obs: Array<{ d: V3; x: number; y: number }> = []
      for (const o of this.byFrame[frame] ?? []) {
        const d = dirs.get(o.t)
        if (d) obs.push({ d, x: o.x, y: o.y })
      }
      let guess = prev
      if (!guess) {
        let near = -1
        for (const k of frames) if (near < 0 || Math.abs(k - frame) < Math.abs(near - frame)) near = k
        guess = near >= 0 ? (rots.get(near) as M3) : null
      }
      if (guess && obs.length >= 8) {
        const fit = this.refineRotation(guess, obs, 10, zoom ? keyFocal(frame) : undefined)
        let good = 0
        for (const o of obs) if (this.rotError(fit.R, o.d, o.x, o.y, fit.f) < this.thrPnp) good += 1
        if (good >= 8 && good >= obs.length * 0.5) {
          all.set(frame, fit.R)
          allF.set(frame, fit.f)
          solved[frame] = 1
          prev = fit.R
          if (frame % 10 === 0) this.progress('解每一帧', frame, this.frames)
          continue
        }
      }
      prev = null
    }
    const known = new Map<number, SfmCamera>()
    for (const [frame, R] of all) known.set(frame, { R, t: [0, 0, 0] })
    const cams = Array.from({ length: this.frames }, (_, frame) => known.get(frame) ?? this.interpolate(known, frame))
    // 误差：关键帧上的好观测
    let s2 = 0
    let k2 = 0
    const points: SfmPoint[] = []
    for (const [t, d] of dirs) {
      const track = this.tracks[t] as FeatureTrack
      let s = 0
      let k = 0
      track.frames.forEach((frame, i) => {
        const R = all.get(frame)
        if (!R || this.bad.get(t)?.has(frame)) return
        const e = this.rotError(R, d, track.xs[i] as number, track.ys[i] as number, allF.get(frame) ?? this.f)
        if (!Number.isFinite(e)) return
        s += e
        k += 1
        if (rots.has(frame)) {
          s2 += e * e
          k2 += 1
        }
      })
      points.push({ X: d, color: track.color, track: t, error: k ? s / k : 0 })
    }
    const rmsPx = k2 ? Math.sqrt(s2 / k2) : 0
    // 只转模型解释了多少：在两个以上关键帧上出现过的轨迹，它们在关键帧上的观测里没被当外点扔掉的占比
    // （镜头其实在移动时，近处有视差的点整片被扔掉，误差只按剩下的远处点算，光看误差看不出来）
    let obsAll = 0
    let obsKept = 0
    this.tracks.forEach((track, t) => {
      let seen = 0
      for (const frame of track.frames) if (rots.has(frame)) seen += 1
      if (seen < 2) return
      obsAll += seen
      if (!dirs.has(t)) return
      for (const frame of track.frames) if (rots.has(frame) && !this.bad.get(t)?.has(frame)) obsKept += 1
    })
    this.rotationFit = { rms: rmsPx, kept: obsAll ? obsKept / obsAll : 0 }
    if (rmsPx > this.thrFilter * 1.2) {
      throw new SfmError(`镜头只转不移，但转动对不齐（误差 ${rmsPx.toFixed(1)} 像素）：画面里在动的东西太多，或者镜头其实在移动、只是视差太小`)
    }
    let solvedCount = 0
    for (let i = 0; i < this.frames; i += 1) solvedCount += solved[i] as number
    // 整段转动不到一个多像素：固定机位（摄像机全用第一帧的，点照样给 —— 视口里有个参照）
    let maxAngle = 0
    const R0 = all.get(0) ?? (rots.get(frames[0] as number) as M3)
    for (const R of all.values()) {
      const rel = mul3(R, tr3(R0))
      const c = Math.min(1, Math.max(-1, ((rel[0] as number) + (rel[4] as number) + (rel[8] as number) - 1) / 2))
      maxAngle = Math.max(maxAngle, Math.acos(c))
    }
    // 变焦：焦距最长是最短的几倍（不到 0.5% 算没变焦）；结果里的整段焦距用中位数
    let zoomSpan = 1
    let fMid = this.f
    if (zoom) {
      let lo = Infinity
      let hi = 0
      for (const v of allF.values()) {
        lo = Math.min(lo, v)
        hi = Math.max(hi, v)
      }
      zoomSpan = hi / lo
      fMid = median([...allF.values()])
    }
    const still = maxAngle * fMid < this.long * 0.0025
    if (still && zoomSpan < 1.005) {
      const fixedCam: SfmCamera = { R: R0, t: [0, 0, 0] }
      return {
        mode: 'static',
        focalPx: fMid,
        cams: Array.from({ length: this.frames }, () => fixedCam),
        points,
        keyframes: frames,
        rmsPx,
        solved: new Uint8Array(this.frames).fill(1),
        message: `镜头基本没动（整段转动不到 ${(maxAngle * DEG).toFixed(2)}°）：固定机位，摄像机不用动；${points.length} 个点放在同一个距离上当参照`
      }
    }
    let focalsPx: Float64Array | undefined
    let zoomText = ''
    if (zoom) {
      focalsPx = new Float64Array(this.frames).fill(Number.NaN)
      for (const [frame, v] of allF) focalsPx[frame] = v
      zoomText =
        `；变焦：每帧单独解了焦距（最长是最短的 ${zoomSpan.toFixed(2)} 倍）` +
        // 只转不移时绝对焦距只靠画面边上的透视变形定，转得少就定不住（变了几倍照样准）
        (maxAngle * DEG < 4 ? `；镜头最多只转了 ${(maxAngle * DEG).toFixed(1)}°，绝对焦距定不准（基本是按常见手机镜头猜的）` : '')
    }
    return {
      mode: 'rotation',
      focalPx: fMid,
      ...(focalsPx ? { focalsPx } : {}),
      cams,
      points,
      keyframes: frames,
      rmsPx,
      solved,
      message:
        (still
          ? `镜头没挪也基本没转、只在变焦：解出 ${solvedCount} / ${this.frames} 帧`
          : `镜头只转不移（原地摇）：解出 ${solvedCount} / ${this.frames} 帧的转动`) +
        `、${points.length} 个点，误差 ${rmsPx.toFixed(2)} 像素；没有视差，点放在同一个距离上（远景、天空、墙面这类够用）${zoomText}`
    }
  }
}

/**
 * 打包成定长数组（Worker 交给主线程、主线程再烤成 3D合成坐标）：
 * cams = count × 7（R 的四元数 x y z w + 摄像机中心 −Rᵀt；解不出的帧全是 NaN）；
 * 点太多时留重投影误差最小的 maxPoints 个；pointTracks = 每个点是哪条轨迹（自检用）；
 * focals = 变焦时每帧的焦距（count 个，没真解出来的是 NaN，烤的时候插），不变焦是 null。
 */
export function packCameraSolve(
  res: SfmResult,
  count: number,
  maxPoints: number
): { cams: Float32Array; solved: Uint8Array; points: Float32Array; colors: Uint8Array; pointTracks: Int32Array; focals: Float32Array | null } {
  let focals: Float32Array | null = null
  if (res.focalsPx) {
    focals = new Float32Array(count).fill(Number.NaN)
    for (let i = 0; i < Math.min(count, res.focalsPx.length); i += 1) focals[i] = res.focalsPx[i] as number
  }
  const cams = new Float32Array(count * 7).fill(Number.NaN)
  const solved = new Uint8Array(count)
  res.cams.forEach((cam, i) => {
    if (!cam || i >= count) return
    const q = rotToQuat(cam.R)
    const c = mv3(tr3(cam.R), cam.t)
    cams.set([q[0], q[1], q[2], q[3], -c[0], -c[1], -c[2]], i * 7)
    solved[i] = res.solved[i] ?? 0
  })
  const kept = res.points.length > maxPoints ? [...res.points].sort((a, b) => a.error - b.error).slice(0, maxPoints) : res.points
  const points = new Float32Array(kept.length * 3)
  const colors = new Uint8Array(kept.length * 3)
  const pointTracks = new Int32Array(kept.length)
  kept.forEach((p, i) => {
    points.set(p.X, i * 3)
    colors[i * 3] = (p.color >> 16) & 255
    colors[i * 3 + 1] = (p.color >> 8) & 255
    colors[i * 3 + 2] = p.color & 255
    pointTracks[i] = p.track
  })
  return { cams, solved, points, colors, pointTracks, focals }
}

/** 世界坐标叉积用的小工具也导出给自检 */
export const sfmInternals = { cross, quatToRot, rotToQuat }
