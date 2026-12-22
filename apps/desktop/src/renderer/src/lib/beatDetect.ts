import type { BeatMethod } from '../store/settingsStore'
import { previewLog } from '@kb/preview-engine'
import { uiAction, uiFail, uiWarn } from './uiLog'

export type BeatDetectOptions = {
  method: BeatMethod
  sensitivity: number
  minInterval: number
  bpm: number
  /**
   * 源文件路径。AI 节拍（ai / ai-bar）在主进程用 ffmpeg 读原文件，必须给；
   * 其它方式只用 url（kb-media，可以是代理文件）在页面里解码。
   */
  path?: string
}

/** source：这次实际用的是哪种检测（AI 算不了时会退回 hybrid，调用方据此提示） */
export type BeatDetectResult = { ok: boolean; times: number[]; message: string; source?: 'ai' | 'dsp'; bpm?: number }

export function isAiBeatMethod(method: BeatMethod): method is 'ai' | 'ai-bar' {
  return method === 'ai' || method === 'ai-bar'
}

/**
 * AI 节拍（Beat This!，主进程 worker 里跑随包模型，有缓存）：ai = 每一拍，ai-bar = 每小节第一拍。
 * 算不了（没给路径、读不出来、模型文件丢了）返回 null，调用方退回 DSP。
 */
async function detectAi(options: BeatDetectOptions): Promise<BeatDetectResult | null> {
  if (!options.path) {
    uiWarn('beat', 'AI 节拍没有源文件路径，退回 DSP 检测', { method: options.method })
    return null
  }
  let result: Awaited<ReturnType<typeof window.desktop.beatTrack>>
  try {
    result = await window.desktop.beatTrack({ path: options.path })
  } catch (error) {
    uiWarn('beat', 'AI 节拍调用出错，退回 DSP 检测', { detail: error instanceof Error ? error.message : String(error) })
    return null
  }
  if (!result.ok) {
    uiWarn('beat', 'AI 节拍没算成，退回 DSP 检测', { reason: result.reason, message: result.message })
    return null
  }
  const bars = options.method === 'ai-bar'
  const times = bars ? result.downbeats : result.beats
  uiAction('beat', 'AI 节拍完成', {
    method: options.method,
    BPM: result.bpm,
    每小节拍数: result.beatsPerBar,
    拍点: result.beats.length,
    强拍: result.downbeats.length,
    把握: result.confidence,
    缓存: result.cached === true,
    耗时ms: result.ms
  })
  return {
    ok: true,
    times,
    source: 'ai',
    bpm: result.bpm,
    message:
      `AI 节拍（Beat This!）：${result.bpm} BPM、每小节 ${result.beatsPerBar} 拍，` +
      `${bars ? `${times.length} 个强拍` : `${times.length} 个拍点`}` +
      `${result.confidence < 0.7 ? `（把握 ${result.confidence}，这首节奏不太清楚，最好听一遍核对）` : ''}`
  }
}

type Samples = { data: Float32Array; sampleRate: number }

async function loadSamples(url: string): Promise<Samples> {
  const response = await fetch(url)
  if (!response.ok) {
    // 这里走的是 kb-media 协议，主进程侧的 media:protocol 日志里有对应的 404 记录
    uiWarn('beat', '读取音频失败', { status: response.status, url: url.slice(0, 160) })
    throw new Error(`读取音频失败：HTTP ${response.status}`)
  }
  const buffer = await response.arrayBuffer()
  const ctx = new OfflineAudioContext(1, 1, 44100)
  const audio = await ctx.decodeAudioData(buffer.slice(0))
  const length = audio.length
  previewLog.debug('ui:beat', '音频已解码', {
    字节: buffer.byteLength,
    采样率: audio.sampleRate,
    声道: audio.numberOfChannels,
    时长秒: Number((audio.length / audio.sampleRate).toFixed(2))
  })
  const data = new Float32Array(length)
  data.set(audio.getChannelData(0))
  if (audio.numberOfChannels > 1) {
    const second = audio.getChannelData(1)
    for (let i = 0; i < length; i += 1) data[i] = (data[i] + second[i]) / 2
  }
  return { data, sampleRate: audio.sampleRate }
}

/** 迭代式 radix-2 FFT（原地）。 */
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
    const angle = (-2 * Math.PI) / len
    const wr = Math.cos(angle)
    const wi = Math.sin(angle)
    for (let i = 0; i < n; i += len) {
      let cwr = 1
      let cwi = 0
      for (let k = 0; k < len / 2; k += 1) {
        const ur = re[i + k]
        const ui = im[i + k]
        const vr = re[i + k + len / 2] * cwr - im[i + k + len / 2] * cwi
        const vi = re[i + k + len / 2] * cwi + im[i + k + len / 2] * cwr
        re[i + k] = ur + vr
        im[i + k] = ui + vi
        re[i + k + len / 2] = ur - vr
        im[i + k + len / 2] = ui - vi
        const nwr = cwr * wr - cwi * wi
        cwi = cwr * wi + cwi * wr
        cwr = nwr
      }
    }
  }
}

/** 起音强度包络：能量 / 频谱通量 / 高频内容（HFC）。 */
function onsetEnvelope(samples: Samples, method: BeatMethod): number[] {
  const N = 1024
  const hop = 512
  const frames = Math.max(1, Math.floor((samples.data.length - N) / hop))
  const env = new Array<number>(frames).fill(0)
  const re = new Float32Array(N)
  const im = new Float32Array(N)
  let prevMag: Float32Array | null = null
  for (let f = 0; f < frames; f += 1) {
    const start = f * hop
    for (let i = 0; i < N; i += 1) {
      const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1))
      re[i] = samples.data[start + i] * w
      im[i] = 0
    }
    if (method === 'energy') {
      let sum = 0
      for (let i = 0; i < N; i += 1) {
        const v = samples.data[start + i]
        sum += v * v
      }
      env[f] = Math.sqrt(sum / N)
      continue
    }
    fft(re, im)
    const half = N / 2
    const mag = new Float32Array(half)
    for (let k = 0; k < half; k += 1) mag[k] = Math.hypot(re[k], im[k])
    if (method === 'hfc') {
      let sum = 0
      for (let k = 0; k < half; k += 1) sum += mag[k] * k
      env[f] = sum
      continue
    }
    let sum = 0
    if (prevMag) {
      for (let k = 0; k < half; k += 1) {
        const d = mag[k] - prevMag[k]
        if (d > 0) sum += d
      }
    }
    env[f] = sum
    prevMag = mag
  }
  return env
}

function pickPeaks(env: number[], hopSec: number, sensitivity: number, minIntervalSec: number): number[] {
  const n = env.length
  if (!n) return []
  const win = Math.max(3, Math.round(0.6 / hopSec))
  const factor = Math.max(0.3, 2.4 - Math.min(2.4, Math.max(0.2, sensitivity)))
  const times: number[] = []
  let last = Number.NEGATIVE_INFINITY
  for (let i = 1; i < n - 1; i += 1) {
    const lo = Math.max(0, i - win)
    const hi = Math.min(n, i + win + 1)
    let mean = 0
    for (let k = lo; k < hi; k += 1) mean += env[k]
    mean /= hi - lo
    if (env[i] > mean * factor && env[i] >= env[i - 1] && env[i] > env[i + 1]) {
      const t = i * hopSec
      if (t - last >= minIntervalSec) {
        times.push(t)
        last = t
      }
    }
  }
  return times
}

function estimateBpm(env: number[], hopSec: number): number {
  const minLag = Math.max(1, Math.round(60 / 200 / hopSec))
  const maxLag = Math.max(minLag + 1, Math.round(60 / 60 / hopSec))
  const mean = env.reduce((a, b) => a + b, 0) / Math.max(1, env.length)
  let bestLag = minLag
  let best = Number.NEGATIVE_INFINITY
  for (let lag = minLag; lag <= maxLag; lag += 1) {
    let sum = 0
    for (let i = 0; i + lag < env.length; i += 1) sum += (env[i] - mean) * (env[i + lag] - mean)
    if (sum > best) {
      best = sum
      bestLag = lag
    }
  }
  return 60 / hopSec / bestLag
}

/** 波峰 + 节奏混合：先估 BPM，再把节拍网格吸附到最近的波峰。 */
function hybridTimes(env: number[], hopSec: number, minIntervalSec: number): number[] {
  const peaks = pickPeaks(env, hopSec, 1.2, minIntervalSec)
  if (peaks.length < 2) return peaks
  const bpm = estimateBpm(env, hopSec)
  const interval = 60 / Math.max(40, Math.min(220, bpm))
  const duration = env.length * hopSec
  const times: number[] = []
  for (let t = peaks[0]; t <= duration; t += interval) {
    let best = t
    let bestDist = interval * 0.3
    for (const peak of peaks) {
      const dist = Math.abs(peak - t)
      if (dist < bestDist) {
        bestDist = dist
        best = peak
      }
    }
    times.push(Math.round(best * 1000) / 1000)
  }
  return [...new Set(times)].sort((a, b) => a - b)
}

export async function detectBeats(url: string, requested: BeatDetectOptions): Promise<BeatDetectResult> {
  // 卡点检测是纯 CPU 的 FFT，长音频会明显卡界面；参数与耗时都要能看到
  const end = previewLog.span('ui:beat.detect', 3000)
  uiAction('beat', '开始检测卡点', {
    method: requested.method,
    sensitivity: requested.sensitivity,
    minInterval: requested.minInterval,
    bpm: requested.bpm
  })
  let options = requested
  try {
    let fellBack = false
    if (isAiBeatMethod(options.method)) {
      const ai = await detectAi(options)
      if (ai) {
        end()
        return ai
      }
      // AI 算不了：退回原来最稳的「波峰 + 节奏混合」
      fellBack = true
      options = { ...options, method: 'hybrid' }
    }
    const samples = await loadSamples(url)
    const duration = samples.data.length / samples.sampleRate
    if (options.method === 'grid') {
      const interval = 60 / Math.max(40, Math.min(220, options.bpm))
      const times: number[] = []
      for (let t = 0; t <= duration; t += interval) times.push(t)
      uiAction('beat', '按 BPM 生成网格卡点', { bpm: options.bpm, 数量: times.length, 时长秒: duration })
      return { ok: true, times, message: `按 ${Math.round(options.bpm)} BPM 生成 ${times.length} 个卡点` }
    }
    const hopSec = 512 / samples.sampleRate
    const env = onsetEnvelope(samples, options.method)
    const times =
      options.method === 'hybrid'
        ? hybridTimes(env, hopSec, options.minInterval)
        : pickPeaks(env, hopSec, options.sensitivity, options.minInterval)
    uiAction('beat', '卡点检测完成', {
      method: options.method,
      时长秒: Number(duration.toFixed(2)),
      包络帧数: env.length,
      数量: times.length,
      耗时ms: Math.round(end())
    })
    if (!times.length) {
      // 「检测不到卡点」：灵敏度太低或素材本身没有明显节奏
      uiWarn('beat', '一个卡点都没检测到，试着调高灵敏度或换检测方式', {
        method: options.method,
        sensitivity: options.sensitivity,
        minInterval: options.minInterval
      })
    }
    return {
      ok: true,
      times,
      source: 'dsp',
      message: `${fellBack ? 'AI 节拍没算成，改用「波峰 + 节奏混合」：' : ''}检测到 ${times.length} 个卡点`
    }
  } catch (error) {
    end()
    const message = uiFail('beat', '卡点检测失败', error, {
      method: options.method,
      url: url.slice(0, 160)
    })
    return { ok: false, times: [], message }
  }
}
