/**
 * 综艺：真人秀 / 综艺剪辑的反应贴纸（问号三连、乌鸦飞过、三条黑线、笑哭、爆灯、晋级淘汰…）。
 *
 * 统一调性：高饱和综艺花字——玫红、柠檬黄、电光青、葡萄紫、橘红，粗黑描边 + 白色刀模边，
 * 漫画网点 / 集中线 / 立体字，动作弹、甩、抖、砸，节奏夸张。坐标与时间约定见 kit.ts。
 */

import type { StickerAssetDef } from '../stickers'
import * as K from './kit'
import { F, PI, TAU, c01, cut, drop, ease, fill, lg, noShadow, pColor, pRange, pText, pack, rgba, rr, rrc, seg, shade, stroke, text, type PackSpec, type Pt, type S } from './kit'

export const VARIETY_STICKERS: StickerAssetDef[] = []
const add = (spec: Omit<PackSpec, 'cat'>): void => {
  VARIETY_STICKERS.push(pack({ ...spec, cat: 'variety' }))
}

const INK = '#17121E'
const PINK = '#FF2E7E'
const YEL = '#FFE234'
const CYAN = '#29D4FF'
const PURPLE = '#8C4BFF'
const ORANGE = '#FF7A1A'
const RED = '#FF3344'
const GREEN = '#22D36B'

/** 综艺立体花字：白色外圈 + 深色内描边 + 往右下压的厚度 */
function comic(s: S, str: string, x: number, y: number, size: number, face: K.Paint, side = INK, maxW = 200, family = F.fun): void {
  K.block(s, str, x, y, { size, font: family, weight: 900, fill: face, st: [['#FFFFFF', size * 0.34], [INK, size * 0.16]], sh: ['rgba(0,0,0,0.32)', 8, 4], maxW }, Math.max(2, size * 0.08), side, 0.7, 1)
}

/** 逐字弹入的综艺字（每个字错拍弹出，之后各自轻轻颠） */
function bounceText(s: S, str: string, x: number, y: number, size: number, cols: string[], t0: number, bob = 3, maxW = 210): void {
  K.chars(s, str, x, y, { size, font: F.fun, weight: 900, fill: cols[0], st: [['#FFFFFF', size * 0.32], [INK, size * 0.15]], sh: ['rgba(0,0,0,0.3)', 7, 3], maxW }, (i, n) => {
    const u = s.still ? 1 : seg(s.t, t0 + i * 0.07, t0 + 0.28 + i * 0.07)
    if (u <= 0) return null
    const wave = s.still ? 0 : Math.sin((s.t * 1.6 - i / n) * TAU) * bob
    return { sc: K.popScale(u, 0.2, 2.8), y: wave, r: (i % 2 ? 1 : -1) * 0.06, fill: cols[i % cols.length] }
  })
}

/** 漫画集中线背景（楔形放射，按帧跳动） */
function speedBurst(s: S, x: number, y: number, r0: number, r1: number, col: string, n = 22, a = 0.85): void {
  const c = s.c
  const step = s.still ? 0 : Math.floor(s.t / 0.1)
  c.save()
  c.globalAlpha *= a
  c.fillStyle = col
  K.rays(c, x, y, r0, r1, n, step * 0.09, 0.42, 5 + (step % 4))
  c.fill()
  c.restore()
}

/** 小爱心（带白边），给多处点缀用 */
function miniHeart(s: S, x: number, y: number, r: number, col: string, rot = 0): void {
  const c = s.c
  c.save()
  c.translate(x, y)
  c.rotate(rot)
  K.heart(c, 0, 0, r)
  stroke(c, '#FFFFFF', r * 0.5)
  K.heart(c, 0, 0, r)
  fill(c, K.rg(c, -r * 0.3, -r * 0.3, 0.5, r * 1.3, shade(col, 0.4), col, shade(col, -0.25)))
  c.restore()
}

/** 卡通圆脸底（黄色渐变 + 刀模边），表情自己画 */
function emojiFace(s: S, x: number, y: number, r: number, col = YEL): void {
  const c = s.c
  const p = (): void => K.circ(c, x, y, r)
  cut(s, p, { w: 5 })
  p()
  fill(c, K.rg(c, x - r * 0.35, y - r * 0.45, r * 0.08, r * 1.15, shade(col, 0.55), col, shade(col, -0.22)))
  K.gloss(s, p, y - r, y - r * 0.2, 0.4)
}

add({
  id: 'pk-variety-wow-burst',
  name: '哇爆了',
  box: [230, 200],
  at: [0.5, 0.24],
  kw: '哇 爆炸 惊叹 震撼 综艺 反应 WOW 爆框',
  note: '漫画爆炸框「砰」地砸出来、带一阵抖动，背后集中线一格格跳；「哇！」三维字左右甩，框面有网点和高光',
  params: [pText('text', '文字', '哇！'), pColor('accent', '爆框色', ORANGE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', ORANGE)
    const e = s.in(0.32)
    const sc = s.still ? 1 : e < 0.45 ? K.lerp(0.2, 1.3, ease.out3(e / 0.45)) : K.lerp(1.3, 1, ease.spring((e - 0.45) / 0.55, 1.6, 4))
    const amp = s.still ? 0 : 5 * (1 - seg(t, 0.2, 0.8))
    c.save()
    c.translate(K.noise(t * 30, 1) * amp, K.noise(t * 30, 2) * amp)
    K.scaleAt(c, 0, 0, Math.max(0.001, sc))
    speedBurst(s, 0, 0, 70, 112, YEL, 24)
    const rot = s.osc(2.6) * 0.04
    const p = (): void => K.burst(c, 0, 0, 86, 62, 14, rot, 0.18, 5)
    cut(s, p, { w: 6 })
    p()
    fill(c, K.rg(c, -16, -20, 6, 96, shade(col, 0.45), col, shade(col, -0.32)))
    K.halftone(s, p, rgba(shade(col, -0.5), 0.45), 7, 2.2, 0.55, -86, -70, 86, 70)
    K.burst(c, 0, 0, 68, 49, 14, rot, 0.18, 5)
    stroke(c, rgba('#FFFFFF', 0.75), 2.4)
    K.gloss(s, p, -80, -20, 0.35)
    c.save()
    c.rotate(K.rad(-6) + s.osc(1.4) * 0.07)
    comic(s, s.str('text', '哇！'), 0, 4, 56, lg(c, 0, -26, 0, 30, '#FFFFFF', '#FFF2A8'), shade(col, -0.55), 150)
    c.restore()
    c.restore()
    K.twinkle(s, 92, -66, 9, '#FFFFFF', 1.1, 0)
    K.twinkle(s, -96, 58, 7, YEL, 1.4, 0.4)
    K.twinkle(s, -88, -62, 5, '#FFFFFF', 0.9, 0.7)
  }
})

add({
  id: 'pk-variety-question-trio',
  name: '问号三连',
  box: [240, 170],
  at: [0.54, 0.2],
  kw: '问号 三连 疑惑 不懂 懵 问号脸 综艺 ???',
  note: '紫、青、粉三个立体问号一个接一个「嘣」地弹出来，各自歪着头错拍弹跳，越往后的越大',
  params: [pColor('accent', '第一个', PURPLE), pColor('accent2', '第二个', CYAN), pColor('accent3', '第三个', PINK)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const cols = [s.col('accent', PURPLE), s.col('accent2', CYAN), s.col('accent3', PINK)]
    const specs: Array<[number, number, number, number]> = [
      [-74, 18, 70, -0.18],
      [0, 4, 86, 0.06],
      [80, -6, 104, 0.2]
    ]
    specs.forEach(([x, y, size, tilt], i) => {
      const t0 = 0.12 + i * 0.22
      const u = s.still ? 1 : seg(t, t0, t0 + 0.32)
      if (u <= 0) return
      const sc = K.popScale(u, 0.1, 3)
      const ph = s.still ? 0 : ((t - t0 - 0.32) / 0.9 + i * 0.33) % 1
      const hop = !s.still && t > t0 + 0.32 ? Math.max(0, Math.sin(ph * TAU)) * 10 : 0
      const squash = !s.still && t > t0 + 0.32 && Math.sin(ph * TAU) < -0.6 ? 0.06 : 0
      c.save()
      c.globalAlpha *= 0.3
      K.ell(c, x, y + size * 0.5 + 6, size * 0.3 * (1 - hop / 30), 5)
      fill(c, '#000000')
      c.restore()
      c.save()
      c.translate(x, y - hop + size * 0.5)
      c.rotate(tilt + s.osc(1.8, i * 0.3) * 0.08)
      c.scale(sc * (1 + squash), sc * (1 - squash))
      c.translate(0, -size * 0.5)
      K.block(s, '?', 0, 0, { size, font: F.black, weight: 900, fill: lg(c, 0, -size * 0.5, 0, size * 0.5, shade(cols[i], 0.45), cols[i], shade(cols[i], -0.25)), st: [['#FFFFFF', size * 0.2], [INK, size * 0.09]], sh: ['rgba(0,0,0,0.3)', 8, 4] }, size * 0.07, shade(cols[i], -0.55), 0.7, 1)
      c.restore()
    })
    if (!s.still) {
      for (let i = 0; i < 3; i += 1) K.sparks(s, { n: 6, x: specs[i][0], y: specs[i][1], t0: 0.12 + i * 0.22, dur: 0.4, r0: 20, r1: 52, size: 2.6, colors: [cols[i], '#FFFFFF'], kind: 'star', seed: 3 + i })
    }
  }
})

add({
  id: 'pk-variety-confused-face',
  name: '懵圈脸',
  box: [200, 200],
  at: [0.78, 0.25],
  kw: '懵 懵圈 黑人问号 疑惑 晕 表情包 头晕 迷茫',
  note: '黄脸表情从下面弹上来，两只眼睛变成转圈的蚊香、嘴巴歪成波浪，头顶三个小问号绕着转圈',
  params: [pColor('accent', '脸色', YEL)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', YEL)
    const e = s.in(0.45)
    const y0 = s.still ? 0 : K.lerp(80, 0, ease.back(e, 1.6))
    const tt = s.still ? 0.6 : t
    const cy = 10
    c.save()
    c.translate(0, y0)
    c.globalAlpha *= c01(e * 3)
    c.rotate(s.osc(2.2) * 0.07)
    emojiFace(s, 0, cy, 58, col)
    for (const d of [-1, 1]) {
      c.save()
      c.translate(d * 21, cy - 8)
      c.rotate(-tt * 5 * d)
      const pts: Pt[] = []
      for (let i = 0; i <= 40; i += 1) {
        const a = (i / 40) * TAU * 2.4
        const r = 1 + (i / 40) * 12
        pts.push([Math.cos(a) * r, Math.sin(a) * r])
      }
      K.trim(c, pts, 1)
      stroke(c, INK, 3)
      c.restore()
    }
    c.beginPath()
    for (let i = 0; i <= 16; i += 1) {
      const x = -20 + i * 2.5
      const y = cy + 28 + Math.sin(i * 0.9 + tt * 4) * 3.5
      if (i === 0) c.moveTo(x, y)
      else c.lineTo(x, y)
    }
    stroke(c, INK, 4)
    for (const d of [-1, 1]) {
      K.ell(c, d * 38, cy + 14, 9, 5)
      fill(c, 'rgba(255,110,120,0.45)')
    }
    for (let k = 0; k < 3; k += 1) {
      const a = tt * 2.2 + (k * TAU) / 3
      const x = Math.cos(a) * 52
      const y = cy - 70 + Math.sin(a) * 12
      const front = Math.sin(a) > 0
      c.save()
      c.globalAlpha *= front ? 1 : 0.6
      c.translate(x, y)
      c.scale(front ? 1.1 : 0.85, front ? 1.1 : 0.85)
      text(s, '?', 0, 0, { size: 28, font: F.black, weight: 900, fill: [PURPLE, CYAN, PINK][k], st: [['#FFFFFF', 7], [INK, 3]] })
      c.restore()
    }
    c.restore()
  }
})

/** 乌鸦（朝左飞），flap -1..1 = 翅膀位置；白色刀模边保证暗画面上看得见 */
function crow(s: S, flap: number): void {
  const c = s.c
  const wing = (front: boolean): void => {
    c.save()
    c.translate(4, -4)
    c.rotate((front ? 0.35 : 0.7) + flap * (front ? 0.9 : 0.7))
    c.beginPath()
    c.moveTo(0, 0)
    c.quadraticCurveTo(14, -30, 40, -34)
    c.lineTo(34, -26)
    c.lineTo(42, -22)
    c.lineTo(32, -16)
    c.lineTo(36, -10)
    c.quadraticCurveTo(18, -6, 6, 6)
    c.closePath()
    c.restore()
  }
  const body = (): void => {
    c.beginPath()
    c.ellipse(4, 2, 20, 11, -0.15, 0, TAU)
    c.moveTo(-10, -6)
    c.arc(-16, -6, 9, 0, TAU)
    c.moveTo(22, 0)
    c.lineTo(40, -6)
    c.lineTo(38, 8)
    c.closePath()
  }
  for (const fn of [() => wing(false), body, () => wing(true)]) {
    c.save()
    fn()
    c.lineJoin = 'round'
    c.strokeStyle = '#FFFFFF'
    c.lineWidth = 6
    c.stroke()
    c.restore()
  }
  wing(false)
  fill(c, '#2A2433')
  body()
  fill(c, lg(c, -20, -12, 30, 12, '#3A3346', '#14111A'))
  wing(true)
  fill(c, lg(c, 0, -30, 0, 8, '#4A4258', '#1A1622'))
  K.poly(c, [-24, -8, -34, -4, -24, -2])
  fill(c, '#FFB21A')
  K.circ(c, -18, -8, 2.4)
  fill(c, '#FFFFFF')
  K.circ(c, -18.5, -8, 1.1)
  fill(c, INK)
}

add({
  id: 'pk-variety-crow-pass',
  name: '乌鸦飞过',
  box: [260, 150],
  at: [0.5, 0.18],
  kw: '乌鸦 飞过 冷场 尴尬 嘎嘎 无语 安静 冷笑话',
  note: '三只乌鸦扑着翅膀从右往左排队飞过，身后拖着一串省略号和冷风线，嘴里一声声「嘎～」，冷场专用',
  params: [pText('text', '叫声', '嘎～')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const tt = s.still ? 1.1 : t
    const P = 2.6
    for (let i = 0; i < 3; i += 1) {
      const ph = s.still ? 0.35 + i * 0.12 : (((tt - i * 0.35) / P) % 1 + 1) % 1
      if (!s.still && tt < i * 0.35) continue
      const x = K.lerp(150, -150, ph)
      const y = -26 + i * 30 + Math.sin(ph * TAU * 2 + i) * 6
      const flap = Math.sin(tt * TAU * 2.4 + i * 1.3)
      c.save()
      c.globalAlpha *= Math.min(1, ph * 6, (1 - ph) * 6)
      for (let k = 1; k <= 3; k += 1) {
        K.circ(c, x + 30 + k * 10, y + 2, 2.2)
        fill(c, rgba('#FFFFFF', 0.7 - k * 0.15))
      }
      c.translate(x, y)
      c.scale(0.95 - i * 0.12, 0.95 - i * 0.12)
      crow(s, flap)
      c.restore()
      if (i === 0 && ph > 0.15 && ph < 0.75) {
        const k = (ph - 0.15) / 0.6
        c.save()
        c.globalAlpha *= Math.sin(k * PI)
        text(s, s.str('text', '嘎～'), x - 28, y - 30, { size: 22, font: F.fun, weight: 900, fill: '#FFFFFF', st: [[INK, 7]], sh: ['rgba(0,0,0,0.3)', 6, 2] })
        c.restore()
      }
    }
    c.save()
    c.globalAlpha *= 0.6
    for (let k = 0; k < 3; k += 1) {
      const ph = s.still ? 0.5 : ((tt * 0.8 + k / 3) % 1)
      const y = 46 + k * 9
      c.beginPath()
      c.moveTo(K.lerp(120, -120, ph), y)
      c.lineTo(K.lerp(120, -120, ph) + 50, y)
      stroke(c, rgba('#CFE8FF', Math.sin(ph * PI)), 2.4)
    }
    c.restore()
  }
})

add({
  id: 'pk-variety-black-lines',
  name: '三条黑线',
  box: [200, 190],
  at: [0.74, 0.22],
  kw: '三条黑线 无语 尴尬 低气压 黑线 汗 漫画 无奈',
  note: '漫画里的「低气压」：一片紫黑阴影从上往下罩下来，四条黑线一条条刷下去，旁边甩出一滴汗；底下手写「无语…」',
  params: [pText('text', '文字', '无语…'), pColor('accent', '阴影色', '#5B3A8C')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', '#5B3A8C')
    const du = s.still ? 1 : ease.out2(seg(t, 0, 0.45))
    const top = -86
    const H = 120
    c.save()
    rr(c, -70, top, 140, H * du, 22)
    c.clip()
    c.fillStyle = lg(c, 0, top, 0, top + H, rgba(shade(col, -0.35), 0.95), rgba(col, 0.75), rgba(col, 0))
    c.fillRect(-80, top, 160, H)
    c.restore()
    const xs = [-36, -12, 12, 36]
    xs.forEach((x, i) => {
      const u = s.still ? 1 : ease.out3(seg(t, 0.35 + i * 0.12, 0.6 + i * 0.12))
      if (u <= 0) return
      const len = (62 + (i % 2) * 14) * u
      const wob = s.still ? 0 : Math.sin(t * 9 + i) * 0.8
      c.beginPath()
      c.moveTo(x, top + 12)
      c.lineTo(x + wob, top + 12 + len)
      stroke(c, '#FFFFFF', 9)
      c.beginPath()
      c.moveTo(x, top + 12)
      c.lineTo(x + wob, top + 12 + len)
      stroke(c, INK, 4.6)
    })
    const su = s.still ? 1 : seg(t, 0.9, 1.3)
    if (su > 0) {
      c.save()
      c.translate(62 + (s.still ? 0 : ease.out2(su) * 8), -30 + (s.still ? 0 : ease.out2(su) * 14))
      c.rotate(0.5)
      const d = (): void => {
        c.beginPath()
        c.moveTo(0, -16)
        c.bezierCurveTo(-11, -2, -10, 12, 0, 13)
        c.bezierCurveTo(10, 12, 11, -2, 0, -16)
        c.closePath()
      }
      cut(s, d, { w: 3, blur: 5, oy: 2 })
      d()
      fill(c, lg(c, 0, -16, 0, 13, '#C9F3FF', '#4FC3F7', '#1F8FD6'))
      c.restore()
    }
    const te = s.still ? 1 : ease.out3(seg(t, 0.95, 1.3))
    if (te > 0) {
      c.save()
      c.globalAlpha *= te
      c.translate(0, (1 - te) * 8)
      text(s, s.str('text', '无语…'), 0, 66, { size: 28, font: F.kai, weight: 700, fill: '#FFFFFF', st: [[INK, 8], [col, 4]], sh: ['rgba(0,0,0,0.3)', 6, 2], maxW: 170 })
      c.restore()
    }
  }
})

/** 汗滴路径（尖朝上，中心在原点，r = 半宽） */
function dropPath(c: CanvasRenderingContext2D, r: number): void {
  c.beginPath()
  c.moveTo(0, -r * 1.5)
  c.bezierCurveTo(-r * 0.9, -r * 0.3, -r, r * 0.9, 0, r)
  c.bezierCurveTo(r, r * 0.9, r * 0.9, -r * 0.3, 0, -r * 1.5)
  c.closePath()
}

add({
  id: 'pk-variety-sweat-drop',
  name: '冷汗直流',
  box: [180, 210],
  at: [0.78, 0.28],
  kw: '汗 冷汗 尴尬 紧张 心虚 汗滴 害怕 慌',
  note: '一颗大汗滴从上面滑下来，越滑越快、落到底时被压扁再弹回，后面跟着两颗小汗珠；下方醒目小牌「心虚」',
  params: [pText('text', '小牌', '心虚'), pColor('accent', '汗滴色', '#3FC0F5'), pColor('accent2', '小牌色', '#2A9BE0'), pRange('textSize', '小牌字号', 28, 16, 36, 1, 'text')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', '#3FC0F5')
    const P = 1.8
    const tt = s.still ? 0.62 * P : t
    const ph = (tt % P) / P
    const slide = ph < 0.62 ? ease.in2(ph / 0.62) : 1
    const y = K.lerp(-60, 30, slide)
    const land = ph >= 0.62 ? Math.exp(-(ph - 0.62) * 9) * Math.cos((ph - 0.62) * 40) : 0
    const stretch = ph < 0.62 ? slide * 0.18 : 0
    const fade = ph > 0.88 ? 1 - (ph - 0.88) / 0.12 : Math.min(1, ph * 10)
    c.save()
    c.globalAlpha *= s.still ? 1 : fade
    for (const [dx, dy, r, k] of [
      [-30, -44, 9, 0.15],
      [-46, -10, 6, 0.3]
    ]) {
      const yy = dy + slide * 30 * k
      c.save()
      c.translate(dx, yy)
      const p = (): void => dropPath(c, r)
      cut(s, p, { w: 3, blur: 5, oy: 2 })
      p()
      fill(c, lg(c, 0, -r * 1.5, 0, r, shade(col, 0.6), col, shade(col, -0.25)))
      c.restore()
    }
    c.save()
    c.translate(12, y)
    c.scale(1 - stretch * 0.4 + land * 0.18, 1 + stretch - land * 0.2)
    const big = (): void => dropPath(c, 34)
    cut(s, big, { w: 4.5 })
    big()
    fill(c, K.rg(c, -8, -10, 2, 46, shade(col, 0.7), col, shade(col, -0.35)))
    c.beginPath()
    c.ellipse(-12, -6, 6, 13, 0.3, 0, TAU)
    fill(c, 'rgba(255,255,255,0.75)')
    K.circ(c, -6, 16, 3.4)
    fill(c, 'rgba(255,255,255,0.55)')
    c.restore()
    c.restore()
    const le = s.still ? 1 : ease.back(seg(t, 0.3, 0.6), 2)
    if (le > 0) {
      const fs = s.num('textSize', 28)
      const hh = fs + 16
      const tag = s.col('accent2', '#2A9BE0')
      c.save()
      K.scaleAt(c, 30, 82, Math.max(0.001, le))
      const pill = (): void => rrc(c, 30, 82, 112, hh, hh / 2)
      cut(s, pill, { w: 3.5, blur: 6, oy: 2 })
      pill()
      fill(c, lg(c, 0, 82 - hh / 2, 0, 82 + hh / 2, shade(tag, 0.35), tag))
      text(s, s.str('text', '心虚'), 30, 83, { size: fs, font: F.fun, weight: 900, fill: '#FFFFFF', st: [[INK, 5]], maxW: 94 })
      c.restore()
    }
  }
})

add({
  id: 'pk-variety-heart-pop',
  name: '心动',
  box: [210, 200],
  at: [0.25, 0.28],
  kw: '心动 爱心 喜欢 怦然心动 砰砰 恋爱 粉红 少女心',
  note: '大爱心像心跳一样「砰砰」两下一组地跳，每跳一下都炸出一圈粉色光点，周围小爱心绕着转；底下「心动了」',
  params: [pText('text', '文字', '心动了'), pColor('accent', '爱心色', PINK)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', PINK)
    const e = ease.back(s.in(0.4), 2.2)
    const tt = s.still ? 0 : t
    const per = 0.9
    const ph = s.still ? 0.5 : (tt % per) / per
    const beat = s.still ? 0 : Math.max(Math.exp(-Math.pow((ph - 0.08) / 0.06, 2)), 0.7 * Math.exp(-Math.pow((ph - 0.3) / 0.06, 2)))
    const cy = -12
    for (let k = 0; k < 5; k += 1) {
      const a = tt * 1.3 + (k * TAU) / 5
      const z = Math.sin(a)
      c.save()
      c.globalAlpha *= z > 0 ? 1 : 0.55
      miniHeart(s, Math.cos(a) * 84, cy + Math.sin(a) * 26 - 6, 9 + z * 3, k % 2 ? '#FFB3CF' : col, Math.cos(a) * 0.3)
      c.restore()
    }
    c.save()
    K.scaleAt(c, 0, cy, Math.max(0.001, e) * (1 + beat * 0.12))
    const hp = (): void => K.heart(c, 0, cy, 56)
    cut(s, hp, { w: 6 })
    hp()
    fill(c, K.rg(c, -18, cy - 22, 4, 76, shade(col, 0.5), col, shade(col, -0.3)))
    K.gloss(s, hp, cy - 56, cy - 10, 0.45)
    c.beginPath()
    c.ellipse(-24, cy - 22, 12, 7, -0.7, 0, TAU)
    fill(c, 'rgba(255,255,255,0.6)')
    c.restore()
    if (!s.still) {
      const k = Math.floor(tt / per)
      K.sparks(s, { n: 10, y: cy, t0: k * per + 0.05, dur: 0.5, r0: 50, r1: 86, size: 3, colors: [col, '#FFFFFF', '#FFD1E3'], kind: 'star', seed: 7 + (k % 3) })
    }
    bounceText(s, s.str('text', '心动了'), 0, 74, 28, ['#FFFFFF', '#FFE1EC'], 0.25, 2, 170)
  }
})

add({
  id: 'pk-variety-laugh-cry',
  name: '笑哭',
  box: [220, 200],
  at: [0.78, 0.28],
  kw: '笑哭 哈哈 笑死 笑出眼泪 表情 emoji 爆笑 太好笑了',
  note: '笑哭表情前仰后合地晃，两只眼睛眯成弯月，眼泪从两边像喷泉一样一股股喷出来、落成水珠',
  params: [pColor('accent', '脸色', YEL)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', YEL)
    const e = ease.back(s.in(0.4), 2)
    const tt = s.still ? 0.4 : t
    const rock = Math.sin(tt * TAU * 1.6) * 0.12
    const cy = 0
    c.save()
    K.scaleAt(c, 0, cy, Math.max(0.001, e))
    c.rotate(rock)
    for (const d of [-1, 1]) {
      for (let i = 0; i < 7; i += 1) {
        const ph = s.still ? i / 7 : ((tt * 1.8 + i / 7) % 1)
        const x = d * (40 + ph * 56)
        const y = cy - 8 - Math.sin(ph * PI) * 44 + ph * 56
        c.save()
        c.globalAlpha *= 1 - ph * 0.6
        c.translate(x, y)
        c.rotate(d * (ph * 2 - 0.4))
        dropPath(c, 6 - ph * 2)
        fill(c, lg(c, 0, -9, 0, 6, '#D9F6FF', '#4FC3F7'))
        c.restore()
      }
    }
    emojiFace(s, 0, cy, 58, col)
    for (const d of [-1, 1]) {
      c.beginPath()
      c.arc(d * 21, cy - 10, 12, 1.1 * PI, 1.9 * PI)
      stroke(c, INK, 5)
      c.beginPath()
      c.moveTo(d * 34, cy - 4)
      c.quadraticCurveTo(d * 46, cy + 2, d * 44, cy + 16)
      stroke(c, '#4FC3F7', 7)
    }
    c.beginPath()
    c.moveTo(-28, cy + 10)
    c.quadraticCurveTo(0, cy + 52, 28, cy + 10)
    c.closePath()
    fill(c, '#7A1F2E')
    c.save()
    c.beginPath()
    c.moveTo(-28, cy + 10)
    c.quadraticCurveTo(0, cy + 52, 28, cy + 10)
    c.closePath()
    c.clip()
    rr(c, -28, cy + 6, 56, 10, 3)
    fill(c, '#FFFFFF')
    K.ell(c, 0, cy + 34, 14, 9)
    fill(c, '#FF6B81')
    c.restore()
    c.restore()
  }
})

add({
  id: 'pk-variety-hahaha-stack',
  name: '哈哈哈',
  box: [240, 170],
  at: [0.5, 0.74],
  kw: '哈哈哈 大笑 笑死 爆笑 弹幕 综艺字 开心 狂笑',
  note: '三行「哈哈哈」从下往上一行行弹出来，每行颜色和歪的方向都不一样，弹完之后整组跟着笑声一抖一抖',
  params: [pText('text', '文字', '哈哈哈')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const str = s.str('text', '哈哈哈')
    const rows: Array<[number, number, number, string[], number]> = [
      [-40, 34, -0.08, [YEL, ORANGE], 0.1],
      [6, 40, 0.05, [PINK, '#FF7AB0'], 0.25],
      [50, 46, -0.04, [CYAN, '#8BEAFF'], 0.4]
    ]
    const shake = s.still ? 0 : Math.sin(t * TAU * 5) * 1.6 * c01((t - 0.7) / 0.2)
    rows.forEach(([y, size, rot, cols, t0], i) => {
      const u = s.still ? 1 : seg(t, t0, t0 + 0.3)
      if (u <= 0) return
      c.save()
      c.translate((i % 2 ? 1 : -1) * 18 + shake * (i % 2 ? 1 : -1), y - 6)
      c.rotate(rot)
      K.scaleAt(c, 0, 0, K.popScale(u, 0.2, 2.6))
      K.chars(s, str, 0, 0, { size, font: F.fun, weight: 900, fill: cols[0], st: [['#FFFFFF', size * 0.3], [INK, size * 0.14]], sh: ['rgba(0,0,0,0.3)', 7, 3], maxW: 210 }, (k) => ({
        y: s.still ? 0 : Math.sin(t * 14 + k * 1.3 + i) * 2.2,
        r: s.still ? 0 : Math.sin(t * 11 + k) * 0.05,
        fill: cols[k % cols.length]
      }))
      c.restore()
    })
  }
})

add({
  id: 'pk-variety-soul-question',
  name: '灵魂拷问',
  box: [240, 190],
  at: [0.5, 0.2],
  kw: '灵魂拷问 问题 质问 提问 牌子 吊牌 综艺 拷问',
  note: '紫色问答牌挂着两根绳从上面吊下来，晃几下才停；牌子左边的问号灯「啪啪」闪两下，牌面「灵魂拷问」',
  params: [pText('text', '牌子', '灵魂拷问'), pColor('accent', '牌子色', PURPLE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', PURPLE)
    const fu = s.still ? 1 : seg(t, 0, 0.45)
    const y = K.lerp(-150, 0, ease.out3(fu))
    const tt = Math.max(0, t - 0.45)
    const sw = s.still ? 0 : 0.16 * Math.exp(-2.2 * tt) * Math.sin(tt * TAU * 1.2)
    const top = -94
    c.save()
    c.translate(0, y)
    K.rotAt(c, 0, top, sw)
    c.beginPath()
    c.moveTo(-60, top)
    c.lineTo(-70, top + 52)
    c.moveTo(60, top)
    c.lineTo(70, top + 52)
    stroke(c, '#FFFFFF', 3)
    for (const x of [-60, 60]) {
      K.circ(c, x, top, 4)
      fill(c, '#FFFFFF')
    }
    const board = (): void => rrc(c, 0, top + 98, 210, 92, 18)
    cut(s, board, { w: 5 })
    board()
    fill(c, lg(c, -105, top + 52, 105, top + 144, shade(col, 0.3), col, shade(col, -0.25)))
    K.halftone(s, board, rgba('#FFFFFF', 0.12), 8, 2, 0.5, -105, top + 52, 105, top + 144)
    rrc(c, 0, top + 98, 196, 78, 12)
    stroke(c, rgba('#FFFFFF', 0.6), 2)
    const blink = s.still ? 1 : t > 0.6 && t < 1.1 ? (Math.floor((t - 0.6) / 0.12) % 2 ? 0.3 : 1) : 1
    c.save()
    if (blink > 0.5) K.glow(s, rgba(YEL, 0.9), 14)
    K.circ(c, -72, top + 98, 22)
    fill(c, blink > 0.5 ? K.rg(c, -76, top + 92, 2, 24, '#FFFBD0', YEL) : shade(YEL, -0.4))
    c.restore()
    text(s, '?', -72, top + 99, { size: 30, font: F.black, weight: 900, fill: INK })
    comic(s, s.str('text', '灵魂拷问'), 24, top + 98, 34, '#FFFFFF', shade(col, -0.55), 130)
    c.restore()
  }
})

add({
  id: 'pk-variety-mvp-cup',
  name: 'MVP 奖杯',
  box: [210, 220],
  at: [0.78, 0.26],
  kw: 'MVP 奖杯 冠军 第一 全场最佳 厉害 获胜 夺冠',
  note: '金杯从天上砸下来、落地一震弹两下，背后光芒慢慢转，杯身扫过一道光；底座红缎带写着「MVP」，周围星星闪',
  params: [pText('text', '缎带字', 'MVP'), pColor('accent', '缎带色', RED)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', RED)
    const fu = s.still ? 1 : seg(t, 0, 0.55)
    const y = K.lerp(-180, 0, ease.bounce(fu))
    const tt = s.still ? 0.8 : t
    const cy = -14
    if (fu > 0.6 || s.still) {
      c.save()
      c.globalAlpha *= s.still ? 1 : c01((fu - 0.6) / 0.3)
      c.translate(0, cy - 18)
      c.rotate(tt * 0.3)
      c.fillStyle = rgba('#FFE89A', 0.75)
      K.rays(c, 0, 0, 40, 104, 14, 0, 0.45)
      c.fill()
      c.restore()
    }
    c.save()
    c.translate(0, y)
    const cup = (): void => {
      c.beginPath()
      c.moveTo(-44, cy - 66)
      c.lineTo(44, cy - 66)
      c.bezierCurveTo(42, cy - 12, 26, cy + 14, 0, cy + 18)
      c.bezierCurveTo(-26, cy + 14, -42, cy - 12, -44, cy - 66)
      c.closePath()
    }
    for (const d of [-1, 1]) {
      c.beginPath()
      c.moveTo(d * 42, cy - 54)
      c.bezierCurveTo(d * 78, cy - 54, d * 74, cy - 10, d * 26, cy - 4)
      stroke(c, '#FFFFFF', 13)
      c.beginPath()
      c.moveTo(d * 42, cy - 54)
      c.bezierCurveTo(d * 78, cy - 54, d * 74, cy - 10, d * 26, cy - 4)
      stroke(c, K.gold(c, cy - 60, cy), 7)
    }
    cut(s, cup, { w: 5 })
    cup()
    fill(c, K.gold(c, cy - 66, cy + 18, -44, 44))
    K.gloss(s, cup, cy - 66, cy - 30, 0.45)
    K.glint(s, cup, s.still ? -1 : seg(s.ph(2.2, 0.4), 0, 0.4), 70, 12, 0.7)
    K.softStar(c, 0, cy - 30, 16, 7, 5)
    fill(c, rgba('#FFFFFF', 0.85))
    rr(c, -12, cy + 16, 24, 20, 3)
    fill(c, K.gold(c, cy + 16, cy + 36))
    const base = (): void => rrc(c, 0, cy + 50, 104, 30, 8)
    cut(s, base, { w: 3.5, blur: 6, oy: 3 })
    base()
    fill(c, lg(c, 0, cy + 35, 0, cy + 65, shade(col, 0.25), col, shade(col, -0.3)))
    text(s, s.str('text', 'MVP'), 0, cy + 51, { size: 22, font: F.black, weight: 900, fill: K.gold(c, cy + 40, cy + 62), st: [[shade(col, -0.6), 4]], sp: 3, maxW: 90 })
    c.restore()
    if (!s.still) K.sparks(s, { n: 14, y: cy + 40, t0: 0.2, dur: 0.6, r0: 30, r1: 100, size: 3.4, colors: [YEL, '#FFFFFF', col], kind: 'star', seed: 9 })
    K.twinkle(s, 70, -80, 8, '#FFFFFF', 1.2, 0)
    K.twinkle(s, -74, -20, 6, YEL, 1.5, 0.5)
  }
})

add({
  id: 'pk-variety-gold-mic',
  name: '麦霸',
  box: [230, 200],
  at: [0.24, 0.3],
  kw: '金话筒 麦克风 麦霸 唱歌 K歌 主持 采访 舞台',
  note: '金色话筒从左下甩进来、跟着节奏左右点头，网罩上一道光扫过，右边声波一圈圈往外荡，音符往上飘；底下「麦霸」',
  params: [pText('text', '文字', '麦霸'), pColor('accent', '握柄色', PINK)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', PINK)
    const e = s.in(0.45)
    const tt = s.still ? 0.6 : t
    const beat = s.still ? 0 : Math.sin(tt * TAU * 1.2) * 0.06
    c.save()
    c.translate(-30, 20)
    c.rotate(K.lerp(-1.2, -0.42, ease.back(e, 1.6)) + beat)
    c.globalAlpha *= c01(e * 3)
    rr(c, -10, 10, 20, 70, 9)
    drop(s, 0.35, 8, 4)
    fill(c, lg(c, -10, 0, 10, 0, shade(col, -0.3), col, shade(col, 0.2), shade(col, -0.3)))
    noShadow(c)
    rr(c, -13, 6, 26, 12, 4)
    fill(c, K.gold(c, 6, 18))
    const head = (): void => K.circ(c, 0, -22, 32)
    cut(s, head, { w: 4 })
    head()
    fill(c, K.rg(c, -10, -34, 3, 36, '#FFF6C8', '#E8B850', '#8A6420'))
    c.save()
    head()
    c.clip()
    c.strokeStyle = 'rgba(90,60,10,0.45)'
    c.lineWidth = 1.4
    for (let k = -40; k <= 40; k += 7) {
      c.beginPath()
      c.moveTo(k, -60)
      c.lineTo(k + 40, 20)
      c.moveTo(k + 40, -60)
      c.lineTo(k, 20)
      c.stroke()
    }
    c.restore()
    K.glint(s, head, s.still ? -1 : seg(s.ph(2, 0.3), 0, 0.4), 40, 8, 0.75)
    c.restore()
    for (let k = 0; k < 3; k += 1) {
      const ph = s.still ? 0.3 + k * 0.25 : ((tt * 0.9 + k / 3) % 1)
      c.save()
      c.globalAlpha *= (1 - ph) * 0.9
      c.beginPath()
      c.arc(-6, -24, 40 + ph * 50, -0.75, 0.35)
      stroke(c, k % 2 ? YEL : CYAN, 4)
      c.restore()
    }
    const notes = ['♪', '♫', '♬']
    notes.forEach((n, i) => {
      const ph = s.still ? 0.2 + i * 0.3 : ((tt * 0.6 + i / 3) % 1)
      c.save()
      c.globalAlpha *= Math.sin(ph * PI)
      text(s, n, 40 + ph * 40 + i * 6, -40 - ph * 50, { size: 26, font: F.en, weight: 900, fill: [YEL, PINK, CYAN][i], st: [['#FFFFFF', 5], [INK, 2]] })
      c.restore()
    })
    bounceText(s, s.str('text', '麦霸'), 50, 64, 32, [YEL, '#FFF3A0'], 0.35, 2.5, 120)
  }
})

add({
  id: 'pk-variety-scoreboard',
  name: 'PK 计分牌',
  box: [250, 160],
  at: [0.5, 0.2],
  kw: 'PK 比分 计分牌 对决 比赛 投票 红蓝 battle',
  note: '红蓝两块计分牌从两边撞到中间，中间「VS」闪电劈一下；两边分数从 0 滚到目标值，领先的一边最后亮起王冠',
  params: [pText('num', '红方分数', '86'), pText('num2', '蓝方分数', '72'), pText('text', '红方', '红队'), pText('text2', '蓝方', '蓝队')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const u = s.still ? 1 : ease.out3(seg(t, 0, 0.45))
    const hit = s.still ? 0 : Math.sin(seg(t, 0.4, 0.6) * PI) * 4
    const nu = s.still ? 1 : ease.out3(seg(t, 0.55, 1.4))
    const a = Number(s.str('num', '86')) || 0
    const b = Number(s.str('num2', '72')) || 0
    const sides: Array<[number, string, string, string]> = [
      [-1, RED, s.str('text', '红队'), s.str('num', '86')],
      [1, '#2E7BFF', s.str('text2', '蓝队'), s.str('num2', '72')]
    ]
    for (const [d, col, name, num] of sides) {
      c.save()
      c.translate(d * (K.lerp(160, 58, u) + hit), 0)
      const card = (): void => rrc(c, 0, 4, 104, 98, 16)
      cut(s, card, { w: 4.5 })
      card()
      fill(c, lg(c, 0, -45, 0, 53, shade(col, 0.25), col, shade(col, -0.35)))
      K.gloss(s, card, -45, -10, 0.3)
      text(s, name, 0, -28, { size: 15, font: F.hei, weight: 900, fill: '#FFFFFF', sp: 2, maxW: 90 })
      rrc(c, 0, 16, 84, 52, 10)
      fill(c, 'rgba(0,0,0,0.35)')
      text(s, K.countUp(num, nu), 0, 17, { size: 38, font: F.cond, weight: 700, fill: '#FFFFFF', maxW: 76 })
      const lead = (d < 0 ? a > b : b > a) && nu >= 1
      if (lead) {
        const ce = s.still ? 1 : ease.back(seg(t, 1.4, 1.65), 2.4)
        c.save()
        K.scaleAt(c, 0, -58, Math.max(0.001, ce))
        K.roundPoly(c, [[-22, -46], [-22, -66], [-10, -54], [0, -70], [10, -54], [22, -66], [22, -46]], 3)
        fill(c, K.gold(c, -70, -46))
        c.restore()
      }
      c.restore()
    }
    const ve = s.still ? 1 : seg(t, 0.4, 0.62)
    if (ve > 0) {
      c.save()
      K.scaleAt(c, 0, 4, K.popScale(ve, 0.2, 3))
      cut(s, () => K.poly(c, [6, -40, -14, 4, -2, 6, -10, 44, 16, -4, 2, -6, 10, -40]), { w: 3.5 })
      K.poly(c, [6, -40, -14, 4, -2, 6, -10, 44, 16, -4, 2, -6, 10, -40])
      fill(c, lg(c, 0, -40, 0, 44, '#FFFFFF', YEL, ORANGE))
      comic(s, 'VS', 0, 4, 30, lg(c, 0, -15, 0, 15, '#FFFFFF', YEL), INK, 60, F.black)
      c.restore()
    }
  }
})

add({
  id: 'pk-variety-six-card',
  name: '举牌 666',
  box: [210, 220],
  at: [0.24, 0.62],
  kw: '666 六六六 厉害 牛 举牌 打call 应援 支持',
  note: '一只手把「666」应援牌从下面举起来，然后左右用力挥，牌子边上的小灯一圈圈闪，挥到两头会甩出动感线',
  params: [pText('text', '牌子字', '666'), pColor('accent', '牌子色', YEL)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', YEL)
    const up = s.still ? 1 : ease.back(seg(t, 0, 0.45), 1.6)
    const tt = s.still ? 0 : t
    const wave = Math.sin(tt * TAU * 1.5) * 0.22 * c01((tt - 0.4) / 0.2)
    c.save()
    c.translate(0, K.lerp(160, 0, up))
    K.rotAt(c, 0, 96, wave)
    rr(c, -6, 0, 12, 92, 4)
    fill(c, lg(c, -6, 0, 6, 0, '#9C6A3A', '#D9A066', '#7A4A22'))
    const card = (): void => rrc(c, 0, -36, 168, 104, 18)
    cut(s, card, { w: 5 })
    card()
    fill(c, lg(c, -84, -88, 84, 16, shade(col, 0.45), col, shade(col, -0.2)))
    for (let i = 0; i < 16; i += 1) {
      const u = i / 16
      const per = 2 * (168 + 104)
      let d = u * per
      let x = 0
      let y = 0
      if (d < 168) {
        x = -84 + d
        y = -88 + 8
      } else if ((d -= 168) < 104) {
        x = 84 - 8
        y = -88 + d
      } else if ((d -= 104) < 168) {
        x = 84 - d
        y = 16 - 8
      } else {
        d -= 168
        x = -84 + 8
        y = 16 - d
      }
      const on = s.still ? i % 2 === 0 : (Math.floor(tt * 6) + i) % 2 === 0
      K.circ(c, K.clamp(x, -76, 76), K.clamp(y, -80, 8), 3.4)
      fill(c, on ? '#FFFFFF' : rgba('#FFFFFF', 0.35))
    }
    comic(s, s.str('text', '666'), 0, -36, 64, lg(c, 0, -32, 0, 32, '#FF5A6E', RED), shade(RED, -0.5), 140, F.black)
    c.save()
    c.translate(10, 92)
    const fist = (): void => {
      c.beginPath()
      rr(c, -24, -18, 40, 34, 14)
    }
    cut(s, fist, { w: 3.5, blur: 5, oy: 2 })
    fist()
    fill(c, lg(c, 0, -18, 0, 16, '#FFE0C2', '#F4B184'))
    c.strokeStyle = 'rgba(160,90,50,0.6)'
    c.lineWidth = 1.6
    for (const y of [-8, 0, 8]) {
      c.beginPath()
      c.moveTo(-18, y)
      c.lineTo(-6, y)
      c.stroke()
    }
    c.restore()
    c.restore()
    if (!s.still && Math.abs(wave) > 0.18) {
      const side = Math.sign(wave)
      c.save()
      c.globalAlpha *= (Math.abs(wave) - 0.18) / 0.04
      K.speedLines(c, side * 96, -40, side * 26, 12, 3, '#FFFFFF', 3)
      c.restore()
    }
  }
})

add({
  id: 'pk-variety-bgm-horn',
  name: 'BGM 起',
  box: [240, 190],
  at: [0.24, 0.22],
  kw: 'BGM 音乐 音响 响起 起音乐 嗨 蹦迪 喇叭',
  note: '复古收录机的两个喇叭跟着鼓点一鼓一鼓（中心振膜往外顶），顶上的音量灯条跳动，音符从喇叭里蹦出来；上方「BGM 起！」',
  params: [pText('text', '文字', 'BGM 起！'), pColor('accent', '机身色', PINK)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', PINK)
    const e = ease.back(s.in(0.4), 1.8)
    const tt = s.still ? 0.3 : t
    const beat = s.still ? 0.5 : Math.pow(Math.max(0, Math.sin(tt * TAU * 2)), 4)
    const cy = 16
    c.save()
    K.scaleAt(c, 0, cy, Math.max(0.001, e) * (1 + beat * 0.025))
    c.beginPath()
    c.moveTo(-62, cy - 40)
    c.quadraticCurveTo(0, cy - 78, 62, cy - 40)
    stroke(c, '#FFFFFF', 9)
    c.beginPath()
    c.moveTo(-62, cy - 40)
    c.quadraticCurveTo(0, cy - 78, 62, cy - 40)
    stroke(c, INK, 4)
    const body = (): void => rrc(c, 0, cy, 200, 92, 18)
    cut(s, body, { w: 5 })
    body()
    fill(c, lg(c, -100, cy - 46, 100, cy + 46, shade(col, 0.3), col, shade(col, -0.3)))
    K.gloss(s, body, cy - 46, cy - 14, 0.3)
    rrc(c, 0, cy - 26, 64, 22, 5)
    fill(c, INK)
    for (let i = 0; i < 8; i += 1) {
      const v = s.still ? 0.4 + 0.5 * Math.abs(Math.sin(i * 1.7)) : 0.25 + 0.75 * Math.abs(K.noise(tt * 5 + i * 0.7, 3))
      const h = 3 + 13 * v
      rr(c, -28 + i * 7.2, cy - 18 - h, 5, h, 1.5)
      fill(c, i < 5 ? GREEN : i < 7 ? YEL : RED)
    }
    for (const d of [-1, 1]) {
      const x = d * 64
      K.circ(c, x, cy + 6, 32)
      fill(c, INK)
      K.circ(c, x, cy + 6, 27)
      fill(c, K.rg(c, x - 8, cy - 2, 2, 28, '#5A5466', '#2A2433'))
      for (const r of [20, 13]) {
        K.circ(c, x, cy + 6, r * (1 + beat * 0.08))
        stroke(c, rgba('#FFFFFF', 0.25), 1.4)
      }
      K.circ(c, x, cy + 6, 8 + beat * 3)
      fill(c, K.rg(c, x - 2, cy + 4, 1, 10, '#FFFFFF', col))
    }
    c.restore()
    const notes = ['♪', '♫', '♬', '♪']
    notes.forEach((n, i) => {
      const ph = s.still ? 0.25 + i * 0.18 : ((tt * 0.7 + i / 4) % 1)
      const side = i % 2 ? 1 : -1
      c.save()
      c.globalAlpha *= Math.sin(ph * PI)
      text(s, n, side * (70 + ph * 40), cy - 20 - ph * 70, { size: 26, font: F.en, weight: 900, fill: [YEL, CYAN, '#FFFFFF', PINK][i], st: [['#FFFFFF', 5], [INK, 2.4]] })
      c.restore()
    })
    bounceText(s, s.str('text', 'BGM 起！'), 0, -70, 30, [YEL, CYAN], 0.3, 3, 200)
  }
})

add({
  id: 'pk-variety-magnifier-stare',
  name: '盯',
  box: [220, 200],
  at: [0.76, 0.34],
  kw: '盯 放大镜 细节 观察 看这里 盯着 仔细看 发现',
  note: '放大镜晃悠悠地移过来，镜片里一只大眼睛眨一下、眼珠左右来回盯，镜片边缘一道高光；旁边一个大大的「盯」',
  params: [pText('text', '大字', '盯'), pColor('accent', '镜框色', GREEN)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', GREEN)
    const e = ease.out3(s.in(0.5))
    const tt = s.still ? 0.4 : t
    const look = Math.sin(tt * TAU * 0.7) * 10
    const blink = s.still ? 0 : Math.max(Math.exp(-Math.pow((t - 0.9) / 0.05, 2)), Math.exp(-Math.pow((t - 2.4) / 0.05, 2)))
    const lx = K.lerp(-120, -26, e) + Math.sin(tt * 1.3) * 4
    const ly = -6 + Math.cos(tt * 1.1) * 3
    c.save()
    c.globalAlpha *= c01(e * 2)
    c.save()
    c.translate(lx + 38, ly + 38)
    c.rotate(-0.8)
    rr(c, -8, 0, 16, 62, 7)
    drop(s, 0.4, 8, 4)
    fill(c, lg(c, -8, 0, 8, 0, shade(col, -0.35), col, shade(col, -0.35)))
    noShadow(c)
    c.restore()
    const lens = (): void => K.circ(c, lx, ly, 50)
    cut(s, lens, { w: 4 })
    c.save()
    lens()
    c.clip()
    c.fillStyle = K.rg(c, lx, ly, 4, 50, '#FFFFFF', '#EAF6FF', '#C9DCEB')
    c.fillRect(lx - 50, ly - 50, 100, 100)
    const eh = 24 * (1 - blink)
    c.beginPath()
    c.moveTo(lx - 36, ly)
    c.quadraticCurveTo(lx, ly - eh * 2, lx + 36, ly)
    c.quadraticCurveTo(lx, ly + eh * 2, lx - 36, ly)
    c.closePath()
    fill(c, '#FFFFFF')
    c.save()
    c.clip()
    K.circ(c, lx + look, ly, 17)
    fill(c, K.rg(c, lx + look - 4, ly - 4, 2, 18, '#7FD0FF', '#2E6FD6'))
    K.circ(c, lx + look, ly, 8)
    fill(c, INK)
    K.circ(c, lx + look - 5, ly - 5, 4)
    fill(c, '#FFFFFF')
    c.restore()
    c.beginPath()
    c.moveTo(lx - 36, ly)
    c.quadraticCurveTo(lx, ly - eh * 2, lx + 36, ly)
    c.quadraticCurveTo(lx, ly + eh * 2, lx - 36, ly)
    c.closePath()
    stroke(c, INK, 3)
    c.restore()
    K.circ(c, lx, ly, 50)
    stroke(c, lg(c, lx - 50, ly - 50, lx + 50, ly + 50, shade(col, 0.4), col, shade(col, -0.35)), 10)
    c.beginPath()
    c.arc(lx, ly, 40, PI * 1.1, PI * 1.45)
    stroke(c, 'rgba(255,255,255,0.85)', 4)
    c.restore()
    const te = s.still ? 1 : ease.back(seg(t, 0.5, 0.8), 2.4)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 70, -50, Math.max(0.001, te))
      c.translate(70, -50)
      c.rotate(0.12)
      comic(s, s.str('text', '盯'), 0, 0, 48, lg(c, 0, -24, 0, 24, '#FF8A9A', RED), shade(RED, -0.5), 80)
      c.restore()
    }
  }
})

add({
  id: 'pk-variety-shock-lightning',
  name: '晴天霹雳',
  box: [220, 220],
  at: [0.5, 0.24],
  kw: '闪电 霹雳 震惊 雷劈 晴天霹雳 惊讶 打击 崩溃',
  note: '一道闪电从天上劈下来，整个画面白光一闪，落点炸开冲击环和碎石；下方「晴天霹雳」被劈得一震一震',
  params: [pText('text', '文字', '晴天霹雳'), pColor('accent', '闪电色', YEL)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', YEL)
    const hit = 0.32
    const strike = s.still ? 1 : ease.out2(seg(t, 0.1, hit))
    const flash = s.still ? 0 : 1 - seg(t, hit, hit + 0.25)
    const tt = s.still ? 1 : t
    const bolt: Pt[] = [
      [16, -110],
      [-18, -44],
      [10, -40],
      [-22, 26],
      [6, 20],
      [-12, 70]
    ]
    if (flash > 0 && t >= hit) {
      c.save()
      c.globalAlpha *= flash * 0.8
      K.circ(c, 0, 0, 150)
      fill(c, K.rg(c, -10, 40, 0, 150, 'rgba(255,255,240,0.95)', 'rgba(255,240,150,0.3)', 'rgba(255,240,150,0)'))
      c.restore()
    }
    if (strike > 0) {
      const flicker = s.still ? 1 : 0.75 + 0.25 * (Math.sin(tt * 50) > 0 ? 1 : 0)
      c.save()
      c.globalAlpha *= flicker
      K.glow(s, rgba(col, 0.95), 18)
      K.trim(c, bolt, strike)
      stroke(c, '#FFFFFF', 15, 'butt')
      noShadow(c)
      K.trim(c, bolt, strike)
      stroke(c, col, 9, 'butt')
      K.trim(c, bolt, strike)
      stroke(c, '#FFFFFF', 3, 'butt')
      c.restore()
    }
    if (!s.still) {
      K.ring(s, -12, 70, hit, 10, 90, '#FFFFFF', 5, 0.5)
      K.sparks(s, { n: 12, x: -12, y: 70, t0: hit, dur: 0.6, r0: 6, r1: 60, size: 3.4, colors: [col, '#FFFFFF', ORANGE], kind: 'line', seed: 13 })
    }
    const te = s.still ? 1 : seg(t, hit, hit + 0.25)
    if (te > 0) {
      const jolt = s.still ? 0 : (1 - seg(t, hit, hit + 0.6)) * Math.sin(t * 70) * 4
      c.save()
      c.translate(jolt, 0)
      K.scaleAt(c, 0, 90, K.popScale(te, 0.3, 2.6))
      comic(s, s.str('text', '晴天霹雳'), 0, 92, 34, lg(c, 0, 75, 0, 109, '#FFFFFF', col), shade(ORANGE, -0.4), 200)
      c.restore()
    }
  }
})

add({
  id: 'pk-variety-toe-dig',
  name: '脚趾抠地',
  box: [240, 200],
  at: [0.5, 0.74],
  kw: '脚趾抠地 尴尬 社死 抠出三室一厅 脚趾 尴尬癌 地缝',
  note: '卷着裤脚的光脚丫踩在木地板上，脚趾一下下使劲往里抠，地板被抠出裂缝和爪痕、木屑乱飞，最后旁边「嘣」地冒出一栋小房子：抠出三室一厅',
  params: [
    pText('text', '文字', '抠出三室一厅'),
    pColor('accent', '地板色', '#C98A4E'),
    pColor('accent2', '裤脚色', '#4A72C4'),
    pColor('skin', '肤色', '#F7BC94'),
    pColor('roof', '房顶色', '#FF3344')
  ],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const wood = s.col('accent', '#C98A4E')
    const jeans = s.col('accent2', '#4A72C4')
    const skin = s.col('skin', '#F7BC94')
    const line = shade(skin, -0.42)
    const e = ease.out3(s.in(0.35))
    const tt = s.still ? 0.5 : t
    const dig = s.still ? 1 : seg(t, 0.3, 1.4)
    const scratch = s.still ? 0 : Math.sin(tt * TAU * 3) * c01((t - 0.3) / 0.2) * (1 - seg(t, 1.6, 1.8))
    const gy = 36
    c.save()
    c.globalAlpha *= e
    const floor = (): void => K.poly(c, [-112, gy, 112, gy, 96, gy + 46, -96, gy + 46])
    cut(s, floor, { w: 4 })
    floor()
    fill(c, lg(c, 0, gy, 0, gy + 46, shade(wood, 0.15), shade(wood, -0.25)))
    c.strokeStyle = rgba(shade(wood, -0.55), 0.5)
    c.lineWidth = 1.4
    c.beginPath()
    for (const y of [gy + 15, gy + 31]) {
      c.moveTo(-108 + (y - gy) * 0.35, y)
      c.lineTo(108 - (y - gy) * 0.35, y)
    }
    for (const x of [-60, 0, 60]) {
      c.moveTo(x, gy)
      c.lineTo(x * 0.86, gy + 46)
    }
    c.stroke()
    if (dig > 0) {
      const crack = K.wobble(K.bez([-34, gy + 30], [6, gy + 19], [48, gy + 40], [100, gy + 24], 16), 2.2, 4)
      K.trim(c, crack, dig)
      stroke(c, '#2A160A', 3.4)
      K.trim(c, crack, dig)
      stroke(c, rgba('#FFE7C0', 0.35), 1)
      // 脚趾尖前面的爪痕
      for (let i = 0; i < 3; i += 1) {
        const x0 = 36 + i * 10
        const y0 = gy + 16 + i * 2.5
        c.beginPath()
        c.moveTo(x0, y0 + 7)
        c.lineTo(x0 + 9 * dig, y0 + 7 - 7 * dig)
        stroke(c, '#2A160A', 2.6)
      }
    }
    c.restore()
    if (!s.still && dig > 0 && dig < 1) {
      for (let i = 0; i < 6; i += 1) {
        const ph = ((tt * 3 + i / 6) % 1)
        c.save()
        c.globalAlpha *= 1 - ph
        rr(c, 24 + (i % 3) * 12 + ph * (i % 2 ? 30 : -18), gy + 6 - Math.sin(ph * PI) * 30, 6, 2.8, 1)
        fill(c, shade(wood, 0.2))
        c.restore()
      }
    }
    // 腿 + 光脚（侧面，脚尖朝右）
    c.save()
    c.globalAlpha *= e
    c.translate(scratch * 1.2, 0)
    const legSub = (): void => {
      c.moveTo(-79, -36)
      c.lineTo(-45, -36)
      c.lineTo(-44, 12)
      c.lineTo(-76, 16)
      c.closePath()
    }
    const footSub = (): void => {
      c.moveTo(-74, 8)
      c.bezierCurveTo(-90, 20, -90, 47, -70, 52)
      c.quadraticCurveTo(-52, 57, -40, 50)
      c.quadraticCurveTo(-20, 41, -4, 52)
      c.quadraticCurveTo(10, 57, 14, 45)
      c.lineTo(18, 22)
      c.bezierCurveTo(4, 15, -30, 22, -46, 4)
      c.closePath()
    }
    // 脚趾：先画远处的小趾，大脚趾压在最前；绕趾根转动表现“抠”
    const toes: Array<[number, number, number]> = [
      [18, -20, 0.6],
      [12, -13, 0.72],
      [6, -7, 0.85],
      [0, 0, 1]
    ]
    /** closed = false 时不画趾根那条直边 */
    const toeSub = ([dx, dy, k]: [number, number, number], i: number, closed = true): void => {
      c.save()
      c.translate(-2 + dx, 42 + dy)
      c.rotate(scratch * 0.17 * (i % 2 ? 1 : -1))
      c.scale(k, k)
      c.moveTo(-4, -12)
      c.bezierCurveTo(15, -17, 36, -10, 35, 5)
      c.bezierCurveTo(35, 16, 22, 18, 18, 9)
      c.bezierCurveTo(14, 3, 6, 7, -4, 10)
      if (closed) c.closePath()
      c.restore()
    }
    cut(s, () => {
      c.beginPath()
      legSub()
      footSub()
      toes.forEach((toe, i) => toeSub(toe, i))
    }, { w: 4, blur: 6, oy: 3 })
    const sk = lg(c, 0, 0, 0, 56, shade(skin, 0.4), skin, shade(skin, -0.1))
    c.beginPath()
    legSub()
    fill(c, lg(c, -79, 0, -44, 0, shade(jeans, -0.2), shade(jeans, 0.15), shade(jeans, -0.25)))
    stroke(c, shade(jeans, -0.5), 2)
    c.beginPath()
    footSub()
    fill(c, sk)
    stroke(c, line, 2.2)
    toes.forEach((toe, i) => {
      c.beginPath()
      toeSub(toe, i)
      fill(c, sk)
      c.beginPath()
      toeSub(toe, i, false)
      stroke(c, line, 2.2)
    })
    // 大脚趾指甲
    c.save()
    c.translate(-2, 42)
    c.rotate(scratch * 0.17)
    K.ell(c, 28, -2, 3.6, 6, -0.7)
    fill(c, shade(skin, 0.55))
    stroke(c, line, 1.4)
    c.restore()
    // 脚踝高光
    K.ell(c, -66, 30, 5, 11, 0.35)
    fill(c, rgba('#FFFFFF', 0.45))
    // 卷起来的裤脚
    rr(c, -83, 0, 43, 15, 6)
    fill(c, lg(c, -83, 0, -40, 0, shade(jeans, 0.05), shade(jeans, 0.45), shade(jeans, 0.05)))
    stroke(c, shade(jeans, -0.5), 2)
    c.restore()
    const he = s.still ? 1 : ease.back(seg(t, 1.35, 1.65), 2.2)
    if (he > 0) {
      const hx = 80
      c.save()
      K.scaleAt(c, hx, gy + 20, Math.max(0.001, he))
      const house = (): void => K.poly(c, [hx - 24, gy + 20, hx - 24, gy - 14, hx, gy - 36, hx + 24, gy - 14, hx + 24, gy + 20])
      cut(s, house, { w: 3.5 })
      rr(c, hx - 20, gy - 14, 40, 34, 2)
      fill(c, '#FFF6E6')
      K.poly(c, [hx - 28, gy - 12, hx, gy - 40, hx + 28, gy - 12])
      fill(c, s.col('roof', '#FF3344'))
      rr(c, hx - 5, gy + 2, 10, 18, 1.5)
      fill(c, '#8A5A2B')
      rr(c, hx - 17, gy - 8, 9, 9, 1)
      fill(c, CYAN)
      rr(c, hx + 8, gy - 8, 9, 9, 1)
      fill(c, CYAN)
      c.restore()
      bounceText(s, s.str('text', '抠出三室一厅'), 0, -64, 24, [YEL, ORANGE], 1.45, 2, 220)
    }
  }
})

add({
  id: 'pk-variety-os-bubble',
  name: '内心 OS',
  box: [250, 170],
  at: [0.5, 0.7],
  kw: '内心OS OS 心声 吐槽 想法 内心独白 心理活动 弹幕',
  note: '思考云一节节冒出来，云里的吐槽一个字一个字打出来、光标闪烁，左上角紫色「OS」小标贴着歪一点',
  params: [pText('text', '吐槽', '这也行？'), pColor('accent', '标签色', PURPLE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', PURPLE)
    const pops = [0.0, 0.1, 0.22].map((t0) => (s.still ? 1 : ease.back(seg(t, t0, t0 + 0.28), 2.2)))
    const dots: Array<[number, number, number]> = [
      [-110, 66, 6],
      [-92, 48, 10]
    ]
    dots.forEach(([x, y, r], i) => {
      if (pops[i] <= 0) return
      c.save()
      K.scaleAt(c, x, y, pops[i])
      drop(s, 0.3, 5, 2)
      K.circ(c, x, y, r)
      fill(c, '#FFFFFF')
      c.restore()
    })
    if (pops[2] <= 0) return
    c.save()
    K.scaleAt(c, -60, 30, pops[2])
    c.translate(0, s.osc(2.4) * 2)
    const cl = (): void => K.cloud(c, 10, -4, 200, 108)
    cut(s, cl, { w: 4.5, edge: INK })
    cl()
    fill(c, lg(c, 0, -60, 0, 50, '#FFFFFF', '#EEE8FF'))
    const str = s.str('text', '这也行？')
    const list = [...str]
    const n = s.still ? list.length : Math.min(list.length, Math.floor(seg(t, 0.45, 0.45 + list.length * 0.12) * list.length + 0.001))
    const shown = list.slice(0, n).join('')
    const w = shown ? text(s, shown, 14, 0, { size: 30, font: F.fun, weight: 900, fill: INK, maxW: 150 }) : 0
    if (!s.still && Math.floor(t * 2.6) % 2 === 0) {
      rr(c, 14 + Math.min(w, 150) / 2 + 4, -14, 3, 28, 1.5)
      fill(c, col)
    }
    c.save()
    c.translate(-70, -42)
    c.rotate(-0.18)
    const tag = (): void => rrc(c, 0, 0, 48, 26, 8)
    cut(s, tag, { w: 3, blur: 5, oy: 2 })
    tag()
    fill(c, lg(c, 0, -13, 0, 13, shade(col, 0.25), col))
    text(s, 'OS', 0, 1, { size: 16, font: F.black, weight: 900, fill: '#FFFFFF' })
    c.restore()
    c.restore()
  }
})

add({
  id: 'pk-variety-buzzer',
  name: '抢答',
  box: [220, 210],
  at: [0.5, 0.3],
  kw: '抢答 抢答器 按铃 答题 知识竞赛 答对了 快问快答 叮',
  note: '一只手「啪」地拍下红色抢答器，按钮被压扁、顶上的警灯开始转圈闪，冒出一个大大的「叮！」，下方「抢答」',
  params: [pText('text', '文字', '抢答！'), pText('text2', '音效字', '叮！'), pColor('accent', '按钮色', RED)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', RED)
    const e = ease.back(s.in(0.35), 1.8)
    const hit = 0.6
    const press = s.still ? 0.5 : t < hit - 0.12 ? 0 : t < hit ? (t - (hit - 0.12)) / 0.12 : Math.max(0, 1 - (t - hit) / 0.25)
    const lit = s.still || t >= hit
    const tt = s.still ? 0.4 : t
    const cy = 30
    c.save()
    K.scaleAt(c, 0, cy + 40, Math.max(0.001, e))
    if (lit) {
      const a = tt * 6
      c.save()
      c.globalAlpha *= 0.55
      for (const d of [-1, 1]) {
        c.beginPath()
        c.moveTo(0, cy - 74)
        c.arc(0, cy - 74, 120, a + (d > 0 ? 0 : PI) - 0.25, a + (d > 0 ? 0 : PI) + 0.25)
        c.closePath()
        fill(c, K.rg(c, 0, cy - 74, 0, 120, rgba(ORANGE, 0.85), rgba(ORANGE, 0)))
      }
      c.restore()
    }
    rr(c, -10, cy - 74, 20, 22, 5)
    fill(c, lit ? K.rg(c, -2, cy - 68, 1, 16, '#FFFFFF', ORANGE) : '#7A3A1A')
    rr(c, -14, cy - 54, 28, 6, 2)
    fill(c, '#3A3D45')
    const base = (): void => {
      c.beginPath()
      c.moveTo(-66, cy + 40)
      c.lineTo(-56, cy)
      c.lineTo(56, cy)
      c.lineTo(66, cy + 40)
      c.closePath()
    }
    cut(s, base, { w: 4.5 })
    base()
    fill(c, lg(c, -66, 0, 66, 0, '#2A2D36', '#4A4F5C', '#2A2D36'))
    K.ell(c, 0, cy, 56, 12)
    fill(c, '#5A606C')
    const bh = 26 * (1 - press * 0.55)
    K.ell(c, 0, cy - bh, 42, 11)
    c.beginPath()
    c.moveTo(-42, cy - bh)
    c.lineTo(-42, cy - 2)
    c.ellipse(0, cy - 2, 42, 10, 0, PI, 0, true)
    c.lineTo(42, cy - bh)
    c.closePath()
    fill(c, lg(c, -42, 0, 42, 0, shade(col, -0.35), col, shade(col, 0.15), shade(col, -0.35)))
    K.ell(c, 0, cy - bh, 42, 11)
    fill(c, K.rg(c, -12, cy - bh - 4, 2, 44, shade(col, 0.5), col))
    c.restore()
    const hy = cy - bh - 14 - (s.still ? 0 : (1 - c01((t - (hit - 0.3)) / 0.2)) * 60)
    if (!s.still && t > hit - 0.35 && t < hit + 0.6) {
      c.save()
      c.globalAlpha *= 1 - seg(t, hit + 0.3, hit + 0.6)
      K.hand(s, 6, hy + 40, 1.2, PI)
      c.restore()
    }
    if (lit) {
      const de = s.still ? 1 : ease.back(seg(t, hit, hit + 0.3), 2.6)
      c.save()
      K.scaleAt(c, 60, -60, Math.max(0.001, de))
      c.translate(60, -60)
      c.rotate(0.15)
      comic(s, s.str('text2', '叮！'), 0, 0, 36, lg(c, 0, -18, 0, 18, '#FFFFFF', YEL), ORANGE, 90)
      c.restore()
      if (!s.still) K.sparks(s, { n: 10, y: cy - 20, t0: hit, dur: 0.5, r0: 40, r1: 90, size: 3.4, colors: [YEL, '#FFFFFF', col], kind: 'star', seed: 17 })
    }
    bounceText(s, s.str('text', '抢答！'), 0, 98, 28, ['#FFFFFF', '#FFE1E4'], 0.2, 2, 160)
  }
})

// ── 卡通手 ──────────────────────────────────────────────────────────────

const SKIN0 = '#FFE48A'
const SKIN1 = '#FFC23D'
const SKIN2 = '#F0961C'

/** 竖大拇指的拳头：拇指朝上、四指横叠在右侧，原点在拳心 */
function thumbsUp(s: S, sleeve: string): void {
  const c = s.c
  const thumb = (): void => {
    c.save()
    c.translate(-10, -30)
    c.rotate(0.16)
    K.rrSub(c, -13, -34, 26, 62, 13)
    c.restore()
  }
  const finger = (i: number): void => K.rrSub(c, 0, -6 + i * 15, 46 - i * 3, 15, 7.5)
  cut(s, () => {
    c.beginPath()
    K.rrSub(c, -64, -8, 30, 66, 8)
    K.rrSub(c, -38, -12, 60, 66, 16)
    thumb()
    for (let i = 0; i < 4; i += 1) finger(i)
  }, { w: 5 })
  const sk = lg(c, 0, -64, 0, 56, SKIN0, SKIN1, SKIN2)
  rr(c, -64, -8, 30, 66, 8)
  fill(c, lg(c, -64, 0, -34, 0, shade(sleeve, 0.3), sleeve, shade(sleeve, -0.3)))
  stroke(c, INK, 3)
  rr(c, -64, 8, 30, 7, 0)
  fill(c, rgba('#FFFFFF', 0.85))
  const palm = (): void => rr(c, -38, -12, 60, 66, 16)
  palm()
  fill(c, sk)
  stroke(c, INK, 3)
  K.gloss(s, palm, -12, 24, 0.32)
  c.beginPath()
  thumb()
  fill(c, sk)
  stroke(c, INK, 3)
  c.save()
  c.translate(-10, -30)
  c.rotate(0.16)
  rr(c, -7.5, -30, 15, 13, 6)
  fill(c, rgba('#FFFFFF', 0.62))
  stroke(c, rgba(INK, 0.35), 1.6)
  rr(c, -9, -12, 4, 24, 2)
  fill(c, rgba('#FFFFFF', 0.4))
  c.restore()
  for (let i = 0; i < 4; i += 1) {
    c.beginPath()
    finger(i)
    fill(c, sk)
    stroke(c, INK, 3)
    K.ell(c, 46 - i * 3 - 10, -6 + i * 15 + 4.6, 5.5, 2.3)
    fill(c, rgba('#FFFFFF', 0.55))
  }
}

/** 比心手：握拳，食指从拳心斜向右上、拇指从右侧斜向左上，指尖前方交叉成一个清楚的小叉；原点在拳心 */
function fingerHeartHand(s: S, sleeve: string): void {
  const c = s.c
  /** 两点之间的圆头手指（只加子路径） */
  const finger = (x0: number, y0: number, x1: number, y1: number, w: number): void => {
    const len = Math.hypot(x1 - x0, y1 - y0)
    c.save()
    c.translate((x0 + x1) / 2, (y0 + y1) / 2)
    c.rotate(Math.atan2(y1 - y0, x1 - x0))
    K.rrSub(c, -len / 2 - w / 2, -w / 2, len + w, w, w / 2)
    c.restore()
  }
  const index = (): void => finger(-13, 6, 13, -48, 17)
  const thumb = (): void => finger(22, 14, -12, -46, 20)
  cut(s, () => {
    c.beginPath()
    K.rrSub(c, -27, 40, 54, 24, 7)
    K.rrSub(c, -31, -8, 62, 54, 18)
    index()
    thumb()
  }, { w: 5 })
  const sk = lg(c, 0, -56, 0, 46, SKIN0, SKIN1, SKIN2)
  rr(c, -27, 40, 54, 24, 7)
  fill(c, lg(c, -27, 0, 27, 0, shade(sleeve, -0.3), sleeve, shade(sleeve, 0.3), shade(sleeve, -0.3)))
  stroke(c, INK, 3)
  rr(c, -27, 49, 54, 5, 0)
  fill(c, rgba('#FFFFFF', 0.85))
  c.beginPath()
  index()
  fill(c, sk)
  stroke(c, INK, 3)
  const fist = (): void => rr(c, -31, -8, 62, 54, 18)
  fist()
  fill(c, sk)
  stroke(c, INK, 3)
  K.gloss(s, fist, -8, 14, 0.3)
  // 中指、无名指、小指蜷在掌心
  for (let i = 0; i < 3; i += 1) {
    rrc(c, -6 + i, 7 + i * 13, 46 - i * 4, 13, 6.5)
    fill(c, sk)
    stroke(c, INK, 2.6)
    K.ell(c, -18 + i * 2, 4 + i * 13, 5, 2)
    fill(c, rgba('#FFFFFF', 0.5))
  }
  // 拇指压在食指前面，交叉点露在拳头上方
  c.beginPath()
  thumb()
  fill(c, sk)
  stroke(c, INK, 3)
  c.save()
  c.translate(-8.5, -40)
  c.rotate(Math.atan2(-60, -34) + PI / 2)
  rr(c, -5.5, -6, 11, 12, 5)
  fill(c, rgba('#FFFFFF', 0.62))
  stroke(c, rgba(INK, 0.35), 1.6)
  c.restore()
}

add({
  id: 'pk-variety-like-hand',
  name: '绝了',
  box: [240, 240],
  at: [0.5, 0.32],
  kw: '绝了 点赞 大拇指 牛 厉害 优秀 给力 好评 赞 太强了',
  note: '金色大拇指从下方甩上来、「咚」地顶到位，迸出一圈星星和冲击环；背后光芒慢慢转，之后每隔一会儿用力点一下，「绝了！」逐字弹出',
  params: [pText('text', '文字', '绝了！'), pColor('accent', '袖口色', PINK)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', PINK)
    const e = s.in(0.42)
    const hit = 0.42
    const halo = s.still ? 1 : ease.out3(seg(t, hit - 0.05, hit + 0.45))
    if (halo > 0) {
      c.save()
      c.translate(0, -14)
      c.scale(halo, halo)
      c.save()
      c.rotate(s.still ? 0.1 : t * 0.35)
      K.rays(c, 0, 0, 40, 122, 14, 0, 0.5, 4)
      fill(c, K.rg(c, 0, 0, 30, 122, rgba(YEL, 0.95), rgba(YEL, 0.5), rgba(YEL, 0)))
      c.restore()
      for (let i = 0; i < 9; i += 1) {
        const a = (i / 9) * TAU + (s.still ? 0.3 : -t * 0.5)
        K.spark(c, Math.cos(a) * 100, Math.sin(a) * 100, i % 3 ? 5 : 8, 0.24, 0)
        fill(c, i % 2 ? '#FFFFFF' : YEL)
      }
      c.restore()
    }
    const lift = s.still ? 0 : (1 - ease.out3(e)) * 120
    const rot0 = s.still ? -0.1 : K.lerp(-0.75, -0.1, ease.back(e, 2))
    const kick = s.still ? 0 : Math.sin(seg(t, hit, hit + 0.3) * PI) * 0.15
    const cyc = t - 1.1
    const pump = s.still || cyc < 0 ? 0 : Math.sin(c01((cyc % 1.5) / 0.32) * PI)
    c.save()
    c.translate(0, lift - 12)
    K.scaleAt(c, 0, 40, 1 + kick + pump * 0.08)
    K.rotAt(c, 0, 40, rot0 - pump * 0.14)
    c.translate(9, 0)
    thumbsUp(s, col)
    const wig = s.still ? 1 : Math.max(pump, Math.sin(seg(t, hit, hit + 0.45) * PI))
    if (wig > 0.05) {
      c.save()
      c.globalAlpha *= wig
      for (const d of [-1, 1]) {
        for (const [r, w] of [[30, 0.26], [44, 0.2]] as const) {
          c.beginPath()
          c.arc(-5, -64, r, -PI / 2 + d * 0.62 - w, -PI / 2 + d * 0.62 + w)
          stroke(c, '#FFFFFF', 7.5)
          c.beginPath()
          c.arc(-5, -64, r, -PI / 2 + d * 0.62 - w, -PI / 2 + d * 0.62 + w)
          stroke(c, INK, 3.4)
        }
      }
      c.restore()
    }
    c.restore()
    K.ring(s, 0, -20, hit, 30, 130, '#FFFFFF', 7, 0.5)
    K.sparks(s, { n: 12, y: -20, t0: hit, dur: 0.7, r0: 50, r1: 128, size: 4, colors: [YEL, '#FFFFFF', col, CYAN], kind: 'star', seed: 5 })
    bounceText(s, s.str('text', '绝了！'), 0, 90, 36, [YEL, col, CYAN], hit + 0.08, 3, 200)
  }
})

add({
  id: 'pk-variety-finger-heart',
  name: '比心',
  box: [210, 240],
  at: [0.72, 0.36],
  kw: '比心 爱心 喜欢 爱你 心动 粉丝 宠粉 感谢 笔芯 love',
  note: '比心手弹出来轻轻晃，拇指和食指交叉的指尖上方「啵」地冒出一颗大爱心、随心跳一缩一放，小爱心一颗颗往上飘、左右摇摆着淡出',
  params: [pText('text', '文字', '比心'), pColor('accent', '爱心色', PINK), pColor('accent2', '袖口色', CYAN)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', PINK)
    c.save()
    c.translate(0, 16)
    const e = s.still ? 1 : ease.back(s.in(0.38), 2)
    const sway = s.osc(2.2) * 0.07
    // 往上飘的小爱心（画在手后面）
    const cols = [col, shade(col, 0.35), RED, '#FF8FBF']
    const N = 7
    for (let i = 0; i < N; i += 1) {
      let u: number
      if (s.still) {
        if (i > 2) continue
        u = [0.3, 0.58, 0.85][i]
      } else {
        const t0 = 0.75 + i * 0.32
        if (t < t0) continue
        u = ((t - t0) % (N * 0.32)) / 1.7
        if (u >= 1) continue
      }
      const side = rnd2(i) - 0.5
      const side2 = side + (side < 0 ? -0.35 : 0.35)
      const x = side2 * 110 * Math.min(1, u * 1.4) + Math.sin(u * TAU * 0.9 + i) * 10 * u
      const y = -96 - u * 52
      const r = K.lerp(5, 11 + rnd2(i + 9) * 5, ease.out3(c01(u * 3)))
      c.save()
      c.globalAlpha *= 1 - seg(u, 0.65, 1)
      miniHeart(s, x, y, r, cols[i % cols.length], Math.sin(u * 6 + i) * 0.3)
      c.restore()
    }
    c.save()
    K.scaleAt(c, 0, 62, Math.max(0.001, e))
    K.rotAt(c, 0, 62, sway)
    fingerHeartHand(s, s.col('accent2', CYAN))
    // 指尖上方的大爱心
    const he = s.still ? 1 : ease.back(seg(t, 0.4, 0.72), 2.8)
    if (he > 0) {
      const beat = s.still ? 0 : Math.max(0, Math.sin(((t * 1.25) % 1) * TAU * 2)) * (((t * 1.25) % 1) < 0.5 ? 1 : 0)
      c.save()
      K.scaleAt(c, 1, -74, he * (1 + beat * 0.12))
      c.save()
      K.glow(s, rgba(col, 0.6), 16)
      K.heart(c, 1, -84, 21)
      fill(c, col)
      c.restore()
      miniHeart(s, 1, -84, 21, col, 0)
      K.ell(c, -7, -92, 5, 3.4, -0.6)
      fill(c, rgba('#FFFFFF', 0.85))
      c.restore()
    }
    c.restore()
    K.ring(s, 0, -84, 0.42, 14, 70, col, 5, 0.45)
    K.sparks(s, { n: 8, y: -84, t0: 0.42, dur: 0.55, r0: 24, r1: 64, size: 3, colors: ['#FFFFFF', YEL, col], kind: 'star', seed: 23 })
    bounceText(s, s.str('text', '比心'), 0, 88, 32, ['#FFFFFF', '#FFE3EE'], 0.5, 2.5, 170)
    c.restore()
  }
})

/** 小工具：0~1 的伪随机（按序号） */
function rnd2(i: number): number {
  return K.rnd(i, 41)
}

/** 张开的手掌（正面，四指并拢 + 拇指外撇），原点在手腕 */
function openPalm(s: S, sleeve: string): void {
  const c = s.c
  const tops = [-84, -93, -91, -81]
  const finger = (i: number): void => K.rrSub(c, -22 + i * 11, tops[i], 11, -40 - tops[i], 5.5)
  const thumb = (): void => {
    c.save()
    c.translate(24, -32)
    c.rotate(0.62)
    K.rrSub(c, -6.5, -20, 13, 34, 6.5)
    c.restore()
  }
  cut(s, () => {
    c.beginPath()
    K.rrSub(c, -18, -12, 36, 24, 6)
    K.rrSub(c, -23, -54, 46, 48, 15)
    for (let i = 0; i < 4; i += 1) finger(i)
    thumb()
  }, { w: 4.5 })
  const sk = lg(c, 0, -95, 0, 0, SKIN0, SKIN1, SKIN2)
  c.beginPath()
  thumb()
  fill(c, sk)
  stroke(c, INK, 2.8)
  for (let i = 0; i < 4; i += 1) {
    c.beginPath()
    finger(i)
    fill(c, sk)
    stroke(c, INK, 2.8)
    K.ell(c, -16.5 + i * 11, tops[i] + 7, 2.6, 4)
    fill(c, rgba('#FFFFFF', 0.5))
  }
  rr(c, -23, -54, 46, 48, 15)
  fill(c, sk)
  stroke(c, INK, 2.8)
  c.beginPath()
  c.moveTo(-13, -34)
  c.quadraticCurveTo(-2, -26, 11, -38)
  stroke(c, rgba(INK, 0.32), 2)
  rr(c, -18, -12, 36, 24, 6)
  fill(c, lg(c, -18, 0, 18, 0, shade(sleeve, -0.3), sleeve, shade(sleeve, 0.3), shade(sleeve, -0.3)))
  stroke(c, INK, 2.8)
  rr(c, -18, -5, 36, 5, 0)
  fill(c, rgba('#FFFFFF', 0.85))
}

add({
  id: 'pk-variety-clap-hands',
  name: '鼓掌',
  box: [250, 230],
  at: [0.5, 0.72],
  kw: '鼓掌 拍手 掌声 啪啪啪 好 精彩 喝彩 叫好 666 掌声送给',
  note: '两只手掌一开一合使劲拍，每拍一下合掌处炸出漫画冲击线和小星星，左右交替蹦出「啪」字；下方「鼓掌！」逐字弹出',
  params: [pText('text', '文字', '鼓掌！'), pText('text2', '拍手字', '啪'), pColor('accent', '袖口色', PURPLE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', PURPLE)
    const P = 0.5
    const start = 0.3
    const tt = t - start
    const q = tt / P + 0.5
    const n = s.still ? 1 : Math.floor(q)
    const ph = s.still ? 0.12 : q - Math.floor(q)
    const d = s.still ? 0.06 : tt < 0 ? 1 : 0.5 - 0.5 * Math.cos(ph * TAU)
    const th = -0.13 + 0.38 * d
    const px = 30 + 22 * d
    const e = s.still ? 1 : ease.back(s.in(0.3), 1.8)
    c.save()
    c.translate(0, -8)
    c.save()
    K.scaleAt(c, 0, 60, Math.max(0.001, e))
    c.save()
    c.translate(-px, 62)
    c.scale(-1, 1)
    c.rotate(th)
    openPalm(s, shade(col, 0.15))
    c.restore()
    c.save()
    c.translate(px, 62)
    c.rotate(th)
    openPalm(s, col)
    c.restore()
    c.restore()
    // 合掌冲击
    if (n >= 1) {
      const u = s.still ? 0.3 : (ph * P) / 0.3
      if (u < 1) {
        const ee = ease.out3(u)
        c.save()
        c.globalAlpha *= 1 - ease.in2(u)
        for (let i = -2; i <= 2; i += 1) {
          const a = -PI / 2 + i * 0.5
          const r0 = 34 + ee * 16
          const r1 = 54 + ee * 28 - Math.abs(i) * 5
          c.beginPath()
          c.moveTo(Math.cos(a) * r0, -26 + Math.sin(a) * r0)
          c.lineTo(Math.cos(a) * r1, -26 + Math.sin(a) * r1)
          stroke(c, INK, 8)
          stroke(c, i % 2 ? '#FFFFFF' : YEL, 4)
        }
        c.restore()
        const tc = start + (n - 0.5) * P
        K.sparks(s, { n: 6, y: -26, t0: tc, dur: 0.4, r0: 30, r1: 84, size: 3.2, colors: [YEL, '#FFFFFF', CYAN], kind: 'star', seed: 3 + (n % 5) })
        // 「啪」字左右交替蹦出
        const side = n % 2 ? 1 : -1
        const pu = s.still ? 0.4 : c01((ph * P) / 0.42)
        c.save()
        c.globalAlpha *= 1 - seg(pu, 0.6, 1)
        const px2 = side * (78 + pu * 10)
        const py2 = -78 - pu * 14
        K.scaleAt(c, px2, py2, Math.max(0.001, K.popScale(c01(pu * 2.5), 0.3, 2.2)))
        c.translate(px2, py2)
        c.rotate(side * 0.2)
        comic(s, s.str('text2', '啪'), 0, 0, 30, lg(c, 0, -14, 0, 14, '#FFFFFF', YEL), ORANGE, 70)
        c.restore()
      }
    }
    bounceText(s, s.str('text', '鼓掌！'), 0, 104, 30, ['#FFFFFF', YEL, '#FFFFFF'], 0.3, 2.5, 180)
    c.restore()
  }
})

add({
  id: 'pk-variety-burstlight',
  name: '爆灯',
  box: [240, 250],
  at: [0.8, 0.52],
  kw: '爆灯 心动 灯 非诚勿扰 相亲 选择 喜欢 心动嘉宾 告白 满格',
  note: '心形灯牌立在灯座上，从底部开始充能、彩灯跟着一颗颗亮，越满抖得越厉害；满格一瞬「砰」地爆开：白闪 + 一圈爱心炸出、背后光芒铺开，「爆灯！」砸在灯牌上，之后灯牌呼吸闪烁、彩灯跑马',
  params: [pText('text', '文字', '爆灯！'), pColor('accent', '灯光色', PINK), pColor('accent2', '彩灯色', '#FFE234')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', PINK)
    const bulb = s.col('accent2', '#FFE234')
    const hit = 1.15
    const boom = s.still || t >= hit
    const tt = s.still ? 0.8 : t - hit
    const e = ease.back(s.in(0.3), 1.6)
    const lvl = s.still ? 1 : ease.in2(seg(t, 0.3, hit))
    const amp = s.still ? 0 : boom ? 4.5 * (1 - seg(t, hit, hit + 0.45)) : 2.4 * lvl * lvl
    // 心形灯牌：中心 (0, hy)，半宽 R
    const hy = -20
    const R = 66
    const top = hy - R * 0.86
    const bot = hy + R * 0.92
    /** 沿心形（和 K.heart 同一条曲线）等距取 n 个点 */
    const ringPts = (s0: number, n: number): Pt[] => {
      const segs = [
        [0, 0.92, -0.15, 0.78, -1.08, 0.22, -1.0, -0.28],
        [-1.0, -0.28, -0.94, -0.86, -0.26, -1.0, 0, -0.5],
        [0, -0.5, 0.26, -1.0, 0.94, -0.86, 1.0, -0.28],
        [1.0, -0.28, 1.08, 0.22, 0.15, 0.78, 0, 0.92]
      ]
      const path: Pt[] = []
      for (const g of segs) {
        for (let i = 0; i < 24; i += 1) {
          const u = i / 24
          const v = 1 - u
          const k0 = v * v * v
          const k1 = 3 * v * v * u
          const k2 = 3 * v * u * u
          const k3 = u * u * u
          path.push([(k0 * g[0] + k1 * g[2] + k2 * g[4] + k3 * g[6]) * s0, hy + (k0 * g[1] + k1 * g[3] + k2 * g[5] + k3 * g[7]) * s0])
        }
      }
      path.push(path[0])
      const len = [0]
      for (let i = 1; i < path.length; i += 1) len.push(len[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]))
      const out: Pt[] = []
      let j = 0
      for (let k = 0; k < n; k += 1) {
        const target = (k / n) * len[len.length - 1]
        while (len[j + 1] < target) j += 1
        out.push(path[j])
      }
      return out
    }
    if (boom) {
      const re = s.still ? 1 : ease.out3(seg(t, hit, hit + 0.5))
      c.save()
      c.translate(0, hy)
      c.scale(re, re)
      c.rotate(tt * 0.3)
      K.rays(c, 0, 0, 40, 134, 18, 0, 0.45, 9)
      fill(c, K.rg(c, 0, 0, 30, 134, rgba(shade(col, 0.6), 0.9), rgba(col, 0.5), rgba(col, 0)))
      c.restore()
    }
    c.save()
    c.translate(K.noise(t * 40, 3) * amp, K.noise(t * 40, 7) * amp * 0.5)
    K.scaleAt(c, 0, 92, Math.max(0.001, e))
    // 立杆和灯座
    rr(c, -9, 34, 18, 32, 4)
    fill(c, lg(c, -9, 0, 9, 0, '#2E313B', '#8B91A3', '#2E313B'))
    stroke(c, INK, 3)
    const base = (): void => {
      c.beginPath()
      c.moveTo(-46, 62)
      c.lineTo(46, 62)
      c.lineTo(58, 94)
      c.lineTo(-58, 94)
      c.closePath()
    }
    cut(s, base, { w: 4.5 })
    base()
    fill(c, lg(c, -58, 0, 58, 0, '#22242C', '#5C6272', '#22242C'))
    stroke(c, INK, 3)
    for (let i = 0; i < 6; i += 1) {
      const on = boom && (s.still ? i % 2 === 0 : Math.floor(t * 7 + i) % 2 === 0)
      K.circ(c, -35 + i * 14, 80, 3.6)
      fill(c, on ? K.rg(c, -36 + i * 14, 79, 0.5, 4, '#FFFFFF', bulb) : '#7C8190')
    }
    // 灯牌
    const lamp = (): void => K.heart(c, 0, hy, R)
    cut(s, lamp, { w: 6 })
    lamp()
    fill(c, lg(c, 0, top, 0, bot, '#4D2858', '#2A1530'))
    c.save()
    lamp()
    c.clip()
    const ly = K.lerp(bot, top - 6, lvl)
    c.globalAlpha *= boom ? 0.84 + 0.16 * Math.sin(tt * 9) : 1
    c.fillStyle = lg(c, 0, top, 0, bot, shade(col, 0.55), col, shade(col, -0.3))
    c.fillRect(-R - 10, ly, R * 2 + 20, bot - ly + 10)
    for (let i = 0; i < 6; i += 1) {
      const yy = bot - (((s.still ? 0.4 : t) * 70 + i * 26) % 156)
      if (yy < ly) continue
      c.fillStyle = rgba('#FFFFFF', 0.22)
      c.fillRect(-R - 10, yy, R * 2 + 20, 6)
    }
    if (!boom && lvl > 0.02) {
      c.fillStyle = rgba('#FFFFFF', 0.85)
      c.fillRect(-R - 10, ly - 1.5, R * 2 + 20, 3)
    }
    c.restore()
    lamp()
    stroke(c, INK, 3.2)
    // 沿灯牌内圈的彩灯：充能时跟着液面一颗颗亮，爆开后跑马
    ringPts(R * 0.83, 18).forEach(([x, y], i) => {
      const lit = boom ? (s.still ? i % 2 === 0 : Math.floor(t * 8 + i) % 2 === 0) : y >= ly && lvl > 0.02
      K.circ(c, x, y, 4.4)
      fill(c, lit ? K.rg(c, x - 1, y - 1, 0.5, 4.8, '#FFFFFF', bulb) : boom ? '#FFFFFF' : '#7D5A82')
      stroke(c, INK, 1.4)
    })
    K.ell(c, -R * 0.52, hy - R * 0.42, 7, 13, 0.7)
    fill(c, rgba('#FFFFFF', 0.55))
    c.restore()
    if (boom) {
      // 白闪
      const fu = s.still ? 1 : seg(t, hit, hit + 0.35)
      if (fu < 1) {
        c.save()
        c.globalAlpha *= (1 - fu) * (1 - fu)
        K.circ(c, 0, hy, K.lerp(30, 170, ease.out3(fu)))
        fill(c, K.rg(c, 0, hy, 0, K.lerp(30, 170, ease.out3(fu)), '#FFFFFF', rgba('#FFFFFF', 0.6), rgba('#FFFFFF', 0)))
        c.restore()
      }
      K.ring(s, 0, hy, hit, 30, 150, '#FFFFFF', 8, 0.5)
      // 爱心炸开
      const hu = s.still ? 0.62 : seg(t, hit, hit + 1.1)
      if (hu > 0 && hu < 1) {
        const ee = ease.out3(hu)
        for (let i = 0; i < 12; i += 1) {
          const a = (i / 12) * TAU + (K.rnd(i, 61) - 0.5) * 0.4
          const reach = K.lerp(40, 100 + K.rnd(i, 62) * 30, ee)
          const x = Math.cos(a) * reach
          const y = hy + Math.sin(a) * reach * 0.9 + hu * hu * 26
          c.save()
          c.globalAlpha *= 1 - seg(hu, 0.6, 1)
          miniHeart(s, x, y, 6 + K.rnd(i, 63) * 6, i % 3 ? col : i % 2 ? RED : YEL, Math.sin(a) * 0.5)
          c.restore()
        }
      }
      // 「爆灯！」砸下来
      const su = s.still ? 1 : seg(t, hit + 0.04, hit + 0.26)
      if (su > 0) {
        const sc = s.still ? 1 : su < 1 ? K.lerp(2.6, 1, ease.in3(su)) : 1 + Math.sin(seg(t, hit + 0.26, hit + 0.5) * PI) * -0.06
        c.save()
        c.translate(0, hy + 4)
        c.rotate(-0.14)
        c.scale(sc, sc)
        c.globalAlpha *= c01(su * 3)
        comic(s, s.str('text', '爆灯！'), 0, 0, 42, lg(c, 0, -22, 0, 22, '#FFFFFF', YEL), shade(col, -0.5), 210)
        c.restore()
      }
      K.twinkle(s, 86, -96, 8, '#FFFFFF', 1.2, 0)
      K.twinkle(s, -92, -60, 6, YEL, 1.5, 0.5)
      K.twinkle(s, 96, 30, 5, '#FFFFFF', 1.1, 0.8)
    }
  }
})

// ── 静态 ─────────────────────────────────────────────────────────────

/** 印章做旧：随机缺墨小点 */
function inkWear(s: S, path: () => void, seed: number, n = 40, r = 2.6): void {
  const c = s.c
  c.save()
  path()
  c.clip()
  c.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < n; i += 1) {
    K.circ(c, (K.rnd(i, seed) - 0.5) * 220, (K.rnd(i, seed + 1) - 0.5) * 160, r * (0.4 + K.rnd(i, seed + 2)))
    fill(c, rgba('#000000', 0.55))
  }
  c.restore()
}

add({
  id: 'pk-variety-famous-stamp',
  name: '名场面',
  still: true,
  box: [240, 150],
  at: [0.78, 0.2],
  kw: '名场面 高光 经典 封神 载入史册 必看 精彩 回放',
  note: '黑底金边胶片框里压着倾斜的玫红「名场面」立体花字，两侧胶片孔，右上角金色「★ 封神」小角标',
  params: [pText('text', '文字', '名场面'), pText('text2', '角标', '封神'), pColor('accent', '字色', PINK)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', PINK)
    c.save()
    c.rotate(-0.06)
    const film = (): void => rrc(c, 0, 0, 216, 104, 10)
    cut(s, film, { w: 5 })
    film()
    fill(c, lg(c, 0, -52, 0, 52, '#2A2632', INK))
    for (const y of [-42, 42]) {
      for (let i = 0; i < 12; i += 1) {
        rrc(c, -93 + i * 17, y, 9, 7, 2)
        fill(c, '#FFFFFF')
      }
    }
    rrc(c, 0, 0, 198, 64, 6)
    stroke(c, K.gold(c, -32, 32), 2.4)
    speedBurst(s, 0, 0, 30, 110, rgba(col, 0.35), 20, 1)
    c.save()
    c.rotate(-0.05)
    comic(s, s.str('text', '名场面'), 0, 2, 44, lg(c, 0, -22, 0, 22, '#FFFFFF', shade(col, 0.55), col), shade(col, -0.5), 180)
    c.restore()
    c.restore()
    c.save()
    c.translate(92, -52)
    c.rotate(0.18)
    const tg = (): void => K.burst(c, 0, 0, 30, 25, 16, 0, 0, 1)
    cut(s, tg, { w: 3 })
    tg()
    fill(c, K.gold(c, -30, 30))
    stroke(c, rgba('#6E4A12', 0.8), 1.6)
    text(s, '★', 0, -9, { size: 11, fill: '#7A1A2A' })
    text(s, s.str('text2', '封神'), 0, 6, { size: 15, font: F.hei, weight: 900, fill: '#7A1A2A', maxW: 40 })
    c.restore()
  }
})

add({
  id: 'pk-variety-warning-sign',
  name: '前方高能',
  still: true,
  box: [250, 140],
  at: [0.5, 0.18],
  kw: '前方高能 高能预警 注意 警告 预警 名场面 弹幕 非战斗人员撤离',
  note: '黄黑警戒条纹长牌，左侧三角警示标，大字「前方高能」，下方小字「非战斗人员请迅速撤离」',
  params: [pText('text', '文字', '前方高能'), pText('text2', '小字', '非战斗人员请迅速撤离')],
  draw: (s) => {
    const c = s.c
    const plate = (): void => rrc(c, 0, 0, 236, 104, 14)
    cut(s, plate, { w: 5 })
    plate()
    fill(c, INK)
    K.stripes(s, plate, YEL, INK, 16, -0.8)
    const inner = (): void => rrc(c, 0, 0, 212, 78, 8)
    inner()
    fill(c, lg(c, 0, -39, 0, 39, '#FFF27A', YEL, '#F5C400'))
    stroke(c, INK, 3)
    K.gloss(s, inner, -39, -6, 0.4)
    c.save()
    c.translate(-76, 0)
    K.roundPoly(c, [[0, -26], [26, 20], [-26, 20]], 5)
    fill(c, RED)
    stroke(c, '#FFFFFF', 3)
    text(s, '!', 0, 4, { size: 30, font: F.black, weight: 900, fill: '#FFFFFF' })
    c.restore()
    text(s, s.str('text', '前方高能'), 22, -8, { size: 36, font: F.fun, weight: 900, fill: INK, st: [['#FFFFFF', 7]], maxW: 140 })
    text(s, s.str('text2', '非战斗人员请迅速撤离'), 22, 24, { size: 12, font: F.hei, weight: 800, fill: shade(RED, -0.2), sp: 1, maxW: 140 })
  }
})

/** 圆形综艺印章（双圈 + 中间大字 + 底部横幅） */
function roundStamp(s: S, word: string, sub: string, col: string, seed: number): void {
  const c = s.c
  c.save()
  c.rotate(-0.2)
  const ringP = (): void => K.circ(c, 0, 0, 74)
  cut(s, ringP, { w: 4 })
  c.save()
  c.beginPath()
  c.arc(0, 0, 74, 0, TAU)
  c.arc(0, 0, 64, 0, TAU, true)
  fill(c, col)
  K.circ(c, 0, 0, 58)
  stroke(c, col, 2.4)
  K.circ(c, 0, 0, 56)
  fill(c, rgba(col, 0.1))
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * TAU
    K.star(c, Math.cos(a) * 69, Math.sin(a) * 69, 2.6, 1.1)
    fill(c, '#FFFFFF')
  }
  text(s, word, 0, -6, { size: 46, font: F.brush, weight: 900, fill: col, maxW: 104 })
  rrc(c, 0, 30, 132, 24, 4)
  fill(c, col)
  text(s, sub, 0, 31, { size: 13, font: F.black, weight: 900, fill: '#FFFFFF', sp: 3, maxW: 116 })
  inkWear(s, () => K.circ(c, 0, 0, 78), seed, 46, 2.4)
  c.restore()
  c.restore()
}

add({
  id: 'pk-variety-promote-stamp',
  name: '晋级',
  still: true,
  box: [170, 170],
  at: [0.78, 0.3],
  kw: '晋级 通过 成功 入围 进入下一轮 PASS 淘汰赛 选秀 盖章',
  note: '绿色圆形综艺印章，书法大字「晋级」，外圈白色小星，底部横幅「PROMOTED」，带缺墨做旧感',
  params: [pText('text', '文字', '晋级'), pText('text2', '横幅', 'PROMOTED'), pColor('accent', '印章色', GREEN)],
  draw: (s) => roundStamp(s, s.str('text', '晋级'), s.str('text2', 'PROMOTED'), s.col('accent', GREEN), 71)
})

add({
  id: 'pk-variety-eliminate-stamp',
  name: '淘汰',
  still: true,
  box: [210, 140],
  at: [0.5, 0.5],
  kw: '淘汰 出局 失败 OUT 遗憾离场 被淘汰 选秀 盖章',
  note: '红色长方形粗框印章斜压，「淘汰」书法大字被一道粗斜杠划掉，右下「OUT」小方印，边缘缺墨',
  params: [pText('text', '文字', '淘汰'), pText('text2', '小印', 'OUT'), pColor('accent', '印章色', RED)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', RED)
    c.save()
    c.rotate(0.12)
    const box = (): void => rrc(c, -6, 0, 168, 92, 10)
    cut(s, box, { w: 4 })
    c.beginPath()
    K.rrSub(c, -90, -46, 168, 92, 10)
    K.rrSub(c, -80, -36, 148, 72, 5)
    c.fillStyle = col
    c.fill('evenodd')
    rrc(c, -6, 0, 148, 72, 5)
    fill(c, rgba(col, 0.08))
    text(s, s.str('text', '淘汰'), -6, 2, { size: 50, font: F.hei, weight: 900, fill: col, sp: 8, maxW: 130 })
    c.beginPath()
    c.moveTo(-70, 22)
    c.lineTo(58, -24)
    stroke(c, '#FFFFFF', 13)
    c.beginPath()
    c.moveTo(-70, 22)
    c.lineTo(58, -24)
    stroke(c, col, 7)
    inkWear(s, () => rrc(c, -6, 0, 172, 96, 10), 83, 50, 2.2)
    c.restore()
    c.save()
    c.translate(80, 40)
    c.rotate(-0.15)
    const sq = (): void => rrc(c, 0, 0, 48, 34, 5)
    cut(s, sq, { w: 3 })
    sq()
    fill(c, INK)
    text(s, s.str('text2', 'OUT'), 0, 1, { size: 18, font: F.black, weight: 900, fill: '#FFFFFF', maxW: 42 })
    c.restore()
  }
})

add({
  id: 'pk-variety-crown',
  name: 'C位',
  still: true,
  box: [180, 170],
  at: [0.5, 0.16],
  kw: 'C位 皇冠 王者 第一 主角 中心位 出道 顶流 王',
  note: '立体金冠镶红蓝宝石，冠尖小珍珠，冠下压一块玫红立体「C位」字牌，周围几颗闪光',
  params: [pText('text', '文字', 'C位'), pColor('accent', '字牌色', PINK)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', PINK)
    const pts: Pt[] = [[-62, 20], [-70, -40], [-36, -12], [0, -58], [36, -12], [70, -40], [62, 20]]
    const crown = (): void => K.roundPoly(c, pts, 4)
    cut(s, crown, { w: 5 })
    crown()
    fill(c, K.gold(c, -58, 20))
    stroke(c, '#6E4A12', 2.4)
    K.gloss(s, crown, -58, -10, 0.35)
    rrc(c, 0, 14, 128, 16, 5)
    fill(c, lg(c, 0, 6, 0, 22, '#FFF3B0', '#B8862B'))
    stroke(c, '#6E4A12', 2)
    for (const [x, y, r] of [[-70, -40, 6], [0, -58, 7], [70, -40, 6]] as const) {
      K.circ(c, x, y, r)
      fill(c, K.rg(c, x - 2, y - 2, 0.5, r, '#FFFFFF', '#F2E6D8'))
      stroke(c, '#6E4A12', 1.6)
    }
    const gems: Array<[number, string]> = [[-40, CYAN], [0, RED], [40, CYAN]]
    for (const [x, g] of gems) {
      K.poly(c, [x, -10, x + 9, 0, x, 10, x - 9, 0].map((v, i) => (i % 2 ? v - 6 : v)))
      fill(c, lg(c, x - 9, -16, x + 9, 4, shade(g, 0.5), g, shade(g, -0.35)))
      stroke(c, '#6E4A12', 1.4)
    }
    for (let i = 0; i < 7; i += 1) {
      K.circ(c, -54 + i * 18, 14, 2.6)
      fill(c, i % 2 ? RED : '#FFFFFF')
    }
    c.save()
    c.translate(0, 58)
    c.rotate(-0.04)
    comic(s, s.str('text', 'C位'), 0, 0, 40, lg(c, 0, -20, 0, 20, '#FFFFFF', shade(col, 0.5), col), shade(col, -0.5), 140, F.black)
    c.restore()
    for (const [x, y, r] of [[-80, -64, 8], [82, -6, 6], [-84, 30, 5], [60, -74, 5]] as const) {
      K.spark(c, x, y, r, 0.22, 0)
      fill(c, '#FFFFFF')
    }
  }
})

add({
  id: 'pk-variety-halo',
  name: '主角光环',
  still: true,
  box: [220, 190],
  at: [0.5, 0.18],
  kw: '主角光环 光环 天使 主角 自带光环 闪耀 主角命 天选之子',
  note: '头顶悬浮的金色天使光环（椭圆立体圈 + 光晕），身后放射柔光，下方立体字「主角光环」',
  params: [pText('text', '文字', '主角光环'), pColor('accent', '光环色', YEL)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', YEL)
    c.save()
    c.translate(0, -30)
    K.rays(c, 0, 0, 20, 110, 16, 0.1, 0.4, 2)
    fill(c, K.rg(c, 0, 0, 10, 110, rgba(col, 0.75), rgba(col, 0.25), rgba(col, 0)))
    c.save()
    K.glow(s, rgba(col, 0.9), 22)
    K.ell(c, 0, 0, 70, 22)
    stroke(c, col, 14)
    c.restore()
    K.ell(c, 0, 0, 70, 22)
    stroke(c, '#FFFFFF', 20)
    K.ell(c, 0, 0, 70, 22)
    stroke(c, lg(c, 0, -22, 0, 22, '#FFFBD0', col, shade(col, -0.4)), 13)
    c.beginPath()
    c.ellipse(0, 0, 70, 22, 0, PI * 1.1, PI * 1.6)
    stroke(c, rgba('#FFFFFF', 0.9), 3.5)
    for (const [x, y, r] of [[-82, -18, 9], [86, 10, 7], [40, -40, 6], [-46, 28, 5]] as const) {
      K.spark(c, x, y, r, 0.2, 0)
      fill(c, '#FFFFFF')
    }
    c.restore()
    comic(s, s.str('text', '主角光环'), 0, 54, 36, lg(c, 0, 36, 0, 72, '#FFFFFF', col, shade(col, -0.2)), shade(col, -0.6), 200)
  }
})

add({
  id: 'pk-variety-marquee',
  name: 'SHOW TIME',
  still: true,
  box: [260, 140],
  at: [0.5, 0.15],
  kw: 'SHOW TIME 表演时间 开场 舞台 灯泡牌 霓虹 百老汇 节目开始',
  note: '百老汇灯泡招牌：红色厚边框一圈暖光灯泡，中间深紫底上白金大字「SHOW TIME」，下方小字「好戏开场」',
  params: [pText('text', '英文', 'SHOW TIME'), pText('text2', '小字', '好戏开场'), pColor('accent', '边框色', RED)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', RED)
    const W = 240
    const H = 116
    const frame = (): void => rrc(c, 0, 0, W, H, 18)
    cut(s, frame, { w: 5 })
    frame()
    fill(c, lg(c, 0, -H / 2, 0, H / 2, shade(col, 0.25), col, shade(col, -0.35)))
    stroke(c, INK, 3)
    const inner = (): void => rrc(c, 0, 0, W - 36, H - 36, 8)
    inner()
    fill(c, lg(c, 0, -40, 0, 40, '#3A1F5C', '#1E0F33'))
    K.rim(s, inner, 'rgba(0,0,0,0.6)', 4, 8)
    const per: Pt[] = []
    const nx = 12
    const ny = 5
    const hx = W / 2 - 9
    const hy = H / 2 - 9
    for (let i = 0; i <= nx; i += 1) per.push([-hx + (2 * hx * i) / nx, -hy], [-hx + (2 * hx * i) / nx, hy])
    for (let i = 1; i < ny; i += 1) per.push([-hx, -hy + (2 * hy * i) / ny], [hx, -hy + (2 * hy * i) / ny])
    per.forEach(([x, y], i) => {
      c.save()
      if (i % 3 !== 0) K.glow(s, rgba('#FFD36B', 0.9), 8)
      K.circ(c, x, y, 4.4)
      fill(c, i % 3 === 0 ? '#B07A3A' : K.rg(c, x - 1, y - 1, 0.5, 4.4, '#FFFFFF', '#FFD36B'))
      c.restore()
    })
    c.save()
    K.glow(s, rgba('#FFE7A0', 0.8), 10)
    text(s, s.str('text', 'SHOW TIME'), 0, -6, { size: 38, font: F.black, weight: 900, fill: lg(c, 0, -24, 0, 12, '#FFFFFF', '#FFE7A0', '#E8B44A'), sp: 2, maxW: 190 })
    c.restore()
    text(s, s.str('text2', '好戏开场'), 0, 26, { size: 13, font: F.hei, weight: 800, fill: '#FFD36B', sp: 6, maxW: 170 })
  }
})

add({
  id: 'pk-variety-hard-life',
  name: '我太难了',
  still: true,
  box: [230, 170],
  at: [0.3, 0.72],
  kw: '我太难了 太难了 心累 崩溃 emo 无奈 生活不易 哭 委屈',
  note: '抱头流泪的黄色小脸（八字眉、两道宽泪），头顶一朵小乌云在下雨，右边竖排花字「我太难了」',
  params: [pText('text', '文字', '我太难了'), pColor('accent', '字色', CYAN)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', CYAN)
    const fx = -46
    const fy = 18
    emojiFace(s, fx, fy, 44)
    for (const d of [-1, 1]) {
      c.beginPath()
      c.moveTo(fx + d * 26, fy - 18)
      c.lineTo(fx + d * 9, fy - 12)
      stroke(c, INK, 4)
      c.beginPath()
      c.arc(fx + d * 16, fy - 2, 6, PI * 1.1, PI * 1.9)
      stroke(c, INK, 3.6)
      K.rr(c, fx + d * 16 - 5, fy + 2, 10, 38, 5)
      fill(c, lg(c, 0, fy, 0, fy + 40, rgba('#7FDBFF', 0.95), rgba('#29A8FF', 0.9)))
      stroke(c, rgba('#FFFFFF', 0.8), 1.6)
    }
    c.beginPath()
    c.ellipse(fx, fy + 22, 12, 7, 0, PI, 0)
    c.closePath()
    fill(c, '#7A2A2A')
    for (const d of [-1, 1]) {
      c.save()
      c.translate(fx + d * 44, fy - 20)
      c.rotate(d * 0.5)
      K.rrc(c, 0, 0, 22, 32, 11)
      fill(c, lg(c, 0, -16, 0, 16, SKIN0, SKIN1))
      stroke(c, INK, 2.6)
      c.restore()
    }
    const cl = (): void => K.cloud(c, fx, -58, 70, 30)
    cut(s, cl, { w: 3 })
    cl()
    fill(c, lg(c, 0, -74, 0, -44, '#9AA3B5', '#5E6678'))
    for (let i = 0; i < 4; i += 1) {
      c.beginPath()
      c.moveTo(fx - 22 + i * 15, -38)
      c.lineTo(fx - 26 + i * 15, -28)
      stroke(c, '#5AB8FF', 2.6)
    }
    c.save()
    c.translate(56, 4)
    c.rotate(0.05)
    const str = s.str('text', '我太难了')
      ;[...str].forEach((ch, i) => {
        comic(s, ch, (i % 2 ? 8 : -8), -54 + i * 36, 32, lg(c, 0, -16, 0, 16, '#FFFFFF', col), shade(col, -0.55), 40)
      })
    c.restore()
  }
})

add({
  id: 'pk-variety-egg-shell',
  name: '彩蛋',
  still: true,
  box: [180, 190],
  at: [0.8, 0.7],
  kw: '彩蛋 隐藏彩蛋 惊喜 片尾彩蛋 别走开 花絮 番外 surprise',
  note: '裂开的条纹彩蛋，上半蛋壳歪着翘起、缝里透出金光和小星星，下方立体字「彩蛋」',
  params: [pText('text', '文字', '彩蛋'), pColor('accent', '蛋壳色', PURPLE)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', PURPLE)
    const zig: Pt[] = []
    for (let i = 0; i <= 8; i += 1) zig.push([-46 + i * 11.5, -6 + (i % 2 ? -9 : 7)])
    const lower = (): void => {
      c.beginPath()
      c.moveTo(zig[0][0], zig[0][1])
      zig.forEach(([x, y]) => c.lineTo(x, y))
      c.bezierCurveTo(46, 40, 26, 62, 0, 62)
      c.bezierCurveTo(-26, 62, -46, 40, -46, -6)
      c.closePath()
    }
    const upper = (): void => {
      c.beginPath()
      c.moveTo(zig[0][0], zig[0][1])
      zig.forEach(([x, y]) => c.lineTo(x, y))
      c.bezierCurveTo(46, -50, 24, -84, 0, -84)
      c.bezierCurveTo(-24, -84, -46, -50, -46, -6)
      c.closePath()
    }
    const paint = (path: () => void): void => {
      cut(s, path, { w: 4.5 })
      path()
      fill(c, lg(c, -46, 0, 46, 0, shade(col, 0.45), col, shade(col, -0.3)))
      K.stripes(s, path, rgba('#FFFFFF', 0), rgba(YEL, 0.85), 18, -0.5)
      path()
      stroke(c, INK, 2.8)
    }
    c.save()
    K.glow(s, rgba('#FFD84A', 1), 26)
    K.ell(c, 0, -10, 40, 14)
    fill(c, '#FFF3A0')
    c.restore()
    K.rays(c, 0, -14, 16, 96, 9, -PI / 2 - 0.9, 0.3, 4)
    c.save()
    c.globalAlpha = 0.7
    fill(c, K.rg(c, 0, -14, 10, 96, rgba('#FFF3A0', 1), rgba(YEL, 0)))
    c.restore()
    c.save()
    c.translate(0, 10)
    paint(lower)
    c.restore()
    c.save()
    c.translate(16, -30)
    c.rotate(0.38)
    paint(upper)
    K.gloss(s, upper, -84, -40, 0.4)
    c.restore()
    for (const [x, y, r, k] of [[-30, -48, 8, '#FFFFFF'], [-6, -66, 6, YEL], [-52, -24, 5, '#FFFFFF'], [44, -86, 6, YEL]] as const) {
      K.spark(c, x, y, r, 0.22, 0)
      fill(c, k)
    }
    comic(s, s.str('text', '彩蛋'), 0, 84, 34, lg(c, 0, 68, 0, 100, '#FFFFFF', YEL), shade(col, -0.45), 150)
  }
})

add({
  id: 'pk-variety-tbc',
  name: '未完待续',
  still: true,
  box: [260, 110],
  at: [0.7, 0.86],
  kw: '未完待续 To Be Continued 下集 待续 下期见 JOJO 片尾 悬念',
  note: 'JOJO 式复古箭头：芥末黄斜纹底的左指箭头，里面棕色斜体「To Be Continued」，箭头上方立体小字「未完待续」',
  params: [pText('text', '英文', 'To Be Continued'), pText('text2', '中文', '未完待续'), pColor('accent', '箭头色', '#C9B04A')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#C9B04A')
    const arrow = (): void => K.poly(c, [-122, 8, -88, -24, -88, -12, 120, -12, 120, 28, -88, 28, -88, 40])
    cut(s, arrow, { w: 4 })
    arrow()
    fill(c, lg(c, 0, -24, 0, 40, shade(col, 0.35), col, shade(col, -0.25)))
    K.stripes(s, arrow, rgba('#FFFFFF', 0), rgba('#5C4A1A', 0.12), 8, -0.8)
    arrow()
    stroke(c, '#3A2A10', 3)
    text(s, s.str('text', 'To Be Continued'), 14, 8, { size: 22, font: F.serif, weight: 900, italic: true, fill: '#4A3416', st: [[rgba('#FFF7D0', 0.8), 3]], maxW: 196 })
    c.save()
    c.translate(-30, -36)
    c.rotate(-0.05)
    comic(s, s.str('text2', '未完待续'), 0, 0, 24, lg(c, 0, -12, 0, 12, '#FFFFFF', '#FFE7A0'), '#4A3416', 140)
    c.restore()
  }
})
