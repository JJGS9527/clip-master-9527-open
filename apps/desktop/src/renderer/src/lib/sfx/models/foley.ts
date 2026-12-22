/**
 * 拟音 / 生活：敲门、脚步、翻页、揉纸、衣物摩擦、拍手、响指、心跳、呼吸、塑料袋、纸箱、盖章、放杯子。
 *
 * 脚步 = 脚跟 + 脚掌两次着地，再叠上地面的「材质」（沙砾是一把碎颗粒、雪是闷的嘎吱、
 * 木地板有空腔共鸣、高跟鞋是又尖又短的咔）。
 */
import { Drift, Impulses, Noise, SR, Svf, framesOf, stereo } from '../dsp'
import type { SfxModel } from '../types'
import { MATERIALS } from './impact'
import { burst, choice, durParam, num, ring, strike, thump, tick } from './kit'

const SURFACES: Record<string, { label: string }> = {
  wood: { label: '木地板' },
  concrete: { label: '水泥地' },
  tile: { label: '瓷砖' },
  gravel: { label: '碎石路' },
  grass: { label: '草地' },
  snow: { label: '雪地' },
  metal: { label: '铁板' },
  heels: { label: '高跟鞋' }
}

export const foley: SfxModel = {
  id: 'foley',
  label: '拟音 / 生活',
  note: '敲门、脚步、翻页、揉纸、衣物摩擦、拍手、响指、心跳、呼吸、塑料袋、纸箱、盖章、放下杯子',
  params: [
    choice('mode', '类型', [
      ['knock', '敲门'], ['steps', '脚步'], ['page', '翻页'], ['paper', '揉纸团'], ['cloth', '衣物摩擦'], ['clap', '拍手'],
      ['snap', '打响指'], ['heartbeat', '心跳'], ['breath', '呼吸'], ['bag', '塑料袋'], ['box', '纸箱'], ['stamp', '盖章'], ['cup', '放下杯子']
    ], 'knock'),
    durParam(1.5, 0.1, 15),
    num('count', '次数', 0, 30, 0, { step: 1, hint: '0 = 这种声音的默认次数' }),
    num('rate', '快慢', 0.3, 3, 1, { step: 0.01, jitter: 0.06 }),
    choice('surface', '地面', Object.entries(SURFACES).map(([id, s]) => [id, s.label] as const), 'wood', { only: ['steps'] }),
    num('weight', '力度 / 体重', 0, 1, 0.5, { step: 0.01, jitter: 0.08 }),
    num('pitch', '音高倍数', 0.5, 2, 1, { step: 0.01, jitter: 0.05 })
  ],
  render(p, { rng }) {
    const mode = p.s('mode')
    const dur = p.n('dur')
    const n = framesOf(dur + 0.3)
    const out = stereo(n)
    const nd = framesOf(dur)
    const rate = p.n('rate')
    const weight = p.n('weight')
    const pitch = p.n('pitch')
    const countDefault: Record<string, number> = { knock: 3, steps: 6, clap: 1, snap: 1, heartbeat: 4, breath: 2, stamp: 1, cup: 1 }
    const count = p.n('count') > 0 ? Math.round(p.n('count')) : countDefault[mode] ?? 1
    switch (mode) {
      case 'knock': {
        // 门板：低频空腔 + 木头模态，指节的硬咔
        for (let k = 0; k < count; k += 1) {
          const t = 0.01 + k * (0.17 / rate) + (k === count - 1 && count > 2 ? 0.02 : 0)
          const v = (0.75 + 0.25 * rng.next()) * (0.5 + weight * 0.5)
          thump(out, t, 150 * pitch, 110 * pitch, 0.01, 0.12, v * 0.7, 0)
          strike(out, rng, t, 230 * pitch, MATERIALS.wood, v * 0.5, { hardness: 0.75, decay: 1.4, spread: 0.1 })
          burst(out, rng, t, 0.006, 2600 * pitch, 1, v * 0.5, 0, { t60: 0.004 })
        }
        return out
      }
      case 'steps': {
        const surface = p.s('surface')
        const gap = 0.52 / rate
        for (let k = 0; k < count; k += 1) {
          const t = 0.02 + k * gap * (1 + rng.bi() * 0.04)
          const pan = (k % 2 ? 0.12 : -0.12)
          const v = (0.7 + 0.3 * rng.next()) * (0.4 + weight * 0.6)
          footstep(out, rng, t, surface, v, pan, pitch)
          if (surface !== 'heels') footstep(out, rng, t + 0.07 + rng.range(0, 0.03), surface, v * 0.55, pan, pitch * 1.1)
        }
        return out
      }
      case 'page':
      case 'paper':
      case 'bag': {
        const nz = new Noise(rng.fork(1))
        const imp = new Impulses(rng.fork(2), 1.8)
        const bp = new Svf(mode === 'bag' ? 5000 : 3000, 0.8)
        const crinkle = new Svf(mode === 'bag' ? 6500 : 4200, 2)
        let env2 = 0
        const pages = mode === 'page' ? count : 1
        const len = mode === 'page' ? Math.min(0.5, dur / pages) : dur
        for (let pg = 0; pg < pages; pg += 1) {
          const s0 = Math.round(pg * (dur / pages) * SR)
          const total = Math.round(len * SR)
          for (let k = 0; k < total && s0 + k < n; k += 1) {
            const u = k / total
            const swoosh = mode === 'page' ? Math.sin(Math.PI * Math.min(1, u * 1.1)) ** 1.5 : Math.min(1, u / 0.05, (1 - u) / 0.1)
            const i = imp.next(mode === 'page' ? 180 : mode === 'bag' ? 900 : 500)
            if (i !== 0) env2 = Math.max(env2, Math.abs(i))
            env2 *= Math.exp(-1 / (0.002 * SR))
            bp.set((mode === 'page' ? 2000 + 2500 * u : 3000) * pitch, 0.8)
            const x = nz.white()
            const y = bp.bandpass(x) * swoosh * (mode === 'page' ? 0.35 : 0.1) + crinkle.bandpass(x) * env2 * (0.6 + weight * 0.6)
            out.l[s0 + k] += y
            out.r[s0 + k] += y * 0.92
          }
          if (mode === 'page') thump(out, pg * (dur / pages) + len * 0.85, 180, 120, 0.01, 0.05, 0.15, 0)
        }
        return out
      }
      case 'cloth': {
        const nz = new Noise(rng.fork(3))
        const lp = new Svf(2500, 0.6)
        const d = new Drift(rng.fork(4), 4 * rate, 0.5)
        for (let i = 0; i < nd; i += 1) {
          const u = i / nd
          const dv = d.next()
          lp.set(1200 + 2500 * dv, 0.6)
          const y = lp.lowpass(nz.white()) * dv * dv * Math.min(1, u / 0.1, (1 - u) / 0.15) * (0.4 + weight * 0.6)
          out.l[i] = y
          out.r[i] = y * 0.9
        }
        return out
      }
      case 'clap': {
        // 一次拍手在 10ms 里其实是几下（手掌不同部位先后接触）
        for (let k = 0; k < count; k += 1) {
          const t = 0.01 + k * (0.45 / rate)
          for (let f = 0; f < 4; f += 1) burst(out, rng, t + f * 0.0035 + rng.range(0, 0.001), 0.03, rng.range(1000, 1700) * pitch, 1.3, (f === 3 ? 0.9 : 0.5) * (0.6 + weight * 0.4), rng.bi() * 0.1, { t60: 0.02 })
        }
        return out
      }
      case 'snap': {
        for (let k = 0; k < count; k += 1) {
          const t = 0.01 + k * (0.5 / rate)
          tick(out, t, 0.7)
          burst(out, rng, t, 0.02, 2400 * pitch, 2, 0.9, 0, { t60: 0.012 })
          ring(out, t, 1800 * pitch, 0.03, 0.2)
        }
        return out
      }
      case 'heartbeat': {
        const bpm = 72 * rate
        for (let k = 0; k < count; k += 1) {
          const t = 0.02 + k * (60 / bpm)
          thump(out, t, 62 * pitch, 42, 0.03, 0.14, 0.9 * (0.5 + weight * 0.5), 0, { attack: 0.01 })
          thump(out, t + 0.14 / Math.sqrt(rate), 78 * pitch, 50, 0.03, 0.11, 0.6 * (0.5 + weight * 0.5), 0, { attack: 0.01 })
        }
        return out
      }
      case 'breath': {
        const nz = new Noise(rng.fork(5))
        const f1 = new Svf(900, 1.5)
        const f2 = new Svf(1800, 2)
        const cycle = dur / count
        for (let i = 0; i < nd; i += 1) {
          const t = i / SR
          const c = (t % cycle) / cycle
          const inhale = c < 0.45
          const env = inhale ? Math.sin((Math.PI * c) / 0.45) * 0.7 : Math.sin((Math.PI * (c - 0.5)) / 0.5) * (c > 0.5 ? 1 : 0)
          f1.set((inhale ? 1100 : 800) * pitch, 1.5)
          f2.set((inhale ? 2200 : 1600) * pitch, 2)
          const x = nz.white()
          const y = (f1.bandpass(x) + f2.bandpass(x) * 0.6) * Math.max(0, env) * 0.35 * (0.4 + weight * 0.6)
          out.l[i] = y
          out.r[i] = y
        }
        return out
      }
      case 'box': {
        thump(out, 0.01, 140 * pitch, 90, 0.02, 0.18, 0.8 * (0.5 + weight * 0.5), 0)
        burst(out, rng, 0.01, 0.08, 1500 * pitch, 0.8, 0.5, 0, { t60: 0.05 })
        return out
      }
      case 'stamp': {
        // 盖章：先按下（橡胶 + 纸的闷响），再拿起（轻微的「啪」）
        thump(out, 0.01, 130 * pitch, 80, 0.015, 0.12, 0.9, 0, { drive: 1.3 })
        burst(out, rng, 0.01, 0.05, 1800 * pitch, 0.8, 0.6, 0, { t60: 0.03 })
        burst(out, rng, 0.01, 0.01, 4500, 1, 0.3, 0, { t60: 0.006 })
        burst(out, rng, 0.22 / rate, 0.03, 2500 * pitch, 1.2, 0.18, 0, { t60: 0.015 })
        return out
      }
      default: {
        // 放下杯子：陶瓷模态 + 桌面闷响
        thump(out, 0.01, 180 * pitch, 120, 0.01, 0.06, 0.4, 0)
        strike(out, rng, 0.01, 1700 * pitch, MATERIALS.ceramic, 0.5 * (0.5 + weight * 0.5), { hardness: 0.85, spread: 0.2 })
        return out
      }
    }
  }
}

function footstep(out: ReturnType<typeof stereo>, rng: import('../rng').Rng, t: number, surface: string, v: number, pan: number, pitch: number): void {
  switch (surface) {
    case 'gravel':
      thump(out, t, 120 * pitch, 80, 0.01, 0.05, v * 0.4, pan)
      for (let g = 0; g < 26; g += 1) burst(out, rng, t + Math.pow(rng.next(), 1.5) * 0.12, rng.range(0.002, 0.006), rng.range(1500, 5500), rng.range(1.5, 4), v * 0.3 * rng.next(), pan + rng.bi() * 0.15, { t60: 0.004 })
      break
    case 'snow':
      thump(out, t, 100 * pitch, 70, 0.02, 0.06, v * 0.3, pan)
      for (let g = 0; g < 40; g += 1) burst(out, rng, t + rng.next() * 0.14, 0.003, rng.range(800, 2500), 1.2, v * 0.2 * rng.next(), pan, { t60: 0.003 })
      break
    case 'grass':
      burst(out, rng, t, 0.12, 3500 * pitch, 0.7, v * 0.35, pan, { attack: 0.01, t60: 0.08 })
      thump(out, t, 90, 60, 0.02, 0.05, v * 0.2, pan)
      break
    case 'metal':
      thump(out, t, 140 * pitch, 90, 0.01, 0.06, v * 0.5, pan)
      strike(out, rng, t, 420 * pitch, MATERIALS.metal.slice(0, 7), v * 0.35, { hardness: 0.7, spread: 0.2, decay: 0.6, pan })
      break
    case 'heels':
      tick(out, t, v * 0.6, pan)
      burst(out, rng, t, 0.008, 3500 * pitch, 2, v * 0.8, pan, { t60: 0.005 })
      ring(out, t, 2200 * pitch, 0.05, v * 0.2, pan)
      break
    case 'tile':
    case 'concrete':
      thump(out, t, (surface === 'tile' ? 180 : 110) * pitch, 80, 0.008, 0.05, v * 0.5, pan)
      burst(out, rng, t, 0.01, (surface === 'tile' ? 3200 : 2200) * pitch, 1.2, v * 0.5, pan, { t60: 0.007 })
      break
    default:
      thump(out, t, 115 * pitch, 80, 0.01, 0.09, v * 0.6, pan)
      strike(out, rng, t, 200 * pitch, MATERIALS.wood, v * 0.3, { hardness: 0.6, decay: 1.2, spread: 0.1, pan })
      burst(out, rng, t, 0.008, 1800, 1, v * 0.25, pan, { t60: 0.005 })
  }
}
