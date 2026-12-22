/**
 * 三维动效 风格5「手绘科普」的画笔：所有东西都像手画的漫画。
 *
 * - 粗的深棕墨线描边 + 平涂的饱和色 + 错版（riso）阴影：每块颜色下面垫一块错开一点的深色，填色本身也和墨线错开一丝；
 * - 线条「沸腾」（boil）：手绘动画每秒重画 8 张，线条每张都抖一点点 —— 这里用 boil 帧号当随机种子，形状本身不动、线在颤；
 * - 网点（halftone）、排线、星星、闪电、烟团、滴落的颜料；
 * - 手写字：霞鹜漫黑 / 站酷快乐体，粗墨边 + 错版阴影，每个字可以单独弹、转、抖；化学式自动把数字写成下标。
 *
 * 画法都按「墨环境」Ink 走（画布、短边、时间、boil 帧、配色、线宽），场景（fxEb7SciScenes.ts）和整片画法（fxEb7Sci.ts）共用。
 */
import { effectFont } from './effectFonts'
import { clamp, clamp01, hash, mix, rgba, type Box, type Ctx } from './fxCleanKit'

export { clamp, clamp01, mix, rgba }
export type { Box, Ctx }

// ── 配色 ─────────────────────────────────────────────────────────────

export type SciPal = {
  id: string
  name: string
  /** 纸 / 背景 */
  paper: string
  paper2: string
  /** 墨线 */
  ink: string
  /** 直接画在背景上的细线（深底时要亮） */
  line: string
  y: string
  m: string
  c: string
  g: string
  o: string
  p: string
  b: string
  r: string
  /** 场景面板轮换用的几种主色 */
  cycle: string[]
  dark: boolean
}

const mk = (p: Omit<SciPal, 'cycle'>): SciPal => ({ ...p, cycle: [p.y, p.c, p.m, p.g, p.o, p.p, p.b] })
export const SCI_PALS: SciPal[] = [
  mk({ id: 'psy', name: '迷幻漫画（默认：奶油纸 + 高饱和）', paper: '#fbefd5', paper2: '#f6dcb6', ink: '#3b2316', line: '#3b2316', y: '#ffd23f', m: '#ef4f91', c: '#35c2d8', g: '#76c44e', o: '#ff7a3d', p: '#8f5fd0', b: '#3f74e0', r: '#f04a3a', dark: false }),
  mk({ id: 'paper', name: '素描本（米白纸 + 柔和色）', paper: '#f7f2e6', paper2: '#ece3cf', ink: '#2c2a33', line: '#2c2a33', y: '#f2c84b', m: '#e2718f', c: '#5bb7c9', g: '#8cbf6a', o: '#ee8a4f', p: '#9a7fcf', b: '#5b86d6', r: '#e05a4a', dark: false }),
  mk({ id: 'night', name: '夜光（深紫底 + 荧光色）', paper: '#2a1d3f', paper2: '#3a2858', ink: '#140b20', line: '#f3e8ff', y: '#ffe14d', m: '#ff4fa3', c: '#3fe0f0', g: '#86e05a', o: '#ff8a3d', p: '#b07cff', b: '#4f8cff', r: '#ff5a4a', dark: true }),
  mk({ id: 'mint', name: '薄荷实验室（浅绿纸 + 糖果色）', paper: '#e9f6ec', paper2: '#d3ecd9', ink: '#1f3a33', line: '#1f3a33', y: '#ffd84a', m: '#ff6f91', c: '#2fb8c9', g: '#59b85a', o: '#ff8c42', p: '#7d6bd6', b: '#3a7be0', r: '#ef4b3f', dark: false })
]
export const sciPalOf = (id: string): SciPal => SCI_PALS.find((p) => p.id === id) ?? (SCI_PALS[0] as SciPal)

// ── 墨环境 ───────────────────────────────────────────────────────────

export type Ink = {
  c: Ctx
  /** 短边像素 */
  S: number
  /** 秒（整片时间） */
  t: number
  /** boil 帧号（每秒 boilFps 张） */
  b: number
  /** 线条抖动幅度（像素） */
  amp: number
  /** 基础墨线宽 */
  lw: number
  pal: SciPal
}

export function makeInk(c: Ctx, S: number, t: number, pal: SciPal, boilFps = 8, wobble = 1): Ink {
  return { c, S, t, b: Math.floor(t * Math.max(1, boilFps)), amp: S * 0.0024 * wobble, lw: Math.max(1.5, S * 0.0058), pal }
}

/** 换一块画布 / 时间画同一套 */
export const inkOn = (k: Ink, c: Ctx): Ink => ({ ...k, c })

// ── 缓动 / 弹簧 ──────────────────────────────────────────────────────

export const easeOut = (t: number): number => 1 - (1 - clamp01(t)) ** 3
export const easeIn = (t: number): number => clamp01(t) ** 3
export const easeInOut = (t: number): number => {
  const x = clamp01(t)
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2
}
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
export const prog = (t: number, a: number, d: number): number => clamp01((t - a) / Math.max(1e-3, d))
/** 弹簧：u 秒前开始，冲过头再回来（最多冲过约 16%），1.2 秒后停稳 */
export function spring(u: number, stiff = 1): number {
  if (u <= 0) return 0
  const x = u * stiff
  if (x > 1.6) return 1
  return 1 - Math.exp(-7 * x) * Math.cos(12 * x)
}
/** 弹进来：0 → 1 带回弹（easeOutBack） */
export function back(t: number, s = 1.9): number {
  const p = clamp01(t) - 1
  return 1 + (s + 1) * p * p * p + s * p * p
}
export const rnd = (...n: number[]): number => hash(n.reduce((a, v, i) => a + v * (i * 17.13 + 3.71), 0.5))
/** -1..1 的抖动（同一 boil 帧内不变） */
export const jit = (k: Ink, seed: number, i: number): number => (rnd(seed, i, k.b) - 0.5) * 2

export const lerpBox = (a: Box, b: Box, t: number): Box => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), w: lerp(a.w, b.w, t), h: lerp(a.h, b.h, t) })
export const insetB = (b: Box, d: number): Box => ({ x: b.x + d, y: b.y + d, w: Math.max(1, b.w - d * 2), h: Math.max(1, b.h - d * 2) })

// ── 路径 ─────────────────────────────────────────────────────────────

export type P = [number, number]

/** 过中点的二次曲线：折线变成顺手画出来的圆滑线 */
export function smooth(pts: P[], closed: boolean): Path2D {
  const p = new Path2D()
  const n = pts.length
  if (n < 2) return p
  if (!closed) {
    const a = pts[0] as P
    p.moveTo(a[0], a[1])
    for (let i = 1; i < n - 1; i += 1) {
      const q = pts[i] as P
      const r = pts[i + 1] as P
      p.quadraticCurveTo(q[0], q[1], (q[0] + r[0]) / 2, (q[1] + r[1]) / 2)
    }
    const z = pts[n - 1] as P
    p.lineTo(z[0], z[1])
    return p
  }
  const m0 = mid(pts[n - 1] as P, pts[0] as P)
  p.moveTo(m0[0], m0[1])
  for (let i = 0; i < n; i += 1) {
    const q = pts[i] as P
    const m = mid(q, pts[(i + 1) % n] as P)
    p.quadraticCurveTo(q[0], q[1], m[0], m[1])
  }
  p.closePath()
  return p
}
const mid = (a: P, b: P): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]

/** 每个点按 boil 帧抖一下再连成圆滑线 */
export function wob(k: Ink, pts: P[], closed: boolean, seed: number, amp = 1): Path2D {
  const a = k.amp * amp
  return smooth(
    pts.map((q, i) => [q[0] + jit(k, seed, i * 2) * a, q[1] + jit(k, seed, i * 2 + 1) * a]),
    closed
  )
}

/** 圆角矩形一圈的采样点（step 像素一个） */
export function rectPts(b: Box, r: number, step: number): P[] {
  const rr = Math.max(0, Math.min(r, b.w / 2, b.h / 2))
  const out: P[] = []
  const edge = (x0: number, y0: number, x1: number, y1: number): void => {
    const len = Math.hypot(x1 - x0, y1 - y0)
    const n = Math.max(1, Math.round(len / step))
    for (let i = 0; i < n; i += 1) out.push([lerp(x0, x1, i / n), lerp(y0, y1, i / n)])
  }
  const arc = (cx: number, cy: number, a0: number): void => {
    if (rr < 1) return
    const n = Math.max(2, Math.round((rr * Math.PI) / 2 / step))
    for (let i = 0; i < n; i += 1) {
      const a = a0 + (i / n) * (Math.PI / 2)
      out.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr])
    }
  }
  edge(b.x + rr, b.y, b.x + b.w - rr, b.y)
  arc(b.x + b.w - rr, b.y + rr, -Math.PI / 2)
  edge(b.x + b.w, b.y + rr, b.x + b.w, b.y + b.h - rr)
  arc(b.x + b.w - rr, b.y + b.h - rr, 0)
  edge(b.x + b.w - rr, b.y + b.h, b.x + rr, b.y + b.h)
  arc(b.x + rr, b.y + b.h - rr, Math.PI / 2)
  edge(b.x, b.y + b.h - rr, b.x, b.y + rr)
  arc(b.x + rr, b.y + rr, Math.PI)
  return out
}

export function ellPts(cx: number, cy: number, rx: number, ry: number, n = 28, rot = 0, a0 = 0, a1 = Math.PI * 2): P[] {
  const out: P[] = []
  const closed = Math.abs(a1 - a0 - Math.PI * 2) < 1e-6
  const cnt = closed ? n : n + 1
  const cr = Math.cos(rot)
  const sr = Math.sin(rot)
  for (let i = 0; i < cnt; i += 1) {
    const a = a0 + ((a1 - a0) * i) / n
    const x = Math.cos(a) * rx
    const y = Math.sin(a) * ry
    out.push([cx + x * cr - y * sr, cy + x * sr + y * cr])
  }
  return out
}

/** 有机的一团（熔岩灯）：半径按几个低频正弦起伏，t 让它慢慢变形 */
export function blobPts(cx: number, cy: number, r: number, seed: number, t: number, lumpy = 0.18, n = 26): P[] {
  const out: P[] = []
  const f1 = 2 + Math.floor(rnd(seed, 1) * 3)
  const f2 = 3 + Math.floor(rnd(seed, 2) * 3)
  const p1 = rnd(seed, 3) * 6.28
  const p2 = rnd(seed, 4) * 6.28
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2
    const rr = r * (1 + lumpy * (Math.sin(a * f1 + p1 + t * 0.9) * 0.6 + Math.sin(a * f2 + p2 - t * 0.7) * 0.4))
    out.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr])
  }
  return out
}

export function starPts(cx: number, cy: number, r1: number, r2: number, n: number, rot = 0): P[] {
  const out: P[] = []
  for (let i = 0; i < n * 2; i += 1) {
    const a = rot + (i / (n * 2)) * Math.PI * 2 - Math.PI / 2
    const r = i % 2 ? r2 : r1
    out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r])
  }
  return out
}

/** 多边形每条边细分成 n 段（wob 圆滑之后角还是尖的，不会变成蛋形） */
export function poly(pts: P[], n = 4, closed = true): P[] {
  const out: P[] = []
  const m = closed ? pts.length : pts.length - 1
  for (let i = 0; i < m; i += 1) {
    const a = pts[i] as P
    const b = pts[(i + 1) % pts.length] as P
    for (let j = 0; j < n; j += 1) out.push([lerp(a[0], b[0], j / n), lerp(a[1], b[1], j / n)])
  }
  if (!closed) out.push(pts[pts.length - 1] as P)
  return out
}

/** 线段上的几个点（画手抖的直线用） */
export function segPts(x0: number, y0: number, x1: number, y1: number, n = 5): P[] {
  const out: P[] = []
  for (let i = 0; i <= n; i += 1) out.push([lerp(x0, x1, i / n), lerp(y0, y1, i / n)])
  return out
}

/** 闪电（以 cx,cy 为中心，高 h，转 rot） */
export function boltPts(cx: number, cy: number, h: number, rot = 0): P[] {
  const raw: P[] = [
    [0.1, -0.5],
    [-0.28, 0.05],
    [-0.02, 0.05],
    [-0.14, 0.5],
    [0.3, -0.08],
    [0.04, -0.08],
    [0.22, -0.5]
  ]
  const cr = Math.cos(rot)
  const sr = Math.sin(rot)
  return raw.map(([x, y]) => [cx + (x * cr - y * sr) * h, cy + (x * sr + y * cr) * h])
}

// ── 上色 ─────────────────────────────────────────────────────────────

export type PaintOpt = {
  /** 错版阴影色（null = 不要；默认 = 填色和墨混一点） */
  shade?: string | null
  /** 阴影错开多远（短边比例；默认 0.008） */
  off?: number
  lw?: number
  ink?: string | null
  alpha?: number
}

/** 错版涂色：深色阴影错开垫底 → 平涂（和线也错开一丝）→ 粗墨线 */
export function paint(k: Ink, path: Path2D, fill: string | null, o: PaintOpt = {}): void {
  const { c } = k
  c.save()
  if (o.alpha !== undefined) c.globalAlpha *= clamp01(o.alpha)
  const off = (o.off ?? 0.008) * k.S
  if (fill && o.shade !== null && off > 0.3) {
    c.save()
    c.translate(off, off)
    c.fillStyle = o.shade ?? mix(fill, k.pal.ink, 0.55)
    c.fill(path)
    c.restore()
  }
  if (fill) {
    c.save()
    c.translate(-off * 0.18, -off * 0.12)
    c.fillStyle = fill
    c.fill(path)
    c.restore()
  }
  if (o.ink !== null) {
    c.lineJoin = 'round'
    c.lineCap = 'round'
    c.lineWidth = o.lw ?? k.lw
    c.strokeStyle = o.ink ?? k.pal.ink
    c.stroke(path)
  }
  c.restore()
}

export function stroke(k: Ink, path: Path2D, lw?: number, color?: string, alpha?: number): void {
  const { c } = k
  c.save()
  if (alpha !== undefined) c.globalAlpha *= clamp01(alpha)
  c.lineJoin = 'round'
  c.lineCap = 'round'
  c.lineWidth = lw ?? k.lw
  c.strokeStyle = color ?? k.pal.ink
  c.stroke(path)
  c.restore()
}

/** 手抖的直线 */
export function line(k: Ink, x0: number, y0: number, x1: number, y1: number, seed: number, lw?: number, color?: string, alpha?: number): void {
  const n = Math.max(2, Math.min(9, Math.round(Math.hypot(x1 - x0, y1 - y0) / (k.S * 0.06))))
  stroke(k, wob(k, segPts(x0, y0, x1, y1, n), false, seed, 0.8), lw, color, alpha)
}

/** 手画箭头（头是两笔） */
export function arrow(k: Ink, x0: number, y0: number, x1: number, y1: number, seed: number, o: { lw?: number; color?: string; head?: number; alpha?: number } = {}): void {
  line(k, x0, y0, x1, y1, seed, o.lw, o.color, o.alpha)
  const a = Math.atan2(y1 - y0, x1 - x0)
  const h = o.head ?? k.S * 0.028
  for (const s of [-1, 1]) line(k, x1, y1, x1 - Math.cos(a + s * 0.5) * h, y1 - Math.sin(a + s * 0.5) * h, seed + s * 7, o.lw, o.color, o.alpha)
}

// ── 网点 / 排线 / 纸纹 ───────────────────────────────────────────────

const patCache = new Map<string, CanvasPattern | null>()
function dotPattern(c: Ctx, color: string, step: number, r: number): CanvasPattern | null {
  const key = `${color}|${Math.round(step)}|${Math.round(r * 10)}`
  if (patCache.has(key)) return patCache.get(key) ?? null
  if (typeof document === 'undefined') return null
  const s = Math.max(4, Math.round(step))
  const cv = document.createElement('canvas')
  cv.width = s
  cv.height = s
  const g = cv.getContext('2d')
  if (!g) return null
  g.fillStyle = color
  for (const [x, y] of [[0, 0], [s, 0], [0, s], [s, s], [s / 2, s / 2]] as P[]) {
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fill()
  }
  const pat = c.createPattern(cv, 'repeat')
  if (patCache.size > 60) patCache.clear()
  patCache.set(key, pat)
  return pat
}

/** 网点（印刷感阴影）：在 path 里铺一层圆点 */
export function dots(k: Ink, path: Path2D, color: string, step = 0.016, r = 0.28, alpha = 1): void {
  const st = step * k.S
  const pat = dotPattern(k.c, color, st, st * r)
  if (!pat) return
  k.c.save()
  k.c.globalAlpha *= alpha
  k.c.fillStyle = pat
  k.c.fill(path)
  k.c.restore()
}

/** 斜排线（铅笔阴影） */
export function hatch(k: Ink, path: Path2D, b: Box, color: string, step = 0.018, angle = -0.8, alpha = 0.6, seed = 1): void {
  const { c } = k
  c.save()
  c.clip(path)
  c.globalAlpha *= alpha
  const st = step * k.S
  const diag = Math.hypot(b.w, b.h)
  const cx = b.x + b.w / 2
  const cy = b.y + b.h / 2
  const ca = Math.cos(angle)
  const sa = Math.sin(angle)
  for (let d = -diag / 2; d <= diag / 2; d += st) {
    const x0 = cx + -sa * d - ca * diag * 0.6
    const y0 = cy + ca * d - sa * diag * 0.6
    const x1 = cx + -sa * d + ca * diag * 0.6
    const y1 = cy + ca * d + sa * diag * 0.6
    stroke(k, wob(k, segPts(x0, y0, x1, y1, 3), false, seed + d, 0.6), Math.max(1, k.lw * 0.35), color)
  }
  c.restore()
}

let grainCv: HTMLCanvasElement | null = null
/** 纸纹：一张 256 的噪点平铺，正片叠底一层很淡的 */
export function grain(k: Ink, W: number, H: number, alpha: number): void {
  if (typeof document === 'undefined' || alpha <= 0.001) return
  if (!grainCv) {
    grainCv = document.createElement('canvas')
    grainCv.width = 256
    grainCv.height = 256
    const g = grainCv.getContext('2d')
    if (g) {
      const img = g.createImageData(256, 256)
      for (let i = 0; i < 256 * 256; i += 1) {
        const v = 150 + Math.floor(hash(i * 1.37) * 105)
        img.data[i * 4] = v
        img.data[i * 4 + 1] = v - 6
        img.data[i * 4 + 2] = v - 16
        img.data[i * 4 + 3] = 255
      }
      g.putImageData(img, 0, 0)
    }
  }
  const pat = k.c.createPattern(grainCv, 'repeat')
  if (!pat) return
  k.c.save()
  k.c.globalCompositeOperation = 'multiply'
  k.c.globalAlpha = alpha
  k.c.fillStyle = pat
  // 每个 boil 帧挪一下纸纹（胶片 / 手绘那种纸在颤的感觉）
  const ox = Math.floor(rnd(k.b, 1) * 256)
  const oy = Math.floor(rnd(k.b, 2) * 256)
  k.c.translate(-ox, -oy)
  k.c.fillRect(0, 0, W + ox, H + oy)
  k.c.restore()
}

// ── 小零件 ───────────────────────────────────────────────────────────

/** 一颗卡通球（原子 / 能量球）：底色 + 右下暗面 + 左上高光 + 墨线 */
export function ball(k: Ink, cx: number, cy: number, r: number, color: string, seed: number, label?: string, labelColor?: string): void {
  if (r < 1) return
  const { c } = k
  const path = wob(k, ellPts(cx, cy, r, r, Math.max(12, Math.min(28, Math.round(r / 3)))), true, seed, Math.min(1, r / (k.S * 0.03)))
  c.save()
  c.fillStyle = mix(color, k.pal.ink, 0.35)
  c.fill(path)
  c.clip(path)
  c.fillStyle = color
  c.beginPath()
  c.arc(cx - r * 0.16, cy - r * 0.16, r * 0.92, 0, Math.PI * 2)
  c.fill()
  c.fillStyle = 'rgba(255,255,255,0.75)'
  c.beginPath()
  c.ellipse(cx - r * 0.38, cy - r * 0.42, r * 0.26, r * 0.16, -0.7, 0, Math.PI * 2)
  c.fill()
  c.restore()
  stroke(k, path, Math.max(1.2, Math.min(k.lw, r * 0.16)))
  if (label && r > k.S * 0.016) {
    const lc = labelColor ?? '#ffffff'
    // 深色字不描墨边（粗墨边会把 H 这种字的缝填满，看着像个方块）
    text(k, label, cx, cy + r * 0.04, r * 0.9, { fill: lc, lw: lc === k.pal.ink ? 0 : r * 0.12, shade: null, font: 'luckiest', tilt: 0.02 })
  }
}

/** 四角星闪光 */
export function sparkle(k: Ink, cx: number, cy: number, r: number, color: string, rot = 0, seed = 3): void {
  if (r < 1) return
  const pts: P[] = []
  for (let i = 0; i < 8; i += 1) {
    const a = rot + (i / 8) * Math.PI * 2
    const rr = i % 2 ? r * 0.28 : r
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr])
  }
  paint(k, wob(k, pts, true, seed, 0.5), color, { shade: null, lw: Math.max(1, k.lw * 0.7) })
}

/** 一团烟 / 云（几个圆挤在一起） */
export function puff(k: Ink, cx: number, cy: number, r: number, color: string, seed: number, alpha = 1): void {
  if (r < 1) return
  const pts: P[] = []
  const n = 7
  for (let i = 0; i < n; i += 1) {
    const a0 = (i / n) * Math.PI * 2
    const a1 = ((i + 1) / n) * Math.PI * 2
    const rr = r * (0.78 + rnd(seed, i) * 0.3)
    for (let j = 0; j <= 3; j += 1) {
      const a = lerp(a0, a1, j / 3)
      const bump = Math.sin((j / 3) * Math.PI) * 0.22
      pts.push([cx + Math.cos(a) * rr * (1 + bump), cy + Math.sin(a) * rr * (0.82 + bump)])
    }
  }
  paint(k, wob(k, pts, true, seed, 0.6), color, { shade: null, alpha, lw: k.lw * 0.8 })
}

/** 从 y 这条边往下挂的颜料滴（u = 0..1 往下流） */
export function drips(k: Ink, x0: number, x1: number, y: number, color: string, seed: number, u: number, maxLen: number): void {
  const n = Math.max(2, Math.round((x1 - x0) / (k.S * 0.07)))
  for (let i = 0; i < n; i += 1) {
    if (rnd(seed, i) < 0.45) continue
    const x = lerp(x0, x1, (i + 0.3 + rnd(seed, i, 2) * 0.4) / n)
    const len = maxLen * (0.35 + rnd(seed, i, 3) * 0.65) * easeOut(u * (0.7 + rnd(seed, i, 4) * 0.6))
    if (len < 2) continue
    const w = k.S * (0.008 + rnd(seed, i, 5) * 0.008)
    const pts: P[] = [
      [x - w, y - 2],
      [x - w * 0.8, y + len * 0.6],
      [x - w * 1.1, y + len],
      [x, y + len + w * 1.1],
      [x + w * 1.1, y + len],
      [x + w * 0.8, y + len * 0.6],
      [x + w, y - 2]
    ]
    paint(k, smooth(pts, true), color, { shade: null, lw: k.lw * 0.7 })
  }
}

/** 放射的「速度线」（漫画的集中线） */
export function speedLines(k: Ink, cx: number, cy: number, r0: number, r1: number, n: number, seed: number, color: string, alpha: number): void {
  if (alpha <= 0.01) return
  const { c } = k
  c.save()
  c.globalAlpha *= alpha
  c.fillStyle = color
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2 + rnd(seed, i, k.b) * 0.12
    const w = (0.01 + rnd(seed, i) * 0.025) * 1.0
    const ra = r0 * (0.9 + rnd(seed, i, k.b, 2) * 0.35)
    c.beginPath()
    c.moveTo(cx + Math.cos(a - w) * r1, cy + Math.sin(a - w) * r1)
    c.lineTo(cx + Math.cos(a) * ra, cy + Math.sin(a) * ra)
    c.lineTo(cx + Math.cos(a + w) * r1, cy + Math.sin(a + w) * r1)
    c.closePath()
    c.fill()
  }
  c.restore()
}

// ── 手写字 ───────────────────────────────────────────────────────────

export type FontKey = 'marker' | 'kuaile' | 'luckiest' | 'heavy' | 'douyin'
export type CharFx = { dx?: number; dy?: number; s?: number; rot?: number; a?: number; fill?: string }
export type TextO = {
  fill: string
  /** **重点** 的填色 */
  hot?: string
  align?: CanvasTextAlign
  font?: FontKey
  /** 墨边宽（默认字号的 0.16） */
  lw?: number
  /** 错版阴影色（null = 不要） */
  shade?: string | null
  ink?: string
  /** 字间距（字号比例） */
  spacing?: number
  /** 化学式：字母后面的数字写成下标 */
  chem?: boolean
  /** 每个字自己的动画 */
  fx?: (i: number, n: number) => CharFx
  /** 每个字按 boil 轻轻转一点（手写感） */
  tilt?: number
  alpha?: number
}

type Gl = { ch: string; x: number; w: number; hot: boolean; sub: boolean; sup: boolean; size: number }
/** 上标字：多数手写 / 卡通字体没有这几个字形，退到别的字体又小又细 —— 换成普通数字缩小抬高画 */
const SUP: Record<string, string> = { '²': '2', '³': '3', '⁺': '+', '⁻': '-', '¹': '1', '⁰': '0' }

function setFont(c: Ctx, f: FontKey, px: number): void {
  c.font = effectFont(f, px)
}

/** 排字：拆成一个个字（**重点**、化学式下标），量好宽 */
function layout(c: Ctx, raw: string, size: number, o: TextO): { gs: Gl[]; w: number } {
  const f = o.font ?? 'marker'
  const gs: Gl[] = []
  let hot = false
  let x = 0
  const sp = (o.spacing ?? 0) * size
  const s = o.chem ? raw.replace(/->|=>|⟶/g, '→').replace(/<=>|⇌/g, '⇌') : raw
  const chars = Array.from(s)
  for (let i = 0; i < chars.length; i += 1) {
    const raw0 = chars[i] as string
    const sup = raw0 in SUP
    const ch = sup ? (SUP[raw0] as string) : raw0
    if (ch === '*' && chars[i + 1] === '*') {
      hot = !hot
      i += 1
      continue
    }
    const prev = gs[gs.length - 1]
    const sub = !sup && Boolean(o.chem && /[0-9]/.test(ch) && prev && (/[A-Za-z)\]]/.test(prev.ch) || prev.sub))
    const sz = sub || sup ? size * 0.62 : size
    setFont(c, f, sz)
    const w = c.measureText(ch).width
    gs.push({ ch, x, w, hot, sub, sup, size: sz })
    x += w + sp
  }
  return { gs, w: Math.max(0, x - sp) }
}

export function textWidth(k: Ink, raw: string, size: number, o: Pick<TextO, 'font' | 'spacing' | 'chem'> = {}): number {
  return layout(k.c, raw, size, { fill: '#000', ...o }).w
}

/** 字号：不超过 maxW 宽 */
export function fitSize(k: Ink, raw: string, size: number, maxW: number, o: Pick<TextO, 'font' | 'spacing' | 'chem'> = {}): number {
  const w = textWidth(k, raw, size, o)
  return w > maxW && w > 0 ? Math.max(4, (size * maxW) / w) : size
}

/**
 * 手写字：每个字先画错版阴影 → 再一圈粗墨边 → 最后填色（三遍分开画，墨边不会压到旁边字的填色）。
 * 返回总宽。y 是字的中线。
 */
export function text(k: Ink, raw: string, x: number, y: number, size: number, o: TextO): number {
  const { c } = k
  if (!raw || size < 2) return 0
  const { gs, w } = layout(c, raw, size, o)
  const align = o.align ?? 'center'
  const x0 = align === 'center' ? x - w / 2 : align === 'right' || align === 'end' ? x - w : x
  const f = o.font ?? 'marker'
  const lw = o.lw ?? size * 0.16
  const ink = o.ink ?? k.pal.ink
  const shade = o.shade === undefined ? ink : o.shade
  const off = size * 0.07
  const tilt = o.tilt ?? 0.05
  c.save()
  if (o.alpha !== undefined) c.globalAlpha *= clamp01(o.alpha)
  c.textBaseline = 'middle'
  c.textAlign = 'left'
  c.lineJoin = 'round'
  c.miterLimit = 2
  const n = gs.length
  const items = gs.map((g, i) => {
    const e = o.fx ? o.fx(i, n) : {}
    const rot = (e.rot ?? 0) + jit(k, 91 + i, 0) * tilt
    return { g, e, rot }
  })
  for (const pass of [0, 1, 2]) {
    if (pass === 0 && shade === null) continue
    if (pass === 1 && lw <= 0.01) continue
    for (const { g, e, rot } of items) {
      const a = e.a ?? 1
      const s = e.s ?? 1
      if (a <= 0.01 || s <= 0.01 || g.ch === ' ') continue
      c.save()
      c.globalAlpha *= clamp01(a)
      const gx = x0 + g.x + g.w / 2 + (e.dx ?? 0)
      const gy = y + (g.sub ? size * 0.28 : g.sup ? -size * 0.3 : 0) + (e.dy ?? 0)
      c.translate(gx, gy)
      c.rotate(rot)
      c.scale(s, s)
      setFont(c, f, g.size)
      const lx = -g.w / 2
      if (pass === 0) {
        c.fillStyle = shade as string
        c.strokeStyle = shade as string
        if (lw > 0.01) {
          c.lineWidth = lw * (g.sub || g.sup ? 0.7 : 1)
          c.strokeText(g.ch, lx + off, off)
        }
        c.fillText(g.ch, lx + off, off)
      } else if (pass === 1) {
        c.strokeStyle = ink
        c.lineWidth = lw * (g.sub || g.sup ? 0.7 : 1)
        c.strokeText(g.ch, lx, 0)
      } else {
        c.fillStyle = e.fill ?? (g.hot && o.hot ? o.hot : o.fill)
        c.fillText(g.ch, lx, 0)
      }
      c.restore()
    }
  }
  c.restore()
  return w
}

/** 按宽度把一句话断成几行（中文按字断，英文 / 数字不拆开） */
export function wrap(k: Ink, raw: string, size: number, maxW: number, maxLines: number, o: Pick<TextO, 'font' | 'spacing'> = {}): string[] {
  const parts = raw.split('/').map((s) => s.trim()).filter(Boolean)
  if (parts.length > 1) return parts.slice(0, maxLines)
  const tokens = raw.match(/\*\*|[A-Za-z0-9.%±+\-~°²³⁺⁻]+|\s+|./gu) ?? []
  const lines: string[] = []
  let cur = ''
  for (const tk of tokens) {
    const next = cur + tk
    // 标点不放到行首
    if (cur && !/^[，。：、；！？）」』,.:;!?)]/.test(tk) && textWidth(k, next.replace(/\*\*/g, ''), size, o) > maxW) {
      lines.push(cur.trim())
      cur = tk.trimStart()
    } else cur = next
  }
  if (cur.trim()) lines.push(cur.trim())
  // 粗体标记跨行：每行自己配平
  const fixed = lines.map((l) => l)
  let open = false
  for (let i = 0; i < fixed.length; i += 1) {
    let l = fixed[i] as string
    if (open) l = `**${l}`
    const cnt = (l.match(/\*\*/g) ?? []).length
    open = cnt % 2 === 1
    if (open) l = `${l}**`
    fixed[i] = l
  }
  if (fixed.length <= maxLines) return fixed
  const head = fixed.slice(0, maxLines - 1)
  head.push(fixed.slice(maxLines - 1).join(''))
  return head
}

/** 一段多行字（自动缩到放得下），按行居中。返回用的字号 */
export function textBlock(k: Ink, raw: string, b: Box, size: number, o: TextO & { maxLines?: number; lh?: number }): number {
  let sz = size
  let lines = wrap(k, raw, sz, b.w, o.maxLines ?? 3, o)
  for (let it = 0; it < 6; it += 1) {
    const widest = Math.max(...lines.map((l) => textWidth(k, l.replace(/\*\*/g, ''), sz, o)))
    const tall = lines.length * sz * (o.lh ?? 1.22)
    // 最后一行只剩一两个字（「站」单独一行）：缩一点重排
    const orphan = lines.length > 1 && Array.from((lines[lines.length - 1] as string).replace(/\*\*/g, '')).length <= 2
    if (widest <= b.w * 1.001 && tall <= b.h && (!orphan || it >= 3)) break
    if (orphan && widest <= b.w * 1.001 && tall <= b.h) {
      sz *= 0.9
      lines = wrap(k, raw, sz, b.w, o.maxLines ?? 3, o)
      continue
    }
    sz *= Math.min(0.92, Math.max(0.6, Math.min(b.w / Math.max(1, widest), b.h / Math.max(1, tall))))
    lines = wrap(k, raw, sz, b.w, o.maxLines ?? 3, o)
  }
  const lh = sz * (o.lh ?? 1.22)
  const cx = o.align === 'left' ? b.x : o.align === 'right' ? b.x + b.w : b.x + b.w / 2
  const y0 = b.y + b.h / 2 - ((lines.length - 1) * lh) / 2
  let base = 0
  lines.forEach((ln, i) => {
    const fx = o.fx
    text(k, ln, cx, y0 + i * lh, sz, { ...o, fx: fx ? (j, n) => fx(base + j, n) : undefined })
    base += Array.from(ln.replace(/\*\*/g, '')).length
  })
  return sz
}

/** 逐字蹦出来（i 个字隔 gap 秒，每个字 dur 秒弹到位） */
export function popChars(age: number, gap = 0.045, dur = 0.38, from = 0.4, lift = 12): (i: number) => CharFx {
  return (i) => {
    const u = clamp01((age - i * gap) / dur)
    if (u <= 0) return { a: 0 }
    return { s: lerp(from, 1, back(u, 2.4)), a: clamp01(u * 4), dy: (1 - easeOut(u)) * -lift, rot: (1 - easeOut(u)) * (i % 2 ? 0.4 : -0.4) }
  }
}
