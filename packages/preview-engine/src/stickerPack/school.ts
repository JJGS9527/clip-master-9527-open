/**
 * 学校：上课 / 考试 / 校园生活类贴纸（上课铃、满分、小红花、课程表、校车、毕业帽…）。
 *
 * 统一调性：蜡笔原色（红黄蓝绿）+ 作业本纸 + 圆体字，造型圆润、动作有弹性。
 * 坐标与时间约定见 kit.ts（100 单位 = 画面短边 30%，s.t = 片段内秒数）。
 */

import type { StickerAssetDef } from '../stickers'
import * as K from './kit'
import { F, PI, TAU, c01, cut, drop, ease, fill, lg, noShadow, pText, pColor, pack, rgba, rr, rrc, seg, shade, stroke, text, type PackSpec, type Pt, type S } from './kit'

export const SCHOOL_STICKERS: StickerAssetDef[] = []
const add = (spec: Omit<PackSpec, 'cat'>): void => {
  SCHOOL_STICKERS.push(pack({ ...spec, cat: 'school' }))
}

const RED = '#EF4B3F'
const YEL = '#FFC83D'
const BLU = '#3C7DF6'
const GRN = '#35B86A'
const INK = '#2A2B33'
const PAPER = '#FFFDF6'

/** 作业本纸：圆角纸片 + 蓝色横线 + 红色页边线 */
function notebook(s: S, x: number, y: number, w: number, h: number, gap = 12, margin = true): void {
  const c = s.c
  const card = (): void => rr(c, x, y, w, h, 6)
  drop(s, 0.36, 12, 5)
  card()
  fill(c, lg(c, 0, y, 0, y + h, '#FFFFFF', PAPER, '#F2EBDA'))
  noShadow(c)
  c.save()
  card()
  c.clip()
  c.strokeStyle = 'rgba(70,130,220,0.28)'
  c.lineWidth = 1
  c.beginPath()
  for (let yy = y + gap * 1.6; yy < y + h - 4; yy += gap) {
    c.moveTo(x, yy)
    c.lineTo(x + w, yy)
  }
  c.stroke()
  if (margin) {
    c.strokeStyle = 'rgba(230,70,60,0.45)'
    c.beginPath()
    c.moveTo(x + 16, y)
    c.lineTo(x + 16, y + h)
    c.stroke()
  }
  c.restore()
}

/**
 * 圆体粗字 + 内圈描边 + 深色外描边（学校类的标准标签字）。
 * 白字要给一个彩色内圈（ring），不然白字和白描边糊成一团。
 */
function label(s: S, str: string, x: number, y: number, size: number, col: string, maxW = 180, ring = '#FFFFFF'): void {
  text(s, str, x, y, { size, font: F.fun, weight: 900, fill: col, st: [[INK, size * 0.27], [ring, size * 0.14]], sh: ['rgba(0,0,0,0.3)', 6, 3], maxW })
}

/** 红笔（笔尖在 (x, y)，笔身朝右上；lift 0..1 抬起） */
function redPen(s: S, x: number, y: number, lift = 0, col = RED): void {
  const c = s.c
  c.save()
  c.translate(x + lift * 20, y - lift * 24)
  c.rotate(-0.9)
  drop(s, 0.35, 7, 5)
  K.poly(c, [0, 0, 12, -4.6, 12, 4.6])
  fill(c, shade(col, -0.2))
  noShadow(c)
  rr(c, 11, -6, 12, 12, 2)
  fill(c, lg(c, 0, -6, 0, 6, '#E9ECF1', '#9AA1AC'))
  drop(s, 0.35, 7, 5)
  rr(c, 22, -7, 70, 14, 7)
  fill(c, lg(c, 0, -7, 0, 7, shade(col, 0.35), col, shade(col, -0.3)))
  noShadow(c)
  rr(c, 26, -4.6, 60, 2.4, 1.2)
  fill(c, 'rgba(255,255,255,0.45)')
  rr(c, 52, -10, 34, 3.6, 1.8)
  fill(c, shade(col, -0.35))
  c.restore()
}

add({
  id: 'pk-school-bell',
  name: '上课铃',
  box: [200, 200],
  at: [0.5, 0.24],
  kw: '上课 铃铛 打铃 上课铃 下课铃 开学 铃声',
  note: '黄铜手摇铃左右摇个不停，铃舌慢半拍跟着甩，摇到哪边哪边冒声波；下方「上课啦」一跳一跳',
  params: [pText('text', '文字', '上课啦'), pColor('accent', '文字色', RED)],
  draw: (s) => {
    const c = s.c
    const accent = s.col('accent', RED)
    const e = ease.back(s.in(0.35), 1.8)
    const w = s.t * TAU * 1.5
    const sw = s.still ? 0.2 : Math.sin(w) * 0.42 * c01(s.t / 0.3)
    const lag = s.still ? -0.2 : Math.sin(w - 0.9) * 0.55 * c01(s.t / 0.3)
    if (!s.still && Math.abs(Math.sin(w)) > 0.35) {
      const side = Math.sign(Math.sin(w))
      c.save()
      c.globalAlpha *= (Math.abs(Math.sin(w)) - 0.35) / 0.65
      for (const r of [70, 86]) {
        c.beginPath()
        if (side > 0) c.arc(0, -10, r, -0.6, 0.2)
        else c.arc(0, -10, r, PI - 0.2, PI + 0.6)
        stroke(c, '#FFFFFF', 4.5)
      }
      c.restore()
    }
    c.save()
    K.scaleAt(c, 0, -20, Math.max(0.001, e))
    K.rotAt(c, 0, -80, sw)
    const body = (): void => {
      c.beginPath()
      c.moveTo(-15, -40)
      c.bezierCurveTo(-18, -10, -30, 8, -46, 28)
      c.quadraticCurveTo(0, 40, 46, 28)
      c.bezierCurveTo(30, 8, 18, -10, 15, -40)
      c.closePath()
    }
    drop(s, 0.4, 10, 5)
    rr(c, -8, -84, 16, 46, 7)
    fill(c, lg(c, -8, 0, 8, 0, '#5A2E12', '#C98A4E', '#7A4219'))
    noShadow(c)
    K.cut(s, body, { w: 4 })
    body()
    fill(c, K.gold(c, 0, 0, -46, 46))
    K.ell(c, 0, -40, 18, 6)
    fill(c, K.gold(c, -46, -34))
    K.ell(c, 0, 28, 44, 8.5)
    fill(c, lg(c, 0, 20, 0, 36, '#3A2404', '#1A0F00'))
    const bx = K.clamp(-lag * 30, -28, 28)
    K.circ(c, bx, 30, 8.5)
    fill(c, K.rg(c, bx - 3, 27, 1, 9, '#FFF3B0', '#C99A2E', '#6E4A12'))
    c.beginPath()
    c.ellipse(0, 28, 46, 9.5, 0, 0.05, PI - 0.05)
    stroke(c, '#FFF0B0', 2.4)
    c.beginPath()
    c.moveTo(-8, -32)
    c.bezierCurveTo(-11, -10, -18, 6, -28, 22)
    stroke(c, 'rgba(255,255,255,0.65)', 3.4)
    c.restore()
    K.chars(s, s.str('text', '上课啦'), 0, 78, { size: 32, font: F.fun, weight: 900, fill: accent, st: [[INK, 9], ['#FFFFFF', 4.6]], sh: ['rgba(0,0,0,0.3)', 6, 3], maxW: 170 }, (i, n) => {
      const u = s.still ? 1 : seg(s.t, 0.2 + i * 0.08, 0.45 + i * 0.08)
      if (u <= 0) return null
      return { sc: K.popScale(u, 0.3, 2.4), y: s.still ? 0 : -Math.max(0, Math.sin((s.t * 1.5 - i / n) * TAU)) * 5 }
    })
  }
})

add({
  id: 'pk-school-score',
  name: '满分',
  box: [220, 175],
  at: [0.5, 0.26],
  kw: '满分 100分 考试 成绩 试卷 优秀 第一 分数',
  note: '试卷滑进来，红笔一笔一笔写出「100」，再画两道下划线、圈一个圈；圈完右上角弹出「满分」小章',
  params: [pText('num', '分数', '100'), pText('text', '试卷标题', '期末考试'), pText('text2', '小章', '满分')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const e = ease.out3(s.in(0.35))
    c.save()
    c.globalAlpha *= e
    c.translate((1 - e) * -40, 0)
    c.rotate(K.rad(-4))
    notebook(s, -96, -66, 192, 136, 13)
    text(s, s.str('text', '期末考试'), -72, -48, { size: 15, font: F.hei, weight: 900, fill: INK, align: 'left', maxW: 110 })
    text(s, '姓名：________', 20, -48, { size: 10, font: F.hei, weight: 600, fill: 'rgba(42,43,51,0.55)', align: 'left' })
    K.pline(c, -70, 54, 140, 'rgba(42,43,51,0.16)')
    const { strokes } = K.handDigits(s.str('num', '100'), 0, -2, 56)
    const wu = s.still ? 1 : ease.io2(seg(t, 0.35, 1.0))
    let tip: Pt | null = null
    if (wu > 0) {
      tip = K.strokeSeq(c, strokes, wu)
      stroke(c, RED, 6)
    }
    const lu = s.still ? 1 : ease.out2(seg(t, 1.0, 1.25))
    if (lu > 0) {
      for (const [y, l] of [
        [32, 1],
        [39, 0.8]
      ]) {
        const pts = K.wobble(K.bez([-50, y], [-15, y + 3], [20, y - 2], [50 * l, y + 1], 14), 0.8, y)
        K.trim(c, pts, lu)
        stroke(c, RED, 3.6)
      }
    }
    const cu = s.still ? 1 : ease.io2(seg(t, 1.2, 1.55))
    if (cu > 0) {
      K.trim(c, K.scribbleRing(0, 6, 74, 46, 4), cu)
      stroke(c, RED, 3.2)
    }
    const lift = s.still ? 1 : ease.in2(seg(t, 1.55, 1.8))
    if (lift < 1) {
      const p = cu > 0 ? K.along(K.scribbleRing(0, 6, 74, 46, 4), cu) : null
      const at: Pt = p ? [p.x, p.y] : tip ?? strokes[0][0]
      c.save()
      c.globalAlpha *= c01(seg(t, 0.2, 0.4) * 2) * (1 - lift)
      redPen(s, at[0], at[1], lift)
      c.restore()
    }
    c.restore()
    const su = s.still ? 1 : seg(t, 1.6, 1.85)
    if (su > 0) {
      c.save()
      c.translate(84, -64)
      c.rotate(K.rad(14))
      K.scaleAt(c, 0, 0, K.lerp(1.8, 1, ease.out3(su)))
      c.globalAlpha *= c01(su * 2)
      const disc = (): void => K.circ(c, 0, 0, 25)
      cut(s, disc, { w: 3, blur: 6, oy: 2 })
      disc()
      fill(c, K.rg(c, -6, -6, 2, 27, '#FF7A6E', RED, shade(RED, -0.3)))
      K.circ(c, 0, 0, 20)
      stroke(c, 'rgba(255,255,255,0.8)', 1.4)
      text(s, s.str('text2', '满分'), 0, 1, { size: 15, font: F.fun, weight: 900, fill: '#FFFFFF', maxW: 34 })
      c.restore()
    }
  }
})

/** 一片花瓣（尖朝外，根在原点，朝 -y 长） */
function petal(c: CanvasRenderingContext2D, len: number, wid: number): void {
  c.beginPath()
  c.moveTo(0, 0)
  c.bezierCurveTo(-wid, -len * 0.3, -wid * 0.9, -len * 0.9, 0, -len)
  c.bezierCurveTo(wid * 0.9, -len * 0.9, wid, -len * 0.3, 0, 0)
  c.closePath()
}

add({
  id: 'pk-school-flower',
  name: '小红花',
  box: [180, 215],
  at: [0.8, 0.26],
  kw: '小红花 奖励 表扬 真棒 夸奖 红花 优秀 好孩子',
  note: '花茎先长出来，外圈八片花瓣一片片弹开、内圈再开一层，花心是个笑脸；开好后整朵花轻轻摇，下方「奖励小红花」',
  params: [pText('text', '标签', '奖励小红花'), pColor('accent', '花色', RED)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', RED)
    const cy = -26
    const se = s.still ? 1 : ease.out3(seg(t, 0, 0.35))
    c.save()
    c.globalAlpha *= se
    c.beginPath()
    c.moveTo(0, cy + 20)
    c.quadraticCurveTo(8, cy + 58, 0, cy + 88 * se + 8)
    stroke(c, '#FFFFFF', 11)
    c.beginPath()
    c.moveTo(0, cy + 20)
    c.quadraticCurveTo(8, cy + 58, 0, cy + 88 * se + 8)
    stroke(c, '#2E9B55', 5.5)
    for (const d of [-1, 1]) {
      c.save()
      c.translate(3, cy + 62)
      c.rotate(d * 1.05)
      petal(c, 26 * se, 11)
      stroke(c, '#FFFFFF', 6)
      petal(c, 26 * se, 11)
      fill(c, lg(c, 0, 0, 0, -26, '#1F8A47', '#5ED68A'))
      c.restore()
    }
    c.restore()
    c.save()
    c.translate(0, cy)
    c.rotate(s.still ? 0 : Math.sin(t * 1.6) * 0.07)
    const ring = (n: number, len: number, wid: number, rot: number, t0: number, paint: (i: number) => CanvasGradient, outline: boolean): void => {
      for (let i = 0; i < n; i += 1) {
        const u = s.still ? 1 : seg(t, t0 + i * 0.05, t0 + 0.3 + i * 0.05)
        if (u <= 0) continue
        const k = K.popScale(u, 0, 2.2)
        c.save()
        c.rotate(rot + (i * TAU) / n)
        c.scale(k, k)
        petal(c, len, wid)
        if (outline) {
          drop(s, 0.3, 8, 3)
          stroke(c, '#FFFFFF', 8)
          noShadow(c)
          petal(c, len, wid)
        }
        fill(c, paint(i))
        petal(c, len, wid)
        stroke(c, rgba(shade(col, -0.45), 0.5), 1.2)
        c.restore()
      }
    }
    ring(8, 54, 27, 0, 0.2, () => lg(c, 0, 0, 0, -54, shade(col, -0.25), col, shade(col, 0.35)), true)
    ring(8, 36, 19, PI / 8, 0.45, () => lg(c, 0, 0, 0, -36, shade(col, 0.1), shade(col, 0.5)), false)
    const fu = s.still ? 1 : ease.back(seg(t, 0.6, 0.85), 2.4)
    if (fu > 0) {
      c.save()
      c.scale(fu, fu)
      K.circ(c, 0, 0, 19)
      fill(c, K.rg(c, -5, -6, 2, 20, '#FFF4B0', YEL, '#F29A0A'))
      K.circ(c, -6.5, -3, 2.4)
      fill(c, INK)
      K.circ(c, 6.5, -3, 2.4)
      fill(c, INK)
      c.beginPath()
      c.arc(0, 1, 8, 0.25 * PI, 0.75 * PI)
      stroke(c, INK, 2.2)
      K.ell(c, -11, 4, 3.4, 2.2)
      fill(c, 'rgba(255,110,90,0.55)')
      K.ell(c, 11, 4, 3.4, 2.2)
      fill(c, 'rgba(255,110,90,0.55)')
      c.restore()
    }
    c.restore()
    const le = s.still ? 1 : ease.back(seg(t, 0.85, 1.15), 1.8)
    if (le > 0) {
      c.save()
      K.scaleAt(c, 0, 86, Math.max(0.001, le))
      const pill = (): void => rrc(c, 0, 86, 150, 36, 18)
      cut(s, pill, { w: 4 })
      pill()
      fill(c, lg(c, 0, 68, 0, 104, '#FFE27A', YEL))
      text(s, s.str('text', '奖励小红花'), 0, 86.5, { size: 19, font: F.fun, weight: 900, fill: shade(col, -0.2), maxW: 130 })
      c.restore()
    }
  }
})

/** 张开的手掌（腕在原点、指尖朝 -y）：先整体描深色轮廓，再整体填肤色，轮廓连成一片 */
function palm(s: S, skin = '#FFD7B5'): void {
  const c = s.c
  const each = (paint: (fn: () => void) => void): void => {
    // rr 每次都会 beginPath，所以一块一块画
    const shapes: Array<() => void> = []
    shapes.push(() => rr(c, -19, -40, 38, 44, 15))
    const fingers: Array<[number, number, number]> = [
      [-14, -0.16, 30],
      [-4.6, -0.05, 37],
      [4.8, 0.05, 35],
      [14, 0.17, 27]
    ]
    for (const [x, a, len] of fingers) {
      shapes.push(() => {
        c.save()
        c.translate(x, -30)
        c.rotate(a)
        rr(c, -4.8, -len, 9.6, len + 6, 4.8)
        c.restore()
      })
    }
    shapes.push(() => {
      c.save()
      c.translate(-17, -12)
      c.rotate(-0.95)
      rr(c, -5, -26, 10, 28, 5)
      c.restore()
    })
    for (const fn of shapes) paint(fn)
  }
  drop(s, 0.3, 8, 4)
  each((fn) => {
    fn()
    stroke(c, INK, 5)
  })
  noShadow(c)
  each((fn) => {
    fn()
    fill(c, skin)
  })
  c.beginPath()
  c.arc(2, -4, 9, PI * 0.15, PI * 0.85)
  stroke(c, 'rgba(180,110,70,0.45)', 1.6)
}

add({
  id: 'pk-school-raisehand',
  name: '我来回答',
  box: [220, 200],
  at: [0.3, 0.3],
  kw: '举手 回答 提问 我知道 发言 积极 课堂 抢答',
  note: '袖子里伸出一只手高高举起、左右挥着，手边有动感线；旁边对话框弹出「我来回答！」',
  params: [pText('text', '对话框', '我来回答！'), pColor('accent', '袖子色', BLU)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const sleeve = s.col('accent', BLU)
    const up = s.still ? 1 : ease.back(seg(t, 0, 0.45), 1.6)
    const wave = s.still ? 0.1 : Math.sin((t - 0.45) * TAU * 1.6) * 0.22 * c01((t - 0.35) / 0.3)
    const ax = -46
    c.save()
    c.beginPath()
    c.rect(-200, -200, 400, 296)
    c.clip()
    c.translate(ax, (1 - up) * 120)
    K.rotAt(c, 0, 96, wave)
    rr(c, -13, 0, 26, 74, 12)
    stroke(c, INK, 5)
    rr(c, -13, 0, 26, 74, 12)
    fill(c, '#FFD7B5')
    palm(s)
    const cuff = (): void => rr(c, -21, 50, 42, 60, 10)
    drop(s, 0.3, 8, 4)
    cuff()
    stroke(c, INK, 5)
    noShadow(c)
    cuff()
    fill(c, lg(c, -21, 0, 21, 0, shade(sleeve, 0.25), sleeve, shade(sleeve, -0.2)))
    rr(c, -21, 56, 42, 7, 2)
    fill(c, '#FFFFFF')
    c.restore()
    if (!s.still && t > 0.5) {
      c.save()
      c.translate(ax, 0)
      K.rotAt(c, 0, 96, wave)
      c.globalAlpha *= 0.85
      c.strokeStyle = '#FFFFFF'
      c.lineWidth = 3.4
      c.lineCap = 'round'
      const side = wave > 0 ? -1 : 1
      c.beginPath()
      for (const [r, a] of [
        [60, 0.32],
        [70, 0.12],
        [62, -0.1]
      ]) {
        const ang = -PI / 2 + side * 0.55 + a * side
        c.moveTo(Math.cos(ang) * r, 96 - 150 + Math.sin(ang) * r * 0.2 + a * 40)
        c.lineTo(Math.cos(ang) * (r + 12), 96 - 150 + Math.sin(ang) * r * 0.2 + a * 40)
      }
      c.stroke()
      c.restore()
    }
    const be = s.still ? 1 : ease.back(seg(t, 0.45, 0.75), 2)
    if (be > 0) {
      c.save()
      K.scaleAt(c, 4, -40, Math.max(0.001, be))
      const shape = (): void => K.bubble(c, 4, -94, 104, 52, 18, -14, -40, 14)
      cut(s, shape, { w: 4 })
      shape()
      fill(c, lg(c, 0, -94, 0, -42, '#FFFFFF', '#EEF3FF'))
      text(s, s.str('text', '我来回答！'), 56, -68, { size: 19, font: F.fun, weight: 900, fill: INK, maxW: 90 })
      c.restore()
    }
  }
})

const SUBJECT_COLOR: Record<string, string> = { 语: RED, 数: BLU, 英: '#9B5CF6', 体: GRN, 美: '#FF8A3D', 音: '#FF5FA2', 科: '#17B3C9' }

add({
  id: 'pk-school-timetable',
  name: '课程表',
  box: [230, 170],
  at: [0.5, 0.28],
  kw: '课程表 课表 上课 安排 星期 课程 时间表',
  note: '课程表卡片立起来，彩色课程块一格一格弹进去，「今天」那一列套上一圈会呼吸的黄框',
  params: [
    pText('text', '标题', '课程表'),
    K.pSelect('today', '今天是', '2', [
      ['0', '周一'],
      ['1', '周二'],
      ['2', '周三'],
      ['3', '周四'],
      ['4', '周五']
    ])
  ],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const e = ease.back(s.in(0.35), 1.5)
    const today = K.clamp(Math.round(Number(s.str('today', '2')) || 0), 0, 4)
    const grid = ['语数英数语', '数语科英数', '英体语美音', '美音数体科']
    const W = 216
    const H = 156
    const cw = 34
    const ch = 24
    const gx = -W / 2 + 40
    const gy = -H / 2 + 50
    c.save()
    K.scaleAt(c, 0, H / 2, Math.max(0.001, e), Math.max(0.001, ease.out3(s.in(0.3))))
    const card = (): void => rrc(c, 0, 0, W, H, 14)
    cut(s, card, { w: 4.5 })
    card()
    fill(c, lg(c, 0, -H / 2, 0, H / 2, '#FFFFFF', '#F4F1E8'))
    c.save()
    card()
    c.clip()
    c.fillStyle = lg(c, 0, -H / 2, 0, -H / 2 + 26, shade(BLU, 0.15), BLU)
    c.fillRect(-W / 2, -H / 2, W, 26)
    c.restore()
    text(s, s.str('text', '课程表'), 0, -H / 2 + 13.5, { size: 15, font: F.fun, weight: 900, fill: '#FFFFFF', sp: 4, maxW: 120 })
    '一二三四五'.split('').forEach((d, i) => {
      text(s, d, gx + i * (cw + 2) + cw / 2, gy - 12, { size: 11, font: F.hei, weight: 900, fill: i === today ? shade(BLU, -0.1) : 'rgba(42,43,51,0.55)' })
    })
    for (let r = 0; r < 4; r += 1) {
      text(s, String(r + 1), -W / 2 + 22, gy + r * (ch + 3) + ch / 2, { size: 11, font: F.cond, weight: 700, fill: 'rgba(42,43,51,0.5)' })
      for (let k = 0; k < 5; k += 1) {
        const x = gx + k * (cw + 2)
        const y = gy + r * (ch + 3)
        rr(c, x, y, cw, ch, 5)
        fill(c, 'rgba(42,43,51,0.06)')
        const u = s.still ? 1 : seg(t, 0.3 + (r * 5 + k) * 0.035, 0.52 + (r * 5 + k) * 0.035)
        if (u <= 0) continue
        const subj = grid[r][k]
        const col = SUBJECT_COLOR[subj] ?? BLU
        c.save()
        K.scaleAt(c, x + cw / 2, y + ch / 2, K.popScale(u, 0.2, 2.4))
        rr(c, x, y, cw, ch, 5)
        fill(c, lg(c, 0, y, 0, y + ch, shade(col, 0.2), col))
        text(s, subj, x + cw / 2, y + ch / 2 + 0.5, { size: 13, font: F.fun, weight: 900, fill: '#FFFFFF' })
        c.restore()
      }
    }
    const he = s.still ? 1 : seg(t, 1.1, 1.35)
    if (he > 0) {
      const breathe = s.still ? 0 : (Math.sin((t - 1.1) * TAU * 1.1) + 1) / 2
      const x = gx + today * (cw + 2) - 3
      c.save()
      c.globalAlpha *= he
      K.glow(s, rgba(YEL, 0.8), 6 + breathe * 6)
      rr(c, x, gy - 21, cw + 6, ch * 4 + 3 * 3 + 25, 8)
      stroke(c, YEL, 3 + breathe * 1.2)
      c.restore()
      K.twinkle(s, x + cw + 6, gy - 22, 6, YEL, 1.2, 0.2)
    }
    c.restore()
  }
})

add({
  id: 'pk-school-backpack',
  name: '开学啦',
  box: [190, 230],
  at: [0.5, 0.3],
  kw: '开学 书包 开学季 上学 新学期 返校 背书包',
  note: '书包从下面蹦上来、落地压扁再弹起，蹦两下站稳；拉链头一直晃，上方「开学啦」和小星星',
  params: [pText('text', '文字', '开学啦'), pColor('accent', '书包色', '#FF6B5A')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', '#FF6B5A')
    const y = s.still ? 0 : K.keys(t, [[0, 130], [0.32, -26], [0.5, 0], [0.66, -12], [0.8, 0]], (u, a, b) => (b < a ? ease.out2(u) : ease.in2(u)))
    const land = s.still ? 0 : Math.max(Math.exp(-Math.pow((t - 0.5) / 0.05, 2)), 0.6 * Math.exp(-Math.pow((t - 0.8) / 0.05, 2)))
    const air = s.still ? 0 : c01(-y / 26)
    const sx = 1 + land * 0.13 - air * 0.05
    const sy = 1 - land * 0.14 + air * 0.07
    const by = 70
    c.save()
    c.globalAlpha *= 0.32 * (s.still ? 1 : c01(t / 0.3)) * (1 - air * 0.5)
    K.ell(c, 0, by + 4, 54 * (1 - air * 0.3), 8)
    fill(c, K.rg(c, 0, by + 4, 0, 54, 'rgba(0,0,0,0.9)', 'rgba(0,0,0,0)'))
    c.restore()
    c.save()
    c.translate(0, y)
    K.scaleAt(c, 0, by, sx, sy)
    const body = (): void => {
      c.beginPath()
      c.moveTo(-52, by - 10)
      c.lineTo(-52, -18)
      c.bezierCurveTo(-52, -58, 52, -58, 52, -18)
      c.lineTo(52, by - 10)
      c.quadraticCurveTo(52, by, 42, by)
      c.lineTo(-42, by)
      c.quadraticCurveTo(-52, by, -52, by - 10)
      c.closePath()
    }
    c.beginPath()
    c.moveTo(-16, -44)
    c.bezierCurveTo(-16, -72, 16, -72, 16, -44)
    stroke(c, INK, 11)
    c.beginPath()
    c.moveTo(-16, -44)
    c.bezierCurveTo(-16, -72, 16, -72, 16, -44)
    stroke(c, shade(col, -0.25), 6)
    cut(s, body, { w: 4.5 })
    body()
    fill(c, lg(c, -52, -50, 52, by, shade(col, 0.28), col, shade(col, -0.22)))
    K.gloss(s, body, -50, -10, 0.3)
    for (const d of [-1, 1]) {
      rr(c, d * 36 - 6, -34, 12, 70, 6)
      fill(c, rgba(shade(col, -0.4), 0.35))
    }
    const pocket = (): void => rr(c, -38, 12, 76, 48, 14)
    pocket()
    fill(c, lg(c, 0, 12, 0, 60, YEL, shade(YEL, -0.15)))
    pocket()
    stroke(c, rgba(shade(YEL, -0.5), 0.45), 1.6)
    c.save()
    c.setLineDash([3, 3])
    rr(c, -33, 17, 66, 38, 10)
    stroke(c, 'rgba(255,255,255,0.75)', 1.2)
    c.restore()
    c.beginPath()
    c.moveTo(-30, 22)
    c.lineTo(30, 22)
    stroke(c, INK, 2.2)
    const swing = s.still ? 0.2 : Math.sin(t * TAU * 1.7) * (0.35 + land * 0.5)
    c.save()
    c.translate(18, 22)
    c.rotate(swing)
    rr(c, -3, 0, 6, 16, 3)
    fill(c, K.chrome(c, 0, 16, -3, 3))
    K.circ(c, 0, 18, 4.5)
    fill(c, RED)
    c.restore()
    text(s, '★', 0, -18, { size: 22, fill: '#FFFFFF', sh: ['rgba(0,0,0,0.2)', 3, 1] })
    c.restore()
    const te = s.still ? 1 : ease.back(seg(t, 0.75, 1.05), 2)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 0, -86, Math.max(0.001, te))
      label(s, s.str('text', '开学啦'), 0, -84, 34, '#FFFFFF', 180, col)
      c.restore()
      K.twinkle(s, -78, -92, 7, YEL, 1.2, 0)
      K.twinkle(s, 80, -70, 5.5, '#FFFFFF', 1.5, 0.4)
    }
  }
})

/** 双色橡皮（中心在原点，横放）：左半粉色橡皮、右半蓝色纸套 */
function eraser(s: S, worn = 0): void {
  const c = s.c
  drop(s, 0.35, 8, 4)
  rr(c, -32 + worn * 6, -15, 64 - worn * 6, 30, 7)
  fill(c, lg(c, 0, -15, 0, 15, '#FFB3C1', '#FF8FA3', '#E66A82'))
  noShadow(c)
  rr(c, -4, -16, 38, 32, 4)
  fill(c, lg(c, 0, -16, 0, 16, shade(BLU, 0.2), BLU, shade(BLU, -0.25)))
  c.fillStyle = 'rgba(255,255,255,0.85)'
  c.fillRect(2, -16, 3, 32)
  c.fillRect(24, -16, 3, 32)
  text(s, 'ERASER', 15, 0.5, { size: 6.5, font: F.cond, weight: 700, fill: '#FFFFFF' })
  rr(c, -30 + worn * 6, -12, 24 - worn * 6, 4, 2)
  fill(c, 'rgba(255,255,255,0.5)')
}

add({
  id: 'pk-school-eraser',
  name: '知错就改',
  box: [220, 170],
  at: [0.5, 0.28],
  kw: '改错 橡皮 擦掉 错误 改正 订正 纠错 知错就改',
  note: '纸上先打一个红叉，橡皮来回使劲擦、碎屑往下掉，红叉越擦越淡；擦干净后画上一个绿色大勾',
  params: [pText('text', '文字', '知错就改')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const e = ease.out3(s.in(0.3))
    c.save()
    c.globalAlpha *= e
    c.translate(0, (1 - e) * 16)
    notebook(s, -92, -60, 184, 112, 14)
    const xu = s.still ? 1 : ease.out2(seg(t, 0.3, 0.55))
    const fade = s.still ? 1 : seg(t, 0.68, 1.35)
    if (xu > 0 && fade < 1) {
      c.save()
      c.globalAlpha *= 1 - fade
      for (const [a, b] of [
        [
          [-26, -30],
          [26, 22]
        ],
        [
          [26, -30],
          [-26, 22]
        ]
      ] as Array<[Pt, Pt]>) {
        K.trim(c, K.wobble([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], b], 1.2, a[0]), xu)
        stroke(c, RED, 7)
      }
      c.restore()
    }
    const ku = s.still ? 1 : ease.out3(seg(t, 1.4, 1.7))
    if (ku > 0) {
      K.trim(c, K.checkPts(0, -2, 62), ku)
      stroke(c, GRN, 9)
    }
    c.restore()
    const rub = !s.still && t >= 0.6 && t < 1.4
    if (rub) {
      const ex = Math.sin((t - 0.6) * TAU * 3.2) * 24
      const ey = -6 + Math.cos((t - 0.6) * TAU * 6.4) * 3
      for (let i = 0; i < 10; i += 1) {
        const life = 0.5
        const u = (((t - 0.6) / life + K.rnd(i, 3)) % 1)
        const px = ex - 30 + K.rnd(i, 4) * 26 + u * 6
        const py = ey + 14 + u * 44
        c.save()
        c.globalAlpha *= (1 - u) * 0.9
        rr(c, px, py, 3 + K.rnd(i, 5) * 3, 2.2, 1)
        fill(c, i % 3 ? '#F7C6D0' : '#C9CED8')
        c.restore()
      }
      c.save()
      c.translate(ex + 6, ey)
      c.rotate(-0.25 + Math.sin((t - 0.6) * TAU * 3.2) * 0.12)
      eraser(s, seg(t, 0.6, 1.4) * 0.6)
      c.restore()
    }
    const le = s.still ? 1 : ease.back(seg(t, 1.6, 1.9), 2)
    if (le > 0) {
      c.save()
      K.scaleAt(c, 0, 70, Math.max(0.001, le))
      label(s, s.str('text', '知错就改'), 0, 72, 26, GRN)
      c.restore()
    }
  }
})

/** 学士帽（中心 = 帽檐板中心）。tassel = 流苏摆角 */
function gradCap(s: S, tassel: number, col = '#1E2230'): void {
  const c = s.c
  const board: Pt[] = [
    [0, -26],
    [62, -6],
    [0, 14],
    [-62, -6]
  ]
  drop(s, 0.4, 10, 5)
  c.beginPath()
  c.moveTo(-34, 0)
  c.lineTo(-34, 24)
  c.bezierCurveTo(-34, 38, 34, 38, 34, 24)
  c.lineTo(34, 0)
  c.closePath()
  fill(c, lg(c, -34, 0, 34, 0, shade(col, -0.2), shade(col, 0.25), shade(col, -0.25)))
  noShadow(c)
  K.roundPoly(c, board, 4)
  stroke(c, '#FFFFFF', 7)
  K.roundPoly(c, board, 4)
  fill(c, lg(c, -62, -26, 62, 14, shade(col, 0.35), col, shade(col, -0.2)))
  K.poly(c, [-62, -6, 0, 14, 62, -6, 62, -2, 0, 18, -62, -2])
  fill(c, shade(col, -0.45))
  K.circ(c, 0, -6, 4.5)
  fill(c, K.gold(c, -10, -2))
  c.save()
  c.translate(0, -6)
  c.rotate(tassel)
  c.beginPath()
  c.moveTo(0, 0)
  c.quadraticCurveTo(30, 2, 44, 18)
  stroke(c, K.gold(c, 0, 20, 0, 44), 2.6)
  c.translate(44, 18)
  rr(c, -4, 0, 8, 6, 2)
  fill(c, K.gold(c, 0, 6))
  for (let i = 0; i < 7; i += 1) {
    c.beginPath()
    c.moveTo(-3 + i, 5)
    c.lineTo(-4.5 + i * 1.5, 24)
    stroke(c, i % 2 ? '#F6E27A' : '#C99A2E', 1.4)
  }
  c.restore()
}

add({
  id: 'pk-school-gradcap',
  name: '毕业快乐',
  box: [220, 210],
  at: [0.5, 0.26],
  kw: '毕业 学士帽 毕业季 毕业快乐 青春 学位 抛帽',
  note: '学士帽转着圈被抛上天，到最高点炸开一片彩纸，再晃着落回来、流苏甩来甩去；下方「毕业快乐」和年份',
  params: [pText('text', '大字', '毕业快乐'), pText('text2', '小字', 'CLASS OF 2026')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const y = s.still ? -20 : K.keys(t, [[0, 120], [0.55, -60], [1.0, -20]], (u, a, b) => (b < a ? ease.out2(u) : ease.io2(u)))
    const rot = s.still ? -0.12 : -0.12 + (1 - ease.out3(seg(t, 0, 1.0))) * TAU * 1.2
    const tassel = s.still ? 0.2 : Math.sin(t * TAU * 1.3) * 0.45 * (0.4 + (1 - c01(t / 1.6)) * 0.6) + 0.15
    if (!s.still) {
      K.sparks(s, { n: 16, y: -60, t0: 0.55, dur: 0.9, r0: 30, r1: 110, size: 4, colors: [YEL, RED, BLU, GRN, '#FFFFFF'], seed: 8 })
      K.confetti(s, { n: t > 0.6 ? 18 : 0, x0: -110, x1: 110, y0: -110, y1: 60, colors: [YEL, RED, BLU, GRN], size: 5, seed: 4, alpha: c01((t - 0.6) / 0.3) })
    } else K.confetti(s, { n: 14, x0: -110, x1: 110, y0: -100, y1: 50, colors: [YEL, RED, BLU, GRN], size: 5, seed: 4 })
    c.save()
    c.translate(0, y)
    c.rotate(rot)
    c.scale(1.3, 1.3)
    gradCap(s, tassel - rot)
    c.restore()
    const te = s.still ? 1 : ease.back(seg(t, 0.9, 1.2), 1.8)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 0, 58, Math.max(0.001, te))
      label(s, s.str('text', '毕业快乐'), 0, 58, 34, YEL, 200)
      text(s, s.str('text2', 'CLASS OF 2026'), 0, 88, { size: 12, font: F.cond, weight: 700, fill: '#FFFFFF', st: [[INK, 5]], sp: 3, maxW: 160 })
      c.restore()
    }
  }
})

add({
  id: 'pk-school-alarm',
  name: '要迟到了',
  box: [200, 205],
  at: [0.5, 0.26],
  kw: '迟到 闹钟 起床 赶时间 来不及 早八 快迟到了 时间',
  note: '双铃闹钟疯狂响：小锤左右敲铃、整个钟原地乱蹦，指针飞快地转，汗珠往外甩；下方「要迟到了！」跟着抖',
  params: [pText('text', '文字', '要迟到了！'), pColor('accent', '钟壳色', RED)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', RED)
    const e = ease.back(s.in(0.3), 2)
    const on = !s.still && t > 0.3
    const hop = on ? Math.abs(Math.sin(t * TAU * 3.2)) * 6 : 0
    const shake = on ? Math.sin(t * TAU * 9) * 0.09 : 0
    const ham = on ? Math.sin(t * TAU * 9) : 0.4
    const cy = -18
    c.save()
    K.scaleAt(c, 0, cy + 50, Math.max(0.001, e))
    c.translate(0, -hop)
    K.rotAt(c, 0, cy + 50, shake)
    for (const d of [-1, 1]) {
      c.save()
      c.translate(d * 30, cy + 40)
      c.rotate(d * 0.5)
      rr(c, -4, 0, 8, 18, 4)
      fill(c, INK)
      c.restore()
    }
    for (const d of [-1, 1]) {
      const bell = (): void => {
        c.beginPath()
        c.arc(d * 30, cy - 38, 17, PI * 1.0 - d * 0.35, PI * 2.0 - d * 0.35)
        c.closePath()
      }
      c.save()
      K.rotAt(c, d * 30, cy - 38, d * 0.55)
      cut(s, bell, { w: 3.5, blur: 6, oy: 2 })
      bell()
      fill(c, K.gold(c, 0, 0, d * 30 - 17, d * 30 + 17))
      c.restore()
    }
    c.save()
    K.rotAt(c, 0, cy - 44, ham * 0.5)
    rr(c, -2, cy - 62, 4, 20, 2)
    fill(c, INK)
    K.circ(c, 0, cy - 64, 5)
    fill(c, K.chrome(c, cy - 69, cy - 59))
    c.restore()
    rr(c, -5, cy - 54, 10, 10, 3)
    fill(c, INK)
    const shell = (): void => K.circ(c, 0, cy, 48)
    cut(s, shell, { w: 4.5 })
    shell()
    fill(c, K.rg(c, -14, cy - 16, 4, 52, shade(col, 0.4), col, shade(col, -0.3)))
    K.circ(c, 0, cy, 38)
    fill(c, K.rg(c, -8, cy - 10, 2, 40, '#FFFFFF', '#EDEFF3'))
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * TAU
      K.circ(c, Math.cos(a) * 31, cy + Math.sin(a) * 31, i % 3 === 0 ? 2.6 : 1.4)
      fill(c, INK)
    }
    const spin = s.still ? 0 : t * TAU * 1.6
    for (const [len, wid, a] of [
      [22, 4.4, spin * 0.25 - 1.1],
      [30, 3, spin * 3 - 0.2]
    ] as Array<[number, number, number]>) {
      c.beginPath()
      c.moveTo(0, cy)
      c.lineTo(Math.sin(a) * len, cy - Math.cos(a) * len)
      stroke(c, INK, wid)
    }
    K.circ(c, 0, cy, 4)
    fill(c, col)
    c.beginPath()
    c.arc(0, cy, 40, PI * 1.15, PI * 1.45)
    stroke(c, 'rgba(255,255,255,0.7)', 3)
    c.restore()
    if (on) {
      for (let i = 0; i < 4; i += 1) {
        const u = ((t * 1.6 + i / 4) % 1)
        const a = -PI / 2 + (i % 2 ? 1 : -1) * (0.9 + i * 0.25)
        c.save()
        c.globalAlpha *= 1 - u
        c.translate(Math.cos(a) * (56 + u * 30), cy + Math.sin(a) * (56 + u * 30))
        c.rotate(a + PI / 2)
        c.beginPath()
        c.moveTo(0, -7)
        c.bezierCurveTo(5, 0, 5, 6, 0, 6)
        c.bezierCurveTo(-5, 6, -5, 0, 0, -7)
        fill(c, '#7CCBFF')
        c.restore()
      }
      c.save()
      c.strokeStyle = '#FFFFFF'
      c.lineWidth = 3.4
      c.lineCap = 'round'
      c.globalAlpha *= 0.5 + 0.5 * Math.abs(ham)
      c.beginPath()
      for (const d of [-1, 1]) {
        for (const k of [0, 1]) {
          const a = -PI / 2 + d * (0.55 + k * 0.32)
          c.moveTo(Math.cos(a) * 70, cy - 30 + Math.sin(a) * 50)
          c.lineTo(Math.cos(a) * 84, cy - 30 + Math.sin(a) * 60)
        }
      }
      c.stroke()
      c.restore()
    }
    const te = s.still ? 1 : seg(t, 0.35, 0.6)
    if (te > 0) {
      K.chars(s, s.str('text', '要迟到了！'), 0, 74, { size: 28, font: F.fun, weight: 900, fill: YEL, st: [[INK, 8], ['#FFFFFF', 4]], sh: ['rgba(0,0,0,0.3)', 6, 3], maxW: 190 }, (i) => {
        const u = s.still ? 1 : seg(t, 0.35 + i * 0.05, 0.55 + i * 0.05)
        if (u <= 0) return null
        return { sc: K.popScale(u, 0.3, 2.4), x: on ? K.noise(t * 20 + i * 3, 2) * 1.8 : 0, y: on ? K.noise(t * 20 + i * 3, 5) * 1.8 : 0 }
      })
    }
  }
})

add({
  id: 'pk-school-countdown',
  name: '考试倒计时',
  box: [180, 200],
  at: [0.8, 0.28],
  kw: '倒计时 考试 中考 高考 期末 还有几天 日历 冲刺 天数',
  note: '撕页日历一页一页被撕掉飞走，数字一天天减少，最后停在你设的天数上，数字底下的红条一闪一闪',
  params: [pText('text', '眉题', '距离考试还有'), pText('num', '天数', '30'), pText('text2', '单位', '天')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const e = ease.back(s.in(0.35), 1.6)
    const raw = s.str('num', '30')
    const n0 = Number.parseInt(raw, 10)
    const tears = [0.55, 0.95, 1.35]
    const done = s.still ? tears.length : tears.filter((x) => t >= x + 0.02).length
    const numAt = (k: number): string => (Number.isFinite(n0) ? String(n0 + tears.length - k) : raw)
    const W = 128
    const H = 150
    const top = -78
    const sheet = (num: string, dim = 0): void => {
      rr(c, -W / 2, top + 22, W, H - 22, 8)
      fill(c, lg(c, 0, top + 22, 0, top + H, '#FFFFFF', '#F1EEE6'))
      text(s, s.str('text', '距离考试还有'), 0, top + 40, { size: 13, font: F.hei, weight: 900, fill: 'rgba(42,43,51,0.7)', maxW: W - 20 })
      text(s, num, 0, top + 90, { size: 62, font: F.cond, weight: 700, fill: RED, maxW: W - 26 })
      text(s, s.str('text2', '天'), 0, top + 128, { size: 14, font: F.hei, weight: 900, fill: INK })
      if (dim > 0) {
        rr(c, -W / 2, top + 22, W, H - 22, 8)
        fill(c, `rgba(0,0,0,${dim})`)
      }
    }
    c.save()
    K.scaleAt(c, 0, top + H, Math.max(0.001, e))
    drop(s, 0.4, 14, 6)
    rr(c, -W / 2, top + 22, W, H - 22, 8)
    fill(c, '#E6E1D6')
    noShadow(c)
    for (let i = 3; i >= 1; i -= 1) {
      rr(c, -W / 2 + i * 0.6, top + 22 + i * 2.2, W - i * 1.2, H - 22, 8)
      fill(c, i % 2 ? '#F4F1EA' : '#E9E4DA')
    }
    sheet(numAt(done))
    const pulse = s.still ? 1 : 0.6 + 0.4 * Math.sin(t * TAU * 1.4)
    rr(c, -26, top + 120, 52, 3.4, 1.7)
    fill(c, rgba(RED, pulse))
    c.save()
    rr(c, -W / 2, top, W, 30, 8)
    fill(c, lg(c, 0, top, 0, top + 30, shade(RED, 0.1), shade(RED, -0.25)))
    c.restore()
    for (const x of [-34, 0, 34]) {
      rr(c, x - 3, top - 8, 6, 18, 3)
      fill(c, K.chrome(c, top - 8, top + 10, x - 3, x + 3))
    }
    tears.forEach((t0, k) => {
      if (s.still) return
      const u = seg(t, t0, t0 + 0.5)
      if (u <= 0 || u >= 1) return
      c.save()
      c.globalAlpha *= 1 - ease.in2(seg(u, 0.4, 1))
      c.translate(u * 90, -u * 30 + u * u * 110)
      K.rotAt(c, W / 2, top + 26, u * 0.9)
      K.scaleAt(c, 0, top + 26, 1, 1 - 0.25 * Math.sin(u * PI))
      sheet(numAt(k), u * 0.25)
      c.restore()
    })
    c.restore()
  }
})

/** 车轮（转角 a） */
function wheel(c: CanvasRenderingContext2D, x: number, y: number, r: number, a: number): void {
  K.circ(c, x, y, r)
  fill(c, '#1B1C21')
  K.circ(c, x, y, r * 0.55)
  fill(c, K.chrome(c, y - r * 0.55, y + r * 0.55))
  c.save()
  c.translate(x, y)
  c.rotate(a)
  for (let i = 0; i < 5; i += 1) {
    c.rotate(TAU / 5)
    rr(c, -1.2, -r * 0.5, 2.4, r * 0.32, 1.2)
    fill(c, 'rgba(40,42,48,0.7)')
  }
  c.restore()
  K.circ(c, x, y, r * 0.14)
  fill(c, '#3A3D45')
}

add({
  id: 'pk-school-bus',
  name: '放学啦',
  box: [260, 200],
  at: [0.5, 0.3],
  kw: '放学 校车 回家 下课 上学路上 接送 巴士',
  note: '黄色校车从左边开进来、车轮滚着带出速度线，刹车时车头往下一点，停稳后排气管冒两团烟；上方「放学啦」',
  params: [pText('text', '文字', '放学啦'), pText('text2', '车身字', 'SCHOOL BUS')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const u = s.still ? 1 : seg(t, 0, 0.9)
    const x = K.lerp(-320, 0, ease.out3(u))
    const v = s.still ? 0 : (1 - u) * (1 - u)
    const brake = s.still ? 0 : Math.sin(seg(t, 0.75, 1.15) * PI) * (1 - seg(t, 0.75, 1.15))
    const idle = s.still ? 0 : Math.abs(Math.sin(t * TAU * 2.4)) * 0.8 * c01((t - 1.1) / 0.3)
    const wa = s.still ? 0 : -(x + 320) / 20
    c.save()
    c.translate(x, 0)
    if (v > 0.05) K.speedLines(c, -150, 6, 50 * v + 10, 14, 4, rgba('#FFFFFF', 0.8 * v), 3)
    c.save()
    c.globalAlpha *= 0.3
    K.ell(c, 0, 52, 118, 7)
    fill(c, K.rg(c, 0, 52, 0, 118, 'rgba(0,0,0,0.9)', 'rgba(0,0,0,0)'))
    c.restore()
    c.save()
    c.translate(0, -idle)
    K.rotAt(c, 80, 40, brake * 0.05)
    const body = (): void => {
      c.beginPath()
      c.moveTo(-118, 36)
      c.lineTo(-118, -36)
      c.quadraticCurveTo(-118, -48, -104, -48)
      c.lineTo(78, -48)
      c.quadraticCurveTo(92, -48, 96, -34)
      c.lineTo(102, -8)
      c.lineTo(118, -4)
      c.quadraticCurveTo(124, -2, 124, 6)
      c.lineTo(124, 32)
      c.quadraticCurveTo(124, 38, 118, 38)
      c.lineTo(-112, 38)
      c.quadraticCurveTo(-118, 38, -118, 36)
      c.closePath()
    }
    cut(s, body, { w: 4 })
    body()
    fill(c, lg(c, 0, -48, 0, 38, '#FFE066', '#FFC21A', '#E89A00'))
    c.save()
    body()
    c.clip()
    c.fillStyle = INK
    c.fillRect(-130, 4, 260, 4)
    c.fillRect(-130, 16, 260, 2)
    c.restore()
    for (let i = 0; i < 5; i += 1) {
      rr(c, -108 + i * 34, -40, 28, 30, 5)
      fill(c, lg(c, 0, -40, 0, -10, '#BFE6FF', '#6FB8E8'))
      K.poly(c, [-104 + i * 34, -38, -94 + i * 34, -38, -102 + i * 34, -14, -106 + i * 34, -14])
      fill(c, 'rgba(255,255,255,0.45)')
    }
    rr(c, 66, -40, 24, 36, 4)
    fill(c, lg(c, 0, -40, 0, -4, '#BFE6FF', '#6FB8E8'))
    c.beginPath()
    c.moveTo(78, -40)
    c.lineTo(78, -4)
    stroke(c, INK, 1.6)
    text(s, s.str('text2', 'SCHOOL BUS'), -40, 25, { size: 11, font: F.black, weight: 900, fill: INK, sp: 1.5, maxW: 130 })
    K.circ(c, 118, 14, 5)
    fill(c, K.rg(c, 117, 13, 1, 6, '#FFFFFF', '#FFE9A8'))
    rr(c, 112, 28, 14, 6, 2)
    fill(c, K.chrome(c, 28, 34))
    c.restore()
    wheel(c, -74, 38, 16, wa)
    wheel(c, 76, 38, 16, wa)
    if (!s.still && t > 1.0) {
      for (let k = 0; k < 2; k += 1) {
        const p = seg(t, 1.0 + k * 0.3, 1.9 + k * 0.3)
        if (p <= 0 || p >= 1) continue
        c.save()
        c.globalAlpha *= (1 - p) * 0.8
        K.circ(c, -126 - p * 30, 28 - p * 16, 6 + p * 10)
        fill(c, '#E8EAEE')
        c.restore()
      }
    }
    c.restore()
    const te = s.still ? 1 : ease.back(seg(t, 0.95, 1.25), 2)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 0, -76, Math.max(0.001, te))
      label(s, s.str('text', '放学啦'), 0, -76, 32, '#FFFFFF', 180, '#FF9F1A')
      c.restore()
    }
  }
})

add({
  id: 'pk-school-medal',
  name: '第一名',
  box: [170, 220],
  at: [0.78, 0.26],
  kw: '第一名 金牌 冠军 运动会 奖牌 第一 获奖 夺冠',
  note: '金牌挂在红蓝绶带上落下来，像钟摆一样晃几下慢慢停住，牌面隔一会儿过一道光；下方「第一名」',
  params: [pText('num', '名次', '1'), pText('text', '文字', '第一名'), pColor('accent', '绶带色', RED)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const rib = s.col('accent', RED)
    const fu = s.still ? 1 : seg(t, 0, 0.4)
    const tt = Math.max(0, t - 0.3)
    const swing = s.still ? 0.04 : 0.5 * Math.exp(-1.6 * tt) * Math.cos(tt * TAU * 1.1)
    const py = -104
    c.save()
    c.globalAlpha *= c01(fu * 3)
    c.translate(0, (1 - ease.out3(fu)) * -60)
    K.rotAt(c, 0, py, swing)
    for (const d of [-1, 1]) {
      K.poly(c, [d * 30, py, d * 8, py, -d * 2, 4, d * 18, 4])
      fill(c, lg(c, d * 30, 0, d * 8, 0, shade(d < 0 ? rib : BLU, 0.15), d < 0 ? rib : BLU))
      K.poly(c, [d * 22, py, d * 16, py, d * 8, 4, d * 13, 4])
      fill(c, 'rgba(255,255,255,0.85)')
    }
    const cy = 30
    rr(c, -14, -2, 28, 12, 3)
    fill(c, K.gold(c, -2, 10))
    const disc = (): void => K.circ(c, 0, cy, 44)
    drop(s, 0.45, 12, 6)
    disc()
    fill(c, K.gold(c, cy - 44, cy + 44, -30, 30))
    noShadow(c)
    K.circ(c, 0, cy, 35)
    fill(c, K.rg(c, -10, cy - 12, 3, 38, '#FFF3B0', '#E2B850', '#9A6E1C'))
    K.circ(c, 0, cy, 35)
    stroke(c, 'rgba(110,74,18,0.55)', 1.4)
    for (let i = 0; i < 24; i += 1) {
      const a = (i / 24) * TAU
      K.circ(c, Math.cos(a) * 39.5, cy + Math.sin(a) * 39.5, 1.2)
      fill(c, 'rgba(255,248,210,0.9)')
    }
    K.softStar(c, 0, cy - 2, 26, 12, 5)
    fill(c, lg(c, 0, cy - 28, 0, cy + 24, '#FFFBE0', '#F3C94A'))
    text(s, s.str('num', '1'), 0, cy + 1, { size: 24, font: F.black, weight: 900, fill: '#9A6E1C', maxW: 34 })
    K.glint(s, disc, s.still ? 0.5 : seg(s.ph(2.2, 0.3), 0, 0.45), 50, 10, 0.75)
    c.restore()
    K.twinkle(s, 52, 6, 6.5, '#FFF3B0', 1.3, 0.1)
    K.twinkle(s, -54, 40, 5, '#FFFFFF', 1.6, 0.6)
    const te = s.still ? 1 : ease.back(seg(t, 0.6, 0.9), 2)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 0, 96, Math.max(0.001, te))
      label(s, s.str('text', '第一名'), 0, 96, 30, YEL)
      c.restore()
    }
  }
})

/** 啦啦队花球（中心在原点）：一圈长短不一的亮片条，jit = 抖动量 */
function pompom(s: S, col: string, jit: number, seed: number): void {
  const c = s.c
  rr(c, -4, 18, 8, 34, 3)
  fill(c, lg(c, -4, 0, 4, 0, '#2A2B33', '#5A5D68', '#2A2B33'))
  const n = 46
  drop(s, 0.3, 8, 4)
  K.circ(c, 0, 0, 26)
  fill(c, shade(col, -0.25))
  noShadow(c)
  for (let pass = 0; pass < 2; pass += 1) {
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * TAU + K.rnd(i, seed) * 0.3 + K.noise(s.t * 6 + i, seed) * jit
      const len = (pass ? 30 : 40) * (0.78 + K.rnd(i, seed + 1) * 0.3)
      const w = 4.2
      c.save()
      c.rotate(a)
      c.beginPath()
      c.moveTo(0, -w / 2)
      c.lineTo(len, -w * 0.25)
      c.lineTo(len, w * 0.25)
      c.lineTo(0, w / 2)
      c.closePath()
      fill(c, i % 3 === 0 ? shade(col, 0.55) : i % 3 === 1 ? col : shade(col, -0.15))
      c.restore()
    }
  }
  K.circ(c, -6, -6, 8)
  fill(c, 'rgba(255,255,255,0.35)')
}

add({
  id: 'pk-school-cheer',
  name: '加油',
  box: [240, 160],
  at: [0.5, 0.3],
  kw: '加油 啦啦队 运动会 花球 打气 鼓劲 冲啊 助威',
  note: '左右两只花球一上一下使劲甩、亮片乱颤，中间「加油！」跟着节奏一缩一放，周围蹦出小星星',
  params: [pText('text', '文字', '加油！'), pColor('accent', '左花球', RED), pColor('accent2', '右花球', YEL)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const e = ease.back(s.in(0.4), 2)
    const beat = s.still ? 0 : Math.sin(t * TAU * 2.2)
    for (const [d, col, ph] of [
      [-1, s.col('accent', RED), 0],
      [1, s.col('accent2', YEL), PI]
    ] as Array<[number, string, number]>) {
      const b = s.still ? 0.3 * d : Math.sin(t * TAU * 2.2 + ph)
      c.save()
      c.translate(d * 84, 4 - b * 14)
      c.rotate(d * 0.25 + b * 0.3)
      c.scale(Math.max(0.001, e), Math.max(0.001, e))
      pompom(s, col, s.still ? 0 : 0.18, d > 0 ? 7 : 3)
      c.restore()
    }
    const te = s.still ? 1 : seg(t, 0.2, 0.5)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 0, 0, K.popScale(te, 0.2, 2.6) * (1 + Math.max(0, beat) * 0.07))
      K.block(s, s.str('text', '加油！'), 0, 0, { size: 44, font: F.fun, weight: 900, fill: lg(c, 0, -22, 0, 22, '#FFFFFF', '#FFE27A'), st: [[INK, 9]], sh: ['rgba(0,0,0,0.35)', 8, 4], maxW: 120 }, 4, shade(RED, -0.3))
      c.restore()
    }
    if (!s.still) {
      for (let k = 0; k < 3; k += 1) K.sparks(s, { n: 6, y: -6, t0: 0.5 + k * 0.9, dur: 0.6, r0: 40, r1: 78, size: 3.4, colors: [YEL, '#FFFFFF', RED], kind: 'star', seed: 11 + k })
    } else {
      K.twinkle(s, -30, -40, 6, YEL, 1, 0)
      K.twinkle(s, 34, 34, 5, '#FFFFFF', 1, 0.5)
    }
  }
})

/** 纸飞机路径：左下飞起 → 翻一个筋斗 → 往右上飞走 */
const PLANE_PATH: Pt[] = [
  ...K.bez([-118, 54], [-74, 54], [-40, 16], [-8, -6], 18),
  ...K.arcPts(-8, -40, 34, 34, PI / 2, PI / 2 - TAU, 40).slice(1),
  ...K.bez([-8, -6], [36, 26], [72, -2], [112, -52], 18).slice(1)
]

add({
  id: 'pk-school-plane',
  name: '纸飞机',
  box: [250, 160],
  at: [0.5, 0.28],
  kw: '纸飞机 梦想 放飞 起飞 毕业 童年 希望 飞翔',
  note: '纸飞机从左下角飞起，在半空翻一个筋斗，身后留下一条虚线航迹；飞到右上角停住轻轻上下浮，出现「放飞梦想」',
  params: [pText('text', '文字', '放飞梦想'), pColor('accent', '纸色', '#FFFFFF')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const paper = s.col('accent', '#FFFFFF')
    const u = s.still ? 1 : ease.io2(seg(t, 0.1, 1.5))
    if (u > 0.01) {
      c.save()
      c.setLineDash([5, 6])
      K.trim(c, PLANE_PATH, u)
      stroke(c, 'rgba(255,255,255,0.9)', 2.6)
      c.restore()
    }
    const p = K.along(PLANE_PATH, Math.max(0.001, u))
    const bob = u >= 1 && !s.still ? Math.sin((t - 1.5) * TAU * 0.8) * 3 : 0
    c.save()
    c.translate(p.x, p.y + bob)
    c.rotate(p.a)
    c.globalAlpha *= s.still ? 1 : c01(t / 0.15)
    drop(s, 0.35, 8, 6)
    K.poly(c, [22, 0, -18, -14, -10, 0])
    fill(c, paper)
    noShadow(c)
    K.poly(c, [22, 0, -10, 0, -18, 13, -6, 2])
    fill(c, shade(paper, -0.2))
    K.poly(c, [22, 0, -10, 0, -14, 6])
    fill(c, shade(paper, -0.38))
    c.beginPath()
    c.moveTo(22, 0)
    c.lineTo(-10, 0)
    stroke(c, rgba(INK, 0.35), 1)
    c.restore()
    const te = s.still ? 1 : ease.back(seg(t, 1.35, 1.65), 2)
    if (te > 0) {
      c.save()
      K.scaleAt(c, -10, 58, Math.max(0.001, te))
      label(s, s.str('text', '放飞梦想'), -10, 58, 30, '#FFFFFF', 180, BLU)
      c.restore()
    }
  }
})

/** 地球仪上的大陆：[经度, 纬度(y), 大小, 种子] */
const LANDS: Array<[number, number, number, number]> = [
  [0.2, -14, 15, 1],
  [0.9, 10, 12, 2],
  [1.7, -20, 18, 3],
  [2.3, 14, 10, 4],
  [3.1, -4, 16, 5],
  [3.9, 22, 9, 6],
  [4.6, -18, 13, 7],
  [5.4, 8, 14, 8]
]

add({
  id: 'pk-school-globe',
  name: '地理课',
  box: [170, 215],
  at: [0.78, 0.28],
  kw: '地理 地球仪 地球 世界 地理课 环球 国家',
  note: '桌上的地球仪带着 23.5° 的倾角一直转，大陆从一边转到另一边、到边缘时会被压扁；下方标签「地理课」',
  params: [pText('text', '标签', '地理课'), pColor('accent', '海洋色', '#2F8CF0')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const sea = s.col('accent', '#2F8CF0')
    const e = ease.back(s.in(0.4), 1.6)
    const R = 46
    const cy = -22
    const rot = s.still ? 0.6 : t * 0.9
    c.save()
    K.scaleAt(c, 0, 60, Math.max(0.001, e))
    drop(s, 0.4, 10, 5)
    K.poly(c, [-30, 70, 30, 70, 18, 58, -18, 58])
    fill(c, lg(c, 0, 58, 0, 70, '#C98A4E', '#7A4219'))
    noShadow(c)
    rr(c, -3.5, 30, 7, 30, 3)
    fill(c, K.chrome(c, 0, 0, -3.5, 3.5))
    c.save()
    c.translate(0, cy)
    c.rotate(K.rad(23.5))
    const ball = (): void => K.circ(c, 0, 0, R)
    drop(s, 0.4, 12, 5)
    ball()
    fill(c, K.rg(c, -14, -16, 4, R + 4, shade(sea, 0.45), sea, shade(sea, -0.35)))
    noShadow(c)
    c.save()
    ball()
    c.clip()
    for (const [lon, lat, size, seed] of LANDS) {
      const ph = lon - rot
      const z = Math.cos(ph)
      if (z <= 0.02) continue
      c.save()
      c.translate(Math.sin(ph) * R * Math.sqrt(1 - (lat / R) ** 2), lat)
      c.scale(Math.max(0.05, z), 1)
      K.blob(c, 0, 0, size, seed, 8, 0.28)
      fill(c, lg(c, 0, -size, 0, size, '#7FD67A', '#3FA34D'))
      c.restore()
    }
    c.strokeStyle = 'rgba(255,255,255,0.22)'
    c.lineWidth = 1
    for (const y of [-26, 0, 26]) {
      c.beginPath()
      c.ellipse(0, y, Math.sqrt(R * R - y * y), 4, 0, 0, TAU)
      c.stroke()
    }
    c.fillStyle = K.rg(c, -16, -18, 2, R, 'rgba(255,255,255,0.4)', 'rgba(255,255,255,0)')
    c.fillRect(-R, -R, R * 2, R * 2)
    c.fillStyle = K.rg(c, 10, 12, R * 0.4, R * 1.1, 'rgba(0,0,0,0)', 'rgba(0,10,40,0.35)')
    c.fillRect(-R, -R, R * 2, R * 2)
    c.restore()
    c.beginPath()
    c.arc(0, 0, R + 7, -PI * 0.5, PI * 0.5)
    stroke(c, K.gold(c, -R, R, R, R + 8), 4.5)
    K.circ(c, 0, -R - 7, 3.4)
    fill(c, K.gold(c, -R - 10, -R - 4))
    K.circ(c, 0, R + 7, 3.4)
    fill(c, K.gold(c, R + 4, R + 10))
    c.restore()
    c.restore()
    const le = s.still ? 1 : ease.back(seg(t, 0.4, 0.7), 2)
    if (le > 0) {
      c.save()
      K.scaleAt(c, 0, 90, Math.max(0.001, le))
      const pill = (): void => rrc(c, 0, 90, 112, 34, 17)
      cut(s, pill, { w: 4 })
      pill()
      fill(c, lg(c, 0, 73, 0, 107, shade(GRN, 0.2), GRN))
      text(s, s.str('text', '地理课'), 0, 90.5, { size: 19, font: F.fun, weight: 900, fill: '#FFFFFF', sp: 3, maxW: 92 })
      c.restore()
    }
  }
})

/** 音符：kind 0 = 四分音符，1 = 八分音符（带尾巴），2 = 两个连起来的八分音符 */
function note(c: CanvasRenderingContext2D, kind: number, col: string): void {
  const head = (x: number, y: number): void => {
    c.save()
    c.translate(x, y)
    c.rotate(-0.4)
    K.ell(c, 0, 0, 8, 5.8)
    c.restore()
    fill(c, col)
  }
  if (kind === 2) {
    head(-10, 8)
    head(12, 4)
    rr(c, -4.2, -26, 3, 34, 1.5)
    fill(c, col)
    rr(c, 18, -30, 3, 34, 1.5)
    fill(c, col)
    K.poly(c, [-4.2, -26, 21, -30, 21, -23, -4.2, -19])
    fill(c, col)
    return
  }
  head(0, 8)
  rr(c, 5.6, -24, 3, 32, 1.5)
  fill(c, col)
  if (kind === 1) {
    c.beginPath()
    c.moveTo(8.6, -24)
    c.bezierCurveTo(20, -16, 22, -6, 14, 2)
    c.bezierCurveTo(17, -6, 14, -12, 8.6, -14)
    c.closePath()
    fill(c, col)
  }
}

add({
  id: 'pk-school-music',
  name: '音乐课',
  box: [250, 160],
  at: [0.5, 0.28],
  kw: '音乐 音乐课 唱歌 音符 五线谱 旋律 歌声',
  note: '五线谱像丝带一样起伏飘动，彩色音符一个个跳上谱线、跟着节拍一蹦一蹦；左上角「音乐课」',
  params: [pText('text', '标签', '音乐课')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const se = s.still ? 1 : ease.out3(seg(t, 0, 0.5))
    const wave = (x: number): number => 10 * Math.sin(x * 0.028 + (s.still ? 0 : t * 2.2))
    const X0 = -118
    const X1 = K.lerp(-118, 118, se)
    c.save()
    c.translate(0, 16)
    c.strokeStyle = 'rgba(255,255,255,0.92)'
    c.lineWidth = 2
    for (let k = -2; k <= 2; k += 1) {
      c.beginPath()
      for (let x = X0; x <= X1; x += 6) {
        const y = k * 9 + wave(x)
        if (x === X0) c.moveTo(x, y)
        else c.lineTo(x, y)
      }
      drop(s, 0.3, 4, 2)
      c.stroke()
      noShadow(c)
    }
    const notes: Array<[number, number, number, string]> = [
      [-84, -9, 0, RED],
      [-46, 4, 1, YEL],
      [-6, -13, 2, BLU],
      [42, 0, 1, GRN],
      [84, -18, 0, '#FF5FA2']
    ]
    notes.forEach(([x, ly, kind, col], i) => {
      const u = s.still ? 1 : seg(t, 0.35 + i * 0.16, 0.6 + i * 0.16)
      if (u <= 0) return
      const hop = s.still ? 0 : Math.max(0, Math.sin((t * 2 - i * 0.2) * TAU)) * 7 * c01((t - 1.2) / 0.3)
      const y = ly + wave(x) - (1 - ease.bounce(u)) * 60 - hop
      c.save()
      c.translate(x, y)
      c.rotate(Math.sin(t * 3 + i) * 0.12)
      c.scale(1.25, 1.25)
      // 白边：同一个音符往八个方向各错开一点垫在下面
      drop(s, 0.3, 5, 2)
      for (let k = 0; k < 8; k += 1) {
        c.save()
        c.translate(Math.cos((k * PI) / 4) * 1.9, Math.sin((k * PI) / 4) * 1.9)
        note(c, kind, '#FFFFFF')
        c.restore()
        if (k === 0) noShadow(c)
      }
      note(c, kind, col)
      c.restore()
    })
    c.restore()
    const le = s.still ? 1 : ease.back(seg(t, 0.2, 0.5), 2)
    if (le > 0) {
      c.save()
      K.scaleAt(c, -78, -52, Math.max(0.001, le))
      label(s, s.str('text', '音乐课'), -78, -52, 26, '#FFFFFF', 130, '#FF5FA2')
      c.restore()
    }
  }
})

const RAINBOW = ['#FF5B5B', '#FF9F2E', '#FFD23A', '#4FCB6B', '#3C9BF6', '#8E6CF6']

add({
  id: 'pk-school-art',
  name: '美术课',
  box: [240, 175],
  at: [0.5, 0.28],
  kw: '美术 美术课 画画 彩虹 调色盘 画笔 绘画 艺术',
  note: '画笔蘸着颜料沿弧线一扫，身后留下一道六色彩虹；左下角是挤满颜料的调色盘，最后「美术课」弹出来',
  params: [pText('text', '标签', '美术课')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const u = s.still ? 1 : ease.io2(seg(t, 0.3, 1.2))
    const cx = 10
    const cy = 44
    const bw = 8
    if (u > 0) {
      RAINBOW.forEach((col, i) => {
        const r = 92 - i * bw
        c.beginPath()
        c.arc(cx, cy, r, PI, PI + PI * u)
        stroke(c, col, bw + 0.6, 'butt')
      })
      c.beginPath()
      c.arc(cx, cy, 92 + bw / 2, PI, PI + PI * u)
      stroke(c, 'rgba(255,255,255,0.9)', 2)
      c.beginPath()
      c.arc(cx, cy, 92 - bw * 6 + bw / 2, PI, PI + PI * u)
      stroke(c, 'rgba(255,255,255,0.9)', 2)
    }
    // 调色盘
    const pe = s.still ? 1 : ease.back(seg(t, 0, 0.35), 1.8)
    c.save()
    c.translate(-66, 46)
    c.rotate(-0.2)
    c.scale(Math.max(0.001, pe), Math.max(0.001, pe))
    const board = (): void => {
      c.beginPath()
      c.moveTo(-44, 6)
      c.bezierCurveTo(-48, -30, 24, -40, 44, -14)
      c.bezierCurveTo(56, 2, 40, 12, 26, 8)
      c.bezierCurveTo(14, 4, 10, 18, 20, 24)
      c.bezierCurveTo(28, 32, 0, 40, -22, 34)
      c.bezierCurveTo(-36, 30, -42, 22, -44, 6)
      c.closePath()
      c.moveTo(-4, 10)
      c.arc(-10, 10, 6.5, 0, TAU, true)
    }
    drop(s, 0.4, 10, 5)
    board()
    fill(c, lg(c, -44, -30, 44, 34, '#F4D3A2', '#D9A766', '#B9803F'))
    noShadow(c)
    const blobs: Array<[number, number, string]> = [
      [-28, -10, RAINBOW[0]],
      [-12, -22, RAINBOW[2]],
      [8, -24, RAINBOW[3]],
      [28, -16, RAINBOW[4]],
      [-28, 16, RAINBOW[5]],
      [4, 26, '#FFFFFF']
    ]
    blobs.forEach(([x, y, col], i) => {
      K.blob(c, x, y, 7, i + 2, 7, 0.2)
      fill(c, col)
      K.circ(c, x - 2, y - 2.4, 2)
      fill(c, 'rgba(255,255,255,0.55)')
    })
    c.restore()
    // 画笔沿彩虹外沿走
    const a = PI + PI * u
    const bx = cx + Math.cos(a) * (92 - bw * 2.5)
    const by = cy + Math.sin(a) * (92 - bw * 2.5)
    const lift = s.still ? 1 : ease.in2(seg(t, 1.2, 1.5))
    if (lift < 1 && u > 0) {
      c.save()
      c.globalAlpha *= 1 - lift
      c.translate(bx + lift * 20, by - lift * 20)
      c.rotate(a + PI * 0.75)
      drop(s, 0.35, 6, 4)
      rr(c, -3, 18, 6, 56, 3)
      fill(c, lg(c, -3, 0, 3, 0, '#C98A4E', '#7A4219'))
      noShadow(c)
      rr(c, -4.5, 6, 9, 14, 2)
      fill(c, K.chrome(c, 0, 0, -4.5, 4.5))
      c.beginPath()
      c.moveTo(-4.5, 7)
      c.quadraticCurveTo(-5, -6, 0, -12)
      c.quadraticCurveTo(5, -6, 4.5, 7)
      c.closePath()
      fill(c, RAINBOW[Math.min(5, Math.floor(u * 6))])
      c.restore()
    }
    const le = s.still ? 1 : ease.back(seg(t, 1.1, 1.4), 2)
    if (le > 0) {
      c.save()
      K.scaleAt(c, 30, 30, Math.max(0.001, le))
      label(s, s.str('text', '美术课'), 30, 30, 30, '#FFFFFF', 140, '#FF7A3D')
      c.restore()
    }
  }
})

add({
  id: 'pk-school-whistle',
  name: '体育课',
  box: [240, 160],
  at: [0.5, 0.3],
  kw: '体育课 哨子 吹哨 集合 体育 运动 跑步 操场',
  note: '金属哨子一下一下鼓着吹：每吹一声哨口喷出气流线、里面的小球乱颤，「哔——」从哨口喷出来；下方「体育课」',
  params: [pText('text', '标签', '体育课'), pText('text2', '哨声', '哔——'), pColor('accent', '挂绳色', RED)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const rope = s.col('accent', RED)
    const e = ease.back(s.in(0.35), 2)
    const P = 1.1
    const ph = s.still ? 0.3 : ((t - 0.3) / P) % 1
    const blowing = s.still || (t > 0.3 && ph < 0.55)
    const puff = s.still ? 1 : t > 0.3 ? Math.sin(c01(ph / 0.55) * PI) : 0
    const rattle = blowing && !s.still ? Math.sin(t * 90) * 3 : 0
    const wx = -30
    c.save()
    K.scaleAt(c, wx, 0, Math.max(0.001, e) * (1 + puff * 0.05))
    c.beginPath()
    c.moveTo(wx + 42, 0)
    c.bezierCurveTo(wx + 80, 10, wx + 70, 60, wx + 30, 62)
    c.bezierCurveTo(wx - 10, 64, wx - 30, 40, wx - 14, 22)
    stroke(c, '#FFFFFF', 8)
    c.beginPath()
    c.moveTo(wx + 42, 0)
    c.bezierCurveTo(wx + 80, 10, wx + 70, 60, wx + 30, 62)
    c.bezierCurveTo(wx - 10, 64, wx - 30, 40, wx - 14, 22)
    stroke(c, rope, 4.5)
    const body = (): void => {
      c.beginPath()
      c.moveTo(wx - 50, -22)
      c.lineTo(wx + 6, -22)
      c.arc(wx + 14, 4, 27, -PI * 0.62, PI * 1.32)
      c.lineTo(wx - 50, -6)
      c.closePath()
    }
    cut(s, body, { w: 4 })
    body()
    fill(c, K.chrome(c, -26, 32, wx - 50, wx + 40))
    c.save()
    body()
    c.clip()
    c.fillStyle = 'rgba(255,255,255,0.55)'
    c.fillRect(wx - 50, -20, 70, 4)
    c.restore()
    rr(c, wx - 2, -21, 16, 7, 2)
    fill(c, '#1B1C21')
    K.circ(c, wx + 14 + rattle, 6 + rattle * 0.5, 9)
    fill(c, K.rg(c, wx + 11 + rattle, 3, 1, 10, '#FFE27A', '#E29A0A'))
    K.circ(c, wx + 42, 2, 5)
    stroke(c, K.chrome(c, -3, 7), 3)
    c.restore()
    if (blowing && !s.still) {
      c.save()
      c.globalAlpha *= puff
      c.strokeStyle = '#FFFFFF'
      c.lineWidth = 3.2
      c.lineCap = 'round'
      for (const [dy, len] of [
        [-26, 18],
        [-14, 26],
        [-2, 18]
      ]) {
        c.beginPath()
        c.moveTo(wx - 58, dy)
        c.lineTo(wx - 58 - len * puff, dy + (dy + 14) * 0.25)
        c.stroke()
      }
      c.restore()
    }
    if (blowing) {
      K.chars(s, s.str('text2', '哔——'), 40, -46, { size: 30, font: F.fun, weight: 900, fill: '#FFFFFF', st: [[INK, 8], [BLU, 4]], sh: ['rgba(0,0,0,0.3)', 6, 3], maxW: 120 }, (i, n) => {
        const k = s.still ? 1 : c01(puff * 2.2 - (i / n) * 1.2)
        if (k <= 0) return null
        return { sc: 0.6 + 0.4 * k, x: (1 - k) * -30, y: s.still ? 0 : K.noise(t * 14 + i, 3) * 2 }
      })
    }
    const le = s.still ? 1 : ease.back(seg(t, 0.25, 0.55), 2)
    if (le > 0) {
      c.save()
      K.scaleAt(c, 62, 56, Math.max(0.001, le))
      const pill = (): void => rrc(c, 62, 56, 112, 36, 18)
      cut(s, pill, { w: 4 })
      pill()
      fill(c, lg(c, 0, 38, 0, 74, shade(BLU, 0.2), BLU))
      text(s, s.str('text', '体育课'), 62, 56.5, { size: 20, font: F.fun, weight: 900, fill: '#FFFFFF', sp: 3, maxW: 92 })
      c.restore()
    }
  }
})

/** 火柴人（原点 = 胯部）。arm / leg = 张开角度（0 = 并拢，1 = 举过头 / 叉开） */
function stickman(s: S, arm: number, leg: number, col: string): void {
  const c = s.c
  const limb = (pts: Pt[], w: number, paint: string): void => {
    c.beginPath()
    c.moveTo(pts[0][0], pts[0][1])
    for (const p of pts.slice(1)) c.lineTo(p[0], p[1])
    stroke(c, paint, w)
  }
  const sh: Pt = [0, -40]
  const aa = K.lerp(0.28, 2.9, arm)
  const la = K.lerp(0.06, 0.42, leg)
  const shapes = (w: number, paint: string, head: string): void => {
    for (const d of [-1, 1]) {
      const a1: Pt = [sh[0] + d * Math.sin(aa) * 18, sh[1] + Math.cos(aa) * 18]
      const a2: Pt = [a1[0] + d * Math.sin(aa + 0.25) * 16, a1[1] + Math.cos(aa + 0.25) * 16]
      limb([sh, a1, a2], w, paint)
      const l1: Pt = [d * Math.sin(la) * 22, Math.cos(la) * 22]
      const l2: Pt = [l1[0] + d * Math.sin(la) * 20, l1[1] + Math.cos(la) * 20]
      limb([[0, 0], l1, l2], w, paint)
    }
    limb([[0, 0], sh], w * 1.15, paint)
    K.circ(c, 0, -56, 13 + (w > 8 ? 3 : 0))
    fill(c, head)
  }
  drop(s, 0.3, 6, 3)
  shapes(13, '#FFFFFF', '#FFFFFF')
  noShadow(c)
  shapes(7, col, col)
  K.circ(c, -4, -58, 1.8)
  fill(c, '#FFFFFF')
  K.circ(c, 4, -58, 1.8)
  fill(c, '#FFFFFF')
}

add({
  id: 'pk-school-exercise',
  name: '做操时间',
  box: [230, 185],
  at: [0.5, 0.3],
  kw: '广播体操 做操 课间操 运动 锻炼 体操 开合跳',
  note: '火柴小人跟着节拍做开合跳：手臂举起又放下、双腿一开一合，每跳一下脚下一圈小灰尘；上方节拍「1、2、3、4」依次亮',
  params: [pText('text', '标签', '做操时间'), pColor('accent', '小人颜色', BLU)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', BLU)
    const beat = 0.5
    const k = s.still ? 1 : Math.floor(Math.max(0, t - 0.3) / beat)
    const ph = s.still ? 0.5 : (Math.max(0, t - 0.3) / beat) % 1
    const open = k % 2 === 0 ? ease.io2(ph) : 1 - ease.io2(ph)
    const jump = s.still ? 0 : Math.sin(ph * PI) * 10 * c01((t - 0.3) / 0.2)
    const e = ease.back(s.in(0.35), 2)
    c.save()
    K.scaleAt(c, 0, 62, Math.max(0.001, e))
    c.save()
    c.globalAlpha *= 0.3 * (1 - jump / 14)
    K.ell(c, 0, 66, 40, 6)
    fill(c, '#000000')
    c.restore()
    c.save()
    c.translate(0, 22 - jump)
    stickman(s, s.still ? 1 : open, s.still ? 1 : open, col)
    c.restore()
    if (!s.still && ph < 0.25 && t > 0.3) {
      for (const d of [-1, 1]) {
        c.save()
        c.globalAlpha *= 1 - ph / 0.25
        K.circ(c, d * (26 + ph * 40), 62, 4 + ph * 10)
        fill(c, 'rgba(255,255,255,0.75)')
        c.restore()
      }
    }
    c.restore()
    for (let i = 0; i < 4; i += 1) {
      const on = s.still ? i === 3 : t > 0.3 && k % 4 === i
      const x = -54 + i * 36
      c.save()
      K.scaleAt(c, x, -66, on ? 1.2 : 1)
      K.circ(c, x, -66, 14)
      fill(c, on ? YEL : 'rgba(255,255,255,0.18)')
      text(s, String(i + 1), x, -65, { size: 16, font: F.fun, weight: 900, fill: on ? INK : '#FFFFFF' })
      c.restore()
    }
    label(s, s.str('text', '做操时间'), 0, 88, 24, '#FFFFFF', 160, col)
  }
})

/** 铅笔（笔尖在 (x, y)，笔身朝右上） */
function pencil(s: S, x: number, y: number, ang = -1.0): void {
  const c = s.c
  c.save()
  c.translate(x, y)
  c.rotate(ang)
  drop(s, 0.35, 6, 5)
  K.poly(c, [0, 0, 14, -5.5, 14, 5.5])
  fill(c, '#F3D2A2')
  noShadow(c)
  K.poly(c, [0, 0, 4.5, -1.8, 4.5, 1.8])
  fill(c, '#3A3B42')
  rr(c, 14, -5.5, 62, 11, 1)
  fill(c, lg(c, 0, -5.5, 0, 5.5, '#FFD84A', '#FFC21A', '#E29A0A'))
  c.fillStyle = 'rgba(160,100,0,0.35)'
  c.fillRect(14, -1.8, 62, 1)
  rr(c, 76, -5.5, 8, 11, 1)
  fill(c, K.chrome(c, -5.5, 5.5))
  rr(c, 84, -5.5, 10, 11, 4)
  fill(c, '#FF8FA3')
  c.restore()
}

add({
  id: 'pk-school-tianzige',
  name: '田字格写字',
  box: [250, 120],
  at: [0.5, 0.2],
  kw: '田字格 写字 练字 作文 汉字 书写 一笔一划 好好学习',
  note: '绿色田字格一格格排开，铅笔从左到右把字一个一个写进格子里（像一笔一笔描出来），写完铅笔抬走',
  params: [pText('text', '文字（建议 4 字）', '好好学习'), pColor('accent', '格子色', GRN)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const grid = s.col('accent', GRN)
    const chs = [...s.str('text', '好好学习').replace(/\s+/g, '')].slice(0, 6)
    const n = Math.max(1, chs.length)
    const S0 = Math.min(56, 230 / n)
    const x0 = (-n * S0) / 2
    const ge = s.still ? 1 : ease.out3(seg(t, 0, 0.35))
    const per = 0.32
    c.save()
    c.globalAlpha *= ge
    drop(s, 0.35, 12, 5)
    rr(c, x0 - 8, -S0 / 2 - 8, n * S0 + 16, S0 + 16, 8)
    fill(c, '#FFFDF6')
    noShadow(c)
    chs.forEach((ch, i) => {
      const x = x0 + i * S0
      c.save()
      c.setLineDash([3, 3])
      c.beginPath()
      c.moveTo(x, 0)
      c.lineTo(x + S0, 0)
      c.moveTo(x + S0 / 2, -S0 / 2)
      c.lineTo(x + S0 / 2, S0 / 2)
      stroke(c, rgba(grid, 0.55), 1)
      c.restore()
      c.beginPath()
      c.rect(x, -S0 / 2, S0, S0)
      stroke(c, grid, 1.8)
      const u = s.still ? 1 : seg(t, 0.4 + i * per, 0.4 + (i + 1) * per - 0.04)
      if (u <= 0) return
      c.save()
      c.beginPath()
      // 从左上往右下斜着揭开，像一笔一笔写出来
      const d = (u * 2 - 0.5) * S0
      c.moveTo(x - S0, -S0 / 2 - S0)
      c.lineTo(x + d + S0 * 0.5, -S0 / 2 - S0)
      c.lineTo(x + d - S0 * 0.5, S0 / 2 + S0)
      c.lineTo(x - S0, S0 / 2 + S0)
      c.closePath()
      c.clip()
      text(s, ch, x + S0 / 2, 2, { size: S0 * 0.82, font: F.kai, weight: 700, fill: INK })
      c.restore()
    })
    c.restore()
    const total = 0.4 + n * per
    const lift = s.still ? 1 : ease.in2(seg(t, total, total + 0.3))
    if (lift < 1 && !s.still) {
      const i = K.clamp(Math.floor((t - 0.4) / per), 0, n - 1)
      const u = c01((t - 0.4 - i * per) / (per - 0.04))
      const px = x0 + i * S0 + S0 * (0.25 + 0.5 * u) + Math.sin(u * 20) * 4
      const py = -S0 * 0.2 + Math.cos(u * 17) * S0 * 0.22
      c.save()
      c.globalAlpha *= c01((t - 0.25) / 0.15) * (1 - lift)
      pencil(s, px + lift * 30, py - lift * 30)
      c.restore()
    }
  }
})

/** 小朋友头像（发型颜色 hair、脸 skin） */
function kid(s: S, x: number, y: number, r: number, hair: string, smile: number): void {
  const c = s.c
  drop(s, 0.3, 6, 3)
  K.circ(c, x, y, r)
  fill(c, '#FFE0C2')
  noShadow(c)
  c.save()
  K.circ(c, x, y, r)
  c.clip()
  c.beginPath()
  c.ellipse(x, y - r * 0.55, r * 1.15, r * 0.75, 0, 0, TAU)
  fill(c, hair)
  c.restore()
  K.circ(c, x, y, r)
  stroke(c, '#FFFFFF', 3)
  K.circ(c, x - r * 0.32, y + r * 0.1, r * 0.09)
  fill(c, INK)
  K.circ(c, x + r * 0.32, y + r * 0.1, r * 0.09)
  fill(c, INK)
  c.beginPath()
  if (smile > 0.5) {
    c.arc(x, y + r * 0.22, r * 0.28, 0.1 * PI, 0.9 * PI)
    fill(c, '#E2434F')
  } else {
    c.arc(x, y + r * 0.3, r * 0.16, 0.15 * PI, 0.85 * PI)
    stroke(c, INK, 1.6)
  }
  K.ell(c, x - r * 0.52, y + r * 0.34, r * 0.14, r * 0.09)
  fill(c, 'rgba(255,120,110,0.5)')
  K.ell(c, x + r * 0.52, y + r * 0.34, r * 0.14, r * 0.09)
  fill(c, 'rgba(255,120,110,0.5)')
}

add({
  id: 'pk-school-rollcall',
  name: '点名',
  box: [240, 170],
  at: [0.5, 0.3],
  kw: '点名 到 签到 考勤 上课点名 同学 全员到齐',
  note: '三个小同学依次被点到：名字亮起、头像一跳、头顶冒出「到！」；点完盖上「全员到齐」小章',
  params: [pText('text', '同学一', '小明'), pText('text2', '同学二', '小红'), pText('text3', '同学三', '小刚'), pText('text4', '盖章', '全员到齐')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const names = [s.str('text', '小明'), s.str('text2', '小红'), s.str('text3', '小刚')]
    const hairs = ['#3A2A1E', '#5A2E1E', '#1E1E28']
    const e = ease.out3(s.in(0.3))
    c.save()
    c.globalAlpha *= e
    const card = (): void => rrc(c, 0, 26, 230, 92, 16)
    cut(s, card, { w: 4 })
    card()
    fill(c, lg(c, 0, -20, 0, 72, '#FFFFFF', '#EEF3FF'))
    c.restore()
    names.forEach((name, i) => {
      const x = -72 + i * 72
      const at = 0.45 + i * 0.45
      const u = s.still ? 1 : seg(t, at, at + 0.3)
      const hop = s.still ? 0 : Math.sin(c01(u * 1.6) * PI) * 10
      c.save()
      c.globalAlpha *= e
      kid(s, x, 14 - hop, 22, hairs[i], u)
      rrc(c, x, 52, 58, 22, 11)
      fill(c, u > 0 ? YEL : 'rgba(42,43,51,0.12)')
      text(s, name, x, 52.5, { size: 13, font: F.fun, weight: 900, fill: INK, maxW: 50 })
      c.restore()
      const be = s.still ? 1 : ease.back(seg(t, at + 0.05, at + 0.3), 2.4)
      if (be > 0) {
        c.save()
        K.scaleAt(c, x, -16, Math.max(0.001, be))
        const b = (): void => K.bubble(c, x - 22, -52, 44, 28, 10, x, -16, 9)
        cut(s, b, { w: 3, blur: 6, oy: 2 })
        b()
        fill(c, lg(c, 0, -52, 0, -24, '#FF7A6E', RED))
        text(s, '到！', x + 1, -37.5, { size: 15, font: F.fun, weight: 900, fill: '#FFFFFF' })
        c.restore()
      }
    })
    const su = s.still ? 1 : seg(t, 1.9, 2.1)
    if (su > 0) {
      // 章盖在卡片右下角，不压头顶的「到！」
      c.save()
      c.translate(86, 70)
      c.rotate(K.rad(-10))
      K.scaleAt(c, 0, 0, K.lerp(1.8, 1, ease.out3(su)))
      c.globalAlpha *= c01(su * 2) * 0.95
      rrc(c, 0, 0, 82, 30, 5)
      fill(c, 'rgba(255,255,255,0.9)')
      rrc(c, 0, 0, 82, 30, 5)
      stroke(c, RED, 3)
      text(s, s.str('text4', '全员到齐'), 0, 1, { size: 14, font: F.fun, weight: 900, fill: RED, maxW: 70 })
      c.restore()
    }
  }
})

add({
  id: 'pk-school-canteen',
  name: '干饭时间',
  box: [240, 185],
  at: [0.5, 0.3],
  kw: '干饭 食堂 午饭 吃饭 开饭 饭点 打饭 好饿',
  note: '分格餐盘滑进来：米饭冒着热气、鸡腿和青菜依次落进格子，筷子在上面「咔咔」夹两下；上方「干饭时间！」',
  params: [pText('text', '文字', '干饭时间！'), pColor('accent', '餐盘色', '#5AB0F0')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const tray = s.col('accent', '#5AB0F0')
    const e = ease.out3(s.in(0.35))
    c.save()
    c.globalAlpha *= e
    c.translate(0, 18 + (1 - e) * 30)
    const plate = (): void => rrc(c, 0, 0, 220, 120, 24)
    cut(s, plate, { w: 4.5 })
    plate()
    fill(c, lg(c, 0, -60, 0, 60, shade(tray, 0.3), tray, shade(tray, -0.15)))
    const well = (x: number, y: number, w: number, h: number): void => {
      rrc(c, x, y, w, h, 14)
      fill(c, lg(c, 0, y - h / 2, 0, y + h / 2, shade(tray, -0.22), shade(tray, 0.05)))
      K.rim(s, () => rrc(c, x, y, w, h, 14), 'rgba(0,0,0,0.25)', 2.4, 4)
    }
    well(-52, -14, 100, 76)
    well(46, -26, 96, 52)
    well(46, 30, 96, 44)
    well(-52, 40, 100, 28)
    // 米饭
    c.save()
    rrc(c, -52, -14, 100, 76, 14)
    c.clip()
    K.ell(c, -52, -6, 40, 28)
    fill(c, K.rg(c, -60, -16, 2, 44, '#FFFFFF', '#F1EEE4', '#D9D4C6'))
    for (let i = 0; i < 26; i += 1) {
      const a = K.rnd(i, 3) * TAU
      const r = Math.sqrt(K.rnd(i, 4)) * 32
      c.save()
      c.translate(-52 + Math.cos(a) * r, -6 + Math.sin(a) * r * 0.66)
      c.rotate(K.rnd(i, 5) * PI)
      K.ell(c, 0, 0, 3.4, 1.6)
      fill(c, 'rgba(200,192,175,0.6)')
      c.restore()
    }
    c.restore()
    // 鸡腿
    const lu = s.still ? 1 : ease.bounce(seg(t, 0.35, 0.75))
    c.save()
    c.translate(46, -26 - (1 - lu) * 80)
    c.rotate(-0.35)
    rr(c, 14, -4, 24, 8, 4)
    fill(c, '#F6EBD8')
    K.circ(c, 40, -5, 5)
    fill(c, '#F6EBD8')
    K.circ(c, 40, 4, 5)
    fill(c, '#F6EBD8')
    K.ell(c, -4, 0, 28, 18)
    fill(c, K.rg(c, -10, -6, 2, 30, '#F6B25A', '#C9701E', '#8A4210'))
    K.ell(c, -12, -6, 9, 4)
    fill(c, 'rgba(255,255,255,0.4)')
    c.restore()
    // 青菜
    const vu = s.still ? 1 : ease.bounce(seg(t, 0.55, 0.95))
    c.save()
    c.translate(46, 30 - (1 - vu) * 80)
    for (let i = 0; i < 5; i += 1) {
      c.save()
      c.translate(-30 + i * 15, Math.sin(i * 2) * 3)
      c.rotate(-0.6 + i * 0.3)
      K.ell(c, 0, 0, 11, 6)
      fill(c, i % 2 ? '#4FBF5A' : '#2E9B45')
      c.restore()
    }
    c.restore()
    // 小番茄
    for (let i = 0; i < 3; i += 1) {
      K.circ(c, -82 + i * 28, 40, 9)
      fill(c, K.rg(c, -85 + i * 28, 37, 1, 10, '#FF8A7A', RED))
    }
    c.restore()
    // 热气（静态贴纸停在三缕都看得见的样子）
    for (let k = 0; k < 3; k += 1) {
      const ph = s.still ? 0.35 + k * 0.2 : (t * 0.7 + k / 3) % 1
      const x = -64 + k * 12
      c.save()
      c.globalAlpha *= Math.sin(ph * PI) * 0.85 * e
      c.beginPath()
      for (let i = 0; i <= 12; i += 1) {
        const yy = -20 - i * 4 - ph * 26
        const xx = x + Math.sin(i * 0.7 + ph * 6 + k) * 5
        if (i === 0) c.moveTo(xx, yy)
        else c.lineTo(xx, yy)
      }
      stroke(c, '#FFFFFF', 3.4)
      c.restore()
    }
    // 筷子
    const ce = s.still ? 1 : seg(t, 0.9, 1.1)
    if (ce > 0) {
      const clack = s.still ? 0.4 : (Math.sin((t - 1.1) * TAU * 2.6) + 1) / 2
      c.save()
      c.globalAlpha *= c01(ce * 2)
      c.translate(70, -30)
      for (const d of [-1, 1]) {
        c.save()
        c.rotate(-0.75 + d * (0.04 + clack * 0.07))
        drop(s, 0.3, 5, 3)
        K.poly(c, [-2, -60, 2, -60, 1.2, 8, -1.2, 8])
        fill(c, lg(c, -2, 0, 2, 0, '#C98A4E', '#E8B57A', '#9A5E2B'))
        c.restore()
      }
      c.restore()
    }
    const te = s.still ? 1 : ease.back(seg(t, 0.7, 1.0), 2)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 0, -74, Math.max(0.001, te) * (1 + (s.still ? 0 : Math.max(0, Math.sin(t * TAU * 1.3)) * 0.05)))
      label(s, s.str('text', '干饭时间！'), 0, -74, 30, YEL, 200)
      c.restore()
    }
  }
})

add({
  id: 'pk-school-pinyin',
  name: '拼音课',
  box: [250, 150],
  at: [0.5, 0.28],
  kw: '拼音 声调 a o e 拼音课 识字 语文 一声二声',
  note: '四个带声调的字母排成一行，一颗小球从左往右挨个弹过去，被砸中的字母压扁再弹起、换上亮色；上方「拼音课」',
  params: [pText('text', '字母（空格隔开）', 'ā á ǎ à'), pText('text2', '标签', '拼音课')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const list = s.str('text', 'ā á ǎ à').split(/\s+/).filter(Boolean).slice(0, 6)
    const n = Math.max(1, list.length)
    const gap = Math.min(56, 220 / n)
    const x0 = (-(n - 1) * gap) / 2
    const cols = [RED, YEL, GRN, BLU, '#9B5CF6', '#FF8A3D']
    const P = 0.42
    const T0 = 0.4
    const hitAt = (i: number): number => T0 + i * P
    const by = 22
    list.forEach((ch, i) => {
      const ht = hitAt(i)
      const u = s.still ? 1 : seg(t, ht, ht + 0.3)
      const appear = s.still ? 1 : ease.back(seg(t, 0.05 + i * 0.06, 0.3 + i * 0.06), 2)
      if (appear <= 0) return
      const sq = s.still ? 0 : Math.sin(c01(u) * PI) * (1 - u)
      const lit = s.still || t >= ht
      const x = x0 + i * gap
      c.save()
      K.scaleAt(c, x, by + 22, appear * (1 + sq * 0.25), appear * (1 - sq * 0.3))
      text(s, ch, x, by, {
        size: 50,
        font: F.en,
        weight: 800,
        fill: lit ? cols[i % cols.length] : '#FFFFFF',
        st: [[INK, 9], ['#FFFFFF', 5]],
        sh: ['rgba(0,0,0,0.3)', 6, 3]
      })
      c.restore()
    })
    if (!s.still) {
      const k = Math.floor((t - T0) / P)
      if (t >= T0 - 0.35 && k < n) {
        const i = Math.max(-1, k)
        const from = i < 0 ? x0 - gap : x0 + i * gap
        const to = x0 + (i + 1) * gap
        const u = i < 0 ? c01((t - (T0 - 0.35)) / 0.35) : c01((t - hitAt(i)) / P)
        const bx = K.lerp(from, i + 1 >= n ? from : to, u)
        const top = by - 46
        const yy = top - 4 * 34 * u * (1 - u) + (i < 0 ? (1 - u) * -20 : 0)
        c.save()
        drop(s, 0.3, 5, 3)
        K.circ(c, bx, yy, 7.5)
        fill(c, K.rg(c, bx - 2, yy - 2, 1, 8, '#FFFFFF', YEL, '#E29A0A'))
        c.restore()
      }
    }
    const le = s.still ? 1 : ease.back(seg(t, 0, 0.3), 2)
    if (le > 0) {
      c.save()
      K.scaleAt(c, 0, -56, Math.max(0.001, le))
      const pill = (): void => rrc(c, 0, -56, 108, 34, 17)
      cut(s, pill, { w: 4 })
      pill()
      fill(c, lg(c, 0, -73, 0, -39, '#FF7A6E', RED))
      text(s, s.str('text2', '拼音课'), 0, -55.5, { size: 19, font: F.fun, weight: 900, fill: '#FFFFFF', sp: 3, maxW: 90 })
      c.restore()
    }
  }
})

add({
  id: 'pk-school-compass',
  name: '数学课',
  box: [230, 200],
  at: [0.5, 0.28],
  kw: '数学 数学课 圆规 画圆 几何 圆周率 π 作图',
  note: '圆规的针脚扎在中心，铅笔脚绕一圈画出一个正圆，画完圆心标出半径 r、圆里浮出 π；上方「数学课」',
  params: [pText('text', '标签', '数学课'), pColor('accent', '线条色', BLU)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', BLU)
    const cx = 0
    const cy = 26
    const R = 58
    const u = s.still ? 1 : ease.io2(seg(t, 0.35, 1.35))
    const a0 = -PI * 0.15
    const a = a0 + u * TAU
    const ge = s.still ? 1 : ease.out3(seg(t, 0, 0.3))
    c.save()
    c.globalAlpha *= ge
    c.strokeStyle = 'rgba(255,255,255,0.12)'
    c.lineWidth = 1
    c.beginPath()
    for (let x = -100; x <= 100; x += 20) {
      c.moveTo(x, cy - 76)
      c.lineTo(x, cy + 76)
    }
    for (let y = -76; y <= 76; y += 20) {
      c.moveTo(-100, cy + y)
      c.lineTo(100, cy + y)
    }
    c.stroke()
    c.restore()
    if (u > 0) {
      c.beginPath()
      c.arc(cx, cy, R, a0, a)
      stroke(c, '#FFFFFF', 7)
      c.beginPath()
      c.arc(cx, cy, R, a0, a)
      stroke(c, col, 3.4)
    }
    const fin = s.still ? 1 : ease.out3(seg(t, 1.35, 1.65))
    if (fin > 0) {
      c.save()
      c.globalAlpha *= fin
      c.setLineDash([4, 4])
      c.beginPath()
      c.moveTo(cx, cy)
      c.lineTo(cx + Math.cos(-0.5) * R * fin, cy + Math.sin(-0.5) * R * fin)
      stroke(c, YEL, 2.6)
      c.restore()
      text(s, 'r', cx + 24, cy - 22, { size: 18, font: F.serif, weight: 700, fill: YEL, italic: true, alpha: fin })
      c.save()
      K.scaleAt(c, cx - 14, cy + 18, K.popScale(fin, 0.3, 2.4))
      text(s, 'π', cx - 14, cy + 18, { size: 40, font: F.serif, weight: 700, fill: '#FFFFFF', st: [[INK, 7]], alpha: fin })
      c.restore()
    }
    K.circ(c, cx, cy, 3.5)
    fill(c, RED)
    // 圆规：针脚在圆心，笔脚在当前位置，铰链在两脚中点正上方；画完留在原地（只稍微抬一点）
    const lift = s.still ? 0 : ease.out2(seg(t, 1.4, 1.7)) * 0.25
    {
      const px = cx + Math.cos(a) * R
      const py = cy + Math.sin(a) * R
      const hx = (cx + px) / 2
      const hy = Math.min(cy, py) - 70
      c.save()
      c.globalAlpha *= s.still ? 1 : c01((t - 0.1) / 0.2)
      c.translate(0, -lift * 30)
      drop(s, 0.35, 8, 5)
      for (const [x2, y2, w] of [
        [cx, cy, 6],
        [px, py, 6.5]
      ] as Array<[number, number, number]>) {
        c.beginPath()
        c.moveTo(hx, hy)
        c.lineTo(x2, y2 - 10)
        stroke(c, K.chrome(c, hy, y2, hx - 10, hx + 10), w)
      }
      noShadow(c)
      c.beginPath()
      c.moveTo(cx, cy - 10)
      c.lineTo(cx, cy)
      stroke(c, '#3A3D45', 2)
      K.poly(c, [px - 3, py - 12, px + 3, py - 12, px, py])
      fill(c, '#3A3B42')
      K.circ(c, hx, hy, 8)
      fill(c, K.rg(c, hx - 2, hy - 2, 1, 9, '#FFFFFF', '#9AA1AC', '#4A4F58'))
      rr(c, hx - 3, hy - 26, 6, 18, 3)
      fill(c, lg(c, hx - 3, 0, hx + 3, 0, '#2A2B33', '#5A5D68', '#2A2B33'))
      c.restore()
    }
    const le = s.still ? 1 : ease.back(seg(t, 0.1, 0.4), 2)
    if (le > 0) {
      c.save()
      K.scaleAt(c, -60, -76, Math.max(0.001, le))
      label(s, s.str('text', '数学课'), -60, -76, 28, '#FFFFFF', 130, col)
      c.restore()
    }
  }
})

// ── 静态 ─────────────────────────────────────────────────────────────

add({
  id: 'pk-school-crest',
  name: '校徽',
  still: true,
  box: [170, 200],
  at: [0.82, 0.14],
  kw: '校徽 学校 徽章 母校 校名 中学 小学 大学',
  note: '盾形校徽：上半蓝底白星、下半红底一本打开的书，横着一条写校名的飘带，底下是建校年份',
  params: [pText('text', '校名', '实验中学'), pText('text2', '年份', 'EST. 1958'), pColor('accent', '主色', BLU)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', BLU)
    const cy = -14
    const sp = (): void => K.shield(c, 0, cy, 124, 150)
    cut(s, sp, { w: 5 })
    c.save()
    sp()
    c.clip()
    c.fillStyle = lg(c, 0, cy - 75, 0, cy, shade(col, 0.2), col)
    c.fillRect(-70, cy - 80, 140, 72)
    c.fillStyle = lg(c, 0, cy - 8, 0, cy + 75, RED, shade(RED, -0.25))
    c.fillRect(-70, cy - 8, 140, 90)
    c.restore()
    K.shield(c, 0, cy + 2, 108, 132)
    stroke(c, '#FFFFFF', 2.4)
    K.softStar(c, 0, cy - 40, 22, 9.5, 5)
    fill(c, '#FFFFFF')
    c.save()
    c.translate(0, cy + 28)
    for (const d of [-1, 1]) {
      c.beginPath()
      c.moveTo(0, -12)
      c.quadraticCurveTo(d * 16, -18, d * 32, -14)
      c.lineTo(d * 32, 12)
      c.quadraticCurveTo(d * 16, 8, 0, 14)
      c.closePath()
      fill(c, d < 0 ? '#FFFFFF' : '#F1ECE2')
      c.strokeStyle = 'rgba(42,43,51,0.25)'
      c.lineWidth = 1
      c.beginPath()
      for (let i = 0; i < 3; i += 1) {
        c.moveTo(d * 6, -6 + i * 7)
        c.quadraticCurveTo(d * 16, -10 + i * 7, d * 27, -7 + i * 7)
      }
      c.stroke()
    }
    c.restore()
    const ry = cy + 62
    for (const d of [-1, 1]) {
      K.poly(c, [d * 66, ry - 6, d * 92, ry - 6, d * 82, ry + 7, d * 92, ry + 20, d * 66, ry + 20])
      fill(c, shade(YEL, -0.3))
    }
    const band = (): void => rr(c, -74, ry - 14, 148, 28, 5)
    drop(s, 0.35, 8, 3)
    band()
    fill(c, lg(c, 0, ry - 14, 0, ry + 14, '#FFE27A', YEL))
    noShadow(c)
    text(s, s.str('text', '实验中学'), 0, ry + 0.5, { size: 16, font: F.song, weight: 900, fill: INK, sp: 4, maxW: 130 })
    text(s, s.str('text2', 'EST. 1958'), 0, ry + 30, { size: 10, font: F.serif, weight: 700, fill: '#FFFFFF', st: [[INK, 4]], sp: 2, maxW: 120 })
  }
})

add({
  id: 'pk-school-award',
  name: '三好学生奖状',
  still: true,
  box: [250, 175],
  at: [0.5, 0.3],
  kw: '奖状 三好学生 表彰 荣誉 获奖 优秀学生 证书',
  note: '红边金纹的奖状：「奖 状」大字、获奖人和荣誉称号（三好学生）、右下角红色圆章，名字和称号都能改',
  params: [pText('text', '获奖人', '小明 同学'), pText('text2', '荣誉称号', '三好学生'), pText('text3', '落款', '实验小学')],
  draw: (s) => {
    const c = s.c
    const W = 236
    const H = 160
    const card = (): void => rrc(c, 0, 0, W, H, 6)
    cut(s, card, { w: 4.5 })
    card()
    fill(c, lg(c, 0, -H / 2, 0, H / 2, '#D7262E', '#A8141C'))
    rrc(c, 0, 0, W - 18, H - 18, 3)
    fill(c, lg(c, 0, -H / 2, 0, H / 2, '#FFFCF0', '#F6EBD0'))
    rrc(c, 0, 0, W - 28, H - 28, 2)
    stroke(c, K.gold(c, -H / 2, H / 2), 2)
    for (const [x, y] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1]
    ]) {
      c.save()
      c.translate(x * (W / 2 - 22), y * (H / 2 - 22))
      c.rotate(PI / 4)
      rrc(c, 0, 0, 10, 10, 2)
      fill(c, K.gold(c, -5, 5))
      c.restore()
    }
    text(s, '奖  状', 0, -48, { size: 30, font: F.song, weight: 900, fill: '#C8102E', sp: 6 })
    text(s, `${s.str('text', '小明 同学')}：`, -92, -16, { size: 13, font: F.song, weight: 900, fill: INK, align: 'left', maxW: 150 })
    text(s, '在本学期表现优异，被评为', -80, 4, { size: 11, font: F.song, weight: 700, fill: 'rgba(42,43,51,0.8)', align: 'left', maxW: 170 })
    text(s, `「${s.str('text2', '三好学生')}」`, 0, 30, { size: 24, font: F.song, weight: 900, fill: '#C8102E', maxW: 180 })
    text(s, s.str('text3', '实验小学'), 64, 58, { size: 10, font: F.song, weight: 800, fill: 'rgba(42,43,51,0.8)', maxW: 70 })
    c.save()
    c.globalAlpha *= 0.88
    K.circ(c, 70, 48, 18)
    stroke(c, '#D7262E', 2.4)
    K.star(c, 70, 48, 7, 2.8)
    fill(c, '#D7262E')
    c.restore()
  }
})

add({
  id: 'pk-school-stationery',
  name: '文具全家福',
  still: true,
  box: [200, 170],
  at: [0.8, 0.3],
  kw: '文具 铅笔 尺子 橡皮 削笔刀 学习用品 开学装备',
  note: '交叉的铅笔和直尺，压着一块双色橡皮和一个削笔刀，整组带白色模切边',
  params: [pText('text', '标签', '开学装备')],
  draw: (s) => {
    const c = s.c
    const group = (): void => {
      c.save()
      c.rotate(-0.5)
      rr(c, -88, -14, 176, 28, 4)
      c.restore()
    }
    cut(s, group, { w: 5 })
    c.save()
    c.rotate(-0.5)
    rr(c, -88, -14, 176, 28, 4)
    fill(c, lg(c, 0, -14, 0, 14, '#7FD3F7', '#3AA6E0'))
    c.strokeStyle = 'rgba(20,60,100,0.7)'
    c.lineWidth = 1.2
    c.beginPath()
    for (let i = 0; i <= 34; i += 1) {
      const x = -82 + i * 5
      c.moveTo(x, -14)
      c.lineTo(x, i % 5 === 0 ? -3 : -8)
    }
    c.stroke()
    c.restore()
    c.save()
    c.rotate(0.55)
    c.translate(-70, 0)
    c.scale(1.5, 1.5)
    pencil(s, 0, 0, 0)
    c.restore()
    c.save()
    c.translate(-10, 42)
    c.rotate(-0.15)
    eraser(s)
    c.restore()
    c.save()
    c.translate(52, 40)
    drop(s, 0.35, 6, 3)
    rr(c, -18, -14, 36, 28, 6)
    fill(c, lg(c, 0, -14, 0, 14, '#FF8A7A', RED))
    noShadow(c)
    rr(c, -18, -14, 14, 28, 5)
    fill(c, K.chrome(c, 0, 0, -18, -4))
    K.circ(c, 6, 0, 6)
    fill(c, '#3A1210')
    c.restore()
    const tag = (): void => rrc(c, 0, -62, 104, 30, 15)
    cut(s, tag, { w: 3.5, blur: 6, oy: 2 })
    tag()
    fill(c, lg(c, 0, -77, 0, -47, '#FFE27A', YEL))
    text(s, s.str('text', '开学装备'), 0, -61.5, { size: 16, font: F.fun, weight: 900, fill: INK, maxW: 90 })
  }
})

add({
  id: 'pk-school-idcard',
  name: '学生证',
  still: true,
  box: [230, 150],
  at: [0.5, 0.3],
  kw: '学生证 证件 身份 校园卡 学号 入学 新生',
  note: '蓝色抬头的学生证卡片：左边小头像，右边姓名、班级、学号，底部一条条形码；文字都能改',
  params: [pText('text', '姓名', '小明'), pText('text2', '班级', '三年级二班'), pText('num', '学号', '20260901'), pColor('accent', '主色', BLU)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', BLU)
    c.rotate(K.rad(-3))
    const card = (): void => rrc(c, 0, 0, 214, 134, 14)
    cut(s, card, { w: 4.5 })
    card()
    fill(c, lg(c, 0, -67, 0, 67, '#FFFFFF', '#EEF2F8'))
    c.save()
    card()
    c.clip()
    c.fillStyle = lg(c, -107, 0, 107, 0, shade(col, 0.15), shade(col, -0.15))
    c.fillRect(-107, -67, 214, 34)
    c.fillStyle = rgba(col, 0.08)
    c.beginPath()
    c.arc(90, 60, 70, 0, TAU)
    c.fill()
    c.restore()
    text(s, '学 生 证', -60, -49.5, { size: 17, font: F.hei, weight: 900, fill: '#FFFFFF', sp: 2 })
    text(s, 'STUDENT ID', 64, -49.5, { size: 9, font: F.cond, weight: 700, fill: 'rgba(255,255,255,0.8)', sp: 1.5 })
    rr(c, -92, -22, 56, 66, 6)
    fill(c, lg(c, 0, -22, 0, 44, '#DCE7F7', '#BCD0EE'))
    kid(s, -64, 10, 22, '#3A2A1E', 1)
    const rows: Array<[string, string]> = [
      ['姓名', s.str('text', '小明')],
      ['班级', s.str('text2', '三年级二班')],
      ['学号', s.str('num', '20260901')]
    ]
    rows.forEach(([k, v], i) => {
      const y = -12 + i * 20
      text(s, k, -24, y, { size: 10, font: F.hei, weight: 700, fill: 'rgba(42,43,51,0.5)', align: 'left' })
      text(s, v, 4, y, { size: 13, font: F.hei, weight: 900, fill: INK, align: 'left', maxW: 90 })
      K.pline(c, 4, y + 9, 90, 'rgba(42,43,51,0.12)', 1)
    })
    for (let i = 0; i < 36; i += 1) {
      const w = K.rnd(i, 7) > 0.6 ? 2.4 : 1.1
      c.fillStyle = INK
      c.fillRect(-24 + i * 3.1, 48, w, 10)
    }
  }
})

add({
  id: 'pk-school-armband',
  name: '课代表袖章',
  still: true,
  box: [210, 120],
  at: [0.24, 0.3],
  kw: '袖章 课代表 班长 学习委员 值日生 班干部 红袖章',
  note: '红色立体袖章（圆筒的弧度和背面都画出来了），黄字「课代表」，可以改成班长 / 值日生',
  params: [pText('text', '文字', '课代表'), pColor('accent', '袖章色', '#E2262E')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#E2262E')
    c.rotate(K.rad(-6))
    const top = -34
    const bot = 34
    const back = (): void => {
      c.beginPath()
      c.ellipse(0, top, 96, 14, 0, PI, TAU)
      c.lineTo(96, bot)
      c.ellipse(0, bot, 96, 14, 0, 0, PI, true)
      c.closePath()
    }
    cut(s, back, { w: 4 })
    c.beginPath()
    c.ellipse(0, top, 96, 14, 0, 0, TAU)
    fill(c, shade(col, -0.5))
    const front = (): void => {
      c.beginPath()
      c.moveTo(-96, top)
      c.ellipse(0, top, 96, 14, 0, PI, 0, true)
      c.lineTo(96, bot)
      c.ellipse(0, bot, 96, 14, 0, 0, PI, false)
      c.closePath()
    }
    front()
    fill(c, lg(c, -96, 0, 96, 0, shade(col, -0.4), shade(col, 0.15), col, shade(col, -0.35)))
    for (const y of [top + 9, bot - 9]) {
      c.beginPath()
      c.ellipse(0, y, 96, 14, 0, 0.05, PI - 0.05)
      stroke(c, 'rgba(255,230,120,0.9)', 2.4)
    }
    c.save()
    front()
    c.clip()
    text(s, s.str('text', '课代表'), 0, 10, { size: 36, font: F.song, weight: 900, fill: '#FFE14D', sh: ['rgba(80,0,0,0.5)', 2, 1.5], sp: 6, maxW: 160 })
    c.restore()
    c.beginPath()
    c.ellipse(0, top, 96, 14, 0, 0, TAU)
    stroke(c, rgba(shade(col, 0.4), 0.6), 1.2)
  }
})

add({
  id: 'pk-school-homework',
  name: '今日作业',
  still: true,
  box: [175, 200],
  at: [0.8, 0.3],
  kw: '作业 今日作业 家庭作业 清单 待办 写作业 任务',
  note: '线圈本上的作业清单：三科作业前面是方框，做完的打红勾，没做的空着；每一行都能改',
  params: [pText('text', '标题', '今日作业'), pText('text2', '第一项', '语文 · 背古诗'), pText('text3', '第二项', '数学 · 练习册'), pText('text4', '第三项', '英语 · 听写')],
  draw: (s) => {
    const c = s.c
    c.rotate(K.rad(3))
    notebook(s, -76, -86, 152, 176, 22)
    for (let i = 0; i < 6; i += 1) {
      const x = -58 + i * 23
      K.circ(c, x, -86, 4)
      fill(c, '#2A2B33')
      c.beginPath()
      c.arc(x, -90, 5.5, PI * 0.9, PI * 2.1)
      stroke(c, K.chrome(c, -96, -84, x - 6, x + 6), 2.6)
    }
    text(s, s.str('text', '今日作业'), 6, -58, { size: 20, font: F.fun, weight: 900, fill: INK, maxW: 120 })
    K.pline(c, -34, -44, 80, rgba(RED, 0.8), 2.4)
    const rows = [s.str('text2', '语文 · 背古诗'), s.str('text3', '数学 · 练习册'), s.str('text4', '英语 · 听写')]
    rows.forEach((row, i) => {
      const y = -18 + i * 32
      rr(c, -50, y - 9, 18, 18, 4)
      stroke(c, INK, 2)
      if (i < 2) {
        c.beginPath()
        const ck = K.checkPts(-40, y - 1, 22)
        c.moveTo(...ck[0])
        c.lineTo(...ck[1])
        c.lineTo(...ck[2])
        stroke(c, RED, 3.6)
      }
      text(s, row, -24, y, { size: 13, font: F.kai, weight: 700, fill: i < 2 ? 'rgba(42,43,51,0.55)' : INK, align: 'left', maxW: 92 })
      if (i < 2) K.pline(c, -24, y, Math.min(92, K.measure(s, row, 13, F.kai, 700)), 'rgba(42,43,51,0.45)', 1.4)
    })
  }
})

add({
  id: 'pk-school-apple',
  name: '爱学习',
  still: true,
  box: [175, 190],
  at: [0.2, 0.3],
  kw: '爱学习 书 苹果 读书 学习 书本 好学生 教师节',
  note: '三本彩色书本摞在一起，最上面放一颗红苹果，底下一行「爱学习」',
  params: [pText('text', '文字', '爱学习')],
  draw: (s) => {
    const c = s.c
    const books: Array<[number, number, number, string]> = [
      [0, 44, 150, BLU],
      [6, 20, 138, YEL],
      [-4, -2, 126, GRN]
    ]
    books.forEach(([x, y, w, col], i) => {
      c.save()
      c.translate(x, y)
      c.rotate((i - 1) * 0.03)
      const b = (): void => rrc(c, 0, 0, w, 22, 4)
      cut(s, b, { w: 3.5, blur: 6, oy: 2 })
      b()
      fill(c, lg(c, 0, -11, 0, 11, shade(col, 0.2), col, shade(col, -0.25)))
      rr(c, w / 2 - 14, -9, 10, 18, 2)
      fill(c, lg(c, w / 2 - 14, 0, w / 2 - 4, 0, '#FFFFFF', '#E9E4DA'))
      c.fillStyle = 'rgba(150,130,90,0.35)'
      for (let k = 0; k < 4; k += 1) c.fillRect(w / 2 - 13 + k * 2.4, -9, 0.6, 18)
      rr(c, -w / 2 + 12, -3, 40, 6, 3)
      fill(c, 'rgba(255,255,255,0.6)')
      c.restore()
    })
    c.save()
    c.translate(0, -40)
    const apple = (): void => {
      c.beginPath()
      c.moveTo(0, -20)
      c.bezierCurveTo(14, -32, 38, -22, 34, 4)
      c.bezierCurveTo(30, 26, 12, 34, 0, 26)
      c.bezierCurveTo(-12, 34, -30, 26, -34, 4)
      c.bezierCurveTo(-38, -22, -14, -32, 0, -20)
      c.closePath()
    }
    cut(s, apple, { w: 4 })
    apple()
    fill(c, K.rg(c, -10, -10, 3, 40, '#FF8A7A', RED, shade(RED, -0.35)))
    c.beginPath()
    c.ellipse(-14, -8, 6, 10, -0.5, 0, TAU)
    fill(c, 'rgba(255,255,255,0.45)')
    c.beginPath()
    c.moveTo(0, -20)
    c.quadraticCurveTo(2, -30, -2, -38)
    stroke(c, '#6B3A17', 4)
    c.save()
    c.translate(4, -30)
    c.rotate(-0.5)
    c.beginPath()
    c.ellipse(10, 0, 12, 6, 0, 0, TAU)
    fill(c, lg(c, 0, 0, 22, 0, '#2E9B45', '#6ED67A'))
    c.restore()
    c.restore()
    label(s, s.str('text', '爱学习'), 0, 82, 26, '#FFFFFF', 150, RED)
  }
})

add({
  id: 'pk-school-crayontitle',
  name: '开学季',
  still: true,
  box: [240, 120],
  at: [0.5, 0.18],
  kw: '开学季 蜡笔 手写 标题 童趣 新学期 返校季',
  note: '蜡笔手写感的大字：每个字一种颜色，用错开的几层叠出蜡笔的毛边，外面一圈白色模切边，旁边画着小星星和太阳',
  params: [pText('text', '文字', '开学季')],
  draw: (s) => {
    const c = s.c
    const str = s.str('text', '开学季')
    const cols = [RED, BLU, GRN, YEL, '#FF8A3D', '#9B5CF6']
    const o = { size: 60, font: F.fun, weight: 900 as number, maxW: 200 }
    K.chars(s, str, 0, 4, { ...o, fill: '#FFFFFF', st: [['#FFFFFF', 18]], sh: ['rgba(0,0,0,0.35)', 10, 4] }, (i) => ({ r: (i % 2 ? 1 : -1) * 0.06, y: i % 2 ? 3 : -3 }))
    K.chars(s, str, 0, 4, { ...o, fill: INK, st: [[INK, 6]] }, (i) => ({ r: (i % 2 ? 1 : -1) * 0.06, y: i % 2 ? 3 : -3 }))
    for (let layer = 0; layer < 4; layer += 1) {
      K.chars(s, str, 0, 4, { ...o, alpha: layer === 0 ? 1 : 0.55 }, (i) => ({
        r: (i % 2 ? 1 : -1) * 0.06,
        x: layer ? (K.rnd(i, layer) - 0.5) * 2.4 : 0,
        y: (i % 2 ? 3 : -3) + (layer ? (K.rnd(i, layer + 5) - 0.5) * 2.4 : 0),
        fill: layer === 3 ? shade(cols[i % cols.length], 0.35) : cols[i % cols.length]
      }))
    }
    c.save()
    c.translate(-104, -38)
    K.circ(c, 0, 0, 13)
    fill(c, YEL)
    c.strokeStyle = YEL
    c.lineWidth = 3
    c.lineCap = 'round'
    c.beginPath()
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * TAU
      c.moveTo(Math.cos(a) * 17, Math.sin(a) * 17)
      c.lineTo(Math.cos(a) * 23, Math.sin(a) * 23)
    }
    c.stroke()
    c.restore()
    for (const [x, y, r, col] of [
      [104, -36, 9, BLU],
      [92, 40, 6, RED],
      [-96, 42, 6, GRN]
    ] as Array<[number, number, number, string]>) {
      K.softStar(c, x, y, r, r * 0.45, 5)
      fill(c, col)
    }
  }
})

add({
  id: 'pk-school-summer',
  name: '暑假快乐',
  still: true,
  box: [220, 170],
  at: [0.5, 0.24],
  kw: '暑假 寒假 放假 假期 西瓜 夏天 太阳 放暑假',
  note: '戴墨镜的笑脸太阳加一块西瓜，前面是圆体大字「暑假快乐」，可以改成寒假快乐',
  params: [pText('text', '文字', '暑假快乐')],
  draw: (s) => {
    const c = s.c
    c.save()
    c.translate(-30, -30)
    c.fillStyle = '#FFB020'
    K.rays(c, 0, 0, 40, 60, 12, 0.13, 0.5)
    c.fill()
    const sun = (): void => K.circ(c, 0, 0, 40)
    cut(s, sun, { w: 4 })
    sun()
    fill(c, K.rg(c, -10, -12, 4, 44, '#FFF27A', '#FFC21A', '#F29A0A'))
    for (const d of [-1, 1]) {
      rrc(c, d * 13, -4, 22, 14, 6)
      fill(c, '#1B1D23')
      rrc(c, d * 13 - 4, -7, 6, 3, 1.5)
      fill(c, 'rgba(255,255,255,0.6)')
    }
    rr(c, -3, -6, 6, 3, 1.5)
    fill(c, '#1B1D23')
    c.beginPath()
    c.arc(0, 10, 12, 0.15 * PI, 0.85 * PI)
    stroke(c, '#7A3A00', 3)
    c.restore()
    c.save()
    c.translate(50, -14)
    c.rotate(0.35)
    const slice = (): void => {
      c.beginPath()
      c.moveTo(-40, 0)
      c.arc(0, 0, 40, PI, 0, true)
      c.closePath()
    }
    cut(s, slice, { w: 4 })
    slice()
    fill(c, '#2E9B45')
    c.beginPath()
    c.moveTo(-33, 0)
    c.arc(0, 0, 33, PI, 0, true)
    c.closePath()
    fill(c, '#E8F7D8')
    c.beginPath()
    c.moveTo(-29, 0)
    c.arc(0, 0, 29, PI, 0, true)
    c.closePath()
    fill(c, lg(c, 0, 0, 0, 29, '#FF5A6A', '#E8263A'))
    for (let i = 0; i < 7; i += 1) {
      const a = 0.25 * PI + (i / 6) * 0.5 * PI
      c.save()
      c.translate(Math.cos(a) * 18, Math.sin(a) * 14)
      c.rotate(a)
      K.ell(c, 0, 0, 3, 1.8)
      fill(c, '#2A1A1A')
      c.restore()
    }
    c.restore()
    label(s, s.str('text', '暑假快乐'), 0, 52, 40, '#FFFFFF', 210, '#FF8A3D')
  }
})

add({
  id: 'pk-school-charm',
  name: '逢考必过',
  still: true,
  box: [120, 220],
  at: [0.84, 0.32],
  kw: '逢考必过 考试 祈福 好运 护身符 锦鲤 必胜 上岸',
  note: '红色锦囊护身符：顶上金色绳结，袋面金边里竖排「逢考必过」，底下垂一束金穗',
  params: [pText('text', '文字（竖排）', '逢考必过'), pColor('accent', '袋子色', '#D7262E')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#D7262E')
    c.rotate(K.rad(4))
    const top = -70
    const bag = (): void => {
      c.beginPath()
      c.moveTo(-34, top + 20)
      c.lineTo(-38, 60)
      c.quadraticCurveTo(-38, 74, -24, 74)
      c.lineTo(24, 74)
      c.quadraticCurveTo(38, 74, 38, 60)
      c.lineTo(34, top + 20)
      c.quadraticCurveTo(0, top + 6, -34, top + 20)
      c.closePath()
    }
    cut(s, bag, { w: 4.5 })
    bag()
    fill(c, lg(c, -38, 0, 38, 0, shade(col, -0.25), shade(col, 0.15), shade(col, -0.25)))
    c.save()
    bag()
    c.clip()
    c.strokeStyle = 'rgba(255,214,120,0.2)'
    c.lineWidth = 1
    for (let i = 0; i < 12; i += 1) {
      c.beginPath()
      c.arc(-30 + (i % 4) * 20, top + 30 + Math.floor(i / 4) * 40, 8, 0, PI)
      c.stroke()
    }
    c.restore()
    rr(c, -22, top + 30, 44, 100, 3)
    fill(c, '#FFF6E0')
    rr(c, -22, top + 30, 44, 100, 3)
    stroke(c, K.gold(c, top + 30, top + 130), 2)
    K.vtext(s, s.str('text', '逢考必过'), 0, top + 80, 22, { size: 19, font: F.song, weight: 900, fill: col })
    c.beginPath()
    c.moveTo(-20, top + 20)
    c.quadraticCurveTo(0, top + 30, 20, top + 20)
    stroke(c, K.gold(c, top + 14, top + 30), 4)
    c.save()
    c.translate(0, top + 6)
    for (const d of [-1, 1]) {
      c.beginPath()
      c.ellipse(d * 9, -2, 9, 6, d * 0.4, 0, TAU)
      stroke(c, K.gold(c, -8, 4), 3.4)
    }
    K.circ(c, 0, 0, 5)
    fill(c, K.gold(c, -5, 5))
    c.restore()
    c.save()
    c.translate(0, 74)
    rr(c, -5, 0, 10, 10, 2)
    fill(c, K.gold(c, 0, 10))
    for (let i = 0; i < 9; i += 1) {
      c.beginPath()
      c.moveTo(-4 + i, 9)
      c.lineTo(-6 + i * 1.5, 34)
      stroke(c, i % 2 ? '#F6E27A' : '#C99A2E', 1.4)
    }
    c.restore()
  }
})
