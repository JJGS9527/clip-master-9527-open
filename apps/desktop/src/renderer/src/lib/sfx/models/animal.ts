/**
 * 动物：鸟（bird）、虫（insect）、动物叫声（voice，共振峰合成）。
 *
 * 鸟鸣几乎是纯音，个性全在频率轨迹上（急促的上扫、颤音、滑落）；
 * 兽叫是「声门脉冲 → 声道共振峰」：音高轮廓决定情绪，元音轨迹决定是哪种动物
 * （喵 = i→a→u，汪 = 短促的 wo，哞 = 低沉的 m→oo）。
 */
import { Drift, Noise, Osc, SR, Svf, TAU, expLerp, framesOf, panGains, saturate, smooth01, stereo, type Stereo } from '../dsp'
import type { Rng } from '../rng'
import type { SfxModel } from '../types'
import { chirp, choice, durParam, num } from './kit'

/** 一声鸟叫音节：频率沿 path（相对 base 的倍数）走，可选颤音 */
function syllable(out: Stereo, t0: number, len: number, base: number, path: number[], amp: number, pan: number, trill = 0, trillHz = 40): void {
  const start = Math.round(t0 * SR)
  const total = Math.round(len * SR)
  const [gl, gr] = panGains(pan)
  let ph = 0
  for (let k = 0; k < total && start + k < out.l.length; k += 1) {
    const u = k / total
    const x = u * (path.length - 1)
    const i0 = Math.floor(x)
    const i1 = Math.min(path.length - 1, i0 + 1)
    const f = base * (path[i0] + (path[i1] - path[i0]) * smooth01(x - i0))
    ph += f / SR
    const tr = trill > 0 ? 1 - trill * 0.5 * (1 + Math.sin((k / SR) * TAU * trillHz)) : 1
    const env = Math.sin(Math.PI * u) ** 0.6 * tr
    const y = (Math.sin(ph * TAU) + 0.08 * Math.sin(ph * TAU * 2)) * env * amp
    out.l[start + k] += y * gl
    out.r[start + k] += y * gr
  }
}

export const bird: SfxModel = {
  id: 'bird',
  label: '鸟',
  note: '麻雀啾啾、画眉鸣唱、布谷、鸽子咕咕、猫头鹰、乌鸦、海鸥、清晨鸟群',
  params: [
    choice('kind', '鸟', [['sparrow', '麻雀啾啾'], ['song', '鸣禽唱歌'], ['cuckoo', '布谷'], ['dove', '鸽子咕咕'], ['owl', '猫头鹰'], ['crow', '乌鸦'], ['gull', '海鸥'], ['chorus', '清晨鸟群']], 'sparrow'),
    durParam(2.5, 0.3, 15),
    num('pitch', '音高倍数', 0.5, 2, 1, { step: 0.01, jitter: 0.05 }),
    num('busy', '活跃度', 0, 1, 0.5, { step: 0.01, jitter: 0.1 }),
    num('distance', '距离', 0, 1, 0.2, { step: 0.01 })
  ],
  render(p, { rng }) {
    const kind = p.s('kind')
    const dur = p.n('dur')
    const out = stereo(framesOf(dur + 0.3))
    const pitch = p.n('pitch')
    const busy = p.n('busy')
    const amp = 0.45 * (1 - p.n('distance') * 0.6)
    const sing = (r: Rng, t0: number, pan: number, base: number): number => {
      // 一段鸣唱：3–7 个音节，每个音节的轨迹从一组模板里挑
      const templates = [[1, 1.6, 1.1], [1.4, 0.8], [0.9, 1.3, 1.25, 1.5], [1.8, 1.2, 1.5], [1, 1.05]]
      let t = t0
      const count = r.int(3, 7)
      for (let s = 0; s < count; s += 1) {
        const len = r.range(0.04, 0.14)
        syllable(out, t, len, base * r.range(0.85, 1.2), r.pick(templates), amp * r.range(0.5, 1), pan, r.chance(0.3) ? 0.6 : 0, r.range(30, 70))
        t += len + r.range(0.02, 0.08)
      }
      return t
    }
    if (kind === 'sparrow' || kind === 'chorus' || kind === 'song') {
      const birds = kind === 'chorus' ? 5 : 1
      for (let b = 0; b < birds; b += 1) {
        const r = rng.fork(b + 1)
        const pan = kind === 'chorus' ? r.bi() * 0.9 : r.bi() * 0.3
        const base = (kind === 'song' ? 2600 : 3800) * pitch * r.range(0.8, 1.25)
        let t = r.range(0, 0.4)
        while (t < dur - 0.2) {
          if (kind === 'sparrow' || (kind === 'chorus' && r.chance(0.5))) {
            const len = r.range(0.03, 0.07)
            syllable(out, t, len, base, r.pick([[1.3, 0.9], [0.9, 1.4, 1.1], [1.1, 1.25]]), amp * r.range(0.6, 1) * (kind === 'chorus' ? 0.5 : 1), pan)
            t += len + r.range(0.06, 0.25) / (0.4 + busy)
          } else {
            t = sing(r, t, pan, base) + r.range(0.3, 1.2) / (0.4 + busy)
          }
        }
      }
      return out
    }
    if (kind === 'cuckoo') {
      for (let t = 0.05; t < dur - 0.6; t += 1.1 / (0.5 + busy * 0.8)) {
        for (const [off, f] of [[0, 659], [0.38, 523]] as const) {
          chirp(out, t + off, f * pitch * 1.01, f * pitch * 0.985, 0.3, amp, 0, { attack: 0.03, release: 0.12, harmonic: 0.15 })
        }
      }
      return out
    }
    if (kind === 'dove' || kind === 'owl') {
      // 「咕——咕咕」：低沉圆润，带气声
      const base = (kind === 'owl' ? 370 : 480) * pitch
      const pattern = kind === 'owl' ? [[0, 0.45, 1], [0.75, 0.2, 0.95], [1.05, 0.5, 0.9]] : [[0, 0.25, 1], [0.35, 0.45, 1.12], [0.95, 0.3, 0.95]]
      const nz = new Noise(rng.fork(9))
      for (let rep = 0; rep * 2.2 < dur - 1; rep += 1) {
        for (const [off, len, rel] of pattern) {
          const t0 = rep * 2.2 + off
          chirp(out, t0, base * rel * 1.03, base * rel * 0.96, len, amp * 0.9, 0, { attack: 0.06, release: len * 0.5 })
          const start = Math.round(t0 * SR)
          const bp = new Svf(base * rel * 2, 3)
          for (let k = 0; k < len * SR && start + k < out.l.length; k += 1) {
            const e = Math.sin((Math.PI * k) / (len * SR)) * 0.05
            const y = bp.bandpass(nz.white()) * e
            out.l[start + k] += y
            out.r[start + k] += y
          }
        }
      }
      return out
    }
    // 乌鸦 / 海鸥：粗糙的共振峰叫声
    const calls = Math.max(1, Math.round(dur / (kind === 'crow' ? 0.55 : 0.7)))
    for (let c = 0; c < calls; c += 1) {
      const t0 = c * (dur / calls) + rng.range(0, 0.05)
      const len = kind === 'crow' ? rng.range(0.25, 0.38) : rng.range(0.35, 0.55)
      voiceCall(out, rng, t0, len, kind === 'crow' ? [520, 470, 430] : [1500, 2100, 1200], kind === 'crow' ? [[800, 1300, 2600], [900, 1400, 2700]] : [[1200, 2600, 3800], [1100, 2400, 3600]], amp * 0.8, 0, kind === 'crow' ? 0.5 : 0.2, pitch)
    }
    return out
  }
}

/**
 * 共振峰发声：脉冲源（音高轨迹 f0Path）→ 三个带通共振峰（formantPath 逐段插值）+ 气声。
 * rough = 粗糙（次谐波 + 噪声），用在狗叫、乌鸦、怪兽上。
 */
export function voiceCall(
  out: Stereo,
  rng: Rng,
  t0: number,
  len: number,
  f0Path: number[],
  formantPath: number[][],
  amp: number,
  pan: number,
  rough: number,
  pitch = 1,
  opts: { breath?: number; vibrato?: number; vibHz?: number; attack?: number; release?: number; drive?: number } = {}
): void {
  const start = Math.round(t0 * SR)
  const total = Math.round(len * SR)
  const src = new Osc('saw', rng.next())
  const sub = new Osc('saw', rng.next())
  const nz = new Noise(rng.fork(31))
  const fs = [new Svf(700, 6), new Svf(1200, 8), new Svf(2600, 10)]
  const tilt = new Svf(3500, 0.7)
  const [gl, gr] = panGains(pan)
  const breath = opts.breath ?? 0.15
  const vib = opts.vibrato ?? 0
  const vibHz = opts.vibHz ?? 5.5
  const att = Math.max(1, Math.round((opts.attack ?? 0.02) * SR))
  const rel = Math.max(1, Math.round((opts.release ?? Math.min(0.08, len * 0.3)) * SR))
  const drive = opts.drive ?? 1.5
  const at = (path: number[], u: number): number => {
    const x = u * (path.length - 1)
    const i0 = Math.floor(x)
    const i1 = Math.min(path.length - 1, i0 + 1)
    return path[i0] + (path[i1] - path[i0]) * smooth01(x - i0)
  }
  for (let k = 0; k < total && start + k < out.l.length; k += 1) {
    const u = k / total
    const f0 = at(f0Path, u) * pitch * (1 + vib * 0.03 * Math.sin((k / SR) * TAU * vibHz)) * (1 + rough * 0.01 * rng.bi())
    let x = src.next(f0) + (rough > 0 ? sub.next(f0 * 0.5) * rough * 0.6 : 0)
    x = tilt.lowpass(x) + nz.white() * (breath + rough * 0.35)
    let y = 0
    for (let f = 0; f < 3; f += 1) {
      const fr = at(formantPath.map((row) => row[f]), u)
      fs[f].set(fr, 6 + f * 2)
      y += fs[f].bandpass(x) * (f === 0 ? 1 : f === 1 ? 0.7 : 0.35)
    }
    const env = Math.min(1, k / att, (total - k) / rel)
    const s = saturate(y * 1.3, drive) * env * amp
    out.l[start + k] += s * gl
    out.r[start + k] += s * gr
  }
}

type Critter = { label: string; f0: number[]; formants: number[][]; len: number; rough: number; breath: number; vibrato?: number; calls: number; gap: number; drive?: number }

const CRITTERS: Record<string, Critter> = {
  cat: { label: '猫喵', f0: [480, 760, 690, 450], formants: [[320, 2200, 3000], [800, 1300, 2600], [750, 1150, 2500], [380, 900, 2400]], len: 0.75, rough: 0.05, breath: 0.12, calls: 1, gap: 0.6 },
  kitten: { label: '小猫', f0: [750, 1050, 900], formants: [[400, 2400, 3300], [900, 1500, 2900], [450, 1000, 2600]], len: 0.5, rough: 0.02, breath: 0.1, calls: 2, gap: 0.45 },
  dog: { label: '狗叫', f0: [380, 560, 300], formants: [[450, 900, 2500], [750, 1200, 2600], [500, 900, 2400]], len: 0.16, rough: 0.55, breath: 0.25, calls: 2, gap: 0.28, drive: 2.5 },
  bigdog: { label: '大狗', f0: [200, 300, 170], formants: [[400, 800, 2300], [650, 1050, 2400], [420, 800, 2200]], len: 0.22, rough: 0.7, breath: 0.25, calls: 2, gap: 0.4, drive: 3 },
  wolf: { label: '狼嚎', f0: [300, 620, 640, 610, 430], formants: [[350, 800, 2400], [420, 900, 2500], [450, 950, 2500], [420, 850, 2400], [350, 750, 2300]], len: 2.6, rough: 0.05, breath: 0.2, vibrato: 0.4, calls: 1, gap: 0 },
  duck: { label: '鸭子嘎嘎', f0: [290, 270], formants: [[900, 1750, 2600], [850, 1650, 2500]], len: 0.13, rough: 0.35, breath: 0.2, calls: 3, gap: 0.2, drive: 2.5 },
  cow: { label: '牛哞', f0: [110, 140, 125, 90], formants: [[250, 700, 2300], [380, 800, 2300], [420, 850, 2400], [320, 700, 2200]], len: 1.8, rough: 0.2, breath: 0.15, calls: 1, gap: 0 },
  sheep: { label: '羊咩', f0: [320, 340, 300], formants: [[700, 1700, 2600], [750, 1750, 2700], [650, 1600, 2500]], len: 0.9, rough: 0.15, breath: 0.2, vibrato: 1, calls: 1, gap: 0 },
  pig: { label: '猪哼哼', f0: [160, 220, 150], formants: [[400, 800, 2200], [500, 900, 2300], [380, 750, 2100]], len: 0.18, rough: 0.8, breath: 0.4, calls: 3, gap: 0.16, drive: 2 },
  monster: { label: '怪兽低吼', f0: [70, 95, 85, 60], formants: [[380, 800, 2200], [600, 1000, 2300], [650, 1050, 2400], [420, 800, 2200]], len: 2, rough: 0.9, breath: 0.45, calls: 1, gap: 0, drive: 3.5 },
  dragon: { label: '巨龙咆哮', f0: [90, 150, 130, 70], formants: [[500, 1000, 2400], [800, 1300, 2600], [750, 1200, 2500], [450, 900, 2300]], len: 2.4, rough: 1, breath: 0.6, calls: 1, gap: 0, drive: 4 },
  zombie: { label: '僵尸呻吟', f0: [95, 110, 88, 80], formants: [[500, 900, 2300], [600, 1000, 2400], [450, 850, 2200], [420, 800, 2200]], len: 1.8, rough: 0.6, breath: 0.35, calls: 1, gap: 0, drive: 2 }
}

export const voice: SfxModel = {
  id: 'voice',
  label: '动物叫声',
  note: '猫、小猫、狗、大狗、狼嚎、鸭子、牛、羊、猪、怪兽、巨龙、僵尸',
  params: [
    choice('kind', '动物', Object.entries(CRITTERS).map(([id, c]) => [id, c.label] as const), 'cat'),
    num('pitch', '音高倍数', 0.4, 2.5, 1, { step: 0.01, jitter: 0.06 }),
    num('length', '长短倍数', 0.4, 2.5, 1, { step: 0.01, jitter: 0.08 }),
    num('calls', '叫几声', 0, 6, 0, { step: 1, hint: '0 = 这种动物默认' }),
    num('rough', '粗糙', -1, 1, -1, { step: 0.01, hint: '-1 = 默认' }),
    num('breath', '气声', -1, 1, -1, { step: 0.01, hint: '-1 = 默认' })
  ],
  render(p, { rng }) {
    const c = CRITTERS[p.s('kind')] ?? CRITTERS.cat
    const lenK = p.n('length')
    const calls = p.n('calls') > 0 ? Math.round(p.n('calls')) : c.calls
    const len = c.len * lenK
    const gap = c.gap * lenK
    const dur = calls * len + (calls - 1) * gap + 0.2
    const out = stereo(framesOf(dur))
    const rough = p.n('rough') >= 0 ? p.n('rough') : c.rough
    const breath = p.n('breath') >= 0 ? p.n('breath') : c.breath
    for (let k = 0; k < calls; k += 1) {
      const t0 = k * (len + gap)
      const var1 = 1 + rng.bi() * 0.05
      voiceCall(out, rng, t0, len * (k === calls - 1 ? 1.05 : 1), c.f0.map((f) => f * var1), c.formants, 0.5, 0, rough, p.n('pitch'), {
        breath,
        vibrato: c.vibrato ?? 0,
        attack: len < 0.3 ? 0.006 : 0.05,
        release: len < 0.3 ? 0.04 : len * 0.25,
        drive: c.drive
      })
    }
    return out
  }
}

type Bug = { label: string }

const BUGS: Record<string, Bug> = {
  cricket: { label: '蟋蟀' },
  cicada: { label: '蝉鸣' },
  bee: { label: '蜜蜂嗡嗡' },
  mosquito: { label: '蚊子' },
  fly: { label: '苍蝇' },
  frog: { label: '青蛙呱呱' },
  night: { label: '夏夜虫鸣' }
}

export const insect: SfxModel = {
  id: 'insect',
  label: '昆虫 / 蛙',
  note: '蟋蟀、蝉、蜜蜂、蚊子、苍蝇、青蛙、夏夜虫鸣',
  params: [
    choice('kind', '种类', Object.entries(BUGS).map(([id, b]) => [id, b.label] as const), 'cricket'),
    durParam(3, 0.5, 20),
    num('pitch', '音高倍数', 0.5, 2, 1, { step: 0.01, jitter: 0.04 }),
    num('rate', '节奏快慢', 0.3, 3, 1, { step: 0.01, jitter: 0.06 }),
    num('wander', '飞来飞去', 0, 1, 0.5, { step: 0.01 })
  ],
  render(p, { rng }) {
    const kind = p.s('kind')
    const dur = p.n('dur')
    const n = framesOf(dur)
    const out = stereo(n)
    const pitch = p.n('pitch')
    const rate = p.n('rate')
    const wander = p.n('wander')
    const fade = Math.min(0.3, dur * 0.2) * SR
    if (kind === 'cricket' || kind === 'night') {
      const bugs = kind === 'night' ? 6 : 1
      for (let b = 0; b < bugs; b += 1) {
        const r = rng.fork(b + 1)
        const f = 4400 * pitch * r.range(0.9, 1.12)
        const pan = kind === 'night' ? r.bi() * 0.9 : 0
        const chirpGap = r.range(0.45, 0.7) / rate
        for (let t = r.range(0, chirpGap); t < dur - 0.1; t += chirpGap * r.range(0.9, 1.1)) {
          const pulses = r.int(3, 4)
          for (let k = 0; k < pulses; k += 1) chirp(out, t + k * 0.028, f, f * 0.99, 0.02, (kind === 'night' ? 0.12 : 0.3) * r.range(0.7, 1), pan, { attack: 0.002, release: 0.006 })
        }
      }
      if (kind === 'night') {
        const nz = new Noise(rng.fork(20))
        const lp = new Svf(1200, 0.6)
        for (let i = 0; i < n; i += 1) {
          const y = lp.lowpass(nz.pink()) * 0.05 * Math.min(1, i / fade, (n - i) / fade)
          out.l[i] += y
          out.r[i] += y
        }
      }
      return out
    }
    if (kind === 'cicada') {
      const nz = new Noise(rng.fork(1))
      const bp = new Svf(5600 * pitch, 3)
      const bp2 = new Svf(6800 * pitch, 4)
      const swell = new Drift(rng.fork(2), 0.25 * rate, 0.5)
      for (let i = 0; i < n; i += 1) {
        const t = i / SR
        const am = 0.5 + 0.5 * Math.sin(t * TAU * 160 * rate)
        const s = swell.next()
        const x = nz.white() * am
        const y = (bp.bandpass(x) + bp2.bandpass(x) * 0.6) * (0.3 + 0.7 * s * s) * 0.5 * Math.min(1, i / fade, (n - i) / fade)
        out.l[i] = y
        out.r[i] = y * 0.9
      }
      return out
    }
    if (kind === 'frog') {
      for (let t = 0.05; t < dur - 0.3; t += rng.range(0.4, 0.9) / rate) {
        const len = rng.range(0.12, 0.25)
        const start = Math.round(t * SR)
        const total = Math.round(len * SR)
        const src = new Osc('pulse', 0, 0.15)
        const f1 = new Svf(420 * pitch, 5)
        const f2 = new Svf(1100 * pitch, 6)
        const pan = rng.bi() * 0.5
        const [gl, gr] = panGains(pan)
        for (let k = 0; k < total && start + k < n; k += 1) {
          const u = k / total
          const am = 0.5 + 0.5 * Math.sin((k / SR) * TAU * 28)
          const x = src.next(expLerp(180, 140, u) * pitch) * am
          const y = (f1.bandpass(x) + f2.bandpass(x) * 0.5) * Math.sin(Math.PI * u) * 0.5
          out.l[start + k] += y * gl
          out.r[start + k] += y * gr
        }
      }
      return out
    }
    // 飞虫：锯齿嗡声过共振峰，音高和声像随飞行乱晃
    const base = ({ bee: 220, mosquito: 620, fly: 190 } as Record<string, number>)[kind] ?? 220
    const saw = new Osc('saw')
    const f1 = new Svf(base * 3, 3)
    const f2 = new Svf(base * 7, 4)
    const pos = new Drift(rng.fork(3), 0.8, 0.5)
    const pv = new Drift(rng.fork(4), 1.5, 0.5)
    const near = new Drift(rng.fork(5), 0.5, 0.5)
    for (let i = 0; i < n; i += 1) {
      const d = pv.next()
      const f = base * pitch * (0.93 + 0.14 * d * wander + (1 - wander) * 0.07)
      const x = saw.next(f * (1 + 0.01 * Math.sin((i / SR) * TAU * 11)))
      const y = (f1.bandpass(x) + f2.bandpass(x) * 0.6 + x * 0.1) * 0.35
      const closeness = 0.4 + 0.6 * (wander > 0 ? near.next() : 0.7)
      const [gl, gr] = panGains((pos.next() * 2 - 1) * wander * 0.9)
      const e = Math.min(1, i / fade, (n - i) / fade) * closeness
      out.l[i] = y * gl * e * 1.4
      out.r[i] = y * gr * e * 1.4
    }
    return out
  }
}
