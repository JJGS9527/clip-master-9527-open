/**
 * 婚礼：中式与西式婚礼视频叠加贴纸（囍字、对戒、捧花、香槟、喜糖、红包、相框…）。
 * 坐标与时间约定见 kit.ts（100 单位 = 画面短边 30%，s.t = 片段内秒数）。
 */

import type { StickerAssetDef } from '../stickers'
import {
  F,
  PI,
  TAU,
  arcText,
  bez,
  block,
  c01,
  chrome,
  circ,
  confetti,
  cut,
  drop,
  ease,
  fill,
  glint,
  gloss,
  gold,
  heart,
  lerp,
  lg,
  noShadow,
  pColor,
  pText,
  pack,
  poly,
  popScale,
  rad,
  rays,
  rg,
  rgba,
  rim,
  rnd,
  rr,
  rrc,
  scallop,
  seg,
  shade,
  sparks,
  star,
  stroke,
  text,
  trim,
  twinkle,
  type C,
  type PackSpec,
  type Pt,
  type S
} from './kit'
import * as K from './kit'

export const WEDDING_STICKERS: StickerAssetDef[] = []
const add = (spec: Omit<PackSpec, 'cat'>): void => {
  WEDDING_STICKERS.push(pack({ ...spec, cat: 'wedding' }))
}

const RED = '#D81E2A'
const DEEP_RED = '#8F0F17'
const PINK = '#FF5A8A'
const IVORY = '#FFF7E6'
const INK = '#2B1B22'
const ROSE = '#E93E5A'
const EMERALD = '#0F8F6B'


function ribbon(c: C, x: number, y: number, w: number, h: number, col: string): void {
  poly(c, [x - w / 2, y - h / 2, x + w / 2, y - h / 2, x + w / 2 - 10, y, x + w / 2, y + h / 2, x - w / 2, y + h / 2, x - w / 2 + 10, y])
  fill(c, lg(c, x, y - h / 2, x, y + h / 2, shade(col, 0.25), col, shade(col, -0.22)))
}

function roseHead(s: S, x: number, y: number, r: number, open = 1, col = ROSE): void {
  const c = s.c
  c.save()
  c.translate(x, y)
  c.rotate(-0.35)
  drop(s, 0.24, 5, 2)
  for (let i = 5; i >= 0; i -= 1) {
    const a = (i / 6) * TAU + open * 0.45
    c.save()
    c.rotate(a)
    c.scale(1, 0.55 + open * 0.28)
    circ(c, r * 0.22, 0, r * (0.34 + i * 0.035) * open)
    fill(c, lg(c, -r, -r, r, r, shade(col, 0.38), col, shade(col, -0.28)))
    c.restore()
  }
  circ(c, 0, 0, r * 0.32)
  fill(c, lg(c, -r, -r, r, r, '#FFF0F4', col, shade(col, -0.35)))
  noShadow(c)
  c.restore()
}

function leaf(c: C, x: number, y: number, r: number, a: number, col = EMERALD): void {
  c.save()
  c.translate(x, y)
  c.rotate(a)
  c.beginPath()
  c.moveTo(0, 0)
  c.bezierCurveTo(r * 0.7, -r * 0.55, r * 1.35, -r * 0.12, r * 1.55, 0)
  c.bezierCurveTo(r * 1.35, r * 0.12, r * 0.7, r * 0.55, 0, 0)
  c.closePath()
  fill(c, lg(c, 0, -r * 0.5, 0, r * 0.5, shade(col, 0.2), col, shade(col, -0.25)))
  c.restore()
}

function ringShape(s: S, x: number, y: number, rx: number, ry: number, rot: number, col = '#F6D56B'): void {
  const c = s.c
  c.save()
  c.translate(x, y)
  c.rotate(rot)
  drop(s, 0.28, 5, 2)
  c.beginPath()
  c.ellipse(0, 0, rx, ry, 0, 0, TAU)
  stroke(c, gold(c, -ry, ry), 7)
  noShadow(c)
  c.beginPath()
  c.ellipse(-rx * 0.25, -ry * 0.35, rx * 0.25, ry * 0.12, -0.55, 0, TAU)
  fill(c, rgba('#FFFFFF', 0.7))
  c.beginPath()
  c.ellipse(0, 0, rx, ry, 0, 0, TAU)
  stroke(c, shade(col, -0.35), 1.2)
  c.restore()
}

function diamond(s: S, x: number, y: number, r: number): void {
  const c = s.c
  const path = (): void => {
    poly(c, [x - r, y - r * 0.25, x - r * 0.38, y - r, x + r * 0.38, y - r, x + r, y - r * 0.25, x, y + r])
  }
  drop(s, 0.22, 5, 2)
  path()
  fill(c, lg(c, x - r, y - r, x + r, y + r, '#FFFFFF', '#BFEFFF', '#6EC9FF'))
  noShadow(c)
  path()
  stroke(c, 'rgba(70,120,160,0.45)', 1.4)
  c.beginPath()
  c.moveTo(x - r, y - r * 0.25)
  c.lineTo(x, y + r)
  c.lineTo(x + r, y - r * 0.25)
  c.moveTo(x - r * 0.38, y - r)
  c.lineTo(x, y + r)
  c.lineTo(x + r * 0.38, y - r)
  stroke(c, 'rgba(255,255,255,0.65)', 1)
}

/** 白鸽（朝右飞），wing -1..1 = 翅膀位置 */
function dove(c: C, x: number, y: number, sc: number, wing: number): void {
  c.save()
  c.translate(x, y)
  c.scale(sc, sc)
  const edge = 'rgba(96,112,150,0.6)'
  // 翅膀：前缘一道弧到翅尖，后缘几瓣羽毛收回肩膀
  const feathers = (front: boolean): void => {
    c.save()
    c.translate(front ? 2 : 6, front ? -5 : -8)
    c.rotate(front ? 0.05 - wing * 0.55 : 0.4 - wing * 0.45)
    c.beginPath()
    c.moveTo(7, 0)
    c.bezierCurveTo(6, -20, -6, -40, -28, -48)
    c.quadraticCurveTo(-30, -36, -19, -35)
    c.quadraticCurveTo(-27, -25, -15, -24)
    c.quadraticCurveTo(-21, -13, -10, -13)
    c.quadraticCurveTo(-12, -3, -8, 2)
    c.closePath()
    fill(c, front ? lg(c, -28, -48, 6, 0, '#E6EEF8', '#FFFFFF') : '#CBD6E6')
    stroke(c, edge, 1.3)
    c.restore()
  }
  feathers(false)
  // 扇形尾羽
  for (const [a, col] of [[-0.34, '#DCE4F0'], [0.02, '#EFF3FA'], [0.36, '#FFFFFF']] as Array<[number, string]>) {
    c.save()
    c.translate(-12, 4)
    c.rotate(a)
    c.beginPath()
    c.moveTo(0, -5)
    c.quadraticCurveTo(-18, -7, -28, -4)
    c.quadraticCurveTo(-32, 0, -28, 4)
    c.quadraticCurveTo(-18, 5, 0, 5)
    c.closePath()
    fill(c, col)
    stroke(c, edge, 1.1)
    c.restore()
  }
  // 身子和头
  c.beginPath()
  c.moveTo(20, -18)
  c.bezierCurveTo(30, -18, 33, -8, 29, -3)
  c.bezierCurveTo(27, 8, 16, 15, 2, 14)
  c.bezierCurveTo(-8, 13, -16, 9, -17, 4)
  c.bezierCurveTo(-12, -4, 0, -5, 9, -8)
  c.bezierCurveTo(10, -14, 14, -18, 20, -18)
  c.closePath()
  fill(c, lg(c, 0, -18, 0, 15, '#FFFFFF', '#E6EDF7'))
  stroke(c, edge, 1.3)
  circ(c, 23, -11, 2)
  fill(c, INK)
  poly(c, [30, -10, 39, -7, 30, -5])
  fill(c, '#FFB03A')
  feathers(true)
  c.restore()
}

function lantern(s: S, x: number, y: number, sc: number, sway: number, col = RED): void {
  const c = s.c
  c.save()
  c.translate(x, y)
  c.rotate(sway)
  c.scale(sc, sc)
  stroke(c, gold(c, -56, -28), 2.2)
  c.beginPath()
  c.moveTo(0, -62)
  c.lineTo(0, -44)
  c.stroke()
  rr(c, -24, -46, 48, 9, 4)
  fill(c, gold(c, -46, -37))
  const body = (): void => {
    c.beginPath()
    c.ellipse(0, -4, 34, 43, 0, 0, TAU)
  }
  cut(s, body, { w: 3.5, blur: 6, oy: 3 })
  body()
  fill(c, lg(c, 0, -47, 0, 39, shade(col, 0.25), col, shade(col, -0.35)))
  gloss(s, body, -44, -10, 0.32)
  for (const xx of [-18, 0, 18]) {
    c.beginPath()
    c.ellipse(xx * 0.4, -4, Math.max(4, 34 - Math.abs(xx) * 0.8), 43, 0, -PI / 2, PI / 2)
    stroke(c, rgba('#FFD36A', 0.55), 1.3)
  }
  text(s, '囍', 0, -3, { size: 30, font: F.song, weight: 900, fill: '#FFD36A', st: [[shade(col, -0.45), 3]], maxW: 42 })
  rr(c, -22, 36, 44, 8, 4)
  fill(c, gold(c, 36, 44))
  for (let i = 0; i < 5; i += 1) {
    c.beginPath()
    c.moveTo(-14 + i * 7, 44)
    c.lineTo(-17 + i * 8, 62)
    stroke(c, '#FFD36A', 1.6)
  }
  c.restore()
}

function envelopePath(c: C, x: number, y: number, w: number, h: number): void {
  rr(c, x - w / 2, y - h / 2, w, h, 8)
  c.moveTo(x - w / 2, y - h / 2)
  c.lineTo(x, y + h * 0.08)
  c.lineTo(x + w / 2, y - h / 2)
  c.moveTo(x - w / 2, y + h / 2)
  c.lineTo(x - w * 0.08, y + h * 0.02)
  c.moveTo(x + w / 2, y + h / 2)
  c.lineTo(x + w * 0.08, y + h * 0.02)
}

function bow(c: C, x: number, y: number, sc: number, col: string): void {
  c.save()
  c.translate(x, y)
  c.scale(sc, sc)
  for (const d of [-1, 1]) {
    c.beginPath()
    c.moveTo(0, 0)
    c.bezierCurveTo(d * 18, -22, d * 48, -22, d * 52, 0)
    c.bezierCurveTo(d * 48, 22, d * 18, 22, 0, 0)
    fill(c, lg(c, 0, -20, 0, 20, shade(col, 0.25), col, shade(col, -0.25)))
  }
  circ(c, 0, 0, 9)
  fill(c, shade(col, -0.2))
  c.restore()
}

add({
  id: 'pk-wedding-double-happiness',
  name: '囍字盖章',
  box: [170, 170],
  at: [0.5, 0.22],
  kw: '囍 喜字 中式 盖章 红色 婚礼 结婚',
  note: '红色花边圆章「囍」啪地盖上，周围金粉炸开并轻轻闪光',
  params: [pText('text', '文字', '囍'), pColor('accent', '印章红', RED)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', RED)
    const u = ease.back(s.in(0.36), 2.3)
    const hit = s.still ? 0 : Math.sin(seg(s.t, 0.32, 0.52) * PI)
    c.save()
    c.translate(hit * 1.5, -hit * 1.2)
    c.rotate(rad(-8 + hit * 4))
    c.scale(Math.max(0.001, u * (1 + hit * 0.05)), Math.max(0.001, u * (1 - hit * 0.05)))
    const seal = (): void => scallop(c, 0, 0, 70, 24, 0.08)
    cut(s, seal, { w: 5.5 })
    seal()
    fill(c, rg(c, -18, -20, 6, 72, shade(col, 0.25), col, shade(col, -0.35)))
    gloss(s, seal, -70, -14, 0.28)
    c.save()
    c.setLineDash([5, 4])
    circ(c, 0, 0, 53)
    stroke(c, rgba('#FFD36A', 0.86), 2.2)
    c.restore()
    block(s, s.str('text', '囍'), 0, 1, { size: 72, font: F.song, weight: 900, fill: gold(c, -38, 42), st: [[DEEP_RED, 7]], maxW: 96 }, 3, shade(col, -0.45), 0.5, 0.7)
    c.restore()
    sparks(s, { n: 16, t0: 0.34, dur: 0.56, r0: 50, r1: 94, size: 2.6, colors: ['#FFD36A', '#FFFFFF', col], kind: 'star', seed: 1 })
    twinkle(s, 72, -54, 6, '#FFD36A', 1.2, 0.1)
    twinkle(s, -70, 42, 5, '#FFFFFF', 1.4, 0.55)
  }
})

add({
  id: 'pk-wedding-rings-spark',
  name: '对戒闪光',
  box: [190, 150],
  at: [0.5, 0.3],
  kw: '对戒 戒指 金戒指 结婚 交换戒指 闪光',
  note: '两枚金戒指从两侧滑入相扣，扣住时迸出小星星，之后闪光扫过',
  params: [pColor('accent', '金色', '#F6C84A')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#F6C84A')
    const u = ease.out3(s.in(0.68))
    const k = s.still ? 1 : Math.sin(seg(s.t, 0.62, 0.92) * PI)
    const dx = (1 - u) * 70
    c.save()
    c.translate(0, s.osc(2.2) * 2)
    ringShape(s, -28 - dx, 4, 36, 24, rad(-20), col)
    ringShape(s, 28 + dx, -2, 36, 24, rad(18), col)
    c.restore()
    if (u >= 1) {
      glint(s, () => {
        c.beginPath()
        c.ellipse(-28, 4, 39, 27, rad(-20), 0, TAU)
        c.ellipse(28, -2, 39, 27, rad(18), 0, TAU)
      }, seg(s.ph(2.1), 0, 0.42), 82, 13, 0.75)
    }
    if (k > 0 || s.still) sparks(s, { n: 14, t0: 0.64, dur: 0.55, r0: 24, r1: 82, size: 2.6, colors: ['#FFFFFF', col, '#FFE7A8'], kind: 'star', seed: 2 })
    twinkle(s, -62, -40, 6, '#FFFFFF', 1.2, 0.2)
    twinkle(s, 72, 30, 5, col, 1.5, 0.65)
  }
})

add({
  id: 'pk-wedding-diamond-ring',
  name: '钻戒光芒',
  box: [180, 190],
  at: [0.75, 0.28],
  kw: '钻戒 求婚 戒指 钻石 闪耀 光芒',
  note: '银色钻戒弹出，钻石上方放射光缓缓旋转，星光周期闪烁',
  params: [pColor('accent', '宝石蓝', '#AEEBFF')],
  draw: (s) => {
    const c = s.c
    const gem = s.col('accent', '#AEEBFF')
    const e = popScale(s.in(0.42), 0.25, 2.4)
    c.save()
    c.translate(0, s.osc(2.6) * 1.8)
    c.scale(e, e)
    c.save()
    c.globalAlpha *= 0.55
    c.rotate(s.still ? 0.2 : s.t * 0.45)
    c.fillStyle = rgba(gem, 0.75)
    rays(c, 0, -52, 22, 74, 14, 0, 0.35, 4)
    c.fill()
    c.restore()
    ringShape(s, 0, 30, 42, 31, 0, '#E8EDF5')
    diamond(s, 0, -46, 34)
    c.beginPath()
    c.moveTo(-22, -22)
    c.lineTo(-9, -2)
    c.lineTo(9, -2)
    c.lineTo(22, -22)
    stroke(c, chrome(c, -24, 0), 5)
    c.restore()
    twinkle(s, -45, -70, 8, '#FFFFFF', 1.1, 0.2)
    twinkle(s, 44, -36, 6, gem, 1.5, 0.62)
  }
})

add({
  id: 'pk-wedding-rose-bloom',
  name: '玫瑰绽放',
  box: [180, 200],
  at: [0.24, 0.3],
  kw: '玫瑰 花 玫瑰花 绽放 浪漫 爱情',
  note: '玫瑰花苞从下方长出并一层层打开，花瓣带高光，枝叶轻轻摇动',
  params: [pColor('accent', '花色', ROSE)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', ROSE)
    const e = ease.out3(s.in(0.55))
    const open = s.still ? 1 : ease.out3(seg(s.t, 0.35, 1.25))
    const sway = s.osc(2.8) * 0.05
    c.save()
    c.rotate(sway)
    c.beginPath()
    c.moveTo(0, 72)
    c.bezierCurveTo(-8, 30, 10, -8, 0, -42)
    stroke(c, lg(c, 0, 72, 0, -42, '#0B6E50', EMERALD), 5)
    leaf(c, -4, 22, 18, rad(158))
    leaf(c, 6, 4, 15, rad(18))
    c.save()
    c.translate(0, (1 - e) * 60)
    roseHead(s, 0, -48, 42, Math.max(0.25, open), col)
    c.restore()
    c.restore()
    twinkle(s, 48, -80, 5, '#FFFFFF', 1.4, 0.5)
  }
})

add({
  id: 'pk-wedding-bouquet',
  name: '手捧花',
  box: [190, 190],
  at: [0.72, 0.34],
  kw: '捧花 手捧花 花束 玫瑰 新娘 花',
  note: '一束粉白花朵从下方弹出，丝带飘一下，花头轻轻呼吸',
  params: [pColor('accent', '主花色', PINK)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', PINK)
    const e = popScale(s.in(0.45), 0.2, 2)
    c.save()
    c.translate(0, (1 - e) * 48)
    c.scale(e, e)
    c.rotate(s.osc(3) * 0.04)
    for (const a of [-0.42, -0.2, 0.05, 0.28, 0.5]) {
      c.save()
      c.rotate(a)
      stroke(c, '#2C8C62', 3)
      c.beginPath()
      c.moveTo(0, 72)
      c.lineTo(0, -8)
      c.stroke()
      c.restore()
    }
    const flowers: Array<[number, number, number, string]> = [
      [-32, -20, 20, col],
      [-8, -34, 23, '#FFFFFF'],
      [24, -24, 21, shade(col, 0.22)],
      [-12, -4, 19, '#FFE3EC'],
      [32, 0, 17, '#FFF7C6']
    ]
    flowers.forEach(([x, y, r, cc], i) => roseHead(s, x + s.osc(2.4, i * 0.1) * 1.5, y, r, 0.95, cc))
    bow(c, 0, 48, 0.72, '#FF6B8A')
    c.restore()
    twinkle(s, 54, -52, 5, '#FFFFFF', 1.2, 0.3)
  }
})

add({
  id: 'pk-wedding-champagne',
  name: '香槟碰杯',
  box: [210, 170],
  at: [0.5, 0.32],
  kw: '香槟 碰杯 酒杯 干杯 庆祝 婚礼',
  note: '两只香槟杯从两边靠近碰杯，酒液晃动，碰上时金色泡泡和星光飞出',
  params: [pColor('accent', '酒液', '#F6D56B')],
  draw: (s) => {
    const c = s.c
    const wine = s.col('accent', '#F6D56B')
    const u = ease.out3(s.in(0.7))
    const hit = s.still ? 0 : Math.sin(seg(s.t, 0.66, 0.84) * PI)
    const glass = (x: number, rot: number): void => {
      c.save()
      c.translate(x, 0)
      c.rotate(rot)
      drop(s, 0.2, 5, 2)
      c.beginPath()
      c.moveTo(-18, -58)
      c.lineTo(18, -58)
      c.bezierCurveTo(16, -14, 8, 2, 0, 6)
      c.bezierCurveTo(-8, 2, -16, -14, -18, -58)
      c.closePath()
      fill(c, lg(c, 0, -58, 0, 6, 'rgba(255,255,255,0.75)', 'rgba(180,225,255,0.22)'))
      c.save()
      c.beginPath()
      c.moveTo(-14, -28)
      c.quadraticCurveTo(0, -22 + hit * 4, 14, -28)
      c.lineTo(8, -2)
      c.quadraticCurveTo(0, 4, -8, -2)
      c.closePath()
      fill(c, rgba(wine, 0.82))
      c.restore()
      c.beginPath()
      c.moveTo(0, 6)
      c.lineTo(0, 46)
      stroke(c, chrome(c, 0, 46), 4)
      c.beginPath()
      c.ellipse(0, 51, 23, 5, 0, 0, TAU)
      fill(c, chrome(c, 46, 56))
      noShadow(c)
      c.restore()
    }
    glass(-40 - (1 - u) * 70, rad(13 - hit * 7))
    glass(40 + (1 - u) * 70, rad(-13 + hit * 7))
    if (!s.still) sparks(s, { n: 16, x: 0, y: -42, t0: 0.68, dur: 0.5, r1: 70, size: 2.5, colors: [wine, '#FFFFFF'], kind: 'star', seed: 5 })
    for (let i = 0; i < 10; i += 1) {
      const ph = s.still ? rnd(i, 3) : (s.t * 0.55 + rnd(i, 3)) % 1
      c.save()
      c.globalAlpha *= Math.sin(ph * PI) * 0.75
      circ(c, -14 + rnd(i, 4) * 28, -46 - ph * 48, 1.5 + rnd(i, 5) * 2)
      fill(c, wine)
      c.restore()
    }
  }
})

add({
  id: 'pk-wedding-heart-balloons',
  name: '爱心气球',
  box: [190, 220],
  at: [0.78, 0.28],
  kw: '爱心 气球 心形气球 浪漫 飘动',
  note: '三只爱心气球升起，绳子轻摆，气球表面有高光和轻微呼吸',
  params: [pColor('accent', '主气球色', '#FF4D7D')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#FF4D7D')
    const items: Array<[number, number, number, string]> = [
      [-34, -18, 26, col],
      [18, -38, 30, '#FF8AB0'],
      [48, -4, 23, '#FFD23A']
    ]
    items.forEach(([x0, y0, r, cc], i) => {
      const u = ease.out3(s.in(0.6, i * 0.12))
      const x = x0 + s.osc(2.2 + i * 0.3, i * 0.2) * 4
      const y = y0 + (1 - u) * 90 + s.osc(3, i * 0.33) * 3
      c.save()
      c.globalAlpha *= u
      c.beginPath()
      c.moveTo(x, y + r * 0.8)
      c.bezierCurveTo(x - 8, 38, -8, 64, 0, 76)
      stroke(c, 'rgba(255,255,255,0.8)', 1.4)
      const hp = (): void => heart(c, x, y, r)
      cut(s, hp, { w: 3.5, blur: 6, oy: 3 })
      hp()
      fill(c, rg(c, x - r * 0.35, y - r * 0.45, 3, r * 1.2, shade(cc, 0.45), cc, shade(cc, -0.25)))
      c.beginPath()
      c.ellipse(x - r * 0.3, y - r * 0.45, r * 0.18, r * 0.1, -0.5, 0, TAU)
      fill(c, 'rgba(255,255,255,0.55)')
      c.restore()
    })
    bow(c, 0, 78, 0.5, PINK)
  }
})

add({
  id: 'pk-wedding-candy-box',
  name: '喜糖盒',
  box: [180, 170],
  at: [0.72, 0.34],
  kw: '喜糖 糖盒 礼盒 糖果 中式 喜庆',
  note: '红色喜糖盒弹出，带蝴蝶结的盒盖掀开，里面的彩色糖果蹦出来，盒面金色囍字闪光',
  params: [pText('text', '盒面字', '囍'), pColor('accent', '盒色', RED), pColor('accent2', '蝴蝶结色', '#FFD36A')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', RED)
    const bowCol = s.col('accent2', '#FFD36A')
    const e = popScale(s.in(0.35), 0.2, 2.1)
    c.save()
    c.scale(e, e)
    const open = s.still ? 1 : ease.out3(seg(s.t, 0.35, 0.75))
    const candies = ['#FFD23A', '#FF6B8A', '#7FD6FF', '#FFFFFF']
    /** 两头拧起来的包装糖 */
    const candy = (x: number, y: number, rot: number, color: string): void => {
      c.save()
      c.translate(x, y)
      c.rotate(rot)
      for (const d of [-1, 1]) {
        poly(c, [d * 7, 0, d * 15, -6, d * 15, 6])
        fill(c, shade(color, -0.12))
      }
      rrc(c, 0, 0, 16, 11, 5)
      fill(c, color)
      c.beginPath()
      c.moveTo(-3, -4)
      c.lineTo(2, 4)
      stroke(c, 'rgba(255,255,255,0.7)', 2)
      c.restore()
    }
    // 盒口（开盖后看到里面的糖）
    if (open > 0) {
      rr(c, -50, -12, 100, 14, 4)
      fill(c, shade(col, -0.55))
      for (let i = 0; i < 5; i += 1) candy(-36 + i * 18, -8 - (i % 2) * 4 * open, (rnd(i, 5) - 0.5) * 1.4, candies[i % 4])
    }
    const box = (): void => rr(c, -54, -6, 108, 72, 12)
    cut(s, box, { w: 4 })
    box()
    fill(c, lg(c, 0, -6, 0, 66, shade(col, 0.18), col, shade(col, -0.3)))
    gloss(s, box, -6, 24, 0.3)
    rr(c, -54, 44, 108, 7, 0)
    fill(c, gold(c, 44, 51))
    text(s, s.str('text', '囍'), 0, 24, { size: 32, font: F.song, weight: 900, fill: gold(c, 6, 42), st: [[shade(col, -0.35), 3]], maxW: 92 })
    // 盒盖：绕左上角掀开
    c.save()
    c.translate(-57, -6)
    c.rotate(-0.44 * open)
    const lid = (): void => rr(c, 0, -22, 114, 24, 7)
    cut(s, lid, { w: 3.5, blur: 6, oy: 2 })
    lid()
    fill(c, lg(c, 0, -22, 0, 2, shade(col, 0.28), col, shade(col, -0.18)))
    rr(c, 0, -5, 114, 6, 0)
    fill(c, gold(c, -5, 1))
    bow(c, 57, -25, 0.55, bowCol)
    c.restore()
    c.restore()
    for (let i = 0; i < 7; i += 1) {
      const u = s.still ? 0.7 : seg(s.t, 0.55 + i * 0.04, 1.1 + i * 0.04)
      if (u <= 0) continue
      const x = 14 + (rnd(i, 2) - 0.35) * 96
      const y = -18 - Math.sin(u * PI) * (38 + rnd(i, 3) * 24) + u * 30
      c.save()
      c.globalAlpha *= 1 - seg(u, 0.82, 1)
      candy(x, y, rnd(i, 4) * PI + u * 3, candies[i % 4])
      c.restore()
    }
  }
})

add({
  id: 'pk-wedding-red-envelope',
  name: '红包',
  box: [170, 190],
  at: [0.25, 0.35],
  kw: '红包 利是 祝福 中式 喜钱 红包雨',
  note: '红包从上方落下回弹，封口轻轻打开，金色祝福字和硬币闪一下',
  params: [pText('text', '文字', '百年好合'), pColor('accent', '红包红', RED)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', RED)
    const e = s.in(0.6)
    const y = lerp(-120, 0, ease.bounce(e))
    const open = s.still ? 1 : ease.out3(seg(s.t, 0.55, 0.95))
    c.save()
    c.translate(0, y)
    c.rotate(rad(-6 + s.osc(2) * 2))
    const packPath = (): void => rr(c, -48, -62, 96, 128, 10)
    cut(s, packPath, { w: 4.5 })
    packPath()
    fill(c, lg(c, 0, -62, 0, 66, shade(col, 0.2), col, shade(col, -0.32)))
    poly(c, [-48, -62, 0, -20 + open * 16, 48, -62])
    fill(c, shade(col, -0.18))
    circ(c, 0, -2, 24)
    fill(c, gold(c, -26, 22))
    text(s, s.str('text', '百年好合'), 0, 36, { size: 17, font: F.song, weight: 900, fill: '#FFD36A', maxW: 70 })
    c.restore()
    for (let i = 0; i < 4; i += 1) {
      const u = s.still ? 0.55 : seg(s.t, 0.72 + i * 0.06, 1.2 + i * 0.06)
      if (u <= 0) continue
      c.save()
      c.globalAlpha *= Math.sin(u * PI)
      circ(c, (rnd(i, 8) - 0.5) * 60, -38 - u * 36, 7)
      fill(c, gold(c, -45, -20))
      c.restore()
    }
  }
})

add({
  id: 'pk-wedding-love-knot',
  name: '同心结',
  box: [180, 210],
  at: [0.76, 0.3],
  kw: '同心结 中国结 红绳 中式 结婚 吉祥',
  note: '红色同心结一笔一笔画出，金线包边，吊穗随风轻摇',
  params: [pColor('accent', '红绳色', RED)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', RED)
    const u = ease.io2(s.in(1.0))
    const pts: Pt[] = [
      [0, -62], [38, -26], [0, 10], [-38, -26], [0, -62], [0, 10], [38, 46], [0, 82], [-38, 46], [0, 10]
    ]
    c.save()
    c.rotate(s.osc(2.8) * 0.035)
    trim(c, pts, u)
    stroke(c, '#FFD36A', 13)
    trim(c, pts, u)
    stroke(c, col, 8)
    if (u > 0.75) {
      circ(c, 0, 10, 16)
      fill(c, gold(c, -6, 26))
      text(s, '囍', 0, 11, { size: 15, font: F.song, weight: 900, fill: col })
      for (let i = 0; i < 5; i += 1) {
        c.beginPath()
        c.moveTo(-18 + i * 9, 82)
        c.lineTo(-22 + i * 11 + s.osc(1.8, i * 0.12) * 2, 110)
        stroke(c, '#FFD36A', 1.8)
      }
    }
    c.restore()
  }
})

add({
  id: 'pk-wedding-lanterns',
  name: '红灯笼',
  box: [220, 190],
  at: [0.5, 0.2],
  kw: '红灯笼 灯笼 中式 喜庆 摇晃',
  note: '两盏红灯笼从上方垂下，左右错开轻轻摇晃，金色囍字发光',
  params: [pColor('accent', '灯笼红', RED)],
  draw: (s) => {
    const col = s.col('accent', RED)
    const u = ease.out3(s.in(0.55))
    const c = s.c
    c.strokeStyle = gold(c, -90, -40)
    c.lineWidth = 2
    c.beginPath()
    c.moveTo(-54, -92)
    c.lineTo(-54, -58 + (1 - u) * -40)
    c.moveTo(54, -92)
    c.lineTo(54, -42 + (1 - u) * -40)
    c.stroke()
    c.save()
    c.translate(0, (1 - u) * -55)
    lantern(s, -54, 0, 0.8, s.osc(2.4) * 0.08, col)
    lantern(s, 54, 14, 0.76, s.osc(2.6, 0.3) * -0.08, col)
    c.restore()
    twinkle(s, 0, -70, 5, '#FFD36A', 1.3, 0.3)
  }
})

add({
  id: 'pk-wedding-dragon-phoenix',
  name: '龙凤牌',
  box: [220, 160],
  at: [0.5, 0.25],
  kw: '龙凤呈祥 中式 牌匾 金色 婚礼 吉祥',
  note: '金边红色牌匾弹出，龙凤纹从两侧盘旋，文字「龙凤呈祥」稳稳压中',
  params: [pText('text', '文字', '龙凤呈祥'), pColor('accent', '底色', RED)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', RED)
    const e = popScale(s.in(0.45), 0.2, 2)
    c.save()
    c.scale(e, e)
    const plate = (): void => rrc(c, 0, 0, 190, 86, 18)
    cut(s, plate, { w: 5 })
    plate()
    fill(c, lg(c, 0, -43, 0, 43, shade(col, 0.16), col, shade(col, -0.32)))
    plate()
    stroke(c, gold(c, -43, 43), 4)
    for (const side of [-1, 1]) {
      c.save()
      c.scale(side, 1)
      c.globalAlpha *= 0.75
      c.beginPath()
      c.moveTo(-74, 22)
      c.bezierCurveTo(-50, -40, -8, -30, -28, 4)
      stroke(c, gold(c, -38, 28), 4)
      star(c, -71, 20, 6, 2.5)
      fill(c, '#FFD36A')
      c.restore()
    }
    text(s, s.str('text', '龙凤呈祥'), 0, 2, { size: 31, font: F.song, weight: 900, fill: gold(c, -20, 24), st: [[DEEP_RED, 5]], maxW: 158 })
    c.restore()
    glint(s, () => rrc(c, 0, 0, 190, 86, 18), seg(s.ph(2.7), 0, 0.4), 104, 14, 0.55)
  }
})

add({
  id: 'pk-wedding-love-letter',
  name: '情书展开',
  box: [210, 170],
  at: [0.5, 0.32],
  kw: '情书 信封 打开 情话 爱 爱情',
  note: '信封打开，一张写着 LOVE 的小卡片弹出来，爱心印章发亮',
  params: [pText('text', '卡片文字', 'LOVE'), pColor('accent', '印章色', PINK)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', PINK)
    const e = ease.out3(s.in(0.35))
    const open = s.still ? 1 : ease.out3(seg(s.t, 0.35, 0.78))
    c.save()
    c.globalAlpha *= e
    c.translate(0, (1 - e) * 30)
    const env = (): void => envelopePath(c, 0, 16, 156, 92)
    cut(s, env, { w: 4.5 })
    rr(c, -78, -30, 156, 92, 8)
    fill(c, lg(c, 0, -30, 0, 62, '#FFFFFF', IVORY))
    c.save()
    c.translate(0, -30)
    c.scale(1, Math.cos(open * PI * 0.55))
    poly(c, [-78, 0, 0, 48, 78, 0])
    fill(c, '#F2DFCF')
    c.restore()
    c.save()
    c.translate(0, -open * 46)
    rr(c, -52, -28, 104, 64, 8)
    fill(c, '#FFFDF8')
    text(s, s.str('text', 'LOVE'), 0, -4, { size: 30, font: F.script, weight: 700, fill: col, maxW: 84 })
    heart(c, 0, 20, 8)
    fill(c, rgba(col, 0.8))
    c.restore()
    env()
    stroke(c, 'rgba(170,120,90,0.35)', 1.4)
    c.restore()
    twinkle(s, 62, -50, 5, '#FFFFFF', 1.2, 0.3)
  }
})

add({
  id: 'pk-wedding-heart-lock',
  name: '爱心锁',
  box: [170, 190],
  at: [0.76, 0.32],
  kw: '爱心锁 锁 情侣 永结同心 爱情',
  note: '金色锁梁弹开又扣住，粉色爱心锁体跳一下，钥匙孔闪光',
  params: [pColor('accent', '锁体色', PINK)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', PINK)
    const e = popScale(s.in(0.45), 0.2, 2.1)
    const open = s.still ? 0 : Math.sin(seg(s.t, 0.5, 0.95) * PI) * 0.45
    c.save()
    c.scale(e, e)
    c.save()
    c.translate(0, -18)
    c.rotate(-open)
    c.beginPath()
    c.arc(0, 0, 34, PI * 1.08, PI * 1.92)
    stroke(c, gold(c, -36, 10), 10)
    c.restore()
    const body = (): void => heart(c, 0, 26, 46)
    cut(s, body, { w: 5 })
    body()
    fill(c, rg(c, -15, -4, 4, 58, shade(col, 0.42), col, shade(col, -0.25)))
    gloss(s, body, -22, 26, 0.4)
    circ(c, 0, 24, 8)
    fill(c, gold(c, 16, 32))
    rr(c, -3, 28, 6, 18, 3)
    fill(c, gold(c, 28, 46))
    c.restore()
    twinkle(s, 20, 22, 5, '#FFFFFF', 1.1, 0.2)
  }
})

add({
  id: 'pk-wedding-cupid-arrow',
  name: '丘比特箭',
  box: [240, 150],
  at: [0.5, 0.34],
  kw: '丘比特 箭 爱心 射中 爱情 浪漫',
  note: '爱心先弹出，金箭从左侧划过射中，命中时爱心跳动并迸出星点',
  params: [pColor('accent', '爱心色', PINK)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', PINK)
    const e = popScale(s.in(0.35), 0.2, 2)
    c.save()
    c.scale(e, e)
    heart(c, 0, 12, 42)
    fill(c, rg(c, -14, -8, 4, 56, shade(col, 0.42), col, shade(col, -0.3)))
    gloss(s, () => heart(c, 0, 12, 42), -34, 10, 0.38)
    c.restore()
    const u = s.still ? 1 : ease.io2(seg(s.t, 0.35, 0.95))
    const x = lerp(-150, 68, u)
    c.save()
    c.translate(x, -8)
    c.rotate(rad(-12))
    stroke(c, gold(c, -4, 4), 5)
    c.beginPath()
    c.moveTo(-58, 0)
    c.lineTo(44, 0)
    c.stroke()
    poly(c, [50, 0, 30, -10, 35, 0, 30, 10])
    fill(c, gold(c, -10, 10))
    for (const d of [-1, 1]) {
      poly(c, [-58, 0, -78, d * 12, -66, d * 2])
      fill(c, '#FFFFFF')
    }
    c.restore()
    if (!s.still) sparks(s, { n: 12, x: 24, y: 6, t0: 0.9, dur: 0.5, r1: 62, size: 2.5, colors: [col, '#FFFFFF', '#FFD36A'], kind: 'star', seed: 7 })
  }
})

add({
  id: 'pk-wedding-carousel',
  name: '旋转木马',
  box: [210, 220],
  at: [0.24, 0.35],
  kw: '旋转木马 梦幻 游乐园 浪漫 婚礼',
  note: '迷你旋转木马转起来，扬蹄的小马绕着中柱一圈圈转、上下起伏，顶棚彩灯一闪一闪',
  params: [pColor('accent', '顶棚色', '#FF6B8A'), pColor('horse', '马身色', '#FFFFFF'), pColor('accent2', '鬃毛和马鞍色', '#FF8FB1')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#FF6B8A')
    const coat = s.col('horse', '#FFFFFF')
    const mane = s.col('accent2', '#FF8FB1')
    const e = ease.back(s.in(0.45), 1.7)
    const rot = s.still ? 0.2 : s.t * 1.2
    /** 扬蹄小马（朝右），原点在马身中心 */
    const horse = (k: number): void => {
      const edge = 'rgba(112,64,104,0.75)'
      const shape = (path: () => void, paint: string | CanvasGradient): void => {
        c.beginPath()
        path()
        fill(c, paint)
        stroke(c, edge, 1.2 / k)
      }
      const leg = (pts: number[]): void => {
        c.beginPath()
        c.moveTo(pts[0], pts[1])
        c.lineTo(pts[2], pts[3])
        c.lineTo(pts[4], pts[5])
        stroke(c, edge, 6)
        stroke(c, coat, 4)
        circ(c, pts[4], pts[5], 2.6)
        fill(c, '#C9962F')
      }
      // 远侧两条腿
      leg([9, 7, 20, 10, 18, 19])
      leg([-8, 8, -12, 19, -20, 21])
      // 尾巴
      shape(() => {
        c.moveTo(-14, -3)
        c.bezierCurveTo(-30, -12, -34, 4, -30, 17)
        c.bezierCurveTo(-27, 9, -22, 6, -14, 5)
        c.closePath()
      }, mane)
      // 脖子和头
      shape(() => {
        c.moveTo(4, -3)
        c.bezierCurveTo(9, -10, 10, -18, 17, -23)
        c.bezierCurveTo(24, -27, 30, -21, 33, -14)
        c.bezierCurveTo(34, -10, 30, -7, 27, -10)
        c.lineTo(21, -13)
        c.bezierCurveTo(19, -7, 19, -1, 15, 5)
        c.closePath()
      }, coat)
      shape(() => {
        c.moveTo(17, -22)
        c.lineTo(18, -31)
        c.lineTo(23, -24)
        c.closePath()
      }, coat)
      // 身子
      shape(() => c.ellipse(0, 2, 18, 10, -0.08, 0, TAU), lg(c, 0, -9, 0, 12, coat, shade(coat, -0.14)))
      // 鬃毛
      shape(() => {
        c.moveTo(18, -24)
        c.bezierCurveTo(10, -24, 9, -17, 11, -15)
        c.bezierCurveTo(5, -15, 5, -9, 8, -7)
        c.bezierCurveTo(3, -6, 3, -1, 5, 1)
        c.bezierCurveTo(10, -8, 12, -17, 18, -20)
        c.closePath()
      }, mane)
      circ(c, 25, -18, 1.7)
      fill(c, '#4A2A48')
      // 马鞍
      shape(() => {
        c.moveTo(-8, -7)
        c.quadraticCurveTo(0, -5, 8, -8)
        c.lineTo(6, 5)
        c.quadraticCurveTo(0, 8, -6, 5)
        c.closePath()
      }, mane)
      rr(c, -6, 2, 12, 2.4, 1)
      fill(c, '#FFD36A')
      // 近侧两条腿
      leg([11, 9, 17, 17, 11, 23])
      leg([-11, 8, -19, 14, -20, 23])
    }
    c.save()
    c.scale(Math.max(0.001, e), Math.max(0.001, e))
    // 中柱
    rr(c, -5, -52, 10, 122, 4)
    fill(c, lg(c, -5, 0, 5, 0, '#B07A1E', '#FFE9A8', '#B07A1E'))
    // 马按前后排序画：后排先画
    const riders = [0, 1, 2]
      .map((i) => ({ i, a: rot + (i * TAU) / 3 }))
      .sort((p, q) => Math.sin(p.a) - Math.sin(q.a))
    for (const { i, a } of riders) {
      const x = Math.cos(a) * 56
      const depth = Math.sin(a)
      const k = 1.08 + depth * 0.2
      const y = 20 + depth * 5 + Math.sin(s.t * TAU * 0.9 + i * 2.1) * 7
      // 前排往左跑、后排往右跑；转到两侧时看起来变窄
      const turn = (depth > 0 ? -1 : 1) * (0.45 + 0.55 * Math.abs(depth))
      c.save()
      c.globalAlpha *= 0.8 + depth * 0.2
      c.beginPath()
      c.moveTo(x, -46)
      c.lineTo(x, 66)
      stroke(c, gold(c, -46, 66), 2.6)
      c.translate(x, y)
      c.scale(turn * k, k)
      horse(k)
      c.restore()
    }
    // 底座
    rrc(c, 0, 66, 156, 12, 6)
    fill(c, lg(c, 0, 60, 0, 72, shade(col, 0.3), col))
    rrc(c, 0, 77, 172, 14, 7)
    fill(c, gold(c, 70, 84))
    // 顶棚
    const roof = (): void => {
      c.beginPath()
      c.moveTo(-84, -46)
      c.quadraticCurveTo(-30, -62, 0, -94)
      c.quadraticCurveTo(30, -62, 84, -46)
      c.closePath()
    }
    cut(s, roof, { w: 4 })
    roof()
    fill(c, lg(c, 0, -94, 0, -46, shade(col, 0.3), col, shade(col, -0.25)))
    c.save()
    roof()
    c.clip()
    for (let i = -3; i <= 3; i += 2) {
      poly(c, [0, -96, i * 21 - 9, -44, i * 21 + 9, -44])
      fill(c, rgba(IVORY, 0.85))
    }
    c.restore()
    for (let i = 0; i < 6; i += 1) {
      const x = -84 + i * 28
      c.beginPath()
      c.moveTo(x, -46)
      c.quadraticCurveTo(x + 14, -30, x + 28, -46)
      c.closePath()
      fill(c, i % 2 ? IVORY : '#FFD36A')
    }
    for (let i = 0; i < 7; i += 1) {
      const on = s.still ? i % 2 === 0 : Math.floor(s.t * 4 + i) % 2 === 0
      circ(c, -81 + i * 27, -46, 3.6)
      fill(c, on ? '#FFF6B0' : '#C9962F')
    }
    // 顶上的小旗
    c.beginPath()
    c.moveTo(0, -92)
    c.lineTo(0, -110)
    stroke(c, '#FFD36A', 2.4)
    poly(c, [0, -110, 18, -105, 0, -99])
    fill(c, mane)
    c.restore()
  }
})

// ── 升级版（白鸽 / 车牌 / 领结 / 头纱 / 蛋糕 / 礼花 / 花瓣 / 抛捧花）──────────────

const GOLD_LINE = '#D9B25A'

/** 参数化心形轮廓点（中心在 0,0，宽约 2r） */
function heartPts(r: number, n = 72): Pt[] {
  const out: Pt[] = []
  for (let i = 0; i < n; i += 1) {
    const t = (i / n) * TAU
    const x = 16 * Math.pow(Math.sin(t), 3)
    const y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))
    out.push([(x / 16) * r, (y / 16) * r + r * 0.12])
  }
  return out
}

/** 缎带横幅（两端燕尾、中段微弯），文字压在上面 */
function satinBanner(s: S, str: string, y: number, w: number, col: string, size = 18, ink = '#FFFFFF'): void {
  const c = s.c
  const h = size * 1.7
  for (const d of [-1, 1]) {
    poly(c, [d * (w / 2 - 6), y - h / 2 + 8, d * (w / 2 + 22), y - h / 2 + 8, d * (w / 2 + 12), y + 8, d * (w / 2 + 22), y + h / 2 + 8, d * (w / 2 - 6), y + h / 2 + 8])
    fill(c, shade(col, -0.28))
  }
  const body = (): void => {
    c.beginPath()
    c.moveTo(-w / 2, y - h / 2)
    c.quadraticCurveTo(0, y - h / 2 - 8, w / 2, y - h / 2)
    c.lineTo(w / 2, y + h / 2)
    c.quadraticCurveTo(0, y + h / 2 - 8, -w / 2, y + h / 2)
    c.closePath()
  }
  cut(s, body, { w: 3.5, blur: 6, oy: 3 })
  body()
  fill(c, lg(c, 0, y - h / 2, 0, y + h / 2, shade(col, 0.3), col, shade(col, -0.18)))
  gloss(s, body, y - h / 2 - 8, y, 0.35)
  text(s, str, 0, y - 3, { size, font: F.song, weight: 900, fill: ink, sp: 3, sh: [rgba(shade(col, -0.6), 0.5), 3, 1], maxW: w - 16 })
}

add({
  id: 'pk-wedding-doves',
  name: '白鸽飞起',
  box: [240, 190],
  at: [0.5, 0.22],
  kw: '白鸽 鸽子 飞翔 和平 婚礼 浪漫 永结同心 衔缎带',
  note: '一对白鸽从两侧振翅飞入，在空中悬停扑翅，嘴里衔着一条红缎带「永结同心」，缎带随翅膀起伏，身边金色光点闪烁',
  params: [pText('text', '缎带字', '永结同心'), pColor('accent', '缎带色', RED)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', RED)
    const e = s.still ? 1 : ease.out3(seg(t, 0, 0.9))
    const bob = s.still ? 0 : Math.sin(t * TAU * 1.6) * 4
    const be = s.still ? 1 : ease.back(seg(t, 0.55, 0.95), 1.6)
    c.save()
    c.translate(0, bob * 0.5)
    if (be > 0) {
      c.save()
      K.scaleAt(c, 0, 40, Math.max(0.001, be), 1)
      satinBanner(s, s.str('text', '永结同心'), 40, 132, col, 19, '#FFE7A0')
      c.restore()
      // 缎带两头衔在鸽嘴里
      for (const d of [-1, 1]) {
        const bx = d * (lerp(170, 64, e) - 34)
        const by = lerp(60, -22, e) + (d > 0 ? bob : -bob) - 6
        c.beginPath()
        c.moveTo(bx, by)
        c.quadraticCurveTo(bx + d * 4, by + 34, d * 54 * be, 26)
        stroke(c, shade(col, -0.2), 3)
      }
    }
    for (const d of [-1, 1]) {
      const x = d * lerp(170, 64, e)
      const y = lerp(60, -22, e) + (d > 0 ? bob : -bob)
      const wing = s.still ? 0.6 : Math.sin(t * TAU * 3 + (d > 0 ? 0 : 1.3))
      c.save()
      c.translate(x, y)
      c.scale(-d, 1)
      c.save()
      K.glow(s, 'rgba(255,255,255,0.75)', 10)
      dove(c, 0, 0, 0.9, wing)
      c.restore()
      dove(c, 0, 0, 0.9, wing)
      c.restore()
    }
    c.restore()
    twinkle(s, -96, -60, 6, '#FFE7A0', 1.3, 0)
    twinkle(s, 92, -66, 7, '#FFFFFF', 1.1, 0.4)
    twinkle(s, 0, -70, 5, '#FFE7A0', 1.6, 0.8)
  }
})

add({
  id: 'pk-wedding-just-married',
  name: '婚车车牌',
  box: [250, 160],
  at: [0.5, 0.8],
  kw: 'Just Married 婚车 车牌 新婚 标牌 罐头 新婚快乐',
  note: '复古镀铬边的婚车车牌从下方弹上来，花体「Just Married」被一道光扫过，牌下一串小罐头被绳子拖着叮叮当当地跳，爱心从车尾飘出',
  params: [pText('text', '花体字', 'Just Married'), pText('text2', '小字', '新婚快乐'), pColor('accent', '牌面色', '#FFE1EA')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', '#FFE1EA')
    const e = s.still ? 1 : ease.back(s.in(0.45), 1.5)
    c.save()
    c.translate(0, (1 - e) * 70 - 14)
    // 罐头
    for (let i = 0; i < 4; i += 1) {
      const x0 = -72 + i * 48
      const jump = s.still ? 0 : Math.abs(Math.sin(t * 5.2 + i * 1.7)) * 6
      const rot = s.still ? (i % 2 ? 0.2 : -0.15) : Math.sin(t * 5.2 + i * 1.7) * 0.25
      const cy = 74 - jump
      c.beginPath()
      c.moveTo(x0 * 0.6, 34)
      c.quadraticCurveTo(x0 * 0.8, 58, x0, cy - 10)
      stroke(c, 'rgba(255,255,255,0.85)', 1.6)
      c.save()
      c.translate(x0, cy)
      c.rotate(rot)
      const can = (): void => rrc(c, 0, 0, 18, 22, 3)
      cut(s, can, { w: 2.5, blur: 4, oy: 2 })
      can()
      fill(c, K.chrome(c, -11, 11, -9, 9))
      rr(c, -9, -3, 18, 6, 0)
      fill(c, i % 2 ? PINK : '#7BC8F6')
      c.restore()
    }
    const plate = (): void => rrc(c, 0, 0, 220, 70, 14)
    cut(s, plate, { w: 5 })
    plate()
    fill(c, K.chrome(c, -35, 35))
    const inner = (): void => rrc(c, 0, 0, 206, 56, 9)
    inner()
    fill(c, lg(c, 0, -28, 0, 28, '#FFFFFF', col))
    rim(s, inner, 'rgba(120,60,80,0.35)', 2.5, 5)
    for (const x of [-92, 92]) {
      circ(c, x, -18, 3.4)
      fill(c, K.chrome(c, -21, -15))
      circ(c, x, 18, 3.4)
      fill(c, K.chrome(c, 15, 21))
    }
    heart(c, -78, 0, 8)
    fill(c, PINK)
    heart(c, 78, 0, 8)
    fill(c, PINK)
    text(s, s.str('text', 'Just Married'), 0, -4, { size: 30, font: F.script, weight: 700, fill: DEEP_RED, maxW: 140 })
    text(s, s.str('text2', '新婚快乐'), 0, 19, { size: 10, font: F.hei, weight: 800, fill: rgba(DEEP_RED, 0.7), sp: 5, maxW: 120 })
    glint(s, inner, s.still ? -1 : seg(s.ph(2.6, 0.5), 0, 0.4), 110, 12, 0.7)
    c.restore()
    // 飘出的爱心
    if (!s.still) {
      for (let i = 0; i < 4; i += 1) {
        const u = (t * 0.55 + i * 0.25) % 1
        c.save()
        c.globalAlpha *= Math.sin(u * PI) * 0.9
        heart(c, 96 + u * 14 + Math.sin(u * 8 + i) * 6, -40 - u * 46, 5 + i % 2 * 2)
        fill(c, i % 2 ? PINK : '#FFFFFF')
        c.restore()
      }
    }
  }
})

/** 立体缎面领结 */
function bowTie(s: S, col: string): void {
  const c = s.c
  const wingP = (d: number): void => {
    c.beginPath()
    c.moveTo(d * 10, -10)
    c.bezierCurveTo(d * 30, -30, d * 58, -34, d * 62, -18)
    c.quadraticCurveTo(d * 66, 0, d * 62, 18)
    c.bezierCurveTo(d * 58, 34, d * 30, 30, d * 10, 10)
    c.closePath()
  }
  cut(s, () => {
    c.beginPath()
    wingP(-1)
    wingP(1)
  }, { w: 4 })
  for (const d of [-1, 1]) {
    wingP(d)
    fill(c, lg(c, 0, -34, 0, 34, shade(col, 0.35), col, shade(col, -0.5)))
    c.save()
    wingP(d)
    c.clip()
    for (const k of [-12, 0, 12]) {
      c.beginPath()
      c.moveTo(d * 14, k * 0.4)
      c.quadraticCurveTo(d * 36, k * 1.4, d * 60, k * 1.6)
      stroke(c, rgba('#000000', 0.25), 2.2)
      c.beginPath()
      c.moveTo(d * 14, k * 0.4 - 2)
      c.quadraticCurveTo(d * 36, k * 1.4 - 2, d * 60, k * 1.6 - 2)
      stroke(c, rgba('#FFFFFF', 0.14), 1.2)
    }
    c.restore()
    K.ell(c, d * 40, -18, 14, 4, d * 0.25)
    fill(c, rgba('#FFFFFF', 0.25))
  }
  const knot = (): void => rrc(c, 0, 0, 22, 30, 7)
  knot()
  fill(c, lg(c, -11, 0, 11, 0, shade(col, -0.4), shade(col, 0.3), shade(col, -0.4)))
  K.gloss(s, knot, -15, 0, 0.3)
}

add({
  id: 'pk-wedding-bowtie',
  name: '新郎领结',
  box: [200, 170],
  at: [0.76, 0.32],
  kw: '新郎 领结 蝴蝶结 西装 婚礼 绅士 伴郎',
  note: '白衬衫领角先翻出来，缎面黑领结「啪」地弹开并左右扭一下，褶皱高光流动，下方金色小牌「新郎」',
  params: [pText('text', '名牌', '新郎'), pColor('accent', '领结色', '#1B1D26')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', '#1B1D26')
    const ce = s.still ? 1 : ease.out3(seg(t, 0, 0.35))
    const be = s.still ? 1 : ease.back(seg(t, 0.25, 0.6), 2.6)
    const wig = s.still ? 0 : Math.sin(seg(t, 0.6, 1.1) * TAU) * 0.12 * (1 - seg(t, 0.6, 1.1)) + Math.sin(t * 1.8) * 0.03
    c.save()
    c.translate(0, -12)
    for (const d of [-1, 1]) {
      c.save()
      K.scaleAt(c, 0, -30, ce, 1)
      const collar = (): void => poly(c, [d * 6, -28, d * 52, -44, d * 36, 14, d * 10, 2])
      cut(s, collar, { w: 4 })
      collar()
      fill(c, lg(c, 0, -40, 0, 26, '#FFFFFF', '#E6ECF4'))
      stroke(c, 'rgba(90,110,140,0.55)', 1.8)
      c.restore()
    }
    if (be > 0) {
      c.save()
      K.scaleAt(c, 0, 0, Math.max(0.001, be))
      K.rotAt(c, 0, 0, wig)
      bowTie(s, col)
      c.restore()
    }
    c.restore()
    const te = s.still ? 1 : ease.back(seg(t, 0.55, 0.85), 2)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 0, 52, Math.max(0.001, te))
      const plate = (): void => rrc(c, 0, 52, 66, 26, 13)
      cut(s, plate, { w: 3 })
      plate()
      fill(c, gold(c, 39, 65))
      text(s, s.str('text', '新郎'), 0, 53, { size: 15, font: F.song, weight: 900, fill: '#5A3A0A', sp: 4, maxW: 56 })
      c.restore()
    }
    twinkle(s, 62, -44, 6, '#FFFFFF', 1.2, 0.3)
    twinkle(s, -70, 20, 4, '#FFE7A0', 1.5, 0.7)
  }
})

add({
  id: 'pk-wedding-veil',
  name: '新娘头纱',
  box: [200, 230],
  at: [0.25, 0.3],
  kw: '新娘 头纱 婚纱 纱裙 白纱 皇冠 王冠 公主',
  note: '镶珍珠的小皇冠落到位，长长的薄纱从冠后垂下、下摆随风波浪飘动，纱面有细碎亮片闪烁、蕾丝花边，下方粉金小牌「新娘」',
  params: [pText('text', '名牌', '新娘'), pColor('accent', '宝石色', '#FF7DA8')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', '#FF7DA8')
    const e = s.still ? 1 : ease.out3(s.in(0.6))
    const tt = s.still ? 0.6 : t
    c.save()
    c.translate(0, (1 - e) * -70 - 6)
    c.globalAlpha *= c01(e * 2)
    // 纱：上沿固定，下摆波浪
    const edge: Pt[] = []
    for (let i = 0; i <= 20; i += 1) {
      const u = i / 20
      const x = lerp(-70, 70, u)
      const y = 92 + Math.sin(u * TAU * 1.5 + tt * 2.6) * 7 * (0.4 + u * 0.6) - Math.sin(u * PI) * 6
      edge.push([x + Math.sin(tt * 1.7 + u * 3) * 4, y])
    }
    const veil = (): void => {
      c.beginPath()
      c.moveTo(-34, -46)
      c.bezierCurveTo(-58, -20, -74, 40, edge[0][0], edge[0][1])
      edge.forEach(([x, y]) => c.lineTo(x, y))
      c.bezierCurveTo(74, 40, 58, -20, 34, -46)
      c.closePath()
    }
    c.save()
    K.drop(s, 0.18, 10, 4)
    veil()
    fill(c, lg(c, 0, -46, 0, 96, 'rgba(255,255,255,0.92)', 'rgba(240,248,255,0.55)', 'rgba(255,255,255,0.35)'))
    c.restore()
    c.save()
    veil()
    c.clip()
    for (let i = 0; i < 6; i += 1) {
      const x = -50 + i * 20
      c.beginPath()
      c.moveTo(x * 0.5, -40)
      c.bezierCurveTo(x * 0.8, 10, x + Math.sin(tt * 2 + i) * 4, 50, x * 1.2, 96)
      stroke(c, 'rgba(180,200,225,0.35)', 1.4)
    }
    for (let i = 0; i < 16; i += 1) {
      const x = (K.rnd(i, 7) - 0.5) * 120
      const y = -20 + K.rnd(i, 8) * 100
      const tw = s.still ? 0.6 : 0.5 + 0.5 * Math.sin(t * 4 + i * 2.1)
      K.spark(c, x, y, 1.5 + tw * 2.2, 0.25, 0)
      fill(c, rgba('#FFFFFF', 0.5 + tw * 0.5))
    }
    c.restore()
    veil()
    stroke(c, 'rgba(170,190,215,0.7)', 1.4)
    // 蕾丝下摆
    for (let i = 0; i < edge.length - 1; i += 1) {
      const [x0, y0] = edge[i]
      const [x1, y1] = edge[i + 1]
      c.beginPath()
      c.arc((x0 + x1) / 2, (y0 + y1) / 2, 3.6, 0, PI)
      stroke(c, 'rgba(255,255,255,0.95)', 1.6)
      circ(c, (x0 + x1) / 2, (y0 + y1) / 2 + 2, 1)
      fill(c, '#FFFFFF')
    }
    // 皇冠
    const crown = (): void => K.roundPoly(c, [[-38, -40], [-44, -66], [-22, -54], [0, -76], [22, -54], [44, -66], [38, -40]], 3)
    cut(s, crown, { w: 3.5 })
    crown()
    fill(c, K.chrome(c, -76, -40))
    stroke(c, 'rgba(110,120,140,0.8)', 1.4)
    for (const [x, y, r] of [[-44, -66, 3.6], [0, -76, 4.4], [44, -66, 3.6], [-22, -54, 2.6], [22, -54, 2.6]] as const) {
      circ(c, x, y, r)
      fill(c, rg(c, x - 1, y - 1, 0.3, r, '#FFFFFF', '#E9E2F2'))
    }
    K.poly(c, [0, -62, 7, -52, 0, -44, -7, -52])
    fill(c, lg(c, -7, -62, 7, -44, shade(col, 0.5), col, shade(col, -0.35)))
    for (let i = 0; i < 9; i += 1) {
      circ(c, -32 + i * 8, -42, 2.4)
      fill(c, '#FFFFFF')
    }
    twinkle(s, 6, -64, 5, '#FFFFFF', 1.1, 0)
    c.restore()
    const te = s.still ? 1 : ease.back(seg(t, 0.6, 0.9), 2)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 0, 104, Math.max(0.001, te))
      const plate = (): void => rrc(c, 0, 104, 66, 26, 13)
      cut(s, plate, { w: 3 })
      plate()
      fill(c, lg(c, 0, 91, 0, 117, '#FFD6E4', '#F2A3C0'))
      text(s, s.str('text', '新娘'), 0, 105, { size: 15, font: F.song, weight: 900, fill: DEEP_RED, sp: 4, maxW: 56 })
      c.restore()
    }
  }
})

add({
  id: 'pk-wedding-cake-tower',
  name: '蛋糕塔',
  box: [200, 240],
  at: [0.24, 0.36],
  kw: '婚礼蛋糕 蛋糕塔 甜品 多层蛋糕 结婚 切蛋糕 翻糖',
  note: '三层翻糖婚礼蛋糕一层层落下、软软地压扁回弹，奶油淌边、珍珠滚边、侧面玫瑰点缀，最后顶上插上金色爱心插牌并闪光',
  params: [pText('text', '插牌字', 'LOVE'), pColor('accent', '玫瑰色', ROSE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', ROSE)
    const tiers: Array<[number, number, number]> = [
      [62, 140, 42],
      [22, 108, 38],
      [-14, 76, 34]
    ]
    c.save()
    c.translate(0, 8)
    rrc(c, 0, 88, 168, 10, 5)
    fill(c, K.chrome(c, 83, 93))
    tiers.forEach(([y, w, h], i) => {
      const t0 = 0.08 + i * 0.22
      const u = s.still ? 1 : seg(t, t0, t0 + 0.3)
      if (u <= 0) return
      const fallY = (1 - ease.in2(u)) * -120
      const sq = s.still || u < 1 ? 1 : 1 - Math.sin(seg(t, t0 + 0.3, t0 + 0.55) * PI) * 0.12
      c.save()
      c.translate(0, fallY)
      K.scaleAt(c, 0, y + h / 2, 1 + (1 - sq) * 0.6, sq)
      const layer = (): void => rr(c, -w / 2, y - h / 2, w, h, 8)
      cut(s, layer, { w: 3.5, blur: 7, oy: 3 })
      layer()
      fill(c, lg(c, -w / 2, 0, w / 2, 0, '#F4E9E1', '#FFFFFF', '#FFF8F2', '#E7D8CE'))
      // 奶油淌边
      c.beginPath()
      c.moveTo(-w / 2, y - h / 2 + 4)
      const n = Math.round(w / 16)
      for (let k = 0; k <= n; k += 1) {
        const x = -w / 2 + (k / n) * w
        const dl = 6 + K.rnd(k, i + 3) * 9
        c.quadraticCurveTo(x - w / n / 2, y - h / 2 + dl * 1.4, x, y - h / 2 + 4)
      }
      c.lineTo(w / 2, y - h / 2)
      c.lineTo(-w / 2, y - h / 2)
      c.closePath()
      fill(c, '#FFFDF8')
      rrc(c, 0, y - h / 2 + 1, w + 4, 6, 3)
      fill(c, '#FFFFFF')
      for (let k = 0; k < Math.floor(w / 9); k += 1) {
        circ(c, -w / 2 + 6 + k * 9, y + h / 2 - 3, 3.4)
        fill(c, rg(c, -w / 2 + 5 + k * 9, y + h / 2 - 4, 0.3, 3.4, '#FFFFFF', '#E8DCCF'))
      }
      roseHead(s, -w / 2 + 16, y + 4, 8, 1, col)
      roseHead(s, w / 2 - 16, y + 2, 7, 1, '#FFD6E2')
      leaf(c, -w / 2 + 22, y + 10, 6, 0.5)
      c.restore()
    })
    const pe = s.still ? 1 : ease.back(seg(t, 0.85, 1.15), 2.2)
    if (pe > 0) {
      c.save()
      c.translate(0, (1 - pe) * -30)
      c.globalAlpha *= c01(pe * 2)
      c.beginPath()
      c.moveTo(0, -31)
      c.lineTo(0, -60)
      stroke(c, gold(c, -60, -31), 3)
      const hp = (): void => heart(c, 0, -74, 18)
      cut(s, hp, { w: 3, blur: 5, oy: 2 })
      hp()
      fill(c, gold(c, -92, -58))
      text(s, s.str('text', 'LOVE'), 0, -75, { size: 9, font: F.black, weight: 900, fill: DEEP_RED, maxW: 26 })
      c.restore()
      twinkle(s, 26, -88, 6, '#FFFFFF', 1.2, 0)
      twinkle(s, -30, -64, 4, '#FFE7A0', 1.5, 0.5)
    }
    c.restore()
  }
})

/** 礼花筒（条纹纸筒 + 金口），原点在筒底，朝 -y */
function popper(s: S, col: string, kick: number): void {
  const c = s.c
  c.save()
  c.translate(0, kick * 6)
  const cone = (): void => poly(c, [-9, 0, 9, 0, 19, -54, -19, -54])
  cut(s, cone, { w: 3.5 })
  cone()
  fill(c, lg(c, -19, 0, 19, 0, shade(col, -0.25), shade(col, 0.3), col, shade(col, -0.3)))
  K.stripes(s, cone, rgba('#FFFFFF', 0), rgba('#FFFFFF', 0.55), 12, -0.9)
  K.ell(c, 0, -54, 19, 5)
  fill(c, gold(c, -59, -49))
  K.ell(c, 0, -54, 14, 3)
  fill(c, '#5A1A24')
  c.restore()
}

add({
  id: 'pk-wedding-confetti',
  name: '彩纸礼花',
  box: [250, 210],
  at: [0.5, 0.24],
  kw: '彩纸 礼花 纸屑 庆祝 婚礼 气氛 礼炮 新婚快乐 撒花',
  note: '左右两支礼花筒交叉「砰」地喷射，彩带卷着甩出、亮片爆散后慢慢飘落，中间红缎带「新婚快乐」弹出',
  params: [pText('text', '文字', '新婚快乐'), pColor('accent', '缎带色', RED)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', RED)
    const hit = 0.35
    const fired = s.still || t >= hit
    const cols = ['#FFD23A', PINK, '#6ED6FF', '#FFFFFF', '#7EE081', GOLD_LINE]
    if (fired) confetti(s, { n: 30, x0: -110, x1: 110, y0: -96, y1: 90, colors: cols, size: 4.6, seed: 9, speed: 0.75, alpha: s.still ? 1 : c01((t - hit) * 2) })
    // 彩带卷
    const su = s.still ? 0.7 : seg(t, hit, hit + 0.9)
    if (su > 0 && su < 1) {
      for (const d of [-1, 1]) {
        for (let k = 0; k < 3; k += 1) {
          const pts: Pt[] = []
          const len = ease.out3(su)
          for (let j = 0; j <= 24; j += 1) {
            const v = (j / 24) * len
            const x = d * (-96 + v * 150) + Math.sin(v * 14 + k) * 8
            const y = 80 - v * (130 + k * 18) + v * v * 60
            pts.push([x, y])
          }
          c.save()
          c.globalAlpha *= 1 - seg(su, 0.7, 1)
          K.smoothOpen(c, pts)
          stroke(c, cols[(k + (d > 0 ? 1 : 3)) % cols.length], 3)
          c.restore()
        }
      }
    }
    sparks(s, { n: 14, x: -80, y: 30, t0: hit, dur: 0.7, r0: 6, r1: 90, size: 3, colors: cols, kind: 'star', seed: 14 })
    sparks(s, { n: 14, x: 80, y: 30, t0: hit, dur: 0.7, r0: 6, r1: 90, size: 3, colors: cols, kind: 'star', seed: 15 })
    const kick = s.still ? 0 : Math.sin(seg(t, hit, hit + 0.25) * PI)
    for (const d of [-1, 1]) {
      c.save()
      c.translate(d * 92, 92)
      c.rotate(d * 0.62)
      popper(s, d < 0 ? PINK : '#7BC8F6', kick)
      c.restore()
    }
    const be = s.still ? 1 : ease.back(seg(t, hit + 0.1, hit + 0.45), 2)
    if (be > 0) {
      c.save()
      K.scaleAt(c, 0, -4, Math.max(0.001, be))
      satinBanner(s, s.str('text', '新婚快乐'), -4, 140, col, 22, '#FFE7A0')
      c.restore()
    }
  }
})

/** 真实感玫瑰花瓣（勺形 + 中脉） */
function petal(c: C, r: number, col: string): void {
  c.beginPath()
  c.moveTo(0, r)
  c.bezierCurveTo(-r * 1.1, r * 0.4, -r * 0.9, -r * 0.9, 0, -r * 0.7)
  c.bezierCurveTo(r * 0.9, -r * 0.9, r * 1.1, r * 0.4, 0, r)
  c.closePath()
  fill(c, rg(c, 0, -r * 0.2, r * 0.1, r * 1.1, shade(col, 0.4), col, shade(col, -0.25)))
  c.beginPath()
  c.moveTo(0, r * 0.85)
  c.quadraticCurveTo(r * 0.1, 0, 0, -r * 0.5)
  stroke(c, rgba('#FFFFFF', 0.35), r * 0.12)
}

add({
  id: 'pk-wedding-petal-rain',
  name: '花瓣飘落',
  box: [230, 220],
  at: [0.5, 0.3],
  kw: '花瓣 飘落 玫瑰花瓣 浪漫 雨 花瓣雨 撒花',
  note: '一片片勺形玫瑰花瓣翻转着飘落、近大远小带景深虚化，中间金色椭圆花框里写「浪漫时刻」，框边一簇玫瑰',
  params: [pText('text', '文字', '浪漫时刻'), pColor('accent', '花瓣色', ROSE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', ROSE)
    const drawPetals = (front: boolean): void => {
      for (let i = 0; i < 20; i += 1) {
        const near = K.rnd(i, 11) > 0.62
        if (near !== front) continue
        const life = (near ? 2.4 : 3.6) + K.rnd(i, 2) * 1.2
        const u = s.still ? K.rnd(i, 3) : (t / life + K.rnd(i, 3)) % 1
        const x = lerp(-108, 108, K.rnd(i, 4)) + Math.sin(u * TAU * 1.3 + i) * 16
        const y = -100 + u * 210
        const flip = Math.cos(u * TAU * 2 + i)
        c.save()
        c.globalAlpha *= Math.sin(u * PI) * (near ? 1 : 0.55)
        c.translate(x, y)
        c.rotate(u * TAU * 0.8 + K.rnd(i, 5) * TAU)
        c.scale(1, Math.max(0.2, Math.abs(flip)))
        petal(c, near ? 9 + K.rnd(i, 6) * 3 : 5 + K.rnd(i, 6) * 2, i % 4 === 0 ? '#FFC7D6' : flip > 0 ? col : shade(col, -0.12))
        c.restore()
      }
    }
    drawPetals(false)
    const e = s.still ? 1 : ease.back(s.in(0.45), 1.8)
    c.save()
    c.translate(0, s.osc(2.8) * 2)
    K.scaleAt(c, 0, 0, Math.max(0.001, e))
    const frame = (): void => K.ell(c, 0, 0, 82, 42)
    cut(s, frame, { w: 4 })
    frame()
    fill(c, lg(c, 0, -42, 0, 42, '#FFFFFF', '#FFF0F4'))
    K.ell(c, 0, 0, 76, 36)
    stroke(c, gold(c, -36, 36), 2.4)
    K.ell(c, 0, 0, 71, 31)
    stroke(c, rgba(GOLD_LINE, 0.6), 0.9)
    text(s, s.str('text', '浪漫时刻'), 0, 1, { size: 24, font: F.song, weight: 900, fill: DEEP_RED, sp: 3, maxW: 120 })
    leaf(c, -74, 30, 10, 2.4)
    leaf(c, -60, 40, 9, 0.4)
    roseHead(s, -70, 32, 13, 1, col)
    roseHead(s, -52, 40, 9, 1, '#FFD6E2')
    c.restore()
    drawPetals(true)
  }
})

/** 包装纸花束（原点在握把处，朝 -y） */
function bouquetWrap(s: S, col: string): void {
  const c = s.c
  for (const [a, l] of [[-0.5, 30], [0.45, 32], [-0.1, 26]] as const) leaf(c, 0, -30, l * 0.55, -PI / 2 + a)
  roseHead(s, -15, -40, 13, 1, col)
  roseHead(s, 14, -42, 13, 1, '#FFFFFF')
  roseHead(s, 0, -56, 14, 1, '#FFD6E2')
  roseHead(s, -2, -30, 11, 1, shade(col, 0.2))
  for (let i = 0; i < 5; i += 1) {
    circ(c, -26 + i * 13, -60 + (i % 2) * 22, 2.6)
    fill(c, '#FFFFFF')
  }
  const wrap = (): void => poly(c, [-30, -34, 30, -34, 8, 22, -8, 22])
  cut(s, wrap, { w: 3 })
  wrap()
  fill(c, lg(c, -30, 0, 30, 0, '#F2E2D0', '#FFF8EE', '#E6D2BC'))
  c.beginPath()
  c.moveTo(-30, -34)
  for (let i = 1; i <= 6; i += 1) c.lineTo(-30 + i * 10, -34 + (i % 2 ? -5 : 0))
  stroke(c, '#E6D2BC', 2)
  bow(c, 0, 4, 0.36, PINK)
}

add({
  id: 'pk-wedding-bouquet-throw',
  name: '抛捧花',
  box: [240, 200],
  at: [0.5, 0.36],
  kw: '抛捧花 捧花 新娘 花束 飞出 接捧花 下一个就是你 幸福',
  note: '花束沿抛物线翻滚飞过，身后拖一串飘散的花瓣和金色闪点，落到右下被缎带「接住幸福」接住、弹一下，之后轻轻摇晃',
  params: [pText('text', '文字', '接住幸福'), pColor('accent', '花色', ROSE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', ROSE)
    const route = bez([-100, 60], [-60, -96], [40, -110], [56, 6], 48)
    const u = s.still ? 1 : ease.io2(seg(t, 0.1, 1.2))
    const land = s.still || u >= 1
    // 拖尾
    if (!s.still && u > 0 && u < 1) {
      for (let i = 1; i <= 7; i += 1) {
        const v = u - i * 0.035
        if (v <= 0) continue
        const p = along2(route, v)
        c.save()
        c.globalAlpha *= (1 - i / 8) * 0.9
        c.translate(p[0] + Math.sin(i * 2.3) * 6, p[1] + i * 2)
        c.rotate(i + t * 3)
        petal(c, 5, i % 2 ? col : '#FFD6E2')
        c.restore()
        K.spark(c, p[0] - 6, p[1] + 8, 3, 0.22, 0)
        fill(c, rgba('#FFE7A0', 1 - i / 8))
      }
    }
    if (land) {
      const be = s.still ? 1 : ease.back(seg(t, 1.1, 1.4), 2)
      c.save()
      K.scaleAt(c, 40, 60, Math.max(0.001, be))
      c.translate(40, 0)
      satinBanner(s, s.str('text', '接住幸福'), 60, 120, RED, 20, '#FFE7A0')
      c.restore()
    }
    const p = along2(route, Math.max(0, u))
    const spin = land ? (s.still ? 0.1 : Math.sin(t * 2.2) * 0.08 - Math.sin(seg(t, 1.2, 1.6) * PI) * 0.2) : -1.2 + u * TAU * 1.1
    const sq = land && !s.still ? 1 - Math.sin(seg(t, 1.2, 1.4) * PI) * 0.1 : 1
    c.save()
    c.translate(p[0], p[1] + 14)
    c.rotate(spin)
    c.scale(0.95 / sq, 0.95 * sq)
    bouquetWrap(s, col)
    c.restore()
    if (land) {
      K.ring(s, 56, 30, 1.2, 20, 80, '#FFFFFF', 5, 0.45)
      sparks(s, { n: 10, x: 56, y: 10, t0: 1.2, dur: 0.6, r0: 20, r1: 70, size: 3, colors: ['#FFE7A0', '#FFFFFF', col], kind: 'star', seed: 31 })
      twinkle(s, 100, -40, 6, '#FFFFFF', 1.3, 0.2)
      twinkle(s, 10, -60, 5, '#FFE7A0', 1.6, 0.6)
    }
  }
})

/** 折线上按弧长比例取点 */
function along2(pts: Pt[], u: number): Pt {
  const f = c01(u) * (pts.length - 1)
  const i = Math.min(pts.length - 2, Math.floor(f))
  const k = f - i
  return [lerp(pts[i][0], pts[i + 1][0], k), lerp(pts[i][1], pts[i + 1][1], k)]
}

// ── 静态贴纸 ──────────────────────────────────────────────────────────

add({
  id: 'pk-wedding-mr-mrs',
  name: 'MrMrs牌',
  still: true,
  box: [230, 120],
  at: [0.5, 0.2],
  kw: 'Mr Mrs 夫妻 标签 西式 婚礼 牌子',
  note: '奶油色复古横牌，花体 Mr & Mrs，可改副标题',
  params: [pText('text', '主文案', 'Mr & Mrs'), pText('text2', '副文案', 'FOREVER')],
  draw: (s) => {
    const c = s.c
    const plate = (): void => rrc(c, 0, 0, 198, 74, 18)
    cut(s, plate, { w: 5 })
    plate()
    fill(c, lg(c, 0, -37, 0, 37, '#FFFFFF', IVORY, '#F2D9B7'))
    rim(s, plate, 'rgba(120,70,20,0.25)', 2.2, 4)
    text(s, s.str('text', 'Mr & Mrs'), 0, -5, { size: 36, font: F.script, weight: 700, fill: gold(c, -28, 22), st: [[rgba(INK, 0.22), 3]], maxW: 164 })
    text(s, s.str('text2', 'FOREVER'), 0, 24, { size: 10, font: F.serif, weight: 700, fill: '#9A6A2A', sp: 3, maxW: 130 })
    roseHead(s, -76, -30, 10, 1, PINK)
    roseHead(s, 76, 30, 10, 1, '#FFFFFF')
  }
})

add({
  id: 'pk-wedding-date-wreath',
  name: '日期花环',
  still: true,
  box: [190, 190],
  at: [0.78, 0.22],
  kw: '日期 花环 纪念日 婚期 date 婚礼',
  note: '绿色枝叶花环围住日期，底部粉色丝带写 LOVE',
  params: [pText('text', '日期', '2026.10.01'), pText('text2', '下方字', 'LOVE'), pColor('accent', '花色', PINK)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', PINK)
    for (let i = 0; i < 26; i += 1) {
      const a = (i / 26) * TAU - PI / 2
      const x = Math.cos(a) * 62
      const y = Math.sin(a) * 62
      leaf(c, x, y, 10, a + PI / 2, i % 2 ? '#2E9B65' : '#69B77A')
    }
    circ(c, 0, 0, 58)
    stroke(c, rgba('#FFFFFF', 0.8), 3)
    text(s, s.str('text', '2026.10.01'), 0, -2, { size: 22, font: F.serif, weight: 700, fill: '#FFFFFF', st: [[INK, 6]], maxW: 120 })
    ribbon(c, 0, 58, 104, 26, col)
    text(s, s.str('text2', 'LOVE'), 0, 58.5, { size: 13, font: F.serif, weight: 700, fill: '#FFFFFF', sp: 2 })
    roseHead(s, -38, -52, 10, 1, col)
    roseHead(s, 44, 44, 9, 1, '#FFFFFF')
  }
})

add({
  id: 'pk-wedding-save-date',
  name: '请柬卡',
  still: true,
  box: [190, 210],
  at: [0.24, 0.35],
  kw: 'Save the Date 请柬 卡片 邀请函 婚礼 日期',
  note: '竖版 Save the Date 请柬卡，顶部火漆爱心，日期和姓名都可改',
  params: [pText('text', '英文', 'SAVE THE DATE'), pText('text2', '日期', '10 · 01 · 2026'), pText('text3', '姓名', 'A & B')],
  draw: (s) => {
    const c = s.c
    c.rotate(rad(-4))
    const card = (): void => rr(c, -62, -88, 124, 176, 10)
    cut(s, card, { w: 5 })
    card()
    fill(c, lg(c, 0, -88, 0, 88, '#FFFDF8', IVORY))
    c.save()
    card()
    c.clip()
    c.strokeStyle = 'rgba(200,150,100,0.18)'
    for (let y = -70; y < 78; y += 18) {
      c.beginPath()
      c.moveTo(-52, y)
      c.lineTo(52, y)
      c.stroke()
    }
    c.restore()
    heart(c, 0, -58, 17)
    fill(c, rg(c, -4, -64, 2, 20, shade(RED, 0.3), RED, shade(RED, -0.35)))
    text(s, s.str('text', 'SAVE THE DATE'), 0, -18, { size: 15, font: F.serif, weight: 700, fill: '#8A5A2B', sp: 2, maxW: 104 })
    text(s, s.str('text2', '10 · 01 · 2026'), 0, 12, { size: 18, font: F.cond, weight: 700, fill: INK, maxW: 106 })
    text(s, s.str('text3', 'A & B'), 0, 48, { size: 26, font: F.script, weight: 700, fill: gold(c, 30, 62), maxW: 96 })
  }
})

add({
  id: 'pk-wedding-i-do',
  name: '我愿意',
  still: true,
  box: [220, 110],
  at: [0.5, 0.76],
  kw: '我愿意 I do 手写 誓言 婚礼 字幕',
  note: '手写「我愿意」+ 英文 I DO，粉金描边，适合作为誓言字幕',
  params: [pText('text', '中文', '我愿意'), pText('text2', '英文', 'I DO')],
  draw: (s) => {
    text(s, s.str('text', '我愿意'), 0, -10, { size: 42, font: F.brush, weight: 700, fill: '#FFFFFF', st: [[DEEP_RED, 8], [PINK, 4]], sh: ['rgba(0,0,0,0.35)', 8, 3], maxW: 170 })
    text(s, s.str('text2', 'I DO'), 0, 28, { size: 16, font: F.serif, weight: 700, fill: gold(s.c, 18, 40), sp: 5 })
    heart(s.c, -82, -16, 10)
    fill(s.c, PINK)
    heart(s.c, 84, 10, 8)
    fill(s.c, '#FFD36A')
  }
})

add({
  id: 'pk-wedding-photo-frame',
  name: '新人相框',
  still: true,
  box: [210, 190],
  at: [0.5, 0.35],
  kw: '新人 相框 合照 照片框 婚礼 照片',
  note: '金色相框内有简洁新人剪影，底部飘带可写纪念文字',
  params: [pText('text', '飘带字', 'OUR WEDDING')],
  draw: (s) => {
    const c = s.c
    const frame = (): void => rrc(c, 0, -10, 150, 118, 18)
    cut(s, frame, { w: 5 })
    frame()
    stroke(c, gold(c, -70, 50), 12)
    rrc(c, 0, -10, 118, 86, 12)
    fill(c, lg(c, 0, -54, 0, 34, '#DCEEFF', '#FFF0F4'))
    circ(c, -22, -24, 13)
    fill(c, '#2B2D38')
    circ(c, 22, -24, 13)
    fill(c, '#2B2D38')
    c.beginPath()
    c.ellipse(-22, 16, 24, 33, 0, 0, TAU)
    fill(c, '#30333E')
    c.beginPath()
    c.ellipse(22, 17, 25, 34, 0, 0, TAU)
    fill(c, '#FFFFFF')
    heart(c, 0, 0, 12)
    fill(c, PINK)
    ribbon(c, 0, 70, 148, 28, PINK)
    text(s, s.str('text', 'OUR WEDDING'), 0, 70.5, { size: 12, font: F.serif, weight: 700, fill: '#FFFFFF', sp: 1.5, maxW: 120 })
  }
})

add({
  id: 'pk-wedding-church-bell',
  name: '教堂钟',
  still: true,
  box: [170, 190],
  at: [0.8, 0.28],
  kw: '教堂 钟 铃铛 西式 婚礼 钟声',
  note: '金色教堂钟与拱形窗，旁边两道声波线，适合西式婚礼片头',
  params: [pText('text', '文字', 'WEDDING BELLS')],
  draw: (s) => {
    const c = s.c
    const bell = (): void => {
      c.beginPath()
      c.moveTo(-38, 34)
      c.quadraticCurveTo(-32, -22, -10, -34)
      c.lineTo(10, -34)
      c.quadraticCurveTo(32, -22, 38, 34)
      c.closePath()
    }
    cut(s, bell, { w: 5 })
    bell()
    fill(c, gold(c, -38, 38))
    gloss(s, bell, -34, 0, 0.35)
    rr(c, -48, 34, 96, 16, 8)
    fill(c, gold(c, 30, 50))
    circ(c, 0, 50, 8)
    fill(c, shade('#F6D56B', -0.25))
    for (const side of [-1, 1]) {
      c.beginPath()
      c.arc(side * 4, 0, 52, side > 0 ? -0.36 : PI - 0.36, side > 0 ? 0.36 : PI + 0.36)
      stroke(c, '#FFFFFF', 3)
    }
    text(s, s.str('text', 'WEDDING BELLS'), 0, 78, { size: 10, font: F.serif, weight: 700, fill: '#FFFFFF', st: [[INK, 4]], sp: 1, maxW: 130 })
  }
})

add({
  id: 'pk-wedding-march-notes',
  name: '婚礼音符',
  still: true,
  box: [220, 130],
  at: [0.5, 0.2],
  kw: '婚礼进行曲 音符 音乐 乐谱 进行曲',
  note: '五线谱与金色音符组成的横幅，写有 Wedding March',
  params: [pText('text', '文字', 'Wedding March')],
  draw: (s) => {
    const c = s.c
    for (let i = 0; i < 5; i += 1) {
      c.beginPath()
      c.moveTo(-100, -28 + i * 12)
      c.lineTo(100, -28 + i * 12)
      stroke(c, 'rgba(255,255,255,0.82)', 1.5)
    }
    for (const [x, y, r] of [[-58, 8, -0.2], [-8, -6, 0.15], [44, 14, -0.1]] as Array<[number, number, number]>) {
      c.save()
      c.translate(x, y)
      c.rotate(r)
      c.beginPath()
      c.ellipse(0, 0, 10, 7, -0.5, 0, TAU)
      fill(c, gold(c, -8, 8))
      c.beginPath()
      c.moveTo(8, -2)
      c.lineTo(8, -42)
      stroke(c, gold(c, -42, 8), 4)
      c.restore()
    }
    text(s, s.str('text', 'Wedding March'), 0, 48, { size: 20, font: F.script, weight: 700, fill: '#FFFFFF', st: [[PINK, 5]], maxW: 170 })
  }
})

add({
  id: 'pk-wedding-table-card',
  name: '喜宴桌牌',
  still: true,
  box: [200, 140],
  at: [0.26, 0.28],
  kw: '喜宴 桌牌 座位牌 婚宴 宾客 标牌',
  note: '中式红金桌牌，正中写「喜宴」与桌号，可作为婚宴小标签',
  params: [pText('text', '主文案', '喜宴'), pText('text2', '桌号', 'A01')],
  draw: (s) => {
    const c = s.c
    const card = (): void => rrc(c, 0, 0, 170, 92, 12)
    cut(s, card, { w: 5 })
    card()
    fill(c, lg(c, 0, -46, 0, 46, shade(RED, 0.18), RED, shade(RED, -0.32)))
    card()
    stroke(c, gold(c, -46, 46), 4)
    text(s, s.str('text', '喜宴'), 0, -10, { size: 38, font: F.song, weight: 900, fill: gold(c, -32, 8), st: [[DEEP_RED, 4]], maxW: 120 })
    rrc(c, 0, 28, 70, 24, 12)
    fill(c, IVORY)
    text(s, s.str('text2', 'A01'), 0, 28.5, { size: 14, font: F.cond, weight: 700, fill: RED, maxW: 60 })
  }
})

add({
  id: 'pk-wedding-seal',
  name: '婚礼印章',
  still: true,
  box: [170, 170],
  at: [0.78, 0.2],
  kw: '婚礼 印章 纪念章 认证 已婚 圆章',
  note: '复古红色圆形婚礼纪念章，上下弧形文字，中间双心图案',
  params: [pText('text', '上弧字', 'WEDDING DAY'), pText('text2', '下弧字', 'HAPPILY EVER AFTER'), pColor('accent', '印章色', RED)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', RED)
    c.rotate(rad(-8))
    const seal = (): void => scallop(c, 0, 0, 68, 24, 0.07)
    cut(s, seal, { w: 5 })
    seal()
    fill(c, rgba(col, 0.92))
    circ(c, 0, 0, 54)
    stroke(c, '#FFFFFF', 2)
    circ(c, 0, 0, 36)
    stroke(c, '#FFFFFF', 1.4)
    arcText(s, s.str('text', 'WEDDING DAY'), 0, 0, 45, -PI / 2, { size: 11, font: F.serif, weight: 700, fill: '#FFFFFF' }, 1.14)
    arcText(s, s.str('text2', 'HAPPILY EVER AFTER'), 0, 0, 46, PI / 2, { size: 7.5, font: F.cond, weight: 700, fill: '#FFFFFF' }, 1.2, -1)
    heart(c, -10, 0, 15)
    fill(c, '#FFFFFF')
    heart(c, 12, 0, 15)
    fill(c, rgba('#FFFFFF', 0.86))
  }
})

add({
  id: 'pk-wedding-lace-heart',
  name: '蕾丝心框',
  still: true,
  box: [200, 200],
  at: [0.5, 0.24],
  kw: '蕾丝 心框 爱心 边框 婚礼 相框 浪漫 镂空',
  note: '白色镂空蕾丝爱心框：外缘一圈花边扇贝、内圈小孔与珍珠，中间透明可框人像，底部一个粉色缎面蝴蝶结与两朵小玫瑰',
  params: [pColor('accent', '缎带色', PINK)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', PINK)
    const R = 76
    const outer = heartPts(R, 96)
    const inner = heartPts(R * 0.74, 96)
    const ringPath = (): void => {
      K.smoothClosed(c, outer)
      const n = inner.length
      c.moveTo(inner[0][0], inner[0][1])
      for (let i = n - 1; i >= 0; i -= 1) c.lineTo(inner[i][0], inner[i][1])
      c.closePath()
    }
    c.save()
    c.translate(0, -6)
    K.drop(s, 0.3, 8, 3)
    ringPath()
    fill(c, '#FFFFFF')
    noShadow(c)
    // 扇贝花边
    for (let i = 0; i < outer.length; i += 4) {
      const [x, y] = outer[i]
      const [nx, ny] = outer[(i + 2) % outer.length]
      circ(c, (x + nx) / 2, (y + ny) / 2, 6.5)
      fill(c, '#FFFFFF')
      circ(c, (x + nx) / 2, (y + ny) / 2, 2)
      fill(c, rgba(col, 0.35))
    }
    // 镂空孔与花纹
    const mid = heartPts(R * 0.87, 48)
    mid.forEach(([x, y], i) => {
      if (i % 2) {
        circ(c, x, y, 2.6)
        fill(c, rgba(shade(col, -0.2), 0.45))
      } else {
        c.save()
        c.translate(x, y)
        for (let k = 0; k < 4; k += 1) {
          c.rotate(PI / 2)
          K.ell(c, 0, -3.2, 1.6, 3)
          fill(c, rgba(shade(col, -0.2), 0.3))
        }
        c.restore()
      }
    })
    K.smoothClosed(c, inner)
    stroke(c, gold(c, -R, R), 2.2)
    heartPts(R * 0.7, 60).forEach(([x, y], i) => {
      if (i % 3) return
      circ(c, x, y, 2.3)
      fill(c, rg(c, x - 0.6, y - 0.6, 0.2, 2.3, '#FFFFFF', '#E9DFEF'))
    })
    c.restore()
    roseHead(s, -26, 62, 11, 1, ROSE)
    roseHead(s, 26, 62, 11, 1, '#FFD6E2')
    c.save()
    K.drop(s, 0.3, 5, 2)
    bow(c, 0, 66, 0.55, col)
    c.restore()
    for (const d of [-1, 1]) {
      poly(c, [d * 4, 70, d * 16, 96, d * 10, 92, d * 4, 98])
      fill(c, shade(col, -0.15))
    }
    twinkle(s, 60, -60, 7, '#FFFFFF', 1.4, 0.2)
    twinkle(s, -66, -50, 5, '#FFE7A0', 1.4, 0.6)
  }
})
