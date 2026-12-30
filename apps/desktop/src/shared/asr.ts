import type { AssetTranscript } from '@kb/project-schema'
import type { ApiProviderId } from './apiSettings'

export type AsrPhase = 'queued' | 'extract' | 'transcribe' | 'done' | 'error'

export type AsrProgress = {
  requestId?: string
  assetId: string
  phase: AsrPhase
  percent: number
  message: string
}

export type AsrRequest = {
  requestId?: string
  assetId: string
  filePath: string
  force?: boolean
  /** 走哪个引擎：不传 / whisper = 本地 whisper-cli；其它 = 云厂商 id */
  providerId?: ApiProviderId | 'whisper' | ''
  /** 云引擎的模型 id（不传就用该厂商的 defaultAsrModel） */
  modelId?: string
  /** 豆包 openspeech：资源 id（不传用 volc.bigasr.auc） */
  resourceId?: string
  /** 本地 whisper 的语种（zh / en / es / ru / ja …，不传 = zh）。配音质检念外语时按对应语种转写 */
  language?: string
}

/**
 * 各厂商的 OpenAI 兼容 Base URL。
 *
 * 注意这只是「地址」，不代表都走 `/audio/transcriptions` —— MiMo 也在这张表里，
 * 但它的语音识别走的是 `/chat/completions`（见 {@link CLOUD_ASR_KINDS}）。
 */
export const CLOUD_ASR_OPENAI_BASES: Partial<Record<ApiProviderId, string>> = {
  openai: 'https://api.openai.com/v1',
  glm: 'https://open.bigmodel.cn/api/paas/v4',
  mimo: 'https://api.xiaomimimo.com/v1',
  hunyuan: 'https://tokenhub.tencentmaas.com/v1'
}

/** 每家云 ASR 走的接口形状 */
export type CloudAsrKind = 'openai' | 'doubao' | 'dashscope' | 'gemini' | 'mimo'

export const CLOUD_ASR_KINDS: Partial<Record<ApiProviderId, CloudAsrKind>> = {
  openai: 'openai',
  glm: 'openai',
  /**
   * MiMo **不是** OpenAI 兼容的 `/audio/transcriptions`。
   *
   * 官方《语音识别（MiMo-V2.5-ASR）》给的调用方式是 `/chat/completions` +
   * `input_audio` content part + `asr_options.language`，平台上**没有**
   * `/audio/transcriptions` 这个端点。原来这里写的是 `'openai'`，
   * 于是选 MiMo 云转写必然打到一个不存在的地址上 —— 这是个必然失败的配置，
   * 不是偶发问题。
   */
  mimo: 'mimo',
  hunyuan: 'openai',
  /**
   * 豆包走 openspeech 大模型录音文件识别**极速版**（`/api/v3/auc/bigmodel/recognize/flash`）：
   * 一次请求带 base64 直接回结果。标准版 submit/query 只收公网 URL，本地文件发不过去（见 main/asrCloud.ts）。
   */
  doubao: 'doubao',
  /** 千问：Fun-ASR 录音文件识别（异步，先传百炼临时 OSS）或 Fun-ASR-Flash（同步 base64，≤10MB） */
  qwen: 'dashscope',
  gemini: 'gemini'
}

/**
 * MiMo ASR 的硬限制（官方《语音识别》《模型列表》）。
 *
 * 三条一起决定了长音频必须切片：
 * - Base64 编码后 ≤ 10MB
 * - 上下文窗口 8K token（音频 token ≈ 秒数 × 6.25）
 * - **最大输出只有 2K token**，这是最紧的一条：中文约 1 字 1 token，
 *   2K 撑不下十分钟口播的逐字稿，超出会被静默截断成半截文本。
 */
export const MIMO_ASR_BASE64_LIMIT_BYTES = 10 * 1024 * 1024
export const MIMO_ASR_MAX_OUTPUT_TOKENS = 2048
/**
 * 每片切多长（秒）。
 *
 * 按最紧的那条（输出 2K token）反推：常速口播约每分钟 220 字，
 * 4 分钟约 880 字，离 2K token 还有两倍余量 —— 留这么多是因为语速快的素材
 * 能到每分钟 350 字以上，而截断是静默发生的，事后看不出来。
 */
export const MIMO_ASR_CHUNK_SEC = 240

/** MiMo ASR 支持的语种参数取值（官方 `asr_options.language`）。 */
export type MimoAsrLanguage = 'auto' | 'zh' | 'en'

/** 还没接的厂商 → 原因说明（界面里置灰并显示） */
export const CLOUD_ASR_DEDICATED: Partial<Record<ApiProviderId, string>> = {
  kling: '可灵没有 ASR',
  grok: 'Grok 没有 ASR',
  /**
   * 下面三家原来都标成 'openai'（打 `/audio/transcriptions`），但官方文档里都**没有**语音识别接口：
   * MiniMax《接口概览》只有 TTS / 复刻 / 设计 / 音乐，Kimi 只有对话与文件，DeepSeek 只有对话 ——
   * 选了必然 404。和「界面上能选、选了必然失败」那类 bug 同一个口径，直接标明没有。
   */
  minimax: 'MiniMax 没有语音识别接口（只有语音合成、音色复刻 / 设计、音乐）',
  kimi: 'Kimi 没有语音识别接口',
  deepseek: 'DeepSeek 没有语音识别接口'
}

export type AsrResult = {
  ok: boolean
  message: string
  assetId: string
  transcript?: AssetTranscript
}

export type ExtractFrameItem = {
  timestampSec: number
  ratio: number
  mime: 'image/jpeg'
  base64: string
}

export type ExtractFramesRequest = {
  assetId: string
  filePath: string
  timestampsSec: number[]
  ratios?: number[]
  /** 输出宽度（像素，默认 720）。按秒间隔抽很多帧时调小，省图片 token */
  width?: number
}

export type ExtractFramesResult = {
  ok: boolean
  message: string
  assetId: string
  frames: ExtractFrameItem[]
}
