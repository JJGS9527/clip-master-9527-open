import { readFile, rm, stat } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { basename, join } from 'node:path'
import {
  clampVisionFps,
  visionVideoBinaryBudget,
  visionVideoBitrateK,
  visionVideoMaxSeconds,
  VISION_AUDIO_BASE64_LIMIT_BYTES,
  VISION_VIDEO_BASE64_LIMIT_BYTES,
  VISION_VIDEO_DEFAULT_SHORT_SIDE,
  type VisionVideoRequest,
  type VisionVideoResult
} from '../shared/visionVideo'
import { pickProxyEncoder } from './encoderProbe'
import { runFfmpeg } from './ffmpeg'
import { mainCount, mainError, mainLog, mainSpan } from './fileLog'
import { tempWorkDir } from './paths'

const CAT = 'vision:video'

/**
 * 把一段本地素材转成能直接放进对话请求的 Base64 视频。
 *
 * 设计依据和压缩口径见 `shared/visionVideo.ts` 的模块注释。这里只讲两个
 * 容易踩的实现细节：
 *
 * 1. **编码器不能写死 `libx264`。** 本项目用的 FFmpeg 是 LGPL 构建，
 *    出于许可证原因**不含 x264/x265**（实测 `-encoders` 里确实没有 libx264，
 *    只有 h264_nvenc / h264_qsv / h264_amf / h264_mf / libopenh264）。
 *    所以复用 {@link pickProxyEncoder} —— 它的判据是「真的编几帧并写成文件」，
 *    而不是只看清单，能挡住「清单里有但这台机器上打不开」那一类（驱动版本不匹配、
 *    缺 DLL、没有 MFX 会话）。
 *
 * 2. **码率参数只用 `-b:v`。** 各编码器的质量参数写法完全不同
 *    （`-cq` / `-global_quality` / `-qp_i` / `-crf`），但 `-b:v` 是所有候选都认的。
 *    这里要的是「压到预算之内」而不是「恒定画质」，显式码率正好对上：
 *    有了确定的码率才能在转码**之前**算出「预算能装多少秒」。
 */
export async function packVisionVideo(request: VisionVideoRequest): Promise<VisionVideoResult> {
  const source = request.sourcePath
  if (!source || !existsSync(source)) {
    mainCount('vision.video.missingSource')
    return { ok: false, message: `找不到素材文件：${source || '(空路径)'}` }
  }

  const fps = clampVisionFps(request.fps)
  const shortSide = request.shortSide && request.shortSide > 0 ? Math.round(request.shortSide) : VISION_VIDEO_DEFAULT_SHORT_SIDE
  const resolution = request.resolution === 'max' ? 'max' : 'default'
  const bitrateK = visionVideoBitrateK(shortSide, fps)

  /**
   * 先按预算截时长，再转码。
   *
   * 反过来做（先编完再看超没超）的代价是白花一次转码，而且超限时只能报错，
   * 给不出「那就只看前 N 秒」这个还能往下走的退路。
   */
  const maxSeconds = visionVideoMaxSeconds(bitrateK)
  const wanted = Math.max(0.1, request.durationSec)
  const seconds = Math.min(wanted, maxSeconds)
  const truncatedNote =
    seconds < wanted - 0.01
      ? `请求 ${wanted.toFixed(1)} 秒，但 Base64 上限 ${Math.round(
        VISION_VIDEO_BASE64_LIMIT_BYTES / 1024 / 1024
      )}MB 在当前清晰度下只装得下 ${seconds.toFixed(1)} 秒，已截断。要看完整长度就降低 fps 或短边。`
      : undefined

  const encoder = await pickProxyEncoder(shortSide)
  if (!encoder) {
    mainCount('vision.video.noEncoder')
    return {
      ok: false,
      message:
        '这台机器没有可用的视频编码器，压不出能发给模型的视频。可以把「设置 → AI 剪辑 → 识别路径」切回抽帧识别。'
    }
  }

  const dir = tempWorkDir('kb-vision-video')
  const target = join(dir, `vis-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.mp4`)

  /**
   * 滤镜链顺序：先 `fps` 再 `scale`。
   *
   * 降帧率放前面能少缩放一批注定被丢弃的帧（60→2fps 时省掉 96% 的缩放开销）。
   * `fps` 滤镜是标准的丢帧/补帧 conform，时长不变，不是 setpts 那种改速度的做法。
   *
   * scale 里两个 `-2` 的位置按横竖屏分开写：要保证**短边**不超过 shortSide，
   * 横屏是高、竖屏是宽，写死一边会把竖屏素材缩成很窄的一条。
   * `min(...)` 保证只在源比目标大时才缩 —— 把小素材放大只会多传字节。
   * `-2` 让另一边自动取最近的偶数（H.264 要求偶数尺寸）。
   */
  const filters = [
    `fps=${fps}`,
    `scale='if(gt(iw,ih),-2,min(iw,${shortSide}))':'if(gt(iw,ih),min(ih,${shortSide}),-2)':flags=bilinear`
  ]

  const args = [
    '-y',
    '-hide_banner',
    // -ss 放在 -i 前是输入级 seek（按关键帧跳，快）。这里要的是"大致那一段"，
    // 关键帧级的误差（通常 < 1 秒）对整体画面理解无影响，换来的是快得多的定位。
    '-ss',
    Math.max(0, request.startSec).toFixed(3),
    '-t',
    seconds.toFixed(3),
    '-i',
    source,
    '-map',
    '0:v:0',
    '-vf',
    filters.join(','),
    '-c:v',
    encoder.codec,
    '-b:v',
    `${bitrateK}k`,
    '-pix_fmt',
    'yuv420p',
    // 画面理解不需要声音。去掉音轨既省体积，也避免源片没有音轨时 -map 报错
    '-an',
    // moov 放头部：这个文件马上要被整个读成 base64，头部 moov 没坏处且更规范
    '-movflags',
    '+faststart',
    target
  ]

  mainLog(CAT, 'info', '开始压缩要发给模型的视频', {
    素材: basename(source),
    起点秒: Number(request.startSec.toFixed(2)),
    时长秒: Number(seconds.toFixed(2)),
    请求时长秒: Number(wanted.toFixed(2)),
    被截断: Boolean(truncatedNote),
    抽帧fps: fps,
    短边: shortSide,
    码率: `${bitrateK}k`,
    精细度: resolution,
    编码器: `${encoder.codec}（${encoder.label}）`,
    预算字节: visionVideoBinaryBudget()
  })

  try {
    await mainSpan(
      'vision:video:encode',
      () => runFfmpeg(args, undefined, { 阶段: '压缩给模型看的视频', 输出: target }),
      { slowMs: 60_000, data: { 素材: basename(source), 秒: Number(seconds.toFixed(1)) } }
    )

    const info = await stat(target)
    const budget = visionVideoBinaryBudget()
    if (info.size > budget) {
      /**
       * 理论上不该走到这里（时长已经按码率截过），但码率控制不是硬保证：
       * 画面复杂时编码器会超出目标码率。宁可在本地报错，也不要把一个必然被
       * 服务端拒掉的几十兆请求发出去 —— 那边的报错只会是一句「请求体过大」，
       * 指不到「素材太长/太清晰」这个真原因。
       */
      mainCount('vision.video.overBudget')
      mainError(CAT, '压出来的视频仍然超过预算，放弃发送', undefined, {
        字节: info.size,
        预算: budget,
        素材: basename(source)
      })
      return {
        ok: false,
        message: `压缩后仍有 ${(info.size / 1024 / 1024).toFixed(1)}MB，超过 Base64 上限。请缩短这次要看的时长，或把短边降到 480。`
      }
    }

    const buffer = await readFile(target)
    const data = buffer.toString('base64')
    mainLog(CAT, 'info', '视频已压好并编成 base64', {
      素材: basename(source),
      二进制MB: Number((info.size / 1024 / 1024).toFixed(2)),
      base64MB: Number((data.length / 1024 / 1024).toFixed(2)),
      压缩比: `${((await sourceBytes(source)) / Math.max(1, info.size)).toFixed(1)}x`
    })
    return {
      ok: true,
      mime: 'video/mp4',
      data,
      fps,
      resolution,
      seconds,
      truncatedNote,
      bytes: info.size,
      encoder: encoder.codec
    }
  } catch (error) {
    mainCount('vision.video.encodeFailed')
    mainError(CAT, '压缩视频失败', error, { 素材: basename(source), 参数: args.slice(0, 16) })
    return { ok: false, message: error instanceof Error ? error.message : '压缩视频失败' }
  } finally {
    // 这个文件只是去 base64 的中转，留着纯属占盘
    await rm(target, { force: true }).catch(() => undefined)
  }
}

async function sourceBytes(path: string): Promise<number> {
  try {
    return (await stat(path)).size
  } catch {
    return 0
  }
}

/**
 * 把一段素材的音频抽出来、压小、编成 Base64，供对话请求当 `input_audio` 发出去。
 *
 * ## 和转写（ASR）的分工
 *
 * 这条路是**让模型「听」**：判断语气、情绪、背景噪音、有没有杂音、音乐风格、
 * 说话人几个 —— 这些是 ASR 给不了的（ASR 只给文字）。要逐字稿仍然用
 * `transcribe_media`，那条路有词级时间戳而且本地免费。
 *
 * ## 为什么压成 16k 单声道 mp3
 *
 * 和 `asrCloud.ts` 的 `extractAsrAudio` 同一套参数，理由也一样：
 * 语音内容在 16kHz 单声道下完全够判断，而体积是原始音轨的几十分之一。
 * 官方限制 Base64 ≤50MB，压完之后这个上限基本撞不到（64kbit/s 下能装十几小时），
 * 真正的约束是上下文窗口（音频 token ≈ 秒数 × 6.25）。
 */
export async function packVisionAudio(request: {
  sourcePath: string
  startSec?: number
  durationSec?: number
}): Promise<
  | { ok: true; mime: 'audio/mpeg'; data: string; seconds: number; bytes: number }
  | { ok: false; message: string }
> {
  const source = request.sourcePath
  if (!source || !existsSync(source)) {
    mainCount('vision.audio.missingSource')
    return { ok: false, message: `找不到素材文件：${source || '(空路径)'}` }
  }
  const dir = tempWorkDir('kb-vision-video')
  const target = join(dir, `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.mp3`)
  const startSec = Math.max(0, request.startSec ?? 0)
  const durSec = request.durationSec && request.durationSec > 0 ? request.durationSec : 0

  const args = [
    '-y',
    '-hide_banner',
    '-i',
    source,
    // -ss / -t 放在 -i 之后是输出级 seek，按精确时间点切
    ...(startSec > 0 ? ['-ss', startSec.toFixed(3)] : []),
    ...(durSec > 0 ? ['-t', durSec.toFixed(3)] : []),
    // 只要音轨；素材没有音轨时 -vn 配合下面的产物检查能给出明确报错
    '-vn',
    '-ac',
    '1',
    '-ar',
    '16000',
    '-b:a',
    '64k',
    target
  ]

  try {
    await mainSpan('vision:audio:extract', () => runFfmpeg(args, undefined, { 阶段: '压给模型听的音频', 输出: target }), {
      slowMs: 60_000,
      data: { 素材: basename(source) }
    })
    const info = await stat(target)
    if (info.size < 512) {
      mainCount('vision.audio.tooSmall')
      return { ok: false, message: '抽出来的音频几乎是空的，这条素材可能没有音轨' }
    }
    const buffer = await readFile(target)
    const data = buffer.toString('base64')
    if (data.length > VISION_AUDIO_BASE64_LIMIT_BYTES) {
      mainCount('vision.audio.overBudget')
      return {
        ok: false,
        message: `音频 Base64 后 ${(data.length / 1024 / 1024).toFixed(1)}MB，超过 50MB 上限。请只截需要的那一段。`
      }
    }
    // 64kbit/s ≈ 8KB/s，用来给模型一个大致时长（比再起一次 ffprobe 便宜）
    const seconds = Number((info.size / 8000).toFixed(1))
    mainLog(CAT, 'info', '音频已压好并编成 base64', {
      素材: basename(source),
      估算秒: seconds,
      二进制KB: Math.round(info.size / 1024),
      base64MB: Number((data.length / 1024 / 1024).toFixed(2))
    })
    return { ok: true, mime: 'audio/mpeg', data, seconds, bytes: info.size }
  } catch (error) {
    mainCount('vision.audio.failed')
    mainError(CAT, '压缩音频失败', error, { 素材: basename(source) })
    return { ok: false, message: error instanceof Error ? error.message : '压缩音频失败' }
  } finally {
    await rm(target, { force: true }).catch(() => undefined)
  }
}
