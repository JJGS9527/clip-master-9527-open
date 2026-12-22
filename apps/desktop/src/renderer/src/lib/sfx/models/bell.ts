/**
 * 铃铛与敲击材质：模态合成（modal）+ 碰撞碎响（rattle）。
 *
 * 铃铛的「像不像」几乎全在分音表里：教堂钟有低八度的 hum 和小三度的 tierce，
 * 手铃是基音 + 十二度，管钟 / 门铃是自由梁的 1 : 2.756 : 5.404，颂钵的每个分音都是一对
 * 略微失谐的模态（所以会「嗡——哇——嗡」地拍）。这些比例来自乐器声学的公开测量数据。
 */
import { Noise, Resonator, SR, Svf, TAU, clamp, framesOf, midiToHz, panGains, stereo, type Stereo } from '../dsp'
import type { Rng } from '../rng'
import type { SfxModel } from '../types'
import { MATERIALS } from './impact'
import { bool, burst, choice, durParam, num, ring, text } from './kit'

type Table = ReadonlyArray<readonly [number, number, number]>

type Material = { label: string; note: number; table: Table; detune?: number; bloom?: number; contact?: number }

export const BELL_MATERIALS: Record<string, Material> = {
  church: {
    label: '教堂大钟',
    note: 220,
    detune: 0.35,
    table: [
      [0.5, 0.55, 14], [1, 0.45, 10], [1.183, 0.6, 8], [1.506, 0.25, 4], [2, 1, 6], [2.514, 0.35, 3],
      [2.662, 0.25, 2.8], [3.011, 0.3, 2.5], [4.166, 0.2, 1.8], [5.433, 0.12, 1.3], [6.796, 0.08, 1], [8.215, 0.05, 0.8]
    ]
  },
  temple: {
    label: '寺庙铜钟',
    note: 130,
    detune: 0.5,
    bloom: 0.15,
    table: [[1, 1, 18], [2.02, 0.5, 12], [2.84, 0.45, 9], [3.7, 0.3, 6], [4.9, 0.2, 4], [6.2, 0.12, 3], [7.8, 0.08, 2]]
  },
  handbell: { label: '手铃', note: 880, detune: 0.2, table: [[1, 1, 3.5], [3, 0.55, 1.8], [4.18, 0.25, 1.2], [5.43, 0.15, 0.9], [6.8, 0.08, 0.6]] },
  small: {
    label: '小铃铛',
    note: 2600,
    detune: 0.3,
    table: [[1, 1, 0.9], [1.59, 0.65, 0.65], [2.14, 0.5, 0.5], [2.87, 0.32, 0.35], [3.44, 0.25, 0.28], [4.1, 0.15, 0.2]]
  },
  tube: { label: '管钟 / 门铃', note: 660, detune: 0.1, table: [[1, 1, 2.6], [2.756, 0.45, 1.3], [5.404, 0.2, 0.6], [8.933, 0.08, 0.3]] },
  bar: { label: '钢片琴', note: 1320, detune: 0.05, table: [[1, 1, 1.6], [2.756, 0.25, 0.6], [5.404, 0.08, 0.25]] },
  glass: { label: '玻璃', note: 1800, detune: 0.15, table: MATERIALS.glass.map(([r, a, t]) => [r, a, t * 1.8] as const) },
  wood: { label: '木块 / 木鱼', note: 800, table: [[1, 1, 0.12], [2.43, 0.35, 0.06], [3.87, 0.2, 0.04], [5.6, 0.08, 0.03]], contact: 0.5 },
  metal: { label: '金属板', note: 380, detune: 0.2, table: MATERIALS.metal.map(([r, a, t]) => [r, a, t * 2] as const), contact: 0.35 },
  bowl: { label: '颂钵', note: 280, detune: 0.9, table: [[1, 1, 16], [2.71, 0.6, 10], [5.15, 0.32, 6], [8.23, 0.15, 3.5], [12, 0.06, 2]] },
  cowbell: { label: '牛铃', note: 560, table: [[1, 1, 0.4], [1.5, 0.8, 0.32], [2.02, 0.45, 0.22], [2.74, 0.3, 0.16], [3.46, 0.2, 0.12]], contact: 0.4 },
  triangle: {
    label: '三角铁',
    note: 1250,
    detune: 0.15,
    table: [[1, 0.6, 4.5], [2.76, 1, 4], [5.4, 0.85, 3.5], [8.93, 0.65, 3], [13.34, 0.45, 2.4], [18.64, 0.3, 1.8]]
  },
  gong: {
    label: '锣',
    note: 110,
    detune: 0.6,
    bloom: 0.5,
    table: [
      [1, 1, 7], [1.49, 0.8, 6], [1.98, 0.75, 5.5], [2.23, 0.6, 5], [2.49, 0.55, 4.5], [2.96, 0.5, 4], [3.31, 0.45, 3.8],
      [3.69, 0.4, 3.5], [4.11, 0.35, 3.2], [4.52, 0.3, 3], [5.07, 0.25, 2.7], [5.82, 0.2, 2.4], [6.5, 0.18, 2.2], [7.3, 0.15, 2]
    ],
    contact: 0.3
  },
  coin: { label: '硬币', note: 4200, detune: 0.2, table: [[1, 1, 0.7], [1.53, 0.8, 0.5], [2.08, 0.6, 0.38], [2.61, 0.45, 0.28], [3.12, 0.3, 0.2]] },
  bicycle: {
    label: '自行车铃',
    note: 2900,
    detune: 0.25,
    table: [[1, 1, 1.2], [1.47, 0.7, 0.9], [2.09, 0.55, 0.7], [2.56, 0.4, 0.55], [2.83, 0.35, 0.45], [3.2, 0.25, 0.35]]
  },
  tram: { label: '电车铃', note: 1050, detune: 0.25, table: [[1, 1, 2.4], [2.1, 0.65, 1.6], [2.93, 0.5, 1.1], [3.9, 0.32, 0.8], [5.25, 0.2, 0.55]], contact: 0.25 },
  school: { label: '电铃（上课铃）', note: 1500, detune: 0.2, table: [[1, 1, 1], [1.51, 0.75, 0.8], [2.1, 0.6, 0.6], [2.62, 0.45, 0.45], [3.22, 0.3, 0.35]] },
  ceramic: { label: '陶瓷', note: 1600, table: MATERIALS.ceramic, contact: 0.4 },
  anvil: { label: '铁砧', note: 900, detune: 0.1, table: [[1, 1, 2.5], [2.4, 0.7, 1.8], [3.6, 0.5, 1.2], [5.1, 0.35, 0.9], [6.9, 0.2, 0.7]], contact: 0.45 },
  pipe: { label: '钢管', note: 520, detune: 0.1, table: [[1, 1, 1.8], [2.76, 0.6, 1.1], [5.4, 0.35, 0.6], [8.93, 0.15, 0.35]], contact: 0.35 }
}

const NOTE_NAMES: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }

/**
 * 解析音符串：「E5 C5」「659 523」「1 0.8」（小于 16 的数当作相对 base 的倍数）。
 * 升降号用 # / b。解析不了的记号跳过。
 */
export function parseNotes(textValue: string, base: number): number[] {
  const out: number[] = []
  for (const token of textValue.split(/[\s,，]+/)) {
    if (!token) continue
    const m = /^([a-gA-G])([#b]?)(-?\d)$/.exec(token)
    if (m) {
      const semi = NOTE_NAMES[m[1].toLowerCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0)
      out.push(midiToHz((Number(m[3]) + 1) * 12 + semi))
      continue
    }
    const v = Number(token)
    if (Number.isFinite(v) && v > 0) out.push(v < 16 ? base * v : v)
  }
  return out
}

/** 按分音表把一次敲击合成进缓冲 */
function strikeTable(
  out: Stereo,
  rng: Rng,
  t0: number,
  freq: number,
  mat: Material,
  amp: number,
  o: { decay: number; hardness: number; bright: number; detune: number; spread: number; damp: number; bloom: number; noteRef: number }
): void {
  const n = mat.table.length
  // 大钟比小钟响得久：以材质默认音高为基准，频率每低一倍衰减长约 1.3 倍
  const sizeScale = Math.pow(o.noteRef / freq, 0.38)
  mat.table.forEach(([ratio, gain, t60], i) => {
    const f = freq * ratio
    if (f > SR * 0.45) return
    const pos = i / Math.max(1, n - 1)
    const tilt = Math.pow(ratio, (o.bright - 0.5) * 0.9) * Math.pow(1 - 0.85 * pos, (1 - o.hardness) * 1.6)
    const life = t60 * o.decay * sizeScale * (1 - o.damp * pos * 0.9)
    const pan = clamp(rng.bi() * o.spread, -1, 1)
    const bloom = o.bloom > 0 ? o.bloom * Math.pow(pos, 1.4) : 0
    const a = amp * gain * tilt
    ring(out, t0, f, life, a, pan, bloom, rng.next() * TAU)
    if (o.detune > 0) {
      const f2 = f * (1 + o.detune * 0.0025 * (1 + i * 0.35))
      ring(out, t0, f2, life * 0.95, a * 0.75, clamp(pan + 0.2, -1, 1), bloom, rng.next() * TAU)
    }
  })
}

export const modal: SfxModel = {
  id: 'modal',
  label: '铃铛 / 敲击材质',
  note: '各种铃铛、门铃、电车铃、上课铃、风铃、颂钵、锣、玻璃、木鱼、金属',
  params: [
    choice('material', '材质', Object.entries(BELL_MATERIALS).map(([id, m]) => [id, m.label] as const), 'handbell'),
    num('tune', '音高', -36, 36, 0, { step: 0.1, unit: '半音', hint: '相对材质默认音高', jitter: 0.02 }),
    text('notes', '多音（依次敲）', '', { hint: '例如「E5 C5」门铃、「C6 D6 E6 G6 A6」风铃；也可写倍数「1 0.8」' }),
    num('strikes', '敲击次数', 1, 40, 1, { step: 1 }),
    num('interval', '敲击间隔', 0.01, 6, 0.25, { log: true, unit: 's', jitter: 0.08 }),
    num('accel', '间隔变化', -0.9, 0.9, 0, { step: 0.01, hint: '负数越敲越快' }),
    num('burst', '每下连击', 1, 60, 1, { step: 1, hint: '自行车铃 4、上课铃 40：锤子来回打' }),
    num('burstRate', '连击速度', 5, 60, 24, { unit: 'Hz' }),
    num('velDecay', '逐次减弱', 0, 1, 0.15, { step: 0.01 }),
    num('humanize', '随机性', 0, 1, 0.15, { step: 0.01 }),
    bool('shuffle', '音符随机顺序（风铃）', false),
    num('decay', '余音长度', 0.1, 4, 1, { step: 0.01, jitter: 0.08 }),
    num('hardness', '槌子硬度', 0, 1, 0.65, { step: 0.01 }),
    num('bright', '明亮', 0, 1, 0.5, { step: 0.01 }),
    num('beat', '拍频（失谐）', 0, 3, 1, { step: 0.01, hint: '相对材质默认的倍数，0 = 不拍' }),
    num('damp', '捂住（闷）', 0, 1, 0, { step: 0.01 }),
    num('rub', '摩擦持续发声（颂钵）', 0, 1, 0, { step: 0.01 }),
    num('spread', '分音声场宽度', 0, 1, 0.45, { step: 0.01 }),
    { ...durParam(0, 0, 20), hint: '0 = 按余音自动算' }
  ],
  render(p, { rng }) {
    const mat = BELL_MATERIALS[p.s('material')] ?? BELL_MATERIALS.handbell
    const tuneRatio = Math.pow(2, p.n('tune') / 12)
    const base = mat.note * tuneRatio
    // 音高偏移对写死的音名也生效（整组一起升降）
    const notes = parseNotes(p.s('notes'), mat.note).map((f) => f * tuneRatio)
    const list = notes.length ? notes : [base]
    const strikes = Math.max(1, Math.round(p.n('strikes')))
    const burstN = Math.max(1, Math.round(p.n('burst')))
    const burstRate = p.n('burstRate')
    const humanize = p.n('humanize')
    const opts = {
      decay: p.n('decay'),
      hardness: p.n('hardness'),
      bright: p.n('bright'),
      detune: (mat.detune ?? 0.1) * p.n('beat'),
      spread: p.n('spread'),
      damp: p.n('damp'),
      bloom: mat.bloom ?? 0,
      noteRef: mat.note
    }
    const longest = Math.max(...mat.table.map((row) => row[2])) * opts.decay * Math.pow(mat.note / Math.min(...list), 0.38)
    // 先排出所有敲击时刻
    const hits: Array<{ t: number; f: number; v: number }> = []
    let t = 0
    let gap = p.n('interval')
    const order = p.b('shuffle')
    for (let s = 0; s < strikes; s += 1) {
      const f = order ? list[rng.int(0, list.length - 1)] : list[s % list.length]
      const v = Math.pow(1 - p.n('velDecay'), s) * (1 - humanize * 0.35 * rng.next())
      for (let b = 0; b < burstN; b += 1) {
        const jitter = humanize * rng.bi() * 0.25 / burstRate
        hits.push({ t: Math.max(0, t + b / burstRate + (b ? jitter : 0)), f, v: v * (b ? 0.78 + 0.22 * rng.next() : 1) })
      }
      t += gap * (1 + humanize * rng.bi() * 0.2)
      gap *= 1 + p.n('accel') * 0.35
      gap = Math.max(0.01, gap)
    }
    const lastHit = hits.length ? hits[hits.length - 1].t : 0
    const autoDur = lastHit + Math.min(14, longest * 0.9) + 0.05
    const dur = p.n('dur') > 0 ? p.n('dur') : autoDur
    const out = stereo(framesOf(dur))
    const contact = mat.contact ?? 0.15
    for (const hit of hits) {
      // 连击时每一下都更轻（锤子在振动中的铃上弹）
      const amp = hit.v * (burstN > 1 ? 0.55 : 1)
      strikeTable(out, rng, hit.t, hit.f, mat, amp * 0.5, opts)
      if (contact > 0) {
        burst(out, rng, hit.t, 0.006, clamp(hit.f * 3, 800, 14000), 0.9, amp * contact * opts.hardness * 0.8, rng.bi() * 0.2, { t60: 0.004 })
      }
    }
    const rub = p.n('rub')
    if (rub > 0) {
      // 摩擦：一直往分音共振器里喂低通噪声，缓慢起伏
      const noise = new Noise(rng.fork(9))
      const exc = new Svf(base * 1.5, 0.7)
      const res = mat.table.slice(0, 4).map(([ratio, , t60]) => new Resonator(base * ratio, Math.min(6, t60 * opts.decay)))
      const pans = res.map(() => panGains(rng.bi() * opts.spread))
      const n = out.l.length
      for (let i = 0; i < n; i += 1) {
        const tt = i / SR
        const env = Math.min(1, tt / 0.8) * Math.min(1, (dur - tt) / Math.max(0.3, dur * 0.3)) * (0.75 + 0.25 * Math.sin(tt * TAU * 0.7))
        const x = exc.lowpass(noise.white()) * env * rub * 0.02
        for (let k = 0; k < res.length; k += 1) {
          const y = res[k].process(x) * mat.table[k][1]
          out.l[i] += y * pans[k][0]
          out.r[i] += y * pans[k][1]
        }
      }
    }
    return out
  }
}

type RattleKind = { label: string; lo: number; hi: number; ratios: readonly number[]; t60: [number, number]; noise: number; ring: number }

const RATTLES: Record<string, RattleKind> = {
  sleigh: { label: '雪橇铃', lo: 2800, hi: 5400, ratios: [1, 1.6, 2.3], t60: [0.12, 0.35], noise: 0.25, ring: 1 },
  keys: { label: '钥匙串', lo: 2200, hi: 6800, ratios: [1, 2.7], t60: [0.04, 0.12], noise: 0.5, ring: 0.8 },
  coins: { label: '一把硬币', lo: 3000, hi: 7200, ratios: [1, 1.53, 2.08], t60: [0.15, 0.4], noise: 0.3, ring: 1 },
  shaker: { label: '沙锤', lo: 3000, hi: 7500, ratios: [], t60: [0, 0], noise: 1, ring: 0 },
  chain: { label: '铁链', lo: 600, hi: 2600, ratios: [1, 2.2, 3.4], t60: [0.05, 0.15], noise: 0.6, ring: 0.8 },
  dice: { label: '骰子', lo: 1500, hi: 3600, ratios: [1, 1.9], t60: [0.02, 0.045], noise: 0.45, ring: 0.9 },
  jingle: { label: '铃鼓片', lo: 4000, hi: 9000, ratios: [1, 1.4, 2.3], t60: [0.1, 0.22], noise: 0.4, ring: 0.9 },
  cans: { label: '易拉罐', lo: 500, hi: 1600, ratios: [1, 1.7], t60: [0.04, 0.1], noise: 0.6, ring: 0.7 },
  gravel: { label: '碎石', lo: 1200, hi: 4500, ratios: [1, 1.8], t60: [0.008, 0.02], noise: 0.9, ring: 0.5 }
}

export const rattle: SfxModel = {
  id: 'rattle',
  label: '碰撞碎响',
  note: '雪橇铃、钥匙串、硬币、沙锤、铁链、骰子、铃鼓、易拉罐、碎石',
  params: [
    durParam(1.6, 0.2, 10),
    choice('kind', '东西', Object.entries(RATTLES).map(([id, r]) => [id, r.label] as const), 'sleigh'),
    num('shakes', '摇几下', 1, 30, 4, { step: 1 }),
    num('rate', '摇动速度', 0.5, 14, 5, { unit: '次/秒', jitter: 0.08 }),
    num('density', '密度', 0, 1, 0.6, { step: 0.01, jitter: 0.1 }),
    num('pitch', '音高倍数', 0.4, 2.5, 1, { step: 0.01, jitter: 0.05 }),
    num('decay', '余音', 0.3, 3, 1, { step: 0.01 }),
    num('spread', '声场宽度', 0, 1, 0.6, { step: 0.01 })
  ],
  render(p, { rng }) {
    const dur = p.n('dur')
    const out = stereo(framesOf(dur))
    const kind = RATTLES[p.s('kind')] ?? RATTLES.sleigh
    const shakes = Math.max(1, Math.round(p.n('shakes')))
    const rate = p.n('rate')
    const density = p.n('density')
    const pitch = p.n('pitch')
    const decay = p.n('decay')
    const spread = p.n('spread')
    const period = 1 / rate
    for (let s = 0; s < shakes; s += 1) {
      const t0 = s * period + rng.bi() * period * 0.06
      if (t0 >= dur) break
      const energy = (0.7 + 0.3 * rng.next()) * (s === shakes - 1 ? 1.1 : 1)
      const count = Math.round(4 + density * 36 * energy)
      for (let c = 0; c < count; c += 1) {
        // 碰撞集中在一次摇动的开头，越往后越稀
        const t = t0 + Math.pow(rng.next(), 2.2) * period * 0.85
        if (t >= dur) continue
        const amp = Math.pow(rng.next(), 1.6) * 0.35 * energy
        const pan = rng.bi() * spread
        const f = rng.range(kind.lo, kind.hi) * pitch
        if (kind.noise > 0) burst(out, rng, t, rng.range(0.0015, 0.005), clamp(f * 1.2, 500, 15000), rng.range(1, 3), amp * kind.noise, pan, { t60: 0.003 })
        if (kind.ring > 0) {
          const life = rng.range(kind.t60[0], kind.t60[1]) * decay
          kind.ratios.forEach((ratio, k) => ring(out, t, f * ratio, life * (1 - k * 0.2), (amp * kind.ring) / (1 + k * 0.8), pan, 0, rng.next() * TAU))
        }
      }
    }
    return out
  }
}
