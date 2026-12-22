/**
 * 内置音色的合成调度：两个 Worker + 主线程里的一条队列（和音效渲染同一套做法）。
 * Worker 起不来（极少见）就退回主线程同步合成 —— 慢一点，但音色不会没。
 *
 * 不在这里缓存结果：采样只会被合成一次（sfSynth 按「音色库 × 采样」缓存 AudioBuffer，内置音色库是单例）。
 * 这里只管排队：同一段采样排着 / 合成着的时候再要，拿到的是同一个任务；
 * 按键试听要的插到队首；只有预热在等的任务，换音色时按预热代号撤掉（不然连着点十个音色，
 * 当前音色的按键要等前面九个的采样全部合成完）。
 */
import { previewLog } from '@kb/preview-engine'
import { renderSynth, specKey, type SynthSpec } from './gmBank'
import type { LazyRenderOptions } from './soundfont'
import SynthWorker from './synthWorker?worker'

type Job = {
  id: number
  key: string
  spec: SynthSpec
  promise: Promise<Float32Array>
  resolve: (data: Float32Array) => void
  reject: (error: Error) => void
  /** 只有这些预热在等；null = 有正经的调用方在等（导出、播放、试听），不能撤 */
  prewarm: Set<symbol> | null
  started: boolean
}
type Slot = { worker: Worker; job: Job | null }

const POOL_SIZE = 2
let pool: Slot[] | null = null
let poolBroken = false
let seq = 0
const queue: Job[] = []
/** 排着 + 合成着的（按采样键），结束（成功或失败）就拿掉 */
const jobs = new Map<string, Job>()

/** 预热被撤掉（换了音色）：调用方按「这段采样没准备好」处理，下次要的时候重新排 */
export class PrewarmCancelled extends Error {
  constructor() {
    super('预热已撤销')
    this.name = 'PrewarmCancelled'
  }
}

function runOnMain(job: Job): void {
  job.started = true
  window.setTimeout(() => {
    try {
      job.resolve(renderSynth(job.spec))
    } catch (error) {
      job.reject(error instanceof Error ? error : new Error(String(error)))
    }
  }, 0)
}

function breakPool(reason: unknown): void {
  previewLog.error('ui:soundfont', '内置音色合成 Worker 出错，改用主线程合成', reason)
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
      const slot: Slot = { worker: new SynthWorker(), job: null }
      slot.worker.onmessage = (event: MessageEvent<{ id: number; ok: boolean; data?: Float32Array; message?: string }>) => {
        const job = slot.job
        slot.job = null
        if (job && job.id === event.data.id) {
          if (event.data.ok && event.data.data) job.resolve(event.data.data)
          else job.reject(new Error(event.data.message || `内置音色合成失败（${job.key}）`))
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
    job.started = true
    slot.job = job
    slot.worker.postMessage({ id: job.id, spec: job.spec })
  }
}

/** 已有的任务上再记一个调用方：正经要的 → 不能再撤；试听要的 → 还没开始就挪到队首 */
function claimJob(job: Job, options: LazyRenderOptions): void {
  if (!options.prewarm) job.prewarm = null
  else job.prewarm?.add(options.prewarm)
  if (options.priority && !job.started) {
    const at = queue.indexOf(job)
    if (at > 0) {
      queue.splice(at, 1)
      queue.unshift(job)
    }
  }
}

/** 合成一段内置采样（排队；同一段正在排 / 合成就共用那个任务） */
export function renderBuiltinSample(spec: SynthSpec, options: LazyRenderOptions = {}): Promise<Float32Array> {
  const key = specKey(spec)
  const existing = jobs.get(key)
  if (existing) {
    claimJob(existing, options)
    return existing.promise
  }
  let resolve!: (data: Float32Array) => void
  let reject!: (error: Error) => void
  const promise = new Promise<Float32Array>((res, rej) => {
    resolve = res
    reject = rej
  })
  const job: Job = {
    id: ++seq,
    key,
    spec,
    promise,
    resolve: (data) => {
      if (jobs.get(key) === job) jobs.delete(key)
      resolve(data)
    },
    reject: (error) => {
      if (jobs.get(key) === job) jobs.delete(key)
      reject(error)
    },
    prewarm: options.prewarm ? new Set([options.prewarm]) : null,
    started: false
  }
  jobs.set(key, job)
  if (options.priority) queue.unshift(job)
  else queue.push(job)
  pump()
  return promise
}

/** 正在排 / 合成的这段采样多一个调用方（没在排就什么也不做 —— 不会因此多合成一遍） */
export function claimBuiltinSample(spec: SynthSpec, options: LazyRenderOptions = {}): void {
  const job = jobs.get(specKey(spec))
  if (job) claimJob(job, options)
}

/** 撤掉这次预热在这段采样上的份额；没有别人在等、还没开始合成的就从队列里拿掉（拿掉了返回 true） */
export function cancelBuiltinPrewarm(spec: SynthSpec, prewarm: symbol): boolean {
  const job = jobs.get(specKey(spec))
  if (!job || job.started || !job.prewarm?.has(prewarm)) return false
  job.prewarm.delete(prewarm)
  if (job.prewarm.size) return false
  const at = queue.indexOf(job)
  if (at >= 0) queue.splice(at, 1)
  job.reject(new PrewarmCancelled())
  return true
}
