/**
 * 旅游：出行 / 打卡 / 度假类贴纸（登机牌、航线、行李箱、护照章、定位针、热气球、明信片…）。
 *
 * 统一调性：复古旅行海报——青绿 + 橘橙 + 沙色 + 奶油白，衬线英文 + 粗黑体中文，
 * 画面里常带「远方」的意象（山、海、云、太阳）。坐标与时间约定见 kit.ts。
 */

import type { StickerAssetDef } from '../stickers'
import * as K from './kit'
import { F, PI, TAU, c01, cut, drop, ease, fill, lg, noShadow, pColor, pText, pack, rgba, rr, rrc, seg, shade, stroke, text, type PackSpec, type Pt, type S } from './kit'

export const TRAVEL_STICKERS: StickerAssetDef[] = []
const add = (spec: Omit<PackSpec, 'cat'>): void => {
  TRAVEL_STICKERS.push(pack({ ...spec, cat: 'travel' }))
}

const TEAL = '#12989B'
const ORANGE = '#FF7A3D'
const SAND = '#F4E2BE'
const NAVY = '#1F3A5F'
const CREAM = '#FFF6E6'
const SKY = '#7CCBF2'
const INK = '#23303F'

/** 复古标签字：衬线英文 / 粗黑中文 + 奶油色内描边 + 深色外描边 */
function tag(s: S, str: string, x: number, y: number, size: number, col: string, maxW = 200, family = F.hei): void {
  text(s, str, x, y, { size, font: family, weight: 900, fill: col, st: [[INK, size * 0.26], [CREAM, size * 0.13]], sh: ['rgba(0,0,0,0.3)', 6, 3], maxW })
}

/** 飞机剪影（机头朝 +x，长约 40） */
function plane(c: CanvasRenderingContext2D, col: string): void {
  c.beginPath()
  c.moveTo(20, 0)
  c.quadraticCurveTo(18, -3.4, 12, -3.4)
  c.lineTo(3, -3.4)
  c.lineTo(-8, -18)
  c.lineTo(-13, -18)
  c.lineTo(-6, -3.4)
  c.lineTo(-14, -3.4)
  c.lineTo(-19, -10)
  c.lineTo(-22, -10)
  c.lineTo(-19, 0)
  c.lineTo(-22, 10)
  c.lineTo(-19, 10)
  c.lineTo(-14, 3.4)
  c.lineTo(-6, 3.4)
  c.lineTo(-13, 18)
  c.lineTo(-8, 18)
  c.lineTo(3, 3.4)
  c.lineTo(12, 3.4)
  c.quadraticCurveTo(18, 3.4, 20, 0)
  c.closePath()
  fill(c, col)
}

/** 远山（底边 y，宽 w，中心 x）：两层，后面一层淡 */
function hills(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, near: string, far: string): void {
  c.beginPath()
  c.moveTo(x - w / 2, y)
  c.lineTo(x - w * 0.3, y - h * 0.7)
  c.lineTo(x - w * 0.12, y - h * 0.35)
  c.lineTo(x + w * 0.1, y - h)
  c.lineTo(x + w / 2, y)
  c.closePath()
  fill(c, far)
  c.beginPath()
  c.moveTo(x - w / 2, y)
  c.quadraticCurveTo(x - w * 0.25, y - h * 0.55, x, y - h * 0.3)
  c.quadraticCurveTo(x + w * 0.25, y - h * 0.6, x + w / 2, y - h * 0.15)
  c.lineTo(x + w / 2, y)
  c.closePath()
  fill(c, near)
}

add({
  id: 'pk-travel-boarding',
  name: '登机牌',
  box: [256, 130],
  at: [0.5, 0.28],
  kw: '登机牌 机票 航班 出发 飞机 坐飞机 旅行 boarding',
  note: '登机牌转着滑进来，小飞机沿虚线从出发地飞到目的地，最后右边的票根沿齿孔被撕下来歪到一边',
  params: [pText('from', '出发代码', 'PEK'), pText('text', '出发城市', '北京'), pText('to', '到达代码', 'SYD'), pText('text2', '到达城市', '悉尼'), pText('num', '航班号', 'CA173'), pColor('accent', '主色', TEAL)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', TEAL)
    const e = ease.out3(s.in(0.4))
    const tear = s.still ? 1 : ease.out3(seg(t, 1.45, 1.85))
    const W = 224
    const H = 100
    const sx = 58
    c.save()
    c.globalAlpha *= e
    c.translate((1 - e) * -60, (1 - e) * 20)
    c.rotate(K.rad(-3 - (1 - e) * 10))
    /** 左半张（左边圆角、右边是齿孔直边） */
    const main = (): void => {
      c.beginPath()
      c.moveTo(sx, -H / 2)
      c.lineTo(sx, H / 2)
      c.lineTo(-W / 2 + 10, H / 2)
      c.arcTo(-W / 2, H / 2, -W / 2, H / 2 - 10, 10)
      c.lineTo(-W / 2, -H / 2 + 10)
      c.arcTo(-W / 2, -H / 2, -W / 2 + 10, -H / 2, 10)
      c.closePath()
    }
    /** 票根（右边圆角、左边直边） */
    const stub = (): void => {
      c.beginPath()
      c.moveTo(sx, -H / 2)
      c.lineTo(W / 2 - 10, -H / 2)
      c.arcTo(W / 2, -H / 2, W / 2, -H / 2 + 10, 10)
      c.lineTo(W / 2, H / 2 - 10)
      c.arcTo(W / 2, H / 2, W / 2 - 10, H / 2, 10)
      c.lineTo(sx, H / 2)
      c.closePath()
    }
    cut(s, main, { w: 4 })
    main()
    fill(c, lg(c, 0, -H / 2, 0, H / 2, '#FFFFFF', CREAM))
    c.save()
    main()
    c.clip()
    c.fillStyle = lg(c, -W / 2, 0, sx, 0, col, shade(col, -0.2))
    c.fillRect(-W / 2, -H / 2, W, 22)
    c.restore()
    text(s, 'BOARDING PASS', -W / 2 + 12, -H / 2 + 11.5, { size: 10.5, font: F.cond, weight: 700, fill: '#FFFFFF', align: 'left', sp: 2 })
    c.save()
    c.translate(sx - 16, -H / 2 + 11)
    c.scale(0.38, 0.38)
    plane(c, '#FFFFFF')
    c.restore()
    const ax = -W / 2 + 30
    const bx = sx - 26
    text(s, s.str('from', 'PEK'), ax, -8, { size: 24, font: F.cond, weight: 700, fill: INK, maxW: 46 })
    text(s, s.str('text', '北京'), ax, 13, { size: 11, font: F.hei, weight: 800, fill: 'rgba(35,48,63,0.6)', maxW: 50 })
    text(s, s.str('to', 'SYD'), bx, -8, { size: 24, font: F.cond, weight: 700, fill: INK, maxW: 46 })
    text(s, s.str('text2', '悉尼'), bx, 13, { size: 11, font: F.hei, weight: 800, fill: 'rgba(35,48,63,0.6)', maxW: 50 })
    // 线画到底，小飞机停在线的正中间（票面上的标准位置）
    const u = s.still ? 1 : ease.io2(seg(t, 0.45, 1.3))
    const l0 = ax + 25
    const l1 = bx - 25
    c.save()
    c.setLineDash([3, 4])
    c.beginPath()
    c.moveTo(l0, -8)
    c.lineTo(l1, -8)
    stroke(c, 'rgba(35,48,63,0.35)', 1.6)
    c.restore()
    c.beginPath()
    c.moveTo(l0, -8)
    c.lineTo(K.lerp(l0, l1, u), -8)
    stroke(c, col, 2.2)
    c.save()
    c.translate(K.lerp(l0, (l0 + l1) / 2, u), -8 - Math.sin(u * PI) * 6)
    c.scale(0.5, 0.5)
    K.circ(c, 0, 0, 26)
    fill(c, '#FFFFFF')
    plane(c, col)
    c.restore()
    const info: Array<[string, string]> = [
      ['FLIGHT', s.str('num', 'CA173')],
      ['GATE', '12'],
      ['SEAT', '32A']
    ]
    info.forEach(([k, v], i) => {
      const x = -W / 2 + 14 + i * 52
      text(s, k, x, 30, { size: 7.5, font: F.cond, weight: 700, fill: 'rgba(35,48,63,0.5)', align: 'left', sp: 1 })
      text(s, v, x, 41, { size: 13, font: F.cond, weight: 700, fill: INK, align: 'left', maxW: 48 })
    })
    c.save()
    c.translate(tear * 8, tear * 5)
    K.rotAt(c, sx, H / 2, tear * K.rad(7))
    cut(s, stub, { w: 4 })
    stub()
    fill(c, lg(c, 0, -H / 2, 0, H / 2, '#FFFFFF', CREAM))
    c.save()
    stub()
    c.clip()
    c.fillStyle = col
    c.fillRect(sx, -H / 2, W, 22)
    c.restore()
    for (let i = 0; i < 18; i += 1) {
      const w = K.rnd(i, 9) > 0.55 ? 2.4 : 1.1
      c.fillStyle = INK
      c.fillRect(sx + 10 + i * 2.6, -14, w, 46)
    }
    c.save()
    c.setLineDash([2.5, 3])
    c.beginPath()
    c.moveTo(sx, -H / 2 + 6)
    c.lineTo(sx, H / 2 - 6)
    stroke(c, 'rgba(35,48,63,0.4)', 1.4)
    c.restore()
    c.restore()
    c.restore()
  }
})

/** 地图上的陆地块：[x, y, 半径, 种子] */
const ISLANDS: Array<[number, number, number, number]> = [
  [-70, -26, 26, 2],
  [-34, 30, 18, 5],
  [10, -34, 16, 7],
  [56, 12, 30, 9],
  [92, -38, 12, 4],
  [-96, 34, 12, 6]
]

add({
  id: 'pk-travel-route',
  name: '航线地图',
  box: [240, 160],
  at: [0.5, 0.28],
  kw: '航线 地图 飞行 路线 出发 到达 从哪到哪 旅程',
  note: '复古地图卡片：出发地的定位针先落下，小飞机沿着弧线航线飞过去，身后虚线变成实线，到了目的地第二根针落下、城市名弹出',
  params: [pText('text', '出发地', '上海'), pText('text2', '目的地', '巴黎'), pColor('accent', '航线色', ORANGE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', ORANGE)
    const e = ease.back(s.in(0.4), 1.4)
    const W = 228
    const H = 146
    c.save()
    K.scaleAt(c, 0, 0, Math.max(0.001, e))
    const card = (): void => rrc(c, 0, 0, W, H, 14)
    cut(s, card, { w: 4.5 })
    card()
    fill(c, lg(c, 0, -H / 2, 0, H / 2, '#9ED9E6', '#6CC0D3'))
    c.save()
    card()
    c.clip()
    c.strokeStyle = 'rgba(255,255,255,0.25)'
    c.lineWidth = 1
    c.beginPath()
    for (let x = -100; x <= 100; x += 25) {
      c.moveTo(x, -H / 2)
      c.lineTo(x, H / 2)
    }
    for (let y = -60; y <= 60; y += 25) {
      c.moveTo(-W / 2, y)
      c.lineTo(W / 2, y)
    }
    c.stroke()
    for (const [x, y, r, seed] of ISLANDS) {
      K.blob(c, x, y, r, seed, 9, 0.3)
      fill(c, lg(c, 0, y - r, 0, y + r, '#FBF0D4', SAND))
      K.blob(c, x, y, r, seed, 9, 0.3)
      stroke(c, 'rgba(160,120,60,0.35)', 1.2)
    }
    c.restore()
    c.restore()
    const A: Pt = [-72, 24]
    const B: Pt = [64, 2]
    const path = K.bez(A, [-50, -64], [40, -70], B, 40)
    const u = s.still ? 1 : ease.io2(seg(t, 0.55, 1.5))
    c.save()
    c.setLineDash([4, 5])
    K.trim(c, path, 1)
    stroke(c, rgba(INK, 0.4), 2)
    c.restore()
    if (u > 0) {
      K.trim(c, path, u)
      stroke(c, '#FFFFFF', 6)
      K.trim(c, path, u)
      stroke(c, col, 3)
    }
    const pinAt = (p: Pt, t0: number, name: string, color: string): void => {
      const pu = s.still ? 1 : seg(t, t0, t0 + 0.4)
      if (pu <= 0) return
      const y = p[1] - (1 - ease.bounce(pu)) * 60
      c.save()
      c.globalAlpha *= c01(pu * 3)
      K.ell(c, p[0], p[1] + 2, 7, 2.6)
      fill(c, 'rgba(0,0,0,0.3)')
      c.translate(p[0], y - 22)
      drop(s, 0.35, 6, 3)
      K.pin(c, 0, 0, 12)
      fill(c, lg(c, 0, -12, 0, 18, shade(color, 0.25), color))
      noShadow(c)
      K.circ(c, 0, 0, 4.6)
      fill(c, '#FFFFFF')
      c.restore()
      const ne = s.still ? 1 : ease.back(seg(t, t0 + 0.25, t0 + 0.5), 2)
      if (ne > 0) {
        c.save()
        K.scaleAt(c, p[0], p[1] + 18, Math.max(0.001, ne))
        const plate = (): void => rrc(c, p[0], p[1] + 18, 54, 22, 11)
        drop(s, 0.3, 5, 2)
        plate()
        fill(c, NAVY)
        noShadow(c)
        text(s, name, p[0], p[1] + 18.5, { size: 12, font: F.hei, weight: 900, fill: '#FFFFFF', maxW: 46 })
        c.restore()
      }
    }
    pinAt(A, 0.25, s.str('text', '上海'), TEAL)
    pinAt(B, 1.45, s.str('text2', '巴黎'), col)
    if (u > 0 && u < 1) {
      const p = K.along(path, u)
      c.save()
      c.translate(p.x, p.y)
      c.rotate(p.a)
      c.scale(0.7, 0.7)
      drop(s, 0.35, 6, 4)
      plane(c, '#FFFFFF')
      c.restore()
    }
  }
})

add({
  id: 'pk-travel-suitcase',
  name: '出发',
  box: [210, 220],
  at: [0.5, 0.3],
  kw: '出发 行李箱 拉杆箱 旅行 出门 度假 走起 收拾行李',
  note: '贴满旅行贴纸的拉杆箱斜着滚进来、轮子转着，停下时立正晃一晃，拉杆「咔」地伸长；上方「出发！」',
  params: [pText('text', '文字', '出发！'), pText('text2', '行李贴', 'TOKYO'), pColor('accent', '箱子色', ORANGE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', ORANGE)
    const u = s.still ? 1 : seg(t, 0, 0.75)
    const x = K.lerp(-260, 0, ease.out3(u))
    const tt = Math.max(0, t - 0.75)
    const lean = s.still ? 0 : u < 1 ? -0.22 * (1 - ease.in2(u) * 0.3) : -0.22 * 0.7 * Math.exp(-5 * tt) * Math.cos(tt * TAU * 1.4)
    const handle = s.still ? 1 : ease.back(seg(t, 0.85, 1.1), 2.2)
    const by = 74
    c.save()
    c.translate(x, 0)
    c.save()
    c.globalAlpha *= 0.3
    K.ell(c, 0, by + 6, 58, 7)
    fill(c, K.rg(c, 0, by + 6, 0, 58, 'rgba(0,0,0,0.9)', 'rgba(0,0,0,0)'))
    c.restore()
    K.rotAt(c, 30, by, lean)
    // 拉杆
    const hy = -54 - handle * 34
    for (const d of [-1, 1]) {
      rr(c, d * 16 - 2.5, hy, 5, -40 - hy + 2, 2)
      fill(c, K.chrome(c, 0, 0, d * 16 - 2.5, d * 16 + 2.5))
    }
    rr(c, -22, hy - 8, 44, 12, 6)
    fill(c, lg(c, 0, hy - 8, 0, hy + 4, '#4A4F58', '#1B1D22'))
    const body = (): void => rr(c, -48, -46, 96, 116, 16)
    cut(s, body, { w: 4.5 })
    body()
    fill(c, lg(c, -48, 0, 48, 0, shade(col, 0.25), col, shade(col, -0.25)))
    c.save()
    body()
    c.clip()
    for (const xx of [-28, 0, 28]) {
      rr(c, xx - 5, -46, 10, 116, 5)
      fill(c, lg(c, xx - 5, 0, xx + 5, 0, rgba(shade(col, -0.3), 0.5), rgba(shade(col, 0.4), 0.5), rgba(shade(col, -0.3), 0.5)))
    }
    c.restore()
    K.gloss(s, body, -46, 0, 0.25)
    for (const yy of [-48, 64]) {
      rr(c, -40, yy, 80, 7, 3)
      fill(c, lg(c, 0, yy, 0, yy + 7, '#5A606A', '#24272D'))
    }
    // 行李贴
    c.save()
    c.translate(-16, 4)
    c.rotate(-0.25)
    const lbl = (): void => rrc(c, 0, 0, 52, 24, 4)
    cut(s, lbl, { w: 2.4, blur: 4, oy: 1 })
    lbl()
    fill(c, CREAM)
    text(s, s.str('text2', 'TOKYO'), 0, 0.5, { size: 11, font: F.black, weight: 900, fill: '#D7263D', maxW: 46 })
    c.restore()
    c.save()
    c.translate(20, 38)
    c.rotate(0.3)
    const dot = (): void => K.circ(c, 0, 0, 14)
    cut(s, dot, { w: 2.4, blur: 4, oy: 1 })
    dot()
    fill(c, TEAL)
    c.scale(0.42, 0.42)
    plane(c, '#FFFFFF')
    c.restore()
    const wa = s.still ? 0 : (x + 260) / 12
    for (const d of [-1, 1]) {
      K.circ(c, d * 32, by, 8)
      fill(c, '#1B1C21')
      c.save()
      c.translate(d * 32, by)
      c.rotate(wa)
      rr(c, -1.4, -6, 2.8, 12, 1.4)
      fill(c, '#5A5D68')
      c.restore()
    }
    c.restore()
    const te = s.still ? 1 : ease.back(seg(t, 0.95, 1.25), 2)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 0, -96, Math.max(0.001, te))
      tag(s, s.str('text', '出发！'), 0, -96, 34, col)
      c.restore()
    }
  }
})

/** 一枚入境章（中心在原点）。kind 0 圆章 / 1 方章 / 2 六角章 */
function visaStamp(s: S, kind: number, col: string, top: string, mid: string, bot: string): void {
  const c = s.c
  c.strokeStyle = col
  c.fillStyle = col
  if (kind === 0) {
    K.circ(c, 0, 0, 30)
    stroke(c, col, 2.6)
    K.circ(c, 0, 0, 24)
    stroke(c, col, 1)
    K.arcText(s, top, 0, 0, 26.5, -PI / 2, { size: 6.5, font: F.cond, weight: 700, fill: col }, 1.2)
    text(s, mid, 0, 0, { size: 13, font: F.hei, weight: 900, fill: col, maxW: 40 })
    K.arcText(s, bot, 0, 0, 27, PI / 2, { size: 6, font: F.cond, weight: 700, fill: col }, 1.2, -1)
  } else if (kind === 1) {
    rrc(c, 0, 0, 74, 40, 4)
    stroke(c, col, 2.6)
    rrc(c, 0, 0, 66, 32, 2)
    stroke(c, col, 1)
    text(s, top, 0, -8, { size: 8, font: F.cond, weight: 700, fill: col, sp: 1.5 })
    text(s, mid, 0, 6, { size: 13, font: F.hei, weight: 900, fill: col, maxW: 60 })
  } else {
    K.poly(c, [-36, 0, -18, -24, 18, -24, 36, 0, 18, 24, -18, 24])
    stroke(c, col, 2.6)
    text(s, top, 0, -10, { size: 7.5, font: F.cond, weight: 700, fill: col, sp: 1 })
    text(s, mid, 0, 4, { size: 14, font: F.cond, weight: 700, fill: col, maxW: 52 })
    text(s, bot, 0, 16, { size: 6.5, font: F.cond, weight: 700, fill: col })
  }
}

add({
  id: 'pk-travel-passport',
  name: '盖章打卡',
  box: [220, 190],
  at: [0.5, 0.3],
  kw: '护照 盖章 入境 签证 打卡 出国 集章 旅行纪念',
  note: '护照内页上，三枚入境章一枚接一枚「啪」地盖下来（圆章、方章、六角章），每盖一下纸面一震、章印从大压到实；下方「盖章打卡」',
  params: [pText('text', '标签', '盖章打卡'), pText('text2', '城市一', '东京'), pText('text3', '城市二', '首尔'), pText('text4', '城市三', 'BALI')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const e = ease.out3(s.in(0.35))
    const hits = [0.45, 0.85, 1.25]
    const shake = s.still ? 0 : hits.reduce((acc, h) => acc + (t >= h && t < h + 0.2 ? Math.sin((t - h) * 90) * (1 - (t - h) / 0.2) * 2.2 : 0), 0)
    c.save()
    c.globalAlpha *= e
    c.translate(shake, (1 - e) * 20)
    c.rotate(K.rad(-4))
    const page = (): void => rrc(c, 0, -6, 190, 150, 8)
    cut(s, page, { w: 4 })
    page()
    fill(c, lg(c, 0, -80, 0, 70, '#F7F1E1', '#E9DFC6'))
    c.save()
    page()
    c.clip()
    c.strokeStyle = 'rgba(18,152,155,0.16)'
    c.lineWidth = 0.8
    for (let i = 0; i < 14; i += 1) {
      c.beginPath()
      for (let x = -100; x <= 100; x += 4) {
        const y = -80 + i * 11 + Math.sin(x * 0.06 + i) * 4
        if (x === -100) c.moveTo(x, y)
        else c.lineTo(x, y)
      }
      c.stroke()
    }
    c.restore()
    text(s, 'VISAS · 签证', 0, -70, { size: 9, font: F.cond, weight: 700, fill: 'rgba(35,48,63,0.5)', sp: 2 })
    const specs: Array<[number, number, number, number, string, string, string, string]> = [
      [-46, -28, -0.2, 0, '#2B5FB8', 'ARRIVED', s.str('text2', '东京'), '2026.10.01'],
      [42, -10, 0.15, 1, '#D7263D', 'ENTRY · 入境', s.str('text3', '首尔'), ''],
      [-12, 38, -0.08, 2, '#178A4C', 'IMMIGRATION', s.str('text4', 'BALI'), 'OCT 2026']
    ]
    specs.forEach(([x, y, r, kind, col, a, b, d], i) => {
      const u = s.still ? 1 : seg(t, hits[i] - 0.1, hits[i] + 0.02)
      if (u <= 0) return
      c.save()
      c.translate(x, y)
      c.rotate(r)
      K.scaleAt(c, 0, 0, K.lerp(2.2, 1, ease.in2(u)))
      c.globalAlpha *= c01(u * 2) * 0.85
      visaStamp(s, kind, col, a, b, d)
      c.restore()
    })
    c.restore()
    const le = s.still ? 1 : ease.back(seg(t, 1.35, 1.65), 2)
    if (le > 0) {
      c.save()
      K.scaleAt(c, 0, 82, Math.max(0.001, le))
      tag(s, s.str('text', '盖章打卡'), 0, 82, 26, TEAL)
      c.restore()
    }
  }
})

add({
  id: 'pk-travel-pin',
  name: '打卡地',
  box: [240, 190],
  at: [0.36, 0.3],
  kw: '定位 打卡 地点 位置 这里 景点 坐标 目的地',
  note: '大定位针从天上掉下来，落地压扁再弹起，地面一圈圈荡开波纹；旁边滑出地名卡「这里是 · 大理」',
  params: [pText('text', '地名', '大理'), pText('text2', '小字', '这里是'), pColor('accent', '针的颜色', ORANGE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', ORANGE)
    const px = -54
    const gy = 64
    const fu = s.still ? 1 : seg(t, 0, 0.6)
    const y = K.lerp(-160, 0, ease.bounce(fu))
    const land = s.still ? 0 : Math.exp(-Math.pow((t - 0.3) / 0.05, 2)) * (fu > 0.35 ? 1 : 0)
    for (let k = 0; k < 3; k += 1) {
      const ph = s.still ? 0.3 + k * 0.25 : ((t - 0.3) / 1.6 + k / 3) % 1
      if (!s.still && t < 0.3) break
      c.save()
      c.globalAlpha *= (1 - ph) * 0.8
      K.ell(c, px, gy, 16 + ph * 56, 5 + ph * 15)
      stroke(c, '#FFFFFF', 2.6 * (1 - ph * 0.6))
      c.restore()
    }
    c.save()
    c.globalAlpha *= 0.4 * c01(fu * 2)
    K.ell(c, px, gy, 18 * (0.6 + 0.4 * c01(1 + y / 160)), 5)
    fill(c, '#000000')
    c.restore()
    c.save()
    c.translate(px, y)
    K.scaleAt(c, 0, gy, 1 + land * 0.15, 1 - land * 0.18)
    const p = (): void => K.pin(c, 0, gy - 64, 34)
    cut(s, p, { w: 5 })
    p()
    fill(c, lg(c, -34, gy - 98, 34, gy, shade(col, 0.3), col, shade(col, -0.25)))
    K.gloss(s, p, gy - 98, gy - 60, 0.35)
    K.circ(c, 0, gy - 64, 18)
    fill(c, CREAM)
    K.poly(c, [-12, gy - 56, -4, gy - 70, 1, gy - 62, 6, gy - 72, 13, gy - 56])
    fill(c, TEAL)
    K.circ(c, 6, gy - 74, 3)
    fill(c, ORANGE)
    c.restore()
    const ce = s.still ? 1 : ease.out3(seg(t, 0.55, 0.9))
    if (ce > 0) {
      c.save()
      c.globalAlpha *= ce
      c.translate((1 - ce) * -30, 0)
      const card = (): void => rr(c, -8, -28, 130, 56, 12)
      drop(s, 0.4, 12, 5)
      card()
      fill(c, lg(c, 0, -28, 0, 28, '#FFFFFF', CREAM))
      noShadow(c)
      c.save()
      card()
      c.clip()
      c.fillStyle = col
      c.fillRect(-8, -28, 6, 56)
      c.restore()
      text(s, s.str('text2', '这里是'), 8, -12, { size: 11, font: F.hei, weight: 800, fill: 'rgba(35,48,63,0.55)', align: 'left', maxW: 100 })
      text(s, s.str('text', '大理'), 8, 10, { size: 24, font: F.hei, weight: 900, fill: INK, align: 'left', maxW: 104 })
      c.restore()
    }
  }
})

add({
  id: 'pk-travel-compass',
  name: '指南针',
  box: [190, 210],
  at: [0.5, 0.28],
  kw: '指南针 方向 罗盘 探险 出发 远方 冒险 导航',
  note: '黄铜罗盘：表盘转着落定，指针左右乱摆几下慢慢稳住指向北方，指针尖一直微微颤；下方「出发去远方」',
  params: [pText('text', '文字', '出发去远方')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const e = ease.back(s.in(0.4), 1.5)
    const cy = -16
    const R = 66
    const tt = Math.max(0, t - 0.3)
    const needle = s.still ? 0.12 : 1.6 * Math.exp(-1.9 * tt) * Math.cos(tt * TAU * 1.05) + 0.12 + Math.sin(t * 13) * 0.015
    const dialRot = s.still ? 0 : (1 - ease.out3(seg(t, 0, 0.7))) * -1.2
    c.save()
    K.scaleAt(c, 0, cy, Math.max(0.001, e))
    rr(c, -9, cy - R - 16, 18, 16, 5)
    fill(c, K.gold(c, cy - R - 16, cy - R))
    K.circ(c, 0, cy - R - 18, 8)
    stroke(c, K.gold(c, cy - R - 26, cy - R - 10), 3.4)
    const shell = (): void => K.circ(c, 0, cy, R)
    drop(s, 0.45, 14, 6)
    shell()
    fill(c, K.gold(c, cy - R, cy + R, -R, R))
    noShadow(c)
    K.circ(c, 0, cy, R - 7)
    fill(c, K.rg(c, -14, cy - 18, 4, R, '#FFFBEF', CREAM, '#E8D9B8'))
    c.save()
    c.translate(0, cy)
    c.rotate(dialRot)
    c.strokeStyle = 'rgba(35,48,63,0.6)'
    for (let i = 0; i < 72; i += 1) {
      const a = (i / 72) * TAU
      const r0 = i % 9 === 0 ? R - 18 : R - 13
      c.lineWidth = i % 9 === 0 ? 1.6 : 0.8
      c.beginPath()
      c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0)
      c.lineTo(Math.cos(a) * (R - 9), Math.sin(a) * (R - 9))
      c.stroke()
    }
    for (let i = 0; i < 8; i += 1) {
      c.save()
      c.rotate((i * PI) / 4)
      K.poly(c, [0, -(i % 2 ? 26 : 40), i % 2 ? 4 : 6.5, 0, 0, 6, i % 2 ? -4 : -6.5, 0])
      fill(c, i % 2 ? 'rgba(18,152,155,0.55)' : 'rgba(35,48,63,0.75)')
      c.restore()
    }
    const dirs = ['N', 'E', 'S', 'W']
    dirs.forEach((d, i) => {
      const a = (i * PI) / 2 - PI / 2
      text(s, d, Math.cos(a) * (R - 26), Math.sin(a) * (R - 26) + 0.5, { size: 13, font: F.serif, weight: 700, fill: d === 'N' ? '#D7263D' : INK })
    })
    c.restore()
    c.save()
    c.translate(0, cy)
    c.rotate(needle)
    drop(s, 0.35, 5, 3)
    K.poly(c, [0, -46, 7, 0, -7, 0])
    fill(c, lg(c, -7, 0, 7, 0, '#FF5A5A', '#C81E2E'))
    noShadow(c)
    K.poly(c, [0, 46, 7, 0, -7, 0])
    fill(c, lg(c, -7, 0, 7, 0, '#FFFFFF', '#C9CED8'))
    K.circ(c, 0, 0, 5.5)
    fill(c, K.gold(c, -5.5, 5.5))
    c.restore()
    K.circ(c, -18, cy - 22, 30)
    fill(c, K.rg(c, -18, cy - 22, 0, 30, 'rgba(255,255,255,0.35)', 'rgba(255,255,255,0)'))
    c.restore()
    const te = s.still ? 1 : ease.back(seg(t, 0.7, 1.0), 2)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 0, 82, Math.max(0.001, te))
      tag(s, s.str('text', '出发去远方'), 0, 82, 26, ORANGE)
      c.restore()
    }
  }
})

add({
  id: 'pk-travel-balloon',
  name: '热气球',
  box: [200, 230],
  at: [0.74, 0.28],
  kw: '热气球 飞 天空 旅行 浪漫 云 自由 升空',
  note: '条纹热气球从下面慢慢升上来，一边升一边左右轻摆，燃烧器隔一会儿喷一下火；身后两朵云往旁边飘；最后「去旅行」弹出',
  params: [pText('text', '文字', '去旅行'), pColor('accent', '主色', ORANGE), pColor('accent2', '配色', TEAL)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const A = s.col('accent', ORANGE)
    const B = s.col('accent2', TEAL)
    const rise = s.still ? 1 : ease.out3(seg(t, 0, 1.3))
    const y = K.lerp(150, 0, rise) + (s.still ? 0 : Math.sin(t * 1.6) * 3)
    const sway = s.still ? 0.03 : Math.sin(t * 1.4) * 0.06
    for (const [cx, cy, w, sp] of [
      [-70, -40, 70, 9],
      [62, 40, 56, 14]
    ] as Array<[number, number, number, number]>) {
      const x = cx + (s.still ? 0 : ((t * sp) % 60) - 20)
      c.save()
      c.globalAlpha *= 0.9 * c01(t / 0.3 + (s.still ? 1 : 0))
      K.cloud(c, x, cy, w, w * 0.5)
      fill(c, '#FFFFFF')
      c.restore()
    }
    c.save()
    c.translate(0, y)
    K.rotAt(c, 0, -60, sway)
    const env = (): void => {
      c.beginPath()
      c.moveTo(-20, 18)
      c.bezierCurveTo(-60, -10, -66, -64, -40, -88)
      c.bezierCurveTo(-18, -108, 18, -108, 40, -88)
      c.bezierCurveTo(66, -64, 60, -10, 20, 18)
      c.closePath()
    }
    cut(s, env, { w: 4.5 })
    c.save()
    env()
    c.clip()
    const gores = 7
    for (let i = 0; i < gores; i += 1) {
      const u0 = i / gores
      const u1 = (i + 1) / gores
      const xa = (u: number): number => Math.sin((u - 0.5) * PI) * 70
      c.beginPath()
      c.moveTo(xa(u0) * 0.3, 18)
      c.quadraticCurveTo(xa(u0) * 1.1, -50, xa(u0) * 0.6, -110)
      c.lineTo(xa(u1) * 0.6, -110)
      c.quadraticCurveTo(xa(u1) * 1.1, -50, xa(u1) * 0.3, 18)
      c.closePath()
      fill(c, i % 2 ? CREAM : i % 4 === 0 ? A : B)
    }
    c.fillStyle = lg(c, -66, 0, 66, 0, 'rgba(0,0,0,0.25)', 'rgba(255,255,255,0.15)', 'rgba(0,0,0,0.3)')
    c.fillRect(-70, -112, 140, 132)
    c.restore()
    rr(c, -22, 14, 44, 8, 3)
    fill(c, shade(A, -0.3))
    c.strokeStyle = '#6B4A2A'
    c.lineWidth = 1.4
    c.beginPath()
    for (const d of [-1, 1]) {
      c.moveTo(d * 20, 20)
      c.lineTo(d * 14, 46)
      c.moveTo(d * 8, 22)
      c.lineTo(d * 6, 46)
    }
    c.stroke()
    const fl = s.still ? 0.6 : Math.max(0, Math.sin(t * TAU * 0.7)) ** 3
    if (fl > 0.05) {
      c.save()
      c.globalAlpha *= fl
      K.glow(s, 'rgba(255,170,60,0.9)', 10)
      c.beginPath()
      c.moveTo(-5, 34)
      c.quadraticCurveTo(0, 14 - fl * 8, 5, 34)
      c.closePath()
      fill(c, '#FFD23A')
      c.restore()
    }
    const basket = (): void => rr(c, -16, 44, 32, 24, 5)
    drop(s, 0.35, 6, 3)
    basket()
    fill(c, lg(c, 0, 44, 0, 68, '#C98A4E', '#8A5A2B'))
    noShadow(c)
    c.strokeStyle = 'rgba(70,40,15,0.45)'
    c.lineWidth = 1
    c.beginPath()
    for (let i = 1; i < 4; i += 1) {
      c.moveTo(-16, 44 + i * 6)
      c.lineTo(16, 44 + i * 6)
    }
    c.stroke()
    rr(c, -18, 42, 36, 5, 2.5)
    fill(c, '#6B4A2A')
    c.restore()
    const te = s.still ? 1 : ease.back(seg(t, 1.1, 1.4), 2)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 0, 96, Math.max(0.001, te))
      tag(s, s.str('text', '去旅行'), 0, 96, 28, A)
      c.restore()
    }
  }
})

add({
  id: 'pk-travel-postcard',
  name: '明信片',
  box: [230, 160],
  at: [0.5, 0.28],
  kw: '明信片 寄明信片 风景 问候 来自 远方的问候 greetings',
  note: '明信片先露出背面（手写留言、邮票、波浪邮戳），然后翻过来是一张复古海报风景：夕阳、大海、椰子树和「来自三亚的问候」',
  params: [pText('text', '地名', '三亚'), pText('text2', '英文', 'GREETINGS FROM'), pText('text3', '留言', '见字如面，一切都好')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const e = ease.out3(s.in(0.35))
    const fu = s.still ? 1 : ease.io2(seg(t, 0.9, 1.35))
    const front = fu >= 0.5
    const k = Math.max(0.02, Math.abs(Math.cos(fu * PI)))
    const W = 214
    const H = 140
    c.save()
    c.globalAlpha *= e
    c.translate(0, (1 - e) * 20 - Math.sin(fu * PI) * 10)
    c.rotate(K.rad(-4 + fu * 6))
    c.scale(k, 1)
    const card = (): void => rrc(c, 0, 0, W, H, 8)
    cut(s, card, { w: 4.5 })
    if (!front) {
      card()
      fill(c, lg(c, 0, -H / 2, 0, H / 2, '#FFFFFF', CREAM))
      c.beginPath()
      c.moveTo(10, -H / 2 + 14)
      c.lineTo(10, H / 2 - 14)
      stroke(c, 'rgba(35,48,63,0.25)', 1)
      text(s, s.str('text3', '见字如面，一切都好'), -96, -30, { size: 12, font: F.kai, weight: 700, fill: '#2B4A8A', align: 'left', maxW: 98 })
      for (let i = 0; i < 3; i += 1) K.pline(c, -96, -8 + i * 18, 92, 'rgba(43,74,138,0.25)', 1.4)
      for (let i = 0; i < 3; i += 1) K.pline(c, 22, 6 + i * 18, 76, 'rgba(35,48,63,0.25)', 1)
      rr(c, 62, -56, 34, 40, 2)
      fill(c, '#FFFFFF')
      rr(c, 65, -53, 28, 34, 1)
      fill(c, lg(c, 0, -53, 0, -19, ORANGE, '#FFB35A'))
      K.circ(c, 79, -40, 6)
      fill(c, '#FFF3B0')
      c.strokeStyle = 'rgba(35,48,63,0.55)'
      c.lineWidth = 1.2
      for (let i = 0; i < 4; i += 1) {
        c.beginPath()
        for (let x = 30; x <= 74; x += 3) {
          const y = -46 + i * 6 + Math.sin(x * 0.35) * 2
          if (x === 30) c.moveTo(x, y)
          else c.lineTo(x, y)
        }
        c.stroke()
      }
    } else {
      c.save()
      card()
      c.clip()
      c.fillStyle = lg(c, 0, -H / 2, 0, 20, '#FF9A4D', '#FFC56E', '#FFE3A0')
      c.fillRect(-W / 2, -H / 2, W, H)
      K.circ(c, 20, 8, 32)
      fill(c, lg(c, 0, -24, 0, 40, '#FFF3C4', '#FF8A3D'))
      c.fillStyle = lg(c, 0, 14, 0, H / 2, '#1FA6A8', TEAL, '#0B6E78')
      c.fillRect(-W / 2, 14, W, H)
      c.strokeStyle = 'rgba(255,240,200,0.6)'
      c.lineWidth = 1.6
      for (let i = 0; i < 5; i += 1) {
        c.beginPath()
        c.moveTo(20 - 26 + i * 4, 22 + i * 7)
        c.lineTo(20 + 26 - i * 4, 22 + i * 7)
        c.stroke()
      }
      c.save()
      c.translate(-74, 70)
      c.beginPath()
      c.moveTo(0, 0)
      c.quadraticCurveTo(6, -40, 18, -76)
      stroke(c, '#3A2A1E', 5)
      c.translate(18, -76)
      for (let i = 0; i < 6; i += 1) {
        c.save()
        c.rotate(-PI + (i / 5) * PI)
        c.beginPath()
        c.moveTo(0, 0)
        c.quadraticCurveTo(16, -10, 34, 4)
        c.quadraticCurveTo(16, -2, 0, 0)
        fill(c, '#1E4A3A')
        c.restore()
      }
      c.restore()
      c.restore()
      text(s, s.str('text2', 'GREETINGS FROM'), 26, -46, { size: 10, font: F.serif, weight: 700, fill: '#FFFFFF', sp: 2, italic: true })
      K.block(s, s.str('text', '三亚'), 26, -18, { size: 38, font: F.hei, weight: 900, fill: lg(c, 0, -36, 0, 0, '#FFFFFF', '#FFE3A0'), st: [[NAVY, 6]], maxW: 120 }, 3, NAVY, 0.6, 1)
      c.save()
      c.setLineDash([3, 3])
      rrc(c, 0, 0, W - 12, H - 12, 5)
      stroke(c, 'rgba(255,255,255,0.75)', 1.2)
      c.restore()
    }
    c.restore()
  }
})

add({
  id: 'pk-travel-window',
  name: '云端之上',
  box: [170, 220],
  at: [0.8, 0.3],
  kw: '舷窗 飞机窗 云 天空 坐飞机 航班 窗外 云端',
  note: '飞机舷窗：遮光板慢慢推上去，窗外是蓝天和一层层往后飘的云海，远处一抹夕阳；窗下「云端之上」',
  params: [pText('text', '文字', '云端之上'), pColor('accent', '天空色', SKY)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const sky = s.col('accent', SKY)
    const e = ease.back(s.in(0.35), 1.5)
    const shade0 = s.still ? 0 : 1 - ease.io2(seg(t, 0.3, 1.0))
    const W = 108
    const H = 150
    const cy = -16
    c.save()
    K.scaleAt(c, 0, cy, Math.max(0.001, e))
    const frame = (): void => rrc(c, 0, cy, W + 34, H + 34, (W + 34) / 2)
    drop(s, 0.45, 14, 6)
    frame()
    fill(c, lg(c, -70, 0, 70, 0, '#E4E8EE', '#FFFFFF', '#C9CED8'))
    noShadow(c)
    K.rim(s, frame, 'rgba(0,0,0,0.2)', 3, 6)
    const glass = (): void => rrc(c, 0, cy, W, H, W / 2)
    glass()
    fill(c, '#9AA3B0')
    c.save()
    glass()
    c.clip()
    c.fillStyle = lg(c, 0, cy - H / 2, 0, cy + H / 2, shade(sky, -0.25), sky, '#FFE3B8')
    c.fillRect(-W / 2, cy - H / 2, W, H)
    K.circ(c, 26, cy + 26, 16)
    fill(c, K.rg(c, 26, cy + 26, 2, 30, '#FFF6D8', 'rgba(255,190,110,0.6)', 'rgba(255,190,110,0)'))
    for (let layer = 0; layer < 3; layer += 1) {
      const sp = [14, 24, 40][layer]
      const yy = cy + 40 + layer * 16
      const sc = 0.8 + layer * 0.25
      for (let i = -1; i < 3; i += 1) {
        const x = ((((s.still ? 0.3 : t) * sp + i * 70) % 210) + 210) % 210 - 105
        K.cloud(c, -x, yy, 60 * sc, 30 * sc)
        fill(c, layer === 2 ? '#FFFFFF' : `rgba(255,255,255,${0.6 + layer * 0.15})`)
      }
    }
    if (shade0 > 0.001) {
      const sy = cy - H / 2 + H * shade0
      c.fillStyle = lg(c, 0, cy - H / 2, 0, sy, '#F1F3F6', '#D9DDE3')
      c.fillRect(-W / 2, cy - H / 2, W, H * shade0)
      rr(c, -14, sy - 10, 28, 6, 3)
      fill(c, '#AEB4BE')
    }
    c.fillStyle = lg(c, -W / 2, cy - H / 2, W / 2, cy + H / 2, 'rgba(255,255,255,0.35)', 'rgba(255,255,255,0)', 'rgba(255,255,255,0.12)')
    c.fillRect(-W / 2, cy - H / 2, W, H)
    c.restore()
    glass()
    stroke(c, '#7D8592', 3)
    c.restore()
    const te = s.still ? 1 : ease.back(seg(t, 0.8, 1.1), 2)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 0, 92, Math.max(0.001, te))
      tag(s, s.str('text', '云端之上'), 0, 92, 24, TEAL)
      c.restore()
    }
  }
})

add({
  id: 'pk-travel-weather',
  name: '天气晴',
  box: [220, 150],
  at: [0.78, 0.18],
  kw: '天气 晴天 好天气 温度 阳光 出游 气温 晴朗',
  note: '太阳从云后面探出来，光芒慢慢转着，云朵左右轻飘；右边温度从低滚到你设的度数，下面写「晴 · 宜出游」',
  params: [pText('num', '温度', '26°C'), pText('text', '天气', '晴 · 宜出游')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const e = ease.out3(s.in(0.35))
    const peek = s.still ? 1 : ease.out3(seg(t, 0.2, 0.8))
    c.save()
    c.globalAlpha *= e
    const card = (): void => rrc(c, 0, 0, 206, 120, 24)
    drop(s, 0.4, 14, 6)
    card()
    fill(c, lg(c, -100, -60, 100, 60, '#5EC4F2', '#2E8FD6'))
    noShadow(c)
    card()
    stroke(c, 'rgba(255,255,255,0.4)', 1.4)
    c.save()
    card()
    c.clip()
    const sx = -50
    const sy = -6 - peek * 14
    c.save()
    c.translate(sx, sy)
    c.rotate(s.still ? 0 : t * 0.5)
    c.fillStyle = 'rgba(255,214,90,0.9)'
    K.rays(c, 0, 0, 30, 46, 10, 0, 0.5)
    c.fill()
    c.restore()
    K.circ(c, sx, sy, 26)
    fill(c, K.rg(c, sx - 6, sy - 6, 2, 28, '#FFF6C8', '#FFD23A', '#FFA81A'))
    const cx = -40 + (s.still ? 0 : Math.sin(t * 1.3) * 5)
    K.cloud(c, cx, 26, 96, 44)
    fill(c, lg(c, 0, 4, 0, 50, '#FFFFFF', '#E6F2FB'))
    c.restore()
    c.restore()
    const nu = s.still ? 1 : ease.out3(seg(t, 0.35, 1.2))
    c.save()
    c.globalAlpha *= e
    text(s, K.countUp(s.str('num', '26°C'), nu), 52, -12, { size: 38, font: F.cond, weight: 700, fill: '#FFFFFF', sh: ['rgba(0,40,90,0.35)', 6, 2], maxW: 90 })
    text(s, s.str('text', '晴 · 宜出游'), 52, 22, { size: 14, font: F.hei, weight: 800, fill: 'rgba(255,255,255,0.92)', maxW: 92 })
    c.restore()
  }
})

add({
  id: 'pk-travel-train',
  name: '高铁出发',
  box: [256, 150],
  at: [0.5, 0.3],
  kw: '高铁 火车 动车 出发 坐车 车次 铁路 回家',
  note: '流线型高铁带着速度线从右边冲进来，减速进站停稳、车身轻轻一沉；上方「高铁出发」和车次牌',
  params: [pText('text', '文字', '高铁出发'), pText('num', '车次', 'G1234'), pColor('accent', '腰线色', '#1E64C8')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', '#1E64C8')
    const u = s.still ? 1 : seg(t, 0, 0.9)
    const x = K.lerp(300, 0, ease.out3(u))
    const v = s.still ? 0 : (1 - u) ** 2
    const settle = s.still ? 0 : Math.sin(seg(t, 0.85, 1.2) * PI) * 2
    c.save()
    c.beginPath()
    c.moveTo(-128, 40)
    c.lineTo(128, 40)
    stroke(c, '#5A606A', 3)
    c.beginPath()
    c.moveTo(-128, 46)
    c.lineTo(128, 46)
    stroke(c, '#5A606A', 3)
    c.strokeStyle = 'rgba(140,110,80,0.8)'
    c.lineWidth = 4
    c.beginPath()
    const off = s.still ? 0 : (x * 0.6) % 16
    for (let xx = -128 + off; xx < 128; xx += 16) {
      c.moveTo(xx, 38)
      c.lineTo(xx + 6, 48)
    }
    c.stroke()
    c.restore()
    c.save()
    c.translate(x, settle)
    if (v > 0.03) K.speedLines(c, 128, -6, 60 * v + 10, 12, 5, rgba('#FFFFFF', 0.85 * v), 3)
    const body = (): void => {
      c.beginPath()
      c.moveTo(-124, 30)
      c.bezierCurveTo(-124, 10, -100, -18, -54, -26)
      c.lineTo(126, -26)
      c.lineTo(126, 32)
      c.lineTo(-118, 32)
      c.quadraticCurveTo(-124, 32, -124, 30)
      c.closePath()
    }
    cut(s, body, { w: 4 })
    body()
    fill(c, lg(c, 0, -26, 0, 32, '#FFFFFF', '#EEF1F5', '#C9CED8'))
    c.save()
    body()
    c.clip()
    c.beginPath()
    c.moveTo(-130, 18)
    c.bezierCurveTo(-90, 6, -60, 6, -20, 6)
    c.lineTo(140, 6)
    c.lineTo(140, 14)
    c.lineTo(-20, 14)
    c.bezierCurveTo(-60, 14, -90, 16, -130, 26)
    c.closePath()
    fill(c, col)
    c.beginPath()
    c.moveTo(-104, 2)
    c.bezierCurveTo(-96, -10, -80, -18, -60, -20)
    c.lineTo(-52, -20)
    c.lineTo(-58, -2)
    c.closePath()
    fill(c, lg(c, 0, -20, 0, 2, '#3A4A62', '#141B26'))
    for (let i = 0; i < 6; i += 1) {
      rr(c, -36 + i * 26, -16, 18, 13, 3)
      fill(c, lg(c, 0, -16, 0, -3, '#5C7090', '#1E2A3C'))
    }
    c.fillStyle = 'rgba(0,0,0,0.12)'
    c.fillRect(46, -26, 2, 58)
    c.restore()
    K.circ(c, -112, 22, 3)
    fill(c, '#FFF3B0')
    for (const bx of [-78, -40, 70, 104]) {
      rr(c, bx - 12, 30, 24, 8, 3)
      fill(c, '#2A2D34')
    }
    c.restore()
    const te = s.still ? 1 : ease.back(seg(t, 0.9, 1.2), 2)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 0, -60, Math.max(0.001, te))
      tag(s, s.str('text', '高铁出发'), -24, -58, 30, col, 150)
      const pl = (): void => rrc(c, 82, -58, 64, 26, 6)
      drop(s, 0.3, 5, 2)
      pl()
      fill(c, NAVY)
      noShadow(c)
      text(s, s.str('num', 'G1234'), 82, -57.5, { size: 15, font: F.cond, weight: 700, fill: '#FFD23A', maxW: 56 })
      c.restore()
    }
  }
})

/** 复古露营车（中心 = 车身中心，车头朝右） */
function van(s: S, col: string, wheelA: number): void {
  const c = s.c
  const body = (): void => rr(c, -60, -34, 120, 62, 18)
  cut(s, body, { w: 4 })
  body()
  fill(c, CREAM)
  c.save()
  body()
  c.clip()
  c.fillStyle = lg(c, 0, 0, 0, 30, col, shade(col, -0.2))
  c.fillRect(-62, -2, 124, 34)
  c.restore()
  for (let i = 0; i < 3; i += 1) {
    rr(c, -50 + i * 30, -26, 24, 18, 5)
    fill(c, lg(c, 0, -26, 0, -8, '#BFE6FF', '#6FB8E8'))
  }
  rr(c, 40, -26, 16, 22, 6)
  fill(c, lg(c, 0, -26, 0, -4, '#BFE6FF', '#6FB8E8'))
  K.circ(c, 57, 12, 4)
  fill(c, '#FFF3B0')
  rr(c, -54, -46, 108, 8, 3)
  fill(c, '#5A3A1E')
  c.save()
  c.translate(0, -50)
  rr(c, -46, -6, 92, 11, 5.5)
  fill(c, lg(c, -46, 0, 46, 0, ORANGE, '#FFD23A'))
  c.restore()
  for (const wx of [-34, 34]) {
    K.circ(c, wx, 30, 12)
    fill(c, '#1B1C21')
    K.circ(c, wx, 30, 6)
    fill(c, CREAM)
    c.save()
    c.translate(wx, 30)
    c.rotate(wheelA)
    rr(c, -1, -5, 2, 10, 1)
    fill(c, '#7D838F')
    c.restore()
  }
}

add({
  id: 'pk-travel-roadtrip',
  name: '自驾游',
  box: [220, 210],
  at: [0.5, 0.3],
  kw: '自驾 自驾游 开车 公路 露营车 房车 公路旅行 出发',
  note: '圆形窗口里远山慢慢往后退、路面虚线飞快地往后跑，露营车在前面一颠一颠地开，车顶驮着冲浪板；下方「自驾游」',
  params: [pText('text', '文字', '自驾游'), pColor('accent', '车身色', TEAL)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', TEAL)
    const e = ease.back(s.in(0.4), 1.5)
    const R = 84
    const cy = -10
    const run = s.still ? 0 : t
    c.save()
    K.scaleAt(c, 0, cy, Math.max(0.001, e))
    const win = (): void => K.circ(c, 0, cy, R)
    cut(s, win, { w: 5 })
    c.save()
    win()
    c.clip()
    c.fillStyle = lg(c, 0, cy - R, 0, cy + R, '#FFB35A', '#FFD9A0', '#FFF0D0')
    c.fillRect(-R, cy - R, R * 2, R * 2)
    K.circ(c, 26, cy - 24, 20)
    fill(c, '#FFF6D8')
    for (const [sp, yy, h, near, far] of [
      [8, cy + 30, 52, '#2E8F8F', '#7BBFB8'],
      [20, cy + 44, 34, '#1E6E6E', '#3F9C94']
    ] as Array<[number, number, number, string, string]>) {
      const off = ((run * sp) % 180) - 0
      for (let k = -1; k < 2; k += 1) hills(c, -off + k * 180, yy, 190, h, near, far)
    }
    c.fillStyle = '#3A3F48'
    c.fillRect(-R, cy + 44, R * 2, 40)
    c.strokeStyle = '#FFD23A'
    c.lineWidth = 3
    c.beginPath()
    const doff = (run * 120) % 30
    for (let x = -R - doff; x < R; x += 30) {
      c.moveTo(x, cy + 60)
      c.lineTo(x + 14, cy + 60)
    }
    c.stroke()
    c.restore()
    c.restore()
    const bob = s.still ? 0 : Math.abs(Math.sin(t * TAU * 2.2)) * 2.5
    c.save()
    c.translate(s.still ? 0 : (1 - ease.out3(seg(t, 0, 0.6))) * -200, 34 - bob)
    c.rotate(s.still ? 0 : Math.sin(t * TAU * 2.2) * 0.012)
    van(s, col, -run * 10)
    c.restore()
    const te = s.still ? 1 : ease.back(seg(t, 0.6, 0.9), 2)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 0, 92, Math.max(0.001, te))
      tag(s, s.str('text', '自驾游'), 0, 92, 28, ORANGE)
      c.restore()
    }
  }
})

add({
  id: 'pk-travel-sunrise',
  name: '看日出',
  box: [180, 220],
  at: [0.78, 0.28],
  kw: '日出 看日出 爬山 山顶 早晨 朝阳 登山 风景',
  note: '拱门形的画框里，太阳从层层山峦后面慢慢升起，天空跟着从深蓝变成橘粉，光芒一圈圈亮起来；下方「看日出」',
  params: [pText('text', '文字', '看日出')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const u = s.still ? 1 : ease.io2(seg(t, 0.2, 1.6))
    const W = 150
    const H = 190
    const top = -100
    const arch = (): void => {
      c.beginPath()
      c.moveTo(-W / 2, top + H)
      c.lineTo(-W / 2, top + W / 2)
      c.arc(0, top + W / 2, W / 2, PI, 0)
      c.lineTo(W / 2, top + H)
      c.closePath()
    }
    const e = ease.out3(s.in(0.3))
    c.save()
    c.globalAlpha *= e
    cut(s, arch, { w: 5 })
    c.save()
    arch()
    c.clip()
    c.fillStyle = lg(c, 0, top, 0, top + H, K.mix('#1B2550', '#FF8A5C', u), K.mix('#3A3F7A', '#FFC488', u), K.mix('#6A5A8E', '#FFE6B8', u))
    c.fillRect(-W / 2, top, W, H)
    const sy = K.lerp(30, -26, u)
    if (u > 0.2) {
      c.save()
      c.globalAlpha *= c01((u - 0.2) / 0.5)
      c.translate(0, sy)
      c.rotate(s.still ? 0 : t * 0.2)
      c.fillStyle = 'rgba(255,240,200,0.35)'
      K.rays(c, 0, 0, 34, 120, 14, 0, 0.42)
      c.fill()
      c.restore()
    }
    K.circ(c, 0, sy, 26)
    fill(c, K.rg(c, 0, sy, 2, 34, '#FFFDF0', '#FFD86A', '#FF9A3D'))
    const layers: Array<[number, number, string]> = [
      [10, 70, K.mix('#3A3F7A', '#B86A8A', u)],
      [34, 56, K.mix('#2A2E62', '#8A4A78', u)],
      [56, 44, K.mix('#1A1D44', '#5A2E5E', u)]
    ]
    layers.forEach(([y, h, col], i) => {
      c.beginPath()
      c.moveTo(-W / 2, top + H)
      for (let x = -W / 2; x <= W / 2; x += 6) {
        const yy = y - h * 0.5 * (0.6 + 0.4 * Math.sin(x * (0.035 + i * 0.01) + i * 2)) - (Math.abs(K.noise(x * 0.06, i + 3)) * h * 0.4)
        c.lineTo(x, yy)
      }
      c.lineTo(W / 2, top + H)
      c.closePath()
      fill(c, col)
    })
    c.restore()
    arch()
    stroke(c, rgba(CREAM, 0.8), 2)
    c.restore()
    const te = s.still ? 1 : ease.back(seg(t, 1.0, 1.3), 2)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 0, 98, Math.max(0.001, te))
      tag(s, s.str('text', '看日出'), 0, 98, 28, ORANGE)
      c.restore()
    }
  }
})

add({
  id: 'pk-travel-beach',
  name: '海边度假',
  box: [230, 200],
  at: [0.5, 0.28],
  kw: '海边 沙滩 度假 椰子树 海浪 夏天 海岛 假期',
  note: '小沙岛上一棵椰子树随风摇，三层海浪来回推，后面是大太阳，两只海鸥一扇一扇飞过；上方「海边度假」',
  params: [pText('text', '文字', '海边度假')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const e = ease.back(s.in(0.4), 1.5)
    const tt = s.still ? 0.4 : t
    c.save()
    K.scaleAt(c, 0, 40, Math.max(0.001, e))
    K.circ(c, 40, -10, 50)
    fill(c, K.rg(c, 40, -10, 4, 50, '#FFF3C4', '#FFC56E', '#FF9A4D'))
    for (let k = 0; k < 2; k += 1) {
      const gx = -60 + ((tt * 22 + k * 50) % 140)
      const gy = -50 + k * 16
      const flap = Math.sin(tt * 9 + k) * 4
      c.beginPath()
      c.moveTo(gx - 9, gy - flap)
      c.quadraticCurveTo(gx - 4, gy - 6, gx, gy)
      c.quadraticCurveTo(gx + 4, gy - 6, gx + 9, gy - flap)
      stroke(c, INK, 2.2)
    }
    const sand = (): void => K.ell(c, -20, 52, 74, 18)
    cut(s, sand, { w: 4 })
    sand()
    fill(c, lg(c, 0, 34, 0, 70, '#FFE7B0', '#F2C978'))
    c.save()
    c.translate(-30, 50)
    const sway = Math.sin(tt * 1.8) * 0.06
    c.rotate(sway)
    c.beginPath()
    c.moveTo(-4, 0)
    c.quadraticCurveTo(4, -50, 24, -96)
    c.lineTo(31, -94)
    c.quadraticCurveTo(13, -48, 6, 0)
    c.closePath()
    fill(c, lg(c, -4, 0, 31, 0, '#8A5A2B', '#C98A4E'))
    c.strokeStyle = 'rgba(70,40,15,0.45)'
    c.lineWidth = 1.2
    for (let i = 1; i < 9; i += 1) {
      const yy = -i * 11
      const xx = 2 + (i / 9) * 22
      c.beginPath()
      c.moveTo(xx - 4, yy)
      c.lineTo(xx + 5, yy - 2)
      c.stroke()
    }
    c.translate(27, -96)
    for (let i = 0; i < 7; i += 1) {
      const a = -PI * 0.95 + (i / 6) * PI * 1.1 + Math.sin(tt * 2.4 + i) * 0.06
      c.save()
      c.rotate(a)
      c.beginPath()
      c.moveTo(0, 0)
      c.quadraticCurveTo(22, -12, 46, 6)
      c.quadraticCurveTo(22, -2, 0, 0)
      fill(c, i % 2 ? '#2E9B55' : '#1E7A44')
      c.restore()
    }
    for (const [x, y] of [
      [-4, 6],
      [5, 8]
    ]) {
      K.circ(c, x, y, 5.5)
      fill(c, '#6B4A2A')
    }
    c.restore()
    for (let k = 0; k < 3; k += 1) {
      const yy = 62 + k * 10
      const ph = tt * (1.6 + k * 0.4) + k
      c.beginPath()
      c.moveTo(-110, yy + 14)
      for (let x = -110; x <= 110; x += 5) c.lineTo(x, yy + Math.sin(x * 0.07 + ph) * 3.4)
      c.lineTo(110, yy + 14)
      c.closePath()
      fill(c, [TEAL, '#1FB3B5', '#5CD3D0'][k])
      c.beginPath()
      for (let x = -110; x <= 110; x += 5) {
        const y = yy + Math.sin(x * 0.07 + ph) * 3.4
        if (x === -110) c.moveTo(x, y)
        else c.lineTo(x, y)
      }
      stroke(c, 'rgba(255,255,255,0.7)', 1.6)
    }
    c.restore()
    const te = s.still ? 1 : ease.back(seg(t, 0.5, 0.8), 2)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 40, -78, Math.max(0.001, te))
      tag(s, s.str('text', '海边度假'), 40, -78, 28, TEAL, 160)
      c.restore()
    }
  }
})

add({
  id: 'pk-travel-camping',
  name: '露营',
  box: [220, 190],
  at: [0.5, 0.3],
  kw: '露营 帐篷 篝火 野营 星空 户外 营地 夜晚',
  note: '夜里的营地：帐篷门口透出暖光，篝火的火苗一直跳、火星往上飘，头顶的星星一闪一闪；上方「露营」',
  params: [pText('text', '文字', '露营'), pColor('accent', '帐篷色', ORANGE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', ORANGE)
    const e = ease.back(s.in(0.4), 1.5)
    const tt = s.still ? 0.6 : t
    c.save()
    K.scaleAt(c, 0, 60, Math.max(0.001, e))
    const ground = (): void => K.ell(c, 0, 62, 104, 20)
    cut(s, ground, { w: 4 })
    ground()
    fill(c, lg(c, 0, 42, 0, 82, '#2E5E4A', '#1E4034'))
    const tent = (): void => K.poly(c, [-84, 60, -36, -30, 12, 60])
    cut(s, tent, { w: 4.5 })
    tent()
    fill(c, lg(c, -84, 0, 12, 0, shade(col, 0.2), col, shade(col, -0.3)))
    K.poly(c, [-36, -30, 12, 60, 26, 56, -24, -30])
    fill(c, shade(col, -0.45))
    const glowA = 0.75 + 0.25 * Math.sin(tt * 9) * Math.sin(tt * 5.3)
    K.poly(c, [-50, 60, -36, 18, -22, 60])
    fill(c, rgba('#FFD27A', glowA))
    c.beginPath()
    c.moveTo(-36, -30)
    c.lineTo(-36, -40)
    stroke(c, '#5A3A1E', 3)
    // 篝火
    const fx = 56
    const fy = 58
    for (const d of [-1, 1]) {
      c.save()
      c.translate(fx, fy)
      c.rotate(d * 0.5)
      rr(c, -16, -3.5, 32, 7, 3.5)
      fill(c, '#7A4A22')
      c.restore()
    }
    for (let k = 0; k < 3; k += 1) {
      const fl = 1 + Math.sin(tt * (11 + k * 3) + k) * 0.12
      const hh = [34, 26, 16][k] * fl
      const ww = [15, 11, 6][k]
      c.save()
      if (k === 0) K.glow(s, 'rgba(255,140,40,0.9)', 18)
      c.beginPath()
      c.moveTo(fx - ww, fy - 2)
      c.quadraticCurveTo(fx - ww * 1.1, fy - hh * 0.5, fx + Math.sin(tt * 7 + k) * 3, fy - hh)
      c.quadraticCurveTo(fx + ww * 1.1, fy - hh * 0.5, fx + ww, fy - 2)
      c.closePath()
      fill(c, ['#FF6A1A', '#FFB020', '#FFF3B0'][k])
      c.restore()
    }
    for (let i = 0; i < 6; i += 1) {
      const ph = (tt * 0.9 + i / 6) % 1
      c.save()
      c.globalAlpha *= 1 - ph
      K.circ(c, fx + Math.sin(ph * 6 + i) * 8, fy - 30 - ph * 50, 1.6)
      fill(c, '#FFD27A')
      c.restore()
    }
    for (const [x, y, r, o] of [
      [-80, -60, 5, 0],
      [-10, -80, 4, 0.3],
      [40, -52, 6, 0.6],
      [86, -76, 4, 0.15],
      [66, -10, 3, 0.45]
    ] as Array<[number, number, number, number]>) {
      K.twinkle(s, x, y, r, '#FFF6D0', 1.4, o)
    }
    c.save()
    K.circ(c, -74, -18, 14)
    fill(c, '#FFF3C4')
    K.circ(c, -68, -22, 12)
    fill(c, 'rgba(30,40,70,1)')
    c.restore()
    c.restore()
    const te = s.still ? 1 : ease.back(seg(t, 0.5, 0.8), 2)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 30, -60, Math.max(0.001, te))
      tag(s, s.str('text', '露营'), 30, -60, 32, ORANGE)
      c.restore()
    }
  }
})

add({
  id: 'pk-travel-guide',
  name: '旅行攻略',
  box: [240, 170],
  at: [0.5, 0.28],
  kw: '攻略 旅行攻略 地图 路线 行程 规划 打卡路线 宝藏',
  note: '折起来的纸地图一折一折展开，上面画着虚线路线、终点一个红色 ✕ 和小旗；展开后上方弹出「旅行攻略」',
  params: [pText('text', '文字', '旅行攻略')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const u = s.still ? 1 : ease.io2(seg(t, 0.2, 1.0))
    const panels = 4
    const PW = 54
    const H = 120
    const full = panels * PW
    c.save()
    c.translate(0, 14)
    const k = Math.max(0.12, u)
    const w = PW * k
    const left = -(panels * w) / 2
    const ox = -full / 2
    drop(s, 0.4, 14, 6)
    rr(c, left, -H / 2, panels * w, H, 4)
    fill(c, '#F1E2BE')
    noShadow(c)
    for (let i = 0; i < panels; i += 1) {
      const x0 = left + i * w
      c.save()
      c.beginPath()
      c.rect(x0, -H / 2 - 4, w + 0.5, H + 8)
      c.clip()
      // 第 i 折在地图坐标里是 [ox + i·PW, ox + (i+1)·PW]，压到屏幕上的 [x0, x0 + w]
      c.translate(x0, 0)
      c.scale(k, 1)
      c.translate(-(ox + i * PW), 0)
      c.fillStyle = lg(c, ox + i * PW, 0, ox + (i + 1) * PW, 0, '#FBF2DC', '#F1E2BE')
      c.fillRect(ox, -H / 2, full, H)
      c.strokeStyle = 'rgba(18,152,155,0.18)'
      c.lineWidth = 1
      for (let y = -H / 2 + 12; y < H / 2; y += 14) {
        c.beginPath()
        c.moveTo(ox, y)
        c.lineTo(ox + full, y)
        c.stroke()
      }
      K.blob(c, ox + 50, -18, 22, 3, 8, 0.3)
      fill(c, 'rgba(76,175,120,0.35)')
      K.blob(c, ox + 150, 24, 28, 5, 8, 0.3)
      fill(c, 'rgba(76,175,120,0.35)')
      c.beginPath()
      c.moveTo(ox + 110, -H / 2)
      c.bezierCurveTo(ox + 96, -10, ox + 130, 10, ox + 118, H / 2)
      stroke(c, 'rgba(60,150,220,0.5)', 6)
      const route = K.bez([ox + 20, 40], [ox + 70, -60], [ox + 140, 70], [ox + 192, -26], 30)
      c.save()
      c.setLineDash([5, 5])
      K.trim(c, route, 1)
      stroke(c, '#D7263D', 2.6)
      c.restore()
      K.circ(c, ox + 20, 40, 5)
      fill(c, TEAL)
      c.save()
      c.translate(ox + 192, -26)
      c.strokeStyle = '#D7263D'
      c.lineWidth = 4
      c.beginPath()
      c.moveTo(-7, -7)
      c.lineTo(7, 7)
      c.moveTo(7, -7)
      c.lineTo(-7, 7)
      c.stroke()
      c.beginPath()
      c.moveTo(4, -8)
      c.lineTo(4, -34)
      stroke(c, INK, 2)
      K.poly(c, [4, -34, 22, -28, 4, -22])
      fill(c, ORANGE)
      c.restore()
      // 折痕明暗：奇数折背光，没展开时更暗
      c.fillStyle = `rgba(0,0,0,${i % 2 ? (1 - u) * 0.35 + 0.05 : (1 - u) * 0.12})`
      c.fillRect(ox + i * PW, -H / 2, PW, H)
      c.restore()
    }
    c.restore()
    const te = s.still ? 1 : ease.back(seg(t, 0.9, 1.2), 2)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 0, -66, Math.max(0.001, te))
      tag(s, s.str('text', '旅行攻略'), 0, -66, 30, ORANGE)
      c.restore()
    }
  }
})

/** 一只表盘（白天 / 夜晚两种底色），h / m = 时针分针角度（弧度，0 = 12 点） */
function dial(s: S, x: number, y: number, r: number, h: number, m: number, night: boolean): void {
  const c = s.c
  const face = (): void => K.circ(c, x, y, r)
  cut(s, face, { w: 4 })
  face()
  fill(c, night ? K.rg(c, x - r * 0.3, y - r * 0.3, 2, r, '#3A4A7A', '#1B2550') : K.rg(c, x - r * 0.3, y - r * 0.3, 2, r, '#FFFFFF', CREAM, '#F1E2BE'))
  const ink = night ? '#E6EBFF' : INK
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * TAU
    c.beginPath()
    c.moveTo(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78)
    c.lineTo(x + Math.cos(a) * r * (i % 3 === 0 ? 0.62 : 0.7), y + Math.sin(a) * r * (i % 3 === 0 ? 0.62 : 0.7))
    stroke(c, ink, i % 3 === 0 ? 2.4 : 1.2)
  }
  if (night) {
    K.circ(c, x + r * 0.32, y - r * 0.34, r * 0.14)
    fill(c, '#FFE9A8')
    K.circ(c, x + r * 0.38, y - r * 0.39, r * 0.12)
    fill(c, '#1F2A55')
  } else {
    K.circ(c, x + r * 0.32, y - r * 0.32, r * 0.12)
    fill(c, '#FFC21A')
  }
  for (const [a, len, w] of [
    [h, 0.42, 3.6],
    [m, 0.64, 2.4]
  ]) {
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(x + Math.sin(a) * r * len, y - Math.cos(a) * r * len)
    stroke(c, ink, w)
  }
  K.circ(c, x, y, 3)
  fill(c, ORANGE)
}

add({
  id: 'pk-travel-timezone',
  name: '时差',
  box: [240, 160],
  at: [0.5, 0.26],
  kw: '时差 时区 时间 两地 国外 世界时间 倒时差 异地',
  note: '两只表盘的指针飞快地转，分别停在两地的时间（一个白天、一个夜里），中间弹出「时差 12 小时」',
  params: [pText('text', '左城市', '北京'), pText('text2', '右城市', '纽约'), pText('num', '左边几点', '20'), pText('num2', '右边几点', '8'), pText('text3', '中间文字', '时差 12 小时')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const e = ease.back(s.in(0.4), 1.6)
    const hA = (Number(s.str('num', '20')) || 0) % 24
    const hB = (Number(s.str('num2', '8')) || 0) % 24
    const u = s.still ? 1 : ease.out3(seg(t, 0.25, 1.25))
    const set = (hh: number): [number, number] => {
      const turns = hh + 24
      const cur = turns * u
      return [(cur / 12) * TAU, (cur % 1) * TAU * 1]
    }
    const [ha, ma] = set(hA)
    const [hb, mb] = set(hB)
    const night = (hh: number): boolean => hh >= 19 || hh < 6
    c.save()
    K.scaleAt(c, 0, 0, Math.max(0.001, e))
    dial(s, -64, -6, 48, ha, ma, u >= 1 ? night(hA) : false)
    dial(s, 64, -6, 48, hb, mb, u >= 1 ? night(hB) : false)
    for (const [x, name] of [
      [-64, s.str('text', '北京')],
      [64, s.str('text2', '纽约')]
    ] as Array<[number, string]>) {
      const pl = (): void => rrc(c, x, 56, 70, 24, 12)
      drop(s, 0.3, 5, 2)
      pl()
      fill(c, NAVY)
      noShadow(c)
      text(s, name, x, 56.5, { size: 13, font: F.hei, weight: 900, fill: '#FFFFFF', maxW: 60 })
    }
    c.restore()
    const ce = s.still ? 1 : ease.back(seg(t, 1.2, 1.5), 2.2)
    if (ce > 0) {
      c.save()
      K.scaleAt(c, 0, -6, Math.max(0.001, ce))
      const pill = (): void => rrc(c, 0, -6, 92, 30, 15)
      cut(s, pill, { w: 3.5, blur: 6, oy: 2 })
      pill()
      fill(c, lg(c, 0, -21, 0, 9, '#FF9A5A', ORANGE))
      text(s, s.str('text3', '时差 12 小时'), 0, -5.5, { size: 13, font: F.hei, weight: 900, fill: '#FFFFFF', maxW: 80 })
      c.restore()
    }
  }
})

add({
  id: 'pk-travel-signpost',
  name: '去哪儿',
  box: [200, 220],
  at: [0.5, 0.3],
  kw: '路牌 指示牌 方向 去哪儿 目的地 选择 岔路 远方',
  note: '木头路标柱上，三块箭头牌一块块甩出来，像被风吹着摆几下才停稳，分别指向三个地方；柱子顶上一块「去哪儿？」',
  params: [pText('text', '顶牌', '去哪儿？'), pText('text2', '第一块', '海边'), pText('text3', '第二块', '雪山'), pText('text4', '第三块', '古镇')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const pe = s.still ? 1 : ease.out3(seg(t, 0, 0.35))
    c.save()
    c.globalAlpha *= pe
    c.translate(0, (1 - pe) * 30)
    K.ell(c, 0, 96, 30, 6)
    fill(c, 'rgba(0,0,0,0.3)')
    const post = (): void => rr(c, -7, -66, 14, 162, 4)
    drop(s, 0.35, 8, 4)
    post()
    fill(c, lg(c, -7, 0, 7, 0, '#6B3A17', '#B87A42', '#6B3A17'))
    noShadow(c)
    c.restore()
    const boards: Array<[string, number, number, string]> = [
      [s.str('text2', '海边'), 1, -26, TEAL],
      [s.str('text3', '雪山'), -1, 10, '#4F7BD8'],
      [s.str('text4', '古镇'), 1, 46, ORANGE]
    ]
    boards.forEach(([name, dir, y, col], i) => {
      const t0 = 0.3 + i * 0.22
      const tt = Math.max(0, t - t0)
      const on = s.still || t >= t0
      if (!on) return
      const ang = s.still ? dir * -0.05 : dir * (-0.05 + 1.3 * Math.exp(-4 * tt) * Math.cos(tt * TAU * 1.6))
      c.save()
      c.translate(0, y)
      c.rotate(ang)
      const w = 92
      const shape = (): void => K.poly(c, [0, -14, dir * (w - 16), -14, dir * w, 0, dir * (w - 16), 14, 0, 14])
      cut(s, shape, { w: 3.5, blur: 6, oy: 3 })
      shape()
      fill(c, lg(c, 0, -14, 0, 14, shade(col, 0.2), col, shade(col, -0.2)))
      text(s, name, dir * (w / 2 - 4), 0.5, { size: 15, font: F.hei, weight: 900, fill: '#FFFFFF', maxW: w - 30 })
      K.circ(c, dir * 6, 0, 2.4)
      fill(c, 'rgba(0,0,0,0.35)')
      c.restore()
    })
    const te = s.still ? 1 : ease.back(seg(t, 0.15, 0.45), 2)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 0, -72, Math.max(0.001, te))
      const top = (): void => rrc(c, 0, -72, 104, 34, 8)
      cut(s, top, { w: 4 })
      top()
      fill(c, lg(c, 0, -89, 0, -55, '#FFF6E6', '#F1E2BE'))
      text(s, s.str('text', '去哪儿？'), 0, -71.5, { size: 18, font: F.hei, weight: 900, fill: INK, maxW: 90 })
      c.restore()
    }
  }
})

add({
  id: 'pk-travel-luggagetag',
  name: '行李牌',
  box: [170, 220],
  at: [0.8, 0.3],
  kw: '行李牌 目的地 TO 吊牌 行李 托运 去往',
  note: '皮质行李牌挂在带子上，像被碰了一下似的来回荡几下慢慢停住；牌面写着目的地，隔一会儿反一下光',
  params: [pText('text', '目的地', '冰岛'), pText('text2', '英文', 'ICELAND'), pText('text3', '姓名', 'MS. LI'), pColor('accent', '皮革色', '#B8642E')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', '#B8642E')
    const tt = Math.max(0, t - 0.25)
    const fu = s.still ? 1 : ease.out3(seg(t, 0, 0.3))
    const sw = s.still ? 0.06 : 0.55 * Math.exp(-1.5 * tt) * Math.cos(tt * TAU * 1.05) + 0.04 * Math.sin(t * 1.3)
    const py = -104
    c.save()
    c.globalAlpha *= fu
    c.translate(0, (1 - fu) * -40)
    K.rotAt(c, 0, py, sw)
    c.beginPath()
    c.moveTo(-10, py)
    c.bezierCurveTo(-24, py + 20, -12, py + 44, -4, py + 52)
    c.moveTo(10, py)
    c.bezierCurveTo(24, py + 20, 12, py + 44, 4, py + 52)
    stroke(c, shade(col, -0.35), 7)
    K.circ(c, 0, py, 9)
    stroke(c, K.chrome(c, py - 9, py + 9), 4)
    const card = (): void => rr(c, -54, -46, 108, 140, 16)
    cut(s, card, { w: 4.5 })
    card()
    fill(c, lg(c, -54, 0, 54, 0, shade(col, -0.15), shade(col, 0.15), shade(col, -0.2)))
    c.save()
    c.setLineDash([4, 3])
    rr(c, -47, -39, 94, 126, 11)
    stroke(c, rgba(CREAM, 0.7), 1.4)
    c.restore()
    rrc(c, 0, -32, 30, 10, 5)
    fill(c, shade(col, -0.55))
    rr(c, -40, -16, 80, 92, 6)
    fill(c, lg(c, 0, -16, 0, 76, '#FFFDF6', CREAM))
    text(s, 'TO', -30, -4, { size: 10, font: F.cond, weight: 700, fill: 'rgba(35,48,63,0.55)', align: 'left' })
    text(s, s.str('text', '冰岛'), 0, 22, { size: 30, font: F.hei, weight: 900, fill: INK, maxW: 70 })
    text(s, s.str('text2', 'ICELAND'), 0, 44, { size: 11, font: F.cond, weight: 700, fill: TEAL, sp: 2, maxW: 70 })
    K.pline(c, -30, 58, 60, 'rgba(35,48,63,0.2)', 1)
    text(s, s.str('text3', 'MS. LI'), 0, 67, { size: 9, font: F.cond, weight: 700, fill: 'rgba(35,48,63,0.6)', maxW: 60 })
    K.glint(s, card, s.still ? -1 : seg(s.ph(2.4, 0.3), 0, 0.4), 70, 12, 0.4)
    c.restore()
  }
})

add({
  id: 'pk-travel-cablecar',
  name: '坐缆车',
  box: [250, 190],
  at: [0.5, 0.28],
  kw: '缆车 索道 上山 爬山 景区 雪山 高空 风景',
  note: '斜拉的钢索上，红色缆车厢一路往右上爬，车厢随着走动轻轻前后晃；底下是层层远山；最后「坐缆车上山」',
  params: [pText('text', '文字', '坐缆车上山'), pColor('accent', '车厢色', '#E2343F')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', '#E2343F')
    const e = ease.out3(s.in(0.3))
    const A: Pt = [-124, 10]
    const B: Pt = [124, -76]
    c.save()
    c.globalAlpha *= e
    hills(c, -40, 92, 190, 80, '#5A8FA8', '#9CC3D3')
    hills(c, 70, 92, 160, 60, '#3F7A8F', '#7BAFC2')
    c.beginPath()
    c.moveTo(...A)
    c.lineTo(...B)
    stroke(c, '#2A2D34', 2.4)
    c.beginPath()
    c.moveTo(A[0], A[1] + 8)
    c.lineTo(B[0], B[1] + 8)
    stroke(c, 'rgba(42,45,52,0.5)', 1.4)
    c.restore()
    const u = s.still ? 0.55 : K.lerp(0.18, 0.72, ease.io2(seg(t, 0.2, 2.4)))
    const x = K.lerp(A[0], B[0], u)
    const y = K.lerp(A[1], B[1], u)
    const sw = s.still ? 0.04 : Math.sin(t * TAU * 0.9) * 0.08
    c.save()
    c.globalAlpha *= e
    c.translate(x, y)
    K.circ(c, -6, 0, 4)
    fill(c, '#3A3D45')
    K.circ(c, 6, -2, 4)
    fill(c, '#3A3D45')
    c.rotate(sw)
    rr(c, -2.5, 0, 5, 30, 2)
    fill(c, '#3A3D45')
    const cab = (): void => rr(c, -30, 28, 60, 52, 10)
    cut(s, cab, { w: 4 })
    cab()
    fill(c, lg(c, -30, 0, 30, 0, shade(col, -0.15), shade(col, 0.2), shade(col, -0.25)))
    rr(c, -24, 34, 48, 22, 5)
    fill(c, lg(c, 0, 34, 0, 56, '#CFEFFF', '#7CC1E8'))
    c.beginPath()
    c.moveTo(0, 34)
    c.lineTo(0, 56)
    stroke(c, rgba(INK, 0.5), 1.6)
    rr(c, -32, 26, 64, 6, 3)
    fill(c, '#3A3D45')
    rr(c, -26, 64, 52, 4, 2)
    fill(c, 'rgba(255,255,255,0.5)')
    c.restore()
    const te = s.still ? 1 : ease.back(seg(t, 0.6, 0.9), 2)
    if (te > 0) {
      c.save()
      K.scaleAt(c, -40, -66, Math.max(0.001, te))
      tag(s, s.str('text', '坐缆车上山'), -40, -66, 24, col, 170)
      c.restore()
    }
  }
})

add({
  id: 'pk-travel-snowglobe',
  name: '冬日雪景',
  box: [180, 220],
  at: [0.5, 0.28],
  kw: '雪景 雪 冬天 水晶球 下雪 圣诞 冰雪 滑雪',
  note: '水晶球先被摇两下，里面的雪花卷着飞起来再慢慢飘落；球里是红顶小木屋和两棵雪松，底座铭牌写「冬日雪景」',
  params: [pText('text', '铭牌', '冬日雪景'), pColor('accent', '屋顶色', '#D7263D')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const roof = s.col('accent', '#D7263D')
    const e = ease.back(s.in(0.35), 1.5)
    const shake = s.still ? 0 : Math.sin(t * TAU * 3) * 0.12 * (1 - seg(t, 0.2, 0.9))
    const cy = -22
    const R = 64
    c.save()
    K.scaleAt(c, 0, 70, Math.max(0.001, e))
    K.rotAt(c, 0, 70, shake)
    const base = (): void => {
      c.beginPath()
      c.moveTo(-50, cy + 52)
      c.lineTo(50, cy + 52)
      c.lineTo(62, cy + 96)
      c.lineTo(-62, cy + 96)
      c.closePath()
    }
    cut(s, base, { w: 4 })
    base()
    fill(c, lg(c, -62, 0, 62, 0, '#5A2E12', '#C98A4E', '#7A4219'))
    rrc(c, 0, cy + 76, 84, 22, 4)
    fill(c, K.gold(c, cy + 65, cy + 87))
    text(s, s.str('text', '冬日雪景'), 0, cy + 76.5, { size: 11.5, font: F.song, weight: 900, fill: '#4A2C0A', sp: 2, maxW: 74 })
    const ball = (): void => K.circ(c, 0, cy, R)
    c.save()
    ball()
    c.clip()
    c.fillStyle = lg(c, 0, cy - R, 0, cy + R, '#2B4A8A', '#5A86C8', '#BFD8F2')
    c.fillRect(-R, cy - R, R * 2, R * 2)
    K.ell(c, 0, cy + 44, 70, 22)
    fill(c, '#FFFFFF')
    for (const [x, h] of [
      [-34, 40],
      [32, 32]
    ]) {
      for (let k = 0; k < 3; k += 1) {
        K.poly(c, [x, cy + 30 - h + k * 10, x - 12 + k * -2, cy + 38 - h * 0.4 + k * 8, x + 12 + k * 2, cy + 38 - h * 0.4 + k * 8])
        fill(c, k === 0 ? '#2E7A4A' : '#1E5E38')
      }
      rr(c, x - 2.5, cy + 36, 5, 8, 1)
      fill(c, '#5A3A1E')
    }
    rr(c, -16, cy + 14, 32, 26, 2)
    fill(c, '#F1E2BE')
    K.poly(c, [-22, cy + 16, 0, cy - 4, 22, cy + 16])
    fill(c, roof)
    K.poly(c, [-22, cy + 16, 0, cy - 4, 22, cy + 16, 18, cy + 16, 0, cy, -18, cy + 16])
    fill(c, '#FFFFFF')
    rr(c, -5, cy + 26, 10, 14, 1)
    fill(c, '#7A4219')
    rr(c, 7, cy + 20, 7, 7, 1)
    fill(c, '#FFD27A')
    const swirl = s.still ? 0 : 1 - seg(t, 0.2, 1.4)
    for (let i = 0; i < 40; i += 1) {
      const life = 2.2 + K.rnd(i, 3) * 1.6
      const ph = s.still ? K.rnd(i, 4) : ((t / life + K.rnd(i, 4)) % 1)
      const x0 = (K.rnd(i, 5) - 0.5) * 2 * R
      const y0 = cy - R + ph * R * 2
      const a = t * 3 + i
      const x = x0 + Math.sin(ph * 6 + i) * 6 + Math.cos(a) * swirl * 30
      const y = y0 - Math.sin(a) * swirl * 30
      K.circ(c, x, y, 1.2 + K.rnd(i, 6) * 1.6)
      fill(c, 'rgba(255,255,255,0.92)')
    }
    c.restore()
    ball()
    stroke(c, 'rgba(255,255,255,0.75)', 2.4)
    c.beginPath()
    c.arc(0, cy, R - 8, PI * 1.1, PI * 1.45)
    stroke(c, 'rgba(255,255,255,0.7)', 5)
    K.circ(c, 22, cy - 34, 5)
    fill(c, 'rgba(255,255,255,0.6)')
    c.restore()
  }
})

add({
  id: 'pk-travel-holidaymode',
  name: '度假模式 ON',
  box: [230, 140],
  at: [0.5, 0.2],
  kw: '度假模式 开启 开关 放假 休假 假期 下班 关机',
  note: '大号开关：圆钮从左滑到右，轨道从灰变成青绿色，「OFF」变「ON」，两边蹦出太阳和椰子树小图标；上方「度假模式」',
  params: [pText('text', '文字', '度假模式'), pColor('accent', '开启色', TEAL)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', TEAL)
    const e = ease.back(s.in(0.35), 1.8)
    const u = s.still ? 1 : ease.back(seg(t, 0.55, 0.85), 1.6)
    const on = s.still || t >= 0.7
    const W = 150
    const H = 66
    const cy = 20
    c.save()
    K.scaleAt(c, 0, cy, Math.max(0.001, e))
    const track = (): void => rrc(c, 0, cy, W, H, H / 2)
    cut(s, track, { w: 4.5 })
    track()
    fill(c, K.mix('#8C929C', col, c01(u)))
    K.rim(s, track, 'rgba(0,0,0,0.3)', 3, 6)
    text(s, on ? 'ON' : 'OFF', on ? -30 : 30, cy + 1, { size: 24, font: F.cond, weight: 700, fill: '#FFFFFF' })
    const kx = K.lerp(-W / 2 + H / 2, W / 2 - H / 2, K.clamp(u, 0, 1.1))
    const knob = (): void => K.circ(c, kx, cy, H / 2 - 6)
    drop(s, 0.35, 8, 3)
    knob()
    fill(c, K.rg(c, kx - 8, cy - 8, 2, H / 2, '#FFFFFF', '#E9ECF1'))
    noShadow(c)
    c.restore()
    if (on) {
      const pe = s.still ? 1 : ease.back(seg(t, 0.75, 1.05), 2.4)
      c.save()
      K.scaleAt(c, -96, -26, Math.max(0.001, pe))
      K.circ(c, -96, -26, 13)
      fill(c, '#FFC21A')
      c.strokeStyle = '#FFC21A'
      c.lineWidth = 3
      c.beginPath()
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * TAU
        c.moveTo(-96 + Math.cos(a) * 17, -26 + Math.sin(a) * 17)
        c.lineTo(-96 + Math.cos(a) * 22, -26 + Math.sin(a) * 22)
      }
      c.stroke()
      c.restore()
      c.save()
      K.scaleAt(c, 98, -24, Math.max(0.001, pe))
      c.translate(98, -14)
      c.beginPath()
      c.moveTo(-2, 0)
      c.quadraticCurveTo(0, -14, 6, -24)
      stroke(c, '#8A5A2B', 3.4)
      c.translate(6, -24)
      for (let i = 0; i < 5; i += 1) {
        c.save()
        c.rotate(-PI + (i / 4) * PI)
        c.beginPath()
        c.moveTo(0, 0)
        c.quadraticCurveTo(8, -6, 16, 2)
        c.quadraticCurveTo(8, -1, 0, 0)
        fill(c, '#2E9B55')
        c.restore()
      }
      c.restore()
      if (!s.still) K.sparks(s, { n: 10, y: cy, t0: 0.72, dur: 0.6, r0: 60, r1: 100, size: 3, colors: [col, '#FFD23A', '#FFFFFF'], kind: 'star', seed: 13 })
    }
    const te = s.still ? 1 : ease.back(seg(t, 0.15, 0.45), 2)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 0, -40, Math.max(0.001, te))
      tag(s, s.str('text', '度假模式'), 0, -40, 28, col)
      c.restore()
    }
  }
})

add({
  id: 'pk-travel-itinerary',
  name: '三日行程',
  box: [200, 220],
  at: [0.24, 0.32],
  kw: '行程 路线 日程 第一天 Day 安排 攻略 几日游',
  note: '一条蜿蜒的虚线路线往下画，经过三个站点：每到一站定位圈亮起、右边滑出「Day 1 · 地点」卡片',
  params: [pText('text', '第一站', '鼓浪屿'), pText('text2', '第二站', '土楼'), pText('text3', '第三站', '武夷山'), pColor('accent', '路线色', ORANGE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', ORANGE)
    const stops: Pt[] = [
      [-56, -78],
      [-30, 0],
      [-62, 78]
    ]
    const route: Pt[] = [...K.bez(stops[0], [-10, -56], [10, -24], stops[1], 20), ...K.bez(stops[1], [-70, 24], [-90, 50], stops[2], 20).slice(1)]
    const u = s.still ? 1 : ease.io2(seg(t, 0.2, 1.5))
    const names = [s.str('text', '鼓浪屿'), s.str('text2', '土楼'), s.str('text3', '武夷山')]
    c.save()
    c.setLineDash([5, 5])
    K.trim(c, route, u)
    stroke(c, '#FFFFFF', 6)
    K.trim(c, route, u)
    stroke(c, col, 3)
    c.restore()
    stops.forEach(([x, y], i) => {
      const reach = i / 2
      const lit = s.still || u >= reach - 0.001
      const pop = s.still ? 1 : ease.back(seg(u, reach, Math.min(1, reach + 0.12)) || (lit ? 1 : 0), 2.4)
      c.save()
      K.scaleAt(c, x, y, lit ? Math.max(0.6, pop) : 0.6)
      drop(s, 0.35, 6, 3)
      K.circ(c, x, y, 14)
      fill(c, lit ? col : 'rgba(255,255,255,0.35)')
      noShadow(c)
      K.circ(c, x, y, 14)
      stroke(c, '#FFFFFF', 3)
      text(s, String(i + 1), x, y + 0.5, { size: 13, font: F.cond, weight: 700, fill: '#FFFFFF' })
      c.restore()
      const ce = s.still ? 1 : ease.out3(seg(t, 0.2 + reach * 1.3, 0.5 + reach * 1.3))
      if (ce > 0) {
        c.save()
        c.globalAlpha *= ce
        c.translate((1 - ce) * 24, 0)
        const card = (): void => rr(c, x + 22, y - 22, 122, 44, 12)
        drop(s, 0.35, 8, 3)
        card()
        fill(c, lg(c, 0, y - 22, 0, y + 22, '#FFFFFF', CREAM))
        noShadow(c)
        text(s, `DAY ${i + 1}`, x + 34, y - 9, { size: 10, font: F.cond, weight: 700, fill: col, align: 'left', sp: 1.5 })
        text(s, names[i], x + 34, y + 8, { size: 17, font: F.hei, weight: 900, fill: INK, align: 'left', maxW: 100 })
        c.restore()
      }
    })
  }
})

add({
  id: 'pk-travel-departure',
  name: '距离出发',
  box: [180, 200],
  at: [0.8, 0.28],
  kw: '倒计时 出发 还有几天 期待 旅行倒计时 放假倒计时 天数',
  note: '圆环一圈圈蓄满，小飞机绕着圆环飞；中间的天数一格格往下数，停在你设的天数上；下方「距离出发」',
  params: [pText('num', '天数', '3'), pText('text', '标签', '距离出发'), pText('text2', '单位', '天'), pColor('accent', '圆环色', TEAL)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', TEAL)
    const e = ease.back(s.in(0.4), 1.6)
    const raw = s.str('num', '3')
    const n0 = Number.parseInt(raw, 10)
    const u = s.still ? 1 : ease.out2(seg(t, 0.3, 1.5))
    const shown = Number.isFinite(n0) ? String(Math.round(n0 + (1 - u) * 6)) : raw
    const cy = -14
    const R = 62
    c.save()
    K.scaleAt(c, 0, cy, Math.max(0.001, e))
    const disc = (): void => K.circ(c, 0, cy, R + 10)
    cut(s, disc, { w: 4.5 })
    disc()
    fill(c, K.rg(c, -16, cy - 18, 4, R + 10, '#FFFFFF', CREAM, '#EAD9B6'))
    c.beginPath()
    c.arc(0, cy, R - 4, 0, TAU)
    stroke(c, 'rgba(35,48,63,0.1)', 9)
    c.beginPath()
    c.arc(0, cy, R - 4, -PI / 2, -PI / 2 + TAU * u)
    stroke(c, col, 9)
    const a = -PI / 2 + TAU * u
    c.save()
    c.translate(Math.cos(a) * (R - 4), cy + Math.sin(a) * (R - 4))
    c.rotate(a + PI / 2)
    c.scale(0.55, 0.55)
    K.circ(c, 0, 0, 24)
    fill(c, '#FFFFFF')
    plane(c, ORANGE)
    c.restore()
    const pop = s.still ? 0 : 1 - c01(((t - 0.3) % 0.2) / 0.2)
    c.save()
    K.scaleAt(c, 0, cy, 1 + (u < 1 ? pop * 0.06 : 0))
    text(s, shown, -6, cy + 4, { size: 54, font: F.cond, weight: 700, fill: INK, maxW: 80 })
    c.restore()
    text(s, s.str('text2', '天'), 30, cy + 18, { size: 14, font: F.hei, weight: 900, fill: 'rgba(35,48,63,0.6)' })
    c.restore()
    const te = s.still ? 1 : ease.back(seg(t, 0.2, 0.5), 2)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 0, 80, Math.max(0.001, te))
      tag(s, s.str('text', '距离出发'), 0, 80, 26, ORANGE)
      c.restore()
    }
  }
})

// ── 静态 ─────────────────────────────────────────────────────────────

add({
  id: 'pk-travel-badge',
  name: '探险徽章',
  still: true,
  box: [170, 170],
  at: [0.8, 0.16],
  kw: '徽章 探险 冒险 户外 ADVENTURE 复古 山 远方',
  note: '复古圆形户外徽章：中间是夕阳和雪山，外环一圈「ADVENTURE AWAITS」，底下「EST. 2026」',
  params: [pText('text', '外环上', 'ADVENTURE AWAITS'), pText('text2', '外环下', 'EST. 2026')],
  draw: (s) => {
    const c = s.c
    const R = 76
    const disc = (): void => K.circ(c, 0, 0, R)
    cut(s, disc, { w: 4.5 })
    disc()
    fill(c, NAVY)
    K.circ(c, 0, 0, R - 5)
    stroke(c, CREAM, 2)
    K.arcText(s, s.str('text', 'ADVENTURE AWAITS'), 0, 0, R - 15, -PI / 2, { size: 12, font: F.black, weight: 900, fill: CREAM }, 1.18)
    K.arcText(s, s.str('text2', 'EST. 2026'), 0, 0, R - 15, PI / 2, { size: 11, font: F.cond, weight: 700, fill: ORANGE }, 1.3, -1)
    for (const a of [PI * 0.06, PI * 0.94]) {
      K.star(c, Math.cos(a) * (R - 15), Math.sin(a) * (R - 15), 4.5, 1.8)
      fill(c, ORANGE)
    }
    const inner = (): void => K.circ(c, 0, 0, R - 27)
    c.save()
    inner()
    c.clip()
    c.fillStyle = lg(c, 0, -50, 0, 50, '#FF9A5A', '#FFC98A', '#FFE7C0')
    c.fillRect(-60, -60, 120, 120)
    c.strokeStyle = 'rgba(255,255,255,0.4)'
    c.lineWidth = 2
    for (let i = 0; i < 4; i += 1) {
      c.beginPath()
      c.moveTo(-50, 2 - i * 7)
      c.lineTo(50, 2 - i * 7)
      c.stroke()
    }
    K.circ(c, 0, 4, 22)
    fill(c, '#FFF3D0')
    K.poly(c, [-60, 50, -22, -6, -6, 12, 16, -22, 60, 50])
    fill(c, TEAL)
    K.poly(c, [-22, -6, -14, 6, -18, 4, -26, 0])
    fill(c, CREAM)
    K.poly(c, [16, -22, 26, -6, 20, -8, 12, -14])
    fill(c, CREAM)
    K.poly(c, [-60, 50, -30, 26, 0, 40, 30, 22, 60, 50])
    fill(c, '#0B6E70')
    c.restore()
    inner()
    stroke(c, CREAM, 2.4)
  }
})

add({
  id: 'pk-travel-stamp',
  name: '纪念邮票',
  still: true,
  box: [140, 170],
  at: [0.82, 0.24],
  kw: '邮票 纪念 明信片 邮寄 复古 塔 风景 收藏',
  note: '齿孔边的纪念邮票：画面是夕阳下的宝塔和远山，上面「中国邮政」、右下面值，边上压一个波浪邮戳',
  params: [pText('text', '上方字', '中国邮政'), pText('text2', '面值', '1.20元'), pColor('accent', '画面主色', ORANGE)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', ORANGE)
    c.rotate(K.rad(5))
    const W = 116
    const H = 146
    const perf = (): void => {
      c.beginPath()
      c.rect(-W / 2, -H / 2, W, H)
      const r = 4.2
      for (let x = -W / 2 + 7; x < W / 2 - 3; x += 11) {
        c.moveTo(x + r, -H / 2)
        c.arc(x, -H / 2, r, 0, TAU)
        c.moveTo(x + r, H / 2)
        c.arc(x, H / 2, r, 0, TAU)
      }
      for (let y = -H / 2 + 7; y < H / 2 - 3; y += 11) {
        c.moveTo(-W / 2 + r, y)
        c.arc(-W / 2, y, r, 0, TAU)
        c.moveTo(W / 2 + r, y)
        c.arc(W / 2, y, r, 0, TAU)
      }
    }
    c.save()
    K.drop(s, 0.4, 10, 5)
    perf()
    c.fillStyle = '#FFFFFF'
    c.fill('evenodd')
    c.restore()
    rr(c, -W / 2 + 9, -H / 2 + 9, W - 18, H - 18, 1)
    fill(c, lg(c, 0, -H / 2, 0, H / 2, shade(col, 0.2), '#FFD9A0'))
    c.save()
    rr(c, -W / 2 + 9, -H / 2 + 9, W - 18, H - 18, 1)
    c.clip()
    K.circ(c, 18, -6, 22)
    fill(c, '#FFF3D0')
    K.poly(c, [-60, 70, -30, 10, -10, 30, 20, 0, 60, 70])
    fill(c, rgba(TEAL, 0.7))
    c.save()
    c.translate(-14, 40)
    for (let i = 0; i < 5; i += 1) {
      const w = 26 - i * 4
      const y = -i * 14
      rr(c, -w / 2 + 3, y - 10, w - 6, 10, 1)
      fill(c, '#5A2E1E')
      K.poly(c, [-w / 2 - 4, y - 10, w / 2 + 4, y - 10, w / 2 - 2, y - 15, -w / 2 + 2, y - 15])
      fill(c, '#2A1A14')
    }
    c.beginPath()
    c.moveTo(0, -74)
    c.lineTo(0, -86)
    stroke(c, '#2A1A14', 2)
    c.restore()
    K.poly(c, [-60, 70, -20, 50, 20, 60, 60, 46, 60, 70])
    fill(c, '#0B6E70')
    c.restore()
    text(s, s.str('text', '中国邮政'), -W / 2 + 16, -H / 2 + 20, { size: 11, font: F.song, weight: 900, fill: '#FFFFFF', align: 'left', st: [[rgba(INK, 0.6), 3]], maxW: 70 })
    text(s, s.str('text2', '1.20元'), W / 2 - 14, H / 2 - 18, { size: 13, font: F.cond, weight: 700, fill: '#FFFFFF', align: 'right', st: [[rgba(INK, 0.6), 3]], maxW: 60 })
    c.save()
    c.globalAlpha *= 0.55
    K.circ(c, 40, -44, 24)
    stroke(c, INK, 1.6)
    c.strokeStyle = INK
    c.lineWidth = 1.4
    for (let i = 0; i < 4; i += 1) {
      c.beginPath()
      for (let x = -10; x <= 86; x += 3) {
        const y = -56 + i * 7 + Math.sin(x * 0.3) * 2
        if (x === -10) c.moveTo(x, y)
        else c.lineTo(x, y)
      }
      c.stroke()
    }
    c.restore()
  }
})

add({
  id: 'pk-travel-bonvoyage',
  name: '一路顺风',
  still: true,
  box: [210, 130],
  at: [0.5, 0.2],
  kw: '一路顺风 旅途愉快 bon voyage 行李贴 复古 祝福 出行',
  note: '复古椭圆行李贴：橘色外圈白边、中间青绿条纹底，「BON VOYAGE」配「一路顺风」',
  params: [pText('text', '英文', 'BON VOYAGE'), pText('text2', '中文', '一路顺风')],
  draw: (s) => {
    const c = s.c
    c.rotate(K.rad(-6))
    const oval = (): void => K.ell(c, 0, 0, 100, 58)
    cut(s, oval, { w: 5 })
    oval()
    fill(c, lg(c, 0, -58, 0, 58, '#FF9A5A', ORANGE, '#E2582A'))
    K.ell(c, 0, 0, 88, 47)
    fill(c, CREAM)
    c.save()
    K.ell(c, 0, 0, 82, 41)
    c.clip()
    for (let i = -6; i < 7; i += 1) {
      c.fillStyle = i % 2 ? TEAL : shade(TEAL, -0.15)
      c.fillRect(-90, i * 7 - 3.5, 180, 7)
    }
    c.restore()
    rrc(c, 0, -2, 176, 34, 6)
    fill(c, NAVY)
    text(s, s.str('text', 'BON VOYAGE'), 0, -2, { size: 22, font: F.serif, weight: 700, fill: CREAM, italic: true, sp: 1.5, maxW: 160 })
    rrc(c, 0, 30, 78, 20, 10)
    fill(c, CREAM)
    text(s, s.str('text2', '一路顺风'), 0, 30.5, { size: 12, font: F.hei, weight: 900, fill: ORANGE, sp: 2, maxW: 70 })
    K.star(c, -60, -28, 5, 2)
    fill(c, CREAM)
    K.star(c, 60, -28, 5, 2)
    fill(c, CREAM)
  }
})

add({
  id: 'pk-travel-coords',
  name: '经纬度坐标',
  still: true,
  box: [230, 80],
  at: [0.5, 0.86],
  kw: '坐标 经纬度 定位 地点 位置 极简 地名 GPS',
  note: '极简地点标签：左边定位小针，地名加经纬度两行，放在画面底部当地点字幕',
  params: [pText('text', '地名', '北京 · 故宫'), pText('text2', '坐标', 'N 39°54′  E 116°23′')],
  draw: (s) => {
    const c = s.c
    const card = (): void => rr(c, -112, -32, 224, 64, 32)
    drop(s, 0.4, 12, 5)
    card()
    fill(c, 'rgba(18,22,30,0.82)')
    noShadow(c)
    card()
    stroke(c, 'rgba(255,255,255,0.18)', 1.2)
    K.circ(c, -82, 0, 22)
    fill(c, lg(c, 0, -22, 0, 22, '#FF9A5A', ORANGE))
    K.pin(c, -82, -4, 9)
    fill(c, '#FFFFFF')
    K.circ(c, -82, -4, 3.4)
    fill(c, ORANGE)
    text(s, s.str('text', '北京 · 故宫'), -50, -9, { size: 17, font: F.hei, weight: 900, fill: '#FFFFFF', align: 'left', maxW: 150 })
    text(s, s.str('text2', 'N 39°54′  E 116°23′'), -50, 13, { size: 11, font: F.mono, weight: 700, fill: '#9FD8DA', align: 'left', maxW: 150 })
  }
})

add({
  id: 'pk-travel-g318',
  name: 'G318 国道',
  still: true,
  box: [160, 190],
  at: [0.8, 0.26],
  kw: '318 国道 川藏线 公路 自驾 骑行 路牌 此生必驾',
  note: '红色国道盾形路牌「G318」，下面绿色路牌「此生必驾」；编号和下面的字都能改',
  params: [pText('num', '编号', 'G318'), pText('text', '路牌字', '此生必驾')],
  draw: (s) => {
    const c = s.c
    const cy = -26
    const sh = (): void => {
      c.beginPath()
      c.moveTo(-56, cy - 50)
      c.quadraticCurveTo(0, cy - 62, 56, cy - 50)
      c.lineTo(56, cy + 10)
      c.quadraticCurveTo(52, cy + 50, 0, cy + 64)
      c.quadraticCurveTo(-52, cy + 50, -56, cy + 10)
      c.closePath()
    }
    cut(s, sh, { w: 5 })
    sh()
    fill(c, lg(c, 0, cy - 60, 0, cy + 64, '#E8414F', '#C81E2E'))
    c.save()
    c.translate(0, cy)
    c.scale(0.86, 0.86)
    c.translate(0, -cy)
    sh()
    stroke(c, '#FFFFFF', 3)
    c.restore()
    text(s, '国道', 0, cy - 26, { size: 13, font: F.hei, weight: 900, fill: '#FFFFFF', sp: 4 })
    text(s, s.str('num', 'G318'), 0, cy + 6, { size: 36, font: F.cond, weight: 700, fill: '#FFFFFF', maxW: 92 })
    const sign = (): void => rrc(c, 0, 66, 132, 40, 6)
    cut(s, sign, { w: 4 })
    sign()
    fill(c, lg(c, 0, 46, 0, 86, '#1F9A5A', '#137A44'))
    rrc(c, 0, 66, 122, 30, 3)
    stroke(c, '#FFFFFF', 1.6)
    text(s, s.str('text', '此生必驾'), 0, 66.5, { size: 19, font: F.hei, weight: 900, fill: '#FFFFFF', sp: 4, maxW: 110 })
  }
})

add({
  id: 'pk-travel-airplanemode',
  name: '飞行模式',
  still: true,
  box: [150, 170],
  at: [0.8, 0.2],
  kw: '飞行模式 飞机 离线 断网 出发 手机 关机 起飞',
  note: '手机设置里那种圆角方形图标，橘色底白飞机，下面一个已打开的小开关和「飞行模式」',
  params: [pText('text', '文字', '飞行模式')],
  draw: (s) => {
    const c = s.c
    const icon = (): void => rrc(c, 0, -22, 108, 108, 28)
    cut(s, icon, { w: 5 })
    icon()
    fill(c, lg(c, -54, -76, 54, 32, '#FFB25A', ORANGE, '#E2582A'))
    K.gloss(s, icon, -76, -30, 0.3)
    c.save()
    c.translate(0, -22)
    c.rotate(-PI / 4)
    c.scale(1.9, 1.9)
    plane(c, '#FFFFFF')
    c.restore()
    const sw = (): void => rrc(c, -30, 60, 52, 28, 14)
    drop(s, 0.35, 6, 2)
    sw()
    fill(c, '#34C759')
    noShadow(c)
    K.circ(c, -10, 60, 11.5)
    fill(c, '#FFFFFF')
    text(s, s.str('text', '飞行模式'), 34, 60, { size: 15, font: F.hei, weight: 900, fill: '#FFFFFF', st: [[INK, 5]], maxW: 76 })
  }
})

add({
  id: 'pk-travel-passportcover',
  name: '护照',
  still: true,
  box: [140, 190],
  at: [0.2, 0.28],
  kw: '护照 出国 签证 证件 PASSPORT 出境 留学',
  note: '藏青色护照封面：烫金的「护照 PASSPORT」和圆形徽记，侧面露出一点内页，夹着一张登机牌',
  params: [pText('text', '中文', '护 照'), pText('text2', '英文', 'PASSPORT'), pColor('accent', '封面色', '#1E3A6E')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#1E3A6E')
    c.rotate(K.rad(-6))
    c.save()
    c.translate(30, -60)
    c.rotate(0.35)
    rr(c, -22, -30, 44, 70, 4)
    drop(s, 0.3, 6, 3)
    fill(c, '#FFFFFF')
    noShadow(c)
    rr(c, -22, -30, 44, 14, 4)
    fill(c, TEAL)
    c.restore()
    drop(s, 0.42, 14, 7)
    rr(c, -54, -76, 112, 156, 8)
    fill(c, '#EDE4CC')
    noShadow(c)
    const cover = (): void => rr(c, -58, -78, 112, 156, 8)
    cover()
    fill(c, lg(c, -58, -78, 54, 78, shade(col, 0.15), col, shade(col, -0.3)))
    c.save()
    cover()
    c.clip()
    c.fillStyle = 'rgba(255,255,255,0.04)'
    for (let i = 0; i < 40; i += 1) c.fillRect(-58 + K.rnd(i, 3) * 112, -78 + K.rnd(i, 4) * 156, 2, 2)
    c.restore()
    const G = K.gold(c, -70, 70)
    text(s, s.str('text', '护 照'), -2, -50, { size: 18, font: F.song, weight: 900, fill: G, sp: 4 })
    K.circ(c, -2, -4, 26)
    stroke(c, G, 2.4)
    K.circ(c, -2, -4, 20)
    stroke(c, G, 1)
    K.softStar(c, -2, -4, 12, 5, 5)
    fill(c, G)
    text(s, s.str('text2', 'PASSPORT'), -2, 40, { size: 13, font: F.serif, weight: 700, fill: G, sp: 2.5, maxW: 96 })
    rr(c, -24, 58, 44, 12, 2)
    stroke(c, G, 1.2)
    K.circ(c, -2, 64, 3)
    fill(c, G)
  }
})

add({
  id: 'pk-travel-lazy',
  name: '躺平度假',
  still: true,
  box: [220, 180],
  at: [0.5, 0.3],
  kw: '躺平 度假 沙滩椅 遮阳伞 休息 放空 摆烂 假期',
  note: '条纹遮阳伞下一张沙滩躺椅，旁边插着吸管的椰子；底下手写感的「躺平度假」',
  params: [pText('text', '文字', '躺平度假'), pColor('accent', '伞的颜色', '#E2343F')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#E2343F')
    const sand = (): void => K.ell(c, 0, 44, 100, 18)
    cut(s, sand, { w: 4 })
    sand()
    fill(c, lg(c, 0, 26, 0, 62, '#FFE7B0', '#F2C978'))
    c.beginPath()
    c.moveTo(-36, 44)
    c.lineTo(-20, -60)
    stroke(c, '#6B4A2A', 4)
    c.save()
    c.translate(-20, -60)
    c.rotate(0.2)
    const um = (): void => {
      c.beginPath()
      c.moveTo(-74, 10)
      c.quadraticCurveTo(0, -60, 74, 10)
      for (let i = 4; i >= 0; i -= 1) c.quadraticCurveTo(-74 + (i + 0.5) * 29.6, 0, -74 + i * 29.6, 10)
      c.closePath()
    }
    cut(s, um, { w: 4 })
    c.save()
    um()
    c.clip()
    for (let i = 0; i < 5; i += 1) {
      c.beginPath()
      c.moveTo(0, -38)
      c.lineTo(-74 + i * 29.6, 14)
      c.lineTo(-74 + (i + 1) * 29.6, 14)
      c.closePath()
      fill(c, i % 2 ? '#FFFFFF' : col)
    }
    c.restore()
    c.restore()
    c.save()
    c.translate(20, 26)
    c.strokeStyle = '#7A4A22'
    c.lineWidth = 3.4
    c.beginPath()
    c.moveTo(-36, 18)
    c.lineTo(-24, 0)
    c.lineTo(30, 0)
    c.lineTo(48, -28)
    c.moveTo(-10, 0)
    c.lineTo(-18, 18)
    c.moveTo(20, 0)
    c.lineTo(28, 18)
    c.stroke()
    K.poly(c, [-28, -2, 30, -2, 48, -30, 42, -32, 26, -8, -26, -8])
    fill(c, TEAL)
    for (let i = 0; i < 4; i += 1) {
      c.beginPath()
      c.moveTo(-20 + i * 14, -8)
      c.lineTo(-20 + i * 14, -2)
      stroke(c, CREAM, 3)
    }
    c.restore()
    c.save()
    c.translate(84, 28)
    K.circ(c, 0, 0, 16)
    fill(c, K.rg(c, -4, -4, 2, 17, '#8A5A2B', '#5A3A1E'))
    K.ell(c, 0, -6, 11, 5)
    fill(c, '#F6EBD8')
    c.beginPath()
    c.moveTo(2, -6)
    c.lineTo(12, -30)
    stroke(c, '#FF5FA2', 3)
    c.restore()
    text(s, s.str('text', '躺平度假'), 0, 76, { size: 28, font: F.kai, weight: 700, fill: '#FFFFFF', st: [[INK, 7], [ORANGE, 3.5]], sh: ['rgba(0,0,0,0.3)', 6, 3], maxW: 180 })
  }
})

add({
  id: 'pk-travel-trainticket',
  name: '火车票',
  still: true,
  box: [240, 140],
  at: [0.5, 0.3],
  kw: '火车票 车票 高铁票 动车 春运 回家 出发 车次',
  note: '浅蓝底纹的火车票：始发站 → 车次 → 终点站、日期、车厢座位和票价，右下角二维码；全部文字都能改',
  params: [pText('text', '出发站', '北京南'), pText('text2', '到达站', '上海虹桥'), pText('num', '车次', 'G1'), pText('text3', '座位', '05车12A号'), pText('text4', '票价', '¥553.0')],
  draw: (s) => {
    const c = s.c
    c.rotate(K.rad(-3))
    const W = 228
    const H = 126
    const card = (): void => rrc(c, 0, 0, W, H, 8)
    cut(s, card, { w: 4.5 })
    card()
    fill(c, lg(c, 0, -H / 2, 0, H / 2, '#D9EEFA', '#B8DDF2'))
    c.save()
    card()
    c.clip()
    c.strokeStyle = 'rgba(30,110,170,0.12)'
    c.lineWidth = 1
    for (let i = 0; i < 12; i += 1) {
      c.beginPath()
      for (let x = -W / 2; x <= W / 2; x += 4) {
        const y = -H / 2 + i * 12 + Math.sin(x * 0.08 + i) * 3
        if (x === -W / 2) c.moveTo(x, y)
        else c.lineTo(x, y)
      }
      c.stroke()
    }
    c.restore()
    text(s, 'E 0 1 2 3 4 5 6', -W / 2 + 12, -H / 2 + 12, { size: 8, font: F.mono, weight: 700, fill: '#D7263D', align: 'left' })
    text(s, s.str('text', '北京南'), -62, -26, { size: 20, font: F.hei, weight: 900, fill: INK, maxW: 80 })
    text(s, s.str('text2', '上海虹桥'), 62, -26, { size: 20, font: F.hei, weight: 900, fill: INK, maxW: 80 })
    text(s, s.str('num', 'G1'), 0, -32, { size: 15, font: F.cond, weight: 700, fill: INK, maxW: 50 })
    c.beginPath()
    c.moveTo(-18, -20)
    c.lineTo(18, -20)
    c.lineTo(12, -24)
    stroke(c, INK, 1.6)
    text(s, '2026年10月01日 08:00开', -W / 2 + 14, 2, { size: 10, font: F.hei, weight: 700, fill: INK, align: 'left' })
    text(s, s.str('text3', '05车12A号'), 30, 2, { size: 11, font: F.hei, weight: 900, fill: INK, align: 'left', maxW: 80 })
    text(s, s.str('text4', '¥553.0'), -W / 2 + 14, 22, { size: 12, font: F.cond, weight: 700, fill: INK, align: 'left' })
    text(s, '二等座', -40, 22, { size: 10, font: F.hei, weight: 700, fill: INK, align: 'left' })
    text(s, '仅供报销使用', -W / 2 + 14, 42, { size: 8, font: F.hei, weight: 600, fill: 'rgba(35,48,63,0.55)', align: 'left' })
    const qx = W / 2 - 46
    const qy = 10
    rr(c, qx, qy, 36, 36, 2)
    fill(c, '#FFFFFF')
    for (let i = 0; i < 49; i += 1) {
      if (K.rnd(i, 11) > 0.5) continue
      c.fillStyle = INK
      c.fillRect(qx + 3 + (i % 7) * 4.3, qy + 3 + Math.floor(i / 7) * 4.3, 4, 4)
    }
    for (const [dx, dy] of [
      [0, 0],
      [22, 0],
      [0, 22]
    ]) {
      rr(c, qx + 3 + dx, qy + 3 + dy, 10, 10, 1)
      stroke(c, INK, 2)
    }
  }
})

add({
  id: 'pk-travel-mustgo',
  name: '必打卡',
  still: true,
  box: [170, 190],
  at: [0.8, 0.26],
  kw: '必打卡 必去 推荐 景点 网红 打卡点 种草 宝藏地',
  note: '花边圆章 + 两条飘带：中间一台复古相机，下面「必打卡」，顶上一颗小星',
  params: [pText('text', '文字', '必打卡'), pColor('accent', '主色', ORANGE)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', ORANGE)
    const cy = -16
    for (const d of [-1, 1]) {
      c.save()
      c.translate(d * 22, cy + 46)
      c.rotate(d * 0.3)
      drop(s, 0.35, 8, 4)
      K.poly(c, [-14, 0, 14, 0, 14, 54, 0, 44, -14, 54])
      fill(c, lg(c, -14, 0, 14, 0, shade(TEAL, 0.15), TEAL, shade(TEAL, -0.25)))
      noShadow(c)
      c.restore()
    }
    const seal = (): void => K.scallop(c, 0, cy, 66, 22, 0.07)
    cut(s, seal, { w: 4.5 })
    seal()
    fill(c, K.rg(c, -16, cy - 20, 4, 70, shade(col, 0.35), col, shade(col, -0.25)))
    K.circ(c, 0, cy, 52)
    stroke(c, rgba(CREAM, 0.85), 2)
    c.save()
    c.translate(0, cy - 8)
    rr(c, -30, -16, 60, 38, 8)
    fill(c, NAVY)
    rr(c, -14, -24, 22, 10, 3)
    fill(c, NAVY)
    K.circ(c, 0, 3, 14)
    fill(c, CREAM)
    K.circ(c, 0, 3, 9)
    fill(c, K.rg(c, -3, 0, 1, 10, '#6FB8E8', '#1E3A6E'))
    K.circ(c, -3, 0, 2.6)
    fill(c, 'rgba(255,255,255,0.8)')
    rr(c, 18, -12, 8, 5, 2)
    fill(c, '#FFD23A')
    c.restore()
    text(s, s.str('text', '必打卡'), 0, cy + 32, { size: 20, font: F.hei, weight: 900, fill: '#FFFFFF', st: [[shade(col, -0.45), 5]], sp: 2, maxW: 90 })
    K.star(c, 0, cy - 76, 9, 3.8)
    fill(c, '#FFD23A')
  }
})
