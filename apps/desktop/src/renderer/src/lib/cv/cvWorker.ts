/**
 * OpenCV Worker：平面跟踪、人脸检测 / 跟随、智能框选（GrabCut）全在这里跑。
 *
 * 为什么放 Worker：opencv.js 是同步的 WASM，一帧光流 + 校正二三十毫秒，几百帧连着跑，
 * 放主线程预览和界面全卡死。解码也在这里（mediabunny + WebCodecs）：主线程只给一个 kb-media 地址，
 * 几百帧像素不用跨线程搬。
 *
 * 一次只跑一个活（opencv.js 单线程、WASM 堆只有一份）：后来的排队；取消对排队中的和正在跑的都有效
 * （逐帧检查一次）。
 *
 * 不引 webworker 的类型库（和 DOM 类型库同时开会互相冲突），只描述用到的成员。
 */
import * as cvModule from '@techstark/opencv-js'
import { ALL_FORMATS, CanvasSink, Input, UrlSource, type InputVideoTrack, type WrappedCanvas } from 'mediabunny'
import { decodeMask, encodeMask } from '../../../../../../../packages/preview-engine/src/tracking'
import { decodeRotoFrame, parseRotoFile, rotoFrameBytes, rotoIndexAt, type RotoFile } from '../../../../../../../packages/preview-engine/src/rotoCodec'
import { MASK_GROW, dilateMask, paintAlpha } from '../../../../shared/trackMasks'
import type { CvFaceDetector, CvLike } from './cvTypes'
import type { CvCameraSolveResult, CvFace, CvGrabCutResult, CvInbound, CvJob, CvOutbound, CvTrackResult } from './cvProtocol'
import { FeatureTracker, peopleMask } from './featureTracks'
import { packCameraSolve, solveCamera } from './sfm'
import {
  FaceFollower,
  PlanarTracker,
  createFaceDetector,
  detectFaces,
  faceIou,
  facePose,
  faceTrackQuads,
  grabCutMask,
  rgbaToGray,
  type FaceBox,
  type FacePose,
  type GrayFrame,
  type RgbaFrame
} from './trackCore'

type WorkerScope = {
  onmessage: ((event: MessageEvent<CvInbound>) => void) | null
  postMessage: (message: CvOutbound, transfer?: Transferable[]) => void
}
const scope = self as unknown as WorkerScope

class CancelError extends Error {
  constructor() {
    super('已取消')
  }
}

// ---------------------------------------------------------------- opencv.js 启动

type CvBoot = { cv: CvLike }
let bootPromise: Promise<CvBoot> | null = null

/**
 * opencv.js 的模块对象是 Emscripten 的「thenable」（自带 then）。把它直接 resolve 出去，
 * Promise 会去调它的 then、拿到的还是它自己 —— 无限递归，表现是永远等不到。
 * 所以只 resolve 一个包着它的对象，并把 then 删掉。
 */
function bootCv(): Promise<CvBoot> {
  if (bootPromise) return bootPromise
  bootPromise = new Promise<CvBoot>((resolve, reject) => {
    const ns = cvModule as unknown as { default?: unknown }
    const raw = (ns.default && typeof ns.default === 'object' ? ns.default : ns) as Record<string, unknown>
    let settled = false
    const done = (): void => {
      if (settled) return
      settled = true
      try {
        delete raw.then
      } catch {
        // 冻结的命名空间对象删不掉也无所谓：resolve 的是包装对象
      }
      resolve({ cv: raw as unknown as CvLike })
    }
    if (typeof raw.Mat === 'function' && typeof raw.matFromArray === 'function') {
      done()
      return
    }
    if (typeof raw.then === 'function') (raw.then as (cb: () => void) => void)(done)
    else raw.onRuntimeInitialized = done
    setTimeout(() => {
      if (settled) return
      settled = true
      bootPromise = null
      reject(new Error('OpenCV 初始化超时（60 秒没起来）'))
    }, 60_000)
  })
  return bootPromise
}

// ---------------------------------------------------------------- 人脸模型

let modelBytes: Uint8Array | null = null
let modelWritten = false
let detector: CvFaceDetector | null = null

function faceDetector(cv: CvLike): CvFaceDetector {
  if (detector) return detector
  if (!modelBytes) throw new Error('人脸检测模型没送到（resources/mg/models/yunet）')
  if (!modelWritten) {
    cv.FS_createDataFile('/', 'yunet.onnx', modelBytes, true, false, false)
    modelWritten = true
  }
  detector = createFaceDetector(cv, '/yunet.onnx')
  return detector
}

// ---------------------------------------------------------------- 解码

type Video = {
  url: string
  input: Input
  track: InputVideoTrack
  fps: number
  width: number
  height: number
  duration: number
}

let cached: Video | null = null
let closeTimer: ReturnType<typeof setTimeout> | null = null

function closeVideo(): void {
  try {
    cached?.input.dispose()
  } catch {
    // 已经关过
  }
  cached = null
}

/** 手上还有活：逐帧跟踪 / 反求常超过 60 秒，这时关掉素材会在解码中途抛「Input has been disposed」 */
let working = false
function touchVideo(): void {
  if (closeTimer) clearTimeout(closeTimer)
  closeTimer = setTimeout(() => (working ? touchVideo() : closeVideo()), 60_000)
}

/** 打开素材（同一个地址连着用就复用：识别人脸 → 框选 → 跟踪往往是同一条素材） */
async function openVideo(url: string): Promise<Video> {
  if (cached && cached.url === url) {
    touchVideo()
    return cached
  }
  closeVideo()
  const input = new Input({ formats: ALL_FORMATS, source: new UrlSource(url) })
  try {
    const track = await input.getPrimaryVideoTrack()
    if (!track) throw new Error('这个素材里没有视频画面')
    if (!(await track.canDecode())) throw new Error('这个素材的视频编码在这里解不了（先在素材库里生成代理再试）')
    // 帧率从真实时间戳推，和预览取帧（@kb/frame-source）同一个口径：帧号是跟踪数据的唯一坐标
    const metrics = await track.computeFrameRateMetrics()
    const fps = metrics.bestGuessFrameRate > 0 ? metrics.bestGuessFrameRate : 30
    const video: Video = {
      url,
      input,
      track,
      fps,
      width: await track.getDisplayWidth(),
      height: await track.getDisplayHeight(),
      duration: await track.computeDuration()
    }
    cached = video
    touchVideo()
    return video
  } catch (error) {
    input.dispose()
    throw error
  }
}

function analysisSize(video: Video, maxSide: number): { w: number; h: number } {
  const s = Math.min(1, maxSide / Math.max(1, video.width, video.height))
  return { w: Math.max(16, Math.round(video.width * s)), h: Math.max(16, Math.round(video.height * s)) }
}

function pixelsOf(wrapped: WrappedCanvas, w: number, h: number): Uint8ClampedArray {
  const canvas = wrapped.canvas as OffscreenCanvas
  const ctx = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D | null
  if (!ctx) throw new Error('取不到解码画面的像素')
  return ctx.getImageData(0, 0, w, h).data
}

async function frameAt(video: Video, time: number, w: number, h: number): Promise<RgbaFrame> {
  const sink = new CanvasSink(video.track, { width: w, height: h, fit: 'fill', poolSize: 1 })
  const wrapped = (await sink.getCanvas(Math.max(0, time))) ?? (await sink.getCanvas(0.0001))
  if (!wrapped) throw new Error('这一帧解不出来')
  return { w, h, data: pixelsOf(wrapped, w, h) }
}

/**
 * 倒着取帧：解码器只能往前走，所以一段一段地取（每段先 seek 到前面的关键帧、顺着解到段尾，
 * 存下来再倒着交出去）。平面跟踪只存灰度，省四分之三内存。
 */
async function* backwardFrames(
  video: Video,
  sink: CanvasSink,
  from: number,
  to: number,
  w: number,
  h: number,
  keepRgba: boolean,
  check: () => void
): AsyncGenerator<{ index: number; rgba: RgbaFrame | null; gray: GrayFrame }> {
  const fps = video.fps
  const CHUNK = keepRgba ? 36 : 60
  let hi = from
  while (hi >= to) {
    const lo = Math.max(to, hi - CHUNK + 1)
    const got = new Map<number, { rgba: RgbaFrame | null; gray: GrayFrame }>()
    for await (const wrapped of sink.canvases(Math.max(0, (lo - 0.5) / fps), (hi + 0.5) / fps)) {
      check()
      const idx = Math.round(wrapped.timestamp * fps)
      if (idx < lo || idx > hi) continue
      const rgba: RgbaFrame = { w, h, data: pixelsOf(wrapped, w, h) }
      got.set(idx, { rgba: keepRgba ? rgba : null, gray: rgbaToGray(rgba) })
    }
    for (let i = hi; i >= lo; i -= 1) {
      const item = got.get(i)
      if (item) yield { index: i, ...item }
    }
    hi = lo - 1
  }
}

// ---------------------------------------------------------------- 活

const cancelled = new Set<number>()

function post(message: CvOutbound, transfer?: Transferable[]): void {
  scope.postMessage(message, transfer)
}

/** 源画面归一化 ↔ 分析帧像素（OpenCV 的像素坐标以像素中心为整数点，差半个像素） */
function toPx(q: number[], w: number, h: number): number[] {
  return q.map((v, i) => v * (i % 2 === 0 ? w : h) - 0.5)
}

function faceToNorm(f: FaceBox, w: number, h: number): CvFace {
  return {
    x: f.x / w,
    y: f.y / h,
    w: f.w / w,
    h: f.h / h,
    score: Number(f.score.toFixed(3)),
    lm: f.lm.map((v, i) => (v + 0.5) / (i % 2 === 0 ? w : h))
  }
}

async function jobFaces(cv: CvLike, job: Extract<CvJob, { type: 'faces' }>): Promise<CvFace[]> {
  const video = await openVideo(job.url)
  const { w, h } = analysisSize(video, 960)
  const frame = await frameAt(video, job.time, w, h)
  const faces = detectFaces(cv, faceDetector(cv), frame, null, 960)
  return faces.sort((a, b) => b.w * b.h - a.w * a.h).map((f) => faceToNorm(f, w, h))
}

async function jobGrabCut(cv: CvLike, job: Extract<CvJob, { type: 'grabcut' }>): Promise<CvGrabCutResult> {
  const video = await openVideo(job.url)
  const { w, h } = analysisSize(video, 1280)
  const frame = await frameAt(video, job.time, w, h)
  const mask = grabCutMask(cv, frame, job.input)
  if (!mask) return { mask: null, coverage: 0 }
  let on = 0
  for (let i = 0; i < mask.bits.length; i += 1) on += mask.bits[i]
  const coverage = on / Math.max(1, mask.bits.length)
  return { mask: on > 0 ? encodeMask(mask, job.key) : null, coverage }
}

/**
 * 智能遮罩 → 分析帧上的「可以挑特征点」掩码。往里收一圈（约短边 1.2%）：
 * 主体边缘上的角点一半落在背景上，跟着背景走。
 */
function featureMaskOf(raw: string | undefined, w: number, h: number): Uint8Array | null {
  if (!raw) return null
  const mask = decodeMask(raw)
  if (!mask) return null
  const on = new Uint8Array(w * h)
  const [x0, y0, x1, y1] = mask.rect
  for (let y = 0; y < h; y += 1) {
    const v = ((y + 0.5) / h - y0) / (y1 - y0)
    if (v < 0 || v >= 1) continue
    const row = Math.floor(v * mask.h) * mask.w
    for (let x = 0; x < w; x += 1) {
      const u = ((x + 0.5) / w - x0) / (x1 - x0)
      if (u >= 0 && u < 1 && mask.bits[row + Math.floor(u * mask.w)]) on[y * w + x] = 1
    }
  }
  // 腐蚀：窗口里全是 1 才留（积分图求窗口和）
  const r = Math.max(1, Math.round(Math.min(w, h) * 0.012))
  const sum = new Uint32Array((w + 1) * (h + 1))
  for (let y = 0; y < h; y += 1) {
    let acc = 0
    for (let x = 0; x < w; x += 1) {
      acc += on[y * w + x]
      sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + acc
    }
  }
  const out = new Uint8Array(w * h)
  for (let y = 0; y < h; y += 1) {
    const ya = Math.max(0, y - r)
    const yb = Math.min(h, y + r + 1)
    for (let x = 0; x < w; x += 1) {
      if (!on[y * w + x]) continue
      const xa = Math.max(0, x - r)
      const xb = Math.min(w, x + r + 1)
      const s = sum[yb * (w + 1) + xb] - sum[ya * (w + 1) + xb] - sum[yb * (w + 1) + xa] + sum[ya * (w + 1) + xa]
      if (s === (yb - ya) * (xb - xa)) out[y * w + x] = 1
    }
  }
  return out
}

/** 参考帧上要跟的那张脸：和面板上选中的那张重叠最多的；没选就挑中心落在区域里的最大一张 */
function seedFace(faces: FaceBox[], req: Extract<CvJob, { type: 'track' }>['req'], w: number, h: number): FaceBox | null {
  if (!faces.length) return null
  if (req.face) {
    const want = { x: req.face.x * w, y: req.face.y * h, w: req.face.w * w, h: req.face.h * h }
    let best: FaceBox | null = null
    let bestIou = 0.15
    for (const f of faces) {
      const v = faceIou(f, want)
      if (v > bestIou) {
        bestIou = v
        best = f
      }
    }
    if (best) return best
  }
  const region = toPx(req.region, w, h)
  const xs = [region[0], region[2], region[4], region[6]]
  const ys = [region[1], region[3], region[5], region[7]]
  const inside = faces.filter((f) => {
    const cx = f.x + f.w / 2
    const cy = f.y + f.h / 2
    return cx >= Math.min(...xs) && cx <= Math.max(...xs) && cy >= Math.min(...ys) && cy <= Math.max(...ys)
  })
  const pool = inside.length ? inside : faces
  return [...pool].sort((a, b) => b.w * b.h - a.w * a.h)[0] ?? null
}

async function jobTrack(cv: CvLike, job: Extract<CvJob, { type: 'track' }>): Promise<CvTrackResult> {
  const req = job.req
  const video = await openVideo(job.url)
  const face = req.kind === 'face'
  const { w, h } = analysisSize(video, req.maxSide ?? (face ? 640 : 960))
  const fps = video.fps
  const lastIndex = Math.max(0, Math.ceil(video.duration * fps - 1e-6) - 1)
  const refWanted = Math.min(lastIndex, Math.max(0, Math.round(req.refTime * fps)))
  const first = Math.min(refWanted, Math.max(0, Math.round(req.startTime * fps)))
  const last = Math.max(refWanted, Math.min(lastIndex, Math.round(req.endTime * fps)))
  const count = last - first + 1
  if (count > 60 * 60 * 120) throw new Error('跟踪范围太长（超过一小时），先把效果片段裁短')
  const quads = new Float32Array(count * 8)
  const have = new Uint8Array(count)
  const lost = new Uint8Array(count)
  const poses: Array<FacePose | null> = face ? new Array(count).fill(null) : []
  const regionPx = toPx(req.region, w, h)
  const sink = new CanvasSink(video.track, { width: w, height: h, fit: 'fill', poolSize: 2 })
  const check = (): void => {
    if (cancelled.has(job.id)) throw new CancelError()
  }
  let done = 0
  let lostCount = 0
  let lastPost = 0
  const report = (): void => {
    const now = Date.now()
    if (now - lastPost < 150 && done < count) return
    lastPost = now
    post({ type: 'progress', id: job.id, done, total: count, lost: lostCount })
  }
  const setPlane = (index: number, q: number[], ok: boolean): void => {
    const o = index - first
    if (o < 0 || o >= count) return
    for (let k = 0; k < 8; k += 1) quads[o * 8 + k] = q[k]
    have[o] = 1
    if (!ok) {
      lost[o] = 1
      lostCount += 1
    }
  }

  // ---- 正向：从参考帧往后（第一帧就是参考帧）
  let ref = -1
  let refRgba: RgbaFrame | null = null
  let refGray: GrayFrame | null = null
  let seed: FaceBox | null = null
  let featureMask: Uint8Array | null = null
  let plane: PlanarTracker | null = null
  let follower: FaceFollower | null = null
  const det = face ? faceDetector(cv) : null
  try {
    for await (const wrapped of sink.canvases(Math.max(0, (refWanted - 0.5) / fps), (last + 0.5) / fps)) {
      check()
      const idx = Math.round(wrapped.timestamp * fps)
      if (idx < refWanted || idx > last) continue
      const rgba: RgbaFrame = { w, h, data: pixelsOf(wrapped, w, h) }
      if (ref < 0) {
        ref = idx
        refRgba = rgba
        refGray = rgbaToGray(rgba)
        if (face && det) {
          seed = seedFace(detectFaces(cv, det, rgba, null, Math.max(w, h)), req, w, h)
          if (!seed) throw new Error('参考帧上没找到人脸。把播放头移到脸清楚的一帧再试，或者改用平面跟踪')
          poses[idx - first] = facePose(seed)
          follower = new FaceFollower(cv, det, seed)
        } else {
          plane = new PlanarTracker(cv, { model: req.model, w, h })
          featureMask = featureMaskOf(req.maskRaw, w, h)
          const n = plane.start(refGray, regionPx, featureMask)
          if (n < 8) {
            throw new Error('框里几乎没有纹理（纯色、太小或太糊），平面跟踪抓不到特征点。把框画大一点，框住有花纹、文字、边角的地方')
          }
          setPlane(idx, regionPx, true)
        }
      } else if (follower) {
        const hit = follower.step(rgba)
        poses[idx - first] = hit ? facePose(hit) : null
        if (!hit) lostCount += 1
      } else if (plane) {
        const st = plane.step(rgbaToGray(rgba))
        setPlane(idx, st.quad, st.ok)
      }
      done += 1
      report()
    }
  } finally {
    plane?.dispose()
    plane = null
  }
  if (ref < 0 || !refRgba || !refGray) throw new Error('参考帧解不出来（播放头可能在素材末尾之外）')

  // ---- 反向：从参考帧往前
  if (first < ref) {
    const back = face ? null : new PlanarTracker(cv, { model: req.model, w, h })
    const backFollower = face && det && seed ? new FaceFollower(cv, det, seed) : null
    try {
      back?.start(refGray, regionPx, featureMask)
      for await (const item of backwardFrames(video, sink, ref - 1, first, w, h, face, check)) {
        if (backFollower && item.rgba) {
          const hit = backFollower.step(item.rgba)
          poses[item.index - first] = hit ? facePose(hit) : null
          if (!hit) lostCount += 1
        } else if (back) {
          const st = back.step(item.gray)
          setPlane(item.index, st.quad, st.ok)
        }
        done += 1
        report()
      }
    } finally {
      back?.dispose()
    }
  }

  // ---- 人脸：位姿 → 区域
  if (face) {
    const out = faceTrackQuads(poses, ref - first, regionPx, req.faceSmooth ?? 1.5)
    if (!out) throw new Error('人脸跟踪没有结果')
    out.quads.forEach((q, o) => {
      for (let k = 0; k < 8; k += 1) quads[o * 8 + k] = q[k]
      have[o] = 1
    })
    lost.set(out.lost)
  }

  // ---- 没解到的帧（可变帧率的空档）：两头插值、两端沿用
  let prevHave = -1
  for (let o = 0; o < count; o += 1) {
    if (have[o]) {
      if (prevHave >= 0 && o - prevHave > 1) {
        for (let m = prevHave + 1; m < o; m += 1) {
          const t = (m - prevHave) / (o - prevHave)
          for (let k = 0; k < 8; k += 1) quads[m * 8 + k] = quads[prevHave * 8 + k] * (1 - t) + quads[o * 8 + k] * t
          lost[m] = 1
        }
      } else if (prevHave < 0 && o > 0) {
        for (let m = 0; m < o; m += 1) {
          for (let k = 0; k < 8; k += 1) quads[m * 8 + k] = quads[o * 8 + k]
          lost[m] = 1
        }
      }
      prevHave = o
    }
  }
  if (prevHave >= 0) {
    for (let m = prevHave + 1; m < count; m += 1) {
      for (let k = 0; k < 8; k += 1) quads[m * 8 + k] = quads[prevHave * 8 + k]
      lost[m] = 1
    }
  }
  // 分析帧像素 → 源画面归一化
  for (let i = 0; i < quads.length; i += 1) quads[i] = (quads[i] + 0.5) / (i % 2 === 0 ? w : h)
  done = count
  post({ type: 'progress', id: job.id, done, total: count, lost: lostCount })
  return { kind: req.kind, model: req.model, fps, first, count, ref, quads, lost, width: video.width, height: video.height }
}

/** 点云最多存多少个点（存进工程文件，太多了文件大、视口也卡；留误差最小的） */
const MAX_POINTS = 6000

/** 点云跟踪一次最多分析多少帧（30fps 约 2 分钟）：特征轨迹全在内存里，再长 Worker 吃不消，也太慢 */
const MAX_SOLVE_FRAMES = 3600

/** 求解的各阶段在进度条上占哪一段（0..1，接在「跟踪特征点」那七成后面）；不认识的阶段只往前不往后 */
const SOLVE_STAGES: Record<string, [number, number]> = {
  选关键帧: [0, 0.02],
  起头: [0.02, 0.15],
  解关键帧: [0.15, 0.75],
  解转动: [0.15, 0.75],
  解每一帧: [0.75, 1]
}

/**
 * 点云跟踪：解码这段素材 → 逐帧 KLT 跟特征点（featureTracks.ts，可选避开人物）→ 增量式 SfM（sfm.ts）。
 * 进度按千分比报：跟踪特征点占七成，求解占三成；只往前走（求解时换一种起头重来，进度条停住不倒退）。
 * 高帧率素材（50 / 60 / 120fps）隔几帧分析一帧，按 30fps 左右的间隔跟：光流照样跟得住，时间和内存省一半以上；
 * 结果里的 step 告诉主线程第几个分析帧对应素材的哪一帧。
 */
async function jobCameraSolve(cv: CvLike, job: Extract<CvJob, { type: 'camsolve' }>): Promise<CvCameraSolveResult> {
  const req = job.req
  const video = await openVideo(job.url)
  const { w, h } = analysisSize(video, req.maxSide ?? 960)
  const fps = video.fps
  const step = fps > 45 ? Math.round(fps / 30) : 1
  const lastIndex = Math.max(0, Math.ceil(video.duration * fps - 1e-6) - 1)
  const first = Math.min(lastIndex, Math.max(0, Math.round(req.startTime * fps)))
  const last = Math.max(first, Math.min(lastIndex, Math.round(req.endTime * fps)))
  const count = Math.floor((last - first) / step) + 1
  if (count > MAX_SOLVE_FRAMES) {
    throw new Error(
      `跟踪的这段太长（约 ${Math.round((last - first + 1) / fps)} 秒）：点云跟踪一次最多跟 ${Math.round((MAX_SOLVE_FRAMES * step) / fps)} 秒左右，` +
      '先在内部时间线里把这段素材裁短'
    )
  }
  if (count < 3) throw new Error('这段素材太短（不到 3 帧），点云跟踪做不了')
  const check = (): void => {
    if (cancelled.has(job.id)) throw new CancelError()
  }
  let lastPost = 0
  let shown = 0
  const report = (stage: string, fraction: number, force = false): void => {
    shown = Math.max(shown, Math.min(1, Math.max(0, fraction)))
    const now = Date.now()
    if (!force && now - lastPost < 150) return
    lastPost = now
    post({ type: 'progress', id: job.id, done: Math.round(shown * 1000), total: 1000, lost: 0, stage })
  }
  const t0 = Date.now()
  const sink = new CanvasSink(video.track, { width: w, height: h, fit: 'fill', poolSize: 2 })
  const tracker = new FeatureTracker(cv, { w, h, maxFeatures: Math.round(Math.min(3000, Math.max(200, req.maxFeatures ?? 1000))) })
  const det = req.excludePeople ? faceDetector(cv) : null
  let people: Uint8Array | null = null
  let peopleSeen = false
  let peopleFrames = 0
  let lastDetect = -Infinity
  let missedDetections = 0
  // 智能抠像的主体：每帧按素材时间取最近一帧遮罩，拉到分析帧上、往外扩一圈（和 COLMAP 的遮罩同一套，见 shared/trackMasks.ts）
  const rotos: RotoFile[] = []
  for (const buf of (req.roto ?? []).slice(0, 8)) {
    const file = parseRotoFile(buf)
    if (file && file.header.w > 0 && file.header.h > 0) rotos.push(file)
  }
  const rotoAlpha = rotos.map((file) => new Uint8Array(file.header.w * file.header.h))
  const grow = Math.max(1, Math.round(MASK_GROW * Math.max(w, h)))
  let rotoFrames = 0
  const rotoOnly = Boolean(req.rotoOnly) && rotos.length > 0
  let subjectFrames = 0
  const rotoMaskAt = (time: number): Uint8Array | null => {
    let mask: Uint8Array | null = null
    for (let r = 0; r < rotos.length; r += 1) {
      const file = rotos[r] as RotoFile
      const k = rotoIndexAt(file.header, time)
      if (k < 0 || (file.header.scores[k] ?? 1) <= 0) continue
      const alpha = rotoAlpha[r] as Uint8Array
      if (!decodeRotoFrame(rotoFrameBytes(file, k), alpha)) continue
      const into: Uint8Array = mask ?? new Uint8Array(w * h)
      if (paintAlpha(alpha, file.header.w, file.header.h, into, w, h) > 0) mask = into
    }
    if (rotoOnly) {
      // 只跟主体：主体以外全遮（主体不在画面里就整张遮住），往外扩 = 主体往里缩一圈
      if (mask) subjectFrames += 1
      const keep: Uint8Array = mask ?? new Uint8Array(w * h)
      const out = new Uint8Array(w * h)
      for (let i = 0; i < out.length; i += 1) out[i] = keep[i] ? 0 : 1
      return dilateMask(out, w, h, grow)
    }
    return mask ? dilateMask(mask, w, h, grow) : null
  }
  let nextWanted = first
  let done = 0
  report('跟踪特征点', 0, true)
  try {
    for await (const wrapped of sink.canvases(Math.max(0, (first - 0.5) / fps), (last + 0.5) / fps)) {
      check()
      const idx = Math.round(wrapped.timestamp * fps)
      // 只要下一个该分析的帧（隔帧分析时跳过中间的；可变帧率两帧取整到同一个帧号时只要第一个）
      if (idx < nextWanted || idx > last) continue
      const a = Math.round((idx - first) / step)
      nextWanted = first + (a + 1) * step
      const rgba: RgbaFrame = { w, h, data: pixelsOf(wrapped, w, h) }
      if (det && a - lastDetect >= 5) {
        lastDetect = a
        const mask = peopleMask(detectFaces(cv, det, rgba, null, Math.max(w, h)), w, h)
        // 偶尔一两次没认出脸（转头、低头）先沿用上一次的范围
        if (mask) {
          people = mask
          peopleSeen = true
          missedDetections = 0
        } else if ((missedDetections += 1) > 3) people = null
      }
      if (people) peopleFrames += 1
      // 帧时间用帧号换算（和预览取遮罩的 round(t × fps) 口径一致）；人物和抠像主体都有就取并集（people 下一帧还要用，不能改它）
      const roto = rotos.length ? rotoMaskAt(idx / fps) : null
      if (roto) {
        rotoFrames += 1
        if (people) for (let i = 0; i < roto.length; i += 1) roto[i] = (roto[i] as number) | (people[i] as number)
      }
      tracker.step(a, rgbaToGray(rgba), rgba, roto ?? people)
      done += 1
      report('跟踪特征点', (0.7 * done) / count)
    }
  } catch (error) {
    tracker.dispose()
    throw error
  }
  const set = tracker.finish(3)
  const trackMs = Date.now() - t0
  if (set.tracks.length < 30 && rotoOnly) {
    throw new Error(
      subjectFrames
        ? '只在抠像主体上挑点，主体上能跟的点太少（主体太小、没有纹理）：把「抠像主体」改回「避开它」，或者换一段主体更大、更清楚的素材'
        : '只跟抠像主体，但跟踪这段时间里一帧都没有主体（抠像遮罩没对上这段）：先在内部时间线里重新跟踪一次智能抠像'
    )
  }
  if (set.tracks.length < 30 && (peopleSeen || rotoFrames > 0)) {
    const what = peopleSeen && rotoFrames ? '避开人物和抠像主体' : peopleSeen ? '避开人物' : '避开抠像主体'
    const off = peopleSeen && rotoFrames ? '「避开人物」「避开抠像主体」' : peopleSeen ? '「避开人物」' : '「避开抠像主体」'
    throw new Error(
      `${what}之后，画面里几乎没有能跟踪的东西（主体占了大半个画面，背景又是纯色墙这类）。` +
      `固定机位的口播镜头不用跟踪，直接用默认摄像机；镜头在动的话关掉${off}再试`
    )
  }
  const focalPx = req.focal35 && req.focal35 > 0 ? (req.focal35 / 43.267) * Math.hypot(w, h) : null
  const t1 = Date.now()
  const res = solveCamera(cv, set, {
    focalPx,
    zoom: Boolean(req.zoom),
    rotationOnly: Boolean(req.rotationOnly),
    check,
    progress: (stage, d, total) => {
      const [lo, hi] = SOLVE_STAGES[stage] ?? [0, 0]
      report(stage, 0.7 + 0.3 * (lo + (hi - lo) * (total > 0 ? Math.min(1, d / total) : 0)))
    }
  })
  const solveMs = Date.now() - t1
  report('完成', 1, true)
  const { cams, solved, points, colors, focals } = packCameraSolve(res, count, MAX_POINTS)
  return {
    mode: res.mode,
    fps,
    first,
    step,
    count,
    width: w,
    height: h,
    videoWidth: video.width,
    videoHeight: video.height,
    focalPx: res.focalPx,
    ...(focals ? { focalsPx: focals } : {}),
    cams,
    solved,
    points,
    colors,
    rmsPx: res.rmsPx,
    message: res.message,
    tracks: set.tracks.length,
    ms: { track: trackMs, solve: solveMs },
    masked: { people: peopleFrames, roto: rotoOnly ? subjectFrames : rotoFrames, rotoFiles: rotos.length }
  }
}

async function runJob(job: CvJob): Promise<void> {
  working = true
  try {
    if (cancelled.has(job.id)) throw new CancelError()
    const { cv } = await bootCv()
    if (job.type === 'faces') post({ type: 'done', id: job.id, result: await jobFaces(cv, job) })
    else if (job.type === 'grabcut') post({ type: 'done', id: job.id, result: await jobGrabCut(cv, job) })
    else if (job.type === 'camsolve') {
      const result = await jobCameraSolve(cv, job)
      const buffers: Transferable[] = [result.cams.buffer, result.solved.buffer, result.points.buffer, result.colors.buffer]
      if (result.focalsPx) buffers.push(result.focalsPx.buffer)
      post({ type: 'done', id: job.id, result }, buffers)
    } else {
      const result = await jobTrack(cv, job)
      post({ type: 'done', id: job.id, result }, [result.quads.buffer, result.lost.buffer])
    }
  } catch (error) {
    const isCancel = error instanceof CancelError
    // opencv.js 抛出来的可能是一个数字（C++ 异常指针），转成能看懂的话
    const message = isCancel
      ? '已取消'
      : error instanceof Error
        ? error.message
        : typeof error === 'number'
          ? `OpenCV 内部错误（${error}）`
          : String(error)
    post({ type: 'fail', id: job.id, message, cancelled: isCancel })
  } finally {
    working = false
    touchVideo()
    cancelled.delete(job.id)
  }
}

let chain: Promise<void> = Promise.resolve()

scope.onmessage = (event) => {
  const msg = event.data
  if (msg.type === 'cancel') {
    cancelled.add(msg.id)
    return
  }
  if (msg.type === 'model') {
    modelBytes = msg.bytes
    return
  }
  chain = chain.then(() => runJob(msg))
}
