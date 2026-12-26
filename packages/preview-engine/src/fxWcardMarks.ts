/**
 * 白卡讲解的贴纸画法（贴纸动画窗口「白卡讲解」39 种）和卡片里的图标头。全部是干净的平面图形，不画纸胶带 / 手写批注。
 */
import type { WcardMarkId } from '@kb/project-schema'
import { clamp01, drawLine, easeInOut, fillRR, lineWidth, soft } from './fxCleanKit'
import { easeOutBack } from './fxWgKit'
import { wcardIcon, type Ctx, type WcardTheme } from './fxWcardKit'
import { wcardChip } from './fxWcardTags'
import { BADGE_GLYPHS, badgeGlyph } from './fxWcardGlyphs'
import { SHAPE_GLYPHS, shapeGlyph } from './fxWcardShapes'

const TAU = Math.PI * 2
const BADGE_TONE: Record<string, 'accent' | 'gold' | 'red' | 'ink'> = {
  bulb: 'gold',
  bell: 'gold',
  trophy: 'gold',
  thumbdown: 'red',
  gift: 'red',
  lock: 'ink'
}
const toneOf = (id: string, th: WcardTheme): string => {
  const t = BADGE_TONE[id] ?? 'accent'
  return t === 'gold' ? th.gold : t === 'red' ? th.no : t === 'ink' ? th.ink : th.accent
}

/** 图标头：圆底白图形或独立形状，r = 半径（形状的半边长）；k 0..1 弹出。check / cross 也认 */
export function wcardGlyphIcon(c: Ctx, id: string, cx: number, cy: number, r: number, k: number, th: WcardTheme): void {
  if (k <= 0.001) return
  if (id === 'check' || id === 'cross') return wcardIcon(c, id === 'check' ? 'ok' : 'no', cx, cy, r, k, th)
  const s = easeOutBack(clamp01(k))
  c.save()
  c.translate(cx, cy)
  c.scale(s, s)
  if (BADGE_GLYPHS.has(id)) {
    const tone = toneOf(id, th)
    c.fillStyle = tone
    c.beginPath()
    c.arc(0, 0, r, 0, TAU)
    c.fill()
    // 墨色圆底（锁）在深色画面上会看不见，加一圈细白边（白卡上看不出来）
    if (BADGE_TONE[id] === 'ink') {
      c.lineWidth = r * 0.07
      c.strokeStyle = 'rgba(255,255,255,0.85)'
      c.stroke()
    }
    badgeGlyph(c, id, r, tone)
  } else if (SHAPE_GLYPHS.has(id)) shapeGlyph(c, id, r * 0.85, th, id === 'fire' ? th.no : undefined)
  c.restore()
}

/** 文字小角标（HOT / NEW / -30% / 价格签 / 数字角标 / 对话气泡） */
function tag(c: Ctx, id: string, cx: number, cy: number, size: number, k: number, th: WcardTheme, text: string): void {
  const label = text || (id === 'hot' ? 'HOT' : id === 'new' ? 'NEW' : id === 'sale' ? '-30%' : id === 'price' ? '¥99' : id === 'badge' ? '3' : '真的吗？')
  const s = easeOutBack(clamp01(k))
  c.save()
  c.translate(cx, cy)
  c.scale(s, s)
  if (id === 'badge') {
    const r = size * 0.3
    c.fillStyle = '#ffffff'
    c.beginPath()
    c.arc(0, 0, r * 1.12, 0, TAU)
    c.fill()
    c.fillStyle = th.no
    c.beginPath()
    c.arc(0, 0, r, 0, TAU)
    c.fill()
    drawLine(c, label, 0, r * 0.04, 'center', { size: r * (label.length > 2 ? 0.75 : 1.05), weight: 800, color: '#fff' })
  } else if (id === 'bubble') {
    const fs = size * 0.17
    const w = lineWidth(c, label, { size: fs, weight: 800, color: th.ink }) + fs * 1.6,
      h = fs * 2.1
    soft(c, size * 0.08, 0.18, size * 0.02, () => {
      c.fillStyle = '#ffffff'
      c.beginPath()
      c.roundRect(-w / 2, -h / 2, w, h, h * 0.45)
      c.moveTo(-w * 0.18, h * 0.42)
      c.lineTo(-w * 0.3, h * 0.85)
      c.lineTo(-w * 0.02, h * 0.42)
      c.fill()
    })
    drawLine(c, label, 0, 0, 'center', { size: fs, weight: 800, color: th.ink })
  } else {
    const fs = size * 0.18
    const w = lineWidth(c, label, { size: fs, weight: 900, color: '#fff' }) + fs * (id === 'price' ? 2.2 : 1.3),
      h = fs * 1.75
    const col = id === 'hot' ? th.no : id === 'sale' ? th.gold : id === 'price' ? th.no : th.accent
    c.fillStyle = col
    c.beginPath()
    if (id === 'price') {
      c.moveTo(-w / 2, 0)
      c.lineTo(-w / 2 + h * 0.45, -h / 2)
      c.lineTo(w / 2, -h / 2)
      c.lineTo(w / 2, h / 2)
      c.lineTo(-w / 2 + h * 0.45, h / 2)
      c.closePath()
      c.fill()
      c.fillStyle = '#ffffff'
      c.beginPath()
      c.arc(-w / 2 + h * 0.48, 0, h * 0.1, 0, TAU)
      c.fill()
    } else {
      c.roundRect(-w / 2, -h / 2, w, h, h * 0.24)
      c.fill()
    }
    drawLine(c, label, id === 'price' ? h * 0.2 : 0, 0, 'center', { size: fs, weight: 900, color: '#fff', spacing: 1.04 })
  }
  c.restore()
}

/** 线条类：箭头 / 下划线 / 圈重点 / 高亮笔划 / 涨跌箭头 / 鼠标点击；k 0..1 画出 */
function stroke(c: Ctx, id: string, cx: number, cy: number, size: number, k: number, th: WcardTheme): void {
  const e = easeInOut(clamp01(k))
  c.save()
  c.lineCap = 'round'
  c.lineJoin = 'round'
  if (id === 'highlight') {
    fillRR(c, { x: cx - size * 0.48, y: cy - size * 0.1, w: size * 0.96 * e, h: size * 0.2 }, size * 0.05, th.accentSoft + 'b0')
  } else if (id === 'up' || id === 'down') {
    const dir = id === 'up' ? -1 : 1
    c.strokeStyle = id === 'up' ? th.accent : th.no
    c.lineWidth = size * 0.07
    const pts: Array<[number, number]> = [[-0.45, 0.3], [-0.15, 0], [0.05, 0.15], [0.42, -0.25]].map(([x, y]) => [x, y * -dir] as [number, number])
    const n = Math.max(1, Math.ceil(e * 3))
    c.beginPath()
    pts.slice(0, n + 1).forEach(([x, y], i) => (i ? c.lineTo(cx + x * size, cy + y * size) : c.moveTo(cx + x * size, cy + y * size)))
    c.stroke()
    if (e > 0.95) {
      const [x, y] = pts[3]!
      c.beginPath()
      c.moveTo(cx + (x - 0.18) * size, cy + y * size)
      c.lineTo(cx + x * size, cy + y * size)
      c.lineTo(cx + x * size, cy + (y + 0.18 * dir) * size)
      c.stroke()
    }
  } else if (id === 'cursor') {
    for (let i = 0; i < 2; i++) {
      const rk = clamp01(k * 1.4 - i * 0.25)
      c.strokeStyle = th.accent
      c.globalAlpha *= 1 - rk * 0.7
      c.lineWidth = size * 0.03
      c.beginPath()
      c.arc(cx - size * 0.12, cy - size * 0.16, size * (0.08 + rk * 0.22), 0, TAU)
      c.stroke()
    }
    c.globalAlpha = 1
    c.translate(cx - size * 0.12, cy - size * 0.16)
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(0, size * 0.5)
    c.lineTo(size * 0.12, size * 0.38)
    c.lineTo(size * 0.22, size * 0.58)
    c.lineTo(size * 0.3, size * 0.54)
    c.lineTo(size * 0.2, size * 0.34)
    c.lineTo(size * 0.36, size * 0.34)
    c.closePath()
    c.fillStyle = '#ffffff'
    c.strokeStyle = '#17191d'
    c.lineWidth = size * 0.035
    c.fill()
    c.stroke()
  } else {
    c.strokeStyle = id === 'circle' ? th.no : th.accent
    c.lineWidth = size * (id === 'underline' ? 0.07 : 0.05)
    c.beginPath()
    if (id === 'circle') c.ellipse(cx, cy, size * 0.48, size * 0.3, -0.08, -1.9, -1.9 + TAU * 1.06 * e)
    else if (id === 'underline') {
      c.moveTo(cx - size * 0.48, cy)
      c.lineTo(cx - size * 0.48 + size * 0.96 * e, cy)
    } else {
      c.moveTo(cx - size * 0.42, cy)
      c.lineTo(cx - size * 0.42 + size * 0.8 * e, cy)
      if (e > 0.96) {
        c.moveTo(cx + size * 0.2, cy - size * 0.18)
        c.lineTo(cx + size * 0.38, cy)
        c.lineTo(cx + size * 0.2, cy + size * 0.18)
      }
    }
    c.stroke()
  }
  c.restore()
}

/** 贴纸：size 是整体大小，k 0..1 画出 / 弹出 */
export function wcardMark(c: Ctx, id: WcardMarkId, cx: number, cy: number, size: number, k: number, th: WcardTheme, text = ''): void {
  if (k <= 0.001) return
  if (id === 'num') return wcardIcon(c, 'num', cx, cy, size * 0.42, k, th, text.trim() || '1')
  if (id === 'chip') {
    const label = text || '划重点',
      s = size * 0.2
    const w = wcardChip(c, label, 0, 0, s, '', th, 0).w
    wcardChip(c, label, cx - w / 2, cy + s * 1.02, s, '', th, k)
    return
  }
  if (['badge', 'bubble', 'price', 'hot', 'new', 'sale'].includes(id)) return tag(c, id, cx, cy, size, k, th, text)
  if (id === 'spark') {
    const e = easeOutBack(clamp01(k))
    c.save()
    c.translate(cx, cy)
    c.scale(e, e)
    c.fillStyle = th.gold
    c.beginPath()
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4,
        rr = i % 2 ? size * 0.07 : size * 0.24
      c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr)
    }
    c.closePath()
    c.fill()
    c.restore()
    return
  }
  if (BADGE_GLYPHS.has(id) || SHAPE_GLYPHS.has(id) || id === 'check' || id === 'cross') return wcardGlyphIcon(c, id, cx, cy, size * 0.42, k, th)
  stroke(c, id, cx, cy, size, k, th)
}
