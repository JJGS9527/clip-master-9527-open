import type { ChildProcess } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { PNG } from 'pngjs'
import { buildRotoFile, encodeRotoFrame, ROTO_EXT, type RotoBox } from '../../../../packages/preview-engine/src/rotoCodec'
import { resolveMattingRequest, MATTING_NAMES } from '../shared/matting'
import { cancelSamVideo } from './samService'
import { algorithmMatting, cancelAlgorithmMatting } from './algorithmMatting'
import { customMatting } from './customMatting'
import { loadApiSettings } from './apiSettingsStore'
import { probeAsset } from './media'
import { FfmpegCancelledError, runFfmpeg, resolveBinaries } from './ffmpeg'
import { industrialPosterMask } from './industrialPosterMask'
import { resolveMattingModelWithFallback } from './localRuntime'
import { mainCount, mainError, mainLog, mainSpan } from './fileLog'
import { refineAlpha } from './mattingRefine'
import { MatteInference } from './matting/inference'
import { areaForModel, projectAlpha, refineOcclusion } from './occlusionEdge'
import { tempWorkDir } from './paths'
import { projectCacheDir } from './storage'
import type {
  MattingApplyRequest,
  MattingApplyResult,
  MattingHints,
  MattingProgress,
  MattingStroke
} from '../shared/matting'

type ProgressFn = (progress: MattingProgress) => void

function emit(onProgress: ProgressFn | undefined, patch: MattingProgress): void {
  try {
    onProgress?.(patch)
  } catch (error) {
    // 进度回调走 IPC，窗口关掉会抛；不能中断抠像本身
    mainLog('matting', 'debug', '进度回调失败（窗口可能已关闭）', {
      phase: patch.phase,
      detail: error instanceof Error ? error.message : String(error)
    })
  }
}

/**
 * 抠像结果落在工程缓存的「抠像」分类里（见 main/storage.ts）。
 * 请求带了工程目录就用它（老接口），否则用渲染进程推过来的当前工程；都没有就是未保存工程的缓存。
 */
function cacheRoot(projectDir?: string): string {
  return projectCacheDir('matting', projectDir)
}

function modelIdsFor(effectId: string): string[] {
  if (effectId === 'fx-modnet') return ['modnet-preview', 'modnet-preview-fp16', 'modnet-webcam']
  return [
    'birefnet-portrait-fp16',
    'birefnet-portrait',
    'birefnet-general-fp16',
    'birefnet-lite',
    'birefnet-matting',
    'birefnet-hr-matting',
    'birefnet-hr-general',
    'birefnet-general-244',
    'birefnet-dis',
    'birefnet-lite-fp16'
  ]
}

function inputSizeFor(effectId: string, modelPath: string): number {
  if (effectId === 'fx-modnet' || /modnet|lite/i.test(modelPath)) return 512
  return 1024
}

function sanitizeName(name: string): string {
  return name.replace(/[\\/:*?"<>|]+/g, '_').replace(/\s+/g, ' ').trim() || 'matted'
}

async function loadOrt() {
  try {
    // 用 require 不用 import()：正式包把主进程编成 V8 字节码，字节码里的动态 import() 会直接报
    // 「A dynamic import callback was not specified」（节拍 / 深度 / 面部网格 / SAM 的 worker 一直是 require）
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const ort = require('onnxruntime-node') as typeof import('onnxruntime-node')
    mainLog('matting', 'debug', 'onnxruntime-node 已加载')
    return ort
  } catch (error) {
    mainCount('matting.ortLoadFailed')
    mainError('matting', 'onnxruntime-node 加载失败，AI 抠像完全不可用', error, {
      提示: '常见原因：安装不完整（native 模块缺文件）、ABI 不匹配、缺少 VC++ 运行时'
    })
    // 提示里带上真正的原因：推理引擎是随软件装的，不是去 API 配置下载的东西
    const detail = (error instanceof Error ? error.message : String(error)).split('\n')[0]?.trim().slice(0, 300) || '未知错误'
    throw new Error(`推理引擎 onnxruntime-node 加载失败：${detail}。引擎随软件一起安装，不需要单独下载；重新安装软件一般能修好`)
  }
}

function readPng(path: string): { width: number; height: number; data: Buffer } {
  const png = PNG.sync.read(readFileSync(path))
  return { width: png.width, height: png.height, data: png.data }
}

function writePng(path: string, width: number, height: number, data: Buffer): void {
  const png = new PNG({ width, height })
  data.copy(png.data)
  writeFileSync(path, PNG.sync.write(png))
}

function resizeRgba(src: Buffer, sw: number, sh: number, dw: number, dh: number): Buffer {
  const dst = Buffer.alloc(dw * dh * 4)
  for (let y = 0; y < dh; y += 1) {
    const sy = Math.min(sh - 1, Math.floor(((y + 0.5) * sh) / dh))
    for (let x = 0; x < dw; x += 1) {
      const sx = Math.min(sw - 1, Math.floor(((x + 0.5) * sw) / dw))
      const si = (sy * sw + sx) * 4
      const di = (y * dw + x) * 4
      dst[di] = src[si]
      dst[di + 1] = src[si + 1]
      dst[di + 2] = src[si + 2]
      dst[di + 3] = src[si + 3]
    }
  }
  return dst
}

function letterboxToSquare(src: Buffer, sw: number, sh: number, size: number, preserveEdges = false): {
  square: Buffer
  padX: number
  padY: number
  dw: number
  dh: number
} {
  const scale = Math.min(size / sw, size / sh)
  const dw = Math.max(1, Math.round(sw * scale))
  const dh = Math.max(1, Math.round(sh * scale))
  const padX = Math.floor((size - dw) / 2)
  const padY = Math.floor((size - dh) / 2)
  const resized = preserveEdges && sw > dw && sh > dh ? areaForModel(src,sw,sh,dw,dh) : resizeRgba(src, sw, sh, dw, dh)
  const square = Buffer.alloc(size * size * 4, 0)
  for (let y = 0; y < dh; y += 1) {
    resized.copy(square, ((padY + y) * size + padX) * 4, y * dw * 4, (y + 1) * dw * 4)
  }
  return { square, padX, padY, dw, dh }
}

function sampleAlpha(
  alpha: Float32Array,
  aw: number,
  ah: number,
  x: number,
  y: number,
  asLogit: boolean
): number {
  const sx = Math.min(aw - 1, Math.max(0, x))
  const sy = Math.min(ah - 1, Math.max(0, y))
  const src = alpha[sy * aw + sx]
  if (asLogit) return 1 / (1 + Math.exp(-src))
  if (src > 1) return src / 255
  if (src < 0) return 1 / (1 + Math.exp(-src))
  return src
}

function applyLetterboxedAlpha(
  rgba: Buffer,
  alpha: Float32Array,
  width: number,
  height: number,
  size: number,
  padX: number,
  padY: number,
  dw: number,
  dh: number,
  asLogit: boolean
): void {
  const side = Math.round(Math.sqrt(alpha.length))
  const aw = side > 0 && side * side === alpha.length ? side : size
  const ah = aw
  for (let y = 0; y < height; y += 1) {
    const ly = padY + ((y + 0.5) * dh) / height - 0.5
    for (let x = 0; x < width; x += 1) {
      const lx = padX + ((x + 0.5) * dw) / width - 0.5
      const ax = Math.round((lx + 0.5) * (aw / size) - 0.5)
      const ay = Math.round((ly + 0.5) * (ah / size) - 0.5)
      rgba[(y * width + x) * 4 + 3] = Math.max(
        0,
        Math.min(255, Math.round(sampleAlpha(alpha, aw, ah, ax, ay, asLogit) * 255))
      )
    }
  }
}

function rgbToNchw(data: Buffer, width: number, height: number, mode: 'modnet' | 'birefnet'): Float32Array {
  const out = new Float32Array(3 * width * height)
  const mean = mode === 'birefnet' ? [0.485, 0.456, 0.406] : [0.5, 0.5, 0.5]
  const std = mode === 'birefnet' ? [0.229, 0.224, 0.225] : [0.5, 0.5, 0.5]
  const plane = width * height
  for (let i = 0; i < plane; i += 1) {
    const r = data[i * 4] / 255
    const g = data[i * 4 + 1] / 255
    const b = data[i * 4 + 2] / 255
    out[i] = (r - mean[0]) / std[0]
    out[plane + i] = (g - mean[1]) / std[1]
    out[plane * 2 + i] = (b - mean[2]) / std[2]
  }
  return out
}

function extractScale(effectId: string): number {
  return effectId === 'fx-modnet' ? 960 : 1280
}

import { localInference, withModel } from './modelResources'

/** 叫停了的任务（matting:cancel，按 jobId）：拆帧的 ffmpeg 当场杀掉，推理在下一帧之前停下，还在排队的轮到了直接返回 */
const cancelledJobs = new Set<string>()
const queuedJobs = new Set<string>()
const runningModels = new Map<string,MatteInference>()
const runningFfmpeg = new Map<string, ChildProcess>()

class MattingCancelled extends Error {
  constructor() {
    super('已取消')
  }
}

export function cancelMatting(jobId: unknown): boolean {
  if (typeof jobId !== 'string' || !jobId || !queuedJobs.has(jobId)) return false
  if (localInference.cancelKey('matting:' + jobId)) return true
  cancelledJobs.add(jobId)
  cancelAlgorithmMatting(jobId)
  cancelSamVideo(jobId)
  runningModels.get(jobId)?.cancel()
  const child = runningFfmpeg.get(jobId)
  if (child) {
    try {
      child.kill()
    } catch {
      // 已经退了
    }
  }
  mainLog('matting', 'info', '抠像任务被叫停', { jobId, 正在拆帧: Boolean(child) })
  return true
}

/** 一帧 alpha 里主体的外框（归一化 x0,y0,x1,y1）；一点主体都没有返回 null */
function alphaBox(alpha: Uint8Array, w: number, h: number): RotoBox | null {
  let x0 = w
  let y0 = h
  let x1 = -1
  let y1 = -1
  for (let y = 0; y < h; y += 1) {
    const row = y * w
    for (let x = 0; x < w; x += 1) {
      if (alpha[row + x] < 128) continue
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
    }
  }
  if (x1 < 0) return null
  return [x0 / w, y0 / h, (x1 + 1) / w, (y1 + 1) / h]
}

export async function applyMattingQueued(
  request: MattingApplyRequest,
  onProgress?: ProgressFn
): Promise<MattingApplyResult> {
  if (request.jobId) {
    if (queuedJobs.has(request.jobId)) return {ok:false,message:'抠像任务标识重复'}
    queuedJobs.add(request.jobId)
  }
  const id = request.jobId
  const options = resolveMattingRequest(request)
  const notify = (p: MattingProgress): void => emit(onProgress, id ? { ...p, jobId: id } : p)
  const check = (): void => {
    if (id && cancelledJobs.has(id)) throw new MattingCancelled()
  }
  const queue = { key: id ? 'matting:' + id : undefined, detail: basename(request.sourcePath) }
  try {
    // 纯算法不读取模型目录、不检测人脸。即使用户画了笔迹，失败时也只报告结果。
    if (options.aiMethod === 'algorithm') return await algorithmMatting(options, notify, check)
    let fallback = ''
    if (options.aiMethod === 'custom') {
      try {
        return await withModel('sam', queue, () => customMatting(options, notify, check))
      } catch (error) {
        check()
        if (error instanceof Error && error.name === 'AbortError') throw error
        const reason = error instanceof Error ? error.message : String(error)
        // 点、笔画和框有明确的语义，不能在失败时偷偷换成另一位主角。
        if (options.hints?.box || options.hints?.fg?.length || options.hints?.bg?.length) {
          return { ok: false, message: '自定义抠像未能完成，已保留指定区域。' + reason }
        }
        if (options.explicitModel) return { ok: false, message: '指定的自定义抠像未完成。' + reason }
        fallback = reason
        mainLog('matting', 'warn', '自定义抠像不可用，检查本机人像模型', { reason })
      }
    }
    check()
    if (!options.explicitModel) {
      const settings = await loadApiSettings()
      const dir = settings.providers.matting.fields.modelDir?.trim() || ''
      const preferred = options.effectId === 'fx-birefnet' ? 'fx-birefnet' : 'fx-modnet'
      options.effectId = preferred
      const other = preferred === 'fx-modnet' ? 'fx-birefnet' : 'fx-modnet'
      if (!dir || !resolveMattingModelWithFallback(dir, modelIdsFor(preferred))) {
        if (dir && resolveMattingModelWithFallback(dir, modelIdsFor(other))) {
          fallback ||= '本机未安装所选人像模型'
          options.effectId = other
        } else if (options.aiMethod !== 'custom') {
          check()
          const result = await withModel('sam', queue, () => customMatting(options, notify, check))
          return { ...result, fallback: '本机未安装所选人像模型', message: '已改用' + result.message }
        } else {
          return { ok: false, message: fallback + '，且未找到可用的人像模型。请在设置 → API 配置 → AI 抠像检查模型。' }
        }
      }
    }
    const method = options.effectId === 'fx-birefnet' ? 'birefnet' : 'modnet'
    if (fallback) notify({ phase: 'extract', percent: 0, message: fallback + '，已切换至 ' + MATTING_NAMES[method] })
    check()
    const result = await withModel('matting', queue, () => applyMatting(options, onProgress))
    if (result.asset) result.asset.mattingMethod = method
    return { ...result, method, ...(fallback ? { fallback, message: fallback + '，切换至 ' + MATTING_NAMES[method] + '。' + result.message } : {}) }
  } catch (error) {
    return {
      ok: false, cancelled: error instanceof MattingCancelled || (error instanceof Error && error.name === 'AbortError'),
      message: error instanceof Error ? error.message : String(error)
    }
  } finally {
    if (id) {
      queuedJobs.delete(id)
      cancelledJobs.delete(id)
    }
  }
}

/** 裁剪 RGBA 子图（用于 FocalClick 式局部推理）。 */
function cropRgba(
  rgba: Buffer,
  width: number,
  height: number,
  x0: number,
  y0: number,
  w: number,
  h: number
): Buffer {
  const out = Buffer.alloc(w * h * 4)
  for (let y = 0; y < h; y += 1) {
    const sy = Math.min(height - 1, y0 + y)
    const from = (sy * width + x0) * 4
    const to = y * w * 4
    rgba.copy(out, to, from, from + w * 4)
  }
  return out
}

/**
 * 自定义抠像：把用户的画笔/框选提示应用到模型输出的 alpha 上（交互式抠像的“约束细化”）。
 * · 前景笔 → 强制保留；背景笔 → 强制擦除（笔刷边缘柔和过渡）
 * · 矩形框选 → 框外一律擦除（自动框选约束）
 */
function applyMattingHints(
  rgba: Buffer,
  width: number,
  height: number,
  hints?: MattingHints
): void {
  if (!hints) return
  const radius = Math.max(0.004, hints.brush ?? 0.035) * Math.min(width, height)
  const paint = (strokes: MattingStroke[] | undefined, value: number): void => {
    if (!strokes?.length) return
    for (const stroke of strokes) {
      for (const [nx, ny] of stroke.points) {
        const cx = nx * width
        const cy = ny * height
        const r = Math.ceil(radius)
        for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(height, Math.ceil(cy + r)); y += 1) {
          for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(width, Math.ceil(cx + r)); x += 1) {
            const d = Math.hypot(x - cx, y - cy)
            if (d > r) continue
            const w = 1 - d / r
            const idx = (y * width + x) * 4 + 3
            rgba[idx] = Math.round(rgba[idx] * (1 - w) + value * 255 * w)
          }
        }
      }
    }
  }
  paint(hints.fg, 1)
  paint(hints.bg, 0)
  const box = hints.box
  if (box && box.w > 0.002 && box.h > 0.002) {
    const x0 = box.x * width
    const y0 = box.y * height
    const x1 = (box.x + box.w) * width
    const y1 = (box.y + box.h) * height
    for (let y = 0; y < height; y += 1) {
      const insideY = y >= y0 && y <= y1
      for (let x = 0; x < width; x += 1) {
        if (insideY && x >= x0 && x <= x1) continue
        rgba[(y * width + x) * 4 + 3] = 0
      }
    }
  }
}

async function applyMatting(
  request: MattingApplyRequest,
  rawProgress?: ProgressFn
): Promise<MattingApplyResult> {
  const startedAt = Date.now()
  const jobId = request.jobId ?? ''
  const roto = request.output === 'roto'
  const onProgress: ProgressFn | undefined = rawProgress ? (progress) => rawProgress(jobId ? { ...progress, jobId } : progress) : undefined
  const isCancelled = (): boolean => Boolean(jobId && cancelledJobs.has(jobId))
  const check = (): void => {
    if (isCancelled()) throw new MattingCancelled()
  }
  let work = ''
  const pendingOutputs: string[] = []
  const ffmpegControl = {
    onChild: (child: ChildProcess) => {
      if (jobId) runningFfmpeg.set(jobId, child)
    },
    cancelled: isCancelled
  }
  mainLog('matting', 'info', '收到抠像请求', {
    effectId: request.effectId,
    source: basename(request.sourcePath),
    path: request.sourcePath,
    startSec: request.startSec,
    durationSec: request.durationSec,
    fps: request.fps,
    hasAudio: request.hasAudio,
    projectDir: request.projectDir,
    出: roto ? '逐帧遮罩（.kbroto）' : '透明视频',
    jobId: jobId || undefined,
    提示笔画: {
      前景: request.hints?.fg?.length ?? 0,
      背景: request.hints?.bg?.length ?? 0,
      有框选: Boolean(request.hints?.box)
    },
    ...(request.refine ? { 边缘修整: request.refine } : {})
  })
  try {
    check()
    const settings = await loadApiSettings()
    const modelDir = settings.providers.matting.fields.modelDir?.trim() || ''
    if (!modelDir) {
      mainLog('matting', 'warn', '抠像模型目录未配置')
      throw new Error('请先在 API 配置里填写抠像模型目录并下载模型')
    }
    const modelPath = resolveMattingModelWithFallback(modelDir, modelIdsFor(request.effectId))
    if (!modelPath) {
      mainCount('matting.modelNotFound')
      mainLog('matting', 'warn', '找不到抠像模型', {
        effectId: request.effectId,
        modelDir,
        候选: modelIdsFor(request.effectId)
      })
      throw new Error(
        request.effectId === 'fx-modnet'
          ? '没有找到 MODNet 模型。请到 API 配置 → AI 抠像下载「MODNet（预览档）」'
          : '没有找到 BiRefNet 模型。请到 API 配置 → AI 抠像下载「BiRefNet Portrait」'
      )
    }
    if (!existsSync(request.sourcePath)) {
      mainCount('matting.sourceMissing')
      mainError('matting', '源素材文件不存在', undefined, { path: request.sourcePath })
      throw new Error(`找不到源素材：${request.sourcePath}`)
    }

    if (roto && request.effectId === 'fx-modnet' && request.posterAspect && /modnet-preview\.onnx$/i.test(modelPath)) {
      const { ffmpeg } = await resolveBinaries()
      if (!ffmpeg) throw Error('海报主讲需要 FFmpeg 解码原片')
      return await industrialPosterMask({
        request, model: modelPath, ffmpeg, cache: cacheRoot(request.projectDir), ort: await loadOrt(), check,
        progress: progress => emit(onProgress, progress)
      })
    }
    const alphaPlate = request.alphaPlate && request.effectId==='fx-modnet' && !roto
    const size = alphaPlate && /modnet-preview\.onnx$/i.test(modelPath) ? 320 : inputSizeFor(request.effectId, modelPath)
    const occlusion = request.depthOcclusion === true && !alphaPlate && !roto
    const cap = occlusion ? 1920 : alphaPlate ? 448 : extractScale(request.effectId)
    let inferenceSide = size
    /**
     * 抠像帧率跟工程走，上限 30。原来上限 24：30fps 的工程里抠出来的人是 24fps，
     * 每 4 帧重复一帧 —— 人物一动就一顿一顿的；文字在人物后方这类「抠像副本叠在原片上」的用法，
     * 副本和底下 30fps 的原片每隔几帧就错开一点，人物边缘出双影。60fps 工程按 30 抠（隔帧取，节奏均匀）。
     */
    const fps = Math.max(8, Math.min(30, Math.round(request.fps || 30)))
    if (fps !== Math.round(request.fps || 30)) {
      mainLog('matting', 'info', '抠像帧率被夹到 8~30 区间', { 请求: request.fps, 实际: fps })
    }
    work = tempWorkDir('kb-matting', randomUUID())
    const framesIn = join(work, 'in')
    const framesOut = join(work, 'out')
    await mkdir(framesIn, { recursive: true })
    await mkdir(framesOut, { recursive: true })
    mainLog('matting', 'debug', '抠像参数已确定', {
      model: basename(modelPath),
      modelPath,
      推理边长: size,
      拆帧上限: cap,
      fps,
      work
    })

    emit(onProgress, { phase: 'extract', percent: 4, message: '正在拆帧…' })
    await mainSpan(
      'matting:extractFrames',
      () =>
        runFfmpeg(
          [
            '-y',
            '-ss',
            Math.max(0, request.startSec).toFixed(3),
            '-t',
            Math.max(0.04, request.durationSec).toFixed(3),
            '-i',
            request.sourcePath,
            '-vf',
            `fps=${fps},scale=w='min(iw,${cap})':h='min(ih,${cap})':force_original_aspect_ratio=decrease:flags=lanczos`,
            // -t before -i stops on an input packet boundary. At fractional
            // frame durations that can yield one extra frame from the next cut.
            '-frames:v',
            String(Math.max(1, Math.ceil(request.durationSec * fps - 1e-6))),
            join(framesIn, 'frame_%06d.png')
          ],
          undefined,
          { 阶段: '抠像拆帧', 源: request.sourcePath },
          ffmpegControl
        ),
      { slowMs: 120_000, data: { fps, cap } }
    )
    if (jobId) runningFfmpeg.delete(jobId)
    check()

    const names = (await readdir(framesIn)).filter((name) => name.endsWith('.png')).sort()
    if (!names.length) {
      mainCount('matting.noFrames')
      mainError('matting', 'ffmpeg 拆帧成功但目录里没有 PNG，抠像无法继续', undefined, {
        framesIn,
        startSec: request.startSec,
        durationSec: request.durationSec
      })
      throw new Error('拆帧失败，没有得到画面')
    }
    mainLog('matting', 'info', '拆帧完成', {
      帧数: names.length,
      fps,
      预计秒: (names.length / fps).toFixed(1),
      /**
       * 把画质链路记下来。拆帧滤镜是 `min(iw, cap)` —— 只缩不放,
       * 所以成品分辨率 = min(源短边, 拆帧上限)。源要是个 540p 的代理,
       * 产出就永久是 540p,而这件事在界面上完全看不出来。
       */
      拆帧上限: cap,
      成品分辨率: `min(源尺寸, ${cap})`,
      源: basename(request.sourcePath)
    })

    emit(onProgress, { phase: 'infer', percent: 12, message: `正在加载 ${basename(modelPath)}…` })
    // output = roto：逐帧遮罩攒在内存里（一帧十几 KB），推完一次写成一个文件
    const rotoFrames: Uint8Array[] = []
    const rotoBoxes: Array<RotoBox | null> = []
    let rotoW = 0
    let rotoH = 0
    const model = new MatteInference()
    if (jobId) runningModels.set(jobId,model)
    try {
      const session = await mainSpan(
        'matting:createSession',
        () => model.open(modelPath,occlusion),
        { slowMs: 20_000, data: { model: basename(modelPath) } }
      )
      check()
      const inputName = session.inputNames[0] ?? 'input'
      const info = session
      if (info.shape.length===4) {
        const h=info.shape[2], w=info.shape[3]
        const fixedH=typeof h==='number' && h>0 ? h : 0
        const fixedW=typeof w==='number' && w>0 ? w : 0
        if (fixedH && fixedW && fixedH!==fixedW) {
          throw new Error(`抠像模型的固定输入为 ${fixedW}×${fixedH}，请选择方形输入的抠像模型`)
        }
        inferenceSide=fixedH||fixedW||size
      }
      // Only raise resolution on a dynamic graph. Fixed-shape model packs
      // keep their declared dimensions and still use source-guided edges.
      if (occlusion && /modnet-preview\.onnx$/i.test(modelPath) &&
          info.shape.length === 4 && info.shape.slice(2).every(d => typeof d !== 'number' || d < 1)) {
        inferenceSide = 640
      }
      let edgeHistory: ReturnType<typeof refineOcclusion> | undefined
      const mode = request.effectId === 'fx-modnet' || /modnet/i.test(modelPath) ? 'modnet' : 'birefnet'
      // 输入名/输出名对不上是「模型没有输出遮罩」的根因，必须先记下来
      mainLog('matting', 'info', 'ONNX 会话已建立', {
        model: basename(modelPath),
        模型字节: existsSync(modelPath) ? statSync(modelPath).size : -1,
        inputNames: session.inputNames,
        outputNames: session.outputNames,
        使用输入名: inputName,
        归一化模式: mode,
        执行后端: 'cpu',
        实际推理边长: inferenceSide,
        ...(occlusion ? { 细化模式: '原像素引导遮字' } : {})
      })
      const inferStart = Date.now()

      for (let i = 0; i < names.length; i += 1) {
        check()
        const src = readPng(join(framesIn, names[i]))
        // FocalClick 式局部推理：有矩形框选时只对框内（含 6% 余量）裁剪区域推理，
        // 再按源像素 1:1 把 alpha 贴回整帧——输入内容被放大，边界更准、速度也更快。
        const boxHint = request.hints?.box
        let inferData = src.data
        let inferW = src.width
        let inferH = src.height
        let cropX = 0
        let cropY = 0
        if (boxHint && boxHint.w > 0.02 && boxHint.h > 0.02) {
          const padX = boxHint.w * 0.06
          const padY = boxHint.h * 0.06
          const x0 = Math.max(0, Math.floor((boxHint.x - padX) * src.width))
          const y0 = Math.max(0, Math.floor((boxHint.y - padY) * src.height))
          const x1 = Math.min(src.width, Math.ceil((boxHint.x + boxHint.w + padX) * src.width))
          const y1 = Math.min(src.height, Math.ceil((boxHint.y + boxHint.h + padY) * src.height))
          if (x1 - x0 > 8 && y1 - y0 > 8) {
            inferW = x1 - x0
            inferH = y1 - y0
            cropX = x0
            cropY = y0
            inferData = cropRgba(src.data, src.width, src.height, x0, y0, inferW, inferH)
          }
        }
        const boxed = letterboxToSquare(inferData, inferW, inferH, inferenceSide, occlusion)
        const output = await model.run(rgbToNchw(boxed.square,inferenceSide,inferenceSide,mode),inferenceSide)
        check()
        if (occlusion) {
          projectAlpha(inferData, inferW, inferH, output, inferenceSide,
            boxed.padX, boxed.padY, boxed.dw, boxed.dh, mode === 'birefnet')
          edgeHistory = refineOcclusion(inferData, inferW, inferH, edgeHistory)
        } else applyLetterboxedAlpha(
          inferData,
          output,
          inferW,
          inferH,
          inferenceSide,
          boxed.padX,
          boxed.padY,
          boxed.dw,
          boxed.dh,
          mode === 'birefnet'
        )
        if (inferData !== src.data) {
          for (let y = 0; y < inferH; y += 1) {
            const from = y * inferW * 4
            const to = ((y + cropY) * src.width + cropX) * 4
            for (let x = 0; x < inferW; x += 1) {
              src.data[to + x * 4 + 3] = inferData[from + x * 4 + 3]
            }
          }
        }
        // 自定义抠像：应用画笔/框选提示（前景保留、背景擦除、框外擦除）
        applyMattingHints(src.data, src.width, src.height, request.hints)
        // 抠像效果条上的边缘修整（收缩 / 硬度 / 羽化，都是 0 时不动）
        refineAlpha(src.data, src.width, src.height, request.refine)
        if (roto) {
          // 只要 alpha：游程编码进逐帧遮罩（不写 PNG、不编码视频）
          const alpha = new Uint8Array(src.width * src.height)
          for (let p = 0; p < alpha.length; p += 1) alpha[p] = src.data[p * 4 + 3]
          const box = alphaBox(alpha, src.width, src.height)
          rotoFrames.push(encodeRotoFrame(alpha))
          rotoBoxes.push(box)
          rotoW = src.width
          rotoH = src.height
        } else {
          if(alphaPlate)for(let p=0;p<src.data.length;p+=4)src.data[p]=src.data[p+1]=src.data[p+2]=0
          writePng(join(framesOut, names[i]), src.width, src.height, src.data)
        }
        emit(onProgress, {
          phase: 'infer',
          percent: 12 + Math.round(((i + 1) / names.length) * (roto ? 84 : 70)),
          message: `正在抠像 ${i + 1}/${names.length}`
        })
        // 首帧单独记一条（含尺寸与裁剪区），之后每 20 帧记一条速度
        if (i === 0) {
          mainLog('matting', 'info', '首帧推理完成', {
            帧尺寸: `${src.width}x${src.height}`,
            推理区: `${inferW}x${inferH}`,
            裁剪偏移: `${cropX},${cropY}`,
            单帧ms: Date.now() - inferStart
          })
        } else if ((i + 1) % 20 === 0) {
          const elapsed = Date.now() - inferStart
          mainLog('matting', 'debug', '抠像进度', {
            已完成: i + 1,
            总数: names.length,
            平均单帧ms: Math.round(elapsed / (i + 1)),
            预计剩余秒: Math.round(((elapsed / (i + 1)) * (names.length - i - 1)) / 1000)
          })
        }
      }
      mainLog('matting', 'info', '全部帧推理完成', {
        帧数: names.length,
        总耗时ms: Date.now() - inferStart,
        平均单帧ms: Math.round((Date.now() - inferStart) / names.length)
      })
    } finally {
      if (jobId) runningModels.delete(jobId)
      await model.release().catch((error: unknown) => {
        mainLog('matting', 'warn', 'ONNX 会话释放失败（可能泄漏内存）', {
          detail: error instanceof Error ? error.message : String(error)
        })
      })
    }

    const outDir = cacheRoot(request.projectDir)
    await mkdir(outDir, { recursive: true })
    if (roto) {
      check()
      // 第 i 帧的素材时间：输入端 -ss 定位后 fps 滤镜从 startSec 起每 1/fps 出一帧
      const times = rotoFrames.map((_, i) => Number((Math.max(0, request.startSec) + i / fps).toFixed(4)))
      const lost = rotoBoxes.filter((box) => !box).length
      const ref = Math.max(0, rotoBoxes.findIndex(Boolean))
      const file = buildRotoFile(
        {
          v: 1,
          w: rotoW,
          h: rotoH,
          count: rotoFrames.length,
          times,
          boxes: rotoBoxes,
          scores: rotoBoxes.map((box) => (box ? 1 : 0)),
          ref,
          fps,
          ...(request.assetId ? { asset: request.assetId } : {}),
          source: request.sourcePath,
          ...(request.key ? { key: request.key } : {}),
          meta: { model: basename(modelPath), effectId: request.effectId }
        },
        rotoFrames
      )
      const digest = createHash('sha1')
        .update(`${request.sourcePath}|${request.startSec}|${request.durationSec}|${fps}|${request.effectId}|${request.key ?? ''}${request.refine ? `|${JSON.stringify(request.refine)}` : ''}`)
        .digest('hex')
        .slice(0, 10)
      const outPath = join(outDir, `aimatte-${digest}-${Date.now().toString(36)}${ROTO_EXT}`)
      pendingOutputs.push(outPath)
      await writeFile(outPath, file)
      check()
      pendingOutputs.length = 0
      mainLog('matting', 'info', 'AI 抠像逐帧遮罩已写好', {
        outPath,
        帧数: rotoFrames.length,
        尺寸: `${rotoW}x${rotoH}`,
        没有主体的帧: lost,
        字节: file.length,
        总耗时ms: Date.now() - startedAt
      })
      emit(onProgress, { phase: 'done', percent: 100, message: `抠像完成：${rotoFrames.length} 帧` })
      return {
        ok: true,
        message: `已抠好 ${rotoFrames.length} 帧`,
        roto: { path: outPath, count: rotoFrames.length, t0: times[0] ?? 0, t1: times[times.length - 1] ?? 0, fps, w: rotoW, h: rotoH, lost }
      }
    }
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
    const tag = request.effectId === 'fx-modnet' ? 'MODNet' : 'BiRefNet'
    const fileName = `${sanitizeName(request.sourceName)}-${tag}-${stamp}-${randomUUID().slice(0,8)}.webm`
    const outPath = join(outDir, fileName)
    check()
    pendingOutputs.push(outPath, outPath + '.json')

    emit(onProgress, { phase: 'encode', percent: 86, message: '正在合成透明视频…' })
    const encodeArgs = [
      '-y',
      '-framerate',
      String(fps),
      '-i',
      join(framesOut, 'frame_%06d.png')
    ]
    if (request.hasAudio) {
      encodeArgs.push(
        '-ss',
        Math.max(0, request.startSec).toFixed(3),
        '-t',
        Math.max(0.04, request.durationSec).toFixed(3),
        '-i',
        request.sourcePath,
        '-map',
        '0:v:0',
        '-map',
        '1:a:0?',
        '-c:a',
        'libopus',
        '-shortest'
      )
    }
    encodeArgs.push(
      '-c:v',
      'libvpx-vp9',
      ...(occlusion ? ['-deadline','good','-cpu-used','4','-threads','4','-row-mt','1']
        : alphaPlate ? ['-deadline','realtime','-cpu-used','5','-row-mt','1'] : []),
      '-pix_fmt',
      'yuva420p',
      '-auto-alt-ref',
      '0',
      '-b:v',
      '0',
      '-crf',
      occlusion ? '17' : '28',
      outPath
    )
    try {
      await mainSpan(
        'matting:encode',
        () => runFfmpeg(encodeArgs, undefined, { 阶段: '抠像编码', 带音频: request.hasAudio, 输出: outPath }, ffmpegControl),
        { slowMs: 180_000, data: { 帧数: names.length, hasAudio: request.hasAudio } }
      )
    } catch (error) {
      check()
      if (error instanceof FfmpegCancelledError || !request.hasAudio) throw error
      // 带音频编码失败 → 退化成无音频重编。原来这一步完全静默，
      // 用户拿到的抠像素材莫名没有声音，根本不知道发生过降级。
      mainCount('matting.encode.audioDropped')
      mainError('matting', '带音频编码失败，退化为「无音频」重新编码（产出素材会没有声音）', error, {
        outPath
      })
      emit(onProgress, { phase: 'encode', percent: 90, message: '音频编码失败，改为无声重编…' })
      await mainSpan(
        'matting:encodeNoAudio',
        () =>
          runFfmpeg(
            [
              '-y',
              '-framerate',
              String(fps),
              '-i',
              join(framesOut, 'frame_%06d.png'),
              '-c:v',
              'libvpx-vp9',
              '-pix_fmt',
              'yuva420p',
              '-auto-alt-ref',
              '0',
              '-b:v',
              '0',
              '-crf',
              occlusion ? '17' : '28',
              outPath
            ],
            undefined,
            { 阶段: '抠像编码（无音频兜底）', 输出: outPath },
            ffmpegControl
          ),
        { slowMs: 180_000 }
      )
    }

    if (jobId) runningFfmpeg.delete(jobId)
    check()
    const outBytes = existsSync(outPath) ? statSync(outPath).size : 0
    mainLog('matting', 'info', '透明视频已合成', {
      outPath,
      字节: outBytes,
      MB: Number((outBytes / 1048576).toFixed(2))
    })
    if (outBytes <= 0) {
      mainCount('matting.emptyOutput')
      mainError('matting', '编码报成功但输出文件为空', undefined, { outPath })
      throw new Error('抠像编码没有产出有效文件')
    }

    const probed = await probeAsset(outPath, request.fps)
    await writeFile(
      join(outDir, `${fileName}.json`),
      JSON.stringify(
        {
          effectId: request.effectId,
          modelPath,
          inferenceSide,
          ...(request.refine ? {refine:request.refine} : {}),
          ...(occlusion ? { occlusion: 'source-guided-v2', cap, crf: 17, fps } : {}),
          sourcePath: request.sourcePath,
          createdAt: new Date().toISOString()
        },
        null,
        2
      ),
      'utf8'
    )
    check()
    pendingOutputs.length = 0
    mainLog('matting', 'info', '抠像完成', {
      outPath,
      fileName,
      时长秒: probed.durationSec,
      尺寸: probed.width && probed.height ? `${probed.width}x${probed.height}` : undefined,
      hasAudio: Boolean(probed.hasAudio),
      总耗时ms: Date.now() - startedAt
    })
    emit(onProgress, { phase: 'done', percent: 100, message: `抠像完成：${fileName}` })
    return {
      ok: true,
      message: `已保存到 ${outPath}`,
      asset: {
        path: probed.path,
        name: `${sanitizeName(request.sourceName)} ${tag}抠像`,
        durationSec: probed.durationSec,
        durationFrames: probed.durationFrames,
        width: probed.width,
        height: probed.height,
        nativeFps: probed.nativeFps,
        hasAudio: Boolean(probed.hasAudio),
        // 上面编码用的就是 yuva420p，产物一定带透明通道（见 MattingApplyResult.asset.alpha）
        alpha: true
      }
    }
  } catch (error) {
    if (error instanceof MattingCancelled || error instanceof FfmpegCancelledError || isCancelled()) {
      mainLog('matting', 'info', '抠像已取消', { jobId, 耗时ms: Date.now() - startedAt })
      emit(onProgress, { phase: 'error', percent: 0, message: '已取消' })
      return { ok: false, cancelled: true, message: '已取消' }
    }
    const message = error instanceof Error ? error.message : '抠像失败'
    mainCount('matting.failed')
    mainError('matting', '抠像失败', error, {
      effectId: request.effectId,
      source: request.sourcePath,
      耗时ms: Date.now() - startedAt
    })
    emit(onProgress, { phase: 'error', percent: 0, message })
    return { ok: false, message }
  } finally {
    if (jobId) {
      queuedJobs.delete(jobId)
      cancelledJobs.delete(jobId)
      runningFfmpeg.delete(jobId)
    }
    // Intermediate source frames can be very large. Discard them on every
    // exit. Only the uniquely named output of this run may still be pending.
    for (const output of pendingOutputs) {
      await rm(output, {force:true}).catch((error: unknown) => {
        mainLog('matting', 'warn', '未能移除未完成的抠像产物', {output, detail:String(error)})
      })
    }
    if (work) {
      await rm(work, {recursive:true, force:true, maxRetries:3, retryDelay:100}).catch((error: unknown) => {
        mainLog('matting', 'warn', '抠像临时目录清理失败，磁盘上会残留大量 PNG', {
          work,
          detail: error instanceof Error ? error.message : String(error)
        })
      })
    }
  }
}

export function mattingCacheHint(projectDir?: string): string {
  return cacheRoot(projectDir)
}
