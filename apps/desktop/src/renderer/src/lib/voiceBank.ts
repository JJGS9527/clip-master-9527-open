import { DASHAN_CODE, DASHAN_HINT, dashanModelChoice, isDashanModel, isDashanName } from '../../../shared/dashanVoice'
import { toolSession } from './toolSession'
import { afengScope } from './voiceProfile'
import { QWEN_CUSTOM } from '../../../shared/qwenCustomVoice'
import { useMemo } from 'react'
import type { TtsRequest, TtsUsed } from '../../../shared/tts'
import {
  builtinCode,
  cloudVoiceEntry,
  describeVoiceEntry,
  engineLabel,
  findVoiceEntry,
  localModelKey,
  localModelSupports,
  presetVoiceEntries,
  VOICE_KIND_LABEL,
  type VoiceEntry
} from '../../../shared/voiceBank'
import { bestLocalModelFor, effectiveTtsLanguage, localModelSpeaks } from '../../../shared/ttsLanguage'
import { useVoiceBank } from '../store/voiceBankStore'
import { useVoiceLibrary } from '../store/voiceLibraryStore'
import { capabilityChoices } from './capabilityPick'

/**
 * 音色库的渲染进程工具：合成完整列表、把一条音色换算成能发给 ttsGenerate 的请求（本地模型换成本机装的那个）、
 * 生成「这次用了什么音色」的说明。TTS 窗口「音色」页和 AI 配音（generate_voiceover / list_voices / save_voice）共用。
 */

let presetCache: VoiceEntry[] | null = null
function presets(): VoiceEntry[] {
  presetCache ??= presetVoiceEntries()
  return presetCache
}

/** 完整列表：随包 > 自己存的 > 云端我的音色 > 各引擎预置 */
export function allVoiceEntries(): VoiceEntry[] {
  const bank = useVoiceBank.getState()
  const cloud = useVoiceLibrary.getState().voices.map(cloudVoiceEntry)
  return [...bank.builtin, ...bank.saved, ...cloud, ...presets()]
}

export function useVoiceEntries(): VoiceEntry[] {
  const builtin = useVoiceBank((s) => s.builtin)
  const saved = useVoiceBank((s) => s.saved)
  const cloudVoices = useVoiceLibrary((s) => s.voices)
  return useMemo(
    () => [...builtin, ...saved, ...cloudVoices.map(cloudVoiceEntry), ...presets()],
    [builtin, saved, cloudVoices]
  )
}

export function findVoice(ref: string, engine?: string): { entry?: VoiceEntry; ambiguous?: VoiceEntry[] } {
  return findVoiceEntry(allVoiceEntries(), isDashanName(ref) ? DASHAN_CODE : ref, engine)
}

export function defaultVoiceEntry(channel?: unknown): VoiceEntry | undefined {
  const bank = useVoiceBank.getState()
  const code = afengScope(channel) ? bank.afengDefaultCode : bank.defaultCode
  return code ? allVoiceEntries().find((item) => item.code === code) : undefined
}

/** 本机装了的本地 TTS 模型（磁盘上的 id，带量化后缀） */
export async function installedLocalTts(): Promise<string[]> {
  const options = await capabilityChoices('tts').catch(() => [])
  return options.filter((item) => item.local && item.ready).map((item) => item.modelId)
}

/**
 * 按语种调整一次本地合成：模型念不了这个语种（实测表见 shared/ttsLanguage.ts）就换成本机装的、念得最好的那个。
 * 配音窗口和 AI 的 generate_voiceover 共用。云端引擎不动（各家自己处理语种）。
 */
export async function fitLanguage(request: TtsRequest): Promise<{ request: TtsRequest; note?: string; error?: string }> {
  if (request.engine !== 'local') return { request }
  const lang = effectiveTtsLanguage(request.language, request.text)
  if (localModelSpeaks(request.model || '', lang.id)) return { request: request.language ? { ...request, language: lang.id } : request }
  if (request.model === QWEN_CUSTOM) return { request, error: `Ryan 不支持${lang.name}，请改选对应语种的音色。` }
  const hit = bestLocalModelFor(lang.id, (await installedLocalTts()).filter((id) => id !== QWEN_CUSTOM))
  if (!hit) {
    return {
      request,
      error: `本机没装能念${lang.name}的本地模型（${lang.localModels.join(' / ')}），去「API 配置 → audio.cpp」下载一个`
    }
  }
  // 换了模型：原来模型的预置音色 ID 对新模型没用，去掉（参考音频照旧带着，音色还是那个人）
  return {
    request: { ...request, model: hit, voice: undefined, language: lang.id },
    note: `${request.model || '这个模型'} 念不好${lang.name}，这次改用 ${hit}`
  }
}

export type VoiceSynthesis =
  | { ok: true; request: Pick<TtsRequest, 'engine' | 'model' | 'voice' | 'referencePath' | 'referenceText' | 'instruct'>; note?: string }
  | { ok: false; message: string }

/**
 * 这条音色现在能不能用、用的话请求怎么填。
 *
 * 本地音色的模型写的是家族（voxcpm2），磁盘上是 voxcpm2-q8_0：在装了的里面找同一家；
 * 参考音频 / 描述音色不挑模型，同一家没装就换一个支持克隆 / 设计的本地模型（并说明换了）。
 * 云端只看这家的 Key 配没配（音色 ID 和模型照音色自己的来，千问复刻音色只能用创建时的模型）。
 */
export async function resolveVoiceSynthesis(entry: VoiceEntry): Promise<VoiceSynthesis> {
  const base = {
    voice: entry.voice,
    referencePath: entry.kind === 'reference' ? entry.refPath : undefined,
    referenceText: entry.kind === 'reference' ? entry.refText : undefined,
    instruct: entry.instruct
  }
  if (entry.engine !== 'local') {
    const ready = await window.desktop.ttsReady(entry.engine).catch(() => ({ ready: true, message: '' }))
    if (!ready.ready) return { ok: false, message: `${engineLabel(entry.engine)}还不能用：${ready.message}（去「菜单栏 → API 配置」补上）` }
    return { ok: true, request: { engine: entry.engine, model: entry.model, ...base } }
  }
  const installed = await installedLocalTts()
  if (entry.code === DASHAN_CODE) {
    if (!isDashanModel(entry.model)) return { ok: false, message: '猪大山固定使用 Qwen3-TTS 1.7B Base，不能换用其他模型。' }
    if (!base.referencePath || !base.referenceText) return { ok: false, message: '猪大山的参考音或原文缺失，请检查内置音色。' }
    const model = dashanModelChoice(installed)
    return model ? { ok: true, request: { engine: 'local', model, ...base } } : { ok: false, message: DASHAN_HINT }
  }
  const family = localModelKey(entry.model)
  const same = installed.find((id) => localModelKey(id) === family)
  if (same) return { ok: true, request: { engine: 'local', model: same, ...base } }
  if (entry.kind === 'preset') {
    return {
      ok: false,
      message: `本机没装「${entry.model}」，这个预置音色用不了：去「API 配置 → audio.cpp」下载这个模型（装了的本地 TTS：${installed.join('、') || '一个都没有'}）`
    }
  }
  const need = entry.kind === 'design' ? 'design' : 'clone'
  // VoxCPM2 优先：它走稳定版（分段 + 逐段转写质检），长稿最稳
  const candidates = installed
    .filter((id) => localModelSupports(id)[need])
    .sort((a, b) => Number(/^voxcpm2/i.test(b)) - Number(/^voxcpm2/i.test(a)))
  if (!candidates[0]) {
    return {
      ok: false,
      message: `本机没装能${need === 'clone' ? '用参考音频克隆' : '按描述设计音色'}的本地模型（VoxCPM2 / Qwen3-TTS 等），去「API 配置 → audio.cpp」下载一个`
    }
  }
  return { ok: true, request: { engine: 'local', model: candidates[0], ...base }, note: `「${entry.model}」没装，改用本机的 ${candidates[0]}` }
}

/** 试听要念的话：按音色的语言标签挑 */
export function previewTextFor(entry: VoiceEntry): string {
  const tags = entry.tags.join(' ')
  if (/日语/.test(tags)) return 'こんにちは、これは私の声のサンプルです。'
  if (/英文|美英|英英|English/i.test(tags) || (/法语|西语|意大利语|葡语|印地语/.test(tags) && entry.engine === 'local')) {
    return 'Hi there, this is a short preview of my voice. Thanks for listening.'
  }
  if (/粤语/.test(tags)) return '大家好，呢段係我嘅声音试听，多谢收听。'
  return '大家好，这是我的声音试听，欢迎收听今天的内容。'
}

export function previewCacheKey(entry: VoiceEntry, model: string): string {
  return ['v2', entry.engine, model, entry.voice ?? '', entry.refPath ?? '', entry.instruct ?? '', previewTextFor(entry)].join('|')
}

/**
 * 这一轮对话里配过的音色（generate_voiceover 每成功一次记一条）。
 * 风格工具（make_character_talk、其他配音工具…）是在工具内部调 generate_voiceover 的，
 * 它们自己的返回里不带音色 —— 所以记在这里，一轮结束时 runAgentTurn 按开始时间取出来，回复里没写就补上。
 */
const voicesUsed: Array<{ sessionId?: string; at: number; line: string; keys: string[] }> = []

export function recordVoiceUsed(line: string, keys: string[]): void {
  if (!line) return
  voicesUsed.push({ sessionId: toolSession()?.sessionId, at: performance.now(), line, keys: keys.filter(Boolean) })
  if (voicesUsed.length > 50) voicesUsed.splice(0, voicesUsed.length - 50)
}

/** since 之后配过的音色（去重，保留顺序） */
export function voicesUsedSince(since: number, sessionId?: string): Array<{ line: string; keys: string[] }> {
  const seen = new Set<string>()
  const out: Array<{ line: string; keys: string[] }> = []
  for (const item of voicesUsed) {
    if (item.sessionId !== sessionId || item.at < since || seen.has(item.line)) continue
    seen.add(item.line)
    out.push({ line: item.line, keys: item.keys })
  }
  return out
}

/** 随包音色 id（TtsUsed.builtinVoice）→ 音色 */
export function builtinEntryById(id: string | undefined): VoiceEntry | undefined {
  if (!id) return undefined
  const code = builtinCode(id)
  return useVoiceBank.getState().builtin.find((item) => item.code === code)
}

/**
 * 「这次配音用了什么音色」—— 工具返回给 AI、界面状态栏都用这一份。
 * entry 是调用方选定的音色（编号 / 默认音色）；没有的话从引擎回报的 used 里认（VoxCPM2 默认音色能对上随包音色）。
 */
export function describeVoiceUsed(input: {
  entry?: VoiceEntry
  used?: TtsUsed
  speed?: number
  source: string
}): Record<string, unknown> {
  const entry = input.entry ?? builtinEntryById(input.used?.builtinVoice)
  const used = input.used
  const speed = used?.speed ?? input.speed ?? 1
  const pitch = used?.pitch ?? 0
  const name = entry?.name ?? used?.voice ?? '（引擎没报）'
  const engineModel = `${engineLabel(used?.engine ?? entry?.engine ?? '')} / ${used?.model || entry?.model || '默认模型'}`
  const params = [`语速 ${Number(speed.toFixed(2))}`, `音调 ${pitch > 0 ? '+' : ''}${pitch} 半音${pitch && used?.pitchVia === 'ffmpeg' ? '（变调不变速补的）' : ''}`]
  const line = `配音音色：${name}${entry ? `（编号 ${entry.code}）` : ''} · ${engineModel} · ${params.join(' · ')} · ${input.source}`
  return {
    名字: name,
    ...(entry ? { 编号: entry.code, 类型: VOICE_KIND_LABEL[entry.kind], 参数: describeVoiceEntry(entry) } : {}),
    引擎: used?.engine ?? entry?.engine,
    模型: used?.model ?? entry?.model,
    ...(used?.voice ? { 引擎回报的音色: used.voice } : {}),
    语速: Number(speed.toFixed(2)),
    音调: pitch,
    来源: input.source,
    ...(used?.note ? { 说明: used.note } : {}),
    回复里写: line
  }
}
