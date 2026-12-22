import type { AudioCppWord } from './audioCpp'

/**
 * 歌词强制对齐（forced alignment）。
 *
 * 和 ASR 的区别：歌词我们本来就有，要解决的是「哪个字唱在第几秒」，
 * 不是「唱了什么」。所以走 audio.cpp 的 `--task align`（qwen3_forced_aligner），
 * 把已知文本对齐到音频，拿逐字时间戳。文本已给定，模型只需要判断位置，
 * 这比让 ASR 去听唱腔稳得多。
 *
 * 完整链路见 main/lyricAlign.ts：分离人声 → 转 16k 单声道 → 对齐 → 归拢成 LRC。
 */

export type LyricAlignRequest = {
  /** 要对齐的音频（生成出来的整首歌） */
  audioPath: string
  /** 原始歌词，可带 [Verse] 这类段落标记（对齐前会剥掉） */
  lyrics: string
  /** 语言。留空则按歌词里有没有 CJK 自动判断 */
  language?: string
  /** 先分离人声再对齐。混音直接对齐精度会明显下降 */
  separate?: boolean
  /** 分离模型 id（htdemucs / bs-roformer / mel-band-roformer） */
  sepModelId?: string
  /** 对齐模型 id */
  alignModelId?: string
}

export type LyricAlignStage = 'separate' | 'prepare' | 'align' | 'group'

export type LyricAlignResult = {
  ok: boolean
  message: string
  /** 对齐好的 LRC 文本，可直接交给 parseLyrics（它会走带时间戳的分支） */
  lrc?: string
  /** 失败时指出卡在哪一步，便于用户判断是缺模型还是对齐本身不行 */
  failedAt?: LyricAlignStage
  /** 引擎给的逐字（英文逐词）时间，秒，整首歌的时间轴（窗口起点已加回）。对口型用（Blender 角色唱歌） */
  words?: Array<{ text: string; start: number; end: number }>
  /** 对齐用的那份 16 kHz 单声道 WAV（分离成功时就是人声，detail.separated 看是不是）：读人声响度用 */
  vocalPath?: string
  detail?: {
    /** 引擎返回的词数 */
    words: number
    /** 自校准出来的采样率 */
    sampleRate: number
    /** 音频时长（秒） */
    durationSec: number
    /** 成功对上时间的歌词行数 / 总行数 */
    linesMatched: number
    linesTotal: number
    separated: boolean
    ms: number
  }
}

/** 整行就是一对方括号 = 段落标记，不是唱词 */
const SECTION = /^\[[^\]]*\]$/
const CJK = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/

export function hasCjk(text: string): boolean {
  return CJK.test(text)
}

/** 歌词里有中日韩字就按中文对齐，否则按英文 */
export function guessAlignLanguage(lyrics: string): string {
  return hasCjk(lyrics) ? 'zh' : 'en'
}

/**
 * 语言参数的备选写法。
 *
 * 模型 spec 里列的是 `zh`/`en` 这类代码，而官方文档的示例写的是
 * `--language English`。两种都可能被接受，但没法从文档确定，
 * 所以第一次用代码，被拒了再用全名重试一次。
 */
export const LANGUAGE_ALIASES: Record<string, string[]> = {
  zh: ['zh', 'Chinese'],
  en: ['en', 'English'],
  yue: ['yue', 'Cantonese'],
  ja: ['ja', 'Japanese'],
  ko: ['ko', 'Korean']
}

export function languageCandidates(language: string): string[] {
  const key = language.trim().toLowerCase()
  return LANGUAGE_ALIASES[key] ?? [language.trim()]
}

/** 把歌词拆成「要对齐的行」，段落标记单独标出来但不参与对齐 */
export function lyricLinesOf(lyrics: string): Array<{ text: string; section: boolean }> {
  return lyrics
    .split(/\r?\n/)
    // 重新对齐 LRC 时，时间标签里的数字不能当成唱词或占用音节。
    .map((line) => line.trim().replace(/^(?:\[\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?\]\s*)+/, ''))
    .filter(Boolean)
    .map((text) => ({ text, section: SECTION.test(text) }))
}

/** 交给对齐器的纯文本：剥掉段落标记，只留唱词，按行换行 */
export function plainLyricsFor(lyrics: string): string {
  return lyricLinesOf(lyrics)
    .filter((item) => !item.section)
    .map((item) => item.text)
    .join('\n')
}

/**
 * 一行歌词会被切成几个对齐单元。
 *
 * 中文按**字**（qwen3 对齐器对中文是字级），英文按**空格分词**。
 * 标点不算单元 —— 对齐器不会给标点单独的时间戳。
 */
export function tokenizeLyricLine(text: string): string[] {
  const tokens: string[] = []
  let latin = ''
  const flushLatin = (): void => {
    const cleaned = latin.replace(/[^\p{L}\p{N}']/gu, '')
    if (cleaned) tokens.push(cleaned.toLowerCase())
    latin = ''
  }
  for (const char of text) {
    if (CJK.test(char)) {
      flushLatin()
      tokens.push(char)
      continue
    }
    if (/\s/.test(char)) {
      flushLatin()
      continue
    }
    latin += char
  }
  flushLatin()
  return tokens
}

/**
 * 一句歌词大概唱多久（相对值），按音节数近似：中文按字，英文按元音组。
 *
 * 界面上的「估算歌词位置」和下面切对齐窗口用的是**同一个**权重函数 ——
 * 两边各写一份的话，窗口里装的行和界面显示的位置会慢慢错开。
 */
export function syllableWeight(text: string): number {
  const cjk = text.match(/[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g)?.length ?? 0
  const latin =
    text.replace(/[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g, '').match(/[aeiouy]+/gi)
      ?.length ?? 0
  return Math.max(1, cjk + latin)
}

/**
 * 前奏预留：歌不会在第 0 秒开唱。
 * 比例 + 上下限，纯比例会让 6 分钟的歌估出 20 多秒前奏。
 */
export function introOf(duration: number): number {
  return Math.min(6, Math.max(0.8, duration * 0.06), duration * 0.25)
}

/**
 * 没有时间戳时，按音节权重估每行的起始秒数。段落标记跟随后面第一句。
 * 返回值与 `lyricLinesOf` 的行序一一对应。
 */
export function estimateLineTimes(lyrics: string, durationSec: number): number[] {
  const lines = lyricLinesOf(lyrics)
  const weights = lines.map((item) => (item.section ? 0 : syllableWeight(item.text)))
  const total = weights.reduce((sum, value) => sum + value, 0)
  if (total <= 0) return lines.map(() => 0)
  const duration = durationSec > 0 ? durationSec : 0
  const intro = introOf(duration)
  const span = Math.max(0, duration - intro)
  const out: number[] = []
  let done = 0
  for (let index = 0; index < lines.length; index += 1) {
    out.push(intro + (done / total) * span)
    done += weights[index]
  }
  return out
}

/**
 * Qwen3 音频编码器每秒产出的 token 数。
 *
 * 源码里的公式是 `(mel_frames / 100) * 13`（src/models/qwen3_asr/types.h），
 * 而前端是 Whisper 式 10ms 一帧，所以 100 帧 = 1 秒 → 13 token/秒。
 */
export const ALIGN_TOKENS_PER_SEC = 13

/**
 * 一次对齐最多能喂多长的音频。
 *
 * 引擎在 `output_tokens_ > max_source_positions` 时直接抛
 * `Qwen3 ASR audio encoder token count exceeds max_source_positions`。
 * 这个上限存在模型 config 里（Whisper 系惯例是 1500），我们读不到 GGUF 里的值，
 * 所以按 1500 反推出约 115 秒，再留出余量取 80 秒。
 * 真实上限更小也不怕 —— 主进程那边会在撞限时自动折半重试。
 */
export const ALIGN_WINDOW_SEC = 80

/** 窗口两端各多给一点音频，免得贴边的字被切掉半个 */
export const ALIGN_WINDOW_PAD_SEC = 1.5

/**
 * 一行歌词从起点算起，最多需要多少秒才唱完。
 *
 * 用来判断这一行能不能塞进当前窗口 —— 只看行起点的话，窗口末尾那行会没有
 * 后续音频可对（踩过这个坑）。取 6 秒：一句歌词唱六秒以上是很少见的。
 */
export const ALIGN_LINE_TAIL_SEC = 6

export type AlignWindow = {
  /** 这一窗要截的音频区间（已含 pad，且夹在 [0, duration] 内） */
  startSec: number
  endSec: number
  /** 这一窗负责的歌词行下标（对应 lyricLinesOf 的顺序），只含唱词行 */
  lineIndexes: number[]
}

/**
 * 按估算时间把歌词切成若干对齐窗口。
 *
 * 为什么必须自己切：官方文档明说独立 align **不做音频切分**，因为"无法安全推断
 * 哪段文本对应哪段音频"。我们比引擎多一个信息 —— 歌词顺序和音节数，
 * 据此估出的分界足够把长歌拆成几十秒一段，每段单独对齐。
 * 估错只会让某一窗内部偏一点，不会像整首硬塞那样直接失败。
 */
export function planAlignWindows(
  lyrics: string,
  durationSec: number,
  windowSec: number = ALIGN_WINDOW_SEC
): AlignWindow[] {
  const lines = lyricLinesOf(lyrics)
  const times = estimateLineTimes(lyrics, durationSec)
  const singable: number[] = []
  for (let index = 0; index < lines.length; index += 1) {
    if (!lines[index].section) singable.push(index)
  }
  if (!singable.length) return []
  // 短歌不用切，一窗装完
  if (durationSec <= windowSec) {
    return [{ startSec: 0, endSec: durationSec, lineIndexes: singable }]
  }
  /**
   * 切分规则：**先判断这一行加进来会不会超长，再决定放不放**。
   *
   * 走过两版弯路，记下来免得再踩：
   * 1. 第一版按行时间累计、切完再补 pad 和「首窗从 0 开始」，一首 300 秒的歌
   *    第一窗到了 95 秒（≈1237 token），离上限 1500 只剩很薄的余量。
   * 2. 第二版加了 `audioStart + maxSpan` 硬截断，跨度是框住了（≈1060 token），
   *    但把窗口**末尾的歌词行切没了** —— 实测窗1 到 81.5s 结束、窗2 从 92.1s 开始，
   *    中间 10.6 秒的空隙里还挂着窗1 的几行词，那几行根本没有音频可对。
   *
   * 关键不变量不是「窗口互相重叠」，而是「窗内每一行都有足够的后续音频把它唱完」。
   * 所以按「行起点 + 唱完所需时长」来判断能不能塞进当前窗。
   */
  const windows: AlignWindow[] = []
  let bucket: number[] = []
  // 首窗从 0 开始：前奏归它，省得开头的字落在窗外
  let audioStart = 0
  const close = (lastLineTime: number, nextLineTime: number | null): void => {
    // 末尾给足 LINE_TAIL + pad，保证最后一行能唱完；下一行很近时就顺延到它，衔接不丢字
    const need = lastLineTime + ALIGN_LINE_TAIL_SEC + ALIGN_WINDOW_PAD_SEC
    const reach = nextLineTime == null ? need : Math.max(need, nextLineTime)
    windows.push({ startSec: audioStart, endSec: Math.min(durationSec, reach), lineIndexes: bucket })
  }
  for (const index of singable) {
    const at = times[index]
    // 「这一行唱完」需要的音频是否已经超出本窗额度
    const needed = at + ALIGN_LINE_TAIL_SEC - audioStart
    if (bucket.length && needed > windowSec) {
      close(times[bucket[bucket.length - 1]], at)
      bucket = []
      // 下一窗往前留一点，衔接处的字两边都能听全
      audioStart = Math.max(0, at - ALIGN_WINDOW_PAD_SEC)
    }
    bucket.push(index)
  }
  if (bucket.length) close(times[bucket[bucket.length - 1]], durationSec)
  return windows
}

/** 归一化引擎返回的词，好和我们自己切出来的单元比对 */
function normalizeWord(word: string): string {
  const trimmed = word.trim()
  if (CJK.test(trimmed)) return trimmed.replace(/[^\p{L}\p{N}]/gu, '')
  return trimmed.replace(/[^\p{L}\p{N}']/gu, '').toLowerCase()
}

/** 秒 → `[mm:ss.xx]` */
export function lrcStamp(sec: number): string {
  const safe = Math.round(Math.max(0, sec) * 100) / 100
  const minutes = Math.floor(safe / 60)
  const seconds = safe - minutes * 60
  const mm = String(minutes).padStart(2, '0')
  const ss = seconds.toFixed(2).padStart(5, '0')
  return `[${mm}:${ss}]`
}

/**
 * 从采样点反推采样率。
 *
 * 引擎给的时间戳单位是采样点，但**没有告诉我们采样率** —— 它用的是模型
 * 内部的采样率，而文档没写。硬编码 16000 万一模型换了就整体偏 3 倍，
 * 而且错得很隐蔽（歌词匀速跑偏，看着像"对齐质量差"）。
 *
 * 这里用已知的音频时长反推：`最后一个词的结束采样 / 时长 ≈ 采样率`，
 * 再吸附到最近的标准采样率。偏差超过 5% 就认为反推不可信，
 * 退回 16000 并让调用方记一条警告。
 */
const STANDARD_RATES = [8000, 16000, 22050, 24000, 32000, 44100, 48000]

export function calibrateSampleRate(
  words: AudioCppWord[],
  durationSec: number
): { sampleRate: number; trusted: boolean; implied: number } {
  const maxEnd = words.reduce((max, item) => Math.max(max, item.endSample), 0)
  if (maxEnd <= 0 || durationSec <= 0) return { sampleRate: 16000, trusted: false, implied: 0 }
  const implied = maxEnd / durationSec
  let best = STANDARD_RATES[0]
  let bestErr = Number.POSITIVE_INFINITY
  for (const rate of STANDARD_RATES) {
    const err = Math.abs(rate - implied) / rate
    if (err < bestErr) {
      bestErr = err
      best = rate
    }
  }
  // 5%：足够容忍「最后一个词没唱到结尾」，又能挡住整倍数搞错
  if (bestErr <= 0.05) return { sampleRate: best, trusted: true, implied }
  return { sampleRate: 16000, trusted: false, implied }
}

export type GroupedLine = {
  text: string
  section: boolean
  /** 对上了时间的行才有；段落标记跟随后面第一句 */
  time?: number
}

/**
 * 把逐词时间戳归拢回「一行歌词一个时间」。
 *
 * 做法是按顺序消费：每行先算出它有几个对齐单元，就从词流里取这么多个，
 * 用第一个词的起点当这行的时间。
 *
 * 为什么还要比对文本：词数对不上时（对齐器把 "don't" 拆成两个、
 * 或者漏了一个字）后面所有行都会整体错位，而且完全看不出来。
 * 所以每行开头都拿归一化文本核一下，错位了就在附近小范围重新找锚点。
 */
export function assignTimesToLines(
  lineTexts: string[],
  words: AudioCppWord[],
  sampleRate: number
): Array<number | undefined> {
  const normalized = words.map((item) => normalizeWord(item.word))
  const out: Array<number | undefined> = lineTexts.map(() => undefined)
  let cursor = 0

  /** 在 [from, from+window) 里找与 token 相同的词，返回下标，找不到返回 -1 */
  const findAnchor = (token: string, from: number, window: number): number => {
    if (!token) return -1
    const end = Math.min(normalized.length, from + window)
    for (let index = from; index < end; index += 1) {
      if (normalized[index] === token) return index
      // 引擎可能把一整个词给成带前后缀的形式，宽松匹配一次
      if (normalized[index] && (normalized[index].startsWith(token) || token.startsWith(normalized[index]))) {
        return index
      }
    }
    return -1
  }

  for (let lineIndex = 0; lineIndex < lineTexts.length; lineIndex += 1) {
    const tokens = tokenizeLyricLine(lineTexts[lineIndex])
    if (!tokens.length) continue
    if (cursor >= words.length) break
    // 先核对锚点：对得上就用当前游标，对不上在后面 12 个词里找回来
    let start = cursor
    if (normalized[start] !== tokens[0]) {
      const anchor = findAnchor(tokens[0], cursor, 12)
      if (anchor >= 0) start = anchor
    }
    out[lineIndex] = words[start].startSample / sampleRate
    cursor = Math.min(words.length, start + tokens.length)
  }
  return out
}

/** 段落标记跟随它后面第一句唱词，和 parseLyrics 的估算分支保持一致 */
export function fillSectionTimes(lines: GroupedLine[]): GroupedLine[] {
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    if (!lines[index].section) continue
    for (let next = index + 1; next < lines.length; next += 1) {
      if (lines[next].time != null) {
        lines[index].time = lines[next].time
        break
      }
    }
  }
  return lines
}

/** 只补缺失的唱词行。两个有效起点之间按音节分配，首尾只使用歌曲内可用的时间。 */
export function estimateMissingLines(lines: GroupedLine[], durationSec: number): GroupedLine[] {
  const out = lines.map((line) => ({ ...line }))
  const sung = out.filter((line) => !line.section)
  // LRC 保留百分之一秒，四舍五入后也不能把最后一句放到文件结束点。
  const last = Math.max(0, Math.ceil(durationSec * 100) - 1) / 100
  for (let first = 0; first < sung.length;) {
    let next = first + 1
    while (next < sung.length && sung[next].time == null) next++
    const end = sung[next]?.time ?? durationSec
    const start = sung[first].time ?? introOf(end)
    const weights = sung.slice(first, next).map((line) => syllableWeight(line.text))
    const total = weights.reduce((sum, w) => sum + w, 0)
    let done = 0
    for (let i = first; i < next; i++) {
      sung[i].time ??= Math.min(last, start + Math.max(0, end - start) * done / total)
      done += weights[i - first]
    }
    first = next
  }
  return fillSectionTimes(out)
}

export function groupWordsIntoLines(lyrics: string, words: AudioCppWord[], sampleRate: number): GroupedLine[] {
  const lines = lyricLinesOf(lyrics)
  const singable: number[] = []
  for (let index = 0; index < lines.length; index += 1) {
    if (!lines[index].section) singable.push(index)
  }
  const times = assignTimesToLines(
    singable.map((index) => lines[index].text),
    words,
    sampleRate
  )
  const out: GroupedLine[] = lines.map((item) => ({ ...item }))
  singable.forEach((lineIndex, order) => {
    out[lineIndex].time = times[order]
  })
  return fillSectionTimes(out)
}

/**
 * 归拢结果 → LRC 文本。
 *
 * 没对上时间的行会被跳过（而不是给个 0）—— 给 0 会让它们全挤在开头，
 * 比干脆不显示更糟。时间必须单调不减，否则播放器的「找当前句」会乱。
 */
export function buildLrc(lines: GroupedLine[]): string {
  const rows: string[] = []
  let last = 0
  for (const line of lines) {
    if (line.time == null) continue
    const time = Math.max(last, line.time)
    last = time
    rows.push(`${lrcStamp(time)}${line.text}`)
  }
  return rows.join('\n')
}
