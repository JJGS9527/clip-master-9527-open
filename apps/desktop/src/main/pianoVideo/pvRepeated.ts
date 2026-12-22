import { freqOf, hann, magnitude, type OnsetEnvelope } from './pvAudio'
import { PV_SAMPLE_RATE } from './pvMedia'

const damperWindow = hann(1024)

/** 极弱的快速复击可能没有全频起音峰。在已确认的独奏连击内部，检查琴弦
 * 振动是否先快速受阻、再以不同的泛音比例继续。只按实测衰减沿定位。 */
function damperTransition(pcm: Float32Array, midi: number, target: number): number | undefined {
  const n = damperWindow.length
  const sr = PV_SAMPLE_RATE
  const win = damperWindow
  const re = new Float32Array(n)
  const im = new Float32Array(n)
  const mag = new Float32Array(n / 2 + 1)
  const level = new Float64Array(16)
  const early = new Float64Array(8)
  const late = new Float64Array(8)
  const floor = new Float64Array(8).fill(Infinity)
  const base = freqOf(midi) * n / sr
  let side = 0
  for (let i = 0; i < level.length; i++) {
    magnitude(pcm, Math.round((target + (i - 6) * 0.008) * sr) - n / 2, n, win, re, im, mag)
    for (let h = 0; h < 8; h++) {
      const bin = Math.round(base * (h + 1))
      if (bin > n * 0.46) break
      const a = mag[bin]
      level[i] += a
      if (i < 4) early[h] += a
      if (i >= 5 && i <= 12) floor[h] = Math.min(floor[h], a)
      if (i >= 12) {
        const d = Math.max(2, Math.round(bin * 0.058))
        late[h] += a
        side += Math.max(mag[bin - d], mag[bin + d])
      }
    }
  }
  const before = early.reduce((a, b) => a + b)
  const after = late.reduce((a, b) => a + b)
  if (before < 0.04 || after < Math.max(side * 2.5, before * 0.15)) return
  let change = 0, recovery = 0, drop = 0, center = 0
  for (let h = 0; h < 8; h++) {
    change += Math.abs(late[h] / after - early[h] / before)
    recovery += Math.max(0, late[h] - 4 * floor[h])
  }
  for (let i = 4; i <= 9; i++) {
    const delta = level[i - 1] - level[i + 1]
    if (delta > drop) { drop = delta; center = i }
  }
  // 只是在延续原来的自然衰减时，不把高音的快速变弱当成再次触键。
  const fading = Math.max(level[0] - level[2], level[1] - level[3], level[2] - level[4])
  if (drop < fading * 1.08 || drop < 0.04 * before || change < 0.1 || recovery < 0.06 * after) return
  // 取陡降起点，窗口中心为第 6 帧，前后测量各相差一帧。
  return target + (center - 7) * 0.008
}

type Note = { midi: number; start: number; end: number }
type Attack = { index: number; time: number }
type Candidate = { time: number; flux: number; isolated: boolean; distinct: boolean }

/** 在同一键已确认的多次触键之间，所有分点都必须有足够近的实测峰。
 * 弱音只有在此条件下才可借助节奏判断，单独的强峰无需卡在等分点上。 */
function betweenHits(hits: number[], candidates: Candidate[], assigned: Set<number>): number[] {
  const added: number[] = []
  let cursor = 0
  for (let j = 1; j < hits.length; j++) {
    const a = hits[j - 1]
    const b = hits[j]
    const gap = b - a
    if (gap < 0.18) continue
    while (cursor < candidates.length && candidates[cursor].time <= a + 0.08) cursor++
    const available = []
    for (let m = cursor; m < candidates.length && candidates[m].time < b - 0.08; m++) {
      if (!assigned.has(candidates[m].time)) available.push(candidates[m])
    }
    if (!available.length) continue
    const distinct = available.filter(c => c.distinct)
    let matches: number[] = []
    for (let divisions = 2; gap <= 0.65 && divisions <= 3; divisions++) {
      const step = gap / divisions
      if (step < 0.09) break
      const peaks = []
      for (let k = 1; k < divisions; k++) {
        const target = a + k * step
        let best: Candidate | undefined
        for (const hit of available) {
          if (Math.abs(hit.time - target) <= Math.min(0.022, step * 0.14) && (!best || hit.flux > best.flux)) best = hit
        }
        if (!best) break
        peaks.push(best.time)
      }
      if (peaks.length === divisions - 1) { matches = peaks; break }
    }
    if (!matches.length && distinct.length === 1) matches.push(distinct[0].time)
    for (const time of matches) { assigned.add(time); added.push(time) }
  }
  return added
}

/** 单音区间没有伴奏串音。前后已有同键、或本段出现多个独立峰时，允许音量
 * 低于上一次的轻击。与已确认的击键保留安全间隔，防止把同一轮起音多算。 */
function soloPeaks(note: Note, hits: number[], peaks: Candidate[], adjacent: boolean): number[] {
  const strong = peaks.filter(q => q.isolated)
  if (!adjacent && strong.length < 3) return []
  const added = []
  let lower = note.start, right = 1
  for (const q of strong) {
    while (right < hits.length && hits[right] <= q.time) right++
    const end = right < hits.length ? hits[right] - 0.085 : note.end - 0.065
    if (q.time < Math.max(hits[right - 1], lower) + 0.085 || q.time > end) continue
    added.push(q.time)
    lower = q.time
  }
  return added
}

function fastRepeats(pcm: Float32Array, midi: number, hits: number[], isCancelled: () => boolean): number[] {
  const added: number[] = []
  for (let j = 1; j < hits.length; j++) {
    const gap = hits[j] - hits[j - 1]
    if (gap < 0.18 || gap > 0.6) continue
    if (isCancelled()) return []
    for (const divisions of [2, 3]) {
      const step = gap / divisions
      if (step < 0.09 || step > 0.2) continue
      let matching = 0
      for (let m = Math.max(1, j - 4); m <= Math.min(hits.length - 1, j + 4); m++) {
        if (Math.abs(hits[m] - hits[m - 1] - step) < 0.018) matching++
      }
      if (matching < 2) continue
      const found = []
      for (let m = 1; m < divisions; m++) {
        const time = damperTransition(pcm, midi, hits[j - 1] + m * step)
        if (time == null) break
        found.push(time)
      }
      if (found.length === divisions - 1) { added.push(...found); break }
    }
  }
  return added
}

/** 二次触键的检测限定在已有同音高音块内部。只有音轨中存在新的瞬态、画面没有别的
 * 起音可以解释、且本键谐波再次增强时才断开。单靠音量起伏不能推导另一个音高。 */
export function findRepeatedAttacks(
  pcm: Float32Array, envelope: OnsetEnvelope, notes: Note[],
  isCancelled: () => boolean
): Attack[] {
  const { env, t0, dt } = envelope
  if (!(dt > 0) || env.length < 4 || notes.length < 8) return []
  const near = Math.max(1, Math.round(0.024 / dt))
  // 用稍宽的窗估计全曲触键的典型强度。局部音画错开一两帧时，
  // 不能只量到旁边的尾音，导致后续门限过低。合并相邻峰仍用较窄的窗。
  const span = Math.max(near, Math.round(0.045 / dt))
  const levels: number[] = []
  const order = notes.map((_, i) => i).sort((a, b) => notes[a].start - notes[b].start)
  const starts = order.map(i => notes[i].start)
  for (const start of starts) {
    const i = Math.round((start - t0) / dt)
    let v = 0
    for (let j = Math.max(1, i - span); j <= Math.min(env.length - 1, i + span); j++) v = Math.max(v, env[j])
    if (v > 0) levels.push(v)
  }
  if (levels.length < 8) return []
  levels.sort((a, b) => a - b)
  const typical = levels[levels.length >> 1]
  const floor = typical * 0.28
  const peaks: number[] = []
  let visual = 0
  for (let i = 1; i < env.length - 1; i++) {
    if ((i & 4095) === 0 && isCancelled()) return []
    if (env[i] < typical * 0.045 || env[i] <= env[i - 1] || env[i] < env[i + 1]) continue
    const t = t0 + i * dt
    while (visual < starts.length && starts[visual] < t - 0.08) visual++
    if (visual < starts.length && starts[visual] < t + 0.08) continue
    if (peaks.length && i - peaks[peaks.length - 1] <= near) {
      if (env[i] > env[peaks[peaks.length - 1]]) peaks[peaks.length - 1] = i
    } else peaks.push(i)
  }
  if (!peaks.length) return []
  const n = 2048
  const sr = PV_SAMPLE_RATE
  const win = hann(n)
  const re = new Float32Array(n)
  const im = new Float32Array(n)
  const before = new Float32Array(n / 2 + 1)
  const after = new Float32Array(n / 2 + 1)
  const out: Attack[] = []
  const last = new Map<number, number>()
  const quiet = new Map<number, Candidate[]>()
  // 松键时能量快速消失，也会在短窗里造成一个小的频谱峰。比较高频分量在峰前后
  // 的变化，真正续弹后应当仍有清晰的琴弦振动。
  const keepsRinging = (offset: number): boolean => {
    const width = Math.round(sr * 0.03)
    const energy = (start: number): number => {
      let sum = 0
      for (let k = Math.max(1, start); k < Math.min(pcm.length, start + width); k++) {
        const delta = pcm[k] - pcm[k - 1]
        sum += delta * delta
      }
      return sum
    }
    const tail = energy(offset + Math.round(sr * 0.06))
    return tail > 1e-10 && tail * 9 > Math.max(energy(offset - width), energy(offset))
  }
  let active: number[] = []
  let next = 0
  for (const i of peaks) {
    if (isCancelled()) return []
    const t = t0 + i * dt
    while (next < order.length && notes[order[next]].start < t) active.push(order[next++])
    active = active.filter(index => notes[index].end >= t + 0.055)
    if (!active.length) continue
    const polyphonic = active.length > 1
    const weakChord = polyphonic && env[i] < floor
    if (weakChord && (env[i] < typical * 0.125 || starts[next - 1] > t - 0.13 || starts[next] < t + 0.13)) continue
    // 强击后几十毫秒往往还有一个小峰。避开这些回响，和弦中的轻击留更宽的间隔。
    let echo = false
    const radius = Math.round((weakChord ? 0.08 : 0.06) / dt)
    for (let k = Math.max(0, i - radius); k <= Math.min(i + radius, env.length - 1); k++) {
      if (env[k] > (weakChord ? 2 : 3) * env[i]) { echo = true; break }
    }
    if (echo) continue
    const offset = Math.round(t * sr)
    const ringing = keepsRinging(offset)
    magnitude(pcm, offset - n, n, win, re, im, before)
    magnitude(pcm, offset, n, win, re, im, after)
    let best = 0
    let second = 0
    let index = -1
    for (const j of active) {
      const note = notes[j]
      const elapsed = t - (last.get(j) ?? note.start)
      if (elapsed < 0.085) continue
      const f = freqOf(note.midi) * n / sr
      let prev = 0, post = 0, rises = 0, clear = 0, low = 0, sides = 0, odd = 0
      for (let h = 1; h <= 8; h++) {
        const center = h * f
        if (center > n * 0.46) break
        const bin = Math.round(center)
        const d = Math.max(2, Math.round(center * 0.056))
        const old = Math.max(before[bin], before[bin + 1], before[bin - 1])
        const fresh = Math.max(after[bin], after[bin + 1], after[bin - 1])
        const side = Math.max(after[bin - d] ?? 0, after[bin + d] ?? 0)
        prev += old
        post += fresh
        sides += side
        if (fresh > old * 1.4 && fresh > side * 1.45 && fresh > 0.003) {
          rises++
          clear += fresh
          if (h < 3) low += fresh
          if (h % 2) odd += fresh
        }
      }
      const accompanied = polyphonic && elapsed >= 0.11 && env[i] > typical * 0.15 &&
        post >= Math.max(sides * 2.8, prev * 0.35)
      if ((!polyphonic || accompanied) && post > Math.max(sides * 1.8, 0.03) && ringing) {
        const list = quiet.get(j) ?? []
        list.push({
          time: t, flux: env[i],
          isolated: elapsed >= 0.10 && env[i] >= typical * 0.15 && post > sides * 2.4,
          distinct: !polyphonic && env[i] > typical * 0.4 && rises >= 3 &&
            post > sides * 3 && post >= prev * 0.75 && clear >= 0.12 * post
        })
        quiet.set(j, list)
      }
      // 防止高声部的泛音被分到下面一直按住的伴奏键。
      if (polyphonic && ((low < post * 0.32 && rises < 4) || post < sides * 1.8)) continue
      if (rises < 2 || !low || clear < post * 0.4) continue
      // 上方八度的谐波全落在下方的偶次谐波上。下方没有自己的奇次分量时，
      // 不让同一组谱峰同时给两个八度投票。
      if (odd < post * 0.01 && active.some(q => notes[q].midi === note.midi + 12)) continue
      if (weakChord) {
        // 多键同响时，只有本键低次和奇次泛音同步变强，且附近没有其它起音，才认轻击。
        if (low < post * 0.5 || odd < post * 0.15 || clear < post * 0.65 ||
          post < prev * 1.45 || post < sides * 2.7 || !ringing) continue
      } else if (env[i] < floor && !(elapsed >= 0.11 && env[i] >= typical * 0.18 && rises >= 3 &&
        post > sides * 2 && ringing)) continue
      // 强音后的下一次弹奏总音量可能更小。此时额外要求瞬态、奇次谐波、
      // 多根谱峰与相邻半音的对比都足够清楚。
      if (post < prev * 1.28 && !(env[i] > typical * 0.4 && rises >= 3 && odd > post * 0.04 &&
        post >= prev * 0.75 && post > sides * 3.5)) continue
      const score = clear * Math.min(3, post / Math.max(prev, 1e-6))
      if (score > best) { second = best; best = score; index = j }
      else if (score > second) second = score
    }
    if (index >= 0 && best > 1.6 * second) {
      out.push({ index, time: t })
      last.set(index, t)
    }
  }
  // 先保留谐波证据明确的起音，再按每个音块核实被强音盖住的轻击。
  // 一次瞬态只能分给一个键，即使它同时落在两个和弦音的泛音上。
  const confirmed = new Map<number, number[]>()
  for (const { index, time } of out) {
    const hits = confirmed.get(index) ?? [notes[index].start]
    hits.push(time)
    confirmed.set(index, hits)
  }
  const assigned = new Set(out.map(o => o.time))
  let occupied = -Infinity
  for (let k = 0; k < order.length; k++) {
    if ((k & 255) === 0 && isCancelled()) return []
    const index = order[k]
    const note = notes[index]
    const prev = notes[order[k - 1]]
    const nextNote = notes[order[k + 1]]
    const solo = occupied <= note.start && (!nextNote || nextNote.start >= note.end)
    occupied = Math.max(occupied, note.end)
    const candidates = quiet.get(index) ?? []
    const hits = confirmed.get(index) ?? [note.start]
    if (hits.length >= 3 && candidates.length) {
      const extra = betweenHits(hits, candidates, assigned)
      for (const time of extra) { out.push({ index, time }); hits.push(time) }
    }
    if (!solo) continue
    const adjacent = (prev?.midi === note.midi && prev.end >= note.start - 0.2) ||
      (nextNote?.midi === note.midi && nextNote.start <= note.end + 0.2)
    if (candidates.length) {
      hits.sort((a, b) => a - b)
      const extra = soloPeaks(note, hits, candidates, adjacent)
      for (const time of extra) { out.push({ index, time }); hits.push(time) }
    }
    if (hits.length < 5) continue
    hits.sort((a, b) => a - b)
    for (const time of fastRepeats(pcm, note.midi, hits, isCancelled)) out.push({ index, time })
  }
  return out.sort((a, b) => a.time - b.time)
}
