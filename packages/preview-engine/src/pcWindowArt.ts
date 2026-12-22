/**
 * 电脑窗口（fx-split-pc-window）用到的矢量小图形：路径（圆角 / 科幻切角 / 像素台阶角）、按钮图标（− □ ×）、标题栏图标、
 * 认证标、默认头像、字幕条两头的小图形、卡片角上的装饰。全部用 Canvas2D 路径现画（尺寸按传进来的像素，跟着单位 u 缩放，
 * 任何画幅、任何比例都不会糊、不会被拉扁），预览和导出同一份。
 */
import type { PcIcon } from './pcWindowTemplates'

type Ctx = CanvasRenderingContext2D
export type Box = { x: number; y: number; w: number; h: number }

const TAU = Math.PI * 2
export const clamp01 = (v: number): number => Math.min(1, Math.max(0, v))

// ── 颜色 ─────────────────────────────────────────────────────────────

export function hexRgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return null
  const n = Number.parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** amt > 0 提亮、< 0 压暗（-1..1）；不是 #rrggbb 的原样返回 */
export function shade(hex: string, amt: number): string {
  const c = hexRgb(hex)
  if (!c) return hex
  const f = (v: number): number => Math.round(amt >= 0 ? v + (255 - v) * amt : v * (1 + amt))
  return `rgb(${f(c[0])},${f(c[1])},${f(c[2])})`
}

/** #rrggbb + 透明度；不是 #rrggbb 的原样返回 */
export function alpha(hex: string, a: number): string {
  const c = hexRgb(hex)
  if (!c) return hex
  return `rgba(${c[0]},${c[1]},${c[2]},${Math.max(0, Math.min(1, a))})`
}

/** 亮度（0..1），判断字该用深色还是浅色 */
export function lum(hex: string): number {
  const c = hexRgb(hex)
  if (!c) return 0.6
  return (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255
}

// ── 路径 ─────────────────────────────────────────────────────────────

export function rrPath(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2))
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

/** 科幻切角：左上、右下大切角，另外两个角小切角 */
export function hudPath(ctx: Ctx, x: number, y: number, w: number, h: number, c: number): void {
  const k = Math.max(0, Math.min(c, w / 3, h / 3))
  const s = k * 0.4
  ctx.beginPath()
  ctx.moveTo(x + k, y)
  ctx.lineTo(x + w - s, y)
  ctx.lineTo(x + w, y + s)
  ctx.lineTo(x + w, y + h - k)
  ctx.lineTo(x + w - k, y + h)
  ctx.lineTo(x + s, y + h)
  ctx.lineTo(x, y + h - s)
  ctx.lineTo(x, y + k)
  ctx.closePath()
}

/** 像素台阶角（每个角两级台阶） */
export function pixelPath(ctx: Ctx, x: number, y: number, w: number, h: number, step: number): void {
  const s = Math.max(1, Math.min(step, w / 6, h / 6))
  const R = x + w
  const B = y + h
  ctx.beginPath()
  ctx.moveTo(x + 2 * s, y)
  ctx.lineTo(R - 2 * s, y)
  ctx.lineTo(R - 2 * s, y + s)
  ctx.lineTo(R - s, y + s)
  ctx.lineTo(R - s, y + 2 * s)
  ctx.lineTo(R, y + 2 * s)
  ctx.lineTo(R, B - 2 * s)
  ctx.lineTo(R - s, B - 2 * s)
  ctx.lineTo(R - s, B - s)
  ctx.lineTo(R - 2 * s, B - s)
  ctx.lineTo(R - 2 * s, B)
  ctx.lineTo(x + 2 * s, B)
  ctx.lineTo(x + 2 * s, B - s)
  ctx.lineTo(x + s, B - s)
  ctx.lineTo(x + s, B - 2 * s)
  ctx.lineTo(x, B - 2 * s)
  ctx.lineTo(x, y + 2 * s)
  ctx.lineTo(x + s, y + 2 * s)
  ctx.lineTo(x + s, y + s)
  ctx.lineTo(x + 2 * s, y + s)
  ctx.closePath()
}

export function starPath(ctx: Ctx, cx: number, cy: number, points: number, outer: number, inner: number, rot = -Math.PI / 2): void {
  ctx.beginPath()
  for (let i = 0; i < points * 2; i += 1) {
    const r = i % 2 === 0 ? outer : inner
    const a = rot + (i * Math.PI) / points
    const px = cx + Math.cos(a) * r
    const py = cy + Math.sin(a) * r
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
}

/** 四角星（边是向内凹的弧，像参考图里的闪光） */
export function sparklePath(ctx: Ctx, cx: number, cy: number, r: number, pinch = 0.18): void {
  const q = r * pinch
  ctx.beginPath()
  ctx.moveTo(cx, cy - r)
  ctx.quadraticCurveTo(cx + q, cy - q, cx + r, cy)
  ctx.quadraticCurveTo(cx + q, cy + q, cx, cy + r)
  ctx.quadraticCurveTo(cx - q, cy + q, cx - r, cy)
  ctx.quadraticCurveTo(cx - q, cy - q, cx, cy - r)
  ctx.closePath()
}

export function heartPath(ctx: Ctx, cx: number, cy: number, s: number): void {
  // s = 心形宽度
  const w = s / 2
  const top = cy - s * 0.28
  ctx.beginPath()
  ctx.moveTo(cx, cy + s * 0.42)
  ctx.bezierCurveTo(cx - w * 1.15, cy - s * 0.02, cx - w * 0.95, top - s * 0.32, cx, top + s * 0.02)
  ctx.bezierCurveTo(cx + w * 0.95, top - s * 0.32, cx + w * 1.15, cy - s * 0.02, cx, cy + s * 0.42)
  ctx.closePath()
}

// ── 按钮图标 ─────────────────────────────────────────────────────────

export type Glyph = 'min' | 'max' | 'close'

/** − □ ×（s = 按钮边长） */
export function drawGlyph(ctx: Ctx, kind: Glyph, cx: number, cy: number, s: number, color: string, pixel = false): void {
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineCap = pixel ? 'butt' : 'round'
  ctx.lineJoin = pixel ? 'miter' : 'round'
  if (kind === 'min') {
    ctx.lineWidth = s * 0.11
    ctx.beginPath()
    ctx.moveTo(cx - s * 0.27, cy + s * 0.02)
    ctx.lineTo(cx + s * 0.27, cy + s * 0.02)
    ctx.stroke()
  } else if (kind === 'max') {
    ctx.lineWidth = s * 0.095
    const a = s * 0.44
    if (pixel) ctx.strokeRect(cx - a / 2, cy - a / 2, a, a)
    else {
      rrPath(ctx, cx - a / 2, cy - a / 2, a, a, s * 0.06)
      ctx.stroke()
    }
  } else {
    ctx.lineWidth = s * 0.115
    const a = s * 0.22
    ctx.beginPath()
    ctx.moveTo(cx - a, cy - a)
    ctx.lineTo(cx + a, cy + a)
    ctx.moveTo(cx + a, cy - a)
    ctx.lineTo(cx - a, cy + a)
    ctx.stroke()
  }
  ctx.restore()
}

// ── 标题栏图标 ───────────────────────────────────────────────────────

/** r = 图标格子（正方形），color = 主色，t = 秒（闪光微动） */
export function drawIcon(ctx: Ctx, kind: PcIcon, r: Box, color: string, t: number, ambient: boolean): void {
  if (kind === 'none') return
  const s = Math.min(r.w, r.h)
  const cx = r.x + r.w / 2
  const cy = r.y + r.h / 2
  ctx.save()
  switch (kind) {
    case 'play': {
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.arc(cx, cy, s * 0.46, 0, TAU)
      ctx.fill()
      ctx.fillStyle = 'rgba(255,255,255,0.22)'
      ctx.beginPath()
      ctx.arc(cx - s * 0.08, cy - s * 0.12, s * 0.3, 0, TAU)
      ctx.fill()
      ctx.fillStyle = '#ffffff'
      triangle(ctx, cx + s * 0.05, cy, s * 0.36)
      ctx.fill()
      break
    }
    case 'playDark': {
      ctx.fillStyle = color
      triangle(ctx, cx, cy, s * 0.62)
      ctx.fill()
      break
    }
    case 'glassPlay': {
      ctx.fillStyle = 'rgba(255,255,255,0.55)'
      ctx.strokeStyle = 'rgba(255,255,255,0.95)'
      ctx.lineWidth = s * 0.06
      ctx.beginPath()
      ctx.arc(cx, cy, s * 0.46, 0, TAU)
      ctx.fill()
      ctx.stroke()
      ctx.strokeStyle = color
      ctx.lineWidth = s * 0.07
      ctx.lineJoin = 'round'
      triangle(ctx, cx + s * 0.04, cy, s * 0.36)
      ctx.stroke()
      break
    }
    case 'pixel': {
      // 两排像素块（参考图暗夜荧光那款左上角）
      const cell = s / 4.4
      const on = [
        [0, 0], [2, 0], [3, 0],
        [1, 1], [2, 1], [4, 1],
        [0, 2], [1, 2], [3, 2]
      ]
      ctx.fillStyle = color
      for (const [i, j] of on) ctx.fillRect(r.x + i * cell * 0.92, r.y + s * 0.12 + j * cell, cell * 0.86, cell * 0.86)
      break
    }
    case 'monitor': {
      ctx.strokeStyle = color
      ctx.fillStyle = alpha(color, 0.18)
      ctx.lineWidth = s * 0.09
      rrPath(ctx, cx - s * 0.46, cy - s * 0.38, s * 0.92, s * 0.6, s * 0.08)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = color
      ctx.fillRect(cx - s * 0.06, cy + s * 0.22, s * 0.12, s * 0.14)
      rrPath(ctx, cx - s * 0.26, cy + s * 0.34, s * 0.52, s * 0.09, s * 0.04)
      ctx.fill()
      break
    }
    case 'sparkle': {
      const k = ambient ? 1 + 0.08 * Math.sin(t * 3.2) : 1
      ctx.fillStyle = color
      sparklePath(ctx, cx, cy, s * 0.5 * k, 0.2)
      ctx.fill()
      ctx.fillStyle = alpha('#ffffff', 0.5)
      sparklePath(ctx, cx - s * 0.04, cy - s * 0.04, s * 0.14, 0.25)
      ctx.fill()
      break
    }
    case 'folder': {
      ctx.fillStyle = shade(color, -0.18)
      rrPath(ctx, cx - s * 0.48, cy - s * 0.34, s * 0.44, s * 0.2, s * 0.06)
      ctx.fill()
      rrPath(ctx, cx - s * 0.48, cy - s * 0.24, s * 0.96, s * 0.62, s * 0.08)
      ctx.fill()
      ctx.fillStyle = color
      rrPath(ctx, cx - s * 0.48, cy - s * 0.12, s * 0.96, s * 0.52, s * 0.08)
      ctx.fill()
      break
    }
    case 'clapper': {
      drawClapper(ctx, cx, cy, s * 0.95, -0.08, color, '#ffffff')
      break
    }
    case 'heart': {
      const k = ambient ? 1 + 0.06 * Math.max(0, Math.sin(t * 5)) : 1
      ctx.fillStyle = color
      heartPath(ctx, cx, cy + s * 0.04, s * 0.92 * k)
      ctx.fill()
      ctx.fillStyle = 'rgba(255,255,255,0.45)'
      ctx.beginPath()
      ctx.ellipse(cx - s * 0.2, cy - s * 0.12, s * 0.09, s * 0.06, -0.6, 0, TAU)
      ctx.fill()
      break
    }
    case 'chevrons': {
      ctx.strokeStyle = color
      ctx.lineWidth = s * 0.13
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.shadowColor = color
      ctx.shadowBlur = s * 0.25
      for (const dx of [-0.12, 0.2]) {
        ctx.beginPath()
        ctx.moveTo(cx + s * (dx + 0.12), cy - s * 0.26)
        ctx.lineTo(cx + s * (dx - 0.14), cy)
        ctx.lineTo(cx + s * (dx + 0.12), cy + s * 0.26)
        ctx.stroke()
      }
      break
    }
    case 'star': {
      ctx.fillStyle = color
      starPath(ctx, cx, cy, 5, s * 0.5, s * 0.22)
      ctx.fill()
      break
    }
  }
  ctx.restore()
}

function triangle(ctx: Ctx, cx: number, cy: number, s: number): void {
  // 指向右的等边三角形，s = 高
  const h = s
  const w = s * 0.88
  ctx.beginPath()
  ctx.moveTo(cx - w * 0.42, cy - h / 2)
  ctx.lineTo(cx + w * 0.58, cy)
  ctx.lineTo(cx - w * 0.42, cy + h / 2)
  ctx.closePath()
}

export function drawPlayTriangle(ctx: Ctx, cx: number, cy: number, s: number, color: string): void {
  ctx.save()
  ctx.fillStyle = color
  ctx.lineJoin = 'round'
  ctx.strokeStyle = color
  ctx.lineWidth = s * 0.12
  triangle(ctx, cx, cy, s)
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}

/** 上一个 / 下一个（|◀ ▶|） */
export function drawSkip(ctx: Ctx, cx: number, cy: number, s: number, dir: -1 | 1, color: string): void {
  ctx.save()
  ctx.fillStyle = color
  ctx.translate(cx, cy)
  ctx.scale(dir, 1)
  ctx.beginPath()
  ctx.moveTo(-s * 0.3, -s * 0.36)
  ctx.lineTo(s * 0.22, 0)
  ctx.lineTo(-s * 0.3, s * 0.36)
  ctx.closePath()
  ctx.fill()
  ctx.fillRect(s * 0.24, -s * 0.36, s * 0.12, s * 0.72)
  ctx.restore()
}

// ── 认证标 / 默认头像 ────────────────────────────────────────────────

/** 蓝色花边圆 + 白勾（d = 直径） */
export function drawVerified(ctx: Ctx, cx: number, cy: number, d: number, color = '#2d8cf0'): void {
  const r = d / 2
  ctx.save()
  ctx.fillStyle = color
  starPath(ctx, cx, cy, 12, r, r * 0.84, 0)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(cx, cy, r * 0.82, 0, TAU)
  ctx.fill()
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = r * 0.2
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(cx - r * 0.38, cy + r * 0.02)
  ctx.lineTo(cx - r * 0.1, cy + r * 0.3)
  ctx.lineTo(cx + r * 0.4, cy - r * 0.26)
  ctx.stroke()
  ctx.restore()
}

/** 没给头像图时画的卡通头像（圆形，d = 直径；tone = 底色 / 衣服色） */
export function drawDefaultAvatar(ctx: Ctx, cx: number, cy: number, d: number, back: string, shirt: string): void {
  const r = d / 2
  ctx.save()
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, TAU)
  ctx.clip()
  const g = ctx.createLinearGradient(cx, cy - r, cx, cy + r)
  g.addColorStop(0, shade(back, 0.25))
  g.addColorStop(1, back)
  ctx.fillStyle = g
  ctx.fillRect(cx - r, cy - r, d, d)
  // 肩膀
  ctx.fillStyle = shirt
  ctx.beginPath()
  ctx.ellipse(cx, cy + r * 1.02, r * 0.86, r * 0.62, 0, 0, TAU)
  ctx.fill()
  // 脖子
  ctx.fillStyle = '#efc2a2'
  ctx.fillRect(cx - r * 0.13, cy + r * 0.2, r * 0.26, r * 0.28)
  // 脸
  ctx.fillStyle = '#f8d6bd'
  ctx.beginPath()
  ctx.ellipse(cx, cy - r * 0.06, r * 0.4, r * 0.44, 0, 0, TAU)
  ctx.fill()
  // 头发：头顶一顶 + 斜刘海
  ctx.fillStyle = '#3b2a22'
  ctx.beginPath()
  ctx.ellipse(cx, cy - r * 0.22, r * 0.46, r * 0.36, 0, Math.PI * 0.98, Math.PI * 2.02)
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(cx - r * 0.46, cy - r * 0.2)
  ctx.quadraticCurveTo(cx - r * 0.1, cy - r * 0.42, cx + r * 0.46, cy - r * 0.16)
  ctx.quadraticCurveTo(cx + r * 0.2, cy - r * 0.62, cx - r * 0.1, cy - r * 0.6)
  ctx.quadraticCurveTo(cx - r * 0.44, cy - r * 0.56, cx - r * 0.46, cy - r * 0.2)
  ctx.fill()
  // 眼睛、嘴、腮红
  ctx.fillStyle = '#2b1f1a'
  for (const dx of [-0.15, 0.15]) {
    ctx.beginPath()
    ctx.ellipse(cx + r * dx, cy - r * 0.02, r * 0.045, r * 0.06, 0, 0, TAU)
    ctx.fill()
  }
  ctx.strokeStyle = '#b5534a'
  ctx.lineWidth = r * 0.05
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.arc(cx, cy + r * 0.1, r * 0.11, Math.PI * 0.15, Math.PI * 0.85)
  ctx.stroke()
  ctx.fillStyle = 'rgba(240,120,120,0.35)'
  for (const dx of [-0.25, 0.25]) {
    ctx.beginPath()
    ctx.ellipse(cx + r * dx, cy + r * 0.1, r * 0.08, r * 0.05, 0, 0, TAU)
    ctx.fill()
  }
  ctx.restore()
}

// ── 小图形 ───────────────────────────────────────────────────────────

/** 一片叶子：从 (x, y) 往 angle 方向长 len */
export function drawLeaf(ctx: Ctx, x: number, y: number, len: number, angle: number, color: string): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  const g = ctx.createLinearGradient(0, -len * 0.3, len, len * 0.3)
  g.addColorStop(0, shade(color, 0.22))
  g.addColorStop(1, shade(color, -0.12))
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.quadraticCurveTo(len * 0.45, -len * 0.36, len, 0)
  ctx.quadraticCurveTo(len * 0.45, len * 0.36, 0, 0)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = alpha('#ffffff', 0.45)
  ctx.lineWidth = Math.max(1, len * 0.04)
  ctx.beginPath()
  ctx.moveTo(len * 0.08, 0)
  ctx.lineTo(len * 0.85, 0)
  ctx.stroke()
  ctx.restore()
}

export function drawPaw(ctx: Ctx, cx: number, cy: number, s: number, color: string): void {
  ctx.save()
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.ellipse(cx, cy + s * 0.16, s * 0.26, s * 0.21, 0, 0, TAU)
  ctx.fill()
  for (const [dx, dy, rr] of [[-0.3, -0.12, 0.11], [-0.1, -0.3, 0.12], [0.12, -0.3, 0.12], [0.31, -0.11, 0.11]]) {
    ctx.beginPath()
    ctx.ellipse(cx + s * dx, cy + s * dy, s * rr, s * rr * 1.2, 0, 0, TAU)
    ctx.fill()
  }
  ctx.restore()
}

/** 纸飞机（s = 长度，angle 机头朝向） */
export function drawPlane(ctx: Ctx, cx: number, cy: number, s: number, angle: number, fill: string, line: string): void {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(angle)
  ctx.lineJoin = 'round'
  ctx.lineWidth = Math.max(1, s * 0.05)
  ctx.strokeStyle = line
  // 上翼
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.moveTo(s * 0.5, 0)
  ctx.lineTo(-s * 0.5, -s * 0.38)
  ctx.lineTo(-s * 0.18, 0)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  // 下翼（暗一点）
  ctx.fillStyle = shade(fill, -0.12)
  ctx.beginPath()
  ctx.moveTo(s * 0.5, 0)
  ctx.lineTo(-s * 0.18, 0)
  ctx.lineTo(-s * 0.3, s * 0.3)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}

/** 麦穗（side = -1 左、1 右；h = 高） */
export function drawLaurel(ctx: Ctx, cx: number, cy: number, h: number, side: -1 | 1, color: string): void {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(side, 1)
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineWidth = Math.max(1, h * 0.05)
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.arc(h * 0.55, 0, h * 0.55, Math.PI * 0.62, Math.PI * 1.38)
  ctx.stroke()
  const n = 5
  for (let i = 0; i < n; i += 1) {
    const a = Math.PI * (0.66 + (i / (n - 1)) * 0.68)
    const px = h * 0.55 + Math.cos(a) * h * 0.55
    const py = Math.sin(a) * h * 0.55
    const tilt = a + Math.PI * 0.5
    for (const flip of [-1, 1]) {
      ctx.save()
      ctx.translate(px, py)
      ctx.rotate(tilt + flip * 0.55 + Math.PI)
      ctx.beginPath()
      ctx.ellipse(h * 0.1, 0, h * 0.11, h * 0.045, 0, 0, TAU)
      ctx.fill()
      ctx.restore()
    }
  }
  ctx.restore()
}

/** 三道强调线（从 (x, y) 往 angle 方向散开） */
export function drawBurst(ctx: Ctx, x: number, y: number, s: number, angle: number, color: string, k = 1): void {
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineCap = 'round'
  ctx.lineWidth = s * 0.16
  for (const [da, len] of [[-0.55, 0.78], [0, 1], [0.55, 0.78]]) {
    const a = angle + da
    const r0 = s * 0.25
    const r1 = s * (0.25 + len * 0.75 * k)
    ctx.beginPath()
    ctx.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0)
    ctx.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1)
    ctx.stroke()
  }
  ctx.restore()
}

export function drawPlus(ctx: Ctx, cx: number, cy: number, s: number, color: string): void {
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = s * 0.26
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(cx - s * 0.4, cy)
  ctx.lineTo(cx + s * 0.4, cy)
  ctx.moveTo(cx, cy - s * 0.4)
  ctx.lineTo(cx, cy + s * 0.4)
  ctx.stroke()
  ctx.restore()
}

/** 场记板（s = 宽，angle 倾斜） */
export function drawClapper(ctx: Ctx, cx: number, cy: number, s: number, angle: number, body: string, stripe: string): void {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(angle)
  const w = s
  const h = s * 0.7
  // 板身
  ctx.fillStyle = body
  rrPath(ctx, -w / 2, -h * 0.22, w, h * 0.72, w * 0.08)
  ctx.fill()
  ctx.fillStyle = stripe
  triangle(ctx, w * 0.02, h * 0.14, h * 0.32)
  ctx.fill()
  // 拍杆（斜着翘起来）
  ctx.save()
  ctx.translate(-w / 2, -h * 0.26)
  ctx.rotate(-0.22)
  ctx.fillStyle = body
  rrPath(ctx, 0, -h * 0.22, w, h * 0.22, w * 0.04)
  ctx.fill()
  ctx.save()
  rrPath(ctx, 0, -h * 0.22, w, h * 0.22, w * 0.04)
  ctx.clip()
  ctx.fillStyle = stripe
  for (let i = 0; i < 5; i += 1) {
    ctx.beginPath()
    const x0 = i * w * 0.24 + w * 0.04
    ctx.moveTo(x0, 0)
    ctx.lineTo(x0 + w * 0.12, 0)
    ctx.lineTo(x0 + w * 0.2, -h * 0.22)
    ctx.lineTo(x0 + w * 0.08, -h * 0.22)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
  ctx.restore()
  ctx.restore()
}

/** 一杯咖啡（s = 杯子宽；t 秒，热气飘） */
export function drawCoffee(ctx: Ctx, cx: number, cy: number, s: number, t: number, ambient: boolean): void {
  ctx.save()
  const brown = '#8a5a34'
  // 碟子
  ctx.fillStyle = '#fbf3e8'
  ctx.strokeStyle = '#d7b48c'
  ctx.lineWidth = s * 0.035
  ctx.beginPath()
  ctx.ellipse(cx, cy + s * 0.42, s * 0.62, s * 0.14, 0, 0, TAU)
  ctx.fill()
  ctx.stroke()
  // 把手
  ctx.strokeStyle = '#e9dccb'
  ctx.lineWidth = s * 0.09
  ctx.beginPath()
  ctx.ellipse(cx + s * 0.42, cy + s * 0.1, s * 0.15, s * 0.14, 0, -Math.PI * 0.6, Math.PI * 0.6)
  ctx.stroke()
  // 杯身
  const g = ctx.createLinearGradient(cx - s * 0.4, 0, cx + s * 0.4, 0)
  g.addColorStop(0, '#ffffff')
  g.addColorStop(1, '#eadfce')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.moveTo(cx - s * 0.42, cy - s * 0.12)
  ctx.lineTo(cx + s * 0.42, cy - s * 0.12)
  ctx.quadraticCurveTo(cx + s * 0.38, cy + s * 0.36, cx + s * 0.18, cy + s * 0.4)
  ctx.lineTo(cx - s * 0.18, cy + s * 0.4)
  ctx.quadraticCurveTo(cx - s * 0.38, cy + s * 0.36, cx - s * 0.42, cy - s * 0.12)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = '#d2b48f'
  ctx.lineWidth = s * 0.03
  ctx.stroke()
  // 杯口和咖啡
  ctx.fillStyle = '#f6efe4'
  ctx.beginPath()
  ctx.ellipse(cx, cy - s * 0.12, s * 0.42, s * 0.1, 0, 0, TAU)
  ctx.fill()
  ctx.fillStyle = brown
  ctx.beginPath()
  ctx.ellipse(cx, cy - s * 0.11, s * 0.36, s * 0.075, 0, 0, TAU)
  ctx.fill()
  ctx.fillStyle = 'rgba(255,236,210,0.85)'
  heartPath(ctx, cx, cy - s * 0.115, s * 0.12)
  ctx.fill()
  // 热气
  ctx.strokeStyle = 'rgba(200,170,140,0.55)'
  ctx.lineWidth = s * 0.04
  ctx.lineCap = 'round'
  for (const [dx, ph] of [[-0.12, 0], [0.1, 1.7]]) {
    const off = ambient ? Math.sin(t * 2.2 + ph) * s * 0.03 : 0
    ctx.beginPath()
    ctx.moveTo(cx + s * dx, cy - s * 0.24)
    ctx.bezierCurveTo(cx + s * (dx - 0.08) + off, cy - s * 0.36, cx + s * (dx + 0.08) - off, cy - s * 0.46, cx + s * dx + off, cy - s * 0.58)
    ctx.stroke()
  }
  ctx.restore()
}

/** 游戏手柄（s = 宽） */
export function drawGamepad(ctx: Ctx, cx: number, cy: number, s: number, line: string, t: number, ambient: boolean): void {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(-0.14)
  const w = s
  const h = s * 0.56
  ctx.fillStyle = '#ffffff'
  ctx.strokeStyle = line
  ctx.lineWidth = s * 0.05
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(-w * 0.3, -h * 0.42)
  ctx.lineTo(w * 0.3, -h * 0.42)
  ctx.bezierCurveTo(w * 0.52, -h * 0.42, w * 0.56, h * 0.1, w * 0.5, h * 0.36)
  ctx.bezierCurveTo(w * 0.46, h * 0.56, w * 0.3, h * 0.6, w * 0.2, h * 0.32)
  ctx.lineTo(-w * 0.2, h * 0.32)
  ctx.bezierCurveTo(-w * 0.3, h * 0.6, -w * 0.46, h * 0.56, -w * 0.5, h * 0.36)
  ctx.bezierCurveTo(-w * 0.56, h * 0.1, -w * 0.52, -h * 0.42, -w * 0.3, -h * 0.42)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  // 十字键
  ctx.fillStyle = line
  const k = w * 0.06
  ctx.fillRect(-w * 0.3 - k * 1.5, -k / 2, k * 3, k)
  ctx.fillRect(-w * 0.3 - k / 2, -k * 1.5, k, k * 3)
  // 四个键
  const colors = ['#ff6b8b', '#ffc94a', '#4fd0f0', '#7cd97a']
  const pos: Array<[number, number]> = [[0.3, -0.16], [0.4, 0], [0.3, 0.16], [0.2, 0]]
  pos.forEach(([px, py], i) => {
    const blink = ambient && Math.floor(t * 2.5) % 4 === i ? 1.25 : 1
    ctx.fillStyle = colors[i]
    ctx.beginPath()
    ctx.arc(w * px, h * py * 1.6, w * 0.045 * blink, 0, TAU)
    ctx.fill()
  })
  ctx.restore()
}

/** 带环星球（r = 星球半径） */
export function drawPlanet(ctx: Ctx, cx: number, cy: number, r: number, color: string, ring: string, t: number, ambient: boolean): void {
  ctx.save()
  const tilt = -0.42 + (ambient ? Math.sin(t * 0.9) * 0.05 : 0)
  const ringBack = (): void => {
    ctx.beginPath()
    ctx.ellipse(cx, cy, r * 1.7, r * 0.5, tilt, Math.PI, TAU)
    ctx.stroke()
  }
  const ringFront = (): void => {
    ctx.beginPath()
    ctx.ellipse(cx, cy, r * 1.7, r * 0.5, tilt, 0, Math.PI)
    ctx.stroke()
  }
  ctx.strokeStyle = ring
  ctx.lineWidth = r * 0.16
  ctx.lineCap = 'round'
  ringBack()
  const g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r)
  g.addColorStop(0, shade(color, 0.55))
  g.addColorStop(1, color)
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, TAU)
  ctx.fill()
  ctx.strokeStyle = ring
  ringFront()
  ctx.restore()
}

/** 一截胶片（cx, cy 中心，len 长，w 宽，angle 方向） */
export function drawFilmStrip(ctx: Ctx, cx: number, cy: number, len: number, w: number, angle: number, body: string, edge: string): void {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(angle)
  ctx.fillStyle = body
  ctx.strokeStyle = edge
  ctx.lineWidth = Math.max(1, w * 0.06)
  ctx.beginPath()
  ctx.rect(-len / 2, -w / 2, len, w)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = edge
  const hole = w * 0.16
  const n = Math.max(3, Math.floor(len / (hole * 2.2)))
  for (let i = 0; i < n; i += 1) {
    const x = -len / 2 + (i + 0.5) * (len / n) - hole / 2
    ctx.fillRect(x, -w / 2 + w * 0.08, hole, hole * 0.8)
    ctx.fillRect(x, w / 2 - w * 0.08 - hole * 0.8, hole, hole * 0.8)
  }
  ctx.globalAlpha *= 0.35
  ctx.fillRect(-len * 0.3, -w * 0.22, len * 0.22, w * 0.44)
  ctx.fillRect(len * 0.02, -w * 0.22, len * 0.22, w * 0.44)
  ctx.restore()
}

/** 回形针（len = 长） */
export function drawPaperclip(ctx: Ctx, cx: number, cy: number, len: number, angle: number): void {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(angle)
  ctx.strokeStyle = '#9aa3ad'
  ctx.lineWidth = len * 0.07
  ctx.lineCap = 'round'
  const w = len * 0.3
  ctx.beginPath()
  ctx.moveTo(w * 0.25, len * 0.3)
  ctx.lineTo(w * 0.25, -len * 0.3)
  ctx.arc(0, -len * 0.3, w * 0.25, 0, Math.PI, true)
  ctx.lineTo(-w * 0.25, len * 0.36)
  ctx.arc(w * 0.1, len * 0.36, w * 0.35, Math.PI, 0, true)
  ctx.lineTo(w * 0.45, -len * 0.4)
  ctx.arc(-0.025 * w, -len * 0.4, w * 0.475, 0, Math.PI, true)
  ctx.lineTo(-w * 0.5, len * 0.1)
  ctx.stroke()
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'
  ctx.lineWidth = len * 0.022
  ctx.beginPath()
  ctx.moveTo(w * 0.25, len * 0.2)
  ctx.lineTo(w * 0.25, -len * 0.25)
  ctx.stroke()
  ctx.restore()
}

/** 像素爱心（cell = 一格多大） */
export function drawPixelHeart(ctx: Ctx, x: number, y: number, cell: number, fill: string, line: string): void {
  const map = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...']
  ctx.save()
  ctx.fillStyle = line
  map.forEach((row, j) => {
    for (let i = 0; i < row.length; i += 1) if (row[i] === '#') ctx.fillRect(x + i * cell - cell * 0.18, y + j * cell - cell * 0.18, cell * 1.36, cell * 1.36)
  })
  ctx.fillStyle = fill
  map.forEach((row, j) => {
    for (let i = 0; i < row.length; i += 1) if (row[i] === '#') ctx.fillRect(x + i * cell, y + j * cell, cell, cell)
  })
  ctx.fillStyle = 'rgba(255,255,255,0.6)'
  ctx.fillRect(x + cell, y + cell, cell, cell)
  ctx.restore()
}

/** 竹叶（从 (x, y) 往右下一簇） */
export function drawBamboo(ctx: Ctx, x: number, y: number, s: number, t: number, ambient: boolean): void {
  ctx.save()
  const sway = ambient ? Math.sin(t * 1.3) * 0.04 : 0
  ctx.strokeStyle = 'rgba(52,78,52,0.75)'
  ctx.lineWidth = s * 0.03
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(x - s * 0.1, y - s * 0.1)
  ctx.quadraticCurveTo(x + s * 0.3, y + s * 0.1, x + s * 0.65, y + s * 0.42)
  ctx.stroke()
  const leaves: Array<[number, number, number, number]> = [
    [0.05, 0.0, 0.62, 0.35],
    [0.18, 0.08, 0.7, 1.0],
    [0.32, 0.16, 0.58, 0.15],
    [0.45, 0.26, 0.66, 1.25],
    [0.12, 0.04, 0.5, -0.25],
    [0.55, 0.36, 0.5, 0.7]
  ]
  for (const [px, py, len, ang] of leaves) {
    ctx.save()
    ctx.translate(x + s * px, y + s * py)
    ctx.rotate(ang + sway)
    const g = ctx.createLinearGradient(0, 0, s * len, 0)
    g.addColorStop(0, 'rgba(40,70,44,0.92)')
    g.addColorStop(1, 'rgba(70,110,70,0.55)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.quadraticCurveTo(s * len * 0.4, -s * len * 0.13, s * len, 0)
    ctx.quadraticCurveTo(s * len * 0.4, s * len * 0.11, 0, 0)
    ctx.fill()
    ctx.restore()
  }
  ctx.restore()
}

/** 远山（水墨，画在 box 的右下角） */
export function drawInkHills(ctx: Ctx, box: Box, s: number): void {
  ctx.save()
  const base = box.y + box.h
  const right = box.x + box.w
  const layers: Array<[number, number, number]> = [
    [0.55, 0.34, 0.16],
    [0.38, 0.5, 0.26],
    [0.22, 0.28, 0.4]
  ]
  for (const [startX, peak, a] of layers) {
    const x0 = right - s * (startX + 0.62)
    const g = ctx.createLinearGradient(0, base - s * peak, 0, base)
    g.addColorStop(0, `rgba(40,40,38,${a})`)
    g.addColorStop(1, 'rgba(40,40,38,0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.moveTo(x0, base)
    ctx.bezierCurveTo(x0 + s * 0.14, base - s * peak * 0.4, x0 + s * 0.24, base - s * peak, x0 + s * 0.36, base - s * peak * 0.92)
    ctx.bezierCurveTo(x0 + s * 0.46, base - s * peak * 0.82, x0 + s * 0.52, base - s * peak * 0.5, right, base - s * peak * 0.3)
    ctx.lineTo(right, base)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
}

/** 螺旋装订的一个圈（挂在 x 这条竖边上，y 是圈的中心） */
export function drawSpiralRing(ctx: Ctx, x: number, y: number, s: number): void {
  ctx.save()
  ctx.fillStyle = 'rgba(70,60,40,0.55)'
  ctx.beginPath()
  ctx.ellipse(x + s * 0.55, y, s * 0.16, s * 0.16, 0, 0, TAU)
  ctx.fill()
  const g = ctx.createLinearGradient(x - s * 0.5, y, x + s * 0.6, y)
  g.addColorStop(0, '#8e8f94')
  g.addColorStop(0.5, '#e9eaee')
  g.addColorStop(1, '#a3a5ab')
  ctx.strokeStyle = g
  ctx.lineWidth = s * 0.16
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.ellipse(x, y, s * 0.55, s * 0.3, 0, Math.PI * 0.55, Math.PI * 1.95)
  ctx.stroke()
  ctx.restore()
}
