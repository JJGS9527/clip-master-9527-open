/**
 * 冲击类：打击 / 重击 / 卡点 / 砰的一声（impact），爆炸（explosion）。
 *
 * 一次真实的撞击 = 极短的「咔」（接触瞬间的宽带噪声）+ 下潜的「咚」（物体本体的低频振动，
 * 音高随能量散失往下掉）+ 碎响 / 空气（衰减得更快的噪声）+ 可选的材质振铃（木 / 金属 / 玻璃）。
 * 旧引擎只有一个正弦加一层白噪声，所以所有打击听起来都像同一个电子鼓。
 */
import { Drift, Noise, SR, Svf, clamp, expLerp, framesOf, saturate, stereo } from '../dsp'
import type { SfxModel } from '../types'
import { burst, choice, durParam, num, strike, thump } from './kit'

/** 材质振铃表：[频率比, 相对幅度, t60 秒] */
export const MATERIALS: Record<string, ReadonlyArray<readonly [number, number, number]>> = {
  wood: [[1, 1, 0.09], [2.57, 0.45, 0.05], [4.36, 0.25, 0.035], [6.46, 0.12, 0.025]],
  metal: [
    [1, 1, 0.9], [1.58, 0.8, 0.75], [2.13, 0.7, 0.6], [2.33, 0.55, 0.55], [2.66, 0.5, 0.45], [2.92, 0.45, 0.4],
    [3.16, 0.38, 0.35], [3.5, 0.3, 0.3], [3.86, 0.25, 0.26], [4.23, 0.2, 0.22]
  ],
  glass: [[1, 1, 0.7], [2.32, 0.55, 0.45], [4.25, 0.3, 0.28], [6.63, 0.15, 0.18]],
  plastic: [[1, 1, 0.05], [1.9, 0.5, 0.035], [3.1, 0.3, 0.025]],
  stone: [[1, 1, 0.04], [1.7, 0.7, 0.03], [2.9, 0.5, 0.02], [4.1, 0.3, 0.015]],
  flesh: [[1, 1, 0.06], [1.6, 0.6, 0.04], [2.4, 0.3, 0.03]],
  ceramic: [[1, 1, 0.25], [2.3, 0.6, 0.15], [3.8, 0.35, 0.1], [5.6, 0.2, 0.07]]
}

export const impact: SfxModel = {
  id: 'impact',
  label: '冲击 / 打击',
  note: '卡点重击、拳击、砰、咚、盖章、撞门、落地、强调一击',
  params: [
    durParam(0.7, 0.05, 5),
    num('pitch', '本体音高', 25, 600, 70, { log: true, unit: 'Hz', jitter: 0.06 }),
    num('drop', '音高下潜', 0, 36, 12, { step: 0.5, unit: '半音', jitter: 0.08 }),
    num('dropTime', '下潜快慢', 0.005, 1.5, 0.06, { log: true, unit: 's' }),
    num('body', '本体', 0, 1, 0.85, { step: 0.01 }),
    num('bodyDecay', '本体衰减', 0.03, 3, 0.35, { log: true, unit: 's', jitter: 0.08 }),
    num('click', '接触咔声', 0, 1, 0.45, { step: 0.01 }),
    num('clickTone', '咔声亮度', 400, 14000, 3500, { log: true, unit: 'Hz', jitter: 0.06 }),
    num('noise', '碎响', 0, 1, 0.35, { step: 0.01 }),
    num('noiseDecay', '碎响衰减', 0.01, 3, 0.18, { log: true, unit: 's' }),
    num('noiseTone', '碎响颜色', 200, 14000, 2500, { log: true, unit: 'Hz' }),
    num('sub', '超低频', 0, 1, 0.25, { step: 0.01 }),
    choice('material', '材质振铃', [['none', '无'], ['wood', '木'], ['metal', '金属'], ['glass', '玻璃'], ['plastic', '塑料'], ['stone', '石'], ['flesh', '肉体'], ['ceramic', '陶瓷']], 'none'),
    num('matPitch', '材质音高', 60, 6000, 420, { log: true, unit: 'Hz', jitter: 0.06 }),
    num('matLevel', '材质强度', 0, 1, 0.5, { step: 0.01 }),
    num('drive', '饱和', 1, 8, 1.6, { step: 0.1 })
  ],
  render(p, { rng }) {
    const dur = p.n('dur')
    const out = stereo(framesOf(dur))
    const pitch = p.n('pitch')
    const end = pitch * Math.pow(2, -p.n('drop') / 12)
    const drive = p.n('drive')
    if (p.n('body') > 0) thump(out, 0, pitch, end, p.n('dropTime'), p.n('bodyDecay'), p.n('body'), 0, { drive, attack: 0.001 })
    // 二次谐波（让低频在小音箱上也听得见）
    if (p.n('body') > 0) thump(out, 0, pitch * 2, end * 2, p.n('dropTime') * 0.8, p.n('bodyDecay') * 0.45, p.n('body') * 0.22, 0)
    if (p.n('sub') > 0) thump(out, 0, 58, 42, 0.12, Math.min(dur, 0.9 + p.n('bodyDecay')), p.n('sub') * 0.7, 0, { attack: 0.004 })
    const click = p.n('click')
    if (click > 0) {
      const tone = p.n('clickTone')
      burst(out, rng.fork(1), 0, 0.012, tone, 0.8, click * 1.1, -0.08, { t60: 0.006 })
      burst(out, rng.fork(2), 0, 0.012, tone * 1.3, 0.8, click * 1.1, 0.08, { t60: 0.005 })
      burst(out, rng.fork(3), 0, 0.004, 9000, 0.7, click * 0.8, 0, { mode: 'hp', t60: 0.002 })
    }
    const noise = p.n('noise')
    if (noise > 0) {
      const nd = p.n('noiseDecay')
      const tone = p.n('noiseTone')
      burst(out, rng.fork(4), 0, Math.min(dur, nd * 1.3), tone, 0.6, noise * 0.9, -0.25, { mode: 'lp', t60: nd, attack: 0.001 })
      burst(out, rng.fork(5), 0, Math.min(dur, nd * 1.3), tone * 1.1, 0.6, noise * 0.9, 0.25, { mode: 'lp', t60: nd * 0.9, attack: 0.001 })
    }
    const material = p.s('material')
    const table = MATERIALS[material]
    if (table && p.n('matLevel') > 0) {
      strike(out, rng.fork(6), 0.0005, p.n('matPitch'), table, p.n('matLevel') * 0.6, { spread: 0.35, hardness: 0.7 })
    }
    if (drive > 1.05) {
      for (let i = 0; i < out.l.length; i += 1) {
        out.l[i] = saturate(out.l[i], drive * 0.7)
        out.r[i] = saturate(out.r[i], drive * 0.7)
      }
    }
    return out
  }
}

export const explosion: SfxModel = {
  id: 'explosion',
  label: '爆炸',
  note: '爆炸、炸弹、烟花炸开、远处炮声、坍塌',
  params: [
    durParam(3.5, 0.8, 10),
    num('size', '规模', 0, 1, 0.6, { step: 0.01, jitter: 0.08 }),
    num('distance', '距离', 0, 1, 0.15, { step: 0.01 }),
    num('crack', '炸裂声', 0, 1, 0.7, { step: 0.01 }),
    num('boom', '低频轰', 0, 1, 0.8, { step: 0.01 }),
    num('rumble', '余震', 0, 1, 0.6, { step: 0.01 }),
    num('debris', '碎石', 0, 1, 0.5, { step: 0.01 }),
    num('drive', '饱和', 1, 8, 2.2, { step: 0.1 })
  ],
  render(p, { rng }) {
    const dur = p.n('dur')
    const n = framesOf(dur)
    const out = stereo(n)
    const size = p.n('size')
    const far = p.n('distance')
    const nl = new Noise(rng.fork(1))
    const nr = new Noise(rng.fork(2))
    const lpL = new Svf(8000, 0.7)
    const lpR = new Svf(8000, 0.7)
    const rl = new Svf(150, 0.7)
    const rr = new Svf(150, 0.7)
    const wob = new Drift(rng.fork(3), 5, 0.5)
    const blastT60 = 0.8 + size * 1.6
    const rumbleT60 = Math.max(1, dur * 0.95)
    const top = 9000 * (1 - far * 0.8) + 800
    const crack = p.n('crack') * (1 - far * 0.85)
    const rumble = p.n('rumble')
    for (let i = 0; i < n; i += 1) {
      const t = i / SR
      const blast = (t < 0.004 ? t / 0.004 : Math.exp((-6.9 * (t - 0.004)) / blastT60)) * (1 - far * 0.4)
      const cut = expLerp(top, 220, clamp(t / (1.2 + size), 0, 1))
      lpL.set(cut, 0.8)
      lpR.set(cut * 1.05, 0.8)
      const bl = lpL.lowpass(nl.pink() * 0.7 + nl.white() * 0.3)
      const br = lpR.lowpass(nr.pink() * 0.7 + nr.white() * 0.3)
      const rEnv = Math.min(1, t / 0.12) * Math.exp((-6.9 * t) / rumbleT60) * (0.55 + 0.45 * wob.next())
      rl.set(110 + 60 * size, 0.7)
      rr.set(115 + 60 * size, 0.7)
      const ruL = rl.lowpass(nl.brown()) * rEnv * rumble * 2.2
      const ruR = rr.lowpass(nr.brown()) * rEnv * rumble * 2.2
      out.l[i] = bl * blast * 1.1 + ruL
      out.r[i] = br * blast * 1.1 + ruR
    }
    if (crack > 0) {
      burst(out, rng.fork(4), 0, 0.02, 6000, 0.6, crack * 1.4, -0.2, { mode: 'hp', t60: 0.012 })
      burst(out, rng.fork(5), 0.001, 0.02, 5000, 0.6, crack * 1.4, 0.2, { mode: 'hp', t60: 0.014 })
    }
    const boom = p.n('boom')
    if (boom > 0) thump(out, 0.002, 70 + 40 * size, 26, 0.22 + size * 0.2, 0.9 + size * 1.2, boom * 1.1, 0, { drive: 1.8, attack: 0.004 })
    // 碎石：一串越来越稀、越来越轻的小碰撞，散在左右
    const debris = p.n('debris') * (1 - far * 0.6)
    if (debris > 0) {
      const drng = rng.fork(6)
      let t = 0.12
      let rate = 25 + 50 * debris
      while (t < dur * 0.85) {
        t += -Math.log(1 - drng.next() * 0.999) / rate
        rate *= 0.93
        const amp = debris * 0.35 * Math.pow(drng.next(), 1.5) * Math.exp(-t / (dur * 0.5))
        const f = drng.range(900, 5200)
        burst(out, drng, t, drng.range(0.004, 0.02), f, drng.range(1.5, 5), amp, drng.bi() * 0.9, { t60: 0.012 })
        if (drng.chance(0.3)) strike(out, drng, t, drng.range(700, 2400), [[1, 1, 0.05], [1.8, 0.5, 0.03]], amp * 0.5, { pan: drng.bi() * 0.9 })
        if (rate < 2) break
      }
    }
    const drive = p.n('drive')
    for (let i = 0; i < n; i += 1) {
      out.l[i] = saturate(out.l[i], drive * 0.6)
      out.r[i] = saturate(out.r[i], drive * 0.6)
    }
    return out
  }
}
