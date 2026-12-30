/**
 * 多段展示效果的共用时间表。
 *
 * 这些效果（抽卡、资料叠加、卡片缩放、点击放大、滑入卡片…）都是同一套结构：
 *   [可选：整组入场] → 第 1 段（入场 → 展示 → 出场）→ 第 2 段 → … → [收尾]
 * 这里把「什么时候、展示多久、什么时候落回去」算成一张时间表，所有效果共用，
 * 于是**参数名、卡点跟随、逐段时长、收尾行为在全部效果里完全一致**。
 *
 * 约定的参数名（每个效果都带这几个）：
 *   timingMode  时间来源：fixed（固定时长）/ beats（跟随音频卡点）
 *   audioTrackId 卡点音频轨（配合 timingMode=beats）
 *   holdList    逐段展示时长（秒，用 | 分隔；留空用统一值）
 *   afterMode   全部展示完后：keep（保留）/ clear（淡出，只剩主画面）
 * 入场 / 展示 / 出场三个秒数的参数名由调用方给出（不同效果历史上叫法不同）。
 */
import { boolParam, numParam, strParam, type MotionValues } from './motionParams'

export type SplitScheduleKeys = {
  /** 单段入场用时（如 pullSec / outSec） */
  entry?: string
  /** 统一展示时长（如 holdSec） */
  hold?: string
  /** 单段出场用时（如 dropSec / slideSec） */
  exit?: string
  /** 逐段展示时长列表（默认 holdList） */
  perSegment?: string
  /** 逐段入场的错开（如 inStagger） */
  stagger?: string
}

export type SplitSchedule = {
  /** 段数 */
  count: number
  /** 每段的开始时间（秒，相对效果片段） */
  starts: number[]
  /** 当前是第几段 */
  index: number
  /** 当前段的开始时间 */
  start: number
  /** 当前段已经过去的时间 */
  local: number
  /** 当前段入场进度 0~1 */
  enterT: number
  /** 当前段出场进度 0~1 */
  exitT: number
  /** 0 = 还在未展示位，1 = 完全展示（enterT - exitT） */
  k: number
  /** 整组入场进度（entryOnce 时有效；否则等于 enterT） */
  groupT: number
  /** 单张入场用时（已按片段时长压缩过） */
  entrySpan: number
  /** 逐张入场的错开（已压缩） */
  staggerSec: number
  /** 是否已经全部走完 */
  done: boolean
  /** 收尾淡出用的整体不透明度（afterMode=clear 时最后 0.35s 淡出） */
  contentAlpha: number
}

const beatsOf = (values: MotionValues): number[] => {
  const raw = (values as Record<string, unknown>).beats
  return (Array.isArray(raw) ? (raw as number[]) : [])
    .filter((beat) => Number.isFinite(beat) && beat >= 0)
    .sort((a, b) => a - b)
}

export function resolveSplitSchedule(options: {
  values: MotionValues
  count: number
  time: number
  duration: number
  keys?: SplitScheduleKeys
  /** true = 入场只做一次（整组一起进），段的时间从入场结束后开始 */
  entryOnce?: boolean
  /** 超出片段时长时是否自动压缩（跟随卡点时不压缩） */
  fit?: boolean
}): SplitSchedule {
  const values = options.values
  const count = Math.max(1, options.count)
  const el = Math.max(0, options.time)
  const dur = Math.max(0.001, options.duration)
  const keys = options.keys ?? {}

  const entryKey = keys.entry ?? 'pullSec'
  const holdKey = keys.hold ?? 'holdSec'
  const exitKey = keys.exit ?? 'dropSec'
  const listKey = keys.perSegment ?? 'holdList'
  const staggerKey = keys.stagger

  let entrySec = Math.max(0.02, numParam(values, entryKey, 0.55))
  let exitSec = Math.max(0.05, numParam(values, exitKey, 0.4))
  const holdDefault = Math.max(0.05, numParam(values, holdKey, 1.2))
  const staggerSec = staggerKey ? Math.max(0, numParam(values, staggerKey, 0)) : 0

  /** 每段展示时长：holdList 一行一条（秒），没写的用统一值 */
  const holdList = strParam(values, listKey, '')
    .split(/[|\n,]/)
    .map((text) => Number(text.trim()))
  const holdOf = (index: number): number => {
    const value = holdList[index]
    return Number.isFinite(value) && value > 0 ? value : holdDefault
  }

  const timingMode = strParam(values, 'timingMode', 'fixed')
  const beats = beatsOf(values)
  const clearTail = strParam(values, 'afterMode', 'keep') === 'clear'

  // 超出片段时长时整体压缩（跟随卡点时不能压，否则会错开拍点）
  let timeScale = 1
  if (timingMode !== 'beats' && options.fit !== false && boolParam(values, 'fitDuration', true)) {
    const needed =
      entrySec * (options.entryOnce ? 1 : count) +
      staggerSec * Math.max(0, count - 1) +
      count * exitSec + (clearTail ? 0.35 : 0) +
      Array.from({ length: count }, (_unused, index) => holdOf(index)).reduce((sum, value) => sum + value, 0)
    if (needed > dur) timeScale = (dur * 0.98) / needed
  }
  entrySec *= timeScale
  exitSec *= timeScale

  // For a stack, the entrance already happened before the first hold.
  // Never charge the same entrance again for each subsequent card.
  const groupEntry = options.entryOnce ? entrySec + staggerSec * timeScale * Math.max(0, count - 1) : 0
  const segmentEntry = options.entryOnce ? 0 : entrySec
  const starts: number[] = []
  let cursor = groupEntry
  /**
   * 跟随卡点：每一段从「上一段走完之后的下一个拍点」开始。
   * 原来按段号取第 i 个拍点（max(上一段走完, beats[i])）：拍点密一点，前几个拍点都早于上一段走完，
   * 于是每段都紧接着上一段开始、一个拍点都没对上 —— 选「跟随音频卡点」和「固定时长」画出来一模一样。
   */
  let beatAt = 0
  for (let i = 0; i < count; i += 1) {
    if (timingMode === 'beats' && beats.length > 0) {
      while (beatAt < beats.length && (beats[beatAt] as number) < cursor - 1e-6) beatAt += 1
      const start = beatAt < beats.length ? (beats[beatAt] as number) : cursor
      beatAt += 1
      starts.push(start)
      cursor = start + segmentEntry + holdOf(i) * timeScale + exitSec
    } else {
      starts.push(cursor)
      cursor += segmentEntry + holdOf(i) * timeScale + exitSec
    }
  }

  let index = 0
  for (let i = 0; i < count; i += 1) if (el >= (starts[i] as number)) index = i
  const start = starts[index] ?? 0
  const hold = holdOf(index) * timeScale
  const nextStart = index + 1 < count ? starts[index + 1] ?? Infinity : Infinity
  // 出场必须在下一段开始前结束，否则衔接会跳
  const exitEff = Math.max(Number.EPSILON, Math.min(exitSec, nextStart - (start + segmentEntry + hold)))
  const local = Math.max(0, el - start)
  const enterT = options.entryOnce ? 1 : ease('easeOut', Math.min(1, local / entrySec))
  const exitT = local <= segmentEntry + hold ? 0 : ease('easeIn', Math.min(1, (local - segmentEntry - hold) / exitEff))
  const k = Math.max(0, Math.min(1, enterT - exitT))

  const groupT = options.entryOnce
    ? ease('easeOut', Math.min(1, el / Math.max(0.02, groupEntry)))
    : enterT

  const tailStart = (starts[count - 1] as number) + segmentEntry + holdOf(count - 1) * timeScale + exitSec
  const done = el >= tailStart
  const contentAlpha = clearTail ? 1 - Math.min(1, Math.max(0, (el - tailStart) / (0.35 * timeScale))) : 1

  return {
    count,
    starts,
    index,
    start,
    local,
    enterT,
    exitT,
    k,
    groupT,
    entrySpan: entrySec,
    staggerSec: staggerSec * timeScale,
    done,
    contentAlpha
  }
}

/**
 * 单次入场-展示-出场的效果（卡片缩放、点击放大、滑入卡片、条格滑入、对角滑入…）用它做**卡点对齐**：
 * - timingMode = fixed：原样返回（进度就是整段片段的进度）
 * - timingMode = beats：把整段动画压进「播放头所在的那两个拍点之间」，
 *   于是动画正好卡在这两拍之间完成（入场用时按秒算时也按这个窗口换算）
 */
export function resolvePhaseWindow(options: {
  values: MotionValues
  time: number
  duration: number
  /** fixed 模式下直接用的进度（一般是 progress） */
  fallbackT: number
}): { t: number; span: number; start: number; end: number; local: number; beats: number } {
  const el = Math.max(0, options.time)
  const dur = Math.max(0.05, options.duration)
  const fixed = {
    t: Math.max(0, Math.min(1, options.fallbackT)),
    span: dur,
    start: 0,
    end: dur,
    local: el,
    beats: 0
  }
  if (strParam(options.values, 'timingMode', 'fixed') !== 'beats') return fixed
  const beats = beatsOf(options.values)
  if (beats.length === 0) return fixed
  let index = 0
  for (let i = 0; i < beats.length; i += 1) {
    const start = beats[i] as number
    const end = (beats[i + 1] ?? dur) as number
    if (el >= start && el < end) {
      index = i
      break
    }
    index = i
  }
  const start = beats[index] as number
  const end = Math.max(start + 0.05, (beats[index + 1] ?? dur) as number)
  const span = end - start
  return {
    t: Math.max(0, Math.min(1, (el - start) / span)),
    span,
    start,
    end,
    local: Math.max(0, el - start),
    beats: index + 1
  }
}

/** 共用的四个时间参数（各效果都加这一组，参数名和标签保持一致） */
export function splitScheduleParamKeys(): {
  timingMode: string
  audioTrackId: string
  holdList: string
  afterMode: string
} {
  return { timingMode: 'timingMode', audioTrackId: 'audioTrackId', holdList: 'holdList', afterMode: 'afterMode' }
}

function ease(kind: 'easeIn' | 'easeOut', t: number): number {
  const p = Math.max(0, Math.min(1, t))
  return kind === 'easeIn' ? p * p : 1 - (1 - p) * (1 - p)
}
