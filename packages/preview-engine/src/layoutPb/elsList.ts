/**
 * 排版元件 · 行列表（P13–P15 三张图里反复出现的那几种）：
 * - markRows：一列「标记 + 标题 + 说明」——标记是实心编号圆 / 描边编号圈 / 方框勾 / 实心方框勾 / 裸勾 / 线稿图标 /
 *   圆圈图标 / 圆底图标 / 小圆点，可以每行垫一张卡、行间画分隔线；
 * - capsAt：一排格子下面各写两行居中小字（可带一个小图标）。
 * 约定同 els.ts：尺寸单位 g.u、位置像素、k = 出现进度（缩略图 / 静帧恒 1）。
 */
import { TAU, clamp, rrSub } from '../stickerPack/kit'
import { type G, type Ico, type TS, FONT, WHITE, eb, fillIt, ico, line, noShadow, softShadow, strokeIt, sub } from './els'
import { stag } from './elsUi'

export type MarkKind = 'num' | 'ring' | 'box' | 'boxFill' | 'tick' | 'icon' | 'iconRing' | 'iconDisc' | 'dot' | 'none'

export type MarkRowsOpt = {
  /** 行距（像素） */
  gap: number
  mark: MarkKind
  /** 标记半径（单位；方框是半边长） */
  r: number
  /** 标记主色：编号圆底 / 圈 / 框 / 勾 / 图标线 / 圆底 */
  col: string
  /** 标记里的字 / 勾 / 图标颜色（实心编号圆、实心方框、圆底图标） */
  fg?: string
  /** 标记线宽（单位，默认 r 的 0.14） */
  lw?: number
  /** 每行的标记主色（彩色编号圆），不写用 col */
  cols?: string[]
  /** 编号字号（单位，默认 r） */
  numSize?: number
  numWt?: number
  /** 编号 01（默认）还是 1 */
  pad?: boolean
  icons?: Ico[]
  /** 图标半径（单位，默认 r 的 0.55；icon 不带圈时默认 r） */
  iconR?: number
  /** 字的左边离标记中心（单位） */
  tx: number
  head: TS
  sub?: TS
  /** 标题 / 说明中线离行中线（单位）；没说明时标题落在行中线 */
  headDy?: number
  subDy?: number
  /** 标记中心离行中线（单位，默认 0：标记和卡片一起居中） */
  markDy?: number
  /** 实心圆标记（编号圆 / 圆底图标）带一点落影：白圆压在浅底上时才看得出圆 */
  markLift?: boolean
  /** 行间分隔线：[左端, 右端（都是离标记中心，单位）, 颜色] */
  div?: [number, number, string]
  /** 每行垫一张卡：x 卡左边离标记中心、w 宽、h 高、r 圆角（单位），bg 底色 */
  card?: { x: number; w: number; h: number; r: number; bg: string; lift?: boolean; line?: string }
  /** 从哪边滑进来（默认左） */
  from?: 'left' | 'right' | 'none'
}

/** 勾：p0 → 拐点 → 右上（相对标记中心，按 R 缩放） */
function tickPath(c: CanvasRenderingContext2D, R: number, s: number): void {
  c.moveTo(-R * 0.52 * s, R * 0.02 * s)
  c.lineTo(-R * 0.14 * s, R * 0.4 * s)
  c.lineTo(R * 0.58 * s, -R * 0.44 * s)
}

/** 一个标记（编号 / 勾 / 图标），x,y 中心 */
export function markAt(g: G, o: MarkRowsOpt, i: number, x: number, y: number, k = 1): void {
  if (k <= 0 || o.mark === 'none') return
  const c = g.c
  const R = o.r * g.u
  const lw = Math.max(1, (o.lw ?? o.r * 0.14) * g.u)
  const col = o.cols?.length ? o.cols[i % o.cols.length] : o.col
  const fg = o.fg ?? WHITE
  const num = o.pad === false ? String(i + 1) : String(i + 1).padStart(2, '0')
  const icon = o.icons?.length ? o.icons[i % o.icons.length] : 'star'
  const s = eb(k)
  c.save()
  c.translate(x, y)
  c.scale(s, s)
  const numText = (ink: string): void => {
    line(g, num, 0, R * 0.04, { size: o.numSize ?? o.r, family: FONT.en, weight: o.numWt ?? 700, color: ink })
  }
  switch (o.mark) {
    case 'num':
      c.beginPath()
      c.arc(0, 0, R, 0, TAU)
      if (o.markLift) softShadow(g, 0.14, 1.4, 0.35)
      fillIt(c, col)
      noShadow(c)
      numText(fg)
      break
    case 'ring':
      c.beginPath()
      c.arc(0, 0, R, 0, TAU)
      strokeIt(c, col, lw)
      numText(o.fg ?? col)
      break
    case 'box':
      c.beginPath()
      rrSub(c, -R, -R, R * 2, R * 2, R * 0.22)
      strokeIt(c, col, lw)
      c.beginPath()
      tickPath(c, R, 0.86)
      strokeIt(c, col, lw * 1.15)
      break
    case 'boxFill':
      c.beginPath()
      rrSub(c, -R, -R, R * 2, R * 2, R * 0.2)
      fillIt(c, col)
      c.beginPath()
      tickPath(c, R, 0.8)
      strokeIt(c, fg, lw * 1.15)
      break
    case 'tick':
      c.beginPath()
      tickPath(c, R, 1)
      strokeIt(c, col, lw * 1.3)
      break
    case 'icon':
      ico(g, icon, 0, 0, o.iconR ?? o.r, col, o.lw)
      break
    case 'iconRing':
      c.beginPath()
      c.arc(0, 0, R, 0, TAU)
      strokeIt(c, col, lw)
      ico(g, icon, 0, 0, o.iconR ?? o.r * 0.55, col, o.lw)
      break
    case 'iconDisc':
      c.beginPath()
      c.arc(0, 0, R, 0, TAU)
      if (o.markLift) softShadow(g, 0.14, 1.4, 0.35)
      fillIt(c, col)
      noShadow(c)
      ico(g, icon, 0, 0, o.iconR ?? o.r * 0.55, fg, o.lw ? o.lw * 0.9 : undefined)
      break
    case 'dot':
      c.beginPath()
      c.arc(0, 0, R, 0, TAU)
      fillIt(c, col)
      break
  }
  c.restore()
}

/** 一列「标记 + 标题 + 说明」：x = 标记中心，y = 第一行中线（像素），行距 o.gap。逐行滑进来 */
export function markRows(g: G, rows: Array<[string, string]>, x: number, y: number, o: MarkRowsOpt, k = 1): void {
  const c = g.c
  const u = g.u
  const n = rows.length
  rows.forEach(([head, tail], i) => {
    const kk = stag(k, i, n, 0.5)
    if (kk <= 0) return
    const yy = y + i * o.gap
    const dir = o.from === 'right' ? 1 : -1
    const dx = o.from === 'none' ? 0 : dir * (1 - kk) * 4 * u
    c.save()
    c.globalAlpha *= clamp(kk * 1.6, 0, 1)
    c.translate(dx, 0)
    if (o.card) {
      const cd = o.card
      c.beginPath()
      rrSub(c, x + cd.x * u, yy - (cd.h * u) / 2, cd.w * u, cd.h * u, cd.r * u)
      if (cd.lift !== false) softShadow(g, 0.12, 1.6, 0.4)
      fillIt(c, cd.bg)
      noShadow(c)
      if (cd.line) strokeIt(c, cd.line, Math.max(1, 0.18 * u))
    }
    markAt(g, o, i, x, yy + (o.markDy ?? 0) * u, sub(kk, 0, 0.8))
    const hasSub = Boolean(tail) && Boolean(o.sub)
    const tx = x + o.tx * u
    const hy = yy + (hasSub ? o.headDy ?? -o.head.size * 0.58 : 0) * u
    line(g, head, tx, hy, { ...o.head, align: 'left' }, kk)
    if (hasSub && o.sub) line(g, tail, tx, yy + (o.subDy ?? o.head.size * 0.62) * u, { ...o.sub, align: 'left' }, kk)
    c.restore()
    if (o.div && i < n - 1) {
      c.save()
      c.globalAlpha *= kk
      c.beginPath()
      c.moveTo(x + o.div[0] * u, yy + o.gap / 2)
      c.lineTo(x + o.div[1] * u, yy + o.gap / 2)
      strokeIt(c, o.div[2], 1)
      c.restore()
    }
  })
}

export type CapsOpt = {
  head: TS
  sub?: TS
  /** 标题中线离格子下沿（单位） */
  dy: number
  /** 说明中线离格子下沿（单位） */
  subDy?: number
  /** 标题上面的小图标：kinds 每格一个、dy 离格子下沿、r 半径（单位） */
  icon?: { kinds: Ico[]; dy: number; r: number; col: string; lw?: number }
}

/** 一排格子（boxes：每格中心 x、下沿 b，像素）下面各写两行居中小字 */
export function capsAt(g: G, boxes: Array<{ cx: number; b: number; w: number }>, rows: Array<[string, string]>, o: CapsOpt, k = 1): void {
  const u = g.u
  boxes.forEach((q, i) => {
    const kk = stag(k, i, boxes.length, 0.55)
    if (kk <= 0) return
    const [head, tail] = rows[i] ?? ['', '']
    const maxW = q.w * 0.98
    if (o.icon) {
      g.c.save()
      g.c.globalAlpha *= clamp(kk * 1.6, 0, 1)
      ico(g, o.icon.kinds[i % o.icon.kinds.length], q.cx, q.b + o.icon.dy * u, o.icon.r, o.icon.col, o.icon.lw)
      g.c.restore()
    }
    if (head) line(g, head, q.cx, q.b + o.dy * u, { ...o.head, align: 'center', maxW }, kk)
    if (tail && o.sub) line(g, tail, q.cx, q.b + (o.subDy ?? o.dy + o.head.size * 1.3) * u, { ...o.sub, align: 'center', maxW }, kk)
  })
}
