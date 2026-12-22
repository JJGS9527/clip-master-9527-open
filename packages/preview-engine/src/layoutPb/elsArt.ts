/**
 * 排版元件 · 图标与涂鸦：线稿图标（胶囊列表 / 日程 / 互动栏里的小图标）、实心社交图标、手绘涂鸦
 * （笑脸 / 太阳 / 皇冠 / 纸飞机 / 灯泡 / 闪电 / 月亮 / 花枝 / 卷线箭头……）。
 *
 * 尺寸都按 g.u 写（r / s 是「几个单位」，不是像素），约定见 els.ts。
 */
import { TAU, clamp, heart, rrSub, star } from '../stickerPack/kit'

export type C = CanvasRenderingContext2D
export type Pt = [number, number]
/** 元件绘制环境：u = 1 个尺寸单位的像素；t = 秒（循环用）；still = 静帧（缩略图 / 静态贴纸） */
export type G = { c: C; u: number; t: number; still: boolean }

/** k 在 [a, b] 段里走到哪了（0..1） */
export function sub(k: number, a: number, b: number): number {
  return clamp((k - a) / Math.max(1e-4, b - a), 0, 1)
}
/** n 行逐行错开出现时第 i 行的进度：第一行走 [a, b]，后面每行晚 gap；行多时把 gap 压小，保证最后一行 k=1 时写完 */
export function rowK(k: number, i: number, n: number, a: number, b: number, gap: number): number {
  const d = n > 1 ? Math.min(gap, Math.max(0, 1 - b) / (n - 1)) : 0
  return sub(k, a + i * d, b + i * d)
}
export const eo = (x: number): number => 1 - Math.pow(1 - clamp(x, 0, 1), 3)
/** 回弹过冲 */
export function eb(x: number): number {
  const v = clamp(x, 0, 1)
  const s = 1.70158
  return 1 + (s + 1) * Math.pow(v - 1, 3) + s * Math.pow(v - 1, 2)
}
/** 可复现伪随机 0..1 */
export function hash(i: number, k = 0): number {
  const s = Math.sin(i * 127.1 + k * 311.7 + 17.3) * 43758.5453
  return s - Math.floor(s)
}
/** 循环相位 0..1（静帧恒 0.25） */
export function phase(g: G, period: number, off = 0): number {
  if (g.still) return 0.25
  const v = (g.t / period + off) % 1
  return v < 0 ? v + 1 : v
}
export function wave(g: G, period: number, off = 0): number {
  return Math.sin(phase(g, period, off) * TAU)
}

export function strokeIt(c: C, col: string, lw: number): void {
  c.lineJoin = 'round'
  c.lineCap = 'round'
  c.strokeStyle = col
  c.lineWidth = Math.max(0.6, lw)
  c.stroke()
}
export function fillIt(c: C, col: string | CanvasGradient): void {
  c.fillStyle = col
  c.fill()
}
export function noShadow(c: C): void {
  c.shadowColor = 'rgba(0,0,0,0)'
  c.shadowBlur = 0
  c.shadowOffsetX = 0
  c.shadowOffsetY = 0
}
export function softShadow(g: G, a = 0.22, blur = 1.6, oy = 0.5): void {
  g.c.shadowColor = `rgba(0,0,0,${a})`
  g.c.shadowBlur = blur * g.u
  g.c.shadowOffsetY = oy * g.u
}

/** 沿折线只画前 k（按长度）；返回笔尖位置 */
export function trimPath(c: C, pts: Pt[], k: number): Pt | null {
  if (pts.length < 2 || k <= 0) return null
  let total = 0
  for (let i = 1; i < pts.length; i += 1) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
  const want = total * clamp(k, 0, 1)
  c.beginPath()
  c.moveTo(pts[0][0], pts[0][1])
  let acc = 0
  for (let i = 1; i < pts.length; i += 1) {
    const [ax, ay] = pts[i - 1]
    const [bx, by] = pts[i]
    const l = Math.hypot(bx - ax, by - ay)
    if (acc + l >= want) {
      const u = (want - acc) / Math.max(1e-6, l)
      const tip: Pt = [ax + (bx - ax) * u, ay + (by - ay) * u]
      c.lineTo(tip[0], tip[1])
      return tip
    }
    c.lineTo(bx, by)
    acc += l
  }
  return pts[pts.length - 1]
}

export function quadPts(x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, n = 24): Pt[] {
  const out: Pt[] = []
  for (let i = 0; i <= n; i += 1) {
    const t = i / n
    out.push([(1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * cx + t * t * x1, (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * cy + t * t * y1])
  }
  return out
}

// ═══════════════════════════════════════════════════════════════════
// 线稿图标
// ═══════════════════════════════════════════════════════════════════

export type Ico =
  | 'pin' | 'clock' | 'alarm' | 'sun' | 'moon' | 'heart' | 'star' | 'camera' | 'food' | 'cup' | 'plane' | 'home'
  | 'user' | 'chat' | 'share' | 'music' | 'leaf' | 'smile' | 'brush' | 'eye' | 'lip' | 'drop' | 'search' | 'plus'
  | 'image' | 'flag' | 'bulb' | 'book' | 'run' | 'bag' | 'shield' | 'truck' | 'battery' | 'mic' | 'headphone'
  | 'bell' | 'send' | 'gift' | 'target' | 'bolt' | 'car' | 'mountain' | 'walk' | 'check' | 'play' | 'list'
  | 'phone' | 'laptop' | 'crown' | 'calendar' | 'wallet' | 'fire' | 'thumb' | 'bookmark' | 'gear' | 'dumbbell'
  | 'water' | 'cross' | 'pen' | 'flower' | 'bowl' | 'shirt' | 'shoe' | 'glasses' | 'watch' | 'map' | 'video'
  | 'cart' | 'chart' | 'qa' | 'pants' | 'coat' | 'dress' | 'hat' | 'chip'
  | 'temple' | 'cutlery' | 'waves' | 'pine' | 'yoga' | 'peaks'

/** 图标路径（不描边），r 是像素半径 */
function icoPath(c: C, kind: Ico, r: number): void {
  c.beginPath()
  switch (kind) {
    case 'pin':
      c.moveTo(0, r)
      c.bezierCurveTo(-r * 1.1, -r * 0.1, -r * 0.7, -r, 0, -r)
      c.bezierCurveTo(r * 0.7, -r, r * 1.1, -r * 0.1, 0, r)
      c.moveTo(r * 0.3, -r * 0.3)
      c.arc(0, -r * 0.3, r * 0.3, 0, TAU)
      break
    case 'clock':
      c.arc(0, 0, r, 0, TAU)
      c.moveTo(0, -r * 0.6)
      c.lineTo(0, 0)
      c.lineTo(r * 0.45, r * 0.25)
      break
    case 'alarm':
      c.arc(0, r * 0.08, r * 0.78, 0, TAU)
      c.moveTo(0, -r * 0.4)
      c.lineTo(0, r * 0.08)
      c.lineTo(r * 0.32, r * 0.28)
      c.moveTo(-r * 0.95, -r * 0.5)
      c.quadraticCurveTo(-r * 0.95, -r * 0.98, -r * 0.48, -r * 0.92)
      c.moveTo(r * 0.95, -r * 0.5)
      c.quadraticCurveTo(r * 0.95, -r * 0.98, r * 0.48, -r * 0.92)
      c.moveTo(-r * 0.5, r * 0.75)
      c.lineTo(-r * 0.7, r * 1)
      c.moveTo(r * 0.5, r * 0.75)
      c.lineTo(r * 0.7, r * 1)
      break
    case 'sun':
      c.arc(0, 0, r * 0.45, 0, TAU)
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * TAU
        c.moveTo(Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72)
        c.lineTo(Math.cos(a) * r, Math.sin(a) * r)
      }
      break
    case 'moon':
      c.arc(0, 0, r * 0.85, Math.PI * 0.35, Math.PI * 1.65, false)
      c.bezierCurveTo(-r * 0.15, -r * 0.6, -r * 0.15, r * 0.6, r * 0.5, r * 0.7)
      break
    case 'heart':
      heart(c, 0, r * 0.05, r * 1.05)
      break
    case 'star':
      star(c, 0, 0, r, r * 0.45, 5)
      break
    case 'camera':
      rrSub(c, -r, -r * 0.55, r * 2, r * 1.4, r * 0.3)
      c.moveTo(r * 0.42, r * 0.15)
      c.arc(0, r * 0.15, r * 0.42, 0, TAU)
      c.moveTo(-r * 0.4, -r * 0.55)
      c.lineTo(-r * 0.25, -r * 0.85)
      c.lineTo(r * 0.25, -r * 0.85)
      c.lineTo(r * 0.4, -r * 0.55)
      break
    case 'food':
    case 'bowl':
      c.moveTo(-r, -r * 0.05)
      c.lineTo(r, -r * 0.05)
      c.arc(0, -r * 0.05, r, 0, Math.PI)
      c.moveTo(-r * 0.3, -r * 0.35)
      c.lineTo(-r * 0.1, -r * 0.95)
      c.moveTo(r * 0.25, -r * 0.35)
      c.lineTo(r * 0.45, -r * 0.95)
      break
    case 'cup':
      c.moveTo(-r * 0.8, -r * 0.4)
      c.lineTo(r * 0.5, -r * 0.4)
      c.lineTo(r * 0.35, r * 0.8)
      c.lineTo(-r * 0.65, r * 0.8)
      c.closePath()
      c.moveTo(r * 0.5, -r * 0.15)
      c.quadraticCurveTo(r * 1.05, -r * 0.1, r * 0.42, r * 0.4)
      c.moveTo(-r * 0.3, -r * 0.65)
      c.quadraticCurveTo(-r * 0.15, -r * 0.85, -r * 0.3, -r * 1.05)
      c.moveTo(r * 0.05, -r * 0.65)
      c.quadraticCurveTo(r * 0.2, -r * 0.85, r * 0.05, -r * 1.05)
      break
    case 'water':
      c.moveTo(-r * 0.6, -r * 0.85)
      c.lineTo(r * 0.6, -r * 0.85)
      c.lineTo(r * 0.45, r * 0.9)
      c.lineTo(-r * 0.45, r * 0.9)
      c.closePath()
      c.moveTo(-r * 0.55, -r * 0.2)
      c.quadraticCurveTo(0, -r * 0.4, r * 0.55, -r * 0.2)
      break
    case 'plane':
      c.moveTo(-r, r * 0.1)
      c.lineTo(r, -r * 0.1)
      c.moveTo(-r * 0.1, 0)
      c.lineTo(-r * 0.5, -r * 0.8)
      c.moveTo(-r * 0.1, 0)
      c.lineTo(-r * 0.4, r * 0.8)
      c.moveTo(-r * 0.85, r * 0.12)
      c.lineTo(-r, -r * 0.35)
      break
    case 'send':
      c.moveTo(-r, -r * 0.1)
      c.lineTo(r, -r * 0.85)
      c.lineTo(r * 0.3, r * 0.9)
      c.lineTo(-r * 0.05, r * 0.15)
      c.closePath()
      c.moveTo(-r * 0.05, r * 0.15)
      c.lineTo(r, -r * 0.85)
      break
    case 'home':
      c.moveTo(-r, -r * 0.05)
      c.lineTo(0, -r * 0.9)
      c.lineTo(r, -r * 0.05)
      c.moveTo(-r * 0.7, -r * 0.3)
      c.lineTo(-r * 0.7, r * 0.85)
      c.lineTo(r * 0.7, r * 0.85)
      c.lineTo(r * 0.7, -r * 0.3)
      break
    case 'user':
      c.arc(0, -r * 0.4, r * 0.45, 0, TAU)
      c.moveTo(-r * 0.85, r * 0.9)
      c.quadraticCurveTo(0, -r * 0.2, r * 0.85, r * 0.9)
      break
    case 'chat':
    case 'qa':
      rrSub(c, -r, -r * 0.8, r * 2, r * 1.4, r * 0.5)
      c.moveTo(-r * 0.4, r * 0.6)
      c.lineTo(-r * 0.6, r)
      c.lineTo(0, r * 0.6)
      if (kind === 'qa') {
        c.moveTo(-r * 0.45, -r * 0.1)
        c.arc(-r * 0.45, -r * 0.1, r * 0.06, 0, TAU)
        c.moveTo(r * 0.06, -r * 0.1)
        c.arc(0, -r * 0.1, r * 0.06, 0, TAU)
        c.moveTo(r * 0.51, -r * 0.1)
        c.arc(r * 0.45, -r * 0.1, r * 0.06, 0, TAU)
      }
      break
    case 'share':
      c.moveTo(r * 0.9, -r * 0.1)
      c.lineTo(r * 0.1, -r * 0.8)
      c.lineTo(r * 0.1, -r * 0.4)
      c.quadraticCurveTo(-r * 0.9, -r * 0.3, -r * 0.9, r * 0.8)
      c.quadraticCurveTo(-r * 0.4, r * 0.1, r * 0.1, r * 0.2)
      c.lineTo(r * 0.1, r * 0.6)
      c.closePath()
      break
    case 'music':
      c.moveTo(-r * 0.3, r * 0.6)
      c.lineTo(-r * 0.3, -r * 0.8)
      c.lineTo(r * 0.7, -r)
      c.lineTo(r * 0.7, r * 0.4)
      c.moveTo(-r * 0.3 + r * 0.32, r * 0.6)
      c.arc(-r * 0.62, r * 0.6, r * 0.32, 0, TAU)
      c.moveTo(r * 0.7 + r * 0.32, r * 0.4)
      c.arc(r * 0.38, r * 0.4, r * 0.32, 0, TAU)
      break
    case 'leaf':
      c.moveTo(-r * 0.8, r * 0.8)
      c.quadraticCurveTo(-r, -r, r * 0.9, -r * 0.9)
      c.quadraticCurveTo(r, r * 0.9, -r * 0.8, r * 0.8)
      c.moveTo(-r * 0.8, r * 0.8)
      c.lineTo(r * 0.3, -r * 0.3)
      break
    case 'smile':
      c.arc(0, 0, r, 0, TAU)
      c.moveTo(-r * 0.45, r * 0.25)
      c.quadraticCurveTo(0, r * 0.65, r * 0.45, r * 0.25)
      c.moveTo(-r * 0.3, -r * 0.2)
      c.arc(-r * 0.35, -r * 0.2, r * 0.05, 0, TAU)
      c.moveTo(r * 0.4, -r * 0.2)
      c.arc(r * 0.35, -r * 0.2, r * 0.05, 0, TAU)
      break
    case 'brush':
      c.moveTo(-r * 0.9, r * 0.9)
      c.quadraticCurveTo(-r * 0.75, r * 0.2, -r * 0.25, r * 0.25)
      c.lineTo(r * 0.85, -r * 0.85)
      c.moveTo(-r * 0.25, r * 0.25)
      c.quadraticCurveTo(-r * 0.2, r * 0.75, -r * 0.9, r * 0.9)
      break
    case 'pen':
      c.moveTo(-r * 0.85, r * 0.85)
      c.lineTo(-r * 0.6, r * 0.2)
      c.lineTo(r * 0.55, -r * 0.95)
      c.lineTo(r * 0.95, -r * 0.55)
      c.lineTo(-r * 0.2, r * 0.6)
      c.closePath()
      break
    case 'eye':
      c.moveTo(-r, 0)
      c.quadraticCurveTo(0, -r * 0.95, r, 0)
      c.quadraticCurveTo(0, r * 0.95, -r, 0)
      c.moveTo(r * 0.35, 0)
      c.arc(0, 0, r * 0.35, 0, TAU)
      break
    case 'lip':
      c.moveTo(-r, 0)
      c.quadraticCurveTo(-r * 0.5, -r * 0.7, 0, -r * 0.25)
      c.quadraticCurveTo(r * 0.5, -r * 0.7, r, 0)
      c.quadraticCurveTo(0, r * 0.9, -r, 0)
      c.moveTo(-r, 0)
      c.lineTo(r, 0)
      break
    case 'drop':
      c.moveTo(0, -r)
      c.bezierCurveTo(r * 0.3, -r * 0.4, r * 0.8, 0, r * 0.8, r * 0.3)
      c.arc(0, r * 0.3, r * 0.8, 0, Math.PI)
      c.bezierCurveTo(-r * 0.8, 0, -r * 0.3, -r * 0.4, 0, -r)
      break
    case 'search':
      c.arc(-r * 0.15, -r * 0.15, r * 0.65, 0, TAU)
      c.moveTo(r * 0.32, r * 0.32)
      c.lineTo(r * 0.9, r * 0.9)
      break
    case 'plus':
      c.moveTo(-r * 0.7, 0)
      c.lineTo(r * 0.7, 0)
      c.moveTo(0, -r * 0.7)
      c.lineTo(0, r * 0.7)
      break
    case 'cross':
      c.moveTo(-r * 0.6, -r * 0.6)
      c.lineTo(r * 0.6, r * 0.6)
      c.moveTo(r * 0.6, -r * 0.6)
      c.lineTo(-r * 0.6, r * 0.6)
      break
    case 'image':
      rrSub(c, -r, -r * 0.8, r * 2, r * 1.6, r * 0.3)
      c.moveTo(-r, r * 0.5)
      c.lineTo(-r * 0.3, -r * 0.1)
      c.lineTo(r * 0.2, r * 0.35)
      c.lineTo(r * 0.5, r * 0.1)
      c.lineTo(r, r * 0.5)
      c.moveTo(r * 0.65, -r * 0.35)
      c.arc(r * 0.5, -r * 0.35, r * 0.15, 0, TAU)
      break
    case 'flag':
      c.moveTo(-r * 0.7, r)
      c.lineTo(-r * 0.7, -r)
      c.lineTo(r * 0.8, -r * 0.55)
      c.lineTo(-r * 0.7, -r * 0.1)
      break
    case 'bulb':
      c.arc(0, -r * 0.2, r * 0.62, Math.PI * 0.8, Math.PI * 2.2)
      c.lineTo(r * 0.28, r * 0.55)
      c.lineTo(-r * 0.28, r * 0.55)
      c.closePath()
      c.moveTo(-r * 0.24, r * 0.78)
      c.lineTo(r * 0.24, r * 0.78)
      c.moveTo(-r * 0.14, r * 0.98)
      c.lineTo(r * 0.14, r * 0.98)
      break
    case 'book':
      c.moveTo(0, -r * 0.6)
      c.quadraticCurveTo(-r * 0.5, -r * 0.85, -r, -r * 0.65)
      c.lineTo(-r, r * 0.7)
      c.quadraticCurveTo(-r * 0.5, r * 0.5, 0, r * 0.8)
      c.quadraticCurveTo(r * 0.5, r * 0.5, r, r * 0.7)
      c.lineTo(r, -r * 0.65)
      c.quadraticCurveTo(r * 0.5, -r * 0.85, 0, -r * 0.6)
      c.lineTo(0, r * 0.8)
      break
    case 'run':
      c.moveTo(r * 0.3 + r * 0.22, -r * 0.75)
      c.arc(r * 0.3, -r * 0.75, r * 0.22, 0, TAU)
      c.moveTo(-r * 0.5, -r * 0.2)
      c.lineTo(0, -r * 0.4)
      c.lineTo(r * 0.45, -r * 0.05)
      c.moveTo(0, -r * 0.4)
      c.lineTo(-r * 0.15, r * 0.25)
      c.lineTo(r * 0.35, r * 0.5)
      c.lineTo(r * 0.3, r * 0.95)
      c.moveTo(-r * 0.15, r * 0.25)
      c.lineTo(-r * 0.6, r * 0.55)
      c.lineTo(-r * 0.85, r * 0.4)
      break
    case 'walk':
      c.moveTo(r * 0.22, -r * 0.75)
      c.arc(0, -r * 0.75, r * 0.22, 0, TAU)
      c.moveTo(0, -r * 0.45)
      c.lineTo(0, r * 0.25)
      c.lineTo(-r * 0.35, r * 0.95)
      c.moveTo(0, r * 0.25)
      c.lineTo(r * 0.35, r * 0.95)
      c.moveTo(-r * 0.4, 0)
      c.lineTo(0, -r * 0.3)
      c.lineTo(r * 0.4, r * 0.05)
      break
    case 'bag':
    case 'cart':
      if (kind === 'cart') {
        c.moveTo(-r, -r * 0.7)
        c.lineTo(-r * 0.65, -r * 0.7)
        c.lineTo(-r * 0.4, r * 0.4)
        c.lineTo(r * 0.75, r * 0.4)
        c.lineTo(r * 0.95, -r * 0.4)
        c.lineTo(-r * 0.55, -r * 0.4)
        c.moveTo(-r * 0.15, r * 0.78)
        c.arc(-r * 0.27, r * 0.78, r * 0.12, 0, TAU)
        c.moveTo(r * 0.68, r * 0.78)
        c.arc(r * 0.56, r * 0.78, r * 0.12, 0, TAU)
      } else {
        rrSub(c, -r * 0.8, -r * 0.4, r * 1.6, r * 1.3, r * 0.15)
        c.moveTo(-r * 0.4, -r * 0.4)
        c.lineTo(-r * 0.4, -r * 0.6)
        c.quadraticCurveTo(0, -r * 1.15, r * 0.4, -r * 0.6)
        c.lineTo(r * 0.4, -r * 0.4)
      }
      break
    case 'shield':
      c.moveTo(0, -r)
      c.lineTo(r * 0.85, -r * 0.65)
      c.quadraticCurveTo(r * 0.85, r * 0.55, 0, r)
      c.quadraticCurveTo(-r * 0.85, r * 0.55, -r * 0.85, -r * 0.65)
      c.closePath()
      c.moveTo(-r * 0.3, -r * 0.2)
      c.lineTo(r * 0.3, r * 0.35)
      c.moveTo(r * 0.3, -r * 0.2)
      c.lineTo(-r * 0.3, r * 0.35)
      break
    case 'truck':
      c.moveTo(-r, -r * 0.55)
      c.lineTo(r * 0.25, -r * 0.55)
      c.lineTo(r * 0.25, r * 0.45)
      c.lineTo(-r, r * 0.45)
      c.closePath()
      c.moveTo(r * 0.25, -r * 0.25)
      c.lineTo(r * 0.7, -r * 0.25)
      c.lineTo(r, r * 0.1)
      c.lineTo(r, r * 0.45)
      c.lineTo(r * 0.25, r * 0.45)
      c.moveTo(-r * 0.38, r * 0.62)
      c.arc(-r * 0.55, r * 0.62, r * 0.17, 0, TAU)
      c.moveTo(r * 0.8, r * 0.62)
      c.arc(r * 0.63, r * 0.62, r * 0.17, 0, TAU)
      break
    case 'battery':
      rrSub(c, -r, -r * 0.5, r * 1.75, r, r * 0.18)
      c.moveTo(r * 0.85, -r * 0.2)
      c.lineTo(r * 0.85, r * 0.2)
      break
    case 'mic':
      rrSub(c, -r * 0.35, -r, r * 0.7, r * 1.25, r * 0.35)
      c.moveTo(-r * 0.7, -r * 0.05)
      c.quadraticCurveTo(-r * 0.7, r * 0.6, 0, r * 0.6)
      c.quadraticCurveTo(r * 0.7, r * 0.6, r * 0.7, -r * 0.05)
      c.moveTo(0, r * 0.6)
      c.lineTo(0, r)
      c.moveTo(-r * 0.35, r)
      c.lineTo(r * 0.35, r)
      break
    case 'headphone':
      c.moveTo(-r * 0.85, r * 0.25)
      c.lineTo(-r * 0.85, 0)
      c.arc(0, 0, r * 0.85, Math.PI, 0)
      c.lineTo(r * 0.85, r * 0.25)
      rrSub(c, -r, r * 0.05, r * 0.4, r * 0.8, r * 0.15)
      rrSub(c, r * 0.6, r * 0.05, r * 0.4, r * 0.8, r * 0.15)
      break
    case 'bell':
      c.moveTo(-r * 0.8, r * 0.55)
      c.quadraticCurveTo(-r * 0.55, r * 0.35, -r * 0.6, -r * 0.1)
      c.quadraticCurveTo(-r * 0.55, -r * 0.8, 0, -r * 0.82)
      c.quadraticCurveTo(r * 0.55, -r * 0.8, r * 0.6, -r * 0.1)
      c.quadraticCurveTo(r * 0.55, r * 0.35, r * 0.8, r * 0.55)
      c.closePath()
      c.moveTo(r * 0.2, r * 0.78)
      c.arc(0, r * 0.78, r * 0.2, 0, Math.PI)
      break
    case 'gift':
      rrSub(c, -r * 0.85, -r * 0.3, r * 1.7, r * 1.2, r * 0.1)
      c.moveTo(-r, -r * 0.3)
      c.lineTo(r, -r * 0.3)
      c.moveTo(0, -r * 0.3)
      c.lineTo(0, r * 0.9)
      c.moveTo(0, -r * 0.3)
      c.quadraticCurveTo(-r * 0.7, -r * 1.1, -r * 0.2, -r * 0.3)
      c.moveTo(0, -r * 0.3)
      c.quadraticCurveTo(r * 0.7, -r * 1.1, r * 0.2, -r * 0.3)
      break
    case 'target':
      c.arc(0, 0, r, 0, TAU)
      c.moveTo(r * 0.6, 0)
      c.arc(0, 0, r * 0.6, 0, TAU)
      c.moveTo(r * 0.22, 0)
      c.arc(0, 0, r * 0.22, 0, TAU)
      break
    case 'bolt':
      c.moveTo(r * 0.2, -r)
      c.lineTo(-r * 0.55, r * 0.15)
      c.lineTo(0, r * 0.15)
      c.lineTo(-r * 0.2, r)
      c.lineTo(r * 0.55, -r * 0.15)
      c.lineTo(0, -r * 0.15)
      c.closePath()
      break
    case 'car':
      c.moveTo(-r, r * 0.35)
      c.lineTo(-r, -r * 0.05)
      c.lineTo(-r * 0.6, -r * 0.15)
      c.lineTo(-r * 0.35, -r * 0.6)
      c.lineTo(r * 0.4, -r * 0.6)
      c.lineTo(r * 0.65, -r * 0.15)
      c.lineTo(r, -r * 0.05)
      c.lineTo(r, r * 0.35)
      c.closePath()
      c.moveTo(-r * 0.35, r * 0.5)
      c.arc(-r * 0.52, r * 0.42, r * 0.18, 0, TAU)
      c.moveTo(r * 0.7, r * 0.5)
      c.arc(r * 0.52, r * 0.42, r * 0.18, 0, TAU)
      break
    case 'mountain':
      c.moveTo(-r, r * 0.7)
      c.lineTo(-r * 0.35, -r * 0.55)
      c.lineTo(0, r * 0.05)
      c.lineTo(r * 0.3, -r * 0.3)
      c.lineTo(r, r * 0.7)
      c.closePath()
      break
    case 'check':
      c.moveTo(-r * 0.75, 0)
      c.lineTo(-r * 0.2, r * 0.55)
      c.lineTo(r * 0.8, -r * 0.55)
      break
    case 'play':
      c.arc(0, 0, r, 0, TAU)
      c.moveTo(-r * 0.3, -r * 0.45)
      c.lineTo(r * 0.5, 0)
      c.lineTo(-r * 0.3, r * 0.45)
      c.closePath()
      break
    case 'video':
      rrSub(c, -r, -r * 0.6, r * 1.4, r * 1.2, r * 0.22)
      c.moveTo(r * 0.4, -r * 0.15)
      c.lineTo(r, -r * 0.5)
      c.lineTo(r, r * 0.5)
      c.lineTo(r * 0.4, r * 0.15)
      break
    case 'list':
      for (let i = 0; i < 3; i += 1) {
        const y = (i - 1) * r * 0.65
        c.moveTo(-r * 0.75 + r * 0.12, y)
        c.arc(-r * 0.75, y, r * 0.12, 0, TAU)
        c.moveTo(-r * 0.35, y)
        c.lineTo(r, y)
      }
      break
    case 'phone':
      rrSub(c, -r * 0.55, -r, r * 1.1, r * 2, r * 0.22)
      c.moveTo(-r * 0.15, r * 0.75)
      c.lineTo(r * 0.15, r * 0.75)
      break
    case 'laptop':
      rrSub(c, -r * 0.75, -r * 0.7, r * 1.5, r * 1.05, r * 0.1)
      c.moveTo(-r, r * 0.55)
      c.lineTo(r, r * 0.55)
      c.lineTo(r * 0.85, r * 0.75)
      c.lineTo(-r * 0.85, r * 0.75)
      c.closePath()
      break
    case 'crown':
      c.moveTo(-r, r * 0.55)
      c.lineTo(-r, -r * 0.4)
      c.lineTo(-r * 0.5, r * 0.05)
      c.lineTo(0, -r * 0.65)
      c.lineTo(r * 0.5, r * 0.05)
      c.lineTo(r, -r * 0.4)
      c.lineTo(r, r * 0.55)
      c.closePath()
      break
    case 'calendar':
      rrSub(c, -r * 0.9, -r * 0.7, r * 1.8, r * 1.6, r * 0.18)
      c.moveTo(-r * 0.9, -r * 0.25)
      c.lineTo(r * 0.9, -r * 0.25)
      c.moveTo(-r * 0.45, -r * 0.95)
      c.lineTo(-r * 0.45, -r * 0.5)
      c.moveTo(r * 0.45, -r * 0.95)
      c.lineTo(r * 0.45, -r * 0.5)
      break
    case 'wallet':
      rrSub(c, -r, -r * 0.6, r * 2, r * 1.3, r * 0.2)
      rrSub(c, r * 0.25, -r * 0.2, r * 0.75, r * 0.5, r * 0.15)
      break
    case 'fire':
      c.moveTo(0, r)
      c.bezierCurveTo(-r * 0.95, r * 0.9, -r * 0.8, -r * 0.2, -r * 0.1, -r)
      c.bezierCurveTo(0, -r * 0.4, r * 0.35, -r * 0.35, r * 0.4, -r * 0.65)
      c.bezierCurveTo(r * 0.95, -r * 0.1, r * 0.9, r * 0.9, 0, r)
      break
    case 'thumb':
      c.moveTo(-r * 0.95, -r * 0.15)
      c.lineTo(-r * 0.55, -r * 0.15)
      c.lineTo(-r * 0.55, r * 0.85)
      c.lineTo(-r * 0.95, r * 0.85)
      c.closePath()
      c.moveTo(-r * 0.55, -r * 0.15)
      c.lineTo(-r * 0.1, -r * 0.95)
      c.quadraticCurveTo(r * 0.2, -r * 0.95, r * 0.1, -r * 0.45)
      c.lineTo(r * 0.0, -r * 0.2)
      c.lineTo(r * 0.75, -r * 0.2)
      c.quadraticCurveTo(r * 1.02, -r * 0.15, r * 0.9, r * 0.15)
      c.lineTo(r * 0.7, r * 0.75)
      c.quadraticCurveTo(r * 0.62, r * 0.88, r * 0.45, r * 0.85)
      c.lineTo(-r * 0.55, r * 0.85)
      break
    case 'bookmark':
      c.moveTo(-r * 0.6, -r)
      c.lineTo(r * 0.6, -r)
      c.lineTo(r * 0.6, r)
      c.lineTo(0, r * 0.5)
      c.lineTo(-r * 0.6, r)
      c.closePath()
      break
    case 'gear':
      for (let i = 0; i < 8; i += 1) {
        const a0 = (i / 8) * TAU
        const a1 = a0 + TAU / 16
        c.lineTo(Math.cos(a0) * r, Math.sin(a0) * r)
        c.lineTo(Math.cos(a1) * r, Math.sin(a1) * r)
        c.lineTo(Math.cos(a1 + 0.08) * r * 0.72, Math.sin(a1 + 0.08) * r * 0.72)
        c.lineTo(Math.cos(a0 + TAU / 8 - 0.08) * r * 0.72, Math.sin(a0 + TAU / 8 - 0.08) * r * 0.72)
      }
      c.closePath()
      c.moveTo(r * 0.3, 0)
      c.arc(0, 0, r * 0.3, 0, TAU)
      break
    case 'dumbbell':
      c.moveTo(-r * 0.55, 0)
      c.lineTo(r * 0.55, 0)
      rrSub(c, -r * 0.95, -r * 0.5, r * 0.4, r, r * 0.1)
      rrSub(c, r * 0.55, -r * 0.5, r * 0.4, r, r * 0.1)
      break
    case 'flower':
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * TAU - Math.PI / 2
        const px = Math.cos(a) * r * 0.5
        const py = Math.sin(a) * r * 0.5
        c.moveTo(px + r * 0.38, py)
        c.arc(px, py, r * 0.38, 0, TAU)
      }
      c.moveTo(r * 0.22, 0)
      c.arc(0, 0, r * 0.22, 0, TAU)
      break
    case 'shirt':
      c.moveTo(-r * 0.35, -r * 0.9)
      c.lineTo(-r, -r * 0.5)
      c.lineTo(-r * 0.75, 0)
      c.lineTo(-r * 0.55, -r * 0.15)
      c.lineTo(-r * 0.55, r * 0.9)
      c.lineTo(r * 0.55, r * 0.9)
      c.lineTo(r * 0.55, -r * 0.15)
      c.lineTo(r * 0.75, 0)
      c.lineTo(r, -r * 0.5)
      c.lineTo(r * 0.35, -r * 0.9)
      c.quadraticCurveTo(0, -r * 0.5, -r * 0.35, -r * 0.9)
      break
    case 'shoe':
      c.moveTo(-r, r * 0.55)
      c.lineTo(-r, -r * 0.35)
      c.lineTo(-r * 0.45, -r * 0.35)
      c.quadraticCurveTo(-r * 0.2, r * 0.05, r * 0.4, r * 0.1)
      c.quadraticCurveTo(r, r * 0.15, r, r * 0.55)
      c.closePath()
      break
    case 'glasses':
      c.moveTo(-r * 0.15, -r * 0.05)
      c.arc(-r * 0.55, 0, r * 0.4, 0, TAU)
      c.moveTo(r * 0.95, 0)
      c.arc(r * 0.55, 0, r * 0.4, 0, TAU)
      c.moveTo(-r * 0.15, -r * 0.05)
      c.quadraticCurveTo(0, -r * 0.2, r * 0.15, -r * 0.05)
      break
    case 'watch':
      c.arc(0, 0, r * 0.55, 0, TAU)
      c.moveTo(-r * 0.35, -r * 0.42)
      c.lineTo(-r * 0.3, -r)
      c.lineTo(r * 0.3, -r)
      c.lineTo(r * 0.35, -r * 0.42)
      c.moveTo(-r * 0.35, r * 0.42)
      c.lineTo(-r * 0.3, r)
      c.lineTo(r * 0.3, r)
      c.lineTo(r * 0.35, r * 0.42)
      c.moveTo(0, -r * 0.3)
      c.lineTo(0, 0)
      c.lineTo(r * 0.22, r * 0.12)
      break
    case 'map':
      c.moveTo(-r, -r * 0.7)
      c.lineTo(-r * 0.35, -r * 0.9)
      c.lineTo(r * 0.35, -r * 0.7)
      c.lineTo(r, -r * 0.9)
      c.lineTo(r, r * 0.7)
      c.lineTo(r * 0.35, r * 0.9)
      c.lineTo(-r * 0.35, r * 0.7)
      c.lineTo(-r, r * 0.9)
      c.closePath()
      c.moveTo(-r * 0.35, -r * 0.9)
      c.lineTo(-r * 0.35, r * 0.7)
      c.moveTo(r * 0.35, -r * 0.7)
      c.lineTo(r * 0.35, r * 0.9)
      break
    case 'chart':
      c.moveTo(-r, r * 0.9)
      c.lineTo(r, r * 0.9)
      c.moveTo(-r * 0.6, r * 0.9)
      c.lineTo(-r * 0.6, r * 0.1)
      c.moveTo(0, r * 0.9)
      c.lineTo(0, -r * 0.4)
      c.moveTo(r * 0.6, r * 0.9)
      c.lineTo(r * 0.6, -r * 0.9)
      break
    case 'pants':
      // 长裤：腰头 + 两条裤腿
      c.moveTo(-r * 0.6, -r * 0.9)
      c.lineTo(r * 0.6, -r * 0.9)
      c.lineTo(r * 0.72, r * 0.95)
      c.lineTo(r * 0.18, r * 0.95)
      c.lineTo(0, -r * 0.2)
      c.lineTo(-r * 0.18, r * 0.95)
      c.lineTo(-r * 0.72, r * 0.95)
      c.closePath()
      c.moveTo(-r * 0.6, -r * 0.62)
      c.lineTo(r * 0.6, -r * 0.62)
      break
    case 'coat':
      // 外套：翻领 + 门襟
      c.moveTo(-r * 0.3, -r * 0.9)
      c.lineTo(-r * 0.95, -r * 0.55)
      c.lineTo(-r * 0.85, r * 0.95)
      c.lineTo(r * 0.85, r * 0.95)
      c.lineTo(r * 0.95, -r * 0.55)
      c.lineTo(r * 0.3, -r * 0.9)
      c.lineTo(0, -r * 0.2)
      c.closePath()
      c.moveTo(0, -r * 0.2)
      c.lineTo(0, r * 0.95)
      c.moveTo(-r * 0.3, -r * 0.9)
      c.lineTo(-r * 0.15, -r * 0.3)
      c.moveTo(r * 0.3, -r * 0.9)
      c.lineTo(r * 0.15, -r * 0.3)
      break
    case 'dress':
      c.moveTo(-r * 0.3, -r * 0.95)
      c.lineTo(-r * 0.32, -r * 0.35)
      c.lineTo(-r * 0.8, r * 0.95)
      c.lineTo(r * 0.8, r * 0.95)
      c.lineTo(r * 0.32, -r * 0.35)
      c.lineTo(r * 0.3, -r * 0.95)
      c.quadraticCurveTo(0, -r * 0.6, -r * 0.3, -r * 0.95)
      c.moveTo(-r * 0.32, -r * 0.35)
      c.lineTo(r * 0.32, -r * 0.35)
      break
    case 'hat':
      c.moveTo(-r, r * 0.35)
      c.quadraticCurveTo(0, r * 0.75, r, r * 0.35)
      c.quadraticCurveTo(0, r * 0.05, -r, r * 0.35)
      c.moveTo(-r * 0.5, r * 0.22)
      c.quadraticCurveTo(-r * 0.5, -r * 0.7, 0, -r * 0.7)
      c.quadraticCurveTo(r * 0.5, -r * 0.7, r * 0.5, r * 0.22)
      break
    case 'chip':
      // 芯片：外框 + 内核 + 四边引脚
      rrSub(c, -r * 0.62, -r * 0.62, r * 1.24, r * 1.24, r * 0.14)
      rrSub(c, -r * 0.3, -r * 0.3, r * 0.6, r * 0.6, r * 0.06)
      for (let i = -1; i <= 1; i += 1) {
        const d = i * r * 0.34
        c.moveTo(d, -r * 0.62)
        c.lineTo(d, -r * 0.95)
        c.moveTo(d, r * 0.62)
        c.lineTo(d, r * 0.95)
        c.moveTo(-r * 0.62, d)
        c.lineTo(-r * 0.95, d)
        c.moveTo(r * 0.62, d)
        c.lineTo(r * 0.95, d)
      }
      break
    case 'temple':
      // 古建筑：三角屋顶 + 横梁 + 四根柱 + 台基
      c.moveTo(-r, -r * 0.45)
      c.lineTo(0, -r * 0.95)
      c.lineTo(r, -r * 0.45)
      c.closePath()
      c.moveTo(-r * 0.85, -r * 0.25)
      c.lineTo(r * 0.85, -r * 0.25)
      for (let i = 0; i < 4; i += 1) {
        const px = -r * 0.62 + i * r * 0.413
        c.moveTo(px, -r * 0.25)
        c.lineTo(px, r * 0.62)
      }
      c.moveTo(-r, r * 0.62)
      c.lineTo(r, r * 0.62)
      c.moveTo(-r * 0.9, r * 0.9)
      c.lineTo(r * 0.9, r * 0.9)
      break
    case 'cutlery':
      // 刀叉：左叉（三齿）右刀
      c.moveTo(-r * 0.55, -r)
      c.lineTo(-r * 0.55, -r * 0.35)
      c.moveTo(-r * 0.25, -r)
      c.lineTo(-r * 0.25, -r * 0.35)
      c.moveTo(-r * 0.85, -r)
      c.lineTo(-r * 0.85, -r * 0.45)
      c.quadraticCurveTo(-r * 0.85, -r * 0.15, -r * 0.55, -r * 0.15)
      c.quadraticCurveTo(-r * 0.25, -r * 0.15, -r * 0.25, -r * 0.45)
      c.moveTo(-r * 0.55, -r * 0.15)
      c.lineTo(-r * 0.55, r)
      c.moveTo(r * 0.55, r)
      c.lineTo(r * 0.55, -r)
      c.quadraticCurveTo(r * 0.98, -r * 0.6, r * 0.9, r * 0.05)
      c.lineTo(r * 0.55, r * 0.05)
      break
    case 'waves':
      // 三道波浪
      for (let i = 0; i < 3; i += 1) {
        const y = (i - 1) * r * 0.55
        c.moveTo(-r, y)
        for (let j = 1; j <= 4; j += 1) c.quadraticCurveTo(-r + (j - 0.5) * r * 0.5, y + (j % 2 ? -1 : 1) * r * 0.3, -r + j * r * 0.5, y)
      }
      break
    case 'pine':
      // 松树：三层锯齿树冠 + 树干
      c.moveTo(0, -r)
      c.lineTo(-r * 0.45, -r * 0.4)
      c.lineTo(-r * 0.22, -r * 0.4)
      c.lineTo(-r * 0.68, r * 0.15)
      c.lineTo(-r * 0.3, r * 0.15)
      c.lineTo(-r * 0.85, r * 0.62)
      c.lineTo(r * 0.85, r * 0.62)
      c.lineTo(r * 0.3, r * 0.15)
      c.lineTo(r * 0.68, r * 0.15)
      c.lineTo(r * 0.22, -r * 0.4)
      c.lineTo(r * 0.45, -r * 0.4)
      c.closePath()
      c.moveTo(0, r * 0.62)
      c.lineTo(0, r)
      break
    case 'yoga':
      // 打坐的人：头 + 举过头顶合十的双臂 + 盘腿
      c.moveTo(r * 0.2, -r * 0.62)
      c.arc(0, -r * 0.62, r * 0.2, 0, TAU)
      c.moveTo(0, -r * 0.4)
      c.lineTo(0, r * 0.3)
      c.moveTo(-r * 0.75, -r * 0.05)
      c.lineTo(-r * 0.3, -r * 0.95)
      c.lineTo(0, -r * 1.05)
      c.lineTo(r * 0.3, -r * 0.95)
      c.lineTo(r * 0.75, -r * 0.05)
      c.moveTo(-r * 0.95, r * 0.75)
      c.quadraticCurveTo(-r * 0.3, r * 0.25, 0, r * 0.3)
      c.quadraticCurveTo(r * 0.3, r * 0.25, r * 0.95, r * 0.75)
      c.lineTo(-r * 0.95, r * 0.75)
      break
    case 'peaks':
      // 两座山 + 雪线
      c.moveTo(-r, r * 0.75)
      c.lineTo(-r * 0.35, -r * 0.65)
      c.lineTo(r * 0.05, r * 0.15)
      c.lineTo(r * 0.38, -r * 0.3)
      c.lineTo(r, r * 0.75)
      c.closePath()
      c.moveTo(-r * 0.6, -r * 0.1)
      c.lineTo(-r * 0.45, -r * 0.2)
      c.lineTo(-r * 0.35, -r * 0.05)
      c.lineTo(-r * 0.22, -r * 0.25)
      c.lineTo(-r * 0.12, -r * 0.15)
      break
  }
}

/** 线稿图标：r 单位半径 */
export function ico(g: G, kind: Ico, x: number, y: number, r: number, col: string, lw = 0): void {
  const c = g.c
  const R = r * g.u
  c.save()
  c.translate(x, y)
  icoPath(c, kind, R)
  strokeIt(c, col, lw ? lw * g.u : Math.max(1, R * 0.16))
  c.restore()
}

/** 实心定位标（水滴形 + 中间挖一个圆孔），r 单位半径，k 弹出 */
export function pinMark(g: G, x: number, y: number, r: number, col: string, k = 1): void {
  if (k <= 0) return
  const c = g.c
  const R = r * g.u * eb(k)
  c.save()
  c.globalAlpha *= clamp(k * 2, 0, 1)
  c.translate(x, y)
  c.beginPath()
  c.moveTo(0, R * 1.05)
  c.bezierCurveTo(-R * 1.15, -R * 0.1, -R * 0.75, -R * 1.05, 0, -R * 1.05)
  c.bezierCurveTo(R * 0.75, -R * 1.05, R * 1.15, -R * 0.1, 0, R * 1.05)
  c.closePath()
  c.moveTo(R * 0.34, -R * 0.33)
  c.arc(0, -R * 0.33, R * 0.34, 0, TAU, true)
  c.fillStyle = col
  c.fill('evenodd')
  c.restore()
}

/** 圆底图标（彩色圆 + 白色线稿图标） */
export function icoBadge(g: G, kind: Ico, x: number, y: number, r: number, bg: string, fg = '#FFFFFF', ring = ''): void {
  const c = g.c
  c.save()
  c.beginPath()
  c.arc(x, y, r * g.u, 0, TAU)
  fillIt(c, bg)
  if (ring) strokeIt(c, ring, r * g.u * 0.12)
  c.restore()
  ico(g, kind, x, y, r * 0.52, fg)
}

/** 实心社交图标：心 / 评论 / 分享 / 星 / 收藏 / 点赞 / 加号圆 */
export type Solid = 'heart' | 'chat' | 'share' | 'star' | 'bookmark' | 'thumb' | 'plus' | 'bell' | 'play'
export function solid(g: G, kind: Solid, x: number, y: number, r: number, col: string, hole = 'rgba(0,0,0,0)'): void {
  const c = g.c
  const R = r * g.u
  c.save()
  c.translate(x, y)
  if (kind === 'heart') {
    c.beginPath()
    heart(c, 0, R * 0.05, R * 1.05)
    fillIt(c, col)
  } else if (kind === 'chat') {
    c.beginPath()
    rrSub(c, -R, -R * 0.8, R * 2, R * 1.45, R * 0.42)
    c.moveTo(-R * 0.45, R * 0.6)
    c.lineTo(-R * 0.55, R * 1.02)
    c.lineTo(R * 0.05, R * 0.6)
    fillIt(c, col)
    c.beginPath()
    for (let i = 0; i < 2; i += 1) {
      c.moveTo(-R * 0.5, -R * 0.3 + i * R * 0.45)
      c.lineTo(R * 0.5, -R * 0.3 + i * R * 0.45)
    }
    strokeIt(c, hole === 'rgba(0,0,0,0)' ? 'rgba(0,0,0,0.35)' : hole, R * 0.16)
  } else if (kind === 'share') {
    c.beginPath()
    c.moveTo(R, -R * 0.15)
    c.lineTo(R * 0.1, -R * 0.95)
    c.lineTo(R * 0.1, -R * 0.5)
    c.quadraticCurveTo(-R, -R * 0.4, -R, R * 0.9)
    c.quadraticCurveTo(-R * 0.45, R * 0.05, R * 0.1, R * 0.15)
    c.lineTo(R * 0.1, R * 0.65)
    c.closePath()
    fillIt(c, col)
  } else if (kind === 'star') {
    c.beginPath()
    star(c, 0, 0, R, R * 0.46, 5)
    fillIt(c, col)
  } else if (kind === 'bookmark') {
    c.beginPath()
    c.moveTo(-R * 0.65, -R)
    c.lineTo(R * 0.65, -R)
    c.lineTo(R * 0.65, R)
    c.lineTo(0, R * 0.5)
    c.lineTo(-R * 0.65, R)
    c.closePath()
    fillIt(c, col)
  } else if (kind === 'thumb') {
    icoPath(c, 'thumb', R)
    fillIt(c, col)
  } else if (kind === 'plus') {
    c.beginPath()
    c.arc(0, 0, R, 0, TAU)
    fillIt(c, col)
    c.beginPath()
    c.moveTo(-R * 0.5, 0)
    c.lineTo(R * 0.5, 0)
    c.moveTo(0, -R * 0.5)
    c.lineTo(0, R * 0.5)
    strokeIt(c, hole === 'rgba(0,0,0,0)' ? '#FFFFFF' : hole, R * 0.2)
  } else if (kind === 'bell') {
    icoPath(c, 'bell', R)
    fillIt(c, col)
  } else {
    c.beginPath()
    c.arc(0, 0, R, 0, TAU)
    fillIt(c, col)
    c.beginPath()
    c.moveTo(-R * 0.28, -R * 0.45)
    c.lineTo(R * 0.5, 0)
    c.lineTo(-R * 0.28, R * 0.45)
    c.closePath()
    fillIt(c, hole === 'rgba(0,0,0,0)' ? '#1F2430' : hole)
  }
  c.restore()
}

// ═══════════════════════════════════════════════════════════════════
// 手绘涂鸦（k = 出现进度；线条类按 k 画出来，其余弹出）
// ═══════════════════════════════════════════════════════════════════

/** 弹出缩放包一层 */
function popIn(g: G, x: number, y: number, k: number, rot: number, fn: () => void): void {
  if (k <= 0) return
  const c = g.c
  const s = eb(k)
  c.save()
  c.translate(x, y)
  c.rotate((rot * Math.PI) / 180)
  c.scale(s, s)
  c.globalAlpha *= clamp(k * 2, 0, 1)
  fn()
  c.restore()
}

/** 笑脸（fill = 实心黄笑脸） */
export function dSmile(g: G, x: number, y: number, s: number, col: string, k = 1, fill = false): void {
  const R = s * g.u
  popIn(g, x, y, k, -8 + wave(g, 2.2) * 4, () => {
    const c = g.c
    c.beginPath()
    c.arc(0, 0, R, 0, TAU)
    if (fill) {
      fillIt(c, col)
      c.beginPath()
      c.arc(-R * 0.34, -R * 0.2, R * 0.1, 0, TAU)
      c.arc(R * 0.34, -R * 0.2, R * 0.1, 0, TAU)
      fillIt(c, '#2A2420')
      c.beginPath()
      c.arc(0, R * 0.05, R * 0.5, 0.15 * Math.PI, 0.85 * Math.PI)
      strokeIt(c, '#2A2420', R * 0.12)
    } else {
      strokeIt(c, col, R * 0.13)
      c.beginPath()
      c.arc(0, R * 0.05, R * 0.5, 0.15 * Math.PI, 0.85 * Math.PI)
      strokeIt(c, col, R * 0.13)
      c.beginPath()
      c.arc(-R * 0.34, -R * 0.22, R * 0.09, 0, TAU)
      c.arc(R * 0.34, -R * 0.22, R * 0.09, 0, TAU)
      fillIt(c, col)
    }
  })
}

/** 太阳（慢转） */
export function dSun(g: G, x: number, y: number, s: number, col: string, k = 1, fill = false): void {
  const R = s * g.u
  popIn(g, x, y, k, phase(g, 10) * 360, () => {
    const c = g.c
    c.beginPath()
    c.arc(0, 0, R * 0.42, 0, TAU)
    if (fill) fillIt(c, col)
    else strokeIt(c, col, R * 0.12)
    c.beginPath()
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * TAU
      c.moveTo(Math.cos(a) * R * 0.62, Math.sin(a) * R * 0.62)
      c.lineTo(Math.cos(a) * R * (i % 2 ? 0.9 : 1), Math.sin(a) * R * (i % 2 ? 0.9 : 1))
    }
    strokeIt(c, col, R * 0.12)
  })
}

/**
 * 皇冠。inner 非空 = 手绘高皇冠（参考 P1-06）：三个尖、尖上顶小圆点、里面淡色填充、往右歪一点；
 * 宽 ≈ 1.9s、高 ≈ 1.9s 单位。
 */
export function dCrown(g: G, x: number, y: number, s: number, col: string, k = 1, fill = false, inner = ''): void {
  const R = s * g.u
  if (inner) {
    popIn(g, x, y + wave(g, 1.8) * R * 0.04, k, 9, () => {
      const c = g.c
      const tips: Pt[] = [[-R * 0.88, -R * 0.5], [0, -R * 0.75], [R * 0.88, -R * 0.5]]
      c.beginPath()
      c.moveTo(-R * 0.74, R * 0.85)
      c.lineTo(...tips[0])
      c.lineTo(-R * 0.36, R * 0.12)
      c.lineTo(...tips[1])
      c.lineTo(R * 0.36, R * 0.12)
      c.lineTo(...tips[2])
      c.lineTo(R * 0.74, R * 0.85)
      c.closePath()
      fillIt(c, inner)
      strokeIt(c, col, R * 0.13)
      c.beginPath()
      for (const [px, py] of tips) {
        c.moveTo(px + R * 0.13, py - R * 0.17)
        c.arc(px, py - R * 0.17, R * 0.13, 0, TAU)
      }
      fillIt(c, col)
    })
    return
  }
  popIn(g, x, y + wave(g, 1.8) * R * 0.05, k, -12, () => {
    const c = g.c
    icoPath(c, 'crown', R)
    if (fill) fillIt(c, col)
    else strokeIt(c, col, R * 0.13)
  })
}

/**
 * 纸飞机（可带虚线尾迹：tail = 尾迹长度，单位）。
 * drop = 尾迹是从机尾折角往左下垂的一小段（参考 P1-14）；默认是从左下远处兜上来接到左翼尖的长弧。
 */
export function dPlane(g: G, x: number, y: number, s: number, col: string, k = 1, rot = -18, tail = 0, drop = false): void {
  const c = g.c
  const R = s * g.u
  if (tail > 0 && k > 0) {
    c.save()
    c.translate(x, y)
    c.rotate((rot * Math.PI) / 180)
    const T = tail * g.u
    const pts = drop
      ? quadPts(-R * 0.55 - T * 0.94, R * 0.75 + T * 0.34, -R * 0.55 - T * 0.47 + T * 0.03, R * 0.75 + T * 0.17 + T * 0.09, -R * 0.55, R * 0.75, 20)
      : quadPts(-T - R, R * 1.4, -T * 0.45, -R * 1.6, -R * 0.9, R * 0.1, 30)
    c.setLineDash([R * 0.32, R * 0.32])
    trimPath(c, pts, sub(k, 0, 0.7))
    strokeIt(c, col, R * 0.09)
    c.restore()
  }
  popIn(g, x, y, sub(k, tail > 0 ? 0.5 : 0, 1), rot, () => {
    c.beginPath()
    c.moveTo(-R, -R * 0.1)
    c.lineTo(R, -R * 0.55)
    c.lineTo(R * 0.25, R * 0.6)
    c.lineTo(-R * 0.05, R * 0.12)
    c.closePath()
    fillIt(c, 'rgba(255,255,255,0.12)')
    strokeIt(c, col, R * 0.1)
    c.beginPath()
    c.moveTo(-R * 0.05, R * 0.12)
    c.lineTo(R, -R * 0.55)
    c.moveTo(-R * 0.05, R * 0.12)
    c.lineTo(-R * 0.12, R * 0.55)
    c.lineTo(R * 0.18, R * 0.3)
    strokeIt(c, col, R * 0.1)
  })
}

/** 手绘窄长心（高 ≈ 1.92R、宽 ≈ 1.36R，比标准心瘦；笔尖略偏右，像一笔画下来没对齐） */
function handHeart(c: C, R: number): void {
  c.moveTo(0, -R * 0.5)
  c.bezierCurveTo(-R * 0.1, -R * 0.98, -R * 0.68, -R * 1.02, -R * 0.68, -R * 0.42)
  c.bezierCurveTo(-R * 0.68, R * 0.05, -R * 0.22, R * 0.55, R * 0.02, R * 1.05)
  c.bezierCurveTo(R * 0.24, R * 0.52, R * 0.7, R * 0.02, R * 0.68, -R * 0.44)
  c.bezierCurveTo(R * 0.66, -R * 1.0, R * 0.1, -R * 0.98, 0, -R * 0.5)
  c.closePath()
}

/**
 * 心形涂鸦。style：'std' 标准圆胖心；'hand' 手绘窄长心（参考 P1 结语行尾那种）；
 * 'tail' 手绘心 + 笔尖不收、往左下拖一小笔再一长笔扫到右边（「♡∠」，P1-06 / 07）
 */
export function dHeart(g: G, x: number, y: number, s: number, col: string, k = 1, fill = false, style: 'std' | 'hand' | 'tail' = 'std'): void {
  const R = s * g.u
  if (style === 'std') {
    popIn(g, x, y, k, 12 + wave(g, 1.4) * 5, () => {
      const c = g.c
      c.beginPath()
      heart(c, 0, 0, R)
      if (fill) fillIt(c, col)
      else strokeIt(c, col, R * 0.14)
    })
    return
  }
  popIn(g, x, y, k, 8 + wave(g, 1.4) * 3, () => {
    const c = g.c
    c.beginPath()
    handHeart(c, R)
    if (fill) fillIt(c, col)
    else strokeIt(c, col, R * 0.13)
    if (style !== 'tail') return
    c.beginPath()
    c.moveTo(R * 0.02, R * 1.05)
    c.lineTo(-R * 0.45, R * 2.2)
    c.lineTo(R * 1.75, R * 1.3)
    strokeIt(c, col, R * 0.12)
  })
}

export function dStar(g: G, x: number, y: number, s: number, col: string, k = 1, fill = false): void {
  const R = s * g.u
  popIn(g, x, y, k, phase(g, 8) * 36, () => {
    const c = g.c
    c.beginPath()
    star(c, 0, 0, R, R * 0.45, 5)
    if (fill) fillIt(c, col)
    else strokeIt(c, col, R * 0.12)
  })
}

/** 四角闪光 ✦（呼吸闪） */
export function dSparkle(g: G, x: number, y: number, s: number, col: string, k = 1, off = 0): void {
  if (k <= 0) return
  const c = g.c
  const R = s * g.u * eb(k) * (0.7 + 0.3 * Math.abs(wave(g, 1.6, off)))
  c.save()
  c.beginPath()
  c.moveTo(x, y - R)
  c.quadraticCurveTo(x, y, x + R * 0.8, y)
  c.quadraticCurveTo(x, y, x, y + R)
  c.quadraticCurveTo(x, y, x - R * 0.8, y)
  c.quadraticCurveTo(x, y, x, y - R)
  fillIt(c, col)
  c.restore()
}

/** 灯泡 + 光芒 */
export function dBulb(g: G, x: number, y: number, s: number, col: string, k = 1, fill = ''): void {
  const R = s * g.u
  popIn(g, x, y, k, 10, () => {
    const c = g.c
    icoPath(c, 'bulb', R)
    if (fill) fillIt(c, fill)
    strokeIt(c, col, R * 0.12)
    const blink = 0.75 + 0.25 * Math.abs(wave(g, 1.2))
    c.beginPath()
    for (let i = 0; i < 5; i += 1) {
      const a = -Math.PI / 2 + (i - 2) * 0.55
      c.moveTo(Math.cos(a) * R * 1.05, -R * 0.2 + Math.sin(a) * R * 1.05)
      c.lineTo(Math.cos(a) * R * (1.05 + 0.35 * blink), -R * 0.2 + Math.sin(a) * R * (1.05 + 0.35 * blink))
    }
    strokeIt(c, col, R * 0.11)
  })
}

/** 闪电（实心） */
export function dBolt(g: G, x: number, y: number, s: number, col: string, k = 1, rot = 12): void {
  const R = s * g.u
  popIn(g, x, y, k, rot, () => {
    icoPath(g.c, 'bolt', R)
    fillIt(g.c, col)
  })
}

/** 月牙 */
export function dMoon(g: G, x: number, y: number, s: number, col: string, k = 1, fill = true): void {
  const R = s * g.u
  popIn(g, x, y, k, -20, () => {
    const c = g.c
    c.beginPath()
    c.arc(0, 0, R, Math.PI * 0.3, Math.PI * 1.7, false)
    c.arc(R * 0.42, -R * 0.12, R * 0.78, Math.PI * 1.55, Math.PI * 0.45, true)
    c.closePath()
    if (fill) fillIt(c, col)
    else strokeIt(c, col, R * 0.12)
  })
}

export function dCamera(g: G, x: number, y: number, s: number, col: string, k = 1): void {
  const R = s * g.u
  popIn(g, x, y, k, -10, () => {
    icoPath(g.c, 'camera', R)
    strokeIt(g.c, col, R * 0.12)
  })
}

/** 花枝 / 叶枝（按 k 长出来） */
export function dSprig(g: G, x: number, y: number, s: number, col: string, k = 1, rot = -30, flowers = false): void {
  if (k <= 0) return
  const c = g.c
  const R = s * g.u
  c.save()
  c.translate(x, y)
  c.rotate((rot * Math.PI) / 180)
  const stem = quadPts(0, R, R * 0.25, 0, 0, -R, 20)
  trimPath(c, stem, sub(k, 0, 0.5))
  strokeIt(c, col, R * 0.07)
  for (let i = 0; i < 4; i += 1) {
    const kk = eb(sub(k, 0.3 + i * 0.12, 0.6 + i * 0.12))
    if (kk <= 0) continue
    const [px, py] = stem[4 + i * 4]
    const side = i % 2 ? 1 : -1
    c.save()
    c.translate(px, py)
    c.rotate(side * 0.9 - 0.3)
    c.scale(kk, kk)
    c.beginPath()
    if (flowers && i % 2 === 0) {
      for (let j = 0; j < 5; j += 1) {
        const a = (j / 5) * TAU
        c.moveTo(Math.cos(a) * R * 0.18 + R * 0.12, Math.sin(a) * R * 0.18)
        c.arc(Math.cos(a) * R * 0.18, Math.sin(a) * R * 0.18, R * 0.12, 0, TAU)
      }
      fillIt(c, col)
    } else {
      c.moveTo(0, 0)
      c.quadraticCurveTo(R * 0.22, -R * 0.2, R * 0.48, 0)
      c.quadraticCurveTo(R * 0.22, R * 0.2, 0, 0)
      fillIt(c, col)
    }
    c.restore()
  }
  c.restore()
}

type Leaf = { x: number; y: number; a: number; L: number; tone: number; r: number }
const BUSH_TONES = ['#22391A', '#2F4F1D', '#436E22', '#5F8A27', '#86A630', '#AFC23E', '#CAD356']
const BUSH_RY = 0.72
const bushCache = new Map<number, Leaf[]>()
/** 一丛枝叶的叶片布局（团心 (0,0)，半宽 1、半高 BUSH_RY；越往里越密；按明暗排好序，暗的先画） */
function bushLeaves(seed: number): Leaf[] {
  const hit = bushCache.get(seed)
  if (hit) return hit
  const out: Leaf[] = []
  const n = 230
  for (let i = 0; i < n; i += 1) {
    const th = TAU * hash(i, seed)
    const r = Math.pow(hash(i, seed + 1), 0.6)
    const x = Math.cos(th) * r * 0.86
    // 下半团压扁一点（耷拉在卡沿上），上半团蓬起来
    const y = Math.sin(th) * r * 0.86 * BUSH_RY * (Math.sin(th) > 0 ? 0.85 : 1)
    // 叶片从团心往外长，随手歪一点
    const a = Math.atan2(y, x) + (hash(i, seed + 2) - 0.5) * 1.3
    const L = 0.17 + hash(i, seed + 3) * 0.17
    // 上面、外圈受光亮，里面暗；整体偏黄绿
    const tone = clamp(0.3 + r * 0.3 - y * 0.32 + (hash(i, seed + 4) - 0.5) * 0.55, 0, 0.999)
    out.push({ x, y, a, L, tone, r })
  }
  out.sort((p, q) => p.tone - q.tone)
  bushCache.set(seed, out)
  return out
}

/** 一丛枝叶（参考图 P1-13 右卡右上角那团密密的黄绿 / 深绿小叶 + 几点白花）：(x,y) 团心，s 半宽（单位）；按 k 由里往外长，轻轻摇 */
export function dBush(g: G, x: number, y: number, s: number, k = 1, seed = 3): void {
  if (k <= 0) return
  const c = g.c
  const R = s * g.u
  c.save()
  c.translate(x, y)
  c.rotate(wave(g, 4.2) * 0.025)
  // 团心先垫一小块暗绿，叶缝里不透底
  const kc = eo(sub(k, 0, 0.45))
  if (kc > 0) {
    c.fillStyle = BUSH_TONES[1]
    c.beginPath()
    c.ellipse(0, R * 0.04, R * 0.42 * kc, R * 0.27 * kc, 0, 0, TAU)
    c.fill()
  }
  for (const f of bushLeaves(seed)) {
    const kk = eb(sub(k, 0.12 + f.r * 0.45, 0.4 + f.r * 0.5))
    if (kk <= 0) continue
    const L = f.L * R * kk
    c.save()
    c.translate(f.x * R, f.y * R)
    c.rotate(f.a)
    c.beginPath()
    c.moveTo(0, 0)
    c.quadraticCurveTo(L * 0.45, -L * 0.3, L, 0)
    c.quadraticCurveTo(L * 0.45, L * 0.3, 0, 0)
    fillIt(c, BUSH_TONES[Math.floor(f.tone * BUSH_TONES.length)])
    c.restore()
  }
  // 几点小白花
  const kw = sub(k, 0.75, 1)
  if (kw > 0) {
    c.fillStyle = `rgba(255,255,255,${(0.85 * kw).toFixed(3)})`
    for (let i = 0; i < 7; i += 1) {
      const th = -Math.PI * (-0.1 + 1.2 * hash(i, seed + 11))
      const r = 0.2 + 0.55 * hash(i, seed + 12)
      c.beginPath()
      c.arc(Math.cos(th) * r * R, Math.sin(th) * r * R * BUSH_RY, R * 0.04, 0, TAU)
      c.fill()
    }
  }
  c.restore()
}

/** 卷线箭头（中间打一个圈）：从 (x0,y0) 到 (x1,y1)，loop = 是否打圈 */
export function dCurl(g: G, x0: number, y0: number, x1: number, y1: number, col: string, k = 1, loop = true, lw = 0.5): void {
  if (k <= 0) return
  const c = g.c
  const pts: Pt[] = []
  const n = 48
  const dx = x1 - x0
  const dy = y1 - y0
  const len = Math.hypot(dx, dy) || 1
  const nx = -dy / len
  const ny = dx / len
  for (let i = 0; i <= n; i += 1) {
    const t = i / n
    let px = x0 + dx * t
    let py = y0 + dy * t
    const bow = Math.sin(t * Math.PI) * len * 0.18
    px += nx * bow
    py += ny * bow
    if (loop) {
      const lt = clamp((t - 0.38) / 0.28, 0, 1)
      if (lt > 0 && lt < 1) {
        const a = lt * TAU
        const rr0 = len * 0.08
        px += Math.sin(a) * rr0 - (dx / len) * Math.sin(a) * rr0 * 0.4
        py += (1 - Math.cos(a)) * rr0 * (ny >= 0 ? -1 : 1)
      }
    }
    pts.push([px, py])
  }
  c.save()
  const tip = trimPath(c, pts, k)
  strokeIt(c, col, lw * g.u)
  if (tip && k >= 0.97) {
    const [ax, ay] = pts[pts.length - 1]
    const [bx, by] = pts[pts.length - 4]
    const ang = Math.atan2(ay - by, ax - bx)
    const hl = lw * g.u * 4.5
    c.beginPath()
    c.moveTo(ax - Math.cos(ang - 0.5) * hl, ay - Math.sin(ang - 0.5) * hl)
    c.lineTo(ax, ay)
    c.lineTo(ax - Math.cos(ang + 0.5) * hl, ay - Math.sin(ang + 0.5) * hl)
    strokeIt(c, col, lw * g.u)
  }
  c.restore()
}

/** 手绘弯箭头（不打圈） */
export function dArrow(g: G, x0: number, y0: number, x1: number, y1: number, col: string, k = 1, bend = 0.25, lw = 0.5, both = false): void {
  if (k <= 0) return
  const c = g.c
  const mx = (x0 + x1) / 2 - (y1 - y0) * bend
  const my = (y0 + y1) / 2 + (x1 - x0) * bend
  const pts = quadPts(x0, y0, mx, my, x1, y1, 28)
  c.save()
  trimPath(c, pts, k)
  strokeIt(c, col, lw * g.u)
  const head = (tip: Pt, prev: Pt): void => {
    const ang = Math.atan2(tip[1] - prev[1], tip[0] - prev[0])
    const hl = lw * g.u * 4.2
    c.beginPath()
    c.moveTo(tip[0] - Math.cos(ang - 0.5) * hl, tip[1] - Math.sin(ang - 0.5) * hl)
    c.lineTo(tip[0], tip[1])
    c.lineTo(tip[0] - Math.cos(ang + 0.5) * hl, tip[1] - Math.sin(ang + 0.5) * hl)
    strokeIt(c, col, lw * g.u)
  }
  if (k >= 0.97) {
    head(pts[pts.length - 1], pts[pts.length - 3])
    if (both) head(pts[0], pts[2])
  }
  c.restore()
}

/** 音符 ♪♫ */
export function dNote(g: G, x: number, y: number, s: number, col: string, k = 1, double = true): void {
  const R = s * g.u
  popIn(g, x, y + wave(g, 1.6) * R * 0.12, k, -8, () => {
    const c = g.c
    c.beginPath()
    c.ellipse(-R * 0.45, R * 0.55, R * 0.3, R * 0.22, -0.4, 0, TAU)
    if (double) c.ellipse(R * 0.55, R * 0.35, R * 0.3, R * 0.22, -0.4, 0, TAU)
    fillIt(c, col)
    c.beginPath()
    c.moveTo(-R * 0.18, R * 0.5)
    c.lineTo(-R * 0.18, -R * 0.75)
    if (double) {
      c.lineTo(R * 0.82, -R * 0.95)
      c.lineTo(R * 0.82, R * 0.3)
    } else c.quadraticCurveTo(R * 0.4, -R * 0.45, R * 0.35, -R * 0.1)
    strokeIt(c, col, R * 0.12)
  })
}

/** 山（双峰线稿） */
export function dMountain(g: G, x: number, y: number, s: number, col: string, k = 1): void {
  if (k <= 0) return
  const c = g.c
  const R = s * g.u
  const pts: Pt[] = [
    [x - R, y + R * 0.5],
    [x - R * 0.35, y - R * 0.55],
    [x - R * 0.05, y - R * 0.05],
    [x + R * 0.3, y - R * 0.4],
    [x + R, y + R * 0.5]
  ]
  c.save()
  trimPath(c, pts, k)
  strokeIt(c, col, R * 0.1)
  if (k > 0.6) {
    c.beginPath()
    c.moveTo(x - R * 0.55, y - R * 0.2)
    c.lineTo(x - R * 0.35, y - R * 0.05)
    c.lineTo(x - R * 0.2, y - R * 0.22)
    strokeIt(c, col, R * 0.08)
  }
  c.restore()
}

export function dCloud(g: G, x: number, y: number, s: number, col: string, k = 1, fill = false): void {
  const R = s * g.u
  popIn(g, x + wave(g, 4) * R * 0.1, y, k, 0, () => {
    const c = g.c
    c.beginPath()
    c.moveTo(-R, R * 0.35)
    c.arc(-R * 0.55, R * 0.05, R * 0.38, Math.PI * 0.8, Math.PI * 1.6)
    c.arc(0, -R * 0.15, R * 0.5, Math.PI * 1.15, Math.PI * 1.9)
    c.arc(R * 0.6, R * 0.05, R * 0.38, Math.PI * 1.4, Math.PI * 0.2)
    c.lineTo(-R, R * 0.35)
    if (fill) fillIt(c, col)
    else strokeIt(c, col, R * 0.1)
  })
}

/** 小鸟（两笔 V） */
export function dBirds(g: G, x: number, y: number, s: number, col: string, k = 1): void {
  if (k <= 0) return
  const c = g.c
  const R = s * g.u
  const flap = wave(g, 0.9) * 0.25
    ;[
      [0, 0, 1],
      [R * 1.3, -R * 0.5, 0.75],
      [R * 0.6, R * 0.6, 0.6]
    ].forEach(([dx, dy, sc], i) => {
      const kk = sub(k, i * 0.2, 0.6 + i * 0.2)
      if (kk <= 0) return
      const r = R * sc * kk
      c.beginPath()
      c.moveTo(x + dx - r, y + dy - r * (0.2 + flap))
      c.quadraticCurveTo(x + dx - r * 0.45, y + dy - r * 0.45, x + dx, y + dy)
      c.quadraticCurveTo(x + dx + r * 0.45, y + dy - r * 0.45, x + dx + r, y + dy - r * (0.2 + flap))
      strokeIt(c, col, R * 0.12)
    })
}

/** 小雏菊 */
export function dDaisy(g: G, x: number, y: number, s: number, col: string, k = 1, center = '#FFD23A'): void {
  const R = s * g.u
  popIn(g, x, y, k, phase(g, 12) * 60, () => {
    const c = g.c
    for (let i = 0; i < 8; i += 1) {
      c.save()
      c.rotate((i / 8) * TAU)
      c.beginPath()
      c.ellipse(0, -R * 0.55, R * 0.2, R * 0.42, 0, 0, TAU)
      fillIt(c, col)
      c.restore()
    }
    c.beginPath()
    c.arc(0, 0, R * 0.28, 0, TAU)
    fillIt(c, center)
  })
}

/** 刀叉（style 'outline' = 参考图 P1-03 那把单独的空心线稿叉子：四根齿 + 勾边叉头叉柄，向右斜 30°） */
export function dFork(g: G, x: number, y: number, s: number, col: string, k = 1, style: 'set' | 'outline' = 'set'): void {
  const R = s * g.u
  if (style === 'outline') {
    popIn(g, x, y, k, 30, () => {
      const c = g.c
      c.beginPath()
      // 外两根齿 → 叉头 U 形收到颈部 → 叉柄两边 → 圆头柄尾
      c.moveTo(-R * 0.3, -R)
      c.lineTo(-R * 0.3, -R * 0.52)
      c.quadraticCurveTo(-R * 0.3, -R * 0.2, -R * 0.08, -R * 0.1)
      c.lineTo(-R * 0.1, R * 0.86)
      c.arc(0, R * 0.86, R * 0.1, Math.PI, 0, true)
      c.lineTo(R * 0.08, -R * 0.1)
      c.quadraticCurveTo(R * 0.3, -R * 0.2, R * 0.3, -R * 0.52)
      c.lineTo(R * 0.3, -R)
      // 中间两根齿
      c.moveTo(-R * 0.1, -R)
      c.lineTo(-R * 0.1, -R * 0.42)
      c.moveTo(R * 0.1, -R)
      c.lineTo(R * 0.1, -R * 0.42)
      strokeIt(c, col, R * 0.075)
    })
    return
  }
  popIn(g, x, y, k, -15, () => {
    const c = g.c
    c.beginPath()
    c.moveTo(-R * 0.35, -R)
    c.lineTo(-R * 0.35, -R * 0.35)
    c.moveTo(-R * 0.55, -R)
    c.lineTo(-R * 0.55, -R * 0.4)
    c.quadraticCurveTo(-R * 0.35, -R * 0.15, -R * 0.15, -R * 0.4)
    c.lineTo(-R * 0.15, -R)
    c.moveTo(-R * 0.35, -R * 0.25)
    c.lineTo(-R * 0.35, R)
    c.moveTo(R * 0.4, R)
    c.lineTo(R * 0.4, -R)
    c.quadraticCurveTo(R * 0.75, -R * 0.55, R * 0.4, -R * 0.05)
    strokeIt(c, col, R * 0.12)
  })
}

/** 天平（参考图那种线稿：顶上小圆轴 + 横梁 + 倒 V 吊绳挂碗形托盘 + 立柱 + 弧顶底座） */
export function dScale(g: G, x: number, y: number, s: number, col: string, k = 1): void {
  const R = s * g.u
  popIn(g, x, y, k, wave(g, 3) * 4, () => {
    const c = g.c
    const w = R * 0.1
    c.beginPath()
    c.moveTo(0, -R * 0.93)
    c.lineTo(0, R * 0.7)
    c.moveTo(-R * 0.85, -R * 0.75)
    c.lineTo(R * 0.85, -R * 0.75)
    for (const sx of [-1, 1]) {
      const px = sx * R * 0.85
      c.moveTo(px - R * 0.38, R * 0.05)
      c.lineTo(px, -R * 0.75)
      c.lineTo(px + R * 0.38, R * 0.05)
    }
    strokeIt(c, col, w)
    c.beginPath()
    c.arc(0, -R * 1.05, R * 0.12, 0, TAU)
    strokeIt(c, col, w * 0.9)
    for (const sx of [-1, 1]) {
      const px = sx * R * 0.85
      c.beginPath()
      c.moveTo(px - R * 0.42, R * 0.05)
      c.arc(px, R * 0.05, R * 0.42, Math.PI, 0, true)
      c.closePath()
      strokeIt(c, col, w)
    }
    c.beginPath()
    c.moveTo(-R * 0.46, R * 1.0)
    c.quadraticCurveTo(-R * 0.42, R * 0.66, 0, R * 0.66)
    c.quadraticCurveTo(R * 0.42, R * 0.66, R * 0.46, R * 1.0)
    c.closePath()
    strokeIt(c, col, w)
  })
}

/** 蝴蝶 */
export function dButterfly(g: G, x: number, y: number, s: number, col: string, k = 1): void {
  const R = s * g.u
  const flap = 0.75 + 0.25 * Math.abs(wave(g, 0.7))
  popIn(g, x, y + wave(g, 2) * R * 0.15, k, -15, () => {
    const c = g.c
    c.save()
    c.scale(flap, 1)
    c.beginPath()
    c.ellipse(-R * 0.5, -R * 0.3, R * 0.5, R * 0.42, -0.5, 0, TAU)
    c.ellipse(R * 0.5, -R * 0.3, R * 0.5, R * 0.42, 0.5, 0, TAU)
    c.ellipse(-R * 0.38, R * 0.35, R * 0.32, R * 0.28, 0.4, 0, TAU)
    c.ellipse(R * 0.38, R * 0.35, R * 0.32, R * 0.28, -0.4, 0, TAU)
    strokeIt(c, col, R * 0.1)
    c.restore()
    c.beginPath()
    c.moveTo(0, -R * 0.55)
    c.lineTo(0, R * 0.6)
    c.moveTo(0, -R * 0.55)
    c.quadraticCurveTo(-R * 0.15, -R * 0.9, -R * 0.3, -R)
    c.moveTo(0, -R * 0.55)
    c.quadraticCurveTo(R * 0.15, -R * 0.9, R * 0.3, -R)
    strokeIt(c, col, R * 0.1)
  })
}

/** 手绘椭圆圈（圈重点，按 k 画出来） */
export function dRing(g: G, x: number, y: number, rx: number, ry: number, col: string, k = 1, lw = 0.6, seed = 2): void {
  if (k <= 0) return
  const c = g.c
  const pts: Pt[] = []
  const n = 64
  for (let i = 0; i <= n; i += 1) {
    const t = i / n
    const a = -Math.PI * 0.62 + t * TAU * 1.1
    const w = 1 + (hash(i, seed) - 0.5) * 0.03 + t * 0.06
    pts.push([x + Math.cos(a) * rx * w, y + Math.sin(a) * ry * w])
  }
  c.save()
  trimPath(c, pts, k)
  strokeIt(c, col, lw * g.u)
  c.restore()
}

/** 卷线（手写装饰尾巴 ∽） */
export function dSwirl(g: G, x: number, y: number, w: number, col: string, k = 1, lw = 0.4): void {
  if (k <= 0) return
  const c = g.c
  const W = w * g.u
  const pts: Pt[] = []
  const n = 50
  for (let i = 0; i <= n; i += 1) {
    const t = i / n
    const a = t * TAU * 1.0
    pts.push([x - W / 2 + W * t + Math.sin(a * 1.5) * W * 0.08, y - Math.sin(a) * W * 0.12 + (t > 0.45 && t < 0.75 ? -Math.sin((t - 0.45) / 0.3 * Math.PI) * W * 0.1 : 0)])
  }
  c.save()
  trimPath(c, pts, k)
  strokeIt(c, col, lw * g.u)
  c.restore()
}

/**
 * 一笔「Z 折」手写线（参考 P1-02 结尾「下一站，去哪里？」后面那笔）：左低起笔往右上扫、顶上一勾折回、
 * 再一长笔扫到右上。(x, y) = 起笔点，w = 总宽（单位），高 ≈ w × 0.25。
 */
export function dSwoop(g: G, x: number, y: number, w: number, col: string, k = 1, lw = 0.42): void {
  if (k <= 0) return
  const c = g.c
  const s = (w / 18.7) * g.u
  const key: Pt[] = [[0, 0], [4.1, -1.65], [7.6, -3.6], [8.85, -3.9], [9.55, -3.1], [8.55, -1.65], [8.75, -1.13], [10.3, -1.34], [14.4, -3], [18.7, -4.6]]
  // Catmull-Rom 过关键点
  const pts: Pt[] = []
  for (let i = 0; i < key.length - 1; i += 1) {
    const p0 = key[Math.max(0, i - 1)]
    const p1 = key[i]
    const p2 = key[i + 1]
    const p3 = key[Math.min(key.length - 1, i + 2)]
    for (let j = 0; j < 8; j += 1) {
      const t = j / 8
      const t2 = t * t
      const t3 = t2 * t
      const f = (a: number, b: number, cc: number, d: number): number => 0.5 * (2 * b + (-a + cc) * t + (2 * a - 5 * b + 4 * cc - d) * t2 + (-a + 3 * b - 3 * cc + d) * t3)
      pts.push([x + f(p0[0], p1[0], p2[0], p3[0]) * s, y + f(p0[1], p1[1], p2[1], p3[1]) * s])
    }
  }
  pts.push([x + key[key.length - 1][0] * s, y + key[key.length - 1][1] * s])
  c.save()
  trimPath(c, pts, k)
  strokeIt(c, col, lw * g.u)
  c.restore()
}

/** 签名式手写波浪线（P12 全屏手写卷线那种） */
export function dScribble(g: G, x: number, y: number, w: number, col: string, k = 1, lw = 0.45, seed = 3): void {
  if (k <= 0) return
  const c = g.c
  const W = w * g.u
  const pts: Pt[] = []
  const n = 80
  for (let i = 0; i <= n; i += 1) {
    const t = i / n
    const loops = Math.sin(t * Math.PI * 7 + seed) * W * 0.05
    pts.push([x - W / 2 + W * t + Math.cos(t * Math.PI * 7 + seed) * W * 0.025, y - t * W * 0.12 + loops])
  }
  c.save()
  trimPath(c, pts, k)
  strokeIt(c, col, lw * g.u)
  c.restore()
}

export type DoodleKind =
  | 'smile' | 'smileFill' | 'sun' | 'crown' | 'plane' | 'heart' | 'star' | 'sparkle' | 'bulb' | 'bolt' | 'moon'
  | 'camera' | 'sprig' | 'note' | 'mountain' | 'cloud' | 'birds' | 'daisy' | 'fork' | 'scale' | 'butterfly'

/** 按名字画涂鸦（模板描述里点名用的） */
export function doodle(g: G, kind: DoodleKind, x: number, y: number, s: number, col: string, k = 1): void {
  switch (kind) {
    case 'smile': return dSmile(g, x, y, s, col, k)
    case 'smileFill': return dSmile(g, x, y, s, col, k, true)
    case 'sun': return dSun(g, x, y, s, col, k)
    case 'crown': return dCrown(g, x, y, s, col, k)
    case 'plane': return dPlane(g, x, y, s, col, k)
    case 'heart': return dHeart(g, x, y, s, col, k)
    case 'star': return dStar(g, x, y, s, col, k)
    case 'sparkle': return dSparkle(g, x, y, s, col, k)
    case 'bulb': return dBulb(g, x, y, s, col, k)
    case 'bolt': return dBolt(g, x, y, s, col, k)
    case 'moon': return dMoon(g, x, y, s, col, k)
    case 'camera': return dCamera(g, x, y, s, col, k)
    case 'sprig': return dSprig(g, x, y, s, col, k)
    case 'note': return dNote(g, x, y, s, col, k)
    case 'mountain': return dMountain(g, x, y, s, col, k)
    case 'cloud': return dCloud(g, x, y, s, col, k)
    case 'birds': return dBirds(g, x, y, s, col, k)
    case 'daisy': return dDaisy(g, x, y, s, col, k)
    case 'fork': return dFork(g, x, y, s, col, k)
    case 'scale': return dScale(g, x, y, s, col, k)
    case 'butterfly': return dButterfly(g, x, y, s, col, k)
  }
}

/** 墨线小花体（灵感墙 11 字幕胶囊右端那笔）：左下起笔往右上扫、绕一个小圈、尾巴甩出去。x,y = 起笔点，w 宽（单位） */
export function dFlourish(g: G, x: number, y: number, w: number, col: string, k: number, lw = 0.45): void {
  if (k <= 0) return
  const c = g.c
  const s = (w / 11.25) * g.u
  const key: Pt[] = [[0, 0], [1.6, -1.5], [3.8, -2.8], [6, -4.6], [7.8, -6.6], [9.4, -8], [10.5, -7.8], [10.3, -6.6], [9, -5.8], [8, -6.4], [9, -7.4], [11.25, -8.2]]
  const pts: Pt[] = key.map(([px, py]) => [x + px * s, y + py * s])
  const m = Math.max(2, Math.ceil(pts.length * clamp(k, 0, 1)))
  c.save()
  c.beginPath()
  c.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < m - 1; i += 1) c.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2)
  c.lineTo(pts[m - 1][0], pts[m - 1][1])
  c.lineCap = 'round'
  c.lineJoin = 'round'
  strokeIt(c, col, lw * g.u)
  c.restore()
}

/** 文案里写的图标名（中文 / 英文键）→ 线稿图标；贴纸 / 动效「排版」的图标清单用 */
const ICO_BY_NAME: Record<string, Ico> = {
  音乐: 'music', 耳机: 'headphone', 人像: 'user', 用户: 'user', 头像: 'user', 电池: 'battery', 续航: 'battery', 钱包: 'wallet', 价格: 'wallet',
  星: 'star', 星星: 'star', 心: 'heart', 爱心: 'heart', 闪电: 'bolt', 勾: 'check', 对勾: 'check', 相机: 'camera', 拍照: 'camera',
  时钟: 'clock', 时间: 'clock', 闹钟: 'alarm', 定位: 'pin', 地点: 'pin', 礼物: 'gift', 灯泡: 'bulb', 想法: 'bulb', 书: 'book', 书本: 'book', 阅读: 'book',
  购物: 'bag', 包: 'bag', 盾: 'shield', 安全: 'shield', 水: 'water', 水杯: 'water', 喝水: 'water', 哑铃: 'dumbbell', 健身: 'dumbbell', 运动: 'run', 跑步: 'run',
  笑脸: 'smile', 开心: 'smile', 太阳: 'sun', 月亮: 'moon', 睡觉: 'moon', 美食: 'bowl', 吃饭: 'bowl', 碗: 'bowl', 咖啡: 'cup', 杯子: 'cup', 飞机: 'plane', 旅行: 'plane',
  家: 'home', 聊天: 'chat', 评论: 'chat', 分享: 'share', 叶子: 'leaf', 植物: 'leaf', 刷子: 'brush', 化妆: 'brush', 眼睛: 'eye', 口红: 'lip', 水滴: 'drop', 护肤: 'drop',
  搜索: 'search', 图片: 'image', 旗: 'flag', 目标: 'target', 车: 'car', 山: 'mountain', 走路: 'walk', 播放: 'play', 清单: 'list', 手机: 'phone', 电脑: 'laptop',
  工作: 'laptop', 皇冠: 'crown', 日历: 'calendar', 计划: 'calendar', 火: 'fire', 点赞: 'thumb', 收藏: 'bookmark', 设置: 'gear', 笔: 'pen', 学习: 'pen', 花: 'flower',
  衣服: 'shirt', 鞋: 'shoe', 眼镜: 'glasses', 手表: 'watch', 地图: 'map', 视频: 'video', 购物车: 'cart', 图表: 'chart', 数据: 'chart', 问答: 'qa', 芯片: 'chip',
  铃铛: 'bell', 提醒: 'bell', 发送: 'send', 麦克风: 'mic', 话筒: 'mic', 快递: 'truck',
  古城: 'temple', 建筑: 'temple', 刀叉: 'cutlery', 餐厅: 'cutlery', 湖泊: 'waves', 海浪: 'waves', 波浪: 'waves', 森林: 'pine', 树: 'pine',
  瑜伽: 'yoga', 冥想: 'yoga', 山川: 'peaks', 雪山: 'peaks', 风景: 'peaks'
}
const ICO_KEYS = new Set<string>(Object.values(ICO_BY_NAME))

/** 按名字取图标：认得中文名（「闹钟」「水杯」……）和英文键（'alarm'），都不认得就用 fb */
export function icoByName(name: string, fb: Ico): Ico {
  const s = name.trim()
  return ICO_BY_NAME[s] ?? (ICO_KEYS.has(s) ? (s as Ico) : fb)
}

/** 一列图标名（「闹钟/水杯/…」，「/」或「|」分隔）→ 线稿图标；没写的按 fb 轮着补 */
export function icosByNames(list: string, fb: Ico[]): Ico[] {
  const names = list
    .split(list.includes('|') ? '|' : '/')
    .map((x) => x.trim())
    .filter(Boolean)
  return fb.map((f, i) => icoByName(names[i] ?? '', f)).concat(names.slice(fb.length).map((n) => icoByName(n, 'star')))
}

const SOLID_BY_NAME: Record<string, Solid> = { 点赞: 'heart', 喜欢: 'heart', 评论: 'chat', 留言: 'chat', 分享: 'share', 转发: 'share', 收藏: 'star', 关注: 'plus', 订阅: 'bell', 播放: 'play', 赞: 'thumb' }

/** 互动栏文字 → 实心图标（点赞 = 心、评论 = 气泡、分享 = 箭头…），不认得用 fb */
export function solidByName(label: string, fb: Solid): Solid {
  return SOLID_BY_NAME[label.trim()] ?? fb
}
