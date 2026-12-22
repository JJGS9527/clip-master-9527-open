/**
 * 叙事排版 风格15「公式推导」：把口播里的道理写成数学推导。中宋字 + 细衬线数字，薄荷青一种强调色，符号（＝ ⇒ ∵ ∴ ∑ ＜ { }）当版面元素；
 * 字进场从模糊里慢慢变清楚（像对焦），出场再糊掉；版面元素是推导自己的：等式、分数、因为所以、定义、不等式、求和、推导步骤、集合、蕴含链、分段、迭代、证毕。
 * MG 页是黑板 / 坐标纸（坐标曲线、韦恩图、矩阵、分数、证明、节点图、数列收敛、向量相加）。
 * 规则同风格8：跟踪点锁在正中、主画面上只有字（和符号）、只在全屏 MG / 素材进出时硬切。
 */
import { c01, E, lerp, type Box, type ChipOpt, type Ctx, type DemoData, type Geo, type Pen } from './pushKit'
import { arc, dot, its, labIn, ln, seq, startDemo, type V } from './premiumMg'
import { allBehind, estW, front, headSpan, measure, rowAround, sizeFor, stagger, subParts, subSize, tallRows, topY, zonesOf } from './lockKit'
import { fitSize, type ChestSpec, type Ctx2, type KwDraw, type KwSpec2, type ListSpec2, type Placed2, type SubDraw } from './trackKit'

const NUMF = 'Cormorant Garamond'
const MATH = (o: ChipOpt = {}): ChipOpt => ({ kind: 'big', align: 'center', weight: 500, ...o })
const NOTE = (o: ChipOpt = {}): ChipOpt => ({ kind: 'plain', align: 'center', weight: 500, ...o })
/** 对焦：从模糊、稍大里变清楚；出场再糊掉 */
function focus(c: Ctx, pp: number, q: number, x: number, y: number, size: number, draw: () => void): void {
  if (pp <= 0 || q >= 1) return
  const e = E.out(c01(pp))
  const b = (1 - e) * size * 0.35 + E.in(q) * size * 0.3
  c.save()
  c.globalAlpha *= c01(pp * 2.2) * (1 - E.in(q))
  if (b > 0.4) c.filter = `blur(${b.toFixed(1)}px)`
  const s = 1 + (1 - e) * 0.06
  c.translate(x, y); c.scale(s, s); c.translate(-x, -y)
  draw()
  c.restore()
}
function put(out: Placed2[], k: Ctx2, s: string, x: number, y: number, size: number, o: ChipOpt, pp: number, q: number): void {
  if (!s) return
  out.push(front((c) => { const sz = fitSize(c, k, s, x, y, size, o); focus(c, pp, q, x, y, sz, () => void k.pen.chip(c, s, x, y, sz, o)) }))
}
function bar(out: Placed2[], k: Ctx2, x0: number, x1: number, y: number, pp: number, q: number, color?: string): void {
  out.push(front((c) => { if (pp <= 0 || q >= 1) return; c.save(); c.globalAlpha *= 1 - q; k.pen.line(c, [[x0, y], [lerp(x0, x1, E.out(pp)), y]], k.u, { w: 2, color }); c.restore() }))
}
/** 头顶一排（绕开头）：符号和词交替，符号用强调色 */
function mathRow(out: Placed2[], k: Ctx2, parts: Array<{ s: string; sym: boolean; i: number }>, n: number, p: number, q: number): void {
  const z = zonesOf(k).top
  let sz = Math.min(k.S * 0.075, z.h * 0.4)
  let xs: number[] | null = null
  for (let j = 0; j < 8 && !xs; j++) { xs = rowAround(k, parts.map((x) => estW(x.s, sz) + sz * 0.35), sz * 0.25); if (!xs) sz *= 0.85 }
  const y = topY(k, z.y0 + sz * 0.8, k.head.top + sz * 0.3)
  parts.forEach((x, j) => put(out, k, x.s, xs ? xs[j]! : k.W * ((j + 0.5) / parts.length), y, x.sym ? sz * 1.05 : sz, x.sym ? MATH({ acc: true, family: NUMF }) : MATH({ acc: x.i === n - 1 }), stagger(p, x.i, n), q))
}
const K = (id: string, name: string, at: 'behind' | 'side', draw: KwDraw): KwSpec2 => (at === 'behind' ? { id, name, at, kind: 'big', ent: 'blur', draw: allBehind(draw) } : { id, name, at, kind: 'pairBig', ent: 'blur', draw })
const L = (id: string, name: string, zone: 'behind' | 'side' | 'flow', draw: KwDraw): ListSpec2 => ({ id, name, kind: 'sCol', ent: 'blur', zone, draw: zone === 'behind' ? allBehind(draw) : draw })

// ── 关键词 ───────────────────────────────────────────────────────────
const equation: KwDraw = (k, w, p, q) => {
  // 等式：头顶一排「产品 ＝ 一切」（绕开头），等号薄荷青
  const out: Placed2[] = []
  const a = w[0] ?? ''
  const b = w[1] ?? ''
  mathRow(out, k, b ? [{ s: a, sym: false, i: 0 }, { s: '＝', sym: true, i: 0.6 }, { s: b, sym: false, i: 1 }] : [{ s: a, sym: false, i: 0 }], 2, p, q)
  return out
}
const fraction: KwDraw = (k, w, p, q) => {
  // 分数：头侧上下两个词，中间一道分数线，左边一个小「＝」
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const [a, b] = [w[0] ?? '', w[1] ?? '']
  const sz = Math.min(sizeFor(a, z.w * 0.7, k.S * 0.07), sizeFor(b, z.w * 0.7, k.S * 0.07))
  const wbar = Math.max(estW(a, sz), estW(b, sz)) + sz * 0.6
  put(out, k, a, z.cx, z.cy - sz * 0.72, sz, MATH(), stagger(p, 0, 3), q)
  bar(out, k, z.cx - wbar / 2, z.cx + wbar / 2, z.cy, stagger(p, 1, 3), q, k.pen.accent)
  put(out, k, b, z.cx, z.cy + sz * 0.78, sz, MATH({ acc: true }), stagger(p, 1.6, 3), q)
  return out
}
const because: KwDraw = (k, w, p, q) => {
  // 因为所以：「∵ 第一个词」一行，「∴ 第二个词」一行（∴ 那行大一点、薄荷青）
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const [a, b] = [w[0] ?? '', w[1] ?? '']
  const sz = Math.min(sizeFor(`∵ ${a}`, z.w * 0.9, k.S * 0.06), sizeFor(`∴ ${b}`, z.w * 0.9, k.S * 0.075))
  const x = z.x0 + z.w * 0.06
  put(out, k, '∵', x, z.cy - sz * 0.8, sz * 0.9, MATH({ align: 'left', family: NUMF }), stagger(p, 0, 3), q)
  put(out, k, a, x + sz * 1.1, z.cy - sz * 0.8, sz * 0.8, NOTE({ align: 'left' }), stagger(p, 0.4, 3), q)
  if (b) { put(out, k, '∴', x, z.cy + sz * 0.6, sz * 1.1, MATH({ align: 'left', family: NUMF, acc: true }), stagger(p, 1.4, 3), q); put(out, k, b, x + sz * 1.2, z.cy + sz * 0.6, sz, MATH({ align: 'left', acc: true }), stagger(p, 1.8, 3), q) }
  return out
}
const define: KwDraw = (k, w, p, q) => {
  // 定义：上面一行小字「定义 1」，下面「词 ≔ 解释」
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const [a, b] = [w[0] ?? '', w[1] ?? '']
  const line = b ? `${a} ≔ ${b}` : a
  const sz = sizeFor(line, z.w * 0.95, k.S * 0.065)
  const x = z.x0 + z.w * 0.04
  put(out, k, `定义 ${(k.seed % 9) + 1}`, x, z.cy - sz * 1.1, sz * 0.42, NOTE({ align: 'left', acc: true }), stagger(p, 0, 3), q)
  put(out, k, a, x, z.cy, sz, MATH({ align: 'left' }), stagger(p, 0.6, 3), q)
  if (b) { const wa = estW(a, sz); put(out, k, '≔', x + wa + sz * 0.6, z.cy, sz, MATH({ acc: true, family: NUMF }), stagger(p, 1.2, 3), q); put(out, k, b, x + wa + sz * 1.2, z.cy, sz * 0.8, NOTE({ align: 'left' }), stagger(p, 1.6, 3), q) }
  return out
}
const inequality: KwDraw = (k, w, p, q) => {
  // 不等式：「词 ＜ 词」，中间的符号特别大、薄荷青；只有一个词时写「词 ＞ 一切」
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const [a, b] = [w[0] ?? '', w[1] ?? '一切']
  const sz = sizeFor(`${a}  ${b}`, z.w * 0.9, k.S * 0.065)
  const wa = estW(a, sz)
  const wb = estW(b, sz)
  const x0 = z.cx - (wa + wb + sz * 1.8) / 2
  put(out, k, a, x0 + wa / 2, z.cy, sz, MATH(), stagger(p, 0, 3), q)
  put(out, k, '＜', x0 + wa + sz * 0.9, z.cy, sz * 1.7, MATH({ acc: true, family: NUMF }), stagger(p, 1, 3), q)
  put(out, k, b, x0 + wa + sz * 1.8 + wb / 2, z.cy, sz, MATH({ acc: true }), stagger(p, 1.6, 3), q)
  return out
}
const sum: KwDraw = (k, w, p, q) => {
  // 求和：头顶一个很大的「∑」（绕开头放在头左边），右边上下标小字和词
  const zs = zonesOf(k)
  const out: Placed2[] = []
  const a = w[0] ?? ''
  // 「∑」和词整组放在头左边：词的右端停在头左边，∑ 在词前面（词再长也不压到头上）
  const hx0 = headSpan(k)[0]
  const room = Math.max(k.S * 0.1, hx0 - k.S * 0.05)
  const sz = Math.min(zs.top.h * 0.6, room * 0.35)
  const ws = Math.max(k.S * 0.02, Math.min(sz * 0.5, k.S * 0.08, (room - sz * 1.0) / Math.max(1, estW(a, 1))))
  const xw = hx0 - estW(a, ws)
  const x = Math.max(k.S * 0.05 + sz * 0.4, xw - sz * 0.6)
  const y = topY(k, zs.top.y0 + sz * 0.6, k.head.top + sz * 0.2)
  put(out, k, '∑', x, y, sz * 1.2, MATH({ family: NUMF, acc: true }), stagger(p, 0, 3), q)
  put(out, k, w[1] ?? 'i = 1', x, y + sz * 0.9, sz * 0.22, NOTE(), stagger(p, 0.6, 3), q)
  put(out, k, a, xw, y, ws, MATH({ align: 'left' }), stagger(p, 1, 3), q)
  return out
}
export const KW15: KwSpec2[] = [
  K('k01', '头顶 · 等式', 'behind', equation), K('k02', '头侧 · 分数', 'side', fraction), K('k03', '头侧 · 因为所以', 'side', because),
  K('k04', '头侧 · 定义', 'side', define), K('k05', '头侧 · 不等式', 'side', inequality), K('k06', '头顶 · 求和', 'behind', sum)
]

// ── 并列词 / 文字流程图 ──────────────────────────────────────────────
const steps: KwDraw = (k, items, p, q) => {
  // 推导步骤：第一行是条目，后面每行前面一个「⇒」，全部左对齐，像一步步推下去
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const L0 = items.slice(0, 5)
  const sz = Math.min(z.h / (L0.length * 1.7), ...L0.map((s) => sizeFor(s, z.w * 0.75, k.S * 0.06)))
  const y0 = z.cy - ((L0.length - 1) * sz * 1.6) / 2
  const x = z.x0 + z.w * 0.06
  L0.forEach((s, i) => {
    const y = y0 + i * sz * 1.6
    const pp = stagger(p, i, L0.length)
    if (i) put(out, k, '⇒', x, y, sz * 0.9, MATH({ family: NUMF, acc: true }), pp, q)
    put(out, k, s, x + sz * 1.2, y, sz, MATH({ align: 'left', acc: i === L0.length - 1 }), pp, q)
  })
  return out
}
const setOf: KwDraw = (k, items, p, q) => {
  // 集合：头顶「{ 甲，乙，丙 }」（绕开头），大括号薄荷青
  const out: Placed2[] = []
  const L0 = items.slice(0, 5)
  const parts: Array<{ s: string; sym: boolean; i: number }> = [{ s: '{', sym: true, i: 0 }]
  L0.forEach((s, i) => { parts.push({ s: i < L0.length - 1 ? `${s}，` : s, sym: false, i: i + 0.3 }) })
  parts.push({ s: '}', sym: true, i: L0.length })
  mathRow(out, k, parts, L0.length + 1, p, q)
  return out
}
const implies: KwDraw = (k, items, p, q) => {
  // 蕴含链（文字流程图）：头顶「甲 ⇒ 乙 ⇒ 丙」（绕开头）
  const out: Placed2[] = []
  const L0 = items.slice(0, 4)
  const parts: Array<{ s: string; sym: boolean; i: number }> = []
  L0.forEach((s, i) => { if (i) parts.push({ s: '⇒', sym: true, i: i - 0.5 }); parts.push({ s, sym: false, i }) })
  mathRow(out, k, parts, L0.length, p, q)
  return out
}
const piecewise: KwDraw = (k, items, p, q) => {
  // 分段（文字流程图）：「结果 ＝ {」后面两行「乙，若 甲」「丙，否则」
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const [cond, yes, no] = [items[0] ?? '', items[1] ?? '', items[2] ?? '']
  const sz = Math.min(...[`${yes}，若 ${cond}`, `${no}，否则`].map((s) => sizeFor(s, z.w * 0.72, k.S * 0.055)))
  const x = z.x0 + z.w * 0.04
  put(out, k, '结果 ＝', x, z.cy, sz, MATH({ align: 'left' }), stagger(p, 0, 3), q)
  const xb = x + sz * 4
  put(out, k, '{', xb, z.cy, sz * 2.6, NOTE({ family: NUMF, acc: true, weight: 400 }), stagger(p, 0.6, 3), q)
  put(out, k, `${yes}，若 ${cond}`, xb + sz * 0.6, z.cy - sz * 0.7, sz, MATH({ align: 'left', acc: true }), stagger(p, 1.2, 3), q)
  put(out, k, `${no}，否则`, xb + sz * 0.6, z.cy + sz * 0.7, sz, MATH({ align: 'left' }), stagger(p, 1.8, 3), q)
  return out
}
const iterate: KwDraw = (k, items, p, q) => {
  // 迭代（文字流程图）：「x₀ 甲 → x₁ 乙 → x₂ 丙」竖着往下，最后一行「… 直到收敛」
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const L0 = items.slice(0, 4)
  const SUB = ['₀', '₁', '₂', '₃']
  const sz = Math.min(z.h / ((L0.length + 1) * 1.6), ...L0.map((s) => sizeFor(s, z.w * 0.7, k.S * 0.055)))
  const y0 = z.cy - (L0.length * sz * 1.5) / 2
  const x = z.x0 + z.w * 0.05
  L0.forEach((s, i) => {
    const y = y0 + i * sz * 1.5
    const pp = stagger(p, i, L0.length + 1)
    put(out, k, `x${SUB[i]}`, x, y, sz * 0.8, MATH({ align: 'left', family: NUMF, acc: true }), pp, q)
    put(out, k, s, x + sz * 1.4, y, sz, MATH({ align: 'left' }), pp, q)
  })
  put(out, k, '… 直到收敛', x + sz * 1.4, y0 + L0.length * sz * 1.5, sz * 0.6, NOTE({ align: 'left', acc: true }), stagger(p, L0.length, L0.length + 1), q)
  return out
}
const qed: KwDraw = (k, items, p, q) => {
  // 证毕：每行前面一个「(1)」小编号，最后右下角一个薄荷青的「∎ 证毕」
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const L0 = items.slice(0, 4)
  const sz = Math.min(z.h / ((L0.length + 1) * 1.6), ...L0.map((s) => sizeFor(s, z.w * 0.72, k.S * 0.06)))
  const y0 = z.cy - (L0.length * sz * 1.5) / 2
  const x = z.x0 + z.w * 0.04
  L0.forEach((s, i) => {
    const y = y0 + i * sz * 1.5
    const pp = stagger(p, i, L0.length + 1)
    put(out, k, `(${i + 1})`, x, y, sz * 0.55, NOTE({ align: 'left', family: NUMF }), pp, q)
    put(out, k, s, x + sz * 1.3, y, sz, MATH({ align: 'left' }), pp, q)
  })
  put(out, k, '∎ 证毕', z.x0 + z.w * 0.9, y0 + L0.length * sz * 1.5, sz * 0.55, NOTE({ align: 'right', acc: true }), stagger(p, L0.length, L0.length + 1), q)
  return out
}
export const LIST15: ListSpec2[] = tallRows({ l02: { sep: '，', open: '{', close: '}', top: true }, l01: { mode: 'flow', sep: '⇒' }, l06: { mode: 'flow', sep: '⇒' } }, [
  L('l01', '推导步骤 ⇒', 'side', steps), L('l02', '头顶 · 集合 { }', 'behind', setOf), L('l03', '流程 · 蕴含链（头顶）', 'behind', implies),
  L('l04', '流程 · 分段', 'flow', piecewise), L('l05', '流程 · 迭代', 'flow', iterate), L('l06', '证毕 ∎', 'side', qed)
])

// ── 字幕 ─────────────────────────────────────────────────────────────
const S = (id: string, name: string, kind: ChestSpec['kind'], draw: SubDraw): ChestSpec => ({ id, name, kind, draw })
const SO: ChipOpt = { kind: 'plain', align: 'center', weight: 500 }
const subNumbered: SubDraw = (c, o) => {
  // 公式编号：整句居中，右边一个小小的「(n)」（这一句的秒数），重点词薄荷青
  const sp = subParts(o.text)
  const sz = subSize(c, o, sp.plain, o.W * 0.72, SO)
  const w = measure(c, o, sp.plain, sz, SO)
  c.save(); c.globalAlpha *= c01(o.st / 0.25)
  o.pen.chip(c, o.text, o.x, o.y, sz, SO)
  o.pen.chip(c, `(${Math.max(1, Math.floor(o.t - o.st))})`, o.x + w / 2 + sz * 1.2, o.y, sz * 0.6, { ...SO, family: NUMF })
  c.restore()
}
const subFocus: SubDraw = (c, o) => {
  // 从模糊里变清楚
  const sp = subParts(o.text)
  const sz = subSize(c, o, sp.plain, o.W * 0.8, SO)
  focus(c, c01(o.st / 0.45), 0, o.x, o.y, sz, () => void o.pen.chip(c, o.text, o.x, o.y, sz, SO))
}
const subItalic: SubDraw = (c, o) => {
  // 重点词斜着写（像公式里的变量），其余正体
  const sp = subParts(o.text)
  const sz = subSize(c, o, sp.plain, o.W * 0.8, SO)
  const wb = measure(c, o, sp.before, sz, SO)
  const wk = measure(c, o, sp.key, sz, SO)
  const wa = measure(c, o, sp.after, sz, SO)
  let x = o.x - (wb + wk + wa) / 2
  c.save(); c.globalAlpha *= c01(o.st / 0.25)
  if (sp.before) o.pen.chip(c, sp.before, x, o.y, sz, { ...SO, align: 'left' }); x += wb
  if (sp.key) { c.save(); c.translate(x, o.y); c.transform(1, 0, -0.22, 1, 0, 0); o.pen.chip(c, sp.key, 0, 0, sz, { ...SO, align: 'left', acc: true }); c.restore() } x += wk
  if (sp.after) o.pen.chip(c, sp.after, x, o.y, sz, { ...SO, align: 'left' })
  c.restore()
}
const subBrace: SubDraw = (c, o) => {
  // 重点词下面一个横着的大括号「︸」，括号下一个小小的「↑」
  const sp = subParts(o.text)
  const sz = subSize(c, o, sp.plain, o.W * 0.78, SO)
  const w = measure(c, o, sp.plain, sz, SO)
  const x0 = o.x - w / 2
  c.save(); c.globalAlpha *= c01(o.st / 0.25)
  o.pen.chip(c, o.text, o.x, o.y, sz, SO)
  if (sp.key) {
    const xb = x0 + measure(c, o, sp.before, sz, SO)
    const wk = measure(c, o, sp.key, sz, SO)
    const e = E.out(c01((o.st - 0.15) / 0.35))
    const yb = o.y + sz * 0.72
    const m = xb + wk / 2
    o.pen.line(c, [[m - (wk / 2) * e, yb - sz * 0.12], [m - (wk / 2) * e, yb], [m - sz * 0.1, yb], [m, yb + sz * 0.15], [m + sz * 0.1, yb], [m + (wk / 2) * e, yb], [m + (wk / 2) * e, yb - sz * 0.12]], o.S / 1080, { w: 1.6, color: o.pen.accent })
  }
  c.restore()
}
export const SUB15: ChestSpec[] = [S('s01', '公式编号', 'plain', subNumbered), S('s02', '模糊变清楚', 'plain', subFocus), S('s03', '重点词斜体', 'plain', subItalic), S('s04', '重点词下大括号', 'plain', subBrace)]

// ── MG（黑板 / 坐标纸） ──────────────────────────────────────────────
export const MG15_KINDS = ['mAxes', 'mVenn', 'mMatrix', 'mFrac', 'mProof', 'mNodes', 'mLimit', 'mVector'] as const
export type Mg15Kind = (typeof MG15_KINDS)[number]
const SET15: ReadonlySet<string> = new Set(MG15_KINDS)
export const isMg15 = (s: string): s is Mg15Kind => SET15.has(s)
export const MG15_DEFAULTS: Record<Mg15Kind, DemoData> = {
  mAxes: { a: '改的次数', b: '卖得动', note: '示意' },
  mVenn: { items: ['你想做的', '别人想买的'], a: '只做这里' },
  mMatrix: { items: ['喜欢', '讨厌', '会买', '不买'], a: '问清楚两件事' },
  mFrac: { a: '真话', b: '客气话', note: '越大越好' },
  mProof: { items: ['选一个细分', '卖给对的人', '听真朋友的', '回到画板改'], a: '命题：产品能卖' },
  mNodes: { a: '真朋友', items: ['甲', '乙', '丙', '丁'] },
  mLimit: { a: '对的产品', note: '一版一版逼近' },
  mVector: { items: ['你的想法', '买家的反馈'], a: '最后的产品' }
}
export function drawMg15(c: Ctx, kind: Mg15Kind, b0: Box, d0: DemoData, p: number, t: number, pen: Pen, g: Geo): void {
  const def = MG15_DEFAULTS[kind]
  const { K: KK, d } = startDemo(c, b0, d0, def, p, t, pen, g)
  const still = p >= 1
  const T = (s: string, x: number, y: number, size: number, pp: number, o: ChipOpt = {}): void => labIn(KK, pp, s, x, y, size, { kind: 'big', weight: 500, ...o }, 'fade')
  c.save()
  switch (kind) {
    case 'mAxes': {
      // 坐标：两根轴，一条曲线慢慢往上爬（示意），曲线末端一颗点
      ln(KK, [[12, 52], [90, 52]], { arrow: true }); ln(KK, [[12, 52], [12, 8]], { arrow: true })
      const pts: V[] = Array.from({ length: 41 }, (_, i) => { const u = i / 40; return [14 + u * 72, 50 - (1 - Math.exp(-u * 3)) * 36] as V })
      const r = still ? 1 : E.inOut(seq(KK, 0.5, 2))
      ln(KK, pts, { r, color: pen.accent })
      const tip = pts[Math.min(40, Math.floor(r * 40))]!
      dot(KK, tip[0], tip[1], 1.2, pen.accent)
      T(d.a ?? '', 82, 57, 2.6, seq(KK, 0, 2), { kind: 'plain' }); T(d.b ?? '', 18, 6, 2.6, seq(KK, 0, 2), { kind: 'plain', align: 'left' })
      if (d.note) T(`（${d.note}）`, 82, 12, 2.2, seq(KK, 1.6, 2), { kind: 'plain', alpha: 0.7 })
      break
    }
    case 'mVenn': {
      const L0 = its(d, def, 2)
      ln(KK, arc(38, 31, 20, 20), { r: E.out(seq(KK, 0, 3)) }); ln(KK, arc(62, 31, 20, 20), { r: E.out(seq(KK, 0.4, 3)) })
      T(L0[0] ?? '', 28, 31, 3.2, seq(KK, 1, 3)); T(L0[1] ?? '', 72, 31, 3.2, seq(KK, 1.2, 3))
      T(d.a ?? '', 50, 31, 3.4, seq(KK, 2, 3), { acc: true })
      break
    }
    case 'mMatrix': {
      // 矩阵：一对大方括号，里面 2×2 四个词一个个出，左上那格薄荷青
      const L0 = its(d, def, 4)
      ln(KK, [[30, 14], [26, 14], [26, 48], [30, 48]], { r: E.out(seq(KK, 0, 3)) }); ln(KK, [[70, 14], [74, 14], [74, 48], [70, 48]], { r: E.out(seq(KK, 0, 3)) })
      L0.forEach((s, i) => T(s, 40 + (i % 2) * 20, 23 + Math.floor(i / 2) * 16, 3.4, seq(KK, 0.6 + i * 0.4, 3), { acc: i === 0 }))
      T(d.a ?? '', 50, 57, 2.8, seq(KK, 2.4, 3), { kind: 'plain' })
      break
    }
    case 'mFrac': {
      // 大分数：上面「真话」、下面「客气话」，分数线拉出来，右边「＞ 1」
      T(d.a ?? '', 44, 20, 6, seq(KK, 0, 3), { acc: true })
      ln(KK, [[lerp(44, 26, E.out(seq(KK, 0.6, 3))), 30], [lerp(44, 62, E.out(seq(KK, 0.6, 3))), 30]], { w: 2 })
      T(d.b ?? '', 44, 40, 6, seq(KK, 1, 3))
      T('＞ 1', 76, 30, 6, seq(KK, 1.8, 3), { family: NUMF, acc: true })
      if (d.note) T(d.note, 50, 56, 2.6, seq(KK, 2.4, 3), { kind: 'plain', alpha: 0.8 })
      break
    }
    case 'mProof': {
      // 证明：上面命题，下面编号的步骤一行行写出来，最后右下一个「∎」
      const L0 = its(d, def, 5)
      T(d.a ?? '', 10, 8, 3.4, seq(KK, 0, L0.length + 1), { align: 'left', acc: true })
      L0.forEach((s, i) => { const pp = seq(KK, i + 0.5, L0.length + 1); T(`(${i + 1})`, 12, 18 + i * 8, 2.6, pp, { kind: 'plain', family: NUMF }); T(s, 20, 18 + i * 8, 3.2, pp, { align: 'left' }) })
      T('∎', 88, 18 + L0.length * 8, 4, seq(KK, L0.length + 0.6, L0.length + 1), { acc: true })
      break
    }
    case 'mNodes': {
      // 节点图：中间一个节点（真朋友），几条边连到周围几个节点，边上的点来回走
      const L0 = its(d, def, 5)
      dot(KK, 50, 31, 2.2, pen.accent, E.out(seq(KK, 0, 3)))
      T(d.a ?? '', 50, 38, 3, seq(KK, 0.3, 3), { acc: true })
      L0.forEach((s, i) => {
        const an = (i / L0.length) * Math.PI * 2 - Math.PI / 2
        const [x, y] = [50 + Math.cos(an) * 32, 31 + Math.sin(an) * 22]
        const pp = seq(KK, 0.6 + i * 0.3, 3)
        ln(KK, [[50, 31], [lerp(50, x, E.out(pp)), lerp(31, y, E.out(pp))]], { color: pen.sub })
        dot(KK, x, y, 1.4, pen.ink, E.out(pp))
        T(s, x, y - 4, 2.6, pp, { kind: 'plain' })
        if (still) { const u = (t * 0.6 + i * 0.2) % 1; dot(KK, lerp(50, x, u), lerp(31, y, u), 0.6, pen.accent) }
      })
      break
    }
    case 'mLimit': {
      // 数列收敛：一串点一颗比一颗靠近右边的竖线（目标），越来越密
      ln(KK, [[82, 10], [82, 52]], { color: pen.accent, dash: true })
      // 横轴（第几版）+ 点之间连一条细折线 + 前几个点下面标 a₁ a₂ a₃，左上角写 lim aₙ（像黑板上的推导）
      ln(KK, [[14, 44], [90, 44]], { arrow: true })
      const pts: V[] = Array.from({ length: 12 }, (_, i) => [82 - 64 * Math.pow(0.65, i), 31 + (i % 2 ? -4 : 4) * Math.pow(0.7, i)] as V)
      ln(KK, pts, { r: still ? 1 : E.inOut(seq(KK, 0.2, 2)), w: 0.6 })
      pts.forEach(([x, y], i) => dot(KK, x, y, 1, pen.ink, seq(KK, i * 0.12, 2)))
      for (let i = 0; i < 4; i++) { ln(KK, [[pts[i]![0], 43], [pts[i]![0], 45]]); T(`a${'₁₂₃₄'[i]}`, pts[i]![0], 48.5, 2.2, seq(KK, i * 0.12, 2), { kind: 'plain', family: NUMF, alpha: 0.75 }) }
      T('lim aₙ', 16, 12, 4, seq(KK, 1.0, 2), { align: 'left', family: NUMF })
      T('n → ∞', 18, 17.5, 2, seq(KK, 1.1, 2), { kind: 'plain', align: 'left', family: NUMF, alpha: 0.7 })
      T(d.a ?? '', 82, 6, 3.2, seq(KK, 1.4, 2), { acc: true })
      if (d.note) T(d.note, 40, 56, 2.6, seq(KK, 1.6, 2), { kind: 'plain', alpha: 0.85 })
      break
    }
    case 'mVector': {
      // 向量相加：两根箭头首尾相接，第三根（合起来的）薄荷青从起点直指终点
      const L0 = its(d, def, 2)
      ln(KK, [[16, 50], [lerp(16, 50, E.out(seq(KK, 0, 3))), lerp(50, 40, E.out(seq(KK, 0, 3)))]], { arrow: true })
      ln(KK, [[50, 40], [lerp(50, 78, E.out(seq(KK, 0.8, 3))), lerp(40, 14, E.out(seq(KK, 0.8, 3)))]], { arrow: true })
      ln(KK, [[16, 50], [lerp(16, 78, E.out(seq(KK, 1.8, 3))), lerp(50, 14, E.out(seq(KK, 1.8, 3)))]], { arrow: true, color: pen.accent, w: 2 })
      T(L0[0] ?? '', 30, 52, 2.8, seq(KK, 0.4, 3), { kind: 'plain' }); T(L0[1] ?? '', 74, 30, 2.8, seq(KK, 1.2, 3), { kind: 'plain' })
      T(d.a ?? '', 38, 26, 3.4, seq(KK, 2.2, 3), { acc: true })
      break
    }
  }
  c.restore()
}
