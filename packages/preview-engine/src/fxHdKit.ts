/**
 * 律动图文 风格6「手绘讲解台」共用画笔：纸面、手绘描边（粗黑、轻微不齐）+ 硬投影、马克笔手写字、胶囊、胶带、箭头、圈、
 * 波浪线、荧光笔、斜线填充、图标、场记板小人、示意缩略图；轻微摇晃（sway）和 24 种入场动画（present）。
 * 「描边画出 / 打字 / 涂色 / 逐条」这几种入场要改到内容本身：present() 设好模块级的 DRAW / TYPE / FILL / STAG，画笔读它们。
 */
import { clamp, clamp01, easeInOut, easeOut, lerp, prog, type Box } from './fxCleanKit'
export type Ctx = CanvasRenderingContext2D
export type { Box }
const PI = Math.PI
const TAU = PI * 2
export type Theme = {
  kind: string; paper: string; dot: string; ink: string; card: string; soft: string; muted: string
  red: string; yellow: string; green: string; blue: string; purple: string; orange: string
  /** 轮换用的点缀色（数据条、胶囊、便签） */
  acc: string[]
  dark: boolean
}
const PAPER: Record<string, { paper: string; dot: string; dark?: boolean }> = {
  dot: { paper: '#f1e9d8', dot: '#d3c8b1' },
  grid: { paper: '#f3eee3', dot: '#ddd3c1' },
  line: { paper: '#f5f0e4', dot: '#cfdbe6' },
  kraft: { paper: '#e3cfae', dot: '#c7ae88' },
  white: { paper: '#fbfaf6', dot: '#dedbd3' },
  mint: { paper: '#e5f0e6', dot: '#bdd3c1' },
  pink: { paper: '#f7e6e3', dot: '#e2c3bd' },
  dark: { paper: '#2b3a33', dot: '#4b5d53', dark: true }
}
type Acc = { red: string; yellow: string; green: string; blue: string; purple: string; orange: string }
const ACCENT: Record<string, Acc> = {
  warm: { red: '#e0533d', yellow: '#f5c445', green: '#74c69d', blue: '#8cbbe9', purple: '#b8a7e6', orange: '#f2a33a' },
  ocean: { red: '#2f7fd8', yellow: '#ffd166', green: '#5cc8b8', blue: '#9cc9f2', purple: '#a9b4f0', orange: '#4aa3df' },
  berry: { red: '#d9467a', yellow: '#f9c74f', green: '#8fd3a8', blue: '#a7c5eb', purple: '#c9a3e6', orange: '#ef7b9b' },
  forest: { red: '#3c9a5f', yellow: '#f2cf5b', green: '#9fd8a9', blue: '#9ec9d9', purple: '#c4b7de', orange: '#d39a3a' },
  mono: { red: '#d8452f', yellow: '#e9e3d2', green: '#d5d0c4', blue: '#cfd3d6', purple: '#d9d3cb', orange: '#d8452f' }
}
export function hdTheme(paper = 'dot', accent = 'warm'): Theme {
  const p = PAPER[paper] ?? { paper: '#f1e9d8', dot: '#d3c8b1' }
  const a = ACCENT[accent] ?? (ACCENT.warm as Acc)
  const dark = Boolean(p.dark)
  return {
    kind: PAPER[paper] ? paper : 'dot', paper: p.paper, dot: p.dot,
    ink: dark ? '#f3efe4' : '#1e1d1b', card: dark ? '#33443c' : '#fffdf7', soft: dark ? '#3d5047' : '#f4efe3', muted: dark ? '#b9c4bd' : '#7b746a',
    ...a, acc: [a.yellow, a.green, a.blue, a.purple, a.orange, a.red], dark
  }
}
/** 随包开源字体，后面是系统兜底 */
export const HD_FONTS: Record<string, string> = {
  marker: '"LXGW Marker Gothic","KB Marker","Noto Sans SC","Microsoft YaHei",sans-serif',
  kuaile: '"ZCOOL KuaiLe","KB KuaiLe","Noto Sans SC","Microsoft YaHei",sans-serif',
  longcang: '"Long Cang","KB LongCang","Noto Serif SC","KaiTi",serif',
  sans: '"Noto Sans SC","Microsoft YaHei",sans-serif',
  douyin: '"Douyin Sans","KB Douyin","Noto Sans SC","Microsoft YaHei",sans-serif'
}
export const fontOf = (key: string): string => HD_FONTS[key] ?? (HD_FONTS.marker as string)
/** 画笔环境（每个元素算一次往下传） */
export type HdEnv = {
  /** 这个元素出现了几秒 */
  t: number
  /** 效果条内的秒（循环、摇晃用） */
  time: number
  S: number
  th: Theme
  seed: number
  /** 线宽、硬投影偏移、圆角 */
  lw: number
  sh: number
  r: number
  /** 标题字体 / 正文字体 */
  font: string
  body: string
  /** 摇晃幅度（0 = 不晃）、摇一次几秒、线条抖动 */
  wob: number
  wobSec: number
  boil: boolean
  /** 斜线填充间距倍数 */
  hatch: number
}
// 入场动画对内容的影响（present 设好，画笔读）
let DRAW = 1
let TYPE = 1
let FILL = 1
let STAG = 1
/** 第 i 条从第几秒开始出现（「逐条出现」入场时更慢） */
export const itemAt = (i: number, base = 0.3, gap = 0.22): number => base + i * gap * STAG
export const rnd = (a: number): number => {
  const x = Math.sin(a * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}
export const ease = easeInOut
export { clamp, clamp01, lerp, prog, easeOut }
export const back = (t: number): number => {
  const x = clamp01(t) - 1
  return 1 + 2.4 * x * x * x + 1.4 * x * x
}
export const pop = (t: number, a: number, d = 0.35): number => back(prog(t, a, d))
/** 两个框有没有重叠（留 gap） */
export const hits = (a: Box, b: Box, gap = 0): boolean => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap
export const inset = (b: Box, d: number, dy = d): Box => ({ x: b.x + d, y: b.y + dy, w: Math.max(1, b.w - d * 2), h: Math.max(1, b.h - dy * 2) })
export const sub = (b: Box, x: number, y: number, w: number, h: number): Box => ({ x: b.x + b.w * x, y: b.y + b.h * y, w: b.w * w, h: b.h * h })
/** 按列 / 行均分一个框 */
export function cols(b: Box, n: number, gap: number): Box[] {
  const w = (b.w - gap * (n - 1)) / n
  return Array.from({ length: n }, (_, i) => ({ x: b.x + i * (w + gap), y: b.y, w, h: b.h }))
}
export function rows(b: Box, n: number, gap: number): Box[] {
  const h = (b.h - gap * (n - 1)) / n
  return Array.from({ length: n }, (_, i) => ({ x: b.x, y: b.y + i * (h + gap), w: b.w, h }))
}
/** 在框里放一个宽高比为 ar 的最大框（居中，或按 ax / ay 靠边） */
export function fitIn(b: Box, ar: number, ax = 0.5, ay = 0.5): Box {
  let w = b.w
  let h = w / ar
  if (h > b.h) {
    h = b.h
    w = h * ar
  }
  return { x: b.x + (b.w - w) * ax, y: b.y + (b.h - h) * ay, w, h }
}
// ── 手绘线：路径点沿法线轻微偏移，像手画的；boil = 线条每 1/8 秒换一次（抖动线） ──
type Pt = { x: number; y: number }
function jitterSeed(e: HdEnv, seed: number): number {
  return seed + (e.boil ? Math.floor(e.time * 8) * 13.7 : 0)
}
function wob(i: number, s: number): number {
  return Math.sin(i * 0.61 + s * 3.1) * 0.6 + Math.sin(i * 1.73 + s * 7.7) * 0.4
}
/** 圆角矩形一圈的点（顺时针，闭合） */
function rrPts(b: Box, r: number, step: number): Pt[] {
  const rr = Math.max(0, Math.min(r, b.w / 2, b.h / 2))
  const pts: Pt[] = []
  const edge = (x1: number, y1: number, x2: number, y2: number): void => {
    const n = Math.max(1, Math.round(Math.hypot(x2 - x1, y2 - y1) / step))
    for (let i = 0; i < n; i++) pts.push({ x: lerp(x1, x2, i / n), y: lerp(y1, y2, i / n) })
  }
  const arc = (cx: number, cy: number, a0: number): void => {
    const n = Math.max(2, Math.round((rr * PI) / 2 / step))
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * (PI / 2)
      pts.push({ x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr })
    }
  }
  edge(b.x + rr, b.y, b.x + b.w - rr, b.y)
  arc(b.x + b.w - rr, b.y + rr, -PI / 2)
  edge(b.x + b.w, b.y + rr, b.x + b.w, b.y + b.h - rr)
  arc(b.x + b.w - rr, b.y + b.h - rr, 0)
  edge(b.x + b.w - rr, b.y + b.h, b.x + rr, b.y + b.h)
  arc(b.x + rr, b.y + b.h - rr, PI / 2)
  edge(b.x, b.y + b.h - rr, b.x, b.y + rr)
  arc(b.x + rr, b.y + rr, PI)
  return pts
}
function ellPts(cx: number, cy: number, rx: number, ry: number, step: number): Pt[] {
  const n = Math.max(16, Math.round((TAU * Math.max(rx, ry)) / step))
  return Array.from({ length: n }, (_, i) => ({ x: cx + Math.cos((i / n) * TAU - PI / 2) * rx, y: cy + Math.sin((i / n) * TAU - PI / 2) * ry }))
}
/** 点 → 路径（闭合时按法线方向抖），返回路径和周长 */
function toPath(pts: Pt[], closed: boolean, jit: number, s: number): { p: Path2D; len: number } {
  const p = new Path2D()
  let len = 0
  const n = pts.length
  const out: Pt[] = pts.map((q, i) => {
    const a = pts[(i - 1 + n) % n] as Pt
    const b = pts[(i + 1) % n] as Pt
    const dx = b.x - a.x
    const dy = b.y - a.y
    const d = Math.hypot(dx, dy) || 1
    const o = wob(i, s) * jit
    return { x: q.x - (dy / d) * o, y: q.y + (dx / d) * o }
  })
  out.forEach((q, i) => {
    if (i === 0) p.moveTo(q.x, q.y)
    else {
      const prev = out[i - 1] as Pt
      len += Math.hypot(q.x - prev.x, q.y - prev.y)
      p.lineTo(q.x, q.y)
    }
  })
  if (closed && n > 1) {
    const f = out[0] as Pt
    const l = out[n - 1] as Pt
    len += Math.hypot(f.x - l.x, f.y - l.y)
    p.closePath()
  }
  return { p, len }
}
export type Shape = { p: Path2D; len: number }
const jitOf = (e: HdEnv): number => e.S * 0.0016
export const rrShape = (b: Box, r: number, e: HdEnv, seed = e.seed): Shape => toPath(rrPts(b, r, e.S * 0.035), true, jitOf(e), jitterSeed(e, seed))
export const ellShape = (cx: number, cy: number, rx: number, ry: number, e: HdEnv, seed = e.seed): Shape => toPath(ellPts(cx, cy, rx, ry, e.S * 0.03), true, jitOf(e), jitterSeed(e, seed))
export function polyShape(pts: Pt[], closed: boolean, e: HdEnv, seed = e.seed, jit = 1): Shape {
  // 长边补点，抖动才均匀
  const dense: Pt[] = []
  const step = e.S * 0.04
  const n = pts.length
  for (let i = 0; i < n; i++) {
    const a = pts[i] as Pt
    const b = pts[(i + 1) % n] as Pt
    if (!closed && i === n - 1) {
      dense.push(a)
      break
    }
    const k = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / step))
    for (let j = 0; j < k; j++) dense.push({ x: lerp(a.x, b.x, j / k), y: lerp(a.y, b.y, j / k) })
  }
  return toPath(dense, closed, jitOf(e) * jit, jitterSeed(e, seed))
}
/** 描边进行到哪（「手绘描边」入场时从 0 走到 1），填色在描边快画完时才出来 */
export const fillK = (): number => (DRAW < 1 ? clamp01((DRAW - 0.55) / 0.45) : 1) * FILL
export function inkStroke(c: Ctx, sh: Shape, e: HdEnv, color = e.th.ink, lw = e.lw): void {
  if (DRAW <= 0.001 || lw <= 0) return
  c.save()
  c.strokeStyle = color
  c.lineWidth = lw
  c.lineJoin = 'round'
  c.lineCap = 'round'
  if (DRAW < 1) c.setLineDash([sh.len * DRAW, sh.len + 10])
  c.stroke(sh.p)
  c.restore()
}
/** 填色；「涂鸦填色」入场时按马克笔一道道涂满 */
export function inkFill(c: Ctx, sh: Shape, color: string, e: HdEnv, b?: Box): void {
  const k = fillK()
  if (k <= 0.001) return
  c.save()
  if (FILL < 1 && b) {
    c.clip(sh.p)
    c.strokeStyle = color
    c.lineCap = 'round'
    c.lineWidth = e.S * 0.05
    const n = Math.ceil((b.w + b.h) / (e.S * 0.035))
    const m = Math.floor(n * FILL)
    for (let i = 0; i <= m; i++) {
      const d = (i / n) * (b.w + b.h)
      c.beginPath()
      c.moveTo(b.x + d - b.h, b.y + b.h + e.S * 0.02)
      c.lineTo(b.x + d, b.y - e.S * 0.02)
      c.stroke()
    }
  } else {
    if (DRAW < 1) c.globalAlpha *= k
    c.fillStyle = color
    c.fill(sh.p)
  }
  c.restore()
}
/** 卡片底：硬投影 + 填色 + 粗描边 */
export function hdBox(c: Ctx, b: Box, e: HdEnv, o: { fill?: string; r?: number; shadow?: number; seed?: number; stroke?: string; lw?: number } = {}): Shape {
  const sh = rrShape(b, o.r ?? e.r, e, o.seed ?? e.seed)
  const off = e.sh * (o.shadow ?? 1)
  if (off > 0.2 && fillK() > 0.01) {
    c.save()
    c.translate(off, off)
    c.globalAlpha *= fillK() * (e.th.dark ? 0.6 : 1)
    c.fillStyle = e.th.dark ? '#141a17' : e.th.ink
    c.fill(sh.p)
    c.restore()
  }
  inkFill(c, sh, o.fill ?? e.th.card, e, b)
  inkStroke(c, sh, e, o.stroke ?? e.th.ink, o.lw ?? e.lw)
  return sh
}
// ── 字：**重点** 换强调色；「打字」入场时只露出前面一部分字；放不下就缩字号 ──
export type Ch = { ch: string; hot: boolean }
export function chars(raw: string): Ch[] {
  const out: Ch[] = []
  let hot = false
  const s = String(raw ?? '')
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '*' && s[i + 1] === '*') {
      hot = !hot
      i++
      continue
    }
    out.push({ ch: s[i] as string, hot })
  }
  return out
}
export const plainText = (raw: string): string => String(raw ?? '').replace(/\*\*/g, '')
export type TextO = { font?: string; color?: string; hot?: string; align?: CanvasTextAlign; maxW?: number; weight?: number; mark?: string; alpha?: number }
const setF = (c: Ctx, size: number, font: string, weight = 400): void => {
  c.font = `${weight} ${Math.max(1, size).toFixed(1)}px ${font}`
}
export function charsW(c: Ctx, cs: Ch[], size: number, font: string, weight = 400): number {
  setF(c, size, font, weight)
  return c.measureText(cs.map((x) => x.ch).join('')).width
}
/** 一行字（基线居中）；返回实际字号 */
export function hdLine(c: Ctx, raw: string | Ch[], x: number, y: number, size: number, e: HdEnv, o: TextO = {}): number {
  const cs = typeof raw === 'string' ? chars(raw) : raw
  if (!cs.length) return size
  const font = o.font ?? e.font
  let s = size
  if (o.maxW && o.maxW > 0) {
    const w = charsW(c, cs, s, font, o.weight)
    if (w > o.maxW) s = Math.max(size * 0.45, (s * o.maxW) / w)
  }
  const shown = TYPE < 1 ? Math.ceil(cs.length * TYPE) : cs.length
  const total = charsW(c, cs, s, font, o.weight)
  let cx = o.align === 'center' ? x - total / 2 : o.align === 'right' ? x - total : x
  c.save()
  if (o.alpha !== undefined) c.globalAlpha *= clamp01(o.alpha)
  setF(c, s, font, o.weight)
  c.textBaseline = 'middle'
  c.textAlign = 'left'
  // 重点词底下垫一道荧光笔
  if (o.mark) {
    let mx = cx
    for (const ch of cs.slice(0, shown)) {
      const w = c.measureText(ch.ch).width
      if (ch.hot) {
        c.fillStyle = o.mark
        c.fillRect(mx - s * 0.03, y + s * 0.02, w + s * 0.06, s * 0.36)
      }
      mx += w
    }
  }
  for (const ch of cs.slice(0, shown)) {
    c.fillStyle = ch.hot ? (o.hot ?? e.th.red) : (o.color ?? e.th.ink)
    c.fillText(ch.ch, cx, y)
    cx += c.measureText(ch.ch).width
  }
  c.restore()
  return s
}
/** 按字宽折行（中文逐字、英文按词），最多 maxLines 行，超出的并进最后一行（再由缩字号兜底） */
export function wrap(c: Ctx, raw: string, size: number, font: string, maxW: number, maxLines = 3): Ch[][] {
  const parts = String(raw ?? '').split(/\/|\n/)
  const lines: Ch[][] = []
  setF(c, size, font)
  for (const part of parts) {
    const cs = chars(part)
    let cur: Ch[] = []
    let w = 0
    for (let i = 0; i < cs.length; i++) {
      const ch = cs[i] as Ch
      const cw = c.measureText(ch.ch).width
      if (w + cw > maxW && cur.length) {
        // 英文单词不拆：退回到上一个空格
        const sp = /[A-Za-z0-9]/.test(ch.ch) ? cur.map((x) => x.ch).lastIndexOf(' ') : -1
        if (sp > 0) {
          lines.push(cur.slice(0, sp))
          cur = cur.slice(sp + 1)
          w = c.measureText(cur.map((x) => x.ch).join('')).width
        } else {
          // 标点不放行首
          if (/[，。！？、；：,.!?;:）」』”]/.test(ch.ch)) {
            cur.push(ch)
            lines.push(cur)
            cur = []
            w = 0
            continue
          }
          lines.push(cur)
          cur = []
          w = 0
        }
      }
      cur.push(ch)
      w += cw
    }
    if (cur.length) lines.push(cur)
  }
  if (lines.length > maxLines) {
    const keep = lines.slice(0, maxLines - 1)
    keep.push(lines.slice(maxLines - 1).flat())
    return keep
  }
  return lines
}
/** 一段字放进框里：先按 size 折行，放不下就缩，直到行数和高度都放得下；返回占了多高 */
export function hdPara(c: Ctx, raw: string, b: Box, size: number, e: HdEnv, o: TextO & { maxLines?: number; valign?: 'top' | 'middle'; lh?: number } = {}): number {
  const font = o.font ?? e.font
  const lh = o.lh ?? 1.32
  let s = size
  let lines = wrap(c, raw, s, font, b.w, o.maxLines ?? 3)
  for (let k = 0; k < 8; k++) {
    const wide = Math.max(...lines.map((l) => charsW(c, l, s, font, o.weight)))
    if (lines.length * s * lh <= b.h && wide <= b.w + 1) break
    s *= 0.9
    lines = wrap(c, raw, s, font, b.w, o.maxLines ?? 3)
  }
  const hh = lines.length * s * lh
  const y0 = o.valign === 'middle' ? b.y + (b.h - hh) / 2 : b.y
  const x = o.align === 'center' ? b.x + b.w / 2 : o.align === 'right' ? b.x + b.w : b.x
  lines.forEach((l, i) => hdLine(c, l, x, y0 + (i + 0.5) * s * lh, s, e, { ...o, maxW: b.w }))
  return hh
}
// ── 装饰 ─────────────────────────────────────────────────────────────
/** 胶囊标签（硬投影 + 描边），返回占位；align = 胶囊以 x 为左 / 中 / 右 */
export function pill(c: Ctx, text: string, x: number, y: number, size: number, fill: string, e: HdEnv, align: CanvasTextAlign = 'left', o: { color?: string; maxW?: number; shadow?: number } = {}): Box {
  const cs = chars(text)
  let s = size
  const font = e.font
  let tw = charsW(c, cs, s, font)
  const padX = s * 0.6
  if (o.maxW && tw + padX * 2 > o.maxW) {
    s = Math.max(size * 0.5, (s * (o.maxW - padX * 2)) / tw)
    tw = charsW(c, cs, s, font)
  }
  const w = tw + s * 1.2
  const h = s * 1.55
  const bx = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x
  const b = { x: bx, y: y - h / 2, w, h }
  hdBox(c, b, e, { fill, r: h / 2, shadow: o.shadow ?? 0.6, seed: e.seed + text.length })
  hdLine(c, cs, b.x + w / 2, y + s * 0.04, s, e, { align: 'center', color: o.color ?? e.th.ink })
  return b
}
/** 纸胶带（半透明、两头锯齿） */
export function tape(c: Ctx, cx: number, cy: number, w: number, h: number, rot: number, color: string, a = 1): void {
  if (fillK() <= 0.01 || a <= 0.01) return
  c.save()
  c.translate(cx, cy)
  c.rotate(rot)
  c.globalAlpha *= 0.82 * a * fillK()
  c.fillStyle = color
  c.beginPath()
  const n = 6
  c.moveTo(-w / 2, -h / 2)
  c.lineTo(w / 2, -h / 2)
  for (let i = 0; i <= n; i++) c.lineTo(w / 2 + (i % 2 ? -h * 0.12 : 0), -h / 2 + (h * i) / n)
  c.lineTo(-w / 2, h / 2)
  for (let i = n; i >= 0; i--) c.lineTo(-w / 2 + (i % 2 ? h * 0.12 : 0), -h / 2 + (h * i) / n)
  c.closePath()
  c.fill()
  c.globalAlpha *= 0.35
  c.fillStyle = '#ffffff'
  c.fillRect(-w / 2, -h / 2, w, h * 0.3)
  c.restore()
}
/** 三色圆点（窗口左上角） */
export function dots3(c: Ctx, x: number, y: number, r: number, e: HdEnv): number {
  const cs = [e.th.red, e.th.yellow, e.th.green]
  cs.forEach((col, i) => {
    const sh = ellShape(x + r + i * r * 2.7, y, r, r, e, e.seed + i * 3)
    inkFill(c, sh, col, e)
    inkStroke(c, sh, e, e.th.ink, e.lw * 0.7)
  })
  return x + r * 2 + r * 2.7 * 2
}
/** 手绘箭头（带一点弯），head = 箭头大小 */
export function arrow(c: Ctx, x1: number, y1: number, x2: number, y2: number, e: HdEnv, o: { bend?: number; color?: string; head?: number; lw?: number; k?: number } = {}): void {
  const k = clamp01(o.k ?? 1)
  if (k <= 0.01) return
  const bend = o.bend ?? 0.12
  const mx = (x1 + x2) / 2 - (y2 - y1) * bend
  const my = (y1 + y2) / 2 + (x2 - x1) * bend
  const pts: Pt[] = []
  const n = 18
  for (let i = 0; i <= Math.round(n * k); i++) {
    const u = i / n
    pts.push({ x: (1 - u) ** 2 * x1 + 2 * (1 - u) * u * mx + u * u * x2, y: (1 - u) ** 2 * y1 + 2 * (1 - u) * u * my + u * u * y2 })
  }
  if (pts.length < 2) return
  inkStroke(c, polyShape(pts, false, e, e.seed + 5, 0.6), e, o.color ?? e.th.ink, o.lw ?? e.lw * 0.9)
  if (k < 0.98) return
  const a = pts[pts.length - 1] as Pt
  const b = pts[pts.length - 3] as Pt
  const ang = Math.atan2(a.y - b.y, a.x - b.x)
  const hs = o.head ?? e.S * 0.022
  const tip = polyShape([{ x: a.x + Math.cos(ang + 2.5) * hs, y: a.y + Math.sin(ang + 2.5) * hs }, a, { x: a.x + Math.cos(ang - 2.5) * hs, y: a.y + Math.sin(ang - 2.5) * hs }], false, e, e.seed + 9, 0.3)
  inkStroke(c, tip, e, o.color ?? e.th.ink, o.lw ?? e.lw * 0.9)
}
/** 手绘圈（不完全闭合、多绕一点），k = 画到哪 */
export function scribbleRing(c: Ctx, b: Box, e: HdEnv, color: string, k = 1, lw = e.lw): void {
  const pts: Pt[] = []
  const n = 40
  const end = 1.12 * clamp01(k)
  for (let i = 0; i <= Math.round(n * end); i++) {
    const a = -PI * 0.8 + (i / n) * TAU
    const r = 1 + 0.05 * Math.sin(i * 0.5 + e.seed)
    pts.push({ x: b.x + b.w / 2 + Math.cos(a) * (b.w / 2) * r, y: b.y + b.h / 2 + Math.sin(a) * (b.h / 2) * r * (1 + i / n / 14) })
  }
  if (pts.length > 1) inkStroke(c, polyShape(pts, false, e, e.seed + 2, 0.5), e, color, lw)
}
/** 波浪下划线 */
export function waveLine(c: Ctx, x1: number, x2: number, y: number, e: HdEnv, color: string, k = 1, amp = e.S * 0.006): void {
  const pts: Pt[] = []
  const n = Math.max(6, Math.round((x2 - x1) / (e.S * 0.018)))
  for (let i = 0; i <= Math.round(n * clamp01(k)); i++) pts.push({ x: lerp(x1, x2, i / n), y: y + Math.sin(i * 1.3) * amp })
  if (pts.length > 1) inkStroke(c, polyShape(pts, false, e, e.seed + 4, 0.3), e, color, e.lw * 1.1)
}
/** 荧光笔一道（半透明，按 k 从左涂到右） */
export function marker(c: Ctx, b: Box, color: string, k = 1, a = 0.55): void {
  if (k <= 0.01) return
  c.save()
  c.globalAlpha *= a
  c.fillStyle = color
  c.beginPath()
  const w = b.w * clamp01(k)
  c.moveTo(b.x, b.y + b.h * 0.1)
  c.lineTo(b.x + w, b.y)
  c.lineTo(b.x + w, b.y + b.h)
  c.lineTo(b.x, b.y + b.h * 0.92)
  c.closePath()
  c.fill()
  c.restore()
}
/** 斜线填充（数据条、柱子里的那种） */
export function hatch(c: Ctx, b: Box, color: string, e: HdEnv, gap = e.S * 0.016): void {
  if (b.w < 1 || b.h < 1) return
  c.save()
  c.beginPath()
  c.rect(b.x, b.y, b.w, b.h)
  c.clip()
  c.strokeStyle = color
  c.lineWidth = Math.max(1, e.S * 0.004)
  const g = gap * e.hatch
  for (let d = -b.h; d < b.w + b.h; d += g) {
    c.beginPath()
    c.moveTo(b.x + d, b.y + b.h)
    c.lineTo(b.x + d + b.h, b.y)
    c.stroke()
  }
  c.restore()
}
/** 五角星 */
export function star(c: Ctx, cx: number, cy: number, r: number, fill: string, e: HdEnv, k = 1): void {
  if (k <= 0.01) return
  const pts: Pt[] = []
  for (let i = 0; i < 10; i++) {
    const rr = (i % 2 ? r * 0.45 : r) * k
    const a = -PI / 2 + (i * PI) / 5
    pts.push({ x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr })
  }
  const sh = polyShape(pts, true, e, e.seed + 7, 0.4)
  inkFill(c, sh, fill, e)
  inkStroke(c, sh, e, e.th.ink, e.lw * 0.8)
}
/** 强调短撇（头像旁边那两三道） */
export function ticks(c: Ctx, cx: number, cy: number, r: number, a0: number, e: HdEnv, n = 3): void {
  for (let i = 0; i < n; i++) {
    const a = a0 + (i - (n - 1) / 2) * 0.42
    const p1 = { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r }
    const p2 = { x: cx + Math.cos(a) * r * 1.28, y: cy + Math.sin(a) * r * 1.28 }
    inkStroke(c, polyShape([p1, p2], false, e, e.seed + i, 0.2), e, e.th.ink, e.lw * 0.85)
  }
}
// ── 手绘图标（r = 半径；描边用墨色，fill 是主色） ─────────────────────
export function icon(c: Ctx, name: string, cx: number, cy: number, r: number, e: HdEnv, fill = e.th.yellow): void {
  const P = (x: number, y: number): Pt => ({ x: cx + x * r, y: cy + y * r })
  const line = (pts: Pt[], closed = false, col?: string, lw = e.lw * 0.85): Shape => {
    const sh = polyShape(pts, closed, e, e.seed + pts.length, 0.35)
    if (closed && col) inkFill(c, sh, col, e)
    inkStroke(c, sh, e, e.th.ink, lw)
    return sh
  }
  const ell = (x: number, y: number, rx: number, ry: number, col?: string): void => {
    const sh = ellShape(cx + x * r, cy + y * r, rx * r, ry * r, e, e.seed + rx * 10)
    if (col) inkFill(c, sh, col, e)
    inkStroke(c, sh, e, e.th.ink, e.lw * 0.85)
  }
  switch (name) {
    case 'check': ell(0, 0, 1, 1, e.th.green); line([P(-0.45, 0), P(-0.1, 0.38), P(0.5, -0.38)], false, undefined, e.lw * 1.1); break
    case 'cross': ell(0, 0, 1, 1, e.th.red); line([P(-0.38, -0.38), P(0.38, 0.38)], false, undefined, e.lw * 1.1); line([P(0.38, -0.38), P(-0.38, 0.38)], false, undefined, e.lw * 1.1); break
    case 'question': {
      ell(0, 0, 1, 1, fill)
      c.save()
      c.fillStyle = e.th.ink
      c.font = `400 ${r * 1.4}px ${e.font}`
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText('?', cx, cy + r * 0.06)
      c.restore()
      break
    }
    case 'eye': line([P(-1, 0), P(-0.5, -0.5), P(0.5, -0.5), P(1, 0), P(0.5, 0.5), P(-0.5, 0.5)], true, '#ffffff'); ell(0, 0, 0.32, 0.32, e.th.ink); break
    case 'bulb': ell(0, -0.2, 0.7, 0.7, fill); line([P(-0.3, 0.5), P(-0.3, 0.9), P(0.3, 0.9), P(0.3, 0.5)], true, '#ffffff'); break
    case 'heart': line([P(0, 0.8), P(-0.9, -0.1), P(-0.8, -0.6), P(-0.4, -0.8), P(0, -0.45), P(0.4, -0.8), P(0.8, -0.6), P(0.9, -0.1)], true, e.th.red); break
    case 'play': ell(0, 0, 1, 1, e.th.red); line([P(-0.28, -0.42), P(0.45, 0), P(-0.28, 0.42)], true, '#ffffff'); break
    case 'folder': line([P(-1, -0.6), P(-0.3, -0.6), P(-0.15, -0.4), P(1, -0.4), P(1, 0.75), P(-1, 0.75)], true, fill); break
    case 'tv': line([P(-1, -0.55), P(1, -0.55), P(1, 0.6), P(-1, 0.6)], true, fill); line([P(-0.35, -0.95), P(0, -0.58), P(0.35, -0.95)]); line([P(-0.5, 0.6), P(-0.6, 0.9)]); line([P(0.5, 0.6), P(0.6, 0.9)]); break
    case 'phone': line([P(-0.5, -1), P(0.5, -1), P(0.5, 1), P(-0.5, 1)], true, fill); line([P(-0.15, 0.8), P(0.15, 0.8)]); break
    case 'laptop': line([P(-0.8, -0.7), P(0.8, -0.7), P(0.8, 0.35), P(-0.8, 0.35)], true, fill); line([P(-1, 0.35), P(1, 0.35), P(0.9, 0.6), P(-0.9, 0.6)], true, '#ffffff'); break
    case 'cursor': line([P(-0.5, -0.9), P(0.6, 0.2), P(0.05, 0.25), P(0.3, 0.85), P(0.05, 0.95), P(-0.2, 0.35), P(-0.5, 0.6)], true, '#ffffff'); break
    case 'clock': ell(0, 0, 1, 1, '#ffffff'); line([P(0, -0.6), P(0, 0), P(0.45, 0.25)], false, undefined, e.lw); break
    case 'search': ell(-0.2, -0.2, 0.62, 0.62, '#ffffff'); line([P(0.25, 0.25), P(0.9, 0.9)], false, undefined, e.lw * 1.4); break
    case 'thumb': line([P(-0.9, -0.1), P(-0.45, -0.1), P(-0.45, 0.85), P(-0.9, 0.85)], true, fill); line([P(-0.45, -0.1), P(-0.1, -0.9), P(0.15, -0.8), P(0.05, -0.25), P(0.85, -0.25), P(0.75, 0.85), P(-0.45, 0.85)], true, fill); break
    case 'bell': line([P(-0.7, 0.55), P(-0.55, -0.3), P(0, -0.8), P(0.55, -0.3), P(0.7, 0.55)], true, fill); ell(0, 0.72, 0.18, 0.18, e.th.ink); break
    case 'crown': line([P(-0.9, 0.55), P(-0.9, -0.5), P(-0.45, -0.05), P(0, -0.7), P(0.45, -0.05), P(0.9, -0.5), P(0.9, 0.55)], true, e.th.yellow); break
    case 'eraser': line([P(-0.9, 0.2), P(-0.1, -0.6), P(0.9, 0.2), P(0.1, 1)], true, e.th.purple || fill); break
    case 'scissors': ell(-0.45, 0.55, 0.3, 0.3); ell(0.45, 0.55, 0.3, 0.3); line([P(-0.3, 0.3), P(0.5, -0.9)]); line([P(0.3, 0.3), P(-0.5, -0.9)]); break
    case 'user': ell(0, -0.35, 0.42, 0.42, fill); line([P(-0.8, 0.95), P(-0.6, 0.3), P(0.6, 0.3), P(0.8, 0.95)], true, fill); break
    case 'star': star(c, cx, cy, r, fill, e); break
    case 'lock': line([P(-0.7, -0.1), P(0.7, -0.1), P(0.7, 0.9), P(-0.7, 0.9)], true, fill); line([P(-0.4, -0.1), P(-0.4, -0.6), P(0.4, -0.6), P(0.4, -0.1)]); break
    case 'film': line([P(-1, -0.7), P(1, -0.7), P(1, 0.7), P(-1, 0.7)], true, fill); line([P(-0.6, -0.7), P(-0.6, 0.7)]); line([P(0.6, -0.7), P(0.6, 0.7)]); break
    default: ell(0, 0, 1, 1, fill)
  }
}
// ── 纸面 ─────────────────────────────────────────────────────────────
/** gap = 点阵 / 格子间距倍数；drift = 纸面纹路每秒挪多少（0 = 不动） */
export function hdPaper(c: Ctx, W: number, H: number, th: Theme, time: number, gap = 1, drift = 0): void {
  const S = Math.min(W, H)
  c.save()
  c.fillStyle = th.paper
  c.fillRect(0, 0, W, H)
  const g = S * 0.045 * Math.max(0.3, gap)
  const ox = (time * drift * S * 0.01) % g
  const oy = (time * drift * S * 0.006) % g
  c.fillStyle = th.dot
  c.strokeStyle = th.dot
  if (th.kind === 'grid') {
    c.lineWidth = Math.max(1, S * 0.0012)
    c.beginPath()
    for (let x = ox; x < W; x += g) c.moveTo(x, 0), c.lineTo(x, H)
    for (let y = oy; y < H; y += g) c.moveTo(0, y), c.lineTo(W, y)
    c.stroke()
  } else if (th.kind === 'line') {
    c.lineWidth = Math.max(1, S * 0.0016)
    c.beginPath()
    for (let y = oy + g; y < H; y += g * 1.2) c.moveTo(0, y), c.lineTo(W, y)
    c.stroke()
    c.strokeStyle = '#e6a5a0'
    c.beginPath()
    c.moveTo(W * 0.035, 0)
    c.lineTo(W * 0.035, H)
    c.stroke()
  } else {
    const r = S * (th.kind === 'white' ? 0.0022 : 0.0028)
    for (let y = oy + g / 2; y < H; y += g) for (let x = ox + g / 2; x < W; x += g) c.fillRect(x - r, y - r, r * 2, r * 2)
  }
  if (th.kind === 'kraft' || th.kind === 'dark') {
    // 纸纤维 / 粉笔灰：固定的小斑点
    c.globalAlpha = th.kind === 'dark' ? 0.12 : 0.18
    c.fillStyle = th.kind === 'dark' ? '#ffffff' : '#8a6d45'
    for (let i = 0; i < 260; i++) c.fillRect(rnd(i) * W, rnd(i + 99) * H, S * 0.003 * (0.5 + rnd(i + 7)), S * 0.0012)
  }
  c.restore()
}
// ── 轻微摇晃：每个元素绕自己中心轻轻晃（角度 ≈ ±0.35°，上下 ≈ ±0.25% 短边），各自相位不同 ──
export function sway(c: Ctx, b: Box, e: HdEnv, seed: number, k = 1): void {
  if (e.wob <= 0) return
  const w = (TAU / Math.max(0.4, e.wobSec)) * e.time
  const a = e.wob * k * 0.0062 * Math.sin(w + seed * 1.7)
  const dy = e.wob * k * e.S * 0.0024 * Math.sin(w * 0.83 + seed * 2.3)
  const cx = b.x + b.w / 2
  const cy = b.y + b.h / 2
  c.translate(cx, cy + dy)
  c.rotate(a)
  c.translate(-cx, -cy)
}
// ── 入场 / 出场动画 ──────────────────────────────────────────────────
/** 入场用时倍数（打字、描边、涂色、逐条这几种本身就要慢一些） */
export const ANIM_LEN: Record<string, number> = { A02: 2.2, A11: 2.6, A19: 2, A13: 1.6, A20: 1.8, A15: 1.5, A14: 1.4, A07: 0.8 }
export const OUT_IDS = ['fade', 'shrink', 'drop', 'up', 'wipe', 'none'] as const
export type Show = { anim: string; p: number; out: string; q: number; seed: number }
export function present(c: Ctx, b: Box, e: HdEnv, s: Show, fn: () => void): void {
  if (s.q >= 1 || s.p <= 0) return
  const p = clamp01(s.p)
  const q = clamp01(s.q)
  const cx = b.x + b.w / 2
  const cy = b.y + b.h / 2
  const pad = e.sh + e.lw * 2 + e.S * 0.01
  const scaleAt = (ox: number, oy: number, sx: number, sy = sx): void => {
    c.translate(ox, oy)
    c.scale(Math.max(0.001, sx), Math.max(0.001, sy))
    c.translate(-ox, -oy)
  }
  const saved = [DRAW, TYPE, FILL, STAG] as const
  c.save()
  sway(c, b, e, s.seed)
  // 出场
  if (q > 0) {
    if (s.out === 'shrink') scaleAt(cx, cy, 1 - 0.35 * easeInOut(q))
    else if (s.out === 'drop') c.translate(0, q * q * e.S * 0.16)
    else if (s.out === 'up') c.translate(0, -easeInOut(q) * e.S * 0.1)
    else if (s.out === 'wipe') {
      c.beginPath()
      c.rect(b.x - pad + (b.w + pad * 2) * easeInOut(q), b.y - pad, b.w + pad * 2, b.h + pad * 2)
      c.clip()
    }
    if (s.out !== 'wipe' && s.out !== 'none') c.globalAlpha *= 1 - easeInOut(q)
  }
  const fade = (k: number): void => {
    c.globalAlpha *= clamp01(k)
  }
  const u = easeOut(p)
  let halves = false
  switch (s.anim) {
    case 'A02': DRAW = easeInOut(p); break
    case 'A03': c.translate(0, (1 - u) * e.S * 0.12); fade(p * 2.5); break
    case 'A04': c.translate(0, -(1 - back(p)) * e.S * 0.2); fade(p * 3); break
    case 'A05': c.translate(-(1 - u) * (b.w * 0.5 + e.S * 0.2), 0); fade(p * 2); break
    case 'A06': c.translate((1 - u) * (b.w * 0.5 + e.S * 0.2), 0); fade(p * 2); break
    case 'A07': {
      scaleAt(cx, cy, lerp(1.7, 1, clamp01(p / 0.7) ** 2))
      if (p > 0.7) c.translate(Math.sin(p * 90) * e.S * 0.006 * (1 - p) * 3, 0)
      fade(p * 4)
      break
    }
    case 'A08': scaleAt(cx, cy, Math.sin((easeInOut(p) * PI) / 2), 1); break
    case 'A09': scaleAt(cx, b.y, 1, u); fade(p * 4); break
    case 'A10': c.beginPath(); c.rect(b.x - pad, b.y - pad, (b.w + pad * 2) * u, b.h + pad * 2); c.clip(); break
    case 'A11': fade(p * 5); TYPE = clamp01((p - 0.15) / 0.85); break
    case 'A12': fade(p * 1.5); c.translate(cx, cy); c.rotate((1 - u) * 0.09); c.translate(-cx, -cy); break
    case 'A13': {
      c.translate(Math.sin(p * PI * 2) * (1 - p) * e.S * 0.05, -(1 - u) * e.S * 0.16)
      c.translate(cx, cy)
      c.rotate(Math.sin(p * PI * 3) * (1 - p) * 0.14)
      c.translate(-cx, -cy)
      fade(p * 3)
      break
    }
    case 'A14': scaleAt(cx, cy, lerp(0.94, 1, easeOut(clamp01((p - 0.3) / 0.7)))); fade((p - 0.25) * 3); break
    case 'A15': {
      const w = Math.sin(p * PI * 3) * (1 - p) * 0.28
      const base = easeOut(clamp01(p * 2.2))
      scaleAt(cx, b.y + b.h, base * (1 + w), base * (1 - w))
      break
    }
    case 'A16': {
      const j = Math.floor(e.time * 20)
      c.translate((rnd(j) - 0.5) * e.S * 0.03 * (1 - p), (rnd(j + 5) - 0.5) * e.S * 0.03 * (1 - p))
      fade(p * 2)
      break
    }
    case 'A17': c.beginPath(); c.arc(cx, cy, (Math.hypot(b.w, b.h) / 2 + pad) * u, 0, TAU); c.clip(); break
    case 'A18': scaleAt(cx, cy, lerp(0.86, 1, u)); fade(p * 3); STAG = 2.4; break
    case 'A19': FILL = clamp01((p - 0.15) / 0.85); fade(p * 6); break
    case 'A20': c.translate(cx, b.y); c.rotate(Math.sin(p * PI * 2.5) * (1 - p) * 0.32); c.translate(-cx, -b.y); fade(p * 4); break
    case 'A21': scaleAt(cx, cy, lerp(1.5, 1, u)); fade(p * 2); break
    case 'A22': halves = p < 1; break
    case 'A23': scaleAt(b.x, b.y, back(p)); fade(p * 3); break
    case 'A24': c.beginPath(); c.rect(cx - ((b.w + pad * 2) / 2) * u, b.y - pad, (b.w + pad * 2) * u, b.h + pad * 2); c.clip(); break
    default: scaleAt(cx, cy, lerp(0.5, 1, back(p))); fade(p * 3)
  }
  if (halves) {
    const off = (1 - u) * (b.w + e.S * 0.2)
    for (const [y0, y1, dx] of [[b.y - pad, cy, -off], [cy, b.y + b.h + pad, off]] as const) {
      c.save()
      c.beginPath()
      c.rect(b.x - pad + dx, y0, b.w + pad * 2, y1 - y0)
      c.clip()
      c.translate(dx, 0)
      fn()
      c.restore()
    }
  } else fn()
  if (s.anim === 'A14') {
    tape(c, b.x + b.w * 0.16, b.y + e.S * 0.004, e.S * 0.12, e.S * 0.034, -0.32, e.th.yellow, clamp01(p * 4))
    tape(c, b.x + b.w * 0.84, b.y + e.S * 0.004, e.S * 0.12, e.S * 0.034, 0.3, e.th.blue, clamp01(p * 4 - 0.3))
  }
  ;[DRAW, TYPE, FILL, STAG] = saved
  c.restore()
}
// ── 场记板小人（表情：confused 困惑 / happy 开心 / wow 惊讶 / think 思考 / sad 失落 / cheer 欢呼） ──
export const MASCOT_MOODS: Array<[string, string]> = [['confused', '困惑'], ['happy', '开心'], ['wow', '惊讶'], ['think', '思考'], ['sad', '失落'], ['cheer', '欢呼']]
export function mascot(c: Ctx, box: Box, e: HdEnv, mood = 'confused'): void {
  const s = Math.min(box.w, box.h / 1.25)
  const bob = Math.abs(Math.sin(e.time * PI * 0.9)) * s * 0.03
  const x = box.x + (box.w - s) / 2
  const y = box.y + box.h - s * 1.02 - bob
  const body = { x: x + s * 0.12, y: y + s * 0.3, w: s * 0.76, h: s * 0.6 }
  // 腿和手
  for (const k of [-1, 1]) {
    inkStroke(c, polyShape([{ x: body.x + body.w / 2 + k * s * 0.16, y: body.y + body.h }, { x: body.x + body.w / 2 + k * s * 0.18, y: body.y + body.h + s * 0.1 + bob }], false, e, e.seed + k), e)
    const up = mood === 'cheer' ? -0.25 : mood === 'confused' ? (k < 0 ? -0.18 : 0.08) : 0.08
    inkStroke(c, polyShape([{ x: k < 0 ? body.x : body.x + body.w, y: body.y + body.h * 0.5 }, { x: (k < 0 ? body.x : body.x + body.w) + k * s * 0.12, y: body.y + body.h * (0.5 + up) }], false, e, e.seed + k * 3), e)
  }
  hdBox(c, body, e, { fill: '#ffffff', r: s * 0.08, shadow: 0.5, seed: e.seed + 11 })
  // 场记板（左边是轴，每 2.4 秒拍一下）
  const clap = mood === 'wow' ? 0.35 : Math.max(0, Math.sin(((e.time % 2.4) / 2.4) * PI * 2)) * 0.28
  const bar = { x: body.x - s * 0.02, y: body.y - s * 0.16, w: body.w + s * 0.04, h: s * 0.14 }
  c.save()
  c.translate(bar.x, bar.y + bar.h)
  c.rotate(-clap)
  c.translate(-bar.x, -(bar.y + bar.h))
  const sh = rrShape(bar, s * 0.02, e, e.seed + 21)
  inkFill(c, sh, e.th.ink, e)
  c.save()
  c.clip(sh.p)
  c.fillStyle = '#ffffff'
  for (let i = 0; i < 5; i++) {
    c.beginPath()
    const bx = bar.x + (i * bar.w) / 4.2
    c.moveTo(bx, bar.y + bar.h)
    c.lineTo(bx + bar.w * 0.1, bar.y)
    c.lineTo(bx + bar.w * 0.2, bar.y)
    c.lineTo(bx + bar.w * 0.1, bar.y + bar.h)
    c.fill()
  }
  c.restore()
  inkStroke(c, sh, e)
  c.restore()
  // 脸
  const fx = body.x + body.w / 2
  const fy = body.y + body.h * 0.46
  const eye = s * 0.045
  for (const k of [-1, 1]) {
    c.fillStyle = e.th.ink
    c.beginPath()
    if (mood === 'happy' || mood === 'cheer') {
      c.lineWidth = e.lw * 0.8
      c.strokeStyle = e.th.ink
      c.arc(fx + k * s * 0.14, fy + eye * 0.3, eye, PI * 1.1, PI * 1.9)
      c.stroke()
    } else c.ellipse(fx + k * s * 0.14, fy, eye * 0.75, eye, 0, 0, TAU), c.fill()
    c.globalAlpha *= 0.6
    c.fillStyle = '#f29a9a'
    c.beginPath()
    c.ellipse(fx + k * s * 0.24, fy + s * 0.09, s * 0.05, s * 0.028, 0, 0, TAU)
    c.fill()
    c.globalAlpha /= 0.6
  }
  const my = fy + s * 0.13
  const mouth: Pt[] =
    mood === 'happy' || mood === 'cheer' ? [{ x: fx - s * 0.08, y: my - s * 0.01 }, { x: fx, y: my + s * 0.05 }, { x: fx + s * 0.08, y: my - s * 0.01 }]
      : mood === 'sad' ? [{ x: fx - s * 0.07, y: my + s * 0.03 }, { x: fx, y: my - s * 0.01 }, { x: fx + s * 0.07, y: my + s * 0.03 }]
        : mood === 'think' ? [{ x: fx - s * 0.02, y: my }, { x: fx + s * 0.08, y: my - s * 0.01 }]
          : [{ x: fx - s * 0.06, y: my }, { x: fx - s * 0.02, y: my + s * 0.02 }, { x: fx + s * 0.02, y: my - s * 0.01 }, { x: fx + s * 0.06, y: my + s * 0.01 }]
  if (mood === 'wow') {
    const o = ellShape(fx, my + s * 0.01, s * 0.035, s * 0.045, e, e.seed + 31)
    inkFill(c, o, e.th.ink, e)
  } else inkStroke(c, polyShape(mouth, false, e, e.seed + 33, 0.3), e, e.th.ink, e.lw * 0.8)
  // 头上的符号
  const hx = body.x + body.w * 0.82
  const hy = bar.y - s * 0.12
  if (mood === 'confused') hdLine(c, '?', hx, hy - Math.sin(e.time * 3) * s * 0.02, s * 0.26, e, { color: e.th.red, align: 'center' })
  else if (mood === 'think') hdLine(c, '…', hx, hy, s * 0.22, e, { align: 'center' })
  else if (mood === 'wow' || mood === 'cheer') ticks(c, fx, body.y + body.h * 0.3, s * 0.62, -PI / 2, e, 5)
  else if (mood === 'sad') hdLine(c, '💧', hx, hy, s * 0.14, e, { align: 'center' })
}
// ── 示意缩略图（演示动画里的「一张视频封面」：底色 + 半身人像 + 两行大字） ──
const THUMB_BG = ['#f4a340', '#5fb3e6', '#ef6f6c', '#7ccf9a', '#a68be8', '#f6d04d', '#3d4b63', '#ec8fb5']
export type ThumbO = { text?: string; person?: boolean; side?: 'left' | 'right'; bg?: string; gray?: boolean; mood?: 'smile' | 'shock' | 'plain'; r?: number; stroke?: boolean }
export function thumbArt(c: Ctx, b: Box, e: HdEnv, seed: number, o: ThumbO = {}): void {
  const r = o.r ?? Math.min(b.w, b.h) * 0.08
  const sh = rrShape(b, r, e, e.seed + seed)
  const bg = o.gray ? '#c9c4bb' : (o.bg ?? (THUMB_BG[Math.floor(rnd(seed) * THUMB_BG.length)] as string))
  inkFill(c, sh, bg, e)
  if (fillK() > 0.2) {
    c.save()
    c.clip(sh.p)
    c.globalAlpha *= fillK()
    // 背景里两三块浅色几何，让它像一张真封面
    c.fillStyle = 'rgba(255,255,255,0.22)'
    c.beginPath()
    c.arc(b.x + b.w * (0.2 + rnd(seed + 1) * 0.6), b.y + b.h * 0.3, b.h * 0.55, 0, TAU)
    c.fill()
    const right = (o.side ?? (rnd(seed + 2) > 0.5 ? 'right' : 'left')) === 'right'
    if (o.person !== false) {
      const px = b.x + b.w * (right ? 0.72 : 0.28)
      const hr = b.h * 0.2
      c.fillStyle = o.gray ? '#9b958c' : ['#2f3a4f', '#e8e2d6', '#c0392b', '#264d3b'][Math.floor(rnd(seed + 3) * 4)] as string
      c.beginPath()
      c.ellipse(px, b.y + b.h * 1.02, b.h * 0.42, b.h * 0.4, 0, PI, TAU)
      c.fill()
      c.fillStyle = o.gray ? '#b5afa6' : '#f2c9a5'
      c.beginPath()
      c.arc(px, b.y + b.h * 0.48, hr, 0, TAU)
      c.fill()
      c.fillStyle = o.gray ? '#8d877e' : '#3a2a20'
      c.beginPath()
      c.arc(px, b.y + b.h * 0.44, hr * 1.02, PI * 1.05, PI * 1.95)
      c.fill()
      c.fillStyle = '#1e1d1b'
      const m = o.mood ?? 'smile'
      c.beginPath()
      c.arc(px - hr * 0.35, b.y + b.h * 0.49, hr * 0.09, 0, TAU)
      c.arc(px + hr * 0.35, b.y + b.h * 0.49, hr * 0.09, 0, TAU)
      c.fill()
      c.beginPath()
      if (m === 'shock') c.ellipse(px, b.y + b.h * 0.6, hr * 0.16, hr * 0.22, 0, 0, TAU), c.fill()
      else {
        c.lineWidth = Math.max(1, hr * 0.09)
        c.strokeStyle = '#1e1d1b'
        c.arc(px, b.y + b.h * 0.54, hr * 0.3, 0.2, PI - 0.2)
        c.stroke()
      }
    }
    if (o.text) {
      const tb = { x: b.x + b.w * (right || o.person === false ? 0.06 : 0.52), y: b.y + b.h * 0.12, w: b.w * (o.person === false ? 0.88 : 0.42), h: b.h * 0.76 }
      const lines = o.text.split('/')
      const size = Math.min(tb.h / (lines.length * 1.25), (tb.w / Math.max(...lines.map((l) => plainText(l).length))) * 0.9)
      lines.forEach((l, i) => {
        const y = tb.y + tb.h / 2 + (i - (lines.length - 1) / 2) * size * 1.2
        c.save()
        c.font = `900 ${size}px ${HD_FONTS.douyin}`
        c.lineJoin = 'round'
        c.lineWidth = size * 0.16
        c.strokeStyle = '#1e1d1b'
        c.textBaseline = 'middle'
        c.textAlign = o.person === false ? 'center' : 'left'
        const tx = o.person === false ? tb.x + tb.w / 2 : tb.x
        c.strokeText(plainText(l), tx, y)
        c.fillStyle = l.includes('**') ? '#ffe14d' : '#ffffff'
        c.fillText(plainText(l), tx, y)
        c.restore()
      })
    }
    c.restore()
  }
  if (o.stroke !== false) inkStroke(c, sh, e, e.th.ink, e.lw * 0.8)
}
// ── 卡片外框：win = 三色圆点标题栏（参考图同款）；plain = 左上角一行标题；none = 只有框 ──
export type CardKind = 'win' | 'plain' | 'none'
export function cardFrame(c: Ctx, b: Box, e: HdEnv, title: string, kind: CardKind = 'plain', fill = e.th.card): Box {
  hdBox(c, b, e, { fill })
  const pad = Math.min(b.w, b.h) * 0.06 + e.S * 0.01
  if (kind === 'none' || (!title && kind === 'plain')) return inset(b, pad)
  const barH = Math.min(b.h * 0.2, e.S * 0.07)
  if (kind === 'win') {
    const r = barH * 0.17
    const x = dots3(c, b.x + pad * 0.7, b.y + barH / 2, r, e)
    if (title) hdLine(c, title, x + r * 1.6, b.y + barH / 2, barH * 0.42, e, { maxW: b.x + b.w - x - pad, color: e.th.ink, font: e.body })
    inkStroke(c, polyShape([{ x: b.x, y: b.y + barH }, { x: b.x + b.w, y: b.y + barH }], false, e, e.seed + 77, 0.3), e, e.th.ink, e.lw * 0.8)
    return { x: b.x + pad, y: b.y + barH + pad * 0.7, w: b.w - pad * 2, h: b.h - barH - pad * 1.5 }
  }
  const ts = Math.min(barH * 0.62, b.w * 0.07)
  hdLine(c, title, b.x + pad, b.y + pad + ts * 0.55, ts, e, { maxW: b.w - pad * 2 })
  return { x: b.x + pad, y: b.y + pad + ts * 1.45, w: b.w - pad * 2, h: b.h - pad * 2 - ts * 1.45 }
}
