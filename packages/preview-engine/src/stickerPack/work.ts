import type { StickerAssetDef } from '../stickers'
import {
  F,
  PI,
  TAU,
  c01,
  checkPts,
  circ,
  cut,
  drop,
  ease,
  fill,
  gear,
  glint,
  gloss,
  lg,
  lerp,
  noShadow,
  pColor,
  pText,
  pack,
  poly,
  popScale,
  rad,
  rgba,
  rnd,
  rr,
  rrc,
  scaleAt,
  seg,
  shade,
  spark,
  sparks,
  star,
  stroke,
  stripes,
  text,
  trim,
  type PackSpec,
  type S
} from './kit'
import * as K from './kit'

export const WORK_STICKERS: StickerAssetDef[] = []

const add = (spec: Omit<PackSpec, 'cat'>): void => {
  WORK_STICKERS.push(pack({ ...spec, cat: 'work' }))
}

const INK = '#263241'
const PAPER = '#FFF7E8'
const BLUE = '#4C7DFF'
const CYAN = '#3AC7D8'
const ORANGE = '#FF9D2E'
const YELLOW = '#FFD447'
const GREEN = '#39B872'
const RED = '#F15A58'
const PURPLE = '#8B6CFF'

function intro(s: S, dur = 0.48, delay = 0, y = 12): number {
  const u = ease.out3(s.in(dur, delay))
  const c = s.c
  c.globalAlpha *= c01(u * 1.35)
  c.translate(0, (1 - u) * y)
  scaleAt(c, 0, 0, Math.max(0.001, popScale(u, 0.22, 1.75)))
  return u
}

function label(s: S, x: number, y: number, w: number, h: number, col: string, str: string, size = 18): void {
  const c = s.c
  const path = (): void => rrc(c, x, y, w, h, h / 2)
  drop(s, 0.22, 5, 2)
  path()
  fill(c, lg(c, x - w / 2, y - h / 2, x + w / 2, y + h / 2, shade(col, 0.25), col, shade(col, -0.18)))
  noShadow(c)
  path()
  stroke(c, 'rgba(255,255,255,0.75)', 1.5)
  text(s, str, x, y + 0.5, { size, font: F.hei, weight: 900, fill: '#FFFFFF', st: [['rgba(0,0,0,0.22)', 3]], maxW: w - 18 })
}

function smallLine(c: CanvasRenderingContext2D, x: number, y: number, w: number, col = 'rgba(38,50,65,0.22)'): void {
  rr(c, x, y - 2, w, 4, 2)
  fill(c, col)
}

function card(s: S, x: number, y: number, w: number, h: number, r = 14, col = PAPER): void {
  const c = s.c
  const path = (): void => rr(c, x, y, w, h, r)
  drop(s, 0.22, 6, 3)
  path()
  fill(c, lg(c, x, y, x, y + h, shade(col, 0.45), col, shade(col, -0.04)))
  noShadow(c)
  path()
  stroke(c, '#FFFFFF', 2.2)
  path()
  stroke(c, 'rgba(38,50,65,0.12)', 1)
}

function stampShape(s: S, str: string, col: string, sub = '', angle = -0.16): void {
  const c = s.c
  c.save()
  intro(s, 0.3, 0, 0)
  c.rotate(angle)
  const path = (): void => rrc(c, 0, 0, 154, 74, 13)
  drop(s, 0.22, 5, 2)
  path()
  fill(c, rgba(col, 0.14))
  noShadow(c)
  path()
  stroke(c, col, 5)
  rrc(c, 0, 0, 134, 54, 8)
  stroke(c, rgba(col, 0.7), 1.8)
  text(s, str, 0, sub ? -7 : 0, { size: str.length > 2 ? 35 : 43, font: F.hei, weight: 950, fill: col, st: [['#FFFFFF', 5]], maxW: 118 })
  if (sub) text(s, sub, 0, 25, { size: 10, font: F.cond, weight: 800, fill: rgba(col, 0.88), sp: 2.2, maxW: 116 })
  c.restore()
}

function ringProgress(s: S, x: number, y: number, r: number, u: number, col: string, w = 8): void {
  const c = s.c
  circ(c, x, y, r)
  stroke(c, 'rgba(38,50,65,0.12)', w)
  c.beginPath()
  c.arc(x, y, r, -PI / 2, -PI / 2 + TAU * c01(u))
  stroke(c, col, w)
}

add({
  id: 'pk-work-badge',
  name: '工牌晃动',
  box: [160, 190],
  at: [0.18, 0.28],
  kw: '工牌 员工牌 职场 上班 打工人 badge',
  note: '挂绳垂下，工牌弹入后像刚走进办公室一样轻轻左右晃，头像和姓名条清晰可见',
  params: [pText('text', '姓名', '职场人'), pColor('accent', '主色', BLUE), pColor('lanyard', '挂绳色', '#596274')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', BLUE)
    c.save()
    intro(s)
    const swing = s.still ? 0 : s.osc(1.7) * 0.08
    c.rotate(swing)
    // 两股挂绳一直收进卡扣里
    c.beginPath()
    c.moveTo(-36, -92)
    c.lineTo(-5, -48)
    c.moveTo(36, -92)
    c.lineTo(5, -48)
    stroke(c, s.col('lanyard', '#596274'), 6)
    card(s, -58, -43, 116, 130, 15, '#F5FBFF')
    rrc(c, 0, -45, 32, 17, 6)
    fill(c, lg(c, -16, -54, 16, -36, '#C3CBD8', '#566072'))
    rrc(c, 0, -45, 14, 5, 2.5)
    fill(c, '#3A4252')
    circ(c, -30, 0, 19)
    fill(c, lg(c, -49, -19, -11, 19, shade(col, 0.3), col))
    text(s, 'ID', -30, 0, { size: 14, font: F.cond, weight: 900, fill: '#FFFFFF' })
    text(s, s.str('text', '职场人'), 23, 0, { size: 18, font: F.hei, weight: 900, fill: INK, maxW: 56 })
    smallLine(c, -42, 34, 84, rgba(col, 0.35))
    smallLine(c, -42, 50, 58)
    label(s, 0, 72, 76, 22, col, 'ON DUTY', 11)
    glint(s, () => rr(c, -58, -43, 116, 130, 15), s.ph(2.8), 70, 13, 0.45)
    c.restore()
  }
})

add({
  id: 'pk-work-coffee',
  name: '续命咖啡',
  box: [150, 170],
  at: [0.78, 0.35],
  kw: '咖啡 上班 续命 提神 热气 杯子',
  note: '咖啡杯弹出，热气三缕慢慢上升摇摆，杯身高光扫过，适合打工人日常 vlog',
  params: [pText('text', '杯套文字', '续命'), pColor('accent', '杯套色', ORANGE)],
  draw: (s) => {
    const c = s.c
    c.save()
    intro(s)
    for (let i = 0; i < 3; i += 1) {
      const ph = s.still ? 0.45 + i * 0.1 : (s.ph(1.9, i * 0.23))
      const x = -28 + i * 28 + Math.sin(ph * TAU) * 5
      c.save()
      c.globalAlpha *= 0.18 + 0.45 * Math.sin(ph * PI)
      c.beginPath()
      c.moveTo(x, -52)
      c.bezierCurveTo(x - 15, -70, x + 18, -83, x + 2, -104)
      stroke(c, '#FFFFFF', 5)
      c.beginPath()
      c.moveTo(x, -52)
      c.bezierCurveTo(x - 15, -70, x + 18, -83, x + 2, -104)
      stroke(c, rgba(s.col('accent', ORANGE), 0.5), 2)
      c.restore()
    }
    const cup = (): void => {
      c.beginPath()
      c.moveTo(-49, -44)
      c.lineTo(49, -44)
      c.lineTo(34, 72)
      c.quadraticCurveTo(0, 84, -34, 72)
      c.closePath()
    }
    cut(s, cup, { w: 3.5 })
    cup()
    fill(c, lg(c, 0, -44, 0, 80, '#FFFFFF', '#E9EDF2'))
    rr(c, -55, -59, 110, 18, 7)
    fill(c, lg(c, 0, -59, 0, -41, '#FFFFFF', '#D9DEE7'))
    rr(c, -42, -12, 84, 46, 12)
    fill(c, lg(c, -42, -12, 42, 34, shade(s.col('accent', ORANGE), 0.22), s.col('accent', ORANGE), shade(s.col('accent', ORANGE), -0.2)))
    text(s, s.str('text', '续命'), 0, 11, { size: 26, font: F.hei, weight: 950, fill: '#FFFFFF', st: [['rgba(0,0,0,0.2)', 3]], maxW: 70 })
    gloss(s, cup, -40, 28, 0.22)
    c.restore()
  }
})

add({
  id: 'pk-work-alarm',
  name: '闹钟响铃',
  box: [170, 170],
  at: [0.2, 0.22],
  kw: '闹钟 早起 上班 响铃 迟到 时间',
  note: '复古闹钟弹入后高频抖动，两侧铃声波纹一圈圈扩散，提醒上班别迟到',
  params: [pText('text', '时间', '08:55'), pColor('accent', '钟色', RED)],
  draw: (s) => {
    const c = s.c
    c.save()
    intro(s)
    const shake = s.still ? 0 : Math.sin(s.t * 42) * 2.2
    c.translate(shake, 0)
    for (let i = 0; i < 2; i += 1) {
      const side = i ? 1 : -1
      const u = s.still ? 0.6 : s.ph(0.9, i * 0.18)
      c.save()
      c.globalAlpha *= 1 - u
      c.beginPath()
      c.arc(side * 58, -38, 16 + u * 28, -PI * 0.45, PI * 0.45, i === 0)
      stroke(c, rgba(s.col('accent', RED), 0.75), 3 * (1 - u * 0.6))
      c.restore()
    }
    circ(c, -34, -54, 23)
    fill(c, lg(c, -54, -75, -14, -34, shade(s.col('accent', RED), 0.35), s.col('accent', RED)))
    circ(c, 34, -54, 23)
    fill(c, lg(c, 14, -75, 54, -34, shade(s.col('accent', RED), 0.35), s.col('accent', RED)))
    circ(c, 0, 0, 57)
    drop(s, 0.32, 10, 4)
    fill(c, lg(c, -40, -50, 40, 56, shade(s.col('accent', RED), 0.25), s.col('accent', RED), shade(s.col('accent', RED), -0.22)))
    noShadow(c)
    circ(c, 0, 0, 43)
    fill(c, '#FFF9ED')
    ringProgress(s, 0, 0, 34, 0.72, s.col('accent', RED), 3.6)
    text(s, s.str('text', '08:55'), 0, 3, { size: 23, font: F.cond, weight: 900, fill: INK, maxW: 66 })
    stroke(c, '#616875', 4)
    c.beginPath()
    c.moveTo(-28, 58)
    c.lineTo(-45, 77)
    c.moveTo(28, 58)
    c.lineTo(45, 77)
    stroke(c, '#616875', 5)
    c.restore()
  }
})

add({
  id: 'pk-work-punch',
  name: '打卡成功',
  box: [210, 155],
  at: [0.5, 0.22],
  kw: '打卡 上班 考勤 成功 打卡机 clock in',
  note: '打卡机从下方弹出，考勤卡从上面插进卡槽后一声盖章，屏幕跳出「已打卡」和绿色勾',
  params: [pText('text', '屏幕文字', '已打卡'), pColor('accent', '主色', GREEN), pColor('body', '机身色', '#F2F4F7')],
  draw: (s) => {
    const c = s.c
    c.save()
    intro(s)
    c.translate(0, 10)
    // 考勤卡插进卡槽：下半截被机身挡住
    const insert = s.still ? 1 : ease.out3(seg(s.t, 0.35, 0.9))
    c.save()
    c.translate(0, lerp(-28, 0, insert))
    card(s, -30, -86, 60, 70, 6, '#DCEBFF')
    text(s, '9:00', 0, -69, { size: 17, font: F.cond, weight: 900, fill: BLUE })
    smallLine(c, -18, -55, 36, rgba(BLUE, 0.3))
    c.restore()
    card(s, -76, -42, 152, 106, 18, s.col('body', '#F2F4F7'))
    rr(c, -42, -48, 84, 10, 5)
    fill(c, '#3A4252')
    rr(c, -58, -26, 116, 36, 9)
    fill(c, '#202837')
    text(s, s.str('text', '已打卡'), 0, -7, { size: 23, font: F.hei, weight: 900, fill: '#A8FFBD', maxW: 96 })
    const pts = checkPts(0, 38, 34)
    trim(c, pts, s.still ? 1 : ease.out3(seg(s.t, 0.85, 1.15)))
    stroke(c, s.col('accent', GREEN), 7)
    sparks(s, { n: 12, x: 37, y: 27, t0: 1.08, r1: 34, colors: [s.col('accent', GREEN), YELLOW, '#FFFFFF'], seed: 12 })
    c.restore()
  }
})

add({
  id: 'pk-work-briefcase',
  name: '公文包',
  box: [175, 150],
  at: [0.75, 0.55],
  kw: '公文包 商务 职场 上班 出差 briefcase',
  note: '公文包落地回弹，翻盖带缝线、金属扣发亮，常驻时轻微上下晃动像刚拎起来',
  params: [pText('text', '标签', 'BUSINESS'), pColor('accent', '皮革色', '#A96A3A'), pColor('metal', '金属扣色', '#E9C25A')],
  draw: (s) => {
    const c = s.c
    c.save()
    intro(s)
    c.translate(0, s.still ? 0 : s.osc(2.2) * 2)
    const col = s.col('accent', '#A96A3A')
    const metal = s.col('metal', '#E9C25A')
    rr(c, -31, -58, 62, 26, 10)
    stroke(c, shade(col, -0.35), 7)
    const body = (): void => rr(c, -72, -40, 144, 94, 15)
    cut(s, body, { w: 3.4 })
    body()
    fill(c, lg(c, -70, -40, 70, 54, shade(col, 0.2), col, shade(col, -0.28)))
    // 翻盖
    c.beginPath()
    c.moveTo(-72, -25)
    c.arcTo(-72, -40, -57, -40, 15)
    c.lineTo(57, -40)
    c.arcTo(72, -40, 72, -25, 15)
    c.lineTo(72, -10)
    c.quadraticCurveTo(0, 16, -72, -10)
    c.closePath()
    fill(c, lg(c, 0, -40, 0, 8, shade(col, 0.16), shade(col, -0.14)))
    stroke(c, rgba('#000000', 0.22), 1.6)
    c.beginPath()
    c.moveTo(-66, -15)
    c.quadraticCurveTo(0, 9, 66, -15)
    c.setLineDash([5, 4])
    stroke(c, rgba('#FFFFFF', 0.5), 1.6)
    c.setLineDash([])
    rrc(c, 0, 3, 26, 22, 5)
    fill(c, lg(c, -13, -8, 13, 14, shade(metal, 0.45), metal, shade(metal, -0.3)))
    circ(c, 0, 5, 3.4)
    fill(c, shade(metal, -0.55))
    text(s, s.str('text', 'BUSINESS'), 0, 35, { size: 13, font: F.cond, weight: 900, fill: 'rgba(255,255,255,0.85)', sp: 1.8, maxW: 112 })
    glint(s, body, s.ph(3), 80, 12, 0.45)
    c.restore()
  }
})

add({
  id: 'pk-work-screen',
  name: '弹窗提醒',
  box: [215, 160],
  at: [0.54, 0.32],
  kw: '电脑 屏幕 弹窗 消息 提醒 办公',
  note: '电脑屏幕亮起，右上角消息弹窗滑入并轻轻呼吸，适合办公桌面叠加',
  params: [pText('text', '弹窗文字', '新任务来了'), pColor('accent', '弹窗色', BLUE), pColor('screen', '屏幕色', '#182236')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', BLUE)
    const screen = s.col('screen', '#182236')
    c.save()
    intro(s)
    card(s, -82, -52, 164, 104, 12, '#DDE7F5')
    rr(c, -66, -36, 132, 72, 8)
    fill(c, lg(c, -66, -36, 66, 36, screen, shade(screen, 0.14)))
    smallLine(c, -48, -6, 62, 'rgba(255,255,255,0.22)')
    smallLine(c, -48, 8, 86, 'rgba(255,255,255,0.18)')
    smallLine(c, -48, 22, 45, 'rgba(255,255,255,0.15)')
    rr(c, -16, 53, 32, 23, 4)
    fill(c, '#768292')
    rr(c, -54, 74, 108, 8, 4)
    fill(c, '#A5ADBA')
    const u = s.still ? 1 : ease.out3(seg(s.t, 0.55, 0.95))
    c.save()
    c.translate((1 - u) * 54, -4 + (s.still ? 0 : s.osc(1.8) * 1.2))
    c.globalAlpha *= u
    rrc(c, 36, -32, 118, 40, 12)
    drop(s, 0.35, 9, 4)
    fill(c, lg(c, -23, -52, 95, -12, shade(col, 0.24), col))
    noShadow(c)
    circ(c, -8, -32, 10)
    fill(c, '#FFFFFF')
    text(s, '!', -8, -31.5, { size: 16, font: F.black, weight: 900, fill: col })
    text(s, s.str('text', '新任务来了'), 8, -31.5, { size: 16, font: F.hei, weight: 900, fill: '#FFFFFF', align: 'left', maxW: 82 })
    c.restore()
    c.restore()
  }
})

add({
  id: 'pk-work-mail',
  name: '邮件飞入',
  box: [185, 145],
  at: [0.28, 0.36],
  kw: '邮件 邮箱 信封 飞入 offer 通知',
  note: '信封沿弧线飞入停住，信封口张开冒出一颗星，常驻时小幅漂浮',
  params: [pText('text', '提示', 'OFFER'), pColor('accent', '信封色', CYAN)],
  draw: (s) => {
    const c = s.c
    const u = s.still ? 1 : ease.out3(s.in(0.75))
    c.save()
    c.globalAlpha *= c01(u * 1.4)
    c.translate(lerp(-120, 0, u), lerp(-35, s.still ? 0 : s.osc(2.3) * 2, u))
    c.rotate(lerp(rad(-18), 0, u))
    const env = (): void => rr(c, -68, -39, 136, 78, 12)
    cut(s, env, { w: 3.2 })
    env()
    fill(c, lg(c, -68, -39, 68, 39, '#FFFFFF', '#E9F9FF'))
    poly(c, [-64, -34, 0, 10, 64, -34])
    stroke(c, rgba(s.col('accent', CYAN), 0.55), 3)
    poly(c, [-64, 34, -8, -5, 0, 2, 8, -5, 64, 34])
    stroke(c, rgba(INK, 0.22), 2.2)
    label(s, 0, 45, 82, 28, s.col('accent', CYAN), s.str('text', 'OFFER'), 15)
    spark(c, 45, -42, 12, 0.22, s.t)
    fill(c, YELLOW)
    c.restore()
  }
})

add({
  id: 'pk-work-calendar',
  name: '日历翻页',
  box: [165, 170],
  at: [0.78, 0.24],
  kw: '日历 排期 截止日期 deadline 翻页 日期',
  note: '日历卡弹出，上方红条固定，纸页翻过一张露出 DDL 日期',
  params: [pText('text', '日期', 'DDL'), pColor('accent', '主色', RED)],
  draw: (s) => {
    const c = s.c
    c.save()
    intro(s)
    card(s, -60, -62, 120, 128, 14, '#FFFDF8')
    rr(c, -60, -62, 120, 28, 14)
    fill(c, lg(c, 0, -62, 0, -34, shade(s.col('accent', RED), 0.22), s.col('accent', RED)))
    for (let i = 0; i < 2; i += 1) {
      rr(c, -35 + i * 70, -75, 12, 28, 6)
      fill(c, '#566070')
    }
    const flip = s.still ? 1 : seg(s.t, 0.45, 1.05)
    c.save()
    c.translate(0, -6)
    c.scale(1, Math.max(0.08, Math.cos(flip * PI * 0.5)))
    rr(c, -45, -18, 90, 42, 7)
    fill(c, '#EEF3F8')
    c.restore()
    text(s, s.str('text', 'DDL'), 0, 8, { size: 37, font: F.black, weight: 900, fill: s.col('accent', RED), maxW: 82 })
    text(s, 'TODAY', 0, 42, { size: 12, font: F.cond, weight: 900, fill: rgba(INK, 0.55), sp: 2 })
    c.restore()
  }
})

add({
  id: 'pk-work-todo',
  name: '待办打勾',
  box: [205, 165],
  at: [0.52, 0.25],
  kw: '待办 清单 todo 任务 完成 打勾 checklist',
  note: '待办清单从左滑入，三项任务依次被打勾，最后整张卡轻轻点头',
  params: [pText('text', '标题', '今日待办'), pColor('accent', '勾选色', GREEN)],
  draw: (s) => {
    const c = s.c
    c.save()
    intro(s)
    card(s, -86, -62, 172, 124, 18, '#FFFCF3')
    text(s, s.str('text', '今日待办'), -62, -38, { size: 20, font: F.hei, weight: 900, fill: INK, align: 'left', maxW: 120 })
    for (let i = 0; i < 3; i += 1) {
      const y = -10 + i * 30
      rr(c, -64, y - 9, 18, 18, 5)
      fill(c, 'rgba(38,50,65,0.08)')
      stroke(c, 'rgba(38,50,65,0.18)', 1.3)
      smallLine(c, -36, y, i === 1 ? 74 : 98, 'rgba(38,50,65,0.24)')
      const u = s.still ? 1 : ease.out3(seg(s.t, 0.5 + i * 0.28, 0.82 + i * 0.28))
      if (u > 0) {
        trim(c, checkPts(-55, y, 18), u)
        stroke(c, s.col('accent', GREEN), 4)
      }
    }
    sparks(s, { n: 10, x: 57, y: 48, t0: 1.35, r1: 28, colors: [s.col('accent', GREEN), YELLOW], seed: 19, kind: 'star' })
    c.restore()
  }
})

add({
  id: 'pk-work-clip',
  name: '回形针',
  box: [135, 165],
  at: [0.22, 0.52],
  kw: '回形针 附件 文件 办公 文具 paperclip',
  note: '金属回形针从上方掉下夹住纸角，常驻时有轻微弹性晃动和金属扫光',
  params: [pText('text', '小字', '附件'), pColor('accent', '金属色', '#7B8EA8'), pColor('paper', '纸色', '#FFFDF7')],
  draw: (s) => {
    const c = s.c
    c.save()
    intro(s)
    c.rotate((s.still ? 0 : s.osc(2) * 0.04) + rad(-10))
    card(s, -35, -39, 90, 110, 9, s.col('paper', '#FFFDF7'))
    smallLine(c, 14, -8, 30)
    smallLine(c, 14, 8, 24)
    smallLine(c, -20, 46, 58)
    text(s, s.str('text', '附件'), 24, 30, { size: 15, font: F.hei, weight: 900, fill: rgba(INK, 0.6), maxW: 44 })
    const col = s.col('accent', '#7B8EA8')
    // 回形针：三个 U 形弯套在一起
    const wire = (): void => {
      c.beginPath()
      c.moveTo(9, -18)
      c.lineTo(9, 30)
      c.arc(0, 30, 9, 0, PI)
      c.lineTo(-9, -34)
      c.arc(5.5, -34, 14.5, PI, 0)
      c.lineTo(20, 38)
      c.arc(0, 38, 20, 0, PI)
      c.lineTo(-20, -20)
    }
    c.save()
    c.translate(-15, -30 + (s.still ? 0 : (1 - ease.out3(seg(s.t, 0.15, 0.55))) * -40))
    wire()
    drop(s, 0.3, 4, 2)
    stroke(c, '#FFFFFF', 9)
    noShadow(c)
    wire()
    stroke(c, lg(c, -20, -48, 20, 58, shade(col, 0.45), col, shade(col, -0.3)), 5)
    c.restore()
    c.restore()
  }
})

add({
  id: 'pk-work-calculator',
  name: '计算器',
  box: [155, 180],
  at: [0.2, 0.38],
  kw: '计算器 算账 报价 预算 财务 calculator',
  note: '计算器按键逐个亮起，屏幕数字从 0 滚到默认金额，适合报价预算类口播',
  params: [pText('text', '金额', '¥9527'), pColor('accent', '主色', CYAN), pColor('body', '机身色', '#3B475A'), pColor('op', '运算键色', ORANGE)],
  draw: (s) => {
    const c = s.c
    c.save()
    intro(s)
    card(s, -58, -78, 116, 156, 17, s.col('body', '#3B475A'))
    rr(c, -46, -66, 92, 36, 8)
    fill(c, '#14202C')
    const u = s.still ? 1 : ease.out3(seg(s.t, 0.45, 1.7))
    text(s, K.countUp(s.str('text', '¥9527'), u), 40, -47, { size: 24, font: F.cond, weight: 900, fill: '#B9FFD8', align: 'right', maxW: 82 })
    const ops = ['÷', '×', '−', '=']
    for (let j = 0; j < 4; j += 1) {
      for (let i = 0; i < 4; i += 1) {
        const k = j * 4 + i
        const on = s.still ? (k === 9 ? 1 : 0) : Math.max(0, 1 - Math.abs(s.t - (0.55 + k * 0.07)) * 5)
        const x = -46 + i * 24
        const y = -20 + j * 23
        const base = i === 3 ? s.col('op', ORANGE) : '#F4F7FA'
        rr(c, x, y, 20, 18, 5)
        fill(c, on > 0 ? K.mix(base, s.col('accent', CYAN), 0.35 + on * 0.55) : base)
        stroke(c, 'rgba(0,0,0,0.2)', 1)
        if (i === 3) {
          text(s, ops[j], x + 10, y + 9.5, { size: 14, font: F.black, weight: 900, fill: '#FFFFFF' })
        } else {
          circ(c, x + 10, y + 9, 2.6)
          fill(c, 'rgba(38,50,65,0.55)')
        }
      }
    }
    c.restore()
  }
})

add({
  id: 'pk-work-salary',
  name: '工资到账',
  box: [180, 190],
  at: [0.74, 0.3],
  kw: '工资 薪水 钱袋 到账 money salary 发薪',
  note: '钱袋从上方砸下弹起，金币从袋口蹦出，底部标签显示工资到账',
  params: [pText('text', '文案', '工资到账'), pColor('accent', '钱袋色', '#D8A84A'), pColor('tag', '标签色', GREEN)],
  draw: (s) => {
    const c = s.c
    c.save()
    intro(s)
    const bounce = s.still ? 0 : Math.abs(s.osc(1.8)) * 1.8
    c.translate(0, -bounce)
    const col = s.col('accent', '#D8A84A')
    c.beginPath()
    c.moveTo(-26, -52)
    c.quadraticCurveTo(-8, -42, 0, -54)
    c.quadraticCurveTo(10, -42, 26, -52)
    c.lineTo(14, -26)
    c.lineTo(-14, -26)
    c.closePath()
    fill(c, lg(c, -24, -54, 24, -26, shade(col, 0.35), col))
    stroke(c, '#FFFFFF', 2.5)
    const bag = (): void => {
      c.beginPath()
      c.moveTo(-18, -29)
      c.bezierCurveTo(-67, -10, -62, 68, 0, 72)
      c.bezierCurveTo(62, 68, 67, -10, 18, -29)
      c.closePath()
    }
    cut(s, bag, { w: 3.5 })
    bag()
    fill(c, lg(c, -56, -30, 50, 74, shade(col, 0.32), col, shade(col, -0.2)))
    // 扎口绳
    c.beginPath()
    c.moveTo(-20, -28)
    c.quadraticCurveTo(0, -20, 20, -28)
    stroke(c, shade(col, -0.45), 7)
    c.beginPath()
    c.moveTo(10, -24)
    c.quadraticCurveTo(30, -18, 27, -2)
    stroke(c, shade(col, -0.45), 3.5)
    text(s, '￥', 0, 22, { size: 50, font: F.black, weight: 900, fill: '#FFFFFF', st: [[shade(col, -0.3), 4]] })
    for (let i = 0; i < 5; i += 1) {
      const u = s.still ? rnd(i, 6) : s.ph(1.4, i * 0.17)
      const x = -52 + i * 26 + Math.sin(u * TAU) * 4
      const y = -80 + u * 30
      circ(c, x, y, 9)
      fill(c, lg(c, x - 9, y - 9, x + 9, y + 9, '#FFF0A6', '#E3A72B'))
      stroke(c, '#B9801C', 1.6)
      text(s, '￥', x, y + 0.5, { size: 10, font: F.black, weight: 900, fill: '#8A5A10' })
    }
    label(s, 0, 86, 112, 28, s.col('tag', GREEN), s.str('text', '工资到账'), 15)
    c.restore()
  }
})

add({
  id: 'pk-work-raise',
  name: '加薪箭头',
  box: [195, 165],
  at: [0.5, 0.23],
  kw: '加薪 涨薪 上升 箭头 收入 职场',
  note: '数字从 0 滚到加薪百分比，折线箭头一路向上冲出去，常驻时箭头尖轻轻脉冲',
  params: [pText('text', '涨幅', '+30%'), pColor('accent', '箭头色', GREEN), pColor('card', '卡片色', '#F6FFF8')],
  draw: (s) => {
    const c = s.c
    c.save()
    intro(s)
    const col = s.col('accent', GREEN)
    card(s, -80, -52, 160, 104, 18, s.col('card', '#F6FFF8'))
    for (let i = 0; i < 3; i += 1) smallLine(c, -64, -4 + i * 17, 128, 'rgba(38,50,65,0.07)')
    const u = s.still ? 1 : ease.out3(seg(s.t, 0.35, 1.05))
    const line: Array<[number, number]> = [[-62, 36], [-30, 10], [-8, 24], [48, -28]]
    trim(c, line, u)
    stroke(c, lg(c, -62, 36, 48, -28, shade(col, 0.3), col), 11)
    const tip = K.along(line, u)
    c.save()
    c.translate(tip.x, tip.y)
    c.rotate(tip.a)
    const pulse = s.still ? 1 : 1 + Math.max(0, s.osc(1.2)) * 0.14
    c.scale(pulse, pulse)
    poly(c, [20, 0, -5, -15, -5, 15])
    fill(c, col)
    stroke(c, col, 3)
    c.restore()
    text(s, K.countUp(s.str('text', '+30%'), u), -34, -25, { size: 32, font: F.black, weight: 900, fill: col, st: [['#FFFFFF', 6]], maxW: 84 })
    spark(c, 70, -54, 10 + (s.still ? 0 : s.osc(1.2) * 2), 0.22, s.t)
    fill(c, YELLOW)
    c.restore()
  }
})

add({
  id: 'pk-work-kpi',
  name: 'KPI进度',
  box: [170, 170],
  at: [0.2, 0.25],
  kw: 'KPI 进度 指标 环形 业绩 目标',
  note: '环形 KPI 进度条从零转到 82%，中间数字同步出现，外圈有轻微脉冲',
  params: [pText('text', '数值', '82%'), pColor('accent', '进度色', BLUE)],
  draw: (s) => {
    const c = s.c
    c.save()
    intro(s)
    const u = s.still ? 1 : ease.out3(seg(s.t, 0.4, 1.4))
    circ(c, 0, 0, 67 + (s.still ? 0 : Math.max(0, s.osc(1.6)) * 2))
    fill(c, 'rgba(255,255,255,0.78)')
    ringProgress(s, 0, 0, 53, u * 0.82, s.col('accent', BLUE), 11)
    text(s, 'KPI', 0, -13, { size: 18, font: F.cond, weight: 900, fill: rgba(INK, 0.58), sp: 2 })
    text(s, s.str('text', '82%'), 0, 17, { size: 34, font: F.black, weight: 900, fill: INK, maxW: 78 })
    sparks(s, { n: 8, x: 44, y: -35, t0: 1.25, r1: 25, colors: [s.col('accent', BLUE), YELLOW], seed: 30, kind: 'line' })
    c.restore()
  }
})

add({
  id: 'pk-work-trophy',
  name: '职场奖杯',
  box: [170, 185],
  at: [0.78, 0.22],
  kw: '奖杯 优秀 员工 表彰 第一名 trophy',
  note: '金色奖杯弹出旋转一点点，彩色小星星围绕闪烁，底座写优秀员工',
  params: [pText('text', '底座文字', '优秀员工'), pColor('accent', '奖杯色', '#E9B640')],
  draw: (s) => {
    const c = s.c
    c.save()
    intro(s)
    c.rotate(s.still ? 0 : s.osc(2.5) * 0.035)
    const col = s.col('accent', '#E9B640')
    c.beginPath()
    c.moveTo(-38, -54)
    c.lineTo(38, -54)
    c.bezierCurveTo(36, 5, 22, 28, 0, 32)
    c.bezierCurveTo(-22, 28, -36, 5, -38, -54)
    c.closePath()
    drop(s, 0.3, 9, 4)
    fill(c, lg(c, -38, -54, 38, 32, '#FFF0A7', col, '#A76B16'))
    noShadow(c)
    c.beginPath()
    c.arc(-41, -31, 25, -PI / 2, PI / 2, true)
    stroke(c, col, 8)
    c.beginPath()
    c.arc(41, -31, 25, -PI / 2, PI / 2)
    stroke(c, col, 8)
    rr(c, -10, 29, 20, 34, 4)
    fill(c, shade(col, -0.15))
    rr(c, -44, 58, 88, 26, 8)
    fill(c, '#59412D')
    text(s, s.str('text', '优秀员工'), 0, 72, { size: 14, font: F.hei, weight: 900, fill: '#FFE8A0', maxW: 76 })
    star(c, 0, -23, 16, 7, 5)
    fill(c, '#FFFFFF')
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * TAU + (s.still ? 0 : s.t * 0.5)
      spark(c, Math.cos(a) * 67, -12 + Math.sin(a) * 54, 8, 0.22, a)
      fill(c, i % 2 ? PURPLE : YELLOW)
    }
    c.restore()
  }
})

add({
  id: 'pk-work-idea',
  name: '灵感灯泡',
  box: [160, 180],
  at: [0.76, 0.2],
  kw: '点子 灵感 灯泡 想法 创意 idea',
  note: '灯泡先暗后亮，暖黄色光晕呼吸，周围小光线依次弹出',
  params: [pText('text', '文字', 'IDEA'), pColor('accent', '光色', YELLOW), pColor('base', '灯头色', '#8A93A3')],
  draw: (s) => {
    const c = s.c
    c.save()
    intro(s)
    c.translate(0, 8)
    const col = s.col('accent', YELLOW)
    const base = s.col('base', '#8A93A3')
    const on = s.still ? 1 : ease.out3(seg(s.t, 0.42, 0.82))
    if (on > 0) {
      circ(c, 0, -28, 58)
      fill(c, rgba(col, on * (0.2 + (s.still ? 0 : Math.max(0, s.osc(1.8)) * 0.1))))
    }
    for (let i = 0; i < 7; i += 1) {
      const u = s.still ? 1 : seg(s.t, 0.62 + i * 0.03, 0.95 + i * 0.03)
      const a = -PI - 0.12 + (i / 6) * (PI + 0.24)
      c.beginPath()
      c.moveTo(Math.cos(a) * 52, -28 + Math.sin(a) * 52)
      c.lineTo(Math.cos(a) * (52 + 17 * u), -28 + Math.sin(a) * (52 + 17 * u))
      stroke(c, rgba(col, u), 4)
    }
    const glass = (): void => {
      c.beginPath()
      c.moveTo(-18, 30)
      c.bezierCurveTo(-18, 14, -40, 4, -40, -24)
      c.arc(0, -24, 40, PI, 0)
      c.bezierCurveTo(40, 4, 18, 14, 18, 30)
      c.closePath()
    }
    glass()
    drop(s, 0.25, 9, 3)
    fill(c, lg(c, -25, -60, 25, 28, K.mix('#C9CFD8', '#FFF9CC', on), K.mix('#9AA3B2', col, on), K.mix('#7D8696', '#F3A93B', on)))
    noShadow(c)
    glass()
    stroke(c, '#FFFFFF', 2.4)
    // 灯丝
    poly(c, [-8, 30, -11, 8, -5, 14, 0, 7, 5, 14, 11, 8, 8, 30], false)
    stroke(c, rgba('#A85F10', 0.7), 2.2)
    c.beginPath()
    c.arc(0, -24, 31, PI * 1.08, PI * 1.36)
    stroke(c, 'rgba(255,255,255,0.85)', 4.5)
    rr(c, -19, 29, 38, 25, 4)
    fill(c, lg(c, -19, 29, 19, 29, shade(base, -0.2), shade(base, 0.4), shade(base, -0.25)))
    for (let i = 0; i < 3; i += 1) {
      c.beginPath()
      c.moveTo(-19, 37 + i * 6.5)
      c.lineTo(19, 34 + i * 6.5)
      stroke(c, shade(base, -0.45), 1.8)
    }
    rr(c, -8, 53, 16, 8, 3)
    fill(c, '#3A4150')
    text(s, s.str('text', 'IDEA'), 0, -26, { size: 17, font: F.cond, weight: 900, fill: rgba(INK, 0.75), sp: 1.4, maxW: 60 })
    c.restore()
  }
})

add({
  id: 'pk-work-gears',
  name: '协作齿轮',
  box: [185, 160],
  at: [0.22, 0.62],
  kw: '协作 配合 齿轮 团队 流程 管理',
  note: '三枚齿轮互相咬合反向转动，底部团队协作标签轻微浮动',
  params: [pText('text', '标签', '协作中'), pColor('accent', '主色', BLUE)],
  draw: (s) => {
    const c = s.c
    c.save()
    intro(s)
    const rot = s.still ? 0.2 : s.t * 1.2
    const items: Array<[number, number, number, string, number]> = [[-33, -12, 35, s.col('accent', BLUE), rot], [35, -12, 31, CYAN, -rot * 1.25], [0, 37, 28, ORANGE, -rot * 0.9]]
    for (const [x, y, r, col, a] of items) {
      c.save()
      c.translate(x, y)
      c.rotate(a)
      gear(c, 0, 0, r, r * 0.78, 10, 0, r * 0.32)
      drop(s, 0.26, 7, 3)
      c.fillStyle = lg(c, -r, -r, r, r, shade(col, 0.35), col, shade(col, -0.25))
      c.fill('evenodd')
      noShadow(c)
      gear(c, 0, 0, r, r * 0.78, 10, 0, r * 0.32)
      c.strokeStyle = 'rgba(255,255,255,0.6)'
      c.lineWidth = 1.5
      c.stroke()
      c.restore()
    }
    label(s, 0, 74, 96, 27, s.col('accent', BLUE), s.str('text', '协作中'), 15)
    c.restore()
  }
})

add({
  id: 'pk-work-phone',
  name: '电话铃响',
  box: [160, 175],
  at: [0.76, 0.48],
  kw: '电话 铃声 客户 来电 销售 沟通 phone',
  note: '复古拨盘电话的听筒抖动响铃，两侧声波不断扩散，下面写来电人',
  params: [pText('text', '来电', '客户来电'), pColor('accent', '电话色', ORANGE), pColor('dial', '拨盘色', '#FFF7E8')],
  draw: (s) => {
    const c = s.c
    c.save()
    intro(s)
    const col = s.col('accent', ORANGE)
    const shake = s.still ? 0 : Math.sin(s.t * 32) * 2
    c.translate(shake, 0)
    for (let i = 0; i < 2; i += 1) {
      const side = i ? 1 : -1
      const u = s.still ? 0.5 : s.ph(0.85, i * 0.2)
      c.save()
      c.globalAlpha *= 1 - u
      c.beginPath()
      c.arc(side * 60, -24, 12 + u * 22, side > 0 ? -PI * 0.35 : PI * 0.65, side > 0 ? PI * 0.35 : PI * 1.35)
      stroke(c, rgba(col, 0.8), 3.2)
      c.restore()
    }
    const body = (): void => {
      c.beginPath()
      c.moveTo(-30, -12)
      c.lineTo(30, -12)
      c.quadraticCurveTo(38, -12, 40, -4)
      c.lineTo(52, 50)
      c.quadraticCurveTo(54, 62, 42, 62)
      c.lineTo(-42, 62)
      c.quadraticCurveTo(-54, 62, -52, 50)
      c.lineTo(-40, -4)
      c.quadraticCurveTo(-38, -12, -30, -12)
      c.closePath()
    }
    cut(s, body, { w: 3 })
    body()
    fill(c, lg(c, -52, -12, 52, 62, shade(col, 0.2), col, shade(col, -0.25)))
    for (const side of [-1, 1]) {
      rr(c, side * 24 - 6, -28, 12, 18, 3)
      fill(c, shade(col, -0.25))
    }
    // 听筒：弧形握把 + 两头
    c.save()
    c.translate(0, s.still ? 0 : -Math.abs(Math.sin(s.t * 32)) * 2.5)
    c.beginPath()
    c.moveTo(-46, -30)
    c.bezierCurveTo(-30, -60, 30, -60, 46, -30)
    drop(s, 0.28, 7, 3)
    stroke(c, '#FFFFFF', 20)
    noShadow(c)
    c.beginPath()
    c.moveTo(-46, -30)
    c.bezierCurveTo(-30, -60, 30, -60, 46, -30)
    stroke(c, col, 14)
    for (const side of [-1, 1]) {
      rrc(c, side * 47, -29, 30, 22, 9)
      fill(c, lg(c, side * 47, -40, side * 47, -18, shade(col, 0.25), shade(col, -0.15)))
      stroke(c, '#FFFFFF', 2.6)
    }
    c.restore()
    circ(c, 0, 24, 25)
    fill(c, s.col('dial', '#FFF7E8'))
    stroke(c, rgba(INK, 0.25), 2)
    for (let i = 0; i < 9; i += 1) {
      const a = PI * 0.42 + (i / 8) * PI * 1.5
      circ(c, Math.cos(a) * 16, 24 + Math.sin(a) * 16, 4.2)
      fill(c, shade(col, -0.4))
    }
    circ(c, 0, 24, 7)
    fill(c, col)
    text(s, s.str('text', '客户来电'), 0, 79, { size: 17, font: F.hei, weight: 900, fill: '#FFFFFF', st: [[INK, 4]], maxW: 116 })
    c.restore()
  }
})

add({
  id: 'pk-work-fish',
  name: '摸鱼时刻',
  box: [190, 140],
  at: [0.24, 0.72],
  kw: '摸鱼 小鱼 划水 上班 偷懒 打工人 fish',
  note: '蓝色小鱼在水波里游动，尾巴摆动，气泡缓慢上升，俏皮表达摸鱼',
  params: [pText('text', '标签', '摸鱼'), pColor('accent', '鱼色', CYAN), pColor('wave', '水波色', BLUE)],
  draw: (s) => {
    const c = s.c
    c.save()
    intro(s)
    const wave = s.col('wave', BLUE)
    c.save()
    c.globalAlpha *= 0.85
    for (let row = 0; row < 2; row += 1) {
      c.beginPath()
      for (let i = 0; i <= 32; i += 1) {
        const x = -82 + i * 5.2 + row * 6
        const y = 32 + row * 9 + Math.sin(i * 0.65 + s.t * 2.4 + row) * 4.5
        if (i === 0) c.moveTo(x, y)
        else c.lineTo(x, y)
      }
      stroke(c, rgba(wave, row ? 0.45 : 0.75), 3.4)
    }
    c.restore()
    const swim = s.still ? 0 : s.osc(2.2) * 10
    c.translate(swim, 0)
    const col = s.col('accent', CYAN)
    const tail = s.still ? 0 : Math.sin(s.t * 8) * 8
    const tailPath = (): void => poly(c, [-40, -5, -78, -28 + tail, -68, -5, -78, 20 - tail])
    const fin = (): void => poly(c, [-20, -28, 6, -46, 20, -28])
    const body = (): void => {
      c.beginPath()
      c.ellipse(0, -5, 48, 28, 0, 0, TAU)
    }
    cut(s, body, { w: 3 })
    tailPath()
    fill(c, shade(col, -0.1))
    stroke(c, '#FFFFFF', 2.6)
    fin()
    fill(c, shade(col, -0.15))
    stroke(c, '#FFFFFF', 2.6)
    body()
    fill(c, lg(c, -45, -30, 45, 20, shade(col, 0.35), col, shade(col, -0.22)))
    c.beginPath()
    c.arc(34, -5, 22, PI * 0.74, PI * 1.26)
    stroke(c, rgba(INK, 0.3), 2.4)
    poly(c, [-4, 6, -20, 20, 8, 17])
    fill(c, shade(col, -0.18))
    circ(c, 27, -13, 7)
    fill(c, '#FFFFFF')
    circ(c, 29, -13, 4)
    fill(c, INK)
    c.beginPath()
    c.moveTo(46, 3)
    c.quadraticCurveTo(39, 8, 34, 2)
    stroke(c, rgba(INK, 0.6), 2.6)
    for (let i = 0; i < 4; i += 1) {
      const ph = s.still ? 0.2 + i * 0.18 : s.ph(1.8, i * 0.21)
      circ(c, 54 + i * 10, -18 - ph * 36, 3.5 + i)
      fill(c, rgba('#BFE9FF', 0.6 * (1 - ph) + 0.15))
      stroke(c, rgba('#FFFFFF', 0.8 * (1 - ph) + 0.1), 1.2)
    }
    label(s, 0, 62, 72, 26, BLUE, s.str('text', '摸鱼'), 16)
    c.restore()
  }
})

add({
  id: 'pk-work-overtime',
  name: '加班夜灯',
  box: [190, 180],
  at: [0.72, 0.27],
  kw: '加班 熬夜 月亮 台灯 办公 晚上 overtime',
  note: '弯月挂在上方，桌上的台灯咔哒亮起，一束光照在桌面上轻微呼吸',
  params: [pText('text', '标签', '加班中'), pColor('accent', '灯光色', YELLOW), pColor('lamp', '灯身色', '#6E82A8')],
  draw: (s) => {
    const c = s.c
    c.save()
    intro(s)
    const light = s.col('accent', YELLOW)
    const lamp = s.col('lamp', '#6E82A8')
    const on = s.still ? 1 : ease.out3(seg(s.t, 0.48, 0.88))
    // 弯月：大圆里挖掉偏右上的一个圆
    c.save()
    c.beginPath()
    c.rect(-200, -200, 400, 400)
    c.arc(-44, -66, 19, 0, TAU)
    c.clip('evenodd')
    circ(c, -54, -58, 22)
    fill(c, '#FFE99A')
    c.restore()
    for (let i = 0; i < 4; i += 1) {
      spark(c, -14 + i * 24, -76 + rnd(i, 5) * 26, 5.5, 0.25, s.t)
      fill(c, 'rgba(255,255,255,0.8)')
    }
    c.save()
    c.globalAlpha *= on * (s.still ? 0.9 : 0.85 + s.osc(2.4) * 0.12)
    poly(c, [-6, -16, 22, 12, 34, 58, -76, 58])
    fill(c, lg(c, 0, -16, 0, 58, rgba(light, 0.75), rgba(light, 0.08)))
    c.restore()
    // 桌面
    rr(c, -86, 58, 172, 10, 5)
    fill(c, lg(c, 0, 58, 0, 68, '#B9895F', '#7C573A'))
    // 灯杆和底座
    c.beginPath()
    c.moveTo(48, 54)
    c.lineTo(68, 10)
    c.lineTo(32, -30)
    stroke(c, '#FFFFFF', 11)
    stroke(c, shade(lamp, -0.15), 6.5)
    circ(c, 68, 10, 6.5)
    fill(c, lamp)
    stroke(c, '#FFFFFF', 2)
    K.ell(c, 48, 55, 25, 7)
    fill(c, lg(c, 23, 48, 73, 62, shade(lamp, 0.25), shade(lamp, -0.2)))
    stroke(c, '#FFFFFF', 2)
    // 灯罩（朝左下）
    const head = (): void => {
      c.beginPath()
      c.moveTo(20, -42)
      c.quadraticCurveTo(46, -52, 44, -22)
      c.lineTo(22, 12)
      c.lineTo(-10, -20)
      c.closePath()
    }
    cut(s, head, { w: 2.6 })
    head()
    fill(c, lg(c, -10, -42, 44, 12, shade(lamp, 0.35), lamp, shade(lamp, -0.3)))
    K.ell(c, 6, -4, 22, 7, PI / 4)
    fill(c, K.mix('#3A4252', light, on))
    c.save()
    c.globalAlpha *= on
    K.glow(s, light, 16)
    K.ell(c, 6, -4, 14, 4, PI / 4)
    fill(c, '#FFFBE4')
    c.restore()
    label(s, -20, 82, 90, 24, PURPLE, s.str('text', '加班中'), 15)
    c.restore()
  }
})

add({
  id: 'pk-work-996',
  name: '996警示',
  still: true,
  box: [180, 155],
  at: [0.22, 0.2],
  kw: '996 警示 加班 打工人 注意 warning',
  note: '黄黑警示牌静态贴纸，适合吐槽加班与高压节奏',
  params: [pText('text', '文字', '996'), pColor('accent', '警示色', YELLOW), pColor('ink', '数字色', RED)],
  draw: (s) => {
    const c = s.c
    c.save()
    intro(s, 0.32, 0, 0)
    const path = (): void => rrc(c, 0, 0, 156, 96, 12)
    cut(s, path, { w: 3.6 })
    stripes(s, path, s.col('accent', YELLOW), INK, 16, -0.62)
    path()
    stroke(c, '#FFFFFF', 3)
    rrc(c, 0, 0, 122, 68, 9)
    fill(c, '#FFFDF3')
    text(s, s.str('text', '996'), 0, -9, { size: 40, font: F.black, weight: 900, fill: s.col('ink', RED), st: [[INK, 3]], maxW: 106 })
    text(s, 'WARNING', 0, 22, { size: 12, font: F.cond, weight: 900, fill: INK, sp: 3 })
    c.restore()
  }
})

add({
  id: 'pk-work-read',
  name: '已读不回',
  still: true,
  box: [210, 135],
  at: [0.54, 0.3],
  kw: '已读不回 消息 气泡 聊天 职场 沟通',
  note: '蓝灰消息气泡静态贴纸，右下角两枚已读勾，适合沟通吐槽',
  params: [pText('text', '文字', '已读不回'), pColor('accent', '气泡色', BLUE)],
  draw: (s) => {
    const c = s.c
    c.save()
    intro(s, 0.32, 0, 0)
    c.beginPath()
    c.moveTo(-82, -36)
    c.quadraticCurveTo(-82, -55, -62, -55)
    c.lineTo(70, -55)
    c.quadraticCurveTo(90, -55, 90, -35)
    c.lineTo(90, 20)
    c.quadraticCurveTo(90, 40, 70, 40)
    c.lineTo(-20, 40)
    c.lineTo(-47, 62)
    c.lineTo(-40, 40)
    c.lineTo(-62, 40)
    c.quadraticCurveTo(-82, 40, -82, 20)
    c.closePath()
    drop(s, 0.28, 9, 4)
    fill(c, lg(c, -82, -55, 90, 62, shade(s.col('accent', BLUE), 0.25), s.col('accent', BLUE), shade(s.col('accent', BLUE), -0.18)))
    noShadow(c)
    text(s, s.str('text', '已读不回'), -2, -4, { size: 28, font: F.hei, weight: 950, fill: '#FFFFFF', st: [['rgba(0,0,0,0.18)', 3]], maxW: 136 })
    trim(c, checkPts(42, 29, 14), 1)
    stroke(c, '#B7F5FF', 2.5)
    trim(c, checkPts(59, 29, 14), 1)
    stroke(c, '#B7F5FF', 2.5)
    c.restore()
  }
})

add({
  id: 'pk-work-received',
  name: '收到盖章',
  still: true,
  box: [180, 120],
  at: [0.76, 0.3],
  kw: '收到 确认 盖章 回复 已收到',
  note: '红色收到印章，静态可直接贴在文件或聊天画面上',
  params: [pText('text', '文字', '收到'), pColor('accent', '印章色', RED)],
  draw: (s) => stampShape(s, s.str('text', '收到'), s.col('accent', RED), 'RECEIVED')
})

add({
  id: 'pk-work-pass',
  name: '通过印章',
  still: true,
  box: [180, 120],
  at: [0.72, 0.36],
  kw: '通过 通过了 审核 盖章 pass approved',
  note: '绿色通过印章，适合面试通过、审核通过、方案通过',
  params: [pText('text', '文字', '通过'), pColor('accent', '印章色', GREEN)],
  draw: (s) => stampShape(s, s.str('text', '通过'), s.col('accent', GREEN), 'APPROVED', 0.13)
})

add({
  id: 'pk-work-reject',
  name: '驳回印章',
  still: true,
  box: [180, 120],
  at: [0.7, 0.42],
  kw: '驳回 拒绝 审核 不通过 盖章 rejected',
  note: '红色驳回印章，适合方案被打回、审批失败的吐槽场景',
  params: [pText('text', '文字', '驳回'), pColor('accent', '印章色', RED)],
  draw: (s) => stampShape(s, s.str('text', '驳回'), s.col('accent', RED), 'REJECTED', -0.08)
})

add({
  id: 'pk-work-resume',
  name: '简历纸',
  still: true,
  box: [165, 190],
  at: [0.25, 0.32],
  kw: '简历 求职 面试 resume CV 工作',
  note: '简历纸静态贴纸，头像、信息行和右上角小别针一眼可识别',
  params: [pText('text', '标题', '简历'), pColor('accent', '主色', BLUE)],
  draw: (s) => {
    const c = s.c
    c.save()
    intro(s, 0.32, 0, 0)
    card(s, -58, -78, 116, 156, 12, '#FFFFFF')
    text(s, s.str('text', '简历'), -36, -55, { size: 24, font: F.hei, weight: 950, fill: s.col('accent', BLUE), align: 'left', maxW: 78 })
    circ(c, -31, -18, 18)
    fill(c, rgba(s.col('accent', BLUE), 0.25))
    circ(c, -31, -24, 7)
    fill(c, s.col('accent', BLUE))
    c.beginPath()
    c.arc(-31, -9, 13, PI, 0)
    fill(c, s.col('accent', BLUE))
    smallLine(c, 0, -26, 42)
    smallLine(c, 0, -7, 54)
    for (let i = 0; i < 4; i += 1) smallLine(c, -38, 24 + i * 16, 76 - i * 7, 'rgba(38,50,65,0.18)')
    rr(c, 26, -70, 26, 9, 4)
    fill(c, ORANGE)
    c.restore()
  }
})

add({
  id: 'pk-work-tie',
  name: '领带',
  still: true,
  box: [120, 190],
  at: [0.18, 0.42],
  kw: '领带 面试 商务 正装 职场 tie',
  note: '衬衫领口打好的斜纹领带静态贴纸，适合面试与管理类内容',
  params: [pText('text', '小字', 'JOB'), pColor('accent', '领带色', PURPLE), pColor('collar', '衣领色', '#FFFFFF'), pColor('stripe', '条纹色', '#FFFFFF')],
  draw: (s) => {
    const c = s.c
    c.save()
    intro(s, 0.32, 0, 0)
    const col = s.col('accent', PURPLE)
    const collar = s.col('collar', '#FFFFFF')
    for (const side of [-1, 1]) {
      poly(c, [side * 6, -74, side * 40, -90, side * 52, -50, side * 24, -46])
      drop(s, 0.28, 7, 3)
      fill(c, lg(c, 0, -90, 0, -46, shade(collar, 0.2), shade(collar, -0.08)))
      noShadow(c)
      stroke(c, 'rgba(38,50,65,0.3)', 1.6)
    }
    poly(c, [-22, -74, 22, -74, 13, -42, -13, -42])
    drop(s, 0.28, 8, 4)
    fill(c, lg(c, -22, -74, 22, -42, shade(col, 0.35), col))
    noShadow(c)
    const body = (): void => poly(c, [-13, -40, 13, -40, 33, 58, 0, 88, -33, 58])
    body()
    drop(s, 0.28, 8, 4)
    fill(c, lg(c, -33, -40, 33, 88, shade(col, 0.2), col, shade(col, -0.22)))
    noShadow(c)
    c.save()
    body()
    c.clip()
    const stripe = s.col('stripe', '#FFFFFF')
    for (let y = -24; y < 100; y += 26) {
      poly(c, [-40, y, 40, y - 28, 40, y - 20, -40, y + 8])
      fill(c, rgba(stripe, 0.32))
    }
    c.restore()
    text(s, s.str('text', 'JOB'), 0, 34, { size: 15, font: F.cond, weight: 900, fill: '#FFFFFF', st: [[shade(col, -0.35), 3]], sp: 2, maxW: 46 })
    c.restore()
  }
})

add({
  id: 'pk-work-meeting',
  name: '会议门牌',
  still: true,
  box: [210, 115],
  at: [0.5, 0.18],
  kw: '会议室 门牌 会议 meeting room 办公室',
  note: '会议室门牌静态贴纸，磨砂玻璃质感，适合办公 vlog 转场',
  params: [pText('text', '门牌', '会议室 A'), pColor('accent', '主色', '#596C86')],
  draw: (s) => {
    const c = s.c
    c.save()
    intro(s, 0.32, 0, 0)
    const col = s.col('accent', '#596C86')
    const path = (): void => rrc(c, 0, 0, 174, 70, 14)
    cut(s, path, { w: 3 })
    path()
    fill(c, lg(c, -87, -35, 87, 35, shade(col, 0.35), col, shade(col, -0.16)))
    rr(c, -73, -23, 146, 46, 8)
    fill(c, 'rgba(255,255,255,0.18)')
    text(s, s.str('text', '会议室 A'), 0, -1, { size: 28, font: F.hei, weight: 950, fill: '#FFFFFF', st: [['rgba(0,0,0,0.18)', 3]], maxW: 126 })
    text(s, 'MEETING ROOM', 0, 26, { size: 9, font: F.cond, weight: 900, fill: 'rgba(255,255,255,0.72)', sp: 2 })
    c.restore()
  }
})

add({
  id: 'pk-work-sticky',
  name: '便利贴',
  still: true,
  box: [170, 150],
  at: [0.26, 0.5],
  kw: '便利贴 便签 note 备忘 办公',
  note: '黄色便利贴静态贴纸，胶带和手写字让画面更像办公桌手账',
  params: [pText('text', '文字', '记得跟进'), pColor('accent', '纸色', YELLOW)],
  draw: (s) => {
    const c = s.c
    c.save()
    intro(s, 0.32, 0, 0)
    c.rotate(rad(-4))
    card(s, -62, -48, 124, 96, 9, s.col('accent', YELLOW))
    rr(c, -32, -63, 64, 18, 5)
    fill(c, 'rgba(255,255,255,0.55)')
    text(s, s.str('text', '记得跟进'), 0, -3, { size: 24, font: F.hand, weight: 800, fill: INK, maxW: 94 })
    smallLine(c, -38, 28, 76, 'rgba(38,50,65,0.16)')
    c.restore()
  }
})

add({
  id: 'pk-work-folder',
  name: '文件夹',
  still: true,
  box: [195, 145],
  at: [0.24, 0.62],
  kw: '文件夹 档案 文档 资料 folder',
  note: '橙色文件夹静态贴纸，前景页签可写项目名，适合资料整理场景',
  params: [pText('text', '标签', '项目资料'), pColor('accent', '文件夹色', ORANGE)],
  draw: (s) => {
    const c = s.c
    c.save()
    intro(s, 0.32, 0, 0)
    const col = s.col('accent', ORANGE)
    c.beginPath()
    c.moveTo(-78, -36)
    c.lineTo(-22, -36)
    c.lineTo(-8, -20)
    c.lineTo(78, -20)
    c.lineTo(78, 62)
    c.lineTo(-78, 62)
    c.closePath()
    drop(s, 0.28, 9, 4)
    fill(c, lg(c, -78, -36, 78, 62, shade(col, 0.28), col, shade(col, -0.22)))
    noShadow(c)
    rr(c, -68, -7, 136, 54, 9)
    fill(c, 'rgba(255,255,255,0.18)')
    text(s, s.str('text', '项目资料'), 0, 20, { size: 22, font: F.hei, weight: 950, fill: '#FFFFFF', st: [['rgba(0,0,0,0.22)', 3]], maxW: 112 })
    c.restore()
  }
})
// ── 升级版（握手 / 订书机 / 下班 / OKR）────────────────────────────────────

const SKIN_A = '#FFD2A8'
const SKIN_B = '#C98B5E'

/** 西装袖 + 衬衫袖口 + 手掌（朝右），两手交握处在原点 */
function shakeArm(s: S, skin: string, sleeve: string, cuff = '#FFFFFF'): void {
  const c = s.c
  K.rr(c, -112, -19, 66, 38, 9)
  K.fill(c, K.lg(c, 0, -19, 0, 19, K.shade(sleeve, 0.25), sleeve, K.shade(sleeve, -0.35)))
  K.stroke(c, INK, 2.6)
  K.rr(c, -50, -18, 12, 36, 4)
  K.fill(c, cuff)
  K.stroke(c, INK, 2.2)
  K.circ(c, -44, 8, 2.4)
  K.fill(c, '#C9A24A')
  c.beginPath()
  c.moveTo(-40, -15)
  c.quadraticCurveTo(-18, -23, 4, -18)
  c.quadraticCurveTo(24, -13, 27, -1)
  c.quadraticCurveTo(28, 13, 12, 17)
  c.quadraticCurveTo(-12, 21, -40, 15)
  c.closePath()
  K.fill(c, K.lg(c, 0, -22, 0, 18, K.shade(skin, 0.25), skin, K.shade(skin, -0.18)))
  K.stroke(c, INK, 2.6)
}

/** 一根手指 / 拇指：带深色描边的粗曲线 */
function finger(c: CanvasRenderingContext2D, x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, w: number, skin: string): void {
  c.beginPath()
  c.moveTo(x0, y0)
  c.quadraticCurveTo(cx, cy, x1, y1)
  K.stroke(c, INK, w + 4.4)
  K.stroke(c, skin, w)
}

add({
  id: 'pk-work-handshake',
  name: '握手成交',
  box: [250, 200],
  at: [0.5, 0.62],
  kw: '握手 成交 合作 签约 达成 共识 双赢 商务 谈判 deal',
  note: '两只西装袖的手从两侧伸进来「啪」地握在一起，上下摇两下，握点迸出金色火花和冲击环，上方弹出金框「成交！」',
  params: [
    pText('text', '文字', '成交！'),
    pColor('accent', '西装色', '#2E3A59'),
    pColor('skinA', '左手肤色', SKIN_A),
    pColor('skinB', '右手肤色', SKIN_B),
    pColor('plate', '成交牌色', '#B3202A')
  ],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', '#2E3A59')
    const skinA = s.col('skinA', SKIN_A)
    const skinB = s.col('skinB', SKIN_B)
    const hit = 0.45
    const u = s.still ? 1 : K.ease.out3(seg(t, 0, hit))
    const shake = s.still ? 0 : Math.sin(seg(t, hit, hit + 0.9) * TAU * 2) * 8 * (1 - seg(t, hit, hit + 0.9))
    const off = K.lerp(120, 0, u)
    const side = (dir: number, draw: () => void): void => {
      c.save()
      c.translate(dir * off, 0)
      draw()
      c.restore()
    }
    c.save()
    c.translate(0, 26 + shake)
    // 右手（后）→ 左手 → 右手四指扣住左手下缘 → 左手拇指压在右手上
    side(1, () => {
      c.scale(-1, 1)
      shakeArm(s, skinB, K.shade(col, -0.25), '#E8F0FF')
    })
    side(-1, () => shakeArm(s, skinA, col))
    side(1, () => {
      for (let i = 3; i >= 0; i -= 1) finger(c, -12 + i * 10, 6, -15 + i * 10, 22, -23 + i * 10, 17, 8.6, skinB)
    })
    side(-1, () => finger(c, -20, -13, 1, -31, 19, -13, 11, K.shade(skinA, 0.08)))
    c.restore()
    K.ring(s, 0, 20, hit, 18, 110, '#FFE7A0', 6, 0.5)
    K.sparks(s, { n: 12, y: 20, t0: hit, dur: 0.7, r0: 20, r1: 100, size: 3.6, colors: [YELLOW, '#FFFFFF', ORANGE], kind: 'star', seed: 7 })
    const be = s.still ? 1 : K.ease.back(seg(t, hit + 0.1, hit + 0.45), 2.4)
    if (be > 0) {
      const plateCol = s.col('plate', '#B3202A')
      c.save()
      K.scaleAt(c, 0, -58, Math.max(0.001, be))
      const plate = (): void => rrc(c, 0, -58, 124, 46, 12)
      cut(s, plate, { w: 4 })
      plate()
      fill(c, K.gold(c, -81, -35))
      rrc(c, 0, -58, 112, 34, 8)
      fill(c, lg(c, 0, -75, 0, -41, plateCol, K.shade(plateCol, -0.33)))
      text(s, s.str('text', '成交！'), 0, -59, { size: 24, font: F.hei, weight: 900, fill: '#FFE7A0', sp: 3, maxW: 100 })
      c.restore()
      K.twinkle(s, 70, -80, 6, '#FFFFFF', 1.2, 0)
      K.twinkle(s, -72, -40, 5, YELLOW, 1.5, 0.5)
    }
  }
})

add({
  id: 'pk-work-stapler',
  name: '订书机',
  box: [240, 190],
  at: [0.24, 0.66],
  kw: '订书机 装订 文件 办公用品 咔嚓 整理 归档 打印',
  note: '红色订书机压在一叠纸角上，机头抬起再「咔嚓」砸下，纸叠被压得一沉，订书钉闪一下钉进纸里，冒出「咔嚓」字和几道冲击线',
  params: [pText('text', '音效字', '咔嚓'), pColor('accent', '机身色', RED)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', RED)
    const P = 1.6
    const ph = s.still ? 0.9 : ((t - 0.3) % P + P) % P
    const run = s.still || t >= 0.3
    const open = !run ? 0.6 : ph < 0.5 ? K.ease.out2(ph / 0.5) * 0.35 : ph < 0.62 ? 0.35 * (1 - (ph - 0.5) / 0.12) : 0
    const hitT = 0.62
    const imp = run && ph >= hitT && ph < hitT + 0.3 ? 1 - (ph - hitT) / 0.3 : 0
    c.save()
    c.translate(-4, 30)
    // 纸叠
    c.save()
    c.translate(0, imp * 3)
    for (let i = 3; i >= 0; i -= 1) {
      c.save()
      c.rotate(-0.08 + i * 0.03)
      const pg = (): void => rr(c, -96 + i * 3, 4 - i * 4, 150, 46, 3)
      cut(s, pg, { w: 2, blur: 4, oy: 2 })
      pg()
      fill(c, i === 0 ? '#FFFFFF' : PAPER)
      if (i === 0) {
        for (let k = 0; k < 3; k += 1) smallLine(c, -80, 16 + k * 9, 70)
      }
      c.restore()
    }
    if (run && ph >= hitT) {
      c.save()
      c.rotate(-0.08)
      rr(c, 22, 8, 20, 3, 1.5)
      fill(c, K.chrome(c, 8, 11))
      c.restore()
    }
    c.restore()
    // 底座
    const base = (): void => rr(c, -10, 18, 110, 16, 7)
    cut(s, base, { w: 3.5 })
    base()
    fill(c, lg(c, 0, 18, 0, 34, '#3A404C', '#14171D'))
    // 机头
    c.save()
    K.rotAt(c, 92, 12, -open)
    const head = (): void => {
      c.beginPath()
      c.moveTo(100, 18)
      c.lineTo(100, -6)
      c.quadraticCurveTo(100, -18, 86, -18)
      c.lineTo(8, -14)
      c.quadraticCurveTo(-6, -12, -6, 0)
      c.lineTo(-6, 10)
      c.lineTo(100, 12)
      c.closePath()
    }
    cut(s, head, { w: 4 })
    head()
    fill(c, lg(c, 0, -18, 0, 12, K.shade(col, 0.35), col, K.shade(col, -0.35)))
    K.gloss(s, head, -18, -4, 0.4)
    rr(c, -6, 6, 60, 6, 2)
    fill(c, K.chrome(c, 6, 12))
    rrc(c, 70, -6, 26, 8, 4)
    fill(c, K.rgba('#FFFFFF', 0.25))
    c.restore()
    c.restore()
    if (imp > 0) {
      c.save()
      c.globalAlpha *= imp
      for (let i = -2; i <= 2; i += 1) {
        const a = -PI / 2 + i * 0.4
        c.beginPath()
        c.moveTo(Math.cos(a) * 30 + 20, Math.sin(a) * 30 + 20)
        c.lineTo(Math.cos(a) * (50 + (1 - imp) * 14) + 20, Math.sin(a) * (50 + (1 - imp) * 14) + 20)
        stroke(c, YELLOW, 3.4)
      }
      c.restore()
      c.save()
      K.scaleAt(c, -40, -56, popScale(1 - imp, 0.4, 2.2))
      c.translate(-40, -56)
      c.rotate(-0.15)
      text(s, s.str('text', '咔嚓'), 0, 0, { size: 30, font: F.fun, weight: 900, fill: lg(c, 0, -15, 0, 15, '#FFFFFF', YELLOW), st: [['#FFFFFF', 8], [INK, 4]], sh: ['rgba(0,0,0,0.3)', 6, 3], maxW: 90 })
      c.restore()
    }
  }
})

add({
  id: 'pk-work-offwork',
  name: '下班啦',
  box: [250, 210],
  at: [0.5, 0.3],
  kw: '下班 下班啦 准点下班 自由 解放 冲 回家 打卡下班 周末',
  note: '圆形挂钟指针「咻」地转到 18:00，钟一抖、小铃铛跳起来，钟后飞出一只拖着速度线的公文包，大字「下班啦！」逐字蹦出、彩纸飞散',
  params: [pText('text', '文字', '下班啦！'), pColor('accent', '钟框色', ORANGE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', ORANGE)
    const hit = 0.9
    const u = s.still ? 1 : K.ease.io3(seg(t, 0.1, hit))
    const ding = s.still ? 0 : Math.sin(seg(t, hit, hit + 0.5) * PI * 4) * (1 - seg(t, hit, hit + 0.5))
    const cy = -22
    c.save()
    K.rotAt(c, 0, cy, ding * 0.12)
    for (const d of [-1, 1]) {
      c.save()
      c.translate(d * 40, cy - 52 - Math.abs(ding) * 8)
      c.rotate(d * 0.5)
      K.ell(c, 0, 0, 16, 11)
      fill(c, lg(c, 0, -11, 0, 11, '#FFE27A', '#E0A21C'))
      stroke(c, INK, 2.4)
      c.restore()
    }
    const face = (): void => K.circ(c, 0, cy, 60)
    cut(s, face, { w: 5 })
    face()
    fill(c, lg(c, 0, cy - 60, 0, cy + 60, K.shade(col, 0.3), col, K.shade(col, -0.3)))
    K.circ(c, 0, cy, 50)
    fill(c, K.rg(c, -12, cy - 16, 4, 56, '#FFFFFF', PAPER))
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * TAU
      c.beginPath()
      c.moveTo(Math.cos(a) * 44, cy + Math.sin(a) * 44)
      c.lineTo(Math.cos(a) * (i % 3 ? 40 : 36), cy + Math.sin(a) * (i % 3 ? 40 : 36))
      stroke(c, INK, i % 3 ? 1.6 : 3)
    }
    const hA = K.lerp(-PI / 2 + TAU * (14 / 12), -PI / 2 + TAU * (18 / 12), u)
    const mA = K.lerp(-PI / 2, -PI / 2 + TAU * 4, u)
    c.beginPath()
    c.moveTo(0, cy)
    c.lineTo(Math.cos(hA) * 26, cy + Math.sin(hA) * 26)
    stroke(c, INK, 5)
    c.beginPath()
    c.moveTo(0, cy)
    c.lineTo(Math.cos(mA) * 38, cy + Math.sin(mA) * 38)
    stroke(c, RED, 3)
    K.circ(c, 0, cy, 4.5)
    fill(c, INK)
    if (u >= 1) {
      rrc(c, 0, cy + 22, 44, 15, 4)
      fill(c, INK)
      text(s, '18:00', 0, cy + 22.5, { size: 11, font: F.mono, weight: 800, fill: GREEN, maxW: 40 })
    }
    c.restore()
    // 飞出的公文包
    const bu = s.still ? 0.6 : seg(t, hit, hit + 1.2)
    if (bu > 0 && bu < 1) {
      const x = K.lerp(30, 150, K.ease.in2(bu))
      const y = cy + K.lerp(10, -70, K.ease.out2(bu))
      c.save()
      c.globalAlpha *= 1 - seg(bu, 0.8, 1)
      K.speedLines(c, x - 50, y, 26, 8, 3, K.rgba('#FFFFFF', 0.9), 2.4)
      c.translate(x, y)
      c.rotate(-0.3 + bu * 0.6)
      const bag = (): void => rrc(c, 0, 0, 44, 30, 6)
      cut(s, bag, { w: 3 })
      bag()
      fill(c, lg(c, 0, -15, 0, 15, '#A8683A', '#6E3E1E'))
      rr(c, -10, -22, 20, 8, 3)
      stroke(c, '#6E3E1E', 3)
      rrc(c, 0, -2, 10, 7, 2)
      fill(c, YELLOW)
      c.restore()
    }
    K.sparks(s, { n: 14, y: cy, t0: hit, dur: 0.8, r0: 50, r1: 120, size: 3.6, colors: [YELLOW, CYAN, RED, GREEN, '#FFFFFF'], seed: 13 })
    K.chars(s, s.str('text', '下班啦！'), 0, 74, { size: 38, font: F.fun, weight: 900, fill: col, st: [['#FFFFFF', 11], [INK, 5]], sh: ['rgba(0,0,0,0.3)', 7, 3], maxW: 220 }, (i) => {
      const k = s.still ? 1 : seg(t, hit + 0.05 + i * 0.08, hit + 0.33 + i * 0.08)
      if (k <= 0) return null
      return { sc: popScale(k, 0.2, 2.6), y: s.still ? 0 : Math.sin(t * 4 - i) * 3, r: (i % 2 ? 1 : -1) * 0.07, fill: [col, YELLOW, CYAN, GREEN][i % 4] }
    })
  }
})

add({
  id: 'pk-work-okr',
  name: 'OKR命中',
  box: [230, 220],
  at: [0.76, 0.3],
  kw: 'OKR 目标 命中 靶心 达成 KPI 完成目标 关键结果 冲刺',
  note: '靶盘弹出后，一支箭从左上「嗖」地飞来正中靶心，靶盘被震得一晃、箭尾抖动，靶心冒出冲击环，右侧标签「O 达成」「KR 3/3」依次滑入',
  params: [pText('text', '目标', '目标达成'), pText('text2', '关键结果', 'KR 3/3'), pColor('accent', '靶心色', RED)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', RED)
    const hit = 0.75
    const e = s.still ? 1 : K.ease.back(s.in(0.35), 1.8)
    const hitShake = s.still ? 0 : Math.sin(seg(t, hit, hit + 0.4) * PI * 3) * (1 - seg(t, hit, hit + 0.4)) * 0.08
    const bx = -24
    const by = -32
    c.save()
    K.scaleAt(c, bx, by, Math.max(0.001, e))
    K.rotAt(c, bx, by, hitShake)
    const board = (): void => K.circ(c, bx, by, 66)
    cut(s, board, { w: 5 })
    const rings = [col, '#FFFFFF', col, '#FFFFFF', col]
    rings.forEach((cc, i) => {
      K.circ(c, bx, by, 66 - i * 13)
      fill(c, i === 4 ? K.rg(c, bx - 3, by - 3, 1, 14, K.shade(cc, 0.4), cc) : cc)
    })
    K.circ(c, bx, by, 66)
    stroke(c, INK, 3)
    K.gloss(s, board, by - 66, by - 10, 0.25)
    c.restore()
    // 箭
    const fu = s.still ? 1 : K.ease.in2(seg(t, 0.35, hit))
    if (fu > 0) {
      const ang = 0.62
      const len = 86
      const tipX = K.lerp(bx - 170, bx, fu)
      const tipY = K.lerp(by - 120, by, fu)
      const wob = s.still ? 0 : fu >= 1 ? Math.sin(seg(t, hit, hit + 0.6) * PI * 6) * (1 - seg(t, hit, hit + 0.6)) * 0.12 : 0
      c.save()
      c.translate(tipX, tipY)
      c.rotate(ang + wob)
      if (!s.still && fu < 1) K.speedLines(c, -len - 30, 0, 30, 7, 3, K.rgba('#FFFFFF', 0.8), 2)
      c.beginPath()
      c.moveTo(-len, 0)
      c.lineTo(fu >= 1 ? -10 : 0, 0)
      stroke(c, '#FFFFFF', 8)
      c.beginPath()
      c.moveTo(-len, 0)
      c.lineTo(fu >= 1 ? -10 : 0, 0)
      stroke(c, '#6E4A22', 4)
      if (fu < 1) {
        K.poly(c, [6, 0, -10, -7, -10, 7])
        fill(c, K.chrome(c, -7, 7))
      }
      for (const d of [-1, 1]) {
        K.poly(c, [-len + 2, 0, -len - 14, d * 12, -len + 18, d * 12, -len + 26, 0])
        fill(c, d < 0 ? YELLOW : ORANGE)
        stroke(c, INK, 1.6)
      }
      c.restore()
    }
    K.ring(s, bx, by, hit, 10, 80, '#FFFFFF', 6, 0.45)
    K.sparks(s, { n: 10, x: bx, y: by, t0: hit, dur: 0.6, r0: 10, r1: 70, size: 3.2, colors: [YELLOW, '#FFFFFF'], kind: 'star', seed: 19 })
    const tags: Array<[string, string, number]> = [
      [s.str('text', '目标达成'), GREEN, hit + 0.15],
      [s.str('text2', 'KR 3/3'), BLUE, hit + 0.35]
    ]
    tags.forEach(([str, cc, t0], i) => {
      const k = s.still ? 1 : K.ease.back(seg(t, t0, t0 + 0.3), 1.8)
      if (k <= 0) return
      const y = 60 + i * 32
      c.save()
      c.translate((1 - k) * 80, 0)
      c.globalAlpha *= c01(k * 2)
      label(s, 10, y, 150, 28, cc, str, 15)
      c.restore()
    })
  }
})
