/**
 * 讲解板干货风 · B 数据卡（续）：对比表（斑马行、行多自动翻页）、算账拆解（算式砖）、趋势折线（阶梯线）、省时提分（两幕：打勾 → 刻度尺）。
 */
import { fillRR } from './fxCleanKit'
import { eOut, ramp, setFace, STUDIO_INK, type C, type Studio } from './fxBoardTheme'
import { tickBadge } from './fxBoardDraw'
import { drawLines, fitRich, type TStyle } from './fxBoardText'
import { itemAt, timeOf, type BoardSpec, type StudioCard } from './fxBoardSpec'
import { bigNum, PAD, studioFrame, titleStyle } from './fxBoardStudioData'

const MARKS = new Set(['✓', '✕', '√', '×', '✔', '✗'])
/** 每页几行：B 上卡下人 ≤ 4，C 全屏 ≤ 8；格子要折行时再少一些 */
export function tablePages(s: BoardSpec): Array<[number, number]> {
  const rows = s.items.slice(1, 13)
  const long = rows.some((r) => r.cells.some((x) => x.length > 9))
  const cap = s.layout === 'C' ? (long ? 6 : 8) : long ? 3 : 4
  const n = Math.max(1, rows.length)
  const P = Math.ceil(n / cap)
  const out: Array<[number, number]> = []
  let st = 0
  for (let p = 0; p < P; p++) {
    const k = Math.floor(n / P) + (p < n % P ? 1 : 0)
    out.push([st, st + k])
    st += k
  }
  return out
}
function cell(c: C, th: Studio, text: string, x: number, y: number, w: number, size: number, color: string, weight: number, p: number): void {
  if (MARKS.has(text.trim())) {
    tickBadge(c, th, x + w / 2, y, 40, /[✓√✔]/.test(text), p)
    return
  }
  const st: TStyle = { family: 'sans', size, weight, color }
  const fit = fitRich(c, text, st, w - 20, 2, 20)
  drawLines(c, fit.lines, x + w / 2, y - (fit.lines.length - 1) * fit.size * 0.62, { ...st, size: fit.size }, 1.24, 'center')
}
const table: StudioCard = {
  size: (s) => {
    const pages = tablePages(s)
    const most = Math.max(...pages.map(([a, b]) => b - a))
    return { w: s.layout === 'C' ? 888 : 912, h: 270 + 80 + most * 84 }
  },
  draw: (c, th, s, w, h) => {
    const y = studioFrame(c, th, s, w, h) + 36
    const head = s.items[0]?.cells ?? []
    const rows = s.items.slice(1, 13)
    const cols = Math.max(2, head.length, ...rows.map((r) => r.cells.length))
    const first = Math.round((w - PAD * 2) * (cols >= 4 ? 0.3 : cols === 3 ? 0.34 : 0.42))
    const rest = (w - PAD * 2 - first) / (cols - 1)
    const colX = (j: number): number => PAD + (j === 0 ? 0 : first + rest * (j - 1))
    const colW = (j: number): number => (j === 0 ? first : rest)
    const pages = tablePages(s)
    const headAt = timeOf(s, 'headAt', 0.25)
    const rowAt = (i: number): number => s.items[i + 1]?.at ?? headAt + 0.4 + 0.45 * i
    let page = 0
    pages.forEach(([a], p) => {
      if (p > 0 && s.t >= rowAt(a) - 0.3) page = p
    })
    // 表头：一排强调色描边胶囊
    const hp = ramp(s.t, headAt, 0.3)
    c.save()
    c.globalAlpha *= hp
    head.forEach((x, j) => {
      const last = j === head.length - 1 && j > 0
      setFace(c, 'sans', 22, 800)
      const tw = Math.min(colW(j) - 16, c.measureText(x).width + 30)
      const x0 = j === 0 ? colX(0) : colX(j) + (colW(j) - tw) / 2
      c.beginPath()
      c.roundRect(x0, y - 18, tw, 36, 18)
      if (last) {
        c.fillStyle = th.accent
        c.fill()
      } else {
        c.strokeStyle = th.accent
        c.lineWidth = 2
        c.stroke()
      }
      c.fillStyle = last ? STUDIO_INK : th.cardText
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(x, x0 + tw / 2, y + 1, tw - 16)
    })
    c.restore()
    if (pages.length > 1)
      pages.forEach((_, p) => {
        c.fillStyle = p === page ? th.accent : th.cardChip
        c.fillRect(w - PAD - (pages.length - 1 - p) * 22 - 12, y - 6, 12, 12)
      })
    const [a, b] = pages[page]!
    const flip = page > 0 ? ramp(s.t, rowAt(a) - 0.3, 0.24) : 1
    for (let i = a; i < b; i++) {
      const r = rows[i]!
      const at = rowAt(i)
      const p = ramp(s.t, at, 0.36)
      if (p <= 0) continue
      const ry = y + 76 + (i - a) * 84
      c.save()
      c.globalAlpha *= p * flip
      c.translate((1 - p) * -14, 0)
      // 斑马行：隔行浅底；★ 行强调色淡底 + 左端色块
      if (r.mark === 'hot') {
        fillRR(c, { x: PAD - 10, y: ry - 38, w: w - PAD * 2 + 20, h: 76 }, 6, th.hlSoft)
        c.fillStyle = th.accent
        c.fillRect(PAD - 10, ry - 38, 6, 76)
      } else if ((i - a) % 2 === 0) fillRR(c, { x: PAD - 10, y: ry - 38, w: w - PAD * 2 + 20, h: 76 }, 6, th.light ? 'rgba(18,22,28,0.05)' : 'rgba(255,255,255,0.06)')
      r.cells.slice(0, cols).forEach((x, j) => {
        if (j === 0) {
          setFace(c, 'sans', 28, 800)
          c.fillStyle = th.cardText
          c.textAlign = 'left'
          c.textBaseline = 'middle'
          c.fillText(x, colX(0) + 14, ry, colW(0) - 20)
        } else cell(c, th, x, colX(j), ry, colW(j), 26, th.cardText, 600, ramp(s.t, at + 0.2, 0.25))
      })
      c.restore()
    }
  }
}
/** 算式砖之间的 + / − / = 号（画出来，不用字） */
function op(c: C, kind: '+' | '-' | '=', x: number, y: number, color: string): void {
  c.save()
  c.strokeStyle = color
  c.lineWidth = 5
  c.lineCap = 'round'
  c.beginPath()
  if (kind === '=') {
    c.moveTo(x - 12, y - 7)
    c.lineTo(x + 12, y - 7)
    c.moveTo(x - 12, y + 7)
    c.lineTo(x + 12, y + 7)
  } else {
    c.moveTo(x - 12, y)
    c.lineTo(x + 12, y)
    if (kind === '+') {
      c.moveTo(x, y - 12)
      c.lineTo(x, y + 12)
    }
  }
  c.stroke()
  c.restore()
}
const OP_W = 44,
  BRICK_H = 112
const formula: StudioCard = {
  size: (s) => ({ w: 912, h: 210 + Math.ceil(Math.max(1, s.items.length - 1) / 3) * (BRICK_H + 26) + 140 }),
  draw: (c, th, s, w, h) => {
    const y = studioFrame(c, th, s, w, h) + 30
    const parts = s.items.slice(0, -1)
    const result = s.items[s.items.length - 1]
    const bw = (w - PAD * 2 - OP_W * 3) / 3
    const brickBg = th.light ? 'rgba(18,22,28,0.05)' : 'rgba(255,255,255,0.07)'
    parts.forEach((it, i) => {
      const p = ramp(s.t, itemAt(s, i, 0.4, 0.4), 0.36)
      if (p <= 0) return
      const row = Math.floor(i / 3),
        k = i % 3
      const x = PAD + k * (bw + OP_W) + OP_W,
        by = y + row * (BRICK_H + 26)
      const neg = /^[-−]/.test(it.value)
      c.save()
      c.globalAlpha *= p
      c.translate(0, (1 - p) * 14)
      if (i > 0) op(c, neg ? '-' : '+', x - OP_W / 2, by + BRICK_H / 2, th.cardMuted)
      fillRR(c, { x, y: by, w: bw, h: BRICK_H }, 8, brickBg)
      c.fillStyle = th.accent
      c.fillRect(x, by, 4, BRICK_H)
      setFace(c, 'sans', 22, 600)
      c.fillStyle = th.cardMuted
      c.textAlign = 'left'
      c.textBaseline = 'middle'
      c.fillText(it.text, x + 20, by + 30, bw - 32)
      bigNum(c, th, it.value.replace(/^[-−+]/, ''), x + 20, by + 88, 40, th.cardText, 1, 20, th.cardMuted)
      c.restore()
    })
    if (!result) return
    const at = timeOf(s, 'resultAt', result.at ?? itemAt(s, parts.length, 0.4, 0.4) + 0.3)
    const p = ramp(s.t, at, 0.4)
    if (p <= 0) return
    const ry = y + Math.ceil(Math.max(1, parts.length) / 3) * (BRICK_H + 26)
    c.save()
    c.globalAlpha *= p
    c.translate(0, (1 - p) * 14)
    op(c, '=', PAD + OP_W / 2, ry + 60, th.cardAc)
    fillRR(c, { x: PAD + OP_W, y: ry, w: w - PAD * 2 - OP_W, h: 120 }, 10, th.accent)
    setFace(c, 'sans', 30, 800)
    c.fillStyle = STUDIO_INK
    c.textAlign = 'left'
    c.textBaseline = 'middle'
    c.fillText(result.text, PAD + OP_W + 28, ry + 60, w * 0.4)
    bigNum(c, th, result.value, w - PAD - 28, ry + 86, 72, STUDIO_INK, ramp(s.t, at, 0.7, (x) => x), 28, STUDIO_INK, 'right')
    c.restore()
  }
}
const line: StudioCard = {
  size: () => ({ w: 912, h: 600 }),
  draw: (c, th, s, w, h) => {
    const y = studioFrame(c, th, s, w, h) + 70
    const pts = s.items.filter((x) => typeof x.num === 'number').slice(0, 8)
    if (pts.length < 2) return
    const max = Math.max(...pts.map((x) => x.num!)) * 1.15
    const x0 = PAD + 20,
      x1 = w - PAD - 20,
      y1 = h - (th.bar ? 124 : 110),
      top = y + 20
    const px = (i: number): number => x0 + ((x1 - x0) * i) / (pts.length - 1)
    const py = (v: number): number => y1 - ((y1 - top) * v) / max
    // 横向虚线网格
    c.save()
    c.strokeStyle = th.cardLine
    c.lineWidth = 1.5
    c.setLineDash([8, 8])
    for (let j = 0; j <= 3; j++) {
      const gy = top + ((y1 - top) * j) / 3
      c.beginPath()
      c.moveTo(x0, gy)
      c.lineTo(x1, gy)
      c.stroke()
    }
    c.restore()
    const at = timeOf(s, 'lineAt', 0.5),
      dur = timeOf(s, 'lineDur', 1.2)
    const p = ramp(s.t, at, dur, (q) => q)
    const hotI = Math.max(0, pts.findIndex((x) => x.mark === 'hot')) || pts.length - 1
    // 阶梯折线：先水平再垂直
    c.save()
    c.beginPath()
    c.rect(x0 - 30, 0, (x1 - x0 + 60) * p + 30, h)
    c.clip()
    c.beginPath()
    pts.forEach((v, i) => {
      if (!i) c.moveTo(px(0), py(v.num!))
      else {
        c.lineTo(px(i), py(pts[i - 1]!.num!))
        c.lineTo(px(i), py(v.num!))
      }
    })
    c.strokeStyle = th.accent
    c.lineWidth = 5
    c.lineJoin = 'miter'
    c.stroke()
    pts.forEach((v, i) => {
      c.fillStyle = i === hotI ? th.accent : th.light ? '#FFFFFF' : th.base
      c.fillRect(px(i) - 7, py(v.num!) - 7, 14, 14)
      c.strokeStyle = th.accent
      c.lineWidth = 3
      c.strokeRect(px(i) - 7, py(v.num!) - 7, 14, 14)
      if (i === hotI) return
      setFace(c, th.numFont, 24 * th.numScale, 700)
      c.fillStyle = th.cardText
      c.textAlign = 'center'
      c.textBaseline = 'alphabetic'
      c.fillText(v.value, px(i), py(v.num!) - 18)
    })
    c.restore()
    pts.forEach((v, i) => {
      setFace(c, 'sans', pts.length > 6 ? 20 : 24, 600)
      c.fillStyle = th.cardMuted
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(v.text, px(i), y1 + 34, (x1 - x0) / pts.length)
    })
    const hp = ramp(s.t, timeOf(s, 'hotAt', at + dur), 0.4, eOut)
    if (hp > 0) {
      const hv = pts[hotI]!
      const hx = px(hotI),
        hy = py(hv.num!)
      // 脉冲圆：一圈圈往外扩
      const ph = ((s.t - at - dur) * 0.9) % 1
      c.save()
      c.globalAlpha *= hp * (1 - Math.max(0, ph))
      c.strokeStyle = th.accent
      c.lineWidth = 3
      c.beginPath()
      c.arc(hx, hy, 12 + 26 * Math.max(0, ph), 0, Math.PI * 2)
      c.stroke()
      c.restore()
      c.save()
      c.globalAlpha *= hp
      setFace(c, th.numFont, 44 * th.numScale, 700)
      c.fillStyle = th.cardAc
      c.textAlign = hotI === pts.length - 1 ? 'right' : 'center'
      c.textBaseline = 'alphabetic'
      const label = hv.value + (s.kind ? ' ' + s.kind : '')
      c.fillText(label, hotI === pts.length - 1 ? hx + 14 : hx, hy - 30)
      c.restore()
    }
  }
}
const savescore: StudioCard = {
  size: () => ({ w: 912, h: 560 }),
  draw: (c, th, s, w, h) => {
    const rows = s.items.filter((x) => !x.value).slice(0, 3)
    const score = s.items.find((x) => x.value)
    const [from = 72, to = 95] = (score?.value ?? '72→95').split(/→|->|~|到/).map((x) => Number(x.trim()))
    const scoreAt = timeOf(s, 'scoreAt', Math.max(2.2, s.dur - 1.8))
    const swap = ramp(s.t, scoreAt - 0.35, 0.35)
    const y = studioFrame(c, th, s, w, h) + 40
    // 第一幕：几枚胶囊依次被打勾
    c.save()
    c.globalAlpha *= 1 - swap
    const gap = 30
    setFace(c, 'sans', 40, 800)
    const ws = rows.map((it) => c.measureText(it.text).width + 130)
    let x = (w - (ws.reduce((a, b) => a + b, 0) + gap * Math.max(0, rows.length - 1))) / 2
    rows.forEach((it, i) => {
      const at = it.at ?? 0.6 + 0.5 * i
      const p = ramp(s.t, at, 0.4)
      const cy = y + 120
      c.save()
      c.globalAlpha *= p
      c.translate(0, (1 - p) * 16)
      c.beginPath()
      c.roundRect(x, cy - 44, ws[i]!, 88, 44)
      c.strokeStyle = th.accent
      c.lineWidth = 3
      c.stroke()
      setFace(c, 'sans', 40, 800)
      c.fillStyle = th.cardText
      c.textAlign = 'left'
      c.textBaseline = 'middle'
      c.fillText(it.text, x + 36, cy + 1)
      tickBadge(c, th, x + ws[i]! - 50, cy, 46, true, ramp(s.t, at + 0.55, 0.25))
      c.restore()
      x += ws[i]! + gap
    })
    c.restore()
    if (swap <= 0) return
    // 第二幕：刻度尺上指针从 from 滑到 to，分数大字跟着滚
    c.save()
    c.globalAlpha *= swap
    const p = ramp(s.t, scoreAt, 1, eOut)
    const v = from + (to - from) * p
    setFace(c, th.numFont, 120 * th.numScale, 700)
    c.fillStyle = th.cardAc
    c.textAlign = 'left'
    c.textBaseline = 'alphabetic'
    c.fillText(String(Math.round(v)), PAD, y + 120)
    const nw = c.measureText(String(Math.round(to))).width
    if (score?.text) {
      setFace(c, 'sans', 24, 800)
      c.fillStyle = th.cardMuted
      c.fillText(score.text, PAD + 4, y + 158)
    }
    const st = titleStyle(th, 42)
    const fit = fitRich(c, s.kind || '整体提了一档', st, w - PAD * 2 - nw - 40, 2, 26)
    drawLines(c, fit.lines, PAD + nw + 40, y + 60, { ...st, size: fit.size }, 1.25)
    const rx0 = PAD + 10,
      rx1 = w - PAD - 10,
      ry = y + 250
    const lo = Math.max(0, Math.floor(Math.min(from, to) / 10) * 10 - 10),
      hi = Math.min(100, Math.ceil(Math.max(from, to) / 10) * 10 + 10)
    const rx = (q: number): number => rx0 + ((rx1 - rx0) * (q - lo)) / Math.max(1, hi - lo)
    fillRR(c, { x: rx0, y: ry - 3, w: rx1 - rx0, h: 6 }, 3, th.cardChip)
    fillRR(c, { x: rx(from), y: ry - 3, w: Math.max(0, rx(v) - rx(from)), h: 6 }, 3, th.accent)
    for (let q = lo; q <= hi; q += 5) {
      const major = q % 10 === 0
      c.fillStyle = th.cardMuted
      c.fillRect(rx(q) - 1, ry + 10, 2, major ? 18 : 10)
      if (major) {
        setFace(c, 'sans', 20, 600)
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.fillText(String(q), rx(q), ry + 46)
      }
    }
    c.fillStyle = th.cardMuted
    c.fillRect(rx(from) - 2, ry - 22, 4, 22)
    c.fillStyle = th.accent
    c.beginPath()
    c.moveTo(rx(v), ry - 6)
    c.lineTo(rx(v) - 14, ry - 30)
    c.lineTo(rx(v) + 14, ry - 30)
    c.closePath()
    c.fill()
    c.restore()
  }
}
export const STUDIO_DATA_B: Record<string, StudioCard> = { table, formula, line, savescore }
