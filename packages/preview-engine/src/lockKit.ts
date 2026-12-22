/**
 * 叙事排版 风格9–17（「正中字阵」那一路：跟踪点锁在画面正中、主画面上只有字、只在全屏 MG / 素材进出时硬切）共用的「量地方」工具。
 * 只管几何：头顶那条、左右两侧还剩多大、字号怎么按地方收；每种风格的字怎么排、怎么进场、长什么样都在各自的文件里（lockStyle9–17.ts），不共用。
 */
import { c01, clamp, marks, plainOf, type ChipOpt, type Ctx } from './pushKit'
import { chestPos, fitSize, type Ctx2, type ListSpec2, type Placed2, type TallRow } from './trackKit'

export type Zone = { x0: number; x1: number; y0: number; y1: number; w: number; h: number; cx: number; cy: number }
const zone = (x0: number, x1: number, y0: number, y1: number): Zone => ({ x0, x1, y0, y1, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0), cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 })
/**
 * 头顶：画面上沿 S·5% 到额头（头顶往下 0.42 个脸高）——头锁在正中、放大 1.2 倍以后头顶上面只剩一窄条，头顶那几种字都画在人后（抠像时被头挡住下半截），
 *   所以这一块往下伸进头里；没有抠像时字在人前，压住一点头发。两侧：画面边 S·4% 到脸框外 0.28 个脸宽，高度从头顶到下巴下面一点。
 * wide：左右哪边宽。
 */
export function zonesOf(k: Ctx2): { top: Zone; left: Zone; right: Zone; wide: Zone; wideLeft: boolean } {
  const { S, W, head } = k
  if (tall(k)) {
    // 竖屏：头顶 = 画面上沿到头顶上面一点（整宽）；胸前 = 下巴下面到字幕上沿（整宽）。
    // 原来放头两边的字改放到这两块：left 是头顶这块、right 是胸前这块（两侧对立那几种一个在上一个在下），wide 按这一段的种子二选一
    const m = S * 0.06
    const top = zone(m, W - m, Math.max(S * 0.08, k.H * 0.05), Math.max(k.H * 0.16, head.top - S * 0.03))
    // 胸前：下巴下面一点到字幕上沿（字幕中线 chestPos 往上留一行字幕的高）
    // 字叠在画面最上层（人和手都在它下面），只要避开脸和字幕：上沿贴着下巴，下沿留到字幕上面半行（字幕中线往上 S·4.5%）
    const c0 = Math.min(k.H * 0.7, head.y + head.h * 1.0)
    const chest = zone(m, W - m, c0, Math.max(c0 + S * 0.12, chestPos(W, k.H, head).y - S * 0.045))
    const up = k.sideLeft ?? top.h >= chest.h
    return { top, left: top, right: chest, wide: up ? top : chest, wideLeft: up }
  }
  const m = S * 0.04
  const gap = head.w * 0.28
  const y0 = Math.max(S * 0.06, head.top)
  const y1 = Math.min(k.H * 0.82, head.y + head.h * 1.25)
  const left = zone(m, head.x - gap, y0, y1)
  const right = zone(head.x + head.w + gap, W - m, y0, y1)
  const top = zone(S * 0.05, W - S * 0.05, S * 0.05, Math.max(S * 0.18, head.top + head.h * 0.42))
  const wideLeft = k.sideLeft ?? left.w >= right.w
  return { top, left, right, wide: wideLeft ? left : right, wideLeft }
}
/** 一个字按地方定字号：宽 w 里放下 n 个字（每个字按 1 个字号宽 + 余量 pad），不超过 max */
export const sizeFor = (s: string, w: number, max: number, pad = 0.4): number => Math.max(max * 0.25, Math.min(max, w / (Array.from(plainOf(s)).length + pad)))
/** 第 i 个元素（共 n 个）的入场进度：总进度 p 里按读的顺序错开 */
export const stagger = (p: number, i: number, n: number, span = 0.14): number => c01(p * (1 + n * span) - i * span)
/** 画一处字：先按画面宽收字号（不出画），再交给笔（笔会在偏亮的画面上自己加淡阴影） */
export function word(c: Ctx, k: Ctx2, s: string, x: number, y: number, size: number, o: ChipOpt): { w: number; size: number } {
  const sz = fitSize(c, k, s, x, y, size, o)
  const b = k.pen.chip(c, s, x, y, sz, o)
  return { w: b.w, size: sz }
}
/** 量一处字多宽（在空裁剪区里试画，不出像素） */
export function measure(c: Ctx, k: { pen: Ctx2['pen'] }, s: string, size: number, o: ChipOpt): number {
  c.save(); c.beginPath(); c.rect(0, 0, 0, 0); c.clip()
  const w = k.pen.chip(c, s, 0, 0, size, { ...o, align: 'left' }).w
  c.restore()
  return w
}
/** 头（连头发）左右两条边：头锁在正中时头顶那一排字要绕开这一段，不然中间那个词整个藏在头后面 */
export const headSpan = (k: Ctx2): [number, number] => (tall(k) ? [k.W - k.S * 0.06, k.W - k.S * 0.06] : [k.head.x - k.head.w * 0.3, k.head.x + k.head.w * 1.3])
/* 竖屏头顶那排在头上面，不用绕开头：「头的左边」一直到画面右边距（终端那几种靠左敲满整行、求和整组靠左） */
/**
 * 头顶一排（字、箭头）绕开头：前几个靠在头的左边、后几个靠在头的右边，两边尽量一样宽；
 * ws 是每一项的宽（画布像素），返回每一项的中心 x；放不下返回 null（调用方把字号缩小再试）。
 */
export function rowAround(k: Ctx2, ws: number[], gap: number): number[] | null {
  if (tall(k)) {
    // 竖屏：头顶那排在头上面，不用绕开头，整排居中；项之间至少留半个字的空（拆成单字时 gap 是 0）
    const g = Math.max(gap, ws.length > 1 ? Math.min(...ws) * 0.12 : 0)
    const total = ws.reduce((a, x) => a + x, 0) + g * Math.max(0, ws.length - 1)
    if (total > k.W - k.S * 0.1) return null
    const xs: number[] = []
    let x = (k.W - total) / 2
    ws.forEach((w) => { xs.push(x + w / 2); x += w + g })
    return xs
  }
  const [hx0, hx1] = headSpan(k)
  const m = k.S * 0.05
  const roomL = hx0 - m
  const roomR = k.W - m - hx1
  const sum = (a: number[]): number => a.reduce((s, x) => s + x, 0) + gap * Math.max(0, a.length - 1)
  let best: number[] | null = null
  let bestD = Infinity
  for (let j = 0; j <= ws.length; j++) {
    const L0 = ws.slice(0, j)
    const R0 = ws.slice(j)
    const wl = sum(L0)
    const wr = sum(R0)
    if (wl > roomL || wr > roomR) continue
    const d = Math.abs(wl - wr)
    if (d >= bestD) continue
    bestD = d
    const xs: number[] = []
    let x = hx0 - wl
    L0.forEach((w) => { xs.push(x + w / 2); x += w + gap })
    x = hx1
    R0.forEach((w) => { xs.push(x + w / 2); x += w + gap })
    best = xs
  }
  return best
}
/**
 * 头顶一行字拆成单字、绕开头排（左边几个、右边几个，左右尽量一样宽），放不下就缩字号（风格13–15 的招牌、片名、跑马灯这类）。
 * 返回每个字中心的 x、最后的字号，和右边那组从第几个字开始（cut；全在一边时等于字数）
 */
export function charsAround(k: Ctx2, s: string, size: number, track = 0.08): { ch: string[]; xs: number[]; sz: number; cut: number } {
  const ch = Array.from(s)
  let sz = size
  let xs: number[] | null = null
  for (let i = 0; i < 10 && !xs; i++) { xs = rowAround(k, ch.map((x) => estW(x, sz) + sz * track), 0); if (!xs) sz *= 0.85 }
  const at = xs ?? ch.map((_, i) => k.W * ((i + 0.5) / Math.max(1, ch.length)))
  const hx = (headSpan(k)[0] + headSpan(k)[1]) / 2
  const cut = at.findIndex((x) => x > hx)
  return { ch, xs: at, sz, cut: cut < 0 || tall(k) ? ch.length : cut }
}
/** 一个字（CJK 按 1 个字号、西文 / 符号按 0.6 个）估宽 */
export const estW = (s: string, size: number): number => Array.from(plainOf(s)).reduce((a, ch) => a + (/[\u0000-\u024f→↓↗↘⟶↻↩|>=()[\]{}"',.;:!?-]/.test(ch) ? 0.62 : 1.02), 0) * size
/** 头顶那几种（人后）：画出来的每一层都放到人后（抠像时被头挡住），关键词 at = behind、并列词 zone = behind 时用 */
export const allBehind = (draw: (k: Ctx2, w: string[], p: number, q: number, t: number) => Placed2[]) => (k: Ctx2, w: string[], p: number, q: number, t: number): Placed2[] => (tall(k) ? draw(k, w, p, q, t) : draw(k, w, p, q, t).map((x) => ({ ...x, behind: true })))
/** 竖屏（高比宽大 15% 以上，9:16、3:4、4:5）：头锁在正中以后两边只剩窄条，字改放头顶上方和胸前（2026-12-13 用户）；头顶那几种在头上面，不再画到人后 */
export const tall = (k: { W: number; H: number }): boolean => k.H > k.W * 1.15
/**
 * 头顶那一排的中线：横屏 / 方屏 = 原来的 max(a, b)（a 按地方、b 贴着头顶）；
 * 竖屏头顶上面是一整块空地，按地方放（a），整块往下挪四分之一，靠近头一点，不贴在画面上沿
 */
export const topY = (k: Ctx2, a: number, b: number): number => {
  if (!tall(k)) return Math.max(a, b)
  const z = zonesOf(k).top
  return a + z.h * 0.25
}
/** 画在人前 / 人后的一层 */
export const front = (draw: (c: Ctx) => void): Placed2 => ({ behind: false, draw })
export const behind = (draw: (c: Ctx) => void): Placed2 => ({ behind: true, draw })
/** 字幕：拆出 **重点词**（没有标就没有） */
export function subParts(text: string): { plain: string; key: string; before: string; after: string } {
  const m = marks(text)
  const i = m.findIndex((x) => x.acc)
  const plain = plainOf(text)
  if (i < 0) return { plain, key: '', before: plain, after: '' }
  return { plain, key: m[i]!.t, before: m.slice(0, i).map((x) => x.t).join(''), after: m.slice(i + 1).map((x) => x.t).join('') }
}
/** 字幕字号：基础字号按画幅，整句宽超过 maxW 时收 */
export function subSize(c: Ctx, o: { W: number; H: number; S: number; pen: { chip: (c: Ctx, s: string, x: number, y: number, size: number, o: ChipOpt) => { w: number } }; scale: number }, s: string, maxW: number, opt: ChipOpt, k = 1): number {
  const base = o.S * (o.H > o.W ? 0.056 : 0.048) * o.scale * k
  c.save(); c.beginPath(); c.rect(0, 0, 0, 0); c.clip()
  const w = o.pen.chip(c, s, 0, 0, base, opt).w
  c.restore()
  return w > maxW ? base * clamp(maxW / w, 0.35, 1) : base
}

/** 给几种竖着叠的并列词标上「竖屏改一排」（见 TallRow） */
export const tallRows = (rows: Record<string, TallRow>, list: ListSpec2[]): ListSpec2[] => list.map((x) => (rows[x.id] ? { ...x, tallRow: rows[x.id] } : x))
