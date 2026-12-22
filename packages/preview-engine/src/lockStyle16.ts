/**
 * 叙事排版 风格16「地铁导视」：主画面上的字排成地铁的导视牌。抖音美好体（圆一点的粗黑），一号线蓝、二号线橙两种线路色，线路号是细圆环；
 * 字进场像车站的翻牌：一个字一个字上下翻过来；出场再翻回去。版面元素是导视自己的：站名、出口指示、下一站、换乘、开往方向、还有几分钟、
 * 线路站点、换乘路线、出口列表、岔路、楼层索引、环线。MG 页是白色搪瓷站牌 / 地铁瓷砖（线路图、出口牌、换乘站、发车牌、楼层索引、站台人群、环线、列车进度）。
 * 规则同风格8：跟踪点锁在正中、主画面上只有字（和线路号的细圆环、线路细线）、只在全屏 MG / 素材进出时硬切。
 */
import { c01, E, lerp, type Box, type ChipOpt, type Ctx, type DemoData, type Geo, type Pen } from './pushKit'
import { arc, dot, its, labIn, ln, personIcon, rect, seq, startDemo } from './premiumMg'
import { allBehind, estW, front, measure, rowAround, sizeFor, stagger, subParts, subSize, tallRows, topY, zonesOf } from './lockKit'
import { fitSize, type ChestSpec, type Ctx2, type KwDraw, type KwSpec2, type ListSpec2, type Placed2, type SubDraw } from './trackKit'

const B = (o: ChipOpt = {}): ChipOpt => ({ kind: 'big', align: 'center', weight: 700, ...o })
const SMALL = (o: ChipOpt = {}): ChipOpt => ({ kind: 'plain', align: 'center', weight: 700, ...o })
/** 翻牌：每个字以自己的中线为轴从扁到正翻过来（一个接一个），出场反着翻回去 */
function flap(c: Ctx, k: { pen: Pen }, s: string, x: number, y: number, sz: number, o: ChipOpt, pp: number, q: number): void {
  if (pp <= 0 || q >= 1 || !s) return
  const ch = Array.from(s)
  const ws = ch.map((x0) => measure(c, k, x0, sz, o))
  const total = ws.reduce((a, b) => a + b, 0)
  const al = o.align ?? 'center'
  let cx = al === 'left' ? x : al === 'right' ? x - total : x - total / 2
  ch.forEach((t0, i) => {
    const e = c01(pp * (1 + ch.length * 0.08) - i * 0.08)
    const back = c01(q * 1.5 - (ch.length - 1 - i) * 0.05)
    const sy = Math.cos((1 - E.out(e)) * Math.PI / 2) * (1 - back)
    if (sy > 0.02) { c.save(); c.translate(0, y); c.scale(1, sy); c.translate(0, -y); k.pen.chip(c, t0, cx, y, sz, { ...o, align: 'left' }); c.restore() }
    cx += ws[i]!
  })
}
function put(out: Placed2[], k: Ctx2, s: string, x: number, y: number, size: number, o: ChipOpt, pp: number, q: number): void {
  if (!s) return
  out.push(front((c) => { const sz = fitSize(c, k, s, x, y, size, o); flap(c, k, s, x, y, sz, o, pp, q) }))
}
/** 线路号：一个细圆环（线路色），里面线路数字 */
function lineNo(out: Placed2[], k: Ctx2, n: string, x: number, y: number, r: number, color: string, pp: number, q: number): void {
  out.push(front((c) => {
    if (pp <= 0 || q >= 1) return
    const e = E.back(c01(pp))
    c.save(); c.globalAlpha *= 1 - q
    c.strokeStyle = color; c.lineWidth = Math.max(2, r * 0.16)
    c.beginPath(); c.arc(x, y, r * e, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * c01(pp * 1.4)); c.stroke()
    k.pen.chip(c, n, x, y, r * 1.1 * e, SMALL({ color }))
    c.restore()
  }))
}
function rail(out: Placed2[], k: Ctx2, pts: Array<[number, number]>, pp: number, q: number, color: string, w = 6): void {
  out.push(front((c) => { if (pp <= 0 || q >= 1) return; c.save(); c.globalAlpha *= 1 - q; const n = Math.max(2, Math.ceil(pts.length * E.out(pp))); k.pen.line(c, pts.length === 2 ? [pts[0]!, [lerp(pts[0]![0], pts[1]![0], E.out(pp)), lerp(pts[0]![1], pts[1]![1], E.out(pp))]] : pts.slice(0, n), k.u, { w, color }); c.restore() }))
}
const K = (id: string, name: string, at: 'behind' | 'side', draw: KwDraw): KwSpec2 => (at === 'behind' ? { id, name, at, kind: 'big', ent: 'flip', draw: allBehind(draw) } : { id, name, at, kind: 'pairBig', ent: 'flip', draw })
const L = (id: string, name: string, zone: 'behind' | 'side' | 'flow', draw: KwDraw): ListSpec2 => ({ id, name, kind: 'sCol', ent: 'flip', zone, draw: zone === 'behind' ? allBehind(draw) : draw })

// ── 关键词 ───────────────────────────────────────────────────────────
const station: KwDraw = (k, w, p, q) => {
  // 站名：一号线圆环 + 大站名，下面一行小字（第二个词）
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const a = w[0] ?? ''
  const sz = sizeFor(a, z.w * 0.68, k.S * 0.08, 0.3)
  const x = z.x0 + z.w * 0.06
  lineNo(out, k, '1', x + sz * 0.5, z.cy, sz * 0.5, k.pen.accent, stagger(p, 0, 3), q)
  put(out, k, a, x + sz * 1.25, z.cy, sz, B({ align: 'left' }), stagger(p, 0.6, 3), q)
  put(out, k, w[1] ?? '', x + sz * 1.25, z.cy + sz * 0.95, sz * 0.36, SMALL({ align: 'left', alpha: 0.85 }), stagger(p, 1.4, 3), q)
  return out
}
const exitSign: KwDraw = (k, w, p, q) => {
  // 出口指示：一行「出口 A ➜」（橙），下面大字
  const zs = zonesOf(k)
  const z = zs.wide
  const out: Placed2[] = []
  const a = w[0] ?? ''
  const sz = sizeFor(a, z.w * 0.86, k.S * 0.08, 0.3)
  put(out, k, zs.wideLeft ? `出口 ${String.fromCharCode(65 + (k.seed % 4))} ➜` : `⬅ 出口 ${String.fromCharCode(65 + (k.seed % 4))}`, z.cx, z.cy - sz * 0.95, sz * 0.4, SMALL({ color: k.pen.accent2 }), stagger(p, 0, 2), q)
  put(out, k, a, z.cx, z.cy + sz * 0.1, sz, B(), stagger(p, 0.6, 2), q)
  if (w[1]) put(out, k, w[1], z.cx, z.cy + sz * 1.0, sz * 0.34, SMALL(), stagger(p, 1.2, 2), q)
  return out
}
const nextStop: KwDraw = (k, w, p, q) => {
  // 下一站：头顶一排（绕开头）「下一站 ▸」小字 + 大站名；站名下面一根线路色的细线
  const z = zonesOf(k).top
  const out: Placed2[] = []
  const a = w[0] ?? ''
  const parts = ['下一站 ▸', a]
  let sz = Math.min(k.S * 0.08, z.h * 0.42)
  let xs: number[] | null = null
  for (let i = 0; i < 8 && !xs; i++) { xs = rowAround(k, [estW(parts[0]!, sz * 0.4) + sz * 0.3, estW(a, sz) + sz * 0.3], sz * 0.3); if (!xs) sz *= 0.85 }
  const y = topY(k, z.y0 + sz * 0.7, k.head.top + sz * 0.3)
  const X = xs ?? [k.W * 0.3, k.W * 0.7]
  put(out, k, parts[0]!, X[0]!, y + sz * 0.15, sz * 0.4, SMALL({ color: k.pen.accent }), stagger(p, 0, 2), q)
  put(out, k, a, X[1]!, y, sz, B(), stagger(p, 0.6, 2), q)
  rail(out, k, [[X[1]! - estW(a, sz) / 2, y + sz * 0.68], [X[1]! + estW(a, sz) / 2, y + sz * 0.68]], stagger(p, 1.2, 2), q, k.pen.accent, 5)
  return out
}
const transfer: KwDraw = (k, w, p, q) => {
  // 换乘：大字后面两个线路号圆环（1 蓝、2 橙），上面一行小字「换乘」
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const a = w[0] ?? ''
  const sz = sizeFor(a, z.w * 0.6, k.S * 0.075, 0.3)
  const x = z.x0 + z.w * 0.06
  put(out, k, w[1] || '换乘', x, z.cy - sz * 0.95, sz * 0.36, SMALL({ align: 'left' }), stagger(p, 0, 3), q)
  put(out, k, a, x, z.cy, sz, B({ align: 'left' }), stagger(p, 0.6, 3), q)
  const xr = x + estW(a, sz) + sz * 0.7
  lineNo(out, k, '1', xr, z.cy, sz * 0.38, k.pen.accent, stagger(p, 1.4, 3), q)
  lineNo(out, k, '2', xr + sz * 0.95, z.cy, sz * 0.38, k.pen.accent2, stagger(p, 1.8, 3), q)
  return out
}
const toward: KwDraw = (k, w, p, q) => {
  // 开往方向：一行「开往」小字 + 大字 + 「方向」小字（同一行，大字线路蓝）
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const a = w[0] ?? ''
  const sz = sizeFor(a, z.w * 0.6, k.S * 0.075, 0.3)
  const wa = estW(a, sz)
  const x0 = z.cx - (wa + sz * 2.2) / 2
  put(out, k, '开往', x0, z.cy + sz * 0.15, sz * 0.4, SMALL({ align: 'left' }), stagger(p, 0, 3), q)
  put(out, k, a, x0 + sz * 1.0, z.cy, sz, B({ align: 'left', color: k.pen.accent }), stagger(p, 0.6, 3), q)
  put(out, k, '方向', x0 + sz * 1.1 + wa, z.cy + sz * 0.15, sz * 0.4, SMALL({ align: 'left' }), stagger(p, 1.2, 3), q)
  if (w[1]) put(out, k, w[1], z.cx, z.cy + sz * 1.0, sz * 0.34, SMALL({ alpha: 0.85 }), stagger(p, 1.6, 3), q)
  return out
}
const minutes: KwDraw = (k, w, p, q) => {
  // 还有几分钟：很大的数字（词里的数，没有就 1）+「分钟」，下面一个词
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const a = w[0] ?? ''
  const n = (a.match(/\d+/) ?? ['1'])[0]!
  const label = a.replace(/\d+/, '').trim() || w[1] || ''
  const nsz = Math.min(z.h * 0.45, z.w * 0.4)
  put(out, k, n, z.x0 + z.w * 0.3, z.cy, nsz, B({ color: k.pen.accent2 }), stagger(p, 0, 3), q)
  put(out, k, '分钟', z.x0 + z.w * 0.3 + estW(n, nsz) / 2 + nsz * 0.1, z.cy + nsz * 0.22, nsz * 0.24, SMALL({ align: 'left' }), stagger(p, 0.8, 3), q)
  put(out, k, label, z.x0 + z.w * 0.3 + estW(n, nsz) / 2 + nsz * 0.1, z.cy - nsz * 0.18, Math.min(nsz * 0.3, sizeFor(label, z.w * 0.5, k.S * 0.05)), B({ align: 'left' }), stagger(p, 1.4, 3), q)
  return out
}
export const KW16: KwSpec2[] = [
  K('k01', '头侧 · 站名', 'side', station), K('k02', '头侧 · 出口指示', 'side', exitSign), K('k03', '头顶 · 下一站', 'behind', nextStop),
  K('k04', '头侧 · 换乘', 'side', transfer), K('k05', '头侧 · 开往方向', 'side', toward), K('k06', '头侧 · 还有几分钟', 'side', minutes)
]

// ── 并列词 / 文字流程图 ──────────────────────────────────────────────
const stops: KwDraw = (k, items, p, q) => {
  // 线路站点：一根竖着的蓝色线路，站点是圆点，站名在右边；最后一站是圆环（你在这里）
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const L0 = items.slice(0, 5)
  const n = L0.length
  const sz = Math.min(z.h / (n * 1.9), ...L0.map((s) => sizeFor(s, z.w * 0.7, k.S * 0.055)))
  const y0 = z.cy - ((n - 1) * sz * 1.8) / 2
  const x = z.x0 + sz * 0.8
  rail(out, k, [[x, y0], [x, y0 + (n - 1) * sz * 1.8]], stagger(p, 0, n), q, k.pen.accent)
  L0.forEach((s, i) => {
    const y = y0 + i * sz * 1.8
    const pp = stagger(p, i, n)
    out.push(front((c) => { if (pp <= 0 || q >= 1) return; c.save(); c.globalAlpha *= 1 - q; c.fillStyle = i === n - 1 ? k.pen.paper : '#FFFFFF'; c.strokeStyle = k.pen.accent; c.lineWidth = Math.max(2, sz * 0.1); c.beginPath(); c.arc(x, y, sz * (i === n - 1 ? 0.34 : 0.2) * E.back(c01(pp)), 0, Math.PI * 2); c.fill(); c.stroke(); c.restore() }))
    put(out, k, s, x + sz * 0.8, y, sz, B({ align: 'left', color: i === n - 1 ? k.pen.accent : undefined }), pp, q)
  })
  return out
}
const route: KwDraw = (k, items, p, q) => {
  // 换乘路线（文字流程图）：头顶一排站名（绕开头），站名下面一根线路，前半蓝、换乘后橙，换乘站一个圆环
  const z = zonesOf(k).top
  const out: Placed2[] = []
  const L0 = items.slice(0, 4)
  const n = L0.length
  let sz = Math.min(k.S * 0.065, z.h * 0.36)
  let xs: number[] | null = null
  for (let i = 0; i < 8 && !xs; i++) { xs = rowAround(k, L0.map((s) => estW(s, sz) + sz * 0.8), sz * 0.8); if (!xs) sz *= 0.85 }
  const X = xs ?? L0.map((_, i) => k.W * ((i + 0.5) / n))
  const y = topY(k, z.y0 + sz * 0.8, k.head.top + sz * 0.2)
  const yl = y + sz * 1.0
  const mid = Math.floor((n - 1) / 2)
  for (let i = 0; i < n - 1; i++) rail(out, k, [[X[i]!, yl], [X[i + 1]!, yl]], stagger(p, i + 0.5, n), q, i < mid ? k.pen.accent : k.pen.accent2, 5)
  L0.forEach((s, i) => {
    const pp = stagger(p, i, n)
    put(out, k, s, X[i]!, y, sz, B({ color: i === n - 1 ? k.pen.accent2 : undefined }), pp, q)
    out.push(front((c) => { if (pp <= 0 || q >= 1) return; c.save(); c.globalAlpha *= 1 - q; c.fillStyle = '#FFFFFF'; c.strokeStyle = i === mid ? k.pen.accent2 : k.pen.accent; c.lineWidth = Math.max(2, sz * 0.1); c.beginPath(); c.arc(X[i]!, yl, sz * (i === mid ? 0.26 : 0.16), 0, Math.PI * 2); c.fill(); c.stroke(); c.restore() }))
  })
  return out
}
const exits: KwDraw = (k, items, p, q) => {
  // 出口列表：每行一个橙色出口字母（A、B、C）+ 条目
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const L0 = items.slice(0, 5)
  const sz = Math.min(z.h / (L0.length * 1.7), ...L0.map((s) => sizeFor(s, z.w * 0.7, k.S * 0.06)))
  const y0 = z.cy - ((L0.length - 1) * sz * 1.6) / 2
  const x = z.x0 + z.w * 0.06
  L0.forEach((s, i) => {
    const y = y0 + i * sz * 1.6
    const pp = stagger(p, i, L0.length)
    put(out, k, String.fromCharCode(65 + i), x + sz * 0.4, y, sz * 1.05, B({ color: k.pen.accent2 }), pp, q)
    put(out, k, s, x + sz * 1.3, y, sz, B({ align: 'left' }), pp, q)
  })
  return out
}
const branchLine: KwDraw = (k, items, p, q) => {
  // 岔路（文字流程图）：第一站一根线出来，分成蓝、橙两根，分别到后两站
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const a = items[0] ?? ''
  const two = items.slice(1, 3)
  const sz = Math.min(k.S * 0.055, sizeFor(a, z.w * 0.4, k.S * 0.055), ...two.map((s) => sizeFor(s, z.w * 0.4, k.S * 0.055)))
  const x0 = z.x0 + z.w * 0.06
  put(out, k, a, x0, z.cy, sz, B({ align: 'left' }), stagger(p, 0, 3), q)
  const xs = x0 + estW(a, sz) + sz * 0.4
  const xm = xs + sz * 1.2
  const xe = xm + sz * 1.4
  two.forEach((s, i) => {
    const sg = i ? 1 : -1
    const col = i ? k.pen.accent2 : k.pen.accent
    rail(out, k, [[xs, z.cy], [xm, z.cy], [xm + sz * 0.5, z.cy + sg * sz * 1.1], [xe, z.cy + sg * sz * 1.1]], stagger(p, 0.8 + i * 0.4, 3), q, col, 5)
    put(out, k, s, xe + sz * 0.3, z.cy + sg * sz * 1.1, sz, B({ align: 'left', color: i === two.length - 1 ? col : undefined }), stagger(p, 1.4 + i * 0.4, 3), q)
  })
  return out
}
const floors: KwDraw = (k, items, p, q) => {
  // 楼层索引：每行左边一个楼层号（B1 / 1F / 2F…，线路蓝），右边条目，行间一道细线
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const L0 = items.slice(0, 5)
  const FL = ['B1', '1F', '2F', '3F', '4F']
  const sz = Math.min(z.h / (L0.length * 1.8), ...L0.map((s) => sizeFor(s, z.w * 0.62, k.S * 0.055)))
  const y0 = z.cy - ((L0.length - 1) * sz * 1.7) / 2
  const x = z.x0 + z.w * 0.06
  L0.forEach((s, i) => {
    const y = y0 + i * sz * 1.7
    const pp = stagger(p, i, L0.length)
    put(out, k, FL[i]!, x, y, sz * 0.9, B({ align: 'left', color: k.pen.accent }), pp, q)
    put(out, k, s, x + sz * 1.9, y, sz, B({ align: 'left' }), pp, q)
    rail(out, k, [[x, y + sz * 0.85], [z.x1 - k.S * 0.02, y + sz * 0.85]], pp, q, 'rgba(255,255,255,0.35)', 1)
  })
  return out
}
const loopLine: KwDraw = (k, items, p, q) => {
  // 环线（文字流程图）：头侧一个圆角方的环线（橙），站点在环上，站名在环外
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const L0 = items.slice(0, 4)
  const n = L0.length
  const R = Math.min(z.w, z.h) * 0.3
  const sz = Math.min(R * 0.4, ...L0.map((s) => sizeFor(s, R * 1.1, k.S * 0.05)))
  const ring: Array<[number, number]> = Array.from({ length: 41 }, (_, i) => { const a = -Math.PI / 2 + (i / 40) * Math.PI * 2; return [z.cx + Math.cos(a) * R, z.cy + Math.sin(a) * R * 0.85] })
  rail(out, k, ring, stagger(p, 0, 2), q, k.pen.accent2, 5)
  L0.forEach((s, i) => {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2
    const [x, y] = [z.cx + Math.cos(a) * R, z.cy + Math.sin(a) * R * 0.85]
    const pp = stagger(p, 0.6 + i * 0.3, 2)
    out.push(front((c) => { if (pp <= 0 || q >= 1) return; c.save(); c.globalAlpha *= 1 - q; c.fillStyle = '#FFFFFF'; c.strokeStyle = k.pen.accent2; c.lineWidth = Math.max(2, sz * 0.1); c.beginPath(); c.arc(x, y, sz * 0.2, 0, Math.PI * 2); c.fill(); c.stroke(); c.restore() }))
    put(out, k, s, x + Math.cos(a) * sz * 1.2, y + Math.sin(a) * sz * 0.9, sz, B(), pp, q)
  })
  return out
}
export const LIST16: ListSpec2[] = tallRows({ l01: { mode: 'flow', sep: '—' }, l03: { mark: ['A', 'B', 'C', 'D', 'E'] }, l05: { mark: ['1F', '2F', '3F', '4F', '5F'] } }, [
  L('l01', '线路站点', 'side', stops), L('l02', '流程 · 换乘路线（头顶）', 'behind', route), L('l03', '出口列表 A / B / C', 'side', exits),
  L('l04', '流程 · 岔路', 'flow', branchLine), L('l05', '楼层索引', 'side', floors), L('l06', '流程 · 环线', 'flow', loopLine)
])

// ── 字幕 ─────────────────────────────────────────────────────────────
const S = (id: string, name: string, kind: ChestSpec['kind'], draw: SubDraw): ChestSpec => ({ id, name, kind, draw })
const SO: ChipOpt = { kind: 'plain', align: 'left', weight: 700 }
const subBar: SubDraw = (c, o) => {
  // 整句前面一根线路蓝的粗竖条
  const sp = subParts(o.text)
  const sz = subSize(c, o, sp.plain, o.W * 0.76, SO)
  const w = measure(c, o, sp.plain, sz, SO)
  const x0 = o.x - w / 2 + sz * 0.4
  c.save(); c.globalAlpha *= c01(o.st / 0.2)
  c.fillStyle = o.pen.accent; c.fillRect(x0 - sz * 0.6, o.y - sz * 0.55, sz * 0.22, sz * 1.1)
  o.pen.chip(c, o.text, x0, o.y, sz, SO)
  c.restore()
}
const subBand: SubDraw = (c, o) => {
  // 整句；重点词下面一道粗的橙色色带（从左往右拉出来）
  const sp = subParts(o.text)
  const sz = subSize(c, o, sp.plain, o.W * 0.78, SO)
  const w = measure(c, o, sp.plain, sz, SO)
  const x0 = o.x - w / 2
  c.save(); c.globalAlpha *= c01(o.st / 0.2)
  o.pen.chip(c, o.text, x0, o.y, sz, SO)
  if (sp.key) { const xb = x0 + measure(c, o, sp.before, sz, SO); const wk = measure(c, o, sp.key, sz, SO); c.fillStyle = o.pen.accent2; c.fillRect(xb, o.y + sz * 0.6, wk * E.out(c01((o.st - 0.1) / 0.3)), sz * 0.16) }
  c.restore()
}
const subArrow: SubDraw = (c, o) => {
  // 前面一个线路蓝的「▸」，整句
  const sp = subParts(o.text)
  const sz = subSize(c, o, '▸ ' + sp.plain, o.W * 0.8, SO)
  const w = measure(c, o, '▸ ' + sp.plain, sz, SO)
  const x0 = o.x - w / 2
  c.save(); c.globalAlpha *= c01(o.st / 0.2)
  o.pen.chip(c, '▸', x0 + (1 - E.out(c01(o.st / 0.3))) * -sz, o.y, sz, { ...SO, color: o.pen.accent })
  o.pen.chip(c, o.text, x0 + measure(c, o, '▸ ', sz, SO), o.y, sz, SO)
  c.restore()
}
const subFlap: SubDraw = (c, o) => {
  // 翻牌：一个字一个字翻过来
  const sp = subParts(o.text)
  const sz = subSize(c, o, sp.plain, o.W * 0.8, SO)
  flap(c, o, sp.plain, o.x, o.y, sz, { ...SO, align: 'center' }, c01(o.st / 0.6), 0)
}
export const SUB16: ChestSpec[] = [S('s01', '线路色竖条', 'plain', subBar), S('s02', '重点词色带', 'plain', subBand), S('s03', '▸ 提示', 'plain', subArrow), S('s04', '逐字翻牌', 'plain', subFlap)]

// ── MG（搪瓷站牌 / 地铁瓷砖） ────────────────────────────────────────
export const MG16_KINDS = ['uMap', 'uExit', 'uTransfer', 'uBoard', 'uFloor', 'uCrowd', 'uLoop', 'uTrain'] as const
export type Mg16Kind = (typeof MG16_KINDS)[number]
const SET16: ReadonlySet<string> = new Set(MG16_KINDS)
export const isMg16 = (s: string): s is Mg16Kind => SET16.has(s)
export const MG16_DEFAULTS: Record<Mg16Kind, DemoData> = {
  uMap: { items: ['做产品', '选细分', '找买家', '问朋友', '上架'], a: '一号线' },
  uExit: { items: ['运动服', '街头服', '宗教服饰'], a: '先选一个出口' },
  uTransfer: { a: '换乘站', items: ['你的想法', '买家的想法'] },
  uBoard: { items: ['初稿', '二稿', '三稿'], a: '发车信息' },
  uFloor: { items: ['想法', '草图', '打样', '上架'] },
  uCrowd: { a: '就是他', note: '想穿你衣服的人' },
  uLoop: { items: ['画', '问', '改'], a: '环线' },
  uTrain: { a: '离上架还有', b: '3 站' }
}
export function drawMg16(c: Ctx, kind: Mg16Kind, b0: Box, d0: DemoData, p: number, t: number, pen: Pen, g: Geo): void {
  const def = MG16_DEFAULTS[kind]
  const { K: KK, d } = startDemo(c, b0, d0, def, p, t, pen, g)
  const still = p >= 1
  const T = (s: string, x: number, y: number, size: number, pp: number, o: ChipOpt = {}): void => labIn(KK, pp, s, x, y, size, { kind: 'big', weight: 700, ...o }, 'rise')
  const ring = (x: number, y: number, r: number, color: string, a = 1): void => { c.save(); c.globalAlpha *= a; ln(KK, arc(x, y, r, r), { color, w: 1.6 }); c.restore() }
  c.save()
  switch (kind) {
    case 'uMap': {
      // 线路图：一根横着的蓝线，站点一个个亮，最后一站是圆环
      const L0 = its(d, def, 6)
      const n = L0.length
      ln(KK, [[8, 32], [lerp(8, 92, E.out(seq(KK, 0, 3))), 32]], { color: pen.accent, w: 3 })
      L0.forEach((s, i) => { const x = 10 + (i * 80) / Math.max(1, n - 1); const pp = seq(KK, 0.4 + i * 0.3, 3); dot(KK, x, 32, i === n - 1 ? 2 : 1.3, i === n - 1 ? pen.accent2 : pen.accent, E.out(pp)); T(s, x, i % 2 ? 40 : 24, 2.8, pp) })
      T(d.a ?? '', 12, 8, 3, seq(KK, 0, 3), { align: 'left', color: pen.accent })
      break
    }
    case 'uExit': {
      // 出口牌：三个出口一字排开（A、B、C 橙色大字母 + 箭头 + 名字），第一个高亮
      const L0 = its(d, def, 3)
      L0.forEach((s, i) => { const x = 18 + i * 32; const pp = seq(KK, i, L0.length + 1); T(String.fromCharCode(65 + i), x, 24, 9, pp, { color: i === 0 ? pen.accent2 : pen.sub }); T(i === 0 ? '↗' : i === 1 ? '↑' : '↖', x, 36, 4, pp, { color: pen.accent }); T(s, x, 46, 3.2, pp) })
      T(d.a ?? '', 50, 58, 2.8, seq(KK, L0.length, L0.length + 1))
      break
    }
    case 'uTransfer': {
      // 换乘站：蓝线横穿、橙线竖穿，交点一个大圆环写「换乘站」
      const L0 = its(d, def, 2)
      ln(KK, [[6, 31], [lerp(6, 94, E.out(seq(KK, 0, 3))), 31]], { color: pen.accent, w: 3 })
      ln(KK, [[50, 4], [50, lerp(4, 58, E.out(seq(KK, 0.5, 3)))]], { color: pen.accent2, w: 3 })
      ring(50, 31, 6, pen.ink, seq(KK, 1.2, 3))
      T(L0[0] ?? '', 22, 26, 3.2, seq(KK, 1.4, 3)); T(L0[1] ?? '', 64, 12, 3.2, seq(KK, 1.6, 3), { align: 'left' })
      T(d.a ?? '', 66, 40, 3.6, seq(KK, 2, 3), { align: 'left' })
      break
    }
    case 'uBoard': {
      // 发车牌：每行「线路号 · 名字 · 状态」，状态一行行翻出来，最后一行橙色「即将发车」
      const L0 = its(d, def, 4)
      T(d.a ?? '', 10, 8, 3, seq(KK, 0, 3), { align: 'left' })
      L0.forEach((s, i) => { const y = 20 + i * 11; const pp = seq(KK, 0.4 + i * 0.5, 3); ring(14, y, 3, pen.accent, E.out(pp)); T(String(i + 1), 14, y, 2.6, pp, { color: pen.accent }); T(s, 22, y, 3.4, pp, { align: 'left' }); T(i === L0.length - 1 ? '即将发车' : '已停运', 88, y, 3, c01(pp * 1.4 - 0.4), { align: 'right', color: i === L0.length - 1 ? pen.accent2 : pen.sub }) })
      break
    }
    case 'uFloor': {
      // 楼层索引：一栋楼的几层从下往上，每层一个楼层号和名字，当前那层橙色
      const L0 = its(d, def, 5)
      L0.forEach((s, i) => { const y = 52 - i * 10; const pp = seq(KK, i, L0.length + 1); ln(KK, rect(26, y - 4.5, 48, 9), { r: E.out(pp), color: i === L0.length - 1 ? pen.accent2 : pen.sub }); T(`${i + 1}F`, 32, y, 3.2, pp, { color: pen.accent }); T(s, 60, y, 3.4, pp, { color: i === L0.length - 1 ? pen.accent2 : undefined }) })
      break
    }
    case 'uCrowd': {
      // 站台人群：一排排小人，候车线一条，一个人亮起来
      for (let r = 0; r < 2; r++) for (let i = 0; i < 9; i++) { const hi = r === 0 && i === 5; c.save(); c.globalAlpha *= (hi ? 1 : 0.4) * E.out(seq(KK, (r * 9 + i) * 0.04, 2.4)); personIcon(KK, 10 + i * 10, 26 + r * 14, 8, hi ? pen.accent2 : undefined); c.restore() }
      ln(KK, [[4, 50], [96, 50]], { color: pen.accent2, dash: true })
      T(d.a ?? '', 60, 10, 4, seq(KK, 1.8, 2.4), { color: pen.accent2 })
      if (d.note) T(d.note, 50, 57, 2.6, seq(KK, 2, 2.4))
      break
    }
    case 'uLoop': {
      // 环线：一圈橙色环线，几站在环上，一列小车沿着环走
      const L0 = its(d, def, 4)
      ln(KK, arc(50, 31, 26, 20), { color: pen.accent2, w: 3, r: E.out(seq(KK, 0, 2)) })
      L0.forEach((s, i) => { const a = -Math.PI / 2 + (i / L0.length) * Math.PI * 2; const pp = seq(KK, 0.6 + i * 0.3, 2); dot(KK, 50 + Math.cos(a) * 26, 31 + Math.sin(a) * 20, 1.6, pen.ink, E.out(pp)); T(s, 50 + Math.cos(a) * 34, 31 + Math.sin(a) * 26, 3.6, pp) })
      if (still) { const a = -Math.PI / 2 + t * 0.8; dot(KK, 50 + Math.cos(a) * 26, 31 + Math.sin(a) * 20, 1.2, pen.accent) }
      T(d.a ?? '', 50, 31, 3.4, seq(KK, 1.6, 2), { color: pen.accent2 })
      break
    }
    case 'uTrain': {
      // 列车进度：一根线上几站，一个小车从左往右开，右上「离上架还有 3 站」
      ln(KK, [[8, 40], [92, 40]], { color: pen.accent, w: 3 })
      for (let i = 0; i < 5; i++) dot(KK, 10 + i * 20, 40, 1.3, pen.accent)
      const x = still ? 10 + ((t * 8) % 80) : lerp(10, 50, E.inOut(c01(p)))
      ln(KK, rect(x - 5, 33, 10, 5), { color: pen.accent2, w: 1.6 })
      T(d.a ?? '', 60, 14, 3.4, seq(KK, 0.5, 2), { align: 'left' })
      T(d.b ?? '', 60, 24, 6, seq(KK, 0.9, 2), { align: 'left', color: pen.accent2 })
      break
    }
  }
  c.restore()
}
