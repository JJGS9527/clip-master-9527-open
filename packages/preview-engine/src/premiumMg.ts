/**
 * 叙事排版「高级感口播」的 MG 演示动画（风格1 起；按 TED-Ed《How containerization shaped the modern world》字幕的内容做，手册「高级口播剪辑风格开发手册」第 2.9 条）。
 * 素净版规则（手册第 3 章）：透明背景、不加底板；元素只用细线和淡色填充；字没有底纹、没有描边（字都交给 pen.chip 画，偏亮画面自动加淡阴影）。
 * 每种演示：p = 搭建进度 0→1（约 1.4 秒），t = 一直在走的秒数（停稳后的小动作）。
 * 设计坐标：宽 100、高 62.5（16:10），整块按比例放进给定的框里居中；有标题时标题在框的左上，演示放在标题下面。
 */
import { c01, E, lerp, plainOf, withEnt, type Box, type ChipOpt, type Ctx, type DemoData, type Geo, type Pen } from './pushKit'

export const PREMIUM_DEMO_KINDS = [
  'cShelf', 'cRoutes', 'cThenNow', 'cParts', 'cAirSea', 'cCounter', 'cSlump', 'cRoute', 'cBreakBulk', 'cWait', 'cLift', 'cDays',
  'cRoRo', 'cStack', 'cCost', 'cVariety', 'cLife', 'cLoan', 'cDoubt', 'cIdealX', 'cWorld', 'cSpec', 'cManifest', 'cQuote'
] as const
export type PremiumDemoKind = (typeof PREMIUM_DEMO_KINDS)[number]
const KINDS: ReadonlySet<string> = new Set(PREMIUM_DEMO_KINDS)
export const isPremiumDemo = (k: string): k is PremiumDemoKind => KINDS.has(k)

/** 没给数据时的默认内容（效果图、单独加效果时用；编排时按字幕写） */
export const PREMIUM_DEMO_DEFAULTS: Record<PremiumDemoKind, DemoData> = {
  cShelf: { title: '货架上的产地', items: ['橙汁·中国', '坚果·印度', '剑鱼·日本', '拉格啤酒·捷克', '奶酪·欧洲'] },
  cRoutes: { title: '从世界各地来', items: ['中国', '印度', '日本', '欧洲', '美国'] },
  cThenNow: { a: '那时', b: '现在', items: ['法国芝士', '波西米亚啤酒', '橙汁', '坚果', '剑鱼', '奶酪', '啤酒', '咖啡'], note: '除非非常有钱' },
  cParts: { a: '加州 · 设计', items: ['中国', '日本', '德国', '韩国', '美国'], note: '零件在哪造？' },
  cAirSea: { title: '怎么运过来', items: ['空运', '海运'], nums: [10, 90], unit: '%' },
  cCounter: { nums: [3], unit: '万亿', note: '零部件和制成品 · 每秒在全球流通' },
  cSlump: { title: '大萧条 · 失业率', items: ['1929', '1930', '1931', '1932', '1933'], nums: [3, 9, 16, 23, 25], unit: '%' },
  cRoute: { a: '费耶特维尔', b: '霍博肯码头', note: '一车棉包' },
  cBreakBulk: { title: '散货装船', note: '一件一件', nums: [1] },
  cWait: { a: '等', note: '等着工人一件件卸货' },
  cLift: { a: '整个拖车吊上船', b: '棉包不用动' },
  cDays: { items: ['装船', '卸船'], nums: [8, 8], note: '省下约两周' },
  cRoRo: { a: '这头开上去', b: '那头开下来' },
  cStack: { title: '铁箱叠起来', nums: [24], unit: '个' },
  cCost: { title: '运货成本（示意）', items: ['散货', '早期集装箱', '今天'], nums: [100, 40, 6] },
  cVariety: { title: '商品种类', items: ['橙汁', '坚果', '剑鱼', '啤酒', '奶酪', '手机', '衣服', '咖啡', '家具', '玩具'] },
  cLife: { items: ['1937·有了想法', '24 岁·卡车司机', '40 岁前·什么也没做', '之后·卡车公司', '1956·理想X号'] },
  cLoan: { items: ['借钱', '铁箱', '船甲板'], note: '花旗银行副总裁' },
  cDoubt: { a: '马尔科姆', items: ['他疯了', '不可能', '没人会用', '太贵了', '想多了', '行不通'] },
  cIdealX: { title: '理想X号', nums: [59], unit: '个箱子', note: '纽瓦克港 · 马诗街154号' },
  cWorld: { a: '世界', b: '选择' },
  cSpec: { title: '标准铁箱', items: ['尺寸统一', '能叠起来', '卡车 / 船都能装'] },
  cManifest: { title: '货单', items: ['货物｜棉包', '起点｜费耶特维尔', '终点｜霍博肯码头', '装船｜约 8 天'] },
  cQuote: { a: '这是集装箱时代的开始', note: '理想X号起航' }
}

export type V = [number, number]
/** minPx：字最小多大（画面短边的 2%，叠在胸前那一小块时字也看得清） */
export type K = { c: Ctx; pen: Pen; a: Box; k: number; p: number; t: number; u: number; minPx: number }
export const TAU = Math.PI * 2
/** 字号整体放大（设计单位里写的字号偏小：小窗叠加时看不清） */
const TS = 1.3

/** 放进框：宽高比 ar（宽 / 高） */
export function fitIn(b: Box, ar: number): Box {
  const w = Math.min(b.w, b.h * ar)
  const h = w / ar
  return { x: b.x + (b.w - w) / 2, y: b.y + (b.h - h) / 2, w, h }
}
export const P = (K: K, x: number, y: number): V => [K.a.x + x * K.k, K.a.y + y * K.k]
/** 一段折线画出 r（0–1）那么长 */
export function partial(pts: V[], r: number): V[] {
  if (r >= 1 || pts.length < 2) return pts
  if (r <= 0) return [pts[0]!, pts[0]!]
  const seg: number[] = []
  let tot = 0
  for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]); seg.push(d); tot += d }
  let left = tot * r
  const out: V[] = [pts[0]!]
  for (let i = 1; i < pts.length; i++) {
    const d = seg[i - 1]!
    if (left >= d) { out.push(pts[i]!); left -= d; continue }
    const u = d > 0 ? left / d : 0
    out.push([lerp(pts[i - 1]![0], pts[i]![0], u), lerp(pts[i - 1]![1], pts[i]![1], u)])
    break
  }
  return out
}
/** 折线上 r 处的点 */
export function along(pts: V[], r: number): V {
  const q = partial(pts, c01(r))
  return q[q.length - 1]!
}
/** 设计坐标的折线 → 画布 */
export function ln(K: K, pts: V[], o: { r?: number; color?: string; w?: number; dash?: boolean; arrow?: boolean } = {}): void {
  const q = pts.map(([x, y]) => P(K, x, y))
  K.pen.line(K.c, o.r === undefined ? q : partial(q, o.r), K.u, { color: o.color, w: o.w, dash: o.dash, arrow: o.arrow })
}
export function arc(cxx: number, cyy: number, rx: number, ry: number, a0 = 0, a1 = TAU, n = 40): V[] {
  const out: V[] = []
  for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; out.push([cxx + Math.cos(a) * rx, cyy + Math.sin(a) * ry]) }
  return out
}
export const rect = (x: number, y: number, w: number, h: number): V[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]]
/** 字（设计单位的字号） */
export function lab(K: K, s: string, x: number, y: number, size: number, o: ChipOpt = {}): Box {
  const [px, py] = P(K, x, y)
  return K.pen.chip(K.c, s, px, py, Math.max(K.minPx, size * TS * K.k), { kind: 'plain', align: 'center', ...o })
}
/** 带入场的字 */
export function labIn(K: K, pp: number, s: string, x: number, y: number, size: number, o: ChipOpt = {}, ent: 'fade' | 'rise' | 'left' | 'right' | 'wipe' = 'rise'): void {
  if (pp <= 0) return
  const [px, py] = P(K, x, y)
  withEnt(K.c, ent, pp, 0, px, py, K.u * 0.6, (r) => void K.pen.chip(K.c, ent === 'wipe' ? Array.from(s).slice(0, Math.ceil(Array.from(s).length * r)).join('') : s, px, py, Math.max(K.minPx, size * TS * K.k), { kind: 'plain', align: 'center', ...o }))
}
/** 第 i 个（共 n 个）元素的入场进度 */
export const seq = (K: K, i: number, n: number, span = 0.16): number => c01(K.p * (1 + n * span) - i * span)
export const its = (d: DemoData, def: DemoData, n = 8): string[] => ((d.items && d.items.length ? d.items : def.items) ?? []).slice(0, n)
export const nums = (d: DemoData, def: DemoData): number[] => (d.nums && d.nums.length ? d.nums : def.nums) ?? []
export const fmt = (n: number): string => (Math.abs(n) >= 100 ? String(Math.round(n)) : String(Math.round(n * 10) / 10))
export const split2 = (s: string, sep = /[·｜|]/): [string, string] => { const i = s.search(sep); return i < 0 ? [s, ''] : [s.slice(0, i).trim(), s.slice(i + 1).trim()] }

// ── 小图形（全是细线） ────────────────────────────────────────────────
function ship(K: K, x: number, y: number, w: number, o: { deck?: boolean; color?: string } = {}): void {
  const h = w * 0.16
  ln(K, [[x, y], [x + w, y], [x + w * 0.92, y + h], [x + w * 0.1, y + h], [x, y]], { color: o.color })
  // 驾驶楼
  ln(K, [[x + w * 0.8, y], [x + w * 0.8, y - h * 0.9], [x + w * 0.92, y - h * 0.9], [x + w * 0.92, y]], { color: o.color })
  // 水线
  ln(K, [[x - w * 0.08, y + h * 1.25], [x + w * 1.08, y + h * 1.25]], { color: K.pen.sub, dash: true })
}
function truck(K: K, x: number, y: number, w: number, o: { trailer?: boolean } = {}): void {
  const h = w * 0.32
  if (o.trailer !== false) ln(K, rect(x, y - h, w * 0.7, h * 0.8))
  ln(K, [[x + w * 0.74, y - h * 0.2], [x + w * 0.74, y - h * 0.78], [x + w * 0.9, y - h * 0.78], [x + w, y - h * 0.45], [x + w, y - h * 0.2]])
  ln(K, [[x, y - h * 0.2], [x + w, y - h * 0.2]])
  for (const wx of [0.12, 0.3, 0.86]) ln(K, arc(x + w * wx, y - h * 0.08, h * 0.12, h * 0.12))
}
function crate(K: K, x: number, y: number, s: number, hi = false): void {
  K.pen.box(K.c, { x: K.a.x + x * K.k, y: K.a.y + y * K.k, w: s * K.k, h: s * K.k * 0.8 }, K.u, { fill: hi ? 'accent' : 'soft', r: 0 })
}
function container(K: K, x: number, y: number, w: number, h: number, hi = false): void {
  K.pen.box(K.c, { x: K.a.x + x * K.k, y: K.a.y + y * K.k, w: w * K.k, h: h * K.k }, K.u, { fill: hi ? 'accent' : 'soft', r: 0 })
  const n = Math.max(2, Math.round(w / Math.max(0.6, h * 0.35)))
  for (let i = 1; i < n; i++) ln(K, [[x + (w * i) / n, y + h * 0.15], [x + (w * i) / n, y + h * 0.85]], { color: K.pen.soft })
}
function crane(K: K, x: number, y: number, h: number, hookX: number, hookY: number): void {
  ln(K, [[x, y], [x, y - h]])
  ln(K, [[x - h * 0.15, y - h], [hookX + h * 0.08, y - h]])
  ln(K, [[x, y - h * 0.78], [x + h * 0.22, y - h]], { color: K.pen.sub })
  ln(K, [[hookX, y - h], [hookX, hookY]], { color: K.pen.sub })
}
function globe(K: K, x: number, y: number, r: number, rot: number, pr = 1): void {
  ln(K, arc(x, y, r, r), { r: pr })
  for (let i = 0; i < 3; i++) {
    const ph = rot + (i * Math.PI) / 3
    const rx = Math.abs(Math.cos(ph)) * r
    ln(K, arc(x, y, rx, r, -Math.PI / 2, Math.PI / 2 * 3), { r: pr, color: K.pen.sub })
  }
  for (const la of [-0.5, 0, 0.5]) { const yy = y + la * r; const rx = Math.sqrt(Math.max(0, r * r - (la * r) ** 2)); ln(K, [[x - rx, yy], [x + rx, yy]], { r: pr, color: K.pen.sub }) }
}
/** 地球上一点：lon 经度（弧度）、lat 纬度（-1–1），转到 rot；返回点和是否在正面 */
function onGlobe(x: number, y: number, r: number, lon: number, lat: number, rot: number): { v: V; front: boolean } {
  const ph = lon + rot
  const rr = Math.sqrt(1 - lat * lat) * r
  return { v: [x + Math.sin(ph) * rr, y + lat * r], front: Math.cos(ph) > -0.1 }
}
function phone(K: K, x: number, y: number, w: number, h: number): void {
  K.pen.box(K.c, { x: K.a.x + x * K.k, y: K.a.y + y * K.k, w: w * K.k, h: h * K.k }, K.u, { fill: 'none', r: w * K.k * 0.18 })
  ln(K, [[x + w * 0.38, y + h * 0.05], [x + w * 0.62, y + h * 0.05]], { color: K.pen.sub })
}
function bank(K: K, x: number, y: number, s: number): void {
  ln(K, [[x - s * 0.55, y - s * 0.62], [x, y - s], [x + s * 0.55, y - s * 0.62], [x - s * 0.55, y - s * 0.62]])
  for (const k of [-0.38, -0.13, 0.13, 0.38]) ln(K, [[x + k * s, y - s * 0.56], [x + k * s, y - s * 0.08]])
  ln(K, [[x - s * 0.6, y], [x + s * 0.6, y]])
}
export function personIcon(K: K, x: number, y: number, s: number, color?: string): void {
  ln(K, arc(x, y - s * 0.62, s * 0.2, s * 0.2), { color })
  ln(K, arc(x, y, s * 0.36, s * 0.38, Math.PI, TAU), { color })
}

// ── 主入口 ───────────────────────────────────────────────────────────
export function drawPremiumDemo(c: Ctx, kind: PremiumDemoKind, b0: Box, d0: DemoData, p: number, t: number, pen: Pen, g: Geo): void {
  const supplied: DemoData = Object.fromEntries(Object.entries(d0).filter(([, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)))
  // 自定义引语、列表等缺少的字段留空，不能拼上货运课的署名或标签。
  const custom = Boolean(supplied.a || supplied.b || supplied.title || supplied.note || supplied.items?.length || supplied.nums?.length || supplied.unit)
  const ownText = custom && ['cQuote', 'cParts', 'cSpec', 'cLife', 'cWait', 'cManifest', 'cCounter', 'cWorld'].includes(kind)
  const def: DemoData = ownText ? {} : PREMIUM_DEMO_DEFAULTS[kind]
  const d: DemoData = { ...def, ...supplied }
  if (ownText && !d.items?.length && ['cSpec', 'cParts', 'cLife', 'cManifest'].includes(kind)) {
    d.items = [d.a, d.b].filter((s): s is string => Boolean(s))
    if (kind === 'cParts') delete d.a
  }
  let b = b0
  const title = d.title ?? ''
  if (title && b.h > g.S * 0.12) {
    // 标题：左上一行小字 + 一条细线（没有底）
    const size = Math.min(b.h * 0.075, (b.w * 0.7) / Math.max(4, Array.from(plainOf(title)).length))
    const y = b.y + size * 0.7
    withEnt(c, 'fade', c01(p * 3), 0, b.x, y, g.u, () => {
      const bx = pen.chip(c, title, b.x + b.w * 0.04, y, size, { kind: 'tag', align: 'left' })
      const x0 = bx.x + bx.w + size * 0.6
      pen.line(c, [[x0, y], [lerp(x0, b.x + b.w * 0.96, E.out(c01(p * 2))), y]], g.u, { color: pen.soft })
    })
    b = { x: b.x, y: b.y + size * 1.6, w: b.w, h: b.h - size * 1.6 }
  }
  const a = fitIn(b, 1.6)
  const K: K = { c, pen, a, k: a.w / 100, p, t, u: g.u, minPx: g.S * 0.02 }
  c.save()
  switch (kind) {
    case 'cShelf': {
      const L = its(d, def, 6)
      const rh = Math.min(11, 56 / L.length)
      const y0 = 31.25 - (rh * L.length) / 2
      L.forEach((s, i) => {
        const pp = seq(K, i, L.length)
        if (pp <= 0) return
        const [name, from] = split2(s)
        const y = y0 + rh * (i + 0.5)
        labIn(K, pp, name, 14, y, rh * 0.42, { align: 'left' }, 'left')
        const x1 = 30 + Array.from(name).length * rh * 0.42
        const x2 = 72
        ln(K, [[x1, y], [x2, y]], { r: E.out(pp), color: pen.soft, dash: true })
        labIn(K, c01(pp * 1.4 - 0.4), from, 86, y, rh * 0.46, { acc: true, align: 'center' }, 'fade')
        ln(K, [[12, y + rh * 0.48], [96, y + rh * 0.48]], { r: E.out(pp), color: pen.soft })
        // 停稳后：一粒小点沿着虚线从产地跑到货架
        if (p >= 1) { const u0 = ((t * 0.35 + i * 0.21) % 1); const [px, py] = P(K, lerp(x2, x1, u0), y); c.save(); c.fillStyle = pen.accent; c.globalAlpha *= Math.sin(u0 * Math.PI); c.beginPath(); c.arc(px, py, 0.5 * K.k, 0, TAU); c.fill(); c.restore() }
      })
      break
    }
    case 'cRoutes': {
      const L = its(d, def, 6)
      // 地球只来回轻摆（点一直在正面，标签不挤到背面去）
      const rot = Math.sin(t * 0.25) * 0.18
      const gx = 36, gy = 31, r = 24
      globe(K, gx, gy, r, rot + t * 0.12, E.out(c01(p * 1.6)))
      const home: V = [86, 31]
      lab(K, '你', home[0], home[1] + 5, 3.2, { acc: true })
      ln(K, arc(home[0], home[1], 1.2, 1.2), { color: pen.accent })
      const LON = [-1.0, -0.45, 0.15, 0.7, 1.15, -0.2]
      const LAT = [-0.45, 0.25, -0.7, 0.05, 0.55, 0.7]
      L.forEach((s, i) => {
        const pp = seq(K, i, L.length, 0.14)
        if (pp <= 0) return
        const q = onGlobe(gx, gy, r, LON[i % 6]!, LAT[i % 6]!, rot)
        if (!q.front) return
        const [x, y] = q.v
        ln(K, arc(x, y, 0.8, 0.8), { color: pen.accent })
        lab(K, s, x, y - 3.4, 2.8, {})
        const mid: V = [(x + home[0]) / 2, Math.min(y, home[1]) - 12 - i * 1.5]
        const path: V[] = []
        for (let j = 0; j <= 24; j++) { const u0 = j / 24; path.push([(1 - u0) ** 2 * x + 2 * (1 - u0) * u0 * mid[0] + u0 * u0 * home[0], (1 - u0) ** 2 * y + 2 * (1 - u0) * u0 * mid[1] + u0 * u0 * home[1]]) }
        ln(K, path, { r: E.out(pp), color: pen.soft })
        if (p >= 1) { const [px, py] = P(K, ...along(path, (t * 0.3 + i * 0.17) % 1)); c.save(); c.fillStyle = pen.accent; c.beginPath(); c.arc(px, py, 0.55 * K.k, 0, TAU); c.fill(); c.restore() }
      })
      break
    }
    case 'cThenNow': {
      const L = its(d, def, 10)
      const then = L.slice(0, 2)
      const now = L.slice(2)
      labIn(K, seq(K, 0, 4), d.a ?? '那时', 24, 8, 4.6, { kind: 'tag' }, 'fade')
      labIn(K, seq(K, 1, 4), d.b ?? '现在', 76, 8, 4.6, { kind: 'tag', acc: true }, 'fade')
      ln(K, [[50, 4], [50, 58]], { r: E.out(c01(p * 1.5)), color: pen.soft })
      then.forEach((s, i) => {
        const pp = seq(K, i + 1, 6)
        const y = 22 + i * 10
        labIn(K, pp, s, 24, y, 3.6, { alpha: 0.55 }, 'fade')
        // 吃不到：一条细横线划掉
        ln(K, [[14, y], [34, y]], { r: E.out(c01(pp * 1.5 - 0.5)), color: pen.sub })
      })
      if (d.note) labIn(K, seq(K, 3, 6), d.note, 24, 46, 2.8, { alpha: 0.7 }, 'fade')
      now.forEach((s, i) => {
        const pp = seq(K, i + 2, now.length + 2, 0.1)
        const col = i % 2
        const row = Math.floor(i / 2)
        labIn(K, pp, s, 66 + col * 20, 20 + row * 9, 3.4, {}, 'rise')
      })
      break
    }
    case 'cParts': {
      const L = its(d, def, 6)
      phone(K, 44, 18, 12, 24)
      labIn(K, c01(p * 2), d.a ?? '', 50, 10, 3.2, { acc: true }, 'fade')
      L.forEach((s, i) => {
        const pp = seq(K, i, L.length)
        // 零件来源分在手机左右两列（手机正上方留给「加州 · 设计」）
        const left = i % 2 === 0
        const row = Math.floor(i / 2)
        const rows = Math.ceil(L.length / 2)
        const lx = left ? 18 : 82
        const ly = 30 + (row - (rows - 1) / 2) * 12
        const end: V = [lx, ly]
        const start: V = [left ? 44 : 56, 30]
        ln(K, [end, [lerp(end[0], start[0], 0.75), lerp(end[1], start[1], 0.75)]], { r: E.out(pp), color: pen.soft })
        labIn(K, pp, s, lx, ly + 3.4, 3.2, {}, 'fade')
        ln(K, arc(lx, ly, 0.7, 0.7), { color: pen.accent })
        if (p >= 1) { const u0 = (t * 0.4 + i * 0.23) % 1; const [px, py] = P(K, lerp(end[0], lerp(end[0], start[0], 0.75), u0), lerp(end[1], lerp(end[1], start[1], 0.75), u0)); c.save(); c.fillStyle = pen.accent; c.globalAlpha *= Math.sin(u0 * Math.PI); c.beginPath(); c.arc(px, py, 0.45 * K.k, 0, TAU); c.fill(); c.restore() }
      })
      if (d.note) labIn(K, seq(K, L.length, L.length + 1), d.note, 50, 56, 3, { alpha: 0.75 }, 'fade')
      break
    }
    case 'cAirSea': {
      const L = its(d, def, 2)
      const N = nums(d, def)
      const unit = d.unit ?? '%'
      const tot = Math.max(1, N.reduce((x, y) => x + y, 0))
      L.forEach((s, i) => {
        const pp = seq(K, i, 2, 0.35)
        const y = 20 + i * 22
        const v = N[i] ?? 0
        const w = 58 * (v / tot)
        // 图形：飞机 / 船
        if (i === 0) ln(K, [[8, y], [18, y], [14, y - 2.5], [16, y], [12, y + 2.5], [8, y]], { r: E.out(pp) })
        else ship(K, 6, y - 1.5, 13)
        labIn(K, pp, s, 13, y + 6.5, 3, { alpha: 0.8 }, 'fade')
        ln(K, rect(26, y - 3, 58, 6), { r: E.out(pp), color: pen.soft })
        const ww = w * E.out(c01(pp * 1.3 - 0.2))
        if (ww > 0.2) K.pen.box(K.c, { x: K.a.x + 26 * K.k, y: K.a.y + (y - 3) * K.k, w: ww * K.k, h: 6 * K.k }, K.u, { fill: i ? 'accent' : 'soft', r: 0 })
        labIn(K, c01(pp * 1.5 - 0.5), `${fmt(v * E.out(c01(pp * 1.3 - 0.2)))}${unit}`, 92, y, 5, { kind: 'big', acc: i === 1 }, 'fade')
      })
      break
    }
    case 'cCounter': {
      // m06 的「万亿」是空白预览的示例。实际脚本常只给 a / b，不能把示例数字、单位和注释混进成片。
      const lines = [d0.a, d0.b, ...(d0.items ?? []), d0.note, d0.title].map((s) => s?.trim()).filter((s): s is string => Boolean(s))
      if (custom && !Number.isFinite(d0.nums?.[0])) {
        const labels = [...new Set(lines)]
        const first = labels[0]
        if (!first || (first === title && b !== b0)) break
        const second = labels.find((s) => s !== first && s !== d0.title)
        const size = (s: string) => Math.min(8, 64 / Math.max(1, Array.from(plainOf(s)).length))
        labIn(K, c01(p * 1.8), first, 50, second ? 18 : 30, size(first), { kind: 'big' }, 'wipe')
        const baseline = second ? 32 : 43
        ln(K, [[16, baseline], [84, baseline]], { r: E.out(c01(p * 1.4)), color: pen.soft })
        if (second) labIn(K, c01(p * 1.55 - 0.55), second, 50, 45, size(second), { acc: true }, 'fade')
        break
      }
      const n0 = nums(d, def)[0] ?? 3
      const unit = d.unit ?? ''
      const pp = c01(p * 1.2)
      // 实际脚本的数字到达目标后停住，只有空白演示继续跳数。
      const v = n0 * E.out(pp) + (!custom && p >= 1 ? (t % 10) * 0.013 * n0 : 0)
      labIn(K, pp, `${v.toFixed(2)}`, 44, 24, 16, { kind: 'big', acc: true }, 'fade')
      labIn(K, pp, unit, 80, 27, 5, {}, 'fade')
      for (let i = 0; i < 5; i++) {
        const y = 42 + i * 3.4
        ln(K, [[6, y], [94, y]], { r: E.out(seq(K, i, 5)), color: pen.soft })
        if (p >= 0.6) for (let j = 0; j < 4; j++) { const u0 = (t * (0.18 + i * 0.03) + j * 0.25 + i * 0.13) % 1; const [px, py] = P(K, 6 + 88 * u0, y); c.save(); c.fillStyle = i % 2 ? pen.accent : pen.ink; c.globalAlpha *= 0.8 * Math.sin(u0 * Math.PI); c.fillRect(px - 0.9 * K.k, py - 0.45 * K.k, 1.8 * K.k, 0.9 * K.k); c.restore() }
      }
      if (d.note) labIn(K, seq(K, 4, 5), d.note, 50, 60, 3, { alpha: 0.8 }, 'fade')
      break
    }
    case 'cSlump': {
      const L = its(d, def, 6)
      const N = nums(d, def)
      const mx = Math.max(1, ...N)
      const x0 = 10, x1 = 82, y0 = 54, y1 = 10
      ln(K, [[x0, y1], [x0, y0], [x1 + 4, y0]], { r: E.out(c01(p * 2)), color: pen.sub })
      const pts: V[] = L.map((_, i) => [lerp(x0 + 4, x1, i / Math.max(1, L.length - 1)), lerp(y0, y1, (N[i] ?? 0) / mx)])
      L.forEach((s, i) => labIn(K, seq(K, i, L.length), s, pts[i]![0], y0 + 4, 2.8, { alpha: 0.75 }, 'fade'))
      const r = E.inOut(c01(p * 1.3 - 0.15))
      ln(K, pts, { r, color: pen.accent, w: 2 })
      pts.forEach(([x, y], i) => { if (r >= i / Math.max(1, pts.length - 1)) ln(K, arc(x, y, 0.8, 0.8), { color: pen.accent }) })
      const last = pts[pts.length - 1]!
      labIn(K, c01(p * 1.6 - 0.6), `${fmt(N[N.length - 1] ?? 0)}${d.unit ?? ''}`, last[0] + 5, last[1] - 2, 7, { kind: 'big', acc: true, align: 'left' }, 'fade')
      // 停稳后：最后一点轻轻呼吸
      if (p >= 1) ln(K, arc(last[0], last[1], 1.6 + 0.8 * Math.sin(t * 3), 1.6 + 0.8 * Math.sin(t * 3)), { color: pen.soft })
      break
    }
    case 'cRoute': {
      const A: V = [12, 40], B2: V = [88, 22]
      const path: V[] = []
      for (let j = 0; j <= 30; j++) { const u0 = j / 30; path.push([lerp(A[0], B2[0], u0), lerp(A[1], B2[1], u0) - Math.sin(u0 * Math.PI) * 12 + Math.sin(u0 * 9) * 1.2]) }
      ln(K, path, { r: E.inOut(c01(p * 1.4)), color: pen.sub, dash: true })
      ln(K, arc(A[0], A[1], 1.2, 1.2), { color: pen.ink })
      ln(K, arc(B2[0], B2[1], 1.2, 1.2), { color: pen.accent })
      labIn(K, seq(K, 0, 3), d.a ?? '', A[0] + 2, A[1] + 6, 3.4, { align: 'center' }, 'fade')
      labIn(K, seq(K, 2, 3), d.b ?? '', B2[0] - 2, B2[1] - 5.5, 3.4, { acc: true }, 'fade')
      const u0 = p < 1 ? E.inOut(c01(p * 1.4)) : 0.5 + 0.5 * Math.sin(t * 0.6 - Math.PI / 2)
      const [tx, ty] = along(path, u0)
      truck(K, tx - 5, ty + 1, 10)
      if (d.note) labIn(K, seq(K, 1, 3), d.note, 50, 56, 3, { alpha: 0.75 }, 'fade')
      break
    }
    case 'cBreakBulk': {
      ship(K, 46, 44, 48)
      crane(K, 34, 50, 38, 62, 20)
      truck(K, 4, 50, 22)
      // 一件一件：箱子沿弧线从卡车吊到船上
      const n = 9
      const done = Math.floor((p >= 1 ? 9 + t * 0.8 : p * 4) % 30)
      for (let i = 0; i < Math.min(n, done); i++) crate(K, 50 + (i % 9) * 4.6, 40.2 - Math.floor(i / 9) * 3.2, 3.6)
      const u0 = ((p >= 1 ? t * 0.8 : p * 4) % 1)
      const path: V[] = arc(36, 38, 22, 24, Math.PI, Math.PI * 1.75, 20)
      const [cxp, cyp] = along(path, E.inOut(u0))
      ln(K, [[cxp + 1.8, 12], [cxp + 1.8, cyp]], { color: pen.sub })
      crate(K, cxp, cyp, 3.6, true)
      labIn(K, c01(p * 2), d.note ?? '', 22, 8, 3.4, { acc: true }, 'fade')
      labIn(K, c01(p * 2 - 0.4), `第 ${Math.max(1, done + 1)} 件`, 80, 8, 3, { alpha: 0.75 }, 'fade')
      break
    }
    case 'cWait': {
      const r = 18
      ln(K, arc(50, 30, r, r), { r: E.out(c01(p * 1.5)) })
      for (let i = 0; i < 12; i++) { const an = (i / 12) * TAU; ln(K, [[50 + Math.cos(an) * r * 0.86, 30 + Math.sin(an) * r * 0.86], [50 + Math.cos(an) * r * 0.96, 30 + Math.sin(an) * r * 0.96]], { color: pen.sub }) }
      const spin = (p * 3 + t * 2.4) * TAU
      ln(K, [[50, 30], [50 + Math.cos(spin / 12 - Math.PI / 2) * r * 0.5, 30 + Math.sin(spin / 12 - Math.PI / 2) * r * 0.5]], { w: 2 })
      ln(K, [[50, 30], [50 + Math.cos(spin - Math.PI / 2) * r * 0.8, 30 + Math.sin(spin - Math.PI / 2) * r * 0.8]], { color: pen.accent })
      const w = d.a ?? '等'
      for (let i = 0; i < 3; i++) labIn(K, seq(K, i, 3, 0.3), w, 14 + i * 4, 18 + i * 9, 6 - i, { kind: 'big', alpha: 0.9 - i * 0.25 }, 'fade')
      for (let i = 0; i < 3; i++) labIn(K, seq(K, i, 3, 0.3), w, 86 - i * 4, 18 + i * 9, 6 - i, { kind: 'big', alpha: 0.9 - i * 0.25 }, 'fade')
      if (d.note) labIn(K, c01(p * 1.4 - 0.4), d.note, 50, 57, 3, { alpha: 0.75 }, 'fade')
      break
    }
    case 'cLift': {
      ship(K, 54, 46, 40)
      truck(K, 6, 52, 26, { trailer: false })
      crane(K, 46, 52, 44, 50, 10)
      // 拖车：从卡车上升起 → 平移到船上 → 放下；停稳后循环
      const ph = p < 1 ? p : ((t * 0.32) % 1.4) / 1.4
      const up = E.inOut(c01(ph / 0.3)), move = E.inOut(c01((ph - 0.3) / 0.4)), down = E.inOut(c01((ph - 0.7) / 0.3))
      const bx = lerp(6, 62, move), by = lerp(lerp(40, 22, up), 38, down)
      ln(K, [[bx + 9, 8], [bx + 9, by]], { color: pen.sub })
      container(K, bx, by, 18, 7.6, true)
      for (let i = 0; i < 4; i++) ln(K, arc(bx + 3 + i * 4, by + 3.8, 1.2, 1.2), { color: pen.soft })
      labIn(K, c01(p * 2), d.a ?? '', 30, 6, 3.4, { acc: true }, 'fade')
      labIn(K, c01(p * 2 - 0.5), d.b ?? '', 76, 58, 3, { alpha: 0.8 }, 'fade')
      break
    }
    case 'cDays': {
      const L = its(d, def, 2)
      const N = nums(d, def)
      const cs = 6.2
      L.forEach((s, r) => {
        const n = Math.min(12, Math.round(N[r] ?? 8))
        const y = 14 + r * 18
        labIn(K, seq(K, r, 3), `${s} ${n} 天`, 12, y + cs / 2, 3.2, { align: 'center' }, 'fade')
        for (let i = 0; i < n; i++) {
          const pp = c01(p * 1.6 - r * 0.35 - i * 0.05)
          if (pp <= 0) continue
          const x = 24 + i * (cs + 1.2)
          K.c.save(); K.c.globalAlpha *= pp
          K.pen.box(K.c, { x: K.a.x + x * K.k, y: K.a.y + y * K.k, w: cs * K.k, h: cs * K.k }, K.u, { fill: p >= 1 && Math.floor(t * 4) % (n * 2) === i + r * n ? 'accent' : 'soft', r: 0 })
          K.c.restore()
          lab(K, String(i + 1), x + cs / 2, y + cs / 2, 2.2, { alpha: 0.6 * pp })
        }
      })
      // 两行加起来：约两周，被一道细括线归到右边
      const pp = c01(p * 1.5 - 0.6)
      ln(K, [[90, 14], [93, 14], [93, 38.2], [90, 38.2]], { r: E.out(pp), color: pen.accent })
      labIn(K, pp, `${fmt((N[0] ?? 8) + (N[1] ?? 8))} 天`, 93, 46, 5, { kind: 'big', acc: true, align: 'right' }, 'fade')
      if (d.note) labIn(K, c01(p * 1.5 - 0.8), d.note, 50, 57, 3.4, { acc: true }, 'fade')
      break
    }
    case 'cRoRo': {
      const y = 40
      ship(K, 18, y, 64)
      ln(K, [[4, y + 9], [18, y]], { color: pen.sub })
      ln(K, [[82, y], [96, y + 9]], { color: pen.sub })
      const ph = p < 1 ? p * 0.5 : (t * 0.18) % 1
      const path: V[] = [[0, y + 10], [18, y], [82, y], [100, y + 10]]
      const [tx, ty] = along(path, ph)
      truck(K, tx - 6, ty, 12)
      labIn(K, c01(p * 2), d.a ?? '', 18, 22, 3.4, {}, 'fade')
      labIn(K, c01(p * 2 - 0.5), d.b ?? '', 82, 22, 3.4, { acc: true }, 'fade')
      ln(K, [[18, 26], [18, 34]], { r: E.out(c01(p * 2)), color: pen.soft, arrow: true })
      ln(K, [[82, 34], [82, 26]], { r: E.out(c01(p * 2 - 0.5)), color: pen.soft, arrow: true })
      break
    }
    case 'cStack': {
      const N = Math.min(40, Math.round(nums(d, def)[0] ?? 24))
      const cols = 8
      const w = 9.4, h = 4.6
      ln(K, [[8, 56], [92, 56]], { color: pen.sub })
      let shown = 0
      for (let i = 0; i < N; i++) {
        const pp = c01(p * (1 + N * 0.04) - i * 0.04)
        if (pp <= 0) continue
        shown += 1
        const col = i % cols, row = Math.floor(i / cols)
        const x = 12 + col * (w + 0.4)
        const y = 56 - (row + 1) * (h + 0.4)
        const dy = (1 - E.out(pp)) * -14
        K.c.save(); K.c.globalAlpha *= c01(pp * 2)
        container(K, x, y + dy, w, h, (i * 7) % 11 === 0)
        K.c.restore()
      }
      labIn(K, c01(p * 2), `${shown} ${d.unit ?? ''}`, 50, 8, 5, { kind: 'big', acc: true }, 'fade')
      break
    }
    case 'cCost': {
      const L = its(d, def, 5)
      const N = nums(d, def)
      const mx = Math.max(1, ...N)
      const n = L.length
      const bw = Math.min(16, 70 / n)
      L.forEach((s, i) => {
        const pp = seq(K, i, n, 0.25)
        const x = 50 - (n * (bw + 6)) / 2 + i * (bw + 6) + 3
        const hh = 40 * ((N[i] ?? 0) / mx) * E.out(pp)
        if (hh > 0.2) K.pen.box(K.c, { x: K.a.x + x * K.k, y: K.a.y + (52 - hh) * K.k, w: bw * K.k, h: hh * K.k }, K.u, { fill: i === n - 1 ? 'accent' : 'soft', r: 0 })
        labIn(K, pp, s, x + bw / 2, 56, 2.8, { alpha: 0.8 }, 'fade')
        labIn(K, c01(pp * 1.4 - 0.4), fmt((N[i] ?? 0)), x + bw / 2, 52 - hh - 3.4, 4, { kind: 'big', acc: i === n - 1 }, 'fade')
      })
      ln(K, [[8, 52], [92, 52]], { color: pen.sub })
      ln(K, [[14, 8], [86, 30]], { r: E.out(c01(p * 1.5 - 0.5)), color: pen.accent, arrow: true, dash: true })
      break
    }
    case 'cVariety': {
      const L = its(d, def, 12)
      ln(K, arc(50, 31, 1.4, 1.4), { color: pen.accent })
      for (const r of [9, 18, 27]) ln(K, arc(50, 31, r * 1.5, r), { r: E.out(c01(p * 1.4 - r / 60)), color: pen.soft })
      L.forEach((s, i) => {
        const pp = seq(K, i, L.length, 0.08)
        const ring = 1 + (i % 3)
        const an = (i / L.length) * TAU + t * 0.08 * (ring % 2 ? 1 : -1)
        const x = 50 + Math.cos(an) * ring * 9 * 1.5 * E.out(pp)
        const y = 31 + Math.sin(an) * ring * 9 * E.out(pp)
        labIn(K, pp, s, x, y, 2.8 + (ring === 1 ? 0.6 : 0), { acc: i % 4 === 0 }, 'fade')
      })
      break
    }
    case 'cLife': {
      const L = its(d, def, 6)
      const n = L.length
      ln(K, [[6, 31], [94, 31]], { r: E.out(c01(p * 1.3)), color: pen.sub })
      L.forEach((s, i) => {
        const pp = seq(K, i, n, 0.2)
        const x = 10 + (80 * i) / Math.max(1, n - 1)
        const [top, bot] = split2(s)
        const up = i % 2 === 0
        const hi = i === 0 || i === n - 1
        ln(K, arc(x, 31, hi ? 1.2 : 0.8, hi ? 1.2 : 0.8), { color: hi ? pen.accent : pen.ink })
        ln(K, [[x, up ? 29 : 33], [x, up ? 22 : 40]], { r: E.out(pp), color: pen.soft })
        labIn(K, pp, top, x, up ? 18 : 44, /^\d/.test(top) ? 5 : 3.4, { kind: /^\d/.test(top) ? 'big' : 'plain', acc: hi }, 'fade')
        if (bot) labIn(K, c01(pp * 1.3 - 0.3), bot, x, up ? 12 : 50, 2.8, { alpha: 0.75 }, 'fade')
      })
      // 停稳后：一粒亮点沿时间轴走
      if (p >= 1) { const [px, py] = P(K, 6 + 88 * ((t * 0.12) % 1), 31); c.save(); c.fillStyle = pen.accent; c.beginPath(); c.arc(px, py, 0.6 * K.k, 0, TAU); c.fill(); c.restore() }
      break
    }
    case 'cLoan': {
      const L = its(d, def, 3)
      const xs = [18, 50, 82]
      L.forEach((s, i) => {
        const pp = seq(K, i, 3, 0.35)
        if (pp <= 0) return
        K.c.save(); K.c.globalAlpha *= c01(pp * 2)
        if (i === 0) bank(K, xs[0]!, 36, 18)
        else if (i === 1) container(K, xs[1]! - 10, 26, 20, 10, true)
        else { ship(K, xs[2]! - 13, 34, 26); container(K, xs[2]! - 9, 28.6, 8, 5); container(K, xs[2]! + 0.4, 28.6, 8, 5) }
        K.c.restore()
        labIn(K, pp, s, xs[i]!, 46, 3.6, { acc: i === 1 }, 'rise')
        if (i < 2) ln(K, [[xs[i]! + 11, 31], [xs[i + 1]! - 12, 31]], { r: E.out(c01(pp * 1.5 - 0.5)), color: pen.soft, arrow: true })
      })
      if (d.note) labIn(K, seq(K, 0, 3, 0.35), d.note, 18, 54, 2.6, { alpha: 0.7 }, 'fade')
      break
    }
    case 'cDoubt': {
      const L = its(d, def, 8)
      personIcon(K, 50, 40, 16, pen.accent)
      labIn(K, c01(p * 2), d.a ?? '', 50, 50, 3.6, { acc: true }, 'fade')
      L.forEach((s, i) => {
        const pp = seq(K, i, L.length, 0.12)
        const an = Math.PI + (i / Math.max(1, L.length - 1)) * Math.PI
        const dr = p >= 1 ? Math.sin(t * 0.9 + i) * 1.2 : 0
        const x = 50 + Math.cos(an) * (34 + dr)
        const y = 34 + Math.sin(an) * (22 + dr) + 4
        labIn(K, pp, s, x, y, 3, { alpha: 0.6 }, 'fade')
        ln(K, [[x + (50 - x) * 0.25, y + (32 - y) * 0.25], [x + (50 - x) * 0.55, y + (32 - y) * 0.55]], { r: E.out(pp), color: pen.soft })
      })
      break
    }
    case 'cIdealX': {
      const N = Math.min(80, Math.round(nums(d, def)[0] ?? 59))
      ship(K, 8, 44, 84)
      const cols = 15
      const w = 4.4, h = 3
      const shown = Math.round(N * E.out(c01(p * 1.1)))
      for (let i = 0; i < shown; i++) {
        const col = i % cols, row = Math.floor(i / cols)
        container(K, 12 + col * (w + 0.25), 44 - (row + 1) * (h + 0.25), w, h, i === shown - 1)
      }
      labIn(K, c01(p * 2), `${shown}`, 20, 12, 12, { kind: 'big', acc: true }, 'fade')
      labIn(K, c01(p * 2), d.unit ?? '', 38, 14, 3.6, { align: 'left' }, 'fade')
      if (d.note) labIn(K, c01(p * 1.4 - 0.4), d.note, 74, 12, 3, { alpha: 0.8 }, 'fade')
      // 停稳后：船在水线上轻轻起伏（只动船上的灯）
      if (p >= 1) { const [px, py] = P(K, 84, 38.5 + Math.sin(t * 1.6) * 0.4); c.save(); c.fillStyle = pen.accent; c.globalAlpha *= 0.5 + 0.5 * Math.sin(t * 2); c.beginPath(); c.arc(px, py, 0.5 * K.k, 0, TAU); c.fill(); c.restore() }
      break
    }
    case 'cWorld': {
      const pp = E.inOut(c01(p * 1.2))
      const r = lerp(17, 9, pp) + (p >= 1 ? Math.sin(t * 1.2) * 0.4 : 0)
      globe(K, 27, 30, r, 0.5 + t * 0.1)
      labIn(K, c01(p * 2), d.a ?? '', 27, 52, 3.6, {}, 'fade')
      ln(K, [[27, 6], [27, 12]], { r: pp, color: pen.soft, arrow: true })
      const n = 9
      for (let i = 0; i < n; i++) {
        const an = -Math.PI / 2 + ((i - (n - 1) / 2) / n) * Math.PI * 0.9 * pp
        ln(K, [[73, 44], [73 + Math.cos(an) * 24 * pp, 44 + Math.sin(an) * 24 * pp]], { color: i === 4 ? pen.accent : pen.soft })
      }
      labIn(K, c01(p * 2 - 0.4), d.b ?? '', 73, 52, 3.6, { acc: true }, 'fade')
      ln(K, [[90, 18], [90, 10]], { r: pp, color: pen.accent, arrow: true })
      break
    }
    case 'cSpec': {
      // 一个铁箱的轴测线框 + 三条说明
      const L = its(d, def, 3)
      const o: V = [20, 44], dx: V = [40, -10], dz: V = [14, -9], h = 18
      const pt = (a0: number, b1: number, c1: number): V => [o[0] + dx[0] * a0 + dz[0] * b1, o[1] + dx[1] * a0 + dz[1] * b1 - h * c1]
      const r = E.out(c01(p * 1.4))
      const edges: Array<[V, V]> = [
        [pt(0, 0, 0), pt(1, 0, 0)], [pt(1, 0, 0), pt(1, 1, 0)], [pt(0, 0, 0), pt(0, 0, 1)], [pt(1, 0, 0), pt(1, 0, 1)], [pt(1, 1, 0), pt(1, 1, 1)],
        [pt(0, 0, 1), pt(1, 0, 1)], [pt(1, 0, 1), pt(1, 1, 1)], [pt(0, 0, 1), pt(0, 1, 1)], [pt(0, 1, 1), pt(1, 1, 1)]
      ]
      edges.forEach(([a0, b1], i) => ln(K, [a0, b1], { r: c01(r * 1.6 - i * 0.07) }))
      for (let i = 1; i < 10; i++) ln(K, [pt(i / 10, 0, 0.1), pt(i / 10, 0, 0.9)], { r, color: pen.soft })
      ln(K, [pt(0, -0.25, 0), pt(1, -0.25, 0)], { r, color: pen.accent, dash: true })
      L.forEach((s, i) => {
        const pp = seq(K, i, 3, 0.3)
        const y = 14 + i * 12
        ln(K, [[70, y], [78, y]], { r: E.out(pp), color: pen.accent })
        labIn(K, pp, s, 80, y, 3.2, { align: 'left' }, 'left')
      })
      break
    }
    case 'cManifest': {
      const L = its(d, def, 6)
      const rh = Math.min(10, 52 / L.length)
      L.forEach((s, i) => {
        const pp = seq(K, i, L.length, 0.22)
        const [k0, v] = split2(s)
        const y = 8 + rh * (i + 0.6)
        labIn(K, pp, k0, 14, y, 3, { kind: 'tag', align: 'left' }, 'fade')
        labIn(K, c01(pp * 1.3 - 0.2), v, 40, y, 3.6, { align: 'left', acc: i === 0 }, 'wipe')
        ln(K, [[12, y + rh * 0.45], [90, y + rh * 0.45]], { r: E.out(pp), color: pen.soft })
      })
      // 停稳后：一个细线印章转一圈慢慢定住
      const sp = c01(p * 1.4 - 0.5)
      if (sp > 0) { const rot = (1 - E.out(sp)) * 1.2 + (p >= 1 ? Math.sin(t) * 0.02 : 0); c.save(); const [sx, sy] = P(K, 88, 52); c.translate(sx, sy); c.rotate(rot); c.translate(-sx, -sy); ln(K, arc(88, 52, 6, 6), { color: pen.accent, r: E.out(sp) }); lab(K, '已装船', 88, 52, 2, { acc: true, alpha: sp }); c.restore() }
      break
    }
    case 'cQuote': {
      const s = d.a ?? ''
      const n = Array.from(plainOf(s)).length
      // 大字带字距：每个字约 1.2 个字号宽，整句不超过 84 个设计单位（不压到头）
      const size = Math.min(8, 84 / (Math.max(6, n) * 1.2 * TS))
      labIn(K, c01(p * 2), '“', 10, 16, 14, { kind: 'big', acc: true, alpha: 0.6 }, 'fade')
      labIn(K, c01(p * 1.3), s, 50, 30, size, { kind: 'big' }, 'wipe')
      ln(K, [[50 - n * size * TS * 0.55, 30 + size * TS * 0.95], [50 + n * size * TS * 0.55, 30 + size * TS * 0.95]], { r: E.out(c01(p * 1.5 - 0.5)), color: pen.accent })
      if (d.note) labIn(K, c01(p * 1.5 - 0.5), `— ${d.note}`, 50, 46, 3, { alpha: 0.75 }, 'fade')
      break
    }
  }
  c.restore()
}

// ── 给风格3–7 的 MG 共用的起手（标题 + 设计坐标 100×62.5） ──────────────
export function dot(K: K, x: number, y: number, r: number, color: string, a = 1): void {
  const [px, py] = P(K, x, y)
  K.c.save()
  K.c.globalAlpha *= a
  K.c.fillStyle = color
  K.c.beginPath()
  K.c.arc(px, py, Math.max(0.6, r * K.k), 0, TAU)
  K.c.fill()
  K.c.restore()
}
/** 淡色填充的多边形（设计坐标） */
export function fillPoly(K: K, pts: V[], color: string, a = 1): void {
  if (pts.length < 3) return
  K.c.save()
  K.c.globalAlpha *= a
  K.c.fillStyle = color
  K.c.beginPath()
  pts.forEach(([x, y], i) => { const [px, py] = P(K, x, y); if (i) K.c.lineTo(px, py); else K.c.moveTo(px, py) })
  K.c.closePath()
  K.c.fill()
  K.c.restore()
}
/** 正弦线（设计坐标）：从 x0 到 x1，中线 y，振幅 a，波长 len，相位 ph */
export function sine(x0: number, x1: number, y: number, a: number, len: number, ph = 0, n = 80): V[] {
  const out: V[] = []
  for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n; out.push([x, y - Math.sin(((x - x0) / len) * TAU + ph) * a]) }
  return out
}
/** 起手：标题（左上一行小字 + 细线）、把演示放进 16:10、合并默认数据 */
export function startDemo(c: Ctx, b0: Box, d0: DemoData, def: DemoData, p: number, t: number, pen: Pen, g: Geo): { K: K; d: DemoData } {
  const d: DemoData = { ...def, ...Object.fromEntries(Object.entries(d0).filter(([, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && !v.length))) }
  let b = b0
  const title = d.title ?? ''
  if (title && b.h > g.S * 0.12) {
    const size = Math.min(b.h * 0.08, (b.w * 0.7) / Math.max(4, Array.from(plainOf(title)).length))
    const y = b.y + size * 0.7
    withEnt(c, 'fade', c01(p * 3), 0, b.x, y, g.u, () => {
      const bx = pen.chip(c, title, b.x + b.w * 0.04, y, size, { kind: 'tag', align: 'left' })
      const x0 = bx.x + bx.w + size * 0.6
      pen.line(c, [[x0, y], [lerp(x0, b.x + b.w * 0.96, E.out(c01(p * 2))), y]], g.u, { color: pen.soft })
    })
    b = { x: b.x, y: b.y + size * 1.6, w: b.w, h: b.h - size * 1.6 }
  }
  const a = fitIn(b, 1.6)
  return { K: { c, pen, a, k: a.w / 100, p, t, u: g.u, minPx: g.S * 0.02 }, d }
}
