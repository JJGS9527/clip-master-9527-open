/**
 * 机械类：钟表、棘轮、齿轮、电机、舵机、电钻、打字机、门吱呀 / 开关门、抽屉、锁、电梯、泄压、
 * 工厂机器、相机快门、拉链、剪刀。
 *
 * 吱呀声用「黏滑摩擦」：一串周期在抖动、整体音高在滑动的冲激，去激发木头的几个共振峰 ——
 * 这正是门轴、旧地板、绳索真实发声的方式。
 */
import { Drift, Noise, Osc, SR, Sine, Svf, TAU, expLerp, framesOf, saturate, smooth01, stereo } from '../dsp'
import type { SfxModel } from '../types'
import { MATERIALS } from './impact'
import { burst, choice, durParam, num, ring, strike, thump, tick } from './kit'
import { BELL_MATERIALS } from './bell'

export const mech: SfxModel = {
  id: 'mech',
  label: '机械',
  note: '钟表滴答、棘轮、齿轮、电机、舵机、电钻、打字机、门吱呀、开门关门、抽屉、锁、电梯到站、泄压、工厂机器、快门、拉链、剪刀',
  params: [
    choice('mode', '类型', [
      ['clock', '钟表滴答'], ['ratchet', '棘轮'], ['gears', '齿轮转动'], ['motor', '电机'], ['servo', '舵机 / 机械臂'], ['drill', '电钻'],
      ['typewriter', '打字机'], ['creak', '门吱呀'], ['door', '开门关门'], ['drawer', '抽屉'], ['lock', '开锁'], ['elevator', '电梯到站'],
      ['steam', '泄压 / 蒸汽'], ['machine', '工厂机器'], ['shutter', '相机快门'], ['zipper', '拉链'], ['scissors', '剪刀']
    ], 'clock'),
    durParam(2, 0.1, 15),
    num('rate', '速度', 0.2, 4, 1, { step: 0.01, jitter: 0.05 }),
    num('pitch', '音高倍数', 0.4, 2.5, 1, { step: 0.01, jitter: 0.05 }),
    num('load', '负载 / 用力', 0, 1, 0.5, { step: 0.01 }),
    num('rough', '粗糙 / 老旧', 0, 1, 0.4, { step: 0.01 })
  ],
  render(p, { rng }) {
    const mode = p.s('mode')
    const dur = p.n('dur')
    const n = framesOf(dur + 0.25)
    const out = stereo(n)
    const nd = framesOf(dur)
    const rate = p.n('rate')
    const pitch = p.n('pitch')
    const load = p.n('load')
    const rough = p.n('rough')
    const fade = (i: number): number => Math.min(1, i / (0.02 * SR), (nd - i) / (0.05 * SR))
    switch (mode) {
      case 'clock': {
        // 滴 / 答 交替：一高一低两种小木 / 金属咔哒
        let k = 0
        for (let t = 0.02; t < dur; t += 0.5 / rate, k += 1) {
          const hi = k % 2 === 0
          tick(out, t, 0.4)
          strike(out, rng, t, (hi ? 3100 : 2200) * pitch, [[1, 1, 0.025], [1.7, 0.5, 0.015], [2.6, 0.3, 0.01]], 0.4, { spread: 0.05, hardness: 0.9 })
          ring(out, t, (hi ? 1300 : 900) * pitch, 0.04, 0.12)
        }
        return out
      }
      case 'ratchet':
      case 'gears':
      case 'zipper': {
        const base = mode === 'ratchet' ? 16 : mode === 'gears' ? 55 : 120
        let t = 0.01
        while (t < dur) {
          const u = t / dur
          const r = base * rate * (mode === 'zipper' ? 0.6 + 0.8 * Math.sin(Math.PI * u) : 1) * (1 + rough * 0.2 * rng.bi())
          const amp = mode === 'zipper' ? 0.25 : 0.4
          tick(out, t, amp * 0.5)
          if (mode === 'zipper') burst(out, rng, t, 0.003, 3200 * pitch, 1.5, amp, 0, { t60: 0.002 })
          else strike(out, rng, t, rng.range(2600, 3400) * pitch, [[1, 1, mode === 'ratchet' ? 0.04 : 0.02], [1.9, 0.4, 0.015]], amp, { spread: 0.1, hardness: 0.9 })
          t += 1 / Math.max(1, r)
        }
        if (mode === 'gears') addHum(out, rng, nd, 90 * rate * pitch, 0.12, fade)
        if (mode === 'zipper') burst(out, rng, 0, dur, 2500 * pitch, 0.7, 0.15, 0, { attack: 0.05, t60: dur * 2 })
        return out
      }
      case 'motor':
      case 'servo':
      case 'drill': {
        const saw = new Osc('saw')
        const s2 = new Sine()
        const lp = new Svf(2000, 0.9)
        const nz = new Noise(rng.fork(1))
        const brush = new Svf(4000, 1)
        const d = new Drift(rng.fork(2), 3, 0.5)
        const bursts = mode === 'servo' ? Array.from({ length: Math.max(1, Math.round(dur * 1.5 * rate)) }, (_, k) => ({ t: (k * dur) / Math.max(1, Math.round(dur * 1.5 * rate)), up: k % 2 === 0 })) : []
        for (let i = 0; i < nd; i += 1) {
          const t = i / SR
          const u = i / nd
          let speed: number
          let env: number
          if (mode === 'servo') {
            const seg = bursts.length ? Math.min(bursts.length - 1, Math.floor(u * bursts.length)) : 0
            const lu = u * bursts.length - seg
            speed = bursts[seg]?.up ? 0.6 + 0.4 * smooth01(lu) : 1 - 0.4 * smooth01(lu)
            env = lu < 0.7 ? Math.min(1, lu / 0.05) : Math.max(0, 1 - (lu - 0.7) / 0.1)
          } else {
            speed = smooth01(u / 0.15) * (1 - 0.6 * smooth01((u - 0.85) / 0.15)) * (1 - load * 0.15 * d.next())
            env = fade(i)
          }
          const f = (mode === 'drill' ? 320 : mode === 'servo' ? 180 : 140) * pitch * speed * rate
          const x = saw.next(Math.max(5, f)) * 0.5 + s2.next(f * 2) * 0.3
          lp.set(800 + 4000 * speed, 1)
          const bn = brush.bandpass(nz.white()) * 0.08 * speed * (0.5 + 0.5 * Math.sin(t * TAU * f * 3))
          const y = saturate(lp.lowpass(x) + bn, 1.3 + load) * env * 0.45
          out.l[i] = y
          out.r[i] = y
        }
        if (mode === 'servo') for (const b of bursts) tick(out, b.t + (dur / bursts.length) * 0.78, 0.3)
        return out
      }
      case 'typewriter': {
        let t = 0.02
        let keys = 0
        while (t < dur - 0.4) {
          strike(out, rng, t, rng.range(900, 1400) * pitch, MATERIALS.metal.slice(0, 5), 0.25, { spread: 0.2, hardness: 0.95, decay: 0.12 })
          thump(out, t, 180, 120, 0.005, 0.03, 0.4, 0)
          burst(out, rng, t, 0.006, 3500, 1, 0.5, rng.bi() * 0.2, { t60: 0.004 })
          keys += 1
          t += rng.range(0.07, 0.2) / rate
        }
        if (keys > 3) {
          // 行末「叮」+ 回车
          ring(out, t, 2800, 1.2, 0.35)
          ring(out, t, 2800 * 2.76, 0.5, 0.1)
          for (let k = 0; k < 8; k += 1) tick(out, t + 0.12 + k * 0.025, 0.2)
          burst(out, rng, t + 0.1, 0.25, 2000, 0.8, 0.2, 0, { attack: 0.02, t60: 0.2 })
        }
        return out
      }
      case 'creak':
      case 'door':
      case 'drawer': {
        const creakLen = mode === 'door' ? dur * 0.65 : mode === 'drawer' ? dur * 0.7 : dur
        if (mode !== 'drawer') creak(out, rng, 0.02, creakLen, pitch, rough, load)
        if (mode === 'drawer') burst(out, rng, 0.02, creakLen, 900 * pitch, 0.7, 0.4, 0, { attack: 0.05, t60: creakLen * 3 })
        if (mode !== 'creak') {
          const t = Math.min(dur - 0.05, creakLen + 0.05)
          thump(out, t, 110 * pitch, 70, 0.02, 0.25, 0.85, 0, { drive: 1.4 })
          strike(out, rng, t, 240 * pitch, MATERIALS.wood, 0.4, { hardness: 0.7 })
          tick(out, t + 0.03, 0.4)
          strike(out, rng, t + 0.03, 2100, [[1, 1, 0.04], [2.3, 0.5, 0.02]], 0.3, { hardness: 0.9 })
        }
        return out
      }
      case 'lock': {
        burst(out, rng, 0.02, 0.2, 3000 * pitch, 1.2, 0.2, 0, { attack: 0.02, t60: 0.2 })
        for (const [t, a] of [[0.3, 0.5], [0.42, 0.35], [0.62, 0.7]] as const) {
          tick(out, t, a * 0.6)
          strike(out, rng, t, rng.range(1800, 2600) * pitch, [[1, 1, 0.05], [1.8, 0.6, 0.03], [2.7, 0.3, 0.02]], a, { hardness: 0.9 })
          thump(out, t, 300, 180, 0.005, 0.04, a * 0.3, 0)
        }
        return out
      }
      case 'elevator': {
        addHum(out, rng, nd, 100 * pitch, 0.08, fade)
        const mat = BELL_MATERIALS.bar
        for (const [t, f] of [[dur * 0.3, 1319], [dur * 0.3 + 0.3, 1047]] as const) mat.table.forEach(([r, a, t60]) => ring(out, t, f * pitch * r, t60, a * 0.35))
        burst(out, rng, dur * 0.65, dur * 0.3, 1200, 0.8, 0.15, -0.3, { attack: 0.05, t60: dur * 0.4 })
        return out
      }
      case 'steam': {
        const nz = new Noise(rng.fork(3))
        const bp = new Svf(3500, 0.9)
        const low = new Svf(200, 0.7)
        for (let i = 0; i < nd; i += 1) {
          const u = i / nd
          const env = Math.min(1, u / 0.02) * (u < 0.7 ? 1 : Math.pow((1 - u) / 0.3, 1.5))
          bp.set(expLerp(4500, 2500, u) * pitch, 0.9)
          const y = (bp.bandpass(nz.white()) * 0.6 + low.lowpass(nz.brown()) * load) * env
          out.l[i] = y
          out.r[i] = y * 0.95
        }
        return out
      }
      case 'machine': {
        addHum(out, rng, nd, 50 * pitch, 0.1, fade)
        const cycle = 0.8 / rate
        for (let t = 0.05; t < dur - 0.1; t += cycle) {
          thump(out, t, 90, 50, 0.02, 0.2, 0.6, 0, { drive: 1.5 })
          strike(out, rng, t + cycle * 0.35, 600 * pitch, MATERIALS.metal.slice(0, 6), 0.3, { hardness: 0.8, decay: 0.3 })
          burst(out, rng, t + cycle * 0.55, cycle * 0.3, 3000, 0.8, 0.2 * load, 0, { attack: 0.01, t60: cycle * 0.3 })
        }
        return out
      }
      case 'shutter': {
        // 反光板拍下 + 快门帘 + 马达上弦
        tick(out, 0.005, 0.6)
        strike(out, rng, 0.005, 1800 * pitch, [[1, 1, 0.02], [2.1, 0.5, 0.012]], 0.5, { hardness: 0.9 })
        thump(out, 0.005, 400, 200, 0.005, 0.03, 0.3, 0)
        tick(out, 0.06 / rate, 0.5)
        burst(out, rng, 0.06 / rate, 0.012, 4500 * pitch, 1.4, 0.6, 0, { t60: 0.006 })
        if (load > 0.3) {
          const saw = new Osc('saw')
          const lp = new Svf(1500, 1)
          const s0 = Math.round((0.12 / rate) * SR)
          const len = Math.round(0.25 * SR)
          for (let k = 0; k < len && s0 + k < n; k += 1) {
            const y = lp.lowpass(saw.next(420 * pitch)) * 0.12 * Math.sin((Math.PI * k) / len) * load
            out.l[s0 + k] += y
            out.r[s0 + k] += y
          }
        }
        return out
      }
      default: {
        // 剪刀：两下「咔嚓」= 刃口摩擦的金属刮擦 + 合拢的咔
        for (const t of [0.02, 0.02 + 0.35 / rate]) {
          burst(out, rng, t, 0.12, 5200 * pitch, 2, 0.3, 0, { attack: 0.01, t60: 0.1 })
          strike(out, rng, t + 0.1, 3800 * pitch, [[1, 1, 0.08], [1.6, 0.5, 0.05], [2.4, 0.3, 0.03]], 0.35, { hardness: 0.95 })
          tick(out, t + 0.1, 0.4)
        }
        return out
      }
    }
  }
}

function addHum(out: ReturnType<typeof stereo>, rng: { fork: (s: number) => import('../rng').Rng }, nd: number, f: number, amp: number, fade: (i: number) => number): void {
  const a = new Sine()
  const b = new Sine()
  const nz = new Noise(rng.fork(40))
  const lp = new Svf(300, 0.7)
  for (let i = 0; i < nd && i < out.l.length; i += 1) {
    const y = (a.next(f) * 0.7 + b.next(f * 2) * 0.3 + lp.lowpass(nz.brown()) * 0.6) * amp * fade(i)
    out.l[i] += y
    out.r[i] += y
  }
}

/** 黏滑摩擦的吱呀声 */
function creak(out: ReturnType<typeof stereo>, rng: import('../rng').Rng, t0: number, len: number, pitch: number, rough: number, load: number): void {
  const start = Math.round(t0 * SR)
  const total = Math.round(len * SR)
  const f = [new Svf(480 * pitch, 6), new Svf(1150 * pitch, 7), new Svf(2350 * pitch, 8)]
  const d = new Drift(rng.fork(50), 1.8, 0.5)
  let phase = 0
  for (let k = 0; k < total && start + k < out.l.length; k += 1) {
    const u = k / total
    const dv = d.next()
    // 音高：起步高、中段拖长变低、结尾又往上翘一点
    const base = expLerp(260, 70, Math.sin(Math.PI * u * 0.8)) * (0.7 + 0.6 * dv) * pitch
    phase += base / SR * (1 + rough * 0.25 * rng.bi())
    let x = 0
    if (phase >= 1) {
      phase -= 1
      x = (0.5 + 0.5 * rng.next()) * (0.4 + load * 0.6)
    }
    let y = 0
    for (let i = 0; i < 3; i += 1) y += f[i].bandpass(x) * (1 - i * 0.25)
    const env = Math.min(1, u / 0.05, (1 - u) / 0.08) * (0.6 + 0.4 * dv)
    out.l[start + k] += y * env * 0.8
    out.r[start + k] += y * env * 0.75
  }
}
