/**
 * 旋律节奏型（write_melody 用）：节奏（一串时值，循环使用）+ 音高（音名或调内级数）→ 音符。
 *
 * 为什么单独做一层：让模型直接写 [音名, 起点拍, 时长拍] 时，它要自己累加每个音的起点，
 * 最省事的写法就是「每个音一拍」—— 写出来全是等长的音阶走句，听着很平。
 * 这里节奏和音高分开写：「q. e q q」这样的节奏型一眼看得出有没有长短对比，同一个节奏型配不同的音就是乐句的动机；
 * 再加上模进（整段按调内级数往上 / 往下移），一个动机就能发展成一段旋律。
 *
 * 纯函数，Node 里也能跑自检。
 */
import { MIN_DUR, SCALES, chordPitchClasses, parsePitch, tidy, type ChordMark, type NoteDraft, type SongKey } from './song'

export type RhythmSlot = { beats: number; rest: boolean; token: string }

const DUR: Record<string, number> = { w: 4, h: 2, q: 1, e: 0.5, s: 0.25, t: 0.125 }

/**
 * "q. e q q | h q rq" → 时值序列。
 * 认 w h q e s t（全 / 二分 / 四分 / 八分 / 十六分 / 三十二分）、附点 . / ..、三连音后缀 3（e3 = 1/3 拍、q3 = 2/3 拍）、
 * 前缀 r 是休止（rq、re.）；也可以直接写拍数（1.5、0.5、r1）。| 只为好看。
 */
export function parseRhythm(text: unknown): { slots: RhythmSlot[]; errors: string[] } {
  const slots: RhythmSlot[] = []
  const errors: string[] = []
  const tokens = (Array.isArray(text) ? text.map(String).join(' ') : String(text ?? '')).split(/[\s|,，]+/).filter(Boolean)
  for (const token of tokens.slice(0, 2000)) {
    const m = /^([rR])?([whqestWHQEST])(\.{0,2})(3)?$/.exec(token)
    if (m) {
      const base = DUR[m[2].toLowerCase()]
      const dotted = m[3].length === 2 ? 1.75 : m[3].length === 1 ? 1.5 : 1
      slots.push({ beats: tidy(base * dotted * (m[4] ? 2 / 3 : 1)), rest: Boolean(m[1]), token })
      continue
    }
    const n = /^([rR])?(\d+(?:\.\d+)?|\d+\/\d+)$/.exec(token)
    if (n) {
      const [a, b] = n[2].split('/')
      const beats = b ? Number(a) / Number(b) : Number(a)
      if (beats > 0 && beats <= 16) {
        slots.push({ beats: tidy(beats), rest: Boolean(n[1]), token })
        continue
      }
    }
    if (errors.length < 6) errors.push(`认不出节奏「${token}」：写 w h q e s（附点加 .，三连音加 3，休止前面加 r，例如 q. e rq e3），或直接写拍数`)
  }
  return { slots, errors }
}

export type PitchToken = { kind: 'pitch'; pitch: number } | { kind: 'hold' } | { kind: 'rest' }

const DEGREE = /^([#b♯♭]?)([1-7])(['’^]*)([,，_]*)$/

/**
 * 音高序列（空格分开，| 只为好看）：
 * - 音名：C5、F#4、Bb3（字母大写；小写 b 开头加数字是「降几级」）；
 * - 调内级数：1–7 是曲子的调里的第几级（1 = 主音，在 octave 那个八度），' 高八度、, 低八度，前面加 # / b 升降半音（#4、b7）；
 * - ~ 把上一个音延长这一格的时值；0 或 r 这一格休止。
 */
export function parseMelodyPitches(input: unknown, key: SongKey | null, octave: number): { items: PitchToken[]; errors: string[] } {
  const items: PitchToken[] = []
  const errors: string[] = []
  const text = Array.isArray(input) ? input.map(String).join(' ') : String(input ?? '')
  const scaleKey = key ?? { tonic: 0, scale: 'major' as const }
  const steps = SCALES[scaleKey.scale].steps.length === 12 ? SCALES.major.steps : SCALES[scaleKey.scale].steps
  for (const token of text.split(/[\s|]+/).filter(Boolean).slice(0, 4000)) {
    if (token === '~' || token === '-') {
      items.push({ kind: 'hold' })
      continue
    }
    if (token === '0' || token === 'r' || token === 'R') {
      items.push({ kind: 'rest' })
      continue
    }
    // 先认级数：「b7」是降七级，不是 B7 这个音（音名请用大写字母写：B7、Bb4）
    const m = DEGREE.exec(token)
    const named = m ? null : parsePitch(token)
    if (named !== null && /[A-Ga-g]/.test(token)) {
      items.push({ kind: 'pitch', pitch: named })
      continue
    }
    if (m) {
      const degree = Number(m[2])
      if (degree > steps.length) {
        if (errors.length < 6) errors.push(`「${token}」：${SCALES[scaleKey.scale].label}只有 ${steps.length} 级，写 1–${steps.length}，或者直接写音名`)
        continue
      }
      const accidental = m[1] === '#' || m[1] === '♯' ? 1 : m[1] ? -1 : 0
      const pitch = 12 * (octave + 1) + scaleKey.tonic + steps[degree - 1] + accidental + 12 * m[3].length - 12 * m[4].length
      if (pitch < 0 || pitch > 127) {
        if (errors.length < 6) errors.push(`「${token}」超出音域`)
        continue
      }
      items.push({ kind: 'pitch', pitch })
      continue
    }
    if (errors.length < 6) errors.push(`认不出音高「${token}」：写音名（E5、F#4）或调内级数（1–7，' 高八度、, 低八度，#4 / b7 升降），~ 延长上一个音`)
  }
  return { items, errors }
}

/** 调里的所有音（MIDI 0..127，升序） */
function scalePitches(key: SongKey): number[] {
  const steps = SCALES[key.scale].steps
  const out: number[] = []
  for (let p = 0; p <= 127; p += 1) if (steps.includes((((p - key.tonic) % 12) + 12) % 12)) out.push(p)
  return out
}

/** 在调里移 k 级（模进用）：调内音沿音阶移；调外音先按下方最近的调内音移，再把半音差补回来 */
export function shiftInScale(pitch: number, k: number, key: SongKey | null): number {
  if (!k) return pitch
  const list = scalePitches(key ?? { tonic: 0, scale: 'major' })
  let idx = 0
  for (let i = 0; i < list.length; i += 1) if (list[i] <= pitch) idx = i
  const diff = pitch - list[idx]
  const target = list[Math.max(0, Math.min(list.length - 1, idx + k))]
  return Math.max(0, Math.min(127, target + diff))
}

export type MelodyOptions = {
  startBeat: number
  rhythm: RhythmSlot[]
  pitches: PitchToken[]
  key: SongKey | null
  barBeats: number
  vel: number
  /** 每个音实际响多长（1 = 连奏，0.5 = 断音） */
  legato: number
  /** 每一遍整体在调里移几级：[0] = 写一遍；[0, -1, -2] = 原样、低一级、低两级（模进） */
  passes: number[]
  /** 每一遍之间隔几拍（默认按一遍的长度取整到小节） */
  everyBeats?: number
}

/**
 * 节奏型 + 音高 → 音符。节奏循环使用直到音高用完（休止不占音高）；
 * 一遍写完后，节奏里紧接着的休止也算进这一遍（乐句末尾的换气）。
 */
export function melodyNotes(opts: MelodyOptions): { notes: NoteDraft[]; passBeats: number; endBeat: number; errors: string[] } {
  const errors: string[] = []
  const notes: NoteDraft[] = []
  const len = opts.rhythm.length
  if (!len || !opts.rhythm.some((slot) => !slot.rest)) return { notes, passBeats: 0, endBeat: opts.startBeat, errors: ['节奏里没有音（全是休止）'] }
  if (!opts.pitches.length) return { notes, passBeats: 0, endBeat: opts.startBeat, errors: ['notes 是空的'] }
  // 先按一遍排出「相对起点、时长、音高」
  const one: Array<{ at: number; dur: number; pitch: number }> = []
  let t = 0
  let slot = 0
  let used = 0
  let guard = 0
  while (used < opts.pitches.length && guard < 20000) {
    guard += 1
    const s = opts.rhythm[slot % len]
    slot += 1
    if (s.rest) {
      t += s.beats
      continue
    }
    const item = opts.pitches[used]
    used += 1
    if (item.kind === 'pitch') one.push({ at: t, dur: s.beats, pitch: item.pitch })
    else if (item.kind === 'hold' && one.length) one[one.length - 1].dur += s.beats
    t += s.beats
  }
  // 这一轮节奏里剩下的休止也算进去
  while (slot % len !== 0 && opts.rhythm[slot % len].rest) {
    t += opts.rhythm[slot % len].beats
    slot += 1
  }
  const passBeats = tidy(t)
  const every = opts.everyBeats && opts.everyBeats > 0 ? opts.everyBeats : Math.max(opts.barBeats, Math.ceil(passBeats / opts.barBeats - 1e-6) * opts.barBeats)
  const gate = Math.min(1, Math.max(0.3, opts.legato))
  opts.passes.forEach((shift, k) => {
    for (const n of one) {
      const pitch = shiftInScale(n.pitch, shift, opts.key)
      const dur = Math.max(MIN_DUR, n.dur - Math.min(n.dur * (1 - gate), 0.25))
      notes.push({ pitch, start: tidy(opts.startBeat + k * every + n.at), dur: tidy(dur), vel: Math.round(Math.min(127, Math.max(1, opts.vel))) })
    }
  })
  const endBeat = tidy(opts.startBeat + (opts.passes.length - 1) * every + passBeats)
  return { notes, passBeats, endBeat, errors }
}

/** 这个拍位上的和弦标记（没有返回 null） */
export function chordAt(marks: readonly ChordMark[], beat: number): ChordMark | null {
  let hit: ChordMark | null = null
  for (const m of marks) {
    if (m.start > beat + 1e-6) break
    if (beat < m.start + m.beats - 1e-6) hit = m
  }
  return hit
}

/**
 * 强拍对齐和弦音：落在强拍上（每小节第 1 拍；偶数拍的拍号再加中间那一拍）、至少半拍长的音，
 * 不是当时和弦里的音就挪到最近的和弦音（±2 半音以内，先往下找）。返回挪动后的音和挪了几个。
 */
export function fitStrongBeats(notes: NoteDraft[], marks: readonly ChordMark[], barBeats: number): { notes: NoteDraft[]; moved: number } {
  if (!marks.length) return { notes, moved: 0 }
  let moved = 0
  const out = notes.map((n) => {
    const inBar = ((n.start % barBeats) + barBeats) % barBeats
    const strong = inBar < 1e-3 || (barBeats % 2 === 0 && barBeats >= 4 && Math.abs(inBar - barBeats / 2) < 1e-3)
    if (!strong || n.dur < 0.5 - 1e-6) return n
    const mark = chordAt(marks, n.start)
    const pcs = mark ? chordPitchClasses(mark.symbol) : null
    if (!pcs || pcs.has(((n.pitch % 12) + 12) % 12)) return n
    for (const d of [-1, 1, -2, 2]) {
      const p = n.pitch + d
      if (p >= 0 && p <= 127 && pcs.has(((p % 12) + 12) % 12)) {
        moved += 1
        return { ...n, pitch: p }
      }
    }
    return n
  })
  return { notes: out, moved }
}
