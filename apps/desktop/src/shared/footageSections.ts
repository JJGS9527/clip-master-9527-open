import type { WebMediaChapter } from './webMedia'

/**
 * 一条联网视频里「哪几秒最对题」：按字幕、章节、YouTube 匹配片段、观众回看热度挑区间。
 *
 * ## 为什么要它
 *
 * 以前取段落靠猜：模型不看时间轴就给 fromSec，没给就取片长 20% 处。2026-10-13 罗斯福那次 14 段里 11 段是这么来的，
 * 12 段里 8 段取自源片前 30 秒 —— 1944 年的竞选演讲配了 1933 年的就职名句。
 *
 * 一条视频其实自带不少「这一段讲什么」的线索（GitHub 上做 YouTube 摘要 / 切片的项目基本都靠这几样）：
 * - **字幕**（自动字幕也行）：新闻片、纪录片的解说词说到「炉边谈话」的那几秒，画面多半就是炉边谈话；
 * - **章节**：「Hiding his physical condition」那一章就是在讲他怎么藏轮椅；
 * - **YouTube 匹配片段**：搜索结果里标出来的和关键词对得上的时间点；
 * - **回看热度**（most replayed / heatmap）：观众反复拖回去看的地方，通常是全片最有看头的画面。
 *
 * 纯函数（主进程探查完调它；也方便单测）。
 */

export type CaptionCue = { start: number; end: number; text: string }
export type HeatPoint = { start: number; end: number; value: number }

export type PlannedSection = {
  fromSec: number
  toSec: number
  score: number
  /** 给模型看的理由：字幕命中 / 章节命中 / 匹配片段 / 热度峰 */
  reasons: string[]
  /** 命中的那句字幕（截短） */
  quote?: string
}

export type SectionPlanInput = {
  durationSec: number
  /** 在字幕 / 章节里找的词（英文按整词、中文按子串；短语整体匹配） */
  keywords: string[]
  /** 强关键词：人名、事件名、年份 —— 命中一次顶普通词三次 */
  strong?: string[]
  chapters?: WebMediaChapter[]
  cues?: CaptionCue[]
  heat?: HeatPoint[]
  moments?: WebMediaChapter[]
  /** 片尾区（秒）：片尾画面 / 推荐卡片，不从这里取 */
  tailGuardSec?: number
  /** 每段多长（默认 6 秒） */
  lengthSec?: number
  /** 最多给几段（默认 3） */
  max?: number
}

const round1 = (value: number): number => Math.round(value * 10) / 10

/**
 * 检索词 / 字幕里不算数的词：虚词、素材类型词，以及解说里随处都有的常用词。
 * 2026-10-13 实测：「FDR first inaugural address」里的 first、联想词里的 white 在一条华盛顿风光片的字幕里命中，
 * 那条片子就成了「罗斯福就职」的首选。这些词单独出现不算线索（在短语里照常算：「white house」「first lady」）。
 */
/** 虚词、代词、素材类型词：单独不算，也不和别的词拼短语 */
const FUNCTION_WORDS = new Set([
  'the', 'a', 'an', 'of', 'in', 'on', 'at', 'to', 'for', 'and', 'or', 'with', 'from', 'by', 'is', 'are', 'was', 'were', 'be', 'his', 'her', 'their', 'this', 'that',
  'footage', 'video', 'videos', 'clip', 'clips', 'newsreel', 'archival', 'archive', 'rare', 'historical', 'history', 'original', 'stock', 'broll', 'b-roll', 'hd', '4k',
  'documentary', 'film', 'films',
  'said', 'says', 'say', 'just', 'like', 'also', 'would', 'could', 'should', 'will', 'can', 'about', 'after', 'before', 'more', 'most', 'very', 'into', 'over',
  'then', 'than', 'when', 'what', 'which', 'who', 'how', 'why', 'where', 'there', 'here', 'they', 'them', 'these', 'those', 'been', 'being', 'have', 'has', 'had',
  'not', 'but', 'all', 'any', 'some', 'our', 'your', 'its', 'him', 'she', 'you', 'way', 'make', 'made', 'get', 'got', 'back', 'still', 'even', 'well', 'many',
  'much', 'such', 'only', 'other', 'itself', 'himself', 'herself', 'themselves', 'yourself', 'myself'
])

/** 解说里随处都有的实词：单独不算线索，和别的词拼成短语照常算（「white house」「bank run」「first lady」） */
const WEAK_WORDS = new Set([
  'new', 'old', 'full', 'best', 'first', 'last', 'one', 'two', 'three', 'four', 'five', 'year', 'years', 'time', 'times', 'day', 'days', 'people', 'man', 'men', 'woman', 'women', 'world',
  'white', 'black', 'big', 'small', 'long', 'high', 'low', 'part', 'life', 'home', 'house', 'city', 'country', 'state', 'states', 'united', 'national',
  'american', 'america', 'americans', 'government', 'president', 'great', 'run', 'line', 'crowd', 'crowds', 'building', 'street', 'scene'
])

const isNoise = (word: string): boolean => /^[a-z]+$/.test(word) && (word.length < 3 || FUNCTION_WORDS.has(word) || WEAK_WORDS.has(word))

/**
 * 把一组检索词 / 关键词拆成要在字幕里找的词：短语保留（"fireside chat"），长检索词里相邻两个实词也当短语
 * （「1933 bank run crowd」→「bank run」「run crowd」），再加上其中的实词。
 */
export function sectionKeywords(inputs: string[], max = 24): string[] {
  const out: string[] = []
  const push = (word: string): void => {
    const clean = word.trim().toLowerCase()
    if (!clean || out.includes(clean)) return
    if (isNoise(clean)) return
    if (/^\d{4}s$/.test(clean)) return
    out.push(clean)
  }
  for (const input of inputs) {
    const text = String(input ?? '').toLowerCase().trim()
    if (!text) continue
    const words = text.split(/[^\p{L}\p{N}'-]+/u).filter(Boolean)
    // 两三个词的短语整体也算一个（「fireside chat」「new deal」），比单词准
    if (words.length >= 2 && words.length <= 3 && !words.every((word) => FUNCTION_WORDS.has(word))) push(words.join(' '))
    if (words.length >= 3) {
      for (let i = 0; i + 1 < words.length; i += 1) {
        const a = words[i] as string
        const b = words[i + 1] as string
        if (!FUNCTION_WORDS.has(a) && !FUNCTION_WORDS.has(b) && !/\d/.test(a + b)) push(`${a} ${b}`)
      }
    }
    for (const word of words) push(word)
  }
  return out.slice(0, max)
}

const LATIN = /[a-z]/i
const escapeRe = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function matcher(keyword: string): (text: string) => boolean {
  if (!LATIN.test(keyword)) return (text) => text.includes(keyword)
  const re = new RegExp(`(^|[^a-z0-9])${escapeRe(keyword)}($|[^a-z0-9])`, 'i')
  return (text) => re.test(text)
}

/** 一段文字命中了哪些词、得几分（强词 3 分、短语 2 分、普通词 1 分；字幕里满篇都是的词另外降过权） */
function hitScore(
  text: string,
  words: Array<{ word: string; weight: number; test: (text: string) => boolean }>
): { score: number; hits: string[]; weights: number[] } {
  const lower = text.toLowerCase()
  let score = 0
  const hits: string[] = []
  const weights: number[] = []
  for (const item of words) {
    if (!item.test(lower)) continue
    score += item.weight
    hits.push(item.word)
    weights.push(item.weight)
  }
  return { score, hits, weights }
}

/**
 * YouTube 字幕的 json3（timedtext?fmt=json3）→ 带时间的字幕句。
 *
 * 自动字幕是「滚动显示」的：一个事件挂在屏幕上二十秒，下面一行行往上滚，dDurationMs 很长、不能当这句的时长；
 * 起点按事件开始 + 第一个词的偏移算，终点取下一句的起点（最长 8 秒）。
 */
export function parseJson3Captions(text: string): CaptionCue[] {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return []
  }
  const events = Array.isArray((data as { events?: unknown })?.events) ? ((data as { events: unknown[] }).events as Array<Record<string, unknown>>) : []
  const raw: Array<{ start: number; text: string; end: number }> = []
  for (const event of events) {
    const segs = Array.isArray(event.segs) ? (event.segs as Array<Record<string, unknown>>) : []
    if (!segs.length) continue
    const line = segs.map((seg) => String(seg.utf8 ?? '')).join('').replace(/\s+/g, ' ').trim()
    if (!line) continue
    const t0 = Number(event.tStartMs) || 0
    const offset = Number(segs[0]?.tOffsetMs) || 0
    const start = (t0 + offset) / 1000
    raw.push({ start, text: line, end: (t0 + (Number(event.dDurationMs) || 0)) / 1000 })
  }
  raw.sort((a, b) => a.start - b.start)
  return raw.map((cue, index) => {
    const next = raw[index + 1]?.start ?? cue.end
    const end = Math.min(cue.start + 8, Math.max(cue.start + 0.5, Math.min(cue.end || next, next)))
    return { start: round1(cue.start), end: round1(end), text: cue.text }
  })
}

/** WebVTT → 字幕句（yt-dlp 只给得了 vtt 时用） */
export function parseVttCaptions(text: string): CaptionCue[] {
  const out: CaptionCue[] = []
  const blocks = String(text ?? '').replace(/\r/g, '').split(/\n\n+/)
  const sec = (stamp: string): number => {
    const parts = stamp.trim().split(':').map(Number)
    if (parts.some((n) => !Number.isFinite(n))) return Number.NaN
    return parts.reduce((total, n) => total * 60 + n, 0)
  }
  let last = ''
  for (const block of blocks) {
    const lines = block.split('\n')
    const timing = lines.findIndex((line) => line.includes('-->'))
    if (timing < 0) continue
    const [a, b] = (lines[timing] ?? '').split('-->')
    const start = sec((a ?? '').trim().split(/\s+/)[0] ?? '')
    const end = sec((b ?? '').trim().split(/\s+/)[0] ?? '')
    if (!Number.isFinite(start) || !Number.isFinite(end)) continue
    const body = lines
      .slice(timing + 1)
      .join(' ')
      .replace(/<[^>]+>/g, '')
      .replace(/\s+/g, ' ')
      .trim()
    // 自动字幕的 vtt 每一行会重复上一行（滚动显示）：和上一句一样的去掉
    if (!body || body === last) continue
    last = body
    out.push({ start: round1(start), end: round1(end), text: body })
  }
  return out
}

/** 热度里的峰：比两边高、而且超过阈值；片头 5%（大家都从头看起，热度天然最高）不算 */
export function heatPeaks(heat: HeatPoint[], durationSec: number, threshold = 0.45): HeatPoint[] {
  const skip = Math.max(3, durationSec * 0.05)
  const peaks: HeatPoint[] = []
  heat.forEach((point, index) => {
    if (point.start < skip || point.value < threshold) return
    const prev = heat[index - 1]?.value ?? 0
    const next = heat[index + 1]?.value ?? 0
    if (point.value >= prev && point.value >= next) peaks.push(point)
  })
  return peaks.sort((a, b) => b.value - a.value)
}

function heatAt(heat: HeatPoint[], from: number, to: number): number {
  const inside = heat.filter((point) => point.end > from && point.start < to)
  if (!inside.length) return 0
  return inside.reduce((sum, point) => sum + point.value, 0) / inside.length
}

const clock = (sec: number): string => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`

/**
 * 挑区间：每条线索给一个起点和分数，同一处的线索叠加；再按分数取互不重叠的几段。
 *
 * - 字幕命中：从那句开始前 0.5 秒起（解说说到的时候画面通常已经切过去了）；
 * - 章节命中：从章节开头往后 2 秒起（躲开章节的标题卡）；
 * - 匹配片段：往后 2 秒；
 * - 热度峰：从峰开始；区间里平均热度高的再加分。
 * 片头（前 4%，至少 2 秒）和片尾区不取。一条线索都没有时退回热度最高处 / 30% 处，并写明是猜的。
 */
export function planSections(input: SectionPlanInput): PlannedSection[] {
  const duration = Math.max(0, input.durationSec || 0)
  if (duration < 4) return []
  const length = Math.max(2, Math.min(12, input.lengthSec ?? 6))
  const max = Math.max(1, Math.min(6, input.max ?? 3))
  const intro = Math.min(10, Math.max(2, duration * 0.04))
  const tail = Math.max(1, input.tailGuardSec ?? 0)
  const lastStart = duration - tail - length
  if (lastStart < intro) {
    // 片子太短：躲开片头片尾之后只剩一小段，就给那一段
    const from = Math.min(intro, Math.max(0, duration - tail - 2))
    const to = Math.max(from + 1.5, duration - tail)
    return to - from >= 1.5 ? [{ fromSec: round1(from), toSec: round1(Math.min(duration, to)), score: 0.1, reasons: ['片子很短：取躲开片头片尾后剩下的那段'] }] : []
  }
  const strong = new Set((input.strong ?? []).map((word) => word.trim().toLowerCase()).filter(Boolean))
  const words = [...new Set([...strong, ...input.keywords.map((word) => word.trim().toLowerCase())])]
    .filter(Boolean)
    .map((word) => ({ word, weight: strong.has(word) ? 3 : word.includes(' ') ? 2 : 1, test: matcher(word) }))
  /** words：字幕线索命中的词和各自的分（合并时同一个词在一段里只算一次） */
  const anchors: Array<{ at: number; score: number; reason: string; quote?: string; words?: Map<string, number> }> = []
  const heat = input.heat ?? []
  // ① 字幕：相邻两句拼起来找（短语常被拆在两句里）
  const cues = input.cues ?? []
  /**
   * 满篇都是的词不值钱：罗斯福纪录片里「roosevelt」几乎每三句出现一次，按原分数算，
   * 几句连着提名字的地方就会压过唯一一句说到「fireside chat」的地方。出现超过 3 句的词按出现次数降权。
   */
  const captionWords = words.map((item) => {
    const df = cues.reduce((count, cue) => count + (item.test(cue.text.toLowerCase()) ? 1 : 0), 0)
    return df <= 3 ? item : { ...item, weight: item.weight / (1 + Math.log2(df / 3)) }
  })
  cues.forEach((cue, index) => {
    const joined = `${cue.text} ${cues[index + 1]?.text ?? ''}`
    const own = hitScore(cue.text, captionWords)
    const pair = own.score ? own : hitScore(joined, captionWords)
    if (!pair.score) return
    const weight = own.score ? 2 : 1.4
    anchors.push({
      at: cue.start - 0.5,
      score: pair.score * weight,
      reason: `字幕命中「${pair.hits.slice(0, 3).join('、')}」`,
      quote: cue.text.slice(0, 80),
      words: new Map(pair.hits.map((word, i) => [word, (pair.weights[i] ?? 0) * weight]))
    })
  })
  // ② 章节标题
  for (const chapter of input.chapters ?? []) {
    const hit = hitScore(chapter.title, words)
    if (!hit.score) continue
    anchors.push({ at: chapter.startSec + 2, score: hit.score * 1.5, reason: `章节「${chapter.title.slice(0, 40)}」` })
  }
  // ③ YouTube 认出来的匹配片段（搜索结果里标的时间点）
  for (const moment of input.moments ?? []) {
    anchors.push({ at: moment.startSec + 2, score: 1.5 + hitScore(moment.title, words).score, reason: `YouTube 匹配片段「${moment.title.slice(0, 40)}」` })
  }
  // ④ 回看热度峰
  for (const peak of heatPeaks(heat, duration).slice(0, 4)) {
    anchors.push({ at: peak.start, score: peak.value * 1.2, reason: `观众回看热度峰（${clock(peak.start)}）` })
  }
  const guess = anchors.length === 0
  if (guess) {
    const peak = heatPeaks(heat, duration, 0)[0]
    anchors.push(
      peak
        ? { at: peak.start, score: 0.2, reason: '没有字幕 / 章节线索：取回看热度最高处（猜的，先看画面再用）' }
        : { at: duration * 0.3, score: 0.1, reason: '没有字幕 / 章节 / 热度线索：取 30% 处（猜的，先看画面再用）' }
    )
  }
  /**
   * 起点夹进可取范围，再把离得近的线索合并（同一处多条线索 = 更可信）。
   * 字幕线索合并时只加「这一段里还没出现过的词」：连着五句都在说 Roosevelt 不是五条证据，
   * 不然解说反复念名字的地方会压过唯一一句说到「fireside chat」的地方。
   */
  const windows: Array<{ from: number; score: number; reasons: string[]; quote?: string; words: Set<string> }> = []
  for (const anchor of anchors.sort((a, b) => b.score - a.score)) {
    const from = Math.min(lastStart, Math.max(intro, anchor.at))
    const near = windows.find((item) => Math.abs(item.from - from) < length * 0.75)
    if (near) {
      let gain = anchor.score
      if (anchor.words) {
        gain = 0
        for (const [word, value] of anchor.words) {
          if (near.words.has(word)) continue
          near.words.add(word)
          gain += value
        }
      }
      if (gain <= 0) continue
      near.score += gain * 0.6
      if (!near.reasons.includes(anchor.reason) && near.reasons.length < 3) near.reasons.push(anchor.reason)
      if (!near.quote && anchor.quote) near.quote = anchor.quote
      continue
    }
    windows.push({ from, score: anchor.score, reasons: [anchor.reason], ...(anchor.quote ? { quote: anchor.quote } : {}), words: new Set(anchor.words?.keys() ?? []) })
  }
  for (const item of windows) {
    const warm = heatAt(heat, item.from, item.from + length)
    if (warm > 0.5 && !guess) {
      item.score += warm * 0.6
      if (!item.reasons.some((reason) => reason.startsWith('观众回看'))) item.reasons.push('这段回看热度高')
    }
  }
  const picked: PlannedSection[] = []
  for (const item of windows.sort((a, b) => b.score - a.score)) {
    if (picked.some((other) => Math.abs(other.fromSec - item.from) < length)) continue
    picked.push({
      fromSec: round1(item.from),
      toSec: round1(Math.min(duration - tail, item.from + length)),
      score: Math.round(item.score * 100) / 100,
      reasons: item.reasons,
      ...(item.quote ? { quote: item.quote } : {})
    })
    if (picked.length >= max) break
  }
  return picked
}
