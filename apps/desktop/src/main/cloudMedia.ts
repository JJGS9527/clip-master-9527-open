import { existsSync } from 'node:fs'
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { runFfmpeg, runFfprobeJson } from './ffmpeg'
import { mainCount, mainLog } from './fileLog'
import { cloudMediaDir } from './paths'
import { httpBinaryLogged } from './runLog'

/**
 * 云端出图 / 生视频 / 云配乐共用的几件小事：把本地图转成厂商收的 base64、把结果链接下到本地。
 *
 * 为什么参考图一律先转一遍 JPEG：
 * - 万相 / 可灵 / Seedance 的文档都写了「PNG 不支持透明通道」，带 alpha 的贴纸直接发会被拒；
 * - 各家对单张大小的上限是 10–30MB（base64 后还要乘 4/3），4K 截图、相机原图很容易超；
 * - 格式表各家不一样（MiniMax 主体参考不收 WebP、HappyHorse 不收 BMP），统一成 JPEG 最省事。
 * 长边压到 2048：所有接口都收得下，也够模型看清细节。
 */

const REF_MAX_SIDE = 2048

function stamp(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
}

async function ensureDir(): Promise<string> {
  const dir = cloudMediaDir()
  await mkdir(dir, { recursive: true })
  return dir
}

/**
 * 本地图片 → `data:image/jpeg;base64,…`。
 *
 * 读不到 / 转不了时抛错（调用方把错误原样报给用户：「首帧图读不到」比厂商一句 InvalidParameter 好懂）。
 * `maxBase64Bytes`：编码后的上限，超了就再压一档质量重转一次，还超就报错。
 */
/** 厂商对输入图的尺寸要求（生视频的首帧 / 参考图） */
export type ImageLimits = {
  /** 短边至少多少像素：不够就等比放大（豆包 Seedance 要 (300, 6000)、海螺要短边 > 300） */
  minShortSide?: number
  /** 宽高比（宽 / 高）允许范围：超出直接报错 —— 裁哪一块是构图决定，不替用户做 */
  ratio?: [number, number]
  /** 报错里写的厂商名 */
  vendor?: string
}

/** ffprobe 读图片宽高；读不到返回 null */
async function imageDims(path: string): Promise<{ width: number; height: number } | null> {
  try {
    const json = (await runFfprobeJson(path)) as { streams?: Array<{ width?: number; height?: number }> } | null
    const stream = (json?.streams ?? []).find((item) => Number(item.width) > 0 && Number(item.height) > 0)
    return stream ? { width: Number(stream.width), height: Number(stream.height) } : null
  } catch {
    return null
  }
}

export async function imageToDataUri(
  path: string,
  options: { maxSide?: number; maxBase64Bytes?: number; label?: string; limits?: ImageLimits } = {}
): Promise<string> {
  const source = (path ?? '').trim()
  const label = options.label ?? '参考图'
  if (!source) throw new Error(`${label}没有给路径`)
  if (!existsSync(source)) throw new Error(`${label}不存在：${source}`)
  const dir = await ensureDir()
  const maxSide = options.maxSide && options.maxSide > 0 ? Math.round(options.maxSide) : REF_MAX_SIDE
  const limit = options.maxBase64Bytes && options.maxBase64Bytes > 0 ? options.maxBase64Bytes : 10 * 1024 * 1024
  let scale = `scale='min(${maxSide},iw)':'min(${maxSide},ih)':force_original_aspect_ratio=decrease`
  /**
   * 厂商有尺寸要求的（生视频首帧 / 参考图）：比例超了在本地就说清楚，短边不够等比放大。
   * 原来原样发出去，拿回一句英文的 InvalidParameter（「image width/height must be in (300, 6000)」）。
   */
  const limits = options.limits
  const dims = limits ? await imageDims(source) : null
  if (limits && dims) {
    const ratio = dims.width / dims.height
    if (limits.ratio && (ratio < limits.ratio[0] || ratio > limits.ratio[1])) {
      mainCount('cloud.media.refRatioRejected')
      throw new Error(
        `${label}是 ${dims.width}×${dims.height}（宽高比 ${ratio.toFixed(2)}），${limits.vendor ?? '这个模型'}只收宽高比 ` +
        `${limits.ratio[0]}–${limits.ratio[1]} 的图：先裁成 16:9 / 9:16 / 1:1 这类常见比例再用`
      )
    }
    const short = Math.min(dims.width, dims.height)
    if (limits.minShortSide && short < limits.minShortSide) {
      const factor = limits.minShortSide / short
      const width = Math.ceil((dims.width * factor) / 2) * 2
      const height = Math.ceil((dims.height * factor) / 2) * 2
      scale = `scale=${width}:${height}:flags=lanczos`
      mainLog('cloud:media', 'info', '输入图短边不够，等比放大后再发', {
        原尺寸: `${dims.width}x${dims.height}`,
        新尺寸: `${width}x${height}`,
        要求短边: limits.minShortSide,
        厂商: limits.vendor
      })
    }
  }
  for (const quality of [3, 6, 10]) {
    const target = join(dir, `ref-${stamp()}.jpg`)
    try {
      await runFfmpeg(
        [
          '-y',
          '-i',
          source,
          // 只取第一帧（GIF / 视频误传进来也只要一张）
          '-frames:v',
          '1',
          '-vf',
          scale,
          '-q:v',
          String(quality),
          target
        ],
        undefined,
        { 阶段: '云端生成：参考图转 JPEG', 质量: quality }
      )
      const bytes = await readFile(target)
      const base64 = bytes.toString('base64')
      if (base64.length <= limit) {
        mainLog('cloud:media', 'debug', '参考图已转成 base64', {
          源: extname(source),
          原始KB: Math.round(((await stat(source).catch(() => null))?.size ?? 0) / 1024),
          JPEG_KB: Math.round(bytes.length / 1024),
          质量: quality
        })
        return `data:image/jpeg;base64,${base64}`
      }
    } finally {
      await rm(target, { force: true }).catch(() => undefined)
    }
  }
  mainCount('cloud.media.refTooLarge')
  throw new Error(`${label}压缩后仍超过 ${Math.round(limit / 1024 / 1024)}MB，换一张小一点的图`)
}

/** ffprobe 读时长（秒）；读不到返回 0 */
export async function probeDurationSec(path: string): Promise<number> {
  try {
    const json = (await runFfprobeJson(path)) as { format?: { duration?: string | number } } | null
    const value = Number(json?.format?.duration)
    return Number.isFinite(value) && value > 0 ? value : 0
  } catch {
    return 0
  }
}

export type PreparedAudio = {
  /** 转好的字节 */
  bytes: Buffer
  /** 扩展名（不带点）：mp3 / wav */
  format: 'mp3' | 'wav'
  mime: string
  /** 转码后的真实时长（秒） */
  durationSec: number
}

/**
 * 本地音频 / 视频 → 厂商收的音频字节（翻唱参考曲、音色复刻样本都走这里）。
 *
 * 各家对参考音频的要求不一样（格式、采样率、声道、时长、大小），统一先用 ffmpeg 转一遍：
 * 视频文件也能直接拿来用（只取音轨），格式问题不会漏到厂商那边变成一句 `invalid audio`。
 * 时长越界在这里就报（「样本只有 4 秒，至少要 10 秒」比厂商错误码好懂）。
 */
export async function prepareAudio(
  path: string,
  options: {
    format: 'mp3' | 'wav'
    sampleRate?: number
    channels?: 1 | 2
    /** mp3 码率，默认 192k */
    bitrate?: string
    minSec?: number
    /** 超过就截到这么长（不报错）；配合 rejectOverSec 用 */
    maxSec?: number
    /** 超过这个时长直接报错（不截） */
    rejectOverSec?: number
    maxBytes?: number
    label?: string
  }
): Promise<PreparedAudio> {
  const label = options.label ?? '参考音频'
  const source = (path ?? '').trim()
  if (!source) throw new Error(`${label}没有给路径`)
  if (!existsSync(source)) throw new Error(`${label}不存在：${source}`)
  const sourceSec = await probeDurationSec(source)
  if (options.rejectOverSec && sourceSec > options.rejectOverSec) {
    throw new Error(`${label}有 ${sourceSec.toFixed(1)} 秒，最长 ${options.rejectOverSec} 秒，先裁短一点`)
  }
  if (options.minSec && sourceSec > 0 && sourceSec < options.minSec) {
    throw new Error(`${label}只有 ${sourceSec.toFixed(1)} 秒，至少要 ${options.minSec} 秒`)
  }
  const dir = await ensureDir()
  const target = join(dir, `audio-${stamp()}.${options.format}`)
  const args = ['-y', '-i', source, '-vn', '-map', '0:a:0']
  if (options.maxSec && options.maxSec > 0) args.push('-t', String(options.maxSec))
  if (options.sampleRate) args.push('-ar', String(options.sampleRate))
  if (options.channels) args.push('-ac', String(options.channels))
  if (options.format === 'mp3') args.push('-c:a', 'libmp3lame', '-b:a', options.bitrate ?? '192k')
  else args.push('-c:a', 'pcm_s16le')
  args.push(target)
  try {
    await runFfmpeg(args, undefined, { 阶段: `云端：${label}转 ${options.format}` })
    const bytes = await readFile(target)
    if (!bytes.length) throw new Error(`${label}转码后是空的（文件里可能没有音轨）`)
    if (options.maxBytes && bytes.length > options.maxBytes) {
      throw new Error(
        `${label}转码后 ${(bytes.length / 1024 / 1024).toFixed(1)}MB，超过 ${Math.round(options.maxBytes / 1024 / 1024)}MB，先裁短一点`
      )
    }
    const durationSec = (await probeDurationSec(target)) || sourceSec
    mainLog('cloud:media', 'debug', '参考音频已转码', {
      label,
      源时长秒: Number(sourceSec.toFixed(2)),
      时长秒: Number(durationSec.toFixed(2)),
      KB: Math.round(bytes.length / 1024),
      format: options.format
    })
    return {
      bytes,
      format: options.format,
      mime: options.format === 'mp3' ? 'audio/mpeg' : 'audio/wav',
      durationSec
    }
  } finally {
    await rm(target, { force: true }).catch(() => undefined)
  }
}

/** 按 Content-Type / 链接里的扩展名定产物扩展名 */
export function resultExtension(contentType: string, url: string, fallback: string): string {
  const type = contentType.toLowerCase()
  if (type.includes('png')) return '.png'
  if (type.includes('jpeg') || type.includes('jpg')) return '.jpg'
  if (type.includes('webp')) return '.webp'
  if (type.includes('mp4')) return '.mp4'
  if (type.includes('quicktime')) return '.mov'
  if (type.includes('mpeg') || type.includes('mp3')) return '.mp3'
  if (type.includes('wav')) return '.wav'
  if (type.includes('flac')) return '.flac'
  const fromUrl = /\.(png|jpe?g|webp|mp4|mov|mp3|wav|flac)(?:[?#]|$)/i.exec(url)
  if (fromUrl?.[1]) return `.${fromUrl[1].toLowerCase().replace('jpeg', 'jpg')}`
  return fallback
}

/**
 * 把厂商给的结果链接下到暂存目录，返回本地路径。
 *
 * 链接都是带签名的临时 OSS / TOS / CDN 地址，直接 GET、不带鉴权头。
 * 有效期短（24 小时，MiniMax 视频只有 1 小时），所以拿到就下，不攒着。
 */
export async function downloadResult(
  url: string,
  options: { cat: string; prefix: string; fallbackExt: string; timeoutMs?: number; data?: Record<string, unknown> }
): Promise<{ ok: true; path: string; bytes: number } | { ok: false; message: string }> {
  const dir = await ensureDir()
  const response = await httpBinaryLogged(
    options.cat,
    url,
    { timeoutMs: options.timeoutMs ?? 600_000 },
    { slowMs: 60_000, data: options.data }
  )
  if (response.networkError) return { ok: false, message: `下载结果网络失败：${response.networkError}` }
  if (!response.ok) return { ok: false, message: `下载结果失败 ${response.status}：${response.errorText.slice(0, 160)}` }
  if (!response.body.length) return { ok: false, message: '下载到的结果是空文件' }
  const ext = resultExtension(response.contentType, url, options.fallbackExt)
  const target = join(dir, `${options.prefix}-${stamp()}${ext}`)
  await writeFile(target, response.body)
  return { ok: true, path: target, bytes: response.body.length }
}

/** base64（不带或带 data: 前缀）→ 暂存文件 */
export async function writeBase64Result(
  data: string,
  options: { prefix: string; ext: string }
): Promise<string> {
  const dir = await ensureDir()
  const raw = data.replace(/^data:[^;]+;base64,/, '')
  const target = join(dir, `${options.prefix}-${stamp()}${options.ext}`)
  await writeFile(target, Buffer.from(raw, 'base64'))
  return target
}

/** hex 字符串（MiniMax 音频的默认返回）→ 暂存文件 */
export async function writeHexResult(hex: string, options: { prefix: string; ext: string }): Promise<string> {
  const dir = await ensureDir()
  const target = join(dir, `${options.prefix}-${stamp()}${options.ext}`)
  await writeFile(target, Buffer.from(hex.trim(), 'hex'))
  return target
}

/** 可取消的等待：signal 被 abort 时提前返回 false */
export function waitFor(ms: number, signal?: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve(false)
      return
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve(true)
    }, ms)
    const onAbort = (): void => {
      clearTimeout(timer)
      resolve(false)
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

/** 截一段响应体当报错文本（厂商错误常常是一大段 JSON） */
export function brief(text: string, max = 220): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, max)
}
