/**
 * 物体分割（贴纸抠图的「模型」档）：实景底 / 花底按颜色抠不了的物件图，用设置 → AI 抠像里下载过的**通用物体**分割模型抠
 * （BiRefNet Lite / General、IS-Net、BEN2、U²-NetP；人像专用的不用 —— 会把物件当背景）。
 *
 * 和 AI 抠像（mattingService：人像模型逐帧跑视频）分开：这里一张图跑一次，结果由 stickerCutout 按「源文件 + 模型」缓存。
 * 跑在主进程、CPU（和 mattingService 同一个做法）；会话留着 90 秒，连着抠几张贴纸不用每张重新加载模型。
 * 前后处理是纯函数，在 shared/objectSegment.ts（自检直接测）。
 */
import { existsSync, statSync } from 'node:fs'
import { basename } from 'node:path'
import { loadApiSettings } from './apiSettingsStore'
import { resolveMattingModelPath } from './localRuntime'
import { mainCount, mainError, mainLog, mainSpan } from './fileLog'
import { SEG_MODEL_NAMES, SEG_MODEL_ORDER, segFamily, segPostprocess, segPreprocess, segResizeMask, type SegFamily } from '../shared/objectSegment'

export type SegModelInfo = { id: string; name: string; family: SegFamily; path: string; bytes: number; mtimeMs: number }

/** 设置里的抠像模型目录下，按 SEG_MODEL_ORDER 找第一个下载过的通用物体模型；一个都没有返回 null */
export async function findSegModel(): Promise<SegModelInfo | null> {
  try {
    const settings = await loadApiSettings()
    const dir = settings.providers.matting.fields.modelDir?.trim() || ''
    if (!dir || !existsSync(dir)) return null
    for (const id of SEG_MODEL_ORDER) {
      const path = resolveMattingModelPath(dir, id)
      if (!path) continue
      const st = statSync(path)
      return { id, name: SEG_MODEL_NAMES[id] ?? id, family: segFamily(id), path, bytes: st.size, mtimeMs: st.mtimeMs }
    }
  } catch (error) {
    mainError('segment', '找物体分割模型失败', error)
  }
  return null
}

type OrtModule = typeof import('onnxruntime-node')
type Session = Awaited<ReturnType<OrtModule['InferenceSession']['create']>>

let ortPromise: Promise<OrtModule> | null = null
let live: { path: string; session: Session; timer: ReturnType<typeof setTimeout> | null } | null = null
/** 一次只跑一张（ORT 会话不是给并发 run 设计的；连着几张排队就行） */
let queue: Promise<unknown> = Promise.resolve()

async function ortOf(): Promise<OrtModule> {
  if (!ortPromise) {
    // 用 require 不用 import()：正式包把主进程编成 V8 字节码，字节码里的动态 import() 会直接报
    // 「A dynamic import callback was not specified」（节拍 / 深度 / 面部网格 / SAM 的 worker 一直是 require）
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    ortPromise = Promise.resolve().then(() => require('onnxruntime-node') as OrtModule).catch((error: unknown) => {
      ortPromise = null
      mainCount('segment.ortLoadFailed')
      mainError('segment', 'onnxruntime-node 加载失败，物体分割不可用', error)
      const detail = (error instanceof Error ? error.message : String(error)).split('\n')[0]?.trim().slice(0, 300) || '未知错误'
      throw new Error(`推理引擎 onnxruntime-node 加载失败，物体分割用不了：${detail}。引擎随软件一起安装，不需要单独下载；重新安装软件一般能修好`)
    })
  }
  return ortPromise
}

async function sessionFor(model: SegModelInfo): Promise<Session> {
  if (live && live.path === model.path) {
    if (live.timer) clearTimeout(live.timer)
    live.timer = null
    return live.session
  }
  if (live) {
    const old = live.session
    live = null
    await old.release().catch(() => undefined)
  }
  const ort = await ortOf()
  const session = await mainSpan('segment:createSession', () => ort.InferenceSession.create(model.path, { executionProviders: ['cpu'] }), {
    slowMs: 20_000,
    data: { model: basename(model.path) }
  })
  mainLog('segment', 'info', '物体分割模型已加载', { model: model.id, 文件: basename(model.path), 字节: model.bytes, inputNames: session.inputNames, outputNames: session.outputNames })
  live = { path: model.path, session, timer: null }
  return session
}

/** 用完 90 秒没人再用就放掉（BiRefNet 一个会话占几百 MB） */
function releaseLater(): void {
  if (!live) return
  if (live.timer) clearTimeout(live.timer)
  const mine = live
  mine.timer = setTimeout(() => {
    if (live !== mine) return
    live = null
    void mine.session.release().catch(() => undefined)
  }, 90_000)
}

/**
 * 跑一张：RGBA（width×height）→ 前景遮罩（0–255，同样大小）。
 * 输出取哪一个：IS-Net / U²-Net 第一个输出是最终结果（后面是各层的辅助输出）；BiRefNet 有多个输出时最后一个是最终结果。
 */
export async function segmentObject(rgba: Uint8Array, width: number, height: number, model: SegModelInfo): Promise<Uint8Array> {
  const run = async (): Promise<Uint8Array> => {
    const started = Date.now()
    const session = await sessionFor(model)
    try {
      const ort = await ortOf()
      const pre = segPreprocess(rgba, width, height, model.family)
      const input = new ort.Tensor('float32', pre.data, [1, 3, pre.size, pre.size])
      const inputName = session.inputNames[0] ?? 'input'
      const output = (await session.run({ [inputName]: input })) as Record<string, { data: Float32Array | number[]; dims?: readonly number[] }>
      const names = session.outputNames.filter((n) => output[n])
      const pick = model.family === 'birefnet' && names.length > 1 ? (names[names.length - 1] as string) : (names[0] ?? Object.keys(output)[0] ?? '')
      const tensor = output[pick]
      if (!tensor) throw new Error('模型没有输出遮罩')
      const raw = tensor.data instanceof Float32Array ? tensor.data : Float32Array.from(tensor.data)
      const dims = tensor.dims ?? []
      const mh = Number(dims[dims.length - 2]) || pre.size
      const mw = Number(dims[dims.length - 1]) || pre.size
      // 多通道的（[1, k, h, w]）取最后一个平面
      const plane = mw * mh
      const last = raw.length > plane && raw.length % plane === 0 ? raw.subarray(raw.length - plane) : raw
      const alpha = segResizeMask(segPostprocess(last, model.family), mw, mh, width, height)
      mainCount(`segment.run.${model.family}`)
      mainLog('segment', 'info', '物体分割完成', { model: model.id, 输入: `${width}x${height}`, 推理边长: pre.size, 输出: pick, 遮罩: `${mw}x${mh}`, ms: Date.now() - started })
      return alpha
    } finally {
      releaseLater()
    }
  }
  const next = queue.then(run, run)
  queue = next.catch(() => undefined)
  return next
}
