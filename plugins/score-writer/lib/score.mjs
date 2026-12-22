/**
 * 乐谱模型和所有修改操作（纯函数，传进来的 score 会被就地修改，调用方负责先复制）。
 *
 * 乐谱的形状（JSON，存在 kb.storage 里）：
 *   {
 *     v: 1, id, title, composer, lyricist, createdAt, updatedAt,
 *     pickup: 弱起小节的 tick 数（0 = 没有弱起；有弱起时它是第 0 小节）,
 *     meas: [每小节一项 { key?, time?, tempo?, rehearsal?, text?, barline?, repeatStart?, repeatEnd?, ending? }],
 *     parts: [{ id, name, instrument, staves: [{ voices: [[每小节的规范写法], [声部 2]] }], chords: [每小节 [{ s, at }]], lyrics: [{ staff, verse, start, text }] }]
 *   }
 * 第一小节的 meas 一定有 key / time / tempo；后面的只记「从这一小节起改了什么」。
 *
 * 对外的小节编号和打印出来的一样：有弱起时弱起是第 0 小节，第一个完整小节是第 1 小节。
 */
import { INSTRUMENT_IDS, instrumentInfo, instrumentList, resolveInstrument } from './instruments.mjs'
import { eventTicks, formatMeasure, parseMeasure } from './notation.mjs'
import {
  DIV,
  ScoreError,
  beatsText,
  chordText,
  durTicks,
  isCompound,
  keyLabel,
  keyText,
  measureTicks,
  midiOf,
  parseChordSymbol,
  parseKey,
  parseTime,
  pitchText,
  timeText,
  transposePitch,
  transposePlan,
  transposeStep
} from './theory.mjs'

export const MAX_MEASURES = 500
export const MAX_PARTS = 16
export const SCHEMA_VERSION = 1

const fail = (message, details) => {
  throw new ScoreError(message, details)
}

function intArg(value, fallback, min, max, label) {
  if (value === undefined || value === null || value === '') return fallback
  const n = Number(value)
  if (!Number.isFinite(n) || Math.round(n) !== n) fail(`${label}要写整数（收到 ${JSON.stringify(value)}）`)
  if (n < min || n > max) fail(`${label}要在 ${min}–${max} 之间（收到 ${n}）`)
  return n
}

function text(value, max) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
}

function newId() {
  return `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

function keyArg(value) {
  const key = parseKey(value)
  if (!key) fail(`认不出调「${value}」：大调写 C、G、Bb、F#，小调加 m 写 Am、F#m、Ebm`)
  return key
}

function timeArg(value) {
  const time = parseTime(value)
  if (!time) fail(`认不出拍号「${value}」：写成 4/4、3/4、6/8、2/2 这样`)
  return time
}

function instrumentArg(value) {
  const id = resolveInstrument(value)
  if (!id) fail(`没有乐器「${value}」。可用：${instrumentList()}`)
  return id
}

/** 弱起：写一个时值（"q"、"e"、"q."）或拍数（1、1.5） */
function pickupArg(value, time) {
  if (value === undefined || value === null || value === '' || value === 0 || value === '0') return 0
  let ticks
  const m = /^([whqest])(\.{0,2})$/.exec(String(value).trim())
  if (m) ticks = durTicks(m[1], m[2].length)
  else {
    const beats = Number(value)
    if (!Number.isFinite(beats)) fail(`弱起写一个时值（q、e、q.）或拍数（1、1.5），收到「${value}」`)
    ticks = Math.round(beats * DIV)
  }
  if (ticks <= 0 || ticks >= measureTicks(time)) fail(`弱起要比一整小节短（${timeText(time)} 一小节 ${beatsText(measureTicks(time))} 拍）`)
  return ticks
}

// ── 基本查询 ────────────────────────────────────────────────────────────

export function firstNumber(score) {
  return score.pickup ? 0 : 1
}

export function lastNumber(score) {
  return firstNumber(score) + score.meas.length - 1
}

export function numberOf(score, index) {
  return index + firstNumber(score)
}

/** 小节编号 → 下标。allowAppend：允许正好是末尾的下一小节（写入时自动加小节） */
export function indexOf(score, number, label = '小节', { allowAppend = false, allowBeyond = false } = {}) {
  const n = Number(number)
  if (!Number.isFinite(n) || Math.round(n) !== n) fail(`${label}编号要写整数（收到 ${JSON.stringify(number)}）`)
  const first = firstNumber(score)
  const last = lastNumber(score)
  const max = allowBeyond ? first + MAX_MEASURES - 1 : allowAppend ? last + 1 : last
  if (n < first || n > max) fail(`${label} ${n} 不存在：这份乐谱是第 ${first}–${last} 小节`)
  return n - first
}

function attrAt(score, index, name) {
  for (let i = Math.min(index, score.meas.length - 1); i >= 0; i -= 1) {
    if (score.meas[i]?.[name] !== undefined) return score.meas[i][name]
  }
  return undefined
}

export const keyAt = (score, index) => attrAt(score, index, 'key')
export const timeAt = (score, index) => attrAt(score, index, 'time')
export const tempoAt = (score, index) => attrAt(score, index, 'tempo')

/** 这一小节该有多少 tick（弱起小节按弱起长度） */
export function capacityAt(score, index) {
  if (index === 0 && score.pickup) return score.pickup
  return measureTicks(timeAt(score, index))
}

export function findPart(score, ref) {
  const raw = ref === undefined || ref === null || ref === '' ? '1' : String(ref).trim()
  const n = Number(raw)
  if (Number.isInteger(n) && n >= 1 && n <= score.parts.length) return { part: score.parts[n - 1], index: n - 1 }
  let index = score.parts.findIndex((p) => p.id === raw || p.name === raw)
  if (index < 0) index = score.parts.findIndex((p) => p.name.toLowerCase() === raw.toLowerCase() || p.instrument === raw)
  if (index < 0) {
    const inst = resolveInstrument(raw)
    if (inst) index = score.parts.findIndex((p) => p.instrument === inst)
  }
  if (index < 0) fail(`找不到声部「${raw}」。现有声部：${score.parts.map((p, i) => `${i + 1} ${p.name}`).join('、')}（用编号或名字）`)
  return { part: score.parts[index], index }
}

function staffOf(part, staff) {
  const s = intArg(staff, 1, 1, 2, '谱表')
  if (s > part.staves.length) fail(`声部「${part.name}」只有 ${part.staves.length} 行谱表（钢琴这类乐器才有第 2 行：下面那行）`)
  return s - 1
}

/** 解析一个声部某行谱表某个声部的某小节（带缓存的调用方自己缓存） */
export function eventsAt(score, part, staffIdx, voiceIdx, index) {
  const raw = part.staves[staffIdx]?.voices[voiceIdx]?.[index] ?? ''
  return parseMeasure(raw, capacityAt(score, index))
}

// ── 新建 ────────────────────────────────────────────────────────────────

function emptyArray(count, value) {
  return Array.from({ length: count }, () => (typeof value === 'function' ? value() : value))
}

function makePart(score, { name, instrument }) {
  const id = instrumentArg(instrument ?? 'piano')
  const info = instrumentInfo(id)
  const count = score.meas.length
  let n = 1
  while (score.parts.some((p) => p.id === `P${n}`)) n += 1
  return {
    id: `P${n}`,
    name: text(name, 30) || info.label,
    instrument: id,
    staves: info.clefs.map(() => ({ voices: [emptyArray(count, ''), emptyArray(count, '')] })),
    chords: emptyArray(count, () => []),
    lyrics: []
  }
}

export function createScore(args = {}) {
  const key = keyArg(args.key ?? 'C')
  const time = timeArg(args.time ?? '4/4')
  const bpm = intArg(args.tempo, 90, 20, 320, '速度')
  const pickup = pickupArg(args.pickup, time)
  const full = intArg(args.measures, 8, 1, MAX_MEASURES - 1, '小节数')
  const count = full + (pickup ? 1 : 0)
  const now = new Date().toISOString()
  const score = {
    v: SCHEMA_VERSION,
    id: newId(),
    title: text(args.title, 60) || '未命名乐谱',
    composer: text(args.composer, 40),
    lyricist: text(args.lyricist, 40),
    createdAt: now,
    updatedAt: now,
    pickup,
    meas: emptyArray(count, () => ({})),
    parts: []
  }
  const tempoText = text(args.tempoText, 30)
  score.meas[0] = { key, time, tempo: { bpm, ...(tempoText ? { text: tempoText } : {}) } }
  // 命令参数是两个并列数组 instruments / names；自检脚本也可以直接传 parts: [{ name, instrument }]
  const fromArrays = Array.isArray(args.instruments) && args.instruments.length ? args.instruments.map((instrument, i) => ({ instrument, name: args.names?.[i] })) : null
  const parts = fromArrays ?? (Array.isArray(args.parts) && args.parts.length ? args.parts : [{ instrument: 'piano' }])
  if (parts.length > MAX_PARTS) fail(`声部最多 ${MAX_PARTS} 个`)
  for (const p of parts) score.parts.push(makePart(score, p ?? {}))
  return score
}

// ── 写音符 ──────────────────────────────────────────────────────────────

/** "a | b | c" → ["a", "b", "c"]（连续的 | 当一个；首尾的 | 不算） */
export function splitBars(music) {
  return String(music ?? '')
    .split(/\|+/)
    .map((s) => s.trim())
    .filter((s, i, all) => !(s === '' && (i === 0 || i === all.length - 1)))
}

/** 把乐谱加长到 count 小节（新小节沿用最后的拍号） */
function extendTo(score, count) {
  if (count > MAX_MEASURES) fail(`乐谱最多 ${MAX_MEASURES} 小节`)
  while (score.meas.length < count) {
    score.meas.push({})
    for (const part of score.parts) {
      for (const staff of part.staves) for (const voice of staff.voices) voice.push('')
      part.chords.push([])
    }
  }
}

/** 实际音高超出乐器常用音域的提醒 */
function rangeWarnings(score, part, list) {
  const info = instrumentInfo(part.instrument)
  const [lo, hi] = info.range
  const low = []
  const high = []
  for (const { index, events } of list) {
    for (const event of events) {
      if (event.t !== 'n') continue
      for (const p of event.pitches) {
        const midi = midiOf(p)
        if (midi < lo) low.push(`${numberOf(score, index)}:${pitchText(p)}`)
        if (midi > hi) high.push(`${numberOf(score, index)}:${pitchText(p)}`)
      }
    }
  }
  const out = []
  const name = (m) => pitchText({ step: 'CCDDEFFGGAAB'[m % 12], alter: [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0][m % 12], octave: Math.floor(m / 12) - 1 })
  if (low.length) out.push(`「${part.name}」有 ${low.length} 个音低于${info.label}常用音域（${name(lo)}–${name(hi)}）：${low.slice(0, 6).join(' ')}`)
  if (high.length) out.push(`「${part.name}」有 ${high.length} 个音高于${info.label}常用音域（${name(lo)}–${name(hi)}）：${high.slice(0, 6).join(' ')}`)
  return out
}

export function writeMeasures(score, args) {
  const { part } = findPart(score, args.part)
  const staffIdx = staffOf(part, args.staff)
  const voiceIdx = intArg(args.voice, 1, 1, 2, '声部（voice）') - 1
  const bars = splitBars(args.music)
  if (!bars.length) fail('music 是空的：每小节的音符用 | 分开，例如 "C4q D4q E4q F4q | G4w"')
  const start = indexOf(score, args.start ?? firstNumber(score), '起始小节', { allowAppend: true })
  const end = start + bars.length - 1
  if (end + 1 > MAX_MEASURES) fail(`乐谱最多 ${MAX_MEASURES} 小节`)
  // 先在副本上算容量（加长的小节沿用最后的拍号）
  const before = score.meas.length
  const errors = []
  const parsed = []
  bars.forEach((bar, k) => {
    const index = start + k
    const capacity = index < score.meas.length ? capacityAt(score, index) : measureTicks(timeAt(score, score.meas.length - 1))
    try {
      const events = parseMeasure(bar, capacity)
      parsed.push({ index, events })
    } catch (error) {
      if (!(error instanceof ScoreError)) throw error
      errors.push({ 小节: numberOf(score, index), 错误: error.message, 原文: bar.slice(0, 160) })
    }
  })
  if (errors.length) {
    fail(`有 ${errors.length} 个小节写法不对，这次一个小节都没写进去。改好后整批重写`, { 出错的小节: errors.slice(0, 12) })
  }
  if (end + 1 > before) extendTo(score, end + 1)
  const voice = part.staves[staffIdx].voices[voiceIdx]
  for (const { index, events } of parsed) voice[index] = formatMeasure(events)
  const warnings = [...rangeWarnings(score, part, parsed), ...tieWarnings(score, part, staffIdx, voiceIdx, Math.max(0, start - 1), Math.min(score.meas.length - 1, end + 1))]
  return {
    from: numberOf(score, start),
    to: numberOf(score, end),
    added: score.meas.length - before,
    warnings
  }
}

/** 连线后面不是同音高的音：提醒（导出时这根连线会被去掉） */
function tieWarnings(score, part, staffIdx, voiceIdx, fromIndex, toIndex) {
  const out = []
  let pending = null
  for (let index = fromIndex; index <= toIndex; index += 1) {
    const events = eventsAt(score, part, staffIdx, voiceIdx, index)
    if (!events.length) {
      if (pending) out.push(`第 ${pending.at} 小节的连线 ~ 后面是整小节休止，连不上`)
      pending = null
      continue
    }
    for (const event of events) {
      if (pending) {
        const midis = event.t === 'n' ? event.pitches.map(midiOf) : []
        const missing = pending.midis.filter((m) => !midis.includes(m))
        if (missing.length) out.push(`第 ${pending.at} 小节的连线 ~ 后面不是同一个音高（连线只能连同音高的音）`)
      }
      pending = event.tie && event.t === 'n' ? { midis: event.pitches.map(midiOf), at: numberOf(score, index) } : null
    }
  }
  return out.slice(0, 5)
}

// ── 和弦标记 ────────────────────────────────────────────────────────────

export function writeChords(score, args) {
  const { part } = findPart(score, args.part)
  const bars = splitBars(args.chords)
  if (!bars.length) fail('chords 是空的：每小节的和弦用 | 分开，例如 "C | Am | F G7 | C"')
  const start = indexOf(score, args.start ?? firstNumber(score), '起始小节', { allowAppend: true })
  const end = start + bars.length - 1
  if (end + 1 > MAX_MEASURES) fail(`乐谱最多 ${MAX_MEASURES} 小节`)
  const errors = []
  const result = []
  bars.forEach((bar, k) => {
    const index = start + k
    const capacity = index < score.meas.length ? capacityAt(score, index) : measureTicks(timeAt(score, score.meas.length - 1))
    try {
      if (bar === '%') {
        result.push({ index, same: true })
        return
      }
      if (bar === '-' || bar === '') {
        result.push({ index, list: [] })
        return
      }
      const tokens = bar.split(/\s+/)
      const anyAt = tokens.some((t) => t.includes('@'))
      const list = tokens.map((token, i) => {
        const [sym, beatText] = token.split('@')
        const chord = parseChordSymbol(sym)
        if (!chord) throw new ScoreError(`认不出和弦「${sym}」。根音 A–G（可加 # 或 b），后缀如 m 7 maj7 m7 dim aug sus4 sus2 6 9 add9 m7b5，斜线低音 C/E，无和弦 N.C.`)
        let at
        if (beatText !== undefined) {
          const beat = Number(beatText)
          if (!Number.isFinite(beat) || beat < 1) throw new ScoreError(`「${token}」：@ 后面写第几拍（从 1 开始，四分音符算 1 拍，可以写 2.5）`)
          at = Math.round((beat - 1) * DIV)
        } else if (anyAt) {
          if (i !== 0) throw new ScoreError(`「${bar}」：用了 @ 就给每个和弦都写上拍位（第一个可以省，默认第 1 拍）`)
          at = 0
        } else {
          at = (capacity * i) / tokens.length
          if (!Number.isInteger(at)) throw new ScoreError(`「${bar}」：${tokens.length} 个和弦平分不了这一小节，用 @ 写拍位，例如 C@1 G@3`)
        }
        if (at >= capacity) throw new ScoreError(`「${token}」：这一小节只有 ${beatsText(capacity)} 拍`)
        return { s: chordText(chord), at }
      })
      list.sort((a, b) => a.at - b.at)
      result.push({ index, list })
    } catch (error) {
      if (!(error instanceof ScoreError)) throw error
      errors.push({ 小节: numberOf(score, index), 错误: error.message })
    }
  })
  if (errors.length) fail(`有 ${errors.length} 个小节的和弦写法不对，这次都没写进去`, { 出错的小节: errors.slice(0, 12) })
  if (end + 1 > score.meas.length) extendTo(score, end + 1)
  for (const item of result) {
    part.chords[item.index] = item.same ? (part.chords[item.index - 1] ?? []).map((c) => ({ ...c })) : item.list
  }
  return { from: numberOf(score, start), to: numberOf(score, end) }
}

/** 一小节的和弦 → 写法（第 1 拍的省掉 @，其余写 @拍位；能原样传回 write-chords） */
export function chordsText(list) {
  if (!list?.length) return ''
  return list.map((c) => (c.at === 0 ? c.s : `${c.s}@${Math.round((c.at / DIV + 1) * 1000) / 1000}`)).join(' ')
}

// ── 歌词 ────────────────────────────────────────────────────────────────

const CJK = /[\u3400-\u9fff\uf900-\ufaff]/
const CJK_UNIT = /[\u3400-\u9fff\uf900-\ufaff][，。！？、；：,.!?…”’」』）)]*|[^\u3400-\u9fff\uf900-\ufaff]+/g

/** 歌词 → 音节：中文一字一个；英文按空格分词、- 分音节；单独的 _ 表示这个音不配字（拖腔） */
export function splitLyrics(input) {
  const out = []
  for (const word of String(input ?? '').trim().split(/\s+/).filter(Boolean)) {
    if (word === '_') {
      out.push({ skip: true })
      continue
    }
    if (CJK.test(word)) {
      for (const unit of word.match(CJK_UNIT) ?? []) out.push({ text: unit, syllabic: 'single' })
      continue
    }
    const pieces = word.split('-').filter(Boolean)
    if (pieces.length <= 1) {
      out.push({ text: pieces[0] ?? word, syllabic: 'single' })
      continue
    }
    pieces.forEach((piece, i) => out.push({ text: piece, syllabic: i === 0 ? 'begin' : i === pieces.length - 1 ? 'end' : 'middle' }))
  }
  return out
}

/** 能配字的音：声部 1 的音符，连线连过来的不算 */
function lyricSlots(score, part, staffIdx, fromIndex, toIndex) {
  const slots = []
  let tiedFrom = null
  for (let index = 0; index <= toIndex; index += 1) {
    const events = eventsAt(score, part, staffIdx, 0, index)
    if (!events.length) tiedFrom = null
    events.forEach((event, eventIdx) => {
      const continued = tiedFrom && event.t === 'n' && tiedFrom.every((m) => event.pitches.map(midiOf).includes(m))
      if (index >= fromIndex && event.t === 'n' && !continued) slots.push({ index, eventIdx })
      tiedFrom = event.t === 'n' && event.tie ? event.pitches.map(midiOf) : null
    })
  }
  return slots
}

/**
 * 每个声部每行谱表的歌词分布：Map(`${staffIdx}:${index}:${eventIdx}`) → [{ verse, text, syllabic }]
 * 同一段（verse）的多个片段按起始小节排，每个片段一直配到下一个片段开始。
 */
export function lyricMap(score, part) {
  const map = new Map()
  const stats = []
  const groups = new Map()
  for (const seg of part.lyrics) {
    const key = `${seg.staff}:${seg.verse}`
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(seg)
  }
  for (const segs of groups.values()) {
    segs.sort((a, b) => a.start - b.start)
    segs.forEach((seg, i) => {
      const staffIdx = seg.staff - 1
      if (staffIdx >= part.staves.length || seg.start >= score.meas.length) return
      const until = i + 1 < segs.length ? segs[i + 1].start - 1 : score.meas.length - 1
      const slots = lyricSlots(score, part, staffIdx, seg.start, until)
      const syllables = splitLyrics(seg.text)
      let s = 0
      let lastIndex = seg.start
      for (const slot of slots) {
        if (s >= syllables.length) break
        const syl = syllables[s]
        s += 1
        lastIndex = slot.index
        if (syl.skip) continue
        const key = `${staffIdx}:${slot.index}:${slot.eventIdx}`
        if (!map.has(key)) map.set(key, [])
        map.get(key).push({ verse: seg.verse, text: syl.text, syllabic: syl.syllabic })
      }
      stats.push({ seg, placed: Math.min(s, syllables.length), total: syllables.length, slots: slots.length, lastIndex })
    })
  }
  return { map, stats }
}

export function setLyrics(score, args) {
  const { part } = findPart(score, args.part)
  const staffIdx = staffOf(part, args.staff)
  const verse = intArg(args.verse, 1, 1, 6, '第几段歌词（verse）')
  const lyricText = String(args.text ?? '').trim()
  if (args.clear) {
    part.lyrics = part.lyrics.filter((seg) => !(seg.staff === staffIdx + 1 && seg.verse === verse))
    if (!lyricText) return { cleared: true }
  }
  const start = indexOf(score, args.start ?? firstNumber(score), '起始小节')
  part.lyrics = part.lyrics.filter((seg) => !(seg.staff === staffIdx + 1 && seg.verse === verse && seg.start === start))
  if (!lyricText) return { removed: true, from: numberOf(score, start) }
  if (lyricText.length > 4000) fail('一次最多 4000 个字的歌词')
  const seg = { staff: staffIdx + 1, verse, start, text: lyricText }
  part.lyrics.push(seg)
  const { stats } = lyricMap(score, part)
  const stat = stats.find((s) => s.seg === seg)
  const warnings = []
  if (stat && stat.total > stat.placed) warnings.push(`歌词比音符多：${stat.total} 个音节只配上了 ${stat.placed} 个（音符不够，多出的没显示）`)
  return { from: numberOf(score, start), to: numberOf(score, stat?.lastIndex ?? start), syllables: stat?.total ?? 0, placed: stat?.placed ?? 0, warnings }
}

// ── 小节设置 ────────────────────────────────────────────────────────────

const BARLINES = new Set(['none', 'double', 'final', 'dashed'])

/** 拍号变了以后，from 起到下一个拍号变化之前，哪些小节的内容对不上 */
function mismatchedAfterTime(score, fromIndex, newTime) {
  const bad = new Set()
  for (let index = fromIndex; index < score.meas.length; index += 1) {
    if (index > fromIndex && score.meas[index].time) break
    if (index === 0 && score.pickup) continue
    const capacity = measureTicks(newTime)
    for (const part of score.parts) {
      for (const staff of part.staves) {
        for (const voice of staff.voices) {
          const raw = voice[index]
          if (!raw) continue
          try {
            parseMeasure(raw, capacity)
          } catch {
            bad.add(index)
          }
        }
      }
    }
  }
  return [...bad].sort((a, b) => a - b)
}

export function setMeasures(score, args) {
  const from = indexOf(score, args.from ?? firstNumber(score), '起始小节')
  const to = args.to === undefined || args.to === null || args.to === '' ? from : indexOf(score, args.to, '结束小节')
  if (to < from) fail('to 不能比 from 小')
  const done = []
  const m = score.meas[from]
  if (args.key !== undefined && args.key !== null) {
    if (args.key === '' || args.key === 'none') {
      if (from === 0) fail('第一小节必须有调号，换一个调就行')
      delete m.key
      done.push('去掉调号变化')
    } else {
      m.key = keyArg(args.key)
      done.push(`调号 ${keyText(m.key)}`)
    }
  }
  if (args.time !== undefined && args.time !== null) {
    if (args.time === '' || args.time === 'none') {
      if (from === 0) fail('第一小节必须有拍号')
      const prev = timeAt(score, from - 1)
      const bad = mismatchedAfterTime(score, from, prev)
      if (bad.length && !args.clear) fail(`去掉拍号变化后第 ${bad.map((i) => numberOf(score, i)).join('、')} 小节时值对不上。加 clear=true 清空这些小节，或先改写它们`)
      for (const index of bad) clearIndex(score, index)
      delete m.time
      done.push('去掉拍号变化')
    } else {
      const time = timeArg(args.time)
      const bad = mismatchedAfterTime(score, from, time)
      if (bad.length && !args.clear) {
        fail(`第 ${bad.map((i) => numberOf(score, i)).slice(0, 20).join('、')} 小节已经写了音符，按 ${timeText(time)} 时值对不上。加 clear=true 会清空这些小节再改拍号（之后重写）`)
      }
      for (const index of bad) clearIndex(score, index)
      m.time = time
      done.push(`拍号 ${timeText(time)}${bad.length ? `（清空了 ${bad.length} 个小节）` : ''}`)
    }
  }
  if (args.tempo !== undefined && args.tempo !== null && args.tempo !== '') {
    if (Number(args.tempo) === 0) {
      if (from === 0) fail('第一小节必须有速度')
      delete m.tempo
      done.push('去掉速度变化')
    } else {
      const bpm = intArg(args.tempo, 90, 20, 320, '速度')
      const tempoText = args.tempoText !== undefined ? text(args.tempoText, 30) : m.tempo?.text
      m.tempo = { bpm, ...(tempoText ? { text: tempoText } : {}) }
      done.push(`速度 ${bpm}${tempoText ? ` ${tempoText}` : ''}`)
    }
  } else if (args.tempoText !== undefined) {
    const tempoText = text(args.tempoText, 30)
    if (m.tempo) {
      // 这一小节本来就有速度（第一小节一定有）：文字跟着节拍器记号一起显示
      const { text: _old, ...rest } = m.tempo
      m.tempo = { ...rest, ...(tempoText ? { text: tempoText } : {}) }
    } else if (tempoText) {
      // 只有文字（rit.、a tempo、accel.）：不重复节拍器记号，速度数值不变
      m.tempoText = tempoText
    } else {
      delete m.tempoText
    }
    done.push(`速度文字 ${tempoText || '（去掉）'}`)
  }
  if (args.rehearsal !== undefined) {
    const value = text(args.rehearsal, 20)
    if (value) m.rehearsal = value
    else delete m.rehearsal
    done.push(value ? `排练号 ${value}` : '去掉排练号')
  }
  if (args.text !== undefined) {
    const value = text(args.text, 60)
    if (value) m.text = value
    else delete m.text
    done.push(value ? `文字「${value}」` : '去掉文字')
  }
  if (args.barline !== undefined && args.barline !== '') {
    if (!BARLINES.has(args.barline)) fail('barline 只能是 none / double / final / dashed')
    const target = score.meas[to]
    if (args.barline === 'none') delete target.barline
    else target.barline = args.barline
    done.push(`第 ${numberOf(score, to)} 小节末尾 ${args.barline === 'none' ? '普通小节线' : args.barline}`)
  }
  if (args.repeat !== undefined && args.repeat !== '') {
    const r = args.repeat
    if (!['start', 'end', 'both', 'none'].includes(r)) fail('repeat 只能是 start / end / both / none')
    if (r === 'none') {
      for (let i = from; i <= to; i += 1) {
        delete score.meas[i].repeatStart
        delete score.meas[i].repeatEnd
      }
    }
    if (r === 'start' || r === 'both') score.meas[from].repeatStart = true
    if (r === 'end' || r === 'both') score.meas[to].repeatEnd = true
    done.push(r === 'none' ? '去掉反复记号' : `反复 ${r === 'both' ? `${numberOf(score, from)}–${numberOf(score, to)}` : r === 'start' ? `从第 ${numberOf(score, from)} 小节开始` : `到第 ${numberOf(score, to)} 小节结束`}`)
  }
  if (args.ending !== undefined) {
    const value = String(args.ending ?? '').replace(/\s+/g, '')
    if (value && !/^\d(,\d){0,3}$/.test(value)) fail('ending 写跳房子的编号，例如 "1"、"2"、"1,2"；空字符串去掉')
    for (let i = from; i <= to; i += 1) {
      if (value) score.meas[i].ending = value
      else delete score.meas[i].ending
    }
    done.push(value ? `第 ${value} 房子（${numberOf(score, from)}–${numberOf(score, to)}）` : '去掉跳房子')
  }
  if (!done.length) fail('没有要改的项：可以改 key、time、tempo、tempoText、rehearsal、text、barline、repeat、ending')
  return { from: numberOf(score, from), to: numberOf(score, to), done }
}

function clearIndex(score, index) {
  for (const part of score.parts) for (const staff of part.staves) for (const voice of staff.voices) voice[index] = ''
}

// ── 增删复制小节 ────────────────────────────────────────────────────────

function spliceAll(score, index, removeCount, insertCount) {
  score.meas.splice(index, removeCount, ...emptyArray(insertCount, () => ({})))
  for (const part of score.parts) {
    for (const staff of part.staves) for (const voice of staff.voices) voice.splice(index, removeCount, ...emptyArray(insertCount, ''))
    part.chords.splice(index, removeCount, ...emptyArray(insertCount, () => []))
  }
}

export function editMeasures(score, args) {
  const action = args.action
  if (action === 'insert') {
    const count = intArg(args.count, 1, 1, 100, '插入的小节数')
    const at = indexOf(score, args.at ?? lastNumber(score) + 1, '插入位置', { allowAppend: true })
    if (at === 0 && score.pickup) fail('弱起小节前面不能插小节')
    if (score.meas.length + count > MAX_MEASURES) fail(`乐谱最多 ${MAX_MEASURES} 小节`)
    // 插在第一小节前面：调号拍号速度留在新的第一小节
    if (at === 0) {
      const head = score.meas[0]
      spliceAll(score, 0, 0, count)
      score.meas[0] = { key: head.key, time: head.time, tempo: head.tempo }
      delete head.key
      delete head.time
      delete head.tempo
    } else {
      spliceAll(score, at, 0, count)
    }
    for (const part of score.parts) for (const seg of part.lyrics) if (seg.start >= at) seg.start += count
    return { done: `在第 ${numberOf(score, at)} 小节处插入了 ${count} 个空小节`, from: numberOf(score, at), to: numberOf(score, at + count - 1), measures: score.meas.length }
  }
  if (action === 'delete') {
    const from = indexOf(score, args.from, '起始小节')
    const to = args.to === undefined || args.to === null || args.to === '' ? from : indexOf(score, args.to, '结束小节')
    if (to < from) fail('to 不能比 from 小')
    const count = to - from + 1
    if (count >= score.meas.length) fail('不能把小节全删掉（至少留一小节）')
    // 删掉的那几小节里最后的调号 / 拍号 / 速度变化，挪到删完后接上来的那一小节（不然后面的拍子全乱）
    const carry = {}
    for (const name of ['key', 'time', 'tempo']) {
      for (let i = from; i <= to; i += 1) if (score.meas[i][name] !== undefined) carry[name] = score.meas[i][name]
    }
    const firstNumberBefore = numberOf(score, from)
    const removedPickup = from === 0 && score.pickup
    spliceAll(score, from, count, 0)
    if (removedPickup) score.pickup = 0
    const next = score.meas[from]
    if (next) for (const [name, value] of Object.entries(carry)) if (next[name] === undefined) next[name] = value
    for (const part of score.parts) {
      part.lyrics = part.lyrics
        .map((seg) => (seg.start > to ? { ...seg, start: seg.start - count } : seg.start >= from ? { ...seg, start: from } : seg))
        .filter((seg) => seg.start < score.meas.length)
    }
    return { done: `删掉了第 ${firstNumberBefore}${count > 1 ? `–${firstNumberBefore + count - 1}` : ''} 小节`, measures: score.meas.length }
  }
  if (action === 'copy') {
    const from = indexOf(score, args.from, '起始小节')
    const to = args.to === undefined || args.to === null || args.to === '' ? from : indexOf(score, args.to, '结束小节')
    if (to < from) fail('to 不能比 from 小')
    const at = indexOf(score, args.at, '复制到', { allowAppend: true })
    const count = to - from + 1
    if (at + count > MAX_MEASURES) fail(`乐谱最多 ${MAX_MEASURES} 小节`)
    const parts = args.part ? [findPart(score, args.part).part] : score.parts
    // 先拷贝源内容（目标和源重叠时也对）
    const snapshot = parts.map((part) => ({
      part,
      staves: part.staves.map((staff) => staff.voices.map((voice) => voice.slice(from, to + 1))),
      chords: part.chords.slice(from, to + 1).map((list) => list.map((c) => ({ ...c })))
    }))
    const capacities = []
    for (let k = 0; k < count; k += 1) capacities.push(capacityAt(score, from + k))
    if (at + count > score.meas.length) extendTo(score, at + count)
    const mismatch = []
    for (let k = 0; k < count; k += 1) if (capacityAt(score, at + k) !== capacities[k]) mismatch.push(numberOf(score, at + k))
    if (mismatch.length) fail(`目标小节 ${mismatch.join('、')} 的拍号和源小节不一样，不能直接复制`)
    for (const item of snapshot) {
      item.staves.forEach((voices, s) => voices.forEach((list, v) => list.forEach((value, k) => (item.part.staves[s].voices[v][at + k] = value))))
      item.chords.forEach((list, k) => (item.part.chords[at + k] = list))
    }
    return { done: `把第 ${numberOf(score, from)}–${numberOf(score, to)} 小节复制到第 ${numberOf(score, at)}–${numberOf(score, at + count - 1)} 小节`, from: numberOf(score, at), to: numberOf(score, at + count - 1), measures: score.meas.length }
  }
  if (action === 'clear') {
    const from = indexOf(score, args.from, '起始小节')
    const to = args.to === undefined || args.to === null || args.to === '' ? from : indexOf(score, args.to, '结束小节')
    if (to < from) fail('to 不能比 from 小')
    const targets = args.part ? [findPart(score, args.part).part] : score.parts
    for (const part of targets) {
      const staves = args.staff ? [staffOf(part, args.staff)] : part.staves.map((_, i) => i)
      for (const s of staves) {
        const voices = args.voice ? [intArg(args.voice, 1, 1, 2, '声部（voice）') - 1] : [0, 1]
        for (const v of voices) for (let i = from; i <= to; i += 1) part.staves[s].voices[v][i] = ''
      }
    }
    return { done: `清空了第 ${numberOf(score, from)}–${numberOf(score, to)} 小节的音符`, from: numberOf(score, from), to: numberOf(score, to) }
  }
  fail('action 只能是 insert / delete / copy / clear')
}

// ── 移调 ────────────────────────────────────────────────────────────────

export function transposeScore(score, args) {
  const semitones = intArg(args.semitones, 0, -36, 36, '移调的半音数')
  if (!semitones) fail('semitones 不能是 0：升高写正数（2 = 升大二度），降低写负数（-12 = 降八度）')
  const wholeRange = (args.from === undefined || args.from === null || args.from === '') && (args.to === undefined || args.to === null || args.to === '')
  const from = wholeRange ? 0 : indexOf(score, args.from ?? firstNumber(score), '起始小节')
  const to = wholeRange ? score.meas.length - 1 : args.to === undefined || args.to === null || args.to === '' ? score.meas.length - 1 : indexOf(score, args.to, '结束小节')
  if (to < from) fail('to 不能比 from 小')
  const parts = args.part ? [findPart(score, args.part).part] : score.parts
  const plan = transposePlan(keyAt(score, from), semitones)
  const changeKeys = wholeRange && !args.part && Math.abs(semitones) % 12 !== 0
  // 先全部算好再写回：中途出错不留半截
  const updates = []
  for (const part of parts) {
    part.staves.forEach((staff, s) =>
      staff.voices.forEach((voice, v) => {
        for (let i = from; i <= to; i += 1) {
          if (!voice[i]) continue
          const events = parseMeasure(voice[i], capacityAt(score, i))
          for (const event of events) {
            if (event.t !== 'n') continue
            event.pitches = event.pitches.map((p) => {
              const q = transposePitch(p, plan.diatonic, plan.chromatic)
              if (q.octave < 0 || q.octave > 9) fail(`移完以后第 ${numberOf(score, i)} 小节有音超出了 C0–B9`)
              return q
            })
          }
          updates.push(() => (part.staves[s].voices[v][i] = formatMeasure(events)))
        }
      })
    )
    for (let i = from; i <= to; i += 1) {
      const list = part.chords[i]
      if (!list?.length) continue
      const moved = list.map((c) => {
        const chord = parseChordSymbol(c.s)
        if (!chord || chord.none) return c
        return {
          ...c,
          s: chordText({ ...chord, root: transposeStep(chord.root, plan.diatonic, plan.chromatic), bass: chord.bass ? transposeStep(chord.bass, plan.diatonic, plan.chromatic) : null })
        }
      })
      updates.push(() => (part.chords[i] = moved))
    }
  }
  for (const apply of updates) apply()
  const keys = []
  if (changeKeys) {
    for (const m of score.meas) {
      if (!m.key) continue
      const next = transposePlan(m.key, semitones).key
      m.key = next
      keys.push(keyText(next))
    }
  }
  return {
    done: `${wholeRange ? '整首' : `第 ${numberOf(score, from)}–${numberOf(score, to)} 小节`}${args.part ? `「${parts[0].name}」` : ''}${semitones > 0 ? '升高' : '降低'} ${Math.abs(semitones)} 个半音`,
    keys: keys.length ? `调号改成 ${keys.join('、')}` : wholeRange || Math.abs(semitones) % 12 === 0 ? undefined : '只移了一部分，调号没改（需要时用 set-measures 改调号）'
  }
}

// ── 声部 ────────────────────────────────────────────────────────────────

export function editParts(score, args) {
  const action = args.action
  if (action === 'add') {
    if (score.parts.length >= MAX_PARTS) fail(`声部最多 ${MAX_PARTS} 个`)
    const part = makePart(score, { name: args.name, instrument: args.instrument ?? 'piano' })
    const position = intArg(args.position, score.parts.length + 1, 1, score.parts.length + 1, '位置')
    score.parts.splice(position - 1, 0, part)
    return { done: `加了声部「${part.name}」（第 ${position} 个，${instrumentInfo(part.instrument).label}）`, part: position }
  }
  const { part, index } = findPart(score, args.part)
  if (action === 'remove') {
    if (score.parts.length <= 1) fail('至少要留一个声部')
    score.parts.splice(index, 1)
    return { done: `删掉了声部「${part.name}」` }
  }
  if (action === 'rename') {
    const name = text(args.name, 30)
    if (!name) fail('name 不能是空的')
    const old = part.name
    part.name = name
    return { done: `声部「${old}」改名为「${name}」` }
  }
  if (action === 'instrument') {
    const id = instrumentArg(args.instrument)
    const info = instrumentInfo(id)
    const oldInfo = instrumentInfo(part.instrument)
    const warnings = []
    if (info.clefs.length < part.staves.length) {
      const dropped = part.staves.slice(info.clefs.length).some((staff) => staff.voices.some((voice) => voice.some(Boolean)))
      if (dropped) warnings.push(`${info.label}只有一行谱表，原来下面那行的音符删掉了（要保留就先 edit-parts add 一个声部，用 edit-measures copy 拷过去）`)
      part.staves = part.staves.slice(0, info.clefs.length)
      part.lyrics = part.lyrics.filter((seg) => seg.staff <= info.clefs.length)
    }
    while (part.staves.length < info.clefs.length) part.staves.push({ voices: [emptyArray(score.meas.length, ''), emptyArray(score.meas.length, '')] })
    if (part.name === oldInfo.label) part.name = info.label
    part.instrument = id
    const ranges = []
    part.staves.forEach((staff, s) => {
      const list = []
      for (let i = 0; i < score.meas.length; i += 1) list.push({ index: i, events: eventsAt(score, part, s, 0, i) })
      ranges.push(...rangeWarnings(score, part, list))
    })
    return { done: `「${part.name}」换成${info.label}`, warnings: [...warnings, ...ranges] }
  }
  if (action === 'move') {
    const position = intArg(args.position, 1, 1, score.parts.length, '位置')
    score.parts.splice(index, 1)
    score.parts.splice(position - 1, 0, part)
    return { done: `「${part.name}」挪到第 ${position} 个` }
  }
  fail('action 只能是 add / remove / rename / instrument / move')
}

export function setInfo(score, args) {
  const done = []
  if (args.title !== undefined) {
    score.title = text(args.title, 60) || '未命名乐谱'
    done.push(`曲名「${score.title}」`)
  }
  if (args.composer !== undefined) {
    score.composer = text(args.composer, 40)
    done.push(`作曲「${score.composer}」`)
  }
  if (args.lyricist !== undefined) {
    score.lyricist = text(args.lyricist, 40)
    done.push(`作词「${score.lyricist}」`)
  }
  if (!done.length) fail('没有要改的项：title、composer、lyricist')
  return { done: done.join('，') }
}

// ── 读 ──────────────────────────────────────────────────────────────────

const utf8Length = (value) => new TextEncoder().encode(value).byteLength

function tempoDisplay(tempo, time) {
  return `${isCompound(time) ? '附点四分' : '四分'}音符 = ${tempo.bpm}${tempo.text ? ` ${tempo.text}` : ''}`
}

/** 小节属性变化（第一小节以外）的一行说明 */
function changeLines(score) {
  const out = []
  score.meas.forEach((m, i) => {
    const n = numberOf(score, i)
    const bits = []
    if (i > 0 && m.key) bits.push(`调 ${keyText(m.key)}`)
    if (i > 0 && m.time) bits.push(`拍号 ${timeText(m.time)}`)
    if (i > 0 && m.tempo) bits.push(`速度 ${m.tempo.bpm}${m.tempo.text ? ` ${m.tempo.text}` : ''}`)
    if (i === 0 && m.tempo?.text) bits.push(`速度文字 ${m.tempo.text}`)
    if (m.tempoText) bits.push(`速度文字 ${m.tempoText}`)
    if (m.rehearsal) bits.push(`排练号 ${m.rehearsal}`)
    if (m.text) bits.push(`文字 ${m.text}`)
    if (m.repeatStart) bits.push('反复开始')
    if (m.repeatEnd) bits.push('反复结束')
    if (m.ending) bits.push(`第 ${m.ending} 房子`)
    if (m.barline) bits.push(`小节线 ${m.barline}`)
    if (bits.length) out.push(`${n}: ${bits.join('，')}`)
  })
  return out
}

export function scoreSummary(score) {
  const first = score.meas[0]
  return {
    曲名: score.title,
    ...(score.composer ? { 作曲: score.composer } : {}),
    ...(score.lyricist ? { 作词: score.lyricist } : {}),
    调: `${keyText(first.key)}（${keyLabel(first.key)}）`,
    拍号: timeText(first.time),
    速度: tempoDisplay(first.tempo, first.time),
    小节: `第 ${firstNumber(score)}–${lastNumber(score)} 小节${score.pickup ? `（第 0 小节是弱起，${beatsText(score.pickup)} 拍）` : ''}`,
    声部: score.parts.map((p, i) => `${i + 1} ${p.name}（${p.instrument}${p.staves.length > 1 ? '，上下两行谱表' : ''}）`)
  }
}

export function readScore(score, args = {}) {
  const from = indexOf(score, args.from ?? firstNumber(score), '起始小节')
  const to = args.to === undefined || args.to === null || args.to === '' ? score.meas.length - 1 : indexOf(score, args.to, '结束小节')
  const parts = args.part ? [findPart(score, args.part)] : score.parts.map((part, index) => ({ part, index }))
  const budget = 5600
  const out = { ...scoreSummary(score) }
  const changes = changeLines(score)
  if (changes.length) out.变化 = changes.slice(0, 40)
  const content = {}
  const chords = {}
  let used = utf8Length(JSON.stringify(out))
  let last = from - 1
  const lines = []
  for (const { part, index } of parts) {
    part.staves.forEach((staff, s) => {
      staff.voices.forEach((voice, v) => {
        if (v === 1 && !voice.slice(from, to + 1).some(Boolean)) return
        lines.push({ key: `${index + 1} ${part.name}${part.staves.length > 1 ? (s === 0 ? ' 上' : ' 下') : ''}${v === 1 ? ' voice2' : ''}`, voice })
      })
    })
    if (part.chords.slice(from, to + 1).some((list) => list.length)) lines.push({ key: `${index + 1} ${part.name}`, chords: part.chords })
  }
  // 按小节往后加，一小节的所有行一起加，超预算就停
  for (let i = from; i <= to; i += 1) {
    const add = []
    let size = 0
    for (const line of lines) {
      const value = line.chords ? chordsText(line.chords[i]) : line.voice[i] || 'R'
      if (line.chords && !value) continue
      const entry = `${numberOf(score, i)}: ${value}`
      add.push({ line, entry })
      size += utf8Length(entry) + 6
    }
    if (used + size > budget && i > from) break
    used += size
    last = i
    for (const { line, entry } of add) {
      const target = line.chords ? chords : content
      if (!target[line.key]) target[line.key] = []
      target[line.key].push(entry)
    }
  }
  out.内容 = content
  if (Object.keys(chords).length) out.和弦 = chords
  const lyrics = []
  for (const { part, index } of parts) {
    for (const seg of part.lyrics) {
      if (seg.start > last) continue
      lyrics.push(`${index + 1} ${part.name}${part.staves.length > 1 ? ` 第${seg.staff}行` : ''} 第${seg.verse}段 从第${numberOf(score, seg.start)}小节: ${seg.text.slice(0, 300)}`)
    }
  }
  if (lyrics.length) out.歌词 = lyrics.slice(0, 12)
  out.列出的小节 = `${numberOf(score, from)}–${numberOf(score, last)}`
  if (last < to) out.后面还有 = `第 ${numberOf(score, last + 1)}–${numberOf(score, to)} 小节没列出（太长），用 from=${numberOf(score, last + 1)} 接着读`
  out.写法 = '每行「小节号: 内容」，R = 整小节休止，写法同 write-measures'
  return out
}

/** 整份乐谱的检查：连线没接上、歌词溢出、空声部 */
export function checkScore(score) {
  const issues = []
  for (const part of score.parts) {
    part.staves.forEach((staff, s) => {
      staff.voices.forEach((voice, v) => {
        if (!voice.some(Boolean)) return
        issues.push(...tieWarnings(score, part, s, v, 0, score.meas.length - 1))
      })
    })
    if (!part.staves.some((staff) => staff.voices.some((voice) => voice.some(Boolean)))) issues.push(`声部「${part.name}」还是空的`)
    const { stats } = lyricMap(score, part)
    for (const stat of stats) if (stat.total > stat.placed) issues.push(`「${part.name}」第 ${stat.seg.verse} 段歌词有 ${stat.total - stat.placed} 个音节没配上音符`)
  }
  return issues.slice(0, 12)
}

/** 音符总数（面板和结果里用） */
export function noteCount(score) {
  let n = 0
  for (const part of score.parts) {
    part.staves.forEach((staff, s) =>
      staff.voices.forEach((voice, v) =>
        voice.forEach((raw, i) => {
          if (!raw) return
          for (const event of eventsAt(score, part, s, v, i)) if (event.t === 'n') n += 1
        })
      )
    )
  }
  return n
}

export { INSTRUMENT_IDS, eventTicks }
