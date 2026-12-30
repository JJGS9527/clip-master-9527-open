/**
 * 讲解板白板风场景（三）：写字板贴图、横格纸条金句、从上往下的主题树、留言纸问答、信封收尾。
 */
import { boardMark } from './fxBoardKit'
import { coverPict, fillRR } from './fxCleanKit'
import { eInOut, jit, ramp, setFace } from './fxBoardTheme'
import { binderClip, curveArrow, handRect, inkPath, noteShape, spr, whiteEnter } from './fxBoardHand'
import { drawSegs, fitRich, segsOf, textWidth, type TStyle } from './fxBoardText'
import { itemAt, timeOf, type WhiteCard } from './fxBoardSpec'
import { decorations, handLines, handText, noteText, PAGE_H, PAGE_W, whiteTitle } from './fxBoardWhiteKit'

const PAGE = (): { w: number; h: number } => ({ w: PAGE_W, h: PAGE_H })
const rad = (deg: number): number => (deg * Math.PI) / 180
const BOARD = '#C9A272'

/** 写字板贴图：截图夹在牛皮色写字板上（顶部长尾夹），红色手绘箭头指向标注处、可推近，手写说明在写字板右侧 */
const boardShot: WhiteCard = {
  size: PAGE,
  draw: (c, w, s) => {
    whiteTitle(c, w, s)
    const at = timeOf(s, 'at', 0.3)
    const p = spr(s.t, at)
    if (p <= 0) return
    const bx = 70,
      by = 300,
      bw = 940,
      bh = 860
    const pic = s.image
    const ratio = pic ? pic.iw / pic.ih : 3 / 4
    const maxW = 620,
      maxH = 740
    const iw = ratio > maxW / maxH ? maxW : maxH * ratio
    const ih = iw / ratio
    const x = bx + 30 + (maxW - iw) / 2,
      y = by + 70 + (maxH - ih) / 2
    const target = s.target.split(/[,，]/).map(Number)
    const [tx, ty, tw, th] = target.length === 4 && target.every(Number.isFinite) ? target : [0.1, 0.4, 0.5, 0.12]
    // Respect explicit screenshot motion. In automatic mode the author can
    // still supply the original zoomAt and zoomOut cue times.
    const scroll = s.focus === 'scroll'
    const move = s.focus === 'zoom' || scroll
    const zoomAt = timeOf(s, 'zoomAt', move ? at + Math.min(0.45, s.dur * 0.12) : 99)
    const z = s.focus === 'none' || s.focus === 'fit' ? 0
      : ramp(s.t, zoomAt, 0.6) * (1 - ramp(s.t, timeOf(s, 'zoomOut', 99), 0.5))
    const icx = x + iw / 2,
      icy = y + ih / 2
    c.save()
    c.globalAlpha *= whiteEnter(c, w, p, 'shot', bx + bw / 2, by + bh / 2)
    c.translate(bx + bw / 2, by + bh / 2)
    c.rotate(rad(jit(w, 'shot', 1.2)))
    c.translate(-bx - bw / 2, -by - bh / 2)
    c.save()
    c.shadowColor = 'rgba(50,35,15,0.3)'
    c.shadowBlur = 20
    c.shadowOffsetY = 10
    fillRR(c, { x: bx, y: by, w: bw, h: bh }, 26, BOARD)
    c.restore()
    c.strokeStyle = 'rgba(90,60,25,0.35)'
    c.lineWidth = 3
    c.beginPath()
    c.roundRect(bx + 10, by + 10, bw - 20, bh - 20, 20)
    c.stroke()
    c.save()
    c.shadowColor = 'rgba(40,25,10,0.25)'
    c.shadowBlur = 8
    c.shadowOffsetY = 4
    fillRR(c, { x: x - 8, y: y - 8, w: iw + 16, h: ih + 16 }, 4, '#FFFFFF')
    c.restore()
    c.save()
    c.beginPath()
    c.rect(x, y, iw, ih)
    c.clip()
    const k = 1 + z * (scroll ? 0.58 : Math.max(0, Math.min(2.2, 0.9 / Math.max(tw!, th!, 0.01) - 1)))
    const fx = x + iw * (tx! + tw! / 2),
      fy = y + ih * (ty! + th! / 2)
    // Keep the transformed picture covering its aperture and move the
    // annotation with the exact same transform, including narrow captures.
    const pan = ramp(s.t, zoomAt, Math.max(0.5, s.dur - zoomAt - 0.2)) * 2 - 1
    const offset = (center: number, focus: number, length: number, axis: boolean): number => {
      const margin = 0.5 * length * (k - 1)
      const delta = scroll ? (axis ? -pan * margin : 0) : (center - focus) * (k - 1 + z)
      return center + (focus - center) * k + Math.max(-margin, Math.min(margin, delta))
    }
    const focusX = offset(icx, fx, iw, ratio >= 1)
    const focusY = offset(icy, fy, ih, ratio < 1)
    c.translate(focusX, focusY)
    c.scale(k, k)
    c.translate(-fx, -fy)
    if (pic) coverPict(c, pic, { x, y, w: iw, h: ih })
    else {
      fillRR(c, { x, y, w: iw, h: ih }, 0, '#ECEAE4')
      for (let j = 0; j < 7; j++) fillRR(c, { x: x + 36, y: y + 50 + j * (ih / 8), w: iw * (0.4 + (j % 3) * 0.16), h: ih / 22 }, 6, '#D5D1C8')
    }
    c.restore()
    binderClip(c, bx + bw / 2, by + 8, 190)
    // 标注：从右侧说明处画一根红色弯箭头指到标注框的右边
    const ex = Math.max(x + 10, focusX + (iw * tw! * k) / 2 + 8),
      ey = Math.min(y + ih - 6, Math.max(y + 6, focusY))
    const mp = ramp(s.t, timeOf(s, 'markAt', at + 1.2), 0.6, (q) => q)
    curveArrow(c, bx + bw - 130, by + 250, Math.min(x + iw - 10, ex), ey, -0.35, mp, w.red, 7)
    const cap = s.items[0]
    if (cap) handLines(c, w, cap.text, bx + bw - 140, by + 380, 58, w.red, ramp(s.t, cap.at ?? at + 2.2, Math.max(0.5, cap.text.length * 0.08), (q) => q), 4, 'center', 230)
    c.restore()
    decorations(c, w, s)
  }
}
/** 横格纸条金句：白底横格纸条斜放在中间，左上一个大号「“」，金句写在横线上，署名手写在纸条右下 */
const boardQuote: WhiteCard = {
  size: PAGE,
  draw: (c, w, s) => {
    const at = timeOf(s, 'at', 0.3)
    const p = spr(s.t, at)
    if (p <= 0) return
    const st: TStyle = { family: w.titleFont, size: 96, color: w.ink }
    const fit = fitRich(c, s.title, st, 780, 3, 54)
    const plain = s.title.replace(/\*\*/g, '')
    const writeDur = timeOf(s, 'writeDur', Math.min(2.4, Array.from(plain).length * 0.09))
    const wp = ramp(s.t, at + 0.2, writeDur, (q) => q)
    const total = Array.from(plain).length
    let shown = Math.round(total * wp)
    const lh = Math.max(150, fit.size * 1.5)
    const px = 80,
      py = 270,
      pw = 920,
      ph = 760
    const top = py + ph / 2 + 30 - ((fit.lines.length - 1) * lh) / 2
    c.save()
    c.globalAlpha *= whiteEnter(c, w, p, 'quote', 540, py + ph / 2)
    c.translate(540, py + ph / 2)
    c.rotate(rad(-3 + jit(w, 'quote', 1.5)))
    c.translate(-540, -py - ph / 2)
    if (s.kind !== 'bare') {
      c.save()
      c.shadowColor = 'rgba(50,40,25,0.22)'
      c.shadowBlur = 16
      c.shadowOffsetY = 9
      fillRR(c, { x: px, y: py, w: pw, h: ph }, 4, '#FFFFFF')
      c.restore()
      c.strokeStyle = 'rgba(70,110,170,0.28)'
      c.lineWidth = 2.5
      c.beginPath()
      for (let ly = top + fit.size * 0.6 - lh * 2; ly < py + ph - 30; ly += lh) {
        if (ly < py + 60) continue
        c.moveTo(px + 40, ly)
        c.lineTo(px + pw - 40, ly)
      }
      c.stroke()
      if (w.palette === 'mono') {
        c.strokeStyle = w.ink
        c.lineWidth = 2
        c.strokeRect(px, py, pw, ph)
      }
    }
    setFace(c, w.titleFont, 260)
    c.fillStyle = w.red
    c.textAlign = 'left'
    c.textBaseline = 'alphabetic'
    c.globalAlpha *= 0.9
    c.fillText('“', px + 30, py + 230)
    c.globalAlpha /= 0.9
    const hl = ramp(s.t, timeOf(s, 'hlAt', at + writeDur + 0.3), 0.5, (q) => q)
    fit.lines.forEach((line, i) => {
      const ly = top + i * lh
      const sst = { ...st, size: fit.size }
      let x = px + 110
      for (const g of line) {
        const gw = textWidth(c, g.s, sst)
        const n = Math.max(0, Math.min(Array.from(g.s).length, shown))
        drawSegs(c, [{ s: Array.from(g.s).slice(0, n).join(''), hot: false }], x, ly, { ...sst, color: g.hot && hl > 0.5 ? w.red : w.ink })
        if (g.hot && g.s.trim()) inkPath(c, [[x, ly + fit.size * 0.58], [x + gw / 2, ly + fit.size * 0.62], [x + gw, ly + fit.size * 0.55]], hl, w.red, 6)
        shown -= n
        x += gw
      }
      if (i === fit.lines.length - 1) boardMark(c, 'star', Math.min(px + pw - 70, x + 50), ly - fit.size * 0.2, 70, ramp(s.t, timeOf(s, 'wavyAt', at + writeDur + 0.6), 0.6), w.red)
    })
    if (s.note) handText(c, w, '—— ' + s.note, px + pw - 50, py + ph - 60, 52, w.ink, ramp(s.t, timeOf(s, 'byAt', at + writeDur + 1), 0.6, (q) => q), 'right', 600)
    c.restore()
    decorations(c, w, s)
  }
}
/** 主题树：主题写在顶部一张便签上，往下手绘曲线分叉，每个分支末端一个手绘方框；手写一句在右下 */
const mindmap: WhiteCard = {
  size: PAGE,
  draw: (c, w, s) => {
    const cp = spr(s.t, timeOf(s, 'centerAt', 0.3))
    if (cp <= 0) return
    const nodes = s.items.slice(0, 6)
    const two = nodes.length > 3
    const row1 = two ? Math.ceil(nodes.length / 2) : nodes.length
    // 第一层挂在主题下面；超过 3 个时第二层挂在第一层对应的方框下面
    const nh = two ? 150 : 170
    const y1 = two ? 640 : 760,
      y2 = 940
    const slots = nodes.map((_, i): [number, number] => {
      if (i >= row1) return [0, y2]
      return [540 + (i - (row1 - 1) / 2) * (row1 >= 3 ? 320 : 380), y1]
    })
    slots.forEach((sl, i) => {
      if (i >= row1) sl[0] = slots[i - row1]![0]
    })
    const tx = 540,
      tw = 520,
      th = 200,
      ty = 210
    nodes.forEach((it, i) => {
      const at = itemAt(s, i, 0.9, 0.5)
      const [nx, ny] = slots[i]!
      const sx = i < row1 ? tx + (nx - tx) * 0.25 : nx,
        sy = i < row1 ? ty + th : y1 + nh / 2
      const pts: Array<[number, number]> = []
      for (let k = 0; k <= 20; k++) {
        const q = k / 20
        const mx = sx + (nx - sx) * eInOut(q) + jit(w, 'br' + i, 10) * Math.sin(q * Math.PI)
        pts.push([mx, sy + (ny - nh / 2 - 6 - sy) * q])
      }
      inkPath(c, pts, ramp(s.t, at - 0.3, 0.35, (q) => q), w.ink, 5)
      const p = spr(s.t, at)
      if (p <= 0) return
      setFace(c, w.titleFont, 54)
      const nw = Math.min(two ? 290 : 300, Math.max(200, c.measureText(it.text).width + 60))
      c.save()
      c.globalAlpha *= whiteEnter(c, w, p, 'mm' + i, nx, ny)
      c.translate(nx, ny)
      c.rotate(rad(jit(w, 'mm' + i, 2)))
      c.translate(-nx, -ny)
      fillRR(c, { x: nx - nw / 2, y: ny - nh / 2, w: nw, h: nh }, 6, 'rgba(255,255,255,0.88)')
      handRect(c, nx - nw / 2, ny - nh / 2, nw, nh, Math.min(1, p * 1.3), i % 2 ? w.red : w.ink, 4, 'mm' + i)
      noteText(c, w, it.text, nx, ny + 4, nw - 36, 54, w.ink, 1)
      c.restore()
    })
    c.save()
    c.globalAlpha *= whiteEnter(c, w, cp, 'center', tx, ty + th / 2)
    c.translate(tx, ty + th / 2)
    c.rotate(rad(-2 + jit(w, 'center', 2)))
    c.translate(-tx, -ty - th / 2)
    noteShape(c, w, tx - tw / 2, ty, tw, th, w.notes[0], 'center')
    noteText(c, w, s.title, tx, ty + th / 2 + 8, tw - 70, 80, w.ink, 2)
    c.restore()
    if (s.note) handText(c, w, s.note, 1000, 1130, 60, w.red, ramp(s.t, timeOf(s, 'handAt', itemAt(s, nodes.length, 0.9, 0.5) + 0.3), Math.max(0.5, s.note.length * 0.09), (q) => q), 'right', 700)
    decorations(c, w, s)
  }
}
/** 留言纸：一张横格便签当留言纸，提问写在上半（昵称 + 手绘小心形点赞数），回复写在贴在右下的小便签上（逐字打出） */
const comment: WhiteCard = {
  size: PAGE,
  draw: (c, w, s) => {
    whiteTitle(c, w, s)
    const isReply = (it: { me: boolean; text: string }): boolean => it.me || /^(作者回复|作者|回复)\s*[：:]/.test(it.text)
    const asks = s.items.map((it, i) => ({ it, i })).filter((x) => !isReply(x.it)).slice(0, 2)
    const reply = s.items.map((it, i) => ({ it, i })).find((x) => isReply(x.it))
    const px = 80,
      py = 300,
      pw = 920,
      ph = reply ? 620 : 800
    const first = asks[0] ? itemAt(s, asks[0].i, 0.5, 1.5) : 0.5
    const pp = spr(s.t, first)
    if (pp <= 0) return decorations(c, w, s)
    c.save()
    c.globalAlpha *= whiteEnter(c, w, pp, 'paper', px + pw / 2, py + ph / 2)
    c.translate(px + pw / 2, py + ph / 2)
    c.rotate(rad(-1 + jit(w, 'paper', 1.2)))
    c.translate(-px - pw / 2, -py - ph / 2)
    noteShape(c, w, px, py, pw, ph, '#FFFFFF', 'paper')
    c.strokeStyle = 'rgba(70,110,170,0.22)'
    c.lineWidth = 2
    c.beginPath()
    for (let ly = py + 130; ly < py + ph - 20; ly += 70) {
      c.moveTo(px + 30, ly)
      c.lineTo(px + pw - 30, ly)
    }
    c.stroke()
    let y = py + 80
    asks.forEach(({ it, i }) => {
      const m = /^([^：:]{1,8})[：:]\s*(.*)$/.exec(it.text)
      const user = m?.[1] ?? ''
      const body = m?.[2] ?? it.text
      const p = ramp(s.t, itemAt(s, i, 0.5, 1.5), 0.4)
      const st: TStyle = { family: 'sans', size: 52, weight: 700, color: w.ink }
      const fit = fitRich(c, body, st, pw - 120, 2, 32)
      c.save()
      c.globalAlpha *= p
      if (user) {
        setFace(c, w.titleFont, 40)
        c.fillStyle = w.muted
        c.textAlign = 'left'
        c.textBaseline = 'middle'
        c.fillText(user, px + 60, y, 400)
      }
      if (it.value) {
        setFace(c, 'sans', 36, 700)
        c.textAlign = 'right'
        c.fillStyle = w.red
        c.fillText(it.value, px + pw - 60, y)
        const hx = px + pw - 80 - c.measureText(it.value).width - 26
        boardMark(c, 'heart', hx, y, 52, Math.min(1, p * 1.2), w.red)
      }
      fit.lines.forEach((l, li) => drawSegs(c, l, px + 60, y + 80 + li * fit.size * 1.35, { ...st, size: fit.size }))
      c.restore()
      y += 80 + fit.lines.length * fit.size * 1.35 + 50
    })
    c.restore()
    if (reply) {
      const at = itemAt(s, reply.i, 0.5, 1.5)
      const p = spr(s.t, at)
      if (p > 0) {
        const body = reply.it.text.replace(/^(作者回复|作者|回复)\s*[：:]\s*/, '')
        const nw = 620,
          nh = 330,
          nx = 1000 - nw,
          ny = 1170 - nh
        const st: TStyle = { family: 'sans', size: 46, weight: 600, color: w.ink }
        c.save()
        c.globalAlpha *= whiteEnter(c, w, p, 'reply', nx + nw / 2, ny + nh / 2)
        c.translate(nx + nw / 2, ny + nh / 2)
        c.rotate(rad(3 + jit(w, 'reply', 2)))
        c.translate(-nx - nw / 2, -ny - nh / 2)
        noteShape(c, w, nx, ny, nw, nh, w.notes[0], 'reply')
        const fit = fitRich(c, body, st, nw - 90, 4, 28)
        const typed = ramp(s.t, at + 0.3, Math.max(0.6, Array.from(body).length * 0.07), (q) => q)
        let left = Math.round(Array.from(body).length * typed)
        const lh = fit.size * 1.35
        const y0 = ny + nh / 2 + 10 - ((fit.lines.length - 1) * lh) / 2
        fit.lines.forEach((l, li) => {
          const t = l.map((g) => g.s).join('')
          const n = Math.max(0, Math.min(Array.from(t).length, left))
          left -= n
          drawSegs(c, segsOf(Array.from(t).slice(0, n).join('')), nx + 45, y0 + li * lh, { ...st, size: fit.size })
        })
        c.restore()
      }
    }
    decorations(c, w, s)
  }
}
/** 信封收尾：信封打开、标题写在抽出来的信纸上，手写一句在信封下面，图标画在信封两侧 */
const outro: WhiteCard = {
  size: PAGE,
  draw: (c, w, s) => {
    const at = timeOf(s, 'at', 0.3)
    const p = spr(s.t, at)
    if (p <= 0) return
    const ex = 170,
      ey = 600,
      ew = 740,
      eh = 400
    const open = ramp(s.t, at + 0.35, 0.45, eInOut)
    const pull = ramp(s.t, at + 0.7, 0.6)
    const env = w.notes[3]
    c.save()
    c.globalAlpha *= whiteEnter(c, w, p, 'outro', 540, ey + eh / 2)
    c.lineWidth = 4
    c.strokeStyle = w.ink
    c.lineJoin = 'round'
    // 信封背面
    fillRR(c, { x: ex, y: ey, w: ew, h: eh }, 8, env)
    c.save()
    c.fillStyle = 'rgba(0,0,0,0.12)'
    c.fillRect(ex, ey, ew, eh)
    c.restore()
    // 打开的封盖（翻到上面）
    if (open > 0.5) {
      const k = (open - 0.5) * 2
      c.beginPath()
      c.moveTo(ex, ey)
      c.lineTo(ex + ew / 2, ey - 220 * k)
      c.lineTo(ex + ew, ey)
      c.closePath()
      c.fillStyle = env
      c.fill()
      c.stroke()
    }
    // 信纸：从信封里抽出来
    const lw = ew - 80,
      lh = 440
    const ly = ey + 40 - pull * 400
    c.save()
    c.beginPath()
    c.rect(ex - 40, -200, ew + 80, ey + eh * 0.55 + 200)
    c.clip()
    c.save()
    c.shadowColor = 'rgba(50,40,25,0.2)'
    c.shadowBlur = 10
    c.shadowOffsetY = 4
    fillRR(c, { x: ex + 40, y: ly, w: lw, h: lh }, 6, '#FFFFFF')
    c.restore()
    c.beginPath()
    c.roundRect(ex + 40, ly, lw, lh, 6)
    c.lineWidth = 2
    c.stroke()
    const st: TStyle = { family: w.titleFont, size: 92, color: w.ink, hot: w.red }
    const fit = fitRich(c, s.title, st, lw - 70, 2, 50)
    const tl = fit.size * 1.22
    c.globalAlpha *= Math.min(1, pull * 1.5)
    fit.lines.forEach((l, i) => drawSegs(c, l, 540, ly + 170 - ((fit.lines.length - 1) * tl) / 2 + i * tl, { ...st, size: fit.size }, 'center'))
    c.restore()
    // 信封正面（V 字口袋）压在信纸上
    c.beginPath()
    c.moveTo(ex, ey + 40)
    c.lineTo(ex + ew / 2, ey + eh * 0.55)
    c.lineTo(ex + ew, ey + 40)
    c.lineTo(ex + ew, ey + eh)
    c.lineTo(ex, ey + eh)
    c.closePath()
    c.fillStyle = env
    c.fill()
    c.lineWidth = 4
    c.stroke()
    // 还没打开的封盖（盖在口袋上，往上翻）
    if (open <= 0.5) {
      const k = 1 - open * 2
      c.beginPath()
      c.moveTo(ex, ey)
      c.lineTo(ex + ew / 2, ey + eh * 0.6 * k)
      c.lineTo(ex + ew, ey)
      c.closePath()
      c.fillStyle = env
      c.fill()
      c.stroke()
    }
    c.beginPath()
    c.roundRect(ex, ey, ew, eh, 8)
    c.stroke()
    c.restore()
    const [sub, ...icons] = s.items
    if (sub) {
      const sp = ramp(s.t, sub.at ?? at + 1.3, Math.max(0.5, sub.text.length * 0.08), (q) => q)
      handText(c, w, sub.text, 540, 1095, 72, w.red, sp, 'center', 900)
    }
    const spots: Array<[number, number]> = [[90, 800], [990, 800], [130, 380], [950, 380]]
    icons.slice(0, 4).forEach((it, i) => {
      const [x, y] = spots[i]!
      boardMark(c, (['question', 'heart', 'star', 'bulb', 'fire', 'exclaim', 'bolt', 'check', 'eyes'].includes(it.text) ? it.text : 'star') as Parameters<typeof boardMark>[1], x, y, 120, ramp(s.t, it.at ?? at + 1.8 + i * 0.4, 0.5), i % 2 ? w.red : w.ink)
    })
    decorations(c, w, s)
  }
}
export const WHITE_C: Record<string, WhiteCard> = { 'board-shot': boardShot, 'board-quote': boardQuote, mindmap, comment, outro }
