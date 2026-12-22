/**
 * 逐帧五官点（.kbface，格式见 faceMeshCodec.ts）在引擎这一侧：按路径懒加载整个文件（kb-media fetch），
 * 按当帧素材时间在相邻两帧之间插值出 478 个点。和智能抠像的逐帧遮罩（rotoMasks.ts）同一套做法：
 *
 * - 预览：还没加载完的帧这一帧先不变形（不猜位置，猜错了比不做难看），加载完通知重画（onFaceMeshesChanged）；
 * - 导出：引擎的准备遍调 warmFaceMesh 排进等待，settleSources 等 faceMeshPending() 全部落地再合成；
 * - 加载失败（缓存被清了 / 文件坏了）记下来不再重试，面板提示重新识别。
 */
import { measureMouth } from './mouthProfile'
import { carrierMuscles } from './oralMotion'
import { previewLog } from './previewLog'
import type { MotionValues } from './motionParams'
import { FACE_POINTS, faceMeshRefAt, faceMeshSpanAt, parseFaceMeshFile, parseFaceMeshRefs, type FaceMeshFile } from './faceMeshCodec'

/** 一帧的五官点：源画面归一化坐标（x0, y0, x1, y1, …，478 个点），weight = 这一帧找到脸的把握（0–1） */
export type FaceMeshSample = { pts: Float32Array; weight: number; unsafeLipFrame?: boolean }

type Entry = { state: 'loading' | 'ready' | 'failed'; file?: FaceMeshFile; promise?: Promise<boolean>; error?: string }

const files = new Map<string, Entry>()
const listeners = new Set<() => void>()
let resolver: ((path: string) => string) | null = null

/** 路径 → 可 fetch 的地址（宿主注入，和逐帧遮罩同一个 kb-media 解析器） */
export function setFaceMeshResolver(next: ((path: string) => string) | null): void {
  resolver = next
}

export function onFaceMeshesChanged(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function notify(): void {
  for (const listener of listeners) {
    try {
      listener()
    } catch {
      // 监听方出错不影响别的
    }
  }
}

/**
 * 开始加载（已在加载就返回同一个 promise；已加载 / 已失败返回 null —— 没什么可等的）。
 * toUrl 不给就用 setFaceMeshResolver 注入的。
 */
export function warmFaceMesh(path: string, toUrl?: (path: string) => string): Promise<boolean> | null {
  if (!path) return null
  const hit = files.get(path)
  if (hit) return hit.state === 'loading' ? (hit.promise ?? null) : null
  const resolve = toUrl ?? resolver
  if (!resolve || typeof fetch !== 'function') return null
  const entry: Entry = { state: 'loading' }
  const startedAt = Date.now()
  entry.promise = (async () => {
    try {
      const res = await fetch(resolve(path))
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const file = parseFaceMeshFile(await res.arrayBuffer())
      if (!file) throw new Error('五官点文件格式不对')
      if (file.header.points !== FACE_POINTS) throw new Error(`点数不对（${file.header.points}）`)
      entry.state = 'ready'
      entry.file = file
      if (files.get(path) === entry) trimFiles(path)
      previewLog.info('face', '五官点已加载', { path, 帧数: file.header.count, 毫秒: Date.now() - startedAt })
      return true
    } catch (error) {
      entry.state = 'failed'
      entry.error = error instanceof Error ? error.message : String(error)
      previewLog.warnOnce(`face-fail:${path}`, 'face', '五官点文件加载失败（缓存被清了？），这段美颜 / 变形不生效，需要重新识别', { path, detail: entry.error })
      return false
    } finally {
      delete entry.promise
      notify()
    }
  })()
  files.set(path, entry)
  trimFiles(path)
  return entry.promise ?? null
}

/**
 * 一分钟素材一张脸约 3.5 MB；多人打码同一段有十几二十个文件（同时在画面里几张脸就几个）。
 * 按最近用过的留：超过 96 个或者总共超过 256 MB，从最久没用的丢起（正在加载的、刚要的不丢）。
 */
const MAX_FILES = 96
const MAX_BYTES = 256 * 1024 * 1024

function bytesOf(entry: Entry): number {
  return entry.file ? entry.file.coords.byteLength + entry.file.weights.byteLength : 0
}

function trimFiles(keep: string): void {
  let bytes = 0
  for (const entry of files.values()) bytes += bytesOf(entry)
  if (files.size <= MAX_FILES && bytes <= MAX_BYTES) return
  for (const [key, value] of files) {
    if (files.size <= MAX_FILES && bytes <= MAX_BYTES) break
    if (value.state === 'loading' || key === keep) continue
    bytes -= bytesOf(value)
    files.delete(key)
  }
}

let lastTouched = ''

/** 用到了：挪到最后（丢的时候从最前面丢） */
function touch(path: string, entry: Entry): void {
  if (lastTouched === path) return
  lastTouched = path
  files.delete(path)
  files.set(path, entry)
}

/** 还在加载的（导出 settle 等它们） */
export function faceMeshPending(): Array<Promise<boolean>> {
  const out: Array<Promise<boolean>> = []
  for (const entry of files.values()) if (entry.state === 'loading' && entry.promise) out.push(entry.promise)
  return out
}

export type FaceMeshLoadState = 'none' | 'loading' | 'ready' | 'failed'

export function faceMeshLoadState(path: string): FaceMeshLoadState {
  return files.get(path)?.state ?? 'none'
}

/**
 * 忘掉这个文件（重新识别写出了同一路径的新文件时调）：下一次取点重新读。
 * 不调的话，读失败过的路径一直记着「失败」，新文件永远读不进来。
 */
export function forgetFaceMesh(path: string): void {
  const hit = files.get(path)
  if (!hit || hit.state === 'loading') return
  files.delete(path)
  sampleCache.clear()
  notify()
}

// ── 逐帧取点（相邻两帧插值），留最近几帧 ─────────────────────────────

const sampleCache = new Map<string, FaceMeshSample>()

/** 获取当前镜头的中性嘴宽和开合范围。不触发额外读取。 */
export function carrierMotionAt(path:string,time:number,rest:number): MotionValues {
  const file=files.get(path)?.file
  if(!file)return {}
  const span=faceMeshSpanAt(file.header,time)
  return span ? carrierMuscles(file,time,span.i0,rest) : {}
}

export function mouthProfileAt(path:string,time:number) {
  const file=files.get(path)?.file
  if(!file)return
  const span=faceMeshSpanAt(file.header,time)
  return span ? measureMouth(file,span.i0) : undefined
}

/**
 * 素材时间 srcTime 这一帧的五官点。
 * - 'pending'：文件还在加载；
 * - null：没有这一帧（超出识别范围 / 文件加载失败）。
 */
export function faceMeshAt(path: string, srcTime: number): FaceMeshSample | 'pending' | null {
  const entry = files.get(path)
  if (!entry || entry.state === 'loading') {
    if (!entry) warmFaceMesh(path)
    return 'pending'
  }
  if (entry.state !== 'ready' || !entry.file) return null
  touch(path, entry)
  const { header, coords, weights } = entry.file
  const span = faceMeshSpanAt(header, srcTime)
  if (!span) return null
  const f = Math.round(span.f * 1000) / 1000
  const key = `${path}#${span.i0}#${span.i1}#${f}`
  const hit = sampleCache.get(key)
  if (hit) return hit
  const n = header.points * 2
  const inv = 1 / header.scale
  const pts = new Float32Array(n)
  const a = span.i0 * n
  const b = span.i1 * n
  for (let i = 0; i < n; i += 1) pts[i] = (coords[a + i] + (coords[b + i] - coords[a + i]) * f) * inv
  const weight = ((weights[span.i0] ?? 0) + ((weights[span.i1] ?? 0) - (weights[span.i0] ?? 0)) * f) / 255
  // Legacy tracks ran the smoothing filter across edits. Never paste a mouth on the
  // interpolated head between two shots. Other face effects keep their prior behavior.
  let unsafeLipFrame=false
  if (header.cuts===undefined && header.points===478) {
    const eye=Math.hypot((pts[526]-pts[66])*header.w,(pts[527]-pts[67])*header.h)
    for(const j of [span.i0-1,span.i0+1]) {
      if (j<0 || j>=header.count) continue
      const dx=(coords[j*n+8]-coords[a+8])*header.w*inv
      const dy=(coords[j*n+9]-coords[a+9])*header.h*inv
      if (Math.hypot(dx,dy)>eye*.16) unsafeLipFrame=true
    }
  }
  const sample: FaceMeshSample = { pts, weight, unsafeLipFrame }
  // 多人打码一帧要取十几二十张脸、跟脸构图要在前后好几个时刻取点：留多一些（一份 3.8 KB）
  if (sampleCache.size >= 128) sampleCache.delete(sampleCache.keys().next().value as string)
  sampleCache.set(key, sample)
  return sample
}

/** 人脸类效果拿五官点要用到的那几个字段（AppliedEffect 的子集） */
export type FaceMeshItem = {
  params?: MotionValues
  srcTime?: number
  targetAssetId?: string
  /** 直接给定的五官点（效果面板的示例图）：有它就不查文件 */
  faceMesh?: FaceMeshSample | null
  /** 直接给定的多张脸（多人打码的自测用）：有它就不查文件 */
  faceMeshes?: FaceMeshSample[] | null
}

/**
 * 这个效果这一帧的五官点：直接给的优先；否则按参数 mesh（引用列表）挑素材对得上、时间落在范围里的那段，
 * 再按素材时间取点。没有 srcTime（缩略图、复合效果链里）就没有点。
 */
export function faceMeshFor(item: FaceMeshItem, values?: MotionValues): FaceMeshSample | 'pending' | null {
  if (item.faceMesh) return item.faceMesh
  const refs = parseFaceMeshRefs((values ?? item.params)?.mesh)
  if (!refs.length) return null
  const ref = faceMeshRefAt(refs, item.targetAssetId, item.srcTime)
  if (!ref) return null
  return faceMeshAt(ref.f, typeof item.srcTime === 'number' ? item.srcTime : 0)
}

/**
 * 同一个效果在素材时间 t（不一定是当帧）的五官点：跟脸构图要在当帧前后取好几个时刻做「镜头惯性」。
 * 只认参数 mesh 里的引用（直接给定的示例点没有时间轴，任何 t 都返回它）。
 */
export function faceMeshAtTime(item: FaceMeshItem, values: MotionValues | undefined, t: number): FaceMeshSample | 'pending' | null {
  if (item.faceMesh) return item.faceMesh
  const refs = parseFaceMeshRefs((values ?? item.params)?.mesh)
  if (!refs.length || !Number.isFinite(t)) return null
  const ref = faceMeshRefAt(refs, item.targetAssetId, t)
  if (!ref) return null
  return faceMeshAt(ref.f, t)
}

/**
 * 多人模式（参数 mesh 里同一段素材有好几个引用，一张脸一个文件）：这一帧所有在画面里的脸。
 * 文件还在加载、又一张脸都没拿到时返回 'pending'；某张脸这一帧不在（权重 0）就不算。
 */
export function faceMeshesFor(item: FaceMeshItem, values?: MotionValues): FaceMeshSample[] | 'pending' {
  if (item.faceMeshes) return item.faceMeshes
  if (item.faceMesh) return [item.faceMesh]
  const refs = parseFaceMeshRefs((values ?? item.params)?.mesh)
  if (!refs.length) return []
  const t = item.srcTime
  const out: FaceMeshSample[] = []
  let pending = false
  for (const ref of refs) {
    if (item.targetAssetId && ref.a && ref.a !== item.targetAssetId) continue
    if (ref.n > 1) {
      if (typeof t !== 'number' || !Number.isFinite(t) || t < ref.t0 - 0.05 || t > ref.t1 + 0.05) continue
    }
    const sample = faceMeshAt(ref.f, typeof t === 'number' ? t : 0)
    if (sample === 'pending') {
      pending = true
      continue
    }
    if (sample && sample.weight > 0.01) out.push(sample)
  }
  return pending && !out.length ? 'pending' : out
}
