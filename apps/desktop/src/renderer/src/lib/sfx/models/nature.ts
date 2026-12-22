/**
 * 自然类：雨、雷、火、水、海浪。
 *
 * 做法参照「程序化声音设计」的物理思路（只借思路）：
 * - 水声的核心是**气泡**：一个气泡 = 按指数衰减、音高向上扫的正弦（Minnaert 共振），
 *   频率由半径决定（半径越小越高）。溪流、倒水、下雨、冒泡，都是不同半径分布、不同密度的气泡；
 * - 火的核心是**噼啪**（木料里的气体爆开）+ 低沉的燃烧轰鸣 + 高频嘶声；
 * - 雷是一次近处的爆裂 + 多次滚动的低频轰鸣（声波从云层不同部位先后到达）。
 */
import { Drift, Noise, SR, Svf, TAU, expLerp, framesOf, panGains, stereo, type Stereo } from '../dsp'
import type { Rng } from '../rng'
import type { SfxModel } from '../types'
import { burst, choice, durParam, num, ring, thump } from './kit'

/** 一个气泡：f0 起、幅度按阻尼衰减、音高随时间上扫 */
export function bubble(out: Stereo, t0: number, f0: number, amp: number, pan: number, rise = 0.1): void {
  const start = Math.round(t0 * SR)
  if (start >= out.l.length) return
  const d = 0.043 * f0 + 0.0014 * Math.pow(f0, 1.5)
  const sigma = rise * d
  const len = Math.min(out.l.length - start, Math.round((7 / d) * SR))
  const [gl, gr] = panGains(pan)
  let ph = 0
  for (let k = 0; k < len; k += 1) {
    const t = k / SR
    ph += (f0 * (1 + sigma * t)) / SR
    const y = Math.sin(ph * TAU) * Math.exp(-d * t) * amp * Math.min(1, k / 12)
    out.l[start + k] += y * gl
    out.r[start + k] += y * gr
  }
}

function poissonTimes(rng: Rng, dur: number, rateAt: (t: number) => number, maxEvents = 20000): number[] {
  const times: number[] = []
  let t = 0
  const peak = Math.max(0.001, Math.max(rateAt(0), rateAt(dur * 0.5), rateAt(dur)))
  // 稀疏化采样：按峰值速率撒点，再按当时速率保留
  while (times.length < maxEvents) {
    t += -Math.log(1 - rng.next() * 0.9999) / (peak * 1.2)
    if (t >= dur) break
    if (rng.next() < rateAt(t) / (peak * 1.2)) times.push(t)
  }
  return times
}

export const rain: SfxModel = {
  id: 'rain',
  label: '雨',
  note: '毛毛雨、中雨、暴雨、雨打树叶 / 屋顶 / 窗户 / 雨伞 / 水坑',
  params: [
    durParam(5, 1, 20),
    num('intensity', '雨量', 0, 1, 0.5, { step: 0.01, jitter: 0.08 }),
    choice('surface', '落在', [['ground', '地面'], ['leaves', '树叶'], ['roof', '铁皮屋顶'], ['window', '窗玻璃'], ['umbrella', '雨伞'], ['puddle', '水坑']], 'ground'),
    num('drops', '雨点颗粒', 0, 1, 0.6, { step: 0.01 }),
    num('bed', '底层沙沙', 0, 1, 0.6, { step: 0.01 }),
    num('wind', '风', 0, 1, 0.15, { step: 0.01 })
  ],
  render(p, { rng }) {
    const dur = p.n('dur')
    const n = framesOf(dur)
    const out = stereo(n)
    const inten = p.n('intensity')
    const surface = p.s('surface')
    const nl = new Noise(rng.fork(1))
    const nr = new Noise(rng.fork(2))
    const lpL = new Svf(3000, 0.6)
    const lpR = new Svf(3000, 0.6)
    const hpL = new Svf(250, 0.6)
    const hpR = new Svf(250, 0.6)
    const sway = new Drift(rng.fork(3), 0.25, 0.5)
    const windBp = new Svf(500, 0.7)
    const windD = new Drift(rng.fork(4), 0.2, 0.5)
    const fade = 0.6 * SR
    const bed = p.n('bed')
    const windAmt = p.n('wind')
    for (let i = 0; i < n; i += 1) {
      const s = 0.8 + 0.2 * sway.next()
      const top = 2500 + 6000 * inten
      lpL.set(top, 0.6)
      lpR.set(top * 1.05, 0.6)
      const l = hpL.highpass(lpL.lowpass(nl.pink() * 0.7 + nl.white() * 0.3))
      const r = hpR.highpass(lpR.lowpass(nr.pink() * 0.7 + nr.white() * 0.3))
      const g = bed * (0.15 + 0.85 * Math.pow(inten, 0.8)) * s * Math.min(1, i / fade, (n - i) / fade)
      const wd = windD.next()
      windBp.set(250 + 700 * wd, 0.7)
      const w = windBp.bandpass(nl.pink()) * windAmt * (0.3 + 0.7 * wd) * 0.8
      out.l[i] = l * g * 0.7 + w
      out.r[i] = r * g * 0.7 + w
    }
    const dropsAmt = p.n('drops')
    if (dropsAmt > 0) {
      const rate = (20 + 900 * inten * inten) * dropsAmt
      const times = poissonTimes(rng.fork(5), dur, (t) => rate * Math.min(1, t / 0.5, (dur - t) / 0.5), 9000)
      for (const t of times) {
        const amp = Math.pow(rng.next(), 2.2) * 0.35
        const pan = rng.bi() * 0.9
        switch (surface) {
          case 'leaves':
            burst(out, rng, t, rng.range(0.002, 0.006), rng.range(2000, 6500), rng.range(1, 2.5), amp, pan, { t60: 0.004 })
            break
          case 'roof':
            ring(out, t, rng.range(1800, 5200), rng.range(0.02, 0.08), amp * 0.5, pan)
            burst(out, rng, t, 0.002, 6000, 1, amp * 0.6, pan, { mode: 'hp', t60: 0.0015 })
            break
          case 'window':
            burst(out, rng, t, 0.0015, 7000, 1, amp * 0.8, pan, { mode: 'hp', t60: 0.001 })
            ring(out, t, rng.range(3000, 6500), 0.015, amp * 0.25, pan)
            break
          case 'umbrella':
            burst(out, rng, t, rng.range(0.004, 0.01), rng.range(600, 1600), 1.4, amp * 1.2, pan, { t60: 0.006 })
            break
          case 'puddle':
            bubble(out, t, rng.range(900, 3500), amp * 0.8, pan, rng.range(0.1, 0.4))
            break
          default:
            if (rng.chance(0.35)) bubble(out, t, rng.range(1200, 4000), amp * 0.6, pan, 0.2)
            else burst(out, rng, t, rng.range(0.002, 0.006), rng.range(1500, 5000), 1.2, amp, pan, { t60: 0.004 })
        }
      }
    }
    return out
  }
}

export const thunder: SfxModel = {
  id: 'thunder',
  label: '雷',
  note: '近处炸雷、远处闷雷、滚雷',
  params: [
    durParam(6, 2, 16),
    num('distance', '距离', 0, 1, 0.35, { step: 0.01, jitter: 0.08 }),
    num('crack', '炸裂', 0, 1, 0.6, { step: 0.01 }),
    num('rolls', '滚动次数', 1, 6, 3, { step: 1 }),
    num('rumble', '轰鸣', 0, 1, 0.8, { step: 0.01 })
  ],
  render(p, { rng }) {
    const dur = p.n('dur')
    const n = framesOf(dur)
    const out = stereo(n)
    const far = p.n('distance')
    const crack = p.n('crack') * (1 - far)
    const rolls = Math.max(1, Math.round(p.n('rolls')))
    const nl = new Noise(rng.fork(1))
    const nr = new Noise(rng.fork(2))
    const lpL = new Svf(300, 0.7)
    const lpR = new Svf(300, 0.7)
    const wob = new Drift(rng.fork(3), 4, 0.5)
    const peaks = Array.from({ length: rolls }, (_, k) => ({
      t: k === 0 ? (far > 0.5 ? rng.range(0.1, 0.5) : 0.02) : rng.range(0.4, dur * 0.65),
      a: k === 0 ? 1 : rng.range(0.35, 0.8),
      rise: rng.range(0.08, 0.4) * (1 + far),
      fall: rng.range(0.8, 2.5) * (1 + far * 0.8)
    }))
    const top = expLerp(2500, 280, far)
    for (let i = 0; i < n; i += 1) {
      const t = i / SR
      let env = 0
      for (const pk of peaks) {
        if (t < pk.t) continue
        const x = t - pk.t
        env += pk.a * Math.min(1, x / pk.rise) * Math.exp(-x / pk.fall)
      }
      env *= (0.5 + 0.5 * wob.next()) * Math.min(1, (n - i) / (0.3 * SR))
      lpL.set(top * (0.5 + 0.5 * Math.min(1, env)), 0.7)
      lpR.set(top * 1.1 * (0.5 + 0.5 * Math.min(1, env)), 0.7)
      out.l[i] = lpL.lowpass(nl.brown() * 1.2 + nl.pink() * 0.4) * env * p.n('rumble') * 1.3
      out.r[i] = lpR.lowpass(nr.brown() * 1.2 + nr.pink() * 0.4) * env * p.n('rumble') * 1.3
    }
    if (crack > 0) {
      for (let c = 0; c < 30; c += 1) {
        const t = 0.01 + Math.pow(rng.next(), 2) * 0.35
        burst(out, rng, t, rng.range(0.005, 0.03), rng.range(1500, 7000), 0.8, crack * 0.6 * rng.next(), rng.bi() * 0.6, { t60: 0.02 })
      }
      thump(out, 0.015, 90, 30, 0.1, 1.2, crack * 0.8, 0, { drive: 1.6 })
    }
    return out
  }
}

const FIRE_SIZES: Record<string, { crackle: number; roar: number; hiss: number; pop: number }> = {
  candle: { crackle: 0.5, roar: 0.15, hiss: 0.2, pop: 0 },
  campfire: { crackle: 12, roar: 0.6, hiss: 0.3, pop: 0.2 },
  bonfire: { crackle: 25, roar: 1, hiss: 0.45, pop: 0.35 },
  torch: { crackle: 4, roar: 0.9, hiss: 0.7, pop: 0.05 },
  inferno: { crackle: 45, roar: 1.4, hiss: 0.6, pop: 0.5 }
}

export const fire: SfxModel = {
  id: 'fire',
  label: '火',
  note: '烛火、篝火、熊熊大火、火把呼呼、火灾',
  params: [
    durParam(5, 1, 20),
    choice('size', '火势', [['candle', '烛火'], ['campfire', '篝火'], ['bonfire', '大火堆'], ['torch', '火把'], ['inferno', '火灾']], 'campfire'),
    num('crackle', '噼啪', 0, 2, 1, { step: 0.01, jitter: 0.1 }),
    num('roar', '燃烧轰鸣', 0, 2, 1, { step: 0.01 }),
    num('hiss', '嘶声', 0, 2, 1, { step: 0.01 })
  ],
  render(p, { rng }) {
    const size = FIRE_SIZES[p.s('size')] ?? FIRE_SIZES.campfire
    const dur = p.n('dur')
    const n = framesOf(dur)
    const out = stereo(n)
    const nl = new Noise(rng.fork(1))
    const nr = new Noise(rng.fork(2))
    const roarL = new Svf(300, 0.7)
    const roarR = new Svf(300, 0.7)
    const hissL = new Svf(3000, 0.7)
    const hissR = new Svf(3000, 0.7)
    const lick = new Drift(rng.fork(3), 2.5, 0.5)
    const lick2 = new Drift(rng.fork(4), 7, 0.5)
    const fade = 0.3 * SR
    const roar = size.roar * p.n('roar')
    const hiss = size.hiss * p.n('hiss')
    for (let i = 0; i < n; i += 1) {
      const a = lick.next()
      const b = lick2.next()
      roarL.set(180 + 400 * a, 0.8)
      roarR.set(190 + 400 * a, 0.8)
      const e = Math.min(1, i / fade, (n - i) / fade)
      const rl = roarL.lowpass(nl.brown()) * (0.4 + 0.6 * a) * roar * 1.6
      const rr = roarR.lowpass(nr.brown()) * (0.4 + 0.6 * a) * roar * 1.6
      const hl = hissL.highpass(nl.white()) * Math.pow(b, 2) * hiss * 0.12
      const hr = hissR.highpass(nr.white()) * Math.pow(1 - b, 2) * hiss * 0.12
      out.l[i] = (rl + hl) * e
      out.r[i] = (rr + hr) * e
    }
    const rate = size.crackle * p.n('crackle')
    if (rate > 0) {
      // 噼啪成簇出现：一个大的后面常跟几个小的
      const times = poissonTimes(rng.fork(5), dur, () => rate, 4000)
      for (const t of times) {
        const big = rng.chance(size.pop)
        const amp = big ? rng.range(0.4, 0.8) : Math.pow(rng.next(), 2) * 0.45
        const pan = rng.bi() * 0.7
        burst(out, rng, t, rng.range(0.001, 0.004), rng.range(1500, 6500), rng.range(0.8, 2), amp, pan, { t60: 0.002 })
        if (big) thump(out, t, rng.range(300, 700), 200, 0.005, 0.03, amp * 0.4, pan)
        const tail = rng.int(0, 4)
        for (let k = 0; k < tail; k += 1) burst(out, rng, t + rng.range(0.005, 0.06), 0.002, rng.range(2500, 8000), 1.5, amp * 0.3 * rng.next(), pan + rng.bi() * 0.2, { t60: 0.0015 })
      }
    }
    return out
  }
}

export const water: SfxModel = {
  id: 'water',
  label: '水',
  note: '溪流、河流、冒泡、倒水、水花、水滴、水下、沸腾',
  params: [
    choice('mode', '类型', [['stream', '溪流'], ['river', '河流'], ['bubbles', '冒泡'], ['pour', '倒水'], ['splash', '水花'], ['drip', '水滴'], ['underwater', '水下'], ['boil', '沸腾']], 'stream'),
    durParam(4, 0.2, 20),
    num('density', '密度', 0, 1, 0.5, { step: 0.01, jitter: 0.1 }),
    num('size', '气泡大小', 0, 1, 0.5, { step: 0.01, jitter: 0.08, hint: '越大越低沉' }),
    num('flow', '水流底噪', 0, 1, 0.5, { step: 0.01 }),
    num('drips', '滴数', 1, 12, 1, { step: 1, only: ['drip'] })
  ],
  render(p, { rng }) {
    const mode = p.s('mode')
    const dur = p.n('dur')
    const n = framesOf(dur + 0.2)
    const out = stereo(n)
    const density = p.n('density')
    const size = p.n('size')
    const flow = p.n('flow')
    // 半径 → 频率：size 0 = 小气泡（3–5kHz），1 = 大气泡（200–600Hz）
    const fLo = expLerp(2000, 180, size)
    const fHi = expLerp(5500, 700, size)
    const bedNoise = (lpHz: number, amount: number, amFreq: number): void => {
      if (amount <= 0) return
      const nl = new Noise(rng.fork(11))
      const nr = new Noise(rng.fork(12))
      const lpL = new Svf(lpHz, 0.6)
      const lpR = new Svf(lpHz * 1.1, 0.6)
      const d = new Drift(rng.fork(13), amFreq, 0.5)
      const nd = framesOf(dur)
      const fade = Math.min(0.4, dur * 0.2) * SR
      for (let i = 0; i < nd; i += 1) {
        const e = Math.min(1, i / fade, (nd - i) / fade) * (0.6 + 0.4 * d.next()) * amount
        out.l[i] += lpL.lowpass(nl.pink()) * e * 0.6
        out.r[i] += lpR.lowpass(nr.pink()) * e * 0.6
      }
    }
    if (mode === 'drip') {
      const drips = Math.max(1, Math.round(p.n('drips')))
      for (let k = 0; k < drips; k += 1) {
        const t = k * (dur / drips) + rng.range(0, 0.05)
        const f = rng.range(1100, 2300) * expLerp(1.4, 0.6, size)
        bubble(out, t, f, 0.6, rng.bi() * 0.2, rng.range(0.6, 1.2))
        burst(out, rng, t, 0.002, 6000, 1, 0.12, 0, { mode: 'hp', t60: 0.0015 })
      }
      return out
    }
    if (mode === 'underwater') {
      const nl = new Noise(rng.fork(1))
      const lp = new Svf(260, 0.8)
      const d = new Drift(rng.fork(2), 0.4, 0.5)
      const nd = framesOf(dur)
      for (let i = 0; i < nd; i += 1) {
        const e = Math.min(1, i / (0.5 * SR), (nd - i) / (0.5 * SR)) * (0.5 + 0.5 * d.next())
        const y = lp.lowpass(nl.brown()) * e * 1.5
        out.l[i] += y
        out.r[i] += y * 0.95
      }
      const times = poissonTimes(rng.fork(3), dur, () => 3 + 12 * density, 400)
      for (const t of times) bubble(out, t, rng.range(180, 600), 0.15 * rng.next(), rng.bi() * 0.5, 0.25)
      return out
    }
    if (mode === 'splash') {
      burst(out, rng, 0, 0.35, 2600, 0.6, 0.8, -0.2, { mode: 'lp', t60: 0.25, attack: 0.004 })
      burst(out, rng, 0.002, 0.35, 2900, 0.6, 0.8, 0.2, { mode: 'lp', t60: 0.22, attack: 0.004 })
      thump(out, 0, 180, 90, 0.02, 0.12, 0.35, 0)
      const times = poissonTimes(rng.fork(4), Math.min(dur, 1.2), (t) => 240 * Math.exp(-t / 0.3) * (0.4 + density), 800)
      for (const t of times) bubble(out, t + 0.01, rng.range(fLo, fHi), 0.2 * Math.pow(rng.next(), 1.5), rng.bi() * 0.8, rng.range(0.1, 0.5))
      return out
    }
    if (mode === 'pour') {
      // 倒水：腔体共鸣随水位升高（带通中心往上走）+ 密集的小气泡
      const nl = new Noise(rng.fork(5))
      const bp = new Svf(300, 4)
      const nd = framesOf(dur)
      for (let i = 0; i < nd; i += 1) {
        const u = i / nd
        bp.set(expLerp(280, 1600, u), 5)
        const e = Math.min(1, u / 0.05, (1 - u) / 0.05)
        const y = bp.bandpass(nl.white()) * e * 0.35
        out.l[i] += y
        out.r[i] += y
      }
      const times = poissonTimes(rng.fork(6), dur, () => 150 + 400 * density, 4000)
      for (const t of times) bubble(out, t, rng.range(fLo, fHi) * (1 + t / dur), 0.12 * rng.next(), rng.bi() * 0.4, 0.3)
      bedNoise(3000, flow * 0.6, 3)
      return out
    }
    const cfg: Record<string, { rate: number; lp: number; am: number; amp: number }> = {
      stream: { rate: 90, lp: 2500, am: 1.5, amp: 0.14 },
      river: { rate: 260, lp: 1400, am: 0.6, amp: 0.1 },
      bubbles: { rate: 9, lp: 800, am: 0.5, amp: 0.4 },
      boil: { rate: 70, lp: 3500, am: 5, amp: 0.2 }
    }
    const c = cfg[mode] ?? cfg.stream
    bedNoise(c.lp, flow, c.am)
    const rate = c.rate * (0.3 + 1.4 * density)
    const times = poissonTimes(rng.fork(7), dur, (t) => rate * Math.min(1, t / 0.2, (dur - t) / 0.2), 12000)
    for (const t of times) {
      const f = mode === 'bubbles' ? rng.range(fLo * 0.3, fLo) : rng.range(fLo, fHi)
      bubble(out, t, f, c.amp * Math.pow(rng.next(), 1.3), rng.bi() * 0.85, mode === 'bubbles' ? 0.35 : 0.1)
    }
    return out
  }
}

export const waves: SfxModel = {
  id: 'waves',
  label: '海浪',
  note: '海浪拍岸、潮水涌动、海边环境',
  params: [
    durParam(8, 3, 30),
    num('size', '浪大小', 0, 1, 0.5, { step: 0.01, jitter: 0.08 }),
    num('period', '浪间隔', 2, 10, 4.5, { step: 0.1, unit: 's', jitter: 0.1 }),
    num('fizz', '白沫退去', 0, 1, 0.6, { step: 0.01 })
  ],
  render(p, { rng }) {
    const dur = p.n('dur')
    const n = framesOf(dur)
    const out = stereo(n)
    const size = p.n('size')
    const period = p.n('period')
    const fizz = p.n('fizz')
    const nl = new Noise(rng.fork(1))
    const nr = new Noise(rng.fork(2))
    const lpL = new Svf(500, 0.6)
    const lpR = new Svf(500, 0.6)
    const hpL = new Svf(2500, 0.7)
    const hpR = new Svf(2500, 0.7)
    const starts: number[] = []
    for (let t = rng.range(-period * 0.6, 0); t < dur; t += period * rng.range(0.8, 1.25)) starts.push(t)
    for (let i = 0; i < n; i += 1) {
      const t = i / SR
      let swell = 0
      let wash = 0
      for (const s of starts) {
        const x = t - s
        if (x < 0 || x > period * 2) continue
        const crash = period * 0.42
        swell += x < crash ? Math.pow(x / crash, 2) : Math.exp(-(x - crash) / (period * 0.3))
        wash += x < crash ? 0 : Math.exp(-(x - crash) / (period * 0.45)) * Math.min(1, (x - crash) / 0.3)
      }
      const cut = 300 + 3500 * Math.min(1, swell) * (0.5 + size * 0.5)
      lpL.set(cut, 0.6)
      lpR.set(cut * 1.08, 0.6)
      const e = Math.min(1, t / 0.8, (dur - t) / 0.8)
      const body = (0.35 + 0.65 * size) * swell
      out.l[i] = (lpL.lowpass(nl.pink() * 0.8 + nl.brown() * 0.6) * body + hpL.highpass(nl.white()) * wash * fizz * 0.12) * e
      out.r[i] = (lpR.lowpass(nr.pink() * 0.8 + nr.brown() * 0.6) * body + hpR.highpass(nr.white()) * wash * fizz * 0.12) * e
    }
    return out
  }
}
