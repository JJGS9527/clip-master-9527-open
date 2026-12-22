/**
 * 武器 / 打斗：挥刀破风、拔刀、刀剑相击、枪声、消音枪、上膛、拉弓放箭、飞箭中靶、弹壳落地、拳风。
 * （用于影视 / 游戏 / 解说类口播的气氛强调）
 */
import { Noise, SR, Svf, expLerp, framesOf, panGains, saturate, stereo } from '../dsp'
import type { SfxModel } from '../types'
import { MATERIALS } from './impact'
import { burst, choice, num, ring, strike, thump, tick } from './kit'

export const weapon: SfxModel = {
  id: 'weapon',
  label: '武器 / 打斗',
  note: '挥刀破风、拔刀出鞘、刀剑相击、枪声、消音枪、上膛、拉弓放箭、飞箭中靶、弹壳落地、拳风',
  params: [
    choice('mode', '类型', [
      ['swish', '挥刀破风'], ['draw', '拔刀出鞘'], ['clash', '刀剑相击'], ['gun', '枪声'], ['silenced', '消音枪'], ['reload', '上膛'],
      ['bow', '拉弓放箭'], ['arrow', '飞箭中靶'], ['shell', '弹壳落地'], ['punch', '拳风']
    ], 'swish'),
    num('size', '分量', 0, 1, 0.5, { step: 0.01, jitter: 0.08 }),
    num('pitch', '音高倍数', 0.5, 2, 1, { step: 0.01, jitter: 0.05 }),
    num('distance', '距离', 0, 1, 0.1, { step: 0.01 }),
    num('count', '次数', 1, 8, 1, { step: 1 })
  ],
  render(p, { rng }) {
    const mode = p.s('mode')
    const size = p.n('size')
    const pitch = p.n('pitch')
    const far = p.n('distance')
    const count = Math.max(1, Math.round(p.n('count')))
    const unit: Record<string, number> = { swish: 0.3, draw: 0.9, clash: 1.4, gun: 1.2, silenced: 0.4, reload: 0.8, bow: 1.2, arrow: 0.8, shell: 0.9, punch: 0.3 }
    const one = unit[mode] ?? 0.6
    const dur = one * count + 0.3
    const out = stereo(framesOf(dur))
    const nz = new Noise(rng.fork(1))
    for (let c = 0; c < count; c += 1) {
      const t0 = c * one * (mode === 'gun' ? 0.25 : 1)
      switch (mode) {
        case 'swish':
        case 'punch': {
          // 很窄很快的带通扫过，刀比拳更高更亮
          const len = mode === 'swish' ? 0.22 : 0.18
          const bp = new Svf(1000, 3)
          const start = Math.round(t0 * SR)
          const total = Math.round(len * SR)
          const pan0 = rng.bi() * 0.5
          for (let k = 0; k < total; k += 1) {
            const u = k / total
            const f = expLerp(mode === 'swish' ? 1800 : 500, mode === 'swish' ? 5200 : 1400, Math.sin(Math.PI * u)) * pitch
            bp.set(f, mode === 'swish' ? 4 : 1.5)
            const env = Math.pow(Math.sin(Math.PI * u), 1.6)
            const [gl, gr] = panGains(pan0 * (1 - 2 * u))
            const y = bp.bandpass(nz.white()) * env * (mode === 'swish' ? 0.9 : 1.2)
            out.l[start + k] += y * gl
            out.r[start + k] += y * gr
          }
          break
        }
        case 'draw': {
          // 刀身摩擦刀鞘：金属共振被噪声持续激发，最后一声「锵」
          const len = 0.55
          const res = MATERIALS.metal.slice(0, 6).map(([r]) => new Svf(1900 * pitch * r, 30))
          const start = Math.round(t0 * SR)
          const total = Math.round(len * SR)
          for (let k = 0; k < total; k += 1) {
            const u = k / total
            const x = nz.white() * Math.min(1, u / 0.05) * (0.4 + 0.6 * u)
            let y = 0
            for (const r of res) y += r.bandpass(x)
            out.l[start + k] += y * 0.12
            out.r[start + k] += y * 0.11
          }
          strike(out, rng, t0 + len, 2300 * pitch, MATERIALS.metal, 0.5, { hardness: 0.95, decay: 0.8, spread: 0.4 })
          break
        }
        case 'clash':
          strike(out, rng, t0, 1500 * pitch, MATERIALS.metal, 0.7, { hardness: 1, decay: 1.2, spread: 0.5 })
          strike(out, rng, t0 + 0.004, 2100 * pitch, MATERIALS.metal, 0.5, { hardness: 1, decay: 1, spread: 0.5 })
          burst(out, rng, t0, 0.04, 5000, 0.7, 0.8, 0, { mode: 'hp', t60: 0.03 })
          break
        case 'gun': {
          const crack = 1 - far * 0.8
          burst(out, rng, t0, 0.012, 4000, 0.6, 1.2 * crack, 0, { mode: 'hp', t60: 0.006 })
          tick(out, t0, 0.9 * crack)
          thump(out, t0, (90 + 60 * size) * pitch, 40, 0.04, 0.3 + size * 0.3, 0.9, 0, { drive: 2.5 })
          burst(out, rng, t0, 0.5, expLerp(3500, 900, far), 0.6, 0.6, -0.3, { mode: 'lp', t60: 0.35 + far * 0.5, attack: 0.001 })
          burst(out, rng, t0 + 0.003, 0.5, expLerp(3700, 950, far), 0.6, 0.6, 0.3, { mode: 'lp', t60: 0.33 + far * 0.5, attack: 0.001 })
          break
        }
        case 'silenced':
          burst(out, rng, t0, 0.05, 1800 * pitch, 0.9, 0.8, 0, { t60: 0.03 })
          thump(out, t0, 160, 90, 0.01, 0.06, 0.4, 0)
          tick(out, t0 + 0.02, 0.3)
          strike(out, rng, t0 + 0.02, 1400, [[1, 1, 0.05], [2.2, 0.4, 0.03]], 0.25, { hardness: 0.9 })
          break
        case 'reload':
          for (const [dt, f, a] of [[0, 1500, 0.5], [0.2, 2100, 0.4], [0.45, 1700, 0.7]] as const) {
            tick(out, t0 + dt, a * 0.6)
            strike(out, rng, t0 + dt, f * pitch, [[1, 1, 0.05], [1.7, 0.6, 0.035], [2.9, 0.3, 0.02]], a, { hardness: 0.95 })
            burst(out, rng, t0 + dt, 0.04, 3000, 1, a * 0.4, 0, { t60: 0.02 })
          }
          break
        case 'bow': {
          // 拉弓（木头吱）→ 放弦（低频拨弦 + 颤）→ 箭飞出去
          const start = Math.round(t0 * SR)
          const creakLen = Math.round(0.45 * SR)
          const bp = new Svf(900, 5)
          for (let k = 0; k < creakLen; k += 1) {
            const x = (k % Math.round(SR / (70 + 40 * (k / creakLen))) === 0 ? 0.6 : 0) * rng.next()
            const y = bp.bandpass(x) * (k / creakLen) * 0.8
            out.l[start + k] += y
            out.r[start + k] += y
          }
          const rel = t0 + 0.48
          ring(out, rel, 110 * pitch, 0.35, 0.6)
          ring(out, rel, 220 * pitch, 0.2, 0.25)
          thump(out, rel, 130, 80, 0.01, 0.1, 0.5, 0)
          burst(out, rng, rel + 0.02, 0.3, 3200, 2, 0.35, 0.4, { attack: 0.02, t60: 0.2 })
          break
        }
        case 'arrow': {
          const bp = new Svf(3000, 5)
          const start = Math.round(t0 * SR)
          const total = Math.round(0.35 * SR)
          for (let k = 0; k < total; k += 1) {
            const u = k / total
            bp.set(expLerp(4200, 2600, u) * pitch, 5)
            const env = Math.pow(u, 1.5)
            const [gl, gr] = panGains(-0.8 + 1.6 * u)
            const y = bp.bandpass(nz.white()) * env * 0.8
            out.l[start + k] += y * gl
            out.r[start + k] += y * gr
          }
          const hit = t0 + 0.35
          thump(out, hit, 220 * pitch, 120, 0.01, 0.08, 0.7, 0.2)
          strike(out, rng, hit, 380 * pitch, MATERIALS.wood, 0.6, { hardness: 0.8, decay: 2, pan: 0.2 })
          ring(out, hit, 180 * pitch, 0.25, 0.15, 0.2)
          break
        }
        case 'shell': {
          // 弹壳：几次越来越轻、越来越密的弹跳
          let t = t0
          let gap = 0.18
          let a = 0.6
          for (let b = 0; b < 6; b += 1) {
            strike(out, rng, t, rng.range(3800, 5200) * pitch, [[1, 1, 0.25], [1.52, 0.7, 0.18], [2.4, 0.4, 0.12]], a, { hardness: 0.95, spread: 0.3 })
            t += gap
            gap *= 0.62
            a *= 0.6
          }
          break
        }
      }
    }
    const drive = mode === 'gun' ? 1 + size * 2 : 1
    if (drive > 1) {
      for (let i = 0; i < out.l.length; i += 1) {
        out.l[i] = saturate(out.l[i], drive)
        out.r[i] = saturate(out.r[i], drive)
      }
    }
    return out
  }
}
