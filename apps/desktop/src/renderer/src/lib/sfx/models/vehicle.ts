/**
 * 交通类：发动机、轨道车辆（电车 / 地铁 / 火车 / 蒸汽 / 高铁）、喇叭、警笛、飞行器。
 *
 * 发动机的音色 = 点火脉冲的重复频率（转速 × 缸数 / 2，决定「音高」）× 排气管的固定共振峰
 * （决定「是轿车还是摩托」）。电车的灵魂是牵引电机与变频器的啸叫 —— 起步时变频器载波
 * 一级一级往上跳（像在唱音阶），速度上来后跟着电机转速一起升高；再加上轨缝的「哐当」。
 * 驶过的多普勒和远近在后期统一做（post.passby），这里只管车本身的声音。
 */
import { Drift, Noise, Osc, SR, Sine, Svf, TAU, clamp, expLerp, framesOf, saturate, smooth01, stereo } from '../dsp'
import type { SfxModel } from '../types'
import { burst, choice, durParam, num, ring, thump } from './kit'

type EngineKind = { label: string; cyl: number; low: number; high: number; formants: number[]; lp: number; rough: number; twin?: boolean }

const ENGINES: Record<string, EngineKind> = {
  car: { label: '家用轿车', cyl: 4, low: 800, high: 6200, formants: [95, 190, 410], lp: 1900, rough: 0.2 },
  sport: { label: '跑车 V8', cyl: 8, low: 950, high: 7800, formants: [115, 240, 520, 900], lp: 3400, rough: 0.35 },
  truck: { label: '柴油卡车', cyl: 6, low: 600, high: 2400, formants: [70, 150, 300], lp: 1200, rough: 0.45 },
  motorbike: { label: '摩托车', cyl: 2, low: 1200, high: 9500, formants: [140, 310, 720], lp: 4200, rough: 0.4, twin: true },
  scooter: { label: '踏板 / 小排量', cyl: 1, low: 1800, high: 9000, formants: [230, 500, 1150], lp: 5200, rough: 0.3 },
  electric: { label: '电动车', cyl: 0, low: 0, high: 12000, formants: [], lp: 6000, rough: 0 }
}

export const engine: SfxModel = {
  id: 'engine',
  label: '发动机',
  note: '汽车怠速、轰油门、加速换挡、减速、打火启动、摩托、卡车、电动车',
  params: [
    choice('kind', '车型', Object.entries(ENGINES).map(([id, e]) => [id, e.label] as const), 'car'),
    choice('curve', '动作', [['idle', '怠速'], ['rev', '轰一脚油门'], ['accel', '加速（换挡）'], ['decel', '松油减速'], ['steady', '匀速巡航'], ['start', '打火启动']], 'rev'),
    durParam(3.2, 0.5, 15),
    num('low', '低转速', 0, 4000, 0, { step: 10, unit: 'rpm', hint: '0 = 车型默认' }),
    num('high', '高转速', 0, 12000, 0, { step: 10, unit: 'rpm', hint: '0 = 车型默认' }),
    num('load', '油门负载', 0, 1, 0.7, { step: 0.01, jitter: 0.08 }),
    num('rough', '粗糙抖动', -1, 1, -1, { step: 0.01, hint: '-1 = 车型默认' }),
    num('exhaust', '排气共鸣', 0, 1, 0.6, { step: 0.01 }),
    num('intake', '进气声', 0, 1, 0.3, { step: 0.01 }),
    num('turbo', '涡轮', 0, 1, 0, { step: 0.01 }),
    num('gears', '换挡次数', 0, 5, 2, { step: 1 }),
    num('tires', '胎噪', 0, 1, 0.25, { step: 0.01 })
  ],
  render(p, { rng }) {
    const kind = ENGINES[p.s('kind')] ?? ENGINES.car
    const curve = p.s('curve')
    const dur = p.n('dur')
    const n = framesOf(dur)
    const out = stereo(n)
    const low = p.n('low') > 0 ? p.n('low') : kind.low
    const high = p.n('high') > 0 ? p.n('high') : kind.high
    const loadBase = p.n('load')
    const rough = p.n('rough') >= 0 ? p.n('rough') : kind.rough
    const exhaust = p.n('exhaust')
    const intake = p.n('intake')
    const turbo = p.n('turbo')
    const gears = Math.round(p.n('gears'))
    const tires = p.n('tires')
    const drift = new Drift(rng.fork(1), 2, 0.5)
    // 转速曲线（0..1 归一化的时间 → rpm, load）
    const rpmAt = (u: number): [number, number] => {
      const t = u * dur
      switch (curve) {
        case 'idle':
          return [low * (0.98 + 0.04 * drift.next()), loadBase * 0.35]
        case 'steady':
          return [high * 0.55 * (0.99 + 0.02 * drift.next()), loadBase * 0.6]
        case 'decel':
          return [expLerp(high * 0.85, low * 1.1, smooth01(u * 1.2)), loadBase * 0.12]
        case 'start': {
          if (t < 0.9) return [180 + 60 * Math.sin(t * TAU * 3.2), 0.25]
          const k = clamp((t - 0.9) / 0.25, 0, 1)
          const settle = Math.exp(-Math.max(0, t - 1.15) / 0.6)
          return [low * (1 + 0.9 * k * settle), 0.6 * k * settle + loadBase * 0.3]
        }
        case 'accel': {
          const g = Math.max(1, gears + 1)
          const seg = u * g
          const idx = Math.min(g - 1, Math.floor(seg))
          const f = seg - idx
          const shift = f > 0.92 && idx < g - 1
          const r = expLerp(low * 1.6 + idx * 250, high * (0.8 + 0.2 * (idx / g)), Math.pow(Math.min(1, f / 0.92), 0.8))
          return [shift ? r * (1 - (f - 0.92) * 4) : r, shift ? 0.1 : loadBase]
        }
        default: {
          // rev：0.35s 冲上去、停一下、指数回落
          if (t < 0.12) return [low, loadBase * 0.3]
          if (t < 0.5) return [expLerp(low, high, smooth01((t - 0.12) / 0.38)), loadBase]
          if (t < 0.75) return [high * (0.99 + 0.02 * drift.next()), loadBase * 0.7]
          return [low + (high - low) * Math.exp(-(t - 0.75) / 0.45), loadBase * 0.15]
        }
      }
    }
    const nl = new Noise(rng.fork(2))
    const nr = new Noise(rng.fork(3))
    const fm = kind.formants.map((f) => new Svf(f, 3.5))
    const muffler = new Svf(kind.lp, 0.7)
    const intakeBp = new Svf(1600, 1.4)
    const tire = new Svf(700, 0.6)
    const fund = new Sine()
    const turboOsc = new Sine()
    const motor = [new Sine(), new Sine(), new Sine()]
    let phase = 0
    let pulse = 0
    let twinFlip = false
    let camPhase = 0
    for (let i = 0; i < n; i += 1) {
      const u = i / n
      const [rpm, load] = rpmAt(u)
      let s = 0
      if (kind.cyl > 0) {
        const ff = (rpm / 60) * (kind.cyl / 2)
        // V 型双缸：点火间隔不均（315° / 405°），就是那种「突突突」的不齐
        const step = kind.twin ? (twinFlip ? 0.875 : 1.125) : 1
        phase += ff / SR / step
        if (phase >= 1) {
          phase -= 1
          twinFlip = !twinFlip
          pulse = (0.45 + 0.55 * load) * (1 + rough * 0.35 * rng.gauss())
        }
        pulse *= Math.exp(-1 / (0.0016 * SR))
        const exc = pulse * (0.75 + 0.25 * nl.white())
        let res = 0
        for (let k = 0; k < fm.length; k += 1) {
          fm[k].set(kind.formants[k] * (1 + 0.12 * (rpm / high)), 2.5 + exhaust * 3)
          fm[k].process(exc)
          res += fm[k].bp / (1 + k * 0.5)
        }
        muffler.set(kind.lp * (0.55 + 0.45 * load) * (0.8 + 0.4 * (rpm / high)), 0.7)
        const body = muffler.lowpass(exc * (1 - exhaust) * 2 + res * exhaust * 1.4)
        const thrum = fund.next(ff) * 0.18 * (0.4 + load)
        s = saturate(body * 1.2 + thrum, 1.6 + load)
        // 气门：凸轮转速的细碎「嗒嗒」
        camPhase += rpm / 120 / SR
        if (camPhase >= 1) {
          camPhase -= 1
          s += nl.white() * 0.06
        }
        if (intake > 0) s += intakeBp.bandpass(nl.white()) * intake * 0.18 * (0.3 + load) * (0.5 + pulse)
        if (turbo > 0) s += turboOsc.next(2200 + 5200 * (rpm / high) * (0.5 + load * 0.5)) * turbo * 0.05 * load
      } else {
        // 电动车：电机极对数的啸叫 + 轮胎滚动
        const f = (rpm / 60) * 4
        s = (motor[0].next(f) * 0.25 + motor[1].next(f * 2) * 0.12 + motor[2].next(f * 3.02) * 0.06) * (0.3 + load)
      }
      const speed = clamp(rpm / high, 0, 1)
      tire.set(500 + 900 * speed, 0.6)
      const tn = tire.lowpass(nr.pink()) * tires * speed * 0.8
      const e = Math.min(1, i / (0.01 * SR), (n - i) / (0.05 * SR))
      out.l[i] = (s + tn) * e
      out.r[i] = (s * 0.96 + tn) * e
    }
    // 打火：启动马达的「咔哒」
    if (curve === 'start') {
      thump(out, 0, 180, 90, 0.02, 0.1, 0.5, 0)
      burst(out, rng, 0, 0.01, 2500, 1, 0.5, 0, { t60: 0.01 })
    }
    return out
  }
}

type RailKind = { label: string; electric: boolean; joint: number; axle: number; bogie: number; whine: number; top: number }

const RAILS: Record<string, RailKind> = {
  tram: { label: '有轨电车', electric: true, joint: 12.5, axle: 1.8, bogie: 9, whine: 1, top: 14 },
  metro: { label: '地铁', electric: true, joint: 25, axle: 2.3, bogie: 12.6, whine: 0.8, top: 22 },
  train: { label: '普速火车', electric: false, joint: 25, axle: 2.5, bogie: 17, whine: 0.2, top: 30 },
  highspeed: { label: '高铁', electric: true, joint: 100, axle: 2.5, bogie: 17.5, whine: 0.6, top: 70 },
  steam: { label: '蒸汽火车', electric: false, joint: 12.5, axle: 2, bogie: 8, whine: 0, top: 18 }
}

export const rail: SfxModel = {
  id: 'rail',
  label: '轨道车辆',
  note: '电车起步 / 进站 / 驶过、地铁、火车哐当、高铁呼啸、蒸汽火车',
  params: [
    choice('kind', '车', Object.entries(RAILS).map(([id, r]) => [id, r.label] as const), 'tram'),
    choice('mode', '场景', [['depart', '起步加速'], ['arrive', '进站减速'], ['pass', '驶过'], ['cruise', '车厢里行驶']], 'depart'),
    durParam(6, 1.5, 20),
    num('speed', '最高速度', 0, 90, 0, { step: 0.5, unit: 'm/s', hint: '0 = 车型默认' }),
    num('whine', '电机 / 变频器啸叫', 0, 1, 0.7, { step: 0.01 }),
    num('clack', '轨缝哐当', 0, 1, 0.7, { step: 0.01 }),
    num('rumble', '轮轨轰鸣', 0, 1, 0.6, { step: 0.01 }),
    num('squeal', '刹车 / 弯道尖啸', 0, 1, 0.3, { step: 0.01 }),
    num('arcs', '受电弓火花', 0, 1, 0.15, { step: 0.01 }),
    num('hiss', '刹车泄气', 0, 1, 0.5, { step: 0.01 })
  ],
  render(p, { rng }) {
    const kind = RAILS[p.s('kind')] ?? RAILS.tram
    const mode = p.s('mode')
    const dur = p.n('dur')
    const n = framesOf(dur)
    const out = stereo(n)
    const vmax = p.n('speed') > 0 ? p.n('speed') : kind.top * (mode === 'cruise' || mode === 'pass' ? 0.8 : 0.6)
    const vAt = (u: number): number => {
      if (mode === 'depart') return vmax * Math.pow(smooth01(u * 1.05), 1.3)
      if (mode === 'arrive') return vmax * Math.pow(1 - smooth01(u * 1.02), 1.1)
      return vmax * (0.97 + 0.03 * Math.sin(u * 7))
    }
    const whine = p.n('whine') * (kind.electric ? kind.whine : 0.2)
    const nl = new Noise(rng.fork(1))
    const nr = new Noise(rng.fork(2))
    const rumL = new Svf(80, 0.6)
    const rumR = new Svf(80, 0.6)
    const roarL = new Svf(600, 0.8)
    const roarR = new Svf(600, 0.8)
    const motor = [new Sine(), new Sine(), new Sine()]
    const inv = new Osc('tri')
    const inv2 = new Sine()
    const sq = [new Svf(3000, 30), new Svf(4300, 30)]
    const sqDrift = new Drift(rng.fork(3), 2, 0.5)
    const sqGate = new Drift(rng.fork(4), 1.2, 0.3)
    const chuffLp = new Svf(1500, 1.2)
    let chuff = 0
    let chuffPhase = 0
    let pos = 0
    let nextJoint = kind.joint * rng.range(0.2, 1)
    const hits: number[] = []
    for (let i = 0; i < n; i += 1) {
      const u = i / n
      const v = vAt(u)
      const vk = v / Math.max(1, kind.top)
      pos += v / SR
      if (p.n('clack') > 0 && pos >= nextJoint) {
        nextJoint += kind.joint
        const t = i / SR
        // 一个车厢过一道轨缝：两个转向架 × 各两根轴
        for (const off of [0, kind.axle, kind.bogie, kind.bogie + kind.axle]) {
          if (v > 0.4) hits.push(t + off / v)
        }
      }
      rumL.set(45 + v * 5, 0.7)
      rumR.set(47 + v * 5, 0.7)
      roarL.set(300 + v * 35, 0.7)
      roarR.set(320 + v * 35, 0.7)
      const rumble = (rumL.lowpass(nl.brown()) * 1.6 + roarL.lowpass(nl.pink()) * 0.35 * vk) * p.n('rumble') * Math.pow(vk, 0.7)
      const rumbleR = (rumR.lowpass(nr.brown()) * 1.6 + roarR.lowpass(nr.pink()) * 0.35 * vk) * p.n('rumble') * Math.pow(vk, 0.7)
      let w = 0
      if (whine > 0) {
        const fm = 20 + v * 17
        w += (motor[0].next(fm * 2) * 0.35 + motor[1].next(fm * 4) * 0.2 + motor[2].next(fm * 6.02) * 0.1) * Math.min(1, v / 2)
        // 变频器：低速段载波按半音一级一级爬（「电车在唱歌」），高速段跟随电机
        const v1 = 7
        let fi: number
        if (v < v1) {
          const steps = Math.floor((v / v1) * 9)
          fi = 380 * Math.pow(2, steps / 12) * (1 + (v / v1 - steps / 9) * 0.02)
        } else fi = fm * 9
        const invAmp = v < v1 ? 0.5 : 0.25 * Math.max(0, 1 - (v - v1) / 20)
        w += (inv.next(fi) * 0.6 + inv2.next(fi * 2) * 0.15) * invAmp * (mode === 'cruise' ? 0.6 : 1)
        w *= whine * 0.55
      }
      let s = 0
      const sqAmt = p.n('squeal') * (mode === 'arrive' ? smooth01((u - 0.45) / 0.3) * (1 - smooth01((u - 0.95) / 0.05)) : 0.35 * clamp(sqGate.next() * 2 - 1, 0, 1))
      if (sqAmt > 0.001 && v > 0.5) {
        const d = sqDrift.next()
        sq[0].set(2800 + 900 * d, 35)
        sq[1].set(4100 + 700 * (1 - d), 35)
        s += (sq[0].bp + sq[1].bp * 0.6) * 0.02 * sqAmt
        sq[0].process(nl.white())
        sq[1].process(nr.white())
      }
      if (p.s('kind') === 'steam') {
        // 蒸汽「嚓——嚓——」：每转四次排汽
        chuffPhase += (v / (TAU * 0.8)) * 4 / SR
        if (chuffPhase >= 1) {
          chuffPhase -= 1
          chuff = 1
        }
        chuff *= Math.exp(-1 / (0.07 * SR))
        chuffLp.set(900 + 1200 * chuff, 1.1)
        s += chuffLp.bandpass(nl.white()) * chuff * 0.8
      }
      const e = Math.min(1, i / (0.05 * SR), (n - i) / (0.1 * SR))
      out.l[i] = (rumble + w + s) * e
      out.r[i] = (rumbleR + w + s) * e
    }
    const clack = p.n('clack')
    for (const t of hits) {
      if (t >= dur) continue
      const i = Math.round(t * SR)
      const v = vAt(i / n)
      const amp = clack * (0.35 + 0.65 * Math.min(1, v / (kind.top * 0.6)))
      thump(out, t, rng.range(95, 140), 70, 0.015, 0.09, amp * 0.9, rng.bi() * 0.25)
      ring(out, t, rng.range(650, 1250), 0.06, amp * 0.18, rng.bi() * 0.3)
      burst(out, rng, t, 0.012, 2600, 0.8, amp * 0.35, 0, { t60: 0.008 })
    }
    if (kind.electric && p.n('arcs') > 0) {
      for (let t = rng.range(0.3, 1.2); t < dur; t += rng.range(0.4, 2.2) / (0.3 + p.n('arcs'))) {
        const count = rng.int(3, 12)
        for (let c = 0; c < count; c += 1) {
          burst(out, rng, t + c * rng.range(0.004, 0.02), 0.004, rng.range(3000, 8000), 1.2, p.n('arcs') * 0.4 * rng.next(), rng.bi() * 0.4, { t60: 0.003 })
        }
      }
    }
    if (mode === 'arrive' && p.n('hiss') > 0) {
      const t = dur * 0.9
      burst(out, rng, t, Math.min(0.9, dur - t), 4200, 0.9, p.n('hiss') * 0.35, -0.2, { attack: 0.03, t60: 0.6 })
      burst(out, rng, t + 0.01, Math.min(0.9, dur - t - 0.01), 3600, 0.9, p.n('hiss') * 0.35, 0.2, { attack: 0.03, t60: 0.55 })
    }
    return out
  }
}

type HornKind = { label: string; tones: number[]; wave: 'pulse' | 'saw'; formants: number[]; attack: number; slide: number; drive: number; drop?: number }

const HORNS: Record<string, HornKind> = {
  car: { label: '汽车喇叭', tones: [415, 523], wave: 'pulse', formants: [2400, 3600], attack: 0.012, slide: 0, drive: 3 },
  ebike: { label: '电动车喇叭', tones: [1900], wave: 'pulse', formants: [2200, 4000], attack: 0.004, slide: -0.02, drive: 2 },
  truck: { label: '卡车气喇叭', tones: [196, 247, 294], wave: 'saw', formants: [900, 1800], attack: 0.05, slide: 0.02, drive: 2.5 },
  train: { label: '火车汽笛', tones: [311, 370, 415, 494, 622], wave: 'saw', formants: [700, 1400], attack: 0.09, slide: 0.03, drive: 1.8 },
  ship: { label: '轮船汽笛', tones: [73, 110], wave: 'saw', formants: [250, 520], attack: 0.35, slide: 0.02, drive: 1.6 },
  airhorn: { label: '球场气笛', tones: [440, 554], wave: 'saw', formants: [1500, 2600], attack: 0.02, slide: 0.01, drive: 4 },
  clown: { label: '捏球喇叭（小丑）', tones: [420], wave: 'pulse', formants: [650, 1150], attack: 0.01, slide: 0, drive: 2.5, drop: 0.3 }
}

export const horn: SfxModel = {
  id: 'horn',
  label: '喇叭 / 汽笛',
  note: '汽车喇叭、电动车嘀嘀、卡车气喇叭、火车汽笛、轮船汽笛、球场气笛、小丑喇叭',
  params: [
    choice('kind', '喇叭', Object.entries(HORNS).map(([id, h]) => [id, h.label] as const), 'car'),
    num('honk', '每声长度', 0.05, 5, 0.45, { step: 0.01, unit: 's', jitter: 0.08 }),
    num('honks', '按几下', 1, 6, 1, { step: 1 }),
    num('gap', '间隔', 0.03, 1, 0.12, { step: 0.01, unit: 's' }),
    num('pitch', '音高倍数', 0.5, 2, 1, { step: 0.01, jitter: 0.03 }),
    num('vibrato', '颤音', 0, 1, 0.1, { step: 0.01 }),
    num('drive', '粗糙', 0, 1, 0.5, { step: 0.01 })
  ],
  render(p, { rng }) {
    const kind = HORNS[p.s('kind')] ?? HORNS.car
    const honk = p.n('honk')
    const honks = Math.max(1, Math.round(p.n('honks')))
    const gap = p.n('gap')
    const pitch = p.n('pitch')
    const dur = honks * honk + (honks - 1) * gap + 0.3
    const n = framesOf(dur)
    const out = stereo(n)
    const oscs = kind.tones.map(() => new Osc(kind.wave, rng.next(), 0.32))
    const fmt = kind.formants.map((f) => new Svf(f, 2.2))
    const lp = new Svf(5000, 0.7)
    const drive = 1 + kind.drive * (0.4 + p.n('drive'))
    const vib = p.n('vibrato')
    for (let i = 0; i < n; i += 1) {
      const t = i / SR
      const slot = Math.floor(t / (honk + gap))
      if (slot >= honks) break
      const lt = t - slot * (honk + gap)
      if (lt > honk + 0.08) continue
      const env = Math.min(1, lt / kind.attack) * (lt > honk ? Math.max(0, 1 - (lt - honk) / 0.06) : 1)
      if (env <= 0) continue
      const slide = 1 + kind.slide * (Math.min(1, lt / 0.12) - 1)
      const drop = kind.drop ? 1 - kind.drop * smooth01(lt / Math.min(0.3, honk)) : 1
      const wob = 1 + vib * 0.006 * Math.sin(t * TAU * 5.5)
      let s = 0
      for (let k = 0; k < oscs.length; k += 1) s += oscs[k].next(kind.tones[k] * pitch * slide * drop * wob * (1 + k * 0.0007))
      s /= Math.sqrt(oscs.length)
      let f = s * 0.3
      for (const flt of fmt) f += flt.bandpass(s) * 0.8
      const y = lp.lowpass(saturate(f, drive)) * env
      out.l[i] = y
      out.r[i] = y
    }
    return out
  }
}

export const siren: SfxModel = {
  id: 'siren',
  label: '警笛',
  note: '警车长鸣、急促警笛、救护车嘀嘟、防空警报、消防车',
  params: [
    choice('kind', '类型', [['wail', '长鸣（起伏）'], ['yelp', '急促'], ['phaser', '高速颤'], ['hilo', '双音嘀嘟'], ['airraid', '防空警报'], ['mech', '消防机械警笛']], 'wail'),
    durParam(3.5, 0.5, 20),
    num('low', '低音', 0, 1500, 0, { unit: 'Hz', hint: '0 = 类型默认' }),
    num('high', '高音', 0, 3000, 0, { unit: 'Hz', hint: '0 = 类型默认' }),
    num('rate', '起伏速度', 0, 15, 0, { step: 0.01, unit: 'Hz', hint: '0 = 类型默认' }),
    num('drive', '粗糙', 0, 1, 0.5, { step: 0.01 })
  ],
  render(p, { rng }) {
    const kind = p.s('kind')
    const defaults: Record<string, [number, number, number]> = {
      wail: [620, 1450, 0.24],
      yelp: [650, 1500, 3.2],
      phaser: [700, 1300, 11],
      hilo: [650, 880, 1.15],
      airraid: [180, 520, 0.08],
      mech: [240, 1150, 0.3]
    }
    const [dl, dh, dr] = defaults[kind] ?? defaults.wail
    const low = p.n('low') > 0 ? p.n('low') : dl
    const high = p.n('high') > 0 ? p.n('high') : dh
    const rate = p.n('rate') > 0 ? p.n('rate') : dr
    const dur = p.n('dur')
    const n = framesOf(dur)
    const out = stereo(n)
    const sq = new Osc(kind === 'airraid' || kind === 'mech' ? 'saw' : 'square', rng.next())
    const sub = new Osc('saw')
    const hornA = new Svf(1150, 1.3)
    const hornB = new Svf(2400, 1.8)
    const lp = new Svf(4800, 0.7)
    const drive = 1.5 + p.n('drive') * 3
    let ph = rng.next() * 0.3
    for (let i = 0; i < n; i += 1) {
      const t = i / SR
      ph += rate / SR
      let f: number
      if (kind === 'hilo') f = ph % 1 < 0.5 ? low : high
      else if (kind === 'airraid') {
        const up = smooth01(t / Math.min(3, dur * 0.35))
        const down = 1 - smooth01((t - dur * 0.72) / (dur * 0.28))
        f = low + (high - low) * up * down * (1 + 0.01 * Math.sin(t * TAU * 0.8))
      } else if (kind === 'mech') {
        const cyc = (ph % 1)
        f = low + (high - low) * (cyc < 0.7 ? smooth01(cyc / 0.7) : 1 - smooth01((cyc - 0.7) / 0.3))
      } else {
        const x = ph % 1
        // 长鸣：上升慢、下落稍快（真实警笛的非对称起伏）
        const shape = x < 0.55 ? smooth01(x / 0.55) : 1 - smooth01((x - 0.55) / 0.45)
        f = low + (high - low) * shape
      }
      const s = sq.next(f) + (kind === 'airraid' || kind === 'mech' ? sub.next(f * 0.5) * 0.4 : 0)
      const hornOut = hornA.bandpass(s) * 0.9 + hornB.bandpass(s) * 0.5 + s * 0.15
      const env = Math.min(1, t / (kind === 'airraid' ? 0.4 : 0.03), (dur - t) / 0.12)
      const y = lp.lowpass(saturate(hornOut, drive)) * env
      out.l[i] = y
      out.r[i] = y
    }
    return out
  }
}

export const aircraft: SfxModel = {
  id: 'aircraft',
  label: '飞行器',
  note: '喷气机、战斗机、螺旋桨飞机、直升机、无人机、火箭发射',
  params: [
    choice('kind', '类型', [['jet', '喷气客机'], ['fighter', '战斗机'], ['prop', '螺旋桨飞机'], ['helicopter', '直升机'], ['drone', '无人机'], ['rocket', '火箭发射']], 'jet'),
    durParam(6, 1, 20),
    num('intensity', '强度', 0, 1, 0.75, { step: 0.01 }),
    num('whine', '涡轮啸叫', 0, 1, 0.4, { step: 0.01 }),
    num('rotor', '旋翼 / 桨叶频率', 0, 240, 0, { step: 0.1, unit: 'Hz', hint: '0 = 类型默认' }),
    num('distance', '距离', 0, 1, 0.2, { step: 0.01 })
  ],
  render(p, { rng }) {
    const kind = p.s('kind')
    const dur = p.n('dur')
    const n = framesOf(dur)
    const out = stereo(n)
    const inten = p.n('intensity')
    const whineAmt = p.n('whine')
    const far = p.n('distance')
    const nl = new Noise(rng.fork(1))
    const nr = new Noise(rng.fork(2))
    const lpL = new Svf(2000, 0.6)
    const lpR = new Svf(2000, 0.6)
    const hp = new Svf(3000, 0.7)
    const w = [new Sine(), new Sine(), new Sine()]
    const wd = new Drift(rng.fork(3), 0.8, 0.5)
    const am = new Drift(rng.fork(4), 3, 0.5)
    const rotorDefault: Record<string, number> = { helicopter: 21, prop: 82, drone: 190 }
    const rotor = p.n('rotor') > 0 ? p.n('rotor') : rotorDefault[kind] ?? 20
    const slapBp = new Svf(650, 1.4)
    const tail = new Osc('pulse', 0, 0.2)
    const tailLp = new Svf(900, 0.7)
    const motors = [185, 192, 201, 208].map(() => new Osc('saw', rng.next()))
    const motorDrift = motors.map((_, k) => new Drift(rng.fork(10 + k), 2.5, 0.5))
    const motorLp = new Svf(2800, 0.8)
    const propOsc = new Osc('saw')
    const propLp = new Svf(1800, 0.8)
    let slapPhase = 0
    let slap = 0
    const top = (kind === 'fighter' || kind === 'rocket' ? 6000 : 3200) * (1 - far * 0.75) + 400
    for (let i = 0; i < n; i += 1) {
      const t = i / SR
      const e = Math.min(1, t / (kind === 'rocket' ? 1.2 : 0.3), (dur - t) / 0.4)
      const a = am.next()
      lpL.set(top * (0.7 + 0.3 * a), 0.6)
      lpR.set(top * (0.72 + 0.28 * a), 0.6)
      let l = 0
      let r = 0
      if (kind === 'jet' || kind === 'fighter' || kind === 'rocket') {
        const roarL = lpL.lowpass(nl.pink() * 0.8 + nl.brown() * 0.6)
        const roarR = lpR.lowpass(nr.pink() * 0.8 + nr.brown() * 0.6)
        const hiss = hp.highpass(nl.white()) * (kind === 'jet' ? 0.08 : 0.2) * (1 - far)
        const d = wd.next()
        const whine = (w[0].next(3200 + 400 * d) * 0.5 + w[1].next(5100 + 600 * d) * 0.3 + w[2].next(7400) * 0.15) * whineAmt * 0.12 * (1 - far * 0.8)
        const crackle = kind !== 'jet' && rng.chance(120 / SR) ? rng.bi() * 0.8 : 0
        l = roarL * 1.1 + hiss + whine + crackle
        r = roarR * 1.1 + hiss + whine - crackle
      } else if (kind === 'helicopter') {
        slapPhase += rotor / SR
        if (slapPhase >= 1) {
          slapPhase -= 1
          slap = 0.8 + 0.2 * rng.next()
        }
        slap *= Math.exp(-1 / (0.018 * SR))
        const sl = slapBp.bandpass(nl.white()) * slap * 1.4 + Math.sin(slapPhase * TAU) * slap * 0.25
        const tailBuzz = tailLp.lowpass(tail.next(rotor * 5.3)) * 0.12
        const wash = lpL.lowpass(nl.pink()) * (0.35 + 0.3 * slap)
        const whine = (w[0].next(1850) * 0.4 + w[1].next(3700) * 0.2) * whineAmt * 0.08
        l = sl + tailBuzz + wash + whine
        r = sl + tailBuzz + lpR.lowpass(nr.pink()) * (0.35 + 0.3 * slap) + whine
      } else if (kind === 'drone') {
        let s = 0
        for (let k = 0; k < motors.length; k += 1) s += motors[k].next([185, 192, 201, 208][k] * (rotor / 190) * (0.97 + 0.06 * motorDrift[k].next()))
        s = motorLp.lowpass(s * 0.25)
        const hi = w[0].next(rotor * 11.3) * 0.05 * whineAmt
        l = s + hi + lpL.lowpass(nl.white()) * 0.05
        r = s * 0.95 + hi + lpR.lowpass(nr.white()) * 0.05
      } else {
        const s = propLp.lowpass(saturate(propOsc.next(rotor * (0.99 + 0.02 * a)), 2)) * 0.5
        l = s + lpL.lowpass(nl.pink()) * 0.3
        r = s + lpR.lowpass(nr.pink()) * 0.3
      }
      out.l[i] = l * e * inten
      out.r[i] = r * e * inten
    }
    return out
  }
}
