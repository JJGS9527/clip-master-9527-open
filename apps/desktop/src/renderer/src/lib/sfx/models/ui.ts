/**
 * 界面与提示：音符序列（tones）、咔哒类（click）、8 位游戏机（chip）。
 *
 * 提示音好不好听，一半在音色：纯正弦像测试信号，这里默认给 FM 钟琴 / 马林巴 / 玻璃这种
 * 有「材质」的音色，再加一点点回声。另一半在节奏：两个音之间 60–120ms 最「清脆」。
 */
import { Downsample, Osc, SR, Svf, TAU, framesOf, panGains, stereo, type Stereo } from '../dsp'
import type { SfxModel } from '../types'
import { parseNotes } from './bell'
import { burst, choice, num, ring, text, thump, tick } from './kit'

type Voice = 'bell' | 'marimba' | 'glass' | 'sine' | 'epiano' | 'pluck' | 'square' | 'tri' | 'pulse' | 'piano'

/**
 * 钢琴式的泛音：弦的刚性让第 n 个泛音比 n 倍基频略高（f_n = n·f·√(1+B·n²)），
 * 高次泛音衰减得快（声音越来越圆）；每个泛音两根弦微微失谐，产生钢琴那种「活」的拍频。
 */
function pianoPartials(f: number): { inc: Float64Array; amp: Float64Array; dec: Float64Array } {
  const count = Math.max(1, Math.min(14, Math.floor(9000 / f)))
  const B = 0.0004 * Math.pow(f / 261.6, 0.6)
  const inc = new Float64Array(count * 2)
  const amp = new Float64Array(count * 2)
  const dec = new Float64Array(count * 2)
  for (let n = 1; n <= count; n += 1) {
    const fn = n * f * Math.sqrt(1 + B * n * n)
    // 敲击位置在弦长 1/8 附近：第 8 个泛音被削弱
    const strike = Math.abs(Math.sin((Math.PI * n) / 8)) * 0.8 + 0.2
    const a = (strike / Math.pow(n, 1.05)) * 0.55
    const t60 = Math.max(0.25, (6.5 * Math.pow(261.6 / f, 0.55)) / (1 + 0.28 * (n - 1)))
    for (let s = 0; s < 2; s += 1) {
      const k = (n - 1) * 2 + s
      inc[k] = (fn * (s ? 1.0009 : 0.9995)) / SR
      amp[k] = a * (s ? 0.45 : 0.55)
      dec[k] = Math.exp(-6.907755 / (t60 * (s ? 1.35 : 1) * SR))
    }
  }
  return { inc, amp, dec }
}

/** 一个音：按音色合成进缓冲 */
function note(out: Stereo, t0: number, f: number, len: number, t60: number, amp: number, voice: Voice, pan: number, opts: { attack: number; vibrato: number; slideFrom?: number; slideTime?: number; duty?: number }): void {
  const start = Math.round(t0 * SR)
  const total = Math.min(Math.round((len + t60 * (voice === 'piano' ? 1 : 0.6)) * SR), out.l.length - start)
  if (total <= 0) return
  const [gl, gr] = panGains(pan)
  const k60 = Math.exp(-6.907755 / (Math.max(0.01, t60) * SR))
  const kIdx = Math.exp(-1 / (0.05 * SR))
  const att = Math.max(1, Math.round(opts.attack * SR))
  const gateEnd = Math.round(len * SR)
  const rel = Math.max(1, Math.round(0.012 * SR))
  const osc = voice === 'square' || voice === 'tri' || voice === 'pulse' ? new Osc(voice === 'pulse' ? 'pulse' : voice, 0, opts.duty ?? 0.25) : null
  const lp = new Svf(Math.min(12000, f * 6), 0.7)
  let pc = 0
  let pm = 0
  let env = 1
  let idx = voice === 'epiano' ? 2.2 : 1.3
  // 拨弦：Karplus-Strong 的简化（噪声 → 衰减环）
  const period = Math.max(2, Math.round(SR / f))
  const ks = voice === 'pluck' ? new Float32Array(period) : null
  if (ks) {
    let seed = Math.floor(f * 1000) >>> 0
    for (let i = 0; i < period; i += 1) {
      seed = (seed * 1664525 + 1013904223) >>> 0
      ks[i] = (seed / 4294967296) * 2 - 1
    }
  }
  let ksI = 0
  const piano = voice === 'piano' ? pianoPartials(f) : null
  const pPhase = piano ? new Float64Array(piano.inc.length) : null
  const pEnv = piano ? Float64Array.from(piano.amp) : null
  for (let k = 0; k < total; k += 1) {
    let fr = f
    if (opts.slideFrom && opts.slideTime && k < opts.slideTime * SR) fr = opts.slideFrom * Math.pow(f / opts.slideFrom, k / (opts.slideTime * SR))
    if (opts.vibrato > 0 && k > 0.08 * SR) fr *= 1 + opts.vibrato * 0.01 * Math.sin((k / SR) * TAU * 5.5)
    pc += fr / SR
    let y: number
    switch (voice) {
      case 'bell':
        pm += (fr * 3.5) / SR
        y = Math.sin(pc * TAU + idx * Math.sin(pm * TAU))
        break
      case 'epiano':
        pm += fr / SR
        y = Math.sin(pc * TAU + idx * Math.sin(pm * TAU))
        break
      case 'marimba':
        y = Math.sin(pc * TAU) + 0.35 * Math.sin(pc * TAU * 3.93) * Math.pow(env, 3) + 0.12 * Math.sin(pc * TAU * 9.2) * Math.pow(env, 8)
        break
      case 'glass':
        y = Math.sin(pc * TAU) * 0.7 + 0.28 * Math.sin(pc * TAU * 2.32) * env + 0.12 * Math.sin(pc * TAU * 4.25) * env * env
        break
      case 'pluck': {
        const a = ks![ksI]
        const b = ks![(ksI + 1) % period]
        ks![ksI] = (a + b) * 0.5 * 0.996
        ksI = (ksI + 1) % period
        y = a
        break
      }
      case 'sine':
        y = Math.sin(pc * TAU)
        break
      case 'piano': {
        y = 0
        const inc = piano!.inc
        const dec = piano!.dec
        for (let p = 0; p < inc.length; p += 1) {
          y += Math.sin(pPhase![p] * TAU) * pEnv![p]
          pPhase![p] += inc[p]
          if (pPhase![p] >= 1) pPhase![p] -= 1
          pEnv![p] *= dec[p]
        }
        // 击弦的一下（前 4ms 的一点噪声）
        if (k < 0.004 * SR) y += (((k * 1103515245 + 12345) >>> 8) / 8388608 - 1) * 0.12 * (1 - k / (0.004 * SR))
        break
      }
      default:
        y = lp.lowpass(osc!.next(fr)) * 0.8
    }
    if (pc >= 1) pc -= Math.floor(pc)
    const gate = k < gateEnd ? 1 : Math.max(0, 1 - (k - gateEnd) / rel)
    // 钢琴的衰减在各泛音里各自算了，外层包络不再乘一次
    const outer = voice === 'piano' ? 1 : env
    const a = Math.min(1, k / att) * outer * (voice === 'square' || voice === 'tri' || voice === 'pulse' || voice === 'sine' ? gate : 1)
    const s = y * a * amp
    out.l[start + k] += s * gl
    out.r[start + k] += s * gr
    env *= k60
    idx *= kIdx
    if (env < 0.0008) break
  }
}

export const tones: SfxModel = {
  id: 'tones',
  label: '提示音符',
  note: '叮、消息、成功、错误、疑问、确认、点赞、金币、倒计时、门铃、升级琶音',
  params: [
    text('notes', '音符', 'E6 C7', { hint: '音名或 Hz，空格分隔；「-」是休止。例如「C6 E6 G6 C7」' }),
    choice('voice', '音色', [['bell', 'FM 钟琴'], ['marimba', '马林巴'], ['glass', '玻璃'], ['epiano', '电钢琴'], ['piano', '钢琴'], ['pluck', '拨弦'], ['sine', '正弦'], ['square', '方波（复古）'], ['tri', '三角波'], ['pulse', '窄脉冲']], 'bell'),
    num('step', '音符间隔', 0.02, 1.2, 0.09, { step: 0.005, unit: 's', jitter: 0.05 }),
    num('gate', '每个音长', 0.02, 2, 0.12, { step: 0.005, unit: 's' }),
    num('decay', '余音', 0.03, 4, 0.6, { log: true, unit: 's', jitter: 0.06 }),
    num('transpose', '移调', -24, 24, 0, { step: 1, unit: '半音' }),
    num('attack', '起音', 0, 0.2, 0.002, { step: 0.001, unit: 's' }),
    num('slide', '滑音', 0, 1, 0, { step: 0.01, hint: '音与音之间滑过去' }),
    num('vibrato', '颤音', 0, 1, 0, { step: 0.01 }),
    num('echo', '回声', 0, 1, 0.25, { step: 0.01 }),
    num('spread', '左右错落', 0, 1, 0.2, { step: 0.01 }),
    num('duty', '方波占空比', 0.05, 0.5, 0.25, { step: 0.01 })
  ],
  render(p) {
    const tokens = p.s('notes').split(/[\s,，]+/).filter(Boolean)
    const step = p.n('step')
    const gate = p.n('gate')
    const decay = p.n('decay')
    const echo = p.n('echo')
    const trans = Math.pow(2, p.n('transpose') / 12)
    const voice = p.s('voice') as Voice
    const events: Array<{ t: number; f: number }> = []
    tokens.forEach((token, index) => {
      if (token === '-' || token === '_') return
      const f = parseNotes(token, 440)[0]
      if (f) events.push({ t: index * step, f: f * trans })
    })
    if (!events.length) events.push({ t: 0, f: 1318 * trans })
    const last = events[events.length - 1].t
    const dur = last + gate + decay * (voice === 'piano' ? 1.05 : 0.9) + (echo > 0 ? 0.5 : 0) + 0.05
    const out = stereo(framesOf(dur))
    const spread = p.n('spread')
    let prev = 0
    events.forEach((ev, k) => {
      const pan = (k % 2 ? 1 : -1) * spread * 0.5
      const slideFrom = p.n('slide') > 0 && prev ? prev : undefined
      note(out, ev.t, ev.f, gate, decay, 0.5, voice, pan, { attack: p.n('attack'), vibrato: p.n('vibrato'), slideFrom, slideTime: p.n('slide') * step * 0.8, duty: p.n('duty') })
      if (echo > 0) {
        note(out, ev.t + 0.16, ev.f, gate, decay * 0.8, 0.5 * echo * 0.4, voice, -pan - 0.4, { attack: 0.004, vibrato: 0, duty: p.n('duty') })
        note(out, ev.t + 0.32, ev.f, gate, decay * 0.7, 0.5 * echo * 0.18, voice, -pan + 0.4, { attack: 0.004, vibrato: 0, duty: p.n('duty') })
      }
      prev = ev.f
    })
    return out
  }
}

type ClickKind = { label: string; tone: number; q: number; body: number; bodyT60: number; low: number }

const CLICKS: Record<string, ClickKind> = {
  click: { label: '轻点', tone: 3200, q: 1.6, body: 0.3, bodyT60: 0.02, low: 0 },
  tap: { label: '触屏轻敲', tone: 1600, q: 0.9, body: 0.5, bodyT60: 0.03, low: 0.4 },
  mouse: { label: '鼠标', tone: 4200, q: 2.2, body: 0.4, bodyT60: 0.015, low: 0 },
  switch: { label: '开关', tone: 2600, q: 2, body: 0.6, bodyT60: 0.035, low: 0.3 },
  key: { label: '键盘按键', tone: 3000, q: 1.2, body: 0.5, bodyT60: 0.025, low: 0.35 },
  mech: { label: '机械键盘', tone: 3800, q: 2.5, body: 0.7, bodyT60: 0.04, low: 0.4 },
  soft: { label: '软按钮', tone: 1100, q: 0.8, body: 0.2, bodyT60: 0.02, low: 0.6 },
  wood: { label: '木质', tone: 1800, q: 3, body: 0.8, bodyT60: 0.05, low: 0.3 },
  pop: { label: '气泡', tone: 900, q: 1, body: 0, bodyT60: 0.02, low: 0 }
}

export const click: SfxModel = {
  id: 'click',
  label: '咔哒 / 按键',
  note: '轻点、触屏、鼠标、开关、键盘打字、机械键盘、木质按钮、快门、倒计时滴答',
  params: [
    choice('kind', '类型', Object.entries(CLICKS).map(([id, c]) => [id, c.label] as const), 'click'),
    num('count', '次数', 1, 60, 1, { step: 1 }),
    num('interval', '间隔', 0.01, 1.5, 0.12, { step: 0.005, unit: 's', jitter: 0.1 }),
    num('humanize', '随机性', 0, 1, 0.2, { step: 0.01 }),
    num('tone', '音色高低', 0.3, 3, 1, { step: 0.01, jitter: 0.08 }),
    num('double', '双击（按下 + 弹起）', 0, 1, 0.4, { step: 0.01 }),
    num('spread', '左右错落', 0, 1, 0.15, { step: 0.01 })
  ],
  render(p, { rng }) {
    const kind = CLICKS[p.s('kind')] ?? CLICKS.click
    const count = Math.max(1, Math.round(p.n('count')))
    const interval = p.n('interval')
    const humanize = p.n('humanize')
    const tone = p.n('tone')
    const dbl = p.n('double')
    const dur = (count - 1) * interval * (1 + humanize * 0.3) + 0.25
    const out = stereo(framesOf(dur))
    let t = 0.002
    for (let k = 0; k < count; k += 1) {
      const pan = rng.bi() * p.n('spread')
      const v = 0.7 + 0.3 * rng.next() * (1 - humanize * 0.2)
      const f = kind.tone * tone * (1 + rng.bi() * 0.08 * (0.3 + humanize))
      if (p.s('kind') === 'pop') {
        // 气泡「啵」：一个向上的快速扫频
        ringUp(out, t, f, v, pan)
      } else {
        tick(out, t, 0.5 * v, pan)
        burst(out, rng, t, 0.004, f, kind.q, 0.9 * v, pan, { t60: 0.0025 })
        if (kind.body > 0) ring(out, t, f * 0.62, kind.bodyT60, kind.body * 0.35 * v, pan)
        if (kind.low > 0) thump(out, t, 260 * tone, 140 * tone, 0.004, 0.03, kind.low * 0.5 * v, pan)
        if (dbl > 0) {
          const t2 = t + rng.range(0.04, 0.09)
          burst(out, rng, t2, 0.003, f * 1.25, kind.q, 0.45 * v * dbl, pan, { t60: 0.002 })
          if (kind.body > 0) ring(out, t2, f * 0.8, kind.bodyT60 * 0.6, kind.body * 0.15 * v * dbl, pan)
        }
      }
      t += interval * (1 + humanize * rng.bi() * 0.35)
    }
    return out
  }
}

function ringUp(out: Stereo, t0: number, f: number, amp: number, pan: number): void {
  const start = Math.round(t0 * SR)
  const len = Math.round(0.05 * SR)
  const [gl, gr] = panGains(pan)
  let ph = 0
  for (let k = 0; k < len && start + k < out.l.length; k += 1) {
    const u = k / len
    ph += (f * (1 + 2.2 * u)) / SR
    const y = Math.sin(ph * TAU) * Math.pow(1 - u, 2) * Math.min(1, k / 20) * amp * 0.8
    out.l[start + k] += y * gl
    out.r[start + k] += y * gr
  }
}

/** 8 位噪声：15 位线性反馈移位寄存器（NES 那种） */
class Lfsr {
  private reg = 1
  private count = 0
  private out = 1

  next(period: number, short: boolean): number {
    this.count += 1
    if (this.count >= period) {
      this.count = 0
      const bit = (this.reg ^ (this.reg >> (short ? 6 : 1))) & 1
      this.reg = (this.reg >> 1) | (bit << 14)
      this.out = this.reg & 1 ? 1 : -1
    }
    return this.out
  }
}

export const chip: SfxModel = {
  id: 'chip',
  label: '8 位游戏机',
  note: '吃金币、跳跃、变大、加一命、游戏结束、受击、8 位爆炸、菜单选择、暂停',
  params: [
    choice('mode', '动作', [['coin', '吃金币'], ['jump', '跳跃'], ['powerup', '变大 / 能量'], ['oneup', '加一命'], ['gameover', '游戏结束'], ['hit', '受击'], ['boom', '8 位爆炸'], ['select', '菜单选择'], ['pause', '暂停'], ['laser', '8 位激光']], 'coin'),
    num('pitch', '音高倍数', 0.4, 2.5, 1, { step: 0.01, jitter: 0.03 }),
    num('speed', '速度', 0.5, 2, 1, { step: 0.01 }),
    num('duty', '占空比', 0.1, 0.5, 0.5, { step: 0.01 }),
    num('crush', '颗粒感', 0, 1, 0.4, { step: 0.01 })
  ],
  render(p) {
    const mode = p.s('mode')
    const pitch = p.n('pitch')
    const speed = p.n('speed')
    const duty = p.n('duty')
    // 每个动作是一段「频率-时长」脚本；sweep 表示在一个音里滑
    type Seg = { f: number; to?: number; d: number; noise?: boolean; vol?: number }
    const scripts: Record<string, Seg[]> = {
      coin: [{ f: 988, d: 0.07 }, { f: 1319, d: 0.35 }],
      jump: [{ f: 260, to: 880, d: 0.2 }],
      powerup: Array.from({ length: 12 }, (_, i) => ({ f: 262 * Math.pow(2, [0, 4, 7, 12][i % 4] / 12 + Math.floor(i / 4) * 0.25), d: 0.045 })),
      oneup: [523, 659, 784, 1047, 880, 1175].map((f) => ({ f, d: 0.09 })),
      gameover: [{ f: 494, d: 0.18 }, { f: 466, d: 0.18 }, { f: 440, d: 0.18 }, { f: 415, to: 207, d: 0.7 }],
      hit: [{ f: 600, to: 120, d: 0.18 }, { f: 0, d: 0.12, noise: true, vol: 0.6 }],
      boom: [{ f: 0, d: 0.7, noise: true }],
      select: [{ f: 1568, d: 0.04 }, { f: 2093, d: 0.07 }],
      pause: [{ f: 1319, d: 0.05 }, { f: 0, d: 0.04 }, { f: 1319, d: 0.05 }, { f: 0, d: 0.04 }, { f: 1760, d: 0.12 }],
      laser: [{ f: 1800, to: 200, d: 0.16 }, { f: 1600, to: 180, d: 0.14 }]
    }
    const script = scripts[mode] ?? scripts.coin
    const total = script.reduce((sum, s) => sum + s.d / speed, 0) + 0.05
    const out = stereo(framesOf(total))
    const sq = new Osc('pulse', 0, duty)
    const lf = new Lfsr()
    const ds = new Downsample()
    const crushAmt = p.n('crush')
    let t = 0
    for (const seg of script) {
      const len = Math.round((seg.d / speed) * SR)
      const start = Math.round(t * SR)
      for (let k = 0; k < len; k += 1) {
        const i = start + k
        if (i >= out.l.length) break
        const u = k / len
        let y: number
        if (seg.noise) {
          const period = Math.round(4 + 60 * u)
          y = lf.next(period, false) * 0.4 * Math.pow(1 - u, 1.5)
        } else if (seg.f > 0) {
          const f = (seg.to ? seg.f * Math.pow(seg.to / seg.f, u) : seg.f) * pitch
          y = sq.next(f) * 0.3 * (mode === 'coin' || mode === 'gameover' ? Math.pow(1 - u * 0.7, 1.5) : 1)
        } else y = 0
        y *= seg.vol ?? 1
        if (crushAmt > 0) y = ds.process(y, 1 + Math.round(crushAmt * 3))
        const e = Math.min(1, k / 24, (len - k) / 24)
        out.l[i] += y * e
        out.r[i] += y * e
      }
      t += seg.d / speed
    }
    return out
  }
}
