/**
 * 像素卡片的版式：每种版式是一棵「切分树」，这一段没有的块（没关键词 / 没素材 / 没 MG…）从树上删掉，
 * 剩下的块按权重把空出来的地方分掉——块随配音内容自动长大缩小，大卡里不留空。
 *
 * 写法：[ ... ] 一行左右排，( ... ) 一列上下排，字母后的数字是权重（不写 = 1）；竖屏用「上 ~ 下」两棵树，中间是字幕带。
 *   H 主画面   K 关键词   E 重点词   L 并列词   P 素材   G MG 演示   N 本期进度（内容少时才出，填空）
 * 字幕块 C 和标题横幅 T 不在树里：位置固定（16:9 / 4:3 / 1:1 / 3:4 在大卡底部，9:16 在离底部约 1/3），换版式也不动。
 * c01–c20 = 主画面是大块；m01–m20 = 主画面缩成小窗。
 */
import { editorCaptionRange, isShortVideoPortrait } from './subtitleLayout'
import type { Box } from './pixelKit'
import type { PxRole } from './pixelThemes'

export type PxLayout = { id: string; name: string; kind: 'card' | 'mini'; land: string; port: string }
const L = (id: string, name: string, land: string, port: string): PxLayout => ({ id, name, kind: id.startsWith('m') ? 'mini' : 'card', land, port })

export const PX_LAYOUTS: PxLayout[] = [
  L('c01', '参考图同款：左主画面 · 右侧词 / 并列 / 素材 / 演示', '[H1.25 ([K E] L P G N)1.5]', '(H2.2 [K E]1) ~ (L G P N)'),
  L('c02', '右主画面 · 左侧四层', '[([K E] L P G N)1.5 H1.25]', '(H2 [E K]1) ~ ([G P] L0.6 N0.6)'),
  L('c03', '主画面 + 右上词块 · 底排素材和演示', '([H1.6 ([K E] L N)1]2 [P G]1)', '([E K]0.6 H2.2) ~ (G [L P] N)'),
  L('c04', '三栏：主画面 · 词 · 演示素材', '[H1.8 (E K L N)1 (G P)1.1]', '(H2 [K L]0.9) ~ ([G E] P N)'),
  L('c05', '顶部词条 · 主画面 + 右栏', '([E K]0.6 [H1.5 (L G P N)1]2.2)', '([H2 (E K)1]) ~ ([L P] G N)'),
  L('c06', '主画面居中 · 两侧分栏', '[(E K L)1 H1.8 (G P N)1]', '(E0.6 H2.2) ~ ([K L] [G P] N)'),
  L('c07', '主画面 + 右栏演示 · 底排三词', '([H2 (G P N)1]2 [K E L]0.7)', '(H2.2 G1.2) ~ ([E K] [L P] N)'),
  L('c08', '左主画面 · 右侧词 / 演示素材 / 并列', '[H1.4 ([E K]1 [G P]1.4 L0.7 N0.6)1.6]', '([H1.8 (K E L)1]) ~ ([G P] N)'),
  L('c09', '顶部三词 · 演示 | 主画面 | 素材', '([K L E]0.6 [G1 H1.8 P1]2 N0.4)', '(H2 [E G]1.1) ~ ([K L P] N)'),
  L('c10', '主画面 + 下方词 · 右栏演示', '[(H2 [K E]0.7)1.5 (G P L N)1]', '(H2.4 [K E L]0.8) ~ ([G P]1.4 N0.6)'),
  L('c11', '左主画面 · 右上演示素材 · 右下词', '[H1.3 ([G P]1.3 [E (K L N)]1)1.6]', '(H2 [P G]1.1) ~ (E [K L] N)'),
  L('c12', '主画面 + 右上两词 · 底排并列演示素材', '([H1.7 (E K N)0.9]1.6 [L G P]1)', '([E K]0.6 H2 L0.5) ~ ([G P] N)'),
  L('c13', '主画面居中 · 左演示素材 · 右三词', '[(G P N)1.1 H1.6 (E K L)0.8]', '(H2 [E (K L)]1) ~ (G1.3 P1 N0.6)'),
  L('c14', '左主画面 · 右上重点和演示 · 右下三格', '[H1.5 ([E G]1.4 [K L P]1 N0.5)1.5]', '(H2.2 [E K]0.8) ~ ([G1.3 (L P)1] N0.6)'),
  L('c15', '顶部演示和重点 · 主画面 + 右栏', '([G E]1 [H2 (P K L N)1]1.8)', '([H1.6 (E G)1]) ~ ([K L] P N)'),
  L('c16', '主画面 + 下方并列 · 右栏四层', '[(H1.8 L0.5)1.4 (E K G P N)1.2]', '(H2.2 E0.7) ~ ([K G] [L P] N)'),
  L('c17', '主画面 · 演示 · 重点三栏 · 底排三格', '([H1.6 G1.2 E0.8]1.6 [K L P N]0.8)', '(H2 [G1.3 E1]1.1) ~ ([K L P] N)'),
  L('c18', '左栏两词 · 主画面 + 底排三格', '[(E K N)0.9 (H2 [L P G]0.9)1.8]', '([K E]0.5 H2.2 L0.45) ~ ([G P] N)'),
  L('c19', '左主画面 · 右侧重点 / 双词 / 素材演示', '[H1.4 (E [K L] [P G]1.4 N0.5)1.5]', '(H2.1 [P E K]0.9) ~ (G [L N])'),
  L('c20', '顶部三词 · 素材 | 主画面 | 演示', '([E0.8 K1 L1.2]0.55 [P1 H1.8 G1.1]1.8 N0.35)', '([H1.5 (E K L)1]) ~ (G P N)'),
  L('m01', '左上小窗 + 进度 · 右侧四层', '[(H1 N0.9)0.9 ([K E] L P G)2]', '([H1 (E K)1.4]0.8 G1.6) ~ (L P N)'),
  L('m02', '左侧词和演示 · 右上小窗 + 素材', '[([K E] L G)2 (H1 P1.2 N0.8)0.9]', '(G1.6 [H1 (E K L)1.4]0.9) ~ (P N)'),
  L('m03', '顶排小窗和两词 · 下排大演示', '([H0.8 E1 K1]0.8 [G1.6 (L P N)1]1.8)', '([(E K)1.4 H1]0.8 [G P]1.4) ~ (L N)'),
  L('m04', '左侧大演示 + 词 · 右侧小窗', '[(G2 [K L])2 (H1 E0.8 P1 N0.7)1]', '([H1 E1.5]0.7 G2) ~ ([K L] P N)'),
  L('m05', '演示 + 右上小窗 · 底排四格', '([G1.5 H0.7]1.5 [E K L P N]1)', '(G2 [K H1 E]0.8) ~ ([L P] N)'),
  L('m06', '左栏重点 / 小窗 / 关键词 · 右侧演示', '[(E H1.3 K N)0.9 (G1.5 [L P])2]', '([P G]1.3 [H1 (E K)1.4]1) ~ (L N)'),
  L('m07', '顶排三词 · 素材 | 演示 | 小窗', '([K E L]0.7 [P1.2 G1.6 (H0.8 N0.6)0.8]1.6)', '([H1 G2]1.2 [E K L]0.6) ~ (P N)'),
  L('m08', '左侧素材 + 词 · 右侧小窗 / 演示 / 重点', '[(P1.4 [K L])1.6 (H1 G1.3 E0.6 N0.5)1.2]', '(E0.5 [G1.6 (H1 K1)1]1.6) ~ ([L P] N)'),
  L('m09', '三栏：小窗 + 词 · 演示 · 并列素材', '[(H1 [K E] N0.7)1 G2 (L P)1]', '([H1 (K L)1.3]0.8 [E G]1.4) ~ (P N)'),
  L('m10', '演示 + 右上小窗重点 · 底排三格', '([G2 (H1 E0.7 N0.6)0.9]1.7 [K L P]0.8)', '(G1.8 [L H1]0.8) ~ ([E K] P N)'),
  L('m11', '演示素材 · 三词 · 右侧小窗', '[(G1.3 P1)1.5 (E K L)1 (H1 N1)0.75]', '([E H1]0.7 G1.6 [K L]0.5) ~ (P N)'),
  L('m12', '顶排重点 + 小窗 · 下排演示素材词', '([E2 H1]0.9 [G1.5 P1 (K L N)1]1.6)', '([G2 (H1 E1)1]1.6) ~ ([K L] P N)'),
  L('m13', '左栏小窗和并列 · 中间重点演示 · 右栏词素材', '[(H1.2 L1 N0.6)1 (E0.7 G2)2 (K P)0.9]', '([H1 P1.6]0.9 [G E]1.2) ~ (K L N)'),
  L('m14', '上排素材 | 演示 | 小窗 · 下排三词', '([P1 G1.5 (H0.8 N0.6)0.8]1.4 [E1 K1 L1.4]0.75)', '(G1.7 [E K H1]0.8) ~ (L P N)'),
  L('m15', '左侧演示 + 双词 · 右栏小窗 / 并列 / 素材', '[(G1.4 [E K])2 (H1 L1 P1.2 N0.6)1]', '([H1 (E K L)1.6]0.9 [P G]1.2) ~ (N)'),
  L('m16', '顶排小窗和双词 · 下排并列 | 演示 | 素材', '([H1 K1 E1.2]0.7 [L0.7 G2 (P N)1.2]1.7)', '([(G1.5 E1) H1]1.5) ~ ([K L] P N)'),
  L('m17', '左栏小窗 + 素材 · 右侧重点 / 双词 / 演示', '[(H1 P1 N0.6)0.9 (E [K L] G2)2]', '([K H1 L]0.8 G1.6) ~ (E P N)'),
  L('m18', '演示 + 右上小窗双词 · 底排并列素材', '([G1.4 [H1 (E K N)1.2]1]1.6 [L P]0.7)', '([H1 G2.2]1.4 E0.5) ~ ([K L P] N)'),
  L('m19', '左栏三词 · 右侧演示 + 素材小窗', '[(K E L N)0.9 (G1.6 [P H0.9])2]', '(G1.6 [H1 (P E)1.4]1) ~ ([K L] N)'),
  L('m20', '顶排三词 · 小窗 | 演示 | 素材', '([E K L]0.6 [(H0.8 N0.6)0.8 G1.7 P1]1.8)', '([E K]0.5 [H1 G2]1.4) ~ (L P N)')
]
export const PX_LAYOUT_BY_ID = new Map(PX_LAYOUTS.map((l) => [l.id, l]))
export const PX_CARD_IDS = PX_LAYOUTS.filter((l) => l.kind === 'card').map((l) => l.id)
export const PX_MINI_IDS = PX_LAYOUTS.filter((l) => l.kind === 'mini').map((l) => l.id)

// ── 切分树 ──────────────────────────────────────────────────────────────
type Node = { kind: 'leaf'; role: PxRole; w: number } | { kind: 'row' | 'col'; kids: Node[]; w: number }
function parse(src: string): Node {
  let i = 0
  const s = src.replace(/\s+/g, ' ').trim()
  const num = (): number => {
    const m = /^[0-9]*\.?[0-9]+/.exec(s.slice(i))
    if (!m) return 1
    i += m[0].length
    return Number(m[0])
  }
  const node = (): Node => {
    while (s[i] === ' ') i += 1
    const ch = s[i]
    if (ch === '[' || ch === '(') {
      const close = ch === '[' ? ']' : ')'
      i += 1
      const kids: Node[] = []
      for (;;) {
        while (s[i] === ' ') i += 1
        if (s[i] === close || i >= s.length) break
        kids.push(node())
      }
      i += 1
      return { kind: ch === '[' ? 'row' : 'col', kids, w: num() }
    }
    i += 1
    return { kind: 'leaf', role: ch as PxRole, w: num() }
  }
  return node()
}
const TREE_CACHE = new Map<string, Node>()
const tree = (src: string): Node => {
  let t = TREE_CACHE.get(src)
  if (!t) {
    t = parse(src)
    TREE_CACHE.set(src, t)
  }
  return t
}
/** 演示和素材要看得清：在树里的权重放大一点，本期进度（填空用）缩小一点 */
const BOOST: Partial<Record<PxRole, number>> = { G: 1.45, P: 1.15, N: 0.75 }
function prune(n: Node, has: (r: PxRole) => boolean): Node | null {
  if (n.kind === 'leaf') return has(n.role) ? { ...n, w: n.w * (BOOST[n.role] ?? 1) } : null
  const kids = n.kids.map((k) => prune(k, has)).filter(Boolean) as Node[]
  if (!kids.length) return null
  if (kids.length === 1) return { ...kids[0]!, w: n.w }
  return { ...n, kids }
}
function leaves(n: Node | null, out: PxRole[] = []): PxRole[] {
  if (!n) return out
  if (n.kind === 'leaf') out.push(n.role)
  else n.kids.forEach((k) => leaves(k, out))
  return out
}
function place(n: Node, b: Box, gap: number, out: Partial<Record<PxRole, Box>>): void {
  if (n.kind === 'leaf') {
    out[n.role] = b
    return
  }
  const sum = n.kids.reduce((a, k) => a + k.w, 0) || 1
  const len = (n.kind === 'row' ? b.w : b.h) - gap * (n.kids.length - 1)
  let at = n.kind === 'row' ? b.x : b.y
  for (const k of n.kids) {
    const s = (len * k.w) / sum
    place(k, n.kind === 'row' ? { x: at, y: b.y, w: s, h: b.h } : { x: b.x, y: at, w: b.w, h: s }, gap, out)
    at += s + gap
  }
}

// ── 大卡里的固定区域 ────────────────────────────────────────────────────
export type PxFrame = {
  W: number
  H: number
  S: number
  p: number
  /** 竖屏短视频（9:16）：字幕在离底部约 1/3，上下两层内容 */
  portrait: boolean
  /** 横屏表（宽 ≥ 1.25） */
  land: boolean
  gap: number
  card: Box
  banner: Box
  content: Box
  cap: Box
  upper: Box
  lower: Box | null
}
/** 大卡、标题横幅、内容区、字幕块的位置；inset = 外框留给页签 / 书签的额外边距（格） */
export function pxFrame(W: number, H: number, p: number, o: { capH?: number; cardInset?: number; bannerH?: number } = {}): PxFrame {
  const S = Math.min(W, H)
  const portrait = isShortVideoPortrait(W / H)
  const land = W / H >= 1.25
  const gap = Math.max(p * 3, Math.round((S * 0.027) / p) * p)
  const mx = W * (portrait ? 0.035 : 0.03) + (o.cardInset ?? 0) * p
  const top = H * (portrait ? 0.07 : land ? 0.115 : 0.09)
  const bottom = H * (portrait ? 0.965 : 0.975)
  const card: Box = { x: mx, y: top, w: W - mx * 2, h: bottom - top }
  const bh = S * (o.bannerH ?? (portrait ? 0.085 : 0.095))
  const bw = Math.min(card.w * (portrait ? 0.9 : 0.6), S * (portrait ? 0.95 : 1.15))
  const banner: Box = { x: W / 2 - bw / 2, y: top - bh * 0.55, w: bw, h: bh }
  const pad = Math.max(p * 4, S * 0.022)
  const content: Box = { x: card.x + pad, y: banner.y + banner.h + gap * 0.9, w: card.w - pad * 2, h: card.y + card.h - pad - (banner.y + banner.h + gap * 0.9) }
  const [c0, c1] = editorCaptionRange(W / H)
  const ch = S * (o.capH ?? (portrait ? 0.1 : 0.085))
  let cy = ((c0 + c1) / 2) * H
  // 横屏字幕带在底部：字幕块不出内容区
  if (cy + ch / 2 > content.y + content.h) cy = content.y + content.h - ch / 2
  const cap: Box = { x: content.x, y: cy - ch / 2, w: content.w, h: ch }
  const upper: Box = { x: content.x, y: content.y, w: content.w, h: cap.y - gap - content.y }
  const ly = cap.y + cap.h + gap
  const lh = content.y + content.h - ly
  const lower: Box | null = lh > S * 0.1 ? { x: content.x, y: ly, w: content.w, h: lh } : null
  return { W, H, S, p, portrait, land, gap, card, banner, content, cap, upper, lower }
}

/** 块太小就去掉的顺序（N 最先） */
const DROP: PxRole[] = ['N', 'K', 'L', 'E', 'P', 'G']
/** 9:16 字幕下面那层空着时，从上面挪一块下来的顺序 */
const MOVE: PxRole[] = ['G', 'P', 'L', 'E', 'K', 'N']
export type PxGeom = { boxes: Partial<Record<PxRole, Box>>; fr: PxFrame; layout: PxLayout; dropped: PxRole[] }
const GEOM_CACHE = new Map<string, PxGeom>()

/** 一种版式在这一段的块：present = 这一段有的块 */
export function pxGeom(id: string, fr: PxFrame, present: ReadonlySet<PxRole>): PxGeom {
  const key = `${id}|${fr.W}x${fr.H}|${[...present].sort().join('')}`
  const hit = GEOM_CACHE.get(key)
  if (hit) return hit
  const lay = PX_LAYOUT_BY_ID.get(id) ?? PX_LAYOUTS[0]!
  const has = new Set(present)
  const dropped: PxRole[] = []
  let boxes: Partial<Record<PxRole, Box>> = {}
  for (let round = 0; round < 7; round += 1) {
    boxes = solve(lay, fr, has)
    const small = DROP.find((r) => {
      const b = boxes[r]
      if (!b) return false
      const big = r === 'P' || r === 'G'
      return b.w < fr.S * (big ? 0.2 : 0.13) || b.h < fr.S * (big ? 0.12 : 0.075)
    })
    if (!small) break
    has.delete(small)
    dropped.push(small)
  }
  const g: PxGeom = { boxes, fr, layout: lay, dropped }
  if (GEOM_CACHE.size > 600) GEOM_CACHE.clear()
  GEOM_CACHE.set(key, g)
  return g
}
function solve(lay: PxLayout, fr: PxFrame, has: Set<PxRole>): Partial<Record<PxRole, Box>> {
  const out: Partial<Record<PxRole, Box>> = {}
  const ok = (r: PxRole): boolean => has.has(r)
  if (fr.land) {
    const t = prune(tree(lay.land), ok)
    if (t) place(t, fr.upper, fr.gap, out)
    return out
  }
  const [up, lo] = lay.port.split('~').map((s) => s.trim()) as [string, string]
  let upper = prune(tree(up), ok)
  let lower = prune(tree(lo ?? ''), ok)
  if (!fr.lower) {
    // 3:4 / 1:1 / 4:5：字幕在底部，两棵树上下合成一列
    const both = [upper, lower].filter(Boolean) as Node[]
    if (both.length === 2) place({ kind: 'col', kids: [{ ...both[0]!, w: 2.1 }, { ...both[1]!, w: 1 }], w: 1 }, fr.upper, fr.gap, out)
    else if (both[0]) place(both[0], fr.upper, fr.gap, out)
    return out
  }
  if (!lower) {
    const up0 = leaves(upper)
    const mv = MOVE.find((r) => up0.includes(r))
    if (mv) {
      upper = prune(tree(up), (r) => ok(r) && r !== mv)
      lower = { kind: 'leaf', role: mv, w: 1 }
    }
  }
  if (upper) place(upper, fr.upper, fr.gap, out)
  if (lower) place(lower, fr.lower, fr.gap, out)
  return out
}

/** 不写版式时按内容挑：内容块 ≤ 2 个用主画面大块（c），有素材 + 演示或 4 块以上用小窗（m）；i = 第几段 */
export function pxAutoLayout(present: ReadonlySet<PxRole>, i: number, prev?: string): string {
  const n = (['K', 'E', 'L', 'P', 'G'] as PxRole[]).filter((r) => present.has(r)).length
  const mini = n >= 4 || (present.has('P') && present.has('G')) || (n === 3 && i % 2 === 1)
  const ids = mini ? PX_MINI_IDS : PX_CARD_IDS
  let id = ids[(i * 7 + 3) % ids.length]!
  if (id === prev) id = ids[(i * 7 + 4) % ids.length]!
  return id
}

/**
 * 通用切分：一棵树（写法同上），放进 b 里，has = 这一段有哪几块。风格12–15 各自的版式表用它（没有的块删掉，剩下的按权重长大）。
 */
export function solveTree(src: string, b: Box, has: (r: PxRole) => boolean, gap: number): Partial<Record<PxRole, Box>> {
  const out: Partial<Record<PxRole, Box>> = {}
  const t = prune(tree(src), has)
  if (t) place(t, b, gap, out)
  return out
}
