/**
 * 新闻：资讯 / 热点解读 / 时事口播视频的小物件与信息标签。
 * 中性虚构样式，不使用真实媒体台标；坐标与时间约定见 kit.ts。
 */

import type { StickerAssetDef } from '../stickers'
import {
  F,
  PI,
  TAU,
  bubble,
  burst,
  c01,
  circ,
  cloud,
  cut,
  drop,
  ease,
  fill,
  glint,
  glow,
  gloss,
  lerp,
  lg,
  noShadow,
  pColor,
  pText,
  pack,
  pin,
  poly,
  popScale,
  rad,
  rg,
  rgba,
  rr,
  rrc,
  scaleAt,
  seg,
  shade,
  sparks,
  stroke,
  text,
  twinkle,
  type PackSpec,
  type S
} from './kit'
import * as K from './kit'

export const NEWS_STICKERS: StickerAssetDef[] = []
const add = (spec: Omit<PackSpec, 'cat'>): void => {
  NEWS_STICKERS.push(pack({ ...spec, cat: 'news' }))
}

const RED = '#E51E2A'
const BLUE = '#1764FF'
const NAVY = '#102447'
const INK = '#172033'
const PAPER = '#FFF8E8'
const GOLD = '#FFD24D'
const CYAN = '#40D8FF'
const GREEN = '#22B46B'

function enter(s: S, dur = 0.42, delay = 0, from = 0.35): number {
  return popScale(ease.out3(s.in(dur, delay)), from, 1.9)
}

function panel(s: S, x: number, y: number, w: number, h: number, r: number, col: string, edge = '#FFFFFF'): void {
  const c = s.c
  const path = (): void => rr(c, x - w / 2, y - h / 2, w, h, r)
  drop(s, 0.36, 10, 4)
  path()
  fill(c, lg(c, x, y - h / 2, x, y + h / 2, shade(col, 0.28), col, shade(col, -0.28)))
  noShadow(c)
  gloss(s, path, y - h / 2, y + h / 2, 0.28)
  path()
  stroke(c, edge, 2.2)
}

function whiteText(s: S, str: string, x: number, y: number, size: number, maxW: number): void {
  text(s, str, x, y, { size, weight: 900, fill: '#FFFFFF', st: [[rgba(INK, 0.82), 4]], sh: ['rgba(0,0,0,0.28)', 5, 2], maxW })
}

function smallLines(s: S, x: number, y: number, widths: number[], col = 'rgba(23,32,51,0.2)'): void {
  const c = s.c
  widths.forEach((w, i) => {
    rr(c, x, y + i * 10, w, 3.2, 1.6)
    fill(c, col)
  })
}

function lightning(c: CanvasRenderingContext2D, x: number, y: number, k = 1): void {
  poly(c, [x + 4 * k, y - 38 * k, x - 24 * k, y + 5 * k, x - 5 * k, y + 4 * k, x - 13 * k, y + 38 * k, x + 25 * k, y - 9 * k, x + 4 * k, y - 7 * k])
}

function flame(c: CanvasRenderingContext2D, x: number, y: number, k = 1): void {
  c.beginPath()
  c.moveTo(x, y - 48 * k)
  c.bezierCurveTo(x + 30 * k, y - 22 * k, x + 15 * k, y - 3 * k, x + 34 * k, y + 22 * k)
  c.bezierCurveTo(x + 20 * k, y + 50 * k, x - 23 * k, y + 49 * k, x - 36 * k, y + 19 * k)
  c.bezierCurveTo(x - 43 * k, y - 4 * k, x - 13 * k, y - 16 * k, x, y - 48 * k)
  c.closePath()
}

function loopArrow(c: CanvasRenderingContext2D, x: number, y: number, r: number, a0: number, a1: number): void {
  c.beginPath()
  c.arc(x, y, r, a0, a1)
  const ax = x + Math.cos(a1) * r
  const ay = y + Math.sin(a1) * r
  c.moveTo(ax, ay)
  c.lineTo(ax - Math.cos(a1 - 0.65) * 10, ay - Math.sin(a1 - 0.65) * 10)
  c.moveTo(ax, ay)
  c.lineTo(ax - Math.cos(a1 + 0.65) * 10, ay - Math.sin(a1 + 0.65) * 10)
}

// ── 动态贴纸 ───────────────────────────────────────────────────────────

add({
  id: 'pk-news-live',
  name: '直播角标',
  box: [185, 72],
  at: [0.2, 0.12],
  kw: '新闻 直播 live 红点 角标 实时',
  note: '红色 LIVE 角标弹入，红点呼吸闪烁并向外扩散一圈实时波纹',
  params: [pText('text', '文字', 'LIVE'), pColor('accent', '主色', RED)],
  thumbAt: 1.4,
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', RED)
    c.save()
    scaleAt(c, 0, 0, enter(s, 0.32))
    panel(s, 0, 0, 168, 52, 18, '#111827')
    const blink = s.still ? 1 : 0.55 + 0.45 * Math.sin(s.t * TAU * 1.8)
    for (let i = 0; i < 2; i += 1) {
      const u = s.ph(1.2, i * 0.5)
      c.globalAlpha = 0.34 * (1 - u)
      circ(c, -58, 0, 10 + u * 18)
      fill(c, col)
    }
    c.globalAlpha = 1
    glow(s, rgba(col, 0.75), 8)
    circ(c, -58, 0, 8 + blink * 2.2)
    fill(c, col)
    noShadow(c)
    text(s, s.str('text', 'LIVE'), 18, 1, { size: 29, font: F.cond, weight: 900, fill: '#FFFFFF', sp: 2, maxW: 105 })
    c.restore()
  }
})

add({
  id: 'pk-news-breaking',
  name: '突发横幅',
  box: [300, 92],
  at: [0.5, 0.18],
  kw: '突发 breaking 新闻 横幅 红色 快报',
  note: '红色突发新闻条从左侧滑入，黄色警示条纹轻轻流动，文字上有一束扫光',
  params: [pText('text', '文字', '突发'), pText('text2', '英文', 'BREAKING'), pColor('accent', '主色', RED)],
  thumbAt: 1.6,
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', RED)
    const u = ease.out3(s.in(0.46))
    c.save()
    c.translate((1 - u) * -210, 0)
    const body = (): void => {
      c.beginPath()
      c.moveTo(-138, -29)
      c.lineTo(122, -29)
      c.lineTo(142, 0)
      c.lineTo(122, 29)
      c.lineTo(-138, 29)
      c.lineTo(-118, 0)
      c.closePath()
    }
    cut(s, body, { w: 4.2, blur: 9, oy: 4 })
    body()
    fill(c, lg(c, 0, -29, 0, 29, shade(col, 0.24), col, shade(col, -0.3)))
    gloss(s, body, -29, 29, 0.25)
    c.save()
    body()
    c.clip()
    c.globalAlpha = 0.28
    c.rotate(rad(-18))
    c.fillStyle = GOLD
    const shift = s.ph(1.4) * 24
    for (let x = -180 + shift; x < 190; x += 24) c.fillRect(x, -70, 7, 140)
    c.restore()
    text(s, s.str('text', '突发'), -48, 2, { size: 34, weight: 900, fill: '#FFFFFF', st: [[rgba(INK, 0.8), 5]], maxW: 86 })
    text(s, s.str('text2', 'BREAKING'), 60, 3, { size: 22, font: F.cond, weight: 900, fill: GOLD, sp: 1, maxW: 120 })
    glint(s, body, seg(s.ph(2.5), 0, 0.42), 140, 18, 0.5)
    c.restore()
  }
})

add({
  id: 'pk-news-mic',
  name: '记者话筒',
  box: [140, 195],
  at: [0.78, 0.64],
  kw: '话筒 麦克风 记者 采访 新闻台标 虚构',
  note: '手持话筒弹入后轻轻点头，台标方块是虚构「N讯」，旁边有采访声波',
  params: [pText('text', '台标', 'N讯'), pColor('accent', '台标色', BLUE)],
  thumbAt: 1.3,
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', BLUE)
    c.save()
    c.rotate(rad(-10 + s.osc(1.8) * 3))
    scaleAt(c, 0, 16, enter(s, 0.48))
    drop(s, 0.34, 8, 4)
    rr(c, -11, 16, 22, 86, 10)
    fill(c, lg(c, -11, 16, 11, 102, '#4C5668', '#182033'))
    noShadow(c)
    rr(c, -25, -20, 50, 44, 9)
    fill(c, lg(c, 0, -20, 0, 24, shade(col, 0.28), col, shade(col, -0.2)))
    rr(c, -25, -20, 50, 44, 9)
    stroke(c, '#FFFFFF', 3)
    text(s, s.str('text', 'N讯'), 0, 2, { size: 19, font: F.cond, weight: 900, fill: '#FFFFFF', maxW: 42 })
    circ(c, 0, -44, 30)
    fill(c, rg(c, -8, -54, 4, 35, '#F1F5FA', '#8D98A8', '#2A3240'))
    c.lineWidth = 2
    c.strokeStyle = 'rgba(23,32,51,0.38)'
    for (const y of [-58, -48, -38, -28]) {
      c.beginPath()
      c.moveTo(-23, y)
      c.quadraticCurveTo(0, y + 7, 23, y)
      c.stroke()
    }
    c.strokeStyle = rgba(col, 0.8)
    for (let i = 0; i < 3; i += 1) {
      const a = 0.5 + i * 0.28
      c.globalAlpha = 0.55 - i * 0.12
      c.beginPath()
      c.arc(36, -39, 12 + i * 9 + s.osc(1.2, i * 0.25) * 1.5, -a, a)
      c.stroke()
    }
    c.restore()
  }
})

add({
  id: 'pk-news-camera',
  name: '摄像机',
  box: [205, 135],
  at: [0.78, 0.28],
  kw: '摄像机 拍摄 现场 REC 新闻画面',
  note: '小型新闻摄像机从右侧推入，镜头高光微转，REC 红点周期闪烁',
  params: [pText('text', '提示', 'REC'), pColor('accent', '主色', RED)],
  thumbAt: 1.5,
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', RED)
    const u = ease.out3(s.in(0.44))
    c.save()
    c.translate((1 - u) * 90, s.osc(2.2) * 2)
    const body = (): void => rr(c, -74, -30, 106, 60, 12)
    cut(s, body, { w: 4 })
    body()
    fill(c, lg(c, 0, -30, 0, 30, '#5C6678', '#252D3A', '#111827'))
    rr(c, -54, -49, 58, 22, 8)
    fill(c, lg(c, 0, -49, 0, -27, '#384454', '#111827'))
    poly(c, [28, -22, 80, -43, 80, 43, 28, 22])
    fill(c, lg(c, 28, -43, 80, 43, '#3A4555', '#111827'))
    circ(c, -23, 0, 26)
    fill(c, rg(c, -30, -8, 4, 30, '#A7D8FF', '#2A5589', '#07111F'))
    c.save()
    c.rotate(s.t * 0.8)
    c.strokeStyle = 'rgba(255,255,255,0.55)'
    c.lineWidth = 3
    c.beginPath()
    c.arc(-23, 0, 16, -0.7, 1.2)
    c.stroke()
    c.restore()
    circ(c, 46, -22, 5 + (s.osc(1.1) + 1) * 1.2)
    fill(c, col)
    text(s, s.str('text', 'REC'), 58, -2, { size: 16, font: F.cond, weight: 900, fill: '#FFFFFF', maxW: 42 })
    c.restore()
  }
})

add({
  id: 'pk-news-paper-roll',
  name: '报纸卷',
  box: [190, 140],
  at: [0.2, 0.72],
  kw: '报纸 新闻 纸卷 资讯 版面',
  note: '卷起的报纸翻开一角，纸面轻轻抖动，灰色版面线条保持清晰',
  params: [pText('text', '报头', '晨间资讯'), pColor('accent', '报头色', BLUE)],
  thumbAt: 1.5,
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', BLUE)
    const open = ease.out3(s.in(0.55))
    c.save()
    c.rotate(rad(-8 + s.osc(2.1) * 2))
    c.scale(0.9 + open * 0.1, 0.86 + open * 0.14)
    const page = (): void => rr(c, -72, -52, 120, 96, 10)
    cut(s, page, { w: 4, blur: 8, oy: 3 })
    page()
    fill(c, lg(c, 0, -52, 0, 44, '#FFFFFF', PAPER, '#E8DDC5'))
    rr(c, -62, -40, 94, 20, 5)
    fill(c, rgba(col, 0.14))
    text(s, s.str('text', '晨间资讯'), -15, -30, { size: 15, font: F.song, weight: 900, fill: col, maxW: 86 })
    smallLines(s, -60, -10, [78, 92, 58, 84], 'rgba(23,32,51,0.22)')
    rr(c, -60, 24, 38, 17, 3)
    fill(c, 'rgba(23,32,51,0.12)')
    smallLines(s, -16, 26, [50, 42], 'rgba(23,32,51,0.18)')
    c.save()
    c.translate(48, 0)
    c.scale(1, 1 + s.osc(1.9) * 0.03)
    drop(s, 0.22, 7, 3)
    rr(c, -12, -50, 48, 96, 22)
    fill(c, lg(c, 36, -50, -12, 46, '#FFFFFF', '#EDE3CD', '#BFAE8E'))
    noShadow(c)
    circ(c, 16, 0, 19)
    stroke(c, 'rgba(23,32,51,0.2)', 2)
    c.restore()
    c.restore()
  }
})

add({
  id: 'pk-news-flash',
  name: '快讯闪电',
  box: [190, 155],
  at: [0.5, 0.22],
  kw: '快讯 闪电 新闻 速報 速度 黄牌',
  note: '黄色闪电牌啪地弹出，周围短线和火花一闪一闪，适合快讯提示',
  params: [pText('text', '文字', '快讯'), pColor('accent', '牌色', GOLD)],
  thumbAt: 1.25,
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', GOLD)
    c.save()
    scaleAt(c, 0, 0, enter(s, 0.38, 0, 0.25) * (1 + s.osc(1.4) * 0.025))
    const shape = (): void => burst(c, 0, 0, 74, 58, 12, 0.2, 0.1, 4)
    cut(s, shape, { w: 4.4 })
    shape()
    fill(c, lg(c, 0, -72, 0, 72, shade(col, 0.35), col, shade(col, -0.18)))
    lightning(c, -2, -5, 1.05)
    fill(c, '#FFFFFF')
    lightning(c, -2, -5, 1.05)
    stroke(c, rgba(INK, 0.5), 2)
    text(s, s.str('text', '快讯'), 0, 46, { size: 27, weight: 900, fill: '#1B1D23', st: [['#FFFFFF', 5]], maxW: 78 })
    sparks(s, { n: 10, t0: 0.25, dur: 0.7, r0: 32, r1: 88, size: 3.2, colors: ['#FFFFFF', GOLD, RED], kind: 'star', seed: 9 })
    c.restore()
  }
})

add({
  id: 'pk-news-truth-lens',
  name: '真相放大',
  box: [190, 165],
  at: [0.76, 0.62],
  kw: '真相 放大镜 调查 核查 细节 新闻',
  note: '放大镜扫过「真相」二字，镜片中蓝色扫描线循环移动',
  params: [pText('text', '文字', '真相'), pColor('accent', '镜片色', CYAN)],
  thumbAt: 1.6,
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', CYAN)
    const sweep = ease.out3(s.in(0.55))
    c.save()
    c.rotate(rad(-18 + s.osc(2.4) * 2))
    c.translate((1 - sweep) * -45, 0)
    // 手柄从镜圈 45° 处接出去，根部套一段金属箍
    c.save()
    c.translate(-18 + 52 * 0.707, -16 + 52 * 0.707)
    c.rotate(PI / 4)
    drop(s, 0.32, 9, 4)
    rr(c, 0, -10, 70, 20, 10)
    fill(c, lg(c, 0, -10, 0, 10, '#6B7484', '#151B27'))
    noShadow(c)
    rr(c, 2, -12, 14, 24, 3)
    fill(c, lg(c, 0, -12, 0, 12, '#FFFFFF', '#9AA3B2'))
    c.restore()
    circ(c, -18, -16, 52)
    fill(c, rg(c, -32, -30, 6, 57, rgba(col, 0.9), rgba(col, 0.22), rgba('#FFFFFF', 0.15)))
    circ(c, -18, -16, 52)
    stroke(c, '#FFFFFF', 7)
    circ(c, -18, -16, 47)
    stroke(c, '#1B2A44', 4)
    c.save()
    circ(c, -18, -16, 45)
    c.clip()
    const y = lerp(-64, 28, s.ph(1.6))
    c.fillStyle = rgba('#FFFFFF', 0.35)
    c.fillRect(-70, y, 105, 7)
    c.restore()
    text(s, s.str('text', '真相'), -18, -14, { size: 31, weight: 900, fill: '#102447', st: [['#FFFFFF', 4]], maxW: 80 })
    twinkle(s, 31, -53, 8, '#FFFFFF', 1.4)
    c.restore()
  }
})

add({
  id: 'pk-news-verifying',
  name: '求证中',
  box: [180, 180],
  at: [0.22, 0.58],
  kw: '求证 核实 查证 转圈 处理中 新闻',
  note: '圆形求证徽章弹入，双箭头围绕文字持续转动，表达正在核实',
  params: [pText('text', '文字', '求证中'), pColor('accent', '主色', BLUE)],
  thumbAt: 1.4,
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', BLUE)
    c.save()
    scaleAt(c, 0, 0, enter(s, 0.42))
    panel(s, 0, 0, 120, 120, 32, '#FFFFFF', rgba(col, 0.6))
    circ(c, 0, 0, 44)
    stroke(c, rgba(col, 0.16), 8)
    c.save()
    c.rotate(s.t * 1.5)
    loopArrow(c, 0, 0, 44, rad(210), rad(352))
    stroke(c, col, 5)
    c.rotate(PI)
    loopArrow(c, 0, 0, 44, rad(210), rad(352))
    stroke(c, shade(col, 0.35), 5)
    c.restore()
    text(s, s.str('text', '求证中'), 0, 1, { size: 24, weight: 900, fill: INK, maxW: 86 })
    circ(c, 0, 33, 3.5 + s.osc(1.1) * 0.8)
    fill(c, col)
    c.restore()
  }
})

add({
  id: 'pk-news-question',
  name: '疑问气泡',
  box: [170, 140],
  at: [0.23, 0.34],
  kw: '问号 疑问 气泡 争议 为什么',
  note: '蓝色问号气泡弹跳出现，底部尾巴轻摆，问号有轻微呼吸',
  params: [pText('text', '文字', '?'), pColor('accent', '主色', BLUE)],
  thumbAt: 1.4,
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', BLUE)
    c.save()
    c.translate(0, s.osc(1.9) * 3)
    scaleAt(c, 0, 0, enter(s, 0.43))
    const b = (): void => bubble(c, -65, -44, 130, 82, 22, -22 + s.osc(2.2) * 3, 58, 18)
    cut(s, b, { w: 4 })
    b()
    fill(c, lg(c, 0, -44, 0, 58, shade(col, 0.28), col, shade(col, -0.18)))
    gloss(s, b, -44, 58, 0.34)
    text(s, s.str('text', '?'), 0, -2, { size: 64, font: F.black, weight: 900, fill: '#FFFFFF', st: [[rgba(INK, 0.4), 4]], maxW: 70 })
    for (const x of [-42, 45]) twinkle(s, x, -45, 6, '#FFFFFF', 1.5, x > 0 ? 0.4 : 0)
    c.restore()
  }
})

add({
  id: 'pk-news-warning',
  name: '警示叹号',
  box: [165, 150],
  at: [0.78, 0.34],
  kw: '警示 注意 感叹号 风险 提醒 黄色',
  note: '黄色三角警示牌放大弹出，叹号跟随心跳节奏放大，外圈脉冲提示注意',
  params: [pText('text', '文字', '!'), pColor('accent', '主色', GOLD)],
  thumbAt: 1.2,
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', GOLD)
    c.save()
    scaleAt(c, 0, 0, enter(s, 0.38) * (1 + (s.osc(0.9) + 1) * 0.015))
    for (let i = 0; i < 2; i += 1) {
      const u = s.ph(1.2, i * 0.5)
      c.globalAlpha = 0.22 * (1 - u)
      poly(c, [0, -66 - u * 18, 69 + u * 18, 55 + u * 13, -69 - u * 18, 55 + u * 13])
      stroke(c, col, 3)
    }
    c.globalAlpha = 1
    const tri = (): void => poly(c, [0, -66, 70, 55, -70, 55])
    cut(s, tri, { w: 5 })
    tri()
    fill(c, lg(c, 0, -66, 0, 55, '#FFF49A', col, '#F29A18'))
    tri()
    stroke(c, '#1B1D23', 4)
    text(s, s.str('text', '!'), 0, 6, { size: 73, font: F.black, weight: 900, fill: '#1B1D23', maxW: 56 })
    c.restore()
  }
})

add({
  id: 'pk-news-location',
  name: '现场定位',
  box: [165, 185],
  at: [0.22, 0.48],
  kw: '地图 定位 现场 地点 坐标 新闻',
  note: '定位针从上方落下回弹，地面连续扩散蓝色坐标波纹',
  params: [pText('text', '地点', '现场'), pColor('accent', '主色', RED)],
  thumbAt: 1.5,
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', RED)
    const u = ease.bounce(s.in(0.58))
    c.save()
    c.translate(0, lerp(-72, 0, u))
    for (let i = 0; i < 3; i += 1) {
      const p = s.ph(1.4, i / 3)
      c.globalAlpha = 0.38 * (1 - p)
      c.ellipse(0, 64, 18 + p * 46, 6 + p * 15, 0, 0, TAU)
      fill(c, rgba(BLUE, 0.7))
    }
    c.globalAlpha = 1
    const ppath = (): void => pin(c, 0, -10, 42)
    cut(s, ppath, { w: 4.5 })
    ppath()
    fill(c, lg(c, 0, -52, 0, 58, shade(col, 0.25), col, shade(col, -0.18)))
    circ(c, 0, -10, 16)
    fill(c, '#FFFFFF')
    text(s, s.str('text', '现场'), 0, 82, { size: 20, weight: 900, fill: '#FFFFFF', st: [[rgba(INK, 0.95), 5]], maxW: 78 })
    c.restore()
  }
})

add({
  id: 'pk-news-globe',
  name: '环球连线',
  box: [170, 170],
  at: [0.77, 0.5],
  kw: '地球 环球 国际 连线 世界 新闻',
  note: '蓝色地球仪弹入，纬线经线缓慢旋转，外侧有连线小点绕行',
  params: [pText('text', '文字', '环球'), pColor('accent', '海洋色', BLUE)],
  thumbAt: 1.6,
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', BLUE)
    c.save()
    scaleAt(c, 0, 0, enter(s, 0.45))
    drop(s, 0.36, 10, 4)
    circ(c, 0, -4, 58)
    fill(c, rg(c, -22, -28, 5, 65, shade(col, 0.5), col, shade(col, -0.35)))
    noShadow(c)
    circ(c, 0, -4, 58)
    stroke(c, '#FFFFFF', 4)
    c.save()
    circ(c, 0, -4, 54)
    c.clip()
    c.strokeStyle = 'rgba(255,255,255,0.55)'
    c.lineWidth = 2
    for (const yy of [-30, -14, 4, 22, 38]) {
      c.beginPath()
      c.ellipse(0, yy - 4, 54 * Math.cos((yy / 58) * 0.8), 9, 0, 0, TAU)
      c.stroke()
    }
    for (let i = 0; i < 4; i += 1) {
      const off = s.t * 0.65 + (i * PI) / 4
      c.beginPath()
      c.ellipse(0, -4, Math.abs(Math.cos(off)) * 44 + 4, 54, 0, 0, TAU)
      c.stroke()
    }
    c.restore()
    const a = s.t * 1.4
    circ(c, Math.cos(a) * 66, -4 + Math.sin(a) * 20, 5)
    fill(c, GOLD)
    text(s, s.str('text', '环球'), 0, 69, { size: 18, weight: 900, fill: '#FFFFFF', st: [[rgba(INK, 0.85), 4]], maxW: 76 })
    c.restore()
  }
})

add({
  id: 'pk-news-clock',
  name: '整点播报',
  box: [165, 165],
  at: [0.78, 0.2],
  kw: '时钟 时间 整点 最新 播报',
  note: '圆形时钟弹入，秒针每秒跳动一格，底部小标签显示整点播报',
  params: [pText('text', '标签', '整点播报'), pColor('accent', '主色', BLUE)],
  thumbAt: 1.5,
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', BLUE)
    c.save()
    scaleAt(c, 0, -10, enter(s, 0.43))
    drop(s, 0.34, 10, 4)
    circ(c, 0, -10, 55)
    fill(c, lg(c, 0, -65, 0, 45, '#FFFFFF', '#EAF1FF'))
    noShadow(c)
    circ(c, 0, -10, 55)
    stroke(c, col, 6)
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * TAU - PI / 2
      c.beginPath()
      c.moveTo(Math.cos(a) * 44, -10 + Math.sin(a) * 44)
      c.lineTo(Math.cos(a) * 49, -10 + Math.sin(a) * 49)
      stroke(c, rgba(INK, 0.45), i % 3 === 0 ? 2.6 : 1.5)
    }
    c.beginPath()
    c.moveTo(0, -10)
    c.lineTo(0, -42)
    stroke(c, INK, 4)
    c.beginPath()
    c.moveTo(0, -10)
    c.lineTo(26, -10)
    stroke(c, INK, 4)
    const sec = Math.floor(s.t * 2.8) / 2.8
    const a = sec * TAU - PI / 2
    c.beginPath()
    c.moveTo(0, -10)
    c.lineTo(Math.cos(a) * 38, -10 + Math.sin(a) * 38)
    stroke(c, RED, 2)
    circ(c, 0, -10, 5)
    fill(c, RED)
    panel(s, 0, 60, 115, 32, 12, col)
    whiteText(s, s.str('text', '整点播报'), 0, 61, 17, 94)
    c.restore()
  }
})

add({
  id: 'pk-news-calendar',
  name: '日历撕页',
  box: [170, 180],
  at: [0.22, 0.2],
  kw: '日历 日期 今天 事件 时间线',
  note: '日历页从上方挂入，右下角纸角轻轻翻动，默认写「今天」',
  params: [pText('text', '日期', '今天'), pText('text2', '月份', 'NEWS'), pColor('accent', '顶栏色', RED)],
  thumbAt: 1.5,
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', RED)
    const u = ease.out3(s.in(0.48))
    c.save()
    c.translate(0, (1 - u) * -62 + s.osc(2.2) * 1.5)
    const page = (): void => rr(c, -58, -62, 116, 128, 12)
    cut(s, page, { w: 4 })
    page()
    fill(c, lg(c, 0, -62, 0, 66, '#FFFFFF', PAPER, '#EADFC7'))
    rr(c, -58, -62, 116, 31, 12)
    fill(c, lg(c, 0, -62, 0, -31, shade(col, 0.25), col, shade(col, -0.18)))
    text(s, s.str('text2', 'NEWS'), 0, -46, { size: 17, font: F.cond, weight: 900, fill: '#FFFFFF', sp: 1, maxW: 86 })
    for (const x of [-32, 32]) {
      rr(c, x - 5, -73, 10, 24, 5)
      fill(c, '#333B4A')
    }
    text(s, s.str('text', '今天'), 0, 8, { size: 43, weight: 900, fill: INK, maxW: 86 })
    smallLines(s, -36, 42, [72, 50], 'rgba(23,32,51,0.18)')
    const flip = 0.35 + 0.65 * (0.5 + 0.5 * s.osc(1.8))
    poly(c, [26, 66, 58, 34, 58, 66])
    fill(c, lg(c, 26, 66, 58, 34, '#D6C8AC', '#FFF9EA'))
    poly(c, [58 - 32 * flip, 66, 58, 34 + 32 * (1 - flip), 58, 66])
    stroke(c, 'rgba(23,32,51,0.18)', 1.2)
    c.restore()
  }
})

add({
  id: 'pk-news-up',
  name: '数据上涨',
  box: [210, 160],
  at: [0.5, 0.62],
  kw: '数据 上涨 增长 趋势 箭头 图表',
  note: '数据卡片弹出，折线从左到右画出并带着绿色箭头上扬，数值滚动出现',
  params: [pText('text', '数值', '+128%'), pColor('accent', '主色', GREEN)],
  thumbAt: 1.7,
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', GREEN)
    c.save()
    scaleAt(c, 0, 0, enter(s, 0.45))
    panel(s, 0, 0, 168, 108, 18, '#FFFFFF', rgba(col, 0.65))
    c.strokeStyle = 'rgba(23,32,51,0.12)'
    c.lineWidth = 1.2
    for (const y of [-22, 2, 26]) {
      c.beginPath()
      c.moveTo(-66, y)
      c.lineTo(66, y)
      c.stroke()
    }
    const pts = [[-58, 30], [-24, 14], [4, 20], [27, -9], [58, -31]]
    const u = ease.out3(s.in(0.8, 0.18))
    c.beginPath()
    pts.forEach(([x, y], i) => {
      if (i === 0) c.moveTo(x, y)
      else {
        const prev = pts[i - 1]
        const local = c01(u * (pts.length - 1) - (i - 1))
        c.lineTo(lerp(prev[0], x, local), lerp(prev[1], y, local))
        if (local < 1) return
      }
    })
    stroke(c, col, 5)
    poly(c, [58, -31, 42, -29, 54, -16])
    fill(c, col)
    text(s, s.str('text', '+128%'), 0, 45, { size: 25, font: F.cond, weight: 900, fill: col, st: [['#FFFFFF', 4]], maxW: 110 })
    twinkle(s, 63, -36, 7, col, 1.3)
    c.restore()
  }
})

add({
  id: 'pk-news-down',
  name: '数据回落',
  box: [210, 160],
  at: [0.5, 0.62],
  kw: '数据 下跌 回落 趋势 箭头 图表',
  note: '蓝红数据卡里折线向下滑落，箭头尾端轻微震动，适合讲解变化回落',
  params: [pText('text', '数值', '-42%'), pColor('accent', '主色', RED)],
  thumbAt: 1.7,
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', RED)
    c.save()
    scaleAt(c, 0, 0, enter(s, 0.45))
    panel(s, 0, 0, 168, 108, 18, NAVY, '#FFFFFF')
    c.strokeStyle = 'rgba(255,255,255,0.16)'
    c.lineWidth = 1.2
    for (const y of [-24, 0, 24]) {
      c.beginPath()
      c.moveTo(-66, y)
      c.lineTo(66, y)
      c.stroke()
    }
    const pts = [[-58, -30], [-31, -13], [-6, -17], [22, 8], [58, 32]]
    const u = ease.out3(s.in(0.8, 0.18))
    c.beginPath()
    pts.forEach(([x, y], i) => {
      if (i === 0) c.moveTo(x, y)
      else {
        const prev = pts[i - 1]
        const local = c01(u * (pts.length - 1) - (i - 1))
        c.lineTo(lerp(prev[0], x, local), lerp(prev[1], y, local))
        if (local < 1) return
      }
    })
    stroke(c, col, 5)
    poly(c, [58, 32, 42, 28, 51, 16])
    fill(c, col)
    text(s, s.str('text', '-42%'), 0, 45, { size: 25, font: F.cond, weight: 900, fill: '#FFFFFF', st: [[col, 4]], maxW: 110 })
    c.restore()
  }
})

add({
  id: 'pk-news-megaphone',
  name: '广播喇叭',
  box: [210, 145],
  at: [0.25, 0.55],
  kw: '喇叭 广播 公告 通知 新闻播报',
  note: '红白喇叭从左侧弹出，三道声波按节拍向外扩散',
  params: [pText('text', '文字', '播报'), pColor('accent', '主色', RED)],
  thumbAt: 1.4,
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', RED)
    c.save()
    c.translate(s.osc(1.7) * 2, 0)
    scaleAt(c, -20, 0, enter(s, 0.42))
    c.save()
    c.rotate(rad(-8))
    const horn = (): void => {
      rr(c, -76, -18, 24, 36, 6)
      c.moveTo(-54, -15)
      c.lineTo(34, -45)
      c.lineTo(34, 45)
      c.lineTo(-54, 15)
      c.closePath()
    }
    cut(s, horn, { w: 4.5 })
    poly(c, [-54, -15, 34, -45, 34, 45, -54, 15])
    fill(c, lg(c, 0, -45, 0, 45, shade(col, 0.18), col, shade(col, -0.35)))
    poly(c, [-18, -27, -2, -32, -2, 32, -18, 27])
    fill(c, '#FFFFFF')
    rr(c, -76, -18, 24, 36, 6)
    fill(c, lg(c, 0, -18, 0, 18, '#4E5868', '#151B27'))
    rr(c, -62, 15, 12, 44, 5)
    fill(c, '#151B27')
    c.beginPath()
    c.ellipse(34, 0, 9, 45, 0, 0, TAU)
    fill(c, shade(col, -0.4))
    c.restore()
    c.strokeStyle = rgba(col, 0.8)
    c.lineWidth = 4
    for (let i = 0; i < 3; i += 1) {
      const u = s.ph(1.2, i * 0.23)
      c.globalAlpha = 0.7 * (1 - u)
      c.beginPath()
      c.arc(43, 0, 24 + u * 44 + i * 8, -0.6, 0.6)
      c.stroke()
    }
    c.globalAlpha = 1
    text(s, s.str('text', '播报'), 5, 52, { size: 19, weight: 900, fill: '#FFFFFF', st: [[rgba(INK, 0.85), 4]], maxW: 70 })
    c.restore()
  }
})

add({
  id: 'pk-news-quote',
  name: '引述框',
  box: [250, 140],
  at: [0.5, 0.72],
  kw: '引用 引述 消息 据了解 采访 金句',
  note: '白色引述框从下方浮出，大引号轻轻透出，底部蓝线持续扫光',
  params: [pText('text', '引述', '据公开信息显示'), pColor('accent', '主色', BLUE)],
  thumbAt: 1.5,
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', BLUE)
    const u = ease.out3(s.in(0.45))
    c.save()
    c.translate(0, (1 - u) * 42)
    const card = (): void => rr(c, -112, -48, 224, 96, 18)
    cut(s, card, { w: 4 })
    card()
    fill(c, lg(c, 0, -48, 0, 48, '#FFFFFF', '#F2F7FF'))
    text(s, '“', -85, -8, { size: 78, font: F.serif, weight: 900, fill: rgba(col, 0.18) })
    text(s, '”', 86, 28, { size: 78, font: F.serif, weight: 900, fill: rgba(col, 0.14) })
    text(s, s.str('text', '据公开信息显示'), 0, 2, { size: 26, weight: 900, fill: INK, maxW: 168 })
    rr(c, -78, 32, 156, 5, 2.5)
    fill(c, rgba(col, 0.22))
    rr(c, lerp(-78, 38, s.ph(1.8)), 32, 40, 5, 2.5)
    fill(c, col)
    c.restore()
  }
})

add({
  id: 'pk-news-hot',
  name: '热点火焰',
  box: [170, 185],
  at: [0.8, 0.18],
  kw: '热点 火焰 热门 热议 关注',
  note: '热点火焰弹出后内焰持续跳动，文字稳稳压在前景上',
  params: [pText('text', '文字', '热点'), pColor('accent', '火焰色', '#FF5A1F')],
  thumbAt: 1.4,
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#FF5A1F')
    c.save()
    scaleAt(c, 0, 0, enter(s, 0.42) * (1 + s.osc(1.2) * 0.025))
    const f = (): void => flame(c, 0, -4, 1.15)
    cut(s, f, { w: 4.5 })
    f()
    fill(c, lg(c, 0, -68, 0, 62, '#FFE564', col, '#C41120'))
    c.save()
    c.translate(3, 13 + s.osc(1.1) * 2)
    flame(c, 0, -2, 0.55)
    fill(c, lg(c, 0, -32, 0, 38, '#FFFFFF', GOLD, '#FF7A1A'))
    c.restore()
    text(s, s.str('text', '热点'), 0, 58, { size: 30, weight: 900, fill: '#FFFFFF', st: [[rgba(INK, 0.88), 6]], maxW: 82 })
    c.restore()
  }
})

add({
  id: 'pk-news-trending-list',
  name: '热搜榜',
  box: [200, 190],
  at: [0.22, 0.5],
  kw: '热搜 榜单 排名 热门 话题',
  note: '热搜榜牌从下方升起，前三名条目依次滑入，榜首带火焰小标',
  params: [pText('text', '标题', '热搜'), pColor('accent', '主色', RED)],
  thumbAt: 1.8,
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', RED)
    const u = ease.out3(s.in(0.48))
    c.save()
    c.translate(0, (1 - u) * 56)
    panel(s, 0, 0, 148, 150, 18, '#FFFFFF', rgba(col, 0.55))
    rr(c, -74, -75, 148, 36, 18)
    fill(c, lg(c, 0, -75, 0, -39, shade(col, 0.2), col, shade(col, -0.2)))
    text(s, s.str('text', '热搜'), 0, -57, { size: 24, weight: 900, fill: '#FFFFFF', sp: 2, maxW: 92 })
    const labels = ['热点一', '话题二', '关注三']
    labels.forEach((label, i) => {
      const yy = -20 + i * 37
      const e = ease.out3(s.in(0.32, 0.28 + i * 0.1))
      c.save()
      c.translate((1 - e) * -38, 0)
      rr(c, -58, yy - 13, 116, 26, 8)
      fill(c, i === 0 ? rgba(GOLD, 0.3) : 'rgba(23,32,51,0.07)')
      circ(c, -43, yy, 11)
      fill(c, i === 0 ? col : rgba(NAVY, 0.65))
      text(s, `${i + 1}`, -43, yy + 0.5, { size: 13, font: F.cond, weight: 900, fill: '#FFFFFF' })
      text(s, label, 6, yy + 1, { size: 15, weight: 800, fill: INK, maxW: 74 })
      c.restore()
    })
    flame(c, 44, -28 + s.osc(1.3) * 1.4, 0.22)
    fill(c, col)
    c.restore()
  }
})

add({
  id: 'pk-news-eye',
  name: '关注之眼',
  box: [185, 130],
  at: [0.75, 0.72],
  kw: '关注 眼睛 观察 看点 聚焦',
  note: '眼睛图标睁开后虹膜持续聚焦，外圈蓝色扫描环轻扫',
  params: [pText('text', '文字', '关注'), pColor('accent', '虹膜色', BLUE)],
  thumbAt: 1.4,
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', BLUE)
    const open = ease.out3(s.in(0.5))
    c.save()
    c.scale(1, Math.max(0.05, open))
    const eye = (): void => {
      c.beginPath()
      c.moveTo(-76, 0)
      c.quadraticCurveTo(0, -48, 76, 0)
      c.quadraticCurveTo(0, 48, -76, 0)
      c.closePath()
    }
    cut(s, eye, { w: 4 })
    eye()
    fill(c, lg(c, 0, -42, 0, 42, '#FFFFFF', '#EAF2FF'))
    circ(c, 0, 0, 28 + s.osc(1.7) * 1.5)
    fill(c, rg(c, -6, -7, 3, 30, shade(col, 0.55), col, shade(col, -0.35)))
    circ(c, 0, 0, 12)
    fill(c, '#101827')
    circ(c, -8, -10, 4)
    fill(c, '#FFFFFF')
    c.save()
    c.rotate(s.t)
    loopArrow(c, 0, 0, 41, -0.7, 1.2)
    stroke(c, rgba(col, 0.8), 2)
    c.restore()
    c.restore()
    text(s, s.str('text', '关注'), 0, 57, { size: 20, weight: 900, fill: '#FFFFFF', st: [[rgba(INK, 0.86), 4]], maxW: 80 })
  }
})

// ── 升级版（占比图 / 信号塔 / 卫星连线）──────────────────────────────────

add({
  id: 'pk-news-pie',
  name: '占比图',
  box: [250, 170],
  at: [0.76, 0.56],
  kw: '饼图 环形图 数据 占比 统计 分析 新闻 调查 比例 百分比',
  note: '白色数据卡上，环形图四段依次顺时针长出来，最大一块向外弹出并亮起，中心百分比从 0 数到 42%，右侧图例逐行滑入，每行带名称和数值',
  params: [pText('text', '标题', '调查结果'), pText('text2', '中心数', '42%'), pColor('accent', '主色', BLUE)],
  thumbAt: 2,
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', BLUE)
    c.save()
    scaleAt(c, 0, 0, enter(s, 0.44))
    panel(s, 0, 0, 226, 140, 18, '#FFFFFF', rgba(col, 0.45))
    rr(c, -113, -70, 226, 26, 0)
    c.save()
    K.rrc(c, 0, 0, 226, 140, 18)
    c.clip()
    rr(c, -113, -70, 226, 26, 0)
    fill(c, lg(c, -113, 0, 113, 0, col, shade(col, -0.3)))
    c.restore()
    text(s, s.str('text', '调查结果'), -60, -56.5, { size: 13, weight: 900, fill: '#FFFFFF', sp: 2, maxW: 100 })
    text(s, 'DATA', 88, -56.5, { size: 9, font: K.F.mono, weight: 800, fill: rgba('#FFFFFF', 0.75) })
    const vals = [0.42, 0.28, 0.18, 0.12]
    const names = ['支持', '中立', '反对', '未表态']
    const cols = [col, GOLD, GREEN, RED]
    const cx = -56
    const cy = 12
    const grow = s.still ? 1 : ease.out3(seg(t, 0.25, 1.15))
    const pop = s.still ? 1 : ease.back(seg(t, 1.1, 1.4), 2.4)
    let a = -PI / 2
    vals.forEach((v, i) => {
      const a0 = a
      const a1 = a + TAU * v * grow
      const mid = (a0 + a1) / 2
      const off = i === 0 ? pop * 6 : 0
      c.save()
      c.translate(Math.cos(mid) * off, Math.sin(mid) * off)
      c.beginPath()
      c.arc(cx, cy, 44, a0, a1)
      c.arc(cx, cy, 24, a1, a0, true)
      c.closePath()
      if (i === 0) K.drop(s, 0.25 * pop, 6, 2)
      fill(c, lg(c, cx - 44, cy - 44, cx + 44, cy + 44, shade(cols[i], 0.25), cols[i], shade(cols[i], -0.2)))
      K.noShadow(c)
      stroke(c, '#FFFFFF', 2)
      c.restore()
      a += TAU * v
    })
    text(s, K.countUp(s.str('text2', '42%'), grow), cx, cy + 1, { size: 15, font: K.F.cond, weight: 800, fill: INK, maxW: 40 })
    vals.forEach((v, i) => {
      const k = s.still ? 1 : ease.out3(seg(t, 0.5 + i * 0.15, 0.85 + i * 0.15))
      if (k <= 0) return
      const y = -24 + i * 24
      c.save()
      c.globalAlpha *= k
      c.translate((1 - k) * 30, 0)
      rr(c, 10, y - 5, 10, 10, 3)
      fill(c, cols[i])
      text(s, names[i], 26, y + 0.5, { size: 11, weight: 800, fill: INK, align: 'left', maxW: 48 })
      text(s, `${Math.round(v * 100)}%`, 98, y + 0.5, { size: 12, font: K.F.cond, weight: 800, fill: i === 0 ? col : 'rgba(23,32,51,0.7)', align: 'right', maxW: 36 })
      rr(c, 26, y + 8, 72, 2, 1)
      fill(c, 'rgba(23,32,51,0.08)')
      c.restore()
    })
    c.restore()
  }
})

add({
  id: 'pk-news-tower',
  name: '信号塔',
  box: [220, 230],
  at: [0.2, 0.3],
  kw: '信号塔 发射塔 广播 电视台 信号 直播 覆盖 传播 播出',
  note: '红白相间的钢架发射塔，塔顶红灯一闪一闪，两侧一圈圈弧形信号波向外扩散、越远越淡，塔脚一块「信号已覆盖」小牌',
  params: [pText('text', '小牌', '信号已覆盖'), pColor('accent', '塔身色', RED)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', RED)
    const e = s.still ? 1 : ease.out3(s.in(0.5))
    const topY = -84
    const botY = 72
    c.save()
    c.translate(0, (1 - e) * 40)
    c.globalAlpha *= K.c01(e * 2)
    // 信号波
    for (let i = 0; i < 4; i += 1) {
      const u = s.still ? (i + 0.5) / 4 : ((t * 0.7 + i / 4) % 1)
      const r = 18 + u * 80
      for (const d of [-1, 1]) {
        c.save()
        c.globalAlpha *= (1 - u) * 0.9
        c.beginPath()
        c.arc(0, topY + 6, r, d > 0 ? -0.6 : PI - 0.6, d > 0 ? 0.6 : PI + 0.6)
        stroke(c, d > 0 ? CYAN : '#FFFFFF', 4 - u * 2)
        c.restore()
      }
    }
    // 塔身（三角钢架）
    const segs = 6
    const xAt = (y: number): number => K.lerp(6, 46, (y - topY - 20) / (botY - topY - 20))
    const pts: Array<[number, number]> = []
    for (let i = 0; i <= segs; i += 1) {
      const y = K.lerp(topY + 20, botY, i / segs)
      pts.push([xAt(y), y])
    }
    c.save()
    K.drop(s, 0.3, 8, 3)
    for (const d of [-1, 1]) {
      c.beginPath()
      c.moveTo(d * pts[0][0], pts[0][1])
      c.lineTo(d * pts[segs][0], pts[segs][1])
      stroke(c, '#FFFFFF', 9)
    }
    c.restore()
    for (let i = 0; i < segs; i += 1) {
      const [x0, y0] = pts[i]
      const [x1, y1] = pts[i + 1]
      const cc = i % 2 ? '#FFFFFF' : col
      for (const d of [-1, 1]) {
        c.beginPath()
        c.moveTo(d * x0, y0)
        c.lineTo(d * x1, y1)
        stroke(c, cc, 5)
      }
      c.beginPath()
      c.moveTo(-x0, y0)
      c.lineTo(x1, y1)
      c.moveTo(x0, y0)
      c.lineTo(-x1, y1)
      c.moveTo(-x1, y1)
      c.lineTo(x1, y1)
      stroke(c, i % 2 ? 'rgba(255,255,255,0.85)' : shade(col, -0.1), 2)
    }
    // 天线 + 碟
    rr(c, -2.5, topY - 6, 5, 28, 2)
    fill(c, '#DDE3EC')
    for (const d of [-1, 1]) {
      c.save()
      c.translate(d * 14, topY + 34)
      c.rotate(d * 0.5)
      K.ell(c, 0, 0, 6, 10)
      fill(c, lg(c, -6, 0, 6, 0, '#FFFFFF', '#AAB4C2'))
      c.restore()
    }
    const blink = s.still || Math.floor(t * 2.4) % 2 === 0
    c.save()
    if (blink) K.glow(s, 'rgba(255,40,40,0.95)', 12)
    circ(c, 0, topY - 8, 5)
    fill(c, blink ? '#FF3B3B' : '#7A1E1E')
    c.restore()
    rr(c, -54, botY, 108, 8, 3)
    fill(c, '#3A4458')
    c.restore()
    const le = s.still ? 1 : ease.back(seg(t, 0.55, 0.85), 2)
    if (le > 0) {
      c.save()
      scaleAt(c, 0, 98, Math.max(0.001, le))
      const tag = (): void => K.rrc(c, 0, 98, 112, 26, 13)
      cut(s, tag, { w: 3 })
      tag()
      fill(c, lg(c, 0, 85, 0, 111, shade(col, 0.2), shade(col, -0.2)))
      circ(c, -42, 98, 3.4)
      fill(c, '#FFFFFF')
      text(s, s.str('text', '信号已覆盖'), 6, 98.5, { size: 12, weight: 900, fill: '#FFFFFF', sp: 1, maxW: 80 })
      c.restore()
    }
  }
})

add({
  id: 'pk-news-satellite',
  name: '卫星连线',
  box: [250, 220],
  at: [0.76, 0.24],
  kw: '卫星 连线 卫星连线 远程 海外 直播 信号 前方记者 跨国 实时',
  note: '地球弧面上方，带蓝色太阳能板的卫星缓缓漂浮转动，向地面左右两个定位点各打下一道虚线光束，信号光点沿光束来回传递，下方「卫星连线 · LIVE」红条',
  params: [pText('text', '文字', '卫星连线'), pColor('accent', '光束色', CYAN)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', CYAN)
    const e = s.still ? 1 : ease.out3(s.in(0.5))
    // 地球弧
    c.save()
    c.beginPath()
    c.rect(-125, -110, 250, 220)
    c.clip()
    const earth = (): void => circ(c, 0, 250, 210)
    c.save()
    K.glow(s, rgba(col, 0.6), 18)
    earth()
    fill(c, lg(c, 0, 40, 0, 120, '#2A7BD8', '#0E2E6E'))
    c.restore()
    c.save()
    earth()
    c.clip()
    for (const [x, y, rx, ry] of [[-70, 60, 34, 12], [40, 54, 46, 10], [100, 80, 30, 14], [-20, 90, 40, 12]] as const) {
      K.ell(c, x, y, rx, ry)
      fill(c, rgba('#3FBF7A', 0.85))
    }
    for (let i = -3; i <= 3; i += 1) {
      K.ell(c, i * 34, 250, 18 + Math.abs(i) * 4, 210)
      stroke(c, rgba('#FFFFFF', 0.08), 1)
    }
    c.restore()
    earth()
    stroke(c, rgba('#BFEFFF', 0.8), 2)
    c.restore()
    const sx = s.still ? 0 : Math.sin(t * 0.9) * 6
    const sy = -54 + (s.still ? 0 : Math.sin(t * 1.3) * 4) + (1 - e) * -50
    const ground: Array<[number, number]> = [[-78, 52], [74, 50]]
    // 光束
    ground.forEach(([gx, gy], i) => {
      const be = s.still ? 1 : seg(t, 0.5 + i * 0.15, 0.85 + i * 0.15)
      if (be <= 0) return
      const ex = K.lerp(sx, gx, be)
      const ey = K.lerp(sy + 14, gy, be)
      c.save()
      c.globalAlpha *= 0.85
      c.beginPath()
      c.moveTo(sx, sy + 14)
      c.lineTo(ex, ey)
      c.setLineDash([5, 5])
      c.lineDashOffset = s.still ? 0 : -t * 30
      stroke(c, col, 2.4)
      c.restore()
      if (be >= 1) {
        const u = s.still ? 0.4 : (t * 0.8 + i * 0.5) % 1
        const v = i ? u : 1 - u
        c.save()
        K.glow(s, rgba(col, 1), 10)
        circ(c, K.lerp(sx, gx, v), K.lerp(sy + 14, gy, v), 3.6)
        fill(c, '#FFFFFF')
        c.restore()
        // 定位针
        c.save()
        c.translate(gx, gy - 12)
        K.pin(c, 0, 0, 9)
        fill(c, lg(c, 0, -9, 0, 14, '#FF6B6B', RED))
        circ(c, 0, 0, 3.4)
        fill(c, '#FFFFFF')
        c.restore()
        K.ring(s, gx, gy + 2, 0.85 + i * 0.15, 4, 22, col, 3, 0.6)
      }
    })
    // 卫星
    c.save()
    c.translate(sx, sy)
    c.rotate(s.still ? -0.15 : Math.sin(t * 0.7) * 0.15 - 0.1)
    for (const d of [-1, 1]) {
      rr(c, d > 0 ? 18 : -62, -2, 44, 3, 1)
      fill(c, '#AAB4C2')
      const panelP = (): void => rr(c, d > 0 ? 24 : -62, -14, 38, 26, 2)
      cut(s, panelP, { w: 2.5, blur: 5, oy: 2 })
      panelP()
      fill(c, lg(c, 0, -14, 0, 12, '#3A7BFF', '#122E7A'))
      for (let k = 1; k < 4; k += 1) {
        rr(c, (d > 0 ? 24 : -62) + k * 9.5, -14, 1, 26, 0)
        fill(c, rgba('#BFEFFF', 0.5))
      }
      rr(c, d > 0 ? 24 : -62, -1.5, 38, 1, 0)
      fill(c, rgba('#BFEFFF', 0.5))
    }
    const body = (): void => K.rrc(c, 0, 0, 34, 30, 6)
    cut(s, body, { w: 3 })
    body()
    fill(c, K.gold(c, -15, 15))
    c.beginPath()
    c.ellipse(0, 20, 12, 5, 0, 0, PI)
    fill(c, '#DDE3EC')
    rr(c, -1.5, 14, 3, 8, 1)
    fill(c, '#AAB4C2')
    c.restore()
    // 标签条
    const le = s.still ? 1 : ease.out3(seg(t, 0.4, 0.8))
    if (le > 0) {
      c.save()
      c.globalAlpha *= le
      c.translate((1 - le) * -60, 0)
      const bar = (): void => K.rrc(c, 0, 92, 170, 28, 6)
      cut(s, bar, { w: 3 })
      bar()
      fill(c, NAVY)
      rr(c, -85, 78, 62, 28, 6)
      fill(c, RED)
      text(s, 'LIVE', -54, 92.5, { size: 13, font: K.F.black, weight: 900, fill: '#FFFFFF', maxW: 50 })
      text(s, s.str('text', '卫星连线'), 30, 92.5, { size: 14, weight: 900, fill: '#FFFFFF', sp: 3, maxW: 100 })
      c.restore()
    }
  }
})

// ── 静态贴纸 ───────────────────────────────────────────────────────────

add({
  id: 'pk-news-headline-stamp',
  name: '头条印章',
  still: true,
  box: [175, 135],
  at: [0.5, 0.2],
  kw: '头条 印章 红章 headline 新闻标签',
  note: '红色斜盖头条印章，双层边框和轻微油墨缺口，适合盖在标题旁',
  params: [pText('text', '文字', '头条'), pColor('accent', '印章色', RED)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', RED)
    c.save()
    c.rotate(rad(-10))
    const stamp = (): void => rrc(c, 0, 0, 142, 82, 14)
    cut(s, stamp, { w: 3.5, edge: '#FFF8F2' })
    stamp()
    stroke(c, col, 6)
    rrc(c, 0, 0, 122, 62, 10)
    stroke(c, rgba(col, 0.75), 2.2)
    text(s, s.str('text', '头条'), 0, 2, { size: 40, font: F.song, weight: 900, fill: col, sp: 10, maxW: 110 })
    for (const x of [-48, 39]) {
      rr(c, x, 25, 24, 3, 1.5)
      fill(c, rgba('#FFFFFF', 0.65))
    }
    c.restore()
  }
})

add({
  id: 'pk-news-exclusive-tag',
  name: '独家标签',
  still: true,
  box: [190, 110],
  at: [0.78, 0.2],
  kw: '独家 标签 exclusive 新闻 角标',
  note: '深蓝吊牌配金色描边，白色虚构新闻风格「独家」字样清晰醒目',
  params: [pText('text', '文字', '独家'), pColor('accent', '主色', NAVY)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', NAVY)
    c.save()
    c.rotate(rad(6))
    const tag = (): void => {
      c.beginPath()
      c.moveTo(-76, -32)
      c.lineTo(48, -32)
      c.quadraticCurveTo(74, -32, 74, -6)
      c.lineTo(74, 32)
      c.lineTo(-76, 32)
      c.lineTo(-96, 0)
      c.closePath()
    }
    cut(s, tag, { w: 4 })
    tag()
    fill(c, lg(c, 0, -32, 0, 32, shade(col, 0.28), col, shade(col, -0.28)))
    tag()
    stroke(c, GOLD, 2)
    circ(c, -67, 0, 6)
    fill(c, '#FFFFFF')
    text(s, s.str('text', '独家'), 4, 1, { size: 34, font: F.song, weight: 900, fill: '#FFFFFF', sp: 8, maxW: 112 })
    text(s, 'EXCLUSIVE', 5, 24, { size: 10, font: F.cond, weight: 900, fill: GOLD, sp: 1, maxW: 92 })
    c.restore()
  }
})

add({
  id: 'pk-news-rumor-stamp',
  name: '辟谣印章',
  still: true,
  box: [160, 160],
  at: [0.22, 0.62],
  kw: '辟谣 印章 谣言 核实 不实',
  note: '圆形辟谣印章，红白对比强，外圈虚构核验字样不指向任何真实机构',
  params: [pText('text', '文字', '辟谣'), pColor('accent', '印章色', RED)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', RED)
    c.save()
    c.rotate(rad(-8))
    const outer = (): void => circ(c, 0, 0, 66)
    cut(s, outer, { w: 3.8, edge: '#FFF8F2' })
    outer()
    stroke(c, col, 6)
    circ(c, 0, 0, 50)
    stroke(c, rgba(col, 0.75), 2.4)
    text(s, s.str('text', '辟谣'), 0, 3, { size: 37, font: F.song, weight: 900, fill: col, sp: 5, maxW: 92 })
    text(s, 'FACT CHECK', 0, -41, { size: 10, font: F.cond, weight: 900, fill: col, sp: 1, maxW: 80 })
    text(s, '已核验', 0, 43, { size: 11, weight: 900, fill: col, sp: 2, maxW: 60 })
    c.restore()
  }
})

add({
  id: 'pk-news-new-corner',
  name: '最新角标',
  still: true,
  box: [155, 100],
  at: [0.8, 0.14],
  kw: '最新 角标 new 更新 新闻',
  note: '右上角红色斜角标，适合贴在画面或信息卡的角上',
  params: [pText('text', '文字', '最新'), pColor('accent', '主色', RED)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', RED)
    c.save()
    c.rotate(rad(10))
    const flag = (): void => poly(c, [-70, -28, 70, -28, 52, 28, -70, 28])
    cut(s, flag, { w: 4 })
    flag()
    fill(c, lg(c, 0, -28, 0, 28, shade(col, 0.2), col, shade(col, -0.28)))
    text(s, s.str('text', '最新'), -2, 1, { size: 31, weight: 900, fill: '#FFFFFF', sp: 6, maxW: 100 })
    poly(c, [52, 28, 70, -28, 82, 11])
    fill(c, shade(col, -0.35))
    c.restore()
  }
})

add({
  id: 'pk-news-update-loop',
  name: '持续更新',
  still: true,
  box: [210, 105],
  at: [0.5, 0.82],
  kw: '持续更新 循环 更新 进展 追踪',
  note: '蓝色圆角更新牌，左侧双循环箭头，右侧文字「持续更新」',
  params: [pText('text', '文字', '持续更新'), pColor('accent', '主色', BLUE)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', BLUE)
    panel(s, 0, 0, 178, 58, 18, col)
    c.save()
    c.translate(-58, 0)
    loopArrow(c, 0, 0, 17, rad(210), rad(355))
    stroke(c, '#FFFFFF', 4)
    loopArrow(c, 0, 0, 17, rad(30), rad(175))
    stroke(c, GOLD, 4)
    c.restore()
    whiteText(s, s.str('text', '持续更新'), 29, 1, 23, 105)
  }
})

add({
  id: 'pk-news-press-pass',
  name: '记者证',
  still: true,
  box: [150, 195],
  at: [0.2, 0.66],
  kw: '记者证 采访 证件 新闻 工作证',
  note: '虚构记者证吊牌，头像和信息线条均为中性占位，不含真实媒体标识',
  params: [pText('text', '姓名', '记者'), pText('text2', '机构', 'NEWS'), pColor('accent', '顶栏色', BLUE)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', BLUE)
    c.beginPath()
    c.moveTo(-18, -76)
    c.quadraticCurveTo(0, -98, 18, -76)
    stroke(c, '#CBD5E1', 2.2)
    const card = (): void => rr(c, -54, -70, 108, 150, 12)
    cut(s, card, { w: 4 })
    card()
    fill(c, lg(c, 0, -70, 0, 80, '#FFFFFF', '#EEF5FF'))
    rr(c, -54, -70, 108, 32, 12)
    fill(c, lg(c, 0, -70, 0, -38, shade(col, 0.24), col))
    text(s, s.str('text2', 'NEWS'), 0, -53, { size: 17, font: F.cond, weight: 900, fill: '#FFFFFF', sp: 1, maxW: 76 })
    circ(c, 0, -8, 25)
    fill(c, rgba(col, 0.16))
    circ(c, 0, -15, 9)
    fill(c, rgba(INK, 0.35))
    c.beginPath()
    c.arc(0, 12, 18, PI, TAU)
    fill(c, rgba(INK, 0.35))
    text(s, s.str('text', '记者'), 0, 35, { size: 19, weight: 900, fill: INK, maxW: 66 })
    smallLines(s, -32, 54, [64, 48], 'rgba(23,32,51,0.18)')
  }
})

add({
  id: 'pk-news-clapboard',
  name: '新闻夹板',
  still: true,
  box: [185, 150],
  at: [0.78, 0.68],
  kw: '夹板 场记板 新闻 现场 记录',
  note: '深色新闻夹板带斜纹上盖和白色版面线，适合现场记录感',
  params: [pText('text', '文字', 'NEWS'), pColor('accent', '主色', BLUE)],
  draw: (s) => {
    const c = s.c
    c.save()
    c.rotate(rad(-5))
    const board = (): void => rr(c, -72, -42, 144, 92, 12)
    cut(s, board, { w: 4 })
    board()
    fill(c, lg(c, 0, -42, 0, 50, '#2F3B50', '#111827'))
    rr(c, -72, -58, 144, 28, 8)
    fill(c, '#FFFFFF')
    c.save()
    rr(c, -72, -58, 144, 28, 8)
    c.clip()
    c.rotate(rad(-24))
    c.fillStyle = '#111827'
    for (let x = -105; x < 110; x += 28) c.fillRect(x, -85, 13, 72)
    c.restore()
    // 上盖和板身之间的主色条
    rr(c, -72, -30, 144, 8, 0)
    fill(c, s.col('accent', BLUE))
    text(s, s.str('text', 'NEWS'), 0, -1, { size: 30, font: F.cond, weight: 900, fill: '#FFFFFF', sp: 2, maxW: 96 })
    smallLines(s, -52, 28, [104, 76], 'rgba(255,255,255,0.22)')
    c.restore()
  }
})

add({
  id: 'pk-news-weather',
  name: '天气提示',
  still: true,
  box: [190, 130],
  at: [0.23, 0.24],
  kw: '天气 提示 云 太阳 降雨 新闻服务',
  note: '圆角天气提示牌，太阳云朵和雨滴组合，适合民生新闻小提示',
  params: [pText('text', '文字', '天气提示'), pColor('accent', '主色', CYAN)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', CYAN)
    panel(s, 0, 0, 158, 80, 18, '#FFFFFF', rgba(col, 0.65))
    circ(c, -47, -12, 18)
    fill(c, lg(c, 0, -30, 0, 6, '#FFF3A0', GOLD))
    cloud(c, -22, -2, 58, 42)
    fill(c, lg(c, 0, -24, 0, 22, '#FFFFFF', '#D8EEFF'))
    for (const x of [-36, -20, -4]) {
      c.beginPath()
      c.moveTo(x, 24)
      c.quadraticCurveTo(x - 5, 34, x, 42)
      c.quadraticCurveTo(x + 5, 34, x, 24)
      fill(c, col)
    }
    text(s, s.str('text', '天气提示'), 37, 0, { size: 18, weight: 900, fill: INK, maxW: 78 })
  }
})

add({
  id: 'pk-news-social',
  name: '互动三连',
  still: true,
  box: [230, 105],
  at: [0.5, 0.82],
  kw: '点赞 评论 转发 互动 社交 新闻热议',
  note: '白色互动牌同时放置点赞、评论、转发三个图标，适合引导讨论',
  params: [pText('text', '文字', '热议'), pColor('accent', '主色', BLUE)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', BLUE)
    panel(s, 0, 0, 192, 58, 19, '#FFFFFF', rgba(col, 0.45))
    const xs = [-61, 0, 61]
    xs.forEach((x, i) => {
      circ(c, x, 0, 20)
      fill(c, i === 0 ? rgba(col, 0.16) : i === 1 ? rgba(GREEN, 0.16) : rgba(RED, 0.14))
    })
    // 赞
    poly(c, [-70, 2, -64, -13, -56, -10, -58, -1, -47, -1, -49, 13, -69, 13])
    fill(c, col)
    // 评论
    bubble(c, -15, -12, 30, 24, 8, -3, 20, 8)
    fill(c, GREEN)
    // 转发
    c.beginPath()
    c.moveTo(51, -4)
    c.lineTo(66, -15)
    c.lineTo(66, -7)
    c.quadraticCurveTo(82, -5, 82, 13)
    c.moveTo(66, -7)
    c.lineTo(66, 2)
    c.lineTo(51, -4)
    stroke(c, RED, 4)
    text(s, s.str('text', '热议'), 0, 42, { size: 16, weight: 900, fill: '#FFFFFF', st: [[rgba(INK, 0.85), 4]], maxW: 70 })
  }
})

add({
  id: 'pk-news-context-card',
  name: '背景资料',
  still: true,
  box: [235, 130],
  at: [0.5, 0.73],
  kw: '背景资料 资料卡 信息卡 解读 新闻',
  note: '蓝白资料卡，左上角「背景资料」标签，正文用占位线模拟摘要',
  params: [pText('text', '标题', '背景资料'), pColor('accent', '主色', BLUE)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', BLUE)
    const card = (): void => rr(c, -105, -50, 210, 100, 16)
    cut(s, card, { w: 4 })
    card()
    fill(c, lg(c, 0, -50, 0, 50, '#FFFFFF', '#EEF5FF'))
    rr(c, -88, -38, 92, 26, 8)
    fill(c, lg(c, 0, -38, 0, -12, shade(col, 0.25), col, shade(col, -0.18)))
    text(s, s.str('text', '背景资料'), -42, -25, { size: 15, weight: 900, fill: '#FFFFFF', maxW: 78 })
    smallLines(s, -86, 2, [166, 150, 118, 138], 'rgba(23,32,51,0.2)')
    rr(c, 42, -36, 44, 18, 6)
    fill(c, rgba(GOLD, 0.35))
    text(s, 'INFO', 64, -27, { size: 10, font: F.cond, weight: 900, fill: '#7A4D00', maxW: 36 })
  }
})
