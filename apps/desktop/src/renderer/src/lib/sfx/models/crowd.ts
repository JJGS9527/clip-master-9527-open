/**
 * 人群：鼓掌、欢呼、人声嘈杂、哄笑、嘘声。
 *
 * 掌声 = 很多人各自按 3–6 下 / 秒的节奏拍手，每下是一小团带通噪声；
 * 人声类用共振峰合成出一群「不说具体字」的嗓音，再整体压低、拉宽。
 */
import { Drift, Noise, SR, Svf, framesOf, smooth01, stereo } from '../dsp'
import type { SfxModel } from '../types'
import { voiceCall } from './animal'
import { burst, choice, durParam, num } from './kit'

const VOWELS = [
  [800, 1200, 2500],
  [500, 1700, 2500],
  [300, 2200, 2900],
  [450, 850, 2400],
  [350, 800, 2300]
]

export const crowd: SfxModel = {
  id: 'crowd',
  label: '人群',
  note: '鼓掌、热烈欢呼、人声嘈杂、哄堂大笑、嘘声',
  params: [
    choice('mode', '类型', [['applause', '鼓掌'], ['cheer', '欢呼'], ['murmur', '人声嘈杂'], ['laugh', '哄笑'], ['boo', '嘘声']], 'applause'),
    durParam(4, 0.5, 20),
    num('people', '人数', 1, 200, 40, { step: 1, jitter: 0.1 }),
    num('energy', '热烈程度', 0, 1, 0.6, { step: 0.01 }),
    choice('shape', '起伏', [['swell', '渐起渐落'], ['burst', '一下爆发'], ['steady', '平稳']], 'swell'),
    num('distance', '距离', 0, 1, 0.3, { step: 0.01 })
  ],
  render(p, { rng }) {
    const mode = p.s('mode')
    const dur = p.n('dur')
    const out = stereo(framesOf(dur + 0.4))
    const people = Math.max(1, Math.round(p.n('people')))
    const energy = p.n('energy')
    const shape = p.s('shape')
    const far = p.n('distance')
    const level = (t: number): number => {
      const u = t / dur
      if (shape === 'burst') return Math.min(1, u / 0.04) * Math.pow(1 - u, 1.2)
      if (shape === 'steady') return Math.min(1, u / 0.1, (1 - u) / 0.1)
      return smooth01(u / 0.25) * (1 - smooth01((u - 0.6) / 0.4))
    }
    if (mode === 'applause') {
      const n = Math.min(people, 120)
      for (let k = 0; k < n; k += 1) {
        const r = rng.fork(k + 1)
        const period = 1 / r.range(3, 5.5 + energy * 2)
        const pan = r.bi() * 0.95
        const f = r.range(900, 2400) * (1 - far * 0.3)
        let t = r.range(0, period)
        while (t < dur) {
          const lv = level(t)
          if (lv > 0.02 && r.next() < lv * (0.6 + 0.4 * energy)) {
            burst(out, r, t, 0.025, f * r.range(0.9, 1.1), r.range(1, 2.2), r.range(0.4, 1) * lv * 0.35, pan, { t60: r.range(0.012, 0.03) })
          }
          t += period * r.range(0.85, 1.15)
        }
      }
      return out
    }
    if (mode === 'murmur') {
      // 很多个低声说话的「音节流」：元音在 4–6Hz 地换，整体压暗
      const voices = Math.min(24, Math.max(3, Math.round(people / 3)))
      for (let v = 0; v < voices; v += 1) {
        const r = rng.fork(v + 50)
        const f0 = r.range(95, 240)
        let t = r.range(0, 0.6)
        while (t < dur - 0.2) {
          const len = r.range(0.12, 0.35)
          const a = r.pick(VOWELS)
          const b = r.pick(VOWELS)
          voiceCall(out, r, t, len, [f0, f0 * r.range(0.9, 1.15)], [a, b], 0.05 * level(t + len / 2) * (1.2 - far), r.bi() * 0.9, 0.05, 1, { breath: 0.3, attack: 0.03, release: 0.05, drive: 1.1 })
          t += len + r.range(0.02, 0.25)
        }
      }
      darken(out, 2800 * (1 - far * 0.5))
      return out
    }
    // 欢呼 / 哄笑 / 嘘声：一群持续的嗓音
    const voices = Math.min(28, Math.max(3, Math.round(people / 2.5)))
    for (let v = 0; v < voices; v += 1) {
      const r = rng.fork(v + 100)
      const f0 = r.range(mode === 'boo' ? 110 : 180, mode === 'boo' ? 200 : 420)
      const start = r.range(0, dur * 0.15)
      const len = Math.max(0.3, dur * r.range(0.55, 0.9) - start)
      if (mode === 'laugh') {
        // 「哈 哈 哈」：一串短促的 a 音，音高逐步往下
        let t = start
        let f = f0 * 1.2
        while (t < dur * 0.9) {
          const syl = r.range(0.09, 0.14)
          voiceCall(out, r, t, syl, [f, f * 0.95], [VOWELS[0], VOWELS[0]], 0.09 * level(t) * (1.2 - far), r.bi() * 0.9, 0.1, 1, { breath: 0.45, attack: 0.01, release: 0.04, drive: 1.3 })
          t += syl + r.range(0.04, 0.09)
          f *= 0.985
        }
        continue
      }
      const vowel = mode === 'boo' ? [VOWELS[4], VOWELS[3]] : [VOWELS[1], VOWELS[0], VOWELS[4]]
      const contour = mode === 'boo' ? [f0, f0 * 0.98, f0 * 0.93] : [f0, f0 * (1.15 + energy * 0.25), f0 * 1.05]
      voiceCall(out, r, start, len, contour, vowel, 0.07 * (1.2 - far), r.bi() * 0.95, 0.1, 1, { breath: 0.35, vibrato: 0.3, attack: 0.2, release: len * 0.3, drive: 1.2 })
    }
    darken(out, (mode === 'boo' ? 2200 : 3800) * (1 - far * 0.5))
    if (mode === 'cheer' && energy > 0.4) {
      // 欢呼里总夹着掌声
      const claps = new Noise(rng.fork(200))
      const bp = new Svf(1500, 1.2)
      const d = new Drift(rng.fork(201), 18, 0.5)
      const nd = framesOf(dur)
      for (let i = 0; i < nd; i += 1) {
        const y = bp.bandpass(claps.white()) * Math.pow(d.next(), 3) * 0.25 * level(i / SR) * energy
        out.l[i] += y
        out.r[i] += y * 0.9
      }
    }
    return out
  }
}

function darken(out: ReturnType<typeof stereo>, cutoff: number): void {
  const l = new Svf(cutoff, 0.7)
  const r = new Svf(cutoff, 0.7)
  for (let i = 0; i < out.l.length; i += 1) {
    out.l[i] = l.lowpass(out.l[i])
    out.r[i] = r.lowpass(out.r[i])
  }
}
