/**
 * YuE2（audio.cpp）音乐生成的请求契约与时长换算。
 *
 * 参数表来源：`库\audio.cpp-dev\docs\models\yue2.md` 的 Request / Sampling Options，
 * 默认值同时对照了模型自带的 `sidecars/yue2-generation-config.json`。
 */

export type YueCot = 'off' | 'full' | 'melody'

/** 仅用于音乐页可选的本地生成模型。未指定时沿用历史 YuE2 设置。 */
export function localMusicFamily(id = ''): 'yue2' | 'ace_step' | 'heartmula' | 'stable_audio' {
  const name = id.trim().toLowerCase()
  if (name.startsWith('heartmula')) return 'heartmula'
  if (name.startsWith('ace-step')) return 'ace_step'
  if (name.startsWith('stable-audio')) return 'stable_audio'
  return 'yue2'
}

export type YueMusicRequest = {
  lyrics: string
  style?: string
  negative?: string
  cot?: YueCot
  seed?: number
  /** NAR 中点 ODE 步数（--request-option num_inference_steps），官方默认 32 */
  steps?: number
  modelId?: string
  /** 目标时长（秒）。0 = 不限制，由模型自己决定（上限 6:00） */
  durationSec?: number
  /**
   * true  = 固定时长：semantic_min_tokens 与 max 都设成同一个值，强制跑满
   * false = 只当上限：模型唱完可以提前结束（EOS），实际时长 ≤ 目标
   */
  exactDuration?: boolean
  /** 语义 CFG 强度（cfg_scale，0..20）。越大越贴 style，太大会发干 */
  cfgScale?: number
  /** 语义采样温度（0..5） */
  temperature?: number
  /** 语义 nucleus 采样（0..1） */
  topP?: number
  /** 语义 top-k（>=1） */
  topK?: number
  /** 语义重复惩罚（>0），压住「同一句唱个不停」 */
  repetitionPenalty?: number
  /** ABC 谱面文本，只有 cot=melody / full 才生效 */
  abc?: string
}

export type YueMusicResult = {
  ok: boolean
  path?: string
  message: string
}

/**
 * 一个语义 token 对应的秒数。
 *
 * = VAE 的 downsampling_ratio / sample_rate = 1920 / 48000 = 0.04s，
 * 也就是「一个语义 token 正好是一个 VAE 潜帧」。
 *
 * 这不是推算，是拿引擎实测标定过的：把 semantic_min_tokens 和
 * semantic_max_tokens 都钉在 1500 跑一次，`--metrics` 报
 * `audio_duration_ms=59998.7`（59.998 秒），1500 × 0.04 = 60.0。
 */
export const YUE_SECONDS_PER_TOKEN = 0.04

/** 语义阶段的 token 上限（模型 generation-config 里的 semantic.max_tokens） */
export const YUE_MAX_SEMANTIC_TOKENS = 9000

/** 模型能唱多长（秒）：9000 × 0.04 = 360s = 6:00 */
export const YUE_MAX_DURATION_SEC = YUE_MAX_SEMANTIC_TOKENS * YUE_SECONDS_PER_TOKEN

/** 官方默认的 NAR ODE 步数（generation-config 里的 ode_steps） */
export const YUE_DEFAULT_STEPS = 32

/** 秒 → 语义 token 数（夹在 1..9000） */
export function yueTokensForSeconds(sec: number): number {
  const tokens = Math.round(sec / YUE_SECONDS_PER_TOKEN)
  return Math.max(1, Math.min(YUE_MAX_SEMANTIC_TOKENS, tokens))
}

/** 语义 token 数 → 秒 */
export function yueSecondsForTokens(tokens: number): number {
  return tokens * YUE_SECONDS_PER_TOKEN
}

/**
 * 把请求里的时长与采样参数翻成 audio.cpp 的 `--request-option` 键值。
 *
 * 放在 shared 里是为了让界面和主进程共用同一套换算 ——
 * 界面上显示的「≈2:00」和引擎真正收到的 token 数必须是同一个算法算出来的，
 * 两边各写一份迟早对不上。
 *
 * 只产出**新增**的那几项；style / cot / seed / num_inference_steps 走
 * AudioCppRequest 的具名字段，不在这里重复，否则命令行上会出现同名重复项。
 */
export function yueSamplingOptions(request: YueMusicRequest): Record<string, string> {
  const options: Record<string, string> = {}
  const duration = Number(request.durationSec) || 0
  const family = localMusicFamily(request.modelId)
  if (family === 'stable_audio' && duration > 0) {
    options.duration_seconds = String(Math.min(YUE_MAX_DURATION_SEC, duration))
  }
  // HeartMuLa / ACE-Step 通过 audioCppRun 的具名参数控制时长。
  if (family !== 'yue2') return options
  if (duration > 0) {
    const tokens = yueTokensForSeconds(Math.min(duration, YUE_MAX_DURATION_SEC))
    options.semantic_max_tokens = String(tokens)
    // 固定时长：把下限也顶上去，EOS 在到达之前不被接受，于是刚好跑满
    if (request.exactDuration) options.semantic_min_tokens = String(tokens)
  }
  if (request.cfgScale != null && Number.isFinite(request.cfgScale)) {
    options.cfg_scale = String(Math.max(0, Math.min(20, request.cfgScale)))
  }
  if (request.temperature != null && Number.isFinite(request.temperature)) {
    options.semantic_temperature = String(Math.max(0, Math.min(5, request.temperature)))
  }
  if (request.topP != null && Number.isFinite(request.topP)) {
    options.semantic_top_p = String(Math.max(0, Math.min(1, request.topP)))
  }
  if (request.topK != null && Number.isFinite(request.topK)) {
    options.semantic_top_k = String(Math.max(1, Math.round(request.topK)))
  }
  if (request.repetitionPenalty != null && Number.isFinite(request.repetitionPenalty)) {
    options.semantic_repetition_penalty = String(Math.max(0.01, request.repetitionPenalty))
  }
  // ABC 谱面只在符号化规划路线下有意义，cot=off 时引擎会直接拒绝
  const abc = request.abc?.trim()
  if (abc && request.cot && request.cot !== 'off') options.abc = abc
  return options
}
