/**
 * CLAP（laion/larger_clap_general）的音频特征：纯函数，不碰 Node / Electron，推理线程和对齐脚本共用。
 *
 * 照 transformers 的 ClapFeatureExtractor（preprocessor_config.json：48000 Hz、fft 1024、hop 480、64 个梅尔带、50–14000 Hz、
 * 最长 480000 个采样、padding = repeatpad、truncation = rand_trunc，非 fusion）逐步复刻，对齐脚本
 * _tmp_moves/work/sfx-ai/clap-parity.mjs 和 Python 逐数比过：
 * - 不到 4800 个采样（0.1 秒）先补零到 4800（和评测 clap_eval.py 一样，太短的特征提取会出错）；
 * - 超过 480000 个采样取开头 480000（Python 是随机截一段；这里固定取开头，同一个文件每次向量一样）；
 * - 否则 repeatpad：整段重复 floor(480000 / 长度) 次，再补零到 480000；
 * - STFT：周期 Hann 窗 1024，两头按反射各补 512（center=True），功率谱 513 个频点 × 1001 帧；
 * - 梅尔滤波器：slaney 刻度、slaney 面积归一；10·log10(max(x, 1e-10))，不截 top_db；
 * - 输出 [帧][梅尔带] 排列（1001 × 64），对应模型输入 input_features [1, 1, 1001, 64]。
 */
export const CLAP_SAMPLE_RATE = 48000
export const CLAP_MAX_SAMPLES = 480000
export const CLAP_MIN_SAMPLES = 4800
export const CLAP_N_MELS = 64
export const CLAP_FRAMES = 1001
const N_FFT = 1024
const HOP = 480
const F_MIN = 50
const F_MAX = 14000
const N_FREQS = N_FFT / 2 + 1

function hzToMelSlaney(f: number): number {
  const fSp = 200 / 3
  const minLogHz = 1000
  const minLogMel = minLogHz / fSp
  const logstep = 27 / Math.log(6.4)
  return f >= minLogHz ? minLogMel + Math.log(f / minLogHz) * logstep : f / fSp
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

/** transformers audio_utils.mel_filter_bank(513, 64, 50, 14000, 48000, norm='slaney', mel_scale='slaney')，按带存非零的那一段 */
function melBank(): MelBank {
  if (melBankCache) return melBankCache
  const top = Math.floor(CLAP_SAMPLE_RATE / 2)
  const freqs = new Float64Array(N_FREQS)
  for (let k = 0; k < N_FREQS; k += 1) freqs[k] = (top * k) / (N_FREQS - 1)
  const mMin = hzToMelSlaney(F_MIN)
  const mMax = hzToMelSlaney(F_MAX)
  const pts = new Float64Array(CLAP_N_MELS + 2)
  for (let i = 0; i < CLAP_N_MELS + 2; i += 1) pts[i] = melToHzSlaney(mMin + ((mMax - mMin) * i) / (CLAP_N_MELS + 1))
  const lo = new Int32Array(CLAP_N_MELS)
  const weights: Float64Array[] = []
  for (let m = 0; m < CLAP_N_MELS; m += 1) {
    const left = pts[m]
    const center = pts[m + 1]
    const right = pts[m + 2]
    const enorm = 2 / (right - left)
    const row: number[] = []
    let first = -1
    for (let k = 0; k < N_FREQS; k += 1) {
      const down = (freqs[k] - left) / (center - left)
      const up = (right - freqs[k]) / (right - center)
      const w = Math.max(0, Math.min(down, up))
      if (w > 0) {
        if (first < 0) first = k
        row.length = k - first + 1
        row[k - first] = w * enorm
      }
    }
    lo[m] = Math.max(0, first)
    weights.push(Float64Array.from(row, (v) => v ?? 0))
  }
  melBankCache = { lo, weights }
  return melBankCache
}

type FftPlan = { rev: Uint32Array; cos: Float64Array; sin: Float64Array; window: Float64Array }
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
  // 周期 Hann 窗（numpy.hanning(n + 1)[:-1]）
  const window = new Float64Array(n)
  for (let i = 0; i < n; i += 1) window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n)
  fftPlanCache = { rev, cos, sin, window }
  return fftPlanCache
}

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

/** 按 CLAP 的规矩把一段 48 kHz 单声道 PCM 变成定长 480000 个采样（补零 / 截开头 / repeatpad） */
export function clapFitLength(pcm: Float32Array): Float32Array {
  let wave = pcm
  if (wave.length < CLAP_MIN_SAMPLES) {
    const padded = new Float32Array(CLAP_MIN_SAMPLES)
    padded.set(wave)
    wave = padded
  }
  if (wave.length >= CLAP_MAX_SAMPLES) return wave.length === CLAP_MAX_SAMPLES ? wave : wave.slice(0, CLAP_MAX_SAMPLES)
  const out = new Float32Array(CLAP_MAX_SAMPLES)
  const repeat = Math.floor(CLAP_MAX_SAMPLES / wave.length)
  for (let r = 0; r < repeat; r += 1) out.set(wave, r * wave.length)
  return out
}

/** 48 kHz 单声道 PCM → CLAP input_features（1001 帧 × 64 梅尔带，dB） */
export function clapFeatures(pcm48k: Float32Array): Float32Array {
  const wave = clapFitLength(pcm48k)
  const plan = fftPlan()
  const bank = melBank()
  const pad = N_FFT / 2
  const n = wave.length
  // 反射补边：padded[i] = wave[reflect(i - pad)]
  const at = (i: number): number => {
    let j = i - pad
    if (j < 0) j = -j
    else if (j >= n) j = 2 * (n - 1) - j
    return wave[j]
  }
  const out = new Float32Array(CLAP_FRAMES * CLAP_N_MELS)
  const re = new Float64Array(N_FFT)
  const im = new Float64Array(N_FFT)
  const power = new Float64Array(N_FREQS)
  for (let f = 0; f < CLAP_FRAMES; f += 1) {
    const start = f * HOP
    for (let i = 0; i < N_FFT; i += 1) {
      re[i] = at(start + i) * plan.window[i]
      im[i] = 0
    }
    fftInPlace(re, im, plan)
    for (let k = 0; k < N_FREQS; k += 1) power[k] = re[k] * re[k] + im[k] * im[k]
    for (let m = 0; m < CLAP_N_MELS; m += 1) {
      const w = bank.weights[m]
      const lo = bank.lo[m]
      let sum = 0
      for (let k = 0; k < w.length; k += 1) sum += w[k] * power[lo + k]
      out[f * CLAP_N_MELS + m] = 10 * Math.log10(Math.max(sum, 1e-10))
    }
  }
  return out
}
