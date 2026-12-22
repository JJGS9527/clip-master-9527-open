/**
 * 云端「我的音色」：音色复刻（传一段自己的声音）/ 音色设计（一句话描述出一个声音）。
 *
 * 三家接口完全不一样（依据本地官方文档，2026-10 读）：
 * - MiniMax：先 `files/upload`（purpose=voice_clone）拿 file_id，再 `voice_clone`；设计是 `voice_design`。
 *   产出的音色是**临时的**：7 天内不正式合成一次就被删除（试听不算）；复刻要账号实名认证。
 * - 豆包：`/api/v3/tts/voice_clone` / `voice_design`，样本 base64 直传（≤10MB）；
 *   必须先在火山控制台买「复刻槽位」（S_ 开头的 speaker_id），结果存进这个槽位，合成走资源 seed-icl-2.0。
 * - 千问：`/api/v1/services/audio/tts/customization`（qwen-voice-enrollment / qwen-voice-design）；
 *   合成模型必须等于创建时的 target_model（实时合成，WebSocket）。
 *
 * 创建成功的音色存在渲染进程的音色库里（store/voiceLibraryStore.ts），TTS 页按引擎 + 模型列出来。
 * MiniMax 的 get_voice 查不到「还没正式用过」的音色，所以本地记录是唯一的来源。
 */

export type VoiceVendor = 'minimax' | 'doubao' | 'qwen'

export type VoiceCreateMode = 'clone' | 'design'

/** 一个创建好的云端音色 */
export type CustomVoice = {
  /** 合成时填的音色 ID（MiniMax voice_id / 豆包 speaker_id / 千问 voice） */
  id: string
  vendor: VoiceVendor
  /** 用哪个 TTS 模型合成（千问必须 = target_model；豆包是 seed-tts-2.0-standard；MiniMax 是推荐模型） */
  model: string
  /** 显示名 */
  name: string
  mode: VoiceCreateMode
  createdAt: string
  /** 过期时间（MiniMax 临时音色：创建后 7 天；正式合成过一次就转正） */
  expiresAt?: string
  /** 已经正式合成过（MiniMax 转正、豆包首次合成收槽位费） */
  activated?: boolean
  /** 试听音频（本地路径，可能已被清理） */
  demoPath?: string
  /** 设计时的描述 / 复刻样本名，给列表看 */
  detail?: string
}

export type VoiceCreateRequest = {
  vendor: VoiceVendor
  mode: VoiceCreateMode
  /** 显示名；也用来生成厂商要求的 voice_id / preferred_name（只留字母数字） */
  name: string
  /** 复刻：样本音频（本地路径，视频也行，只取音轨） */
  samplePath?: string
  /** 复刻：样本里念的原文（可选：豆包 / 千问拿它校验，MiniMax 填进 text_validation） */
  sampleText?: string
  /** 设计：音色描述 */
  prompt?: string
  /** 试听文本：MiniMax 设计、豆包设计、千问设计必填；复刻时可选 */
  previewText?: string
  /** 豆包：控制台买的复刻槽位（S_ 开头） */
  speakerId?: string
  /** MiniMax 试听模型 / 千问 target_model */
  model?: string
  /** 样本降噪 */
  denoise?: boolean
  /** 语种：zh / en …（豆包、千问用） */
  language?: string
}

export type VoiceCreateResult = {
  ok: boolean
  message: string
  voice?: CustomVoice
}

export type VoiceDeleteRequest = {
  vendor: VoiceVendor
  id: string
  mode: VoiceCreateMode
}

/** 千问复刻 / 设计音色对应的实时合成模型（创建时就要定死，合成必须一致） */
export const QWEN_VOICE_TARGETS: Record<VoiceCreateMode, string> = {
  clone: 'qwen3-tts-vc-realtime-2026-01-15',
  design: 'qwen3-tts-vd-realtime-2026-01-15'
}

/**
 * 厂商要求的自定义 ID：MiniMax voice_id 8–256 位、字母开头、只含字母数字 - _、不能以 - _ 结尾、全局唯一；
 * 千问 preferred_name ≤16 位字母数字下划线。名字里的中文都去掉，再补一段时间戳保证唯一。
 */
export function vendorVoiceId(name: string, maxLength: number): string {
  const ascii = name.replace(/[^A-Za-z0-9]/g, '').slice(0, Math.max(0, maxLength - 9))
  const stamp = Date.now().toString(36).slice(-8)
  const head = /^[A-Za-z]/.test(ascii) ? ascii : `kb${ascii}`
  return `${head}${stamp}`.slice(0, maxLength)
}
