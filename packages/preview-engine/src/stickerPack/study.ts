/**
 * 学习：自习 / 专注 / 效率类贴纸（番茄钟、学习时长、思维导图、单词卡、记忆曲线、百日计划…）。
 *
 * 统一调性：study with me 的莫兰迪低饱和——鼠尾草绿、雾霾蓝、燕麦米、灰玫瑰、炭灰，
 * 极简卡片 + 细线条 + 衬线英文，动作平稳安静（推、展、长、走字）。坐标与时间约定见 kit.ts。
 */

import type { StickerAssetDef } from '../stickers'
import * as K from './kit'
import { F, PI, TAU, c01, cut, drop, ease, fill, lg, noShadow, pColor, pText, pack, rgba, rr, rrc, seg, shade, stroke, text, type PackSpec, type Pt, type S } from './kit'

export const STUDY_STICKERS: StickerAssetDef[] = []
const add = (spec: Omit<PackSpec, 'cat'>): void => {
  STUDY_STICKERS.push(pack({ ...spec, cat: 'study' }))
}

const SAGE = '#9CAF88'
const BLUE = '#8DA9C4'
const OAT = '#E8DCC8'
const ROSE = '#C9A9A6'
const COAL = '#3B3F45'
const PAPER = '#F7F3EC'
const MUTE = 'rgba(59,63,69,0.55)'

/** 极简卡片：奶白底 + 细边 + 柔和落影 */
function card(s: S, x: number, y: number, w: number, h: number, r = 14, col = PAPER): void {
  const c = s.c
  drop(s, 0.32, 14, 6)
  rr(c, x, y, w, h, r)
  fill(c, lg(c, 0, y, 0, y + h, shade(col, 0.5), col))
  noShadow(c)
  rr(c, x, y, w, h, r)
  stroke(c, 'rgba(59,63,69,0.12)', 1.2)
}

/** 卡片标题：小号衬线英文眉题 + 中文 */
function head(s: S, en: string, zh: string, x: number, y: number, col = SAGE, align: CanvasTextAlign = 'left'): void {
  if (en) text(s, en, x, y - 10, { size: 8.5, font: F.serif, weight: 700, fill: col, align, sp: 2, italic: true })
  text(s, zh, x, y + 5, { size: 15, font: F.hei, weight: 800, fill: COAL, align, maxW: 150 })
}

/** 圆形进度环（u 0..1，从 12 点顺时针） */
function ring(c: CanvasRenderingContext2D, x: number, y: number, r: number, u: number, col: string, w = 7, track = 'rgba(59,63,69,0.1)'): void {
  c.beginPath()
  c.arc(x, y, r, 0, TAU)
  stroke(c, track, w)
  if (u <= 0) return
  c.beginPath()
  c.arc(x, y, r, -PI / 2, -PI / 2 + TAU * c01(u))
  stroke(c, col, w)
}

/** 秒数 → mm:ss（或 h:mm:ss） */
function clock(sec: number, hours = false): string {
  const v = Math.max(0, Math.floor(sec))
  const h = Math.floor(v / 3600)
  const m = Math.floor((v % 3600) / 60)
  const ss = v % 60
  const p = (n: number): string => String(n).padStart(2, '0')
  return hours ? `${p(h)}:${p(m)}:${p(ss)}` : `${p(m + h * 60)}:${p(ss)}`
}

add({
  id: 'pk-study-pomodoro',
  name: '番茄钟',
  box: [190, 210],
  at: [0.8, 0.26],
  kw: '番茄钟 番茄 专注 计时 倒计时 25分钟 自习 学习',
  note: '番茄形状的计时器，表盘一圈进度环慢慢走空，中间数字从 25:00 开始一秒一秒往下跳；番茄轻轻呼吸，底下「专注中」',
  params: [pText('num', '分钟数', '25'), pText('text', '标签', '专注中'), pColor('accent', '番茄色', '#D9826B')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', '#D9826B')
    const mins = K.clamp(Number(s.str('num', '25')) || 25, 1, 180)
    const e = ease.back(s.in(0.4), 1.6)
    const breathe = s.still ? 1 : 1 + Math.sin(t * TAU * 0.4) * 0.015
    const left = mins * 60 - Math.floor(s.still ? 0 : s.rt)
    const cy = -10
    c.save()
    K.scaleAt(c, 0, cy, Math.max(0.001, e) * breathe)
    const body = (): void => {
      c.beginPath()
      c.ellipse(0, cy, 70, 64, 0, 0, TAU)
    }
    cut(s, body, { w: 4.5 })
    body()
    fill(c, K.rg(c, -22, cy - 24, 6, 80, shade(col, 0.3), col, shade(col, -0.18)))
    c.beginPath()
    c.ellipse(-26, cy - 30, 14, 8, -0.6, 0, TAU)
    fill(c, 'rgba(255,255,255,0.3)')
    for (let i = 0; i < 5; i += 1) {
      c.save()
      c.translate(0, cy - 60)
      c.rotate((i / 5) * TAU + 0.3)
      c.beginPath()
      c.ellipse(0, -10, 6, 14, 0, 0, TAU)
      fill(c, i % 2 ? '#7E9A6A' : SAGE)
      c.restore()
    }
    rr(c, -3, cy - 84, 6, 16, 3)
    fill(c, '#6E8A5C')
    K.circ(c, 0, cy + 4, 44)
    fill(c, PAPER)
    ring(c, 0, cy + 4, 38, left / (mins * 60), shade(col, -0.1), 6)
    text(s, clock(left), 0, cy + 2, { size: 26, font: F.cond, weight: 700, fill: COAL })
    text(s, 'FOCUS', 0, cy + 22, { size: 8, font: F.serif, weight: 700, fill: MUTE, sp: 2 })
    c.restore()
    const le = s.still ? 1 : ease.out3(seg(t, 0.4, 0.7))
    if (le > 0) {
      c.save()
      c.globalAlpha *= le
      const pill = (): void => rrc(c, 0, 82, 96, 30, 15)
      drop(s, 0.3, 8, 3)
      pill()
      fill(c, COAL)
      noShadow(c)
      K.circ(c, -30, 82, 4)
      fill(c, s.still ? col : rgba(col, 0.5 + 0.5 * Math.abs(Math.sin(t * PI))))
      text(s, s.str('text', '专注中'), 8, 82.5, { size: 14, font: F.hei, weight: 800, fill: '#FFFFFF', sp: 2, maxW: 60 })
      c.restore()
    }
  }
})

add({
  id: 'pk-study-duration',
  name: '今日学习时长',
  box: [230, 160],
  at: [0.5, 0.2],
  kw: '学习时长 今日学习 计时 打卡 时长统计 自律 记录 小时',
  note: '极简数据卡：学习时长从 00:00:00 一路滚到目标（默认 3 小时 25 分），下面一周七根小柱，今天那根最后长出来、颜色最深',
  params: [pText('text', '标题', '今日学习时长'), pText('num', '小时', '3'), pText('num2', '分钟', '25'), pColor('accent', '主色', SAGE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', SAGE)
    const e = ease.out3(s.in(0.35))
    const total = (K.clamp(Number(s.str('num', '3')) || 0, 0, 23) * 60 + K.clamp(Number(s.str('num2', '25')) || 0, 0, 59)) * 60
    const u = s.still ? 1 : ease.out3(seg(t, 0.3, 1.5))
    c.save()
    c.globalAlpha *= e
    c.translate(0, (1 - e) * 16)
    card(s, -108, -70, 216, 140, 18)
    head(s, 'STUDY TIME', s.str('text', '今日学习时长'), -90, -46, col)
    text(s, clock(total * u, true), -90, -4, { size: 34, font: F.cond, weight: 700, fill: COAL, align: 'left' })
    const bars = [0.55, 0.4, 0.72, 0.6, 0.35, 0.8, 1]
    const days = ['一', '二', '三', '四', '五', '六', '日']
    bars.forEach((v, i) => {
      const x = -86 + i * 26
      const g = s.still ? 1 : ease.out3(seg(t, 0.4 + i * 0.07 + (i === 6 ? 0.5 : 0), 0.8 + i * 0.07 + (i === 6 ? 0.5 : 0)))
      const h = 42 * v * g
      rr(c, x, 52 - 42, 14, 42, 4)
      fill(c, 'rgba(59,63,69,0.06)')
      if (h > 0.5) {
        rr(c, x, 52 - h, 14, h, 4)
        fill(c, i === 6 ? shade(col, -0.2) : rgba(col, 0.55))
      }
      text(s, days[i], x + 7, 62, { size: 8, font: F.hei, weight: 700, fill: MUTE })
    })
    c.restore()
  }
})

/** 台灯（底座中心在原点）。on 0..1 = 亮度 */
function lamp(s: S, col: string, on: number, nod: number): void {
  const c = s.c
  K.ell(c, 0, 0, 34, 8)
  drop(s, 0.35, 8, 3)
  fill(c, lg(c, -34, 0, 34, 0, shade(col, -0.25), col, shade(col, -0.3)))
  noShadow(c)
  c.save()
  c.rotate(-0.2)
  rr(c, -3, -66, 6, 66, 3)
  fill(c, shade(col, -0.2))
  c.translate(0, -66)
  K.circ(c, 0, 0, 5)
  fill(c, shade(col, -0.35))
  c.rotate(1.2 + nod)
  rr(c, -3, -52, 6, 52, 3)
  fill(c, shade(col, -0.2))
  c.translate(0, -52)
  K.circ(c, 0, 0, 5)
  fill(c, shade(col, -0.35))
  c.rotate(0.85)
  if (on > 0) {
    c.save()
    c.globalAlpha *= on * 0.85
    K.poly(c, [-14, 30, 14, 30, 70, 150, -70, 150])
    fill(c, lg(c, 0, 30, 0, 150, 'rgba(255,226,160,0.55)', 'rgba(255,226,160,0)'))
    c.restore()
  }
  c.beginPath()
  c.moveTo(-10, 0)
  c.lineTo(10, 0)
  c.lineTo(22, 32)
  c.lineTo(-22, 32)
  c.closePath()
  fill(c, lg(c, -22, 0, 22, 0, shade(col, -0.15), shade(col, 0.2), shade(col, -0.2)))
  if (on > 0) {
    c.save()
    K.glow(s, rgba('#FFE2A0', on), 12)
    K.ell(c, 0, 32, 18, 4)
    fill(c, rgba('#FFF3D0', on))
    c.restore()
  }
  c.restore()
}

add({
  id: 'pk-study-withme',
  name: 'Study With Me',
  box: [250, 190],
  at: [0.5, 0.24],
  kw: 'study with me 一起学习 自习 陪伴 学习直播 台灯 沉浸式',
  note: '台灯「咔哒」点一下头亮起来，暖光照下来、光里浮着细小的灰尘；右边衬线体「Study With Me」和「一起学习」慢慢浮现',
  params: [pText('text', '英文', 'Study With Me'), pText('text2', '中文', '一起学习'), pColor('accent', '台灯色', SAGE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', SAGE)
    const nod = s.still ? 0 : -Math.sin(seg(t, 0.35, 0.6) * PI) * 0.12
    const on = s.still ? 1 : t < 0.5 ? 0 : t < 0.56 ? 1 : t < 0.62 ? 0.2 : ease.out2(seg(t, 0.62, 0.9))
    const lx = -70
    const ly = 70
    c.save()
    c.translate(lx, ly)
    lamp(s, col, on, nod)
    c.restore()
    if (on > 0.5) {
      for (let i = 0; i < 10; i += 1) {
        const ph = s.still ? K.rnd(i, 3) : ((t * 0.15 + K.rnd(i, 3)) % 1)
        const x = lx + 40 + K.rnd(i, 4) * 60 + Math.sin(ph * 6 + i) * 6
        const y = ly - 30 - ph * 60
        c.save()
        c.globalAlpha *= Math.sin(ph * PI) * 0.8 * on
        K.circ(c, x, y, 1 + K.rnd(i, 5))
        fill(c, '#FFF3D0')
        c.restore()
      }
    }
    const te = s.still ? 1 : ease.out3(seg(t, 0.8, 1.3))
    if (te > 0) {
      c.save()
      c.globalAlpha *= te
      c.translate((1 - te) * 14, 0)
      text(s, s.str('text', 'Study With Me'), 34, -30, { size: 30, font: F.serif, weight: 700, italic: true, fill: '#FFFFFF', st: [[COAL, 6]], sh: ['rgba(0,0,0,0.3)', 8, 3], maxW: 170 })
      rr(c, -20, -6, 108, 1.6, 0.8)
      fill(c, rgba('#FFFFFF', 0.8))
      text(s, s.str('text2', '一起学习'), 34, 12, { size: 15, font: F.hei, weight: 700, fill: '#FFFFFF', st: [[COAL, 5]], sp: 6, maxW: 140 })
      c.restore()
    }
  }
})

add({
  id: 'pk-study-mindmap',
  name: '思维导图',
  box: [250, 180],
  at: [0.5, 0.28],
  kw: '思维导图 脑图 知识点 框架 梳理 结构 总结 复习',
  note: '中心主题先弹出来，四根曲线枝干依次向外长，每根长到头弹出一个小节点；节点文字都能改',
  params: [pText('text', '中心主题', '核心概念'), pText('a', '分支一', '定义'), pText('b', '分支二', '原理'), pText('c', '分支三', '应用'), pText('d', '分支四', '易错点')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const labels = [s.str('a', '定义'), s.str('b', '原理'), s.str('c', '应用'), s.str('d', '易错点')]
    const cols = [SAGE, BLUE, ROSE, '#D8B46A']
    const ends: Pt[] = [
      [-92, -52],
      [92, -52],
      [-92, 52],
      [92, 52]
    ]
    ends.forEach((p, i) => {
      const t0 = 0.35 + i * 0.18
      const u = s.still ? 1 : ease.out2(seg(t, t0, t0 + 0.4))
      if (u <= 0) return
      const sx = Math.sign(p[0])
      const pts = K.bez([sx * 30, 0], [sx * 60, 0], [p[0] - sx * 30, p[1]], [p[0] - sx * 34, p[1]], 18)
      K.trim(c, pts, u)
      stroke(c, cols[i], 3.4)
      const ne = s.still ? 1 : ease.back(seg(t, t0 + 0.3, t0 + 0.55), 2)
      if (ne <= 0) return
      c.save()
      K.scaleAt(c, p[0], p[1], Math.max(0.001, ne))
      const node = (): void => rrc(c, p[0], p[1], 68, 30, 15)
      drop(s, 0.3, 8, 3)
      node()
      fill(c, PAPER)
      noShadow(c)
      node()
      stroke(c, cols[i], 2.4)
      text(s, labels[i], p[0], p[1] + 0.5, { size: 13, font: F.hei, weight: 800, fill: COAL, maxW: 58 })
      c.restore()
    })
    const ce = s.still ? 1 : ease.back(seg(t, 0, 0.35), 2)
    c.save()
    K.scaleAt(c, 0, 0, Math.max(0.001, ce))
    const core = (): void => rrc(c, 0, 0, 92, 40, 20)
    cut(s, core, { w: 4 })
    core()
    fill(c, lg(c, 0, -20, 0, 20, '#4A4F57', COAL))
    text(s, s.str('text', '核心概念'), 0, 0.5, { size: 15, font: F.hei, weight: 800, fill: '#FFFFFF', maxW: 78 })
    c.restore()
  }
})

add({
  id: 'pk-study-flashcard',
  name: '背单词',
  box: [220, 170],
  at: [0.5, 0.26],
  kw: '背单词 单词卡 英语 词汇 记单词 闪卡 考研英语 四六级',
  note: '一叠单词卡，最上面那张一张张往左甩出去（带一点旋转），露出下一张；最后停在你设的单词上，右上角计数 3/3',
  params: [pText('text', '单词', 'serendipity'), pText('text2', '释义', 'n. 意外之喜'), pText('text3', '音标', '/ˌserənˈdɪpəti/')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const words: Array<[string, string, string]> = [
      ['ephemeral', 'adj. 短暂的', '/ɪˈfemərəl/'],
      ['resilience', 'n. 韧性', '/rɪˈzɪliəns/'],
      [s.str('text', 'serendipity'), s.str('text2', 'n. 意外之喜'), s.str('text3', '/ˌserənˈdɪpəti/')]
    ]
    const swipes = [0.75, 1.35]
    const done = s.still ? 2 : swipes.filter((x) => t >= x).length
    const e = ease.out3(s.in(0.35))
    const cols = [BLUE, ROSE, SAGE]
    const face = (k: number, dx: number, rot: number, alpha: number, depth: number): void => {
      const [w, m, ph] = words[k]
      c.save()
      c.globalAlpha *= alpha
      c.translate(dx + depth * 6, depth * 8)
      c.rotate(rot - depth * 0.03)
      card(s, -92, -58, 184, 116, 16)
      rr(c, -92, -58, 8, 116, 4)
      fill(c, cols[k])
      if (depth === 0) {
        text(s, w, 4, -18, { size: 26, font: F.serif, weight: 700, fill: COAL, maxW: 160 })
        text(s, ph, 4, 6, { size: 11, font: F.serif, weight: 400, fill: MUTE, maxW: 160 })
        K.pline(c, -60, 22, 128, 'rgba(59,63,69,0.12)', 1)
        text(s, m, 4, 38, { size: 14, font: F.hei, weight: 800, fill: shade(cols[k], -0.35), maxW: 160 })
      }
      c.restore()
    }
    c.save()
    c.globalAlpha *= e
    c.translate(0, (1 - e) * 20)
    for (let k = 2; k >= done; k -= 1) {
      const depth = k - done
      if (depth > 1) continue
      face(k, 0, 0, 1, depth)
    }
    swipes.forEach((x, k) => {
      if (s.still) return
      const u = seg(t, x, x + 0.45)
      if (u <= 0 || u >= 1) return
      face(k, -ease.in2(u) * 220, -ease.in2(u) * 0.5, 1 - ease.in2(seg(u, 0.5, 1)), 0)
    })
    text(s, `${done + 1}/3`, 82, -66, { size: 12, font: F.cond, weight: 700, fill: '#FFFFFF', st: [[COAL, 5]] })
    c.restore()
  }
})

add({
  id: 'pk-study-forgetting',
  name: '记忆曲线',
  box: [240, 170],
  at: [0.5, 0.26],
  kw: '记忆曲线 艾宾浩斯 遗忘曲线 复习 记忆 背书 方法 科学学习',
  note: '坐标图里一条锯齿状的记忆曲线从左往右画：掉下去又在每个复习点跳回 100%，而且一次比一次掉得慢；复习点逐个亮起',
  params: [pText('text', '标题', '记忆曲线'), pText('text2', '小字', '按时复习，越记越牢'), pColor('accent', '曲线色', BLUE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', BLUE)
    const e = ease.out3(s.in(0.35))
    const X0 = -90
    const X1 = 100
    const Y0 = 52
    const Y1 = -34
    const reviews = [0.12, 0.28, 0.5, 0.78]
    const pts: Pt[] = []
    let last = 0
    const yOf = (v: number): number => K.lerp(Y0, Y1, v)
    for (let i = 0; i <= 120; i += 1) {
      const x = i / 120
      const r = reviews.filter((p) => p <= x).length
      const start = r === 0 ? 0 : reviews[r - 1]
      // 每到一个复习点，记忆先竖直跳回 100%，之后衰减得一次比一次慢
      if (r !== last) {
        pts.push([K.lerp(X0, X1, x), Y1])
        last = r
      }
      const k = 3.2 / (1 + r * 1.3)
      const v = 0.25 + 0.75 * Math.exp(-(x - start) * k * 6)
      pts.push([K.lerp(X0, X1, x), yOf(v)])
    }
    const u = s.still ? 1 : ease.io2(seg(t, 0.35, 1.6))
    c.save()
    c.globalAlpha *= e
    card(s, -112, -76, 224, 152, 18)
    text(s, s.str('text', '记忆曲线'), -94, -56, { size: 15, font: F.hei, weight: 800, fill: COAL, align: 'left', maxW: 120 })
    text(s, s.str('text2', '按时复习，越记越牢'), 94, -56, { size: 9.5, font: F.hei, weight: 600, fill: MUTE, align: 'right', maxW: 100 })
    c.beginPath()
    c.moveTo(X0, Y1 - 6)
    c.lineTo(X0, Y0)
    c.lineTo(X1 + 4, Y0)
    stroke(c, 'rgba(59,63,69,0.3)', 1.4)
    c.save()
    c.setLineDash([3, 4])
    c.beginPath()
    c.moveTo(X0, Y1)
    c.lineTo(X1, Y1)
    stroke(c, 'rgba(59,63,69,0.15)', 1)
    c.restore()
    text(s, '100%', X0 - 4, Y1, { size: 7.5, font: F.cond, weight: 700, fill: MUTE, align: 'right' })
    if (u > 0) {
      K.trim(c, pts, u)
      stroke(c, col, 3)
    }
    reviews.forEach((p, i) => {
      if (u < p) return
      const x = K.lerp(X0, X1, p)
      const pu = s.still ? 1 : ease.back(c01((u - p) / 0.06), 2.4)
      c.save()
      K.scaleAt(c, x, Y1, Math.max(0.001, pu))
      K.circ(c, x, Y1, 5.5)
      fill(c, shade(col, -0.25))
      K.circ(c, x, Y1, 2.4)
      fill(c, '#FFFFFF')
      c.restore()
      text(s, `第${[1, 2, 4, 7][i]}天`, x, Y0 + 10, { size: 7.5, font: F.hei, weight: 700, fill: MUTE })
    })
    c.restore()
  }
})

add({
  id: 'pk-study-todo',
  name: '今日任务',
  box: [210, 190],
  at: [0.8, 0.3],
  kw: '今日任务 待办 清单 计划 todo 完成 打勾 效率',
  note: '极简待办卡：三条任务依次打勾、文字划掉变灰，顶部进度条跟着 0% → 100% 走满，满了亮一下',
  params: [pText('text', '标题', '今日任务'), pText('a', '任务一', '背 50 个单词'), pText('b', '任务二', '刷一套真题'), pText('c', '任务三', '整理错题')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const e = ease.out3(s.in(0.35))
    const items = [s.str('a', '背 50 个单词'), s.str('b', '刷一套真题'), s.str('c', '整理错题')]
    const at = [0.5, 0.9, 1.3]
    const done = s.still ? 3 : at.filter((x) => t >= x).length
    const prog = s.still ? 1 : K.lerp(done / 3 - (done > 0 ? 1 / 3 : 0), done / 3, ease.out3(c01((t - (at[Math.max(0, done - 1)] ?? 0)) / 0.3)))
    c.save()
    c.globalAlpha *= e
    c.translate(0, (1 - e) * 16)
    card(s, -96, -82, 192, 164, 18)
    head(s, 'TO DO', s.str('text', '今日任务'), -78, -58, BLUE)
    text(s, `${Math.round(prog * 100)}%`, 78, -54, { size: 14, font: F.cond, weight: 700, fill: COAL, align: 'right' })
    rr(c, -78, -34, 156, 6, 3)
    fill(c, 'rgba(59,63,69,0.08)')
    if (prog > 0) {
      c.save()
      if (prog >= 1 && !s.still) K.glow(s, rgba(SAGE, 0.8 * (1 - seg(t, 1.6, 2.2))), 8)
      rr(c, -78, -34, 156 * prog, 6, 3)
      fill(c, lg(c, -78, 0, 78, 0, BLUE, SAGE))
      c.restore()
    }
    items.forEach((it, i) => {
      const y = -6 + i * 30
      const u = s.still ? 1 : seg(t, at[i], at[i] + 0.25)
      const box = (): void => rrc(c, -66, y, 18, 18, 5)
      box()
      if (u > 0) {
        fill(c, SAGE)
        K.trim(c, K.checkPts(-66, y + 0.5, 12), ease.out3(u))
        stroke(c, '#FFFFFF', 2.6)
      } else stroke(c, 'rgba(59,63,69,0.35)', 1.6)
      const w = text(s, it, -50, y, { size: 13, font: F.hei, weight: 700, fill: u > 0 ? 'rgba(59,63,69,0.45)' : COAL, align: 'left', maxW: 120 })
      if (u > 0) {
        c.beginPath()
        c.moveTo(-50, y)
        c.lineTo(-50 + Math.min(120, w) * ease.out2(u), y)
        stroke(c, 'rgba(59,63,69,0.55)', 1.6)
      }
    })
    c.restore()
  }
})

add({
  id: 'pk-study-progress',
  name: '学习进度',
  box: [240, 110],
  at: [0.5, 0.82],
  kw: '进度 学习进度 进度条 完成度 课程进度 复习进度 百分比',
  note: '胖胖的胶囊进度条从 0 往前推到你设的百分比，前端一个小旗子跟着走，沿途三个里程碑依次点亮',
  params: [pText('text', '标题', '复习进度'), pText('num', '百分比', '68'), pColor('accent', '主色', SAGE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', SAGE)
    const target = c01((Number(s.str('num', '68')) || 0) / 100)
    const e = ease.out3(s.in(0.35))
    const u = s.still ? target : target * ease.io2(seg(t, 0.3, 1.5))
    const W = 200
    const x0 = -W / 2
    c.save()
    c.globalAlpha *= e
    card(s, -112, -46, 224, 92, 18)
    text(s, s.str('text', '复习进度'), -94, -22, { size: 14, font: F.hei, weight: 800, fill: COAL, align: 'left', maxW: 120 })
    text(s, `${Math.round(u * 100)}%`, 94, -22, { size: 18, font: F.cond, weight: 700, fill: shade(col, -0.3), align: 'right' })
    rr(c, x0 + 6, 8, W - 12, 16, 8)
    fill(c, 'rgba(59,63,69,0.08)')
    if (u > 0.01) {
      rr(c, x0 + 6, 8, (W - 12) * u, 16, 8)
      fill(c, lg(c, x0, 0, x0 + W, 0, shade(col, 0.2), shade(col, -0.15)))
      c.save()
      rr(c, x0 + 6, 8, (W - 12) * u, 16, 8)
      c.clip()
      c.fillStyle = 'rgba(255,255,255,0.25)'
      const off = s.still ? 0 : (t * 20) % 14
      for (let x = x0 - 20 + off; x < x0 + W; x += 14) {
        c.beginPath()
        c.moveTo(x, 24)
        c.lineTo(x + 7, 24)
        c.lineTo(x + 14, 8)
        c.lineTo(x + 7, 8)
        c.closePath()
        c.fill()
      }
      c.restore()
    }
    ;[0.25, 0.5, 0.75].forEach((m) => {
      const x = x0 + 6 + (W - 12) * m
      const lit = u >= m
      K.circ(c, x, 16, 4)
      fill(c, lit ? '#FFFFFF' : 'rgba(59,63,69,0.2)')
    })
    const fx = x0 + 6 + (W - 12) * u
    c.beginPath()
    c.moveTo(fx, 6)
    c.lineTo(fx, -10)
    stroke(c, COAL, 1.6)
    K.poly(c, [fx, -10, fx + 14, -6, fx, -2])
    fill(c, ROSE)
    c.restore()
  }
})

add({
  id: 'pk-study-reading',
  name: '今日阅读',
  box: [220, 200],
  at: [0.22, 0.3],
  kw: '阅读 读书 书 书堆 读完 今日阅读 页数 读书打卡',
  note: '四本书一本接一本落下来摞成一叠（落地一震、稍微错开），顶上一行「今日阅读」和页数从 0 滚到你设的数',
  params: [pText('text', '标题', '今日阅读'), pText('num', '页数', '86'), pText('text2', '单位', '页')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const books: Array<[number, number, number, string]> = [
      [0, 150, 26, BLUE],
      [6, 136, 22, ROSE],
      [-4, 142, 24, SAGE],
      [4, 124, 20, '#D8B46A']
    ]
    let y = 78
    books.forEach(([dx, w, h, col], i) => {
      const t0 = 0.1 + i * 0.22
      const u = s.still ? 1 : seg(t, t0, t0 + 0.3)
      y -= h
      if (u <= 0) return
      const yy = y - (1 - ease.bounce(u)) * 140
      c.save()
      c.translate(dx, yy + h / 2)
      c.rotate((i % 2 ? 1 : -1) * 0.025)
      const b = (): void => rrc(c, 0, 0, w, h, 4)
      cut(s, b, { w: 3, blur: 6, oy: 2 })
      b()
      fill(c, lg(c, 0, -h / 2, 0, h / 2, shade(col, 0.15), col, shade(col, -0.18)))
      rr(c, w / 2 - 12, -h / 2 + 3, 9, h - 6, 2)
      fill(c, lg(c, w / 2 - 12, 0, w / 2 - 3, 0, '#FFFFFF', '#ECE6DA'))
      rr(c, -w / 2 + 14, -2, w * 0.4, 4, 2)
      fill(c, 'rgba(255,255,255,0.55)')
      c.restore()
    })
    const last = 0.1 + 3 * 0.22 + 0.3
    const nu = s.still ? 1 : ease.out3(seg(t, 0.3, last + 0.3))
    const te = s.still ? 1 : ease.out3(seg(t, 0.2, 0.5))
    c.save()
    c.globalAlpha *= te
    text(s, s.str('text', '今日阅读'), 0, -62, { size: 16, font: F.hei, weight: 800, fill: '#FFFFFF', st: [[COAL, 5]], sp: 4, maxW: 150 })
    const num = K.countUp(s.str('num', '86'), nu)
    const w = text(s, num, -8, -34, { size: 32, font: F.cond, weight: 700, fill: '#FFFFFF', st: [[COAL, 6]], maxW: 110 })
    text(s, s.str('text2', '页'), -8 + w / 2 + 12, -28, { size: 13, font: F.hei, weight: 800, fill: '#FFFFFF', st: [[COAL, 4]] })
    c.restore()
  }
})

add({
  id: 'pk-study-brain',
  name: '大脑在线',
  box: [220, 190],
  at: [0.78, 0.26],
  kw: '大脑 脑子 思考 学习 记忆 烧脑 开动脑筋 神经',
  note: '灰粉色的大脑，表面的沟回线条里一颗颗光点沿着神经通路跑来跑去，整颗脑子轻轻一胀一缩；下方「大脑已上线」',
  params: [pText('text', '文字', '大脑已上线'), pColor('accent', '光点色', '#FFE08A')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', '#FFE08A')
    const e = ease.back(s.in(0.4), 1.6)
    const pulse = s.still ? 1 : 1 + Math.sin(t * TAU * 0.9) * 0.02
    const cy = -18
    c.save()
    K.scaleAt(c, 0, cy, Math.max(0.001, e) * pulse)
    const lobes: Array<[number, number, number]> = [
      [-38, -26, 30],
      [-8, -40, 32],
      [26, -34, 30],
      [46, -6, 26],
      [-50, 4, 26],
      [-20, 12, 30],
      [16, 12, 30],
      [40, 22, 18]
    ]
    const shape = (): void => {
      c.beginPath()
      for (const [x, y, r] of lobes) {
        c.moveTo(x + r, cy + y)
        c.arc(x, cy + y, r, 0, TAU)
      }
    }
    cut(s, shape, { w: 4.5 })
    shape()
    fill(c, K.rg(c, -16, cy - 26, 6, 80, '#F6D6D6', ROSE, shade(ROSE, -0.15)))
    const paths: Pt[][] = [
      K.bez([-64, cy - 4], [-40, cy - 40], [-10, cy - 10], [10, cy - 46], 20),
      K.bez([-46, cy + 26], [-20, cy - 4], [10, cy + 30], [36, cy - 2], 20),
      K.bez([-6, cy - 58], [6, cy - 20], [30, cy - 50], [60, cy - 14], 20),
      K.bez([-30, cy - 28], [-26, cy + 4], [0, cy - 4], [6, cy + 34], 20)
    ]
    for (const p of paths) {
      K.trim(c, p, 1)
      stroke(c, rgba(shade(ROSE, -0.45), 0.55), 2.4)
    }
    paths.forEach((p, i) => {
      for (let k = 0; k < 2; k += 1) {
        const ph = s.still ? 0.3 + k * 0.4 : (t * (0.5 + i * 0.08) + k * 0.5 + i * 0.21) % 1
        const q = K.along(p, ph)
        c.save()
        K.glow(s, rgba(col, 0.95), 8)
        K.circ(c, q.x, q.y, 3.4)
        fill(c, '#FFFFFF')
        c.restore()
      }
    })
    c.restore()
    const te = s.still ? 1 : ease.out3(seg(t, 0.5, 0.8))
    if (te > 0) {
      c.save()
      c.globalAlpha *= te
      const pill = (): void => rrc(c, 0, 72, 128, 30, 15)
      drop(s, 0.3, 8, 3)
      pill()
      fill(c, COAL)
      noShadow(c)
      K.circ(c, -46, 72, 4)
      fill(c, '#7FD08A')
      text(s, s.str('text', '大脑已上线'), 8, 72.5, { size: 14, font: F.hei, weight: 800, fill: '#FFFFFF', maxW: 90 })
      c.restore()
    }
  }
})

add({
  id: 'pk-study-lofi',
  name: '白噪音',
  box: [220, 180],
  at: [0.78, 0.26],
  kw: '白噪音 耳机 lofi 音乐 专注 学习音乐 听歌 雨声',
  note: '头戴耳机随节拍轻轻点头，两边耳罩往外荡开一圈圈声波，中间小字「lofi · 雨声」；下方「白噪音」',
  params: [pText('text', '标题', '白噪音'), pText('text2', '小字', 'lofi · 雨声'), pColor('accent', '耳机色', BLUE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', BLUE)
    const e = ease.back(s.in(0.4), 1.6)
    const beat = s.still ? 0 : Math.max(0, Math.sin(t * TAU * 1.1)) ** 3
    const cy = -16
    for (const d of [-1, 1]) {
      for (let k = 0; k < 3; k += 1) {
        const ph = s.still ? 0.2 + k * 0.28 : ((t * 0.8 + k / 3) % 1)
        c.save()
        c.globalAlpha *= (1 - ph) * 0.8 * c01(e)
        c.beginPath()
        c.arc(d * 58, cy + 20, 24 + ph * 30, d > 0 ? -0.7 : PI - 0.7, d > 0 ? 0.7 : PI + 0.7)
        stroke(c, '#FFFFFF', 2.6)
        c.restore()
      }
    }
    c.save()
    K.scaleAt(c, 0, cy, Math.max(0.001, e))
    K.rotAt(c, 0, cy + 40, beat * 0.05)
    c.beginPath()
    c.arc(0, cy + 16, 56, PI * 1.08, PI * 1.92)
    stroke(c, COAL, 13)
    c.beginPath()
    c.arc(0, cy + 16, 56, PI * 1.1, PI * 1.9)
    stroke(c, col, 8)
    for (const d of [-1, 1]) {
      const cup = (): void => rrc(c, d * 54, cy + 30, 34, 50, 16)
      cut(s, cup, { w: 4 })
      cup()
      fill(c, lg(c, d * 54 - 17, 0, d * 54 + 17, 0, shade(col, -0.15), shade(col, 0.2), shade(col, -0.2)))
      rrc(c, d * 54 - d * 9, cy + 30, 12, 40, 6)
      fill(c, shade(col, -0.4))
    }
    rrc(c, 0, cy + 30, 64, 22, 11)
    fill(c, rgba(COAL, 0.85))
    text(s, s.str('text2', 'lofi · 雨声'), 0, cy + 30.5, { size: 10, font: F.serif, weight: 700, fill: '#FFFFFF', italic: true, maxW: 56 })
    c.restore()
    const te = s.still ? 1 : ease.out3(seg(t, 0.4, 0.7))
    if (te > 0) {
      c.save()
      c.globalAlpha *= te
      text(s, s.str('text', '白噪音'), 0, 70, { size: 24, font: F.hei, weight: 800, fill: '#FFFFFF', st: [[COAL, 6]], sp: 8, maxW: 160 })
      c.restore()
    }
  }
})

add({
  id: 'pk-study-earlybird',
  name: '早起打卡',
  box: [200, 180],
  at: [0.78, 0.2],
  kw: '早起 打卡 六点 起床 自律 晨读 早晨 闹钟',
  note: '方形时钟卡里，时间从 05:57 一分一分跳到 06:00，背景里太阳同时从地平线升起、天色变亮；下方「早起打卡」',
  params: [pText('text', '标签', '早起打卡'), pText('num', '时间', '06:00')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const e = ease.back(s.in(0.35), 1.6)
    const target = s.str('num', '06:00')
    const m = target.match(/^(\d{1,2}):(\d{2})$/)
    const total = m ? Number(m[1]) * 60 + Number(m[2]) : 360
    const u = s.still ? 1 : seg(t, 0.4, 1.3)
    const now = total - 3 + Math.floor(u * 3 + 0.0001)
    const shown = m ? `${String(Math.floor(((now % 1440) + 1440) % 1440 / 60)).padStart(2, '0')}:${String(((now % 60) + 60) % 60).padStart(2, '0')}` : target
    const rise = s.still ? 1 : ease.out3(seg(t, 0.2, 1.5))
    c.save()
    K.scaleAt(c, 0, 0, Math.max(0.001, e))
    const box = (): void => rrc(c, 0, -10, 156, 130, 24)
    cut(s, box, { w: 4.5 })
    c.save()
    box()
    c.clip()
    c.fillStyle = lg(c, 0, -75, 0, 55, K.mix('#5A6A8C', '#F2C9A8', rise), K.mix('#8A8FB0', '#F7E3C8', rise))
    c.fillRect(-80, -80, 160, 140)
    K.circ(c, 40, K.lerp(52, 4, rise), 22)
    fill(c, K.rg(c, 40, K.lerp(52, 4, rise), 2, 26, '#FFF6D8', '#FFC98A', '#F29A5A'))
    c.fillStyle = rgba(COAL, 0.35)
    c.fillRect(-80, 26, 160, 40)
    c.restore()
    text(s, shown, 0, -22, { size: 46, font: F.cond, weight: 700, fill: '#FFFFFF', sh: ['rgba(0,0,0,0.3)', 8, 2] })
    text(s, 'GOOD MORNING', 0, 10, { size: 9, font: F.serif, weight: 700, fill: 'rgba(255,255,255,0.9)', sp: 3 })
    c.restore()
    const le = s.still ? 1 : ease.back(seg(t, 1.2, 1.5), 2)
    if (le > 0) {
      c.save()
      K.scaleAt(c, 0, 72, Math.max(0.001, le))
      const pill = (): void => rrc(c, 0, 72, 108, 30, 15)
      drop(s, 0.3, 8, 3)
      pill()
      fill(c, SAGE)
      noShadow(c)
      text(s, `✓ ${s.str('text', '早起打卡')}`, 0, 72.5, { size: 14, font: F.hei, weight: 800, fill: '#FFFFFF', maxW: 92 })
      c.restore()
    }
  }
})

add({
  id: 'pk-study-target',
  name: '目标上岸',
  box: [230, 190],
  at: [0.5, 0.28],
  kw: '目标 上岸 考研 考公 命中 靶心 必中 冲刺',
  note: '一支箭从左边飞来「咚」地扎进靶心，箭尾嗡嗡抖几下，靶子也被撞得一晃；下方「目标：上岸」',
  params: [pText('text', '文字', '目标：上岸'), pColor('accent', '靶心色', ROSE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', ROSE)
    const e = ease.back(s.in(0.35), 1.6)
    const hit = 0.85
    const cx = 26
    const cy = -10
    const after = Math.max(0, t - hit)
    const wob = s.still ? 0 : t >= hit ? Math.sin(after * 60) * Math.exp(-after * 5) : 0
    c.save()
    K.scaleAt(c, cx, cy, Math.max(0.001, e))
    K.rotAt(c, cx, cy + 70, wob * 0.03)
    c.beginPath()
    c.moveTo(cx - 30, cy + 66)
    c.lineTo(cx, cy + 20)
    c.lineTo(cx + 30, cy + 66)
    stroke(c, '#8A6A4A', 5)
    const rings = [64, 50, 36, 22, 9]
    const cols = [PAPER, col, PAPER, col, shade(col, -0.25)]
    const outer = (): void => K.circ(c, cx, cy, 64)
    cut(s, outer, { w: 4.5 })
    rings.forEach((r, i) => {
      K.circ(c, cx, cy, r)
      fill(c, cols[i])
    })
    c.restore()
    const fly = s.still ? 1 : ease.in2(seg(t, 0.4, hit))
    if (fly > 0 || s.still) {
      const tipX = K.lerp(-150, cx - 2, fly)
      const tipY = K.lerp(cy - 30, cy + 2, fly) - Math.sin(fly * PI) * 16
      const ang = K.lerp(-0.25, 0.08, fly) + wob * 0.12
      c.save()
      c.translate(tipX, tipY)
      c.rotate(ang)
      drop(s, 0.3, 6, 3)
      rr(c, -96, -2, 92, 4, 2)
      fill(c, lg(c, 0, -2, 0, 2, '#C9A27A', '#8A6A4A'))
      noShadow(c)
      K.poly(c, [0, 0, -14, -7, -10, 0, -14, 7])
      fill(c, COAL)
      for (const d of [-1, 1]) {
        K.poly(c, [-80, 0, -96, d * 12, -104, d * 12, -92, 0])
        fill(c, d > 0 ? SAGE : BLUE)
      }
      c.restore()
    }
    if (!s.still) K.ring(s, cx, cy, hit, 8, 50, '#FFFFFF', 4, 0.45)
    const te = s.still ? 1 : ease.back(seg(t, hit + 0.1, hit + 0.4), 2)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 0, 80, Math.max(0.001, te))
      const pill = (): void => rrc(c, 0, 80, 140, 34, 17)
      cut(s, pill, { w: 3.5, blur: 6, oy: 2 })
      pill()
      fill(c, COAL)
      text(s, s.str('text', '目标：上岸'), 0, 80.5, { size: 16, font: F.hei, weight: 800, fill: '#FFFFFF', sp: 2, maxW: 120 })
      c.restore()
    }
  }
})

add({
  id: 'pk-study-levelup',
  name: '学力 +1',
  box: [240, 150],
  at: [0.5, 0.2],
  kw: '升级 经验 学力 进步 +1 level up 成长 变强',
  note: '游戏式经验条：「+10 EXP」一个个飘起，经验条涨满时炸开「LEVEL UP!」，等级从 Lv.7 跳到 Lv.8、经验条重新从头开始',
  params: [pText('text', '名称', '学力'), pText('num', '起始等级', '7'), pColor('accent', '经验条色', SAGE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', SAGE)
    const lv0 = Math.round(Number(s.str('num', '7')) || 7)
    const e = ease.out3(s.in(0.35))
    const up = 1.3
    const leveled = s.still || t >= up
    const fillU = s.still ? 0.2 : t < up ? K.lerp(0.55, 1, ease.in2(seg(t, 0.35, up))) : 0.2 * ease.out2(seg(t, up + 0.2, up + 0.8))
    c.save()
    c.globalAlpha *= e
    card(s, -112, -40, 224, 80, 18)
    const badge = (): void => K.circ(c, -78, 0, 24)
    badge()
    fill(c, lg(c, 0, -24, 0, 24, '#4A4F57', COAL))
    const lvPop = s.still ? 0 : Math.sin(seg(t, up, up + 0.3) * PI)
    c.save()
    K.scaleAt(c, -78, 0, 1 + lvPop * 0.25)
    text(s, 'Lv', -78, -9, { size: 8, font: F.serif, weight: 700, fill: rgba('#FFFFFF', 0.7) })
    text(s, String(leveled ? lv0 + 1 : lv0), -78, 6, { size: 19, font: F.cond, weight: 700, fill: '#FFFFFF' })
    c.restore()
    text(s, s.str('text', '学力'), -44, -12, { size: 14, font: F.hei, weight: 800, fill: COAL, align: 'left', maxW: 80 })
    text(s, `${Math.round(fillU * 100)} / 100 EXP`, 94, -12, { size: 9, font: F.cond, weight: 700, fill: MUTE, align: 'right' })
    rr(c, -44, 4, 138, 12, 6)
    fill(c, 'rgba(59,63,69,0.08)')
    rr(c, -44, 4, 138 * fillU, 12, 6)
    fill(c, lg(c, -44, 0, 94, 0, shade(col, 0.15), shade(col, -0.2)))
    c.restore()
    if (!s.still) {
      for (let k = 0; k < 4; k += 1) {
        const t0 = 0.4 + k * 0.22
        const u = seg(t, t0, t0 + 0.7)
        if (u <= 0 || u >= 1) continue
        c.save()
        c.globalAlpha *= 1 - u
        text(s, '+10 EXP', 40 + k * 10, -44 - u * 30, { size: 12, font: F.cond, weight: 700, fill: '#FFFFFF', st: [[COAL, 4]] })
        c.restore()
      }
      K.sparks(s, { n: 12, x: -78, y: 0, t0: up, dur: 0.6, r0: 26, r1: 70, size: 3, colors: ['#FFE08A', col, '#FFFFFF'], kind: 'star', seed: 31 })
    }
    if (leveled) {
      const lu = s.still ? 1 : ease.back(seg(t, up, up + 0.35), 2.4)
      c.save()
      K.scaleAt(c, 20, -56, Math.max(0.001, lu))
      text(s, 'LEVEL UP!', 20, -56, { size: 26, font: F.black, weight: 900, fill: lg(c, 0, -69, 0, -43, '#FFF6C8', '#FFC94A'), st: [[COAL, 7]], sh: ['rgba(0,0,0,0.3)', 6, 3] })
      c.restore()
    }
  }
})

add({
  id: 'pk-study-100days',
  name: '百日计划',
  box: [220, 210],
  at: [0.8, 0.3],
  kw: '百日计划 100天 打卡 坚持 挑战 day 自律 计划',
  note: '10×10 的小方格一格一格点亮到第 N 天（默认第 36 天），今天那格闪一下；上面「百日计划」和大号「Day 36」',
  params: [pText('text', '标题', '百日计划'), pText('num', '第几天', '36'), pColor('accent', '格子色', SAGE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', SAGE)
    const n = K.clamp(Math.round(Number(s.str('num', '36')) || 1), 1, 100)
    const e = ease.out3(s.in(0.35))
    const u = s.still ? 1 : ease.out2(seg(t, 0.35, 1.5))
    const lit = Math.round(n * u)
    c.save()
    c.globalAlpha *= e
    card(s, -98, -98, 196, 196, 20)
    text(s, s.str('text', '百日计划'), -80, -76, { size: 13, font: F.hei, weight: 800, fill: MUTE, align: 'left', maxW: 100 })
    text(s, `Day ${s.still ? n : Math.max(1, lit)}`, -80, -52, { size: 26, font: F.serif, weight: 700, fill: COAL, align: 'left', italic: true })
    text(s, '/100', 78, -52, { size: 12, font: F.cond, weight: 700, fill: MUTE, align: 'right' })
    const S0 = 14
    const gap = 2.6
    const gx = -((S0 + gap) * 10 - gap) / 2
    const gy = -30
    for (let i = 0; i < 100; i += 1) {
      const x = gx + (i % 10) * (S0 + gap)
      const y = gy + Math.floor(i / 10) * (S0 + gap)
      const on = i < lit
      const today = i === n - 1 && lit >= n
      rr(c, x, y, S0, S0, 3.4)
      fill(c, on ? (today ? shade(col, -0.3) : rgba(col, 0.35 + 0.5 * (i / Math.max(1, n)))) : 'rgba(59,63,69,0.07)')
      if (today && !s.still) {
        const p = Math.abs(Math.sin(t * TAU * 0.8))
        c.save()
        K.glow(s, rgba(col, 0.8 * p), 8)
        rr(c, x - 1.5, y - 1.5, S0 + 3, S0 + 3, 4)
        stroke(c, rgba('#FFFFFF', 0.6 + 0.4 * p), 1.6)
        c.restore()
      }
    }
    c.restore()
  }
})

add({
  id: 'pk-study-penspin',
  name: '转笔中',
  box: [210, 170],
  at: [0.78, 0.26],
  kw: '转笔 发呆 走神 摸鱼 拖延 学不进去 学习中 假装学习',
  note: '一支笔绕着中心飞快地打转，带出两道残影弧线，偶尔掉速晃一下又转起来；旁边「转笔中…（假装在学习）」',
  params: [pText('text', '文字', '转笔中…'), pText('text2', '小字', '（假装在学习）'), pColor('accent', '笔杆色', BLUE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', BLUE)
    const e = ease.back(s.in(0.35), 1.8)
    const cx = -46
    const ang = s.still ? -0.6 : t * TAU * 1.8 + Math.sin(t * 2.3) * 0.6
    c.save()
    K.scaleAt(c, cx, 0, Math.max(0.001, e))
    if (!s.still) {
      for (let k = 1; k <= 3; k += 1) {
        c.save()
        c.globalAlpha *= 0.18 * (4 - k)
        c.beginPath()
        c.arc(cx, 0, 46, ang - k * 0.35, ang - (k - 1) * 0.35)
        stroke(c, '#FFFFFF', 6)
        c.beginPath()
        c.arc(cx, 0, 46, ang + PI - k * 0.35, ang + PI - (k - 1) * 0.35)
        stroke(c, '#FFFFFF', 6)
        c.restore()
      }
    }
    c.save()
    c.translate(cx, 0)
    c.rotate(ang)
    drop(s, 0.35, 6, 4)
    rr(c, -46, -5, 76, 10, 5)
    fill(c, lg(c, 0, -5, 0, 5, shade(col, 0.3), col, shade(col, -0.25)))
    noShadow(c)
    K.poly(c, [30, -5, 46, 0, 30, 5])
    fill(c, '#E9DCC8')
    K.poly(c, [41, -1.6, 46, 0, 41, 1.6])
    fill(c, COAL)
    rr(c, -46, -5, 10, 10, 3)
    fill(c, COAL)
    rr(c, -32, -7, 22, 3, 1.5)
    fill(c, K.chrome(c, -7, -4))
    c.restore()
    K.circ(c, cx, 0, 3)
    fill(c, '#FFFFFF')
    c.restore()
    const te = s.still ? 1 : ease.out3(seg(t, 0.4, 0.7))
    if (te > 0) {
      c.save()
      c.globalAlpha *= te
      text(s, s.str('text', '转笔中…'), 46, -10, { size: 22, font: F.hei, weight: 800, fill: '#FFFFFF', st: [[COAL, 6]], maxW: 110 })
      text(s, s.str('text2', '（假装在学习）'), 46, 16, { size: 11, font: F.hei, weight: 700, fill: OAT, st: [[COAL, 4]], maxW: 110 })
      c.restore()
    }
  }
})

add({
  id: 'pk-study-juan',
  name: '卷起来',
  box: [220, 200],
  at: [0.5, 0.28],
  kw: '卷 内卷 卷起来 努力 拼 学霸 卷王 奋斗',
  note: '一张写满字的试卷从下往上「卷」成一个纸筒，纸筒越卷越粗，卷完蹦一下；旁边大字「卷起来！」——字面意思的卷',
  params: [pText('text', '文字', '卷起来！'), pColor('accent', '文字色', ROSE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', ROSE)
    const W = 110
    const H = 140
    const x0 = -84
    const top = -76
    // 卷到七成就停：留一截写满字的卷子，一眼看得出是「卷」
    const u = (s.still ? 1 : ease.io2(seg(t, 0.35, 1.3))) * 0.7
    const front = top + H - (H - 8) * u
    const R = 6 + 9 * u
    const e = ease.out3(s.in(0.3))
    const hop = s.still ? 0 : Math.sin(seg(t, 1.3, 1.6) * PI) * 10
    c.save()
    c.globalAlpha *= e
    c.translate(0, -hop)
    if (front - top > 2) {
      c.save()
      drop(s, 0.3, 10, 4)
      rr(c, x0, top, W, front - top, 3)
      fill(c, lg(c, 0, top, 0, front, '#FFFFFF', PAPER))
      noShadow(c)
      c.restore()
      c.save()
      c.beginPath()
      c.rect(x0, top, W, front - top)
      c.clip()
      text(s, '模拟试卷', x0 + W / 2, top + 14, { size: 11, font: F.hei, weight: 800, fill: COAL })
      for (let i = 0; i < 9; i += 1) K.pline(c, x0 + 10, top + 30 + i * 12, (W - 20) * (i % 3 === 2 ? 0.6 : 0.95), 'rgba(59,63,69,0.2)', 2.6)
      c.restore()
    }
    const cyl = (): void => rr(c, x0 - 3, front - R, W + 6, R * 2, R)
    drop(s, 0.35, 8, 4)
    cyl()
    fill(c, lg(c, 0, front - R, 0, front + R, '#FFFFFF', '#E9E3D6', '#C9C0AE'))
    noShadow(c)
    for (let k = 0; k < 3; k += 1) {
      K.ell(c, x0 - 3 + R * 0.4, front, R * 0.35 * (1 - k * 0.28), R * (1 - k * 0.28))
      stroke(c, 'rgba(59,63,69,0.25)', 1)
    }
    c.restore()
    const te = s.still ? 1 : ease.back(seg(t, 1.2, 1.5), 2.4)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 52, -10, Math.max(0.001, te))
      K.chars(s, s.str('text', '卷起来！'), 52, -10, { size: 30, font: F.hei, weight: 900, fill: '#FFFFFF', st: [[COAL, 9], [col, 5]], sh: ['rgba(0,0,0,0.3)', 6, 3], maxW: 120 }, (i) => ({ r: (i % 2 ? 1 : -1) * 0.08, y: i % 2 ? 3 : -3 }))
      c.restore()
    }
  }
})

add({
  id: 'pk-study-tabs',
  name: '重点标签',
  box: [220, 190],
  at: [0.78, 0.3],
  kw: '书签 标签 索引贴 重点 易错 复习 便利贴 标记',
  note: '一本合着的书，右边一张接一张抽出三枚彩色索引贴「重点 / 易错 / 复习」，每枚抽出来都弹一下',
  params: [pText('a', '标签一', '重点'), pText('b', '标签二', '易错'), pText('c', '标签三', '复习'), pText('text', '书名', '知识手册')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const e = ease.out3(s.in(0.35))
    const labels = [s.str('a', '重点'), s.str('b', '易错'), s.str('c', '复习')]
    const cols = [ROSE, '#D8B46A', SAGE]
    const BW = 124
    const BH = 160
    const bx = -76
    c.save()
    c.globalAlpha *= e
    c.translate(0, (1 - e) * 20)
    labels.forEach((lb, i) => {
      const u = s.still ? 1 : ease.back(seg(t, 0.4 + i * 0.2, 0.7 + i * 0.2), 1.8)
      if (u <= 0) return
      const y = -50 + i * 40
      const out = 46 * u
      c.save()
      const tab = (): void => rr(c, bx + BW - 20, y - 15, 20 + out, 30, 6)
      drop(s, 0.3, 6, 2)
      tab()
      fill(c, lg(c, 0, y - 15, 0, y + 15, shade(cols[i], 0.25), cols[i]))
      noShadow(c)
      text(s, lb, bx + BW + out / 2 - 2, y + 0.5, { size: 13, font: F.hei, weight: 800, fill: '#FFFFFF', maxW: 40, alpha: c01(u * 2) })
      c.restore()
    })
    const cover = (): void => rr(c, bx, -BH / 2, BW, BH, 8)
    drop(s, 0.4, 14, 6)
    cover()
    fill(c, lg(c, bx, -BH / 2, bx + BW, BH / 2, '#5C6B78', '#46525E'))
    noShadow(c)
    rr(c, bx, -BH / 2, 14, BH, 6)
    fill(c, lg(c, bx, 0, bx + 14, 0, '#38424C', '#525E6A'))
    rr(c, bx + 26, -BH / 2 + 22, BW - 40, 50, 4)
    stroke(c, rgba(OAT, 0.7), 1.4)
    text(s, s.str('text', '知识手册'), bx + 26 + (BW - 40) / 2, -BH / 2 + 47, { size: 15, font: F.song, weight: 900, fill: OAT, sp: 3, maxW: BW - 50 })
    c.restore()
  }
})

add({
  id: 'pk-study-ereader',
  name: '阅读中',
  box: [180, 220],
  at: [0.8, 0.3],
  kw: '阅读器 电子书 kindle 看书 读书 翻页 阅读 页码',
  note: '电子阅读器一页一页往左翻（翻过去的那页带一道阴影），页码 42 → 43 → 44 往上跳，底部阅读进度条跟着变长',
  params: [pText('text', '书名', '人间词话'), pText('num', '起始页码', '42')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const e = ease.out3(s.in(0.35))
    const p0 = Math.round(Number(s.str('num', '42')) || 1)
    const turns = [0.7, 1.4]
    const done = s.still ? 2 : turns.filter((x) => t >= x + 0.3).length
    const W = 130
    const H = 180
    const page = (n: number, dx: number, dim: number): void => {
      c.save()
      c.translate(dx, 0)
      rr(c, -W / 2 + 10, -H / 2 + 12, W - 20, H - 40, 3)
      fill(c, '#F3EFE6')
      text(s, s.str('text', '人间词话'), 0, -H / 2 + 26, { size: 9, font: F.song, weight: 800, fill: MUTE })
      for (let i = 0; i < 9; i += 1) K.pline(c, -W / 2 + 20, -H / 2 + 44 + i * 12, (W - 40) * (i === 8 ? 0.5 : 0.96 - K.rnd(i + n, 3) * 0.12), 'rgba(59,63,69,0.3)', 2.4)
      text(s, String(n), 0, H / 2 - 38, { size: 9, font: F.serif, weight: 700, fill: MUTE })
      if (dim > 0) {
        rr(c, -W / 2 + 10, -H / 2 + 12, W - 20, H - 40, 3)
        fill(c, `rgba(0,0,0,${dim})`)
      }
      c.restore()
    }
    c.save()
    c.globalAlpha *= e
    c.translate(0, (1 - e) * 20)
    const dev = (): void => rr(c, -W / 2, -H / 2, W, H, 16)
    cut(s, dev, { w: 4 })
    dev()
    fill(c, lg(c, -W / 2, 0, W / 2, 0, '#3A3E46', '#2A2D33'))
    c.save()
    rr(c, -W / 2 + 10, -H / 2 + 12, W - 20, H - 40, 3)
    c.clip()
    page(p0 + done, 0, 0)
    turns.forEach((x, k) => {
      if (s.still) return
      const u = ease.io2(seg(t, x, x + 0.3))
      if (u <= 0 || u >= 1) return
      page(p0 + k, -u * (W - 10), u * 0.15)
      const ex = -u * (W - 10) + W / 2 - 10
      c.fillStyle = lg(c, ex, 0, ex + 16, 0, 'rgba(0,0,0,0.25)', 'rgba(0,0,0,0)')
      c.fillRect(ex, -H / 2, 16, H)
    })
    c.restore()
    const prog = c01((p0 + done) / 300)
    rr(c, -W / 2 + 18, H / 2 - 18, W - 36, 3, 1.5)
    fill(c, 'rgba(255,255,255,0.15)')
    rr(c, -W / 2 + 18, H / 2 - 18, (W - 36) * prog, 3, 1.5)
    fill(c, SAGE)
    c.restore()
  }
})

add({
  id: 'pk-study-dnd',
  name: '专注模式',
  // 缩略图取第三条消息飞过来的那一刻（默认时刻它正在弹飞淡出，看着像一根灰条）
  thumbAt: 1.9,
  box: [230, 250],
  at: [0.78, 0.28],
  kw: '专注模式 勿扰 屏蔽 手机 免打扰 戒手机 静音 自律',
  note: '手机屏幕上月亮开关「啪」地打开，紧接着几条消息从旁边飞过来，撞到屏幕前的护盾就被弹开消失；底部「专注模式已开启」',
  params: [pText('text', '文字', '专注模式已开启'), pColor('accent', '主色', BLUE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', BLUE)
    const e = ease.back(s.in(0.35), 1.6)
    const on = s.still || t >= 0.6
    const ku = s.still ? 1 : ease.back(seg(t, 0.45, 0.7), 2)
    c.save()
    K.scaleAt(c, 0, 0, Math.max(0.001, e))
    const ph = (): void => rr(c, -56, -96, 112, 186, 18)
    cut(s, ph, { w: 4 })
    ph()
    fill(c, '#202329')
    rr(c, -50, -90, 100, 174, 13)
    fill(c, lg(c, 0, -90, 0, 84, on ? '#4A4E78' : '#3A3F48', on ? '#2A2D4A' : '#2A2D33'))
    rrc(c, 0, -82, 30, 7, 3.5)
    fill(c, '#0E0F12')
    const tg = (): void => rrc(c, 0, -20, 70, 36, 18)
    tg()
    fill(c, on ? col : 'rgba(255,255,255,0.2)')
    const kx = K.lerp(-17, 17, K.clamp(ku, 0, 1.1))
    K.circ(c, kx, -20, 14)
    fill(c, '#FFFFFF')
    c.save()
    c.translate(kx, -20)
    c.beginPath()
    c.arc(0, 0, 8, 0, TAU)
    c.moveTo(4 + 7, -3)
    c.arc(4, -3, 7, 0, TAU, true)
    fill(c, on ? col : '#9AA1AC')
    c.restore()
    text(s, '勿扰', 0, 12, { size: 12, font: F.hei, weight: 800, fill: 'rgba(255,255,255,0.85)' })
    c.restore()
    if (on) {
      c.save()
      c.globalAlpha *= 0.5
      c.beginPath()
      c.arc(0, -10, 84, -PI * 0.25, PI * 0.25)
      stroke(c, rgba(col, 0.9), 3)
      c.restore()
      for (let k = 0; k < 3; k += 1) {
        const t0 = 0.8 + k * 0.45
        const u = s.still ? -1 : seg(t, t0, t0 + 0.55)
        if (u <= 0 || u >= 1) continue
        const inU = c01(u / 0.45)
        const bounce = c01((u - 0.45) / 0.55)
        const x = K.lerp(150, 86, ease.out2(inU)) + bounce * 50
        const y = -40 + k * 34 - bounce * 30
        c.save()
        c.globalAlpha *= 1 - bounce
        c.translate(x, y)
        c.rotate(bounce * 0.6)
        rrc(c, 0, 0, 64, 22, 8)
        fill(c, 'rgba(255,255,255,0.92)')
        K.circ(c, -22, 0, 6)
        fill(c, ['#FF6B6B', '#4FD1FF', '#7FD08A'][k])
        K.pline(c, -12, 0, 32, 'rgba(59,63,69,0.35)', 3)
        c.restore()
      }
    }
    const te = s.still ? 1 : ease.out3(seg(t, 0.7, 1.0))
    if (te > 0) {
      c.save()
      c.globalAlpha *= te
      const pill = (): void => rrc(c, 0, 108, 150, 28, 14)
      drop(s, 0.3, 8, 3)
      pill()
      fill(c, PAPER)
      noShadow(c)
      text(s, s.str('text', '专注模式已开启'), 0, 108.5, { size: 13, font: F.hei, weight: 800, fill: COAL, maxW: 136 })
      c.restore()
    }
  }
})

add({
  id: 'pk-study-solve',
  name: '解题中',
  box: [230, 170],
  at: [0.5, 0.26],
  kw: '解题 算式 方程 草稿 数学 计算 推导 做题',
  note: '草稿纸上一笔一笔手写出方程「2x+6=10」，下一行写出答案「x=2」，最后用笔圈住答案、旁边打个勾',
  params: [pText('num', '题目', '2x+6=10'), pText('num2', '答案', 'x=2'), pColor('accent', '笔迹色', '#3C5A8A')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const ink = s.col('accent', '#3C5A8A')
    const e = ease.out3(s.in(0.3))
    const q = K.handDigits(s.str('num', '2x+6=10'), 0, -24, 34)
    const a = K.handDigits(s.str('num2', 'x=2'), 0, 28, 38)
    const u1 = s.still ? 1 : ease.io2(seg(t, 0.3, 1.1))
    const u2 = s.still ? 1 : ease.io2(seg(t, 1.15, 1.6))
    const u3 = s.still ? 1 : ease.out2(seg(t, 1.6, 1.95))
    c.save()
    c.globalAlpha *= e
    card(s, -106, -74, 212, 148, 10, '#FBF8F1')
    c.save()
    rr(c, -106, -74, 212, 148, 10)
    c.clip()
    c.strokeStyle = 'rgba(141,169,196,0.25)'
    c.lineWidth = 1
    c.beginPath()
    for (let x = -100; x < 106; x += 14) {
      c.moveTo(x, -74)
      c.lineTo(x, 74)
    }
    for (let y = -70; y < 74; y += 14) {
      c.moveTo(-106, y)
      c.lineTo(106, y)
    }
    c.stroke()
    c.restore()
    if (u1 > 0) {
      K.strokeSeq(c, q.strokes, u1)
      stroke(c, ink, 3.6)
    }
    if (u2 > 0) {
      K.strokeSeq(c, a.strokes, u2)
      stroke(c, ink, 4.2)
    }
    if (u3 > 0) {
      const ringPts = K.scribbleRing(0, 28, a.w / 2 + 16, 26, 7)
      K.trim(c, ringPts, u3)
      stroke(c, '#D9534F', 3)
      if (u3 >= 1) {
        const ck = K.checkPts(a.w / 2 + 36, 26, 22)
        c.beginPath()
        c.moveTo(...ck[0])
        c.lineTo(...ck[1])
        c.lineTo(...ck[2])
        stroke(c, '#D9534F', 3.4)
      }
    }
    c.restore()
  }
})

add({
  id: 'pk-study-streak',
  name: '连续学习',
  box: [180, 200],
  at: [0.8, 0.26],
  kw: '连续 连胜 坚持 火焰 打卡 天数 streak 不断更',
  note: '一团小火苗不停地窜动（三层火焰各自跳），火苗下方的天数从 0 滚到 15；底下「连续学习 15 天」',
  params: [pText('num', '天数', '15'), pText('text', '文字', '连续学习'), pColor('accent', '火焰色', '#E8946A')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', '#E8946A')
    const e = ease.back(s.in(0.4), 1.8)
    const tt = s.still ? 0.4 : t
    const cy = -24
    c.save()
    K.scaleAt(c, 0, cy + 40, Math.max(0.001, e))
    const flame = (k: number, hh: number, ww: number, paint: string | CanvasGradient): void => {
      const fl = 1 + Math.sin(tt * (8 + k * 3) + k) * 0.08
      const sway = Math.sin(tt * (5 + k) + k * 2) * 6
      c.beginPath()
      c.moveTo(0, cy + 44)
      c.bezierCurveTo(-ww * 1.2, cy + 40, -ww, cy + 4, -ww * 0.3 + sway * 0.3, cy - hh * 0.4 * fl)
      c.quadraticCurveTo(sway, cy - hh * fl, sway * 0.6, cy - hh * 1.05 * fl)
      c.quadraticCurveTo(ww * 0.4 + sway * 0.4, cy - hh * 0.5 * fl, ww, cy + 4)
      c.bezierCurveTo(ww * 1.1, cy + 36, ww * 0.6, cy + 44, 0, cy + 44)
      c.closePath()
      fill(c, paint)
    }
    c.save()
    K.glow(s, rgba(col, 0.7), 18)
    flame(0, 64, 44, lg(c, 0, cy - 64, 0, cy + 44, shade(col, 0.2), col, shade(col, -0.2)))
    c.restore()
    flame(1, 46, 30, lg(c, 0, cy - 46, 0, cy + 44, '#F7C89A', '#F0A878'))
    flame(2, 26, 17, '#FFF1D6')
    const nu = s.still ? 1 : ease.out3(seg(t, 0.4, 1.4))
    text(s, K.countUp(s.str('num', '15'), nu), 0, cy + 26, { size: 30, font: F.cond, weight: 700, fill: COAL })
    c.restore()
    const te = s.still ? 1 : ease.out3(seg(t, 0.6, 0.9))
    if (te > 0) {
      c.save()
      c.globalAlpha *= te
      text(s, `${s.str('text', '连续学习')} ${s.str('num', '15')} 天`, 0, 70, { size: 17, font: F.hei, weight: 800, fill: '#FFFFFF', st: [[COAL, 5]], maxW: 160 })
      c.restore()
    }
  }
})

add({
  id: 'pk-study-breathe',
  name: '休息一下',
  box: [200, 200],
  at: [0.5, 0.3],
  kw: '休息 呼吸 放松 冥想 深呼吸 解压 课间 调整',
  note: '三层柔和的同心圆跟着呼吸节奏慢慢胀大、缩回，中间的字在「吸气」「呼气」之间切换；下方「休息一下」',
  params: [pText('text', '标题', '休息一下'), pText('a', '吸气', '吸气'), pText('b', '呼气', '呼气'), pColor('accent', '颜色', SAGE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', SAGE)
    const e = ease.out3(s.in(0.4))
    const P = 4
    const ph = s.still ? 0.25 : ((t + 0.2) / P) % 1
    const br = s.still ? 1 : ease.sine(ph < 0.5 ? ph * 2 : 2 - ph * 2)
    const inhale = ph < 0.5
    const cy = -12
    c.save()
    c.globalAlpha *= e
    for (let k = 2; k >= 0; k -= 1) {
      const r = (40 + k * 16) * (0.78 + 0.22 * br)
      K.circ(c, 0, cy, r)
      fill(c, rgba(col, 0.18 + (2 - k) * 0.16))
    }
    K.circ(c, 0, cy, 36 * (0.85 + 0.15 * br))
    fill(c, K.rg(c, -8, cy - 10, 2, 40, shade(col, 0.45), col))
    text(s, inhale ? s.str('a', '吸气') : s.str('b', '呼气'), 0, cy + 1, { size: 18, font: F.hei, weight: 800, fill: '#FFFFFF', sp: 4 })
    c.restore()
    const te = s.still ? 1 : ease.out3(seg(t, 0.4, 0.8))
    if (te > 0) {
      c.save()
      c.globalAlpha *= te
      text(s, s.str('text', '休息一下'), 0, 84, { size: 18, font: F.hei, weight: 800, fill: '#FFFFFF', st: [[COAL, 5]], sp: 6, maxW: 160 })
      c.restore()
    }
  }
})

add({
  id: 'pk-study-eyecare',
  name: '护眼提醒',
  box: [220, 170],
  at: [0.5, 0.22],
  kw: '护眼 眼睛 休息 远眺 20-20-20 视力 眼保健操 屏幕',
  note: '一只大眼睛眨一下、眼珠往远处看过去又转回来，旁边小卡片写着「20 分钟 · 看 20 英尺外 · 20 秒」；顶上「护眼提醒」',
  params: [pText('text', '标题', '护眼提醒'), pText('text2', '说明', '每 20 分钟远眺 20 秒'), pColor('accent', '眼珠色', BLUE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', BLUE)
    const e = ease.back(s.in(0.35), 1.6)
    const blink = s.still ? 0 : Math.max(Math.exp(-Math.pow((t - 0.7) / 0.06, 2)), Math.exp(-Math.pow((t - 2.65) / 0.06, 2)))
    const look = s.still ? 0 : K.keys(t, [[0.9, 0], [1.2, 1], [1.8, 1], [2.1, 0]])
    const ex = -52
    const ey = 6
    c.save()
    K.scaleAt(c, ex, ey, Math.max(0.001, e))
    const eye = (): void => {
      c.beginPath()
      c.moveTo(ex - 50, ey)
      c.quadraticCurveTo(ex, ey - 46 * (1 - blink), ex + 50, ey)
      c.quadraticCurveTo(ex, ey + 46 * (1 - blink), ex - 50, ey)
      c.closePath()
    }
    cut(s, eye, { w: 4 })
    eye()
    fill(c, '#FFFFFF')
    c.save()
    eye()
    c.clip()
    const px = ex + look * 18
    const py = ey - look * 8
    K.circ(c, px, py, 20)
    fill(c, K.rg(c, px - 4, py - 4, 2, 22, shade(col, 0.3), col, shade(col, -0.35)))
    K.circ(c, px, py, 9)
    fill(c, COAL)
    K.circ(c, px - 6, py - 7, 4.5)
    fill(c, '#FFFFFF')
    c.restore()
    eye()
    stroke(c, COAL, 2.4)
    for (let i = 0; i < 5; i += 1) {
      const a = -PI * 0.8 + i * (PI * 0.6) / 4
      const r0 = 46 * (1 - blink) + 6
      c.beginPath()
      c.moveTo(ex + Math.cos(a) * 44, ey + Math.sin(a) * r0 * 0.95)
      c.lineTo(ex + Math.cos(a) * 52, ey + Math.sin(a) * (r0 + 6))
      stroke(c, COAL, 2.4)
    }
    c.restore()
    const ce = s.still ? 1 : ease.out3(seg(t, 0.5, 0.85))
    if (ce > 0) {
      c.save()
      c.globalAlpha *= ce
      c.translate((1 - ce) * 20, 0)
      card(s, 14, -24, 96, 62, 12)
      text(s, '20·20·20', 62, -6, { size: 16, font: F.cond, weight: 700, fill: shade(col, -0.25) })
      text(s, s.str('text2', '每 20 分钟远眺 20 秒'), 62, 16, { size: 8.5, font: F.hei, weight: 700, fill: MUTE, maxW: 86 })
      c.restore()
    }
    const te = s.still ? 1 : ease.out3(seg(t, 0.2, 0.5))
    if (te > 0) {
      c.save()
      c.globalAlpha *= te
      text(s, s.str('text', '护眼提醒'), 0, -66, { size: 18, font: F.hei, weight: 800, fill: '#FFFFFF', st: [[COAL, 5]], sp: 4, maxW: 160 })
      c.restore()
    }
  }
})

// ── 静态 ─────────────────────────────────────────────────────────────

add({
  id: 'pk-study-label',
  name: '学习中',
  still: true,
  box: [190, 70],
  at: [0.2, 0.1],
  kw: '学习中 studying 状态 角标 自习中 直播 标签',
  note: '极简状态角标：鼠尾草绿圆点 + 「STUDYING · 学习中」，放在画面角落当状态提示',
  params: [pText('text', '中文', '学习中'), pText('text2', '英文', 'STUDYING'), pColor('accent', '圆点色', SAGE)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', SAGE)
    const pill = (): void => rrc(c, 0, 0, 176, 48, 24)
    drop(s, 0.35, 12, 5)
    pill()
    fill(c, rgba(PAPER, 0.95))
    noShadow(c)
    pill()
    stroke(c, 'rgba(59,63,69,0.12)', 1.2)
    K.circ(c, -64, 0, 9)
    fill(c, rgba(col, 0.3))
    K.circ(c, -64, 0, 5)
    fill(c, col)
    text(s, s.str('text2', 'STUDYING'), -48, -7, { size: 8.5, font: F.serif, weight: 700, fill: MUTE, align: 'left', sp: 2 })
    text(s, s.str('text', '学习中'), -48, 9, { size: 15, font: F.hei, weight: 800, fill: COAL, align: 'left', sp: 2, maxW: 110 })
  }
})

add({
  id: 'pk-study-goal',
  name: '今日目标',
  still: true,
  box: [190, 160],
  at: [0.78, 0.28],
  kw: '目标 今日目标 计划 flag 打卡 自律 任务',
  note: '燕麦色卡片：小旗图标 +「今日目标」，下面三行目标文字带圆点序号，都能改',
  params: [pText('text', '标题', '今日目标'), pText('a', '第一条', '完成两章网课'), pText('b', '第二条', '背完一个单元'), pText('c', '第三条', '十一点前睡觉')],
  draw: (s) => {
    const c = s.c
    card(s, -90, -72, 180, 144, 18, '#F3ECDF')
    c.beginPath()
    c.moveTo(-70, -38)
    c.lineTo(-70, -62)
    stroke(c, COAL, 2)
    K.poly(c, [-70, -62, -54, -56, -70, -50])
    fill(c, ROSE)
    text(s, s.str('text', '今日目标'), -46, -50, { size: 16, font: F.hei, weight: 800, fill: COAL, align: 'left', maxW: 120 })
    K.pline(c, -72, -30, 144, 'rgba(59,63,69,0.12)', 1)
      ;[s.str('a', '完成两章网课'), s.str('b', '背完一个单元'), s.str('c', '十一点前睡觉')].forEach((row, i) => {
        const y = -10 + i * 26
        K.circ(c, -64, y, 9)
        fill(c, [SAGE, BLUE, ROSE][i])
        text(s, String(i + 1), -64, y + 0.5, { size: 10, font: F.cond, weight: 700, fill: '#FFFFFF' })
        text(s, row, -48, y, { size: 13, font: F.hei, weight: 700, fill: COAL, align: 'left', maxW: 124 })
      })
  }
})

add({
  id: 'pk-study-planner',
  name: '周计划表',
  still: true,
  box: [240, 160],
  at: [0.5, 0.3],
  kw: '周计划 计划表 日程 安排 一周 课表 学习计划 时间管理',
  note: '一周七列的计划表，每天两三块莫兰迪色的时间块（数学 / 英语 / 阅读 / 运动），今天那一列加深',
  params: [pText('text', '标题', '本周学习计划')],
  draw: (s) => {
    const c = s.c
    card(s, -114, -74, 228, 148, 16)
    text(s, s.str('text', '本周学习计划'), -96, -54, { size: 14, font: F.hei, weight: 800, fill: COAL, align: 'left', maxW: 160 })
    const days = ['一', '二', '三', '四', '五', '六', '日']
    const blocks: Array<Array<[number, number, number]>> = [
      [[0, 2, 0], [3, 2, 1]],
      [[1, 2, 1], [4, 2, 2]],
      [[0, 3, 0], [4, 1, 3]],
      [[1, 2, 2], [3, 2, 0]],
      [[0, 2, 1], [2, 2, 3]],
      [[1, 3, 2]],
      [[2, 2, 3]]
    ]
    const cols = [BLUE, SAGE, ROSE, '#D8B46A']
    const names = ['数学', '英语', '阅读', '运动']
    days.forEach((d, i) => {
      const x = -96 + i * 28
      text(s, d, x + 12, -32, { size: 9, font: F.hei, weight: 800, fill: i === 2 ? COAL : MUTE })
      rr(c, x, -24, 24, 88, 5)
      fill(c, i === 2 ? 'rgba(59,63,69,0.08)' : 'rgba(59,63,69,0.03)')
      for (const [y0, h, k] of blocks[i]) {
        rr(c, x + 1.5, -22 + y0 * 14.5, 21, h * 14.5 - 3, 4)
        fill(c, rgba(cols[k], i === 2 ? 0.95 : 0.6))
      }
    })
    names.forEach((n, k) => {
      K.circ(c, 104, -22 + k * 16, 3.4)
      fill(c, cols[k])
      text(s, n, 98, -22 + k * 16, { size: 7.5, font: F.hei, weight: 700, fill: MUTE, align: 'right' })
    })
  }
})

add({
  id: 'pk-study-focusbadge',
  name: '专注徽章',
  still: true,
  box: [160, 160],
  at: [0.82, 0.16],
  kw: '专注 徽章 focus 静心 沉浸 学习 认真',
  note: '圆形徽章：外环衬线小字「STAY FOCUSED」，中间一片叶子和「专注」两个字，配色低饱和',
  params: [pText('text', '中文', '专注'), pText('text2', '外环', 'STAY FOCUSED · KEEP GOING')],
  draw: (s) => {
    const c = s.c
    const disc = (): void => K.circ(c, 0, 0, 72)
    cut(s, disc, { w: 4.5 })
    disc()
    fill(c, K.rg(c, -20, -20, 6, 76, '#B8C7A8', SAGE, shade(SAGE, -0.2)))
    K.circ(c, 0, 0, 50)
    fill(c, PAPER)
    K.circ(c, 0, 0, 62)
    stroke(c, rgba(PAPER, 0.7), 1.2)
    K.arcText(s, s.str('text2', 'STAY FOCUSED · KEEP GOING'), 0, 0, 61, -PI / 2, { size: 8.5, font: F.serif, weight: 700, fill: '#FFFFFF' }, 1.25)
    c.save()
    c.translate(0, -16)
    c.rotate(-0.4)
    c.beginPath()
    c.moveTo(0, 14)
    c.quadraticCurveTo(-16, -2, 0, -18)
    c.quadraticCurveTo(16, -2, 0, 14)
    fill(c, lg(c, 0, -18, 0, 14, '#A9BC94', '#7E9A6A'))
    c.beginPath()
    c.moveTo(0, 14)
    c.lineTo(0, -14)
    stroke(c, rgba(PAPER, 0.8), 1.2)
    c.restore()
    text(s, s.str('text', '专注'), 0, 16, { size: 22, font: F.hei, weight: 800, fill: COAL, sp: 6 })
  }
})

add({
  id: 'pk-study-stilllife',
  name: '学习时光',
  still: true,
  box: [220, 170],
  at: [0.5, 0.3],
  kw: '学习时光 书 咖啡 静物 氛围 下午 惬意 读书',
  note: '一本摊开的书和一杯冒热气的咖啡，书页上压着一支铅笔；下面衬线小字「study time」和「学习时光」',
  params: [pText('text', '中文', '学习时光'), pText('text2', '英文', 'study time')],
  draw: (s) => {
    const c = s.c
    c.save()
    c.translate(-26, 18)
    for (const d of [-1, 1]) {
      c.beginPath()
      c.moveTo(0, -36)
      c.quadraticCurveTo(d * 34, -46, d * 66, -38)
      c.lineTo(d * 66, 22)
      c.quadraticCurveTo(d * 34, 14, 0, 24)
      c.closePath()
      drop(s, 0.3, 10, 4)
      fill(c, d < 0 ? '#FBF8F1' : '#F3EEE3')
      noShadow(c)
      for (let i = 0; i < 5; i += 1) {
        c.beginPath()
        c.moveTo(d * 10, -26 + i * 10)
        c.quadraticCurveTo(d * 34, -34 + i * 10, d * 56, -28 + i * 10)
        stroke(c, 'rgba(59,63,69,0.18)', 1.6)
      }
    }
    c.fillStyle = lg(c, -6, 0, 6, 0, 'rgba(0,0,0,0)', 'rgba(0,0,0,0.12)', 'rgba(0,0,0,0)')
    c.fillRect(-6, -40, 12, 64)
    c.save()
    c.translate(10, 4)
    c.rotate(-0.35)
    rr(c, -40, -3.5, 70, 7, 3.5)
    fill(c, lg(c, 0, -3.5, 0, 3.5, '#E8D7A8', '#C9B27A'))
    K.poly(c, [30, -3.5, 40, 0, 30, 3.5])
    fill(c, '#F1E3C8')
    c.restore()
    c.restore()
    c.save()
    c.translate(70, 6)
    for (let k = 0; k < 2; k += 1) {
      c.beginPath()
      for (let i = 0; i <= 10; i += 1) {
        const y = -34 - i * 4
        const x = -6 + k * 12 + Math.sin(i * 0.7 + k * 2) * 4
        if (i === 0) c.moveTo(x, y)
        else c.lineTo(x, y)
      }
      stroke(c, 'rgba(255,255,255,0.85)', 3)
    }
    c.beginPath()
    c.ellipse(24, 4, 10, 12, 0, -PI / 2, PI / 2)
    stroke(c, ROSE, 6)
    const mug = (): void => rr(c, -24, -26, 48, 52, 10)
    cut(s, mug, { w: 3.5, blur: 6, oy: 3 })
    mug()
    fill(c, lg(c, -24, 0, 24, 0, shade(ROSE, -0.1), shade(ROSE, 0.25), shade(ROSE, -0.15)))
    K.ell(c, 0, -26, 24, 6)
    fill(c, '#7A5236')
    c.restore()
    text(s, s.str('text2', 'study time'), 0, 60, { size: 13, font: F.serif, weight: 700, italic: true, fill: '#FFFFFF', st: [[COAL, 4]], maxW: 150 })
    text(s, s.str('text', '学习时光'), 0, 78, { size: 15, font: F.hei, weight: 800, fill: '#FFFFFF', st: [[COAL, 5]], sp: 6, maxW: 150 })
  }
})

add({
  id: 'pk-study-mistakes',
  name: '错题本',
  still: true,
  box: [150, 190],
  at: [0.2, 0.3],
  kw: '错题本 错题 复习 笔记本 整理 订正 学习方法',
  note: '灰玫瑰色线圈本，封面白色标签写「错题本」，下面一行小字和一个红色小叉、绿色小勾',
  params: [pText('text', '封面字', '错题本'), pText('text2', '小字', '把错的都变成对的'), pColor('accent', '封面色', ROSE)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', ROSE)
    c.rotate(K.rad(-4))
    const cover = (): void => rr(c, -60, -82, 124, 164, 10)
    cut(s, cover, { w: 4.5 })
    cover()
    fill(c, lg(c, -60, -82, 64, 82, shade(col, 0.15), col, shade(col, -0.18)))
    for (let i = 0; i < 9; i += 1) {
      const y = -70 + i * 17.5
      K.circ(c, -60, y, 3.4)
      fill(c, shade(col, -0.45))
      c.beginPath()
      c.arc(-60, y, 5.5, -PI * 0.5, PI * 0.5, true)
      stroke(c, K.chrome(c, y - 6, y + 6, -66, -54), 2.4)
    }
    rr(c, -30, -50, 80, 60, 6)
    fill(c, PAPER)
    text(s, s.str('text', '错题本'), 10, -30, { size: 19, font: F.hei, weight: 800, fill: COAL, sp: 3, maxW: 70 })
    K.pline(c, -18, -12, 56, 'rgba(59,63,69,0.2)', 1)
    text(s, 'NAME ______', 10, 0, { size: 7.5, font: F.cond, weight: 700, fill: MUTE })
    text(s, s.str('text2', '把错的都变成对的'), 2, 40, { size: 10, font: F.hei, weight: 700, fill: '#FFFFFF', maxW: 104 })
    c.strokeStyle = '#B5413C'
    c.lineWidth = 3
    c.beginPath()
    c.moveTo(-14, 56)
    c.lineTo(-2, 68)
    c.moveTo(-2, 56)
    c.lineTo(-14, 68)
    c.stroke()
    c.beginPath()
    const ck = K.checkPts(20, 62, 16)
    c.moveTo(...ck[0])
    c.lineTo(...ck[1])
    c.lineTo(...ck[2])
    stroke(c, '#5E8A5A', 3)
  }
})

/**
 * 冲刺横幅。这里原来是「必胜头巾」：白底正中一个红日、两边「必胜」的头巾，是日本的必胜鉢卷，
 * 带日本军国主义的联想，换成中国教室里挂的红横幅（不用红日、不用头巾和结）。
 * 老工程里存的是旧 id pk-study-hachimaki，stickers.ts 的 RENAMED_STICKERS 把它指到这一张。
 */
add({
  id: 'pk-study-sprint-banner',
  name: '冲刺横幅',
  still: true,
  box: [240, 110],
  at: [0.5, 0.16],
  kw: '冲刺 必胜 横幅 考试 高考 中考 考研 加油 拼了 决心 斗志 上岸',
  note: '教室里挂的红横幅：两端金色挂绳吊着、布面中间微微下坠，金色细边里四个金黄大字「冲刺必胜」，下沿两角各垂一束金穗',
  params: [pText('text', '横幅字', '冲刺必胜'), pColor('accent', '横幅色', '#C8323A')],
  draw: (s) => {
    const c = s.c
    const red = s.col('accent', '#C8323A')
    const gold = '#E9B949'
    // 布面：上沿两端被挂绳吊着、中间微微下坠，下沿跟着坠；inset > 0 是往里缩的金边
    const cloth = (inset = 0): void => {
      const x0 = -104 + inset
      const x1 = 104 - inset
      const y0 = -20 + inset
      const y1 = 22 - inset
      c.beginPath()
      c.moveTo(x0, y0)
      c.quadraticCurveTo(0, y0 + 7, x1, y0)
      c.lineTo(x1, y1)
      c.quadraticCurveTo(0, y1 + 7, x0, y1)
      c.closePath()
    }
    for (const d of [-1, 1]) {
      c.beginPath()
      c.moveTo(d * 100, -18)
      c.lineTo(d * 114, -46)
      stroke(c, shade(gold, -0.12), 2.6)
      K.circ(c, d * 114, -46, 4)
      fill(c, gold)
    }
    cut(s, () => cloth(), { w: 4 })
    cloth()
    fill(c, lg(c, 0, -20, 0, 30, shade(red, 0.14), red, shade(red, -0.2)))
    cloth(5)
    stroke(c, rgba(gold, 0.9), 1.6)
    for (const d of [-1, 1]) {
      const x = d * 96
      for (let i = -1; i <= 1; i += 1) {
        c.beginPath()
        c.moveTo(x + i * 1.6, 28)
        c.lineTo(x + i * 2.8, 44)
        stroke(c, gold, 1.4)
      }
      K.circ(c, x, 27, 3.4)
      fill(c, gold)
    }
    text(s, s.str('text', '冲刺必胜'), 0, 4, { size: 30, font: F.hei, weight: 900, fill: '#FFE6A0', sp: 6, maxW: 176, sh: ['rgba(70,0,0,0.35)', 2, 1] })
  }
})

add({
  id: 'pk-study-quote',
  name: '自律给我自由',
  still: true,
  box: [230, 120],
  at: [0.5, 0.18],
  kw: '自律 自由 金句 语录 学习语录 励志 名言',
  note: '极简语录卡：左上一个淡淡的大引号，中间「自律给我自由」，下面衬线英文「Discipline is freedom.」',
  params: [pText('text', '中文', '自律给我自由'), pText('text2', '英文', 'Discipline is freedom.')],
  draw: (s) => {
    const c = s.c
    card(s, -108, -50, 216, 100, 16)
    text(s, '“', -84, -18, { size: 64, font: F.serif, weight: 700, fill: rgba(SAGE, 0.5) })
    text(s, s.str('text', '自律给我自由'), 6, -8, { size: 24, font: F.song, weight: 900, fill: COAL, sp: 4, maxW: 170 })
    rr(c, -20, 10, 52, 1.4, 0.7)
    fill(c, rgba(SAGE, 0.8))
    text(s, s.str('text2', 'Discipline is freedom.'), 6, 26, { size: 11, font: F.serif, weight: 400, italic: true, fill: MUTE, maxW: 170 })
  }
})

add({
  id: 'pk-study-keeplearning',
  name: 'Keep Learning',
  still: true,
  box: [220, 110],
  at: [0.3, 0.14],
  kw: 'keep learning 坚持学习 铅笔 徽章 学习 进步 英文',
  note: '雾霾蓝胶囊徽章，左边一支斜放的铅笔，衬线字「Keep Learning」，右下小字「每天进步一点点」',
  params: [pText('text', '英文', 'Keep Learning'), pText('text2', '中文', '每天进步一点点'), pColor('accent', '底色', BLUE)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', BLUE)
    const pill = (): void => rrc(c, 0, 0, 204, 74, 37)
    cut(s, pill, { w: 4.5 })
    pill()
    fill(c, lg(c, -102, -37, 102, 37, shade(col, 0.2), col, shade(col, -0.15)))
    c.save()
    c.translate(-70, 4)
    c.rotate(-0.8)
    rr(c, -22, -5, 40, 10, 2)
    fill(c, lg(c, 0, -5, 0, 5, '#F3D9A0', '#D8B46A'))
    K.poly(c, [18, -5, 28, 0, 18, 5])
    fill(c, '#F1E3C8')
    K.poly(c, [25, -1.6, 28, 0, 25, 1.6])
    fill(c, COAL)
    rr(c, -28, -5, 7, 10, 2)
    fill(c, ROSE)
    c.restore()
    text(s, s.str('text', 'Keep Learning'), 18, -6, { size: 22, font: F.serif, weight: 700, italic: true, fill: '#FFFFFF', maxW: 140 })
    text(s, s.str('text2', '每天进步一点点'), 18, 18, { size: 10.5, font: F.hei, weight: 700, fill: rgba('#FFFFFF', 0.85), sp: 2, maxW: 130 })
  }
})

add({
  id: 'pk-study-power',
  name: '知识就是力量',
  still: true,
  box: [170, 190],
  at: [0.8, 0.28],
  kw: '知识就是力量 知识 力量 书 闪电 励志 学习',
  note: '一本立着的厚书，封面上一道金色闪电，书下方飘带写「知识就是力量」',
  params: [pText('text', '飘带字', '知识就是力量'), pColor('accent', '封面色', '#5C6B78')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#5C6B78')
    const cy = -18
    drop(s, 0.4, 14, 6)
    rr(c, -46, cy - 64, 100, 128, 8)
    fill(c, '#E9E3D6')
    noShadow(c)
    const cover = (): void => rr(c, -54, cy - 66, 100, 128, 8)
    cover()
    fill(c, lg(c, -54, cy - 66, 46, cy + 62, shade(col, 0.2), col, shade(col, -0.25)))
    rr(c, -54, cy - 66, 12, 128, 5)
    fill(c, shade(col, -0.35))
    c.save()
    K.glow(s, 'rgba(255,214,120,0.7)', 12)
    K.poly(c, [6, cy - 44, -20, cy + 4, -2, cy + 4, -12, cy + 42, 24, cy - 8, 6, cy - 8, 16, cy - 44])
    fill(c, K.gold(c, cy - 44, cy + 42))
    c.restore()
    const ry = cy + 80
    for (const d of [-1, 1]) {
      K.poly(c, [d * 62, ry - 6, d * 86, ry - 6, d * 76, ry + 6, d * 86, ry + 18, d * 62, ry + 18])
      fill(c, shade(ROSE, -0.25))
    }
    const band = (): void => rr(c, -70, ry - 13, 140, 26, 4)
    drop(s, 0.3, 8, 3)
    band()
    fill(c, lg(c, 0, ry - 13, 0, ry + 13, shade(ROSE, 0.15), ROSE))
    noShadow(c)
    text(s, s.str('text', '知识就是力量'), 0, ry + 0.5, { size: 14, font: F.hei, weight: 800, fill: '#FFFFFF', sp: 3, maxW: 126 })
  }
})
