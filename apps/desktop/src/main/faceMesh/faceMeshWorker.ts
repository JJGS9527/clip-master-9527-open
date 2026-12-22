/**
 * 五官识别推理线程（主进程里的 worker_threads）：YuNet 找脸 + 478 点关键点网络，逐帧跟踪，
 * 平滑之后写成 .kbface（格式见 packages/preview-engine/src/faceMeshCodec.ts）。
 *
 * 为什么不在主线程跑：onnxruntime-node 的 session.run 是同步的原生调用，一帧五六毫秒，
 * 一分钟素材一千八百帧就是十来秒主进程卡住 —— 窗口拖不动、IPC 全堵。放进 worker，主线程只转发消息。
 *
 * 这里碰不到 Electron：ffmpeg 路径、模型文件、输出文件都由主线程传进来，日志也发回主线程记。
 * 模型按字节读进来再建会话（路径里有中文时原生库不一定认）。
 */
import { mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { parentPort, workerData } from 'node:worker_threads'
import type { InferenceSession, Tensor } from 'onnxruntime-node'
import { openFrames, type FrameStream, type RawFrame } from '../sam/samFrames'
import { FACE_INPUT, faceDecode, facePreprocess } from '../../shared/faceDetect'
import { MESH_INPUT, holdLost, meshToFrame, pointsExtent, roiFromBox, roiFromPoints, sampleCrop, sigmoid, smoothTrack, trackWeights, type Roi } from './faceMeshCore'
import type { FaceImageJob, FaceMeshWorkerData, FaceTrackJob, FaceWorkerIn, FaceWorkerOut } from './faceMeshProtocol'
import { FACE_COORD_SCALE, FACE_MESH_EXT, FACE_POINTS, buildFaceMeshFile } from '../../../../../packages/preview-engine/src/faceMeshCodec'

const port = parentPort
const config = workerData as FaceMeshWorkerData

function send(msg: FaceWorkerOut): void {
  port?.postMessage(msg)
}

function log(level: 'info' | 'warn' | 'debug', message: string, data?: Record<string, unknown>): void {
  send({ t: 'log', level, message, data })
}

class Cancelled extends Error {
  constructor() {
    super('已取消')
  }
}

type Ort = typeof import('onnxruntime-node')
type Engine = { ort: Ort; det: InferenceSession; mesh: InferenceSession }

let enginePromise: Promise<Engine> | null = null

function engine(): Promise<Engine> {
  if (!enginePromise) {
    const startedAt = Date.now()
    enginePromise = (async () => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const ort = require('onnxruntime-node') as Ort
      // 两个线程就够（实测 256² 一次 5–6 毫秒，和全核差不到一毫秒），留着核给解码和界面
      const options: InferenceSession.SessionOptions = { executionProviders: ['cpu'], intraOpNumThreads: 2, interOpNumThreads: 1, logSeverityLevel: 3 }
      const det = await ort.InferenceSession.create(new Uint8Array(readFileSync(config.detModel)), options)
      const mesh = await ort.InferenceSession.create(new Uint8Array(readFileSync(config.meshModel)), options)
      send({ t: 'ready', ms: Date.now() - startedAt })
      return { ort, det, mesh }
    })()
    // 加载失败不缓存：下次再试
    enginePromise.catch(() => {
      enginePromise = null
    })
  }
  return enginePromise
}

const cancelled = new Set<number>()

function check(id: number): void {
  if (cancelled.has(id)) throw new Cancelled()
}

// ── 一帧 ─────────────────────────────────────────────────────────────

type PxBox = { x: number; y: number; w: number; h: number; score?: number }

/** YuNet：画面里所有的脸（边坐标像素，NMS 之后最多 max 张） */
async function detectAll(e: Engine, rgb: Uint8Array, w: number, h: number, max = 12): Promise<PxBox[]> {
  const pre = facePreprocess(rgb, w, h, FACE_INPUT, 3)
  const input = new e.ort.Tensor('float32', pre.data, [1, 3, FACE_INPUT, FACE_INPUT])
  const out = (await e.det.run({ [e.det.inputNames[0] ?? 'input']: input })) as Record<string, Tensor>
  const faces = faceDecode(out as unknown as Record<string, { data: Float32Array }>, w, h, pre.k, FACE_INPUT, undefined, max)
  return faces.map((f) => ({ x: f.x * w, y: f.y * h, w: f.w * w, h: f.h * h, score: f.score }))
}

/** YuNet：最大的那张脸（边坐标像素）；有上一帧位置时挑离它最近的 */
async function detect(e: Engine, rgb: Uint8Array, w: number, h: number, near: Roi | null): Promise<PxBox | null> {
  const px = await detectAll(e, rgb, w, h)
  if (!px.length) return null
  if (near) {
    return px.sort((a, b) => Math.hypot(a.x + a.w / 2 - near.cx, a.y + a.h / 2 - near.cy) - Math.hypot(b.x + b.w / 2 - near.cx, b.y + b.h / 2 - near.cy))[0]
  }
  return px.sort((a, b) => b.w * b.h - a.w * a.h)[0]
}

const cropBuf = new Float32Array(MESH_INPUT * MESH_INPUT * 3)

/** 关键点网络跑一次：裁剪框 → 478 个点（原图边坐标）和「有没有脸」的把握 */
async function landmarks(e: Engine, rgb: Uint8Array, w: number, h: number, roi: Roi): Promise<{ pts: Float32Array; presence: number }> {
  sampleCrop(rgb, w, h, roi, cropBuf)
  const input = new e.ort.Tensor('float32', cropBuf, [1, MESH_INPUT, MESH_INPUT, 3])
  const out = (await e.mesh.run({ [e.mesh.inputNames[0] ?? 'input_12']: input })) as Record<string, Tensor>
  let raw: ArrayLike<number> | null = null
  let score = 0
  for (const [name, tensor] of Object.entries(out)) {
    const data = tensor.data as Float32Array
    if (data.length === FACE_POINTS * 3) raw = data
    else if (name === 'Identity_1' || (data.length === 1 && name !== 'Identity_2')) score = Number(data[0])
  }
  if (!raw) throw new Error('关键点网络的输出不对（找不到 1434 个数的那一项）')
  const pts = new Float32Array(FACE_POINTS * 2)
  meshToFrame(raw, roi, pts)
  return { pts, presence: sigmoid(score) }
}

const MIN_PRESENCE = 0.5

/** 跟一帧：有上一帧的点就按它定框；跟丢了（或第一帧）用 YuNet 重新找，再用点细化一次 */
async function follow(e: Engine, rgb: Uint8Array, w: number, h: number, prev: Float32Array | null, lastRoi: Roi | null): Promise<Float32Array | null> {
  if (prev) {
    const hit = await landmarks(e, rgb, w, h, roiFromPoints(prev))
    if (hit.presence >= MIN_PRESENCE && pointsExtent(hit.pts) >= 12) return hit.pts
  }
  const box = await detect(e, rgb, w, h, lastRoi)
  if (!box) return null
  let hit = await landmarks(e, rgb, w, h, roiFromBox(box.x, box.y, box.w, box.h))
  if (hit.presence < MIN_PRESENCE) return null
  hit = await landmarks(e, rgb, w, h, roiFromPoints(hit.pts))
  return hit.presence >= MIN_PRESENCE && pointsExtent(hit.pts) >= 12 ? hit.pts : null
}

// ── 一段素材 ─────────────────────────────────────────────────────────

// At a cut a confident prediction from the previous ROI can still be a displaced face.
function discontinuity(a: Float32Array, b: Float32Array): boolean {
  const eye = (p: Float32Array) => Math.hypot(p[526] - p[66], p[527] - p[67])
  const scale = Math.max(1, eye(a))
  return Math.abs(eye(b) / scale - 1) > 0.105 ||
    [4, 33, 263].some(i => Math.hypot(a[2*i]-b[2*i], a[2*i+1]-b[2*i+1]) > 0.128 * scale)
}

async function track(job: FaceTrackJob): Promise<void> {
  const startedAt = Date.now()
  send({ t: 'progress', id: job.id, done: 0, total: 0, lost: 0, phase: 'load' })
  const e = await engine()
  check(job.id)
  const fps = Math.max(1, job.fps)
  // 高帧率素材隔帧分析（60fps 按 30），引擎在相邻两帧之间插值
  const step = fps > 40 ? Math.max(1, Math.round(fps / 30)) : 1
  const half = 0.5 / fps
  const total = job.image ? 1 : Math.max(1, Math.floor(((job.endSec - job.startSec) * fps) / step) + 1)
  if (total > 30 * 60 * 30) throw new Error('要识别的范围太长（超过 30 分钟），先把效果片段裁短')
  const cuts: number[] = []
  const times: number[] = []
  const frames: Array<Float32Array | null> = []
  let lost = 0
  let lastSent = 0
  const progress = (force = false): void => {
    const now = Date.now()
    if (!force && now - lastSent < 120) return
    lastSent = now
    send({ t: 'progress', id: job.id, done: frames.length, total, lost, phase: 'track' })
  }
  let reader: FrameStream | null = null
  let prev: Float32Array | null = null
  let lastRoi: Roi | null = null
  let lastKept = Number.NEGATIVE_INFINITY
  try {
    reader = openFrames({
      ffmpeg: job.ffmpeg,
      file: job.file,
      fromSec: job.image ? 0 : job.startSec,
      maxFrames: job.image ? 1 : total * step + 4,
      size: 0,
      width: job.w,
      height: job.h,
      fps
    })
    for (; ;) {
      check(job.id)
      const frame: RawFrame | null = await reader.next()
      if (!frame) break
      if (!job.image) {
        // 精确 seek 可能先给一帧更早的；超过范围就停
        if (frame.time < job.startSec - half - 1e-4) continue
        if (frame.time > job.endSec + half) break
        if (step > 1 && frame.time < lastKept + (step - 0.5) / fps) continue
      }
      lastKept = frame.time
      let pts = await follow(e, frame.rgb, job.w, job.h, prev, lastRoi)
      if (prev && pts && discontinuity(prev, pts)) {
        cuts.push(frames.length)
        const refined = await landmarks(e, frame.rgb, job.w, job.h, roiFromPoints(pts))
        pts = refined.presence >= MIN_PRESENCE ? refined.pts : await follow(e, frame.rgb, job.w, job.h, null, lastRoi)
      } else if (!prev && pts && frames.length) cuts.push(frames.length)
      if (pts) {
        prev = pts
        lastRoi = roiFromPoints(pts)
      } else {
        prev = null
        lost += 1
      }
      times.push(frame.time)
      frames.push(pts)
      progress()
      if (job.image) break
    }
    reader.close()
    reader = null
    check(job.id)
    if (!frames.length) throw new Error('一帧都没解出来（素材损坏，或者时间超出了素材长度）')
    send({ t: 'progress', id: job.id, done: frames.length, total: frames.length, lost, phase: 'write' })
    const ok = new Uint8Array(frames.map((p) => (p ? 1 : 0)))
    let start = 0
    for (const end of [...cuts, frames.length]) {
      // Preserve the measured mouth contacts and fast head translations.
      const run = frames.slice(start, end)
      const measured = run.map(p => p?.slice())
      smoothTrack(run, fps / step)
      run.forEach((p, i) => {
        const q = measured[i]
        if (!p || !q) return
        for (let j = 0; j < p.length; j++) p[j] += (q[j]-p[j]) * 0.78
      })
      start = end
    }
    if (!holdLost(frames)) throw new Error('这段画面里没找到人脸（脸太小、太侧、被挡住，或者画面里没有人）')
    const weights = trackWeights(ok)
    const coords = new Int16Array(frames.length * FACE_POINTS * 2)
    frames.forEach((pts, f) => {
      const base = f * FACE_POINTS * 2
      for (let i = 0; i < FACE_POINTS; i += 1) {
        coords[base + i * 2] = Math.max(-32768, Math.min(32767, Math.round((pts[i * 2] / job.w) * FACE_COORD_SCALE)))
        coords[base + i * 2 + 1] = Math.max(-32768, Math.min(32767, Math.round((pts[i * 2 + 1] / job.h) * FACE_COORD_SCALE)))
      }
    })
    const file = buildFaceMeshFile(
      {
        v: 1,
        count: frames.length,
        points: FACE_POINTS,
        scale: FACE_COORD_SCALE,
        cuts,
        times: times.map((t) => Number(t.toFixed(5))),
        fps: fps / step,
        w: job.w,
        h: job.h,
        asset: job.asset,
        source: job.source,
        meta: { ms: Date.now() - startedAt, lost, step }
      },
      coords,
      weights
    )
    mkdirSync(dirname(job.out), { recursive: true })
    const tmp = `${job.out}.tmp`
    writeFileSync(tmp, file)
    renameSync(tmp, job.out)
    log('info', '五官识别完成', {
      帧数: frames.length,
      没找到脸: lost,
      每帧毫秒: Math.round((Date.now() - startedAt) / Math.max(1, frames.length)),
      文件KB: Math.round(file.length / 1024)
    })
    send({ t: 'tracked', id: job.id, path: job.out, count: frames.length, lost, t0: times[0], t1: times[times.length - 1], fps: fps / step, ms: Date.now() - startedAt })
  } finally {
    reader?.close()
    try {
      unlinkSync(`${job.out}.tmp`)
    } catch {
      // 没有临时文件（正常结束已经改名了）
    }
  }
}

// ── 多人：画面里所有的脸各跟一条 ─────────────────────────────────────

function boxOfPoints(pts: Float32Array): PxBox {
  let x0 = Number.POSITIVE_INFINITY
  let y0 = Number.POSITIVE_INFINITY
  let x1 = Number.NEGATIVE_INFINITY
  let y1 = Number.NEGATIVE_INFINITY
  for (let i = 0; i < FACE_POINTS; i += 1) {
    const x = pts[i * 2]
    const y = pts[i * 2 + 1]
    if (x < x0) x0 = x
    if (x > x1) x1 = x
    if (y < y0) y0 = y
    if (y > y1) y1 = y
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

function iou(a: PxBox, b: PxBox): number {
  const x0 = Math.max(a.x, b.x)
  const y0 = Math.max(a.y, b.y)
  const x1 = Math.min(a.x + a.w, b.x + b.w)
  const y1 = Math.min(a.y + a.h, b.y + b.h)
  const inter = Math.max(0, x1 - x0) * Math.max(0, y1 - y0)
  const union = a.w * a.h + b.w * b.h - inter
  return union > 0 ? inter / union : 0
}

/** 一张脸的一个关键帧（分析帧号 f）：真脸是网络出的点；只有框的脸是 YuNet 的框，写文件时按模板摆点 */
type FaceKey = { f: number; pts?: Float32Array; box?: PxBox }

type FaceTrack = {
  keys: FaceKey[]
  /**
   * mesh：每帧按上一帧的点跑一遍关键点网络跟着走；
   * box：只有框的脸 —— 关键点网络不认（戴口罩、侧脸、太小、太糊）但 YuNet 有把握，或者同时跟的真脸已经满了。
   * 不跑网络，只在找脸时按新框更新，中间的帧写文件时按前后两个框插值（打码只要轮廓和眼睛的大概位置）。
   */
  mode: 'mesh' | 'box'
  prev: Float32Array | null
  cur: Float32Array | null
  box: PxBox | null
  lastMatch: number
  misses: number
  alive: boolean
  /** 被收掉的（同一张脸有了真脸那条）：写文件时尾巴不再往后延 */
  merged: boolean
}

function newTrack(mode: 'mesh' | 'box', f: number, pts: Float32Array | null, box: PxBox | null): FaceTrack {
  return { keys: box ? [{ f, box }] : [], mode, prev: null, cur: pts, box, lastMatch: f, misses: 0, alive: true, merged: false }
}

/** 人群里的小脸：整帧 640 之外，再把画面切成交叠的方块各找一遍（长边 1280 的画面放大约 1.8 倍） */
function crowdTiles(w: number, h: number): Array<[number, number, number]> {
  const long = Math.max(w, h)
  if (long <= FACE_INPUT * 1.1) return []
  const T = Math.min(Math.min(w, h), Math.round(long / 1.75))
  const along = (len: number): number[] => {
    if (len <= T) return [0]
    const n = Math.ceil((len - T * 0.2) / (T * 0.8))
    return Array.from({ length: n }, (_, i) => Math.round((i * (len - T)) / Math.max(1, n - 1)))
  }
  const out: Array<[number, number, number]> = []
  for (const y of along(h)) for (const x of along(w)) out.push([x, y, T])
  return out
}

let tileBuf = new Uint8Array(0)

/** 整帧 + 分块各跑一遍 YuNet，分数高的优先、重叠的只留一个（边坐标像素） */
async function detectCrowd(e: Engine, rgb: Uint8Array, w: number, h: number): Promise<PxBox[]> {
  const all = await detectAll(e, rgb, w, h, 40)
  for (const [tx, ty, T] of crowdTiles(w, h)) {
    const tw = Math.min(T, w - tx)
    const th = Math.min(T, h - ty)
    const need = tw * th * 3
    if (tileBuf.length < need) tileBuf = new Uint8Array(need)
    const tile = tileBuf.subarray(0, need)
    for (let y = 0; y < th; y += 1) tile.set(rgb.subarray(((ty + y) * w + tx) * 3, ((ty + y) * w + tx + tw) * 3), y * tw * 3)
    for (const f of await detectAll(e, tile, tw, th, 40)) {
      // 贴着块的内边、被切掉一半的框不要（相邻那块里有完整的）
      if ((f.x < 2 && tx > 0) || (f.y < 2 && ty > 0) || (f.x + f.w > tw - 2 && tx + tw < w) || (f.y + f.h > th - 2 && ty + th < h)) continue
      all.push({ ...f, x: f.x + tx, y: f.y + ty })
    }
  }
  all.sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
  const kept: PxBox[] = []
  for (const f of all) if (!kept.some((g) => iou(f, g) > 0.3)) kept.push(f)
  return kept
}

/** 两套点按 t 插值（新数组） */
function lerpPoints(a: Float32Array, b: Float32Array, t: number): Float32Array {
  const out = new Float32Array(a.length)
  for (let i = 0; i < a.length; i += 1) out[i] = a[i] + (b[i] - a[i]) * t
  return out
}

/** 空着的帧（这张脸不在画面里）用离它最近的有点的那帧：权重是 0 不画，只为了相邻两帧插值时点不乱飞 */
function fillNearest(frames: Array<Float32Array | null>): frames is Float32Array[] {
  const n = frames.length
  const before = new Int32Array(n)
  let last = -1
  for (let i = 0; i < n; i += 1) {
    if (frames[i]) last = i
    before[i] = last
  }
  let next = -1
  for (let i = n - 1; i >= 0; i -= 1) {
    if (frames[i]) {
      next = i
      continue
    }
    const p = before[i]
    const src = p < 0 ? next : next < 0 ? p : i - p <= next - i ? p : next
    if (src < 0) return false
    frames[i] = frames[src]
  }
  return true
}

/** 打码够用的「标准脸」：框里各关键点的相对位置（没有真脸可借时用），其余点放在框中心 */
function syntheticTemplate(): Float32Array {
  const t = new Float32Array(FACE_POINTS * 2).fill(0.5)
  const put = (i: number, u: number, v: number): void => {
    t[i * 2] = u
    t[i * 2 + 1] = v
  }
  const oval = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109]
  oval.forEach((i, k) => {
    const a = -Math.PI / 2 + (k / oval.length) * Math.PI * 2
    put(i, 0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5)
  })
  put(33, 0.22, 0.4)
  put(133, 0.4, 0.41)
  put(362, 0.6, 0.41)
  put(263, 0.78, 0.4)
  put(468, 0.31, 0.405)
  put(473, 0.69, 0.405)
  put(1, 0.5, 0.6)
  put(2, 0.5, 0.65)
  put(0, 0.5, 0.71)
  put(13, 0.5, 0.75)
  put(14, 0.5, 0.76)
  put(61, 0.36, 0.76)
  put(291, 0.64, 0.76)
  put(50, 0.25, 0.6)
  put(280, 0.75, 0.6)
  return t
}

/** 框 → 一套点：有从真脸量来的模板（YuNet 框 ↔ 网络出的点）就用它，没有用标准脸 */
function pointsInBox(box: PxBox, template: Float32Array): Float32Array {
  const pts = new Float32Array(FACE_POINTS * 2)
  for (let i = 0; i < FACE_POINTS; i += 1) {
    pts[i * 2] = box.x + template[i * 2] * box.w
    pts[i * 2 + 1] = box.y + template[i * 2 + 1] * box.h
  }
  return pts
}

/** 同时每帧跑关键点网络的真脸最多几张（一张一帧一次推理）；只有框的脸不跑网络、几乎不花时间，可以多跟 */
const MESH_LIVE = 8
const BOX_LIVE = 40
/** 新开一条只有框的脸：YuNet 分数要够高（低分的多半是纹理、logo）；关键点网络认过的不看分数 */
const BOX_MIN_SCORE = 0.72

/**
 * 多人：每帧先按上一帧的点把在跟的真脸各跑一遍关键点网络；每秒六次用 YuNet 找一遍全画面（整帧 + 分块，人群里的小脸也找得到），
 * 没被跟着的脸开一条新的（网络认的当真脸跟；网络不认但 YuNet 有把握的、或者真脸已经满了的，当只有框的脸跟），跟丢的就近接回来。
 * 写出：时间上不重叠的几条脸共用一个 .kbface（文件数 = 同时在画面里最多几张脸；时间轴和整段一样，不在画面里的帧权重 0），
 * 外加清单 <out>.json。打码宁可多盖几帧也不能闪一下露脸：跟丢的空档按前后插值补满，第一次找到之前、跟丢之后各多盖几帧，权重不渐变。
 */
async function trackMulti(job: FaceTrackJob): Promise<void> {
  const startedAt = Date.now()
  send({ t: 'progress', id: job.id, done: 0, total: 0, lost: 0, phase: 'load' })
  const e = await engine()
  check(job.id)
  const fps = Math.max(1, job.fps)
  const step = fps > 40 ? Math.max(1, Math.round(fps / 30)) : 1
  const fpsEff = fps / step
  const half = 0.5 / fps
  if (!job.image && job.endSec - job.startSec > 10 * 60 + 1) throw new Error('多人识别一次最多 10 分钟，先把效果片段裁短')
  const total = job.image ? 1 : Math.max(1, Math.floor(((job.endSec - job.startSec) * fps) / step) + 1)
  const detEvery = Math.max(1, Math.round(fpsEff / 6))
  /** 真脸连着多少帧跟不到算走了；只有框的脸多少帧没再找到算走了 */
  const meshMiss = Math.max(3, Math.round(fpsEff * 0.8))
  const boxMiss = Math.max(detEvery * 2, Math.round(fpsEff))
  const tracks: FaceTrack[] = []
  const rejects: Array<{ box: PxBox; f: number }> = []
  const times: number[] = []
  let lastSent = 0
  /** YuNet 框 → 网络出的点 的相对位置：第一张真脸量出来以后，只有框的脸都按它摆点 */
  let template = syntheticTemplate()
  let calibrated = false
  const liveOf = (mode: 'mesh' | 'box'): number => tracks.reduce((s, tr) => s + (tr.alive && tr.mode === mode ? 1 : 0), 0)
  const retire = (tr: FaceTrack): void => {
    tr.alive = false
    tr.merged = true
  }
  /** 跟丢了、还在等接回的真脸里离这个框最近的 */
  const lostNear = (box: PxBox): FaceTrack | null => {
    let best: FaceTrack | null = null
    let bestD = Number.POSITIVE_INFINITY
    for (const tr of tracks) {
      if (!tr.alive || tr.mode !== 'mesh' || tr.cur || !tr.prev) continue
      const pb = boxOfPoints(tr.prev)
      const d = Math.hypot(pb.x + pb.w / 2 - (box.x + box.w / 2), pb.y + pb.h / 2 - (box.y + box.h / 2))
      if (d < 0.8 * Math.max(pb.w, pb.h) && d < bestD) {
        best = tr
        bestD = d
      }
    }
    return best
  }
  let reader: FrameStream | null = null
  let lastKept = Number.NEGATIVE_INFINITY
  try {
    reader = openFrames({
      ffmpeg: job.ffmpeg,
      file: job.file,
      fromSec: job.image ? 0 : job.startSec,
      maxFrames: job.image ? 1 : total * step + 4,
      size: 0,
      width: job.w,
      height: job.h,
      fps
    })
    let f = 0
    for (; ;) {
      check(job.id)
      const frame: RawFrame | null = await reader.next()
      if (!frame) break
      if (!job.image) {
        if (frame.time < job.startSec - half - 1e-4) continue
        if (frame.time > job.endSec + half) break
        if (step > 1 && frame.time < lastKept + (step - 0.5) / fps) continue
      }
      lastKept = frame.time
      const rgb = frame.rgb
      // 1) 真脸各跑一遍（按上一帧的点定框；跟丢的也接着试，直到算它走了）
      for (const tr of tracks) {
        tr.cur = null
        if (!tr.alive || tr.mode !== 'mesh' || !tr.prev) continue
        const hit = await landmarks(e, rgb, job.w, job.h, roiFromPoints(tr.prev))
        if (hit.presence >= MIN_PRESENCE && pointsExtent(hit.pts) >= 12) tr.cur = hit.pts
      }
      // 2) 找脸：没被跟着的开新的，跟丢的接回来，只有框的按新框更新（或者升级成真脸）
      if (f % detEvery === 0 || job.image) {
        const boxes = await detectCrowd(e, rgb, job.w, job.h)
        // 一秒内试过、关键点网络不认的位置（侧脸、后脑勺、太糊）不再白跑网络
        rejects.splice(0, rejects.length, ...rejects.filter((r) => f - r.f < fpsEff))
        const claimed = new Set<FaceTrack>()
        for (const box of boxes) {
          if (box.w < 8 || box.h < 8) continue
          let same: FaceTrack | null = null
          let bestO = 0.3
          for (const tr of tracks) {
            if (!tr.alive || tr.mode !== 'box' || !tr.box || claimed.has(tr)) continue
            const o = iou(tr.box, box)
            if (o > bestO) {
              same = tr
              bestO = o
            }
          }
          // 已经有真脸跟着这张脸：同一张脸上只有框的那条收掉
          if (tracks.some((tr) => tr.alive && tr.mode === 'mesh' && tr.cur && iou(box, boxOfPoints(tr.cur)) > 0.25)) {
            if (same) retire(same)
            continue
          }
          const score = box.score ?? 0
          const lost = lostNear(box)
          const meshFree = liveOf('mesh') < MESH_LIVE
          // 跑网络的时候：能接回跟丢的真脸、还有空位开真脸，或者新框分数不够高、要靠网络确认这真是张脸
          let meshed: Float32Array | null = null
          if ((lost || meshFree || (!same && score < BOX_MIN_SCORE)) && !rejects.some((r) => iou(r.box, box) > 0.5)) {
            let hit = await landmarks(e, rgb, job.w, job.h, roiFromBox(box.x, box.y, box.w, box.h))
            if (hit.presence >= MIN_PRESENCE) hit = await landmarks(e, rgb, job.w, job.h, roiFromPoints(hit.pts))
            if (hit.presence >= MIN_PRESENCE && pointsExtent(hit.pts) >= 12) meshed = hit.pts
            else rejects.push({ box, f })
          }
          if (meshed) {
            // 第一张真脸：量一下 YuNet 框和网络出的点的相对位置
            if (!calibrated && box.w > 24) {
              const t = new Float32Array(FACE_POINTS * 2)
              for (let i = 0; i < FACE_POINTS; i += 1) {
                t[i * 2] = (meshed[i * 2] - box.x) / box.w
                t[i * 2 + 1] = (meshed[i * 2 + 1] - box.y) / box.h
              }
              template = t
              calibrated = true
            }
            if (lost) {
              lost.cur = meshed
              if (same) retire(same)
              continue
            }
            if (meshFree) {
              if (same) {
                // 只有框的那条升级成真脸，接着往下记（同一张脸在同一个文件里连着）
                same.mode = 'mesh'
                same.box = null
                same.cur = meshed
                claimed.add(same)
              } else tracks.push(newTrack('mesh', f, meshed, null))
              continue
            }
            // 真脸满了：网络认过，当只有框的脸跟（不看分数）
          } else if (!same && score < BOX_MIN_SCORE) continue
          if (same) {
            same.box = box
            same.lastMatch = f
            same.keys.push({ f, box })
            claimed.add(same)
          } else if (liveOf('box') < BOX_LIVE) {
            const tr = newTrack('box', f, null, box)
            tracks.push(tr)
            claimed.add(tr)
          }
        }
      }
      // 3) 两条跟到了同一张脸：两条真脸留老的；只有框的和真脸重了，只有框的收掉
      const meshNow = tracks.filter((tr) => tr.alive && tr.mode === 'mesh' && tr.cur)
      for (let a = 0; a < meshNow.length; a += 1) {
        const ca = meshNow[a].cur
        if (!ca) continue
        const ba = boxOfPoints(ca)
        for (let b = a + 1; b < meshNow.length; b += 1) {
          const cb = meshNow[b].cur
          if (cb && iou(ba, boxOfPoints(cb)) > 0.4) meshNow[b].cur = null
        }
      }
      for (const tr of tracks) {
        const b = tr.box
        if (!tr.alive || tr.mode !== 'box' || !b) continue
        if (meshNow.some((m) => m.cur && iou(boxOfPoints(m.cur), b) > 0.4)) retire(tr)
      }
      // 4) 记下这一帧
      for (const tr of tracks) {
        if (!tr.alive) continue
        if (tr.mode === 'mesh') {
          if (tr.cur) {
            tr.keys.push({ f, pts: tr.cur })
            tr.prev = tr.cur
            tr.misses = 0
          } else {
            tr.misses += 1
            if (tr.misses > meshMiss) tr.alive = false
          }
        } else if (f - tr.lastMatch > boxMiss) tr.alive = false
      }
      times.push(frame.time)
      f += 1
      const now = Date.now()
      if (now - lastSent >= 120) {
        lastSent = now
        send({ t: 'progress', id: job.id, done: times.length, total, lost: 0, phase: 'track' })
      }
      if (job.image) break
    }
    reader.close()
    reader = null
    check(job.id)
    const n = times.length
    if (!n) throw new Error('一帧都没解出来（素材损坏，或者时间超出了素材长度）')
    send({ t: 'progress', id: job.id, done: n, total: n, lost: 0, phase: 'write' })
    // 一闪而过的不算（多半是认错）：真脸要跟到 0.15 秒，只有框的要至少两次找脸都找到
    const minMesh = job.image ? 1 : Math.max(3, Math.round(fpsEff * 0.15))
    const kept = tracks.filter((tr) => {
      if (!tr.keys.length) return false
      const meshKeys = tr.keys.reduce((s, k) => s + (k.pts ? 1 : 0), 0)
      const boxKeys = tr.keys.length - meshKeys
      if (!meshKeys) return boxKeys >= (job.image ? 1 : 2)
      return meshKeys + boxKeys * detEvery >= minMesh
    })
    if (!kept.length) throw new Error('这段画面里没找到人脸（脸太小、太侧、被挡住，或者画面里没有人）')
    const pointsOf = (k: FaceKey): Float32Array => k.pts ?? pointsInBox(k.box as PxBox, template)
    // 每条盖住的帧：第一次找到之前多盖一轮找脸的间隔（脸可能早就在了），最后一次之后多盖一点（只有框的多盖一轮）。
    // 逐帧记下框（按关键帧插值）和把握：这一帧真量到点的真脸 2、前后都是真脸插值出来的 1、沾了只有框的 0
    type Span = { tr: FaceTrack; order: number; s: number; e: number; boxes: Float32Array; prio: Uint8Array; drop: Uint8Array }
    const spans: Span[] = kept.map((tr, order) => {
      const keys = tr.keys
      const last = keys[keys.length - 1]
      const tail = tr.merged ? 0 : last.box ? detEvery : 2
      const s = Math.max(0, keys[0].f - detEvery)
      const e = Math.min(n - 1, last.f + tail)
      const len = e - s + 1
      const boxes = new Float32Array(len * 4)
      const prio = new Uint8Array(len)
      const kb = keys.map((k) => boxOfPoints(pointsOf(k)))
      let j = 0
      for (let i = s; i <= e; i += 1) {
        while (j + 1 < keys.length && keys[j + 1].f <= i) j += 1
        const kf = keys[j].f
        let b = kb[j]
        let pr = keys[j].pts ? (i === kf ? 2 : 1) : 0
        if (i > kf && j + 1 < keys.length) {
          const t = (i - kf) / (keys[j + 1].f - kf)
          const c = kb[j + 1]
          b = { x: b.x + (c.x - b.x) * t, y: b.y + (c.y - b.y) * t, w: b.w + (c.w - b.w) * t, h: b.h + (c.h - b.h) * t }
          if (!keys[j + 1].pts) pr = 0
        }
        boxes.set([b.x, b.y, b.w, b.h], (i - s) * 4)
        prio[i - s] = pr
      }
      return { tr, order, s, e, boxes, prio, drop: new Uint8Array(len) }
    })
    // 同一张脸上叠了两条（真脸跟丢时又被当成只有框的脸开了一条、YuNet 给同一张脸一大一小两个框……）：
    // 逐帧比，叠住的只留把握最大的那条（一样的留老的）—— emoji 不会一张脸两个，马赛克也不会叠两层
    const boxAt = (sp: Span, i: number): PxBox => {
      const o = (i - sp.s) * 4
      return { x: sp.boxes[o], y: sp.boxes[o + 1], w: sp.boxes[o + 2], h: sp.boxes[o + 3] }
    }
    const sameFace = (a: PxBox, b: PxBox): boolean => {
      if (iou(a, b) > 0.3) return true
      const inter = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))
      return inter > 0.6 * Math.min(a.w * a.h, b.w * b.h)
    }
    for (let i = 0; i < n; i += 1) {
      const act = spans.filter((sp) => sp.s <= i && i <= sp.e)
      if (act.length < 2) continue
      act.sort((a, b) => b.prio[i - b.s] - a.prio[i - a.s] || a.order - b.order)
      for (let a = 0; a < act.length; a += 1) {
        if (act[a].drop[i - act[a].s]) continue
        const ba = boxAt(act[a], i)
        for (let b = a + 1; b < act.length; b += 1) {
          if (!act[b].drop[i - act[b].s] && sameFace(ba, boxAt(act[b], i))) act[b].drop[i - act[b].s] = 1
        }
      }
    }
    spans.sort((a, b) => a.s - b.s)
    // 装文件：时间上不重叠（中间至少空两帧）的几条共用一个
    const lanes: Span[][] = []
    for (const sp of spans) {
      const lane = lanes.find((l) => l[l.length - 1].e + 2 < sp.s)
      if (lane) lane.push(sp)
      else lanes.push([sp])
    }
    mkdirSync(dirname(job.out), { recursive: true })
    const faces: Array<{ path: string; count: number; lost: number; t0: number; t1: number }> = []
    for (let k = 0; k < lanes.length; k += 1) {
      check(job.id)
      const frames = new Array<Float32Array | null>(n).fill(null)
      for (const { tr, s, e: end, drop } of lanes[k]) {
        const keys = tr.keys
        const kp = keys.map(pointsOf)
        let j = 0
        for (let i = s; i <= end; i += 1) {
          while (j + 1 < keys.length && keys[j + 1].f <= i) j += 1
          if (drop[i - s]) continue
          const kf = keys[j].f
          if (i === kf) frames[i] = kp[j]
          // 第一次找到之前 / 最后一次之后：沿用；中间的空档（跟丢、两次找脸之间）：前后两个关键帧插值
          else if (i < kf || j + 1 >= keys.length) frames[i] = kp[j].slice()
          else frames[i] = lerpPoints(kp[j], kp[j + 1], (i - kf) / (keys[j + 1].f - kf))
        }
      }
      const weights = new Uint8Array(n)
      let covered = 0
      for (let i = 0; i < n; i += 1) {
        if (!frames[i]) continue
        weights[i] = 255
        covered += 1
      }
      smoothTrack(frames, fpsEff)
      if (!fillNearest(frames)) continue
      const coords = new Int16Array(n * FACE_POINTS * 2)
      frames.forEach((pts, i) => {
        const base = i * FACE_POINTS * 2
        for (let p = 0; p < FACE_POINTS; p += 1) {
          coords[base + p * 2] = Math.max(-32768, Math.min(32767, Math.round((pts[p * 2] / job.w) * FACE_COORD_SCALE)))
          coords[base + p * 2 + 1] = Math.max(-32768, Math.min(32767, Math.round((pts[p * 2 + 1] / job.h) * FACE_COORD_SCALE)))
        }
      })
      const lost = n - covered
      const file = buildFaceMeshFile(
        {
          v: 1,
          count: n,
          points: FACE_POINTS,
          scale: FACE_COORD_SCALE,
          times: times.map((t) => Number(t.toFixed(5))),
          fps: fpsEff,
          w: job.w,
          h: job.h,
          asset: job.asset,
          source: job.source,
          meta: { ms: Date.now() - startedAt, lost, step, face: k, faces: lanes.length, tracks: lanes[k].length }
        },
        coords,
        weights
      )
      const out = `${job.out}-${k}${FACE_MESH_EXT}`
      writeFileSync(`${out}.tmp`, file)
      renameSync(`${out}.tmp`, out)
      faces.push({ path: out, count: n, lost, t0: times[0], t1: times[n - 1] })
    }
    if (!faces.length) throw new Error('这段画面里没找到人脸')
    writeFileSync(`${job.out}.json`, JSON.stringify({ v: 1, faces, fps: fpsEff }))
    log('info', '多人五官识别完成', {
      帧数: n,
      文件: faces.length,
      张脸: kept.length,
      真脸: kept.filter((tr) => tr.keys.some((k) => k.pts)).length,
      每帧毫秒: Math.round((Date.now() - startedAt) / Math.max(1, n))
    })
    send({ t: 'tracked', id: job.id, path: faces[0].path, count: n, lost: faces[0].lost, t0: times[0], t1: times[n - 1], fps: fpsEff, ms: Date.now() - startedAt, faces })
  } finally {
    reader?.close()
  }
}

/** 一张图片：最大那张脸的点（源画面归一化），效果面板拿它给示例图做美颜预览 */
async function image(job: FaceImageJob): Promise<void> {
  const startedAt = Date.now()
  const e = await engine()
  const reader = openFrames({ ffmpeg: job.ffmpeg, file: job.file, fromSec: 0, maxFrames: 1, size: 0, width: job.w, height: job.h, fps: 25 })
  try {
    const frame = await reader.next()
    if (!frame) throw new Error('图片解不开')
    let pts = await follow(e, frame.rgb, job.w, job.h, null, null)
    // 静态图多细化两次（不用赶时间）
    for (let k = 0; k < 2 && pts; k += 1) {
      const hit = await landmarks(e, frame.rgb, job.w, job.h, roiFromPoints(pts))
      if (hit.presence >= MIN_PRESENCE) pts = hit.pts
    }
    const out = pts ? Array.from(pts, (v, i) => Number((v / (i % 2 === 0 ? job.w : job.h)).toFixed(5))) : null
    send({ t: 'imaged', id: job.id, pts: out, ms: Date.now() - startedAt })
  } finally {
    reader.close()
  }
}

// ── 消息循环 ─────────────────────────────────────────────────────────

async function run(job: FaceTrackJob | FaceImageJob): Promise<void> {
  try {
    if (job.t === 'track') await (job.multi ? trackMulti(job) : track(job))
    else await image(job)
  } catch (error) {
    const isCancel = error instanceof Cancelled
    send({ t: 'error', id: job.id, message: isCancel ? '已取消' : error instanceof Error ? error.message : String(error), cancelled: isCancel })
    if (!isCancel) log('warn', `五官识别失败（${job.t === 'track' ? '视频' : '图片'}）`, { detail: error instanceof Error ? (error.stack ?? error.message) : String(error) })
  } finally {
    cancelled.delete(job.id)
  }
}

/** 一次只跑一个活（会话不是并发安全的，模型也就这一份） */
let chain: Promise<void> = Promise.resolve()

port?.on('message', (msg: FaceWorkerIn) => {
  if (msg.t === 'cancel') {
    cancelled.add(msg.id)
    return
  }
  if (msg.t === 'dispose') {
    void (async () => {
      const made = enginePromise ? await enginePromise.catch(() => null) : null
      await made?.det.release().catch(() => undefined)
      await made?.mesh.release().catch(() => undefined)
      port?.close()
    })()
    return
  }
  chain = chain.then(() => run(msg))
})
