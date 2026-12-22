/**
 * vlog：日常记录类贴纸（今日 vlog、早安晚安、咖啡、拍立得、手账胶带、三小时后…）。
 *
 * 统一调性：手账 / 拼贴——奶油纸、和纸胶带、马卡龙色（蜜桃、薄荷、薰衣草、奶黄），
 * 手写英文 + 楷体中文，动作轻盈可爱（贴、晃、飘、写）。坐标与时间约定见 kit.ts。
 */

import type { StickerAssetDef } from '../stickers'
import * as K from './kit'
import { F, PI, TAU, c01, cut, drop, ease, fill, lg, noShadow, pColor, pText, pack, rgba, rr, rrc, seg, shade, stroke, text, type PackSpec, type Pt, type S } from './kit'

export const VLOG_STICKERS: StickerAssetDef[] = []
const add = (spec: Omit<PackSpec, 'cat'>): void => {
  VLOG_STICKERS.push(pack({ ...spec, cat: 'vlog' }))
}

const PEACH = '#FFB4A2'
const MINT = '#9EDFC6'
const LAV = '#C3C7F2'
const BUTTER = '#FFE7A3'
const PINK = '#FF8FB1'
const CREAM = '#FFF8EC'
const KRAFT = '#D9B98C'
const INK = '#3A3340'

/** 和纸胶带：半透明、两端锯齿、可选斜纹 / 圆点花样 */
function tape(s: S, x: number, y: number, w: number, h: number, ang: number, col: string, pattern: 'stripe' | 'dot' | 'plain' = 'stripe'): void {
  const c = s.c
  c.save()
  c.translate(x, y)
  c.rotate(ang)
  const path = (): void => {
    c.beginPath()
    const teeth = Math.max(3, Math.round(h / 4))
    c.moveTo(-w / 2, -h / 2)
    c.lineTo(w / 2, -h / 2)
    for (let i = 0; i < teeth; i += 1) c.lineTo(w / 2 + (i % 2 ? 0 : -2.4), -h / 2 + ((i + 1) * h) / teeth)
    c.lineTo(-w / 2, h / 2)
    for (let i = teeth - 1; i >= 0; i -= 1) c.lineTo(-w / 2 + (i % 2 ? 0 : 2.4), -h / 2 + (i * h) / teeth)
    c.closePath()
  }
  path()
  fill(c, rgba(col, 0.82))
  c.save()
  path()
  c.clip()
  if (pattern === 'stripe') {
    c.fillStyle = 'rgba(255,255,255,0.45)'
    for (let i = -w; i < w; i += 9) {
      c.beginPath()
      c.moveTo(i, -h / 2)
      c.lineTo(i + 4, -h / 2)
      c.lineTo(i + 4 + h, h / 2)
      c.lineTo(i + h, h / 2)
      c.closePath()
      c.fill()
    }
  } else if (pattern === 'dot') {
    c.fillStyle = 'rgba(255,255,255,0.6)'
    for (let i = -w / 2 + 5; i < w / 2; i += 9) {
      for (let j = -h / 2 + 4; j < h / 2; j += 8) {
        K.circ(c, i + ((j / 8) % 2) * 4, j, 1.5)
        c.fill()
      }
    }
  }
  c.fillStyle = 'rgba(255,255,255,0.18)'
  c.fillRect(-w / 2, -h / 2, w, h * 0.35)
  c.restore()
  c.restore()
}

/** 手账纸片：奶油底 + 轻落影 + 细纸纹 */
function paperCard(s: S, x: number, y: number, w: number, h: number, r = 6, col = CREAM): void {
  const c = s.c
  drop(s, 0.3, 10, 4)
  rr(c, x, y, w, h, r)
  fill(c, lg(c, 0, y, 0, y + h, shade(col, 0.4), col))
  noShadow(c)
  c.save()
  rr(c, x, y, w, h, r)
  c.clip()
  c.fillStyle = 'rgba(160,130,90,0.06)'
  for (let i = 0; i < 26; i += 1) c.fillRect(x + K.rnd(i, 3) * w, y, 0.8, h)
  c.restore()
}

/** 手写感标签字（楷体 / 手写英文 + 白描边 + 深色细边） */
function hand(s: S, str: string, x: number, y: number, size: number, col: string, family = F.kai, maxW = 200): void {
  text(s, str, x, y, { size, font: family, weight: 700, fill: col, st: [[INK, size * 0.2], ['#FFFFFF', size * 0.1]], sh: ['rgba(0,0,0,0.22)', 5, 2], maxW })
}

/**
 * 弯月：半径 R 的圆被圆心偏移 (ox, oy)、半径 r 的圆咬掉一口。
 * 按两圆交点拼成一条闭合路径（外弧走长的那边、内弧走靠里的那边），描边不会多出一圈。
 */
function crescent(c: CanvasRenderingContext2D, x: number, y: number, R: number, ox: number, oy: number, r: number): void {
  const d = Math.max(0.001, Math.hypot(ox, oy))
  const phi = Math.atan2(oy, ox)
  const a = (R * R - r * r + d * d) / (2 * d)
  const al = Math.acos(K.clamp(a / R, -1, 1))
  const i1: Pt = [x + Math.cos(phi + al) * R, y + Math.sin(phi + al) * R]
  const i2: Pt = [x + Math.cos(phi - al) * R, y + Math.sin(phi - al) * R]
  const g1 = Math.atan2(i1[1] - (y + oy), i1[0] - (x + ox))
  const g2 = Math.atan2(i2[1] - (y + oy), i2[0] - (x + ox))
  c.beginPath()
  c.arc(x, y, R, phi + al, phi - al + TAU)
  c.arc(x + ox, y + oy, r, g2, g1, true)
  c.closePath()
}

/** 手撕纸边的矩形（上下两条边是不规则的） */
function torn(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, seed = 3): void {
  c.beginPath()
  const n = Math.max(6, Math.round(w / 8))
  c.moveTo(x, y + K.rnd(0, seed) * 3)
  for (let i = 1; i <= n; i += 1) c.lineTo(x + (i / n) * w, y + K.rnd(i, seed) * 3.4)
  c.lineTo(x + w, y + h - K.rnd(0, seed + 1) * 3)
  for (let i = n - 1; i >= 0; i -= 1) c.lineTo(x + (i / n) * w, y + h - K.rnd(i, seed + 1) * 3.4)
  c.closePath()
}

add({
  id: 'pk-vlog-today',
  name: '今日 vlog',
  box: [240, 140],
  at: [0.5, 0.18],
  kw: 'vlog 今日 日常 记录 片头 标题 today 日记',
  note: '牛皮纸标签先「啪」地贴上来、胶带随后贴住一角，手写的「today’s vlog」从左往右一笔写出来，日期小签弹出，旁边描出小爱心和星星',
  params: [pText('text', '手写字', "today's vlog"), pText('text2', '日期', '10.01 周三'), pColor('accent', '胶带色', PINK)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', PINK)
    const e = s.still ? 1 : ease.back(seg(t, 0, 0.35), 2)
    c.save()
    K.scaleAt(c, 0, 0, Math.max(0.001, e))
    c.rotate(K.rad(-3))
    c.save()
    drop(s, 0.32, 10, 4)
    torn(c, -104, -34, 208, 72, 5)
    fill(c, lg(c, 0, -34, 0, 38, '#E8CDA4', KRAFT))
    noShadow(c)
    c.restore()
    c.save()
    torn(c, -104, -34, 208, 72, 5)
    c.clip()
    c.fillStyle = 'rgba(120,80,40,0.08)'
    for (let i = 0; i < 40; i += 1) c.fillRect(-104 + K.rnd(i, 8) * 208, -34 + K.rnd(i, 9) * 72, 2, 1)
    c.restore()
    const wu = s.still ? 1 : ease.io2(seg(t, 0.45, 1.25))
    if (wu > 0) {
      c.save()
      c.beginPath()
      c.rect(-104, -40, 208 * wu, 84)
      c.clip()
      text(s, s.str('text', "today's vlog"), 0, 2, { size: 34, font: F.script, weight: 700, fill: INK, maxW: 186 })
      c.restore()
    }
    c.restore()
    const tu = s.still ? 1 : ease.out3(seg(t, 0.3, 0.55))
    if (tu > 0) {
      c.save()
      c.globalAlpha *= tu
      tape(s, -92, -34, 64 * (0.6 + 0.4 * tu), 18, K.rad(-28), col)
      c.restore()
    }
    const de = s.still ? 1 : ease.back(seg(t, 1.1, 1.4), 2.2)
    if (de > 0) {
      c.save()
      K.scaleAt(c, 72, 44, Math.max(0.001, de))
      c.translate(72, 44)
      c.rotate(K.rad(6))
      const chip = (): void => rrc(c, 0, 0, 92, 26, 13)
      cut(s, chip, { w: 3, blur: 6, oy: 2 })
      chip()
      fill(c, lg(c, 0, -13, 0, 13, '#FFFFFF', CREAM))
      text(s, s.str('text2', '10.01 周三'), 0, 0.5, { size: 12, font: F.hei, weight: 800, fill: INK, maxW: 80 })
      c.restore()
    }
    const hu = s.still ? 1 : ease.out2(seg(t, 1.25, 1.6))
    if (hu > 0) {
      c.save()
      c.translate(98, -36)
      c.rotate(0.2)
      const pts = K.wobble(
        (() => {
          const out: Pt[] = []
          for (let i = 0; i <= 40; i += 1) {
            const a = (i / 40) * TAU
            const x = 16 * Math.pow(Math.sin(a), 3)
            const y = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))
            out.push([x * 0.9, y * 0.9])
          }
          return out
        })(),
        0.6,
        4
      )
      K.trim(c, pts, hu)
      stroke(c, col, 3.4)
      c.restore()
      K.twinkle(s, -110, 36, 6 * hu, '#FFFFFF', 1.4, 0.3)
    }
  }
})

add({
  id: 'pk-vlog-morning',
  name: '早安',
  box: [230, 170],
  at: [0.5, 0.22],
  kw: '早安 早上好 起床 早晨 good morning 新的一天 太阳',
  note: '睡眼惺忪的小太阳从云后面升起来，揉揉眼睛睁开、光芒慢慢转；手写「Good Morning」一笔写出，下面「早安」小签',
  params: [pText('text', '英文', 'Good Morning'), pText('text2', '中文', '早安')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const rise = s.still ? 1 : ease.out3(seg(t, 0, 0.8))
    const awake = s.still || t > 0.95
    const blink = !s.still && t > 1.6 && (t - 1.6) % 2.4 < 0.12
    const sx = -48
    const sy = K.lerp(30, -26, rise)
    c.save()
    c.translate(sx, sy)
    c.rotate(s.still ? 0 : t * 0.35)
    c.fillStyle = rgba('#FFC94A', 0.95)
    for (let i = 0; i < 10; i += 1) {
      c.save()
      c.rotate((i / 10) * TAU)
      rr(c, -3.5, -58, 7, 14, 3.5)
      c.fill()
      c.restore()
    }
    c.restore()
    const sun = (): void => K.circ(c, sx, sy, 38)
    cut(s, sun, { w: 4 })
    sun()
    fill(c, K.rg(c, sx - 10, sy - 12, 3, 42, '#FFF3B8', '#FFD45A', '#FFB02E'))
    for (const d of [-1, 1]) {
      const ex = sx + d * 13
      const ey = sy - 2
      c.beginPath()
      if (awake && !blink) {
        K.circ(c, ex, ey, 4)
        fill(c, INK)
        K.circ(c, ex + 1.3, ey - 1.3, 1.3)
        fill(c, '#FFFFFF')
      } else {
        c.arc(ex, ey - 2, 5, 0.15 * PI, 0.85 * PI)
        stroke(c, INK, 2.4)
      }
    }
    c.beginPath()
    c.arc(sx, sy + 9, 6, 0.1 * PI, 0.9 * PI)
    stroke(c, INK, 2.4)
    for (const d of [-1, 1]) {
      K.ell(c, sx + d * 22, sy + 8, 5, 3)
      fill(c, 'rgba(255,120,110,0.55)')
    }
    const cl = (): void => K.cloud(c, -28, 30, 140, 56)
    cut(s, cl, { w: 4 })
    cl()
    fill(c, lg(c, 0, 4, 0, 56, '#FFFFFF', '#F1F3FA'))
    const wu = s.still ? 1 : ease.io2(seg(t, 0.6, 1.4))
    if (wu > 0) {
      c.save()
      c.beginPath()
      c.rect(-30, -70, 170 * wu, 70)
      c.clip()
      c.translate(56, -30)
      c.rotate(K.rad(-8))
      text(s, s.str('text', 'Good Morning'), 0, 0, { size: 28, font: F.script, weight: 700, fill: '#FF8A5C', st: [['#FFFFFF', 7]], sh: ['rgba(0,0,0,0.25)', 6, 3], maxW: 150 })
      c.restore()
    }
    const ce = s.still ? 1 : ease.back(seg(t, 1.3, 1.6), 2.2)
    if (ce > 0) {
      c.save()
      K.scaleAt(c, 70, 18, Math.max(0.001, ce))
      const chip = (): void => rrc(c, 70, 18, 64, 28, 14)
      cut(s, chip, { w: 3, blur: 6, oy: 2 })
      chip()
      fill(c, lg(c, 0, 4, 0, 32, '#FFC9A8', PEACH))
      text(s, s.str('text2', '早安'), 70, 18.5, { size: 15, font: F.kai, weight: 700, fill: INK, sp: 2, maxW: 54 })
      c.restore()
    }
  }
})

add({
  id: 'pk-vlog-night',
  name: '晚安',
  box: [220, 200],
  at: [0.5, 0.22],
  kw: '晚安 好梦 睡觉 夜晚 月亮 good night 睡前 熬夜',
  note: '睡着的弯月挂在细绳上轻轻摇，两颗吊着的星星跟着晃，「z z z」一个个往上飘；手写「Good Night」和「晚安」',
  params: [pText('text', '英文', 'Good Night'), pText('text2', '中文', '晚安'), pColor('accent', '月亮色', BUTTER)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', BUTTER)
    const e = s.still ? 1 : ease.out3(seg(t, 0, 0.5))
    const top = -96
    const sw = s.still ? 0.05 : Math.sin(t * TAU * 0.45) * 0.12
    c.save()
    c.globalAlpha *= e
    c.translate(0, (1 - e) * -40)
    K.rotAt(c, -40, top, sw)
    // 弯月 = 大圆挖掉右下方一个小圆（反向画就是洞）；细绳系在月亮顶上
    const mx = -40
    const my = top + 80
    c.beginPath()
    c.moveTo(mx, top)
    c.lineTo(mx, my - 40)
    stroke(c, 'rgba(255,255,255,0.8)', 1.4)
    const moon = (): void => crescent(c, mx, my, 40, 18, 14, 32)
    cut(s, moon, { w: 4 })
    moon()
    fill(c, K.rg(c, mx - 16, my - 16, 4, 46, '#FFFBE0', col, shade(col, -0.2)))
    c.beginPath()
    c.arc(mx - 20, my - 8, 4.5, 0.1 * PI, 0.9 * PI)
    stroke(c, INK, 2.2)
    K.ell(c, mx - 26, my + 4, 4, 2.4)
    fill(c, 'rgba(255,130,130,0.5)')
    c.restore()
    for (const [x, len, ph, r] of [
      [34, 46, 0.6, 12],
      [70, 26, 1.7, 8]
    ] as Array<[number, number, number, number]>) {
      const a = s.still ? 0.04 : Math.sin(t * TAU * 0.6 + ph) * 0.18
      c.save()
      c.globalAlpha *= e
      K.rotAt(c, x, top, a)
      c.beginPath()
      c.moveTo(x, top)
      c.lineTo(x, top + len)
      stroke(c, 'rgba(255,255,255,0.7)', 1.2)
      const st = (): void => K.softStar(c, x, top + len + r, r, r * 0.48, 5)
      cut(s, st, { w: 2.6, blur: 5, oy: 2 })
      st()
      fill(c, lg(c, 0, top + len, 0, top + len + r * 2, '#FFFBE0', col))
      c.restore()
    }
    for (let i = 0; i < 3; i += 1) {
      const ph = s.still ? 0.3 + i * 0.22 : ((t * 0.55 + i / 3) % 1)
      c.save()
      c.globalAlpha *= Math.sin(ph * PI) * e
      text(s, 'z', 8 + ph * 26 + i * 4, -30 - ph * 46, { size: 14 + ph * 10, font: F.hand, weight: 700, fill: LAV, st: [[INK, 3]] })
      c.restore()
    }
    const wu = s.still ? 1 : ease.io2(seg(t, 0.5, 1.3))
    if (wu > 0) {
      c.save()
      c.beginPath()
      c.rect(-100, 10, 200 * wu, 70)
      c.clip()
      c.translate(10, 42)
      c.rotate(K.rad(-6))
      text(s, s.str('text', 'Good Night'), 0, 0, { size: 30, font: F.script, weight: 700, fill: '#8E8CF0', st: [['#FFFFFF', 7]], sh: ['rgba(0,0,0,0.25)', 6, 3], maxW: 170 })
      c.restore()
    }
    const ce = s.still ? 1 : ease.back(seg(t, 1.2, 1.5), 2.2)
    if (ce > 0) {
      c.save()
      K.scaleAt(c, 64, 80, Math.max(0.001, ce))
      const chip = (): void => rrc(c, 64, 80, 64, 28, 14)
      cut(s, chip, { w: 3, blur: 6, oy: 2 })
      chip()
      fill(c, lg(c, 0, 66, 0, 94, '#D6D8FA', LAV))
      text(s, s.str('text2', '晚安'), 64, 80.5, { size: 15, font: F.kai, weight: 700, fill: INK, sp: 2, maxW: 54 })
      c.restore()
    }
  }
})

add({
  id: 'pk-vlog-ootd',
  name: '今日穿搭',
  box: [220, 210],
  at: [0.78, 0.26],
  kw: 'OOTD 穿搭 今日穿搭 衣服 搭配 时尚 衣架 outfit',
  note: '衣架挂着一件小衬衫在钩子上来回荡，「O O T D」四个字母贴纸一个个弹出来、颜色各不一样；下面手写「今日穿搭」',
  params: [pText('text', '字母', 'OOTD'), pText('text2', '中文', '今日穿搭'), pColor('accent', '衣服色', MINT)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', MINT)
    const tt = Math.max(0, t - 0.2)
    const sw = s.still ? 0.05 : 0.35 * Math.exp(-1.2 * tt) * Math.cos(tt * TAU * 0.9) + 0.04 * Math.sin(t * 1.4)
    const fe = s.still ? 1 : ease.out3(seg(t, 0, 0.3))
    const hy = -92
    c.save()
    c.globalAlpha *= fe
    K.rotAt(c, 0, hy, sw)
    c.beginPath()
    c.arc(0, hy + 8, 8, PI * 1.05, PI * 2.3)
    stroke(c, K.chrome(c, hy - 2, hy + 16), 3.4)
    c.beginPath()
    c.moveTo(0, hy + 16)
    c.lineTo(-56, hy + 40)
    c.quadraticCurveTo(-60, hy + 44, -54, hy + 44)
    c.lineTo(54, hy + 44)
    c.quadraticCurveTo(60, hy + 44, 56, hy + 40)
    c.closePath()
    stroke(c, '#B87A42', 5)
    const shirt = (): void => {
      c.beginPath()
      c.moveTo(-18, hy + 30)
      c.lineTo(-50, hy + 42)
      c.lineTo(-62, hy + 70)
      c.lineTo(-44, hy + 80)
      c.lineTo(-38, hy + 70)
      c.lineTo(-38, hy + 132)
      c.lineTo(38, hy + 132)
      c.lineTo(38, hy + 70)
      c.lineTo(44, hy + 80)
      c.lineTo(62, hy + 70)
      c.lineTo(50, hy + 42)
      c.lineTo(18, hy + 30)
      c.quadraticCurveTo(0, hy + 44, -18, hy + 30)
      c.closePath()
    }
    cut(s, shirt, { w: 4 })
    shirt()
    fill(c, lg(c, -60, 0, 60, 0, shade(col, -0.1), shade(col, 0.2), shade(col, -0.15)))
    c.save()
    shirt()
    c.clip()
    c.fillStyle = 'rgba(255,255,255,0.35)'
    for (let x = -60; x < 60; x += 12) c.fillRect(x, hy + 20, 5, 120)
    c.restore()
    K.circ(c, 0, hy + 60, 2.4)
    fill(c, '#FFFFFF')
    K.circ(c, 0, hy + 78, 2.4)
    fill(c, '#FFFFFF')
    K.circ(c, 0, hy + 96, 2.4)
    fill(c, '#FFFFFF')
    c.restore()
    const letters = [...s.str('text', 'OOTD')].slice(0, 6)
    const cols = [PINK, BUTTER, LAV, PEACH, MINT, '#FFFFFF']
    letters.forEach((ch, i) => {
      const u = s.still ? 1 : seg(t, 0.4 + i * 0.12, 0.65 + i * 0.12)
      if (u <= 0) return
      const x = -66 + i * 44
      const y = 62 + (i % 2 ? 6 : -4)
      c.save()
      c.translate(x, y)
      c.rotate((i % 2 ? 1 : -1) * 0.14)
      c.scale(K.popScale(u, 0.2, 2.6), K.popScale(u, 0.2, 2.6))
      const b = (): void => K.circ(c, 0, 0, 19)
      cut(s, b, { w: 3, blur: 5, oy: 2 })
      b()
      fill(c, cols[i % cols.length])
      text(s, ch, 0, 1, { size: 24, font: F.black, weight: 900, fill: INK })
      c.restore()
    })
    const te = s.still ? 1 : ease.out3(seg(t, 0.9, 1.2))
    if (te > 0) {
      c.save()
      c.globalAlpha *= te
      hand(s, s.str('text2', '今日穿搭'), 0, 96, 22, '#FF6F91')
      c.restore()
    }
  }
})

add({
  id: 'pk-vlog-coffee',
  name: '咖啡续命',
  box: [230, 190],
  at: [0.78, 0.3],
  kw: '咖啡 续命 拿铁 早晨 打工 提神 下午茶 coffee',
  note: '拉花拿铁冒着三缕热气，杯子轻轻晃；旁边的小电池从红色一格一格充到绿色满格，「咖啡续命」',
  params: [pText('text', '文字', '咖啡续命'), pColor('accent', '杯子色', '#FFFFFF')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const cup = s.col('accent', '#FFFFFF')
    const e = ease.back(s.in(0.35), 1.8)
    const bob = s.still ? 0 : Math.sin(t * TAU * 0.8) * 0.03
    const cx = -34
    const cy = 10
    c.save()
    K.scaleAt(c, cx, cy + 50, Math.max(0.001, e))
    for (let k = 0; k < 3; k += 1) {
      const ph = s.still ? 0.3 + k * 0.2 : (t * 0.6 + k / 3) % 1
      const x0 = cx - 16 + k * 16
      c.save()
      c.globalAlpha *= Math.sin(ph * PI) * 0.9
      c.beginPath()
      for (let i = 0; i <= 14; i += 1) {
        const y = cy - 30 - i * 4 - ph * 22
        const x = x0 + Math.sin(i * 0.6 + ph * 7 + k * 2) * 5
        if (i === 0) c.moveTo(x, y)
        else c.lineTo(x, y)
      }
      stroke(c, '#FFFFFF', 3.6)
      c.restore()
    }
    K.rotAt(c, cx, cy + 50, bob)
    K.ell(c, cx, cy + 48, 62, 14)
    drop(s, 0.35, 10, 4)
    fill(c, lg(c, 0, cy + 34, 0, cy + 62, '#FFFFFF', '#E3E6EC'))
    noShadow(c)
    K.ell(c, cx, cy + 46, 40, 8)
    fill(c, 'rgba(0,0,0,0.08)')
    c.beginPath()
    c.ellipse(cx + 44, cy + 6, 16, 18, 0, -PI * 0.5, PI * 0.5)
    stroke(c, cup, 9)
    c.beginPath()
    c.ellipse(cx + 44, cy + 6, 16, 18, 0, -PI * 0.5, PI * 0.5)
    stroke(c, rgba(INK, 0.15), 1.2)
    const body = (): void => {
      c.beginPath()
      c.moveTo(cx - 46, cy - 20)
      c.bezierCurveTo(cx - 46, cy + 30, cx - 30, cy + 44, cx, cy + 44)
      c.bezierCurveTo(cx + 30, cy + 44, cx + 46, cy + 30, cx + 46, cy - 20)
      c.closePath()
    }
    cut(s, body, { w: 4 })
    body()
    fill(c, lg(c, cx - 46, 0, cx + 46, 0, shade(cup, -0.12), cup, shade(cup, -0.18)))
    rr(c, cx - 30, cy + 2, 60, 6, 3)
    fill(c, rgba(PINK, 0.7))
    K.ell(c, cx, cy - 20, 46, 12)
    fill(c, shade(cup, -0.1))
    K.ell(c, cx, cy - 19, 41, 10)
    fill(c, K.rg(c, cx, cy - 19, 2, 42, '#E8C9A0', '#B98352', '#7A4A22'))
    c.save()
    c.translate(cx, cy - 19)
    c.scale(1, 0.25)
    K.heart(c, 0, 0, 18)
    fill(c, '#FBEBD6')
    c.restore()
    c.restore()
    // 电池
    const bx = 70
    const by = -6
    const lvl = s.still ? 1 : ease.out2(seg(t, 0.5, 1.6))
    const bars = Math.max(1, Math.ceil(lvl * 4))
    const bcol = bars >= 4 ? '#34C759' : bars >= 2 ? '#FFC21A' : '#FF453A'
    const be = s.still ? 1 : ease.back(seg(t, 0.3, 0.55), 2)
    c.save()
    K.scaleAt(c, bx, by, Math.max(0.001, be))
    const bat = (): void => rrc(c, bx, by, 42, 74, 9)
    cut(s, bat, { w: 3.5, blur: 6, oy: 2 })
    bat()
    fill(c, '#2A2B33')
    rr(c, bx - 9, by - 44, 18, 7, 2)
    fill(c, '#2A2B33')
    for (let i = 0; i < 4; i += 1) {
      if (i >= bars) continue
      rr(c, bx - 15, by + 24 - i * 16, 30, 12, 3)
      fill(c, bcol)
    }
    if (lvl >= 1) {
      K.poly(c, [bx + 3, by - 22, bx - 9, by + 2, bx, by + 2, bx - 3, by + 22, bx + 9, by - 2, bx, by - 2])
      fill(c, '#FFFFFF')
    }
    c.restore()
    const te = s.still ? 1 : ease.back(seg(t, 0.9, 1.2), 2)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 0, 80, Math.max(0.001, te))
      hand(s, s.str('text', '咖啡续命'), 0, 82, 26, '#B9783F')
      c.restore()
    }
  }
})

add({
  id: 'pk-vlog-polaroid',
  name: '拍立得',
  box: [180, 220],
  at: [0.78, 0.3],
  kw: '拍立得 照片 相片 显影 回忆 记录 polaroid 美好',
  note: '拍立得相纸被甩了几下，画面从一片深褐色慢慢显影出蓝天、太阳、远山和小花；白边上手写「今日份美好」',
  params: [pText('text', '手写字', '今日份美好'), pColor('accent', '天空色', '#8FD3F4')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const sky = s.col('accent', '#8FD3F4')
    const e = s.still ? 1 : ease.out3(seg(t, 0, 0.35))
    const shake = s.still ? 0 : Math.sin(t * TAU * 3.2) * 0.12 * (1 - seg(t, 0.3, 1.2))
    const dev = s.still ? 1 : ease.io2(seg(t, 0.4, 1.9))
    const W = 150
    const H = 178
    c.save()
    c.globalAlpha *= e
    c.translate(0, (1 - e) * 60)
    K.rotAt(c, 0, 80, K.rad(4) + shake)
    const card = (): void => rr(c, -W / 2, -H / 2, W, H, 4)
    drop(s, 0.4, 14, 6)
    card()
    fill(c, lg(c, 0, -H / 2, 0, H / 2, '#FFFFFF', '#F2F0EA'))
    noShadow(c)
    const px = -W / 2 + 11
    const py = -H / 2 + 11
    const pw = W - 22
    const ph = 124
    c.save()
    rr(c, px, py, pw, ph, 1)
    c.clip()
    c.fillStyle = lg(c, 0, py, 0, py + ph, shade(sky, -0.1), sky, '#FFE7C0')
    c.fillRect(px, py, pw, ph)
    K.circ(c, px + pw * 0.72, py + 36, 16)
    fill(c, '#FFF3B8')
    K.cloud(c, px + 40, py + 30, 50, 22)
    fill(c, 'rgba(255,255,255,0.9)')
    c.beginPath()
    c.moveTo(px, py + ph)
    c.lineTo(px, py + 80)
    c.quadraticCurveTo(px + 40, py + 56, px + 70, py + 78)
    c.quadraticCurveTo(px + 100, py + 60, px + pw, py + 82)
    c.lineTo(px + pw, py + ph)
    c.closePath()
    fill(c, '#7CC48A')
    c.beginPath()
    c.moveTo(px, py + ph)
    c.lineTo(px, py + 100)
    c.quadraticCurveTo(px + 60, py + 88, px + pw, py + 104)
    c.lineTo(px + pw, py + ph)
    c.closePath()
    fill(c, '#5BAE6E')
    for (let i = 0; i < 4; i += 1) {
      const fx = px + 18 + i * 28
      const fy = py + 108 + (i % 2) * 6
      for (let k = 0; k < 5; k += 1) {
        const a = (k / 5) * TAU
        K.circ(c, fx + Math.cos(a) * 3.6, fy + Math.sin(a) * 3.6, 2.8)
        fill(c, i % 2 ? '#FFFFFF' : PINK)
      }
      K.circ(c, fx, fy, 2.2)
      fill(c, BUTTER)
    }
    if (dev < 1) {
      c.fillStyle = `rgba(52,38,30,${(1 - dev) * 0.96})`
      c.fillRect(px, py, pw, ph)
      c.fillStyle = `rgba(120,90,60,${Math.sin(dev * PI) * 0.25})`
      c.fillRect(px, py, pw, ph)
    }
    c.restore()
    rr(c, px, py, pw, ph, 1)
    stroke(c, 'rgba(0,0,0,0.12)', 1)
    text(s, s.str('text', '今日份美好'), 0, H / 2 - 22, { size: 17, font: F.kai, weight: 700, fill: '#5A4A60', maxW: pw })
    tape(s, -8, -H / 2 + 2, 58, 16, K.rad(-8), MINT, 'dot')
    c.restore()
  }
})

add({
  id: 'pk-vlog-washi',
  name: '手账标题',
  box: [240, 130],
  at: [0.5, 0.18],
  kw: '手账 胶带 标题 周末 日常 拼贴 贴纸 手帐',
  note: '两条和纸胶带先后「贴」上来（从一头往另一头展开），中间的纸签落下来被胶带压住，手写标题和一排小圆点装饰',
  params: [pText('text', '标题', '周末日常'), pText('text2', '小字', 'weekend diary'), pColor('accent', '胶带一', PEACH), pColor('accent2', '胶带二', MINT)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const ce = s.still ? 1 : ease.out3(seg(t, 0.15, 0.5))
    c.save()
    c.globalAlpha *= ce
    c.translate(0, (1 - ce) * -24)
    c.rotate(K.rad(2) + (1 - ce) * 0.1)
    paperCard(s, -96, -40, 192, 84, 4)
    c.save()
    c.setLineDash([2, 4])
    rr(c, -88, -32, 176, 68, 3)
    stroke(c, rgba(INK, 0.25), 1.2)
    c.restore()
    text(s, s.str('text', '周末日常'), 0, -4, { size: 32, font: F.kai, weight: 700, fill: INK, sp: 3, maxW: 160 })
    text(s, s.str('text2', 'weekend diary'), 0, 24, { size: 12, font: F.hand, weight: 700, fill: '#B07A9A', maxW: 150 })
    for (let i = 0; i < 5; i += 1) {
      K.circ(c, -24 + i * 12, 36, 2.2)
      fill(c, [PINK, BUTTER, MINT, LAV, PEACH][i])
    }
    c.restore()
    const strip = (t0: number, x: number, y: number, w: number, ang: number, col: string, pat: 'stripe' | 'dot'): void => {
      const u = s.still ? 1 : ease.out2(seg(t, t0, t0 + 0.3))
      if (u <= 0) return
      c.save()
      c.translate(x, y)
      c.rotate(ang)
      c.beginPath()
      c.rect(-w / 2 - 4, -20, (w + 8) * u, 40)
      c.clip()
      tape(s, 0, 0, w, 20, 0, col, pat)
      c.restore()
    }
    strip(0.45, -86, -36, 72, K.rad(-34), s.col('accent', PEACH), 'stripe')
    strip(0.65, 88, 34, 72, K.rad(-30), s.col('accent2', MINT), 'dot')
  }
})

add({
  id: 'pk-vlog-datestamp',
  name: '胶片日期',
  box: [230, 70],
  at: [0.72, 0.86],
  kw: '日期 时间 胶片 复古 相机 日期戳 记录 年月日',
  note: '老胶片相机那种橘红色数码日期，一位一位跳出来，带一层微微发光和闪烁，放在画面右下角就有复古感',
  params: [pText('text', '日期', "'26 10 01"), pColor('accent', '颜色', '#FF8A2A')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', '#FF8A2A')
    const str = s.str('text', "'26 10 01")
    const flick = s.still ? 1 : 0.86 + 0.14 * Math.abs(Math.sin(t * 23) * Math.sin(t * 7.3))
    const list = [...str]
    K.chars(s, str, 0, 0, { size: 40, font: F.mono, weight: 700, fill: col, sp: 4, sh: [rgba(col, 0.85), 14], maxW: 220 }, (i) => {
      const u = s.still ? 1 : seg(t, 0.15 + i * 0.07, 0.2 + i * 0.07)
      if (u <= 0) return null
      const isSpace = list[i] === ' '
      return { a: isSpace ? 0 : flick, fill: col }
    })
    c.save()
    c.globalCompositeOperation = 'lighter'
    c.globalAlpha *= 0.35 * flick
    K.chars(s, str, 0, 0, { size: 40, font: F.mono, weight: 700, fill: '#FFE2B0', sp: 4, maxW: 220 }, (i) => {
      const u = s.still ? 1 : seg(t, 0.15 + i * 0.07, 0.2 + i * 0.07)
      return u <= 0 ? null : { sc: 0.96 }
    })
    c.restore()
  }
})

add({
  id: 'pk-vlog-whattoeat',
  name: '今天吃什么',
  box: [220, 230],
  at: [0.5, 0.3],
  kw: '今天吃什么 吃什么 转盘 选择困难 午饭 晚饭 美食 抽签',
  note: '马卡龙色转盘飞快地转、越转越慢，停下时顶上的指针正对第一个选项，选中的那格亮起来，下面弹出「就吃它！」',
  params: [pText('text', '标题', '今天吃什么？'), pText('items', '选项（逗号隔开，停在第一个）', '火锅,烧烤,麻辣烫,汉堡,寿司,轻食'), pText('text2', '结果前缀', '就吃')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const items = s
      .str('items', '火锅,烧烤,麻辣烫,汉堡,寿司,轻食')
      .split(/[,，、\s]+/)
      .filter(Boolean)
      .slice(0, 8)
    const n = Math.max(2, items.length)
    const cols = [PINK, BUTTER, MINT, LAV, PEACH, '#A8E0FF', '#FFD1E8', '#D7F5B0']
    const e = ease.back(s.in(0.35), 1.6)
    const T1 = 1.6
    const u = s.still ? 1 : ease.out3(seg(t, 0.2, T1))
    const seg0 = TAU / n
    const rot = -PI / 2 - seg0 / 2 - u * TAU * 4
    const done = s.still || t >= T1
    const cy = 8
    const R = 74
    c.save()
    K.scaleAt(c, 0, cy, Math.max(0.001, e))
    const disc = (): void => K.circ(c, 0, cy, R + 6)
    cut(s, disc, { w: 4.5 })
    disc()
    fill(c, '#FFFFFF')
    c.save()
    c.translate(0, cy)
    c.rotate(rot)
    for (let i = 0; i < n; i += 1) {
      c.beginPath()
      c.moveTo(0, 0)
      c.arc(0, 0, R, i * seg0, (i + 1) * seg0)
      c.closePath()
      fill(c, done && i === 0 ? shade(cols[i % cols.length], -0.08) : cols[i % cols.length])
      c.save()
      c.rotate((i + 0.5) * seg0)
      text(s, items[i] ?? '', R * 0.6, 0.5, { size: n > 6 ? 11 : 13, font: F.hei, weight: 900, fill: INK, maxW: R * 0.5 })
      c.restore()
    }
    c.restore()
    if (done) {
      c.save()
      c.beginPath()
      c.moveTo(0, cy)
      c.arc(0, cy, R, -PI / 2 - seg0 / 2, -PI / 2 + seg0 / 2)
      c.closePath()
      K.glow(s, 'rgba(255,255,255,0.9)', 8)
      stroke(c, '#FFFFFF', 4)
      c.restore()
    }
    K.circ(c, 0, cy, 14)
    fill(c, K.rg(c, -4, cy - 4, 1, 15, '#FFFFFF', '#E9E4F0'))
    K.circ(c, 0, cy, 14)
    stroke(c, INK, 2)
    const pin = (): void => K.poly(c, [-12, cy - R - 14, 12, cy - R - 14, 0, cy - R + 10])
    cut(s, pin, { w: 3, blur: 5, oy: 2 })
    pin()
    fill(c, '#FF5A7A')
    c.restore()
    text(s, s.str('text', '今天吃什么？'), 0, -92, { size: 22, font: F.kai, weight: 700, fill: INK, st: [['#FFFFFF', 7]], sh: ['rgba(0,0,0,0.25)', 5, 2], maxW: 200 })
    const re = s.still ? 1 : ease.back(seg(t, T1, T1 + 0.3), 2.4)
    if (re > 0) {
      c.save()
      K.scaleAt(c, 0, 104, Math.max(0.001, re))
      const pill = (): void => rrc(c, 0, 104, 136, 32, 16)
      cut(s, pill, { w: 3.5, blur: 6, oy: 2 })
      pill()
      fill(c, lg(c, 0, 88, 0, 120, '#FF8FB1', '#FF6F91'))
      text(s, `${s.str('text2', '就吃')}${items[0] ?? ''}！`, 0, 104.5, { size: 16, font: F.hei, weight: 900, fill: '#FFFFFF', maxW: 120 })
      c.restore()
    }
  }
})

add({
  id: 'pk-vlog-unbox',
  name: '开箱',
  box: [210, 210],
  at: [0.5, 0.3],
  kw: '开箱 拆快递 快递 新品 好物 收货 拆箱 unboxing',
  note: '快递纸箱抖两下，两片盖子「啪」地向外翻开，一张「新到好物」卡从箱子里蹦出来，周围炸开小星星',
  params: [pText('text', '弹出卡片', '新到好物'), pText('text2', '箱子上的字', '开箱啦')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const e = ease.back(s.in(0.3), 1.8)
    const shake = s.still ? 0 : t > 0.25 && t < 0.6 ? Math.sin(t * 70) * 0.05 : 0
    const open = s.still ? 1 : ease.back(seg(t, 0.6, 0.85), 1.6)
    const pop = s.still ? 1 : ease.back(seg(t, 0.75, 1.1), 2)
    const top = 0
    c.save()
    K.scaleAt(c, 0, 70, Math.max(0.001, e))
    K.rotAt(c, 0, 70, shake)
    if (pop > 0) {
      c.save()
      c.translate(0, top + 10 - pop * 74)
      c.rotate((1 - pop) * 0.3 - 0.06)
      const card = (): void => rrc(c, 0, 0, 96, 60, 10)
      cut(s, card, { w: 3.5, blur: 6, oy: 3 })
      card()
      fill(c, lg(c, 0, -30, 0, 30, '#FFFFFF', CREAM))
      K.heart(c, -26, -2, 11)
      fill(c, PINK)
      text(s, s.str('text', '新到好物'), 14, 1, { size: 15, font: F.kai, weight: 700, fill: INK, maxW: 56 })
      c.restore()
    }
    // 两片盖子：先从合着（平躺，看不见）立起来，再向外倒下去
    for (const d of [-1, 1]) {
      const rise = c01(open * 2)
      const fall = c01(open * 2 - 1)
      if (rise <= 0.01) continue
      c.save()
      c.translate(d * 60, top)
      c.scale(d, 1)
      c.rotate(fall * 2.4)
      K.poly(c, [0, 0, -58, 0, -52, -26 * rise, 0, -26 * rise])
      fill(c, lg(c, 0, -26, 0, 0, '#E2B47A', '#C98F52'))
      c.restore()
    }
    const front = (): void => rr(c, -60, top, 120, 76, 4)
    cut(s, front, { w: 4 })
    front()
    fill(c, lg(c, 0, top, 0, top + 76, '#D9A566', '#B98048'))
    rr(c, -14, top, 28, 76, 1)
    fill(c, 'rgba(255,240,200,0.45)')
    text(s, s.str('text2', '开箱啦'), 0, top + 46, { size: 18, font: F.kai, weight: 700, fill: '#5A3A1E', maxW: 100 })
    K.poly(c, [-60, top, 60, top, 54, top + 8, -54, top + 8])
    fill(c, 'rgba(90,58,30,0.35)')
    c.restore()
    if (!s.still) K.sparks(s, { n: 12, y: -40, t0: 0.85, dur: 0.7, r0: 40, r1: 96, size: 3.4, colors: [PINK, BUTTER, MINT, '#FFFFFF'], kind: 'star', seed: 21 })
    else {
      K.twinkle(s, -70, -60, 7, BUTTER, 1, 0)
      K.twinkle(s, 72, -40, 6, '#FFFFFF', 1, 0.4)
    }
  }
})

add({
  id: 'pk-vlog-goodthing',
  name: '好物分享',
  box: [210, 200],
  at: [0.78, 0.28],
  kw: '好物 好物分享 推荐 种草 安利 宝藏 必买 分享',
  note: '爱心形状的吊牌挂在细绳上来回摆，牌面写「好物分享」，旁边三颗小星星依次闪亮，底下一行「真心推荐」',
  params: [pText('text', '吊牌字', '好物分享'), pText('text2', '小字', '真心推荐'), pColor('accent', '吊牌色', PINK)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', PINK)
    const tt = Math.max(0, t - 0.2)
    const sw = s.still ? 0.04 : 0.4 * Math.exp(-1.4 * tt) * Math.cos(tt * TAU * 1.1) + 0.03 * Math.sin(t * 1.5)
    const fe = s.still ? 1 : ease.out3(seg(t, 0, 0.3))
    const py = -96
    c.save()
    c.globalAlpha *= fe
    c.translate(0, (1 - fe) * -30)
    K.rotAt(c, 0, py, sw)
    c.beginPath()
    c.moveTo(0, py)
    c.lineTo(0, py + 34)
    stroke(c, '#FFFFFF', 1.6)
    K.circ(c, 0, py, 3)
    fill(c, '#FFFFFF')
    const hp = (): void => K.heart(c, 0, py + 92, 62)
    cut(s, hp, { w: 4.5 })
    hp()
    fill(c, K.rg(c, -18, py + 72, 4, 80, shade(col, 0.45), col, shade(col, -0.15)))
    K.gloss(s, hp, py + 30, py + 80, 0.35)
    K.circ(c, 0, py + 44, 5)
    fill(c, '#FFFFFF')
    K.circ(c, 0, py + 44, 5)
    stroke(c, rgba(INK, 0.3), 1)
    text(s, s.str('text', '好物分享'), 0, py + 92, { size: 24, font: F.kai, weight: 700, fill: '#FFFFFF', st: [[shade(col, -0.45), 5]], maxW: 110 })
    c.restore()
    for (const [x, y, r, at] of [
      [-80, -30, 9, 0.5],
      [82, -10, 7, 0.65],
      [70, -58, 5.5, 0.8]
    ] as Array<[number, number, number, number]>) {
      const u = s.still ? 1 : ease.back(seg(t, at, at + 0.25), 2.4)
      if (u <= 0) continue
      c.save()
      K.scaleAt(c, x, y, Math.max(0.001, u) * (s.still ? 1 : 0.85 + 0.15 * Math.sin(t * 5 + x)))
      K.softStar(c, x, y, r, r * 0.45, 5)
      fill(c, BUTTER)
      K.softStar(c, x, y, r, r * 0.45, 5)
      stroke(c, '#FFFFFF', 1.6)
      c.restore()
    }
    const le = s.still ? 1 : ease.out3(seg(t, 0.7, 1.0))
    if (le > 0) {
      c.save()
      c.globalAlpha *= le
      hand(s, s.str('text2', '真心推荐'), 0, 86, 18, col)
      c.restore()
    }
  }
})

add({
  id: 'pk-vlog-player',
  name: '今日 BGM',
  box: [240, 110],
  at: [0.5, 0.82],
  kw: '音乐 BGM 播放器 歌曲 背景音乐 歌名 正在播放 分享歌',
  note: '迷你播放器卡片：封面唱片一直转，歌名和歌手，进度条往前走、播放键一跳一跳，右边一组跟着节拍跳的频谱',
  params: [pText('text', '歌名', '晴天'), pText('text2', '歌手', '周杰伦'), pColor('accent', '主色', LAV)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', LAV)
    const e = ease.out3(s.in(0.35))
    c.save()
    c.globalAlpha *= e
    c.translate(0, (1 - e) * 20)
    const card = (): void => rrc(c, 0, 0, 228, 92, 22)
    cut(s, card, { w: 4 })
    card()
    fill(c, lg(c, -114, -46, 114, 46, '#FFFFFF', shade(col, 0.55)))
    const rx = -82
    c.save()
    c.translate(rx, 0)
    c.rotate(s.still ? 0 : t * 1.6)
    K.circ(c, 0, 0, 32)
    fill(c, K.rg(c, 0, 0, 4, 32, '#3A3340', '#1B1720'))
    c.strokeStyle = 'rgba(255,255,255,0.12)'
    c.lineWidth = 1
    for (const r of [14, 20, 26]) {
      c.beginPath()
      c.arc(0, 0, r, 0, TAU)
      c.stroke()
    }
    K.circ(c, 0, 0, 11)
    fill(c, lg(c, -11, -11, 11, 11, PINK, col))
    K.circ(c, 0, 0, 2.6)
    fill(c, '#FFFFFF')
    c.beginPath()
    c.arc(0, 0, 24, -PI * 0.8, -PI * 0.55)
    stroke(c, 'rgba(255,255,255,0.4)', 2)
    c.restore()
    text(s, s.str('text', '晴天'), -40, -18, { size: 17, font: F.hei, weight: 900, fill: INK, align: 'left', maxW: 96 })
    text(s, s.str('text2', '周杰伦'), -40, 2, { size: 11, font: F.hei, weight: 600, fill: 'rgba(58,51,64,0.6)', align: 'left', maxW: 96 })
    const prog = s.still ? 0.42 : c01(0.1 + s.rt / Math.max(1, s.d) * 0.8)
    rr(c, -40, 20, 100, 4, 2)
    fill(c, 'rgba(58,51,64,0.15)')
    rr(c, -40, 20, 100 * prog, 4, 2)
    fill(c, shade(col, -0.25))
    K.circ(c, -40 + 100 * prog, 22, 4.5)
    fill(c, shade(col, -0.35))
    const beat = s.still ? 0 : Math.max(0, Math.sin(t * TAU * 1.8)) ** 4
    K.circ(c, 82, -14, 14 + beat * 1.5)
    fill(c, shade(col, -0.3))
    rr(c, 77, -21, 3.6, 14, 1.4)
    fill(c, '#FFFFFF')
    rr(c, 84, -21, 3.6, 14, 1.4)
    fill(c, '#FFFFFF')
    for (let i = 0; i < 7; i += 1) {
      const v = s.still ? 0.3 + 0.6 * Math.abs(Math.sin(i * 1.3)) : 0.2 + 0.8 * Math.abs(K.noise(t * 4 + i * 0.6, 3))
      const h = 4 + 20 * v
      rr(c, 66 + i * 5, 34 - h, 3.2, h, 1.6)
      fill(c, [PINK, col, MINT][i % 3])
    }
    c.restore()
  }
})

/** 表情脸：mood 0 低落 / 1 一般 / 2 开心 */
function face(s: S, x: number, y: number, r: number, mood: number, col: string): void {
  const c = s.c
  K.circ(c, x, y, r)
  fill(c, K.rg(c, x - r * 0.3, y - r * 0.3, 1, r, shade(col, 0.4), col))
  K.circ(c, x, y, r)
  stroke(c, INK, 2)
  const ey = y - r * 0.12
  for (const d of [-1, 1]) {
    if (mood === 2) {
      c.beginPath()
      c.arc(x + d * r * 0.34, ey + 2, r * 0.16, PI * 1.1, PI * 1.9)
      stroke(c, INK, 2.2)
    } else {
      K.circ(c, x + d * r * 0.34, ey, r * 0.09)
      fill(c, INK)
    }
  }
  c.beginPath()
  if (mood === 0) c.arc(x, y + r * 0.5, r * 0.26, PI * 1.15, PI * 1.85)
  else if (mood === 1) {
    c.moveTo(x - r * 0.24, y + r * 0.34)
    c.lineTo(x + r * 0.24, y + r * 0.34)
  } else c.arc(x, y + r * 0.16, r * 0.32, 0.12 * PI, 0.88 * PI)
  stroke(c, INK, 2.2)
  if (mood === 2) {
    for (const d of [-1, 1]) {
      K.ell(c, x + d * r * 0.58, y + r * 0.22, r * 0.16, r * 0.1)
      fill(c, 'rgba(255,110,120,0.55)')
    }
  }
  if (mood === 0) {
    c.beginPath()
    c.moveTo(x + r * 0.42, ey + r * 0.12)
    c.quadraticCurveTo(x + r * 0.5, ey + r * 0.4, x + r * 0.42, ey + r * 0.45)
    c.quadraticCurveTo(x + r * 0.34, ey + r * 0.4, x + r * 0.42, ey + r * 0.12)
    fill(c, '#7CCBFF')
  }
}

add({
  id: 'pk-vlog-mood',
  name: '今日心情',
  box: [230, 140],
  at: [0.5, 0.2],
  kw: '心情 今日心情 情绪 开心 emo 状态 打分 选择',
  note: '三张小脸（低落 / 一般 / 开心）排成一排，选择框从左边滑过去停在「开心」上，那张脸放大、脸颊红起来；下方写着选中的心情',
  params: [pText('text', '标题', '今日心情'), pText('text2', '选中的心情', '超开心'), pColor('accent', '选择框色', PINK)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', PINK)
    const e = ease.out3(s.in(0.35))
    const xs = [-64, 0, 64]
    const cy = 4
    const u = s.still ? 1 : K.keys(t, [[0.4, 0], [0.7, 1], [0.95, 2.18], [1.15, 2]], (k) => ease.io2(k)) / 2
    const sel = K.lerp(xs[0], xs[2], u)
    c.save()
    c.globalAlpha *= e
    paperCard(s, -110, -58, 220, 112, 22)
    text(s, s.str('text', '今日心情'), 0, -38, { size: 15, font: F.kai, weight: 700, fill: INK, maxW: 160 })
    rrc(c, sel, cy, 54, 54, 16)
    fill(c, rgba(col, 0.25))
    rrc(c, sel, cy, 54, 54, 16)
    stroke(c, col, 3)
    const cols = ['#B9C4E8', BUTTER, '#FFC9A8']
    xs.forEach((x, i) => {
      const near = Math.max(0, 1 - Math.abs(sel - x) / 64)
      const chosen = i === 2 && (s.still || t > 1.1)
      c.save()
      K.scaleAt(c, x, cy, 1 + near * 0.12 + (chosen ? 0.06 * (s.still ? 1 : Math.abs(Math.sin(t * 4))) : 0))
      face(s, x, cy, 20, i, cols[i])
      c.restore()
    })
    const le = s.still ? 1 : ease.back(seg(t, 1.1, 1.4), 2)
    if (le > 0) {
      c.save()
      K.scaleAt(c, 64, 46, Math.max(0.001, le))
      const tag = (): void => rrc(c, 64, 46, 66, 22, 11)
      tag()
      fill(c, col)
      text(s, s.str('text2', '超开心'), 64, 46.5, { size: 12, font: F.hei, weight: 900, fill: '#FFFFFF', maxW: 58 })
      c.restore()
    }
    c.restore()
  }
})

/** 脚印（脚跟在下、脚尖朝 -y） */
function foot(c: CanvasRenderingContext2D, col: string): void {
  c.beginPath()
  c.ellipse(0, 0, 7.5, 12, 0, 0, TAU)
  fill(c, col)
  for (const [x, y, r] of [
    [-6, -15, 2.8],
    [-1.6, -17.5, 2.6],
    [2.6, -17, 2.4],
    [6, -14.5, 2.2],
    [8.2, -10.5, 2]
  ]) {
    K.circ(c, x, y, r)
    fill(c, col)
  }
}

add({
  id: 'pk-vlog-followme',
  name: '跟我一起',
  box: [240, 160],
  at: [0.5, 0.3],
  kw: '跟我一起 出发 走 脚印 带你去 一起逛 跟随 follow me',
  note: '一串小脚印沿弧线一左一右地踩出来（踩下去一弹、旧的慢慢淡掉），走到头冒出手写「跟我一起 →」',
  params: [pText('text', '文字', '跟我一起 →'), pColor('accent', '脚印色', '#FFFFFF')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', '#FFFFFF')
    const path = K.bez([-104, 60], [-60, -10], [10, 70], [70, 4], 40)
    const n = 8
    for (let i = 0; i < n; i += 1) {
      const at = 0.15 + i * 0.16
      const u = s.still ? 1 : seg(t, at, at + 0.15)
      if (u <= 0) continue
      const age = s.still ? 0 : Math.max(0, t - at - 1.8)
      const p = K.along(path, (i + 0.5) / n)
      const side = i % 2 ? 1 : -1
      c.save()
      c.globalAlpha *= c01(1 - age / 0.8) * (0.6 + 0.4 * (i / n))
      c.translate(p.x + Math.cos(p.a + PI / 2) * side * 9, p.y + Math.sin(p.a + PI / 2) * side * 9)
      c.rotate(p.a + PI / 2)
      c.scale(side < 0 ? -1 : 1, 1)
      c.scale(K.popScale(u, 0.3, 2.4), K.popScale(u, 0.3, 2.4))
      // 深色描边垫底（往外扩一圈），白脚印在亮底和暗底上都看得清
      c.save()
      c.scale(1.18, 1.12)
      foot(c, rgba(INK, 0.85))
      c.restore()
      foot(c, col)
      c.restore()
    }
    const te = s.still ? 1 : ease.back(seg(t, 1.35, 1.65), 2)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 40, -46, Math.max(0.001, te))
      c.translate(40, -46)
      c.rotate(K.rad(-6))
      hand(s, s.str('text', '跟我一起 →'), 0, 0, 30, PINK)
      c.restore()
    }
  }
})

/** 一张小照片：画面按 kind 画（0 海边 / 1 花 / 2 咖啡） */
function snap(s: S, kind: number, w: number, h: number): void {
  const c = s.c
  rr(c, -w / 2, -h / 2, w, h, 3)
  drop(s, 0.3, 8, 3)
  fill(c, '#FFFFFF')
  noShadow(c)
  const pw = w - 12
  const ph = h - 26
  const px = -pw / 2
  const py = -h / 2 + 6
  c.save()
  rr(c, px, py, pw, ph, 1)
  c.clip()
  if (kind === 0) {
    c.fillStyle = lg(c, 0, py, 0, py + ph, '#9ADCF6', '#E8F7FF')
    c.fillRect(px, py, pw, ph)
    c.fillStyle = '#4FB8C9'
    c.fillRect(px, py + ph * 0.6, pw, ph)
    K.circ(c, px + pw * 0.7, py + ph * 0.3, 8)
    fill(c, '#FFF3B8')
  } else if (kind === 1) {
    c.fillStyle = lg(c, 0, py, 0, py + ph, '#FFE3EC', '#FFC9D9')
    c.fillRect(px, py, pw, ph)
    for (let k = 0; k < 6; k += 1) {
      const a = (k / 6) * TAU
      K.ell(c, Math.cos(a) * 10, py + ph / 2 + Math.sin(a) * 10, 8, 5, a)
      fill(c, '#FF8FB1')
    }
    K.circ(c, 0, py + ph / 2, 6)
    fill(c, BUTTER)
  } else {
    c.fillStyle = lg(c, 0, py, 0, py + ph, '#F6E3C8', '#E8C9A0')
    c.fillRect(px, py, pw, ph)
    K.circ(c, 0, py + ph / 2, 16)
    fill(c, '#FFFFFF')
    K.circ(c, 0, py + ph / 2, 12)
    fill(c, '#B98352')
    K.heart(c, 0, py + ph / 2, 5)
    fill(c, '#FBEBD6')
  }
  c.restore()
}

add({
  id: 'pk-vlog-moments',
  name: '生活碎片',
  box: [240, 190],
  at: [0.5, 0.3],
  kw: '生活碎片 日常 照片 回忆 记录 碎片 plog 合集',
  note: '一叠小照片先摞在一起，然后像扇子一样向两边展开（海边、花、咖啡），各自轻轻晃；下面手写「生活碎片」',
  params: [pText('text', '文字', '生活碎片'), pColor('accent', '胶带色', BUTTER)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', BUTTER)
    const e = ease.back(s.in(0.3), 1.8)
    const fan = s.still ? 1 : ease.back(seg(t, 0.4, 0.9), 1.4)
    const specs: Array<[number, number, number]> = [
      [-1, 0, 1],
      [1, 2, 2],
      [0, 1, 0]
    ]
    c.save()
    K.scaleAt(c, 0, 0, Math.max(0.001, e))
    for (const [d, kind, seed] of specs) {
      const wob = s.still ? 0 : Math.sin(t * 1.7 + seed) * 0.03
      c.save()
      c.translate(d * 62 * fan, Math.abs(d) * 8 * fan - 6)
      c.rotate(d * 0.22 * fan + wob + (d === 0 ? -0.04 : 0))
      snap(s, kind, 84, 104)
      if (d === 0) tape(s, 0, -52, 44, 14, K.rad(-6), col, 'stripe')
      c.restore()
    }
    c.restore()
    const te = s.still ? 1 : ease.out3(seg(t, 0.8, 1.1))
    if (te > 0) {
      c.save()
      c.globalAlpha *= te
      hand(s, s.str('text', '生活碎片'), 0, 80, 24, '#FF8A5C')
      c.restore()
    }
  }
})

add({
  id: 'pk-vlog-socialbattery',
  name: '社交电量',
  box: [230, 140],
  at: [0.5, 0.2],
  kw: '社交电量 没电了 社恐 累了 电量 i人 不想说话 疲惫',
  note: '横放的大电池从满格开始一格一格掉电，颜色从绿变黄变红，电池上的小脸从开心变成生无可恋；旁边「社交电量 10%」',
  params: [pText('text', '标题', '社交电量'), pText('num', '剩余电量', '10%')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const e = ease.back(s.in(0.35), 1.6)
    const target = c01((Number.parseFloat(s.str('num', '10%')) || 0) / 100)
    const lvl = s.still ? target : K.lerp(1, target, ease.io2(seg(t, 0.4, 1.6)))
    const col = lvl > 0.6 ? '#34C759' : lvl > 0.3 ? '#FFC21A' : '#FF453A'
    const W = 150
    const H = 72
    const bx = -20
    c.save()
    K.scaleAt(c, bx, 0, Math.max(0.001, e))
    const body = (): void => rrc(c, bx, 0, W, H, 18)
    cut(s, body, { w: 4.5 })
    body()
    fill(c, '#2A2B33')
    rr(c, bx + W / 2 - 2, -14, 12, 28, 5)
    fill(c, '#2A2B33')
    c.save()
    rrc(c, bx, 0, W - 14, H - 14, 12)
    c.clip()
    c.fillStyle = lg(c, 0, -H / 2, 0, H / 2, shade(col, 0.25), col)
    c.fillRect(bx - (W - 14) / 2, -H / 2, (W - 14) * lvl, H)
    c.restore()
    const mood = lvl > 0.6 ? 2 : lvl > 0.3 ? 1 : 0
    const fx = bx
    for (const d of [-1, 1]) {
      if (mood === 0) {
        c.beginPath()
        c.moveTo(fx + d * 18 - 5, -10)
        c.lineTo(fx + d * 18 + 5, -2)
        c.moveTo(fx + d * 18 + 5, -10)
        c.lineTo(fx + d * 18 - 5, -2)
        stroke(c, '#FFFFFF', 2.6)
      } else {
        K.circ(c, fx + d * 18, -6, 4)
        fill(c, '#FFFFFF')
      }
    }
    c.beginPath()
    if (mood === 2) c.arc(fx, 4, 10, 0.1 * PI, 0.9 * PI)
    else if (mood === 1) {
      c.moveTo(fx - 9, 12)
      c.lineTo(fx + 9, 12)
    } else {
      c.moveTo(fx - 10, 16)
      for (let i = 1; i <= 6; i += 1) c.lineTo(fx - 10 + i * (20 / 6), 16 + (i % 2 ? -4 : 0))
    }
    stroke(c, '#FFFFFF', 2.6)
    c.restore()
    const te = s.still ? 1 : ease.out3(seg(t, 0.2, 0.5))
    if (te > 0) {
      c.save()
      c.globalAlpha *= te
      text(s, s.str('text', '社交电量'), bx, -56, { size: 18, font: F.kai, weight: 700, fill: INK, st: [['#FFFFFF', 6]], maxW: 150 })
      c.restore()
    }
    const pct = s.still ? s.str('num', '10%') : `${Math.round(lvl * 100)}%`
    const pe = s.still ? 1 : ease.back(seg(t, 0.3, 0.6), 2)
    if (pe > 0) {
      c.save()
      K.scaleAt(c, 88, 0, Math.max(0.001, pe))
      const bubble = (): void => K.circ(c, 88, 0, 26)
      cut(s, bubble, { w: 3.5, blur: 6, oy: 2 })
      bubble()
      fill(c, col)
      text(s, pct, 88, 1, { size: 15, font: F.cond, weight: 700, fill: '#FFFFFF', maxW: 44 })
      c.restore()
    }
  }
})

add({
  id: 'pk-vlog-checkin',
  name: '打卡第 7 天',
  box: [240, 130],
  at: [0.5, 0.2],
  kw: '打卡 坚持 第几天 自律 连续 签到 习惯 day',
  note: '一排七个小圆圈从左到右依次盖上爱心章，第七个是一颗会发光的大星星；上方「打卡第 7 天」',
  params: [pText('text', '标题', '打卡第 7 天'), pText('text2', '底部小字', 'keep going'), pColor('accent', '爱心色', PINK)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', PINK)
    const e = ease.out3(s.in(0.3))
    c.save()
    c.globalAlpha *= e
    paperCard(s, -112, -52, 224, 104, 20)
    text(s, s.str('text', '打卡第 7 天'), 0, -30, { size: 19, font: F.kai, weight: 700, fill: INK, maxW: 190 })
    const days = ['一', '二', '三', '四', '五', '六', '日']
    days.forEach((d, i) => {
      const x = -84 + i * 28
      const y = 6
      const at = 0.35 + i * 0.13
      const u = s.still ? 1 : seg(t, at, at + 0.2)
      K.circ(c, x, y, 11.5)
      stroke(c, rgba(INK, 0.25), 1.6)
      text(s, d, x, y + 24, { size: 9, font: F.hei, weight: 700, fill: 'rgba(58,51,64,0.5)' })
      if (u <= 0) return
      c.save()
      K.scaleAt(c, x, y, K.lerp(1.8, 1, ease.out3(u)))
      c.globalAlpha *= c01(u * 2)
      if (i === 6) {
        K.glow(s, rgba(BUTTER, 0.9), 10)
        K.softStar(c, x, y, 15, 7, 5)
        fill(c, lg(c, 0, y - 15, 0, y + 15, '#FFF6C8', '#FFC94A'))
      } else {
        K.heart(c, x, y + 1, 9.5)
        fill(c, col)
      }
      c.restore()
    })
    text(s, s.str('text2', 'keep going'), 72, 40, { size: 11, font: F.hand, weight: 700, fill: '#B07A9A', maxW: 70 })
    c.restore()
  }
})

add({
  id: 'pk-vlog-hello',
  name: 'Hello',
  box: [240, 120],
  at: [0.5, 0.2],
  kw: 'hello 你好 嗨 打招呼 开场 hi 欢迎 问候',
  note: '马卡龙色的泡泡字「Hello」一个字母一个字母弹出来，然后像波浪一样轮流上下跳，旁边画着三道招手的弧线',
  params: [pText('text', '文字', 'Hello')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const str = s.str('text', 'Hello')
    const cols = [PINK, BUTTER, MINT, LAV, PEACH, '#A8E0FF']
    K.chars(s, str, -6, 6, { size: 58, font: F.black, weight: 900, fill: '#FFFFFF', st: [[INK, 16], ['#FFFFFF', 9]], sh: ['rgba(0,0,0,0.3)', 8, 4], maxW: 200 }, (i, n) => {
      const u = s.still ? 1 : seg(t, 0.1 + i * 0.08, 0.38 + i * 0.08)
      if (u <= 0) return null
      const wave = s.still ? 0 : Math.max(0, Math.sin((t * 1.3 - i / n) * TAU)) * -8 * c01((t - 0.8) / 0.3)
      return { sc: K.popScale(u, 0.2, 2.6), y: wave, r: (i % 2 ? 1 : -1) * 0.06, fill: cols[i % cols.length] }
    })
    const we = s.still ? 1 : seg(t, 0.6, 0.9)
    if (we > 0) {
      const wv = s.still ? 0 : Math.sin(t * TAU * 1.6) * 0.15
      c.save()
      c.translate(100, -28)
      c.rotate(wv)
      c.globalAlpha *= we
      for (const [r, a] of [
        [14, 0],
        [24, 0.12],
        [34, 0.24]
      ]) {
        c.beginPath()
        c.arc(0, 0, r, -PI * 0.55 + a, -PI * 0.15 + a)
        stroke(c, '#FFFFFF', 3.4)
      }
      c.restore()
    }
  }
})

add({
  id: 'pk-vlog-timeskip',
  name: '三小时后',
  box: [240, 160],
  at: [0.5, 0.4],
  kw: '三小时后 时间流逝 过了很久 后来 转场 一段时间后 time skip',
  note: '经典的「时间跳转」字卡：钟面指针疯狂打转、外面一圈速度弧线，旁边「三小时后…」逐字蹦出来，省略号一个个点上',
  params: [pText('text', '文字', '三小时后'), pText('text2', '英文小字', 'THREE HOURS LATER')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const e = ease.back(s.in(0.3), 2)
    const spin = s.still ? 1.3 : t * TAU * 3.2
    const cx = -74
    c.save()
    K.scaleAt(c, cx, 0, Math.max(0.001, e))
    if (!s.still) {
      c.save()
      c.globalAlpha *= 0.8
      for (let k = 0; k < 3; k += 1) {
        c.beginPath()
        c.arc(cx, 0, 50 + k * 8, spin * 0.5 + k, spin * 0.5 + k + 1.2)
        stroke(c, '#FFFFFF', 3 - k * 0.6)
      }
      c.restore()
    }
    const face0 = (): void => K.circ(c, cx, 0, 42)
    cut(s, face0, { w: 4.5 })
    face0()
    fill(c, K.rg(c, cx - 10, -12, 3, 44, '#FFFFFF', '#FFF3D8', '#F1D9A8'))
    K.circ(c, cx, 0, 36)
    stroke(c, '#FF8A5C', 3)
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * TAU
      K.circ(c, cx + Math.cos(a) * 29, Math.sin(a) * 29, i % 3 === 0 ? 2.4 : 1.2)
      fill(c, INK)
    }
    for (const [a, len, w] of [
      [spin / 12, 16, 4],
      [spin, 26, 2.6]
    ] as Array<[number, number, number]>) {
      c.beginPath()
      c.moveTo(cx, 0)
      c.lineTo(cx + Math.sin(a) * len, -Math.cos(a) * len)
      stroke(c, INK, w)
    }
    K.circ(c, cx, 0, 3.4)
    fill(c, '#FF8A5C')
    c.restore()
    const str = s.str('text', '三小时后')
    const n = [...str].length
    K.chars(s, str, 34, -8, { size: 38, font: F.fun, weight: 900, fill: lg(c, 0, -19, 0, 19, '#FFF27A', '#FFC21A'), st: [[INK, 10], ['#7A3A9A', 5]], sh: ['rgba(0,0,0,0.35)', 8, 4], maxW: 150 }, (i) => {
      const u = s.still ? 1 : seg(t, 0.2 + i * 0.1, 0.42 + i * 0.1)
      if (u <= 0) return null
      return { sc: K.popScale(u, 0.2, 2.6), r: (i % 2 ? 1 : -1) * 0.07 }
    })
    const w = Math.min(150, K.measure(s, str, 38, F.fun, 900))
    for (let k = 0; k < 3; k += 1) {
      const at = 0.2 + n * 0.1 + 0.15 + k * 0.15
      if (!s.still && t < at) continue
      K.circ(c, 34 + w / 2 + 8 + k * 9, 6, 3.4)
      fill(c, '#FFFFFF')
    }
    const se = s.still ? 1 : ease.out3(seg(t, 0.7, 1.0))
    text(s, s.str('text2', 'THREE HOURS LATER'), 34, 26, { size: 10, font: F.black, weight: 900, fill: '#FFFFFF', st: [[INK, 3.6]], sp: 1.5, alpha: se, maxW: 150 })
  }
})

add({
  id: 'pk-vlog-rain',
  name: '下雨天',
  box: [200, 210],
  at: [0.78, 0.26],
  kw: '下雨 雨天 阴天 天气 雨 心情 下雨天 宅家',
  note: '打瞌睡的小雨云一直往下掉雨点，落地溅开一圈圈小水花；云下撑着一把小伞；旁边手写「下雨天」',
  params: [pText('text', '文字', '下雨天'), pColor('accent', '雨伞色', PINK)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', PINK)
    const e = ease.back(s.in(0.35), 1.6)
    const bob = s.still ? 0 : Math.sin(t * 1.6) * 3
    const gy = 70
    c.save()
    c.globalAlpha *= c01(e * 2)
    for (let i = 0; i < 12; i += 1) {
      const x = -60 + (i % 6) * 24 + (i > 5 ? 12 : 0)
      const life = 0.7 + K.rnd(i, 3) * 0.2
      const ph = s.still ? K.rnd(i, 4) : ((t / life + K.rnd(i, 4)) % 1)
      const y = -20 + ph * (gy + 20)
      if (Math.abs(x - 34) < 26 && y > 6) continue
      c.save()
      c.globalAlpha *= ph > 0.9 ? (1 - ph) / 0.1 : 1
      c.beginPath()
      c.moveTo(x, y)
      c.quadraticCurveTo(x - 3.6, y + 6, x, y + 9)
      c.quadraticCurveTo(x + 3.6, y + 6, x, y)
      fill(c, '#9FD8FF')
      c.restore()
      if (ph > 0.85) {
        const k = (ph - 0.85) / 0.15
        c.save()
        c.globalAlpha *= 1 - k
        K.ell(c, x, gy + 6, 4 + k * 10, 1.5 + k * 3)
        stroke(c, '#CFEFFF', 1.4)
        c.restore()
      }
    }
    c.restore()
    c.save()
    K.scaleAt(c, 0, -40, Math.max(0.001, e))
    c.translate(0, bob)
    const cl = (): void => K.cloud(c, -6, -46, 150, 66)
    cut(s, cl, { w: 4 })
    cl()
    fill(c, lg(c, 0, -80, 0, -14, '#E8ECF6', '#B9C3DA'))
    for (const d of [-1, 1]) {
      c.beginPath()
      c.arc(-6 + d * 16, -44, 5, 0.1 * PI, 0.9 * PI)
      stroke(c, INK, 2.2)
    }
    K.ell(c, -6, -32, 4, 2.6)
    fill(c, INK)
    c.restore()
    c.save()
    c.translate(34, 40)
    c.rotate(0.12)
    c.beginPath()
    c.moveTo(0, -20)
    c.lineTo(0, 22)
    c.quadraticCurveTo(0, 30, -7, 28)
    stroke(c, '#5A4A60', 3)
    const um = (): void => {
      c.beginPath()
      c.moveTo(-30, -18)
      c.quadraticCurveTo(0, -56, 30, -18)
      c.quadraticCurveTo(22, -24, 15, -18)
      c.quadraticCurveTo(7.5, -24, 0, -18)
      c.quadraticCurveTo(-7.5, -24, -15, -18)
      c.quadraticCurveTo(-22, -24, -30, -18)
      c.closePath()
    }
    cut(s, um, { w: 3.5, blur: 6, oy: 2 })
    um()
    fill(c, lg(c, 0, -46, 0, -18, shade(col, 0.3), col))
    c.restore()
    const te = s.still ? 1 : ease.out3(seg(t, 0.5, 0.8))
    if (te > 0) {
      c.save()
      c.globalAlpha *= te
      hand(s, s.str('text', '下雨天'), -42, 52, 24, '#7C9CD8')
      c.restore()
    }
  }
})

/** 购物袋（底边中心在原点） */
function bag(s: S, w: number, h: number, col: string, mark: number): void {
  const c = s.c
  c.beginPath()
  c.arc(0, -h, w * 0.22, PI, 0)
  stroke(c, shade(col, -0.35), 4)
  const body = (): void => K.poly(c, [-w / 2, -h, w / 2, -h, w / 2 + 4, 0, -w / 2 - 4, 0])
  cut(s, body, { w: 3.5, blur: 6, oy: 3 })
  body()
  fill(c, lg(c, -w / 2, 0, w / 2, 0, shade(col, 0.15), col, shade(col, -0.18)))
  K.poly(c, [-w / 2, -h, w / 2, -h, w / 2 + 0.6, -h + 6, -w / 2 - 0.6, -h + 6])
  fill(c, shade(col, -0.2))
  const cy = -h / 2
  if (mark === 0) {
    K.heart(c, 0, cy, w * 0.18)
    fill(c, '#FFFFFF')
  } else if (mark === 1) {
    K.softStar(c, 0, cy, w * 0.2, w * 0.09, 5)
    fill(c, '#FFFFFF')
  } else {
    text(s, '%', 0, cy, { size: w * 0.4, font: F.black, weight: 900, fill: '#FFFFFF' })
  }
}

add({
  id: 'pk-vlog-shopping',
  name: '买买买',
  box: [230, 190],
  at: [0.5, 0.3],
  kw: '买买买 购物 逛街 剁手 shopping 购物袋 双十一 血拼',
  note: '三个彩色购物袋一个接一个掉下来，落地压扁再弹起，摞成一小堆；上面「买买买！」一个字一个字砸下来',
  params: [pText('text', '文字', '买买买！')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const gy = 76
    const specs: Array<[number, number, number, string, number, number]> = [
      [-52, 68, 82, PINK, 0, 0.1],
      [52, 62, 74, MINT, 1, 0.3],
      [0, 76, 96, LAV, 2, 0.5]
    ]
    for (const [x, w, h, col, mark, t0] of specs) {
      const u = s.still ? 1 : seg(t, t0, t0 + 0.35)
      if (u <= 0) continue
      const y = gy - (1 - ease.bounce(u)) * 160
      const land = s.still ? 0 : Math.exp(-Math.pow((t - t0 - 0.13) / 0.05, 2))
      c.save()
      c.translate(x, y)
      c.scale(1 + land * 0.12, 1 - land * 0.14)
      c.rotate((x / 52) * 0.08)
      bag(s, w, h, col, mark)
      c.restore()
    }
    K.chars(s, s.str('text', '买买买！'), 0, -64, { size: 36, font: F.fun, weight: 900, fill: '#FF5A7A', st: [[INK, 10], ['#FFFFFF', 5]], sh: ['rgba(0,0,0,0.3)', 6, 3], maxW: 200 }, (i) => {
      const u = s.still ? 1 : seg(t, 0.8 + i * 0.1, 1.0 + i * 0.1)
      if (u <= 0) return null
      return { sc: K.lerp(1.8, 1, ease.out3(u)), a: c01(u * 3), r: (i % 2 ? 1 : -1) * 0.08 }
    })
  }
})

add({
  id: 'pk-vlog-weekend',
  name: '周末快乐',
  box: [240, 150],
  at: [0.5, 0.2],
  kw: '周末 周末快乐 放假 休息 星期六 weekend 快乐 假日',
  note: '戴墨镜的小太阳弹出来转一圈，「WEEKEND」字母像贴纸一样错落贴上、各自歪一点，最后底下「周末快乐」',
  params: [pText('text', '英文', 'WEEKEND'), pText('text2', '中文', '周末快乐')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const se = s.still ? 1 : ease.back(seg(t, 0, 0.4), 2)
    c.save()
    c.translate(-92, -30)
    c.rotate((1 - se) * -PI + (s.still ? 0 : Math.sin(t * 1.2) * 0.1))
    c.scale(Math.max(0.001, se), Math.max(0.001, se))
    c.fillStyle = '#FFC94A'
    for (let i = 0; i < 8; i += 1) {
      c.save()
      c.rotate((i / 8) * TAU)
      rr(c, -3, -36, 6, 10, 3)
      c.fill()
      c.restore()
    }
    const sun = (): void => K.circ(c, 0, 0, 24)
    cut(s, sun, { w: 3.5, blur: 6, oy: 2 })
    sun()
    fill(c, K.rg(c, -6, -6, 2, 26, '#FFF3B8', '#FFC94A'))
    for (const d of [-1, 1]) {
      rrc(c, d * 8.5, -2, 14, 9, 4)
      fill(c, INK)
    }
    c.beginPath()
    c.arc(0, 6, 7, 0.15 * PI, 0.85 * PI)
    stroke(c, INK, 2)
    c.restore()
    const str = s.str('text', 'WEEKEND')
    const cols = [PINK, MINT, BUTTER, LAV, PEACH, '#A8E0FF', PINK]
    K.chars(s, str, 18, 0, { size: 40, font: F.black, weight: 900, fill: '#FFFFFF', st: [[INK, 10], ['#FFFFFF', 6]], sh: ['rgba(0,0,0,0.3)', 6, 3], maxW: 180 }, (i) => {
      const u = s.still ? 1 : seg(t, 0.3 + i * 0.07, 0.5 + i * 0.07)
      if (u <= 0) return null
      return { sc: K.popScale(u, 0.3, 2.4), r: Math.sin(i * 2.3) * 0.14, y: Math.sin(i * 1.7) * 5, fill: cols[i % cols.length] }
    })
    const te = s.still ? 1 : ease.out3(seg(t, 0.95, 1.25))
    if (te > 0) {
      c.save()
      c.globalAlpha *= te
      hand(s, s.str('text2', '周末快乐'), 18, 44, 22, '#FF8A5C')
      c.restore()
    }
  }
})

add({
  id: 'pk-vlog-notify',
  name: '新消息',
  box: [240, 150],
  at: [0.5, 0.16],
  kw: '消息 通知 提醒 新消息 弹窗 手机 推送 聊天',
  note: '两条毛玻璃通知从上往下依次滑出来、轻轻弹一下，左边圆角应用图标带红点角标，标题和内容都能改',
  params: [pText('text', '标题', '新消息'), pText('text2', '内容', '今天也要开心哦～'), pText('text3', '第二条', '你的快递已送达'), pColor('accent', '图标色', PINK)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', PINK)
    const rows: Array<[number, string, string, string, string]> = [
      [0.15, s.str('text', '新消息'), s.str('text2', '今天也要开心哦～'), col, '刚刚'],
      [0.55, '提醒', s.str('text3', '你的快递已送达'), '#7CC8F0', '1分钟前']
    ]
    rows.forEach(([t0, title, body, ic, when], i) => {
      const u = s.still ? 1 : ease.back(seg(t, t0, t0 + 0.4), 1.6)
      if (u <= 0) return
      const y = -36 + i * 64
      c.save()
      c.globalAlpha *= c01(u * 2)
      c.translate(0, (1 - u) * -50)
      const card = (): void => rrc(c, 0, y, 228, 56, 16)
      drop(s, 0.35, 12, 5)
      card()
      fill(c, 'rgba(250,250,252,0.88)')
      noShadow(c)
      card()
      stroke(c, 'rgba(255,255,255,0.9)', 1.2)
      const icon = (): void => rrc(c, -90, y, 36, 36, 10)
      icon()
      fill(c, lg(c, -108, y - 18, -72, y + 18, shade(ic, 0.3), ic))
      K.heart(c, -90, y, 9)
      fill(c, '#FFFFFF')
      K.circ(c, -74, y - 16, 6.5)
      fill(c, '#FF3B30')
      text(s, '1', -74, y - 15.5, { size: 8, font: F.en, weight: 800, fill: '#FFFFFF' })
      text(s, title, -62, y - 10, { size: 13, font: F.hei, weight: 900, fill: INK, align: 'left', maxW: 110 })
      text(s, when, 104, y - 10, { size: 9, font: F.hei, weight: 600, fill: 'rgba(58,51,64,0.45)', align: 'right' })
      text(s, body, -62, y + 9, { size: 12, font: F.hei, weight: 600, fill: 'rgba(58,51,64,0.8)', align: 'left', maxW: 160 })
      c.restore()
    })
  }
})

// ── 静态 ─────────────────────────────────────────────────────────────

add({
  id: 'pk-vlog-tapes',
  name: '胶带组合',
  still: true,
  box: [240, 120],
  at: [0.5, 0.12],
  kw: '胶带 和纸胶带 装饰 手账 拼贴 dear diary 贴纸',
  note: '三条不同花色的和纸胶带交叉贴着，中间压一张小纸签「dear diary」，适合放在画面角落做装饰',
  params: [pText('text', '纸签', 'dear diary')],
  draw: (s) => {
    const c = s.c
    tape(s, -40, -10, 150, 24, K.rad(-12), PEACH, 'stripe')
    tape(s, 30, 14, 150, 22, K.rad(8), MINT, 'dot')
    tape(s, 70, -24, 90, 20, K.rad(-40), LAV, 'plain')
    c.save()
    c.rotate(K.rad(-4))
    paperCard(s, -56, -18, 112, 40, 3)
    text(s, s.str('text', 'dear diary'), 0, 2, { size: 20, font: F.script, weight: 700, fill: INK, maxW: 100 })
    c.restore()
  }
})

add({
  id: 'pk-vlog-todaylabel',
  name: 'today',
  still: true,
  box: [210, 110],
  at: [0.3, 0.14],
  kw: 'today 今天 手写 标题 日常 记录 涂鸦',
  note: '手写体「today」+ 一道波浪下划线和一颗小爱心涂鸦，白色描边压在任何画面上都清楚',
  params: [pText('text', '文字', 'today'), pColor('accent', '颜色', '#FF6F91')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#FF6F91')
    text(s, s.str('text', 'today'), -6, -6, { size: 56, font: F.script, weight: 700, fill: col, st: [['#FFFFFF', 12]], sh: ['rgba(0,0,0,0.3)', 8, 3], maxW: 180 })
    const pts = K.wobble(
      Array.from({ length: 30 }, (_, i) => [-80 + i * 5.4, 34 + Math.sin(i * 0.9) * 4] as Pt),
      0.5,
      3
    )
    K.trim(c, pts, 1)
    stroke(c, '#FFFFFF', 8)
    K.trim(c, pts, 1)
    stroke(c, BUTTER, 4)
    c.save()
    c.translate(88, -30)
    c.rotate(0.3)
    K.heart(c, 0, 0, 12)
    stroke(c, '#FFFFFF', 7)
    K.heart(c, 0, 0, 12)
    fill(c, col)
    c.restore()
  }
})

add({
  id: 'pk-vlog-badge',
  name: 'VLOG 徽标',
  still: true,
  box: [200, 110],
  at: [0.2, 0.1],
  kw: 'vlog 徽标 标志 录制 记录 片头 logo 角标',
  note: '胶囊形的「VLOG」角标：红色录制圆点 + 泡泡字，白色刀模边，放在画面左上角当节目标',
  params: [pText('text', '文字', 'VLOG'), pText('text2', '小字', 'daily'), pColor('accent', '底色', LAV)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', LAV)
    const pill = (): void => rrc(c, 0, 0, 180, 72, 36)
    cut(s, pill, { w: 5 })
    pill()
    fill(c, lg(c, -90, -36, 90, 36, shade(col, 0.3), col, shade(col, -0.1)))
    K.gloss(s, pill, -36, -4, 0.35)
    K.circ(c, -58, 0, 15)
    fill(c, '#FFFFFF')
    K.circ(c, -58, 0, 9.5)
    fill(c, '#FF3B5C')
    text(s, s.str('text', 'VLOG'), 14, -4, { size: 34, font: F.black, weight: 900, fill: '#FFFFFF', st: [[INK, 6]], maxW: 110 })
    text(s, s.str('text2', 'daily'), 40, 22, { size: 13, font: F.script, weight: 700, fill: INK, maxW: 70 })
  }
})

add({
  id: 'pk-vlog-note',
  name: '小确幸',
  still: true,
  box: [180, 150],
  at: [0.78, 0.26],
  kw: '小确幸 幸福 美好 便签 纸条 日常 治愈 记录',
  note: '手撕边的小纸条被一截胶带贴住，楷体「小确幸」配一行小字，右下角一个小太阳涂鸦',
  params: [pText('text', '大字', '小确幸'), pText('text2', '小字', '今天的晚霞很好看')],
  draw: (s) => {
    const c = s.c
    c.rotate(K.rad(-5))
    c.save()
    drop(s, 0.32, 10, 4)
    torn(c, -80, -54, 160, 108, 8)
    fill(c, lg(c, 0, -54, 0, 54, '#FFFDF4', '#FFF3D6'))
    noShadow(c)
    c.restore()
    c.save()
    torn(c, -80, -54, 160, 108, 8)
    c.clip()
    c.strokeStyle = 'rgba(255,143,177,0.25)'
    c.lineWidth = 1
    for (let y = -30; y < 54; y += 16) {
      c.beginPath()
      c.moveTo(-80, y)
      c.lineTo(80, y)
      c.stroke()
    }
    c.restore()
    text(s, s.str('text', '小确幸'), 0, -12, { size: 34, font: F.kai, weight: 700, fill: INK, sp: 4, maxW: 140 })
    text(s, s.str('text2', '今天的晚霞很好看'), 0, 22, { size: 12.5, font: F.kai, weight: 700, fill: '#8A6A7A', maxW: 140 })
    c.save()
    c.translate(58, 38)
    K.circ(c, 0, 0, 7)
    stroke(c, '#FFB02E', 2)
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * TAU
      c.beginPath()
      c.moveTo(Math.cos(a) * 10, Math.sin(a) * 10)
      c.lineTo(Math.cos(a) * 14, Math.sin(a) * 14)
      stroke(c, '#FFB02E', 2)
    }
    c.restore()
    tape(s, 0, -56, 60, 18, K.rad(4), BUTTER, 'stripe')
  }
})

add({
  id: 'pk-vlog-cloudmood',
  name: '好心情',
  still: true,
  box: [200, 140],
  at: [0.78, 0.16],
  kw: '好心情 开心 云朵 可爱 治愈 心情好 晴天',
  note: '一朵胖胖的笑脸云，两颊粉红，旁边飘着两颗小爱心，云上写「好心情」',
  params: [pText('text', '文字', '好心情'), pColor('accent', '云色', '#FFFFFF')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#FFFFFF')
    const cl = (): void => K.cloud(c, 0, 4, 170, 86)
    cut(s, cl, { w: 4.5, edge: '#BFD4F2' })
    cl()
    fill(c, lg(c, 0, -40, 0, 50, col, shade(col, -0.08)))
    for (const d of [-1, 1]) {
      c.beginPath()
      c.arc(d * 22, -2, 6, 1.1 * PI, 1.9 * PI)
      stroke(c, INK, 2.6)
      K.ell(c, d * 36, 10, 8, 5)
      fill(c, 'rgba(255,140,160,0.55)')
    }
    c.beginPath()
    c.arc(0, 6, 8, 0.1 * PI, 0.9 * PI)
    fill(c, '#FF7A8A')
    text(s, s.str('text', '好心情'), 0, 34, { size: 17, font: F.kai, weight: 700, fill: '#7C9CD8', maxW: 110 })
    for (const [x, y, r, rot] of [
      [86, -40, 10, 0.3],
      [104, -14, 7, -0.2]
    ]) {
      c.save()
      c.translate(x, y)
      c.rotate(rot)
      K.heart(c, 0, 0, r)
      stroke(c, '#FFFFFF', 5)
      K.heart(c, 0, 0, r)
      fill(c, PINK)
      c.restore()
    }
  }
})

add({
  id: 'pk-vlog-camera',
  name: '记录生活',
  still: true,
  box: [190, 160],
  at: [0.2, 0.26],
  kw: '记录生活 相机 拍照 胶片机 复古 摄影 日常 拍立得',
  note: '奶油色的复古胶片相机贴纸，镜头里映着一点光，下面「记录生活」手写字',
  params: [pText('text', '文字', '记录生活'), pColor('accent', '机身色', MINT)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', MINT)
    const body = (): void => rrc(c, 0, -10, 150, 96, 18)
    cut(s, body, { w: 5 })
    body()
    fill(c, lg(c, 0, -58, 0, 38, CREAM, '#F1E6D0'))
    c.save()
    body()
    c.clip()
    c.fillStyle = lg(c, 0, -20, 0, 38, shade(col, 0.15), col)
    c.fillRect(-80, -26, 160, 40)
    c.restore()
    rr(c, -50, -70, 34, 14, 4)
    fill(c, '#4A4550')
    rr(c, 36, -66, 22, 10, 3)
    fill(c, '#FF8FB1')
    const lens = (): void => K.circ(c, 0, -6, 34)
    drop(s, 0.3, 6, 2)
    lens()
    fill(c, lg(c, 0, -40, 0, 28, '#5A5560', '#2A2630'))
    noShadow(c)
    K.circ(c, 0, -6, 24)
    fill(c, K.rg(c, -6, -12, 2, 26, '#7FA8D8', '#2B3E66', '#141A2C'))
    K.circ(c, -8, -14, 5)
    fill(c, 'rgba(255,255,255,0.7)')
    K.circ(c, 6, 2, 2.4)
    fill(c, 'rgba(255,255,255,0.4)')
    rr(c, 44, -40, 20, 14, 3)
    fill(c, '#3A3340')
    text(s, s.str('text', '记录生活'), 0, 62, { size: 22, font: F.kai, weight: 700, fill: '#FFFFFF', st: [[INK, 6], [shade(col, -0.2), 3]], sh: ['rgba(0,0,0,0.25)', 5, 2], maxW: 170 })
  }
})

add({
  id: 'pk-vlog-joy',
  name: '今日份快乐',
  still: true,
  box: [170, 170],
  at: [0.8, 0.26],
  kw: '快乐 今日份快乐 开心 星星 治愈 好运 幸运',
  note: '圆角胖星星贴纸（奶黄底、粉色内圈），中间「今日份快乐」两行字，边上点缀两颗小闪光',
  params: [pText('text', '上行', '今日份'), pText('text2', '下行', '快乐')],
  draw: (s) => {
    const c = s.c
    c.rotate(K.rad(-8))
    const st = (): void => K.softStar(c, 0, 4, 76, 44, 5)
    cut(s, st, { w: 5 })
    st()
    fill(c, K.rg(c, -14, -14, 4, 80, '#FFF6C8', BUTTER, '#FFD45A'))
    K.softStar(c, 0, 4, 60, 34, 5)
    stroke(c, rgba(PINK, 0.7), 2.4)
    text(s, s.str('text', '今日份'), 0, -6, { size: 15, font: F.kai, weight: 700, fill: INK, maxW: 70 })
    text(s, s.str('text2', '快乐'), 0, 16, { size: 26, font: F.kai, weight: 700, fill: '#FF6F91', maxW: 70 })
    K.spark(c, 70, -54, 9, 0.22)
    fill(c, '#FFFFFF')
    K.spark(c, -72, 46, 7, 0.22)
    fill(c, '#FFFFFF')
  }
})

add({
  id: 'pk-vlog-adiml',
  name: 'a day in my life',
  still: true,
  box: [250, 100],
  at: [0.5, 0.16],
  kw: 'a day in my life 一天 日常 vlog 片头 飘带 标题 记录',
  note: '奶油色飘带横幅（两端燕尾、折角带阴影），中间手写「a day in my life」',
  params: [pText('text', '文字', 'a day in my life'), pColor('accent', '飘带色', PEACH)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', PEACH)
    for (const d of [-1, 1]) {
      K.poly(c, [d * 86, -10, d * 124, -10, d * 110, 10, d * 124, 30, d * 86, 30])
      drop(s, 0.3, 8, 3)
      fill(c, shade(col, -0.12))
      noShadow(c)
      K.poly(c, [d * 86, 18, d * 100, 18, d * 86, 30])
      fill(c, shade(col, -0.4))
    }
    const band = (): void => {
      c.beginPath()
      c.moveTo(-100, -26)
      c.quadraticCurveTo(0, -38, 100, -26)
      c.lineTo(100, 18)
      c.quadraticCurveTo(0, 6, -100, 18)
      c.closePath()
    }
    cut(s, band, { w: 4 })
    band()
    fill(c, lg(c, 0, -34, 0, 18, shade(col, 0.35), col))
    c.save()
    c.setLineDash([3, 3])
    c.beginPath()
    c.moveTo(-94, -21)
    c.quadraticCurveTo(0, -33, 94, -21)
    c.moveTo(-94, 13)
    c.quadraticCurveTo(0, 1, 94, 13)
    stroke(c, 'rgba(255,255,255,0.8)', 1.2)
    c.restore()
    text(s, s.str('text', 'a day in my life'), 0, -7, { size: 26, font: F.script, weight: 700, fill: INK, maxW: 180 })
  }
})

add({
  id: 'pk-vlog-quote',
  name: '生活明朗',
  still: true,
  box: [180, 200],
  at: [0.78, 0.3],
  kw: '金句 治愈 文案 生活明朗 万物可爱 语录 温柔',
  note: '牛皮纸卡片上两行竖排楷体「生活明朗 / 万物可爱」，顶上两截交叉胶带，角落一枝小叶子',
  params: [pText('text', '第一行', '生活明朗'), pText('text2', '第二行', '万物可爱')],
  draw: (s) => {
    const c = s.c
    c.rotate(K.rad(3))
    paperCard(s, -66, -86, 132, 172, 4, '#E9D2AE')
    rr(c, -56, -76, 112, 152, 2)
    stroke(c, 'rgba(90,60,30,0.3)', 1)
    K.vtext(s, s.str('text', '生活明朗'), 18, -2, 30, { size: 24, font: F.kai, weight: 700, fill: '#4A3A2E' })
    K.vtext(s, s.str('text2', '万物可爱'), -18, 12, 30, { size: 24, font: F.kai, weight: 700, fill: '#4A3A2E' })
    rr(c, 30, 60, 13, 13, 2)
    fill(c, '#C8102E')
    c.save()
    c.translate(-40, 56)
    c.rotate(-0.6)
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(0, -34)
    stroke(c, '#5E8A5A', 1.6)
    for (let i = 0; i < 4; i += 1) {
      for (const d of [-1, 1]) {
        c.save()
        c.translate(0, -8 - i * 7)
        c.rotate(d * 0.8)
        K.ell(c, d * 4, 0, 5, 2.2)
        fill(c, '#7FAE76')
        c.restore()
      }
    }
    c.restore()
    tape(s, -34, -86, 52, 16, K.rad(-30), MINT, 'stripe')
    tape(s, 34, -86, 52, 16, K.rad(28), PINK, 'dot')
  }
})

add({
  id: 'pk-vlog-daisy',
  name: '开心每一天',
  still: true,
  box: [180, 170],
  at: [0.8, 0.28],
  kw: '雏菊 小花 花朵 开心 每一天 治愈 春天 可爱',
  note: '一朵大雏菊（白花瓣、黄花心带笑脸）和一朵小的，下面手写「开心每一天」',
  params: [pText('text', '文字', '开心每一天')],
  draw: (s) => {
    const c = s.c
    const daisy = (x: number, y: number, r: number, rot: number): void => {
      c.save()
      c.translate(x, y)
      c.rotate(rot)
      for (let pass = 0; pass < 2; pass += 1) {
        for (let i = 0; i < 12; i += 1) {
          c.save()
          c.rotate((i / 12) * TAU)
          K.ell(c, 0, -r * 0.62, r * 0.2, r * 0.44)
          if (pass === 0) {
            drop(s, 0.25, 6, 2)
            stroke(c, '#E6E0F0', 3)
            noShadow(c)
          } else fill(c, lg(c, 0, -r, 0, 0, '#FFFFFF', '#F4F0FA'))
          c.restore()
        }
      }
      K.circ(c, 0, 0, r * 0.32)
      fill(c, K.rg(c, -r * 0.08, -r * 0.08, 1, r * 0.34, '#FFF3A0', '#FFC21A'))
      c.restore()
    }
    daisy(-14, -20, 66, 0.1)
    daisy(58, 26, 32, -0.3)
    for (const d of [-1, 1]) {
      c.beginPath()
      c.arc(-14 + d * 6.5, -22, 2.6, PI * 1.1, PI * 1.9)
      stroke(c, INK, 1.8)
    }
    c.beginPath()
    c.arc(-14, -16, 4.5, 0.15 * PI, 0.85 * PI)
    stroke(c, INK, 1.8)
    hand(s, s.str('text', '开心每一天'), 0, 70, 22, '#FF8A5C')
  }
})

add({
  id: 'pk-vlog-doodleheart',
  name: '手绘爱心',
  box: [200, 190],
  at: [0.78, 0.28],
  kw: '爱心 手绘 涂鸦 喜欢 心动 love 可爱 比心',
  note: '一笔画出歪歪的爱心轮廓，再用来回的蜡笔线把它涂满，涂完心「咚」地跳一下，周围冒出三道小线和闪光',
  params: [pText('text', '小字', 'love it'), pColor('accent', '颜色', '#FF6F91')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', '#FF6F91')
    const outline = K.wobble(
      Array.from({ length: 49 }, (_, i) => {
        const a = (i / 48) * TAU
        const x = 16 * Math.pow(Math.sin(a), 3)
        const y = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))
        return [x * 4.2, y * 4.2 - 6] as Pt
      }),
      1.4,
      6
    )
    const ou = s.still ? 1 : ease.io2(seg(t, 0.1, 0.7))
    const fu = s.still ? 1 : seg(t, 0.7, 1.35)
    const beat = s.still ? 0 : Math.exp(-Math.pow((t - 1.45) / 0.08, 2)) + 0.6 * Math.exp(-Math.pow((t - 1.7) / 0.08, 2))
    c.save()
    K.scaleAt(c, 0, -6, 1 + beat * 0.1)
    if (fu > 0) {
      c.save()
      K.poly(c, outline.flat())
      c.clip()
      c.rotate(-0.5)
      c.lineCap = 'round'
      const rows = 26
      const shown = Math.floor(rows * fu)
      for (let i = 0; i < shown; i += 1) {
        const y = -80 + i * 6.4
        c.beginPath()
        c.moveTo(-90, y + K.noise(i, 3) * 2)
        c.lineTo(90, y + 3 + K.noise(i + 5, 3) * 2)
        stroke(c, i % 2 ? col : shade(col, 0.15), 6)
      }
      c.restore()
    }
    if (ou > 0) {
      K.trim(c, outline, ou)
      stroke(c, '#FFFFFF', 10)
      K.trim(c, outline, ou)
      stroke(c, INK, 4)
    }
    c.restore()
    const le = s.still ? 1 : seg(t, 1.4, 1.6)
    if (le > 0) {
      c.save()
      c.globalAlpha *= le
      c.strokeStyle = '#FFFFFF'
      c.lineWidth = 4
      c.lineCap = 'round'
      c.beginPath()
      for (const a of [-2.3, -1.9, -1.5]) {
        c.moveTo(Math.cos(a) * 78 + 30, Math.sin(a) * 70 - 10)
        c.lineTo(Math.cos(a) * 94 + 30, Math.sin(a) * 84 - 10)
      }
      c.stroke()
      c.restore()
      K.twinkle(s, -74, -56, 8, BUTTER, 1.3, 0)
      K.twinkle(s, 80, 30, 6, '#FFFFFF', 1.6, 0.4)
    }
    const te = s.still ? 1 : ease.out3(seg(t, 1.3, 1.6))
    if (te > 0) {
      c.save()
      c.globalAlpha *= te
      text(s, s.str('text', 'love it'), 0, 80, { size: 22, font: F.script, weight: 700, fill: col, st: [['#FFFFFF', 7]], sh: ['rgba(0,0,0,0.25)', 5, 2], maxW: 160 })
      c.restore()
    }
  }
})
