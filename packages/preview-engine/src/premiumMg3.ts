/**
 * 叙事排版 风格3 的 MG 演示：按 TED-Ed《How taking a bath led to Archimedes' principle》字幕做（阿基米德、皇冠、排水量、密度）。
 * 素净版规则：透明背景、没有底板；细线 + 淡色填充；字交给 pen.chip。设计坐标 100×62.5（见 premiumMg.ts startDemo）。
 */
import { c01, E, lerp, type Box, type Ctx, type DemoData, type Geo, type Pen } from './pushKit'
import { arc, dot, fillPoly, fmt, its, lab, labIn, ln, nums, rect, seq, startDemo, TAU, type K, type V } from './premiumMg'

export const MG3_KINDS = [
  'aConfuse', 'aBio', 'aRoles', 'aCrown', 'aSuspect', 'aRule', 'aBath', 'aDisplace', 'aEureka', 'aDensity',
  'aGoldSilver', 'aSameShape', 'aSteps', 'aIrregular', 'aBathCrown', 'aMeasure', 'aVerdict', 'aPrinciple', 'aScale', 'aIdea'
] as const
export type Mg3Kind = (typeof MG3_KINDS)[number]
const SET: ReadonlySet<string> = new Set(MG3_KINDS)
export const isMg3 = (k: string): k is Mg3Kind => SET.has(k)

export const MG3_DEFAULTS: Record<Mg3Kind, DemoData> = {
  aConfuse: { a: '困惑', b: '发现', note: '最好的学习机会' },
  aBio: { a: '阿基米德', b: '公元前 287 年', note: '西西里 · 叙拉古' },
  aRoles: { items: ['数学家', '物理学家', '工程师', '发明家', '天文学家'] },
  aCrown: { a: '一块金子', b: '一顶皇冠' },
  aSuspect: { title: '皇冠里有什么（示意）', items: ['金', '银？'], nums: [80, 20] },
  aRule: { a: '不能破坏皇冠', note: '国王的前提' },
  aBath: { a: '水面上升', note: '浸入越多，溢出越多' },
  aDisplace: { items: ['排出的水', '浸入的体积'] },
  aEureka: { a: 'Eureka!', b: '我发现了' },
  aDensity: { a: '质量', b: '体积', note: '密度' },
  aGoldSilver: { title: '密度（克 / 立方厘米）', items: ['纯金', '银'], nums: [19.3, 10.5] },
  aSameShape: { a: '形状一样', b: '体积相同' },
  aSteps: { items: ['量质量', '量体积', '算密度'] },
  aIrregular: { items: ['盒子', '球', '皇冠'], note: '形状不规则，没法量尺寸' },
  aBathCrown: { a: '让皇冠洗个澡', note: '看水升了多少' },
  aMeasure: { nums: [64], unit: '毫升', note: '排出的水（示意）' },
  aVerdict: { a: '皇冠的密度', b: '纯金', note: '掺了银' },
  aPrinciple: { a: '阿基米德原理', note: '用排水量测体积' },
  aScale: { items: ['皇冠', '同样多的金子'] },
  aIdea: { a: '下次洗澡', note: '说不定也有好点子' }
}

/** 皇冠线框：底边在 y，宽 w，高 h，尖齿 n 个 */
function crown(K: K, x: number, y: number, w: number, h: number, r = 1, n = 3): V[] {
  // 三个尖（左、中、右），中间最高，尖上一颗小圆珠
  void n
  const crownPts: V[] = [[x, y], [x, y - h * 0.7], [x + w * 0.25, y - h * 0.38], [x + w * 0.5, y - h], [x + w * 0.75, y - h * 0.38], [x + w, y - h * 0.7], [x + w, y], [x, y]]
  ln(K, crownPts, { r })
  ln(K, [[x, y - h * 0.18], [x + w, y - h * 0.18]], { r, color: K.pen.soft })
  if (r >= 1) for (const [px, py] of [[x, y - h * 0.7], [x + w * 0.5, y - h], [x + w, y - h * 0.7]] as V[]) dot(K, px, py - h * 0.06, Math.max(0.5, h * 0.05), K.pen.accent)
  return crownPts
}
function tub(K: K, x: number, y: number, w: number, h: number): void {
  ln(K, [[x, y], [x + w * 0.06, y + h], [x + w * 0.94, y + h], [x + w, y]])
  ln(K, [[x - w * 0.04, y], [x + w * 1.04, y]], { color: K.pen.sub })
  ln(K, [[x + w * 0.12, y + h], [x + w * 0.1, y + h * 1.18]], { color: K.pen.sub })
  ln(K, [[x + w * 0.88, y + h], [x + w * 0.9, y + h * 1.18]], { color: K.pen.sub })
}
function water(K: K, x: number, level: number, w: number, t: number): void {
  const pts: V[] = []
  for (let i = 0; i <= 30; i++) pts.push([x + (w * i) / 30, level + Math.sin(i * 0.9 + t * 3) * 0.35])
  ln(K, pts, { color: K.pen.accent })
  fillPoly(K, [...pts, [x + w, level + 8], [x, level + 8]], K.pen.accent, 0.08)
}

export function drawMg3(c: Ctx, kind: Mg3Kind, b0: Box, d0: DemoData, p: number, t: number, pen: Pen, g: Geo): void {
  const def = MG3_DEFAULTS[kind]
  const { K, d } = startDemo(c, b0, d0, def, p, t, pen, g)
  const still = p >= 1
  c.save()
  switch (kind) {
    case 'aConfuse': {
      // 问号慢慢立起来变成感叹号：困惑 → 发现
      const m = still ? 0.5 + 0.5 * Math.sin(t * 1.2) : E.inOut(c01(p * 1.2))
      lab(K, '？', 30, 28, 18 * (1 - m * 0.4), { kind: 'big', alpha: 1 - m * 0.6 })
      lab(K, '！', 70, 28, 10 + 10 * m, { kind: 'big', acc: true, alpha: 0.3 + m * 0.7 })
      ln(K, [[42, 28], [58, 28]], { r: E.out(c01(p * 1.6)), arrow: true, color: pen.soft })
      labIn(K, seq(K, 0, 3), d.a ?? '', 30, 50, 3.6, {}, 'fade')
      labIn(K, seq(K, 1, 3), d.b ?? '', 70, 50, 3.6, { acc: true }, 'fade')
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 50, 60, 3, { alpha: 0.75 }, 'fade')
      break
    }
    case 'aBio': {
      // 名字 + 年份 + 地图上的一个点（西西里的轮廓用一个三角形示意）
      labIn(K, c01(p * 1.6), d.a ?? '', 30, 22, 7, { kind: 'big' }, 'rise')
      labIn(K, seq(K, 1, 3), d.b ?? '', 30, 36, 4, { acc: true }, 'fade')
      ln(K, [[62, 44], [92, 40], [74, 56], [62, 44]], { r: E.out(c01(p * 1.3 - 0.2)), color: pen.sub })
      const pr = still ? 1.2 + 0.6 * Math.sin(t * 2.4) : 1.2
      ln(K, arc(86, 43, pr, pr), { color: pen.accent })
      dot(K, 86, 43, 0.6, pen.accent)
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 77, 28, 3.2, { alpha: 0.85 }, 'fade')
      ln(K, [[86, 43], [80, 31]], { r: E.out(seq(K, 2, 3)), color: pen.soft })
      break
    }
    case 'aRoles': {
      const L = its(d, def, 6)
      ln(K, [[8, 31], [92, 31]], { r: E.out(c01(p * 1.4)), color: pen.soft })
      L.forEach((s, i) => {
        const pp = seq(K, i, L.length, 0.16)
        const x = 12 + (76 * i) / Math.max(1, L.length - 1)
        const up = i % 2 === 0
        const hi = still && Math.floor(t * 0.8) % L.length === i
        dot(K, x, 31, hi ? 1 : 0.6, hi ? pen.accent : pen.ink, pp)
        ln(K, [[x, up ? 29 : 33], [x, up ? 22 : 40]], { r: E.out(pp), color: pen.soft })
        labIn(K, pp, s, x, up ? 18 : 44, 3.8, { acc: hi }, up ? 'rise' : 'fade')
      })
      break
    }
    case 'aCrown': {
      // 一块金条 → 皇冠：金条线框淡出、皇冠线框画出来
      const m = E.inOut(c01(p * 1.3 - 0.2))
      c.save(); c.globalAlpha *= 1 - m * 0.65
      ln(K, [[14, 42], [36, 42], [32, 34], [18, 34], [14, 42]])
      c.restore()
      labIn(K, seq(K, 0, 3), d.a ?? '', 25, 50, 3.4, {}, 'fade')
      ln(K, [[40, 38], [56, 38]], { r: m, arrow: true, color: pen.soft })
      crown(K, 62, 46, 28, 18, m)
      if (still) dot(K, 62 + 28 * ((t * 0.3) % 1), 46 - 18 * 0.18, 0.5, pen.accent, 0.8)
      labIn(K, seq(K, 2, 3), d.b ?? '', 76, 54, 3.6, { acc: true }, 'fade')
      break
    }
    case 'aSuspect': {
      const N = nums(d, def)
      const L = its(d, def, 2)
      crown(K, 10, 46, 32, 20, E.out(c01(p * 1.5)))
      const tot = Math.max(1, (N[0] ?? 80) + (N[1] ?? 20))
      const w0 = (60 * (N[0] ?? 80)) / tot
      const pp = E.out(c01(p * 1.3 - 0.3))
      ln(K, rect(48, 28, 44, 7), { r: pp, color: pen.soft })
      K.pen.box(K.c, { x: K.a.x + 48 * K.k, y: K.a.y + 28 * K.k, w: (44 * w0) / 60 * pp * K.k, h: 7 * K.k }, K.u, { fill: 'accent', r: 0 })
      // 掺进去的那一截：虚线框，轻轻闪
      const blink = still ? 0.45 + 0.4 * Math.sin(t * 3) : 0.6
      c.save(); c.globalAlpha *= blink
      ln(K, rect(48 + (44 * w0) / 60, 28, 44 - (44 * w0) / 60, 7), { r: pp, color: pen.ink, dash: true })
      c.restore()
      labIn(K, seq(K, 1, 3), L[0] ?? '', 48 + (22 * w0) / 60, 42, 3.4, { acc: true }, 'fade')
      labIn(K, seq(K, 2, 3), L[1] ?? '', 48 + (44 * w0) / 60 + (44 - (44 * w0) / 60) / 2, 42, 3.4, {}, 'fade')
      break
    }
    case 'aRule': {
      crown(K, 36, 40, 28, 18, E.out(c01(p * 1.5)))
      // 锤子：一根柄、一个头，慢慢靠近，被一个圆圈斜杠拦住
      const hx = still ? 76 + Math.sin(t * 2) * 1.5 : lerp(90, 76, E.out(p))
      ln(K, [[hx, 16], [hx + 10, 30]], { color: pen.sub })
      ln(K, rect(hx - 4, 12, 8, 5), { color: pen.sub })
      ln(K, arc(80, 22, 9, 9), { r: E.out(c01(p * 1.4 - 0.4)), color: pen.accent })
      ln(K, [[74, 28], [86, 16]], { r: E.out(c01(p * 1.4 - 0.5)), color: pen.accent })
      labIn(K, seq(K, 1, 3), d.a ?? '', 50, 50, 4.4, { acc: true }, 'rise')
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 50, 59, 3, { alpha: 0.75 }, 'fade')
      break
    }
    case 'aBath': {
      tub(K, 18, 26, 64, 22)
      // 人（一个圆）慢慢沉下去，水面跟着升，满了溢出两滴
      const sink = still ? 0.7 + 0.3 * (0.5 + 0.5 * Math.sin(t * 0.8)) : E.inOut(c01(p * 1.2))
      const lv = 40 - sink * 11
      water(K, 19, lv, 62, t)
      ln(K, arc(50, 20 + sink * 12, 6, 6), { color: pen.ink })
      if (sink > 0.85) for (let i = 0; i < 2; i++) { const u0 = (t * 0.8 + i * 0.5) % 1; dot(K, i ? 84 : 16, 27 + u0 * 18, 0.6, pen.accent, 1 - u0) }
      labIn(K, seq(K, 1, 3), d.a ?? '', 50, 10, 4, { acc: true }, 'fade')
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 50, 59, 3, { alpha: 0.75 }, 'fade')
      break
    }
    case 'aDisplace': {
      const L = its(d, def, 2)
      // 两块一样高的柱子中间一个等号：排出的水 = 浸入的体积
      L.forEach((s, i) => {
        const pp = seq(K, i, 2, 0.35)
        const x = i ? 64 : 16
        const h = 30 * E.out(pp)
        K.pen.box(K.c, { x: K.a.x + x * K.k, y: K.a.y + (44 - h) * K.k, w: 20 * K.k, h: h * K.k }, K.u, { fill: i ? 'soft' : 'accent', r: 0 })
        labIn(K, pp, s, x + 10, 52, 3.4, { acc: i === 0 }, 'fade')
      })
      const e = E.out(c01(p * 1.5 - 0.5))
      ln(K, [[45, 26], [55, 26]], { r: e, color: pen.accent }); ln(K, [[45, 31], [55, 31]], { r: e, color: pen.accent })
      if (still) { const y = 14 + Math.sin(t * 2) * 0.6; ln(K, [[16, y], [84, y]], { color: pen.soft, dash: true }) }
      break
    }
    case 'aEureka': {
      const pp = E.out(c01(p * 1.4))
      for (let i = 0; i < 16; i++) {
        const an = (i / 16) * TAU + (still ? t * 0.1 : 0)
        const r0 = 16 * pp, r1 = (20 + (i % 2) * 5) * pp
        ln(K, [[50 + Math.cos(an) * r0 * 1.6, 28 + Math.sin(an) * r0], [50 + Math.cos(an) * r1 * 1.6, 28 + Math.sin(an) * r1]], { color: i % 2 ? pen.soft : pen.accent })
      }
      labIn(K, c01(p * 1.6), d.a ?? '', 50, 28, 11, { kind: 'big', acc: true }, 'rise')
      labIn(K, seq(K, 2, 3), d.b ?? '', 50, 52, 3.6, {}, 'fade')
      break
    }
    case 'aDensity': {
      // 密度 = 质量 / 体积：分数线画出来，上下两个词落进去
      labIn(K, seq(K, 0, 3), d.note ?? '', 20, 30, 7, { kind: 'big', acc: true }, 'fade')
      labIn(K, seq(K, 0, 3), '=', 36, 30, 6, { kind: 'big' }, 'fade')
      ln(K, [[44, 31], [86, 31]], { r: E.out(c01(p * 1.5 - 0.2)) })
      labIn(K, seq(K, 1, 3), d.a ?? '', 65, 22, 6, { kind: 'big' }, 'rise')
      labIn(K, seq(K, 2, 3), d.b ?? '', 65, 41, 6, { kind: 'big' }, 'fade')
      if (still) ln(K, [[44, 33.5], [44 + 42 * ((t * 0.25) % 1), 33.5]], { color: pen.soft })
      break
    }
    case 'aGoldSilver': {
      const L = its(d, def, 3)
      const N = nums(d, def)
      const mx = Math.max(1, ...N)
      L.forEach((s, i) => {
        const pp = seq(K, i, L.length, 0.3)
        const y = 16 + i * 18
        const w = 60 * ((N[i] ?? 0) / mx) * E.out(pp)
        labIn(K, pp, s, 12, y, 3.8, { acc: i === 0 }, 'fade')
        ln(K, rect(24, y - 3, 60, 6), { r: E.out(pp), color: pen.soft })
        if (w > 0.2) K.pen.box(K.c, { x: K.a.x + 24 * K.k, y: K.a.y + (y - 3) * K.k, w: w * K.k, h: 6 * K.k }, K.u, { fill: i ? 'soft' : 'accent', r: 0 })
        labIn(K, c01(pp * 1.4 - 0.4), fmt((N[i] ?? 0) * E.out(pp)), 92, y, 4.6, { kind: 'big', acc: i === 0 }, 'fade')
      })
      break
    }
    case 'aSameShape': {
      // 两顶一样的皇冠，中间一个等号；底下「V = V」
      crown(K, 10, 38, 26, 16, E.out(seq(K, 0, 3)))
      crown(K, 64, 38, 26, 16, E.out(seq(K, 1, 3)))
      if (still) { c.save(); c.globalAlpha *= 0.4 + 0.3 * Math.sin(t * 2); ln(K, [[23, 44], [77, 44]], { color: pen.soft, dash: true }); c.restore() }
      labIn(K, seq(K, 1, 3), '=', 50, 30, 6, { kind: 'big', acc: true }, 'fade')
      labIn(K, seq(K, 0, 3), d.a ?? '', 23, 52, 3.4, {}, 'fade')
      labIn(K, seq(K, 2, 3), d.b ?? '', 77, 52, 3.4, { acc: true }, 'fade')
      break
    }
    case 'aSteps': {
      const L = its(d, def, 4)
      const n = L.length
      L.forEach((s, i) => {
        const pp = seq(K, i, n, 0.3)
        const x = 14 + (72 * i) / Math.max(1, n - 1)
        const hi = still && Math.floor(t * 0.9) % n === i
        ln(K, arc(x, 26, 7, 7), { r: E.out(pp), color: hi ? pen.accent : pen.sub })
        lab(K, String(i + 1), x, 26, 5, { kind: 'big', acc: hi, alpha: pp })
        labIn(K, pp, s, x, 42, 3.8, { acc: hi }, 'fade')
        if (i < n - 1) ln(K, [[x + 9, 26], [x + (72 / Math.max(1, n - 1)) - 9, 26]], { r: E.out(c01(pp * 1.4 - 0.4)), arrow: true, color: pen.soft })
      })
      break
    }
    case 'aIrregular': {
      const L = its(d, def, 3)
      // 盒子：长宽高三条尺寸线；球：半径；皇冠：一个问号
      const p0 = E.out(seq(K, 0, 3)), p1 = E.out(seq(K, 1, 3)), p2 = E.out(seq(K, 2, 3))
      ln(K, [[8, 40], [26, 40], [26, 26], [8, 26], [8, 40]], { r: p0 }); ln(K, [[8, 26], [13, 21], [31, 21], [26, 26]], { r: p0 }); ln(K, [[31, 21], [31, 35], [26, 40]], { r: p0 })
      ln(K, arc(50, 32, 9, 9), { r: p1 }); ln(K, [[50, 32], [59, 32]], { r: p1, color: pen.accent })
      crown(K, 70, 41, 22, 16, p2)
      lab(K, '？', 81, 22, 6, { kind: 'big', acc: true, alpha: p2 * (still ? 0.6 + 0.4 * Math.sin(t * 2.5) : 1) })
      L.forEach((s, i) => labIn(K, seq(K, i, 3), s, [18, 50, 81][i]!, 49, 3.4, { acc: i === 2 }, 'fade'))
      if (d.note) labIn(K, c01(p * 1.4 - 0.4), d.note, 50, 59, 3, { alpha: 0.75 }, 'fade')
      break
    }
    case 'aBathCrown': {
      // 一个水槽 + 刻度；皇冠沉下去，水面升起，刻度上亮一段
      ln(K, [[26, 14], [26, 52], [74, 52], [74, 14]])
      for (let i = 0; i <= 8; i++) ln(K, [[74, 52 - i * 4.5], [77, 52 - i * 4.5]], { color: pen.soft })
      const sink = still ? 1 : E.inOut(c01(p * 1.2))
      const lv = 36 - sink * 6
      water(K, 26, lv, 48, t)
      crown(K, 40, 30 + sink * 18, 20, 12)
      ln(K, [[79, 36], [79, lv]], { color: pen.accent, w: 2 })
      labIn(K, seq(K, 1, 3), d.a ?? '', 50, 7, 4, { acc: true }, 'fade')
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 50, 59, 3, { alpha: 0.75 }, 'fade')
      break
    }
    case 'aMeasure': {
      // 量杯：刻度、水往上走，数字跟着跳
      const v0 = nums(d, def)[0] ?? 64
      ln(K, [[36, 8], [36, 54], [60, 54], [60, 8]])
      for (let i = 0; i <= 10; i++) ln(K, [[36, 54 - i * 4.4], [i % 5 === 0 ? 42 : 39, 54 - i * 4.4]], { color: pen.soft })
      const pp = E.out(c01(p * 1.2))
      const lv = 54 - 44 * (v0 / 100) * pp
      water(K, 36, lv, 24, t)
      labIn(K, c01(p * 2), fmt(v0 * pp), 76, 26, 12, { kind: 'big', acc: true }, 'fade')
      labIn(K, c01(p * 2), d.unit ?? '', 76, 38, 3.6, {}, 'fade')
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 76, 48, 3, { alpha: 0.75 }, 'fade')
      break
    }
    case 'aVerdict': {
      labIn(K, seq(K, 0, 3), d.a ?? '', 22, 26, 4.4, {}, 'fade')
      labIn(K, seq(K, 1, 3), '<', 50, 26, 10, { kind: 'big', acc: true }, 'rise')
      labIn(K, seq(K, 1, 3), d.b ?? '', 78, 26, 4.4, {}, 'fade')
      // 印章：一个细圆圈转一圈慢慢定住
      const sp = c01(p * 1.4 - 0.5)
      if (sp > 0) {
        const rot = (1 - E.out(sp)) * 1.4 + (still ? Math.sin(t) * 0.03 : 0)
        const [sx, sy] = [K.a.x + 50 * K.k, K.a.y + 48 * K.k]
        c.save(); c.translate(sx, sy); c.rotate(rot); c.translate(-sx, -sy)
        ln(K, arc(50, 48, 9, 9), { r: E.out(sp), color: pen.accent })
        lab(K, d.note ?? '', 50, 48, 3.2, { acc: true, alpha: sp })
        c.restore()
      }
      break
    }
    case 'aPrinciple': {
      // 原理名 + 细线；下面一个小示意：物体放进水里、水面上升的箭头
      labIn(K, c01(p * 1.4), d.a ?? '', 50, 16, 6.4, { kind: 'big' }, 'wipe')
      ln(K, [[22, 24], [78, 24]], { r: E.out(c01(p * 1.6 - 0.4)), color: pen.accent })
      ln(K, [[36, 32], [36, 52], [64, 52], [64, 32]], { r: E.out(seq(K, 1, 3)), color: pen.sub })
      const lv = 44 - (still ? 3 + Math.sin(t * 1.4) * 0.5 : 3 * E.out(seq(K, 2, 3)))
      water(K, 36, lv, 28, t)
      ln(K, rect(45, 42, 10, 8), { r: E.out(seq(K, 2, 3)) })
      ln(K, [[70, 46], [70, 38]], { r: E.out(seq(K, 2, 3)), color: pen.accent, arrow: true })
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 50, 60, 3.2, { alpha: 0.8 }, 'fade')
      break
    }
    case 'aScale': {
      const L = its(d, def, 2)
      // 天平两边一样重：先晃两下，再停平
      const tilt = still ? Math.sin(t * 1.6) * 0.015 : (1 - E.out(p)) * Math.sin(p * 14) * 0.2
      ln(K, [[50, 16], [50, 52]], { r: E.out(c01(p * 2)) }); ln(K, [[42, 52], [58, 52]])
      const ax = Math.cos(tilt) * 28, ay = Math.sin(tilt) * 28
      ln(K, [[50 - ax, 18 - ay], [50 + ax, 18 + ay]], { color: pen.accent })
        ;[[50 - ax, 18 - ay], [50 + ax, 18 + ay]].forEach(([x, y], i) => {
          ln(K, [[x!, y!], [x! - 8, y! + 14]], { color: pen.soft }); ln(K, [[x!, y!], [x! + 8, y! + 14]], { color: pen.soft })
          ln(K, [[x! - 9, y! + 14], [x! + 9, y! + 14]])
          if (i === 0) crown(K, x! - 6, y! + 13, 12, 7)
          else ln(K, [[x! - 6, y! + 13], [x! + 6, y! + 13], [x! + 4, y! + 9], [x! - 4, y! + 9], [x! - 6, y! + 13]])
          labIn(K, seq(K, i, 2, 0.3), L[i] ?? '', x!, y! + 21, 3.2, { acc: i === 0 }, 'fade')
        })
      break
    }
    case 'aIdea': {
      // 灯泡：细线画出来，停稳后一圈淡光一呼一吸
      const pp = E.out(c01(p * 1.4))
      ln(K, arc(36, 24, 10, 10, Math.PI * 0.75, Math.PI * 2.25), { r: pp })
      ln(K, [[29, 31], [31, 38], [41, 38], [43, 31]], { r: pp })
      ln(K, [[31, 41], [41, 41]], { r: pp, color: pen.sub }); ln(K, [[32, 44], [40, 44]], { r: pp, color: pen.sub })
      ln(K, [[33, 30], [36, 24], [39, 30]], { r: pp, color: pen.accent })
      if (still) { const k = 13 + 2 * Math.sin(t * 2); c.save(); c.globalAlpha *= 0.5; ln(K, arc(36, 24, k, k), { color: pen.accent }); c.restore() }
      labIn(K, seq(K, 1, 3), d.a ?? '', 72, 24, 5, { kind: 'big' }, 'rise')
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 72, 36, 3.4, { acc: true }, 'fade')
      break
    }
  }
  c.restore()
}
