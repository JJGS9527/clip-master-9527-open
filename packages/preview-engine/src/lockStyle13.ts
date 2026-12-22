/**
 * 叙事排版 风格13「霓虹招牌」：主画面上的字像一块块霓虹灯牌。洋红、冰蓝两种灯管色，字自己发同色的光；
 * 进场像灯管通电：先闪几下再亮稳，亮着时偶尔有一个字暗一下；出场一下熄灭。版面元素是灯牌自己的：招牌大字、双色灯管、箭头灯、营业中小灯、竖排灯管、跑马灯、
 * 霓虹菜单、灯牌箭头链、闪烁二选一、两侧对立灯牌、循环跑灯、开关（ON / OFF）。MG 页是夜里的砖墙 / 夜色（灯牌、霓虹箭头、灯条电平、霓虹对话、准星、天平、灯管 T 恤、跑灯环）。
 * 规则同风格8：跟踪点锁在正中、主画面上只有字（发光的字）、只在全屏 MG / 素材进出时硬切。
 */
import { c01, E, hash, lerp, txt, type Box, type ChipOpt, type Ctx, type DemoData, type Geo, type Pen } from './pushKit'
import { arc, its, P, rect, seq, startDemo, type V } from './premiumMg'
import { allBehind, charsAround, estW, front, measure, rowAround, sizeFor, stagger, subParts, subSize, tall, tallRows, topY, zonesOf } from './lockKit'
import { fitSize, type ChestSpec, type Ctx2, type KwDraw, type KwSpec2, type ListSpec2, type Placed2, type SubDraw } from './trackKit'

const SIGN = 'Unbounded'
/** 通电：前 55% 闪几下（按种子，每次一样），之后亮稳；亮稳以后偶尔暗一下；出场一下熄灭 */
function power(pp: number, q: number, t: number, seed: number): number {
  if (pp <= 0 || q >= 1) return 0
  if (q > 0) return hash(seed + Math.floor(q * 10)) > 0.5 ? 1 - q : 0
  if (pp < 0.55) return hash(seed + Math.floor(pp * 16)) > 0.42 ? 0.9 : 0.12
  return hash(seed * 3 + Math.floor(t * 9)) > 0.985 ? 0.45 : 1
}
/** 一处霓虹字：先画一层同色的光（模糊阴影），再用笔画字（偏亮画面上笔会自己加淡阴影） */
function neon(c: Ctx, k: { pen: Pen }, s: string, x: number, y: number, sz: number, o: ChipOpt, color: string, a: number): void {
  if (a <= 0 || !s) return
  c.save()
  c.globalAlpha *= a
  const fam = o.kind === 'big' ? k.pen.head : k.pen.family
  txt(c, s, x, y, sz, { family: o.family ?? fam, weight: o.weight ?? 800, align: o.align ?? 'center', color, shadow: color, blur: sz * 0.6 })
  k.pen.chip(c, s, x, y, sz, { ...o, color })
  c.restore()
}
function lamp(out: Placed2[], k: Ctx2, s: string, x: number, y: number, size: number, o: ChipOpt, color: string, pp: number, q: number, t: number, seed: number): void {
  if (!s) return
  out.push(front((c) => { const sz = fitSize(c, k, s, x, y, size, o); neon(c, k, s, x, y, sz, o, color, power(pp, q, t, seed)) }))
}
const BIG = (o: ChipOpt = {}): ChipOpt => ({ kind: 'big', align: 'center', weight: 800, ...o })
const SM = (o: ChipOpt = {}): ChipOpt => ({ kind: 'plain', align: 'center', weight: 700, ...o })
const K = (id: string, name: string, at: 'behind' | 'side', draw: KwDraw): KwSpec2 => (at === 'behind' ? { id, name, at, kind: 'big', ent: 'pop', draw: allBehind(draw) } : { id, name, at, kind: 'pairBig', ent: 'pop', draw })
const L = (id: string, name: string, zone: 'behind' | 'side' | 'flow', draw: KwDraw): ListSpec2 => ({ id, name, kind: 'sCol', ent: 'pop', zone, draw: zone === 'behind' ? allBehind(draw) : draw })

// ── 关键词 ───────────────────────────────────────────────────────────
const sign: KwDraw = (k, w, p, q, t) => {
  // 招牌大字：头顶一排洋红大字灯牌，一个字一块、绕开头（左边几个、右边几个，人后），每个字各自通电；第二个词冰蓝小字挂在最后一个字右上
  const z = zonesOf(k).top
  const out: Placed2[] = []
  const a = w[0] ?? ''
  const { ch, xs, sz } = charsAround(k, a, Math.min(z.h * 0.5, k.S * 0.13), 0.06)
  const y = topY(k, z.y0 + sz * 0.6, k.head.top + sz * 0.05)
  ch.forEach((s, i) => lamp(out, k, s, xs[i]!, y, sz, BIG(), k.pen.accent, stagger(p, 0, 2), q, t, k.seed + i * 17))
  if (w[1]) lamp(out, k, w[1], (xs[ch.length - 1] ?? k.W / 2) + sz * 0.45, y - sz * 0.75, sz * 0.3, SM({ align: 'left' }), k.pen.accent2, stagger(p, 1, 2), q, t, k.seed + 1)
  return out
}
const twoTone: KwDraw = (k, w, p, q, t) => {
  // 双色灯管：头侧洋红大字，下面一行冰蓝小字
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const a = w[0] ?? ''
  const sz = sizeFor(a, z.w * 0.86, k.S * 0.085)
  lamp(out, k, a, z.cx, z.cy - sz * 0.35, sz, BIG(), k.pen.accent, stagger(p, 0, 2), q, t, k.seed + 2)
  lamp(out, k, w[1] ?? '', z.cx, z.cy + sz * 0.75, sz * 0.42, SM(), k.pen.accent2, stagger(p, 1, 2), q, t, k.seed + 3)
  return out
}
const arrowSign: KwDraw = (k, w, p, q, t) => {
  // 箭头灯：头侧一个词，一个冰蓝的大箭头灯指向头（一节一节地跑着亮）
  const zs = zonesOf(k)
  const z = zs.wide
  const out: Placed2[] = []
  const a = w[0] ?? ''
  const sz = sizeFor(a, z.w * 0.7, k.S * 0.075)
  const toHead = zs.wideLeft ? '➜' : '⬅'
  const xw = zs.wideLeft ? z.x0 + z.w * 0.05 : z.x1 - z.w * 0.05
  lamp(out, k, a, xw, z.cy, sz, BIG({ align: zs.wideLeft ? 'left' : 'right' }), k.pen.ink, stagger(p, 0, 2), q, t, k.seed + 4)
  const xa = zs.wideLeft ? z.x1 - sz * 0.5 : z.x0 + sz * 0.5
  out.push(front((c) => {
    const pw = power(stagger(p, 1, 2), q, t, k.seed + 5)
    const run = Math.floor(t * 4) % 3
    for (let i = 0; i < 3; i++) neon(c, k, toHead, xa + (zs.wideLeft ? -1 : 1) * (2 - i) * sz * 0.55, z.cy, sz * 0.7, SM(), k.pen.accent2, pw * (i === run ? 1 : 0.35))
  }))
  if (w[1]) lamp(out, k, w[1], xw, z.cy + sz * 0.95, sz * 0.38, SM({ align: zs.wideLeft ? 'left' : 'right' }), k.pen.accent2, stagger(p, 1.2, 2), q, t, k.seed + 6)
  return out
}
const openSign: KwDraw = (k, w, p, q, t) => {
  // 营业中小灯：头侧上面一块小小的 OPEN 灯（西文，冰蓝），下面洋红大字
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const a = w[0] ?? ''
  const sz = sizeFor(a, z.w * 0.86, k.S * 0.08)
  lamp(out, k, w[1] ?? 'OPEN', z.cx, z.cy - sz * 0.95, sz * 0.34, SM({ family: SIGN, weight: 800 }), k.pen.accent2, stagger(p, 0, 2), q, t, k.seed + 7)
  lamp(out, k, a, z.cx, z.cy + sz * 0.1, sz, BIG(), k.pen.accent, stagger(p, 1, 2), q, t, k.seed + 8)
  return out
}
const tube: KwDraw = (k, w, p, q, t) => {
  // 竖排灯管：一个词竖着一个字一个字排，从上往下一个个通电
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const ch = Array.from(w[0] ?? '').slice(0, 7)
  const sz = Math.min(z.w * 0.6, (z.h * 1.15) / Math.max(1, ch.length * 1.1), k.S * 0.09)
  const y0 = z.cy - ((ch.length - 1) * sz * 1.08) / 2
  ch.forEach((s, i) => lamp(out, k, s, z.cx, y0 + i * sz * 1.08, sz, BIG(), i % 2 ? k.pen.accent2 : k.pen.accent, stagger(p, i, ch.length, 0.1), q, t, k.seed + 10 + i))
  return out
}
const marquee: KwDraw = (k, w, p, q, t) => {
  // 跑马灯：头顶一行字（人后），上下各一排小灯泡顺着跑
  const z = zonesOf(k).top
  const out: Placed2[] = []
  const a = w[0] ?? ''
  // 字拆开绕开头（左边几个、右边几个），灯泡排从第一个字一直跑到最后一个字（中间经过头后）
  const { ch, xs, sz } = charsAround(k, a, Math.min(z.h * 0.42, k.S * 0.11), 0.1)
  const y = topY(k, z.y0 + sz * 1.0, k.head.top + sz * 0.1)
  const x0 = (xs[0] ?? k.W / 2) - sz * 0.7
  const x1 = (xs[ch.length - 1] ?? k.W / 2) + sz * 0.7
  const half = (x1 - x0) / 2
  ch.forEach((s, i) => lamp(out, k, s, xs[i]!, y, sz, BIG(), k.pen.ink, stagger(p, 0, 2), q, t, k.seed + 20 + i * 7))
  out.push(front((c) => {
    const pw = power(stagger(p, 0.6, 2), q, t, k.seed + 21)
    if (pw <= 0) return
    const n = Math.max(8, Math.round((half * 2) / (sz * 0.35)))
    for (const yy of [y - sz * 0.85, y + sz * 0.85]) for (let i = 0; i <= n; i++) {
      const on = (i + Math.floor(t * 6)) % 3 === 0
      c.save(); c.globalAlpha *= pw * (on ? 1 : 0.3); c.fillStyle = k.pen.accent; c.shadowColor = k.pen.accent; c.shadowBlur = sz * 0.3
      c.beginPath(); c.arc(lerp(x0, x1, i / n), yy, sz * 0.06, 0, Math.PI * 2); c.fill(); c.restore()
    }
  }))
  return out
}
export const KW13: KwSpec2[] = [
  K('k01', '头顶 · 招牌大字', 'behind', sign), K('k02', '头侧 · 双色灯管', 'side', twoTone), K('k03', '头侧 · 箭头灯', 'side', arrowSign),
  K('k04', '头侧 · 营业中小灯', 'side', openSign), K('k05', '头侧 · 竖排灯管', 'side', tube), K('k06', '头顶 · 跑马灯', 'behind', marquee)
]

// ── 并列词 / 文字流程图 ──────────────────────────────────────────────
const menu: KwDraw = (k, items, p, q, t) => {
  // 霓虹菜单：每条前面一颗冰蓝的灯点，条目洋红 / 白交替，一条条通电
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const L0 = items.slice(0, 5)
  const sz = Math.min(z.h / (L0.length * 1.7), ...L0.map((s) => sizeFor(s, z.w * 0.75, k.S * 0.06)))
  const y0 = z.cy - ((L0.length - 1) * sz * 1.6) / 2
  L0.forEach((s, i) => {
    const y = y0 + i * sz * 1.6
    const pp = stagger(p, i, L0.length)
    lamp(out, k, '●', z.x0 + sz * 0.4, y, sz * 0.45, SM(), k.pen.accent2, pp, q, t, k.seed + 30 + i)
    lamp(out, k, s, z.x0 + sz * 1.1, y, sz, BIG({ align: 'left' }), i % 2 ? k.pen.ink : k.pen.accent, pp, q, t, k.seed + 40 + i)
  })
  return out
}
const arrowChain: KwDraw = (k, items, p, q, t) => {
  // 灯牌箭头链（文字流程图）：头顶一排灯牌（绕开头），中间是冰蓝的箭头灯
  const z = zonesOf(k).top
  const out: Placed2[] = []
  const L0 = items.slice(0, 4)
  const parts: Array<{ s: string; arrow: boolean; i: number }> = []
  L0.forEach((s, i) => { if (i) parts.push({ s: '➜', arrow: true, i: i - 0.5 }); parts.push({ s, arrow: false, i }) })
  let sz = Math.min(k.S * 0.075, z.h * 0.4)
  let xs: number[] | null = null
  for (let n = 0; n < 8 && !xs; n++) { xs = rowAround(k, parts.map((x) => estW(x.s, sz) + sz * 0.4), sz * 0.2); if (!xs) sz *= 0.85 }
  const y = topY(k, z.y0 + sz * 0.8, k.head.top + sz * 0.3)
  parts.forEach((x, j) => lamp(out, k, x.s, xs ? xs[j]! : k.W * ((j + 0.5) / parts.length), y, x.arrow ? sz * 0.8 : sz, x.arrow ? SM() : BIG(), x.arrow ? k.pen.accent2 : x.i === L0.length - 1 ? k.pen.accent : k.pen.ink, stagger(p, x.i, L0.length), q, t, k.seed + 50 + j))
  return out
}
const blinkPick: KwDraw = (k, items, p, q, t) => {
  // 闪烁二选一（文字流程图）：上面一个问题，下面两个选项轮流亮，停稳后只剩最后一个亮着
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  // 只给了两项时不画问题，两项直接轮流亮
  const a = items.length >= 3 ? items[0] ?? '' : ''
  const opts = items.length >= 3 ? items.slice(1, 3) : items.slice(0, 2)
  const sz = Math.min(sizeFor(a, z.w * 0.8, k.S * 0.065), ...opts.map((s) => sizeFor(s, z.w * 0.8, k.S * 0.06)))
  lamp(out, k, a, z.cx, z.cy - sz * 1.3, sz, BIG(), k.pen.ink, stagger(p, 0, 3), q, t, k.seed + 60)
  opts.forEach((s, i) => out.push(front((c) => {
    const pp = stagger(p, 1 + i * 0.4, 3)
    const settle = pp >= 1
    const lit = settle ? i === opts.length - 1 : Math.floor(t * 5) % opts.length === i
    const y = z.cy + i * sz * 1.25 - (a ? 0 : sz * 0.6)
    const sz2 = fitSize(c, k, s, z.cx, y, sz, BIG())
    neon(c, k, s, z.cx, y, sz2, BIG(), i === opts.length - 1 ? k.pen.accent : k.pen.accent2, power(pp, q, t, k.seed + 61 + i) * (lit ? 1 : 0.22))
  })))
  return out
}
const duel: KwDraw = (k, items, p, q, t) => {
  // 两侧对立灯牌：头左边洋红、右边冰蓝，头顶一个小小的「VS」灯
  const zs = zonesOf(k)
  const out: Placed2[] = []
  const a = items[0] ?? ''
  const b = items[1] ?? ''
  const sz = Math.min(sizeFor(a, zs.left.w * 0.9, k.S * 0.08), sizeFor(b, zs.right.w * 0.9, k.S * 0.08))
  lamp(out, k, a, zs.left.cx, zs.left.cy - (tall(k) ? 0 : k.head.h * 0.1), sz, BIG(), k.pen.accent, stagger(p, 0, 3), q, t, k.seed + 70)
  lamp(out, k, b, zs.right.cx, zs.right.cy - (tall(k) ? 0 : k.head.h * 0.1), sz, BIG(), k.pen.accent2, stagger(p, 1, 3), q, t, k.seed + 71)
  lamp(out, k, 'VS', k.W / 2, Math.max(k.S * 0.06, k.head.top - k.S * 0.02), sz * 0.4, SM({ family: SIGN, weight: 800 }), k.pen.ink, stagger(p, 2, 3), q, t, k.seed + 72)
  return out
}
const ring: KwDraw = (k, items, p, q, t) => {
  // 循环跑灯（文字流程图）：头侧几个词围成一圈，一颗亮点沿着圈一直跑，跑到谁谁亮
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const L0 = items.slice(0, 4)
  const n = L0.length
  const R = Math.min(z.w, z.h) * 0.33
  const sz = Math.min(R * 0.4, ...L0.map((s) => sizeFor(s, R * 1.1, k.S * 0.055)))
  out.push(front((c) => {
    const pw = power(stagger(p, 0, 2), q, t, k.seed + 80)
    if (pw <= 0) return
    const a = -Math.PI / 2 + t * 1.6
    c.save(); c.globalAlpha *= pw; c.strokeStyle = k.pen.accent2; c.lineWidth = Math.max(1.5, k.u * 2.5); c.shadowColor = k.pen.accent2; c.shadowBlur = k.S * 0.02
    c.beginPath(); c.arc(z.cx, z.cy, R, 0, Math.PI * 2); c.stroke()
    c.fillStyle = '#FFFFFF'; c.beginPath(); c.arc(z.cx + Math.cos(a) * R, z.cy + Math.sin(a) * R, k.S * 0.01, 0, Math.PI * 2); c.fill(); c.restore()
  }))
  L0.forEach((s, i) => out.push(front((c) => {
    const an = -Math.PI / 2 + (i / n) * Math.PI * 2
    const cur = ((((t * 1.6) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2) * n
    const lit = Math.floor(cur + 0.5) % n === i
    const x = z.cx + Math.cos(an) * R
    const y = z.cy + Math.sin(an) * R
    neon(c, k, s, x, y, fitSize(c, k, s, x, y, sz, BIG()), BIG(), k.pen.accent, power(stagger(p, 0.5 + i * 0.3, 2), q, t, k.seed + 81 + i) * (lit ? 1 : 0.5))
  })))
  return out
}
const toggle: KwDraw = (k, items, p, q, t) => {
  // 开关（文字流程图）：上面一个问题；ON → 第二项（亮），OFF → 第三项（暗着）
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  // 只给了两项时不画问题：ON → 第一项，OFF → 第二项
  const ask = items.length >= 3
  const a = ask ? (items[0] ?? '').replace(/[？?]$/, '') + '？' : ''
  const [on, off] = ask ? [items[1] ?? '', items[2] ?? ''] : [items[0] ?? '', items[1] ?? '']
  const sz = Math.min(ask ? sizeFor(a, z.w * 0.85, k.S * 0.065) : k.S * 0.065, ...[on, off].map((s) => sizeFor(`OFF ➜ ${s}`, z.w * 0.9, k.S * 0.055)))
  if (ask) lamp(out, k, a, z.cx, z.cy - sz * 1.3, sz, BIG(), k.pen.ink, stagger(p, 0, 3), q, t, k.seed + 90)
  lamp(out, k, `ON ➜ ${on}`, z.cx, z.cy, sz * 0.85, BIG(), k.pen.accent2, stagger(p, 1, 3), q, t, k.seed + 91)
  out.push(front((c) => { const s = `OFF ➜ ${off}`; neon(c, k, s, z.cx, z.cy + sz * 1.15, fitSize(c, k, s, z.cx, z.cy + sz * 1.15, sz * 0.85, BIG()), BIG(), k.pen.accent, power(stagger(p, 1.6, 3), q, t, k.seed + 92) * 0.35) }))
  return out
}
export const LIST13: ListSpec2[] = tallRows({ l01: { mark: ['●', '●', '●', '●', '●'] } }, [
  L('l01', '霓虹菜单', 'side', menu), L('l02', '流程 · 灯牌箭头链（头顶）', 'behind', arrowChain), L('l03', '流程 · 闪烁二选一', 'flow', blinkPick),
  L('l04', '两侧对立灯牌', 'side', duel), L('l05', '流程 · 循环跑灯', 'flow', ring), L('l06', '流程 · 开关 ON / OFF', 'flow', toggle)
])

// ── 字幕 ─────────────────────────────────────────────────────────────
const S = (id: string, name: string, kind: ChestSpec['kind'], draw: SubDraw): ChestSpec => ({ id, name, kind, draw })
const segDraw = (c: Ctx, o: Parameters<SubDraw>[1], segs: Array<[string, string]>, sz: number, a: number): void => {
  const ws = segs.map(([s]) => measure(c, o, s, sz, SM()))
  let x = o.x - ws.reduce((m, w) => m + w, 0) / 2
  segs.forEach(([s, col], i) => { if (s) neon(c, o, s, x, o.y, sz, SM({ align: 'left' }), col, a); x += ws[i]! })
}
const subGlow: SubDraw = (c, o) => {
  // 白字整句发光，重点词洋红
  const sp = subParts(o.text)
  const sz = subSize(c, o, sp.plain, o.W * 0.8, SM())
  segDraw(c, o, [[sp.before, o.pen.ink], [sp.key, o.pen.accent], [sp.after, o.pen.ink]], sz, power(c01(o.st / 0.35), 0, o.t, 7))
}
const subLight: SubDraw = (c, o) => {
  // 逐字通电：一个字一个字闪着亮起来
  const sp = subParts(o.text)
  const sz = subSize(c, o, sp.plain, o.W * 0.8, SM())
  const ch = Array.from(sp.plain)
  const ws = ch.map((s) => measure(c, o, s, sz, SM()))
  let x = o.x - ws.reduce((m, w) => m + w, 0) / 2
  const kb = Array.from(sp.before).length
  const ke = kb + Array.from(sp.key).length
  ch.forEach((s, i) => { neon(c, o, s, x, o.y, sz, SM({ align: 'left' }), i >= kb && i < ke ? o.pen.accent : o.pen.ink, power(c01((o.st - i * 0.03) / 0.25), 0, o.t, i)); x += ws[i]! })
}
const subDuo: SubDraw = (c, o) => {
  // 双色：前半冰蓝、重点词洋红、后半白
  const sp = subParts(o.text)
  const sz = subSize(c, o, sp.plain, o.W * 0.8, SM())
  segDraw(c, o, [[sp.before, o.pen.accent2], [sp.key, o.pen.accent], [sp.after, o.pen.ink]], sz, power(c01(o.st / 0.3), 0, o.t, 3))
}
const subTube: SubDraw = (c, o) => {
  // 整句下面一根冰蓝灯管，灯管先亮、字后亮
  const sp = subParts(o.text)
  const sz = subSize(c, o, sp.plain, o.W * 0.78, SM())
  const w = measure(c, o, sp.plain, sz, SM())
  const a = power(c01(o.st / 0.3), 0, o.t, 5)
  c.save(); c.globalAlpha *= a; c.strokeStyle = o.pen.accent2; c.lineWidth = Math.max(2, o.S * 0.004); c.lineCap = 'round'; c.shadowColor = o.pen.accent2; c.shadowBlur = o.S * 0.02
  c.beginPath(); c.moveTo(o.x - w / 2, o.y + sz * 0.75); c.lineTo(o.x + w / 2, o.y + sz * 0.75); c.stroke(); c.restore()
  segDraw(c, o, [[sp.before, o.pen.ink], [sp.key, o.pen.accent], [sp.after, o.pen.ink]], sz, power(c01((o.st - 0.12) / 0.3), 0, o.t, 6))
}
export const SUB13: ChestSpec[] = [S('s01', '霓虹整句', 'plain', subGlow), S('s02', '逐字通电', 'plain', subLight), S('s03', '冰蓝 + 洋红双色', 'plain', subDuo), S('s04', '灯管下划线', 'plain', subTube)]

// ── MG（砖墙 / 夜色上的霓虹） ────────────────────────────────────────
export const MG13_KINDS = ['nSign', 'nArrows', 'nMeter', 'nChat', 'nAim', 'nScale', 'nShirt', 'nLoop'] as const
export type Mg13Kind = (typeof MG13_KINDS)[number]
const SET13: ReadonlySet<string> = new Set(MG13_KINDS)
export const isMg13 = (s: string): s is Mg13Kind => SET13.has(s)
export const MG13_DEFAULTS: Record<Mg13Kind, DemoData> = {
  nSign: { a: '卖得动', b: 'OPEN' },
  nArrows: { a: '对的人', note: '所有箭头都指向他' },
  nMeter: { title: '谁的意见算数（示意）', items: ['你自己', '家里人', '真朋友'], nums: [2, 3, 9] },
  nChat: { items: ['太普通了', '我不会买', '颜色不对'], a: '真朋友说的真话' },
  nAim: { a: '就是他', note: '想穿你衣服的人' },
  nScale: { items: ['你的意见', '买家的意见'] },
  nShirt: { a: '画出来', b: '第一版' },
  nLoop: { items: ['画', '问', '改'] }
}
export function drawMg13(c: Ctx, kind: Mg13Kind, b0: Box, d0: DemoData, p: number, t: number, pen: Pen, g: Geo): void {
  const def = MG13_DEFAULTS[kind]
  const { K: KK, d } = startDemo(c, b0, d0, def, p, t, pen, g)
  /** 发光的线 / 字（设计坐标） */
  const glow = (pts: V[], color: string, a: number, w = 1.4): void => {
    if (a <= 0) return
    c.save(); c.globalAlpha *= a; c.strokeStyle = color; c.lineWidth = Math.max(1.5, w * KK.k * 0.6); c.lineCap = 'round'; c.lineJoin = 'round'; c.shadowColor = color; c.shadowBlur = KK.k * 2.4
    c.beginPath(); pts.forEach((v, i) => { const [x, y] = P(KK, v[0], v[1]); if (i) c.lineTo(x, y); else c.moveTo(x, y) }); c.stroke(); c.restore()
  }
  const word = (s: string, x: number, y: number, size: number, color: string, a: number, o: ChipOpt = {}): void => {
    if (a <= 0) return
    c.save(); c.globalAlpha *= a
    const [px, py] = P(KK, x, y)
    txt(c, s, px, py, size * 1.3 * KK.k, { family: o.family ?? pen.head, weight: 800, align: o.align ?? 'center', color, shadow: color, blur: size * KK.k * 0.8 })
    c.restore()
  }
  const pw = (i: number, n: number, sd: number): number => power(seq(KK, i, n), 0, t, sd)
  c.save()
  switch (kind) {
    case 'nSign': {
      // 一块灯牌：一圈洋红灯管框，中间冰蓝大字，右上一个小 OPEN 闪着
      glow(rect(16, 14, 68, 34), pen.accent, pw(0, 3, 1), 1.8)
      glow(rect(18, 16, 64, 30), pen.accent, pw(0.2, 3, 2) * 0.5, 0.8)
      word(d.a ?? '', 50, 31, 8, pen.accent2, pw(1, 3, 3))
      word(d.b ?? '', 78, 9, 3, pen.ink, pw(2, 3, 4) * (Math.floor(t * 2) % 2 ? 1 : 0.3), { family: SIGN })
      break
    }
    case 'nArrows': {
      // 四面八方的霓虹箭头一节节亮着指向正中的一个人
      for (let i = 0; i < 6; i++) {
        const an = (i / 6) * Math.PI * 2
        const [x0, y0] = [50 + Math.cos(an) * 40, 31 + Math.sin(an) * 26]
        const [x1, y1] = [50 + Math.cos(an) * 12, 31 + Math.sin(an) * 9]
        const pp = seq(KK, i * 0.2, 2.4)
        glow([[x0, y0], [lerp(x0, x1, E.out(pp)), lerp(y0, y1, E.out(pp))]], i % 2 ? pen.accent : pen.accent2, power(pp, 0, t, 10 + i), 1.2)
      }
      glow(arc(50, 26, 3, 3), pen.ink, pw(1.4, 2.4, 20)); glow(arc(50, 36, 6, 6.5, Math.PI, Math.PI * 2), pen.ink, pw(1.4, 2.4, 21))
      word(d.a ?? '', 50, 52, 4, pen.accent, pw(2, 2.4, 22))
      if (d.note) word(d.note, 50, 59, 2.4, pen.ink, pw(2.2, 2.4, 23) * 0.8)
      break
    }
    case 'nMeter': {
      // 灯条电平：每行一排灯格，亮的格数按数（示意），最后一行洋红
      const L0 = its(d, def, 4)
      const N = (d.nums && d.nums.length ? d.nums : def.nums) ?? []
      L0.forEach((s, i) => {
        const y = 14 + i * 13
        word(s, 18, y, 3, pen.ink, pw(i, L0.length + 1, 30 + i), { align: 'center' })
        const lit = Math.round((N[i] ?? 0) * E.out(seq(KK, i, L0.length + 1)))
        for (let j = 0; j < 10; j++) { const on = j < lit; c.save(); c.globalAlpha *= on ? 1 : 0.18; c.fillStyle = i === L0.length - 1 ? pen.accent : pen.accent2; if (on) { c.shadowColor = c.fillStyle; c.shadowBlur = KK.k * 2 } const [x, yy] = P(KK, 32 + j * 6, y - 2.4); c.fillRect(x, yy, KK.k * 4.4, KK.k * 4.8); c.restore() }
      })
      break
    }
    case 'nChat': {
      // 霓虹对话框：三个灯管对话框一个个亮，里面是真话
      const L0 = its(d, def, 3)
      L0.forEach((s, i) => {
        const x = 20 + i * 30
        const y = 24 + (i % 2) * 10
        const a = pw(i * 0.7, L0.length * 0.7 + 1, 40 + i)
        glow([...arc(x, y, 13, 7, 0.3, Math.PI * 2 - 0.3, 30), [x + 6, y + 9], [x + 11, y + 4]], i === 1 ? pen.accent : pen.accent2, a, 1.2)
        word(s, x, y, 2.8, pen.ink, a)
      })
      word(d.a ?? '', 50, 56, 3.4, pen.accent, pw(2.4, 3.2, 45))
      break
    }
    case 'nAim': {
      // 准星：一排人点，一个冰蓝准星慢慢收到其中一个上面，锁住后变洋红
      for (let i = 0; i < 9; i++) { const x = 10 + i * 10; glow(arc(x, 32, 2.2, 2.2), pen.ink, 0.5 * pw(i * 0.1, 2, 50 + i), 0.8) }
      const e = E.inOut(seq(KK, 0.8, 2.4))
      const R0 = lerp(22, 5, e)
      const col = e >= 1 ? pen.accent : pen.accent2
      glow(arc(60, 32, R0, R0), col, pw(0.8, 2.4, 60))
      glow([[60 - R0 - 3, 32], [60 - R0 + 2, 32]], col, pw(0.8, 2.4, 61)); glow([[60 + R0 - 2, 32], [60 + R0 + 3, 32]], col, pw(0.8, 2.4, 62))
      word(d.a ?? '', 60, 12, 4, pen.accent, pw(1.9, 2.4, 63))
      if (d.note) word(d.note, 50, 56, 2.6, pen.ink, pw(2.2, 2.4, 64) * 0.8)
      break
    }
    case 'nScale': {
      // 霓虹天平：横梁慢慢歪向「买家的意见」那边
      const L0 = its(d, def, 2)
      const tilt = E.inOut(seq(KK, 1, 3)) * 0.22
      const [ex, ey] = [Math.cos(tilt) * 30, Math.sin(tilt) * 30]
      glow([[50, 18], [50, 52]], pen.ink, pw(0, 3, 70)); glow([[40, 52], [60, 52]], pen.ink, pw(0, 3, 71))
      glow([[50 - ex, 18 - ey], [50 + ex, 18 + ey]], pen.accent2, pw(0.5, 3, 72), 1.6)
      word(L0[0] ?? '', 50 - ex, 30 - ey, 3.4, pen.accent2, pw(1.4, 3, 73)); word(L0[1] ?? '', 50 + ex, 30 + ey, 4, pen.accent, pw(1.8, 3, 74))
      break
    }
    case 'nShirt': {
      // 灯管 T 恤：一根洋红灯管顺着描出一件 T 恤，旁边冰蓝字
      const tee: V[] = [[38, 12], [26, 16], [20, 26], [27, 29], [30, 23], [30, 50], [62, 50], [62, 23], [65, 29], [72, 26], [66, 16], [54, 12], [46, 17], [38, 12]]
      const r = E.inOut(seq(KK, 0, 2.4))
      const n = Math.max(2, Math.ceil(tee.length * r))
      glow(tee.slice(0, n), pen.accent, power(seq(KK, 0, 2.4), 0, t, 80), 1.6)
      word(d.a ?? '', 82, 26, 4.2, pen.accent2, pw(1.6, 2.4, 81))
      word(d.b ?? '', 82, 34, 2.6, pen.ink, pw(1.9, 2.4, 82))
      break
    }
    case 'nLoop': {
      // 跑灯环：三个词在环上，一颗亮点绕着跑，跑到谁谁亮
      const L0 = its(d, def, 4)
      const n = L0.length
      glow(arc(50, 31, 26, 20), pen.accent2, pw(0, 2, 90), 1.2)
      const a0 = -Math.PI / 2 + t * 1.5
      const [dx, dy] = P(KK, 50 + Math.cos(a0) * 26, 31 + Math.sin(a0) * 20)
      c.save(); c.fillStyle = '#FFFFFF'; c.shadowColor = '#FFFFFF'; c.shadowBlur = KK.k * 3; c.beginPath(); c.arc(dx, dy, KK.k * 1.1, 0, Math.PI * 2); c.fill(); c.restore()
      L0.forEach((s, i) => { const an = -Math.PI / 2 + (i / n) * Math.PI * 2; const cur = (((a0 + Math.PI / 2) / (Math.PI * 2)) * n) % n; const lit = Math.floor(cur + 0.5) % n === i; word(s, 50 + Math.cos(an) * 26, 31 + Math.sin(an) * 20, 5, pen.accent, pw(0.6 + i * 0.3, 2, 91 + i) * (lit ? 1 : 0.45)) })
      break
    }
  }
  c.restore()
}
