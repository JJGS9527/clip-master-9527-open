/**
 * 讲解板干货风的小件：卡片外框（切角 + 四种质感）、栏目小字胶囊、方形打勾 / 打叉、小标签、划掉线、数字计数、进场方式。
 * 都在设计像素里画（外面已经 scale 好）。
 */
import { clamp01, fillRR, rgba } from './fxCleanKit'
import { eOut, lerp, ramp, setFace, STUDIO_INK, type C, type Studio } from './fxBoardTheme'

/** 外框路径：圆角矩形，右上角切掉一个 cut 的斜角 */
export function shellPath(c: C, w: number, h: number, r: number, cut = 36): void {
  const k = Math.min(r, w / 2, h / 2)
  c.beginPath()
  c.moveTo(k, 0)
  c.lineTo(w - cut, 0)
  c.lineTo(w, cut)
  c.lineTo(w, h - k)
  c.arcTo(w, h, w - k, h, k)
  c.lineTo(k, h)
  c.arcTo(0, h, 0, h - k, k)
  c.lineTo(0, k)
  c.arcTo(0, 0, k, 0, k)
  c.closePath()
}
/** 页眉条高度（paper 写了栏目小字时 64，没写 10；其他质感没有页眉条） */
export const headOf = (th: Studio, note: string): number => (th.finish === 'paper' ? (note ? 64 : 10) : 0)
/** 四角的 L 形角标（右上角是切角，沿切角画一道） */
function corners(c: C, color: string, w: number, h: number, arm = 28, lw = 3, cut = 36): void {
  c.save()
  c.strokeStyle = color
  c.lineWidth = lw
  c.lineCap = 'square'
  const o = lw / 2 + 6
  c.beginPath()
  c.moveTo(o, o + arm)
  c.lineTo(o, o)
  c.lineTo(o + arm, o)
  c.moveTo(o, h - o - arm)
  c.lineTo(o, h - o)
  c.lineTo(o + arm, h - o)
  c.moveTo(w - o - arm, h - o)
  c.lineTo(w - o, h - o)
  c.lineTo(w - o, h - o - arm)
  c.moveTo(w - cut - 2, o)
  c.lineTo(w - o, cut + 2)
  c.stroke()
  c.restore()
}
/**
 * 卡片外框：圆角 10、右上切角、1px 深色描边 + 小投影。按质感：paper 深色页眉条（note 用白字写在条里）、
 * glass 顶边强调色细线 + L 角标、line 只描边 + L 角标、slab 直角白卡 + 底边强调色厚条。
 */
export function studioShell(c: C, th: Studio, w: number, h: number, note = ''): void {
  c.save()
  if (th.cardShadow) {
    c.shadowColor = `rgba(0,0,0,${th.cardShadow.a})`
    c.shadowBlur = th.cardShadow.blur
    c.shadowOffsetY = th.cardShadow.dy
  }
  shellPath(c, w, h, th.cardRadius)
  c.fillStyle = th.cardBg
  c.fill()
  c.restore()
  c.save()
  shellPath(c, w, h, th.cardRadius)
  c.clip()
  if (th.finish === 'paper') {
    const hh = headOf(th, note)
    c.fillStyle = th.deep
    c.fillRect(0, 0, w, hh)
    if (note) {
      setFace(c, 'sans', 26, 800)
      c.fillStyle = '#FFFFFF'
      c.textAlign = 'left'
      c.textBaseline = 'middle'
      c.fillText(note, 54, hh / 2 + 1, w - 140)
    }
  } else if (th.finish === 'glass') {
    c.fillStyle = th.accent
    c.fillRect(0, 0, w, 4)
  } else if (th.bar) {
    c.fillStyle = th.accent
    c.fillRect(0, h - 14, w, 14)
  }
  c.restore()
  if (th.cardBorder) {
    c.save()
    shellPath(c, w, h, th.cardRadius)
    c.lineWidth = th.cardBorder.w
    c.strokeStyle = th.cardBorder.color
    c.stroke()
    c.restore()
  }
  if (th.finish === 'glass' || th.finish === 'line') corners(c, th.accent, w, h)
}
/** 栏目小字：描边小胶囊（左上角在 x、中线在 y），返回宽度 */
export function kicker(c: C, th: Studio, text: string, x: number, y: number, size = 24, color = th.cardAc): number {
  if (!text) return 0
  setFace(c, 'sans', size, 800)
  const w = c.measureText(text).width + size * 1.1
  const hh = size * 1.5
  c.save()
  c.strokeStyle = color
  c.lineWidth = 2
  c.beginPath()
  c.roundRect(x + 1, y - hh / 2, w, hh, hh / 2)
  c.stroke()
  c.fillStyle = color
  c.textAlign = 'left'
  c.textBaseline = 'middle'
  c.fillText(text, x + 1 + size * 0.55, y + 1)
  c.restore()
  return w
}
/** 方形勾选框：✓ 实心强调色框打勾，× 警示色描边框画叉（p 0→1 弹出） */
export function tickBadge(c: C, th: Studio, x: number, y: number, size: number, ok: boolean, p: number): void {
  const q = eOut(p)
  if (q <= 0) return
  c.save()
  c.globalAlpha *= q
  c.translate(x, y)
  c.scale(lerp(0.5, 1, q), lerp(0.5, 1, q))
  const s = size * 0.86
  c.beginPath()
  c.roundRect(-s / 2, -s / 2, s, s, s * 0.16)
  if (ok) {
    c.fillStyle = th.light ? th.deep : th.accent
    c.fill()
  } else {
    c.strokeStyle = th.warn
    c.lineWidth = size * 0.09
    c.stroke()
  }
  c.strokeStyle = ok ? (th.light ? '#FFFFFF' : STUDIO_INK) : th.warn
  c.lineWidth = size * 0.11
  c.lineCap = 'square'
  c.lineJoin = 'miter'
  c.beginPath()
  const r = size * 0.2
  if (ok) {
    c.moveTo(-r, 0)
    c.lineTo(-r * 0.25, r * 0.75)
    c.lineTo(r * 1.05, -r * 0.7)
  } else {
    c.moveTo(-r * 0.8, -r * 0.8)
    c.lineTo(r * 0.8, r * 0.8)
    c.moveTo(r * 0.8, -r * 0.8)
    c.lineTo(-r * 0.8, r * 0.8)
  }
  c.stroke()
  c.restore()
}
/** 小标签：active 强调色实心、否则描边，直角小圆角；返回宽度 */
export function chip(c: C, th: Studio, text: string, x: number, y: number, size = 30, active = true, align: 'left' | 'right' = 'left'): number {
  setFace(c, 'sans', size, 800)
  const w = c.measureText(text).width + size * 1.1
  const h = size * 1.4
  const x0 = align === 'right' ? x - w : x
  c.beginPath()
  c.roundRect(x0, y - h / 2, w, h, 6)
  if (active) {
    c.fillStyle = th.light ? th.deep : th.accent
    c.fill()
  } else {
    c.strokeStyle = th.cardMuted
    c.lineWidth = 2
    c.stroke()
  }
  c.fillStyle = active ? (th.light ? '#FFFFFF' : STUDIO_INK) : th.cardMuted
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(text, x0 + w / 2, y + 1)
  return w
}
/** 红线划掉：p 是进度 */
export function strikeLine(c: C, x: number, y: number, w: number, p: number, color: string, thick = 6): void {
  if (p <= 0) return
  fillRR(c, { x: x - 4, y: y - thick / 2, w: (w + 8) * clamp01(p), h: thick }, thick / 2, color)
}
/** 计数：保留原来的格式（千分位、小数位、前后的字） */
export function countText(value: string, p: number, from = 0): string {
  const m = /[-−+]?\d[\d,，]*(?:\.\d+)?/.exec(value)
  if (!m || p >= 0.999) return value
  const raw = m[0]
  const to = Number(raw.replace(/[,，]/g, '').replace('−', '-'))
  const dec = raw.includes('.') ? raw.split('.')[1]!.length : 0
  const v = lerp(from, to, eOut(p))
  let s = dec ? v.toFixed(dec) : String(Math.round(v))
  if (/[,，]/.test(raw)) s = s.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return value.slice(0, m.index) + s + value.slice(m.index + raw.length)
}
/**
 * 进场（风格包的 entrance）：p 0→1。在当前变换上加位移 / 缩放 / 裁切，返回要乘的透明度。
 * w、h 是要进场的那块的大小（左上角在原点）。
 */
export function studioEnter(c: C, kind: string, p: number, w: number, h: number): number {
  const q = clamp01(p)
  if (kind === 'mask') {
    c.beginPath()
    c.rect(-40, h * (1 - q), w + 80, h * q + 40)
    c.clip()
    c.translate(0, (1 - q) * 30)
    return Math.min(1, q * 4)
  }
  if (kind === 'wipe') {
    c.beginPath()
    c.rect(-40, -40, (w + 40) * q + 40, h + 80)
    c.clip()
    return Math.min(1, q * 3)
  }
  if (kind === 'slide') {
    c.translate((1 - q) * -48, 0)
    return q
  }
  if (kind === 'scale') {
    const s = 0.94 + 0.06 * q
    c.translate(w / 2, h / 2)
    c.scale(s, s)
    c.translate(-w / 2, -h / 2)
    return q
  }
  c.translate(0, (1 - q) * 24)
  return q
}
/** 卡片进场 0.36 秒、出场 0.24 秒淡出 */
export const ioOf = (t: number, at: number, out: number | null): { p: number; a: number } => {
  const p = ramp(t, at, 0.36)
  const q = out == null ? 0 : clamp01((t - out) / 0.24)
  return { p, a: 1 - q }
}
/** 带一点透明的强调色（荧光笔） */
export const hlColor = (th: Studio, soft = false): string => (soft ? th.hlSoft : th.hl)
export { rgba }
