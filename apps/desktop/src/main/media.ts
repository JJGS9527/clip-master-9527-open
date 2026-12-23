import { existsSync, readdirSync, statSync, type Dirent } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { basename, extname, join } from 'node:path'
import { createId, type Asset, type AssetKind } from '@kb/project-schema'
import { parseGifTiming } from '../../../../packages/preview-engine/src/gifTiming'
import { runFfprobeJson } from './ffmpeg'
import { mainCount, mainError, mainLog, mainSpan } from './fileLog'
import { ALPHA_OVERLAY_MIN } from '../shared/canvasImage'
import { measureAlphaCoverage } from './imageAlpha'

export type FfprobeStream = {
  codec_type?: string
  codec_name?: string
  width?: number
  height?: number
  avg_frame_rate?: string
  duration?: string
  pix_fmt?: string
  bit_rate?: string
  sample_rate?: string
  channels?: number
  tags?: Record<string, string>
  side_data_list?: Array<{ rotation?: number | string }>
}
/**
 * 手机竖拍的视频常常是「1920×1080 + 显示矩阵转 -90°」：播放器（Chromium、ffmpeg 默认 autorotate）按转正后的样子出画面。
 * 素材表上的宽高要记转正后的，不然 AI 和版式按横屏去排（2026-12-10：9:16 的口播被剪成了 16:9）。
 * 和 proxyMedia.ts 的 quarterTurned 同一个判法（这里不能 import 它，proxyMedia 反过来引用本文件）。
 */
export function streamQuarterTurned(stream: FfprobeStream | undefined): boolean {
  if (!stream) return false
  const fromSide = stream.side_data_list?.find((entry) => entry.rotation !== undefined)?.rotation
  const deg = Number(fromSide ?? stream.tags?.rotate ?? 0)
  return Number.isFinite(deg) && Math.abs(Math.round(deg)) % 180 === 90
}

/**
 * 视频流带不带透明通道。
 *
 * VP9 alpha 的 WebM 在 ffprobe 里像素格式报的是 yuv420p（原生解码器不解 alpha），
 * 只有 Matroska 标签 alpha_mode=1 能看出来；ProRes 4444 / PNG / QuickTime Animation 这类直接体现在像素格式上。
 */
export function streamHasAlpha(stream: FfprobeStream | undefined): boolean {
  if (!stream) return false
  const tags = stream.tags ?? {}
  if (tags.alpha_mode === '1' || tags.ALPHA_MODE === '1') return true
  return /^(yuva|rgba|bgra|argb|abgr|gbrap|ya\d)/.test(stream.pix_fmt ?? '')
}

/**
 * 图片是不是**真的**透明（带 alpha 通道、而且确实有透明的地方）。
 *
 * 只看像素格式不够：截图、导出的海报很多是 RGBA PNG，但每个像素都不透明；无损 WebP 在 ffprobe 里一律报 argb ——
 * 标成透明的话 place_asset 会把它当叠加层摆，盖住下面的画面。所以像素格式带 alpha（或是可能带 tRNS 的调色板 PNG / GIF）时
 * 再真量一遍透明像素占比（imageAlpha.measureAlphaCoverage：ffmpeg 子进程缩小了量，不在主进程解码；和 AI 出透明图同一个阈值）。
 *
 * 量不出来（没有 ffmpeg、解码失败）时只有 RGBA 的 PNG 还按像素格式算透明，其余（WebP / TIFF / 调色板图）按不透明：
 * 宁可一张抠好的贴纸当普通图摆，也别让一张照片当透明叠加层盖住画面。
 * 以前图片一律不判：Qwen-Image 2.1 在画布里出的透明 PNG、用户拖进来的抠好的贴纸，进素材库都成了「不透明」。
 */
async function imageHasAlpha(filePath: string, stream: FfprobeStream | undefined): Promise<{ alpha: boolean; coverage?: number }> {
  const pixFmt = stream?.pix_fmt ?? ''
  const palette = /^pal8$/.test(pixFmt) && /\.(png|gif)$/i.test(filePath)
  if (!streamHasAlpha(stream) && !palette) return { alpha: false }
  const coverage = await measureAlphaCoverage(filePath)
  if (coverage == null) return { alpha: !palette && /\.png$/i.test(filePath) }
  return { alpha: coverage >= ALPHA_OVERLAY_MIN, coverage }
}

type FfprobeResult = {
  format?: { duration?: string; format_name?: string; bit_rate?: string; size?: string }
  streams?: FfprobeStream[]
}

const VIDEO_EXT = new Set(['.mp4', '.mov', '.mkv', '.webm', '.m4v', '.avi'])
// .ogg / .oga / .opus：随包的「无版权音效」全是 OGG（main/freeSfx.ts），要能导入、落音效轨
const AUDIO_EXT = new Set(['.mp3', '.wav', '.m4a', '.aac', '.flac', '.ogg', '.oga', '.opus'])
const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.tif', '.tiff'])
const SUBTITLE_EXT = new Set(['.srt', '.ass', '.ssa', '.vtt'])
const STILL_SECONDS = 5

const extList = (set: Set<string>): string[] => [...set].map((ext) => ext.slice(1))

/**
 * 「导入素材」对话框的文件类型，扩展名和上面 guessKind 认的是同一份。
 *
 * 第一项必须是「所有支持的文件」：Windows 的对话框默认只按第一项过滤。以前第一项是「媒体」
 * （只有音视频），打开对话框时字幕文件、图片都看不见，要手动切类型才找得到 —— 看上去就是「不能导入字幕」。
 */
export const IMPORT_DIALOG_FILTERS: Electron.FileFilter[] = [
  {
    name: '所有支持的文件',
    extensions: [...extList(VIDEO_EXT), ...extList(AUDIO_EXT), ...extList(IMAGE_EXT), ...extList(SUBTITLE_EXT)]
  },
  { name: '视频 / 音频', extensions: [...extList(VIDEO_EXT), ...extList(AUDIO_EXT)] },
  { name: '图像', extensions: extList(IMAGE_EXT) },
  { name: '字幕', extensions: extList(SUBTITLE_EXT) },
  { name: '全部文件', extensions: ['*'] }
]

/** 递归扫目录的深度上限。够覆盖「素材/项目A/镜头1」这种层级，又不至于在误选根目录时扫穿整个盘。 */
const MAX_SCAN_DEPTH = 8
/** 单次导入的文件数上限。防止误选一个几万文件的目录把 ffprobe 排到天荒地老。 */
const MAX_SCAN_FILES = 3000

function parseRate(rate?: string): number | undefined {
  if (!rate || rate === '0/0') return undefined
  const [a, b] = rate.split('/').map(Number)
  if (!a) return undefined
  if (!b) return a
  return a / b
}

export function guessKind(filePath: string): AssetKind | null {
  const ext = extname(filePath).toLowerCase()
  if (VIDEO_EXT.has(ext)) return 'video'
  if (AUDIO_EXT.has(ext)) return 'audio'
  if (IMAGE_EXT.has(ext)) return 'image'
  if (SUBTITLE_EXT.has(ext)) return 'subtitle'
  return null
}

function framesFromSeconds(seconds: number, fps: number): number {
  return Math.max(1, Math.round(Math.max(0, seconds) * fps))
}

/** 导入入口展开后的结果 */
export type MediaScan = {
  /** 待 ffprobe 的文件（已过滤掉不支持的扩展名） */
  files: string[]
  /**
   * 按**用户选中的那一层目录**分的组，目录名 → 该目录（含子目录）下的素材路径。
   *
   * 注意分组粒度：选中 `素材/项目A` 时，`项目A/镜头1/a.mp4` 归到「项目A」而不是「镜头1」。
   * 因为用户的心智是「我选了 3 个文件夹，要 3 条时间线」，子目录只是他自己的整理方式。
   */
  groups: Array<{ name: string; root: string; paths: string[] }>
  /** 扫到但扩展名不支持的文件，回报给用户免得他以为漏导了 */
  skipped: string[]
  /** 是否撞到文件数上限（撞到了要明确告诉用户，否则他只会觉得「少了一半」） */
  truncated: boolean
}

/** 递归收集一个目录下所有支持的媒体文件 */
function collectFromDir(dir: string, out: string[], skipped: string[], depth: number): boolean {
  if (depth > MAX_SCAN_DEPTH) {
    mainLog('media:import', 'warn', '目录层级超过上限，更深的内容没有扫描', { dir, 上限: MAX_SCAN_DEPTH })
    return true
  }
  let entries: Dirent[]
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch (error) {
    // 目录读不了（权限/占用）：这是「明明放了素材却一个都没导进来」的隐蔽原因
    mainCount('media.import.dirUnreadable')
    mainError('media:import', '目录不可读，已跳过', error, { dir })
    return false
  }
  // 名字排序：导入顺序要稳定，否则「顺序铺到时间线」的结果每次都不一样
  const sorted = entries.slice().sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN', { numeric: true }))
  for (const entry of sorted) {
    if (out.length >= MAX_SCAN_FILES) return true
    // 隐藏目录/文件（.git、.DS_Store、缩略图缓存）一律不看
    if (entry.name.startsWith('.')) continue
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (collectFromDir(full, out, skipped, depth + 1)) return true
      continue
    }
    if (!entry.isFile()) continue
    if (guessKind(full)) out.push(full)
    else skipped.push(full)
  }
  return out.length >= MAX_SCAN_FILES
}

/**
 * 把导入入口收到的路径展开成文件清单。
 *
 * 目录会被递归展开 —— 这是「拖一个文件夹进来什么都没发生」的修复点：
 * 以前 probeMany 直接把目录路径丢给 ffprobe，必然失败，然后只在错误列表里留一行字。
 *
 * 文件原样通过（不存在的留给 probeAsset 去报错，它的报错信息比这里全）。
 */
export function expandMediaInputs(inputs: string[]): MediaScan {
  const files: string[] = []
  const groups: Array<{ name: string; root: string; paths: string[] }> = []
  const skipped: string[] = []
  let truncated = false
  for (const raw of inputs) {
    const input = (raw ?? '').trim()
    if (!input) continue
    let isDir = false
    try {
      isDir = existsSync(input) && statSync(input).isDirectory()
    } catch (error) {
      mainError('media:import', '判断路径类型失败，按文件处理', error, { path: input })
    }
    if (!isDir) {
      files.push(input)
      continue
    }
    const found: string[] = []
    if (collectFromDir(input, found, skipped, 0)) truncated = true
    if (found.length) {
      // root：渲染层按它算出每个文件的子目录，在素材库里还原成同样的子文件夹
      groups.push({ name: basename(input) || input, root: input, paths: found })
      files.push(...found)
    } else {
      mainLog('media:import', 'warn', '目录里没有找到支持的媒体文件', { dir: input, 跳过数: skipped.length })
    }
  }
  if (groups.length || skipped.length || truncated) {
    mainLog('media:import', truncated ? 'warn' : 'info', '导入路径展开完成', {
      输入数: inputs.length,
      文件数: files.length,
      目录组: groups.map((item) => `${item.name}(${item.paths.length})`),
      不支持的文件数: skipped.length,
      撞上限: truncated,
      上限: MAX_SCAN_FILES
    })
  }
  return { files: files.slice(0, MAX_SCAN_FILES), groups, skipped, truncated }
}

function parseTimecodeToSec(value: string): number | null {
  const match = value.trim().match(/(\d+):(\d+):(\d+)[,.](\d+)/)
  if (!match) return null
  const hours = Number(match[1])
  const minutes = Number(match[2])
  const seconds = Number(match[3])
  const fraction = Number((match[4] + '000').slice(0, 3))
  return hours * 3600 + minutes * 60 + seconds + fraction / 1000
}

async function subtitleDurationSec(filePath: string): Promise<number> {
  const text = await readFile(filePath, 'utf8')
  let last = 0
  let arrowCount = 0
  let assCount = 0
  const arrow = text.matchAll(/(\d+:\d+:\d+[,.]\d+)\s*-->\s*(\d+:\d+:\d+[,.]\d+)/g)
  for (const item of arrow) {
    arrowCount += 1
    last = Math.max(last, parseTimecodeToSec(item[2]) ?? 0)
  }
  const ass = text.matchAll(/Dialogue:[^,]*,(\d+:\d+:\d+[,.]\d+),(\d+:\d+:\d+[,.]\d+)/g)
  for (const item of ass) {
    assCount += 1
    last = Math.max(last, parseTimecodeToSec(item[2]) ?? 0)
  }
  mainLog('media:probe', 'debug', '字幕时长解析', {
    file: basename(filePath),
    chars: text.length,
    srt条数: arrowCount,
    ass条数: assCount,
    末尾时间: Number(last.toFixed(3))
  })
  if (!arrowCount && !assCount) {
    // 一条都没解析出来：文件可能是别的编码或格式不对，退到静帧时长会让用户莫名其妙
    mainLog('media:probe', 'warn', '字幕文件里没有解析出任何时间轴，退回默认时长', {
      file: basename(filePath),
      默认秒: STILL_SECONDS,
      开头: text.slice(0, 120)
    })
    mainCount('media.subtitle.noCues')
  }
  return last > 0 ? last : STILL_SECONDS
}

/** GIF 读进来算帧时长的文件大小上限：和引擎 animatedImage.ts 一致（再大的引擎也只按静帧画） */
const GIF_TIMING_MAX_BYTES = 96 * 1024 * 1024

/**
 * 动图 GIF 播一遍多少秒；单帧 / 读不了 / 太大的返回 null（按静帧时长）。
 * 帧时长口径和引擎播放 GIF 用的是同一份（gifTiming.ts），时间线上的 GIF 片段按它循环播放。
 */
async function gifLoopSeconds(filePath: string): Promise<number | null> {
  if (extname(filePath).toLowerCase() !== '.gif') return null
  try {
    if (statSync(filePath).size > GIF_TIMING_MAX_BYTES) return null
    const timing = parseGifTiming(new Uint8Array(await readFile(filePath)))
    if (!timing || timing.durations.length <= 1 || timing.totalMs <= 0) return null
    return timing.totalMs / 1000
  } catch (error) {
    mainLog('media:probe', 'warn', 'GIF 帧时长读不出来，按静帧时长', {
      file: basename(filePath),
      原因: error instanceof Error ? error.message : String(error)
    })
    return null
  }
}

async function probeWithFfprobe(filePath: string, projectFps: number, kind: AssetKind): Promise<Asset> {
  const raw = (await runFfprobeJson(filePath)) as FfprobeResult
  const streams = raw.streams ?? []
  const video = streams.find((stream) => stream.codec_type === 'video')
  const audio = streams.find((stream) => stream.codec_type === 'audio')
  const probed = Number(video?.duration ?? raw.format?.duration ?? 0)
  /**
   * 图片在 ffprobe 里可能只有 1 帧（duration≈0.04s），必须固定为静帧时长，否则会变成 1 帧片段。
   * 动图 GIF 用它播一遍的时长（放上时间线仍至少 5 秒，短的循环播放；长的默认完整播一遍）。
   */
  const gifSeconds = kind === 'image' ? await gifLoopSeconds(filePath) : null
  const durationSec =
    kind === 'image' ? (gifSeconds ?? STILL_SECONDS) : Number.isFinite(probed) && probed > 0 ? probed : 0
  const imageAlpha = kind === 'image' ? await imageHasAlpha(filePath, video) : null
  const alpha = kind === 'video' ? streamHasAlpha(video) : Boolean(imageAlpha?.alpha)

  // 把 ffprobe 真正读到的东西完整记一条：后面所有「时长不对/尺寸不对/没声音」都要回来对这一行
  mainLog('media:probe', 'info', 'ffprobe 结果', {
    file: basename(filePath),
    kind,
    容器: raw.format?.format_name,
    流数: streams.length,
    视频编码: video?.codec_name,
    尺寸: video?.width && video?.height ? `${video.width}x${video.height}` : undefined,
    转了90度: streamQuarterTurned(video) || undefined,
    像素格式: video?.pix_fmt,
    透明通道: alpha || undefined,
    透明像素占比: imageAlpha?.coverage == null ? undefined : Number(imageAlpha.coverage.toFixed(4)),
    原生fps: parseRate(video?.avg_frame_rate),
    音频编码: audio?.codec_name,
    采样率: audio?.sample_rate,
    声道: audio?.channels,
    原始时长字段: { stream: video?.duration, format: raw.format?.duration },
    动图一遍秒数: gifSeconds ?? undefined,
    采用时长: durationSec,
    工程fps: projectFps
  })

  if (kind !== 'image' && durationSec <= 0) {
    mainCount('media.probe.noDuration')
    mainError('media:probe', '读不出时长，素材无法使用', undefined, {
      file: filePath,
      kind,
      streamDuration: video?.duration,
      formatDuration: raw.format?.duration,
      流数: streams.length
    })
    throw new Error(`无法读取时长：${basename(filePath)}`)
  }
  if (kind === 'video' && !video) {
    // 扩展名是视频但没有视频流：拖进时间线会得到一个画不出东西的片段
    mainLog('media:probe', 'warn', '扩展名是视频但没有视频流，只有音频', {
      file: basename(filePath),
      流类型: streams.map((item) => item.codec_type)
    })
    mainCount('media.probe.videoWithoutVideoStream')
  }
  return {
    id: createId('asset'),
    path: filePath,
    name: basename(filePath),
    kind,
    durationSec,
    durationFrames: framesFromSeconds(durationSec, projectFps),
    // 转 90° / 270° 的记转正后的宽高（见 streamQuarterTurned）
    width: streamQuarterTurned(video) ? video?.height : video?.width,
    height: streamQuarterTurned(video) ? video?.width : video?.height,
    nativeFps: parseRate(video?.avg_frame_rate),
    hasAudio: Boolean(audio),
    ...((kind === 'video' || kind === 'image') && alpha ? { alpha: true } : {})
  }
}

export async function probeAsset(filePath: string, projectFps: number): Promise<Asset> {
  return mainSpan(
    'media:probeAsset',
    async () => {
      const kind = guessKind(filePath)
      // 文件基本信息先落一条：路径存不存在、多大，是后面一切判断的前提
      let sizeBytes = -1
      try {
        const stat = statSync(filePath, { throwIfNoEntry: false })
        sizeBytes = stat?.isFile() ? stat.size : -1
      } catch (error) {
        mainError('media:probe', '读取文件属性失败', error, { file: filePath })
      }
      mainLog('media:probe', 'debug', '开始识别素材', {
        file: basename(filePath),
        path: filePath,
        kind,
        存在: sizeBytes >= 0,
        字节: sizeBytes,
        工程fps: projectFps
      })
      // Fallback decoders are useful only for a real, nonempty local file. A phantom
      // zero-duration asset here would be treated as a successful import by every skill.
      if (sizeBytes < 0) {
        mainCount('media.probe.missingFile')
        throw new Error('找不到文件或无法读取 ' + filePath)
      }
      if (sizeBytes === 0) {
        mainLog('media:probe', 'warn', '文件大小为 0，很可能还在写入或复制失败', { file: filePath })
        mainCount('media.probe.emptyFile')
        throw new Error('文件为空，写入完成后重试 ' + filePath)
      }

      if (!kind) {
        mainCount('media.probe.unsupported')
        mainLog('media:probe', 'warn', '不支持的扩展名，跳过', {
          file: basename(filePath),
          ext: extname(filePath)
        })
        throw new Error(`暂不支持的格式：${extname(filePath)}`)
      }

      if (kind === 'subtitle') {
        const durationSec = await subtitleDurationSec(filePath)
        return {
          id: createId('asset'),
          path: filePath,
          name: basename(filePath),
          kind,
          durationSec,
          durationFrames: framesFromSeconds(durationSec, projectFps),
          hasAudio: false
        }
      }

      try {
        return await probeWithFfprobe(filePath, projectFps, kind)
      } catch (error) {
        // ↓ 下面全是降级路径。原来这些降级完全静默，产出的素材看起来正常但数据是假的，
        //   用户只会看到「拖进去只有一帧」「时长是 0」，无从追查。
        if (kind === 'image') {
          mainCount('media.probe.fallback.image')
          mainLog('media:probe', 'warn', 'ffprobe 读不了这张图，按静帧兜底', {
            file: basename(filePath),
            兜底秒: STILL_SECONDS,
            原因: error instanceof Error ? error.message : String(error)
          })
          return {
            id: createId('asset'),
            path: filePath,
            name: basename(filePath),
            kind,
            durationSec: STILL_SECONDS,
            durationFrames: framesFromSeconds(STILL_SECONDS, projectFps),
            hasAudio: false
          }
        }
        if (kind === 'video' || kind === 'audio') {
          mainCount('media.probe.fallback.zeroDuration')
          mainError(
            'media:probe',
            'ffprobe 失败，素材被降级成「时长 0 / 1 帧」——时间线上会表现为只有一帧',
            error,
            { file: filePath, kind, 字节: sizeBytes }
          )
          return {
            id: createId('asset'),
            path: filePath,
            name: basename(filePath),
            kind,
            durationSec: 0,
            durationFrames: 1,
            hasAudio: true
          }
        }
        throw error
      }
    },
    { slowMs: 8000, data: { file: basename(filePath) } }
  )
}
