import { existsSync, mkdirSync, statSync } from 'node:fs'
import { basename, join } from 'node:path'
import type { AudioCppWord } from '../shared/audioCpp'
import {
  ALIGN_WINDOW_SEC,
  assignTimesToLines,
  buildLrc,
  calibrateSampleRate,
  estimateMissingLines,
  guessAlignLanguage,
  languageCandidates,
  lyricLinesOf,
  plainLyricsFor,
  planAlignWindows,
  type LyricAlignRequest,
  type LyricAlignResult
} from '../shared/lyricAlign'
import { audioCppRunQueued } from './audioCpp'
import { mainCount, mainError, mainLog, mainSpan } from './fileLog'
import { lyricAlignDir } from './paths'
import { runFfmpeg } from './ffmpeg'
import { asciiOutFile, moveOutOfAsciiDir } from './localRuntime'

/** 对齐器默认用 Qwen3 强制对齐 0.6B（唯一正式支持、能直接下载、且支持中文的） */
const DEFAULT_ALIGN_MODEL = 'qwen3-forced-aligner-0.6b'
/** 分离默认用 HTDemucs（MIT，四轨分离，vocals 那一轨就是我们要的） */
const DEFAULT_SEP_MODEL = 'htdemucs'

/** 对齐器吃的是语音，统一喂 16k 单声道 —— 这也是下面反推采样率时的参照 */
const TARGET_RATE = 16000

/**
 * PCM s16le 单声道的时长 = (字节数 - 44 字节头) / (采样率 × 2)。
 *
 * 不再调一次 ffprobe：这个 wav 是我们自己刚用固定参数转出来的，
 * 格式完全已知，按大小算既准又快。
 */
function pcmDurationSec(path: string, rate: number): number {
  try {
    const bytes = statSync(path).size
    return Math.max(0, (bytes - 44) / (rate * 2))
  } catch (error) {
    mainLog('lyricAlign', 'warn', '读不到准备好的音频大小，时长按 0 处理', {
      path,
      detail: error instanceof Error ? error.message : String(error)
    })
    return 0
  }
}

/**
 * 从分离产物里挑出人声那一轨。
 *
 * HTDemucs 出 vocals/drums/bass/other 四轨，文件名里带轨名。
 * 挑不出来就返回空串，调用方退回用原混音继续（有损精度但不至于整条失败）。
 */
function pickVocalStem(outputs: string[]): string {
  const vocal = outputs.find((item) => /vocal/i.test(basename(item)))
  if (vocal) return vocal
  mainLog('lyricAlign', 'warn', '分离产物里没有 vocals 轨，退回用混音对齐', {
    产物: outputs.map((item) => basename(item)).slice(0, 8)
  })
  mainCount('lyricAlign.noVocalStem')
  return ''
}

async function alignLyrics(request: LyricAlignRequest): Promise<LyricAlignResult> {
  const startedAt = Date.now()
  const lyrics = (request.lyrics ?? '').trim()
  if (!request.audioPath || !existsSync(request.audioPath)) {
    return { ok: false, message: '找不到要对齐的音频文件', failedAt: 'prepare' }
  }
  if (!lyrics) return { ok: false, message: '没有歌词可对齐', failedAt: 'prepare' }
  const plain = plainLyricsFor(lyrics)
  if (!plain) return { ok: false, message: '歌词里只有段落标记，没有可对齐的唱词', failedAt: 'prepare' }

  const language = (request.language ?? '').trim() || guessAlignLanguage(lyrics)
  const alignModelId = request.alignModelId?.trim() || DEFAULT_ALIGN_MODEL
  const sepModelId = request.sepModelId?.trim() || DEFAULT_SEP_MODEL
  const separate = request.separate !== false

  mainLog('lyricAlign', 'info', '开始歌词对齐', {
    audio: basename(request.audioPath),
    歌词行数: lyricLinesOf(lyrics).length,
    language,
    对齐模型: alignModelId,
    分离: separate ? sepModelId : '(跳过)'
  })

  // 只有传给原生模型的临时切片需要英文路径。主 WAV 和逐词结果都要能被缓存清理找到。
  const dir = lyricAlignDir()
  mkdirSync(dir, { recursive: true })
  const stamp = Date.now()

  // ── 1. 分离人声 ──
  let source = request.audioPath
  let separated = false
  if (separate) {
    /**
     * 分离模型只吃 44.1 kHz：HTDemucs 拿到 48k 的歌直接报 `prepare() sample rate mismatch: expected 44100, got 48000`
     * 退出（2026-11-27 Blender 角色唱歌的测试歌是 48k，每次都「未分离人声」）。先统一转成 44.1k 立体声 WAV 再分离。
     */
    let sepInput = request.audioPath
    const sepWav = join(dir, `align-${stamp}-sep.wav`)
    try {
      await runFfmpeg(['-y', '-i', request.audioPath, '-vn', '-ac', '2', '-ar', '44100', '-c:a', 'pcm_s16le', sepWav], undefined, {
        用途: '人声分离前统一成 44.1k',
        source: basename(request.audioPath)
      })
      sepInput = sepWav
    } catch (error) {
      mainError('lyricAlign', '分离前转 44.1k 失败，用原文件试', error, { source: request.audioPath })
    }
    const sep = await audioCppRunQueued({ task: 'sep', modelId: sepModelId, audioPath: sepInput })
    if (!sep.ok || !sep.outputs?.length) {
      // 分离失败不终止：混音也能对齐，只是精度差些，比直接报错有用
      mainLog('lyricAlign', 'warn', '人声分离失败，改用原混音对齐', { message: sep.message })
      mainCount('lyricAlign.sepFailed')
    } else {
      const stems = sep.outputs.map((file) => moveOutOfAsciiDir(file, join(dir, `align-${stamp}-${basename(file)}`))).filter(Boolean)
      const stem = pickVocalStem(stems)
      if (stem) {
        source = stem
        separated = true
        mainLog('lyricAlign', 'info', '已取到人声轨', { stem: basename(stem) })
      }
    }
  }

  // ── 2. 转 16k 单声道 ──
  const prepared = join(dir, `align-${stamp}.wav`)
  try {
    await runFfmpeg(
      ['-y', '-i', source, '-vn', '-ac', '1', '-ar', String(TARGET_RATE), '-c:a', 'pcm_s16le', '-map_metadata', '-1', '-bitexact', prepared],
      undefined,
      { 用途: '歌词对齐前统一采样率', source: basename(source) }
    )
  } catch (error) {
    mainError('lyricAlign', '转 16k 单声道失败', error, { source })
    return {
      ok: false,
      message: error instanceof Error ? error.message : '音频预处理失败',
      failedAt: 'prepare'
    }
  }
  const durationSec = pcmDurationSec(prepared, TARGET_RATE)
  if (durationSec <= 0) {
    return { ok: false, message: '预处理后的音频是空的', failedAt: 'prepare' }
  }

  // ── 3. 分窗对齐 ──
  /**
   * 必须自己切窗口。
   *
   * 引擎的音频编码器有硬上限：`output_tokens_ > max_source_positions` 就抛
   * `Qwen3 ASR audio encoder token count exceeds max_source_positions`。
   * token 数 ≈ 13/秒（src/models/qwen3_asr/types.h 的 `(frames/100)*13`，
   * 前端是 Whisper 式 10ms 帧），上限按惯例 1500 → 约 115 秒。
   * 整首几分钟的歌直接喂进去必然失败，这就是「对齐失败」的真因。
   *
   * 官方说独立 align 不切分是因为「推不出哪段文本配哪段音频」——
   * 但我们比引擎多知道歌词顺序和音节数，据此估出的分界够用了。
   */
  const lines = lyricLinesOf(lyrics)
  let windowSec = ALIGN_WINDOW_SEC
  let times: Array<number | undefined> = lines.map(() => undefined)
  let sampleRate = 16000
  let rateTrusted = false
  let totalWords = 0
  let windowsRun = 0
  let mixWindows = 0
  /** 逐字时间（整首歌的时间轴），结果里一并给出去 */
  let wordTimes: Array<{ text: string; start: number; end: number }> = []
  let lastMessage = ''
  /** 撞到 token 上限就把窗口折半重试；上限比我们估的更小也能自己收敛 */
  const MAX_ATTEMPTS = 4

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const windows = planAlignWindows(lyrics, durationSec, windowSec)
    if (!windows.length) {
      return { ok: false, message: '歌词里没有可对齐的唱词', failedAt: 'group' }
    }
    mainLog('lyricAlign', 'info', '对齐窗口规划完成', {
      第几次尝试: attempt,
      窗口秒: windowSec,
      窗口数: windows.length,
      每窗行数: windows.map((item) => item.lineIndexes.length)
    })

    const attemptTimes: Array<number | undefined> = lines.map(() => undefined)
    const attemptWordTimes: Array<{ text: string; start: number; end: number }> = []
    let recovered = 0
    let hitLimit = false
    let okWindows = 0

    for (const window of windows) {
      const span = Math.max(0.2, window.endSec - window.startSec)
      const windowTexts = window.lineIndexes.map((index) => lines[index].text)
      const runSlice = async (input: string, suffix = '') => {
        const target = join(dir, `align-${stamp}-${Math.round(window.startSec * 1000)}${suffix}.wav`)
        const slice = asciiOutFile(target, 'kb-align')
        try {
          await runFfmpeg(
            [
              '-y', '-ss', window.startSec.toFixed(3), '-t', span.toFixed(3), '-i', input,
              '-vn', '-ac', '1', '-ar', String(TARGET_RATE), '-c:a', 'pcm_s16le', '-map_metadata', '-1', '-bitexact', slice
            ],
            undefined,
            { 用途: '切对齐窗口', 起点秒: window.startSec, 时长秒: span }
          )
          const result = await alignOneWindow(slice, windowTexts.join('\n'), language, alignModelId)
          return { ...result, sliceDuration: pcmDurationSec(slice, TARGET_RATE) }
        } finally {
          moveOutOfAsciiDir(slice, target)
        }
      }
      let aligned: Awaited<ReturnType<typeof runSlice>>
      try {
        aligned = await runSlice(prepared)
      } catch (error) {
        mainError('lyricAlign', '窗口处理失败，跳过这一窗', error, { startSec: window.startSec })
        continue
      }
      const { sliceDuration } = aligned
      if (!aligned.words.length) {
        lastMessage = aligned.message
        if (/max_source_positions/i.test(aligned.message)) hitLimit = true
        mainLog('lyricAlign', 'warn', '这一窗没对上', {
          起点秒: Number(window.startSec.toFixed(2)),
          时长秒: Number(span.toFixed(2)),
          message: aligned.message
        })
        continue
      }
      okWindows += 1
      // 采样率只用第一窗反推一次：同一个模型不会中途换采样率
      if (!rateTrusted) {
        const probe = calibrateSampleRate(aligned.words, sliceDuration)
        sampleRate = probe.sampleRate
        rateTrusted = probe.trusted
        if (!probe.trusted) {
          mainCount('lyricAlign.rateUntrusted')
          mainLog('lyricAlign', 'warn', '采样率反推不可信，按 16000 处理（歌词若整体匀速偏移，看这里）', {
            反推值: Math.round(probe.implied),
            窗口时长秒: Number(sliceDuration.toFixed(2))
          })
        }
      }
      const limit = Math.min(sliceDuration, span, durationSec - window.startSec)
      const usable = (t: number): boolean => Number.isFinite(t) && t >= 0 && t < limit
        && Math.round((window.startSec + t) * 100) / 100 < durationSec
      let words = aligned.words
      let windowTimes = assignTimesToLines(windowTexts, words, sampleRate)
      // 分离轨尾部可能只有伴奏，模型会把未唱出的行排在音频结束之后。
      // 只对越界的这一窗用原混音再校一次，优先保留有效行数更多的结果。
      if (separated && windowTimes.some((t) => t != null && !usable(t))) {
        try {
          const mix = await runSlice(request.audioPath, '-mix')
          const alternate = assignTimesToLines(windowTexts, mix.words, sampleRate)
          const count = (ts: typeof windowTimes) => ts.filter((t) => t != null && usable(t)).length
          if (count(alternate) > count(windowTimes)) {
            windowTimes = alternate
            words = mix.words
            recovered++
          }
        } catch (error) {
          mainError('lyricAlign', '原混音重试失败，保留人声轨的有效时间', error, { startSec: window.startSec })
        }
      }
      for (const w of words) {
        const start = w.startSample / sampleRate
        const end = Math.min(limit, w.endSample / sampleRate)
        if (usable(start) && end > start) {
          attemptWordTimes.push({ text: w.word, start: window.startSec + start, end: window.startSec + end })
        }
      }
      window.lineIndexes.forEach((lineIndex, order) => {
        const at = windowTimes[order]
        // 窗内时间是相对这一窗的，要加回窗口起点才是整首歌的时间轴
        if (at != null && usable(at)) attemptTimes[lineIndex] = window.startSec + at
      })
    }

    if (okWindows > 0) {
      times = attemptTimes
      totalWords = attemptWordTimes.length
      mixWindows = recovered
      wordTimes = attemptWordTimes.sort((a, b) => a.start - b.start)
      windowsRun = windows.length
      break
    }
    if (hitLimit && attempt < MAX_ATTEMPTS) {
      windowSec = Math.max(10, Math.round(windowSec / 2))
      mainCount('lyricAlign.windowHalved')
      mainLog('lyricAlign', 'warn', '仍然超过编码器上限，窗口折半重试', { 新窗口秒: windowSec })
      continue
    }
    mainCount('lyricAlign.alignFailed')
    return { ok: false, message: lastMessage || '对齐失败', failedAt: 'align' }
  }

  // ── 4. 归拢成 LRC ──
  // 相邻窗口有重叠，后一句起点回到前一句之前时同样交给估算，避免整段堆在同一秒。
  let last = -1
  const grouped = lines.map((item, index) => {
    const time = times[index]
    if (time == null || time <= last) return { ...item, time: undefined }
    last = time
    return { ...item, time }
  })
  const lrc = buildLrc(estimateMissingLines(grouped, durationSec))
  const linesTotal = grouped.filter((item) => !item.section).length
  const linesMatched = grouped.filter((item) => !item.section && item.time != null).length
  if (!lrc || linesMatched === 0) {
    mainCount('lyricAlign.groupFailed')
    return { ok: false, message: '拿到了时间戳但没能对上任何一行歌词', failedAt: 'group' }
  }

  const ms = Date.now() - startedAt
  mainLog('lyricAlign', 'info', '歌词对齐完成', {
    词数: totalWords,
    窗口数: windowsRun,
    窗口秒: windowSec,
    采样率: sampleRate,
    采样率可信: rateTrusted,
    对上行数: `${linesMatched}/${linesTotal}`,
    分离: separated,
    混音补对窗口: mixWindows,
    耗时ms: ms
  })
  mainCount('lyricAlign.ok')
  const partial = linesMatched < linesTotal ? `（${linesTotal - linesMatched} 行没对上，仍按估算显示）` : ''
  return {
    ok: true,
    lrc,
    message: `已对齐 ${linesMatched}/${linesTotal} 行${mixWindows ? '（已使用原混音校正越界时间）' : separated ? '' : '（未分离人声，精度可能偏低）'}${partial}`,
    words: wordTimes,
    vocalPath: prepared,
    detail: { words: totalWords, sampleRate, durationSec, linesMatched, linesTotal, separated, ms }
  }
}

/**
 * 跑一窗对齐。
 *
 * 语言参数试两种写法：模型 spec 列的是 `zh` 这类代码，官方示例写的是 `Chinese`。
 * 文档没说清楚哪个才对，与其猜，不如第一次失败后换另一种再试一次。
 * 一旦某种写法成功过就记住，后面的窗口不再重试。
 */
let provenLanguage = ''

async function alignOneWindow(
  audioPath: string,
  text: string,
  language: string,
  alignModelId: string
): Promise<{ words: AudioCppWord[]; message: string }> {
  const candidates = provenLanguage ? [provenLanguage] : languageCandidates(language)
  let message = ''
  for (const candidate of candidates) {
    const aligned = await audioCppRunQueued({
      task: 'align',
      family: 'qwen3_forced_aligner',
      modelId: alignModelId,
      audioPath,
      text,
      language: candidate
    })
    if (aligned.ok && aligned.words?.length) {
      if (aligned.path) moveOutOfAsciiDir(aligned.path, join(lyricAlignDir(), basename(aligned.path)))
      if (!provenLanguage) {
        provenLanguage = candidate
        if (candidate !== candidates[0]) {
          mainLog('lyricAlign', 'info', '首选语言写法被拒，备选写法成功', { 使用: candidate })
        }
      }
      return { words: aligned.words, message: aligned.message }
    }
    message = aligned.message
    // 撞上限是音频太长，换语言写法没用，直接把原因带回去让上层折半
    if (/max_source_positions/i.test(message)) break
  }
  return { words: [], message }
}

/**
 * 串行队列。
 *
 * 分离和对齐都吃显存，而 audioCppRunQueued 自己也是串行的 ——
 * 这一层保证的是「两首歌的对齐不会交叉着往队列里塞任务」，
 * 否则日志里两条链路的阶段会混在一起，排查时分不清谁是谁。
 */
let queue: Promise<unknown> = Promise.resolve()

export function alignLyricsQueued(request: LyricAlignRequest): Promise<LyricAlignResult> {
  const run = queue.then(() =>
    mainSpan('lyricAlign', () => alignLyrics(request), { slowMs: 10 * 60 * 1000 })
  )
  queue = run.catch(() => undefined)
  return run
}
