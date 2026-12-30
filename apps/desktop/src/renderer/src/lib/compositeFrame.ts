import { PreviewEngine, fontsReady, previewLog } from '@kb/preview-engine'
import { getTimeline, type Project } from '@kb/project-schema'
import { playheadOf, useEditor } from '../store'
import { isExportRunning } from './exportRender'
import { livePlayhead } from './playheadBus'
import { formatTimecode } from './time'

/**
 * 合成帧：时间线某一帧**完整合成后的画面**（字幕、包装、分屏、调色、多轨叠加全在里面）。
 *
 * ## 为什么不直接读预览画布
 *
 * - 预览画布上是**播放头那一帧**。想要右键点的那一帧，就得先挪播放头、等解码、再挪回来 ——
 *   用户看得见画面跳一下，正好碰上拖动还会取到半新半旧的画面；
 * - 预览走代理（低分辨率），拿给 AI 看细节、做封面底图都不够清楚；
 * - 预览窗口可能根本没开（停靠页签被关了）。
 *
 * 所以和导出走同一条路：离屏 canvas + 独立引擎 + `renderExportFrame`
 * （等所有源精确落到目标时间再合成），用完即销毁。代价是建一次引擎（几百毫秒），
 * 换来的是「和导出成片一模一样」的一帧。
 *
 * 导出正在进行时不另起引擎（两边抢解码器会拖慢导出，还会把导出的贴纸加载模式关掉），
 * 这时只在「要的正好是播放头那一帧」时退回读预览画布。
 */

export type CompositeFrameOptions = {
  /** 不传 = 当前时间线 */
  timelineId?: string
  /** 时间线帧号。不传 = 播放头 */
  frame?: number
  /** 输出最长边（像素）。不传 = 工程原尺寸 */
  maxSide?: number
  mime?: 'image/jpeg' | 'image/png'
  /** JPEG 质量 0..1 */
  quality?: number
  /** 不传 = store 里的工程；效果图用它渲染试剪工程（不经过 store，也不动预览面板） */
  project?: Project
}

export type CompositeFrame = {
  ok: true
  /** base64，不带 data: 前缀 */
  data: string
  mime: 'image/jpeg' | 'image/png'
  width: number
  height: number
  timelineId: string
  timelineName: string
  frame: number
  timeSec: number
  /** offscreen = 离屏引擎按导出口径渲染；preview = 退回读预览画布 */
  source: 'offscreen' | 'preview'
  /** 值得让用户知道的近似（有源没对齐、超出时间线末尾…） */
  notes: string[]
}

export type CompositeFrameResult = CompositeFrame | { ok: false; message: string }

/** 单帧渲染的超时。正常几百毫秒；卡死多半是某个源解不出来，不能让界面一直转圈。 */
const RENDER_TIMEOUT_MS = 20_000
/** 一批（多帧）的总时限：排在后面的右键取帧、封面取帧都在等它 */
const BATCH_DEADLINE_MS = 45_000

/**
 * 同一时间只跑一个离屏引擎。
 *
 * 连点几次右键菜单就会并发建好几个引擎，每个都占两个解码器 + 一个 WebGL 上下文，
 * 显存吃紧时后建的会直接拿不到上下文。排队跑，一个接一个。
 */
let queue: Promise<unknown> = Promise.resolve()

function enqueue<T>(job: () => Promise<T>): Promise<T> {
  const next = queue.then(job, job)
  queue = next.catch(() => undefined)
  return next
}

/** 「主时间线」00:12:05（第 305 帧） —— 给人和模型看的定位说明。 */
export function compositeFrameLabel(frame: Pick<CompositeFrame, 'timelineName' | 'frame' | 'timeSec'>, fps: number): string {
  return `「${frame.timelineName}」${formatTimecode(frame.frame, fps)}（${frame.timeSec.toFixed(2)} 秒，第 ${frame.frame} 帧）`
}

/** 时间线内容的末帧（最后一个片段的出点）。空时间线返回 0。 */
function contentEndFrame(project: Project, timelineId: string): number {
  const timeline = getTimeline(project, timelineId)
  let end = 0
  for (const clip of timeline.clips) {
    end = Math.max(end, clip.startFrame + Math.max(0, clip.outFrame - clip.inFrame))
  }
  return end
}

/** 把一张画布缩到最长边 maxSide 并编码。 */
export function encodeCanvas(
  source: HTMLCanvasElement,
  options: { maxSide?: number; mime?: 'image/jpeg' | 'image/png'; quality?: number } = {}
): { data: string; mime: 'image/jpeg' | 'image/png'; width: number; height: number } | null {
  const mime = options.mime ?? 'image/jpeg'
  const longest = Math.max(source.width, source.height)
  const scale = options.maxSide && longest > options.maxSide ? options.maxSide / longest : 1
  let target = source
  if (scale < 1 || mime === 'image/jpeg') {
    target = document.createElement('canvas')
    target.width = Math.max(2, Math.round(source.width * scale))
    target.height = Math.max(2, Math.round(source.height * scale))
    const ctx = target.getContext('2d')
    if (!ctx) return null
    if (mime === 'image/jpeg') {
      // JPEG 没有透明通道：透明处默认变黑，先铺一层黑底让结果确定（合成帧本来也是黑底）
      ctx.fillStyle = '#000000'
      ctx.fillRect(0, 0, target.width, target.height)
    }
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(source, 0, 0, target.width, target.height)
  }
  const url = target.toDataURL(mime, options.quality ?? 0.86)
  const comma = url.indexOf(',')
  if (comma < 0) return null
  return { data: url.slice(comma + 1), mime, width: target.width, height: target.height }
}

class RenderTimeout extends Error { }

function withTimeout<T>(work: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new RenderTimeout(message)), ms)
    work.then(
      (value) => {
        window.clearTimeout(timer)
        resolve(value)
      },
      (error: unknown) => {
        window.clearTimeout(timer)
        reject(error)
      }
    )
  })
}

/** 退路：读预览画布（只在「要的就是播放头那一帧」时用）。 */
function grabPreviewCanvas(
  options: CompositeFrameOptions,
  base: { timelineId: string; timelineName: string; frame: number; fps: number },
  why: string
): CompositeFrameResult {
  const canvas = document.getElementById('kb-preview-canvas') as HTMLCanvasElement | null
  if (!canvas || canvas.width < 4) return { ok: false, message: `${why}，预览画布也没有内容` }
  if (!options.project || !PreviewEngine.isCanvasFrame(canvas, options.project, base.timelineId, base.frame)) {
    return { ok: false, message: `${why}，节目窗口尚未显示所请求的时间线和帧，请稍后再试` }
  }
  try {
    const encoded = encodeCanvas(canvas, options)
    if (!encoded) return { ok: false, message: '预览画布读不出画面' }
    return {
      ok: true,
      ...encoded,
      timelineId: base.timelineId,
      timelineName: base.timelineName,
      frame: base.frame,
      timeSec: base.frame / base.fps,
      source: 'preview',
      notes: [`${why}，这张取自预览画面（可能是代理画质）`]
    }
  } catch (error) {
    return { ok: false, message: `读预览画布失败：${error instanceof Error ? error.message : String(error)}` }
  }
}

/**
 * 渲染一帧合成画面。
 *
 * 失败不抛异常，返回 `{ ok:false, message }` —— 调用方（右键菜单、AI 工具、封面取帧）
 * 都只需要把 message 显示出来。
 */
export async function captureCompositeFrame(options: CompositeFrameOptions = {}): Promise<CompositeFrameResult> {
  const results = await queuedCapture({ ...options, frames: options.frame === undefined ? undefined : [options.frame] })
  return results[0] ?? { ok: false, message: '没有渲染出画面' }
}

/**
 * 一次渲染多帧（同一个离屏引擎连着渲，省掉每帧都建一次引擎的几百毫秒）。
 *
 * 结果和 frames 一一对应；某一帧失败不影响其它帧。
 */
export function captureCompositeFrames(
  options: Omit<CompositeFrameOptions, 'frame'> & { frames: number[] }
): Promise<CompositeFrameResult[]> {
  return queuedCapture(options)
}

async function queuedCapture(options: Omit<CompositeFrameOptions, 'frame'> & { frames?: number[] }): Promise<CompositeFrameResult[]> {
  // A render may wait behind another request. Resolve the project, timeline
  // and playhead when requested, before the user can switch editor tabs.
  const state = useEditor.getState()
  const project = options.project ?? state.project
  const timelineId = options.timelineId ?? project.activeTimelineId
  const frames = options.frames?.length ? [...options.frames] : [livePlayhead(timelineId, playheadOf(state, timelineId))]
  const run = { ...options, project, timelineId, frames }
  const stale = (): CompositeFrameResult[] => frames.map(() => ({ ok: false, message: '工程已切换，已取消原工程抓帧' }))
  const current = (): boolean => state.projectEpoch === useEditor.getState().projectEpoch
  return enqueue(async () => {
    if (!current()) return stale()
    const result = await captureNow(run)
    return current() ? result : stale()
  })
}

async function captureNow(
  options: Omit<CompositeFrameOptions, 'frame'> & { frames?: number[] }
): Promise<CompositeFrameResult[]> {
  const state = useEditor.getState()
  const project = options.project ?? state.project
  const timelineId = options.timelineId ?? project.activeTimelineId
  const timeline = project.timelines.find((item) => item.id === timelineId)
  if (!timeline) return [{ ok: false, message: '找不到这条时间线' }]
  const fps = Math.max(1, project.fps)
  const playhead = livePlayhead(timelineId, playheadOf(state, timelineId))
  const frames = (options.frames?.length ? options.frames : [playhead]).map((frame) => Math.max(0, Math.round(frame)))
  const end = contentEndFrame(project, timelineId)
  if (end === 0) return frames.map(() => ({ ok: false, message: `时间线「${timeline.name}」是空的，没有画面可取` }))
  const baseOf = (frame: number): { timelineId: string; timelineName: string; frame: number; fps: number } => ({
    timelineId,
    timelineName: timeline.name,
    frame,
    fps
  })

  if (isExportRunning()) {
    return frames.map((frame) =>
      frame === playhead
        ? grabPreviewCanvas(options, baseOf(frame), '正在导出成片')
        : { ok: false, message: '正在导出成片，导出结束后再取这一帧（或把播放头移到这一帧再取）' }
    )
  }

  const started = performance.now()
  const shared: string[] = []
  let engine: PreviewEngine | null = null
  const results: CompositeFrameResult[] = []
  try {
    await fontsReady()
    const canvas = document.createElement('canvas')
    canvas.width = project.width
    canvas.height = project.height
    engine = new PreviewEngine(
      canvas,
      project,
      (filePath) => window.desktop.toMediaUrl(filePath),
      () => undefined,
      undefined,
      timelineId,
      // silent：不混音、不接管全局卡点解析器（和导出一样，见 exportRender 的说明）
      { depth: 0 }
    )
    // 原始文件而不是代理：给 AI 看细节、给封面当底图都要清楚
    engine.setUseOriginalSources(true)
    /**
     * 一帧超时之后，这个引擎就不能再用了。
     *
     * renderExportFrame 不可重入：超时的那一帧还在后台等解码器，这时接着渲下一帧，两次渲染会
     * 互相抢解码器、交错改导出标记、往同一张画布上画。而且卡住的通常是某个解不了的源，
     * 后面几帧大概率一样卡 —— 6 帧就是 2 分钟，其它取帧全在队列里干等。所以一次超时就收手。
     */
    let stalled = ''
    const deadline = started + BATCH_DEADLINE_MS
    for (const frame of frames) {
      const notes = [...shared]
      if (frame >= end) notes.push('这一帧在时间线内容末尾之后，画面可能是黑的')
      if (stalled || performance.now() > deadline) {
        results.push({ ok: false, message: stalled || '这一批合成帧总耗时超限，剩下的没有渲染' })
        continue
      }
      try {
        const stale = await withTimeout(
          engine.renderExportFrame(frame),
          RENDER_TIMEOUT_MS,
          `渲染第 ${frame} 帧超时（${RENDER_TIMEOUT_MS / 1000} 秒）`
        )
        if (stale.length) notes.push('有素材没能精确对齐到这一帧（画面可能差一两帧）')
        const encoded = encodeCanvas(canvas, options)
        if (!encoded) {
          results.push({ ok: false, message: '合成画面编码失败' })
          continue
        }
        results.push({
          ok: true,
          ...encoded,
          timelineId,
          timelineName: timeline.name,
          frame,
          timeSec: frame / fps,
          source: 'offscreen',
          notes
        })
      } catch (error) {
        previewLog.warn('composite', '离屏合成帧失败', {
          frame,
          detail: error instanceof Error ? error.message : String(error)
        })
        if (error instanceof RenderTimeout) stalled = `前面第 ${frame} 帧渲染超时（多半有素材解不出来），后面的帧没有再渲染`
        results.push(
          frame === playhead
            ? grabPreviewCanvas(options, baseOf(frame), '离屏渲染失败')
            : { ok: false, message: `第 ${frame} 帧渲染失败：${error instanceof Error ? error.message : String(error)}` }
        )
      }
    }
    previewLog.info('composite', '合成帧已渲染', {
      timeline: timeline.name,
      帧: frames.slice(0, 8),
      成功: results.filter((item) => item.ok).length,
      ms: Math.round(performance.now() - started)
    })
    return results
  } catch (error) {
    // 引擎都没建起来（显存不够拿不到 WebGL 上下文之类）：要的是播放头那帧就退回预览画布，总比什么都没有强
    previewLog.warn('composite', '离屏合成引擎建不起来', {
      detail: error instanceof Error ? error.message : String(error)
    })
    const message = `合成帧渲染失败：${error instanceof Error ? error.message : String(error)}`
    return frames.map((frame, index) =>
      results[index] ?? (frame === playhead ? grabPreviewCanvas(options, baseOf(frame), '离屏渲染失败') : { ok: false, message })
    )
  } finally {
    // 引擎持有解码器 + WebGL 上下文 + 中间画布，不销毁会一直占显存
    engine?.dispose()
  }
}

/**
 * 读一张磁盘上的图片并缩放编码（拖进对话框、封面导入用）。
 *
 * 走媒体协议加载，和预览、封面底图同一条路，所以不会污染画布。
 */
export function loadImageFile(
  path: string,
  options: { maxSide?: number; mime?: 'image/jpeg' | 'image/png'; quality?: number } = {}
): Promise<{ data: string; mime: 'image/jpeg' | 'image/png'; width: number; height: number } | null> {
  return new Promise((resolve) => {
    const image = new Image()
    image.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(2, image.naturalWidth)
      canvas.height = Math.max(2, image.naturalHeight)
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        resolve(null)
        return
      }
      ctx.drawImage(image, 0, 0)
      try {
        resolve(encodeCanvas(canvas, options))
      } catch {
        resolve(null)
      }
    }
    image.onerror = () => resolve(null)
    // kb-media 对页面是跨源的：不带 crossOrigin 加载的图会污染画布，后面的 toDataURL 直接抛错
    image.crossOrigin = 'anonymous'
    image.src = window.desktop.toMediaUrl(path)
  })
}

/** 浏览器 Blob（剪贴板粘贴的截图）→ 缩放编码。 */
export function loadImageBlob(
  blob: Blob,
  options: { maxSide?: number; mime?: 'image/jpeg' | 'image/png'; quality?: number } = {}
): Promise<{ data: string; mime: 'image/jpeg' | 'image/png'; width: number; height: number } | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob)
    const image = new Image()
    const done = (value: ReturnType<typeof encodeCanvas>): void => {
      URL.revokeObjectURL(url)
      resolve(value)
    }
    image.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(2, image.naturalWidth)
      canvas.height = Math.max(2, image.naturalHeight)
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        done(null)
        return
      }
      ctx.drawImage(image, 0, 0)
      try {
        done(encodeCanvas(canvas, options))
      } catch {
        done(null)
      }
    }
    image.onerror = () => done(null)
    image.src = url
  })
}
