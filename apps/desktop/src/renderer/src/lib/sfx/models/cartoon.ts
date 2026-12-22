/**
 * 卡通类：弹簧、滑音哨、啵、吱吱、咚、嗖、下落哨、旋转、啪叽、蹑手蹑脚、颤抖、悲伤长号。
 *
 * 卡通音效的共同点是「夸张的音高轮廓」：物理上不可能的滑音、衰减的大颤音、
 * 越抖越快的颤动。所以这里几乎都是一个干净的音源 + 一条精心设计的频率曲线。
 */
import { Noise, Osc, SR, Sine, Svf, TAU, expLerp, framesOf, saturate, smooth01, stereo } from '../dsp'
import type { SfxModel } from '../types'
import { burst, chirp, choice, num, ring, strike, thump } from './kit'
import { MATERIALS } from './impact'
import { bubble } from './nature'

export const cartoon: SfxModel = {
  id: 'cartoon',
  label: '卡通',
  note: '弹簧 boing、滑音哨、啵、橡皮鸭吱吱、敲头咚、嗖一下溜走、下落哨、旋转、啪叽、蹑手蹑脚、颤抖、悲伤长号',
  params: [
    choice('mode', '动作', [
      ['boing', '弹簧 boing'], ['slide', '滑音哨'], ['pop', '啵（拔塞子）'], ['squeak', '橡皮玩具吱吱'], ['bonk', '敲头咚'],
      ['zip', '嗖一下溜走'], ['fall', '下落哨'], ['spin', '旋转'], ['splat', '啪叽'], ['tiptoe', '蹑手蹑脚'],
      ['wobble', '颤抖晃动'], ['trombone', '悲伤长号'], ['blink', '眨眼叮']
    ], 'boing'),
    num('pitch', '音高倍数', 0.4, 4, 1, { step: 0.01, jitter: 0.05 }),
    num('length', '长短倍数', 0.4, 3, 1, { step: 0.01, jitter: 0.06 }),
    num('amount', '夸张程度', 0, 1, 0.6, { step: 0.01 }),
    choice('dir', '方向', [['up', '向上'], ['down', '向下'], ['updown', '上去再下来']], 'up', { only: ['slide', 'zip'] })
  ],
  render(p, { rng }) {
    const mode = p.s('mode')
    const pitch = p.n('pitch')
    const L = p.n('length')
    const amount = p.n('amount')
    const lens: Record<string, number> = { boing: 0.9, slide: 0.9, pop: 0.25, squeak: 0.3, bonk: 0.5, zip: 0.35, fall: 1.8, spin: 1.2, splat: 0.6, tiptoe: 1.4, wobble: 1.2, trombone: 2.6, blink: 0.35 }
    const dur = (lens[mode] ?? 1) * L
    const n = framesOf(dur + 0.3)
    const out = stereo(n)
    const nd = framesOf(dur)
    if (mode === 'boing') {
      // 弹簧：基音缓升 + 大颤音逐渐变小，谐波一点点
      const tri = new Osc('tri')
      const s2 = new Sine()
      for (let i = 0; i < nd; i += 1) {
        const t = i / SR
        const u = i / nd
        const vib = Math.exp(-t / (0.25 * L)) * (0.25 + 0.35 * amount)
        const f = 170 * pitch * (1 + 0.25 * u) * (1 + vib * Math.sin(t * TAU * 13))
        const y = (tri.next(f) * 0.7 + s2.next(f * 2) * 0.2) * Math.pow(1 - u, 1.4) * Math.min(1, i / 60)
        out.l[i] = y * 0.6
        out.r[i] = y * 0.6
      }
      return out
    }
    if (mode === 'slide' || mode === 'zip' || mode === 'fall') {
      const dir = mode === 'fall' ? 'down' : p.s('dir')
      const s = new Sine()
      const nz = new Noise(rng.fork(1))
      const bp = new Svf(1500, 4)
      const lo = (mode === 'zip' ? 300 : mode === 'fall' ? 420 : 380) * pitch
      const hi = (mode === 'zip' ? 2600 : mode === 'fall' ? 2100 : 1500) * pitch * (0.7 + 0.5 * amount)
      for (let i = 0; i < nd; i += 1) {
        const u = i / nd
        let k: number
        if (dir === 'down') k = 1 - u
        else if (dir === 'updown') k = Math.sin(Math.PI * u)
        else k = u
        const f = expLerp(lo, hi, smooth01(k)) * (1 + (mode === 'zip' ? 0 : 0.012) * Math.sin(u * dur * TAU * 6))
        bp.set(f, 4)
        const breath = bp.bandpass(nz.white()) * 0.12
        const env = Math.min(1, u / (mode === 'zip' ? 0.05 : 0.08), (1 - u) / (mode === 'fall' ? 0.02 : 0.1))
        const y = (s.next(f) * 0.5 + breath) * env
        out.l[i] = y
        out.r[i] = y
      }
      if (mode === 'zip') burst(out, rng, 0, dur, 3000, 0.9, 0.25, 0.4, { attack: 0.02, t60: dur })
      return out
    }
    if (mode === 'pop') {
      chirp(out, 0, 380 * pitch, 1500 * pitch * (0.7 + 0.5 * amount), 0.05 * L, 0.7, 0, { attack: 0.001, release: 0.03 })
      burst(out, rng, 0, 0.006, 2500, 1, 0.5, 0, { t60: 0.004 })
      thump(out, 0, 240 * pitch, 150 * pitch, 0.01, 0.06, 0.25, 0)
      return out
    }
    if (mode === 'squeak') {
      const src = new Osc('pulse', 0, 0.2)
      const f1 = new Svf(2400, 5)
      const f2 = new Svf(3500, 6)
      for (let i = 0; i < nd; i += 1) {
        const u = i / nd
        const f = expLerp(720, 1250, Math.sin(Math.PI * Math.min(1, u * 1.2))) * pitch
        const x = src.next(f)
        const y = (f1.bandpass(x) + f2.bandpass(x) * 0.5) * Math.sin(Math.PI * u) * 0.45
        out.l[i] = y
        out.r[i] = y
      }
      return out
    }
    if (mode === 'bonk') {
      strike(out, rng, 0, 520 * pitch, MATERIALS.wood, 0.6, { spread: 0.1, hardness: 0.8, decay: 1.5 })
      chirp(out, 0, 330 * pitch, 110 * pitch, 0.25 * L, 0.45, 0, { attack: 0.001, release: 0.08, t60: 0.3 })
      burst(out, rng, 0, 0.006, 3000, 1, 0.5, 0, { t60: 0.003 })
      return out
    }
    if (mode === 'spin') {
      const s = new Sine()
      const m = new Sine()
      for (let i = 0; i < nd; i += 1) {
        const u = i / nd
        const t = i / SR
        const rate = 5 + 18 * u
        const am = 0.55 + 0.45 * Math.sin(t * TAU * rate)
        const f = expLerp(260, 900, u) * pitch
        const y = Math.sin(s.phase * TAU + 1.5 * amount * m.next(f * 1.5)) * am * Math.min(1, u / 0.1, (1 - u) / 0.1) * 0.45
        s.next(f)
        out.l[i] = y * (0.6 + 0.4 * Math.sin(t * TAU * rate * 0.5))
        out.r[i] = y * (0.6 - 0.4 * Math.sin(t * TAU * rate * 0.5))
      }
      return out
    }
    if (mode === 'splat') {
      burst(out, rng, 0, 0.25 * L, 1400, 0.7, 0.9, 0, { mode: 'lp', t60: 0.15, attack: 0.002 })
      thump(out, 0, 160 * pitch, 70, 0.02, 0.15, 0.6, 0, { drive: 1.5 })
      for (let k = 0; k < 10; k += 1) bubble(out, 0.02 + rng.next() * 0.3 * L, rng.range(300, 1100) * pitch, 0.2 * rng.next(), rng.bi() * 0.6, 0.4)
      return out
    }
    if (mode === 'tiptoe') {
      // 拨弦一步一个音，上下交替
      const steps = [0, 4, 2, 5, 3, 7, 5, 9]
      const stepLen = dur / steps.length
      steps.forEach((s, k) => {
        const f = 392 * pitch * Math.pow(2, s / 12)
        strike(out, rng, k * stepLen, f, [[1, 1, 0.12], [2, 0.3, 0.06], [3, 0.1, 0.04]], 0.45, { spread: 0.2, hardness: 0.6 })
        burst(out, rng, k * stepLen, 0.004, f * 4, 1.2, 0.15, 0, { t60: 0.003 })
      })
      return out
    }
    if (mode === 'wobble') {
      const tri = new Osc('tri')
      for (let i = 0; i < nd; i += 1) {
        const t = i / SR
        const u = i / nd
        const f = 220 * pitch * (1 + (0.1 + 0.25 * amount) * Math.sin(t * TAU * (6 + 4 * u)))
        const y = tri.next(f) * Math.min(1, u / 0.05, (1 - u) / 0.15) * 0.5
        out.l[i] = y
        out.r[i] = y
      }
      return out
    }
    if (mode === 'blink') {
      chirp(out, 0, 1600 * pitch, 3200 * pitch, 0.06, 0.4, 0, { attack: 0.002, release: 0.03 })
      ring(out, 0.05, 3200 * pitch, 0.25, 0.25, 0)
      return out
    }
    // 悲伤长号「哇 哇 哇 哇——」：四个半音下行，最后一个带颤音
    const notes = [233, 220, 208, 196]
    const saw = new Osc('saw')
    const wah = new Svf(800, 3)
    const lp = new Svf(3000, 0.7)
    const noteLen = dur / 5.2
    for (let i = 0; i < nd; i += 1) {
      const t = i / SR
      const idx = Math.min(3, Math.floor(t / noteLen))
      const lt = t - idx * noteLen
      const len = idx === 3 ? dur - 3 * noteLen : noteLen
      const u = lt / len
      const vib = idx === 3 ? 0.03 * Math.min(1, u * 3) * Math.sin(t * TAU * 5.5) : 0
      const bend = idx === 3 ? -0.06 * u * u : -0.02 * u
      const f = notes[idx] * pitch * (1 + vib + bend)
      wah.set(expLerp(500, 1500, Math.sin(Math.PI * Math.min(1, u * (idx === 3 ? 0.6 : 1)))), 2.5)
      const x = saw.next(f)
      const env = Math.min(1, lt / 0.03) * Math.min(1, (len - lt) / 0.04)
      const y = lp.lowpass(saturate(wah.bandpass(x) * 1.2 + x * 0.1, 1.5)) * env * 0.55
      out.l[i] = y
      out.r[i] = y
    }
    return out
  }
}
