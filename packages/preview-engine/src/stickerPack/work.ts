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
  params: [pText('text', '姓名', '职场人'), pColor('accent', '主色', BLUE)],
  draw: (s) => {
    const c = s.c
    c.save()
    intro(s)
    const swing = s.still ? 0 : s.osc(1.7) * 0.08
    c.rotate(swing)
    c.beginPath()
    c.moveTo(-34, -90)
    c.quadraticCurveTo(0, -42, 34, -90)
    stroke(c, '#596274', 5)
    rrc(c, 0, -48, 40, 16, 8)
    fill(c, lg(c, -20, -56, 20, -40, '#7C879A', '#424A59'))
    card(s, -58, -43, 116, 130, 15, '#F5FBFF')
    circ(c, -28, 0, 20)
    fill(c, lg(c, -48, -20, -8, 20, shade(s.col('accent', BLUE), 0.3), s.col('accent', BLUE)))
    text(s, 'ID', -28, 0, { size: 14, font: F.cond, weight: 900, fill: '#FFFFFF' })
    text(s, s.str('text', '职场人'), 20, -4, { size: 19, font: F.hei, weight: 900, fill: INK, align: 'center', maxW: 58 })
    smallLine(c, -42, 34, 84, rgba(s.col('accent', BLUE), 0.35))
    smallLine(c, -42, 50, 58)
    label(s, 0, 75, 76, 24, s.col('accent', BLUE), 'ON DUTY', 11)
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
  note: '打卡机从下方弹出，卡片插入后一声盖章，屏幕跳出「已打卡」和绿色勾',
  params: [pText('text', '屏幕文字', '已打卡'), pColor('accent', '主色', GREEN)],
  draw: (s) => {
    const c = s.c
    c.save()
    intro(s)
    const insert = s.still ? 1 : ease.out3(seg(s.t, 0.35, 0.9))
    c.save()
    c.translate(-52 + insert * 34, -52 + insert * 46)
    c.rotate(rad(-7))
    card(s, -46, -24, 80, 52, 8, '#EAF4FF')
    text(s, '9:00', -7, -2, { size: 18, font: F.cond, weight: 900, fill: BLUE })
    c.restore()
    card(s, -76, -45, 152, 104, 18, '#F2F4F7')
    rr(c, -58, -29, 116, 34, 9)
    fill(c, '#202837')
    text(s, s.str('text', '已打卡'), 0, -12, { size: 23, font: F.hei, weight: 900, fill: '#A8FFBD', maxW: 96 })
    const pts = checkPts(0, 36, 34)
    trim(c, pts, s.still ? 1 : ease.out3(seg(s.t, 0.85, 1.15)))
    stroke(c, s.col('accent', GREEN), 7)
    sparks(s, { n: 12, x: 37, y: 25, t0: 1.08, r1: 34, colors: [s.col('accent', GREEN), YELLOW, '#FFFFFF'], seed: 12 })
    c.restore()
  }
})

add({
  id: 'pk-work-briefcase',
  name: '公文包',
  box: [175, 150],
  at: [0.75, 0.55],
  kw: '公文包 商务 职场 上班 出差 briefcase',
  note: '公文包落地回弹，金属扣发亮，常驻时轻微上下晃动像刚拎起来',
  params: [pText('text', '标签', 'BUSINESS'), pColor('accent', '皮革色', '#A96A3A')],
  draw: (s) => {
    const c = s.c
    c.save()
    intro(s)
    c.translate(0, s.still ? 0 : s.osc(2.2) * 2)
    const col = s.col('accent', '#A96A3A')
    rr(c, -31, -58, 62, 26, 10)
    stroke(c, shade(col, -0.35), 6)
    const body = (): void => rr(c, -72, -40, 144, 94, 15)
    cut(s, body, { w: 3.4 })
    body()
    fill(c, lg(c, -70, -40, 70, 54, shade(col, 0.25), col, shade(col, -0.28)))
    rr(c, -72, -12, 144, 16, 0)
    fill(c, rgba('#000000', 0.12))
    rrc(c, 0, -4, 27, 21, 5)
    fill(c, lg(c, -14, -14, 14, 8, '#FFE899', '#B98724'))
    text(s, s.str('text', 'BUSINESS'), 0, 34, { size: 13, font: F.cond, weight: 900, fill: 'rgba(255,255,255,0.82)', sp: 1.8, maxW: 112 })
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
  params: [pText('text', '弹窗文字', '新任务来了'), pColor('accent', '弹窗色', BLUE)],
  draw: (s) => {
    const c = s.c
    c.save()
    intro(s)
    card(s, -82, -52, 164, 104, 12, '#DDE7F5')
    rr(c, -66, -36, 132, 72, 8)
    fill(c, lg(c, -66, -36, 66, 36, '#182236', '#2E4168'))
    smallLine(c, -48, -12, 62, 'rgba(255,255,255,0.18)')
    smallLine(c, -48, 3, 86, 'rgba(255,255,255,0.14)')
    smallLine(c, -48, 18, 45, 'rgba(255,255,255,0.12)')
    rr(c, -16, 53, 32, 23, 4)
    fill(c, '#768292')
    rr(c, -54, 74, 108, 8, 4)
    fill(c, '#A5ADBA')
    const u = s.still ? 1 : ease.out3(seg(s.t, 0.55, 0.95))
    c.save()
    c.translate((1 - u) * 54, -4 + (s.still ? 0 : s.osc(1.8) * 1.2))
    c.globalAlpha *= u
    rrc(c, 38, -32, 112, 44, 12)
    drop(s, 0.35, 9, 4)
    fill(c, lg(c, -18, -54, 94, -10, shade(s.col('accent', BLUE), 0.24), s.col('accent', BLUE)))
    noShadow(c)
    circ(c, -8, -32, 9)
    fill(c, '#FFFFFF')
    text(s, '!', -8, -31, { size: 15, font: F.black, weight: 900, fill: s.col('accent', BLUE) })
    text(s, s.str('text', '新任务来了'), 31, -31, { size: 15, font: F.hei, weight: 900, fill: '#FFFFFF', align: 'center', maxW: 78 })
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
  params: [pText('text', '小字', '附件'), pColor('accent', '金属色', '#7B8EA8')],
  draw: (s) => {
    const c = s.c
    c.save()
    intro(s)
    c.rotate((s.still ? 0 : s.osc(2) * 0.04) + rad(-13))
    card(s, -35, -39, 90, 110, 9, '#FFFDF7')
    smallLine(c, -18, -6, 54)
    smallLine(c, -18, 12, 42)
    text(s, s.str('text', '附件'), 10, 44, { size: 16, font: F.hei, weight: 900, fill: rgba(INK, 0.6), maxW: 54 })
    const col = s.col('accent', '#7B8EA8')
    c.beginPath()
    c.moveTo(-20, -44)
    c.bezierCurveTo(-48, -36, -45, 12, -17, 15)
    c.bezierCurveTo(14, 18, 26, -30, -1, -31)
    c.bezierCurveTo(-21, -32, -26, 4, -6, 5)
    stroke(c, '#FFFFFF', 13)
    c.beginPath()
    c.moveTo(-20, -44)
    c.bezierCurveTo(-48, -36, -45, 12, -17, 15)
    c.bezierCurveTo(14, 18, 26, -30, -1, -31)
    c.bezierCurveTo(-21, -32, -26, 4, -6, 5)
    stroke(c, lg(c, -45, -44, 25, 18, shade(col, 0.5), col, shade(col, -0.25)), 6)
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
  params: [pText('text', '金额', '¥9527'), pColor('accent', '主色', CYAN)],
  draw: (s) => {
    const c = s.c
    c.save()
    intro(s)
    card(s, -58, -78, 116, 156, 17, '#EFF5F7')
    rr(c, -42, -62, 84, 34, 8)
    fill(c, '#213040')
    text(s, s.str('text', '¥9527'), 0, -44, { size: 22, font: F.cond, weight: 900, fill: '#B9FFD8', maxW: 74 })
    for (let j = 0; j < 4; j += 1) {
      for (let i = 0; i < 3; i += 1) {
        const k = j * 3 + i
        const on = s.still ? (k === 10 ? 1 : 0) : Math.max(0, 1 - Math.abs(s.t - (0.55 + k * 0.08)) * 5)
        rr(c, -39 + i * 28, -12 + j * 25, 22, 18, 5)
        fill(c, on > 0 ? rgba(s.col('accent', CYAN), 0.35 + on * 0.55) : '#FFFFFF')
        stroke(c, 'rgba(38,50,65,0.12)', 1)
      }
    }
    c.restore()
  }
})

add({
  id: 'pk-work-salary',
  name: '工资到账',
  box: [180, 170],
  at: [0.74, 0.3],
  kw: '工资 薪水 钱袋 到账 money salary 发薪',
  note: '钱袋从上方砸下弹起，金币从袋口蹦出，底部标签显示工资到账',
  params: [pText('text', '文案', '工资到账'), pColor('accent', '钱袋色', '#D8A84A')],
  draw: (s) => {
    const c = s.c
    c.save()
    intro(s)
    const bounce = s.still ? 0 : Math.abs(s.osc(1.8)) * 1.8
    c.translate(0, -bounce)
    const col = s.col('accent', '#D8A84A')
    c.beginPath()
    c.moveTo(-24, -46)
    c.quadraticCurveTo(0, -64, 24, -46)
    c.lineTo(14, -26)
    c.lineTo(-14, -26)
    c.closePath()
    fill(c, lg(c, -24, -64, 24, -26, shade(col, 0.35), col))
    const bag = (): void => {
      c.beginPath()
      c.moveTo(-20, -29)
      c.bezierCurveTo(-67, -18, -62, 68, 0, 72)
      c.bezierCurveTo(62, 68, 67, -18, 20, -29)
      c.closePath()
    }
    cut(s, bag, { w: 3.5 })
    bag()
    fill(c, lg(c, -56, -30, 50, 74, shade(col, 0.32), col, shade(col, -0.2)))
    text(s, '￥', 0, 20, { size: 52, font: F.black, weight: 900, fill: '#FFFFFF', st: [[shade(col, -0.3), 4]] })
    for (let i = 0; i < 5; i += 1) {
      const u = s.still ? rnd(i, 6) : s.ph(1.4, i * 0.17)
      const x = -52 + i * 26 + Math.sin(u * TAU) * 4
      const y = -72 + u * 35
      circ(c, x, y, 8)
      fill(c, lg(c, x - 8, y - 8, x + 8, y + 8, '#FFF0A6', '#E3A72B'))
    }
    label(s, 0, 88, 112, 28, GREEN, s.str('text', '工资到账'), 15)
    c.restore()
  }
})

add({
  id: 'pk-work-raise',
  name: '加薪箭头',
  box: [195, 165],
  at: [0.5, 0.23],
  kw: '加薪 涨薪 上升 箭头 收入 职场',
  note: '数字从 0 滚到加薪百分比，粗箭头向上冲出并带尾迹，常驻时箭头轻轻脉冲',
  params: [pText('text', '涨幅', '+30%'), pColor('accent', '箭头色', GREEN)],
  draw: (s) => {
    const c = s.c
    c.save()
    intro(s)
    card(s, -80, -52, 160, 104, 18, '#F6FFF8')
    const u = s.still ? 1 : ease.out3(seg(s.t, 0.35, 1.05))
    poly(c, [-45, 30, -6, -8, 14, 12, 58, -40, 70, -28, 17, 36, -5, 15, -34, 44])
    fill(c, lg(c, -40, 40, 66, -40, shade(s.col('accent', GREEN), 0.3), s.col('accent', GREEN)))
    text(s, s.str('text', '+30%'), -26, -17, { size: 38, font: F.black, weight: 900, fill: s.col('accent', GREEN), st: [['#FFFFFF', 7]], maxW: 88 })
    ringProgress(s, 48, 27, 18, u, s.col('accent', GREEN), 4)
    spark(c, 66, -50, 10 + (s.still ? 0 : s.osc(1.2) * 2), 0.22, s.t)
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
  params: [pText('text', '文字', 'IDEA'), pColor('accent', '光色', YELLOW)],
  draw: (s) => {
    const c = s.c
    c.save()
    intro(s)
    const on = s.still ? 1 : ease.out3(seg(s.t, 0.42, 0.82))
    if (on > 0) {
      circ(c, 0, -15, 62)
      fill(c, rgba(s.col('accent', YELLOW), 0.12 + on * 0.18))
    }
    for (let i = 0; i < 9; i += 1) {
      const u = s.still ? 1 : seg(s.t, 0.62 + i * 0.03, 0.95 + i * 0.03)
      const a = -PI + (i / 8) * PI
      c.beginPath()
      c.moveTo(Math.cos(a) * 55, -22 + Math.sin(a) * 55)
      c.lineTo(Math.cos(a) * (55 + 18 * u), -22 + Math.sin(a) * (55 + 18 * u))
      stroke(c, rgba(s.col('accent', YELLOW), u), 3)
    }
    circ(c, 0, -22, 42)
    drop(s, 0.25, 9, 3)
    fill(c, lg(c, -25, -58, 25, 22, '#FFF9CC', s.col('accent', YELLOW), '#F3A93B'))
    noShadow(c)
    rr(c, -22, 17, 44, 34, 8)
    fill(c, lg(c, 0, 17, 0, 51, '#818998', '#404856'))
    text(s, s.str('text', 'IDEA'), 0, -21, { size: 15, font: F.cond, weight: 900, fill: rgba(INK, 0.72), sp: 1.4, maxW: 58 })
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
  note: '复古电话左右抖动，两侧声波不断扩散，屏幕可改为客户来电',
  params: [pText('text', '来电', '客户来电'), pColor('accent', '电话色', ORANGE)],
  draw: (s) => {
    const c = s.c
    c.save()
    intro(s)
    const shake = s.still ? 0 : Math.sin(s.t * 32) * 2
    c.translate(shake, 0)
    for (let i = 0; i < 2; i += 1) {
      const side = i ? 1 : -1
      const u = s.still ? 0.5 : s.ph(0.85, i * 0.2)
      c.save()
      c.globalAlpha *= 1 - u
      c.beginPath()
      c.arc(side * 54, -8, 18 + u * 28, -PI / 2, PI / 2, side < 0)
      stroke(c, rgba(s.col('accent', ORANGE), 0.7), 3)
      c.restore()
    }
    rr(c, -55, -42, 110, 42, 20)
    fill(c, lg(c, -55, -42, 55, 0, shade(s.col('accent', ORANGE), 0.25), s.col('accent', ORANGE)))
    rr(c, -41, -12, 82, 70, 20)
    drop(s, 0.32, 9, 4)
    fill(c, lg(c, -41, -12, 41, 58, shade(s.col('accent', ORANGE), 0.1), s.col('accent', ORANGE), shade(s.col('accent', ORANGE), -0.25)))
    noShadow(c)
    for (let i = 0; i < 9; i += 1) {
      circ(c, -20 + (i % 3) * 20, 10 + Math.floor(i / 3) * 16, 5)
      fill(c, 'rgba(255,255,255,0.8)')
    }
    text(s, s.str('text', '客户来电'), 0, 75, { size: 17, font: F.hei, weight: 900, fill: '#FFFFFF', st: [[INK, 4]], maxW: 116 })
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
  params: [pText('text', '标签', '摸鱼'), pColor('accent', '鱼色', CYAN)],
  draw: (s) => {
    const c = s.c
    c.save()
    intro(s)
    c.save()
    c.globalAlpha *= 0.75
    c.beginPath()
    for (let i = 0; i <= 32; i += 1) {
      const x = -82 + i * 5.2
      const y = 34 + Math.sin(i * 0.65 + s.t * 2.4) * 5
      if (i === 0) c.moveTo(x, y)
      else c.lineTo(x, y)
    }
    stroke(c, rgba(BLUE, 0.45), 3)
    c.restore()
    const swim = s.still ? 0 : s.osc(2.2) * 10
    c.translate(swim, 0)
    const col = s.col('accent', CYAN)
    c.beginPath()
    c.ellipse(0, -5, 48, 27, 0, 0, TAU)
    drop(s, 0.25, 7, 3)
    fill(c, lg(c, -45, -28, 45, 18, shade(col, 0.35), col, shade(col, -0.22)))
    noShadow(c)
    const tail = s.still ? 0 : Math.sin(s.t * 8) * 8
    poly(c, [-47, -5, -82, -25 + tail, -74, -5, -82, 18 - tail])
    fill(c, shade(col, -0.08))
    circ(c, 25, -12, 4)
    fill(c, INK)
    for (let i = 0; i < 4; i += 1) {
      const ph = s.still ? rnd(i, 2) : s.ph(1.8, i * 0.21)
      circ(c, 48 + i * 13, -18 - ph * 36, 3 + i)
      fill(c, rgba(BLUE, 0.28 * (1 - ph)))
    }
    label(s, 0, 57, 72, 28, BLUE, s.str('text', '摸鱼'), 16)
    c.restore()
  }
})

add({
  id: 'pk-work-overtime',
  name: '加班夜灯',
  box: [190, 180],
  at: [0.72, 0.27],
  kw: '加班 熬夜 月亮 台灯 办公 晚上 overtime',
  note: '月亮挂在上方，台灯咔哒亮起照在桌面上，灯光轻微呼吸',
  params: [pText('text', '标签', '加班中'), pColor('accent', '灯光色', YELLOW)],
  draw: (s) => {
    const c = s.c
    c.save()
    intro(s)
    const on = s.still ? 1 : ease.out3(seg(s.t, 0.48, 0.88))
    circ(c, -47, -55, 24)
    fill(c, '#FFE99A')
    circ(c, -35, -63, 23)
    fill(c, '#263241')
    for (let i = 0; i < 4; i += 1) {
      spark(c, 20 + i * 18, -74 + rnd(i, 5) * 24, 5, 0.25, s.t)
      fill(c, 'rgba(255,255,255,0.75)')
    }
    c.save()
    c.globalAlpha *= on * 0.75
    poly(c, [-12, -8, 45, -8, 92, 76, -58, 76])
    fill(c, lg(c, 16, -8, 14, 76, rgba(s.col('accent', YELLOW), 0.5), rgba(s.col('accent', YELLOW), 0)))
    c.restore()
    rr(c, 20, -9, 70, 22, 7)
    fill(c, '#5B6371')
    rr(c, 47, -7, 8, 72, 4)
    fill(c, '#485260')
    rr(c, 5, 62, 92, 11, 5)
    fill(c, '#5B6371')
    label(s, -3, 92, 90, 28, PURPLE, s.str('text', '加班中'), 15)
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
  params: [pText('text', '文字', '996'), pColor('accent', '警示色', YELLOW)],
  draw: (s) => {
    const c = s.c
    c.save()
    intro(s, 0.32, 0, 0)
    const path = (): void => rrc(c, 0, 0, 150, 88, 12)
    cut(s, path, { w: 3.6 })
    stripes(s, path, s.col('accent', YELLOW), INK, 16, -0.62)
    path()
    stroke(c, '#FFFFFF', 3)
    rrc(c, 0, 0, 112, 52, 8)
    fill(c, 'rgba(255,255,255,0.88)')
    text(s, s.str('text', '996'), 0, -2, { size: 42, font: F.black, weight: 900, fill: RED, st: [[INK, 3]], maxW: 98 })
    text(s, 'WARNING', 0, 35, { size: 10, font: F.cond, weight: 900, fill: INK, sp: 2 })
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
  note: '商务领带静态贴纸，带高光和描边，适合面试与管理类内容',
  params: [pText('text', '小字', 'JOB'), pColor('accent', '领带色', PURPLE)],
  draw: (s) => {
    const c = s.c
    c.save()
    intro(s, 0.32, 0, 0)
    const col = s.col('accent', PURPLE)
    poly(c, [-25, -74, 25, -74, 15, -38, -15, -38])
    drop(s, 0.28, 8, 4)
    fill(c, lg(c, -25, -74, 25, -38, shade(col, 0.35), col))
    noShadow(c)
    poly(c, [-16, -34, 16, -34, 36, 58, 0, 86, -36, 58])
    fill(c, lg(c, -36, -34, 36, 86, shade(col, 0.2), col, shade(col, -0.22)))
    poly(c, [-4, -34, 16, -34, 36, 58, 0, 86])
    fill(c, 'rgba(255,255,255,0.14)')
    text(s, s.str('text', 'JOB'), 0, 20, { size: 15, font: F.cond, weight: 900, fill: '#FFFFFF', sp: 2, maxW: 52 })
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

/** 西装袖 + 侧握的手（朝右），原点在手掌中心 */
function shakeHand(s: S, skin: string, sleeve: string, cuff = '#FFFFFF'): void {
  const c = s.c
  K.rr(c, -110, -20, 70, 40, 8)
  K.fill(c, K.lg(c, 0, -20, 0, 20, K.shade(sleeve, 0.25), sleeve, K.shade(sleeve, -0.35)))
  K.stroke(c, INK, 2.6)
  K.rr(c, -46, -17, 12, 34, 4)
  K.fill(c, cuff)
  K.stroke(c, INK, 2.2)
  K.circ(c, -40, 0, 2.4)
  K.fill(c, '#C9A24A')
  const palm = (): void => {
    c.beginPath()
    c.moveTo(-36, -15)
    c.quadraticCurveTo(-10, -24, 14, -16)
    c.quadraticCurveTo(30, -12, 36, -2)
    c.quadraticCurveTo(38, 8, 26, 12)
    c.quadraticCurveTo(4, 20, -36, 15)
    c.closePath()
  }
  palm()
  K.fill(c, K.lg(c, 0, -22, 0, 18, K.shade(skin, 0.25), skin, K.shade(skin, -0.2)))
  K.stroke(c, INK, 2.6)
  for (let i = 0; i < 3; i += 1) {
    c.beginPath()
    c.moveTo(4 + i * 9, -14 + i * 2)
    c.quadraticCurveTo(10 + i * 9, -2, 6 + i * 8, 10)
    K.stroke(c, K.rgba(INK, 0.45), 1.6)
  }
  // 拇指压在上面
  c.beginPath()
  c.moveTo(-14, -16)
  c.quadraticCurveTo(6, -30, 24, -22)
  c.quadraticCurveTo(30, -18, 24, -14)
  c.quadraticCurveTo(6, -14, -6, -8)
  c.closePath()
  K.fill(c, K.shade(skin, 0.1))
  K.stroke(c, INK, 2.4)
}

add({
  id: 'pk-work-handshake',
  name: '握手成交',
  box: [250, 200],
  at: [0.5, 0.62],
  kw: '握手 成交 合作 签约 达成 共识 双赢 商务 谈判 deal',
  note: '两只西装袖的手从两侧伸进来「啪」地握在一起，上下摇两下，握点迸出金色火花和冲击环，上方弹出金框「成交！」与 DEAL 小字',
  params: [pText('text', '文字', '成交！'), pColor('accent', '西装色', '#2E3A59')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', '#2E3A59')
    const hit = 0.45
    const u = s.still ? 1 : K.ease.out3(seg(t, 0, hit))
    const shake = s.still ? 0 : Math.sin(seg(t, hit, hit + 0.9) * TAU * 2) * 8 * (1 - seg(t, hit, hit + 0.9))
    c.save()
    c.translate(0, 26 + shake)
    c.save()
    c.translate(-K.lerp(120, 10, u), 0)
    shakeHand(s, SKIN_A, col)
    c.restore()
    c.save()
    c.translate(K.lerp(120, 10, u), 4)
    c.scale(-1, 1)
    shakeHand(s, SKIN_B, K.shade(col, -0.25), '#E8F0FF')
    c.restore()
    c.restore()
    K.ring(s, 0, 20, hit, 18, 110, '#FFE7A0', 6, 0.5)
    K.sparks(s, { n: 12, y: 20, t0: hit, dur: 0.7, r0: 20, r1: 100, size: 3.6, colors: [YELLOW, '#FFFFFF', ORANGE], kind: 'star', seed: 7 })
    const be = s.still ? 1 : K.ease.back(seg(t, hit + 0.1, hit + 0.45), 2.4)
    if (be > 0) {
      c.save()
      K.scaleAt(c, 0, -58, Math.max(0.001, be))
      const plate = (): void => rrc(c, 0, -58, 124, 46, 12)
      cut(s, plate, { w: 4 })
      plate()
      fill(c, K.gold(c, -81, -35))
      rrc(c, 0, -58, 112, 34, 8)
      fill(c, lg(c, 0, -75, 0, -41, '#B3202A', '#7A1018'))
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
