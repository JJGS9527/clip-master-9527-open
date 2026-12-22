/**
 * 叙事排版 风格17「竖排题跋」：主画面上的字竖着排，像书画上的题跋。大字龙藏体行书、小字细宋，朱砂红一种强调色，印章是细线方框里两个字；
 * 字进场像毛笔从上往下写下来（一列一列揭开），印章「按」上去；出场墨色慢慢淡掉。版面元素是题跋自己的：竖排一行、竖排加印、横批、双行竖排、落款、批注小字、
 * 竖排条目、竖排承接、甲乙丙、一分为二、对联、周而复始。MG 页是宣纸 / 绫裱（卷轴、山水、印谱、竹简、圆相、梅枝、折扇、阴阳）。
 * 规则同风格8：跟踪点锁在正中、主画面上只有字（和印章的细框）、只在全屏 MG / 素材进出时硬切。
 */
import { c01, E, lerp, type Box, type ChipOpt, type Ctx, type DemoData, type Geo, type Pen } from './pushKit'
import { arc, dot, its, lab, labIn, ln, rect, seq, startDemo, type V } from './premiumMg'
import { allBehind, estW, front, rowAround, stagger, subParts, subSize, tall, topY, zonesOf } from './lockKit'
import { type ChestSpec, type Ctx2, type KwDraw, type KwSpec2, type ListSpec2, type Placed2, type SubDraw } from './trackKit'

const BRUSH = (o: ChipOpt = {}): ChipOpt => ({ kind: 'big', align: 'center', weight: 400, spacing: 0, ...o })
const FINE = (o: ChipOpt = {}): ChipOpt => ({ kind: 'plain', align: 'center', weight: 300, ...o })
const chars = (s: string): string[] => Array.from(s).filter((x) => x.trim())
/** 一列竖排：从 y0 往下一个字一个字排，按 pp 从上往下「写」出来；出场淡掉 */
function vcol(c: Ctx, k: { pen: Pen }, s: string, x: number, y0: number, sz: number, o: ChipOpt, pp: number, q: number, gap = 1.05): void {
  if (pp <= 0 || q >= 1) return
  const ch = chars(s)
  const n = ch.length
  c.save()
  c.globalAlpha *= 1 - E.in(q)
  c.beginPath(); c.rect(x - sz, y0 - sz * 0.6, sz * 2, (n * sz * gap + sz * 0.3) * E.inOut(c01(pp))); c.clip()
  ch.forEach((t0, i) => k.pen.chip(c, t0, x, y0 + i * sz * gap, sz, o))
  c.restore()
}
const colH = (s: string, sz: number, gap = 1.05): number => chars(s).length * sz * gap
function col(out: Placed2[], k: Ctx2, s: string, x: number, y0: number, sz: number, o: ChipOpt, pp: number, q: number): void {
  if (!s) return
  // 竖排一列不能出画：太长按画面高收字号
  const maxH = k.H * 0.8
  const n = Math.max(1, chars(s).length)
  const sz2 = Math.min(sz, maxH / (n * 1.05))
  out.push(front((c) => vcol(c, k, s, x, Math.max(k.S * 0.05 + sz2 * 0.5, Math.min(y0, k.H - k.S * 0.05 - n * sz2 * 1.05)), sz2, o, pp, q)))
}
/** 印章：朱砂细方框（「按」上去：先大后小），里面一两个字 */
function seal(out: Placed2[], k: Ctx2, s: string, x: number, y: number, r: number, pp: number, q: number): void {
  const ch = chars(s).slice(0, 2)
  if (!ch.length) return
  out.push(front((c) => {
    const e = c01(pp)
    if (e <= 0 || q >= 1) return
    const sc = lerp(1.6, 1, E.out(e))
    c.save(); c.globalAlpha *= c01(e * 3) * (1 - q)
    c.translate(x, y); c.scale(sc, sc); c.rotate(-0.04)
    c.strokeStyle = k.pen.accent; c.lineWidth = Math.max(2, r * 0.12)
    c.strokeRect(-r, -r, r * 2, r * 2)
    if (ch.length === 1) k.pen.chip(c, ch[0]!, 0, 0, r * 1.35, FINE({ color: k.pen.accent, weight: 600 }))
    else { k.pen.chip(c, ch[0]!, 0, -r * 0.48, r * 0.85, FINE({ color: k.pen.accent, weight: 600 })); k.pen.chip(c, ch[1]!, 0, r * 0.48, r * 0.85, FINE({ color: k.pen.accent, weight: 600 })) }
    c.restore()
  }))
}
const K = (id: string, name: string, at: 'behind' | 'side', draw: KwDraw): KwSpec2 => (at === 'behind' ? { id, name, at, kind: 'big', ent: 'drop', draw: allBehind(draw) } : { id, name, at, kind: 'pairBig', ent: 'drop', draw })
const L = (id: string, name: string, zone: 'behind' | 'side' | 'flow', draw: KwDraw): ListSpec2 => ({ id, name, kind: 'sCol', ent: 'drop', zone, draw: zone === 'behind' ? allBehind(draw) : draw })
/** 头侧那一块里竖排的中心 x：靠脸那边留出一个字的空 */
const sideX = (k: Ctx2, frac: number): number => { const zs = zonesOf(k); const z = vzone(k); return zs.wideLeft && !tall(k) ? z.x1 - z.w * frac : z.x0 + z.w * frac }
/** 竖排的字要高度：竖屏时一律放胸前那块（比头顶那块高），横屏 / 方屏照旧放头宽的那一侧 */
function vzone(k: Ctx2): ReturnType<typeof zonesOf>['wide'] { const zs = zonesOf(k); return tall(k) ? zs.right : zs.wide }

// ── 关键词 ───────────────────────────────────────────────────────────
const single: KwDraw = (k, w, p, q) => {
  // 竖排一行：头侧一列行书大字，旁边一列朱砂细宋小字（第二个词）
  const z = vzone(k)
  const out: Placed2[] = []
  const a = w[0] ?? ''
  const sz = Math.min(z.w * 0.32, (z.h * 1.1) / Math.max(1, chars(a).length * 1.05), k.S * 0.1)
  const x = sideX(k, 0.35)
  const y0 = z.cy - colH(a, sz) / 2 + sz * 0.5
  col(out, k, a, x, y0, sz, BRUSH(), stagger(p, 0, 2), q)
  col(out, k, w[1] ?? '', x + ((zonesOf(k).wideLeft && !tall(k)) ? -sz * 1.1 : sz * 1.1), y0 + sz * 0.3, sz * 0.38, FINE({ acc: true }), stagger(p, 1, 2), q)
  return out
}
const withSeal: KwDraw = (k, w, p, q) => {
  // 竖排加印：一列行书大字，字尾下面按一方朱砂印（第二个词的前两个字，没有就是「记」）
  const z = vzone(k)
  const out: Placed2[] = []
  const a = w[0] ?? ''
  const sz = Math.min(z.w * 0.34, (z.h * 0.95) / Math.max(1, chars(a).length * 1.05 + 0.8), k.S * 0.1)
  const x = sideX(k, 0.45)
  const y0 = z.cy - (colH(a, sz) + sz) / 2 + sz * 0.5
  col(out, k, a, x, y0, sz, BRUSH(), stagger(p, 0, 2), q)
  seal(out, k, w[1] || '记', x, y0 + colH(a, sz) + sz * 0.15, sz * 0.32, stagger(p, 1.4, 2), q)
  return out
}
const banner: KwDraw = (k, w, p, q) => {
  // 横批：头顶一行行书大字，一个字一个字排，绕开头（左边几个、右边几个，人后）
  const z = zonesOf(k).top
  const out: Placed2[] = []
  const ch = chars(w[0] ?? '')
  let sz = Math.min(z.h * 0.5, k.S * 0.11)
  let xs: number[] | null = null
  for (let i = 0; i < 8 && !xs; i++) { xs = rowAround(k, ch.map(() => sz * 1.05), sz * 0.15); if (!xs) sz *= 0.85 }
  const y = topY(k, z.y0 + sz * 0.6, k.head.top + sz * 0.1)
  ch.forEach((t0, i) => out.push(front((c) => { const pp = stagger(p, i, ch.length, 0.12); if (pp <= 0 || q >= 1) return; c.save(); c.globalAlpha *= c01(pp * 2) * (1 - E.in(q)); c.translate(0, (1 - E.out(pp)) * -sz * 0.2); k.pen.chip(c, t0, xs ? xs[i]! : k.W * ((i + 0.5) / ch.length), y, sz, BRUSH()); c.restore() })))
  if (w[1]) seal(out, k, w[1], (xs ? xs[ch.length - 1]! : k.W * 0.8) + sz * 0.9, y + sz * 0.2, sz * 0.25, stagger(p, ch.length * 0.12 + 0.6, ch.length * 0.12 + 1), q)
  return out
}
const twoCols: KwDraw = (k, w, p, q) => {
  // 双行竖排：右边一列行书大字，左边一列细宋小字（从右往左读）
  const z = vzone(k)
  const out: Placed2[] = []
  const [a, b] = [w[0] ?? '', w[1] ?? '']
  const sz = Math.min(z.w * 0.3, (z.h * 1.05) / Math.max(1, chars(a).length * 1.05), k.S * 0.095)
  const xr = sideX(k, (zonesOf(k).wideLeft && !tall(k)) ? 0.3 : 0.65)
  const y0 = z.cy - colH(a, sz) / 2 + sz * 0.5
  col(out, k, a, xr, y0, sz, BRUSH(), stagger(p, 0, 2), q)
  col(out, k, b, xr - sz * 1.15, y0 + sz * 0.6, sz * 0.5, FINE(), stagger(p, 1, 2), q)
  return out
}
const signoff: KwDraw = (k, w, p, q) => {
  // 落款：一列细宋小字（这个词），下面一列更小的「某年某月」式记日（第二个词，没有就「记之」），最后按一小方印
  const z = vzone(k)
  const out: Placed2[] = []
  const a = w[0] ?? ''
  const sz = Math.min(z.w * 0.22, (z.h * 0.8) / Math.max(1, chars(a).length * 1.05 + 2), k.S * 0.065)
  const x = sideX(k, 0.4)
  const y0 = z.cy - (colH(a, sz) + sz * 2) / 2 + sz * 0.5
  col(out, k, a, x, y0, sz, BRUSH(), stagger(p, 0, 3), q)
  const tail = w[1] || '记之'
  col(out, k, tail, x, y0 + colH(a, sz) + sz * 0.3, sz * 0.5, FINE(), stagger(p, 1, 3), q)
  seal(out, k, '印', x, y0 + colH(a, sz) + sz * 0.3 + colH(tail, sz * 0.5) + sz * 0.45, sz * 0.28, stagger(p, 2, 3), q)
  return out
}
const annotate: KwDraw = (k, w, p, q) => {
  // 批注：一个特别大的行书字（词的第一个字），右上方一列朱砂小字批注（整个词 + 第二个词）
  const z = vzone(k)
  const out: Placed2[] = []
  const a = w[0] ?? ''
  const big = chars(a)[0] ?? ''
  const sz = Math.min(z.w * 0.55, z.h * 0.6, k.S * 0.2)
  const x = sideX(k, 0.42)
  out.push(front((c) => { const pp = stagger(p, 0, 2); if (pp <= 0 || q >= 1) return; c.save(); c.globalAlpha *= c01(pp * 2) * (1 - E.in(q)); const s0 = lerp(1.12, 1, E.out(pp)); c.translate(x, z.cy); c.scale(s0, s0); k.pen.chip(c, big, 0, 0, sz, BRUSH()); c.restore() }))
  const note = w[1] ? `${a}·${w[1]}` : a
  col(out, k, note, x + ((zonesOf(k).wideLeft && !tall(k)) ? -sz * 0.75 : sz * 0.75), z.cy - sz * 0.45, sz * 0.18, FINE({ acc: true, weight: 500 }), stagger(p, 1, 2), q)
  return out
}
export const KW17: KwSpec2[] = [
  K('k01', '头侧 · 竖排一行', 'side', single), K('k02', '头侧 · 竖排加印', 'side', withSeal), K('k03', '头顶 · 横批', 'behind', banner),
  K('k04', '头侧 · 双行竖排', 'side', twoCols), K('k05', '头侧 · 落款', 'side', signoff), K('k06', '头侧 · 大字批注', 'side', annotate)
]

// ── 并列词 / 文字流程图 ──────────────────────────────────────────────
const columnsR: KwDraw = (k, items, p, q) => {
  // 竖排条目：几个条目各占一列，从右往左排
  const z = vzone(k)
  const out: Placed2[] = []
  const L0 = items.slice(0, 5)
  const n = L0.length
  const cw = z.w / n
  const sz = Math.min(cw * 0.6, ...L0.map((s) => (z.h * 1.1) / Math.max(1, chars(s).length * 1.05)), k.S * 0.075)
  const top = z.cy - Math.max(...L0.map((s) => colH(s, sz))) / 2 + sz * 0.5
  L0.forEach((s, i) => col(out, k, s, z.x1 - cw * (i + 0.5), top, sz, i === 0 ? BRUSH({ acc: true }) : BRUSH(), stagger(p, i, n), q))
  return out
}
const chainR: KwDraw = (k, items, p, q) => {
  // 竖排承接（文字流程图）：条目一列一列从右往左，列和列之间一个朱砂小「←」
  const z = vzone(k)
  const out: Placed2[] = []
  const L0 = items.slice(0, 4)
  const n = L0.length
  const cw = z.w / n
  const sz = Math.min(cw * 0.5, ...L0.map((s) => (z.h * 0.95) / Math.max(1, chars(s).length * 1.05)), k.S * 0.07)
  L0.forEach((s, i) => {
    const x = z.x1 - cw * (i + 0.5)
    col(out, k, s, x, z.cy - colH(s, sz) / 2 + sz * 0.5, sz, BRUSH({ acc: i === n - 1 }), stagger(p, i, n), q)
    if (i < n - 1) out.push(front((c) => { const pp = stagger(p, i + 0.6, n); if (pp <= 0 || q >= 1) return; c.save(); c.globalAlpha *= c01(pp * 2) * (1 - q); k.pen.chip(c, '←', x - cw / 2, z.cy, sz * 0.5, FINE({ acc: true })); c.restore() }))
  })
  return out
}
const jiaYi: KwDraw = (k, items, p, q) => {
  // 甲乙丙：每行前面一个朱砂的「甲、乙、丙」，后面细宋条目（横排）
  const z = vzone(k)
  const out: Placed2[] = []
  const L0 = items.slice(0, 5)
  const TG = ['甲', '乙', '丙', '丁', '戊']
  const sz = Math.min(z.h / (L0.length * 1.7), ...L0.map((s) => (z.w * 0.7) / Math.max(1, Array.from(s).length + 0.5)), k.S * 0.06)
  const y0 = z.cy - ((L0.length - 1) * sz * 1.6) / 2
  const x = z.x0 + z.w * 0.06
  L0.forEach((s, i) => {
    const y = y0 + i * sz * 1.6
    out.push(front((c) => { const pp = stagger(p, i, L0.length); if (pp <= 0 || q >= 1) return; c.save(); c.globalAlpha *= c01(pp * 2) * (1 - E.in(q)); k.pen.chip(c, TG[i]!, x + sz * 0.5, y, sz, BRUSH({ acc: true })); c.beginPath(); c.rect(x + sz * 1.1, y - sz, (estW(s, sz) + sz) * E.inOut(pp), sz * 2); c.clip(); k.pen.chip(c, s, x + sz * 1.3, y, sz, FINE({ align: 'left', weight: 500 })); c.restore() }))
  })
  return out
}
const split2: KwDraw = (k, items, p, q) => {
  // 一分为二（文字流程图）：上面一列（第一项），下面分成左右两列（后两项），中间一个朱砂「↙ ↘」
  const z = vzone(k)
  const out: Placed2[] = []
  const [a, b, c2] = [items[0] ?? '', items[1] ?? '', items[2] ?? '']
  const sz = Math.min(z.w * 0.22, k.S * 0.07, (z.h * 0.55) / Math.max(1, chars(a).length * 1.05), (z.h * 0.4) / Math.max(1, chars(b).length, chars(c2).length))
  const cx = z.cx
  const top = z.y0 + sz * 0.6
  col(out, k, a, cx, top, sz, BRUSH(), stagger(p, 0, 3), q)
  const yb = top + colH(a, sz) + sz * 0.8
  out.push(front((c) => { const pp = stagger(p, 1, 3); if (pp <= 0 || q >= 1) return; c.save(); c.globalAlpha *= c01(pp * 2) * (1 - q); k.pen.chip(c, '↙', cx - sz * 0.7, yb - sz * 0.3, sz * 0.6, FINE({ acc: true })); k.pen.chip(c, '↘', cx + sz * 0.7, yb - sz * 0.3, sz * 0.6, FINE({ acc: true })); c.restore() }))
  col(out, k, b, cx - sz * 1.3, yb + sz * 0.4, sz * 0.8, BRUSH(), stagger(p, 1.4, 3), q)
  col(out, k, c2, cx + sz * 1.3, yb + sz * 0.4, sz * 0.8, BRUSH({ acc: true }), stagger(p, 1.8, 3), q)
  return out
}
const couplet: KwDraw = (k, items, p, q) => {
  // 对联：头左边一列（上联）、右边一列（下联），有第三项就是头顶一行小字横批
  const zs = zonesOf(k)
  const out: Placed2[] = []
  const [a, b, c2] = [items[0] ?? '', items[1] ?? '', items[2] ?? '']
  const n = Math.max(chars(a).length, chars(b).length, 1)
  // 竖屏：上下联都放胸前那块，上联靠右、下联靠左（从右往左读），字号按胸前的高收
  const T = tall(k)
  const L = T ? zs.right : zs.left
  const R = zs.right
  const sz = T ? Math.min(R.w * 0.2, (R.h * 1.05) / (n * 1.05), k.S * 0.085) : Math.min(zs.left.w * 0.5, zs.right.w * 0.5, (k.H * 0.6) / (n * 1.05), k.S * 0.085)
  const y0 = L.cy - (n * sz * 1.05) / 2 + sz * 0.5
  col(out, k, b, T ? R.x0 + R.w * 0.3 : L.x1 - sz * 0.9, y0, sz, BRUSH(), stagger(p, 0.6, 2), q)
  col(out, k, a, T ? R.x1 - R.w * 0.3 : R.x0 + sz * 0.9, y0, sz, BRUSH(), stagger(p, 0, 2), q)
  if (c2) out.push(front((c) => { const pp = stagger(p, 1.4, 2); if (pp <= 0 || q >= 1) return; c.save(); c.globalAlpha *= c01(pp * 2) * (1 - q); k.pen.chip(c, c2, k.W / 2, Math.max(k.S * 0.06, k.head.top - k.S * 0.01), sz * 0.45, FINE({ acc: true, weight: 500 })); c.restore() }))
  return out
}
const cycle: KwDraw = (k, items, p, q) => {
  // 周而复始（文字流程图）：头侧一个毛笔圆相（缺一口），几个字围着圆排，圆心一列朱砂小字「周而复始」
  const z = vzone(k)
  const out: Placed2[] = []
  const L0 = items.slice(0, 4)
  const n = L0.length
  const R = Math.min(z.w, z.h) * 0.33
  out.push(front((c) => {
    const pp = stagger(p, 0, 2)
    if (pp <= 0 || q >= 1) return
    c.save(); c.globalAlpha *= 0.8 * (1 - q); c.strokeStyle = k.pen.ink; c.lineCap = 'round'
    const a1 = -Math.PI / 2 + Math.PI * 1.85 * E.inOut(pp)
    for (let i = 0; i < 24; i++) { const a = lerp(-Math.PI / 2, a1, i / 24); const b = lerp(-Math.PI / 2, a1, (i + 1) / 24); c.lineWidth = Math.max(1.5, R * 0.07 * (1 - i / 30)); c.beginPath(); c.arc(z.cx, z.cy, R, a, b); c.stroke() }
    c.restore()
  }))
  const sz = Math.min(R * 0.45, k.S * 0.06)
  L0.forEach((s, i) => { const a = -Math.PI / 2 + (i / n) * Math.PI * 2; out.push(front((c) => { const pp = stagger(p, 0.6 + i * 0.3, 2); if (pp <= 0 || q >= 1) return; c.save(); c.globalAlpha *= c01(pp * 2) * (1 - q); k.pen.chip(c, s, z.cx + Math.cos(a) * (R + sz * 0.9), z.cy + Math.sin(a) * (R + sz * 0.9), sz, BRUSH()); c.restore() })) })
  col(out, k, '周而复始', z.cx, z.cy - sz * 1.2, sz * 0.4, FINE({ acc: true, weight: 500 }), stagger(p, 1.6, 2), q)
  return out
}
export const LIST17: ListSpec2[] = [
  L('l01', '竖排条目', 'side', columnsR), L('l02', '流程 · 竖排承接', 'flow', chainR), L('l03', '甲乙丙', 'side', jiaYi),
  L('l04', '流程 · 一分为二', 'flow', split2), L('l05', '对联', 'side', couplet), L('l06', '流程 · 周而复始', 'flow', cycle)
]

// ── 字幕 ─────────────────────────────────────────────────────────────
const S = (id: string, name: string, kind: ChestSpec['kind'], draw: SubDraw): ChestSpec => ({ id, name, kind, draw })
const SO: ChipOpt = { kind: 'plain', align: 'left', weight: 500 }
const PUNCT = /[，。、！？：；,.!?]/
/** 一个字一个字画（每个字自己的颜色 / 透明度） */
function perChar(c: Ctx, o: Parameters<SubDraw>[1], s: string, sz: number, style: (ch: string, i: number, n: number) => { color?: string; alpha?: number }): { x0: number; ws: number[] } {
  const ch = Array.from(s)
  const opt = SO
  const ws = ch.map((t0) => { c.save(); c.beginPath(); c.rect(0, 0, 0, 0); c.clip(); const w = o.pen.chip(c, t0, 0, 0, sz, opt).w; c.restore(); return w })
  let x = o.x - ws.reduce((a, b) => a + b, 0) / 2
  const x0 = x
  ch.forEach((t0, i) => { const st = style(t0, i, ch.length); c.save(); c.globalAlpha *= st.alpha ?? 1; o.pen.chip(c, t0, x, o.y, sz, { ...opt, ...(st.color ? { color: st.color } : {}) }); c.restore(); x += ws[i]! })
  return { x0, ws }
}
const subPunct: SubDraw = (c, o) => {
  // 细宋整句，标点和重点词朱砂红
  const sp = subParts(o.text)
  const sz = subSize(c, o, sp.plain, o.W * 0.8, SO)
  const kb = Array.from(sp.before).length
  const ke = kb + Array.from(sp.key).length
  c.save(); c.globalAlpha *= c01(o.st / 0.3)
  perChar(c, o, sp.plain, sz, (ch, i) => ({ color: PUNCT.test(ch) || (i >= kb && i < ke) ? o.pen.accent : undefined }))
  c.restore()
}
const subSeal: SubDraw = (c, o) => {
  // 整句，句末按一方小朱砂印（重点词的第一个字）
  const sp = subParts(o.text)
  const sz = subSize(c, o, sp.plain + '印', o.W * 0.8, SO)
  c.save(); c.globalAlpha *= c01(o.st / 0.3)
  const { x0, ws } = perChar(c, o, sp.plain, sz, () => ({}))
  const xe = x0 + ws.reduce((a, b) => a + b, 0) + sz * 0.7
  const e = c01((o.st - 0.25) / 0.25)
  if (e > 0) { const r = sz * 0.42 * lerp(1.5, 1, E.out(e)); c.globalAlpha *= e; c.strokeStyle = o.pen.accent; c.lineWidth = Math.max(1.5, sz * 0.06); c.strokeRect(xe - r, o.y - r, r * 2, r * 2); o.pen.chip(c, (chars(sp.key)[0] ?? chars(sp.plain)[0]) ?? '', xe, o.y, r * 1.3, { kind: 'plain', align: 'center', color: o.pen.accent, weight: 600 }) }
  c.restore()
}
const subDots: SubDraw = (c, o) => {
  // 着重号：重点词每个字底下一个朱砂小点
  const sp = subParts(o.text)
  const sz = subSize(c, o, sp.plain, o.W * 0.8, SO)
  const kb = Array.from(sp.before).length
  const ke = kb + Array.from(sp.key).length
  c.save(); c.globalAlpha *= c01(o.st / 0.3)
  const { x0, ws } = perChar(c, o, sp.plain, sz, () => ({}))
  let x = x0
  ws.forEach((w, i) => { if (i >= kb && i < ke) { const e = c01((o.st - 0.15 - (i - kb) * 0.06) / 0.2); c.fillStyle = o.pen.accent; c.beginPath(); c.arc(x + w / 2, o.y + sz * 0.78, sz * 0.08 * E.back(e), 0, Math.PI * 2); c.fill() } x += w })
  c.restore()
}
const subInk: SubDraw = (c, o) => {
  // 由淡到浓：字从左往右一个个由淡墨变浓墨
  const sp = subParts(o.text)
  const sz = subSize(c, o, sp.plain, o.W * 0.8, SO)
  perChar(c, o, sp.plain, sz, (_, i, n) => ({ alpha: 0.15 + 0.85 * c01((o.st - (i / Math.max(1, n)) * 0.5) / 0.3) }))
}
export const SUB17: ChestSpec[] = [S('s01', '朱砂句读', 'plain', subPunct), S('s02', '句末小印', 'plain', subSeal), S('s03', '着重号', 'plain', subDots), S('s04', '由淡到浓', 'plain', subInk)]

// ── MG（宣纸 / 绫裱） ────────────────────────────────────────────────
export const MG17_KINDS = ['zScroll', 'zMountain', 'zSeals', 'zSlips', 'zEnso', 'zPlum', 'zFan', 'zDuo'] as const
export type Mg17Kind = (typeof MG17_KINDS)[number]
const SET17: ReadonlySet<string> = new Set(MG17_KINDS)
export const isMg17 = (s: string): s is Mg17Kind => SET17.has(s)
export const MG17_DEFAULTS: Record<Mg17Kind, DemoData> = {
  zScroll: { a: '产品为本', b: '题' },
  zMountain: { a: '一步一步', note: '山要一座座翻' },
  zSeals: { items: ['运动', '街头', '宗教'], a: '择其一' },
  zSlips: { items: ['选细分', '找买家', '问真友', '再修改'] },
  zEnso: { items: ['画', '问', '改'], a: '周而复始' },
  zPlum: { a: '只开一枝', note: '先做一个细分' },
  zFan: { items: ['喜', '恶', '买', '弃'], a: '问清两事' },
  zDuo: { items: ['己见', '众意'] }
}
export function drawMg17(c: Ctx, kind: Mg17Kind, b0: Box, d0: DemoData, p: number, t: number, pen: Pen, g: Geo): void {
  const def = MG17_DEFAULTS[kind]
  const { K: KK, d } = startDemo(c, b0, d0, def, p, t, pen, g)
  const still = p >= 1
  /** 竖排（设计坐标）：从 y0 往下 */
  const V0 = (s: string, x: number, y0: number, size: number, pp: number, o: ChipOpt = {}): void => chars(s).forEach((t0, i) => labIn(KK, c01(pp * (1 + chars(s).length * 0.1) - i * 0.1), t0, x, y0 + i * size * 1.35, size, { kind: 'big', weight: 400, ...o }, 'fade'))
  const sealAt = (s: string, x: number, y: number, r: number, pp: number): void => { if (pp <= 0) return; c.save(); c.globalAlpha *= c01(pp * 3); ln(KK, rect(x - r, y - r, r * 2, r * 2), { color: pen.accent, w: 1.6 }); const ch = chars(s).slice(0, 2); if (ch.length === 1) lab(KK, ch[0]!, x, y, r * 1.1, { kind: 'plain', color: pen.accent, weight: 600 }); else ch.forEach((t0, i) => lab(KK, t0, x, y + (i ? r * 0.48 : -r * 0.48), r * 0.7, { kind: 'plain', color: pen.accent, weight: 600 })); c.restore() }
  c.save()
  switch (kind) {
    case 'zScroll': {
      // 卷轴：上下两根轴，中间纸从中间往两头展开，展开后竖排题字、按一方印
      const e = still ? 1 : E.inOut(c01(p * 1.4))
      const h = 46 * e
      ln(KK, [[30, 31 - h / 2], [70, 31 - h / 2]], { w: 3 }); ln(KK, [[30, 31 + h / 2], [70, 31 + h / 2]], { w: 3 })
      ln(KK, [[33, 31 - h / 2], [33, 31 + h / 2]], { color: pen.sub }); ln(KK, [[67, 31 - h / 2], [67, 31 + h / 2]], { color: pen.sub })
      if (e > 0.9) { V0(d.a ?? '', 50, 14, 5, seq(KK, 1.2, 3)); sealAt(d.b ?? '', 60, 46, 2.6, seq(KK, 2.4, 3)) }
      break
    }
    case 'zMountain': {
      // 山水：三层山的轮廓线一层层画出来（近浓远淡），右上竖排题字
      const ridge = (y: number, amp: number, ph: number): V[] => Array.from({ length: 41 }, (_, i) => { const x = 4 + i * 2.3; return [x, y - Math.abs(Math.sin(i * 0.33 + ph)) * amp - Math.sin(i * 0.9 + ph) * amp * 0.2] as V })
      ;[[44, 16, 0.3, 0.35], [50, 12, 1.4, 0.6], [56, 8, 2.5, 1]].forEach(([y, a, ph, al], i) => { c.save(); c.globalAlpha *= al!; ln(KK, ridge(y!, a!, ph!), { r: E.inOut(seq(KK, i * 0.6, 3)) }); c.restore() })
      V0(d.a ?? '', 86, 8, 4, seq(KK, 1.8, 3))
      if (d.note) labIn(KK, seq(KK, 2.4, 3), d.note, 40, 60, 2.6, { kind: 'plain' }, 'fade')
      break
    }
    case 'zSeals': {
      // 印谱：一排印章一个个按上去，只有一个是朱砂实的（选这个）
      const L0 = its(d, def, 4)
      L0.forEach((s, i) => { const x = 20 + i * (60 / Math.max(1, L0.length - 1)); const pp = seq(KK, i, L0.length + 1); sealAt(s, x, 28, 7, pp); if (i === 0 && pp > 0) { c.save(); c.globalAlpha *= 0.16 * c01(pp * 2); c.fillStyle = pen.accent; const [px, py] = [KK.a.x + (x - 7) * KK.k, KK.a.y + 21 * KK.k]; c.fillRect(px, py, 14 * KK.k, 14 * KK.k); c.restore() } })
      labIn(KK, seq(KK, L0.length, L0.length + 1), d.a ?? '', 50, 48, 4, { kind: 'big' }, 'fade')
      break
    }
    case 'zSlips': {
      // 竹简：几根竹片从右往左排开，每片上竖排一个条目，绳子从右往左穿过去
      const L0 = its(d, def, 5)
      L0.forEach((s, i) => { const x = 78 - i * 14; const pp = seq(KK, i, L0.length + 1); ln(KK, rect(x - 4, 6, 8, 50), { r: E.out(pp), color: pen.sub }); V0(s, x, 14, 3.4, pp) })
      const r = E.out(seq(KK, L0.length, L0.length + 1))
      ln(KK, [[86, 18], [lerp(86, 78 - (L0.length - 1) * 14 - 6, r), 18]], { color: pen.accent }); ln(KK, [[86, 46], [lerp(86, 78 - (L0.length - 1) * 14 - 6, r), 46]], { color: pen.accent })
      break
    }
    case 'zEnso': {
      // 圆相：一笔画出的圆（留一个口），几个字围着圆，中间竖排「周而复始」
      const L0 = its(d, def, 4)
      const a1 = -Math.PI / 2 + Math.PI * 1.85 * (still ? 1 : E.inOut(c01(p * 1.3)))
      for (let i = 0; i < 20; i++) ln(KK, arc(50, 31, 22, 22, lerp(-Math.PI / 2, a1, i / 20), lerp(-Math.PI / 2, a1, (i + 1) / 20), 4), { w: 3.2 * (1 - i / 26) })
      L0.forEach((s, i) => { const a = -Math.PI / 2 + (i / L0.length) * Math.PI * 2; labIn(KK, seq(KK, 0.8 + i * 0.3, 3), s, 50 + Math.cos(a) * 29, 31 + Math.sin(a) * 29, 4.4, { kind: 'big' }, 'fade') })
      V0(d.a ?? '', 50, 24, 2.6, seq(KK, 2, 3), { acc: true, kind: 'plain' })
      break
    }
    case 'zPlum': {
      // 梅枝：一根枝从左下长出来，分几个杈，只有最顶上一朵开成朱砂红
      const br: V[] = [[10, 56], [28, 44], [40, 36], [56, 24], [70, 16]]
      ln(KK, br, { r: E.inOut(seq(KK, 0, 3)), w: 2.4 })
      ;[[28, 44, 22, 30], [40, 36, 36, 22], [56, 24, 64, 30]].forEach(([x0, y0, x1, y1], i) => ln(KK, [[x0!, y0!], [x1!, y1!]], { r: E.out(seq(KK, 0.6 + i * 0.3, 3)), w: 1.4 }))
      ;[[22, 30], [36, 22], [64, 30]].forEach(([x, y], i) => dot(KK, x!, y!, 1.3, pen.sub, E.out(seq(KK, 1.4 + i * 0.2, 3))))
      const e = E.back(seq(KK, 2, 3))
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; dot(KK, 70 + Math.cos(a) * 2.4 * e, 16 + Math.sin(a) * 2.4 * e, 1.6 * e, pen.accent) }
      V0(d.a ?? '', 88, 12, 3.6, seq(KK, 2.2, 3))
      if (d.note) labIn(KK, seq(KK, 2.6, 3), d.note, 40, 61, 2.6, { kind: 'plain' }, 'fade')
      break
    }
    case 'zFan': {
      // 折扇：扇骨从中间往两边一根根展开，扇面上每格一个字
      const L0 = its(d, def, 5)
      const e = still ? 1 : E.inOut(c01(p * 1.4))
      const span = Math.PI * 0.75 * e
      const n = L0.length
      for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 - span / 2 + (span * i) / n; ln(KK, [[50, 56], [50 + Math.cos(a) * 44, 56 + Math.sin(a) * 44]], { color: pen.sub }) }
      ln(KK, arc(50, 56, 44, 44, -Math.PI / 2 - span / 2, -Math.PI / 2 + span / 2, 30)); ln(KK, arc(50, 56, 18, 18, -Math.PI / 2 - span / 2, -Math.PI / 2 + span / 2, 20))
      L0.forEach((s, i) => { const a = -Math.PI / 2 - span / 2 + (span * (i + 0.5)) / n; labIn(KK, seq(KK, 1 + i * 0.2, 3), s, 50 + Math.cos(a) * 32, 56 + Math.sin(a) * 32, 4.4, { kind: 'big', acc: i === 0 }, 'fade') })
      labIn(KK, seq(KK, 2.4, 3), d.a ?? '', 50, 61, 2.8, { kind: 'plain' }, 'fade')
      break
    }
    case 'zDuo': {
      // 阴阳：一个圆被一条 S 线分成两半，一半淡一半浓（浓的那半朱砂字），慢慢转
      const L0 = its(d, def, 2)
      const rot = still ? t * 0.3 : 0
      ln(KK, arc(50, 31, 20, 20), { r: E.out(seq(KK, 0, 3)) })
      const s1: V[] = Array.from({ length: 31 }, (_, i) => { const u = i / 30; const a = rot - Math.PI / 2 + u * Math.PI; return [50 + Math.cos(a) * 10 * (u < 0.5 ? 1 : -1) * 0 + Math.cos(rot - Math.PI / 2) * (u * 2 - 1) * 20 + Math.sin(u * Math.PI * 2) * 10 * Math.cos(rot), 31 + Math.sin(rot - Math.PI / 2) * (u * 2 - 1) * 20 + Math.sin(u * Math.PI * 2) * 10 * Math.sin(rot)] as V })
      ln(KK, s1, { r: E.out(seq(KK, 0.6, 3)) })
      labIn(KK, seq(KK, 1.4, 3), L0[0] ?? '', 40, 28, 4, { kind: 'big', alpha: 0.5 }, 'fade')
      labIn(KK, seq(KK, 1.8, 3), L0[1] ?? '', 60, 34, 4.4, { kind: 'big', acc: true }, 'fade')
      break
    }
  }
  c.restore()
}
