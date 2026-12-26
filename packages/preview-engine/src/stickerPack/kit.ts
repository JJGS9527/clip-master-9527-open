/**
 * 内置贴纸包的画笔与脚手架。
 *
 * ## 坐标约定
 * 画法拿到的 ctx 已经平移到贴纸中心、按「大小」和画幅缩放好：**100 单位 = 画面短边的 30%**。
 * 所以一张方形贴纸大约画在 ±50 的框里，横幅可以到 ±110。线宽、字号、路径都直接写单位值，
 * 1080p 成片和 120px 缩略图长得完全一样。
 *
 * 唯一不跟变换走的是阴影（shadowBlur / shadowOffset 是设备像素）——一律用 `shadow(s, …)`，
 * 它会乘上当前的缩放 `s.k`。
 *
 * ## 时间约定
 * `s.t` 是片段内的秒数（乘过「动作速度」），入场 / 循环都按秒写，片段拉长拉短节奏不乱；
 * 出场 `s.out()` 按真实秒数贴着片段末尾算。静态贴纸 `s.still = true`，一切都停在完成态。
 */

import type { MotionParamDef, MotionValues } from '../motionParams'
import type { StickerAssetDef, StickerCategory } from '../stickers'

export type C = CanvasRenderingContext2D
export type Paint = string | CanvasGradient | CanvasPattern
export type Pt = [number, number]

export const TAU = Math.PI * 2
export const PI = Math.PI

export function clamp(v: number, a: number, b: number): number {
  return v < a ? a : v > b ? b : v
}
export function c01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v
}
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}
/** t 在 [a, b] 里走到哪了（0..1） */
export function seg(t: number, a: number, b: number): number {
  if (b <= a) return t >= b ? 1 : 0
  return c01((t - a) / (b - a))
}
export function rad(deg: number): number {
  return (deg * PI) / 180
}

// ── 缓动 ────────────────────────────────────────────────────────────

export const ease = {
  lin: (t: number): number => t,
  in2: (t: number): number => t * t,
  out2: (t: number): number => 1 - (1 - t) * (1 - t),
  io2: (t: number): number => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  in3: (t: number): number => t * t * t,
  out3: (t: number): number => 1 - Math.pow(1 - t, 3),
  io3: (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  out5: (t: number): number => 1 - Math.pow(1 - t, 5),
  expo: (t: number): number => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  sine: (t: number): number => -(Math.cos(PI * t) - 1) / 2,
  /** 回弹过冲（s 越大冲得越多） */
  back: (t: number, s = 1.70158): number => {
    const u = t - 1
    return 1 + (s + 1) * u * u * u + s * u * u
  },
  inBack: (t: number, s = 1.70158): number => (s + 1) * t * t * t - s * t * t,
  elastic: (t: number): number =>
    t <= 0 ? 0 : t >= 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (TAU / 3)) + 1,
  bounce: (t: number): number => {
    const n = 7.5625
    const d = 2.75
    if (t < 1 / d) return n * t * t
    if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75
    if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375
    return n * (t -= 2.625 / d) * t + 0.984375
  },
  /** 阻尼弹簧：f = 振动次数，d = 衰减 */
  spring: (t: number, f = 2.2, d = 5.5): number =>
    t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.exp(-d * t) * Math.cos(f * TAU * t)
}

/**
 * 分段关键帧：ks = [[秒, 值], …]，段内按 fn 缓动（默认 io2）。fn 拿到 (u, 起值, 终值)，
 * 可以按方向选缓动（比如往下砸用 in2、往上抬用 out2）。
 */
export function keys(t: number, ks: Array<[number, number]>, fn: (u: number, a: number, b: number) => number = (u) => ease.io2(u)): number {
  if (!ks.length) return 0
  if (t <= ks[0][0]) return ks[0][1]
  for (let i = 0; i < ks.length - 1; i += 1) {
    const [t0, v0] = ks[i]
    const [t1, v1] = ks[i + 1]
    if (t <= t1) return lerp(v0, v1, fn(c01((t - t0) / Math.max(1e-6, t1 - t0)), v0, v1))
  }
  return ks[ks.length - 1][1]
}

/** 可复现的伪随机（0..1） */
export function rnd(i: number, k = 0): number {
  const x = Math.sin(i * 127.1 + k * 311.7 + 74.7) * 43758.5453123
  return x - Math.floor(x)
}

/** 平滑一维噪声（-1..1），给手抖、飘动用 */
export function noise(x: number, seed = 0): number {
  const i = Math.floor(x)
  const f = x - i
  const u = f * f * (3 - 2 * f)
  return lerp(rnd(i, seed) * 2 - 1, rnd(i + 1, seed) * 2 - 1, u)
}

// ── 颜色 ────────────────────────────────────────────────────────────

function rgbOf(color: string): [number, number, number] | null {
  const raw = color.trim()
  if (raw.startsWith('#')) {
    const hex = raw.slice(1)
    const full = hex.length === 3 ? hex.split('').map((ch) => ch + ch).join('') : hex.slice(0, 6)
    if (full.length !== 6) return null
    const n = Number.parseInt(full, 16)
    if (!Number.isFinite(n)) return null
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  }
  const m = raw.match(/rgba?\(([^)]+)\)/)
  if (m) {
    const parts = m[1].split(',').map((item) => Number.parseFloat(item))
    if (parts.length >= 3 && parts.slice(0, 3).every((n) => Number.isFinite(n))) return [parts[0], parts[1], parts[2]]
  }
  return null
}

/** 带透明度 */
export function rgba(color: string, a: number): string {
  const rgb = rgbOf(color) ?? [255, 255, 255]
  return `rgba(${Math.round(rgb[0])},${Math.round(rgb[1])},${Math.round(rgb[2])},${c01(a)})`
}

/** 两色混合（t=0 → a，t=1 → b） */
export function mix(a: string, b: string, t: number): string {
  const x = rgbOf(a) ?? [255, 255, 255]
  const y = rgbOf(b) ?? [255, 255, 255]
  const u = c01(t)
  return `rgb(${Math.round(lerp(x[0], y[0], u))},${Math.round(lerp(x[1], y[1], u))},${Math.round(lerp(x[2], y[2], u))})`
}

/** amt > 0 提亮（朝白），< 0 压暗（朝黑） */
export function shade(color: string, amt: number): string {
  return amt >= 0 ? mix(color, '#ffffff', amt) : mix(color, '#000000', -amt)
}

/** 相对亮度 0..1 */
export function luma(color: string): number {
  const rgb = rgbOf(color) ?? [255, 255, 255]
  return (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255
}

/** 压在这个底色上该用深字还是白字 */
export function inkOn(bg: string, dark = '#1A1A1A', light = '#FFFFFF'): string {
  return luma(bg) > 0.6 ? dark : light
}

/** 线性渐变：stops 可以是等分的颜色，也可以是 [位置, 颜色] */
export function lg(c: C, x0: number, y0: number, x1: number, y1: number, ...stops: Array<string | [number, string]>): CanvasGradient {
  const g = c.createLinearGradient(x0, y0, x1, y1)
  addStops(g, stops)
  return g
}

/** 径向渐变（同心） */
export function rg(c: C, x: number, y: number, r0: number, r1: number, ...stops: Array<string | [number, string]>): CanvasGradient {
  const g = c.createRadialGradient(x, y, Math.max(0, r0), x, y, Math.max(0.001, r1))
  addStops(g, stops)
  return g
}

function addStops(g: CanvasGradient, stops: Array<string | [number, string]>): void {
  const n = stops.length
  stops.forEach((stop, i) => {
    if (Array.isArray(stop)) g.addColorStop(c01(stop[0]), stop[1])
    else g.addColorStop(n <= 1 ? 0 : i / (n - 1), stop)
  })
}

// ── 字体 ────────────────────────────────────────────────────────────

/** 字体栈：前面是更好看的（装了就用），后面是 Windows / macOS 一定有的兜底 */
export const F = {
  /** 黑体（主力，粗细 300–900） */
  hei: '"Noto Sans SC","Source Han Sans SC","Microsoft YaHei","PingFang SC",sans-serif',
  /** 宋体 / 标题宋（报刊、法律、历史） */
  song: '"Noto Serif SC","Source Han Serif SC","Songti SC","SimSun",serif',
  /** 楷体（书卷、手写感） */
  kai: '"LXGW WenKai","KaiTi","STKaiti","Kaiti SC",serif',
  /** 毛笔（没装毛笔字体就退回楷体） */
  brush: '"Ma Shan Zheng","LXGW WenKai","STXingkai","KaiTi","STKaiti",serif',
  /** 趣味圆体（综艺、生日） */
  fun: '"ZCOOL KuaiLe","ZCOOL QingKe HuangYou","YouYuan","Microsoft YaHei","PingFang SC",sans-serif',
  /** 英文无衬线 */
  en: '"Segoe UI","Helvetica Neue",Arial,sans-serif',
  /** 英文特粗 */
  black: '"Arial Black","Segoe UI Black","Helvetica Neue",Arial,sans-serif',
  /** 窄体工业字（仪表、新闻、拍摄 UI） */
  cond: 'Bahnschrift,"DIN Alternate","Roboto Condensed","Arial Narrow",sans-serif',
  /** 等宽（时间码、代码） */
  mono: '"JetBrains Mono","Cascadia Mono",Consolas,"Courier New",monospace',
  /** 英文花体（婚礼、生日） */
  script: '"Segoe Script","Brush Script MT","Lucida Handwriting",cursive',
  /** 英文手写（vlog、手账） */
  hand: '"Ink Free","Segoe Print","Comic Sans MS",cursive',
  /** 英文衬线（杂志、优雅） */
  serif: 'Georgia,"Times New Roman",serif'
}

export function font(size: number, family: string = F.hei, weight: number | string = 800, italic = false): string {
  return `${italic ? 'italic ' : ''}${weight} ${Math.max(0.5, size)}px ${family}`
}

function setSpacing(c: C, sp: number): void {
  const spaced = c as C & { letterSpacing?: string }
  if (typeof spaced.letterSpacing === 'string') spaced.letterSpacing = `${sp}px`
}

// ── 状态 ────────────────────────────────────────────────────────────

export interface S {
  c: C
  /** 片段内秒数（乘过动作速度）。静态贴纸恒为 0 */
  t: number
  /** 真实秒数（不乘速度） */
  rt: number
  /** 片段总秒数 */
  d: number
  /** 1 单位 = 多少像素（给阴影这类不跟变换走的量用） */
  k: number
  v: MotionValues
  still: boolean
  /** 入场进度 0..1（线性；静态恒为 1） */
  in(dur?: number, delay?: number): number
  /** 出场进度 0..1（贴着片段末尾；静态恒为 0） */
  out(dur?: number): number
  /** 循环相位 0..1 */
  ph(period: number, off?: number): number
  /** 正弦振荡 -1..1（静态恒为 0） */
  osc(period: number, off?: number): number
  str(key: string, def?: string): string
  num(key: string, def?: number): number
  col(key: string, def: string): string
  on(key: string, def?: boolean): boolean
}

function numOf(v: unknown, f: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : f
}

// ── 阴影 / 发光 ─────────────────────────────────────────────────────

export function shadow(s: S, color: string, blur: number, oy = 0, ox = 0): void {
  s.c.shadowColor = color
  s.c.shadowBlur = Math.max(0, blur * s.k)
  s.c.shadowOffsetX = ox * s.k
  s.c.shadowOffsetY = oy * s.k
}

export function noShadow(c: C): void {
  c.shadowColor = 'rgba(0,0,0,0)'
  c.shadowBlur = 0
  c.shadowOffsetX = 0
  c.shadowOffsetY = 0
}

/** 柔和落影（贴纸「浮」在画面上的关键） */
export function drop(s: S, a = 0.35, blur = 9, oy = 4): void {
  shadow(s, `rgba(0,0,0,${a})`, blur, oy)
}

/** 发光：同色大模糊 */
export function glow(s: S, color: string, blur = 12): void {
  shadow(s, color, blur, 0, 0)
}

// ── 路径 ────────────────────────────────────────────────────────────

/** 圆角矩形（左上角定位），只建路径不 beginPath，可以拼进复合路径 */
export function rrSub(c: C, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2))
  c.moveTo(x + rr, y)
  c.arcTo(x + w, y, x + w, y + h, rr)
  c.arcTo(x + w, y + h, x, y + h, rr)
  c.arcTo(x, y + h, x, y, rr)
  c.arcTo(x, y, x + w, y, rr)
  c.closePath()
}

/** 圆角矩形（左上角定位） */
export function rr(c: C, x: number, y: number, w: number, h: number, r: number): void {
  c.beginPath()
  rrSub(c, x, y, w, h, r)
}

/** 圆角矩形（中心定位） */
export function rrc(c: C, cx: number, cy: number, w: number, h: number, r: number): void {
  rr(c, cx - w / 2, cy - h / 2, w, h, r)
}

export function circ(c: C, x: number, y: number, r: number): void {
  c.beginPath()
  c.arc(x, y, Math.max(0, r), 0, TAU)
}

export function ell(c: C, x: number, y: number, rx: number, ry: number, rot = 0): void {
  c.beginPath()
  c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot, 0, TAU)
}

/** 折线 / 多边形（flat 数组 x0,y0,x1,y1…） */
export function poly(c: C, pts: number[], close = true): void {
  c.beginPath()
  for (let i = 0; i + 1 < pts.length; i += 2) {
    if (i === 0) c.moveTo(pts[i], pts[i + 1])
    else c.lineTo(pts[i], pts[i + 1])
  }
  if (close) c.closePath()
}

/** n 角星 */
export function star(c: C, x: number, y: number, R: number, r: number, n = 5, rot = -PI / 2): void {
  c.beginPath()
  for (let i = 0; i < n * 2; i += 1) {
    const a = rot + (i * PI) / n
    const rad0 = i % 2 === 0 ? R : r
    const px = x + Math.cos(a) * rad0
    const py = y + Math.sin(a) * rad0
    if (i === 0) c.moveTo(px, py)
    else c.lineTo(px, py)
  }
  c.closePath()
}

/** 圆角星（外角是圆的，更像贴纸） */
export function softStar(c: C, x: number, y: number, R: number, r: number, n = 5, rot = -PI / 2): void {
  c.beginPath()
  const pts: Pt[] = []
  for (let i = 0; i < n * 2; i += 1) {
    const a = rot + (i * PI) / n
    const rad0 = i % 2 === 0 ? R : r
    pts.push([x + Math.cos(a) * rad0, y + Math.sin(a) * rad0])
  }
  const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  const start = mid(pts[pts.length - 1], pts[0])
  c.moveTo(start[0], start[1])
  for (let i = 0; i < pts.length; i += 1) {
    const p = pts[i]
    const q = mid(p, pts[(i + 1) % pts.length])
    c.quadraticCurveTo(p[0], p[1], q[0], q[1])
  }
  c.closePath()
}

/** 爆炸 / 星爆（尖角长短错开，不像程序画的） */
export function burst(c: C, x: number, y: number, R: number, r: number, n = 12, rot = 0, jitter = 0.12, seed = 1): void {
  c.beginPath()
  for (let i = 0; i < n * 2; i += 1) {
    const tip = i % 2 === 0
    const a = rot + (i * PI) / n - PI / 2
    const wob = tip ? 1 - rnd(i, seed) * jitter : 1 + (rnd(i, seed + 7) - 0.5) * jitter * 0.5
    const rad0 = (tip ? R : r) * wob
    const px = x + Math.cos(a) * rad0
    const py = y + Math.sin(a) * rad0
    if (i === 0) c.moveTo(px, py)
    else c.lineTo(px, py)
  }
  c.closePath()
}

/** 心形（s = 宽的一半） */
export function heart(c: C, x: number, y: number, s: number): void {
  c.beginPath()
  c.moveTo(x, y + s * 0.92)
  c.bezierCurveTo(x - s * 0.15, y + s * 0.78, x - s * 1.08, y + s * 0.22, x - s * 1.0, y - s * 0.28)
  c.bezierCurveTo(x - s * 0.94, y - s * 0.86, x - s * 0.26, y - s * 1.0, x, y - s * 0.5)
  c.bezierCurveTo(x + s * 0.26, y - s * 1.0, x + s * 0.94, y - s * 0.86, x + s * 1.0, y - s * 0.28)
  c.bezierCurveTo(x + s * 1.08, y + s * 0.22, x + s * 0.15, y + s * 0.78, x, y + s * 0.92)
  c.closePath()
}

/** 四角闪光（thin 越小越尖） */
export function spark(c: C, x: number, y: number, r: number, thin = 0.22, rot = 0): void {
  c.beginPath()
  for (let i = 0; i < 4; i += 1) {
    const a = rot + (i * PI) / 2
    const b = a + PI / 4
    const px = x + Math.cos(a) * r
    const py = y + Math.sin(a) * r
    if (i === 0) c.moveTo(px, py)
    else c.lineTo(px, py)
    c.quadraticCurveTo(x + Math.cos(b) * r * thin, y + Math.sin(b) * r * thin, x + Math.cos(a + PI / 2) * r, y + Math.sin(a + PI / 2) * r)
  }
  c.closePath()
}

/** 云朵（宽 w 高 h，中心定位） */
export function cloud(c: C, x: number, y: number, w: number, h: number): void {
  const bumps: Array<[number, number, number]> = [
    [-0.32, 0.12, 0.3],
    [-0.12, -0.12, 0.36],
    [0.16, -0.18, 0.4],
    [0.36, 0.06, 0.3],
    [0.02, 0.18, 0.34]
  ]
  c.beginPath()
  for (const [bx, by, br] of bumps) {
    c.moveTo(x + bx * w + br * h, y + by * h)
    c.ellipse(x + bx * w, y + by * h, br * h, br * h, 0, 0, TAU)
  }
}

/** 有机斑点（随机凹凸的圆） */
export function blob(c: C, x: number, y: number, r: number, seed = 1, n = 7, amp = 0.12, rot = 0): void {
  const pts: Pt[] = []
  for (let i = 0; i < n; i += 1) {
    const a = rot + (i / n) * TAU
    const rr0 = r * (1 + (rnd(i, seed) - 0.5) * 2 * amp)
    pts.push([x + Math.cos(a) * rr0, y + Math.sin(a) * rr0])
  }
  smoothClosed(c, pts)
}

/** 过点的平滑闭合曲线（Catmull-Rom 转贝塞尔） */
export function smoothClosed(c: C, pts: Pt[], tension = 0.5): void {
  const n = pts.length
  c.beginPath()
  if (n < 3) return
  c.moveTo(pts[0][0], pts[0][1])
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n]
    const p1 = pts[i]
    const p2 = pts[(i + 1) % n]
    const p3 = pts[(i + 2) % n]
    const t = tension / 3
    c.bezierCurveTo(p1[0] + (p2[0] - p0[0]) * t, p1[1] + (p2[1] - p0[1]) * t, p2[0] - (p3[0] - p1[0]) * t, p2[1] - (p3[1] - p1[1]) * t, p2[0], p2[1])
  }
  c.closePath()
}

/** 过点的平滑开放曲线 */
export function smoothOpen(c: C, pts: Pt[], tension = 0.5, move = true): void {
  const n = pts.length
  if (n < 2) return
  if (move) {
    c.beginPath()
    c.moveTo(pts[0][0], pts[0][1])
  }
  for (let i = 0; i < n - 1; i += 1) {
    const p0 = pts[Math.max(0, i - 1)]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[Math.min(n - 1, i + 2)]
    const t = tension / 3
    c.bezierCurveTo(p1[0] + (p2[0] - p0[0]) * t, p1[1] + (p2[1] - p0[1]) * t, p2[0] - (p3[0] - p1[0]) * t, p2[1] - (p3[1] - p1[1]) * t, p2[0], p2[1])
  }
}

/** 扇贝边圆章（n 个圆齿） */
export function scallop(c: C, x: number, y: number, R: number, n = 20, depth = 0.08): void {
  c.beginPath()
  const steps = n * 8
  for (let i = 0; i <= steps; i += 1) {
    const a = (i / steps) * TAU - PI / 2
    const bump = Math.abs(Math.sin((i / steps) * n * PI))
    const rr0 = R * (1 - depth + depth * bump)
    const px = x + Math.cos(a) * rr0
    const py = y + Math.sin(a) * rr0
    if (i === 0) c.moveTo(px, py)
    else c.lineTo(px, py)
  }
  c.closePath()
}

/** 盾牌（中心定位） */
export function shield(c: C, x: number, y: number, w: number, h: number): void {
  const hw = w / 2
  const top = y - h / 2
  c.beginPath()
  c.moveTo(x, top)
  c.bezierCurveTo(x + hw * 0.45, top + h * 0.1, x + hw * 0.8, top + h * 0.08, x + hw, top + h * 0.06)
  c.bezierCurveTo(x + hw, top + h * 0.55, x + hw * 0.62, top + h * 0.84, x, top + h)
  c.bezierCurveTo(x - hw * 0.62, top + h * 0.84, x - hw, top + h * 0.55, x - hw, top + h * 0.06)
  c.bezierCurveTo(x - hw * 0.8, top + h * 0.08, x - hw * 0.45, top + h * 0.1, x, top)
  c.closePath()
}

/** 地图定位针（尖端在 (x, y+h/2)，圆心在上部） */
export function pin(c: C, x: number, y: number, r: number): void {
  c.beginPath()
  c.moveTo(x, y + r * 1.55)
  c.bezierCurveTo(x - r * 0.35, y + r * 1.0, x - r, y + r * 0.55, x - r, y)
  c.arc(x, y, r, PI, 0)
  c.bezierCurveTo(x + r, y + r * 0.55, x + r * 0.35, y + r * 1.0, x, y + r * 1.55)
  c.closePath()
}

/** 对话气泡：圆角矩形 + 指向 (tx, ty) 的尾巴（尾巴根宽 tw） */
export function bubble(c: C, x: number, y: number, w: number, h: number, r: number, tx: number, ty: number, tw = 12): void {
  const rr0 = Math.max(0, Math.min(r, w / 2, h / 2))
  const below = ty > y + h
  const above = ty < y
  c.beginPath()
  c.moveTo(x + rr0, y)
  if (above) {
    const bx = clamp(tx, x + rr0 + tw, x + w - rr0 - tw)
    c.lineTo(bx - tw / 2, y)
    c.lineTo(tx, ty)
    c.lineTo(bx + tw / 2, y)
  }
  c.arcTo(x + w, y, x + w, y + h, rr0)
  if (!above && !below && tx > x + w) {
    const by = clamp(ty, y + rr0 + tw, y + h - rr0 - tw)
    c.lineTo(x + w, by - tw / 2)
    c.lineTo(tx, ty)
    c.lineTo(x + w, by + tw / 2)
  }
  c.arcTo(x + w, y + h, x, y + h, rr0)
  if (below) {
    const bx = clamp(tx, x + rr0 + tw, x + w - rr0 - tw)
    c.lineTo(bx + tw / 2, y + h)
    c.lineTo(tx, ty)
    c.lineTo(bx - tw / 2, y + h)
  }
  c.arcTo(x, y + h, x, y, rr0)
  if (!above && !below && tx < x) {
    const by = clamp(ty, y + rr0 + tw, y + h - rr0 - tw)
    c.lineTo(x, by + tw / 2)
    c.lineTo(tx, ty)
    c.lineTo(x, by - tw / 2)
  }
  c.arcTo(x, y, x + w, y, rr0)
  c.closePath()
}

/** 票根：左右各一个半圆缺口（中心定位） */
export function ticket(c: C, x: number, y: number, w: number, h: number, r: number, notch: number): void {
  const l = x - w / 2
  const t = y - h / 2
  c.beginPath()
  c.moveTo(l + r, t)
  c.lineTo(l + w - r, t)
  c.arcTo(l + w, t, l + w, t + r, r)
  c.lineTo(l + w, y - notch)
  c.arc(l + w, y, notch, -PI / 2, PI / 2, true)
  c.lineTo(l + w, t + h - r)
  c.arcTo(l + w, t + h, l + w - r, t + h, r)
  c.lineTo(l + r, t + h)
  c.arcTo(l, t + h, l, t + h - r, r)
  c.lineTo(l, y + notch)
  c.arc(l, y, notch, PI / 2, -PI / 2, true)
  c.lineTo(l, t + r)
  c.arcTo(l, t, l + r, t, r)
  c.closePath()
}

/** 吊牌 / 价签：左端尖角带孔（中心定位，孔要单独画） */
export function tag(c: C, x: number, y: number, w: number, h: number, r: number): void {
  const l = x - w / 2
  const t = y - h / 2
  const tip = h * 0.5
  c.beginPath()
  c.moveTo(l + tip, t)
  c.lineTo(l + w - r, t)
  c.arcTo(l + w, t, l + w, t + r, r)
  c.lineTo(l + w, t + h - r)
  c.arcTo(l + w, t + h, l + w - r, t + h, r)
  c.lineTo(l + tip, t + h)
  c.lineTo(l, y)
  c.closePath()
}

/** 楔形放射线（集中线） */
export function rays(c: C, x: number, y: number, r0: number, r1: number, n: number, rot = 0, width = 0.5, seed = 0): void {
  c.beginPath()
  for (let i = 0; i < n; i += 1) {
    const a = rot + (i / n) * TAU
    const half = (PI / n) * width
    const reach = r1 * (seed ? 0.8 + rnd(i, seed) * 0.2 : 1)
    c.moveTo(x + Math.cos(a - half) * r0, y + Math.sin(a - half) * r0)
    c.lineTo(x + Math.cos(a) * reach, y + Math.sin(a) * reach)
    c.lineTo(x + Math.cos(a + half) * r0, y + Math.sin(a + half) * r0)
    c.closePath()
  }
}

/** 勾 */
export function checkPts(x: number, y: number, s: number): Pt[] {
  return [
    [x - s * 0.5, y + s * 0.02],
    [x - s * 0.14, y + s * 0.36],
    [x + s * 0.52, y - s * 0.36]
  ]
}

// ── 线段动画 ────────────────────────────────────────────────────────

/** 一段折线的总长 */
export function polyLen(pts: Pt[]): number {
  let len = 0
  for (let i = 1; i < pts.length; i += 1) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
  return len
}

/** 只建折线的前 u 部分（描线动画） */
export function trim(c: C, pts: Pt[], u: number, move = true): Pt | null {
  if (pts.length < 2) return null
  const total = polyLen(pts)
  let left = total * c01(u)
  if (move) c.beginPath()
  c.moveTo(pts[0][0], pts[0][1])
  let last: Pt = pts[0]
  for (let i = 1; i < pts.length && left > 0; i += 1) {
    const a = pts[i - 1]
    const b = pts[i]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (l <= left) {
      c.lineTo(b[0], b[1])
      last = b
      left -= l
    } else {
      const f = l > 0 ? left / l : 0
      last = [lerp(a[0], b[0], f), lerp(a[1], b[1], f)]
      c.lineTo(last[0], last[1])
      left = 0
    }
  }
  return last
}

/** 折线上第 u 处的点和方向角 */
export function along(pts: Pt[], u: number): { x: number; y: number; a: number } {
  const total = polyLen(pts)
  let left = total * c01(u)
  for (let i = 1; i < pts.length; i += 1) {
    const a = pts[i - 1]
    const b = pts[i]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (l >= left || i === pts.length - 1) {
      const f = l > 0 ? Math.min(1, left / l) : 0
      return { x: lerp(a[0], b[0], f), y: lerp(a[1], b[1], f), a: Math.atan2(b[1] - a[1], b[0] - a[0]) }
    }
    left -= l
  }
  return { x: pts[0][0], y: pts[0][1], a: 0 }
}

/** 三次贝塞尔采样成折线 */
export function bez(p0: Pt, p1: Pt, p2: Pt, p3: Pt, n = 24): Pt[] {
  const out: Pt[] = []
  for (let i = 0; i <= n; i += 1) {
    const t = i / n
    const m = 1 - t
    out.push([
      m * m * m * p0[0] + 3 * m * m * t * p1[0] + 3 * m * t * t * p2[0] + t * t * t * p3[0],
      m * m * m * p0[1] + 3 * m * m * t * p1[1] + 3 * m * t * t * p2[1] + t * t * t * p3[1]
    ])
  }
  return out
}

/** 圆弧采样成折线 */
export function arcPts(x: number, y: number, rx: number, ry: number, a0: number, a1: number, n = 32): Pt[] {
  const out: Pt[] = []
  for (let i = 0; i <= n; i += 1) {
    const a = lerp(a0, a1, i / n)
    out.push([x + Math.cos(a) * rx, y + Math.sin(a) * ry])
  }
  return out
}

/** 手绘抖动：给折线每个点加一点噪声（seed 固定 → 每帧一致） */
export function wobble(pts: Pt[], amp: number, seed = 1, freq = 0.35): Pt[] {
  return pts.map((p, i) => [p[0] + noise(i * freq, seed) * amp, p[1] + noise(i * freq + 50, seed) * amp])
}

/** 手绘圈（螺旋收口，起笔和落笔不重合） */
export function scribbleRing(x: number, y: number, rx: number, ry: number, seed = 3, turns = 1.12, n = 64): Pt[] {
  const out: Pt[] = []
  const a0 = -PI * 0.62
  for (let i = 0; i <= n; i += 1) {
    const u = i / n
    const a = a0 + u * turns * TAU
    const grow = 1 + (u - 0.5) * 0.08 + noise(u * 6, seed) * 0.035
    out.push([x + Math.cos(a) * rx * grow, y + Math.sin(a) * ry * grow])
  }
  return out
}

// ── 文字 ────────────────────────────────────────────────────────────

// ── 手写数字 ────────────────────────────────────────────────────────

/** 单位字形（高 1、中心在原点）：w = 字宽，s = 笔画（按书写顺序） */
const GLYPHS: Record<string, { w: number; s: Pt[][] }> = {
  '0': { w: 0.66, s: [arcPts(0, 0, 0.29, 0.5, -PI * 0.55, -PI * 0.55 + TAU * 1.03, 40)] },
  '1': { w: 0.42, s: [[[-0.16, -0.3], [0.03, -0.5], [0.03, 0.5]]] },
  '2': { w: 0.66, s: [[...arcPts(0, -0.2, 0.28, 0.3, PI * 1.05, PI * 2.22, 24), [-0.3, 0.5], [0.32, 0.5]]] },
  '3': { w: 0.66, s: [[...arcPts(0, -0.26, 0.25, 0.24, PI * 1.1, PI * 2.5, 22), ...arcPts(0, 0.24, 0.3, 0.26, -PI * 0.5, PI * 0.88, 24).slice(1)]] },
  '4': { w: 0.66, s: [[[0.12, 0.5], [0.12, -0.5], [-0.32, 0.18], [0.34, 0.18]]] },
  '5': { w: 0.66, s: [[[0.26, -0.5], [-0.2, -0.5], [-0.25, -0.06], ...arcPts(0, 0.18, 0.3, 0.32, -PI * 0.78, PI * 0.82, 26)]] },
  '6': { w: 0.66, s: [[...bez([0.22, -0.48], [-0.18, -0.42], [-0.32, 0.02], [-0.29, 0.22], 14), ...arcPts(0, 0.22, 0.29, 0.28, PI, PI * 3, 30).slice(1)]] },
  '7': { w: 0.66, s: [[[-0.3, -0.5], [0.31, -0.5], [-0.05, 0.5]]] },
  '8': { w: 0.66, s: [[...arcPts(0, -0.25, 0.24, 0.25, PI * 0.5, PI * 2.5, 30), ...arcPts(0, 0.25, 0.29, 0.25, -PI * 0.5, PI * 1.5, 30).slice(1)]] },
  '9': { w: 0.66, s: [[...arcPts(0, -0.22, 0.27, 0.27, 0.05, TAU + 0.05, 30), ...bez([0.27, -0.2], [0.3, 0.2], [0.12, 0.47], [-0.2, 0.5], 14).slice(1)]] },
  '+': { w: 0.62, s: [[[-0.24, 0.05], [0.24, 0.05]], [[0, -0.2], [0, 0.3]]] },
  '-': { w: 0.5, s: [[[-0.18, 0.05], [0.18, 0.05]]] },
  '=': { w: 0.62, s: [[[-0.24, -0.08], [0.24, -0.08]], [[-0.24, 0.18], [0.24, 0.18]]] },
  '.': { w: 0.26, s: [[[0, 0.44], [0.02, 0.48]]] },
  '%': { w: 0.9, s: [arcPts(-0.22, -0.3, 0.12, 0.16, 0, TAU, 16), [[0.3, -0.5], [-0.3, 0.5]], arcPts(0.22, 0.3, 0.12, 0.16, 0, TAU, 16)] },
  // 小写 x（代数里的未知数）：两笔斜线，比数字矮一截
  x: { w: 0.5, s: [[[-0.2, -0.05], [0.2, 0.48]], [[0.2, -0.05], [-0.2, 0.48]]] },
  '×': { w: 0.56, s: [[[-0.2, -0.12], [0.2, 0.3]], [[0.2, -0.12], [-0.2, 0.3]]] },
  ' ': { w: 0.3, s: [] }
}

/**
 * 手写数字 / 算式（0–9 + - = . % 空格）的笔画折线：字高 h，按 align 排好位置。
 * 不认识的字符占一个空格宽。配合 strokeSeq 做「一笔一笔写出来」。
 */
export function handDigits(str: string, x: number, y: number, h: number, align: CanvasTextAlign = 'center', track = 0.12): { strokes: Pt[][]; w: number } {
  const list = [...str].map((ch) => GLYPHS[ch] ?? GLYPHS[' '])
  const w = list.reduce((sum, g) => sum + g.w + track, 0) - track
  let cur = align === 'center' ? -w / 2 : align === 'right' || align === 'end' ? -w : 0
  const strokes: Pt[][] = []
  for (const g of list) {
    const cx = cur + g.w / 2
    for (const st of g.s) strokes.push(st.map(([px, py]) => [x + (cx + px) * h, y + py * h] as Pt))
    cur += g.w + track
  }
  return { strokes, w: Math.max(0, w) * h }
}

/** 按顺序描若干笔（u 0..1 = 总长写到哪），只建路径；返回笔尖位置 */
export function strokeSeq(c: C, strokes: Pt[][], u: number): Pt | null {
  const lens = strokes.map((pts) => polyLen(pts))
  const total = lens.reduce((sum, item) => sum + item, 0)
  let left = total * c01(u)
  let tip: Pt | null = null
  c.beginPath()
  for (let i = 0; i < strokes.length && left > 0; i += 1) {
    const f = lens[i] > 0 ? Math.min(1, left / lens[i]) : 1
    tip = trim(c, strokes[i], f, false)
    left -= lens[i]
  }
  return tip
}

/** 灰色占位文字行（左端 x、竖向中心 y） */
export function pline(c: C, x: number, y: number, w: number, col = 'rgba(30,36,51,0.2)', h = 3.6): void {
  if (w <= 0) return
  rr(c, x, y - h / 2, w, h, h / 2)
  c.fillStyle = col
  c.fill()
}

export type TextOpt = {
  size: number
  font?: string
  weight?: number | string
  fill?: Paint
  align?: CanvasTextAlign
  base?: CanvasTextBaseline
  /** 字距（单位） */
  sp?: number
  /** 描边，从外到内：[颜色, 总宽] */
  st?: Array<[Paint, number]>
  /** 落影（挂在最外层）：[颜色, 模糊, 下移, 右移] */
  sh?: [string, number, number?, number?]
  /** 放不下就缩字号（最多缩到 45%） */
  maxW?: number
  italic?: boolean
  alpha?: number
  /** 只画描边 / 只画填充（逐字排版时分两遍画，后一个字的描边不压前一个字） */
  pass?: 'stroke' | 'fill'
  /** 多行（文案里带换行）时的行高倍数，默认 1.2 个字号；竖排 vtext 里是列距 */
  lh?: number
}

/**
 * 把文案按换行拆成行（\r\n、\r 先统一成 \n）。
 * 面板的文本框可以输入多行，而 canvas 的 fillText 会把 \n 当成空格画在同一行，所以画字前都先拆。
 * 没有换行时原样返回 [str]：单行文案继续走原来的代码路径，渲染逐像素不变。
 */
export function splitLines(str: string): string[] {
  if (str.indexOf('\n') < 0 && str.indexOf('\r') < 0) return [str]
  return str.replace(/\r\n?/g, '\n').split('\n')
}

/**
 * 多行整块按 textBaseline 对齐时第一行相对 y 的偏移（每一行仍按同一个 baseline 画）：
 * middle 整块以 y 为中心；top / hanging 第一行在 y；alphabetic / bottom / ideographic 最后一行在 y。
 * 贴纸的版式都是按单行的落点摆的，这样换行后字块仍然围着原来的锚点长，单行时偏移恒为 0。
 */
export function linesTop(n: number, lh: number, base: CanvasTextBaseline = 'middle'): number {
  if (n <= 1) return 0
  if (base === 'middle') return (-(n - 1) * lh) / 2
  if (base === 'top' || base === 'hanging') return 0
  return -(n - 1) * lh
}

/** 量字宽（单位）。多行文案量最宽的一行 */
export function measure(s: S, str: string, size: number, family: string = F.hei, weight: number | string = 800, sp = 0): number {
  const c = s.c
  c.font = font(size, family, weight)
  setSpacing(c, sp)
  const lines = splitLines(str)
  // 单行照旧只量一次；多行时外框 / 缩字号都该按最宽的那一行算
  const w = lines.length > 1 ? lines.reduce((max, line) => Math.max(max, c.measureText(line).width), 0) : c.measureText(str).width
  setSpacing(c, 0)
  return w
}

/** 让一行字不超过 maxW 的字号（多行按最宽的一行算） */
export function fitSize(s: S, str: string, size: number, maxW: number, family: string = F.hei, weight: number | string = 800, sp = 0): number {
  const w = measure(s, str, size, family, weight, sp)
  return w > maxW && w > 0 ? Math.max(size * 0.45, (size * maxW) / w) : size
}

/**
 * text() 的多行版：字号按最宽的一行定（maxW 也按最宽的一行缩，各行同一字号），行高 size × (o.lh ?? 1.2)，
 * 整块按 linesTop 对齐。描边一层一层地把所有行画完再统一填充——和单行时外层描边先画、内层后画的顺序一致，
 * 下一行的粗描边也不会压到上一行的字面。返回最宽一行的宽度。
 */
function textLines(s: S, lines: string[], x: number, y: number, o: TextOpt): number {
  const c = s.c
  const family = o.font ?? F.hei
  const weight = o.weight ?? 800
  const sp = o.sp ?? 0
  let size = o.size
  if (o.maxW && o.maxW > 0) size = fitSize(s, lines.join('\n'), size, o.maxW, family, weight, sp)
  const base = o.base ?? 'middle'
  const lh = size * (o.lh ?? 1.2)
  const y0 = y + linesTop(lines.length, lh, base)
  c.save()
  if (o.alpha !== undefined) c.globalAlpha *= c01(o.alpha)
  c.font = font(size, family, weight, o.italic)
  setSpacing(c, sp)
  c.textAlign = o.align ?? 'center'
  c.textBaseline = base
  c.lineJoin = 'round'
  c.miterLimit = 2
  const dx = sp && (o.align ?? 'center') === 'center' ? sp / 2 : 0
  const strokes = o.st ?? []
  if (o.pass !== 'fill') {
    strokes.forEach(([paint, width], i) => {
      if (i === 0 && o.sh) shadow(s, o.sh[0], o.sh[1], o.sh[2] ?? 0, o.sh[3] ?? 0)
      c.strokeStyle = paint
      c.lineWidth = width
      lines.forEach((line, li) => {
        if (line) c.strokeText(line, x + dx, y0 + li * lh)
      })
      if (i === 0) noShadow(c)
    })
  }
  if (o.pass !== 'stroke') {
    if (!strokes.length && o.sh) shadow(s, o.sh[0], o.sh[1], o.sh[2] ?? 0, o.sh[3] ?? 0)
    c.fillStyle = o.fill ?? '#FFFFFF'
    lines.forEach((line, li) => {
      if (line) c.fillText(line, x + dx, y0 + li * lh)
    })
    noShadow(c)
  }
  const w = lines.reduce((max, line) => Math.max(max, c.measureText(line).width), 0)
  c.restore()
  return w
}

/** 花字：多层描边 + 填充 + 落影。返回实际字宽（单位）。文案带换行时逐行画（见 textLines），返回最宽一行的宽度 */
export function text(s: S, str: string, x: number, y: number, o: TextOpt): number {
  const c = s.c
  if (!str) return 0
  const lines = splitLines(str)
  if (lines.length > 1) return textLines(s, lines, x, y, o)
  const family = o.font ?? F.hei
  const weight = o.weight ?? 800
  const sp = o.sp ?? 0
  let size = o.size
  if (o.maxW && o.maxW > 0) size = fitSize(s, str, size, o.maxW, family, weight, sp)
  c.save()
  if (o.alpha !== undefined) c.globalAlpha *= c01(o.alpha)
  c.font = font(size, family, weight, o.italic)
  setSpacing(c, sp)
  c.textAlign = o.align ?? 'center'
  c.textBaseline = o.base ?? 'middle'
  c.lineJoin = 'round'
  c.miterLimit = 2
  // 字距会在最后一个字后面也留一格：居中时往右挪半格抵消
  const dx = sp && (o.align ?? 'center') === 'center' ? sp / 2 : 0
  const strokes = o.st ?? []
  if (o.pass !== 'fill') {
    strokes.forEach(([paint, width], i) => {
      if (i === 0 && o.sh) shadow(s, o.sh[0], o.sh[1], o.sh[2] ?? 0, o.sh[3] ?? 0)
      c.strokeStyle = paint
      c.lineWidth = width
      c.strokeText(str, x + dx, y)
      if (i === 0) noShadow(c)
    })
  }
  if (o.pass !== 'stroke') {
    if (!strokes.length && o.sh) shadow(s, o.sh[0], o.sh[1], o.sh[2] ?? 0, o.sh[3] ?? 0)
    c.fillStyle = o.fill ?? '#FFFFFF'
    c.fillText(str, x + dx, y)
    noShadow(c)
  }
  const w = c.measureText(str).width
  c.restore()
  return w
}

/**
 * 立体字：先往 (dx, dy) 方向叠 depth 层暗色，再画正面。
 * 每一层都交给 text()，多行文案自然整块叠厚（先画完所有行的侧面再画正面，下一行的侧面不会盖住上一行的正面）
 */
export function block(s: S, str: string, x: number, y: number, o: TextOpt, depth: number, side: Paint, dx = 0.7, dy = 1): number {
  const steps = Math.max(1, Math.round(depth))
  const outline = o.st?.[0]
  for (let i = steps; i >= 1; i -= 1) {
    text(s, str, x + dx * i, y + dy * i, {
      ...o,
      fill: side,
      st: outline ? [[outline[0], outline[1]]] : undefined,
      sh: i === steps ? o.sh : undefined
    })
  }
  return text(s, str, x, y, { ...o, sh: undefined })
}

export type CharFx = { x?: number; y?: number; sc?: number; sx?: number; sy?: number; r?: number; a?: number; fill?: Paint }

/**
 * 逐字排版：每个字单独变换（弹入 / 波浪 / 打字机）。fx(i, n, cx) 返回这个字的偏移、缩放、旋转、透明度，
 * 返回 null 不画。cx 是这个字中心的 x（单位），扫光 / 划线类可以按位置揭开。
 * 分两遍画（先全部描边、再全部填充），粗描边不会压到前一个字。返回整行宽度。
 * 文案带换行时逐行排（见 charsLines），返回最宽一行的宽度。
 */
export function chars(s: S, str: string, x: number, y: number, o: TextOpt, fx: (i: number, n: number, cx: number) => CharFx | null): number {
  const c = s.c
  const list = [...str]
  if (!list.length) return 0
  const lines = splitLines(str)
  if (lines.length > 1) return charsLines(s, lines, x, y, o, fx)
  const family = o.font ?? F.hei
  const weight = o.weight ?? 800
  const sp = o.sp ?? 0
  const size = o.maxW && o.maxW > 0 ? fitSize(s, str, o.size, o.maxW, family, weight, sp) : o.size
  c.save()
  c.font = font(size, family, weight, o.italic)
  setSpacing(c, 0)
  const ws = list.map((ch) => c.measureText(ch).width)
  c.restore()
  const total = ws.reduce((sum, item) => sum + item, 0) + sp * (list.length - 1)
  const align = o.align ?? 'center'
  const left = align === 'center' ? x - total / 2 : align === 'right' || align === 'end' ? x - total : x
  const centers: number[] = []
  let cur = left
  for (const w0 of ws) {
    centers.push(cur + w0 / 2)
    cur += w0 + sp
  }
  const fxs = list.map((_, i) => fx(i, list.length, centers[i]))
  for (const pass of ['stroke', 'fill'] as const) {
    if (pass === 'stroke' && !(o.st && o.st.length)) continue
    list.forEach((ch, i) => {
      const f = fxs[i]
      if (!f || (f.a ?? 1) <= 0.001) return
      c.save()
      c.translate(centers[i] + (f.x ?? 0), y + (f.y ?? 0))
      if (f.r) c.rotate(f.r)
      const sx = (f.sc ?? 1) * (f.sx ?? 1)
      const sy = (f.sc ?? 1) * (f.sy ?? 1)
      if (sx !== 1 || sy !== 1) c.scale(sx, sy)
      text(s, ch, 0, 0, {
        ...o,
        size,
        align: 'center',
        sp: 0,
        maxW: undefined,
        fill: f.fill ?? o.fill,
        alpha: (o.alpha ?? 1) * (f.a ?? 1),
        pass: o.st && o.st.length ? pass : undefined
      })
      c.restore()
    })
  }
  return total
}

/**
 * chars() 的多行版：字号按最宽的一行定，每行按 align 各自对齐，行高 / 整块对齐同 text()。
 * 字序号 i / 总数 n 跨行连续，按统一换行后的 [...str] 下标算（换行符自己占一个号、不画）：
 * 调用方普遍拿 i 做逐字错拍（打字机、逐字弹入），连续编号才能让第二行接在第一行后面出现，
 * 而不是所有行同时开演；调用方自己用 [...str][i] 取字 / 取色时下标也对得上。cx 仍是该字在本行里的中心 x。
 */
function charsLines(s: S, lines: string[], x: number, y: number, o: TextOpt, fx: (i: number, n: number, cx: number) => CharFx | null): number {
  const c = s.c
  const family = o.font ?? F.hei
  const weight = o.weight ?? 800
  const sp = o.sp ?? 0
  const size = o.maxW && o.maxW > 0 ? fitSize(s, lines.join('\n'), o.size, o.maxW, family, weight, sp) : o.size
  const lh = size * (o.lh ?? 1.2)
  const y0 = y + linesTop(lines.length, lh, o.base ?? 'middle')
  const align = o.align ?? 'center'
  c.save()
  c.font = font(size, family, weight, o.italic)
  setSpacing(c, 0)
  const cells: Array<{ ch: string; i: number; cx: number; cy: number }> = []
  let idx = 0
  let widest = 0
  lines.forEach((line, li) => {
    const list = [...line]
    const ws = list.map((ch) => c.measureText(ch).width)
    const total = ws.reduce((sum, item) => sum + item, 0) + sp * Math.max(0, list.length - 1)
    widest = Math.max(widest, total)
    let cur = align === 'center' ? x - total / 2 : align === 'right' || align === 'end' ? x - total : x
    list.forEach((ch, k) => {
      cells.push({ ch, i: idx + k, cx: cur + ws[k] / 2, cy: y0 + li * lh })
      cur += ws[k] + sp
    })
    idx += list.length + 1
  })
  c.restore()
  const n = idx - 1
  const fxs = cells.map((cell) => fx(cell.i, n, cell.cx))
  for (const pass of ['stroke', 'fill'] as const) {
    if (pass === 'stroke' && !(o.st && o.st.length)) continue
    cells.forEach((cell, j) => {
      const f = fxs[j]
      if (!f || (f.a ?? 1) <= 0.001) return
      c.save()
      c.translate(cell.cx + (f.x ?? 0), cell.cy + (f.y ?? 0))
      if (f.r) c.rotate(f.r)
      const sx = (f.sc ?? 1) * (f.sx ?? 1)
      const sy = (f.sc ?? 1) * (f.sy ?? 1)
      if (sx !== 1 || sy !== 1) c.scale(sx, sy)
      text(s, cell.ch, 0, 0, {
        ...o,
        size,
        align: 'center',
        sp: 0,
        maxW: undefined,
        fill: f.fill ?? o.fill,
        alpha: (o.alpha ?? 1) * (f.a ?? 1),
        pass: o.st && o.st.length ? pass : undefined
      })
      c.restore()
    })
  }
  return widest
}

/**
 * 弧形排字（徽章、圆章）：a 为中间字所在角度，dir=1 顺时针。
 * 有意保持单行：字是沿着章的外圈排的，换行没有第二条弧可放，换行符按空格占位（和原来 canvas 把 \n 画成空格一致）
 */
export function arcText(s: S, str: string, x: number, y: number, r: number, a: number, o: TextOpt, gap = 1, dir = 1): void {
  const c = s.c
  const chars = [...str.replace(/\r\n?|\n/g, ' ')]
  if (!chars.length) return
  c.save()
  c.font = font(o.size, o.font ?? F.hei, o.weight ?? 800)
  const widths = chars.map((ch) => c.measureText(ch).width * gap)
  const total = widths.reduce((sum, item) => sum + item, 0)
  let cur = a - (dir * total) / r / 2
  c.restore()
  chars.forEach((ch, i) => {
    const half = widths[i] / r / 2
    cur += dir * half
    c.save()
    c.translate(x + Math.cos(cur) * r, y + Math.sin(cur) * r)
    c.rotate(cur + (dir > 0 ? PI / 2 : -PI / 2))
    text(s, ch, 0, 0, { ...o, maxW: undefined })
    c.restore()
    cur += dir * half
  })
}

/**
 * 竖排（古籍、书法）。文案带换行时换一列：按竖排的阅读顺序从右往左排，各列顶端对齐（按最长一列定顶），
 * 整块仍以 (x, y) 为中心；列距 = 字号 × (o.lh ?? 1.2)
 */
export function vtext(s: S, str: string, x: number, y: number, gap: number, o: TextOpt): void {
  const cols = splitLines(str)
  if (cols.length > 1) {
    const pitch = o.size * (o.lh ?? 1.2)
    const lists = cols.map((col) => [...col])
    const longest = lists.reduce((max, list) => Math.max(max, list.length), 0)
    const top0 = y - ((longest - 1) * gap) / 2
    lists.forEach((list, ci) => {
      const cx = x + ((lists.length - 1) / 2 - ci) * pitch
      list.forEach((ch, i) => text(s, ch, cx, top0 + i * gap, { ...o, maxW: undefined }))
    })
    return
  }
  const chars = [...str]
  const top = y - ((chars.length - 1) * gap) / 2
  chars.forEach((ch, i) => text(s, ch, x, top + i * gap, { ...o, maxW: undefined }))
}

// ── 质感 ────────────────────────────────────────────────────────────

/**
 * 刀模白边：把 path() 建出来的轮廓描一圈粗白边并带落影，再在上面画内容。
 * 复合路径（多个子路径）会自然并成一个外轮廓。
 */
export function cut(s: S, path: () => void, o: { w?: number; edge?: Paint; a?: number; blur?: number; oy?: number } = {}): void {
  const c = s.c
  const w = o.w ?? 5
  c.save()
  c.lineJoin = 'round'
  c.lineCap = 'round'
  path()
  shadow(s, `rgba(0,0,0,${o.a ?? 0.32})`, o.blur ?? 10, o.oy ?? 4)
  c.strokeStyle = o.edge ?? '#FFFFFF'
  c.lineWidth = w * 2
  c.stroke()
  noShadow(c)
  c.fillStyle = o.edge ?? '#FFFFFF'
  c.fill()
  c.restore()
}

/** 填当前路径 */
export function fill(c: C, paint: Paint): void {
  c.fillStyle = paint
  c.fill()
}

/** 描当前路径 */
export function stroke(c: C, paint: Paint, width: number, cap: CanvasLineCap = 'round'): void {
  c.strokeStyle = paint
  c.lineWidth = width
  c.lineCap = cap
  c.lineJoin = 'round'
  c.stroke()
}

/** 顶部高光（受光面）：在 path 里从 y0 到 y1 扫一道白色渐变 */
export function gloss(s: S, path: () => void, y0: number, y1: number, a = 0.45): void {
  const c = s.c
  c.save()
  path()
  c.clip()
  c.fillStyle = lg(c, 0, y0, 0, y1, `rgba(255,255,255,${a})`, 'rgba(255,255,255,0)')
  c.fillRect(-400, y0, 800, y1 - y0)
  c.restore()
}

/**
 * 扫光：一道斜向亮带从左扫到右（u 0→1），裁在 path 里。
 * span = 扫过的半宽，band = 亮带半宽。
 */
export function glint(s: S, path: () => void, u: number, span = 80, band = 14, a = 0.6, ang = 0.42): void {
  if (u <= 0 || u >= 1) return
  const c = s.c
  c.save()
  path()
  c.clip()
  c.translate(lerp(-span - band * 2, span + band * 2, u), 0)
  c.rotate(ang)
  c.fillStyle = lg(c, -band, 0, band, 0, 'rgba(255,255,255,0)', [0.5, `rgba(255,255,255,${a})`], 'rgba(255,255,255,0)')
  c.fillRect(-band, -400, band * 2, 800)
  c.restore()
}

/**
 * 内缘（边缘往里压一圈柔和的色，做出凹陷 / 玻璃 / 厚度感）。
 * path 可以自己 beginPath：这里是「裁进形状里，再沿轮廓描一圈带模糊的线」，只有内侧那半圈看得见。
 */
export function rim(s: S, path: () => void, color = 'rgba(0,0,0,0.28)', width = 3, blur = 6): void {
  const c = s.c
  c.save()
  path()
  c.clip()
  path()
  shadow(s, color, blur)
  c.strokeStyle = color
  c.lineWidth = width * 2
  c.stroke()
  c.restore()
}

/** 金箔渐变（竖向，y0 → y1） */
export function gold(c: C, y0: number, y1: number, x0 = 0, x1 = 0): CanvasGradient {
  return lg(c, x0, y0, x1, y1, [0, '#7A5418'], [0.22, '#F6E27A'], [0.45, '#C99A2E'], [0.62, '#FFF3B0'], [0.82, '#B8862B'], [1, '#6E4A12'])
}

/** 银色金属渐变 */
export function chrome(c: C, y0: number, y1: number, x0 = 0, x1 = 0): CanvasGradient {
  return lg(c, x0, y0, x1, y1, [0, '#F4F6F8'], [0.35, '#B8BEC6'], [0.5, '#6B727C'], [0.62, '#D9DDE2'], [1, '#8C939C'])
}

/** 警示斜纹（黄黑），裁在 path 里 */
export function stripes(s: S, path: () => void, a: string, b: string, gap = 14, ang = -0.75, shift = 0): void {
  const c = s.c
  c.save()
  path()
  c.clip()
  c.fillStyle = a
  c.fillRect(-500, -500, 1000, 1000)
  c.rotate(ang)
  c.fillStyle = b
  const off = ((shift % (gap * 2)) + gap * 2) % (gap * 2)
  for (let x = -400 - off; x < 400; x += gap * 2) c.fillRect(x, -500, gap, 1000)
  c.restore()
}

/** 圆角多边形（每个角按 r 倒圆） */
export function roundPoly(c: C, pts: Pt[], r: number): void {
  const n = pts.length
  c.beginPath()
  if (n < 3) return
  const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  const start = mid(pts[n - 1], pts[0])
  c.moveTo(start[0], start[1])
  for (let i = 0; i < n; i += 1) {
    const p = pts[i]
    const q = pts[(i + 1) % n]
    c.arcTo(p[0], p[1], q[0], q[1], r)
  }
  c.closePath()
}

/**
 * 齿轮（齿顶 R，齿根 r，teeth 个齿，hole 中心孔半径）。只建路径；孔用 evenodd 填。
 */
export function gear(c: C, x: number, y: number, R: number, r: number, teeth: number, rot = 0, hole = 0): void {
  c.beginPath()
  const step = TAU / teeth
  for (let i = 0; i < teeth; i += 1) {
    const a = rot + i * step
    const pts: Array<[number, number]> = [
      [a - step * 0.5, r],
      [a - step * 0.22, r],
      [a - step * 0.14, R],
      [a + step * 0.14, R],
      [a + step * 0.22, r]
    ]
    pts.forEach(([ang, rad0], j) => {
      const px = x + Math.cos(ang) * rad0
      const py = y + Math.sin(ang) * rad0
      if (i === 0 && j === 0) c.moveTo(px, py)
      else c.lineTo(px, py)
    })
  }
  c.closePath()
  if (hole > 0) {
    c.moveTo(x + hole, y)
    c.arc(x, y, hole, 0, TAU, true)
  }
}

/**
 * 指点的手（食指朝上，指尖在 (x, y)）。sc = 缩放，rot = 旋转（弧度，0 = 朝上）。
 * 白色手 + 深色轮廓，任何底色上都看得清。
 */
export function hand(s: S, x: number, y: number, sc = 1, rot = 0, skin = '#FFFFFF', ink = '#1B1D22'): void {
  const c = s.c
  c.save()
  c.translate(x, y)
  c.rotate(rot)
  c.scale(sc, sc)
  c.translate(0, 31)
  c.beginPath()
  c.moveTo(-4.5, -26)
  c.quadraticCurveTo(-4.5, -31.5, 0, -31.5)
  c.quadraticCurveTo(4.5, -31.5, 4.5, -26)
  c.lineTo(4.5, -7)
  c.quadraticCurveTo(4.5, -11, 8.5, -11)
  c.quadraticCurveTo(12.5, -11, 12.5, -7)
  c.lineTo(12.5, -4)
  c.quadraticCurveTo(12.5, -8, 16.5, -8)
  c.quadraticCurveTo(20.5, -8, 20.5, -4)
  c.lineTo(20.5, -1)
  c.quadraticCurveTo(20.5, -5, 24.5, -5)
  c.quadraticCurveTo(28.5, -5, 28.5, -1)
  c.lineTo(28.5, 11)
  c.quadraticCurveTo(28.5, 27, 15, 28)
  c.lineTo(3, 28)
  c.quadraticCurveTo(-5, 28, -9.5, 20)
  c.lineTo(-18.5, 6.5)
  c.quadraticCurveTo(-21.5, 1.5, -17.5, -0.5)
  c.quadraticCurveTo(-13.5, -2.5, -10.5, 2)
  c.lineTo(-4.5, 9)
  c.closePath()
  drop(s, 0.3, 6, 2)
  c.fillStyle = skin
  c.fill()
  noShadow(c)
  c.lineWidth = 2.4
  c.strokeStyle = ink
  c.lineJoin = 'round'
  c.stroke()
  c.lineWidth = 1.8
  c.beginPath()
  c.moveTo(4.5, -7)
  c.lineTo(4.5, 4)
  c.moveTo(12.5, -4)
  c.lineTo(12.5, 6)
  c.moveTo(20.5, -1)
  c.lineTo(20.5, 7)
  c.stroke()
  c.restore()
}

/** 半调网点（漫画质感），裁在 path 里 */
export function halftone(s: S, path: () => void, color: string, gap = 6, rmax = 1.6, angle = 0.5, x0 = -60, y0 = -60, x1 = 60, y1 = 60): void {
  const c = s.c
  c.save()
  path()
  c.clip()
  c.fillStyle = color
  c.rotate(angle)
  c.beginPath()
  for (let y = y0 * 1.5; y <= y1 * 1.5; y += gap) {
    for (let x = x0 * 1.5; x <= x1 * 1.5; x += gap) {
      const f = c01((x - x0 * 1.5) / ((x1 - x0) * 1.5))
      const r = rmax * (0.25 + 0.75 * f)
      c.moveTo(x + r, y)
      c.arc(x, y, r, 0, TAU)
    }
  }
  c.fill()
  c.restore()
}

// ── 点缀 ────────────────────────────────────────────────────────────

/**
 * 文字扫光用的横向渐变：底色 base，u（0..1）处有一道亮带。拿去当 text 的 fill 就是字上走过一道光。
 * u 不在 0..1 里时返回纯底色。
 */
export function shine(c: C, x0: number, x1: number, u: number, base: string, hi = '#FFFFFF', w = 0.12): Paint {
  if (u <= 0 || u >= 1) return base
  const g = c.createLinearGradient(x0, 0, x1, 0)
  const at = (v: number): number => c01(v)
  g.addColorStop(0, base)
  if (u - w > 0) g.addColorStop(at(u - w), base)
  g.addColorStop(at(u), hi)
  if (u + w < 1) g.addColorStop(at(u + w), base)
  g.addColorStop(1, base)
  return g
}

/** 闪烁的四角星（静态时停在亮的那一刻） */
export function twinkle(s: S, x: number, y: number, r: number, color = '#FFFFFF', period = 1.3, off = 0): void {
  const c = s.c
  const u = s.still ? 0.85 : 0.5 + 0.5 * Math.sin((s.t / period + off) * TAU)
  const k = 0.3 + 0.7 * u
  c.save()
  glow(s, rgba(color, 0.9), 6)
  spark(c, x, y, r * k, 0.2, (s.still ? 0 : s.t * 0.6) + off)
  fill(c, color)
  c.restore()
}

/** 彩纸：从 y0 落到 y1 的一片区域（循环落），翻转的纸片有 3D 感 */
export function confetti(
  s: S,
  o: { n: number; x0: number; x1: number; y0: number; y1: number; colors: string[]; size?: number; seed?: number; speed?: number; alpha?: number }
): void {
  const c = s.c
  const size = o.size ?? 4
  const speed = o.speed ?? 1
  const seed = o.seed ?? 1
  const span = o.y1 - o.y0
  for (let i = 0; i < o.n; i += 1) {
    const life = 1.6 + rnd(i, seed) * 1.4
    const u = s.still ? rnd(i, seed + 3) : (s.t * speed / life + rnd(i, seed + 3)) % 1
    const x = lerp(o.x0, o.x1, rnd(i, seed + 1)) + Math.sin((u * 3 + rnd(i, seed + 2)) * TAU) * 6
    const y = o.y0 + span * u
    const flip = Math.cos((u * 5 + rnd(i, seed + 4)) * TAU)
    const a = (u * 4 + rnd(i, seed + 5)) * TAU
    c.save()
    c.translate(x, y)
    c.rotate(a)
    c.scale(1, Math.max(0.15, Math.abs(flip)))
    c.globalAlpha *= (o.alpha ?? 1) * (u > 0.85 ? (1 - u) / 0.15 : 1)
    c.fillStyle = o.colors[i % o.colors.length]
    if (i % 3 === 0) {
      circ(c, 0, 0, size * 0.55)
      c.fill()
    } else c.fillRect(-size / 2, -size * 0.3, size, size * 0.6)
    c.restore()
  }
}

/**
 * 一次性的迸发粒子（t0 起爆，dur 内飞出并淡掉）。
 * 静态贴纸停在 0.55 处（已经散开、还没消失）。
 */
export function sparks(
  s: S,
  o: { n: number; x?: number; y?: number; t0: number; dur?: number; r0?: number; r1: number; size?: number; colors: string[]; seed?: number; kind?: 'dot' | 'star' | 'line' }
): void {
  const c = s.c
  const dur = o.dur ?? 0.7
  const u = s.still ? 0.55 : seg(s.t, o.t0, o.t0 + dur)
  if (u <= 0 || u >= 1) return
  const e = ease.out3(u)
  const seed = o.seed ?? 2
  const kind = o.kind ?? 'dot'
  for (let i = 0; i < o.n; i += 1) {
    const a = (i / o.n) * TAU + (rnd(i, seed) - 0.5) * 0.6
    const reach = lerp(o.r0 ?? 0, o.r1 * (0.7 + rnd(i, seed + 1) * 0.5), e)
    const px = (o.x ?? 0) + Math.cos(a) * reach
    const py = (o.y ?? 0) + Math.sin(a) * reach
    const sz = (o.size ?? 3) * (1 - u * 0.7) * (0.6 + rnd(i, seed + 2) * 0.8)
    c.save()
    c.globalAlpha *= 1 - ease.in2(u)
    c.fillStyle = o.colors[i % o.colors.length]
    c.strokeStyle = o.colors[i % o.colors.length]
    if (kind === 'star') {
      spark(c, px, py, sz * 1.6, 0.22, a)
      c.fill()
    } else if (kind === 'line') {
      c.lineWidth = sz * 0.7
      c.lineCap = 'round'
      c.beginPath()
      c.moveTo(px - Math.cos(a) * sz * 3, py - Math.sin(a) * sz * 3)
      c.lineTo(px, py)
      c.stroke()
    } else {
      circ(c, px, py, sz)
      c.fill()
    }
    c.restore()
  }
}

/** 冲击环（t0 起，扩散并变细） */
export function ring(s: S, x: number, y: number, t0: number, r0: number, r1: number, color: string, width = 4, dur = 0.5): void {
  const u = s.still ? -1 : seg(s.t, t0, t0 + dur)
  if (u <= 0 || u >= 1) return
  const c = s.c
  c.save()
  c.globalAlpha *= 1 - u
  circ(c, x, y, lerp(r0, r1, ease.out3(u)))
  stroke(c, color, width * (1 - u * 0.8))
  c.restore()
}

/** 速度线 / 动感线（几道短横线） */
export function speedLines(c: C, x: number, y: number, len: number, gap: number, n: number, color: string, width = 2.4): void {
  c.save()
  c.strokeStyle = color
  c.lineWidth = width
  c.lineCap = 'round'
  for (let i = 0; i < n; i += 1) {
    const yy = y + (i - (n - 1) / 2) * gap
    const l = len * (i % 2 === 0 ? 1 : 0.65)
    c.beginPath()
    c.moveTo(x, yy)
    c.lineTo(x + l, yy)
    c.stroke()
  }
  c.restore()
}

// ── 变换 ────────────────────────────────────────────────────────────

/** 以 (x, y) 为中心缩放 */
export function scaleAt(c: C, x: number, y: number, sx: number, sy = sx): void {
  c.translate(x, y)
  c.scale(sx, sy)
  c.translate(-x, -y)
}

/** 以 (x, y) 为中心旋转 */
export function rotAt(c: C, x: number, y: number, a: number): void {
  c.translate(x, y)
  c.rotate(a)
  c.translate(-x, -y)
}

/** 弹入：0 → 1 带过冲；返回缩放值 */
export function popScale(u: number, s0 = 0, over = 1.8): number {
  if (u <= 0) return s0
  if (u >= 1) return 1
  return lerp(s0, 1, ease.back(u, over))
}

// ── 参数 ────────────────────────────────────────────────────────────

export function pText(key: string, label: string, def: string): MotionParamDef {
  return { key, label, type: 'text', group: 'text', default: def }
}
export function pColor(key: string, label: string, def: string): MotionParamDef {
  return { key, label, type: 'color', group: 'look', default: def }
}
export function pRange(key: string, label: string, def: number, min: number, max: number, step = 0.01, group: MotionParamDef['group'] = 'look', unit?: string): MotionParamDef {
  return { key, label, type: 'range', group, default: def, min, max, step, ...(unit ? { unit } : {}) }
}
export function pSelect(key: string, label: string, def: string, options: Array<[string, string]>, group: MotionParamDef['group'] = 'look'): MotionParamDef {
  return { key, label, type: 'select', group, default: def, options: options.map(([value, name]) => ({ value, label: name })) }
}
export function pToggle(key: string, label: string, def: boolean, group: MotionParamDef['group'] = 'look'): MotionParamDef {
  return { key, label, type: 'toggle', group, default: def }
}

// ── 脚手架 ──────────────────────────────────────────────────────────

export type PackSpec = {
  id: string
  name: string
  cat: StickerCategory
  /** 静态贴纸：画面不动（可以选淡入 / 弹出 / 上浮出现） */
  still?: boolean
  /** 默认时长（秒），动态默认 3，静态默认 4 */
  sec?: number
  /** 内容外框（单位，宽 × 高），缩略图按它居中缩放 */
  box?: [number, number]
  /** 内容中心在原点下方多少单位（默认 0）；只影响缩略图摆位 */
  thumbCy?: number
  /** 默认位置（画面比例） */
  at?: [number, number]
  /**
   * 「大小 100%」对应的显示比例。不写就按 box 自动算：横幅类显示宽 ≈ 175 单位、方形 ≈ 140 单位
   * （竖屏里约占画宽一半 / 四成）
   */
  scale?: number
  /** 搜索词 */
  kw?: string
  note?: string
  params?: MotionParamDef[]
  /** 出场：auto = 淡出并缩小（默认）；none = 画法自己用 s.out() 处理 */
  exit?: 'auto' | 'none'
  /**
   * 面板缩略图停在第几秒（默认 2.2 秒：入场动作都做完了）。
   * 缩略图固定取进度 0.55，所以这里换算成缩略图专用的片段时长；悬停预览也按这个时长播。
   */
  thumbAt?: number
  draw: (s: S) => void
}

/** 缩略图（16:9）里内容占多大：高最多 84%，宽最多 90%（返回的是绝对比例，用前要除以 base） */
function thumbSize(box: [number, number]): number {
  const [bw, bh] = box
  // 缩略图短边 = 高；100 单位 = 0.3·高 → 内容高 = bh/100·0.3·size·高
  return clamp(Math.min(280 / Math.max(1, bh), 533 / Math.max(1, bw)), 0.25, 4)
}

/** 「大小 100%」的显示比例：横幅显示宽 175 单位，其余 140 单位 */
function autoScale(box: [number, number]): number {
  const [bw, bh] = box
  const wide = bw / Math.max(1, bh) > 1.6
  return clamp((wide ? 175 : 140) / Math.max(1, bw), 0.4, 1.2)
}

/** 把文案里的第一个数字按 u（0..1）从 0 滚到原值：「+128%」→「+64%」→「+128%」，小数位数保持 */
export function countUp(str: string, u: number): string {
  const m = str.match(/^(.*?)(\d+(?:\.\d+)?)(.*)$/)
  if (!m) return str
  const digits = m[2].includes('.') ? (m[2].split('.')[1] ?? '').length : 0
  return `${m[1]}${(Number(m[2]) * c01(u)).toFixed(digits)}${m[3]}`
}

function resetCtx(c: C): void {
  c.lineJoin = 'round'
  c.lineCap = 'round'
  c.miterLimit = 4
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.globalCompositeOperation = 'source-over'
  c.filter = 'none'
  c.setLineDash([])
  noShadow(c)
  setSpacing(c, 0)
}

/**
 * 每张贴纸都有的外观 / 动作参数（2026-11-28：贴纸 1005 款里 650 多款只有 2–3 个能调的参数）。
 * 在 pack 的外层画法里实现，不用每款各写一遍；默认值 = 不改，旧工程画面不变。
 */
/**
 * 黑白 / 纯白线稿的几款：色相、饱和度怎么拖都没变化（2026-11-28 参数体检），不挂这两个（要换色用它自己的颜色参数）
 */
const NO_HUE: ReadonlySet<string> = new Set([
  'pk-art-brush', 'pk-art-doodle-arrow', 'pk-art-doodle-circle', 'pk-art-doodle-burst', 'pk-art-doodle-wave', 'pk-art-doodle-smile',
  'pk-split-page-dots', 'pk-split-mid-title', 'pk-template-social', 'pk-template-wave', 'pk-template-plane', 'pk-template-heart'
])
const NO_SATURATE: ReadonlySet<string> = new Set([
  ...[...NO_HUE].filter((id) => id !== 'pk-split-mid-title'),
  'pk-vlog-vx-record-life', 'pk-vlog-vx-rec-icons', 'pk-vlog-vx-soundwave', 'pk-vlog-vx-corner', 'pk-vlog-vx-arrow', 'pk-vlog-vx-tape', 'pk-variety-vx-next'
])
const SHARED_PARAMS = (still: boolean, id: string): MotionParamDef[] => [
  pRange('opacity', '不透明度', 1, 0, 1, 0.01),
  ...(NO_HUE.has(id) ? [] : [pRange('hue', '色相偏移（整张换色）', 0, -180, 180, 1, 'look', '°')]),
  ...(NO_SATURATE.has(id) ? [] : [pRange('saturate', '饱和度', 1, 0, 2, 0.01)]),
  pToggle('flip', '水平翻转', false, 'transform'),
  pSelect(
    'idle',
    '持续小动作',
    'none',
    [
      ['none', '不加'],
      ['float', '上下漂浮'],
      ['sway', '左右摇摆'],
      ['pulse', '呼吸缩放'],
      ['wiggle', '抖动']
    ],
    'anim'
  ),
  { ...pRange('idleAmp', '小动作幅度', 1, 0.2, 3, 0.05, 'anim'), when: [{ key: 'idle', not: ['none'] }] },
  { ...pRange('idlePeriod', '小动作周期', 1.6, 0.3, 6, 0.05, 'anim', '秒'), when: [{ key: 'idle', not: ['none'] }] },
  ...(still
    ? []
    : [
      pSelect(
        'enterFx',
        '额外入场（叠在自带动作上）',
        'none',
        [
          ['none', '不加'],
          ['fade', '淡入'],
          ['pop', '弹出'],
          ['rise', '从下浮上来'],
          ['slide', '从左滑进来']
        ],
        'anim'
      ),
      { ...pRange('enterSec', '额外入场用时', 0.4, 0.1, 2, 0.05, 'anim', '秒'), when: [{ key: 'enterFx', not: ['none'] }] }
    ])
]

/** 共用参数的画法：返回这一帧要叠的透明度 / 缩放 / 位移 / 旋转（单位：贴纸单位、度） */
function sharedPose(v0: MotionValues, rt: number, own: ReadonlySet<string>): { alpha: number; sc: number; dx: number; dy: number; rot: number } {
  // 这一款自己声明过的同名参数归它自己画，这里当没有
  const v: MotionValues = own.size ? Object.fromEntries(Object.entries(v0).filter(([key]) => !own.has(key))) : v0
  let alpha = clamp(numOf(v.opacity, 1), 0, 1)
  let sc = 1
  let dx = 0
  let dy = 0
  let rot = 0
  const idle = typeof v.idle === 'string' ? v.idle : 'none'
  if (idle !== 'none') {
    const amp = clamp(numOf(v.idleAmp, 1), 0, 5)
    const ph = (rt / Math.max(0.1, numOf(v.idlePeriod, 1.6))) * TAU
    if (idle === 'float') dy = Math.sin(ph) * 6 * amp
    else if (idle === 'sway') rot = Math.sin(ph) * 6 * amp
    else if (idle === 'pulse') sc = 1 + Math.sin(ph) * 0.05 * amp
    else if (idle === 'wiggle') {
      dx = noise(rt * 9, 3) * 2.4 * amp
      dy = noise(rt * 9, 7) * 2.4 * amp
      rot = noise(rt * 7, 11) * 3 * amp
    }
  }
  const enter = typeof v.enterFx === 'string' ? v.enterFx : 'none'
  if (enter !== 'none') {
    const u = c01(rt / Math.max(0.05, numOf(v.enterSec, 0.4)))
    if (enter === 'fade') alpha *= ease.out2(u)
    else if (enter === 'pop') {
      alpha *= c01(u * 3)
      sc *= popScale(u, 0.3, 2.2)
    } else if (enter === 'rise') {
      alpha *= ease.out2(u)
      dy += (1 - ease.out3(u)) * 40
    } else if (enter === 'slide') {
      alpha *= ease.out2(u)
      dx -= (1 - ease.out3(u)) * 90
    }
  }
  return { alpha, sc, dx, dy, rot }
}

export function pack(spec: PackSpec): StickerAssetDef {
  const still = spec.still === true
  const sec = spec.sec ?? (still ? 4 : 3)
  const at = spec.at ?? [0.5, 0.42]
  const box = spec.box ?? [100, 100]
  const scale = spec.scale ?? autoScale(box)
  const base: MotionParamDef[] = [
    pRange('x', '水平位置', at[0], 0, 1, 0.005, 'transform'),
    pRange('y', '垂直位置', at[1], 0, 1, 0.005, 'transform'),
    pRange('size', '大小', 1, 0.2, 3, 0.01, 'transform'),
    pRange('rotate', '旋转', 0, -180, 180, 1, 'transform', '°'),
    still
      ? pSelect(
        'appear',
        '出现方式',
        'none',
        [
          ['none', '直接出现'],
          ['fade', '淡入淡出'],
          ['pop', '弹出'],
          ['rise', '上浮']
        ],
        'anim'
      )
      : pRange('speed', '动作速度', 1, 0.25, 2, 0.05, 'anim'),
    ...(still || spec.exit === 'none' ? [] : [pToggle('fadeOut', '结尾淡出', true, 'anim')]),
    ...SHARED_PARAMS(still, spec.id)
  ]
  const extra0 = spec.params ?? []
  // 这款自己声明过同名参数的，以它自己的为准（不重复挂）
  const own = new Set(extra0.map((p) => p.key))
  for (let i = base.length - 1; i >= 0; i -= 1) if (own.has(base[i].key)) base.splice(i, 1)
  const extra = extra0
  const texts = extra.filter((item) => item.type === 'text')
  const accent = extra.find((item) => item.type === 'color')
  const exitMode = spec.exit ?? 'auto'
  return {
    id: spec.id,
    name: spec.name,
    category: spec.cat,
    format: still ? 'svg' : 'svg-anim',
    durationFrames: Math.round(sec * 30),
    style: 'icon',
    text: typeof texts[0]?.default === 'string' ? texts[0].default : '',
    text2: typeof texts[1]?.default === 'string' ? texts[1].default : '',
    colors: ['#FFFFFF', typeof accent?.default === 'string' ? accent.default : '#FFD23A', '#111111'],
    x: at[0],
    y: at[1],
    params: [...base, ...extra],
    note: spec.note,
    sub: still ? '静态' : '动态',
    keywords: spec.kw,
    // 100 单位 = 短边 0.3：内容中心往下偏 thumbCy 单位时，缩略图里整体往上挪回来
    thumb: { x: 0.5, y: 0.5 - (spec.thumbCy ?? 0) * 0.003 * thumbSize(box), size: thumbSize(box) / scale, ...(still ? {} : { __clipSec: Math.max(sec, (spec.thumbAt ?? 2.2) / 0.55) }) },
    draw: (ctx, p, w, h, params) => {
      const v: MotionValues = params ?? {}
      const d = Math.max(0.2, numOf(v.__clipSec, sec))
      const rt = clamp(p, 0, 1) * d
      const speed = clamp(numOf(v.speed, 1), 0.05, 8)
      const k0 = (Math.min(w, h) * 0.3 * scale * Math.max(0.01, numOf(v.size, 1))) / 100
      let alpha = 1
      let sc = 1
      let dy = 0
      if (still) {
        const mode = typeof v.appear === 'string' ? v.appear : 'none'
        if (mode !== 'none') {
          const a = seg(rt, 0, mode === 'pop' ? 0.42 : 0.35)
          const b = seg(rt, d - 0.36, d - 0.06)
          alpha = ease.out2(a) * (1 - ease.in2(b))
          if (mode === 'pop') sc = popScale(a, 0.3, 2.2) * (1 - 0.15 * ease.in2(b))
          if (mode === 'rise') dy = (1 - ease.out3(a)) * 14 - ease.in2(b) * 8
        }
      } else if (exitMode === 'auto' && v.fadeOut !== false) {
        const b = seg(rt, d - 0.34, d - 0.06)
        alpha = 1 - ease.in2(b)
        sc = 1 - 0.16 * ease.in2(b)
      }
      // 共用参数（不透明度 / 持续小动作 / 额外入场）：静态贴纸的「持续小动作」也按真实时间动
      const pose = sharedPose(v, rt, own)
      alpha *= pose.alpha
      sc *= pose.sc
      if (alpha <= 0.002) return
      const k = k0 * sc
      const s: S = {
        c: ctx,
        t: still ? 0 : rt * speed,
        rt,
        d,
        k,
        v,
        still,
        in: (dur = 0.5, delay = 0) => (still ? 1 : c01((rt * speed - delay) / Math.max(0.001, dur))),
        out: (dur = 0.35) => (still ? 0 : seg(rt, d - dur - 0.06, d - 0.06)),
        ph: (period, off = 0) => (still ? ((off % 1) + 1) % 1 : ((((rt * speed) / period + off) % 1) + 1) % 1),
        osc: (period, off = 0) => (still ? 0 : Math.sin(((rt * speed) / period + off) * TAU)),
        str: (key, def = '') => (typeof v[key] === 'string' ? (v[key] as string) : def),
        num: (key, def = 0) => numOf(v[key], def),
        col: (key, def) => (typeof v[key] === 'string' && (v[key] as string).trim() ? (v[key] as string) : def),
        on: (key, def = false) => (typeof v[key] === 'boolean' ? (v[key] as boolean) : def)
      }
      ctx.save()
      ctx.globalAlpha *= alpha
      ctx.translate(numOf(v.x, at[0]) * w + pose.dx * k, numOf(v.y, at[1]) * h + (dy + pose.dy) * k)
      const rot = numOf(v.rotate, 0) + pose.rot
      if (rot) ctx.rotate(rad(rot))
      ctx.scale(v.flip === true && !own.has('flip') ? -k : k, k)
      resetCtx(ctx)
      // 整张换色：色相 / 饱和度用 canvas filter（默认 0° / 1 不加，画法不变也不多花钱）
      const hue = own.has('hue') ? 0 : numOf(v.hue, 0)
      const sat = own.has('saturate') ? 1 : numOf(v.saturate, 1)
      if (hue || sat !== 1) ctx.filter = `${hue ? `hue-rotate(${hue}deg) ` : ''}${sat !== 1 ? `saturate(${sat})` : ''}`.trim()
      spec.draw(s)
      ctx.restore()
    }
  }
}
