/**
 * 叙事排版 风格5 的 MG 演示：按 TED-Ed《Why are manhole covers round》字幕做（定宽曲线、鲁洛三角形、井盖）。
 * 素净版规则：透明背景、没有底板；细线 + 淡色填充。
 */
import { c01, E, lerp, type Box, type Ctx, type DemoData, type Geo, type Pen } from './pushKit'
import { arc, dot, fillPoly, fmt, its, lab, labIn, ln, nums, rect, seq, startDemo, TAU, type K, type V } from './premiumMg'

export const MG5_KINDS = [
  'rCover', 'rRoll', 'rSquareLines', 'rCircleLines', 'rWidth', 'rBuild', 'rReuleauxLines', 'rWheel', 'rDrill', 'rOdd',
  'rBarbier', 'rSamePerim', 'rArea', 'rInfinite', 'rTetra', 'rSlide', 'rSquareFall', 'rNoFall', 'rSpot', 'rDefine'
] as const
export type Mg5Kind = (typeof MG5_KINDS)[number]
const SET: ReadonlySet<string> = new Set(MG5_KINDS)
export const isMg5 = (k: string): k is Mg5Kind => SET.has(k)

export const MG5_DEFAULTS: Record<Mg5Kind, DemoData> = {
  rCover: { a: '为什么井盖是圆的？' },
  rRoll: { a: '容易滚动', b: '好对齐' },
  rSquareLines: { a: '正方形', note: '转起来，两条线被推开' },
  rCircleLines: { a: '圆', note: '怎么转，距离都不变' },
  rWidth: { a: '宽度 = 直径', note: '定宽曲线' },
  rBuild: { title: '鲁洛三角形的画法', items: ['等边三角形', '以顶点为圆心画弧', '三段弧围起来'] },
  rReuleauxLines: { a: '鲁洛三角形', note: '也是定宽' },
  rWheel: { a: '当轮子', note: '木板一直是平的' },
  rDrill: { a: '钻出方孔', note: '轨迹是圆角正方形' },
  rOdd: { items: ['3 条边', '5 条边', '7 条边'], note: '奇数条边都行' },
  rBarbier: { a: '周长 = π × 直径', note: '巴比尔定理' },
  rSamePerim: { a: '宽度相同', b: '周长相同' },
  rArea: { title: '宽度都是 10 时的面积', items: ['鲁洛三角形', '圆'], nums: [70.5, 78.5] },
  rInfinite: { a: '圆', note: '无数条边的鲁洛多边形' },
  rTetra: { a: '鲁洛四面体', note: '定宽的立体' },
  rSlide: { a: '像弹珠一样', note: '板子一直平平地滑' },
  rSquareFall: { a: '方井盖', note: '斜过来就掉下去' },
  rNoFall: { a: '圆井盖', note: '哪个方向都掉不下去' },
  rSpot: { a: '留意身边', note: '说不定有鲁洛三角形的井盖' },
  rDefine: { a: '定宽曲线', note: '在两条平行线之间怎么转，宽度都一样' }
}

/** 鲁洛三角形的轮廓（中心 x,y，宽 w，转角 rot） */
function reuleaux(x: number, y: number, w: number, rot: number, n = 3): V[] {
  const R = w / (2 * Math.cos(Math.PI / (2 * n)))
  const verts: V[] = Array.from({ length: n }, (_, i) => { const a = rot + (i / n) * TAU - Math.PI / 2; return [x + Math.cos(a) * R, y + Math.sin(a) * R] })
  const out: V[] = []
  for (let i = 0; i < n; i++) {
    const c0 = verts[(i + Math.floor(n / 2) + 1) % n]!
    const a0 = verts[i]!, a1 = verts[(i + 1) % n]!
    const s0 = Math.atan2(a0[1] - c0[1], a0[0] - c0[0])
    let s1 = Math.atan2(a1[1] - c0[1], a1[0] - c0[0])
    while (s1 < s0) s1 += TAU
    if (s1 - s0 > Math.PI) s1 -= TAU
    for (let k = 0; k <= 12; k++) { const a = s0 + ((s1 - s0) * k) / 12; out.push([c0[0] + Math.cos(a) * w, c0[1] + Math.sin(a) * w]) }
  }
  out.push(out[0]!)
  return out
}
const extent = (pts: V[]): { minY: number; maxY: number; minX: number; maxX: number } => ({ minY: Math.min(...pts.map((q) => q[1])), maxY: Math.max(...pts.map((q) => q[1])), minX: Math.min(...pts.map((q) => q[0])), maxX: Math.max(...pts.map((q) => q[0])) })
function square(x: number, y: number, w: number, rot: number): V[] {
  const r = w / Math.SQRT2
  return [0, 1, 2, 3, 0].map((i) => { const a = rot + Math.PI / 4 + (i * Math.PI) / 2; return [x + Math.cos(a) * r, y + Math.sin(a) * r] as V })
}
/** 两条水平线夹着一个形状：线贴着形状的最上、最下 */
function between(K: K, pts: V[], x0: number, x1: number, col: string): void {
  const e = extent(pts)
  ln(K, [[x0, e.minY], [x1, e.minY]], { color: col }); ln(K, [[x0, e.maxY], [x1, e.maxY]], { color: col })
}

export function drawMg5(c: Ctx, kind: Mg5Kind, b0: Box, d0: DemoData, p: number, t: number, pen: Pen, g: Geo): void {
  const def = MG5_DEFAULTS[kind]
  const { K, d } = startDemo(c, b0, d0, def, p, t, pen, g)
  const still = p >= 1
  const spin = still ? t * 0.6 : p * 2
  c.save()
  switch (kind) {
    case 'rCover': {
      // 井盖：外圈 + 内圈 + 一格格的防滑纹
      const pp = E.out(c01(p * 1.4))
      ln(K, arc(34, 30, 20, 20), { r: pp }); ln(K, arc(34, 30, 17, 17), { r: pp, color: pen.soft })
      for (let i = -3; i <= 3; i++) {
        const half = Math.sqrt(Math.max(0, 17 * 17 - (i * 5) ** 2))
        ln(K, [[34 + i * 5, 30 - half], [34 + i * 5, 30 + half]], { r: c01(pp * 1.4 - 0.4), color: pen.soft })
      }
      lab(K, '？', 34, 30, 8, { kind: 'big', acc: true, alpha: c01(p * 1.6 - 0.6) * (still ? 0.6 + 0.4 * Math.sin(t * 2) : 1) })
      labIn(K, seq(K, 1, 2), d.a ?? '', 74, 30, 4.6, {}, 'fade')
      break
    }
    case 'rRoll': {
      ln(K, [[6, 44], [94, 44]], { r: E.out(c01(p * 1.5)), color: pen.soft })
      const x = 14 + ((still ? t * 0.25 : p * 0.3) % 1) * 72
      const an = (x / 8) % TAU
      ln(K, arc(x, 36, 8, 8)); ln(K, [[x, 36], [x + Math.cos(an) * 8, 36 + Math.sin(an) * 8]], { color: pen.accent })
      labIn(K, seq(K, 1, 3), d.a ?? '', 30, 54, 3.8, {}, 'fade')
      labIn(K, seq(K, 2, 3), d.b ?? '', 70, 54, 3.8, { acc: true }, 'fade')
      break
    }
    case 'rSquareLines': {
      const sq = square(50, 30, 22, spin)
      ln(K, sq, { r: E.out(c01(p * 1.5)) })
      between(K, sq, 16, 84, pen.accent)
      const e = extent(sq)
      ln(K, [[90, e.minY], [90, e.maxY]], { color: pen.soft, arrow: true }); ln(K, [[90, e.maxY], [90, e.minY]], { color: pen.soft, arrow: true })
      labIn(K, seq(K, 1, 3), d.a ?? '', 10, 10, 3.6, { align: 'left' }, 'fade')
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 50, 59, 3, { alpha: 0.8 }, 'fade')
      break
    }
    case 'rCircleLines': {
      ln(K, arc(50, 30, 13, 13), { r: E.out(c01(p * 1.5)) })
      ln(K, [[50, 30], [50 + Math.cos(spin) * 13, 30 + Math.sin(spin) * 13]], { color: pen.accent })
      ln(K, [[16, 17], [84, 17]], { color: pen.accent }); ln(K, [[16, 43], [84, 43]], { color: pen.accent })
      labIn(K, seq(K, 1, 3), d.a ?? '', 10, 10, 3.6, { align: 'left' }, 'fade')
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 50, 55, 3.2, { alpha: 0.8 }, 'fade')
      break
    }
    case 'rWidth': {
      ln(K, arc(34, 30, 16, 16), { r: E.out(c01(p * 1.4)) })
      // 几条不同方向的直径，一条条亮起来，长度都一样
      for (let i = 0; i < 4; i++) {
        const an = (i / 4) * Math.PI + (still ? t * 0.3 : 0)
        const pp = seq(K, i, 4, 0.2)
        ln(K, [[34 - Math.cos(an) * 16, 30 - Math.sin(an) * 16], [34 + Math.cos(an) * 16, 30 + Math.sin(an) * 16]], { r: E.out(pp), color: i ? pen.soft : pen.accent })
      }
      labIn(K, seq(K, 3, 4), d.a ?? '', 74, 26, 4.8, { kind: 'big', acc: true }, 'rise')
      if (d.note) labIn(K, seq(K, 3, 4), d.note, 74, 38, 3.4, {}, 'fade')
      break
    }
    case 'rBuild': {
      const L = its(d, def, 3)
      const w = 26
      const R = w / Math.sqrt(3)
      const vs: V[] = [0, 1, 2].map((i) => { const a = -Math.PI / 2 + (i * TAU) / 3; return [30 + Math.cos(a) * R, 34 + Math.sin(a) * R] })
      ln(K, [...vs, vs[0]!], { r: E.out(seq(K, 0, 3, 0.3)), color: pen.soft })
      const rl = reuleaux(30, 34, w, 0)
      const arcN = Math.floor(rl.length / 3)
      for (let i = 0; i < 3; i++) {
        const pp = seq(K, i, 3, 0.3)
        ln(K, rl.slice(i * arcN, (i + 1) * arcN + 1), { r: E.out(c01(pp * 1.4 - 0.3)), color: pen.accent, w: 1.4 })
        dot(K, vs[(i + 2) % 3]![0], vs[(i + 2) % 3]![1], 0.7, pen.ink, pp)
      }
      if (still) fillPoly(K, rl, pen.accent, 0.08 + 0.04 * Math.sin(t * 2))
      L.forEach((s, i) => labIn(K, seq(K, i, 3, 0.3), `${i + 1}  ${s}`, 60, 20 + i * 12, 3.6, { align: 'left', acc: i === 2 }, 'left'))
      break
    }
    case 'rReuleauxLines': {
      const rl = reuleaux(50, 30, 26, spin)
      ln(K, rl, { r: E.out(c01(p * 1.5)), color: pen.accent })
      between(K, rl, 16, 84, pen.soft)
      labIn(K, seq(K, 1, 3), d.a ?? '', 10, 10, 3.6, { align: 'left' }, 'fade')
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 50, 59, 3.2, { acc: true }, 'fade')
      break
    }
    case 'rWheel': {
      // 两个鲁洛轮子托着一块板：轮子在转，板子一直是平的
      const base = 50
      const w = 16
      const xs = [30, 70]
      let top = Infinity
      xs.forEach((x) => { const rl = reuleaux(x, 0, w, spin); const e = extent(rl); const dy = base - e.maxY; ln(K, rl.map(([a, b]) => [a, b + dy] as V), { color: pen.accent }); top = Math.min(top, e.minY + dy) })
      ln(K, [[6, base], [94, base]], { color: pen.soft })
      ln(K, rect(18, top - 3, 64, 3), { r: E.out(c01(p * 1.4)) })
      labIn(K, seq(K, 1, 3), d.a ?? '', 50, 10, 4, { acc: true }, 'fade')
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 50, 59, 3, { alpha: 0.8 }, 'fade')
      break
    }
    case 'rDrill': {
      // 鲁洛三角形一边转、一边让中心走小圈，留下圆角正方形的轨迹
      const w = 22
      ln(K, rect(39, 19, 22, 22), { color: pen.soft, dash: true })
      const a = still ? t * 0.8 : p * TAU
      ln(K, reuleaux(50 + Math.cos(-a * 2) * 1.2, 30 + Math.sin(-a * 2) * 1.2, w, a), { color: pen.accent })
      labIn(K, seq(K, 1, 3), d.a ?? '', 82, 24, 4, { acc: true }, 'fade')
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 82, 34, 3, { alpha: 0.8 }, 'fade')
      break
    }
    case 'rOdd': {
      const L = its(d, def, 3)
        ;[3, 5, 7].forEach((n, i) => {
          const pp = seq(K, i, 3, 0.3)
          const x = 18 + i * 32
          ln(K, reuleaux(x, 28, 20, still ? t * 0.3 * (i % 2 ? -1 : 1) : 0, n), { r: E.out(pp), color: i === 0 ? pen.accent : pen.ink })
          labIn(K, pp, L[i] ?? `${n} 条边`, x, 46, 3.6, {}, 'fade')
        })
      if (d.note) labIn(K, seq(K, 3, 4), d.note, 50, 57, 3.2, { acc: true }, 'fade')
      break
    }
    case 'rBarbier': {
      ln(K, arc(20, 26, 11, 11), { r: E.out(seq(K, 0, 3)) })
      ln(K, reuleaux(46, 26, 22, still ? t * 0.3 : 0), { r: E.out(seq(K, 1, 3)), color: pen.accent })
      // 一条线从轮廓上展开成直线：周长
      const pp = E.out(c01(p * 1.4 - 0.5))
      ln(K, [[64, 26], [64 + 28 * pp, 26]], { color: pen.accent, w: 1.6 })
      labIn(K, seq(K, 2, 3), d.a ?? '', 50, 46, 5, { kind: 'big' }, 'rise')
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 50, 56, 3.2, { alpha: 0.8 }, 'fade')
      break
    }
    case 'rSamePerim': {
      // 三种同宽的形状排一行，上面一条括线（宽度），下面同长的线（周长）
      const shapes = [arc(20, 28, 10, 10), reuleaux(50, 28, 20, 0), reuleaux(80, 28, 20, 0.3, 5)]
      shapes.forEach((s, i) => ln(K, s, { r: E.out(seq(K, i, 3, 0.25)), color: i === 1 ? pen.accent : pen.ink }))
      for (let i = 0; i < 3; i++) { const x = 20 + i * 30; const pp = E.out(c01(p * 1.4 - 0.5 - i * 0.05)); ln(K, [[x - 10, 46], [x - 10 + 20 * pp, 46]], { color: pen.accent }) }
      labIn(K, seq(K, 1, 3), d.a ?? '', 50, 10, 3.6, {}, 'fade')
      labIn(K, seq(K, 2, 3), d.b ?? '', 50, 55, 3.8, { acc: true }, 'fade')
      if (still) dot(K, 10 + 80 * ((t * 0.3) % 1), 46, 0.6, pen.accent)
      break
    }
    case 'rArea': {
      const L = its(d, def, 2)
      const N = nums(d, def)
      const mx = Math.max(1, ...N)
      fillPoly(K, reuleaux(22, 22, 20, 0), pen.accent, 0.18 * E.out(seq(K, 0, 2, 0.4)))
      ln(K, reuleaux(22, 22, 20, 0), { r: E.out(seq(K, 0, 2, 0.4)) })
      fillPoly(K, arc(22, 48, 10, 10), pen.ink, 0.1 * E.out(seq(K, 1, 2, 0.4)))
      ln(K, arc(22, 48, 10, 10), { r: E.out(seq(K, 1, 2, 0.4)) })
      L.forEach((s, i) => {
        const pp = seq(K, i, 2, 0.4)
        const y = i ? 48 : 22
        const w = 44 * ((N[i] ?? 0) / mx) * E.out(pp)
        labIn(K, pp, s, 40, y - 6, 3.2, { align: 'left' }, 'fade')
        ln(K, [[40, y], [40 + w, y]], { color: i ? pen.ink : pen.accent, w: 2 })
        labIn(K, c01(pp * 1.4 - 0.4), fmt((N[i] ?? 0) * E.out(pp)), 92, y, 4, { kind: 'big', acc: i === 1 }, 'fade')
      })
      break
    }
    case 'rInfinite': {
      // 边数 3 → 5 → 7 → … 越来越多，最后就是圆
      const steps = [3, 5, 7, 9, 13, 21]
      const k = still ? Math.floor(t * 0.8) % (steps.length + 1) : Math.min(steps.length, Math.floor(p * steps.length))
      const pts = k >= steps.length ? arc(32, 30, 15, 15) : reuleaux(32, 30, 30, 0, steps[k]!)
      ln(K, pts, { color: pen.accent, w: 1.4 })
      lab(K, k >= steps.length ? '∞' : String(steps[k]), 32, 30, 5, { kind: 'big', alpha: 0.8 })
      labIn(K, seq(K, 1, 3), d.a ?? '', 74, 24, 6, { kind: 'big' }, 'rise')
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 74, 36, 3, { acc: true }, 'fade')
      break
    }
    case 'rTetra': {
      // 四面体线框转一转，每条边鼓成一点弧（示意鲁洛四面体）
      const a = still ? t * 0.5 : p * 2
      const P3 = [[0, -1, 0], [0.94, 0.33, 0], [-0.47, 0.33, 0.82], [-0.47, 0.33, -0.82]].map(([x, y, z]) => { const cx = x! * Math.cos(a) - z! * Math.sin(a); return [32 + cx * 16, 30 + y! * 16] as V })
      const edges = [[0, 1], [0, 2], [0, 3], [1, 2], [2, 3], [3, 1]]
      edges.forEach(([i, j], n) => {
        const A = P3[i!]!, B = P3[j!]!
        const mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2
        const ox = (mx - 32) * 0.18, oy = (my - 30) * 0.18
        const pts: V[] = Array.from({ length: 11 }, (_, k2) => { const u0 = k2 / 10; const bend = Math.sin(u0 * Math.PI); return [lerp(A[0], B[0], u0) + ox * bend, lerp(A[1], B[1], u0) + oy * bend] })
        ln(K, pts, { r: E.out(seq(K, n, 6, 0.1)), color: n < 3 ? pen.accent : pen.ink })
      })
      labIn(K, seq(K, 4, 6), d.a ?? '', 74, 24, 5, { kind: 'big' }, 'rise')
      if (d.note) labIn(K, seq(K, 5, 6), d.note, 74, 36, 3.2, { acc: true }, 'fade')
      break
    }
    case 'rSlide': {
      // 一排小鲁洛形状在地上滚，板子从上面滑过去，始终是平的
      const off = still ? (t * 6) % 12 : 0
      let top = Infinity
      for (let i = 0; i < 8; i++) { const x = 8 + i * 12 - off; if (x < 4 || x > 96) continue; const rl = reuleaux(0, 0, 8, x * 0.4); const e = extent(rl); const dy = 48 - e.maxY; ln(K, rl.map(([u0, v0]) => [u0 + x, v0 + dy] as V), { color: pen.soft }); top = Math.min(top, e.minY + dy) }
      ln(K, [[4, 48], [96, 48]], { color: pen.sub })
      ln(K, rect(30, (Number.isFinite(top) ? top : 40) - 3, 40, 3), { r: E.out(c01(p * 1.4)), color: pen.accent })
      labIn(K, seq(K, 1, 3), d.a ?? '', 50, 12, 4, {}, 'fade')
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 50, 22, 3.2, { acc: true }, 'fade')
      break
    }
    case 'rSquareFall': {
      // 方孔上面一块方盖：转到对角线方向，盖子短的那边对着孔的长对角线，掉下去
      ln(K, [[10, 28], [36, 28]], { color: pen.sub }); ln(K, [[64, 28], [90, 28]], { color: pen.sub })
      ln(K, [[36, 28], [36, 50]], { color: pen.soft }); ln(K, [[64, 28], [64, 50]], { color: pen.soft })
      const ph = still ? (t * 0.35) % 1 : E.inOut(p) * 0.6
      const rot = Math.min(1, ph / 0.4) * (Math.PI / 2)
      const fall = c01((ph - 0.45) / 0.4)
      const cy = lerp(24, 56, E.in(fall))
      // 侧视：盖子是一条线，转起来变短
      const half = 16 * Math.abs(Math.cos(rot)) + 2
      ln(K, [[50 - half, cy], [50 + half, cy]], { color: pen.accent, w: 2 })
      labIn(K, seq(K, 1, 3), d.a ?? '', 22, 12, 3.8, {}, 'fade')
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 78, 12, 3, { acc: true }, 'fade')
      break
    }
    case 'rNoFall': {
      ln(K, [[10, 28], [36, 28]], { color: pen.sub }); ln(K, [[64, 28], [90, 28]], { color: pen.sub })
      ln(K, [[36, 28], [36, 50]], { color: pen.soft }); ln(K, [[64, 28], [64, 50]], { color: pen.soft })
      // 圆盖怎么转都比孔宽一点：转到哪都架在两边上
      const rot = still ? t * 0.9 : p * 3
      const half = 16 + Math.sin(rot) * 0.0
      ln(K, [[50 - half, 26], [50 + half, 26]], { color: pen.accent, w: 2 })
      ln(K, arc(50, 14, 6, 2.2), { color: pen.soft })
      ln(K, [[50 + Math.cos(rot) * 6, 14 + Math.sin(rot) * 2.2], [50, 14]], { color: pen.accent })
      labIn(K, seq(K, 1, 3), d.a ?? '', 22, 12, 3.8, {}, 'fade')
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 50, 58, 3.2, { acc: true }, 'fade')
      break
    }
    case 'rSpot': {
      // 一小块街区：几条路，路口有一个鲁洛三角形的井盖在闪
      const pp = E.out(c01(p * 1.4))
      ln(K, [[6, 20], [94, 20]], { r: pp, color: pen.soft }); ln(K, [[6, 44], [94, 44]], { r: pp, color: pen.soft })
      ln(K, [[30, 6], [30, 58]], { r: pp, color: pen.soft }); ln(K, [[70, 6], [70, 58]], { r: pp, color: pen.soft })
        ;[[30, 20], [70, 44], [30, 44]].forEach(([x, y]) => ln(K, arc(x!, y!, 2, 2), { r: pp, color: pen.sub }))
      const blink = still ? 0.5 + 0.5 * Math.sin(t * 3) : c01(p * 1.6 - 0.6)
      ln(K, reuleaux(70, 20, 6, 0), { color: pen.accent })
      ln(K, arc(70, 20, 6 + 2 * blink, 6 + 2 * blink), { color: pen.accent })
      labIn(K, seq(K, 1, 3), d.a ?? '', 50, 32, 4, {}, 'fade')
      if (d.note) labIn(K, seq(K, 2, 3), d.note, 50, 54, 3, { acc: true }, 'fade')
      break
    }
    case 'rDefine': {
      labIn(K, c01(p * 1.4), d.a ?? '', 50, 18, 7, { kind: 'big', acc: true }, 'wipe')
      ln(K, [[30, 27], [70, 27]], { r: E.out(c01(p * 1.5 - 0.3)), color: pen.soft })
      if (d.note) labIn(K, seq(K, 1, 3), d.note, 50, 36, 3.4, {}, 'fade')
      const rl = reuleaux(50, 50, 10, spin)
      ln(K, rl, { r: E.out(seq(K, 2, 3)), color: pen.accent })
      between(K, rl, 36, 64, pen.soft)
      break
    }
  }
  c.restore()
}
