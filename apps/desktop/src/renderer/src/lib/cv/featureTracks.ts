/**
 * 点云跟踪的第一步：整幅画面上挑角点、逐帧 KLT 光流跟下去，攒成一条条「特征轨迹」（同一个空间点在各帧的像素位置）。
 *
 * 对应 COLMAP 的「特征提取 + 匹配」两步。视频是有序的，相邻帧用光流跟比 SIFT 两两匹配准、轨迹也长
 * （COLMAP 对视频也建议顺序匹配）。几条规矩：
 * - 前后向一致性：正着跟过去、再倒着跟回来，回不到原位（> 1 像素）的丢掉 —— 遮挡、出画、弱纹理大多死在这一步；
 * - 点少了就补：在没有点的地方再挑（离已有点 minDist 以内不挑），画面始终铺满点；
 * - exclude 掩码（非 0 = 别在这儿挑）：画面里走动的人不是静止场景的一部分，挑在人身上的点会把摄像机带偏；
 * - 每条轨迹记下第一次出现时那个像素的颜色，点云按它上色。
 *
 * 坐标：分析帧像素（OpenCV 的像素中心是整数点）。
 */
import type { CvLike, CvMat } from './cvTypes'
import type { GrayFrame, RgbaFrame } from './trackCore'

export type FeatureTrack = {
  /** 出现在哪几帧（分析帧序号，递增） */
  frames: number[]
  xs: number[]
  ys: number[]
  /** 0xRRGGBB */
  color: number
}

export type FeatureTrackSet = {
  w: number
  h: number
  /** 一共几帧（序号 0..frames-1） */
  frames: number
  tracks: FeatureTrack[]
}

export class FeatureTracker {
  readonly tracks: FeatureTrack[] = []
  private prev: CvMat | null = null
  /** 还活着的轨迹：在 tracks 里的序号 + 最后一帧的位置 */
  private live: Array<{ track: number; x: number; y: number }> = []
  private readonly minDist: number
  private readonly fbLimit: number
  private frameCount = 0

  constructor(
    private readonly cv: CvLike,
    private readonly opts: { w: number; h: number; maxFeatures: number }
  ) {
    const long = Math.max(opts.w, opts.h)
    this.minDist = Math.max(6, long / 70)
    this.fbLimit = Math.max(0.7, long / 1000)
  }

  get liveCount(): number {
    return this.live.length
  }

  /** 喂一帧。exclude（w×h，非 0 = 别在这儿挑新点、已有的点跟到这里也丢掉） */
  step(index: number, gray: GrayFrame, rgba: RgbaFrame | null, exclude: Uint8Array | null): void {
    const { cv } = this
    const next = new cv.Mat(gray.h, gray.w, cv.CV_8UC1)
    next.data.set(gray.data)
    try {
      if (this.prev && this.live.length) this.follow(this.prev, next, index, exclude)
      // 少于八成就补；起头那一帧直接挑满
      if (this.live.length < this.opts.maxFeatures * 0.8) this.replenish(next, index, rgba, exclude)
      this.prev?.delete()
      this.prev = next
      this.frameCount = Math.max(this.frameCount, index + 1)
    } catch (error) {
      next.delete()
      throw error
    }
  }

  private follow(from: CvMat, to: CvMat, index: number, exclude: Uint8Array | null): void {
    const { cv } = this
    const n = this.live.length
    const pts: number[] = []
    for (const item of this.live) pts.push(item.x, item.y)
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
      cv.calcOpticalFlowPyrLK(from, to, p0, p1, st, err, win, 3, crit)
      cv.calcOpticalFlowPyrLK(to, from, p1, pb, st2, err2, win, 3, crit)
      const { w, h } = this.opts
      const lim = this.fbLimit * this.fbLimit
      const kept: Array<{ track: number; x: number; y: number }> = []
      for (let i = 0; i < n; i += 1) {
        if (!st.data[i] || !st2.data[i]) continue
        const x = p1.data32F[i * 2] as number
        const y = p1.data32F[i * 2 + 1] as number
        if (!(x >= 2 && y >= 2 && x < w - 2 && y < h - 2)) continue
        const dx = (pb.data32F[i * 2] as number) - (pts[i * 2] as number)
        const dy = (pb.data32F[i * 2 + 1] as number) - (pts[i * 2 + 1] as number)
        if (dx * dx + dy * dy > lim) continue
        if (exclude && exclude[Math.floor(y) * w + Math.floor(x)]) continue
        const item = this.live[i] as { track: number; x: number; y: number }
        const track = this.tracks[item.track] as FeatureTrack
        track.frames.push(index)
        track.xs.push(x)
        track.ys.push(y)
        kept.push({ track: item.track, x, y })
      }
      this.live = kept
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

  private replenish(gray: CvMat, index: number, rgba: RgbaFrame | null, exclude: Uint8Array | null): void {
    const { cv } = this
    const { w, h, maxFeatures } = this.opts
    const want = maxFeatures - this.live.length
    if (want <= 0) return
    const maskData = new Uint8Array(w * h).fill(255)
    // 边上一圈不挑（光流在边上不稳），人身上不挑，已有点附近不挑
    const border = Math.round(this.minDist)
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        if (x < border || y < border || x >= w - border || y >= h - border || (exclude && exclude[y * w + x])) maskData[y * w + x] = 0
      }
    }
    const r = Math.ceil(this.minDist)
    for (const item of this.live) {
      const px = Math.round(item.x)
      const py = Math.round(item.y)
      for (let y = Math.max(0, py - r); y <= Math.min(h - 1, py + r); y += 1) maskData.fill(0, y * w + Math.max(0, px - r), y * w + Math.min(w - 1, px + r) + 1)
    }
    const mask = new cv.Mat(h, w, cv.CV_8UC1)
    const corners = new cv.Mat()
    try {
      mask.data.set(maskData)
      cv.goodFeaturesToTrack(gray, corners, Math.max(1, want), 0.006, this.minDist, mask, 7, false, 0.04)
      const found = corners.data32F
      for (let i = 0; i < corners.rows; i += 1) {
        const x = found[i * 2] as number
        const y = found[i * 2 + 1] as number
        let color = 0x808080
        if (rgba) {
          const o = (Math.round(y) * w + Math.round(x)) * 4
          color = (((rgba.data[o] as number) << 16) | ((rgba.data[o + 1] as number) << 8) | (rgba.data[o + 2] as number)) >>> 0
        }
        this.tracks.push({ frames: [index], xs: [x], ys: [y], color })
        this.live.push({ track: this.tracks.length - 1, x, y })
      }
    } finally {
      mask.delete()
      corners.delete()
    }
  }

  /** 收工：只留至少出现在 minLength 帧里的轨迹（太短的三角化不出来） */
  finish(minLength = 3): FeatureTrackSet {
    this.prev?.delete()
    this.prev = null
    return {
      w: this.opts.w,
      h: this.opts.h,
      frames: this.frameCount,
      tracks: this.tracks.filter((track) => track.frames.length >= minLength)
    }
  }

  dispose(): void {
    this.prev?.delete()
    this.prev = null
  }
}

/**
 * 人脸框 → 「人」的大致范围（分析帧像素）：以脸为中心左右各一个半脸宽（肩膀那么宽）、往上半个脸高（头发）、
 * 往下一直到画面底（身子）。这里面不挑跟踪点：口播画面里人在动、背景不动，人身上的点会把摄像机带偏。
 * 没有脸返回 null。
 */
export function peopleMask(faces: ReadonlyArray<{ x: number; y: number; w: number; h: number }>, w: number, h: number): Uint8Array | null {
  if (!faces.length) return null
  const mask = new Uint8Array(w * h)
  for (const f of faces) {
    const x0 = Math.max(0, Math.floor(f.x - f.w))
    const x1 = Math.min(w, Math.ceil(f.x + f.w * 2))
    const y0 = Math.max(0, Math.floor(f.y - f.h * 0.5))
    if (x1 <= x0) continue
    for (let y = y0; y < h; y += 1) mask.fill(1, y * w + x0, y * w + x1)
  }
  return mask
}
