/**
 * 排版元件画笔（「排版-开发」12 张模板图里反复出现的件）：标题 + 笔刷下划线、笔刷色带、倾斜标签、
 * 胶囊标签、撕纸便条、便签、对话气泡、字幕胶囊、大引号、竖排字、作者名片……
 * 列表 / 播放器 / 互动栏这些在 elsUi.ts，图标和涂鸦在 elsArt.ts。
 *
 * 一份画法三处用：视频效果「排版」（layoutPb/p*.ts）、动效「排版」（motionLib/template.ts）、
 * 贴纸「排版元素」（stickerPack/template.ts）。都是纯 Canvas 2D：
 * - 尺寸按 g.u 写（1 个单位的像素）。排版里 u = 画面短边 1%；贴纸里按贴纸单位换算，三处长得一样。
 * - 位置参数是像素（调用方已经换算好）。
 * - k 是这一件的出现进度（0..1，调用方已缓动；缩略图 / 静态恒 1），件内部的先后按 k 分段。
 * - 文案里 `*字*` = 强调色（黄字），`[字]` = 字底下垫一块笔刷色块。
 */
import { F, TAU, clamp, font, rrSub } from '../stickerPack/kit'
import { type G, type Ico, type Pt, eb, eo, fillIt, hash, ico, noShadow, pinMark, rowK, softShadow, strokeIt, sub, wave } from './elsArt'

export * from './elsArt'

export const WHITE = '#FFFFFF'
export const INK = '#1F2430'
export const YELLOW = '#FFD23A'
/** 压在画面上的字的落影 */
export const SH = 'rgba(0,0,0,0.42)'

// ── 文案拆条 ────────────────────────────────────────────────────────

/** 列表文案拆条：有「|」按「|」拆（条目里本身要用「/」时），否则按「/」 */
export function listOf(s: string): string[] {
  return s
    .split(s.includes('|') ? '|' : '/')
    .map((x) => x.trim())
    .filter(Boolean)
}

/** 「标题 说明」两段式条目（按第一个空格拆） */
export function pairsOf(s: string): Array<[string, string]> {
  return listOf(s).map((x) => {
    const i = x.search(/\s/)
    return (i > 0 ? [x.slice(0, i), x.slice(i + 1).trim()] : [x, '']) as [string, string]
  })
}

/** 一段字按每行最多 n 个字均匀折行（自己带了换行就不动） */
export function wrapN(s: string, n: number): string {
  const ch = [...s]
  if (s.includes('\n') || ch.length <= n) return s
  const per = Math.ceil(ch.length / Math.ceil(ch.length / n))
  const out: string[] = []
  for (let i = 0; i < ch.length; i += per) out.push(ch.slice(i, i + per).join(''))
  return out.join('\n')
}

/** 字体栈（毛笔没装就退回楷体；楷体偏细，用 bold 补一圈同色描边） */
export const FONT = {
  brush: F.brush,
  kai: F.kai,
  hei: F.hei,
  round: F.fun,
  script: F.script,
  hand: F.hand,
  en: F.en,
  black: F.black,
  cond: F.cond,
  mono: F.mono,
  serif: F.serif,
  song: F.song
}

// ═══════════════════════════════════════════════════════════════════
// 文字
// ═══════════════════════════════════════════════════════════════════

export type TS = {
  /** 字号（单位） */
  size: number
  family?: string
  weight?: number | string
  color?: string
  /** `*段*` 的颜色 */
  accent?: string
  /** `[段]` 的色块底色 / 字色 */
  box?: string
  boxInk?: string
  align?: 'left' | 'center' | 'right'
  /** 外描边（压在画面上的字） */
  stroke?: string
  /** 描边宽（单位） */
  strokeW?: number
  /** 落影颜色 */
  shadow?: string
  /** 同色加粗（字号的比例，楷体 / 毛笔 0.03–0.05） */
  bold?: number
  /** 一行最宽多少像素，超了缩字号 */
  maxW?: number
  italic?: boolean
  /** 字距（em） */
  ls?: number
  /** `*段*` 的字号倍数（参考图里强调的数字常比别的字大一圈） */
  hiK?: number
}

export type Seg = { s: string; hi: boolean; box: boolean }

/** 「*黄字*」「[色块]」标记拆段 */
export function richSegs(str: string): Seg[] {
  const out: Seg[] = []
  let hi = false
  let box = false
  let cur = ''
  const push = (): void => {
    if (cur) out.push({ s: cur, hi, box })
    cur = ''
  }
  for (const ch of str) {
    if (ch === '*') {
      push()
      hi = !hi
    } else if (ch === '[' && !box) {
      push()
      box = true
    } else if (ch === ']' && box) {
      push()
      box = false
    } else cur += ch
  }
  push()
  return out
}

/** 去掉标记后的纯文字 */
export const plain = (str: string): string => richSegs(str).map((s) => s.s).join('')

export function fontOf(g: G, t: TS, size = t.size): string {
  return font(size * g.u, t.family ?? F.hei, t.weight ?? 800, t.italic)
}

function setLs(c: CanvasRenderingContext2D, px: number): void {
  const s = c as CanvasRenderingContext2D & { letterSpacing?: string }
  if (typeof s.letterSpacing === 'string') s.letterSpacing = `${px.toFixed(2)}px`
}

/** 一行字宽（像素） */
export function textW(g: G, str: string, t: TS, size = t.size): number {
  const c = g.c
  c.save()
  setLs(c, (t.ls ?? 0) * size * g.u)
  let w = 0
  if (t.hiK && t.hiK !== 1) {
    for (const s of richSegs(str)) {
      c.font = fontOf(g, t, s.hi ? size * t.hiK : size)
      w += c.measureText(s.s).width
    }
  } else {
    c.font = fontOf(g, t, size)
    w = c.measureText(plain(str)).width
  }
  c.restore()
  return w
}

/** 放得下 maxW 的字号 */
export function fitSize(g: G, str: string, t: TS): number {
  if (!t.maxW || t.maxW <= 0) return t.size
  const w = textW(g, str, t)
  return w > t.maxW && w > 0 ? Math.max(t.size * 0.42, (t.size * t.maxW) / w) : t.size
}

/** 一行字（x,y = 基线中线上的左 / 中 / 右点），k<1 从左往右写出来。返回宽度 */
export function line(g: G, str: string, x: number, y: number, t: TS, k = 1): number {
  if (!str || k <= 0) return 0
  const c = g.c
  const size = fitSize(g, str, t)
  const S = size * g.u
  const segs = richSegs(str)
  // 强调段可以单独放大（hiK），其余段原字号
  const fs = (s: Seg): number => (s.hi && t.hiK ? size * t.hiK : size)
  c.save()
  c.font = fontOf(g, t, size)
  setLs(c, (t.ls ?? 0) * S)
  c.textBaseline = 'middle'
  c.textAlign = 'left'
  const ws = segs.map((s) => {
    c.font = fontOf(g, t, fs(s))
    return c.measureText(s.s).width
  })
  const total = ws.reduce((a, b) => a + b, 0)
  const x0 = t.align === 'left' ? x : t.align === 'right' ? x - total : x - total / 2
  if (k < 1) {
    c.beginPath()
    c.rect(x0 - S, y - S * 1.4, S + (total + S * 0.5) * k, S * 2.8)
    c.clip()
  }
  let cx = x0
  segs.forEach((s, i) => {
    if (s.box) brushBlock(g, cx - S * 0.16, y - S * 0.62, ws[i] + S * 0.32, S * 1.22, t.box ?? YELLOW, 1, i * 7 + 3)
    cx += ws[i]
  })
  cx = x0
  segs.forEach((s, i) => {
    const col = s.box ? t.boxInk ?? INK : s.hi ? t.accent ?? YELLOW : t.color ?? WHITE
    c.font = fontOf(g, t, fs(s))
    if (t.stroke && !s.box) {
      c.lineJoin = 'round'
      c.strokeStyle = t.stroke
      c.lineWidth = (t.strokeW ?? size * 0.14) * g.u
      c.strokeText(s.s, cx, y)
    }
    if (t.shadow && !s.box) {
      c.shadowColor = t.shadow
      c.shadowBlur = S * 0.3
      c.shadowOffsetY = S * 0.05
    }
    c.fillStyle = col
    if (t.bold) {
      c.lineJoin = 'round'
      c.strokeStyle = col
      c.lineWidth = fs(s) * g.u * t.bold
      c.strokeText(s.s, cx, y)
    }
    c.fillText(s.s, cx, y)
    noShadow(c)
    cx += ws[i]
  })
  c.restore()
  return total
}

/** 多行字（逐行写出），返回总高（像素） */
export function lines(g: G, text: string, x: number, y: number, t: TS & { lh?: number }, k = 1): number {
  const rows = text.split('\n')
  const lh = (t.lh ?? 1.3) * t.size * g.u
  rows.forEach((r, i) => line(g, r, x, y + i * lh, t, clamp(k * (rows.length + 0.3) - i * 0.85, 0, 1)))
  return rows.length * lh
}

export type Box = { x0: number; y0: number; x1: number; y1: number }

export type TitleOpt = TS & {
  /** 行高（字号倍数） */
  lh?: number
  /** 每行往右错开（单位） */
  step?: number
  /** 整块旋转（度） */
  rot?: number
  /** 每行字号（覆盖 size） */
  sizes?: number[]
  /** 笔刷下划线颜色（不写不画） */
  swash?: string
  /** 画在第几行下面（默认最后一行） */
  swashLine?: number
  /** 笔刷粗细（单位，默认字号 0.24；垫底时默认 0.5） */
  swashW?: number
  /** 笔刷垫在字后面（粗笔刷当色带，字压在上面，比字更长） */
  swashBack?: boolean
  /** 笔刷两端在默认位置上再挪多少（单位，旋转前）：[起笔 dx, 起笔 dy, 收笔 dx, 收笔 dy] */
  swashOff?: [number, number, number, number]
}

/** 字体预设（排版 / 动效 / 贴纸「排版」共用） */
export const ts = {
  /** 毛笔手写（马善政 → 楷体，补一圈同色描边） */
  brush: (size: number, color = WHITE, x: Partial<TitleOpt> = {}): TitleOpt => ({ size, family: FONT.brush, weight: 700, color, bold: 0.04, ...x }),
  /** 楷体手写 */
  kai: (size: number, color = WHITE, x: Partial<TitleOpt> = {}): TitleOpt => ({ size, family: FONT.kai, weight: 700, color, bold: 0.03, ...x }),
  /** 粗黑体 */
  hei: (size: number, color = WHITE, x: Partial<TitleOpt> = {}): TitleOpt => ({ size, family: FONT.hei, weight: 900, color, ...x }),
  /** 正文 */
  body: (size: number, color = INK, x: Partial<TitleOpt> = {}): TitleOpt => ({ size, family: FONT.hei, weight: 600, color, ...x }),
  /** 英文手写花体 */
  script: (size: number, color = WHITE, x: Partial<TitleOpt> = {}): TitleOpt => ({ size, family: FONT.script, weight: 700, color, ...x }),
  /** 英文粗体 */
  en: (size: number, color = WHITE, x: Partial<TitleOpt> = {}): TitleOpt => ({ size, family: FONT.black, weight: 900, color, ...x })
}

/**
 * 大标题：多行、可错位、可整体倾斜，逐行写出，写完一笔笔刷下划线扫过去。
 * x,y 是第一行的锚点（按 align）。返回整块在画面上的外接框（像素）。
 */
export function title(g: G, text: string, x: number, y: number, o: TitleOpt, k = 1): Box {
  const c = g.c
  const rows = text.split('\n')
  const n = rows.length
  const lh = o.lh ?? 1.2
  const rot = ((o.rot ?? 0) * Math.PI) / 180
  let yy = 0
  const info = rows.map((l, i) => {
    const size = fitSize(g, l, { ...o, size: o.sizes?.[i] ?? o.size })
    if (i > 0) yy += ((size + (o.sizes?.[i - 1] ?? o.size)) / 2) * g.u * lh
    const w = textW(g, l, o, size)
    const lx = (o.step ?? 0) * g.u * i
    const left = o.align === 'left' ? lx : o.align === 'right' ? lx - w : lx - w / 2
    return { l, size, y: yy, x: lx, w, left }
  })
  c.save()
  c.translate(x, y)
  c.rotate(rot)
  const brush = (): void => {
    if (!o.swash) return
    const li = clamp(o.swashLine ?? n - 1, 0, n - 1)
    const r = info[li]
    const S = r.size * g.u
    const [ax, ay, bx, by] = (o.swashOff ?? [0, 0, 0, 0]).map((v) => v * g.u)
    if (o.swashBack) swash(g, r.left - S * 1 + ax, r.y + S * 0.36 + ay, r.left + r.w + S * 0.8 + bx, r.y + S * 0.12 + by, o.swash, sub(k, li / (n + 0.6), (li + 1.2) / (n + 0.6)), o.swashW ?? r.size * 0.5)
    else swash(g, r.left - S * 0.1 + ax, r.y + S * 0.66 + ay, r.left + r.w + S * 0.25 + bx, r.y + S * 0.42 + by, o.swash, sub(k, n / (n + 0.6), 1), o.swashW ?? r.size * 0.24)
  }
  if (o.swashBack) brush()
  info.forEach((r, i) => {
    line(g, r.l, r.x, r.y, { ...o, size: r.size, maxW: undefined }, clamp(k * (n + 0.6) - i, 0, 1))
  })
  if (!o.swashBack) brush()
  c.restore()
  // 外接框
  const pts: Pt[] = []
  info.forEach((r) => {
    const S = r.size * g.u
    pts.push([r.left, r.y - S * 0.6], [r.left + r.w, r.y - S * 0.6], [r.left, r.y + S * 0.7], [r.left + r.w, r.y + S * 0.7])
  })
  const cs = Math.cos(rot)
  const sn = Math.sin(rot)
  const gx = pts.map(([px, py]) => x + px * cs - py * sn)
  const gy = pts.map(([px, py]) => y + px * sn + py * cs)
  return { x0: Math.min(...gx), y0: Math.min(...gy), x1: Math.max(...gx), y1: Math.max(...gy) }
}

// ═══════════════════════════════════════════════════════════════════
// 笔刷
// ═══════════════════════════════════════════════════════════════════

/** 笔刷下划线：起笔圆钝、越往后越细、收笔带尖，按 k 一笔扫出去。thick 单位 */
export function swash(g: G, x0: number, y0: number, x1: number, y1: number, col: string, k = 1, thick = 1.6, bend = 0.5): void {
  if (k <= 0) return
  const c = g.c
  const T = thick * g.u
  const n = 36
  const mx = (x0 + x1) / 2
  const my = (y0 + y1) / 2 + bend * T
  const P = (t: number): Pt => [(1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * mx + t * t * x1, (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * my + t * t * y1]
  const m = Math.max(2, Math.ceil(n * k))
  const top: Pt[] = []
  const bot: Pt[] = []
  for (let i = 0; i <= m; i += 1) {
    const t = Math.min(k, i / n)
    const [px, py] = P(t)
    const [ax, ay] = P(Math.min(1, t + 0.01))
    const [bx, by] = P(Math.max(0, t - 0.01))
    const L = Math.hypot(ax - bx, ay - by) || 1
    const nx = -(ay - by) / L
    const ny = (ax - bx) / L
    const prof = Math.min(1, 0.45 + t / 0.06) * (1 - 0.8 * Math.pow(t, 1.7))
    const w = T * (0.16 + 0.84 * clamp(prof, 0, 1))
    top.push([px + (nx * w) / 2, py + (ny * w) / 2])
    bot.push([px - (nx * w) / 2, py - (ny * w) / 2])
  }
  c.save()
  c.beginPath()
  top.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)))
  for (let i = bot.length - 1; i >= 0; i -= 1) c.lineTo(bot[i][0], bot[i][1])
  c.closePath()
  fillIt(c, col)
  // 飞白：笔画里两道浅色细纹
  c.globalAlpha *= 0.3
  for (let j = 0; j < 2; j += 1) {
    c.beginPath()
    for (let i = 2; i <= m * 0.85; i += 1) {
      const t = Math.min(k, i / n)
      const [px, py] = P(t)
      const off = (j ? 0.2 : -0.14) * T * (1 - t)
      if (i === 2) c.moveTo(px, py + off)
      else c.lineTo(px, py + off)
    }
    strokeIt(c, '#FFFFFF', Math.max(1, T * 0.07))
  }
  c.restore()
}

/** 笔刷色块（荧光笔 / 笔刷标签底）：两头锯齿、上下沿微抖，k 从左往右刷开 */
export function brushBlock(g: G, x: number, y: number, w: number, h: number, col: string, k = 1, seed = 1): void {
  if (k <= 0 || w <= 0) return
  const c = g.c
  const ww = w * clamp(k, 0, 1)
  const n = 12
  c.save()
  c.beginPath()
  c.moveTo(x + h * 0.08, y + h * 0.05)
  for (let i = 1; i <= n; i += 1) c.lineTo(x + (ww * i) / n, y + (hash(i, seed) - 0.5) * h * 0.1)
  for (let i = 1; i <= 5; i += 1) c.lineTo(x + ww - (i % 2) * h * (0.08 + hash(i + 20, seed) * 0.14), y + (h * i) / 5)
  for (let i = n; i >= 0; i -= 1) c.lineTo(x + (ww * i) / n, y + h + (hash(i + 40, seed) - 0.5) * h * 0.1)
  for (let i = 4; i >= 1; i -= 1) c.lineTo(x - (i % 2) * h * (0.06 + hash(i + 60, seed) * 0.1), y + (h * i) / 5)
  c.closePath()
  fillIt(c, col)
  c.globalAlpha *= 0.16
  for (let i = 0; i < 3; i += 1) {
    const yy = y + h * (0.25 + i * 0.25) + (hash(i + 80, seed) - 0.5) * h * 0.1
    c.beginPath()
    c.moveTo(x + ww * 0.12 * hash(i + 90, seed), yy)
    c.lineTo(x + ww * (0.55 + 0.4 * hash(i + 95, seed)), yy)
    strokeIt(c, '#FFFFFF', Math.max(1, h * 0.05))
  }
  c.restore()
}

export type BandOpt = TS & {
  bg: string
  rot?: number
  /** 左右 / 上下留白（字号倍数） */
  padX?: number
  padY?: number
  lh?: number
  /** 固定宽度（单位） */
  w?: number
  /** 干净矩形（倾斜标签）而不是笔刷 */
  clean?: boolean
  /** 圆角（单位，clean 时） */
  radius?: number
  /** 底块带落影 */
  lift?: boolean
  seed?: number
}

/** 笔刷色带 / 倾斜标签：一块色底 + 一到多行字。x,y 是中心。返回宽高（像素） */
export function band(g: G, text: string, x: number, y: number, o: BandOpt, k = 1): { w: number; h: number } {
  if (k <= 0) return { w: 0, h: 0 }
  const c = g.c
  const rows = text.split('\n')
  const S = o.size * g.u
  const lh = o.lh ?? 1.25
  const padX = (o.padX ?? 0.65) * S
  const padY = (o.padY ?? 0.32) * S
  const tw = Math.max(...rows.map((l) => textW(g, l, o)))
  const w = o.w ? o.w * g.u : tw + padX * 2
  const h = S * (1 + (rows.length - 1) * lh) + padY * 2
  c.save()
  c.translate(x, y)
  c.rotate(((o.rot ?? 0) * Math.PI) / 180)
  const kb = eo(sub(k, 0, 0.55))
  if (o.clean) {
    c.save()
    c.beginPath()
    rrSub(c, -w / 2, -h / 2, w * kb, h, Math.min((o.radius ?? 0) * g.u, h / 2))
    if (o.lift) softShadow(g, 0.25, 1.4, 0.4)
    fillIt(c, o.bg)
    c.restore()
  } else {
    if (o.lift) {
      c.save()
      softShadow(g, 0.2, 1.2, 0.3)
      brushBlock(g, -w / 2, -h / 2, w, h, o.bg, kb, o.seed ?? 5)
      c.restore()
    } else brushBlock(g, -w / 2, -h / 2, w, h, o.bg, kb, o.seed ?? 5)
  }
  const tx = o.align === 'left' ? -w / 2 + padX : o.align === 'right' ? w / 2 - padX : 0
  rows.forEach((l, i) => {
    line(g, l, tx, -h / 2 + padY + S * 0.5 + i * S * lh, { ...o, maxW: w - padX * 1.6 }, rowK(k, i, rows.length, 0.3, 0.85, 0.12))
  })
  c.restore()
  return { w, h }
}

export type PillOpt = {
  size: number
  bg: string
  fg: string
  icon?: Ico
  iconCol?: string
  family?: string
  weight?: number | string
  /** 圆角（单位）；不写 = 全圆 */
  radius?: number
  padX?: number
  /** 高（字号倍数，默认 1.9） */
  h?: number
  /** 固定宽（单位） */
  w?: number
  shadow?: boolean
  outline?: string
  rot?: number
  align?: 'center' | 'left' | 'right'
}

/** 胶囊标签（可带小图标）：定位 / 话题 / 支持方 / 关注…… x,y 按 align 定位。返回宽高 */
export function pill(g: G, text: string, x: number, y: number, o: PillOpt, k = 1): { w: number; h: number } {
  const S = o.size * g.u
  const ts: TS = { size: o.size, family: o.family, weight: o.weight ?? 700, color: o.fg }
  const tw = textW(g, text, ts)
  const iw = o.icon ? S * 1.35 : 0
  const padX = (o.padX ?? 0.8) * S
  const w = o.w ? o.w * g.u : tw + iw + padX * 2
  const h = (o.h ?? 1.9) * S
  if (k <= 0) return { w, h }
  const c = g.c
  const r = o.radius === undefined ? h / 2 : Math.min(h / 2, o.radius * g.u)
  const x0 = o.align === 'left' ? x : o.align === 'right' ? x - w : x - w / 2
  const s = 0.6 + 0.4 * eb(k)
  c.save()
  c.translate(x0 + w / 2, y)
  c.rotate(((o.rot ?? 0) * Math.PI) / 180)
  c.scale(s, s)
  c.globalAlpha *= clamp(k * 2, 0, 1)
  c.beginPath()
  rrSub(c, -w / 2, -h / 2, w, h, r)
  if (o.shadow !== false) softShadow(g, 0.18, 1.3, 0.35)
  fillIt(c, o.bg)
  noShadow(c)
  if (o.outline) strokeIt(c, o.outline, Math.max(1, S * 0.08))
  const L = -w / 2 + padX
  if (o.icon) ico(g, o.icon, L + S * 0.5, 0, o.size * 0.48, o.iconCol ?? o.fg)
  const R = w / 2 - padX
  line(g, text, (L + iw + R) / 2, S * 0.04, { ...ts, align: 'center', maxW: R - L - iw })
  c.restore()
  return { w, h }
}

// ═══════════════════════════════════════════════════════════════════
// 纸
// ═══════════════════════════════════════════════════════════════════

/** 撕纸边矩形路径（不 beginPath 以外的事） */
export function tornPath(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, seed = 1, amp = 0, rough = 1): void {
  const a = amp || Math.min(w, h) * 0.04
  const edge = (ax: number, ay: number, bx: number, by: number, nx: number, ny: number, k: number, steps: number): void => {
    for (let i = 0; i < steps; i += 1) {
      const t = i / steps
      const j = (hash(seed * 31 + k * 7 + i, seed) - 0.5) * 2 * a * rough
      c.lineTo(ax + (bx - ax) * t + nx * j, ay + (by - ay) * t + ny * j)
    }
  }
  const sx = Math.max(6, Math.round(w / (a * 2.2)))
  const sy = Math.max(4, Math.round(h / (a * 2.2)))
  c.beginPath()
  c.moveTo(x, y)
  edge(x, y, x + w, y, 0, 1, 1, sx)
  edge(x + w, y, x + w, y + h, 1, 0, 2, sy)
  edge(x + w, y + h, x, y + h, 0, 1, 3, sx)
  edge(x, y + h, x, y, 1, 0, 4, sy)
  c.closePath()
}

/** 一张撕边纸（带落影），x,y 中心 */
export function tornPaper(g: G, x: number, y: number, w: number, h: number, col = '#FFFFFF', seed = 1, rot = 0, lift = true): void {
  const c = g.c
  c.save()
  c.translate(x, y)
  c.rotate((rot * Math.PI) / 180)
  tornPath(c, -w / 2, -h / 2, w, h, seed, Math.min(w, h) * 0.035)
  if (lift) softShadow(g, 0.28, 1.6, 0.5)
  fillIt(c, col)
  c.restore()
}

export type NoteOpt = TS & {
  bg?: string
  rot?: number
  lh?: number
  padX?: number
  padY?: number
  /** 固定宽（单位） */
  w?: number
  /** 每行一条撕纸（参考图里「两行白撕纸条」那种），否则一整张 */
  strips?: boolean
  seed?: number
}

/** 撕纸便条（白纸黑字）。x,y 中心 */
export function tornNote(g: G, text: string, x: number, y: number, o: NoteOpt, k = 1): { w: number; h: number } {
  const c = g.c
  const rows = text.split('\n')
  const S = o.size * g.u
  const lh = o.lh ?? 1.3
  const padX = (o.padX ?? 0.8) * S
  const padY = (o.padY ?? 0.55) * S
  const bg = o.bg ?? '#FFFFFF'
  const ts: TS = { color: INK, weight: 800, ...o, shadow: undefined }
  const n = rows.length
  if (o.strips) {
    const hh = S * 1.55
    let maxW = 0
    rows.forEach((l, i) => {
      const kk = eb(rowK(k, i, n, 0, 0.5, 0.18))
      const tw = textW(g, l, ts)
      const w = (o.w ? o.w * g.u : tw + padX * 2)
      maxW = Math.max(maxW, w)
      if (kk <= 0) return
      const yy = y + (i - (rows.length - 1) / 2) * hh * 1.08
      const xx = x + (o.align === 'left' ? w / 2 : 0) + i * S * 0.3 * (o.align === 'left' ? 1 : 0)
      c.save()
      c.translate(xx, yy)
      c.rotate((((o.rot ?? -3) + (i % 2 ? 1.5 : -1)) * Math.PI) / 180)
      c.scale(0.7 + 0.3 * kk, 0.7 + 0.3 * kk)
      c.globalAlpha *= clamp(kk * 2, 0, 1)
      tornPath(c, -w / 2, -hh / 2, w, hh, (o.seed ?? 3) + i * 5, S * 0.08)
      softShadow(g, 0.25, 1.4, 0.4)
      fillIt(c, bg)
      noShadow(c)
      line(g, l, 0, S * 0.05, { ...ts, align: 'center', maxW: w - padX }, rowK(k, i, n, 0.2, 0.7, 0.18))
      c.restore()
    })
    return { w: maxW, h: rows.length * hh * 1.08 }
  }
  const tw = Math.max(...rows.map((l) => textW(g, l, ts)))
  const w = o.w ? o.w * g.u : tw + padX * 2
  const h = S * (1 + (rows.length - 1) * lh) + padY * 2
  const kk = eb(sub(k, 0, 0.45))
  if (kk <= 0) return { w, h }
  c.save()
  c.translate(x, y)
  c.rotate(((o.rot ?? -3) * Math.PI) / 180)
  c.scale(0.75 + 0.25 * kk, 0.75 + 0.25 * kk)
  c.globalAlpha *= clamp(kk * 2, 0, 1)
  tornPath(c, -w / 2, -h / 2, w, h, o.seed ?? 3, S * 0.1)
  softShadow(g, 0.26, 1.6, 0.5)
  fillIt(c, bg)
  noShadow(c)
  const tx = o.align === 'left' ? -w / 2 + padX : o.align === 'right' ? w / 2 - padX : 0
  rows.forEach((l, i) => line(g, l, tx, -h / 2 + padY + S * 0.5 + i * S * lh, { ...ts, maxW: w - padX * 1.6 }, rowK(k, i, n, 0.25, 0.75, 0.15)))
  c.restore()
  return { w, h }
}

/** 半透明和纸胶带（w 单位，宽高比 3:1），x,y 中心 */
export function tape(g: G, x: number, y: number, w: number, rot: number, col = 'rgba(245,232,200,0.82)', k = 1): void {
  if (k <= 0) return
  const c = g.c
  const ww = w * g.u * eo(k)
  const hh = w * g.u * 0.32
  c.save()
  c.translate(x, y)
  c.rotate((rot * Math.PI) / 180)
  c.beginPath()
  c.moveTo(-ww / 2, -hh / 2)
  for (let i = 0; i <= 4; i += 1) c.lineTo(-ww / 2 + (i % 2) * hh * 0.14, -hh / 2 + (hh * i) / 4)
  c.lineTo(ww / 2, hh / 2)
  for (let i = 4; i >= 0; i -= 1) c.lineTo(ww / 2 - (i % 2) * hh * 0.14, -hh / 2 + (hh * i) / 4)
  c.closePath()
  softShadow(g, 0.14, 0.8, 0.15)
  fillIt(c, col)
  c.restore()
}

export type StickyOpt = TS & { bg: string; rot?: number; w: number; h: number; lh?: number; tape?: boolean; fold?: boolean }

/** 彩色便签（顶上一截胶带，右下角卷起）。x,y 中心，w/h 单位 */
export function sticky(g: G, text: string, x: number, y: number, o: StickyOpt, k = 1): void {
  const kk = eb(sub(k, 0, 0.5))
  if (kk <= 0) return
  const c = g.c
  const W = o.w * g.u
  const H = o.h * g.u
  c.save()
  c.translate(x, y)
  c.rotate(((o.rot ?? 0) * Math.PI) / 180)
  c.scale(kk, kk)
  c.beginPath()
  c.moveTo(-W / 2, -H / 2)
  c.lineTo(W / 2, -H / 2)
  c.lineTo(W / 2, H / 2 - H * 0.12)
  c.quadraticCurveTo(W / 2 - W * 0.02, H / 2, W / 2 - W * 0.16, H / 2)
  c.lineTo(-W / 2, H / 2)
  c.closePath()
  softShadow(g, 0.26, 1.8, 0.7)
  fillIt(c, o.bg)
  noShadow(c)
  if (o.fold !== false) {
    c.beginPath()
    c.moveTo(W / 2, H / 2 - H * 0.12)
    c.quadraticCurveTo(W / 2 - W * 0.1, H / 2 - H * 0.1, W / 2 - W * 0.16, H / 2)
    fillIt(c, 'rgba(0,0,0,0.08)')
  }
  if (o.tape !== false) tape(g, 0, -H / 2, o.w * 0.42, 3)
  const rows = text.split('\n')
  const S = o.size * g.u
  const lh = (o.lh ?? 1.35) * S
  const top = -((rows.length - 1) * lh) / 2 + H * 0.02
  const tx = o.align === 'left' ? -W / 2 + S * 0.8 : 0
  rows.forEach((l, i) => line(g, l, tx, top + i * lh, { color: INK, weight: 800, ...o, maxW: W - S * 1.2 }, rowK(k, i, rows.length, 0.35, 0.8, 0.14)))
  c.restore()
}

// ═══════════════════════════════════════════════════════════════════
// 气泡 / 字幕
// ═══════════════════════════════════════════════════════════════════

export type BubbleOpt = TS & {
  bg?: string
  /** 固定宽（单位） */
  w?: number
  /** 尾巴：bl 左下 / br 右下 / left / right / none */
  tail?: 'bl' | 'br' | 'left' | 'right' | 'none'
  padX?: number
  padY?: number
  lh?: number
  radius?: number
  outline?: string
  /** 描边粗细（单位；不写 = 字号 0.08） */
  outlineW?: number
  lift?: boolean
}

/** 大白对话气泡（一到三行字）。x,y 中心。返回宽高 */
export function bubble(g: G, text: string, x: number, y: number, o: BubbleOpt, k = 1): { w: number; h: number } {
  const c = g.c
  const rows = text.split('\n')
  const S = o.size * g.u
  const lh = (o.lh ?? 1.4) * S
  const padX = (o.padX ?? 1.1) * S
  const padY = (o.padY ?? 0.8) * S
  const ts: TS = { color: INK, weight: 600, align: 'left', ...o, shadow: undefined }
  const tw = Math.max(...rows.map((l) => textW(g, l, ts)))
  const w = o.w ? o.w * g.u : tw + padX * 2
  const h = S + (rows.length - 1) * lh + padY * 2
  const kk = eb(sub(k, 0, 0.45))
  if (kk <= 0) return { w, h }
  const r = Math.min(h / 2, (o.radius ?? 3.2) * g.u)
  c.save()
  c.translate(x, y)
  const ox = o.tail === 'bl' || o.tail === 'left' ? -w / 2 : o.tail === 'br' || o.tail === 'right' ? w / 2 : 0
  c.translate(ox, h / 2)
  c.scale(0.5 + 0.5 * kk, 0.5 + 0.5 * kk)
  c.translate(-ox, -h / 2)
  c.globalAlpha *= clamp(kk * 2, 0, 1)
  c.beginPath()
  rrSub(c, -w / 2, -h / 2, w, h, r)
  const tail = o.tail ?? 'none'
  if (tail === 'bl' || tail === 'br') {
    const sx = tail === 'bl' ? -w / 2 + r * 0.9 : w / 2 - r * 0.9
    const d = tail === 'bl' ? -1 : 1
    c.moveTo(sx - d * S * 0.5, h / 2 - 1)
    c.lineTo(sx + d * S * 0.15, h / 2 + S * 0.75)
    c.lineTo(sx + d * S * 0.65, h / 2 - 1)
  } else if (tail === 'left' || tail === 'right') {
    const d = tail === 'left' ? -1 : 1
    c.moveTo(d * (w / 2 - 1), -S * 0.35)
    c.lineTo(d * (w / 2 + S * 0.7), S * 0.1)
    c.lineTo(d * (w / 2 - 1), S * 0.45)
  }
  if (o.lift !== false) softShadow(g, 0.2, 1.8, 0.5)
  fillIt(c, o.bg ?? WHITE)
  noShadow(c)
  if (o.outline) strokeIt(c, o.outline, o.outlineW ? o.outlineW * g.u : Math.max(1, S * 0.08))
  const tx = ts.align === 'center' ? 0 : ts.align === 'right' ? w / 2 - padX : -w / 2 + padX
  rows.forEach((l, i) => line(g, l, tx, -h / 2 + padY + S * 0.5 + i * lh, { ...ts, maxW: w - padX * 2 }, rowK(k, i, rows.length, 0.3, 0.8, 0.2)))
  c.restore()
  return { w, h }
}

export type CapOpt = TS & {
  bg?: string
  outline?: string
  /** 四角括号 */
  brackets?: boolean
  /** 右下角「…」三点 */
  dots?: boolean
  w?: number
  lh?: number
  padX?: number
  padY?: number
  radius?: number
}

/** 字幕胶囊（深色半透明底 + 可选白描边 / 四角括号 / 三点）。x,y 中心 */
export function caption(g: G, text: string, x: number, y: number, o: CapOpt, k = 1): { w: number; h: number } {
  const c = g.c
  const rows = text.split('\n')
  const S = o.size * g.u
  const lh = (o.lh ?? 1.4) * S
  const padX = (o.padX ?? 1.2) * S
  const padY = (o.padY ?? 0.75) * S
  const ts: TS = { color: WHITE, weight: 600, align: 'center', ...o, shadow: undefined }
  const tw = Math.max(...rows.map((l) => textW(g, l, ts)))
  const w = o.w ? o.w * g.u : tw + padX * 2 + (o.dots ? S * 1.6 : 0)
  const h = S + (rows.length - 1) * lh + padY * 2
  const kk = eo(sub(k, 0, 0.4))
  if (kk <= 0) return { w, h }
  const r = Math.min(h / 2, (o.radius ?? 99) * g.u)
  c.save()
  c.translate(x, y)
  c.globalAlpha *= kk
  c.beginPath()
  rrSub(c, -(w / 2) * (0.85 + 0.15 * kk), -h / 2, w * (0.85 + 0.15 * kk), h, r)
  fillIt(c, o.bg ?? 'rgba(14,16,22,0.62)')
  if (o.outline) strokeIt(c, o.outline, Math.max(1, S * 0.07))
  if (o.brackets) {
    const L = S * 0.9
    const bx = w / 2 + S * 0.3
    const by = h / 2 + S * 0.25
    c.beginPath()
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      c.moveTo(sx * bx, sy * by - sy * L)
      c.lineTo(sx * bx, sy * by)
      c.lineTo(sx * bx - sx * L, sy * by)
    }
    strokeIt(c, o.outline ?? WHITE, Math.max(1, S * 0.1))
  }
  const tx = ts.align === 'left' ? -w / 2 + padX : ts.align === 'right' ? w / 2 - padX : o.dots ? -S * 0.8 : 0
  rows.forEach((l, i) => line(g, l, tx, -h / 2 + padY + S * 0.5 + i * lh, { ...ts, maxW: w - padX * 2 }, rowK(k, i, rows.length, 0.25, 0.8, 0.2)))
  if (o.dots) {
    for (let i = 0; i < 3; i += 1) {
      const b = g.still ? 0 : Math.max(0, Math.sin((g.t * 2.4 - i * 0.25) * TAU)) * S * 0.25
      c.beginPath()
      c.arc(w / 2 - padX * 0.9 - (2 - i) * S * 0.55, h / 2 - padY - S * 0.2 - b, S * 0.16, 0, TAU)
      fillIt(c, ts.color ?? WHITE)
    }
  }
  c.restore()
  return { w, h }
}

/** 大引号（open = “，否则 ”）。s 单位 */
export function quote(g: G, x: number, y: number, s: number, col: string, open = true, k = 1): void {
  if (k <= 0) return
  const c = g.c
  const R = s * g.u
  const kk = eb(k)
  c.save()
  c.translate(x, y)
  c.scale(kk, kk)
  if (!open) c.rotate(Math.PI)
  for (let i = 0; i < 2; i += 1) {
    const ox = (i - 0.5) * R * 0.95
    c.beginPath()
    c.arc(ox, R * 0.18, R * 0.36, 0, TAU)
    c.moveTo(ox - R * 0.33, R * 0.08)
    c.quadraticCurveTo(ox - R * 0.3, -R * 0.55, ox + R * 0.25, -R * 0.7)
    c.lineTo(ox + R * 0.3, -R * 0.55)
    c.quadraticCurveTo(ox - R * 0.05, -R * 0.4, ox, R * 0.0)
    fillIt(c, col)
  }
  c.restore()
}

/** 竖排字：每行一列（从左到右排列），逐字落下。x,y = 第一列第一个字的中心 */
export function vtext(g: G, text: string, x: number, y: number, t: TS & { gap?: number; colGap?: number; rtl?: boolean }, k = 1): void {
  const cols = text.split('\n')
  const S = t.size * g.u
  const gap = (t.gap ?? 1.12) * S
  const cg = (t.colGap ?? 1.35) * S
  let idx = 0
  const total = cols.reduce((n, col) => n + [...col].length, 0)
  cols.forEach((col, ci) => {
    const cx = x + (t.rtl ? -1 : 1) * ci * cg
      ;[...col].forEach((ch, i) => {
        const kk = sub(k, (idx / Math.max(1, total)) * 0.8, (idx / Math.max(1, total)) * 0.8 + 0.25)
        idx += 1
        if (kk <= 0) return
        g.c.save()
        g.c.globalAlpha *= kk
        line(g, ch, cx, y + i * gap - (1 - kk) * S * 0.4, { ...t, align: 'center', maxW: undefined })
        g.c.restore()
      })
  })
}

// ═══════════════════════════════════════════════════════════════════
// 作者
// ═══════════════════════════════════════════════════════════════════

/** 占位头像：渐变圆 + 白色人像剪影 + 白环。r 单位；ringW 环宽（单位，0 = 半径的 0.12） */
export function avatar(g: G, x: number, y: number, r: number, a = '#9DB8D9', b = '#5C7BA6', ring = WHITE, ringW = 0): void {
  const c = g.c
  const R = r * g.u
  c.save()
  c.beginPath()
  c.arc(x, y, R, 0, TAU)
  const gr = c.createLinearGradient(x, y - R, x, y + R)
  gr.addColorStop(0, a)
  gr.addColorStop(1, b)
  softShadow(g, 0.22, 1.2, 0.3)
  fillIt(c, gr)
  noShadow(c)
  c.save()
  c.beginPath()
  c.arc(x, y, R, 0, TAU)
  c.clip()
  c.beginPath()
  c.arc(x, y - R * 0.18, R * 0.36, 0, TAU)
  c.moveTo(x - R * 0.72, y + R)
  c.quadraticCurveTo(x - R * 0.7, y + R * 0.28, x, y + R * 0.26)
  c.quadraticCurveTo(x + R * 0.7, y + R * 0.28, x + R * 0.72, y + R)
  c.closePath()
  fillIt(c, 'rgba(255,255,255,0.92)')
  c.restore()
  if (ring) {
    c.beginPath()
    c.arc(x, y, R, 0, TAU)
    strokeIt(c, ring, ringW > 0 ? Math.max(1, ringW * g.u) : Math.max(1.2, R * 0.12))
  }
  c.restore()
}

export type AuthorOpt = {
  /** 头像半径（单位） */
  r?: number
  /** 名字字号（单位） */
  size?: number
  ink?: string
  subInk?: string
  /** 副标灰胶囊底（不写 = 纯文字） */
  subBg?: string
  /** 文字在头像哪一侧 */
  side?: 'right' | 'left'
  ring?: string
  a?: string
  b?: string
  shadow?: string
  /** 名字 / 副标最宽多少像素 */
  maxW?: number
}

/** 作者名片：头像 + 名字 + 副标。x,y 是头像中心 */
export function author(g: G, name: string, subText: string, x: number, y: number, o: AuthorOpt = {}, k = 1): void {
  if (k <= 0) return
  const c = g.c
  const r = o.r ?? 4.4
  const size = o.size ?? 3
  const S = size * g.u
  const kk = eb(sub(k, 0, 0.5))
  c.save()
  c.translate(x, y)
  c.scale(kk, kk)
  c.translate(-x, -y)
  avatar(g, x, y, r, o.a, o.b, o.ring ?? WHITE)
  c.restore()
  const side = o.side ?? 'right'
  const tx = side === 'right' ? x + (r + 1.6) * g.u : x - (r + 1.6) * g.u
  const align = side === 'right' ? 'left' : 'right'
  const kt = sub(k, 0.25, 0.8)
  line(g, name, tx, y - S * 0.62, { size, weight: 800, color: o.ink ?? WHITE, align, shadow: o.shadow, maxW: o.maxW }, kt)
  if (subText) {
    if (o.subBg) {
      pill(g, subText, tx - (align === 'right' ? 0 : S * 0.15), y + S * 0.72, { size: size * 0.7, bg: o.subBg, fg: o.subInk ?? INK, weight: 600, padX: 0.75, h: 1.75, align, shadow: false }, kt)
    } else line(g, subText, tx, y + S * 0.7, { size: size * 0.72, weight: 500, color: o.subInk ?? 'rgba(255,255,255,0.78)', align, shadow: o.shadow, maxW: o.maxW }, kt)
  }
}

/** 小字说明（页脚 / 占位文字条的替代），多行 */
export function note(g: G, text: string, x: number, y: number, col: string, size = 2.2, align: 'left' | 'center' | 'right' = 'left', k = 1, weight = 500): number {
  return lines(g, text, x, y, { size, color: col, weight, align, lh: 1.45 }, k)
}

/** 闪烁的白色描边心（列表结尾的那种 ♡） */
export function tinyHeart(g: G, x: number, y: number, s: number, col: string, k = 1): void {
  if (k <= 0) return
  const c = g.c
  const R = s * g.u * eb(k) * (1 + wave(g, 1.1) * 0.06)
  c.save()
  c.translate(x, y)
  c.rotate(0.2)
  c.beginPath()
  c.moveTo(0, R * 0.92)
  c.bezierCurveTo(-R * 0.15, R * 0.78, -R * 1.08, R * 0.22, -R, -R * 0.28)
  c.bezierCurveTo(-R * 0.94, -R * 0.86, -R * 0.26, -R, 0, -R * 0.5)
  c.bezierCurveTo(R * 0.26, -R, R * 0.94, -R * 0.86, R, -R * 0.28)
  c.bezierCurveTo(R * 1.08, R * 0.22, R * 0.15, R * 0.78, 0, R * 0.92)
  strokeIt(c, col, Math.max(1, R * 0.16))
  c.restore()
}

// ═══════════════════════════════════════════════════════════════════
// 斜排行 / 双股笔刷 / 名片（灵感墙 P10 量出来的那套，动效 / 贴纸「排版」共用）
// ═══════════════════════════════════════════════════════════════════

/** 标题里的一行：首字中心 (x, y)、行宽 w、字号 s（像素），角度 a（弧度）。挂笔刷 / 涂鸦用 */
export type Row = { x: number; y: number; w: number; s: number; a: number }

/** 一行斜排字的几何（不画）：p = 首字中心（center = 行中心），size 字号，deg 角度 */
export function rowInfo(g: G, s: string, p: Pt, size0: number, deg: number, o: TitleOpt, center = false): Row {
  const a = (deg * Math.PI) / 180
  const size = fitSize(g, s, { ...o, size: size0 })
  const w = textW(g, s, { ...o, size })
  const S = size * g.u
  const back = center ? w / 2 - S / 2 : 0
  return { x: p[0] - back * Math.cos(a), y: p[1] - back * Math.sin(a), w, s: S, a }
}

/** 行上的一点：首字中心沿行方向 s、垂直行方向（往下为正）t 单位；end = 从行尾（最后一个字外沿）起量 */
export function onRow(g: G, r: Row, s: number, t: number, end = false): Pt {
  const d = (end ? r.w - r.s / 2 : 0) + s * g.u
  const e = t * g.u
  return [r.x + d * Math.cos(r.a) - e * Math.sin(r.a), r.y + d * Math.sin(r.a) + e * Math.cos(r.a)]
}

/**
 * 斜排多行字：第 i 行首字中心 = c[i]（像素；行数比 c 多时按最后两行的间距往下推；center = c 是行中心），
 * 字号 sz[i]、角度 rot[i]（度；不够用最后一个）。pre(r, i) 在写这一行之前调用（垫色带）。逐行写出。
 */
export function rowsAt(g: G, text: string, c: Pt[], sz: number[], rot: number[], o: TitleOpt, k: number, x: { center?: boolean; pre?: (r: Row, i: number) => void } = {}): { rows: Row[]; box: Box } {
  const ls = text.split('\n')
  const n = ls.length
  const rows: Row[] = []
  const box: Box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }
  ls.forEach((s, i) => {
    const j = Math.min(i, c.length - 1)
    let p: Pt = c[j]
    if (i > j) {
      const q: Pt = c.length > 1 ? c[j - 1] : [p[0], p[1] - sz[0] * 1.35 * g.u]
      p = [p[0] + (p[0] - q[0]) * (i - j), p[1] + (p[1] - q[1]) * (i - j)]
    }
    const size = sz[Math.min(i, sz.length - 1)]
    const deg = rot[Math.min(i, rot.length - 1)]
    const r = rowInfo(g, s, p, size, deg, o, x.center)
    x.pre?.(r, i)
    const h = r.s / 2
    const b = title(g, s, r.x - h * Math.cos(r.a), r.y - h * Math.sin(r.a), { ...o, size, sizes: undefined, rot: deg, align: 'left', swash: undefined }, clamp(k * (n + 0.6) - i, 0, 1))
    rows.push(r)
    box.x0 = Math.min(box.x0, b.x0)
    box.y0 = Math.min(box.y0, b.y0)
    box.x1 = Math.max(box.x1, b.x1)
    box.y1 = Math.max(box.y1, b.y1)
  })
  return { rows, box }
}

/** 两股并排的笔刷（参考图的黄笔刷是两笔叠出来的）：第二股往下错开 gap 单位、晚一点起笔、细一点 */
export function swash2(g: G, p0: Pt, p1: Pt, col: string, k: number, w: number, gap = 0.95, bend = 0.25): void {
  if (k <= 0) return
  swash(g, p0[0], p0[1], p1[0], p1[1], col, sub(k, 0, 0.75), w, bend)
  const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1
  const nx = (-(p1[1] - p0[1]) / L) * gap * g.u
  const ny = ((p1[0] - p0[0]) / L) * gap * g.u
  const at = (f: number): Pt => [p0[0] + (p1[0] - p0[0]) * f + nx, p0[1] + (p1[1] - p0[1]) * f + ny]
  const a = at(0.05)
  const b = at(0.88)
  swash(g, a[0], a[1], b[0], b[1], col, sub(k, 0.2, 1), w * 0.7, bend)
}

/** 笔刷收笔处折一小笔（参考图笔刷尾巴的「＜」）：从 p 沿 deg 方向往回 len、往下 drop 单位（len 负 = 往前，drop 负 = 往上） */
export function swashTail(g: G, p: Pt, deg: number, col: string, k: number, len: number, drop: number, w: number): void {
  const a = (deg * Math.PI) / 180
  const L = len * g.u
  const D = drop * g.u
  swash(g, p[0], p[1], p[0] - L * Math.cos(a) - D * Math.sin(a), p[1] - L * Math.sin(a) + D * Math.cos(a), col, k, w, 0.15)
}

/** 干笔块路径（brushBlock 同款：两头锯齿、上下沿微抖），只加子路径；几块一起填，重叠处不叠色 */
function roughSub(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, seed: number): void {
  const n = 12
  c.moveTo(x + h * 0.08, y + h * 0.05)
  for (let i = 1; i <= n; i += 1) c.lineTo(x + (w * i) / n, y + (hash(i, seed) - 0.5) * h * 0.1)
  for (let i = 1; i <= 5; i += 1) c.lineTo(x + w - (i % 2) * h * (0.08 + hash(i + 20, seed) * 0.14), y + (h * i) / 5)
  for (let i = n; i >= 0; i -= 1) c.lineTo(x + (w * i) / n, y + h + (hash(i + 40, seed) - 0.5) * h * 0.1)
  for (let i = 4; i >= 1; i -= 1) c.lineTo(x - (i % 2) * h * (0.06 + hash(i + 60, seed) * 0.1), y + (h * i) / 5)
  c.closePath()
}

/**
 * 垫在几行字后面的干笔色带（一次填充）：bands[i] = [这一行, 往前伸, 往后伸, 上沿, 下沿]（单位；上下沿是离这一行
 * 中线的距离，上沿为负），都按第一行的斜角排。k 从左往右刷开。
 */
export function rowBands(g: G, bands: Array<[Row, number, number, number, number]>, col: string, k: number): void {
  if (k <= 0 || !bands.length) return
  const c = g.c
  const u = g.u
  const r0 = bands[0][0]
  const kk = eo(k)
  c.save()
  c.translate(r0.x, r0.y)
  c.rotate(r0.a)
  c.beginPath()
  bands.forEach(([r, pre, post, top, bot], i) => {
    const dx = r.x - r0.x
    const dy = r.y - r0.y
    const lx = dx * Math.cos(r0.a) + dy * Math.sin(r0.a)
    const ly = -dx * Math.sin(r0.a) + dy * Math.cos(r0.a)
    roughSub(c, lx - r.s / 2 - pre * u, ly + top * u, (r.w + (pre + post) * u) * kk, (bot - top) * u, 3 + i * 4)
  })
  fillIt(c, col)
  c.restore()
}

/**
 * 作者名片的量法（单位）：头像半径 r / 白环 ring；名字字号 size、离头像边 gap、中线偏移 dy；副标字号 sub、中线偏移 subDy；
 * pill = 副标垫胶囊（底色），pillL = 胶囊左边相对名字左边、pillH 高、pillPad 字两边留白；
 * below = 名字 / 副标居中排在头像下面（两行中线离头像中心）；face = 头像是口播圆格（只写字）
 */
export type AuthorCardOpt = {
  r: number
  ring?: number
  size: number
  ink?: string
  wt?: number
  gap?: number
  dy?: number
  sub?: number
  subDy?: number
  subInk?: string
  subWt?: number
  pill?: string
  pillL?: number
  pillH?: number
  pillPad?: number
  below?: [number, number]
  shadow?: string
  face?: boolean
}

/**
 * 灵感墙里量过的几种名片：pill 白胶囊副标（01）/ plain 纯文字（05）/ below 头像在上（04）/ light 浅色底深字灰胶囊（06）。
 * 动效 / 贴纸「排版」的名片样式就用这几套
 */
export const CARD_STYLES: Record<'pill' | 'plain' | 'below' | 'light', AuthorCardOpt> = {
  pill: { r: 9.75, ring: 0.75, size: 5, gap: 4.65, dy: -2.7, sub: 4, subDy: 5.4, subInk: '#3A3F4A', pill: 'rgba(255,255,255,0.92)', pillL: -5, pillH: 8, pillPad: 5, shadow: SH },
  plain: { r: 7.9, size: 4.3, gap: 3, dy: -2.5, sub: 3.5, subDy: 3.8, shadow: SH },
  below: { r: 8.75, size: 4.4, below: [14.1, 19.75], sub: 3.35, shadow: SH },
  light: { r: 8.1, size: 4.75, ink: INK, gap: 4.4, dy: -2.25, sub: 4, subDy: 4.7, subInk: '#6B6F78', subWt: 500, pill: 'rgba(0,0,0,0.08)', pillL: -2.15, pillH: 6.9, pillPad: 3.25 }
}

/** 名片（非 below）从头像中心到名字 / 副标最右边有多远（像素） */
export function authorCardRight(g: G, name: string, subText: string, n: AuthorCardOpt): number {
  const u = g.u
  const ss = n.sub ?? n.size * 0.75
  const nx = (n.r + (n.gap ?? 3)) * u
  const wn = textW(g, name, { size: n.size, weight: n.wt ?? 800 })
  const ws = subText ? textW(g, subText, { size: ss, weight: n.subWt ?? (n.pill ? 600 : 500) }) : 0
  return Math.max(nx + wn, n.pill ? nx + ((n.pillL ?? -1.5) + 2 * (n.pillPad ?? 1.5)) * u + ws : nx + ws)
}

/** 几条字里最宽那条（像素） */
export function widestW(g: G, items: string[], t: TS): number {
  return items.reduce((m, it) => Math.max(m, textW(g, it, t)), 0)
}

/** 压字描边：深色字配白边、浅色字配深边（压在任何底上都看得清） */
export function edgeFor(ink: string): string {
  const h = ink.trim().replace('#', '')
  const full = h.length === 3 ? h.split('').map((ch) => ch + ch).join('') : h
  const n = /^[0-9a-fA-F]{6}$/.test(full) ? parseInt(full, 16) : 0xffffff
  const l = (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255
  return l < 0.5 ? 'rgba(255,255,255,0.92)' : 'rgba(20,24,32,0.85)'
}

/** 作者名片（灵感墙那套）：头像 + 名字 + 副标，x,y = 头像中心（像素）；right = 名字 / 副标最远写到的像素（离它留 2.5 单位） */
export function authorCard(g: G, name: string, subText: string, x: number, y: number, n: AuthorCardOpt, k: number, right = Infinity): void {
  if (k <= 0) return
  const c = g.c
  const u = g.u
  const kt = sub(k, 0.25, 0.8)
  const ss = n.sub ?? n.size * 0.75
  const nx = x + (n.r + (n.gap ?? 3)) * u
  // 副标胶囊垫在头像后面（参考图胶囊左端压在头像边上）
  if (!n.below && n.pill && subText) {
    pill(g, subText, nx + (n.pillL ?? -1.5) * u, y + (n.subDy ?? 4) * u, { size: ss, bg: n.pill, fg: n.subInk ?? INK, weight: n.subWt ?? 600, padX: (n.pillPad ?? 1.5) / ss, h: (n.pillH ?? ss * 1.8) / ss, align: 'left', shadow: false }, kt)
  }
  if (!n.face) {
    const kk = eb(sub(k, 0, 0.5))
    c.save()
    c.translate(x, y)
    c.scale(kk, kk)
    c.translate(-x, -y)
    avatar(g, x, y, n.r, undefined, undefined, WHITE, n.ring ?? n.r * 0.085)
    c.restore()
  }
  const wt = n.wt ?? 800
  const ink = n.ink ?? WHITE
  const subInk = n.subInk ?? 'rgba(255,255,255,0.8)'
  if (n.below) {
    line(g, name, x, y + n.below[0] * u, { size: n.size, weight: wt, color: ink, shadow: n.shadow }, kt)
    line(g, subText, x, y + n.below[1] * u, { size: ss, weight: n.subWt ?? 500, color: subInk, shadow: n.shadow }, kt)
    return
  }
  const maxW = Math.max(8 * u, right - nx - 2.5 * u)
  line(g, name, nx, y + (n.dy ?? -2.2) * u, { size: n.size, weight: wt, color: ink, align: 'left', shadow: n.shadow, maxW }, kt)
  if (!n.pill) line(g, subText, nx, y + (n.subDy ?? 3.4) * u, { size: ss, weight: n.subWt ?? 500, color: subInk, align: 'left', shadow: n.shadow, maxW }, kt)
}

/** 定位条（灵感墙 02）：白圆角条 + 下沿小尾巴 + 实心定位标 + 粗字。x = 左边，y = 中线（像素），从左边弹出 */
export function pinBar(g: G, text: string, x: number, y: number, col: string, k: number): void {
  if (k <= 0) return
  const c = g.c
  const u = g.u
  const tw = textW(g, text, { size: 3.9, weight: 800 })
  const w = 9.75 * u + tw + 4.8 * u
  const h = 9.6 * u
  const s = 0.6 + 0.4 * eb(k)
  c.save()
  c.translate(x, y)
  c.scale(s, s)
  c.globalAlpha *= clamp(k * 2, 0, 1)
  c.beginPath()
  rrSub(c, 0, -h / 2, w, h, 1.9 * u)
  const tx = w - 12.2 * u
  c.moveTo(tx - 1.5 * u, h / 2 - 1)
  c.lineTo(tx + 0.3 * u, h / 2 + 2.6 * u)
  c.lineTo(tx + 1.5 * u, h / 2 - 1)
  softShadow(g, 0.2, 1.4, 0.4)
  fillIt(c, WHITE)
  noShadow(c)
  pinMark(g, 4.75 * u, 0, 2.2, col)
  line(g, text, 9.75 * u, 0.1 * u, { size: 3.9, weight: 800, color: INK, align: 'left' })
  c.restore()
}

/** pinBar 的总宽（像素）：贴纸 / 动效按它居中 */
export function pinBarW(g: G, text: string): number {
  return 9.75 * g.u + textW(g, text, { size: 3.9, weight: 800 }) + 4.8 * g.u
}

/** 蓝色双气泡图标（灵感墙 09 标题条右端）：后面一个浅蓝、前面一个实心带三个白点。x,y 中心，弹出 */
export function chatIcon(g: G, x: number, y: number, col: string, k: number): void {
  if (k <= 0) return
  const c = g.c
  const u = g.u
  const s = eb(k)
  const blob = (bx: number, by: number, w: number, h: number, d: number): void => {
    c.beginPath()
    rrSub(c, bx - w / 2, by - h / 2, w, h, h * 0.45)
    const tx = bx + d * w * 0.24
    c.moveTo(tx - 1.1 * u, by + h / 2 - 1)
    c.lineTo(tx + d * 1.4 * u, by + h / 2 + 2 * u)
    c.lineTo(tx + 1.1 * u, by + h / 2 - 1)
  }
  c.save()
  c.translate(x, y)
  c.scale(s, s)
  c.globalAlpha *= clamp(k * 2, 0, 1)
  blob(2.3 * u, -1.7 * u, 7.6 * u, 5.4 * u, 1)
  fillIt(c, 'rgba(126,176,244,0.9)')
  blob(-1.3 * u, 0.9 * u, 8.8 * u, 6.4 * u, -1)
  fillIt(c, col)
  c.beginPath()
  for (let i = -1; i <= 1; i += 1) {
    const dx = -1.3 * u + i * 2.2 * u
    c.moveTo(dx + 0.6 * u, 0.9 * u)
    c.arc(dx, 0.9 * u, 0.6 * u, 0, TAU)
  }
  fillIt(c, WHITE)
  c.restore()
}
