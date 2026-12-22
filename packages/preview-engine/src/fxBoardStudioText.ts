/**
 * 讲解板干货风 · B 原文与互动卡：误解与真相（左右两半）、条文摘录（一页文件 + 波浪线）、截图圈点（圆角屏幕 + 圆钉引线）、对话复述（逐条记录）。
 */
import { coverPict, fillRR } from './fxCleanKit'
import { ramp, setFace, STUDIO_INK, type C } from './fxBoardTheme'
import { drawLines, drawSegs, fitRich, textWidth, type Seg, type TStyle } from './fxBoardText'
import { itemAt, timeOf, type StudioCard } from './fxBoardSpec'
import { PAD, studioFrame } from './fxBoardStudioData'

/** 半块里的小标签（左上） */
const tagText = (c: C, text: string, x: number, y: number, color: string): void => {
  if (!text) return
  setFace(c, 'sans', 22, 800)
  c.fillStyle = color
  c.textAlign = 'left'
  c.textBaseline = 'middle'
  c.fillText(text, x, y)
}
const compare: StudioCard = {
  size: () => ({ w: 912, h: 420 }),
  draw: (c, th, s, w, h) => {
    const y = studioFrame(c, th, s, w, h) + 24
    const [a, b] = s.items
    const strikeAt = timeOf(s, 'strikeAt', a?.at !== undefined ? a.at + 0.8 : 1)
    const rightAt = timeOf(s, 'rightAt', b?.at ?? strikeAt + 0.5)
    const mid = 64
    const hw = (w - PAD * 2 - mid) / 2,
      bh = h - y - (th.bar ? 54 : 40)
    if (a) {
      const p = ramp(s.t, a.at ?? 0.3, 0.36)
      c.save()
      c.globalAlpha *= p
      fillRR(c, { x: PAD, y, w: hw, h: bh }, 8, th.light ? 'rgba(18,22,28,0.07)' : 'rgba(255,255,255,0.07)')
      tagText(c, a.value ? a.text : '常听说', PAD + 24, y + 32, th.cardMuted)
      const sp = ramp(s.t, strikeAt, 0.35)
      const st: TStyle = { family: 'sans', size: 30, weight: 700, color: sp > 0.5 ? th.cardMuted : th.cardText }
      const fit = fitRich(c, a.value || a.text, st, hw - 48, 4, 20)
      drawLines(c, fit.lines, PAD + 24, y + 80, { ...st, size: fit.size }, 1.4)
      // 整块斜线划掉
      if (sp > 0) {
        c.save()
        c.beginPath()
        c.rect(PAD, y, hw, bh)
        c.clip()
        c.strokeStyle = th.warn
        c.lineWidth = 5
        c.lineCap = 'round'
        c.beginPath()
        c.moveTo(PAD + 16, y + bh - 16)
        c.lineTo(PAD + 16 + (hw - 32) * sp, y + bh - 16 - (bh - 32) * sp)
        c.stroke()
        c.restore()
      }
      c.restore()
    }
    // 中间的圆形箭头
    const cx = PAD + hw + mid / 2,
      cy = y + bh / 2
    const ap = ramp(s.t, rightAt - 0.2, 0.3)
    c.save()
    c.globalAlpha *= ap
    c.beginPath()
    c.arc(cx, cy, 26, 0, Math.PI * 2)
    c.fillStyle = th.accent
    c.fill()
    c.strokeStyle = STUDIO_INK
    c.lineWidth = 4
    c.lineCap = 'round'
    c.lineJoin = 'round'
    c.beginPath()
    c.moveTo(cx - 10, cy)
    c.lineTo(cx + 10, cy)
    c.moveTo(cx + 2, cy - 8)
    c.lineTo(cx + 10, cy)
    c.lineTo(cx + 2, cy + 8)
    c.stroke()
    c.restore()
    if (b) {
      const p = ramp(s.t, rightAt, 0.36)
      const x = PAD + hw + mid
      c.save()
      c.globalAlpha *= p
      c.translate((1 - p) * 16, 0)
      fillRR(c, { x, y, w: hw, h: bh }, 8, th.hlSoft)
      c.strokeStyle = th.accent
      c.lineWidth = 2
      c.beginPath()
      c.roundRect(x, y, hw, bh, 8)
      c.stroke()
      tagText(c, b.value ? b.text : '实际是', x + 24, y + 32, th.cardAc)
      const st: TStyle = { family: 'sans', size: 32, weight: 800, color: th.cardText, hot: th.cardAc }
      const fit = fitRich(c, b.value || b.text, st, hw - 48, 4, 20)
      drawLines(c, fit.lines, x + 24, y + 80, { ...st, size: fit.size }, 1.4, 'left', { fx: 'underline', p: ramp(s.t, timeOf(s, 'hlAt', rightAt + 0.4), 0.5), band: th.accent })
      c.restore()
    }
  }
}
/** 重点句下面的波浪线（p 是长出来的进度） */
function wave(c: C, x: number, y: number, w: number, p: number, color: string): void {
  if (p <= 0 || w <= 0) return
  c.save()
  c.strokeStyle = color
  c.lineWidth = 3.5
  c.lineCap = 'round'
  c.beginPath()
  const end = x + w * p
  for (let gx = x; gx <= end; gx += 3) {
    const gy = y + Math.sin(((gx - x) / 14) * Math.PI) * 4
    if (gx === x) c.moveTo(gx, gy)
    else c.lineTo(gx, gy)
  }
  c.stroke()
  c.restore()
}
const doc: StudioCard = {
  size: () => ({ w: 912, h: 640 }),
  draw: (c, th, s, w, h) => {
    const body = s.items[0]
    const from = body?.sub || s.note
    const y = studioFrame(c, th, { ...s, note: body?.sub ? s.note : '', source: '' }, w, h, 40) + 20
    // 一页文件：右上折角
    const page = { x: PAD, y, w: w - PAD * 2, h: h - y - (th.bar ? 54 : 40) }
    const fold = 40
    c.save()
    c.beginPath()
    c.moveTo(page.x, page.y)
    c.lineTo(page.x + page.w - fold, page.y)
    c.lineTo(page.x + page.w, page.y + fold)
    c.lineTo(page.x + page.w, page.y + page.h)
    c.lineTo(page.x, page.y + page.h)
    c.closePath()
    c.fillStyle = th.light ? '#FFFFFF' : 'rgba(255,255,255,0.06)'
    c.fill()
    c.strokeStyle = th.cardLine
    c.lineWidth = 1.5
    c.stroke()
    c.beginPath()
    c.moveTo(page.x + page.w - fold, page.y)
    c.lineTo(page.x + page.w - fold, page.y + fold)
    c.lineTo(page.x + page.w, page.y + fold)
    c.closePath()
    c.fillStyle = th.cardChip
    c.fill()
    c.restore()
    const st: TStyle = { family: 'serif', size: 32, weight: 600, color: th.cardText, hot: th.cardText }
    const tx = page.x + 64
    const stampH = from ? 56 : 0
    const fit = fitRich(c, body?.text ?? '', st, page.x + page.w - 30 - tx, 6, 22)
    const lh = fit.size * 1.65
    const hl = ramp(s.t, timeOf(s, 'hlAt', body?.markAt ?? 1.2), 0.6)
    // 重点按口播顺序依次画波浪线
    const hots: Array<{ x: number; y: number; w: number }> = []
    fit.lines.forEach((l: Seg[], i) => {
      const ly = page.y + 46 + i * lh
      setFace(c, 'sans', 18, 600)
      c.fillStyle = th.cardMuted
      c.textAlign = 'right'
      c.textBaseline = 'middle'
      c.fillText(String(i + 1), page.x + 38, ly)
      const r = drawSegs(c, l, tx, ly, { ...st, size: fit.size })
      for (const g of r.hot) hots.push({ x: g.x, y: ly + fit.size * 0.62, w: g.w })
    })
    c.fillStyle = th.cardLine
    c.fillRect(page.x + 50, page.y + 16, 1.5, Math.min(page.h - 32 - stampH, fit.lines.length * lh + 20))
    const total = hots.reduce((a, g) => a + g.w, 0)
    let done = 0
    for (const g of hots) {
      wave(c, g.x, g.y, g.w, Math.max(0, Math.min(1, (hl * total - done) / g.w)), th.accent)
      done += g.w
    }
    // 出处：页脚的小方章
    if (from) {
      setFace(c, 'sans', 20, 700)
      const sw = Math.min(page.w - 40, c.measureText(from).width + 28)
      const sx = page.x + page.w - 20 - sw,
        sy = page.y + page.h - 20 - 36
      c.save()
      c.globalAlpha *= ramp(s.t, 0.3, 0.3)
      c.strokeStyle = th.cardAc
      c.lineWidth = 2
      c.strokeRect(sx, sy, sw, 36)
      c.fillStyle = th.cardAc
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(from, sx + sw / 2, sy + 19, sw - 20)
      c.restore()
    }
  }
}
const shot: StudioCard = {
  size: () => ({ w: 912, h: 640 }),
  draw: (c, th, s, w, h) => {
    const y = studioFrame(c, th, { ...s, source: '' }, w, h, 38) + 16
    const note = s.items[0]?.text || s.source
    const side = note ? 250 : 0
    const box = { x: PAD, y, w: w - PAD * 2 - side, h: h - y - (th.bar ? 54 : 40) }
    const R = 24
    const pic = s.image
    const target = s.target.split(/[,，]/).map(Number)
    const [tx, ty, tw, tH] = target.length === 4 && target.every(Number.isFinite) ? target : [0.08, 0.38, 0.84, 0.2]
    c.save()
    c.beginPath()
    c.roundRect(box.x, box.y, box.w, box.h, R)
    c.fillStyle = th.light ? '#E9E7E1' : 'rgba(255,255,255,0.06)'
    c.fill()
    c.clip()
    let img = { x: box.x, y: box.y, w: box.w, h: box.h }
    if (pic) {
      const fit = Math.min(box.w / pic.iw, box.h / pic.ih)
      const zoomAt = timeOf(s, 'zoomAt', 1.4)
      const z = ramp(s.t, zoomAt, 0.8)
      const long = pic.ih / pic.iw > (box.h / box.w) * 1.3
      const focus = s.focus || 'auto'
      if (long && focus !== 'zoom' && focus !== 'none') {
        const sc = box.w / pic.iw
        const fullH = pic.ih * sc
        const want = Math.min(Math.max(0, (ty! + tH! / 2) * fullH - box.h / 2), fullH - box.h)
        img = { x: box.x, y: box.y - want * z, w: box.w, h: fullH }
      } else {
        const iw = pic.iw * fit,
          ih = pic.ih * fit
        img = { x: box.x + (box.w - iw) / 2, y: box.y + (box.h - ih) / 2, w: iw, h: ih }
        if (focus !== 'none' && focus !== 'fit') {
          const k = 1 + Math.min(2.4, 0.86 / Math.max(tw!, tH! * (img.h / img.w))) * 0.6 * z
          const cx = img.x + img.w * (tx! + tw! / 2),
            cy = img.y + img.h * (ty! + tH! / 2)
          const ox = box.x + box.w / 2,
            oy = box.y + box.h / 2
          img = { x: ox - (cx - img.x) * k + (cx - ox) * (1 - z), y: oy - (cy - img.y) * k + (cy - oy) * (1 - z), w: img.w * k, h: img.h * k }
        }
      }
      coverPict(c, pic, img)
    } else {
      for (let j = 0; j < 6; j++) fillRR(c, { x: box.x + 36, y: box.y + 40 + j * 64, w: box.w * (0.4 + (j % 3) * 0.16), h: 22 }, 8, th.cardChip)
    }
    const bp = ramp(s.t, timeOf(s, 'boxAt', 0.9), 0.4)
    const r = { x: img.x + img.w * tx!, y: img.y + img.h * ty!, w: img.w * tw!, h: img.h * tH! }
    if (bp > 0) {
      c.globalAlpha *= bp
      c.fillStyle = 'rgba(10,12,16,0.32)'
      c.beginPath()
      c.rect(box.x, box.y, box.w, box.h)
      c.rect(r.x, r.y, r.w, r.h)
      c.fill('evenodd')
      c.strokeStyle = th.accent
      c.lineWidth = 4
      c.setLineDash([14, 9])
      c.strokeRect(r.x, r.y, r.w, r.h)
      c.setLineDash([])
    }
    c.restore()
    // 圆角屏幕的 2px 描边
    c.save()
    c.beginPath()
    c.roundRect(box.x, box.y, box.w, box.h, R)
    c.strokeStyle = th.light ? 'rgba(18,22,28,0.5)' : 'rgba(255,255,255,0.4)'
    c.lineWidth = 2
    c.stroke()
    c.restore()
    if (bp > 0) {
      // 带编号的圆钉（钉在标注框右上角，压在屏幕边内）
      const pinX = Math.min(box.x + box.w - 22, Math.max(box.x + 22, r.x + r.w)),
        pinY = Math.min(box.y + box.h - 22, Math.max(box.y + 22, r.y))
      const np = ramp(s.t, timeOf(s, 'noteAt', s.items[0]?.at ?? 1.8), 0.36)
      if (note && np > 0) {
        // 引线到右边的说明
        const nx = box.x + box.w + 30
        c.save()
        c.globalAlpha *= np
        c.strokeStyle = th.accent
        c.lineWidth = 3
        c.beginPath()
        c.moveTo(pinX, pinY)
        c.lineTo(nx - 10, pinY)
        c.stroke()
        const st: TStyle = { family: 'sans', size: 28, weight: 700, color: th.cardText, hot: th.cardAc }
        const fit = fitRich(c, note, st, side - 34, 5, 18)
        const ny = Math.min(box.y + box.h - fit.lines.length * fit.size * 1.35, Math.max(box.y + 20, pinY - fit.size * 0.1))
        drawLines(c, fit.lines, nx, ny, { ...st, size: fit.size }, 1.35)
        c.restore()
      }
      c.save()
      c.globalAlpha *= bp
      c.beginPath()
      c.arc(pinX, pinY, 20, 0, Math.PI * 2)
      c.fillStyle = th.accent
      c.fill()
      setFace(c, th.numFont, 24 * th.numScale, 700)
      c.fillStyle = STUDIO_INK
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText('1', pinX, pinY + 1)
      c.restore()
    }
  }
}
const chat: StudioCard = {
  size: (s) => ({ w: 912, h: 220 + Math.min(5, s.items.length) * 116 }),
  draw: (c, th, s, w, h) => {
    const y0 = studioFrame(c, th, { ...s, note: '', source: '' }, w, h, 36) + 30
    const who = s.title.replace(/^.*[·•]\s*/, '') || s.title
    const nameW = 128
    let y = y0
    s.items.slice(0, 5).forEach((it, i) => {
      const p = ramp(s.t, itemAt(s, i, 0.4, 0.9), 0.32)
      const st: TStyle = { family: 'sans', size: 28, weight: it.me ? 700 : 600, color: th.cardText, hot: th.cardAc }
      const maxW = w - PAD * 2 - nameW - 20
      const fit = fitRich(c, it.text, st, maxW, 3, 20)
      const bh = fit.lines.length * fit.size * 1.4
      if (p > 0) {
        c.save()
        c.globalAlpha *= p
        c.translate((1 - p) * -12, 0)
        setFace(c, 'sans', 24, 800)
        c.fillStyle = it.me ? th.cardAc : th.cardMuted
        c.textAlign = 'left'
        c.textBaseline = 'middle'
        c.fillText(it.me ? '我' : who, PAD, y + fit.size * 0.5, nameW - 16)
        if (it.me) fillRR(c, { x: PAD + nameW - 4, y: y - 6, w: 4, h: bh + 4 }, 2, th.accent)
        drawLines(c, fit.lines, PAD + nameW + 16, y + fit.size * 0.5, { ...st, size: fit.size }, 1.4, 'left', { fx: 'underline', p: ramp(s.t, it.markAt ?? itemAt(s, i, 0.4, 0.9) + 0.6, 0.5), band: th.accent })
        c.restore()
      }
      y += bh + 18
      if (i < Math.min(5, s.items.length) - 1) fillRR(c, { x: PAD, y: y - 9, w: w - PAD * 2, h: 1.5 }, 1, th.cardLine)
      y += 12
    })
    if (s.note) {
      setFace(c, 'sans', 20, 500)
      c.fillStyle = th.cardMuted
      c.textAlign = 'left'
      c.textBaseline = 'middle'
      c.fillText(s.note, PAD, h - (th.bar ? 42 : 32), w - PAD * 2)
    }
  }
}
export const STUDIO_TEXT_A: Record<string, StudioCard> = { compare, doc, shot, chat }
export { textWidth }
