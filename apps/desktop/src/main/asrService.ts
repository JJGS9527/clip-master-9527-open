import { existsSync, statSync } from 'node:fs'
import { mkdir, readFile, rm } from 'node:fs/promises'
import { basename, join } from 'node:path'
import type { AssetTranscript, TranscriptSegment, TranscriptWord } from '@kb/project-schema'
import type { AsrProgress, AsrRequest, AsrResult, ExtractFramesRequest, ExtractFramesResult } from '../shared/asr'
import { loadApiSettings } from './apiSettingsStore'
import { extractJpegFrame, runFfmpeg, runFfprobeJson } from './ffmpeg'
import { transcribeWithCloud } from './asrCloud'
import { transcribeWithSherpa } from './asrSherpa'
import { mainCount, mainError, mainLog, mainSpan } from './fileLog'
import { tempWorkDir } from './paths'
import { runLogged } from './runLog'
import { randomUUID } from 'node:crypto'
import { prepareWhisperPauses, restoreWhisperPauses } from './whisperPauses'
import { whisperLog, whisperProgress } from './whisperProgress'
import { withModel } from './modelResources'
import { asciiSafeOutDir, resolveWhisperRuntime } from './localRuntime'
import { explainNativeFailure, failureText, nvidiaInfo } from './nativeFailure'

/**
 * 读素材时长（秒）。读不到返回 0，调用方据此退回「只钳下界」的老行为 ——
 * 探测失败不该把抽帧整条堵死。
 */
async function probeDurationSec(filePath: string): Promise<number> {
  try {
    const probed = (await runFfprobeJson(filePath)) as { format?: { duration?: string | number } } | null
    const raw = Number(probed?.format?.duration)
    return Number.isFinite(raw) && raw > 0 ? raw : 0
  } catch {
    return 0
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function isSpecialToken(text: string): boolean {
  const trimmed = text.trim()
  return !trimmed || /^\[.*\]$/.test(trimmed) || trimmed.startsWith('<|') || trimmed.startsWith('[_')
}

function offsetsOf(record: Record<string, unknown> | null): { startMs: number; endMs: number } | null {
  if (!record) return null
  const offsets = asRecord(record.offsets)
  const from = num(offsets?.from)
  const to = num(offsets?.to)
  if (from != null && to != null && to > from) return { startMs: from, endMs: to }
  return null
}

/** whisper 打了零时长（from === to）的 token：时间点是对的，只是没有长度 */
function zeroLengthOffsets(record: Record<string, unknown> | null): { startMs: number; endMs: number } | null {
  const offsets = asRecord(record?.offsets)
  const from = num(offsets?.from)
  const to = num(offsets?.to)
  if (from == null || to == null || to < from) return null
  return { startMs: from, endMs: from + 1 }
}

function splitSegmentWords(text: string, startMs: number, endMs: number): TranscriptWord[] {
  const chars = [...text.replace(/\s+/g, '')]
  if (!chars.length || endMs <= startMs) return []
  const span = endMs - startMs
  return chars.map((word, index) => ({
    word,
    startMs: Math.round(startMs + (span * index) / chars.length),
    endMs: Math.round(startMs + (span * (index + 1)) / chars.length)
  }))
}

export function parseWhisperJson(raw: unknown, modelId: string, requestedLanguage = 'auto'): AssetTranscript {
  const root = asRecord(raw)
  const detected = asRecord(root?.result)?.language
  const language = typeof detected === 'string' && detected && detected !== 'auto' ? detected : requestedLanguage === 'auto' ? 'und' : requestedLanguage
  const items = asArray(root?.transcription)
  const words: TranscriptWord[] = []
  const segments: TranscriptSegment[] = []
  for (const item of items) {
    const record = asRecord(item)
    if (!record) continue
    const segOff = offsetsOf(record)
    const text = typeof record.text === 'string' ? record.text.trim() : ''
    if (segOff && text) {
      segments.push({ text, startMs: segOff.startMs, endMs: segOff.endMs })
    }
    const tokens = asArray(record.tokens)
    let usedTokens = false
    let previous: TranscriptWord | undefined
    for (const token of tokens) {
      const tok = asRecord(token)
      const tokenText = typeof tok?.text === 'string' ? tok.text : ''
      if (isSpecialToken(tokenText)) continue
      /**
       * 零时长的 token（from === to）也要留下：whisper 给说得快的字（句首的「你」、「别自嗨」的「别」、
       * 「找到」）经常打零时长。原来按「没有时间」丢掉，于是词级文本比分句文本少字 ——
       * 字幕成了「第一 自嗨」「学会抄作业你领域」，模型看到缺字又去用专名词典「补字」，越改越乱。
       * 给 1 毫秒的长度，下游按时长算的地方不会除以 0。
       */
      const off = offsetsOf(tok) ?? zeroLengthOffsets(tok)
      if (!off) continue
      const piece = tokenText.trim()
      const fragment = language === 'en' && previous && !/^\s/.test(tokenText) &&
        /[a-z]$/i.test(previous.word) && /^[a-z']+/i.test(piece) && off.startMs <= previous.endMs + 120
      if (fragment && previous) {
        previous.word += piece
        previous.endMs = Math.max(previous.endMs, off.endMs)
      } else {
        previous = { word: piece, startMs: off.startMs, endMs: off.endMs, confidence: num(tok?.p) ?? undefined }
        words.push(previous)
      }
      usedTokens = true
    }
    if (!usedTokens && segOff && text) {
      words.push(...splitSegmentWords(text, segOff.startMs, segOff.endMs))
    }
  }
  return {
    version: 1,
    provider: 'whisper',
    modelId,
    language: String(language),
    words,
    segments,
    createdAt: new Date().toISOString()
  }
}

async function runWhisper(
  binary: string,
  modelPath: string,
  wavPath: string,
  outPrefix: string,
  device: string,
  onLog: (line: string) => void,
  noGpu = false,
  /** whisper 语种（zh / en / es / ru / ja …）；粤语用 zh（small 模型没有粤语） */
  language = 'auto'
): Promise<{ usedGpu: boolean; log: string[] }> {
  const lang = language === 'yue' ? 'zh' : /^(?:auto|[a-z]{2,3})$/.test(language) ? language : 'auto'
  const log = whisperLog(onLog)
  const collected = log.tail
  const args = [
    '-m',
    modelPath,
    '-f',
    wavPath,
    '-l',
    lang,
    '-ojf',
    '-sow',
    '-sns',
    '-pp',
    '-of',
    outPrefix,
    // 中文提示只给中文：给外语一段中文提示，whisper 会往中文上带
    ...(lang === 'zh' ? ['--prompt', '以下是口播录音的简体中文转写，请按原话输出。'] : [])
  ]
  // 默认用 GPU（-dev 0）；noGpu 时走 CPU 兜底（-ng）
  if (noGpu) args.push('-ng')
  else args.push('-dev', device || '0')

  const result = await runLogged(noGpu ? 'whisper:cpu' : 'whisper:gpu', binary, args, {
    // 长音频转写可以很久，但不能无限等
    timeoutMs: 3 * 60 * 60 * 1000,
    slowMs: 10 * 60 * 1000,
    captureStdout: false,
    onStdout: (chunk) => log.stdout(String(chunk)),
    onStderr: log.stderr,
    failOnNonZero: false,
    data: { model: modelPath, device: noGpu ? 'cpu' : device || '0' }
  })

  const usedGpu = log.finish()
  if (result.ok && result.code === 0) {
    // whisper 有时能跑完但其实退化到 CPU 了；这直接解释「为什么这么慢」
    if (!noGpu && !usedGpu) {
      mainLog('asr', 'warn', 'whisper 报告未使用 GPU，实际走的是 CPU（会明显更慢）', {
        device: device || '0'
      })
      mainCount('asr.whisper.gpuNotUsed')
    }
    return { usedGpu, log: collected }
  }
  // 崩溃时把最后几行带上，日志里能直接看到原因
  const tail = collected.slice(-6).join(' | ')
  // 界面上给人看的话（出了什么事 + 怎么办），原始输出只进日志。见 nativeFailure.ts
  const failure = explainNativeFailure(
    { ...result, stdout: collected.join('\n'), stderr: '' },
    {
      engineName: '语音识别引擎（whisper.cpp）',
      accel: noGpu ? 'cpu' : 'cuda',
      gpu: noGpu ? null : await nvidiaInfo().catch(() => null),
      settingsPath: 'API 配置 → Whisper',
      smallerTry: '换一个小一点的识别模型（比如 small 或 base）',
      timeoutMinutes: 180
    }
  )
  const text = failureText(failure)
  mainCount(noGpu ? 'asr.whisper.cpuFailed' : 'asr.whisper.gpuFailed')
  mainError('asr', `whisper-cli 失败：${failure.title}`, undefined, {
    code: result.code,
    signal: result.signal,
    timedOut: result.timedOut,
    spawnError: result.spawnError,
    noGpu,
    modelPath,
    wavPath,
    归类: failure.kind,
    原因和办法: text.hint,
    原始报错行: failure.evidence || undefined,
    输出尾部: tail
  })
  throw new Error(`${text.message}｜${text.hint}`)
}

/**
 * 只认语种（whisper-cli -dl：听前 30 秒，认出来就退出，small 模型约 2 秒）。
 * 返回 whisper 的语种代码和把握；认不出（老版本没有 -dl、进程失败）返回 null，调用方照原来的语种转。
 */
async function detectWhisperLanguage(binary: string, modelPath: string, wavPath: string, device: string): Promise<{ language: string; p: number } | null> {
  const lines: string[] = []
  const collect = (text: string): void => {
    for (const line of String(text).split(/\r?\n/)) if (line.trim()) lines.push(line)
  }
  const result = await runLogged('whisper:detect', binary, ['-m', modelPath, '-f', wavPath, '-l', 'auto', '-dl', '-dev', device || '0'], {
    timeoutMs: 3 * 60 * 1000,
    captureStdout: false,
    onStdout: (chunk) => collect(String(chunk)),
    onStderr: collect,
    failOnNonZero: false
  })
  if (!result.ok) return null
  for (const line of lines) {
    const m = /auto-detected language:\s*([a-z]{2,3})\s*\(p\s*=\s*([\d.]+)\)/i.exec(line)
    if (m) return { language: (m[1] as string).toLowerCase(), p: Number(m[2]) }
  }
  return null
}

/**
 * 指定的语种和音频对不上时改用听出来的语种。
 * 2026-12-11：豆包给英文口播传了 language:"zh"，whisper 照中文转，出来的字幕是乱翻的中文（「editor」成了「专辑」）。
 * 只有把握 ≥ 0.6、而且不是同一种语言（粤语和普通话算一种）才改；改了在返回的话里说清楚。
 */
async function checkAskedLanguage(
  asked: string | undefined,
  runtime: { binary: string; modelPath: string },
  wavPath: string,
  device: string,
  assetId: string
): Promise<{ language: string | undefined; note: string }> {
  const want = String(asked ?? '').trim().toLowerCase()
  if (!want || want === 'auto') return { language: asked, note: '' }
  const found = await detectWhisperLanguage(runtime.binary, runtime.modelPath, wavPath, device).catch(() => null)
  const same = (a: string, b: string): boolean => (a === 'yue' ? 'zh' : a) === (b === 'yue' ? 'zh' : b)
  if (!found || found.p < 0.6 || same(found.language, want)) return { language: asked, note: '' }
  mainLog('asr', 'warn', '指定的语种和音频对不上，改用听出来的语种', { assetId, 指定: want, 听出来: found.language, 把握: found.p })
  mainCount('asr.languageOverridden')
  return {
    language: found.language,
    note: `指定的语种是 ${want}，但音频说的是 ${found.language}（把握 ${Math.round(found.p * 100)}%），已按 ${found.language} 转写。要别的语种的字幕，转写完再翻译（不要用 language 让转写去翻译）`
  }
}

/**
 * 抽出转写用的音频：16kHz 单声道 PCM WAV。
 *
 * whisper 和 sherpa 要的格式完全一样（sherpa-onnx 官方也要求 16k 单声道），
 * 所以抽出来共用。返回估算时长 —— sherpa 需要它来给最后一个 token 兜结束时间，
 * 以及在模型不给时间戳时按字符均摊。
 */
async function extractAsrWav(
  filePath: string,
  wavPath: string,
  assetId: string
): Promise<{ bytes: number; audioSec: number }> {
  await mainSpan(
    'asr:extractWav',
    () =>
      runFfmpeg(
        ['-y', '-i', filePath, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', wavPath],
        undefined,
        { 阶段: '转写抽音频', assetId }
      ),
    { slowMs: 60_000, data: { file: basename(filePath) } }
  )
  // 16k 单声道 PCM ≈ 32KB/秒；太小说明素材几乎没有音频，转写必然是空的
  const bytes = existsSync(wavPath) ? statSync(wavPath).size : 0
  const audioSec = bytes > 44 ? (bytes - 44) / 32000 : 0
  mainLog('asr', 'info', '音频已抽出', {
    wavPath,
    字节: bytes,
    估算时长秒: Number(audioSec.toFixed(1))
  })
  if (bytes < 4096) {
    mainLog('asr', 'warn', '抽出的音频过小，素材可能没有音轨，转写大概率为空', { 字节: bytes })
    mainCount('asr.wav.tooSmall')
  }
  return { bytes, audioSec }
}

/**
 * 本地 sherpa 转写的外壳：抽音频 → 交给 asrSherpa → 清理临时目录。
 *
 * 和 whisper 分支并列而不是揉进去：两者的模型形态、参数构造、输出通道都不一样，
 * 硬合成一个函数会变成一堆 if(engine===...)。
 */
async function transcribeWithSherpaLocal(
  request: AsrRequest,
  settings: Awaited<ReturnType<typeof loadApiSettings>>,
  emit: (phase: AsrProgress['phase'], percent: number, message: string) => void,
  onProgress: ((progress: AsrProgress) => void) | undefined,
  startedAt: number
): Promise<AsrResult> {
  /**
   * sherpa-onnx-offline 按系统代码页读命令行：wav 路径里有中文（中文用户名的电脑上 %TEMP% 就是中文）
   * 它就读不到文件（报 does not exist）。模型已经镜像到英文路径了，wav 也要放在纯英文目录里。
   * whisper-cli 能读中文路径，那条路不用改。
   */
  const workDir = join(asciiSafeOutDir(tempWorkDir('kb-asr'), 'kb-asr'), randomUUID() + '-sherpa')
  const wavPath = join(workDir, 'audio.wav')
  await mkdir(workDir, { recursive: true })
  emit('extract', 4, '正在抽出音频…')
  try {
    const { audioSec } = await extractAsrWav(request.filePath, wavPath, request.assetId)
    const result = await transcribeWithSherpa({ request, settings, wavPath, audioSec, onProgress })
    mainLog('asr', result.ok ? 'info' : 'warn', 'sherpa 转写结束', {
      assetId: request.assetId,
      ok: result.ok,
      词数: result.transcript?.words.length ?? 0,
      总耗时ms: Date.now() - startedAt
    })
    if (!result.ok) emit('error', 0, result.message)
    return result
  } catch (error) {
    const message = error instanceof Error ? error.message : 'sherpa 转写失败'
    mainError('asr', 'sherpa 转写异常', error, { assetId: request.assetId, ms: Date.now() - startedAt })
    emit('error', 0, message)
    return { ok: false, assetId: request.assetId, message }
  } finally {
    void rm(workDir, { recursive: true, force: true }).catch((error: unknown) => {
      mainLog('asr', 'warn', '转写临时目录清理失败', {
        workDir,
        detail: error instanceof Error ? error.message : String(error)
      })
    })
  }
}

/**
 * whisper 偶尔「复读」：一整段只剩一两个字来回重复（实测 large-v3-turbo 把 6 秒多的话转成「坦坦坦坦…」），
 * 这段里的原话全被吞掉，字幕和按原话找位置都会错。整段是 1–4 个字的单元连着重复 4 次以上、占了这段大半时算复读。
 */
export function looksLikeRepeatLoop(text: string): boolean {
  const chars = [...text.replace(/[^\p{L}\p{N}]/gu, '')]
  if (chars.length < 6) return false
  const m = chars.join('').match(/(.{1,4}?)\1{3,}/u)
  return Boolean(m && [...m[0]].length >= chars.length * 0.6)
}

/** 复读的段单独切出来再转一遍（不带前文，一般就不复读了）；转出来正常就换掉这段的词和句，不正常保留原来的 */
async function retryRepeatLoops(
  transcript: AssetTranscript,
  ctx: { binary: string; modelPath: string; modelId: string; wavPath: string; workDir: string; device: string; noGpu: boolean; assetId: string; language?: string }
): Promise<AssetTranscript> {
  const segs = transcript.segments ?? []
  const bad = segs.filter((s) => looksLikeRepeatLoop(s.text) && s.endMs - s.startMs >= 800).slice(0, 20)
  if (!bad.length) return transcript
  mainCount('asr.repeatLoop')
  let words = transcript.words
  let segments = segs
  let fixed = 0
  for (const [k, seg] of bad.entries()) {
    const clip = join(ctx.workDir, `loop-${k}.wav`)
    const prefix = join(ctx.workDir, `loop-${k}`)
    try {
      await runFfmpeg(
        ['-y', '-ss', (seg.startMs / 1000).toFixed(3), '-t', ((seg.endMs - seg.startMs) / 1000).toFixed(3), '-i', ctx.wavPath, '-c:a', 'pcm_s16le', clip],
        undefined,
        { 阶段: '转写复读段重转', assetId: ctx.assetId }
      )
      await runWhisper(ctx.binary, ctx.modelPath, clip, prefix, ctx.device, () => undefined, ctx.noGpu, ctx.language)
      if (!existsSync(`${prefix}.json`)) continue
      const part = parseWhisperJson(JSON.parse(await readFile(`${prefix}.json`, 'utf8')), ctx.modelId, ctx.language === 'yue' ? 'zh' : ctx.language)
      const partText = (part.segments ?? []).map((s) => s.text).join('')
      if (!part.words.length || looksLikeRepeatLoop(partText)) continue
      const at = (v: number): number => Math.min(seg.endMs, Math.max(seg.startMs, Math.round(v + seg.startMs)))
      const newWords = part.words.map((w) => ({ ...w, startMs: at(w.startMs), endMs: Math.max(at(w.startMs) + 1, at(w.endMs)) }))
      const newSegs = (part.segments ?? []).map((s) => ({ ...s, startMs: at(s.startMs), endMs: Math.max(at(s.startMs) + 1, at(s.endMs)) }))
      words = [...words.filter((w) => w.startMs < seg.startMs || w.startMs >= seg.endMs), ...newWords].sort((a, b) => a.startMs - b.startMs)
      segments = [...segments.filter((s) => s !== seg), ...newSegs].sort((a, b) => a.startMs - b.startMs)
      fixed += 1
      mainLog('asr', 'info', '复读段重转好了', { assetId: ctx.assetId, startMs: seg.startMs, endMs: seg.endMs, 原来: seg.text.slice(0, 40), 现在: partText.slice(0, 80) })
    } catch (error) {
      mainLog('asr', 'warn', '复读段重转失败，保留原来的', {
        assetId: ctx.assetId,
        startMs: seg.startMs,
        detail: error instanceof Error ? error.message : String(error)
      })
    }
  }
  mainLog('asr', fixed === bad.length ? 'info' : 'warn', 'whisper 复读检查', { assetId: ctx.assetId, 复读段: bad.length, 重转好了: fixed })
  return fixed ? { ...transcript, words, segments } : transcript
}

// Keep both entry points on the same scheduler. Cloud requests do not reserve local memory.
export const transcribeAssetQueued = transcribeAsset

export async function transcribeAsset(
  request: AsrRequest,
  onProgress?: (progress: AsrProgress) => void
): Promise<AsrResult> {
  const emit = (phase: AsrProgress['phase'], percent: number, message: string): void => {
    onProgress?.({ assetId: request.assetId, phase, percent, message })
  }
  const startedAt = Date.now()
  mainLog('asr', 'info', '转写开始', {
    assetId: request.assetId,
    file: request.filePath,
    engine: request.providerId || 'whisper',
    requestedLanguage: request.language || 'auto',
    model: request.modelId || null
  })
  if (!request.filePath || !existsSync(request.filePath)) {
    mainLog('asr', 'warn', '转写失败：素材文件不存在', { file: request.filePath })
    return { ok: false, assetId: request.assetId, message: '素材文件不存在' }
  }
  const settings = await loadApiSettings()
  const engine = String(request.providerId ?? '').trim()
  // 本地引擎有两个（whisper / sherpa），必须先截住，否则会被当成云厂商送进
  // transcribeWithCloud，那边查不到 CLOUD_ASR_KINDS 就报「云转写还没接」——完全指不到病因
  const wait = (reason: string) => emit('queued', 0, reason)
  const failed = (error: unknown): AsrResult => {
    const message = error instanceof Error ? error.message : String(error)
    emit('error', 0, message)
    return { ok: false, assetId: request.assetId, message }
  }
  if (engine === 'sherpa') {
    const fields = settings.providers.sherpa.fields
    return withModel('sherpa', {
      model: request.modelId || fields.defaultAsrModel,
      cpu: fields.backend === 'cpu', detail: basename(request.filePath), onQueued: wait
    }, () => transcribeWithSherpaLocal(request, settings, emit, onProgress, startedAt)).catch(failed)
  }
  if (engine && engine !== 'whisper') {
    mainLog('asr', 'info', '走云端转写', { engine, model: request.modelId || null })
    return transcribeWithCloud({ request, settings, onProgress })
  }
  const fields = settings.providers.whisper.fields
  const runtime = await resolveWhisperRuntime({ ...fields, defaultAsrModel: request.modelId?.trim() || fields.defaultAsrModel })
  mainLog('asr', 'info', '本地 whisper', {
    binary: runtime.binary,
    model: runtime.modelPath,
    modelId: runtime.modelId,
    device: settings.providers.whisper.fields.device || '0'
  })
  if (!runtime.binary || !runtime.modelPath) {
    mainLog('asr', 'warn', '转写失败：whisper 运行时缺失', { message: runtime.message })
    return { ok: false, assetId: request.assetId, message: runtime.message }
  }

  return withModel('whisper', {
    model: runtime.modelId, file: runtime.modelPath, device: fields.device,
    detail: basename(request.filePath), onQueued: wait
  }, async (): Promise<AsrResult> => {
    const workDir = tempWorkDir('kb-asr', randomUUID())
    const original = join(workDir, 'audio.wav')
    const outPrefix = join(workDir, 'out')
    const jsonPath = `${outPrefix}.json`
    await mkdir(workDir, { recursive: true })
    emit('extract', 4, '正在抽出音频…')
    try {
      const { audioSec } = await extractAsrWav(request.filePath, original, request.assetId)
      const speech = await prepareWhisperPauses(original, join(workDir,'speech.wav')).catch((error: unknown) => {
        mainLog('asr','warn','停顿检测失败，按原录音转写', { detail:String(error) })
        return { wavPath:original, rests:[], duration:0 }
      })
      const { wavPath } = speech
      // 指定了语种时先听一下对不对（2 秒左右）：对不上就按听出来的转
      const checked = await checkAskedLanguage(request.language, runtime, wavPath, settings.providers.whisper.fields.device || '0', request.assetId)
      const language = checked.language
      let percent = 8
      let cpuRetry = false
      const duration = speech.duration ? speech.duration - speech.rests.reduce((sum, gap) => sum + gap.to - gap.from, 0) : audioSec * 1000
      const progress = whisperProgress(duration, value => {
        percent = value
        emit('transcribe', percent, cpuRetry ? '正在词级转写（CPU）…' : '正在词级转写…')
      })
      emit('transcribe', percent, '正在词级转写…')
      let usedGpu = false
      try {
        const run = await runWhisper(
          runtime.binary,
          runtime.modelPath,
          wavPath,
          outPrefix,
          settings.providers.whisper.fields.device || '0',
          progress,
          false,
          language
        )
        usedGpu = run.usedGpu
        mainLog('asr', 'info', 'whisper 完成', { usedGpu })
      } catch (gpuError) {
        // GPU 版失败（缺 DLL / 显存被占 / 驱动问题）→ 自动回退 CPU，别让转写直接失败
        mainLog('asr', 'warn', 'GPU 转写失败，回退 CPU', {
          message: gpuError instanceof Error ? gpuError.message : String(gpuError)
        })
        cpuRetry = true
        emit('transcribe', percent, 'GPU 失败，改用 CPU 重试…')
        const run = await runWhisper(
          runtime.binary,
          runtime.modelPath,
          wavPath,
          outPrefix,
          settings.providers.whisper.fields.device || '0',
          progress,
          true,
          language
        )
        usedGpu = run.usedGpu
        mainLog('asr', 'info', 'whisper 完成（CPU 兜底）', { usedGpu })
      }
      emit('transcribe', 97, '正在校对词句与停顿…')
      if (!existsSync(jsonPath)) {
        mainCount('asr.noJsonResult')
        mainError('asr', 'whisper 退出码 0 但没有产出 JSON 结果文件', undefined, {
          jsonPath,
          工作目录内容: existsSync(workDir) ? '(见下一条)' : '(工作目录已不存在)'
        })
        return { ok: false, assetId: request.assetId, message: '转写完成但没有 JSON 结果' }
      }
      const jsonText = await readFile(jsonPath, 'utf8')
      let transcript: AssetTranscript
      try {
        transcript = parseWhisperJson(JSON.parse(jsonText), runtime.modelId, language === 'yue' ? 'zh' : language)
      } catch (parseError) {
        // JSON 结构变了（whisper 升级）时，原来会抛一个裸 SyntaxError 到外层
        mainCount('asr.badJson')
        mainError('asr', 'whisper 的 JSON 结果无法解析', parseError, {
          jsonPath,
          字节: jsonText.length,
          开头: jsonText.slice(0, 200)
        })
        return { ok: false, assetId: request.assetId, message: '转写结果无法解析，可能是 whisper 版本不匹配' }
      }
      transcript = await retryRepeatLoops(transcript, {
        binary: runtime.binary,
        modelPath: runtime.modelPath,
        modelId: runtime.modelId,
        wavPath,
        workDir,
        device: settings.providers.whisper.fields.device || '0',
        noGpu: !usedGpu,
        assetId: request.assetId,
        language
      })
      transcript = restoreWhisperPauses(transcript,speech)
      mainLog('asr', 'info', '转写结果已解析', {
        映射静音段: speech.rests.length,
        assetId: request.assetId,
        词数: transcript.words.length,
        句数: transcript.segments?.length ?? 0,
        语言: transcript.language,
        模型: transcript.modelId,
        usedGpu,
        总耗时ms: Date.now() - startedAt
      })
      if (!transcript.words.length) {
        mainCount('asr.emptyResult')
        mainLog('asr', 'warn', '转写结果为空（没有任何词）', {
          assetId: request.assetId,
          句数: transcript.segments?.length ?? 0,
          json字节: jsonText.length
        })
        return { ok: false, assetId: request.assetId, message: '转写结果是空的，请检查素材是否有人声' }
      }
      emit('done', 100, `转写完成，${transcript.words.length} 个词`)
      return { ok: true, assetId: request.assetId, message: `转写完成，${transcript.words.length} 个词${checked.note ? `。${checked.note}` : ''}`, transcript }
    } catch (error) {
      const message = error instanceof Error ? error.message : '转写失败'
      mainError('asr', '转写异常', error, { assetId: request.assetId, ms: Date.now() - startedAt })
      emit('error', 0, message)
      return { ok: false, assetId: request.assetId, message }
    } finally {
      void rm(workDir, { recursive: true, force: true }).catch((error: unknown) => {
        // 临时目录清不掉会持续占磁盘（每个素材一个 wav），之前完全静默
        mainLog('asr', 'warn', '转写临时目录清理失败', {
          workDir,
          detail: error instanceof Error ? error.message : String(error)
        })
      })
    }
  }).catch(failed)
}

export async function extractAssetFrames(request: ExtractFramesRequest): Promise<ExtractFramesResult> {
  mainLog('asr:frames', 'info', '开始抽帧', {
    assetId: request.assetId,
    file: request.filePath ? basename(request.filePath) : '',
    帧数: request.timestampsSec?.length ?? 0,
    时间点: request.timestampsSec?.slice(0, 12)
  })
  if (!request.filePath || !existsSync(request.filePath)) {
    mainCount('asr.frames.missingFile')
    mainLog('asr:frames', 'warn', '抽帧失败：素材文件不存在', { file: request.filePath })
    return { ok: false, assetId: request.assetId, message: '素材文件不存在', frames: [] }
  }
  const workDir = tempWorkDir('kb-frames', request.assetId)
  await mkdir(workDir, { recursive: true })
  const frames: ExtractFramesResult['frames'] = []
  try {
    return await mainSpan(
      'asr:extractFrames',
      async () => {
        /**
         * 上界也要钳。
         *
         * 原来只有 `Math.max(0, ...)` 的下界保护，没有和素材时长比过 ——
         * 时间戳超过末尾时 ffmpeg 会**退出码 0 但不产出文件**，于是
         * `extractJpegFrame` 抛「抽帧没有产出文件」，整条抽帧失败、
         * 已经抽到的帧也一起丢掉。短素材上这个很容易撞到：
         * 0.5 秒的素材按 80% 取点是 0.4 秒，再叠上关键帧对齐就可能落到末尾之外。
         *
         * 这里读一次真实时长，把所有时间戳夹在 `[0, 时长 - 一帧]` 之内。
         * 读不到时长就退回只钳下界（老行为），不因为探测失败把整条路堵死。
         */
        const probedDuration = await probeDurationSec(request.filePath)
        const safeUpper = probedDuration > 0 ? Math.max(0, probedDuration - 0.05) : Number.POSITIVE_INFINITY
        let clamped = 0
        /**
         * 单帧失败不连坐：按秒间隔抽帧时一条素材几十个时间点，原来任何一帧抛错整条就失败、
         * 已经抽到的帧也一起丢。现在跳过抽不出的那一帧接着抽，一帧都没有才算失败。
         */
        let firstError: unknown = null
        let skipped = 0
        for (let i = 0; i < request.timestampsSec.length; i += 1) {
          const wanted = Math.max(0, request.timestampsSec[i] ?? 0)
          const timestampSec = Math.min(wanted, safeUpper)
          if (timestampSec < wanted - 1e-6) clamped += 1
          const outPath = join(workDir, `f-${i}.jpg`)
          try {
            await extractJpegFrame(request.filePath, timestampSec, outPath, request.width)
          } catch (error) {
            firstError ??= error
            skipped += 1
            continue
          }
          const base64 = (await readFile(outPath)).toString('base64')
          frames.push({
            timestampSec,
            ratio: request.ratios?.[i] ?? 0,
            mime: 'image/jpeg',
            base64
          })
        }
        if (!frames.length && firstError) throw firstError
        if (skipped) {
          mainCount('asr.frames.partial')
          mainLog('asr:frames', 'warn', '有几帧抽不出来，已跳过', {
            assetId: request.assetId,
            跳过帧数: skipped,
            抽到帧数: frames.length,
            detail: firstError instanceof Error ? firstError.message : String(firstError)
          })
        }
        if (clamped > 0) {
          mainCount('asr.frames.clampedToEnd')
          mainLog('asr:frames', 'info', '有时间戳超出素材末尾，已夹到末尾之内', {
            assetId: request.assetId,
            被夹的帧数: clamped,
            素材时长秒: Number(probedDuration.toFixed(3)),
            提示: '常见于很短的素材；不夹的话 ffmpeg 会不产出文件导致整条抽帧失败'
          })
        }
        const totalBytes = frames.reduce((sum, item) => sum + item.base64.length, 0)
        mainLog('asr:frames', 'info', '抽帧完成', {
          assetId: request.assetId,
          帧数: frames.length,
          base64总字节: totalBytes,
          // 这些帧会经 IPC 发给渲染进程再发给大模型，体积过大是「对话超时」的常见原因
          估算MB: Number((totalBytes / 1048576).toFixed(2))
        })
        if (totalBytes > 20 * 1048576) {
          mainLog('asr:frames', 'warn', '抽帧数据超过 20MB，发给大模型可能超时或被拒', {
            估算MB: Number((totalBytes / 1048576).toFixed(2))
          })
          mainCount('asr.frames.tooLarge')
        }
        return { ok: true, assetId: request.assetId, message: `已抽 ${frames.length} 帧`, frames }
      },
      { slowMs: 60_000, data: { assetId: request.assetId, 帧数: request.timestampsSec.length } }
    )
  } catch (error) {
    mainCount('asr.frames.failed')
    mainError('asr:frames', '抽帧失败', error, {
      assetId: request.assetId,
      file: request.filePath,
      已完成帧数: frames.length,
      计划帧数: request.timestampsSec.length
    })
    return {
      ok: false,
      assetId: request.assetId,
      message: error instanceof Error ? error.message : '抽帧失败',
      frames
    }
  } finally {
    void rm(workDir, { recursive: true, force: true }).catch(() => undefined)
  }
}
