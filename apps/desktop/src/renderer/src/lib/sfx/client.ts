/**
 * 主线程这一侧：渲染（交给 Worker，带缓存）、试听、画波形、编码 wav。
 *
 * Worker 起不来（极少见）就退回主线程同步渲染 —— 慢一点，但功能不会没。
 */
import { previewLog } from '@kb/preview-engine'
import { encodeWav, presetFingerprint, renderPreset, type SfxRender, type SfxRenderOptions } from './engine'
import type { SfxPreset } from './types'
import SfxRenderWorker from './renderWorker?worker'

type Job = { id: number; resolve: (res: SfxRender) => void; reject: (error: Error) => void; preset: SfxPreset; options: SfxRenderOptions }

/**
 * 两个 Worker + 主线程里的一条队列。
 *
 * 每个 Worker 同时只接一个活，队列留在主线程：这样「点一下试听」可以插队到最前面，
 * 不用排在一屏缩略图后面干等（Worker 的消息是先进先出的，发过去就插不了队了）。
 */
const POOL_SIZE = 2
type Slot = { worker: Worker; job: Job | null }
let pool: Slot[] | null = null
let poolBroken = false
let seq = 0
const queue: Job[] = []

function runOnMain(job: Job): void {
  window.setTimeout(() => {
    try {
      job.resolve(renderPreset(job.preset, job.options))
    } catch (error) {
      job.reject(error instanceof Error ? error : new Error(String(error)))
    }
  }, 0)
}

function breakPool(reason: unknown): void {
  // Worker 挂了：之后全部改走主线程，正在跑的和排队的都不丢
  previewLog.error('ui:sfx', '音效渲染 Worker 出错，改用主线程渲染', reason)
  poolBroken = true
  const inflight = (pool ?? []).map((slot) => slot.job).filter((job): job is Job => job !== null)
  pool?.forEach((slot) => slot.worker.terminate())
  pool = null
    ;[...inflight, ...queue.splice(0)].forEach(runOnMain)
}

function slots(): Slot[] | null {
  if (poolBroken) return null
  if (pool) return pool
  try {
    pool = Array.from({ length: POOL_SIZE }, () => {
      const slot: Slot = { worker: new SfxRenderWorker(), job: null }
      slot.worker.onmessage = (event: MessageEvent<{ id: number; ok: boolean; res?: SfxRender; message?: string }>) => {
        const job = slot.job
        slot.job = null
        if (job && job.id === event.data.id) {
          if (event.data.ok && event.data.res) job.resolve(event.data.res)
          else job.reject(new Error(event.data.message || '音效渲染失败'))
        }
        pump()
      }
      slot.worker.onerror = (event) => breakPool(event.message)
      return slot
    })
    return pool
  } catch (error) {
    breakPool(error)
    return null
  }
}

function pump(): void {
  const list = slots()
  if (!list) {
    queue.splice(0).forEach(runOnMain)
    return
  }
  for (const slot of list) {
    if (slot.job || !queue.length) continue
    const job = queue.shift()!
    slot.job = job
    slot.worker.postMessage({ id: job.id, preset: job.preset, options: job.options })
  }
}

/**
 * LRU 缓存：同一条音效 + 同一组选项只渲一次（试听、落轨共用）。
 * 一条 5 秒立体声约 1.9MB，所以只留最近 40 条；缩略图另有一份只存波形包络的小缓存。
 */
const CACHE_MAX = 40
const cache = new Map<string, Promise<SfxRender>>()

export function sfxCacheKey(preset: SfxPreset, options: SfxRenderOptions = {}): string {
  return `${presetFingerprint(preset, options)}|${(options.volume ?? 1).toFixed(3)}`
}

/**
 * 渲染一条音效（带缓存）。`priority` = 插到队列最前（试听、落轨用；缩略图不用）。
 */
export function renderSfx(preset: SfxPreset, options: SfxRenderOptions = {}, priority = false): Promise<SfxRender> {
  const key = sfxCacheKey(preset, options)
  const hit = cache.get(key)
  if (hit) {
    cache.delete(key)
    cache.set(key, hit)
    return hit
  }
  const task = new Promise<SfxRender>((resolve, reject) => {
    const job: Job = { id: ++seq, resolve, reject, preset, options }
    if (priority) queue.unshift(job)
    else queue.push(job)
    pump()
  })
  cache.set(key, task)
  // 失败的不留在缓存里（下次还能重试）
  task.catch(() => cache.delete(key))
  while (cache.size > CACHE_MAX) {
    const oldest = cache.keys().next().value
    if (oldest === undefined) break
    cache.delete(oldest)
  }
  return task
}

// ── 缩略图用的波形包络 ──────────────────────────────────────────────────

export type SfxPeaks = { min: Float32Array; max: Float32Array; duration: number }

const PEAK_COLUMNS = 256
const PEAKS_MAX = 1200
const peaksCache = new Map<string, Promise<SfxPeaks>>()

export function peaksOf(l: Float32Array, r: Float32Array, columns = PEAK_COLUMNS): Omit<SfxPeaks, 'duration'> {
  const min = new Float32Array(columns)
  const max = new Float32Array(columns)
  const frames = l.length
  for (let x = 0; x < columns; x += 1) {
    const from = Math.floor((x * frames) / columns)
    const to = Math.min(frames, Math.max(from + 1, Math.floor(((x + 1) * frames) / columns)))
    let lo = 0
    let hi = 0
    for (let i = from; i < to; i += 1) {
      const a = l[i]
      const b = r[i]
      if (a < lo) lo = a
      if (a > hi) hi = a
      if (b < lo) lo = b
      if (b > hi) hi = b
    }
    min[x] = lo
    max[x] = hi
  }
  return { min, max }
}

/** 缩略图：渲一遍取包络（不占着整段音频的内存），滚回来直接用缓存 */
export function sfxPeaks(preset: SfxPreset, options: SfxRenderOptions = {}): Promise<SfxPeaks> {
  const key = sfxCacheKey(preset, options)
  const hit = peaksCache.get(key)
  if (hit) return hit
  const task = renderSfx(preset, options).then((res) => ({ ...peaksOf(res.l, res.r), duration: res.duration }))
  peaksCache.set(key, task)
  task.catch(() => peaksCache.delete(key))
  while (peaksCache.size > PEAKS_MAX) {
    const oldest = peaksCache.keys().next().value
    if (oldest === undefined) break
    peaksCache.delete(oldest)
  }
  return task
}

export function drawPeaks(canvas: HTMLCanvasElement, peaks: Pick<SfxPeaks, 'min' | 'max'>, color = '#3b82f6'): void {
  const g = canvas.getContext('2d')
  if (!g) return
  const { width, height } = canvas
  g.fillStyle = '#14161a'
  g.fillRect(0, 0, width, height)
  const cols = peaks.min.length
  if (!cols) return
  const mid = height / 2
  const scale = height * 0.46
  g.fillStyle = 'rgba(59, 130, 246, 0.22)'
  g.fillRect(0, mid, width, 1)
  g.fillStyle = color
  for (let x = 0; x < width; x += 1) {
    const a = Math.floor((x * cols) / width)
    const b = Math.max(a + 1, Math.floor(((x + 1) * cols) / width))
    let lo = 0
    let hi = 0
    for (let k = a; k < b && k < cols; k += 1) {
      if (peaks.min[k] < lo) lo = peaks.min[k]
      if (peaks.max[k] > hi) hi = peaks.max[k]
    }
    const top = mid - hi * scale
    g.fillRect(x, top, 1, Math.max(1, mid - lo * scale - top))
  }
}

// ── 试听 ────────────────────────────────────────────────────────────────

let ctx: AudioContext | null = null
let current: { src: AudioBufferSourceNode; gain: GainNode } | null = null

export function sfxAudioContext(): AudioContext {
  if (!ctx || ctx.state === 'closed') ctx = new AudioContext({ latencyHint: 'interactive' })
  return ctx
}

export async function unlockAudio(): Promise<void> {
  const context = sfxAudioContext()
  if (context.state === 'suspended') {
    try {
      await context.resume()
    } catch (error) {
      previewLog.error('ui:sfx', 'AudioContext 解锁失败，试听不会有声音', error)
    }
  }
}

export function toAudioBuffer(res: SfxRender, context: BaseAudioContext = sfxAudioContext()): AudioBuffer {
  const buffer = context.createBuffer(2, Math.max(1, res.l.length), res.sampleRate)
  buffer.copyToChannel(new Float32Array(res.l), 0)
  buffer.copyToChannel(new Float32Array(res.r), 1)
  return buffer
}

/** 播放一段渲染结果（同时只响一条：连点试听时上一条立刻淡出，不会叠成一团） */
export function playRender(res: SfxRender, volume = 1): number {
  const context = sfxAudioContext()
  stopPreview()
  const src = context.createBufferSource()
  src.buffer = toAudioBuffer(res, context)
  const gain = context.createGain()
  gain.gain.value = Math.max(0, Math.min(1.5, volume))
  src.connect(gain)
  gain.connect(context.destination)
  src.start(context.currentTime + 0.005)
  current = { src, gain }
  src.onended = () => {
    if (current?.src === src) current = null
  }
  return res.duration
}

export function playAudioBuffer(buffer: AudioBuffer, volume = 1): number {
  const context = sfxAudioContext()
  stopPreview()
  const src = context.createBufferSource()
  src.buffer = buffer
  const gain = context.createGain()
  gain.gain.value = Math.max(0, Math.min(1.5, volume))
  src.connect(gain)
  gain.connect(context.destination)
  src.start(context.currentTime + 0.005)
  current = { src, gain }
  return buffer.duration
}

export function stopPreview(): void {
  if (!current || !ctx) return
  const { src, gain } = current
  current = null
  try {
    gain.gain.setTargetAtTime(0, ctx.currentTime, 0.015)
    src.stop(ctx.currentTime + 0.08)
  } catch {
    // 已经停了
  }
}

// ── 波形 ────────────────────────────────────────────────────────────────

/** 逐列取 min/max 包络画波形（两声道合在一起） */
export function drawWaveform(canvas: HTMLCanvasElement, l: Float32Array, r: Float32Array, color?: string): void {
  drawPeaks(canvas, peaksOf(l, r, Math.max(1, canvas.width)), color)
}

/** 编码成 wav；gain 在编码时乘（这样试听和落轨可以共用同一份渲染缓存） */
export function renderToWav(res: SfxRender, gain = 1): Uint8Array {
  return encodeWav(res.l, res.r, res.sampleRate, gain)
}

/** AudioBuffer 版的波形（文件型音效：AI 生成的、SoundFont 渲出来的） */
export function drawBufferWaveform(canvas: HTMLCanvasElement, buffer: AudioBuffer, color?: string): void {
  const l = buffer.getChannelData(0)
  const r = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : l
  drawWaveform(canvas, l, r, color)
}

/**
 * 解码一个音频文件（缩略图 / 试听用），按路径缓存。
 * 面板每次筛选、改窗宽都会重挂缩略图，不缓存就要反复 fetch + 解码。
 */
const fileCache = new Map<string, Promise<AudioBuffer | null>>()

export function decodeAudioFile(path: string): Promise<AudioBuffer | null> {
  const hit = fileCache.get(path)
  if (hit) return hit
  const task = (async (): Promise<AudioBuffer | null> => {
    try {
      const response = await fetch(window.desktop.toMediaUrl(path))
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      return await sfxAudioContext().decodeAudioData(await response.arrayBuffer())
    } catch (error) {
      // 最常见的原因是文件被清理掉了（缓存被清、用户手动删过）
      previewLog.error('ui:sfx', '音效文件解码失败，缩略图和试听都会是空的', error, { path })
      fileCache.delete(path)
      return null
    }
  })()
  fileCache.set(path, task)
  return task
}
