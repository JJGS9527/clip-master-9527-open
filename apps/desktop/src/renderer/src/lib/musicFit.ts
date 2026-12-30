/**
 * 配乐适配（fit_music）：让一首曲子正好铺满一段画面，而且**结尾落在画面最后一帧上**。
 *
 * ## 要解决的问题
 *
 * 配乐几乎从来不是正好那么长：YuE 生成的歌长短不一、用户导入的是整首歌、钢琴卷帘的曲子带着十几秒余音。
 * 以前的做法是从第 0 帧整首铺上去 —— 长了，画面结束后歌还在唱，导出后末尾一段黑屏配乐；
 * 短了，片子后半截没有配乐。
 *
 * ## 专业剪辑师怎么做（这里照着做）
 *
 * 1. **结尾优先**：一首曲子最有「收住」感的是结尾（最后一个和弦 + 余音）。砍掉结尾只能淡出，
 *    听起来就是「没剪完」。所以永远保住结尾，让它落在画面最后一帧。
 * 2. **按小节删中段 / 重复中段**（music edit）：太长就在两条小节线之间删掉整数个小节，太短就把一段整数小节再放一遍。
 *    剪点选在「前后听起来最像」的两条小节线上（和声 chroma + 响度都接近），剪点处 25ms 等功率交叉淡化，
 *    新的一段正好从强拍起 —— 听感上是一首本来就这么长的曲子。
 * 3. 节拍测不出来（空灵氛围乐、纯铺底）：按 0.5 秒的块找最像的两处，0.8 秒的长交叉淡化。
 * 4. 都不行（目标太短、放不下前奏 + 结尾）：保结尾反推对齐（backtime，开头淡入），或保开头、结尾淡出。
 *
 * 剩下的零头（不到半个小节）：多了从开头裁掉并短淡入，少了让配乐晚一点进。
 *
 * ## 为什么渲成新文件而不是切成几段片段
 *
 * 剪点要落在采样级别的强拍上，时间线片段只能按帧切（30fps 一帧 33ms，足够让强拍错位成「双击」）；
 * 交叉淡化也需要两段重叠，而同一条轨上片段不能重叠。所以按方案离线拼成一条 wav，
 * 原曲不动（还在素材库里），片段换成新文件，撤销一步就回到原样。只需要掐头去尾（一段）时不渲新文件，直接改入出点。
 */
import { clipEndFrame, pictureEndFrame, type Asset, type Clip, type Timeline } from '@kb/project-schema'
import { previewLog } from '@kb/preview-engine'
import type { BeatTrackOk } from '../../../shared/beatTrack'
import { toolEditor as useEditor } from '../store'
import { completeAssets } from './completeAsset'
import { beginHistoryGroup, endHistoryGroup } from './history'
import { encodeWav } from './sfx/engine'
import { hashString } from './sfx/rng'
import { yieldToUi } from './uiYield'

// ─────────────────────────── 分析 ───────────────────────────

/** 分析用的采样率：48k 两两平均降到 24k，节拍与和声特征够用，FFT 量减半 */
const AN_RATE = 24000
const FFT_N = 1024
const HOP = 512
/** 节拍自相关的置信度低于它就当「没有稳定节拍」 */
const MIN_BEAT_CONFIDENCE = 0.08
/** 最后一击之后最多留几秒余音（钢琴卷帘的曲子能带十几秒，全留着片尾就成了一段拖音） */
const MAX_RING_SEC = 3

export type MusicEnding = 'ring' | 'fade' | 'cut'

export type MusicAnalysis = {
  path: string
  durationSec: number
  /** 0 = 没测出稳定节拍 */
  bpm: number
  beatSec: number
  /** 一小节多长 = beatSec × beatsPerBar */
  barSec: number
  /** 每小节几拍：AI 测出来的（2–7，多数是 4 或 3）；DSP 一律按 4 */
  beatsPerBar: number
  /** AI = 模型的平均把握（0–1，0.7 以上算稳）；DSP = 起音包络自相关的置信度（0.08 以上才算有节拍） */
  beatConfidence: number
  /** 拍点从哪来：ai = Beat This! 模型（主进程，随包）；dsp = 本地起音包络 + 动态规划跟拍（AI 用不了时的退路） */
  beatSource: 'ai' | 'dsp'
  /** 拍点（秒） */
  beats: number[]
  /** 小节线 = 强拍（秒）。AI 按测出来的拍号，DSP 按 4/4 */
  bars: number[]
  /** 第一处 / 最后一处有声的时间 */
  soundStartSec: number
  soundEndSec: number
  /** 最后一击（结尾和弦）在哪 */
  finalHitSec: number
  /** ring = 最后一击后自然衰减；fade = 渐弱收尾；cut = 文件结束时还很响（被截断的歌） */
  ending: MusicEnding
  /** 内部：逐帧特征的前缀和，找剪点时 O(1) 取任意窗口 */
  hopSec: number
  frameT0: number
  frames: number
  /** 全频起音与低频鼓点，供快切在分拍附近找真实落点。 */
  onset: Float32Array
  lowOnset: Float32Array
  chromaPrefix: Float64Array
  dbPrefix: Float64Array
}

type Pcm = { l: Float32Array; r: Float32Array; sampleRate: number }

async function decodePcm(path: string): Promise<Pcm> {
  const response = await fetch(window.desktop.toMediaUrl(path))
  if (!response.ok) throw new Error(`读不到音频文件（HTTP ${response.status}）`)
  const bytes = await response.arrayBuffer()
  const ctx = new OfflineAudioContext(2, 1, 48000)
  const audio = await ctx.decodeAudioData(bytes)
  const l = new Float32Array(audio.getChannelData(0))
  const r = audio.numberOfChannels > 1 ? new Float32Array(audio.getChannelData(1)) : l
  return { l, r, sampleRate: audio.sampleRate }
}

/** 迭代式 radix-2 FFT（原地） */
function fft(re: Float32Array, im: Float32Array): void {
  const n = re.length
  for (let i = 1, j = 0; i < n; i += 1) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      let t = re[i]
      re[i] = re[j]
      re[j] = t
      t = im[i]
      im[i] = im[j]
      im[j] = t
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const angle = (-2 * Math.PI) / len
    const wr = Math.cos(angle)
    const wi = Math.sin(angle)
    const half = len >> 1
    for (let i = 0; i < n; i += len) {
      let cr = 1
      let ci = 0
      for (let k = 0; k < half; k += 1) {
        const a = i + k
        const b = a + half
        const vr = re[b] * cr - im[b] * ci
        const vi = re[b] * ci + im[b] * cr
        re[b] = re[a] - vr
        im[b] = im[a] - vi
        re[a] += vr
        im[a] += vi
        const next = cr * wr - ci * wi
        ci = cr * wi + ci * wr
        cr = next
      }
    }
  }
}

/** 起音包络去掉局部均值、只留突起，再按均方根归一 */
function normalizeOnset(raw: Float32Array, hopSec: number): Float32Array {
  const n = raw.length
  const half = Math.max(2, Math.round(0.2 / hopSec))
  const prefix = new Float64Array(n + 1)
  for (let i = 0; i < n; i += 1) prefix[i + 1] = prefix[i] + raw[i]
  const out = new Float32Array(n)
  let sq = 0
  for (let i = 0; i < n; i += 1) {
    const lo = Math.max(0, i - half)
    const hi = Math.min(n, i + half + 1)
    const v = Math.max(0, raw[i] - (prefix[hi] - prefix[lo]) / (hi - lo))
    out[i] = v
    sq += v * v
  }
  const rms = Math.sqrt(sq / Math.max(1, n)) || 1
  for (let i = 0; i < n; i += 1) out[i] /= rms
  return out
}

/**
 * 起音包络自相关 → 拍长（帧数，带小数）与置信度。
 *
 * 只看「一拍」那个间隔会被切分节奏骗：流行乐的 3+3+2 切分（0.75 秒一个重音）自相关很强，
 * 120 BPM 会被测成 80。4/4 拍的真拍长 P 有个特征：P、2P（半小节）、4P（一小节）三处都强 ——
 * 乐句是按小节重复的。所以按 P + 2P + 4P 一起打分，再乘一个偏向 115 BPM 的先验压住倍速 / 半速。
 */
function estimatePeriod(env: Float32Array, hopSec: number): { period: number; confidence: number } {
  const n = env.length
  const maxLag = 60 / 55 / hopSec
  if (n < maxLag * 5) return { period: 0, confidence: 0 }
  /**
   * 先把起音包络按 σ≈1.5 帧高斯抹宽，再按**带小数的**间隔取自相关。
   *
   * 起音峰只有一两帧宽，而拍长很少正好是整数帧（24kHz / 512 一帧 21.3ms，0.5 秒 = 23.44 帧、一小节 93.75 帧）。
   * 只在整数间隔上取值时，真拍长和它的 2 倍、4 倍总是差零点几帧错开峰，自相关反而偏低；
   * 0.75 秒正好 35.16 帧、几乎落在整数上 —— 120 BPM 的科技风实测就这样被测成了 80。
   */
  const kernel = [-4, -3, -2, -1, 0, 1, 2, 3, 4].map((d) => Math.exp(-0.5 * (d / 1.5) ** 2))
  const kSum = kernel.reduce((a, b) => a + b, 0)
  const smooth = new Float32Array(n)
  for (let i = 0; i < n; i += 1) {
    let sum = 0
    for (let d = -4; d <= 4; d += 1) sum += env[Math.min(n - 1, Math.max(0, i + d))] * kernel[d + 4]
    smooth[i] = sum / kSum
  }
  let mean = 0
  for (let i = 0; i < n; i += 1) mean += smooth[i]
  mean /= n
  const size = Math.min(n - 1, Math.ceil(maxLag * 4) + 2)
  const ac = new Float64Array(size + 1)
  for (let lag = 0; lag <= size; lag += 1) {
    let sum = 0
    for (let i = 0; i + lag < n; i += 1) sum += (smooth[i] - mean) * (smooth[i + lag] - mean)
    ac[lag] = sum / (n - lag)
  }
  if (ac[0] <= 0) return { period: 0, confidence: 0 }
  const acAt = (lag: number): number => {
    if (lag >= size) return 0
    const i = Math.floor(lag)
    const f = lag - i
    return ac[i] * (1 - f) + ac[i + 1] * f
  }
  const scoreAt = (bpm: number): number => {
    const lag = 60 / (bpm * hopSec)
    const prior = Math.exp(-0.5 * (Math.log2(bpm / 115) / 0.85) ** 2)
    return (acAt(lag) + acAt(lag * 2) + acAt(lag * 4)) * prior
  }
  // 55–200 BPM 每 0.5 BPM 扫一遍，再在最好的附近按 0.05 BPM 细扫
  let bestBpm = 0
  let best = Number.NEGATIVE_INFINITY
  for (let bpm = 55; bpm <= 200; bpm += 0.5) {
    const score = scoreAt(bpm)
    if (score > best) {
      best = score
      bestBpm = bpm
    }
  }
  for (let bpm = bestBpm - 0.5; bpm <= bestBpm + 0.5; bpm += 0.05) {
    const score = scoreAt(bpm)
    if (score > best) {
      best = score
      bestBpm = bpm
    }
  }
  if (!bestBpm) return { period: 0, confidence: 0 }
  const period = 60 / (bestBpm * hopSec)
  return { period, confidence: Math.max(0, acAt(period) / ac[0]) }
}

/**
 * 动态规划拍点跟踪（Ellis 2007，librosa beat_track 的同一套）：
 * 每一帧的分数 = 起音强度 + 最好的前一拍分数 − 间隔偏离拍长的惩罚（对数平方）。能跟住轻微的速度漂移。
 */
function trackBeats(env: Float32Array, period: number): number[] {
  const n = env.length
  const tightness = 100
  const lo = Math.max(1, Math.round(period / 2))
  const hi = Math.max(lo + 1, Math.round(period * 2))
  const score = new Float64Array(n)
  const back = new Int32Array(n).fill(-1)
  for (let t = 0; t < n; t += 1) {
    let best = Number.NEGATIVE_INFINITY
    let at = -1
    for (let tau = t - hi; tau <= t - lo; tau += 1) {
      if (tau < 0) continue
      const v = score[tau] - tightness * Math.log((t - tau) / period) ** 2
      if (v > best) {
        best = v
        at = tau
      }
    }
    score[t] = env[t] + (at >= 0 ? Math.max(0, best) : 0)
    back[t] = at >= 0 && best > 0 ? at : -1
  }
  let last = n - 1
  let bestEnd = Number.NEGATIVE_INFINITY
  for (let t = Math.max(0, n - Math.round(period)); t < n; t += 1) {
    if (score[t] > bestEnd) {
      bestEnd = score[t]
      last = t
    }
  }
  const beats: number[] = []
  for (let t = last; t >= 0; t = back[t]) {
    beats.push(t)
    if (back[t] < 0) break
  }
  return beats.reverse()
}

function percentile(values: Float32Array, q: number): number {
  const sorted = Array.from(values).sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(q * (sorted.length - 1))))] ?? 0
}

/**
 * DSP 节拍（AI 模型用不了时的退路）：起音包络自相关定拍长 → 动态规划跟拍 →
 * 4 个相位里挑「低频起音（底鼓）+ 和声变化」最强的那个当强拍（按 4/4 算）。
 */
function dspBeats(input: {
  env: Float32Array
  lowEnv: Float32Array
  chroma: Float32Array
  frames: number
  hopSec: number
  frameT0: number
  inSound: (t: number) => boolean
}): { beats: number[]; bars: number[]; beatSec: number; confidence: number } {
  const { env, lowEnv, chroma, frames, hopSec, frameT0, inSound } = input
  const { period, confidence } = estimatePeriod(env, hopSec)
  let beats: number[] = []
  if (period > 0 && confidence >= MIN_BEAT_CONFIDENCE) {
    beats = trackBeats(env, period)
      .map((f) => f * hopSec + frameT0)
      .filter(inSound)
  }
  const beatSec = period > 0 ? period * hopSec : 0
  let bars: number[] = []
  if (beats.length >= 8) {
    const at = (t: number): number => Math.max(0, Math.min(frames - 1, Math.round((t - frameT0) / hopSec)))
    const chromaBetween = (t0: number, t1: number): Float32Array => {
      const out = new Float32Array(12)
      for (let f = at(t0); f < Math.max(at(t0) + 1, at(t1)); f += 1) for (let c = 0; c < 12; c += 1) out[c] += chroma[f * 12 + c]
      return out
    }
    const novelty = beats.map((t, i) => {
      if (i === 0 || i === beats.length - 1) return 0
      return 1 - cosine(chromaBetween(beats[i - 1], t), chromaBetween(t, beats[i + 1]))
    })
    const kick = beats.map((t) => {
      let best = 0
      const f = at(t)
      for (let d = -2; d <= 2; d += 1) best = Math.max(best, lowEnv[Math.max(0, Math.min(frames - 1, f + d))] ?? 0)
      return best
    })
    let bestPhase = 0
    let bestScore = Number.NEGATIVE_INFINITY
    for (let phase = 0; phase < 4; phase += 1) {
      let sum = 0
      let count = 0
      for (let i = phase; i < beats.length; i += 4) {
        sum += kick[i] + 3 * novelty[i]
        count += 1
      }
      const score = count ? sum / count : 0
      if (score > bestScore) {
        bestScore = score
        bestPhase = phase
      }
    }
    for (let i = bestPhase; i < beats.length; i += 4) bars.push(beats[i])
  }
  if (bars.length < 4) bars = []
  return { beats, bars, beatSec, confidence }
}

/**
 * AI 节拍（主进程 worker 里跑随包的 Beat This! 模型，有缓存）。算不了返回 null，analyzePcm 退回 DSP。
 * 和页面里解码 PCM、算和声特征同时进行：两边谁也不等谁。
 */
async function aiBeatsOf(path: string): Promise<BeatTrackOk | null> {
  try {
    const result = await window.desktop.beatTrack({ path })
    if (result.ok) return result
    previewLog.warn('music', 'AI 节拍没算成，配乐分析退回 DSP 节拍', { 文件: path.split(/[\\/]/).pop(), 原因: result.reason, 说明: result.message })
  } catch (error) {
    previewLog.warn('music', 'AI 节拍调用出错，配乐分析退回 DSP 节拍', { 文件: path.split(/[\\/]/).pop(), 错误: error instanceof Error ? error.message : String(error) })
  }
  return null
}

const analysisCache = new Map<string, MusicAnalysis>()

/** 分析一首曲子：拍点、小节线、有声区间、结尾类型、和声特征。按路径缓存 */
export async function analyzeMusic(path: string): Promise<MusicAnalysis> {
  const cached = analysisCache.get(path)
  if (cached) return cached
  const [pcm, ai] = await Promise.all([decodePcm(path), aiBeatsOf(path)])
  const analysis = await analyzePcm(pcm, path, ai)
  analysisCache.set(path, analysis)
  while (analysisCache.size > 8) analysisCache.delete(analysisCache.keys().next().value as string)
  return analysis
}

async function analyzePcm(pcm: Pcm, path: string, ai: BeatTrackOk | null): Promise<MusicAnalysis> {
  const started = performance.now()
  const ratio = Math.max(1, Math.round(pcm.sampleRate / AN_RATE))
  const anRate = pcm.sampleRate / ratio
  // 最长分析 12 分钟：再长的「配乐」多半是误选了整张专辑
  const len = Math.min(Math.floor(pcm.l.length / ratio), Math.round(anRate * 720))
  const mono = new Float32Array(len)
  for (let i = 0; i < len; i += 1) {
    let sum = 0
    const base = i * ratio
    for (let k = 0; k < ratio; k += 1) sum += pcm.l[base + k] + pcm.r[base + k]
    mono[i] = sum / (2 * ratio)
  }
  const hopSec = HOP / anRate
  const frameT0 = FFT_N / 2 / anRate
  const frames = Math.max(1, Math.floor(Math.max(0, len - FFT_N) / HOP) + 1)
  const half = FFT_N / 2
  const hann = new Float32Array(FFT_N)
  for (let i = 0; i < FFT_N; i += 1) hann[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (FFT_N - 1))
  // 频点 → 音级（80Hz–5kHz 之间算和声，太低是鼓和贝斯的轰鸣、太高是镲和齿音）
  const pitchClass = new Int8Array(half).fill(-1)
  /**
   * 频点 → 频带（8 个对数间隔的频带）。起音包络按**频带能量**的上涨算，不按单个频点：
   * 钢琴分解和弦「1-3-5」三个音一轮，逐频点的谱通量会跟着音高轮换出一个 0.75 秒的周期，
   * 120 BPM 被测成 80；频带能量不管音高，只看「这一下有没有新的起音」。
   */
  const bandEdges = [40, 100, 200, 400, 800, 1600, 3200, 6400, 11000]
  const bandOf = new Int8Array(half).fill(-1)
  for (let k = 1; k < half; k += 1) {
    const f = (k * anRate) / FFT_N
    for (let b = 0; b < bandEdges.length - 1; b += 1) if (f >= bandEdges[b] && f < bandEdges[b + 1]) bandOf[k] = b
    if (f < 80 || f > 5000) continue
    const midi = 69 + 12 * Math.log2(f / 440)
    pitchClass[k] = ((Math.round(midi) % 12) + 12) % 12
  }
  const bands = bandEdges.length - 1
  const re = new Float32Array(FFT_N)
  const im = new Float32Array(FFT_N)
  const bandE = new Float64Array(bands)
  const prevBandDb = new Float64Array(bands).fill(-90)
  const flux = new Float32Array(frames)
  const lowFlux = new Float32Array(frames)
  const rmsDb = new Float32Array(frames)
  const chroma = new Float32Array(frames * 12)
  for (let f = 0; f < frames; f += 1) {
    const start = f * HOP
    let energy = 0
    for (let i = 0; i < FFT_N; i += 1) {
      const x = start + i < len ? mono[start + i] : 0
      energy += x * x
      re[i] = x * hann[i]
      im[i] = 0
    }
    rmsDb[f] = 10 * Math.log10(energy / FFT_N + 1e-12)
    fft(re, im)
    bandE.fill(0)
    for (let k = 1; k < half; k += 1) {
      const mag = Math.hypot(re[k], im[k])
      const b = bandOf[k]
      if (b >= 0) bandE[b] += mag * mag
      const pc = pitchClass[k]
      if (pc >= 0) chroma[f * 12 + pc] += mag
    }
    let sum = 0
    let low = 0
    for (let b = 0; b < bands; b += 1) {
      const db = 10 * Math.log10(bandE[b] + 1e-9)
      const rise = Math.max(0, db - prevBandDb[b])
      sum += rise
      if (b <= 1) low += rise
      prevBandDb[b] = db
    }
    flux[f] = sum
    lowFlux[f] = low
    if (f % 400 === 399) await yieldToUi()
  }
  const env = normalizeOnset(flux, hopSec)
  const lowEnv = normalizeOnset(lowFlux, hopSec)

  // ── 有声区间与结尾 ──
  const peakDb = percentile(rmsDb, 0.95)
  const silent = Math.max(peakDb - 45, -70)
  const loud = peakDb - 12
  let firstFrame = 0
  while (firstFrame < frames - 1 && rmsDb[firstFrame] <= silent) firstFrame += 1
  let lastFrame = frames - 1
  while (lastFrame > firstFrame && rmsDb[lastFrame] <= silent) lastFrame -= 1
  let hitFrame = lastFrame
  while (hitFrame > firstFrame && rmsDb[hitFrame] <= loud) hitFrame -= 1
  const durationSec = pcm.l.length / pcm.sampleRate
  const soundStartSec = Math.max(0, firstFrame * hopSec)
  const soundEndSec = Math.min(durationSec, lastFrame * hopSec + FFT_N / anRate)
  const finalHitSec = Math.min(soundEndSec, hitFrame * hopSec + frameT0)
  const tailFrames = Math.max(1, Math.round(0.4 / hopSec))
  let tailDb = 0
  for (let f = Math.max(0, lastFrame - tailFrames + 1); f <= lastFrame; f += 1) tailDb += rmsDb[f]
  tailDb /= Math.min(tailFrames, lastFrame + 1)
  const ending: MusicEnding =
    soundEndSec > durationSec - 0.25 && tailDb > peakDb - 18 ? 'cut' : soundEndSec - finalHitSec > 4 ? 'fade' : 'ring'

  // ── 节拍：AI 模型测到了就用 AI 的（拍点、强拍、速度、每小节几拍），否则走下面的 DSP 跟踪 ──
  const inSound = (t: number): boolean => t >= soundStartSec - 0.05 && t <= soundEndSec
  const aiBeats = ai ? ai.beats.filter(inSound) : []
  let beats: number[]
  let bars: number[]
  let beatSec: number
  let beatsPerBar = 4
  let confidence: number
  let beatSource: MusicAnalysis['beatSource'] = 'dsp'
  if (ai && aiBeats.length >= 8 && ai.bpm > 0) {
    beats = aiBeats
    bars = ai.downbeats.filter(inSound)
    beatSec = 60 / ai.bpm
    beatsPerBar = ai.beatsPerBar
    confidence = ai.confidence
    beatSource = 'ai'
  } else {
    ; ({ beats, bars, beatSec, confidence } = dspBeats({ env, lowEnv, chroma, frames, hopSec, frameT0, inSound }))
  }

  // ── 找剪点用的前缀和 ──
  const chromaPrefix = new Float64Array((frames + 1) * 12)
  const dbPrefix = new Float64Array(frames + 1)
  for (let f = 0; f < frames; f += 1) {
    for (let c = 0; c < 12; c += 1) chromaPrefix[(f + 1) * 12 + c] = chromaPrefix[f * 12 + c] + chroma[f * 12 + c]
    dbPrefix[f + 1] = dbPrefix[f] + rmsDb[f]
  }
  // 速度报细扫出来的拍长：拍点落在整数帧上，拍距中位数会被量化成 117.2 / 122.3 这种（一帧 21ms）
  const analysis: MusicAnalysis = {
    path,
    durationSec,
    bpm: bars.length ? Math.round((60 / beatSec) * 10) / 10 : 0,
    beatSec: bars.length ? beatSec : 0,
    barSec: bars.length ? beatSec * beatsPerBar : 0,
    beatsPerBar,
    beatConfidence: Math.round(confidence * 1000) / 1000,
    beatSource: bars.length ? beatSource : 'dsp',
    beats: bars.length ? beats : [],
    bars,
    soundStartSec,
    soundEndSec,
    finalHitSec,
    ending,
    hopSec,
    frameT0,
    frames,
    onset: env,
    lowOnset: lowEnv,
    chromaPrefix,
    dbPrefix
  }
  previewLog.info('music', '配乐分析完成', {
    文件: path.split(/[\\/]/).pop(),
    时长秒: Number(durationSec.toFixed(2)),
    节拍来源: analysis.beatSource === 'ai' ? `AI（${ai?.model ?? 'Beat This!'}${ai?.cached ? '，缓存' : ''}）` : ai ? 'DSP（AI 拍点太少）' : 'DSP',
    BPM: analysis.bpm || '(没测出稳定节拍)',
    每小节拍数: analysis.beatsPerBar,
    节拍置信度: analysis.beatConfidence,
    小节数: bars.length,
    有声: `${soundStartSec.toFixed(2)}–${soundEndSec.toFixed(2)}`,
    最后一击秒: Number(finalHitSec.toFixed(2)),
    结尾: ending,
    耗时ms: Math.round(performance.now() - started)
  })
  return analysis
}

function cosine(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let dot = 0
  let na = 0
  let nb = 0
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i]
    na += a[i] * a[i]
    nb += b[i] * b[i]
  }
  return na > 0 && nb > 0 ? dot / Math.sqrt(na * nb) : 0
}

/** 去均值后的相关系数（和声相似度）：两个全正的 chroma 向量直接算余弦都在 0.6 以上，拉不开 */
function pearson(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let ma = 0
  let mb = 0
  for (let i = 0; i < a.length; i += 1) {
    ma += a[i]
    mb += b[i]
  }
  ma /= a.length
  mb /= b.length
  let dot = 0
  let na = 0
  let nb = 0
  for (let i = 0; i < a.length; i += 1) {
    const x = a[i] - ma
    const y = b[i] - mb
    dot += x * y
    na += x * x
    nb += y * y
  }
  return na > 0 && nb > 0 ? dot / Math.sqrt(na * nb) : 0
}

type WindowFeature = { chroma: Float64Array; db: number }

function windowFeature(a: MusicAnalysis, t0: number, t1: number): WindowFeature | null {
  const f0 = Math.max(0, Math.min(a.frames, Math.round((t0 - a.frameT0) / a.hopSec)))
  const f1 = Math.max(0, Math.min(a.frames, Math.round((t1 - a.frameT0) / a.hopSec)))
  if (f1 - f0 < 2) return null
  const chroma = new Float64Array(12)
  for (let c = 0; c < 12; c += 1) chroma[c] = a.chromaPrefix[f1 * 12 + c] - a.chromaPrefix[f0 * 12 + c]
  return { chroma, db: (a.dbPrefix[f1] - a.dbPrefix[f0]) / (f1 - f0) }
}

function windowSimilarity(x: WindowFeature | null, y: WindowFeature | null): number {
  if (!x || !y) return 0
  return 0.75 * ((pearson(x.chroma, y.chroma) + 1) / 2) + 0.25 * Math.exp(-Math.abs(x.db - y.db) / 5)
}

/**
 * 从源曲的 `stop` 处跳到 `resume` 处接着放，听起来有多顺（0–1）。
 * 顺 = 跳之前听到的和 `resume` 之前本来的样子像，跳之后听到的和 `stop` 之后本来该有的像。
 */
function joinSimilarity(a: MusicAnalysis, stop: number, resume: number, win: number): number {
  const before = windowSimilarity(windowFeature(a, stop - win, stop), windowFeature(a, resume - win, resume))
  const after = windowSimilarity(windowFeature(a, stop, stop + win), windowFeature(a, resume, resume + win))
  return 0.5 * before + 0.5 * after
}

// ─────────────────────────── 方案 ───────────────────────────

export type FitMode = 'auto' | 'edit' | 'backtime' | 'fade'

export type FitSegment = { from: number; to: number }

export type MusicFitPlan = {
  /**
   * as-is：长度本来就对，只掐头去尾；backtime：保结尾、从中间进（开头淡入）；fade：保开头、结尾淡出；
   * cut：按小节删掉中间一段；loop：按小节重复中间一段
   */
  kind: 'as-is' | 'backtime' | 'fade' | 'cut' | 'loop'
  /** 源曲里依次要放的几段（秒） */
  segments: FitSegment[]
  /** 每个接缝的交叉淡化：接缝前多少秒 + 接缝后多少秒 */
  xfPreSec: number
  xfPostSec: number
  /** 配乐比目标起点晚进多少秒（零头太短时让它晚一点进，好让结尾对齐） */
  leadSec: number
  fadeInSec: number
  fadeOutSec: number
  /** 成品长度 = 各段之和 */
  lengthSec: number
  targetSec: number
  /** 剪点听着有多顺 0–1。没有剪点时没有 */
  joinScore?: number
  /** 剪点用的是小节线还是 0.5 秒块 */
  grid?: 'bar' | 'block'
  summary: string
}

type Grid = { kind: 'bar' | 'block'; points: number[]; win: number; unit: number; xfPre: number; xfPost: number; accept: number }

function segmentsLength(segments: FitSegment[]): number {
  return segments.reduce((sum, seg) => sum + Math.max(0, seg.to - seg.from), 0)
}

const fmt = (sec: number): string => `${sec.toFixed(1)} 秒`

/**
 * 按分析结果给出适配方案（纯函数，不碰时间线）。
 *
 * @param targetSec 要铺满的时长（画面结束 − 配乐起点）
 * @param allowExtend false = 只缩不扩：曲子比画面短时什么都不做（钢琴卷帘那种特意写的短曲）
 */
export function planMusicFit(
  a: MusicAnalysis,
  targetSec: number,
  options: { mode?: FitMode; allowExtend?: boolean } = {}
): MusicFitPlan {
  const mode = options.mode ?? 'auto'
  const D = Math.max(0.5, targetSec)
  // 开头超过 0.3 秒的静音跳过（留 50ms 让起音完整）
  const head = a.soundStartSec > 0.3 ? a.soundStartSec - 0.05 : 0
  // 能用到哪：自然结尾整段保住，但最后一击之后的余音最多留 MAX_RING_SEC
  const ringCapped = a.ending !== 'cut' && a.soundEndSec - a.finalHitSec > MAX_RING_SEC
  const usableEnd = ringCapped ? a.finalHitSec + MAX_RING_SEC : a.soundEndSec
  // 结尾淡出：被截断的歌要明显淡出；余音被截短的淡掉剩下的余音；自然结尾只做 80ms 防爆音
  const endingFade = a.ending === 'cut' ? Math.min(3, Math.max(1.5, D * 0.08)) : ringCapped ? MAX_RING_SEC - 0.8 : 0.08
  const usable = usableEnd - head
  const excess = usable - D
  const base = { xfPreSec: 0, xfPostSec: 0, leadSec: 0, fadeInSec: 0, fadeOutSec: endingFade, targetSec: D }
  const bpmNote = a.bpm ? `${a.bpm} BPM，${a.bars.length} 个小节` : '没测出稳定节拍'
  const done = (plan: Omit<MusicFitPlan, 'lengthSec'>): MusicFitPlan => ({ ...plan, lengthSec: segmentsLength(plan.segments) })

  if (usable < 0.5) {
    return done({ ...base, kind: 'as-is', segments: [{ from: 0, to: Math.max(0.5, a.durationSec) }], summary: '这段音频几乎是静音，没法按节拍适配' })
  }

  // 只缩不扩、而且本来就不超 → 原样（只把余音截短、尾巴收干净）
  if (options.allowExtend === false && excess <= 0.4) {
    return done({
      ...base,
      kind: 'as-is',
      segments: [{ from: head, to: usableEnd }],
      summary: `配乐（${fmt(usable)}）没有超出画面（${fmt(D)}），不用剪${ringCapped ? `；最后一击后的余音截到 ${MAX_RING_SEC} 秒并淡出` : ''}`
    })
  }
  // 差得不多：多了从开头掐掉，少了就让它早一点结束（自然结尾本来就在衰减，听不出来）
  if (Math.abs(excess) <= 0.4 && mode !== 'fade') {
    const from = excess > 0 ? head + excess : head
    return done({
      ...base,
      kind: 'as-is',
      segments: [{ from, to: usableEnd }],
      fadeInSec: excess > 0.05 ? 0.15 : 0,
      summary: `配乐长度和画面基本一致（差 ${Math.abs(excess).toFixed(2)} 秒），${excess > 0 ? '从开头掐掉一点' : '原样铺上'}，结尾对齐画面最后一帧`
    })
  }

  const bars = a.bars.length >= 6 && a.barSec > 0 ? a.bars : []
  const introKeep = Math.max(bars.length ? 2 * a.barSec : 3, 2.5)
  const outroKeep = Math.max(bars.length ? 2 * a.barSec : 3, 2.5)
  const lo = head + introKeep
  const hi = Math.min(usableEnd, a.finalHitSec) - outroKeep
  const grids: Grid[] = []
  if (bars.length) grids.push({ kind: 'bar', points: bars, win: a.barSec, unit: a.barSec, xfPre: 0.025, xfPost: 0.004, accept: 0.6 })
  if (hi - lo > 2) {
    const points: number[] = []
    for (let t = lo; t <= hi; t += 0.5) points.push(t)
    grids.push({ kind: 'block', points, win: 2, unit: 0.5, xfPre: 0.4, xfPost: 0.4, accept: 0.72 })
  }

  /** 零头：多了从开头掐掉（配短淡入），少了让配乐晚点进 —— 结尾始终对齐 */
  const settle = (segments: FitSegment[], extra: Partial<MusicFitPlan>): Omit<MusicFitPlan, 'lengthSec'> => {
    const residual = segmentsLength(segments) - D
    const next = segments.map((seg) => ({ ...seg }))
    let lead = 0
    let fadeIn = 0
    if (residual > 0) {
      next[0].from += residual
      fadeIn = residual > 0.05 ? 0.25 : 0
    } else if (residual < 0) {
      lead = -residual
    }
    return { ...base, kind: 'cut', summary: '', ...extra, segments: next, leadSec: lead, fadeInSec: fadeIn }
  }

  const tryEdit = (): MusicFitPlan | null => {
    if (mode === 'backtime' || mode === 'fade') return null
    for (const grid of grids) {
      const tol = grid.kind === 'bar' ? 0.55 * a.barSec : 0.3
      const pts = grid.points
      let best: { stop: number; resume: number; n: number; score: number; sim: number; bars: number } | null = null
      if (excess > 0) {
        // 太长：从 stop 跳到后面的 resume，删掉 [stop, resume)
        for (let i = 0; i < pts.length; i += 1) {
          const stop = pts[i]
          if (stop < lo) continue
          if (stop > hi) break
          for (let j = i + 1; j < pts.length; j += 1) {
            const resume = pts[j]
            if (resume > hi) break
            const residual = usable - (resume - stop) - D
            if (residual > tol) continue
            if (residual < -tol) break
            const sim = joinSimilarity(a, stop, resume, grid.win)
            const k = j - i
            const bonus = grid.kind === 'bar' ? (k % 4 === 0 ? 0.04 : k % 2 === 0 ? 0.02 : 0) + (i % 4 === 0 ? 0.02 : 0) : 0
            const score = sim + bonus - (0.15 * Math.abs(residual)) / (grid.kind === 'bar' ? a.barSec : 1)
            if (!best || score > best.score) best = { stop, resume, n: 1, score, sim, bars: k }
          }
        }
      } else {
        if (options.allowExtend === false) return null
        // 太短：放到 stop 再跳回前面的 resume 重放 [resume, stop)，可以重放 n 次
        const shortfall = -excess
        const body = hi - lo
        const minN = Math.max(1, Math.ceil(shortfall / Math.max(0.001, body)))
        for (let n = minN; n <= Math.min(12, minN + 2); n += 1) {
          const jump = shortfall / n
          if (jump < (grid.kind === 'bar' ? a.barSec * 0.9 : 2)) break
          for (let i = 0; i < pts.length; i += 1) {
            const resume = pts[i]
            if (resume < lo) continue
            if (resume > hi) break
            for (let j = i + 1; j < pts.length; j += 1) {
              const stop = pts[j]
              if (stop > hi) break
              const residual = usable + n * (stop - resume) - D
              if (residual < -tol) continue
              if (residual > tol) break
              const sim = joinSimilarity(a, stop, resume, grid.win)
              const k = j - i
              const bonus = grid.kind === 'bar' ? (k % 4 === 0 ? 0.04 : k % 2 === 0 ? 0.02 : 0) : 0
              const score = sim + bonus - 0.03 * (n - 1) - (0.15 * Math.abs(residual)) / (grid.kind === 'bar' ? a.barSec : 1)
              if (!best || score > best.score) best = { stop, resume, n, score, sim, bars: k }
            }
          }
        }
      }
      if (!best || best.sim < grid.accept) continue
      const unitLabel = grid.kind === 'bar' ? `${best.bars} 个小节` : fmt(Math.abs(best.resume - best.stop))
      if (excess > 0) {
        const segments = [
          { from: head, to: best.stop },
          { from: best.resume, to: usableEnd }
        ]
        return done(settle(segments, {
          kind: 'cut',
          xfPreSec: grid.xfPre,
          xfPostSec: grid.xfPost,
          joinScore: Math.round(best.sim * 100) / 100,
          grid: grid.kind,
          summary: `${bpmNote}。在 ${fmt(best.stop)} 处删掉 ${unitLabel}（${fmt(best.resume - best.stop)}，接到 ${fmt(best.resume)}），剪点${grid.kind === 'bar' ? '在强拍上' : ''}前后相似度 ${best.sim.toFixed(2)}；开头和结尾都保住，结尾落在画面最后一帧`
        }))
      }
      const segments: FitSegment[] = [{ from: head, to: best.stop }]
      for (let r = 1; r < best.n; r += 1) segments.push({ from: best.resume, to: best.stop })
      segments.push({ from: best.resume, to: usableEnd })
      return done(settle(segments, {
        kind: 'loop',
        xfPreSec: grid.xfPre,
        xfPostSec: grid.xfPost,
        joinScore: Math.round(best.sim * 100) / 100,
        grid: grid.kind,
        summary: `${bpmNote}。把 ${fmt(best.resume)}–${fmt(best.stop)} 这 ${unitLabel}多放 ${best.n} 遍，剪点${grid.kind === 'bar' ? '在强拍上' : ''}前后相似度 ${best.sim.toFixed(2)}；结尾落在画面最后一帧`
      }))
    }
    return null
  }

  const edited = mode === 'auto' || mode === 'edit' ? tryEdit() : null
  if (edited) return edited
  const editNote = mode === 'edit' || mode === 'auto' ? (grids.length ? '找不到听不出来的剪点，' : '曲子太短放不下前奏和结尾，') : ''

  if (excess > 0) {
    // 保结尾（反推对齐）：从 usableEnd − D 进。有小节线时进点吸到下一条小节线，差的那点让配乐晚进
    if (mode !== 'fade' && (a.ending !== 'cut' || mode === 'backtime') && D >= 4) {
      let from = usableEnd - D
      let lead = 0
      let fadeIn = Math.min(1.5, Math.max(0.5, D * 0.08))
      const nextBar = bars.find((t) => t >= from - 0.01)
      if (nextBar !== undefined && nextBar - from <= 0.6 * a.barSec && nextBar < usableEnd - 2) {
        lead = nextBar - from
        from = nextBar
        fadeIn = 0.05
      }
      return done({
        ...base,
        kind: 'backtime',
        segments: [{ from, to: usableEnd }],
        leadSec: lead,
        fadeInSec: fadeIn,
        summary: `${bpmNote}。${editNote}改成反推对齐：从原曲 ${fmt(from)} 处进${lead > 0 ? `（吸到强拍，晚进 ${lead.toFixed(2)} 秒）` : `，开头淡入 ${fadeIn.toFixed(1)} 秒`}，结尾完整保住、落在画面最后一帧`
      })
    }
    const fadeOut = Math.min(4, Math.max(1.5, D * 0.1))
    return done({
      ...base,
      kind: 'fade',
      segments: [{ from: head, to: head + D }],
      fadeOutSec: fadeOut,
      summary: `${bpmNote}。${editNote}保开头、在画面结束前 ${fadeOut.toFixed(1)} 秒淡出`
    })
  }

  // 太短又没法循环
  const shortfall = -excess
  if (options.allowExtend === false) {
    return done({ ...base, kind: 'as-is', segments: [{ from: head, to: usableEnd }], summary: `配乐比画面短 ${fmt(shortfall)}，按要求不扩展` })
  }
  if (shortfall <= 3) {
    return done({
      ...base,
      kind: 'backtime',
      segments: [{ from: head, to: usableEnd }],
      leadSec: shortfall,
      summary: `${bpmNote}。配乐比画面短 ${fmt(shortfall)}：整首铺上、晚进 ${fmt(shortfall)}，让结尾落在画面最后一帧`
    })
  }
  return done({
    ...base,
    kind: 'as-is',
    segments: [{ from: head, to: usableEnd }],
    summary: `${bpmNote}。${editNote}配乐比画面短 ${fmt(shortfall)}，只能原样铺上（后面 ${fmt(shortfall)} 没有配乐）。换一首更长的，或用 add_music_bed 按片长编一段`
  })
}

// ─────────────────────────── 渲染 ───────────────────────────

/** 把剪点吸到附近真正的起音上（±30ms 内能量跳变最大处往前 5ms），让新的一段从鼓点的起头开始 */
function snapToTransient(pcm: Pcm, t: number): number {
  const sr = pcm.sampleRate
  const block = Math.max(16, Math.round(sr * 0.002))
  const from = Math.max(block, Math.round((t - 0.03) * sr))
  const to = Math.min(pcm.l.length - block, Math.round((t + 0.03) * sr))
  let best = 1
  let at = -1
  const energy = (start: number): number => {
    let sum = 1e-9
    for (let i = start; i < start + block; i += 1) sum += pcm.l[i] * pcm.l[i] + pcm.r[i] * pcm.r[i]
    return sum
  }
  for (let i = from; i < to; i += block) {
    const ratio = energy(i) / energy(i - block)
    if (ratio > best) {
      best = ratio
      at = i
    }
  }
  return at >= 0 && best > 2 ? Math.max(0, at / sr - 0.005) : t
}

/** 按方案把几段源曲拼成一条（接缝处等功率交叉淡化） */
export function renderMusicFit(pcm: Pcm, plan: MusicFitPlan): { l: Float32Array; r: Float32Array } {
  const sr = pcm.sampleRate
  const total = Math.max(1, Math.round(plan.lengthSec * sr))
  const L = new Float32Array(total)
  const R = new Float32Array(total)
  const pre = Math.round(plan.xfPreSec * sr)
  const post = Math.round(plan.xfPostSec * sr)
  const xf = Math.max(1, pre + post)
  let pos = 0
  plan.segments.forEach((seg, index) => {
    const first = index === 0
    const last = index === plan.segments.length - 1
    const s0 = Math.max(0, Math.round(seg.from * sr))
    const s1 = Math.min(pcm.l.length, Math.round(seg.to * sr))
    const begin = first ? s0 : s0 - pre
    const end = last ? s1 : s1 + post
    for (let k = Math.max(0, begin); k < Math.min(pcm.l.length, end); k += 1) {
      const o = pos + (k - s0)
      if (o < 0 || o >= total) continue
      let g = 1
      if (!first && k < s0 + post) g *= Math.sin(0.5 * Math.PI * Math.min(1, Math.max(0, (k - (s0 - pre)) / xf)))
      if (!last && k >= s1 - pre) g *= Math.cos(0.5 * Math.PI * Math.min(1, Math.max(0, (k - (s1 - pre)) / xf)))
      L[o] += pcm.l[k] * g
      R[o] += pcm.r[k] * g
    }
    pos += s1 - s0
  })
  return { l: L, r: R }
}

// ─────────────────────────── 用到时间线上 ───────────────────────────

export type FitMusicOptions = {
  timelineId?: string
  /** 从哪一帧铺起（默认 = 片段现在的起点） */
  startFrame?: number
  /** 铺到哪一帧（默认 = 画面结束帧） */
  endFrame?: number
  mode?: FitMode
  /** false = 只缩不扩（曲子比画面短时不循环） */
  allowExtend?: boolean
}

export type FitMusicResult = {
  ok: boolean
  message: string
  changed?: boolean
  clipId?: string
  plan?: MusicFitPlan
  /** 给模型 / 界面看的摘要 */
  report?: Record<string, unknown>
}

function locate(clipId: string, timelineId?: string): { timeline: Timeline; clip: Clip } | null {
  const project = useEditor.getState().project
  const ids = timelineId ? [timelineId] : [project.activeTimelineId, ...project.timelines.map((item) => item.id)]
  for (const id of ids) {
    const timeline = project.timelines.find((item) => item.id === id)
    const clip = timeline?.clips.find((item) => item.id === clipId)
    if (timeline && clip) return { timeline, clip }
  }
  return null
}

/** 片子的内容到哪结束（不算配乐轨）：没有画面时的退路 */
function contentEndWithoutMusic(timeline: Timeline): number {
  const music = new Set(timeline.tracks.filter((track) => track.role === 'music').map((track) => track.id))
  return timeline.clips.filter((clip) => !music.has(clip.trackId)).reduce((end, clip) => Math.max(end, clipEndFrame(clip)), 0)
}

/** 适配过的片段从原曲重新剪：找回原曲素材（被删了就按路径重新导入） */
async function sourceOf(asset: Asset, fps: number): Promise<Asset | null> {
  if (!asset.musicFit) return asset
  const project = useEditor.getState().project
  const found = project.assets.find((item) => item.id === asset.musicFit?.sourceAssetId)
    ?? project.assets.find((item) => item.path === asset.musicFit?.sourcePath && !item.musicFit)
  if (found) return found
  const raw = await window.desktop.importMediaPaths([asset.musicFit.sourcePath], fps)
  const completed = (await completeAssets(raw.assets, fps)).map((item) => ({ ...item, synthesized: 'music' as const }))
  if (!completed[0]) return null
  useEditor.getState().addAssets(completed)
  return completed[0]
}

/**
 * 给时间线上的一段配乐做适配：分析 → 方案 → （需要剪时）渲新文件 → 换到片段上，一步撤销。
 *
 * 片段的音量、声像、音效处理都保留；起点按方案可能晚一点（让结尾对齐），淡入淡出按方案重设。
 */
export async function fitMusicClip(clipId: string, options: FitMusicOptions = {}): Promise<FitMusicResult> {
  const found = locate(clipId, options.timelineId)
  if (!found) return { ok: false, message: `找不到片段 ${clipId}` }
  const { timeline, clip } = found
  const project = useEditor.getState().project
  const fps = Math.max(1, project.fps)
  const asset = project.assets.find((item) => item.id === clip.assetId)
  if (!asset?.path || asset.kind !== 'audio' || !clip.hasAudio || clip.hasVideo) {
    return { ok: false, message: '只能给纯音频片段（配乐）做适配' }
  }
  const startFrame = Math.max(0, Math.round(options.startFrame ?? clip.startFrame))
  const picture = pictureEndFrame(timeline, project.assets)
  const endFrame = Math.round(options.endFrame ?? (picture > 0 ? picture : contentEndWithoutMusic(timeline)))
  if (endFrame - startFrame < fps) {
    return {
      ok: false,
      message: picture > 0 ? `配乐从 ${fmt(startFrame / fps)} 起，画面在 ${fmt(endFrame / fps)} 就结束了，没有可铺的长度` : '时间线上还没有画面，不知道该铺到哪（给 endSec）'
    }
  }
  // 只缩不扩、而且片段现在就没伸出画面 → 不动
  if (options.allowExtend === false && clipEndFrame(clip) <= endFrame + Math.round(fps * 0.5) && clip.startFrame >= startFrame) {
    return { ok: true, changed: false, clipId, message: '配乐没有伸出画面，不用适配' }
  }
  const targetSec = (endFrame - startFrame) / fps
  const source = await sourceOf(asset, fps)
  if (!source?.path) return { ok: false, message: `找不到原曲（${asset.musicFit?.sourcePath ?? asset.name}）` }
  const status = useEditor.getState().setStatus
  status(`正在分析配乐「${source.name}」的节拍和结尾…`)
  let analysis: MusicAnalysis
  let pcm: Pcm
  try {
    // 渲染要用 PCM，所以这里总要解码；分析结果有缓存就不再问 AI 节拍（两件事同时进行）
    const known = analysisCache.get(source.path)
    const [decoded, ai] = await Promise.all([decodePcm(source.path), known ? Promise.resolve(null) : aiBeatsOf(source.path)])
    pcm = decoded
    analysis = known ?? (await analyzePcm(pcm, source.path, ai))
    analysisCache.set(source.path, analysis)
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    previewLog.warn('music', '配乐分析失败', { 文件: source.path, detail })
    status('配乐分析失败')
    return { ok: false, message: `配乐分析失败：${detail}` }
  }
  const plan = planMusicFit(analysis, targetSec, { mode: options.mode, allowExtend: options.allowExtend })

  // 一段、不需要交叉淡化 → 不渲新文件，直接改入出点（用原曲素材）
  let useAsset: Asset = source
  let inFrame = Math.max(0, Math.round(plan.segments[0].from * fps))
  let outFrame = Math.round(plan.segments[0].to * fps)
  if (plan.segments.length > 1) {
    status(`正在按方案拼配乐（${plan.kind === 'cut' ? '删中段' : '重复中段'}）…`)
    // 剪点吸到真正的起音上（小节线来自 21ms 一帧的分析，差一点点就会让强拍「双击」）
    const snapped = plan.grid === 'bar'
      ? {
        ...plan,
        segments: plan.segments.map((seg, index) => ({
          from: index === 0 ? seg.from : snapToTransient(pcm, seg.from),
          to: index === plan.segments.length - 1 ? seg.to : snapToTransient(pcm, seg.to)
        }))
      }
      : plan
    const finalPlan = { ...snapped, lengthSec: segmentsLength(snapped.segments) }
    const { l, r } = renderMusicFit(pcm, finalPlan)
    const stem = `musicfit-${hashString(JSON.stringify({ p: source.path, s: finalPlan.segments.map((s) => [Math.round(s.from * 1000), Math.round(s.to * 1000)]), x: [plan.xfPreSec, plan.xfPostSec] })).toString(36)}`
    const written = await window.desktop.writeGeneratedAudio(stem, encodeWav(l, r, pcm.sampleRate), 'audioProcess')
    if (!written.ok || !written.path) {
      status('配乐适配失败')
      return { ok: false, message: `适配后的配乐落盘失败：${written.message}` }
    }
    // 同一个方案渲出来是同一个文件（按内容命名）：素材库里已经有它就直接用，不再多一条重复的
    const known = useEditor.getState().project.assets.find((item) => item.path === written.path && item.musicFit)
    if (known) useAsset = known
    else {
      const raw = await window.desktop.importMediaPaths([written.path], fps)
      const completed = await completeAssets(raw.assets, fps)
      const made = completed[0]
      if (!made) return { ok: false, message: `适配后的配乐导入失败：${raw.errors[0] ?? written.path}` }
      useAsset = {
        ...made,
        name: `${source.name} · 适配 ${fmt(targetSec)}`,
        synthesized: 'music',
        musicFit: { sourceAssetId: source.id, sourcePath: source.path, sourceName: source.name, targetSec: Number(targetSec.toFixed(3)), mode: plan.kind }
      }
    }
    inFrame = 0
    outFrame = useAsset.durationFrames || Math.round(finalPlan.lengthSec * fps)
  }
  outFrame = Math.max(inFrame + 1, Math.min(outFrame, useAsset.durationFrames || outFrame))
  const leadFrames = Math.round(plan.leadSec * fps)
  const newStart = startFrame + leadFrames
  // 片段不能越过画面结束（取整误差兜住）
  const maxLen = Math.max(1, endFrame - newStart)
  if (outFrame - inFrame > maxLen) inFrame = outFrame - maxLen
  const audio = {
    speed: 1,
    pitch: 0,
    pan: 0,
    ...(clip.audio ?? {}),
    fadeInFrames: Math.round(plan.fadeInSec * fps),
    fadeOutFrames: Math.max(Math.round(plan.fadeOutSec * fps), plan.fadeOutSec > 0 ? 2 : 0)
  }
  beginHistoryGroup('配乐适配到画面长度')
  try {
    if (useAsset !== source && !useEditor.getState().project.assets.some((item) => item.id === useAsset.id)) {
      useEditor.getState().addAssets([useAsset])
    }
    useEditor.getState().patchClip(clip.id, { assetId: useAsset.id, inFrame, outFrame, startFrame: newStart, audio }, timeline.id)
  } finally {
    endHistoryGroup()
  }
  const report = {
    方式: { 'as-is': '原样（掐头去尾）', backtime: '反推对齐（保结尾）', fade: '保开头 + 结尾淡出', cut: '按小节删中段', loop: '按小节重复中段' }[plan.kind],
    说明: plan.summary,
    原曲: source.name,
    原曲秒: Number(analysis.durationSec.toFixed(2)),
    BPM: analysis.bpm || undefined,
    结尾: { ring: '自然收尾（最后一击 + 余音）', fade: '渐弱收尾', cut: '文件结束时还在响（已淡出）' }[analysis.ending],
    目标秒: Number(targetSec.toFixed(2)),
    成品秒: Number(((outFrame - inFrame) / fps).toFixed(2)),
    起点秒: Number((newStart / fps).toFixed(2)),
    ...(plan.joinScore !== undefined ? { 剪点相似度: plan.joinScore } : {}),
    淡入秒: Number(plan.fadeInSec.toFixed(2)),
    淡出秒: Number(plan.fadeOutSec.toFixed(2))
  }
  previewLog.info('music', '配乐适配完成', { clipId: clip.id, ...report })
  status(`配乐已适配到画面长度：${plan.summary}`)
  return { ok: true, changed: true, clipId: clip.id, plan, report, message: `配乐已适配：${plan.summary}` }
}

/** 还原原曲：适配过的片段换回原曲整首（从片段现在的起点铺） */
export async function restoreMusicFit(clipId: string, timelineId?: string): Promise<FitMusicResult> {
  const found = locate(clipId, timelineId)
  if (!found) return { ok: false, message: `找不到片段 ${clipId}` }
  const project = useEditor.getState().project
  const asset = project.assets.find((item) => item.id === found.clip.assetId)
  if (!asset || asset.kind !== 'audio') return { ok: false, message: '这不是一段配乐' }
  // 只掐头去尾的适配没有换文件（素材上没有 musicFit）：还原 = 入出点放回整首
  const trimmed = found.clip.inFrame > 0 || found.clip.outFrame < asset.durationFrames
  if (!asset.musicFit && !trimmed) return { ok: false, message: '这段配乐就是整首，没有可还原的' }
  const source = await sourceOf(asset, Math.max(1, project.fps))
  if (!source) return { ok: false, message: `找不到原曲（${asset.musicFit?.sourcePath ?? asset.name}）` }
  const audio = { speed: 1, pitch: 0, pan: 0, ...(found.clip.audio ?? {}), fadeInFrames: 0, fadeOutFrames: 0 }
  beginHistoryGroup('还原原曲')
  try {
    useEditor.getState().patchClip(found.clip.id, { assetId: source.id, inFrame: 0, outFrame: Math.max(1, source.durationFrames), audio }, found.timeline.id)
  } finally {
    endHistoryGroup()
  }
  const message = `已还原成原曲「${source.name}」（${fmt(source.durationSec)}）`
  useEditor.getState().setStatus(message)
  return { ok: true, changed: true, clipId, message }
}

/** 时间线上当前这条时间线的配乐片段（配乐轨上的纯音频片段，按起点排） */
export function musicClipsOf(timeline: Timeline, assets: Asset[]): Clip[] {
  const musicTracks = new Set(timeline.tracks.filter((track) => track.role === 'music').map((track) => track.id))
  return timeline.clips
    .filter((clip) => clip.hasAudio && !clip.hasVideo)
    .filter((clip) => musicTracks.has(clip.trackId) || assets.find((item) => item.id === clip.assetId)?.synthesized === 'music')
    .sort((a, b) => a.startFrame - b.startFrame)
}

/** 给测试和诊断用：同一份 PCM 直接分析 + 出方案（不碰时间线） */
export async function analyzeAndPlan(path: string, targetSec: number, options: { mode?: FitMode; allowExtend?: boolean } = {}): Promise<{ analysis: Omit<MusicAnalysis, 'chromaPrefix' | 'dbPrefix' | 'onset' | 'lowOnset'>; plan: MusicFitPlan }> {
  const analysis = await analyzeMusic(path)
  const { chromaPrefix: _c, dbPrefix: _d, onset: _o, lowOnset: _lo, ...rest } = analysis
  return { analysis: rest, plan: planMusicFit(analysis, targetSec, options) }
}
