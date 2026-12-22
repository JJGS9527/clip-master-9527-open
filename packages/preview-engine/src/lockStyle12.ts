/**
 * 叙事排版 风格12「瑞士网格」：国际主义排版。所有字靠左、对齐到画面的 12 栏网格；中文用思源黑体最粗 / 最细两档对比，数字和字母用 Anton 窄粗；
 * 只用细线分隔，强调色是一种亮蓝；字从左边「咔」地滑进网格（指数缓动，不弹），出场往右滑走；数字一边进一边数上去。
 * 版面元素是网格自己的：索引号、贴边竖排、通栏细线切开、粗细对比、大数字、坐标十字、排名、2×2 矩阵、字号阶梯、细线串点、直角分叉、四角循环。
 * MG 页是整块克莱因蓝 / 瑞士网格（海报大字、横条排名、模块格、半圆对分、巨型步骤号、两块色面、字叠满版、同心方框）。
 * 规则同风格8：跟踪点锁在正中、主画面上只有字（和对齐用的细线）、只在全屏 MG / 素材进出时硬切。
 */
import { c01, clamp, E, lerp, type Box, type ChipOpt, type Ctx, type DemoData, type Geo, type Pen } from './pushKit'
import { dot, fillPoly, its, lab, labIn, ln, rect, seq, startDemo, type V } from './premiumMg'
import { allBehind, estW, front, headSpan, measure, rowAround, sizeFor, stagger, subParts, subSize, tall, tallRows, topY, zonesOf } from './lockKit'
import { fitSize, type ChestSpec, type Ctx2, type KwDraw, type KwSpec2, type ListSpec2, type Placed2, type SubDraw } from './trackKit'

const NUM = 'Anton'
const HEAVY = (o: ChipOpt = {}): ChipOpt => ({ kind: 'big', align: 'left', weight: 900, spacing: -0.02, ...o })
const LIGHT = (o: ChipOpt = {}): ChipOpt => ({ kind: 'plain', align: 'left', weight: 300, ...o })
/** 网格：画面宽 12 栏，返回第 i 栏左边的 x */
const col = (k: { W: number }, i: number): number => (k.W * Math.round(i)) / 12
/** 滑进网格：从左边 dx 处指数缓动滑到位；出场往右滑走、同时淡掉 */
function snap(c: Ctx, pp: number, q: number, dx: number, draw: () => void): void {
  if (pp <= 0 || q >= 1) return
  c.save()
  c.globalAlpha *= c01(pp * 4) * (1 - E.in(q))
  c.translate(-(1 - E.expo(pp)) * dx + E.in(q) * dx * 0.6, 0)
  draw()
  c.restore()
}
function put(out: Placed2[], k: Ctx2, s: string, x: number, y: number, size: number, o: ChipOpt, pp: number, q: number): void {
  if (!s) return
  out.push(front((c) => { const sz = fitSize(c, k, s, x, y, size, o); snap(c, pp, q, k.S * 0.06, () => void k.pen.chip(c, s, x, y, sz, o)) }))
}
/** 数字一边滑进来一边数上去（不是纯数字就直接画） */
function countUp(out: Placed2[], k: Ctx2, s: string, x: number, y: number, size: number, o: ChipOpt, pp: number, q: number): void {
  const m = s.match(/^(\D*)(\d+)(.*)$/)
  if (!m) { put(out, k, s, x, y, size, o, pp, q); return }
  const n = Number(m[2])
  out.push(front((c) => {
    const v = `${m[1]}${String(Math.round(n * E.out(c01(pp * 1.2)))).padStart(m[2]!.length, '0')}${m[3]}`
    const sz = fitSize(c, k, s, x, y, size, o)
    snap(c, pp, q, k.S * 0.06, () => void k.pen.chip(c, v, x, y, sz, o))
  }))
}
function hair(out: Placed2[], k: Ctx2, pts: V[], pp: number, q: number, o: { color?: string; w?: number } = {}): void {
  out.push(front((c) => {
    if (pp <= 0 || q >= 1) return
    c.save(); c.globalAlpha *= 1 - q
    const [a, b] = [pts[0]!, pts[pts.length - 1]!]
    const n = pts.length
    const e = E.expo(pp)
    if (n === 2) k.pen.line(c, [a, [lerp(a[0], b[0], e), lerp(a[1], b[1], e)]], k.u, { w: o.w ?? 1.2, color: o.color })
    else k.pen.line(c, pts.slice(0, Math.max(2, Math.ceil(n * e))), k.u, { w: o.w ?? 1.2, color: o.color })
    c.restore()
  }))
}
const K = (id: string, name: string, at: 'behind' | 'side', draw: KwDraw): KwSpec2 => (at === 'behind' ? { id, name, at, kind: 'big', ent: 'left', draw: allBehind(draw) } : { id, name, at, kind: 'pairBig', ent: 'left', draw })
const L = (id: string, name: string, zone: 'behind' | 'side' | 'flow', draw: KwDraw): ListSpec2 => ({ id, name, kind: 'sCol', ent: 'left', zone, draw: zone === 'behind' ? allBehind(draw) : draw })
/** 头侧那块按网格对齐：左边从第 1 栏起，右边从脸框外那一栏起 */
function sideGrid(k: Ctx2): { x0: number; x1: number; cy: number; h: number; left: boolean } {
  const zs = zonesOf(k)
  const z = zs.wide
  const x0 = zs.wideLeft ? col(k, 1) * 0.6 : Math.ceil((z.x0 / k.W) * 12) * (k.W / 12)
  return { x0, x1: z.x1, cy: z.cy, h: z.h, left: zs.wideLeft }
}

// ── 关键词 ───────────────────────────────────────────────────────────
const index: KwDraw = (k, w, p, q) => {
  // 索引号：很大的 Anton「01」，下面一道细线，再下面最粗的中文词（靠左）
  const g = sideGrid(k)
  const out: Placed2[] = []
  const a = w[0] ?? ''
  // 词里有数字就用那个数；没有就按意思：问句用「Q」，其余用「→」（不编一个没来由的编号）
  const dm = a.match(/\d+/)
  const num = dm ? dm[0].padStart(2, '0') : /[？?]/.test(a) || /[？?]/.test(w[1] ?? '') ? 'Q' : '→'
  const label = a.replace(/\d+/, '').trim() || a
  const nsz = Math.min(g.h * 0.42, (g.x1 - g.x0) * 0.5)
  const y = g.cy - nsz * 0.25
  countUp(out, k, num, g.x0, y, nsz, HEAVY({ family: NUM, weight: 400, acc: true }), stagger(p, 0, 3), q)
  hair(out, k, [[g.x0, y + nsz * 0.58], [g.x1 - k.S * 0.02, y + nsz * 0.58]], stagger(p, 0.8, 3), q)
  put(out, k, label, g.x0, y + nsz * 0.95, Math.min(nsz * 0.4, sizeFor(label, g.x1 - g.x0, k.S * 0.07)), HEAVY(), stagger(p, 1.4, 3), q)
  if (w[1]) put(out, k, w[1], g.x0, y + nsz * 1.38, nsz * 0.17, LIGHT(), stagger(p, 2, 3), q)
  return out
}
const edge: KwDraw = (k, w, p, q) => {
  // 贴边竖排：一个最粗的词转 90° 贴着画面边竖着放，旁边一行最细的小字横排
  const g = sideGrid(k)
  const out: Placed2[] = []
  const a = w[0] ?? ''
  if (tall(k)) {
    // 竖屏：画面两边贴着脸，不转 90°，在头顶上方 / 胸前那条里横着靠第 1 栏放，小字在下面
    const z = zonesOf(k).wide
    const s2 = Math.min(z.h * 0.55, sizeFor(a, z.w * 0.9, k.S * 0.12, 0.2))
    put(out, k, a, col(k, 1), z.cy - (w[1] ? s2 * 0.2 : 0), s2, HEAVY(), stagger(p, 0, 2), q)
    if (w[1]) put(out, k, w[1], col(k, 1), z.cy + s2 * 0.62, s2 * 0.24, LIGHT({ acc: true }), stagger(p, 1, 2), q)
    return out
  }
  const len = Math.max(1, Array.from(a).length)
  const sz = Math.min((k.H * 0.78) / len, (g.x1 - g.x0) * 0.42, k.S * 0.16)
  const x = g.left ? k.S * 0.05 + sz * 0.55 : k.W - k.S * 0.05 - sz * 0.55
  const pp = stagger(p, 0, 2)
  out.push(front((c) => { snap(c, pp, q, 0, () => { c.save(); c.translate(x, k.H * 0.47); c.rotate(g.left ? -Math.PI / 2 : Math.PI / 2); c.translate(0, -(1 - E.expo(pp)) * sz); k.pen.chip(c, a, 0, 0, sz, HEAVY({ align: 'center' })); c.restore() }) }))
  if (w[1]) put(out, k, w[1], g.left ? x + sz * 0.75 : x - sz * 0.75, k.H * 0.47 + (len * sz) / 2 - sz * 0.2, sz * 0.2, LIGHT({ align: g.left ? 'left' : 'right', acc: true }), stagger(p, 1, 2), q)
  return out
}
const cutLine: KwDraw = (k, w, p, q) => {
  // 通栏细线切开：头顶横一道整宽细线，最粗的词压在线上、靠第 1 栏，线下靠右一行最细的小字
  const z = zonesOf(k).top
  const out: Placed2[] = []
  const a = w[0] ?? ''
  // 词靠第 1 栏、字号按头左边剩下的宽定（头锁在正中，词不压到头后面），细线还是横贯整宽
  const sz = Math.min(z.h * 0.45, sizeFor(a, headSpan(k)[0] - col(k, 1) - k.S * 0.02, k.S * 0.12, 0.2))
  const yl = topY(k, z.y0 + sz * 1.2, k.head.top + k.head.h * 0.15)
  hair(out, k, [[0, yl], [k.W, yl]], stagger(p, 0, 3), q, { w: 1.4 })
  put(out, k, a, col(k, 1), yl - sz * 0.56, sz, HEAVY(), stagger(p, 0.6, 3), q)
  if (w[1]) put(out, k, w[1], col(k, 11), yl + sz * 0.28, sz * 0.22, LIGHT({ align: 'right', acc: true }), stagger(p, 1.4, 3), q)
  return out
}
const weight: KwDraw = (k, w, p, q) => {
  // 粗细对比：一个词前半截最粗、后半截最细（或者两个词一粗一细），叠两行靠左
  const g = sideGrid(k)
  const out: Placed2[] = []
  const a = w[0] ?? ''
  const ch = Array.from(a)
  const [p1, p2] = w[1] ? [a, w[1]] : [ch.slice(0, Math.ceil(ch.length / 2)).join(''), ch.slice(Math.ceil(ch.length / 2)).join('')]
  const sz = Math.min(g.h * 0.26, sizeFor(p1.length > p2.length ? p1 : p2, g.x1 - g.x0, k.S * 0.11, 0.2))
  put(out, k, p1, g.x0, g.cy - sz * 0.55, sz, HEAVY(), stagger(p, 0, 2), q)
  put(out, k, p2, g.x0, g.cy + sz * 0.55, sz, LIGHT({ kind: 'big', weight: 300, acc: true }), stagger(p, 0.7, 2), q)
  return out
}
const bigNum: KwDraw = (k, w, p, q) => {
  // 大数字：Anton 窄粗的大数字（词里的数字，没有就用词本身），右上角一行最细的小标签
  const g = sideGrid(k)
  const out: Placed2[] = []
  const a = w[0] ?? ''
  const num = (a.match(/[\d.]+%?/) ?? [a])[0]!
  const label = a === num ? w[1] ?? '' : a.replace(num, '').trim() || w[1] || ''
  const sz = Math.min(g.h * 0.6, sizeFor(num, (g.x1 - g.x0) * 1.6, k.S * 0.3, 0))
  countUp(out, k, num, g.x0, g.cy, sz, HEAVY({ family: NUM, weight: 400, acc: true }), stagger(p, 0, 2), q)
  put(out, k, label, g.x0, g.cy - sz * 0.62, sz * 0.14, LIGHT(), stagger(p, 0.8, 2), q)
  return out
}
const cross: KwDraw = (k, w, p, q) => {
  // 坐标十字：头侧一个网格交点上画一个细十字，词靠在十字右下，左上一个小坐标「A3」
  const g = sideGrid(k)
  const out: Placed2[] = []
  const a = w[0] ?? ''
  const cx = g.x0 + k.S * 0.02
  const cy = g.cy - g.h * 0.12
  const t0 = k.S * 0.03
  hair(out, k, [[cx - t0, cy], [cx + t0, cy]], stagger(p, 0, 3), q, { color: k.pen.accent, w: 1.6 })
  hair(out, k, [[cx, cy - t0], [cx, cy + t0]], stagger(p, 0, 3), q, { color: k.pen.accent, w: 1.6 })
  put(out, k, `${String.fromCharCode(65 + (k.seed % 6))}${(k.seed % 9) + 1}`, cx - t0 * 0.3, cy - t0 * 1.1, k.S * 0.02, LIGHT({ align: 'right', family: NUM, weight: 400 }), stagger(p, 0.5, 3), q)
  const sz = sizeFor(a, g.x1 - cx - t0, k.S * 0.08, 0.3)
  put(out, k, a, cx + t0 * 0.6, cy + sz * 0.75, sz, HEAVY(), stagger(p, 1, 3), q)
  if (w[1]) put(out, k, w[1], cx + t0 * 0.6, cy + sz * 1.55, sz * 0.3, LIGHT({ acc: true }), stagger(p, 1.6, 3), q)
  return out
}
export const KW12: KwSpec2[] = [
  K('k01', '头侧 · 索引号', 'side', index), K('k02', '贴边竖排', 'side', edge), K('k03', '头顶 · 通栏细线切开', 'behind', cutLine),
  K('k04', '头侧 · 粗细对比', 'side', weight), K('k05', '头侧 · 大数字', 'side', bigNum), K('k06', '头侧 · 坐标十字', 'side', cross)
]

// ── 并列词 / 文字流程图 ──────────────────────────────────────────────
const rank: KwDraw = (k, items, p, q) => {
  // 排名：每行「01  条目」，行和行之间一道细线；第一行亮蓝
  const g = sideGrid(k)
  const out: Placed2[] = []
  const L0 = items.slice(0, 5)
  const sz = Math.min(g.h / (L0.length * 1.9), ...L0.map((s) => sizeFor(s, (g.x1 - g.x0) * 0.72, k.S * 0.06)))
  const y0 = g.cy - ((L0.length - 1) * sz * 1.8) / 2
  L0.forEach((s, i) => {
    const y = y0 + i * sz * 1.8
    const pp = stagger(p, i, L0.length, 0.12)
    put(out, k, String(i + 1).padStart(2, '0'), g.x0, y, sz * 0.95, HEAVY({ family: NUM, weight: 400, acc: i === 0 }), pp, q)
    put(out, k, s, g.x0 + sz * 1.5, y, sz, HEAVY({ weight: i === 0 ? 900 : 500 }), pp, q)
    hair(out, k, [[g.x0, y + sz * 0.9], [g.x1 - k.S * 0.02, y + sz * 0.9]], pp, q, { w: 1 })
  })
  return out
}
const matrix: KwDraw = (k, items, p, q) => {
  // 2×2 矩阵：头侧一个十字细线分出四格，四个词各在一格左上角
  const g = sideGrid(k)
  const out: Placed2[] = []
  const L0 = items.slice(0, 4)
  const w0 = g.x1 - g.x0 - k.S * 0.02
  const h0 = Math.min(g.h * 0.8, w0 * 0.9)
  const [x0, y0] = [g.x0, g.cy - h0 / 2]
  hair(out, k, [[x0, y0 + h0 / 2], [x0 + w0, y0 + h0 / 2]], stagger(p, 0, 3), q)
  hair(out, k, [[x0 + w0 / 2, y0], [x0 + w0 / 2, y0 + h0]], stagger(p, 0.3, 3), q)
  const sz = Math.min(h0 * 0.16, ...L0.map((s) => sizeFor(s, w0 * 0.44, k.S * 0.05)))
  L0.forEach((s, i) => put(out, k, s, x0 + (i % 2) * (w0 / 2) + k.S * 0.012, y0 + Math.floor(i / 2) * (h0 / 2) + sz * 0.9, sz, HEAVY({ acc: i === L0.length - 1 }), stagger(p, 0.8 + i * 0.4, 3), q))
  return out
}
const ladder: KwDraw = (k, items, p, q) => {
  // 字号阶梯：几个词从上到下一个比一个大，全靠左（最后一个最大、亮蓝）
  const g = sideGrid(k)
  const out: Placed2[] = []
  const L0 = items.slice(0, 4)
  const n = L0.length
  const base = Math.min(g.h / (n * 1.6), ...L0.map((s, i) => sizeFor(s, g.x1 - g.x0, k.S * 0.12) / (0.55 + (0.45 * i) / Math.max(1, n - 1))))
  let y = g.cy - (base * n * 1.3) / 2
  L0.forEach((s, i) => {
    const sz = base * (0.55 + (0.45 * i) / Math.max(1, n - 1))
    y += sz * 0.75
    put(out, k, s, g.x0, y, sz, HEAVY({ weight: i === n - 1 ? 900 : 600, acc: i === n - 1 }), stagger(p, i, n), q)
    y += sz * 0.6
  })
  return out
}
const dotLine: KwDraw = (k, items, p, q) => {
  // 细线串点（文字流程图）：头顶一道整宽细线，节点处一个实心小圆，词写在点上面；节点绕开头（左边几个、右边几个）
  const z = zonesOf(k).top
  const out: Placed2[] = []
  const L0 = items.slice(0, 5)
  const n = L0.length
  let sz = Math.min(k.S * 0.06, z.h * 0.36)
  let xs: number[] | null = null
  for (let tries = 0; tries < 8 && !xs; tries++) { xs = rowAround(k, L0.map((s) => estW(s, sz) + sz * 0.6), sz * 1.2); if (!xs) sz *= 0.85 }
  const X = (xs ?? L0.map((_, i) => col(k, 1) + ((col(k, 11) - col(k, 1)) * i) / Math.max(1, n - 1))).map((x, i) => x - (estW(L0[i]!, sz) + sz * 0.6) / 2 + sz * 0.1)
  const y = topY(k, z.y0 + sz * 1.6, k.head.top + k.head.h * 0.12)
  hair(out, k, [[col(k, 0.5), y], [col(k, 11.5), y]], stagger(p, 0, n), q, { w: 1.4 })
  L0.forEach((s, i) => {
    const pp = stagger(p, i, n)
    out.push(front((c) => { if (pp <= 0 || q >= 1) return; c.save(); c.globalAlpha *= 1 - q; c.fillStyle = i === n - 1 ? k.pen.accent : k.pen.ink; c.beginPath(); c.arc(X[i]!, y, k.S * 0.008 * E.expo(pp), 0, Math.PI * 2); c.fill(); c.restore() }))
    put(out, k, s, X[i]!, y - sz * 0.75, sz, HEAVY({ acc: i === n - 1 }), pp, q)
  })
  return out
}
const elbow: KwDraw = (k, items, p, q) => {
  // 直角分叉（文字流程图）：第一个词下面一道竖线，拐两个直角分到后两个词
  const g = sideGrid(k)
  const out: Placed2[] = []
  const a = items[0] ?? ''
  const two = items.slice(1, 3)
  const sz = Math.min(g.h * 0.14, sizeFor(a, (g.x1 - g.x0) * 0.8, k.S * 0.06), ...two.map((s) => sizeFor(s, (g.x1 - g.x0) * 0.45, k.S * 0.05)))
  const ya = g.cy - g.h * 0.28
  put(out, k, a, g.x0, ya, sz * 1.15, HEAVY(), stagger(p, 0, 3), q)
  const xs = g.x0 + sz * 0.3
  const ym = ya + sz * 1.3
  const xb = (g.x0 + g.x1) / 2
  hair(out, k, [[xs, ya + sz * 0.7], [xs, ym]], stagger(p, 0.6, 3), q)
  two.forEach((s, i) => {
    const x = i ? xb : xs
    const yb = ym + sz * 1.4
    if (i) hair(out, k, [[xs, ym], [xb, ym], [xb, yb - sz * 0.7]], stagger(p, 1, 3), q)
    else hair(out, k, [[xs, ym], [xs, yb - sz * 0.7]], stagger(p, 1, 3), q)
    put(out, k, s, x - sz * 0.3, yb, sz, HEAVY({ acc: i === two.length - 1 }), stagger(p, 1.6 + i * 0.4, 3), q)
  })
  return out
}
const corners: KwDraw = (k, items, p, q) => {
  // 四角循环（文字流程图）：头的左上、右上、右下、左下各一个词，词和词之间一段直角细线箭头，顺时针转一圈
  const out: Placed2[] = []
  const L0 = items.slice(0, 4)
  const h = k.head
  const pad = h.w * 0.75
  const pts: V[] = [[h.x - pad, h.top + h.h * 0.1], [h.x + h.w + pad, h.top + h.h * 0.1], [h.x + h.w + pad, h.y + h.h * 1.05], [h.x - pad, h.y + h.h * 1.05]]
  const sz = Math.min(k.S * 0.05, ...L0.map((s) => sizeFor(s, pad * 1.4, k.S * 0.05)))
  L0.forEach((s, i) => {
    const [x, y] = pts[i]!
    const right = i === 1 || i === 2
    put(out, k, s, x, y, sz, HEAVY({ align: right ? 'left' : 'right', acc: i === L0.length - 1 }), stagger(p, i, L0.length + 0.5), q)
    const [nx, ny] = pts[(i + 1) % L0.length]!
    const mid: V = i % 2 === 0 ? [nx, y] : [x, ny]
    const a: V = [lerp(x, mid[0], 0.25), lerp(y, mid[1], 0.25)]
    const b: V = [lerp(mid[0], nx, 0.75), lerp(mid[1], ny, 0.75)]
    hair(out, k, [a, mid, b], stagger(p, i + 0.5, L0.length + 0.5), q, { color: k.pen.accent })
  })
  return out
}
export const LIST12: ListSpec2[] = tallRows({ l01: { mark: ['01', '02', '03', '04', '05'] } }, [
  L('l01', '排名 01 / 02', 'side', rank), L('l02', '2×2 矩阵', 'side', matrix), L('l03', '字号阶梯', 'side', ladder),
  L('l04', '流程 · 细线串点（头顶）', 'behind', dotLine), L('l05', '流程 · 直角分叉', 'flow', elbow), L('l06', '流程 · 四角循环', 'flow', corners)
])

// ── 字幕 ─────────────────────────────────────────────────────────────
const S = (id: string, name: string, kind: ChestSpec['kind'], draw: SubDraw): ChestSpec => ({ id, name, kind, draw })
const subBar: SubDraw = (c, o) => {
  // 靠左整句（中粗），前面一道亮蓝竖线；整块从左边滑进来
  const sp = subParts(o.text)
  const opt = HEAVY({ weight: 700, kind: 'plain' })
  const sz = subSize(c, o, sp.plain, o.W * 0.76, opt)
  const w = measure(c, o, sp.plain, sz, opt)
  const x0 = clamp(o.x - w / 2, o.S * 0.08, o.W - o.S * 0.05 - w)
  snap(c, c01(o.st / 0.25), 0, o.S * 0.04, () => {
    c.fillStyle = o.pen.accent; c.fillRect(x0 - sz * 0.5, o.y - sz * 0.6, Math.max(2, o.S * 0.004), sz * 1.2)
    o.pen.chip(c, o.text, x0, o.y, sz, opt)
  })
}
const subWeight: SubDraw = (c, o) => {
  // 粗细混排：重点词最粗、亮蓝，其余最细
  const sp = subParts(o.text)
  const lo = LIGHT({ weight: 300 })
  const hi = HEAVY({ kind: 'plain', weight: 900, acc: true })
  const sz = subSize(c, o, sp.plain, o.W * 0.8, lo, 1.08)
  const wb = measure(c, o, sp.before, sz, lo)
  const wk = sp.key ? measure(c, o, sp.key, sz, hi) : 0
  const wa = measure(c, o, sp.after, sz, lo)
  let x = o.x - (wb + wk + wa) / 2
  snap(c, c01(o.st / 0.25), 0, o.S * 0.03, () => {
    if (sp.before) o.pen.chip(c, sp.before, x, o.y, sz, lo); x += wb
    if (sp.key) o.pen.chip(c, sp.key, x, o.y, sz, hi); x += wk
    if (sp.after) o.pen.chip(c, sp.after, x, o.y, sz, lo)
  })
}
const subRule: SubDraw = (c, o) => {
  // 上面一道细线（从左往右拉出来），整句靠左在线下
  const sp = subParts(o.text)
  const opt = HEAVY({ weight: 600, kind: 'plain' })
  const sz = subSize(c, o, sp.plain, o.W * 0.76, opt)
  const w = measure(c, o, sp.plain, sz, opt)
  const x0 = clamp(o.x - w / 2, o.S * 0.06, o.W - o.S * 0.05 - w)
  const a = E.expo(c01(o.st / 0.3))
  c.save()
  o.pen.line(c, [[x0, o.y - sz * 0.95], [x0 + Math.max(w, sz * 4) * a, o.y - sz * 0.95]], o.S / 1080, { w: 1.2 })
  c.globalAlpha *= c01(o.st / 0.12)
  o.pen.chip(c, o.text, x0, o.y, sz, opt)
  c.restore()
}
const subWords: SubDraw = (c, o) => {
  // 逐词「咔」地落到位（按标点和空格分词）；重点词亮蓝
  const sp = subParts(o.text)
  const opt = HEAVY({ weight: 700, kind: 'plain' })
  const sz = subSize(c, o, sp.plain, o.W * 0.8, opt)
  const parts = sp.plain.split(/(?<=[，,。、！？：；\s])/).filter(Boolean)
  const ws = parts.map((s) => measure(c, o, s, sz, opt))
  let x = o.x - ws.reduce((a, b) => a + b, 0) / 2
  parts.forEach((s, i) => {
    const pp = c01((o.st - i * 0.08) / 0.2)
    if (pp > 0) { c.save(); c.globalAlpha *= c01(pp * 3); c.translate(0, -(1 - E.expo(pp)) * sz * 0.5); o.pen.chip(c, s, x, o.y, sz, { ...opt, acc: Boolean(sp.key) && s.includes(sp.key) }); c.restore() }
    x += ws[i]!
  })
}
export const SUB12: ChestSpec[] = [S('s01', '靠左整句 · 亮蓝竖线', 'plain', subBar), S('s02', '粗细混排', 'plain', subWeight), S('s03', '上方细线 · 靠左', 'plain', subRule), S('s04', '逐词落位', 'plain', subWords)]

// ── MG（克莱因蓝色面 / 瑞士网格） ────────────────────────────────────
export const MG12_KINDS = ['gPoster', 'gBars', 'gCells', 'gHalf', 'gSteps', 'gFields', 'gStack', 'gSquares'] as const
export type Mg12Kind = (typeof MG12_KINDS)[number]
const SET12: ReadonlySet<string> = new Set(MG12_KINDS)
export const isMg12 = (s: string): s is Mg12Kind => SET12.has(s)
export const MG12_DEFAULTS: Record<Mg12Kind, DemoData> = {
  gPoster: { a: '1', b: '个细分', note: '先只做一个' },
  gBars: { title: '谁的意见算数（示意）', items: ['你自己', '家里人', '真朋友', '买家'], nums: [10, 15, 60, 90] },
  gCells: { a: '对的那个人', note: '在一大片人里' },
  gHalf: { items: ['你的意见', '买家的意见'], nums: [10, 90] },
  gSteps: { items: ['选细分', '找买家', '听真话'] },
  gFields: { items: ['说好', '真买'], a: '≠' },
  gStack: { items: ['画', '问', '改', '再画'] },
  gSquares: { a: '想穿的人', note: '卖给他' }
}
export function drawMg12(c: Ctx, kind: Mg12Kind, b0: Box, d0: DemoData, p: number, t: number, pen: Pen, g: Geo): void {
  const def = MG12_DEFAULTS[kind]
  const { K: KK, d } = startDemo(c, b0, d0, def, p, t, pen, g)
  const still = p >= 1
  const T = (s: string, x: number, y: number, size: number, o: ChipOpt = {}, pp = 1): void => labIn(KK, pp, s, x, y, size, { kind: 'big', weight: 900, align: 'left', ...o }, 'left')
  const box = (x: number, y: number, w: number, h: number, color: string, a = 1): void => fillPoly(KK, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], color, a)
  c.save()
  switch (kind) {
    case 'gPoster': {
      // 海报大字：左边一个占半页的 Anton 数字，右边最粗的小字标签，底下一道细线
      const pp = E.expo(seq(KK, 0, 3))
      lab(KK, d.a ?? '', 8 + (1 - pp) * -8, 30, 34, { kind: 'big', family: NUM, weight: 400, align: 'left', acc: true, alpha: c01(pp * 3) })
      T(d.b ?? '', 52, 26, 6, {}, seq(KK, 1, 3))
      ln(KK, [[52, 34], [lerp(52, 94, E.expo(seq(KK, 1.4, 3))), 34]], { w: 1.4 })
      T(d.note ?? '', 52, 40, 3, { weight: 300 }, seq(KK, 1.8, 3))
      break
    }
    case 'gBars': {
      // 横条排名：每行一根实心横条（宽度按数），条的左边是 Anton 数字，最后一根强调色
      const L0 = its(d, def, 5)
      const N = (d.nums && d.nums.length ? d.nums : def.nums) ?? []
      const mx = Math.max(1, ...N)
      L0.forEach((s, i) => {
        const y = 10 + i * 11
        const pp = E.expo(seq(KK, i, L0.length + 1))
        const w = 62 * ((N[i] ?? 0) / mx) * pp
        box(26, y - 3.4, w, 6.8, i === L0.length - 1 ? pen.accent : pen.ink, i === L0.length - 1 ? 1 : 0.85)
        T(s, 6, y, 3.2, { weight: 600 }, seq(KK, i, L0.length + 1))
        lab(KK, String(Math.round((N[i] ?? 0) * pp)), 28 + w + 1.5, y, 3.4, { kind: 'big', family: NUM, weight: 400, align: 'left' })
      })
      break
    }
    case 'gCells': {
      // 模块格：8×5 个小方块一格格点亮成淡色，最后只剩一格填满强调色
      for (let r = 0; r < 5; r++) for (let q2 = 0; q2 < 8; q2++) {
        const hit = r === 2 && q2 === 5
        const pp = seq(KK, (r * 8 + q2) * 0.04, 2.2)
        if (pp <= 0) continue
        const [x, y] = [8 + q2 * 10.5, 6 + r * 9.6]
        if (hit) box(x, y, 9, 8.2, pen.accent, E.expo(c01(seq(KK, 1.8, 2.2))))
        else ln(KK, rect(x, y, 9, 8.2), { color: pen.sub })
      }
      T(d.a ?? '', 8, 57, 4, {}, seq(KK, 1.9, 2.2))
      if (d.note) T(d.note, 60, 57, 2.6, { weight: 300 }, seq(KK, 2, 2.2))
      break
    }
    case 'gHalf': {
      // 半圆对分：一个大圆按数分成两块，小的那块细线、大的那块填满强调色，旁边各写一个词和 Anton 数字
      const L0 = its(d, def, 2)
      const N = (d.nums && d.nums.length ? d.nums : def.nums) ?? [50, 50]
      const tot = (N[0] ?? 0) + (N[1] ?? 0) || 1
      const sweep = (Math.PI * 2 * (N[1] ?? 0)) / tot * E.expo(seq(KK, 0.5, 3))
      const cx = 34
      const cy = 31
      const R0 = 22
      const wedge: V[] = [[cx, cy], ...Array.from({ length: 41 }, (_, i): V => { const a = -Math.PI / 2 + (sweep * i) / 40; return [cx + Math.cos(a) * R0, cy + Math.sin(a) * R0] })]
      fillPoly(KK, wedge, pen.accent, 1)
      ln(KK, Array.from({ length: 61 }, (_, i): V => { const a = (Math.PI * 2 * i) / 60; return [cx + Math.cos(a) * R0, cy + Math.sin(a) * R0] }), { r: E.expo(seq(KK, 0, 3)) })
      T(L0[0] ?? '', 64, 18, 3.6, { weight: 300 }, seq(KK, 1.2, 3)); lab(KK, `${N[0]}%`, 64, 26, 6, { kind: 'big', family: NUM, weight: 400, align: 'left', alpha: seq(KK, 1.2, 3) })
      T(L0[1] ?? '', 64, 38, 3.6, {}, seq(KK, 1.6, 3)); lab(KK, `${N[1]}%`, 64, 47, 8, { kind: 'big', family: NUM, weight: 400, align: 'left', acc: true, alpha: seq(KK, 1.6, 3) })
      break
    }
    case 'gSteps': {
      // 巨型步骤号：三个 Anton 大数字排一排，每个下面一行最粗的小字，当前那一步强调色
      const L0 = its(d, def, 4)
      const cur = still ? Math.floor(t * 0.7) % L0.length : L0.length - 1
      L0.forEach((s, i) => {
        const x = 8 + i * (86 / L0.length)
        const pp = seq(KK, i, L0.length + 0.6)
        lab(KK, String(i + 1).padStart(2, '0'), x + (1 - E.expo(pp)) * -6, 26, 16, { kind: 'big', family: NUM, weight: 400, align: 'left', acc: i === cur, alpha: c01(pp * 3) })
        ln(KK, [[x, 42], [x + (86 / L0.length) * 0.8 * E.expo(pp), 42]], {})
        T(s, x, 48, 3.6, {}, pp)
      })
      break
    }
    case 'gFields': {
      // 两块色面：左半页实心（第一个词，细字），右半页留白（第二个词，粗字强调色），中间一个大符号
      const L0 = its(d, def, 2)
      const pp = E.expo(seq(KK, 0, 2))
      box(0, 0, 50 * pp, 62.5, pen.ink, 0.12)
      T(L0[0] ?? '', 8, 31, 7, { weight: 300 }, seq(KK, 0.5, 2))
      T(L0[1] ?? '', 58, 31, 8, { acc: true }, seq(KK, 1, 2))
      lab(KK, d.a ?? '', 50, 31, 10, { kind: 'big', family: NUM, weight: 400, alpha: seq(KK, 1.4, 2) })
      break
    }
    case 'gStack': {
      // 字叠满版：几个最粗的大字从上往下一行行叠满一页（左对齐），最后一行强调色
      const L0 = its(d, def, 5)
      L0.forEach((s, i) => {
        const pp = seq(KK, i * 0.6, L0.length * 0.6 + 0.6)
        const sz = 56 / L0.length * 0.82
        T(s, 6, 6 + (i + 0.5) * (56 / L0.length), sz, { acc: i === L0.length - 1, weight: i % 2 ? 300 : 900 }, pp)
      })
      break
    }
    case 'gSquares': {
      // 同心方框：一圈圈方框往里收，最里面一个实心小方块，旁边写词
      for (let i = 0; i < 6; i++) {
        const pp = E.expo(seq(KK, i * 0.25, 2.5))
        const s = 50 - i * 8
        if (pp > 0) ln(KK, rect(34 - s / 2, 31 - s / 2, s, s), { r: pp, color: i === 5 ? pen.accent : pen.soft })
      }
      box(32, 29, 4, 4, pen.accent, E.expo(seq(KK, 1.8, 2.5)))
      if (still) dot(KK, 34, 31, 0.8 + 0.3 * Math.sin(t * 3), pen.ink)
      T(d.a ?? '', 64, 28, 5, { acc: true }, seq(KK, 2, 2.5))
      T(d.note ?? '', 64, 36, 3, { weight: 300 }, seq(KK, 2.2, 2.5))
      break
    }
  }
  c.restore()
}
