/**
 * 生日：祝福、生日 vlog、派对和寿宴贴纸。
 * 调性：奶油蛋糕 / 彩纸派对 / 金红寿宴；动态都有入场和轻循环。
 */

import type { StickerAssetDef } from '../stickers'
import * as K from './kit'

export const BIRTHDAY_STICKERS: StickerAssetDef[] = []
const add = (spec: Omit<K.PackSpec, 'cat'>): void => {
  BIRTHDAY_STICKERS.push(K.pack({ ...spec, cat: 'birthday' }))
}

const PINK = '#FF6F9F'
const ROSE = '#FF4D6D'
const PEACH = '#FFB36B'
const YELLOW = '#FFD34E'
const MINT = '#74D8B4'
const SKY = '#6FCBFF'
const LAV = '#B99CFF'
const CREAM = '#FFF4D8'
const RED = '#E9313F'
const INK = '#38262D'

function write(s: K.S, str: string, x: number, y: number, size: number, fill: K.Paint, maxW: number, sp = 0): void {
  K.text(s, str, x, y, { size, font: K.F.fun, weight: 900, fill, st: [['#FFFFFF', size * 0.23], [INK, size * 0.08]], sh: ['rgba(0,0,0,0.28)', 6, 3], maxW, sp })
}

function pill(s: K.S, x: number, y: number, w: number, h: number, col: string, label: string, size = 20): void {
  const c = s.c
  const p = (): void => K.rrc(c, x, y, w, h, h / 2)
  K.cut(s, p, { w: 3.8, blur: 7, oy: 3 })
  p()
  K.fill(c, K.lg(c, 0, y - h / 2, 0, y + h / 2, K.shade(col, 0.25), col, K.shade(col, -0.18)))
  K.gloss(s, p, y - h / 2, y - h * 0.08, 0.35)
  K.text(s, label, x, y + 0.5, { size, font: K.F.hei, weight: 900, fill: '#FFFFFF', st: [[K.shade(col, -0.45), size * 0.18]], maxW: w - 18 })
}

function flame(s: K.S, x: number, y: number, k = 1, off = 0, lit = true): void {
  if (!lit) return
  const c = s.c
  const wig = s.still ? 0 : Math.sin(s.t * 9 + off) * 1.8
  c.save()
  c.translate(x + wig, y)
  c.scale(k, k)
  const p = (): void => {
    c.beginPath()
    c.moveTo(0, 12)
    c.bezierCurveTo(-9, 7, -10, -4, -3, -12)
    c.bezierCurveTo(-2, -20, 7, -22, 5, -35)
    c.bezierCurveTo(18, -22, 18, -3, 0, 12)
    c.closePath()
  }
  K.glow(s, 'rgba(255,185,32,0.55)', 8)
  p()
  K.fill(c, K.rg(c, -2, -8, 1, 26, '#FFFFFF', '#FFE979', '#FF8A21'))
  K.noShadow(c)
  c.restore()
}

function candle(s: K.S, x: number, y: number, h: number, col: string, lit = true, label = ''): void {
  const c = s.c
  const wig = s.still ? 0 : s.osc(1.6, x * 0.01) * 1.2
  c.save()
  c.translate(x + wig, y)
  K.rr(c, -6, -h, 12, h, 3)
  K.fill(c, K.lg(c, 0, -h, 0, 0, K.shade(col, 0.25), col, K.shade(col, -0.16)))
  c.save()
  K.rr(c, -6, -h, 12, h, 3)
  c.clip()
  c.strokeStyle = 'rgba(255,255,255,0.45)'
  c.lineWidth = 2.2
  for (let yy = -h + 6; yy < -2; yy += 13) {
    c.beginPath()
    c.moveTo(-8, yy + 6)
    c.lineTo(8, yy - 6)
    c.stroke()
  }
  c.restore()
  K.rr(c, -6, -h, 12, h, 3)
  K.stroke(c, 'rgba(0,0,0,0.2)', 1.2)
  if (label) K.text(s, label, 0, -h / 2 + 1, { size: h * 0.42, font: K.F.black, weight: 900, fill: '#FFFFFF', st: [[K.shade(col, -0.45), 3]], maxW: 18 })
  c.restore()
  flame(s, x + wig, y - h - 3, 0.42, x, lit)
}

function cake(s: K.S, x: number, y: number, col: string, candles = true): void {
  const c = s.c
  c.save()
  c.translate(x, y)
  const plate = (): void => K.ell(c, 0, 54, 82, 14)
  K.drop(s, 0.3, 8, 3)
  plate()
  K.fill(c, '#FFFFFF')
  K.noShadow(c)
  const body = (): void => K.rr(c, -68, -22, 136, 70, 14)
  K.cut(s, body, { w: 4.5 })
  body()
  K.fill(c, K.lg(c, 0, -22, 0, 48, K.shade(col, 0.32), col, K.shade(col, -0.12)))
  K.rr(c, -66, -26, 132, 22, 11)
  K.fill(c, K.lg(c, 0, -26, 0, -4, '#FFFFFF', '#FFE6F0'))
  for (let i = 0; i < 6; i += 1) {
    K.ell(c, -52 + i * 21, -2, 9, 13)
    K.fill(c, '#FFE6F0')
  }
  c.fillStyle = '#FFFFFF'
  for (let i = 0; i < 18; i += 1) {
    const sx = -56 + K.rnd(i, 5) * 112
    const sy = 5 + K.rnd(i, 6) * 32
    c.save()
    c.translate(sx, sy)
    c.rotate(K.rnd(i, 7) * K.TAU)
    c.fillRect(-2, -0.8, 4, 1.6)
    c.restore()
  }
  if (candles) {
    candle(s, -30, -28, 30, YELLOW)
    candle(s, 0, -30, 34, SKY)
    candle(s, 30, -28, 30, PINK)
  }
  c.restore()
}

/** tie：绳子末端要汇到的点（气球串系在一起）；不给就自己垂下一段 */
function balloon(s: K.S, x: number, y: number, rx: number, ry: number, col: string, heart = false, tie?: K.Pt): void {
  const c = s.c
  const wob = s.still ? 0 : Math.sin(s.t * 1.8 + x) * 3
  c.save()
  c.translate(x + wob, y + (s.still ? 0 : Math.sin(s.t * 2.1 + y) * 2))
  const p = (): void => {
    if (heart) K.heart(c, 0, -2, rx)
    else K.ell(c, 0, -8, rx, ry)
  }
  K.cut(s, p, { w: 3.5, blur: 7, oy: 3 })
  p()
  K.fill(c, K.rg(c, -rx * 0.35, -ry * 0.55, 2, Math.max(rx, ry) * 1.15, K.shade(col, 0.5), col, K.shade(col, -0.18)))
  c.beginPath()
  c.ellipse(-rx * 0.28, -ry * 0.48, rx * 0.18, ry * 0.1, -0.55, 0, K.TAU)
  K.fill(c, 'rgba(255,255,255,0.6)')
  K.poly(c, [-5, ry - 4, 5, ry - 4, 0, ry + 8])
  K.fill(c, K.shade(col, -0.25))
  c.restore()
  c.save()
  c.beginPath()
  if (tie) {
    const top = y + (s.still ? 0 : Math.sin(s.t * 2.1 + y) * 2) + ry + 7
    c.moveTo(x + wob, top)
    c.bezierCurveTo(x + wob - 8, top + 22, tie[0] + (x - tie[0]) * 0.25, tie[1] - 28, tie[0], tie[1])
  } else {
    c.moveTo(x + wob, y + ry + 7)
    c.bezierCurveTo(x + wob - 8, y + ry + 34, x + wob + 10, y + ry + 50, x - 2, y + ry + 75)
  }
  K.stroke(c, 'rgba(255,255,255,0.85)', 1.5)
  c.restore()
}

function bow(s: K.S, x: number, y: number, col: string, sc = 1): void {
  const c = s.c
  c.save()
  c.translate(x, y)
  c.scale(sc, sc)
  for (const d of [-1, 1]) {
    c.beginPath()
    c.moveTo(0, 0)
    c.bezierCurveTo(d * 20, -20, d * 48, -18, d * 44, 3)
    c.bezierCurveTo(d * 38, 24, d * 16, 18, 0, 0)
    K.fill(c, K.lg(c, 0, -20, 0, 22, K.shade(col, 0.3), col, K.shade(col, -0.2)))
    K.stroke(c, K.shade(col, -0.35), 1.4)
  }
  K.rrc(c, 0, 1, 20, 24, 7)
  K.fill(c, K.lg(c, 0, -12, 0, 14, K.shade(col, 0.25), K.shade(col, -0.08)))
  c.restore()
}

function gift(s: K.S, x: number, y: number, w: number, h: number, col: string, open: number): void {
  const c = s.c
  c.save()
  c.translate(x, y)
  const base = (): void => K.rr(c, -w / 2, -h / 2 + 16, w, h - 12, 10)
  K.cut(s, base, { w: 4 })
  base()
  K.fill(c, K.lg(c, 0, -h / 2, 0, h / 2, K.shade(col, 0.2), col, K.shade(col, -0.18)))
  K.rr(c, -7, -h / 2 + 16, 14, h - 12, 1)
  K.fill(c, '#FFE9A8')
  K.rr(c, -w / 2, -6, w, 12, 2)
  K.fill(c, 'rgba(255,255,255,0.28)')
  // 打开时盒口露出深色内壁，整个盒盖连蝴蝶结一起掀到左上方
  const o = c01b(open)
  if (o > 0.02) {
    K.rr(c, -w / 2 + 6, -h / 2 + 12, w - 12, 10 * o + 2, 4)
    K.fill(c, K.shade(col, -0.55))
  }
  c.save()
  c.translate(-w * 0.2 * open, -h / 2 + 8 - 66 * open)
  c.rotate(-0.3 * open)
  const lid = (): void => K.rr(c, -w * 0.53, -11, w * 1.06, 22, 6)
  K.cut(s, lid, { w: 2.5, blur: 6, oy: 2 })
  lid()
  K.fill(c, K.lg(c, 0, -11, 0, 11, K.shade(col, 0.35), K.shade(col, -0.08)))
  K.rr(c, -7, -11, 14, 22, 1)
  K.fill(c, '#FFE9A8')
  bow(s, 0, -19, RED, 0.65 + 0.12 * open)
  c.restore()
  c.restore()
}

function thumb(s: K.S, x: number, y: number, k: number, col: string): void {
  const c = s.c
  c.save()
  c.translate(x, y)
  c.scale(k, k)
  const p = (): void => {
    c.beginPath()
    K.rrSub(c, -18, -2, 9, 22, 3)
    c.moveTo(-6, 20)
    c.lineTo(-6, -2)
    c.lineTo(1, -10)
    c.lineTo(5, -23)
    c.quadraticCurveTo(13, -27, 13, -17)
    c.lineTo(11, -8)
    c.lineTo(22, -8)
    c.quadraticCurveTo(28, -7, 26, -1)
    c.lineTo(21, 15)
    c.quadraticCurveTo(19, 21, 13, 21)
    c.closePath()
  }
  K.cut(s, p, { w: 3 })
  p()
  K.fill(c, K.lg(c, 0, -24, 0, 22, K.shade(col, 0.3), col, K.shade(col, -0.18)))
  c.restore()
}

function rabbit(s: K.S, x: number, y: number, col: string): void {
  const c = s.c
  c.save()
  c.translate(x, y)
  for (const d of [-1, 1]) {
    c.save()
    c.rotate(d * 0.22)
    K.ell(c, d * 18, -54, 12, 36, d * 0.22)
    K.fill(c, '#FFFFFF')
    K.ell(c, d * 18, -54, 6, 25, d * 0.22)
    K.fill(c, K.rgba(col, 0.45))
    c.restore()
  }
  const face = (): void => K.blob(c, 0, -8, 46, 4, 10, 0.07)
  K.cut(s, face, { w: 4 })
  face()
  K.fill(c, '#FFFFFF')
  for (const d of [-1, 1]) {
    K.circ(c, d * 16, -16, 4)
    K.fill(c, INK)
    K.ell(c, d * 24, -2, 7, 4)
    K.fill(c, 'rgba(255,120,150,0.45)')
  }
  K.circ(c, 0, -5, 3.2)
  K.fill(c, col)
  c.beginPath()
  c.arc(0, 0, 8, 0.15 * K.PI, 0.85 * K.PI)
  K.stroke(c, INK, 2.2)
  c.restore()
}

function peachShape(c: CanvasRenderingContext2D): void {
  c.beginPath()
  c.moveTo(0, 60)
  c.bezierCurveTo(-54, 42, -56, -18, -20, -42)
  c.bezierCurveTo(-9, -50, -4, -56, 0, -66)
  c.bezierCurveTo(4, -56, 9, -50, 20, -42)
  c.bezierCurveTo(56, -18, 54, 42, 0, 60)
  c.closePath()
}

// ── 动态 ───────────────────────────────────────────────────────────────

add({
  id: 'pk-birthday-cake-candles',
  name: '生日蛋糕',
  box: [190, 190],
  at: [0.5, 0.32],
  kw: '生日蛋糕 蜡烛 火苗 birthday cake 祝福 许愿',
  note: '三层奶油蛋糕弹入，蜡烛火苗轻轻摇，糖珠闪烁，适合生日祝福开场。',
  params: [K.pText('text', '祝福字', '生日快乐'), K.pColor('accent', '蛋糕色', PINK)],
  draw: (s) => {
    const c = s.c
    const e = K.ease.back(s.in(0.45), 1.8)
    c.save()
    K.scaleAt(c, 0, 36, Math.max(0.001, e))
    cake(s, 0, 2 + s.osc(2.6) * 2, s.col('accent', PINK), true)
    c.restore()
    const te = K.ease.back(K.seg(s.t, 0.42, 0.78), 2)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 0, 86, Math.max(0.001, te))
      write(s, s.str('text', '生日快乐'), 0, 86, 27, YELLOW, 160, 2)
      c.restore()
    }
    K.twinkle(s, -78, -70, 6, '#FFFFFF', 1.2, 0.1)
    K.twinkle(s, 78, -52, 5, YELLOW, 1.4, 0.5)
  }
})

add({
  id: 'pk-birthday-number-candle',
  name: '数字蜡烛',
  box: [170, 200],
  at: [0.5, 0.28],
  kw: '数字蜡烛 年龄 岁数 18岁 生日 age candle',
  note: '可改年龄的数字蜡烛从蛋糕奶油里蹦出，火苗常驻摆动，数字带条纹高光。',
  params: [K.pText('text', '年龄', '18'), K.pColor('accent', '蜡烛色', RED)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', RED)
    const e = K.ease.back(s.in(0.45), 2)
    c.save()
    K.scaleAt(c, 0, 34, Math.max(0.001, e))
    K.rrc(c, 0, 34, 126, 34, 17)
    K.drop(s, 0.3, 8, 3)
    K.fill(c, '#FFF3F6')
    K.noShadow(c)
    const num = s.str('text', '18').slice(0, 3)
    // 烛芯：从数字顶上伸到火苗根
    for (let i = 0; i < num.length; i += 1) {
      const x = (i - (num.length - 1) / 2) * 42
      c.beginPath()
      c.moveTo(x, -34)
      c.quadraticCurveTo(x + 2, -44, x, -52)
      K.stroke(c, '#FFFFFF', 6)
      K.stroke(c, '#5A3A2A', 2.6)
    }
    K.block(s, num, 0, -8, { size: 82, font: K.F.black, weight: 900, fill: K.lg(c, 0, -54, 0, 38, K.shade(col, 0.35), col, K.shade(col, -0.25)), st: [['#FFFFFF', 8]], sh: ['rgba(0,0,0,0.28)', 8, 4], maxW: 120 }, 4, K.shade(col, -0.55))
    for (let i = 0; i < num.length; i += 1) flame(s, (i - (num.length - 1) / 2) * 42, -54, 0.42, i)
    c.restore()
    K.twinkle(s, -72, -70, 6, '#FFFFFF', 1.3, 0.2)
    K.twinkle(s, 72, 48, 5, YELLOW, 1.4, 0.5)
  }
})

add({
  id: 'pk-birthday-balloon-bunch',
  name: '气球串',
  box: [210, 230],
  at: [0.72, 0.34],
  kw: '气球 气球串 派对 party balloons 装饰',
  note: '五个彩色气球从下方飘入，停住后各自轻轻上下晃，绳子汇到小蝴蝶结。',
  params: [K.pColor('accent', '主气球', PINK)],
  draw: (s) => {
    const c = s.c
    const e = K.ease.out3(s.in(0.55))
    c.save()
    c.translate(0, (1 - e) * 80)
    const knot: K.Pt = [0, 96]
    balloon(s, -54, -18, 23, 33, s.col('accent', PINK), false, knot)
    balloon(s, -18, -54, 24, 35, YELLOW, false, knot)
    balloon(s, 24, -30, 24, 36, MINT, false, knot)
    balloon(s, 58, -66, 22, 32, LAV, false, knot)
    balloon(s, 0, 0, 22, 32, SKY, false, knot)
    bow(s, 0, 96, RED, 0.55)
    c.restore()
  }
})

add({
  id: 'pk-birthday-heart-balloon',
  name: '爱心气球',
  box: [170, 210],
  at: [0.78, 0.32],
  kw: '心形气球 爱心 love 生日 表白 派对',
  note: '心形气球弹出后带着丝带轻轻漂浮，表面有高光，旁边小星星闪亮。',
  params: [K.pText('text', '小字', 'LOVE'), K.pColor('accent', '气球色', ROSE)],
  draw: (s) => {
    const c = s.c
    const e = K.ease.back(s.in(0.42), 1.8)
    c.save()
    K.scaleAt(c, 0, 34, Math.max(0.001, e))
    balloon(s, 0, -18, 48, 42, s.col('accent', ROSE), true)
    K.text(s, s.str('text', 'LOVE'), 0, -23, { size: 18, font: K.F.black, weight: 900, fill: '#FFFFFF', st: [[K.shade(s.col('accent', ROSE), -0.45), 3]], maxW: 70 })
    c.restore()
    K.twinkle(s, 62, -72, 7, '#FFFFFF', 1.2, 0.1)
    K.twinkle(s, -58, 18, 5, YELLOW, 1.5, 0.6)
  }
})

add({
  id: 'pk-birthday-gift-open',
  name: '礼物开箱',
  box: [200, 220],
  at: [0.5, 0.36],
  kw: '礼物 礼盒 打开 惊喜 gift present 生日礼物',
  note: '礼物盒先抖两下再打开，蝴蝶结弹起，星星和彩纸从盒子里冒出来。',
  params: [K.pText('text', '卡片字', '惊喜!'), K.pColor('accent', '礼盒色', LAV)],
  draw: (s) => {
    const c = s.c
    const open = s.still ? 1 : K.ease.back(K.seg(s.t, 0.6, 0.92), 1.7)
    const shake = s.still ? 0 : K.seg(s.t, 0.2, 0.58) * (1 - K.seg(s.t, 0.58, 0.8)) * Math.sin(s.t * 52) * 0.07
    c.save()
    K.scaleAt(c, 0, 42, K.ease.back(s.in(0.3), 1.8))
    c.rotate(shake)
    gift(s, 0, 30, 128, 96, s.col('accent', LAV), open)
    if (open > 0.2) {
      c.save()
      c.globalAlpha *= open
      K.scaleAt(c, 0, -22, open)
      pill(s, 0, -22, 82, 34, YELLOW, s.str('text', '惊喜!'), 18)
      c.restore()
    }
    c.restore()
    if (!s.still) K.sparks(s, { n: 14, y: -12, t0: 0.78, dur: 0.7, r0: 24, r1: 86, size: 3, colors: [YELLOW, ROSE, SKY, '#FFFFFF'], kind: 'star', seed: 12 })
    else K.confetti(s, { n: 14, x0: -76, x1: 76, y0: -80, y1: 20, colors: [YELLOW, ROSE, SKY, MINT], size: 4, seed: 7 })
  }
})

add({
  id: 'pk-birthday-party-hat',
  name: '派对帽',
  box: [170, 190],
  at: [0.78, 0.28],
  kw: '派对帽 生日帽 party hat 帽子 可爱',
  note: '派对帽弹入后左右摇，绒球和飘带跟着晃，帽身有圆点装饰。',
  params: [K.pColor('accent', '帽子色', PEACH)],
  draw: (s) => {
    const c = s.c
    const e = K.ease.back(s.in(0.42), 2)
    c.save()
    K.scaleAt(c, 0, 44, Math.max(0.001, e))
    c.rotate((s.still ? 0 : s.osc(2.1) * 0.08) - 0.08)
    const hat = (): void => K.roundPoly(c, [[0, -82], [-54, 56], [54, 56]], 12)
    K.cut(s, hat, { w: 4.5 })
    hat()
    K.fill(c, K.lg(c, 0, -82, 0, 56, K.shade(s.col('accent', PEACH), 0.35), s.col('accent', PEACH), K.shade(s.col('accent', PEACH), -0.18)))
    c.save()
    hat()
    c.clip()
    c.rotate(-0.55)
    for (let y = -90; y < 70; y += 18) {
      K.rr(c, -80, y, 160, 7, 3)
      K.fill(c, 'rgba(255,255,255,0.35)')
    }
    c.restore()
    for (let i = 0; i < 12; i += 1) {
      K.circ(c, -30 + K.rnd(i, 2) * 60, -46 + K.rnd(i, 3) * 82, 3.2)
      K.fill(c, [PINK, YELLOW, SKY][i % 3])
    }
    K.circ(c, 0, -88, 12 + (s.still ? 0 : Math.max(0, s.osc(1.4)) * 2))
    K.fill(c, '#FFFFFF')
    c.restore()
  }
})

add({
  id: 'pk-birthday-party-horn',
  name: '派对喇叭',
  box: [230, 130],
  at: [0.48, 0.45],
  kw: '派对喇叭 喇叭 吹出 彩带 party horn',
  note: '小喇叭从左边弹出，前端彩带卷一伸一缩，吹出几颗星和彩纸。',
  params: [K.pColor('accent', '喇叭色', SKY)],
  draw: (s) => {
    const c = s.c
    const e = K.ease.back(s.in(0.35), 1.8)
    const blow = s.still ? 1 : Math.max(0, Math.sin((s.t - 0.35) * K.TAU * 1.25))
    c.save()
    c.translate((1 - e) * -40, 0)
    c.rotate(-0.12 + blow * 0.04)
    const horn = (): void => K.poly(c, [-96, -20, -20, -38, -20, 38, -96, 20])
    K.cut(s, horn, { w: 4 })
    horn()
    K.fill(c, K.lg(c, -96, 0, -20, 0, K.shade(s.col('accent', SKY), 0.25), s.col('accent', SKY), K.shade(s.col('accent', SKY), -0.25)))
    K.ell(c, -18, 0, 12, 38)
    K.fill(c, K.shade(s.col('accent', SKY), -0.35))
    K.rr(c, -116, -13, 24, 26, 8)
    K.fill(c, K.lg(c, 0, -13, 0, 13, '#FFF7B8', YELLOW))
    c.restore()
    c.save()
    c.beginPath()
    c.moveTo(-8, 0)
    const L = 50 + blow * 58
    for (let i = 0; i <= 28; i += 1) {
      const u = i / 28
      c.lineTo(-8 + L * u, Math.sin(u * K.TAU * 2.1 + s.t * 7) * (8 + u * 12))
    }
    K.stroke(c, ROSE, 8)
    c.restore()
    if (!s.still) K.sparks(s, { n: 8, x: 88, y: 0, t0: 0.55, dur: 0.55, r0: 8, r1: 46, size: 2.8, colors: [YELLOW, '#FFFFFF', PINK], kind: 'star', seed: 4 })
  }
})

add({
  id: 'pk-birthday-streamer',
  name: '彩带卷',
  box: [220, 160],
  at: [0.5, 0.22],
  kw: '彩带 丝带 卷曲 streamer 派对 装饰',
  note: '三条卷曲彩带像弹簧一样展开，随后轻轻摆动，适合压在画面上方。',
  params: [K.pColor('accent', '主色', PINK)],
  draw: (s) => {
    const c = s.c
    const cols = [s.col('accent', PINK), YELLOW, SKY]
    for (let j = 0; j < 3; j += 1) {
      const u = s.still ? 1 : K.ease.out3(K.seg(s.t, j * 0.16, 0.68 + j * 0.16))
      if (u <= 0) continue
      const x0 = -82 + j * 72
      c.save()
      c.globalAlpha *= u
      c.beginPath()
      for (let i = 0; i <= 44; i += 1) {
        const q = (i / 44) * u
        const x = x0 + Math.sin(q * K.TAU * 2.2 + j) * 22
        const y = -54 + q * 112 + (s.still ? 0 : Math.sin(s.t * 2 + j) * 2)
        if (i === 0) c.moveTo(x, y)
        else c.lineTo(x, y)
      }
      K.drop(s, 0.22, 5, 2)
      K.stroke(c, '#FFFFFF', 9)
      K.noShadow(c)
      K.stroke(c, cols[j], 4.5)
      c.restore()
    }
  }
})

add({
  id: 'pk-birthday-cupcake',
  name: '纸杯蛋糕',
  box: [170, 180],
  at: [0.78, 0.36],
  kw: '纸杯蛋糕 cupcake 甜品 奶油 生日 小蛋糕',
  note: '纸杯蛋糕弹入，奶油顶上小樱桃左右晃，糖粒轻轻闪。',
  params: [K.pColor('accent', '杯托色', PEACH)],
  draw: (s) => {
    const c = s.c
    const e = K.ease.back(s.in(0.35), 1.9)
    c.save()
    K.scaleAt(c, 0, 46, Math.max(0.001, e))
    const cream = (): void => {
      c.beginPath()
      c.moveTo(-54, 4)
      c.bezierCurveTo(-48, -24, -20, -20, -18, -42)
      c.bezierCurveTo(-8, -72, 30, -55, 20, -26)
      c.bezierCurveTo(50, -32, 58, -2, 38, 8)
      c.closePath()
    }
    K.cut(s, cream, { w: 4 })
    cream()
    K.fill(c, K.lg(c, 0, -68, 0, 10, '#FFFFFF', '#FFE4EF'))
    K.poly(c, [-50, 10, 50, 10, 34, 72, -34, 72])
    K.cut(s, () => K.poly(c, [-50, 10, 50, 10, 34, 72, -34, 72]), { w: 0 })
    K.fill(c, K.lg(c, 0, 10, 0, 72, K.shade(s.col('accent', PEACH), 0.3), s.col('accent', PEACH), K.shade(s.col('accent', PEACH), -0.2)))
    c.save()
    c.clip()
    c.restore()
    for (let i = 0; i < 7; i += 1) {
      K.circ(c, -35 + K.rnd(i, 2) * 70, -28 + K.rnd(i, 3) * 34, 2.5)
      K.fill(c, [PINK, YELLOW, SKY][i % 3])
    }
    K.circ(c, 8 + (s.still ? 0 : s.osc(1.4) * 2), -64, 9)
    K.fill(c, RED)
    c.restore()
  }
})

add({
  id: 'pk-birthday-icecream',
  name: '冰淇淋',
  box: [160, 210],
  at: [0.77, 0.34],
  kw: '冰淇淋 ice cream 甜筒 生日派对 甜品',
  note: '双球甜筒掉落回弹，糖针闪动，甜筒轻轻摇。',
  params: [K.pColor('accent', '冰淇淋色', PINK)],
  draw: (s) => {
    const c = s.c
    const e = K.ease.bounce(s.in(0.58))
    c.save()
    c.translate(0, (1 - e) * -80)
    c.rotate(s.still ? -0.08 : -0.08 + s.osc(2.4) * 0.05)
    K.poly(c, [-42, 8, 42, 8, 0, 92])
    K.cut(s, () => K.poly(c, [-42, 8, 42, 8, 0, 92]), { w: 3.5 })
    K.fill(c, K.lg(c, 0, 8, 0, 92, '#F1B96A', '#C9823C'))
    c.save()
    c.clip()
    c.strokeStyle = 'rgba(120,70,30,0.28)'
    c.lineWidth = 2
    for (let x = -50; x < 50; x += 16) {
      c.beginPath()
      c.moveTo(x, 8)
      c.lineTo(x + 42, 92)
      c.stroke()
      c.beginPath()
      c.moveTo(x + 42, 8)
      c.lineTo(x, 92)
      c.stroke()
    }
    c.restore()
    for (const [x, y, r, col] of [[-18, -18, 36, YELLOW], [20, -36, 34, s.col('accent', PINK)]] as Array<[number, number, number, string]>) {
      const p = (): void => K.blob(c, x, y, r, Math.round(r), 9, 0.06)
      K.cut(s, p, { w: 3.5 })
      p()
      K.fill(c, K.rg(c, x - 10, y - 12, 2, r * 1.1, K.shade(col, 0.45), col, K.shade(col, -0.15)))
    }
    c.restore()
  }
})

add({
  id: 'pk-birthday-lollipop',
  name: '棒棒糖',
  box: [150, 200],
  at: [0.24, 0.36],
  kw: '棒棒糖 糖果 lollipop 儿童 可爱 生日',
  note: '旋涡棒棒糖弹入后糖面原地转圈，插在木棍上，下面丝带轻轻摆。',
  params: [K.pColor('accent', '糖果色', PINK)],
  draw: (s) => {
    const c = s.c
    const e = K.ease.back(s.in(0.4), 2)
    c.save()
    K.scaleAt(c, 0, 20, Math.max(0.001, e))
    // 木棍在糖后面
    K.rr(c, -4.5, -20, 9, 124, 4.5)
    K.drop(s, 0.25, 5, 2)
    K.fill(c, K.lg(c, -4.5, 0, 4.5, 0, '#F2D7B2', '#B9824B'))
    K.noShadow(c)
    const disc = (): void => K.circ(c, 0, -34, 48)
    K.cut(s, disc, { w: 4.5 })
    disc()
    K.fill(c, '#FFFFFF')
    c.save()
    c.translate(0, -34)
    c.rotate(s.still ? 0.2 : s.t * 1.1)
    c.beginPath()
    for (let i = 0; i <= 90; i += 1) {
      const u = i / 90
      const r = u * 43
      const a = u * K.TAU * 3.1
      const x = Math.cos(a) * r
      const y = Math.sin(a) * r
      if (i === 0) c.moveTo(x, y)
      else c.lineTo(x, y)
    }
    K.stroke(c, s.col('accent', PINK), 9)
    c.restore()
    K.gloss(s, disc, -82, -34, 0.45)
    bow(s, 0, 30 + (s.still ? 0 : s.osc(1.8) * 2), YELLOW, 0.42)
    c.restore()
  }
})

add({
  id: 'pk-birthday-crown',
  name: '生日皇冠',
  box: [190, 160],
  at: [0.5, 0.2],
  kw: '皇冠 寿星 公主 王冠 crown 生日主角',
  note: '金色皇冠弹出后微微发光，宝石轮流闪，下面寿星昵称可改。',
  params: [K.pText('text', '称呼', '寿星登场'), K.pColor('accent', '宝石色', ROSE)],
  draw: (s) => {
    const c = s.c
    const e = K.ease.back(s.in(0.45), 2.1)
    c.save()
    K.scaleAt(c, 0, -6, Math.max(0.001, e))
    const p = (): void => {
      c.beginPath()
      c.moveTo(-70, 38)
      c.lineTo(-58, -38)
      c.lineTo(-22, 6)
      c.lineTo(0, -56)
      c.lineTo(22, 6)
      c.lineTo(58, -38)
      c.lineTo(70, 38)
      c.closePath()
    }
    K.cut(s, p, { w: 4.5 })
    p()
    K.fill(c, K.gold(c, -56, 38))
    K.gloss(s, p, -56, -4, 0.38)
    for (const [x, y, r] of [[-46, -30, 6], [0, -54, 7], [46, -30, 6]] as Array<[number, number, number]>) {
      K.circ(c, x, y, r + Math.max(0, s.osc(1.2, x)) * (s.still ? 0 : 1.5))
      K.fill(c, s.col('accent', ROSE))
      K.circ(c, x - 2, y - 2, r * 0.3)
      K.fill(c, '#FFFFFF')
    }
    c.restore()
    const te = K.ease.back(K.seg(s.t, 0.42, 0.72), 2)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 0, 66, te)
      write(s, s.str('text', '寿星登场'), 0, 66, 23, YELLOW, 160, 1)
      c.restore()
    }
  }
})

add({
  id: 'pk-birthday-longevity-peach',
  name: '寿桃',
  box: [170, 190],
  at: [0.5, 0.34],
  kw: '寿桃 长辈 寿宴 祝寿 桃子 福寿 老人 birthday',
  note: '寿桃从祥云里弹出，顶部小叶子晃动，适合长辈寿宴视频。',
  params: [K.pText('text', '字', '寿'), K.pColor('accent', '桃色', '#FF9AAA')],
  draw: (s) => {
    const c = s.c
    const e = K.ease.back(s.in(0.42), 1.8)
    c.save()
    K.scaleAt(c, 0, 16, Math.max(0.001, e))
    K.cut(s, () => peachShape(c), { w: 4.5 })
    peachShape(c)
    K.fill(c, K.rg(c, -18, -18, 4, 76, '#FFFFFF', s.col('accent', '#FF9AAA'), '#F35B7A'))
    c.beginPath()
    c.moveTo(0, -58)
    c.bezierCurveTo(8, -36, 3, -6, 0, 12)
    K.stroke(c, 'rgba(190,40,70,0.35)', 2)
    c.save()
    c.translate(22, -60)
    c.rotate(0.45 + (s.still ? 0 : s.osc(1.8) * 0.08))
    K.ell(c, 0, 0, 21, 9)
    K.fill(c, K.lg(c, -20, 0, 20, 0, '#B8E06D', '#4EAF55'))
    c.restore()
    K.text(s, s.str('text', '寿'), 0, 8, { size: 52, font: K.F.brush, weight: 800, fill: K.gold(c, -20, 35), st: [['#8A1D22', 6]], maxW: 78 })
    c.restore()
    K.cloud(c, 0, 72, 130, 40)
    K.fill(c, K.rgba('#FFFFFF', 0.82))
  }
})

add({
  id: 'pk-birthday-long-noodle',
  name: '长寿面',
  box: [210, 210],
  at: [0.5, 0.42],
  kw: '长寿面 寿宴 面条 长辈 祝寿 longevity noodles',
  note: '一碗长寿面冒热气，一双筷子夹起几根面条上下拉动，寿宴氛围温暖。',
  params: [K.pText('text', '小牌', '福寿绵长'), K.pColor('accent', '碗色', RED), K.pColor('stick', '筷子色', '#9A5322')],
  draw: (s) => {
    const c = s.c
    const e = K.ease.out3(s.in(0.4))
    c.save()
    c.globalAlpha *= e
    for (let i = 0; i < 3; i += 1) {
      const ph = s.still ? 0.2 + i * 0.18 : (s.t * 0.45 + i * 0.23) % 1
      c.save()
      c.globalAlpha *= (1 - ph) * 0.55
      c.beginPath()
      c.moveTo(-58 + i * 20, -16 - ph * 30)
      c.bezierCurveTo(-68 + i * 20, -34 - ph * 34, -44 + i * 20, -48 - ph * 38, -54 + i * 20, -66 - ph * 44)
      K.stroke(c, '#FFFFFF', 3)
      c.restore()
    }
    const bowl = (): void => {
      c.beginPath()
      c.moveTo(-78, -6)
      c.quadraticCurveTo(-68, 66, 0, 70)
      c.quadraticCurveTo(68, 66, 78, -6)
      c.closePath()
    }
    K.cut(s, bowl, { w: 4 })
    bowl()
    K.fill(c, K.lg(c, 0, -8, 0, 70, K.shade(s.col('accent', RED), 0.2), s.col('accent', RED), K.shade(s.col('accent', RED), -0.3)))
    K.ell(c, 0, -8, 78, 18)
    K.fill(c, '#FFF5D6')
    K.stroke(c, '#FFFFFF', 3)
    for (let i = 0; i < 7; i += 1) {
      c.beginPath()
      c.arc(-50 + i * 16, -8, 18, 0.1 * K.PI, 0.9 * K.PI)
      K.stroke(c, '#E8C55E', 3)
    }
    for (const [x, y] of [[-40, -10], [-26, -2], [40, -8], [52, -14]] as Array<[number, number]>) {
      K.circ(c, x, y, 3.2)
      K.stroke(c, '#5DB04F', 2.2)
    }
    const lift = s.still ? 0.55 : 0.5 + 0.5 * Math.sin(s.t * 2.2)
    const ty = -36 - lift * 22
    // 面条从筷子尖垂进汤里
    for (let i = 0; i < 5; i += 1) {
      const x = -6 + i * 7
      c.beginPath()
      c.moveTo(x, ty - 2 + i)
      c.bezierCurveTo(x - 9, ty + 14, x + 9, ty * 0.4, x - 3 + (i - 2) * 3, -6)
      K.stroke(c, '#FFFFFF', 5.4)
      K.stroke(c, '#EDC95C', 3.4)
    }
    const stick = s.col('stick', '#9A5322')
    for (const [x0, y0, x1, y1] of [[-16, ty - 8, 92, ty - 46], [-10, ty + 6, 98, ty - 30]] as Array<[number, number, number, number]>) {
      c.beginPath()
      c.moveTo(x0, y0)
      c.lineTo(x1, y1)
      K.stroke(c, '#FFFFFF', 10)
      K.stroke(c, stick, 6.4)
    }
    c.restore()
    pill(s, 0, 86, 112, 30, YELLOW, s.str('text', '福寿绵长'), 15)
  }
})

add({
  id: 'pk-birthday-disco-ball',
  name: '彩灯球',
  box: [180, 210],
  at: [0.5, 0.24],
  kw: '彩灯球 迪斯科 disco ball 派对 灯光',
  note: '旋转彩灯球挂在上方，彩色光斑缓慢扫动，适合成人派对视频。',
  params: [K.pColor('accent', '灯光色', LAV)],
  draw: (s) => {
    const c = s.c
    const e = K.ease.out3(s.in(0.4))
    c.save()
    c.globalAlpha *= e
    c.beginPath()
    c.moveTo(0, -104)
    c.lineTo(0, -50)
    K.stroke(c, 'rgba(255,255,255,0.85)', 1.5)
    const ball = (): void => K.circ(c, 0, -22, 50)
    K.cut(s, ball, { w: 4 })
    ball()
    K.fill(c, K.rg(c, -18, -40, 4, 54, '#FFFFFF', '#BFC8D8', '#657083'))
    c.save()
    ball()
    c.clip()
    c.rotate(s.still ? 0.2 : s.t * 0.8)
    for (let y = -76; y <= 30; y += 15) {
      for (let x = -60; x <= 60; x += 16) {
        K.rr(c, x, y, 12, 9, 2)
        K.fill(c, K.rgba([s.col('accent', LAV), SKY, YELLOW, PINK][Math.abs(Math.round((x + y) / 16)) % 4], 0.55))
      }
    }
    c.restore()
    c.restore()
    for (let i = 0; i < 6; i += 1) {
      const a = (s.still ? 0.2 : s.t * 0.45) + (i / 6) * K.TAU
      c.save()
      c.globalAlpha *= 0.25
      K.poly(c, [0, -22, Math.cos(a) * 110, -22 + Math.sin(a) * 80, Math.cos(a + 0.13) * 110, -22 + Math.sin(a + 0.13) * 80])
      K.fill(c, [PINK, SKY, YELLOW][i % 3])
      c.restore()
    }
  }
})

add({
  id: 'pk-birthday-teddy-gift',
  name: '小熊礼物',
  box: [190, 200],
  at: [0.76, 0.4],
  kw: '小熊 礼物 儿童 可爱 teddy bear gift 生日',
  note: '小熊抱着礼物弹入，耳朵和礼盒一起轻轻晃，儿童生日可爱风。',
  params: [K.pText('text', '礼盒字', 'FOR U'), K.pColor('accent', '礼盒色', MINT)],
  draw: (s) => {
    const c = s.c
    const e = K.ease.back(s.in(0.45), 1.8)
    c.save()
    K.scaleAt(c, 0, 30, Math.max(0.001, e))
    c.translate(0, s.still ? 0 : s.osc(2) * 2)
    for (const d of [-1, 1]) {
      K.circ(c, d * 34, -48, 17)
      K.fill(c, '#C9864A')
      K.circ(c, d * 34, -48, 9)
      K.fill(c, '#F1C08A')
    }
    const head = (): void => K.circ(c, 0, -28, 44)
    K.cut(s, head, { w: 4 })
    head()
    K.fill(c, K.rg(c, -12, -42, 4, 48, '#E5B17A', '#B97538'))
    K.ell(c, 0, -12, 22, 15)
    K.fill(c, '#F6D0A0')
    for (const d of [-1, 1]) {
      K.circ(c, d * 15, -32, 3.8)
      K.fill(c, INK)
    }
    K.circ(c, 0, -18, 4)
    K.fill(c, INK)
    c.beginPath()
    c.arc(0, -12, 8, 0.15 * K.PI, 0.85 * K.PI)
    K.stroke(c, INK, 2)
    gift(s, 0, 48, 86, 62, s.col('accent', MINT), 0)
    K.text(s, s.str('text', 'FOR U'), 0, 52, { size: 12, font: K.F.black, weight: 900, fill: '#FFFFFF', maxW: 56 })
    c.restore()
  }
})

add({
  id: 'pk-birthday-bunny',
  name: '小兔祝福',
  box: [180, 200],
  at: [0.24, 0.4],
  kw: '兔子 小兔 儿童 可爱 祝福 bunny birthday',
  note: '小兔从下方探头，举起祝福牌，耳朵软软摆动。',
  params: [K.pText('text', '牌子字', '生日快乐'), K.pColor('accent', '牌子色', PINK)],
  draw: (s) => {
    const c = s.c
    const e = K.ease.back(s.in(0.48), 1.9)
    c.save()
    c.translate(0, (1 - e) * 70)
    rabbit(s, 0, 12 + (s.still ? 0 : s.osc(2.1) * 2), s.col('accent', PINK))
    pill(s, 0, 70, 118, 34, s.col('accent', PINK), s.str('text', '生日快乐'), 16)
    c.restore()
  }
})

add({
  id: 'pk-birthday-selfie-frame',
  name: '自拍框',
  box: [240, 260],
  at: [0.5, 0.5],
  scale: 0.75,
  kw: '自拍框 相机 边框 生日 vlog 打卡 selfie frame',
  note: '生日自拍框弹入，中间透空露出画面，四角灯泡闪动，底部标签可改。',
  params: [
    K.pText('text', '底部字', 'Birthday Vlog'),
    K.pColor('accent', '边框色', PINK),
    K.pSelect('inside', '框里面', 'none', [['none', '透空（露出画面）'], ['white', '铺白底']])
  ],
  draw: (s) => {
    const c = s.c
    const e = K.ease.back(s.in(0.42), 1.8)
    c.save()
    K.scaleAt(c, 0, 0, Math.max(0.001, e))
    const outer = (): void => K.rrc(c, 0, 0, 218, 234, 22)
    if (s.str('inside', 'none') === 'white') {
      outer()
      K.fill(c, '#FFFFFF')
    }
    outer()
    K.drop(s, 0.32, 10, 4)
    K.stroke(c, '#FFFFFF', 19)
    K.noShadow(c)
    outer()
    K.stroke(c, K.lg(c, -109, -117, 109, 117, K.shade(s.col('accent', PINK), 0.25), s.col('accent', PINK), SKY), 10)
    K.rrc(c, 0, 0, 196, 212, 14)
    K.stroke(c, K.rgba('#FFFFFF', 0.9), 2)
    pill(s, 0, 108, 156, 34, s.col('accent', PINK), s.str('text', 'Birthday Vlog'), 15)
    for (const [x, y, off] of [[-102, -110, 0], [102, -110, 0.2], [-102, 110, 0.4], [102, 110, 0.6]] as Array<[number, number, number]>) {
      const bright = s.still ? 1 : 0.55 + 0.45 * Math.max(0, Math.sin((s.t * 1.3 + off) * K.TAU))
      K.circ(c, x, y, 11)
      K.fill(c, '#FFFFFF')
      K.circ(c, x, y, 8)
      K.fill(c, K.mix('#FFF3C4', YELLOW, bright))
    }
    c.restore()
  }
})

// ── 升级版（吹蜡烛 / 礼花筒 / 魔棒 / 流星 / 烟花 / 彩纸雨）──────────────────────

/** 会被吹歪的火苗（lean −1…1，size 0…1 熄灭） */
function leanFlame(s: K.S, x: number, y: number, lean: number, size: number): void {
  if (size <= 0.02) return
  const c = s.c
  c.save()
  c.translate(x, y)
  c.scale(size, size)
  const tip = lean * 14
  const p = (): void => {
    c.beginPath()
    c.moveTo(0, 4)
    c.bezierCurveTo(-7, 2, -7 + tip * 0.3, -8, tip * 0.6, -14)
    c.quadraticCurveTo(tip, -20, tip * 1.1, -22)
    c.bezierCurveTo(7 + tip * 0.6, -12, 7, 0, 0, 4)
    c.closePath()
  }
  K.glow(s, 'rgba(255,185,32,0.7)', 10)
  p()
  K.fill(c, K.rg(c, tip * 0.2, -4, 1, 20, '#FFFFFF', '#FFE979', '#FF8A21'))
  K.noShadow(c)
  K.ell(c, 0, -1, 2.2, 4)
  K.fill(c, K.rgba('#5AA0FF', 0.7))
  c.restore()
}

/** 一缕卷曲的烟 */
function smoke(s: K.S, x: number, y: number, t0: number): void {
  const u = s.still ? 0.5 : K.seg(s.t, t0, t0 + 1.8)
  if (u <= 0 || u >= 1) return
  const c = s.c
  const pts: K.Pt[] = []
  for (let i = 0; i <= 14; i += 1) {
    const v = i / 14
    pts.push([x + Math.sin(v * 7 + u * 4) * 6 * v + v * 10, y - v * 60 * Math.min(1, u * 2)])
  }
  c.save()
  c.globalAlpha *= (1 - u) * 0.85
  K.smoothOpen(c, pts)
  K.stroke(c, 'rgba(230,230,240,0.9)', 3.4)
  c.restore()
}

add({
  id: 'pk-birthday-candle-smoke',
  name: '吹蜡烛',
  box: [220, 220],
  at: [0.5, 0.62],
  kw: '吹蜡烛 许愿 生日蛋糕 蜡烛 呼 吹灭 生日快乐 仪式感',
  note: '一阵风「呼～」从左边吹来，三根蜡烛的火苗依次被吹歪、晃两下熄灭，冒出卷曲的白烟，蛋糕上方弹出「许个愿吧」',
  params: [K.pText('text', '文字', '许个愿吧'), K.pText('text2', '风声', '呼～'), K.pColor('accent', '奶油色', PINK)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', PINK)
    const blow = 0.6
    c.save()
    c.translate(0, 20)
    cake(s, 0, 10, col, false)
    const xs = [-30, 0, 30]
    const hs = [30, 34, 30]
    const cols = [YELLOW, SKY, LAV]
    xs.forEach((x, i) => {
      candle(s, x, -18 - (i === 1 ? 2 : 0), hs[i], cols[i], false)
      const tb = blow + i * 0.18
      const lean = s.still ? 0 : -Math.sin(K.seg(t, tb - 0.2, tb + 0.3) * K.PI * 1.5) * 1.2
      const size = s.still ? 0 : 1 - K.seg(t, tb + 0.1, tb + 0.35)
      leanFlame(s, x, -18 - hs[i] - (i === 1 ? 2 : 0) - 3, -lean, size * 0.85)
      smoke(s, x, -18 - hs[i] - 6, tb + 0.3)
    })
    c.restore()
    // 风
    const wu = s.still ? -1 : K.seg(t, blow - 0.35, blow + 0.7)
    if (wu > 0 && wu < 1) {
      c.save()
      c.globalAlpha *= Math.sin(wu * K.PI)
      for (let i = 0; i < 3; i += 1) {
        const x = K.lerp(-120, 40, wu) - i * 12
        const y = -30 + i * 14
        c.beginPath()
        c.moveTo(x - 40, y)
        c.bezierCurveTo(x - 20, y - 4, x, y + 4, x + 8, y - 4)
        c.arc(x + 2, y - 8, 6, 0.5, K.PI * 1.7, true)
        K.stroke(c, '#FFFFFF', 3)
      }
      c.restore()
      c.save()
      c.translate(-70, -70)
      c.rotate(-0.15)
      c.globalAlpha *= Math.sin(wu * K.PI)
      write(s, s.str('text2', '呼～'), 0, 0, 26, SKY, 80)
      c.restore()
    }
    const te = s.still ? 1 : K.ease.back(K.seg(t, 1.45, 1.8), 2.2)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 0, -86, Math.max(0.001, te))
      c.translate(0, -86 + (s.still ? 0 : Math.sin(t * 2.4) * 2))
      write(s, s.str('text', '许个愿吧'), 0, 0, 28, K.lg(c, 0, -14, 0, 14, '#FFFFFF', YELLOW), 180, 2)
      c.restore()
      K.twinkle(s, 86, -96, 6, '#FFFFFF', 1.3, 0)
      K.twinkle(s, -88, -80, 5, YELLOW, 1.5, 0.5)
    }
  }
})

add({
  id: 'pk-birthday-popper',
  name: '礼花筒',
  box: [240, 220],
  at: [0.3, 0.6],
  kw: '礼花筒 礼炮 拉炮 砰 庆祝 派对 惊喜 撒花 生日快乐',
  note: '条纹礼花筒先蓄力往后缩，「嘭！」一下朝右上喷出：卷曲彩带甩出去、星星彩片呈扇形炸开再慢慢飘落，筒口冒一团白烟',
  params: [K.pText('text', '音效字', '嘭！'), K.pColor('accent', '筒身色', ROSE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', ROSE)
    const hit = 0.55
    const fired = s.still || t >= hit
    const pre = s.still ? 0 : K.seg(t, 0.15, hit)
    const recoil = s.still ? 0 : fired ? Math.sin(K.seg(t, hit, hit + 0.3) * K.PI) * 10 : pre * 6
    const ang = -0.75
    const ox = -60
    const oy = 60
    const mx = ox + Math.cos(ang) * 70
    const my = oy + Math.sin(ang) * 70
    const cols = [YELLOW, PINK, SKY, MINT, LAV, '#FFFFFF']
    if (fired) {
      const u = s.still ? 0.55 : K.seg(t, hit, hit + 2.2)
      if (u < 1) {
        for (let i = 0; i < 30; i += 1) {
          const a = ang + (K.rnd(i, 3) - 0.5) * 1.3
          const sp = 90 + K.rnd(i, 4) * 90
          const fly = K.ease.out3(c01b(u * 2.2))
          const x = mx + Math.cos(a) * sp * fly + Math.sin(u * 8 + i) * 6 * u
          const y = my + Math.sin(a) * sp * fly + u * u * 110
          c.save()
          c.globalAlpha *= 1 - K.seg(u, 0.75, 1)
          c.translate(x, y)
          c.rotate(u * 10 + i)
          c.scale(1, 0.4 + 0.6 * Math.abs(Math.cos(u * 12 + i)))
          c.fillStyle = cols[i % cols.length]
          if (i % 4 === 0) {
            K.star(c, 0, 0, 6, 2.6)
            c.fill()
          } else c.fillRect(-4, -2.2, 8, 4.4)
          c.restore()
        }
        for (let k = 0; k < 4; k += 1) {
          const a = ang + (k - 1.5) * 0.3
          const len = K.ease.out3(c01b(u * 2.5))
          const pts: K.Pt[] = []
          for (let j = 0; j <= 20; j += 1) {
            const v = (j / 20) * len
            pts.push([mx + Math.cos(a) * v * 130 + Math.sin(v * 16 + k) * 7, my + Math.sin(a) * v * 130 + Math.cos(v * 16 + k) * 7 + v * v * 40 * u])
          }
          c.save()
          c.globalAlpha *= 1 - K.seg(u, 0.6, 1)
          K.smoothOpen(c, pts)
          K.stroke(c, cols[(k + 1) % cols.length], 3.2)
          c.restore()
        }
      }
      const pu = s.still ? 0.4 : K.seg(t, hit, hit + 0.7)
      if (pu < 1) {
        c.save()
        c.globalAlpha *= (1 - pu) * 0.9
        for (let i = 0; i < 4; i += 1) {
          K.circ(c, mx + Math.cos(ang) * pu * 20 + (i - 1.5) * 9, my + Math.sin(ang) * pu * 20 - i * 3, 8 + pu * 10)
          K.fill(c, 'rgba(255,255,255,0.75)')
        }
        c.restore()
      }
      const be = s.still ? 1 : K.ease.back(K.seg(t, hit, hit + 0.25), 3)
      const ba = s.still ? 1 : 1 - K.seg(t, hit + 1.2, hit + 1.6)
      if (be > 0 && ba > 0) {
        c.save()
        c.globalAlpha *= ba
        K.scaleAt(c, 50, -50, Math.max(0.001, be))
        c.translate(50, -50)
        c.rotate(0.15)
        write(s, s.str('text', '嘭！'), 0, 0, 40, K.lg(c, 0, -20, 0, 20, '#FFFFFF', YELLOW), 110)
        c.restore()
      }
    }
    c.save()
    c.translate(ox, oy)
    c.rotate(ang + K.PI / 2)
    c.translate(0, recoil)
    const cone = (): void => K.poly(c, [-10, 10, 10, 10, 24, -70, -24, -70])
    K.cut(s, cone, { w: 4 })
    cone()
    K.fill(c, K.lg(c, -24, 0, 24, 0, K.shade(col, -0.3), K.shade(col, 0.3), col, K.shade(col, -0.3)))
    K.stripes(s, cone, K.rgba('#FFFFFF', 0), K.rgba(YELLOW, 0.9), 14, -0.9)
    K.ell(c, 0, -70, 24, 6)
    K.fill(c, K.lg(c, -24, 0, 24, 0, '#C99A2E', '#FFF3B0', '#B8862B'))
    K.ell(c, 0, -70, 18, 4)
    K.fill(c, '#4A1E2A')
    K.rr(c, -6, 10, 12, 18, 4)
    K.fill(c, '#FFFFFF')
    K.stroke(c, INK, 1.6)
    if (!fired) {
      c.beginPath()
      c.moveTo(0, 28)
      c.quadraticCurveTo(10, 40, 4, 52 - pre * 10)
      K.stroke(c, YELLOW, 2.4)
    }
    c.restore()
  }
})

function c01b(v: number): number {
  return Math.max(0, Math.min(1, v))
}

/** 五角星魔棒（原点在星心） */
function wand(s: K.S, col: string): void {
  const c = s.c
  c.save()
  c.rotate(0.5)
  K.rr(c, -3.5, 14, 7, 84, 3.5)
  K.fill(c, K.lg(c, -3.5, 0, 3.5, 0, '#7A4AD8', '#C9B2FF', '#5B34B0'))
  for (let i = 0; i < 6; i += 1) {
    c.beginPath()
    c.moveTo(-3.5, 22 + i * 12)
    c.lineTo(3.5, 16 + i * 12)
    K.stroke(c, K.rgba('#FFFFFF', 0.7), 1.6)
  }
  c.restore()
  const st = (): void => K.softStar(c, 0, 0, 26, 12, 5)
  K.cut(s, st, { w: 4 })
  c.save()
  K.glow(s, K.rgba(col, 0.9), 14)
  st()
  K.fill(c, K.rg(c, -6, -8, 1, 30, '#FFFFFF', col, K.shade(col, -0.25)))
  c.restore()
  K.gloss(s, st, -26, -4, 0.45)
  K.circ(c, -4, -2, 2)
  K.fill(c, INK)
  K.circ(c, 6, -2, 2)
  K.fill(c, INK)
  c.beginPath()
  c.arc(1, 3, 4, 0.2, K.PI - 0.2)
  K.stroke(c, INK, 1.6)
}

add({
  id: 'pk-birthday-magic-wand',
  name: '星星魔棒',
  box: [250, 200],
  at: [0.5, 0.3],
  kw: '魔法棒 星星魔棒 魔法 仙女棒 愿望成真 生日快乐 闪闪 变身',
  note: '笑脸星星魔棒从左往右挥过一道弧，棒尖拖着一串闪粉，闪粉经过的地方「生日快乐」一个字一个字亮出来，最后魔棒点一下、迸出一圈小星星',
  params: [K.pText('text', '文字', '生日快乐'), K.pColor('accent', '星星色', YELLOW)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', YELLOW)
    const u = s.still ? 1 : K.ease.io2(K.seg(t, 0.15, 1.25))
    const path = (v: number): K.Pt => [K.lerp(-100, 100, v), 10 - Math.sin(v * K.PI) * 44]
    const ty = 46
    K.chars(s, s.str('text', '生日快乐'), 0, ty, { size: 34, font: K.F.fun, weight: 900, fill: col, st: [['#FFFFFF', 9], [INK, 4]], sh: ['rgba(0,0,0,0.3)', 6, 3], maxW: 210 }, (i, _n, cx) => {
      const rv = c01b((cx + 100) / 200)
      const k = s.still ? 1 : c01b((u - rv) * 6)
      if (k <= 0) return null
      const bob = s.still ? 0 : Math.sin(t * 3 - i) * 2
      return { sc: K.popScale(k, 0.2, 2.4), y: bob, fill: [PINK, col, SKY, MINT][i % 4] }
    })
    // 闪粉拖尾
    if (!s.still) {
      for (let i = 0; i < 14; i += 1) {
        const v = u - i * 0.025
        if (v <= 0 || u >= 1 && t > 2.2) continue
        const [x, y] = path(v)
        c.save()
        c.globalAlpha *= (1 - i / 14) * (u >= 1 ? 1 - K.seg(t, 1.25, 1.8) : 1)
        K.spark(c, x + Math.sin(i * 3.1) * 6, y + Math.cos(i * 2.3) * 6 + 10, 5 - i * 0.25, 0.22, 0)
        K.fill(c, i % 3 ? '#FFFFFF' : col)
        c.restore()
      }
    }
    const [wx, wy] = path(u)
    const tap = s.still ? 0 : Math.sin(K.seg(t, 1.3, 1.55) * K.PI) * 8
    c.save()
    c.translate(wx, wy + tap)
    // 停下时棒杆朝右下，不从字上穿过
    c.rotate(K.lerp(-0.5, -0.85, u))
    wand(s, col)
    c.restore()
    K.sparks(s, { n: 10, x: wx, y: wy, t0: 1.45, dur: 0.6, r0: 18, r1: 60, size: 3.4, colors: [col, '#FFFFFF', PINK], kind: 'star', seed: 9 })
    K.twinkle(s, -90, -60, 6, '#FFFFFF', 1.3, 0.1)
    K.twinkle(s, 30, -74, 5, col, 1.5, 0.6)
  }
})

add({
  id: 'pk-birthday-wish-star',
  name: '许愿流星',
  box: [230, 220],
  at: [0.75, 0.25],
  kw: '许愿 流星 许愿星 星空 愿望 夜空 生日愿望 浪漫 心愿',
  note: '深蓝夜空圆窗里星星眨眼、弯月挂着，一颗流星拖着长长的金色光尾划过，划过后掉下几粒星屑，窗下手写「愿望都实现」',
  params: [K.pText('text', '文字', '愿望都实现'), K.pColor('accent', '流星色', YELLOW)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', YELLOW)
    const e = s.still ? 1 : K.ease.back(s.in(0.4), 1.6)
    c.save()
    K.scaleAt(c, 0, -10, Math.max(0.001, e))
    const win = (): void => K.circ(c, 0, -14, 78)
    K.cut(s, win, { w: 5 })
    win()
    K.fill(c, K.lg(c, 0, -92, 0, 64, '#0B1640', '#1E2F7A', '#4A3A8A'))
    c.save()
    win()
    c.clip()
    for (let i = 0; i < 26; i += 1) {
      const x = (K.rnd(i, 1) - 0.5) * 150
      const y = -14 + (K.rnd(i, 2) - 0.5) * 150
      const tw = s.still ? 0.7 : 0.4 + 0.6 * Math.abs(Math.sin(t * (1.5 + K.rnd(i, 3) * 2) + i))
      K.circ(c, x, y, 0.8 + K.rnd(i, 4) * 1.4)
      K.fill(c, K.rgba('#FFFFFF', tw))
    }
    // 月亮
    c.beginPath()
    c.arc(-36, -48, 18, 0, K.TAU)
    c.arc(-28, -54, 16, 0, K.TAU, true)
    K.fill(c, K.lg(c, -54, -66, -20, -30, '#FFF6C8', '#FFD34E'))
    // 远山剪影
    K.poly(c, [-80, 40, -40, 10, -10, 30, 30, 0, 80, 34, 80, 70, -80, 70])
    K.fill(c, '#151B44')
    // 流星（循环）
    const P = 2.4
    const ph = s.still ? 0.42 : ((t - 0.3) % P + P) % P / 1.1
    if (ph > 0 && ph < 1 && (s.still || t > 0.3)) {
      const hx = K.lerp(70, -60, K.ease.io2(ph))
      const hy = K.lerp(-80, 20, K.ease.io2(ph))
      const tl = 80 * Math.sin(ph * K.PI)
      const ang = Math.atan2(-100, 130)
      c.save()
      c.translate(hx, hy)
      c.rotate(ang)
      c.beginPath()
      c.moveTo(0, -4)
      c.lineTo(tl, -1)
      c.lineTo(tl, 1)
      c.lineTo(0, 4)
      c.closePath()
      K.fill(c, K.lg(c, 0, 0, tl, 0, '#FFFFFF', K.rgba(col, 0.8), K.rgba(col, 0)))
      c.restore()
      c.save()
      K.glow(s, K.rgba(col, 1), 12)
      K.softStar(c, hx, hy, 9, 4, 5, t * 4)
      K.fill(c, '#FFFFFF')
      c.restore()
      for (let i = 0; i < 4; i += 1) {
        const v = ph - 0.08 - i * 0.06
        if (v <= 0) continue
        const px = K.lerp(70, -60, K.ease.io2(v)) + 6
        const py = K.lerp(-80, 20, K.ease.io2(v)) + (ph - v) * 60
        K.spark(c, px, py, 3, 0.22, 0)
        K.fill(c, K.rgba(col, 1 - i * 0.22))
      }
    }
    c.restore()
    K.circ(c, 0, -14, 78)
    K.stroke(c, K.lg(c, 0, -92, 0, 64, '#FFF3B0', '#C99A2E'), 3)
    c.restore()
    const te = s.still ? 1 : K.ease.back(K.seg(t, 0.5, 0.85), 2)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 0, 82, Math.max(0.001, te))
      write(s, s.str('text', '愿望都实现'), 0, 82, 26, K.lg(c, 0, 70, 0, 94, '#FFFFFF', col), 200, 1)
      c.restore()
    }
  }
})

add({
  id: 'pk-birthday-fireworks',
  name: '烟花绽放',
  box: [240, 230],
  at: [0.5, 0.26],
  kw: '烟花 绽放 礼花 夜空 庆祝 跨年 生日 节日 嘭 灿烂',
  note: '三发烟花轮流升空，拖着火星尾巴在顶点炸开：牡丹形彩球、垂柳金丝、双层圆环各不相同，余烬慢慢下坠闪烁，下方「生日快乐」',
  params: [K.pText('text', '文字', '生日快乐'), K.pColor('accent', '主色', PINK)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', PINK)
    const P = 2.1
    const shells: Array<{ x: number; y: number; off: number; kind: 0 | 1 | 2; cols: string[] }> = [
      { x: -50, y: -40, off: 0, kind: 0, cols: [col, '#FFFFFF', K.shade(col, 0.4)] },
      { x: 52, y: -62, off: 0.7, kind: 1, cols: ['#FFD34E', '#FFF3B0', '#FFB36B'] },
      { x: 6, y: -10, off: 1.4, kind: 2, cols: [SKY, MINT, '#FFFFFF'] }
    ]
    for (const sh of shells) {
      const lt = s.still ? 0.9 : ((t - sh.off) % P + P) % P
      if (!s.still && t < sh.off) continue
      const rise = 0.45
      if (lt < rise) {
        const v = K.ease.out2(lt / rise)
        const y = K.lerp(100, sh.y, v)
        for (let i = 0; i < 6; i += 1) {
          K.circ(c, sh.x + Math.sin(i * 2 + lt * 30) * 1.5, y + i * 5, 2.4 - i * 0.3)
          K.fill(c, K.rgba('#FFE7A0', 1 - i / 6))
        }
        continue
      }
      const u = c01b((lt - rise) / 1.5)
      if (u >= 1) continue
      const e = K.ease.out3(u)
      const fade = 1 - K.seg(u, 0.55, 1)
      if (u < 0.12) {
        c.save()
        c.globalAlpha *= 1 - u / 0.12
        K.circ(c, sh.x, sh.y, 30)
        K.fill(c, K.rg(c, sh.x, sh.y, 0, 30, '#FFFFFF', K.rgba('#FFFFFF', 0)))
        c.restore()
      }
      const N = sh.kind === 2 ? 20 : 18
      for (let i = 0; i < N; i += 1) {
        const a = (i / N) * K.TAU + sh.off
        const R = sh.kind === 1 ? 52 : 46
        const r = R * e
        const fall = u * u * (sh.kind === 1 ? 46 : 22)
        const x = sh.x + Math.cos(a) * r
        const y = sh.y + Math.sin(a) * r + fall
        const cc = sh.cols[i % sh.cols.length]
        c.save()
        c.globalAlpha *= fade * (s.still ? 1 : 0.7 + 0.3 * Math.sin(t * 20 + i))
        if (sh.kind === 1) {
          // 垂柳：从中心拉出下垂的弧线
          c.beginPath()
          c.moveTo(sh.x + Math.cos(a) * r * 0.3, sh.y + Math.sin(a) * r * 0.3)
          c.quadraticCurveTo(sh.x + Math.cos(a) * r * 0.85, sh.y + Math.sin(a) * r * 0.85, x, y)
          K.stroke(c, cc, 1.8)
          K.circ(c, x, y, 2.2)
          K.fill(c, '#FFFFFF')
        } else {
          c.beginPath()
          c.moveTo(sh.x + Math.cos(a) * r * 0.55, sh.y + Math.sin(a) * r * 0.55 + fall * 0.5)
          c.lineTo(x, y)
          K.stroke(c, cc, 2.4)
          K.circ(c, x, y, 3)
          K.fill(c, cc)
          if (sh.kind === 2) {
            K.circ(c, sh.x + Math.cos(a + 0.15) * r * 0.55, sh.y + Math.sin(a + 0.15) * r * 0.55 + fall, 2)
            K.fill(c, '#FFFFFF')
          }
        }
        c.restore()
      }
    }
    const te = s.still ? 1 : K.ease.back(s.in(0.4, 0.3), 1.8)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 0, 92, Math.max(0.001, te))
      write(s, s.str('text', '生日快乐'), 0, 92, 30, K.lg(c, 0, 78, 0, 106, '#FFFFFF', YELLOW), 200, 2)
      c.restore()
    }
  }
})

/** 一串三角彩旗（悬链线），sway 让旗子轻轻摆 */
function bunting(s: K.S, y: number, w: number, sag: number, n: number, sway: number): void {
  const c = s.c
  const cols = [PINK, YELLOW, SKY, MINT, LAV, PEACH]
  const at = (v: number): K.Pt => [K.lerp(-w / 2, w / 2, v), y + Math.sin(v * K.PI) * sag]
  c.beginPath()
  for (let i = 0; i <= 30; i += 1) {
    const [x, yy] = at(i / 30)
    if (i === 0) c.moveTo(x, yy)
    else c.lineTo(x, yy)
  }
  K.stroke(c, '#FFFFFF', 2.2)
  for (let i = 0; i < n; i += 1) {
    const v0 = (i + 0.1) / n
    const v1 = (i + 0.9) / n
    const p0 = at(v0)
    const p1 = at(v1)
    const mx = (p0[0] + p1[0]) / 2
    const my = (p0[1] + p1[1]) / 2
    const sw = Math.sin(sway + i * 0.9) * 4
    const flag = (): void => K.poly(c, [p0[0], p0[1], p1[0], p1[1], mx + sw, my + 26])
    K.cut(s, flag, { w: 2.2, blur: 4, oy: 2 })
    flag()
    K.fill(c, K.lg(c, 0, my, 0, my + 26, K.shade(cols[i % cols.length], 0.25), cols[i % cols.length]))
    K.circ(c, mx + sw * 0.4, my + 9, 2.4)
    K.fill(c, K.rgba('#FFFFFF', 0.8))
  }
}

add({
  id: 'pk-birthday-confetti-rain',
  name: '彩纸雨',
  box: [260, 220],
  at: [0.5, 0.2],
  kw: '彩纸雨 彩纸 撒花 派对 彩旗 庆祝 生日派对 party 氛围',
  note: '顶上一串三角彩旗随风摆动，彩纸片从旗下一阵阵落下、翻面闪色，中间气泡字「Party Time」轻轻弹跳',
  params: [K.pText('text', '文字', 'Party Time'), K.pColor('accent', '字色', PINK)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', PINK)
    const e = s.still ? 1 : K.ease.out3(s.in(0.5))
    K.confetti(s, { n: 40, x0: -120, x1: 120, y0: -70, y1: 100, colors: [PINK, YELLOW, SKY, MINT, LAV, '#FFFFFF'], size: 5, seed: 21, speed: 0.8, alpha: e })
    c.save()
    c.translate(0, (1 - e) * -40)
    bunting(s, -86, 240, 22, 8, s.still ? 0 : t * 2.2)
    c.restore()
    const te = s.still ? 1 : K.ease.back(K.seg(t, 0.3, 0.65), 2)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 0, 20, Math.max(0.001, te))
      c.translate(0, 20 + (s.still ? 0 : Math.abs(Math.sin(t * 2.6)) * -5))
      c.rotate(-0.06)
      K.block(s, s.str('text', 'Party Time'), 0, 0, { size: 38, font: K.F.fun, weight: 900, fill: K.lg(c, 0, -19, 0, 19, '#FFFFFF', K.shade(col, 0.4), col), st: [['#FFFFFF', 11], [INK, 5]], sh: ['rgba(0,0,0,0.3)', 8, 4], maxW: 220 }, 3, K.shade(col, -0.5), 0.7, 1)
      c.restore()
    }
  }
})

// ── 静态 ───────────────────────────────────────────────────────────────

add({
  id: 'pk-birthday-banner',
  name: '生日横幅',
  still: true,
  box: [260, 130],
  at: [0.5, 0.14],
  kw: '生日快乐 横幅 旗子 banner birthday 片头',
  note: '彩色三角旗生日横幅，顶部装饰用，文案可改。',
  params: [K.pText('text', '文字', '生日快乐'), K.pColor('accent', '主色', PINK)],
  draw: (s) => {
    const c = s.c
    c.beginPath()
    c.moveTo(-118, -42)
    c.quadraticCurveTo(0, -68, 118, -42)
    K.stroke(c, '#FFFFFF', 5)
    const cols = [s.col('accent', PINK), YELLOW, SKY, MINT, LAV, PEACH]
    for (let i = 0; i < 9; i += 1) {
      const x = -96 + i * 24
      const y = -50 + Math.sin(i * 0.8) * 9
      K.poly(c, [x - 10, y, x + 10, y, x, y + 34])
      K.fill(c, cols[i % cols.length])
      K.stroke(c, '#FFFFFF', 1.4)
    }
    write(s, s.str('text', '生日快乐'), 0, 34, 34, s.col('accent', PINK), 210, 4)
  }
})

add({
  id: 'pk-birthday-happy-sign',
  name: '快乐牌',
  still: true,
  box: [240, 140],
  at: [0.5, 0.18],
  kw: 'happy birthday 字牌 生日快乐 英文 牌子',
  note: '立体 Happy Birthday 字牌，奶油色底和派对彩点。',
  params: [K.pText('text', '英文', 'Happy Birthday'), K.pColor('accent', '底色', LAV)],
  draw: (s) => {
    const c = s.c
    const p = (): void => K.rrc(c, 0, 0, 214, 86, 20)
    K.cut(s, p, { w: 5 })
    p()
    K.fill(c, K.lg(c, 0, -43, 0, 43, '#FFFFFF', K.shade(s.col('accent', LAV), 0.38)))
    for (let i = 0; i < 18; i += 1) {
      K.circ(c, -94 + K.rnd(i, 2) * 188, -32 + K.rnd(i, 3) * 64, 2.4)
      K.fill(c, [PINK, YELLOW, SKY, MINT][i % 4])
    }
    K.text(s, s.str('text', 'Happy Birthday'), 0, 4, { size: 30, font: K.F.script, weight: 900, fill: s.col('accent', LAV), st: [[INK, 5], ['#FFFFFF', 2]], maxW: 188 })
  }
})

add({
  id: 'pk-birthday-wish-bubble',
  name: '祝福气泡',
  still: true,
  box: [230, 130],
  at: [0.32, 0.22],
  kw: '祝你生日快乐 气泡 对话框 祝福 文案',
  note: '圆润聊天气泡，内置祝福语，适合叠在人物旁边。',
  params: [K.pText('text', '祝福语', '祝你生日快乐'), K.pColor('accent', '气泡色', YELLOW)],
  draw: (s) => {
    const c = s.c
    const p = (): void => K.bubble(c, -102, -42, 204, 74, 26, -38, 52, 20)
    K.cut(s, p, { w: 4.5 })
    p()
    K.fill(c, K.lg(c, 0, -42, 0, 32, '#FFFFFF', K.shade(s.col('accent', YELLOW), 0.48)))
    write(s, s.str('text', '祝你生日快乐'), 0, -4, 26, ROSE, 170, 1)
    K.heart(c, 84, -34, 10)
    K.fill(c, PINK)
  }
})

add({
  id: 'pk-birthday-shou-medal',
  name: '寿字金牌',
  still: true,
  box: [170, 190],
  at: [0.78, 0.28],
  kw: '寿 金牌 寿宴 长辈 祝寿 圆章 medal',
  note: '金色扇贝圆牌，中间毛笔寿字和红绸带。',
  params: [K.pText('text', '字', '寿'), K.pColor('accent', '绶带色', RED)],
  draw: (s) => {
    const c = s.c
    const seal = (): void => K.scallop(c, 0, -14, 64, 24, 0.08)
    K.cut(s, seal, { w: 5 })
    seal()
    K.fill(c, K.gold(c, -78, 50))
    K.circ(c, 0, -14, 48)
    K.stroke(c, 'rgba(130,70,10,0.35)', 3)
    K.text(s, s.str('text', '寿'), 0, -8, { size: 60, font: K.F.brush, weight: 900, fill: '#8A1D22', st: [['#FFF0B0', 3]], maxW: 82 })
    for (const d of [-1, 1]) {
      K.poly(c, [d * 20, 40, d * 54, 88, d * 18, 76, 0, 48])
      K.fill(c, K.lg(c, 0, 40, 0, 88, K.shade(s.col('accent', RED), 0.2), K.shade(s.col('accent', RED), -0.2)))
    }
  }
})

add({
  id: 'pk-birthday-greeting-card',
  name: '生日贺卡',
  still: true,
  box: [200, 160],
  at: [0.24, 0.3],
  kw: '贺卡 卡片 祝福 手写 生日卡 greeting card',
  note: '奶油色手写贺卡，角上有礼物和爱心，文案可改。',
  params: [K.pText('text', '大字', '给最棒的你'), K.pText('text2', '小字', 'Happy Birthday'), K.pColor('accent', '装饰色', PINK)],
  draw: (s) => {
    const c = s.c
    c.rotate(-0.06)
    const card = (): void => K.rrc(c, 0, 0, 170, 118, 12)
    K.cut(s, card, { w: 4.5 })
    card()
    K.fill(c, K.lg(c, 0, -59, 0, 59, '#FFFDF2', CREAM))
    c.save()
    c.setLineDash([3, 4])
    K.rrc(c, 0, 0, 150, 98, 8)
    K.stroke(c, K.rgba(INK, 0.25), 1.3)
    c.restore()
    K.text(s, s.str('text', '给最棒的你'), 0, -17, { size: 24, font: K.F.kai, weight: 800, fill: INK, maxW: 138 })
    K.text(s, s.str('text2', 'Happy Birthday'), 0, 12, { size: 18, font: K.F.script, weight: 800, fill: s.col('accent', PINK), maxW: 132 })
    K.heart(c, 58, -38, 9)
    K.fill(c, s.col('accent', PINK))
    gift(s, -76, 48, 30, 22, SKY, 0)
  }
})

add({
  id: 'pk-birthday-date-corner',
  name: '日期角标',
  still: true,
  box: [210, 90],
  at: [0.78, 0.12],
  kw: '日期 角标 生日 日期戳 date badge vlog',
  note: '右上角日期角标，适合生日 vlog 记录当天。',
  params: [K.pText('text', '日期', '10.01'), K.pText('text2', '小字', 'Birthday'), K.pColor('accent', '底色', SKY)],
  draw: (s) => {
    const c = s.c
    const p = (): void => K.rrc(c, 0, 0, 188, 62, 18)
    K.cut(s, p, { w: 4 })
    p()
    K.fill(c, K.lg(c, -94, -31, 94, 31, K.shade(s.col('accent', SKY), 0.25), s.col('accent', SKY), LAV))
    K.text(s, s.str('text', '10.01'), -32, 2, { size: 34, font: K.F.cond, weight: 800, fill: '#FFFFFF', st: [[INK, 3]], maxW: 86 })
    K.text(s, s.str('text2', 'Birthday'), 52, 3, { size: 17, font: K.F.script, weight: 800, fill: '#FFFFFF', maxW: 72 })
    K.circ(c, -80, 0, 8)
    K.fill(c, YELLOW)
  }
})

add({
  id: 'pk-birthday-star-sash',
  name: '寿星绶带',
  still: true,
  box: [250, 110],
  at: [0.5, 0.22],
  kw: '今日寿星 绶带 丝带 主角 寿星 birthday star',
  note: '斜向红色绶带「今日寿星」，两端燕尾带立体折角。',
  params: [K.pText('text', '文字', '今日寿星'), K.pColor('accent', '绶带色', RED)],
  draw: (s) => {
    const c = s.c
    c.rotate(-0.16)
    const col = s.col('accent', RED)
    for (const d of [-1, 1]) {
      K.poly(c, [d * 82, -18, d * 124, -18, d * 110, 0, d * 124, 20, d * 82, 20])
      K.fill(c, K.shade(col, -0.25))
    }
    const band = (): void => K.rr(c, -100, -30, 200, 56, 8)
    K.cut(s, band, { w: 5 })
    band()
    K.fill(c, K.lg(c, 0, -30, 0, 26, K.shade(col, 0.18), col, K.shade(col, -0.2)))
    K.gloss(s, band, -30, -6, 0.35)
    write(s, s.str('text', '今日寿星'), 0, -2, 29, '#FFFFFF', 170, 4)
  }
})

add({
  id: 'pk-birthday-like',
  name: '生日点赞',
  still: true,
  box: [160, 160],
  at: [0.78, 0.7],
  kw: '点赞 赞 like 生日祝福 支持 手势',
  note: '圆形点赞贴纸，生日视频里用于互动鼓励。',
  params: [K.pText('text', '小字', '赞!'), K.pColor('accent', '颜色', SKY)],
  draw: (s) => {
    const c = s.c
    const disc = (): void => K.circ(c, 0, 0, 66)
    K.cut(s, disc, { w: 5 })
    disc()
    K.fill(c, K.rg(c, -18, -22, 4, 70, K.shade(s.col('accent', SKY), 0.4), s.col('accent', SKY), K.shade(s.col('accent', SKY), -0.25)))
    thumb(s, -8, -8, 1.35, '#FFFFFF')
    K.text(s, s.str('text', '赞!'), 34, 42, { size: 20, font: K.F.black, weight: 900, fill: YELLOW, st: [[INK, 4]], maxW: 52 })
  }
})

add({
  id: 'pk-birthday-heart',
  name: '祝福爱心',
  still: true,
  box: [170, 160],
  at: [0.24, 0.24],
  kw: '爱心 祝福 love heart 生日快乐 可爱',
  note: '粉色立体爱心，中间可写简短祝福。',
  params: [K.pText('text', '文字', 'LOVE'), K.pColor('accent', '颜色', ROSE)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', ROSE)
    const hp = (): void => K.heart(c, 0, -6, 62)
    K.cut(s, hp, { w: 5.5 })
    hp()
    K.fill(c, K.rg(c, -20, -34, 4, 82, K.shade(col, 0.45), col, K.shade(col, -0.25)))
    K.gloss(s, hp, -66, -18, 0.45)
    K.text(s, s.str('text', 'LOVE'), 0, -2, { size: 28, font: K.F.black, weight: 900, fill: '#FFFFFF', st: [[K.shade(col, -0.45), 5]], maxW: 90 })
    K.spark(c, 62, -52, 8, 0.22)
    K.fill(c, '#FFFFFF')
  }
})

add({
  id: 'pk-birthday-bow',
  name: '蝴蝶结',
  still: true,
  box: [200, 170],
  at: [0.82, 0.2],
  kw: '蝴蝶结 礼物 缎带 丝带 包装 可爱 装饰 生日礼物',
  note: '立体缎面蝴蝶结：两个圆鼓的耳朵带内侧褶皱阴影、中间打结，两条 V 形剪口飘带垂下，表面一道缎光和小白点',
  params: [K.pColor('accent', '缎带色', ROSE)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', ROSE)
    const satin = (y0: number, y1: number): CanvasGradient => K.lg(c, 0, y0, 0, y1, K.shade(col, 0.4), col, K.shade(col, -0.35))
    // 飘带
    for (const d of [-1, 1]) {
      const tail = (): void => {
        c.beginPath()
        c.moveTo(d * 6, 6)
        c.bezierCurveTo(d * 18, 30, d * 30, 50, d * 44, 70)
        c.lineTo(d * 36, 64)
        c.lineTo(d * 28, 76)
        c.bezierCurveTo(d * 18, 56, d * 6, 34, d * -6, 12)
        c.closePath()
      }
      K.cut(s, tail, { w: 4 })
      tail()
      K.fill(c, K.lg(c, d * 6, 6, d * 44, 76, K.shade(col, 0.1), K.shade(col, -0.4)))
    }
    // 耳朵
    for (const d of [-1, 1]) {
      const loop = (): void => {
        c.beginPath()
        c.moveTo(0, 0)
        c.bezierCurveTo(d * 18, -46, d * 82, -46, d * 78, -6)
        c.bezierCurveTo(d * 76, 26, d * 30, 30, 0, 0)
        c.closePath()
      }
      K.cut(s, loop, { w: 4 })
      loop()
      K.fill(c, satin(-40, 26))
      c.save()
      loop()
      c.clip()
      K.ell(c, d * 30, -4, 22, 14, d * -0.2)
      K.fill(c, K.rg(c, d * 30, -4, 2, 24, K.rgba(K.shade(col, -0.55), 0.85), K.rgba(K.shade(col, -0.55), 0)))
      c.beginPath()
      c.moveTo(d * 10, -6)
      c.quadraticCurveTo(d * 40, -30, d * 70, -16)
      K.stroke(c, K.rgba('#FFFFFF', 0.45), 4)
      for (let i = 0; i < 6; i += 1) {
        K.circ(c, d * (20 + i * 10), -24 + (i % 2) * 22, 2.4)
        K.fill(c, K.rgba('#FFFFFF', 0.75))
      }
      c.restore()
    }
    const knot = (): void => K.rrc(c, 0, 0, 30, 34, 11)
    K.cut(s, knot, { w: 3.5 })
    knot()
    K.fill(c, satin(-17, 17))
    c.beginPath()
    c.moveTo(-8, -12)
    c.quadraticCurveTo(-2, 0, -8, 12)
    c.moveTo(8, -12)
    c.quadraticCurveTo(2, 0, 8, 12)
    K.stroke(c, K.rgba(K.shade(col, -0.5), 0.6), 1.8)
    K.ell(c, -3, -9, 6, 3, -0.3)
    K.fill(c, K.rgba('#FFFFFF', 0.6))
    K.twinkle(s, 64, -40, 6, '#FFFFFF', 1.3, 0.3)
  }
})
