/**
 * 讲解板干货风 · B 步骤与互动卡：分步指引（横排步骤块）、对照打勾（两列方格）、留言答疑（大字提问 + 竖轨回答）、三件套（阶梯三块）。
 */
import { fillRR } from './fxCleanKit'
import { ramp, setFace, STUDIO_INK, type C, type Studio } from './fxBoardTheme'
import { tickBadge } from './fxBoardDraw'
import { drawLines, fitRich, type TStyle } from './fxBoardText'
import { activeItem, itemAt, timeOf, type StudioCard } from './fxBoardSpec'
import { frameTop, PAD, studioFrame } from './fxBoardStudioData'

const soft = (th: Studio): string => (th.light ? 'rgba(18,22,28,0.05)' : 'rgba(255,255,255,0.06)')
/** 块与块之间的小箭头 */
function chevron(c: C, x: number, y: number, color: string): void {
  c.save()
  c.strokeStyle = color
  c.lineWidth = 4
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.beginPath()
  c.moveTo(x - 6, y - 12)
  c.lineTo(x + 6, y)
  c.lineTo(x - 6, y + 12)
  c.stroke()
  c.restore()
}
const STEP_H = 250
const steps: StudioCard = {
  size: (s) => ({ w: 912, h: 210 + (Math.min(6, s.items.length) > 3 ? 2 : 1) * (STEP_H + 24) }),
  draw: (c, th, s, w, h) => {
    const y = studioFrame(c, th, s, w, h) + 30
    const items = s.items.slice(0, 6)
    const rows = items.length > 3 ? 2 : 1
    const cols = Math.max(1, Math.ceil(items.length / rows))
    const gap = 40
    const bw = (w - PAD * 2 - gap * (cols - 1)) / cols
    const now = activeItem(s, 0.5, 0.8)
    items.forEach((it, i) => {
      const at = itemAt(s, i, 0.5, 0.8)
      // 负数时刻 = 之前已经讲完（中途切回人物后接着讲）
      const p = at < 0 ? 1 : ramp(s.t, at, 0.36)
      if (p <= 0) return
      const r = Math.floor(i / cols),
        k = i % cols
      const x = PAD + k * (bw + gap),
        by = y + r * (STEP_H + 24)
      const active = i === now
      const done = i < now
      c.save()
      c.globalAlpha *= p
      c.translate(0, (1 - p) * 14)
      if (k > 0) chevron(c, x - gap / 2, by + STEP_H / 2, done || active ? th.accent : th.cardMuted)
      fillRR(c, { x, y: by, w: bw, h: STEP_H }, 8, active ? th.hlSoft : soft(th))
      if (active) {
        c.strokeStyle = th.accent
        c.lineWidth = 3
        c.beginPath()
        c.roundRect(x, by, bw, STEP_H, 8)
        c.stroke()
      }
      setFace(c, th.numFont, 64 * th.numScale, 700)
      c.fillStyle = active ? th.cardAc : th.cardMuted
      c.textAlign = 'left'
      c.textBaseline = 'alphabetic'
      c.fillText(String(i + 1).padStart(2, '0'), x + 22, by + 76)
      const st: TStyle = { family: 'sans', size: 30, weight: 800, color: done ? th.cardMuted : th.cardText, hot: th.cardAc }
      const fit = fitRich(c, it.text, st, bw - 44, 2, 20)
      const used = drawLines(c, fit.lines, x + 22, by + 118, { ...st, size: fit.size }, 1.25)
      if (it.sub) {
        const sst: TStyle = { family: 'sans', size: 22, weight: 500, color: th.cardMuted }
        const f2 = fitRich(c, it.sub, sst, bw - 44, 2, 16)
        drawLines(c, f2.lines, x + 22, by + 112 + used + 6, { ...sst, size: f2.size }, 1.35)
      }
      if (done || it.mark === 'tick') tickBadge(c, th, x + bw - 30, by + 30, 34, true, ramp(s.t, itemAt(s, i + 1, 0.5, 0.8), 0.25))
      c.restore()
    })
  }
}
const ROW = 72
const checklist: StudioCard = {
  size: (s) => ({ w: 912, h: 230 + Math.ceil(Math.min(8, s.items.length) / 2) * ROW + (s.kind ? 90 : 0) }),
  draw: (c, th, s, w, h) => {
    const items = s.items.slice(0, 8)
    const marks = items.map((it, i) => it.markAt ?? itemAt(s, i, 0.5, 0.55) + 0.3)
    const ticked = items.filter((it, i) => it.mark !== 'x' && s.t >= marks[i]!).length
    const total = items.filter((it) => it.mark !== 'x').length
    const y = studioFrame(c, th, s, w, h, 44, 150) + 36
    // 页眉右侧的计数：勾选框 + 「n / m」
    const ty = frameTop(th, s)
    tickBadge(c, th, w - PAD - 118, ty, 34, true, 1)
    setFace(c, th.numFont, 34 * th.numScale, 700)
    c.fillStyle = th.cardAc
    c.textAlign = 'right'
    c.textBaseline = 'middle'
    c.fillText(`${ticked} / ${total}`, w - PAD, ty + 2)
    const per = Math.ceil(items.length / 2)
    const colW = (w - PAD * 2 - 30) / 2
    items.forEach((it, i) => {
      const at = itemAt(s, i, 0.5, 0.55)
      const p = ramp(s.t, at, 0.3)
      if (p <= 0) return
      const col = i < per ? 0 : 1
      const x = PAD + col * (colW + 30),
        ry = y + (i % per) * ROW
      const ok = it.mark !== 'x'
      const mp = ramp(s.t, marks[i]!, 0.25)
      c.save()
      c.globalAlpha *= p
      // 空方框，到时候打勾 / 画叉
      c.strokeStyle = th.cardMuted
      c.lineWidth = 2
      c.strokeRect(x + 2, ry - 17, 34, 34)
      tickBadge(c, th, x + 19, ry, 40, ok, mp)
      const st: TStyle = { family: 'sans', size: 28, weight: 600, color: !ok && mp > 0.5 ? th.cardMuted : th.cardText }
      const fit = fitRich(c, it.text, st, colW - 60, 2, 18)
      drawLines(c, fit.lines, x + 54, ry - (fit.lines.length - 1) * fit.size * 0.6, { ...st, size: fit.size }, 1.2)
      c.restore()
    })
    if (s.kind) {
      const vp = ramp(s.t, timeOf(s, 'verdictAt', itemAt(s, items.length, 0.5, 0.55) + 0.2), 0.36)
      c.save()
      c.globalAlpha *= vp
      const vy = h - (s.source ? 110 : 70) - (th.bar ? 10 : 0)
      fillRR(c, { x: PAD, y: vy - 32, w: w - PAD * 2, h: 64 }, 8, th.hlSoft)
      c.fillStyle = th.accent
      c.fillRect(PAD, vy - 32, 8, 64)
      const st: TStyle = { family: 'sans', size: 30, weight: 800, color: th.cardText, hot: th.cardAc }
      const fit = fitRich(c, s.kind, st, w - PAD * 2 - 50, 1, 20)
      drawLines(c, fit.lines, PAD + 30, vy, { ...st, size: fit.size })
      c.restore()
    }
  }
}
const qa: StudioCard = {
  size: (s) => ({ w: 912, h: 380 + Math.min(4, s.items.length) * 86 }),
  draw: (c, th, s, w, h) => {
    studioFrame(c, th, { ...s, title: '', note: '' }, w, h)
    const top = frameTop(th, { ...s, note: '' }) - 30
    // 提问：强调色小方块 + 提问的人（没写就不画）+ 大字问题
    c.fillStyle = th.accent
    c.fillRect(PAD, top + 6, 22, 22)
    if (s.note) {
      setFace(c, 'sans', 24, 700)
      c.fillStyle = th.cardMuted
      c.textAlign = 'left'
      c.textBaseline = 'middle'
      c.fillText(s.note, PAD + 38, top + 18, w - PAD * 2 - 40)
    }
    const qst: TStyle = { family: 'sans', size: 40, weight: 800, color: th.cardText, hot: th.cardAc }
    const fit = fitRich(c, s.title, qst, w - PAD * 2, 3, 26)
    const qh = drawLines(c, fit.lines, PAD, top + 76, { ...qst, size: fit.size }, 1.3)
    const ay = top + 76 + qh + 20
    const n = Math.min(4, s.items.length)
    const lastAt = n ? itemAt(s, n - 1, 0.8, 0.8) : 0
    // 回答：左边强调色竖轨 + 编号小圆
    const rail = ramp(s.t, itemAt(s, 0, 0.8, 0.8) - 0.2, Math.max(0.3, lastAt - itemAt(s, 0, 0.8, 0.8) + 0.4), (x) => x)
    if (n) fillRR(c, { x: PAD + 18, y: ay, w: 4, h: Math.max(0, (n - 1) * 86 + 20) * rail }, 2, th.accent)
    s.items.slice(0, 4).forEach((it, i) => {
      const p = ramp(s.t, itemAt(s, i, 0.8, 0.8), 0.36)
      if (p <= 0) return
      const ry = ay + 10 + i * 86
      c.save()
      c.globalAlpha *= p
      c.translate((1 - p) * -14, 0)
      c.beginPath()
      c.arc(PAD + 20, ry, 20, 0, Math.PI * 2)
      c.fillStyle = th.light ? th.deep : th.accent
      c.fill()
      setFace(c, th.numFont, 24 * th.numScale, 700)
      c.fillStyle = th.light ? '#FFFFFF' : STUDIO_INK
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(String(i + 1), PAD + 20, ry + 1)
      const st: TStyle = { family: 'sans', size: 28, weight: 700, color: th.cardText, hot: th.cardAc }
      const f2 = fitRich(c, it.text, st, w - PAD * 2 - 64, 2, 18)
      drawLines(c, f2.lines, PAD + 60, ry - (f2.lines.length - 1) * f2.size * 0.62, { ...st, size: f2.size }, 1.24, 'left', { fx: 'underline', p: ramp(s.t, it.markAt ?? 99, 0.5), band: th.accent })
      c.restore()
    })
  }
}
const TRIO_W = 300,
  TRIO_H = 290
const trio: StudioCard = {
  size: () => ({ w: 912, h: 600 }),
  draw: (c, th, s, w, h) => {
    const y = studioFrame(c, th, s, w, h) + 30
    const step = (w - PAD * 2 - TRIO_W) / 2
    const dy = Math.min(40, Math.max(0, (h - y - TRIO_H - 40) / 2))
    const lits = [0, 1, 2].map((i) => itemAt(s, i, 0.5, 0.8))
    const now = lits.reduce((k, at, i) => (s.t >= at ? i : k), -1)
    for (let i = 0; i < 3; i++) {
      const x = PAD + i * step,
        by = y + i * dy
      const p = ramp(s.t, 0.2 + 0.1 * i, 0.36)
      const lit = i === now
      c.save()
      c.globalAlpha *= p
      c.translate(0, (1 - p) * 18)
      c.shadowColor = 'rgba(0,0,0,0.22)'
      c.shadowBlur = 10
      c.shadowOffsetY = 4
      fillRR(c, { x, y: by, w: TRIO_W, h: TRIO_H }, 8, th.light ? '#FFFFFF' : th.base)
      c.restore()
      c.save()
      c.globalAlpha *= p * (now >= 0 && !lit ? 0.55 : 1)
      c.translate(0, (1 - p) * 18)
      c.strokeStyle = lit ? th.accent : th.cardLine
      c.lineWidth = lit ? 4 : 1.5
      c.beginPath()
      c.roundRect(x, by, TRIO_W, TRIO_H, 8)
      c.stroke()
      c.fillStyle = th.accent
      c.fillRect(x, by, TRIO_W, 6)
      setFace(c, th.numFont, 26 * th.numScale, 700)
      c.fillStyle = th.cardAc
      c.textBaseline = 'middle'
      c.textAlign = 'left'
      c.fillText(String(i + 1).padStart(2, '0'), x + 20, by + 42)
      setFace(c, 'sans', 28, 800)
      c.fillStyle = th.cardText
      c.fillText(s.items[i]?.text ?? '', x + 64, by + 42, TRIO_W - 80)
      const iy = by + 92,
        ix = x + 24,
        iw = TRIO_W - 48
      const a = ramp(s.t, lits[i]!, 0.9)
      if (i === 0)
        // 清单线条
        for (let j = 0; j < 4; j++) {
          tickBadge(c, th, ix + 14, iy + 20 + j * 46, 26, true, a * 4 - j)
          fillRR(c, { x: ix + 40, y: iy + 14 + j * 46, w: iw * (0.72 - (j % 2) * 0.2), h: 12 }, 3, th.cardChip)
        }
      else if (i === 1)
        // 小表格
        for (let r = 0; r < 4; r++) {
          if (r % 2 === 0) fillRR(c, { x: ix, y: iy + r * 46, w: iw, h: 40 }, 4, soft(th))
          for (let k = 0; k < 3; k++) {
            const cx = ix + (iw / 3) * (k + 0.5),
              cy = iy + 20 + r * 46
            if (r === 0 || k === 0) fillRR(c, { x: cx - 24, y: cy - 5, w: 48, h: 10 }, 3, r === 0 ? th.accent : th.cardChip)
            else tickBadge(c, th, cx, cy, 24, (r + k) % 3 !== 0, a * 4 - r)
          }
        }
      else {
        // 两个短气泡
        const bub = (bx: number, bw: number, by2: number, me: boolean, k: number): void => {
          c.save()
          c.globalAlpha *= Math.max(0, Math.min(1, a * 3 - k))
          fillRR(c, { x: bx, y: by2, w: bw, h: 50 }, 12, me ? th.accent : th.cardChip)
          fillRR(c, { x: bx + 16, y: by2 + 20, w: bw * 0.55, h: 10 }, 3, me ? 'rgba(18,22,28,0.35)' : th.cardLine)
          c.restore()
        }
        bub(ix, iw * 0.72, iy + 10, false, 0)
        bub(ix + iw * 0.3, iw * 0.7, iy + 90, true, 1)
      }
      c.restore()
    }
  }
}
export const STUDIO_TEXT_B: Record<string, StudioCard> = { steps, checklist, qa, trio }
