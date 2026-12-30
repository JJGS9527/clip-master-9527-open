/**
 * SAM 2.1 独立推理进程。
 *
 * 为什么不在主线程跑：onnxruntime-node 的 session.run 是同步的原生调用（JS 侧只是包了一层
 * setImmediate），一帧四个图加起来一两百毫秒，跟几百帧就是整个主进程卡住几分钟 ——
 * 窗口拖不动、IPC 全堵。由独立进程运行，主进程只转发消息。
 *
 * ffmpeg 路径、模型目录、输出文件都由主进程传进来，
 * 日志也发回主进程记。
 *
 * 消息：segment（一帧 + 提示 → 遮罩，同一帧的图像特征缓存着，改提示只跑解码器）、
 * propose（一帧 + 一批点 → 画面里一个个完整物体的遮罩，色彩分割的候选区域用）、
 * track（参考帧往后、往前传播，逐帧遮罩写成 .kbroto）、cancel。
 */
import { mkdirSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { parentPort, workerData } from 'node:worker_threads'
import {
  SamEngine,
  SamMemory,
  guideFromRgb,
  maskFromLogits,
  maskSizeFor,
  promptArrays,
  rgbToPixelValues,
  type MaskOut,
  type VisionFeats
} from './samCore'
import { openFrames, type FrameStream, type RawFrame } from './samFrames'
import { frameChange, motionSample, segmentVideo } from './samVideo'
import { proposeObjects } from './samPropose'
import type { ProposeJob, VideoJob, SamWorkerData, SegmentJob, TrackJob, WorkerIn, WorkerOut } from './samProtocol'
import { buildRotoFile, encodeRotoFrame, type RotoBox } from '../../../../../packages/preview-engine/src/rotoCodec'

const port = parentPort
// Electron 正式运行使用独立进程，Node 离线验证仍可通过 worker_threads 使用相同入口。
const ipc = port ? undefined : process.parentPort
let config = workerData as SamWorkerData
const SIZE = 1024

function send(msg: WorkerOut, transfer?: ArrayBuffer[]): void {
  if (ipc) ipc.postMessage(msg)
  else port?.postMessage(msg, transfer ?? [])
}

function log(level: 'info' | 'warn' | 'debug', message: string, data?: Record<string, unknown>): void {
  send({ t: 'log', level, message, data })
}

class Cancelled extends Error {
  constructor() {
    super('已取消')
  }
}

let enginePromise: Promise<SamEngine> | null = null

function engine(): Promise<SamEngine> {
  if (!enginePromise) {
    const startedAt = Date.now()
    enginePromise = (async () => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const ort = require('onnxruntime-node') as typeof import('onnxruntime-node')
      const made = await SamEngine.create(ort, config.dir, { gpu: config.gpu, deviceId: config.deviceId, log: (level, message, data) => log(level, message, data) })
      send({ t: 'ready', provider: made.provider, ms: Date.now() - startedAt })
      return made
    })()
    // 加载失败不缓存：下次再试（可能是用户刚下完模型 / 换了显卡驱动）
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

// ── 单帧分割（编辑提示时实时出遮罩） ─────────────────────────────────

/** 最近一次编码过的帧：改提示（加一笔、挪框）只跑解码器，几十毫秒 */
let featCache: { key: string; v: VisionFeats; rgb: Uint8Array; guides: Map<string, Float32Array> } | null = null

async function readOneFrame(ffmpeg: string, file: string, time: number, fps: number): Promise<RawFrame> {
  const reader = openFrames({ ffmpeg, file, fromSec: time, maxFrames: 3, size: SIZE, fps })
  try {
    const half = 0.5 / Math.max(1, fps)
    let fallback: RawFrame | null = null
    for (; ;) {
      const frame = await reader.next()
      if (!frame) break
      fallback = frame
      // 精确 seek 可能先给一帧更早的（覆盖 seek 时刻的那帧），要的是预览上显示的那一帧
      if (frame.time >= time - half - 1e-4) return frame
    }
    if (fallback) return fallback
    throw new Error('这个时间点解不出画面（素材损坏，或者时间超出了素材长度）')
  } finally {
    reader.close()
  }
}

/** 这一帧的图像特征：和上一次是同一帧就直接用（只跑解码器），否则解帧 + 编码一遍 */
function featureKey(file: string, time: number): string {
  const s = statSync(file)
  return file + '|' + s.size + '|' + s.mtimeMs + '|' + time.toFixed(5)
}

async function featuresOf(sam: SamEngine, job: SegmentJob | ProposeJob): Promise<{ cache: NonNullable<typeof featCache>; cached: boolean }> {
  const key = featureKey(job.file, job.time)
  if (featCache && featCache.key === key) return { cache: featCache, cached: true }
  const frame = await readOneFrame(job.ffmpeg, job.file, job.time, job.fps)
  const v = await sam.encode(rgbToPixelValues(frame.rgb, SIZE, sam.c.image_mean, sam.c.image_std))
  featCache = { key, v, rgb: frame.rgb, guides: new Map() }
  return { cache: featCache, cached: false }
}

async function segment(job: SegmentJob): Promise<void> {
  const startedAt = Date.now()
  const sam = await engine()
  const { cache, cached } = await featuresOf(sam, job)
  const { w, h } = maskSizeFor(job.aspect, job.maskLong)
  let guide = cache.guides.get(`${w}x${h}`)
  if (!guide) {
    guide = guideFromRgb(cache.rgb, SIZE, w, h)
    if (cache.guides.size >= 3) cache.guides.clear()
    cache.guides.set(`${w}x${h}`, guide)
  }
  const d = await sam.decode(cache.v, cache.v.feats2NoMem, promptArrays(job.prompt, SIZE))
  const mask = maskFromLogits(d.lowRes, 256, w, h, guide)
  send(
    {
      t: 'segmented',
      id: job.id,
      w,
      h,
      alpha: mask.alpha,
      box: mask.box,
      coverage: mask.coverage,
      score: d.score,
      provider: sam.provider,
      ms: Date.now() - startedAt,
      cached
    },
    [mask.alpha.buffer as ArrayBuffer]
  )
}

// ── 自动找物体（色彩分割的候选区域） ─────────────────────────────────

async function propose(job: ProposeJob): Promise<void> {
  const startedAt = Date.now()
  const sam = await engine()
  // 拿住这一帧的特征：中途有别的分割请求换了缓存也不影响这边
  const { cache, cached } = await featuresOf(sam, job)
  const { proposals, stats } = await proposeObjects(sam, cache.v, { w: job.w, h: job.h, points: job.points, budgetMs: job.budgetMs })
  const total = proposals.reduce((n, p) => n + p.m.length, 0)
  const data = new Uint8Array(total)
  let offset = 0
  const items = proposals.map((p) => {
    data.set(p.m, offset)
    const item = { ox: p.ox, oy: p.oy, cw: p.cw, ch: p.ch, offset, area: p.area, iou: p.iou, stability: p.stability, score: p.score, point: p.point }
    offset += p.m.length
    return item
  })
  send(
    { t: 'proposed', id: job.id, w: job.w, h: job.h, proposals: items, data, stats, provider: sam.provider, ms: Date.now() - startedAt, cached },
    [data.buffer as ArrayBuffer]
  )
}

// ── 视频传播 ─────────────────────────────────────────────────────────

type Slot = { time: number; bytes: Uint8Array; box: RotoBox | null; score: number }

async function track(job: TrackJob): Promise<void> {
  const startedAt = Date.now()
  send({ t: 'progress', id: job.id, done: 0, total: 0, lost: 0, phase: 'load' })
  const sam = await engine()
  check(job.id)
  const fps = Math.max(1, job.fps)
  const step = Math.max(1, Math.round(job.step))
  const half = 0.5 / fps
  const startIdx = Math.max(0, Math.round(job.startSec * fps))
  const endIdx = Math.max(startIdx, Math.round(job.endSec * fps))
  const refIdx = Math.min(endIdx, Math.max(startIdx, Math.round(job.refTime * fps)))
  const forward = Math.floor((endIdx - refIdx) / step)
  const backward = Math.floor((refIdx - startIdx) / step)
  const total = backward + forward + 1
  const refPos = backward
  if (total > 30 * 60 * 30) throw new Error('要跟的范围太长（超过 30 分钟），先把效果片段裁短')
  const { w, h } = maskSizeFor(job.aspect, job.maskLong)
  const slots: Array<Slot | null> = new Array(total).fill(null)
  let done = 0
  let lost = 0
  let lastSent = 0
  const progress = (phase: 'forward' | 'backward' | 'write', force = false): void => {
    const now = Date.now()
    if (!force && now - lastSent < 120) return
    lastSent = now
    send({ t: 'progress', id: job.id, done, total, lost, phase })
  }
  const store = (index: number, time: number, mask: MaskOut, score: number): void => {
    const present = score > 0 && mask.box !== null
    if (!present) lost += 1
    slots[index] = { time, bytes: encodeRotoFrame(mask.alpha), box: present ? mask.box : null, score }
    done += 1
  }
  const px = new Float32Array(3 * SIZE * SIZE)
  const encode = (frame: RawFrame): Promise<VisionFeats> => sam.encode(rgbToPixelValues(frame.rgb, SIZE, sam.c.image_mean, sam.c.image_std, px))
  const post = (frame: RawFrame, lowRes: Float32Array): MaskOut => maskFromLogits(lowRes, 256, w, h, guideFromRgb(frame.rgb, SIZE, w, h))

  let reader: FrameStream | null = null
  try {
    // 正向：参考帧（提示帧）→ 结尾
    reader = openFrames({ ffmpeg: job.ffmpeg, file: job.file, fromSec: refIdx / fps, maxFrames: forward * step + 4, size: SIZE, fps })
    let seedFrame: RawFrame | null = null
    for (; ;) {
      const frame = await reader.next()
      if (!frame) break
      if (frame.time >= refIdx / fps - half - 1e-4) {
        seedFrame = frame
        break
      }
    }
    if (!seedFrame) throw new Error('参考帧解不出画面（素材损坏，或者时间超出了素材长度）')
    const tRef = seedFrame.time
    const v0 = featCache?.key === featureKey(job.file, tRef) ? featCache.v : await encode(seedFrame)
    const d0 = await sam.decode(v0, v0.feats2NoMem, promptArrays(job.prompt, SIZE))
    if (d0.score <= 0) throw new Error('参考帧上没认出主体：在主体上点一下 / 画一笔前景，或者框选得紧一点')
    const cond = await sam.encodeMemory(v0, d0, true)
    store(refPos, tRef, post(seedFrame, d0.lowRes), d0.score)
    const mem = new SamMemory(sam, cond, refPos, total)
    progress('forward', true)
    /** 帧的素材时间 → 分析序列下标（不在分析网格上 = -1） */
    const indexOf = (time: number): number => {
      const k = Math.round((time - tRef) * fps)
      if (k % step !== 0) return -1
      const i = refPos + k / step
      return i >= 0 && i < total ? i : -1
    }
    // 正、倒向各自保留最后一个真实分析帧，中间帧用原图修边。转场、快速运动、
    // 遮挡或跟丢时立刻恢复密集分析。显式指定 step 的调用按调用者请求的网格逐帧推理。
    const maxGap = job.adaptive ? Math.min(10, Math.max(1, Math.round(fps / step * 0.30))) : 1
    const seed = { index: refPos, low: d0.lowRes, score: d0.score, sample: motionSample(seedFrame.rgb, SIZE, SIZE) }
    let anchor = seed
    let memoryIndex = refPos
    let inferred = 1
    const pending: Array<{ frame: RawFrame; index: number }> = []
    const mixed = new Float32Array(256 * 256)
    const analyze = async (frame: RawFrame, index: number, dir: 1 | -1, force = false): Promise<void> => {
      check(job.id)
      const sample = motionSample(frame.rgb, SIZE, SIZE)
      const change = frameChange(anchor.sample, sample)
      if (!force && anchor.score > 0 && Math.abs(index - anchor.index) < maxGap &&
        !change.move && index !== 0 && index !== total - 1) {
        pending.push({ frame, index })
        return
      }
      if (change.cut && pending.length) await flush(dir)
      const v = await encode(frame)
      check(job.id)
      memoryIndex += dir
      const d = await mem.track(memoryIndex, dir, v)
      mem.prune(memoryIndex, true)
      inferred++
      if (pending.length && d.score <= 0) {
        // 目标消失时不要把空蒙版混入之前的画面。
        for (const mid of pending) {
          check(job.id)
          store(mid.index, mid.frame.time, post(mid.frame, anchor.low), anchor.score)
        }
      } else {
        for (const mid of pending) {
          check(job.id)
          const t = (mid.index - anchor.index) / (index - anchor.index)
          for (let k = 0; k < mixed.length; k++) mixed[k] = anchor.low[k] + t * (d.lowRes[k] - anchor.low[k])
          store(mid.index, mid.frame.time, post(mid.frame, mixed), anchor.score + t * (d.score - anchor.score))
        }
      }
      pending.length = 0
      store(index, frame.time, post(frame, d.lowRes), d.score)
      anchor = { index, low: d.lowRes, score: d.score, sample }
    }
    const flush = async (dir: 1 | -1): Promise<void> => {
      const tail = pending.pop()
      if (tail) await analyze(tail.frame, tail.index, dir, true)
    }
    let last = refPos
    while (last < total - 1) {
      check(job.id)
      const frame = await reader.next()
      if (!frame) break
      const i = indexOf(frame.time)
      if (i <= last) continue
      await analyze(frame, i, 1)
      last = i
      progress('forward')
    }
    await flush(1)
    reader.close()
    reader = null
    anchor = seed
    memoryIndex = refPos

    // 倒向：参考帧前一帧 → 开头。分段正着解、段内倒着跑（ffmpeg 不会倒着解，整段倒放滤镜要把所有帧攒在内存里）
    const CHUNK = 32
    let hi = refPos - 1
    while (hi >= 0) {
      check(job.id)
      const lo = Math.max(0, hi - CHUNK + 1)
      const fromIdx = refIdx + (lo - refPos) * step
      const toIdx = refIdx + (hi - refPos) * step
      const chunk = new Map<number, RawFrame>()
      reader = openFrames({ ffmpeg: job.ffmpeg, file: job.file, fromSec: fromIdx / fps, maxFrames: toIdx - fromIdx + 4, size: SIZE, fps })
      for (; ;) {
        check(job.id)
        const frame = await reader.next()
        if (!frame) break
        if (frame.time > toIdx / fps + half) break
        const i = indexOf(frame.time)
        if (i >= lo && i <= hi && !chunk.has(i)) chunk.set(i, frame)
      }
      reader.close()
      reader = null
      for (let i = hi; i >= lo; i -= 1) {
        check(job.id)
        const frame = chunk.get(i)
        if (!frame) continue
        chunk.delete(i)
        await analyze(frame, i, -1)
        progress('backward')
      }
      hi = lo - 1
    }

    await flush(-1)
    // 写文件：只收真解出来的帧（可变帧率 / 坏帧留的空洞由引擎按最近一帧兜）
    check(job.id)
    progress('write', true)
    const kept = slots.filter((slot): slot is Slot => slot !== null).sort((a, b) => a.time - b.time)
    if (!kept.length) throw new Error('一帧都没跟出来')
    const refAt = kept.findIndex((slot) => slot.time === tRef)
    const file = buildRotoFile(
      {
        v: 1,
        w,
        h,
        count: kept.length,
        times: kept.map((slot) => Number(slot.time.toFixed(5))),
        boxes: kept.map((slot) => (slot.box ? (slot.box.map((v) => Number(v.toFixed(4))) as RotoBox) : null)),
        scores: kept.map((slot) => Number(slot.score.toFixed(2))),
        ref: Math.max(0, refAt),
        fps: fps / step,
        asset: job.asset,
        source: job.source,
        key: job.key,
        meta: { provider: sam.provider, ms: Date.now() - startedAt, step, inferred, adaptive: job.adaptive === true }
      },
      kept.map((slot) => slot.bytes)
    )
    mkdirSync(dirname(job.out), { recursive: true })
    const tmp = `${job.out}.tmp`
    writeFileSync(tmp, file)
    renameSync(tmp, job.out)
    log('info', 'SAM 跟踪完成', {
      帧数: kept.length,
      推理帧: inferred,
      主体不在的帧: lost,
      每帧毫秒: Math.round((Date.now() - startedAt) / Math.max(1, kept.length)),
      文件KB: Math.round(file.length / 1024),
      provider: sam.provider
    })
    send({
      t: 'tracked',
      id: job.id,
      path: job.out,
      count: kept.length,
      lost,
      t0: kept[0].time,
      t1: kept[kept.length - 1].time,
      fps: fps / step,
      ms: Date.now() - startedAt,
      provider: sam.provider
    })
  } finally {
    reader?.close()
    try {
      unlinkSync(`${job.out}.tmp`)
    } catch {
      // 没有临时文件（正常结束已经改名了）
    }
  }
}

// ── 消息循环 ─────────────────────────────────────────────────────────

async function video(job: VideoJob): Promise<void> {
  const started = Date.now()
  const total = job.count
  send({ t: 'progress', id: job.id, done: 0, total, lost: 0, phase: 'load' })
  const sam = await engine()
  check(job.id)
  let last = 0
  const stats = await segmentVideo(job, sam, () => check(job.id), done => {
    if (Date.now() - last < 160 && done < total) return
    last = Date.now()
    send({ t: 'progress', id: job.id, done, total, lost: 0, phase: done === total ? 'write' : 'forward' })
  })
  send({ t: 'videoDone', id: job.id, count: total, provider: sam.provider, ms: Date.now() - started, ...stats })
}

const JOB_ZH: Record<(VideoJob | SegmentJob | TrackJob | ProposeJob)['t'], string> = { video: '自定义抠像', segment: '分割', track: '跟踪', propose: '找物体' }

async function run(job: VideoJob | SegmentJob | TrackJob | ProposeJob): Promise<void> {
  try {
    check(job.id)
    if (job.t === 'video') await video(job)
    else if (job.t === 'segment') await segment(job)
    else if (job.t === 'propose') await propose(job)
    else await track(job)
  } catch (error) {
    const isCancel = error instanceof Cancelled
    send({ t: 'error', id: job.id, message: isCancel ? '已取消' : error instanceof Error ? error.message : String(error), cancelled: isCancel })
    if (!isCancel) log('warn', `SAM ${JOB_ZH[job.t]}失败`, { detail: error instanceof Error ? error.stack ?? error.message : String(error) })
  } finally {
    cancelled.delete(job.id)
  }
}

const running = new Set<Promise<void>>()
let disposing = false
function receive(msg: WorkerIn | { t: 'init'; config: SamWorkerData }): void {
  if (msg.t === 'init') {
    config = msg.config
    return
  }
  if (msg.t === 'cancel') {
    cancelled.add(msg.id)
    return
  }
  if (disposing) return
  if (msg.t === 'dispose') {
    disposing = true
    void (async () => {
      try {
        await Promise.allSettled([...running])
        featCache = null
        const made = enginePromise ? await enginePromise.catch(() => null) : null
        await made?.release()
      } finally {
        port?.close()
        if (ipc) process.exit(0)
      }
    })()
    return
  }
  const promise = run(msg)
  running.add(promise)
  void promise.then(() => running.delete(promise), () => running.delete(promise))
}

port?.on('message', receive)
ipc?.on('message', event => receive(event.data))
