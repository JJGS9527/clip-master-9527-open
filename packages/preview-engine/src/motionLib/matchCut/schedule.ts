/**
 * 同词快切片头（intro-match-cut）的时间轴和选项表。
 *
 * 动效画的时候用它算「这一帧是第几页」，AI 工具 make_match_cut_intro 配音效（每一刀一声、最后一下重音）也用同一份，
 * 声音和画面一刀不差。纯函数、不碰画布。
 */
import type { MotionValues } from '../../motionParams'
import { rng } from '../kit'

export const MATCH_CUT_ID = 'intro-match-cut'

/** 页面种类：id → 中文名。书类在前（「从若干本书里截出这一页」是这个片头最经典的样子） */
export const MATCH_CUT_KINDS: Array<[string, string]> = [
  ['book', '书页'],
  ['textbook', '教材'],
  ['dictionary', '词典'],
  ['newspaper', '报纸'],
  ['magazine', '杂志'],
  ['paper', '论文'],
  ['handwritten', '手写笔记'],
  ['web', '网页文章'],
  ['search', '搜索结果'],
  ['wiki', '百科词条'],
  ['chat', '聊天记录'],
  ['social', '社交动态'],
  ['notes', '备忘录'],
  ['code', '代码'],
  ['ereader', '电子书']
]

/** 纸质的（翻页声用纸声，背景是桌面） */
export const MATCH_CUT_PRINT_KINDS: ReadonlySet<string> = new Set(['book', 'textbook', 'dictionary', 'newspaper', 'magazine', 'paper', 'handwritten', 'press', 'proof'])

export const MATCH_CUT_MIXES: Array<[string, string]> = [
  ['all', '混合（书报 + 网页 + 聊天）'],
  ['books', '只用书（不同的书）'],
  ['print', '书报杂志'],
  ['screen', '网页与手机屏幕'],
  ['chat', '聊天与社交'],
  ['press', '报刊特写'],
  ['proof', '杂志批注'],
  ['index', '暗房检索'],
  ['browser', '浏览器文章']
]

// 新版整篇文章只在显式选择时使用，不能混进旧工程 all 的洗牌池。
export const ARTICLE_MIXES = ['press', 'proof', 'index', 'browser']
export function articleMix(v: MotionValues): boolean {
  return !v.kinds && ARTICLE_MIXES.includes(String(v.mix))
}

const MIX_KINDS: Record<string, string[]> = {
  press: ['press'], proof: ['proof'], index: ['index'], browser: ['browser'],
  all: MATCH_CUT_KINDS.map(([id]) => id),
  books: ['book', 'textbook', 'dictionary', 'paper', 'ereader'],
  print: ['book', 'textbook', 'newspaper', 'magazine', 'dictionary', 'paper', 'handwritten'],
  screen: ['web', 'search', 'wiki', 'chat', 'social', 'notes', 'code', 'ereader'],
  chat: ['chat', 'social', 'notes']
}

// Only newly sliced timelines carry a page identity. Previously saved object
// groups keep their drawImage keys and original time-driven page selection.
export function pinnedMatchPage(v: MotionValues): number | undefined {
  const part = v.__elementPart
  if (part === 'matchpage-end') return -1
  const page = typeof part === 'string' && /^matchpage-(?:zoom-)?(\d+)$/.exec(part)
  return page ? Number(page[1]) : undefined
}

export function hasArticleLayers(v: MotionValues): boolean {
  return (pinnedMatchPage(v) ?? -1) >= 0 && articleMix(v)
}

export const MATCH_CUT_MARKS: Array<[string, string]> = [
  ['auto', '每种页面用它自己的标法'],
  ['marker', '荧光笔'],
  ['box', '红笔框'],
  ['underline', '下划线'],
  ['circle', '手绘圈'],
  ['ink', '变色'],
  ['none', '不标']
]

export const MATCH_CUT_LOOKS: Array<[string, string]> = [
  ['natural', '原色'],
  ['mono', '黑白（标记保留颜色）'],
  ['warm', '复古暖调']
]

export const MATCH_CUT_ENDINGS: Array<[string, string]> = [
  ['word', '只留下这个词（可带一行小标题）'],
  ['hold', '停在最后一页'],
  ['zoom', '冲进这个词、闪白']
]

export const MATCH_CUT_RHYTHMS: Array<[string, string]> = [
  ['accel', '越切越快'],
  ['land', '切到最快再慢下来落定'],
  ['steady', '匀速']
]

export const MATCH_CUT_END_BGS: Array<[string, string]> = [
  ['paper', '纸白'],
  ['black', '黑底'],
  ['accent', '强调色底']
]

/** 时间相关参数的默认值（动效参数表和时间轴共用这一份） */
export const MATCH_CUT_DEFAULTS = { sec: 3.6, first: 0.3, fastest: 0.034, endSec: 0.9, wordH: 0.125 } as const

const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)
const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v)

function pickOf(v: unknown, options: Array<[string, string]>, fallback: string): string {
  return typeof v === 'string' && options.some(([id]) => id === v) ? v : fallback
}

/** 这组参数用哪几种页面（kinds 显式给了就按它，否则按 mix） */
export function matchCutKinds(v: MotionValues): string[] {
  const raw = typeof v.kinds === 'string' ? v.kinds : ''
  const valid = new Set(MATCH_CUT_KINDS.map(([id]) => id))
  const listed = raw
    .split(/[|,，、\s]+/)
    .map((s) => s.trim())
    .filter((s) => valid.has(s))
  if (listed.length) return [...new Set(listed)]
  return MIX_KINDS[pickOf(v.mix, MATCH_CUT_MIXES, 'all')] ?? MIX_KINDS.all
}

/**
 * 第 0..n-1 页各是什么页面：洗牌轮着用（一轮里每种只出现一次，相邻两页不重样），
 * 有书就让第一页是书（第一页停得最久，最像「从一本书里截出来的」）。
 */
export function matchCutSequence(v: MotionValues, n: number): string[] {
  const kinds = matchCutKinds(v)
  const seed = Math.round(num(v.seed, 1))
  const R = rng(seed * 7919 + 17)
  const out: string[] = []
  let bag: string[] = []
  for (let i = 0; i < n; i += 1) {
    if (!bag.length) {
      bag = [...kinds]
      for (let k = bag.length - 1; k > 0; k -= 1) {
        const j = Math.floor(R() * (k + 1))
          ;[bag[k], bag[j]] = [bag[j], bag[k]]
      }
      if (i === 0 && bag.includes('book')) bag = ['book', ...bag.filter((k) => k !== 'book')]
    }
    const prev = out[out.length - 1]
    let at = bag.findIndex((k) => k !== prev)
    if (at < 0) at = 0
    out.push(bag.splice(at, 1)[0])
  }
  return out
}

export type MatchCutTimeline = {
  /** 每一页开始的秒（第 0 页从 0 开始） */
  starts: number[]
  /** 快切结束 = 结尾开始的秒 */
  cutEnd: number
  /** 片段总秒数 */
  D: number
  ending: string
  rhythm: string
}

/**
 * 每一页停多久：从 first 秒按等比（每一刀比上一刀短同样的比例，听起来像在加速）缩到 fastest 秒。
 * accel：到快切段 80% 处到最快、一直快到底；land：60% 处最快、然后慢下来落到最后一页；steady：一直 first 秒。
 */
export function matchCutTimeline(v: MotionValues, D: number): MatchCutTimeline {
  const total = Math.max(0.2, D)
  const ending = pickOf(v.ending, MATCH_CUT_ENDINGS, 'word')
  const rhythm = pickOf(v.rhythm, MATCH_CUT_RHYTHMS, 'accel')
  const endSec = clamp(num(v.endSec, MATCH_CUT_DEFAULTS.endSec), 0, Math.max(0, total - 0.4))
  const C = Math.max(0.2, total - endSec)
  // 兜底值必须和动效参数的默认值一模一样（工具按合并过默认值的参数算音效，画的时候也是）
  // The editor stores the requested frame floor in seconds so sound planning,
  // shot slicing and playback share one schedule, including the final cut.
  const floor = clamp(num(v.minPageSec, 0), 0, C)
  const first = Math.max(floor, clamp(num(v.first, MATCH_CUT_DEFAULTS.first), 0.03, 2))
  const fastest = Math.max(floor, clamp(num(v.fastest, MATCH_CUT_DEFAULTS.fastest), 0.02, first))
  const starts = [0]
  let t = 0
  for (let guard = 0; guard < 800; guard += 1) {
    const u = t / C
    const e =
      rhythm === 'steady'
        ? 0
        : rhythm === 'land'
          ? u < 0.6
            ? Math.pow(u / 0.6, 1.2)
            : 1 - 0.6 * Math.pow(clamp((u - 0.6) / 0.4, 0, 1), 1.5)
          : Math.pow(Math.min(1, u / 0.8), 1.2)
    const d = first * Math.pow(fastest / first, clamp(e, 0, 1))
    t += d
    // 最后剩下不到半刀就并进上一页（不然结尾前会闪一帧）
    if (t > C - Math.min(d, fastest) * 0.5 || (floor && t > C - floor + 1e-8)) break
    starts.push(t)
  }
  return { starts, cutEnd: C, D: total, ending, rhythm }
}

/** t 秒是第几页；-1 = 已经到了「只留下这个词」的结尾卡 */
export function matchCutPageAt(tl: MatchCutTimeline, t: number): number {
  if (t >= tl.cutEnd && tl.ending === 'word') return -1
  const s = tl.starts
  let lo = 0
  let hi = s.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (s[mid] <= t) lo = mid
    else hi = mid - 1
  }
  return lo
}
