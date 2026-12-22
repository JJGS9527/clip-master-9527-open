/**
 * 乐谱 → MusicXML 4.0（score-partwise）。面板用它渲染（OpenSheetMusicDisplay），导出给 MuseScore 也是它：
 * 看到的和导出的是同一份文件。
 *
 * 程序替 AI 做的记谱细节：
 * - 临时记号：按调号和本小节前面的音自动决定显示 #、b 还是还原号（AI 只写实际音高）；
 * - 符杠：按拍号分组（4/4 的八分音符两拍一组，十六分一拍一组，6/8 三个八分一组）；
 * - 连线、圆滑线、连音、力度、渐强渐弱、奏法、歌词、和弦名、反复和跳房子；
 * - 移调乐器换成记谱音高并写 <transpose>，调号跟着移。
 */
import { instrumentInfo } from './instruments.mjs'
import { eventTicks } from './notation.mjs'
import { capacityAt, keyAt, lyricMap, numberOf, timeAt } from './score.mjs'
import {
  DIV,
  DUR_NAMES,
  beamLevel,
  isCompound,
  keyAlters,
  measureTicks,
  midiOf,
  parseChordSymbol,
  transposeKey,
  transposePitch,
  transposeStep
} from './theory.mjs'
import { parseMeasure } from './notation.mjs'

const esc = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

const ACCIDENTAL = { '-2': 'flat-flat', '-1': 'flat', 0: 'natural', 1: 'sharp', 2: 'double-sharp' }
const ARTIC = { stacc: '<staccato/>', acc: '<accent/>', ten: '<tenuto/>', marc: '<strong-accent type="up"/>' }

// ── 符杠 ────────────────────────────────────────────────────────────────

function beamUnit(time) {
  if (isCompound(time)) return (DIV * 3) / 2
  if (time.beatType === 8) return time.beats <= 3 ? measureTicks(time) : DIV
  if (time.beatType === 2) return DIV * 2
  if (time.beatType === 16) return DIV
  return DIV
}

/** 每个事件的符杠：返回数组，每项是 [level1, level2, level3] 的 begin / continue / end / forward hook / backward hook */
function computeBeams(events, starts, time) {
  const unit = beamUnit(time)
  const levels = events.map((e) => (e.t === 'n' ? beamLevel(e.dur) : 0))
  const runs = []
  let run = []
  const close = () => {
    if (run.length >= 2) runs.push(run)
    run = []
  }
  events.forEach((event, i) => {
    const start = starts[i]
    const end = start + eventTicks(event, 0)
    const group = Math.floor(start / unit)
    const fits = end <= (group + 1) * unit
    if (!levels[i] || !fits) {
      close()
      return
    }
    if (run.length) {
      const prev = run[run.length - 1]
      const sameGroup = Math.floor(starts[prev] / unit) === group
      const sameTuplet = (events[prev].tup?.id ?? 0) === (event.tup?.id ?? 0) || !events[prev].tup || !event.tup
      if (!sameGroup || !sameTuplet) close()
    }
    run.push(i)
  })
  close()
  // 4/4：两拍都是整齐的八分音符时，两拍连成一组（常见写法）
  if (time.beats === 4 && time.beatType === 4 && !time.symbol) {
    for (let r = 0; r + 1 < runs.length; r += 1) {
      const a = runs[r]
      const b = runs[r + 1]
      const plain = (list) => list.length === 2 && list.every((i) => events[i].dur === 'e' && !events[i].dots && !events[i].tup)
      const aStart = starts[a[0]]
      if (plain(a) && plain(b) && (aStart === 0 || aStart === DIV * 2) && starts[b[0]] === aStart + DIV) {
        runs.splice(r, 2, [...a, ...b])
      }
    }
  }
  const out = events.map(() => null)
  for (const list of runs) {
    list.forEach((i, k) => {
      const beams = []
      for (let level = 1; level <= levels[i]; level += 1) {
        if (level === 1) {
          beams.push(k === 0 ? 'begin' : k === list.length - 1 ? 'end' : 'continue')
          continue
        }
        const prev = k > 0 && levels[list[k - 1]] >= level
        const next = k < list.length - 1 && levels[list[k + 1]] >= level
        if (prev && next) beams.push('continue')
        else if (prev) beams.push('end')
        else if (next) beams.push('begin')
        else beams.push(k === 0 ? 'forward hook' : 'backward hook')
      }
      out[i] = beams
    })
  }
  return out
}

// ── 填休止（弱起小节没写内容时） ────────────────────────────────────────

function restsFor(ticks) {
  const out = []
  let left = ticks
  for (const [dur, dots] of [['w', 0], ['h', 1], ['h', 0], ['q', 1], ['q', 0], ['e', 1], ['e', 0], ['s', 1], ['s', 0], ['t', 0]]) {
    const base = { w: 4, h: 2, q: 1, e: 0.5, s: 0.25, t: 0.125 }[dur] * DIV
    const t = dots ? (base * 3) / 2 : base
    while (left >= t) {
      out.push({ t: 'r', dur, dots })
      left -= t
    }
  }
  return out
}

// ── 主体 ────────────────────────────────────────────────────────────────

/** 移调乐器的 <transpose>（记谱 → 实际：反方向） */
function transposeXml(tr) {
  if (!tr) return ''
  const octaves = Math.floor(tr.diatonic / 7)
  const diatonic = tr.diatonic - octaves * 7
  const chromatic = tr.chromatic - octaves * 12
  return `<transpose><diatonic>${-diatonic}</diatonic><chromatic>${-chromatic}</chromatic>${octaves ? `<octave-change>${-octaves}</octave-change>` : ''}</transpose>`
}

function clefXml(clef, number) {
  return `<clef number="${number}"><sign>${clef.sign}</sign><line>${clef.line}</line>${clef.octave ? `<clef-octave-change>${clef.octave}</clef-octave-change>` : ''}</clef>`
}

function keyXml(key) {
  return `<key><fifths>${key.fifths}</fifths><mode>${key.mode}</mode></key>`
}

function timeXml(time) {
  return `<time${time.symbol ? ` symbol="${time.symbol}"` : ''}><beats>${time.beats}</beats><beat-type>${time.beatType}</beat-type></time>`
}

function harmonyXml(symbol, offset, tr) {
  const chord = parseChordSymbol(symbol)
  if (!chord) return ''
  const off = offset ? `<offset>${offset}</offset>` : ''
  if (chord.none) return `<harmony print-frame="no"><root><root-step>C</root-step></root><kind text="N.C.">none</kind>${off}</harmony>`
  const move = (s) => (tr ? transposeStep(s, tr.diatonic, tr.chromatic) : s)
  const root = move(chord.root)
  const bass = chord.bass ? move(chord.bass) : null
  const alter = (a) => (a ? `<root-alter>${a}</root-alter>` : '')
  const degrees = chord.degrees
    .map((d) => `<degree><degree-value>${d.value}</degree-value><degree-alter>${d.alter}</degree-alter><degree-type>${d.type}</degree-type></degree>`)
    .join('')
  return (
    `<harmony print-frame="no"><root><root-step>${root.step}</root-step>${alter(root.alter)}</root>` +
    `<kind text="${esc(chord.text)}">${chord.kind}</kind>` +
    (bass ? `<bass><bass-step>${bass.step}</bass-step>${bass.alter ? `<bass-alter>${bass.alter}</bass-alter>` : ''}</bass>` : '') +
    degrees +
    off +
    '</harmony>'
  )
}

function directionXml(inner, { placement = 'above', staff = 1, sound = '' } = {}) {
  return `<direction placement="${placement}">${inner}<staff>${staff}</staff>${sound}</direction>`
}

/**
 * 把一个声部（part）导出成 <part>。state 跨小节记着：连线、圆滑线、渐强渐弱。
 */
function partXml(score, part, partIndex) {
  const info = instrumentInfo(part.instrument)
  const tr = info.transpose ?? null
  const { map: lyrics } = lyricMap(score, part)
  const staves = part.staves.length
  const voiceNo = (s, v) => s * 4 + v + 1
  /** 每个 staff×voice：上一个事件连过来的音高（键号，实际音高） */
  const tiePending = new Map()
  const slurOpen = new Map()
  const wedgeOpen = new Map()
  const out = [`<part id="${part.id}">`]
  const count = score.meas.length

  for (let index = 0; index < count; index += 1) {
    const meta = score.meas[index]
    const capacity = capacityAt(score, index)
    const number = numberOf(score, index)
    const implicit = index === 0 && score.pickup ? ' implicit="yes"' : ''
    out.push(`<measure number="${number}"${implicit}>`)

    // 属性
    const attrs = []
    if (index === 0) attrs.push(`<divisions>${DIV}</divisions>`)
    if (meta.key) attrs.push(keyXml(tr ? transposeKey(meta.key, tr.diatonic, tr.chromatic) : meta.key))
    if (meta.time) attrs.push(timeXml(meta.time))
    if (index === 0) {
      if (staves > 1) attrs.push(`<staves>${staves}</staves>`)
      info.clefs.slice(0, staves).forEach((clef, s) => attrs.push(clefXml(clef, s + 1)))
      if (tr) attrs.push(transposeXml(tr))
    }
    if (attrs.length) out.push(`<attributes>${attrs.join('')}</attributes>`)

    // 左边的小节线（反复开始、跳房子开始）
    const prevEnding = index > 0 ? score.meas[index - 1].ending : undefined
    const endingStart = meta.ending && meta.ending !== prevEnding
    if (meta.repeatStart || endingStart) {
      out.push(
        `<barline location="left">${meta.repeatStart ? '<bar-style>heavy-light</bar-style>' : ''}` +
        `${endingStart ? `<ending number="${meta.ending}" type="start">${meta.ending.split(',').join('., ')}.</ending>` : ''}` +
        `${meta.repeatStart ? '<repeat direction="forward"/>' : ''}</barline>`
      )
    }

    // 第一个声部的上方文字：速度、排练号、表情文字
    if (partIndex === 0) {
      if (meta.rehearsal) out.push(directionXml(`<direction-type><rehearsal>${esc(meta.rehearsal)}</rehearsal></direction-type>`))
      if (meta.tempo) {
        const time = timeAt(score, index)
        const compound = isCompound(time)
        const quarterBpm = compound ? meta.tempo.bpm * 1.5 : meta.tempo.bpm
        out.push(
          directionXml(
            `${meta.tempo.text ? `<direction-type><words font-weight="bold">${esc(meta.tempo.text)}</words></direction-type>` : ''}` +
            `<direction-type><metronome parentheses="no"><beat-unit>quarter</beat-unit>${compound ? '<beat-unit-dot/>' : ''}<per-minute>${meta.tempo.bpm}</per-minute></metronome></direction-type>`,
            { sound: `<sound tempo="${Math.round(quarterBpm * 100) / 100}"/>` }
          )
        )
      }
      if (meta.tempoText && !meta.tempo) out.push(directionXml(`<direction-type><words font-weight="bold">${esc(meta.tempoText)}</words></direction-type>`))
      if (meta.text) out.push(directionXml(`<direction-type><words font-style="italic">${esc(meta.text)}</words></direction-type>`))
    }

    const keyNow = keyAt(score, index)
    const writtenKey = tr ? transposeKey(keyNow, tr.diatonic, tr.chromatic) : keyNow
    const time = timeAt(score, index)
    let first = true
    for (let s = 0; s < staves; s += 1) {
      // 这一行谱表两个声部的事件
      const voices = part.staves[s].voices.map((voice) => (voice[index] ? parseMeasure(voice[index], capacity) : null))
      // 临时记号：同一行谱表的两个声部按时间先后共用一套状态
      const display = computeAccidentals(voices, writtenKey, tr, s, tiePending, index)
      for (let v = 0; v < 2; v += 1) {
        let events = voices[v]
        if (v === 1 && !events) continue
        if (!first) out.push(`<backup><duration>${capacity}</duration></backup>`)
        first = false
        const vn = voiceNo(s, v)
        const tieKey = `${s}:${v}`
        if (!events || !events.length) {
          // 整小节休止（弱起小节按时值填休止）；连线到这里断开
          tiePending.delete(tieKey)
          if (index === 0 && score.pickup) events = restsFor(capacity)
          else {
            if (s === 0 && v === 0) for (const c of part.chords[index] ?? []) out.push(harmonyXml(c.s, c.at, tr))
            out.push(`<note><rest measure="yes"/><duration>${capacity}</duration><voice>${vn}</voice><staff>${s + 1}</staff></note>`)
            continue
          }
        }
        const starts = []
        let t = 0
        for (const event of events) {
          starts.push(t)
          t += eventTicks(event, capacity)
        }
        const beams = computeBeams(events, starts, time)
        const chords = s === 0 && v === 0 ? [...(part.chords[index] ?? [])] : []
        events.forEach((event, i) => {
          const start = starts[i]
          const dur = eventTicks(event, capacity)
          // 和弦名：落在这个音（含）到下一个音之间的，挂在这个音前面，用 offset 对齐
          while (chords.length && chords[0].at < start + dur) {
            const c = chords.shift()
            out.push(harmonyXml(c.s, Math.max(0, c.at - start), tr))
          }
          const wedgeKey = `${s}:${v}`
          const placement = 'below'
          if (wedgeOpen.get(wedgeKey) && (event.hairpin || event.dyn)) {
            out.push(directionXml('<direction-type><wedge type="stop" number="1"/></direction-type>', { placement, staff: s + 1 }))
            wedgeOpen.delete(wedgeKey)
          }
          if (event.dyn) out.push(directionXml(`<direction-type><dynamics><${event.dyn}/></dynamics></direction-type>`, { placement, staff: s + 1 }))
          if (event.hairpin === 'cresc' || event.hairpin === 'dim') {
            out.push(directionXml(`<direction-type><wedge type="${event.hairpin === 'cresc' ? 'crescendo' : 'diminuendo'}" number="1"/></direction-type>`, { placement, staff: s + 1 }))
            wedgeOpen.set(wedgeKey, true)
          }
          const pending = tiePending.get(tieKey) ?? []
          const lyricList = lyrics.get(`${s}:${index}:${i}`) ?? []
          const notes = event.t === 'n' ? event.pitches : [null]
          notes.forEach((pitch, k) => {
            const xml = ['<note>']
            if (k > 0) xml.push('<chord/>')
            let tieStop = false
            let tieStart = false
            if (pitch) {
              const midi = midiOf(pitch)
              tieStop = pending.includes(midi)
              tieStart = Boolean(event.tie)
              const written = tr ? transposePitch(pitch, tr.diatonic, tr.chromatic) : pitch
              xml.push(`<pitch><step>${written.step}</step>${written.alter ? `<alter>${written.alter}</alter>` : ''}<octave>${written.octave}</octave></pitch>`)
            } else {
              xml.push('<rest/>')
            }
            xml.push(`<duration>${dur}</duration>`)
            if (tieStop) xml.push('<tie type="stop"/>')
            if (tieStart) xml.push('<tie type="start"/>')
            xml.push(`<voice>${vn}</voice>`)
            xml.push(`<type>${DUR_NAMES[event.dur]}</type>`)
            for (let d = 0; d < (event.dots ?? 0); d += 1) xml.push('<dot/>')
            const acc = pitch ? display.get(`${v}:${i}:${k}`) : undefined
            if (acc !== undefined) xml.push(`<accidental>${ACCIDENTAL[acc]}</accidental>`)
            if (event.tup) xml.push(`<time-modification><actual-notes>${event.tup.actual}</actual-notes><normal-notes>${event.tup.normal}</normal-notes></time-modification>`)
            xml.push(`<staff>${s + 1}</staff>`)
            if (k === 0 && beams[i]) beams[i].forEach((b, level) => xml.push(`<beam number="${level + 1}">${b}</beam>`))
            const nots = []
            if (tieStop) nots.push('<tied type="stop"/>')
            if (tieStart) nots.push('<tied type="start"/>')
            if (k === 0) {
              const slurKey = `${s}:${v}`
              if (event.slurEnd && slurOpen.get(slurKey)) {
                nots.push('<slur type="stop" number="1"/>')
                slurOpen.delete(slurKey)
              }
              if (event.slurStart && !slurOpen.get(slurKey)) {
                nots.push('<slur type="start" number="1"/>')
                slurOpen.set(slurKey, true)
              }
              if (event.tup?.first) nots.push('<tuplet type="start" bracket="yes"/>')
              if (event.tup?.last) nots.push('<tuplet type="stop"/>')
              const artics = (event.artic ?? []).filter((a) => ARTIC[a]).map((a) => ARTIC[a])
              if (artics.length) nots.push(`<articulations>${artics.join('')}</articulations>`)
              if (event.artic?.includes('ferm')) nots.push('<fermata type="upright"/>')
            }
            if (nots.length) xml.push(`<notations>${nots.join('')}</notations>`)
            if (k === 0) {
              for (const lyric of lyricList) {
                xml.push(`<lyric number="${lyric.verse}"><syllabic>${lyric.syllabic}</syllabic><text>${esc(lyric.text)}</text></lyric>`)
              }
            }
            xml.push('</note>')
            out.push(xml.join(''))
          })
          tiePending.set(tieKey, event.t === 'n' && event.tie ? event.pitches.map(midiOf) : [])
        })
        // 小节里没落到音上的和弦（理论上不会有）
        while (chords.length) out.push(harmonyXml(chords.shift().s, 0, tr))
      }
    }

    // 最后一小节：收掉没结束的渐强渐弱
    if (index === count - 1) {
      for (const key of wedgeOpen.keys()) {
        const s = Number(key.split(':')[0])
        out.push(directionXml('<direction-type><wedge type="stop" number="1"/></direction-type>', { placement: 'below', staff: s + 1 }))
      }
      wedgeOpen.clear()
    }

    // 右边的小节线
    const nextEnding = index + 1 < count ? score.meas[index + 1].ending : undefined
    const endingStop = meta.ending && meta.ending !== nextEnding
    const style = meta.repeatEnd ? 'light-heavy' : meta.barline === 'double' ? 'light-light' : meta.barline === 'dashed' ? 'dashed' : meta.barline === 'final' || index === count - 1 ? 'light-heavy' : null
    if (style || endingStop) {
      out.push(
        `<barline location="right">${style ? `<bar-style>${style}</bar-style>` : ''}` +
        `${endingStop ? `<ending number="${meta.ending}" type="${meta.repeatEnd ? 'stop' : 'discontinue'}"/>` : ''}` +
        `${meta.repeatEnd ? '<repeat direction="backward"/>' : ''}</barline>`
      )
    }
    out.push('</measure>')
  }
  out.push('</part>')
  return out.join('')
}

/**
 * 一行谱表一小节的临时记号：Map(`${voice}:${event}:${note}`) → 要显示的 alter。
 * 规则：和调号、以及本小节同一位置（音级 + 八度）前面出现过的升降比较，不一样才显示；连线连过来的音不显示但更新状态。
 */
function computeAccidentals(voices, writtenKey, tr, staffIdx, tiePending, index) {
  void index
  const base = keyAlters(writtenKey.fifths)
  const state = new Map()
  const items = []
  voices.forEach((events, v) => {
    if (!events) return
    let t = 0
    const pending = tiePending.get(`${staffIdx}:${v}`) ?? []
    events.forEach((event, i) => {
      if (event.t === 'n') {
        event.pitches.forEach((pitch, k) => {
          const written = tr ? transposePitch(pitch, tr.diatonic, tr.chromatic) : pitch
          const tied = i === 0 ? pending.includes(midiOf(pitch)) : events[i - 1].t === 'n' && events[i - 1].tie && events[i - 1].pitches.some((p) => midiOf(p) === midiOf(pitch))
          items.push({ t, v, i, k, written, tied })
        })
      }
      t += eventTicks(event, 0)
    })
  })
  items.sort((a, b) => a.t - b.t || a.v - b.v)
  const out = new Map()
  for (const item of items) {
    const pos = `${item.written.step}${item.written.octave}`
    const expected = state.has(pos) ? state.get(pos) : base[item.written.step]
    if (!item.tied && item.written.alter !== expected) out.set(`${item.v}:${item.i}:${item.k}`, item.written.alter)
    state.set(pos, item.written.alter)
  }
  return out
}

/** 整份乐谱 → MusicXML 字符串 */
export function toMusicXml(score, { software = '剪辑高手9527 · AI 乐谱' } = {}) {
  const parts = score.parts
  const head = [
    '<?xml version="1.0" encoding="UTF-8" standalone="no"?>',
    '<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">',
    '<score-partwise version="4.0">',
    `<work><work-title>${esc(score.title)}</work-title></work>`,
    `<movement-title>${esc(score.title)}</movement-title>`,
    '<identification>',
    score.composer ? `<creator type="composer">${esc(score.composer)}</creator>` : '',
    score.lyricist ? `<creator type="lyricist">${esc(score.lyricist)}</creator>` : '',
    `<encoding><software>${esc(software)}</software><encoding-date>${new Date().toISOString().slice(0, 10)}</encoding-date></encoding>`,
    '</identification>',
    '<part-list>'
  ]
  let channel = 0
  parts.forEach((part) => {
    const info = instrumentInfo(part.instrument)
    channel += 1
    if (channel === 10) channel += 1
    head.push(
      `<score-part id="${part.id}"><part-name>${esc(part.name)}</part-name>` +
      `<score-instrument id="${part.id}-I1"><instrument-name>${esc(info.name)}</instrument-name>${info.sound ? `<instrument-sound>${info.sound}</instrument-sound>` : ''}</score-instrument>` +
      `<midi-instrument id="${part.id}-I1"><midi-channel>${((channel - 1) % 16) + 1}</midi-channel><midi-program>${info.program}</midi-program><volume>78.7402</volume><pan>0</pan></midi-instrument>` +
      '</score-part>'
    )
  })
  head.push('</part-list>')
  const body = parts.map((part, i) => partXml(score, part, i))
  return `${head.filter(Boolean).join('\n')}\n${body.join('\n')}\n</score-partwise>\n`
}

/** 文件名里不能有的字符换掉 */
export function exportFileName(score) {
  const base = String(score.title || '乐谱').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').slice(0, 60) || '乐谱'
  return `${base}.musicxml`
}
