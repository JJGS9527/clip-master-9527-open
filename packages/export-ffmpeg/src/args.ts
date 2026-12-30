import {
  audioCodecInfo,
  supportsFullChroma,
  videoCodecInfo,
  type ExportSettings,
  type RateMode,
  type ScaleMode,
  type SpeedPreset,
  type VideoCodecId
} from './settings'

/**
 * 把导出设置编译成 ffmpeg 参数。
 *
 * 每个编码器的「同一个意思」写法都不一样，这是必须分支的根本原因：
 * - 恒定质量：nvenc 是 `-rc vbr -cq N -b:v 0`，x264/vp9 是 `-crf N`，svtav1 也是 `-crf N` 但量纲到 63
 * - 固定码率：nvenc 有 `-rc cbr`，x264 得手动把 min/max/bufsize 锁成同一个值
 * - 预设：nvenc 是 p1–p7，x264 是 veryfast/medium/slow，vp9 是 deadline+cpu-used，svtav1 是 0–13
 * 写成一套参数打天下的话，要么被 ffmpeg 拒，要么参数被静默忽略（画质跟设置无关）。
 */

/** 目标画面参数。由调用方按「设置优先，否则跟工程」解析好再传进来。 */
export type ResolvedOutput = {
  width: number
  height: number
  fps: number
}

/** yuv420p 要求宽高都是偶数，奇数会让 ffmpeg 直接报错 */
function even(value: number): number {
  const rounded = Math.max(2, Math.round(value))
  return rounded % 2 === 0 ? rounded : rounded + 1
}

/**
 * 缩放滤镜。
 *
 * 这是之前**完全缺失**的能力：导出链路里没有任何 scale，所以工程设的画幅
 * 对成品毫无影响，输出尺寸一直等于素材原始尺寸。
 *
 * `setsar=1` 不能省：有些素材带非 1:1 的像素比，缩放后不重置 SAR，
 * 播放器会按原 SAR 再拉一次，画面比例是错的。
 */
export function buildScaleFilter(mode: ScaleMode, width: number, height: number, pixelFormat?: ExportSettings['pixelFormat']): string {
  const filter = pixelFormatFilter(pixelFormat)
  const w = even(width)
  const h = even(height)
  if (mode === 'stretch') return `scale=${w}:${h},setsar=1,${filter}`
  if (mode === 'fill') {
    // 先放大到至少铺满，再从中心裁掉多出来的部分
    return `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},setsar=1,${filter}`
  }
  // fit：缩到装得下，四周补黑边
  return `scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:-1:-1:color=black,setsar=1,${filter}`
}

/**
 * 像素格式转换滤镜。滤镜链末尾恒定补这一段。
 *
 * 为什么要显式写出来，而不是靠 `-pix_fmt yuv420p` 让编码器隐式转：
 * 隐式转换发生在编码器内部，swscale 看不到 `-colorspace` 想要的输出色彩空间，
 * 于是按 `SWS_CS_DEFAULT`（BT.601 系数）做 RGB→YUV。把转换点提到滤镜链里，
 * 输出色彩空间才会被真正应用（详见 `buildColorMetadataArgs` 的注释）。
 *
 * 只做格式转换、不做空间重采样，所以即便尺寸一致插进来也没有画质代价。
 */
export const PIXEL_FORMAT_FILTER = 'format=yuv420p'
export const pixelFormatFilter = (format?: ExportSettings['pixelFormat']): string =>
  format === 'yuv444p' ? 'format=yuv444p' : PIXEL_FORMAT_FILTER

/**
 * 色彩元数据参数。
 *
 * ## 这是在修什么
 *
 * 合成导出把预览画布的 **full-range sRGB RGBA** 裸数据管给 ffmpeg
 * （`-f rawvideo -pixel_format rgba`）。RGB 没有「矩阵」这个概念，所以
 * RGB→YUV 用哪套系数完全取决于 ffmpeg 怎么猜。不告诉它的话，swscale 用
 * BT.601，而且输出码流**不写 VUI 色彩标签**。
 *
 * 播放器拿到一个没有标签的 1080p/4K H.264，按惯例一律当 BT.709 解。
 * 于是「用 601 编码、用 709 解码」，结果是系统性去饱和 + 色相偏移 ——
 * 观感就是「发灰、不够艳」，而且每一帧都一样，看不出是 bug。
 *
 * ## 实测（64×64 SMPTE 彩条，RGBA → H.264 → 按 BT.709 解回 RGBA）
 *
 * | 参数 | 平均偏差 | 最大偏差 |
 * | --- | --- | --- |
 * | 什么都不加（改之前） | 6.58 / 255 | 37 |
 * | 加上这几个参数 | 1.74 / 255 | 28 |
 *
 * 剩下的 1.74 是 yuv420p 色度二次取样 + 有损压缩的固有损失，去不掉。
 *
 * ## 为什么四个都要给
 *
 * `-colorspace` 定的是 YUV↔RGB 的转换矩阵（这一项决定像素值对不对），
 * 另外三个是写给播放器的说明书。少写任何一项，播放器就要去猜那一项，
 * 而猜错的代价和原来的 bug 是同一种。
 *
 * 注意部分编码器（libopenh264）不会把 primaries/transfer 写进 VUI，
 * ffprobe 看到的仍是 unknown —— 那是编码器的限制，矩阵本身已经对了。
 *
 * ## 对「快路径」（挑素材文件直接拼接）安全吗
 *
 * 安全。那条路的输入是带 bt709 标签的原始 YUV，指定输出 bt709 是恒等转换；
 * 输入若真是 bt601（老 SD 素材），ffmpeg 会做一次 601→709 转换并写上 709 标签，
 * 这正是应该发生的事。
 */
export function buildColorMetadataArgs(): string[] {
  return [
    '-colorspace',
    'bt709',
    '-color_primaries',
    'bt709',
    '-color_trc',
    'bt709',
    '-color_range',
    'tv'
  ]
}

/** '12M' → 12000000，用来算 maxrate/bufsize */
function bitrateToBps(text: string): number {
  const match = /^([\d.]+)\s*([kKmM]?)$/.exec(text.trim())
  if (!match) return 8_000_000
  const value = Number(match[1])
  const unit = match[2].toLowerCase()
  if (!Number.isFinite(value)) return 8_000_000
  return Math.round(value * (unit === 'm' ? 1_000_000 : unit === 'k' ? 1_000 : 1))
}

function scaleBitrate(text: string, factor: number): string {
  return `${Math.round((bitrateToBps(text) * factor) / 1000)}k`
}

function nvencPreset(preset: SpeedPreset): string {
  // p1 最快画质最差，p7 最慢最好。p6 之后收益很小但耗时陡增，所以高质量档停在 p6
  return preset === 'fast' ? 'p1' : preset === 'quality' ? 'p6' : 'p4'
}

function x264Preset(preset: SpeedPreset): string {
  return preset === 'fast' ? 'veryfast' : preset === 'quality' ? 'slow' : 'medium'
}

function isNvenc(codec: VideoCodecId): boolean {
  return codec === 'h264_nvenc' || codec === 'hevc_nvenc' || codec === 'av1_nvenc'
}

function rateArgs(codec: VideoCodecId, mode: RateMode, bitrate: string, quality: number): string[] {
  if (isNvenc(codec)) {
    if (mode === 'constqp') return ['-rc', 'constqp', '-qp', String(Math.round(Math.min(51,Math.max(0,quality))))]
    if (mode === 'cbr') {
      return ['-rc', 'cbr', '-b:v', bitrate, '-maxrate', bitrate, '-bufsize', scaleBitrate(bitrate, 2)]
    }
    if (mode === 'vbr') {
      return ['-rc', 'vbr', '-b:v', bitrate, '-maxrate', scaleBitrate(bitrate, 1.5)]
    }
    // 恒定质量：必须把 -b:v 显式置 0，否则 nvenc 会当成上限把码率压住，-cq 形同虚设
    return ['-rc', 'vbr', '-cq', String(quality), '-b:v', '0']
  }
  if (codec === 'libx264') {
    if (mode === 'cbr') {
      return ['-b:v', bitrate, '-minrate', bitrate, '-maxrate', bitrate, '-bufsize', scaleBitrate(bitrate, 2)]
    }
    if (mode === 'vbr') return ['-b:v', bitrate]
    return ['-crf', String(quality)]
  }
  if (codec === 'libvpx-vp9') {
    // VP9 的恒定质量同样要 -b:v 0，否则变成「有上限的 CRF」
    if (mode === 'quality') return ['-crf', String(quality), '-b:v', '0']
    return ['-b:v', bitrate]
  }
  if (codec === 'libsvtav1') {
    if (mode === 'quality') return ['-crf', String(quality)]
    return ['-b:v', bitrate]
  }
  // libopenh264：只认码率
  if (mode === 'cbr') return ['-b:v', bitrate, '-maxrate', bitrate, '-bufsize', scaleBitrate(bitrate, 2)]
  return ['-b:v', bitrate]
}

function presetArgs(codec: VideoCodecId, preset: SpeedPreset): string[] {
  if (isNvenc(codec)) return ['-preset', nvencPreset(preset)]
  if (codec === 'libx264') return ['-preset', x264Preset(preset)]
  if (codec === 'libvpx-vp9') {
    // row-mt 打开多线程，否则 VP9 慢到不可用
    if (preset === 'fast') return ['-deadline', 'realtime', '-cpu-used', '8', '-row-mt', '1']
    if (preset === 'quality') return ['-deadline', 'good', '-cpu-used', '0', '-row-mt', '1']
    return ['-deadline', 'good', '-cpu-used', '2', '-row-mt', '1']
  }
  if (codec === 'libsvtav1') {
    // svtav1 的 preset 越大越快（0 最慢最好，13 最快）
    return ['-preset', preset === 'fast' ? '10' : preset === 'quality' ? '5' : '8']
  }
  return []
}

export function buildVideoArgs(settings: ExportSettings, resolved: ResolvedOutput): string[] {
  const info = videoCodecInfo(settings.videoCodec)
  const mode: RateMode = info.rateModes.includes(settings.rateMode) ? settings.rateMode : info.rateModes[0]
  const args = ['-c:v', settings.videoCodec]
  args.push(...presetArgs(settings.videoCodec, settings.preset))
  args.push(...rateArgs(settings.videoCodec, mode, settings.videoBitrate, settings.quality))
  // 关键帧间隔：秒 → 帧。keyint_min 跟着一起设，否则编码器可能插入更密的 I 帧
  const gop = Math.max(1, Math.round(resolved.fps * Math.max(0.5, settings.gopSeconds)))
  args.push('-g', String(gop))
  if (!isNvenc(settings.videoCodec)) args.push('-keyint_min', String(gop))
  if (settings.videoCodec === 'libopenh264') args.push('-profile:v', 'constrained_baseline')
  // 10bit 之类的输入要压回 8bit，否则很多播放器不认
  if (settings.pixelFormat === 'yuv444p' && !supportsFullChroma(settings.videoCodec)) {
    throw new Error('当前编码器不支持 4:4:4，请切换编码器或改用 4:2:0')
  }
  args.push('-pix_fmt', settings.pixelFormat === 'yuv444p' ? 'yuv444p' : 'yuv420p')
  // 色彩矩阵与标签。不给的话 RGB→YUV 走 BT.601、输出无标签、播放器按 709 解 → 全片发灰
  args.push(...buildColorMetadataArgs())
  return args
}

export function buildAudioArgs(settings: ExportSettings): string[] {
  if (settings.audioCodec === 'none') return ['-an']
  const info = audioCodecInfo(settings.audioCodec)
  const rate = info.fixedSampleRate ?? settings.audioSampleRate
  const args = ['-c:a', settings.audioCodec]
  if (info.hasBitrate) args.push('-b:a', settings.audioBitrate)
  args.push('-ar', String(rate), '-ac', String(settings.audioChannels))
  return args
}

/** 一次性拿到滤镜 + 视频 + 音频参数，调用方按位置拼进 ffmpeg 命令行 */
export function buildExportArgs(
  settings: ExportSettings,
  resolved: ResolvedOutput
): { filter: string; videoArgs: string[]; audioArgs: string[]; fps: number } {
  return {
    filter: buildScaleFilter(settings.scaleMode, resolved.width, resolved.height, settings.pixelFormat),
    videoArgs: buildVideoArgs(settings, resolved),
    audioArgs: buildAudioArgs(settings),
    fps: resolved.fps
  }
}
