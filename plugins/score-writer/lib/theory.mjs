/**
 * 乐理基础：音高、调号、拍号、时值、和弦名、移调。
 *
 * 纯函数，不依赖 kb / DOM / Node：插件后台脚本、面板页面、Node 自检脚本共用这一份。
 * 时间一律用整数 tick：一个四分音符 = DIV 个 tick（也是导出 MusicXML 的 divisions）。
 */

/** 每个四分音符的 tick 数 = 2^5 × 3 × 5 × 7：三、五、六、七连音到三十二分音符都是整数 */
export const DIV = 3360

export const STEPS = ['C', 'D', 'E', 'F', 'G', 'A', 'B']
const STEP_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }

/** 插件自己的「做不成」错误：message 直接给 AI 和用户看，details 放进返回值 */
export class ScoreError extends Error {
  constructor(message, details) {
    super(message)
    this.name = 'ScoreError'
    this.details = details
  }
}

// ── 音高 ────────────────────────────────────────────────────────────────

const ACC_IN = { '': 0, '#': 1, '##': 2, x: 2, b: -1, bb: -2, n: 0 }
const ACC_OUT = { '-2': 'bb', '-1': 'b', 0: '', 1: '#', 2: '##' }

/** "C4" / "F#3" / "Bb2" / "c##5" → { step, alter, octave }；写错返回 null */
export function parsePitch(text) {
  const m = /^([A-Ga-g])(##|bb|#|b|x|n)?(\d)$/.exec(String(text ?? '').trim())
  if (!m) return null
  return { step: m[1].toUpperCase(), alter: ACC_IN[m[2] ?? ''], octave: Number(m[3]) }
}

export function midiOf(p) {
  return 12 * (p.octave + 1) + STEP_PC[p.step] + p.alter
}

export function pitchText(p) {
  return `${p.step}${ACC_OUT[p.alter] ?? ''}${p.octave}`
}

/** 键号 → 音名（黑键按 preferFlat 拼成降号或升号） */
export function pitchFromMidi(midi, preferFlat = false) {
  const sharp = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
  const flat = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
  const pc = ((midi % 12) + 12) % 12
  const name = (preferFlat ? flat : sharp)[pc]
  return { step: name[0], alter: name.length > 1 ? (name[1] === '#' ? 1 : -1) : 0, octave: Math.floor(midi / 12) - 1 }
}

// ── 调号 ────────────────────────────────────────────────────────────────

const STEP_FIFTHS = { F: -1, C: 0, G: 1, D: 2, A: 3, E: 4, B: 5 }

/** 主音在五度圈上的位置（C = 0、G = 1、F = -1、Bb = -2…） */
function tonicFifths(step, alter) {
  return STEP_FIFTHS[step] + 7 * alter
}

/** 五度圈位置 → 音名（不带八度） */
function stepFromFifths(f) {
  const index = (((f + 1) % 7) + 7) % 7
  return { step: 'FCGDAEB'[index], alter: Math.floor((f + 1) / 7) }
}

const MAJOR_WORDS = new Set(['', 'major', 'maj', 'dur', 'ionian', '大调', '大'])
const MINOR_WORDS = new Set(['m', 'min', 'minor', 'moll', 'aeolian', '小调', '小', '-'])

/**
 * 调 → { fifths, mode }。认 "C" "G major" "Am" "F#m" "Bb" "Eb minor" "C大调" "a小调"。
 * 写错返回 null；升降号超过 7 个时抛 ScoreError（让用户换成等音调）。
 */
export function parseKey(text) {
  const s = String(text ?? '').trim()
  const m = /^([A-Ga-g])\s*(#|b|♯|♭)?\s*(.*)$/.exec(s)
  if (!m) return null
  const word = m[3].trim().toLowerCase()
  let mode
  if (MAJOR_WORDS.has(word)) mode = 'major'
  else if (MINOR_WORDS.has(word)) mode = 'minor'
  else return null
  const step = m[1].toUpperCase()
  const alter = m[2] === '#' || m[2] === '♯' ? 1 : m[2] === 'b' || m[2] === '♭' ? -1 : 0
  const fifths = tonicFifths(step, alter) - (mode === 'minor' ? 3 : 0)
  if (Math.abs(fifths) > 7) throw new ScoreError(`「${s}」的调号超过 7 个升降号，换成等音调（例如 G# 大调写成 Ab）`)
  return { fifths, mode }
}

/** 调的主音（不带八度） */
export function keyTonic(key) {
  return stepFromFifths(key.fifths + (key.mode === 'minor' ? 3 : 0))
}

/** 调 → 插件写法（"Eb" / "F#m"），read-score 返回的就是这个，能原样传回 parseKey */
export function keyText(key) {
  const t = keyTonic(key)
  return `${t.step}${ACC_OUT[t.alter]}${key.mode === 'minor' ? 'm' : ''}`
}

/** 调 → 面板上显示的中文（"降E大调" / "升f小调"） */
export function keyLabel(key) {
  const t = keyTonic(key)
  const prefix = t.alter === 1 ? '升' : t.alter === -1 ? '降' : ''
  return key.mode === 'minor' ? `${prefix}${t.step.toLowerCase()}小调` : `${prefix}${t.step}大调`
}

/** 调号里每个音级的升降（{ C: 0, F: 1, … }） */
export function keyAlters(fifths) {
  const out = { C: 0, D: 0, E: 0, F: 0, G: 0, A: 0, B: 0 }
  if (fifths > 0) for (const s of 'FCGDAEB'.slice(0, fifths)) out[s] = 1
  if (fifths < 0) for (const s of 'BEADGCF'.slice(0, -fifths)) out[s] = -1
  return out
}

// ── 拍号 ────────────────────────────────────────────────────────────────

/** "4/4" "3/4" "6/8" "C"（4/4）"C|"（2/2）→ { beats, beatType, symbol? } */
export function parseTime(text) {
  const s = String(text ?? '').trim()
  if (s === 'C' || s.toLowerCase() === 'common') return { beats: 4, beatType: 4, symbol: 'common' }
  if (s === 'C|' || s.toLowerCase() === 'cut') return { beats: 2, beatType: 2, symbol: 'cut' }
  const m = /^(\d{1,2})\s*\/\s*(\d{1,2})$/.exec(s)
  if (!m) return null
  const beats = Number(m[1])
  const beatType = Number(m[2])
  if (beats < 1 || beats > 32 || ![1, 2, 4, 8, 16].includes(beatType)) return null
  return { beats, beatType }
}

export function timeText(time) {
  if (time.symbol === 'common') return 'C'
  if (time.symbol === 'cut') return 'C|'
  return `${time.beats}/${time.beatType}`
}

/** 一小节多少 tick */
export function measureTicks(time) {
  return (time.beats * 4 * DIV) / time.beatType
}

/** 复拍子（6/8、9/8、12/8）：一拍是附点四分音符 */
export function isCompound(time) {
  return time.beatType === 8 && time.beats % 3 === 0 && time.beats > 3
}

// ── 时值 ────────────────────────────────────────────────────────────────

export const DUR_NAMES = { w: 'whole', h: 'half', q: 'quarter', e: 'eighth', s: '16th', t: '32nd' }
const DUR_BASE = { w: DIV * 4, h: DIV * 2, q: DIV, e: DIV / 2, s: DIV / 4, t: DIV / 8 }

/** 记谱时值（不含连音的缩放）：w h q e s t + 0–2 个附点 */
export function durTicks(dur, dots) {
  const base = DUR_BASE[dur]
  return dots === 2 ? (base * 7) / 4 : dots === 1 ? (base * 3) / 2 : base
}

/** 加 / 减 / 符尾数：八分 1、十六分 2、三十二分 3，四分及以上 0 */
export function beamLevel(dur) {
  return dur === 'e' ? 1 : dur === 's' ? 2 : dur === 't' ? 3 : 0
}

function gcd(a, b) {
  return b ? gcd(b, a % b) : Math.abs(a)
}

/** tick → 「拍」（四分音符 = 1 拍）的文字：4、3.5、1/3、2 2/3 */
export function beatsText(ticks) {
  const whole = Math.trunc(ticks / DIV)
  const rest = ticks - whole * DIV
  if (!rest) return String(whole)
  if ((rest * 4) % DIV === 0) return String(ticks / DIV)
  const g = gcd(rest, DIV)
  const frac = `${rest / g}/${DIV / g}`
  return whole ? `${whole} ${frac}` : frac
}

// ── 移调 ────────────────────────────────────────────────────────────────

/** 音高移 diatonic 个音级、chromatic 个半音（拼法跟着音级走：C 上方大二度是 D，不是 Ebb） */
export function transposePitch(p, diatonic, chromatic) {
  const index = STEPS.indexOf(p.step) + diatonic
  const octave = p.octave + Math.floor(index / 7)
  const step = STEPS[((index % 7) + 7) % 7]
  const target = midiOf(p) + chromatic
  const alter = target - (12 * (octave + 1) + STEP_PC[step])
  if (alter < -2 || alter > 2) return pitchFromMidi(target, alter < 0)
  return { step, alter, octave }
}

/** 只移音名（和弦根音 / 低音用，没有八度） */
export function transposeStep(s, diatonic, chromatic) {
  const p = transposePitch({ ...s, octave: 4 }, diatonic, chromatic)
  return { step: p.step, alter: p.alter }
}

/**
 * 按半音数移调时，新调用哪个拼法、音级移几步：
 * 新主音在 ±7 个升降号以内、升降号最少的那个拼法；音级步数取最接近 半音数 × 7/12 的。
 */
export function transposePlan(key, semitones) {
  const tonic = keyTonic(key)
  const targetPc = (((STEP_PC[tonic.step] + tonic.alter + semitones) % 12) + 12) % 12
  let best = null
  for (const step of STEPS) {
    for (const alter of [-1, 0, 1]) {
      if ((((STEP_PC[step] + alter) % 12) + 12) % 12 !== targetPc) continue
      const fifths = tonicFifths(step, alter) - (key.mode === 'minor' ? 3 : 0)
      if (Math.abs(fifths) > 7) continue
      if (!best || Math.abs(fifths) < Math.abs(best.fifths)) best = { step, fifths }
    }
  }
  if (!best) best = { step: tonic.step, fifths: key.fifths }
  const letterDiff = (((STEPS.indexOf(best.step) - STEPS.indexOf(tonic.step)) % 7) + 7) % 7
  const ideal = (semitones * 7) / 12
  let diatonic = letterDiff
  for (const candidate of [letterDiff - 14, letterDiff - 7, letterDiff, letterDiff + 7, letterDiff + 14]) {
    if (Math.abs(candidate - ideal) < Math.abs(diatonic - ideal)) diatonic = candidate
  }
  return { diatonic, chromatic: semitones, key: { fifths: best.fifths, mode: key.mode } }
}

/** 调号按一个音程移（移调乐器的记谱调号用）。超过 7 个升降号时换成等音调 */
export function transposeKey(key, diatonic, chromatic) {
  const tonic = keyTonic(key)
  const moved = transposeStep(tonic, diatonic, chromatic)
  let fifths = tonicFifths(moved.step, moved.alter) - (key.mode === 'minor' ? 3 : 0)
  if (fifths > 7) fifths -= 12
  if (fifths < -7) fifths += 12
  return { fifths, mode: key.mode }
}

// ── 和弦名 ──────────────────────────────────────────────────────────────

const deg = (value, alter, type = 'add') => ({ value, alter, type })

/** 和弦后缀 → MusicXML kind + 度数（编码方式和 MuseScore 的导入 / 导出一致） */
const CHORD_KINDS = [
  [['', 'maj', 'M'], 'major', '', []],
  [['m', 'min', '-'], 'minor', 'm', []],
  [['7', 'dom7'], 'dominant', '7', []],
  [['maj7', 'M7', 'ma7', 'Δ', 'Δ7'], 'major-seventh', 'maj7', []],
  [['m7', 'min7', '-7'], 'minor-seventh', 'm7', []],
  [['mM7', 'mmaj7', 'm(maj7)', 'minmaj7'], 'major-minor', 'm(maj7)', []],
  [['dim', 'o', '°'], 'diminished', 'dim', []],
  [['dim7', 'o7', '°7'], 'diminished-seventh', 'dim7', []],
  [['m7b5', 'ø', 'ø7', 'min7b5', '-7b5'], 'half-diminished', 'm7b5', []],
  [['aug', '+'], 'augmented', 'aug', []],
  [['aug7', '+7', '7#5', '7+5'], 'augmented-seventh', '7#5', []],
  [['6', 'maj6', 'M6'], 'major-sixth', '6', []],
  [['m6', 'min6'], 'minor-sixth', 'm6', []],
  [['69', '6/9', '6add9'], 'major-sixth', '6/9', [deg(9, 0)]],
  [['9', 'dom9'], 'dominant-ninth', '9', []],
  [['maj9', 'M9'], 'major-ninth', 'maj9', []],
  [['m9', 'min9'], 'minor-ninth', 'm9', []],
  [['11'], 'dominant-11th', '11', []],
  [['m11', 'min11'], 'minor-11th', 'm11', []],
  [['13'], 'dominant-13th', '13', []],
  [['maj13', 'M13'], 'major-13th', 'maj13', []],
  [['m13', 'min13'], 'minor-13th', 'm13', []],
  [['sus4', 'sus'], 'suspended-fourth', 'sus4', []],
  [['sus2'], 'suspended-second', 'sus2', []],
  [['7sus4', '7sus'], 'suspended-fourth', '7sus4', [deg(7, 0)]],
  [['9sus4', '9sus'], 'suspended-fourth', '9sus4', [deg(7, 0), deg(9, 0)]],
  [['add9', 'add2'], 'major', 'add9', [deg(9, 0)]],
  [['madd9', 'm(add9)', 'madd2'], 'minor', 'm(add9)', [deg(9, 0)]],
  [['5'], 'power', '5', []],
  [['7b9'], 'dominant', '7b9', [deg(9, -1)]],
  [['7#9'], 'dominant', '7#9', [deg(9, 1)]],
  [['7#11'], 'dominant', '7#11', [deg(11, 1)]],
  [['7b5'], 'dominant', '7b5', [deg(5, -1, 'alter')]],
  [['7b13'], 'dominant', '7b13', [deg(13, -1)]],
  [['maj7#11', 'M7#11'], 'major-seventh', 'maj7#11', [deg(11, 1)]],
  [['m9b5'], 'half-diminished', 'm9b5', [deg(9, 0)]]
]
const KIND_BY_SUFFIX = new Map()
for (const [names, kind, text, degrees] of CHORD_KINDS) {
  for (const name of names) KIND_BY_SUFFIX.set(name, { kind, text, degrees })
}
/** 后缀不区分大小写时的备查（M7 和 m7 意思不同，所以先精确查，再查小写） */
const KIND_BY_LOWER = new Map()
for (const [names, kind, text, degrees] of CHORD_KINDS) {
  for (const name of names) if (!KIND_BY_LOWER.has(name.toLowerCase()) && name !== 'M' && name !== 'M7' && name !== 'M6' && name !== 'M9' && name !== 'M13') KIND_BY_LOWER.set(name.toLowerCase(), { kind, text, degrees })
}

export const CHORD_SUFFIXES = CHORD_KINDS.map(([names]) => names[0]).filter(Boolean)

function parseRoot(text) {
  const m = /^([A-Ga-g])(#|b|♯|♭)?/.exec(text)
  if (!m) return null
  const alter = m[2] === '#' || m[2] === '♯' ? 1 : m[2] === 'b' || m[2] === '♭' ? -1 : 0
  return { root: { step: m[1].toUpperCase(), alter }, rest: text.slice(m[0].length) }
}

/**
 * 和弦名 → { root, kind, text, degrees, bass? }。认 C Am7 G/B F#m7b5 Bbmaj7 Csus4 C7#9 D/F#，"N.C." 是无和弦。
 * 写错返回 null。
 */
export function parseChordSymbol(input) {
  const raw = String(input ?? '').trim()
  if (/^(n\.?c\.?|nc)$/i.test(raw)) return { none: true }
  const head = parseRoot(raw)
  if (!head) return null
  let suffix = head.rest
  let bass = null
  // 6/9 里的斜线不是低音
  const slash = suffix.startsWith('6/9') ? suffix.indexOf('/', 3) : suffix.indexOf('/')
  if (slash >= 0) {
    const b = parseRoot(suffix.slice(slash + 1))
    if (!b || b.rest) return null
    bass = b.root
    suffix = suffix.slice(0, slash)
  }
  const kind = KIND_BY_SUFFIX.get(suffix) ?? KIND_BY_LOWER.get(suffix.toLowerCase())
  if (!kind) return null
  return { root: head.root, kind: kind.kind, text: kind.text, degrees: kind.degrees, bass }
}

const stepText = (s) => `${s.step}${ACC_OUT[s.alter] ?? ''}`

/** 解析过的和弦 → 规范写法（"F#m7b5" / "G/B"） */
export function chordText(chord) {
  if (chord.none) return 'N.C.'
  return `${stepText(chord.root)}${chord.text}${chord.bass ? `/${stepText(chord.bass)}` : ''}`
}
