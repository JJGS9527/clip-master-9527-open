/**
 * 空气类：掠过（whoosh）、上升 / 下沉铺垫（riser）、风。
 *
 * whoosh 的听感来自三件事同时发生：带通噪声的中心频率随「距离」先升后落、
 * 响度按同一条曲线起落、声像跟着从一侧扫到另一侧。只做其中一件就是「嘶」一声。
 */
import { Drift, Noise, Osc, SR, Sine, Svf, clamp, expLerp, framesOf, panGains, smooth01, stereo } from '../dsp'
import type { SfxModel } from '../types'
import { choice, durParam, num, thump } from './kit'

/** 首尾各留几毫秒淡入淡出，杜绝阶跃咔哒 */
function edge(i: number, n: number, inMs = 3, outMs = 6): number {
  const a = i / (inMs * 0.001 * SR)
  const b = (n - i) / (outMs * 0.001 * SR)
  return Math.min(1, a, b)
}

export const whoosh: SfxModel = {
  id: 'whoosh',
  label: '气流掠过',
  note: '转场、划过、甩镜头、挥刀破风、飞过身边',
  params: [
    durParam(0.8, 0.06, 6),
    choice('shape', '走向', [['pass', '掠过（先升后落）'], ['up', '上扬'], ['down', '下沉']], 'pass'),
    num('center', '中心频率', 120, 9000, 900, { log: true, unit: 'Hz', jitter: 0.08 }),
    num('sweep', '扫频幅度', 0, 4.5, 1.6, { step: 0.05, unit: 'oct', jitter: 0.1 }),
    num('peak', '最响位置', 0.05, 0.95, 0.55, { step: 0.01, jitter: 0.1 }),
    num('q', '共振', 0.3, 10, 0.9, { step: 0.05, jitter: 0.1 }),
    num('body', '低频厚度', 0, 1, 0.35, { step: 0.01 }),
    num('air', '高频气声', 0, 1, 0.45, { step: 0.01 }),
    num('flutter', '抖动（布料 / 旗子）', 0, 1, 0, { step: 0.01 }),
    num('flutterHz', '抖动速度', 3, 60, 18, { unit: 'Hz' }),
    num('tone', '哨音', 0, 1, 0, { step: 0.01 }),
    num('toneHz', '哨音音高', 150, 4000, 700, { log: true, unit: 'Hz', jitter: 0.06 }),
    num('travel', '左右穿过', -1, 1, 0.8, { step: 0.01 }),
    num('rise', '起势', 0.4, 5, 2, { step: 0.1 }),
    num('fall', '收势', 0.4, 5, 2.2, { step: 0.1 })
  ],
  render(p, { rng }) {
    const dur = p.n('dur')
    const n = framesOf(dur)
    const out = stereo(n)
    const shape = p.s('shape')
    const center = p.n('center')
    const sweep = p.n('sweep')
    const peak = p.n('peak')
    const q = p.n('q')
    const body = p.n('body')
    const air = p.n('air')
    const flutter = p.n('flutter')
    const flutterHz = p.n('flutterHz')
    const tone = p.n('tone')
    const toneHz = p.n('toneHz')
    const travel = p.n('travel')
    const rise = p.n('rise')
    const fall = p.n('fall')
    const nl = new Noise(rng.fork(1))
    const nr = new Noise(rng.fork(2))
    const bpL = new Svf(center, q)
    const bpR = new Svf(center, q)
    const lowL = new Svf(200, 0.6)
    const lowR = new Svf(200, 0.6)
    const hiL = new Svf(5000, 0.7)
    const hiR = new Svf(5000, 0.7)
    const toneOsc = new Sine(rng.next())
    const toneBp = new Svf(toneHz, 3)
    const norm = 1 / Math.sqrt(q)
    let flPhase = rng.next()
    for (let i = 0; i < n; i += 1) {
      const u = i / n
      const env = (u < peak ? Math.pow(u / peak, rise) : Math.pow((1 - u) / (1 - peak), fall)) * edge(i, n)
      let c: number
      if (shape === 'up') c = sweep * Math.pow(u, 1.3)
      else if (shape === 'down') c = sweep * Math.pow(1 - u, 1.3)
      else c = sweep * (u < peak ? Math.pow(u / peak, 1.2) : Math.pow((1 - u) / (1 - peak), 1.2))
      const fc = clamp(center * Math.pow(2, c), 60, 16000)
      bpL.set(fc, q)
      bpR.set(fc * 1.04, q)
      lowL.set(fc * 0.3, 0.6)
      lowR.set(fc * 0.31, 0.6)
      const hf = Math.min(15000, fc * 3.2)
      hiL.set(hf, 0.7)
      hiR.set(hf * 1.05, 0.7)
      bpL.process(nl.pink() * 0.8 + nl.white() * 0.25)
      bpR.process(nr.pink() * 0.8 + nr.white() * 0.25)
      lowL.process(nl.brown())
      lowR.process(nr.brown())
      hiL.process(nl.white())
      hiR.process(nr.white())
      let fl = 1
      if (flutter > 0) {
        flPhase += (flutterHz * (0.7 + 0.6 * env)) / SR
        fl = 1 - flutter * 0.45 * (1 + Math.sin(flPhase * Math.PI * 2))
      }
      const airAmt = air * 0.55 * Math.sqrt(env)
      let sl = bpL.bp * norm + lowL.lp * body * 1.6 + hiL.hp * airAmt
      let sr = bpR.bp * norm + lowR.lp * body * 1.6 + hiR.hp * airAmt
      if (tone > 0) {
        // 多普勒：靠近时略高、远离时略低
        const dop = shape === 'pass' ? 1 + 0.07 * Math.tanh((peak - u) * 6) : 1
        const t = toneBp.lowpass(toneOsc.next(toneHz * Math.pow(2, c * 0.35) * dop))
        sl += t * tone * 0.9
        sr += t * tone * 0.9
      }
      const pos =
        shape === 'pass'
          ? travel * (2 * smooth01((u - (peak - 0.35)) / 0.7) - 1)
          : travel * (2 * u - 1)
      const [gl, gr] = panGains(pos)
      out.l[i] = sl * env * fl * gl * 1.4
      out.r[i] = sr * env * fl * gr * 1.4
    }
    return out
  }
}

export const riser: SfxModel = {
  id: 'riser',
  label: '上升 / 下沉铺垫',
  note: '转场前的蓄势、揭晓前的上扬、段落结束的下坠',
  params: [
    durParam(2.5, 0.3, 12),
    choice('dir', '方向', [['up', '上升'], ['down', '下沉']], 'up'),
    num('tone', '音调层', 0, 1, 0.55, { step: 0.01 }),
    num('noise', '噪声层', 0, 1, 0.7, { step: 0.01 }),
    num('from', '起始音高', 30, 2000, 110, { log: true, unit: 'Hz', jitter: 0.05 }),
    num('to', '结束音高', 60, 8000, 880, { log: true, unit: 'Hz', jitter: 0.05 }),
    num('voices', '叠音数', 1, 7, 5, { step: 1 }),
    num('detune', '失谐', 0, 60, 16, { unit: 'cent' }),
    num('tremolo', '颤动', 0, 1, 0.35, { step: 0.01 }),
    num('tremTo', '颤动加速到', 2, 32, 14, { unit: 'Hz' }),
    num('curve', '增长曲线', 0.3, 5, 1.8, { step: 0.1 }),
    num('bright', '亮度', 0, 1, 0.6, { step: 0.01 }),
    num('sub', '收尾低频', 0, 1, 0, { step: 0.01, hint: '下沉时在开头垫一下低频冲击' }),
    choice('end', '结尾', [['cut', '戛然而止'], ['fade', '淡出']], 'cut')
  ],
  render(p, { rng }) {
    const dur = p.n('dur')
    const n = framesOf(dur)
    const out = stereo(n)
    const up = p.s('dir') === 'up'
    const toneMix = p.n('tone')
    const noiseMix = p.n('noise')
    const from = p.n('from')
    const to = p.n('to')
    const voices = Math.max(1, Math.round(p.n('voices')))
    const detune = p.n('detune')
    const tremolo = p.n('tremolo')
    const tremTo = p.n('tremTo')
    const curve = p.n('curve')
    const bright = p.n('bright')
    const fadeEnd = p.s('end') === 'fade'
    const oscs = Array.from({ length: voices }, () => new Osc('saw', rng.next()))
    const offs = oscs.map((_, v) => (voices === 1 ? 0 : ((v / (voices - 1)) * 2 - 1) * detune))
    const lpL = new Svf(800, 0.9)
    const lpR = new Svf(800, 0.9)
    const nbL = new Svf(400, 1.2)
    const nbR = new Svf(400, 1.2)
    const nl = new Noise(rng.fork(3))
    const nr = new Noise(rng.fork(4))
    let trem = 0
    for (let i = 0; i < n; i += 1) {
      const u = i / n
      const k = up ? u : 1 - u
      let env = up ? Math.pow(u, curve) : Math.pow(1 - u, curve)
      if (fadeEnd) env *= up ? Math.min(1, (1 - u) / 0.2) : 1
      env *= edge(i, n, up ? 30 : 2, up && !fadeEnd ? 8 : 25)
      const f = expLerp(from, to, Math.pow(k, 0.9))
      let tl = 0
      let tr = 0
      for (let v = 0; v < voices; v += 1) {
        const s = oscs[v].next(f * Math.pow(2, offs[v] / 1200))
        if (v % 2 === 0) tl += s
        else tr += s
      }
      if (voices === 1) tr = tl
      const cut = expLerp(500, 1500 + 12000 * bright, k)
      lpL.set(cut, 0.9)
      lpR.set(cut * 1.03, 0.9)
      const tone = (lpL.lowpass(tl) + lpR.lowpass(tr)) * 0.5
      const nc = expLerp(300, 1500 + 8000 * bright, k)
      nbL.set(nc, 1.1)
      nbR.set(nc * 1.06, 1.1)
      nbL.process(nl.white())
      nbR.process(nr.white())
      const rate = 2 + (tremTo - 2) * Math.pow(k, 1.5)
      trem += rate / SR
      const tm = 1 - tremolo * 0.5 * (1 - Math.cos(trem * Math.PI * 2))
      const scaleVoices = 1 / Math.sqrt(voices)
      out.l[i] = (tone * scaleVoices * toneMix * 0.8 + (nbL.bp / 1.05) * noiseMix) * env * tm
      out.r[i] = (tone * scaleVoices * toneMix * 0.8 + (nbR.bp / 1.05) * noiseMix) * env * tm
      if (voices > 1) {
        out.l[i] += (tl - tr) * 0.12 * toneMix * env * tm * scaleVoices
        out.r[i] -= (tl - tr) * 0.12 * toneMix * env * tm * scaleVoices
      }
    }
    const sub = p.n('sub')
    if (sub > 0) thump(out, up ? Math.max(0, dur - 0.02) : 0, 95, 32, 0.25, 1.2, sub * 0.9, 0, { drive: 1.6 })
    return out
  }
}

export const wind: SfxModel = {
  id: 'wind',
  label: '风',
  note: '微风、阵风、呼啸、风暴、窗缝哨声',
  params: [
    durParam(5, 1, 20),
    num('strength', '风力', 0, 1, 0.5, { step: 0.01, jitter: 0.1 }),
    num('gust', '阵风起伏', 0, 1, 0.55, { step: 0.01 }),
    num('speed', '起伏速度', 0.05, 1.5, 0.3, { step: 0.01, unit: 'Hz' }),
    num('whistle', '呼啸哨声', 0, 1, 0.25, { step: 0.01 }),
    num('pitch', '哨声音高', 200, 2500, 650, { log: true, unit: 'Hz', jitter: 0.1 }),
    num('rumble', '低沉轰鸣', 0, 1, 0.35, { step: 0.01 }),
    num('bright', '亮度', 0, 1, 0.45, { step: 0.01 })
  ],
  render(p, { rng }) {
    const dur = p.n('dur')
    const n = framesOf(dur)
    const out = stereo(n)
    const strength = p.n('strength')
    const gust = p.n('gust')
    const speed = p.n('speed')
    const whistle = p.n('whistle')
    const pitch = p.n('pitch')
    const rumble = p.n('rumble')
    const bright = p.n('bright')
    const amp = new Drift(rng.fork(1), speed, 0.4)
    const fl = new Drift(rng.fork(2), speed * 1.3, 0.5)
    const fr = new Drift(rng.fork(3), speed * 1.25, 0.5)
    const wd = new Drift(rng.fork(4), 0.35, 0.5)
    const nl = new Noise(rng.fork(5))
    const nr = new Noise(rng.fork(6))
    const bl = new Svf(500, 0.7)
    const br = new Svf(500, 0.7)
    const wl = new Svf(pitch, 28)
    const wr = new Svf(pitch, 28)
    const ll = new Svf(110, 0.6)
    const lr = new Svf(110, 0.6)
    const fade = 0.4 * SR
    for (let i = 0; i < n; i += 1) {
      const a = amp.next()
      const g = (0.3 + 0.7 * strength) * (1 - gust + gust * (0.12 + 0.88 * a * a)) * Math.min(1, i / fade, (n - i) / fade)
      const top = 600 + 3500 * bright
      bl.set(expLerp(160, top, fl.next() * (0.35 + 0.65 * strength)), 0.75)
      br.set(expLerp(170, top, fr.next() * (0.35 + 0.65 * strength)), 0.75)
      bl.process(nl.pink())
      br.process(nr.pink())
      ll.process(nl.brown())
      lr.process(nr.brown())
      const wf = pitch * (0.72 + 0.56 * wd.next()) * (0.85 + 0.3 * a)
      wl.set(wf, 28)
      wr.set(wf * 1.01, 28)
      wl.process(nl.white())
      wr.process(nr.white())
      const wAmt = whistle * Math.pow(a, 1.5) * 0.35
      out.l[i] = (bl.bp * 0.9 + ll.lp * rumble * 1.4 + wl.bp * wAmt) * g
      out.r[i] = (br.bp * 0.9 + lr.lp * rumble * 1.4 + wr.bp * wAmt) * g
    }
    return out
  }
}
