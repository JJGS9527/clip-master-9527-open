/**
 * 卡片式口播装饰风格的画法（预设和几何见 talkCardDecor.ts）。每一块只在自己被允许的地方画：
 * - paintBgPattern：背景花纹（卡片外整块背景；卡片上只画在边框带里，由调用方裁剪）
 * - paintCardBorder：卡片边框（只在卡片边到内框之间的边框带里）
 * - frameInset / paintFrameUnder / paintFrameOver：人像框花纹（照片往里缩 frameInset，花纹画在缩出来的那一圈，不出人像格）
 * - paintGaps：格子间隙的线（只在 gapChannels 算出来的空隙里，幅度不超过空隙的 1/4）
 * - paintFree：空白处的小图形（只在 freeRegions 算出来的空白矩形里，每个图形不出自己的小格）
 */
import type { CardFrame, FaceGeom, Rect } from './talkCardLayout'
import type { GapChannel, TalkBgPattern, TalkBorderStyle, TalkFrameStyle, TalkFreeStyle, TalkGapStyle } from './talkCardDecor'

type Ctx = CanvasRenderingContext2D

/** 主题里装饰要用到的颜色（splitTalkCard.ts 的 Theme 结构上兼容） */
export type DecorPalette = {
  bg: string
  bg2: string
  card: string
  ink: string
  muted: string
  line: string
  accent: string
  box: string
  faceBack: string
  dark: boolean
}

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v))
const clamp01 = (v: number): number => clamp(v, 0, 1)
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
const easeOutCubic = (t: number): number => 1 - (1 - clamp01(t)) ** 3
function easeOutBack(t: number): number {
  const c1 = 1.6
  const p = clamp01(t) - 1
  return 1 + (c1 + 1) * p * p * p + c1 * p * p
}

function mulberry(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function hashStr(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** 颜色（#rgb / #rrggbb）加透明度；不是十六进制的照原样返回 */
function rgba(color: string, a: number): string {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim())
  if (!m) return color
  let hex = m[1]
  if (hex.length === 3) hex = hex.replace(/./g, (c) => c + c)
  const n = Number.parseInt(hex, 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${clamp01(a).toFixed(3)})`
}

/** 装饰用的颜色：预设给的优先，没给用主题的强调色 / 次要色 / 线色 / 底色 */
export function decorColors(colors: readonly string[], pal: DecorPalette): string[] {
  return colors.length ? [...colors] : [pal.accent, pal.muted, pal.line, pal.box]
}
const pickC = (cs: string[], i: number): string => cs[((i % cs.length) + cs.length) % cs.length] ?? '#888888'

// ── 小图形 ───────────────────────────────────────────────────────────

function rrPath(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2))
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

function starPath(ctx: Ctx, cx: number, cy: number, R: number, r: number, n: number, rot = -Math.PI / 2): void {
  ctx.beginPath()
  for (let k = 0; k < n * 2; k += 1) {
    const rad = k % 2 === 0 ? R : r
    const a = rot + (k * Math.PI) / n
    if (k === 0) ctx.moveTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad)
    else ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad)
  }
  ctx.closePath()
}

/** 四角闪光（凹边四角星） */
function sparklePath(ctx: Ctx, cx: number, cy: number, R: number): void {
  const k = R * 0.18
  ctx.beginPath()
  ctx.moveTo(cx, cy - R)
  ctx.quadraticCurveTo(cx + k, cy - k, cx + R, cy)
  ctx.quadraticCurveTo(cx + k, cy + k, cx, cy + R)
  ctx.quadraticCurveTo(cx - k, cy + k, cx - R, cy)
  ctx.quadraticCurveTo(cx - k, cy - k, cx, cy - R)
  ctx.closePath()
}

function heartPath(ctx: Ctx, cx: number, cy: number, s: number): void {
  ctx.beginPath()
  ctx.moveTo(cx, cy + s * 0.75)
  ctx.bezierCurveTo(cx - s * 1.1, cy + s * 0.05, cx - s * 0.75, cy - s * 0.85, cx, cy - s * 0.35)
  ctx.bezierCurveTo(cx + s * 0.75, cy - s * 0.85, cx + s * 1.1, cy + s * 0.05, cx, cy + s * 0.75)
  ctx.closePath()
}

function leafPath(ctx: Ctx, cx: number, cy: number, s: number, rot: number): void {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(rot)
  ctx.beginPath()
  ctx.moveTo(0, -s)
  ctx.quadraticCurveTo(s * 0.62, -s * 0.2, 0, s)
  ctx.quadraticCurveTo(-s * 0.62, -s * 0.2, 0, -s)
  ctx.closePath()
  ctx.restore()
}

function petalPath(ctx: Ctx, cx: number, cy: number, s: number, rot: number): void {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(rot)
  ctx.beginPath()
  ctx.moveTo(0, s * 0.9)
  ctx.bezierCurveTo(-s * 0.75, s * 0.3, -s * 0.5, -s * 0.8, -s * 0.12, -s * 0.9)
  ctx.lineTo(0, -s * 0.62)
  ctx.lineTo(s * 0.12, -s * 0.9)
  ctx.bezierCurveTo(s * 0.5, -s * 0.8, s * 0.75, s * 0.3, 0, s * 0.9)
  ctx.closePath()
  ctx.restore()
}

function flower(ctx: Ctx, cx: number, cy: number, s: number, rot: number, petal: string, core: string): void {
  ctx.save()
  ctx.fillStyle = petal
  for (let k = 0; k < 5; k += 1) {
    const a = rot + (k * Math.PI * 2) / 5
    ctx.beginPath()
    ctx.ellipse(cx + Math.cos(a) * s * 0.52, cy + Math.sin(a) * s * 0.52, s * 0.42, s * 0.3, a, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.beginPath()
  ctx.arc(cx, cy, s * 0.24, 0, Math.PI * 2)
  ctx.fillStyle = core
  ctx.fill()
  ctx.restore()
}

// ── 背景花纹 ─────────────────────────────────────────────────────────

/**
 * 背景花纹画进 (x, y, w, h) 这块（调用方负责裁剪）。strength 乘在所有透明度上：卡片外背景 1，卡片边框带 0.7。
 * 浅色主题用强调色低透明度叠，深色主题提亮。
 */
export function paintBgPattern(ctx: Ctx, x: number, y: number, w: number, h: number, S: number, pattern: TalkBgPattern, pal: DecorPalette, colors: readonly string[], strength = 1): void {
  if (pattern === 'none' || w < 2 || h < 2) return
  const cs = decorColors(colors, pal)
  const A = (a: number): number => clamp01(a * strength * (pal.dark ? 1.15 : 1))
  const rnd = mulberry(hashStr(pattern) ^ Math.round(w) ^ (Math.round(h) << 12))
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  switch (pattern) {
    case 'polka': {
      const step = S * 0.07
      const rad = S * 0.012
      ctx.fillStyle = rgba(pal.dark ? '#ffffff' : cs[0], A(pal.dark ? 0.12 : 0.2))
      for (let row = 0, yy = y; yy < y + h + step; yy += step * 0.866, row += 1) {
        for (let xx = x + (row % 2 ? step / 2 : 0); xx < x + w + step; xx += step) {
          ctx.beginPath()
          ctx.arc(xx, yy, rad, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      break
    }
    case 'stripes':
    case 'rainbow': {
      const band = S * (pattern === 'rainbow' ? 0.04 : 0.032)
      const period = band * 2
      ctx.translate(x + w / 2, y + h / 2)
      ctx.rotate(-Math.PI / 4)
      const R = Math.hypot(w, h)
      let k = 0
      for (let t = -R; t < R; t += period, k += 1) {
        ctx.fillStyle = pattern === 'rainbow' ? rgba(pickC(cs, k), A(0.22)) : rgba(cs[0], A(0.14))
        ctx.fillRect(t, -R, band, R * 2)
      }
      break
    }
    case 'pinstripe': {
      const period = S * 0.04
      ctx.fillStyle = rgba(cs[0], A(0.22))
      for (let xx = x; xx < x + w; xx += period) ctx.fillRect(xx, y, Math.max(1, S * 0.004), h)
      break
    }
    case 'gingham': {
      const band = S * 0.04
      ctx.fillStyle = rgba(cs[0], A(0.12))
      for (let yy = y; yy < y + h; yy += band * 2) ctx.fillRect(x, yy, w, band)
      for (let xx = x; xx < x + w; xx += band * 2) ctx.fillRect(xx, y, band, h)
      break
    }
    case 'confetti': {
      const n = Math.round(((w * h) / (S * S)) * 70)
      for (let i = 0; i < n; i += 1) {
        const cx = x + rnd() * w
        const cy = y + rnd() * h
        const s = S * (0.008 + rnd() * 0.012)
        ctx.save()
        ctx.translate(cx, cy)
        ctx.rotate(rnd() * Math.PI)
        ctx.fillStyle = rgba(pickC(cs, i), A(0.5))
        ctx.strokeStyle = ctx.fillStyle
        const kind = i % 4
        if (kind === 0) ctx.fillRect(-s, -s * 0.4, s * 2, s * 0.8)
        else if (kind === 1) {
          ctx.beginPath()
          ctx.moveTo(0, -s)
          ctx.lineTo(s, s * 0.8)
          ctx.lineTo(-s, s * 0.8)
          ctx.closePath()
          ctx.fill()
        } else if (kind === 2) {
          ctx.beginPath()
          ctx.arc(0, 0, s * 0.7, 0, Math.PI * 2)
          ctx.fill()
        } else {
          ctx.lineWidth = s * 0.45
          ctx.beginPath()
          ctx.moveTo(-s * 1.2, 0)
          ctx.quadraticCurveTo(-s * 0.6, -s, 0, 0)
          ctx.quadraticCurveTo(s * 0.6, s, s * 1.2, 0)
          ctx.stroke()
        }
        ctx.restore()
      }
      break
    }
    case 'waves': {
      const period = S * 0.05
      const amp = S * 0.01
      const len = S * 0.08
      ctx.strokeStyle = rgba(cs[0], A(0.26))
      ctx.lineWidth = Math.max(1, S * 0.004)
      for (let yy = y; yy < y + h + period; yy += period) {
        ctx.beginPath()
        for (let xx = x - len; xx <= x + w + len; xx += S * 0.008) {
          const yy2 = yy + Math.sin(((xx - x) / len) * Math.PI * 2) * amp
          if (xx === x - len) ctx.moveTo(xx, yy2)
          else ctx.lineTo(xx, yy2)
        }
        ctx.stroke()
      }
      break
    }
    case 'stars': {
      const n = Math.round(((w * h) / (S * S)) * 90)
      for (let i = 0; i < n; i += 1) {
        const cx = x + rnd() * w
        const cy = y + rnd() * h
        const big = rnd() > 0.82
        ctx.fillStyle = rgba(big ? cs[0] : pal.dark ? '#ffffff' : cs[1] ?? cs[0], A(big ? 0.75 : 0.45 + rnd() * 0.3))
        if (big) {
          sparklePath(ctx, cx, cy, S * (0.008 + rnd() * 0.008))
          ctx.fill()
        } else {
          ctx.beginPath()
          ctx.arc(cx, cy, S * (0.0015 + rnd() * 0.0025), 0, Math.PI * 2)
          ctx.fill()
        }
      }
      break
    }
    case 'halftone': {
      const step = S * 0.026
      const cx0 = x + w / 2
      const cy0 = y + h / 2
      const maxD = Math.hypot(w / 2, h / 2)
      ctx.fillStyle = rgba(cs[0], A(pal.dark ? 0.16 : 0.2))
      for (let yy = y; yy < y + h + step; yy += step) {
        for (let xx = x; xx < x + w + step; xx += step) {
          const d = Math.hypot(xx - cx0, yy - cy0) / maxD
          const r = step * 0.42 * clamp01(0.15 + d * 0.95)
          ctx.beginPath()
          ctx.arc(xx, yy, r, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      break
    }
    case 'sunburst': {
      const cx0 = x + w / 2
      const cy0 = y + h * 1.05
      const R = Math.hypot(w, h) * 1.2
      const n = 28
      ctx.fillStyle = rgba(cs[0], A(0.12))
      for (let k = 0; k < n; k += 2) {
        const a0 = Math.PI + (k * Math.PI) / n
        const a1 = Math.PI + ((k + 1) * Math.PI) / n
        ctx.beginPath()
        ctx.moveTo(cx0, cy0)
        ctx.lineTo(cx0 + Math.cos(a0) * R, cy0 + Math.sin(a0) * R)
        ctx.lineTo(cx0 + Math.cos(a1) * R, cy0 + Math.sin(a1) * R)
        ctx.closePath()
        ctx.fill()
      }
      break
    }
    case 'chevron': {
      const period = S * 0.06
      const amp = S * 0.025
      ctx.strokeStyle = rgba(cs[0], A(0.16))
      ctx.lineWidth = S * 0.012
      ctx.lineJoin = 'miter'
      for (let yy = y - amp; yy < y + h + period; yy += period) {
        ctx.beginPath()
        let up = true
        for (let xx = x - amp; xx <= x + w + amp; xx += amp) {
          const yy2 = yy + (up ? 0 : amp)
          if (xx === x - amp) ctx.moveTo(xx, yy2)
          else ctx.lineTo(xx, yy2)
          up = !up
        }
        ctx.stroke()
      }
      break
    }
    case 'scales': {
      const R = S * 0.05
      ctx.lineWidth = Math.max(1, S * 0.0028)
      for (let row = 0, yy = y; yy < y + h + R; yy += R * 0.5, row += 1) {
        for (let xx = x + (row % 2 ? R : 0); xx < x + w + R * 2; xx += R * 2) {
          for (let k = 0; k < 3; k += 1) {
            ctx.strokeStyle = rgba(pickC(cs, k === 0 ? 0 : 1), A(k === 0 ? 0.2 : 0.14))
            ctx.beginPath()
            ctx.arc(xx, yy, R * (1 - k * 0.3), Math.PI, Math.PI * 2)
            ctx.stroke()
          }
        }
      }
      break
    }
    case 'hearts':
    case 'petals':
    case 'leaves': {
      const n = Math.round(((w * h) / (S * S)) * 40)
      for (let i = 0; i < n; i += 1) {
        const cx = x + rnd() * w
        const cy = y + rnd() * h
        const s = S * (0.012 + rnd() * 0.012)
        const rot = rnd() * Math.PI * 2
        ctx.fillStyle = rgba(pickC(cs, i), A(pattern === 'leaves' ? 0.3 : 0.32))
        if (pattern === 'hearts') {
          ctx.save()
          ctx.translate(cx, cy)
          ctx.rotate((rot / Math.PI - 1) * 0.4)
          heartPath(ctx, 0, 0, s)
          ctx.fill()
          ctx.restore()
        } else {
          if (pattern === 'petals') petalPath(ctx, cx, cy, s, rot)
          else leafPath(ctx, cx, cy, s * 1.2, rot)
          ctx.fill()
        }
      }
      break
    }
    case 'triangles': {
      const s = S * 0.06
      const hh = s * 0.866
      let k = 0
      for (let yy = y; yy < y + h + hh; yy += hh) {
        for (let xx = x; xx < x + w + s; xx += s, k += 1) {
          const up = (Math.round((xx - x) / s) + Math.round((yy - y) / hh)) % 2 === 0
          ctx.beginPath()
          if (up) {
            ctx.moveTo(xx, yy + hh)
            ctx.lineTo(xx + s / 2, yy)
            ctx.lineTo(xx + s, yy + hh)
          } else {
            ctx.moveTo(xx, yy)
            ctx.lineTo(xx + s, yy)
            ctx.lineTo(xx + s / 2, yy + hh)
          }
          ctx.closePath()
          ctx.fillStyle = rgba(pickC(cs, k % 3), A(up ? 0.1 : 0.05))
          ctx.fill()
        }
      }
      break
    }
    case 'hatch': {
      const period = S * 0.02
      ctx.strokeStyle = rgba(cs[0], A(0.1))
      ctx.lineWidth = Math.max(1, S * 0.0018)
      ctx.beginPath()
      for (let t = -h; t < w; t += period) {
        ctx.moveTo(x + t, y + h)
        ctx.lineTo(x + t + h, y)
      }
      ctx.stroke()
      break
    }
    case 'inkwash': {
      for (let i = 0; i < 7; i += 1) {
        const cx = x + rnd() * w
        const cy = y + rnd() * h
        const R = S * (0.12 + rnd() * 0.25)
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R)
        g.addColorStop(0, rgba(cs[0], A(0.1 + rnd() * 0.06)))
        g.addColorStop(0.6, rgba(cs[0], A(0.04)))
        g.addColorStop(1, rgba(cs[0], 0))
        ctx.fillStyle = g
        ctx.fillRect(cx - R, cy - R, R * 2, R * 2)
      }
      // 远山：底下两层淡墨山影
      for (let layer = 0; layer < 2; layer += 1) {
        ctx.fillStyle = rgba(cs[0], A(layer ? 0.08 : 0.05))
        ctx.beginPath()
        ctx.moveTo(x, y + h)
        const base = y + h * (0.86 + layer * 0.06)
        for (let xx = x; xx <= x + w; xx += S * 0.02) ctx.lineTo(xx, base - Math.abs(Math.sin((xx - x) / (S * (0.18 + layer * 0.07)) + layer)) * S * (0.07 + layer * 0.03))
        ctx.lineTo(x + w, y + h)
        ctx.closePath()
        ctx.fill()
      }
      break
    }
    case 'neongrid': {
      const horizon = y + h * 0.55
      const cx0 = x + w / 2
      ctx.strokeStyle = rgba(cs[0], A(0.28))
      ctx.lineWidth = Math.max(1, S * 0.0022)
      ctx.beginPath()
      for (let k = -14; k <= 14; k += 1) {
        ctx.moveTo(cx0 + k * S * 0.02, horizon)
        ctx.lineTo(cx0 + k * S * 0.2, y + h)
      }
      for (let k = 0; k < 12; k += 1) {
        const t = (k / 12) ** 2
        const yy = lerp(horizon, y + h, t)
        ctx.moveTo(x, yy)
        ctx.lineTo(x + w, yy)
      }
      ctx.stroke()
      ctx.strokeStyle = rgba(cs[1] ?? cs[0], A(0.14))
      ctx.beginPath()
      for (let yy = y; yy < horizon; yy += S * 0.06) {
        ctx.moveTo(x, yy)
        ctx.lineTo(x + w, yy)
      }
      ctx.stroke()
      break
    }
    case 'bubbles': {
      const n = Math.round(((w * h) / (S * S)) * 22)
      for (let i = 0; i < n; i += 1) {
        const cx = x + rnd() * w
        const cy = y + rnd() * h
        const r = S * (0.01 + rnd() * 0.035)
        ctx.beginPath()
        ctx.arc(cx, cy, r, 0, Math.PI * 2)
        if (i % 3 === 0) {
          ctx.fillStyle = rgba(pickC(cs, i), A(0.16))
          ctx.fill()
        } else {
          ctx.lineWidth = Math.max(1, S * 0.003)
          ctx.strokeStyle = rgba(pickC(cs, i), A(0.3))
          ctx.stroke()
        }
      }
      break
    }
    case 'marine': {
      const band = S * 0.03
      ctx.fillStyle = rgba(pal.dark ? '#ffffff' : cs[0], A(pal.dark ? 0.07 : 0.14))
      for (let yy = y; yy < y + h; yy += band * 2) ctx.fillRect(x, yy, w, band)
      break
    }
    case 'cross': {
      const step = S * 0.06
      const arm = S * 0.008
      ctx.strokeStyle = rgba(cs[0], A(0.3))
      ctx.lineWidth = Math.max(1, S * 0.0026)
      ctx.beginPath()
      for (let row = 0, yy = y; yy < y + h + step; yy += step, row += 1) {
        for (let xx = x + (row % 2 ? step / 2 : 0); xx < x + w + step; xx += step) {
          ctx.moveTo(xx - arm, yy)
          ctx.lineTo(xx + arm, yy)
          ctx.moveTo(xx, yy - arm)
          ctx.lineTo(xx, yy + arm)
        }
      }
      ctx.stroke()
      break
    }
    case 'spark': {
      // 通用版（别的装饰风格单项选了它 / 卡片边框带）：左上角红色放射线 + 右下角蓝色放射线 + 撒像素方块；海报版的整张背景在 splitTalkCardPoster.ts
      const rays = (cx: number, cy: number, col: string, n: number): void => {
        const R = Math.hypot(w, h)
        ctx.fillStyle = rgba(col, A(0.22))
        for (let k = 0; k < n; k += 1) {
          const a0 = (k / n) * Math.PI * 2
          const a1 = a0 + (Math.PI / n) * 0.55
          ctx.beginPath()
          ctx.moveTo(cx, cy)
          ctx.lineTo(cx + Math.cos(a0) * R, cy + Math.sin(a0) * R)
          ctx.lineTo(cx + Math.cos(a1) * R, cy + Math.sin(a1) * R)
          ctx.closePath()
          ctx.fill()
        }
      }
      rays(x, y, cs[0], 28)
      rays(x + w, y + h, cs[1] ?? cs[0], 22)
      const px = S * 0.014
      for (let k = 0; k < 40; k += 1) {
        ctx.fillStyle = rgba(pickC(cs, k % 3), A(0.5))
        ctx.fillRect(x + rnd() * w, y + rnd() * h, px, px)
      }
      break
    }
  }
  ctx.restore()
}

// ── 卡片边框（只在卡片边到内框之间的那一圈） ─────────────────────────────

/** 圆角矩形一圈上等距的点（边框圆点 / 花边用） */
function rrPoints(r: Rect, rad: number, step: number): Array<{ x: number; y: number; a: number }> {
  const rr = Math.min(rad, r.w / 2, r.h / 2)
  const segs: Array<{ len: number; at: (t: number) => { x: number; y: number; a: number } }> = []
  const line = (x0: number, y0: number, x1: number, y1: number): void => {
    const len = Math.hypot(x1 - x0, y1 - y0)
    const a = Math.atan2(y1 - y0, x1 - x0)
    segs.push({ len, at: (t) => ({ x: lerp(x0, x1, t), y: lerp(y0, y1, t), a }) })
  }
  const arc = (cx: number, cy: number, a0: number): void => {
    segs.push({ len: (rr * Math.PI) / 2, at: (t) => ({ x: cx + Math.cos(a0 + (t * Math.PI) / 2) * rr, y: cy + Math.sin(a0 + (t * Math.PI) / 2) * rr, a: a0 + (t * Math.PI) / 2 + Math.PI / 2 }) })
  }
  line(r.x + rr, r.y, r.x + r.w - rr, r.y)
  arc(r.x + r.w - rr, r.y + rr, -Math.PI / 2)
  line(r.x + r.w, r.y + rr, r.x + r.w, r.y + r.h - rr)
  arc(r.x + r.w - rr, r.y + r.h - rr, 0)
  line(r.x + r.w - rr, r.y + r.h, r.x + rr, r.y + r.h)
  arc(r.x + rr, r.y + r.h - rr, Math.PI / 2)
  line(r.x, r.y + r.h - rr, r.x, r.y + rr)
  arc(r.x + rr, r.y + rr, Math.PI)
  const total = segs.reduce((s, g) => s + g.len, 0)
  const n = Math.max(4, Math.round(total / step))
  const out: Array<{ x: number; y: number; a: number }> = []
  for (let i = 0; i < n; i += 1) {
    let d = (i / n) * total
    for (const g of segs) {
      if (d <= g.len || g === segs[segs.length - 1]) {
        out.push(g.at(g.len ? clamp01(d / g.len) : 0))
        break
      }
      d -= g.len
    }
  }
  return out
}

/**
 * 卡片边框，画在卡片边框带的中线上（卡片边往里 band/2，band = 卡片边到内框的距离）。
 * 票根打孔的半圆缺口贴着卡片左右边，用背景色画（看起来是打掉了一块）。
 */
export function paintCardBorder(ctx: Ctx, fr: CardFrame, style: TalkBorderStyle, pal: DecorPalette, colors: readonly string[]): void {
  if (style === 'none') return
  const cs = decorColors(colors, pal)
  const S = fr.S
  const band = fr.inner.x - fr.card.x
  const inset = band * 0.42
  const r: Rect = { x: fr.card.x + inset, y: fr.card.y + inset, w: fr.card.w - 2 * inset, h: fr.card.h - 2 * inset }
  const rad = Math.max(0, fr.radius - inset * 0.7)
  const c0 = cs[0]
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  switch (style) {
    case 'line':
    case 'dashed':
    case 'stitch': {
      rrPath(ctx, r.x, r.y, r.w, r.h, rad)
      ctx.lineWidth = Math.max(1, S * (style === 'stitch' ? 0.0032 : 0.0022))
      ctx.strokeStyle = rgba(c0, style === 'line' ? 0.45 : 0.6)
      if (style === 'dashed') ctx.setLineDash([S * 0.014, S * 0.01])
      if (style === 'stitch') ctx.setLineDash([S * 0.009, S * 0.008])
      ctx.stroke()
      break
    }
    case 'double': {
      for (const [d, lw, a] of [
        [-band * 0.12, 0.0026, 0.55],
        [band * 0.12, 0.0013, 0.4]
      ] as Array<[number, number, number]>) {
        rrPath(ctx, r.x + d, r.y + d, r.w - 2 * d, r.h - 2 * d, Math.max(0, rad - d))
        ctx.lineWidth = Math.max(1, S * lw)
        ctx.strokeStyle = rgba(c0, a)
        ctx.stroke()
      }
      break
    }
    case 'dots': {
      const pts = rrPoints(r, rad, S * 0.022)
      pts.forEach((p, i) => {
        ctx.beginPath()
        ctx.arc(p.x, p.y, S * 0.0038, 0, Math.PI * 2)
        ctx.fillStyle = rgba(pickC(cs, i % 2), 0.7)
        ctx.fill()
      })
      break
    }
    case 'scallop': {
      const pts = rrPoints({ x: fr.inner.x - band * 0.25, y: fr.inner.y - band * 0.25, w: fr.inner.w + band * 0.5, h: fr.inner.h + band * 0.5 }, rad, S * 0.026)
      ctx.fillStyle = rgba(cs[1] ?? c0, 0.55)
      for (const p of pts) {
        ctx.beginPath()
        ctx.arc(p.x, p.y, S * 0.012, 0, Math.PI * 2)
        ctx.fill()
      }
      // 花边里一圈小孔
      ctx.fillStyle = rgba(pal.card, 0.95)
      for (const p of pts) {
        ctx.beginPath()
        ctx.arc(p.x, p.y, S * 0.0035, 0, Math.PI * 2)
        ctx.fill()
      }
      break
    }
    case 'corners': {
      const arm = S * 0.07
      ctx.strokeStyle = rgba(c0, 0.7)
      ctx.lineWidth = Math.max(1.5, S * 0.003)
      const corners: Array<[number, number, number, number]> = [
        [r.x, r.y, 1, 1],
        [r.x + r.w, r.y, -1, 1],
        [r.x + r.w, r.y + r.h, -1, -1],
        [r.x, r.y + r.h, 1, -1]
      ]
      for (const [cx, cy, sx, sy] of corners) {
        ctx.beginPath()
        ctx.moveTo(cx + sx * arm, cy)
        ctx.lineTo(cx, cy)
        ctx.lineTo(cx, cy + sy * arm)
        ctx.stroke()
        ctx.beginPath()
        ctx.moveTo(cx + sx * arm * 0.55, cy + sy * band * 0.22)
        ctx.lineTo(cx + sx * band * 0.22, cy + sy * band * 0.22)
        ctx.lineTo(cx + sx * band * 0.22, cy + sy * arm * 0.55)
        ctx.lineWidth = Math.max(1, S * 0.0016)
        ctx.stroke()
        ctx.lineWidth = Math.max(1.5, S * 0.003)
        // 角上一颗菱形
        const d = S * 0.006
        ctx.beginPath()
        ctx.moveTo(cx + sx * arm + sx * d * 1.8, cy)
        ctx.lineTo(cx + sx * arm + sx * d * 0.6, cy - d)
        ctx.lineTo(cx + sx * arm - sx * d * 0.6, cy)
        ctx.lineTo(cx + sx * arm + sx * d * 0.6, cy + d)
        ctx.closePath()
        ctx.fillStyle = rgba(c0, 0.8)
        ctx.fill()
      }
      break
    }
    case 'ticket': {
      // 上下两排打孔点 + 左右边上两个半圆缺口
      ctx.fillStyle = rgba(c0, 0.45)
      for (const yy of [r.y, r.y + r.h]) {
        for (let xx = r.x + rad; xx <= r.x + r.w - rad; xx += S * 0.022) {
          ctx.beginPath()
          ctx.arc(xx, yy, S * 0.0034, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      const nr = band * 0.62
      for (const cx of [fr.card.x, fr.card.x + fr.card.w]) {
        for (const cy of [fr.card.y + fr.card.h * 0.3, fr.card.y + fr.card.h * 0.7]) {
          ctx.beginPath()
          ctx.arc(cx, cy, nr, 0, Math.PI * 2)
          ctx.fillStyle = pal.bg2
          ctx.fill()
          ctx.lineWidth = Math.max(1, S * 0.0016)
          ctx.strokeStyle = rgba(pal.dark ? '#ffffff' : '#000000', 0.08)
          ctx.stroke()
        }
      }
      break
    }
    case 'film': {
      // 上下边框带各一条黑胶片，上面一排透光孔
      const h = band * 0.72
      for (const yy of [fr.card.y + (band - h) / 2, fr.card.y + fr.card.h - band + (band - h) / 2]) {
        rrPath(ctx, fr.card.x + band * 0.3, yy, fr.card.w - band * 0.6, h, h * 0.18)
        ctx.fillStyle = 'rgba(16,16,20,0.92)'
        ctx.fill()
        ctx.fillStyle = 'rgba(242,239,232,0.85)'
        const hw = S * 0.016
        const hh = h * 0.36
        for (let xx = fr.card.x + band * 0.8; xx < fr.card.x + fr.card.w - band * 0.8 - hw; xx += hw * 2.1) {
          rrPath(ctx, xx, yy + (h - hh) / 2, hw, hh, hh * 0.25)
          ctx.fill()
        }
      }
      break
    }
  }
  ctx.restore()
}

// ── 人像框花纹（全在人像格里：照片往里缩 frameInset，花纹在缩出来的那一圈） ──

/** 这种人像框要把照片往里缩多少（短边比例 × S） */
export function frameInset(style: TalkFrameStyle, S: number): number {
  const k: Record<TalkFrameStyle, number> = {
    none: 0,
    line: 0.012,
    double: 0.022,
    dashed: 0.016,
    dots: 0.02,
    scallop: 0.024,
    stitch: 0.02,
    ring: 0.02,
    offset: 0.026,
    tape: 0.016,
    film: 0.04,
    bracket: 0.03,
    neon: 0.02,
    brush: 0.02
  }
  return S * k[style]
}

/** 这几种人像框的那一圈是实心的（照片外面先铺一圈颜色，投影跟着外圈） */
export function frameHasBand(style: TalkFrameStyle): boolean {
  return style === 'stitch' || style === 'ring' || style === 'tape' || style === 'film'
}

export function insetFace(g: FaceGeom, d: number): FaceGeom {
  const w = Math.max(4, g.w - 2 * d)
  const h = Math.max(4, g.h - 2 * d)
  const c = (i: number): { rx: number; ry: number } => ({ rx: clamp(g.r[i].rx - d, 0, w / 2), ry: clamp(g.r[i].ry - d, 0, h / 2) })
  return { ...g, x: g.x + (g.w - w) / 2, y: g.y + (g.h - h) / 2, w, h, r: [c(0), c(1), c(2), c(3)] }
}

export function shiftFace(g: FaceGeom, dx: number, dy: number): FaceGeom {
  return { ...g, x: g.x + dx, y: g.y + dy }
}

export function facePath(ctx: Ctx, g: FaceGeom, begin = true): void {
  const cr = (i: number): { rx: number; ry: number } => ({ rx: clamp(g.r[i].rx, 0, g.w / 2), ry: clamp(g.r[i].ry, 0, g.h / 2) })
  const tl = cr(0)
  const tr = cr(1)
  const br = cr(2)
  const bl = cr(3)
  if (begin) ctx.beginPath()
  ctx.moveTo(g.x + tl.rx, g.y)
  ctx.lineTo(g.x + g.w - tr.rx, g.y)
  ctx.ellipse(g.x + g.w - tr.rx, g.y + tr.ry, Math.max(0.01, tr.rx), Math.max(0.01, tr.ry), 0, -Math.PI / 2, 0)
  ctx.lineTo(g.x + g.w, g.y + g.h - br.ry)
  ctx.ellipse(g.x + g.w - br.rx, g.y + g.h - br.ry, Math.max(0.01, br.rx), Math.max(0.01, br.ry), 0, 0, Math.PI / 2)
  ctx.lineTo(g.x + bl.rx, g.y + g.h)
  ctx.ellipse(g.x + bl.rx, g.y + g.h - bl.ry, Math.max(0.01, bl.rx), Math.max(0.01, bl.ry), 0, Math.PI / 2, Math.PI)
  ctx.lineTo(g.x, g.y + tl.ry)
  ctx.ellipse(g.x + tl.rx, g.y + tl.ry, Math.max(0.01, tl.rx), Math.max(0.01, tl.ry), 0, Math.PI, Math.PI * 1.5)
  ctx.closePath()
}

/** 人像形状一圈上等距的点（a = 切线方向） */
function facePoints(g: FaceGeom, step: number): Array<{ x: number; y: number; a: number }> {
  const poly: Array<[number, number]> = []
  const cr = (i: number): { rx: number; ry: number } => ({ rx: clamp(g.r[i].rx, 0, g.w / 2), ry: clamp(g.r[i].ry, 0, g.h / 2) })
  const corner = (cx: number, cy: number, c: { rx: number; ry: number }, a0: number): void => {
    for (let k = 0; k <= 16; k += 1) {
      const a = a0 + (k / 16) * (Math.PI / 2)
      poly.push([cx + Math.cos(a) * c.rx, cy + Math.sin(a) * c.ry])
    }
  }
  const tl = cr(0)
  const tr = cr(1)
  const br = cr(2)
  const bl = cr(3)
  corner(g.x + g.w - tr.rx, g.y + tr.ry, tr, -Math.PI / 2)
  corner(g.x + g.w - br.rx, g.y + g.h - br.ry, br, 0)
  corner(g.x + bl.rx, g.y + g.h - bl.ry, bl, Math.PI / 2)
  corner(g.x + tl.rx, g.y + tl.ry, tl, Math.PI)
  poly.push(poly[0])
  const lens: number[] = [0]
  for (let i = 1; i < poly.length; i += 1) lens.push(lens[i - 1] + Math.hypot(poly[i][0] - poly[i - 1][0], poly[i][1] - poly[i - 1][1]))
  const total = lens[lens.length - 1]
  const n = Math.max(6, Math.round(total / step))
  const out: Array<{ x: number; y: number; a: number }> = []
  let j = 1
  for (let i = 0; i < n; i += 1) {
    const d = (i / n) * total
    while (j < lens.length - 1 && lens[j] < d) j += 1
    const t = (d - lens[j - 1]) / Math.max(1e-6, lens[j] - lens[j - 1])
    const [x0, y0] = poly[j - 1]
    const [x1, y1] = poly[j]
    out.push({ x: lerp(x0, x1, t), y: lerp(y0, y1, t), a: Math.atan2(y1 - y0, x1 - x0) })
  }
  return out
}

const bboxOf = (g: FaceGeom): Rect => ({ x: g.x, y: g.y, w: g.w, h: g.h })

/** 照片下面：实心的那一圈 / 错位色块 / 花边的半圆（outer = 人像形状，photo = 缩进去的照片形状） */
export function paintFrameUnder(ctx: Ctx, outer: FaceGeom, photo: FaceGeom, style: TalkFrameStyle, pal: DecorPalette, colors: readonly string[], S: number, block?: FaceGeom): void {
  const cs = decorColors(colors, pal)
  ctx.save()
  switch (style) {
    case 'stitch':
      facePath(ctx, outer)
      ctx.fillStyle = rgba(cs[1] ?? cs[0], 0.55)
      ctx.fill()
      break
    case 'ring':
      facePath(ctx, outer)
      ctx.fillStyle = cs[0]
      ctx.fill()
      break
    case 'tape':
      facePath(ctx, outer)
      ctx.fillStyle = pal.dark ? '#f2efe8' : '#ffffff'
      ctx.fill()
      break
    case 'film':
      facePath(ctx, outer)
      ctx.fillStyle = '#141418'
      ctx.fill()
      break
    case 'offset':
      if (block) {
        facePath(ctx, block)
        ctx.fillStyle = cs[0]
        ctx.fill()
        ctx.lineWidth = Math.max(1.5, S * 0.004)
        ctx.strokeStyle = pal.dark ? '#ffffff' : '#1c1c1e'
        ctx.stroke()
      }
      break
    case 'scallop': {
      const mid = insetFace(outer, (outer.w - photo.w) / 2 * 0.52)
      const rad = (outer.w - photo.w) / 2 * 0.48
      const pts = facePoints(mid, rad * 1.7)
      ctx.fillStyle = rgba(cs[1] ?? cs[0], 0.85)
      for (const p of pts) {
        ctx.beginPath()
        ctx.arc(p.x, p.y, rad, 0, Math.PI * 2)
        ctx.fill()
      }
      break
    }
    default:
      break
  }
  ctx.restore()
}

/** 照片上面：线框 / 虚线 / 圆点 / 缝线 / 胶带 / 胶片孔 / 取景框角标 / 霓虹 / 毛笔圈 */
export function paintFrameOver(ctx: Ctx, outer: FaceGeom, photo: FaceGeom, style: TalkFrameStyle, pal: DecorPalette, colors: readonly string[], S: number, block?: FaceGeom): void {
  if (style === 'none') return
  const cs = decorColors(colors, pal)
  const band = Math.max(1, Math.min(outer.w - photo.w, outer.h - photo.h) / 2)
  const mid = insetFace(outer, band / 2)
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  switch (style) {
    case 'line':
      facePath(ctx, mid)
      ctx.lineWidth = Math.max(1.5, S * 0.003)
      ctx.strokeStyle = cs[0]
      ctx.stroke()
      break
    case 'double':
      facePath(ctx, insetFace(outer, band * 0.18))
      ctx.lineWidth = Math.max(1.5, S * 0.0028)
      ctx.strokeStyle = cs[0]
      ctx.stroke()
      facePath(ctx, insetFace(outer, band * 0.72))
      ctx.lineWidth = Math.max(1, S * 0.0015)
      ctx.strokeStyle = rgba(cs[0], 0.7)
      ctx.stroke()
      break
    case 'dashed':
      facePath(ctx, mid)
      ctx.setLineDash([S * 0.016, S * 0.011])
      ctx.lineWidth = Math.max(1.5, S * 0.0042)
      ctx.strokeStyle = cs[0]
      ctx.stroke()
      break
    case 'dots': {
      const pts = facePoints(mid, S * 0.026)
      const r = Math.min(band * 0.32, S * 0.0058)
      pts.forEach((p, i) => {
        ctx.beginPath()
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2)
        ctx.fillStyle = pickC(cs, i % Math.min(cs.length, 3))
        ctx.fill()
      })
      break
    }
    case 'scallop':
      facePath(ctx, photo)
      ctx.lineWidth = Math.max(1.5, S * 0.003)
      ctx.strokeStyle = pal.dark ? 'rgba(255,255,255,0.6)' : '#ffffff'
      ctx.stroke()
      break
    case 'stitch':
      facePath(ctx, mid)
      ctx.setLineDash([S * 0.009, S * 0.008])
      ctx.lineWidth = Math.max(1.5, S * 0.0034)
      ctx.strokeStyle = cs[0]
      ctx.stroke()
      break
    case 'ring':
      facePath(ctx, photo)
      ctx.lineWidth = Math.max(1.5, S * 0.003)
      ctx.strokeStyle = '#ffffff'
      ctx.stroke()
      break
    case 'offset':
      facePath(ctx, photo)
      ctx.lineWidth = Math.max(1.5, S * 0.004)
      ctx.strokeStyle = pal.dark ? '#ffffff' : '#1c1c1e'
      ctx.stroke()
      void block
      break
    case 'tape': {
      // 左上 / 右上两条纸胶带，整条都在人像形状的外接框里
      const box = bboxOf(outer)
      const L = Math.min(box.w, box.h) * 0.34
      const T = Math.min(S * 0.034, L * 0.32)
      for (const side of [-1, 1]) {
        const ang = side * 0.62
        const ex = (L * Math.abs(Math.cos(ang)) + T * Math.abs(Math.sin(ang))) / 2
        const ey = (L * Math.abs(Math.sin(ang)) + T * Math.abs(Math.cos(ang))) / 2
        const cx = side < 0 ? box.x + ex + 1 : box.x + box.w - ex - 1
        const cy = box.y + ey + 1
        ctx.save()
        ctx.translate(cx, cy)
        ctx.rotate(ang * -1)
        ctx.fillStyle = rgba(pickC(cs, side < 0 ? 0 : 1), 0.82)
        ctx.fillRect(-L / 2, -T / 2, L, T)
        ctx.fillStyle = 'rgba(255,255,255,0.32)'
        for (let xx = -L / 2; xx < L / 2; xx += T * 0.7) ctx.fillRect(xx, -T / 2, T * 0.28, T)
        ctx.restore()
      }
      facePath(ctx, photo)
      ctx.lineWidth = Math.max(1, S * 0.0015)
      ctx.strokeStyle = 'rgba(0,0,0,0.12)'
      ctx.stroke()
      break
    }
    case 'film': {
      const pts = facePoints(mid, S * 0.03)
      const hw = Math.min(band * 0.42, S * 0.012)
      const hh = Math.min(band * 0.3, S * 0.009)
      ctx.fillStyle = 'rgba(242,239,232,0.9)'
      for (const p of pts) {
        ctx.save()
        ctx.translate(p.x, p.y)
        ctx.rotate(p.a)
        rrPath(ctx, -hw / 2, -hh / 2, hw, hh, hh * 0.3)
        ctx.fill()
        ctx.restore()
      }
      break
    }
    case 'bracket': {
      const box = insetFace(outer, S * 0.006)
      const arm = Math.min(box.w, box.h) * 0.16
      ctx.lineCap = 'square'
      ctx.lineWidth = Math.max(2, Math.min(band * 0.3, S * 0.005))
      ctx.strokeStyle = cs[0]
      const corners: Array<[number, number, number, number]> = [
        [box.x, box.y, 1, 1],
        [box.x + box.w, box.y, -1, 1],
        [box.x + box.w, box.y + box.h, -1, -1],
        [box.x, box.y + box.h, 1, -1]
      ]
      for (const [cx, cy, sx, sy] of corners) {
        ctx.beginPath()
        ctx.moveTo(cx + sx * arm, cy)
        ctx.lineTo(cx, cy)
        ctx.lineTo(cx, cy + sy * arm)
        ctx.stroke()
      }
      // 左上一个红色录制点
      ctx.beginPath()
      ctx.arc(box.x + arm * 0.62, box.y + band * 0.5 + S * 0.002, Math.min(band * 0.22, S * 0.006), 0, Math.PI * 2)
      ctx.fillStyle = pickC(cs, 0)
      ctx.fill()
      break
    }
    case 'neon': {
      const c0 = cs[0]
      for (const [lw, a] of [
        [Math.min(band * 0.9, S * 0.016), 0.14],
        [Math.min(band * 0.55, S * 0.009), 0.3],
        [Math.min(band * 0.25, S * 0.0042), 1]
      ] as Array<[number, number]>) {
        facePath(ctx, mid)
        ctx.lineWidth = lw
        ctx.strokeStyle = rgba(c0, a)
        ctx.stroke()
      }
      facePath(ctx, mid)
      ctx.lineWidth = Math.max(1, S * 0.0014)
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'
      ctx.stroke()
      break
    }
    case 'brush': {
      const pts = facePoints(mid, S * 0.008)
      for (const [amp, lw, a, ph] of [
        [band * 0.22, S * 0.005, 0.85, 0],
        [band * 0.18, S * 0.0028, 0.5, 2.1]
      ] as Array<[number, number, number, number]>) {
        ctx.beginPath()
        pts.forEach((p, i) => {
          const t = i / pts.length
          const off = Math.sin(t * Math.PI * 14 + ph) * amp * 0.5 + Math.sin(t * Math.PI * 5 + ph * 2) * amp * 0.5
          const nx = Math.cos(p.a - Math.PI / 2)
          const ny = Math.sin(p.a - Math.PI / 2)
          const x = p.x + nx * off
          const y = p.y + ny * off
          if (i === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        })
        ctx.lineWidth = lw
        ctx.strokeStyle = rgba(cs[0], a)
        ctx.stroke()
      }
      // 一角朱砂红小印
      const box = bboxOf(outer)
      const s = Math.min(band * 0.9, S * 0.02)
      rrPath(ctx, box.x + box.w - s - band * 0.05, box.y + box.h - s - band * 0.05, s, s, s * 0.12)
      ctx.fillStyle = rgba(pickC(cs, 1), 0.85)
      ctx.fill()
      break
    }
  }
  ctx.restore()
}

// ── 格子间隙的线 ─────────────────────────────────────────────────────

/** prog 0..1：从中间往两头长出来 */
export function paintGaps(ctx: Ctx, channels: GapChannel[], style: TalkGapStyle, pal: DecorPalette, colors: readonly string[], S: number, prog: number): void {
  if (style === 'none' || prog <= 0 || !channels.length) return
  const cs = decorColors(colors, pal)
  const p = easeOutCubic(prog)
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const ch of channels) {
    const horiz = ch.dir === 'h'
    const thick = horiz ? ch.h : ch.w
    const len0 = horiz ? ch.w : ch.h
    const margin = Math.min(S * 0.03, len0 * 0.12)
    const len = (len0 - margin * 2) * p
    if (len < S * 0.03) continue
    const c = horiz ? { x: ch.x + ch.w / 2, y: ch.y + ch.h / 2 } : { x: ch.x + ch.w / 2, y: ch.y + ch.h / 2 }
    const at = (u: number, off: number): [number, number] => (horiz ? [c.x - len / 2 + u * len, c.y + off] : [c.x + off, c.y - len / 2 + u * len])
    const amp = Math.min(thick * 0.24, S * 0.008)
    const lw = Math.max(1, Math.min(thick * 0.1, S * 0.0026))
    ctx.strokeStyle = rgba(cs[0], 0.55)
    ctx.fillStyle = rgba(cs[0], 0.6)
    ctx.lineWidth = lw
    ctx.setLineDash([])
    const poly = (f: (u: number) => number, n: number): void => {
      ctx.beginPath()
      for (let i = 0; i <= n; i += 1) {
        const [x, y] = at(i / n, f(i / n))
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.stroke()
    }
    switch (style) {
      case 'line':
        poly(() => 0, 1)
        break
      case 'dash':
        ctx.setLineDash([S * 0.014, S * 0.01])
        poly(() => 0, 1)
        break
      case 'stitch':
        ctx.setLineDash([S * 0.008, S * 0.008])
        ctx.lineWidth = Math.max(1.5, Math.min(thick * 0.14, S * 0.0034))
        poly(() => 0, 1)
        break
      case 'double':
        poly(() => -thick * 0.14, 1)
        poly(() => thick * 0.14, 1)
        break
      case 'dots': {
        const n = Math.max(2, Math.floor(len / (S * 0.022)))
        const r = Math.min(thick * 0.14, S * 0.0042)
        for (let i = 0; i <= n; i += 1) {
          const [x, y] = at(i / n, 0)
          ctx.beginPath()
          ctx.arc(x, y, r, 0, Math.PI * 2)
          ctx.fill()
        }
        break
      }
      case 'wave': {
        const waves = Math.max(2, Math.round(len / (S * 0.04)))
        poly((u) => Math.sin(u * Math.PI * 2 * waves) * amp, waves * 12)
        break
      }
      case 'zigzag': {
        const teeth = Math.max(2, Math.round(len / (S * 0.022)))
        poly((u) => ((Math.round(u * teeth * 2) % 2 === 0 ? -1 : 1) * amp), teeth * 2)
        break
      }
    }
  }
  ctx.restore()
}

// ── 空白处的小图形 ─────────────────────────────────────────────────────

/**
 * 在每块空白矩形里摆几个小图形：按格子摆（格子边长 = 短边一半，夹在 0.05–0.11 S 之间），每个图形不出自己的格子；
 * 一个个弹出来（age 秒），之后轻轻上下浮动（幅度 0.003 S，空白矩形本身留了 0.008 S 的边）。seed 决定摆法，同一版式每次一样。
 */
export function paintFree(ctx: Ctx, regions: Rect[], style: TalkFreeStyle, pal: DecorPalette, colors: readonly string[], S: number, age: number, seed: string): void {
  if (style === 'none' || age <= 0 || !regions.length) return
  const cs = decorColors(colors, pal)
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  let idx = 0
  regions.forEach((r, ri) => {
    const rnd = mulberry(hashStr(`${seed}|${ri}|${style}`))
    if (style === 'stripes') {
      // 一整块斜纹色块（圆角），从左往右擦出来
      const p = easeOutCubic((age - ri * 0.1) / 0.5)
      if (p <= 0) return
      const pad = Math.min(r.w, r.h) * 0.1
      const box = { x: r.x + pad, y: r.y + pad, w: (r.w - pad * 2) * p, h: r.h - pad * 2 }
      ctx.save()
      rrPath(ctx, box.x, box.y, box.w, box.h, Math.min(S * 0.02, box.h / 4))
      ctx.clip()
      ctx.fillStyle = rgba(cs[0], 0.12)
      ctx.fillRect(box.x, box.y, box.w, box.h)
      ctx.strokeStyle = rgba(cs[0], 0.5)
      ctx.lineWidth = S * 0.01
      ctx.beginPath()
      for (let t = -box.h; t < box.w + box.h; t += S * 0.03) {
        ctx.moveTo(box.x + t, box.y + box.h)
        ctx.lineTo(box.x + t + box.h, box.y)
      }
      ctx.stroke()
      ctx.restore()
      return
    }
    const cell = clamp(Math.min(r.w, r.h) * 0.5, S * 0.05, S * 0.11)
    const cols = Math.max(1, Math.floor(r.w / cell))
    const rows = Math.max(1, Math.floor(r.h / cell))
    const cw = r.w / cols
    const chh = r.h / rows
    let placed = 0
    for (let gy = 0; gy < rows; gy += 1) {
      for (let gx = 0; gx < cols; gx += 1) {
        const keep = rnd()
        const jx = (rnd() - 0.5) * 0.3
        const jy = (rnd() - 0.5) * 0.3
        const sz = 0.55 + rnd() * 0.45
        const rot = rnd() * Math.PI * 2
        const kind = Math.floor(rnd() * 5)
        if (keep < 0.42 && placed > 0) continue
        if (placed >= 14) continue
        placed += 1
        const i = idx
        idx += 1
        const p = clamp01((age - 0.05 - i * 0.05) / 0.35)
        if (p <= 0) continue
        const half = Math.min(cw, chh) / 2
        const s = half * 0.72 * sz
        const room = half - s
        const bob = Math.sin(age * 1.6 + i * 1.3) * Math.min(S * 0.003, room * 0.4)
        const cx = r.x + (gx + 0.5) * cw + jx * room
        const cy = r.y + (gy + 0.5) * chh + jy * room + bob
        const sc = lerp(0.3, 1, easeOutBack(p))
        const col = pickC(cs, i)
        ctx.save()
        ctx.globalAlpha *= clamp01(p * 1.6)
        ctx.translate(cx, cy)
        ctx.scale(sc, sc)
        drawItem(ctx, style, kind, s, rot, col, cs, pal, S, i)
        ctx.restore()
      }
    }
  })
  ctx.restore()
}

function drawItem(ctx: Ctx, style: TalkFreeStyle, kind: number, s: number, rot: number, col: string, cs: string[], pal: DecorPalette, S: number, i: number): void {
  const lw = Math.max(1.5, s * 0.14)
  ctx.lineWidth = lw
  switch (style) {
    case 'sparkles':
      if (kind % 3 === 2) {
        ctx.beginPath()
        ctx.arc(0, 0, s * 0.18, 0, Math.PI * 2)
        ctx.fillStyle = col
        ctx.fill()
      } else {
        sparklePath(ctx, 0, 0, s * (kind % 3 === 0 ? 1 : 0.6))
        ctx.fillStyle = col
        ctx.fill()
      }
      break
    case 'bubbles': {
      const r = s * (0.55 + (kind % 3) * 0.2)
      ctx.beginPath()
      ctx.arc(0, 0, r, 0, Math.PI * 2)
      ctx.fillStyle = rgba(col, 0.18)
      ctx.fill()
      ctx.strokeStyle = rgba(col, 0.6)
      ctx.lineWidth = Math.max(1.5, r * 0.1)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(-r * 0.35, -r * 0.35, r * 0.18, 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(255,255,255,0.75)'
      ctx.fill()
      break
    }
    case 'confetti': {
      ctx.rotate(rot)
      ctx.fillStyle = col
      ctx.strokeStyle = col
      if (kind === 0) ctx.fillRect(-s * 0.7, -s * 0.25, s * 1.4, s * 0.5)
      else if (kind === 1) {
        ctx.beginPath()
        ctx.moveTo(0, -s * 0.7)
        ctx.lineTo(s * 0.65, s * 0.5)
        ctx.lineTo(-s * 0.65, s * 0.5)
        ctx.closePath()
        ctx.fill()
      } else if (kind === 2) {
        ctx.beginPath()
        ctx.arc(0, 0, s * 0.4, 0, Math.PI * 2)
        ctx.fill()
      } else {
        ctx.lineWidth = s * 0.22
        ctx.beginPath()
        ctx.moveTo(-s * 0.8, 0)
        ctx.quadraticCurveTo(-s * 0.4, -s * 0.6, 0, 0)
        ctx.quadraticCurveTo(s * 0.4, s * 0.6, s * 0.8, 0)
        ctx.stroke()
      }
      break
    }
    case 'geo': {
      ctx.rotate(rot * 0.3)
      ctx.strokeStyle = col
      ctx.fillStyle = col
      if (kind === 0) {
        ctx.beginPath()
        ctx.moveTo(0, -s * 0.75)
        ctx.lineTo(s * 0.7, s * 0.55)
        ctx.lineTo(-s * 0.7, s * 0.55)
        ctx.closePath()
        ctx.stroke()
      } else if (kind === 1) {
        ctx.beginPath()
        ctx.arc(0, 0, s * 0.55, 0, Math.PI * 2)
        ctx.fill()
      } else if (kind === 2) {
        ctx.beginPath()
        for (let k = 0; k <= 24; k += 1) {
          const x = -s * 0.85 + (k / 24) * s * 1.7
          const y = Math.sin((k / 24) * Math.PI * 3) * s * 0.3
          if (k === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.stroke()
      } else if (kind === 3) {
        for (let a = -1; a <= 1; a += 1) for (let b = -1; b <= 1; b += 1) {
          ctx.beginPath()
          ctx.arc(a * s * 0.38, b * s * 0.38, s * 0.1, 0, Math.PI * 2)
          ctx.fill()
        }
      } else {
        ctx.beginPath()
        ctx.arc(0, s * 0.2, s * 0.6, Math.PI, Math.PI * 2)
        ctx.closePath()
        ctx.fill()
      }
      break
    }
    case 'hearts':
      ctx.rotate((rot - Math.PI) * 0.15)
      heartPath(ctx, 0, 0, s * 0.85)
      ctx.fillStyle = col
      ctx.fill()
      break
    case 'flowers':
      flower(ctx, 0, 0, s * 0.95, rot, col, kind % 2 ? '#ffe28a' : '#ffffff')
      break
    case 'leaves':
      leafPath(ctx, 0, 0, s, rot)
      ctx.fillStyle = col
      ctx.fill()
      ctx.save()
      ctx.rotate(rot)
      ctx.beginPath()
      ctx.moveTo(0, -s * 0.85)
      ctx.lineTo(0, s * 0.85)
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'
      ctx.lineWidth = Math.max(1, s * 0.06)
      ctx.stroke()
      ctx.restore()
      break
    case 'doodle': {
      ctx.strokeStyle = col
      ctx.lineWidth = Math.max(1.5, s * 0.1)
      ctx.beginPath()
      if (kind === 0) {
        // 螺旋
        for (let k = 0; k <= 40; k += 1) {
          const a = (k / 40) * Math.PI * 5
          const rr = (k / 40) * s * 0.8
          if (k === 0) ctx.moveTo(0, 0)
          else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr)
        }
      } else if (kind === 1) {
        starPath(ctx, 0, 0, s * 0.85, s * 0.38, 5)
      } else if (kind === 2) {
        // 箭头
        ctx.moveTo(-s * 0.8, s * 0.3)
        ctx.quadraticCurveTo(0, -s * 0.5, s * 0.7, -s * 0.1)
        ctx.moveTo(s * 0.7, -s * 0.1)
        ctx.lineTo(s * 0.35, -s * 0.35)
        ctx.moveTo(s * 0.7, -s * 0.1)
        ctx.lineTo(s * 0.4, s * 0.2)
      } else if (kind === 3) {
        // 圈圈
        for (let k = 0; k <= 36; k += 1) {
          const a = (k / 36) * Math.PI * 2.15
          const rr = s * (0.7 + Math.sin(k * 0.9) * 0.05)
          if (k === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr)
          else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr)
        }
      } else {
        for (let k = 0; k <= 20; k += 1) {
          const x = -s * 0.8 + (k / 20) * s * 1.6
          const y = (k % 2 ? -1 : 1) * s * 0.25
          if (k === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
      }
      ctx.stroke()
      break
    }
    case 'plus':
      ctx.strokeStyle = col
      ctx.lineWidth = Math.max(1.5, s * 0.16)
      ctx.beginPath()
      if (kind % 3 === 0) {
        ctx.arc(0, 0, s * 0.45, 0, Math.PI * 2)
      } else if (kind % 3 === 1) {
        ctx.moveTo(-s * 0.55, 0)
        ctx.lineTo(s * 0.55, 0)
        ctx.moveTo(0, -s * 0.55)
        ctx.lineTo(0, s * 0.55)
      } else {
        ctx.moveTo(-s * 0.4, -s * 0.4)
        ctx.lineTo(s * 0.4, s * 0.4)
        ctx.moveTo(s * 0.4, -s * 0.4)
        ctx.lineTo(-s * 0.4, s * 0.4)
      }
      ctx.stroke()
      break
    case 'tape': {
      ctx.rotate((rot - Math.PI) * 0.35)
      const L = s * 1.8
      const T = s * 0.55
      ctx.fillStyle = rgba(col, 0.8)
      ctx.fillRect(-L / 2, -T / 2, L, T)
      ctx.fillStyle = 'rgba(255,255,255,0.35)'
      for (let x = -L / 2; x < L / 2; x += T * 0.7) ctx.fillRect(x, -T / 2, T * 0.25, T)
      break
    }
    case 'bursts':
      ctx.rotate(rot)
      starPath(ctx, 0, 0, s, s * 0.6, 10)
      ctx.fillStyle = col
      ctx.fill()
      ctx.lineWidth = Math.max(1.5, s * 0.08)
      ctx.strokeStyle = pal.dark ? '#ffffff' : '#1c1c1e'
      ctx.stroke()
      break
    case 'scraps': {
      ctx.rotate((rot - Math.PI) * 0.25)
      const w = s * 1.6
      const h = s * 1.1
      ctx.beginPath()
      ctx.moveTo(-w / 2, -h / 2)
      for (let k = 0; k <= 8; k += 1) ctx.lineTo(-w / 2 + (k / 8) * w, -h / 2 + (k % 2 ? s * 0.06 : 0))
      ctx.lineTo(w / 2, h / 2)
      for (let k = 8; k >= 0; k -= 1) ctx.lineTo(-w / 2 + (k / 8) * w, h / 2 - (k % 2 ? s * 0.06 : 0))
      ctx.closePath()
      ctx.save()
      ctx.shadowColor = 'rgba(0,0,0,0.12)'
      ctx.shadowBlur = Math.min(S * 0.006, s * 0.15)
      ctx.shadowOffsetY = Math.min(S * 0.002, s * 0.05)
      ctx.fillStyle = i % 2 ? pal.box : rgba(col, 0.9)
      ctx.fill()
      ctx.restore()
      break
    }
    case 'pixels': {
      // 海报里的小装饰：2×2 像素方块 / 黑描边小爆炸星 / 空心圆，轮着来
      const ink = pal.dark ? '#ffffff' : '#141414'
      if (kind % 3 === 0) {
        const q = s * 0.42
        const cells: Array<[number, number]> = [
          [-1, -1],
          [0, -1],
          [-1, 0],
          [0, 0]
        ]
        cells.forEach(([gx, gy], k) => {
          if ((i + k) % 4 === 3) return
          ctx.fillStyle = k % 2 ? col : ink
          ctx.fillRect(gx * q * 1.1, gy * q * 1.1, q, q)
        })
      } else if (kind % 3 === 1) {
        ctx.rotate(rot)
        starPath(ctx, 0, 0, s * 0.8, s * 0.42, 12)
        ctx.fillStyle = col
        ctx.fill()
        ctx.lineWidth = Math.max(1.5, s * 0.07)
        ctx.strokeStyle = ink
        ctx.stroke()
      } else {
        ctx.beginPath()
        ctx.arc(0, 0, s * 0.5, 0, Math.PI * 2)
        ctx.lineWidth = Math.max(1.5, s * 0.12)
        ctx.strokeStyle = col
        ctx.stroke()
        ctx.beginPath()
        ctx.arc(0, 0, s * 0.14, 0, Math.PI * 2)
        ctx.fillStyle = ink
        ctx.fill()
      }
      break
    }
    default:
      void cs
      break
  }
}
