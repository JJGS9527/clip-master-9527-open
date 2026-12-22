/**
 * 叙事排版 风格14「片头字卡」：主画面上的字像电影的片头、字幕条和场记。细宋大字 + 细黑小字，香槟金一种强调色；
 * 字进场时字距从很开慢慢收拢、同时淡入（像片名浮现），出场字距再拉开一点淡掉；版面元素是电影自己的：片名、人名字幕条、章节卡、时间码、场记、宽银幕细线、
 * 演职员表、镜头序列、分镜编号、剪辑点、倒计时、结局分支。MG 页是胶片片头 / 宽银幕（字卡、倒数片头、分镜、场记板、剪辑时间线、滚动字幕、追光、胶片条）。
 * 规则同风格8：跟踪点锁在正中、主画面上只有字、只在全屏 MG / 素材进出时硬切。
 */
import { c01, E, lerp, type Box, type ChipOpt, type Ctx, type DemoData, type Geo, type Pen } from './pushKit'
import { arc, dot, its, lab, labIn, ln, personIcon, rect, seq, startDemo } from './premiumMg'
import { allBehind, charsAround, estW, front, measure, rowAround, sizeFor, stagger, subParts, subSize, tallRows, topY, zonesOf } from './lockKit'
import { fitSize, type ChestSpec, type Ctx2, type KwDraw, type KwSpec2, type ListSpec2, type Placed2, type SubDraw } from './trackKit'

const TITLE = (o: ChipOpt = {}): ChipOpt => ({ kind: 'big', align: 'center', weight: 300, ...o })
const CAP = (o: ChipOpt = {}): ChipOpt => ({ kind: 'tag', align: 'center', weight: 400, ...o })
/** 片名浮现：字距从 sp0 收到 sp1、淡入；出场字距再开一点、淡掉 */
function drift(out: Placed2[], k: Ctx2, s: string, x: number, y: number, size: number, o: ChipOpt, pp: number, q: number, sp1 = 0.12): void {
  if (!s) return
  out.push(front((c) => {
    if (pp <= 0 || q >= 1) return
    const e = E.inOut(c01(pp))
    const sp = lerp(0.9, sp1, e) + E.in(q) * 0.3
    const oo = { ...o, spacing: sp }
    const sz = fitSize(c, k, s, x, y, size, { ...o, spacing: Math.max(sp, sp1) })
    c.save(); c.globalAlpha *= c01(pp * 1.4) * (1 - E.in(q))
    k.pen.chip(c, s, x, y, sz, oo)
    c.restore()
  }))
}
/** 绕开头的一行单字（charsAround 排好的）：每组字从组中心往外散开的地方收拢回来（字距收拢）、淡入；出场再散开一点淡掉 */
function driftChars(out: Placed2[], k: Ctx2, ch: string[], xs: number[], cut: number, y: number, sz: number, o: ChipOpt, pp: number, q: number): void {
  const gl = groupX(xs.slice(0, cut), cut)
  const gr = groupX(xs.slice(cut), xs.length - cut)
  ch.forEach((s, i) => out.push(front((c) => {
    if (pp <= 0 || q >= 1) return
    const e = E.inOut(c01(pp))
    const f = 1 + (1 - e) * 0.9 + E.in(q) * 0.3
    const g = i < cut ? gl : gr
    c.save(); c.globalAlpha *= c01(pp * 1.4) * (1 - E.in(q))
    k.pen.chip(c, s, g + (xs[i]! - g) * f, y, sz, o)
    c.restore()
  })))
}
/** 右边那组字（从 cut 开始）的中心；cut 超出范围时取全部的中心 */
function groupX(xs: number[], cut: number): number {
  const g = cut > 0 && cut < xs.length ? xs.slice(cut) : xs
  return g.length ? (g[0]! + g[g.length - 1]!) / 2 : 0
}
function hairline(out: Placed2[], k: Ctx2, x0: number, x1: number, y: number, pp: number, q: number, color?: string): void {
  out.push(front((c) => {
    if (pp <= 0 || q >= 1) return
    c.save(); c.globalAlpha *= (1 - q) * c01(pp * 2)
    const m = (x0 + x1) / 2
    const h = ((x1 - x0) / 2) * E.inOut(pp)
    k.pen.line(c, [[m - h, y], [m + h, y]], k.u, { w: 1, color })
    c.restore()
  }))
}
const K = (id: string, name: string, at: 'behind' | 'side', draw: KwDraw): KwSpec2 => (at === 'behind' ? { id, name, at, kind: 'big', ent: 'stretch', draw: allBehind(draw) } : { id, name, at, kind: 'pairBig', ent: 'stretch', draw })
const L = (id: string, name: string, zone: 'behind' | 'side' | 'flow', draw: KwDraw): ListSpec2 => ({ id, name, kind: 'sCol', ent: 'stretch', zone, draw: zone === 'behind' ? allBehind(draw) : draw })

// ── 关键词 ───────────────────────────────────────────────────────────
const filmTitle: KwDraw = (k, w, p, q) => {
  // 片名：头顶一行细宋大字（人后，字距很开），下面一道细线，再下一行小字（出品 / 副标题）
  const z = zonesOf(k).top
  const out: Placed2[] = []
  const a = w[0] ?? ''
  // 字拆开绕开头（左边几个、右边几个），字距照样从很开收拢；细线从第一个字下面拉到最后一个字，小字在右边那组下面
  const { ch, xs, sz, cut } = charsAround(k, a, Math.min(z.h * 0.45, (k.W * 0.6) / Math.max(1, Array.from(a).length * 1.15)), 0.15)
  const y = topY(k, z.y0 + sz * 0.7, k.head.top + sz * 0.1)
  driftChars(out, k, ch, xs, cut, y, sz, TITLE(), stagger(p, 0, 2), q)
  hairline(out, k, (xs[0] ?? k.W * 0.3) - sz * 0.6, (xs[ch.length - 1] ?? k.W * 0.7) + sz * 0.6, y + sz * 0.72, stagger(p, 0.8, 2), q)
  drift(out, k, w[1] ?? '', groupX(xs, cut), y + sz * 1.05, sz * 0.22, CAP(), stagger(p, 1.2, 2), q, 0.5)
  return out
}
const lowerThird: KwDraw = (k, w, p, q) => {
  // 人名字幕条：头侧偏下，一道竖细线，线右边上行名字（细黑）、下行身份（香槟金小字）
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const a = w[0] ?? ''
  const sz = sizeFor(a, z.w * 0.78, k.S * 0.06, 0.3)
  const x = z.x0 + z.w * 0.08
  const y = z.y0 + z.h * 0.62
  out.push(front((c) => { const pp = stagger(p, 0, 3); if (pp <= 0 || q >= 1) return; c.save(); c.globalAlpha *= 1 - q; k.pen.line(c, [[x, y - sz * 0.7], [x, lerp(y - sz * 0.7, y + sz * 1.3, E.inOut(pp))]], k.u, { w: 2, color: k.pen.accent }); c.restore() }))
  drift(out, k, a, x + sz * 0.5, y, sz, { kind: 'plain', align: 'left', weight: 400 }, stagger(p, 0.6, 3), q, 0.06)
  drift(out, k, w[1] ?? '', x + sz * 0.5, y + sz * 0.95, sz * 0.45, CAP({ align: 'left', acc: true }), stagger(p, 1.4, 3), q, 0.3)
  return out
}
const chapter: KwDraw = (k, w, p, q) => {
  // 章节卡：一行字距很开的小字「第 一 章」（没写就按段数），下面细宋大标题
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const a = w[0] ?? ''
  const NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九']
  const ch = w[1] || `第${NUM[k.seed % 9]}章`
  const sz = sizeFor(a, z.w * 0.86, k.S * 0.085, 0.4)
  drift(out, k, ch, z.cx, z.cy - sz * 0.95, sz * 0.3, CAP({ acc: true }), stagger(p, 0, 2), q, 0.6)
  drift(out, k, a, z.cx, z.cy, sz, TITLE(), stagger(p, 0.6, 2), q, 0.12)
  return out
}
const timecode: KwDraw = (k, w, p, q, t) => {
  // 时间码：头侧上面一行在走的时间码「00:00:12:04」（细黑小字），下面一个细宋词
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const a = w[0] ?? ''
  const sz = sizeFor(a, z.w * 0.86, k.S * 0.08, 0.4)
  out.push(front((c) => {
    const pp = stagger(p, 0, 2)
    if (pp <= 0 || q >= 1) return
    const f = Math.floor(t * 25)
    const tc = `00:00:${String(Math.floor(t) % 60).padStart(2, '0')}:${String(f % 25).padStart(2, '0')}`
    c.save(); c.globalAlpha *= c01(pp * 2) * (1 - q)
    k.pen.chip(c, tc, z.cx, z.cy - sz * 0.95, sz * 0.3, { kind: 'plain', align: 'center', weight: 400, spacing: 0.2, acc: true })
    c.restore()
  }))
  drift(out, k, a, z.cx, z.cy, sz, TITLE(), stagger(p, 0.6, 2), q)
  if (w[1]) drift(out, k, w[1], z.cx, z.cy + sz * 0.9, sz * 0.32, CAP(), stagger(p, 1.2, 2), q, 0.3)
  return out
}
const slate: KwDraw = (k, w, p, q) => {
  // 场记：头侧一行「SCENE 03 · TAKE 1」小字，下面细宋词，再下一道短细线
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const a = w[0] ?? ''
  const sz = sizeFor(a, z.w * 0.86, k.S * 0.08, 0.4)
  drift(out, k, `SCENE ${String((k.seed % 9) + 1).padStart(2, '0')} · TAKE 1`, z.cx, z.cy - sz * 0.95, sz * 0.26, CAP({ acc: true }), stagger(p, 0, 3), q, 0.4)
  drift(out, k, a, z.cx, z.cy, sz, TITLE(), stagger(p, 0.6, 3), q)
  hairline(out, k, z.cx - sz * 1.2, z.cx + sz * 1.2, z.cy + sz * 0.7, stagger(p, 1.4, 3), q, k.pen.accent)
  if (w[1]) drift(out, k, w[1], z.cx, z.cy + sz * 1.05, sz * 0.32, CAP(), stagger(p, 1.8, 3), q, 0.3)
  return out
}
const scope: KwDraw = (k, w, p, q) => {
  // 宽银幕细线：头顶两道横贯整宽的细线（像宽银幕的边），中间一行字距很开的小字（人后）
  const z = zonesOf(k).top
  const out: Placed2[] = []
  const a = w[0] ?? ''
  const { ch, xs, sz, cut } = charsAround(k, a, Math.min(z.h * 0.3, (k.W * 0.5) / Math.max(1, Array.from(a).length * 1.6)), 0.6)
  const y = topY(k, z.y0 + sz * 1.2, k.head.top + sz * 0.1)
  hairline(out, k, 0, k.W, y - sz * 1.1, stagger(p, 0, 2), q)
  hairline(out, k, 0, k.W, y + sz * 1.1, stagger(p, 0.2, 2), q)
  // 字拆开绕开头，每组字距从很开收拢
  driftChars(out, k, ch, xs, cut, y, sz, TITLE({ weight: 500 }), stagger(p, 0.8, 2), q)
  return out
}
export const KW14: KwSpec2[] = [
  K('k01', '头顶 · 片名', 'behind', filmTitle), K('k02', '头侧 · 人名字幕条', 'side', lowerThird), K('k03', '头侧 · 章节卡', 'side', chapter),
  K('k04', '头侧 · 时间码', 'side', timecode), K('k05', '头侧 · 场记', 'side', slate), K('k06', '头顶 · 宽银幕细线', 'behind', scope)
]

// ── 并列词 / 文字流程图 ──────────────────────────────────────────────
const credits: KwDraw = (k, items, p, q) => {
  // 演职员表：每行左边一个字距很开的小标签「PART 01」，右边细宋条目，一行行浮现
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const L0 = items.slice(0, 5)
  const sz = Math.min(z.h / (L0.length * 1.8), ...L0.map((s) => sizeFor(s, z.w * 0.55, k.S * 0.055)))
  const y0 = z.cy - ((L0.length - 1) * sz * 1.7) / 2
  const xm = z.x0 + z.w * 0.4
  L0.forEach((s, i) => {
    const y = y0 + i * sz * 1.7
    const pp = stagger(p, i, L0.length)
    drift(out, k, `PART ${String(i + 1).padStart(2, '0')}`, xm - sz * 0.4, y, sz * 0.32, CAP({ align: 'right', acc: true }), pp, q, 0.3)
    drift(out, k, s, xm + sz * 0.3, y, sz, TITLE({ align: 'left' }), pp, q, 0.08)
  })
  return out
}
const shots: KwDraw = (k, items, p, q) => {
  // 镜头序列（文字流程图）：头顶一排（绕开头），每个词上面一个小「SHOT 1」，词和词之间一道细线
  const z = zonesOf(k).top
  const out: Placed2[] = []
  const L0 = items.slice(0, 4)
  const n = L0.length
  let sz = Math.min(k.S * 0.065, z.h * 0.36)
  let xs: number[] | null = null
  for (let i = 0; i < 8 && !xs; i++) { xs = rowAround(k, L0.map((s) => estW(s, sz) * 1.15 + sz * 0.6), sz * 0.9); if (!xs) sz *= 0.85 }
  const X = xs ?? L0.map((_, i) => k.W * ((i + 0.5) / n))
  const y = topY(k, z.y0 + sz * 1.3, k.head.top + sz * 0.5)
  L0.forEach((s, i) => {
    const pp = stagger(p, i, n)
    drift(out, k, `SHOT ${i + 1}`, X[i]!, y - sz * 0.95, sz * 0.3, CAP({ acc: true }), pp, q, 0.4)
    drift(out, k, s, X[i]!, y, sz, TITLE(), pp, q, 0.1)
    if (i < n - 1) { const xa = X[i]! + (estW(s, sz) * 1.15) / 2 + sz * 0.2; const xb = X[i + 1]! - (estW(L0[i + 1]!, sz) * 1.15) / 2 - sz * 0.2; if (xb > xa) hairline(out, k, xa, xb, y, stagger(p, i + 0.5, n), q, k.pen.accent) }
  })
  return out
}
const frames: KwDraw = (k, items, p, q) => {
  // 分镜编号：每个条目四角有一对细线角标（像取景框），左上角一个小编号
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const L0 = items.slice(0, 4)
  const sz = Math.min(z.h / (L0.length * 2.2), ...L0.map((s) => sizeFor(s, z.w * 0.6, k.S * 0.055)))
  const y0 = z.cy - ((L0.length - 1) * sz * 2.1) / 2
  L0.forEach((s, i) => {
    const y = y0 + i * sz * 2.1
    const pp = stagger(p, i, L0.length)
    const hw0 = estW(s, sz) * 0.6 + sz * 0.6
    out.push(front((c) => {
      if (pp <= 0 || q >= 1) return
      c.save(); c.globalAlpha *= (1 - q) * c01(pp * 2)
      const L1 = sz * 0.4 * E.out(pp)
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { const cx = z.cx + sx * hw0; const cy = y + sy * sz * 0.8; k.pen.line(c, [[cx - sx * L1, cy], [cx, cy], [cx, cy - sy * L1]], k.u, { w: 1.2, color: k.pen.accent }) }
      c.restore()
    }))
    drift(out, k, s, z.cx, y, sz, TITLE(), pp, q, 0.08)
    drift(out, k, String(i + 1).padStart(2, '0'), z.cx - hw0 + sz * 0.3, y - sz * 0.55, sz * 0.26, CAP({ align: 'left' }), pp, q, 0.2)
  })
  return out
}
const cuts: KwDraw = (k, items, p, q) => {
  // 剪辑点（文字流程图）：头侧一道时间线，上面刻度，几个词分在几段上，段和段之间一个「✂」
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const L0 = items.slice(0, 4)
  const n = L0.length
  const segW = (z.w * 0.94) / n
  const sz = Math.min(segW * 0.85 / Math.max(1, ...L0.map((s) => Array.from(s).length)), k.S * 0.05)
  const y = z.cy
  out.push(front((c) => {
    const pp = stagger(p, 0, 2)
    if (pp <= 0 || q >= 1) return
    c.save(); c.globalAlpha *= 1 - q
    const x1 = lerp(z.x0, z.x0 + z.w * 0.94, E.inOut(pp))
    k.pen.line(c, [[z.x0, y], [x1, y]], k.u, { w: 1.2 })
    for (let x = z.x0; x < x1; x += k.S * 0.018) k.pen.line(c, [[x, y], [x, y - k.S * ((Math.round((x - z.x0) / (k.S * 0.018)) % 5) ? 0.008 : 0.016)]], k.u, { w: 1, color: k.pen.sub })
    c.restore()
  }))
  L0.forEach((s, i) => {
    const pp = stagger(p, 0.5 + i * 0.4, 2.5)
    drift(out, k, s, z.x0 + segW * (i + 0.5), y + sz * 1.1, sz, TITLE(), pp, q, 0.06)
    if (i) drift(out, k, '✂', z.x0 + segW * i, y - sz * 0.9, sz * 0.6, CAP({ acc: true }), pp, q, 0)
  })
  return out
}
const countdown: KwDraw = (k, items, p, q) => {
  // 倒计时：头侧一个很大的细数字倒数（3 → 2 → 1），每数一下旁边亮出一个条目
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const L0 = items.slice(0, 4)
  const n = L0.length
  const nsz = Math.min(z.h * 0.45, z.w * 0.35)
  out.push(front((c) => {
    if (p <= 0 || q >= 1) return
    const step = Math.min(n - 1, Math.floor(c01(p) * n))
    c.save(); c.globalAlpha *= 1 - q
    k.pen.chip(c, String(n - step), z.x0 + nsz * 0.45, z.cy, nsz, TITLE({ acc: true }))
    c.restore()
  }))
  const sz = Math.min(nsz * 0.3, ...L0.map((s) => sizeFor(s, z.w - nsz * 1.1, k.S * 0.055)))
  L0.forEach((s, i) => drift(out, k, s, z.x0 + nsz * 1.05, z.cy + (i - (n - 1) / 2) * sz * 1.6, sz, TITLE({ align: 'left' }), c01(p * n - i), q, 0.08))
  return out
}
const endings: KwDraw = (k, items, p, q) => {
  // 结局分支（文字流程图）：上面一行小字问题，下面「结局 A ／ 结局 B」各一行，A 香槟金
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const a = items[0] ?? ''
  const ends = items.slice(1, 3)
  const sz = Math.min(...ends.map((s) => sizeFor(s, z.w * 0.6, k.S * 0.06)), k.S * 0.06)
  drift(out, k, a, z.cx, z.cy - sz * 1.5, sz * 0.5, CAP(), stagger(p, 0, 3), q, 0.3)
  ends.forEach((s, i) => {
    const y = z.cy + i * sz * 1.5
    drift(out, k, `结局 ${'AB'[i]}`, z.x0 + z.w * 0.3, y, sz * 0.36, CAP({ align: 'right', acc: i === 0 }), stagger(p, 1 + i * 0.6, 3), q, 0.3)
    drift(out, k, s, z.x0 + z.w * 0.34, y, sz, TITLE({ align: 'left', acc: i === 0 }), stagger(p, 1.2 + i * 0.6, 3), q, 0.08)
  })
  return out
}
export const LIST14: ListSpec2[] = tallRows({ l01: { sep: '/' }, l03: { mark: ['1', '2', '3', '4', '5'] } }, [
  L('l01', '演职员表', 'side', credits), L('l02', '流程 · 镜头序列（头顶）', 'behind', shots), L('l03', '分镜取景框', 'side', frames),
  L('l04', '流程 · 剪辑点', 'flow', cuts), L('l05', '倒计时', 'side', countdown), L('l06', '流程 · 结局分支', 'flow', endings)
])

// ── 字幕 ─────────────────────────────────────────────────────────────
const S = (id: string, name: string, kind: ChestSpec['kind'], draw: SubDraw): ChestSpec => ({ id, name, kind, draw })
const SUBO: ChipOpt = { kind: 'plain', align: 'center', weight: 400 }
const subTrack: SubDraw = (c, o) => {
  // 字距从开到合，淡入
  const sp = subParts(o.text)
  const e = E.out(c01(o.st / 0.5))
  const sz = subSize(c, o, sp.plain, o.W * 0.74, { ...SUBO, spacing: 0.12 })
  c.save(); c.globalAlpha *= c01(o.st / 0.3)
  o.pen.chip(c, o.text, o.x, o.y, sz, { ...SUBO, spacing: lerp(0.4, 0.12, e) })
  c.restore()
}
const subLines: SubDraw = (c, o) => {
  // 上下各一道细线（从中间往两边拉开），整句在中间
  const sp = subParts(o.text)
  const sz = subSize(c, o, sp.plain, o.W * 0.76, SUBO)
  const w = measure(c, o, sp.plain, sz, SUBO) + sz
  const e = E.inOut(c01(o.st / 0.4))
  c.save()
  for (const dy of [-sz * 0.85, sz * 0.85]) o.pen.line(c, [[o.x - (w / 2) * e, o.y + dy], [o.x + (w / 2) * e, o.y + dy]], o.S / 1080, { w: 1 })
  c.globalAlpha *= c01((o.st - 0.1) / 0.25)
  o.pen.chip(c, o.text, o.x, o.y, sz, SUBO)
  c.restore()
}
const subWords: SubDraw = (c, o) => {
  // 逐词慢慢浮现（按标点和空格分）
  const sp = subParts(o.text)
  const sz = subSize(c, o, sp.plain, o.W * 0.8, SUBO)
  const parts = sp.plain.split(/(?<=[，,。、！？：；\s])/).filter(Boolean)
  const ws = parts.map((s) => measure(c, o, s, sz, SUBO))
  let x = o.x - ws.reduce((a, b) => a + b, 0) / 2
  parts.forEach((s, i) => { c.save(); c.globalAlpha *= c01((o.st - i * 0.18) / 0.35); o.pen.chip(c, s, x, o.y, sz, { ...SUBO, align: 'left', acc: Boolean(sp.key) && s.includes(sp.key) }); c.restore(); x += ws[i]! })
}
const subLabel: SubDraw = (c, o) => {
  // 上面一个字距很开的香槟金小标签（重点词），下面整句
  const sp = subParts(o.text)
  const sz = subSize(c, o, sp.plain, o.W * 0.8, SUBO)
  c.save(); c.globalAlpha *= c01(o.st / 0.3)
  if (sp.key) o.pen.chip(c, `— ${sp.key} —`, o.x, o.y - sz * 1.05, sz * 0.55, { kind: 'tag', align: 'center', acc: true, spacing: 0.5 })
  o.pen.chip(c, sp.plain, o.x, o.y, sz, SUBO)
  c.restore()
}
export const SUB14: ChestSpec[] = [S('s01', '字距收拢浮现', 'plain', subTrack), S('s02', '上下双细线', 'plain', subLines), S('s03', '逐词浮现', 'plain', subWords), S('s04', '香槟金小标签在上', 'keyBigSmallAbove', subLabel)]

// ── MG（胶片片头 / 宽银幕） ──────────────────────────────────────────
export const MG14_KINDS = ['fCard', 'fLeader', 'fBoard', 'fClap', 'fEdit', 'fRoll', 'fSpot', 'fStrip'] as const
export type Mg14Kind = (typeof MG14_KINDS)[number]
const SET14: ReadonlySet<string> = new Set(MG14_KINDS)
export const isMg14 = (s: string): s is Mg14Kind => SET14.has(s)
export const MG14_DEFAULTS: Record<Mg14Kind, DemoData> = {
  fCard: { a: '产品就是一切', b: '第一章' },
  fLeader: { a: '开拍', nums: [3] },
  fBoard: { items: ['选品类', '找买家', '问朋友'], a: '分镜' },
  fClap: { a: '第一版', b: 'TAKE 1' },
  fEdit: { items: ['画设计', '问朋友', '改'], a: '剪辑时间线' },
  fRoll: { items: ['运动服', '街头服', '宗教服饰', '想穿的人', '真朋友'], a: '演职员表' },
  fSpot: { a: '主角', note: '想穿你衣服的人' },
  fStrip: { items: ['草图', '打样', '上架'] }
}
export function drawMg14(c: Ctx, kind: Mg14Kind, b0: Box, d0: DemoData, p: number, t: number, pen: Pen, g: Geo): void {
  const def = MG14_DEFAULTS[kind]
  const { K: KK, d } = startDemo(c, b0, d0, def, p, t, pen, g)
  const still = p >= 1
  const T = (s: string, x: number, y: number, size: number, pp: number, o: ChipOpt = {}): void => labIn(KK, pp, s, x, y, size, { kind: 'big', weight: 300, ...o }, 'fade')
  const C = (s: string, x: number, y: number, size: number, pp: number, o: ChipOpt = {}): void => labIn(KK, pp, s, x, y, size, { kind: 'tag', weight: 400, spacing: 0.4, ...o }, 'fade')
  c.save()
  switch (kind) {
    case 'fCard': {
      C(d.b ?? '', 50, 20, 2.6, seq(KK, 0, 3), { acc: true })
      T(d.a ?? '', 50, 31, 6.4, seq(KK, 0.6, 3), { spacing: 0.25 })
      ln(KK, [[lerp(50, 30, E.inOut(seq(KK, 1.4, 3))), 39], [lerp(50, 70, E.inOut(seq(KK, 1.4, 3))), 39]], { color: pen.accent })
      break
    }
    case 'fLeader': {
      // 倒数片头：十字线 + 两个圆，扫过的扇形，中间大数字 3 → 2 → 1
      const n0 = ((d.nums && d.nums.length ? d.nums : def.nums) ?? [3])[0]!
      const u0 = still ? (t * 1.2) % 1 : c01(p)
      const num = still ? n0 - (Math.floor(t * 1.2) % n0) : n0
      ln(KK, [[50, 6], [50, 56]], { color: pen.sub }); ln(KK, [[14, 31], [86, 31]], { color: pen.sub })
      ln(KK, arc(50, 31, 20, 20)); ln(KK, arc(50, 31, 24, 24), { color: pen.sub })
      const [cx, cy] = [KK.a.x + 50 * KK.k, KK.a.y + 31 * KK.k]
      c.save(); c.globalAlpha *= 0.18; c.fillStyle = pen.accent; c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, 20 * KK.k, -Math.PI / 2, -Math.PI / 2 + u0 * Math.PI * 2); c.closePath(); c.fill(); c.restore()
      lab(KK, String(num), 50, 31, 14, { kind: 'big', weight: 300 })
      C(d.a ?? '', 50, 60, 2.6, seq(KK, 0.5, 2), { acc: true })
      break
    }
    case 'fBoard': {
      // 分镜：三格画框，每格里一个小人 + 一行字，下面编号
      const L0 = its(d, def, 3)
      L0.forEach((s, i) => {
        const x = 8 + i * 29
        const pp = seq(KK, i, L0.length + 1)
        ln(KK, rect(x, 14, 26, 18), { r: E.out(pp) })
        c.save(); c.globalAlpha *= E.out(pp); personIcon(KK, x + 13, 28, 10, i === 1 ? pen.accent : undefined); c.restore()
        T(s, x + 13, 38, 3, pp)
        C(`0${i + 1}`, x + 3, 11, 2, pp, { align: 'left' })
      })
      C(d.a ?? '', 50, 50, 2.6, seq(KK, L0.length, L0.length + 1), { acc: true })
      break
    }
    case 'fClap': {
      // 场记板：上面斜条的板子「啪」地合上，板面上写字
      const close = still ? 1 : E.in(c01(p * 1.8 - 0.4))
      const ang = lerp(-0.45, 0, close)
      ln(KK, rect(24, 22, 52, 30))
      const [px, py] = [KK.a.x + 24 * KK.k, KK.a.y + 22 * KK.k]
      c.save(); c.translate(px, py); c.rotate(ang); c.translate(-px, -py)
      ln(KK, rect(24, 15, 52, 7), { color: pen.accent })
      for (let i = 0; i < 6; i++) ln(KK, [[27 + i * 8, 22], [31 + i * 8, 15]], { color: pen.accent })
      c.restore()
      T(d.a ?? '', 50, 34, 5, seq(KK, 0.6, 2))
      C(d.b ?? '', 50, 45, 2.6, seq(KK, 1, 2), { acc: true })
      break
    }
    case 'fEdit': {
      // 剪辑时间线：两条轨，片段一块块放上去，播放头一直往右走
      const L0 = its(d, def, 4)
      for (let r = 0; r < 2; r++) ln(KK, [[8, 26 + r * 12], [92, 26 + r * 12]], { color: pen.sub })
      L0.forEach((s, i) => { const x = 10 + i * (80 / L0.length); const pp = seq(KK, i, L0.length + 1); ln(KK, rect(x, 21, 80 / L0.length - 2, 10), { r: E.out(pp), color: i === L0.length - 1 ? pen.accent : pen.ink }); T(s, x + 40 / L0.length - 1, 26, 2.6, pp) })
      const ph = still ? 10 + ((t * 12) % 80) : 10 + 80 * c01(p)
      ln(KK, [[ph, 16], [ph, 44]], { color: pen.accent })
      C(d.a ?? '', 50, 54, 2.4, seq(KK, 0, 2))
      break
    }
    case 'fRoll': {
      // 滚动字幕：条目从下往上慢慢滚
      const L0 = its(d, def, 8)
      const off = still ? (t * 4) % (L0.length * 8) : p * 20
      C(d.a ?? '', 50, 6, 2.6, seq(KK, 0, 2), { acc: true })
      L0.forEach((s, i) => { const y = 58 + i * 8 - off; if (y > 12 && y < 60) T(s, 50, y, 3.2, Math.min(c01((y - 12) / 6), c01((60 - y) / 6))) })
      break
    }
    case 'fSpot': {
      // 追光：一排暗着的人影，一道光圈从上照到其中一个人身上
      for (let i = 0; i < 7; i++) { c.save(); c.globalAlpha *= i === 4 ? 1 : 0.3; personIcon(KK, 14 + i * 12, 44, 10, i === 4 ? pen.accent : undefined); c.restore() }
      const e = E.inOut(seq(KK, 0.6, 2.4))
      const [cx, cy] = [KK.a.x + lerp(30, 62, e) * KK.k, KK.a.y + 40 * KK.k]
      const gr = c.createRadialGradient(cx, cy, 0, cx, cy, 10 * KK.k); gr.addColorStop(0, 'rgba(255,240,210,0.35)'); gr.addColorStop(1, 'rgba(255,240,210,0)')
      c.save(); c.fillStyle = gr; c.fillRect(cx - 12 * KK.k, cy - 12 * KK.k, 24 * KK.k, 24 * KK.k); c.restore()
      ln(KK, [[lerp(30, 62, e) - 3, 4], [lerp(30, 62, e) - 9, 46]], { color: pen.soft }); ln(KK, [[lerp(30, 62, e) + 3, 4], [lerp(30, 62, e) + 9, 46]], { color: pen.soft })
      T(d.a ?? '', 62, 14, 4.4, seq(KK, 1.8, 2.4), { acc: true })
      if (d.note) C(d.note, 50, 58, 2.4, seq(KK, 2, 2.4))
      break
    }
    case 'fStrip': {
      // 胶片条：一条带齿孔的胶片从右往左走，每格里一个词
      const L0 = its(d, def, 4)
      const off = still ? (t * 3) % 24 : (1 - E.out(c01(p))) * 30
      ln(KK, [[0, 18], [100, 18]], { color: pen.sub }); ln(KK, [[0, 44], [100, 44]], { color: pen.sub })
      for (let x = -24 + (24 - off); x < 110; x += 6) { dot(KK, x, 21, 0.8, pen.sub); dot(KK, x, 41, 0.8, pen.sub) }
      L0.forEach((s, i) => { const x = 10 + i * 28 - off * 0.2; ln(KK, rect(x, 24, 24, 14), { color: i === L0.length - 1 ? pen.accent : pen.ink }); T(s, x + 12, 31, 3.2, seq(KK, i * 0.4, 2)) })
      break
    }
  }
  c.restore()
}
