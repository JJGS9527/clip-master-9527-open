/**
 * 联网视频的台标 / 水印 / 字带处理（文件和进程这半边）：抽帧 → overlayScan 认 → overlayFilterGraph 拼滤镜 → 一次编码。
 *
 * - 下载回来的段落（yt-dlp / 直链）：webMedia.cleanDownloadedVideo 里和「裁掉黑场 / 片尾」合成一次编码；
 * - Chrome 录屏：录完（已经去过黑边、裁过坏画面）再过一遍 applyOverlayFix，原地替换；
 * - 时间线上已有的老素材：audit_web_footage 调 cleanWebFootageFile，处理过的副本写在原文件旁边
 *   （分辨率不变、不裁边框 —— 时间线上的缩放和位置都是按原尺寸算的），渲染进程把素材换到副本上。
 *
 * 判断逻辑全在 overlayScan.ts（纯函数，tmp-audit/overlay/scan.cjs 离线标定）。
 */
import { existsSync } from 'node:fs'
import { copyFile } from 'node:fs/promises'
import { runFfprobeJson } from './ffmpeg'
import { mainCount, mainLog } from './fileLog'
import { grayFrames, trimFootageTo } from './footageCheck'
import { overlayFilterGraph, overlaySummary, planOverlayFix, scanOverlays, type OverlayRect } from './overlayScan'
import type { WebFootageCleanRequest, WebFootageCleanResult, WebMediaOverlayFix } from '../shared/webMedia'

type Rec = Record<string, unknown>
const rec = (value: unknown): Rec => (value && typeof value === 'object' ? (value as Rec) : {})

/**
 * 认得出的频道，台标在哪（归一化到去掉边框以后的画面）。来自 2026-10-12 那支片子的实测
 * （tmp-audit/overlay/scan.cjs：同一个频道十几段素材，认出来的框几乎重合）。
 * 只当提示用：提示框里得真有每帧都在的边缘才抹，这条上传没加台标就不动。
 */
const CHANNEL_LOGOS: Array<{ name: RegExp; boxes: OverlayRect[] }> = [
  // 右上角的公鸡 + 「BRITISH PATHÉ」两行字
  { name: /british\s*path[eé]/i, boxes: [{ x: 0.86, y: 0, w: 0.14, h: 0.31 }] },
  // AP 的白字黑底红杠角标（British Movietone 的片子由 AP 发行，也是这个角标）
  { name: /\bAP\b|AP\s*Archive|Associated\s*Press|British\s*Movietone/i, boxes: [{ x: 0.82, y: 0, w: 0.18, h: 0.22 }] },
  // 右上角半透明的「K」
  { name: /kinolibrary/i, boxes: [{ x: 0.82, y: 0.04, w: 0.12, h: 0.16 }] }
]

export function logoHints(channel: string | undefined): OverlayRect[] {
  if (!channel) return []
  return CHANNEL_LOGOS.filter((item) => item.name.test(channel)).flatMap((item) => item.boxes)
}

async function probeSize(path: string): Promise<{ width: number; height: number; durationSec: number } | null> {
  try {
    const info = rec(await runFfprobeJson(path))
    const streams = Array.isArray(info.streams) ? info.streams.map(rec) : []
    const video = streams.find((stream) => stream.codec_type === 'video')
    const width = Number(video?.width)
    const height = Number(video?.height)
    const durationSec = Number(rec(info.format).duration) || Number(video?.duration) || 0
    return width > 0 && height > 0 ? { width, height, durationSec } : null
  } catch {
    return null
  }
}

/** 抽帧参数：长边 384（1080p 的台标在小图上还有十几个像素），≤ 20 帧均匀铺满要用的那一段 */
const LONG_SIDE = 384
const MAX_FRAMES = 20

export type OverlayDetection = {
  /** -vf 滤镜图（可以直接当 trimFootageTo 的 crop 参数）；空串 = 不用处理 */
  filter: string
  /** 处理后的分辨率（去了边框会变小） */
  width: number
  height: number
  summary: WebMediaOverlayFix | null
}

/**
 * 认一个视频文件里的台标 / 水印 / 字带 / 边框，给出处理用的滤镜。
 * keep：只看要留下的那一段（黑场、片尾推荐那几帧没有台标，混进来会拉低「每帧都在」的比例）。
 */
export async function detectOverlays(
  path: string,
  options: { keep?: { fromSec: number; toSec: number }; channel?: string; keepBars?: boolean } = {}
): Promise<OverlayDetection | null> {
  const size = await probeSize(path)
  if (!size || size.width < 64 || size.height < 64) return null
  const from = Math.max(0, options.keep?.fromSec ?? 0)
  const to = options.keep?.toSec ?? size.durationSec
  const span = Math.max(0.5, (to || from + 1) - from)
  const even = (value: number): number => Math.max(2, Math.round(value / 2) * 2)
  const sw = size.width >= size.height ? LONG_SIDE : even((LONG_SIDE * size.width) / size.height)
  const sh = size.width >= size.height ? even((LONG_SIDE * size.height) / size.width) : LONG_SIDE
  const fps = Math.min(4, MAX_FRAMES / span)
  const trim = options.keep ? `trim=start=${from.toFixed(3)}:end=${to.toFixed(3)},setpts=PTS-STARTPTS,` : ''
  const started = Date.now()
  const frames = await grayFrames(path, `${trim}fps=${fps.toFixed(4)}`, sw, sh)
  const hints = logoHints(options.channel)
  const scan = scanOverlays(frames, sw, sh, { hints })
  const plan = planOverlayFix(scan, size.width, size.height, { keepBars: options.keepBars })
  const filter = overlayFilterGraph(plan, size.width, size.height)
  const summary = overlaySummary(plan)
  mainLog('webMedia', 'info', '画面叠加物体检', {
    file: path.split(/[\\/]/).pop(),
    帧: frames.length,
    ms: Date.now() - started,
    频道: options.channel || undefined,
    提示框: hints.length || undefined,
    边框: plan.crop ? `${plan.crop.w}x${plan.crop.h}` : undefined,
    抹掉: plan.erase.length ? plan.erase.map((box) => `${box.place}@${box.x},${box.y} ${box.w}x${box.h}`) : undefined,
    裁: plan.bandCrop ? plan.cut : undefined,
    中间水印: plan.center.length || undefined,
    动: scan.motion,
    说明: [...scan.notes, ...plan.notes]
  })
  if (filter) mainCount('webMedia.overlay.fix')
  return { filter, width: plan.crop?.w ?? size.width, height: plan.crop?.h ?? size.height, summary }
}

/** 录屏（已经裁过坏画面、去过黑边）再过一遍：有要处理的就原地重编一次。失败返回 null，原文件不动 */
export async function applyOverlayFix(
  path: string,
  channel = ''
): Promise<{ path: string; width: number; height: number; summary: WebMediaOverlayFix | null } | null> {
  const found = await detectOverlays(path, { channel }).catch(() => null)
  if (!found) return null
  if (!found.filter) return { path, width: found.width, height: found.height, summary: found.summary }
  const size = await probeSize(path)
  if (!size) return null
  const out = await trimFootageTo(path, { fromSec: 0, toSec: size.durationSec }, found.filter)
  if (!out) {
    mainLog('webMedia', 'warn', '去台标 / 水印的编码失败，保留原文件', { file: path.split(/[\\/]/).pop(), filter: found.filter.slice(0, 300) })
    return null
  }
  return { path: out.path, width: found.width, height: found.height, summary: found.summary }
}

/**
 * 时间线上的老素材去台标（audit_web_footage）：处理过的副本写在原文件旁边（`<名字>_clean.mp4`），出处旁注跟着复制。
 * 分辨率不变、不裁边框：时间线上这段的缩放和位置都是按原尺寸算的，换了尺寸画面就跑了。
 */
export async function cleanWebFootageFile(req: WebFootageCleanRequest): Promise<WebFootageCleanResult> {
  const path = typeof req?.path === 'string' ? req.path : ''
  if (!/\.(mp4|webm|mov|mkv)$/i.test(path) || !existsSync(path)) return { ok: false, message: '不是能读的视频文件' }
  if (/_clean\.(mp4|webm|mov|mkv)$/i.test(path)) return { ok: true, message: '已经处理过' }
  const found = await detectOverlays(path, { channel: req.channel, keepBars: true }).catch((error: unknown) => {
    mainLog('webMedia', 'warn', '画面叠加物体检失败', { file: path.split(/[\\/]/).pop(), error: String(error).slice(0, 200) })
    return null
  })
  if (!found) return { ok: false, message: '读不出画面，没查台标 / 水印' }
  const summary = found.summary ?? undefined
  if (!found.filter) {
    return { ok: true, message: summary?.centerMark ? '画面中间压着水印（没自动处理）' : '没发现台标 / 水印 / 字带', ...(summary ? { overlay: summary } : {}) }
  }
  if (req.dryRun) return { ok: true, message: summary?.notes.join('；') || '有要处理的台标 / 水印', ...(summary ? { overlay: summary } : {}) }
  const size = await probeSize(path)
  if (!size) return { ok: false, message: '读不出时长' }
  const dot = path.lastIndexOf('.')
  const stem = `${dot > 0 ? path.slice(0, dot) : path}_clean`
  const out = await trimFootageTo(path, { fromSec: 0, toSec: size.durationSec }, found.filter, stem, { keepSource: true })
  if (!out) return { ok: false, message: '去台标 / 水印的编码失败（编码器不可用？），素材没动' }
  if (existsSync(`${path}.source.json`)) await copyFile(`${path}.source.json`, `${out.path}.source.json`).catch(() => undefined)
  return { ok: true, message: summary?.notes.join('；') || '已处理', path: out.path, ...(summary ? { overlay: summary } : {}) }
}
