/**
 * AI 对口型在主进程这一侧：模型在不在 / 下载、推理线程的生命周期、一次对口型任务的编排。
 *
 * - MuseTalk（内置）：模型第一次用时在「API 配置 → AI 对口型」里下载（约 1 GB），推理在 lipSync/lipSyncWorker.ts（worker 线程，DirectML）。
 *   线程懒启动、闲置 3 分钟退出（四个会话占着两三 GB 显存，不用就还回去）。
 * - LatentSync（外部备用 · 默认）：audio.cpp + GGUF，子进程跑（lipSync/latentSyncRun.ts）。
 * - TBDub（外部备用）：一键配置装的独立 Python 运行环境，分段子进程跑（lipSync/tbdubRun.ts），推理线程按五官点把嘴周贴回。
 * - 两个外部备用都可以在「API 配置 → AI 对口型 → 一键配置外部备用」里装（lipSync/externalSetup.ts）。
 * - 五官点用现有的五官识别（faceMeshService，结果在工程缓存里，美颜算过的同一段直接复用）。
 * - 成片只有画面（声音还是时间线上那条配音），写进工程缓存的「AI 视频」目录，路径由这里定。
 */
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, rmSync, statSync } from 'node:fs'
import { tmpdir, totalmem } from 'node:os'
import { dirname, join } from 'node:path'
import { utilityProcess, type UtilityProcess } from 'electron'
import lipSyncEntry from './lipSync/lipSyncWorker?modulePath'
import type { LipSyncJob, LipSyncWorkerData, LipSyncWorkerOut } from './lipSync/lipSyncProtocol'
import type { LipSyncCompositeJob } from './lipSync/lipSyncProtocol'
import { downloadPackFile, fileComplete } from './lipSync/lipSyncDownload'
import { runLatentSync } from './lipSync/latentSyncRun'
import { lipSyncSetupCancel as setupCancel, lipSyncSetupLast, lipSyncSetupRunning, runLipSyncSetup } from './lipSync/externalSetup'
import { runTbdub } from './lipSync/tbdubRun'
import { buildDriveAudio, encoderArgs, faceCropFromMesh, lipSyncSettings, probeVideoSize, resolveLatentSync, resolveTbdub } from './lipSync/lipSyncPrep'
import { nvidiaOnce } from './engineDownload'
import { faceMeshCancel, faceMeshModelPath, faceMeshTrack } from './faceMeshService'
import { resolveBinaries } from './ffmpeg'
import { mainCount, mainError, mainLog } from './fileLog'
import { asciiMirrorFile, asciiSafeOutDir } from './localRuntime'
import { registerMediaRoot } from './paths'
import { projectCacheDir } from './storage'
import {
  LIPSYNC_MAX_SEC,
  MUSETALK_BYTES,
  MUSETALK_FILES,
  musetalkPackUrls,
  type LipSyncDownloadProgress,
  type LipSyncDownloadResult,
  type LipSyncProgress,
  type LipSyncRequest,
  type LipSyncResult,
  type LipSyncSetupProgress,
  type LipSyncSetupResult,
  type LipSyncSetupTarget,
  type LipSyncStatus
} from '../shared/lipSync'

const CAT = 'lipsync'
const IDLE_MS = 3 * 60 * 1000
let lastProvider: 'dml' | 'cpu' | null = null

export async function lipSyncStatus(): Promise<LipSyncStatus> {
  const s = await lipSyncSettings()
  const missing = MUSETALK_FILES.filter((f) => !fileComplete(s.musetalkDir, f)).map((f) => f.name)
  const latent = await resolveLatentSync(s)
  const tb = resolveTbdub(s)
  const nv = await nvidiaOnce()
  return {
    musetalk: { installed: missing.length === 0, dir: s.musetalkDir, missing, downloading: Boolean(downloading), provider: lastProvider },
    latentsync: { ready: latent.ready, binary: latent.binary, model: latent.model, message: latent.message },
    tbdub: { ready: tb.ready, root: tb.root, message: tb.message },
    setup: { running: lipSyncSetupRunning(), last: lipSyncSetupLast() },
    machine: { nvidia: nv.ok, gpu: nv.name, totalMemGiB: Math.round(totalmem() / 1073741824) }
  }
}

// ── 一键配置外部备用 ──────────────────────────────────────────────────

export async function lipSyncSetup(targets: LipSyncSetupTarget[], onProgress?: (p: LipSyncSetupProgress) => void): Promise<LipSyncSetupResult> {
  const list = (Array.isArray(targets) ? targets : []).filter((t): t is LipSyncSetupTarget => t === 'latentsync' || t === 'tbdub')
  const r = await runLipSyncSetup(list, (p) => onProgress?.(p))
  return { ...r, status: await lipSyncStatus() }
}

export function lipSyncSetupCancel(): boolean {
  return setupCancel()
}

// ── 下载 ─────────────────────────────────────────────────────────────

let downloading: Promise<LipSyncDownloadResult> | null = null
const downloadSignal = { cancelled: false }

export function lipSyncDownloadCancel(): boolean {
  if (!downloading) return false
  downloadSignal.cancelled = true
  return true
}

export function lipSyncDownload(onProgress?: (p: LipSyncDownloadProgress) => void): Promise<LipSyncDownloadResult> {
  if (downloading) return downloading
  downloadSignal.cancelled = false
  const emit = (patch: Omit<LipSyncDownloadProgress, 'percent'>): void => {
    try {
      onProgress?.({ ...patch, percent: patch.total > 0 ? Math.min(100, Math.round((patch.received / patch.total) * 100)) : 0 })
    } catch {
      // 窗口关了
    }
  }
  const settled = async (): Promise<LipSyncStatus> => {
    const st = await lipSyncStatus()
    return { ...st, musetalk: { ...st.musetalk, downloading: false } }
  }
  downloading = (async (): Promise<LipSyncDownloadResult> => {
    const { musetalkDir: dir } = await lipSyncSettings()
    try {
      mkdirSync(dir, { recursive: true })
    } catch (error) {
      mainError(CAT, '模型目录建不了', error, { dir })
      return { ok: false, message: `模型目录建不了：${dir}`, status: await settled() }
    }
    const todo = MUSETALK_FILES.filter((f) => !fileComplete(dir, f))
    let doneBytes = MUSETALK_BYTES - todo.reduce((sum, f) => sum + f.bytes, 0)
    mainLog(CAT, 'info', '开始下载对口型模型', { dir, 缺: todo.map((f) => f.name) })
    try {
      for (const f of todo) {
        await downloadPackFile(
          musetalkPackUrls(),
          dir,
          f,
          (have) => {
            const received = doneBytes + have
            emit({ phase: 'download', received, total: MUSETALK_BYTES, message: `正在下载对口型模型 ${(received / 1048576).toFixed(0)} / ${(MUSETALK_BYTES / 1048576).toFixed(0)} MB（${f.name}）` })
          },
          downloadSignal,
          (message, data) => mainLog(CAT, 'warn', message, data)
        )
        doneBytes += f.bytes
        emit({ phase: 'verify', received: doneBytes, total: MUSETALK_BYTES, message: `${f.name} 校验通过` })
      }
      emit({ phase: 'done', received: MUSETALK_BYTES, total: MUSETALK_BYTES, message: '对口型模型已就绪' })
      mainLog(CAT, 'info', '对口型模型下载完成', { dir })
      return { ok: true, message: '对口型模型已就绪', status: await settled() }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      if (message !== '已取消') {
        mainCount('lipsync.downloadFailed')
        mainError(CAT, '对口型模型下载失败', error, { dir })
      }
      emit({ phase: 'error', received: doneBytes, total: MUSETALK_BYTES, message })
      return { ok: false, message: message === '已取消' ? '已停止下载（下次接着下）' : `下载失败：${message}`, status: await settled() }
    }
  })().finally(() => {
    downloading = null
  })
  return downloading
}

// ── 推理线程 ─────────────────────────────────────────────────────────

type Pending = { resolve: (msg: LipSyncWorkerOut) => void; onProgress?: (msg: Extract<LipSyncWorkerOut, { t: 'progress' }>) => void }

let worker: UtilityProcess | null = null
let workerKey = ''
let nextId = 1
const pending = new Map<number, Pending>()
let idleTimer: ReturnType<typeof setTimeout> | null = null

function failAll(message: string): void {
  for (const [id, job] of pending) job.resolve({ t: 'error', id, message })
  pending.clear()
}

function onWorkerMessage(msg: LipSyncWorkerOut): void {
  if (msg.t === 'log') {
    mainLog(CAT, msg.level, msg.message, msg.data)
    return
  }
  if (msg.t === 'ready') {
    lastProvider = msg.provider
    mainLog(CAT, 'info', '对口型推理线程就绪', { 设备: msg.provider === 'dml' ? '显卡（DirectML）' : 'CPU', 加载毫秒: msg.ms })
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

function ensureWorker(dir: string, deviceId: number, gpu = true): UtilityProcess {
  if (idleTimer) {
    clearTimeout(idleTimer)
    idleTimer = null
  }
  const meshModel = faceMeshModelPath() ?? undefined
  const key = `${dir}|${deviceId}|${meshModel ?? ''}|${gpu}`
  if (worker && workerKey === key) return worker
  if (worker) {
    const old = worker
    worker = null
    old.kill()
  }
  const data: LipSyncWorkerData = { dir, gpu, deviceId, meshModel }
  // DirectML loads native DLLs. Isolate them from the editor and its other
  // ONNX sessions, including when the user switches engines mid-session.
  const made = utilityProcess.fork(lipSyncEntry, [], { serviceName: 'MuseTalk' })
  made.on('message', onWorkerMessage)
  made.on('error', type => mainLog(CAT, 'warn', '口型推理进程错误', { type }))
  made.postMessage({ t: 'init', data })
  made.on('exit', (code) => {
    if (worker !== made) return
    worker = null
    if (pending.size) {
      mainError(CAT, '对口型推理线程意外退出', undefined, { code, 未完成: pending.size })
      failAll(`对口型推理进程意外退出（${code | 0}）`)
    }
  })
  worker = made
  workerKey = key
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
    mainLog(CAT, 'info', '对口型推理线程闲置 3 分钟，退出（释放显存）')
    old.postMessage({ t: 'dispose' })
    setTimeout(() => old.kill(), 3000)
  }, IDLE_MS)
}

/** 硬件自检的深度检测跑完：没有任务在跑就立刻收掉推理线程（不等闲置 3 分钟），把显存还回去 */
export function releaseLipSyncGpu(why: string): void {
  if (pending.size || !worker) return
  if (idleTimer) clearTimeout(idleTimer)
  idleTimer = null
  const old = worker
  worker = null
  mainLog(CAT, 'info', '对口型推理线程退出（释放显存）', { 原因: why })
  old.postMessage({ t: 'dispose' })
  setTimeout(() => old.kill(), 3000)
}

/** 退出前收掉推理线程 */
export function disposeLipSync(): void {
  if (idleTimer) clearTimeout(idleTimer)
  idleTimer = null
  const old = worker
  worker = null
  failAll('应用正在退出')
  for (const c of running.values()) c()
  setupCancel()
  if (old) old.kill()
}

// ── 一次对口型 ───────────────────────────────────────────────────────

/** 正在跑的任务：jobId → 取消 */
const running = new Map<string, () => void>()

const finite = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : d)

import { localInference, modelResult } from './modelResources'

export function lipSyncCancel(jobId: string): boolean {
  if (localInference.cancelKey('lipsync:' + jobId.slice(0,80))) return true
  const cancel = running.get(String(jobId ?? ''))
  if (!cancel) return false
  mainLog(CAT, 'info', '取消对口型', { jobId })
  cancel()
  return true
}

export async function lipSyncRun(req: LipSyncRequest, onProgress?: (p: LipSyncProgress) => void, opts?: { outDir?: string }): Promise<LipSyncResult> {
  return modelResult('lipsync', () => runLipSyncWorker(req, onProgress, opts), req?.jobId, req?.videoPath)
}

async function runLipSyncWorker(req: LipSyncRequest, onProgress?: (p: LipSyncProgress) => void, opts?: { outDir?: string }): Promise<LipSyncResult> {
  const jobId = typeof req?.jobId === 'string' && req.jobId ? req.jobId.slice(0, 80) : `lipsync-${Date.now()}`
  const engine = req?.engine === 'latentsync' ? 'latentsync' : req?.engine === 'tbdub' ? 'tbdub' : 'musetalk'
  const path = typeof req?.videoPath === 'string' ? req.videoPath : ''
  try {
    if (!path || !statSync(path).isFile()) return { ok: false, message: `不是文件：${path}` }
  } catch {
    return { ok: false, message: `找不到素材：${path}` }
  }
  const fps = Math.min(120, Math.max(1, finite(req.fps, 30)))
  const startSec = Math.max(0, finite(req.startSec, 0))
  const durationSec = finite(req.durationSec, 0)
  if (durationSec < 0.2) return { ok: false, message: '这段太短了' }
  if (durationSec > LIPSYNC_MAX_SEC) return { ok: false, message: `一次最多 ${LIPSYNC_MAX_SEC / 60} 分钟，先把片段切短` }
  const parts = (Array.isArray(req.audio) ? req.audio : [])
    .filter((p) => p && typeof p.path === 'string' && existsSync(p.path))
    .slice(0, 16)
    .map((p) => ({ path: p.path, startSec: Math.max(0, finite(p.startSec, 0)), offsetSec: Math.max(0, finite(p.offsetSec, 0)), durationSec: Math.max(0, finite(p.durationSec, 0)) }))
  if (!parts.length) return { ok: false, message: '没有配音：先把配音放到时间线上、和这段画面对齐' }
  const s = await lipSyncSettings()
  const { ffmpeg } = await resolveBinaries()
  if (!ffmpeg) return { ok: false, message: '没有找到 ffmpeg' }
  const latent = engine === 'latentsync' ? await resolveLatentSync(s) : null
  const tb = engine === 'tbdub' ? resolveTbdub(s) : null
  if (engine === 'musetalk') {
    const missing = MUSETALK_FILES.filter((f) => !fileComplete(s.musetalkDir, f))
    if (missing.length) return { ok: false, missingModel: true, message: '对口型模型还没下载（约 1 GB）：在「API 配置 → AI 对口型」里下载' }
  } else if (engine === 'latentsync' && !latent?.ready) {
    return { ok: false, message: `LatentSync 用不了：${latent?.message ?? ''}。在「API 配置 → AI 对口型」里点「一键配置外部备用」，或者填好 audio.cpp 和模型路径` }
  } else if (engine === 'tbdub' && !tb?.ready) {
    return { ok: false, message: `TBDub 用不了：${tb?.message ?? ''}。在「API 配置 → AI 对口型」里点「一键配置外部备用」装 TBDub` }
  }
  if (lipSyncSetupRunning() && engine !== 'musetalk') return { ok: false, message: '外部备用正在一键配置，装完再用' }
  const size = await probeVideoSize(path)
  if (!size) return { ok: false, message: '读不出这个素材的画面尺寸' }

  const emit = (phase: LipSyncProgress['phase'], done: number, total: number, message: string): void => {
    try {
      onProgress?.({ jobId, phase, done, total, message })
    } catch {
      // 窗口关了
    }
  }
  let cancelled = false
  let cancelCurrent: () => void = () => undefined
  running.set(jobId, () => {
    cancelled = true
    cancelCurrent()
  })
  const stamp = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  const work = asciiSafeOutDir(join(tmpdir(), 'kb-lipsync', stamp), `kb-lipsync-${stamp}`)
  const t0 = Date.now()
  mainLog(CAT, 'info', '开始对口型', { 引擎: engine, 素材: path, startSec, durationSec, fps, 尺寸: `${size.W}x${size.H}`, 配音段数: parts.length })
  try {
    // 1. 五官点（同一段素材做过美颜 / 识别过的直接复用缓存）
    emit('face', 0, 0, '正在识别五官…')
    const faceJob = `${jobId}-face`
    cancelCurrent = () => void faceMeshCancel(faceJob)
    const mesh = await faceMeshTrack(
      { jobId: faceJob, path, assetId: String(req.assetId ?? ''), startSec, endSec: startSec + durationSec },
      (p) => emit('face', p.done, p.total, p.message),
      opts?.outDir ? { outDir: opts.outDir } : undefined
    )
    if (!mesh.ok) return { ok: false, message: mesh.cancelled || cancelled ? '已取消' : `五官识别失败：${mesh.message}`, cancelled: mesh.cancelled || cancelled }
    if (cancelled) return { ok: false, message: '已取消', cancelled: true }
    mkdirSync(work, { recursive: true })
    const digest = createHash('sha1').update(`${path}|${startSec}|${durationSec}|${engine}|${stamp}`).digest('hex').slice(0, 10)
    // 硬件自检的深度检测传 outDir：成片和五官点都写进它自己的临时目录，不进工程缓存
    const out = join(opts?.outDir ?? projectCacheDir('aiVideo'), `lipsync-${digest}.mp4`)
    const enc = await encoderArgs()
    emit('audio', 0, 1, '正在准备配音…')

    if (engine === 'musetalk') {
      const pcm = join(work, 'drive.f32')
      await buildDriveAudio(ffmpeg, parts, durationSec, pcm, 'f32')
      if (cancelled) return { ok: false, message: '已取消', cancelled: true }
      const w = ensureWorker(s.musetalkDir, s.deviceId)
      const id = nextId++
      const job: LipSyncJob = {
        t: 'run',
        id,
        ffmpeg,
        video: path,
        startSec,
        durationSec,
        fps,
        W: size.W,
        H: size.H,
        pcmPath: pcm,
        meshPath: mesh.path,
        out,
        encoderArgs: enc,
        region: req.region === 'jaw' || req.region === 'mouth' ? req.region : 'lips',
        texture: req.texture !== false,
        colorMatch: req.colorMatch !== false,
        batch: 4
      }
      cancelCurrent = () => worker?.postMessage({ t: 'cancel', id })
      const renderStart = { at: 0 }
      const execute = (workerProcess: UtilityProcess) => new Promise<LipSyncWorkerOut>((resolve) => {
        pending.set(id, {
          resolve,
          onProgress: (p) => {
            if (p.phase === 'load') emit('load', 0, 0, lastProvider ? '正在准备…' : '正在加载对口型模型（第一次要十几秒）…')
            else if (p.phase === 'audio') emit('audio', 0, 1, '正在分析配音…')
            else if (p.phase === 'encode') emit('encode', p.done, p.total, '正在写成片…')
            else {
              if (!renderStart.at) renderStart.at = Date.now()
              const el = (Date.now() - renderStart.at) / 1000
              const left = p.done > 16 && el > 0 ? Math.round(((p.total - p.done) / p.done) * el) : 0
              emit('render', p.done, p.total, `正在对口型 ${p.done} / ${p.total} 帧${left ? `（还要约 ${left} 秒）` : ''}`)
            }
          }
        })
        workerProcess.postMessage(job)
      })
      let msg = await execute(w)
      if (!cancelled && msg.t === 'error' && msg.message.startsWith('对口型推理进程意外退出')) {
        emit('load', 0, 0, '显卡推理进程异常，改用 CPU 重试…')
        renderStart.at = 0
        msg = await execute(ensureWorker(s.musetalkDir, s.deviceId, false))
      }
      if (msg.t === 'error') {
        if (!msg.cancelled) {
          mainCount('lipsync.failed')
          mainError(CAT, 'MuseTalk 对口型失败', undefined, { message: msg.message, path })
        }
        return { ok: false, message: msg.cancelled ? '已取消' : `对口型失败：${msg.message}`, cancelled: msg.cancelled }
      }
      if (msg.t !== 'done') return { ok: false, message: '对口型没有返回结果' }
      registerMediaRoot(out)
      mainCount('lipsync.musetalk.done')
      return {
        ok: true,
        path: out,
        frames: msg.frames,
        fps,
        ms: Date.now() - t0,
        engine,
        provider: msg.provider === 'none' ? undefined : msg.provider,
        noFace: msg.noFace,
        message: `对口型完成：${msg.frames} 帧，用了 ${Math.round((Date.now() - t0) / 1000)} 秒（${msg.provider === 'dml' ? '显卡' : 'CPU'}）${msg.noFace ? `，${msg.noFace} 帧没找到脸、保持原样` : ''}`
      }
    }

    const wav = join(work, 'drive.wav')
    await buildDriveAudio(ffmpeg, parts, durationSec, wav, 'wav')

    if (engine === 'tbdub') {
      // TBDub（外部备用）：脸部方块分段生成 → 推理线程按五官点只把嘴周贴回原片
      const crop = faceCropFromMesh(mesh.path, size.W, size.H, 2.6)
      if (!crop) return { ok: false, message: '这段画面里没找到人脸' }
      const t = tb as NonNullable<typeof tb>
      const faces = join(work, 'tb', 'faces.mp4')
      const task = runTbdub(
        { ffmpeg, root: t.root, video: path, startSec, durationSec, wav, crop, encoderArgs: enc, work: join(work, 'tb'), out: faces },
        (done, total, message) => emit('render', done, total, message)
      )
      cancelCurrent = task.cancel
      await task.promise
      if (cancelled) return { ok: false, message: '已取消', cancelled: true }
      const w = ensureWorker(s.musetalkDir, s.deviceId)
      const id = nextId++
      const job: LipSyncCompositeJob = {
        t: 'composite',
        id,
        ffmpeg,
        video: path,
        startSec,
        durationSec,
        fps,
        W: size.W,
        H: size.H,
        gen: faces,
        crop,
        meshPath: mesh.path,
        out,
        encoderArgs: enc,
        // TBDub 的结果已经是整块脸，没有单独的生成嘴唇点：「只换嘴唇」按嘴和下巴贴
        region: req.region === 'jaw' ? 'jaw' : 'mouth',
        colorMatch: req.colorMatch !== false
      }
      cancelCurrent = () => worker?.postMessage({ t: 'cancel', id })
      const msg = await new Promise<LipSyncWorkerOut>((resolve) => {
        pending.set(id, {
          resolve,
          onProgress: (p) => emit(p.phase === 'encode' ? 'encode' : 'render', p.done, p.total, p.phase === 'encode' ? '正在写成片…' : `正在把嘴贴回原片 ${p.done} / ${p.total} 帧`)
        })
        w.postMessage(job)
      })
      if (msg.t === 'error') return { ok: false, message: msg.cancelled ? '已取消' : `贴回失败：${msg.message}`, cancelled: msg.cancelled }
      if (msg.t !== 'done') return { ok: false, message: '贴回没有返回结果' }
      registerMediaRoot(out)
      mainCount('lipsync.tbdub.done')
      const minutes = Math.max(1, Math.round((Date.now() - t0) / 60000))
      return {
        ok: true,
        path: out,
        frames: msg.frames,
        fps,
        ms: Date.now() - t0,
        engine,
        provider: 'cuda',
        noFace: msg.noFace,
        message: `TBDub 对口型完成：${msg.frames} 帧，用了 ${minutes} 分钟${msg.noFace ? `，${msg.noFace} 帧没找到脸、保持原样` : ''}`
      }
    }

    // LatentSync（外部备用 · 默认）
    const crop = faceCropFromMesh(mesh.path, size.W, size.H)
    if (!crop) return { ok: false, message: '这段画面里没找到人脸' }
    const ls = latent as NonNullable<typeof latent>
    // audiocpp_cli 读参考视频靠 PATH 上的 ffmpeg：把软件自己的 ffmpeg 目录放到最前面
    const path0 = ls.env.PATH ?? ls.env.Path ?? ''
    const lsPath = [dirname(ffmpeg), path0].filter(Boolean).join(';')
    const lsEnv: NodeJS.ProcessEnv = { ...ls.env, PATH: lsPath, Path: lsPath }
    const task = runLatentSync(
      { ffmpeg, binary: ls.binary, env: lsEnv, model: asciiMirrorFile(ls.model), video: path, startSec, durationSec, fps, wav, crop, encoderArgs: enc, work: join(work, 'ls'), out },
      (done, total, phase) => emit(phase, done, total, phase === 'encode' ? '正在合成成片…' : `LatentSync 生成中 ${done} / ${total} 帧（慢，约为视频时长的几十倍）`)
    )
    cancelCurrent = task.cancel
    await task.promise
    registerMediaRoot(out)
    mainCount('lipsync.latentsync.done')
    const frames = Math.round(durationSec * fps)
    return { ok: true, path: out, frames, fps, ms: Date.now() - t0, engine, provider: 'cuda', noFace: 0, message: `LatentSync 对口型完成：${frames} 帧，用了 ${Math.round((Date.now() - t0) / 60000)} 分钟` }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (cancelled || message === '已取消') return { ok: false, message: '已取消', cancelled: true }
    mainCount('lipsync.failed')
    mainError(CAT, '对口型失败', error, { engine, path })
    return { ok: false, message: `对口型失败：${message}` }
  } finally {
    running.delete(jobId)
    try {
      rmSync(work, { recursive: true, force: true })
    } catch {
      // 临时文件删不掉不影响结果
    }
  }
}
