/**
 * 叙事排版 风格9「报头排版」：把主画面当一页报纸 / 杂志来排字。粗宋标题、细衬线数字、报红一种强调色；
 * 字从左往右像印出来一样揭开（墨迹揭开），出场往下沉着淡掉；版面元素是报纸自己的：通栏标题、首字下沉、引语、期号、导语、刊头、目录、分栏、罗马编号、见下页、大括号、对照。
 * MG 页是浅色报纸版面（头版、新闻柱状图、整页引语、目录页、人物稿、两栏对照、时装图版、审稿章）。
 * 规则同风格8：跟踪点锁在正中、主画面上只有字、只在全屏 MG / 素材进出时硬切。
 */
import { c01, clamp, E, lerp, type Box, type ChipOpt, type Ctx, type DemoData, type Geo, type Pen } from './pushKit'
import { arc, dot, its, labIn, ln, personIcon, rect, seq, startDemo, type V } from './premiumMg'
import { allBehind, behind, estW, front, measure, rowAround, sizeFor, stagger, subParts, subSize, tall, tallRows, topY, zonesOf } from './lockKit'
import { fitSize, type ChestSpec, type Ctx2, type KwDraw, type KwSpec2, type ListSpec2, type Placed2, type SubDraw } from './trackKit'

const SERIF_NUM = 'Cormorant Garamond'
/** 墨迹揭开：从左往右揭开一条，揭的时候往上落定一点；出场往下沉着淡掉 */
function ink(c: Ctx, pp: number, q: number, x0: number, yc: number, w: number, h: number, draw: () => void): void {
  if (pp <= 0 || q >= 1) return
  const e = E.out(pp)
  c.save()
  c.globalAlpha *= 1 - E.in(q)
  c.beginPath()
  c.rect(x0 - h * 0.3, yc - h * 1.2, (w + h * 0.6) * e, h * 2.4)
  c.clip()
  c.translate(0, (1 - e) * h * 0.12 + E.in(q) * h * 0.25)
  draw()
  c.restore()
}
/** 一处字带墨迹揭开 */
function put(out: Placed2[], k: Ctx2, s: string, x: number, y: number, size: number, o: ChipOpt, pp: number, q: number, back = false): void {
  if (!s) return
  out.push((back ? behind : front)((c) => {
    const sz = fitSize(c, k, s, x, y, size, o)
    const w = measure(c, k, s, sz, o)
    const al = o.align ?? 'center'
    const x0 = al === 'left' ? x : al === 'right' ? x - w : x - w / 2
    ink(c, pp, q, x0, y, w, sz, () => void k.pen.chip(c, s, x, y, sz, o))
  }))
}
/** 细线从左往右画出来 */
function rule(out: Placed2[], k: Ctx2, x0: number, x1: number, y: number, pp: number, q: number, o: { w?: number; color?: string; back?: boolean } = {}): void {
  out.push((o.back ? behind : front)((c) => {
    if (pp <= 0 || q >= 1) return
    c.save(); c.globalAlpha *= 1 - q
    k.pen.line(c, [[x0, y], [lerp(x0, x1, E.out(pp)), y]], k.u, { w: o.w ?? 1.5, color: o.color })
    c.restore()
  }))
}
const K = (id: string, name: string, at: 'behind' | 'side', draw: KwDraw): KwSpec2 => (at === 'behind' ? { id, name, at, kind: 'big', ent: 'fade', draw: allBehind(draw) } : { id, name, at, kind: 'pairBig', ent: 'fade', draw })
const L = (id: string, name: string, zone: 'behind' | 'side' | 'flow', draw: KwDraw): ListSpec2 => ({ id, name, kind: 'sCol', ent: 'fade', zone, draw: zone === 'behind' ? allBehind(draw) : draw })

// ── 关键词 ───────────────────────────────────────────────────────────
const headline: KwDraw = (k, w, p, q) => {
  // 通栏标题：上面两道细线 + 一行小字（栏目），中间粗宋大标题，下面一道细线
  const z = zonesOf(k).top
  const out: Placed2[] = []
  const big = w[0] ?? ''
  const sz = Math.min(z.h * 0.52, sizeFor(big, z.w * 0.8, k.S * 0.15, 0.6))
  // 人后大标题：字的下半截被头挡住，上半截露在头顶上面（不是整个字藏在头后）
  const y = topY(k, z.y0 + sz * 0.75, k.head.top + sz * 0.05)
  const x0 = k.W * 0.12
  const x1 = k.W * 0.88
  rule(out, k, x0, x1, z.y0 + z.h * 0.12, stagger(p, 0, 3), q, { w: 2.4, back: true })
  rule(out, k, x0, x1, z.y0 + z.h * 0.12 + k.S * 0.008, stagger(p, 0.3, 3), q, { w: 1, back: true })
  put(out, k, w[1] ?? '', k.W / 2, z.y0 + z.h * 0.24, sz * 0.2, { kind: 'tag', align: 'center', acc: true }, stagger(p, 0.6, 3), q, true)
  put(out, k, big, k.W / 2, y, sz, { kind: 'big', align: 'center' }, stagger(p, 1, 3), q, true)
  rule(out, k, x0, x1, y + sz * 0.62, stagger(p, 2, 3), q, { w: 1, back: true })
  return out
}
const dropCap: KwDraw = (k, w, p, q) => {
  // 首字下沉：第一个字特别大（报红），剩下的字和第二个词在它旁边排两行
  const zs = zonesOf(k)
  const z = zs.wide
  const out: Placed2[] = []
  const s = w[0] ?? ''
  const ch = Array.from(s)
  const cap = ch[0] ?? ''
  const rest = ch.slice(1).join('')
  const capSz = Math.min(z.h * 0.42, z.w * 0.42, k.S * 0.2)
  const small = Math.min(capSz * 0.34, (z.w - capSz * 1.1) / Math.max(2, Math.max(Array.from(rest).length, Array.from(w[1] ?? '').length) + 0.5))
  const cy = z.cy - z.h * 0.08
  const xCap = z.x0 + capSz * 0.55
  put(out, k, cap, xCap, cy, capSz, { kind: 'big', align: 'center', acc: true }, stagger(p, 0, 3), q)
  put(out, k, rest, xCap + capSz * 0.6, cy - small * 0.7, small * 1.3, { kind: 'big', align: 'left' }, stagger(p, 1, 3), q)
  put(out, k, w[1] ?? '', xCap + capSz * 0.6, cy + small * 0.9, small, { kind: 'plain', align: 'left' }, stagger(p, 1.6, 3), q)
  rule(out, k, z.x0, z.x0 + capSz * 1.1 + small * 6, cy + capSz * 0.62, stagger(p, 2.2, 3), q, { w: 1 })
  return out
}
const pull: KwDraw = (k, w, p, q) => {
  // 引语：一个很大的报红引号，两行引语（粗宋），破折号 + 小字出处
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const a = w[0] ?? ''
  const sz = sizeFor(a, z.w * 0.92, k.S * 0.07, 0.4)
  const x = z.x0 + z.w * 0.04
  put(out, k, '“', x + sz * 0.2, z.cy - sz * 1.3, sz * 2.2, { kind: 'big', align: 'left', acc: true, family: SERIF_NUM }, stagger(p, 0, 3), q)
  put(out, k, a, x, z.cy, sz, { kind: 'big', align: 'left' }, stagger(p, 0.8, 3), q)
  put(out, k, w[1] ? `—— ${w[1]}` : '', x, z.cy + sz * 1.1, sz * 0.42, { kind: 'plain', align: 'left' }, stagger(p, 1.8, 3), q)
  return out
}
const issue: KwDraw = (k, w, p, q) => {
  // 期号：「No.」小字 + 很大的细衬线数字（词里没有数字就用 01），下面一道线和标题
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const num = ((w[0] ?? '').match(/\d+/) ?? ['01'])[0]!.padStart(2, '0')
  const label = (w[0] ?? '').replace(/\d+/, '').trim() || w[1] || ''
  const nsz = Math.min(z.h * 0.5, z.w * 0.5, k.S * 0.22)
  const x = z.cx
  put(out, k, 'No.', x - nsz * 0.62, z.cy - nsz * 0.38, nsz * 0.2, { kind: 'plain', align: 'right', family: SERIF_NUM }, stagger(p, 0, 3), q)
  put(out, k, num, x, z.cy, nsz, { kind: 'big', align: 'center', family: SERIF_NUM, acc: true }, stagger(p, 0.6, 3), q)
  rule(out, k, x - nsz * 0.6, x + nsz * 0.6, z.cy + nsz * 0.5, stagger(p, 1.4, 3), q, { w: 1 })
  put(out, k, label, x, z.cy + nsz * 0.75, Math.min(nsz * 0.26, sizeFor(label, z.w, k.S * 0.05)), { kind: 'big', align: 'center' }, stagger(p, 1.8, 3), q)
  return out
}
const deck: KwDraw = (k, w, p, q) => {
  // 标题 + 导语：头侧一个粗宋标题，下面一行点线，再一行小字导语
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const a = w[0] ?? ''
  const sz = Math.min(z.h * 0.24, sizeFor(a, z.w * 0.94, k.S * 0.08, 0.3))
  const x = z.x0 + z.w * 0.03
  const y = z.cy - sz * 0.4
  put(out, k, a, x, y, sz, { kind: 'big', align: 'left' }, stagger(p, 0, 3), q)
  out.push(front((c) => {
    const pp = stagger(p, 1, 3)
    if (pp <= 0 || q >= 1) return
    c.save(); c.globalAlpha *= 1 - q
    const n = Math.floor((z.w * 0.9 * E.out(pp)) / (k.S * 0.012))
    for (let i = 0; i < n; i++) { c.fillStyle = k.pen.ink; c.beginPath(); c.arc(x + i * k.S * 0.012, y + sz * 0.72, k.S * 0.0018, 0, Math.PI * 2); c.fill() }
    c.restore()
  }))
  put(out, k, w[1] ?? '', x, y + sz * 1.25, sz * 0.4, { kind: 'plain', align: 'left', acc: true }, stagger(p, 1.6, 3), q)
  return out
}
const masthead: KwDraw = (k, w, p, q) => {
  // 刊头：一个词字距拉得很开、横贯头顶，两头各一道粗短线；下面一行小字（期数 / 栏目）
  const z = zonesOf(k).top
  const out: Placed2[] = []
  const a = w[0] ?? ''
  const n = Math.max(1, Array.from(a).length)
  const sz = Math.min(z.h * 0.5, (k.W * 0.62) / (n * 1.9))
  const y = topY(k, z.y0 + sz * 0.6, k.head.top + sz * 0.05)
  put(out, k, a, k.W / 2, y, sz, { kind: 'big', align: 'center', spacing: 0.9 }, stagger(p, 0, 2), q, true)
  const half = (n * sz * 1.9) / 2 + sz * 0.4
  rule(out, k, k.W / 2 - half - sz * 1.6, k.W / 2 - half, y, stagger(p, 0.6, 2), q, { w: 5, back: true, color: k.pen.accent })
  rule(out, k, k.W / 2 + half, k.W / 2 + half + sz * 1.6, y, stagger(p, 0.6, 2), q, { w: 5, back: true, color: k.pen.accent })
  put(out, k, w[1] ?? '', k.W / 2, y + sz * 0.95, sz * 0.24, { kind: 'tag', align: 'center' }, stagger(p, 1.2, 2), q, true)
  return out
}
export const KW9: KwSpec2[] = [
  K('k01', '头顶 · 通栏标题', 'behind', headline), K('k02', '头侧 · 首字下沉', 'side', dropCap), K('k03', '头侧 · 大引号引语', 'side', pull),
  K('k04', '头侧 · 期号', 'side', issue), K('k05', '头侧 · 标题 + 导语', 'side', deck), K('k06', '头顶 · 刊头', 'behind', masthead)
]

// ── 并列词 / 文字流程图 ──────────────────────────────────────────────
const toc: KwDraw = (k, items, p, q) => {
  // 目录：每行「条目 …… 页码」，页码是细衬线数字
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const L0 = items.slice(0, 5)
  const sz = Math.min(z.h / (L0.length * 1.7), sizeFor(L0.reduce((a, b) => (Array.from(a).length >= Array.from(b).length ? a : b), ''), z.w * 0.6, k.S * 0.055))
  const y0 = z.cy - ((L0.length - 1) * sz * 1.6) / 2
  L0.forEach((s, i) => {
    const y = y0 + i * sz * 1.6
    const pp = stagger(p, i, L0.length)
    put(out, k, s, z.x0, y, sz, { kind: 'big', align: 'left', acc: i === 0 }, pp, q)
    out.push(front((c) => {
      if (pp <= 0 || q >= 1) return
      c.save(); c.globalAlpha *= (1 - q) * E.out(pp)
      const xs = z.x0 + sz * (Array.from(s).length + 0.6)
      const xe = z.x1 - sz * 1.4
      for (let x = xs; x < xe; x += k.S * 0.012) { c.fillStyle = k.pen.sub; c.beginPath(); c.arc(x, y + sz * 0.25, k.S * 0.0016, 0, Math.PI * 2); c.fill() }
      c.restore()
    }))
    put(out, k, String(i + 1).padStart(2, '0'), z.x1, y, sz * 0.9, { kind: 'big', align: 'right', family: SERIF_NUM }, pp, q)
  })
  return out
}
const columns: KwDraw = (k, items, p, q) => {
  // 分栏：头顶一排窄栏（绕开头：左边几栏、右边几栏），栏和栏之间一道细竖线，每栏上面一个罗马数字
  const z = zonesOf(k).top
  const out: Placed2[] = []
  const L0 = items.slice(0, 4)
  const n = L0.length
  const ROM = ['I', 'II', 'III', 'IV']
  let sz = Math.min(k.S * 0.07, z.h * 0.34)
  let xs: number[] | null = null
  for (let tries = 0; tries < 8 && !xs; tries++) { xs = rowAround(k, L0.map((s) => estW(s, sz) + sz * 1.2), 0); if (!xs) sz *= 0.85 }
  const y = topY(k, z.y0 + sz * 1.2, k.head.top + sz * 0.4)
  L0.forEach((s, i) => {
    const x = xs ? xs[i]! : k.W * ((i + 0.5) / n)
    const pp = stagger(p, i, n)
    put(out, k, ROM[i]!, x, y - sz * 0.95, sz * 0.45, { kind: 'plain', align: 'center', family: SERIF_NUM, acc: true }, pp, q, true)
    put(out, k, s, x, y, sz, { kind: 'big', align: 'center' }, pp, q, true)
    const wcol = estW(s, sz) + sz * 1.2
    if (i < n - 1 && xs && xs[i + 1]! - x < wcol * 1.5) out.push(behind((c) => { if (pp <= 0 || q >= 1) return; c.save(); c.globalAlpha *= 1 - q; const xl = x + wcol / 2; k.pen.line(c, [[xl, y - sz * 1.2], [xl, lerp(y - sz * 1.2, y + sz * 0.6, E.out(pp))]], k.u, { w: 1 }); c.restore() }))
  })
  return out
}
const roman: KwDraw = (k, items, p, q) => {
  // 罗马编号：「I.」「II.」细衬线报红 + 条目粗宋，一行一条，左对齐
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const L0 = items.slice(0, 5)
  const ROM = ['I.', 'II.', 'III.', 'IV.', 'V.']
  const sz = Math.min(z.h / (L0.length * 1.6), ...L0.map((s) => sizeFor(s, z.w * 0.72, k.S * 0.06)))
  const y0 = z.cy - ((L0.length - 1) * sz * 1.5) / 2
  L0.forEach((s, i) => {
    const y = y0 + i * sz * 1.5
    const pp = stagger(p, i, L0.length)
    put(out, k, ROM[i]!, z.x0 + sz * 1.6, y, sz * 0.9, { kind: 'plain', align: 'right', family: SERIF_NUM, acc: true }, pp, q)
    put(out, k, s, z.x0 + sz * 2, y, sz, { kind: 'big', align: 'left' }, pp, q)
  })
  return out
}
const seePage: KwDraw = (k, items, p, q) => {
  // 见下页（文字流程图）：头顶一行「甲 ⟶ 乙 ⟶ 丙」，每个词下面一个小页码「p.1」，像报纸里的转版提示；整排绕开头（左边几项、右边几项）
  const z = zonesOf(k).top
  const out: Placed2[] = []
  const L0 = items.slice(0, 4)
  const n = L0.length
  const parts: Array<{ s: string; word: boolean; i: number }> = []
  L0.forEach((s, i) => { if (i) parts.push({ s: '⟶', word: false, i: i - 0.5 }); parts.push({ s, word: true, i }) })
  let sz = Math.min(k.S * 0.075, z.h * 0.4)
  let xs: number[] | null = null
  for (let tries = 0; tries < 8 && !xs; tries++) { xs = rowAround(k, parts.map((x) => estW(x.s, x.word ? sz : sz * 0.8) + sz * 0.3), sz * 0.25); if (!xs) sz *= 0.85 }
  const y = topY(k, z.y0 + sz * 0.7, k.head.top + sz * 0.2)
  parts.forEach((x, j) => {
    const cx = xs ? xs[j]! : k.W * ((j + 0.5) / parts.length)
    const pp = stagger(p, x.i, n)
    if (x.word) { put(out, k, x.s, cx, y, sz, { kind: 'big', align: 'center', acc: x.i === n - 1 }, pp, q, true); put(out, k, `p.${x.i + 1}`, cx, y + sz * 0.95, sz * 0.32, { kind: 'plain', align: 'center', family: SERIF_NUM }, pp, q, true) }
    else put(out, k, x.s, cx, y, sz * 0.8, { kind: 'plain', align: 'center', acc: true }, pp, q, true)
  })
  return out
}
const brace: KwDraw = (k, items, p, q) => {
  // 大括号（文字流程图）：第一项在左，一个很大的细衬线「{」，后面几项叠在右边（问谁？{ 家人 ✕ / 朋友 ✓）
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const a = items[0] ?? ''
  const rest = items.slice(1, 4)
  const sz = Math.min(k.S * 0.06, z.w / (Array.from(a).length + Math.max(1, ...rest.map((s) => Array.from(s).length)) + 2.6))
  const x = z.x0 + sz * 0.2
  const wa = Array.from(a).length * sz
  put(out, k, a, x, z.cy, sz * 1.1, { kind: 'big', align: 'left' }, stagger(p, 0, 3), q)
  const bh = Math.max(2, rest.length) * sz * 1.35
  put(out, k, '{', x + wa + sz * 0.9, z.cy, bh * 0.95, { kind: 'plain', align: 'center', family: SERIF_NUM, acc: true, weight: 400 }, stagger(p, 0.8, 3), q)
  rest.forEach((s, i) => put(out, k, s, x + wa + sz * 1.5, z.cy + (i - (rest.length - 1) / 2) * sz * 1.35, sz, { kind: 'big', align: 'left', acc: i === rest.length - 1 }, stagger(p, 1.4 + i * 0.4, 3), q))
  return out
}
const versus: KwDraw = (k, items, p, q) => {
  // 对照：头两边各一个粗宋大词，中间一道竖线和一个小小的「对」
  const zs = zonesOf(k)
  const out: Placed2[] = []
  const a = items[0] ?? ''
  const b = items[1] ?? ''
  const sz = Math.min(sizeFor(a, zs.left.w * 0.9, k.S * 0.085), sizeFor(b, zs.right.w * 0.9, k.S * 0.085))
  if (tall(k)) {
    // 竖屏：两个词并排放胸前，中间一个小小的「对」
    const z = zs.right
    const s2 = Math.min(sizeFor(a, z.w * 0.4, k.S * 0.085), sizeFor(b, z.w * 0.4, k.S * 0.085), z.h * 0.6)
    put(out, k, a, z.cx - s2 * 0.7, z.cy, s2, { kind: 'big', align: 'right' }, stagger(p, 0, 3), q)
    put(out, k, b, z.cx + s2 * 0.7, z.cy, s2, { kind: 'big', align: 'left', acc: true }, stagger(p, 1, 3), q)
    put(out, k, '对', z.cx, z.cy, s2 * 0.36, { kind: 'plain', align: 'center', acc: true }, stagger(p, 1.6, 3), q)
    return out
  }
  const y = zs.left.cy - k.head.h * 0.1
  put(out, k, a, zs.left.x1, y, sz, { kind: 'big', align: 'right' }, stagger(p, 0, 3), q)
  put(out, k, b, zs.right.x0, y, sz, { kind: 'big', align: 'left', acc: true }, stagger(p, 1, 3), q)
  put(out, k, '对', k.W / 2, Math.max(k.S * 0.06, k.head.top - k.S * 0.03), sz * 0.36, { kind: 'plain', align: 'center', acc: true }, stagger(p, 1.6, 3), q)
  return out
}
export const LIST9: ListSpec2[] = tallRows({ l01: { sep: '·' }, l03: { mark: ['I', 'II', 'III', 'IV', 'V'] } }, [
  L('l01', '目录 · 点线页码', 'side', toc), L('l02', '头顶分栏', 'behind', columns), L('l03', '罗马编号', 'side', roman),
  L('l04', '流程 · 见下页（头顶）', 'behind', seePage), L('l05', '流程 · 大括号', 'flow', brace), L('l06', '两侧对照', 'side', versus)
])

// ── 字幕 ─────────────────────────────────────────────────────────────
const S = (id: string, name: string, kind: ChestSpec['kind'], draw: SubDraw): ChestSpec => ({ id, name, kind, draw })
const subIn = (st: number): number => E.out(c01(st / 0.3))
const subRule: SubDraw = (c, o) => {
  // 宋体整句居中，两头各一道短细线；重点词报红
  const sp = subParts(o.text)
  const opt: ChipOpt = { kind: 'plain', align: 'center', weight: 600 }
  const sz = subSize(c, o, sp.plain, o.W * 0.72, opt)
  const w = measure(c, o, o.text, sz, opt)
  const a = subIn(o.st)
  c.save(); c.globalAlpha *= a
  o.pen.chip(c, o.text, o.x, o.y + (1 - a) * sz * 0.2, sz, opt)
  const L0 = sz * 1.6 * a
  o.pen.line(c, [[o.x - w / 2 - sz * 0.5 - L0, o.y], [o.x - w / 2 - sz * 0.5, o.y]], o.S / 1080, { w: 1 })
  o.pen.line(c, [[o.x + w / 2 + sz * 0.5, o.y], [o.x + w / 2 + sz * 0.5 + L0, o.y]], o.S / 1080, { w: 1 })
  c.restore()
}
const subCaps: SubDraw = (c, o) => {
  // 重点词拉开字距、报红小字放在上面一行；整句在下面
  const sp = subParts(o.text)
  const opt: ChipOpt = { kind: 'plain', align: 'center', weight: 600 }
  const sz = subSize(c, o, sp.plain, o.W * 0.78, opt)
  const a = subIn(o.st)
  c.save(); c.globalAlpha *= a
  if (sp.key) o.pen.chip(c, sp.key, o.x, o.y - sz * 1.05, sz * 0.62, { kind: 'tag', align: 'center', acc: true, spacing: 0.5 })
  o.pen.chip(c, sp.plain, o.x, o.y + (1 - a) * sz * 0.2, sz, opt)
  c.restore()
}
const subQuote: SubDraw = (c, o) => {
  // 整句套一对报红的「」
  const sp = subParts(o.text)
  const opt: ChipOpt = { kind: 'plain', align: 'center', weight: 600 }
  const sz = subSize(c, o, sp.plain + '「」', o.W * 0.8, opt)
  const w = measure(c, o, o.text, sz, opt)
  const a = subIn(o.st)
  c.save(); c.globalAlpha *= a
  o.pen.chip(c, o.text, o.x, o.y, sz, opt)
  o.pen.chip(c, '「', o.x - w / 2 - sz * 0.55 - (1 - a) * sz, o.y, sz, { kind: 'plain', align: 'center', acc: true })
  o.pen.chip(c, '」', o.x + w / 2 + sz * 0.55 + (1 - a) * sz, o.y, sz, { kind: 'plain', align: 'center', acc: true })
  c.restore()
}
const subDeck: SubDraw = (c, o) => {
  // 导语式：整句靠左排在胸前那一块，前面一个报红的小方块，从左往右揭开
  const sp = subParts(o.text)
  const opt: ChipOpt = { kind: 'plain', align: 'left', weight: 600 }
  const sz = subSize(c, o, sp.plain, o.W * 0.7, opt)
  const w = measure(c, o, o.text, sz, opt)
  const x0 = clamp(o.x - w / 2, o.S * 0.06, o.W - o.S * 0.06 - w)
  c.save()
  c.fillStyle = o.pen.accent
  c.fillRect(x0 - sz * 0.75, o.y - sz * 0.22, sz * 0.36, sz * 0.36)
  ink(c, c01(o.st / 0.45), 0, x0, o.y, w, sz, () => void o.pen.chip(c, o.text, x0, o.y, sz, opt))
  c.restore()
}
export const SUB9: ChestSpec[] = [S('s01', '宋体整句 · 两头细线', 'plain', subRule), S('s02', '重点词拉开字距在上', 'keyBigSmallAbove', subCaps), S('s03', '报红书名号', 'plain', subQuote), S('s04', '导语式靠左揭开', 'plain', subDeck)]

// ── MG（浅色报纸版面） ───────────────────────────────────────────────
export const MG9_KINDS = ['eFront', 'eChart', 'eQuote', 'eIndex', 'eProfile', 'eSplit', 'ePlate', 'eStamp'] as const
export type Mg9Kind = (typeof MG9_KINDS)[number]
const SET9: ReadonlySet<string> = new Set(MG9_KINDS)
export const isMg9 = (s: string): s is Mg9Kind => SET9.has(s)
export const MG9_DEFAULTS: Record<Mg9Kind, DemoData> = {
  eFront: { a: '产品就是一切', b: '品牌日报', note: '头版' },
  eChart: { title: '谁的意见算数（示意）', items: ['你自己', '家里人', '真朋友', '买家'], nums: [10, 15, 60, 90] },
  eQuote: { a: '你得卖给那个真正想穿它的人', b: '三年做品牌的经验' },
  eIndex: { title: '本期目录', items: ['选一个细分', '卖给对的人', '问真朋友', '回到画板'] },
  eProfile: { a: '目标客户', b: '想穿你衣服的人', items: ['在这个细分里', '愿意掏钱', '会推荐给朋友'] },
  eSplit: { items: ['你的意见', '朋友的真话'], a: '不算数', b: '才算数' },
  ePlate: { a: 'PLATE 01', b: '拿张纸，把设计画出来' },
  eStamp: { items: ['初稿', '二稿', '三稿'], a: '退回', b: '通过' }
}
export function drawMg9(c: Ctx, kind: Mg9Kind, b0: Box, d0: DemoData, p: number, t: number, pen: Pen, g: Geo): void {
  const def = MG9_DEFAULTS[kind]
  const { K: KK, d } = startDemo(c, b0, d0, def, p, t, pen, g)
  const still = p >= 1
  const lines = (x: number, y: number, w: number, n: number, i0: number, gapY = 3.4): void => { for (let i = 0; i < n; i++) ln(KK, [[x, y + i * gapY], [x + w * (i === n - 1 ? 0.6 : 1), y + i * gapY]], { r: E.out(seq(KK, i0 + i * 0.12, 4)), color: pen.soft }) }
  c.save()
  switch (kind) {
    case 'eFront': {
      // 头版：报头 + 双线、通栏大标题、三栏字行、一张配图框（对角线）
      labIn(KK, seq(KK, 0, 4), d.b ?? '', 50, 5, 3.6, { kind: 'tag', acc: true }, 'fade')
      ln(KK, [[6, 9], [94, 9]], { r: E.out(seq(KK, 0.3, 4)), w: 2 }); ln(KK, [[6, 10.4], [94, 10.4]], { r: E.out(seq(KK, 0.4, 4)) })
      labIn(KK, seq(KK, 0.8, 4), d.a ?? '', 50, 19, 7.4, { kind: 'big' }, 'wipe')
      ln(KK, rect(6, 27, 34, 26), { r: E.out(seq(KK, 1.6, 4)), color: pen.sub }); ln(KK, [[6, 27], [40, 53]], { r: E.out(seq(KK, 1.8, 4)), color: pen.soft }); ln(KK, [[40, 27], [6, 53]], { r: E.out(seq(KK, 1.8, 4)), color: pen.soft })
      lines(45, 28, 22, 8, 1.6); lines(71, 28, 22, 8, 2)
      if (d.note) labIn(KK, seq(KK, 2.6, 4), d.note, 23, 57, 2.6, {}, 'fade')
      break
    }
    case 'eChart': {
      // 报纸柱状图：竖条是斜线填的（印刷网纹），最后一根报红
      const L0 = its(d, def, 5)
      const N = (d.nums && d.nums.length ? d.nums : def.nums) ?? []
      const mx = Math.max(1, ...N)
      ln(KK, [[10, 52], [92, 52]], { r: E.out(c01(p * 2)) })
      L0.forEach((s, i) => {
        const x = 16 + i * (74 / L0.length)
        const bw = 74 / L0.length * 0.5
        const hgt = (40 * (N[i] ?? 0)) / mx * E.out(seq(KK, i, L0.length + 1))
        const hi = i === L0.length - 1
        ln(KK, rect(x, 52 - hgt, bw, hgt), { color: hi ? pen.accent : pen.ink })
        // 印刷网纹：柱子里一道道斜线（不出柱顶）
        for (let yy = 52 - 0.6; yy - 1.6 > 52 - hgt; yy -= 2.2) ln(KK, [[x, yy], [x + bw, yy - 1.6]], { color: hi ? pen.accent : pen.soft })
        labIn(KK, seq(KK, i, L0.length + 1), s, x + bw / 2, 56.5, 2.8, { acc: hi }, 'fade')
      })
      break
    }
    case 'eQuote': {
      // 整页引语：左上一个巨大的引号，引语粗宋两行，右下出处
      labIn(KK, seq(KK, 0, 3), '“', 12, 14, 18, { kind: 'big', acc: true, family: SERIF_NUM }, 'fade')
      labIn(KK, seq(KK, 0.6, 3), d.a ?? '', 52, 30, 5.2, { kind: 'big' }, 'wipe')
      ln(KK, [[60, 44], [lerp(60, 90, E.out(seq(KK, 1.8, 3))), 44]], {})
      labIn(KK, seq(KK, 2, 3), d.b ? `—— ${d.b}` : '', 75, 49, 2.8, {}, 'fade')
      break
    }
    case 'eIndex': {
      // 目录页：大标题 + 每行条目、点线、页码（细衬线），轮到的那一行报红
      const L0 = its(d, def, 6)
      const hi = still ? Math.floor(t * 0.6) % L0.length : -1
      L0.forEach((s, i) => {
        const y = 12 + i * 8.5
        const pp = seq(KK, i, L0.length + 1)
        labIn(KK, pp, s, 10, y, 3.6, { kind: 'big', align: 'left', acc: i === hi }, 'left')
        for (let x = 42; x < lerp(42, 82, E.out(pp)); x += 1.6) dot(KK, x, y + 1, 0.25, pen.sub)
        labIn(KK, pp, String(i + 1).padStart(2, '0'), 90, y, 3.6, { family: SERIF_NUM, acc: i === hi }, 'fade')
      })
      break
    }
    case 'eProfile': {
      // 人物稿：左边椭圆像框里一个人，右边名字、身份、三行要点
      ln(KK, arc(24, 30, 14, 18), { r: E.out(c01(p * 1.6)) })
      c.save(); c.globalAlpha *= E.out(seq(KK, 0.5, 4)); personIcon(KK, 24, 38, 18); c.restore()
      labIn(KK, seq(KK, 1, 4), d.a ?? '', 46, 14, 5.4, { kind: 'big', align: 'left' }, 'wipe')
      labIn(KK, seq(KK, 1.4, 4), d.b ?? '', 46, 22, 3, { align: 'left', acc: true }, 'fade')
      its(d, def, 4).forEach((s, i) => { labIn(KK, seq(KK, 2 + i * 0.4, 4), `· ${s}`, 46, 32 + i * 6, 3, { align: 'left' }, 'left') })
      break
    }
    case 'eSplit': {
      // 两栏对照：中间一道竖线和「对」，左栏灰、右栏报红，下面各一行结论
      const L0 = its(d, def, 2)
      ln(KK, [[50, 8], [50, lerp(8, 56, E.out(c01(p * 1.6)))]], {})
      labIn(KK, seq(KK, 0.4, 3), '对', 50, 4, 2.8, { acc: true }, 'fade')
      labIn(KK, seq(KK, 0.8, 3), L0[0] ?? '', 26, 24, 5, { kind: 'big', alpha: 0.6 }, 'wipe')
      labIn(KK, seq(KK, 1.2, 3), L0[1] ?? '', 74, 24, 5, { kind: 'big', acc: true }, 'wipe')
      lines(10, 34, 32, 3, 1.4, 4); lines(58, 34, 32, 3, 1.6, 4)
      labIn(KK, seq(KK, 2.2, 3), d.a ?? '', 26, 52, 3.4, { alpha: 0.7 }, 'fade')
      labIn(KK, seq(KK, 2.4, 3), d.b ?? '', 74, 52, 3.4, { acc: true }, 'fade')
      break
    }
    case 'ePlate': {
      // 时装图版：一件 T 恤的线稿 + 尺寸标注线，左上「PLATE 01」，下面一行图注
      const tee: V[] = [[38, 14], [26, 18], [20, 28], [27, 31], [30, 25], [30, 52], [62, 52], [62, 25], [65, 31], [72, 28], [66, 18], [54, 14], [46, 19], [38, 14]]
      ln(KK, tee, { r: still ? 1 : E.inOut(seq(KK, 0.4, 3)) })
      ln(KK, [[30, 56], [62, 56]], { r: E.out(seq(KK, 1.6, 3)), color: pen.accent }); ln(KK, [[30, 54.5], [30, 57.5]], { r: seq(KK, 1.6, 3), color: pen.accent }); ln(KK, [[62, 54.5], [62, 57.5]], { r: seq(KK, 1.6, 3), color: pen.accent })
      ln(KK, [[78, 14], [78, 52]], { r: E.out(seq(KK, 1.8, 3)), color: pen.accent })
      labIn(KK, seq(KK, 0, 3), d.a ?? '', 12, 6, 3, { kind: 'tag', align: 'left', family: SERIF_NUM, acc: true }, 'fade')
      labIn(KK, seq(KK, 2.2, 3), d.b ?? '', 46, 61, 2.8, {}, 'fade')
      break
    }
    case 'eStamp': {
      // 审稿章：一叠稿子一张张摆出来，前几张盖「退回」，最后一张盖报红「通过」
      const L0 = its(d, def, 4)
      L0.forEach((s, i) => {
        const x = 14 + i * (72 / L0.length)
        const pp = seq(KK, i, L0.length + 1.4)
        ln(KK, rect(x, 14, 18, 26), { r: E.out(pp), color: pen.sub })
        for (let j = 0; j < 4; j++) ln(KK, [[x + 3, 20 + j * 4], [x + 15, 20 + j * 4]], { r: E.out(c01(pp * 1.4 - 0.3)), color: pen.soft })
        labIn(KK, pp, s, x + 9, 45, 3, {}, 'fade')
        const sp = c01(pp * 1.6 - 0.8)
        if (sp > 0) {
          const last = i === L0.length - 1
          const sz = lerp(1.6, 1, E.out(sp))
          c.save(); c.globalAlpha *= sp
          const [px, py] = [KK.a.x + (x + 9) * KK.k, KK.a.y + 27 * KK.k]
          c.translate(px, py); c.rotate(-0.25); c.scale(sz, sz); c.translate(-px, -py)
          ln(KK, rect(x + 2, 23, 14, 8), { color: last ? pen.accent : pen.sub })
          labIn(KK, 1, last ? d.b ?? '' : d.a ?? '', x + 9, 27, 3, { kind: 'big', acc: last, alpha: last ? 1 : 0.6 }, 'fade')
          c.restore()
        }
      })
      break
    }
  }
  c.restore()
}
