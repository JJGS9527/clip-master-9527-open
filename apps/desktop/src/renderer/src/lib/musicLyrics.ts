/**
 * 歌词解析：给播放器左侧的滚动歌词用。
 *
 * 两种来源：
 * 1. 带 LRC 时间戳（`[01:23.45]`）→ 用真实时间，逐句精确对齐。
 * 2. 裸歌词（YuE2 的输入格式就是裸歌词 + `[Verse]` 这类段落标记）→ 没有任何
 *    时间信息，只能按总时长把句子均分。这是**估算**，界面上必须标出来，
 *    否则用户会以为是模型对不上拍。
 */

import { estimateLineTimes, estimateMissingLines, type GroupedLine } from '../../../shared/lyricAlign'

export type LyricLine = {
  /** 这句开始的时间（秒） */
  time: number
  text: string
  /** true = `[Verse]` / `[Chorus]` 这类段落标记，不是唱出来的词 */
  section: boolean
}

export type ParsedLyrics = {
  lines: LyricLine[]
  /** 时间是 LRC 时间戳给的（true），还是按时长均分估的（false） */
  timed: boolean
  /** 混合歌词中缺少可用时间、按相邻唱词估算的行数。 */
  estimated?: number
}

/** `[01:23.45]` / `[01:23]` —— 一行开头可以连着写多个 */
const LRC_TAG = /^\s*(?:\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]\s*)+/
const LRC_TAG_ALL = /\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g
/** 整行就是一对方括号 = 段落标记 */
const SECTION = /^\[[^\]]*\]$/

function isSection(text: string): boolean {
  return SECTION.test(text)
}

function parseLrc(raw: string[], durationSec: number): ParsedLyrics {
  const rows: GroupedLine[] = []
  for (const raw1 of raw) {
    if (!LRC_TAG.test(raw1)) {
      // 保留夹在时间戳之间的裸歌词，忽略 LRC 的作者、标题等文件头。
      if (!/^\[[a-z]+:.*\]$/i.test(raw1)) rows.push({ text: raw1, section: isSection(raw1) })
      continue
    }
    const text = raw1.replace(LRC_TAG_ALL, '').trim()
    // 一行可以挂多个时间戳（副歌重复），每个都要单独成一句
    for (const match of raw1.matchAll(LRC_TAG_ALL)) {
      const minutes = Number(match[1])
      const seconds = Number(match[2].replace(':', '.'))
      if (!Number.isFinite(minutes) || !Number.isFinite(seconds)) continue
      const time = minutes * 60 + seconds
      const invalid = durationSec > 0 && time >= durationSec
      if (invalid && !text) continue
      rows.push({ time: invalid ? undefined : time, text, section: isSection(text) })
    }
  }
  const estimated = rows.filter((line) => !line.section && line.time == null).length
  const timed = rows.some((line) => !line.section && line.time != null)
  const completed = rows.some((line) => line.time == null) ? estimateMissingLines(rows, durationSec) : rows
  const lines = completed.map((line) => ({ ...line, time: line.time ?? 0 })).sort((a, b) => a.time - b.time)
  return { lines, timed, ...(estimated ? { estimated } : {}) }
}

/**
 * 没有时间戳时按时长估算每句的起始时刻。
 *
 * 估算本体（音节权重 + 前奏预留）在 `shared/lyricAlign.ts` 里，和主进程切
 * 对齐窗口用的是**同一份**实现 —— 两边各写一份的话，窗口里装的行和界面显示
 * 的位置会慢慢错开，而那种错位极难察觉。
 *
 * 规则回顾：
 * 1. 唱词铺在 [前奏, 结尾] 区间里，第一句不从 0 秒就亮（否则前奏期间歌词已在跑）。
 * 2. 每句按音节数加权，不是平均分。
 * 3. 段落标记跟着**下一句**唱词同时出现，不单独占时间片。
 */
function spreadEstimated(raw: string[], durationSec: number): LyricLine[] {
  const lyrics = raw.join('\n')
  const times = estimateLineTimes(lyrics, durationSec)
  return raw.map((text, index) => ({
    text,
    section: isSection(text),
    time: times[index] ?? 0
  }))
}

export function parseLyrics(lyrics: string, durationSec: number): ParsedLyrics {
  const raw = lyrics
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  if (!raw.length) return { lines: [], timed: false }
  if (raw.some((line) => LRC_TAG.test(line))) return parseLrc(raw, durationSec)
  return { lines: spreadEstimated(raw, durationSec), timed: false }
}

/**
 * 当前该高亮第几句：时间 <= 当前进度的最后一句。
 *
 * 从后往前找而不是 filter：歌词最多几十行，但这个函数每次 timeupdate 都会调，
 * 倒着找命中即返回，通常一两步就出来。
 * 返回 -1 表示还没到第一句（前奏）。
 */
export function activeLyricIndex(lines: LyricLine[], currentTime: number): number {
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    if (lines[index].time <= currentTime) {
      // 段落标记和它后面那句同时间，高亮要落在唱词上
      if (lines[index].section && index + 1 < lines.length && lines[index + 1].time <= currentTime) {
        return index + 1
      }
      return index
    }
  }
  return -1
}

/** 秒 → `mm:ss`。列表和播放器共用，时长显示格式必须一致 */
export function formatClock(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '00:00'
  const total = Math.round(sec)
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

/**
 * 取「当前这句」和「下一句」的文本，跳过 `[Verse]` 这类段落标记。
 *
 * 给黑胶模式下方那两行用：那里只有两行地方，把「[Chorus]」当成大字显示没有意义。
 *
 * `active` 是 activeLyricIndex 的返回值，可能是 -1（前奏期间）、
 * 也可能正落在段落标记上，两种情况都要折到最近的唱词上。
 */
export function nowAndNextLyric(
  lines: Array<{ text: string; section: boolean }>,
  active: number
): { now: string; next: string } {
  const singable: number[] = []
  for (let index = 0; index < lines.length; index += 1) {
    if (!lines[index].section) singable.push(index)
  }
  if (!singable.length) return { now: '', next: '' }
  // 前奏期间当前句留空，但把第一句先预告出来，下方不至于是空白
  if (active < 0) return { now: '', next: lines[singable[0]].text }
  let order = singable.findIndex((index) => index >= active)
  // active 超过了最后一句唱词（落在结尾的段落标记上）→ 停在最后一句
  if (order < 0) order = singable.length - 1
  // 落在段落标记上时 findIndex 会指到它**后面**那句，往回退一格才是「已唱过的当前句」
  if (singable[order] > active && order > 0) order -= 1
  return {
    now: lines[singable[order]].text,
    next: order + 1 < singable.length ? lines[singable[order + 1]].text : ''
  }
}
