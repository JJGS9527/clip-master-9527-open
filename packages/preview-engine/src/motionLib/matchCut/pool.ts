/**
 * 页面上用的字从哪来：模型写的句子（lines，必须带关键词）> 口播里带这个词的原话 > 内置句式；
 * 「其它字」优先用口播原话（filler：页面像是在讲这条视频的事），不够用内置的中性句子。
 * 全部按页面自己的随机数取（同一页每次画出来一样）。
 */
import {
  CHAT_OTHER,
  FILLER,
  HEADLINES,
  NAMES,
  T_CHAT,
  T_CODE,
  T_DEF,
  T_HEADLINE,
  T_NOTE_ITEM,
  T_NOTE_TITLE,
  T_PAPER_TITLE,
  T_QUERY,
  T_QUOTE,
  T_SECTION,
  T_SOCIAL,
  T_STATEMENT,
  fillWord,
  shortOf
} from './corpus'

export type Rand = () => number

export const pick = <T>(R: Rand, list: readonly T[]): T => list[Math.min(list.length - 1, Math.floor(R() * list.length))]

/** 洗牌（Fisher–Yates，按给定随机数，结果确定） */
export function shuffle<T>(R: Rand, list: readonly T[]): T[] {
  const out = [...list]
  for (let k = out.length - 1; k > 0; k -= 1) {
    const j = Math.floor(R() * (k + 1))
      ;[out[k], out[j]] = [out[j], out[k]]
  }
  return out
}

const len = (s: string): number => Array.from(s).length

export type Pool = {
  word: string
  /** 一句其它的话（不一定不带关键词，口播原话里可能就有） */
  filler: (R: Rand) => string
  /** n 句拼成一段 */
  para: (R: Rand, n: number) => string
  /** 一个短片段（≤ max 字） */
  short: (R: Rand, max?: number) => string
  /** 带关键词的一句话（正文里用） */
  statement: (R: Rand) => string
  /** 带关键词的短标题 */
  headline: (R: Rand) => string
  chat: (R: Rand) => string
  chatOther: (R: Rand) => string
  query: (R: Rand) => string
  social: (R: Rand) => string
  noteTitle: (R: Rand) => string
  noteItem: (R: Rand) => string
  paperTitle: (R: Rand) => string
  section: (R: Rand) => string
  quote: (R: Rand) => string
  code: (R: Rand) => string
  definition: (R: Rand) => string
  headlineOther: (R: Rand) => string
  name: (R: Rand) => string
}

/** 口播原话 / 模型写的句子多半没有句号：拼成一段正文前补上，不然两句话会粘在一起读 */
const END = /[。！？!?…；;」”』）)]$/
const sentence = (s: string): string => (END.test(s) ? s : `${s}。`)

export function makePool(word: string, lines: string[], filler: string[], definition: string): Pool {
  const own = lines.filter((s) => s.includes(word)).map(sentence)
  // 口播原话里本来就带这个词的，也能当「带关键词的句子」用（排在模型写的后面）
  const spoken = filler.filter((s) => s.includes(word) && len(s) >= 6 && len(s) <= 40).map(sentence)
  const fill = filler.filter((s) => len(s) >= 6).map(sentence)
  const t = (R: Rand, list: string[]): string => fillWord(pick(R, list), word)
  const ownShort = (max: number): string[] => own.filter((s) => len(s) <= max)
  const pool: Pool = {
    word,
    filler: (R) => (fill.length && R() < 0.55 ? pick(R, fill) : pick(R, FILLER)),
    para: (R, n) => Array.from({ length: Math.max(1, n) }, () => pool.filler(R)).join(''),
    short: (R, max = 14) => shortOf(pool.filler(R), max),
    statement: (R) => {
      const r = R()
      if (own.length && r < 0.72) return pick(R, own)
      if (spoken.length && r < 0.86) return pick(R, spoken)
      return t(R, T_STATEMENT)
    },
    headline: (R) => {
      const mine = ownShort(18)
      return mine.length && R() < 0.5 ? pick(R, mine).replace(/[。！？!?；;]+$/, '') : t(R, T_HEADLINE)
    },
    chat: (R) => {
      const mine = ownShort(22)
      return mine.length && R() < 0.45 ? pick(R, mine).replace(/。$/, '') : t(R, T_CHAT)
    },
    chatOther: (R) => (R() < 0.7 ? pick(R, CHAT_OTHER) : shortOf(pool.filler(R), 16)),
    query: (R) => t(R, T_QUERY),
    social: (R) => {
      const mine = ownShort(40)
      return mine.length && R() < 0.5 ? pick(R, mine) : t(R, T_SOCIAL)
    },
    noteTitle: (R) => t(R, T_NOTE_TITLE),
    noteItem: (R) => t(R, T_NOTE_ITEM),
    paperTitle: (R) => t(R, T_PAPER_TITLE),
    section: (R) => t(R, T_SECTION),
    quote: (R) => {
      const mine = ownShort(21)
      return mine.length && R() < 0.5 ? pick(R, mine) : t(R, T_QUOTE)
    },
    code: (R) => t(R, T_CODE),
    definition: (R) => definition || t(R, T_DEF),
    headlineOther: (R) => pick(R, HEADLINES),
    name: (R) => pick(R, NAMES)
  }
  return pool
}
