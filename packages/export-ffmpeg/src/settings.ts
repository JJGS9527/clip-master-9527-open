/**
 * 导出参数模型。
 *
 * 设计前提：**这里出现的每一个字段都必须真的落到 ffmpeg 参数上。**
 * 之前导出弹窗只有编码器和码率两项，而 `plan.width/height` 算出来却没人用
 * （export.ts 里引用数为 0，没有任何 scale 滤镜）—— 界面上看着有分辨率概念，
 * 实际输出跟着素材原样走。这种「看起来能调、其实不生效」的设置比没有更坏，
 * 所以新增字段的同时补上了缩放滤镜。
 *
 * 另一条约束：选项要按**这台机器上真有的编码器**过滤。本项目用 LGPL 构建，
 * 没有 libx264（GPL 组件），硬塞会报 Unknown encoder。所以能力表只声明「理论支持」，
 * 实际可选项由主进程的 `ffmpeg -encoders` 清单再交集一次。
 */

export type ExportContainer = 'mp4' | 'mov' | 'mkv' | 'webm'

export type VideoCodecId =
  | 'h264_nvenc'
  | 'hevc_nvenc'
  | 'av1_nvenc'
  | 'libx264'
  | 'libopenh264'
  | 'libvpx-vp9'
  | 'libsvtav1'

export type AudioCodecId = 'aac' | 'libopus' | 'libmp3lame' | 'flac' | 'pcm_s16le' | 'none'

/** 码率控制方式。quality = 恒定质量（体积随画面复杂度浮动，画质最稳） */
export type RateMode = 'cbr' | 'vbr' | 'quality' | 'constqp'

/** 目标尺寸与素材比例不一致时怎么处理 */
export type ScaleMode = 'fit' | 'fill' | 'stretch'

export type SpeedPreset = 'fast' | 'balanced' | 'quality'

export function supportsFullChroma(codec: VideoCodecId): boolean {
  return codec === 'h264_nvenc' || codec === 'hevc_nvenc' || codec === 'libx264' || codec === 'libvpx-vp9'
}

export type ExportSettings = {
  container: ExportContainer
  /** null = 跟工程尺寸 */
  width: number | null
  height: number | null
  scaleMode: ScaleMode
  /** null = 跟工程帧率 */
  fps: number | null
  videoCodec: VideoCodecId
  /** Keep 4:2:0 for distribution. 4:4:4 preserves single-pixel graphics and text. */
  pixelFormat?: 'yuv420p' | 'yuv444p'
  rateMode: RateMode
  /** cbr / vbr 用，形如 '8M' */
  videoBitrate: string
  /** quality 模式用（nvenc 的 cq、x264/vp9/svtav1 的 crf） */
  quality: number
  preset: SpeedPreset
  /** 关键帧间隔（秒）。流媒体要小，存档可以大 */
  gopSeconds: number
  audioCodec: AudioCodecId
  audioBitrate: string
  audioSampleRate: number
  audioChannels: 1 | 2
  /**
   * 成品整体响度目标（LUFS，ITU-R BS.1770 积分响度）。null = 不标准化，保持混音原样。
   *
   * 默认 -14：YouTube / B站 / 抖音等网络平台的播放归一化都在这一带，
   * 低于它的片子在平台上听起来就是「比别人小一截」（之前的成片是 -23 LUFS）。
   * 只在完整合成导出里生效（快路径直接拼素材，没有整条混音这一步）。
   */
  loudnessTarget: number | null
  /** 真峰值上限（dBTP）。响度拉上去之后用过采样限幅器压住峰值，防止平台转码后削波 */
  truePeakDb: number
}

/** 响度目标的常用档位。lufs = null 表示不做标准化 */
export const LOUDNESS_PRESETS: Array<{ id: string; label: string; lufs: number | null; note: string }> = [
  { id: 'web', label: '-14 LUFS（网络平台）', lufs: -14, note: 'YouTube / B站 / 抖音 / 视频号，发布首选' },
  { id: 'podcast', label: '-16 LUFS（播客 / Apple）', lufs: -16, note: '偏安静、动态更足的口播' },
  { id: 'broadcast', label: '-23 LUFS（广播电视 R128）', lufs: -23, note: '电视台 / 院线交付' },
  { id: 'off', label: '不标准化', lufs: null, note: '保持混音原样' }
]

export const DEFAULT_LOUDNESS_LUFS = -14
export const DEFAULT_TRUE_PEAK_DB = -1.5

export type VideoCodecInfo = {
  id: VideoCodecId
  label: string
  hardware: boolean
  containers: ExportContainer[]
  rateModes: RateMode[]
  /** quality 模式的取值范围。不支持 quality 的编码器没有这一项 */
  qualityRange?: { min: number; max: number; default: number; label: string }
  supportsPreset: boolean
  note?: string
}

/**
 * 视频编码器能力表。
 *
 * `containers` 限制的是「这个编码流能不能装进该容器」—— 不是所有组合都合法，
 * 比如 VP9 不能进 mp4、H.264 不能进 webm。不挡住的话 ffmpeg 会在最后一步
 * muxer 阶段报错，而那时候已经编码了好几分钟。
 */
export const VIDEO_CODECS: VideoCodecInfo[] = [
  {
    id: 'h264_nvenc',
    label: 'H.264 · NVENC（硬件）',
    hardware: true,
    containers: ['mp4', 'mov', 'mkv'],
    rateModes: ['quality', 'vbr', 'cbr', 'constqp'],
    qualityRange: { min: 0, max: 51, default: 23, label: 'CQ' },
    supportsPreset: true,
    note: '兼容性最好，发布首选'
  },
  {
    id: 'hevc_nvenc',
    label: 'H.265/HEVC · NVENC（硬件）',
    hardware: true,
    containers: ['mp4', 'mov', 'mkv'],
    rateModes: ['quality', 'vbr', 'cbr', 'constqp'],
    qualityRange: { min: 0, max: 51, default: 26, label: 'CQ' },
    supportsPreset: true,
    note: '同画质体积比 H.264 小约三成，但部分平台/浏览器不认'
  },
  {
    id: 'av1_nvenc',
    label: 'AV1 · NVENC（硬件）',
    hardware: true,
    containers: ['mp4', 'mkv', 'webm'],
    rateModes: ['quality', 'vbr', 'cbr'],
    qualityRange: { min: 0, max: 51, default: 28, label: 'CQ' },
    supportsPreset: true,
    note: '需要 40 系及以上显卡'
  },
  {
    id: 'libx264',
    label: 'H.264 · x264（软件）',
    hardware: false,
    containers: ['mp4', 'mov', 'mkv'],
    rateModes: ['quality', 'vbr', 'cbr'],
    qualityRange: { min: 0, max: 51, default: 23, label: 'CRF' },
    supportsPreset: true,
    note: 'GPL 组件，LGPL 构建里没有'
  },
  {
    id: 'libopenh264',
    label: 'H.264 · OpenH264（软件）',
    hardware: false,
    containers: ['mp4', 'mov', 'mkv'],
    // OpenH264 只认码率，没有 CRF/CQ 那套恒定质量控制
    rateModes: ['vbr', 'cbr'],
    supportsPreset: false,
    note: '只支持 Constrained Baseline，无恒定质量模式'
  },
  {
    id: 'libvpx-vp9',
    label: 'VP9（软件）',
    hardware: false,
    containers: ['webm', 'mkv'],
    rateModes: ['quality', 'vbr'],
    qualityRange: { min: 0, max: 63, default: 31, label: 'CRF' },
    supportsPreset: true,
    note: '很慢，适合网页投放'
  },
  {
    id: 'libsvtav1',
    label: 'AV1 · SVT-AV1（软件）',
    hardware: false,
    containers: ['mp4', 'mkv', 'webm'],
    rateModes: ['quality', 'vbr'],
    qualityRange: { min: 0, max: 63, default: 35, label: 'CRF' },
    supportsPreset: true,
    note: '压缩率最高，编码最慢'
  }
]

export type AudioCodecInfo = {
  id: AudioCodecId
  label: string
  containers: ExportContainer[]
  /** 无损/PCM 没有码率概念 */
  hasBitrate: boolean
  /** 固定采样率的编码器（Opus 内部只跑 48k） */
  fixedSampleRate?: number
}

export const AUDIO_CODECS: AudioCodecInfo[] = [
  { id: 'aac', label: 'AAC', containers: ['mp4', 'mov', 'mkv'], hasBitrate: true },
  { id: 'libopus', label: 'Opus', containers: ['webm', 'mkv', 'mp4'], hasBitrate: true, fixedSampleRate: 48000 },
  { id: 'libmp3lame', label: 'MP3', containers: ['mkv', 'mp4'], hasBitrate: true },
  { id: 'flac', label: 'FLAC（无损）', containers: ['mkv'], hasBitrate: false },
  { id: 'pcm_s16le', label: 'PCM 16bit（无损）', containers: ['mov', 'mkv'], hasBitrate: false },
  { id: 'none', label: '不含音频', containers: ['mp4', 'mov', 'mkv', 'webm'], hasBitrate: false }
]

export const CONTAINERS: Array<{ id: ExportContainer; label: string; note: string }> = [
  { id: 'mp4', label: 'MP4', note: '通用，发布首选' },
  { id: 'mov', label: 'MOV', note: '剪辑软件交换' },
  { id: 'mkv', label: 'MKV', note: '什么都能装，兼容性最差' },
  { id: 'webm', label: 'WebM', note: '网页内嵌' }
]

export const RATE_MODES: Array<{ id: RateMode; label: string; note: string }> = [
  { id: 'quality', label: '恒定质量', note: '画质稳定，体积浮动' },
  { id: 'constqp', label: '固定量化（QP）', note: '适合细线和高密度图形，文件可能很大' },
  { id: 'vbr', label: '动态码率', note: '按目标码率浮动' },
  { id: 'cbr', label: '固定码率', note: '体积可预测，直播/投放用' }
]

export const SCALE_MODES: Array<{ id: ScaleMode; label: string; note: string }> = [
  { id: 'fit', label: '等比留黑边', note: '完整画面，补黑边' },
  { id: 'fill', label: '等比裁切', note: '铺满，裁掉超出部分' },
  { id: 'stretch', label: '拉伸填满', note: '会变形' }
]

export const SPEED_PRESETS: Array<{ id: SpeedPreset; label: string }> = [
  { id: 'fast', label: '快速' },
  { id: 'balanced', label: '均衡' },
  { id: 'quality', label: '高质量（慢）' }
]

/** 常用分辨率。null 尺寸表示「跟工程」 */
export const RESOLUTION_PRESETS: Array<{ id: string; label: string; width: number | null; height: number | null }> = [
  { id: 'project', label: '跟工程', width: null, height: null },
  { id: '2160p', label: '3840 × 2160（4K 横）', width: 3840, height: 2160 },
  { id: '1080p', label: '1920 × 1080（1080p 横）', width: 1920, height: 1080 },
  { id: '720p', label: '1280 × 720（720p 横）', width: 1280, height: 720 },
  { id: '1080v', label: '1080 × 1920（竖屏）', width: 1080, height: 1920 },
  { id: '720v', label: '720 × 1280（竖屏）', width: 720, height: 1280 },
  { id: '1080s', label: '1080 × 1080（方形）', width: 1080, height: 1080 }
]

export const FPS_PRESETS: Array<{ id: string; label: string; fps: number | null }> = [
  { id: 'project', label: '跟工程', fps: null },
  { id: '24', label: '24', fps: 24 },
  { id: '25', label: '25', fps: 25 },
  { id: '30', label: '30', fps: 30 },
  { id: '50', label: '50', fps: 50 },
  { id: '60', label: '60', fps: 60 }
]

export const VIDEO_BITRATES = ['4M', '8M', '12M', '16M', '24M', '40M']
export const AUDIO_BITRATES = ['96k', '128k', '192k', '256k', '320k']
export const AUDIO_SAMPLE_RATES = [44100, 48000]

export function defaultExportSettings(): ExportSettings {
  return {
    container: 'mp4',
    width: null,
    height: null,
    scaleMode: 'fit',
    fps: null,
    videoCodec: 'h264_nvenc',
    pixelFormat: 'yuv420p',
    rateMode: 'quality',
    videoBitrate: '12M',
    quality: 23,
    preset: 'balanced',
    gopSeconds: 2,
    audioCodec: 'aac',
    audioBitrate: '192k',
    audioSampleRate: 48000,
    audioChannels: 2,
    loudnessTarget: DEFAULT_LOUDNESS_LUFS,
    truePeakDb: DEFAULT_TRUE_PEAK_DB
  }
}

export function videoCodecInfo(id: VideoCodecId): VideoCodecInfo {
  return VIDEO_CODECS.find((item) => item.id === id) ?? VIDEO_CODECS[0]
}

export function audioCodecInfo(id: AudioCodecId): AudioCodecInfo {
  return AUDIO_CODECS.find((item) => item.id === id) ?? AUDIO_CODECS[0]
}

/**
 * 把设置收敛成自洽的组合。
 *
 * 界面上改一项可能让另一项变非法（换成 webm 之后 H.264 就不能用了），
 * 与其在 UI 里写一堆联动分支，不如每次改动后统一过一遍这个函数。
 * `available` 是主进程报上来的实际可用编码器名单，传空表示不过滤。
 */
export function reconcileSettings(settings: ExportSettings, available?: string[]): ExportSettings {
  const next = { ...settings }
  const canUse = (codec: string): boolean => !available || available.length === 0 || available.includes(codec)

  // 1. 视频编码器要同时满足「容器能装」和「本机有」
  let vInfo = videoCodecInfo(next.videoCodec)
  if (!vInfo.containers.includes(next.container) || !canUse(next.videoCodec)) {
    const fallback = VIDEO_CODECS.find(
      (item) => item.containers.includes(next.container) && canUse(item.id)
    )
    if (fallback) {
      next.videoCodec = fallback.id
      vInfo = fallback
    }
  }

  if (next.pixelFormat !== 'yuv444p' || !supportsFullChroma(next.videoCodec)) next.pixelFormat = 'yuv420p'

  // 2. 码率模式要在该编码器支持的范围内
  if (!vInfo.rateModes.includes(next.rateMode)) next.rateMode = vInfo.rateModes[0]

  // 3. 质量值要落在该编码器的量纲里（nvenc 的 CQ 和 svtav1 的 CRF 上限不同）
  if (vInfo.qualityRange) {
    const { min, max, default: def } = vInfo.qualityRange
    if (!Number.isFinite(next.quality) || next.quality < min || next.quality > max) next.quality = def
  }

  // 4. 音频编码器同样要容器能装
  let aInfo = audioCodecInfo(next.audioCodec)
  if (!aInfo.containers.includes(next.container) || (next.audioCodec !== 'none' && !canUse(next.audioCodec))) {
    const fallback = AUDIO_CODECS.find(
      (item) => item.containers.includes(next.container) && (item.id === 'none' || canUse(item.id))
    )
    if (fallback) {
      next.audioCodec = fallback.id
      aInfo = fallback
    }
  }
  if (aInfo.fixedSampleRate) next.audioSampleRate = aInfo.fixedSampleRate

  // 5. 响度：老调用方（存下来的设置、外部脚本）没有这两项 → 补默认；离谱的值拉回默认
  if (next.loudnessTarget === undefined) next.loudnessTarget = DEFAULT_LOUDNESS_LUFS
  if (next.loudnessTarget !== null && (!Number.isFinite(next.loudnessTarget) || next.loudnessTarget < -36 || next.loudnessTarget > -5)) {
    next.loudnessTarget = DEFAULT_LOUDNESS_LUFS
  }
  if (!Number.isFinite(next.truePeakDb) || next.truePeakDb < -9 || next.truePeakDb > 0) next.truePeakDb = DEFAULT_TRUE_PEAK_DB

  return next
}
