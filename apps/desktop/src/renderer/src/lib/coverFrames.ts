/**
 * 封面取帧：合成帧 / 片段帧 / 预览画面，落进工程缓存「封面」分类，返回可以当图层源的路径。
 *
 * 三种来源的区别：
 * - **合成帧**：时间线某一帧完整合成后的样子（字幕、包装、分屏都在），离屏按导出口径渲染；
 * - **片段帧**：某个片段自己的原始画面（不带任何包装），原分辨率 —— 做封面最常用的是这个，
 *   人像干净，文字自己在封面上重新排；
 * - **预览画面**：预览窗口当前显示的那一帧（可能是代理画质），最快，兜底用。
 *
 * 取到的图写进 `<工程>\缓存\封面\`，图层里存路径而不是 data URL：
 * 一张 4K 帧的 base64 有十几 MB，存在状态里每次撤销快照都要复制一份。
 */

import { getTimeline, type Asset, type Clip, type Project } from '@kb/project-schema'
import { PreviewEngine } from '@kb/preview-engine'
import { playheadOf, useEditor } from '../store'
import { captureCompositeFrame, encodeCanvas } from './compositeFrame'
import { livePlayhead } from './playheadBus'
import { formatTimecode } from './time'
import { uiWarn } from './uiLog'

export type CoverFrameSource = 'composite' | 'clip' | 'preview'

export const COVER_FRAME_SOURCES: Array<{ id: CoverFrameSource; label: string; hint: string }> = [
  { id: 'composite', label: '合成帧', hint: '播放头这一帧完整合成后的画面（字幕、包装、分屏都在）' },
  { id: 'clip', label: '片段帧', hint: '选中片段（没选就取播放头下最上层的画面片段）自己的原始画面，原分辨率、不带包装' },
  { id: 'preview', label: '预览画面', hint: '预览窗口当前显示的画面（可能是代理画质）' }
]

export type CoverFrameResult =
  | { ok: true; src: string; width: number; height: number; label: string }
  | { ok: false; message: string }

function stamp(frame: number, fps: number): string {
  return formatTimecode(frame, fps).replace(/:/g, '-')
}

/** 把一张图写进工程缓存「封面」分类；写失败退回 data URL（这次会话照样能用，只是不落盘） */
export async function persistCoverImage(data: string, mime: 'image/jpeg' | 'image/png', name: string): Promise<string> {
  const ext = mime === 'image/png' ? '.png' : '.jpg'
  try {
    const saved = await window.desktop.storageWriteFile({ category: 'cover', name: `${name}${ext}`, dataBase64: data })
    if (saved.ok && saved.path) return saved.path
    uiWarn('cover', '封面取帧落盘失败，改用内存里的图', { message: saved.message })
  } catch (error) {
    uiWarn('cover', '封面取帧落盘异常，改用内存里的图', { detail: error instanceof Error ? error.message : String(error) })
  }
  return `data:${mime};base64,${data}`
}

/**
 * 选中片段（在播放头下优先），否则播放头下最上层的画面片段。
 *
 * AI 工具可以显式指定 clipId（取这个片段）和 frame（时间线帧，代替播放头）。
 */
function clipForFrame(options: { frame?: number; clipId?: string; project?: Project } = {}): { clip: Clip; asset: Asset; srcSec: number; frame: number } | null {
  const state = useEditor.getState()
  const project = options.project ?? state.project
  const timelineId = project.activeTimelineId
  const timeline = getTimeline(project, timelineId)
  const fps = Math.max(1, project.fps)
  const playhead = options.frame ?? livePlayhead(timelineId, playheadOf(state, timelineId))
  const assetById = new Map(project.assets.map((asset) => [asset.id, asset] as const))
  const trackIndex = new Map(timeline.tracks.map((track, index) => [track.id, index] as const))
  const visual = (clip: Clip): Asset | null => {
    const asset = assetById.get(clip.assetId)
    if (!asset || (asset.kind !== 'video' && asset.kind !== 'image')) return null
    if (clip.hidden || clip.hasVideo === false) return null
    return asset
  }
  const covers = (clip: Clip): boolean => clip.startFrame <= playhead && playhead < clip.startFrame + (clip.outFrame - clip.inFrame)
  const pick = (clip: Clip, asset: Asset): { clip: Clip; asset: Asset; srcSec: number; frame: number } => {
    const duration = Math.max(1, clip.outFrame - clip.inFrame)
    // 播放头不在这个片段上（用户选了别处的片段）：取片段内离播放头最近的一帧
    const offset = Math.max(0, Math.min(duration - 1, playhead - clip.startFrame))
    return { clip, asset, srcSec: (clip.inFrame + offset) / fps, frame: clip.startFrame + offset }
  }
  if (options.clipId) {
    const wanted = timeline.clips.find((clip) => clip.id === options.clipId)
    const wantedAsset = wanted ? visual(wanted) : null
    return wanted && wantedAsset ? pick(wanted, wantedAsset) : null
  }
  // 显式给了时间点就按那个时间点找，不再优先「选中的片段」（选中的可能根本不在那个时间）
  const selected = options.frame === undefined ? timeline.clips.find((clip) => clip.id === state.selectedClipId) : undefined
  const selectedAsset = selected ? visual(selected) : null
  if (selected && selectedAsset) return pick(selected, selectedAsset)
  const under = timeline.clips
    .filter((clip) => covers(clip) && visual(clip))
    // 轨道列表里越靠上的轨道画面越在上层
    .sort((a, b) => (trackIndex.get(a.trackId) ?? 0) - (trackIndex.get(b.trackId) ?? 0))
  const top = under[0]
  const topAsset = top ? visual(top) : null
  return top && topAsset ? pick(top, topAsset) : null
}

/** 用 <video> 在原分辨率上取一帧。解不了的编码（部分 HEVC / ProRes）返回 null，调用方再走 ffmpeg */
function videoFrameAt(path: string, sec: number, timeoutMs = 12_000): Promise<HTMLCanvasElement | null> {
  return new Promise((resolve) => {
    const video = document.createElement('video')
    video.muted = true
    video.preload = 'auto'
    // kb-media 跨源：不带 crossOrigin 的视频帧画进画布后读不回来（toDataURL 抛 SecurityError）
    video.crossOrigin = 'anonymous'
    let settled = false
    const finish = (canvas: HTMLCanvasElement | null): void => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      video.removeAttribute('src')
      video.load()
      resolve(canvas)
    }
    const timer = window.setTimeout(() => finish(null), timeoutMs)
    video.onerror = () => finish(null)
    video.onloadeddata = () => {
      const duration = Number.isFinite(video.duration) ? video.duration : sec + 1
      video.currentTime = Math.max(0, Math.min(sec, duration - 0.05))
    }
    video.onseeked = () => {
      if (!video.videoWidth || !video.videoHeight) {
        finish(null)
        return
      }
      const canvas = document.createElement('canvas')
      canvas.width = video.videoWidth
      canvas.height = video.videoHeight
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        finish(null)
        return
      }
      ctx.drawImage(video, 0, 0)
      finish(canvas)
    }
    video.src = window.desktop.toMediaUrl(path)
  })
}

/**
 * 按来源取一帧，落盘后返回图层可用的 src。
 *
 * frame（时间线帧）不传就用播放头；clipId 只对片段帧有意义。预览画面只能是播放头那一帧。
 */
export async function grabCoverFrame(
  source: CoverFrameSource,
  options: { frame?: number; clipId?: string; project?: Project } = {}
): Promise<CoverFrameResult> {
  const state = useEditor.getState()
  const project = options.project ?? state.project
  const fps = Math.max(1, project.fps)
  const timelineId = project.activeTimelineId
  const playhead = Math.max(0, Math.round(options.frame ?? livePlayhead(timelineId, playheadOf(state, timelineId))))

  if (source === 'composite') {
    const shot = await captureCompositeFrame({ project, timelineId, frame: playhead, mime: 'image/jpeg', quality: 0.92 })
    if (!shot.ok) return { ok: false, message: shot.message }
    const src = await persistCoverImage(shot.data, shot.mime, `合成帧-${stamp(playhead, fps)}`)
    return { ok: true, src, width: shot.width, height: shot.height, label: `合成帧 ${formatTimecode(playhead, fps)}` }
  }

  if (source === 'preview') {
    const canvas = document.getElementById('kb-preview-canvas') as HTMLCanvasElement | null
    if (!canvas || canvas.width < 4 || !PreviewEngine.isCanvasFrame(canvas, project, timelineId, playhead)) {
      return grabCoverFrame('composite', { project, frame: playhead })
    }
    const encoded = encodeCanvas(canvas, { mime: 'image/jpeg', quality: 0.92 })
    if (!encoded) return { ok: false, message: '预览画面读不出来' }
    const src = await persistCoverImage(encoded.data, encoded.mime, `预览帧-${stamp(playhead, fps)}`)
    return { ok: true, src, width: encoded.width, height: encoded.height, label: `预览帧 ${formatTimecode(playhead, fps)}` }
  }

  const found = clipForFrame({ project, frame: playhead, clipId: options.clipId })
  if (!found) {
    return {
      ok: false,
      message: options.clipId
        ? '找不到这个片段，或它不是视频 / 图片片段'
        : '这个时间点下没有画面片段：先选中一个视频 / 图片片段，或换一个有画面的时间点'
    }
  }
  const { asset, srcSec, frame } = found
  const label = `「${asset.name}」${formatTimecode(frame, fps)}`
  if (asset.kind === 'image') {
    // 图片素材本身就是那一帧，直接用原文件
    const size = { width: asset.width ?? project.width, height: asset.height ?? project.height }
    return { ok: true, src: asset.path, ...size, label }
  }
  const canvas = await videoFrameAt(asset.path, srcSec)
  if (canvas) {
    const encoded = encodeCanvas(canvas, { mime: 'image/jpeg', quality: 0.92 })
    if (encoded) {
      const src = await persistCoverImage(encoded.data, encoded.mime, `片段帧-${asset.name.replace(/\.[^.]+$/, '')}-${stamp(frame, fps)}`)
      return { ok: true, src, width: encoded.width, height: encoded.height, label }
    }
  }
  // 浏览器解不了这种编码：退回 ffmpeg 抽帧（720 宽）
  const fallback = await window.desktop
    .extractFrames({ assetId: asset.id, filePath: asset.path, timestampsSec: [srcSec] })
    .catch(() => null)
  const item = fallback?.ok ? fallback.frames[0] : undefined
  if (!item) return { ok: false, message: fallback?.message || '这个片段的画面取不出来' }
  const src = await persistCoverImage(item.base64, 'image/jpeg', `片段帧-${stamp(frame, fps)}`)
  return { ok: true, src, width: 720, height: Math.round((720 * project.height) / Math.max(1, project.width)), label: `${label}（720 宽）` }
}

const IMAGE_FILE = /\.(png|jpe?g|webp|bmp|gif|avif)$/i
const VIDEO_FILE = /\.(mp4|mov|m4v|mkv|webm|avi|flv|wmv|mts|m2ts|ts|3gp|mpg|mpeg)$/i

/** 读一张图的原始尺寸（加载失败返回 null） */
export function imageSize(src: string, timeoutMs = 10_000): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const image = new Image()
    const timer = window.setTimeout(() => resolve(null), timeoutMs)
    image.onload = () => {
      window.clearTimeout(timer)
      resolve(image.naturalWidth > 0 ? { width: image.naturalWidth, height: image.naturalHeight } : null)
    }
    image.onerror = () => {
      window.clearTimeout(timer)
      resolve(null)
    }
    // 和封面图片缓存同一种加载方式（CORS）：先用普通方式加载过同一个地址的话，
    // 浏览器可能拿缓存里那份不透明响应去答后面的 CORS 请求，封面上的图就加载失败
    if (!/^(data|blob):/i.test(src)) image.crossOrigin = 'anonymous'
    image.src = /^(data|blob|https?):/i.test(src) ? src : window.desktop.toMediaUrl(src)
  })
}

/**
 * 磁盘上的图片 / 视频 → 封面图层源。图片直接用原文件；视频取第 1 秒（太短就取中间）那一帧落盘。
 */
export async function coverSourceFromPath(path: string): Promise<CoverFrameResult> {
  const name = path.split(/[\\/]/).pop() || path
  if (IMAGE_FILE.test(path)) {
    const size = await imageSize(path)
    if (!size) {
      return {
        ok: false,
        message: `「${name}」读不出来（文件可能已移动或损坏；也可能不在允许读取的目录里 —— 把它拖进封面窗口、对话框，或先导入素材库）`
      }
    }
    return { ok: true, src: path, ...size, label: name }
  }
  if (VIDEO_FILE.test(path)) {
    const canvas = await videoFrameAt(path, 1)
    if (!canvas) {
      return {
        ok: false,
        message: `「${name}」的画面取不出来（编码可能不受支持，或文件不在允许读取的目录里；先导入素材库、拖到时间线上用「片段帧」）`
      }
    }
    const encoded = encodeCanvas(canvas, { mime: 'image/jpeg', quality: 0.92 })
    if (!encoded) return { ok: false, message: '画面编码失败' }
    const src = await persistCoverImage(encoded.data, encoded.mime, `素材帧-${name.replace(/\.[^.]+$/, '')}`)
    return { ok: true, src, width: encoded.width, height: encoded.height, label: name }
  }
  return { ok: false, message: `「${name}」不是图片或视频` }
}

/** 按图片自身比例算它在画布上的默认大小：宽占画布 60%（太高就按高 70% 收） */
export function fitImageBox(
  imgW: number,
  imgH: number,
  canvasW: number,
  canvasH: number,
  share = 0.6
): { w: number; h: number } {
  const aspect = Math.max(0.01, imgW / Math.max(1, imgH))
  let wPx = canvasW * share
  let hPx = wPx / aspect
  if (hPx > canvasH * 0.7) {
    hPx = canvasH * 0.7
    wPx = hPx * aspect
  }
  return { w: wPx / canvasW, h: hPx / canvasH }
}
