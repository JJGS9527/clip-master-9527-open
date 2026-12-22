import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import type { ApiSettings } from '../shared/apiSettings'
import type { AssetTranscript, TranscriptSegment, TranscriptWord } from '@kb/project-schema'
import type { AsrProgress, AsrRequest, AsrResult } from '../shared/asr'
import { mainCount, mainError, mainLog } from './fileLog'
import { hasNonAscii, resolveSherpaRuntime, sherpaProvider } from './localRuntime'
import { runLogged } from './runLog'
import { explainNativeFailure, failureText } from './nativeFailure'

/**
 * Sherpa-ONNX 本地转写。
 *
 * 和 whisper 那条路的三个本质差别，决定了这个文件不能照抄 asrService：
 *
 * 1. **模型是目录不是文件**，而且「用哪个 flag」取决于模型族
 *    （Paraformer 用 `--paraformer=`，SenseVoice 用 `--sense-voice-model=`，
 *    Whisper 族要 encoder+decoder 两个，Transducer 要 encoder+decoder+joiner 三个…）。
 *    族别只能从目录里的文件名反推，见 detectFamily。
 * 2. **结果打在 stdout 上**（`GetResult().AsJsonString()`），不像 whisper 写 .json 文件。
 *    stderr 才是进度/日志，所以两条流必须分开收。
 * 3. **时间戳是 token 级而非词级**：`timestamps[i]` 与 `tokens[i]` 一一对应（单位秒），
 *    没有结束时间，要用下一个 token 的起点推。BPE 模型还要把词片拼回单词。
 *
 * 只支持 offline（非流式）模型 —— `sherpa-onnx-offline` 这个二进制就是这个定位，
 * streaming-* 模型塞进来会以一个很难懂的配置错退出，所以在 detectFamily 里直接挡掉。
 */

type SherpaFamily =
  | 'sense-voice'
  | 'paraformer'
  | 'whisper'
  | 'transducer'
  | 'nemo-ctc'
  | 'zipformer-ctc'
  | 'fire-red-asr'
  | 'fire-red-asr-ctc'
  | 'moonshine'
  | 'dolphin'
  | 'canary'
  | 'telespeech-ctc'
  | 'tdnn'

type FamilyPlan = { family: SherpaFamily; args: string[] }

/** 目录里找第一个匹配的文件名，返回完整路径；找不到返回空串 */
function pick(files: string[], dir: string, ...patterns: RegExp[]): string {
  for (const pattern of patterns) {
    // 优先 int8 量化版：体积小、速度快，官方包里两种常常同时存在
    const hits = files.filter((name) => pattern.test(name))
    if (!hits.length) continue
    const int8 = hits.find((name) => /int8/i.test(name))
    return join(dir, int8 ?? hits[0])
  }
  return ''
}

/**
 * 从模型目录推断族别并拼出对应的模型参数。
 *
 * 判定顺序有讲究：先按目录名里的族关键字判，再按文件特征兜底。
 * 反过来的话 `sherpa-onnx-whisper-*` 里也有 `encoder.onnx`，会被误判成 transducer。
 */
export function detectFamily(modelDir: string, modelId: string): FamilyPlan | { error: string } {
  let files: string[]
  try {
    files = readdirSync(modelDir)
  } catch (error) {
    return { error: `模型目录读不了：${error instanceof Error ? error.message : String(error)}` }
  }
  const onnx = files.filter((name) => /\.onnx$/i.test(name))
  if (!onnx.length) return { error: `「${modelId}」目录里没有任何 .onnx 文件，模型包可能没解压完整` }

  const id = modelId.toLowerCase()
  const dirHint = `${id} ${modelDir.toLowerCase()}`

  // 流式模型不能用 offline 二进制跑。不挡的话报错是一句看不懂的配置错。
  if (/streaming/.test(dirHint)) {
    return {
      error: `「${modelId}」是流式（streaming）模型，本地 sherpa 转写用的是 offline 引擎，请换一个非 streaming 的模型`
    }
  }

  if (/sense-voice/.test(dirHint)) {
    const model = pick(onnx, modelDir, /^model.*\.onnx$/i, /\.onnx$/i)
    return { family: 'sense-voice', args: [`--sense-voice-model=${model}`] }
  }
  if (/fire-red/.test(dirHint)) {
    const ctc = pick(onnx, modelDir, /ctc.*\.onnx$/i)
    // FireRedASR 有 CTC 与 encoder/decoder 两种包，flag 完全不同
    if (ctc) return { family: 'fire-red-asr-ctc', args: [`--fire-red-asr-ctc=${ctc}`] }
    const encoder = pick(onnx, modelDir, /encoder.*\.onnx$/i)
    const decoder = pick(onnx, modelDir, /decoder.*\.onnx$/i)
    if (!encoder || !decoder) return { error: `「${modelId}」缺 encoder 或 decoder` }
    return {
      family: 'fire-red-asr',
      args: [`--fire-red-asr-encoder=${encoder}`, `--fire-red-asr-decoder=${decoder}`]
    }
  }
  if (/whisper/.test(dirHint)) {
    const encoder = pick(onnx, modelDir, /encoder.*\.onnx$/i)
    const decoder = pick(onnx, modelDir, /decoder.*\.onnx$/i)
    if (!encoder || !decoder) return { error: `「${modelId}」缺 whisper 的 encoder 或 decoder` }
    return { family: 'whisper', args: [`--whisper-encoder=${encoder}`, `--whisper-decoder=${decoder}`] }
  }
  if (/moonshine/.test(dirHint)) {
    const pre = pick(onnx, modelDir, /preprocess.*\.onnx$/i)
    const enc = pick(onnx, modelDir, /encode.*\.onnx$/i)
    const uncached = pick(onnx, modelDir, /uncached[-_]?decode.*\.onnx$/i)
    const cached = pick(onnx, modelDir, /(?<!un)cached[-_]?decode.*\.onnx$/i)
    if (!pre || !enc || !uncached || !cached) {
      return { error: `「${modelId}」不是完整的 moonshine v1 包（要 preprocess/encode/uncached_decode/cached_decode 四个）` }
    }
    return {
      family: 'moonshine',
      args: [
        `--moonshine-preprocessor=${pre}`,
        `--moonshine-encoder=${enc}`,
        `--moonshine-uncached-decoder=${uncached}`,
        `--moonshine-cached-decoder=${cached}`
      ]
    }
  }
  if (/canary/.test(dirHint)) {
    const encoder = pick(onnx, modelDir, /encoder.*\.onnx$/i)
    const decoder = pick(onnx, modelDir, /decoder.*\.onnx$/i)
    if (!encoder || !decoder) return { error: `「${modelId}」缺 canary 的 encoder 或 decoder` }
    return { family: 'canary', args: [`--canary-encoder=${encoder}`, `--canary-decoder=${decoder}`] }
  }
  if (/dolphin/.test(dirHint)) {
    return { family: 'dolphin', args: [`--dolphin-model=${pick(onnx, modelDir, /^model.*\.onnx$/i, /\.onnx$/i)}`] }
  }
  if (/telespeech/.test(dirHint)) {
    return { family: 'telespeech-ctc', args: [`--telespeech-ctc=${pick(onnx, modelDir, /^model.*\.onnx$/i, /\.onnx$/i)}`] }
  }
  if (/paraformer/.test(dirHint)) {
    return { family: 'paraformer', args: [`--paraformer=${pick(onnx, modelDir, /^model.*\.onnx$/i, /\.onnx$/i)}`] }
  }
  // 到这里只剩「按文件特征判」：有 joiner 就是 transducer，否则按 ctc 处理
  const joiner = pick(onnx, modelDir, /joiner.*\.onnx$/i)
  if (joiner) {
    const encoder = pick(onnx, modelDir, /encoder.*\.onnx$/i)
    const decoder = pick(onnx, modelDir, /decoder.*\.onnx$/i)
    if (!encoder || !decoder) return { error: `「${modelId}」有 joiner 但缺 encoder/decoder` }
    return {
      family: 'transducer',
      args: [`--encoder=${encoder}`, `--decoder=${decoder}`, `--joiner=${joiner}`]
    }
  }
  if (/zipformer.*ctc|ctc.*zipformer/.test(dirHint)) {
    return {
      family: 'zipformer-ctc',
      args: [`--zipformer-ctc-model=${pick(onnx, modelDir, /^model.*\.onnx$/i, /\.onnx$/i)}`]
    }
  }
  if (/nemo|parakeet|conformer/.test(dirHint)) {
    return { family: 'nemo-ctc', args: [`--nemo-ctc-model=${pick(onnx, modelDir, /^model.*\.onnx$/i, /\.onnx$/i)}`] }
  }
  if (/tdnn/.test(dirHint)) {
    return { family: 'tdnn', args: [`--tdnn-model=${pick(onnx, modelDir, /\.onnx$/i)}`] }
  }
  return {
    error: `认不出「${modelId}」是哪种 sherpa 模型族（目录里的 onnx：${onnx.slice(0, 6).join(', ')}）。已支持：SenseVoice / Paraformer / Whisper / Transducer / NeMo-CTC / Zipformer-CTC / FireRedASR / Moonshine / Dolphin / Canary / TeleSpeech`
  }
}

/** token 分组：一个组对应最终文本里的一个「单位」（中文一个字 / 英文一个词） */
type TokenGroup = { startSec: number; endSec: number; logProb?: number }

/**
 * 把 token 切成组，只为了拿**时间**，不试图从 token 还原文字。
 *
 * 为什么不从 token 还原文字：很多模型用字节级 BPE，token 长这样
 * `["▁ƌŕş", "▁ƍĩĴ", "▁Ǝ", "š", "Į"]` —— 那些不是乱码，是把 UTF-8 字节
 * 映射到可打印码位的内部表示（模型目录里的 bbpe.model 就是这套映射）。
 * 想还原得复刻模型自己的 byte→unicode 表，版本一变就错。
 *
 * 而 sherpa 的 `text` 字段已经是**解码好的正确文本**。所以分工是：
 * 文字一律取自 `text`，token 只用来切时间点。
 *
 * `▁`（U+2581）标记一个新单位的开始；没有 `▁` 前缀的 token 是上一个单位的续片。
 * 实测 31 个 token → 27 个组，正好等于 `text` 的 27 个字。
 */
function groupTokens(
  tokens: string[],
  timestamps: number[],
  durations: number[],
  logProbs: number[],
  fallbackEndSec: number
): TokenGroup[] {
  const endOf = (index: number): number => {
    if (durations[index] !== undefined && durations[index] > 0) return timestamps[index] + durations[index]
    // 没有 durations（非 TDT 模型）就用下一个 token 的起点；最后一个用整段音频结束
    for (let next = index + 1; next < timestamps.length; next += 1) {
      if (timestamps[next] > timestamps[index]) return timestamps[next]
    }
    return Math.max(timestamps[index] + 0.12, fallbackEndSec)
  }

  const groups: TokenGroup[] = []
  for (let i = 0; i < tokens.length; i += 1) {
    const raw = tokens[i] ?? ''
    // 语言/情感/事件之类的特殊标记不是内容，也不占时间单位
    if (/^<\|.*\|>$/.test(raw) || /^<[a-z/]+>$/i.test(raw)) continue
    const start = timestamps[i] ?? 0
    const end = endOf(i)
    const isNewUnit = raw.startsWith('\u2581') || groups.length === 0
    if (isNewUnit) {
      groups.push({ startSec: start, endSec: end, logProb: logProbs[i] })
    } else {
      // 续片：并进上一组，只延长结束时间
      groups[groups.length - 1].endSec = end
    }
  }
  return groups
}

/**
 * 把 `text` 切成与 token 组一一对应的单位。
 *
 * 中文按字切，英文按空格切。返回 null 表示对不上 —— 这时不能硬套，
 * 否则字和时间会整体错位（比全部用均摊还糟，因为错位是渐进的、不容易看出来）。
 */
function splitTextToUnits(text: string, groupCount: number): string[] | null {
  const chars = [...text.replace(/\s+/g, '')]
  if (chars.length === groupCount) return chars
  const spaced = text.trim().split(/\s+/).filter(Boolean)
  if (spaced.length === groupCount) return spaced
  return null
}

/**
 * token 本身就是文字的模型（SenseVoice、Paraformer：中文一个字一个 token），按字对齐出词级时间。
 *
 * 这类模型的中文 token 没有 `▁` 前缀，{@link groupTokens} 会把整段并成一组，`splitTextToUnits` 再按空格切出 1 段
 * 正好「对上」—— 结果整段只有 1 个词、没有字级时间（2026-12-03 实测 SenseVoice 28 秒口播：82 个 token、1 个词）。
 *
 * 只在 token 去掉 `▁` / `@@` 后拼起来和 `text`（去空白）逐字一致时才用；字节级 BPE 的 token 是映射过的码位，
 * 拼不出 `text`，返回 null，照旧走 groupTokens。
 * 切词单位：一个非 ASCII 字（汉字、全角标点）一个词；连着的 ASCII（英文词、2025、1.02）合成一个词。
 * 起点取这个词第一个字所在 token 的时间戳，终点按最后一个字所在 token 推（同 groupTokens：下一个 token 的起点）。
 */
function alignCharTokens(
  tokens: string[],
  timestamps: number[],
  durations: number[],
  logProbs: number[],
  text: string,
  fallbackEndSec: number
): TranscriptWord[] | null {
  const owner: number[] = []
  let joined = ''
  for (let i = 0; i < tokens.length; i += 1) {
    const raw = tokens[i] ?? ''
    if (/^<\|.*\|>$/.test(raw) || /^<[a-z/]+>$/i.test(raw)) continue
    for (const char of raw.replace(/^\u2581+/, '').replace(/@@$/, '')) {
      if (/\s/.test(char)) continue
      joined += char
      owner.push(i)
    }
  }
  if (!joined || joined !== text.replace(/\s+/g, '')) return null
  const endOf = (index: number): number => {
    if (durations[index] !== undefined && durations[index] > 0) return timestamps[index] + durations[index]
    for (let next = index + 1; next < timestamps.length; next += 1) {
      if (timestamps[next] > timestamps[index]) return timestamps[next]
    }
    return Math.max(timestamps[index] + 0.12, fallbackEndSec)
  }
  const words: TranscriptWord[] = []
  let at = 0
  for (const match of text.matchAll(/[\x21-\x7e]+|[^\s\x00-\x7f]/gu)) {
    const length = [...match[0]].length
    const first = owner[at]
    const last = owner[at + length - 1]
    if (first === undefined || last === undefined || timestamps[first] === undefined) return null
    words.push({
      word: match[0],
      startMs: Math.round(timestamps[first] * 1000),
      endMs: Math.round(endOf(last) * 1000),
      confidence: logProbs[first] !== undefined ? Math.exp(logProbs[first]) : undefined
    })
    at += length
  }
  return at === owner.length ? words : null
}

/** 没有时间戳时按字符数均摊（和 whisper 那边的 splitSegmentWords 同一策略） */
function spreadWords(text: string, startSec: number, endSec: number): TranscriptWord[] {
  const chars = [...text.replace(/\s+/g, '')]
  if (!chars.length || endSec <= startSec) return []
  const span = (endSec - startSec) * 1000
  const base = startSec * 1000
  return chars.map((word, index) => ({
    word,
    startMs: Math.round(base + (span * index) / chars.length),
    endMs: Math.round(base + (span * (index + 1)) / chars.length)
  }))
}

export function parseSherpaJson(raw: string, modelId: string, audioSec: number): AssetTranscript {
  // stdout 里可能混着少量非 JSON 行，取第一个 { 到最后一个 } 之间的内容
  const start = raw.indexOf('{')
  const end = raw.lastIndexOf('}')
  if (start < 0 || end <= start) throw new Error('sherpa 没有输出 JSON 结果')
  const root = JSON.parse(raw.slice(start, end + 1)) as {
    text?: string
    lang?: string
    tokens?: string[]
    timestamps?: number[]
    durations?: number[]
    ys_log_probs?: number[]
    segment_texts?: string[]
    segment_timestamps?: number[]
    segment_durations?: number[]
  }

  const text = (root.text ?? '').trim()
  const tokens = Array.isArray(root.tokens) ? root.tokens : []
  const timestamps = Array.isArray(root.timestamps) ? root.timestamps : []
  const durations = Array.isArray(root.durations) ? root.durations : []
  const logProbs = Array.isArray(root.ys_log_probs) ? root.ys_log_probs : []

  const segments: TranscriptSegment[] = []
  const segTexts = Array.isArray(root.segment_texts) ? root.segment_texts : []
  const segStarts = Array.isArray(root.segment_timestamps) ? root.segment_timestamps : []
  const segDurations = Array.isArray(root.segment_durations) ? root.segment_durations : []
  for (let i = 0; i < segTexts.length; i += 1) {
    const segText = (segTexts[i] ?? '').trim()
    const segStart = segStarts[i]
    if (!segText || segStart === undefined) continue
    const segEnd = segDurations[i] !== undefined ? segStart + segDurations[i] : (segStarts[i + 1] ?? audioSec)
    segments.push({ text: segText, startMs: Math.round(segStart * 1000), endMs: Math.round(segEnd * 1000) })
  }
  // 没有分段信息就把整段文本当成一句，字幕断句器还能用
  if (!segments.length && text) {
    segments.push({ text, startMs: 0, endMs: Math.round(audioSec * 1000) })
  }

  // 文字取自 text（已解码），时间取自 token 分组。两边对不上就退回按字均摊。
  let words: TranscriptWord[] = []
  const aligned = timestamps.length && tokens.length && text ? alignCharTokens(tokens, timestamps, durations, logProbs, text, audioSec) : null
  if (aligned) {
    words = aligned
  } else if (timestamps.length && tokens.length && text) {
    const groups = groupTokens(tokens, timestamps, durations, logProbs, audioSec)
    const units = splitTextToUnits(text, groups.length)
    if (units) {
      words = units.map((word, index) => ({
        word,
        startMs: Math.round(groups[index].startSec * 1000),
        endMs: Math.round(groups[index].endSec * 1000),
        confidence: groups[index].logProb !== undefined ? Math.exp(groups[index].logProb) : undefined
      }))
    } else {
      // 对不上就别硬套：硬套会让字和时间渐进错位，比均摊更难发现
      mainLog('asr', 'warn', 'sherpa 的 token 分组数与文本长度不一致，退回按字均摊时间戳', {
        modelId,
        token数: tokens.length,
        分组数: groups.length,
        文本字数: [...text.replace(/\s+/g, '')].length
      })
      mainCount('asr.sherpa.unitMismatch')
    }
  }
  if (!words.length) words = spreadWords(text, 0, audioSec)

  // lang 形如 "<|zh|>"，剥掉标记
  const lang = (root.lang ?? '').replace(/[<>|]/g, '').trim()
  return {
    version: 1,
    provider: 'sherpa',
    modelId,
    language: lang || 'zh',
    words,
    segments,
    createdAt: new Date().toISOString()
  }
}

/**
 * 跑一次 sherpa 转写。
 *
 * wav 由调用方准备好（16k 单声道 PCM），和 whisper 共用同一段抽音频逻辑。
 */
export async function transcribeWithSherpa(input: {
  request: AsrRequest
  settings: ApiSettings
  wavPath: string
  audioSec: number
  onProgress?: (progress: AsrProgress) => void
}): Promise<AsrResult> {
  const { request, settings, wavPath, audioSec } = input
  const emit = (phase: AsrProgress['phase'], percent: number, message: string): void => {
    input.onProgress?.({ assetId: request.assetId, phase, percent, message })
  }
  const fields = settings.providers.sherpa.fields
  const runtime = await resolveSherpaRuntime({
    ...fields,
    // UI 选的模型优先于设置里的默认模型
    defaultAsrModel: request.modelId || fields.defaultAsrModel || ''
  })
  if (!runtime.binary || !runtime.modelDir) {
    return { ok: false, assetId: request.assetId, message: runtime.message }
  }

  const plan = detectFamily(runtime.modelDir, runtime.modelId)
  if ('error' in plan) {
    mainCount('asr.sherpa.unknownFamily')
    mainLog('asr', 'warn', 'sherpa 模型族无法识别', { modelId: runtime.modelId, 原因: plan.error })
    return { ok: false, assetId: request.assetId, message: plan.error }
  }

  const tokensPath = join(runtime.modelDir, 'tokens.txt')
  // 装的是 CPU 版（「下载引擎」装的官方预编译包）就按 CPU 跑，不管设置里选的是不是 CUDA
  const provider = sherpaProvider(runtime.binary, fields.backend)
  const args = [
    `--tokens=${tokensPath}`,
    ...plan.args,
    `--provider=${provider}`,
    `--num-threads=${Math.max(1, Number(fields.numThreads) || 4)}`,
    '--decoding-method=greedy_search',
    '--debug=false'
  ]
  // SenseVoice 的两个专属开关：语言留空=自动；ITN 打开才有标点和阿拉伯数字
  if (plan.family === 'sense-voice') {
    args.push('--sense-voice-use-itn=true')
    // 请求里指定了语种（配音质检念粤语时传 yue）就用请求的，不然用设置里的
    const lang = (request.language || fields.senseVoiceLanguage || '').trim()
    if (lang) args.push(`--sense-voice-language=${lang}`)
  }
  args.push(wavPath)

  mainLog('asr', 'info', 'sherpa 转写开始', {
    binary: runtime.binary,
    modelId: runtime.modelId,
    族: plan.family,
    provider,
    音频秒: Number(audioSec.toFixed(1))
  })
  emit('transcribe', 10, `正在用 ${runtime.modelId} 转写…`)

  // 结果在 stdout，进度/日志在 stderr，两条流必须分开收
  let stdout = ''
  const stderrTail: string[] = []
  const result = await runLogged('sherpa:offline', runtime.binary, args, {
    timeoutMs: 3 * 60 * 60 * 1000,
    slowMs: 10 * 60 * 1000,
    captureStdout: false,
    onStdout: (chunk) => {
      stdout += String(chunk)
    },
    onStderr: (chunk) => {
      for (const line of String(chunk).split(/\r?\n/)) {
        if (!line.trim()) continue
        stderrTail.push(line)
        if (stderrTail.length > 200) stderrTail.shift()
        // sherpa 不打百分比，只能靠这几个阶段词让界面有动静
        if (/Creating recognizer/i.test(line)) emit('transcribe', 15, '正在加载模型…')
        else if (/recognizer created/i.test(line)) emit('transcribe', 35, '模型已加载，正在识别…')
        else if (/^Started/i.test(line)) emit('transcribe', 45, '正在识别…')
        else if (/Done!/i.test(line)) emit('transcribe', 90, '识别完成，正在整理…')
      }
    },
    failOnNonZero: false,
    data: { modelId: runtime.modelId, 族: plan.family, provider }
  })

  if (result.spawnError || result.code !== 0 || !stdout.trim()) {
    const tail = stderrTail.slice(-8).join(' | ')
    /**
     * sherpa 启动时会把整条命令行（parse-options.cc 那行，含 `--provider=cuda`）和配置（`provider="cuda"`）回显到 stderr，
     * 判断原因时要先去掉这两类回显，不然任何失败都会被当成「用不了显卡加速」（2026-12-03 中文临时目录读不到 wav 就是这样被误报的）。
     */
    const errorLines = stderrTail.filter((line) => !/parse-options\.cc|^\s*Offline\w*Config\(/i.test(line))
    const errorText = errorLines.slice(-8).join(' | ')
    // 要转写的 wav 读不到：引擎报 ReadWave … does not exist / Failed to read
    const wavUnreadable = /wave-reader|ReadWave|Failed to read '/i.test(errorText)
    // provider=cuda 但装的是 CPU 版 onnxruntime 是最常见的失败，单独点名
    const cudaMiss = /onnxruntime_providers_cuda|CUDA|cudnn/i.test(errorText) && provider === 'cuda'
    mainCount('asr.sherpa.failed')
    mainError('asr', 'sherpa-onnx-offline 失败', undefined, {
      code: result.code,
      spawnError: result.spawnError,
      timedOut: result.timedOut,
      modelId: runtime.modelId,
      族: plan.family,
      provider,
      输出尾部: tail
    })
    if (wavUnreadable && !result.timedOut) {
      mainCount('asr.sherpa.wavUnreadable')
      return {
        ok: false,
        assetId: request.assetId,
        message: hasNonAscii(wavPath)
          ? `语音识别引擎（sherpa-onnx）读不到要转写的音频：音频的临时路径里有中文（${wavPath}），这个引擎认不出中文路径｜怎么办：① 把系统的 TEMP / TMP 环境变量改到一个路径全是英文的目录后重启软件  ② 或者先改用 Whisper 本地转写`
          : '语音识别引擎（sherpa-onnx）读不到要转写的音频文件｜临时音频被删掉了或者没有写成功。怎么办：① 再试一次  ② 检查临时目录所在的盘还有没有空间'
      }
    }
    if (cudaMiss && !result.timedOut) {
      return {
        ok: false,
        assetId: request.assetId,
        message:
          '语音识别引擎（sherpa-onnx）用不了显卡加速｜装的这个 sherpa 是 CPU 版（「下载引擎」装的官方包就是 CPU 版），或者缺 CUDA / cuDNN 运行库。怎么办：① 在「API 配置 → Sherpa-ONNX」里把「推理后端」改成 cpu 再试  ② 想用显卡就装 CUDA 版的 ONNX Runtime'
      }
    }
    if (result.code === 0 && !result.spawnError && !stdout.trim()) {
      return {
        ok: false,
        assetId: request.assetId,
        message:
          '语音识别引擎（sherpa-onnx）跑完了，但没有识别出任何结果｜常见原因：音频里没有人声、音轨是静音，或者选的模型和语言对不上（比如用英文模型识别中文）。怎么办：① 确认这段素材有人说话  ② 换一个对应语言的识别模型'
      }
    }
    const failure = explainNativeFailure(
      { ...result, stdout: '', stderr: stderrTail.join('\n') },
      {
        engineName: '语音识别引擎（sherpa-onnx）',
        accel: provider === 'cuda' ? 'cuda' : 'cpu',
        settingsPath: 'API 配置 → Sherpa-ONNX',
        smallerTry: '换一个小一点的识别模型',
        timeoutMinutes: 180
      }
    )
    const text = failureText(failure)
    mainLog('asr', 'warn', 'sherpa 失败的解释', { 归类: failure.kind, 给用户的话: text.message, 原始报错行: failure.evidence || undefined })
    return { ok: false, assetId: request.assetId, message: `${text.message}｜${text.hint}` }
  }

  let transcript: AssetTranscript
  try {
    transcript = parseSherpaJson(stdout, runtime.modelId, audioSec)
  } catch (error) {
    mainCount('asr.sherpa.badJson')
    mainError('asr', 'sherpa 的输出无法解析', error, {
      modelId: runtime.modelId,
      stdout字节: stdout.length,
      开头: stdout.slice(0, 300)
    })
    return { ok: false, assetId: request.assetId, message: 'sherpa 的输出无法解析，可能是版本不匹配' }
  }

  mainLog('asr', 'info', 'sherpa 转写结果已解析', {
    assetId: request.assetId,
    词数: transcript.words.length,
    句数: transcript.segments?.length ?? 0,
    语言: transcript.language,
    族: plan.family,
    文本: transcript.segments?.[0]?.text.slice(0, 40)
  })
  if (!transcript.words.length) {
    mainCount('asr.sherpa.emptyResult')
    return {
      ok: false,
      assetId: request.assetId,
      message: '转写结果是空的，请检查素材是否有人声（或这个模型与音频语言不匹配）'
    }
  }
  emit('done', 100, `转写完成，${transcript.words.length} 个词`)
  return {
    ok: true,
    assetId: request.assetId,
    message: `转写完成，${transcript.words.length} 个词`,
    transcript
  }
}

/** 给设置页「测试」用：这台机器上这个模型能不能跑起来 */
export function describeSherpaModel(modelDir: string, modelId: string): string {
  if (!existsSync(modelDir)) return '模型目录不存在'
  const plan = detectFamily(modelDir, modelId)
  return 'error' in plan ? plan.error : `识别为 ${plan.family} 族`
}
