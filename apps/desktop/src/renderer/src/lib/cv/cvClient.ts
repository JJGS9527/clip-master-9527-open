/**
 * 主线程这一侧：把跟踪 / 人脸 / 智能框选的活交给 OpenCV Worker，带进度和取消。
 *
 * Worker 是懒启动的（第一次用才加载 11 MB 的 opencv.js，一两秒），空闲 5 分钟自动关掉
 * —— WASM 堆只涨不缩，跟踪过一条 4K 素材之后能占好几百 MB，不用了就该还回去。
 */
import { previewLog } from '@kb/preview-engine'
import type {
  CvCameraSolveRequest,
  CvCameraSolveResult,
  CvFace,
  CvGrabCutResult,
  CvInbound,
  CvJob,
  CvOutbound,
  CvTrackRequest,
  CvTrackResult
} from './cvProtocol'
import type { GrabCutInput } from './trackCore'
import CvWorker from './cvWorker?worker'

export type CvProgress = { done: number; total: number; lost: number; stage?: string }

type Pending = {
  resolve: (value: unknown) => void
  reject: (error: Error) => void
  onProgress?: (progress: CvProgress) => void
}

/** 取消时 reject 的错误：调用方据此区分「用户点了取消」和「真的失败了」 */
export class CvCancelled extends Error {
  constructor() {
    super('已取消')
    this.name = 'CvCancelled'
  }
}

const IDLE_MS = 5 * 60_000
let worker: Worker | null = null
let seq = 0
const pending = new Map<number, Pending>()
let modelReady: Promise<void> | null = null
let idleTimer: ReturnType<typeof setTimeout> | null = null

function resetWorker(reason: string): void {
  const list = [...pending.values()]
  pending.clear()
  try {
    worker?.terminate()
  } catch {
    // 已经没了
  }
  worker = null
  modelReady = null
  for (const item of list) item.reject(new Error(reason))
}

function armIdle(): void {
  if (idleTimer) clearTimeout(idleTimer)
  idleTimer = setTimeout(() => {
    if (pending.size) {
      armIdle()
      return
    }
    resetWorker('OpenCV Worker 空闲关闭')
  }, IDLE_MS)
}

function ensureWorker(): Worker {
  if (worker) return worker
  const w = new CvWorker()
  w.onmessage = (event: MessageEvent<CvOutbound>) => {
    const msg = event.data
    const item = pending.get(msg.id)
    if (!item) return
    if (msg.type === 'progress') {
      item.onProgress?.({ done: msg.done, total: msg.total, lost: msg.lost, ...(msg.stage ? { stage: msg.stage } : {}) })
      return
    }
    pending.delete(msg.id)
    armIdle()
    if (msg.type === 'done') item.resolve(msg.result)
    else item.reject(msg.cancelled ? new CvCancelled() : new Error(msg.message))
  }
  w.onerror = (event) => {
    // Worker 整个挂了（加载 opencv.js 失败、内存爆了）：手上所有活都失败，下次用重新起
    previewLog.error('ui:cv', 'OpenCV Worker 崩溃', { message: event.message, 进行中: pending.size })
    resetWorker(`OpenCV 出错：${event.message || '未知错误'}`)
  }
  worker = w
  armIdle()
  return w
}

/** YuNet 模型字节送一次就够（Worker 写进 opencv.js 的虚拟文件系统） */
function ensureFaceModel(): Promise<void> {
  if (!modelReady) {
    modelReady = (async () => {
      const bytes = await window.desktop.faceModel()
      if (!bytes || !bytes.length) throw new Error('找不到人脸检测模型（resources/mg/models/yunet），人脸识别 / 跟踪用不了')
      const message: CvInbound = { type: 'model', bytes }
      ensureWorker().postMessage(message)
    })().catch((error: unknown) => {
      modelReady = null
      throw error instanceof Error ? error : new Error(String(error))
    })
  }
  return modelReady
}

type JobBody = CvJob extends infer J ? (J extends { id: number } ? Omit<J, 'id'> : never) : never

function submit<T>(body: JobBody, onProgress?: (progress: CvProgress) => void): { id: number; promise: Promise<T> } {
  seq += 1
  const id = seq
  const promise = new Promise<T>((resolve, reject) => {
    pending.set(id, { resolve: resolve as (value: unknown) => void, reject, onProgress })
    try {
      const job = { ...body, id } as CvJob
      ensureWorker().postMessage(job)
    } catch (error) {
      pending.delete(id)
      reject(error instanceof Error ? error : new Error(String(error)))
    }
  })
  return { id, promise }
}

function cancelJob(id: number): void {
  if (!pending.has(id) || !worker) return
  const message: CvInbound = { type: 'cancel', id }
  worker.postMessage(message)
}

// Repeated layouts evaluate the same source frame several times. Keep only the
// small detection result, never decoded pixels. Failed requests remain retryable.
const faceResults=new Map<string,{expires:number;value:Promise<CvFace[]>}>()
/** 这一帧（素材时间）上的人脸，按面积从大到小 */
export async function cvDetectFaces(url: string, time: number): Promise<CvFace[]> {
  const key=JSON.stringify([url,time])
  let entry=faceResults.get(key)
  if(!entry||performance.now()>entry.expires){
    const value=ensureFaceModel().then(()=>submit<CvFace[]>({type:'faces',url,time}).promise)
    entry={expires:performance.now()+90000,value}
    faceResults.set(key,entry)
    if(faceResults.size>256)faceResults.delete(faceResults.keys().next().value!)
    value.catch(()=>{if(faceResults.get(key)?.value===value)faceResults.delete(key)})
  }
  return (await entry.value).map(face=>({...face}))
}

/**
 * 智能框选：返回编码好的遮罩（encodeMask，带上 key = 这组输入的签名），没分出东西时 mask 为 null。
 */
export function cvGrabCut(url: string, time: number, input: GrabCutInput, key?: string): Promise<CvGrabCutResult> {
  return submit<CvGrabCutResult>({ type: 'grabcut', url, time, input, key }).promise
}

/**
 * 点云跟踪（摄像机反求）：带进度（done / total 是千分比，stage 是阶段名）；cancel() 之后 promise 以 CvCancelled 失败。
 * 避开人物要用人脸模型，先送过去。
 */
export function cvCameraSolve(
  url: string,
  req: CvCameraSolveRequest,
  onProgress?: (progress: CvProgress) => void
): { promise: Promise<CvCameraSolveResult>; cancel: () => void } {
  let id = 0
  let wantCancel = false
  const promise = (async () => {
    if (req.excludePeople) await ensureFaceModel()
    if (wantCancel) throw new CvCancelled()
    const job = submit<CvCameraSolveResult>({ type: 'camsolve', url, req }, onProgress)
    id = job.id
    return job.promise
  })()
  return {
    promise,
    cancel: () => {
      wantCancel = true
      if (id) cancelJob(id)
    }
  }
}

/** 跟踪：带进度；cancel() 之后 promise 以 CvCancelled 失败 */
export function cvTrack(
  url: string,
  req: CvTrackRequest,
  onProgress?: (progress: CvProgress) => void
): { promise: Promise<CvTrackResult>; cancel: () => void } {
  let id = 0
  let wantCancel = false
  const promise = (async () => {
    if (req.kind === 'face') await ensureFaceModel()
    if (wantCancel) throw new CvCancelled()
    const job = submit<CvTrackResult>({ type: 'track', url, req }, onProgress)
    id = job.id
    return job.promise
  })()
  return {
    promise,
    cancel: () => {
      wantCancel = true
      if (id) cancelJob(id)
    }
  }
}
