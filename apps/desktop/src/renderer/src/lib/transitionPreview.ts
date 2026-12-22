import { paintTransition, paintTransitionThumb, previewLog } from '@kb/preview-engine'
import type { TransitionPreviewInfo } from '../../../shared/transitionPreview'
import { uiAction, uiFail, uiOnce, uiWarn } from './uiLog'

/**
 * 转场缩略预览（真实素材版）：
 *
 * - 静态展示：用「前一段」尾帧 + 「后一段」首帧，按进度 0.5 画转场中间帧（不播）。
 * - 鼠标悬停：真的把两段素材播起来——前一段从尾段往前放、后一段从开头放，
 *   轮转一周 = 前一段独放 → 转场窗口（两边同时在走）→ 后一段独放。
 *   这一周同时被录成小分辨率 webm 落盘缓存，之后悬停直接播视频，秒开。
 * - 素材缺失时退回引擎自带色块缩略图，界面不会空白。
 */

const PREVIEW_W = 320
const PREVIEW_H = 180
/** 转场前的独放段 */
const LEAD_MS = 500
/** 转场窗口：两边素材都在走 */
const WINDOW_MS = 1600
/** 转场后的独放段 */
const TAIL_MS = 500
/** 一轮循环总时长（毫秒）；录制一轮就是这个长度 */
export const TRANSITION_PREVIEW_LOOP_MS = LEAD_MS + WINDOW_MS + TAIL_MS

type Source = { source: CanvasImageSource; w: number; h: number }
export type TransitionMaterials = { from: Source; to: Source }

type Side = { el: HTMLVideoElement; w: number; h: number; duration: number }

export type TransitionPreviewCycle = {
  /** 画布：不传就自己建一块 320×180（录制时用） */
  canvas: HTMLCanvasElement
  /** 就绪并开始播放（真实时间），返回时已经在走 */
  begin: () => Promise<void>
  /** 停止播放并释放 video */
  end: () => void
  /** 每画完一帧回调一次（录制时用它 requestFrame 并按时间收尾） */
  setFrameListener: (listener: ((elapsed: number) => void) | null) => void
}

let infoPromise: Promise<TransitionPreviewInfo> | null = null
let materialsPromise: Promise<TransitionMaterials | null> | null = null
let cachePromise: Promise<Map<string, string>> | null = null
const jobs = new Map<string, Promise<string | null>>()

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value
}

async function previewInfo(): Promise<TransitionPreviewInfo> {
  if (!infoPromise) {
    infoPromise = window.desktop
      .transitionPreviewInfo()
      .then((info) => {
        // ready=false 意味着后面所有悬停预览都会退回色块缩略图，只记一次即可
        if (!info.ready) {
          uiOnce('transition-not-ready', 'transition', 'warn', '转场预览素材不可用，将全程使用色块缩略图', {
            message: info.message,
            from: info.from,
            to: info.to
          })
        } else {
          uiAction('transition', '预览素材就绪', {
            from: info.from,
            to: info.to,
            cacheDir: info.cacheDir
          })
        }
        return info
      })
      .catch((error: unknown) => {
        uiFail('transition', '取转场预览素材信息失败', error)
        return {
          from: '',
          to: '',
          cacheDir: '',
          ready: false,
          message: '转场预览素材不可用'
        }
      })
  }
  return infoPromise
}

async function cacheFiles(): Promise<Map<string, string>> {
  if (!cachePromise) {
    cachePromise = window.desktop
      .transitionPreviewList()
      .then((entries) => {
        uiAction('transition', '已缓存的预览视频', { 数量: entries.length })
        return new Map(entries.map((entry) => [entry.id, entry.path]))
      })
      .catch((error: unknown) => {
        // 拿不到缓存清单 → 每次悬停都要重录，表现为「预览特别慢」
        uiFail('transition', '取预览缓存清单失败，每次悬停都要重录', error)
        return new Map<string, string>()
      })
  }
  return cachePromise
}

function makeVideo(filePath: string): HTMLVideoElement {
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.preload = 'auto'
  video.src = window.desktop.toMediaUrl(filePath)
  return video
}

function releaseVideo(video: HTMLVideoElement): void {
  try {
    video.pause()
  } catch {
    // ignore
  }
  video.removeAttribute('src')
  video.load()
}

function waitEvent(video: HTMLVideoElement, event: string, timeout = 5000): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false
    const done = (ok: boolean): void => {
      if (settled) return
      settled = true
      video.removeEventListener(event, handler)
      window.clearTimeout(timer)
      resolve(ok)
    }
    const handler = (): void => done(true)
    const timer = window.setTimeout(() => done(false), timeout)
    video.addEventListener(event, handler, { once: true })
  })
}

function seekVideo(video: HTMLVideoElement, time: number): Promise<void> {
  return new Promise((resolve) => {
    let settled = false
    const finish = (): void => {
      if (settled) return
      settled = true
      video.removeEventListener('seeked', finish)
      window.clearTimeout(timer)
      resolve()
    }
    const timer = window.setTimeout(finish, 1500)
    video.addEventListener('seeked', finish, { once: true })
    try {
      video.currentTime = Math.max(0, time)
    } catch {
      finish()
    }
  })
}

function drawContain(target: CanvasRenderingContext2D, item: Source): void {
  const cw = target.canvas.width
  const ch = target.canvas.height
  const scale = Math.min(cw / item.w, ch / item.h)
  const dw = item.w * scale
  const dh = item.h * scale
  target.drawImage(item.source, (cw - dw) / 2, (ch - dh) / 2, dw, dh)
}

function paintFrame(
  ctx: CanvasRenderingContext2D,
  id: string,
  progress: number,
  from: Source,
  to: Source
): void {
  const { width, height } = ctx.canvas
  // 每帧从干净画布开始：叠加类转场（漏光/粒子）不这样会糊在一起
  ctx.clearRect(0, 0, width, height)
  paintTransition(ctx, width, height, id, progress, 1, (target) => drawContain(target, from), (target) =>
    drawContain(target, to)
  )
}

/** 静态缩略用的两帧：前一段尾帧 + 后一段首帧（只用于不悬停时的中间帧展示）。 */
async function grabPosterFrame(filePath: string, where: 'start' | 'end'): Promise<Source | null> {
  if (!filePath) {
    uiWarn('transition', '取静态帧时没有素材路径', { where })
    return null
  }
  const video = makeVideo(filePath)
  const ready = await waitEvent(video, 'loadeddata')
  if (!ready) {
    // 5 秒都没 loadeddata：文件不存在（协议 404）或编码不支持
    uiWarn('transition', '素材 5 秒内没有就绪，静态缩略图会退回色块', { filePath, where })
    releaseVideo(video)
    return null
  }
  const duration = Number.isFinite(video.duration) ? video.duration : 0
  const target = where === 'end' ? Math.max(0, duration - 0.06) : Math.min(0.06, duration / 2 || 0)
  if (Math.abs(video.currentTime - target) > 0.001) await seekVideo(video, target)
  if (video.readyState < 2) await waitEvent(video, 'loadeddata', 2000)
  const w = video.videoWidth || PREVIEW_W
  const h = video.videoHeight || PREVIEW_H
  // 素材可能是 2K/4K，取帧时先降到 640 宽：位图更小、后画更快，比例不变
  const scale = Math.min(1, (PREVIEW_W * 2) / w)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(2, Math.round(w * scale))
  canvas.height = Math.max(2, Math.round(h * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    uiWarn('transition', '拿不到 2d 上下文，无法取静态帧')
    releaseVideo(video)
    return null
  }
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
  releaseVideo(video)
  try {
    const bitmap = await createImageBitmap(canvas)
    previewLog.debug('ui:transition', '静态帧已取到', {
      where,
      源尺寸: `${w}x${h}`,
      位图尺寸: `${canvas.width}x${canvas.height}`
    })
    return { source: bitmap, w, h }
  } catch (error) {
    uiFail('transition', '静态帧转位图失败', error, { where, filePath })
    return null
  }
}

export async function loadTransitionMaterials(): Promise<TransitionMaterials | null> {
  if (!materialsPromise) {
    materialsPromise = (async () => {
      const info = await previewInfo()
      if (!info.ready) return null
      const [from, to] = await Promise.all([
        grabPosterFrame(info.from, 'end'),
        grabPosterFrame(info.to, 'start')
      ])
      if (!from || !to) {
        // 缺一边就整个退回色块缩略图，整面板的预览都会变样
        uiWarn('transition', '静态素材帧不全，全部转场缩略图退回色块', {
          有前一段帧: Boolean(from),
          有后一段帧: Boolean(to)
        })
        return null
      }
      uiAction('transition', '静态素材帧已就绪', {
        前一段: `${from.w}x${from.h}`,
        后一段: `${to.w}x${to.h}`
      })
      return { from, to }
    })()
  }
  return materialsPromise
}

/** 卡片静态缩略：真实素材的转场中间帧；素材缺失时退回引擎自带色块缩略图。 */
export function paintTransitionPoster(
  ctx: CanvasRenderingContext2D,
  id: string,
  materials: TransitionMaterials | null
): void {
  if (!materials) {
    paintTransitionThumb(ctx, id, ctx.canvas.width, ctx.canvas.height)
    return
  }
  paintFrame(ctx, id, 0.5, materials.from, materials.to)
}

/**
 * 建一个"真的在播"的转场循环：两段素材按真实时间走，
 * 进度按 前段独放 → 转场窗口 → 后段独放 循环。
 */
export async function createTransitionPreviewCycle(
  id: string,
  canvas?: HTMLCanvasElement
): Promise<TransitionPreviewCycle | null> {
  const info = await previewInfo()
  if (!info.ready) {
    previewLog.debug('ui:transition', '素材未就绪，跳过预览循环', { id })
    return null
  }
  const target = canvas ?? document.createElement('canvas')
  if (!canvas) {
    target.width = PREVIEW_W
    target.height = PREVIEW_H
  }
  const ctx = target.getContext('2d')
  if (!ctx) {
    uiWarn('transition', '拿不到 2d 上下文，预览循环无法建立', { id })
    return null
  }

  const fromEl = makeVideo(info.from)
  const toEl = makeVideo(info.to)
  const [fromReady, toReady] = await Promise.all([
    waitEvent(fromEl, 'loadeddata'),
    waitEvent(toEl, 'loadeddata')
  ])
  if (!fromReady || !toReady) {
    uiWarn('transition', '两段素材没能同时就绪，悬停预览不可用', {
      id,
      前一段就绪: fromReady,
      后一段就绪: toReady
    })
    releaseVideo(fromEl)
    releaseVideo(toEl)
    return null
  }
  const from: Side = {
    el: fromEl,
    w: fromEl.videoWidth || PREVIEW_W,
    h: fromEl.videoHeight || PREVIEW_H,
    duration: Number.isFinite(fromEl.duration) ? fromEl.duration : 0
  }
  const to: Side = {
    el: toEl,
    w: toEl.videoWidth || PREVIEW_W,
    h: toEl.videoHeight || PREVIEW_H,
    duration: Number.isFinite(toEl.duration) ? toEl.duration : 0
  }

  let raf = 0
  let started = 0
  let stopped = false
  let listener: ((elapsed: number) => void) | null = null

  const rewind = async (): Promise<void> => {
    await Promise.all([
      seekVideo(from.el, Math.max(0, from.duration - (LEAD_MS + WINDOW_MS) / 1000)),
      seekVideo(to.el, 0)
    ])
    await Promise.all([
      from.el.play().catch(() => undefined),
      to.el.play().catch(() => undefined)
    ])
    started = performance.now()
  }

  const tick = (): void => {
    if (stopped) return
    const elapsed = performance.now() - started
    const progress = clamp01((elapsed - LEAD_MS) / WINDOW_MS)
    paintFrame(
      ctx,
      id,
      progress,
      { source: from.el, w: from.w, h: from.h },
      { source: to.el, w: to.w, h: to.h }
    )
    listener?.(elapsed)
    if (elapsed >= TRANSITION_PREVIEW_LOOP_MS) {
      // 一轮放完，回到起点接着循环（真实时间轴，不是静帧）
      void rewind()
    } else {
      raf = requestAnimationFrame(tick)
    }
  }

  return {
    canvas: target,
    begin: async () => {
      await rewind()
      stopped = false
      tick()
    },
    end: () => {
      stopped = true
      cancelAnimationFrame(raf)
      releaseVideo(from.el)
      releaseVideo(to.el)
    },
    setFrameListener: (next) => {
      listener = next
    }
  }
}

function pickMime(): string {
  const options = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
  for (const type of options) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)) return type
  }
  return 'video/webm'
}

/** 把一轮"真实播放"的转场录成小视频（320×180 webm）。 */
async function recordPreview(id: string): Promise<string | null> {
  const startedAt = performance.now()
  const cycle = await createTransitionPreviewCycle(id)
  if (!cycle) return null
  const stream = cycle.canvas.captureStream(0)
  const track = stream.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack | undefined
  if (!track) {
    uiWarn('transition', 'captureStream 没给出视频轨，无法录制预览', { id })
    cycle.end()
    return null
  }
  const chunks: BlobPart[] = []
  const mimeType = pickMime()
  let recorder: MediaRecorder
  try {
    recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 2_000_000 })
  } catch (error) {
    // MediaRecorder 不可用（缺编解码器）→ 悬停永远走现场绘制，明显更卡
    uiFail('transition', 'MediaRecorder 创建失败，预览无法缓存', error, { id, mimeType })
    cycle.end()
    for (const item of stream.getTracks()) item.stop()
    return null
  }
  recorder.ondataavailable = (event) => {
    if (event.data && event.data.size > 0) chunks.push(event.data)
  }
  recorder.onerror = (event) => {
    uiFail('transition', '录制过程出错', (event as unknown as { error?: unknown }).error, { id })
  }
  const stopped = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve()
  })
  cycle.setFrameListener((elapsed) => {
    track.requestFrame()
    if (elapsed >= TRANSITION_PREVIEW_LOOP_MS && recorder.state === 'recording') recorder.stop()
  })
  recorder.start()
  try {
    await cycle.begin()
    await stopped
  } catch (error) {
    uiFail('transition', '录制循环异常', error, { id })
  } finally {
    if (recorder.state !== 'inactive') recorder.stop()
    cycle.end()
  }
  for (const item of stream.getTracks()) item.stop()
  const blob = new Blob(chunks, { type: 'video/webm' })
  if (blob.size <= 0) {
    uiWarn('transition', '录出来是空的（0 字节），不写缓存', { id, 数据块数: chunks.length, mimeType })
    return null
  }
  const bytes = new Uint8Array(await blob.arrayBuffer())
  const path = await window.desktop
    .transitionPreviewWrite(id, bytes)
    .catch((error: unknown) => {
      uiFail('transition', '预览写入失败', error, { id, 字节: bytes.length })
      return ''
    })
  if (!path) {
    uiWarn('transition', '主进程没有返回缓存路径，本次录制作废', { id, 字节: bytes.length })
    return null
  }
  uiAction('transition', '预览已录制并缓存', {
    id,
    字节: bytes.length,
    KB: Math.round(bytes.length / 1024),
    mimeType,
    耗时ms: Math.round(performance.now() - startedAt)
  })
  const files = await cacheFiles()
  files.set(id, path)
  return window.desktop.toMediaUrl(path)
}

/** 拿到某个转场的预览视频地址；已缓存直接返回，否则现场录一轮（同一 id 只录一次）。 */
export async function ensureTransitionPreview(id: string): Promise<string | null> {
  const files = await cacheFiles()
  const cached = files.get(id)
  if (cached) return window.desktop.toMediaUrl(cached)
  const running = jobs.get(id)
  if (running) return running
  const job = recordPreview(id).finally(() => jobs.delete(id))
  jobs.set(id, job)
  return job
}

/** 预热：按顺序把还没缓存的转场预先录好，让悬停时秒播。串行执行，不抢渲染。 */
export function warmTransitionPreviews(ids: string[]): () => void {
  let canceled = false
  void (async () => {
    const files = await cacheFiles()
    const todo = ids.filter((id) => !files.has(id) && !jobs.has(id))
    // 预热是串行录制，几十个转场会跑很久；开工和收工各记一条便于判断「是不是还在忙」
    uiAction('transition', '开始预热预览', { 请求数: ids.length, 待录制: todo.length })
    const startedAt = performance.now()
    let done = 0
    let failed = 0
    for (const id of ids) {
      if (canceled) {
        uiAction('transition', '预热被取消', { 已完成: done, 剩余: todo.length - done })
        return
      }
      if (files.has(id) || jobs.has(id)) continue
      const path = await ensureTransitionPreview(id)
      if (path) done += 1
      else failed += 1
    }
    uiAction('transition', '预热完成', {
      成功: done,
      失败: failed,
      耗时秒: Math.round((performance.now() - startedAt) / 1000)
    })
  })()
  return () => {
    canceled = true
  }
}

export function forgetTransitionPreviewCache(): void {
  uiAction('transition', '清空预览缓存句柄（下次会重新读取素材与清单）')
  cachePromise = null
  infoPromise = null
  materialsPromise = null
}
