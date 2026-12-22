import type { PianoVideoAudioInfo, PianoVideoCalibration, PianoVideoNote } from '../../shared/pianoVideo'
import { alignedTime, alignmentAnchors, analyzeNotes, bestLag, octaveVoteBySpectrogram, onsetEnvelope, openingAttack } from './pvAudio'
import { findRepeatedAttacks } from './pvRepeated'
import { PvCancelled } from './pvShared'

/** 从音轨时间反求卷帘位置。新拆的同键连击在画面、试听、导出三处都要指向同一击。 */
function rollAt(time: number, scroll: number[], frameTimes: number[], at: (time: number) => number): number {
  let lo = 0
  let hi = scroll.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (at(frameTimes[mid]) <= time) lo = mid
    else hi = mid
  }
  const start = at(frameTimes[lo])
  const span = at(frameTimes[hi]) - start
  const t = span > 0 ? Math.min(1, Math.max(0, (time - start) / span)) : 0
  return Math.round(scroll[lo] + t * (scroll[hi] - scroll[lo]))
}

/** 原画面乐谱是兜底值。全部修正先在副本上核验，避免错配音轨改变原有时间、力度和音高。 */
export function refineWithAudio(
  visual: PianoVideoNote[], cal: PianoVideoCalibration, pcm: Float32Array, scroll: number[], frameTimes: number[],
  pxPerSec: number, audio: PianoVideoAudioInfo, isCancelled: () => boolean, onPitch: () => void
): PianoVideoNote[] {
  const envelope = onsetEnvelope(pcm, isCancelled)
  if (isCancelled()) throw new PvCancelled()
  // 同一帧的大和弦不要在时间匹配里投许多完全相同的票。保留键间前后顺序。
  const onsets = [...new Set(visual.filter(n => n.rollStart > 0).map(n => Math.round(n.start * 500) / 500))]
  const { lag, sharpness } = bestLag(envelope, onsets)
  audio.sharpness = Math.round(sharpness * 100) / 100
  if (sharpness < 2) {
    audio.message = '没有找到稳定的音画对应关系，保留画面时间、键位和固定力度'
    return visual
  }
  const anchors = alignmentAnchors(envelope, onsets, lag)
  const at = (t: number): number => alignedTime(t, lag, anchors)
  const timed = visual.map(n => ({ ...n, start: n.rollStart ? at(n.start) : 0, end: at(n.end) }))
  onPitch()
  const octave = octaveVoteBySpectrogram(pcm, timed, isCancelled)
  if (isCancelled()) throw new PvCancelled()
  const shift = octave.vote * 12
  const canShift = shift !== 0 && cal.blackKeys !== 36 && cal.octaveShift === 0 && octave.margin > 0.08 &&
    timed.every(n => n.midi + shift >= 0 && n.midi + shift <= 127)
  if (canShift) for (const n of timed) n.midi += shift
  const maxDelay = at(cal.height * 0.016 / pxPerSec)
  for (const n of timed) {
    if (n.rollStart !== 0) break
    n.start = openingAttack(pcm, envelope, n.midi, Math.min(maxDelay, n.end - 0.02))
  }

  const attacks = sharpness >= 3 ? findRepeatedAttacks(pcm, envelope, timed, isCancelled) : []
  if (isCancelled()) throw new PvCancelled()
  const last = new Map<number, PianoVideoNote>()
  let nextId = timed.reduce((max, n) => Math.max(max, n.id), 0) + 1
  for (const { index, time } of attacks) {
    const head = last.get(index) ?? timed[index]
    const y = rollAt(time, scroll, frameTimes, at)
    if (y <= head.rollStart || y >= head.rollEnd || time <= head.start || time >= head.end) continue
    const tail = { ...head, id: nextId++, rollStart: y, start: time }
    head.rollEnd = y
    head.end = time
    timed.push(tail)
    last.set(index, tail)
  }
  timed.sort((a, b) => a.start - b.start || a.midi - b.midi)
  const analysis = analyzeNotes(pcm, timed, isCancelled)
  if (isCancelled()) throw new PvCancelled()
  const agree = Math.round(analysis.pitchAgree * 1000) / 1000
  audio.pitchAgree = agree
  // 鼓点或另一首歌也可能对齐一个节拍。没有足够多的本键谱峰时撤销本轮全部音轨推断。
  if (analysis.measured < Math.max(8, timed.length * 0.5) || agree < 0.7) {
    audio.message = '音轨与画面音高不够吻合，保留画面时间、键位和固定力度'
    return visual
  }
  audio.used = true
  audio.anchors = anchors
  audio.offsetSec = lag
  audio.octaveVote = octave.vote
  audio.octaveApplied = canShift
  audio.velocityEstimated = true
  audio.repeatedAttacks = timed.length - visual.length
  timed.forEach((n, i) => { n.velocity = analysis.velocities[i] })
  const offsets = anchors.map(a => Math.round(a.lag * 1000))
  const ms = Math.round(Math.abs(lag) * 1000)
  const parts = [
    offsets.length ? `分段对齐 ${Math.min(...offsets)} 至 ${Math.max(...offsets)} ms` :
      ms ? `声音比判定线${lag < 0 ? '早' : '晚'} ${ms} ms，已对齐` : '音画同步',
    '力度按触键声音估计',
    `相邻半音能量核对 ${Math.round(agree * 100)}% 通过`
  ]
  if (audio.repeatedAttacks) parts.push(`从音轨找回 ${audio.repeatedAttacks} 次同键连击`)
  const signed = `${octave.vote > 0 ? '+' : ''}${octave.vote}`
  if (canShift) parts.push(`音轨显示整体差 ${signed} 个八度，已修正`)
  else if (octave.vote) parts.push(`音轨倾向整体移 ${signed} 个八度，保留当前键位，可手动调整`)
  audio.message = parts.join('；')
  return timed
}
