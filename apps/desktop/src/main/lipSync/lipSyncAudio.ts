/**
 * AI 对口型 · 声音这一半：配音 → Whisper log-mel → whisper-tiny 编码器（ONNX，每层隐藏状态叠在一起，50 个/秒）
 * → 每帧一段 MuseTalk 的「音频提示」[50, 384]。
 *
 * 和 MuseTalk 1.5 的 musetalk/utils/audio_processor.py 对齐（验证小样里和 transformers 原版比过：
 * log-mel 最大误差 1.5e-5，每帧提示的余弦相似度均值 0.99995，没有时间错位）：
 * - 30 秒一段算 mel（不足补零到 480000 个采样），各段特征接起来截到实际长度（秒 × 50）
 * - 第 i 帧取特征 [floor(i·50/fps) − 4, +10)，越界补零；10 个时刻 × 5 层 → 50 行（行号 = 时刻·5 + 层）
 * - 再加正弦位置编码（MuseTalk 的 PositionalEncoding(d_model=384)；导出的 UNet 里没有这一步）
 */
import type { InferenceSession } from 'onnxruntime-node'

type Ort = typeof import('onnxruntime-node')

export const SR = 16000
const SEG = 30 * SR
const NFFT = 400
const HOP = 160
const NBIN = 201
const NMEL = 80
const NT = 3000
const AUDIO_FPS = 50
const D = 384

let cosTab: Float64Array | null = null
let sinTab: Float64Array | null = null
let hann: Float64Array | null = null

function tables(): void {
  if (cosTab) return
  cosTab = new Float64Array(NFFT)
  sinTab = new Float64Array(NFFT)
  hann = new Float64Array(NFFT)
  for (let n = 0; n < NFFT; n += 1) {
    cosTab[n] = Math.cos((2 * Math.PI * n) / NFFT)
    sinTab[n] = Math.sin((2 * Math.PI * n) / NFFT)
    // window_function(400, "hann")：周期汉宁窗
    hann[n] = 0.5 - 0.5 * Math.cos((2 * Math.PI * n) / NFFT)
  }
}

/** 一段（≤ 30 秒）→ log-mel [80, 3000]（行优先），照 WhisperFeatureExtractor */
export function logMel(seg: Float32Array, filters: Float32Array): Float32Array {
  tables()
  const cs = cosTab as Float64Array
  const sn = sinTab as Float64Array
  const win = hann as Float64Array
  const x = new Float64Array(SEG)
  for (let i = 0; i < Math.min(SEG, seg.length); i += 1) x[i] = seg[i]
  // center=True，reflect 补 200
  const P = NFFT / 2
  const pad = new Float64Array(SEG + NFFT)
  for (let i = 0; i < SEG; i += 1) pad[i + P] = x[i]
  for (let i = 0; i < P; i += 1) {
    pad[P - 1 - i] = x[i + 1]
    pad[SEG + P + i] = x[SEG - 2 - i]
  }
  const mel = new Float32Array(NMEL * NT)
  const frame = new Float64Array(NFFT)
  const power = new Float64Array(NBIN)
  let maxLog = -Infinity
  for (let t = 0; t < NT; t += 1) {
    const off = t * HOP
    for (let n = 0; n < NFFT; n += 1) frame[n] = pad[off + n] * win[n]
    for (let k = 0; k < NBIN; k += 1) {
      let re = 0
      let im = 0
      let idx = 0
      for (let n = 0; n < NFFT; n += 1) {
        re += frame[n] * cs[idx]
        im -= frame[n] * sn[idx]
        idx += k
        if (idx >= NFFT) idx -= NFFT
      }
      power[k] = re * re + im * im
    }
    for (let m = 0; m < NMEL; m += 1) {
      let s = 0
      for (let k = 0; k < NBIN; k += 1) s += filters[k * NMEL + m] * power[k]
      const v = Math.log10(Math.max(1e-10, s))
      mel[m * NT + t] = v
      if (v > maxLog) maxLog = v
    }
  }
  const floor = maxLog - 8
  for (let i = 0; i < mel.length; i += 1) mel[i] = (Math.max(mel[i], floor) + 4) / 4
  return mel
}

export function parseMelFilters(buf: Buffer): Float32Array {
  if (buf.length !== NBIN * NMEL * 4) throw new Error(`mel 滤波器文件大小不对（${buf.length} 字节）`)
  const f = new Float32Array(NBIN * NMEL)
  for (let i = 0; i < f.length; i += 1) f[i] = buf.readFloatLE(i * 4)
  return f
}

export function parsePcm(buf: Buffer): Float32Array {
  const out = new Float32Array(Math.floor(buf.length / 4))
  for (let i = 0; i < out.length; i += 1) out[i] = buf.readFloatLE(i * 4)
  return out
}

export type WhisperFeats = { feats: Float32Array; len: number; layers: number }

/** 整段配音 → 特征 [len, layers, 384]（len = 秒 × 50） */
export async function whisperFeatures(ort: Ort, session: InferenceSession, pcm: Float32Array, filters: Float32Array, check: () => void): Promise<WhisperFeats> {
  const parts: Float32Array[] = []
  let layers = 0
  for (let i = 0; i < Math.max(1, pcm.length); i += SEG) {
    check()
    const mel = logMel(pcm.subarray(i, Math.min(pcm.length, i + SEG)), filters)
    const out = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', mel, [1, NMEL, NT]) })
    const o = out[session.outputNames[0]]
    const dims = o.dims
    const data = o.data as Float32Array
    if (dims.length === 4 && dims[0] === 1 && dims[1] === 1500) {
      layers = Number(dims[2])
      parts.push(Float32Array.from(data))
    } else {
      throw new Error(`whisper 编码器输出维度不对：${JSON.stringify(dims)}`)
    }
  }
  const len = Math.floor((pcm.length / SR) * AUDIO_FPS)
  const feats = new Float32Array(len * layers * D)
  let w = 0
  for (const p of parts) {
    const take = Math.min(p.length, feats.length - w)
    if (take <= 0) break
    feats.set(p.subarray(0, take), w)
    w += take
  }
  return { feats, len, layers }
}

let peTab: Float32Array | null = null
function positional(rows: number): Float32Array {
  if (peTab && peTab.length >= rows * D) return peTab
  peTab = new Float32Array(rows * D)
  for (let pos = 0; pos < rows; pos += 1) {
    for (let i = 0; i < D; i += 2) {
      const div = Math.exp(i * (-Math.log(10000) / D))
      peTab[pos * D + i] = Math.sin(pos * div)
      peTab[pos * D + i + 1] = Math.cos(pos * div)
    }
  }
  return peTab
}

/** 第 frame 帧的音频提示 [10·layers, 384]（加好位置编码），写进 out 的 offset 处；返回行数 */
export function audioPrompt(wf: WhisperFeats, frame: number, fps: number, out: Float32Array, offset: number): number {
  const { feats, len, layers } = wf
  const start = Math.floor((frame * AUDIO_FPS) / fps) - 4
  const rows = 10 * layers
  const pe = positional(rows)
  for (let c = 0; c < 10; c += 1) {
    const ti = start + c
    for (let l = 0; l < layers; l += 1) {
      const row = c * layers + l
      const dst = offset + row * D
      if (ti >= 0 && ti < len) {
        const src = (ti * layers + l) * D
        for (let d = 0; d < D; d += 1) out[dst + d] = feats[src + d] + pe[row * D + d]
      } else {
        for (let d = 0; d < D; d += 1) out[dst + d] = pe[row * D + d]
      }
    }
  }
  return rows
}
