/**
 * 钢琴卷帘的曲子模型：纯数据 + 纯函数（不碰 DOM / WebAudio，Node 里也能跑自检）。
 *
 * 时间一律用「拍」（四分音符 = 1 拍），和 MIDI 的 tick / PPQ 同一个思路：
 * 改速度不用动任何音符，导出音频时再按 BPM 换成秒；一小节有几拍由拍号决定（4/4 = 4 拍，6/8 = 3 拍）。
 * 音高用 MIDI 键号（C4 = 60），力度 1..127。
 *
 * 这里也放编曲用的乐理小工具（和弦符号解析、和弦织体、鼓的步进谱、调式），
 * 钢琴卷帘界面和 AI 编曲工具共用同一份，两边写出来的音符不会各有各的规矩。
 */
import { Rng, hashString } from '../sfx/rng'
import { presetKey } from './presetKey'

// ── 数据结构 ────────────────────────────────────────────────────────────

export type RollNote = { id: string; pitch: number; start: number; dur: number; vel: number }
/** 还没分配 id 的音符（工具、织体生成器产出的） */
export type NoteDraft = Omit<RollNote, 'id'>

export type RollTrack = {
  id: string
  name: string
  /** 音色：presetKey（「库 id|bank:program」），见 presetKey.ts */
  instrument: string
  /** 鼓轨：键位按 GM 打击乐解释，导出 MIDI 走第 10 通道 */
  drums: boolean
  /** 线性音量，1 = 原样 */
  volume: number
  /** -1（左）..1（右） */
  pan: number
  /** 混响发送 0..1（叠在音色库自己的混响量上） */
  reverb: number
  mute: boolean
  solo: boolean
  color: string
  notes: RollNote[]
}

export type ScaleId = 'major' | 'minor' | 'dorian' | 'mixolydian' | 'harmonicMinor' | 'pentatonic' | 'minorPentatonic' | 'blues' | 'chromatic'
export type SongKey = { tonic: number; scale: ScaleId }

/** 和弦名标记：从第几拍起、持续几拍、和弦名（write_chords 写和声时记下来） */
export type ChordMark = { start: number; beats: number; symbol: string }

export type RollSong = {
  id: string
  title: string
  bpm: number
  /** [每小节几拍, 以几分音符为一拍] */
  timeSig: [number, number]
  /** 调（卷帘里高亮调内音、AI 写旋律用）。null = 不指定 */
  key: SongKey | null
  /** 曲长（小节）。音符写到更后面时按音符算 */
  bars: number
  /** 循环区（拍） */
  loop: { on: boolean; start: number; end: number }
  tracks: RollTrack[]
  /**
   * 和弦进行（write_chords 记下的和弦名，按起点排好）。AI 写旋律时对齐和弦音、检查调外音时用：
   * 和弦里有的音不算调外音（副属和弦、借用和弦的音都是有意写的）。旧存档没有这一项。
   */
  chords?: ChordMark[]
  createdAt: string
  updatedAt: string
}

export const MAX_TRACKS = 32
export const MAX_NOTES_PER_TRACK = 20000
export const MIN_DUR = 1 / 64
export const MAX_BARS = 512

/** 内置音色库（builtinBank.ts）里的几个常用音色 */
export const BUILTIN = 'builtin'
export const DEFAULT_INSTRUMENT = presetKey(BUILTIN, 0, 0)
export const DRUM_INSTRUMENT = presetKey(BUILTIN, 128, 0)

export const TRACK_COLORS = ['#38bdf8', '#f472b6', '#a3e635', '#fbbf24', '#c084fc', '#fb7185', '#34d399', '#f97316', '#60a5fa', '#e879f9', '#facc15', '#2dd4bf']

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))
const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : fallback)
/** 拍值统一到百万分之一拍：吸附出来的 1/3 拍之类不会在反复编辑里越漂越远 */
export const tidy = (beats: number): number => Math.round(beats * 1e6) / 1e6

let idSeq = 0
const idSalt = Math.random().toString(36).slice(2, 6)
export function newId(prefix: string): string {
  idSeq += 1
  return `${prefix}${idSalt}${idSeq.toString(36)}`
}

// ── 音名 ────────────────────────────────────────────────────────────────

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const LETTER_PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }

export function pitchName(pitch: number): string {
  const p = Math.round(pitch)
  return `${NOTE_NAMES[((p % 12) + 12) % 12]}${Math.floor(p / 12) - 1}`
}

/** 音名的音级（0..11）：C、C#、Db、F♯、Bb… 大小写都认 */
export function pitchClassOf(text: string): number | null {
  const m = /^\s*([A-Ga-g])\s*([#♯b♭]*)\s*$/.exec(text)
  if (!m) return null
  let pc = LETTER_PC[m[1].toUpperCase()]
  for (const ch of m[2]) pc += ch === '#' || ch === '♯' ? 1 : -1
  return ((pc % 12) + 12) % 12
}

/** "C4" / "F#3" / "Bb2" / 60 / "60" → MIDI 键号；认不出或越界返回 null */
export function parsePitch(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 && value <= 127 ? Math.round(value) : null
  if (typeof value !== 'string') return null
  const text = value.trim()
  if (/^\d{1,3}$/.test(text)) return parsePitch(Number(text))
  const m = /^([A-Ga-g])([#♯b♭]*)(-?\d)$/.exec(text.replace(/\s+/g, ''))
  if (!m) return null
  const pc = pitchClassOf(m[1] + m[2])
  if (pc === null) return null
  // 用字母本身的八度（B#3 = C4，Cb4 = B3，和科学音高记号一致）
  let accidental = 0
  for (const ch of m[2]) accidental += ch === '#' || ch === '♯' ? 1 : -1
  const pitch = (Number(m[3]) + 1) * 12 + LETTER_PC[m[1].toUpperCase()] + accidental
  return pitch >= 0 && pitch <= 127 ? pitch : null
}

// ── 调式 ────────────────────────────────────────────────────────────────

export const SCALES: Record<ScaleId, { label: string; steps: number[] }> = {
  major: { label: '大调', steps: [0, 2, 4, 5, 7, 9, 11] },
  minor: { label: '小调', steps: [0, 2, 3, 5, 7, 8, 10] },
  dorian: { label: '多利亚', steps: [0, 2, 3, 5, 7, 9, 10] },
  mixolydian: { label: '混合利底亚', steps: [0, 2, 4, 5, 7, 9, 10] },
  harmonicMinor: { label: '和声小调', steps: [0, 2, 3, 5, 7, 8, 11] },
  pentatonic: { label: '五声（宫调）', steps: [0, 2, 4, 7, 9] },
  minorPentatonic: { label: '小调五声（羽调）', steps: [0, 3, 5, 7, 10] },
  blues: { label: '布鲁斯', steps: [0, 3, 5, 6, 7, 10] },
  chromatic: { label: '半音阶', steps: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] }
}

const SCALE_WORDS: Array<[RegExp, ScaleId]> = [
  [/harmonic\s*minor|和声小调/i, 'harmonicMinor'],
  [/minor\s*penta|小调五声|羽调/i, 'minorPentatonic'],
  [/penta|五声|宫调/i, 'pentatonic'],
  [/dorian|多利亚/i, 'dorian'],
  [/mixo|混合利底亚/i, 'mixolydian'],
  [/blues|布鲁斯/i, 'blues'],
  [/chromatic|半音/i, 'chromatic'],
  [/minor|小调|\bmin\b/i, 'minor'],
  [/major|大调|\bmaj\b/i, 'major']
]

/** "A minor" / "Am" / "C major" / "C" / "F# dorian" / "A 小调" / "D 五声" → 调；null 或 "none" → null */
export function parseKey(value: unknown): SongKey | null | undefined {
  if (value === null) return null
  if (typeof value === 'object' && value) {
    const k = value as Partial<SongKey>
    if (typeof k.tonic === 'number' && k.scale && k.scale in SCALES) return { tonic: ((Math.round(k.tonic) % 12) + 12) % 12, scale: k.scale }
    return undefined
  }
  if (typeof value !== 'string') return undefined
  const text = value.trim()
  if (!text || /^(none|null|无|不指定)$/i.test(text)) return null
  const m = /^([A-Ga-g][#♯b♭]?)(.*)$/.exec(text)
  if (!m) return undefined
  const tonic = pitchClassOf(m[1])
  if (tonic === null) return undefined
  const rest = m[2].trim()
  let scale: ScaleId = 'major'
  if (rest === 'm' || rest === '-') scale = 'minor'
  else {
    const hit = SCALE_WORDS.find(([re]) => re.test(rest))
    if (hit) scale = hit[1]
    else if (rest) return undefined
  }
  return { tonic, scale }
}

export function keyLabel(key: SongKey | null): string {
  if (!key) return '未指定调'
  return `${NOTE_NAMES[key.tonic]} ${SCALES[key.scale].label}`
}

export function inScale(key: SongKey | null, pitch: number): boolean {
  if (!key) return true
  return SCALES[key.scale].steps.includes((((pitch - key.tonic) % 12) + 12) % 12)
}

/** 调外音挪到最近的调内音（等距时往下） */
export function fitToScale(key: SongKey, pitch: number): number {
  if (inScale(key, pitch)) return pitch
  for (let d = 1; d <= 6; d += 1) {
    if (pitch - d >= 0 && inScale(key, pitch - d)) return pitch - d
    if (pitch + d <= 127 && inScale(key, pitch + d)) return pitch + d
  }
  return pitch
}

// ── 时间 ────────────────────────────────────────────────────────────────

export function beatsPerBar(song: Pick<RollSong, 'timeSig'>): number {
  return (song.timeSig[0] * 4) / song.timeSig[1]
}

export function secPerBeat(song: Pick<RollSong, 'bpm'>): number {
  return 60 / song.bpm
}

/** 最后一个音结束在第几拍 */
export function songEndBeats(song: Pick<RollSong, 'tracks'>): number {
  let end = 0
  for (const track of song.tracks) for (const n of track.notes) end = Math.max(end, n.start + n.dur)
  return end
}

/** 曲长（小节）：设定值和音符实际写到哪，取大的 */
export function songBars(song: RollSong): number {
  const bpb = beatsPerBar(song)
  // start 和 dur 各自保留六位小数，三连音尾部相加可能比整小节多百万分之一拍。
  return Math.max(1, song.bars, Math.ceil((songEndBeats(song) - 1.01e-6) / bpb))
}

export function songBeats(song: RollSong): number {
  return songBars(song) * beatsPerBar(song)
}

export type SnapId = 'bar' | '1/2' | '1/4' | '1/8' | '1/16' | '1/32' | '1/4t' | '1/8t' | '1/16t' | 'off'

export const SNAPS: ReadonlyArray<{ id: SnapId; label: string }> = [
  { id: 'bar', label: '1 小节' },
  { id: '1/2', label: '1/2' },
  { id: '1/4', label: '1/4' },
  { id: '1/8', label: '1/8' },
  { id: '1/16', label: '1/16' },
  { id: '1/32', label: '1/32' },
  { id: '1/4t', label: '1/4 三连' },
  { id: '1/8t', label: '1/8 三连' },
  { id: '1/16t', label: '1/16 三连' },
  { id: 'off', label: '不吸附' }
]

/** 吸附格子的长度（拍）；0 = 不吸附 */
export function snapBeats(id: SnapId, song: Pick<RollSong, 'timeSig'>): number {
  if (id === 'off') return 0
  if (id === 'bar') return beatsPerBar(song)
  return gridFromText(id) ?? 0.25
}

/** "1/16" → 0.25 拍、"1/8t" → 1/3 拍、"1/4" → 1 拍；也认直接给的拍数 */
export function gridFromText(value: unknown): number | null {
  if (typeof value === 'number') return value > 0 && value <= 64 ? value : null
  if (typeof value !== 'string') return null
  const m = /^\s*(\d+)\s*\/\s*(\d+)\s*(t|T|三连)?\s*$/.exec(value)
  if (!m) return Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : null
  const beats = (4 * Number(m[1])) / Number(m[2])
  if (!Number.isFinite(beats) || beats <= 0) return null
  return m[3] ? (beats * 2) / 3 : beats
}

export function snapTo(beat: number, grid: number): number {
  return grid > 0 ? tidy(Math.round(beat / grid) * grid) : tidy(beat)
}

export function snapFloor(beat: number, grid: number): number {
  return grid > 0 ? tidy(Math.floor(beat / grid + 1e-9) * grid) : tidy(beat)
}

// ── 创建 / 校验 ─────────────────────────────────────────────────────────

export function normalizeNote(raw: Partial<RollNote> | NoteDraft): RollNote | null {
  if (!raw || typeof raw !== 'object') return null
  const pitch = Math.round(num(raw.pitch, -1))
  if (pitch < 0 || pitch > 127) return null
  const start = num(raw.start, Number.NaN)
  const dur = num(raw.dur, Number.NaN)
  if (!Number.isFinite(start) || !Number.isFinite(dur)) return null
  return {
    id: typeof (raw as RollNote).id === 'string' && (raw as RollNote).id ? (raw as RollNote).id : newId('n'),
    pitch,
    start: tidy(Math.max(0, start)),
    dur: tidy(clamp(dur, MIN_DUR, 256)),
    vel: Math.round(clamp(num(raw.vel, 96), 1, 127))
  }
}

export function sortNotes(notes: RollNote[]): RollNote[] {
  return notes.slice().sort((a, b) => a.start - b.start || a.pitch - b.pitch)
}

export function newTrack(song: Pick<RollSong, 'tracks'>, partial: Partial<RollTrack> = {}): RollTrack {
  const drums = Boolean(partial.drums)
  return {
    id: partial.id ?? newId('t'),
    name: partial.name?.trim() || (drums ? '鼓' : `轨道 ${song.tracks.length + 1}`),
    instrument: partial.instrument || (drums ? DRUM_INSTRUMENT : DEFAULT_INSTRUMENT),
    drums,
    volume: clamp(num(partial.volume, drums ? 0.9 : 0.8), 0, 1.5),
    pan: clamp(num(partial.pan, 0), -1, 1),
    reverb: clamp(num(partial.reverb, drums ? 0.1 : 0.25), 0, 1),
    mute: Boolean(partial.mute),
    solo: Boolean(partial.solo),
    color: partial.color || TRACK_COLORS[song.tracks.length % TRACK_COLORS.length],
    notes: sortNotes((partial.notes ?? []).map((n) => normalizeNote(n)).filter((n): n is RollNote => n !== null))
  }
}

export function newSong(partial: Partial<RollSong> = {}): RollSong {
  const now = new Date().toISOString()
  const base: RollSong = {
    id: partial.id ?? newId('song'),
    title: partial.title?.trim() || '新曲子',
    bpm: 100,
    timeSig: [4, 4],
    key: { tonic: 0, scale: 'major' },
    bars: 8,
    loop: { on: false, start: 0, end: (partial.bars ?? 8) * beatsPerBar({ timeSig: partial.timeSig ?? [4, 4] }) },
    tracks: [],
    createdAt: now,
    updatedAt: now
  }
  const song = { ...base, ...partial, tracks: [] as RollTrack[] }
  if (partial.tracks?.length) song.tracks = partial.tracks
  else song.tracks = [newTrack(song, { name: '钢琴', instrument: DEFAULT_INSTRUMENT })]
  return normalizeSong(song)
}

function normalizeTrack(raw: unknown, index: number, taken: Set<string>): RollTrack {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Partial<RollTrack>
  let id = typeof src.id === 'string' && src.id ? src.id : newId('t')
  if (taken.has(id)) id = newId('t')
  taken.add(id)
  const seen = new Set<string>()
  const notes: RollNote[] = []
  for (const n of Array.isArray(src.notes) ? src.notes.slice(0, MAX_NOTES_PER_TRACK) : []) {
    const note = normalizeNote(n as RollNote)
    if (!note) continue
    if (seen.has(note.id)) note.id = newId('n')
    seen.add(note.id)
    notes.push(note)
  }
  const drums = Boolean(src.drums)
  return {
    id,
    name: typeof src.name === 'string' && src.name.trim() ? src.name.trim().slice(0, 40) : drums ? '鼓' : `轨道 ${index + 1}`,
    instrument: typeof src.instrument === 'string' && src.instrument.includes('|') ? src.instrument : drums ? DRUM_INSTRUMENT : DEFAULT_INSTRUMENT,
    drums,
    volume: clamp(num(src.volume, 0.8), 0, 1.5),
    pan: clamp(num(src.pan, 0), -1, 1),
    reverb: clamp(num(src.reverb, 0.25), 0, 1),
    mute: Boolean(src.mute),
    solo: Boolean(src.solo),
    color: typeof src.color === 'string' && /^#[0-9a-f]{3,8}$/i.test(src.color) ? src.color : TRACK_COLORS[index % TRACK_COLORS.length],
    notes: sortNotes(notes)
  }
}

const MAX_CHORD_MARKS = 4000

/** 存档里的和弦标记：认得出的和弦名才留，按起点排；没有就不带这一项（旧存档原样） */
function normalizeChordMarks(raw: unknown): { chords?: ChordMark[] } {
  if (!Array.isArray(raw)) return {}
  const marks: ChordMark[] = []
  for (const item of raw.slice(0, MAX_CHORD_MARKS)) {
    if (!item || typeof item !== 'object') continue
    const m = item as Partial<ChordMark>
    const start = num(m.start, Number.NaN)
    const beats = num(m.beats, Number.NaN)
    if (typeof m.symbol !== 'string' || !Number.isFinite(start) || !(beats > 0)) continue
    if (!parseChord(m.symbol)) continue
    marks.push({ start: tidy(Math.max(0, start)), beats: tidy(clamp(beats, MIN_DUR, 256)), symbol: m.symbol.slice(0, 24) })
  }
  return marks.length ? { chords: marks.sort((a, b) => a.start - b.start) } : {}
}

/** 校验并补齐一份曲子（本地存档、MIDI 导入、AI 写入都过这里） */
export function normalizeSong(raw: unknown): RollSong {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Partial<RollSong>
  const now = new Date().toISOString()
  const ts = Array.isArray(src.timeSig) ? src.timeSig : [4, 4]
  const numerator = Math.round(clamp(num(ts[0], 4), 1, 16))
  const denRaw = Math.round(num(ts[1], 4))
  const denominator = [1, 2, 4, 8, 16].includes(denRaw) ? denRaw : 4
  const taken = new Set<string>()
  const tracks = (Array.isArray(src.tracks) ? src.tracks.slice(0, MAX_TRACKS) : []).map((t, i) => normalizeTrack(t, i, taken))
  const key = parseKey(src.key)
  const loopSrc = (src.loop ?? {}) as Partial<RollSong['loop']>
  const loopStart = Math.max(0, num(loopSrc.start, 0))
  const loopEnd = Math.max(loopStart + MIN_DUR * 4, num(loopSrc.end, loopStart + 16))
  return {
    id: typeof src.id === 'string' && src.id ? src.id : newId('song'),
    title: typeof src.title === 'string' && src.title.trim() ? src.title.trim().slice(0, 60) : '新曲子',
    bpm: Math.round(clamp(num(src.bpm, 100), 20, 320) * 100) / 100,
    timeSig: [numerator, denominator],
    key: key === undefined ? null : key,
    bars: Math.round(clamp(num(src.bars, 8), 1, MAX_BARS)),
    loop: { on: Boolean(loopSrc.on), start: tidy(loopStart), end: tidy(loopEnd) },
    tracks,
    ...normalizeChordMarks(src.chords),
    createdAt: typeof src.createdAt === 'string' ? src.createdAt : now,
    updatedAt: typeof src.updatedAt === 'string' ? src.updatedAt : now
  }
}

// ── 和弦 ────────────────────────────────────────────────────────────────

export type ParsedChord = { symbol: string; root: number; bass: number | null; intervals: number[] }

const QUALITIES: Array<[string[], number[]]> = [
  [['', 'M', 'maj', 'major', 'Maj'], [0, 4, 7]],
  [['m', 'min', 'minor', '-', 'mi'], [0, 3, 7]],
  [['dim', '°', 'o'], [0, 3, 6]],
  [['aug', '+'], [0, 4, 8]],
  [['sus2'], [0, 2, 7]],
  [['sus4', 'sus'], [0, 5, 7]],
  [['5'], [0, 7, 12]],
  [['6', 'M6', 'maj6'], [0, 4, 7, 9]],
  [['m6', 'min6', '-6'], [0, 3, 7, 9]],
  [['69', '6/9', '6add9'], [0, 4, 7, 9, 14]],
  [['7', 'dom7'], [0, 4, 7, 10]],
  [['maj7', 'M7', 'Δ', 'Δ7', 'ma7', 'Maj7'], [0, 4, 7, 11]],
  [['m7', 'min7', '-7', 'mi7'], [0, 3, 7, 10]],
  [['mM7', 'm(maj7)', 'mmaj7', 'minmaj7', 'm/maj7'], [0, 3, 7, 11]],
  [['dim7', '°7', 'o7'], [0, 3, 6, 9]],
  [['m7b5', 'ø', 'ø7', 'min7b5', '-7b5', 'm7-5'], [0, 3, 6, 10]],
  [['7sus4', '7sus'], [0, 5, 7, 10]],
  [['7sus2'], [0, 2, 7, 10]],
  [['aug7', '7#5', '+7', '7+5'], [0, 4, 8, 10]],
  [['7b5', '7-5'], [0, 4, 6, 10]],
  [['add9', 'add2', '2'], [0, 4, 7, 14]],
  [['madd9', 'm(add9)', 'madd2', 'm2'], [0, 3, 7, 14]],
  [['sus2add9', 'sus4add9', 'sus9'], [0, 5, 7, 14]],
  [['9', 'dom9'], [0, 4, 7, 10, 14]],
  [['maj9', 'M9', 'Δ9'], [0, 4, 7, 11, 14]],
  [['m9', 'min9', '-9'], [0, 3, 7, 10, 14]],
  [['7b9', '7-9'], [0, 4, 7, 10, 13]],
  [['7#9', '7+9'], [0, 4, 7, 10, 15]],
  [['11', 'dom11'], [0, 7, 10, 14, 17]],
  [['m11', 'min11', '-11'], [0, 3, 7, 10, 14, 17]],
  [['maj11', 'M11'], [0, 4, 7, 11, 14, 17]],
  [['13', 'dom13'], [0, 4, 7, 10, 14, 21]],
  [['maj13', 'M13'], [0, 4, 7, 11, 14, 21]],
  [['m13', 'min13'], [0, 3, 7, 10, 14, 21]]
]
const QUALITY_EXACT = new Map<string, number[]>()
const QUALITY_LOWER = new Map<string, number[] | null>()
for (const [names, intervals] of QUALITIES) {
  for (const name of names) {
    QUALITY_EXACT.set(name, intervals)
    // 「M7 / m7」这种只差大小写的要严格区分；至少两个字母的写法（maj7 / Min7 / DIM）才不分大小写
    if ((name.match(/[a-z]/gi) ?? []).length >= 2) {
      const lower = name.toLowerCase()
      const prev = QUALITY_LOWER.get(lower)
      QUALITY_LOWER.set(lower, prev === undefined || prev === intervals ? intervals : null)
    }
  }
}

/** "Am7" / "Cmaj7/G" / "F#m7b5" / "Bb" / "Esus4" / "C6/9" → 和弦；认不出返回 null */
export function parseChord(symbol: string): ParsedChord | null {
  const text = symbol.trim().replace(/♯/g, '#').replace(/♭/g, 'b').replace(/\s+/g, '')
  const m = /^([A-Ga-g][#b]?)(.*?)(?:\/([A-Ga-g][#b]?))?$/.exec(text)
  if (!m) return null
  const root = pitchClassOf(m[1])
  if (root === null) return null
  const quality = m[2]
  // 「C7(b9)」「Cm(add9)」这类括号写法：先按原样找（m(maj7) 在表里），找不到再去掉括号
  const bare = quality.replace(/[()]/g, '')
  const intervals = QUALITY_EXACT.get(quality) ?? QUALITY_EXACT.get(bare) ?? QUALITY_LOWER.get(bare.toLowerCase()) ?? null
  if (!intervals) return null
  const bass = m[3] ? pitchClassOf(m[3]) : null
  return { symbol: text, root, bass: bass === root ? null : bass, intervals }
}

const avg = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length)

/**
 * 给和弦排一个具体的声部位置。有上一个和弦时挑「转位 × 八度」里离上一个最近的那个
 * （声部进行平顺，不会每换一个和弦整体跳一大截），同时不离开目标音区太远。
 */
export function voiceChord(chord: ParsedChord, octave: number, prev: number[] | null): number[] {
  const base = 12 * (octave + 1) + chord.root
  const tones = chord.intervals.map((i) => base + i)
  if (!prev?.length) return tones.filter((p) => p >= 0 && p <= 127)
  const target = base + 5
  const prevSorted = prev.slice().sort((a, b) => a - b)
  let best = tones
  let bestScore = Number.POSITIVE_INFINITY
  for (let inv = 0; inv < tones.length; inv += 1) {
    const inverted = tones.map((p, i) => (i < inv ? p + 12 : p)).sort((a, b) => a - b)
    for (const shift of [-12, 0, 12]) {
      const c = inverted.map((p) => p + shift)
      if (c[0] < 21 || c[c.length - 1] > 108) continue
      let motion = 0
      if (c.length === prevSorted.length) for (let i = 0; i < c.length; i += 1) motion += Math.abs(c[i] - prevSorted[i])
      else motion = Math.abs(avg(c) - avg(prevSorted)) * c.length
      const drift = Math.max(0, Math.abs(avg(c) - target) - 6) * 2
      const score = motion + drift
      if (score < bestScore) {
        bestScore = score
        best = c
      }
    }
  }
  return best
}

export const CHORD_STYLES = {
  block: '柱式和弦（整段按住）',
  pad: '铺底长音（力度稍轻、连着）',
  strum: '扫弦（从低到高错开一点）',
  'pulse-4': '每拍按一下',
  'pulse-8': '每半拍按一下',
  offbeat: '反拍（每拍的后半拍，雷鬼 / House）',
  'arp-up': '上行琶音',
  'arp-down': '下行琶音',
  'arp-updown': '上下行琶音',
  alberti: '阿尔贝蒂（低-高-中-高）',
  broken: '分解和弦（低音 + 上方和弦交替，抒情钢琴）',
  'bass-root': '贝斯：根音长音',
  'bass-pulse': '贝斯：根音八分音符',
  'bass-root-fifth': '贝斯：根音 / 五度交替',
  'bass-octave': '贝斯：八度跳（迪斯科）',
  'bass-walk': '贝斯：行走低音（四分音符 + 经过音）'
} as const
export type ChordStyle = keyof typeof CHORD_STYLES

export type ChordSpan = { symbol: string; beats: number }

export type ProgressionOptions = {
  startBeat: number
  style: ChordStyle
  /** 和弦根音所在八度（默认 4；贝斯织体默认 2） */
  octave?: number
  vel?: number
  /** 琶音 / 脉冲步长（拍），默认 0.5 */
  step?: number
  /** 自定义节奏：x 起音、- 延音、. 休止；每格 rhythmStep 拍（默认 0.25），在每个和弦里循环 */
  rhythm?: string
  rhythmStep?: number
  /** 和弦排法（默认 close = 原来的密集排列；贝斯织体不管这一项） */
  voicing?: ChordVoicing
  /** 按段落换织体：落在某一段里的和弦用这一段的设置 */
  sections?: ProgressionSection[]
}

const isBassStyle = (style: ChordStyle): boolean => style.startsWith('bass-')

/** 音级 pc 在 ref 下方最近的那个音（和 ref 同音级时取低八度） */
function pitchBelow(pc: number, ref: number): number {
  let p = ref - ((((ref - pc) % 12) + 12) % 12)
  if (p >= ref) p -= 12
  return p
}

/** 和弦的排法（write_chords 的 voicing） */
export const CHORD_VOICINGS = {
  close: '密集排列：和弦音挤在一个八度里（原来的排法，音区窄、偏实）',
  open: '开放排列：根音（斜线和弦用斜线低音）单独放在低音区，上方和弦音隔开排（drop-2，跨一个半八度左右）；钢琴 / 吉他伴奏用它最好听',
  drop2: '开放排列但不带低音：上方和弦音隔开排，给铺底 / 弦乐 / 合成器用（低音交给贝斯轨）'
} as const
export type ChordVoicing = keyof typeof CHORD_VOICINGS

/** 和弦的音级（0..11，含斜线低音） */
export function chordPitchClasses(symbol: string): Set<number> | null {
  const chord = parseChord(symbol)
  if (!chord) return null
  const set = new Set(chord.intervals.map((i) => (chord.root + i) % 12))
  if (chord.bass !== null) set.add(chord.bass)
  return set
}

type OpenVoicing = { upper: number[]; bass: number | null }

/**
 * 开放排列：上方结构用 drop-2（密集排列里第二高的音降一个八度），可选再加一个低音区的根音 / 斜线低音。
 * 和 voiceChord 一样，有上一个和弦时挑离它最近的那一种（共同音保留、其余级进），同时不离开目标音区。
 * octave = 4 时：低音在 E2–D#3，上方大约在 D#3–E5 之间。
 */
export function voiceChordOpen(chord: ParsedChord, octave: number, prev: OpenVoicing | null, withBass: boolean): OpenVoicing {
  const pcs: number[] = []
  for (const i of chord.intervals) {
    const pc = ((i % 12) + 12) % 12
    if (!pcs.includes(pc)) pcs.push(pc)
  }
  // 有低音时，四音以上的和弦上方不再重复根音；五音以上再去掉五度（最不影响色彩的音），最多留四个
  let upperPcs = withBass && pcs.length >= 4 ? pcs.filter((pc) => pc !== 0) : pcs
  if (upperPcs.length > 4) upperPcs = upperPcs.filter((pc) => pc !== 7)
  upperPcs = upperPcs.slice(0, 4)
  const lo = 12 * octave + 3
  const hi = 12 * (octave + 2) + 4
  const target = 12 * (octave + 1) + 5
  const prevUpper = prev?.upper.slice().sort((a, b) => a - b) ?? null
  let best: number[] = []
  let bestScore = Number.POSITIVE_INFINITY
  for (let inv = 0; inv < upperPcs.length; inv += 1) {
    // 从第 inv 个音开始往上排成密集排列
    const close: number[] = []
    for (let k = 0; k < upperPcs.length; k += 1) {
      const pc = (chord.root + upperPcs[(inv + k) % upperPcs.length]) % 12
      let p = 12 * (octave + 1) + pc
      if (close.length) while (p <= close[close.length - 1]) p += 12
      close.push(p)
    }
    // drop-2：第二高的音降八度（两个音的和弦就把上面那个升八度拉开）
    const spread = close.length >= 3 ? close.map((p, k) => (k === close.length - 2 ? p - 12 : p)).sort((a, b) => a - b) : [close[0], (close[1] ?? close[0] + 7) + 12].sort((a, b) => a - b)
    for (const shift of [-24, -12, 0, 12]) {
      const c = spread.map((p) => p + shift)
      if (c[0] < lo || c[c.length - 1] > hi) continue
      let motion = 0
      if (prevUpper && prevUpper.length === c.length) for (let i = 0; i < c.length; i += 1) motion += Math.abs(c[i] - prevUpper[i])
      else if (prevUpper) motion = Math.abs(avg(c) - avg(prevUpper)) * c.length
      const drift = Math.max(0, Math.abs(avg(c) - target) - 4) * 2
      const score = motion + drift
      if (score < bestScore) {
        bestScore = score
        best = c
      }
    }
  }
  if (!best.length) best = voiceChord(chord, octave, null)
  if (!withBass) return { upper: best, bass: null }
  // 低音：E2–D#3 一带，离上一个低音最近的那个八度；至少比上方最低音低一个四度
  const bassPc = chord.bass ?? chord.root
  const bassLo = 12 * octave - 8
  let bass = bassLo + ((((bassPc - bassLo) % 12) + 12) % 12)
  const prevBass = prev?.bass ?? null
  if (prevBass !== null) {
    for (const cand of [bass - 12, bass + 12]) {
      if (cand >= bassLo - 5 && cand <= bassLo + 14 && Math.abs(cand - prevBass) < Math.abs(bass - prevBass)) bass = cand
    }
  }
  while (bass > best[0] - 5) bass -= 12
  return { upper: best, bass: bass >= 21 ? bass : bass + 12 }
}

/** 一段和弦的局部设置（write_chords 的 sections：按段落换织体） */
export type ProgressionSection = {
  fromBeat: number
  toBeat: number
  style?: ChordStyle
  voicing?: ChordVoicing
  octave?: number
  vel?: number
  step?: number
  rhythm?: string
  rhythmStep?: number
}

/** 和弦进行 → 音符（按织体展开；sections 里的设置覆盖落在那一段的和弦） */
export function progressionNotes(spans: ChordSpan[], opts: ProgressionOptions): { notes: NoteDraft[]; chords: Array<{ symbol: string; beat: number; beats: number; pitches: string[]; style: ChordStyle }>; errors: string[] } {
  const notes: NoteDraft[] = []
  const chords: Array<{ symbol: string; beat: number; beats: number; pitches: string[]; style: ChordStyle }> = []
  const errors: string[] = []
  const push = (pitch: number, start: number, dur: number, v: number): void => {
    if (pitch < 0 || pitch > 127 || dur <= 0) return
    notes.push({ pitch, start: tidy(start), dur: tidy(Math.max(MIN_DUR, dur)), vel: Math.round(clamp(v, 1, 127)) })
  }
  /** 这个和弦用哪套设置：落在哪个 section 里就用它覆盖 */
  const settingsAt = (beat: number) => {
    const section = opts.sections?.find((s) => beat >= s.fromBeat - 1e-6 && beat < s.toBeat - 1e-6)
    const style = section?.style ?? opts.style
    const bass = isBassStyle(style)
    const voicing: ChordVoicing = bass ? 'close' : section?.voicing ?? opts.voicing ?? 'close'
    const octaveRaw = section?.octave ?? (section?.style && section.style !== opts.style ? undefined : opts.octave)
    return {
      style,
      bass,
      voicing,
      vel: Math.round(clamp(section?.vel ?? opts.vel ?? (style === 'pad' ? 72 : 84), 1, 127)),
      octave: Math.round(clamp(octaveRaw ?? (bass ? 2 : 4), 0, 8)),
      step: clamp(section?.step ?? opts.step ?? 0.5, 1 / 16, 4),
      rhythm: section?.rhythm ?? (section?.style ? undefined : opts.rhythm),
      rhythmStep: section?.rhythmStep ?? opts.rhythmStep
    }
  }
  const parsed = spans.map((span) => ({ span, chord: parseChord(span.symbol) }))
  let prev: number[] | null = null
  let prevOpen: OpenVoicing | null = null
  let t = opts.startBeat
  parsed.forEach(({ span, chord }, index) => {
    const beats = clamp(span.beats, MIN_DUR, 64)
    if (!chord) {
      if (!/^(n\.?c\.?|rest|休止|-|_|\.|x)$/i.test(span.symbol.trim())) errors.push(`认不出和弦「${span.symbol}」（已按休止处理）`)
      t += beats
      return
    }
    const cfg = settingsAt(t)
    const { style, bass, vel, octave, step } = cfg
    let voiced: number[]
    let low: number | null = null
    if (cfg.voicing === 'close') {
      voiced = voiceChord(chord, octave, prev)
      prev = voiced
      prevOpen = null
    } else {
      const open = voiceChordOpen(chord, octave, prevOpen, cfg.voicing === 'open')
      voiced = open.upper
      low = open.bass
      prevOpen = open
      prev = voiced
    }
    const rootPc = chord.bass ?? chord.root
    let bassRoot = 12 * (octave + 1) + rootPc
    if (bass && bassRoot > 12 * (octave + 1) + 7) bassRoot -= 12
    const fifth = bassRoot + 7 <= 57 ? bassRoot + 7 : bassRoot - 5
    // 斜线和弦（C/E）的低音放在和弦最低音的下面（开放排列自己带了低音，不再加）
    const slashBass = chord.bass !== null && !bass && low === null && cfg.voicing === 'close' ? pitchBelow(chord.bass, voiced[0]) : null
    /** 整个和弦一起按下时的音：开放排列是低音 + 上方；密集排列就是 voiced（斜线低音另外加，和原来一样排在后面） */
    const full = low !== null ? [low, ...voiced] : voiced
    const end = t + beats
    chords.push({ symbol: chord.symbol, beat: tidy(t), beats: tidy(beats), pitches: (bass ? [bassRoot] : slashBass !== null ? [slashBass, ...full] : full).map(pitchName), style })

    if (cfg.rhythm && cfg.rhythm.replace(/[\s|]/g, '')) {
      const pattern = cfg.rhythm.replace(/[\s|]/g, '')
      const cell = clamp(cfg.rhythmStep ?? 0.25, 1 / 32, 4)
      const cells = Math.max(1, Math.round(beats / cell))
      for (let i = 0; i < cells; i += 1) {
        const ch = pattern[i % pattern.length]
        if (ch !== 'x' && ch !== 'X') continue
        let len = 1
        while (i + len < cells && pattern[(i + len) % pattern.length] === '-') len += 1
        const v = ch === 'X' ? Math.min(127, vel + 18) : vel
        const at = t + i * cell
        const dur = Math.min(end - at, len * cell) * 0.95
        if (bass) push(bassRoot, at, dur, v)
        else {
          for (const p of full) push(p, at, dur, v)
          if (slashBass !== null) push(slashBass, at, dur, v)
        }
      }
      t = end
      return
    }

    switch (style) {
      case 'block':
      case 'pad':
        for (const p of full) push(p, t, beats * 0.98, vel)
        if (slashBass !== null) push(slashBass, t, beats * 0.98, vel)
        break
      case 'strum':
        full.forEach((p, i) => push(p, t + i * 0.035, beats * 0.98 - i * 0.035, vel - i * 2))
        if (slashBass !== null) push(slashBass, t, beats * 0.98, vel)
        break
      case 'pulse-4':
      case 'pulse-8':
      case 'offbeat': {
        const len = style === 'pulse-4' || style === 'offbeat' ? 1 : 0.5
        const offset = style === 'offbeat' ? 0.5 : 0
        for (let at = t + offset; at < end - 1e-6; at += len) {
          const accent = Math.abs((at - t) % 2) < 1e-6 ? 8 : 0
          for (const p of voiced) push(p, at, Math.min(end - at, style === 'offbeat' ? 0.4 : len * 0.9), vel + accent)
          // 密集排列的斜线低音：和原来一样在第一下按住整段（offbeat 第一下不在 t 上，原来就不加）
          if (slashBass !== null && at === t) push(slashBass, at, beats * 0.98, vel)
        }
        // 开放排列：低音每两拍按一下、按住到下一次（钢琴左手）
        if (low !== null) for (let at = t; at < end - 1e-6; at += 2) push(low, at, Math.min(2, end - at) * 0.96, vel + 4)
        break
      }
      case 'arp-up':
      case 'arp-down':
      case 'arp-updown':
      case 'alberti': {
        // 开放排列：从低音一路琶音上去（跨两个八度左右）；密集排列：和弦音 + 根音高八度
        const up = low !== null ? [low, ...voiced] : [...voiced, voiced[0] + 12]
        const seq =
          style === 'arp-up'
            ? up
            : style === 'arp-down'
              ? up.slice().reverse()
              : style === 'arp-updown'
                ? [...up, ...up.slice(1, -1).reverse()]
                : low !== null
                  ? [low, voiced[voiced.length - 1], voiced[Math.max(0, voiced.length - 2)], voiced[voiced.length - 1]]
                  : voiced.length >= 3
                    ? [voiced[0], voiced[voiced.length - 1], voiced[1], voiced[voiced.length - 1]]
                    : [voiced[0], voiced[1] ?? voiced[0] + 7]
        let i = 0
        for (let at = t; at < end - 1e-6; at += step) {
          push(seq[i % seq.length], at, Math.min(end - at, step * 0.95), vel - (i % seq.length === 0 ? 0 : 6))
          i += 1
        }
        if (slashBass !== null) push(slashBass, t, beats * 0.98, vel)
        break
      }
      case 'broken': {
        // 低音（根音或斜线低音）落在第 1、3 拍（第 3 拍换成五度），上方和弦落在第 2、4 拍
        const bassNote = low ?? slashBass ?? pitchBelow(chord.root, voiced[0])
        const fifthNote = low !== null ? (low + 7 < voiced[0] ? low + 7 : low - 5) : pitchBelow((chord.root + 7) % 12, voiced[0])
        const upper = low !== null ? voiced : voiced.length > 2 ? voiced.slice(1) : voiced
        for (let k = 0; t + k < end - 1e-6; k += 1) {
          const at = t + k
          const room = end - at
          if (k % 2 === 0) push(k % 4 === 0 ? bassNote : fifthNote, at, Math.min(room, k % 4 === 0 ? 1.9 : 0.95), vel)
          else for (const p of upper) push(p, at, Math.min(room, 1) * 0.95, vel - 10)
        }
        break
      }
      case 'bass-root':
        push(bassRoot, t, beats * 0.95, vel)
        break
      case 'bass-pulse':
        for (let at = t; at < end - 1e-6; at += 0.5) push(bassRoot, at, Math.min(end - at, 0.45), vel + (Math.abs((at - t) % 1) < 1e-6 ? 6 : 0))
        break
      case 'bass-root-fifth':
        for (let k = 0; t + k * 2 < end - 1e-6; k += 1) {
          const at = t + k * 2
          push(k % 2 === 0 ? bassRoot : fifth, at, Math.min(2, end - at) * 0.92, vel)
        }
        break
      case 'bass-octave':
        for (let k = 0; t + k * 0.5 < end - 1e-6; k += 1) {
          const at = t + k * 0.5
          push(k % 2 === 0 ? bassRoot : bassRoot + 12, at, Math.min(0.45, end - at), vel + (k % 2 === 0 ? 6 : -4))
        }
        break
      case 'bass-walk': {
        const next = parsed.slice(index + 1).find((item) => item.chord)?.chord ?? chord
        let nextRoot = 12 * (octave + 1) + (next.bass ?? next.root)
        while (nextRoot - bassRoot > 6) nextRoot -= 12
        while (bassRoot - nextRoot > 6) nextRoot += 12
        const third = bassRoot + (chord.intervals.includes(3) ? 3 : chord.intervals.includes(4) ? 4 : 2)
        const tones = [bassRoot, third, bassRoot + 7]
        const count = Math.max(1, Math.round(beats))
        for (let k = 0; k < count; k += 1) {
          const at = t + k
          const isLast = k === count - 1 && count > 1
          const pitch = isLast ? (nextRoot >= bassRoot ? nextRoot - 1 : nextRoot + 1) : tones[k % tones.length]
          push(pitch, at, Math.min(1, end - at) * 0.9, vel + (k === 0 ? 6 : 0))
        }
        break
      }
    }
    t = end
  })
  return { notes, chords, errors }
}

// ── 力度起伏 ────────────────────────────────────────────────────────────

/** 力度怎么起伏（write_chords / write_melody 的 dynamics） */
export const DYNAMICS_SHAPES = {
  flat: '不变：每个音一样响（原来的写法）',
  phrase: '按乐句起伏：每个乐句（phraseBars 小节，默认 4）往中后段推、句尾收；强拍稍重、弱拍和反拍稍轻',
  build: '整段渐强：越往后越响（推向副歌、高潮）',
  fade: '整段渐弱：越往后越轻（尾奏、收尾）',
  arc: '整段先强后弱：三分之二处最响'
} as const
export type DynamicsShape = keyof typeof DYNAMICS_SHAPES

/**
 * 给一批音加力度起伏：整体轮廓（乐句 / 渐强 / 渐弱 / 弓形）× 原力度，再加拍位轻重（强拍 +、反拍 −）和一点点固定的抖动。
 * from / to 是这批音所在的范围（拍），barBeats 每小节几拍。flat 原样返回。
 */
export function shapeVelocities(
  notes: NoteDraft[],
  opts: { from: number; to: number; barBeats: number; shape: DynamicsShape; phraseBars?: number; seed?: number }
): NoteDraft[] {
  if (opts.shape === 'flat' || !notes.length) return notes
  const span = Math.max(opts.barBeats, opts.to - opts.from)
  const phrase = Math.max(1, Math.round(opts.phraseBars ?? 4)) * opts.barBeats
  const contour = (beat: number): number => {
    const rel = beat - opts.from
    const x = clamp(rel / span, 0, 1)
    switch (opts.shape) {
      case 'build':
        return 0.78 + 0.32 * x
      case 'fade':
        return 1.08 - 0.34 * x
      case 'arc':
        return x < 0.65 ? 0.86 + 0.22 * (x / 0.65) : 1.08 - 0.26 * ((x - 0.65) / 0.35)
      default: {
        const p = clamp((((rel % phrase) + phrase) % phrase) / phrase, 0, 1)
        return p < 0.6 ? 0.92 + 0.16 * (p / 0.6) : 1.08 - 0.22 * ((p - 0.6) / 0.4)
      }
    }
  }
  const rng = new Rng(opts.seed ?? 7)
  return notes.map((n) => {
    const inBar = (((n.start - opts.from) % opts.barBeats) + opts.barBeats) % opts.barBeats
    const onBeat = Math.abs(inBar - Math.round(inBar)) < 1e-3
    const accent = inBar < 1e-3 ? 7 : onBeat && opts.barBeats >= 4 && Math.abs(inBar - opts.barBeats / 2) < 1e-3 ? 3 : onBeat ? -1 : -5
    const jitter = Math.round(rng.gauss() * 2)
    return { ...n, vel: Math.round(clamp(n.vel * contour(n.start) + accent + jitter, 1, 127)) }
  })
}

/** "Am7 F C G" / "Am7 | F | C G" / [["Am7", 4], ...] → 和弦段；字符串里用 | 分小节时同小节平分 */
export function parseProgression(value: unknown, beatsPerChord: number, barBeats: number): ChordSpan[] {
  if (Array.isArray(value)) {
    return value
      .map((item): ChordSpan | null => {
        if (typeof item === 'string') return { symbol: item, beats: beatsPerChord }
        if (Array.isArray(item) && typeof item[0] === 'string') return { symbol: item[0], beats: num(item[1], beatsPerChord) }
        if (item && typeof item === 'object' && typeof (item as { chord?: unknown }).chord === 'string') {
          const o = item as { chord: string; beats?: unknown; bars?: unknown }
          return { symbol: o.chord, beats: o.bars !== undefined ? num(o.bars, 1) * barBeats : num(o.beats, beatsPerChord) }
        }
        return null
      })
      .filter((item): item is ChordSpan => item !== null && item.beats > 0)
  }
  if (typeof value !== 'string') return []
  const text = value.trim()
  if (text.includes('|')) {
    const spans: ChordSpan[] = []
    for (const bar of text.split('|').map((s) => s.trim()).filter(Boolean)) {
      const symbols = bar.split(/\s+/).filter(Boolean)
      for (const symbol of symbols) spans.push({ symbol, beats: barBeats / symbols.length })
    }
    return spans
  }
  return text
    .split(/[\s,，]+/)
    .filter(Boolean)
    .map((symbol) => ({ symbol, beats: beatsPerChord }))
}

// ── 鼓 ──────────────────────────────────────────────────────────────────

/** 鼓件名 → GM 打击乐键位（bank 128）。中英文、缩写都认 */
export const DRUM_KEYS: Record<string, number> = {
  kick: 36, bd: 36, bassdrum: 36, 底鼓: 36, 大鼓: 36, kick2: 35,
  snare: 38, sd: 38, 军鼓: 38, 小鼓: 38, snare2: 40, esnare: 40,
  rim: 37, sidestick: 37, rimshot: 37, 鼓边: 37,
  clap: 39, handclap: 39, 拍手: 39,
  hat: 42, hh: 42, chh: 42, closedhat: 42, hihat: 42, 闭镲: 42, 踩镲: 42,
  pedal: 44, phh: 44, pedalhat: 44, 脚踩镲: 44,
  ohh: 46, openhat: 46, open: 46, 开镲: 46,
  crash: 49, 吊镲: 49, 碎音镲: 49, crash2: 57,
  ride: 51, 叮叮镲: 51, ridebell: 53, bell: 53,
  china: 52, 中国镲: 52, splash: 55, 水镲: 55,
  tom1: 50, hitom: 50, hightom: 50, tom2: 48, tom3: 47, midtom: 47, tom: 47, 嗵鼓: 47, tom4: 45, lowtom: 45,
  floor: 43, floortom: 41, 落地嗵鼓: 41,
  tamb: 54, tambourine: 54, 铃鼓: 54,
  cowbell: 56, 牛铃: 56,
  shaker: 70, maracas: 70, 沙锤: 70, cabasa: 69,
  clave: 75, claves: 75, 响棒: 75,
  woodblock: 76, wood: 76, 木鱼: 76, lowwood: 77,
  triangle: 81, 三角铁: 81, mutetriangle: 80
}

export function drumKey(name: string): number | null {
  const text = name.trim()
  if (/^\d{1,3}$/.test(text)) {
    const n = Number(text)
    return n >= 0 && n <= 127 ? n : null
  }
  const key = text.toLowerCase().replace(/[\s_\-.]/g, '')
  return DRUM_KEYS[key] ?? DRUM_KEYS[text] ?? null
}

const STEP_VEL: Record<string, number> = { X: 118, x: 96, o: 60, O: 60, g: 44 }

/**
 * 步进鼓谱 → 音符。一行一个鼓件：X 重音、x 普通、o 轻（鬼音）、1..9 指定力度、. 或 - 休止；空格和 | 只为好看。
 * 一行比一小节长就跨小节（例如 32 格 = 两小节的变化），不够填满 bars 时循环。
 */
export function drumPatternNotes(
  pattern: Record<string, string>,
  opts: { startBeat: number; bars: number; stepsPerBar: number; beatsPerBar: number; swing?: number; vel?: number }
): { notes: NoteDraft[]; lanes: Array<{ lane: string; key: number; hits: number }>; errors: string[] } {
  const notes: NoteDraft[] = []
  const lanes: Array<{ lane: string; key: number; hits: number }> = []
  const errors: string[] = []
  const steps = Math.round(clamp(opts.stepsPerBar, 1, 64))
  const stepLen = opts.beatsPerBar / steps
  const total = Math.round(clamp(opts.bars, 1, MAX_BARS)) * steps
  const swing = clamp(opts.swing ?? 0, 0, 0.6)
  const scale = clamp(opts.vel ?? 100, 1, 150) / 100
  for (const [lane, raw] of Object.entries(pattern)) {
    if (typeof raw !== 'string') continue
    const key = drumKey(lane)
    if (key === null) {
      errors.push(`不认识的鼓件「${lane}」（可用：kick snare rim clap hat pedal ohh crash ride tom1..tom4 floor tamb cowbell shaker clave woodblock triangle，或直接写键号）`)
      continue
    }
    const clean = raw.replace(/[\s|]/g, '')
    if (!clean) continue
    let hits = 0
    for (let s = 0; s < total; s += 1) {
      const ch = clean[s % clean.length]
      const vel = /[1-9]/.test(ch) ? Math.round((Number(ch) / 9) * 127) : STEP_VEL[ch]
      if (!vel) continue
      const swingShift = s % 2 === 1 ? swing * stepLen : 0
      notes.push({ pitch: key, start: tidy(opts.startBeat + s * stepLen + swingShift), dur: tidy(Math.max(MIN_DUR, stepLen * 0.9)), vel: Math.round(clamp(vel * scale, 1, 127)) })
      hits += 1
    }
    lanes.push({ lane, key, hits })
  }
  return { notes, lanes, errors }
}

// ── 批量编辑 ────────────────────────────────────────────────────────────

/** 起点落在 [from, to) 里的音 */
export function inBeatRange(note: RollNote, from: number, to: number): boolean {
  return note.start >= from - 1e-9 && note.start < to - 1e-9
}

export function quantizeNotes(notes: RollNote[], grid: number, strength = 1, ends = false): RollNote[] {
  if (grid <= 0) return notes
  const k = clamp(strength, 0, 1)
  return notes.map((n) => {
    const start = tidy(Math.max(0, n.start + (snapTo(n.start, grid) - n.start) * k))
    if (!ends) return { ...n, start }
    const end = n.start + n.dur
    const endQ = end + (snapTo(end, grid) - end) * k
    return { ...n, start, dur: tidy(Math.max(Math.min(grid, n.dur), endQ - start, MIN_DUR)) }
  })
}

/** 人性化：起点和力度各抖一点。按音符 id 定随机数，同一个音每次抖得一样（可复现） */
export function humanizeNotes(notes: RollNote[], amount: number, seed = 1): RollNote[] {
  const a = clamp(amount, 0, 1)
  return notes.map((n) => {
    const rng = new Rng(hashString(n.id) ^ seed)
    return {
      ...n,
      start: tidy(Math.max(0, n.start + rng.gauss() * a * 0.02)),
      vel: Math.round(clamp(n.vel + rng.gauss() * a * 9, 1, 127))
    }
  })
}

/** 连奏：每个音拉长到下一个起音（同时起的一组算一个起音，和弦也适用） */
export function legatoNotes(notes: RollNote[]): RollNote[] {
  const onsets = [...new Set(notes.map((n) => n.start))].sort((a, b) => a - b)
  /** 第一个晚于 t 的起音（二分，几千个音也不慢） */
  const nextOnset = (t: number): number | undefined => {
    let lo = 0
    let hi = onsets.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (onsets[mid] > t + 1e-6) hi = mid
      else lo = mid + 1
    }
    return onsets[lo]
  }
  return notes.map((n) => {
    const next = nextOnset(n.start)
    return next === undefined ? n : { ...n, dur: tidy(Math.max(MIN_DUR, next - n.start)) }
  })
}

export function stretchNotes(notes: RollNote[], factor: number, anchor: number): RollNote[] {
  const f = clamp(factor, 1 / 16, 16)
  return notes.map((n) => ({ ...n, start: tidy(Math.max(0, anchor + (n.start - anchor) * f)), dur: tidy(Math.max(MIN_DUR, n.dur * f)) }))
}

/** 同轨同音高、起点相同的重复音只留一个（留力度大的） */
export function dedupeNotes(notes: RollNote[]): RollNote[] {
  const best = new Map<string, RollNote>()
  for (const n of notes) {
    const key = `${n.pitch}@${Math.round(n.start * 960)}`
    const hit = best.get(key)
    if (!hit || n.vel > hit.vel || (n.vel === hit.vel && n.dur > hit.dur)) best.set(key, n)
  }
  return notes.filter((n) => best.get(`${n.pitch}@${Math.round(n.start * 960)}`) === n)
}

/** 换掉一条轨道的音符（排好序；音符写到曲尾后面时曲长跟着伸长），返回新曲子 */
export function withTrackNotes(song: RollSong, trackId: string, fn: (notes: RollNote[]) => RollNote[]): RollSong {
  const tracks = song.tracks.map((t) => (t.id === trackId ? { ...t, notes: sortNotes(fn(t.notes)) } : t))
  const next = { ...song, tracks, updatedAt: new Date().toISOString() }
  const need = songBars(next)
  if (need <= next.bars) return next
  next.bars = Math.min(MAX_BARS, need)
  if (!song.loop.on && song.loop.start === 0 && song.loop.end === songBeats(song)) {
    next.loop = { ...song.loop, end: need * beatsPerBar(next) }
  }
  return next
}

/** 决定渲染结果的全部内容的指纹（渲染出的 wav 文件名用它：同一首没改过就复用） */
export function songAudioKey(song: RollSong, instruments?: ReadonlyMap<string, { key: string }>): string {
  const body = JSON.stringify({
    b: song.bpm,
    ts: song.timeSig,
    bars: songBars(song),
    t: song.tracks.map((t) => [instruments?.get(t.id)?.key ?? t.instrument, t.drums, t.volume, t.pan, t.reverb, t.mute, t.solo, t.notes.map((n) => [n.pitch, n.start, n.dur, n.vel])])
  })
  return `${hashString(body).toString(36)}${(body.length % 1296).toString(36)}`
}
