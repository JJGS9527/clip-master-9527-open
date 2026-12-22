/**
 * 把本地素材打包成「能直接塞进对话请求的视频」。
 *
 * ## 为什么需要这一层
 *
 * 「设置 → AI 剪辑 → 识别路径」里有「直接识别视频」这一档，界面上能选、
 * 提示词里也会告诉模型「画面识别方式：直接识别视频」。但在这个模块出现之前，
 * 整条链路里**没有任何地方能发出视频** —— `AgentChatMessage` 只有 `images`，
 * 打包函数只会产出 `image_url`。也就是说那一档是个空壳：选了它，实际仍然是抽帧，
 * 而提示词还在告诉模型它看到的是连续视频。
 *
 * ## 为什么不能直接把素材文件发过去
 *
 * MiMo 的《视频理解》写明两条路：公网 URL 或 Base64，并且**不支持本地文件上传**。
 * 本地素材只能走 Base64，而 Base64 方式单个视频上限 50MB —— 一条十分钟的
 * 1080p 口播素材轻松几百 MB，原样编码必然超限。
 *
 * ## 压缩为什么不会牺牲识别效果
 *
 * 因为压缩方式是**对齐模型的消费方式**，不是硬降质量：
 * - 模型按 `fps` 抽帧看画面（默认每秒 2 帧），源片 30/50/60fps 的绝大多数帧
 *   它根本不看。输出帧率降到 `fps` 本身，丢掉的都是不会被看的帧。
 * - `media_resolution` 有单帧像素/token 上限，4K 发过去也会被服务端缩掉。
 *   本地先缩到短边 720，省的是传输体积，模型看到的画面精度不变。
 * - 画面理解不需要声音，音轨直接去掉。
 *
 * 实测（真实素材，H.264 硬件编码）：
 * - 3840x2160 30fps 22 秒 92.5MB → 清晰档 5.04MB base64（24 倍）
 * - 1920x1080 50fps 112 秒 63.9MB → 清晰档 9.65MB base64（8.8 倍）
 * 默认档 400kbit/s 下，50MB 的预算够装约 12 分钟。
 */

/**
 * Base64 方式单个视频的体积上限（字节）。
 *
 * 依据 MiMo《视频理解》。注意这是**编码后**的上限，而 Base64 会把体积放大 4/3，
 * 所以二进制产物的预算要比它小一截，见 {@link visionVideoBinaryBudget}。
 */
export const VISION_VIDEO_BASE64_LIMIT_BYTES = 50 * 1024 * 1024

/**
 * 默认抽帧帧率。
 *
 * 取 MiMo 的默认值 2。这个值同时用于两处且**必须一致**：转码的输出帧率，
 * 以及请求里告诉模型的 `fps`。不一致的后果很隐蔽 —— 模型按 `fps` 推算
 * 「相邻帧之间隔了多久」，报出来的时间点会整体错位。
 */
export const VISION_VIDEO_DEFAULT_FPS = 2

/** MiMo 允许的 fps 区间。超出会被服务端拒绝。 */
export const VISION_VIDEO_FPS_MIN = 0.1
export const VISION_VIDEO_FPS_MAX = 10

/** 默认缩到短边多少像素。720 够看清字幕和表情，再高只是多传字节。 */
export const VISION_VIDEO_DEFAULT_SHORT_SIDE = 720

/**
 * 视频帧的解析精细度档次（MiMo 的 `media_resolution`）。
 * `default` 平衡效果与效率，`max` 提升细节识别但 token 明显更多。
 */
export type VisionVideoResolution = 'default' | 'max'

/**
 * 不同档位的视频码率（kbit/s）。
 *
 * 这个值直接决定「50MB 能装多长」，所以它同时是画质旋钮和时长旋钮。
 * 数值来自实测：短边 720 / 2fps 下 800k 已经能看清画面里的文字。
 */
export function visionVideoBitrateK(shortSide: number, fps: number): number {
  const base = shortSide <= 480 ? 400 : shortSide <= 720 ? 800 : 1500
  // 帧率高于默认值时按比例给一点余量，否则高帧率下每帧被压得太狠
  return fps > VISION_VIDEO_DEFAULT_FPS ? Math.round(base * 1.5) : base
}

/**
 * 二进制产物的体积预算（字节）。
 *
 * 留出 Base64 的 4/3 膨胀，再留一点余量给 Data URL 前缀和请求体里的其它字段。
 */
export function visionVideoBinaryBudget(): number {
  return Math.floor(VISION_VIDEO_BASE64_LIMIT_BYTES * 0.74)
}

/**
 * 在给定码率下，预算最多装多少秒。
 *
 * 用来在**转码之前**就把时长截到装得下的长度。先编码再发现超限的代价是
 * 白花一次转码时间，而且那时候只能报错，给不出「那就只看前 N 秒」的退路。
 */
export function visionVideoMaxSeconds(bitrateK: number): number {
  const bytesPerSec = (bitrateK * 1000) / 8
  return Math.max(1, Math.floor(visionVideoBinaryBudget() / bytesPerSec))
}

/**
 * 这个厂商的对话请求到底能不能带视频。
 *
 * **这是唯一真源，两边都必须读它**：决定「要不要花时间压视频」的那一头
 * （`agentTools.ts` 的 extract_clip_frames），和真正把视频写进请求体的那一头
 * （`main/llmChat.ts` 的 openaiVideoParts）。
 *
 * 两边各写一份判断是最难查的一类 bug：视频压了、也塞进消息了，但打包时被丢掉，
 * 于是模型收到一句「这是刚抓到的视频」却什么也没看到 —— 它会凭想象描述画面，
 * 而日志里每一步都显示成功。
 *
 * 目前只有 MiMo。别家不是不能支持，是 content part 的写法各不相同
 * （豆包 fps 在 video_url 内部、千问同级、MiniMax 用 detail），
 * 要一家一家按官方文档接，没接的就不要假装能用。
 */
export function providerAcceptsVideo(providerId: string | undefined): boolean {
  return providerId === 'mimo'
}

/**
 * 这个厂商的对话请求能不能带音频。
 *
 * 和 {@link providerAcceptsVideo} 同一个道理：**这是唯一真源**，决定「要不要花时间
 * 压音频」的那一头和真正写进请求体的那一头都读它。各写一份判断会导致音频压了、
 * 传了、打包时被丢掉，而模型收到一句「请听这段音频」却什么也没听到 ——
 * 它会凭文件名和上下文编一段描述出来，日志里每一步都显示成功。
 *
 * 目前只有 MiMo。它的形状是 `input_audio.data`（URL 与 base64 共用一个字段），
 * 而千问用 `input_audio: { data, format }`、豆包又是另一套 —— 没按各自文档接过的
 * 就不要放行。
 *
 * 官方限制：URL ≤100MB，Base64 ≤50MB；支持 MP3 / WAV / FLAC / M4A / OGG；
 * 不支持本地文件上传（所以只能走 base64）。
 */
export function providerAcceptsAudio(providerId: string | undefined): boolean {
  return providerId === 'mimo'
}

/**
 * 发给模型的音频，Base64 后的体积上限（官方《音频理解》：单个音频 ≤50MB）。
 *
 * 实际用不到这么大：压成 16k 单声道 64kbit/s 的 mp3 后，50MB base64 够装
 * 十几个小时。真正的约束是上下文窗口 —— 音频 token ≈ 秒数 × 6.25，
 * 1M 窗口对应约 44 小时，也不是瓶颈。所以这一项基本不会撞到，留着做兜底。
 */
export const VISION_AUDIO_BASE64_LIMIT_BYTES = 50 * 1024 * 1024

export type VisionVideoRequest = {
  /** 源素材的绝对路径。 */
  sourcePath: string
  /** 从第几秒开始。 */
  startSec: number
  /** 要几秒。超过预算能装的长度时会被截断，并在结果里说明。 */
  durationSec: number
  /** 抽帧帧率，默认 {@link VISION_VIDEO_DEFAULT_FPS}。 */
  fps?: number
  /** 缩到短边多少像素，默认 {@link VISION_VIDEO_DEFAULT_SHORT_SIDE}。 */
  shortSide?: number
  /** 解析精细度，默认 `default`。 */
  resolution?: VisionVideoResolution
}

export type VisionVideoResult =
  | {
    ok: true
    mime: 'video/mp4'
    /** Base64 正文（不含 `data:` 前缀，前缀由打包请求的那一层补）。 */
    data: string
    fps: number
    resolution: VisionVideoResolution
    /** 实际装进去的秒数。可能小于请求的时长（被预算截断）。 */
    seconds: number
    /** 请求的秒数被截断时给一句能直接展示给用户的说明。 */
    truncatedNote?: string
    bytes: number
    encoder: string
  }
  | { ok: false; message: string }

/** 把 fps 夹到 MiMo 允许的区间内。 */
export function clampVisionFps(fps: number | undefined): number {
  if (!Number.isFinite(fps) || !fps) return VISION_VIDEO_DEFAULT_FPS
  return Math.min(VISION_VIDEO_FPS_MAX, Math.max(VISION_VIDEO_FPS_MIN, fps as number))
}
