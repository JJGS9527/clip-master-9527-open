/**
 * 排版元件 · 列表与界面：打勾清单、问题 / 编号 / 图标胶囊列、日程、时间轴、步骤卡、卖点卡、VS、
 * 互动栏、REC 取景框、声波、播放条、音乐播放器、故事进度条、聊天界面、LOADING、图标栏、分页点、色卡……
 * 约定同 els.ts（尺寸单位 g.u、位置像素、k = 出现进度）。
 */
import { F, TAU, clamp, rrSub } from '../stickerPack/kit'
import {
  type G,
  type Ico,
  type Solid,
  INK,
  WHITE,
  YELLOW,
  brushBlock,
  eb,
  eo,
  fillIt,
  hash,
  ico,
  icoBadge,
  line,
  noShadow,
  phase,
  pill,
  softShadow,
  solid,
  strokeIt,
  sub,
  textW,
  type TS
} from './els'

/** 第 i 条（共 n 条）的出现进度：依次错开 */
export function stag(k: number, i: number, n: number, span = 0.55): number {
  const step = n > 1 ? (1 - span) / (n - 1) : 0
  return eo(sub(k, i * step, i * step + span))
}

// ═══════════════════════════════════════════════════════════════════
// 清单 / 列表
// ═══════════════════════════════════════════════════════════════════

export type ChecksOpt = TS & {
  /** tick 裸勾 / box 方框勾 / circle 实心圆勾 / ring 空心圆勾 / dot 圆点 */
  mark?: 'tick' | 'box' | 'circle' | 'ring' | 'dot' | 'fill'
  tick?: string
  /** circle / fill 这种实心底上的勾的颜色（默认白） */
  tickInk?: string
  /** 行距（字号倍数） */
  gap?: number
  /** 每条下面一行小字说明（两行式清单：「整理清单 / 明确目标」） */
  subs?: string[]
  subInk?: string
  /** 勾 / 框 / 圆相对字号的放大倍数（默认 1：大圆勾配小字时用） */
  markScale?: number
  /** box / ring 外框的颜色（默认跟字同色；黄框黄勾白字那种） */
  markInk?: string
  /** 说明小字相对字号（默认 0.74；参考图里两行一样大时写 1） */
  subK?: number
  /** 说明小字字重（默认 500） */
  subWt?: number
  /** box / ring 外框线宽（勾号大小倍数，默认 0.09） */
  boxW?: number
  /** box 圆角（勾号大小倍数，默认 0.16） */
  boxR?: number
  /** box 里的勾画大、长笔出框到右上角外（参考 P1-15「☑」那种手写勾） */
  tickOut?: boolean
  /** 字的左边离勾左边多远（字号倍数；默认 = 勾宽 + 0.49） */
  textX?: number
}

/** 打勾清单：x = 勾的左边，y = 第一行中线。逐条打勾、字跟着写出。返回总高 */
export function checks(g: G, items: string[], x: number, y: number, o: ChecksOpt, k = 1): number {
  const c = g.c
  const S = o.size * g.u
  const M = S * (o.markScale ?? 1)
  const gap = (o.gap ?? 1.65) * S
  const mark = o.mark ?? 'tick'
  const tick = o.tick ?? YELLOW
  const tx = o.textX !== undefined ? x + o.textX * S : x + M * 0.96 + S * 0.49
  const out = mark === 'box' && o.tickOut === true
  items.forEach((item, i) => {
    const kk = stag(k, i, items.length, 0.5)
    if (kk <= 0) return
    const sub2 = o.subs?.[i]
    if (sub2) line(g, sub2, tx, y + i * gap + S * 0.62, { ...o, size: o.size * (o.subK ?? 0.74), weight: o.subWt ?? 500, color: o.subInk ?? o.color, align: 'left' }, kk)
    const yy = y + i * gap - (sub2 ? S * 0.5 : 0)
    const mx = x + M * 0.45
    c.save()
    const solidMark = mark === 'circle' || mark === 'fill'
    if (mark === 'box' || mark === 'ring' || solidMark) {
      c.beginPath()
      if (mark === 'box' || mark === 'fill') rrSub(c, x, yy - M * 0.48, M * 0.96, M * 0.96, M * (o.boxR ?? 0.16))
      else c.arc(mx, yy, M * 0.5, 0, TAU)
      if (solidMark) fillIt(c, tick)
      else strokeIt(c, o.markInk ?? o.color ?? WHITE, Math.max(1, M * (o.boxW ?? 0.09)))
    }
    if (mark === 'dot') {
      c.beginPath()
      c.arc(mx, yy, M * 0.2, 0, TAU)
      fillIt(c, tick)
    } else {
      const tk = clamp(kk * 1.6, 0, 1)
      const sc = mark === 'tick' ? 1 : 0.62
      // 出框勾：左中起笔、落到框底中间、长笔甩出右上角
      const p0: [number, number] = out ? [x + M * 0.14, yy - M * 0.06] : [mx - M * 0.36 * sc, yy - M * 0.02 * sc]
      const p1: [number, number] = out ? [x + M * 0.47, yy + M * 0.27] : [mx - M * 0.08 * sc, yy + M * 0.3 * sc]
      const p2: [number, number] = out ? [x + M * 1.12, yy - M * 0.62] : [mx + M * 0.46 * sc, yy - M * 0.42 * sc]
      c.beginPath()
      c.moveTo(p0[0], p0[1])
      const a = Math.min(1, tk * 2)
      c.lineTo(p0[0] + (p1[0] - p0[0]) * a, p0[1] + (p1[1] - p0[1]) * a)
      if (tk > 0.5) {
        const b = (tk - 0.5) * 2
        c.lineTo(p1[0] + (p2[0] - p1[0]) * b, p1[1] + (p2[1] - p1[1]) * b)
      }
      if (mark === 'tick' && o.shadow) {
        c.shadowColor = o.shadow
        c.shadowBlur = M * 0.25
      }
      strokeIt(c, solidMark ? o.tickInk ?? WHITE : tick, M * (mark === 'tick' ? 0.17 : out ? 0.12 : 0.13))
    }
    c.restore()
    line(g, item, tx, yy, { ...o, align: 'left' }, kk)
  })
  return items.length * gap
}

export type PillsOpt = TS & {
  /** 胶囊宽（单位）；不写 = 按字长 */
  w?: number
  /** 胶囊高（字号倍数） */
  h?: number
  bg?: string
  /** 左侧徽标：q 圆底 Q / num 圆底序号 / icon 圆底图标 / dot 小圆点 / none */
  badge?: 'q' | 'num' | 'icon' | 'dot' | 'none'
  badgeBg?: string
  badgeFg?: string
  icons?: Ico[]
  /** 每个图标自己的底色（彩色图标清单） */
  iconBgs?: string[]
  /** 行距（单位） */
  gap?: number
  /** 圆角（单位）；不写 = 全圆 */
  radius?: number
  /** 从哪边滑进来 */
  from?: 'left' | 'right'
  outline?: string
  lift?: boolean
  /** 右侧附加小字（如时间） */
  right?: string[]
  rightInk?: string
  /** 徽标圆心离胶囊左边（单位；默认高的一半） */
  badgeX?: number
  /** 徽标半径（单位；默认高的 0.33） */
  badgeR?: number
  /** 徽标里 Q / 序号的字号（单位；默认字号 0.8） */
  badgeSize?: number
  /** 字的左边离胶囊左边（单位；默认紧跟徽标） */
  textX?: number
  /** 字后面的留白（单位；按字长算宽时用，默认字号 1.35） */
  padR?: number
}

/** 胶囊列：x = 胶囊左边（align right 时为右边），y = 第一条中线。返回总高 */
export function pills(g: G, items: string[], x: number, y: number, o: PillsOpt, k = 1): number {
  const c = g.c
  const S = o.size * g.u
  const H = (o.h ?? 2.2) * S
  const gap = o.gap ? o.gap * g.u : H * 1.32
  const badge = o.badge ?? 'none'
  const bw = badge === 'none' ? 0 : badge === 'dot' ? S * 0.9 : H * 0.92
  items.forEach((item, i) => {
    const kk = stag(k, i, items.length, 0.5)
    if (kk <= 0) return
    const tw = textW(g, item, o)
    const rw = o.right?.[i] ? textW(g, o.right[i], { ...o, size: o.size * 0.8, weight: 500 }) + S * 0.8 : 0
    // 字的左边离胶囊左边多远（徽标占的位置 + 一点空）
    const tl = o.textX !== undefined ? o.textX * g.u : badge === 'none' ? S * 0.8 : badge === 'dot' ? S * 1.5 : bw + S * 0.25
    const w = o.w ? o.w * g.u : o.textX !== undefined || o.padR !== undefined ? tl + tw + rw + (o.padR !== undefined ? o.padR * g.u : S * 1.35) : tw + bw + rw + S * 1.6
    const yy = y + i * gap
    const dir = (o.from ?? 'left') === 'left' ? -1 : 1
    const x0 = (o.align === 'right' ? x - w : x) + dir * (1 - kk) * S * 3
    c.save()
    c.globalAlpha *= clamp(kk * 1.6, 0, 1)
    c.beginPath()
    rrSub(c, x0, yy - H / 2, w, H, o.radius === undefined ? H / 2 : Math.min(H / 2, o.radius * g.u))
    if (o.lift !== false) softShadow(g, 0.16, 1.3, 0.35)
    fillIt(c, o.bg ?? WHITE)
    noShadow(c)
    if (o.outline) strokeIt(c, o.outline, Math.max(1, S * 0.07))
    const bx = x0 + (o.badgeX !== undefined ? o.badgeX * g.u : H * 0.5)
    const bg = o.iconBgs?.[i % (o.iconBgs?.length || 1)] ?? o.badgeBg ?? '#3D7BFF'
    if (badge === 'q' || badge === 'num') {
      c.beginPath()
      c.arc(bx, yy, o.badgeR !== undefined ? o.badgeR * g.u : H * 0.33, 0, TAU)
      fillIt(c, bg)
      line(g, badge === 'q' ? 'Q' : String(i + 1), bx, yy + S * 0.03, { size: o.badgeSize ?? o.size * 0.8, family: F.en, weight: 800, color: o.badgeFg ?? WHITE })
    } else if (badge === 'icon') {
      icoBadge(g, o.icons?.[i % (o.icons?.length || 1)] ?? 'star', bx, yy, o.badgeR ?? (H * 0.34) / g.u, bg, o.badgeFg ?? WHITE)
    } else if (badge === 'dot') {
      c.beginPath()
      c.arc(x0 + S * 0.9, yy, S * 0.22, 0, TAU)
      fillIt(c, bg)
    }
    const tx = x0 + tl
    line(g, item, tx, yy + S * 0.02, { ...o, align: 'left', maxW: w - (tx - x0) - rw - S * 0.6, shadow: undefined })
    if (o.right?.[i]) line(g, o.right[i], x0 + w - S * 0.8, yy + S * 0.02, { ...o, size: o.size * 0.8, weight: 500, align: 'right', color: o.rightInk ?? '#7A8090', shadow: undefined })
    c.restore()
  })
  return items.length * gap
}

export type NumRowsOpt = TS & {
  /** circle 深色圆 / badge 方徽 / big 大号数字 */
  style?: 'circle' | 'badge' | 'big'
  numBg?: string
  numFg?: string
  subInk?: string
  /** 行距（单位） */
  gap?: number
  /** 编号格式：01 / 1 */
  pad?: boolean
  /** 白卡底（单位宽；不写不画卡） */
  card?: number
  cardBg?: string
  /** 卡高（单位；默认行距 0.84） */
  cardH?: number
  /** 卡左边到编号圆左边的留白（单位；默认字号 0.5） */
  cardPad?: number
  /** 说明小字相对字号（默认 0.72） */
  subK?: number
  /** 说明小字字重（默认 500） */
  subWt?: number
  /** 标题行和说明行的中线距离（单位；默认字号 1.1） */
  lineGap?: number
  /** 编号圆下面再垫一行很小的字（「STEP」） */
  numSub?: string
}

/** 编号要点（编号 + 标题 + 一行说明）。x = 编号左边，y = 第一条中线。返回总高 */
export function numRows(g: G, rows: Array<[string, string]>, x: number, y: number, o: NumRowsOpt, k = 1): number {
  const c = g.c
  const S = o.size * g.u
  const gap = o.gap ? o.gap * g.u : S * 3
  const lg = o.lineGap ? o.lineGap * g.u : S * 1.1
  const cx0 = x - (o.cardPad !== undefined ? o.cardPad * g.u : S * 0.5)
  const ch = o.cardH ? o.cardH * g.u : gap * 0.84
  rows.forEach(([head, tail], i) => {
    const kk = stag(k, i, rows.length, 0.5)
    if (kk <= 0) return
    const yy = y + i * gap
    const num = o.pad === false ? String(i + 1) : String(i + 1).padStart(2, '0')
    const R = S * 0.95
    c.save()
    c.globalAlpha *= clamp(kk * 1.6, 0, 1)
    if (o.card) {
      c.beginPath()
      rrSub(c, cx0, yy - ch / 2, o.card * g.u, ch, Math.min(S * 0.6, ch * 0.3))
      softShadow(g, 0.16, 1.3, 0.35)
      fillIt(c, o.cardBg ?? WHITE)
      noShadow(c)
    }
    if (o.numSub && o.style !== 'big') line(g, o.numSub, x + R, yy + R + S * 0.42, { size: o.size * 0.34, family: F.en, weight: 700, color: o.subInk ?? o.color ?? INK, ls: 0.08 })
    const sc = eb(kk)
    c.translate(x + R, yy)
    c.scale(sc, sc)
    if (o.style === 'big') {
      line(g, num, 0, 0, { size: o.size * 1.6, family: F.en, weight: 900, color: o.numBg ?? YELLOW, shadow: o.shadow })
    } else {
      c.beginPath()
      if (o.style === 'badge') rrSub(c, -R, -R, R * 2, R * 2, R * 0.35)
      else c.arc(0, 0, R, 0, TAU)
      fillIt(c, o.numBg ?? '#26324A')
      line(g, num, 0, S * 0.04, { size: o.size * 0.85, family: F.en, weight: 800, color: o.numFg ?? WHITE })
    }
    c.restore()
    const tx = x + R * 2 + S * (o.style === 'big' ? 1 : 0.7)
    const maxW = o.card ? cx0 + o.card * g.u - tx - S * 0.5 : o.maxW
    if (tail) {
      line(g, head, tx, yy - lg * 0.436, { ...o, align: 'left', maxW }, kk)
      line(g, tail, tx, yy + lg * 0.564, { ...o, size: o.size * (o.subK ?? 0.72), weight: o.subWt ?? 500, color: o.subInk ?? o.color, align: 'left', maxW }, kk)
    } else line(g, head, tx, yy, { ...o, align: 'left', maxW }, kk)
  })
  return rows.length * gap
}

/** 日程胶囊（图标圆 + 标题 + 时间）。x = 左边，w 单位宽。返回总高 */
export function schedule(
  g: G,
  rows: Array<[string, string, Ico]>,
  x: number,
  y: number,
  w: number,
  o: TS & {
    gap?: number
    iconBg?: string
    bg?: string
    timeInk?: string
    /** 胶囊高（字号倍数，默认 2.5） */
    h?: number
    /** 图标圆半径（单位；默认胶囊高 0.36） */
    iconR?: number
    /** 描边圆图标（白底 + 这个颜色的圆环和线稿），不写 = 实心色底白图标 */
    ring?: string
    /** 时间小字相对字号（默认 0.72） */
    subK?: number
    /** 圆角（单位；默认全圆） */
    radius?: number
  },
  k = 1
): number {
  const c = g.c
  const S = o.size * g.u
  const H = S * (o.h ?? 2.5)
  const gap = o.gap ? o.gap * g.u : H * 1.22
  const W = w * g.u
  const R = o.iconR ? o.iconR * g.u : H * 0.36
  const tdx = o.iconR ? H / 2 + R + S * 0.95 : H + S * 0.2
  rows.forEach(([head, time, icon], i) => {
    const kk = stag(k, i, rows.length, 0.45)
    if (kk <= 0) return
    const yy = y + i * gap
    const x0 = x + (1 - kk) * S * 3
    c.save()
    c.globalAlpha *= clamp(kk * 1.6, 0, 1)
    c.beginPath()
    rrSub(c, x0, yy - H / 2, W, H, o.radius !== undefined ? Math.min(H / 2, o.radius * g.u) : H / 2)
    softShadow(g, 0.18, 1.3, 0.35)
    fillIt(c, o.bg ?? 'rgba(255,255,255,0.95)')
    noShadow(c)
    if (o.ring) icoBadge(g, icon, x0 + H / 2, yy, R / g.u, WHITE, o.ring, o.ring)
    else icoBadge(g, icon, x0 + H / 2, yy, R / g.u, o.iconBg ?? '#F4C542', WHITE)
    line(g, head, x0 + tdx, yy - S * 0.5, { ...o, align: 'left', maxW: W - tdx - S * 0.6 }, kk)
    line(g, time, x0 + tdx, yy + S * 0.62, { ...o, size: o.size * (o.subK ?? 0.72), family: F.en, weight: 500, color: o.timeInk ?? '#6B7280', align: 'left', maxW: W - tdx - S * 0.6 }, kk)
    c.restore()
  })
  return rows.length * gap
}

/** 时间胶囊列（黄色时间胶囊 + 右侧文字）。返回总高 */
export function timePills(g: G, rows: Array<[string, string]>, x: number, y: number, o: TS & { gap?: number; pillBg?: string; pillFg?: string; pillR?: number }, k = 1): number {
  const S = o.size * g.u
  const gap = o.gap ? o.gap * g.u : S * 2.1
  rows.forEach(([time, text], i) => {
    const kk = stag(k, i, rows.length, 0.45)
    if (kk <= 0) return
    const yy = y + i * gap
    const { w } = pill(g, time, x, yy, { size: o.size * 0.85, bg: o.pillBg ?? YELLOW, fg: o.pillFg ?? INK, family: F.en, weight: 800, align: 'left', padX: 0.6, h: 1.7, shadow: false, radius: o.pillR }, kk)
    line(g, text, x + w + S * 0.6, yy, { ...o, align: 'left' }, kk)
  })
  return rows.length * gap
}

/** 竖向时间轴（细线 + 圆点 + 时间 + 文字）。x = 轴线位置，y0..y1 = 轴的上下端 */
export function timeline(
  g: G,
  rows: Array<[string, string]>,
  x: number,
  y0: number,
  y1: number,
  o: TS & { lineCol?: string; dot?: string; timeInk?: string; ring?: boolean; timeW?: number; dots?: number[]; lineW?: number; timeK?: number },
  k = 1
): void {
  const c = g.c
  const S = o.size * g.u
  const kl = eo(sub(k, 0, 0.5))
  c.save()
  c.beginPath()
  c.moveTo(x, y0)
  c.lineTo(x, y0 + (y1 - y0) * kl)
  strokeIt(c, o.lineCol ?? 'rgba(40,52,80,0.55)', Math.max(1, o.lineW !== undefined ? o.lineW * g.u : S * 0.1))
  c.restore()
  const n = rows.length
  rows.forEach(([time, text], i) => {
    const yy = n > 1 ? y0 + ((y1 - y0) * (i + 0.5)) / n : (y0 + y1) / 2
    const kk = stag(k, i, n, 0.45)
    if (kk <= 0) return
    // dots：每行圆点半径（单位，0 = 这行不画点；参考图常是首末大点、第二行小点、其余没有）
    const dr = o.dots ? (o.dots[i] ?? 0) * g.u : S * 0.34
    if (dr > 0) {
      c.save()
      c.beginPath()
      c.arc(x, yy, dr * eb(kk), 0, TAU)
      if (o.ring) {
        fillIt(c, WHITE)
        strokeIt(c, o.dot ?? '#2C3E66', Math.max(1, S * 0.12))
      } else fillIt(c, o.dot ?? '#2C3E66')
      c.restore()
    }
    if (time) {
      line(g, time, x + S * 1, yy, { ...o, size: o.size * (o.timeK ?? 1), family: F.en, weight: 700, color: o.timeInk ?? o.color, align: 'left' }, kk)
      line(g, text, x + S * (1 + (o.timeW ?? 3.6)), yy, { ...o, align: 'left' }, kk)
    } else line(g, text, x + S * 1, yy, { ...o, align: 'left' }, kk)
  })
}

/** 白卡（圆角 + 落影），x,y 左上，w/h 像素 */
export function card(g: G, x: number, y: number, w: number, h: number, r: number, bg = WHITE, lift = true): void {
  const c = g.c
  c.save()
  c.beginPath()
  rrSub(c, x, y, w, h, r * g.u)
  if (lift) softShadow(g, 0.2, 1.8, 0.5)
  fillIt(c, bg)
  c.restore()
}

/** 卖点卡（白卡里一行一个：图标 + 标题 + 说明）。x,y 左上，w 单位 */
export function featureCard(
  g: G,
  rows: Array<[Ico, string, string]>,
  x: number,
  y: number,
  w: number,
  o: TS & {
    iconCol?: string
    subInk?: string
    bg?: string
    /** 行高（字号倍数） */
    rowH?: number
    /** 说明小字相对字号（默认 0.72） */
    subK?: number
    /** 说明小字字重（默认 500） */
    subWt?: number
    /** 图标垫一块圆角方底（这个颜色，图标画成白色） */
    badge?: string
    /** 图标半径（单位） */
    iconR?: number
    /** 图标中心 / 文字左边离卡片左边多远（单位） */
    iconX?: number
    textX?: number
    /** 标题行和说明行的中线距离（单位） */
    lineGap?: number
    /** 上下留白（单位） */
    pad?: number
    /** 每行一格（格与格之间露一条缝），图标列和文字之间一条竖线 */
    grid?: boolean
    /** 竖线位置（离卡片左边，单位） */
    divX?: number
    radius?: number
  },
  k = 1
): number {
  const S = o.size * g.u
  const rowH = (o.rowH ?? 3.4) * S
  const W = w * g.u
  const pad = o.pad !== undefined ? o.pad * g.u : S * 0.4
  const H = rowH * rows.length + pad * 2
  const kc = eo(sub(k, 0, 0.4))
  if (kc <= 0) return H
  const c = g.c
  const ir = o.iconR ?? o.size * 0.62
  const ix = x + (o.iconX !== undefined ? o.iconX * g.u : S * 1.6)
  const tx = x + (o.textX !== undefined ? o.textX * g.u : S * 3)
  const lg = o.lineGap ? o.lineGap * g.u : S * 1.05
  const rad = o.radius ?? 2.2
  c.save()
  c.globalAlpha *= kc
  if (!o.grid) card(g, x, y, W, H * (0.9 + 0.1 * kc), rad, o.bg ?? 'rgba(255,255,255,0.96)')
  rows.forEach(([icon, head, tail], i) => {
    const kk = stag(sub(k, 0.2, 1), i, rows.length, 0.5)
    if (kk <= 0) return
    const yy = y + pad + rowH * (i + 0.5)
    if (o.grid) {
      const gp = Math.max(1, 0.45 * g.u)
      card(g, x, yy - rowH / 2 + gp / 2, W, rowH - gp, Math.min(rad, 1.2), o.bg ?? 'rgba(255,255,255,0.96)')
      c.beginPath()
      const dx = x + (o.divX ?? (o.textX ?? 3) - 1.4) * g.u
      c.moveTo(dx, yy - rowH / 2 + gp / 2)
      c.lineTo(dx, yy + rowH / 2 - gp / 2)
      strokeIt(c, 'rgba(0,0,0,0.08)', 1)
    }
    if (o.badge) {
      c.beginPath()
      rrSub(c, ix - ir * 1.6 * g.u, yy - ir * 1.6 * g.u, ir * 3.2 * g.u, ir * 3.2 * g.u, ir * 0.7 * g.u)
      fillIt(c, o.badge)
      ico(g, icon, ix, yy, ir, o.iconCol ?? WHITE)
    } else ico(g, icon, ix, yy, ir, o.iconCol ?? '#2E6BE6')
    const mw = x + W - tx - S * 0.5
    if (tail) {
      line(g, head, tx, yy - lg * 0.43, { ...o, align: 'left', maxW: mw }, kk)
      line(g, tail, tx, yy + lg * 0.57, { ...o, size: o.size * (o.subK ?? 0.72), weight: o.subWt ?? 500, color: o.subInk ?? '#6B7280', align: 'left', maxW: mw }, kk)
    } else line(g, head, tx, yy, { ...o, align: 'left', maxW: mw }, kk)
    if (!o.grid && i < rows.length - 1) {
      c.beginPath()
      c.moveTo(tx, yy + rowH / 2)
      c.lineTo(x + W - S * 0.8, yy + rowH / 2)
      strokeIt(c, 'rgba(0,0,0,0.07)', 1)
    }
  })
  c.restore()
  return H
}

/** 步骤卡（编号 + 标题 + 说明，一张一张叠下来）。x,y 左上；w,h 单位（单张） */
export function stepCards(g: G, rows: Array<[string, string, string]>, x: number, y: number, w: number, h: number, o: TS & { numCol?: string; subInk?: string; gap?: number; bg?: string }, k = 1): void {
  const S = o.size * g.u
  const W = w * g.u
  const H = h * g.u
  const gap = (o.gap ?? 1.4) * g.u
  rows.forEach(([num, head, tail], i) => {
    const kk = stag(k, i, rows.length, 0.45)
    if (kk <= 0) return
    const yy = y + i * (H + gap)
    const c = g.c
    c.save()
    c.globalAlpha *= clamp(kk * 1.5, 0, 1)
    c.translate((1 - kk) * -S * 3, 0)
    card(g, x, yy, W, H, 1.8, o.bg ?? WHITE)
    line(g, num, x + S * 0.8, yy + H / 2, { size: o.size * 1.5, family: F.en, weight: 900, color: o.numCol ?? '#2E6BE6', align: 'left' })
    line(g, head, x + S * 3.4, yy + H / 2 - S * 0.5, { ...o, align: 'left', maxW: W - S * 4 }, kk)
    line(g, tail, x + S * 3.4, yy + H / 2 + S * 0.62, { ...o, size: o.size * 0.7, weight: 500, color: o.subInk ?? '#6B7280', align: 'left', maxW: W - S * 4 }, kk)
    c.restore()
  })
}

/** 歌单行（序号 + 歌名 + 时长 + 分隔线）。x 左边，w 单位 */
export function songRows(g: G, rows: Array<[string, string]>, x: number, y: number, w: number, o: TS & { gap?: number; subInk?: string; lead?: number; active?: number; activeCol?: string }, k = 1): number {
  const c = g.c
  const S = o.size * g.u
  const gap = o.gap ? o.gap * g.u : S * 2.4
  const W = w * g.u
  const lead = (o.lead ?? 0) * g.u
  rows.forEach(([name, time], i) => {
    const kk = stag(k, i, rows.length, 0.45)
    if (kk <= 0) return
    const yy = y + i * gap
    const on = o.active === i
    const col = on ? o.activeCol ?? YELLOW : o.color ?? WHITE
    line(g, String(i + 1).padStart(2, '0'), x + lead, yy, { ...o, family: F.en, color: on ? col : o.subInk ?? 'rgba(255,255,255,0.6)', align: 'left' }, kk)
    line(g, name, x + lead + S * 2.2, yy, { ...o, color: col, align: 'left', maxW: W - lead - S * 6 }, kk)
    line(g, time, x + W, yy, { ...o, size: o.size * 0.85, family: F.en, weight: 500, color: o.subInk ?? 'rgba(255,255,255,0.6)', align: 'right' }, kk)
    if (i < rows.length - 1) {
      c.save()
      c.globalAlpha *= kk * 0.6
      c.beginPath()
      c.moveTo(x, yy + gap / 2)
      c.lineTo(x + W, yy + gap / 2)
      strokeIt(c, o.subInk ?? 'rgba(255,255,255,0.25)', 1)
      c.restore()
    }
  })
  return rows.length * gap
}

// ═══════════════════════════════════════════════════════════════════
// 徽章
// ═══════════════════════════════════════════════════════════════════

/** VS：circle 白圆红字 / splash 黄笔刷爆点黑字 / script 黄色手写小 vs / outline 描边大字 */
export function vs(g: G, x: number, y: number, size: number, style: 'circle' | 'splash' | 'script' | 'outline', col: string, k = 1, ink = INK): void {
  if (k <= 0) return
  const c = g.c
  const S = size * g.u
  const kk = eb(k)
  c.save()
  c.translate(x, y)
  c.scale(kk, kk)
  if (style === 'circle') {
    c.beginPath()
    c.arc(0, 0, S * 0.95, 0, TAU)
    softShadow(g, 0.25, 1.6, 0.4)
    fillIt(c, WHITE)
    noShadow(c)
    line(g, 'VS', 0, S * 0.04, { size: size * 0.82, family: F.black, weight: 900, italic: true, color: col })
  } else if (style === 'splash') {
    c.rotate(-0.12)
    c.beginPath()
    for (let i = 0; i < 18; i += 1) {
      const a = (i / 18) * TAU
      const r = S * (i % 2 ? 0.62 : 0.95 + hash(i, 4) * 0.25)
      if (i === 0) c.moveTo(Math.cos(a) * r * 1.2, Math.sin(a) * r * 0.85)
      else c.lineTo(Math.cos(a) * r * 1.2, Math.sin(a) * r * 0.85)
    }
    c.closePath()
    fillIt(c, col)
    line(g, 'VS', 0, S * 0.05, { size: size * 0.95, family: F.black, weight: 900, italic: true, color: ink })
  } else if (style === 'script') {
    line(g, 'vs', 0, 0, { size: size * 0.9, family: F.script, weight: 700, italic: true, color: col, bold: 0.04 })
  } else {
    line(g, 'VS', 0, 0, { size, family: F.black, weight: 900, italic: true, color: WHITE, stroke: col, strokeW: size * 0.16 })
  }
  c.restore()
}

// ═══════════════════════════════════════════════════════════════════
// 社交 / 平台界面
// ═══════════════════════════════════════════════════════════════════

/** 互动栏：一排实心图标 + 下方小字（点赞 / 评论 / 分享…），可带竖分隔线。x,y 中心，w 单位 */
export function socialBar(
  g: G,
  items: Array<[Solid, string]>,
  x: number,
  y: number,
  w: number,
  o: { ink?: string; iconCol?: string; size?: number; dividers?: boolean; pills?: boolean; pillBg?: string; labelK?: number; labelWt?: number; hole?: string },
  k = 1
): void {
  const c = g.c
  const size = o.size ?? 2.4
  const S = size * g.u
  const W = w * g.u
  const n = items.length
  items.forEach(([icon, label], i) => {
    const kk = stag(k, i, n, 0.5)
    if (kk <= 0) return
    const cx = x - W / 2 + (W * (i + 0.5)) / n
    c.save()
    c.globalAlpha *= clamp(kk * 1.6, 0, 1)
    if (o.pills) {
      const { w: pw } = pill(g, label, cx, y, { size, bg: o.pillBg ?? 'rgba(255,255,255,0.92)', fg: o.ink ?? INK, padX: 2.2, h: 2.1, shadow: true }, kk)
      solid(g, icon, cx - pw / 2 + S * 1.3, y, size * 0.48, o.iconCol ?? '#FF4D6D')
    } else {
      const sc = eb(kk)
      c.save()
      c.translate(cx, y - S * 0.7)
      c.scale(sc, sc)
      // hole：实心图标里镂空部分（加号 / 播放三角）的颜色，默认半透明黑
      solid(g, icon, 0, 0, size * 0.72, o.iconCol ?? WHITE, o.hole ?? 'rgba(0,0,0,0.3)')
      c.restore()
      line(g, label, cx, y + S * 0.95, { size: size * (o.labelK ?? 0.62), weight: o.labelWt ?? 600, color: o.ink ?? WHITE })
    }
    c.restore()
    if (o.dividers && i < n - 1) {
      c.save()
      c.globalAlpha *= kk * 0.7
      c.beginPath()
      const dx = x - W / 2 + (W * (i + 1)) / n
      c.moveTo(dx, y - S * 1.2)
      c.lineTo(dx, y + S * 1.1)
      strokeIt(c, o.ink ?? 'rgba(255,255,255,0.6)', 1)
      c.restore()
    }
  })
}

/** 取景框四角括号 */
export function corners(g: G, x: number, y: number, w: number, h: number, len: number, col: string, lw = 0.55, k = 1): void {
  if (k <= 0) return
  const c = g.c
  const L = len * g.u * eo(k)
  c.save()
  c.beginPath()
  c.moveTo(x, y + L)
  c.lineTo(x, y)
  c.lineTo(x + L, y)
  c.moveTo(x + w - L, y)
  c.lineTo(x + w, y)
  c.lineTo(x + w, y + L)
  c.moveTo(x + w, y + h - L)
  c.lineTo(x + w, y + h)
  c.lineTo(x + w - L, y + h)
  c.moveTo(x + L, y + h)
  c.lineTo(x, y + h)
  c.lineTo(x, y + h - L)
  strokeIt(c, col, lw * g.u)
  c.restore()
}

/** ● REC（红点 1 Hz 闪） */
export function recDot(g: G, x: number, y: number, size: number, col = WHITE, label = 'REC', k = 1): void {
  if (k <= 0) return
  const c = g.c
  const S = size * g.u
  const blink = g.still || phase(g, 1) < 0.62 ? 1 : 0.2
  c.save()
  c.globalAlpha *= clamp(k * 1.5, 0, 1)
  c.beginPath()
  c.arc(x, y, S * 0.36, 0, TAU)
  c.shadowColor = '#FF2D3D'
  c.shadowBlur = S * 0.6 * blink
  fillIt(c, `rgba(255,45,61,${blink})`)
  noShadow(c)
  line(g, label, x + S * 0.75, y + S * 0.03, { size: size * 0.78, family: F.cond, weight: 700, color: col, align: 'left', shadow: 'rgba(0,0,0,0.35)' })
  c.restore()
}

/** 电池图标（满格） */
export function battery(g: G, x: number, y: number, size: number, col = WHITE, k = 1): void {
  if (k <= 0) return
  const c = g.c
  const S = size * g.u
  c.save()
  c.globalAlpha *= clamp(k * 1.5, 0, 1)
  c.beginPath()
  rrSub(c, x, y - S * 0.45, S * 1.7, S * 0.9, S * 0.18)
  strokeIt(c, col, Math.max(1, S * 0.1))
  c.beginPath()
  rrSub(c, x + S * 0.15, y - S * 0.3, S * 1.25, S * 0.6, S * 0.08)
  fillIt(c, col)
  c.beginPath()
  rrSub(c, x + S * 1.76, y - S * 0.2, S * 0.14, S * 0.4, S * 0.05)
  fillIt(c, col)
  c.restore()
}

/** 录制界面：四角取景框 + 右上 REC + 左上电池 + 左下时间码。x,y,w,h 像素 */
export function recUI(g: G, x: number, y: number, w: number, h: number, o: { time?: string; battery?: boolean; rec?: boolean; col?: string; len?: number; size?: number } = {}, k = 1): void {
  const col = o.col ?? WHITE
  corners(g, x, y, w, h, o.len ?? 6, col, 0.5, sub(k, 0, 0.6))
  // size = REC 字标大小（单位，默认 2.6）；电池 / 时间码跟着等比
  const sz = o.size ?? 2.6
  const f = sz / 2.6
  const S = sz * g.u
  const recW = S * 0.75 + textW(g, 'REC', { size: sz * 0.78, family: F.cond, weight: 700 })
  if (o.rec !== false) recDot(g, o.size ? x + w - recW - S * 0.9 : x + w - S * 4.4, y + S * 1.6, sz, col, 'REC', sub(k, 0.2, 0.7))
  if (o.battery) battery(g, x + S * 0.9, y + S * 1.6, 2.2 * f, col, sub(k, 0.2, 0.7))
  if (o.time) {
    const sec = g.still ? 12 : Math.floor(g.t)
    const str = o.time === 'auto' ? `00:00:${String(sec % 60).padStart(2, '0')}` : o.time
    line(g, str, x + S * 0.9, y + h - S * 1.4, { size: 2.2 * f, family: F.mono, weight: 600, color: col, align: 'left', shadow: 'rgba(0,0,0,0.35)' }, sub(k, 0.3, 0.8))
  }
}

/** 声波条（随时间跳动）。x 左边，y 中线；w/h 像素；n 根 */
export function soundBars(g: G, x: number, y: number, w: number, h: number, col: string, n = 28, k = 1, mirror = true): void {
  if (k <= 0) return
  const c = g.c
  const bw = w / n
  c.save()
  c.globalAlpha *= clamp(k * 1.5, 0, 1)
  for (let i = 0; i < n; i += 1) {
    const base = 0.25 + 0.75 * Math.pow(Math.abs(Math.sin(i * 0.9 + 1.3) * Math.cos(i * 0.37)), 0.8)
    const live = g.still ? 1 : 0.55 + 0.45 * Math.abs(Math.sin(g.t * 5.2 + i * 1.7 + hash(i, 2) * 4))
    const bh = Math.max(bw * 0.6, h * base * live * eo(sub(k, (i / n) * 0.5, (i / n) * 0.5 + 0.5)))
    c.beginPath()
    rrSub(c, x + i * bw + bw * 0.22, mirror ? y - bh / 2 : y - bh, bw * 0.56, bh, bw * 0.28)
    fillIt(c, col)
  }
  c.restore()
}

/** 播放控件图标：prev / next / play / pause / shuffle / repeat / heart */
export function control(g: G, kind: 'prev' | 'next' | 'play' | 'pause' | 'shuffle' | 'repeat' | 'heart', x: number, y: number, r: number, col: string): void {
  const c = g.c
  const R = r * g.u
  c.save()
  c.translate(x, y)
  c.beginPath()
  if (kind === 'play') {
    c.moveTo(-R * 0.45, -R * 0.65)
    c.lineTo(R * 0.65, 0)
    c.lineTo(-R * 0.45, R * 0.65)
    c.closePath()
    fillIt(c, col)
  } else if (kind === 'pause') {
    rrSub(c, -R * 0.5, -R * 0.65, R * 0.33, R * 1.3, R * 0.08)
    rrSub(c, R * 0.17, -R * 0.65, R * 0.33, R * 1.3, R * 0.08)
    fillIt(c, col)
  } else if (kind === 'prev' || kind === 'next') {
    c.scale(kind === 'prev' ? -1 : 1, 1)
    c.moveTo(-R * 0.6, -R * 0.55)
    c.lineTo(R * 0.25, 0)
    c.lineTo(-R * 0.6, R * 0.55)
    c.closePath()
    rrSub(c, R * 0.35, -R * 0.55, R * 0.22, R * 1.1, R * 0.05)
    fillIt(c, col)
  } else if (kind === 'shuffle') {
    c.moveTo(-R * 0.8, -R * 0.45)
    c.bezierCurveTo(-R * 0.1, -R * 0.45, R * 0.1, R * 0.45, R * 0.75, R * 0.45)
    c.moveTo(-R * 0.8, R * 0.45)
    c.bezierCurveTo(-R * 0.1, R * 0.45, R * 0.1, -R * 0.45, R * 0.75, -R * 0.45)
    c.moveTo(R * 0.5, -R * 0.7)
    c.lineTo(R * 0.8, -R * 0.45)
    c.lineTo(R * 0.5, -R * 0.2)
    c.moveTo(R * 0.5, R * 0.2)
    c.lineTo(R * 0.8, R * 0.45)
    c.lineTo(R * 0.5, R * 0.7)
    strokeIt(c, col, R * 0.14)
  } else if (kind === 'repeat') {
    c.moveTo(-R * 0.75, R * 0.1)
    c.lineTo(-R * 0.75, -R * 0.35)
    c.lineTo(R * 0.65, -R * 0.35)
    c.moveTo(R * 0.4, -R * 0.6)
    c.lineTo(R * 0.7, -R * 0.35)
    c.lineTo(R * 0.4, -R * 0.1)
    c.moveTo(R * 0.75, -R * 0.1)
    c.lineTo(R * 0.75, R * 0.35)
    c.lineTo(-R * 0.65, R * 0.35)
    c.moveTo(-R * 0.4, R * 0.1)
    c.lineTo(-R * 0.7, R * 0.35)
    c.lineTo(-R * 0.4, R * 0.6)
    strokeIt(c, col, R * 0.14)
  } else {
    c.restore()
    solid(g, 'heart', x, y, r * 0.75, col)
    return
  }
  c.restore()
}

/** 白圆 ▶ 播放按钮 */
export function playBtn(g: G, x: number, y: number, r: number, k = 1, bg = 'rgba(255,255,255,0.92)', fg = INK): void {
  if (k <= 0) return
  const c = g.c
  const R = r * g.u * eb(k)
  c.save()
  c.beginPath()
  c.arc(x, y, R, 0, TAU)
  softShadow(g, 0.25, 1.6, 0.4)
  fillIt(c, bg)
  noShadow(c)
  c.beginPath()
  c.moveTo(x - R * 0.28, y - R * 0.42)
  c.lineTo(x + R * 0.48, y)
  c.lineTo(x - R * 0.28, y + R * 0.42)
  c.closePath()
  fillIt(c, fg)
  c.restore()
}

/** 进度条：底轨 + 已播 + 圆钮。x 左，y 中线，w 像素，p 进度 */
export function progress(g: G, x: number, y: number, w: number, p: number, col: string, track = 'rgba(255,255,255,0.35)', knob = WHITE, thick = 0.5): void {
  const c = g.c
  c.save()
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(x + w, y)
  strokeIt(c, track, thick * g.u)
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(x + w * clamp(p, 0, 1), y)
  strokeIt(c, col, thick * g.u * 1.1)
  c.beginPath()
  c.arc(x + w * clamp(p, 0, 1), y, thick * g.u * 1.9, 0, TAU)
  softShadow(g, 0.25, 0.8, 0.2)
  fillIt(c, knob)
  c.restore()
}

/** 视频播放条：00:12 ——●—— 00:45，下面一排 ⏮ ▶ ⏭（可选）。x 左，w 像素 */
export function videoBar(g: G, x: number, y: number, w: number, o: { t0?: string; t1?: string; col?: string; ink?: string; controls?: boolean; p?: number; s?: number; under?: boolean } = {}, k = 1): void {
  if (k <= 0) return
  const c = g.c
  const ink = o.ink ?? WHITE
  // s = 整体字号 / 控件倍率（默认 1）
  const s = o.s ?? 1
  const U = g.u * s
  const p = (o.p ?? 0.32) * (g.still ? 1 : 0.85 + 0.15 * phase(g, 12))
  c.save()
  c.globalAlpha *= clamp(k * 1.5, 0, 1)
  if (o.under) {
    // 通栏进度条，时间压在两端下方，控件一排、▶ 套一个白圈（短视频播放页那种）
    progress(g, x, y, w * eo(k), p, o.col ?? ink, 'rgba(255,255,255,0.35)', ink, 0.42 * s)
    const ty = y + 2.8 * U
    line(g, o.t0 ?? '00:12', x, ty, { size: 2.1 * s, family: F.mono, weight: 600, color: ink, align: 'left', shadow: 'rgba(0,0,0,0.3)' })
    line(g, o.t1 ?? '00:45', x + w, ty, { size: 2.1 * s, family: F.mono, weight: 600, color: ink, align: 'right', shadow: 'rgba(0,0,0,0.3)' })
    if (o.controls) {
      const cy = y + 9.2 * U
      const cx = x + w / 2
      control(g, 'prev', cx - 16 * U, cy, 3.3 * s, ink)
      c.beginPath()
      c.arc(cx, cy, 4.6 * U, 0, TAU)
      strokeIt(c, ink, Math.max(1, 0.32 * U))
      control(g, 'play', cx + 0.5 * U, cy, 2.8 * s, ink)
      control(g, 'next', cx + 16 * U, cy, 3.3 * s, ink)
    }
    c.restore()
    return
  }
  const tw = 6.2 * U
  line(g, o.t0 ?? '00:12', x, y, { size: 2.1 * s, family: F.mono, weight: 600, color: ink, align: 'left', shadow: 'rgba(0,0,0,0.3)' })
  line(g, o.t1 ?? '00:45', x + w, y, { size: 2.1 * s, family: F.mono, weight: 600, color: ink, align: 'right', shadow: 'rgba(0,0,0,0.3)' })
  progress(g, x + tw, y, (w - tw * 2) * eo(k), p, o.col ?? ink, 'rgba(255,255,255,0.35)', ink, 0.42 * s)
  if (o.controls) {
    const cy = y + 4.2 * U
    control(g, 'prev', x + w / 2 - 7 * U, cy, 1.6 * s, ink)
    control(g, 'play', x + w / 2, cy, 1.9 * s, ink)
    control(g, 'next', x + w / 2 + 7 * U, cy, 1.6 * s, ink)
  }
  c.restore()
}

/** 音乐播放器：声波 + 进度 + 时间 + 一排控件。x 左，y 顶，w 像素；s = 整体倍率。返回占用高度 */
export function musicUI(g: G, x: number, y: number, w: number, o: { t0?: string; t1?: string; col?: string; ink?: string; wave?: boolean; heart?: boolean; p?: number; s?: number; lite?: boolean } = {}, k = 1): number {
  if (k <= 0) return 0
  const ink = o.ink ?? WHITE
  const s = o.s ?? 1
  const U = g.u * s
  let yy = y
  if (o.lite) {
    // 精简版：居中窄声波 + 细进度 + ⏮ ◯⏸ ⏭（不带时间、随机 / 循环）
    const ww = w * 0.5
    const wy = yy + 2.4 * U
    soundBars(g, x + (w - ww) / 2, wy, ww, 4.2 * U, ink, 24, sub(k, 0, 0.6))
    const py = wy + 3.2 * U
    const pp = (o.p ?? 0.14) + (g.still ? 0 : (phase(g, 30) - 0.5) * 0.04)
    progress(g, x, py, w * eo(sub(k, 0.1, 0.6)), pp, o.col ?? ink, 'rgba(255,255,255,0.3)', ink, 0.3 * s)
    const cy = py + 4.2 * U
    const kc = sub(k, 0.35, 0.9)
    if (kc > 0) {
      const c = g.c
      const cx = x + w / 2
      c.save()
      c.globalAlpha *= kc
      control(g, 'prev', cx - 8.6 * U, cy, 2.4 * s, ink)
      c.beginPath()
      c.arc(cx, cy, 3 * U, 0, TAU)
      strokeIt(c, ink, Math.max(1, 0.3 * U))
      control(g, 'pause', cx, cy, 1.6 * s, ink)
      control(g, 'next', cx + 8.6 * U, cy, 2.4 * s, ink)
      c.restore()
    }
    return cy + 3.5 * U - y
  }
  if (o.wave !== false) {
    soundBars(g, x, yy + 2.4 * U, w, 4.2 * U, ink, 36, sub(k, 0, 0.6))
    yy += 6 * U
  }
  const p = (o.p ?? 0.38) + (g.still ? 0 : (phase(g, 30) - 0.5) * 0.04)
  progress(g, x, yy, w * eo(sub(k, 0.1, 0.6)), p, o.col ?? ink, 'rgba(255,255,255,0.3)', ink, 0.4 * s)
  line(g, o.t0 ?? '01:24', x, yy + 2.4 * U, { size: 1.9 * s, family: F.mono, weight: 500, color: ink, align: 'left' }, sub(k, 0.2, 0.7))
  line(g, o.t1 ?? '03:56', x + w, yy + 2.4 * U, { size: 1.9 * s, family: F.mono, weight: 500, color: ink, align: 'right' }, sub(k, 0.2, 0.7))
  yy += 6.5 * U
  const kc = sub(k, 0.35, 0.9)
  if (kc > 0) {
    const c = g.c
    c.save()
    c.globalAlpha *= kc
    const cx = x + w / 2
    control(g, 'shuffle', cx - w * 0.38, yy, 1.5 * s, ink)
    control(g, 'prev', cx - w * 0.19, yy, 1.6 * s, ink)
    c.beginPath()
    c.arc(cx, yy, 3 * U, 0, TAU)
    fillIt(c, ink)
    control(g, 'pause', cx, yy, 1.5 * s, INK)
    control(g, 'next', cx + w * 0.19, yy, 1.6 * s, ink)
    control(g, o.heart ? 'heart' : 'repeat', cx + w * 0.38, yy, 1.5 * s, ink)
    c.restore()
  }
  return yy + 3.5 * U - y
}

/** 故事进度条（分段：已看满格 / 当前走动 / 未看半透明）+ 右侧 •••。x 左，w 像素 */
export function storyBar(g: G, x: number, y: number, w: number, n: number, active: number, col = WHITE, k = 1, menu = true): void {
  if (k <= 0) return
  const c = g.c
  const gap = 0.8 * g.u
  const segW = (w - (menu ? 5 * g.u : 0) - gap * (n - 1)) / n
  const cur = g.still ? 0.55 : phase(g, 5)
  c.save()
  c.globalAlpha *= clamp(k * 1.5, 0, 1)
  for (let i = 0; i < n; i += 1) {
    const sx = x + i * (segW + gap)
    c.beginPath()
    rrSub(c, sx, y - 0.25 * g.u, segW, 0.5 * g.u, 0.25 * g.u)
    fillIt(c, 'rgba(255,255,255,0.4)')
    const f = i < active ? 1 : i === active ? cur : 0
    if (f > 0) {
      c.beginPath()
      rrSub(c, sx, y - 0.25 * g.u, segW * f, 0.5 * g.u, 0.25 * g.u)
      fillIt(c, col)
    }
  }
  if (menu) {
    for (let i = 0; i < 3; i += 1) {
      c.beginPath()
      c.arc(x + w - (2 - i) * 1.3 * g.u - 0.4 * g.u, y, 0.42 * g.u, 0, TAU)
      fillIt(c, col)
    }
  }
  c.restore()
}

/** 聊天界面：气泡交替（左灰 / 右蓝）+ 小头像 + 底部输入栏。x 左，y 顶，w 像素 */
export function chatUI(g: G, msgs: Array<['l' | 'r', string]>, x: number, y: number, w: number, o: { size?: number; leftBg?: string; rightBg?: string; ink?: string; avatarBg?: string; input?: boolean; gap?: number } = {}, k = 1): void {
  const size = o.size ?? 2.6
  const S = size * g.u
  const rowGap = (o.gap ?? 2.7) * S
  const ar = S * 1.1
  msgs.forEach(([side, text], i) => {
    const kk = stag(k, i, msgs.length + (o.input === false ? 0 : 1), 0.4)
    if (kk <= 0) return
    const yrow = y + i * rowGap + ar
    const left = side === 'l'
    const ax = left ? x + ar : x + w - ar
    const c = g.c
    c.save()
    c.globalAlpha *= clamp(kk * 1.6, 0, 1)
    c.beginPath()
    c.arc(ax, yrow, ar, 0, TAU)
    fillIt(c, o.avatarBg ?? (left ? '#DCE8F7' : '#F3E0D8'))
    ico(g, 'user', ax, yrow + S * 0.08, size * 0.42, '#3A4252')
    const tw = Math.min(w - ar * 4, textW(g, text, { size, weight: 500 }) + S * 2)
    const bx = left ? ax + ar + S * 0.6 : ax - ar - S * 0.6 - tw
    const sc = 0.6 + 0.4 * eb(kk)
    c.translate(left ? bx : bx + tw, yrow)
    c.scale(sc, sc)
    c.translate(-(left ? bx : bx + tw), -yrow)
    c.beginPath()
    rrSub(c, bx, yrow - S * 1.05, tw, S * 2.1, S * 1.05)
    softShadow(g, 0.1, 1, 0.2)
    fillIt(c, left ? o.leftBg ?? '#EEF0F3' : o.rightBg ?? '#D6E6FA')
    noShadow(c)
    line(g, text, bx + tw / 2, yrow + S * 0.04, { size, weight: 500, color: o.ink ?? '#2B3140', maxW: tw - S * 1.2 })
    c.restore()
  })
  if (o.input !== false) {
    const kk = stag(k, msgs.length, msgs.length + 1, 0.4)
    if (kk > 0) {
      const iy = y + msgs.length * rowGap + ar * 1.2
      const c = g.c
      c.save()
      c.globalAlpha *= kk
      c.beginPath()
      c.arc(x + ar, iy, ar * 0.85, 0, TAU)
      fillIt(c, '#EEF0F3')
      ico(g, 'smile', x + ar, iy, size * 0.36, '#7C8494')
      c.beginPath()
      rrSub(c, x + ar * 2.4, iy - S * 0.95, w - ar * 5, S * 1.9, S * 0.95)
      fillIt(c, '#EEF0F3')
      c.beginPath()
      c.arc(x + w - ar, iy, ar * 0.85, 0, TAU)
      fillIt(c, '#D6E6FA')
      ico(g, 'send', x + w - ar, iy, size * 0.36, '#3A6FD8')
      c.restore()
    }
  }
}

/** LOADING... 进度条。x,y = 条的中心，w 单位；s = 字号倍率，h = 条高（单位，默认 1.6s），center = 字居中 */
export function loading(g: G, text: string, x: number, y: number, w: number, col = WHITE, k = 1, o: { s?: number; h?: number; center?: boolean } = {}): void {
  if (k <= 0) return
  const c = g.c
  const s = o.s ?? 1
  const W = w * g.u
  const H = (o.h ?? 1.6 * s) * g.u
  const p = g.still ? 0.72 : 0.15 + 0.8 * eo(sub(phase(g, 3.2), 0, 0.85))
  c.save()
  c.globalAlpha *= clamp(k * 1.5, 0, 1)
  const dots = g.still ? 3 : 1 + (Math.floor(g.t * 2.5) % 3)
  const ty = y - H / 2 - 1.4 * s * g.u - Math.max(0, H - 1.6 * s * g.u) * 0.6
  line(g, `${text}${'.'.repeat(dots)}`, o.center ? x : x - W / 2, ty, { size: 2.4 * s, family: F.en, weight: 800, color: col, align: o.center ? 'center' : 'left', ls: 0.15, shadow: 'rgba(0,0,0,0.3)' })
  c.beginPath()
  rrSub(c, x - W / 2, y - H / 2, W, H, H / 2)
  strokeIt(c, col, Math.max(1, 0.25 * s * g.u))
  c.beginPath()
  rrSub(c, x - W / 2 + H * 0.22, y - H * 0.28, (W - H * 0.44) * p * eo(k), H * 0.56, H * 0.28)
  fillIt(c, col)
  c.restore()
}

/** 图标栏（圆环图标 + 下方小字，可带竖分隔线）。x,y 中心，w 单位 */
export function iconRow(g: G, items: Array<[Ico, string]>, x: number, y: number, w: number, o: { ink?: string; iconCol?: string; size?: number; ring?: string; fill?: string; dividers?: boolean; labelBelow?: boolean } = {}, k = 1): void {
  const c = g.c
  const size = o.size ?? 2.4
  const S = size * g.u
  const W = w * g.u
  const n = items.length
  items.forEach(([icon, label], i) => {
    const kk = stag(k, i, n, 0.5)
    if (kk <= 0) return
    const cx = x - W / 2 + (W * (i + 0.5)) / n
    const iy = label && o.labelBelow !== false ? y - S * 0.7 : y
    c.save()
    c.globalAlpha *= clamp(kk * 1.6, 0, 1)
    const sc = eb(kk)
    c.translate(cx, iy)
    c.scale(sc, sc)
    c.translate(-cx, -iy)
    if (o.ring || o.fill) {
      c.beginPath()
      c.arc(cx, iy, S * 1.05, 0, TAU)
      if (o.fill) fillIt(c, o.fill)
      if (o.ring) strokeIt(c, o.ring, Math.max(1, S * 0.08))
    }
    ico(g, icon, cx, iy, size * 0.5, o.iconCol ?? o.ink ?? WHITE)
    c.restore()
    if (label) {
      if (o.labelBelow === false) line(g, label, cx + S * 1.4, y, { size: size * 0.7, weight: 600, color: o.ink ?? WHITE, align: 'left' }, kk)
      else line(g, label, cx, y + S * 1.15, { size: size * 0.62, weight: 600, color: o.ink ?? WHITE }, kk)
    }
    if (o.dividers && i < n - 1) {
      const dx = x - W / 2 + (W * (i + 1)) / n
      c.save()
      c.globalAlpha *= kk * 0.6
      c.beginPath()
      c.moveTo(dx, y - S * 1.1)
      c.lineTo(dx, y + S * 1.1)
      strokeIt(c, o.ink ?? WHITE, 1)
      c.restore()
    }
  })
}

/** 分页点 ● ○ ○。x,y 中心 */
export function dots(g: G, n: number, active: number, x: number, y: number, col: string, r = 0.55, gap = 2, k = 1, dim = 0.35): void {
  if (k <= 0) return
  const c = g.c
  c.save()
  c.globalAlpha *= clamp(k * 1.5, 0, 1)
  for (let i = 0; i < n; i += 1) {
    c.beginPath()
    c.arc(x + (i - (n - 1) / 2) * gap * g.u, y, r * g.u * (i === active ? 1.15 : 0.85), 0, TAU)
    fillIt(c, i === active ? col : `rgba(150,160,175,${dim})`)
  }
  c.restore()
}

/** 色卡圆点组。x 左边第一个圆心，r 单位 */
export function swatches(g: G, cols: string[], x: number, y: number, r: number, gap: number, k = 1, vertical = false): void {
  cols.forEach((col, i) => {
    const kk = eb(stag(k, i, cols.length, 0.5))
    if (kk <= 0) return
    const c = g.c
    c.beginPath()
    c.arc(x + (vertical ? 0 : i * gap * g.u), y + (vertical ? i * gap * g.u : 0), r * g.u * kk, 0, TAU)
    fillIt(c, col)
  })
}

/** 上滑提示（双箭头往上跳 + 字） */
export function swipeUp(g: G, text: string, x: number, y: number, col = WHITE, k = 1): void {
  if (k <= 0) return
  const c = g.c
  const S = 2.2 * g.u
  const b = g.still ? 0 : Math.abs(Math.sin(g.t * 3)) * S * 0.5
  c.save()
  c.globalAlpha *= clamp(k * 1.5, 0, 1)
  for (let i = 0; i < 2; i += 1) {
    c.beginPath()
    const yy = y - S * 1.6 - i * S * 0.7 - b
    c.moveTo(x - S * 0.7, yy + S * 0.4)
    c.lineTo(x, yy - S * 0.2)
    c.lineTo(x + S * 0.7, yy + S * 0.4)
    strokeIt(c, col, S * 0.16)
  }
  line(g, text, x, y, { size: 2.2, weight: 700, color: col, shadow: 'rgba(0,0,0,0.35)' })
  c.restore()
}

/** 竖向滚动轴（细线 + 若干节点 + 当前大点），x 轴线，y0..y1 */
export function scrollRail(g: G, x: number, y0: number, y1: number, n: number, active: number, col = WHITE, k = 1): void {
  if (k <= 0) return
  const c = g.c
  c.save()
  c.globalAlpha *= clamp(k * 1.5, 0, 1)
  c.beginPath()
  c.moveTo(x, y0)
  c.lineTo(x, y0 + (y1 - y0) * eo(k))
  strokeIt(c, 'rgba(255,255,255,0.55)', Math.max(1, 0.25 * g.u))
  for (let i = 0; i < n; i += 1) {
    const yy = y0 + ((y1 - y0) * (i + 0.5)) / n
    c.beginPath()
    c.arc(x, yy, (i === active ? 0.9 : 0.5) * g.u, 0, TAU)
    fillIt(c, col)
  }
  c.restore()
}

/** 左侧缩略条（一排小方块，进度高亮）——播放器下面那条 4 帧缩略 */
export function thumbStrip(g: G, x: number, y: number, w: number, h: number, n: number, active: number, k = 1): void {
  if (k <= 0) return
  const c = g.c
  const gap = 0.8 * g.u
  const tw = (w - gap * (n - 1)) / n
  c.save()
  c.globalAlpha *= clamp(k * 1.5, 0, 1)
  for (let i = 0; i < n; i += 1) {
    c.beginPath()
    rrSub(c, x + i * (tw + gap), y, tw, h, 0.6 * g.u)
    if (i === active) strokeIt(c, YELLOW, 0.4 * g.u)
    else strokeIt(c, 'rgba(255,255,255,0.75)', 0.25 * g.u)
  }
  c.restore()
}

/** 笔刷色块底 + 一个数字（编号徽） */
export function numBrush(g: G, text: string, x: number, y: number, size: number, bg: string, fg = INK, k = 1): void {
  if (k <= 0) return
  const S = size * g.u
  const w = textW(g, text, { size, family: F.en, weight: 900 }) + S * 0.7
  brushBlock(g, x - w / 2, y - S * 0.62, w, S * 1.24, bg, eo(k), 9)
  line(g, text, x, y + S * 0.04, { size, family: F.en, weight: 900, color: fg }, k)
}

/** 打勾清单的三种量过的样子：tick 大号黄勾（灵感墙 03）/ fill 实心方块勾（P4-02）/ ring 空心圆圈勾 */
export function checksLook(look: string, tick: string, ink: string): ChecksOpt {
  if (look === 'fill') return { size: 5.6, markScale: 1.3, color: ink, weight: 800, mark: 'fill', tick, tickInk: INK, shadow: 'rgba(0,0,0,0.42)', gap: 2.1 }
  if (look === 'ring') return { size: 5.6, markScale: 1.15, color: ink, weight: 800, mark: 'ring', tick, markInk: tick, shadow: 'rgba(0,0,0,0.42)', gap: 2 }
  return { size: 6.1, color: ink, weight: 800, tick, shadow: 'rgba(0,0,0,0.42)', gap: 1.95, markScale: 1.38, textX: 1.7 }
}

/** 打勾清单的文字左边离勾左边多远（单位） */
export function checksTextX(o: ChecksOpt): number {
  const M = o.size * (o.markScale ?? 1)
  return o.textX !== undefined ? o.textX * o.size : M * 0.96 + o.size * 0.49
}

/** 声波 + 点线（灵感墙 05 / 08「-·||||·-」）：x0..x1（像素）一串小点，bars 里的段换成跳动的竖条 */
export function waveLine(g: G, x0: number, x1: number, y: number, h: number, col: string, bars: Array<[number, number]>, k: number): void {
  if (k <= 0) return
  const c = g.c
  const step = 1.3 * g.u
  const r = 0.24 * g.u
  c.save()
  c.globalAlpha *= Math.min(1, k * 1.5)
  c.beginPath()
  for (let x = x0; x <= x1 + 0.5; x += step) {
    if (bars.some(([a, b]) => x > a - step * 0.6 && x < b + step * 0.6)) continue
    c.moveTo(x + r, y)
    c.arc(x, y, r, 0, TAU)
  }
  fillIt(c, col)
  c.restore()
  bars.forEach(([a, b], i) => soundBars(g, a, y, b - a, h, col, Math.max(4, Math.round((b - a) / (0.9 * g.u))), sub(k, i * 0.2, 1)))
}
