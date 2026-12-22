/**
 * 叙事排版 风格4 的 MG 演示：按 TED-Ed《What is color》字幕做（波、周期、频率、可见光谱、反射和吸收）。
 * 素净版规则：透明背景、没有底板；细线 + 淡色填充。光谱的几种颜色只用很淡的填充（透明度 ≤ 0.35）。
 */
import { c01, E, type Box, type Ctx, type DemoData, type Geo, type Pen } from './pushKit'
import { along, arc, dot, fillPoly, fmt, its, lab, labIn, ln, nums, rect, seq, sine, startDemo, TAU, type K, type V } from './premiumMg'

export const MG4_KINDS = [
  'wWave', 'wCork', 'wRepeat', 'wPeriod', 'wFreq', 'wPerSec', 'wLightFreq', 'wColorIsFreq', 'wFast', 'wSpectrum',
  'wLowHigh', 'wSun', 'wPencil', 'wAbsorb', 'wReflect', 'wWhiteBlack', 'wTee', 'wEye', 'wBoat', 'wQuote'
] as const
export type Mg4Kind = (typeof MG4_KINDS)[number]
const SET: ReadonlySet<string> = new Set(MG4_KINDS)
export const isMg4 = (k: string): k is Mg4Kind => SET.has(k)

export const MG4_DEFAULTS: Record<Mg4Kind, DemoData> = {
  wWave: { a: '把光想成波' },
  wCork: { a: '瓶塞跟着波上下' },
  wRepeat: { a: '同一条路径', note: '一遍又一遍' },
  wPeriod: { nums: [2], unit: '秒', a: '周期' },
  wFreq: { a: '频率', b: '1 / 周期', nums: [0.5], unit: '个波每秒' },
  wPerSec: { a: '一秒钟几个波（示意）', nums: [3] },
  wLightFreq: { a: '光也有频率', b: '它叫颜色' },
  wColorIsFreq: { a: '颜色', b: '频率' },
  wFast: { nums: [400], unit: '万亿次 / 秒', note: '太快，看不见波' },
  wSpectrum: { title: '可见光谱', items: ['红', '橙', '黄', '绿', '蓝', '紫'] },
  wLowHigh: { a: '最低频', b: '最高频', items: ['红', '紫'] },
  wSun: { a: '阳光里有所有颜色' },
  wPencil: { a: '黄铅笔', note: '反射的黄光最多' },
  wAbsorb: { a: '其他颜色被吸收', note: '变成热' },
  wReflect: { items: ['蓝 · 反射蓝光', '红 · 反射红光', '黄 · 反射黄光'] },
  wWhiteBlack: { a: '白：反射全部', b: '黑：吸收全部' },
  wTee: { a: '黑 T 恤', note: '晒太阳更热' },
  wEye: { a: '眼睛跟不上', note: '只看到颜色' },
  wBoat: { a: '海上的小船' },
  wQuote: { a: '生命最瞩目的特性', b: '颜色' }
}
/** 光谱的六个淡色（红→紫） */
const SPEC = ['#F2A7A0', '#F5C49A', '#F2E3A0', '#B8DDB0', '#A9C8EE', '#C7B3E6']

function sun(K: K, x: number, y: number, r: number, t: number, colors = false): void {
  ln(K, arc(x, y, r, r))
  for (let i = 0; i < 12; i++) {
    const an = (i / 12) * TAU + t * 0.15
    ln(K, [[x + Math.cos(an) * r * 1.3, y + Math.sin(an) * r * 1.3], [x + Math.cos(an) * r * 1.7, y + Math.sin(an) * r * 1.7]], { color: colors ? SPEC[i % 6] : K.pen.soft })
  }
}

export function drawMg4(c: Ctx, kind: Mg4Kind, b0: Box, d0: DemoData, p: number, t: number, pen: Pen, g: Geo): void {
  const def = MG4_DEFAULTS[kind]
  const { K, d } = startDemo(c, b0, d0, def, p, t, pen, g)
  const still = p >= 1
  const ph = still ? -t * 2 : 0
  c.save()
  switch (kind) {
    case 'wWave': {
      ln(K, sine(6, 94, 30, 10, 30, ph), { r: E.inOut(c01(p * 1.3)), color: pen.accent, w: 1.6 })
      ln(K, [[6, 30], [94, 30]], { color: pen.soft, dash: true })
      labIn(K, seq(K, 1, 2), d.a ?? '', 50, 54, 4.4, {}, 'fade')
      break
    }
    case 'wCork': {
      // 波在走，瓶塞（小椭圆）只上下动
      ln(K, sine(4, 96, 32, 7, 32, ph), { r: E.out(c01(p * 1.4)), color: pen.accent })
      const y = 32 - Math.sin(((50 - 4) / 32) * TAU + ph) * 7
      ln(K, arc(50, y - 2.4, 2, 2.6), { color: pen.ink })
      ln(K, [[50, y - 8], [50, y + 6]], { color: pen.soft, dash: true })
      labIn(K, seq(K, 1, 2), d.a ?? '', 50, 54, 4, {}, 'fade')
      break
    }
    case 'wRepeat': {
      // 一条竖轨，瓶塞上上下下；旁边一串淡淡的残影记下走过的路
      const y = 30 + Math.sin(still ? t * 2.2 : p * 6) * 14
      ln(K, [[30, 14], [30, 46]], { r: E.out(c01(p * 1.5)), color: pen.soft })
      for (let i = 1; i <= 6; i++) { const yy = 30 + Math.sin((still ? t * 2.2 : p * 6) - i * 0.25) * 14; dot(K, 30, yy, 1.2, pen.accent, 0.12 * (7 - i)) }
      dot(K, 30, y, 1.8, pen.accent)
      labIn(K, seq(K, 1, 3), d.a ?? '', 66, 26, 5, { kind: 'big' }, 'rise')
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 66, 38, 3.6, { acc: true }, 'fade')
      break
    }
    case 'wPeriod': {
      const sec = nums(d, def)[0] ?? 2
      ln(K, sine(6, 94, 36, 9, 40, 0), { r: E.inOut(c01(p * 1.3)) })
      // 从一个波峰到下一个波峰的括线
      const x0 = 6 + 40 * 0.25, x1 = x0 + 40
      const pp = E.out(c01(p * 1.4 - 0.4))
      ln(K, [[x0, 22], [x0, 18], [x0 + 40 * pp, 18], ...(pp >= 1 ? [[x1, 18], [x1, 22]] as V[] : [])], { color: pen.accent })
      labIn(K, pp, `${d.a ?? ''} ${fmt(sec)} ${d.unit ?? ''}`, (x0 + x1) / 2, 12, 4, { acc: true }, 'fade')
      if (still) { const u0 = (t / sec) % 1; dot(K, ...(along(sine(x0, x1, 36, 9, 40, TAU * 0.25), u0) as [number, number]), 1, pen.accent) }
      break
    }
    case 'wFreq': {
      labIn(K, seq(K, 0, 3), d.a ?? '', 22, 22, 7, { kind: 'big', acc: true }, 'fade')
      labIn(K, seq(K, 0, 3), '=', 40, 22, 6, { kind: 'big' }, 'fade')
      labIn(K, seq(K, 1, 3), d.b ?? '', 64, 22, 6, { kind: 'big' }, 'rise')
      const v = nums(d, def)[0] ?? 0.5
      ln(K, [[16, 34], [84, 34]], { r: E.out(seq(K, 2, 3)), color: pen.soft })
      labIn(K, seq(K, 2, 3), fmt(v), 40, 46, 9, { kind: 'big', acc: true }, 'fade')
      labIn(K, seq(K, 2, 3), d.unit ?? '', 64, 47, 3.6, { align: 'left' }, 'fade')
      break
    }
    case 'wPerSec': {
      const n = Math.max(1, Math.min(8, Math.round(nums(d, def)[0] ?? 3)))
      const L = 80 / n
      ln(K, sine(10, 90, 30, 8, L, 0, 160), { r: E.inOut(c01(p * 1.3)), color: pen.accent })
      ln(K, [[10, 46], [90, 46]], { color: pen.soft })
      ln(K, [[10, 43], [10, 49]]); ln(K, [[90, 43], [90, 49]])
      lab(K, '1 秒', 50, 52, 3, { alpha: 0.8 })
      // 波峰一个个数出来
      for (let i = 0; i < n; i++) { const pp = seq(K, i, n, 0.18); const x = 10 + L * (i + 0.25); if (pp > 0) labIn(K, pp, String(i + 1), x, 16, 3.6, { acc: still && Math.floor(t * 2) % n === i }, 'rise') }
      labIn(K, seq(K, n, n + 1, 0.18), d.a ?? '', 50, 8, 3.6, {}, 'fade')
      break
    }
    case 'wLightFreq': {
      // 一条波从灰慢慢变成淡淡的彩色
      const pts = sine(6, 94, 26, 8, 16, ph, 160)
      const pp = E.inOut(c01(p * 1.3))
      for (let i = 0; i < pts.length - 1; i++) if (i / pts.length < pp) ln(K, [pts[i]!, pts[i + 1]!], { color: SPEC[Math.floor((i / pts.length) * 6)]!, w: 1.6 })
      labIn(K, seq(K, 1, 3), d.a ?? '', 30, 48, 4.4, {}, 'fade')
      labIn(K, seq(K, 2, 3), d.b ?? '', 72, 48, 4.4, { acc: true }, 'fade')
      break
    }
    case 'wColorIsFreq': {
      labIn(K, seq(K, 0, 3), d.a ?? '', 26, 30, 10, { kind: 'big' }, 'rise')
      labIn(K, seq(K, 1, 3), '=', 50, 30, 8, { kind: 'big', acc: true }, 'fade')
      labIn(K, seq(K, 2, 3), d.b ?? '', 74, 30, 10, { kind: 'big' }, 'rise')
      SPEC.forEach((col, i) => { const pp = seq(K, i, 6, 0.1); if (pp > 0) dot(K, 26 - 10 + i * 4, 44, 1.2, col, pp * (still ? 0.7 + 0.3 * Math.sin(t * 2 + i) : 1)) })
      ln(K, sine(60, 88, 44, 2, 4, ph), { r: E.out(seq(K, 2, 3)), color: pen.soft })
      break
    }
    case 'wFast': {
      const v = nums(d, def)[0] ?? 400
      // 很密的波，糊成一条带（看不见一个个波）
      ln(K, sine(6, 94, 18, 4, 1.2, ph * 4, 400), { r: E.out(c01(p * 1.4)), color: pen.soft })
      labIn(K, c01(p * 1.6), fmt(v * E.out(c01(p * 1.4))), 40, 38, 13, { kind: 'big', acc: true }, 'fade')
      labIn(K, seq(K, 1, 3), d.unit ?? '', 72, 40, 4, { align: 'left' }, 'fade')
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 50, 56, 3.2, { alpha: 0.8 }, 'fade')
      break
    }
    case 'wSpectrum': {
      const L = its(d, def, 6)
      const n = L.length
      L.forEach((s, i) => {
        const pp = seq(K, i, n, 0.12)
        const x = 8 + (84 * i) / n
        fillPoly(K, [[x, 20], [x + 84 / n, 20], [x + 84 / n, 36], [x, 36]], SPEC[i % 6]!, 0.32 * pp)
        labIn(K, pp, s, x + 42 / n, 44, 3.6, {}, 'fade')
      })
      ln(K, rect(8, 20, 84, 16), { r: E.out(c01(p * 1.3)), color: pen.soft })
      if (still) { const x = 8 + 84 * ((t * 0.15) % 1); ln(K, [[x, 17], [x, 39]], { color: pen.accent }) }
      break
    }
    case 'wLowHigh': {
      const L = its(d, def, 2)
      ln(K, [[12, 30], [88, 30]], { r: E.out(c01(p * 1.4)), arrow: true, color: pen.soft })
      // 左边波长、右边波短
      ln(K, sine(12, 40, 18, 5, 14, ph), { r: E.out(seq(K, 0, 2, 0.4)), color: SPEC[0] })
      ln(K, sine(60, 88, 18, 5, 4, ph * 2), { r: E.out(seq(K, 1, 2, 0.4)), color: SPEC[5] })
      labIn(K, seq(K, 0, 2, 0.4), `${L[0] ?? ''} · ${d.a ?? ''}`, 26, 42, 3.8, {}, 'fade')
      labIn(K, seq(K, 1, 2, 0.4), `${L[1] ?? ''} · ${d.b ?? ''}`, 74, 42, 3.8, { acc: true }, 'fade')
      break
    }
    case 'wSun': {
      sun(K, 50, 26, 9 * E.out(c01(p * 1.4)), still ? t : 0, true)
      labIn(K, seq(K, 1, 2), d.a ?? '', 50, 52, 4.2, {}, 'fade')
      break
    }
    case 'wPencil': {
      // 铅笔：六边形长条 + 笔尖；一束光照上去，只有一束（淡黄）弹回来
      const pp = E.out(c01(p * 1.4))
      ln(K, [[30, 40], [74, 40], [82, 43], [74, 46], [30, 46], [30, 40]], { r: pp })
      fillPoly(K, [[30, 40], [74, 40], [74, 46], [30, 46]], SPEC[2]!, 0.3 * pp)
      const rays: V[][] = [[[10, 8], [46, 40]], [[18, 6], [52, 40]], [[26, 4], [58, 40]]]
      rays.forEach((r, i) => ln(K, r, { r: E.out(c01(p * 1.4 - 0.3 - i * 0.1)), color: SPEC[[0, 2, 4][i]!]! }))
      const bp = E.out(c01(p * 1.4 - 0.7))
      ln(K, [[52, 40], [52 + 30 * bp, 40 - 34 * bp]], { color: SPEC[2], w: 1.8, arrow: bp >= 1 })
      labIn(K, seq(K, 1, 3), d.a ?? '', 22, 54, 3.6, {}, 'fade')
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 68, 54, 3.4, { acc: true }, 'fade')
      break
    }
    case 'wAbsorb': {
      ln(K, [[20, 40], [80, 40]], { r: E.out(c01(p * 1.4)) })
        // 几束光扎进去就没了，表面冒几缕热气
        ;[0, 4, 5].forEach((ci, i) => ln(K, [[20 + i * 20, 6], [30 + i * 20, 40]], { r: E.out(c01(p * 1.3 - i * 0.12)), color: SPEC[ci]! }))
      // 热气：表面上几缕弯弯的细线往上飘
      for (let i = 0; i < 4 && still; i++) {
        const u0 = (t * 0.5 + i * 0.25) % 1
        c.save(); c.globalAlpha *= Math.sin(u0 * Math.PI) * 0.8
        ln(K, Array.from({ length: 12 }, (_, j) => [28 + i * 14 + Math.sin(j * 0.8 + t * 3) * 1.2, 38 - j * 0.9 - u0 * 6] as V), { color: pen.accent })
        c.restore()
      }
      labIn(K, seq(K, 1, 3), d.a ?? '', 50, 54, 3.8, {}, 'fade')
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 86, 48, 3.4, { acc: true }, 'fade')
      break
    }
    case 'wReflect': {
      const L = its(d, def, 4)
      const cols = [SPEC[4]!, SPEC[0]!, SPEC[2]!, SPEC[3]!]
      L.forEach((s, i) => {
        const pp = seq(K, i, L.length, 0.25)
        const y = 14 + i * 14
        fillPoly(K, [[10, y - 4], [18, y - 4], [18, y + 4], [10, y + 4]], cols[i % 4]!, 0.4 * pp)
        ln(K, rect(10, y - 4, 8, 8), { r: E.out(pp), color: pen.soft })
        // 那种颜色的光从方块上弹出去
        ln(K, [[18, y], [18 + 10 * E.out(pp), y - 4 * E.out(pp)]], { color: cols[i % 4]!, arrow: pp >= 1 })
        labIn(K, pp, s, 34, y, 3.6, { align: 'left' }, 'left')
      })
      break
    }
    case 'wWhiteBlack': {
      // 左：白方块把几束光都弹回来；右：黑方块全收进去
      const pp = E.out(c01(p * 1.3))
      ln(K, rect(14, 30, 22, 14), { r: pp })
      fillPoly(K, [[64, 30], [86, 30], [86, 44], [64, 44]], pen.ink, 0.5 * pp)
      ln(K, rect(64, 30, 22, 14), { r: pp })
      SPEC.slice(0, 4).forEach((col, i) => {
        const e = E.out(c01(p * 1.3 - 0.3 - i * 0.08))
        ln(K, [[18 + i * 4, 30], [14 + i * 6, 30 - 18 * e]], { color: col, arrow: e >= 1 })
        ln(K, [[66 + i * 6, 12], [68 + i * 4, 12 + 18 * e]], { color: col })
      })
      labIn(K, seq(K, 1, 3), d.a ?? '', 25, 52, 3.6, {}, 'fade')
      labIn(K, seq(K, 2, 3), d.b ?? '', 75, 52, 3.6, { acc: true }, 'fade')
      break
    }
    case 'wTee': {
      // T 恤线框（深色淡填充）、太阳、温度计往上走
      const pp = E.out(c01(p * 1.4))
      const tee: V[] = [[30, 22], [38, 18], [44, 22], [56, 22], [62, 18], [70, 22], [76, 30], [68, 33], [66, 50], [34, 50], [32, 33], [24, 30], [30, 22]]
      fillPoly(K, tee, pen.ink, 0.35 * pp)
      ln(K, tee, { r: pp })
      sun(K, 14, 12, 4, still ? t : 0)
      ln(K, rect(86, 14, 4, 30), { r: pp, color: pen.soft })
      const lvl = still ? 0.7 + 0.25 * Math.sin(t * 0.8) : 0.7 * E.out(c01(p * 1.4 - 0.3))
      fillPoly(K, [[86, 44 - 30 * lvl], [90, 44 - 30 * lvl], [90, 44], [86, 44]], pen.accent, 0.5)
      ln(K, arc(88, 47, 3, 3), { color: pen.accent })
      labIn(K, seq(K, 1, 3), d.a ?? '', 50, 57, 3.6, {}, 'fade')
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 76, 57, 3.2, { acc: true }, 'fade')
      break
    }
    case 'wEye': {
      // 眼睛：两条弧 + 瞳孔；前面一条很快的波，糊成一片
      const pp = E.out(c01(p * 1.4))
      ln(K, arc(26, 36, 16, 16, Math.PI * 1.15, Math.PI * 1.85), { r: pp }); ln(K, arc(26, 18, 16, 16, Math.PI * 0.15, Math.PI * 0.85), { r: pp })
      ln(K, arc(26, 27, 4.5, 4.5), { r: pp }); dot(K, 26, 27, 1.6, pen.ink, pp)
      ln(K, sine(46, 92, 27, 4, 1.4, ph * 6, 300), { r: E.out(c01(p * 1.4 - 0.3)), color: SPEC[5] })
      labIn(K, seq(K, 1, 3), d.a ?? '', 69, 44, 3.8, {}, 'fade')
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 69, 53, 3.4, { acc: true }, 'fade')
      break
    }
    case 'wBoat': {
      // 小船在波上起伏（只用细线）
      ln(K, sine(4, 96, 38, 4, 28, ph), { r: E.out(c01(p * 1.4)), color: pen.accent })
      const y = 38 - Math.sin(((50 - 4) / 28) * TAU + ph) * 4
      const tilt = Math.cos(((50 - 4) / 28) * TAU + ph) * 0.12
      const [bx, by] = [K.a.x + 50 * K.k, K.a.y + y * K.k]
      c.save(); c.translate(bx, by); c.rotate(-tilt); c.translate(-bx, -by)
      ln(K, [[38, y - 3], [62, y - 3], [58, y + 1], [42, y + 1], [38, y - 3]])
      ln(K, [[50, y - 3], [50, y - 16]]); ln(K, [[50, y - 16], [58, y - 6], [50, y - 6]], { color: pen.soft })
      c.restore()
      labIn(K, seq(K, 1, 2), d.a ?? '', 50, 54, 4, {}, 'fade')
      break
    }
    case 'wQuote': {
      labIn(K, c01(p * 2), '“', 10, 14, 14, { kind: 'big', acc: true, alpha: 0.6 }, 'fade')
      labIn(K, c01(p * 1.3), d.a ?? '', 50, 26, 5.6, { kind: 'big' }, 'wipe')
      labIn(K, c01(p * 1.3 - 0.4), d.b ?? '', 50, 42, 9, { kind: 'big', acc: true }, 'rise')
      SPEC.forEach((col, i) => dot(K, 36 + i * 5.6, 52, 1, col, c01(p * 1.6 - 0.6 - i * 0.05) * (still ? 0.7 + 0.3 * Math.sin(t * 1.6 + i) : 1)))
      break
    }
  }
  c.restore()
}
void lab
