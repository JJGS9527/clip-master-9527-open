import { existsSync, statSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { faceMeshModelPath } from './faceMeshService'
import { projectCacheDir } from './storage'
import { AI_BATCH, PATCH_BYTES } from '../../../../packages/preview-engine/src/lipData'
import { Worker } from 'node:worker_threads'
import { utilityProcess } from 'electron'
import liveLipEntry from './lipSync/liveLipWorker?modulePath'
import { lipSyncSettings } from './lipSync/lipSyncPrep'
import { resolveBinaries } from './ffmpeg'
import { resolveLibRoot } from './localRuntime'
import { mainLog } from './fileLog'
import { fileComplete } from './lipSync/lipSyncDownload'
import { MUSETALK_FILES } from '../shared/lipSync'
import type { LipReply, LipRequest, LipWork } from '../../../../packages/preview-engine/src/lipData'

// Keep the lightweight modes on their existing low-latency worker. MuseTalk
// uses a separate process so a native driver failure cannot kill the editor.
let muse: Electron.UtilityProcess | null = null
let retryCpuUntil = 0
const retryMessage = 'MuseTalk 图形推理进程意外退出'
let museIdle: NodeJS.Timeout | undefined
const museJobs = new Map<number, (value: LipReply) => void>()
function releaseMuse(message = 'MuseTalk 推理已停止'): void {
  clearTimeout(museIdle)
  const current = muse
  muse = null
  current?.kill()
  for (const resolve of museJobs.values()) resolve({ error: message })
  museJobs.clear()
}
async function museRead(work: LipWork, retry = true): Promise<LipReply> {
  clearTimeout(museIdle)
  if (!muse) {
    const cpu = retryCpuUntil > Date.now()
    const child = utilityProcess.fork(liveLipEntry, cpu ? ['--kb-musetalk-cpu'] : [], { serviceName: 'MuseTalk Preview' })
    child.on('error', type => mainLog('lipsync', 'warn', '口型补绘进程错误', { type }))
    muse = child
    child.on('message', ({ id, reply }: { id: number; reply: LipReply }) => {
      if (child !== muse) return
      museJobs.get(id)?.(reply)
      museJobs.delete(id)
      if (!museJobs.size) museIdle = setTimeout(releaseMuse, 60000)
    })
    child.on('exit', code => {
      if (child !== muse) return
      muse = null
      if (!cpu) retryCpuUntil = Date.now() + 60000
      mainLog('lipsync', 'warn', 'MuseTalk 预览进程退出', { code: code | 0, cpu })
      releaseMuse(cpu ? `MuseTalk CPU 进程退出（${code | 0}）` : retryMessage)
    })
  }
  const child = muse
  const result = await new Promise<LipReply>(resolve => {
    const timer = setTimeout(() => {
      if (child === muse && museJobs.has(work.id)) releaseMuse('MuseTalk 生成超时')
    }, 180000)
    museJobs.set(work.id, value => {
      clearTimeout(timer)
      resolve(value)
    })
    child.postMessage(work)
  })
  // Retry a failed native launch once, without repeating cancelled requests.
  return retry && result.error === retryMessage ? museRead(work, false) : result
}

let worker: Worker | null = null
let idle: NodeJS.Timeout | undefined
let serial = 0
const pending = new Map<number, (result: LipReply) => void>()

export function disposeLiveLip(): void {
  releaseMuse()
  disposeLightweight()
}

function disposeLightweight(): void {
  if (idle) clearTimeout(idle)
  void worker?.terminate()
  worker = null
  for (const finish of pending.values()) finish({ error: '实时口型推理已停止' })
  pending.clear()
}

function getWorker(): Worker {
  if (worker) return worker
  const w = new Worker(liveLipEntry, { workerData: {} })
  worker = w
  w.on('message', ({ id, reply }: { id: number; reply: LipReply }) => {
    pending.get(id)?.(reply)
    pending.delete(id)
    if (!pending.size && w === worker) idle = setTimeout(disposeLightweight, 180000)
  })
  w.on('error', error => {
    mainLog('lipsync', 'warn', '实时口型线程退出', { detail: String(error) })
    if (w === worker) disposeLightweight()
  })
  w.on('exit', () => { if (w === worker) disposeLightweight() })
  return w
}

const patchSize = PATCH_BYTES
// 小块按视频、定位、声音、源时间和模型版本区分。只缓存嘴周 RGBA，不另存声音和整帧。
async function cachePath(request: Extract<LipRequest, { kind: 'ai' }>, dir: string, version?:string): Promise<string> {
  const hash = createHash('sha256').update('live-mouth-interior-v4').update(JSON.stringify(request))
  if (version) hash.update(version)
  hash.update(await readFile(request.mesh))
  const files = [request.video, ...request.times.map(t => t.audio).filter(Boolean), ...MUSETALK_FILES.map(f => join(dir, f.name))]
  for (const file of new Set(files)) {
    const info = statSync(file)
    hash.update(JSON.stringify([file, info.size, info.mtimeMs]))
  }
  return join(projectCacheDir('aiVideo'), 'mouth-' + hash.digest('hex') + '.kblip')
}

async function readPatches(file: string, count: number): Promise<LipReply | null> {
  try {
    if (!existsSync(file) || statSync(file).size !== 1 + count * (patchSize + 1)) return null
    const b = await readFile(file)
    if (b.length !== 1 + count * (patchSize + 1)) return null
    const patches = Array.from({ length: count }, (_, i) => {
      const pos = 1 + i * (patchSize + 1)
      return b[pos] ? Uint8Array.from(b.subarray(pos + 1, pos + 1 + patchSize)) : new Uint8Array(0)
    })
    return { provider: b[0] ? 'dml' : 'cpu', patches, cached: true }
  } catch { return null }
}

export async function liveLipRead(request: LipRequest): Promise<LipReply> {
  if (!request || !['ai', 'atlas', 'phones', 'motion','lower','stream','portrait','actor'].includes(request.kind)) return { error: '未知请求' }
  if (request.kind === 'phones') {
    if (!Array.isArray(request.words) || request.words.length > 4096) return { error: '转录片段过长' }
  } else if (request.kind === 'stream') {
    const d=request.detail
    if(d && (!/^[a-f0-9]{32}$/.test(d.person)||![d.closure,d.response,d.gateDb,d.maxGap].every(Number.isFinite)))
      return {error:'个人口腔参数无效'}
    if (!Number.isSafeInteger(request.block) || request.block<0 || request.block>8640000 ||
      typeof request.audio!=='string'||!existsSync(request.audio)) return {error:'驱动音轨或时间无效'}
    if (!existsSync(process.env.KB_LIP_STREAM_NET || join(resolveLibRoot(),'lipsync-models','stream-mouth','stream-mouth.onnx')))
      return {error:'缺少中文实时口型小模型 stream-mouth.onnx'}
  } else {
    if (!request.mesh.endsWith('.kbface') || !existsSync(request.mesh) || !existsSync(request.video)) return { error: '找不到视频或定位文件' }
    if(request.kind==='lower' && (!Array.isArray(request.frames)||request.frames.length<5||request.frames.length>12||
      request.frames.some(f=>!Number.isFinite(f.time)))) return {error:'无效的下半脸时序窗口'}
    if (request.kind === 'motion' && (!Number.isFinite(request.start) || request.start < 0 || !existsSync(request.audio))) return {error:'音轨无效'}
    if (request.kind === 'ai' && (request.times.length > AI_BATCH + (request.neural ? 4 : 0) || request.times.some(t =>
      !Number.isFinite(t.videoSec + t.audioSec) || (t.audio && !existsSync(t.audio))))) return { error: '驱动音轨或时间无效' }
  }
  let oralNet: LipWork['oralNet']
  if ((request.kind==='atlas'||request.kind==='ai') && request.neural) {
    const path=process.env.KB_LIP_ORAL_NET || join(resolveLibRoot(),'lipsync-models','temporal-oral','temporal-oral.onnx')
    if(!existsSync(path)) return {error:'缺少五帧口腔模型 temporal-oral.onnx，请安装模型或将五帧神经渲染调为 0'}
    const stat=statSync(path)
    oralNet={path,id:JSON.stringify([path,stat.size,stat.mtimeMs])}
  }
  const { ffmpeg } = await resolveBinaries()
  if (!ffmpeg) return { error: '实时口型需要 FFmpeg' }
  const settings = request.kind === 'ai' ? await lipSyncSettings() : null
  if (settings && !MUSETALK_FILES.every(f => fileComplete(settings.musetalkDir, f)))
    return { error: '请在「API 配置 → AI 对口型」安装或选择 MuseTalk 模型' }
  const file = request.kind === 'ai' && settings ? await cachePath(request, settings.musetalkDir, oralNet?.id) : ''
  if (file && request.kind === 'ai') {
    const hit = await readPatches(file, request.times.length*(oralNet?2:1))
    if (hit) return hit
  }
  const id = ++serial
  const work: LipWork = { oralNet, request, id, meshModel: faceMeshModelPath() ?? undefined, markDir: process.env.KB_LIP_MARK_DIR || join(resolveLibRoot(),'lipsync-models','audio2face-mark'), lib: resolveLibRoot(), dir: settings?.musetalkDir ?? '', deviceId: settings?.deviceId ?? 0, ffmpeg }
  const result = await (request.kind === 'ai' ? museRead(work) : readLightweight(work))
  if (file && result.patches?.length) {
    const b = Buffer.alloc(1 + (patchSize + 1) * result.patches.length)
    b[0] = result.provider === 'dml' ? 1 : 0
    result.patches.forEach((patch, i) => {
      const pos = 1 + i * (patchSize + 1)
      if (patch.length === patchSize) { b[pos] = 1; b.set(patch, pos + 1) }
    })
    await writeFile(file, b).catch(err => mainLog('lipsync', 'warn', '嘴部缓存写入失败，仍可预览', { detail: String(err) }))
  }
  return result
}

function readLightweight(work: LipWork): Promise<LipReply> {
  const { id } = work
  if (idle) clearTimeout(idle)
  const w = getWorker()
  return new Promise<LipReply>(resolve => {
    const timer = setTimeout(() => { if (pending.has(id) && w === worker) disposeLightweight() }, 180000)
    pending.set(id, reply => {
      clearTimeout(timer)
      resolve(reply)
    })
    w.postMessage(work)
  })
}
