/**
 * 讲解板白板风场景（一）：顶部横幅（A 叠在人物上）、改写一笔、索引条清单、挂绳便签阵。
 */
import { fillRR } from './fxCleanKit'
import { eInOut, jit, ramp, setFace, type C } from './fxBoardTheme'
import { curveArrow, eraseBlock, handCircle, handTick, handX, inkPath, noteShape, spr, strikeLineHand, whiteEnter } from './fxBoardHand'
import { drawSegs, fitRich, textWidth, type TStyle } from './fxBoardText'
import { activeItem, itemAt, timeOf, type WhiteCard } from './fxBoardSpec'
import { decorations, handText, noteText, PAGE_H, PAGE_W, whiteTitle } from './fxBoardWhiteKit'

const PAGE = (): { w: number; h: number } => ({ w: PAGE_W, h: PAGE_H })
const rad = (deg: number): number => (deg * Math.PI) / 180

/** 重点词下面一道手绘红线（hot 段） */
function hotUnderline(c: C, line: Array<{ s: string; hot: boolean }>, x0: number, y: number, st: TStyle, p: number, color: string): void {
  let x = x0
  for (const g of line) {
    const gw = textWidth(c, g.s, st)
    if (g.hot && g.s.trim()) inkPath(c, [[x, y], [x + gw * 0.5, y + 4], [x + gw, y - 2]], p, color, Math.max(4, st.size * 0.07))
    x += gw
  }
}

/** A · 顶部横幅：两根细绳吊下来一条燕尾横幅；第二阶段左上换小字 + 新大字，划掉后右下斜贴一张小卡 */
const topCard: WhiteCard = {
  size: () => ({ w: 936, h: 400 }),
  draw: (c, w, s, cw) => {
    const p = spr(s.t, timeOf(s, 'at', 0.1))
    if (p <= 0) return
    const [label, big2, to] = s.items
    const phaseAt = timeOf(s, 'phaseAt', label?.at ?? (big2 ? 1.8 : 99))
    const phase2 = s.t >= phaseAt
    const top = 70,
      bh = 300,
      notch = 64
    c.save()
    c.globalAlpha *= whiteEnter(c, w, p, 'top', cw / 2, top)
    // 挂上去以后轻轻晃一下
    const age = Math.max(0, s.t - timeOf(s, 'at', 0.1))
    const swing = Math.sin(age * 5.2) * Math.exp(-age * 1.6) * 0.035 + rad(jit(w, 'topcard', 0.8))
    c.translate(cw / 2, -600)
    c.rotate(swing * 0.25)
    c.translate(-cw / 2, 600)
    c.strokeStyle = w.ink
    c.lineWidth = 3
    for (const x of [150, cw - 190]) {
      c.beginPath()
      c.moveTo(x + 30, -600)
      c.lineTo(x, top + 18)
      c.stroke()
    }
    c.translate(cw / 2, top)
    c.rotate(swing)
    c.translate(-cw / 2, -top)
    c.save()
    c.shadowColor = 'rgba(40,30,15,0.28)'
    c.shadowBlur = 16
    c.shadowOffsetY = 9
    c.fillStyle = w.notes[0]
    c.beginPath()
    c.moveTo(0, top)
    c.lineTo(cw, top)
    c.lineTo(cw - notch, top + bh / 2)
    c.lineTo(cw, top + bh)
    c.lineTo(0, top + bh)
    c.closePath()
    c.fill()
    c.restore()
    if (w.palette === 'mono') {
      c.strokeStyle = w.ink
      c.lineWidth = 2
      c.stroke()
    }
    for (const x of [150, cw - 190]) {
      c.beginPath()
      c.arc(x, top + 22, 9, 0, Math.PI * 2)
      c.fillStyle = w.paper
      c.fill()
      c.lineWidth = 3
      c.strokeStyle = w.ink
      c.stroke()
    }
    const big = phase2 ? (big2?.text ?? '') : s.title
    const st: TStyle = { family: w.titleFont, size: 92, color: w.ink, hot: w.red }
    const room = to && phase2 ? cw * 0.56 : cw - notch - 90
    const fit = fitRich(c, big, st, room, 2, 50)
    const sst = { ...st, size: fit.size }
    const lh = fit.size * 1.2
    const ty = phase2 && label ? top + 150 : top + bh / 2 - ((fit.lines.length - 1) * lh) / 2
    const tx = 50
    if (phase2 && label) {
      c.save()
      c.globalAlpha *= ramp(s.t, phaseAt, 0.3)
      setFace(c, w.titleFont, 40)
      c.fillStyle = w.muted
      c.textAlign = 'left'
      c.textBaseline = 'middle'
      c.fillText(label.text, tx, top + 52, cw * 0.6)
      c.restore()
    }
    const hl = ramp(s.t, timeOf(s, 'hlAt', phase2 ? 99 : 0.8), 0.45, (q) => q)
    const bp = ramp(s.t, phase2 ? (big2?.at ?? phaseAt) + 0.15 : 0.15, 0.3)
    c.save()
    c.globalAlpha *= bp
    fit.lines.forEach((l, i) => {
      const ly = ty + i * lh
      drawSegs(c, l, tx, ly, sst)
      if (!phase2) hotUnderline(c, l, tx, ly + fit.size * 0.56, sst, hl, w.red)
    })
    if (phase2 && big2 && (big2.mark === 'erase' || big2.mark === 'x' || s.times.strikeAt !== undefined)) {
      const sp = ramp(s.t, timeOf(s, 'strikeAt', big2.markAt ?? phaseAt + 1.2), 0.4)
      const lw = textWidth(c, big2.text, sst)
      strikeLineHand(c, tx - 6, ty + 4, lw + 12, sp, w.red, 10)
    }
    c.restore()
    if (phase2 && to) {
      const np = spr(s.t, to.at ?? phaseAt + 2)
      if (np > 0) {
        c.save()
        const nw = 290,
          nh = 150,
          nx = cw - nw - 90,
          ny = top + bh - nh + 26
        c.globalAlpha *= whiteEnter(c, w, np, 'to', nx + nw / 2, ny + nh / 2)
        c.translate(nx + nw / 2, ny + nh / 2)
        c.rotate(rad(5 + jit(w, 'to', 2)))
        c.translate(-nx - nw / 2, -ny - nh / 2)
        noteShape(c, w, nx, ny, nw, nh, w.notes[1], 'to')
        noteText(c, w, to.text, nx + nw / 2, ny + nh / 2 + 4, nw - 36, 64, w.red, 1)
        c.restore()
      }
    }
    c.restore()
  }
}
/** 改写一笔：左边写旧词、划掉打叉，一根弯箭头指到右边挂绳的圆角标签牌上写新词，底下手写一句全文 */
const strike: WhiteCard = {
  size: PAGE,
  draw: (c, w, s) => {
    whiteTitle(c, w, s)
    const [from, to, hand] = s.items
    const strikeAt = timeOf(s, 'strikeAt', from?.markAt ?? (from?.at ?? 0.5) + 0.8)
    const cy = 600
    if (from) {
      const fp = spr(s.t, from.at ?? 0.5)
      const st: TStyle = { family: w.titleFont, size: 110, color: w.ink }
      const fit = fitRich(c, from.text, st, 400, 2, 50)
      const lh = fit.size * 1.15
      const sp = ramp(s.t, strikeAt, 0.4)
      c.save()
      c.globalAlpha *= whiteEnter(c, w, fp, 'from', 250, cy)
      fit.lines.forEach((l, i) => {
        const ly = cy - ((fit.lines.length - 1) * lh) / 2 + i * lh
        const lw = textWidth(c, l.map((g) => g.s).join(''), { ...st, size: fit.size })
        drawSegs(c, l, 250, ly, { ...st, size: fit.size, color: sp > 0.5 ? w.muted : w.ink }, 'center')
        strikeLineHand(c, 250 - lw / 2 - 14, ly, lw + 28, ramp(s.t, strikeAt + i * 0.15, 0.4), w.red, 10)
      })
      handX(c, 250, cy, Math.min(300, fit.size * 1.3 + (fit.lines.length - 1) * lh), ramp(s.t, strikeAt + 0.3, 0.4, (q) => q), w.red, 9)
      c.restore()
    }
    const toAt = to?.at ?? strikeAt + 0.7
    if (to) {
      curveArrow(c, 420, cy + 40, 590, cy - 10, 0.3, ramp(s.t, toAt - 0.4, 0.5, (q) => q), w.ink, 6)
      const tp = spr(s.t, toAt)
      if (tp > 0) {
        const tx = 620,
          ty = 440,
          tw = 400,
          th = 300
        c.save()
        c.globalAlpha *= whiteEnter(c, w, tp, 'toTag', tx + tw / 2, ty)
        c.translate(tx + 50, ty - 120)
        c.rotate(rad(-5 + jit(w, 'strikeTo', 2)))
        c.translate(-tx - 50, -ty + 120)
        // 一根绳从上面吊下来，穿过标签左上的孔
        c.strokeStyle = w.ink
        c.lineWidth = 3
        c.beginPath()
        c.moveTo(tx + 50, ty - 120)
        c.quadraticCurveTo(tx + 20, ty - 40, tx + 56, ty + 52)
        c.stroke()
        c.save()
        c.shadowColor = 'rgba(50,40,25,0.22)'
        c.shadowBlur = 12
        c.shadowOffsetY = 7
        fillRR(c, { x: tx, y: ty, w: tw, h: th }, 36, w.notes[0])
        c.restore()
        if (w.palette === 'mono') {
          c.beginPath()
          c.roundRect(tx, ty, tw, th, 36)
          c.lineWidth = 2
          c.stroke()
        }
        c.beginPath()
        c.arc(tx + 56, ty + 52, 15, 0, Math.PI * 2)
        c.fillStyle = w.paper
        c.fill()
        c.lineWidth = 4
        c.strokeStyle = w.ink
        c.stroke()
        noteText(c, w, to.text, tx + tw / 2, ty + th / 2 + 20, tw - 60, 96, w.red, 1)
        c.restore()
      }
    }
    if (hand) {
      const hp = ramp(s.t, hand.at ?? toAt + 0.9, Math.max(0.6, hand.text.length * 0.08), (q) => q)
      handText(c, w, hand.text, 540, 960, 64, w.red, hp, 'center', 960)
    }
    decorations(c, w, s)
  }
}
/** 索引条清单：每条一张横向索引条，左边彩色页签写编号，右边写字；正在说的那条页签反色，○ 整条圈住，✓ × 画在条右端 */
const list: WhiteCard = {
  size: PAGE,
  draw: (c, w, s) => {
    whiteTitle(c, w, s)
    const items = s.items.slice(0, 6)
    const now = activeItem(s, 0.5, 0.8)
    const gap = Math.min(190, 850 / Math.max(1, items.length))
    const hh = Math.min(140, gap - 30)
    const x = 90,
      ww = 900,
      tab = 130
    items.forEach((it, i) => {
      const at = itemAt(s, i, 0.5, 0.8)
      const p = spr(s.t, at)
      if (p <= 0) return
      const y = 320 + i * gap
      const cy = y + hh / 2
      c.save()
      c.globalAlpha *= whiteEnter(c, w, p, 'li' + i, x + ww / 2, cy)
      c.save()
      c.shadowColor = 'rgba(50,40,25,0.16)'
      c.shadowBlur = 8
      c.shadowOffsetY = 4
      fillRR(c, { x, y, w: ww, h: hh }, 10, '#FFFFFF')
      c.restore()
      const on = i === now
      fillRR(c, { x, y, w: tab, h: hh }, 10, on ? w.ink : w.notes[i % 4]!)
      c.fillStyle = on ? w.ink : w.notes[i % 4]!
      c.fillRect(x + tab - 12, y, 12, hh)
      c.lineWidth = 2
      c.strokeStyle = w.palette === 'mono' ? w.ink : 'rgba(0,0,0,0.12)'
      c.beginPath()
      c.roundRect(x, y, ww, hh, 10)
      c.stroke()
      const tc = on ? '#FFFFFF' : w.ink
      if (s.kind !== 'plain') {
        setFace(c, w.titleFont, Math.min(76, hh * 0.6))
        c.fillStyle = tc
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.fillText(String(i + 1).padStart(2, '0'), x + tab / 2, cy + 3)
      } else {
        c.beginPath()
        c.arc(x + tab / 2, cy, 12, 0, Math.PI * 2)
        c.fillStyle = tc
        c.fill()
      }
      const st: TStyle = { family: w.titleFont, size: Math.min(62, hh * 0.46), color: w.ink, hot: w.red }
      const fit = fitRich(c, it.text, st, ww - tab - 150, 1, 34)
      drawSegs(c, fit.lines[0] ?? [], x + tab + 34, cy + 2, { ...st, size: fit.size })
      const mp = ramp(s.t, it.markAt ?? at + 0.4, 0.45, (q) => q)
      if (it.mark === 'tick') handTick(c, x + ww - 60, cy, 70, mp, w.green)
      if (it.mark === 'x') handX(c, x + ww - 60, cy, 70, mp, w.red)
      if (it.mark === 'circle' || it.mark === 'hot') handCircle(c, x + ww / 2, cy, ww / 2 + 26, hh / 2 + 22, mp, w.red, 6, 'li' + i)
      if (it.mark === 'erase') eraseBlock(c, '#FFFFFF', x + tab + 16, y + 10, ww - tab - 30, hh - 20, mp)
      c.restore()
    })
    decorations(c, w, s)
  }
}
/** 便签阵：一根横跨页面的细绳 + 小木夹，便签一排 3 张挂在绳上，超过 3 张换第二根绳；可以打勾、圈出、擦掉、摘走 */
const noteWall: WhiteCard = {
  size: PAGE,
  draw: (c, w, s) => {
    whiteTitle(c, w, s)
    const items = s.items.slice(0, 6)
    const rows = Math.max(1, Math.ceil(items.length / 3))
    const nw = 290,
      nh = rows > 1 ? 250 : 300
    const ropes = rows > 1 ? [330, 770] : [380]
    const sag = 42
    const ropeY = (r: number, x: number): number => ropes[r]! + sag * (1 - ((x - 540) / 520) ** 2)
    ropes.forEach((_, r) => {
      const rp = ramp(s.t, itemAt(s, r * 3, 0.4, 0.5) - 0.35, 0.4, (q) => q)
      const pts: Array<[number, number]> = []
      for (let i = 0; i <= 24; i++) {
        const x = 20 + (1040 * i) / 24
        pts.push([x, ropeY(r, x)])
      }
      inkPath(c, pts, rp, w.ink, 3)
      for (const x of [20, 1060]) {
        c.beginPath()
        c.arc(x, ropes[r]!, 9 * Math.min(1, Math.max(0, rp) * 3), 0, Math.PI * 2)
        c.fillStyle = w.ink
        c.fill()
      }
    })
    items.forEach((it, i) => {
      const at = itemAt(s, i, 0.4, 0.5)
      const p = spr(s.t, at)
      const out = it.out !== undefined ? ramp(s.t, it.out, 0.45, eInOut) : 0
      if (p <= 0 || out >= 1) return
      const r = Math.floor(i / 3),
        col = i % 3
      const inRow = Math.min(3, items.length - r * 3)
      const cx = 540 + (col - (inRow - 1) / 2) * 335
      const hy = ropeY(r, cx)
      const x = cx - nw / 2,
        y = hy + 14
      c.save()
      c.globalAlpha *= whiteEnter(c, w, p, 'wall' + i, cx, hy) * (1 - out)
      c.translate(out * 220, out * 380)
      c.translate(cx, hy)
      c.rotate(rad(jit(w, 'note' + i, 3) + out * -24))
      c.translate(-cx, -hy)
      noteShape(c, w, x, y, nw, nh, w.notes[i % 4]!, 'wall' + i, undefined, false)
      noteText(c, w, it.text, cx, y + nh / 2 + 8, nw - 44, 54, w.ink, 3)
      // 小木夹
      c.save()
      c.shadowColor = 'rgba(40,25,10,0.3)'
      c.shadowBlur = 4
      c.shadowOffsetY = 2
      fillRR(c, { x: cx - 13, y: hy - 22, w: 26, h: 70 }, 5, '#C9A26B')
      c.restore()
      c.fillStyle = 'rgba(80,50,20,0.45)'
      c.fillRect(cx - 1.5, hy - 18, 3, 62)
      c.fillStyle = '#9AA1AA'
      c.fillRect(cx - 15, hy + 6, 30, 6)
      const mp = ramp(s.t, it.markAt ?? at + 0.5, 0.45, (q) => q)
      if (it.mark === 'tick') handTick(c, x + nw - 40, y + nh - 34, 70, mp, w.green)
      if (it.mark === 'x') handX(c, x + nw - 40, y + nh - 36, 60, mp, w.red)
      if (it.mark === 'circle' || it.mark === 'hot') handCircle(c, cx, y + nh / 2 + 6, nw * 0.6, nh * 0.6, mp, w.red, 6, 'wall' + i)
      if (it.mark === 'erase') eraseBlock(c, w.notes[i % 4]!, x + 20, y + nh / 2 - 30, nw - 40, 76, mp)
      c.restore()
    })
    decorations(c, w, s)
  }
}
export const WHITE_A: Record<string, WhiteCard> = { 'top-card': topCard, strike, list, 'note-wall': noteWall }
