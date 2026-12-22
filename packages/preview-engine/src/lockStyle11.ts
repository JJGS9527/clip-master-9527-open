/**
 * 叙事排版 风格11「手账批注」：像拿马克笔在画面上随手批注。霞鹜漫黑手写字，柠檬黄当荧光笔、樱粉当第二种笔色；
 * 每处字都微微歪一点，从左往右「写」出来，线条是手抖的（固定种子，不会每帧乱跳）；版面元素是批注自己的：圈出来、双下划线、荧光笔、箭头批注、划掉改写、星星点缀、
 * 勾选框、弯箭头串、分叉箭头、圈号、绕圈箭头、手绘大括号。MG 页是浅色笔记本内页 / 牛皮纸（便利贴、导图、待办、T 恤涂鸦、圈人、跷跷板、对话泡、手绘循环）。
 * 规则同风格8：跟踪点锁在正中、主画面上只有字（和字上的批注笔画）、只在全屏 MG / 素材进出时硬切。
 */
import { c01, clamp, E, hash, lerp, type Box, type ChipOpt, type Ctx, type DemoData, type Geo, type Pen } from './pushKit'
import { arc, its, labIn, ln, rect, seq, startDemo, type V } from './premiumMg'
import { allBehind, estW, front, measure, rowAround, sizeFor, stagger, subParts, subSize, tallRows, topY, zonesOf } from './lockKit'
import { fitSize, type ChestSpec, type Ctx2, type KwDraw, type KwSpec2, type ListSpec2, type Placed2, type SubDraw } from './trackKit'

/** 手写字：不写死字体，用风格的大字字体（默认霞鹜漫黑；面板「文字字体」换了就跟着换） */
const Hd = (o: ChipOpt = {}): ChipOpt => ({ kind: 'big', align: 'center', weight: 400, spacing: 0, ...o })
/** 手抖的线：每段切成几小段，往两边抖一点（种子固定，画面不跳） */
export function rough(pts: V[], seed: number, amp: number, n = 5): V[] {
  const out: V[] = []
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1]!
    const [bx, by] = pts[i]!
    const len = Math.hypot(bx - ax, by - ay) || 1
    const [nx, ny] = [-(by - ay) / len, (bx - ax) / len]
    for (let j = i === 1 ? 0 : 1; j <= n; j++) {
      const u = j / n
      const d = (hash(seed + i * 13 + j * 7) - 0.5) * 2 * amp * Math.sin(Math.PI * u)
      out.push([lerp(ax, bx, u) + nx * d, lerp(ay, by, u) + ny * d])
    }
  }
  return out
}
/** 椭圆圈（手画：开头和结尾不闭合、多绕一点） */
const loopPts = (cx: number, cy: number, rx: number, ry: number, seed: number): V[] => Array.from({ length: 34 }, (_, i) => { const a = -2.3 + (i / 33) * (Math.PI * 2 + 0.5); const r = 1 + (hash(seed + i) - 0.5) * 0.08; return [cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r] as V })
/** 手写揭开：从左往右露出来，整块微微歪 rot；出场往下一点淡掉 */
function write(c: Ctx, pp: number, q: number, x0: number, yc: number, w: number, h: number, rot: number, draw: () => void): void {
  if (pp <= 0 || q >= 1) return
  c.save()
  c.globalAlpha *= 1 - E.in(q)
  const cx = x0 + w / 2
  c.translate(cx, yc + E.in(q) * h * 0.3); c.rotate(rot); c.translate(-cx, -yc)
  c.beginPath(); c.rect(x0 - h * 0.4, yc - h * 1.3, (w + h * 0.8) * E.inOut(pp), h * 2.6); c.clip()
  draw()
  c.restore()
}
/** 一处手写字（歪一点），返回占的宽 */
function hw(out: Placed2[], k: Ctx2, s: string, x: number, y: number, size: number, o: ChipOpt, pp: number, q: number, seed: number): void {
  if (!s) return
  const rot = (hash(seed) - 0.5) * 0.07
  out.push(front((c) => {
    const sz = fitSize(c, k, s, x, y, size, Hd(o))
    const w = measure(c, k, s, sz, Hd(o))
    const al = o.align ?? 'center'
    const x0 = al === 'left' ? x : al === 'right' ? x - w : x - w / 2
    write(c, pp, q, x0, y, w, sz, rot, () => void k.pen.chip(c, s, x, y, sz, Hd(o)))
  }))
}
/** 一道手画的笔画（画布坐标），按 pp 画出来那么长 */
function stroke(out: Placed2[], k: Ctx2, pts: V[], pp: number, q: number, o: { w?: number; color?: string; arrow?: boolean; alpha?: number } = {}): void {
  out.push(front((c) => {
    if (pp <= 0 || q >= 1) return
    c.save(); c.globalAlpha *= (1 - q) * (o.alpha ?? 1)
    const n = Math.max(2, Math.ceil(pts.length * E.out(pp)))
    k.pen.line(c, pts.slice(0, n), k.u, { w: o.w ?? 3, color: o.color, arrow: o.arrow && pp >= 0.98 })
    c.restore()
  }))
}
/** 量一个手写词的宽（画布像素） */
const wOf = (c: Ctx | null, k: Ctx2, s: string, sz: number): number => (c ? measure(c, k, s, sz, Hd()) : Array.from(s).length * sz)
const K = (id: string, name: string, at: 'behind' | 'side', draw: KwDraw): KwSpec2 => (at === 'behind' ? { id, name, at, kind: 'big', ent: 'wipe', draw: allBehind(draw) } : { id, name, at, kind: 'pairBig', ent: 'wipe', draw })
const L = (id: string, name: string, zone: 'behind' | 'side' | 'flow', draw: KwDraw): ListSpec2 => ({ id, name, kind: 'sCol', ent: 'wipe', zone, draw: zone === 'behind' ? allBehind(draw) : draw })

// ── 关键词 ───────────────────────────────────────────────────────────
const circled: KwDraw = (k, w, p, q) => {
  // 圈出来：头侧一个词，外面一个手画的椭圆圈（不闭合、多绕一点）；第二个词小字写在圈下面
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const a = w[0] ?? ''
  const sz = sizeFor(a, z.w * 0.7, k.S * 0.075)
  const x = z.cx
  const y = z.cy - sz * 0.3
  hw(out, k, a, x, y, sz, {}, stagger(p, 0, 3), q, k.seed)
  const rx = (Array.from(a).length * sz) / 2 + sz * 0.6
  stroke(out, k, loopPts(x, y, rx, sz * 0.95, k.seed + 3), stagger(p, 1, 3), q, { color: k.pen.accent, w: 3.5 })
  hw(out, k, w[1] ?? '', x + rx * 0.4, y + sz * 1.5, sz * 0.45, { color: k.pen.accent2 }, stagger(p, 2, 3), q, k.seed + 5)
  return out
}
const dblUnder: KwDraw = (k, w, p, q) => {
  // 双下划线：头顶一个大词，下面两道手抖的线（第二道短一点）
  const z = zonesOf(k).top
  const out: Placed2[] = []
  const a = w[0] ?? ''
  const sz = Math.min(z.h * 0.5, sizeFor(a, k.W * 0.6, k.S * 0.12))
  // 人后：字的下半截被头挡住，上半截和下划线两头露在外面
  const y = topY(k, z.y0 + sz * 0.6, k.head.top + sz * 0.05)
  hw(out, k, a, k.W / 2, y, sz, {}, stagger(p, 0, 3), q, k.seed + 1)
  const half = (Array.from(a).length * sz) / 2
  stroke(out, k, rough([[k.W / 2 - half, y + sz * 0.62], [k.W / 2 + half, y + sz * 0.58]], k.seed + 7, sz * 0.05, 8), stagger(p, 1, 3), q, { color: k.pen.accent, w: 4 })
  stroke(out, k, rough([[k.W / 2 - half * 0.7, y + sz * 0.8], [k.W / 2 + half * 0.9, y + sz * 0.78]], k.seed + 9, sz * 0.05, 8), stagger(p, 1.5, 3), q, { color: k.pen.accent, w: 3 })
  if (w[1]) hw(out, k, w[1], k.W / 2 + half + sz * 0.3, y - sz * 0.5, sz * 0.36, { align: 'left', color: k.pen.accent2 }, stagger(p, 2, 3), q, k.seed + 2)
  return out
}
const marker: KwDraw = (k, w, p, q) => {
  // 荧光笔：头侧一个词，下半截被柠檬黄荧光笔划过一道（笔画半透明、两头不齐）
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const a = w[0] ?? ''
  const sz = sizeFor(a, z.w * 0.86, k.S * 0.08)
  const x = z.x0 + z.w * 0.06
  const y = z.cy - sz * 0.4
  out.push(front((c) => {
    const pp = stagger(p, 0, 3)
    if (pp <= 0 || q >= 1) return
    const ww = wOf(c, k, a, sz)
    c.save(); c.globalAlpha *= 0.5 * (1 - q); c.fillStyle = k.pen.accent
    c.beginPath(); c.moveTo(x - sz * 0.15, y + sz * 0.05); c.lineTo(x - sz * 0.15 + (ww + sz * 0.3) * E.inOut(pp), y + sz * 0.02); c.lineTo(x - sz * 0.1 + (ww + sz * 0.3) * E.inOut(pp), y + sz * 0.5); c.lineTo(x - sz * 0.2, y + sz * 0.52); c.closePath(); c.fill()
    c.restore()
  }))
  hw(out, k, a, x, y, sz, { align: 'left' }, stagger(p, 0.6, 3), q, k.seed + 4)
  hw(out, k, w[1] ?? '', x, y + sz * 1.2, sz * 0.45, { align: 'left', color: k.pen.accent2 }, stagger(p, 2, 3), q, k.seed + 6)
  return out
}
const arrowNote: KwDraw = (k, w, p, q) => {
  // 箭头批注：头侧远一点写一句话，一根弯弯的手画箭头指向头
  const zs = zonesOf(k)
  const z = zs.wide
  const out: Placed2[] = []
  const a = w[0] ?? ''
  const sz = sizeFor(a, z.w * 0.8, k.S * 0.065)
  const lft = zs.wideLeft
  const x = lft ? z.x0 + z.w * 0.05 : z.x1 - z.w * 0.05
  const y = z.y0 + z.h * 0.2
  hw(out, k, a, x, y, sz, { align: lft ? 'left' : 'right' }, stagger(p, 0, 3), q, k.seed + 8)
  hw(out, k, w[1] ?? '', x, y + sz * 1.1, sz * 0.5, { align: lft ? 'left' : 'right', color: k.pen.accent }, stagger(p, 1, 3), q, k.seed + 9)
  const hx = lft ? k.head.x - k.head.w * 0.08 : k.head.x + k.head.w * 1.08
  const sx = lft ? x + sz * 1.2 : x - sz * 1.2
  const pts: V[] = Array.from({ length: 16 }, (_, i) => { const u = i / 15; return [lerp(sx, hx, u), lerp(y + sz * 1.8, k.head.y + k.head.h * 0.45, u) + Math.sin(u * Math.PI) * sz * 0.8] as V })
  stroke(out, k, pts, stagger(p, 1.6, 3), q, { color: k.pen.accent, w: 3, arrow: true })
  return out
}
const crossOut: KwDraw = (k, w, p, q) => {
  // 划掉改写：先写第一个词，再用一道乱线划掉，上面用樱粉写第二个词，中间一个「^」
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const a = w[0] ?? ''
  const b = w[1] ?? ''
  const sz = sizeFor(a.length > b.length ? a : b, z.w * 0.8, k.S * 0.07)
  const x = z.cx
  const y = z.cy + sz * 0.4
  hw(out, k, a, x, y, sz, { alpha: 0.8 }, stagger(p, 0, 4), q, k.seed + 10)
  const half = (Array.from(a).length * sz) / 2
  stroke(out, k, rough([[x - half, y], [x + half, y - sz * 0.1], [x - half * 0.8, y + sz * 0.12], [x + half * 0.9, y + sz * 0.02]], k.seed + 11, sz * 0.06, 4), stagger(p, 1, 4), q, { color: k.pen.accent2, w: 3 })
  hw(out, k, '^', x, y - sz * 0.75, sz * 0.6, { color: k.pen.accent2 }, stagger(p, 2, 4), q, k.seed + 12)
  hw(out, k, b, x, y - sz * 1.35, sz, { color: k.pen.accent }, stagger(p, 2.4, 4), q, k.seed + 13)
  return out
}
const stars: KwDraw = (k, w, p, q) => {
  // 星星点缀：头顶一个词，周围冒出几颗手画的小星星、小闪光
  const z = zonesOf(k).top
  const out: Placed2[] = []
  const a = w[0] ?? ''
  const sz = Math.min(z.h * 0.5, sizeFor(a, k.W * 0.55, k.S * 0.11))
  const y = topY(k, z.y0 + sz * 0.6, k.head.top + sz * 0.05)
  hw(out, k, a, k.W / 2, y, sz, {}, stagger(p, 0, 3), q, k.seed + 14)
  const half = (Array.from(a).length * sz) / 2
  const spots: Array<[number, number, number]> = [[-half - sz * 0.6, -sz * 0.3, 0.5], [half + sz * 0.5, -sz * 0.45, 0.42], [half + sz * 0.8, sz * 0.25, 0.3], [-half - sz * 0.3, sz * 0.4, 0.3]]
  spots.forEach(([dx, dy, s], i) => {
    const cx = k.W / 2 + dx
    const cy = y + dy
    const r = sz * s
    const pts: V[] = Array.from({ length: 11 }, (_, j) => { const an = -Math.PI / 2 + (j * Math.PI) / 5; const rr = j % 2 ? r * 0.42 : r; return [cx + Math.cos(an) * rr, cy + Math.sin(an) * rr] as V })
    stroke(out, k, rough(pts, k.seed + 20 + i, r * 0.05, 2), stagger(p, 1 + i * 0.3, 3), q, { color: i % 2 ? k.pen.accent2 : k.pen.accent, w: 2.4 })
  })
  if (w[1]) hw(out, k, w[1], k.W / 2, y + sz * 0.95, sz * 0.34, { color: k.pen.accent2 }, stagger(p, 2.4, 3), q, k.seed + 15)
  return out
}
export const KW11: KwSpec2[] = [
  K('k01', '头侧 · 圈出来', 'side', circled), K('k02', '头顶 · 双下划线', 'behind', dblUnder), K('k03', '头侧 · 荧光笔', 'side', marker),
  K('k04', '头侧 · 箭头批注', 'side', arrowNote), K('k05', '头侧 · 划掉改写', 'side', crossOut), K('k06', '头顶 · 星星点缀', 'behind', stars)
]

// ── 并列词 / 文字流程图 ──────────────────────────────────────────────
const todo: KwDraw = (k, items, p, q) => {
  // 勾选框：手画的小方框一个个画出来，再一笔勾上，后面写字
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const L0 = items.slice(0, 5)
  const sz = Math.min(z.h / (L0.length * 1.7), ...L0.map((s) => sizeFor(s, z.w * 0.7, k.S * 0.06)))
  const y0 = z.cy - ((L0.length - 1) * sz * 1.6) / 2
  L0.forEach((s, i) => {
    const y = y0 + i * sz * 1.6
    const pp = stagger(p, i, L0.length)
    const bx = z.x0 + sz * 0.2
    stroke(out, k, rough([[bx, y - sz * 0.4], [bx + sz * 0.8, y - sz * 0.42], [bx + sz * 0.82, y + sz * 0.4], [bx, y + sz * 0.42], [bx, y - sz * 0.4]], k.seed + i * 5, sz * 0.04, 2), pp, q, { w: 2.4 })
    stroke(out, k, [[bx + sz * 0.1, y], [bx + sz * 0.35, y + sz * 0.3], [bx + sz * 1, y - sz * 0.6]], c01(pp * 1.6 - 0.6), q, { color: k.pen.accent, w: 4 })
    hw(out, k, s, bx + sz * 1.3, y, sz, { align: 'left' }, c01(pp * 1.4 - 0.2), q, k.seed + 30 + i)
  })
  return out
}
const curveChain: KwDraw = (k, items, p, q) => {
  // 弯箭头串（文字流程图）：头顶一排词（绕开头：左边几个、右边几个），词和词之间一根往上拱的手画箭头，跨过头顶的那一根拱得高一点
  const z = zonesOf(k).top
  const out: Placed2[] = []
  const L0 = items.slice(0, 4)
  const n = L0.length
  let sz = Math.min(k.S * 0.075, z.h * 0.4)
  let xs: number[] | null = null
  for (let tries = 0; tries < 8 && !xs; tries++) { xs = rowAround(k, L0.map((s) => estW(s, sz) + sz * 0.4), sz * 1.4); if (!xs) sz *= 0.85 }
  const X = xs ?? L0.map((_, i) => k.W * ((i + 0.5) / n))
  const y = topY(k, z.y0 + sz * 1.5, k.head.top + sz * 0.6)
  L0.forEach((s, i) => {
    hw(out, k, s, X[i]!, y, sz, { color: i === n - 1 ? k.pen.accent : undefined }, stagger(p, i, n), q, k.seed + 40 + i)
    if (i < n - 1) {
      const xa = X[i]! + estW(s, sz) / 2 + sz * 0.1
      const xb = X[i + 1]! - estW(L0[i + 1]!, sz) / 2 - sz * 0.1
      const lift = Math.min(sz * 1.2, Math.max(sz * 0.5, (xb - xa) * 0.12))
      const pts: V[] = Array.from({ length: 14 }, (_, j) => { const u = j / 13; return [lerp(xa, xb, u), y - sz * 0.5 - Math.sin(u * Math.PI) * lift] as V })
      stroke(out, k, pts, stagger(p, i + 0.5, n), q, { color: k.pen.accent2, w: 2.6, arrow: true })
    }
  })
  return out
}
const fork: KwDraw = (k, items, p, q) => {
  // 分叉箭头（文字流程图）：头侧先写第一个词，分出两根弯箭头到后两个词
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const a = items[0] ?? ''
  const two = items.slice(1, 3)
  const sz = Math.min(k.S * 0.06, z.w / (Array.from(a).length + Math.max(1, ...two.map((s) => Array.from(s).length)) + 3))
  const xa = z.x0 + (Array.from(a).length * sz) / 2 + sz * 0.2
  hw(out, k, a, xa, z.cy, sz * 1.1, {}, stagger(p, 0, 3), q, k.seed + 50)
  const xb = xa + (Array.from(a).length * sz) / 2 + sz * 2.4
  two.forEach((s, i) => {
    const sg = i ? 1 : -1
    const yb = z.cy + sg * sz * 1.4
    const pts: V[] = Array.from({ length: 10 }, (_, j) => { const u = j / 9; return [lerp(xa + (Array.from(a).length * sz) / 2 + sz * 0.2, xb - sz * 0.3, u), lerp(z.cy, yb, E.inOut(u))] as V })
    stroke(out, k, pts, stagger(p, 0.8 + i * 0.5, 3), q, { color: k.pen.accent2, w: 2.6, arrow: true })
    hw(out, k, s, xb, yb, sz, { align: 'left', color: i === two.length - 1 ? k.pen.accent : undefined }, stagger(p, 1.3 + i * 0.5, 3), q, k.seed + 51 + i)
  })
  return out
}
const circNum: KwDraw = (k, items, p, q) => {
  // 圈号：每条前面一个手画的小圆圈里写数字（樱粉），后面手写条目
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const L0 = items.slice(0, 5)
  const sz = Math.min(z.h / (L0.length * 1.7), ...L0.map((s) => sizeFor(s, z.w * 0.72, k.S * 0.06)))
  const y0 = z.cy - ((L0.length - 1) * sz * 1.6) / 2
  L0.forEach((s, i) => {
    const y = y0 + i * sz * 1.6
    const pp = stagger(p, i, L0.length)
    const cx = z.x0 + sz * 0.6
    stroke(out, k, loopPts(cx, y, sz * 0.48, sz * 0.48, k.seed + 60 + i), pp, q, { color: k.pen.accent2, w: 2.4 })
    hw(out, k, String(i + 1), cx, y, sz * 0.62, { color: k.pen.accent2 }, pp, q, k.seed + 61 + i)
    hw(out, k, s, cx + sz * 0.9, y, sz, { align: 'left' }, c01(pp * 1.3 - 0.2), q, k.seed + 70 + i)
  })
  return out
}
const roundLoop: KwDraw = (k, items, p, q) => {
  // 绕圈箭头（文字流程图）：头侧一个手画的大圆圈箭头，几个词贴着圈排一圈
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const L0 = items.slice(0, 4)
  const R = Math.min(z.w, z.h) * 0.32
  const cx = z.cx
  const cy = z.cy
  const pts: V[] = Array.from({ length: 40 }, (_, i) => { const a = -Math.PI / 2 + (i / 39) * Math.PI * 1.8; const r = R * (1 + (hash(k.seed + i) - 0.5) * 0.05); return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as V })
  stroke(out, k, pts, stagger(p, 0, 2), q, { color: k.pen.accent, w: 3, arrow: true })
  const sz = Math.min(R * 0.42, ...L0.map((s) => sizeFor(s, R * 1.1, k.S * 0.055)))
  L0.forEach((s, i) => { const a = -Math.PI / 2 + (i / L0.length) * Math.PI * 2; hw(out, k, s, cx + Math.cos(a) * R * 1.0, cy + Math.sin(a) * R * 1.0 + (Math.sin(a) > 0.2 ? sz * 0.5 : Math.sin(a) < -0.2 ? -sz * 0.5 : 0), sz, { color: i === L0.length - 1 ? k.pen.accent2 : undefined }, stagger(p, 0.6 + i * 0.4, 2.4), q, k.seed + 80 + i) })
  return out
}
const handBrace: KwDraw = (k, items, p, q) => {
  // 手绘大括号：前几项一列，右边一个手画的「}」，括号外写最后一项（归纳）
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const L0 = items.slice(0, Math.max(2, items.length - 1))
  const sum = items.length > 2 ? items[items.length - 1]! : ''
  const sz = Math.min(z.h / (L0.length * 1.7), sizeFor(L0.reduce((a, b) => (Array.from(a).length >= Array.from(b).length ? a : b), ''), z.w * 0.45, k.S * 0.055))
  const y0 = z.cy - ((L0.length - 1) * sz * 1.5) / 2
  const xr = z.x0 + sz * Math.max(...L0.map((s) => Array.from(s).length)) + sz * 0.5
  L0.forEach((s, i) => hw(out, k, s, z.x0 + sz * 0.2, y0 + i * sz * 1.5, sz, { align: 'left' }, stagger(p, i, L0.length + 1), q, k.seed + 90 + i))
  const ya = y0 - sz * 0.6
  const yb = y0 + (L0.length - 1) * sz * 1.5 + sz * 0.6
  const ym = (ya + yb) / 2
  stroke(out, k, rough([[xr, ya], [xr + sz * 0.3, ya + sz * 0.2], [xr + sz * 0.3, ym - sz * 0.3], [xr + sz * 0.6, ym], [xr + sz * 0.3, ym + sz * 0.3], [xr + sz * 0.3, yb - sz * 0.2], [xr, yb]], k.seed + 95, sz * 0.03, 3), stagger(p, L0.length, L0.length + 1), q, { color: k.pen.accent, w: 3 })
  if (sum) hw(out, k, sum, xr + sz * 0.9, ym, sz * 1.1, { align: 'left', color: k.pen.accent }, stagger(p, L0.length + 0.5, L0.length + 1), q, k.seed + 96)
  return out
}
export const LIST11: ListSpec2[] = tallRows({ l01: { mark: ['☐', '☐', '☐', '☐', '☐'] }, l04: { mark: ['①', '②', '③', '④', '⑤'] } }, [
  L('l01', '手画勾选框', 'side', todo), L('l02', '流程 · 弯箭头串（头顶）', 'behind', curveChain), L('l03', '流程 · 分叉箭头', 'flow', fork),
  L('l04', '圈号 ①②③', 'side', circNum), L('l05', '流程 · 绕圈箭头', 'flow', roundLoop), L('l06', '流程 · 手绘大括号', 'flow', handBrace)
])

// ── 字幕 ─────────────────────────────────────────────────────────────
const S = (id: string, name: string, kind: ChestSpec['kind'], draw: SubDraw): ChestSpec => ({ id, name, kind, draw })
const keyMark = (c: Ctx, o: Parameters<SubDraw>[1], sz: number, x0: number, before: string, key: string, mode: 'hl' | 'circle' | 'wave'): void => {
  if (!key) return
  const opt = Hd({ align: 'left' })
  const xb = x0 + measure(c, o, before, sz, opt)
  const wk = measure(c, o, key, sz, opt)
  const a = E.out(c01((o.st - 0.15) / 0.35))
  c.save()
  if (mode === 'hl') { c.globalAlpha *= 0.5 * a; c.fillStyle = o.pen.accent; c.fillRect(xb - sz * 0.08, o.y + sz * 0.05, (wk + sz * 0.16) * a, sz * 0.42) }
  else if (mode === 'circle') { o.pen.line(c, loopPts(xb + wk / 2, o.y, wk / 2 + sz * 0.35, sz * 0.75, 7).slice(0, Math.max(2, Math.ceil(34 * a))), o.S / 1080, { w: 3, color: o.pen.accent2 }) }
  c.restore()
}
const subHL: SubDraw = (c, o) => {
  // 手写整句，重点词下半截荧光笔划一道
  const sp = subParts(o.text)
  const opt = Hd({ align: 'left' })
  const sz = subSize(c, o, sp.plain, o.W * 0.8, opt, 1.1)
  const w = measure(c, o, sp.plain, sz, opt)
  const x0 = o.x - w / 2
  c.save(); c.globalAlpha *= E.out(c01(o.st / 0.2))
  keyMark(c, o, sz, x0, sp.before, sp.key, 'hl')
  o.pen.chip(c, sp.plain, x0, o.y, sz, opt)
  c.restore()
}
const subTilt: SubDraw = (c, o) => {
  // 整句微微往上歪 2°，从左往右写出来
  const sp = subParts(o.text)
  const opt = Hd({ align: 'left' })
  const sz = subSize(c, o, sp.plain, o.W * 0.78, opt, 1.1)
  const w = measure(c, o, o.text, sz, opt)
  const x0 = o.x - w / 2
  write(c, c01(o.st / 0.5), 0, x0, o.y, w, sz, -0.035, () => void o.pen.chip(c, o.text, x0, o.y, sz, opt))
}
const subCircle: SubDraw = (c, o) => {
  // 整句；重点词外面画一个樱粉的圈
  const sp = subParts(o.text)
  const opt = Hd({ align: 'left' })
  const sz = subSize(c, o, sp.plain, o.W * 0.74, opt, 1.05)
  const w = measure(c, o, sp.plain, sz, opt)
  const x0 = o.x - w / 2
  c.save(); c.globalAlpha *= E.out(c01(o.st / 0.2))
  o.pen.chip(c, o.text, x0, o.y, sz, opt)
  keyMark(c, o, sz, x0, sp.before, sp.key, 'circle')
  c.restore()
}
const subWave: SubDraw = (c, o) => {
  // 整句下面一道手抖的波浪线，从左往右画出来
  const sp = subParts(o.text)
  const opt = Hd({ align: 'left' })
  const sz = subSize(c, o, sp.plain, o.W * 0.8, opt, 1.05)
  const w = measure(c, o, o.text, sz, opt)
  const x0 = clamp(o.x - w / 2, o.S * 0.05, o.W - o.S * 0.05 - w)
  c.save(); c.globalAlpha *= E.out(c01(o.st / 0.2))
  o.pen.chip(c, o.text, x0, o.y, sz, opt)
  const a = E.out(c01((o.st - 0.1) / 0.6))
  const pts: V[] = Array.from({ length: 30 }, (_, i) => [x0 + (w * i) / 29, o.y + sz * 0.68 + Math.sin(i * 1.3) * sz * 0.07] as V)
  o.pen.line(c, pts.slice(0, Math.max(2, Math.ceil(30 * a))), o.S / 1080, { w: 2.4, color: o.pen.accent })
  c.restore()
}
export const SUB11: ChestSpec[] = [S('s01', '手写 · 重点词荧光笔', 'plain', subHL), S('s02', '手写 · 微歪写出来', 'plain', subTilt), S('s03', '手写 · 重点词画圈', 'plain', subCircle), S('s04', '手写 · 波浪下划线', 'plain', subWave)]

// ── MG（笔记本内页 / 牛皮纸） ────────────────────────────────────────
export const MG11_KINDS = ['hSticky', 'hMind', 'hTodo', 'hTee', 'hCrowd', 'hSeesaw', 'hBubbles', 'hLoop'] as const
export type Mg11Kind = (typeof MG11_KINDS)[number]
const SET11: ReadonlySet<string> = new Set(MG11_KINDS)
export const isMg11 = (s: string): s is Mg11Kind => SET11.has(s)
export const MG11_DEFAULTS: Record<Mg11Kind, DemoData> = {
  hSticky: { items: ['运动服', '街头服', '宗教服饰'], a: '先挑一个' },
  hMind: { a: '产品', items: ['卖得动', '细分', '对的人', '真朋友'] },
  hTodo: { items: ['选一个细分', '想清楚卖给谁', '问三四个真朋友', '回到画板改'] },
  hTee: { a: '我的第一件', items: ['领口', '印花', '版型'] },
  hCrowd: { a: '就是他', note: '想穿你衣服的人' },
  hSeesaw: { items: ['你的意见', '买家的意见'] },
  hBubbles: { items: ['太普通了', '我不会买', '颜色不对'], a: '真朋友的真话' },
  hLoop: { items: ['画', '问', '改'], note: '转到对为止' }
}
export function drawMg11(c: Ctx, kind: Mg11Kind, b0: Box, d0: DemoData, p: number, t: number, pen: Pen, g: Geo): void {
  const def = MG11_DEFAULTS[kind]
  const { K: KK, d } = startDemo(c, b0, d0, def, p, t, pen, g)
  const still = p >= 1
  const H = (s: string, x: number, y: number, size: number, o: ChipOpt = {}, pp = 1): void => labIn(KK, pp, s, x, y, size, { kind: 'big', weight: 400, ...o }, 'wipe')
  const R = (pts: V[], seed: number, o: { r?: number; color?: string; w?: number; arrow?: boolean } = {}): void => ln(KK, rough(pts, seed, 0.5, 3), o)
  c.save()
  switch (kind) {
    case 'hSticky': {
      // 三张便利贴一张张贴上去（歪着），第一张被圈出来
      const L0 = its(d, def, 4)
      L0.forEach((s, i) => {
        const x = 12 + i * (76 / L0.length)
        const pp = seq(KK, i, L0.length + 1)
        const rot = (hash(i * 3) - 0.5) * 0.2
        const [px, py] = [KK.a.x + (x + 10) * KK.k, KK.a.y + 28 * KK.k]
        c.save(); c.globalAlpha *= E.out(pp); c.translate(px, py); c.rotate(rot); c.translate(-px, -py + (1 - E.back(pp)) * -KK.k * 6)
        c.fillStyle = i === 0 ? pen.accent : pen.soft; c.globalAlpha *= 0.55; c.fillRect(KK.a.x + x * KK.k, KK.a.y + 16 * KK.k, 20 * KK.k, 22 * KK.k); c.globalAlpha /= 0.55
        H(s, x + 10, 27, 3.4, {}, 1)
        c.restore()
      })
      R(arc(22, 27, 14, 16, -2.4, 3.9, 30), 5, { r: E.out(seq(KK, L0.length, L0.length + 1)), color: pen.accent2, w: 1.6 })
      H(d.a ?? '', 22, 52, 3.4, { color: pen.accent2 }, seq(KK, L0.length + 0.4, L0.length + 1))
      break
    }
    case 'hMind': {
      // 导图：中间一个圈写主题，四根手画的枝条伸出去，各写一个词
      const L0 = its(d, def, 6)
      R(arc(50, 30, 11, 7, 0, Math.PI * 2, 24), 9, { r: E.out(c01(p * 1.6)), color: pen.accent2 })
      H(d.a ?? '', 50, 30, 4.4, {}, seq(KK, 0, 3))
      L0.forEach((s, i) => {
        const an = -Math.PI / 2 + (i / L0.length) * Math.PI * 2 + 0.4
        const [x1, y1] = [50 + Math.cos(an) * 13, 30 + Math.sin(an) * 8.5]
        const [x2, y2] = [50 + Math.cos(an) * 30, 30 + Math.sin(an) * 22]
        const pp = seq(KK, 0.8 + i * 0.4, 3)
        R([[x1, y1], [lerp(x1, x2, 0.5) + 2, lerp(y1, y2, 0.5) - 2], [x2, y2]], 20 + i, { r: E.out(pp) })
        H(s, x2 + Math.cos(an) * 6, y2 + Math.sin(an) * 3, 3.2, { color: i === 0 ? pen.accent2 : undefined }, c01(pp * 1.4 - 0.3))
      })
      break
    }
    case 'hTodo': {
      const L0 = its(d, def, 5)
      L0.forEach((s, i) => {
        const y = 12 + i * 10
        const pp = seq(KK, i, L0.length + 1)
        R(rect(14, y - 3, 6, 6), 30 + i, { r: E.out(pp) })
        const tick = c01(pp * 1.6 - 0.6)
        if (tick > 0) ln(KK, [[15, y], [17, y + 2.4], [22, y - 4]], { r: E.out(tick), color: pen.accent2, w: 1.6 })
        H(s, 26, y, 3.6, { align: 'left' }, c01(pp * 1.4 - 0.2))
        if (tick >= 1) ln(KK, rough([[26, y + 0.4], [26 + Array.from(s).length * 4.6, y + 0.2]], 40 + i, 0.3, 4), { color: pen.sub })
      })
      break
    }
    case 'hTee': {
      // T 恤涂鸦：手抖线画一件 T 恤，三根箭头标注领口、印花、版型
      const tee: V[] = [[40, 12], [28, 16], [22, 26], [29, 29], [32, 23], [32, 50], [62, 50], [62, 23], [65, 29], [72, 26], [66, 16], [54, 12], [47, 17], [40, 12]]
      R(tee, 50, { r: still ? 1 : E.inOut(seq(KK, 0, 3)) })
      R(arc(47, 32, 6, 5, 0, Math.PI * 2, 16), 51, { r: E.out(seq(KK, 1, 3)), color: pen.accent })
      const L0 = its(d, def, 3)
      const tips: Array<[V, V]> = [[[47, 16], [80, 10]], [[52, 32], [84, 30]], [[62, 46], [82, 52]]]
      L0.forEach((s, i) => { const [a, b] = tips[i]!; const pp = seq(KK, 1.4 + i * 0.4, 3); R([b, [lerp(a[0], b[0], 0.5), lerp(a[1], b[1], 0.5) - 3], a], 60 + i, { r: E.out(pp), color: pen.accent2, arrow: true }); H(s, b[0] + 5, b[1], 3.2, { align: 'left', color: pen.accent2 }, c01(pp * 1.4 - 0.3)) })
      H(d.a ?? '', 20, 56, 3.4, {}, seq(KK, 2.6, 3))
      break
    }
    case 'hCrowd': {
      // 一排火柴人，手画一个圈把其中一个圈出来，旁边写「就是他」
      for (let i = 0; i < 7; i++) {
        const x = 12 + i * 12
        const pp = seq(KK, i * 0.2, 3)
        c.save(); c.globalAlpha *= E.out(pp) * (i === 4 ? 1 : 0.5)
        R(arc(x, 24, 2.6, 2.6, 0, Math.PI * 2, 10), 70 + i, { color: i === 4 ? pen.accent2 : undefined })
        R([[x, 27], [x, 38]], 80 + i, { color: i === 4 ? pen.accent2 : undefined }); R([[x - 4, 31], [x + 4, 31]], 90 + i); R([[x, 38], [x - 3, 45]], 100 + i); R([[x, 38], [x + 3, 45]], 110 + i)
        c.restore()
      }
      R(arc(60, 34, 8, 15, -2.4, 3.9, 30), 120, { r: E.out(seq(KK, 1.8, 3)), color: pen.accent2, w: 1.6 })
      H(d.a ?? '', 80, 12, 4.2, { color: pen.accent2 }, seq(KK, 2.2, 3))
      R([[76, 15], [70, 20], [66, 23]], 121, { r: E.out(seq(KK, 2.4, 3)), color: pen.accent2, arrow: true })
      if (d.note) H(d.note, 50, 56, 3, {}, seq(KK, 2.6, 3))
      break
    }
    case 'hSeesaw': {
      // 跷跷板：手画三角支点、一根板子翘着，轻的一头「你的意见」翘起来，重的「买家的意见」压下去
      const L0 = its(d, def, 2)
      const tilt = E.inOut(seq(KK, 1, 3)) * 0.2 + (still ? Math.sin(t * 1.2) * 0.015 : 0)
      R([[50, 34], [44, 46], [56, 46], [50, 34]], 130, { r: E.out(c01(p * 2)) })
      const [ex, ey] = [Math.cos(tilt) * 34, Math.sin(tilt) * 34]
      R([[50 - ex, 34 - ey], [50 + ex, 34 + ey]], 131, { r: E.out(seq(KK, 0.6, 3)), w: 1.6 })
      H(L0[0] ?? '', 50 - ex, 34 - ey - 5, 3.6, {}, seq(KK, 1.6, 3))
      H(L0[1] ?? '', 50 + ex, 34 + ey - 5, 4.2, { color: pen.accent2 }, seq(KK, 1.9, 3))
      R([[16, 50], [84, 50]], 132, { color: pen.sub })
      break
    }
    case 'hBubbles': {
      // 对话泡：三四个人头顶各冒一个手画的泡泡，写一句真话
      const L0 = its(d, def, 4)
      L0.forEach((s, i) => {
        const x = 16 + i * (68 / Math.max(1, L0.length - 1))
        const pp = seq(KK, i * 0.8, L0.length * 0.8 + 1)
        R(arc(x, 46, 3, 3, 0, Math.PI * 2, 10), 140 + i, { r: E.out(pp) }); R([[x - 5, 56], [x, 50], [x + 5, 56]], 150 + i, { r: E.out(pp) })
        const bp = c01(pp * 1.5 - 0.4)
        R(arc(x, 26 + (i % 2) * 4, 11, 6.5, 0, Math.PI * 2, 22), 160 + i, { r: E.out(bp), color: i === 1 ? pen.accent2 : undefined })
        R([[x - 1, 32 + (i % 2) * 4], [x, 38], [x + 2, 32 + (i % 2) * 4]], 170 + i, { r: E.out(bp) })
        H(s, x, 26 + (i % 2) * 4, 2.8, { color: i === 1 ? pen.accent2 : undefined }, c01(bp * 1.4 - 0.3))
      })
      H(d.a ?? '', 50, 6, 3.6, {}, seq(KK, 0, 3))
      break
    }
    case 'hLoop': {
      // 手画循环：三个词围成一圈，三根弯箭头首尾相接，一颗小星星沿着圈走
      const L0 = its(d, def, 4)
      const n = L0.length
      L0.forEach((s, i) => {
        const a0 = -Math.PI / 2 + (i / n) * Math.PI * 2
        const a1 = a0 + (Math.PI * 2) / n
        const pp = seq(KK, i * 0.7, n * 0.7 + 0.8)
        H(s, 50 + Math.cos(a0) * 24, 30 + Math.sin(a0) * 18, 5, { color: i === n - 1 ? pen.accent2 : undefined }, pp)
        R(arc(50, 30, 24, 18, a0 + 0.45, a1 - 0.45, 12), 180 + i, { r: E.out(c01(pp * 1.4 - 0.3)), color: pen.accent2, arrow: true })
      })
      if (still) { const a = -Math.PI / 2 + t * 0.9; H('★', 50 + Math.cos(a) * 24, 30 + Math.sin(a) * 18, 2.4, { color: pen.accent }, 1) }
      if (d.note) H(d.note, 50, 58, 3.2, {}, seq(KK, n * 0.7 + 0.4, n * 0.7 + 0.8))
      break
    }
  }
  c.restore()
}
