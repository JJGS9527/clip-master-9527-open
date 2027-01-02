import { DASHAN_ID, DASHAN_MODEL, DASHAN_NAME, DASHAN_OPTIONS, DASHAN_SEEDS, isDashanModel, isDashanName } from '../shared/dashanVoice'
import { QWEN_CUSTOM, RYAN_ID, RYAN_SEED } from '../shared/qwenCustomVoice'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { API_PROVIDERS, mimoModelAlias, qwenDashScopeRoot, type ApiProviderId, type ApiSettings } from '../shared/apiSettings'
import {
  MIMO_TTS_CLONE_BASE64_LIMIT_BYTES,
  ttsEngineById,
  type TtsEngine,
  type TtsRequest,
  type TtsResult,
  type TtsUsed
} from '../shared/tts'
import { audioCppRunQueued } from './audioCpp'
import { builtinVoiceId, listBuiltinVoices } from './builtinVoices'
import { runFfmpeg, runFfprobeJson } from './ffmpeg'
import { loadApiSettings } from './apiSettingsStore'
import { mainCount, mainError, mainLog, mainSpan } from './fileLog'
import { ttsDir } from './paths'
import { masterTtsOutput, prepareReference } from './ttsMaster'
import { renderTimedVoice } from './timedVoice'
import { looksLikeVoiceWindows } from '../shared/voiceTiming'
import { effectiveTtsLanguage, localLanguageArgs, localModelSpeaks, normalizeTtsLanguage } from '../shared/ttsLanguage'
import { toTraditionalForCantonese } from '../shared/zhS2T'
import { checkedSegmentsTts, defaultVoice, voxcpmRobustTts, type Narration } from './ttsRobust'
import { httpBinaryLogged, httpLogged } from './runLog'

/**
 * TTS：本地 audio.cpp + 云端（豆包 openspeech V3 / OpenAI /audio/speech / Gemini TTS /
 * 千问 qwen-tts + 实时复刻音色 / 小米 MiMo chat/completions / MiniMax t2a_v2）。
 * 产物统一写成 mp3 或 wav（Gemini 返回裸 PCM 时自己包 WAV 头），
 * 交给渲染进程导入素材并入轨。
 */

function providerName(id: ApiProviderId): string {
  return API_PROVIDERS.find((item) => item.id === id)?.name ?? id
}

function summarize(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  return clean.length > 300 ? `${clean.slice(0, 300)}…` : clean
}

async function outputPath(ext: string): Promise<string> {
  const dir = ttsDir()
  await mkdir(dir, { recursive: true })
  return join(dir, `tts-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`)
}

/**
 * 统一落盘 + 校验。
 * 之前各引擎各写一遍 writeFile，没人检查「写出来的音频是不是空的」——
 * 空文件会一路进到时间线，表现成「TTS 成功了但没声音」。
 */
async function writeAudio(
  engineKind: string,
  target: string,
  buffer: Buffer,
  context: Record<string, unknown>
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!buffer.length) {
    mainCount(`tts.${engineKind}.emptyAudio`)
    mainError('tts', '合成返回了 0 字节音频，拒绝落盘', undefined, { engine: engineKind, ...context })
    return { ok: false, message: 'TTS 返回的音频是空的' }
  }
  try {
    await writeFile(target, buffer)
  } catch (error) {
    mainCount(`tts.${engineKind}.writeFailed`)
    mainError('tts', '音频写盘失败', error, { engine: engineKind, target, 字节: buffer.length })
    return { ok: false, message: `音频写入失败：${error instanceof Error ? error.message : '未知原因'}` }
  }
  mainLog('tts', 'info', '音频已落盘', {
    engine: engineKind,
    target,
    字节: buffer.length,
    KB: Math.round(buffer.length / 1024),
    ...context
  })
  if (buffer.length < 2048) {
    // 几百字节的 mp3 基本等于没内容，多半是文本被服务端拒了但仍返回 200
    mainLog('tts', 'warn', '音频文件过小（<2KB），可能几乎没有内容', {
      engine: engineKind,
      字节: buffer.length
    })
    mainCount(`tts.${engineKind}.tinyAudio`)
  }
  return { ok: true }
}

/** PCM(16bit) 前面加个 WAV 头，Gemini TTS 返回裸 PCM 时用 */
function wrapWav(pcm: Buffer, sampleRate: number, channels = 1): Buffer {
  const header = Buffer.alloc(44)
  const byteRate = sampleRate * channels * 2
  header.write('RIFF', 0)
  header.writeUInt32LE(36 + pcm.length, 4)
  header.write('WAVE', 8)
  header.write('fmt ', 12)
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20)
  header.writeUInt16LE(channels, 22)
  header.writeUInt32LE(sampleRate, 24)
  header.writeUInt32LE(byteRate, 28)
  header.writeUInt16LE(channels * 2, 32)
  header.writeUInt16LE(16, 34)
  header.write('data', 36)
  header.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([header, pcm])
}

/**
 * 从 WAV 头算时长。
 *
 * 为什么不用 ffprobe：这一步在 TTS 返回之后立刻要用，而答案就躺在刚拿到的
 * buffer 前几十个字节里 —— 为此起一个子进程不划算。拿不到就返回 0，
 * 调用方按「引擎没报时长」处理（`TtsResult.durationSec` 本来就是可选的）。
 *
 * 按 chunk 遍历而不是直接读固定偏移：标准 44 字节头之外，有些编码器会插
 * `LIST` / `fact` chunk，写死 offset 40 会把那些 chunk 的长度当成音频长度。
 */
function wavDurationSec(buffer: Buffer): number {
  if (buffer.length < 44) return 0
  if (buffer.subarray(0, 4).toString('ascii') !== 'RIFF') return 0
  if (buffer.subarray(8, 12).toString('ascii') !== 'WAVE') return 0
  let offset = 12
  let byteRate = 0
  while (offset + 8 <= buffer.length) {
    const id = buffer.subarray(offset, offset + 4).toString('ascii')
    const size = buffer.readUInt32LE(offset + 4)
    const body = offset + 8
    if (id === 'fmt ' && body + 16 <= buffer.length) {
      byteRate = buffer.readUInt32LE(body + 8)
    } else if (id === 'data') {
      if (byteRate <= 0) return 0
      // data 的 size 字段可能写着 0（流式写入的 wav），那就按实际剩余字节算
      const bytes = size > 0 ? Math.min(size, buffer.length - body) : buffer.length - body
      return Number((bytes / byteRate).toFixed(2))
    }
    // chunk 是偶数对齐的，奇数长度后面补一个填充字节
    offset = body + size + (size % 2)
  }
  return 0
}

function baseFields(settings: ApiSettings, id: ApiProviderId | undefined): Record<string, string> {
  return id ? (settings.providers[id]?.fields ?? {}) : {}
}

/* ───────────────── 本地 audio.cpp ───────────────── */

/**
 * 没有参考音频就合成不了的本地模型（按 audio.cpp 源码里的「requires reference audio」报错核对；
 * CosyVoice3、IndexTTS2 2026-11-29 实测过）
 */
const LOCAL_NEEDS_REFERENCE = /^(cosyvoice|index-tts|glm-tts|sopro-|fireredtts3-base|omnivoice)/i

async function localTts(request: TtsRequest, session?: Narration, referenceId?: string): Promise<TtsResult> {
  if (referenceId === DASHAN_ID) {
    if (!isDashanModel(request.model || '') || !request.referencePath || !request.referenceText) {
      return { ok: false, message: '猪大山需要本地 Qwen3-TTS 1.7B Base 和完整内置参考音。' }
    }
    const fixed = { ...request, voice: undefined, speed: 1, instruct: undefined, emotion: undefined, styleTags: undefined, energyScale: undefined }
    const result = await checkedSegmentsTts(request, (text, seed) => localTtsOnce({ ...fixed, text }, seed, true),
      'qwen-dashan', DASHAN_SEEDS[0], session)
    if (result.used) {
      result.used.builtinVoice = DASHAN_ID
      result.used.voice = DASHAN_NAME
    }
    return result
  }
  /**
   * VoxCPM2 走稳定版：固定音色 + 按句分段 + 逐段转写质检 + 拼接（见 ttsRobust.ts）。
   * 整段直接合成会随机换说话人（普通话里冒方言）、长文本切块续写会吞掉块开头的句子、结尾念成乱码，
   * 而且种子固定，同样的字重配结果一模一样。
   */
  if (/^voxcpm2/i.test(request.model || '')) return voxcpmRobustTts(request)
  // CustomVoice 使用本地预设，不能走 Base 无参考音频时的自动换声。
  if (request.model === QWEN_CUSTOM) {
    if (request.referencePath) return { ok: false, message: 'CustomVoice 只使用预设音色，克隆请选 Qwen3-TTS Base。' }
    const voice = request.voice?.trim().toLowerCase() || RYAN_ID
    if (voice !== RYAN_ID) return { ok: false, message: '这个本地预设仅支持 Ryan，请重新选择音色。' }
    const preset = { ...request, voice }
    const result = await checkedSegmentsTts(preset, (text, seed) => localTtsOnce({ ...preset, text }, seed), 'qwen-ryan', RYAN_SEED, session)
    if (result.used) result.used.builtinVoice = RYAN_ID
    return result
  }
  /**
   * Qwen3-TTS 1.7B 本地包是 Base 模型：没有内置音色，必须给参考音频克隆（不给就报「requires voice clone reference audio」）。
   * 2026-11-15 的对话里它被自动选中，配音连着失败两次（一次还是显存不够），模型绕了好几轮才想到点名 VoxCPM2。
   * 没给参考音频时直接改走 VoxCPM2 稳定版（本机装了的话），返回里说明换了。
   */
  if (/^qwen3-tts/i.test(request.model || '') && !request.referencePath) {
    mainLog('tts', 'info', 'Qwen3-TTS 要参考音频、这次没给，改用 VoxCPM2', { model: request.model })
    mainCount('tts.local.qwen3NoRef')
    const alt = await voxcpmRobustTts({ ...request, model: 'voxcpm2-q8_0' })
    if (alt.ok) {
      return {
        ...alt,
        used: { ...(alt.used ?? { engine: 'local', voice: '' }), model: 'voxcpm2-q8_0', note: 'Qwen3-TTS 要参考音频才能用，这次没给，改用 VoxCPM2' },
        message: `${alt.message ?? '配音完成'}（Qwen3-TTS 要参考音频才能用，这次没给，改用 VoxCPM2）`
      }
    }
    mainLog('tts', 'warn', 'VoxCPM2 也没配成，照原样用 Qwen3-TTS', { 原因: alt.message })
  }
  /**
   * CosyVoice3 / IndexTTS2 也走「逐段转写核对」：按句切段、每段合成完转写和原文比字，念错了换种子重配这一段
   * （2026-11-29 CosyVoice3 把「口播」念成「口锅」）。音色由参考音频决定，换种子不换人（CAM++ 声纹核对过）。
   * 每一段的合成还是下面这套单次合成，语速 / 情感 / 音色描述照旧。
   */
  const checked = LOCAL_CHECKED.exec(request.model || '')
  if (checked) return checkedSegmentsTts(request, (text, seed) => localTtsOnce({ ...request, text }, seed), checked[1].toLowerCase())
  return localTtsOnce(request)
}

/** 逐段转写核对的本地模型（引擎收 seed 参数、换种子不换人，都核对过） */
const LOCAL_CHECKED = /^(cosyvoice|index-tts|omnivoice)/i
/** 已知不收语速 / 语气的本地模型：逐段合成时不用每段都先失败一次 */
const STYLELESS_LOCAL = new Set<string>([QWEN_CUSTOM])

/** 本地 audio.cpp 单次合成（seed：逐段重配时换种子） */
async function localTtsOnce(request: TtsRequest, seed?: number, dashan = false): Promise<TtsResult> {
  const voice = request.voice?.trim() ?? ''
  const spoken = effectiveTtsLanguage(request.language, request.text).id
  const langArgs = localLanguageArgs(request.model || '', spoken)
  const speed = request.speed && request.speed > 0 && Math.abs(request.speed - 1) > 0.01 ? request.speed : undefined
  const run = (withStyle: boolean) =>
    audioCppRunQueued({
      task: 'tts',
      modelId: request.model || '',
      // 粤语稿换成繁体再送（OmniVoice 念「节奏 / 字幕」准得多，见 shared/zhS2T.ts）；逐段质检比字用的还是原文
      text: spoken === 'yue' ? toTraditionalForCantonese(request.text) : request.text,
      // 本地音色走 --voice-id（Kokoro 那种 id）；纯数字当 --speaker（多说话人模型）
      voiceId: voice && !/^\d+$/.test(voice) ? voice : undefined,
      speaker: voice && /^\d+$/.test(voice) ? voice : undefined,
      speakingRate: withStyle ? speed : undefined,
      instruct: withStyle ? request.instruct?.trim() || undefined : undefined,
      emotion: withStyle ? request.emotion?.trim() || undefined : undefined,
      // 语种按模型换算（Qwen3-TTS 要英文名、IndexTTS2 要语种码、VoxCPM2 不收；见 shared/ttsLanguage.ts）
      language: langArgs.language,
      // 音调不走 --pitch-shift：audio.cpp 里大多数 TTS 模型不收这个风格条件（带了整段失败），合成后统一用 ffmpeg 变调
      energyScale: request.energyScale,
      styleTags: withStyle ? request.styleTags?.filter((item) => item.trim()) : undefined,
      voiceRef: request.referencePath,
      referenceText: request.referenceText,
      ...(dashan ? { seed, requestOptions: { ...DASHAN_OPTIONS } } : request.model === QWEN_CUSTOM ? { seed } : seed !== undefined || langArgs.requestOptions ? { requestOptions: { ...(langArgs.requestOptions ?? {}), ...(seed !== undefined ? { seed: String(seed) } : {}) } } : {})
    })
  const hasStyle = Boolean(speed || request.instruct || request.emotion || request.styleTags?.length)
  const modelKey = (request.model || '').toLowerCase()
  let result: Awaited<ReturnType<typeof run>> =
    hasStyle && STYLELESS_LOCAL.has(modelKey) ? { ok: false, message: 'does not consume style conditions（已知）' } : await run(true)
  /**
   * 有的本地模型不收语速 / 语气（VoxCPM2：「session does not consume style conditions」），
   * 带了就整段失败。去掉这几项重合成一次；语速再用 ffmpeg atempo 变速不变调补回来，不让「快一点」悄悄失效。
   */
  let stretched = false
  if (!result.ok && /does not consume style|style condition|speaking[-_ ]?rate|unsupported.*(instruct|emotion)/i.test(result.message ?? '') && (speed || request.instruct || request.emotion || request.styleTags?.length)) {
    mainLog('tts', 'info', '本地模型不收语速 / 语气，去掉后重合成', { model: request.model, 原因: result.message, speed })
    mainCount('tts.local.styleRetry')
    STYLELESS_LOCAL.add(modelKey)
    result = await run(false)
    if (result.ok && result.path && speed) {
      const target = result.path.replace(/\.wav$/i, '') + `-x${speed.toFixed(2)}.wav`
      try {
        // atempo 每级只收 0.5–2：超出就串两级
        const s = Math.max(0.25, Math.min(4, speed))
        const chain = s > 2 ? `atempo=2,atempo=${(s / 2).toFixed(4)}` : s < 0.5 ? `atempo=0.5,atempo=${(s / 0.5).toFixed(4)}` : `atempo=${s.toFixed(4)}`
        await runFfmpeg(['-y', '-v', 'error', '-i', result.path, '-af', chain, '-c:a', 'pcm_s16le', target], undefined, { 阶段: '本地配音变速', speed: s })
        result = { ...result, path: target }
        stretched = true
      } catch (error) {
        mainError('tts', '本地配音变速失败，按原速给出', error, { speed })
      }
    }
  }
  if (!result.ok || !result.path) return { ok: false, message: result.message || '本地 TTS 失败' }
  const note = stretched ? `（这个模型不收语速，已用变速不变调做到 ${speed} 倍）` : ''
  return {
    ok: true,
    path: result.path,
    message: `${result.message || '本地 TTS 完成'}${note}`,
    used: {
      engine: 'local',
      model: request.model || '',
      voice: request.referencePath ? '参考音频克隆' : voice || (request.instruct?.trim() ? `音色描述「${request.instruct.trim().slice(0, 40)}」` : '模型默认音色')
    }
  }
}

/* ───────────────── 豆包语音合成 V3（HTTP 单向流式） ───────────────── */

/**
 * 把一段文本里首尾相接的多个 JSON 对象拆开（HTTP Chunked 的每个块是一个 JSON，块之间的分隔符文档没写：
 * 可能是换行，也可能什么都没有）。按括号深度切，字符串里的括号不算。
 */
function splitJsonObjects(text: string): unknown[] {
  const out: unknown[] = []
  let depth = 0
  let start = -1
  let inString = false
  let escaped = false
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]
    if (inString) {
      if (escaped) escaped = false
      else if (ch === '\\') escaped = true
      else if (ch === '"') inString = false
      continue
    }
    if (ch === '"') inString = true
    else if (ch === '{') {
      if (depth === 0) start = i
      depth += 1
    } else if (ch === '}' && depth > 0) {
      depth -= 1
      if (depth === 0 && start >= 0) {
        try {
          out.push(JSON.parse(text.slice(start, i + 1)))
        } catch {
          // 坏块跳过，最后看拼出来的音频够不够
        }
        start = -1
      }
    }
  }
  return out
}

/**
 * 豆包的「模型」→ 资源 ID + req_params.model。
 * 资源必须和音色族匹配：1.0 音色配 seed-tts-1.0，2.0 配 seed-tts-2.0，复刻 / 设计的 S_ 音色配 seed-icl-2.0。
 * 选的是公版资源、音色却是 S_ 开头时自动改走 seed-icl-2.0（否则必然 45000000）。
 */
function doubaoResource(model: string, voice: string): { resource: string; iclModel?: string } {
  const id = model.trim().toLowerCase()
  const custom = /^s_/i.test(voice) || /^custom_/i.test(voice)
  if (id === 'seed-tts-2.0-expressive') return { resource: 'seed-icl-2.0', iclModel: 'seed-tts-2.0-expressive' }
  if (id === 'seed-tts-2.0-standard' || id === 'seed-icl-2.0' || custom) {
    return { resource: 'seed-icl-2.0', iclModel: 'seed-tts-2.0-standard' }
  }
  if (id === 'seed-tts-1.0') return { resource: 'seed-tts-1.0' }
  return { resource: 'seed-tts-2.0' }
}

async function doubaoTts(fields: Record<string, string>, request: TtsRequest): Promise<TtsResult> {
  const appId = fields.speechAppId || ''
  const token = fields.speechAccessKey || ''
  const single = fields.speechApiKey || ''
  if (!single && !(appId && token)) {
    return { ok: false, message: '豆包 TTS 要填「语音 API Key」，或旧版的 App ID + Access Token' }
  }
  /**
   * 没给音色（AI 对话的 generate_voiceover 常常不传）时按模型取引擎表里的第一个公版音色；
   * 复刻模型没有默认音色，只能报错让调用方去「我的音色」选。
   */
  const engine = ttsEngineById('doubao')
  const modelId = request.model || engine?.model || 'seed-tts-2.0'
  const voice = (request.voice || engine?.voicesByModel?.[modelId]?.[0]?.id || '').trim()
  if (!voice) {
    return { ok: false, message: `豆包「${modelId}」要用 S_ 开头的复刻 / 设计音色：去 TTS 窗口「我的音色」页创建，或手填音色 ID` }
  }
  const { resource, iclModel } = doubaoResource(modelId, voice)
  // 语速：[-50, 100]，0 = 原速，100 = 2 倍，-50 = 0.5 倍
  const speed = request.speed && request.speed > 0 ? request.speed : 1
  const speechRate = Math.max(-50, Math.min(100, Math.round((speed - 1) * 100)))
  /**
   * additions 是 **JSON 字符串**（文档原样：Golang 示例就是 Sprintf 出来的串），不是对象。
   * disable_markdown_filter=true 才是「开启」Markdown 过滤（命名反直觉）：口播稿里的 **加粗** 不会被念成「星星」。
   */
  const additions: Record<string, unknown> = { disable_markdown_filter: true }
  const instruct = request.instruct?.trim()
  // 语音指令：2.0 公版音色直接可用；复刻音色要 expressive
  if (instruct && (resource === 'seed-tts-2.0' || iclModel === 'seed-tts-2.0-expressive')) additions.context_texts = [instruct]
  if (iclModel === 'seed-tts-2.0-expressive' && /<cot\b/i.test(request.text)) additions.use_tag_parser = true
  // 音调：additions.post_process.pitch，[-12, 12] 半音（《HTTP单向流式语音合成》）
  const pitch = Math.round(Math.max(-12, Math.min(12, Number(request.pitchShift) || 0)))
  if (pitch) additions.post_process = { pitch }
  const reqParams: Record<string, unknown> = {
    text: request.text,
    speaker: voice,
    audio_params: { format: 'mp3', sample_rate: 24000, speech_rate: speechRate },
    additions: JSON.stringify(additions)
  }
  if (iclModel) reqParams.model = iclModel
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Api-Resource-Id': resource,
    'X-Api-Request-Id': crypto.randomUUID()
  }
  /**
   * 新版控制台：X-Api-Key。旧版：《异步长文本》这一族 V3 接口用 X-Api-App-Id + X-Api-Access-Key
   * （HTTP 单向流式文档没写旧版鉴权，按同族推断）。
   */
  if (single) headers['X-Api-Key'] = single
  else {
    headers['X-Api-App-Id'] = appId
    headers['X-Api-Access-Key'] = token
  }
  const result = await httpLogged(
    'tts:doubao',
    'https://openspeech.bytedance.com/api/v3/tts/unidirectional',
    { method: 'POST', headers, body: JSON.stringify({ user: { uid: 'kb-desktop' }, req_params: reqParams }), timeoutMs: 600_000 },
    { slowMs: 60_000, data: { voice, resource, iclModel, 文本长度: request.text.length }, parseJson: false }
  )
  if (result.networkError) return { ok: false, message: `豆包 TTS 网络失败：${result.networkError}` }
  /**
   * 响应是一串 JSON 块：code=0 且有 data 的是音频（base64）；code=20000000 表示合成结束；
   * 其它 code 是错误。HTTP 非 200 时整段就是错误 JSON。
   */
  const chunks: Buffer[] = []
  let errorCode = 0
  let errorMessage = ''
  let finished = false
  for (const item of splitJsonObjects(result.text)) {
    const chunk = item as { code?: number; message?: string; data?: string | null }
    const code = Number(chunk.code ?? 0)
    if (code === 0 && typeof chunk.data === 'string' && chunk.data) chunks.push(Buffer.from(chunk.data, 'base64'))
    else if (code === 20000000) finished = true
    else if (code !== 0) {
      errorCode = code
      errorMessage = chunk.message ?? ''
    }
  }
  /**
   * 流里任何位置出现错误码都算失败：合成到一半报错时前面已经收了几块音频，
   * 原来照样当成功、把半截配音落了盘（听着像是句子被吞了）。
   */
  if (!result.ok || errorCode) {
    mainCount('tts.doubao.bizFailed')
    const hint =
      errorCode === 45000000 || /permission|access denied/i.test(errorMessage)
        ? '（音色和资源不匹配：1.0 音色选「语音合成 1.0」，_uranus_ 2.0 音色选「语音合成 2.0」，S_ 开头的复刻音色选「复刻音色 2.0」；也可能是没开通这个资源）'
        : ''
    mainError('tts', '豆包 TTS 失败', undefined, { status: result.status, 业务码: errorCode, voice, resource })
    return {
      ok: false,
      message: `豆包 TTS 失败 ${errorCode || result.status}：${errorMessage || summarize(result.text)}${hint}`
    }
  }
  if (!chunks.length) {
    mainCount('tts.doubao.noAudio')
    return { ok: false, message: `豆包 TTS 没有返回音频：${summarize(result.text)}` }
  }
  /**
   * 没收到结束码 20000000（《HTTP单向流式语音合成》：合成结束的成功状态码）= 流被截断了，音频可能不完整。
   * 收到的那部分照样给出去（重合成要再计费），但要明说。
   */
  if (!finished) {
    mainCount('tts.doubao.truncated')
    mainLog('tts', 'warn', '豆包 TTS 没收到结束码，音频可能不完整', { voice, resource, 块数: chunks.length })
  }
  const target = await outputPath('mp3')
  const written = await writeAudio('doubao', target, Buffer.concat(chunks), { voice, resource })
  if (!written.ok) return { ok: false, message: written.message }
  return {
    ok: true,
    path: target,
    used: { engine: 'doubao', model: modelId, voice, speed },
    pitchApplied: Boolean(pitch),
    message: finished
      ? `豆包 TTS 完成（${voice} · ${resource}）`
      : `豆包 TTS 返回的流没有正常结束，音频可能缺了结尾（${voice} · ${resource}）：听一下，不完整就重新合成`
  }
}

/* ───────────────── MiniMax 同步语音合成 t2a_v2 ───────────────── */

/** MiniMax TTS 的错误码 → 一句能照着做的话 */
function minimaxTtsHint(code: number): string {
  if (code === 1002 || code === 1039) return '触发限流（免费 10 次/分钟、充值 20 次/分钟），长稿请整段合成'
  if (code === 1004 || code === 2049) return 'API Key 无效'
  if (code === 1008) return '账户余额不足'
  if (code === 1042) return '文本里不可见 / 非法字符超过 10%'
  if (code === 2013) return '参数不对（检查音色 ID 和模型是否匹配）'
  if (code === 2042) return '没有权限用这个音色（复刻音色只能本账号用）'
  if (code === 1026) return '文本被判定涉敏'
  return ''
}

async function minimaxTts(engine: TtsEngine, fields: Record<string, string>, request: TtsRequest): Promise<TtsResult> {
  const apiKey = (fields.apiKey || fields.tokenPlanKey || '').trim()
  if (!apiKey) return { ok: false, message: 'MiniMax 还没填 API Key，去 API 设置里补上' }
  const base = (fields.openaiBaseUrl || 'https://api.minimaxi.com/v1').replace(/\/+$/, '')
  const model = request.model || engine.model || 'speech-2.8-hd'
  // 没给音色（AI 对话常常不传）就用引擎表里的第一个系统音色
  const voice = (request.voice || engine.voices[0]?.id || '').trim()
  if (!voice) return { ok: false, message: 'MiniMax 要选一个音色（或手填 voice_id）' }
  if (request.text.length >= 10000) return { ok: false, message: 'MiniMax 单次最多 1 万字，长稿请分段合成' }
  const voiceSetting: Record<string, unknown> = {
    // 原样传：系统音色 ID 里带空格和括号（Chinese (Mandarin)_News_Anchor），不能 trim 中间
    voice_id: voice,
    speed: Math.max(0.5, Math.min(2, request.speed && request.speed > 0 ? request.speed : 1)),
    vol: 1,
    // 语调 [-12, 12] 半音，0 = 原音色（《同步语音合成 HTTP》voice_setting.pitch）
    pitch: Math.round(Math.max(-12, Math.min(12, Number(request.pitchShift) || 0)))
  }
  /**
   * 情绪只发这个模型认的值（《同步语音合成 HTTP》emotion 只有 9 个取值，fluent / whisper 只有 2.6 认，2.8 明确不支持 whisper）。
   * 配音面板是下拉框选的不会错，但 AI 配音工具会把模型随口写的「开心」原样传过来 —— 不认识的丢掉并记一笔，别让整段合成报 2013。
   */
  const emotion = request.emotion?.trim()
  const listed = (engine.emotionOptions?.[model] ?? []).filter(Boolean)
  // 引擎表里没列的模型按文档的全集（9 个）放行
  const allowed = listed.length ? listed : ['happy', 'sad', 'angry', 'fearful', 'disgusted', 'surprised', 'calm', 'fluent', 'whisper']
  if (emotion && allowed.includes(emotion)) voiceSetting.emotion = emotion
  else if (emotion) {
    mainCount('tts.minimax.emotionDropped')
    mainLog('tts', 'warn', 'MiniMax 这个模型不认这个情绪，按自动处理', { model, emotion, 可选: allowed })
  }
  const body = {
    model,
    text: request.text,
    stream: false,
    voice_setting: voiceSetting,
    audio_setting: { sample_rate: 32000, bitrate: 128000, format: 'mp3', channel: 1 },
    // 让模型自己判断语种（中英混读的口播稿最稳）
    language_boost: 'auto',
    output_format: 'hex',
    aigc_watermark: false
  }
  const result = await httpLogged(
    'tts:minimax',
    `${base}/t2a_v2`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      timeoutMs: 600_000
    },
    { slowMs: 60_000, data: { model, voice, 文本长度: request.text.length } }
  )
  if (result.networkError) return { ok: false, message: `MiniMax TTS 网络失败：${result.networkError}` }
  const json = (result.json ?? {}) as {
    data?: { audio?: string } | null
    extra_info?: { audio_length?: number }
    base_resp?: { status_code?: number; status_msg?: string }
  }
  const code = Number(json.base_resp?.status_code ?? (result.ok ? 0 : -1))
  const hex = json.data?.audio?.trim() ?? ''
  if (!result.ok || code !== 0 || !hex) {
    mainCount('tts.minimax.failed')
    const hint = minimaxTtsHint(code)
    return {
      ok: false,
      message: `MiniMax TTS 失败 ${result.status}：${code} ${json.base_resp?.status_msg ?? summarize(result.text)}${hint ? `（${hint}）` : ''}`
    }
  }
  const target = await outputPath('mp3')
  const written = await writeAudio('minimax', target, Buffer.from(hex, 'hex'), { model, voice })
  if (!written.ok) return { ok: false, message: written.message }
  const lengthMs = Number(json.extra_info?.audio_length ?? 0)
  return {
    ok: true,
    path: target,
    durationSec: lengthMs > 0 ? lengthMs / 1000 : undefined,
    used: { engine: 'minimax', model, voice, speed: Number(voiceSetting.speed) },
    pitchApplied: Boolean(voiceSetting.pitch),
    message: `MiniMax TTS 完成（${model} · ${voice}）`
  }
}

/* ───────────────── OpenAI 兼容 /audio/speech ───────────────── */

async function openAiTts(engine: TtsEngine, fields: Record<string, string>, request: TtsRequest): Promise<TtsResult> {
  const base = (fields.baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '')
  const model = request.model || engine.model || 'gpt-4o-mini-tts'
  const voice = request.voice || 'alloy'
  const result = await httpBinaryLogged(
    'tts:openai',
    `${base}/audio/speech`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${fields.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        voice,
        input: request.text,
        response_format: 'mp3',
        speed: request.speed && request.speed > 0 ? request.speed : 1
      }),
      timeoutMs: 600_000
    },
    { slowMs: 60_000, data: { model, voice, 文本长度: request.text.length } }
  )
  if (result.networkError) return { ok: false, message: `OpenAI TTS 网络失败：${result.networkError}` }
  if (!result.ok) {
    return { ok: false, message: `OpenAI TTS 失败 ${result.status}：${summarize(result.errorText)}` }
  }
  const target = await outputPath('mp3')
  const written = await writeAudio('openai', target, result.body, { model, voice })
  if (!written.ok) return { ok: false, message: written.message }
  return { ok: true, path: target, used: { engine: 'openai', model, voice }, message: `OpenAI TTS 完成（${model} · ${voice}）` }
}

/* ───────────────── Gemini TTS（内联音频） ───────────────── */

async function geminiTts(engine: TtsEngine, fields: Record<string, string>, request: TtsRequest): Promise<TtsResult> {
  const base = (fields.baseUrl || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/+$/, '')
  const model = request.model || engine.model || 'gemini-3.1-flash-tts-preview'
  const voice = request.voice || 'Kore'
  const prefix =
    request.referencePath && request.referenceText
      ? `请用参考音频里的说话人音色朗读下面这句话（语气自然，不要读参考文本）：\n`
      : ''
  const result = await httpLogged(
    'tts:gemini',
    `${base}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(fields.apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': fields.apiKey },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: `${prefix}${request.text}` }] }],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } }
        }
      }),
      timeoutMs: 600_000
    },
    { slowMs: 60_000, data: { model, voice, 文本长度: request.text.length } }
  )
  if (result.networkError) return { ok: false, message: `Gemini TTS 网络失败：${result.networkError}` }
  if (!result.ok) return { ok: false, message: `Gemini TTS 失败 ${result.status}：${summarize(result.text)}` }
  const part = (result.json as {
    candidates?: Array<{ content?: { parts?: Array<{ inlineData?: { mimeType?: string; data?: string } }> } }>
  } | null)?.candidates?.[0]?.content?.parts?.find((item) => item.inlineData?.data)
  const data = part?.inlineData?.data ?? ''
  if (!data) {
    // 200 但没音频：通常是被安全策略挡了，响应里会有 finishReason
    mainCount('tts.gemini.noAudio')
    mainError('tts', 'Gemini TTS 返回 200 但没有音频数据', undefined, {
      model,
      voice,
      响应片段: summarize(result.text)
    })
    return { ok: false, message: `Gemini TTS 没有返回音频：${summarize(result.text)}` }
  }
  const audio = Buffer.from(data, 'base64')
  const mime = part?.inlineData?.mimeType ?? 'audio/L16'
  const target = await outputPath('wav')
  mainLog('tts', 'debug', 'Gemini 返回音频', {
    mime,
    原始字节: audio.length,
    需套WAV头: !mime.includes('wav')
  })
  // L16 是裸 PCM（24k 单声道），自己套 WAV 头；wav 就直接写
  const written = await writeAudio(
    'gemini',
    target,
    mime.includes('wav') ? audio : wrapWav(audio, 24000),
    { model, voice, mime }
  )
  if (!written.ok) return { ok: false, message: written.message }
  return { ok: true, path: target, used: { engine: 'gemini', model, voice }, message: `Gemini TTS 完成（${model} · ${voice}）` }
}

/* ───────────────── 千问 qwen-tts（DashScope） ───────────────── */

/**
 * 千问实时语音合成（qwen3-tts-vc / vd-realtime，WebSocket）—— 复刻 / 设计出来的千问音色只能走这条。
 *
 * 本地文档只有创建音色的 HTTP 接口，合成协议取自官方开源 DashScope SDK（qwen_tts_realtime.py）：
 * 握手带 Authorization → session.update（voice / mode / 格式）→ input_text_buffer.append → session.finish，
 * 服务端推 response.audio.delta（base64 PCM），合成完自己关连接。PCM 按 24kHz 16bit 单声道自己包 WAV 头。
 * Electron 38 的 Node（22.x）自带全局 WebSocket，支持握手自定义请求头（已在本机 Electron 里验证过）。
 */
async function qwenRealtimeTts(fields: Record<string, string>, request: TtsRequest, model: string): Promise<TtsResult> {
  const voice = (request.voice || '').trim()
  if (!voice) return { ok: false, message: `${model} 只能用「我的音色」页创建的千问音色，先去创建或选一个` }
  const Ctor = (globalThis as { WebSocket?: unknown }).WebSocket as
    | (new (url: string, init?: { headers?: Record<string, string> }) => WebSocket)
    | undefined
  if (typeof Ctor !== 'function') return { ok: false, message: '这个运行环境没有 WebSocket，千问实时合成用不了' }
  const root = qwenDashScopeRoot(fields.region || 'beijing', fields.workspaceId || '').replace(/\/+$/, '')
  const url = `${root.replace(/^http/i, 'ws')}/api-ws/v1/realtime?model=${encodeURIComponent(model)}`
  const speed = request.speed && request.speed > 0 ? Math.max(0.5, Math.min(2, request.speed)) : 1
  /** 音调：pitch_rate 是倍数 [0.5, 2.0]（DashScope SDK qwen_tts_realtime.update_session），半音换成 2^(n/12) */
  const semitones = Math.max(-12, Math.min(12, Number(request.pitchShift) || 0))
  const pitchRate = semitones ? Number(Math.pow(2, semitones / 12).toFixed(3)) : 1
  const startedAt = Date.now()
  mainLog('tts', 'info', '千问实时合成开始', { model, voice, 文本长度: request.text.length })
  const outcome = await new Promise<{ ok: true; pcm: Buffer } | { ok: false; message: string }>((resolve) => {
    const pcm: Buffer[] = []
    let settled = false
    let started = false
    let ws: WebSocket
    const finish = (value: { ok: true; pcm: Buffer } | { ok: false; message: string }): void => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      try {
        ws.close()
      } catch {
        // 已经关了
      }
      resolve(value)
    }
    const timer = setTimeout(() => finish({ ok: false, message: '千问实时合成超时（5 分钟）' }), 300_000)
    const send = (payload: Record<string, unknown>): void => {
      ws.send(JSON.stringify({ event_id: `event_${crypto.randomUUID().replace(/-/g, '')}`, ...payload }))
    }
    const start = (): void => {
      if (started || settled) return
      started = true
      send({
        type: 'session.update',
        session: {
          voice,
          mode: 'server_commit',
          response_format: 'pcm',
          sample_rate: 24000,
          ...(speed !== 1 ? { speech_rate: speed } : {}),
          ...(pitchRate !== 1 ? { pitch_rate: pitchRate } : {})
        }
      })
      send({ type: 'input_text_buffer.append', text: request.text })
      // 合成完缓冲区里剩下的文本后，服务端自己关连接
      send({ type: 'session.finish' })
    }
    try {
      ws = new Ctor(url, { headers: { Authorization: `Bearer ${fields.apiKey}` } })
    } catch (error) {
      clearTimeout(timer)
      resolve({ ok: false, message: `连不上千问实时合成：${error instanceof Error ? error.message : String(error)}` })
      return
    }
    // 正常会先收到 session.created 再开始；万一没有，1.5 秒后照样发
    ws.onopen = () => setTimeout(start, 1500)
    ws.onmessage = (event: MessageEvent) => {
      if (typeof event.data !== 'string') return
      let message: { type?: string; delta?: string; error?: { message?: string; code?: string } }
      try {
        message = JSON.parse(event.data) as typeof message
      } catch {
        return
      }
      if (message.type === 'session.created') start()
      else if (message.type === 'response.audio.delta' && typeof message.delta === 'string') {
        pcm.push(Buffer.from(message.delta, 'base64'))
      } else if (message.type === 'error') {
        const reason = `${message.error?.code ?? ''} ${message.error?.message ?? event.data.slice(0, 200)}`.trim()
        finish({
          ok: false,
          message: /not supported/i.test(reason)
            ? `千问不认这个音色（${reason}）：音色必须用创建它时的模型合成（复刻音色配 vc-realtime，设计音色配 vd-realtime）`
            : `千问实时合成失败：${reason}`
        })
      } else if (message.type === 'session.finished') {
        finish(pcm.length ? { ok: true, pcm: Buffer.concat(pcm) } : { ok: false, message: '千问实时合成结束了，但没收到音频' })
      }
    }
    ws.onerror = () => {
      // 错误后面一定跟着 close，统一在 close 里收尾
    }
    ws.onclose = (event: { code: number; reason: string }) => {
      if (pcm.length) finish({ ok: true, pcm: Buffer.concat(pcm) })
      else finish({ ok: false, message: `千问实时合成连接断开（${event.code}${event.reason ? ` ${event.reason}` : ''}），没有收到音频` })
    }
  })
  if (!outcome.ok) {
    mainCount('tts.qwenRealtime.failed')
    return { ok: false, message: outcome.message }
  }
  const wav = wrapWav(outcome.pcm, 24000)
  const target = await outputPath('wav')
  const written = await writeAudio('qwen', target, wav, { model, voice, 耗时ms: Date.now() - startedAt })
  if (!written.ok) return { ok: false, message: written.message }
  return {
    ok: true,
    path: target,
    durationSec: wavDurationSec(wav),
    used: { engine: 'qwen', model, voice, speed },
    pitchApplied: pitchRate !== 1,
    message: `千问实时合成完成（${model} · ${voice}）`
  }
}

/** Qwen-TTS 的 language_type（不传 = Auto，中英混读最稳） */
const QWEN_TTS_LANGUAGE: Record<string, string> = {
  zh: 'Chinese',
  en: 'English',
  ja: 'Japanese',
  ko: 'Korean',
  de: 'German',
  fr: 'French',
  ru: 'Russian',
  pt: 'Portuguese',
  es: 'Spanish',
  it: 'Italian'
}

/** 按文件头认音频格式（千问不同模型回的是 wav / mp3，链接上不一定带扩展名） */
function audioExtOf(bytes: Buffer): 'wav' | 'mp3' {
  return bytes.length >= 4 && bytes.subarray(0, 4).toString('ascii') === 'RIFF' ? 'wav' : 'mp3'
}

async function qwenTts(engine: TtsEngine, fields: Record<string, string>, request: TtsRequest): Promise<TtsResult> {
  // 复刻 / 设计音色的实时模型走 WebSocket
  if (/-realtime/i.test(request.model ?? '')) return qwenRealtimeTts(fields, request, String(request.model))
  // 域名根：后面拼 /api/v1/services/…（带 /api/v1 的 base 会拼出 /api/v1/api/v1，整条 404）
  const base = qwenDashScopeRoot(fields.region || 'beijing', fields.workspaceId || '').replace(/\/+$/, '')
  const model = request.model || engine.model || 'qwen3-tts-flash'
  /**
   * 两套非实时接口（百炼在线文档；本地 Qwen API 目录里没有语音合成文档，上线前请用真 Key 试一次）：
   * - Qwen-TTS（qwen3-tts-flash / qwen-tts…）：POST /api/v1/services/aigc/multimodal-generation/generation，
   *   input = { text, voice, language_type }，音色是 Cherry / Ethan 这一套；
   * - Qwen-Audio-TTS（qwen-audio-3.x-tts-*）与 CosyVoice：POST /api/v1/services/audio/tts/SpeechSynthesizer，
   *   input = { text, voice }，音色是 longan… 这一套 —— 音色必须是这个模型支持的，混用报 InvalidParameter。
   *   原来 qwen-audio-3.0-tts-plus 也发到 multimodal-generation、配 Cherry，两样都对不上。
   * 两边都回 output.audio.url（24 小时有效），再下载。
   */
  const audioTts = /^(qwen-audio-|cosyvoice-)/i.test(model)
  const voice = request.voice || (audioTts ? 'longanlingxin' : 'Cherry')
  const language = QWEN_TTS_LANGUAGE[(request.language ?? '').trim().toLowerCase()]
  const input: Record<string, unknown> = { text: request.text, voice }
  if (!audioTts && language) input.language_type = language
  if (request.speed && Math.abs(request.speed - 1) > 0.05) {
    // 两套 HTTP 接口都没有语速参数（实时合成才有 speech_rate），只能记一笔让人知道滑块没生效
    mainLog('tts', 'info', '千问非实时合成没有语速参数，这次按原速', { model, speed: request.speed })
  }
  const result = await httpLogged(
    'tts:qwen',
    audioTts
      ? `${base}/api/v1/services/audio/tts/SpeechSynthesizer`
      : `${base}/api/v1/services/aigc/multimodal-generation/generation`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${fields.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, input }),
      timeoutMs: 600_000
    },
    { slowMs: 60_000, data: { model, voice, 接口: audioTts ? 'SpeechSynthesizer' : 'multimodal-generation', region: fields.region || 'beijing', 文本长度: request.text.length } }
  )
  if (result.networkError) return { ok: false, message: `千问 TTS 网络失败：${result.networkError}` }
  if (!result.ok) return { ok: false, message: `千问 TTS 失败 ${result.status}：${summarize(result.text)}` }
  const url = (result.json as { output?: { audio?: { url?: string } } } | null)?.output?.audio?.url ?? ''
  if (!url) {
    mainCount('tts.qwen.noAudioUrl')
    mainError('tts', '千问 TTS 返回 200 但没有音频地址', undefined, {
      model,
      voice,
      响应片段: summarize(result.text)
    })
    return { ok: false, message: `千问 TTS 没有返回音频地址：${summarize(result.text)}` }
  }
  // 千问是两段式：先拿到 URL 再下载。第二段失败原来只报一个状态码，看不出是哪个环节
  const audio = await httpBinaryLogged('tts:qwen-download', url, { timeoutMs: 300_000 }, {
    slowMs: 60_000,
    data: { model, voice }
  })
  if (audio.networkError) return { ok: false, message: `下载千问音频网络失败：${audio.networkError}` }
  if (!audio.ok) return { ok: false, message: `下载千问音频失败 ${audio.status}` }
  // Qwen-TTS 回的是 wav：原来一律存成 .mp3，扩展名和内容对不上
  const target = await outputPath(audioExtOf(audio.body))
  const written = await writeAudio('qwen', target, audio.body, { model, voice })
  if (!written.ok) return { ok: false, message: written.message }
  return { ok: true, path: target, used: { engine: 'qwen', model, voice }, message: `千问 TTS 完成（${model} · ${voice}）` }
}

/* ───────────────── 小米 MiMo TTS（chat/completions + audio） ───────────────── */

/**
 * 把语速换成自然语言指令。
 *
 * MiMo **没有** `speed` / `pitch` / `volume` 这类数值参数（整份文档里一个都没有），
 * 语速情绪一律靠自然语言指令或文本标签控制。所以界面上的语速滑块只能翻译成一句话
 * —— 这是有损的，但比悄悄忽略用户的设置好：忽略的话滑块看着能动，实际不起作用。
 */
function mimoSpeedHint(speed: number | undefined): string {
  if (!speed || Math.abs(speed - 1) < 0.06) return ''
  if (speed >= 1.5) return '语速很快，像连珠炮一样。'
  if (speed > 1) return '语速偏快一些。'
  if (speed <= 0.7) return '语速很慢，每个字都放缓，留出停顿。'
  return '语速偏慢一些。'
}

/**
 * MiMo 语音合成。三个模型共用 `/chat/completions`，靠 model 和 `audio` 字段区分。
 *
 * ## 两条反直觉的规则（写错了会很难查）
 *
 * 1. **要念的文本必须放 `assistant` 消息**，不能放 user。放错位置的表现不是报错，
 *    而是念出来的内容不对。
 * 2. **user 消息是给风格指令用的，它的内容不会被念出来**。唯一例外是
 *    `voicedesign`：那个模型的 user 消息就是音色描述本身，且为必填。
 *
 * ## 三个模型的音色来源完全不同
 *
 * - `mimo-v2.5-tts`：`audio.voice` 填预置音色 ID（中文音色的 ID 就是中文字）
 * - `mimo-v2.5-tts-voiceclone`：`audio.voice` 填样本音频的 Data URL base64
 * - `mimo-v2.5-tts-voicedesign`：**没有** `voice` 字段，音色由 user 消息的描述决定
 */
async function mimoTts(engine: TtsEngine, fields: Record<string, string>, request: TtsRequest): Promise<TtsResult> {
  const base = (fields.openaiBaseUrl || 'https://api.xiaomimimo.com/v1').replace(/\/+$/, '')
  // 老型号（mimo-v2-tts 已下线）自动换成当前的 mimo-v2.5-tts，免得请求直接 404
  const model = mimoModelAlias(request.model || engine.model || 'mimo-v2.5-tts')
  const isClone = model.includes('voiceclone')
  const isDesign = model.includes('voicedesign')

  /**
   * user 消息：风格指令。voicedesign 下它就是音色描述本身，且必填。
   *
   * 只取 `instruct` 和语速 —— MiMo 没有独立的情绪参数（情绪写在同一段描述里），
   * 所以不读 `request.emotion`，否则那会是段永远为空的死代码。
   */
  const styleParts = [request.instruct?.trim() ?? '', mimoSpeedHint(request.speed)]
  const userContent = styleParts.filter(Boolean).join(' ')
  if (isDesign && !userContent) {
    return {
      ok: false,
      message: 'MiMo 音色设计需要一段音色描述（性别年龄 / 音色质感 / 情绪语气 / 语速节奏，1–4 句）。请填「音色描述」。'
    }
  }

  const audioOptions: Record<string, unknown> = { format: 'wav' }
  if (isClone) {
    const samplePath = request.referencePath?.trim() ?? ''
    if (!samplePath) {
      return { ok: false, message: 'MiMo 音色复刻需要一段参考音频（mp3 或 wav），请先选一个音频素材。' }
    }
    const ext = extname(samplePath).toLowerCase()
    if (ext !== '.mp3' && ext !== '.wav') {
      return { ok: false, message: `MiMo 音色复刻只收 mp3 和 wav，这个是 ${ext || '未知格式'}。` }
    }
    let sampleBase64 = ''
    try {
      sampleBase64 = (await readFile(samplePath)).toString('base64')
    } catch (error) {
      return { ok: false, message: `读不到参考音频：${error instanceof Error ? error.message : String(error)}` }
    }
    if (sampleBase64.length > MIMO_TTS_CLONE_BASE64_LIMIT_BYTES) {
      return {
        ok: false,
        message:
          `参考音频 Base64 后 ${(sampleBase64.length / 1024 / 1024).toFixed(1)}MB，超过 MiMo 的 10MB 上限。` +
          '截一小段（十几秒就够复刻）再试。'
      }
    }
    // MIME 必须和实际格式对上，官方给的取值是 audio/mpeg（mp3）或 audio/wav
    const mime = ext === '.mp3' ? 'audio/mpeg' : 'audio/wav'
    audioOptions.voice = `data:${mime};base64,${sampleBase64}`
  } else if (isDesign) {
    // 让服务端顺一遍播报文本；音色完全由 user 消息的描述决定，这里不能传 voice
    audioOptions.optimize_text_preview = true
  } else {
    audioOptions.voice = request.voice || 'mimo_default'
  }

  const messages: Array<Record<string, string>> = []
  if (userContent) messages.push({ role: 'user', content: userContent })
  else if (isClone) messages.push({ role: 'user', content: '' })
  // 这一条才是要念出来的内容
  messages.push({ role: 'assistant', content: request.text })

  const result = await httpLogged(
    'tts:mimo',
    `${base}/chat/completions`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${fields.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages, audio: audioOptions }),
      timeoutMs: 600_000
    },
    {
      slowMs: 60_000,
      data: {
        model,
        音色: isClone ? '(样本复刻)' : isDesign ? '(文字设计)' : String(audioOptions.voice ?? ''),
        风格指令: userContent || '(无)',
        文本长度: request.text.length
      }
    }
  )
  if (result.networkError) return { ok: false, message: `MiMo TTS 网络失败：${result.networkError}` }
  if (!result.ok) return { ok: false, message: `MiMo TTS 失败 ${result.status}：${summarize(result.text)}` }

  const data =
    (result.json as { choices?: Array<{ message?: { audio?: { data?: string } } }> } | null)?.choices?.[0]?.message
      ?.audio?.data ?? ''
  if (!data) {
    /**
     * 200 但没音频。最常见的原因是把要念的文本放进了 user 消息 ——
     * 那样模型会把它当成风格指令，没有可合成的内容。所以这条报错要点名这件事。
     */
    mainCount('tts.mimo.noAudio')
    mainError('tts', 'MiMo TTS 返回 200 但没有音频数据', undefined, {
      model,
      响应片段: summarize(result.text),
      提示: '检查要念的文本是否放在 assistant 消息里（放 user 会被当成风格指令）'
    })
    return { ok: false, message: `MiMo TTS 没有返回音频：${summarize(result.text)}` }
  }

  const audio = Buffer.from(data, 'base64')
  const target = await outputPath('wav')
  /**
   * 请求的是 `format: 'wav'`，所以返回的就是带头的完整 wav，直接落盘。
   * （`pcm16` 是给流式拼接用的，那种才需要自己套 WAV 头。）
   */
  const written = await writeAudio('mimo', target, audio, { model, 字节: audio.length })
  if (!written.ok) return { ok: false, message: written.message }
  const label = isClone ? '音色复刻' : isDesign ? '音色设计' : String(audioOptions.voice ?? '')
  /**
   * 时长从 WAV 头直接算出来。
   *
   * 官方响应体里没有时长字段，而调用方（配音落轨、AI 排画面）需要它 ——
   * 不报的话界面上这段配音显示「0 秒」，AI 也只能再去 probe 一次文件。
   */
  const durationSec = wavDurationSec(audio)
  return {
    ok: true,
    path: target,
    durationSec: durationSec || undefined,
    used: {
      engine: 'mimo',
      model,
      voice: isClone ? '参考音频克隆' : isDesign ? `音色描述「${userContent.slice(0, 40)}」` : String(audioOptions.voice ?? '')
    },
    message: `MiMo TTS 完成（${model} · ${label}${durationSec ? ` · ${durationSec}s` : ''}）`
  }
}

/* ───────────────── 音调（引擎没有这个参数时用 ffmpeg 补） ───────────────── */

/**
 * 变调不变速：asetrate 把采样率乘 2^(n/12)（音高和速度一起变），aresample 拉回原采样率，
 * atempo 再按 1/倍数 把速度还原。±12 半音时 atempo 正好落在 0.5–2 的单级范围里。
 * ffmpeg 是 LGPL 构建，没有 rubberband，这是不依赖额外库的做法。
 */
async function shiftPitch(path: string, semitones: number): Promise<string | null> {
  let rate = 24000
  try {
    const probe = (await runFfprobeJson(path)) as { streams?: Array<{ codec_type?: string; sample_rate?: string }> }
    const stream = probe.streams?.find((item) => item.codec_type === 'audio')
    if (Number(stream?.sample_rate) > 0) rate = Number(stream?.sample_rate)
  } catch (error) {
    mainLog('tts', 'warn', '变调前读不到采样率，按 24k 处理', { 原因: String(error) })
  }
  const factor = Math.pow(2, semitones / 12)
  const target = await outputPath('wav')
  try {
    await runFfmpeg(
      ['-y', '-v', 'error', '-i', path, '-af', `asetrate=${Math.round(rate * factor)},aresample=${rate},atempo=${(1 / factor).toFixed(5)}`, '-c:a', 'pcm_s16le', target],
      undefined,
      { 阶段: '配音变调', 半音: semitones }
    )
    return target
  } catch (error) {
    mainCount('tts.pitchShiftFailed')
    mainError('tts', '配音变调失败，按原音调给出', error, { semitones })
    return null
  }
}

/** 调用方没给音色时各引擎实际用的默认音色（和各引擎函数里的默认值一致），回报「用了什么音色」用 */
function engineDefaultVoice(engine: TtsEngine, model: string): string {
  if (engine.kind === 'openai') return 'alloy'
  if (engine.kind === 'gemini') return 'Kore'
  if (engine.kind === 'qwen') return /^(qwen-audio-|cosyvoice-)/i.test(model) ? 'longanlingxin' : 'Cherry'
  if (engine.kind === 'mimo') return 'mimo_default'
  return engine.voicesByModel?.[model]?.[0]?.id ?? engine.voices[0]?.id ?? ''
}

/* ───────────────── 入口 ───────────────── */

export async function ttsGenerate(request: TtsRequest): Promise<TtsResult> {
  // 时间稿每行必须独立卡点，但只能在同一份稿子内共享原声的音区。显式变调在检查之后照常应用。
  if (request.timed === true) {
    const session: Narration = {}
    return renderTimedVoice(request, (part) => generateTake(part, session), () => outputPath('wav'))
  }
  return generateTake(request)
}

async function generateTake(request: TtsRequest, session?: Narration): Promise<TtsResult> {
  if (looksLikeVoiceWindows(request.text ?? '')) {
    return { ok: false, message: '检测到时间稿。请在「文本」页勾选「按时间配音」并粘贴时间稿，或调用工具时传 timed=true。' }
  }
  const text = request.text?.trim() ?? ''
  // 请求全貌落一条，之后每种失败都能对回来（文本本身不入日志，只记长度）
  mainLog('tts', 'info', '收到 TTS 请求', {
    engine: request.engine,
    model: request.model,
    voice: request.voice,
    文本长度: text.length,
    speed: request.speed,
    有参考音频: Boolean(request.referencePath),
    language: request.language,
    emotion: request.emotion
  })
  if (!text) {
    mainLog('tts', 'warn', '没有要合成的文本')
    return { ok: false, message: '没有要合成的文本' }
  }
  if (request.engine === 'local' && isDashanName(request.voice || '')) {
    const preset = listBuiltinVoices().find(v => v.id === DASHAN_ID)
    if (!preset) return { ok: false, message: '未找到猪大山的内置参考音，请检查音色库。' }
    if (request.model && !isDashanModel(request.model)) return { ok: false, message: '猪大山固定使用 Qwen3-TTS 1.7B Base。' }
    request = { ...request, model: DASHAN_MODEL, voice: undefined, referencePath: preset.path, referenceText: preset.text }
  }
  const engine = ttsEngineById(request.engine)
  if (!engine) {
    mainCount('tts.unknownEngine')
    mainError('tts', '未知 TTS 引擎 id', undefined, { engine: request.engine })
    return { ok: false, message: `未知 TTS 引擎 ${request.engine}` }
  }
  if (engine.kind === 'unsupported') {
    mainLog('tts', 'warn', '该引擎尚未接入', { engine: engine.label, note: engine.note })
    return { ok: false, message: `${engine.label} ${engine.note ?? '还没接'}` }
  }
  /**
   * 只能克隆、没有内置音色的本地模型（audio.cpp 里没参考音频直接报「requires reference audio」）：
   * 没给参考音频时用随包的默认音色，和 VoxCPM2 没给参考时的声音一致。
   * 2026-11-29 实测 CosyVoice3、IndexTTS2 不给参考都是整段失败，界面上只看到一句「ggml_cuda_init」。
   * Qwen3-TTS 不在这里：它没参考时换 VoxCPM2 合成（见 localTts）。
   */
  let defaultRefNote = ''
  // 语种：各种写法（English / 英语 / 广东话）统一成 id；本地模型没给就按文字猜，后面切句、质检、给模型传参都按它
  const givenLang = normalizeTtsLanguage(request.language)
  if (givenLang) request = { ...request, language: givenLang }
  if (engine.kind === 'local') {
    const lang = effectiveTtsLanguage(request.language, text)
    if (!request.language) request = { ...request, language: lang.id }
    // 实测念不了这个语种的本地模型直接说清楚，别合成出一段乱码（IndexTTS2 念俄语、Qwen3-TTS 念粤语）
    if (request.model && !localModelSpeaks(request.model, lang.id)) {
      const ok = lang.localModels.join(' / ')
      mainLog('tts', 'warn', '本地模型不支持这个语种', { model: request.model, 语种: lang.id })
      return { ok: false, message: `${request.model} 念不好${lang.name}（实测），换一个本地模型：${ok}` }
    }
  }
  if (engine.kind === 'local' && !request.referencePath?.trim() && LOCAL_NEEDS_REFERENCE.test(request.model || '')) {
    const dv = defaultVoice()
    if (dv) {
      request = { ...request, referencePath: dv.ref, referenceText: dv.text }
      defaultRefNote = '这个模型只能克隆，这次没给参考音频，用了默认音色（阿拉斯加解说男声）'
      mainLog('tts', 'info', '只能克隆的本地模型没给参考音频，改用默认音色', { model: request.model })
    }
  }
  // 本地克隆模型对参考音频挑长度、挑音量（见 ttsMaster.ts 的 prepareReference）
  const reference = engine.kind === 'local' ? request.referencePath?.trim() : undefined
  const referenceId = reference ? builtinVoiceId(reference) : undefined
  if (referenceId === DASHAN_ID) {
    const sample = listBuiltinVoices().find(v => v.id === DASHAN_ID)
    if (!sample?.text) return { ok: false, message: '内置猪大山缺少参考文字。' }
    request = { ...request, referenceText: sample.text, model: request.model || DASHAN_MODEL }
  }
  // 角色音已按原片标准制作，保留原始采样和对应原文。
  const prepared = engine.kind === 'local' && referenceId !== DASHAN_ID ? await prepareReference(request) : { request }
  const refNote = [defaultRefNote, prepared.note].filter(Boolean).join('；')
  request = prepared.request
  const settings = await loadApiSettings()
  const fields = baseFields(settings, engine.providerId)
  const result = await mainSpan(
    `tts:${engine.kind}`,
    async (): Promise<TtsResult> => {
      try {
        if (engine.kind === 'local') return await localTts(request, session, referenceId)
        if (engine.kind === 'doubao') return await doubaoTts(fields, request)
        if (engine.kind === 'openai') {
          if (!fields.apiKey) {
            mainLog('tts', 'warn', 'OpenAI 系引擎缺少 API Key', { provider: engine.providerId })
            return { ok: false, message: '还没填 API Key，去 API 设置里补上' }
          }
          return await openAiTts(engine, fields, request)
        }
        if (engine.kind === 'gemini') {
          if (!fields.apiKey) {
            mainLog('tts', 'warn', 'Gemini 缺少 API Key', { provider: engine.providerId })
            return { ok: false, message: '还没填 API Key，去 API 设置里补上' }
          }
          return await geminiTts(engine, fields, request)
        }
        if (engine.kind === 'mimo') {
          if (!fields.apiKey) {
            mainLog('tts', 'warn', 'MiMo 缺少 API Key', { provider: engine.providerId })
            return { ok: false, message: 'MiMo 还没填 API Key，去 API 设置里补上' }
          }
          return await mimoTts(engine, fields, request)
        }
        if (engine.kind === 'qwen') {
          if (!fields.apiKey) {
            mainLog('tts', 'warn', '千问缺少 DashScope API Key', { provider: engine.providerId })
            return { ok: false, message: '还没填 DashScope API Key，去 API 设置里补上' }
          }
          return await qwenTts(engine, fields, request)
        }
        if (engine.kind === 'minimax') return await minimaxTts(engine, fields, request)
        mainLog('tts', 'warn', '该厂商的 TTS 还没接', { provider: engine.providerId })
        return { ok: false, message: `${providerName(engine.providerId ?? 'openai')} 的 TTS 还没接` }
      } catch (error) {
        mainCount(`tts.${engine.kind}.threw`)
        mainError('tts', 'TTS 抛出未预期异常', error, {
          engine: engine.kind,
          model: request.model,
          voice: request.voice
        })
        return { ok: false, message: error instanceof Error ? error.message : 'TTS 失败' }
      }
    },
    { slowMs: 120_000, data: { engine: engine.kind } }
  )
  if (!result.ok) mainCount(`tts.${engine.kind}.failed`)
  let final = result
  if (result.ok && result.path) {
    const model = result.used?.model || request.model || engine.model || ''
    const builtinVoice = result.used?.builtinVoice || referenceId
    const used: TtsUsed = {
      engine: engine.id,
      model,
      voice: result.used?.voice || request.voice || (request.referencePath ? '参考音频克隆' : engineDefaultVoice(engine, model)),
      speed: result.used?.speed ?? (request.speed && request.speed > 0 ? request.speed : 1),
      ...(builtinVoice ? { builtinVoice } : {}),
      ...(result.used?.note ? { note: result.used.note } : {})
    }
    const semitones = Math.round(Math.max(-12, Math.min(12, Number(request.pitchShift) || 0)) * 10) / 10
    let path = result.path
    let message = result.message
    if (semitones) {
      if (result.pitchApplied) {
        used.pitch = semitones
        used.pitchVia = 'engine'
      } else {
        const shifted = await shiftPitch(result.path, semitones)
        if (shifted) {
          path = shifted
          used.pitch = semitones
          used.pitchVia = 'ffmpeg'
          message = `${message}（这个引擎没有音调参数，已用变调不变速做到 ${semitones > 0 ? '+' : ''}${semitones} 半音）`
        } else {
          message = `${message}（音调没调成，按原音调给出）`
        }
      }
    }
    // 音质体检：毛刺、齿音、峰值贴顶测出来才修（见 ttsMaster.ts），合格的原样返回
    // 唱歌（MiMo「(唱歌)」开头）不做逐句响度对齐：歌本来就有强弱
    const singing = /^\s*[（(]\s*唱歌/.test(request.text)
    const mastered = await masterTtsOutput(path, result.referenceUsed || request.referencePath, { level: !singing })
    if (mastered.changed) {
      path = mastered.path
      message = `${message}（音质修整：${mastered.note}）`
    }
    if (refNote) message = `${message}（${refNote}）`
    final = { ...result, path, message, used, pitchApplied: undefined, referenceUsed: undefined }
  }
  mainLog('tts', final.ok ? 'info' : 'warn', final.ok ? 'TTS 完成' : 'TTS 失败', {
    engine: engine.kind,
    path: final.path,
    used: final.used,
    message: final.message
  })
  return final
}

/** 判断某引擎是否可用（界面用它决定卡片是否可点） */
export async function ttsEngineReady(engineId: string): Promise<{ ready: boolean; message: string }> {
  const engine = ttsEngineById(engineId)
  if (!engine) {
    mainLog('tts:ready', 'warn', '查询了未知引擎', { engineId })
    return { ready: false, message: '未知引擎' }
  }
  if (engine.kind === 'unsupported') return { ready: false, message: engine.note ?? '还没接' }
  if (engine.kind === 'local') return { ready: true, message: '' }
  const settings = await loadApiSettings()
  const fields = engine.providerId ? (settings.providers[engine.providerId]?.fields ?? {}) : {}
  if (engine.kind === 'doubao') {
    const ready = Boolean(fields.speechApiKey || (fields.speechAppId && fields.speechAccessKey))
    // 「引擎卡片点不动」的唯一线索：到底是哪个字段没填
    if (!ready) {
      mainLog('tts:ready', 'debug', '豆包 TTS 未就绪', {
        有语音ApiKey: Boolean(fields.speechApiKey),
        有AppId: Boolean(fields.speechAppId),
        有AccessKey: Boolean(fields.speechAccessKey)
      })
    }
    return { ready, message: ready ? '' : '豆包要填语音 API Key，或 App ID + Access Token' }
  }
  if (engine.kind === 'minimax') {
    // MiniMax 有两种 Key：按量 API Key 或 Token Plan Key，任一即可
    const ready = Boolean(fields.apiKey || fields.tokenPlanKey)
    return { ready, message: ready ? '' : '还没填 MiniMax API Key' }
  }
  const ready = Boolean(fields.apiKey)
  if (!ready) {
    mainLog('tts:ready', 'debug', `${engine.label} 未就绪：缺 API Key`, { provider: engine.providerId })
  }
  return { ready, message: ready ? '' : '还没填 API Key' }
}
