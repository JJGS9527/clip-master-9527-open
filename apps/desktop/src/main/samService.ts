/**
 * 智能抠像（SAM 2.1 视频分割）在主进程这一侧：模型在不在 / 下载校验、推理进程的生命周期、
 * 渲染进程的请求转发（一帧分割 / 视频跟踪 / 取消）。推理本身在 sam/samWorker.ts（独立进程）。
 *
 * - 模型放在抠像模型目录下的 sam2.1-tiny-video/（和 MODNet / BiRefNet 同一个设置项），
 *   清单（地址钉提交、字节数 + sha256）在 shared/samModel.ts。
 * - 推理进程懒启动、闲置 5 分钟退出（DirectML 会话占着一两百 MB 显存，不用就还回去）。
 * - 跟踪结果写进当前工程缓存的「抠像」目录（.kbroto），路径由这里定 —— 渲染进程不能指定写到哪。
 */
import { createHash } from 'node:crypto'
import { createReadStream, existsSync, mkdirSync, statSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { utilityProcess, type UtilityProcess } from 'electron'
import samEntry from './sam/samWorker?modulePath'
import type { ProposeJob, SamWorkerData, SegmentJob, TrackJob, VideoJob, WorkerOut } from './sam/samProtocol'
import { loadApiSettings } from './apiSettingsStore'
import { resolveBinaries, runFfprobeJson } from './ffmpeg'
import { mainCount, mainError, mainLog } from './fileLog'
import { downloadToFile } from './localModelDownload'
import { resolveLibRoot } from './localRuntime'
import { projectCacheDir } from './storage'
import {
  SAM_MODEL_BYTES,
  SAM_MODEL_FILES,
  SAM_MODEL_ID,
  SAM_MODEL_NAME,
  samFileUrls,
  type SamDownloadProgress,
  type SamDownloadResult,
  type SamPrompt,
  type SamProposeRequest,
  type SamProposeResult,
  type SamSegmentRequest,
  type SamSegmentResult,
  type SamStatus,
  type SamTrackProgress,
  type SamTrackRequest,
  type SamTrackResult
} from '../shared/samModel'
import { ROTO_EXT } from '../../../../packages/preview-engine/src/rotoCodec'

const IDLE_MS = 5 * 60 * 1000

let lastProvider: 'dml' | 'cpu' | null = null

async function modelDir(): Promise<string> {
  let base = ''
  try {
    const settings = await loadApiSettings()
    base = settings.providers.matting?.fields?.modelDir?.trim() || ''
  } catch (error) {
    mainError('sam', '读 API 设置失败，智能抠像模型目录按默认位置找', error)
  }
  if (!base) base = join(resolveLibRoot(), 'matting-models')
  return join(base, SAM_MODEL_ID)
}

function missingFiles(dir: string): string[] {
  return SAM_MODEL_FILES.filter((file) => {
    try {
      return statSync(join(dir, file.name)).size !== file.bytes
    } catch {
      return true
    }
  }).map((file) => file.name)
}

export async function samStatus(): Promise<SamStatus> {
  const dir = await modelDir()
  const missing = missingFiles(dir)
  return { installed: missing.length === 0, dir, missing, provider: lastProvider, downloading: Boolean(downloading) }
}

// ── 下载 ─────────────────────────────────────────────────────────────

function sha256File(path: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256')
    const stream = createReadStream(path)
    stream.on('data', (chunk) => hash.update(chunk))
    stream.on('error', reject)
    stream.on('end', () => resolve(hash.digest('hex')))
  })
}

let downloading: Promise<SamDownloadResult> | null = null

/** 下载缺的模型文件（断点续传、多源换源走 downloadToFile），每个文件下完核对字节数和 sha256 */
export function samDownload(onProgress?: (progress: SamDownloadProgress) => void): Promise<SamDownloadResult> {
  if (downloading) return downloading
  const emit = (patch: Omit<SamDownloadProgress, 'percent'>): void => {
    try {
      onProgress?.({ ...patch, percent: patch.total > 0 ? Math.min(100, Math.round((patch.received / patch.total) * 100)) : 0 })
    } catch {
      // 窗口关了，进度推不出去不影响下载
    }
  }
  // 返回给界面的状态里「正在下载」要是 false：这时 downloading 还没在 finally 里清掉
  const settled = async (): Promise<SamStatus> => ({ ...(await samStatus()), downloading: false })
  downloading = (async (): Promise<SamDownloadResult> => {
    const dir = await modelDir()
    try {
      mkdirSync(dir, { recursive: true })
    } catch (error) {
      mainError('sam', '模型目录建不了', error, { dir })
      return { ok: false, message: `模型目录建不了：${dir}`, status: await settled() }
    }
    const todo = SAM_MODEL_FILES.filter((file) => missingFiles(dir).includes(file.name))
    let doneBytes = SAM_MODEL_BYTES - todo.reduce((sum, file) => sum + file.bytes, 0)
    mainLog('sam', 'info', '开始下载智能抠像模型', { dir, 缺: todo.map((file) => file.name) })
    try {
      for (const file of todo) {
        const dest = join(dir, file.name)
        await downloadToFile(samFileUrls(file), dest, `${SAM_MODEL_NAME} · ${file.name}`, 'sam', (patch) => {
          const received = doneBytes + (patch.received ?? 0)
          // 连接阶段用 downloadToFile 自己的文案（「正在连接 hf-mirror.com…」），下载中按整包进度说
          const connecting = (patch.message ?? '').startsWith('正在连接')
          emit({
            phase: 'download',
            received,
            total: SAM_MODEL_BYTES,
            message: connecting
              ? (patch.message as string)
              : `正在下载智能抠像模型 ${(received / 1048576).toFixed(0)} / ${(SAM_MODEL_BYTES / 1048576).toFixed(0)} MB（${file.name}）`
          })
        })
        emit({ phase: 'verify', received: doneBytes + file.bytes, total: SAM_MODEL_BYTES, message: `正在校验 ${file.name}…` })
        const size = statSync(dest).size
        const sha = await sha256File(dest)
        if (size !== file.bytes || sha !== file.sha256) {
          mainCount('sam.verifyFailed')
          mainError('sam', '下载到的模型文件和清单对不上，已删除', undefined, { file: file.name, size, 期望: file.bytes, sha })
          try {
            unlinkSync(dest)
          } catch {
            // 删不掉下次 missingFiles 也会按大小不对重下
          }
          throw new Error(`${file.name} 下载到的文件和清单对不上（可能是镜像站返回了错误页，或者网络被劫持），已丢弃，请重试`)
        }
        doneBytes += file.bytes
      }
      emit({ phase: 'done', received: SAM_MODEL_BYTES, total: SAM_MODEL_BYTES, message: '智能抠像模型已就绪' })
      mainLog('sam', 'info', '智能抠像模型下载完成', { dir })
      return { ok: true, message: '智能抠像模型已就绪', status: await settled() }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      mainCount('sam.downloadFailed')
      mainError('sam', '智能抠像模型下载失败', error, { dir })
      emit({ phase: 'error', received: doneBytes, total: SAM_MODEL_BYTES, message })
      return { ok: false, message: `下载失败：${message}`, status: await settled() }
    }
  })().finally(() => {
    downloading = null
  })
  return downloading
}

// ── 推理进程 ─────────────────────────────────────────────────────────

type Pending = {
  resolve: (msg: WorkerOut) => void
  onProgress?: (msg: Extract<WorkerOut, { t: 'progress' }>) => void
}

let worker: UtilityProcess | null = null
let workerDir = ''
let nextId = 1
const pending = new Map<number, Pending>()
const trackJobs = new Map<string, number>()
let idleTimer: ReturnType<typeof setTimeout> | null = null

function failAll(message: string): void {
  for (const [id, job] of pending) job.resolve({ t: 'error', id, message })
  pending.clear()
}

function onWorkerMessage(msg: WorkerOut): void {
  if (msg.t === 'log') {
    mainLog('sam', msg.level, msg.message, msg.data)
    return
  }
  if (msg.t === 'ready') {
    lastProvider = msg.provider
    mainLog('sam', 'info', 'SAM 推理进程就绪', { 设备: msg.provider === 'dml' ? '显卡（DirectML）' : 'CPU', 加载毫秒: msg.ms })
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

function ensureWorker(dir: string): UtilityProcess {
  if (idleTimer) {
    clearTimeout(idleTimer)
    idleTimer = null
  }
  if (worker && workerDir === dir) return worker
  if (worker) {
    // 模型目录改了：旧进程收掉重开
    const old = worker
    worker = null
    retireWorker(old)
    failAll('抠像模型目录已更改，请重新运行')
  }
  const data: SamWorkerData = { dir, gpu: true }
  // DirectML 的原生模块退出时可能影响整个宿主，和其他抠像模型一样将生命周期隔离。
  const made = utilityProcess.fork(samEntry, [], { serviceName: 'SAM 2.1' })
  made.on('message', (msg: WorkerOut) => { if (worker === made) onWorkerMessage(msg) })
  made.on('error', (type) => {
    const error = new Error('SAM 进程异常 ' + String(type))
    mainCount('sam.workerError')
    mainError('sam', 'SAM 推理进程出错', error)
    if (worker !== made) return
    worker = null
    failAll(`智能抠像推理进程出错：${error.message}`)
  })
  made.on('exit', (code) => {
    mainLog('sam', code === 0 ? 'info' : 'warn', 'SAM 推理进程退出', { code })
    if (worker !== made) return
    worker = null
    if (pending.size) {
      mainError('sam', 'SAM 推理进程意外退出', undefined, { code, 未完成: pending.size })
      failAll(`智能抠像推理进程意外退出（${code}）`)
    }
  })
  made.postMessage({ t: 'init', config: data })
  worker = made
  workerDir = dir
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
    mainLog('sam', 'info', 'SAM 推理进程闲置 5 分钟，退出（释放显存）')
    retireWorker(old)
  }, IDLE_MS)
}

function runJob(dir: string, job: VideoJob | SegmentJob | TrackJob | ProposeJob, onProgress?: Pending['onProgress']): Promise<WorkerOut> {
  const w = ensureWorker(dir)
  return new Promise((resolve) => {
    pending.set(job.id, { resolve, onProgress })
    try { w.postMessage(job) } catch (e) {
      pending.delete(job.id)
      scheduleIdle()
      resolve({ t: 'error', id: job.id, message: e instanceof Error ? e.message : String(e) })
    }
  })
}

// ── 请求校验 ─────────────────────────────────────────────────────────

const fpsCache = new Map<string, number>()

async function probeFps(path: string): Promise<number> {
  const hit = fpsCache.get(path)
  if (hit) return hit
  let fps = 30
  try {
    const raw = (await runFfprobeJson(path)) as { streams?: Array<{ codec_type?: string; avg_frame_rate?: string; r_frame_rate?: string }> }
    const video = (raw.streams ?? []).find((item) => item.codec_type === 'video')
    for (const rate of [video?.avg_frame_rate, video?.r_frame_rate]) {
      const [num, den] = (rate ?? '').split('/').map(Number)
      const value = num && den ? num / den : num
      if (Number.isFinite(value) && value > 0 && value < 1000) {
        fps = value
        break
      }
    }
  } catch (error) {
    mainLog('sam', 'warn', '探不出素材帧率，按 30 算', { path, detail: error instanceof Error ? error.message : String(error) })
  }
  fpsCache.set(path, fps)
  return fps
}

function finite(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v))

/** 渲染进程给的提示：只收有限数值、夹到 0..1，点数封顶 */
function cleanPrompt(raw: SamPrompt | undefined): SamPrompt {
  const points = (Array.isArray(raw?.points) ? raw.points : [])
    .filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y))
    .slice(0, 64)
    .map((p) => ({ x: clamp01(p.x), y: clamp01(p.y), label: (p.label === 1 ? 1 : 0) as 0 | 1 }))
  const b = raw?.box
  const box =
    Array.isArray(b) && b.length === 4 && b.every((v) => Number.isFinite(v))
      ? ([clamp01(Math.min(b[0], b[2])), clamp01(Math.min(b[1], b[3])), clamp01(Math.max(b[0], b[2])), clamp01(Math.max(b[1], b[3]))] as [number, number, number, number])
      : null
  return { box: box && box[2] - box[0] > 0.002 && box[3] - box[1] > 0.002 ? box : null, points }
}

async function prepare(path: unknown): Promise<{ dir: string; ffmpeg: string; file: string } | { error: string; missingModel?: boolean }> {
  const status = await samStatus()
  if (!status.installed) return { error: '智能抠像模型还没下载（约 190 MB）', missingModel: true }
  if (typeof path !== 'string' || !path) return { error: '素材路径为空' }
  try {
    if (!statSync(path).isFile()) return { error: `不是文件：${path}` }
  } catch {
    return { error: `找不到素材：${path}` }
  }
  const { ffmpeg } = await resolveBinaries()
  if (!ffmpeg) return { error: '没有找到 ffmpeg，智能抠像解不了画面' }
  return { dir: status.dir, ffmpeg, file: path }
}

const videoJobs = new Map<string, number>()

export function cancelSamVideo(jobId: string): void {
  const id = videoJobs.get(jobId)
  if (id !== undefined) worker?.postMessage({ t: 'cancel', id })
}

/** 参数已经过主进程校验。复用手动抠像的常驻 UtilityProcess，不嵌套取得推理队列锁。 */
export async function runSamVideo(
  dir: string,
  jobId: string,
  input: Omit<VideoJob, 'id' | 't'>,
  progress: NonNullable<Pending['onProgress']>
): Promise<Extract<WorkerOut, { t: 'videoDone' }>> {
  const id = nextId++
  if (jobId) videoJobs.set(jobId, id)
  try {
    const msg = await runJob(dir, { ...input, id, t: 'video', prompt: cleanPrompt(input.prompt) }, progress)
    if (msg.t === 'videoDone') return msg
    const error = new Error(msg.t === 'error' ? msg.message : '未生成自定义抠像结果')
    if (msg.t === 'error' && msg.cancelled) error.name = 'AbortError'
    throw error
  } finally {
    if (jobId) videoJobs.delete(jobId)
  }
}

// ── 对外：一帧分割 / 视频跟踪 / 取消 ──────────────────────────────────

export async function samSegment(req: SamSegmentRequest): Promise<SamSegmentResult> {
  const ready = await prepare(req?.path)
  if ('error' in ready) return { ok: false, message: ready.error, missingModel: ready.missingModel }
  const prompt = cleanPrompt(req.prompt)
  if (!prompt.box && !prompt.points.length) return { ok: false, message: '没有提示（框选主体、或者在主体上点一下）' }
  const fps = finite(req.fps, 0) > 0 ? (req.fps as number) : await probeFps(ready.file)
  const job: SegmentJob = {
    t: 'segment',
    id: nextId++,
    ffmpeg: ready.ffmpeg,
    file: ready.file,
    time: Math.max(0, finite(req.time, 0)),
    fps,
    aspect: Math.min(8, Math.max(0.125, finite(req.aspect, 16 / 9))),
    prompt,
    maskLong: Math.round(Math.min(1024, Math.max(128, finite(req.maskLong, 768))))
  }
  const msg = await runJob(ready.dir, job)
  if (msg.t === 'segmented') {
    return { ok: true, w: msg.w, h: msg.h, alpha: msg.alpha, box: msg.box, coverage: msg.coverage, score: msg.score, provider: msg.provider, ms: msg.ms, cached: msg.cached }
  }
  return { ok: false, message: msg.t === 'error' ? msg.message : '智能分割没有返回结果' }
}

/** 自动找物体：一张图 + 一批前景点 → 一个个完整物体的遮罩（色彩分割的候选区域用） */
export async function samPropose(req: SamProposeRequest): Promise<SamProposeResult> {
  const ready = await prepare(req?.path)
  if ('error' in ready) return { ok: false, message: ready.error, missingModel: ready.missingModel }
  const points = (Array.isArray(req.points) ? req.points : [])
    .filter((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]))
    .slice(0, 160)
    .map((p) => [clamp01(p[0]), clamp01(p[1])] as [number, number])
  if (!points.length) return { ok: false, message: '没有给点' }
  const fps = finite(req.fps, 0) > 0 ? (req.fps as number) : await probeFps(ready.file)
  const job: ProposeJob = {
    t: 'propose',
    id: nextId++,
    ffmpeg: ready.ffmpeg,
    file: ready.file,
    time: Math.max(0, finite(req.time, 0)),
    fps,
    w: Math.round(Math.min(1024, Math.max(16, finite(req.w, 480)))),
    h: Math.round(Math.min(1024, Math.max(16, finite(req.h, 270)))),
    points,
    budgetMs: Math.round(Math.min(5000, Math.max(100, finite(req.budgetMs, 1200))))
  }
  const msg = await runJob(ready.dir, job)
  if (msg.t === 'proposed') {
    return { ok: true, w: msg.w, h: msg.h, proposals: msg.proposals, data: msg.data, stats: msg.stats, provider: msg.provider, ms: msg.ms, cached: msg.cached }
  }
  return { ok: false, message: msg.t === 'error' ? msg.message : '找物体没有返回结果' }
}

export async function samTrack(req: SamTrackRequest, onProgress?: (progress: SamTrackProgress) => void): Promise<SamTrackResult> {
  const ready = await prepare(req?.path)
  if ('error' in ready) return { ok: false, message: ready.error, missingModel: ready.missingModel }
  const prompt = cleanPrompt(req.prompt)
  if (!prompt.box && !prompt.points.length) return { ok: false, message: '没有提示（框选主体、或者在主体上点一下）' }
  const jobId = typeof req.jobId === 'string' && req.jobId ? req.jobId.slice(0, 80) : `job-${Date.now()}`
  const fps = finite(req.fps, 0) > 0 ? (req.fps as number) : await probeFps(ready.file)
  const step = req.step === 1 || req.step === 2 ? req.step : fps > 40 ? Math.max(1, Math.round(fps / 30)) : 1
  const startSec = Math.max(0, finite(req.startSec, 0))
  const endSec = Math.max(startSec, finite(req.endSec, startSec))
  const refTime = Math.min(endSec, Math.max(startSec, finite(req.refTime, startSec)))
  const outDir = projectCacheDir('matting')
  const digest = createHash('sha1').update(`${ready.file}|${refTime}|${startSec}|${endSec}|${req.key}`).digest('hex').slice(0, 10)
  const out = join(outDir, `roto-${digest}-${Date.now().toString(36)}${ROTO_EXT}`)
  const job: TrackJob = {
    t: 'track',
    id: nextId++,
    ffmpeg: ready.ffmpeg,
    file: ready.file,
    refTime,
    startSec,
    endSec,
    fps,
    step,
    adaptive: req.quality !== 'precise' && (req.step == null || req.step === 'auto'),
    aspect: Math.min(8, Math.max(0.125, finite(req.aspect, 16 / 9))),
    prompt,
    maskLong: Math.round(Math.min(1024, Math.max(128, finite(req.maskLong, 1024)))),
    out,
    asset: typeof req.assetId === 'string' ? req.assetId : '',
    key: typeof req.key === 'string' ? req.key.slice(0, 200) : '',
    source: ready.file
  }
  mainLog('sam', 'info', '开始 SAM 跟踪', { 素材: ready.file, refTime, startSec, endSec, fps: Number(fps.toFixed(3)), 隔帧: step, out })
  trackJobs.set(jobId, job.id)
  try {
    const msg = await runJob(ready.dir, job, (p) => {
      const message =
        p.phase === 'load'
          ? lastProvider
            ? '正在准备…'
            : '正在加载智能抠像模型（第一次要几秒）…'
          : p.phase === 'write'
            ? '正在写入遮罩…'
            : `${p.phase === 'forward' ? '向后' : '向前'}跟踪中 ${p.done} / ${p.total} 帧${p.lost ? `（${p.lost} 帧主体不在画面里）` : ''}`
      try {
        onProgress?.({ jobId, done: p.done, total: p.total, lost: p.lost, phase: p.phase, message })
      } catch {
        // 窗口关了
      }
    })
    if (msg.t === 'tracked') {
      return { ok: true, path: msg.path, count: msg.count, lost: msg.lost, t0: msg.t0, t1: msg.t1, fps: msg.fps, ms: msg.ms, provider: msg.provider }
    }
    if (msg.t === 'error') {
      if (!msg.cancelled) mainCount('sam.trackFailed')
      return { ok: false, message: msg.message, cancelled: msg.cancelled }
    }
    return { ok: false, message: '智能跟踪没有返回结果' }
  } finally {
    trackJobs.delete(jobId)
    if (existsSync(`${out}.tmp`)) {
      try {
        unlinkSync(`${out}.tmp`)
      } catch {
        // 进程还拿着文件：下次清缓存时一起清掉
      }
    }
  }
}

export function samCancel(jobId: string): boolean {
  const id = trackJobs.get(jobId)
  if (id === undefined || !worker) return false
  worker.postMessage({ t: 'cancel', id })
  mainLog('sam', 'info', '取消 SAM 跟踪', { jobId })
  return true
}

// DirectML 推理中直接销毁进程会打断模型释放和 FFmpeg 的收尾。先等任务取消和 release 完成。
const retiring = new Set<Promise<void>>()
function retireWorker(old: UtilityProcess): void {
  const ids = [...pending.keys()]
  const stopped = new Promise<void>(resolve => {
    const deadline = setTimeout(() => {
      mainLog('sam', 'warn', '释放 SAM 模型超时，收回推理进程')
      old.kill()
      resolve()
    }, 5000)
    old.once('exit', () => { clearTimeout(deadline); resolve() })
    try {
      for (const id of ids) old.postMessage({ t: 'cancel', id })
      old.postMessage({ t: 'dispose' })
    } catch {
      clearTimeout(deadline)
      old.kill()
      resolve()
    }
  })
  retiring.add(stopped)
  void stopped.then(() => retiring.delete(stopped))
}

/** 资源调度器只回收空闲模型，程序退出时取消进行中的任务。 */
export function disposeSam(onlyIdle = false): Promise<void> | undefined {
  if (onlyIdle && pending.size) return
  if (idleTimer) clearTimeout(idleTimer)
  idleTimer = null
  const old = worker
  worker = null
  if (old) retireWorker(old)
  failAll('应用正在退出')
  if (retiring.size) return Promise.all([...retiring]).then(() => undefined)
}
