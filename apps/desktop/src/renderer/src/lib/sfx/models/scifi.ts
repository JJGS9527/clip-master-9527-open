/**
 * 科幻类：激光（laser）+ 科幻环境与界面（scifi）。
 *
 * 激光「piu」的本质是高调制指数 FM 的快速下滑：调制指数随时间掉下来，
 * 于是声音从刺耳的金属嘶声迅速收成一个圆的下滑音。连发就是多次触发。
 */
import { Drift, Noise, Osc, Phaser, SR, Sine, Svf, TAU, crush, expLerp, framesOf, panGains, saturate, smooth01, stereo } from '../dsp'
import type { SfxModel } from '../types'
import { burst, chirp, choice, durParam, num, ring, thump } from './kit'

export const laser: SfxModel = {
  id: 'laser',
  label: '激光',
  note: '激光枪 piu、爆能枪、持续光束、蓄力炮、电音扫射',
  params: [
    choice('kind', '类型', [['pew', 'piu 一枪'], ['blaster', '爆能枪'], ['beam', '持续光束'], ['cannon', '蓄力炮'], ['sweep', '电音扫射']], 'pew'),
    num('shot', '单发长度', 0.04, 2, 0.22, { step: 0.01, unit: 's', jitter: 0.08 }),
    num('shots', '连发', 1, 12, 1, { step: 1 }),
    num('gap', '连发间隔', 0.03, 0.6, 0.1, { step: 0.01, unit: 's' }),
    num('from', '起始频率', 200, 8000, 2400, { log: true, unit: 'Hz', jitter: 0.06 }),
    num('to', '结束频率', 30, 4000, 180, { log: true, unit: 'Hz', jitter: 0.06 }),
    num('ratio', 'FM 比例', 0.5, 5, 1.5, { step: 0.01 }),
    num('index', '金属感', 0, 12, 5, { step: 0.1 }),
    num('noise', '噪声', 0, 1, 0.15, { step: 0.01 }),
    num('drive', '失真', 1, 8, 2, { step: 0.1 })
  ],
  render(p, { rng }) {
    const kind = p.s('kind')
    const shot = p.n('shot')
    const shots = Math.max(1, Math.round(p.n('shots')))
    const gap = p.n('gap')
    const dur = (shots - 1) * (shot + gap) + shot + (kind === 'cannon' ? 0.8 : 0.1)
    const out = stereo(framesOf(dur))
    const from = p.n('from')
    const to = p.n('to')
    const ratio = p.n('ratio')
    const index = p.n('index')
    const noiseAmt = p.n('noise')
    const drive = p.n('drive')
    const nz = new Noise(rng.fork(1))
    for (let s = 0; s < shots; s += 1) {
      const t0 = s * (shot + gap)
      const start = Math.round(t0 * SR)
      const len = Math.round(shot * SR)
      const pan = shots > 1 ? rng.bi() * 0.3 : 0
      const [gl, gr] = panGains(pan)
      let pc = rng.next()
      let pm = rng.next()
      const hp = new Svf(2000, 0.7)
      const flangeLfo = rng.range(8, 14)
      for (let k = 0; k < len; k += 1) {
        const i = start + k
        if (i >= out.l.length) break
        const u = k / len
        let f: number
        let env: number
        if (kind === 'beam') {
          f = from * (1 + 0.04 * Math.sin(u * shot * TAU * 6))
          env = Math.min(1, u / 0.05) * Math.min(1, (1 - u) / 0.1) * (0.75 + 0.25 * Math.sin(u * shot * TAU * flangeLfo))
        } else if (kind === 'sweep') {
          f = expLerp(from, to, 0.5 - 0.5 * Math.cos(u * TAU))
          env = Math.min(1, u / 0.02) * Math.min(1, (1 - u) / 0.05)
        } else {
          f = expLerp(from, to, Math.pow(u, kind === 'cannon' ? 1.4 : 0.45))
          env = Math.min(1, k / (0.0006 * SR)) * Math.pow(1 - u, kind === 'blaster' ? 1.8 : 1.2)
        }
        pc += f / SR
        pm += (f * ratio) / SR
        const idx = kind === 'beam' ? index * 0.5 : index * Math.pow(1 - u, 1.5) + 0.3
        let y = Math.sin(pc * TAU + idx * Math.sin(pm * TAU))
        if (noiseAmt > 0) y += hp.highpass(nz.white()) * noiseAmt * (kind === 'blaster' ? 1.2 : 0.6) * Math.pow(1 - u, 3)
        y = saturate(y * env, drive)
        out.l[i] += y * gl * 0.6
        out.r[i] += y * gr * 0.6
      }
      if (kind === 'blaster') burst(out, rng, t0, 0.03, 3000, 0.7, 0.4, pan, { t60: 0.02 })
    }
    if (kind === 'cannon') thump(out, shot * 0.95, 110, 35, 0.08, 0.7, 0.7, 0, { drive: 2 })
    return out
  }
}

export const scifi: SfxModel = {
  id: 'scifi',
  label: '科幻',
  note: '能量启动 / 关闭、力场、电脑运算、数据传输、跃迁、扫描、全息界面、科幻警报、外星信号、声呐雷达',
  params: [
    choice('mode', '类型', [
      ['powerup', '能量启动'], ['powerdown', '能量关闭'], ['forcefield', '力场嗡鸣'], ['computer', '电脑运算'],
      ['data', '数据传输'], ['warp', '跃迁'], ['scanner', '扫描'], ['hologram', '全息界面'], ['alarm', '科幻警报'],
      ['alien', '外星信号'], ['sonar', '声呐 / 雷达']
    ], 'powerup'),
    durParam(1.5, 0.1, 12),
    num('pitch', '音高倍数', 0.25, 4, 1, { step: 0.01, jitter: 0.05 }),
    num('rate', '节奏 / 调制速度', 0.2, 40, 8, { log: true, unit: 'Hz' }),
    num('grit', '数码颗粒', 0, 1, 0.3, { step: 0.01 }),
    num('width', '空间宽度', 0, 1, 0.6, { step: 0.01 })
  ],
  render(p, { rng }) {
    const mode = p.s('mode')
    const dur = p.n('dur')
    const n = framesOf(dur)
    const out = stereo(n)
    const pitch = p.n('pitch')
    const rate = p.n('rate')
    const grit = p.n('grit')
    const width = p.n('width')
    const edge = (i: number): number => Math.min(1, i / (0.004 * SR), (n - i) / (0.02 * SR))
    if (mode === 'powerup' || mode === 'powerdown' || mode === 'warp') {
      const up = mode !== 'powerdown'
      const saw = new Osc('saw')
      const sq = new Osc('square')
      const lp = new Svf(500, 2)
      const nz = new Noise(rng.fork(1))
      const nb = new Svf(1000, 1)
      const ph = new Phaser(8, 0.6)
      let trem = 0
      for (let i = 0; i < n; i += 1) {
        const u = i / n
        const k = up ? u : 1 - u
        const f = expLerp(45 * pitch, (mode === 'warp' ? 1400 : 900) * pitch, Math.pow(k, 1.3))
        trem += (2 + 28 * k * k) / SR
        const tm = 0.55 + 0.45 * Math.sin(trem * TAU)
        lp.set(expLerp(300, 7000, k), 2.5)
        let y = lp.lowpass(saw.next(f) * 0.6 + sq.next(f * 1.005) * 0.3) * tm
        nb.set(expLerp(400, 8000, k), 1.2)
        y += nb.bandpass(nz.white()) * 0.25 * k
        if (mode === 'warp') y = ph.process(y, 300 + 3000 * k)
        const env = (up ? Math.pow(u, 0.7) : Math.pow(1 - u, 1.1)) * edge(i)
        out.l[i] = y * env * 0.7
        out.r[i] = y * env * 0.7
      }
      if (mode === 'warp') thump(out, Math.max(0, dur - 0.05), 80, 30, 0.1, 0.8, 0.8, 0, { drive: 1.8 })
      else if (up) ring(out, Math.max(0, dur - 0.02), 1800 * pitch, 0.3, 0.2)
      return out
    }
    if (mode === 'forcefield') {
      const car = new Sine()
      const mod = new Sine()
      const nz = new Noise(rng.fork(2))
      const hp = new Svf(4000, 0.7)
      const ph = new Phaser(4, 0.5)
      const d = new Drift(rng.fork(3), 0.5, 0.5)
      for (let i = 0; i < n; i += 1) {
        const t = i / SR
        const dv = d.next()
        const y = Math.sin(car.phase * TAU + (1.5 + dv) * mod.next(110 * pitch * 2.004)) * 0.35
        car.next(110 * pitch)
        const hiss = hp.highpass(nz.white()) * 0.03
        const z = ph.process(y + hiss, 500 + 1500 * (0.5 + 0.5 * Math.sin(t * TAU * 0.3)))
        const e = Math.min(1, t / 0.2, (dur - t) / 0.3)
        out.l[i] = z * e
        out.r[i] = (z * (1 - width * 0.5) + y * width * 0.3) * e
      }
      return out
    }
    if (mode === 'computer' || mode === 'data' || mode === 'hologram') {
      const osc = new Osc(mode === 'hologram' ? 'sine' : 'square', 0, 0.5)
      const tones = [1046, 1318, 1568, 1760, 2093, 2637, 3136].map((f) => f * pitch)
      let left = 0
      let f = tones[0]
      let on = true
      const nz = new Noise(rng.fork(4))
      for (let i = 0; i < n; i += 1) {
        left -= 1
        if (left <= 0) {
          if (mode === 'data') {
            // FSK：两个频率快速切换（1200 / 2200Hz 那种调制解调器声）
            f = (rng.chance(0.5) ? 1200 : 2200) * pitch
            left = Math.round(SR / Math.max(20, rate * 12))
            on = true
          } else {
            f = rng.pick(tones)
            on = rng.chance(mode === 'hologram' ? 0.6 : 0.75)
            left = Math.round(rng.range(0.03, 0.11) * SR * (8 / Math.max(1, rate)))
            if (mode === 'hologram' && on) ring(out, i / SR, f * 2, 0.25, 0.08, rng.bi() * width)
          }
        }
        let y = on ? osc.next(f) * (mode === 'hologram' ? 0.12 : 0.1) : 0
        if (grit > 0) y = crush(y + (rng.chance(grit * 0.002) ? nz.white() * 0.3 : 0), 16 - grit * 10)
        const e = edge(i)
        out.l[i] += y * e
        out.r[i] += y * e * (1 - width * 0.3)
      }
      return out
    }
    if (mode === 'scanner') {
      const s = new Sine()
      const s2 = new Sine()
      for (let i = 0; i < n; i += 1) {
        const t = i / SR
        const tri = Math.abs(((t * rate * 0.25) % 1) * 2 - 1)
        const f = expLerp(600 * pitch, 2400 * pitch, tri)
        const am = 0.6 + 0.4 * Math.sin(t * TAU * rate * 2)
        const y = (s.next(f) * 0.25 + s2.next(f * 1.5) * 0.08) * am * edge(i)
        const [gl, gr] = panGains((tri * 2 - 1) * width)
        out.l[i] = y * gl
        out.r[i] = y * gr
      }
      return out
    }
    if (mode === 'alarm') {
      const sq = new Osc('square')
      const lp = new Svf(3500, 0.8)
      for (let i = 0; i < n; i += 1) {
        const t = i / SR
        const cyc = (t * (rate / 8)) % 1
        const f = expLerp(420 * pitch, 980 * pitch, smooth01(cyc / 0.8))
        const env = cyc < 0.85 ? 1 : 0
        const y = lp.lowpass(sq.next(f)) * 0.3 * env * edge(i)
        out.l[i] = y
        out.r[i] = y
      }
      return out
    }
    if (mode === 'sonar') {
      const pings = Math.max(1, Math.round(dur * (rate / 8)))
      for (let k = 0; k < pings; k += 1) {
        const t = (k * dur) / pings
        chirp(out, t, 1450 * pitch, 1400 * pitch, 0.12, 0.45, 0, { attack: 0.004, release: 0.06 })
        // 回波：越来越轻、越来越远
        for (let e = 1; e <= 4; e += 1) chirp(out, t + e * 0.18, 1450 * pitch, 1400 * pitch, 0.12, 0.45 * Math.pow(0.45, e), (e % 2 ? 1 : -1) * width * 0.6, { attack: 0.01, release: 0.06 })
      }
      return out
    }
    // alien：环形调制 + 随机音高的共振峰「说话」
    const src = new Osc('pulse', 0, 0.25)
    const ringOsc = new Sine()
    const f1 = new Svf(700, 6)
    const f2 = new Svf(1600, 6)
    const d1 = new Drift(rng.fork(5), rate * 0.6, 0.5)
    const d2 = new Drift(rng.fork(6), rate * 0.9, 0.5)
    const dp = new Drift(rng.fork(7), rate * 0.4, 0.5)
    for (let i = 0; i < n; i += 1) {
      const pv = dp.next()
      const x = src.next((140 + 260 * pv) * pitch)
      f1.set(300 + 900 * d1.next(), 6)
      f2.set(1000 + 1800 * d2.next(), 6)
      const v = f1.bandpass(x) + f2.bandpass(x) * 0.7
      const y = v * ringOsc.next((60 + 200 * pv) * pitch) * 0.5 * edge(i)
      out.l[i] = y
      out.r[i] = y * (1 - width * 0.4)
    }
    return out
  }
}
