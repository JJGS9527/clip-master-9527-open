/**
 * 人脸检测的主进程这一半：解码图片 → YuNet（onnxruntime-node，CPU）→ 人脸框（图片坐标 0–1）。
 *
 * make_reel_scene 的排版检查要它：贴纸里的人像、照片底里的大脸不能被字 / 标签卡压住（「切字、压脸直接退回」）。
 * 模型随安装包带（resources/mg/models/yunet，232 KB，MIT），不用下载；一张图 5–10 毫秒。
 * 结果按「源文件 + 大小 + 修改时间」缓存（内存 + 工程缓存「抠像」分类里一个小 json），同一张图反复改镜头表不重算。
 * 前后处理在 shared/faceDetect.ts（纯函数，自检直接测）。
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { mkdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { app } from 'electron'
import { PNG } from 'pngjs'
import { runFfmpeg } from './ffmpeg'
import { mainCount, mainError, mainLog } from './fileLog'
import { tempWorkDir } from './paths'
import { projectCacheDir } from './storage'
import { FACE_INPUT, faceDecode, facePreprocess, type FaceBox, type FaceDetectResult } from '../shared/faceDetect'

const MODEL_FILE = 'face_detection_yunet_2023mar.onnx'
/** 前后处理改了就加一：旧缓存作废 */
const FACE_VERSION = 1
/** 解码时长边上限：脸再小也用不着更大的图（模型输入只有 640） */
const MAX_SIDE = 1280

function modelPath(): string | null {
  const parts = ['mg', 'models', 'yunet', MODEL_FILE]
  const candidates = [
    join(app.getAppPath(), 'resources', ...parts),
    join(__dirname, '..', '..', 'resources', ...parts),
    join(process.resourcesPath ?? '', ...parts)
  ]
  for (const p of candidates) if (existsSync(p)) return p
  return null
}

/**
 * 模型文件本身（232 KB）。视频跟踪在渲染进程的 OpenCV Worker 里逐帧跑 YuNet（opencv.js 的 FaceDetectorYN），
 * 帧不出 Worker，只把模型字节送过去一次。找不到返回 null。
 */
export function faceModelBytes(): Uint8Array | null {
  const file = modelPath()
  if (!file) {
    mainLog('face', 'warn', '找不到人脸检测模型，视频人脸跟踪不可用', { 文件: MODEL_FILE })
    return null
  }
  return new Uint8Array(readFileSync(file))
}

type OrtModule = typeof import('onnxruntime-node')
type Session = Awaited<ReturnType<OrtModule['InferenceSession']['create']>>

let ortPromise: Promise<OrtModule> | null = null
let session: Session | null = null
let sessionPromise: Promise<Session> | null = null
let releaseTimer: ReturnType<typeof setTimeout> | null = null
/** 一次只跑一张 */
let queue: Promise<unknown> = Promise.resolve()
const memo = new Map<string, FaceDetectResult>()

async function sessionOf(): Promise<Session> {
  if (releaseTimer) clearTimeout(releaseTimer)
  releaseTimer = null
  if (session) return session
  if (!sessionPromise) {
    sessionPromise = (async () => {
      const file = modelPath()
      if (!file) throw new Error(`找不到人脸检测模型（resources/mg/models/yunet/${MODEL_FILE}）`)
      // 用 require 不用 import()：正式包把主进程编成 V8 字节码，字节码里的动态 import() 会直接报
      // 「A dynamic import callback was not specified」（节拍 / 深度 / 面部网格 / SAM 的 worker 一直是 require）
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      if (!ortPromise) ortPromise = Promise.resolve().then(() => require('onnxruntime-node') as OrtModule)
      const ort = await ortPromise
      const s = await ort.InferenceSession.create(file, { executionProviders: ['cpu'] })
      session = s
      mainLog('face', 'info', '人脸检测模型已加载', { 文件: MODEL_FILE, inputNames: s.inputNames, outputNames: s.outputNames })
      return s
    })().catch((error: unknown) => {
      sessionPromise = null
      ortPromise = null
      throw error
    })
  }
  return sessionPromise
}

/** 用完 60 秒没人再用就放掉 */
function releaseLater(): void {
  if (releaseTimer) clearTimeout(releaseTimer)
  releaseTimer = setTimeout(() => {
    const s = session
    session = null
    sessionPromise = null
    if (s) void s.release().catch(() => undefined)
  }, 60_000)
}

/**
 * 一帧 RGB24（width × height，ffmpeg 解出来的视频帧）里的人脸，画面比例坐标。
 * 摄像机跟踪逐帧遮人用（main/colmap/colmapMasks.ts）：和 detectFaces 共用一个会话、排同一个队，不缓存。
 */
export function detectFacesInFrame(rgb: Uint8Array, width: number, height: number): Promise<FaceBox[]> {
  const run = async (): Promise<FaceBox[]> => {
    try {
      const s = await sessionOf()
      const ort = await (ortPromise as Promise<OrtModule>)
      const pre = facePreprocess(rgb, width, height, FACE_INPUT, 3)
      const input = new ort.Tensor('float32', pre.data, [1, 3, FACE_INPUT, FACE_INPUT])
      const out = (await s.run({ [s.inputNames[0] ?? 'input']: input })) as Record<string, { data: Float32Array }>
      return faceDecode(out, width, height, pre.k, FACE_INPUT)
    } finally {
      releaseLater()
    }
  }
  const next = queue.then(run, run)
  queue = next.catch(() => undefined)
  return next
}

export async function detectFaces(path: string): Promise<FaceDetectResult> {
  if (typeof path !== 'string' || !path || !existsSync(path)) return { ok: false, message: `找不到图片：${String(path)}` }
  const stat = statSync(path)
  const key = createHash('sha1').update(`${path}|${stat.size}|${stat.mtimeMs}|f${FACE_VERSION}`).digest('hex').slice(0, 16)
  const hit = memo.get(key)
  if (hit) return hit.ok ? { ...hit, cached: true } : hit
  const metaPath = join(projectCacheDir('matting'), `faces-${key}.json`)
  if (existsSync(metaPath)) {
    try {
      const cached = JSON.parse(readFileSync(metaPath, 'utf8')) as FaceDetectResult
      if (cached && cached.ok) {
        memo.set(key, cached)
        return { ...cached, cached: true }
      }
    } catch {
      // 坏了就重算
    }
  }
  const run = async (): Promise<FaceDetectResult> => {
    const started = Date.now()
    const work = tempWorkDir('kb-sticker', `face-${key}`)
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
          `scale=w='min(iw,${MAX_SIDE})':h='min(ih,${MAX_SIDE})':force_original_aspect_ratio=decrease:flags=area,format=rgba`,
          '-pix_fmt',
          'rgba',
          decoded
        ],
        undefined,
        { 阶段: '人脸检测解码', 源: path }
      )
      const png = PNG.sync.read(readFileSync(decoded))
      const s = await sessionOf()
      const ort = await (ortPromise as Promise<OrtModule>)
      const pre = facePreprocess(png.data, png.width, png.height, FACE_INPUT)
      const input = new ort.Tensor('float32', pre.data, [1, 3, FACE_INPUT, FACE_INPUT])
      const out = (await s.run({ [s.inputNames[0] ?? 'input']: input })) as Record<string, { data: Float32Array }>
      const faces = faceDecode(out, png.width, png.height, pre.k, FACE_INPUT)
      const result: FaceDetectResult = { ok: true, faces, width: png.width, height: png.height, ms: Date.now() - started }
      memo.set(key, result)
      try {
        writeFileSync(metaPath, JSON.stringify(result), 'utf8')
      } catch {
        // 缓存写不进去不要紧
      }
      mainCount(`face.detect.${faces.length ? 'found' : 'none'}`)
      mainLog('face', 'info', '人脸检测', { 源: path, 尺寸: `${png.width}x${png.height}`, 脸: faces.length, ms: result.ms })
      return result
    } catch (error) {
      mainError('face', '人脸检测失败', error, { 源: path })
      return { ok: false, message: `人脸检测没跑成：${error instanceof Error ? error.message : String(error)}` }
    } finally {
      releaseLater()
      await rm(work, { recursive: true, force: true }).catch(() => undefined)
    }
  }
  const next = queue.then(run, run)
  queue = next.catch(() => undefined)
  return next
}
