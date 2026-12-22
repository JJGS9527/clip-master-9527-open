/**
 * 乐谱 → 试听用的音符表（秒）。面板用 WebAudio 简单合成出声，让用户在软件里先听个大概；
 * 正式的音色用 MuseScore 打开导出的 MusicXML 听。
 *
 * 反复记号不展开（按谱面顺序播一遍）；力度记号、重音、断音会影响音量和长短。
 */
import { instrumentInfo } from './instruments.mjs'
import { eventTicks } from './notation.mjs'
import { capacityAt, eventsAt, numberOf, tempoAt, timeAt } from './score.mjs'
import { DIV, isCompound, midiOf } from './theory.mjs'

const DYN_VEL = { ppp: 30, pp: 40, p: 54, mp: 66, mf: 80, f: 94, ff: 108, fff: 120, sf: 104, sfz: 108, rfz: 104, fp: 94 }

/** 每小节的开始时间（秒）和每 tick 的秒数 */
function timeline(score) {
  const measures = []
  let t = 0
  for (let index = 0; index < score.meas.length; index += 1) {
    const tempo = tempoAt(score, index)
    const time = timeAt(score, index)
    const quarterBpm = isCompound(time) ? tempo.bpm * 1.5 : tempo.bpm
    const secPerTick = 60 / quarterBpm / DIV
    const d = capacityAt(score, index) * secPerTick
    measures.push({ index, number: numberOf(score, index), t, d, secPerTick })
    t += d
  }
  return { measures, duration: t }
}

export function buildPlayback(score) {
  const { measures, duration } = timeline(score)
  const notes = []
  score.parts.forEach((part, partIndex) => {
    const family = instrumentInfo(part.instrument).family
    part.staves.forEach((staff, s) => {
      staff.voices.forEach((voice, v) => {
        if (!voice.some(Boolean)) return
        let vel = DYN_VEL.mf
        /** 连线连过来的音：键号 → 那个音符对象（延长它而不是新起一个） */
        let tied = new Map()
        for (const m of measures) {
          const events = eventsAt(score, part, s, v, m.index)
          if (!events.length) {
            tied = new Map()
            continue
          }
          let tick = 0
          for (const event of events) {
            const ticks = eventTicks(event, 0)
            const t = m.t + tick * m.secPerTick
            const d = ticks * m.secPerTick
            tick += ticks
            if (event.dyn) vel = DYN_VEL[event.dyn] ?? vel
            if (event.t !== 'n') {
              tied = new Map()
              continue
            }
            const next = new Map()
            const artic = event.artic ?? []
            const gate = artic.includes('stacc') ? 0.45 : artic.includes('ten') ? 1 : 0.92
            const accent = artic.includes('marc') ? 20 : artic.includes('acc') ? 14 : 0
            for (const p of event.pitches) {
              const midi = midiOf(p)
              const prev = tied.get(midi)
              if (prev) {
                prev.d = t + d * gate - prev.t
                if (event.tie) next.set(midi, prev)
                continue
              }
              const note = { midi, t, d: d * gate, vel: Math.min(127, vel + accent), family, part: partIndex }
              notes.push(note)
              if (event.tie) next.set(midi, note)
            }
            tied = next
          }
        }
      })
    })
  })
  notes.sort((a, b) => a.t - b.t)
  return { notes, measures: measures.map(({ index, number, t, d }) => ({ index, number, t, d })), duration }
}
