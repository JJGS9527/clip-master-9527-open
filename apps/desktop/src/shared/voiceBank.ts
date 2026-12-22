import { QWEN_CUSTOM, RYAN_ID } from './qwenCustomVoice'
/**
 * 音色库：TTS 窗口「音色」页和 AI 配音共用的一张音色表。
 *
 * 各引擎「指定声音」的方式不一样（照各家文档和 audio.cpp 的 model_specs 核对过）：
 * - **预置音色（音色 ID）**：Kokoro / Supertonic / Magpie / NeuTTS 这类本地模型，豆包公版、MiniMax 系统、千问、MiMo、
 *   OpenAI、Gemini 的预置音色 —— 合成时传一个音色 ID；
 * - **参考音频（克隆）**：VoxCPM2、Qwen3-TTS Base、Chatterbox、CosyVoice3… 这些本地模型没有内置音色，
 *   MiMo voiceclone 也一样：**每次合成都要把参考音频（+ 跟读文本）一起交给模型**。存成音色后，用它时程序自动把参考音频带上；
 * - **云端复刻 / 设计（音色 ID）**：MiniMax / 豆包 / 千问在云端复刻或设计出来的音色（「我的音色」页），合成时传它的 ID，
 *   千问还必须用创建时的 target_model；
 * - **音色描述（设计）**：MiMo voicedesign、VoxCPM2 / Qwen3-TTS 的 voice design —— 一段文字描述就是音色。
 *
 * 每个音色有一个**音色编号**（code），在列表里右键复制，粘进对话里 AI 就用这个音色配音（generate_voiceover 的 voice 收编号）。
 * 编号规则：预置 v-xxxxxx（按 引擎|模型|音色ID 算出来，固定不变）、随包 b-<id>、云端 c-xxxxxx、自己存的 s-xxxxxx。
 */
import { TTS_ENGINES, ttsEngineById, type TtsVoice } from './tts'
import type { CustomVoice } from './voiceLibrary'

export type VoiceKind = 'preset' | 'reference' | 'cloud' | 'design'

export type VoiceOrigin = 'preset' | 'builtin' | 'cloud' | 'saved'

export type VoiceEntry = {
  /** 音色编号（复制到对话里用） */
  code: string
  kind: VoiceKind
  origin: VoiceOrigin
  name: string
  /** TTS 引擎 id（local / doubao / minimax / qwen / mimo / openai / gemini） */
  engine: string
  /** 模型 id。本地参考音频 / 描述音色写的是模型家族（voxcpm2），合成时换成本机装的那个量化版 */
  model: string
  /** 预置 / 云端音色的音色 ID */
  voice?: string
  /** 参考音频（克隆用，合成时自动带上） */
  refPath?: string
  /** 参考音频里念的原文 */
  refText?: string
  /** 音色描述（设计音色）/ 风格指令 */
  instruct?: string
  tags: string[]
  /** 一句话说明（来源、参数） */
  detail?: string
  /** 现成的试听音频：参考音频本身、云端创建时的试听 */
  previewPath?: string
  createdAt?: string
  /** 提醒（MiniMax 临时音色几天内要用一次） */
  note?: string
}

/** 随包音色（resources/mg/voices/catalog.json），路径由主进程换成绝对路径 */
export type BuiltinVoice = {
  id: string
  name: string
  path: string
  /** 预设音色用此 ID，path 仅供试听。 */
  voice?: string
  text: string
  model: string
  tags: string[]
  detail: string
}

export const VOICE_KIND_LABEL: Record<VoiceKind, string> = {
  preset: '预置音色',
  reference: '参考音频克隆',
  cloud: '云端复刻 / 设计',
  design: '音色描述'
}

/** 用的时候要给模型什么 */
export const VOICE_KIND_HOW: Record<VoiceKind, string> = {
  preset: '合成时传音色 ID',
  reference: '合成时自动把参考音频 + 跟读文本交给模型',
  cloud: '合成时传云端音色 ID（引擎和模型跟着音色走）',
  design: '合成时把音色描述交给模型'
}

export function engineLabel(engineId: string): string {
  return ttsEngineById(engineId)?.label ?? engineId
}

/** FNV-1a 32 位，转 36 进制补齐 6 位：同一个 引擎|模型|音色 永远算出同一个编号 */
export function voiceHash(key: string): string {
  let h = 0x811c9dc5
  for (const ch of key) {
    h ^= ch.codePointAt(0) ?? 0
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h.toString(36).padStart(6, '0').slice(-6)
}

export function presetCode(engine: string, model: string, voice: string): string {
  return `v-${voiceHash(`${engine}|${model}|${voice}`)}`
}

export function cloudCode(vendor: string, id: string): string {
  return `c-${voiceHash(`${vendor}|${id}`)}`
}

export function builtinCode(id: string): string {
  return `b-${id}`
}

export function newSavedCode(): string {
  return `s-${voiceHash(`${Date.now()}|${Math.random()}`)}`
}

/** 本地模型表的 key（engine.models 里的 id）。磁盘上装的是带量化后缀的（voxcpm2-q8_0），要对回 voxcpm2 才查得到能力 */
export function localModelKey(modelId: string): string {
  const id = modelId.trim().toLowerCase()
  const local = ttsEngineById('local')
  const keys = (local?.models ?? []).map((item) => item.id.toLowerCase()).sort((a, b) => b.length - a.length)
  return keys.find((key) => id === key || id.startsWith(`${key}-`) || id.startsWith(`${key}_`)) ?? id
}

/** 本地模型能不能拿参考音频克隆 / 用描述设计音色 */
export function localModelSupports(modelId: string): { clone?: boolean; design?: boolean; emotion?: boolean } {
  return ttsEngineById('local')?.modelSupports?.[localModelKey(modelId)] ?? {}
}

/** 预置音色：每个引擎（和有固定音色表的模型）列出来的音色 */
export function presetVoiceEntries(): VoiceEntry[] {
  const out: VoiceEntry[] = []
  for (const engine of TTS_ENGINES) {
    if (engine.kind === 'unsupported') continue
    const seen = new Set<string>()
    const add = (model: string, item: TtsVoice): void => {
      // 带随包试听的预设在内置列表里有唯一编号，不重复创建 v- 编号。
      if (engine.id === 'local' && model === QWEN_CUSTOM && item.id === RYAN_ID) return
      const key = `${engine.id}|${item.id}`
      if (seen.has(key)) return
      seen.add(key)
      const modelName = engine.models?.find((m) => m.id === model)?.name ?? model
      out.push({
        code: presetCode(engine.id, model, item.id),
        kind: 'preset',
        origin: 'preset',
        name: item.name,
        engine: engine.id,
        model,
        voice: item.id,
        tags: item.tags ?? [],
        detail: `${engine.label} · ${modelName} · 音色 ID ${item.id}`
      })
    }
    for (const [model, list] of Object.entries(engine.voicesByModel ?? {})) {
      for (const item of list) add(model, item)
    }
    // 引擎级音色表配引擎默认模型（MiniMax / OpenAI / Gemini / MiMo 的预置音色哪个模型都按这张表）
    const fallbackModel = engine.model ?? ''
    if (!(engine.voicesByModel && fallbackModel in engine.voicesByModel)) {
      for (const item of engine.voices) add(fallbackModel, item)
    }
  }
  return out
}

/** 「我的音色」页在云端复刻 / 设计的音色 */
export function cloudVoiceEntry(voice: CustomVoice): VoiceEntry {
  let note: string | undefined
  if (voice.expiresAt && !voice.activated) {
    const days = Math.ceil((Date.parse(voice.expiresAt) - Date.now()) / 86_400_000)
    note = days > 0 ? `${days} 天内要正式合成一次，不然云端会删掉` : '可能已过期'
  }
  return {
    code: cloudCode(voice.vendor, voice.id),
    kind: 'cloud',
    origin: 'cloud',
    name: voice.name,
    engine: voice.vendor,
    model: voice.model,
    voice: voice.id,
    tags: ['我的音色', voice.mode === 'clone' ? '复刻' : '设计'],
    detail: `${engineLabel(voice.vendor)} · ${voice.model} · 音色 ID ${voice.id}${voice.detail ? ` · ${voice.detail}` : ''}`,
    previewPath: voice.demoPath,
    createdAt: voice.createdAt,
    note
  }
}

export function builtinVoiceEntry(voice: BuiltinVoice): VoiceEntry {
  return {
    code: builtinCode(voice.id),
    kind: voice.voice ? 'preset' : 'reference',
    origin: 'builtin',
    name: voice.name,
    engine: 'local',
    model: voice.model,
    ...(voice.voice ? { voice: voice.voice } : { refPath: voice.path, refText: voice.text }),
    tags: ['内置', ...voice.tags],
    detail: voice.detail,
    previewPath: voice.path
  }
}

/** 这条音色的参数，一行字（列表悬停、AI 回报都用它） */
export function describeVoiceEntry(entry: VoiceEntry): string {
  const parts = [`${entry.name}（${entry.code}）`, VOICE_KIND_LABEL[entry.kind], `${engineLabel(entry.engine)} / ${entry.model || '默认模型'}`]
  if (entry.voice) parts.push(`音色 ID ${entry.voice}`)
  if (entry.kind === 'reference') parts.push(entry.refText ? `参考音频 + 跟读文本「${entry.refText.slice(0, 24)}${entry.refText.length > 24 ? '…' : ''}」` : '参考音频（没有跟读文本）')
  if (entry.instruct) parts.push(`音色描述「${entry.instruct.slice(0, 40)}」`)
  return parts.join(' · ')
}

/**
 * instruct 写的是「什么样的声音」（性别、年龄、音色）而不只是语气 / 节奏。
 * 和 main/ttsRobust.ts 的 describesVoice 同一套词：写了声音就当用户要换人，不套默认音色。
 */
export function instructDescribesVoice(instruct: string | undefined): boolean {
  const s = instruct?.trim() ?? ''
  return Boolean(s) && /男|女|童|孩子|小孩|老人|老年|老者|少年|少女|大叔|阿姨|奶奶|爷爷|嗓|声线|音色|声音|低沉|浑厚|沙哑|磁性|萝莉|御姐|青年|中年|baritone|male|female|voice/i.test(s)
}

function norm(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, '')
}

/** 搜索：名字 / 编号 / 标签 / 引擎 / 模型 / 音色 ID / 说明，空格分开的几个词都要命中 */
export function searchVoiceEntries(entries: VoiceEntry[], query: string): VoiceEntry[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return entries
  return entries.filter((entry) => {
    const hay = [entry.name, entry.code, entry.engine, engineLabel(entry.engine), entry.model, entry.voice ?? '', entry.detail ?? '', entry.instruct ?? '', ...entry.tags]
      .join(' ')
      .toLowerCase()
    return words.every((word) => hay.includes(word))
  })
}

/**
 * 按用户 / AI 给的写法找音色：编号 > 「引擎/音色ID」> 音色 ID > 名字。
 * 名字重名时返回 ambiguous，让调用方报出来而不是随便挑一个。
 */
export function findVoiceEntry(
  entries: VoiceEntry[],
  ref: string,
  engine?: string
): { entry?: VoiceEntry; ambiguous?: VoiceEntry[] } {
  const want = ref.trim()
  if (!want) return {}
  const key = norm(want)
  const pool = engine ? entries.filter((item) => item.engine === engine) : entries
  const byCode = entries.find((item) => item.code.toLowerCase() === key)
  if (byCode) return { entry: byCode }
  const slash = want.indexOf('/')
  if (slash > 0) {
    const eng = want.slice(0, slash).trim()
    const id = want.slice(slash + 1).trim()
    const hit = entries.find((item) => item.engine === eng && item.voice === id)
    if (hit) return { entry: hit }
  }
  // 云端的「Ryan 甜茶」ID 也叫 Ryan。直接写名字选本地版，指定 qwen 或 qwen/Ryan 仍走云端。
  if (!engine && key === RYAN_ID) {
    const local = pool.find((item) => item.engine === 'local' && item.model === QWEN_CUSTOM && item.voice === RYAN_ID)
    if (local) return { entry: local }
  }
  const byId = pool.filter((item) => item.voice === want)
  if (byId.length === 1) return { entry: byId[0] }
  if (byId.length > 1) return { entry: byId[0] }
  const byName = pool.filter((item) => norm(item.name) === key)
  if (byName.length === 1) return { entry: byName[0] }
  if (byName.length > 1) return { ambiguous: byName }
  return {}
}
