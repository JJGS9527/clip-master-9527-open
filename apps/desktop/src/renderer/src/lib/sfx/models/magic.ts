/**
 * 魔法类。
 *
 * 「魔法感」由三样东西叠出来：
 * - 晶莹的颗粒云：很多个短促的 FM 铃音，音高取自一个调式（五声 = 童话、全音 = 神秘、减和弦 = 诡异），
 *   在时间和声场里撒开，整体可以往上爬（蓄力、升级）或往下落（消散）；
 * - 旋涡：噪声过相位器，中心频率被 LFO 推着转（传送门、施法的「呼——」）；
 * - 铺底：一组失谐的和弦慢慢打开滤波（治愈、护盾），或一团低沉的不协和音（黑魔法）。
 * 再按需要加低频冲击、火焰噼啪、冰裂。
 */
import { Drift, Noise, Osc, Phaser, SR, Sine, Svf, TAU, expLerp, framesOf, midiToHz, panGains, saturate, smooth01, stereo, type Stereo } from '../dsp'
import type { Rng } from '../rng'
import type { SfxModel } from '../types'
import { burst, chirp, choice, durParam, num, ring, thump } from './kit'

const SCALES: Record<string, number[]> = {
  penta: [0, 2, 4, 7, 9],
  major: [0, 2, 4, 5, 7, 9, 11],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  whole: [0, 2, 4, 6, 8, 10],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dim: [0, 3, 6, 9],
  harmonic: [0, 2, 3, 5, 7, 8, 11]
}

/** 一个 FM 铃音颗粒（载波 : 调制 = 1 : 3.5，调制指数随时间衰减 → 先亮后圆） */
function grain(out: Stereo, t0: number, f: number, amp: number, pan: number, t60: number, index: number, glassy: boolean): void {
  const start = Math.round(t0 * SR)
  const len = Math.min(Math.round(Math.min(2.5, t60 * 1.1) * SR), out.l.length - start)
  if (len <= 0 || f >= SR * 0.45) return
  const [gl, gr] = panGains(pan)
  const k60 = Math.exp(-6.907755 / (t60 * SR))
  const kIdx = Math.exp(-1 / (0.06 * SR))
  const att = Math.max(1, Math.round(0.0015 * SR))
  let pc = 0
  let pm = 0
  let env = 1
  let idx = index
  for (let k = 0; k < len; k += 1) {
    pc += f / SR
    pm += (f * 3.5) / SR
    let y = Math.sin(pc * TAU + idx * Math.sin(pm * TAU))
    if (glassy) y = y * 0.7 + Math.sin(pc * TAU * 2.32) * 0.3 * env
    y *= env * amp * Math.min(1, k / att)
    out.l[start + k] += y * gl
    out.r[start + k] += y * gr
    env *= k60
    idx *= kIdx
    if (env < 0.0008) break
  }
}

type Timing = 'early' | 'even' | 'late' | 'burst-end' | 'fade' | 'arp'

const MODES: Record<string, { label: string; timing: Timing; glassy?: boolean; whoosh?: 'up' | 'down'; t60: number }> = {
  cast: { label: '施法释放', timing: 'early', whoosh: 'up', t60: 0.7 },
  wand: { label: '魔杖一挥', timing: 'early', whoosh: 'up', t60: 0.45 },
  sparkle: { label: '闪光星点', timing: 'even', t60: 0.35 },
  shimmer: { label: '微光萦绕', timing: 'even', t60: 0.9 },
  fairy: { label: '仙尘', timing: 'fade', t60: 0.5 },
  portal: { label: '传送门', timing: 'even', t60: 0.8 },
  heal: { label: '治愈', timing: 'late', t60: 1.1 },
  teleport: { label: '瞬移', timing: 'burst-end', whoosh: 'up', t60: 0.6 },
  charge: { label: '蓄力', timing: 'late', t60: 0.4 },
  buff: { label: '增益 / 升级', timing: 'arp', t60: 0.8 },
  appear: { label: '出现', timing: 'burst-end', t60: 0.8 },
  vanish: { label: '消失', timing: 'fade', whoosh: 'down', t60: 0.5 },
  ice: { label: '冰冻', timing: 'early', glassy: true, whoosh: 'down', t60: 0.6 },
  fire: { label: '火焰术', timing: 'early', whoosh: 'up', t60: 0.4 },
  dark: { label: '黑魔法', timing: 'even', t60: 1.2 },
  shield: { label: '护盾', timing: 'even', t60: 1 }
}

function timeOf(timing: Timing, u: number, dur: number, rng: Rng): number {
  switch (timing) {
    case 'early':
      return dur * 0.55 * Math.pow(u, 1.8)
    case 'late':
      return dur * (1 - Math.pow(1 - u, 2.2)) * 0.9
    case 'burst-end':
      return dur * (0.35 + 0.4 * Math.pow(u, 2))
    case 'fade':
      return dur * 0.8 * Math.pow(u, 2.4)
    case 'arp':
      return dur * 0.5 * u
    default:
      return dur * 0.92 * rng.next()
  }
}

export const magic: SfxModel = {
  id: 'magic',
  label: '魔法',
  note: '施法、魔杖、闪光、仙尘、传送门、治愈、瞬移、蓄力、升级、出现 / 消失、冰冻、火焰术、黑魔法、护盾',
  params: [
    choice('mode', '法术', Object.entries(MODES).map(([id, m]) => [id, m.label] as const), 'cast'),
    durParam(1.6, 0.2, 10),
    num('root', '主音', 110, 2400, 660, { log: true, unit: 'Hz', jitter: 0.04 }),
    choice('scale', '调式', [['penta', '五声（童话）'], ['major', '大调（明亮）'], ['lydian', '利底亚（梦幻）'], ['whole', '全音（神秘）'], ['minor', '小调（忧郁）'], ['dim', '减和弦（诡异）'], ['harmonic', '和声小调（异域）']], 'penta'),
    num('density', '颗粒密度', 0, 1, 0.55, { step: 0.01, jitter: 0.1 }),
    num('bright', '明亮', 0, 1, 0.6, { step: 0.01 }),
    num('rise', '音高走向', -1, 1, 0.4, { step: 0.01, hint: '正数往上爬，负数往下落' }),
    num('swirl', '旋涡', 0, 1, 0.35, { step: 0.01 }),
    num('pad', '和弦铺底', 0, 1, 0.25, { step: 0.01 }),
    num('boom', '低频冲击', 0, 1, 0.2, { step: 0.01 }),
    num('glint', '闪烁噪点', 0, 1, 0.3, { step: 0.01 })
  ],
  render(p, { rng }) {
    const modeId = p.s('mode')
    const mode = MODES[modeId] ?? MODES.cast
    const dur = p.n('dur')
    const n = framesOf(dur + 0.6)
    const out = stereo(n)
    const root = p.n('root')
    const scale = SCALES[p.s('scale')] ?? SCALES.penta
    const density = p.n('density')
    const bright = p.n('bright')
    const rise = p.n('rise')
    const rootMidi = 69 + 12 * Math.log2(root / 440)

    // ── 颗粒云 ──
    const count = Math.min(220, Math.round(dur * (6 + 64 * density)))
    for (let g = 0; g < count; g += 1) {
      const u = mode.timing === 'arp' ? g / Math.max(1, count - 1) : rng.next()
      const t = timeOf(mode.timing, u, dur, rng)
      const along = t / dur
      let degree: number
      if (mode.timing === 'arp') degree = g % (scale.length * 2)
      else degree = rng.int(0, scale.length * 2)
      const oct = Math.floor(degree / scale.length)
      const semi = scale[degree % scale.length] + oct * 12 + rise * 12 * along + (modeId === 'dark' ? -12 : 0)
      const f = midiToHz(rootMidi + semi) * (1 + rng.bi() * 0.003)
      const amp = (0.25 + 0.75 * rng.next()) * (0.5 / Math.sqrt(1 + count / 20))
      const t60 = mode.t60 * (0.6 + 0.8 * rng.next()) * (1.2 - bright * 0.4)
      grain(out, t, f, amp, rng.bi() * 0.85, t60, 0.4 + bright * 1.6, Boolean(mode.glassy))
    }

    // ── 闪烁噪点 ──
    const glint = p.n('glint')
    if (glint > 0) {
      const gc = Math.round(dur * 25 * glint)
      for (let g = 0; g < gc; g += 1) {
        const t = timeOf(mode.timing === 'arp' ? 'even' : mode.timing, rng.next(), dur, rng)
        burst(out, rng, t, 0.004, rng.range(6000, 12000), 1.5, 0.25 * glint * rng.next(), rng.bi(), { mode: 'hp', t60: 0.003 })
      }
    }

    // ── 旋涡 / 呼啸 ──
    const swirl = p.n('swirl')
    if (swirl > 0 || mode.whoosh) {
      const nz = new Noise(rng.fork(3))
      const phL = new Phaser(6, 0.55)
      const phR = new Phaser(6, 0.55)
      const bp = new Svf(1500, 0.8)
      const bpR = new Svf(1500, 0.8)
      const lfo = rng.range(0.6, 2.5)
      const nd = framesOf(dur)
      for (let i = 0; i < nd; i += 1) {
        const u = i / nd
        let env = 0
        let center = 1500
        if (mode.whoosh === 'up') {
          env = Math.pow(u < 0.35 ? u / 0.35 : Math.max(0, (1 - u) / 0.65), 1.6)
          center = expLerp(350, 5500, smooth01(u / 0.5))
        } else if (mode.whoosh === 'down') {
          env = Math.pow(1 - u, 1.4) * Math.min(1, u / 0.03)
          center = expLerp(5000, 300, u)
        } else {
          env = Math.min(1, u / 0.25) * Math.min(1, (1 - u) / 0.3)
        }
        const mix = mode.whoosh ? Math.max(swirl, 0.45) : swirl
        const sweep = 900 + 2400 * (0.5 + 0.5 * Math.sin(u * dur * lfo * TAU))
        bp.set(center, 0.8)
        bpR.set(center * 1.06, 0.8)
        const x = nz.pink()
        const l = bp.bandpass(phL.process(x, sweep)) * env * mix * 0.9
        const r = bpR.bandpass(phR.process(nz.pink(), sweep * 1.2)) * env * mix * 0.9
        const [gl, gr] = panGains(Math.sin(u * dur * lfo * 0.5 * TAU) * 0.6)
        out.l[i] += l * gl * 1.4
        out.r[i] += r * gr * 1.4
      }
    }

    // ── 和弦铺底 ──
    const pad = p.n('pad') + (modeId === 'heal' || modeId === 'shield' ? 0.2 : 0)
    if (pad > 0) {
      const chord = modeId === 'dark' ? [0, 1, 6, 12] : [0, scale[2 % scale.length], scale[4 % scale.length], 12]
      const base = modeId === 'dark' ? rootMidi - 24 : rootMidi - 12
      const voices = chord.flatMap((c) => [new Osc(modeId === 'dark' ? 'saw' : 'tri', rng.next()), new Osc(modeId === 'dark' ? 'saw' : 'tri', rng.next())].map((o, k) => ({ o, f: midiToHz(base + c) * (k ? 1.004 : 0.997), pan: k ? 0.5 : -0.5 })))
      const lpL = new Svf(600, 0.8)
      const lpR = new Svf(600, 0.8)
      const nd = framesOf(dur + 0.4)
      const drift = new Drift(rng.fork(5), 0.8, 0.5)
      for (let i = 0; i < nd; i += 1) {
        const t = i / SR
        const env = smooth01(t / Math.max(0.1, dur * 0.35)) * (1 - smooth01((t - dur * 0.75) / (dur * 0.25 + 0.4)))
        let l = 0
        let r = 0
        for (const v of voices) {
          const s = v.o.next(v.f)
          if (v.pan < 0) l += s
          else r += s
        }
        const cut = expLerp(400, 1200 + 4000 * bright, env) * (0.9 + 0.2 * drift.next())
        lpL.set(cut, 0.8)
        lpR.set(cut, 0.8)
        const g = (pad * 0.22 * env) / Math.sqrt(voices.length)
        out.l[i] += lpL.lowpass(l) * g
        out.r[i] += lpR.lowpass(r) * g
      }
    }

    // ── 各法术的专属部件 ──
    if (modeId === 'teleport') {
      chirp(out, dur * 0.1, 220, 3200, 0.28, 0.35, 0, { attack: 0.01, release: 0.05 })
      chirp(out, dur * 0.1, 330, 4800, 0.28, 0.15, 0.3, { attack: 0.01, release: 0.05 })
    }
    if (modeId === 'charge') {
      const saw = new Osc('saw')
      const lp = new Svf(500, 1.5)
      const nd = framesOf(dur)
      let trem = 0
      for (let i = 0; i < nd; i += 1) {
        const u = i / nd
        const f = expLerp(root * 0.25, root * 1.5, Math.pow(u, 1.2))
        trem += (3 + 22 * u * u) / SR
        const tm = 0.6 + 0.4 * Math.sin(trem * TAU)
        lp.set(expLerp(400, 6000 * (0.4 + bright), u), 1.6)
        const y = lp.lowpass(saw.next(f)) * Math.pow(u, 1.3) * tm * 0.35 * Math.min(1, (nd - i) / (0.01 * SR))
        out.l[i] += y
        out.r[i] += y
      }
    }
    if (modeId === 'fire') {
      const nz = new Noise(rng.fork(7))
      const lp = new Svf(400, 0.7)
      const am = new Drift(rng.fork(8), 6, 0.5)
      const nd = framesOf(dur)
      for (let i = 0; i < nd; i += 1) {
        const u = i / nd
        const env = Math.min(1, u / 0.08) * Math.pow(1 - u, 1.2)
        const y = lp.lowpass(nz.brown()) * env * (0.5 + 0.5 * am.next()) * 1.6
        out.l[i] += y
        out.r[i] += y
      }
      for (let c = 0; c < dur * 40; c += 1) {
        burst(out, rng, dur * 0.8 * Math.pow(rng.next(), 1.5), rng.range(0.002, 0.008), rng.range(1800, 6000), 1.4, 0.4 * rng.next(), rng.bi() * 0.7, { t60: 0.004 })
      }
    }
    if (modeId === 'ice') {
      for (let c = 0; c < 18; c += 1) {
        const t = dur * 0.25 * Math.pow(rng.next(), 1.3)
        burst(out, rng, t, 0.01, rng.range(3000, 9000), 2, 0.45 * rng.next(), rng.bi() * 0.6, { mode: 'hp', t60: 0.006 })
        ring(out, t, rng.range(2500, 6500), 0.12, 0.08, rng.bi() * 0.6)
      }
    }
    if (modeId === 'dark') {
      // 低沉的环形调制咆哮
      const car = new Sine()
      const mod = new Sine()
      const nd = framesOf(dur)
      for (let i = 0; i < nd; i += 1) {
        const u = i / nd
        const env = smooth01(u / 0.3) * (1 - smooth01((u - 0.7) / 0.3))
        const y = saturate(car.next(root / 8) * mod.next(37), 2) * env * 0.25
        out.l[i] += y
        out.r[i] += y
      }
    }
    if (modeId === 'shield') {
      const c = new Sine()
      const m = new Sine()
      const nd = framesOf(dur)
      for (let i = 0; i < nd; i += 1) {
        const u = i / nd
        const env = smooth01(u / 0.15) * (1 - smooth01((u - 0.8) / 0.2))
        const y = Math.sin(c.phase * TAU + 1.6 * m.next(root * 0.5 * 2.003)) * env * 0.16
        c.next(root * 0.5)
        out.l[i] += y
        out.r[i] -= y * 0.9
      }
    }

    // ── 低频冲击 ──
    const boom = p.n('boom')
    if (boom > 0) {
      const at = mode.timing === 'burst-end' ? dur * 0.35 : 0
      thump(out, at, 90, 34, 0.1, 0.9, boom * 0.8, 0, { drive: 1.4, attack: 0.003 })
    }
    return out
  }
}

/** 给外部用：按调式取音（卡通、UI 里的琶音也会用到） */
export function scaleNote(scale: string, degree: number, rootHz: number): number {
  const s = SCALES[scale] ?? SCALES.major
  const oct = Math.floor(degree / s.length)
  const semi = s[((degree % s.length) + s.length) % s.length] + oct * 12
  return rootHz * Math.pow(2, semi / 12)
}

export const MAGIC_SCALES = Object.keys(SCALES)
