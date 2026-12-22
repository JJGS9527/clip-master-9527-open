/**
 * 白卡讲解的画面小条：白色标签条、人名条（5 款）、深色字幕胶囊、底部免责声明条。
 */
import { clamp, clamp01, drawLine, easeInOut, fillRR, lineWidth, soft, type Box } from './fxCleanKit'
import { easeOutBack } from './fxWgKit'
import { wcardIcon, type Ctx, type WcardMark, type WcardTheme } from './fxWcardKit'

/** 白色标签条；x 是左边（align right 时是右边）、yBottom 是底边；k = 0 时只量尺寸不画。返回框 */
export function wcardChip(c: Ctx, text: string, x: number, yBottom: number, size0: number, mark: WcardMark, th: WcardTheme, k: number, maxW = Infinity, align: 'left' | 'right' = 'left'): Box {
  const hot = mark === 'no' ? th.no : th.accent
  const o = { size: size0, weight: 800, color: th.ink, accent: hot }
  const iconW = mark ? size0 * 1.6 : 0
  const pad = size0 * 0.78
  const tw0 = lineWidth(c, text, o)
  const size = Math.min(size0, (size0 * Math.max(10, maxW - pad * 2 - iconW)) / Math.max(1, tw0))
  const tw = (tw0 * size) / size0
  const h = size * 2.05,
    w = pad * 2 + tw + (mark ? iconW * (size / size0) : 0)
  const left = align === 'right' ? x - w : x
  const box = { x: left, y: yBottom - h, w, h }
  if (k <= 0.001 || !text.trim()) return box
  const s = 0.82 + 0.18 * easeOutBack(clamp01(k))
  const ox = align === 'right' ? x : left
  c.save()
  c.globalAlpha *= clamp01(k * 2.2)
  c.translate(ox, yBottom)
  c.scale(s, s)
  c.translate(-ox, -yBottom)
  soft(c, size * 0.6, 0.18, size * 0.15, () => fillRR(c, box, h * 0.32, th.card))
  drawLine(c, text, left + pad, yBottom - h / 2, 'left', { ...o, size })
  if (mark) wcardIcon(c, mark, left + pad + tw + (iconW * (size / size0)) / 2 + size * 0.1, yBottom - h / 2, size * 0.56, clamp01((k - 0.35) / 0.65), th)
  c.restore()
  return box
}

const fitSize = (c: Ctx, raw: string, size: number, weight: number, maxW: number): number => {
  const w = lineWidth(c, raw, { size, weight, color: '#000' })
  return w > maxW ? (size * maxW) / w : size
}

/** 人名条（style：bar 竖条白卡 / pill 头像胶囊 / duo 双色名牌 / line 粗字下划线 / badge 认证名片）；k 0..1 入场，返回框 */
export function wcardName(c: Ctx, style: string, name: string, role: string, note: string, x: number, y: number, maxW: number, S: number, k: number, th: WcardTheme): Box {
  const ns = S * 0.042,
    rs = S * 0.026,
    pad = S * 0.03
  const lines = [role, note].filter((s) => s.trim())
  const wName = lineWidth(c, name, { size: ns, weight: 800, color: th.ink })
  const wRole = Math.max(0, ...lines.map((l) => lineWidth(c, l, { size: rs, weight: 600, color: th.mute })))
  const e = easeInOut(clamp01(k))
  const initial = Array.from(name.trim())[0] ?? '·'
  const fade = (fn: () => void): void => {
    c.save()
    c.globalAlpha *= clamp01(k * 1.8)
    c.translate(-(1 - e) * S * 0.05, 0)
    fn()
    c.restore()
  }
  if (style === 'pill') {
    const h = S * 0.095,
      d = h - S * 0.018
    const tw = Math.max(wName * 0.85, lineWidth(c, role, { size: rs, weight: 600, color: th.mute }))
    const w = clamp(d + tw + pad * 1.8, S * 0.3, maxW)
    const box = { x, y, w, h }
    if (k > 0.001)
      fade(() => {
        soft(c, S * 0.03, 0.18, S * 0.008, () => fillRR(c, box, h / 2, th.card))
        fillRR(c, { x: x + (h - d) / 2, y: y + (h - d) / 2, w: d, h: d }, d / 2, th.accent)
        drawLine(c, initial, x + h / 2, y + h / 2, 'center', { size: d * 0.5, weight: 800, color: '#fff' })
        const tx = x + h + pad * 0.3,
          room = w - h - pad
        drawLine(c, name, tx, y + h * (role ? 0.36 : 0.5), 'left', { size: fitSize(c, name, ns * 0.85, 800, room), weight: 800, color: th.ink })
        if (role) drawLine(c, role, tx, y + h * 0.7, 'left', { size: fitSize(c, role, rs, 600, room), weight: 600, color: th.mute })
      })
    return box
  }
  if (style === 'duo') {
    const top = ns * 1.6,
      bottom = lines.length ? pad * 0.9 + lines.length * rs * 1.4 : 0
    const w = clamp(Math.max(wName, wRole) + pad * 2.2, S * 0.3, maxW)
    const box = { x, y, w, h: top + bottom }
    if (k > 0.001)
      fade(() => {
        soft(c, S * 0.03, 0.16, S * 0.008, () => fillRR(c, box, S * 0.016, th.card))
        fillRR(c, { x, y, w: w * Math.max(0.2, e), h: top }, S * 0.016, th.accent)
        drawLine(c, name, x + pad, y + top / 2, 'left', { size: fitSize(c, name, ns, 800, w - pad * 2), weight: 800, color: '#fff' })
        lines.forEach((l, i) => drawLine(c, l, x + pad, y + top + pad * 0.45 + rs * (0.7 + i * 1.4), 'left', { size: fitSize(c, l, rs, 600, w - pad * 2), weight: 600, color: th.mute }))
      })
    return box
  }
  if (style === 'line') {
    const w = Math.min(maxW, Math.max(wName * 1.15, wRole))
    const box = { x, y, w, h: ns * 1.5 + S * 0.014 + lines.length * rs * 1.4 }
    if (k > 0.001)
      fade(() => {
        soft(c, S * 0.02, 0.55, S * 0.004, () => {
          drawLine(c, name, x, y + ns * 0.65, 'left', { size: fitSize(c, name, ns * 1.15, 900, maxW), weight: 900, color: '#ffffff' })
          lines.forEach((l, i) => drawLine(c, l, x, y + ns * 1.5 + S * 0.02 + rs * (0.5 + i * 1.4), 'left', { size: fitSize(c, l, rs, 650, maxW), weight: 650, color: '#f4f4f2' }))
        })
        fillRR(c, { x, y: y + ns * 1.32, w: Math.min(maxW, wName * 1.15) * e, h: S * 0.009 }, S * 0.0045, th.accent)
      })
    return box
  }
  const avatar = style === 'badge' ? S * 0.07 : 0
  const bar = style === 'badge' ? 0 : S * 0.012
  const tick = style === 'badge' ? ns * 0.95 : 0
  const w = clamp(Math.max(wName + tick, wRole) + pad * 2 + bar + avatar + (avatar ? pad * 0.5 : 0), S * 0.3, maxW)
  const h = Math.max(avatar + pad * 1.2, pad * 1.7 + ns * 1.2 + lines.length * rs * 1.45)
  const box = { x, y, w, h }
  if (k <= 0.001) return box
  fade(() => {
    soft(c, S * 0.03, 0.16, S * 0.008, () => fillRR(c, box, S * 0.018, th.card))
    if (bar) fillRR(c, { x: x + S * 0.012, y: y + h * (0.5 - 0.36 * e), w: bar, h: h * 0.72 * e }, bar / 2, th.accent)
    if (avatar) {
      fillRR(c, { x: x + pad * 0.6, y: y + (h - avatar) / 2, w: avatar, h: avatar }, avatar * 0.28, th.accentPale)
      drawLine(c, initial, x + pad * 0.6 + avatar / 2, y + h / 2, 'center', { size: avatar * 0.48, weight: 800, color: th.accent })
    }
    const tx = x + bar + pad + (avatar ? avatar + pad * 0.1 : 0),
      tw = w - (tx - x) - pad * 0.8
    const nameW = drawLine(c, name, tx, y + pad * 0.85 + ns * 0.6, 'left', { size: fitSize(c, name, ns, 800, tw - tick), weight: 800, color: th.ink, accent: th.accent })
    if (tick) wcardIcon(c, 'ok', tx + nameW + tick * 0.6, y + pad * 0.85 + ns * 0.6, tick * 0.36, clamp01((k - 0.4) / 0.6), th)
    lines.forEach((l, i) =>
      drawLine(c, l, tx, y + pad * 0.85 + ns * 1.2 + rs * (0.75 + i * 1.45), 'left', { size: fitSize(c, l, rs, 600, tw), weight: 600, color: th.mute })
    )
  })
  return box
}

/** 字幕：深色胶囊白字（2–4 个词一屏），** 强调词用浅强调色；cx 居中、cy 是中线 */
export function wcardCaption(c: Ctx, text: string, cx: number, cy: number, maxW: number, S: number, th: WcardTheme, a = 1, bg = 0.86): void {
  if (!text.trim() || a <= 0.001) return
  const size0 = S * 0.046
  const o = { size: size0, weight: 800, color: '#ffffff', accent: th.accentSoft }
  const pad = size0 * 0.7
  const tw0 = lineWidth(c, text, o)
  const size = Math.min(size0, (size0 * (maxW - pad * 2)) / Math.max(1, tw0))
  const tw = (tw0 * size) / size0
  const h = size * 1.75
  c.save()
  c.globalAlpha *= clamp01(a)
  fillRR(c, { x: cx - tw / 2 - pad, y: cy - h / 2, w: tw + pad * 2, h }, h * 0.3, `rgba(18,20,24,${clamp01(bg)})`)
  drawLine(c, text, cx, cy, 'center', { ...o, size })
  c.restore()
}

/** 底部免责条：整宽深色细条 + 灰白小字 */
export function wcardLegal(c: Ctx, text: string, W: number, H: number, S: number, a = 1): void {
  if (!text.trim() || a <= 0.001) return
  const h = S * 0.05
  c.save()
  c.globalAlpha *= clamp01(a)
  c.fillStyle = 'rgba(15,17,20,0.9)'
  c.fillRect(0, H - h, W, h)
  const size0 = S * 0.019
  const tw = lineWidth(c, text, { size: size0, weight: 500, color: '#c9ccd1' })
  const size = Math.min(size0, (size0 * W * 0.92) / Math.max(1, tw))
  drawLine(c, text, W / 2, H - h / 2, 'center', { size, weight: 500, color: '#c9ccd1' })
  c.restore()
}
