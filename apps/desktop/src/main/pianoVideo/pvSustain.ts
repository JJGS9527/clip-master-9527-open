/**
 * 从已对齐的原声估计仍在响的琴音。钢琴本身的衰减和混响都可能越过松键时刻，
 * 所以只提供可选的回放时值，永远保留按画面读到的起止和卷帘位置。
 */
import type { PianoVideoNote } from '../../shared/pianoVideo'
import { freqOf, hann, magnitude } from './pvAudio'
import { PV_SAMPLE_RATE } from './pvMedia'
import { PvCancelled } from './pvShared'

const RATE = 30
const FFT = 4096
const WINDOW = 3200
const TAIL_FRAMES = 90

/** 顺序读谱时和弦与相邻音共用同一段频谱。缓存只覆盖当前几秒，长度与影片时长无关。 */
function spectra(pcm: Float32Array, isCancelled: () => boolean): (frame: number) => Float32Array {
  const re = new Float32Array(FFT)
  const im = new Float32Array(FFT)
  const window = new Float32Array(FFT)
  window.set(hann(WINDOW))
  const size = TAIL_FRAMES + 4
  const tags = new Int32Array(size).fill(-1)
  const cache = Array.from({ length: size }, () => new Float32Array(FFT / 2 + 1))
  return (frame) => {
    const i = frame % size
    if (tags[i] !== frame) {
      if (isCancelled()) throw new PvCancelled()
      magnitude(pcm, Math.round(frame * PV_SAMPLE_RATE / RATE) - WINDOW / 2, FFT, window, re, im, cache[i])
      tags[i] = frame
    }
    return cache[i]
  }
}

function partials(midi: number): Array<{ left: number; right: number; lo: number; hi: number }> {
  const bins = []
  const base = freqOf(midi) * FFT / PV_SAMPLE_RATE
  for (let h = 1; h <= 6; h++) {
    const center = h * base
    if (center >= FFT * 0.455) break
    const i = Math.round(center)
    const gap = Math.max(3, Math.round(center * 0.058))
    const radius = Math.max(0.65, center * 0.009)
    bins.push({
      left: Math.max(0, i - gap), right: i + gap,
      lo: Math.max(i - 3, Math.ceil(center - radius)),
      hi: Math.min(i + 3, Math.floor(center + radius))
    })
  }
  return bins
}

/** 输入按起音排序。返回每个音的可选收音时刻，0 表示没有充分证据。 */
export function estimateSustain(
  pcm: Float32Array, notes: PianoVideoNote[], duration: number, isCancelled: () => boolean
): Float64Array {
  const ends = new Float64Array(notes.length)
  if (notes.length < 8 || pcm.length < PV_SAMPLE_RATE) return ends
  const spectrum = spectra(pcm, isCancelled)
  const endTime = Math.min(duration > 0 ? duration : Infinity, pcm.length / PV_SAMPLE_RATE)
  const next = new Float64Array(128).fill(endTime + 0.03)
  const eligible = new Uint8Array(notes.length)
  const ringing = new Uint8Array(notes.length)
  const levels = new Float32Array(6)
  const attacks = new Float32Array(6)
  let possible = 0
  let confirmed = 0
  for (let j = notes.length - 1; j >= 0; j--) {
    if (isCancelled()) throw new PvCancelled()
    const { start, end, midi } = notes[j]
    // 片尾可能看得到尚未落键的预告音，收音仍须限制在素材内。
    const limit = Math.min(endTime, next[midi] - 0.03)
    next[midi] = start
    if (!(start > 0 && end > start && end + 0.09 < limit && end - start < 2.6)) continue
    const anchor = Math.round(start * RATE)
    const bins = partials(midi)
    attacks.fill(0)
    let below = 0, votes = 0, tail = 0
    const last = Math.min(TAIL_FRAMES, Math.ceil((limit - start + 0.15) * RATE))
    for (let i = 1; i <= last; i++) {
      const time = (anchor + i) / RATE
      const mag = spectrum(anchor + i)
      let strong = 0, reference = 0, low = 0, lowReference = 0, shared = 0, total = 0
      for (let h = 0; h < bins.length; h++) {
        const { lo, hi, left, right } = bins[h]
        let peak = 0
        for (let k = lo; k <= hi; k++) peak = Math.max(peak, mag[k])
        // 用两侧半音作对照，逐个分量与本次触键相比。后来的另一个和弦
        // 即使特别响，也不能用一根很强的泛音补足已经消失的其它分量。
        levels[h] = Math.max(0, peak - 0.3 * (mag[left] + mag[right]))
        if (i <= 4) attacks[h] = Math.max(attacks[h], levels[h])
        const amount = Math.min(levels[h], attacks[h])
        shared += amount
        total += attacks[h]
        if (h < 3) { low += amount; lowReference += attacks[h] }
        strong += amount ** (2 / 3)
        reference += attacks[h] ** (2 / 3)
      }
      if (i < 4) continue
      if (total < 0.01 || lowReference < 0.001) { tail = end; break }
      if (time > end + 0.11 && time < end + 0.235 && shared > total * 0.36) votes++
      // 松键后要有连续的本键谱峰。允许一次短暂下陷，扣掉分析窗的半宽。
      if (!tail) {
        const threshold = 0.30 * Math.exp(-0.46 * (time - start))
        below = strong >= reference * threshold && 1.8 * low >= lowReference * threshold ? 0 : below + 1
        if (below >= 2) tail = time - 1 / RATE - WINDOW / (2 * PV_SAMPLE_RATE)
      }
      if (tail && time >= end + 0.235) break
    }
    if (limit - end >= 0.21 && end - start <= 1.85) {
      possible++
      eligible[j] = 1
      if (votes >= 3) { ringing[j] = 1; confirmed++ }
    }
    ends[j] = Math.min(limit, tail || start + TAIL_FRAMES / RATE)
  }
  // 钢琴干声也有自然衰减。只有多个音反复越过松键很久，才提供延音选项。
  if (confirmed < Math.max(4, possible * 0.22)) return ends.fill(0)

  const bass = notes.filter(n => n.midi <= 48 && n.end - n.start >= 0.12).map(n => n.start)
  let chord = 0, lo = 0, hi = 0, count = 0, votes = 0
  for (let i = 0; i < notes.length; i++) {
    const { start, end, midi } = notes[i]
    while (hi < notes.length && notes[hi].start <= start + 1.2) {
      count += eligible[hi]
      votes += ringing[hi++]
    }
    while (lo < hi && notes[lo].start < start - 1.2) {
      count -= eligible[lo]
      votes -= ringing[lo++]
    }
    // 局部改用断奏时不要沿用整段的延音。新低音和同键再弹都是收音的上限。
    if (!ringing[i] && votes < 0.17 * (count + 1)) { ends[i] = 0; continue }
    while (chord < bass.length && bass[chord] <= start + 0.15) chord++
    const change = bass[chord] ?? Infinity
    const maxLength = midi < 51 ? 2.6 : Math.max(0.75, 1.85 - Math.max(0, midi - 50) * 0.027)
    const stop = Math.min(ends[i], start + maxLength, change + 0.035)
    ends[i] = stop >= end + 0.09 ? Math.floor(stop * 10000) / 10000 : 0
  }
  return ends
}
