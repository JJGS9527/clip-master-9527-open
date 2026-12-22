/**
 * 讲解板白板风场景（二）：单步讲解、问答气泡、上下对照、票根数字。
 */
import { fillRR } from './fxCleanKit'
import { jit, ramp, setFace, type C, type White } from './fxBoardTheme'
import { handRect, handTick, handX, inkPath, noteShape, spr, whiteEnter } from './fxBoardHand'
import { drawLines, fitRich, textWidth, type TStyle } from './fxBoardText'
import { itemAt, timeOf, type WhiteCard } from './fxBoardSpec'
import { countText } from './fxBoardDraw'
import { decorations, handText, noteText, PAGE_H, PAGE_W, whiteTitle } from './fxBoardWhiteKit'

const PAGE = (): { w: number; h: number } => ({ w: PAGE_W, h: PAGE_H })
const rad = (deg: number): number => (deg * Math.PI) / 180

/** 单步讲解：左边一个大号手写数字，右边一张便签写主句，下面一排手绘方框小词，最下面手写一句 */
const step: WhiteCard = {
  size: PAGE,
  draw: (c, w, s) => {
    whiteTitle(c, w, s)
    const [n, sub, note, ...rest] = s.items
    const hand = rest.length > 0 && Array.from(rest[rest.length - 1]!.text).length >= 5 ? rest[rest.length - 1] : undefined
    const chips = hand ? rest.slice(0, -1) : rest
    const hp = spr(s.t, 0.05)
    c.save()
    c.globalAlpha *= whiteEnter(c, w, hp, 'stephead', 230, 560)
    // 一两个字的编号写满 400 号；字多时缩到放得下
    const big = n?.text ?? '1'
    setFace(c, w.handFont, 400, 400)
    const bs = 400 * Math.min(1, 340 / Math.max(1, c.measureText(big).width))
    setFace(c, w.handFont, bs, 400)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    if (w.halo) {
      c.lineWidth = 40
      c.lineJoin = 'round'
      c.strokeStyle = 'rgba(255,248,232,0.9)'
      c.strokeText(big, 230, 580)
    }
    c.fillStyle = w.blue
    c.fillText(big, 230, 580)
    c.restore()
    inkPath(c, [[110, 790], [230, 798], [350, 786]], ramp(s.t, 0.4, 0.4, (q) => q), w.red, 7)
    if (sub) {
      const p = ramp(s.t, sub.at ?? 0.6, 0.4)
      c.save()
      c.globalAlpha *= p
      setFace(c, w.titleFont, 44)
      c.fillStyle = w.muted
      c.textAlign = 'left'
      c.textBaseline = 'middle'
      c.fillText(sub.text, 440, 350, 560)
      c.restore()
    }
    if (note) {
      const p = spr(s.t, note.at ?? 1.1)
      if (p > 0) {
        const nx = 430,
          ny = 400,
          nw = 560,
          nh = 420
        c.save()
        c.globalAlpha *= whiteEnter(c, w, p, 'stepnote', nx + nw / 2, ny + nh / 2)
        c.translate(nx + nw / 2, ny + nh / 2)
        c.rotate(rad(2 + jit(w, 'stepnote', 2)))
        c.translate(-nx - nw / 2, -ny - nh / 2)
        noteShape(c, w, nx, ny, nw, nh, w.notes[0], 'stepnote')
        noteText(c, w, note.text, nx + nw / 2, ny + nh / 2 + 10, nw - 70, 92, w.ink, 3)
        c.restore()
      }
    }
    // 小词：一排手绘方框标签，放不下就缩小
    setFace(c, w.titleFont, 52)
    const shown = chips.slice(0, 4)
    const widths = shown.map((it) => Math.max(130, c.measureText(it.text).width + 64))
    const total = widths.reduce((a, b) => a + b, 0) + Math.max(0, shown.length - 1) * 36
    const k = Math.min(1, 900 / Math.max(1, total))
    let x = 540 - (total * k) / 2
    shown.forEach((it, i) => {
      const bw = widths[i]! * k
      const p = spr(s.t, itemAt(s, i + 3, 2.2, 0.45))
      if (p > 0) {
        const y = 930
        c.save()
        c.globalAlpha *= whiteEnter(c, w, p, 'chip' + i, x + bw / 2, y)
        fillRR(c, { x, y: y - 50, w: bw, h: 100 }, 4, 'rgba(255,255,255,0.85)')
        handRect(c, x, y - 50, bw, 100, Math.min(1, p * 1.4), w.ink, 4, 'chip' + i)
        setFace(c, w.titleFont, 52 * k)
        c.fillStyle = w.ink
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.fillText(it.text, x + bw / 2, y + 2, bw - 20)
        c.restore()
      }
      x += bw + 36 * k
    })
    if (hand) handText(c, w, hand.text, 540, 1100, 66, w.red, ramp(s.t, hand.at ?? 3.2, Math.max(0.5, hand.text.length * 0.08), (q) => q), 'center', 940)
    decorations(c, w, s)
  }
}
/** 手绘小头像：圆里两点一线 */
function face(c: C, w: White, x: number, y: number, r: number, fill: string, p: number): void {
  if (p <= 0) return
  c.save()
  c.globalAlpha *= Math.min(1, p * 1.6)
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.fillStyle = fill
  c.fill()
  c.lineWidth = 4
  c.strokeStyle = w.ink
  c.stroke()
  c.fillStyle = w.ink
  for (const dx of [-0.32, 0.32]) {
    c.beginPath()
    c.arc(x + r * dx, y - r * 0.15, r * 0.1, 0, Math.PI * 2)
    c.fill()
  }
  c.restore()
  inkPath(c, [[x - r * 0.3, y + r * 0.35], [x + r * 0.3, y + r * 0.32]], 1, w.ink, 4)
}
/** 问答气泡：不画窗口，两边各一个手绘对话框 + 小头像（左对方、右我方），最后一条写在便签上贴在中间 */
const boardChat: WhiteCard = {
  size: PAGE,
  draw: (c, w, s) => {
    whiteTitle(c, w, s)
    const msgs = s.items.filter((x) => x.me || /^(AI|ai|助手|他|她)\s*[：:]/.test(x.text))
    const notes = s.items.filter((x) => !msgs.includes(x))
    const winAt = timeOf(s, 'winAt', 0.4)
    let ry = 320
    msgs.slice(0, 4).forEach((m) => {
      const st: TStyle = { family: 'sans', size: 54, weight: 600, color: w.ink }
      const text = m.me ? m.text : m.text.replace(/^(AI|ai|助手|他|她)\s*[：:]\s*/, '')
      const fit = fitRich(c, text, st, 600, 2, 30)
      const sst = { ...st, size: fit.size }
      const h = fit.lines.length * fit.size * 1.32 + 50
      const bw = Math.max(...fit.lines.map((l) => textWidth(c, l.map((g) => g.s).join(''), sst))) + 64
      const p = spr(s.t, itemAt(s, s.items.indexOf(m), winAt + 0.6, 1), 0.4)
      if (p > 0) {
        const ax = m.me ? 960 : 120
        const bx = m.me ? ax - 80 - bw : ax + 80
        const ay = ry + Math.min(h, 110) / 2
        face(c, w, ax, ay, 52, m.me ? w.notes[1] : w.notes[3], p)
        c.save()
        c.globalAlpha *= whiteEnter(c, w, p, 'msg' + ry, m.me ? bx + bw : bx, ay)
        fillRR(c, { x: bx, y: ry, w: bw, h }, 26, m.me ? w.notes[1] : '#FFFFFF')
        // 手绘描边：两道略错开的线 + 指向头像的小尾巴
        c.lineWidth = 3.5
        c.strokeStyle = w.ink
        c.lineJoin = 'round'
        c.beginPath()
        c.roundRect(bx, ry, bw, h, 26)
        c.stroke()
        c.lineWidth = 1.5
        c.beginPath()
        c.roundRect(bx + 3, ry - 2, bw - 2, h + 3, 28)
        c.stroke()
        const tx = m.me ? bx + bw : bx
        const dir = m.me ? 1 : -1
        c.beginPath()
        c.moveTo(tx, ay - 14)
        c.lineTo(tx + dir * 26, ay + 6)
        c.lineTo(tx, ay + 16)
        c.fillStyle = m.me ? w.notes[1] : '#FFFFFF'
        c.fill()
        c.lineWidth = 3.5
        c.stroke()
        drawLines(c, fit.lines, bx + 32, ry + 25 + fit.size * 0.66, sst, 1.32)
        c.restore()
      }
      ry += h + 44
    })
    const shown = notes.slice(0, 2)
    shown.forEach((it, i) => {
      const p = spr(s.t, itemAt(s, s.items.indexOf(it), winAt + 2, 0.8))
      if (p <= 0) return
      const nw = shown.length > 1 ? 420 : 560,
        nh = shown.length > 1 ? 260 : 300
      const nx = shown.length > 1 ? 90 + i * 480 : 540 - nw / 2,
        ny = Math.min(1150 - nh, Math.max(ry + 20, 760))
      c.save()
      c.globalAlpha *= whiteEnter(c, w, p, 'cn' + i, nx + nw / 2, ny + nh / 2)
      c.translate(nx + nw / 2, ny + nh / 2)
      c.rotate(rad(jit(w, 'cn' + i, 3)))
      c.translate(-nx - nw / 2, -ny - nh / 2)
      noteShape(c, w, nx, ny, nw, nh, w.notes[i % 2 ? 2 : 0]!, 'cn' + i)
      noteText(c, w, it.text, nx + nw / 2, ny + nh / 2 + 8, nw - 60, 60, w.ink, 2)
      const mp = ramp(s.t, it.markAt ?? 99, 0.4, (q) => q)
      if (it.mark === 'x') handX(c, nx + nw - 40, ny + nh - 36, 56, mp, w.red)
      if (it.mark === 'tick') handTick(c, nx + nw - 40, ny + nh - 36, 60, mp, w.green)
      c.restore()
    })
    decorations(c, w, s)
  }
}
/** 上下对照：上块第一组、下块第二组，中间一条手绘分隔线 + 手写 vs；★ 那条写在页面最下面的一张横便签上 */
const boardCompare: WhiteCard = {
  size: PAGE,
  draw: (c, w, s) => {
    whiteTitle(c, w, s)
    const names: string[] = []
    for (const it of s.items) if (it.value && !names.includes(it.text) && it.mark !== 'hot') names.push(it.text)
    const [ln = '', rn = ''] = names
    const verdict = s.items.find((x) => x.mark === 'hot')
    const side = verdict ? (verdict.text === ln ? 0 : 1) : -1
    const cols = [ln, rn].map((name) => s.items.filter((x) => x.text === name && x.mark !== 'hot'))
    const vAt = timeOf(s, 'verdictAt', verdict?.at ?? 99)
    const vp = ramp(s.t, vAt, 0.5)
    const blocks = [310, 720]
      ;[ln, rn].forEach((name, k) => {
        const y0 = blocks[k]!
        const head = cols[k]![0]
        const hAt = head?.at ?? 0.4 + k * 1.4
        const hp = spr(s.t, hAt)
        if (hp <= 0) return
        c.save()
        c.globalAlpha *= side >= 0 && side !== k ? 1 - 0.55 * vp : 1
        c.save()
        c.globalAlpha *= whiteEnter(c, w, hp, 'blk' + k, 220, y0 + 60)
        c.translate(220, y0 + 60)
        c.rotate(rad(-3 + jit(w, 'blk' + k, 2)))
        c.translate(-220, -y0 - 60)
        noteShape(c, w, 90, y0, 260, 130, k === 0 ? w.notes[3] : w.notes[1], 'colhead' + k)
        noteText(c, w, name, 220, y0 + 68, 220, 60, w.ink, 2)
        c.restore()
        cols[k]!.slice(0, 3).forEach((it, i) => {
          const p = spr(s.t, it.at ?? hAt + 0.4 + i * 0.4)
          if (p <= 0) return
          const y = y0 + 50 + i * 100
          c.save()
          c.globalAlpha *= Math.min(1, p * 1.8)
          c.beginPath()
          c.arc(410, y, 9, 0, Math.PI * 2)
          c.fillStyle = k === 0 ? w.blue : w.red
          c.fill()
          const st: TStyle = { family: w.titleFont, size: 58, color: w.ink, hot: w.red }
          const fit = fitRich(c, it.value, st, 540, 1, 32)
          drawLines(c, fit.lines, 440, y, { ...st, size: fit.size }, 1.2)
          c.restore()
        })
        c.restore()
        if (side === k && vp > 0) handTick(c, 330, y0 + 120, 80, vp, w.red, 10)
      })
    const vsp = ramp(s.t, timeOf(s, 'vsAt', 1.6), 0.5, (q) => q)
    inkPath(c, [[90, 650], [300, 646], [430, 652]], vsp, w.ink, 4)
    inkPath(c, [[650, 650], [820, 654], [990, 646]], vsp, w.ink, 4)
    handText(c, w, 'vs', 540, 650, 96, w.red, vsp, 'center')
    if (verdict && vp > 0) {
      const p = spr(s.t, vAt + 0.5)
      c.save()
      c.globalAlpha *= whiteEnter(c, w, p, 'vtext', 540, 1090)
      c.translate(540, 1090)
      c.rotate(rad(-1.5 + jit(w, 'vtext', 1.5)))
      c.translate(-540, -1090)
      noteShape(c, w, 130, 1030, 820, 130, w.notes[0], 'vtext')
      noteText(c, w, verdict.value || verdict.text, 540, 1098, 760, 60, w.red, 1)
      c.restore()
    }
    decorations(c, w, s)
  }
}
/** 票根数字：一张票根，左边打孔虚线，大数字写在票根中间；下面几根手绘竖柱对比 */
const boardNumber: WhiteCard = {
  size: PAGE,
  draw: (c, w, s) => {
    whiteTitle(c, w, s)
    const [main, ...bars] = s.items
    if (!main) return
    const at = main.at ?? 0.4
    const p = spr(s.t, at)
    const m = /[-−+]?\d[\d,，]*(?:\.\d+)?/.exec(main.value || main.text)
    const v = main.value || main.text
    const numPart = m ? v.slice(0, m.index + m[0].length) : v
    const suffix = m ? v.slice(m.index + m[0].length).trim() : ''
    const tx = 90,
      ty = 300,
      tw = 900,
      th = 400,
      stub = 170
    c.save()
    c.globalAlpha *= whiteEnter(c, w, p, 'num', 540, ty + th / 2)
    // 票根：两侧在打孔线处各咬一个半圆缺口
    c.save()
    c.shadowColor = 'rgba(50,40,25,0.22)'
    c.shadowBlur = 14
    c.shadowOffsetY = 8
    c.fillStyle = w.notes[0]
    c.beginPath()
    c.moveTo(tx, ty)
    c.lineTo(tx + stub - 22, ty)
    c.arc(tx + stub, ty, 22, Math.PI, 0, true)
    c.lineTo(tx + tw, ty)
    c.lineTo(tx + tw, ty + th)
    c.lineTo(tx + stub + 22, ty + th)
    c.arc(tx + stub, ty + th, 22, 0, Math.PI, true)
    c.lineTo(tx, ty + th)
    c.closePath()
    c.fill()
    c.restore()
    if (w.palette === 'mono') {
      c.lineWidth = 2
      c.strokeStyle = w.ink
      c.stroke()
    }
    c.setLineDash([14, 12])
    c.lineWidth = 3
    c.strokeStyle = 'rgba(0,0,0,0.35)'
    c.beginPath()
    c.moveTo(tx + stub, ty + 30)
    c.lineTo(tx + stub, ty + th - 30)
    c.stroke()
    c.setLineDash([])
    for (let i = 0; i < 4; i++) {
      c.beginPath()
      c.arc(tx + stub / 2, ty + 80 + i * 80, 12, 0, Math.PI * 2)
      c.fillStyle = w.paper
      c.fill()
    }
    const mx = tx + stub + (tw - stub) / 2
    setFace(c, w.titleFont, 220)
    c.fillStyle = w.red
    c.textBaseline = 'alphabetic'
    c.textAlign = 'left'
    const shown = countText(numPart, ramp(s.t, at, timeOf(s, 'countDur', 0.9), (q) => q))
    const full = countText(numPart, 1)
    const nw = Math.min(600, c.measureText(full).width)
    setFace(c, w.titleFont, 100)
    const sw = suffix ? c.measureText(suffix).width + 16 : 0
    const x0 = mx - (nw + sw) / 2
    const base = main.value && main.text ? ty + 250 : ty + 280
    setFace(c, w.titleFont, 220)
    c.fillText(shown, x0, base, 600)
    if (suffix) {
      setFace(c, w.titleFont, 100)
      c.fillText(suffix, x0 + nw + 16, base)
    }
    const up = ramp(s.t, timeOf(s, 'circleAt', at + 1.2), 0.5, (q) => q)
    inkPath(c, [[x0 - 10, base + 26], [mx, base + 32], [x0 + nw + sw + 10, base + 22]], up, w.ink, 6)
    inkPath(c, [[x0 + 20, base + 44], [mx + 10, base + 48], [x0 + nw + sw - 10, base + 40]], ramp(s.t, timeOf(s, 'circleAt', at + 1.2) + 0.2, 0.5, (q) => q), w.ink, 4)
    if (main.value && main.text) {
      c.globalAlpha *= ramp(s.t, at + 0.6, 0.4)
      setFace(c, w.titleFont, 50)
      c.fillStyle = w.ink
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(main.text, mx, ty + th - 60, tw - stub - 60)
    }
    c.restore()
    // 竖柱：底线 + 柱子从下往上长，柱顶写数值、底下写名称
    const shownBars = bars.slice(0, 4)
    if (!shownBars.length) return decorations(c, w, s)
    const max = Math.max(1, ...shownBars.map((b) => b.num ?? 0))
    const bw = 150,
      gap = 110
    const total = shownBars.length * bw + (shownBars.length - 1) * gap
    const foot = 1080
    inkPath(c, [[540 - total / 2 - 60, foot], [540 + total / 2 + 60, foot + 3]], ramp(s.t, at + 1.6, 0.4, (q) => q), w.ink, 4)
    shownBars.forEach((b, i) => {
      const bp = ramp(s.t, b.at ?? at + 1.8 + i * 0.4, 0.6)
      if (bp <= 0) return
      const x = 540 - total / 2 + i * (bw + gap)
      const hh = Math.max(16, 250 * ((b.num ?? 0) / max)) * bp
      fillRR(c, { x, y: foot - hh, w: bw, h: hh }, 6, i === shownBars.length - 1 ? w.notes[2] : w.notes[3])
      handRect(c, x, foot - hh, bw, hh, 1, w.ink, 3, 'bar' + i)
      c.save()
      c.globalAlpha *= bp
      setFace(c, w.titleFont, 44)
      c.fillStyle = w.ink
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(b.value, x + bw / 2, foot - hh - 34, bw + gap - 10)
      c.fillText(b.text, x + bw / 2, foot + 46, bw + gap - 10)
      c.restore()
    })
    decorations(c, w, s)
  }
}
export const WHITE_B: Record<string, WhiteCard> = { step, 'board-chat': boardChat, 'board-compare': boardCompare, 'board-number': boardNumber }
