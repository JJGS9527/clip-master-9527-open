/**
 * 自研音效引擎总装：参数解析 → 各层渲染 → 叠层 → 后期 → 响度归一 + 限幅。
 *
 * 纯计算、没有 DOM / WebAudio 依赖：主线程、Web Worker、Node 自检台跑的是同一份代码，
 * 同一个预设 + 同一个 seed 永远得到逐样本相同的结果（试听 = 落轨 = 导出）。
 */
import { SR, Svf, clamp, dbToGain, mixInto, peakOf, saturate, stereo, type Stereo } from './dsp'
import { Fdn } from './reverb'
import { Rng, hashString, mix32 } from './rng'
import { sfxModel } from './models'
import type { NumberParam, ParamDef, Params, Resolved, SfxModel, SfxPost, SfxPreset } from './types'

/**
 * 引擎版本。**声音会变的改动都要加一**：落轨的 wav 文件名带着它，
 * 不加的话工程缓存里同名的旧文件会被当成「已经渲过」直接复用。
 */
export const SFX_ENGINE_VERSION = 1

/** 单条音效的时长上限（秒），防止参数写错渲出几分钟的东西 */
const MAX_SECONDS = 32

export type SfxRenderOptions = {
  /** 覆盖预设自己的 seed（「换一个」就是换 seed） */
  seed?: number
  /** 随机变体强度 0..1：按各参数自己的抖动幅度去抖，并轻微移调 */
  variation?: number
  /** 最终音量（线性，0..1），在响度归一之后乘 */
  volume?: number
}

export type SfxRender = {
  l: Float32Array
  r: Float32Array
  sampleRate: number
  duration: number
  /** 限幅后的峰值（线性） */
  peak: number
  /** 归一前的最大瞬时响度（近似 LUFS），自检和调参用 */
  loudness: number
}

// ── 参数 ────────────────────────────────────────────────────────────────

export function isNumberParam(def: ParamDef): def is NumberParam {
  return def.kind === undefined || def.kind === 'number'
}

/** 补齐缺省值、夹进量程、丢掉不认识的键 */
export function normalizeParams(model: SfxModel, params: Params | undefined): Params {
  const out: Params = {}
  const src = params ?? {}
  for (const def of model.params) {
    const raw = src[def.key]
    if (def.kind === 'choice') out[def.key] = typeof raw === 'string' && def.choices.some((c) => c.value === raw) ? raw : def.default
    else if (def.kind === 'bool') out[def.key] = typeof raw === 'boolean' ? raw : def.default
    else if (def.kind === 'text') out[def.key] = typeof raw === 'string' ? raw : def.default
    else {
      const v = typeof raw === 'number' && Number.isFinite(raw) ? raw : def.default
      out[def.key] = clamp(v, def.min, def.max)
    }
  }
  return out
}

/**
 * 随机变体：只抖标了 jitter 的数值参数。
 * 值为 0 的不抖 —— 很多参数的 0 表示「自动 / 用默认」，抖成 0.3 意思就全变了。
 */
export function jitterParams(model: SfxModel, values: Params, rng: Rng, variation: number): Params {
  if (variation <= 0) return values
  const out: Params = { ...values }
  for (const def of model.params) {
    if (!isNumberParam(def) || !def.jitter) continue
    const v = Number(out[def.key])
    if (!Number.isFinite(v) || v === 0) continue
    const amount = def.jitter * variation * rng.bi()
    let next = def.log && v > 0 ? v * Math.pow(2, amount * 2.5) : v + amount * (def.max - def.min)
    if (def.step && def.step >= 1) next = Math.round(next)
    out[def.key] = clamp(next, def.min, def.max)
  }
  return out
}

function resolver(values: Params): Resolved {
  return {
    n: (key) => {
      const v = values[key]
      return typeof v === 'number' ? v : Number(v) || 0
    },
    s: (key) => String(values[key] ?? ''),
    b: (key) => values[key] === true
  }
}

export function presetSeed(preset: SfxPreset, override?: number): number {
  if (typeof override === 'number' && Number.isFinite(override)) return override >>> 0
  if (typeof preset.seed === 'number') return preset.seed >>> 0
  return hashString(preset.id)
}

// ── 小工具 ──────────────────────────────────────────────────────────────

function sanitize(buf: Stereo): void {
  for (let i = 0; i < buf.l.length; i += 1) {
    const a = buf.l[i]
    const b = buf.r[i]
    // NaN / Inf 会把整条音效（连同后面的混响、限幅）全毁掉，这里逐样本兜住
    buf.l[i] = Number.isFinite(a) ? clamp(a, -8, 8) : 0
    buf.r[i] = Number.isFinite(b) ? clamp(b, -8, 8) : 0
  }
}

function cubic(data: Float32Array, pos: number): number {
  const n = data.length
  const i = Math.floor(pos)
  if (i < 0 || i >= n) return 0
  const f = pos - i
  const y0 = data[i - 1] ?? 0
  const y1 = data[i]
  const y2 = data[i + 1] ?? 0
  const y3 = data[i + 2] ?? 0
  const c1 = 0.5 * (y2 - y0)
  const c2 = y0 - 2.5 * y1 + 2 * y2 - 0.5 * y3
  const c3 = 0.5 * (y3 - y0) + 1.5 * (y1 - y2)
  return ((c3 * f + c2) * f + c1) * f + y1
}

/** 变速（音高和时长一起变，像磁带） */
function varispeed(buf: Stereo, ratio: number): Stereo {
  if (Math.abs(ratio - 1) < 1e-4) return buf
  let src = buf
  if (ratio > 1) {
    // 升调前先把会折叠的高频削掉（两级二阶低通）
    const cut = (SR * 0.45) / ratio
    const a = [new Svf(cut, 0.6), new Svf(cut, 0.6)]
    const b = [new Svf(cut, 0.6), new Svf(cut, 0.6)]
    src = stereo(buf.l.length)
    for (let i = 0; i < buf.l.length; i += 1) {
      src.l[i] = a[1].lowpass(a[0].lowpass(buf.l[i]))
      src.r[i] = b[1].lowpass(b[0].lowpass(buf.r[i]))
    }
  }
  const n = Math.max(1, Math.min(MAX_SECONDS * SR, Math.ceil(src.l.length / ratio)))
  const out = stereo(n)
  for (let i = 0; i < n; i += 1) {
    const pos = i * ratio
    out.l[i] = cubic(src.l, pos)
    out.r[i] = cubic(src.r, pos)
  }
  return out
}

/**
 * 驶过：声源沿直线匀速经过，最近距离 dist 米，在整段的 at 处最近。
 * 按声速算每一刻的传播延迟去读原声 —— 多普勒升降调是算出来的，不是假装的；
 * 同时做距离衰减（1/r）、空气吸收（越远越闷）和左右声像。
 */
function passby(buf: Stereo, post: SfxPost): Stereo {
  const amount = clamp(post.passby ?? 0, 0, 1)
  const speed = clamp(post.passSpeed ?? 25, 1, 400)
  const dist = clamp(post.passDist ?? 5, 0.5, 500)
  const n = buf.l.length
  const tc = clamp(post.passAt ?? 0.5, 0, 1) * (n / SR)
  const out = stereo(n)
  const lp = new Svf(16000, 0.6)
  for (let i = 0; i < n; i += 1) {
    const t = i / SR
    const x = speed * (t - tc)
    const r = Math.sqrt(x * x + dist * dist)
    const readPos = (t - (r - dist) / 343) * SR
    const mono = (cubic(buf.l, readPos) + cubic(buf.r, readPos)) * 0.5
    const gain = Math.max(0.02, dist / r)
    lp.set(clamp(17000 * Math.pow(dist / r, 0.9), 700, 17000), 0.6)
    const wet = lp.lowpass(mono) * gain
    const pan = clamp(x / r, -1, 1)
    const p = (pan + 1) * 0.25 * Math.PI
    const gl = Math.min(1, Math.SQRT2 * Math.cos(p))
    const gr = Math.min(1, Math.SQRT2 * Math.sin(p))
    out.l[i] = buf.l[i] * (1 - amount) + wet * gl * amount
    out.r[i] = buf.r[i] * (1 - amount) + wet * gr * amount
  }
  return out
}

function filter4(buf: Stereo, cutoff: number, mode: 'lp' | 'hp'): void {
  const l = [new Svf(cutoff, 0.54), new Svf(cutoff, 1.31)]
  const r = [new Svf(cutoff, 0.54), new Svf(cutoff, 1.31)]
  for (let i = 0; i < buf.l.length; i += 1) {
    if (mode === 'lp') {
      buf.l[i] = l[1].lowpass(l[0].lowpass(buf.l[i]))
      buf.r[i] = r[1].lowpass(r[0].lowpass(buf.r[i]))
    } else {
      buf.l[i] = l[1].highpass(l[0].highpass(buf.l[i]))
      buf.r[i] = r[1].highpass(r[0].highpass(buf.r[i]))
    }
  }
}

function reverb(buf: Stereo, post: SfxPost): Stereo {
  const space = clamp(post.space ?? 0, 0, 1)
  const room = clamp(post.room ?? 0.5, 0, 1)
  const decay = clamp(post.decay ?? 0.5 + room * 2.5, 0.15, 12)
  const n = buf.l.length
  const tail = Math.round(Math.min(10, decay * 1.15) * SR)
  const out = stereo(Math.min(n + tail, MAX_SECONDS * SR))
  const fdn = new Fdn({ size: room, decay, damp: 0.4 + (1 - room) * 0.2, predelay: 0.006 + room * 0.03 })
  const wet = new Float32Array(2)
  const dry = 1 - space * 0.25
  for (let i = 0; i < out.l.length; i += 1) {
    const a = i < n ? buf.l[i] : 0
    const b = i < n ? buf.r[i] : 0
    fdn.process(a, b, wet)
    out.l[i] = a * dry + wet[0] * space * 1.3
    out.r[i] = b * dry + wet[1] * space * 1.3
  }
  return out
}

function applyPost(input: Stereo, post: SfxPost, rng: Rng, variation: number): Stereo {
  let buf = input
  if ((post.passby ?? 0) > 0) buf = passby(buf, post)
  const pitch = (post.pitch ?? 0) + (variation > 0 ? rng.bi() * variation * 0.8 : 0)
  if (pitch) buf = varispeed(buf, Math.pow(2, clamp(pitch, -36, 36) / 12))
  if (post.reverse) {
    buf.l.reverse()
    buf.r.reverse()
  }
  if (post.lowcut && post.lowcut > 20) filter4(buf, post.lowcut, 'hp')
  if (post.highcut && post.highcut < 19000) filter4(buf, post.highcut, 'lp')
  if (post.drive && post.drive > 1.01) {
    for (let i = 0; i < buf.l.length; i += 1) {
      buf.l[i] = saturate(buf.l[i], post.drive)
      buf.r[i] = saturate(buf.r[i], post.drive)
    }
  }
  if (post.width !== undefined && Math.abs(post.width - 1) > 0.01) {
    const w = clamp(post.width, 0, 2)
    for (let i = 0; i < buf.l.length; i += 1) {
      const m = (buf.l[i] + buf.r[i]) * 0.5
      const s = (buf.l[i] - buf.r[i]) * 0.5 * w
      buf.l[i] = m + s
      buf.r[i] = m - s
    }
  }
  if (post.pan !== undefined || post.panTo !== undefined) {
    const from = clamp(post.pan ?? post.panTo ?? 0, -1, 1)
    const to = clamp(post.panTo ?? from, -1, 1)
    const n = buf.l.length
    for (let i = 0; i < n; i += 1) {
      const pan = from + (to - from) * (i / n)
      const p = (pan + 1) * 0.25 * Math.PI
      buf.l[i] *= Math.min(1, Math.SQRT2 * Math.cos(p))
      buf.r[i] *= Math.min(1, Math.SQRT2 * Math.sin(p))
    }
  }
  if ((post.space ?? 0) > 0) buf = reverb(buf, post)
  return buf
}

// ── 响度与限幅 ──────────────────────────────────────────────────────────

/** ITU-R BS.1770 的 K 计权（48k 下的系数），逐样本 */
class KWeight {
  private x1 = 0
  private x2 = 0
  private y1 = 0
  private y2 = 0
  private u1 = 0
  private u2 = 0
  private v1 = 0
  private v2 = 0

  process(x: number): number {
    const y = 1.53512485958697 * x - 2.69169618940638 * this.x1 + 1.19839281085285 * this.x2 + 1.69065929318241 * this.y1 - 0.73248077421585 * this.y2
    this.x2 = this.x1
    this.x1 = x
    this.y2 = this.y1
    this.y1 = y
    const v = y - 2 * this.u1 + this.u2 + 1.99004745483398 * this.v1 - 0.99007225036621 * this.v2
    this.u2 = this.u1
    this.u1 = y
    this.v2 = this.v1
    this.v1 = v
    return v
  }
}

/** 最大瞬时响度（400ms 窗、100ms 步进），返回 K 计权后两声道均方之和 */
export function maxMomentary(buf: Stereo): number {
  const n = buf.l.length
  const kl = new KWeight()
  const kr = new KWeight()
  const sq = new Float64Array(n)
  for (let i = 0; i < n; i += 1) {
    const a = kl.process(buf.l[i])
    const b = kr.process(buf.r[i])
    sq[i] = a * a + b * b
  }
  // 短于 400ms 的音按自身长度算（下限 50ms，免得一个咔哒被当成巨响）
  const win = Math.max(Math.round(0.05 * SR), Math.min(Math.round(0.4 * SR), n))
  const hop = Math.max(1, Math.round(0.1 * SR))
  let best = 0
  let sum = 0
  for (let i = 0; i < Math.min(win, n); i += 1) sum += sq[i]
  best = sum / win
  for (let start = hop; start + win <= n; start += hop) {
    for (let i = start - hop; i < start; i += 1) sum -= sq[i]
    for (let i = start + win - hop; i < start + win; i += 1) sum += sq[i]
    if (sum / win > best) best = sum / win
  }
  return best
}

export function toLufs(meanSquare: number): number {
  return -0.691 + 10 * Math.log10(Math.max(1e-12, meanSquare))
}

/** 前瞻限幅：峰值前 1.5ms 开始压，60ms 释放；最后一道软削波兜住插值过冲 */
function limit(buf: Stereo, ceiling: number): void {
  const n = buf.l.length
  const la = Math.round(0.0015 * SR)
  const need = new Float32Array(n)
  for (let i = 0; i < n; i += 1) {
    const a = Math.max(Math.abs(buf.l[i]), Math.abs(buf.r[i]))
    need[i] = a > ceiling ? ceiling / a : 1
  }
  for (let i = n - 2; i >= 0; i -= 1) need[i] = Math.min(need[i], need[i + 1] + 1 / la)
  const rel = 1 - Math.exp(-1 / (0.06 * SR))
  let g = 1
  for (let i = 0; i < n; i += 1) {
    g = Math.min(need[i], g + (1 - g) * rel)
    buf.l[i] = saturate(buf.l[i] * g, 1.05) * 0.999
    buf.r[i] = saturate(buf.r[i] * g, 1.05) * 0.999
  }
}

/** 去掉尾部的静音（-72dB 以下），末尾补 8ms 淡出；开头补 0.5ms 淡入防咔哒 */
function trim(buf: Stereo): Stereo {
  const threshold = 2.5e-4
  let last = buf.l.length - 1
  while (last > 0 && Math.abs(buf.l[last]) < threshold && Math.abs(buf.r[last]) < threshold) last -= 1
  const fade = Math.round(0.008 * SR)
  const end = Math.min(buf.l.length, last + fade + 1)
  const out = { l: buf.l.slice(0, Math.max(64, end)), r: buf.r.slice(0, Math.max(64, end)) }
  const m = out.l.length
  for (let i = 0; i < fade && i < m; i += 1) {
    const g = i / fade
    out.l[m - 1 - i] *= g
    out.r[m - 1 - i] *= g
  }
  const fin = Math.min(m, Math.round(0.0005 * SR))
  for (let i = 0; i < fin; i += 1) {
    out.l[i] *= i / fin
    out.r[i] *= i / fin
  }
  return out
}

/** 目标：最大瞬时响度约 -16 LUFS（口播里的音效再按音量滑杆往下压） */
const TARGET_MS = Math.pow(10, (-16 + 0.691) / 10)
const CEILING = 0.891

/** 同一套前瞻限幅器（原地处理），给音效之外的整段混音用（MG 场景的声音总线） */
export function limitStereo(buf: Stereo, ceiling = CEILING): void {
  limit(buf, ceiling)
}

// ── 总装 ────────────────────────────────────────────────────────────────

export function renderPreset(preset: SfxPreset, options: SfxRenderOptions = {}): SfxRender {
  const seed = presetSeed(preset, options.seed)
  const variation = clamp(options.variation ?? 0, 0, 1)
  const master = new Rng(seed)
  const parts: Array<{ buf: Stereo; at: number; gain: number; pan: number }> = []
  let length = 64
  preset.layers.forEach((layer, index) => {
    const model = sfxModel(layer.model)
    if (!model) return
    const lrng = new Rng(mix32(seed + Math.imul(index + 1 + (layer.salt ?? 0) * 131, 0x9e3779b1)))
    const values = jitterParams(model, normalizeParams(model, layer.params), lrng.fork(99), variation)
    const buf = model.render(resolver(values), { rng: lrng.fork(1) })
    sanitize(buf)
    const at = Math.max(0, layer.at ?? 0) + (variation > 0 && index > 0 ? lrng.fork(5).bi() * 0.01 * variation : 0)
    const offset = Math.round(Math.max(0, at) * SR)
    const maxFrames = MAX_SECONDS * SR - offset
    const clipped = buf.l.length > maxFrames ? { l: buf.l.subarray(0, Math.max(1, maxFrames)), r: buf.r.subarray(0, Math.max(1, maxFrames)) } : buf
    parts.push({ buf: clipped, at: offset / SR, gain: dbToGain(layer.gain ?? 0), pan: clamp(layer.pan ?? 0, -1, 1) })
    length = Math.max(length, offset + clipped.l.length)
  })
  let mix = stereo(Math.min(length, MAX_SECONDS * SR))
  for (const part of parts) mixInto(mix, part.buf, Math.round(part.at * SR), part.gain, part.pan)
  const post = preset.post ?? {}
  mix = applyPost(mix, post, master.fork(3), variation)
  sanitize(mix)
  const ms = maxMomentary(mix)
  const peak0 = peakOf(mix)
  let gain = 1
  if (!post.raw && ms > 1e-10) {
    gain = Math.sqrt(TARGET_MS / ms)
    // 峰值只允许比天花板高出约 4dB，其余交给限幅器（打击类保留冲击力，但不会被压成方波）
    if (peak0 > 0) gain = Math.min(gain, (CEILING * 1.6) / peak0)
  } else if (peak0 > CEILING) gain = CEILING / peak0
  gain *= dbToGain(post.level ?? 0)
  if (gain !== 1) {
    for (let i = 0; i < mix.l.length; i += 1) {
      mix.l[i] *= gain
      mix.r[i] *= gain
    }
  }
  limit(mix, CEILING)
  mix = trim(mix)
  const volume = clamp(options.volume ?? 1, 0, 1)
  if (volume !== 1) {
    for (let i = 0; i < mix.l.length; i += 1) {
      mix.l[i] *= volume
      mix.r[i] *= volume
    }
  }
  return {
    l: mix.l,
    r: mix.r,
    sampleRate: SR,
    duration: mix.l.length / SR,
    peak: peakOf(mix),
    loudness: toLufs(ms)
  }
}

/** 16 位 PCM 立体声 WAV（ffprobe / ffmpeg 最没歧义的格式） */
export function encodeWav(l: Float32Array, r: Float32Array, sampleRate = SR, gain = 1): Uint8Array {
  const frames = l.length
  const dataBytes = frames * 4
  const bytes = new Uint8Array(44 + dataBytes)
  const view = new DataView(bytes.buffer)
  const ascii = (offset: number, text: string): void => {
    for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i))
  }
  ascii(0, 'RIFF')
  view.setUint32(4, 36 + dataBytes, true)
  ascii(8, 'WAVE')
  ascii(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 2, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 4, true)
  view.setUint16(32, 4, true)
  view.setUint16(34, 16, true)
  ascii(36, 'data')
  view.setUint32(40, dataBytes, true)
  let offset = 44
  for (let i = 0; i < frames; i += 1) {
    const a = clamp(l[i] * gain, -1, 1)
    const b = clamp(r[i] * gain, -1, 1)
    view.setInt16(offset, Math.round(a < 0 ? a * 0x8000 : a * 0x7fff), true)
    view.setInt16(offset + 2, Math.round(b < 0 ? b * 0x8000 : b * 0x7fff), true)
    offset += 4
  }
  return bytes
}

/** 预设内容的指纹（缓存键、落盘文件名都用它） */
export function presetFingerprint(preset: SfxPreset, options: SfxRenderOptions = {}): string {
  const text = JSON.stringify({ v: SFX_ENGINE_VERSION, l: preset.layers, p: preset.post ?? {}, s: presetSeed(preset, options.seed), x: options.variation ?? 0 })
  return hashString(text).toString(36)
}

