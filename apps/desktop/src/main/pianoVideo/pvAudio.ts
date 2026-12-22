/**
 * 视频扒谱的音轨分析：时间对齐、八度核对、力度估计、音高核对。
 *
 * - 对齐：用起音包络与音符起点互相关，先估整体偏移，再跟踪长视频的局部音画漂移。
 *   实测这条偏移在整首歌里很稳（Rousseau 的视频约 +160ms：真正的击键位置在键盘顶边下面一截）。
 * - **八度**：整份转录整体移 -2..+2 个八度，各画一张「预测的半音频谱图」和音轨的半音频谱图比余弦相似度（见 octaveVoteBySpectrogram）。
 * - **力度**：只测触键附近本音的前八个泛音分量，按下一次同键落键缩短窗口。长窗仅用于核对音高。
 *   画面里没有力度信息，这只是估计。
 *
 * 只用 Node 内置能力（跑在 worker 线程里）。
 */
import { PV_SAMPLE_RATE } from './pvMedia'

/** 迭代式 radix-2 FFT（原地） */
function fft(re: Float32Array, im: Float32Array): void {
  const n = re.length
  for (let i = 1, j = 0; i < n; i += 1) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      const tr = re[i]
      re[i] = re[j]
      re[j] = tr
      const ti = im[i]
      im[i] = im[j]
      im[j] = ti
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len
    const wr = Math.cos(ang)
    const wi = Math.sin(ang)
    const half = len >> 1
    for (let i = 0; i < n; i += len) {
      let cr = 1
      let ci = 0
      for (let k = 0; k < half; k += 1) {
        const a = i + k
        const b = a + half
        const xr = re[b] * cr - im[b] * ci
        const xi = re[b] * ci + im[b] * cr
        re[b] = re[a] - xr
        im[b] = im[a] - xi
        re[a] += xr
        im[a] += xi
        const nr = cr * wr - ci * wi
        ci = cr * wi + ci * wr
        cr = nr
      }
    }
  }
}

export function hann(n: number): Float32Array {
  const w = new Float32Array(n)
  for (let i = 0; i < n; i += 1) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1))
  return w
}

/** 一段音频（从 start 采样开始，n 点，加汉宁窗）的幅度谱；越界部分补零 */
export function magnitude(pcm: Float32Array, start: number, n: number, win: Float32Array, re: Float32Array, im: Float32Array, out: Float32Array): void {
  for (let i = 0; i < n; i += 1) {
    const s = start + i
    re[i] = s >= 0 && s < pcm.length ? pcm[s] * win[i] : 0
    im[i] = 0
  }
  fft(re, im)
  for (let i = 0; i < out.length; i += 1) out[i] = Math.hypot(re[i], im[i])
}

export type OnsetEnvelope = { env: Float32Array; t0: number; dt: number }

/** 起音包络：对数幅度谱的正向差分之和，减去 0.5 秒滑动平均，只留尖峰 */
export function onsetEnvelope(pcm: Float32Array, isCancelled: () => boolean): OnsetEnvelope {
  const n = 1024
  const hop = 110
  const frames = Math.max(0, 1 + Math.floor((pcm.length - n) / hop))
  const win = hann(n)
  const re = new Float32Array(n)
  const im = new Float32Array(n)
  const mag = new Float32Array(n / 2 + 1)
  const prev = new Float32Array(n / 2 + 1)
  const flux = new Float32Array(frames)
  for (let f = 0; f < frames; f += 1) {
    if ((f & 255) === 0 && isCancelled()) break
    magnitude(pcm, f * hop, n, win, re, im, mag)
    let s = 0
    for (let i = 0; i < mag.length; i += 1) {
      const v = Math.log1p(100 * mag[i])
      if (f > 0 && v > prev[i]) s += v - prev[i]
      prev[i] = v
    }
    flux[f] = s
  }
  const k = Math.round(0.5 * PV_SAMPLE_RATE / hop)
  const env = new Float32Array(frames)
  let acc = 0
  // 居中滑动平均（窗口 k 帧）
  const prefix = new Float64Array(frames + 1)
  for (let i = 0; i < frames; i += 1) {
    acc += flux[i]
    prefix[i + 1] = acc
  }
  for (let i = 0; i < frames; i += 1) {
    const a = Math.max(0, i - (k >> 1))
    const b = Math.min(frames, i + (k >> 1))
    const base = (prefix[b] - prefix[a]) / Math.max(1, b - a)
    env[i] = Math.max(0, flux[i] - base)
  }
  // 第 f 个差值属于两帧中心之间，取时间中点。避免把整个音轨系统性地推迟半帧。
  return { env, t0: (n - hop) / 2 / PV_SAMPLE_RATE, dt: hop / PV_SAMPLE_RATE }
}

/** 画面起点整体平移多少秒后和音轨起音最吻合。sharpness = 峰值 / 所有候选的中位数 */
export function bestLag(envelope: OnsetEnvelope, onsets: number[], maxLag = 0.6, step = 0.002): { lag: number; sharpness: number } {
  const { env, t0, dt } = envelope
  if (onsets.length < 8 || env.length < 10) return { lag: 0, sharpness: 0 }
  const at = (t: number): number => {
    const x = (t - t0) / dt
    const i = Math.floor(x)
    if (i < 0 || i + 1 >= env.length) return 0
    const f = x - i
    return env[i] * (1 - f) + env[i + 1] * f
  }
  const scores: number[] = []
  const lags: number[] = []
  for (let lag = -maxLag; lag <= maxLag + 1e-9; lag += step) {
    let s = 0
    for (const t of onsets) s += at(t + lag)
    scores.push(s / onsets.length)
    lags.push(lag)
  }
  let best = 0
  for (let i = 1; i < scores.length; i += 1) {
    if (scores[i] > scores[best] + 1e-9 || (Math.abs(scores[i] - scores[best]) <= 1e-9 &&
      Math.abs(lags[i]) < Math.abs(lags[best]))) best = i
  }
  const sorted = scores.slice().sort((a, b) => a - b)
  const med = sorted[sorted.length >> 1]
  // 稀疏乐句有一半以上的候选值为零。至少四个起音支持同一偏移，不能靠一次孤立噪声对齐。
  const base = Math.max(med, scores[best] / 200)
  if (!(base > 0)) return { lag: 0, sharpness: 0 }
  const support = onsets.filter(t => at(t + lags[best]) >= scores[best] * 0.16).length
  if (support < Math.max(4, onsets.length * 0.13)) return { lag: 0, sharpness: 0 }
  return { lag: Math.round(lags[best] * 1000) / 1000, sharpness: scores[best] / base }
}

type AudioAnchor = { time: number; lag: number }

/** 有些补帧或重新编码过的演奏，前后段的音画差会变。只在全曲峰值附近寻找局部峰，
 * 用多个起音一起确认，避免把单个和弦的先后落键吸到同一个时刻。弱信号、短片保留全局偏移。 */
export function alignmentAnchors(envelope: OnsetEnvelope, onsets: number[], globalLag: number): AudioAnchor[] {
  if (onsets.length < 40 || onsets[onsets.length - 1] - onsets[0] < 25) return []
  const anchors: AudioAnchor[] = []
  const radius = 9
  let lo = 0
  let hi = 0
  for (let t = onsets[0] + radius / 2; t <= onsets[onsets.length - 1]; t += radius) {
    while (lo < onsets.length && onsets[lo] < t - radius) lo += 1
    while (hi < onsets.length && onsets[hi] <= t + radius) hi += 1
    if (hi - lo < 16) continue
    const local = onsets.slice(lo, hi).map(time => time + globalLag)
    const peak = bestLag(envelope, local, 0.08, 0.002)
    if (peak.sharpness < 2 || Math.abs(peak.lag) >= 0.078) continue
    anchors.push({ time: t, lag: Math.round((globalLag + peak.lag) * 1000) / 1000 })
  }
  if (anchors.length < 3) return []
  // 去除单独跳到相邻节拍的异常点；只在确实有漂移时使用分段对齐。
  const stable = anchors.filter(({ lag }, i) => {
    const prev = anchors[Math.max(0, i - 1)].lag
    const next = anchors[Math.min(i + 1, anchors.length - 1)].lag
    return Math.abs(lag - (prev + next) / 2) < 0.025
  })
  const lags = stable.map(a => a.lag)
  return stable.length >= 3 && Math.max(...lags) - Math.min(...lags) >= 0.012 ? stable : []
}

export function alignedTime(time: number, globalLag: number, anchors?: AudioAnchor[]): number {
  if (!anchors?.length) return time + globalLag
  if (time <= anchors[0].time) return time + anchors[0].lag
  let low = 0
  let high = anchors.length - 1
  if (time >= anchors[high].time) return time + anchors[high].lag
  while (high - low > 1) {
    const mid = (low + high) >> 1
    if (anchors[mid].time <= time) low = mid
    else high = mid
  }
  const a = anchors[low]
  const b = anchors[high]
  return time + a.lag + (b.lag - a.lag) * (time - a.time) / (b.time - a.time)
}

export const freqOf = (midi: number): number => 440 * 2 ** ((midi - 69) / 12)

/** 视频在长音中间剪开时，画面只知道首帧已经触键。若声音本来就比画面晚，
 * 可以从开头短窗里找回尚未响起的那一次击键。没有本音能量增长就仍按已按住处理。 */
export function openingAttack(pcm: Float32Array, envelope: OnsetEnvelope, midi: number, until: number): number {
  const { env, t0, dt } = envelope
  const limit = Math.min(0.25, until)
  if (limit < 0.04) return 0
  let peak = 0
  for (let i = 1; i < env.length && t0 + i * dt <= limit; i += 1) {
    if (env[i] > env[peak]) peak = i
  }
  const time = t0 + peak * dt
  if (!peak || time < 0.04) return 0
  const n = Math.round(Math.min(time, 0.065) * PV_SAMPLE_RATE)
  const window = hann(n)
  const energy = (start: number): number => {
    let sum = 0
    for (let h = 1; h <= 5; h += 1) {
      const frequency = freqOf(midi) * h
      if (frequency >= PV_SAMPLE_RATE / 2) break
      const coeff = 2 * Math.cos(2 * Math.PI * frequency / PV_SAMPLE_RATE)
      let a = 0
      let b = 0
      for (let i = 0; i < n; i += 1) {
        const v = window[i] * (pcm[start + i] ?? 0) + coeff * a - b
        b = a
        a = v
      }
      sum += Math.sqrt(Math.max(0, a * a + b * b - coeff * a * b))
    }
    return sum
  }
  const before = energy(Math.round(time * PV_SAMPLE_RATE) - n)
  const after = energy(Math.round((time + 0.015) * PV_SAMPLE_RATE))
  return after > Math.max(1e-6, 1.8 * before) ? time : 0
}

export type NoteForAudio = { midi: number; start: number; end?: number }

export type AudioNoteAnalysis = {
  /** 按 notes 的顺序 */
  velocities: number[]
  /** 本音谐波能量高于上下半音的占比 */
  pitchAgree: number
  /** 有可用能量测量的音符数。静音和片尾窗不够时保留默认力度。 */
  measured: number
}

export type OctaveVote = {
  /** -2..2 每个候选八度修正的得分（预测谱和实际谱的余弦相似度） */
  scores: number[]
  vote: number
  /** 第一名比第二名高出的比例（相对第一名） */
  margin: number
}

/**
 * 八度核对：把整份转录（整体移 -2..+2 个八度）画成「预测的半音频谱图」，和音轨的半音频谱图算余弦相似度。
 *
 * 不逐音判断：钢琴曲里和弦的五度、三度到处都是，单看一个音的谐波，认低一个八度时「本该空着的」位置
 * 常常正好被和声填上，分不出来。整份一起比，和声都在预测里，认错八度的那份会在没有音的地方预测出能量。
 */
export function octaveVoteBySpectrogram(pcm: Float32Array, notes: Array<NoteForAudio & { end: number }>, isCancelled: () => boolean): OctaveVote {
  const sr = PV_SAMPLE_RATE
  const n = 4096
  const hopSec = 0.05
  const LOW = 12
  const HIGH = 127
  const B = HIGH - LOW + 1
  const frames = Math.max(0, Math.floor((pcm.length / sr - n / sr) / hopSec))
  const empty: OctaveVote = { scores: [0, 0, 0, 0, 0], vote: 0, margin: 0 }
  if (frames < 20 || !notes.length) return empty
  const win = hann(n)
  const re = new Float32Array(n)
  const im = new Float32Array(n)
  const spec = new Float32Array(n / 2 + 1)
  const binHz = sr / n
  // 每个半音的频率范围（±0.5 半音）对应的 FFT 下标
  const lo = new Int32Array(B)
  const hi = new Int32Array(B)
  for (let b = 0; b < B; b += 1) {
    const f = 440 * 2 ** ((b + LOW - 69) / 12)
    lo[b] = Math.max(1, Math.floor((f * 2 ** (-0.5 / 12)) / binHz))
    hi[b] = Math.min(spec.length - 1, Math.max(lo[b], Math.ceil((f * 2 ** (0.5 / 12)) / binHz)))
  }
  const actual = new Float32Array(frames * B)
  const row = new Float32Array(B)
  for (let t = 0; t < frames; t += 1) {
    if (t % 500 === 0 && isCancelled()) return empty
    magnitude(pcm, Math.round(t * hopSec * sr), n, win, re, im, spec)
    for (let b = 0; b < B; b += 1) {
      let m = 0
      for (let i = lo[b]; i <= hi[b]; i += 1) if (spec[i] > m) m = spec[i]
      row[b] = Math.log1p(m)
    }
    // 减掉这一帧的中位数：只留高出底噪的谱峰
    const sorted = Array.from(row).sort((a, b) => a - b)
    const med = sorted[B >> 1]
    for (let b = 0; b < B; b += 1) actual[t * B + b] = Math.max(0, row[b] - med)
  }
  let normA = 0
  for (const v of actual) normA += v * v
  normA = Math.sqrt(normA) || 1
  const HARM = [1, 2, 3, 4, 5, 6].map((h) => ({ shift: Math.round(12 * Math.log2(h)), w: 1 / h }))
  const predicted = new Float32Array(frames * B)
  const scores: number[] = []
  for (let s = -2; s <= 2; s += 1) {
    predicted.fill(0)
    for (const note of notes) {
      // 钢琴音衰减得快：只算起音后 1 秒内
      const t0 = Math.max(0, Math.ceil(note.start / hopSec))
      const t1 = Math.min(frames, Math.ceil(Math.min(note.end, note.start + 1) / hopSec))
      for (const h of HARM) {
        const b = note.midi + 12 * s + h.shift - LOW
        if (b < 0 || b >= B) continue
        for (let t = t0; t < t1; t += 1) predicted[t * B + b] += h.w
      }
    }
    let dot = 0
    let normP = 0
    for (let i = 0; i < predicted.length; i += 1) {
      const p = predicted[i]
      if (!p) continue
      dot += p * actual[i]
      normP += p * p
    }
    scores.push(normP > 0 ? dot / (Math.sqrt(normP) * normA) : 0)
  }
  let vote = 0
  for (let s = -2; s <= 2; s += 1) if (scores[s + 2] > scores[vote + 2]) vote = s
  const second = Math.max(...scores.filter((_, i) => i !== vote + 2))
  const best = scores[vote + 2]
  return { scores, vote, margin: best > 0 ? (best - second) / best : 0 }
}

/** 单独测触键。长窗峰值靠近起音后 216ms，短音此时可能已经收音或正好弹出下一次。
 * 以约 80ms 为主，连击时缩到下一次起音之前。低音的高次谐波也能帮助分辨和弦里的音。
 * 补零只细化频率采样，不让下一次击键参与测量。 */
function attackLevels(pcm: Float32Array, notes: NoteForAudio[], isCancelled: () => boolean): number[] {
  const sr = PV_SAMPLE_RATE
  const n = 4096
  const re = new Float32Array(n)
  const im = new Float32Array(n)
  const spec = new Float32Array(n / 2 + 1)
  const windows = new Map<number, Float32Array>()
  const levels = new Array<number>(notes.length).fill(Number.NaN)
  const next = new Float64Array(128).fill(Infinity)
  for (let i = notes.length - 1; i >= 0; i--) {
    if ((i & 63) === 0 && isCancelled()) break
    const { midi, start, end } = notes[i]
    const offset = Math.round((start + 0.002) * sr)
    const maxMs = Math.min(84, (next[midi] - start - 0.006) * 1000,
      end === undefined ? 84 : Math.max(48, (end - start) * 1000 + 8), (pcm.length - offset) * 1000 / sr)
    next[midi] = start
    const ms = Math.floor(maxMs / 4) * 4
    if (offset < 0 || ms < 28) continue
    const count = Math.round(ms * sr / 1000)
    let window = windows.get(count)
    if (!window) {
      window = new Float32Array(n)
      window.set(hann(count))
      windows.set(count, window)
    }
    magnitude(pcm, offset, n, window, re, im, spec)
    const fundamental = freqOf(midi) * n / sr
    let amount = 0
    for (let h = 1; h <= 8; h++) {
      const center = h * fundamental
      if (center > n / 2 - 2) break
      const radius = Math.max(0.49, center * 0.009)
      const last = Math.min(spec.length - 1, Math.round(center + radius))
      let peak = 0
      for (let b = Math.round(center - radius); b <= last; b++) peak = Math.max(peak, spec[b])
      amount += peak
    }
    if (amount / count > 1e-6) levels[i] = 20 * Math.log10(amount / count)
  }
  return levels
}

/** 长窗分开相邻半音，短窗估力度。输入已对齐音轨时间，按起音排序。 */
export function analyzeNotes(pcm: Float32Array, notes: NoteForAudio[], isCancelled: () => boolean): AudioNoteAnalysis {
  const n = 8192
  const sr = PV_SAMPLE_RATE
  const win = hann(n)
  const re = new Float32Array(n)
  const im = new Float32Array(n)
  const spec = new Float32Array(n / 2 + 1)
  const binHz = sr / n
  const nyq = sr / 2 - 50

  /** f 附近 ±0.3 半音内的峰值 */
  const peak = (f: number): number => {
    if (f <= 20 || f >= nyq) return 0
    const lo = Math.max(1, Math.floor((f * 2 ** (-0.3 / 12)) / binHz))
    const hi = Math.min(spec.length - 1, Math.ceil((f * 2 ** (0.3 / 12)) / binHz))
    let m = 0
    for (let i = lo; i <= hi; i += 1) if (spec[i] > m) m = spec[i]
    return m
  }
  /** 1..5 次谐波，按 1/h 加权 */
  const harmonic = (midi: number): number => {
    const f0 = freqOf(midi)
    let e = 0
    for (let h = 1; h <= 5; h += 1) e += peak(f0 * h) / h
    return e
  }
  const loud = attackLevels(pcm, notes, isCancelled)
  let agree = 0
  let checked = 0
  for (let i = 0; i < notes.length; i += 1) {
    if (i % 64 === 0 && isCancelled()) break
    const note = notes[i]
    const start = Math.round((note.start - 0.085) * sr)
    if (!Number.isFinite(loud[i])) continue
    magnitude(pcm, start, n, win, re, im, spec)
    const own = harmonic(note.midi)
    const nb = Math.max(harmonic(note.midi - 1), harmonic(note.midi + 1))
    checked += 1
    if (own > nb) agree += 1
  }

  // 力度：去掉随音高的线性趋势，按 z 分数映射
  const idx = loud.map((v, i) => (Number.isFinite(v) ? i : -1)).filter((i) => i >= 0)
  const velocities = new Array(notes.length).fill(80)
  if (idx.length >= 8) {
    let sx = 0
    let sy = 0
    let sxx = 0
    let sxy = 0
    for (const i of idx) {
      const x = notes[i].midi
      sx += x
      sy += loud[i]
      sxx += x * x
      sxy += x * loud[i]
    }
    const c = idx.length
    const den = c * sxx - sx * sx
    const slope = den !== 0 ? (c * sxy - sx * sy) / den : 0
    const icpt = (sy - slope * sx) / c
    const res = idx.map((i) => loud[i] - (icpt + slope * notes[i].midi))
    const mu = res.reduce((a, b) => a + b, 0) / res.length
    const sd = Math.sqrt(res.reduce((a, b) => a + (b - mu) * (b - mu), 0) / res.length)
    idx.forEach((i, j) => {
      // 同一力度的琴音也有底噪与录音差别，不能把不足一分贝的扰动放大成强弱跳变。
      const z = (res[j] - mu) / Math.max(2.5, sd)
      velocities[i] = Math.round(Math.min(120, Math.max(30, 80 + 16 * z)))
    })
  }
  return { velocities, pitchAgree: checked ? agree / checked : 0, measured: idx.length }
}
