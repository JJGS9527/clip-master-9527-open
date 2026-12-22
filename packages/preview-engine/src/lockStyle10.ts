/**
 * 叙事排版 风格10「终端代码」：主画面上的字全写成代码。等宽字（JetBrains Mono，中文落到思源黑体），磷光绿当重点、琥珀色当报错；
 * 字一个个敲出来，后面跟一个方块光标，出场时从后往前删掉；版面元素是代码自己的：命令行、赋值、注释、函数调用、报错、标签、数组、目录树、管道、if / else、循环、diff。
 * MG 页是深色终端（命令和输出、目录树、字符进度条、diff、查询结果、循环高亮、日志、字符点阵）。
 * 规则同风格8：跟踪点锁在正中、主画面上只有字、只在全屏 MG / 素材进出时硬切。
 */
import { c01, clamp, E, type Box, type ChipOpt, type Ctx, type DemoData, type Geo, type Pen } from './pushKit'
import { labIn, lab, ln, rect, seq, startDemo } from './premiumMg'
import { allBehind, behind, front, headSpan, measure, stagger, subParts, subSize, tallRows, zonesOf } from './lockKit'
import { fitSize, type ChestSpec, type Ctx2, type KwDraw, type KwSpec2, type ListSpec2, type Placed2, type SubDraw } from './trackKit'

/** 等宽字：不写死字体，用风格的正文字体（默认 JetBrains Mono；面板「文字字体」换了就跟着换） */
const M = (o: ChipOpt = {}): ChipOpt => ({ kind: 'plain', align: 'left', weight: 600, ...o })
/** 一行代码：几段不同颜色拼起来（[字, 颜色 key]），一起敲出来 */
type Seg = [string, 'ink' | 'acc' | 'sub' | 'err']
function codeLine(out: Placed2[], k: Ctx2, segs: Seg[], x: number, y: number, size: number, pp: number, q: number, t: number, caret: boolean, back = false, align: 'left' | 'center' | 'right' = 'left'): void {
  const full = segs.map((s) => s[0]).join('')
  if (!full) return
  out.push((back ? behind : front)((c) => {
    const sz = fitSize(c, k, full, x, y, size, M({ align }))
    const wAll = measure(c, k, full, sz, M())
    let cx = align === 'left' ? x : align === 'right' ? x - wAll : x - wAll / 2
    const n = Array.from(full).length
    const shown = q > 0 ? Math.ceil(n * (1 - c01(q * 1.2))) : Math.ceil(n * c01(pp))
    let used = 0
    let lastX = cx
    for (const [s, col] of segs) {
      const ch = Array.from(s)
      const take = Math.max(0, Math.min(ch.length, shown - used))
      used += ch.length
      const part = ch.slice(0, take).join('')
      const color = col === 'acc' ? k.pen.accent : col === 'sub' ? k.pen.sub : col === 'err' ? k.pen.accent2 : k.pen.ink
      if (part) { k.pen.chip(c, part, cx, y, sz, M({ color })); lastX = cx + measure(c, k, part, sz, M()) }
      cx += measure(c, k, s, sz, M())
    }
    if (caret && pp > 0 && q < 1 && (pp < 1 || q > 0 || Math.floor(t * 2.2) % 2 === 0)) { c.save(); c.fillStyle = k.pen.accent; c.globalAlpha *= 0.85; c.fillRect(lastX + sz * 0.08, y - sz * 0.5, sz * 0.5, sz * 0.95); c.restore() }
  }))
}
/** 头顶那几种：像终端里的一行，从画面左边 S·6% 起靠左敲，字号按头左边剩下的宽定（头锁在正中，整行绕开头、不藏到头后面） */
function topLine(out: Placed2[], k: Ctx2, segs: Seg[], p: number, q: number, t: number): void {
  const z = zonesOf(k).top
  const x0 = k.S * 0.06
  const avail = headSpan(k)[0] - x0
  const sz = Math.max(k.S * 0.03, Math.min(k.S * 0.075, msize(segs.map((s) => s[0]).join(''), avail, k.S * 0.085)))
  codeLine(out, k, segs, x0, Math.max(z.y0 + sz * 0.7, z.y0 + z.h * 0.3), sz, p, q, t, true, true, 'left')
}
const K = (id: string, name: string, at: 'behind' | 'side', draw: KwDraw): KwSpec2 => (at === 'behind' ? { id, name, at, kind: 'big', ent: 'type', draw: allBehind(draw) } : { id, name, at, kind: 'pairBig', ent: 'type', draw })
const L = (id: string, name: string, zone: 'behind' | 'side' | 'flow', draw: KwDraw): ListSpec2 => ({ id, name, kind: 'sCol', ent: 'type', zone, draw: zone === 'behind' ? allBehind(draw) : draw })
const cw = (s: string): number => Array.from(s).reduce((a, ch) => a + (/[\u0000-\u00ff]/.test(ch) ? 0.62 : 1.05), 0)
/** 等宽字号：一行 s 放进宽 w */
const msize = (s: string, w: number, max: number): number => Math.max(max * 0.3, Math.min(max, w / Math.max(1, cw(s) + 0.6)))

// ── 关键词 ───────────────────────────────────────────────────────────
const prompt: KwDraw = (k, w, p, q, t) => {
  // 命令行：「$ 产品 --就是一切」
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const segs: Seg[] = [['$ ', 'acc'], [w[0] ?? '', 'ink'], ...(w[1] ? [[` --${w[1]}`, 'sub'] as Seg] : [])]
  const sz = msize(segs.map((s) => s[0]).join(''), z.w, k.S * 0.06)
  codeLine(out, k, segs, z.x0, z.cy, sz, p, q, t, true)
  return out
}
const assign: KwDraw = (k, w, p, q, t) => {
  // 赋值：头顶一行「产品 = "就是一切"」
  const out: Placed2[] = []
  const segs: Seg[] = [[w[0] ?? '', 'ink'], [' = ', 'sub'], [`"${w[1] ?? ''}"`, 'acc']]
  topLine(out, k, segs, p, q, t)
  return out
}
const comment: KwDraw = (k, w, p, q, t) => {
  // 注释：「// 你的意见不重要」，第二个词再起一行「//  ↳ …」
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const sz = msize(`// ${w[0] ?? ''}`, z.w, k.S * 0.055)
  codeLine(out, k, [['// ', 'sub'], [w[0] ?? '', 'acc']], z.x0, z.cy - sz * 0.7, sz, stagger(p, 0, 2), q, t, !w[1])
  if (w[1]) codeLine(out, k, [['//  ↳ ', 'sub'], [w[1], 'ink']], z.x0, z.cy + sz * 0.75, sz * 0.8, stagger(p, 1, 2), q, t, true)
  return out
}
const call: KwDraw = (k, w, p, q, t) => {
  // 函数调用：头顶一行「卖给(对的人);」
  const out: Placed2[] = []
  const segs: Seg[] = [[w[0] ?? '', 'acc'], ['(', 'sub'], [w[1] ?? '', 'ink'], [');', 'sub']]
  topLine(out, k, segs, p, q, t)
  return out
}
const error: KwDraw = (k, w, p, q, t) => {
  // 报错：琥珀色「✗ Error: 你的意见」，下一行「  → 不算数」
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const sz = msize(`✗ Error: ${w[0] ?? ''}`, z.w, k.S * 0.055)
  codeLine(out, k, [['✗ Error: ', 'err'], [w[0] ?? '', 'ink']], z.x0, z.cy - sz * 0.7, sz, stagger(p, 0, 2), q, t, false)
  if (w[1]) codeLine(out, k, [['  → ', 'sub'], [w[1], 'acc']], z.x0, z.cy + sz * 0.75, sz, stagger(p, 1, 2), q, t, true)
  return out
}
const tag: KwDraw = (k, w, p, q, t) => {
  // 标签：「<产品>就是一切</产品>」
  const z = zonesOf(k).wide
  const out: Placed2[] = []
  const a = w[0] ?? ''
  const segs: Seg[] = [[`<${a}>`, 'sub'], [w[1] ?? a, 'acc'], [`</${a}>`, 'sub']]
  const sz = msize(segs.map((s) => s[0]).join(''), z.w, k.S * 0.05)
  codeLine(out, k, segs, z.x0, z.cy, sz, p, q, t, true)
  return out
}
export const KW10: KwSpec2[] = [
  K('k01', '头侧 · 命令行', 'side', prompt), K('k02', '头顶 · 赋值', 'behind', assign), K('k03', '头侧 · 注释', 'side', comment),
  K('k04', '头顶 · 函数调用', 'behind', call), K('k05', '头侧 · 报错', 'side', error), K('k06', '头侧 · 标签', 'side', tag)
]

// ── 并列词 / 文字流程图 ──────────────────────────────────────────────
/** 一段多行代码：从上往下一行行敲出来 */
function block(out: Placed2[], k: Ctx2, rows: Seg[][], p: number, q: number, t: number, zoneOf: 'wide' | 'top' = 'wide'): void {
  const zs = zonesOf(k)
  const z = zoneOf === 'top' ? zs.top : zs.wide
  const longest = rows.map((r) => r.map((s) => s[0]).join('')).reduce((a, b) => (cw(a) >= cw(b) ? a : b), '')
  const sz = Math.min(z.h / (rows.length * 1.5), msize(longest, z.w, k.S * 0.05))
  const y0 = z.cy - ((rows.length - 1) * sz * 1.45) / 2
  rows.forEach((r, i) => codeLine(out, k, r, z.x0, y0 + i * sz * 1.45, sz, stagger(p, i, rows.length, 0.22), q, t, i === rows.length - 1))
}
const array: KwDraw = (k, items, p, q, t) => {
  // 数组：头顶一行 ["运动服", "街头服", "宗教服饰"]
  const out: Placed2[] = []
  const segs: Seg[] = [['[', 'sub']]
  items.slice(0, 5).forEach((s, i) => { if (i) segs.push([', ', 'sub']); segs.push([`"${s}"`, i === 0 ? 'acc' : 'ink']) })
  segs.push([']', 'sub'])
  topLine(out, k, segs, p, q, t)
  return out
}
const tree: KwDraw = (k, items, p, q, t) => {
  // 目录树：第一行「./」，下面「├── 运动服」「└── 宗教服饰」
  const out: Placed2[] = []
  const L0 = items.slice(0, 5)
  block(out, k, [[['./', 'acc']], ...L0.map((s, i): Seg[] => [[i === L0.length - 1 ? '└── ' : '├── ', 'sub'], [s, 'ink']])], p, q, t)
  return out
}
const pipe: KwDraw = (k, items, p, q, t) => {
  // 管道（文字流程图）：头顶一行「做 | 问 | 改 > 成品」，最后一项用 > 接（靠左敲在头的左边）
  const out: Placed2[] = []
  const L0 = items.slice(0, 5)
  const segs: Seg[] = []
  L0.forEach((s, i) => { if (i) segs.push([i === L0.length - 1 ? ' > ' : ' | ', 'acc']); segs.push([s, i === L0.length - 1 ? 'acc' : 'ink']) })
  topLine(out, k, segs, p, q, t)
  return out
}
const ifElse: KwDraw = (k, items, p, q, t) => {
  // if / else（文字流程图）：if (他们说好) { 多半能成 } else { 回到画板 }
  const out: Placed2[] = []
  const [a, b, c2] = [items[0] ?? '', items[1] ?? '', items[2] ?? '']
  block(out, k, [[['if ', 'acc'], [`(${a}) {`, 'ink']], [['  ', 'sub'], [b, 'acc']], [['} else {', 'ink']], [['  ', 'sub'], [c2, 'ink']], [['}', 'ink']]], p, q, t)
  return out
}
const loop: KwDraw = (k, items, p, q, t) => {
  // 循环（文字流程图）：while (!想明白) { 做(); 问(); 改(); }
  const out: Placed2[] = []
  const L0 = items.slice(0, 4)
  const cond = L0.length > 3 ? L0[3]! : '想明白'
  block(out, k, [[['while ', 'acc'], [`(!${cond}) {`, 'ink']], ...L0.slice(0, 3).map((s): Seg[] => [['  ', 'sub'], [`${s}();`, 'ink']]), [['}', 'ink']]], p, q, t)
  return out
}
const diff: KwDraw = (k, items, p, q, t) => {
  // diff（文字流程图）：第一项当 @@ 标题，中间几项「- 」划掉（琥珀），最后一项「+ 」（绿）
  const out: Placed2[] = []
  const head = items[0] ?? ''
  const rest = items.slice(1, 5)
  block(out, k, [[['@@ ', 'sub'], [head, 'ink'], [' @@', 'sub']], ...rest.map((s, i): Seg[] => (i === rest.length - 1 ? [['+ ', 'acc'], [s, 'acc']] : [['- ', 'err'], [s, 'err']]))], p, q, t)
  return out
}
export const LIST10: ListSpec2[] = tallRows({ l02: { sep: '│', mark: ['./', './', './', './', './'] } }, [
  L('l01', '头顶 · 数组', 'behind', array), L('l02', '头侧 · 目录树', 'side', tree), L('l03', '流程 · 管道（头顶）', 'behind', pipe),
  L('l04', '流程 · if / else', 'flow', ifElse), L('l05', '流程 · 循环', 'flow', loop), L('l06', '流程 · diff 增删', 'flow', diff)
])

// ── 字幕 ─────────────────────────────────────────────────────────────
const S = (id: string, name: string, kind: ChestSpec['kind'], draw: SubDraw): ChestSpec => ({ id, name, kind, draw })
const CPS = 22
const subType: SubDraw = (c, o) => {
  // 整句一个个敲出来（每秒 22 个字），后面跟方块光标；重点词绿色
  const sp = subParts(o.text)
  const sz = subSize(c, o, sp.plain + '  ', o.W * 0.8, M())
  const n = Array.from(sp.plain).length
  const pp = c01((o.st * CPS) / Math.max(1, n))
  const w = measure(c, o, sp.plain, sz, M())
  const x0 = o.x - w / 2
  const shown = Math.ceil(n * pp)
  const segs: Seg[] = [[sp.before, 'ink'], [sp.key, 'acc'], [sp.after, 'ink']]
  let used = 0
  let cx = x0
  for (const [s, col] of segs) {
    const ch = Array.from(s)
    const part = ch.slice(0, Math.max(0, Math.min(ch.length, shown - used))).join('')
    used += ch.length
    if (part) o.pen.chip(c, part, cx, o.y, sz, M({ color: col === 'acc' ? o.pen.accent : o.pen.ink }))
    cx += part ? measure(c, o, part, sz, M()) : 0
    if (part.length < s.length) break
  }
  if (pp < 1 || Math.floor(o.t * 2.2) % 2 === 0) { c.save(); c.fillStyle = o.pen.accent; c.globalAlpha *= 0.85; c.fillRect(cx + sz * 0.08, o.y - sz * 0.5, sz * 0.5, sz * 0.95); c.restore() }
}
const subPrompt: SubDraw = (c, o) => {
  // 提示符：「> 」绿色 + 整句，左对齐（整块居中）
  const sp = subParts(o.text)
  const sz = subSize(c, o, '> ' + sp.plain, o.W * 0.8, M())
  const w = measure(c, o, '> ' + sp.plain, sz, M())
  const x0 = clamp(o.x - w / 2, o.S * 0.05, o.W - o.S * 0.05 - w)
  const a = c01(o.st / 0.12)
  c.save(); c.globalAlpha *= a
  o.pen.chip(c, '> ', x0, o.y, sz, M({ color: o.pen.accent }))
  o.pen.chip(c, o.text, x0 + measure(c, o, '> ', sz, M()), o.y, sz, M())
  c.restore()
}
const subComment: SubDraw = (c, o) => {
  // 注释式：「// 」灰 + 整句；重点词绿色
  const sp = subParts(o.text)
  const sz = subSize(c, o, '// ' + sp.plain, o.W * 0.8, M())
  const w = measure(c, o, '// ' + sp.plain, sz, M())
  const x0 = o.x - w / 2
  const a = c01(o.st / 0.12)
  c.save(); c.globalAlpha *= a
  o.pen.chip(c, '// ', x0, o.y, sz, M({ color: o.pen.sub }))
  o.pen.chip(c, o.text, x0 + measure(c, o, '// ', sz, M()), o.y, sz, M())
  c.restore()
}
const subLog: SubDraw = (c, o) => {
  // 日志：前面一个小时间戳「[00:12]」，整句一次出来
  const sp = subParts(o.text)
  const ts = `[${String(Math.floor(o.t / 60)).padStart(2, '0')}:${String(Math.floor(o.t % 60)).padStart(2, '0')}] `
  const sz = subSize(c, o, ts + sp.plain, o.W * 0.84, M())
  const w = measure(c, o, ts + sp.plain, sz, M())
  const x0 = o.x - w / 2
  const a = c01(o.st / 0.1)
  c.save(); c.globalAlpha *= a
  o.pen.chip(c, ts, x0, o.y, sz * 0.8, M({ color: o.pen.sub }))
  o.pen.chip(c, o.text, x0 + measure(c, o, ts, sz * 0.8, M()), o.y, sz, M())
  c.restore()
}
export const SUB10: ChestSpec[] = [S('s01', '逐字敲出 + 光标', 'plain', subType), S('s02', '提示符 > 整句', 'plain', subPrompt), S('s03', '注释 // 整句', 'plain', subComment), S('s04', '日志时间戳', 'plain', subLog)]

// ── MG（深色终端） ───────────────────────────────────────────────────
export const MG10_KINDS = ['tShell', 'tTree', 'tBar', 'tDiff', 'tQuery', 'tLoop', 'tLog', 'tMatrix'] as const
export type Mg10Kind = (typeof MG10_KINDS)[number]
const SET10: ReadonlySet<string> = new Set(MG10_KINDS)
export const isMg10 = (s: string): s is Mg10Kind => SET10.has(s)
export const MG10_DEFAULTS: Record<Mg10Kind, DemoData> = {
  tShell: { items: ['$ make 产品', '$ sell --细分', '$ ask 真朋友'], note: '一条条来' },
  tTree: { a: '品类/', items: ['运动服', '街头服', '宗教服饰'] },
  tBar: { title: '谁的意见算数（示意）', items: ['你自己', '家里人', '真朋友'], nums: [10, 20, 90] },
  tDiff: { items: ['你的意见', '家里人', '真朋友', '买家'], note: '只听后两个' },
  tQuery: { a: 'SELECT 人 FROM 人群', b: 'WHERE 想穿 = 是', items: ['路人', '路人', '想穿的人', '路人'], nums: [2] },
  tLoop: { items: ['做出来()', '问真话()', '改()'], a: 'while (!对)' },
  tLog: { items: ['初稿', '二稿', '三稿'], a: 'FAIL', b: 'OK' },
  tMatrix: { a: '找到 1 个', note: '想穿你衣服的人' }
}
export function drawMg10(c: Ctx, kind: Mg10Kind, b0: Box, d0: DemoData, p: number, t: number, pen: Pen, g: Geo): void {
  const def = MG10_DEFAULTS[kind]
  const { K: KK, d } = startDemo(c, b0, d0, def, p, t, pen, g)
  const still = p >= 1
  const mono = (s: string, x: number, y: number, size: number, o: ChipOpt = {}, pp = 1): void => {
    if (pp <= 0) return
    const ch = Array.from(s)
    lab(KK, ch.slice(0, Math.ceil(ch.length * c01(pp))).join(''), x, y, size, { weight: 600, align: 'left', ...o })
  }
  c.save()
  switch (kind) {
    case 'tShell': {
      // 一个终端窗口：命令一条条敲出来，每条下面一行灰色输出「✓ done」
      ln(KK, rect(6, 4, 88, 54), { r: E.out(c01(p * 2)), color: pen.sub })
      for (let i = 0; i < 3; i++) { const [px, py] = [KK.a.x + (10 + i * 3.4) * KK.k, KK.a.y + 7.5 * KK.k]; c.fillStyle = i ? pen.sub : pen.accent2; c.beginPath(); c.arc(px, py, KK.k * 0.9, 0, Math.PI * 2); c.fill() }
      const L0 = (d.items ?? def.items ?? []).slice(0, 4)
      L0.forEach((s, i) => { const pp = seq(KK, i * 1.1, L0.length * 1.1 + 0.4, 0.3); mono(s, 10, 16 + i * 10, 3.2, { color: pen.ink }, pp); mono('✓ done', 12, 20.5 + i * 10, 2.4, { color: pen.accent }, c01(pp * 2 - 1)) })
      if (still && Math.floor(t * 2.2) % 2 === 0) lab(KK, '▌', 12, 16 + L0.length * 10, 3.2, { color: pen.accent })
      break
    }
    case 'tTree': {
      const L0 = (d.items ?? def.items ?? []).slice(0, 6)
      mono(d.a ?? '', 20, 12, 4.2, { color: pen.accent }, seq(KK, 0, 3))
      L0.forEach((s, i) => { const pp = seq(KK, 0.6 + i * 0.5, 3); mono(`${i === L0.length - 1 ? '└──' : '├──'} ${s}`, 22, 22 + i * 8, 3.6, {}, pp); mono(`${(i + 1) * 3}KB`, 76, 22 + i * 8, 2.6, { color: pen.sub }, pp) })
      break
    }
    case 'tBar': {
      // 字符进度条：「你自己  [██░░░░░░░░]  10%」
      const L0 = (d.items ?? def.items ?? []).slice(0, 5)
      const N = (d.nums && d.nums.length ? d.nums : def.nums) ?? []
      L0.forEach((s, i) => {
        const y = 14 + i * 12
        const pp = seq(KK, i, L0.length + 1)
        const v = (N[i] ?? 0) * E.out(pp)
        const full = Math.round(v / 10)
        mono(s, 8, y, 3.4, {}, pp)
        mono('[' + '█'.repeat(full) + '░'.repeat(10 - full) + ']', 34, y, 3.4, { color: i === L0.length - 1 ? pen.accent : pen.sub }, 1)
        mono(`${Math.round(v)}%`, 84, y, 3.4, { color: i === L0.length - 1 ? pen.accent : pen.ink }, pp)
      })
      break
    }
    case 'tDiff': {
      const L0 = (d.items ?? def.items ?? []).slice(0, 6)
      const half = Math.ceil(L0.length / 2)
      L0.forEach((s, i) => {
        const add = i >= half
        const y = 10 + i * 8
        const pp = seq(KK, i * 0.7, L0.length * 0.7 + 1)
        if (pp > 0) { c.save(); c.globalAlpha *= 0.14 * pp; c.fillStyle = add ? pen.accent : pen.accent2; c.fillRect(KK.a.x + 8 * KK.k, KK.a.y + (y - 3) * KK.k, 84 * KK.k, 6 * KK.k); c.restore() }
        mono(`${add ? '+' : '-'} ${s}`, 10, y, 3.6, { color: add ? pen.accent : pen.accent2 }, pp)
      })
      if (d.note) mono(`# ${d.note}`, 10, 10 + L0.length * 8 + 2, 2.8, { color: pen.sub }, seq(KK, L0.length * 0.7, L0.length * 0.7 + 1))
      break
    }
    case 'tQuery': {
      // 查询：两行 SQL 敲出来，下面结果表一行行出，命中的那一行亮
      mono(d.a ?? '', 8, 8, 3.4, { color: pen.accent }, seq(KK, 0, 4))
      mono(d.b ?? '', 8, 14, 3.4, {}, seq(KK, 0.8, 4))
      const L0 = (d.items ?? def.items ?? []).slice(0, 5)
      const hit = ((d.nums && d.nums.length ? d.nums : def.nums) ?? [2])[0]!
      ln(KK, [[8, 20], [92, 20]], { r: E.out(seq(KK, 1.4, 4)), color: pen.sub })
      L0.forEach((s, i) => { const pp = seq(KK, 1.6 + i * 0.3, 4); const on = i === hit; if (on && pp > 0) { c.save(); c.globalAlpha *= 0.16 * pp; c.fillStyle = pen.accent; c.fillRect(KK.a.x + 8 * KK.k, KK.a.y + (24 + i * 7 - 3) * KK.k, 84 * KK.k, 6 * KK.k); c.restore() } mono(`${String(i + 1).padStart(2, '0')} │ ${s}`, 10, 24 + i * 7, 3.2, { color: on ? pen.accent : pen.ink, alpha: on ? 1 : 0.6 }, pp) })
      mono(`(1 row)`, 10, 24 + L0.length * 7 + 1, 2.6, { color: pen.sub }, seq(KK, 3.2, 4))
      break
    }
    case 'tLoop': {
      // 循环：一段代码，高亮条在里面一行行往下走、走到底回到第一行
      const L0 = (d.items ?? def.items ?? []).slice(0, 4)
      mono(`${d.a ?? ''} {`, 12, 12, 4, { color: pen.accent }, seq(KK, 0, 3))
      L0.forEach((s, i) => mono(`    ${s};`, 12, 22 + i * 8, 4, {}, seq(KK, 0.6 + i * 0.4, 3)))
      mono('}', 12, 22 + L0.length * 8, 4, {}, seq(KK, 2, 3))
      const cur = still ? Math.floor(t * 1.4) % L0.length : -1
      if (cur >= 0) { c.save(); c.globalAlpha *= 0.16; c.fillStyle = pen.accent; c.fillRect(KK.a.x + 10 * KK.k, KK.a.y + (22 + cur * 8 - 3.6) * KK.k, 70 * KK.k, 7.2 * KK.k); c.restore(); lab(KK, '◀', 86, 22 + cur * 8, 3, { color: pen.accent }) }
      break
    }
    case 'tLog': {
      // 日志：一行行往上滚，前几行 [FAIL] 琥珀，最后一行 [ OK ] 绿
      const L0 = (d.items ?? def.items ?? []).slice(0, 5)
      L0.forEach((s, i) => {
        const last = i === L0.length - 1
        const pp = seq(KK, i * 0.8, L0.length * 0.8 + 0.6)
        mono(`[${last ? ` ${d.b ?? ''} ` : d.a ?? ''}]`, 10, 14 + i * 9, 3.6, { color: last ? pen.accent : pen.accent2 }, pp)
        mono(`${s}  ${last ? '→ 上架' : '→ 回到画板'}`, 30, 14 + i * 9, 3.6, { alpha: last ? 1 : 0.7 }, pp)
      })
      break
    }
    case 'tMatrix': {
      // 字符点阵：一屏「·」，扫描线一行行扫，最后锁定一个「@」，旁边「> 找到 1 个」
      const cols = 22
      const rows = 9
      const scan = still ? rows : Math.floor(seq(KK, 0, 2) * rows)
      for (let r = 0; r < rows; r++) for (let q2 = 0; q2 < cols; q2++) {
        const hit = r === 5 && q2 === 14
        if (r > scan) continue
        lab(KK, hit ? '@' : '·', 6 + q2 * 3.6, 8 + r * 5.4, 3, { color: hit ? pen.accent : pen.sub, alpha: hit ? 1 : 0.6 })
      }
      const pp = seq(KK, 1.4, 2)
      if (pp > 0) { ln(KK, rect(6 + 14 * 3.6 - 2.4, 8 + 5 * 5.4 - 3, 4.8, 6), { color: pen.accent, r: E.out(pp) }); mono(`> ${d.a ?? ''}`, 66, 56, 3.4, { color: pen.accent }, pp); if (d.note) labIn(KK, c01(pp * 1.4 - 0.4), d.note, 32, 56, 2.8, { alpha: 0.8 }, 'fade') }
      break
    }
  }
  c.restore()
}
