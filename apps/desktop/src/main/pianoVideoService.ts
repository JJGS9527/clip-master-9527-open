/**
 * 视频扒谱（钢琴卷帘视频 → MIDI）在主进程这一侧：worker 线程的生命周期、请求校验、素材探测、进度转发。
 * 标定 / 逐帧扫描 / 音轨分析都在 pianoVideo/pianoVideoWorker.ts（worker 线程）里跑。
 *
 * - worker 懒启动、闲置 2 分钟退出。一次只跑一个活。
 * - 不写任何文件：结果（音符、逐帧时间、滚动量）直接回给渲染进程，导出 .mid 走钢琴卷帘现成的保存框。
 */
import { statSync } from 'node:fs'
import type { Worker } from 'node:worker_threads'
import createPianoVideoWorker from './pianoVideo/pianoVideoWorker?nodeWorker'
import type { PvCalibrateJob, PvTranscribeJob, PvWorkerOut } from './pianoVideo/pianoVideoProtocol'
import type { PvProbe } from './pianoVideo/pvCalibrate'
import { resolveBinaries, runFfprobeJson } from './ffmpeg'
import { mainCount, mainError, mainLog } from './fileLog'
import type { FfprobeStream } from './media'
import { quarterTurned } from './proxyMedia'
import type {
  PianoVideoCalibrateRequest,
  PianoVideoCalibrateResult,
  PianoVideoCalibration,
  PianoVideoProgress,
  PianoVideoTranscribeRequest,
  PianoVideoTranscribeResult
} from '../shared/pianoVideo'

const IDLE_MS = 2 * 60 * 1000

// ── worker 线程 ──────────────────────────────────────────────────────

type Pending = {
  resolve: (msg: PvWorkerOut) => void
  onProgress?: (msg: Extract<PvWorkerOut, { t: 'progress' }>) => void
}

let worker: Worker | null = null
let nextId = 1
const pending = new Map<number, Pending>()
const jobIds = new Map<string, { id: number; cancelled: boolean; flag: Int32Array }>()
let idleTimer: ReturnType<typeof setTimeout> | null = null

function failAll(message: string): void {
  for (const [id, job] of pending) job.resolve({ t: 'error', id, message })
  pending.clear()
}

function onWorkerMessage(msg: PvWorkerOut): void {
  if (msg.t === 'log') {
    mainLog('pianovideo', msg.level, msg.message, msg.data)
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

function ensureWorker(): Worker {
  if (idleTimer) {
    clearTimeout(idleTimer)
    idleTimer = null
  }
  if (worker) return worker
  const made = createPianoVideoWorker({})
  made.on('message', onWorkerMessage)
  made.on('error', (error) => {
    if (worker !== made) return
    mainCount('pianovideo.workerError')
    mainError('pianovideo', '视频扒谱线程出错', error)
    worker = null
    failAll(`视频扒谱线程出错：${error.message}`)
  })
  made.on('exit', (code) => {
    // 闲置退出的旧线程可能比新任务启动得晚，不能把新线程的任务判为失败。
    if (worker !== made) return
    worker = null
    if (pending.size) {
      mainError('pianovideo', '视频扒谱线程意外退出', undefined, { code, 未完成: pending.size })
      failAll(`视频扒谱线程意外退出（${code}）`)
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
    mainLog('pianovideo', 'info', '视频扒谱线程闲置，退出')
    old.postMessage({ t: 'dispose' })
    setTimeout(() => void old.terminate(), 3000)
  }, IDLE_MS)
}

function runJob(job: PvCalibrateJob | PvTranscribeJob, onProgress?: Pending['onProgress']): Promise<PvWorkerOut> {
  const w = ensureWorker()
  return new Promise((resolve) => {
    pending.set(job.id, { resolve, onProgress })
    try {
      w.postMessage(job)
    } catch (error) {
      pending.delete(job.id)
      scheduleIdle()
      throw error
    }
  })
}

// ── 素材探测 ─────────────────────────────────────────────────────────

type ProbeStream = FfprobeStream & {
  side_data_list?: Array<{ rotation?: number | string }>
  r_frame_rate?: string
  avg_frame_rate?: string
  nb_frames?: string
  duration?: string
}

async function probeVideo(path: string): Promise<PvProbe | { error: string }> {
  try {
    const raw = (await runFfprobeJson(path)) as { streams?: ProbeStream[]; format?: { duration?: string } }
    const streams = raw.streams ?? []
    const video = streams.find((s) => s.codec_type === 'video')
    if (!video?.width || !video?.height) return { error: '这个文件里没有视频画面' }
    const turned = quarterTurned(video)
    let fps = 0
    for (const rate of [video.avg_frame_rate, video.r_frame_rate]) {
      const [num, den] = String(rate ?? '').split('/').map(Number)
      const value = num && den ? num / den : num
      if (Number.isFinite(value) && value > 0 && value < 1000) {
        fps = value
        break
      }
    }
    if (!fps) fps = 30
    const duration = Number(raw.format?.duration ?? video.duration ?? 0) || 0
    const nb = Number(video.nb_frames ?? 0)
    return {
      width: turned ? video.height : video.width,
      height: turned ? video.width : video.height,
      fps,
      duration,
      frameCount: Number.isFinite(nb) && nb > 0 ? nb : Math.max(1, Math.round(duration * fps)),
      hasAudio: streams.some((s) => s.codec_type === 'audio')
    }
  } catch (error) {
    mainError('pianovideo', '探不出视频信息', error, { path })
    return { error: `读不出视频信息：${error instanceof Error ? error.message : String(error)}` }
  }
}

function checkFile(path: unknown): string | null {
  if (typeof path !== 'string' || !path.trim()) return '没有选视频'
  try {
    if (!statSync(path).isFile()) return '选的不是文件'
  } catch {
    return '视频文件不在了'
  }
  return null
}

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** 渲染进程送回来的标定（用户可能改过）：只认结构，数值夹到画面里 */
function sanitizeCalibration(raw: unknown, probe: PvProbe): PianoVideoCalibration | string {
  const c = raw as Partial<PianoVideoCalibration> | null
  if (!c || typeof c !== 'object') return '缺少标定结果，先标定'
  if (c.width !== probe.width || c.height !== probe.height) return '视频尺寸和标定时不一样（换了文件？），重新标定一次'
  if (!Array.isArray(c.lanes) || !c.lanes.length) return '标定里没有琴键车道，重新标定一次'
  const lanes = c.lanes
    .filter((l) => l && finite(l.midi) && finite(l.cx) && typeof l.black === 'boolean')
    .map((l) => ({ midi: Math.round(l.midi), black: l.black, cx: l.cx }))
    .filter((l) => l.midi >= 0 && l.midi <= 127)
    .sort((a, b) => a.midi - b.midi)
  if (!lanes.length) return '琴键车道都超出了 MIDI 音域（八度移得太多？）'
  const H = probe.height
  const hitY = Math.round(Math.min(H - 2, Math.max(40, finite(c.hitY) ? c.hitY : H / 2)))
  const scanBottom = Math.round(Math.min(hitY, Math.max(30, finite(c.scanBottom) ? c.scanBottom : hitY - 40)))
  const scanTop = Math.round(Math.min(scanBottom - 20, Math.max(0, finite(c.scanTop) ? c.scanTop : 0)))
  if (scanBottom - scanTop < 20) return '采样区太矮，把判定线往下挪一点'
  const ww = finite(c.whiteWidth) && c.whiteWidth > 2 ? c.whiteWidth : probe.width / 52
  const fixedColors = Array.isArray(c.fixedColors) ? c.fixedColors.slice(0, 768).filter(band => {
    if (!Array.isArray(band) || band.length !== 7 || !band.every(Number.isInteger)) return false
    const [y0, y1, x0, x1, r, g, b] = band
    return y0 >= 0 && y0 < y1 && y1 <= H && y1 - y0 <= Math.max(16, Math.ceil(H / 24)) &&
      x0 >= 0 && x0 < x1 && x1 <= probe.width && Math.min(r, g, b) >= 0 && Math.max(r, g, b) <= 255
  }) : undefined
  return {
    calibrationVersion: finite(c.calibrationVersion) ? c.calibrationVersion : undefined,
    fixedColors: fixedColors?.length ? fixedColors : undefined,
    width: probe.width,
    height: probe.height,
    fps: probe.fps,
    duration: probe.duration,
    frameCount: probe.frameCount,
    hasAudio: probe.hasAudio,
    hitY,
    // 键盘仍在原来的位置。用户下移判定线时，不要连带关闭键盘消失检测。
    keyRow: finite(c.keyRow) && Math.round(c.keyRow) >= scanTop && Math.round(c.keyRow) < H ? Math.round(c.keyRow) : undefined,
    scanTop,
    scanBottom,
    whiteWidth: ww,
    whiteHalf: finite(c.whiteHalf) && c.whiteHalf > 1 ? c.whiteHalf : 0.56 * ww,
    blackHalf: finite(c.blackHalf) && c.blackHalf > 1 ? c.blackHalf : 0.39 * ww,
    blackKeys: finite(c.blackKeys) ? Math.round(c.blackKeys) : 0,
    octaveShift: finite(c.octaveShift) ? Math.round(Math.min(3, Math.max(-3, c.octaveShift))) : 0,
    brightness: finite(c.brightness) ? Math.round(Math.min(250, Math.max(20, c.brightness))) : 160,
    saturation: finite(c.saturation) ? Math.round(Math.min(95, Math.max(0, c.saturation))) : 35,
    lanes,
    previewSec: finite(c.previewSec) ? c.previewSec : 0,
    scrollPerFrame: finite(c.scrollPerFrame) && c.scrollPerFrame > 0 ? c.scrollPerFrame : 0,
    warnings: Array.isArray(c.warnings) ? c.warnings.filter((w): w is string => typeof w === 'string').slice(0, 10) : []
  }
}

function jobKey(jobId: unknown): string {
  return typeof jobId === 'string' && jobId ? jobId.slice(0, 80) : `pv-${Date.now()}`
}

/** 在探测文件前登记任务，立即取消和运行中取消都能找到同一份状态。 */
async function runVideoRequest(
  req: { path: string; jobId: string },
  onProgress: ((p: PianoVideoProgress) => void) | undefined,
  create: (id: number, ffmpeg: string, probe: PvProbe) => PvCalibrateJob | PvTranscribeJob | string
): Promise<PvWorkerOut> {
  const id = nextId++
  const bad = checkFile(req?.path)
  if (bad) return { t: 'error', id, message: bad }
  const jobId = jobKey(req.jobId)
  if (jobIds.has(jobId)) return { t: 'error', id, message: '这个任务正在运行' }
  const state = { id, cancelled: false, flag: new Int32Array(new SharedArrayBuffer(4)) }
  const cancelled = { t: 'error', id, message: '已取消', cancelled: true } as const
  jobIds.set(jobId, state)
  try {
    const { ffmpeg } = await resolveBinaries()
    if (state.cancelled) return cancelled
    if (!ffmpeg) return { t: 'error', id, message: '没有可用的 ffmpeg' }
    const probe = await probeVideo(req.path)
    if (state.cancelled) return cancelled
    if ('error' in probe) return { t: 'error', id, message: probe.error }
    const job = create(id, ffmpeg, probe)
    if (typeof job === 'string') return { t: 'error', id, message: job }
    job.cancelFlag = state.flag
    const msg = await runJob(job, (p) => {
      if (state.cancelled) return
      try {
        onProgress?.({ jobId, ...p.progress })
      } catch {
        // 窗口关了
      }
    })
    return state.cancelled ? cancelled : msg
  } finally {
    jobIds.delete(jobId)
  }
}

// ── 对外 ─────────────────────────────────────────────────────────────

export async function pianoVideoCalibrate(
  req: PianoVideoCalibrateRequest,
  onProgress?: (p: PianoVideoProgress) => void
): Promise<PianoVideoCalibrateResult> {
  const msg = await runVideoRequest(req, onProgress, (id, ffmpeg, probe) => {
    mainLog('pianovideo', 'info', '开始标定', { 文件: req.path, 宽: probe.width, 高: probe.height, 帧率: probe.fps, 时长: probe.duration, 音轨: probe.hasAudio })
    return { t: 'calibrate', id, ffmpeg, file: req.path, probe }
  })
  if (msg.t === 'calibrated') {
    mainCount('pianovideo.calibrated')
    return { ok: true, calibration: msg.calibration, ms: msg.ms }
  }
  if (msg.t === 'error') return { ok: false, message: msg.message, cancelled: msg.cancelled }
  return { ok: false, message: '标定线程回了意外的消息' }
}

export async function pianoVideoTranscribe(
  req: PianoVideoTranscribeRequest,
  onProgress?: (p: PianoVideoProgress) => void
): Promise<PianoVideoTranscribeResult> {
  const msg = await runVideoRequest(req, onProgress, (id, ffmpeg, probe) => {
    const calibration = sanitizeCalibration(req.calibration, probe)
    if (typeof calibration === 'string') return calibration
    const useAudio = req.useAudio !== false
    mainLog('pianovideo', 'info', '开始识别', {
      文件: req.path,
      判定线: calibration.hitY,
      采样区: `${calibration.scanTop}..${calibration.scanBottom}`,
      车道: calibration.lanes.length,
      八度: calibration.octaveShift,
      阈值: `${calibration.brightness}/${calibration.saturation}%`,
      用音轨: useAudio
    })
    return { t: 'transcribe', id, ffmpeg, file: req.path, calibration, useAudio }
  })
  if (msg.t === 'transcribed') {
    mainCount('pianovideo.transcribed')
    mainLog('pianovideo', 'info', '识别完成', {
      音符: msg.result.notes.length,
      帧数: msg.result.frameTimes.length,
      配准成功: msg.result.registered,
      速度: msg.result.pxPerSec,
      音轨: msg.result.audio.message,
      毫秒: msg.result.ms
    })
    return msg.result
  }
  if (msg.t === 'error') return { ok: false, message: msg.message, cancelled: msg.cancelled }
  return { ok: false, message: '识别线程回了意外的消息' }
}

export function pianoVideoCancel(jobId: string): boolean {
  if (!jobId) return false
  const state = jobIds.get(jobKey(jobId))
  if (!state) return false
  if (state.cancelled) return true
  state.cancelled = true
  const running = pending.has(state.id)
  Atomics.store(state.flag, 0, 1)
  mainLog('pianovideo', 'info', '取消视频扒谱', { jobId, 阶段: running ? '处理中' : '准备中' })
  return true
}

export function disposePianoVideo(): void {
  if (idleTimer) clearTimeout(idleTimer)
  idleTimer = null
  const old = worker
  worker = null
  for (const state of jobIds.values()) state.cancelled = true
  failAll('应用正在退出')
  if (old) void old.terminate()
}
