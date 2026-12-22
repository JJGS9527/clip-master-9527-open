/**
 * 氛围与处理类：铺底（drone）、重音刺（stinger）、镲片（cymbal）、磁带 / 唱片（tape）、
 * 数码故障（glitch）、哨子（whistle）、破碎（shatter）。
 *
 * 磁带停转、倒带、搓碟这类声音的本质是「一段音乐被变速读出来」：
 * 这里先用自己的零件合成一小段鼓点 + 和弦当素材，再按速度曲线逐样本读它（音高随速度一起变），
 * 所以停转时的「呜——」是真实的变速下滑，而不是一条假装的下滑正弦。
 */
import { Downsample, Drift, Noise, Osc, SR, Sine, Svf, TAU, crush, expLerp, framesOf, midiToHz, panGains, saturate, smooth01, stereo, type Stereo } from '../dsp'
import type { Rng } from '../rng'
import type { SfxModel } from '../types'
import { MATERIALS } from './impact'
import { burst, choice, durParam, num, ring, strike, thump, tick } from './kit'

// ── 铺底 ────────────────────────────────────────────────────────────────

export const drone: SfxModel = {
  id: 'drone',
  label: '氛围铺底',
  note: '低频压迫、悬疑拉弦、恐怖、太空氛围、心跳式脉冲',
  params: [
    choice('mode', '类型', [['drone', '低频逼近'], ['tension', '悬疑拉弦'], ['horror', '恐怖'], ['space', '太空 / 梦幻'], ['suspense', '脉冲悬疑']], 'drone'),
    durParam(5, 0.5, 30),
    num('root', '主音', 30, 400, 55, { log: true, unit: 'Hz', jitter: 0.03 }),
    num('bright', '亮度', 0, 1, 0.35, { step: 0.01 }),
    num('motion', '流动感', 0, 1, 0.5, { step: 0.01 }),
    num('dissonance', '不协和', 0, 1, 0.3, { step: 0.01 }),
    num('swell', '渐强', 0, 1, 0.6, { step: 0.01, hint: '0 = 一直一样响，1 = 从无到有慢慢压上来' }),
    num('bpm', '脉冲速度', 40, 180, 90, { unit: 'BPM', only: ['suspense'] })
  ],
  render(p, { rng }) {
    const mode = p.s('mode')
    const dur = p.n('dur')
    const n = framesOf(dur)
    const out = stereo(n)
    const root = p.n('root')
    const bright = p.n('bright')
    const motion = p.n('motion')
    const dis = p.n('dissonance')
    const swell = p.n('swell')
    const env = (i: number): number => {
      const u = i / n
      const rise = swell > 0 ? Math.pow(Math.min(1, u / Math.max(0.05, swell * 0.8)), 1.5) : 1
      return rise * Math.min(1, i / (0.05 * SR), (n - i) / (Math.min(0.8, dur * 0.2) * SR))
    }
    const nl = new Noise(rng.fork(1))
    const nr = new Noise(rng.fork(2))
    if (mode === 'drone' || mode === 'horror') {
      // 一组失谐锯齿（主音、五度 / 三全音、八度），低通在慢慢游走
      const intervals = mode === 'horror' ? [0, 1, 6, 12, 13] : [0, dis > 0.5 ? 6 : 7, 12, 19]
      const voices = intervals.flatMap((st, k) =>
        [-1, 1].map((side) => ({ o: new Osc('saw', rng.next()), f: root * Math.pow(2, st / 12) * (1 + side * (0.002 + dis * 0.006)), side, g: 1 / (1 + k * 0.6) }))
      )
      const lpL = new Svf(300, 1.2)
      const lpR = new Svf(300, 1.2)
      const dl = new Drift(rng.fork(3), 0.1 + motion * 0.5, 0.5)
      const dr = new Drift(rng.fork(4), 0.1 + motion * 0.5, 0.5)
      const bend = new Drift(rng.fork(5), 0.08, 0.5)
      const rum = new Svf(80, 0.7)
      const screech = [new Sine(), new Sine()]
      for (let i = 0; i < n; i += 1) {
        const e = env(i)
        const b = mode === 'horror' ? 1 - 0.04 * smooth01(i / n) + 0.01 * (bend.next() - 0.5) : 1
        let l = 0
        let r = 0
        for (const v of voices) {
          const s = v.o.next(v.f * b) * v.g
          if (v.side < 0) l += s
          else r += s
        }
        const top = root * (3 + 20 * bright)
        lpL.set(top * (0.5 + dl.next()), 1.3)
        lpR.set(top * (0.5 + dr.next()), 1.3)
        const rumble = rum.lowpass(nl.brown()) * 0.8
        let sl = lpL.lowpass(l) * 0.35 + rumble
        let sr = lpR.lowpass(r) * 0.35 + rum.lowpass(nr.brown()) * 0.2 + rumble * 0.8
        if (mode === 'horror') {
          // 远处的金属尖啸（慢颤音的高音簇）
          const t = i / SR
          const sc = (screech[0].next(2350 * (1 + 0.01 * Math.sin(t * TAU * 5.2))) + screech[1].next(2490 * (1 + 0.012 * Math.sin(t * TAU * 4.7)))) * 0.025 * dis * smooth01((i / n - 0.3) / 0.5)
          sl += sc
          sr += sc
        }
        out.l[i] = sl * e
        out.r[i] = sr * e
      }
      return out
    }
    if (mode === 'tension') {
      // 弦乐簇：几条相差半音的「弓弦」（锯齿过琴身共振峰 + 弓噪），带颤弓
      const cluster = [0, 1, 3, 4, 6].slice(0, 3 + Math.round(dis * 2))
      const base = root * 4
      const strings = cluster.map((st, k) => ({ o: new Osc('saw', rng.next()), f: base * Math.pow(2, st / 12), pan: ((k / Math.max(1, cluster.length - 1)) * 2 - 1) * 0.7 }))
      const bodyL = [new Svf(300, 2), new Svf(1050, 2.5), new Svf(2600, 3)]
      const bodyR = [new Svf(310, 2), new Svf(1100, 2.5), new Svf(2700, 3)]
      const bowL = new Svf(2500, 0.8)
      const bowR = new Svf(2500, 0.8)
      const vib = new Drift(rng.fork(6), 5, 0.5)
      let trem = 0
      for (let i = 0; i < n; i += 1) {
        const t = i / SR
        const e = env(i)
        const rate = 7 + motion * 8 + 4 * (i / n)
        trem += rate / SR
        const tm = 1 - 0.55 * motion * (0.5 + 0.5 * Math.sin(trem * TAU))
        let l = 0
        let r = 0
        const vb = 1 + 0.004 * (vib.next() - 0.5)
        for (const s of strings) {
          const y = s.o.next(s.f * vb * (1 + 0.002 * Math.sin(t * TAU * 5.5)))
          const [gl, gr] = panGains(s.pan)
          l += y * gl
          r += y * gr
        }
        let bl = 0
        let br = 0
        for (let k = 0; k < 3; k += 1) {
          bl += bodyL[k].bandpass(l) * (1 - k * 0.25)
          br += bodyR[k].bandpass(r) * (1 - k * 0.25)
        }
        const bow = 0.06 + bright * 0.1
        bl += bowL.bandpass(nl.white()) * bow
        br += bowR.bandpass(nr.white()) * bow
        out.l[i] = bl * 0.3 * tm * e
        out.r[i] = br * 0.3 * tm * e
      }
      return out
    }
    if (mode === 'space') {
      const chord = [0, 7, 11, 14, 19]
      const voices = chord.flatMap((st) => [0.997, 1.003].map((d) => ({ o: new Osc('tri', rng.next()), f: root * 2 * Math.pow(2, st / 12) * d })))
      const lp = new Svf(900, 0.8)
      const lp2 = new Svf(900, 0.8)
      const d = new Drift(rng.fork(7), 0.15 + motion * 0.3, 0.5)
      for (let i = 0; i < n; i += 1) {
        const e = env(i)
        let l = 0
        let r = 0
        voices.forEach((v, k) => {
          const s = v.o.next(v.f)
          if (k % 2) r += s
          else l += s
        })
        const cut = 500 + 3500 * bright * (0.4 + 0.6 * d.next())
        lp.set(cut, 0.9)
        lp2.set(cut * 1.1, 0.9)
        out.l[i] = lp.lowpass(l) * 0.14 * e
        out.r[i] = lp2.lowpass(r) * 0.14 * e
      }
      // 星点：偶尔一颗高八度的晶莹颗粒
      for (let t = 0.3; t < dur - 0.3; t += rng.range(0.25, 0.9) / (0.3 + motion)) {
        ring(out, t, root * 8 * Math.pow(2, rng.pick([0, 7, 12, 14, 19]) / 12), rng.range(0.6, 1.4), 0.05 * env(Math.round(t * SR)), rng.bi() * 0.8)
      }
      return out
    }
    // suspense：低音脉冲（像心跳）+ 一条高音长音
    const beat = 60 / p.n('bpm')
    const high = new Sine()
    const high2 = new Sine()
    for (let t = 0.02; t < dur - 0.05; t += beat) {
      const e = env(Math.round(t * SR))
      thump(out, t, root * 2, root * 1.6, 0.05, 0.28, 0.7 * e, 0, { attack: 0.01 })
      thump(out, t + beat * 0.28, root * 2, root * 1.6, 0.05, 0.2, 0.45 * e, 0, { attack: 0.01 })
    }
    for (let i = 0; i < n; i += 1) {
      const e = env(i)
      const y = (high.next(root * 16 * (1 + dis * 0.059)) * 0.03 + high2.next(root * 16.02) * 0.03) * e * (0.5 + bright)
      out.l[i] += y
      out.r[i] += y * 0.9
    }
    return out
  }
}

// ── 重音刺 ──────────────────────────────────────────────────────────────

export const stinger: SfxModel = {
  id: 'stinger',
  label: '重音刺',
  note: '不协和重击、突然一顿、揭晓、恐怖惊吓、戏剧性和弦',
  params: [
    choice('mode', '类型', [['sting', '不协和重击'], ['shock', '突然一顿'], ['reveal', '揭晓（明亮）'], ['scare', '惊吓'], ['drama', '戏剧和弦']], 'sting'),
    durParam(2.2, 0.3, 8),
    num('root', '主音', 40, 300, 73, { log: true, unit: 'Hz', jitter: 0.03 }),
    num('bright', '亮度', 0, 1, 0.5, { step: 0.01 }),
    num('hit', '低频冲击', 0, 1, 0.7, { step: 0.01 }),
    num('air', '镲片 / 空气', 0, 1, 0.4, { step: 0.01 })
  ],
  render(p, { rng }) {
    const mode = p.s('mode')
    const dur = p.n('dur')
    const n = framesOf(dur)
    const out = stereo(n)
    const root = p.n('root')
    const bright = p.n('bright')
    const chords: Record<string, number[]> = {
      sting: [0, 1, 6, 11, 12, 13, 18],
      shock: [0, 6, 12, 13],
      reveal: [0, 7, 12, 16, 19, 24],
      scare: [0, 1, 2, 12, 13, 25],
      drama: [0, 3, 7, 12, 15, 19]
    }
    const chord = chords[mode] ?? chords.sting
    const shockPre = mode === 'shock' ? 0.28 : 0
    const voices = chord.flatMap((st) => [0.996, 1.004].map((d) => ({ o: new Osc('saw', rng.next()), f: root * 2 * Math.pow(2, st / 12) * d })))
    const lpL = new Svf(3000, 1)
    const lpR = new Svf(3000, 1)
    const nl = new Noise(rng.fork(1))
    const suck = new Svf(800, 0.8)
    const start = Math.round(shockPre * SR)
    for (let i = 0; i < n; i += 1) {
      const t = i / SR
      if (mode === 'shock' && i < start) {
        // 反向吸入：噪声从无到有、越来越亮，戛然停在重击前
        const u = i / start
        suck.set(expLerp(300, 6000, u), 0.9)
        const y = suck.bandpass(nl.white()) * Math.pow(u, 2.5) * 0.9
        out.l[i] = y
        out.r[i] = y
        continue
      }
      const lt = t - shockPre
      const decay = mode === 'shock' ? 0.35 : dur * 0.55
      const e = Math.min(1, lt / 0.004) * Math.exp(-lt / decay) * Math.min(1, (n - i) / (0.05 * SR))
      let l = 0
      let r = 0
      voices.forEach((v, k) => {
        const s = v.o.next(v.f)
        if (k % 2) r += s
        else l += s
      })
      const cut = expLerp(900 + 9000 * bright, 400, Math.min(1, lt / (decay * 1.5)))
      lpL.set(cut, 1.1)
      lpR.set(cut * 1.05, 1.1)
      const g = 0.32 / Math.sqrt(voices.length / 2)
      out.l[i] = saturate(lpL.lowpass(l) * g, 1.6) * e
      out.r[i] = saturate(lpR.lowpass(r) * g, 1.6) * e
    }
    if (p.n('hit') > 0) thump(out, shockPre, root * 1.2, root * 0.5, 0.08, mode === 'shock' ? 0.4 : 1.1, p.n('hit') * 0.9, 0, { drive: 1.8 })
    if (p.n('air') > 0) {
      burst(out, rng, shockPre, Math.min(dur - shockPre, 1.6), 6000, 0.6, p.n('air') * 0.4, -0.3, { mode: 'hp', t60: mode === 'shock' ? 0.2 : 1.2 })
      burst(out, rng, shockPre + 0.002, Math.min(dur - shockPre, 1.6), 6500, 0.6, p.n('air') * 0.4, 0.3, { mode: 'hp', t60: mode === 'shock' ? 0.2 : 1.1 })
    }
    if (mode === 'scare') {
      // 小提琴式的尖叫滑音
      const s = new Osc('saw')
      const bp = new Svf(3000, 3)
      const len = Math.min(n, Math.round(0.9 * SR))
      for (let k = 0; k < len; k += 1) {
        const u = k / len
        const f = expLerp(1800, 2600, Math.min(1, u * 3)) * (1 + 0.02 * Math.sin((k / SR) * TAU * 7))
        const y = bp.bandpass(s.next(f)) * Math.pow(1 - u, 1.5) * 0.25
        out.l[k] += y
        out.r[k] += y
      }
    }
    return out
  }
}

// ── 镲片 ────────────────────────────────────────────────────────────────

/** 808 式的六个不谐和方波（镲、踩镲的「金属感」来源） */
const CYMBAL_FREQS = [205.3, 304.4, 369.6, 522.7, 540, 800]

export const cymbal: SfxModel = {
  id: 'cymbal',
  label: '镲片 / 踩镲',
  note: '吊镲、叮叮镲、水镲、中国镲、开镲、闭镲、镲片滚奏渐强、反向镲',
  params: [
    choice('kind', '类型', [['crash', '吊镲'], ['ride', '叮叮镲'], ['splash', '水镲'], ['china', '中国镲'], ['open', '开镲'], ['closed', '闭镲'], ['roll', '滚奏渐强'], ['reverse', '反向镲']], 'crash'),
    durParam(2.5, 0.05, 10),
    num('size', '尺寸', 0, 1, 0.55, { step: 0.01, jitter: 0.08 }),
    num('bright', '亮度', 0, 1, 0.6, { step: 0.01 }),
    num('decay', '余音', 0.2, 3, 1, { step: 0.01, jitter: 0.06 })
  ],
  render(p, { rng }) {
    const kind = p.s('kind')
    const dur = p.n('dur')
    const n = framesOf(dur)
    const out = stereo(n)
    const size = p.n('size')
    const bright = p.n('bright')
    const decayK = p.n('decay')
    const t60: Record<string, number> = { crash: 2.4, ride: 3.2, splash: 0.9, china: 2, open: 0.7, closed: 0.07, roll: 2.4, reverse: 2.2 }
    const life = (t60[kind] ?? 2) * decayK * (0.6 + size * 0.8)
    const sqL = CYMBAL_FREQS.map(() => new Osc('square', rng.next()))
    const sqR = CYMBAL_FREQS.map(() => new Osc('square', rng.next()))
    const scaleF = 1.4 + (1 - size) * 1.6
    const nl = new Noise(rng.fork(1))
    const nr = new Noise(rng.fork(2))
    const hpL = new Svf(5000, 0.8)
    const hpR = new Svf(5000, 0.8)
    const bpL = new Svf(9000, 0.7)
    const bpR = new Svf(9000, 0.7)
    const hits: Array<{ t: number; v: number }> = []
    if (kind === 'roll') {
      // 滚奏：约 22 次 / 秒的轻击，力度一路往上，最后一下重击
      const end = dur * 0.8
      for (let t = 0; t < end; t += 1 / 22) hits.push({ t, v: 0.08 + 0.6 * Math.pow(t / end, 1.8) })
      hits.push({ t: end, v: 1 })
    } else hits.push({ t: 0, v: 1 })
    const env = new Float32Array(n)
    for (const h of hits) {
      const s0 = Math.round(h.t * SR)
      const len = kind === 'roll' && h.v < 1 ? Math.round(0.25 * SR) : n - s0
      const hl = kind === 'roll' && h.v < 1 ? 0.2 : life
      for (let k = 0; k < len && s0 + k < n; k += 1) {
        const tt = k / SR
        env[s0 + k] += h.v * Math.min(1, tt / 0.0015) * Math.exp((-6.9 * tt) / hl)
      }
    }
    for (let i = 0; i < n; i += 1) {
      let ml = 0
      let mr = 0
      for (let k = 0; k < CYMBAL_FREQS.length; k += 1) {
        ml += sqL[k].next(CYMBAL_FREQS[k] * scaleF)
        mr += sqR[k].next(CYMBAL_FREQS[k] * scaleF * 1.013)
      }
      hpL.set(3500 + 4000 * (1 - size * 0.5), 0.9)
      hpR.set(3600 + 4000 * (1 - size * 0.5), 0.9)
      const metalL = hpL.highpass(ml * 0.15 + nl.white() * 0.5)
      const metalR = hpR.highpass(mr * 0.15 + nr.white() * 0.5)
      const e = env[i]
      const air = bright * 0.4
      let l = (metalL + bpL.bandpass(nl.white()) * air) * e
      let r = (metalR + bpR.bandpass(nr.white()) * air) * e
      if (kind === 'china') {
        l = saturate(l * 2.5, 2.2) * 0.6
        r = saturate(r * 2.5, 2.2) * 0.6
      }
      out.l[i] = l * 0.55
      out.r[i] = r * 0.55
    }
    if (kind === 'ride') {
      // 叮叮镲的「钟」
      ring(out, 0, 3900 * (1.3 - size * 0.5), 1.5 * decayK, 0.18, -0.1)
      ring(out, 0, 5700 * (1.3 - size * 0.5), 1.1 * decayK, 0.1, 0.1)
    }
    if (kind === 'reverse') {
      out.l.reverse()
      out.r.reverse()
    }
    return out
  }
}

// ── 磁带 / 唱片 ─────────────────────────────────────────────────────────

/** 合成一小段 110BPM 的鼓点 + 和弦，给变速处理当素材 */
function musicLoop(rng: Rng, seconds: number, lowpass = 0): Stereo {
  const out = stereo(framesOf(seconds))
  const beat = 60 / 110
  for (let b = 0; b * beat < seconds; b += 1) {
    const t = b * beat
    if (b % 2 === 0) thump(out, t, 120, 48, 0.04, 0.3, 0.9, 0, { drive: 1.4 })
    else {
      burst(out, rng, t, 0.18, 1800, 0.7, 0.6, 0, { t60: 0.12 })
      thump(out, t, 200, 150, 0.01, 0.08, 0.4, 0)
    }
    burst(out, rng, t + beat / 2, 0.05, 8000, 0.8, 0.25, 0.2, { mode: 'hp', t60: 0.04 })
    burst(out, rng, t, 0.05, 8000, 0.8, 0.2, -0.2, { mode: 'hp', t60: 0.04 })
  }
  // 和弦：每两拍换一次（Am → F → C → G）
  const prog = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]
  const oscs = [0, 1, 2].map(() => [new Osc('saw', rng.next()), new Osc('saw', rng.next())])
  const lp = new Svf(1600, 0.9)
  const lp2 = new Svf(1600, 0.9)
  for (let i = 0; i < out.l.length; i += 1) {
    const t = i / SR
    const idx = Math.floor(t / (beat * 2)) % prog.length
    const lt = t % (beat * 2)
    const env = Math.min(1, lt / 0.01) * Math.exp(-lt / 0.9)
    let l = 0
    let r = 0
    for (let k = 0; k < 3; k += 1) {
      const f = midiToHz(prog[idx][k])
      l += oscs[k][0].next(f * 0.998)
      r += oscs[k][1].next(f * 1.002)
    }
    out.l[i] += lp.lowpass(l) * 0.12 * env
    out.r[i] += lp2.lowpass(r) * 0.12 * env
  }
  if (lowpass > 0) {
    const a = new Svf(lowpass, 0.7)
    const b = new Svf(lowpass, 0.7)
    for (let i = 0; i < out.l.length; i += 1) {
      out.l[i] = a.lowpass(out.l[i])
      out.r[i] = b.lowpass(out.r[i])
    }
  }
  return out
}

/** 一声「啊——」的铜管 / 人声式和弦刺（搓碟的素材） */
function scratchSource(rng: Rng): Stereo {
  const out = stereo(framesOf(1.2))
  const src = [new Osc('saw', rng.next()), new Osc('saw', rng.next()), new Osc('saw', rng.next())]
  const f1 = new Svf(750, 5)
  const f2 = new Svf(1200, 6)
  for (let i = 0; i < out.l.length; i += 1) {
    const t = i / SR
    const x = src[0].next(196) + src[1].next(196 * 1.5) * 0.6 + src[2].next(392 * 1.003) * 0.4
    const y = (f1.bandpass(x) + f2.bandpass(x) * 0.7) * Math.min(1, t / 0.01) * Math.exp(-t / 1.4) * 0.5
    out.l[i] = y
    out.r[i] = y
  }
  return out
}

function readAt(src: Stereo, pos: number): [number, number] {
  const n = src.l.length
  if (pos < 0 || pos >= n - 1) return [0, 0]
  const i = Math.floor(pos)
  const f = pos - i
  return [src.l[i] + (src.l[i + 1] - src.l[i]) * f, src.r[i] + (src.r[i + 1] - src.r[i]) * f]
}

export const tape: SfxModel = {
  id: 'tape',
  label: '磁带 / 唱片',
  note: '磁带停住、磁带启动、快速倒带、唱片搓碟、老磁带颤动、唱片噪声',
  params: [
    choice('mode', '类型', [['stop', '磁带停住'], ['start', '磁带启动'], ['rewind', '快速倒带'], ['scratch', '唱片搓碟'], ['wow', '老磁带颤动'], ['crackle', '唱片噪声']], 'stop'),
    durParam(1.2, 0.15, 10),
    num('curve', '速度曲线', 0.3, 4, 1.4, { step: 0.05 }),
    num('speed', '倒带 / 搓碟速度', 2, 20, 9, { step: 0.1, only: ['rewind', 'scratch'] }),
    num('scratches', '搓几下', 1, 12, 4, { step: 1, only: ['scratch'] }),
    num('depth', '颤动幅度', 0, 1, 0.4, { step: 0.01, only: ['wow'] }),
    num('noise', '磁带 / 唱针噪声', 0, 1, 0.3, { step: 0.01 })
  ],
  render(p, { rng }) {
    const mode = p.s('mode')
    const dur = p.n('dur')
    const n = framesOf(dur)
    const out = stereo(n)
    const curve = p.n('curve')
    const noiseAmt = p.n('noise')
    const nl = new Noise(rng.fork(1))
    const hiss = new Svf(6000, 0.7)
    const crackle = (i: number, amt: number): number => {
      let y = hiss.highpass(nl.white()) * 0.03 * amt
      if (rng.chance((8 + 40 * amt) / SR)) y += rng.bi() * 0.5 * amt
      return y * Math.min(1, i / 200, (n - i) / 200)
    }
    if (mode === 'crackle') {
      const lp = new Svf(900, 0.7)
      for (let i = 0; i < n; i += 1) {
        const c = crackle(i, 0.5 + noiseAmt)
        const rumble = lp.lowpass(nl.brown()) * 0.05
        out.l[i] = c + rumble
        out.r[i] = c * 0.9 + rumble
      }
      return out
    }
    if (mode === 'scratch') {
      const src = scratchSource(rng)
      const scratches = Math.max(1, Math.round(p.n('scratches')))
      const speed = p.n('speed')
      let pos = 0.05 * SR
      const cyc = dur / scratches
      for (let i = 0; i < n; i += 1) {
        const t = i / SR
        const c = (t % cyc) / cyc
        // 一次「搓」= 往前推一半、拉回来一半（带一个小停顿）
        const v = c < 0.45 ? Math.sin((Math.PI * c) / 0.45) : c < 0.55 ? 0 : -Math.sin((Math.PI * (c - 0.55)) / 0.45)
        pos += v * speed * 0.35
        pos = Math.min(src.l.length - 2, Math.max(0, pos))
        const [l, r] = readAt(src, pos)
        const g = Math.min(1, Math.abs(v) * 3)
        out.l[i] = l * g + crackle(i, noiseAmt)
        out.r[i] = r * g + crackle(i, noiseAmt)
      }
      return out
    }
    const src = musicLoop(rng, mode === 'rewind' ? 4 : Math.max(2, dur * 1.2 + 0.5), mode === 'rewind' ? 2200 : 0)
    let pos = mode === 'rewind' ? src.l.length - 2 : 0
    const wobble = new Drift(rng.fork(2), 4, 0.5)
    const whir = new Sine()
    for (let i = 0; i < n; i += 1) {
      const u = i / n
      let v: number
      if (mode === 'stop') v = Math.pow(Math.max(0, 1 - u), curve)
      else if (mode === 'start') v = Math.pow(u, 1 / curve)
      else if (mode === 'wow') v = 1 + p.n('depth') * 0.06 * Math.sin(u * dur * TAU * 0.8) + p.n('depth') * 0.015 * Math.sin(u * dur * TAU * 7)
      else v = -p.n('speed') * (0.85 + 0.3 * wobble.next()) * Math.min(1, u / 0.08, (1 - u) / 0.08)
      pos += v
      if (pos < 0) pos += src.l.length - 2
      if (pos >= src.l.length - 1) pos -= src.l.length - 2
      const [l, r] = readAt(src, pos)
      // 停转的最后一点：磁带松掉的那种闷，音量跟着速度掉
      const g = mode === 'stop' ? Math.min(1, v * 4) : mode === 'start' ? Math.min(1, v * 4) : mode === 'rewind' ? 0.5 : 1
      let yl = l * g
      let yr = r * g
      if (mode === 'rewind') {
        const w = whir.next(900 + 300 * wobble.next()) * 0.04
        yl += w
        yr += w
      }
      out.l[i] = yl + crackle(i, noiseAmt * 0.6)
      out.r[i] = yr + crackle(i, noiseAmt * 0.6)
    }
    if (mode === 'stop' || mode === 'start') {
      // 机械的「咔」
      const at = mode === 'stop' ? Math.max(0, dur - 0.03) : 0
      tick(out, at, 0.25)
      burst(out, rng, at, 0.02, 1500, 1, 0.3, 0, { t60: 0.015 })
    }
    return out
  }
}

// ── 数码故障 ────────────────────────────────────────────────────────────

export const glitch: SfxModel = {
  id: 'glitch',
  label: '数码故障',
  note: '故障闪切、卡顿重复、信号干扰、数据损坏、比特压碎、电视雪花',
  params: [
    choice('mode', '类型', [['glitch', '故障闪切'], ['stutter', '卡顿重复'], ['interference', '信号干扰'], ['corrupt', '数据损坏'], ['crush', '比特压碎'], ['tv', '电视雪花']], 'glitch'),
    durParam(0.8, 0.05, 10),
    num('density', '密度', 0, 1, 0.6, { step: 0.01, jitter: 0.1 }),
    num('pitch', '音高倍数', 0.3, 3, 1, { step: 0.01, jitter: 0.08 }),
    num('grit', '颗粒 / 失真', 0, 1, 0.6, { step: 0.01 })
  ],
  render(p, { rng }) {
    const mode = p.s('mode')
    const dur = p.n('dur')
    const n = framesOf(dur)
    const out = stereo(n)
    const density = p.n('density')
    const pitch = p.n('pitch')
    const grit = p.n('grit')
    const nl = new Noise(rng.fork(1))
    const ds = new Downsample()
    if (mode === 'tv') {
      const hp = new Svf(1500, 0.7)
      const buzz = new Osc('square')
      for (let i = 0; i < n; i += 1) {
        const y = hp.highpass(nl.white()) * 0.4 + buzz.next(15734 / 256) * 0.02
        const e = Math.min(1, i / 200, (n - i) / 400)
        out.l[i] = y * e
        out.r[i] = (hp.highpass(nl.white()) * 0.4) * e
      }
      return out
    }
    if (mode === 'interference') {
      // GSM 手机干扰（「嘀嘀嘟嘟」的 217Hz 脉冲串）
      for (let i = 0; i < n; i += 1) {
        const t = i / SR
        const frame = (t * 217) % 1
        const burstOn = (t % 0.46) < 0.23 ? 1 : 0.2
        const y = (frame < 0.12 ? 1 : -0.05) * burstOn * 0.35
        const e = Math.min(1, i / 100, (n - i) / 300)
        const s = crush(y + nl.white() * 0.02 * grit, 8)
        out.l[i] = s * e
        out.r[i] = s * e
      }
      return out
    }
    // 其余：由很多短片段组成，每段一种「坏法」
    const sq = new Osc('square')
    const saw = new Osc('saw')
    let i = 0
    const lp = new Svf(3000, 1)
    let held = 0
    while (i < n) {
      const segLen = Math.max(24, Math.round(rng.range(0.008, mode === 'stutter' ? 0.06 : 0.05) * SR * (1.3 - density)))
      const kind = mode === 'stutter' ? 'repeat' : rng.pick(['beep', 'noise', 'silence', 'saw', 'crushed', 'repeat'] as const)
      const f = rng.range(120, 4000) * pitch
      const vol = rng.range(0.2, 0.6)
      const repStart = Math.max(0, i - Math.round(rng.range(0.01, 0.04) * SR))
      const repLen = Math.max(16, Math.round(rng.range(0.005, 0.03) * SR * (mode === 'stutter' ? 1 + (1 - i / n) : 1)))
      for (let k = 0; k < segLen && i < n; k += 1, i += 1) {
        let y = 0
        switch (kind) {
          case 'beep':
            y = sq.next(f) * vol * 0.6
            break
          case 'noise':
            y = nl.white() * vol * 0.7
            break
          case 'saw':
            y = lp.lowpass(saw.next(f * 0.5)) * vol
            break
          case 'crushed':
            y = crush(Math.sin((k / SR) * TAU * f) * vol, 3 + (1 - grit) * 5)
            break
          case 'repeat':
            y = i > repLen ? (out.l[repStart + (k % repLen)] ?? 0) * 0.95 : sq.next(f) * vol * 0.4
            break
          default:
            y = 0
        }
        if (mode === 'corrupt' && rng.chance(0.002)) held = rng.bi() * 0.6
        if (mode === 'corrupt') y = y * 0.6 + held * 0.4
        if (grit > 0) y = ds.process(y, 1 + Math.round(grit * 6))
        const e = Math.min(1, k / 8, (segLen - k) / 8)
        out.l[i] = y * e
        out.r[i] = y * e * (rng.chance(0.5) ? 1 : 0.7)
      }
    }
    return out
  }
}

// ── 哨子 ────────────────────────────────────────────────────────────────

export const whistle: SfxModel = {
  id: 'whistle',
  label: '哨子',
  note: '裁判哨、烧水壶鸣笛、口哨（狼哨）、长哨',
  params: [
    choice('kind', '类型', [['referee', '裁判哨'], ['kettle', '烧水壶'], ['wolf', '口哨（狼哨）'], ['long', '高频长哨']], 'referee'),
    num('blow', '每声长度', 0.08, 5, 0.6, { step: 0.01, unit: 's', jitter: 0.08 }),
    num('blows', '吹几声', 1, 5, 1, { step: 1 }),
    num('pitch', '音高倍数', 0.5, 2, 1, { step: 0.01, jitter: 0.03 }),
    num('trill', '颤动（哨珠）', 0, 1, 0.8, { step: 0.01 }),
    num('breath', '气声', 0, 1, 0.35, { step: 0.01 })
  ],
  render(p, { rng }) {
    const kind = p.s('kind')
    const blow = p.n('blow')
    const blows = Math.max(1, Math.round(p.n('blows')))
    const gap = 0.12
    const dur = blows * blow + (blows - 1) * gap + 0.1
    const n = framesOf(dur)
    const out = stereo(n)
    const pitch = p.n('pitch')
    const trill = p.n('trill')
    const breath = p.n('breath')
    const nl = new Noise(rng.fork(1))
    const bp = new Svf(3000, 6)
    let ph = 0
    for (let i = 0; i < n; i += 1) {
      const t = i / SR
      const slot = Math.floor(t / (blow + gap))
      if (slot >= blows) break
      const lt = t - slot * (blow + gap)
      if (lt > blow) continue
      const u = lt / blow
      let f: number
      let am = 1
      if (kind === 'referee') {
        const rate = 32 + 6 * Math.sin(t * TAU * 1.3)
        f = 2900 * pitch * (1 + trill * 0.035 * Math.sin(t * TAU * rate))
        am = 1 - trill * 0.45 * (0.5 + 0.5 * Math.sin(t * TAU * rate))
      } else if (kind === 'kettle') {
        f = expLerp(1400, 2300, smooth01(u * 1.4)) * pitch
        am = smooth01(u * 3)
      } else if (kind === 'wolf') {
        f = (u < 0.35 ? expLerp(900, 2600, smooth01(u / 0.35)) : u < 0.45 ? 0 : expLerp(1100, 2900, Math.sin(Math.PI * Math.min(1, (u - 0.45) / 0.55) * 0.75)) * (u > 0.8 ? expLerp(1, 0.55, (u - 0.8) / 0.2) : 1)) * pitch
        am = f > 0 ? 1 : 0
      } else f = 3400 * pitch * (1 + 0.004 * Math.sin(t * TAU * 5))
      if (f <= 0) continue
      ph += f / SR
      bp.set(f, 8)
      const tone = Math.sin(ph * TAU) + 0.15 * Math.sin(ph * TAU * 2)
      const air = bp.bandpass(nl.white()) * breath * 0.8
      const e = Math.min(1, lt / 0.02, (blow - lt) / 0.03) * am
      const y = (tone * 0.35 + air) * e
      out.l[i] = y
      out.r[i] = y
    }
    return out
  }
}

// ── 破碎 ────────────────────────────────────────────────────────────────

export const shatter: SfxModel = {
  id: 'shatter',
  label: '破碎',
  note: '玻璃碎裂、冰裂、窗户粉碎、陶瓷摔碎、木头折断、塑料断裂',
  params: [
    choice('material', '材质', [['glass', '玻璃杯'], ['window', '整面玻璃'], ['ice', '冰'], ['ceramic', '陶瓷'], ['wood', '木头折断'], ['plastic', '塑料']], 'glass'),
    num('size', '大小', 0, 1, 0.5, { step: 0.01, jitter: 0.08 }),
    num('pieces', '碎片多少', 0, 1, 0.6, { step: 0.01, jitter: 0.1 }),
    num('tinkle', '碎片落地', 0, 1, 0.6, { step: 0.01 }),
    num('impact', '撞击声', 0, 1, 0.5, { step: 0.01 })
  ],
  render(p, { rng }) {
    const material = p.s('material')
    const size = p.n('size')
    const pieces = p.n('pieces')
    const tinkle = p.n('tinkle')
    const dur = material === 'wood' || material === 'plastic' ? 0.9 : 1.2 + size * 1.3
    const out = stereo(framesOf(dur))
    const hard = p.n('impact')
    if (material === 'wood' || material === 'plastic') {
      // 折断：一声脆响 + 纤维撕裂的细碎噼啪
      burst(out, rng, 0, 0.012, material === 'wood' ? 2200 : 3200, 0.8, 1.1, 0, { t60: 0.008 })
      strike(out, rng, 0, material === 'wood' ? 600 + 300 * (1 - size) : 1300, material === 'wood' ? MATERIALS.wood : MATERIALS.plastic, 0.6, { hardness: 0.9 })
      thump(out, 0, 180, 90, 0.01, 0.05, hard * 0.5, 0)
      for (let k = 0; k < 30 * pieces; k += 1) burst(out, rng, 0.005 + Math.pow(rng.next(), 2) * 0.25, 0.003, rng.range(1500, 5000), 1.5, 0.3 * rng.next(), rng.bi() * 0.4, { t60: 0.003 })
      return out
    }
    const table = material === 'ceramic' ? MATERIALS.ceramic : MATERIALS.glass
    // 第一下：宽带的「砰」+ 主体裂开
    burst(out, rng, 0, 0.03, 4500, 0.6, 1, 0, { mode: 'hp', t60: 0.02 })
    thump(out, 0, 220 + 200 * (1 - size), 120, 0.01, 0.08, hard * 0.6, 0)
    if (material === 'ice') {
      for (let k = 0; k < 40; k += 1) burst(out, rng, Math.pow(rng.next(), 1.5) * 0.4, 0.004, rng.range(3000, 9000), 1.5, 0.5 * rng.next(), rng.bi() * 0.5, { mode: 'hp', t60: 0.004 })
    }
    // 碎片：开头很密，之后稀疏地落地弹跳
    const count = Math.round(20 + 120 * pieces * (0.5 + size))
    for (let k = 0; k < count; k += 1) {
      const early = rng.chance(0.55)
      const t = early ? Math.pow(rng.next(), 2) * 0.06 : 0.05 + Math.pow(rng.next(), 1.4) * (dur * 0.8) * tinkle
      const f = rng.range(material === 'window' ? 1800 : 2500, 8500)
      const amp = (early ? 0.4 : 0.2) * Math.pow(rng.next(), 1.5) * (early ? 1 : tinkle)
      strike(out, rng, t, f, table, amp, { hardness: 1, decay: early ? 0.15 : 0.25, spread: 0.1, pan: rng.bi() * 0.9 })
    }
    return out
  }
}
