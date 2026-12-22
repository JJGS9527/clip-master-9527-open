/**
 * 讲解板干货风：叠在人物上的卡（A：开场重话、开场设问、开场数字、误区翻转、术语注解、出镜名牌、一句点睛、提醒条、分段标题）
 * 和全屏讲解（C：流程链、结尾划重点）。设计像素：竖屏 1080 宽画布上的像素，卡片左上角在原点。
 */
import { fillRR, mix, rgba } from './fxCleanKit'
import { eOut, ramp, setFace, STUDIO_INK, type C, type Studio } from './fxBoardTheme'
import { countText, headOf, kicker, shellPath, studioShell } from './fxBoardDraw'
import { drawLines, drawSegs, fitRich, segsOf, textWidth, type TStyle } from './fxBoardText'
import { activeItem, itemAt, timeOf, type StudioCard } from './fxBoardSpec'
import { splitNum } from './fxBoardStudioData'

const SHADOW = (c: C, on: boolean): void => {
  c.shadowColor = on ? 'rgba(0,0,0,0.45)' : 'transparent'
  c.shadowBlur = on ? 14 : 0
  c.shadowOffsetY = on ? 3 : 0
}
const titleSt = (th: Studio, size: number, color: string, hot: string): TStyle => ({ family: th.titleFont, size, weight: th.titleWeight, color, hot, spacing: th.elegant ? 0.06 : 0 })
const lineW = (c: C, lines: ReturnType<typeof fitRich>['lines'], st: TStyle): number => Math.max(0, ...lines.map((l) => textWidth(c, l.map((g) => g.s).join(''), st)))

/**
 * 标签块：底色 78% 不透明的直角块（圆角 6）写标题（重点强调色 + 下划线），上面可挂一个强调色小页签（深色字）。
 * 返回整块的宽高和标题块的顶边。
 */
function labelBlock(c: C, th: Studio, raw: string, x: number, y: number, maxW: number, size: number, min: number, tab = '', hl = 1, maxLines = 2): { w: number; h: number; top: number } {
  const st = titleSt(th, size, th.baseText, th.accent)
  const fit = fitRich(c, raw, st, maxW - 56, maxLines, min)
  const s2 = { ...st, size: fit.size }
  const bw = Math.min(maxW, lineW(c, fit.lines, s2) + 56),
    bh = fit.lines.length * fit.size * 1.28 + 36
  let top = y
  if (tab) {
    setFace(c, 'sans', 26, 800)
    const tw = Math.min(maxW, c.measureText(tab).width + 34)
    c.fillStyle = th.accent
    c.beginPath()
    c.roundRect(x, y, tw, 46, [6, 6, 0, 0])
    c.fill()
    c.fillStyle = STUDIO_INK
    c.textAlign = 'left'
    c.textBaseline = 'middle'
    c.fillText(tab, x + 17, y + 24, tw - 34)
    top = y + 46
  }
  c.save()
  SHADOW(c, true)
  c.beginPath()
  c.roundRect(x, top, bw, bh, tab ? [0, 6, 6, 6] : 6)
  c.fillStyle = rgba(th.base, 0.78)
  c.fill()
  c.restore()
  drawLines(c, fit.lines, x + 28, top + 18 + fit.size * 0.64, s2, 1.28, 'left', { fx: 'underline', p: hl, band: th.accent })
  return { w: bw, h: bh + top - y, top }
}

const hook: StudioCard = {
  size: () => ({ w: 936, h: 320 }),
  draw: (c, th, s, w) => {
    const p = ramp(s.t, 0, 0.36)
    const hl = ramp(s.t, timeOf(s, 'hlAt', 0.6), 0.4)
    c.globalAlpha *= p
    c.translate((1 - p) * -30, 0)
    labelBlock(c, th, s.title, 0, 0, w, 72, 46, s.note, hl)
  }
}
const question: StudioCard = {
  size: () => ({ w: 936, h: 320 }),
  draw: (c, th, s, w) => {
    const hlAt = timeOf(s, 'hlAt', 0.7)
    const hl = ramp(s.t, hlAt, 0.45)
    const p = ramp(s.t, 0, 0.36)
    c.globalAlpha *= p
    c.translate((1 - p) * -30, 0)
    const b = labelBlock(c, th, s.title.replace(/[?？]\s*$/, ''), 0, 0, w - 60, 66, 44, s.note, hl)
    // 右上角压一枚圆章，章里是标题末尾的问号
    const sp = ramp(s.t, hlAt - 0.1, 0.35)
    if (sp <= 0) return
    c.save()
    c.translate(b.w - 8, b.top + 6)
    c.rotate(0.14)
    c.scale(1.5 - 0.5 * sp, 1.5 - 0.5 * sp)
    c.globalAlpha *= sp
    c.beginPath()
    c.arc(0, 0, 36, 0, Math.PI * 2)
    c.fillStyle = th.accent
    c.fill()
    c.beginPath()
    c.arc(0, 0, 29, 0, Math.PI * 2)
    c.strokeStyle = 'rgba(25,28,34,0.45)'
    c.lineWidth = 2
    c.stroke()
    setFace(c, 'sans', 44, 900)
    c.fillStyle = STUDIO_INK
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText('？', 0, 2)
    c.restore()
  }
}
const hookNum: StudioCard = {
  size: () => ({ w: 936, h: 300 }),
  draw: (c, th, s, w) => {
    const it = s.items[0]
    const label = s.note || it?.text || ''
    const value = it?.value || it?.text || ''
    const at = timeOf(s, 'valueAt', 0.35)
    const [n, unit] = splitNum(value)
    // 左边强调色方砖：数字在上、单位在下
    const p0 = ramp(s.t, 0, 0.36)
    c.save()
    c.globalAlpha *= p0
    c.translate(110, 150)
    c.scale(0.8 + 0.2 * p0, 0.8 + 0.2 * p0)
    c.save()
    SHADOW(c, true)
    fillRR(c, { x: -110, y: -110, w: 220, h: 220 }, 8, th.accent)
    c.restore()
    let size = 130 * th.numScale
    setFace(c, th.numFont, size, 700)
    while (size > 40 && c.measureText(countText(n, 1)).width > 190) {
      size *= 0.92
      setFace(c, th.numFont, size, 700)
    }
    const np = ramp(s.t, at, 0.2)
    c.globalAlpha *= np
    c.fillStyle = STUDIO_INK
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(countText(n, ramp(s.t, at, 0.8, (x) => x)), 0, unit ? -22 : 0)
    if (unit) {
      setFace(c, 'sans', 40, 800)
      c.fillText(unit, 0, 66, 190)
    }
    c.restore()
    // 方砖右边的标签块
    const lp = ramp(s.t, timeOf(s, 'lineAt', at + 0.6), 0.36)
    c.save()
    c.globalAlpha *= lp
    c.translate((1 - lp) * -20, 0)
    labelBlock(c, th, s.title, 244, 66, w - 244, 46, 30, label, ramp(s.t, timeOf(s, 'hlAt', at + 0.9), 0.4))
    c.restore()
  }
}
const flip: StudioCard = {
  size: () => ({ w: 936, h: 320 }),
  draw: (c, th, s, w) => {
    const a = s.items[0]?.value || s.items[0]?.text || ''
    const b = s.items[1]?.value || s.items[1]?.text || ''
    const strikeAt = timeOf(s, 'strikeAt', 1.1)
    const bAt = timeOf(s, 'bAt', strikeAt + 0.55)
    const p = ramp(s.t, 0, 0.36)
    c.globalAlpha *= p
    c.save()
    SHADOW(c, true)
    kicker(c, th, s.title || s.note, 0, 22, 24, th.accent)
    c.restore()
    // 上：灰色标签写第一条，灰色斜杠划掉
    const sp = ramp(s.t, strikeAt, 0.35)
    setFace(c, 'sans', 26, 700)
    const lead = '常听说'
    const lw = c.measureText(lead).width + 16
    const ast: TStyle = { family: 'sans', size: 40, weight: 800, color: mix('#FFFFFF', '#A3A8B0', sp) }
    const afit = fitRich(c, a, ast, w - 60 - lw, 1, 26)
    const aw = textWidth(c, a, { ...ast, size: afit.size })
    const tw = Math.min(w, 28 + lw + aw + 28)
    c.save()
    SHADOW(c, true)
    fillRR(c, { x: 0, y: 60, w: tw, h: 72 }, 6, 'rgba(70,75,84,0.9)')
    c.restore()
    setFace(c, 'sans', 26, 700)
    c.fillStyle = '#C9CDD3'
    c.textAlign = 'left'
    c.textBaseline = 'middle'
    c.fillText(lead, 28, 97)
    drawLines(c, afit.lines, 28 + lw, 96, { ...ast, size: afit.size })
    if (sp > 0) {
      c.strokeStyle = '#2A2E35'
      c.lineWidth = 5
      c.lineCap = 'round'
      c.beginPath()
      c.moveTo(22 + lw, 114)
      c.lineTo(22 + lw + (aw + 12) * sp, 114 - 36 * sp)
      c.stroke()
    }
    // 中间向下的 V 形箭头，下：强调色标签写第二条
    const bp = ramp(s.t, bAt, 0.36)
    c.save()
    c.globalAlpha *= bp
    c.save()
    SHADOW(c, true)
    c.strokeStyle = th.accent
    c.lineWidth = 6
    c.lineCap = 'round'
    c.lineJoin = 'round'
    c.beginPath()
    c.moveTo(26, 148)
    c.lineTo(46, 170)
    c.lineTo(66, 148)
    c.stroke()
    c.restore()
    c.translate(0, (1 - bp) * 20)
    setFace(c, 'sans', 26, 800)
    const lead2 = '实际是'
    const lw2 = c.measureText(lead2).width + 16
    const bst = titleSt(th, 50, STUDIO_INK, STUDIO_INK)
    const bfit = fitRich(c, b, bst, w - 60 - lw2, 1, 30)
    const bw = Math.min(w, 28 + lw2 + textWidth(c, b, { ...bst, size: bfit.size }) + 28)
    c.save()
    SHADOW(c, true)
    fillRR(c, { x: 0, y: 190, w: bw, h: 88 }, 6, th.accent)
    c.restore()
    setFace(c, 'sans', 26, 800)
    c.fillStyle = 'rgba(25,28,34,0.7)'
    c.textAlign = 'left'
    c.textBaseline = 'middle'
    c.fillText(lead2, 28, 235)
    drawLines(c, bfit.lines, 28 + lw2, 233, { ...bst, size: bfit.size }, 1.2, 'left', { fx: 'underline', p: ramp(s.t, timeOf(s, 'markAt', bAt + 0.5), 0.5), band: STUDIO_INK })
    c.restore()
  }
}
const term: StudioCard = {
  size: (s) => ({ w: 600, h: 210 + (s.items.length > 1 ? 100 : 0) }),
  draw: (c, th, s, w, h) => {
    const line = th.dark ? 'rgba(255,255,255,0.2)' : 'rgba(18,22,28,0.16)'
    c.save()
    SHADOW(c, true)
    fillRR(c, { x: 0, y: 0, w, h }, 6, rgba(th.base, 0.88))
    c.restore()
    c.fillStyle = th.accent
    c.fillRect(0, 0, w, 4)
    // 大号词 + 右边的描边小胶囊（note，没写不画）
    const st = titleSt(th, 52, th.baseText, th.accent)
    const ww = drawSegs(c, segsOf(s.title), 32, 62, st).w
    if (s.note) kicker(c, th, s.note, 32 + ww + 18, 64, 20, th.accent)
    c.fillStyle = line
    c.fillRect(32, 104, w - 64, 1.5)
    const def = s.items[0]
    const hl = ramp(s.t, timeOf(s, 'hlAt', 1.2), 0.5)
    const dst: TStyle = { family: 'sans', size: 26, weight: 600, color: th.baseText, hot: th.accent }
    const fit = fitRich(c, def?.text ?? '', dst, w - 64, 1, 18)
    drawLines(c, fit.lines, 32, 140, { ...dst, size: fit.size }, 1.3, 'left', { fx: 'underline', p: hl, band: th.accent })
    if (def?.sub) {
      setFace(c, 'sans', 21, 500)
      c.fillStyle = th.baseMuted
      c.textAlign = 'left'
      c.textBaseline = 'middle'
      c.fillText(def.sub, 32, 178, w - 64)
    }
    // 组成部分：一条横线上的圆点步进条，依次点亮
    const subs = s.items.slice(1, 5)
    if (!subs.length) return
    const ly = h - 66,
      x0 = 60,
      x1 = w - 60
    const xs = subs.map((_, i) => (subs.length === 1 ? (x0 + x1) / 2 : x0 + ((x1 - x0) * i) / (subs.length - 1)))
    const lit = subs.map((_, i) => s.t >= itemAt(s, i + 1, 1.6, 0.5))
    const k = lit.lastIndexOf(true)
    c.fillStyle = line
    c.fillRect(x0, ly - 1.5, x1 - x0, 3)
    if (k > 0) {
      c.fillStyle = th.accent
      c.fillRect(x0, ly - 1.5, xs[k]! - x0, 3)
    }
    subs.forEach((it, i) => {
      c.beginPath()
      c.arc(xs[i]!, ly, lit[i] ? 11 : 8, 0, Math.PI * 2)
      c.fillStyle = lit[i] ? th.accent : th.baseMuted
      c.fill()
      setFace(c, 'sans', 22, lit[i] ? 800 : 600)
      c.fillStyle = lit[i] ? th.baseText : th.baseMuted
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(it.text, xs[i]!, ly + 36, (x1 - x0) / Math.max(1, subs.length - 1) + 40)
    })
  }
}
const nameplate: StudioCard = {
  size: () => ({ w: 640, h: 150 }),
  draw: (c, th, s, w) => {
    const role = s.items[0]
    const stat = s.items.find((x, i) => i > 0 && x.value)
    const p = ramp(s.t, 0, 0.36)
    const room = stat ? w - 150 : w
    c.globalAlpha *= p
    // 上层：强调色条写名字
    setFace(c, th.titleFont, 46, th.titleWeight)
    const uw = Math.min(room, c.measureText(s.title).width + 56)
    c.save()
    SHADOW(c, true)
    c.fillStyle = th.accent
    c.fillRect(0, 0, uw, 76)
    c.restore()
    c.fillStyle = STUDIO_INK
    c.textAlign = 'left'
    c.textBaseline = 'middle'
    c.fillText(s.title, 28, 40, uw - 56)
    // 下层：底色条写身份｜机构
    const lp = ramp(s.t, timeOf(s, 'lineAt', 0.4), 0.5)
    const info = [role?.text, role?.sub].filter(Boolean).join('｜')
    setFace(c, 'sans', 24, 600)
    const lw = Math.min(room, Math.max(uw, c.measureText(info).width + 48))
    c.save()
    SHADOW(c, true)
    c.fillStyle = rgba(th.base, 0.9)
    c.fillRect(0, 76, lw * lp, 56)
    c.restore()
    c.save()
    c.beginPath()
    c.rect(0, 76, lw * lp, 56)
    c.clip()
    c.fillStyle = th.baseText
    c.fillText(info, 24, 105, lw - 48)
    c.restore()
    if (!stat) return
    // 右端的圆形徽章：数字大、单位小
    const sp = ramp(s.t, stat.at ?? 0.8, 0.4)
    const cx = w - 70,
      cy = 72
    const [n, unit] = splitNum(stat.value)
    c.save()
    c.globalAlpha *= sp
    c.translate(cx, cy)
    c.scale(0.7 + 0.3 * sp, 0.7 + 0.3 * sp)
    c.save()
    SHADOW(c, true)
    c.beginPath()
    c.arc(0, 0, 64, 0, Math.PI * 2)
    c.fillStyle = rgba(th.base, 0.94)
    c.fill()
    c.restore()
    c.beginPath()
    c.arc(0, 0, 60, 0, Math.PI * 2)
    c.strokeStyle = th.accent
    c.lineWidth = 4
    c.stroke()
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    setFace(c, 'sans', 18, 700)
    c.fillStyle = th.baseMuted
    c.fillText(stat.text, 0, -34, 90)
    setFace(c, th.numFont, 50 * th.numScale, 700)
    c.fillStyle = th.accent
    c.fillText(countText(n, ramp(s.t, stat.at ?? 0.8, 0.6, (x) => x)), 0, 4, 96)
    if (unit) {
      setFace(c, 'sans', 18, 800)
      c.fillStyle = th.baseText
      c.fillText(unit, 0, 38, 90)
    }
    c.restore()
  }
}
const quote: StudioCard = {
  size: () => ({ w: 780, h: 300 }),
  draw: (c, th, s, w, h) => {
    studioShell(c, th, w, h)
    const head = headOf(th, '')
    // 左边一条 10px 强调色竖条
    c.save()
    shellPath(c, w, h, th.cardRadius)
    c.clip()
    c.fillStyle = th.accent
    c.fillRect(0, head, 10, h - head)
    c.restore()
    // 右下角一个大号描边引号
    c.save()
    setFace(c, 'serif', 170, 900)
    c.strokeStyle = th.cardAc
    c.lineWidth = 3
    c.textAlign = 'right'
    c.textBaseline = 'top'
    c.globalAlpha *= 0.85
    c.strokeText('”', w - 30, h - 132)
    c.restore()
    const st = titleSt(th, 46, th.cardText, th.cardAc)
    const fit = fitRich(c, s.title, st, w - 150, 2, 30)
    drawLines(c, fit.lines, 48, head + 70, { ...st, size: fit.size }, 1.34, 'left', { fx: 'underline', p: ramp(s.t, timeOf(s, 'hlAt', 1), 0.55), band: th.accent })
    const by = s.note || s.items[0]?.text || ''
    if (by) {
      c.globalAlpha *= ramp(s.t, timeOf(s, 'byAt', 1.4), 0.36)
      const yb = h - (th.bar ? 52 : 44)
      c.fillStyle = th.cardAc
      c.fillRect(48, yb - 1.5, 28, 3)
      setFace(c, 'sans', 24, 500)
      c.fillStyle = th.cardMuted
      c.textAlign = 'left'
      c.textBaseline = 'middle'
      c.fillText(by, 90, yb, w - 260)
    }
  }
}
const WARN_TYPE: Record<string, string> = { risk: '风险', info: '提示', law: '规定' }
/** 提醒条左端方块里的图标：risk 三角感叹号 / info 圆形 i / law 「§」 */
function warnIcon(c: C, kind: string, x: number, y: number, ink: string): void {
  c.save()
  c.strokeStyle = ink
  c.fillStyle = ink
  c.lineWidth = 4
  c.lineCap = 'round'
  c.lineJoin = 'round'
  if (kind === 'risk') {
    c.beginPath()
    c.moveTo(x, y - 20)
    c.lineTo(x + 22, y + 18)
    c.lineTo(x - 22, y + 18)
    c.closePath()
    c.stroke()
    c.beginPath()
    c.moveTo(x, y - 7)
    c.lineTo(x, y + 5)
    c.stroke()
    c.fillRect(x - 2, y + 9, 4, 4)
  } else if (kind === 'info') {
    c.beginPath()
    c.arc(x, y, 19, 0, Math.PI * 2)
    c.stroke()
    c.beginPath()
    c.moveTo(x, y - 2)
    c.lineTo(x, y + 10)
    c.stroke()
    c.fillRect(x - 2, y - 11, 4, 4)
  } else {
    setFace(c, 'serif', 40, 900)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText('§', x, y + 2)
  }
  c.restore()
}
const warn: StudioCard = {
  size: () => ({ w: 936, h: 76 }),
  draw: (c, th, s, w, h) => {
    const kind = ['risk', 'info', 'law'].includes(s.kind) ? s.kind : ['risk', 'info', 'law'].includes(s.note) ? s.note : 'risk'
    const color = kind === 'risk' ? th.warn : th.accent
    const type = WARN_TYPE[kind]!
    setFace(c, 'sans', 22, 800)
    const capW = c.measureText(type).width + 22 * 1.1
    const st: TStyle = { family: 'sans', size: 32, weight: 700, color: th.baseText, hot: kind === 'risk' ? th.warnSoft : th.accent }
    const fit = fitRich(c, s.title, st, w - h - 48 - capW - 32, 1, 22)
    const tw = textWidth(c, s.title, { ...st, size: fit.size })
    const bw = Math.min(w, h + 24 + tw + 24 + capW + 20)
    const p = ramp(s.t, 0, 0.36)
    c.save()
    c.beginPath()
    c.rect(-20, -20, (bw + 20) * p + 20, h + 40)
    c.clip()
    c.save()
    SHADOW(c, true)
    fillRR(c, { x: 0, y: 0, w: bw, h }, 6, rgba(th.base, 0.9))
    c.restore()
    c.beginPath()
    c.roundRect(0, 0, h, h, [6, 0, 0, 6])
    c.fillStyle = color
    c.fill()
    warnIcon(c, kind, h / 2, h / 2, kind === 'risk' ? '#FFFFFF' : STUDIO_INK)
    drawLines(c, fit.lines, h + 24, h / 2, { ...st, size: fit.size }, 1.2, 'left', { fx: 'underline', p: ramp(s.t, timeOf(s, 'hlAt', 0.8), 0.5), band: color })
    kicker(c, th, type, bw - capW - 20, h / 2, 22, color)
    c.restore()
  }
}
const chapter: StudioCard = {
  size: () => ({ w: 936, h: 240 }),
  draw: (c, th, s, w) => {
    const [pre = '第', no = '1', post = '点'] = s.items.map((x) => x.text)
    const p = ramp(s.t, 0, 0.4)
    c.globalAlpha *= p
    // 横贯的一条细线
    const lp = ramp(s.t, 0.1, 0.6)
    c.save()
    SHADOW(c, true)
    c.fillStyle = 'rgba(255,255,255,0.8)'
    c.fillRect(150, 119, (w - 150) * lp, 3)
    // 线上左侧的强调色实心圆，数字在圆里滚出来
    c.beginPath()
    c.arc(70, 120, 70 * (0.7 + 0.3 * p), 0, Math.PI * 2)
    c.fillStyle = th.accent
    c.fill()
    c.restore()
    const np = ramp(s.t, 0.15, 0.5)
    c.save()
    c.beginPath()
    c.arc(70, 120, 66, 0, Math.PI * 2)
    c.clip()
    setFace(c, th.numFont, 96 * th.numScale, 700)
    c.fillStyle = STUDIO_INK
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(no, 70, 124 + (1 - np) * 100, 120)
    c.restore()
    c.save()
    SHADOW(c, true)
    setFace(c, 'sans', 28, 800)
    c.fillStyle = th.accent
    c.textAlign = 'left'
    c.textBaseline = 'middle'
    c.fillText(pre + no + post, 168, 84)
    const tp = ramp(s.t, timeOf(s, 'titleAt', 0.45), 0.4)
    c.globalAlpha *= tp
    c.translate((1 - tp) * 20, 0)
    const st = titleSt(th, 46, '#FFFFFF', th.accent)
    const fit = fitRich(c, s.title, st, w - 170, 1, 26)
    drawLines(c, fit.lines, 168, 170, { ...st, size: fit.size }, 1.2, 'left', { fx: 'underline', p: ramp(s.t, timeOf(s, 'hlAt', 0.9), 0.4), band: th.accent })
    c.restore()
  }
}

const FLOW_W = 540,
  FLOW_H = 112,
  FLOW_STEP = 150
/** C · 流程链：节点左右交替（蛇形），弯曲连线连起来，编号写在菱形里，说到哪一个点亮哪一个 */
const flow: StudioCard = {
  size: (s) => ({ w: 888, h: 190 + Math.min(6, s.items.length) * FLOW_STEP }),
  draw: (c, th, s, w) => {
    const ink = th.baseText
    if (s.note) kicker(c, th, s.note, 0, 24, 22, th.accent)
    const st = titleSt(th, 52, ink, th.accent)
    const fit = fitRich(c, s.title, st, w, 1, 34)
    const ty = s.note ? 90 : 40
    drawLines(c, fit.lines, 0, ty, { ...st, size: fit.size }, 1.3, 'left', { fx: 'underline', p: ramp(s.t, timeOf(s, 'hlAt', 0.4), 0.4), band: th.accent })
    const items = s.items.slice(0, 6)
    const now = activeItem(s, 0.6, 0.8)
    const y0 = ty + 70
    const pos = (i: number): { x: number; y: number } => ({ x: i % 2 === 0 ? 0 : w - FLOW_W, y: y0 + i * FLOW_STEP })
    items.forEach((it, i) => {
      const { x, y } = pos(i)
      const show = ramp(s.t, 0.2 + 0.12 * i, 0.3)
      const at = itemAt(s, i, 0.6, 0.8)
      const lit = ramp(s.t, at, 0.36)
      if (show <= 0) return
      if (i > 0) {
        // 弯曲连线：上一个节点底边中点 → 这一个顶边中点
        const a = pos(i - 1)
        const fx = a.x + FLOW_W / 2,
          fy = a.y + FLOW_H,
          tx = x + FLOW_W / 2
        const grow = ramp(s.t, at - 0.4, 0.4, (q) => q)
        const len = Math.hypot(tx - fx, y - fy) * 1.25
        c.save()
        c.globalAlpha *= show
        c.strokeStyle = lit > 0 ? th.accent : th.baseMuted
        c.lineWidth = 4
        c.setLineDash([len * Math.max(0.001, grow), len])
        c.beginPath()
        c.moveTo(fx, fy)
        c.bezierCurveTo(fx, fy + 34, tx, y - 34, tx, y)
        c.stroke()
        c.restore()
      }
      c.save()
      c.globalAlpha *= show * (0.45 + 0.55 * lit)
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.3)'
      c.shadowBlur = 12
      c.shadowOffsetY = 4
      fillRR(c, { x, y, w: FLOW_W, h: FLOW_H }, 10, th.dark ? '#F6F3EC' : '#FFFFFF')
      c.restore()
      if (i === now) {
        c.strokeStyle = th.accent
        c.lineWidth = 4
        c.beginPath()
        c.roundRect(x, y, FLOW_W, FLOW_H, 10)
        c.stroke()
      }
      // 编号写在菱形里
      c.save()
      c.translate(x + 58, y + FLOW_H / 2)
      c.rotate(Math.PI / 4)
      c.fillStyle = lit > 0 ? th.accent : '#D9D4C8'
      c.fillRect(-26, -26, 52, 52)
      c.restore()
      setFace(c, th.numFont, 30 * th.numScale, 700)
      c.fillStyle = STUDIO_INK
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(String(i + 1), x + 58, y + FLOW_H / 2 + 1)
      c.textAlign = 'left'
      setFace(c, 'sans', 34, 800)
      c.fillStyle = STUDIO_INK
      c.fillText(it.text, x + 112, it.sub ? y + 40 : y + FLOW_H / 2, FLOW_W - 130)
      if (it.sub) {
        setFace(c, 'sans', 23, 500)
        c.fillStyle = '#7A808A'
        c.fillText(it.sub, x + 112, y + 80, FLOW_W - 130)
      }
      c.restore()
    })
  }
}
/** 书签图标（中心在原点），fill 0→1 从空心变实心 */
function bookmark(c: C, color: string, fill: number): void {
  c.beginPath()
  c.moveTo(-20, -28)
  c.lineTo(20, -28)
  c.lineTo(20, 28)
  c.lineTo(0, 14)
  c.lineTo(-20, 28)
  c.closePath()
  if (fill > 0) {
    c.save()
    c.globalAlpha *= fill
    c.fillStyle = color
    c.fill()
    c.restore()
  }
  c.strokeStyle = color
  c.lineWidth = 4
  c.lineJoin = 'round'
  c.stroke()
}
/** C · 结尾划重点：居中的「要点票根」，编号大砖逐条出来，底部书签在 saveAt 变实心并弹一下 */
const end: StudioCard = {
  size: (s) => ({ w: 888, h: 440 + Math.min(5, s.items.length) * 100 }),
  draw: (c, th, s, w, h) => {
    const ink = th.baseText
    const edge = th.dark ? 'rgba(255,255,255,0.18)' : 'rgba(18,22,28,0.14)'
    fillRR(c, { x: 0, y: 0, w, h }, 16, th.dark ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.6)')
    c.strokeStyle = edge
    c.lineWidth = 1.5
    c.beginPath()
    c.roundRect(0, 0, w, h, 16)
    c.stroke()
    if (s.note) {
      setFace(c, 'sans', 22, 800)
      kicker(c, th, s.note, w / 2 - (c.measureText(s.note).width + 22 * 1.1) / 2, 52, 22, th.accent)
    }
    const st = titleSt(th, 54, ink, th.accent)
    const fit = fitRich(c, s.title, st, w - 100, 2, 34)
    const y0 = s.note ? 124 : 86
    const used = drawLines(c, fit.lines, w / 2, y0, { ...st, size: fit.size }, 1.25, 'center', { fx: 'underline', p: ramp(s.t, timeOf(s, 'hlAt', 0.4), 0.4), band: th.accent })
    const items = s.items.slice(0, 5)
    items.forEach((it, i) => {
      const p = ramp(s.t, itemAt(s, i, 0.6, 0.45), 0.36)
      if (p <= 0) return
      const ry = y0 + used + i * 100
      c.save()
      c.globalAlpha *= p
      c.translate(0, (1 - p) * 18)
      fillRR(c, { x: 60, y: ry, w: w - 120, h: 80 }, 8, th.dark ? 'rgba(255,255,255,0.08)' : '#FFFFFF')
      c.beginPath()
      c.roundRect(60, ry, 80, 80, [8, 0, 0, 8])
      c.fillStyle = th.accent
      c.fill()
      setFace(c, th.numFont, 42 * th.numScale, 700)
      c.fillStyle = STUDIO_INK
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(String(i + 1), 100, ry + 42)
      setFace(c, 'sans', 34, 700)
      c.fillStyle = ink
      c.textAlign = 'left'
      c.fillText(it.text, 164, ry + 41, w - 120 - 124)
      c.restore()
    })
    // 票根的撕线：虚线 + 两端半圆缺口
    const py = h - (s.source ? 210 : 170)
    c.save()
    c.strokeStyle = edge
    c.lineWidth = 2
    c.setLineDash([10, 10])
    c.beginPath()
    c.moveTo(30, py)
    c.lineTo(w - 30, py)
    c.stroke()
    c.restore()
    for (const x of [0, w]) {
      c.beginPath()
      c.arc(x, py, 18, 0, Math.PI * 2)
      c.fillStyle = th.base
      c.fill()
    }
    const saveAt = timeOf(s, 'saveAt', Math.max(1, s.dur - 2.2))
    const bp = ramp(s.t, Math.min(saveAt - 0.4, itemAt(s, items.length, 0.6, 0.45)), 0.36)
    if (bp > 0) {
      c.save()
      c.globalAlpha *= bp
      const text = s.kind || '存下来，用到时翻出来看'
      setFace(c, 'sans', 32, 800)
      const tw = Math.min(w - 200, c.measureText(text).width)
      const x0 = w / 2 - (44 + 22 + tw) / 2
      const fp = ramp(s.t, saveAt, 0.4)
      c.save()
      c.translate(x0 + 22, py + 62)
      const k = 1 + 0.25 * Math.sin(Math.PI * fp)
      c.scale(k, k)
      bookmark(c, th.accent, fp)
      c.restore()
      c.fillStyle = ink
      c.textAlign = 'left'
      c.textBaseline = 'middle'
      c.fillText(text, x0 + 66, py + 60, w - 200)
      if (th.column) {
        setFace(c, 'sans', 22, 500)
        c.fillStyle = th.baseMuted
        c.textAlign = 'center'
        c.fillText(th.column, w / 2, py + 112, w - 100)
      }
      if (s.source) {
        setFace(c, 'sans', 22, 500)
        const sw = Math.min(w - 120, c.measureText(s.source).width)
        c.fillStyle = th.warn
        c.fillRect(w / 2 - sw / 2 - 22, h - 40, 12, 12)
        c.fillStyle = th.baseMuted
        c.textAlign = 'left'
        c.fillText(s.source, w / 2 - sw / 2, h - 33, w - 120)
      }
      c.restore()
    }
  }
}

export const STUDIO_HERO: Record<string, StudioCard> = { hook, question, 'hook-num': hookNum, flip, term, nameplate, quote, warn, chapter, flow, end }
export const easeIn = eOut
