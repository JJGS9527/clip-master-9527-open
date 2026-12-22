/**
 * 讲解板干货风 · 上卡下人（B）的数据卡：核心数字（右侧大数 + 左侧节点线）、前后对照（两根竖柱 + 差值徽章）、
 * 占比（半圆仪表）、排行（竖向柱状图）、时间节点（竖向时间轴 + 日期胶囊）。
 */
import { fillRR, mix, rgba } from './fxCleanKit'
import { eOut, ramp, setFace, type C, type Studio } from './fxBoardTheme'
import { countText, headOf, kicker, studioShell, tickBadge } from './fxBoardDraw'
import { drawLines, fitRich, textWidth, type TStyle } from './fxBoardText'
import { activeItem, itemAt, timeOf, type BoardSpec, type StudioCard } from './fxBoardSpec'

export const PAD = 54
/** 标题第一行的中线 y：paper 在页眉条下面；其他质感写了栏目小字时，小字胶囊在上、标题在下 */
export function frameTop(th: Studio, s: BoardSpec): number {
  if (th.finish === 'paper') return headOf(th, s.note) + (s.note ? 58 : 70)
  return s.note ? 112 : 78
}
/** 干货风标题的样式（重点词强调色 + 下划线） */
export const titleStyle = (th: Studio, size: number, color = th.cardText, hot = th.cardAc): TStyle => ({ family: th.titleFont, size, weight: th.titleWeight, color, hot, spacing: th.elegant ? 0.06 : 0 })
/** 标题重点的下划线进度（hlAt 起 0.4 秒长出来） */
export const titleHl = (s: BoardSpec, def = 0.6): number => ramp(s.t, timeOf(s, 'hlAt', def), 0.4)
/**
 * 外框 + 栏目小字 + 标题 + 来源，返回内容区顶部 y。right：标题右边留出的宽度（放计数之类）。
 */
export function studioFrame(c: C, th: Studio, s: BoardSpec, w: number, h: number, titleSize = 44, right = 0): number {
  studioShell(c, th, w, h, s.note)
  if (th.finish !== 'paper' && s.note) kicker(c, th, s.note, PAD, 46, 22)
  const st = titleStyle(th, titleSize)
  const fit = fitRich(c, s.title, st, w - PAD * 2 - right, 2, 30)
  const y0 = frameTop(th, s)
  const used = s.title ? drawLines(c, fit.lines, PAD, y0, { ...st, size: fit.size }, 1.3, 'left', { fx: 'underline', p: titleHl(s), band: th.accent }) : fit.size * 1.3
  if (s.source) {
    setFace(c, 'sans', 22, 500)
    c.fillStyle = th.cardMuted
    c.textBaseline = 'middle'
    c.textAlign = 'left'
    c.fillText(s.source, PAD, h - (th.bar ? 42 : 34), w - PAD * 2)
  }
  return y0 + used - fit.size * 0.3
}
/** 数字和单位拆开（"12,000 元" → ["12,000", "元"]） */
export function splitNum(v: string): [string, string] {
  const m = /[-−+]?\d[\d,，]*(?:\.\d+)?/.exec(v)
  if (!m) return [v, '']
  return [v.slice(0, m.index + m[0].length), v.slice(m.index + m[0].length).trim()]
}
/** 大数字 + 单位，基线在 y，align 是整体对齐，返回宽度 */
export function bigNum(
  c: C,
  th: Studio,
  value: string,
  x: number,
  y: number,
  size: number,
  color: string,
  p: number,
  unitSize = size * 0.36,
  unitColor = th.cardText,
  align: 'left' | 'center' | 'right' = 'left'
): number {
  const [n, unit] = splitNum(value)
  setFace(c, th.numFont, size * th.numScale, 700)
  const nw = c.measureText(countText(n, 1)).width
  setFace(c, 'sans', unitSize, 800)
  const uw = unit ? c.measureText(unit).width + unitSize * 0.25 : 0
  const total = nw + uw
  const x0 = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x
  setFace(c, th.numFont, size * th.numScale, 700)
  c.textBaseline = 'alphabetic'
  c.textAlign = 'left'
  c.fillStyle = color
  c.fillText(countText(n, p), x0, y)
  if (unit) {
    setFace(c, 'sans', unitSize, 800)
    c.fillStyle = unitColor
    c.fillText(unit, x0 + nw + unitSize * 0.25, y - size * 0.04)
  }
  return total
}
/** 节点：点亮时强调色（★ 警示色），没点亮时浅灰 */
const nodeColor = (th: Studio, lit: boolean, hot: boolean): string => (lit ? (hot ? th.warn : th.accent) : th.cardChip)

const number: StudioCard = {
  size: (s) => ({ w: 912, h: s.items.length > 1 ? 500 : 440 }),
  draw: (c, th, s, w, h) => {
    const y = studioFrame(c, th, s, w, h)
    const main = s.items[0]
    const at = timeOf(s, 'valueAt', main?.at ?? 0.45)
    const p = ramp(s.t, at, 0.7, (x) => x)
    const segs = s.items.slice(1, 6)
    const [n, unit] = splitNum(main?.value || main?.text || '')
    // 大数字靠右，单位在数字下面
    c.save()
    c.globalAlpha *= ramp(s.t, at - 0.1, 0.2)
    setFace(c, th.numFont, 170 * th.numScale, 700)
    c.fillStyle = th.cardAc
    c.textAlign = 'right'
    c.textBaseline = 'alphabetic'
    c.fillText(countText(n, p), w - PAD, y + 182, segs.length ? w * 0.52 : w - PAD * 2)
    if (unit) {
      setFace(c, 'sans', 44, 800)
      c.fillStyle = th.cardText
      c.fillText(unit, w - PAD, y + 238)
    }
    c.restore()
    if (!segs.length) return
    // 左边一条竖线上的节点
    const x0 = PAD + 12,
      top = y + 56
    const gap = Math.min(72, (h - 70 - top) / Math.max(1, segs.length - 1))
    fillRR(c, { x: x0 - 2, y: top, w: 4, h: gap * (segs.length - 1) }, 2, th.cardChip)
    segs.forEach((it, i) => {
      const sp = ramp(s.t, itemAt(s, i + 1, at + 0.8, 0.45), 0.4)
      const ny = top + i * gap
      const hot = it.mark === 'hot'
      if (i > 0) fillRR(c, { x: x0 - 2, y: ny - gap, w: 4, h: gap * sp }, 2, th.accent)
      c.beginPath()
      c.arc(x0, ny, 11, 0, Math.PI * 2)
      c.fillStyle = nodeColor(th, sp > 0.5, hot)
      c.fill()
      c.save()
      c.globalAlpha *= 0.35 + 0.65 * sp
      setFace(c, 'sans', 28, hot ? 800 : 700)
      c.fillStyle = hot && sp > 0.5 ? th.warn : th.cardText
      c.textAlign = 'left'
      c.textBaseline = 'middle'
      c.fillText(it.text, x0 + 30, ny, w * 0.4)
      c.restore()
    })
  }
}
const numCompare: StudioCard = {
  size: () => ({ w: 912, h: 560 }),
  draw: (c, th, s, w, h) => {
    const y = studioFrame(c, th, s, w, h)
    const [a, b, delta] = s.items
    const base = h - (th.bar ? 104 : 90),
      top = y + 86
    const maxH = base - top
    const max = Math.max(1, Math.abs(a?.num ?? 0), Math.abs(b?.num ?? 0))
    fillRR(c, { x: PAD, y: base, w: w - PAD * 2, h: 2 }, 1, th.cardLine)
    const bar = (it: typeof a, i: number, cx: number, active: boolean): void => {
      if (!it) return
      const at = itemAt(s, i, 0.45, 0.6)
      const p = ramp(s.t, at, 0.6)
      if (p <= 0) return
      const bh = Math.max(10, maxH * (Math.abs(it.num ?? 0) / max)) * p
      fillRR(c, { x: cx - 76, y: base - bh, w: 152, h: bh }, 6, active ? th.accent : th.cardChip)
      c.save()
      c.globalAlpha *= p
      bigNum(c, th, it.value || '', cx, base - bh - 18, 56, active ? th.cardAc : th.cardMuted, p, 26, active ? th.cardText : th.cardMuted, 'center')
      setFace(c, 'sans', 26, 700)
      c.fillStyle = active ? th.cardText : th.cardMuted
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(it.text, cx, base + 34, 300)
      c.restore()
    }
    bar(a, 0, PAD + 150, false)
    bar(b, 1, w - PAD - 150, true)
    const cy = top + maxH * 0.42
    if (delta) {
      const p = ramp(s.t, itemAt(s, 2, 0.45, 0.6), 0.36)
      c.save()
      c.globalAlpha *= p
      c.translate(w / 2, cy)
      c.scale(0.8 + 0.2 * p, 0.8 + 0.2 * p)
      c.beginPath()
      c.roundRect(-120, -56, 240, 112, 18)
      c.fillStyle = th.light ? '#FFFFFF' : th.base
      c.fill()
      c.strokeStyle = th.accent
      c.lineWidth = 2.5
      c.stroke()
      setFace(c, 'sans', 22, 700)
      c.fillStyle = th.cardMuted
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(delta.text, 0, -24, 210)
      bigNum(c, th, delta.value || '', 0, 36, 44, th.cardAc, p, 22, th.cardText, 'center')
      c.restore()
    } else {
      const p = ramp(s.t, itemAt(s, 1, 0.45, 0.6) - 0.2, 0.3)
      c.save()
      c.globalAlpha *= p
      c.strokeStyle = th.cardAc
      c.lineWidth = 5
      c.lineCap = 'round'
      c.beginPath()
      c.moveTo(w / 2 - 40, cy)
      c.lineTo(w / 2 + 40, cy)
      c.moveTo(w / 2 + 20, cy - 20)
      c.lineTo(w / 2 + 40, cy)
      c.lineTo(w / 2 + 20, cy + 20)
      c.stroke()
      c.restore()
    }
  }
}
const percent: StudioCard = {
  size: () => ({ w: 912, h: 540 }),
  draw: (c, th, s, w, h) => {
    const y = studioFrame(c, th, s, w, h)
    const main = s.items[0]
    const v = main?.num ?? 0
    const at = timeOf(s, 'ringAt', main?.at ?? 0.4)
    const p = ramp(s.t, at, 0.9, eOut)
    const r = 170,
      cx = w / 2,
      cy = y + 36 + r
    // 半圆仪表：从左往右填
    c.save()
    c.lineCap = 'butt'
    c.lineWidth = 34
    c.strokeStyle = th.cardChip
    c.beginPath()
    c.arc(cx, cy, r, Math.PI, Math.PI * 2)
    c.stroke()
    c.strokeStyle = th.accent
    c.beginPath()
    c.arc(cx, cy, r, Math.PI, Math.PI + Math.PI * Math.min(1, Math.max(0, v / 100)) * p)
    c.stroke()
    // 两端的刻度
    fillRR(c, { x: cx - r - 24, y: cy + 4, w: 48, h: 4 }, 2, th.cardLine)
    fillRR(c, { x: cx + r - 24, y: cy + 4, w: 48, h: 4 }, 2, th.cardLine)
    c.restore()
    const [n, unit] = splitNum(main?.value || main?.text || '')
    bigNum(c, th, countText(n, p) + (unit || '%'), cx, cy - 18, 92, th.cardText, 1, 36, th.cardText, 'center')
    s.items.slice(1, 3).forEach((it, i) => {
      const q = ramp(s.t, itemAt(s, i + 1, at + 0.6, 0.5), 0.36)
      c.save()
      c.globalAlpha *= q
      const st: TStyle = i === 0 ? titleStyle(th, 36) : { family: 'sans', size: 24, weight: 500, color: th.cardMuted, hot: th.cardText }
      const fit = fitRich(c, it.text, st, w - PAD * 2, 1, 20)
      drawLines(c, fit.lines, cx, cy + 56 + i * 52, { ...st, size: fit.size }, 1.3, 'center', i === 0 ? { fx: 'underline', p: ramp(s.t, timeOf(s, 'hlAt', at + 1.4), 0.5), band: th.accent } : {})
      c.restore()
    })
  }
}
const bars: StudioCard = {
  size: () => ({ w: 912, h: 580 }),
  draw: (c, th, s, w, h) => {
    const y = studioFrame(c, th, s, w, h)
    const items = s.items.slice(0, 6)
    const n = Math.max(1, items.length)
    const max = Math.max(1, ...items.map((x) => x.num ?? 0))
    const span = w - PAD * 2,
      colW = span / n,
      bw = Math.min(96, colW * 0.56)
    const base = h - (th.bar ? 132 : 118),
      top = y + 72
    const maxH = base - top
    fillRR(c, { x: PAD, y: base, w: span, h: 2 }, 1, th.cardLine)
    items.forEach((it, i) => {
      const at = itemAt(s, i, 0.5, 0.35)
      const p = ramp(s.t, at, 0.6)
      const cx = PAD + colW * (i + 0.5)
      const hot = it.mark === 'hot'
      const bh = Math.max(6, maxH * ((it.num ?? 0) / max)) * p
      fillRR(c, { x: cx - bw / 2, y: base - bh, w: bw, h: bh }, 4, hot ? th.accent : th.cardChip)
      c.save()
      c.globalAlpha *= p
      setFace(c, th.numFont, 32 * th.numScale, 700)
      c.fillStyle = hot ? th.cardAc : th.cardText
      c.textAlign = 'center'
      c.textBaseline = 'alphabetic'
      c.fillText(countText(it.value, p), cx, base - bh - 14, colW - 8)
      c.restore()
      const st: TStyle = { family: 'sans', size: 24, weight: hot ? 800 : 600, color: hot ? th.cardAc : th.cardText }
      const fit = fitRich(c, it.text, st, colW - 14, 2, 16)
      drawLines(c, fit.lines, cx, base + 32, { ...st, size: fit.size }, 1.25, 'center')
    })
  }
}
const timeline: StudioCard = {
  size: (s) => {
    const n = Math.min(8, s.items.length)
    return { w: s.layout === 'C' ? 888 : 912, h: Math.max(440, 200 + n * 104) }
  },
  draw: (c, th, s, w, h) => {
    const y = studioFrame(c, th, s, w, h) + 44
    const items = s.items.slice(0, 8)
    const rowH = Math.min(104, (h - 56 - y) / Math.max(1, items.length))
    const lit = (i: number): number => ramp(s.t, itemAt(s, i, 0.6, 0.7), 0.3)
    const shown = (i: number): number => ramp(s.t, 0.2 + 0.12 * i, 0.3)
    const lx = PAD + 12
    items.forEach((it, i) => {
      const ry = y + i * rowH
      const L = lit(i),
        S = shown(i),
        hot = it.mark === 'hot'
      if (i < items.length - 1) {
        fillRR(c, { x: lx - 2, y: ry, w: 4, h: rowH }, 2, th.cardChip)
        fillRR(c, { x: lx - 2, y: ry, w: 4, h: rowH * ramp(s.t, itemAt(s, i + 1, 0.6, 0.7) - 0.4, 0.4) }, 2, th.accent)
      }
      c.save()
      c.globalAlpha *= S
      c.fillStyle = nodeColor(th, L > 0.5, hot)
      c.fillRect(lx - 11, ry - 11, 22, 22)
      // 日期写成节点右边的胶囊
      setFace(c, 'sans', 26, 800)
      const cw = Math.min(w - lx - 34 - PAD, c.measureText(it.text).width + 30)
      c.beginPath()
      c.roundRect(lx + 30, ry - 19, cw, 38, 19)
      if (L > 0.5) {
        c.fillStyle = hot ? th.warn : th.light ? th.deep : th.accent
        c.fill()
      } else {
        c.strokeStyle = th.cardMuted
        c.lineWidth = 1.5
        c.stroke()
      }
      c.fillStyle = L > 0.5 ? (hot || th.light ? '#FFFFFF' : '#191C22') : th.cardMuted
      c.textAlign = 'left'
      c.textBaseline = 'middle'
      c.fillText(it.text, lx + 45, ry + 1, cw - 30)
      if (it.sub) {
        setFace(c, 'sans', 22, 500)
        c.fillStyle = mix(th.light ? '#B8BCC2' : '#5A606A', th.cardText, L)
        c.fillText(it.sub, lx + 32, ry + 42, w - lx - 32 - PAD)
      }
      c.restore()
    })
  }
}
export const STUDIO_DATA_A: Record<string, StudioCard> = { number, 'num-compare': numCompare, percent, bars, timeline }
export { rgba, tickBadge, activeItem, textWidth }
