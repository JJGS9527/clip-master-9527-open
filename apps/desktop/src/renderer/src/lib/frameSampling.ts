/**
 * 素材识别的抽帧规则（inspect_assets / extract_clip_frames / detect_scenes 共用的纯计算部分）。
 *
 * 两种抽法：
 *
 * 1. **按间隔**：每 N 秒抽 M 帧（N 1–5、M 1–5，默认每 1 秒 1 帧），帧在时间上均匀铺开，
 *    取每个小间隔的**中间**那一刻 —— 首帧常是黑场 / 台标，镜头切换又常压在整秒附近。
 * 2. **按句子**（口播）：镜头基本不切的口播，每秒抽一帧几乎全是同一个画面，纯浪费 token。
 *    改成用本地转写拿带时间戳的句子，每句抽 1–3 帧（句子中段），句间超过 6 秒没人声的空档补一帧。
 *    要不要按句子由 assetSampling.ts 决定（看画面变化 + 有没有人声），这里只管算时间点。
 *
 * 公共规则：
 * - 时长 **3 秒及以内**（含正好 3 秒）只抽中间 1 帧；图片永远 1 帧；
 * - 帧数超过「单条最多抽几帧」时：间隔抽法把间隔等比放大（仍然铺满整条），
 *   按句子先降成每句 1 帧，还多就均匀挑句子，并在结果里写明，免得模型以为每句都看了。
 */

/** 超过这个秒数才按间隔 / 句子抽帧 */
export const SHORT_CLIP_SEC = 3

/** 识别方式：auto = 口播按句子、其它按间隔；interval = 一律按间隔；sentence = 有人声就按句子（不看画面切不切） */
export type AnalysisMode = 'auto' | 'interval' | 'sentence'

export type FrameSamplingSettings = {
  analysisMode: AnalysisMode
  /** 间隔抽法：每几秒（1–5） */
  analysisEverySec: number
  /** 间隔抽法：这几秒里抽几帧（1–5） */
  analysisFramesPer: number
  /** 单条最多抽几帧 */
  analysisMaxFrames: number
  /** 按句子：每句抽几帧（1–3） */
  sentenceFrames: number
}

export type FramePlan = {
  /** 素材内的秒数（已加上 startSec） */
  timestampsSec: number[]
  /** 每帧的说明（按句子时是那一句台词），和 timestampsSec 一一对应；间隔抽法为空 */
  labels: string[]
  /** single = 只抽中间一帧；interval = 按间隔；sentence = 按句子 */
  mode: 'single' | 'interval' | 'sentence'
  /** 间隔抽法的实际间隔秒数（按句子 / 单帧时是平均间隔） */
  everySec: number
  /** 是否因为上限少抽了 */
  capped: boolean
  /** 给模型 / 日志看的一句话 */
  note: string
}

export const ANALYSIS_MODES: readonly AnalysisMode[] = ['auto', 'interval', 'sentence']
export const ANALYSIS_EVERY_SEC_RANGE = { min: 1, max: 5, fallback: 1 } as const
export const ANALYSIS_FRAMES_PER_RANGE = { min: 1, max: 5, fallback: 1 } as const
export const ANALYSIS_MAX_FRAMES_RANGE = { min: 4, max: 120, fallback: 30 } as const
export const SENTENCE_FRAMES_RANGE = { min: 1, max: 3, fallback: 1 } as const
/** 按句子抽帧时，句间这么长没人声就补一帧（可能插了别的画面） */
export const SENTENCE_GAP_FRAME_SEC = 6

function clampInt(value: unknown, range: { min: number; max: number }, fallback: number): number {
  const n = Math.round(Number(value))
  if (!Number.isFinite(n)) return fallback
  return Math.min(range.max, Math.max(range.min, n))
}

export const clampAnalysisMode = (value: unknown): AnalysisMode =>
  ANALYSIS_MODES.includes(value as AnalysisMode) ? (value as AnalysisMode) : 'auto'
export const clampEverySec = (value: unknown, fallback: number = ANALYSIS_EVERY_SEC_RANGE.fallback): number =>
  clampInt(value, ANALYSIS_EVERY_SEC_RANGE, fallback)
export const clampFramesPer = (value: unknown, fallback: number = ANALYSIS_FRAMES_PER_RANGE.fallback): number =>
  clampInt(value, ANALYSIS_FRAMES_PER_RANGE, fallback)
export const clampAnalysisMaxFrames = (value: unknown, fallback: number = ANALYSIS_MAX_FRAMES_RANGE.fallback): number =>
  clampInt(value, ANALYSIS_MAX_FRAMES_RANGE, fallback)
export const clampSentenceFrames = (value: unknown, fallback: number = SENTENCE_FRAMES_RANGE.fallback): number =>
  clampInt(value, SENTENCE_FRAMES_RANGE, fallback)

/** 间隔抽法的「每 N 秒 M 帧」写成一句话 */
export function intervalLabel(settings: Pick<FrameSamplingSettings, 'analysisEverySec' | 'analysisFramesPer'>): string {
  const every = clampEverySec(settings.analysisEverySec)
  const per = clampFramesPer(settings.analysisFramesPer)
  return every === 1 ? `每秒 ${per} 帧` : `每 ${every} 秒 ${per} 帧`
}

/** 间隔抽法相邻两帧隔几秒 */
export function intervalSpacingSec(settings: Pick<FrameSamplingSettings, 'analysisEverySec' | 'analysisFramesPer'>): number {
  return clampEverySec(settings.analysisEverySec) / clampFramesPer(settings.analysisFramesPer)
}

const r3 = (value: number): number => Number(value.toFixed(3))

function capOf(settings: FrameSamplingSettings, maxFrames?: number): number {
  return Math.min(
    clampAnalysisMaxFrames(settings.analysisMaxFrames),
    maxFrames && maxFrames > 0 ? Math.max(1, Math.round(maxFrames)) : Number.POSITIVE_INFINITY
  )
}

/** 图片 / 3 秒以内：中间 1 帧（图片取第 0 秒） */
export function planSingleFrame(durationSec: number, options: { startSec?: number; still?: boolean } = {}): FramePlan {
  const start = Math.max(0, options.startSec ?? 0)
  const duration = Math.max(0.04, Number.isFinite(durationSec) ? durationSec : 0)
  if (options.still) return { timestampsSec: [r3(start)], labels: [], mode: 'single', everySec: duration, capped: false, note: '图片：看 1 帧' }
  return {
    timestampsSec: [r3(start + duration / 2)],
    labels: [],
    mode: 'single',
    everySec: duration,
    capped: false,
    note: `${duration.toFixed(1)} 秒（不超过 ${SHORT_CLIP_SEC} 秒）：只抽中间 1 帧`
  }
}

/**
 * 按间隔算抽帧时间点。
 *
 * @param durationSec 要看的那一段有多长（素材整条 / 片段在素材里的那一截）
 * @param options.startSec 这一段在素材里从第几秒开始（片段的入点），默认 0
 * @param options.still    是图片（只抽 1 帧）
 * @param options.maxFrames 这次调用另给的上限（比设置更小时生效）
 */
export function planFrames(
  durationSec: number,
  settings: FrameSamplingSettings,
  options: { startSec?: number; still?: boolean; maxFrames?: number } = {}
): FramePlan {
  const duration = Math.max(0.04, Number.isFinite(durationSec) ? durationSec : 0)
  if (options.still || duration <= SHORT_CLIP_SEC) return planSingleFrame(duration, options)
  const start = Math.max(0, options.startSec ?? 0)
  const spacing = intervalSpacingSec(settings)
  const cap = capOf(settings, options.maxFrames)
  const wanted = Math.max(1, Math.floor(duration / spacing))
  const count = Math.min(wanted, cap)
  const capped = count < wanted
  // 没超上限：严格按间隔；超了：把整条均分成 count 段（间隔等比放大）
  const step = capped || count === 1 ? duration / count : spacing
  const timestampsSec: number[] = []
  for (let i = 0; i < count; i += 1) timestampsSec.push(r3(start + (i + 0.5) * step))
  const label = intervalLabel(settings)
  const note = capped
    ? `${duration.toFixed(1)} 秒：按${label}要抽 ${wanted} 帧，超过上限 ${count} 帧，间隔放大到每 ${step.toFixed(2)} 秒一帧`
    : `${duration.toFixed(1)} 秒：${label}，共 ${count} 帧（每 ${step.toFixed(2)} 秒一帧，取每个间隔的中间）`
  return { timestampsSec, labels: [], mode: 'interval', everySec: r3(step), capped, note }
}

// ── 按句子 ──────────────────────────────────────────────────────────

export type TranscriptLike = {
  words: ReadonlyArray<{ word: string; startMs: number; endMs: number }>
  segments?: ReadonlyArray<{ text: string; startMs: number; endMs: number }>
}

export type Sentence = { startMs: number; endMs: number; text: string }

const SENTENCE_END = /[。！？!?；;…]$|\.{1,3}$/
const CLAUSE_END = /[，,、：:]$/
/** 一句最长多少毫秒：识别器给的大段没有标点时强行断开，免得 20 秒只看一帧 */
const SENTENCE_MAX_MS = 8000
const SENTENCE_GAP_MS = 500

/**
 * 从转写拆句子（素材内毫秒，只取 [fromMs, toMs) 里的）。
 *
 * 用词级时间戳拼，在这些地方断：句末标点、停顿 ≥ 0.5 秒、识别器自己的分段边界；
 * 句子够 3 秒时逗号也断；一句超过 8 秒强制断。太短（< 0.6 秒）的并进前一句。
 */
export function transcriptSentences(transcript: TranscriptLike, fromMs = 0, toMs = Number.POSITIVE_INFINITY): Sentence[] {
  const words = transcript.words.filter((word) => word.endMs > fromMs && word.startMs < toMs && word.word.trim())
  if (!words.length) return []
  const segmentStarts = new Set((transcript.segments ?? []).map((segment) => Math.round(segment.startMs)))
  const latin = (text: string): boolean => /[A-Za-z0-9]$/.test(text)
  const out: Sentence[] = []
  let current: { startMs: number; endMs: number; parts: string[] } | null = null
  const flush = (): void => {
    if (!current) return
    const text = current.parts.reduce((all, part) => (all && latin(all) && /^[A-Za-z0-9]/.test(part) ? `${all} ${part}` : all + part), '').trim()
    if (text) out.push({ startMs: current.startMs, endMs: current.endMs, text })
    current = null
  }
  for (const word of words) {
    const piece = word.word.trim()
    if (current) {
      const gap = word.startMs - current.endMs
      const last = current.parts[current.parts.length - 1] ?? ''
      const length = current.endMs - current.startMs
      const breakHere =
        SENTENCE_END.test(last) ||
        gap >= SENTENCE_GAP_MS ||
        segmentStarts.has(Math.round(word.startMs)) ||
        (length >= 3000 && CLAUSE_END.test(last)) ||
        length >= SENTENCE_MAX_MS
      if (breakHere) flush()
    }
    if (!current) current = { startMs: Math.max(fromMs, word.startMs), endMs: Math.min(toMs, word.endMs), parts: [piece] }
    else {
      current.endMs = Math.min(toMs, Math.max(current.endMs, word.endMs))
      current.parts.push(piece)
    }
  }
  flush()
  // 太短的并进前一句（「嗯」「对」这类单字句单独抽一帧不值）
  const merged: Sentence[] = []
  for (const sentence of out) {
    const prev = merged[merged.length - 1]
    if (prev && sentence.endMs - sentence.startMs < 600 && sentence.startMs - prev.endMs < 800) {
      prev.endMs = sentence.endMs
      prev.text += sentence.text
    } else merged.push({ ...sentence })
  }
  return merged
}

/** 句子合起来占了这一段多少（0–1）：判断「有没有在说话」 */
export function speechCoverage(sentences: readonly Sentence[], fromMs: number, toMs: number): number {
  const span = Math.max(1, toMs - fromMs)
  const covered = sentences.reduce((sum, item) => sum + Math.max(0, Math.min(toMs, item.endMs) - Math.max(fromMs, item.startMs)), 0)
  return Math.min(1, covered / span)
}

const brief = (text: string, max = 28): string => ([...text].length > max ? `${[...text].slice(0, max).join('')}…` : text)

/**
 * 按句子算抽帧时间点：每句 1–3 帧落在句子中段（太短的句子少抽），句间 ≥ 6 秒的空档补一帧。
 *
 * @param range 这一段在素材里的起止秒（整条素材就是 0 到时长）
 */
export function planSentenceFrames(
  sentences: readonly Sentence[],
  range: { startSec: number; endSec: number },
  settings: FrameSamplingSettings,
  options: { maxFrames?: number } = {}
): FramePlan {
  const per = clampSentenceFrames(settings.sentenceFrames)
  const cap = capOf(settings, options.maxFrames)
  type Candidate = { at: number; label: string; sentence: number }
  const build = (perSentence: number): Candidate[] => {
    const out: Candidate[] = []
    let cursor = range.startSec
    sentences.forEach((sentence, index) => {
      const start = sentence.startMs / 1000
      const end = sentence.endMs / 1000
      // 前面一大段没人说话：补一帧（插入的画面、演示、空镜都可能在这里）
      if (start - cursor >= SENTENCE_GAP_FRAME_SEC) {
        out.push({ at: (cursor + start) / 2, label: `（${cursor.toFixed(1)}–${start.toFixed(1)} 秒没有人声）`, sentence: -1 })
      }
      const length = end - start
      const n = length < 1.2 ? 1 : length < 2.5 ? Math.min(2, perSentence) : perSentence
      for (let j = 0; j < n; j += 1) {
        out.push({ at: start + (length * (j + 1)) / (n + 1), label: `第 ${index + 1} 句「${brief(sentence.text)}」`, sentence: index })
      }
      cursor = Math.max(cursor, end)
    })
    if (range.endSec - cursor >= SENTENCE_GAP_FRAME_SEC) {
      out.push({ at: (cursor + range.endSec) / 2, label: `（${cursor.toFixed(1)}–${range.endSec.toFixed(1)} 秒没有人声）`, sentence: -1 })
    }
    return out
  }
  let candidates = build(per)
  let reducedPer = false
  if (candidates.length > cap && per > 1) {
    candidates = build(1)
    reducedPer = true
  }
  const total = candidates.length
  let picked = candidates
  if (total > cap) {
    // 均匀挑：保留第一帧和最后一帧，中间按比例取
    const idx = new Set<number>()
    for (let i = 0; i < cap; i += 1) idx.add(cap === 1 ? 0 : Math.round((i * (total - 1)) / (cap - 1)))
    picked = candidates.filter((_, i) => idx.has(i))
  }
  const duration = Math.max(0.04, range.endSec - range.startSec)
  const timestampsSec = picked.map((item) => r3(Math.min(range.endSec - 0.05, Math.max(range.startSec, item.at))))
  const capped = reducedPer || picked.length < total
  const gaps = picked.filter((item) => item.sentence < 0).length
  const seen = new Set(picked.filter((item) => item.sentence >= 0).map((item) => item.sentence)).size
  const note =
    `${duration.toFixed(1)} 秒口播，按句子抽：${sentences.length} 句，` +
    (reducedPer ? `每句 ${per} 帧会超过上限 ${cap} 帧，改成每句 1 帧，` : `每句最多 ${per} 帧，`) +
    (picked.length < total ? `还是超了，均匀挑了 ${seen} 句，` : '') +
    `共 ${picked.length} 帧${gaps ? `（含 ${gaps} 帧没人声的空档）` : ''}`
  return {
    timestampsSec,
    labels: picked.map((item) => item.label),
    mode: 'sentence',
    everySec: r3(duration / Math.max(1, picked.length)),
    capped,
    note
  }
}

/**
 * 抽多少帧配多大的图：帧多的时候把单张缩小，总的图片体积和 token 不至于翻几十倍。
 * 6 帧以内 720 宽（和原来一样），7–16 帧 512，再多 384。
 */
export function frameWidthFor(count: number): number {
  if (count <= 6) return 720
  if (count <= 16) return 512
  return 384
}
