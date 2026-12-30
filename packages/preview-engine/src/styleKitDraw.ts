/**
 * 风格套件的基础画法：路径、窗口形状、框、底纹、图片取景。主题只换形状和质感，几何由调用方给。
 */
import { fontFamilyOf } from './fontKit'
import { mixColor, rgba } from './motionLib/kit'
import type { KitShape } from './styleKitLayouts'
import type { KitTheme } from './styleKitThemes'

export type Ctx = CanvasRenderingContext2D
export type Box = { x: number; y: number; w: number; h: number }
export type KitImage = CanvasImageSource & { width: number; height: number }

export const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v))
export const c01 = (v: number): number => clamp(v, 0, 1)
export const lerp = (a: number, b: number, k: number): number => a + (b - a) * k
export const easeOut = (x: number): number => 1 - (1 - c01(x)) ** 3
export const easeInOut = (x: number): number => { const t = c01(x); return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2 }
export function easeBack(x: number, s = 1.6): number { const t = c01(x) - 1; return 1 + (s + 1) * t * t * t + s * t * t }
/** 按主题运动性格的入场缓动 */
export function kitEase(th: KitTheme, x: number): number {
  switch (th.motion) {
    case 'bouncy': return easeBack(x, 1.9)
    case 'snappy': return 1 - (1 - c01(x)) ** 5
    case 'mechanic': return c01(x) < 1 ? Math.round(easeOut(x) * 6) / 6 * 0.35 + easeOut(x) * 0.65 : 1
    case 'calm': return easeInOut(x)
    default: return easeOut(x)
  }
}
export const hash = (i: number): number => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s) }
export const font = (th: KitTheme, role: 'title' | 'font' | 'num', size: number, weight?: number): string =>
  `${weight ?? (role === 'font' ? 500 : th.weight)} ${Math.max(4, size).toFixed(1)}px ${fontFamilyOf(role === 'title' ? th.title : role === 'num' ? th.num : th.font)}`
export const inset = (b: Box, d: number): Box => ({ x: b.x + d, y: b.y + d, w: Math.max(1, b.w - 2 * d), h: Math.max(1, b.h - 2 * d) })
export const boxOf = (r: [number, number, number, number], W: number, H: number): Box => ({ x: r[0] * W, y: r[1] * H, w: (r[2] - r[0]) * W, h: (r[3] - r[1]) * H })
/** 墨色 / 底色在深色主题里对调用 */
export const onCard = (th: KitTheme): string => (th.dark ? th.ink : th.ink)

/** 圆角矩形路径，hand > 0 时四角带一点手绘抖动（确定性，按 seed） */
type BubbleTail = { base: number; tip: number; drop: number }

export function roundPath(g: Ctx, b: Box, r: number, hand = 0, seed = 0, tail?: BubbleTail): void {
  const rad = Math.max(0, Math.min(r, tail ? b.w * 0.22 : b.w / 2, b.h / 2))
  const j = (k: number): number => (hash(seed * 7 + k) - 0.5) * hand * Math.min(b.w, b.h) * 0.035
  const x0 = b.x + j(1), y0 = b.y + j(2), x1 = b.x + b.w + j(3), y1 = b.y + j(4)
  const x2 = b.x + b.w + j(5), y2 = b.y + b.h + j(6), x3 = b.x + j(7), y3 = b.y + b.h + j(8)
  g.beginPath()
  g.moveTo(x0 + rad, y0)
  g.lineTo(x1 - rad, y1)
  g.quadraticCurveTo(x1, y1, x1, y1 + rad)
  g.lineTo(x2, y2 - rad)
  g.quadraticCurveTo(x2, y2, x2 - rad, y2)
  if (tail) {
    // Trace the pointer as part of the same silhouette. A second subpath
    // leaves the rectangle's bottom stroke across the mouth of the tail.
    const left = x3 + rad
    const right = x2 - rad
    const heightAt = (x: number) => y3 + (y2 - y3) * (x - left) / Math.max(0.001, right - left)
    const start = Math.max(left, b.x + b.w * tail.base)
    const end = Math.min(right, Math.max(b.x + b.w * 0.3, start + b.w * 0.1))
    g.lineTo(end, heightAt(end))
    g.lineTo(b.x + b.w * tail.tip, b.y + b.h + tail.drop)
    g.lineTo(start, heightAt(start))
  }
  g.lineTo(x3 + rad, y3)
  g.quadraticCurveTo(x3, y3, x3, y3 - rad)
  g.lineTo(x0, y0 + rad)
  g.quadraticCurveTo(x0, y0, x0 + rad, y0)
  g.closePath()
}

/** 窗口形状路径（主题框形状只影响矩形类的圆角和切角） */
export function shapePath(g: Ctx, b: Box, shape: KitShape | undefined, th: KitTheme, unit: number, seed = 0): void {
  const r = th.frame === 'pill' ? Math.min(b.w, b.h) * 0.22 : th.radius * unit
  const s = shape ?? 'rect'
  if (s === 'circle') {
    const d = Math.min(b.w, b.h)
    g.beginPath()
    g.arc(b.x + b.w / 2, b.y + b.h / 2, d / 2, 0, Math.PI * 2)
    g.closePath()
    return
  }
  if (s === 'arch') {
    const rr = b.w / 2
    g.beginPath()
    g.moveTo(b.x, b.y + b.h)
    g.lineTo(b.x, b.y + rr)
    g.arc(b.x + rr, b.y + rr, rr, Math.PI, 0)
    g.lineTo(b.x + b.w, b.y + b.h)
    g.closePath()
    return
  }
  if (s === 'slantR' || s === 'slantL' || s === 'slantD' || s === 'slantU') {
    const sx = unit * 0.11
    const pts: Array<[number, number]> =
      s === 'slantR' ? [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w - sx, b.y + b.h], [b.x, b.y + b.h]]
        : s === 'slantL' ? [[b.x + sx, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]]
          : s === 'slantD' ? [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h - sx * 0.8], [b.x, b.y + b.h]]
            : [[b.x, b.y + sx * 0.8], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]]
    g.beginPath()
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
    g.closePath()
    return
  }
  if (s === 'full') {
    g.beginPath()
    g.rect(b.x, b.y, b.w, b.h)
    return
  }
  if (th.frame === 'cut') {
    const c = Math.min(b.w, b.h) * 0.09
    g.beginPath()
    g.moveTo(b.x + c, b.y); g.lineTo(b.x + b.w, b.y); g.lineTo(b.x + b.w, b.y + b.h - c)
    g.lineTo(b.x + b.w - c, b.y + b.h); g.lineTo(b.x, b.y + b.h); g.lineTo(b.x, b.y + c)
    g.closePath()
    return
  }
  if (th.frame === 'ticket') {
    const n = Math.min(b.w, b.h) * 0.07
    const rad = Math.min(r, b.h * 0.2)
    g.beginPath()
    g.moveTo(b.x + rad, b.y)
    g.lineTo(b.x + b.w - rad, b.y)
    g.quadraticCurveTo(b.x + b.w, b.y, b.x + b.w, b.y + rad)
    g.lineTo(b.x + b.w, b.y + b.h / 2 - n)
    g.arc(b.x + b.w, b.y + b.h / 2, n, -Math.PI / 2, Math.PI / 2, true)
    g.lineTo(b.x + b.w, b.y + b.h - rad)
    g.quadraticCurveTo(b.x + b.w, b.y + b.h, b.x + b.w - rad, b.y + b.h)
    g.lineTo(b.x + rad, b.y + b.h)
    g.quadraticCurveTo(b.x, b.y + b.h, b.x, b.y + b.h - rad)
    g.lineTo(b.x, b.y + b.h / 2 + n)
    g.arc(b.x, b.y + b.h / 2, n, Math.PI / 2, -Math.PI / 2, true)
    g.lineTo(b.x, b.y + rad)
    g.quadraticCurveTo(b.x, b.y, b.x + rad, b.y)
    g.closePath()
    return
  }
  roundPath(g, b, r, th.hand, seed)
}

/** 取景铺满（cover），focusY = 主体在源画面里的高度（0 顶，1 底），zoom ≥ 1 推近 */
export function drawCover(g: Ctx, img: KitImage | null, b: Box, zoom = 1, focusY = 0.42, focusX = 0.5, src?: Box): void {
  if (!img || !img.width || !img.height) {
    g.fillStyle = '#8a8a8a'
    g.fillRect(b.x, b.y, b.w, b.h)
    return
  }
  // src = 源画面里真正有画的那块（口播素材左右 / 上下的黑边去掉）
  const s = src && src.w > 2 && src.h > 2 ? src : { x: 0, y: 0, w: img.width, h: img.height }
  const k = Math.max(b.w / s.w, b.h / s.h) * Math.max(1, zoom)
  const w = s.w * k
  const h = s.h * k
  const x = b.x + clamp(b.w / 2 - focusX * w, b.w - w, 0)
  const y = b.y + clamp(b.h / 2 - focusY * h, b.h - h, 0)
  g.save(); g.beginPath(); g.rect(b.x, b.y, b.w, b.h); g.clip()
  g.drawImage(img, s.x, s.y, s.w, s.h, x, y, w, h)
  g.restore()
}

/**
 * 画一扇窗：投影 → 形状裁切里画内容 → 按主题画框（拍立得白边、胶带、描边、双线、针脚、玻璃边…）。
 * shape full 的窗不画框和投影。
 */
export function drawWindow(g: Ctx, b: Box, shape: KitShape | undefined, th: KitTheme, unit: number, seed: number, content: (inner: Box) => void, tilt = 0): void {
  const full = shape === 'full'
  g.save()
  if (tilt) {
    g.translate(b.x + b.w / 2, b.y + b.h / 2)
    g.rotate((tilt * Math.PI) / 180)
    g.translate(-(b.x + b.w / 2), -(b.y + b.h / 2))
  }
  const polaroid = !full && th.frame === 'polaroid' && (shape ?? 'rect') === 'rect'
  const outer = b
  const innerB = polaroid ? { x: b.x + unit * 0.012, y: b.y + unit * 0.012, w: b.w - unit * 0.024, h: b.h - unit * 0.012 - unit * 0.05 } : b
  if (!full && th.shadow > 0) {
    g.save()
    g.shadowColor = rgba('#000000', 0.16 + th.shadow * 0.22)
    g.shadowBlur = unit * 0.035 * th.shadow
    g.shadowOffsetY = unit * 0.012 * th.shadow
    shapePath(g, outer, shape, th, unit, seed)
    g.fillStyle = polaroid ? th.card : mixColor(th.paper, th.ink, 0.15)
    g.fill()
    g.restore()
  }
  if (polaroid) {
    roundPath(g, outer, unit * 0.006, th.hand, seed)
    g.fillStyle = th.card
    g.fill()
  }
  g.save()
  shapePath(g, innerB, polaroid ? 'rect' : shape, polaroid ? { ...th, frame: 'sharp', radius: 0.003 } : th, unit, seed)
  g.clip()
  content(innerB)
  g.restore()
  if (!full) frameDeco(g, innerB, shape, th, unit, seed)
  g.restore()
}

function frameDeco(g: Ctx, b: Box, shape: KitShape | undefined, th: KitTheme, unit: number, seed: number): void {
  const lw = Math.max(1, th.stroke * unit)
  const stroke = (color: string, w: number, path: () => void): void => { g.strokeStyle = color; g.lineWidth = w; path(); g.stroke() }
  switch (th.frame) {
    case 'thick':
    case 'ink':
      stroke(th.ink, Math.max(lw, unit * 0.006), () => shapePath(g, b, shape, th, unit, seed))
      if (th.frame === 'ink') {
        g.save(); g.globalAlpha = 0.9
        stroke(th.ink, Math.max(lw, unit * 0.004), () => shapePath(g, { ...b, x: b.x + unit * 0.006, y: b.y + unit * 0.006 }, shape, th, unit, seed + 3))
        g.restore()
      }
      break
    case 'double':
      stroke(rgba(th.ink, 0.7), Math.max(1, lw), () => shapePath(g, b, shape, th, unit, seed))
      stroke(rgba(th.accent, 0.55), Math.max(1, lw * 0.7), () => shapePath(g, inset(b, unit * 0.009), shape, th, unit, seed + 1))
      break
    case 'stitch':
      g.save(); g.setLineDash([unit * 0.012, unit * 0.008])
      stroke(rgba(th.accent, 0.85), Math.max(1, unit * 0.0022), () => shapePath(g, inset(b, unit * 0.008), shape, th, unit, seed))
      g.restore()
      break
    case 'glass':
      stroke(rgba('#FFFFFF', th.dark ? 0.28 : 0.6), Math.max(1, unit * 0.0024), () => shapePath(g, b, shape, th, unit, seed))
      break
    case 'tape': {
      if ((shape ?? 'rect') !== 'rect') break
      const tw = Math.min(b.w * 0.3, unit * 0.12), thh = unit * 0.03
      for (const [cx, rot] of [[b.x + b.w * 0.12, -0.5], [b.x + b.w * 0.88, 0.45]] as Array<[number, number]>) {
        g.save(); g.translate(cx, b.y); g.rotate(rot)
        g.fillStyle = rgba(th.accent2, 0.62); g.fillRect(-tw / 2, -thh / 2, tw, thh)
        g.restore()
      }
      break
    }
    case 'cut':
    case 'sharp':
      if (th.stroke > 0) stroke(rgba(th.ink, 0.85), lw, () => shapePath(g, b, shape, th, unit, seed))
      break
    default:
      if (th.stroke > 0) stroke(rgba(th.ink, 0.6), lw, () => shapePath(g, b, shape, th, unit, seed))
  }
}

/** 底纹：先铺底色，再按主题画纹理（都很淡，不抢内容） */
export function drawTexture(g: Ctx, W: number, H: number, th: KitTheme, t: number): void {
  const unit = Math.min(W, H)
  g.fillStyle = th.paper
  g.fillRect(0, 0, W, H)
  const ink = th.dark ? '#FFFFFF' : th.ink
  g.save()
  switch (th.texture) {
    case 'paper':
    case 'noise':
      for (let i = 0; i < 900; i += 1) {
        g.fillStyle = rgba(ink, 0.025 + hash(i) * 0.04)
        g.fillRect(hash(i * 3) * W, hash(i * 5) * H, unit * 0.0018, unit * 0.0018)
      }
      break
    case 'grid': {
      const s = unit * 0.06
      g.strokeStyle = rgba(ink, 0.06); g.lineWidth = 1
      for (let x = s / 2; x < W; x += s) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke() }
      for (let y = s / 2; y < H; y += s) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke() }
      break
    }
    case 'dots': {
      const s = unit * 0.045
      g.fillStyle = rgba(ink, 0.1)
      for (let y = s / 2; y < H; y += s) for (let x = s / 2; x < W; x += s) { g.beginPath(); g.arc(x, y, unit * 0.0025, 0, Math.PI * 2); g.fill() }
      break
    }
    case 'linen':
    case 'cloth': {
      const s = unit * (th.texture === 'cloth' ? 0.008 : 0.006)
      g.strokeStyle = rgba(ink, th.texture === 'cloth' ? 0.05 : 0.035); g.lineWidth = 1
      for (let x = 0; x < W; x += s) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke() }
      for (let y = 0; y < H; y += s * 1.4) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke() }
      break
    }
    case 'halftone': {
      const s = unit * 0.022
      for (let y = 0; y < H * 0.45; y += s) for (let x = W * 0.55; x < W; x += s) {
        const k = c01(((x - W * 0.55) / (W * 0.45)) * (1 - y / (H * 0.45)))
        g.fillStyle = rgba(th.accent, 0.22); g.beginPath(); g.arc(x, y, s * 0.42 * k, 0, Math.PI * 2); g.fill()
      }
      for (let y = H * 0.6; y < H; y += s) for (let x = 0; x < W * 0.4; x += s) {
        const k = c01((1 - x / (W * 0.4)) * ((y - H * 0.6) / (H * 0.4)))
        g.fillStyle = rgba(ink, 0.12); g.beginPath(); g.arc(x, y, s * 0.4 * k, 0, Math.PI * 2); g.fill()
      }
      break
    }
    case 'wash':
    case 'aurora': {
      const n = th.texture === 'aurora' ? 3 : 6
      for (let i = 0; i < n; i += 1) {
        const cx = (hash(i * 11) + (th.texture === 'aurora' ? Math.sin(t * 0.2 + i) * 0.06 : 0)) * W
        const cy = hash(i * 13) * H
        const rr = unit * (0.35 + hash(i * 17) * 0.45)
        const grd = g.createRadialGradient(cx, cy, 0, cx, cy, rr)
        grd.addColorStop(0, rgba(i % 2 ? th.accent2 : th.accent, th.texture === 'aurora' ? 0.32 : 0.14))
        grd.addColorStop(1, rgba(i % 2 ? th.accent2 : th.accent, 0))
        g.fillStyle = grd; g.fillRect(0, 0, W, H)
      }
      break
    }
    case 'stripe': {
      const s = unit * 0.12
      g.fillStyle = rgba(th.accent, th.dark ? 0.07 : 0.06)
      for (let x = -H; x < W; x += s * 2) { g.beginPath(); g.moveTo(x, H); g.lineTo(x + s, H); g.lineTo(x + s + H, 0); g.lineTo(x + H, 0); g.closePath(); g.fill() }
      break
    }
    case 'board': {
      g.strokeStyle = rgba('#FFFFFF', 0.08); g.lineWidth = unit * 0.004
      g.beginPath(); g.arc(W / 2, H / 2, unit * 0.22, 0, Math.PI * 2); g.stroke()
      roundPath(g, inset({ x: 0, y: 0, w: W, h: H }, unit * 0.03), unit * 0.03); g.stroke()
      break
    }
    case 'confetti':
      for (let i = 0; i < 70; i += 1) {
        g.fillStyle = rgba([th.accent, th.accent2, th.card][i % 3] as string, 0.55)
        g.beginPath(); g.arc(hash(i * 7) * W, hash(i * 9) * H, unit * (0.004 + hash(i) * 0.008), 0, Math.PI * 2); g.fill()
      }
      break
    case 'hatch':
      g.strokeStyle = rgba(ink, 0.07); g.lineWidth = 1
      for (let i = 0; i < 160; i += 1) {
        const x = hash(i * 3) * W, y = hash(i * 5) * H, l = unit * (0.015 + hash(i) * 0.025)
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y - l * 0.6); g.stroke()
      }
      break
    case 'folds':
      for (let i = 1; i < 4; i += 1) {
        const x = (W * i) / 4
        const grd = g.createLinearGradient(x - unit * 0.05, 0, x + unit * 0.05, 0)
        grd.addColorStop(0, rgba(ink, 0)); grd.addColorStop(0.5, rgba(ink, 0.06)); grd.addColorStop(1, rgba(ink, 0))
        g.fillStyle = grd; g.fillRect(x - unit * 0.05, 0, unit * 0.1, H)
      }
      break
    case 'shapes':
      g.fillStyle = rgba(th.accent, 0.9); g.beginPath(); g.arc(W * 0.98, H * 0.04, unit * 0.16, 0, Math.PI * 2); g.fill()
      g.fillStyle = rgba(th.accent2, 0.9); g.beginPath(); g.moveTo(0, H); g.lineTo(unit * 0.22, H); g.lineTo(0, H - unit * 0.22); g.closePath(); g.fill()
      break
    default:
  }
  g.restore()
}
