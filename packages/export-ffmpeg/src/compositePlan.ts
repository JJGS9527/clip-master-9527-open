import { getTimeline, normalizeFrameSize, type Project } from '@kb/project-schema'
import { getContentEndFrame } from '@kb/composition-graph'
import type { ExportSettings } from './settings'
import { buildScaleFilter, pixelFormatFilter } from './args'

/**
 * 「完整合成导出」的计划。
 *
 * 和 `planFfmpegExport`（快路径）的根本区别：快路径是**挑素材文件拼接**，
 * 所以时间线上一切靠渲染器合成的东西（效果、动效、贴纸、转场、字幕、多轨叠加、
 * 变换、关键帧、变速）都进不了成品。合成导出改成**逐帧渲染**：
 * 画面由渲染进程用预览引擎一帧一帧画出来，通过管道喂给 ffmpeg 编码。
 * 所见即所得，代价是慢得多（每帧都要精确 seek + 合成）。
 *
 * 这个文件只负责「算清楚要渲多少帧、渲多大、编码成什么」，
 * 渲染与管道分别在渲染进程和主进程里实现。
 */

export type CompositePlan = {
  timelineId: string
  timelineName: string
  /** 渲染画布尺寸 = 工程画幅。缩放交给 ffmpeg，保证和预览逐像素一致 */
  renderWidth: number
  renderHeight: number
  /** 成品尺寸（设置里没给就跟工程） */
  outputWidth: number
  outputHeight: number
  /** 成品帧率 */
  outputFps: number
  /** 渲染帧率 = 工程帧率。和成品帧率不同时由 ffmpeg 做帧率转换 */
  renderFps: number
  /** 一共要渲多少帧 */
  totalFrames: number
  totalSec: number
  /** 时间线内容本来到哪一帧结束（没裁尾时 = totalFrames） */
  contentEndFrame: number
  /** 按 `endFrame` 从末尾裁掉了多少帧（画面结束后只剩声音的那一段） */
  trimmedFrames: number
  /**
   * 滤镜链。尺寸需要变时是「缩放 + 补边/裁切 + 格式转换」，
   * 不需要变时只剩格式转换（`format=yuv420p`）—— 恒定非空。
   */
  scaleFilter: string
  /** 单帧原始数据的字节数（RGBA） */
  frameBytes: number
}

export function planCompositeExport(
  project: Project,
  settings: ExportSettings,
  timelineId?: string,
  options: {
    /**
     * 导出到这一帧为止（不含）。用来裁掉「画面已经结束、只剩配乐还在响」的尾巴 ——
     * 那一段导出来就是黑屏配声音。超过内容结束帧时按内容结束帧算。
     */
    endFrame?: number
  } = {}
): CompositePlan {
  const timeline = getTimeline(project, timelineId)
  const renderWidth = project.width
  const renderHeight = project.height
  const outputWidth = settings.width ?? project.width
  const outputHeight = settings.height ?? project.height
  const renderFps = Math.max(1, project.fps)
  const outputFps = settings.fps ?? renderFps
  /**
   * 总长 = 内容结束帧。以前用的是时间线的界面长度（至少 8 秒），
   * 5 秒的片子导出来末尾多 3 秒黑屏。
   */
  const contentEndFrame = Math.max(1, getContentEndFrame(project, timeline.id))
  const requestedEnd = Number.isFinite(options.endFrame) ? Math.max(1, Math.round(options.endFrame as number)) : undefined
  const totalFrames = requestedEnd !== undefined ? Math.min(contentEndFrame, requestedEnd) : contentEndFrame
  /**
   * 成品尺寸先收敛成偶数。
   *
   * `buildVideoArgs` 默认输出 `-pix_fmt yuv420p`，而 yuv420p 的色度按 2×2 取样 ——
   * 奇数尺寸 ffmpeg 会直接拒。新建工程的入口都过了 `normalizeFrameSize`，
   * 但存量工程（手改过 JSON、旧版本存档）完全可能是奇数，
   * 那时「尺寸相同所以不缩放」会让导出在最后一步才炸。
   */
  const finalWidth = normalizeFrameSize(outputWidth, outputWidth)
  const finalHeight = normalizeFrameSize(outputHeight, outputHeight)
  /**
   * 尺寸一致时不插 scale 滤镜。
   *
   * 不是为了省那点时间 —— `scale` 即便 1:1 也会走一遍重采样，
   * 对已经逐像素正确的画面来说只有损失没有收益。
   *
   * 但**色彩格式转换这一段不能省**：这条路的输入是 RGBA 裸数据，
   * RGB→YUV 必须发生，问题只在于它发生在哪里。留给编码器隐式做的话，
   * swscale 拿不到输出色彩空间、会按 BT.601 转 —— 那正是「成片发灰」的来源。
   * 所以不缩放时也要显式挂上所选的像素格式，把转换点固定在滤镜链里。
   */
  const needsScale = finalWidth !== renderWidth || finalHeight !== renderHeight
  return {
    timelineId: timeline.id,
    timelineName: timeline.name,
    renderWidth,
    renderHeight,
    outputWidth: finalWidth,
    outputHeight: finalHeight,
    outputFps,
    renderFps,
    totalFrames,
    totalSec: Number((totalFrames / renderFps).toFixed(3)),
    contentEndFrame,
    trimmedFrames: contentEndFrame - totalFrames,
    scaleFilter: needsScale
      ? buildScaleFilter(settings.scaleMode, finalWidth, finalHeight, settings.pixelFormat)
      : pixelFormatFilter(settings.pixelFormat),
    frameBytes: renderWidth * renderHeight * 4
  }
}
