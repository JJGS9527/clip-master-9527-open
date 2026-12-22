/**
 * 律动图文 风格2「便利签」的画法底子（fxNote*.ts 共用）：配色、手绘笔触、便利贴、胶带、图钉、回形针、手写字、素材铺进框。
 * 尺寸都按短边 S 算；手绘笔触的抖动用固定种子（同一个零件每帧抖得一样，画面不闪），描到一半用 k（0..1）。
 */
import { fontFamilyOf } from './fontKit'

export type Ctx = CanvasRenderingContext2D
export type Box = { x: number; y: number; w: number; h: number }
export type Pict = { img: CanvasImageSource; iw: number; ih: number }
type Pt = [number, number]

// ── 配色（墨色 / 红笔 / 蓝笔 / 绿笔 / 荧光笔 / 三种便利贴 / 胶带） ─────────

export type NotePal = {
  id: string
  name: string
  ink: string
  soft: string
  red: string
  blue: string
  green: string
  hl: string
  hl2: string
  note: string
  note2: string
  note3: string
  tape: string
  card: string
  dark: boolean
}
const pal = (id: string, name: string, c: Omit<NotePal, 'id' | 'name' | 'dark'>, dark = false): NotePal => ({ id, name, ...c, dark })
export const NOTE_PALS: NotePal[] = [
  pal('classic', '墨蓝便利贴', { ink: '#22324a', soft: '#5d6b7e', red: '#d9463e', blue: '#2f6fd0', green: '#2e9c63', hl: '#ffe14d', hl2: '#a6f0a0', note: '#ffe680', note2: '#ffb8c6', note3: '#aee4ff', tape: 'rgba(238,222,178,0.82)', card: '#fffdf6' }),
  pal('kraft', '牛皮手账', { ink: '#3a2a1d', soft: '#7a6250', red: '#c4402f', blue: '#2c5d8a', green: '#4e7d3a', hl: '#ffd24d', hl2: '#ffb38a', note: '#f7d774', note2: '#f4a582', note3: '#bfe3c7', tape: 'rgba(255,255,255,0.6)', card: '#fbf5e8' }),
  pal('school', '红蓝笔记', { ink: '#1d2b53', soft: '#56648a', red: '#e23b3b', blue: '#1f5fbf', green: '#159a5b', hl: '#fff35c', hl2: '#9be7ff', note: '#fff07a', note2: '#ffc2a8', note3: '#c4f1d0', tape: 'rgba(230,236,245,0.8)', card: '#ffffff' }),
  pal('pastel', '马卡龙', { ink: '#463f5c', soft: '#867f99', red: '#ff6f91', blue: '#6c8cff', green: '#3fbf98', hl: '#ffd6e8', hl2: '#d4f5c9', note: '#fff3b0', note2: '#ffd1dc', note3: '#c7ecff', tape: 'rgba(255,214,230,0.8)', card: '#fffdfb' }),
  pal('pencil', '铅笔素描', { ink: '#363636', soft: '#7a7a7a', red: '#b5413a', blue: '#4a6fa5', green: '#5a8a5a', hl: '#f3e9a0', hl2: '#dfe9d0', note: '#f4f1e6', note2: '#ebe4d6', note3: '#e2eaee', tape: 'rgba(250,250,245,0.75)', card: '#fbfaf6' }),
  pal('neon', '荧光重点', { ink: '#1b1b2f', soft: '#55557a', red: '#ff3d7f', blue: '#3a86ff', green: '#00c896', hl: '#fff200', hl2: '#7dff8a', note: '#fff35c', note2: '#ff9bd2', note3: '#7df9ff', tape: 'rgba(255,255,255,0.7)', card: '#ffffff' }),
  pal('forest', '森林绿', { ink: '#203a2c', soft: '#5d7a68', red: '#d1495b', blue: '#2a6f97', green: '#40916c', hl: '#d8f3a6', hl2: '#ffe29a', note: '#e9f5c9', note2: '#ffd6a5', note3: '#cdeac0', tape: 'rgba(235,245,220,0.78)', card: '#fbfdf6' }),
  pal('night', '夜读白墨', { ink: '#f3efe6', soft: '#b9b3a7', red: '#ff7a6b', blue: '#7fb2ff', green: '#7fe0a8', hl: '#ffe066', hl2: '#8ef0c9', note: '#ffe680', note2: '#ffb8c6', note3: '#aee4ff', tape: 'rgba(255,255,255,0.35)', card: '#2b3447' }, true)
]
export const notePalOf = (id: string): NotePal => NOTE_PALS.find((p) => p.id === id) ?? (NOTE_PALS[0] as NotePal)

/** 画一个零件要的环境：画布、整帧尺寸、短边、横屏、时间、配色 */
export type NE = { ctx: Ctx; W: number; H: number; S: number; land: boolean; t: number; pal: NotePal }

// ── 数学 / 缓动 ──────────────────────────────────────────────────────

export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v)
export const clamp01 = (v: number): number => clamp(v, 0, 1)
export const lerp = (a: number, b: number, k: number): number => a + (b - a) * k
export const prog = (t: number, a: number, d: number): number => clamp01((t - a) / Math.max(1e-3, d))
export const easeOut = (k: number): number => 1 - (1 - clamp01(k)) ** 3
export const easeInOut = (k: number): number => {
  const x = clamp01(k)
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2
}
export const easeBack = (k: number, s = 1.7): number => {
  const x = clamp01(k) - 1
  return 1 + (s + 1) * x * x * x + s * x * x
}
export const lerpBox = (a: Box, b: Box, k: number): Box => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), w: lerp(a.w, b.w, k), h: lerp(a.h, b.h, k) })
export const inset = (b: Box, d: number): Box => ({ x: b.x + d, y: b.y + d, w: Math.max(2, b.w - d * 2), h: Math.max(2, b.h - d * 2) })
export const center = (b: Box): Pt => [b.x + b.w / 2, b.y + b.h / 2]
/** 固定种子的 0..1 噪声 */
export const hashN = (i: number, s = 0): number => {
  const x = Math.sin(i * 127.1 + s * 311.7 + 0.31) * 43758.5453
  return x - Math.floor(x)
}
/** 入场 / 出场：age 从 0 起，life 是这一段多长；返回 [进场 0..1, 出场 0..1] */
export const inOut = (age: number, life: number, inSec = 0.45, outSec = 0.32): [number, number] => [prog(age, 0, inSec), prog(age, life - outSec, outSec)]
/** 第 i 个（共 n 个）在 [a, a + span] 里依次出来的局部进度 */
export const stagger = (age: number, i: number, n: number, a: number, span: number, each = 0.4): number => prog(age, a + (span * i) / Math.max(1, n), each)

export function rgba(hex: string, a: number): string {
  if (hex.startsWith('rgba') || hex.startsWith('rgb')) return hex
  const h = hex.replace('#', '')
  const n = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0')
  const r = parseInt(n.slice(0, 2), 16)
  const g = parseInt(n.slice(2, 4), 16)
  const b = parseInt(n.slice(4, 6), 16)
  return `rgba(${r},${g},${b},${clamp01(a).toFixed(3)})`
}
export function shade(hex: string, amt: number): string {
  const h = hex.replace('#', '').padEnd(6, '0')
  const f = (i: number): string => {
    const v = parseInt(h.slice(i, i + 2), 16)
    const o = amt < 0 ? v * (1 + amt) : v + (255 - v) * amt
    return Math.round(clamp(o, 0, 255)).toString(16).padStart(2, '0')
  }
  return `#${f(0)}${f(2)}${f(4)}`
}

// ── 画布 ─────────────────────────────────────────────────────────────

export function mkCanvas(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  return c
}

/** 围绕中心旋转 / 缩放再画（rot 弧度） */
export function around(c: Ctx, cx: number, cy: number, rot: number, scale: number, fn: () => void): void {
  c.save()
  c.translate(cx, cy)
  if (rot) c.rotate(rot)
  if (scale !== 1) c.scale(scale, scale)
  c.translate(-cx, -cy)
  fn()
  c.restore()
}

export function shadowOn(c: Ctx, blur: number, oy: number, a = 0.22, color = '0,0,0'): void {
  c.shadowColor = `rgba(${color},${a})`
  c.shadowBlur = blur
  c.shadowOffsetX = 0
  c.shadowOffsetY = oy
}
export function shadowOff(c: Ctx): void {
  c.shadowColor = 'transparent'
  c.shadowBlur = 0
  c.shadowOffsetX = 0
  c.shadowOffsetY = 0
}

export function rrPath(c: Ctx, b: Box, r: number): void {
  const rr = clamp(r, 0, Math.min(b.w, b.h) / 2)
  c.beginPath()
  c.moveTo(b.x + rr, b.y)
  c.arcTo(b.x + b.w, b.y, b.x + b.w, b.y + b.h, rr)
  c.arcTo(b.x + b.w, b.y + b.h, b.x, b.y + b.h, rr)
  c.arcTo(b.x, b.y + b.h, b.x, b.y, rr)
  c.arcTo(b.x, b.y, b.x + b.w, b.y, rr)
  c.closePath()
}
export function fillRR(c: Ctx, b: Box, r: number, fill: string | CanvasGradient | CanvasPattern): void {
  rrPath(c, b, r)
  c.fillStyle = fill
  c.fill()
}

// ── 手绘笔触 ─────────────────────────────────────────────────────────

/** 一条带抖动的线：n 段，每个点往法线方向偏一点（固定种子） */
function wobble(x0: number, y0: number, x1: number, y1: number, amp: number, seed: number, n = 8): Pt[] {
  const dx = x1 - x0
  const dy = y1 - y0
  const len = Math.hypot(dx, dy) || 1
  const nx = -dy / len
  const ny = dx / len
  const pts: Pt[] = []
  for (let i = 0; i <= n; i += 1) {
    const k = i / n
    const off = i === 0 || i === n ? 0 : (hashN(i, seed) - 0.5) * 2 * amp * Math.sin(Math.PI * k)
    pts.push([x0 + dx * k + nx * off, y0 + dy * k + ny * off])
  }
  return pts
}

/** 折线画到 k（0..1），点之间用二次曲线连得圆滑；返回画到的末端 */
export function strokePts(c: Ctx, pts: Pt[], k: number, color: string, lw: number, alpha = 1): Pt {
  if (pts.length < 2 || k <= 0) return pts[0] ?? [0, 0]
  const lens: number[] = [0]
  for (let i = 1; i < pts.length; i += 1) {
    const a = pts[i - 1] as Pt
    const b = pts[i] as Pt
    lens.push((lens[i - 1] as number) + Math.hypot(b[0] - a[0], b[1] - a[1]))
  }
  const total = lens[lens.length - 1] as number
  const stop = total * clamp01(k)
  const out: Pt[] = [pts[0] as Pt]
  for (let i = 1; i < pts.length; i += 1) {
    const l0 = lens[i - 1] as number
    const l1 = lens[i] as number
    const a = pts[i - 1] as Pt
    const b = pts[i] as Pt
    if (l1 <= stop) out.push(b)
    else {
      const f = (stop - l0) / Math.max(1e-6, l1 - l0)
      out.push([lerp(a[0], b[0], f), lerp(a[1], b[1], f)])
      break
    }
  }
  c.save()
  c.globalAlpha *= alpha
  c.strokeStyle = color
  c.lineWidth = lw
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.beginPath()
  const p0 = out[0] as Pt
  c.moveTo(p0[0], p0[1])
  for (let i = 1; i < out.length - 1; i += 1) {
    const p = out[i] as Pt
    const q = out[i + 1] as Pt
    c.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2)
  }
  const last = out[out.length - 1] as Pt
  c.lineTo(last[0], last[1])
  c.stroke()
  c.restore()
  return last
}

/** 手绘直线（马克笔：一道实的 + 一道淡的错开一点） */
export function rLine(c: Ctx, x0: number, y0: number, x1: number, y1: number, color: string, lw: number, seed = 1, k = 1): Pt {
  const amp = lw * 0.9 + Math.hypot(x1 - x0, y1 - y0) * 0.006
  const end = strokePts(c, wobble(x0, y0, x1, y1, amp, seed), k, color, lw)
  strokePts(c, wobble(x0 + lw * 0.3, y0 + lw * 0.25, x1 - lw * 0.2, y1 + lw * 0.3, amp, seed + 7), k, color, lw * 0.5, 0.45)
  return end
}

/** 手绘方框：四条边依次画（角上略出头），k 走完一圈 */
export function rRect(c: Ctx, b: Box, color: string, lw: number, seed = 1, k = 1): void {
  const o = lw * 1.2
  const sides: Array<[number, number, number, number]> = [
    [b.x - o, b.y, b.x + b.w + o * 0.5, b.y + lw * 0.3],
    [b.x + b.w, b.y - o * 0.6, b.x + b.w - lw * 0.3, b.y + b.h + o],
    [b.x + b.w + o * 0.4, b.y + b.h, b.x - o * 0.6, b.y + b.h - lw * 0.2],
    [b.x, b.y + b.h + o * 0.5, b.x + lw * 0.2, b.y - o * 0.4]
  ]
  sides.forEach(([x0, y0, x1, y1], i) => {
    const kk = clamp01(k * 4 - i)
    if (kk > 0) rLine(c, x0, y0, x1, y1, color, lw, seed + i * 3, kk)
  })
}

/** 手绘圈（转 turns 圈，首尾错开，像笔一挥圈出来的） */
export function rEllipse(c: Ctx, cx: number, cy: number, rx: number, ry: number, color: string, lw: number, seed = 1, k = 1, turns = 1.12): void {
  const n = 56
  const a0 = -Math.PI * 0.62 + (hashN(seed, 3) - 0.5) * 0.6
  const pts: Pt[] = []
  for (let i = 0; i <= n; i += 1) {
    const f = i / n
    const a = a0 + f * Math.PI * 2 * turns
    const wob = 1 + (hashN(i, seed) - 0.5) * 0.05 + f * 0.04
    pts.push([cx + Math.cos(a) * rx * wob, cy + Math.sin(a) * ry * wob])
  }
  strokePts(c, pts, k, color, lw)
}

/** 手绘箭头：弯一点的线 + 两笔箭头 */
export function rArrow(c: Ctx, x0: number, y0: number, x1: number, y1: number, color: string, lw: number, seed = 1, k = 1, bend = 0.18): void {
  const mx = (x0 + x1) / 2 - (y1 - y0) * bend
  const my = (y0 + y1) / 2 + (x1 - x0) * bend
  const pts: Pt[] = []
  for (let i = 0; i <= 20; i += 1) {
    const f = i / 20
    const x = (1 - f) * (1 - f) * x0 + 2 * (1 - f) * f * mx + f * f * x1
    const y = (1 - f) * (1 - f) * y0 + 2 * (1 - f) * f * my + f * f * y1
    pts.push([x + (hashN(i, seed) - 0.5) * lw * 0.6, y + (hashN(i, seed + 1) - 0.5) * lw * 0.6])
  }
  const end = strokePts(c, pts, clamp01(k / 0.8), color, lw)
  const hk = clamp01((k - 0.8) / 0.2)
  if (hk <= 0) return
  const prev = pts[pts.length - 3] as Pt
  const ang = Math.atan2(end[1] - prev[1], end[0] - prev[0])
  const hs = lw * 4.2
  for (const s of [-1, 1]) {
    const a = ang + Math.PI - s * 0.48
    rLine(c, end[0], end[1], end[0] + Math.cos(a) * hs, end[1] + Math.sin(a) * hs, color, lw, seed + 9 + s, hk)
  }
}

/** 手绘下划线（wave > 0 画成波浪线） */
export function rUnder(c: Ctx, x0: number, x1: number, y: number, color: string, lw: number, seed = 1, k = 1, wave = 0): void {
  if (!wave) {
    rLine(c, x0, y, x1, y + lw * 0.4, color, lw, seed, k)
    return
  }
  const pts: Pt[] = []
  const n = Math.max(8, Math.round((x1 - x0) / (wave * 1.2)))
  for (let i = 0; i <= n; i += 1) pts.push([lerp(x0, x1, i / n), y + Math.sin(i * 1.7) * wave * 0.5])
  strokePts(c, pts, k, color, lw)
}

/** 荧光笔：一道半透明的宽色带，两头斜着收，k 从左往右刷 */
export function hlBand(c: Ctx, x: number, y: number, w: number, h: number, color: string, k = 1, seed = 1): void {
  if (k <= 0 || w < 2) return
  const ww = w * clamp01(k)
  c.save()
  c.globalAlpha *= 0.78
  c.globalCompositeOperation = 'multiply'
  c.fillStyle = color
  const j = (i: number): number => (hashN(i, seed) - 0.5) * h * 0.12
  c.beginPath()
  c.moveTo(x + h * 0.12, y + j(1))
  c.lineTo(x + ww, y + j(2))
  c.lineTo(x + ww - h * 0.1, y + h + j(3))
  c.lineTo(x, y + h + j(4))
  c.closePath()
  c.fill()
  c.restore()
}

/** 斜线排线填充（涂满一块，像马克笔来回扫） */
export function hatch(c: Ctx, b: Box, color: string, lw: number, seed = 1, k = 1, gap = lw * 2.4): void {
  c.save()
  c.beginPath()
  c.rect(b.x, b.y, b.w, b.h)
  c.clip()
  const n = Math.ceil((b.w + b.h) / gap)
  const shown = Math.floor(n * clamp01(k))
  for (let i = 0; i < shown; i += 1) {
    const d = i * gap
    rLine(c, b.x + d - b.h, b.y + b.h, b.x + d, b.y, color, lw, seed + i, 1)
  }
  c.restore()
}

// ── 纸上的小物件 ─────────────────────────────────────────────────────

/** 便利贴：上沿一条胶的深色带、右下角微微翘起（角上的投影深一点） */
export function sticky(c: Ctx, b: Box, color: string, curl = 1): void {
  c.save()
  shadowOn(c, b.w * 0.06, b.w * 0.025, 0.2)
  c.fillStyle = color
  c.beginPath()
  const cx = b.w * 0.07 * curl
  c.moveTo(b.x, b.y)
  c.lineTo(b.x + b.w, b.y)
  c.lineTo(b.x + b.w, b.y + b.h - cx)
  c.quadraticCurveTo(b.x + b.w - cx * 0.3, b.y + b.h - cx * 0.2, b.x + b.w - cx, b.y + b.h)
  c.lineTo(b.x, b.y + b.h)
  c.closePath()
  c.fill()
  shadowOff(c)
  const g = c.createLinearGradient(0, b.y, 0, b.y + b.h * 0.16)
  g.addColorStop(0, 'rgba(0,0,0,0.07)')
  g.addColorStop(1, 'rgba(0,0,0,0)')
  c.fillStyle = g
  c.fillRect(b.x, b.y, b.w, b.h * 0.16)
  if (cx > 1) {
    const g2 = c.createLinearGradient(b.x + b.w - cx, b.y + b.h - cx, b.x + b.w, b.y + b.h)
    g2.addColorStop(0, 'rgba(255,255,255,0.28)')
    g2.addColorStop(1, 'rgba(0,0,0,0.12)')
    c.fillStyle = g2
    c.beginPath()
    c.moveTo(b.x + b.w, b.y + b.h - cx)
    c.quadraticCurveTo(b.x + b.w - cx * 0.3, b.y + b.h - cx * 0.2, b.x + b.w - cx, b.y + b.h)
    c.lineTo(b.x + b.w - cx * 0.95, b.y + b.h - cx * 0.95)
    c.closePath()
    c.fill()
  }
  c.restore()
}

/** 美纹胶带：半透明、两头锯齿 */
export function tape(c: Ctx, cx: number, cy: number, w: number, h: number, rot: number, color: string): void {
  around(c, cx, cy, rot, 1, () => {
    const x0 = cx - w / 2
    const y0 = cy - h / 2
    c.fillStyle = color
    c.beginPath()
    const teeth = 5
    c.moveTo(x0, y0)
    c.lineTo(x0 + w, y0)
    for (let i = 1; i <= teeth; i += 1) c.lineTo(x0 + w + (i % 2 ? -h * 0.06 : 0), y0 + (h * i) / teeth)
    c.lineTo(x0, y0 + h)
    for (let i = teeth - 1; i >= 0; i -= 1) c.lineTo(x0 + (i % 2 ? h * 0.06 : 0), y0 + (h * i) / teeth)
    c.closePath()
    c.fill()
    c.fillStyle = 'rgba(255,255,255,0.18)'
    c.fillRect(x0, y0 + h * 0.12, w, h * 0.1)
  })
}

/** 图钉 */
export function pin(c: Ctx, x: number, y: number, r: number, color: string): void {
  c.save()
  shadowOn(c, r * 0.8, r * 0.5, 0.3)
  const g = c.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r)
  g.addColorStop(0, shade(color, 0.45))
  g.addColorStop(1, shade(color, -0.25))
  c.fillStyle = g
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.fill()
  c.restore()
}

/** 回形针（竖着夹在 x, y，s = 高度） */
export function paperclip(c: Ctx, x: number, y: number, s: number, rot: number, color = '#9aa4b1'): void {
  around(c, x, y, rot, 1, () => {
    const w = s * 0.32
    c.strokeStyle = color
    c.lineWidth = Math.max(1.5, s * 0.06)
    c.lineCap = 'round'
    c.beginPath()
    c.moveTo(x + w * 0.25, y + s * 0.15)
    c.lineTo(x + w * 0.25, y - s * 0.32)
    c.arc(x, y - s * 0.32, w * 0.25, 0, Math.PI, true)
    c.lineTo(x - w * 0.25, y + s * 0.4)
    c.arc(x + w * 0.05, y + s * 0.4, w * 0.3, Math.PI, 0, true)
    c.lineTo(x + w * 0.35, y - s * 0.44)
    c.arc(x, y - s * 0.44, w * 0.35, 0, Math.PI, true)
    c.lineTo(x - w * 0.35, y - s * 0.05)
    c.stroke()
  })
}

/** 撕纸边的框（路径；amp 撕口深浅） */
export function tornPath(c: Ctx, b: Box, seed: number, amp: number, sides = 'tlbr'): void {
  const n = 22
  const edge = (x0: number, y0: number, x1: number, y1: number, torn: boolean, s: number): void => {
    for (let i = 1; i <= n; i += 1) {
      const f = i / n
      const nx = -(y1 - y0)
      const ny = x1 - x0
      const l = Math.hypot(nx, ny) || 1
      const off = torn && i < n ? (hashN(i, s) - 0.5) * 2 * amp : 0
      c.lineTo(lerp(x0, x1, f) + (nx / l) * off, lerp(y0, y1, f) + (ny / l) * off)
    }
  }
  c.beginPath()
  c.moveTo(b.x, b.y)
  edge(b.x, b.y, b.x + b.w, b.y, sides.includes('t'), seed)
  edge(b.x + b.w, b.y, b.x + b.w, b.y + b.h, sides.includes('r'), seed + 1)
  edge(b.x + b.w, b.y + b.h, b.x, b.y + b.h, sides.includes('b'), seed + 2)
  edge(b.x, b.y + b.h, b.x, b.y, sides.includes('l'), seed + 3)
  c.closePath()
}

/** 一张纸片（白卡 / 撕边 / 横线卡），带投影 */
export function card(c: Ctx, b: Box, color: string, o: { torn?: number; seed?: number; lines?: string; r?: number; shadow?: number } = {}): void {
  c.save()
  shadowOn(c, Math.min(b.w, b.h) * 0.05, Math.min(b.w, b.h) * 0.02, o.shadow ?? 0.18)
  c.fillStyle = color
  if (o.torn) tornPath(c, b, o.seed ?? 1, o.torn)
  else rrPath(c, b, o.r ?? Math.min(b.w, b.h) * 0.02)
  c.fill()
  shadowOff(c)
  if (o.lines) {
    c.clip()
    c.strokeStyle = o.lines
    c.lineWidth = Math.max(1, Math.min(b.w, b.h) * 0.006)
    const gap = Math.max(8, b.h / 7)
    for (let y = b.y + gap * 1.3; y < b.y + b.h - 2; y += gap) {
      c.beginPath()
      c.moveTo(b.x, y)
      c.lineTo(b.x + b.w, y)
      c.stroke()
    }
  }
  c.restore()
}

// ── 字 ───────────────────────────────────────────────────────────────

/** sans / sansb：MG 演示、录屏框里的界面字（黑体常规 / 粗），手写感的零件用 marker */
export type NFont = 'marker' | 'kuaile' | 'bold' | 'brush' | 'mono' | 'sans' | 'sansb'
let FONTS: Record<NFont, string> | null = null
export function nFont(kind: NFont): string {
  if (!FONTS)
    FONTS = {
      marker: fontFamilyOf('marker'),
      kuaile: fontFamilyOf('kuaile'),
      bold: fontFamilyOf('douyin'),
      brush: fontFamilyOf('longcang'),
      mono: fontFamilyOf('mono'),
      sans: fontFamilyOf('sans'),
      sansb: fontFamilyOf('sans')
    }
  return FONTS[kind]
}
const WEIGHT: Record<NFont, number> = { marker: 400, kuaile: 400, bold: 700, brush: 400, mono: 600, sans: 500, sansb: 700 }
export function setFont(c: Ctx, size: number, font: NFont = 'marker'): void {
  c.font = `${WEIGHT[font]} ${Math.max(6, Math.round(size))}px ${nFont(font)}`
}

/** 不能放在行首的标点（跟着上一行走） */
const NO_START = /^[，。、！？；：”’）)》」,.!?;:…·]$/
/** 能断行的地方：最后一个标点或空格之后的位置（没有返回 -1） */
function breakAt(line: string): number {
  for (let i = line.length - 1; i > 0; i -= 1) if (/[，。、！？；：,.!?;:\s]/.test(line[i - 1] as string)) return i
  return -1
}
/** 没有标点时退一步：虚词 / 词尾字（的、了、是、如何、什么…）后面也能断，别把「使用」这种词拆开 */
const SOFT_AFTER = /[的了是和与及或把被让给何么们]/
function softBreakAt(line: string): number {
  for (let i = line.length - 1; i > 0; i -= 1) if (SOFT_AFTER.test(line[i - 1] as string) && !NO_START.test(line[i] as string)) return i
  return -1
}
/** 按宽度折行（中文逐字、英文按词），不截断 */
function wrapRaw(c: Ctx, text: string, maxW: number): string[] {
  const out: string[] = []
  for (const para of text.split(/\n|\//)) {
    let line = ''
    const tokens = para.match(/[A-Za-z0-9%.+\-]+|\s+|./g) ?? []
    for (const tk of tokens) {
      const next = line + tk
      if (c.measureText(next).width > maxW && line.trim() && !NO_START.test(tk)) {
        // 这一行后半截有标点 / 空格就在那儿断（「机器做重/复」这种把词拆开的断法尽量不要）
        const hard = breakAt(line)
        const cut = hard >= line.length * 0.55 && hard < line.length ? hard : softBreakAt(line)
        if (cut >= line.length * 0.55 && cut < line.length) {
          out.push(line.slice(0, cut).trim())
          line = line.slice(cut).trimStart() + tk
        } else {
          out.push(line.trim())
          line = tk.trimStart()
        }
      } else line = next
    }
    if (line.trim()) out.push(line.trim())
  }
  // 行首落了标点（空格处断开时会这样）：挪回上一行末尾
  for (let i = 1; i < out.length; i += 1) {
    let cur = out[i] as string
    while (cur && NO_START.test(cur[0] as string)) {
      out[i - 1] = `${out[i - 1]}${cur[0]}`
      cur = cur.slice(1).trimStart()
    }
    out[i] = cur
  }
  return out.filter(Boolean)
}

/** 折成几行时把每行压到差不多长（不让最后一行只剩一两个字） */
function wrapBalanced(c: Ctx, text: string, maxW: number): string[] {
  const base = wrapRaw(c, text, maxW)
  if (base.length < 2) return base
  let lo = maxW * 0.3
  let hi = maxW
  for (let i = 0; i < 10; i += 1) {
    const mid = (lo + hi) / 2
    if (wrapRaw(c, text, mid).length <= base.length) hi = mid
    else lo = mid
  }
  return wrapRaw(c, text, hi)
}

/** 按宽度折行（中文逐字、英文按词；多行时各行等长），超过 maxLines 截断加… */
export function wrapLines(c: Ctx, text: string, maxW: number, maxLines = 3): string[] {
  const out = wrapBalanced(c, text, maxW)
  if (out.length > maxLines) {
    const keep = wrapRaw(c, text, maxW).slice(0, maxLines)
    keep[maxLines - 1] = `${(keep[maxLines - 1] ?? '').slice(0, -1)}…`
    return keep
  }
  return out
}

/** 在宽 maxW、高 maxH 里放下这段字的最大字号（不超过 cap；放不下就缩字，实在缩不下才截断） */
export function fitFont(c: Ctx, text: string, maxW: number, maxH: number, cap: number, font: NFont = 'marker', maxLines = 2, lh = 1.22): { size: number; lines: string[] } {
  let size = cap
  for (let i = 0; i < 24; i += 1) {
    setFont(c, size, font)
    const raw = wrapRaw(c, text, maxW)
    if (raw.length <= maxLines && raw.length * size * lh <= maxH) {
      const lines = wrapBalanced(c, text, maxW)
      const wide = Math.max(...lines.map((l) => c.measureText(l).width), 0)
      if (wide <= maxW * 1.001) return { size, lines }
    }
    size *= 0.92
  }
  setFont(c, size, font)
  return { size, lines: wrapLines(c, text, maxW, maxLines) }
}

export type HandO = { size: number; color: string; font?: NFont; align?: CanvasTextAlign; k?: number; lh?: number; maxW?: number; maxLines?: number; shadow?: boolean }

/**
 * 手写字：一行一行写出来（k 0..1；每行从左往右露出来，笔尖那一截淡一点），中心对齐时 x 是中心。
 * 返回最宽那行的宽度。** 包起来的字用红笔色（强调）。
 */
export function hand(c: Ctx, text: string, x: number, y: number, o: HandO): number {
  const font = o.font ?? 'marker'
  setFont(c, o.size, font)
  const lines = o.maxW ? wrapLines(c, text.replace(/\*\*/g, ''), o.maxW, o.maxLines ?? 3) : text.replace(/\*\*/g, '').split('\n')
  const lh = o.size * (o.lh ?? 1.24)
  const k = clamp01(o.k ?? 1)
  const widths = lines.map((l) => c.measureText(l).width)
  const total = widths.reduce((a, b) => a + b, 0) || 1
  let used = 0
  c.save()
  c.textBaseline = 'middle'
  c.textAlign = 'left'
  if (o.shadow) shadowOn(c, o.size * 0.25, o.size * 0.06, 0.55)
  const y0 = y - ((lines.length - 1) * lh) / 2
  lines.forEach((line, i) => {
    const w = widths[i] ?? 0
    const share = clamp01((k * total - used) / Math.max(1, w))
    used += w
    if (share <= 0) return
    const left = o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x
    const ly = y0 + i * lh
    c.save()
    c.beginPath()
    c.rect(left - o.size * 0.2, ly - lh, w * share + o.size * 0.2, lh * 2)
    c.clip()
    c.fillStyle = o.color
    c.fillText(line, left, ly)
    c.restore()
  })
  c.restore()
  return Math.max(0, ...widths)
}

/** 数字往上数（「3小时」「95%」「10万+」：数到 k 那一刻；前后缀原样） */
export function countUp(raw: string, k: number): string {
  const m = /^(\D*?)(\d+(?:\.\d+)?)(.*)$/.exec(raw)
  if (!m) return raw
  const v = parseFloat(m[2] as string)
  const dec = ((m[2] as string).split('.')[1] ?? '').length
  return `${m[1]}${(v * easeOut(k)).toFixed(dec)}${m[3]}`
}
export const numOf = (raw: string): number => {
  const m = /(\d+(?:\.\d+)?)/.exec(raw)
  return m ? parseFloat(m[1] as string) : 0
}

// ── 素材铺进框 ───────────────────────────────────────────────────────

/** 素材按铺满画进框（zoom > 1 往里推），没有素材时画一张示意的灰格 */
export function pictInto(c: Ctx, p: Pict | null, b: Box, zoom = 1, r = 0): void {
  c.save()
  rrPath(c, b, r)
  c.clip()
  if (!p) {
    c.fillStyle = '#d9d4c8'
    c.fillRect(b.x, b.y, b.w, b.h)
    c.strokeStyle = 'rgba(0,0,0,0.12)'
    c.lineWidth = Math.max(1, b.w * 0.01)
    c.beginPath()
    c.moveTo(b.x, b.y)
    c.lineTo(b.x + b.w, b.y + b.h)
    c.moveTo(b.x + b.w, b.y)
    c.lineTo(b.x, b.y + b.h)
    c.stroke()
  } else {
    const s = Math.max(b.w / p.iw, b.h / p.ih) * zoom
    const w = p.iw * s
    const h = p.ih * s
    c.drawImage(p.img, b.x + (b.w - w) / 2, b.y + (b.h - h) / 2, w, h)
  }
  c.restore()
}

/** 框按素材比例在 area 里放到最大（ar = 宽 / 高，没有素材按 4:3） */
export function fitIn(area: Box, ar: number, fill = 1): Box {
  const a = ar > 0 ? ar : 4 / 3
  let w = area.w * fill
  let h = w / a
  if (h > area.h * fill) {
    h = area.h * fill
    w = h * a
  }
  return { x: area.x + (area.w - w) / 2, y: area.y + (area.h - h) / 2, w, h }
}
export const arOf = (p: Pict | null): number => (p ? p.iw / Math.max(1, p.ih) : 4 / 3)
