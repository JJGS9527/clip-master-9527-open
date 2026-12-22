/**
 * AI 音效生成的参数契约。
 *
 * 和 `shared/yueMusic.ts` 同一个定位：**界面显示的和引擎收到的必须是同一套算法**。
 * 这里定义「哪个模型家族认哪些参数键、默认值是多少、上限在哪」，
 * 渲染层拿它渲染表单，主进程拿它拼命令行 —— 两边读同一份表，不会各写一份然后走偏。
 *
 * ## 为什么必须按家族分开
 *
 * audio.cpp 里三个能做音效的家族，连「时长」这一个参数的键名都不一样：
 * - `stable_audio` → `duration_seconds`
 * - `controlfoley` → `duration_sec`
 * - `midashenglm_gen` → `duration_sec`
 *
 * 而引擎是按模型契约（`request_option_keys`）**拒绝未知键**的，不是忽略。
 * 传错一个键的表现是整次生成失败并吐一句英文，所以这张表不能靠记性。
 * 参数依据来自 audio.cpp 自带文档：docs/models/stable_audio.md、controlfoley.md、midashenglm_gen.md。
 */

export type SfxFamily = 'stable_audio' | 'controlfoley' | 'midashenglm_gen'

export type SfxFamilySpec = {
  family: SfxFamily
  label: string
  /** 一句话说清这个家族擅长什么、提示词该怎么写 */
  hint: string
  /** 时长参数在这个家族里的键名 */
  durationKey: 'duration_seconds' | 'duration_sec'
  defaultSeconds: number
  maxSeconds: number
  /** 支持扩散步数（num_inference_steps） */
  steps: { supported: boolean; default: number; min: number; max: number }
  /** 支持 CFG 强度（guidance_scale） */
  guidance: { supported: boolean; default: number; min: number; max: number }
  /** 支持负向提示词（negative_prompt） */
  negativePrompt: boolean
  /**
   * 支持视频条件输入（`--request-option video=<path>`）。
   * 只有 ControlFoley 有 —— 它是照着画面配音的拟音模型，这是它存在的理由。
   */
  video: boolean
  /** 提示词语言。三个家族的文本编码器都是英文训练的，中文提示词效果差很多 */
  promptLanguage: 'en'
}

export const SFX_FAMILY_SPECS: Record<SfxFamily, SfxFamilySpec> = {
  stable_audio: {
    family: 'stable_audio',
    label: 'Stable Audio 3 Small SFX',
    hint: '专做短音效 / 拟音。提示词写「什么东西 + 什么动作 + 什么距离/材质」效果最好，例如 footsteps on gravel, close perspective, crisp natural stone texture。',
    durationKey: 'duration_seconds',
    defaultSeconds: 6,
    // 文档默认 120 秒，但这是音效模型，几十秒的「音效」基本等于氛围床，没必要开这么大
    maxSeconds: 47,
    steps: { supported: true, default: 8, min: 1, max: 64 },
    guidance: { supported: true, default: 1, min: 0, max: 12 },
    negativePrompt: true,
    video: false,
    promptLanguage: 'en'
  },
  controlfoley: {
    family: 'controlfoley',
    label: 'ControlFoley（可跟画面）',
    hint: '拟音模型，能只按文字生成，也能跟着一段视频生成（给它一个视频路径，声音会对上画面里的动作）。步数默认 25，比 Stable Audio 慢不少。',
    durationKey: 'duration_sec',
    defaultSeconds: 8,
    maxSeconds: 30,
    steps: { supported: true, default: 25, min: 1, max: 80 },
    guidance: { supported: true, default: 4.5, min: 0, max: 15 },
    negativePrompt: true,
    video: true,
    promptLanguage: 'en'
  },
  midashenglm_gen: {
    family: 'midashenglm_gen',
    label: 'MiDashengLM-Gen（结构化混音）',
    hint: '按标签生成一段混合音频，可以同时描述人声 / 音乐 / 音效 / 环境。提示词要用它的标签格式，例如 <|caption|> … <|sfx|> soft rain against a window <|env|> small quiet room at night。',
    durationKey: 'duration_sec',
    defaultSeconds: 10,
    maxSeconds: 30,
    // 这个家族没有 num_inference_steps，它是自回归 + 停止判据
    steps: { supported: false, default: 0, min: 0, max: 0 },
    guidance: { supported: true, default: 2, min: 1, max: 8 },
    negativePrompt: false,
    video: false,
    promptLanguage: 'en'
  }
}

/** 界面下拉里的顺序：默认那个放最前 */
export const SFX_FAMILY_ORDER: SfxFamily[] = ['stable_audio', 'controlfoley', 'midashenglm_gen']

/** 每个家族对应的默认模型 id（和 shared/localModelPacks.ts 里的下载包 id 对齐） */
export const SFX_FAMILY_MODEL: Record<SfxFamily, string> = {
  stable_audio: 'stable-audio-sfx',
  controlfoley: 'controlfoley',
  midashenglm_gen: 'midashenglm-gen'
}

/**
 * 模型 id → 音效家族。
 *
 * 只认这三个能做音效的；`stable-audio-music` / `stable-audio-medium` 虽然也是
 * `stable_audio` 家族，但那是音乐模型，不该出现在音效页的下拉里。
 */
export function sfxFamilyOfModel(modelId: string): SfxFamily | null {
  const id = modelId.trim().toLowerCase()
  if (!id) return null
  if (id.startsWith('stable-audio-sfx') || id.startsWith('stable-audio-open-small')) return 'stable_audio'
  if (id.startsWith('controlfoley')) return 'controlfoley'
  if (id.startsWith('midashenglm')) return 'midashenglm_gen'
  return null
}

export type SfxGenerateRequest = {
  /** 提示词（英文效果最好） */
  prompt: string
  negativePrompt?: string
  modelId: string
  /** 目标时长（秒） */
  durationSec: number
  /** 扩散步数。家族不支持时忽略 */
  steps?: number
  /** CFG 强度。家族不支持时忽略 */
  guidance?: number
  /** 0 = 随机 */
  seed?: number
  /** 视频条件输入的绝对路径（只有 ControlFoley 用） */
  videoPath?: string
}

export type SfxGenerateResult = {
  ok: boolean
  /** 生成出来的 wav 路径 */
  path?: string
  message: string
  /** 实际用的家族与模型，回写进自定义音效记录里，排查问题时要对得上 */
  family?: SfxFamily
  modelId?: string
  seed?: number
}

function clampNumber(value: number | undefined, min: number, max: number, fallback: number): number {
  const n = Number(value)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

/** 时长夹到家族的允许范围。0.5 秒是下限：比这更短的一律听不出内容 */
export function clampSfxSeconds(spec: SfxFamilySpec, seconds: number): number {
  return Number(clampNumber(seconds, 0.5, spec.maxSeconds, spec.defaultSeconds).toFixed(2))
}

/**
 * 把一次音效生成请求翻译成引擎的 `--request-option k=v` 表。
 *
 * **只发这个家族认识的键**。多发一个引擎就整次拒绝，所以每一项都要过 spec 的开关 ——
 * 这也是这张表必须存在的全部理由。
 */
export function sfxRequestOptions(spec: SfxFamilySpec, request: SfxGenerateRequest): Record<string, string> {
  const options: Record<string, string> = {
    [spec.durationKey]: String(clampSfxSeconds(spec, request.durationSec))
  }
  if (spec.steps.supported && request.steps != null) {
    options.num_inference_steps = String(
      Math.round(clampNumber(request.steps, spec.steps.min, spec.steps.max, spec.steps.default))
    )
  }
  if (spec.guidance.supported && request.guidance != null) {
    options.guidance_scale = String(
      clampNumber(request.guidance, spec.guidance.min, spec.guidance.max, spec.guidance.default)
    )
  }
  if (spec.negativePrompt && request.negativePrompt?.trim()) {
    options.negative_prompt = request.negativePrompt.trim()
  }
  if (spec.video && request.videoPath?.trim()) {
    options.video = request.videoPath.trim()
  }
  // seed 走 --request-option seed=（和 --seed 是同一个 options 表，引擎内部等价）
  if (request.seed != null && request.seed > 0) options.seed = String(Math.floor(request.seed))
  return options
}

/**
 * 从提示词凑一个音效名字。
 *
 * 音效不像歌有标题，但列表里总得有个能认的名字。取前几个词就够了 ——
 * 完整提示词在 tooltip 里看得到。
 */
export function sfxNameFromPrompt(prompt: string): string {
  const cleaned = prompt
    // MiDashengLM 的标签（<|sfx|> 之类）不是名字
    .replace(/<\|[^|]*\|>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!cleaned) return '未命名音效'
  const head = cleaned.split(/[,.;，。；]/)[0]?.trim() || cleaned
  return head.length > 20 ? `${head.slice(0, 20)}…` : head
}
