/**
 * AI 节拍检测（Beat This!）的前后处理：纯函数，不碰 Node / Electron，推理线程和自检脚本共用。
 *
 * 和官方 Python 实现（github.com/CPJKU/beat_this，MIT）逐步对齐，自检 tmp-audit/beat-ai/parity.cjs 逐数比过：
 * - 频谱 logMelSpectrogram = beat_this.preprocessing.LogMelSpect：22050 Hz 单声道，n_fft 1024、hop 441（50 帧/秒），
 *   周期 Hann 窗，两头各按反射补 512 个采样（torch.stft center=True），幅度谱除以 √1024（normalized="frame_length"），
 *   128 个 slaney 刻度的三角滤波器（30–11000 Hz，不做面积归一），再 log1p(1000·x)；
 * - 分块推理 chunkStarts / chunkInput / aggregateChunks = beat_this.inference.split_predict_aggregate：
 *   一块 1500 帧（训练长度），两头各扔 6 帧，块和块重叠的地方前一块说了算（keep_first），没盖到的帧是 -1000；
 * - 后处理 minimalPeaks = beat_this.model.postprocessor 的 "minimal"：logit 在前后 3 帧（±60 ms）里最大、且 > 0（概率 > 0.5）算一个峰，
 *   挨着的峰（相差 ≤ 1 帧）取平均，帧号 / 50 = 秒；强拍挪到最近的拍点上再去重。
 *
 * 官方另一种后处理（madmom 的 DBN）不用：madmom 的模型和 DBN 是非商用许可。
 * 这里自己补一步 tidyBeats（不在官方流程里）：去掉挤在一起的多余拍、补上漏掉的拍、按小节位置把强拍理顺 ——
 * minimal 后处理出来的拍点在安静段会漏几拍、强拍偶尔多一个少一个，卡点剪辑要的是连续、整齐的网格。
 */

export const BEAT_SAMPLE_RATE = 22050
/** 模型输出的帧率：hop 441 / 22050 Hz = 20 ms 一帧 */
export const BEAT_FPS = 50
export const N_MELS = 128
const N_FFT = 1024
const HOP = 441
const F_MIN = 30
const F_MAX = 11000
/** 一块的帧数（模型训练时的长度，30 秒） */
export const CHUNK_FRAMES = 1500
/** 每块两头扔掉的帧数（模型训练时边缘不算损失，边缘的预测不可信） */
export const CHUNK_BORDER = 6

// ── 对数梅尔频谱 ─────────────────────────────────────────────────────

function hzToMelSlaney(f: number): number {
  const fSp = 200 / 3
  const minLogHz = 1000
  const minLogMel = minLogHz / fSp
  const logstep = Math.log(6.4) / 27
  return f >= minLogHz ? minLogMel + Math.log(f / minLogHz) / logstep : f / fSp
}

function melToHzSlaney(m: number): number {
  const fSp = 200 / 3
  const minLogHz = 1000
  const minLogMel = minLogHz / fSp
  const logstep = Math.log(6.4) / 27
  return m >= minLogMel ? minLogHz * Math.exp(logstep * (m - minLogMel)) : fSp * m
}

type MelBank = { lo: Int32Array; weights: Float64Array[] }
let melBankCache: MelBank | null = null

/**
 * torchaudio.functional.melscale_fbanks(n_freqs=513, f_min=30, f_max=11000, n_mels=128, sample_rate=22050, norm=None, mel_scale="slaney")，
 * 存成每个梅尔带「从第几个频点起、往后的权重」（三角形以外全是 0）。
 */
function melBank(): MelBank {
  if (melBankCache) return melBankCache
  const nFreqs = N_FFT / 2 + 1
  // torch.linspace(0, sample_rate // 2, n_freqs)：注意是整除，11025
  const top = Math.floor(BEAT_SAMPLE_RATE / 2)
  const freqs = new Float64Array(nFreqs)
  for (let k = 0; k < nFreqs; k += 1) freqs[k] = (top * k) / (nFreqs - 1)
  const mMin = hzToMelSlaney(F_MIN)
  const mMax = hzToMelSlaney(F_MAX)
  const pts = new Float64Array(N_MELS + 2)
  for (let i = 0; i < N_MELS + 2; i += 1) pts[i] = melToHzSlaney(mMin + ((mMax - mMin) * i) / (N_MELS + 1))
  const lo = new Int32Array(N_MELS)
  const weights: Float64Array[] = []
  for (let m = 0; m < N_MELS; m += 1) {
    const left = pts[m]
    const center = pts[m + 1]
    const right = pts[m + 2]
    const row: number[] = []
    let first = -1
    for (let k = 0; k < nFreqs; k += 1) {
      const down = (freqs[k] - left) / (center - left)
      const up = (right - freqs[k]) / (right - center)
      const w = Math.max(0, Math.min(down, up))
      if (w > 0) {
        if (first < 0) first = k
        row.length = k - first + 1
        row[k - first] = w
      }
    }
    lo[m] = Math.max(0, first)
    weights.push(Float64Array.from(row, (v) => v ?? 0))
  }
  melBankCache = { lo, weights }
  return melBankCache
}

type FftPlan = { rev: Uint32Array; cos: Float64Array; sin: Float64Array }
let fftPlanCache: FftPlan | null = null

function fftPlan(): FftPlan {
  if (fftPlanCache) return fftPlanCache
  const n = N_FFT
  const bits = Math.log2(n)
  const rev = new Uint32Array(n)
  for (let i = 0; i < n; i += 1) {
    let r = 0
    for (let b = 0; b < bits; b += 1) r = (r << 1) | ((i >> b) & 1)
    rev[i] = r
  }
  const cos = new Float64Array(n / 2)
  const sin = new Float64Array(n / 2)
  for (let i = 0; i < n / 2; i += 1) {
    cos[i] = Math.cos((2 * Math.PI * i) / n)
    sin[i] = -Math.sin((2 * Math.PI * i) / n)
  }
  fftPlanCache = { rev, cos, sin }
  return fftPlanCache
}

/** 原地复数 FFT（基 2，长度 N_FFT） */
function fftInPlace(re: Float64Array, im: Float64Array, plan: FftPlan): void {
  const n = re.length
  for (let i = 0; i < n; i += 1) {
    const j = plan.rev[i]
    if (j > i) {
      const tr = re[i]
      re[i] = re[j]
      re[j] = tr
      const ti = im[i]
      im[i] = im[j]
      im[j] = ti
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1
    const step = n / size
    for (let start = 0; start < n; start += size) {
      for (let k = 0; k < half; k += 1) {
        const wr = plan.cos[k * step]
        const wi = plan.sin[k * step]
        const a = start + k
        const b = a + half
        const xr = re[b] * wr - im[b] * wi
        const xi = re[b] * wi + im[b] * wr
        re[b] = re[a] - xr
        im[b] = im[a] - xi
        re[a] += xr
        im[a] += xi
      }
    }
  }
}

/** 反射补边后第 i 个采样（i 可以是负数或越过末尾，torch reflect：不重复边上那个采样） */
function reflectIndex(i: number, len: number): number {
  let j = i
  // 只补 512 个采样，正常情况一次就落回来；极短的音频（< 513 个采样）多折几次也不越界
  for (let guard = 0; guard < 8 && (j < 0 || j >= len); guard += 1) {
    if (j < 0) j = -j
    if (j >= len) j = 2 * (len - 1) - j
  }
  return Math.min(len - 1, Math.max(0, j))
}

/** 帧数 = 1 + ⌊采样数 / 441⌋（torch.stft center=True） */
export function spectFrames(samples: number): number {
  return samples > 0 ? 1 + Math.floor(samples / HOP) : 0
}

/**
 * 22050 Hz 单声道 → [帧数 × 128] 的 log1p(1000 · 梅尔幅度谱)，行优先。
 * onProgress(done, total) 每 1000 帧回调一次（长曲子要几百毫秒，推理线程里跑，不卡主进程）。
 */
export function logMelSpectrogram(pcm: Float32Array, onProgress?: (done: number, total: number) => void): { data: Float32Array; frames: number } {
  const len = pcm.length
  const frames = spectFrames(len)
  const data = new Float32Array(frames * N_MELS)
  if (!frames) return { data, frames }
  const plan = fftPlan()
  const bank = melBank()
  const window = new Float64Array(N_FFT)
  // torch.hann_window(1024) 默认 periodic=True：分母是 N 不是 N-1
  for (let n = 0; n < N_FFT; n += 1) window[n] = 0.5 - 0.5 * Math.cos((2 * Math.PI * n) / N_FFT)
  const re = new Float64Array(N_FFT)
  const im = new Float64Array(N_FFT)
  const mag = new Float64Array(N_FFT / 2 + 1)
  const scale = 1 / Math.sqrt(N_FFT)
  const pad = N_FFT / 2
  for (let t = 0; t < frames; t += 1) {
    const origin = t * HOP - pad
    if (origin >= 0 && origin + N_FFT <= len) {
      for (let n = 0; n < N_FFT; n += 1) re[n] = pcm[origin + n] * window[n]
    } else {
      for (let n = 0; n < N_FFT; n += 1) re[n] = pcm[reflectIndex(origin + n, len)] * window[n]
    }
    im.fill(0)
    fftInPlace(re, im, plan)
    for (let k = 0; k <= N_FFT / 2; k += 1) mag[k] = Math.sqrt(re[k] * re[k] + im[k] * im[k]) * scale
    const row = t * N_MELS
    for (let m = 0; m < N_MELS; m += 1) {
      const w = bank.weights[m]
      const k0 = bank.lo[m]
      let sum = 0
      for (let i = 0; i < w.length; i += 1) sum += w[i] * mag[k0 + i]
      data[row + m] = Math.log1p(1000 * sum)
    }
    if (onProgress && t % 1000 === 999) onProgress(t + 1, frames)
  }
  return { data, frames }
}

// ── 分块推理 ─────────────────────────────────────────────────────────

/** 每块从第几帧起（可以是负数 = 前面补 0）。和 split_piece(avoid_short_end=True) 一样 */
export function chunkStarts(frames: number): number[] {
  const step = CHUNK_FRAMES - 2 * CHUNK_BORDER
  const starts: number[] = []
  for (let s = -CHUNK_BORDER; s < frames - CHUNK_BORDER; s += step) starts.push(s)
  // 最后一块往前挪，正好收在曲子末尾（不要一块很短的尾巴）
  if (frames > step && starts.length) starts[starts.length - 1] = frames - (CHUNK_FRAMES - CHUNK_BORDER)
  return starts
}

/** 一块的输入：[len × 128]，越出曲子两头的部分补 0 */
export function chunkInput(spect: Float32Array, frames: number, start: number): { data: Float32Array; len: number } {
  const from = Math.max(start, 0)
  const to = Math.min(start + CHUNK_FRAMES, frames)
  const left = Math.max(0, -start)
  const right = Math.max(0, Math.min(CHUNK_BORDER, start + CHUNK_FRAMES - frames))
  const len = left + Math.max(0, to - from) + right
  const data = new Float32Array(len * N_MELS)
  if (to > from) data.set(spect.subarray(from * N_MELS, to * N_MELS), left * N_MELS)
  return { data, len }
}

export type FrameLogits = { beat: Float32Array; downbeat: Float32Array }

/** 各块的预测拼回整首：两头各扔 CHUNK_BORDER 帧，重叠处前一块说了算；没盖到的帧 -1000 */
export function aggregateChunks(frames: number, starts: number[], preds: FrameLogits[]): FrameLogits {
  const beat = new Float32Array(frames).fill(-1000)
  const downbeat = new Float32Array(frames).fill(-1000)
  for (let c = starts.length - 1; c >= 0; c -= 1) {
    const s = starts[c]
    const p = preds[c]
    const n = p.beat.length - 2 * CHUNK_BORDER
    for (let i = 0; i < n; i += 1) {
      const at = s + CHUNK_BORDER + i
      if (at < 0 || at >= frames) continue
      beat[at] = p.beat[CHUNK_BORDER + i]
      downbeat[at] = p.downbeat[CHUNK_BORDER + i]
    }
  }
  return { beat, downbeat }
}

/** 整首分块跑模型。run 由调用方给（推理线程里是 onnxruntime 会话，自检里也一样） */
export async function predictFrames(
  spect: Float32Array,
  frames: number,
  run: (input: Float32Array, len: number) => Promise<FrameLogits>
): Promise<FrameLogits & { chunks: number }> {
  const starts = chunkStarts(frames)
  const preds: FrameLogits[] = []
  for (const start of starts) {
    const { data, len } = chunkInput(spect, frames, start)
    const out = await run(data, len)
    if (out.beat.length !== len || out.downbeat.length !== len) throw new Error(`模型输出长度不对：输入 ${len} 帧，输出 ${out.beat.length} / ${out.downbeat.length}`)
    preds.push(out)
  }
  return { ...aggregateChunks(frames, starts, preds), chunks: starts.length }
}

// ── 官方 minimal 后处理 ─────────────────────────────────────────────

/** logit 在前后 3 帧里最大（并列的都算）且 > 0 的帧（F.max_pool1d(x, 7, 1, 3)） */
export function peakFrames(x: Float32Array): number[] {
  const n = x.length
  const out: number[] = []
  for (let i = 0; i < n; i += 1) {
    const v = x[i]
    if (!(v > 0)) continue
    let top = true
    for (let d = -3; d <= 3 && top; d += 1) {
      const j = i + d
      if (d !== 0 && j >= 0 && j < n && x[j] > v) top = false
    }
    if (top) out.push(i)
  }
  return out
}

/** 相差不超过 width 帧的一串峰换成它们的平均位置（和 deduplicate_peaks 一样按滑动平均比） */
export function deduplicatePeaks(peaks: number[], width = 1): number[] {
  const out: number[] = []
  if (!peaks.length) return out
  let p = peaks[0]
  let c = 1
  for (let k = 1; k < peaks.length; k += 1) {
    const p2 = peaks[k]
    if (p2 - p <= width) {
      c += 1
      p += (p2 - p) / c
    } else {
      out.push(p)
      p = p2
      c = 1
    }
  }
  out.push(p)
  return out
}

/** 官方 minimal 后处理：拍点、强拍（秒）。强拍挪到最近的拍点上、去重、升序 */
export function minimalPeaks(logits: FrameLogits): { beats: number[]; downbeats: number[] } {
  const beats = deduplicatePeaks(peakFrames(logits.beat)).map((f) => f / BEAT_FPS)
  const raw = deduplicatePeaks(peakFrames(logits.downbeat)).map((f) => f / BEAT_FPS)
  if (!beats.length) return { beats, downbeats: [...new Set(raw)].sort((a, b) => a - b) }
  const snapped = raw.map((d) => {
    let best = 0
    let dist = Number.POSITIVE_INFINITY
    for (let i = 0; i < beats.length; i += 1) {
      const e = Math.abs(beats[i] - d)
      if (e < dist) {
        dist = e
        best = i
      }
    }
    return beats[best]
  })
  return { beats, downbeats: [...new Set(snapped)].sort((a, b) => a - b) }
}

// ── 整理成卡点网格（自己加的一步） ────────────────────────────────────

const sigmoid = (x: number): number => 1 / (1 + Math.exp(-x))

/** t 秒附近（±reach 帧）logit 的最大值换成概率 */
function activationAt(logit: Float32Array, t: number, reach: number): number {
  const f = t * BEAT_FPS
  let best = Number.NEGATIVE_INFINITY
  for (let k = Math.floor(f) - reach; k <= Math.ceil(f) + reach; k += 1) if (k >= 0 && k < logit.length && logit[k] > best) best = logit[k]
  return Number.isFinite(best) ? sigmoid(best) : 0
}

function median(values: number[]): number {
  if (!values.length) return 0
  const s = [...values].sort((a, b) => a - b)
  const mid = s.length >> 1
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

/** 第 i 个拍距附近（前后各 8 个）的拍距中位数：跟得住曲子中途变速 */
function localIntervals(beats: number[]): number[] {
  const gaps = beats.slice(1).map((t, i) => t - beats[i])
  return gaps.map((_, i) => median(gaps.slice(Math.max(0, i - 8), Math.min(gaps.length, i + 9))))
}

export type BeatGrid = {
  beats: number[]
  downbeats: number[]
  bpm: number
  beatsPerBar: number
  /** 0–1：模型测到的拍点上的平均概率 × 不用补的拍占比 */
  confidence: number
  /** 模型原始拍点 / 强拍个数；整理时去掉几拍、补上几拍（其中几拍吸附到了模型激活的局部峰上） */
  raw: { beats: number; downbeats: number; removed: number; added: number; snapped: number }
}

/** 挤得太近（< 0.6 个局部拍距）的两拍留模型更有把握的那个；强拍优先留 */
const TOO_CLOSE = 0.6
/** 按选定层级理顺时：拍距 < 0.65 个参考拍距算倍速段里多出来的半拍，> 1.5 个算漏了拍 */
const HALF_GAP = 0.65
const GAP = 1.5
/** 空白超过 16 拍（4 小节）不补：多半是一段没有节拍的间奏 / 对白，不是漏检 */
const MAX_FILL_BEATS = 16
/** 一档层级占全曲时长 15% 以上才算「模型在这档上跟过」 */
const LEVEL_SHARE = 0.15
/** 两档都跟过、强拍又说不清时取快的那档，但不超过这个速度（再快的拍子剪起来太碎） */
const LEVEL_MAX_BPM = 180
/** 按强拍定层级：一小节离 3 拍或 4 拍差不到 2^0.3 倍（约 ±23%）才算强拍说得清 */
const METER_FIT = 0.3
/** 补上的拍往模型激活的局部峰上吸：logit 至少这么高（概率约 8%） */
const SNAP_LOGIT = -2.5
/** 小节位置的 Viterbi：提前换小节（插一个短小节，比如 4/4 里夹一个 2/4）的代价 */
const BAR_RESET_P = 0.02

/** 模型强拍间隔的中位数（秒）：只看 0.6–8 秒之间的（像一小节的），少于 4 个就当测不出（0） */
function barLength(downbeats: number[]): number {
  const gaps = downbeats.slice(1).map((t, i) => t - downbeats[i]).filter((g) => g >= 0.6 && g <= 8)
  return gaps.length >= 4 ? median(gaps) : 0
}

/** 一小节 bar 秒、一拍 T 秒时，「一小节 3 拍或 4 拍」差多远（按倍数取 log2，0 = 正好） */
function meterMisfit(bar: number, T: number): number {
  const r = bar / T
  return Math.min(Math.abs(Math.log2(r / 4)), Math.abs(Math.log2(r / 3)))
}

/**
 * 选全曲的拍子层级（秒）。
 *
 * 模型在不同段落可能跟在不同的层级上：同一首歌主歌跟成 62 BPM、副歌跟成 125 BPM（实测「素笺留白」），
 * 或者前奏跟成半速。卡点剪辑要一首歌从头到尾一个节奏，所以先定一档：
 * 拍距按「中位数的 ½ / 1 / 2 倍」三档归类、按时长加权，占全曲 15% 以上的才算模型跟过的档。
 * 只有一档就是它；两档都跟过（模型自己也拿不准）时看模型测的强拍：一小节 3 拍或 4 拍的那一档才是拍子
 * （「素笺留白」一小节 1.92 秒，125 BPM 是 4 拍、62 BPM 只有 2 拍）；强拍也说不清时取快的那档（≤ 180 BPM）。
 */
function pickLevel(beats: number[], downbeats: number[]): number {
  const gaps = beats.slice(1).map((t, i) => t - beats[i])
  const m = median(gaps)
  if (!(m > 0)) return 0
  const shares = [0, 0, 0]
  let total = 0
  for (const g of gaps) {
    total += g
    const r = g / m
    if (r >= 0.4 && r < 0.65) shares[0] += g
    else if (r >= 0.8 && r <= 1.25) shares[1] += g
    else if (r >= 1.6 && r <= 2.5) shares[2] += g
  }
  const cands = [m / 2, m, 2 * m].map((T, i) => ({ T, share: shares[i] / Math.max(1e-9, total) })).filter((c) => c.share >= LEVEL_SHARE)
  if (!cands.length) return m
  if (cands.length === 1) return cands[0].T
  const bar = barLength(downbeats)
  if (bar > 0) {
    const best = [...cands].sort((a, b) => meterMisfit(bar, a.T) - meterMisfit(bar, b.T) || a.T - b.T)[0]
    if (meterMisfit(bar, best.T) < METER_FIT) return best.T
  }
  const fast = cands.filter((c) => 60 / c.T <= LEVEL_MAX_BPM).sort((a, b) => a.T - b.T)[0]
  return fast ? fast.T : cands.sort((a, b) => b.share - a.share)[0].T
}

/**
 * 补上的拍吸附到模型激活的局部峰上：等分点前后 2 帧（±40 ms）里有一个局部最大、logit 过了 SNAP_LOGIT
 * （模型觉得「有点像拍」，只是没过 0.5）就挪过去，没有就留在等分点上。
 */
function snapToActivation(t: number, logit: Float32Array): number {
  const f = Math.round(t * BEAT_FPS)
  let best = -1
  let bestV = Number.NEGATIVE_INFINITY
  for (let k = f - 2; k <= f + 2; k += 1) {
    if (k < 0 || k >= logit.length || logit[k] <= bestV) continue
    bestV = logit[k]
    best = k
  }
  if (best < 0 || bestV < SNAP_LOGIT) return t
  const left = best > 0 ? logit[best - 1] : Number.NEGATIVE_INFINITY
  const right = best + 1 < logit.length ? logit[best + 1] : Number.NEGATIVE_INFINITY
  return bestV >= left && bestV >= right ? best / BEAT_FPS : t
}

/**
 * 按选定层级 T 理顺：每个拍距先按八度贴到 T 附近再取局部中位数当参考（保住曲子本身的快慢变化，只纠正层级），
 * 倍速段里多出来的半拍（< 0.65 个参考拍距）接着前面的拍隔一个去一个，漏掉的拍（> 1.5 个参考拍距、不超过 16 拍）等分补上
 * （再吸附到模型激活的局部峰上）。
 */
function normalizeLevel(beats: number[], T: number, logit: Float32Array): { beats: number[]; added: Set<number>; removed: number; snapped: number } {
  const added = new Set<number>()
  if (beats.length < 2 || !(T > 0)) return { beats, added, removed: 0, snapped: 0 }
  const gaps = beats.slice(1).map((t, i) => t - beats[i])
  const folded = gaps.map((g) => (g > 0 ? g * 2 ** Math.round(Math.log2(T / g)) : T))
  const ref = folded.map((_, i) => median(folded.slice(Math.max(0, i - 8), Math.min(folded.length, i + 9))) || T)
  const out: number[] = [beats[0]]
  let removed = 0
  let snapped = 0
  for (let i = 1; i < beats.length; i += 1) {
    const b = beats[i]
    const a = out[out.length - 1]
    const r = ref[i - 1]
    const gap = b - a
    if (gap < HALF_GAP * r) {
      removed += 1
      continue
    }
    if (gap > GAP * r && gap <= MAX_FILL_BEATS * r) {
      const k = Math.round(gap / r) - 1
      for (let j = 1; j <= k; j += 1) {
        const even = a + (gap * j) / (k + 1)
        const t = Math.round(snapToActivation(even, logit) * 10000) / 10000
        if (Math.abs(t - even) > 1e-6) snapped += 1
        out.push(t)
        added.add(t)
      }
    }
    out.push(b)
  }
  return { beats: out, added, removed, snapped }
}

/**
 * minimal 后处理的结果 → 卡点用的拍点网格：
 * 1. 去掉挤在一起的多余拍（局部拍距的 0.6 倍以内，留模型更有把握的那个）；
 * 2. 定全曲的拍子层级（pickLevel），把跟成半速 / 倍速的段落理到这一档，顺带补上中间漏掉的拍（开头之前、结尾之后不补）；
 * 3. 速度 = 拍距（去掉离中位数太远的）的平均；
 * 4. 每小节几拍 = 模型强拍之间拍数的众数（2–7，测不出来按 4）；
 * 5. 强拍按小节位置走一遍 Viterbi（每拍的强拍概率当观测，正常 1→2→…→N→1，允许偶尔提前换小节），
 *    这样漏掉的强拍补上、多出来的去掉，又跟得住歌里插进来的短小节。
 */
export function tidyBeats(peaks: { beats: number[]; downbeats: number[] }, logits: FrameLogits): BeatGrid {
  const rawBeats = peaks.beats
  const rawDowns = new Set(peaks.downbeats)
  const raw = { beats: rawBeats.length, downbeats: peaks.downbeats.length, removed: 0, added: 0, snapped: 0 }
  if (rawBeats.length < 4) {
    return { beats: rawBeats, downbeats: peaks.downbeats, bpm: 0, beatsPerBar: 4, confidence: 0, raw }
  }
  // 1. 去挤
  const local = localIntervals(rawBeats)
  const strength = (t: number): number => activationAt(logits.beat, t, 0) + (rawDowns.has(t) ? 1 : 0)
  const kept: number[] = [rawBeats[0]]
  for (let i = 1; i < rawBeats.length; i += 1) {
    const t = rawBeats[i]
    const last = kept[kept.length - 1]
    const ibi = local[Math.min(local.length - 1, i - 1)] || 0
    if (ibi > 0 && t - last < TOO_CLOSE * ibi) {
      raw.removed += 1
      if (strength(t) > strength(last)) kept[kept.length - 1] = t
      continue
    }
    kept.push(t)
  }
  // 2. 定层级、理顺、补漏
  const level = pickLevel(kept, peaks.downbeats)
  const normalized = normalizeLevel(kept, level, logits.beat)
  const filled = normalized.beats
  const added = normalized.added
  raw.removed += normalized.removed
  raw.added += added.size
  raw.snapped = normalized.snapped
  // 3. 速度
  const gaps = filled.slice(1).map((t, i) => t - filled[i])
  const m = median(gaps)
  const steady = gaps.filter((g) => g >= 0.8 * m && g <= 1.25 * m)
  const beatSec = steady.length ? steady.reduce((s, g) => s + g, 0) / steady.length : m
  const bpm = beatSec > 0 ? Math.round((600 / beatSec)) / 10 : 0
  // 4. 每小节几拍
  const index = new Map(filled.map((t, i) => [t, i]))
  const downIdx = peaks.downbeats.map((d) => index.get(d)).filter((i): i is number => i !== undefined)
  const counts = new Map<number, number>()
  for (let k = 1; k < downIdx.length; k += 1) {
    const c = downIdx[k] - downIdx[k - 1]
    if (c >= 2 && c <= 7) counts.set(c, (counts.get(c) ?? 0) + 1)
  }
  let beatsPerBar = 4
  let bestCount = 0
  for (const c of [4, 3, 2, 6, 5, 7]) {
    const n = counts.get(c) ?? 0
    if (n > bestCount) {
      bestCount = n
      beatsPerBar = c
    }
  }
  // 5. 强拍 Viterbi
  const downbeats = barViterbi(filled, logits, beatsPerBar)
  // 把握：模型自己测到的拍上的平均概率 × 不用补的拍占比（= 这些概率之和 / 总拍数）
  let sum = 0
  for (const t of filled) if (!added.has(t)) sum += activationAt(logits.beat, t, 0)
  const confidence = Math.round((sum / filled.length) * 1000) / 1000
  return { beats: filled, downbeats, bpm, beatsPerBar, confidence, raw }
}

function barViterbi(beats: number[], logits: FrameLogits, M: number): number[] {
  const n = beats.length
  if (!n) return []
  const eps = 1e-4
  const act = beats.map((t) => activationAt(logits.downbeat, t, 2))
  const on = act.map((a) => Math.log(a + eps))
  const off = act.map((a) => Math.log(1 - a + eps))
  const stay = Math.log(1 - BAR_RESET_P)
  const reset = Math.log(BAR_RESET_P)
  let score = new Float64Array(M)
  for (let s = 0; s < M; s += 1) score[s] = s === 0 ? on[0] : off[0]
  const back: Int8Array[] = []
  for (let i = 1; i < n; i += 1) {
    const next = new Float64Array(M).fill(Number.NEGATIVE_INFINITY)
    const from = new Int8Array(M)
    for (let s = 0; s < M; s += 1) {
      // s → s+1（正常往下数拍）；最后一拍 → 0（小节结束）；中间任何一拍 → 0（提前换小节，有代价）
      const to = (s + 1) % M
      const normal = score[s] + (s === M - 1 ? 0 : stay)
      if (normal > next[to]) {
        next[to] = normal
        from[to] = s
      }
      if (s !== M - 1) {
        const early = score[s] + reset
        if (early > next[0]) {
          next[0] = early
          from[0] = s
        }
      }
    }
    for (let s = 0; s < M; s += 1) next[s] += s === 0 ? on[i] : off[i]
    back.push(from)
    score = next
  }
  let state = 0
  for (let s = 1; s < M; s += 1) if (score[s] > score[state]) state = s
  const states = new Int8Array(n)
  states[n - 1] = state
  for (let i = n - 1; i >= 1; i -= 1) {
    state = back[i - 1][state]
    states[i - 1] = state
  }
  const out: number[] = []
  for (let i = 0; i < n; i += 1) if (states[i] === 0) out.push(beats[i])
  return out
}
