/**
 * 电流类。
 *
 * 真实的电声有几个很具体的「指纹」，这里逐个做出来而不是一概用白噪声：
 * - 工频：中国市电 50Hz，电弧 / 变压器的嗡声在 **100Hz**（每个周期两次过零都放电）；
 * - 电弧：宽带噪声被 100Hz 的包络调制（「滋——」里那种颗粒感）+ 不规则的噼啪；
 * - 火花：泊松分布的冲激，幅度大多很轻、偶尔一下很响（幂律）；
 * - 电击 / 激光感：高调制指数的 FM 下滑扫频 + 削波；
 * - 特斯拉线圈：放电脉冲按一个可听的重复频率打出来，于是「电火花会唱歌」。
 */
import { Downsample, Drift, Impulses, Noise, Osc, SR, Sine, Svf, TAU, clamp, crush, expLerp, framesOf, panGains, saturate, stereo, type Stereo } from '../dsp'
import type { Rng } from '../rng'
import type { SfxModel } from '../types'
import { burst, choice, durParam, num, ring, thump, tick } from './kit'

/** 噼啪发生器：冲激 → 短噪声包络 + 随机音高的金属「叮」 */
class Crackler {
  private readonly noise: Noise
  private readonly imp: Impulses
  private readonly hp = new Svf(1800, 0.7)
  private readonly ping = new Svf(4000, 8)
  private env = 0
  private readonly fall = Math.exp(-1 / (0.0012 * SR))

  constructor(private readonly rng: Rng) {
    this.noise = new Noise(rng.fork(71))
    this.imp = new Impulses(rng.fork(72), 2.4)
  }

  next(rate: number): number {
    const i = this.imp.next(rate)
    if (i !== 0) {
      this.env = Math.max(this.env, Math.abs(i))
      if (this.rng.chance(0.35)) this.ping.set(this.rng.range(2200, 8000), this.rng.range(4, 12))
    }
    this.env *= this.fall
    const sizzle = this.hp.highpass(this.noise.white()) * this.env
    this.ping.process(i * 4)
    return sizzle + this.ping.bp * 0.08
  }
}

/** 电弧噪声：宽带噪声 × 工频双倍的整流包络，再叠一层随机「喘」 */
class ArcNoise {
  private readonly noise: Noise
  private readonly bp = new Svf(3000, 0.6)
  private readonly drift: Drift
  private phase = 0

  constructor(rng: Rng) {
    this.noise = new Noise(rng.fork(81))
    this.drift = new Drift(rng.fork(82), 7, 0.6)
  }

  next(mains: number, sharp: number): number {
    this.phase += mains / SR
    if (this.phase >= 1) this.phase -= 1
    const rect = Math.pow(Math.abs(Math.sin(this.phase * TAU)), 1 + sharp * 6)
    const d = this.drift.next()
    this.bp.set(1800 + d * 4000, 0.6)
    return this.bp.bandpass(this.noise.white()) * (0.25 + 0.75 * rect) * (0.4 + 0.6 * d)
  }
}

/** 工频嗡声：带限锯齿 + 二三次谐波，按 harsh 推饱和 */
class Buzz {
  private readonly saw = new Osc('saw')
  private readonly h2 = new Sine()
  private readonly h3 = new Sine()
  private readonly lp = new Svf(3000, 0.7)

  next(f0: number, harsh: number): number {
    const s = this.saw.next(f0) * 0.55 + this.h2.next(f0 * 2) * 0.4 + this.h3.next(f0 * 3) * 0.22
    this.lp.set(900 + harsh * 7000, 0.7)
    return this.lp.lowpass(saturate(s * (1 + harsh * 2.5), 1 + harsh * 5))
  }
}

function fmZap(out: Stereo, rng: Rng, t0: number, len: number, f0: number, f1: number, amp: number, drive: number, pan = 0): void {
  const start = Math.round(t0 * SR)
  const total = Math.round(len * SR)
  const [gl, gr] = panGains(pan)
  let pc = rng.next()
  let pm = rng.next()
  for (let k = 0; k < total; k += 1) {
    const i = start + k
    if (i >= out.l.length) break
    const u = k / total
    const f = expLerp(f0, f1, Math.pow(u, 0.55))
    pc += f / SR
    pm += (f * 1.41) / SR
    const index = 7 * (1 - u) + 0.8
    const env = Math.min(1, k / (0.0008 * SR)) * Math.pow(1 - u, 1.4)
    const y = saturate(Math.sin(pc * TAU + index * Math.sin(pm * TAU)), drive) * env * amp
    out.l[i] += y * gl
    out.r[i] += y * gr
  }
}

export const electric: SfxModel = {
  id: 'electric',
  label: '电流',
  note: '电弧、电流嗡嗡、电击、焊花、特斯拉线圈、短路、静电、变压器、灯管闪烁、通电断电、电网',
  params: [
    choice('mode', '类型', [
      ['arc', '电弧放电'], ['buzz', '电流嗡嗡'], ['zap', '电击一下'], ['shock', '触电（卡通）'], ['spark', '电焊 / 火花'],
      ['tesla', '特斯拉线圈'], ['short', '短路'], ['static', '静电 / 收音机杂音'], ['hum', '变压器低嗡'],
      ['neon', '灯管闪烁'], ['powerup', '通电启动'], ['powerdown', '断电关闭'], ['fence', '电网脉冲']
    ], 'arc'),
    durParam(1.2, 0.1, 12),
    choice('mains', '工频', [['50', '50Hz（中国）'], ['60', '60Hz（美国）']], '50'),
    num('intensity', '强度', 0, 1, 0.7, { step: 0.01, jitter: 0.08 }),
    num('crackle', '噼啪密度', 0, 1, 0.5, { step: 0.01, jitter: 0.1 }),
    num('buzz', '嗡声', 0, 1, 0.5, { step: 0.01 }),
    num('harsh', '刺耳程度', 0, 1, 0.5, { step: 0.01 }),
    num('pitch', '音高倍数', 0.25, 4, 1, { step: 0.01, jitter: 0.05 }),
    num('flicker', '断续', 0, 1, 0.3, { step: 0.01 }),
    num('rate', '脉冲 / 放电频率', 0.5, 600, 180, { log: true, unit: 'Hz', hint: '特斯拉线圈的「音高」、电网的脉冲间隔' })
  ],
  render(p, { rng }) {
    const mode = p.s('mode')
    const dur = p.n('dur')
    const n = framesOf(dur)
    const out = stereo(n)
    const mains = Number(p.s('mains')) || 50
    const inten = p.n('intensity')
    const crackle = p.n('crackle')
    const buzzAmt = p.n('buzz')
    const harsh = p.n('harsh')
    const pitch = p.n('pitch')
    const flicker = p.n('flicker')
    const rate = p.n('rate')
    const ckL = new Crackler(rng.fork(1))
    const ckR = new Crackler(rng.fork(2))
    const arcL = new ArcNoise(rng.fork(3))
    const arcR = new ArcNoise(rng.fork(4))
    const buzz = new Buzz()
    const gate = new Drift(rng.fork(5), 9, 0.8)
    const fadeIn = 0.004 * SR
    const fadeOut = 0.03 * SR
    const edge = (i: number): number => Math.min(1, i / fadeIn, (n - i) / fadeOut)

    if (mode === 'arc' || mode === 'buzz' || mode === 'spark' || mode === 'static') {
      const wobble = new Drift(rng.fork(6), 1.2, 0.6)
      const hiss = new Svf(2500, 0.8)
      const whistle = new Sine()
      const nz = new Noise(rng.fork(7))
      let whistleF = 0
      let whistleLeft = 0
      for (let i = 0; i < n; i += 1) {
        const g0 = gate.next()
        // 断续：随机的「掉线」，flicker 越大越频繁
        const on = flicker > 0 ? clamp((g0 - flicker * 0.55) * 6, 0, 1) : 1
        const e = edge(i) * (0.75 + 0.25 * wobble.next())
        let l = 0
        let r = 0
        if (mode === 'arc') {
          const a = arcL.next(mains, harsh) * 0.9
          const b = arcR.next(mains, harsh) * 0.9
          const bz = buzz.next(mains * 2 * pitch, harsh) * buzzAmt * 0.45
          const rateK = (200 + 2200 * crackle) * inten
          l = (a + bz + ckL.next(rateK) * 1.3) * on
          r = (b + bz + ckR.next(rateK) * 1.3) * on
        } else if (mode === 'buzz') {
          const bz = buzz.next(mains * 2 * pitch, harsh) * (0.6 + buzzAmt * 0.6)
          const a = arcL.next(mains, harsh * 0.5) * 0.25 * inten
          const rateK = 20 + 300 * crackle * inten
          l = (bz + a + ckL.next(rateK) * 0.6) * (0.6 + 0.4 * on)
          r = (bz + arcR.next(mains, harsh * 0.5) * 0.25 * inten + ckR.next(rateK) * 0.6) * (0.6 + 0.4 * on)
        } else if (mode === 'spark') {
          const rateK = (600 + 3200 * crackle) * inten
          const sz = hiss.highpass(nz.white()) * (0.15 + 0.35 * gate.next()) * inten
          l = (ckL.next(rateK) * 1.5 + sz) * on
          r = (ckR.next(rateK) * 1.5 + sz * 0.9) * on
        } else {
          // 静电 / 收音机：密而轻的噼啪 + 漂移的带通嘶声 + 偶尔一声调谐哨音
          const d = wobble.next()
          hiss.set(900 + d * 3500, 1.2)
          const hs = hiss.bandpass(nz.white()) * 0.35
          if (whistleLeft <= 0 && rng.chance(0.6 / SR)) {
            whistleLeft = Math.round(rng.range(0.15, 0.6) * SR)
            whistleF = rng.range(600, 3200)
          }
          let w = 0
          if (whistleLeft > 0) {
            whistleLeft -= 1
            whistleF *= 1 + rng.bi() * 0.0004
            w = whistle.next(whistleF) * 0.12 * Math.min(1, whistleLeft / (0.05 * SR))
          }
          const rateK = (400 + 2500 * crackle) * inten
          l = (hs + ckL.next(rateK) * 0.9 + w) * on
          r = (hs * 0.9 + ckR.next(rateK) * 0.9 + w) * on
        }
        out.l[i] = l * e
        out.r[i] = r * e
      }
      return out
    }

    if (mode === 'hum') {
      const h1 = new Sine()
      const h2 = new Sine()
      const h3 = new Sine()
      const h4 = new Sine()
      const wob = new Drift(rng.fork(8), 0.6, 0.5)
      const f = mains * 2 * pitch
      for (let i = 0; i < n; i += 1) {
        const w = 0.85 + 0.15 * wob.next()
        const s = h1.next(f) * 0.8 + h2.next(f * 2) * 0.35 * (0.5 + harsh) + h3.next(f * 3) * 0.15 * harsh + h4.next(f * 0.5) * 0.25
        const e = Math.min(1, i / (0.08 * SR), (n - i) / (0.12 * SR)) * w
        const hz = arcL.next(mains, 0.2) * 0.05 * crackle
        out.l[i] = (s * 0.5 + hz) * e
        out.r[i] = (s * 0.5 + hz * 0.8) * e
      }
      return out
    }

    if (mode === 'neon') {
      // 灯管：100Hz 低嗡 + 镇流器毛刺 + 随机闪断（每次亮起都「叮」一下）
      const hum = new Sine()
      const ballast = new Osc('square')
      const lp = new Svf(1500, 0.7)
      let lit = true
      let left = Math.round(rng.range(0.05, 0.3) * SR)
      for (let i = 0; i < n; i += 1) {
        left -= 1
        if (left <= 0) {
          lit = !lit
          left = Math.round((lit ? rng.range(0.03, 0.5) * (1.2 - flicker) : rng.range(0.01, 0.12) * (0.3 + flicker)) * SR)
          if (lit) {
            ring(out, i / SR, rng.range(3200, 5200), 0.05, 0.12 * inten, rng.bi() * 0.3)
            burst(out, rng, i / SR, 0.004, 5000, 1, 0.25 * inten, 0, { t60: 0.003 })
          }
        }
        const g = lit ? 1 : 0.03
        const s = hum.next(mains * 2 * pitch) * 0.5 + lp.lowpass(ballast.next(mains * 2 * pitch)) * 0.18 * (0.5 + harsh)
        const e = edge(i) * g
        const c = ckL.next(lit ? 30 * crackle : 0) * 0.5
        out.l[i] += (s + c) * e
        out.r[i] += (s + c) * e
      }
      return out
    }

    if (mode === 'zap' || mode === 'shock') {
      const zapLen = Math.min(dur, mode === 'zap' ? Math.max(0.12, dur * 0.8) : 0.18)
      fmZap(out, rng, 0, zapLen, 2600 * pitch, 70 * pitch, 0.7 * inten, 1.5 + harsh * 4)
      burst(out, rng, 0, 0.03, 5000, 0.7, 0.8 * inten, 0, { mode: 'hp', t60: 0.02 })
      if (mode === 'shock') {
        // 卡通触电：锯齿嗡声 + 25Hz 的抽搐颤动 + 满屏噼啪
        const sawOsc = new Osc('saw')
        const lp = new Svf(2500, 0.8)
        for (let i = 0; i < n; i += 1) {
          const t = i / SR
          const trem = 0.55 + 0.45 * Math.sin(t * TAU * 24)
          const bz = lp.lowpass(saturate(sawOsc.next(90 * pitch * (1 + 0.03 * Math.sin(t * TAU * 6))), 2 + harsh * 4)) * 0.5
          const e = edge(i) * Math.min(1, t / 0.02)
          const c = ckL.next(1500 * inten)
          const a = arcL.next(mains, harsh) * 0.5
          out.l[i] += (bz * trem + c + a) * e * inten
          out.r[i] += (bz * trem + ckR.next(1500 * inten) + arcR.next(mains, harsh) * 0.5) * e * inten
        }
      } else {
        for (let i = 0; i < n; i += 1) {
          const t = i / SR
          const e = Math.exp(-t / Math.max(0.03, dur * 0.25)) * edge(i)
          out.l[i] += ckL.next(2500 * crackle * inten) * e
          out.r[i] += ckR.next(2500 * crackle * inten) * e
        }
      }
      return out
    }

    if (mode === 'tesla') {
      // 放电脉冲序列：重复频率 = 听到的「音高」，脉冲本身是宽带的爆裂
      const nz = new Noise(rng.fork(9))
      const hp = new Svf(2000, 0.7)
      const res = new Svf(3200, 3)
      const vib = new Drift(rng.fork(10), 3, 0.5)
      const ds = new Downsample()
      let phase = 0
      let env = 0
      for (let i = 0; i < n; i += 1) {
        const r = rate * pitch * (0.92 + 0.16 * vib.next())
        phase += r / SR
        if (phase >= 1) {
          phase -= 1
          if (!rng.chance(flicker * 0.3)) env = 0.6 + 0.4 * rng.next()
        }
        env *= Math.exp(-1 / (0.0009 * SR))
        const x = hp.highpass(nz.white()) * env
        res.process(x)
        let y = x * 1.2 + res.bp * 0.25
        y = crush(saturate(y * (1 + harsh * 3), 1 + harsh * 3), 12 - harsh * 5)
        y = ds.process(y, harsh > 0.6 ? 2 : 1)
        const a = arcL.next(mains, harsh) * 0.35
        const e = edge(i) * inten
        out.l[i] = (y + a + ckL.next(300 * crackle)) * e
        out.r[i] = (y + arcR.next(mains, harsh) * 0.35 + ckR.next(300 * crackle)) * e
      }
      return out
    }

    if (mode === 'short') {
      // 短路：几阵电弧，夹着爆裂的「啪」，最后嗡声掉电
      let t = 0.02
      const bursts: Array<[number, number]> = []
      while (t < dur * 0.8) {
        const len = rng.range(0.04, 0.28)
        bursts.push([t, len])
        t += len + rng.range(0.03, 0.25)
      }
      for (let i = 0; i < n; i += 1) {
        const tt = i / SR
        let on = 0
        for (const [s, len] of bursts) if (tt >= s && tt < s + len) on = Math.min(1, (tt - s) / 0.003, (s + len - tt) / 0.006)
        const hum = buzz.next(mains * 2 * pitch * (1 - 0.5 * clamp((tt - dur * 0.75) / (dur * 0.25), 0, 1)), harsh) * 0.25 * buzzAmt * clamp((dur * 0.95 - tt) / (dur * 0.2), 0, 1)
        const l = arcL.next(mains, harsh) * on + ckL.next((500 + 2500 * crackle) * on) * 1.4
        const r = arcR.next(mains, harsh) * on + ckR.next((500 + 2500 * crackle) * on) * 1.4
        out.l[i] = (l + hum) * inten * edge(i)
        out.r[i] = (r + hum) * inten * edge(i)
      }
      for (const [s] of bursts) {
        if (!rng.chance(0.6)) continue
        thump(out, s, 180, 60, 0.02, 0.12, 0.5 * inten, rng.bi() * 0.4)
        burst(out, rng, s, 0.02, 3500, 0.7, 0.9 * inten, rng.bi() * 0.4, { mode: 'hp', t60: 0.015 })
      }
      return out
    }

    if (mode === 'fence') {
      const period = 1 / Math.max(0.3, Math.min(rate, 4))
      for (let t = 0.02; t < dur - 0.05; t += period) {
        tick(out, t, 0.9 * inten)
        burst(out, rng, t, 0.05, 4000, 0.8, 0.6 * inten, 0, { mode: 'hp', t60: 0.04 })
        fmZap(out, rng, t, 0.06, 1800 * pitch, 300 * pitch, 0.35 * inten, 2 + harsh * 3)
        ring(out, t, rng.range(2500, 4200), 0.06, 0.1 * inten)
      }
      return out
    }

    // powerup / powerdown：嗡声和啸叫一起扫，头 / 尾一声继电器
    const up = mode === 'powerup'
    const whine = new Sine()
    const whine2 = new Sine()
    for (let i = 0; i < n; i += 1) {
      const u = i / n
      const k = up ? u : 1 - u
      const f0 = expLerp(12, mains * 2 * pitch, Math.pow(k, 0.7))
      const fw = expLerp(90, 1900 * pitch, Math.pow(k, 1.1))
      const amp = up ? Math.pow(u, 0.6) : Math.pow(1 - u, 1.2)
      const bz = buzz.next(f0, harsh) * 0.55 * (0.4 + buzzAmt)
      const wh = (whine.next(fw) * 0.3 + whine2.next(fw * 2.01) * 0.08) * (0.3 + 0.7 * k)
      const c = ckL.next(crackle * 400 * k)
      const e = amp * edge(i)
      out.l[i] = (bz + wh + c) * e * inten
      out.r[i] = (bz + wh + ckR.next(crackle * 400 * k)) * e * inten
    }
    // 开关总是先「咔哒」一声，然后电机嗡声才爬升 / 掉落
    const relayAt = 0
    thump(out, relayAt, 160, 70, 0.02, 0.15, 0.7 * inten, 0)
    burst(out, rng, relayAt, 0.01, 3000, 1.2, 0.8 * inten, 0, { t60: 0.008 })
    ring(out, relayAt, 2400, 0.08, 0.15 * inten)
    return out
  }
}
