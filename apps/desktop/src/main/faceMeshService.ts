/**
 * 五官识别（478 点人脸关键点，美颜 / 人脸变形用）在主进程这一侧：推理线程的生命周期、
 * 请求校验、缓存、结果路径。推理本身在 faceMesh/faceMeshWorker.ts（worker 线程）。
 *
 * - 模型随安装包带：resources/mg/models/facemesh（关键点网络，4.9 MB，Apache-2.0）+ resources/mg/models/yunet（找脸）。
 * - 推理线程懒启动、闲置 2 分钟退出。
 * - 结果写进当前工程缓存的「抠像」目录（face-*.kbface），路径由这里定 —— 渲染进程不能指定写到哪。
 *   同一个文件（大小 + 修改时间不变）、同一段素材时间算过就直接用（同一条素材上叠美颜又叠大眼，不重算）。
 */
import { createHash } from 'node:crypto'
import { closeSync, existsSync, openSync, readFileSync, readSync, statSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import type { Worker } from 'node:worker_threads'
import { app } from 'electron'
import createFaceWorker from './faceMesh/faceMeshWorker?nodeWorker'
import type { FaceImageJob, FaceMeshWorkerData, FaceTrackFace, FaceTrackJob, FaceWorkerOut } from './faceMesh/faceMeshProtocol'
import { resolveBinaries, runFfprobeJson } from './ffmpeg'
import { mainCount, mainError, mainLog } from './fileLog'
import type { FfprobeStream } from './media'
import { quarterTurned } from './proxyMedia'
import { projectCacheDir } from './storage'
import {
  FACE_MESH_MODEL_FILE,
  type FaceMeshImageResult,
  type FaceMeshTrackProgress,
  type FaceMeshTrackRequest,
  type FaceMeshTrackResult
} from '../shared/faceMesh'
import { FACE_MESH_EXT } from '../../../../packages/preview-engine/src/faceMeshCodec'

const IDLE_MS = 2 * 60 * 1000
/** 识别方式改了（平滑参数、裁剪规则…）就加一：旧缓存作废 */
const MESH_VERSION = 2
/** 多人识别的做法变了（分块找脸、几条脸共用一个文件）就加一：旧清单不再命中 */
const MULTI_VERSION = 2
/** 分析画面的长边上限：脸再小也用不着更大（网络输入只有 256） */
const MAX_SIDE = 1280

function bundledModel(dir: string, file: string): string | null {
  const parts = ['mg', 'models', dir, file]
  const candidates = [
    join(app.getAppPath(), 'resources', ...parts),
    join(__dirname, '..', '..', 'resources', ...parts),
    join(process.resourcesPath ?? '', ...parts)
  ]
  for (const p of candidates) if (existsSync(p)) return p
  return null
}

/** 随包的 478 点关键点模型（AI 对口型在生成的脸上再找一遍嘴唇轮廓也用它） */
export function faceMeshModelPath(): string | null {
  return bundledModel('facemesh', FACE_MESH_MODEL_FILE)
}

// ── 推理线程 ─────────────────────────────────────────────────────────

type Pending = {
  resolve: (msg: FaceWorkerOut) => void
  onProgress?: (msg: Extract<FaceWorkerOut, { t: 'progress' }>) => void
}

let worker: Worker | null = null
let nextId = 1
const pending = new Map<number, Pending>()
const jobIds = new Map<string, number>()
let idleTimer: ReturnType<typeof setTimeout> | null = null

function failAll(message: string): void {
  for (const [id, job] of pending) job.resolve({ t: 'error', id, message })
  pending.clear()
}

function onWorkerMessage(msg: FaceWorkerOut): void {
  if (msg.t === 'log') {
    mainLog('facemesh', msg.level, msg.message, msg.data)
    return
  }
  if (msg.t === 'ready') {
    mainLog('facemesh', 'info', '五官识别推理线程就绪', { 加载毫秒: msg.ms })
    return
  }
  const job = pending.get(msg.id)
  if (!job) return
  if (msg.t === 'progress') {
    job.onProgress?.(msg)
    return
  }
  pending.delete(msg.id)
  job.resolve(msg)
  scheduleIdle()
}

function ensureWorker(): Worker | { error: string } {
  if (idleTimer) {
    clearTimeout(idleTimer)
    idleTimer = null
  }
  if (worker) return worker
  const meshModel = bundledModel('facemesh', FACE_MESH_MODEL_FILE)
  const detModel = bundledModel('yunet', 'face_detection_yunet_2023mar.onnx')
  if (!meshModel || !detModel) {
    mainError('facemesh', '找不到随包的五官识别模型', undefined, { meshModel, detModel })
    return { error: `找不到五官识别模型（resources/mg/models/${meshModel ? 'yunet' : 'facemesh'}），安装包可能不完整` }
  }
  const data: FaceMeshWorkerData = { meshModel, detModel }
  const made = createFaceWorker({ workerData: data })
  made.on('message', onWorkerMessage)
  made.on('error', (error) => {
    mainCount('facemesh.workerError')
    mainError('facemesh', '五官识别推理线程出错', error)
    if (worker === made) worker = null
    failAll(`五官识别推理线程出错：${error.message}`)
  })
  made.on('exit', (code) => {
    if (worker === made) worker = null
    if (pending.size) {
      mainError('facemesh', '五官识别推理线程意外退出', undefined, { code, 未完成: pending.size })
      failAll(`五官识别推理线程意外退出（${code}）`)
    }
  })
  worker = made
  return made
}

function scheduleIdle(): void {
  if (pending.size || !worker) return
  if (idleTimer) clearTimeout(idleTimer)
  idleTimer = setTimeout(() => {
    idleTimer = null
    if (pending.size || !worker) return
    const old = worker
    worker = null
    mainLog('facemesh', 'info', '五官识别推理线程闲置，退出')
    old.postMessage({ t: 'dispose' })
    setTimeout(() => void old.terminate(), 3000)
  }, IDLE_MS)
}

function runJob(job: FaceTrackJob | FaceImageJob, onProgress?: Pending['onProgress']): Promise<FaceWorkerOut> {
  const w = ensureWorker()
  if ('error' in w) return Promise.resolve({ t: 'error', id: job.id, message: w.error })
  return new Promise((resolve) => {
    pending.set(job.id, { resolve, onProgress })
    w.postMessage(job)
  })
}

// ── 素材信息 ─────────────────────────────────────────────────────────

type ProbeStream = FfprobeStream & { side_data_list?: Array<{ rotation?: number | string }>; r_frame_rate?: string }
type MediaInfo = { w: number; h: number; fps: number; duration: number }

const infoCache = new Map<string, MediaInfo>()

/** 摆正之后的显示宽高（分析画面按它缩到长边 1280）、帧率、时长 */
async function probeMedia(path: string, sizeKey: string): Promise<MediaInfo | null> {
  const key = `${path}|${sizeKey}`
  const hit = infoCache.get(key)
  if (hit) return hit
  try {
    const raw = (await runFfprobeJson(path)) as { streams?: ProbeStream[]; format?: { duration?: string } }
    const video = (raw.streams ?? []).find((item) => item.codec_type === 'video')
    if (!video?.width || !video?.height) return null
    const turned = quarterTurned(video)
    const w0 = turned ? video.height : video.width
    const h0 = turned ? video.width : video.height
    const s = Math.min(1, MAX_SIDE / Math.max(w0, h0))
    let fps = 30
    for (const rate of [video.avg_frame_rate, video.r_frame_rate]) {
      const [num, den] = String(rate ?? '').split('/').map(Number)
      const value = num && den ? num / den : num
      if (Number.isFinite(value) && value > 0 && value < 1000) {
        fps = value
        break
      }
    }
    const info: MediaInfo = {
      w: Math.max(32, Math.round((w0 * s) / 2) * 2),
      h: Math.max(32, Math.round((h0 * s) / 2) * 2),
      fps,
      duration: Number(raw.format?.duration ?? 0) || 0
    }
    infoCache.set(key, info)
    return info
  } catch (error) {
    mainError('facemesh', '探不出素材信息', error, { path })
    return null
  }
}

/** 只读 .kbface 的头（帧数、时间范围），不把整个文件读进来 */
function readHeader(path: string): { count: number; t0: number; t1: number; fps: number; lost: number } | null {
  let fd = -1
  try {
    fd = openSync(path, 'r')
    const head = Buffer.alloc(12)
    if (readSync(fd, head, 0, 12, 0) !== 12) return null
    if (head.toString('latin1', 0, 4) !== 'KBFM' || head.readUInt32LE(4) !== 1) return null
    const len = head.readUInt32LE(8)
    if (len <= 0 || len > 64 * 1024 * 1024) return null
    const json = Buffer.alloc(len)
    if (readSync(fd, json, 0, len, 12) !== len) return null
    const header = JSON.parse(json.toString('utf8')) as { count?: number; times?: number[]; fps?: number; meta?: { lost?: number } }
    const times = header.times ?? []
    if (!header.count || times.length !== header.count) return null
    return { count: header.count, t0: times[0], t1: times[times.length - 1], fps: Number(header.fps) || 30, lost: Number(header.meta?.lost) || 0 }
  } catch {
    return null
  } finally {
    if (fd >= 0) closeSync(fd)
  }
}

/** 多人识别的清单（<前缀>.json）：每张脸的文件都还在、头读得出来才算命中 */
function readManifest(prefix: string): { faces: FaceTrackFace[]; fps: number } | null {
  const file = `${prefix}.json`
  if (!existsSync(file)) return null
  try {
    const raw = JSON.parse(readFileSync(file, 'utf8')) as { v?: number; faces?: FaceTrackFace[]; fps?: number }
    if (raw.v !== 1 || !Array.isArray(raw.faces) || !raw.faces.length) return null
    const faces: FaceTrackFace[] = []
    for (const face of raw.faces) {
      if (typeof face?.path !== 'string' || !face.path.startsWith(prefix)) return null
      const head = readHeader(face.path)
      if (!head) return null
      faces.push({ path: face.path, count: head.count, lost: Number(face.lost) || 0, t0: head.t0, t1: head.t1 })
    }
    return { faces, fps: Number(raw.fps) || 30 }
  } catch {
    return null
  }
}

function finite(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback
}

// ── 对外 ─────────────────────────────────────────────────────────────

export async function faceMeshTrack(req: FaceMeshTrackRequest, onProgress?: (progress: FaceMeshTrackProgress) => void, opts?: { outDir?: string }): Promise<FaceMeshTrackResult> {
  const path = typeof req?.path === 'string' ? req.path : ''
  if (!path) return { ok: false, message: '素材路径为空' }
  let stat: ReturnType<typeof statSync>
  try {
    stat = statSync(path)
    if (!stat.isFile()) return { ok: false, message: `不是文件：${path}` }
  } catch {
    return { ok: false, message: `找不到素材：${path}` }
  }
  const { ffmpeg } = await resolveBinaries()
  if (!ffmpeg) return { ok: false, message: '没有找到 ffmpeg，五官识别解不了画面' }
  const info = await probeMedia(path, `${stat.size}|${stat.mtimeMs}`)
  if (!info) return { ok: false, message: '读不出这个素材的画面信息（ffprobe 失败）' }
  const image = req.image === true
  const fps = finite(req.fps, 0) > 0 ? (req.fps as number) : info.fps
  // 范围往外放一点、取到半秒：效果条挪一点点还能用同一份结果
  let startSec = Math.max(0, Math.floor((finite(req.startSec, 0) - 0.25) * 2) / 2)
  let endSec = Math.ceil((Math.max(startSec, finite(req.endSec, startSec)) + 0.25) * 2) / 2
  if (info.duration > 0) endSec = Math.min(endSec, info.duration)
  if (image) {
    startSec = 0
    endSec = 0
  }
  const multi = req.multi === true
  const key = createHash('sha1')
    .update(`${path}|${stat.size}|${stat.mtimeMs}|${startSec}|${endSec}|${image ? 'img' : fps.toFixed(3)}|v${MESH_VERSION}${multi ? `|multi${MULTI_VERSION}` : ''}`)
    .digest('hex')
    .slice(0, 16)
  // 多人：一张脸一个 facem-<key>-<n>.kbface，外加清单 facem-<key>.json（out 是不带扩展名的前缀）
  const out = join(opts?.outDir ?? projectCacheDir('matting'), multi ? `facem-${key}` : `face-${key}${FACE_MESH_EXT}`)
  if (multi && !req.force) {
    const hit = readManifest(out)
    if (hit) {
      mainLog('facemesh', 'info', '多人五官识别命中缓存', { 素材: path, startSec, endSec, 张脸: hit.faces.length })
      const first = hit.faces[0]
      return { ok: true, path: first.path, count: first.count, lost: first.lost, t0: first.t0, t1: first.t1, fps: hit.fps, ms: 0, cached: true, faces: hit.faces }
    }
  }
  if (!multi && !req.force && existsSync(out)) {
    const head = readHeader(out)
    if (head) {
      mainLog('facemesh', 'info', '五官识别命中缓存', { 素材: path, startSec, endSec, 帧数: head.count })
      return { ok: true, path: out, count: head.count, lost: head.lost, t0: head.t0, t1: head.t1, fps: head.fps, ms: 0, cached: true }
    }
  }
  // 同一段正在算（同一条素材上同时叠了美颜和大眼）：等那一份，不重复算、不抢着写同一个文件
  const running = inflight.get(out)
  if (running) {
    const res = await running
    return res.ok ? { ...res, cached: true } : res
  }
  const work = runTrack(req, { ffmpeg, path, startSec, endSec, fps, image, info, out, multi }, onProgress)
  inflight.set(out, work)
  try {
    return await work
  } finally {
    inflight.delete(out)
  }
}

const inflight = new Map<string, Promise<FaceMeshTrackResult>>()

async function runTrack(
  req: FaceMeshTrackRequest,
  t: { ffmpeg: string; path: string; startSec: number; endSec: number; fps: number; image: boolean; info: MediaInfo; out: string; multi: boolean },
  onProgress?: (progress: FaceMeshTrackProgress) => void
): Promise<FaceMeshTrackResult> {
  const { ffmpeg, path, startSec, endSec, fps, image, info, out, multi } = t
  const jobId = typeof req.jobId === 'string' && req.jobId ? req.jobId.slice(0, 80) : `job-${Date.now()}`
  const job: FaceTrackJob = {
    t: 'track',
    id: nextId++,
    ffmpeg,
    file: path,
    startSec,
    endSec,
    fps,
    w: info.w,
    h: info.h,
    image,
    out,
    asset: typeof req.assetId === 'string' ? req.assetId : '',
    source: path,
    multi
  }
  mainLog('facemesh', 'info', multi ? '开始多人五官识别' : '开始五官识别', { 素材: path, startSec, endSec, fps: Number(fps.toFixed(3)), 分析尺寸: `${info.w}x${info.h}`, out })
  jobIds.set(jobId, job.id)
  try {
    const msg = await runJob(job, (p) => {
      const message =
        p.phase === 'load'
          ? '正在加载五官识别模型…'
          : p.phase === 'write'
            ? '正在整理五官点…'
            : `识别五官 ${p.done} / ${p.total} 帧${p.lost ? `（${p.lost} 帧没找到脸）` : ''}`
      try {
        onProgress?.({ jobId, done: p.done, total: p.total, lost: p.lost, phase: p.phase, message })
      } catch {
        // 窗口关了
      }
    })
    if (msg.t === 'tracked') {
      mainCount(multi ? 'facemesh.trackedMulti' : 'facemesh.tracked')
      return {
        ok: true,
        path: msg.path,
        count: msg.count,
        lost: msg.lost,
        t0: msg.t0,
        t1: msg.t1,
        fps: msg.fps,
        ms: msg.ms,
        cached: false,
        ...(msg.faces ? { faces: msg.faces } : {})
      }
    }
    if (msg.t === 'error') {
      if (!msg.cancelled) mainCount('facemesh.failed')
      return { ok: false, message: msg.message, cancelled: msg.cancelled }
    }
    return { ok: false, message: '五官识别没有返回结果' }
  } finally {
    jobIds.delete(jobId)
    if (existsSync(`${out}.tmp`)) {
      try {
        unlinkSync(`${out}.tmp`)
      } catch {
        // 线程还拿着文件：下次清缓存时一起清掉
      }
    }
  }
}

export function faceMeshCancel(jobId: string): boolean {
  const id = jobIds.get(jobId)
  if (id === undefined || !worker) return false
  worker.postMessage({ t: 'cancel', id })
  mainLog('facemesh', 'info', '取消五官识别', { jobId })
  return true
}

const imageMemo = new Map<string, FaceMeshImageResult>()

/** 一张图片里最大那张脸的点（效果面板的示例图用；按文件 + 大小 + 修改时间记在内存里） */
export async function faceMeshImage(path: string): Promise<FaceMeshImageResult> {
  if (!path) return { ok: false, message: '图片路径为空' }
  let stat: ReturnType<typeof statSync>
  try {
    stat = statSync(path)
  } catch {
    return { ok: false, message: `找不到图片：${path}` }
  }
  const key = `${path}|${stat.size}|${stat.mtimeMs}`
  const hit = imageMemo.get(key)
  if (hit) return hit
  const { ffmpeg } = await resolveBinaries()
  if (!ffmpeg) return { ok: false, message: '没有找到 ffmpeg' }
  const info = await probeMedia(path, `${stat.size}|${stat.mtimeMs}`)
  if (!info) return { ok: false, message: '读不出图片尺寸' }
  const msg = await runJob({ t: 'image', id: nextId++, ffmpeg, file: path, w: info.w, h: info.h })
  const result: FaceMeshImageResult =
    msg.t === 'imaged' ? { ok: true, pts: msg.pts, ms: msg.ms } : { ok: false, message: msg.t === 'error' ? msg.message : '没有结果' }
  if (result.ok) imageMemo.set(key, result)
  return result
}

/** 退出前收掉推理线程 */
export function disposeFaceMesh(): void {
  if (idleTimer) clearTimeout(idleTimer)
  idleTimer = null
  const old = worker
  worker = null
  failAll('应用正在退出')
  if (old) void old.terminate()
}
