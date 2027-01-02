import { DASHAN_HZ } from '../shared/dashanVoice'
import type { Register } from './ryanNarration'

/** 每次用同一原声的音区比较，不拿前一句偏高的结果作为下一句的标准。 */
export function dashanDrift(r: Register, short = false): number {
  const pitch = Math.abs(12 * Math.log2(r.hz / DASHAN_HZ))
  if (!Number.isFinite(pitch)) return 8
  return Math.max(0, pitch - (short ? 2.5 : 1.35), r.spread - 3.3)
}

type Pulse = { at: number; period: number }
const rate = 24000
const ramp = (t: number): number => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, t)))

/**
 * 24 kHz 单声道。只调整每段的整体音区，保持句内字调和长短。
 * 在三倍降采样的波形上用自相关找浊音周期，再回原采样率找脉冲。
 * 每个脉冲复制前后各一个周期，用余弦窗做同步叠加。擦音和停顿不移动。
 */
export function polishDashanPcm(x: Float32Array, medianHz: number): {
  pcm: Float32Array; semitones: number; groups: number
} {
  const unchanged = { pcm: x, semitones: 0, groups: 0 }
  if (x.length < 0.6 * rate || !Number.isFinite(medianHz) || medianHz < 95 || medianHz > 215) return unchanged
  const correction = Math.max(-1.8, Math.min(1.8, 0.94 * 12 * Math.log2(DASHAN_HZ / medianHz)))
  if (Math.abs(correction) < 0.14) return unchanged
  const ratio = 2 ** (correction / 12)
  const y = new Float32Array(Math.floor(x.length / 3))
  let rms = 0
  for (let j = 0; j < y.length; ++j) {
    const i = 3 * j
    y[j] = (x[i] + 2 * x[i + 1] + x[i + 2]) * 0.25
    rms += y[j] * y[j]
  }
  const gate = Math.max(1e-8, 0.045 * rms / y.length)
  const cor = new Float32Array(112)
  const clusters: Pulse[][] = []
  let cluster: Pulse[] = []
  function finish(): void {
    if (cluster.length >= 7) clusters.push(cluster)
    cluster = []
  }
  // 40 ms 帧，10 ms 步长。短促的不规则起音保持原貌。
  for (let start = 0; start + 320 <= y.length; start += 80) {
    let power = 0
    for (let k = 0; k < 320; ++k) power += y[start + k] ** 2
    if (power < 320 * gate) { finish(); continue }
    let best = 0
    for (let lag = 24; lag <= 110; ++lag) {
      let a = 0; let b = 0; let ab = 0
      for (let j = start + lag; j < start + 320; ++j) {
        const u = y[j]; const v = y[j - lag]
        a += u * u; b += v * v; ab += u * v
      }
      cor[lag] = ab / Math.sqrt(1e-20 + a * b)
      best = Math.max(best, cor[lag])
    }
    let period = 0
    if (best >= 0.62) {
      for (let lag = 25; lag < 110; ++lag) {
        const a = cor[lag - 1]; const v = cor[lag]; const b = cor[lag + 1]
        if (v < 0.92 * best || v <= a || v < b) continue
        period = 3 * (lag + 0.5 * (a - b) / (a + b - v * 2))
        break
      }
    }
    if (!period) { finish(); continue }
    const prev = cluster[cluster.length - 1]
    if (prev && Math.abs(Math.log(period / prev.period)) > 0.23) finish()
    cluster.push({ at: 3 * (start + 160), period })
  }
  finish()
  if (!clusters.length) return unchanged
  const out = x.slice()
  let groups = 0
  for (const c of clusters) {
    const left = c[0].at - 120; const right = c[c.length - 1].at + 120
    const marks: number[] = []
    const firstPeriod = c[0].period
    let first = left
    for (let i = left; i < left + firstPeriod; ++i) if (Math.abs(x[i]) > Math.abs(x[first])) first = i
    marks.push(first)
    const sign = x[first] < 0 ? -1 : 1
    let index = 0
    while (marks[marks.length - 1] < right) {
      const last = marks[marks.length - 1]
      while (index + 1 < c.length && c[index + 1].at <= last) ++index
      const p = c[index].period
      const target = last + p
      const radius = Math.max(5, Math.round(p * 0.12))
      let peak = Math.round(target); let high = -Infinity
      for (let i = peak - radius, end = peak + radius; i <= end; ++i) {
        const score = sign * x[i] * (1 - 0.55 * ((i - target) / radius) ** 2)
        if (score > high) { peak = i; high = score }
      }
      if (peak > right || peak <= last) break
      marks.push(peak)
    }
    if (marks.length < 8) continue
    const buffer = new Float32Array(right - left + 1)
    const weight = new Float32Array(right - left + 1)
    let j = 1
    for (let pos = marks[1]; pos < marks[marks.length - 2];) {
      while (j + 2 < marks.length && pos > (marks[j] + marks[j + 1]) * 0.5) ++j
      const pre = marks[j] - marks[j - 1]; const post = marks[j + 1] - marks[j]
      const offset = Math.round(pos) - left
      for (let k = -pre; k <= post; ++k) {
        const i = offset + k
        if (i < 0 || i >= buffer.length) continue
        const win = ramp(1 - Math.abs(k) / (k < 0 ? pre : post))
        buffer[i] += x[marks[j] + k] * win
        weight[i] += win
      }
      pos += (pre + post) / (2 * ratio)
    }
    const lower = marks[1]; const upper = marks[marks.length - 2]
    for (let i = lower; i < upper; ++i) {
      const n = i - left
      if (weight[n] < 0.15) continue
      const mix = ramp(Math.min(i - lower, upper - i) / 210)
      out[i] = x[i] + mix * (buffer[n] / weight[n] - x[i])
    }
    groups++
  }
  return groups ? { pcm: out, semitones: correction, groups } : unchanged
}

/**
 * 同一参考音的实录在 5–6 kHz 附近会比两侧弱。只筛查明显异常，
 * 例如突然冒出的亮嗓、闷嗓。它不是身份鉴定，不能复原或缓存一个人的声纹。
 * 24 kHz、512 点 Hann 窗，Goertzel 只计算三个频带。按有声帧的中位数比较，
 * 短句放宽阈值。增益、头尾静音与少数几个齿音不会主导整段。
 */
const window512 = Float64Array.from({ length: 512 }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / 511))
const bands = [86, 108, 130].map((lo, i) => Array.from({ length: i === 1 ? 9 : 10 },
  (_, k) => 2 * Math.cos(2 * Math.PI * (lo + 2 * k) / 512)))
function bandDb(win: Float64Array, coeffs: number[], total: number): number {
  let energy = 0
  for (const co of coeffs) {
    let a = 0
    let b = 0
    for (let i = 0; i < 512; i++) {
      const val = win[i] + co * a - b
      b = a
      a = val
    }
    energy += a * a + b * b - a * b * co
  }
  return 10 * Math.log10(Math.max(1e-12, energy / total))
}

export function dashanColorCost(x: Float32Array): number {
  if (x.length < 19200) return 0
  let mean = 0
  for (const v of x) mean += v * v
  const cutoff = Math.max(1e-9, 0.2 * mean / x.length) * 512
  const win = new Float64Array(512)
  const results: number[][] = [[], [], []]
  for (let pos = 0; pos + win.length <= x.length; pos += 480) {
    let energy = 0
    let sum = 0
    for (let i = 0; i < win.length; i++) {
      const v = x[pos + i]
      energy += v * v
      win[i] = v * window512[i]
      sum += win[i] * win[i]
    }
    if (energy < cutoff || sum < 1e-8) continue
    // 正频率取一半、隔一个频点采样再取一半。
    for (let k = 0; k < bands.length; k++) results[k].push(bandDb(win, bands[k], sum * 128))
  }
  if (results[0].length < 22) return 0
  const [lo, mid, hi] = results.map(r => r.sort((a, b) => a - b)[Math.floor(r.length / 2)])
  const slack = results[0].length < 65 ? 1.6 : 0
  const diff = Math.max(mid - hi + 0.7, mid - lo + 0.8, mid + 40, -56 - mid)
  return diff > slack ? Math.min(7, 2.5 + diff - slack) : 0
}
