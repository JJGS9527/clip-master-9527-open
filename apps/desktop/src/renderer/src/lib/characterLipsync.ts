/**
 * 3D合成的水果角色按口播对口型：把嘴型烘焙成角色的「张嘴」「嘴宽」两条关键帧（片段内帧号），预览、导出都照着画。
 *
 * 依据和手绘动画对口型（animLipsync.ts）同一套：时间线上的字级时间戳（ASR 转写，一个字 = 一个音节）+ 那段声音的音量包络。
 * - 声音从哪来：有转写的优先（先找 3D合成里面放着的口播，再找这个 3D合成片段在外面那条时间线上同一时段的口播）；
 *   都没有转写就只按音量开合（外面时间线的口播优先：3D合成里面的层常常是带环境声的空镜）
 * - 有转写：一个字一张一合 —— 字头开始张、三成处张到最大（大小跟着这个字的音量）、字和字之间停顿就闭上；
 *   嘴型按字挑（啊口大、诶口宽、哦口圆、乌口小），嘴宽跟着变
 * - 只有音量：每两帧一个关键帧，按响度开合，嘴宽不动
 * 关键帧按片段内帧号记：片段在时间线上挪了位置、口播改了，要重新生成一次
 */
import { compoundHostClips, type Project, type Scene3dKey } from '@kb/project-schema'
import { heuristicViseme, timelineEnvelope, timelineSyllables, type Syllable, type Viseme } from './animLipsync'

/** 每种嘴型张多大、多宽（1 = 「张嘴」100% / 「嘴宽」100%） */
const SHAPES: Record<Viseme, { open: number; width: number }> = {
  A: { open: 0.9, width: 1.05 },
  E: { open: 0.5, width: 1.25 },
  O: { open: 0.68, width: 0.74 },
  U: { open: 0.38, width: 0.6 },
  talk: { open: 0.6, width: 1 },
  M: { open: 0, width: 0.95 },
  rest: { open: 0, width: 1 }
}

/** 音量包络每秒几个点 */
const RATE = 100
/** 字和字之间停顿多久算断开（闭嘴）、多久算歇口气（嘴宽回到 100%） */
const BREAK_SEC = 0.08
const REST_SEC = 0.35

export type MouthKeys = { open: Scene3dKey[]; width: Scene3dKey[] }

export type MouthPlan = MouthKeys & {
  /** transcript = 按转写一个字一张一合；volume = 只按音量 */
  mode: 'transcript' | 'volume'
  /** 用了哪里的声音：inside = 3D合成里面的层，host = 片段在外面时间线上的同一时段 */
  where: 'inside' | 'host'
  syllables: number
}

/** 包络里 [a, b) 秒的最大值（t0 = 包络第一个点的时间） */
function peakOf(env: Float32Array, t0: number, a: number, b: number): number {
  const from = Math.max(0, Math.floor((a - t0) * RATE))
  const to = Math.min(env.length, Math.max(from + 1, Math.ceil((b - t0) * RATE)))
  let m = 0
  for (let i = from; i < to; i += 1) m = Math.max(m, env[i] ?? 0)
  return m
}

/** 非零值的第 90 百分位当「最响」：几个特别响的字不会把其余的都压小 */
function loudRef(values: ArrayLike<number>): number {
  const sorted = Array.from(values)
    .filter((v) => v > 0)
    .sort((a, b) => a - b)
  if (!sorted.length) return 0
  return sorted[Math.floor(sorted.length * 0.9)] || sorted[sorted.length - 1] || 0
}

const round1 = (value: number): number => Math.round(value * 10) / 10

/** 按帧排好；连着三个一样的值去掉中间那个（停着不动的地方不用一帧帧记） */
function toKeys(map: Map<number, number>): Scene3dKey[] {
  const sorted = [...map.entries()].filter(([frame]) => frame >= 0).sort((a, b) => a[0] - b[0])
  const keys: Scene3dKey[] = []
  sorted.forEach(([frame, value], i) => {
    const prev = sorted[i - 1]
    const next = sorted[i + 1]
    if (prev && next && prev[1] === value && next[1] === value) return
    keys.push({ frame, value })
  })
  return keys
}

/**
 * 有转写：一个字一张一合。toFrame = 时间线秒 → 片段内帧号（四舍五入）。
 * pick = 按字和音量挑嘴型（默认和手绘动画对口型同一套）
 */
export function mouthFromSyllables(
  syllables: Syllable[],
  env: Float32Array,
  t0: number,
  toFrame: (sec: number) => number,
  pick: (text: string, loud: number) => Viseme = heuristicViseme
): MouthKeys {
  const levels = syllables.map((s) => peakOf(env, t0, s.start, s.end))
  const ref = loudRef(levels)
  const open = new Map<number, number>()
  const width = new Map<number, number>()
  let prevAmount = 0
  let lastPeak = -Infinity
  syllables.forEach((s, i) => {
    const loud = ref > 0 ? Math.min(1, (levels[i] ?? 0) / ref) : 0.6
    const shape = SHAPES[pick(s.text, loud)]
    // 字头不能早于上一个字张到最大的那一帧（很短的字挤在一起时，别把上一个字的口型盖掉）
    const a = Math.max(toFrame(s.start), lastPeak + 1)
    const b = Math.max(a + 2, toFrame(s.end))
    const peak = a + Math.min(4, Math.max(1, Math.round((b - a) * 0.35)))
    // 很轻的字（音量不到两成）嘴张得小一点
    const amount = 100 * shape.open * (0.5 + 0.5 * loud) * (loud < 0.2 ? 0.7 : 1)
    const prev = syllables[i - 1]
    const joined = prev !== undefined && s.start - prev.end < BREAK_SEC
    // 字头：紧接着上一个字的稍微收一下（看得出是两个字）；前面有停顿的从闭着开始张
    open.set(a, joined ? round1(Math.min(prevAmount, amount) * 0.35) : 0)
    open.set(peak, round1(amount))
    width.set(peak, round1(100 * shape.width))
    // 拖长的字：张着停一会儿再收
    if (b - peak > 5) open.set(b - 2, round1(amount * 0.8))
    const next = syllables[i + 1]
    const gap = next ? next.start - s.end : Infinity
    if (gap >= BREAK_SEC) {
      open.set(b, 0)
      if (gap >= REST_SEC) width.set(b, 100)
    }
    prevAmount = amount
    lastPeak = peak
  })
  return { open: toKeys(open), width: toKeys(width) }
}

/** 只有音量：片段内 [lo, hi) 帧每两帧一个关键帧，按响度开合。toSec = 片段内帧号 → 时间线秒 */
export function mouthFromVolume(env: Float32Array, t0: number, lo: number, hi: number, toSec: (frame: number) => number): Scene3dKey[] {
  const raw: number[] = []
  for (let f = lo; f < hi; f += 1) raw.push(peakOf(env, t0, toSec(f), toSec(f + 1)))
  const ref = loudRef(raw)
  if (!(ref > 0)) return [{ frame: lo, value: 0 }]
  const level = raw.map((v) => Math.min(1, Math.max(0, (v / ref - 0.12) / 0.78)))
  // 前后各看一帧抹平一点（单帧的爆音不会让嘴猛地一张）
  const smooth = level.map((v, i) => 0.25 * (level[i - 1] ?? v) + 0.5 * v + 0.25 * (level[i + 1] ?? v))
  const map = new Map<number, number>()
  smooth.forEach((v, i) => {
    if (i % 2 === 0 || i === smooth.length - 1) map.set(lo + i, round1(80 * Math.pow(v, 0.8)))
  })
  return toKeys(map)
}

type Source = {
  where: MouthPlan['where']
  /** 按这条时间线读转写和声音（timelineSyllables / timelineEnvelope 读的是工程的当前时间线） */
  view: Project
  /** 片段内帧号 + shift = 这条时间线上的帧号 */
  shift: number
  /** 片段内能对上的那一段帧 [lo, hi) */
  lo: number
  hi: number
}

/**
 * 给子时间线 childId（3D合成）里的角色排嘴型。length = 3D合成的长度（帧）；hostClipId = 正在编辑的那个宿主片段
 * （同一个 3D合成用在几处时按它算外面的时间；没给用第一个）
 */
export async function planCharacterMouth(
  project: Project,
  childId: string,
  hostClipId: string | null,
  length: number
): Promise<{ ok: true; plan: MouthPlan } | { ok: false; message: string }> {
  const fps = Math.max(1, project.fps)
  const sources: Source[] = [{ where: 'inside', view: { ...project, activeTimelineId: childId }, shift: 0, lo: 0, hi: Math.max(1, length) }]
  const hosts = compoundHostClips(project, childId)
  const host = hosts.find((item) => item.clip.id === hostClipId) ?? hosts[0]
  if (host) {
    const lo = Math.max(0, host.clip.inFrame)
    const hi = Math.min(Math.max(1, length), host.clip.outFrame)
    if (hi > lo) {
      sources.push({ where: 'host', view: { ...project, activeTimelineId: host.timelineId }, shift: host.clip.startFrame - host.clip.inFrame, lo, hi })
    }
  }
  const heard: Array<{ source: Source; env: Float32Array; t0: number }> = []
  for (const source of sources) {
    const t0 = (source.lo + source.shift) / fps
    const t1 = (source.hi + source.shift) / fps
    const syllables = timelineSyllables(source.view, t0, t1)
    const env = await timelineEnvelope(source.view, t0, t1, RATE)
    if (syllables.length) {
      const toFrame = (sec: number): number => Math.round(sec * fps) - source.shift
      const keys = mouthFromSyllables(syllables, env, t0, toFrame)
      return { ok: true, plan: { ...keys, mode: 'transcript', where: source.where, syllables: syllables.length } }
    }
    if (loudRef(env) > 0.01) heard.push({ source, env, t0 })
  }
  // 都没有转写：按音量（外面时间线的口播优先）
  const pick = heard.find((item) => item.source.where === 'host') ?? heard[0]
  if (pick) {
    const { source, env, t0 } = pick
    const open = mouthFromVolume(env, t0, source.lo, source.hi, (frame) => (frame + source.shift) / fps)
    return { ok: true, plan: { open, width: [], mode: 'volume', where: source.where, syllables: 0 } }
  }
  return {
    ok: false,
    message: host
      ? '这个 3D合成里面、外面时间线上同一时段都没有听到口播：先把口播放进来（或者把 3D合成片段挪到口播那一段上面）'
      : '这个 3D合成里面没有口播，也还没放到时间线上：先把它放到口播那一段上面'
  }
}
