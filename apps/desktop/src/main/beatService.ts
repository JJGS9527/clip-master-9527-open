/**
 * AI 节拍检测（Beat This!）在主进程这一侧：找模型、解码、缓存、推理线程的生命周期。推理本身在 beat/beatWorker.ts。
 *
 * - 模型随安装包带：resources/mg/models/beat-this/（从官方 PyTorch 权重导出的 ONNX，MIT，来源和校验见同目录 README.txt）；
 * - 解码：ffprobe 看声道数 → ffmpeg 解成 22050 Hz、原声道（超过两声道才先下混成立体声）的 32 位浮点，在这边把各声道平均成单声道。
 *   不用 ffmpeg 的 -ac 1：它的下混矩阵不是简单平均，电平会差 3 dB，而模型的输入是 log1p(1000·梅尔幅度)，电平一变拍点就会挪。
 *   重采样用 soxr（和官方流程的 soxr.resample 同一个库）；ffmpeg 没编进 soxr 时退回它自带的重采样；
 * - 推理线程懒启动、闲置 2 分钟退出；一首接一首排队；同一首同时来两次只算一次；
 * - 结果（拍点、强拍、速度，几 KB 的 json）写进当前工程缓存的「节拍」目录，
 *   按「源文件 + 大小 + 修改时间 + 模型 + 算法版本」缓存，同一首歌不重算。
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { cpus } from 'node:os'
import { basename, join } from 'node:path'
import type { Worker } from 'node:worker_threads'
import { app } from 'electron'
import createBeatWorker from './beat/beatWorker?nodeWorker'
import type { BeatJob, BeatWorkerData, BeatWorkerOut } from './beat/beatProtocol'
import { resolveBinaries } from './ffmpeg'
import { mainCount, mainError, mainLog } from './fileLog'
import { runLogged } from './runLog'
import { projectCacheDir } from './storage'
import { BEAT_MODEL_FILE, BEAT_MODEL_ID, BEAT_MODEL_NAME, type BeatTrackOk, type BeatTrackRequest, type BeatTrackResult } from '../shared/beatTrack'

/** 后处理 / 解码改了就加一：旧缓存作废 */
const ALGO_VERSION = 1
/**
 * 解码采样率，必须和 beat/beatDsp.ts 的 BEAT_SAMPLE_RATE 一样（模型按 22050 Hz 训练）。
 * 这里不从 beatDsp 导入：主进程和推理线程是两个打包入口，共用一个模块会被拆成共享块，
 * 线程启动时要从 asar 里 require 它；各自独立更稳（和深度图线程一样）。
 */
const BEAT_SAMPLE_RATE = 22050
const IDLE_MS = 2 * 60 * 1000
/** 最长分析 15 分钟：再长的「配乐」多半是误选了整张专辑（15 分钟单声道 22050 Hz ≈ 80 MB） */
const MAX_SEC = 15 * 60
const MEMO_MAX = 24

type ModelInfo = { path: string; bytes: number }

function findModel(): ModelInfo | null {
  const parts = ['mg', 'models', 'beat-this', BEAT_MODEL_FILE]
  const candidates = [
    join(app.getAppPath(), 'resources', ...parts),
    join(__dirname, '..', '..', 'resources', ...parts),
    join(process.resourcesPath ?? '', ...parts)
  ]
  for (const path of candidates) {
    try {
      if (existsSync(path)) return { path, bytes: statSync(path).size }
    } catch {
      // 下一个候选
    }
  }
  return null
}

// ── 推理线程 ─────────────────────────────────────────────────────────

let worker: Worker | null = null
let workerModel = ''
let nextId = 1
const pending = new Map<number, (msg: BeatWorkerOut) => void>()
let idleTimer: ReturnType<typeof setTimeout> | null = null

function failAll(message: string): void {
  for (const [id, resolve] of pending) resolve({ t: 'error', id, message })
  pending.clear()
}

function stopWorker(): void {
  const old = worker
  worker = null
  workerModel = ''
  if (!old) return
  old.postMessage({ t: 'dispose' })
  setTimeout(() => void old.terminate(), 3000)
}

function scheduleIdle(): void {
  if (pending.size || !worker) return
  if (idleTimer) clearTimeout(idleTimer)
  idleTimer = setTimeout(() => {
    idleTimer = null
    if (pending.size || !worker) return
    mainLog('beat', 'info', '节拍推理线程闲置，退出')
    stopWorker()
  }, IDLE_MS)
}

function ensureWorker(model: string): Worker {
  if (idleTimer) {
    clearTimeout(idleTimer)
    idleTimer = null
  }
  if (worker && workerModel === model) return worker
  if (worker) stopWorker()
  const data: BeatWorkerData = { model, threads: Math.max(1, Math.min(4, cpus().length - 2)) }
  const made = createBeatWorker({ workerData: data })
  made.on('message', (msg: BeatWorkerOut) => {
    if (msg.t === 'log') {
      mainLog('beat', msg.level, msg.message, msg.data)
      return
    }
    if (msg.t === 'ready') {
      mainLog('beat', 'info', '节拍推理线程就绪', { 加载毫秒: msg.ms, 输入: msg.input, 输出: msg.output })
      return
    }
    const resolve = pending.get(msg.id)
    if (!resolve) return
    pending.delete(msg.id)
    resolve(msg)
    scheduleIdle()
  })
  made.on('error', (error) => {
    mainCount('beat.workerError')
    mainError('beat', '节拍推理线程出错', error)
    if (worker === made) {
      worker = null
      workerModel = ''
    }
    failAll(`节拍推理线程出错：${error.message}`)
  })
  made.on('exit', (code) => {
    if (worker === made) {
      worker = null
      workerModel = ''
    }
    if (pending.size) {
      mainError('beat', '节拍推理线程意外退出', undefined, { code, 未完成: pending.size })
      failAll(`节拍推理线程意外退出（${code}）`)
    }
  })
  worker = made
  workerModel = model
  return made
}

function runJob(model: string, pcm: Float32Array): Promise<BeatWorkerOut> {
  const w = ensureWorker(model)
  const id = nextId++
  return new Promise((resolve) => {
    pending.set(id, resolve)
    const msg: BeatJob = { t: 'beat', id, pcm }
    w.postMessage(msg, [pcm.buffer as ArrayBuffer])
  })
}

// ── 解码 ─────────────────────────────────────────────────────────────

type Decoded = { pcm: Float32Array; channels: number; resampler: string } | { error: string; noAudio?: boolean }

async function probeChannels(ffprobe: string, path: string): Promise<number> {
  const result = await runLogged(
    'beat:probe',
    ffprobe,
    ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=channels', '-of', 'csv=p=0', path],
    { timeoutMs: 30_000, failOnNonZero: false, data: { file: basename(path) } }
  )
  const n = Number.parseInt(result.stdout.trim().split(/[\s,]/)[0] ?? '', 10)
  return Number.isFinite(n) && n > 0 ? n : 0
}

/** ffmpeg 解成 22050 Hz、channels 声道的 f32le，边收边平均成单声道 */
async function decodeWith(ffmpeg: string, path: string, channels: number, soxr: boolean): Promise<Decoded> {
  const ch = Math.min(2, channels)
  const frameBytes = 4 * ch
  let mono = new Float32Array(BEAT_SAMPLE_RATE * 240)
  let count = 0
  let rest: Buffer | null = null
  const push = (chunk: Buffer): void => {
    const buf = rest ? Buffer.concat([rest, chunk]) : chunk
    const usable = buf.length - (buf.length % frameBytes)
    rest = usable < buf.length ? Buffer.from(buf.subarray(usable)) : null
    const frames = usable / frameBytes
    if (!frames) return
    if (count + frames > mono.length) {
      const grown = new Float32Array(Math.max(mono.length * 2, count + frames))
      grown.set(mono.subarray(0, count))
      mono = grown
    }
    // 拷进 4 字节对齐的缓冲区再按 Float32Array 读（流里来的 Buffer 偏移不一定对齐）
    const aligned = new Float32Array(usable / 4)
    new Uint8Array(aligned.buffer).set(buf.subarray(0, usable))
    if (ch === 1) {
      mono.set(aligned, count)
    } else {
      for (let i = 0; i < frames; i += 1) mono[count + i] = (aligned[2 * i] + aligned[2 * i + 1]) / 2
    }
    count += frames
  }
  const args = ['-v', 'error', '-nostdin', '-i', path, '-vn', '-map', '0:a:0', '-t', String(MAX_SEC)]
  if (channels > 2) args.push('-ac', '2')
  if (soxr) args.push('-af', `aresample=${BEAT_SAMPLE_RATE}:resampler=soxr:precision=20`)
  args.push('-ar', String(BEAT_SAMPLE_RATE), '-f', 'f32le', '-')
  const result = await runLogged('beat:pcm', ffmpeg, args, {
    timeoutMs: 180_000,
    slowMs: 20_000,
    captureStdout: false,
    onStdout: push,
    failOnNonZero: false,
    data: { file: basename(path), 声道: channels, 重采样: soxr ? 'soxr' : 'swr' }
  })
  if (result.spawnError) return { error: `ffmpeg 启动失败：${result.spawnError}` }
  if (result.timedOut) return { error: '解码超时（3 分钟）' }
  if (result.code !== 0) return { error: `ffmpeg 解码失败（退出码 ${result.code}）：${result.stderr.slice(-300).trim()}` }
  if (!count) return { error: 'ffmpeg 没有解出音频', noAudio: true }
  return { pcm: mono.slice(0, count), channels, resampler: soxr ? 'soxr' : 'swr' }
}

async function decodeMono(path: string): Promise<Decoded> {
  const { ffmpeg, ffprobe } = await resolveBinaries()
  if (!ffmpeg || !ffprobe) return { error: '没有可用的 ffmpeg / ffprobe' }
  const channels = await probeChannels(ffprobe, path)
  if (!channels) return { error: '这个文件里没有音轨', noAudio: true }
  const first = await decodeWith(ffmpeg, path, channels, true)
  if ('pcm' in first || first.noAudio) return first
  // 用户自己配的 ffmpeg 可能没编进 soxr：退回 ffmpeg 自带的重采样（拍点基本一样，频谱高频略有出入）
  mainLog('beat', 'warn', 'soxr 重采样不可用，退回 ffmpeg 自带的重采样', { file: basename(path), 原因: first.error })
  return decodeWith(ffmpeg, path, channels, false)
}

// ── 一首曲子 ─────────────────────────────────────────────────────────

const memo = new Map<string, BeatTrackOk>()
const inflight = new Map<string, Promise<BeatTrackResult>>()

const r4 = (t: number): number => Math.round(t * 10000) / 10000

function remember(key: string, result: BeatTrackOk): void {
  memo.delete(key)
  memo.set(key, result)
  while (memo.size > MEMO_MAX) memo.delete(memo.keys().next().value as string)
}

export async function beatTrack(request: BeatTrackRequest): Promise<BeatTrackResult> {
  const path = typeof request?.path === 'string' ? request.path : ''
  if (!path || !existsSync(path)) return { ok: false, reason: 'error', message: `找不到音频：${path || '（没给路径）'}` }
  const model = findModel()
  if (!model) {
    mainCount('beat.noModel')
    mainError('beat', '找不到随包的节拍模型', undefined, { 文件: BEAT_MODEL_FILE })
    return {
      ok: false,
      reason: 'nomodel',
      message: `找不到随包的节拍模型（resources/mg/models/beat-this/${BEAT_MODEL_FILE}），重新安装软件可以恢复；这次先用原来的节拍检测`
    }
  }
  const stat = statSync(path)
  const key = createHash('sha1')
    .update(`${path}|${stat.size}|${stat.mtimeMs}|${BEAT_MODEL_ID}:${model.bytes}|v${ALGO_VERSION}`)
    .digest('hex')
    .slice(0, 16)
  const hit = memo.get(key)
  if (hit) {
    mainCount('beat.memo')
    return { ...hit, cached: true, ms: undefined }
  }
  const running = inflight.get(key)
  if (running) return running
  const job = trackOnce(path, key, model).finally(() => inflight.delete(key))
  inflight.set(key, job)
  return job
}

async function trackOnce(path: string, key: string, model: ModelInfo): Promise<BeatTrackResult> {
  const cacheFile = join(projectCacheDir('beat'), `beat-${key}.json`)
  if (existsSync(cacheFile)) {
    try {
      const saved = JSON.parse(readFileSync(cacheFile, 'utf8')) as BeatTrackOk
      if (saved.ok && Array.isArray(saved.beats) && Array.isArray(saved.downbeats)) {
        remember(key, saved)
        mainCount('beat.cached')
        return { ...saved, cached: true, ms: undefined }
      }
    } catch {
      // 缓存坏了就重算
    }
  }
  const started = Date.now()
  try {
    const decoded = await decodeMono(path)
    if (!('pcm' in decoded)) {
      mainCount(decoded.noAudio ? 'beat.noAudio' : 'beat.decodeError')
      return { ok: false, reason: decoded.noAudio ? 'noaudio' : 'error', message: `音频读不出来：${decoded.error}` }
    }
    const decodeMs = Date.now() - started
    const durationSec = decoded.pcm.length / BEAT_SAMPLE_RATE
    const msg = await runJob(model.path, decoded.pcm)
    if (msg.t !== 'done') throw new Error(msg.t === 'error' ? msg.message : '推理线程没有回结果')
    const { grid, timing } = msg
    const result: BeatTrackOk = {
      ok: true,
      beats: grid.beats.map(r4),
      downbeats: grid.downbeats.map(r4),
      bpm: grid.bpm,
      beatsPerBar: grid.beatsPerBar,
      confidence: grid.confidence,
      durationSec: Math.round(durationSec * 1000) / 1000,
      model: BEAT_MODEL_ID,
      raw: grid.raw
    }
    try {
      writeFileSync(cacheFile, JSON.stringify(result), 'utf8')
    } catch (error) {
      mainError('beat', '节拍缓存写不进去（不影响这次结果）', error, { 文件: cacheFile })
    }
    remember(key, result)
    mainCount('beat.ok')
    mainLog('beat', 'info', 'AI 节拍完成', {
      源: basename(path),
      模型: BEAT_MODEL_NAME,
      时长秒: result.durationSec,
      声道: decoded.channels,
      重采样: decoded.resampler,
      BPM: result.bpm,
      每小节拍数: result.beatsPerBar,
      拍点: result.beats.length,
      强拍: result.downbeats.length,
      原始: grid.raw,
      把握: result.confidence,
      解码ms: decodeMs,
      频谱ms: timing.melMs,
      推理ms: timing.netMs,
      分块: timing.chunks,
      后处理ms: timing.postMs,
      ms: Date.now() - started
    })
    return { ...result, ms: Date.now() - started }
  } catch (error) {
    mainCount('beat.error')
    mainError('beat', 'AI 节拍失败', error, { 源: path })
    return { ok: false, reason: 'error', message: `AI 节拍没算成：${error instanceof Error ? error.message : String(error)}` }
  }
}
