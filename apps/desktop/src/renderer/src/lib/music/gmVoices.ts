/**
 * 内置音色库的发声方法（全部自写，逐样本离线合成，不依赖 WebAudio / DOM / 第三方库）。
 *
 * 每个方法都是纯函数：同一个参数 + 同一个随机源 → 逐样本一致的一段单声道采样。
 * 结果交给 SoundFont 的采样 → 乐器 → 预设结构（gmBank.ts / builtinBank.ts），和导入的 sf2 / sf3 走同一条发声链。
 *
 * - struck  击弦（钢琴类）：非谐泛音 + 每个泛音几根弦微失谐（拍音）+ 两段衰减（先快后慢）+ 琴槌噪声
 * - modal   敲击模态（钟琴、马林巴、钢鼓、定音鼓、木鱼…）：一组阻尼正弦（模态频率比）+ 槌头接触 + 噪声
 * - pluck   拨弦（吉他、贝斯、竖琴、民族弹拨）：扩展 Karplus–Strong（分数延迟调准、拨弦位置、琴体共鸣、拾音器、失真）
 * - fm      调频（电钢琴、FM 钟、水晶）：几对 载波 / 调制，调制指数随时间回落
 * - sustain 持续类（风琴、弦乐、铜管、木管、合成器）：起音段（亮度渐变 + 起音噪声）接一段**严格周期**的循环段
 */
import type { Rng } from '../sfx/rng'

export const SR = 48000
const TAU = Math.PI * 2
const C4 = 261.6256

export const midiHz = (n: number): number => 440 * Math.pow(2, (n - 69) / 12)
const clamp = (x: number, lo: number, hi: number): number => (x < lo ? lo : x > hi ? hi : x)

// ── 公共 ────────────────────────────────────────────────────────────────

/** [频率比, 幅度, 衰减倍数] */
export type Mode = readonly [number, number, number]
/** [中心频率 Hz, 宽度（倍频程）, 增益 dB] */
export type Formant = readonly [number, number, number]
/** [频率 Hz, Q, 混入比例] */
export type Resonance = readonly [number, number, number]

/** 共振峰 / 琴体响应：1 + Σ 峰（对数频率上的高斯） */
export function formantGain(freq: number, formants: readonly Formant[] | undefined): number {
  if (!formants?.length) return 1
  let g = 1
  for (const [fc, width, db] of formants) {
    const x = Math.log2(freq / fc) / Math.max(0.05, width)
    g += (Math.pow(10, db / 20) - 1) * Math.exp(-0.5 * x * x)
  }
  return Math.max(0.02, g)
}

/** RBJ 带通（峰值 0dB），状态自带 */
class BandPass {
  private b0: number
  private b2: number
  private a1: number
  private a2: number
  private x1 = 0
  private x2 = 0
  private y1 = 0
  private y2 = 0

  constructor(freq: number, q: number, rate = SR) {
    const w = (TAU * clamp(freq, 10, rate * 0.45)) / rate
    const alpha = Math.sin(w) / (2 * Math.max(0.05, q))
    const a0 = 1 + alpha
    this.b0 = alpha / a0
    this.b2 = -alpha / a0
    this.a1 = (-2 * Math.cos(w)) / a0
    this.a2 = (1 - alpha) / a0
  }

  run(x: number): number {
    const y = this.b0 * x + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2
    this.x2 = this.x1
    this.x1 = x
    this.y2 = this.y1
    this.y1 = y
    return y
  }
}

/** 一阶低通 */
class OnePoleLP {
  private y = 0
  private readonly a: number

  constructor(freq: number, rate = SR) {
    this.a = Math.exp((-TAU * clamp(freq, 5, rate * 0.49)) / rate)
  }

  run(x: number): number {
    this.y = (1 - this.a) * x + this.a * this.y
    return this.y
  }
}

/** 一阶高通（去直流、去闷） */
class OnePoleHP {
  private x1 = 0
  private y1 = 0
  private readonly a: number

  constructor(freq: number, rate = SR) {
    this.a = Math.exp((-TAU * clamp(freq, 1, rate * 0.49)) / rate)
  }

  run(x: number): number {
    const y = this.a * (this.y1 + x - this.x1)
    this.x1 = x
    this.y1 = y
    return y
  }
}

const tanh = (x: number): number => {
  if (x > 4) return 1
  if (x < -4) return -1
  const e = Math.exp(2 * x)
  return (e - 1) / (e + 1)
}

/**
 * 把一个周期的波表限带到前 maxH 个谐波（DFT 取系数再合成回去，顺带去掉直流）。
 * 波表本身是周期的，饱和生出的高次谐波只会折叠成别的谐波；但音色升调播放时 WebAudio 只做线性插值、不做抗混叠，
 * 超过输出奈奎斯特的那部分会变成不和谐的杂音 —— 所以饱和之后要重新限带。
 */
function bandlimit(table: Float32Array, maxH: number): void {
  const P = table.length
  const H = Math.min(maxH, Math.floor((P - 1) / 2))
  const re = new Float64Array(H + 1)
  const im = new Float64Array(H + 1)
  for (let n = 1; n <= H; n += 1) {
    const w = (TAU * n) / P
    let a = 0
    let b = 0
    for (let j = 0; j < P; j += 1) {
      a += table[j] * Math.cos(w * j)
      b += table[j] * Math.sin(w * j)
    }
    re[n] = (2 * a) / P
    im[n] = (2 * b) / P
  }
  for (let j = 0; j < P; j += 1) {
    let y = 0
    for (let n = 1; n <= H; n += 1) {
      const w = (TAU * n * j) / P
      y += re[n] * Math.cos(w) + im[n] * Math.sin(w)
    }
    table[j] = y
  }
}

/** 末尾 share 这一段余弦淡出（一次性采样到头时不能硬切） */
function fadeTail(out: Float32Array, share: number): void {
  const n = out.length
  const fade = Math.max(1, Math.min(n - 1, Math.round(n * share)))
  for (let i = 0; i < fade; i += 1) out[n - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / fade)
}

/** 开头 sec 秒线性淡入（防咔哒） */
function fadeHead(out: Float32Array, sec: number, rate = SR): void {
  const n = Math.min(out.length, Math.max(1, Math.round(sec * rate)))
  for (let i = 0; i < n; i += 1) out[i] *= i / n
}

/** 按区间 RMS 对齐到目标电平，峰值封顶。返回用的增益 */
export function normalizeRms(out: Float32Array, from: number, to: number, target = 0.14, peakCap = 0.98): number {
  const a = clamp(Math.floor(from), 0, out.length)
  const b = clamp(Math.floor(to), a + 1, out.length)
  let sum = 0
  for (let i = a; i < b; i += 1) sum += out[i] * out[i]
  const rms = Math.sqrt(sum / Math.max(1, b - a))
  let peak = 0
  for (let i = 0; i < out.length; i += 1) peak = Math.max(peak, Math.abs(out[i]))
  if (rms < 1e-9 || peak < 1e-9) return 1
  const gain = Math.min(target / rms, peakCap / peak)
  for (let i = 0; i < out.length; i += 1) out[i] *= gain
  return gain
}

/** 一段噪声爆发：带通着色、指数衰减（槌头、拨片、起音噪声） */
function addBurst(out: Float32Array, rng: Rng, level: number, tone: number, q: number, decay: number, rate = SR, start = 0): void {
  if (level <= 0) return
  const bp = new BandPass(tone, q, rate)
  const n = Math.min(out.length - start, Math.round(decay * 7 * rate))
  const k = Math.exp(-1 / Math.max(1e-4, decay * rate))
  let env = 1
  for (let i = 0; i < n; i += 1) {
    out[start + i] += bp.run(rng.bi()) * env * level * 3
    env *= k
  }
}

/**
 * 加一个阻尼正弦（递推旋转，比每个样本调 sin 快一个数量级）。
 * 两段衰减：prompt 部分按 t60Fast 掉、其余按 t60Slow 掉；整体降到 floor 以下就停（高次泛音很快就不用算了）。
 */
function addDamped(out: Float32Array, freq: number, phase: number, amp: number, t60Slow: number, t60Fast: number, prompt: number, rate = SR, floor = 2e-6): void {
  if (amp <= floor || freq <= 0 || freq >= rate * 0.49) return
  const w = (TAU * freq) / rate
  const c = Math.cos(w)
  const s = Math.sin(w)
  let x = Math.cos(phase)
  let y = Math.sin(phase)
  const kf = Math.exp(-6.907755 / (Math.max(1e-3, t60Fast) * rate))
  const ks = Math.exp(-6.907755 / (Math.max(1e-3, t60Slow) * rate))
  let ef = amp * prompt
  let es = amp * (1 - prompt)
  const n = out.length
  for (let i = 0; i < n; i += 1) {
    out[i] += y * (ef + es)
    const nx = x * c - y * s
    y = x * s + y * c
    x = nx
    ef *= kf
    es *= ks
    if ((i & 1023) === 1023) {
      const g = 1.5 - 0.5 * (x * x + y * y)
      x *= g
      y *= g
      if (ef + es < floor) break
    }
  }
}

// ── 击弦（钢琴类） ──────────────────────────────────────────────────────

export type StruckVoice = {
  type: 'struck'
  /** 每个泛音几根弦（1–3）、弦间失谐（音分） */
  strings: number
  detune: number
  /** 弦的刚性（C4 处的非谐系数 B，往高音增大）：第 n 泛音 = n·f·√(1 + B·n²) */
  inharm: number
  /** 击弦位置（弦长比例）：这个位置上是波节的泛音被削弱 */
  strike: number
  /** 泛音随阶数的衰减斜率（越大越暗） */
  tilt: number
  /** 琴槌硬度 = 泛音低通截止（Hz）：[软层, 硬层] */
  hammer: readonly [number, number]
  /** C4 处的余音（秒，衰减 60dB 的时间），往低音变长、往高音变短 */
  t60: number
  /** 两段衰减：先快的那一段占多少、它的时长是整体的几倍 */
  prompt: number
  promptScale: number
  /** 击弦噪声 */
  noise: number
  /** 采样最长多少秒 */
  maxDur: number
}

const struckT60 = (v: StruckVoice, f: number): number => v.t60 * Math.pow(C4 / f, 0.6)

export function struckFrames(v: StruckVoice, root: number): number {
  // 0.8 × t60：慢衰减段落到约 -48dB 才到头（末尾 20% 的淡出从约 -38dB 开始，混在曲子里听不出「被抹掉」）；
  // 两小节的长音（70 BPM 约 7 秒）在中低音区都放得完
  return Math.round(clamp(struckT60(v, midiHz(root)) * 0.8, 1.2, v.maxDur) * SR)
}

export function renderStruck(v: StruckVoice, root: number, layer: number, rng: Rng): Float32Array {
  const f = midiHz(root)
  const out = new Float32Array(struckFrames(v, root))
  const B = clamp(v.inharm * (f / C4), 1e-5, 0.005)
  const t60 = struckT60(v, f)
  const cutoff = v.hammer[layer ? 1 : 0] * Math.pow(f / C4, 0.3)
  const strings = Math.max(1, Math.min(3, Math.round(v.strings)))
  const maxN = Math.min(80, Math.floor(17500 / f))
  const norm = Math.sqrt(1 + B)
  let first = 0
  for (let n = 1; n <= maxN; n += 1) {
    // 基频校到正音（调律师调的是基频），往上的泛音按弦的刚性逐渐偏高
    const fn = (n * f * Math.sqrt(1 + B * n * n)) / norm
    if (fn > 17500) break
    const shape = Math.abs(Math.sin(Math.PI * n * v.strike)) * 0.85 + 0.15
    const amp = (shape / Math.pow(n, v.tilt)) / (1 + Math.pow(fn / cutoff, 2))
    if (n === 1) first = amp
    // 比最响的泛音低 70dB 以上的听不见，不算
    if (amp < first * 3e-4) continue
    // 频率越高衰减越快（弦的内阻 + 空气阻尼）
    const tn = t60 / (1 + Math.pow(fn / 2600, 1.3) + 0.03 * (n - 1))
    // 高次泛音的拍音听不出来：只有前 16 个泛音按多根弦算
    const count = n <= 16 ? strings : 1
    for (let s = 0; s < count; s += 1) {
      const spread = count > 1 ? (s / (count - 1) - 0.5) * 2 : 0
      const cents = spread * v.detune * (0.7 + 0.6 * rng.next())
      const fr = fn * Math.pow(2, cents / 1200)
      addDamped(out, fr, rng.next() * TAU, amp / count, tn, tn * v.promptScale, v.prompt, SR, first * 1e-5)
    }
  }
  // 琴槌：一小段带通噪声 + 一个低频的「咚」
  addBurst(out, rng, v.noise * (layer ? 1 : 0.5), Math.min(9000, 1800 + f * 2), 0.8, 0.004)
  fadeHead(out, 0.0012)
  fadeTail(out, 0.2)
  normalizeRms(out, 0, Math.min(out.length, 0.3 * SR))
  return out
}

// ── 敲击模态 ────────────────────────────────────────────────────────────

export type ModalVoice = {
  type: 'modal'
  modes: readonly Mode[]
  /** C4 处基频模态的余音（秒） */
  t60: number
  /** 余音随音高的变化：t60 × (C4 / f)^keyTrack */
  keyTrack: number
  /** 槌头硬度 0..1（软层, 硬层）：越软高次模态越弱 */
  hardness: readonly [number, number]
  /** 槌头接触时长（秒）：越长起音越圆 */
  attack: number
  noise: number
  noiseTone: number
  noiseDecay?: number
  /** 膜类（鼓）：起音时音高偏高多少（比例），在 dropTime 内落回 */
  drop?: number
  dropTime?: number
  /** 回声：[间隔秒, 反馈] */
  echo?: readonly [number, number]
  maxDur: number
}

const modalT60 = (v: ModalVoice, f: number): number => v.t60 * Math.pow(C4 / f, v.keyTrack)

export function modalFrames(v: ModalVoice, root: number): number {
  const echoTail = v.echo ? v.echo[0] * Math.ceil(Math.log(0.01) / Math.log(Math.max(0.05, v.echo[1]))) : 0
  return Math.round(clamp(modalT60(v, midiHz(root)) * 0.9 + echoTail, 0.25, v.maxDur) * SR)
}

export function renderModal(v: ModalVoice, root: number, layer: number, rng: Rng): Float32Array {
  const f = midiHz(root)
  const out = new Float32Array(modalFrames(v, root))
  const t60 = modalT60(v, f)
  const hard = clamp(v.hardness[layer ? 1 : 0], 0, 1)
  for (const [ratio, amp, scale] of v.modes) {
    const fr = f * ratio
    if (fr > 19000) continue
    const a = amp * Math.pow(ratio, -(1 - hard) * 1.6)
    const tm = (t60 * scale) / (1 + fr / 9000)
    if (v.drop && v.dropTime) {
      // 音高下滑：逐样本相位累加
      const k = Math.exp(-6.907755 / (Math.max(1e-3, tm) * SR))
      const kd = Math.exp(-1 / (v.dropTime * SR))
      let env = a
      let d = v.drop
      let ph = 0
      for (let i = 0; i < out.length; i += 1) {
        ph += (fr * (1 + d)) / SR
        if (ph > 1) ph -= 1
        out[i] += Math.sin(ph * TAU) * env
        env *= k
        d *= kd
        if (env < 2e-6) break
      }
    } else addDamped(out, fr * Math.pow(2, (rng.bi() * 0.3) / 1200), 0, a, tm, tm, 0)
  }
  // 槌头接触：升余弦起音
  const att = Math.max(1, Math.round(Math.max(0.0003, v.attack) * SR))
  for (let i = 0; i < att && i < out.length; i += 1) out[i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / att)
  addBurst(out, rng, v.noise * (0.6 + 0.4 * hard), v.noiseTone, 0.9, v.noiseDecay ?? 0.006)
  if (v.echo) {
    const D = Math.max(1, Math.round(v.echo[0] * SR))
    for (let i = D; i < out.length; i += 1) out[i] += out[i - D] * v.echo[1]
  }
  fadeTail(out, 0.15)
  normalizeRms(out, 0, Math.min(out.length, 0.3 * SR))
  return out
}

// ── 拨弦（扩展 Karplus–Strong） ─────────────────────────────────────────

export type PluckVoice = {
  type: 'pluck'
  /** C4 处的余音（秒） */
  t60: number
  keyTrack: number
  /** 环路亮度 0..1（软层, 硬层）：越亮高次泛音衰减越慢 */
  bright: readonly [number, number]
  /** 拨弦位置（弦长比例）：越靠近琴马越亮越薄 */
  pick: number
  /** 激励的低通截止（Hz）：指肚软、拨片硬 */
  excite: readonly [number, number]
  /** 琴体共鸣 */
  body?: readonly Resonance[]
  /** 电吉他拾音器位置（弦长比例），不写 = 原声 */
  pickup?: number
  /** 失真量（过载 / 失真吉他）与箱体低通 */
  drive?: number
  cab?: number
  /** 西塔尔 / 三味线式的「嗡」 */
  buzz?: number
  /** 指头 / 击弦的低频「嘭」、拨片 / 击弦的高频「嗒」 */
  thump?: number
  click?: number
  maxDur: number
}

const pluckT60 = (v: PluckVoice, f: number): number => v.t60 * Math.pow(C4 / f, v.keyTrack)

export function pluckFrames(v: PluckVoice, root: number): number {
  return Math.round(clamp(pluckT60(v, midiHz(root)) * 0.6, 0.35, v.maxDur) * SR)
}

export function renderPluck(v: PluckVoice, root: number, layer: number, rng: Rng): Float32Array {
  const f = midiHz(root)
  const frames = pluckFrames(v, root)
  const out = new Float32Array(frames)
  const t60 = pluckT60(v, f)
  const period = SR / f
  const bright = clamp(v.bright[layer ? 1 : 0], 0, 1)
  // 环路低通：一零点 (1-ρ) + ρ z⁻¹，低频相位延迟约 ρ 个样本
  const rho = 0.5 * (1 - bright)
  let N = Math.floor(period - rho - 0.1)
  if (N < 2) N = 2
  // 剩下的分数延迟交给一阶全通（调准音高）
  const frac = clamp(period - N - rho, 0.05, 1.5)
  const C = (1 - frac) / (1 + frac)
  const g = Math.pow(10, -3 / (t60 * f))
  // 激励：着色噪声 → 拨弦位置梳状（这个位置上的波节泛音被抵消）→ 去直流
  const buf = new Float32Array(N)
  const lp = new OnePoleLP(v.excite[layer ? 1 : 0])
  const ex = new Float32Array(N)
  for (let i = 0; i < N; i += 1) ex[i] = lp.run(rng.bi())
  // 延迟线里存的是弦上一整个周期（首尾相接），梳状也按环形取
  const d = Math.max(1, Math.round(v.pick * N))
  let mean = 0
  for (let i = 0; i < N; i += 1) {
    buf[i] = ex[i] - ex[(i - d + N) % N]
    mean += buf[i]
  }
  mean /= N
  for (let i = 0; i < N; i += 1) buf[i] -= mean
  let idx = 0
  let prev = 0
  let apX = 0
  let apY = 0
  for (let i = 0; i < frames; i += 1) {
    const x = buf[idx]
    const l = (1 - rho) * x + rho * prev
    prev = x
    const ap = C * l + apX - C * apY
    apX = l
    apY = ap
    buf[idx] = g * ap
    idx = idx + 1 === N ? 0 : idx + 1
    out[i] = x
  }
  // 拾音器：同一根弦上两个点的差（电吉他那种「鼻音」）
  if (v.pickup) {
    const D = Math.max(1, Math.round(v.pickup * period))
    for (let i = frames - 1; i >= D; i -= 1) out[i] -= out[i - D]
  }
  // 琴体共鸣
  if (v.body?.length) {
    const filters = v.body.map(([fc, q, mix]) => ({ bp: new BandPass(fc, q), mix }))
    for (let i = 0; i < frames; i += 1) {
      let add = 0
      for (const r of filters) add += r.bp.run(out[i]) * r.mix
      out[i] += add * 2
    }
  }
  if (v.buzz) {
    const hp = new OnePoleHP(1200)
    let env = 0
    for (let i = 0; i < frames; i += 1) {
      env = Math.max(Math.abs(out[i]), env * 0.9995)
      out[i] += hp.run(Math.abs(out[i]) - env * 0.5) * v.buzz
    }
  }
  if (v.drive) {
    let peak = 0
    for (let i = 0; i < frames; i += 1) peak = Math.max(peak, Math.abs(out[i]))
    const pre = peak > 0 ? 1 / peak : 1
    const norm = tanh(v.drive)
    const cab1 = new OnePoleLP(v.cab ?? 4500)
    const cab2 = new OnePoleLP(v.cab ?? 4500)
    const hp = new OnePoleHP(90)
    for (let i = 0; i < frames; i += 1) out[i] = hp.run(cab2.run(cab1.run(tanh(out[i] * pre * v.drive) / norm)))
  }
  if (v.thump) {
    const k = Math.exp(-1 / (0.018 * SR))
    let env = v.thump
    const ft = Math.min(f, 140)
    for (let i = 0; i < Math.min(frames, 0.12 * SR); i += 1) {
      out[i] += Math.sin((TAU * ft * i) / SR) * env
      env *= k
    }
  }
  if (v.click) addBurst(out, rng, v.click, 5000, 0.7, 0.0015)
  const dc = new OnePoleHP(20)
  for (let i = 0; i < frames; i += 1) out[i] = dc.run(out[i])
  fadeHead(out, 0.0006)
  fadeTail(out, 0.18)
  normalizeRms(out, 0, Math.min(frames, 0.3 * SR))
  return out
}

// ── 调频 ────────────────────────────────────────────────────────────────

export type FmPair = {
  /** 载波 / 调制频率比 */
  c: number
  m: number
  /** 起始调制指数（软层, 硬层），在 indexDecay 秒内落到 15% */
  index: readonly [number, number]
  indexDecay: number
  level: number
  /** 这一对在 C4 处的余音（秒） */
  t60: number
}

export type FmVoice = {
  type: 'fm'
  pairs: readonly FmPair[]
  keyTrack: number
  attack: number
  maxDur: number
}

export function fmFrames(v: FmVoice, root: number): number {
  const f = midiHz(root)
  const longest = v.pairs.reduce((m, p) => Math.max(m, p.t60), 0) * Math.pow(C4 / f, v.keyTrack)
  return Math.round(clamp(longest * 0.7, 0.4, v.maxDur) * SR)
}

export function renderFm(v: FmVoice, root: number, layer: number, rng: Rng): Float32Array {
  const f = midiHz(root)
  const frames = fmFrames(v, root)
  const out = new Float32Array(frames)
  const kt = Math.pow(C4 / f, v.keyTrack)
  for (const p of v.pairs) {
    const fc = f * p.c
    const fm = f * p.m
    if (fc > 18000) continue
    // 边带别超出奈奎斯特：高音区自动压低调制指数，让最高的主要边带 fc + (I + 1)·fm 留在 20kHz 以内；
    // 调制频率本身越过奈奎斯特的（电钢琴 m = 14 的那一对在高音区）只留载波 —— 相位累加会把它折回成和基频无关的频率
    const iMax = fm >= SR * 0.45 ? 0 : Math.max(0, (20000 - fc) / fm - 1)
    const i0 = Math.min(p.index[layer ? 1 : 0], 14000 / Math.max(1, fm), iMax)
    const ka = Math.exp(-6.907755 / (Math.max(0.01, p.t60 * kt) * SR))
    const ki = Math.exp(-1 / (Math.max(0.001, p.indexDecay) * SR))
    let env = p.level
    let idx = 1
    let pc = rng.next()
    let pm = 0
    for (let i = 0; i < frames; i += 1) {
      pc += fc / SR
      pm += fm / SR
      if (pc > 1) pc -= 1
      if (pm > 1) pm -= 1
      out[i] += Math.sin(TAU * pc + i0 * (0.15 + 0.85 * idx) * Math.sin(TAU * pm)) * env
      env *= ka
      idx *= ki
      if (env < 2e-6) break
    }
  }
  const att = Math.max(1, Math.round(Math.max(0.0005, v.attack) * SR))
  for (let i = 0; i < att && i < frames; i += 1) out[i] *= i / att
  fadeTail(out, 0.15)
  normalizeRms(out, 0, Math.min(frames, 0.3 * SR))
  return out
}

// ── 持续类：起音段 + 严格周期的循环段 ─────────────────────────────────

export type SustainVoice = {
  type: 'sustain'
  /**
   * 谐波幅度。k 是相对音符基频的倍数（1 = 基频）；base = 2 时还有 0.5（低八度）、1.5（五度）这类分数谐波，
   * 用来做风琴的 16′ / 5⅓′ 拉杆、五度主音、贝斯 + 主音。
   */
  spectrum: (k: number) => number
  base?: 1 | 2
  formants?: readonly Formant[]
  /** 起音段时长（秒）：这段里亮度从暗渐变到稳态，起音噪声在这段里衰减完 */
  attack: number
  /** 起音时多暗：谐波幅度额外乘 k^(-darkTilt)，到起音段结束时变成 0 */
  darkTilt?: number
  /** 起音噪声（弓噪、吐音、气声、风琴的键噪） */
  onsetNoise?: number
  onsetTone?: number
  onsetDecay?: number
  /** 循环段里的持续噪声（气息、弓毛），和循环一起无缝重复 */
  loopNoise?: number
  noiseTone?: number
  noiseQ?: number
  /** 波形饱和（摇滚风琴、电吉他主音） */
  drive?: number
  /** 最多多少个谐波（低音区不然会有上千个） */
  maxH?: number
  /** 带噪声时循环段多长（秒） */
  loopSec?: number
}

export type SustainLayout = { rate: number; period: number; attackFrames: number; loopFrames: number; pitchCorrection: number }

/**
 * 采样布局（不合成就能算出来：音色库的采样头要先建好）。
 * 采样率取「一个周期的样本数 × 周期频率」，循环正好是整数个周期 —— 音高精确、循环无缝；
 * 采样率取整带来的一点点音高误差记进 pitchCorrection（小数音分）。
 */
export function sustainLayout(v: SustainVoice, root: number): SustainLayout {
  const fb = midiHz(root) / (v.base ?? 1)
  const period = Math.max(32, Math.round(SR / fb))
  const rate = Math.round(period * fb)
  const pitchCorrection = 1200 * Math.log2((period * fb) / rate)
  const attackFrames = Math.max(1, Math.ceil(v.attack * fb)) * period
  const loopFrames = (v.loopNoise ?? 0) > 0 ? Math.max(1, Math.round((v.loopSec ?? 0.35) * fb)) * period : period
  return { rate, period, attackFrames, loopFrames, pitchCorrection }
}

export function renderSustain(v: SustainVoice, root: number, rng: Rng): Float32Array {
  const lay = sustainLayout(v, root)
  const { period: P, attackFrames: A, loopFrames: L, rate } = lay
  const base = v.base ?? 1
  const fb = midiHz(root) / base
  // 这个区域最多会被升高半个八度播放：谐波限在那时还在 16kHz 以内
  const maxH = Math.max(1, Math.min(v.maxH ?? 240, Math.floor((P - 1) / 2), Math.floor(16000 / (fb * Math.SQRT2))))
  const amps = new Float64Array(maxH + 1)
  const phases = new Float64Array(maxH + 1)
  for (let n = 1; n <= maxH; n += 1) {
    const k = n / base
    amps[n] = Math.max(0, v.spectrum(k)) * formantGain(k * fb * base, v.formants)
    phases[n] = rng.next() * TAU
  }
  // 起音到稳态之间的几张波表（同一组相位，只有谐波幅度不同 → 渐变平滑）；不变暗就只算一张
  const dark = v.darkTilt ?? 0
  const TABLES = dark ? 5 : 2
  const tables: Float32Array[] = []
  for (let t = 0; t < TABLES; t += 1) {
    if (!dark && t > 0) {
      tables.push(tables[0])
      continue
    }
    const u = t / (TABLES - 1)
    const table = new Float32Array(P)
    for (let n = 1; n <= maxH; n += 1) {
      const a = amps[n] * (dark ? Math.pow(n / base, -dark * (1 - u)) : 1)
      if (a < 1e-7) continue
      const w = (TAU * n) / P
      const ph = phases[n]
      for (let j = 0; j < P; j += 1) table[j] += a * Math.sin(w * j + ph)
    }
    tables.push(table)
  }
  // 统一电平（按稳态那张），再做饱和；饱和会生出新的高次谐波，重新限带（不然高音区升调播放时会混叠）
  let peak = 0
  for (const x of tables[TABLES - 1]) peak = Math.max(peak, Math.abs(x))
  const scale = peak > 0 ? 0.5 / peak : 1
  const done = new Set<Float32Array>()
  for (const table of tables) {
    if (done.has(table)) continue
    done.add(table)
    for (let j = 0; j < P; j += 1) {
      const x = table[j] * scale
      table[j] = v.drive ? (tanh(x * 2 * v.drive) / tanh(v.drive)) * 0.5 : x
    }
    if (v.drive) bandlimit(table, maxH)
  }
  const steady = tables[TABLES - 1]
  let rms = 0
  for (const x of steady) rms += x * x
  rms = Math.sqrt(rms / P)
  const out = new Float32Array(A + L)
  for (let i = 0; i < A; i += 1) {
    const pos = (i / A) * (TABLES - 1)
    const t = Math.min(TABLES - 2, Math.floor(pos))
    const w = pos - t
    const j = i % P
    out[i] = tables[t][j] * (1 - w) + tables[t + 1][j] * w
  }
  for (let i = A; i < A + L; i += 1) out[i] = steady[i % P]
  // 循环段里的噪声：先生成 2L 长的着色噪声，末尾和循环段开头之前的那段交叉淡化 → 首尾无缝
  if (v.loopNoise) {
    const bp = new BandPass(v.noiseTone ?? 2500, v.noiseQ ?? 0.7, rate)
    const raw = new Float32Array(2 * L)
    for (let i = 0; i < 2 * L; i += 1) raw[i] = bp.run(rng.bi())
    let nr = 0
    for (let i = L; i < 2 * L; i += 1) nr += raw[i] * raw[i]
    nr = Math.sqrt(nr / L) || 1
    const level = (v.loopNoise * rms) / nr
    const X = Math.floor(L / 2)
    const loop = new Float32Array(L)
    for (let i = 0; i < L; i += 1) {
      const a = raw[L + i]
      if (i < L - X) loop[i] = a
      else {
        const u = (i - (L - X)) / X
        loop[i] = a * Math.sqrt(1 - u) + raw[i] * Math.sqrt(u)
      }
    }
    for (let i = 0; i < A + L; i += 1) {
      const j = (((i - A) % L) + L) % L
      const ramp = i < A ? i / A : 1
      out[i] += loop[j] * level * ramp
    }
  }
  // 起音噪声：乘 (1-u)² 保证在循环段开始前正好归零
  if (v.onsetNoise) {
    const bp = new BandPass(v.onsetTone ?? 2500, 0.8, rate)
    const k = Math.exp(-1 / (Math.max(0.002, v.onsetDecay ?? 0.03) * rate))
    let env = v.onsetNoise * rms * 4
    for (let i = 0; i < A; i += 1) {
      const u = i / A
      out[i] += bp.run(rng.bi()) * env * (1 - u) * (1 - u)
      env *= k
    }
  }
  // 开头 2ms 淡入（循环段不受影响）
  const head = Math.min(A, Math.round(0.002 * rate))
  for (let i = 0; i < head; i += 1) out[i] *= i / head
  normalizeRms(out, A, A + L)
  return out
}

// ── 常用谱型 ────────────────────────────────────────────────────────────

export const isInt = (k: number): boolean => Math.abs(k - Math.round(k)) < 1e-9
export const saw = (k: number): number => (isInt(k) ? 1 / k : 0)
export const square = (k: number): number => (isInt(k) && Math.round(k) % 2 === 1 ? 1 / k : 0)
export const triangle = (k: number): number => (isInt(k) && Math.round(k) % 2 === 1 ? 1 / (k * k) : 0)
export const pulse = (duty: number) => (k: number): number => (isInt(k) ? Math.abs(Math.sin(Math.PI * k * duty)) / k : 0)
export const tilt = (slope: number) => (k: number): number => (isInt(k) ? Math.pow(k, -slope) : 0)
export const table = (values: readonly number[]) => (k: number): number => (isInt(k) ? values[Math.round(k) - 1] ?? 0 : 0)

/**
 * 风琴拉杆（16′ 5⅓′ 8′ 4′ 2⅔′ 2′ 1⅗′ 1⅓′ 1′），每档 0–8，每少一档低 3dB。需要 base = 2。
 * 例：「888000000」爵士，「688600000」流行，「888888888」全开。
 */
export function drawbars(setting: string) {
  const feet = [0.5, 1.5, 1, 2, 3, 4, 5, 6, 8]
  const levels = setting.split('').map((c) => Number(c) || 0)
  return (k: number): number => {
    let a = 0
    feet.forEach((kk, i) => {
      if (Math.abs(k - kk) < 1e-9 && levels[i]) a += Math.pow(10, (-3 * (8 - levels[i])) / 20)
    })
    return a
  }
}

/** 元音共振峰（合唱 / 人声）：[F1, F2, F3, F4] */
export const VOWELS: Record<'a' | 'o' | 'u' | 'e' | 'i', readonly Formant[]> = {
  a: [[730, 0.22, 16], [1090, 0.22, 12], [2440, 0.25, 9], [3400, 0.3, 5]],
  o: [[500, 0.22, 15], [850, 0.22, 12], [2500, 0.25, 7], [3300, 0.3, 4]],
  u: [[325, 0.22, 15], [700, 0.22, 9], [2530, 0.28, 5], [3400, 0.3, 3]],
  e: [[530, 0.22, 14], [1840, 0.22, 12], [2480, 0.25, 9], [3500, 0.3, 5]],
  i: [[280, 0.22, 13], [2250, 0.22, 13], [2900, 0.25, 10], [3500, 0.3, 5]]
}
