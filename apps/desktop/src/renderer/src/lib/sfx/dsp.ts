/**
 * 音效引擎的 DSP 零件。全部自写、逐样本、离线计算，不经过 WebAudio 节点图。
 *
 * 这样做的原因：
 * - 确定性：同一组参数 + 同一个 seed，任何机器上都是同一段波形（试听 = 落轨 = 导出）；
 * - 可控：包络、滤波、共振、延迟线想怎么调制就怎么调制，不受 AudioParam 自动化的限制；
 * - 零依赖：不借任何第三方音频库。
 *
 * 约定：采样率固定 48k；信号幅度 ±1；各零件只保存自己的状态，不分配内存（热循环里零 GC）。
 */
import type { Rng } from './rng'

export const SR = 48000
export const TAU = Math.PI * 2
export const INV_SR = 1 / SR

export type Stereo = { l: Float32Array; r: Float32Array }

export function stereo(frames: number): Stereo {
  const n = Math.max(1, Math.floor(frames))
  return { l: new Float32Array(n), r: new Float32Array(n) }
}

export function framesOf(seconds: number): number {
  return Math.max(1, Math.round(seconds * SR))
}

export const clamp = (x: number, lo: number, hi: number): number => (x < lo ? lo : x > hi ? hi : x)
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
export const dbToGain = (db: number): number => Math.pow(10, db / 20)
export const gainToDb = (gain: number): number => 20 * Math.log10(Math.max(1e-9, gain))
export const midiToHz = (note: number): number => 440 * Math.pow(2, (note - 69) / 12)
export const semis = (st: number): number => Math.pow(2, st / 12)

/** 0..1 → 0..1 的平滑过渡 */
export function smooth01(x: number): number {
  const t = clamp(x, 0, 1)
  return t * t * (3 - 2 * t)
}

/** 指数插值（频率、时间这类按比例变化的量） */
export function expLerp(a: number, b: number, t: number): number {
  const lo = Math.max(1e-6, a)
  const hi = Math.max(1e-6, b)
  return lo * Math.pow(hi / lo, clamp(t, 0, 1))
}

/** 按「多少秒衰减 60dB」给出每个样本的乘数 */
export function decayCoef(t60: number): number {
  return Math.exp(-6.907755 / (Math.max(1e-4, t60) * SR))
}

/** exp(-t / tau) 形状的衰减值（t60 秒掉 60dB） */
export function expDecay(t: number, t60: number): number {
  return Math.exp((-6.907755 * Math.max(0, t)) / Math.max(1e-4, t60))
}

/**
 * 打击包络：attack 秒线性（其实是 sin 半周，起得更自然）上冲到 1，然后按 t60 指数衰减。
 * attack 最短 0.5ms：再短就是一个阶跃，会咔哒一声。
 */
export function envPerc(t: number, attack: number, t60: number): number {
  if (t < 0) return 0
  const a = Math.max(0.0005, attack)
  if (t < a) return Math.sin((t / a) * Math.PI * 0.5)
  return expDecay(t - a, t60)
}

/**
 * ADSR（指数衰减 / 释放），gate 秒后进入释放。
 * 所有段都连续：释放从「松开那一刻的实际电平」开始，不会跳变。
 */
export function envAdsr(t: number, a: number, d: number, s: number, r: number, gate: number): number {
  const level = (x: number): number => {
    if (x < 0) return 0
    if (x < a) return x / Math.max(1e-4, a)
    return s + (1 - s) * expDecay(x - a, Math.max(1e-4, d))
  }
  if (t <= gate) return level(t)
  return level(gate) * expDecay(t - gate, Math.max(1e-4, r))
}

/**
 * 折线包络：[[秒, 值], …]，段内按 curve 插值。
 * curve 'exp' 在两端都 > 0 时按指数走（音量、频率），否则退回线性。
 * 用游标记住上次的段，时间单调增长时是 O(1)。
 */
export class Breakpoints {
  private cursor = 0

  constructor(
    private readonly points: ReadonlyArray<readonly [number, number]>,
    private readonly curve: 'lin' | 'exp' | 'smooth' = 'lin'
  ) {}

  at(t: number): number {
    const pts = this.points
    if (!pts.length) return 0
    if (t <= pts[0][0]) return pts[0][1]
    const last = pts[pts.length - 1]
    if (t >= last[0]) return last[1]
    if (this.cursor >= pts.length - 1 || pts[this.cursor][0] > t) this.cursor = 0
    while (this.cursor < pts.length - 2 && pts[this.cursor + 1][0] <= t) this.cursor += 1
    const [t0, v0] = pts[this.cursor]
    const [t1, v1] = pts[this.cursor + 1]
    const u = t1 > t0 ? (t - t0) / (t1 - t0) : 1
    if (this.curve === 'exp' && v0 > 0 && v1 > 0) return v0 * Math.pow(v1 / v0, u)
    if (this.curve === 'smooth') return v0 + (v1 - v0) * smooth01(u)
    return v0 + (v1 - v0) * u
  }
}

// ── 振荡器 ──────────────────────────────────────────────────────────────

function polyBlep(t: number, dt: number): number {
  if (t < dt) {
    const x = t / dt
    return x + x - x * x - 1
  }
  if (t > 1 - dt) {
    const x = (t - 1) / dt
    return x * x + x + x + 1
  }
  return 0
}

export type Wave = 'sine' | 'tri' | 'saw' | 'square' | 'pulse'

/**
 * 带限振荡器。锯齿 / 方波 / 脉冲用 PolyBLEP 去掉阶跃处的混叠 ——
 * 旧引擎直接用原生方波，高音区的「刺啦」金属杂音就是混叠。
 */
export class Osc {
  phase: number

  constructor(
    public wave: Wave = 'sine',
    phase = 0,
    public width = 0.5
  ) {
    this.phase = phase - Math.floor(phase)
  }

  next(freq: number): number {
    const dt = clamp(freq * INV_SR, 0, 0.49)
    const p = this.phase
    let out: number
    switch (this.wave) {
      case 'sine':
        out = Math.sin(p * TAU)
        break
      case 'tri':
        out = p < 0.5 ? 4 * p - 1 : 3 - 4 * p
        break
      case 'saw':
        out = 2 * p - 1 - polyBlep(p, dt)
        break
      case 'square':
      case 'pulse': {
        const w = this.wave === 'square' ? 0.5 : clamp(this.width, 0.02, 0.98)
        out = p < w ? 1 : -1
        out += polyBlep(p, dt)
        let q = p - w
        if (q < 0) q += 1
        out -= polyBlep(q, dt)
        break
      }
    }
    this.phase = p + dt
    if (this.phase >= 1) this.phase -= 1
    return out
  }
}

/** 纯正弦（相位累加），给大量分音用，比 Osc 少一次 switch */
export class Sine {
  constructor(public phase = 0) {}

  next(freq: number): number {
    const out = Math.sin(this.phase * TAU)
    this.phase += freq * INV_SR
    if (this.phase >= 1) this.phase -= Math.floor(this.phase)
    return out
  }
}

// ── 噪声 ────────────────────────────────────────────────────────────────

/** 白 / 粉 / 棕噪声，各自带状态，吃同一个随机源 */
export class Noise {
  private b0 = 0
  private b1 = 0
  private b2 = 0
  private b3 = 0
  private b4 = 0
  private b5 = 0
  private b6 = 0
  private brownState = 0

  constructor(private readonly rng: Rng) {}

  white(): number {
    return this.rng.bi()
  }

  /** Paul Kellet 的精修版粉噪声（-3dB/oct） */
  pink(): number {
    const w = this.rng.bi()
    this.b0 = 0.99886 * this.b0 + w * 0.0555179
    this.b1 = 0.99332 * this.b1 + w * 0.0750759
    this.b2 = 0.969 * this.b2 + w * 0.153852
    this.b3 = 0.8665 * this.b3 + w * 0.3104856
    this.b4 = 0.55 * this.b4 + w * 0.5329522
    this.b5 = -0.7616 * this.b5 - w * 0.016898
    const out = this.b0 + this.b1 + this.b2 + this.b3 + this.b4 + this.b5 + this.b6 + w * 0.5362
    this.b6 = w * 0.115926
    return out * 0.11
  }

  /** 棕噪声（-6dB/oct，漏积分，不会漂移） */
  brown(): number {
    this.brownState = (this.brownState + this.rng.bi() * 0.02) * 0.998
    return this.brownState * 3.2
  }
}

/**
 * 随机脉冲流（泊松过程）：每秒平均 rate 个脉冲，幅度按幂律分布（大多轻、偶尔很响）。
 * 电火花、篝火噼啪、雨点、沙砾都靠它 —— 真实世界的「噼啪」声从来不是等间隔的。
 */
export class Impulses {
  constructor(
    private readonly rng: Rng,
    public power = 2
  ) {}

  next(rate: number): number {
    if (rate <= 0) return 0
    if (this.rng.next() >= rate * INV_SR) return 0
    const amp = Math.pow(this.rng.next(), this.power)
    return this.rng.next() < 0.5 ? -amp : amp
  }
}

/** 平滑随机游走（0..1），给风、火焰、人群这种「慢慢起伏」的调制用 */
export class Drift {
  private value: number
  private target: number
  private coef: number

  constructor(
    private readonly rng: Rng,
    rateHz: number,
    start = 0.5
  ) {
    this.value = start
    this.target = rng.next()
    this.coef = 1 - Math.exp((-TAU * rateHz) / SR)
  }

  setRate(rateHz: number): void {
    this.coef = 1 - Math.exp((-TAU * rateHz) / SR)
  }

  next(): number {
    this.value += (this.target - this.value) * this.coef
    if (Math.abs(this.target - this.value) < 0.02) this.target = this.rng.next()
    return this.value
  }
}

// ── 滤波器 ──────────────────────────────────────────────────────────────

/**
 * 状态变量滤波器（TPT / 零延迟反馈结构）。
 * 截止频率逐样本扫动也稳定、不会炸 —— 扫频是音效里最常见的动作（whoosh、激光、魔法）。
 * 一次 process 同时得到 lp / bp / hp。
 */
export class Svf {
  lp = 0
  bp = 0
  hp = 0
  private ic1 = 0
  private ic2 = 0
  private a1 = 0
  private a2 = 0
  private a3 = 0
  private k = 1
  private lastFc = -1
  private lastQ = -1

  constructor(cutoff = 1000, q = 0.707) {
    this.set(cutoff, q)
  }

  set(cutoff: number, q: number): void {
    const fc = clamp(cutoff, 10, SR * 0.49)
    if (fc === this.lastFc && q === this.lastQ) return
    this.lastFc = fc
    this.lastQ = q
    const g = Math.tan((Math.PI * fc) / SR)
    this.k = 1 / Math.max(0.05, q)
    this.a1 = 1 / (1 + g * (g + this.k))
    this.a2 = g * this.a1
    this.a3 = g * this.a2
  }

  process(x: number): void {
    const v3 = x - this.ic2
    const v1 = this.a1 * this.ic1 + this.a2 * v3
    const v2 = this.ic2 + this.a2 * this.ic1 + this.a3 * v3
    this.ic1 = 2 * v1 - this.ic1
    this.ic2 = 2 * v2 - this.ic2
    this.lp = v2
    this.bp = v1
    this.hp = x - this.k * v1 - v2
  }

  lowpass(x: number): number {
    this.process(x)
    return this.lp
  }

  highpass(x: number): number {
    this.process(x)
    return this.hp
  }

  /** 带通，峰值增益归一到 1 */
  bandpass(x: number): number {
    this.process(x)
    return this.bp * this.k
  }

  reset(): void {
    this.ic1 = 0
    this.ic2 = 0
  }
}

/** 一阶低通 / 高通（便宜，给整形、平滑、去闷用） */
export class OnePole {
  private y = 0
  private a = 0

  constructor(cutoff = 1000) {
    this.set(cutoff)
  }

  set(cutoff: number): void {
    this.a = Math.exp((-TAU * clamp(cutoff, 1, SR * 0.49)) / SR)
  }

  lowpass(x: number): number {
    this.y = x + (this.y - x) * this.a
    return this.y
  }

  highpass(x: number): number {
    this.y = x + (this.y - x) * this.a
    return x - this.y
  }
}

export type BiquadType = 'lowpass' | 'highpass' | 'bandpass' | 'peak' | 'lowshelf' | 'highshelf' | 'notch'

/** RBJ 双二阶（静态均衡：搁架、峰值、陷波） */
export class Biquad {
  private b0 = 1
  private b1 = 0
  private b2 = 0
  private a1 = 0
  private a2 = 0
  private z1 = 0
  private z2 = 0

  constructor(type: BiquadType, freq: number, q = 0.707, gainDb = 0) {
    this.set(type, freq, q, gainDb)
  }

  set(type: BiquadType, freq: number, q = 0.707, gainDb = 0): void {
    const w = (TAU * clamp(freq, 10, SR * 0.49)) / SR
    const cos = Math.cos(w)
    const sin = Math.sin(w)
    const alpha = sin / (2 * Math.max(0.05, q))
    const A = Math.pow(10, gainDb / 40)
    let b0 = 1
    let b1 = 0
    let b2 = 0
    let a0 = 1
    let a1 = 0
    let a2 = 0
    switch (type) {
      case 'lowpass':
        b0 = (1 - cos) / 2
        b1 = 1 - cos
        b2 = (1 - cos) / 2
        a0 = 1 + alpha
        a1 = -2 * cos
        a2 = 1 - alpha
        break
      case 'highpass':
        b0 = (1 + cos) / 2
        b1 = -(1 + cos)
        b2 = (1 + cos) / 2
        a0 = 1 + alpha
        a1 = -2 * cos
        a2 = 1 - alpha
        break
      case 'bandpass':
        b0 = alpha
        b2 = -alpha
        a0 = 1 + alpha
        a1 = -2 * cos
        a2 = 1 - alpha
        break
      case 'notch':
        b0 = 1
        b1 = -2 * cos
        b2 = 1
        a0 = 1 + alpha
        a1 = -2 * cos
        a2 = 1 - alpha
        break
      case 'peak':
        b0 = 1 + alpha * A
        b1 = -2 * cos
        b2 = 1 - alpha * A
        a0 = 1 + alpha / A
        a1 = -2 * cos
        a2 = 1 - alpha / A
        break
      case 'lowshelf': {
        const s = 2 * Math.sqrt(A) * alpha
        b0 = A * (A + 1 - (A - 1) * cos + s)
        b1 = 2 * A * (A - 1 - (A + 1) * cos)
        b2 = A * (A + 1 - (A - 1) * cos - s)
        a0 = A + 1 + (A - 1) * cos + s
        a1 = -2 * (A - 1 + (A + 1) * cos)
        a2 = A + 1 + (A - 1) * cos - s
        break
      }
      case 'highshelf': {
        const s = 2 * Math.sqrt(A) * alpha
        b0 = A * (A + 1 + (A - 1) * cos + s)
        b1 = -2 * A * (A - 1 + (A + 1) * cos)
        b2 = A * (A + 1 + (A - 1) * cos - s)
        a0 = A + 1 - (A - 1) * cos + s
        a1 = 2 * (A - 1 - (A + 1) * cos)
        a2 = A + 1 - (A - 1) * cos - s
        break
      }
    }
    this.b0 = b0 / a0
    this.b1 = b1 / a0
    this.b2 = b2 / a0
    this.a1 = a1 / a0
    this.a2 = a2 / a0
  }

  process(x: number): number {
    const y = this.b0 * x + this.z1
    this.z1 = this.b1 * x - this.a1 * y + this.z2
    this.z2 = this.b2 * x - this.a2 * y
    return y
  }
}

/**
 * 模态共振器（二极点）。一个冲激进去，出来一条按 t60 衰减的正弦 ——
 * 铃铛、金属、木头、玻璃都是一组这样的模态叠出来的（频率比决定材质）。
 * 输入乘了 sin(w) 做归一：单位冲激激出幅度约为 1 的正弦。
 */
export class Resonator {
  private y1 = 0
  private y2 = 0
  private c1 = 0
  private c2 = 0
  private gain = 0

  constructor(freq: number, t60: number) {
    this.set(freq, t60)
  }

  set(freq: number, t60: number): void {
    const w = (TAU * clamp(freq, 5, SR * 0.49)) / SR
    const r = decayCoef(t60)
    this.c1 = 2 * r * Math.cos(w)
    this.c2 = -r * r
    this.gain = Math.sin(w)
  }

  process(x: number): number {
    const y = x * this.gain + this.c1 * this.y1 + this.c2 * this.y2
    this.y2 = this.y1
    this.y1 = y
    return y
  }
}

// ── 延迟线类 ────────────────────────────────────────────────────────────

/** 分数延迟线（三次 Hermite 插值）。多普勒、合唱、镶边、梳状、哈斯展宽都用它 */
export class Delay {
  private readonly buf: Float32Array
  private w = 0

  constructor(maxSeconds: number) {
    this.buf = new Float32Array(Math.max(8, Math.ceil(maxSeconds * SR) + 8))
  }

  write(x: number): void {
    this.buf[this.w] = x
    this.w += 1
    if (this.w >= this.buf.length) this.w = 0
  }

  /** 读 delay 个样本以前的值（可以是小数） */
  read(delay: number): number {
    const n = this.buf.length
    const d = clamp(delay, 1, n - 4)
    const pos = this.w - d
    const base = Math.floor(pos)
    const f = pos - base
    const i1 = ((base % n) + n) % n
    const i0 = (i1 - 1 + n) % n
    const i2 = (i1 + 1) % n
    const i3 = (i1 + 2) % n
    const y0 = this.buf[i0]
    const y1 = this.buf[i1]
    const y2 = this.buf[i2]
    const y3 = this.buf[i3]
    const c1 = 0.5 * (y2 - y0)
    const c2 = y0 - 2.5 * y1 + 2 * y2 - 0.5 * y3
    const c3 = 0.5 * (y3 - y0) + 1.5 * (y1 - y2)
    return ((c3 * f + c2) * f + c1) * f + y1
  }

  /** 整数延迟读（混响里用，省插值） */
  tap(delay: number): number {
    const n = this.buf.length
    let i = this.w - Math.round(delay)
    while (i < 0) i += n
    return this.buf[i % n]
  }
}

/** Schroeder 全通（扩散），混响输入端和金属感「弥散」用 */
export class Allpass {
  private readonly buf: Float32Array
  private i = 0

  constructor(
    samples: number,
    public g = 0.6
  ) {
    this.buf = new Float32Array(Math.max(1, Math.round(samples)))
  }

  process(x: number): number {
    const d = this.buf[this.i]
    const y = d - this.g * x
    this.buf[this.i] = x + this.g * y
    this.i += 1
    if (this.i >= this.buf.length) this.i = 0
    return y
  }
}

/**
 * Karplus-Strong 拨弦 / 管体共鸣：一段噪声在带阻尼的延迟环里转。
 * 用在钢丝、弹簧、弓弦、口哨管这些「有固定音高的物体」上。
 */
export class Pluck {
  private readonly line: Delay
  private readonly damp = new OnePole(6000)
  private period: number

  constructor(
    freq: number,
    private feedback = 0.996,
    brightness = 6000
  ) {
    this.line = new Delay(0.1)
    this.period = SR / clamp(freq, 20, 8000)
    this.damp.set(brightness)
  }

  setFreq(freq: number): void {
    this.period = SR / clamp(freq, 20, 8000)
  }

  process(x: number): number {
    const y = this.damp.lowpass(this.line.read(this.period)) * this.feedback + x
    this.line.write(y)
    return y
  }
}

/** 相位器：一串一阶全通，截止被 LFO 推着走（魔法漩涡、传送门、太空感） */
export class Phaser {
  private readonly z: Float64Array
  private fb = 0

  constructor(
    private readonly stages = 6,
    public feedback = 0.4
  ) {
    this.z = new Float64Array(stages)
  }

  process(x: number, centerHz: number): number {
    const w = Math.tan((Math.PI * clamp(centerHz, 20, SR * 0.45)) / SR)
    const a = (w - 1) / (w + 1)
    let y = x + this.fb * this.feedback
    for (let i = 0; i < this.stages; i += 1) {
      const out = a * y + this.z[i]
      this.z[i] = y - a * out
      y = out
    }
    this.fb = y
    return (x + y) * 0.5
  }
}

// ── 非线性 ──────────────────────────────────────────────────────────────

/** tanh 的有理逼近（|x|>3 直接饱和） */
export function tanh(x: number): number {
  if (x > 3) return 1
  if (x < -3) return -1
  const x2 = x * x
  return (x * (27 + x2)) / (27 + 9 * x2)
}

/** 软削波：drive 越大越脏，输出峰值归一到 ±1 */
export function saturate(x: number, drive: number): number {
  if (drive <= 1.0001) return x
  return tanh(x * drive) / tanh(drive)
}

/** 折叠失真（电流、科幻的「金属嘶」） */
export function fold(x: number, amount: number): number {
  const y = x * (1 + amount * 3)
  return Math.sin(y * Math.PI * 0.5)
}

/** 位深压缩 */
export function crush(x: number, bits: number): number {
  const steps = Math.pow(2, clamp(bits, 1, 16)) / 2
  return Math.round(x * steps) / steps
}

/** 降采样（保持）：每 every 个样本取一个，数码感、复古游戏机 */
export class Downsample {
  private count = 0
  private held = 0

  process(x: number, every: number): number {
    this.count += 1
    if (this.count >= every) {
      this.count = 0
      this.held = x
    }
    return this.held
  }
}

// ── 缓冲区工具 ──────────────────────────────────────────────────────────

/** 等功率声像：pan -1（左）..1（右） */
export function panGains(pan: number): [number, number] {
  const p = (clamp(pan, -1, 1) + 1) * 0.25 * Math.PI
  return [Math.cos(p), Math.sin(p)]
}

/** 把 src 按偏移、增益、声像混进 dst（dst 不够长就截断） */
export function mixInto(dst: Stereo, src: Stereo, offsetFrames: number, gain = 1, pan = 0): void {
  const [gl, gr] = pan === 0 ? [1, 1] : panGains(pan)
  const start = Math.max(0, Math.floor(offsetFrames))
  const n = Math.min(src.l.length, dst.l.length - start)
  for (let i = 0; i < n; i += 1) {
    dst.l[start + i] += src.l[i] * gain * gl
    dst.r[start + i] += src.r[i] * gain * gr
  }
}

export function peakOf(buf: Stereo): number {
  let peak = 0
  for (let i = 0; i < buf.l.length; i += 1) {
    const a = Math.abs(buf.l[i])
    const b = Math.abs(buf.r[i])
    if (a > peak) peak = a
    if (b > peak) peak = b
  }
  return peak
}

export function scale(buf: Stereo, gain: number): void {
  for (let i = 0; i < buf.l.length; i += 1) {
    buf.l[i] *= gain
    buf.r[i] *= gain
  }
}

export function reverse(buf: Stereo): void {
  buf.l.reverse()
  buf.r.reverse()
}

/** 截到 frames 帧（返回新视图，不拷贝） */
export function truncate(buf: Stereo, frames: number): Stereo {
  const n = clamp(Math.floor(frames), 1, buf.l.length)
  return { l: buf.l.subarray(0, n), r: buf.r.subarray(0, n) }
}

/** 单声道 → 立体声（等功率声像） */
export function fromMono(mono: Float32Array, pan = 0): Stereo {
  const [gl, gr] = panGains(pan)
  const out = stereo(mono.length)
  for (let i = 0; i < mono.length; i += 1) {
    out.l[i] = mono[i] * gl * 1.4142
    out.r[i] = mono[i] * gr * 1.4142
  }
  return out
}
