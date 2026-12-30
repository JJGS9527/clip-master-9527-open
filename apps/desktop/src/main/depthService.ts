/**
 * 照片深度图（万物生长用）在主进程这一侧：找模型、解码、缓存、结果路径。推理本身在 depth/depthWorker.ts（worker 线程）。
 *
 * - 模型：Depth Anything V2 Small（量化版 ONNX，约 26 MB，Apache-2.0），放在 AI 抠像的模型目录里
 *   （install_model provider:"matting" modelId:"depth-anything-v2-small"）；
 * - 推理线程懒启动、闲置 2 分钟退出；一张接一张排队；
 * - 结果写进当前工程缓存的「深度图」目录（depth-*.png），按「源文件 + 大小 + 修改时间 + 模型」缓存，同一张图不重算。
 *   路径由这里定 —— 渲染进程不能指定写到哪。写完登记进 kb-media 白名单，预览 / 导出才读得到。
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { mkdir, rm } from 'node:fs/promises'
import { cpus } from 'node:os'
import { join } from 'node:path'
import type { Worker } from 'node:worker_threads'
import { PNG } from 'pngjs'
import { loadApiSettings } from './apiSettingsStore'
import createDepthWorker from './depth/depthWorker?nodeWorker'
import type { DepthJob, DepthWorkerData, DepthWorkerOut } from './depth/depthProtocol'
import { runFfmpeg } from './ffmpeg'
import { mainCount, mainError, mainLog } from './fileLog'
import { resolveMattingModelPath } from './localRuntime'
import { registerMediaRoot, tempWorkDir } from './paths'
import { projectCacheDir } from './storage'
import { DEPTH_MODEL_ID, DEPTH_MODEL_NAME, type DepthMapRequest, type DepthMapResult } from '../shared/depthMap'

/** 算法改了就加一：旧缓存作废（2 = 深度按照片里的线贴齐，见 depth/depthNearness.ts） */
const ALGO_VERSION = 2
const IDLE_MS = 2 * 60 * 1000
/** 解码时的长边上限（模型输入长边最多 1036） */
const DECODE_MAX_SIDE = 1036
/** 深度图的短边（和模型输入一样） */
const OUT_SHORT = 518

type ModelInfo = { path: string; bytes: number; mtimeMs: number }

async function findModel(): Promise<ModelInfo | null> {
  try {
    const settings = await loadApiSettings()
    const dir = settings.providers.matting.fields.modelDir?.trim() || ''
    if (!dir || !existsSync(dir)) return null
    const path = resolveMattingModelPath(dir, DEPTH_MODEL_ID)
    if (!path) return null
    const st = statSync(path)
    return { path, bytes: st.size, mtimeMs: st.mtimeMs }
  } catch (error) {
    mainError('depth', '找深度模型失败', error)
    return null
  }
}

// ── 推理线程 ─────────────────────────────────────────────────────────

let worker: Worker | null = null
let workerModel = ''
let nextId = 1
const pending = new Map<number, (msg: DepthWorkerOut) => void>()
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
    mainLog('depth', 'info', '深度图推理线程闲置，退出')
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
  const data: DepthWorkerData = { model, threads: Math.max(1, Math.min(4, cpus().length - 2)) }
  const made = createDepthWorker({ workerData: data })
  made.on('message', (msg: DepthWorkerOut) => {
    if (msg.t === 'log') {
      mainLog('depth', msg.level, msg.message, msg.data)
      return
    }
    if (msg.t === 'ready') {
      mainLog('depth', 'info', '深度图推理线程就绪', { 加载毫秒: msg.ms, 输入: msg.input, 输出: msg.output })
      return
    }
    const resolve = pending.get(msg.id)
    if (!resolve) return
    pending.delete(msg.id)
    resolve(msg)
    scheduleIdle()
  })
  made.on('error', (error) => {
    mainCount('depth.workerError')
    mainError('depth', '深度图推理线程出错', error)
    if (worker === made) {
      worker = null
      workerModel = ''
    }
    failAll(`深度图推理线程出错：${error.message}`)
  })
  made.on('exit', (code) => {
    if (worker === made) {
      worker = null
      workerModel = ''
    }
    if (pending.size) {
      mainError('depth', '深度图推理线程意外退出', undefined, { code, 未完成: pending.size })
      failAll(`深度图推理线程意外退出（${code}）`)
    }
  })
  worker = made
  workerModel = model
  return made
}

function runJob(model: string, job: Omit<DepthJob, 't' | 'id'>): Promise<DepthWorkerOut> {
  const w = ensureWorker(model)
  const id = nextId++
  return new Promise((resolve) => {
    pending.set(id, resolve)
    const msg: DepthJob = { t: 'depth', id, ...job }
    w.postMessage(msg, [msg.rgba.buffer as ArrayBuffer])
  })
}

// ── 一张图 ───────────────────────────────────────────────────────────

/** 按原图宽高比、短边 518 的深度图尺寸 */
function outSize(w: number, h: number): { outW: number; outH: number } {
  const s = OUT_SHORT / Math.min(w, h)
  const k = Math.max(w, h) * s > DECODE_MAX_SIDE ? DECODE_MAX_SIDE / Math.max(w, h) : s
  return { outW: Math.max(16, Math.round(w * k)), outH: Math.max(16, Math.round(h * k)) }
}

import { withModel } from './modelResources'

export async function depthMap(request: DepthMapRequest): Promise<DepthMapResult> {
  try {
    return await withModel('depth', {}, () => runDepth(request))
  } catch (error) {
    return { ok: false, reason: 'error', message: error instanceof Error ? error.message : String(error) }
  }
}

async function runDepth(request: DepthMapRequest): Promise<DepthMapResult> {
  const path = typeof request?.path === 'string' ? request.path : ''
  if (!path || !existsSync(path)) return { ok: false, reason: 'error', message: `找不到图片：${path || '（没给路径）'}` }
  const model = await findModel()
  if (!model) {
    mainCount('depth.noModel')
    return {
      ok: false,
      reason: 'nomodel',
      message: `还没有深度模型：install_model provider:"matting" modelId:"${DEPTH_MODEL_ID}"（${DEPTH_MODEL_NAME}，约 26 MB），或者到 设置 → API 配置 → AI 抠像 下载`
    }
  }
  const stat = statSync(path)
  const key = createHash('sha1')
    .update(`${path}|${stat.size}|${stat.mtimeMs}|${DEPTH_MODEL_ID}:${model.bytes}|v${ALGO_VERSION}`)
    .digest('hex')
    .slice(0, 16)
  const dir = projectCacheDir('depth')
  const outPath = join(dir, `depth-${key}.png`)
  const metaPath = join(dir, `depth-${key}.json`)
  if (existsSync(outPath) && existsSync(metaPath)) {
    try {
      const meta = JSON.parse(readFileSync(metaPath, 'utf8')) as DepthMapResult
      if (meta.ok) {
        registerMediaRoot(outPath)
        mainCount('depth.cached')
        return { ...meta, path: outPath, cached: true, ms: undefined }
      }
    } catch {
      // 缓存坏了就重算
    }
  }
  const started = Date.now()
  const work = tempWorkDir('kb-sticker', `depth-${key}`)
  await mkdir(work, { recursive: true })
  const decoded = join(work, 'in.png')
  try {
    await runFfmpeg(
      [
        '-y',
        '-i',
        path,
        '-frames:v',
        '1',
        '-vf',
        `scale=w='min(iw,${DECODE_MAX_SIDE})':h='min(ih,${DECODE_MAX_SIDE})':force_original_aspect_ratio=decrease:flags=lanczos,format=rgba`,
        '-pix_fmt',
        'rgba',
        decoded
      ],
      undefined,
      { 阶段: '深度图解码', 源: path }
    )
    const png = PNG.sync.read(readFileSync(decoded))
    const { outW, outH } = outSize(png.width, png.height)
    const msg = await runJob(model.path, { rgba: new Uint8Array(png.data), w: png.width, h: png.height, outW, outH })
    if (msg.t !== 'done') throw new Error(msg.t === 'error' ? msg.message : '推理线程没有回结果')
    const out = new PNG({ width: outW, height: outH })
    for (let p = 0, i = 0; p < msg.near.length; p += 1, i += 4) {
      const v = msg.near[p]
      out.data[i] = v
      out.data[i + 1] = v
      out.data[i + 2] = v
      out.data[i + 3] = 255
    }
    writeFileSync(outPath, PNG.sync.write(out))
    registerMediaRoot(outPath)
    const result: DepthMapResult = { ok: true, path: outPath, width: outW, height: outH, model: DEPTH_MODEL_ID }
    writeFileSync(metaPath, JSON.stringify(result), 'utf8')
    mainCount('depth.ok')
    mainLog('depth', 'info', '深度图完成', {
      源: path,
      解码: `${png.width}x${png.height}`,
      模型输入: `${msg.modelW}x${msg.modelH}`,
      深度图: `${outW}x${outH}`,
      推理ms: msg.inferMs,
      贴线: msg.snap ? { ms: msg.snap.ms, 超像素: msg.snap.superpixels, 区域: msg.snap.regions, 换掉: msg.snap.replaced, 整块: msg.snap.objects } : '没做',
      ms: Date.now() - started
    })
    return { ...result, ms: Date.now() - started }
  } catch (error) {
    mainCount('depth.error')
    mainError('depth', '深度图失败', error, { 源: path })
    return { ok: false, reason: 'error', message: `深度图没算成：${error instanceof Error ? error.message : String(error)}` }
  } finally {
    await rm(work, { recursive: true, force: true }).catch(() => undefined)
  }
}
