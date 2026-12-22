/**
 * 声音模型的公共零件：参数构造器 + 「往缓冲区里加一个事件」的小工具。
 *
 * 大量音效本质是「很多个短事件」：雨点、火星、碎石、敲击、硬币、脚步……
 * 这些工具把一个事件直接合成进目标缓冲（带声像、带起点），模型只管决定「什么时候、什么样的事件」。
 */
import { SR, TAU, Svf, clamp, panGains, type Stereo } from '../dsp'
import type { Rng } from '../rng'
import type { BoolParam, ChoiceParam, NumberParam, TextParam } from '../types'

// ── 参数构造 ────────────────────────────────────────────────────────────

export function num(
  key: string,
  label: string,
  min: number,
  max: number,
  def: number,
  extra: Partial<Omit<NumberParam, 'key' | 'label' | 'min' | 'max' | 'default'>> = {}
): NumberParam {
  return { key, label, min, max, default: def, ...extra }
}

export function choice(
  key: string,
  label: string,
  choices: ReadonlyArray<readonly [string, string]>,
  def: string,
  extra: Partial<Pick<ChoiceParam, 'hint' | 'only'>> = {}
): ChoiceParam {
  return { key, label, kind: 'choice', choices: choices.map(([value, text]) => ({ value, label: text })), default: def, ...extra }
}

export function bool(key: string, label: string, def: boolean, extra: Partial<Pick<BoolParam, 'hint' | 'only'>> = {}): BoolParam {
  return { key, label, kind: 'bool', default: def, ...extra }
}

export function text(key: string, label: string, def: string, extra: Partial<Pick<TextParam, 'hint' | 'only'>> = {}): TextParam {
  return { key, label, kind: 'text', default: def, ...extra }
}

/** 时长参数（几乎每个模型都有） */
export function durParam(def: number, min = 0.05, max = 12): NumberParam {
  return num('dur', '时长', min, max, def, { step: 0.01, unit: 's', jitter: 0.06 })
}

// ── 事件：直接合成进缓冲 ────────────────────────────────────────────────

const LIMIT = 0.0008

/**
 * 一条按 t60 衰减的正弦（模态振铃）。用复数旋转递推，不逐样本调 sin，几千个事件也快。
 * attack 秒淡入（0 = 冲激起振）。
 */
export function ring(
  out: Stereo,
  t0: number,
  freq: number,
  t60: number,
  amp: number,
  pan = 0,
  attack = 0,
  phase = 0
): void {
  if (freq <= 0 || freq >= SR * 0.47 || amp === 0) return
  const start = Math.round(t0 * SR)
  if (start >= out.l.length) return
  const r = Math.exp(-6.907755 / (Math.max(0.002, t60) * SR))
  const w = (TAU * freq) / SR
  const cw = Math.cos(w)
  const sw = Math.sin(w)
  let re = Math.cos(phase)
  let im = Math.sin(phase)
  let env = 1
  const [gl, gr] = panGains(pan)
  const att = Math.max(0, Math.round(attack * SR))
  const n = out.l.length
  for (let i = Math.max(0, start), k = Math.max(0, -start); i < n; i += 1, k += 1) {
    const a = k < att ? k / att : 1
    const s = im * env * a * amp
    out.l[i] += s * gl
    out.r[i] += s * gr
    const nre = re * cw - im * sw
    im = re * sw + im * cw
    re = nre
    env *= r
    if (env < LIMIT) break
  }
}

/**
 * 扫频正弦：频率从 f0 按指数走到 f1（dur 秒），幅度按 t60 衰减、attack 秒淡入。
 * 鸟叫、水泡、激光、弹跳、卡通滑音的基本笔触。
 */
export function chirp(
  out: Stereo,
  t0: number,
  f0: number,
  f1: number,
  dur: number,
  amp: number,
  pan = 0,
  opts: { t60?: number; attack?: number; release?: number; harmonic?: number; curve?: number } = {}
): void {
  const start = Math.round(t0 * SR)
  const len = Math.max(1, Math.round(dur * SR))
  const [gl, gr] = panGains(pan)
  const att = Math.max(1, Math.round((opts.attack ?? 0.002) * SR))
  const rel = Math.max(1, Math.round((opts.release ?? Math.min(0.02, dur * 0.3)) * SR))
  const decay = opts.t60 ? Math.exp(-6.907755 / (opts.t60 * SR)) : 1
  const curve = opts.curve ?? 1
  const h = opts.harmonic ?? 0
  const lo = Math.max(10, f0)
  const hi = Math.max(10, f1)
  let phase = 0
  let env = 1
  const n = out.l.length
  for (let k = 0; k < len; k += 1) {
    const i = start + k
    if (i >= n) break
    const u = Math.pow(k / len, curve)
    const f = lo * Math.pow(hi / lo, u)
    phase += f / SR
    if (phase >= 1) phase -= 1
    const a = Math.min(1, k / att, (len - k) / rel) * env * amp
    env *= decay
    if (i < 0) continue
    const s = (Math.sin(phase * TAU) + h * Math.sin(phase * TAU * 2)) * a
    out.l[i] += s * gl
    out.r[i] += s * gr
  }
}

/**
 * 一小段带通噪声（碰撞、沙沙、火星、雨点、脚下的沙砾）。
 * len 秒，attack 之后按 t60 衰减；center / q 决定材质的「颜色」。
 */
export function burst(
  out: Stereo,
  rng: Rng,
  t0: number,
  len: number,
  center: number,
  q: number,
  amp: number,
  pan = 0,
  opts: { attack?: number; t60?: number; mode?: 'bp' | 'hp' | 'lp' } = {}
): void {
  const start = Math.round(t0 * SR)
  const total = Math.max(1, Math.round(len * SR))
  const filter = new Svf(center, q)
  const [gl, gr] = panGains(pan)
  const att = Math.max(1, Math.round((opts.attack ?? 0.0005) * SR))
  const decay = Math.exp(-6.907755 / (Math.max(0.001, opts.t60 ?? len) * SR))
  const mode = opts.mode ?? 'bp'
  let env = 1
  const n = out.l.length
  const tail = Math.max(1, Math.round(0.002 * SR))
  for (let k = 0; k < total; k += 1) {
    const i = start + k
    if (i >= n) break
    const x = rng.bi()
    filter.process(x)
    // 带通按 √Q 归一：不管 q 多窄，噪声的能量都差不多（原始 bp 的峰值增益是 Q）
    const y = mode === 'bp' ? filter.bp / Math.sqrt(Math.max(0.3, q)) : mode === 'hp' ? filter.hp : filter.lp
    const a = Math.min(1, k / att, (total - k) / tail) * env * amp
    env *= decay
    if (i < 0) continue
    out.l[i] += y * a * gl
    out.r[i] += y * a * gr
  }
}

/**
 * 下潜的正弦重击：频率从 f0 指数靠拢到 f1（时间常数 drop 秒），幅度按 t60 衰减。
 * 所有「咚」「砰」的低频身体都是它。
 */
export function thump(
  out: Stereo,
  t0: number,
  f0: number,
  f1: number,
  drop: number,
  t60: number,
  amp: number,
  pan = 0,
  opts: { attack?: number; drive?: number } = {}
): void {
  const start = Math.round(t0 * SR)
  const len = Math.min(out.l.length - start, Math.round(Math.max(0.01, t60) * SR * 1.1))
  if (len <= 0) return
  const [gl, gr] = panGains(pan)
  const att = Math.max(1, Math.round((opts.attack ?? 0.0015) * SR))
  const k60 = Math.exp(-6.907755 / (Math.max(0.005, t60) * SR))
  const kd = Math.exp(-1 / (Math.max(0.001, drop) * SR))
  const drive = opts.drive ?? 1
  let f = f0
  let phase = 0
  let env = 1
  for (let k = 0; k < len; k += 1) {
    const i = start + k
    f = f1 + (f - f1) * kd
    phase += f / SR
    if (phase >= 1) phase -= 1
    let s = Math.sin(phase * TAU) * env * Math.min(1, k / att)
    if (drive > 1) s = Math.tanh(s * drive) / Math.tanh(drive)
    env *= k60
    if (i < 0) continue
    out.l[i] += s * amp * gl
    out.r[i] += s * amp * gr
  }
}

/** 一个单样本冲激（咔哒的最硬边） */
export function tick(out: Stereo, t0: number, amp: number, pan = 0): void {
  const i = Math.round(t0 * SR)
  if (i < 0 || i >= out.l.length - 1) return
  const [gl, gr] = panGains(pan)
  out.l[i] += amp * gl
  out.r[i] += amp * gr
  out.l[i + 1] -= amp * 0.5 * gl
  out.r[i + 1] -= amp * 0.5 * gr
}

/**
 * 模态敲击：一组 [频率比, 相对幅度, t60] 在同一时刻被敲响（金属、木头、玻璃的「材质」就在这张表里）。
 * hardness 越高，高阶模态越亮；bright 调整体倾斜。
 */
export function strike(
  out: Stereo,
  rng: Rng,
  t0: number,
  base: number,
  table: ReadonlyArray<readonly [number, number, number]>,
  amp: number,
  opts: { pan?: number; spread?: number; decay?: number; hardness?: number; detune?: number } = {}
): void {
  const hardness = clamp(opts.hardness ?? 0.6, 0, 1)
  const decay = opts.decay ?? 1
  const spread = opts.spread ?? 0.3
  const detune = opts.detune ?? 0
  table.forEach(([ratio, gain, t60], index) => {
    const f = base * ratio * (1 + (detune ? rng.bi() * detune * 0.004 : 0))
    // 软槌：高阶模态被压下去（频率越高越吃亏）
    const tilt = Math.pow(clamp(1 - index / (table.length + 1), 0.05, 1), (1 - hardness) * 2.2)
    const pan = clamp((opts.pan ?? 0) + rng.bi() * spread, -1, 1)
    ring(out, t0, f, t60 * decay, amp * gain * tilt, pan, 0, rng.next() * TAU)
  })
}
