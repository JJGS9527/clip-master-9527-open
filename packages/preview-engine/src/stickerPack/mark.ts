/**
 * 勾选：对错、勾叉、划重点、圈画、评分、开关、步骤编号这类「标注」贴纸。
 *
 * 统一调性：荧光笔批注——荧光黄 / 薄荷绿 / 樱桃粉 / 钴蓝 + 深墨描边，笔触带手写起收笔，
 * UI 元素干净圆润；动作以「画出来」为主：描线、扫涂、按下、弹回。坐标与时间约定见 kit.ts。
 */

import type { StickerAssetDef } from '../stickers'
import * as K from './kit'
import { F, PI, TAU, c01, cut, ease, fill, lg, pColor, pText, pack, rgba, rr, rrc, seg, shade, stroke, text, type PackSpec, type Pt, type S } from './kit'

export const MARK_STICKERS: StickerAssetDef[] = []
const add = (spec: Omit<PackSpec, 'cat'>): void => {
  MARK_STICKERS.push(pack({ ...spec, cat: 'mark' }))
}

const INK = '#1E2430'
const HL = '#FFEE3A'
const MINT = '#2FD69A'
const PINK = '#FF4F98'
const BLUE = '#3A78FF'
const RED = '#FF4A4A'
const PAPER = '#FFFFFF'

/** 马克笔描线：白色底边 + 主色笔触，按 u 描到一半（u 0→1） */
function marker(s: S, pts: Pt[], u: number, col: string, w: number, edge = true): void {
  if (u <= 0) return
  const c = s.c
  if (edge) {
    c.save()
    K.shadow(s, 'rgba(0,0,0,0.3)', 6, 2)
    K.trim(c, pts, u)
    stroke(c, '#FFFFFF', w + 7)
    c.restore()
  }
  K.trim(c, pts, u)
  stroke(c, col, w)
  K.trim(c, pts, u)
  c.save()
  c.translate(-w * 0.12, -w * 0.16)
  stroke(c, rgba('#FFFFFF', 0.35), w * 0.25)
  c.restore()
}

/** 荧光笔扫涂（半透明宽带，两端斜切） */
function highlight(s: S, x0: number, x1: number, y: number, h: number, u: number, col = HL, a = 0.85): void {
  if (u <= 0) return
  const c = s.c
  const x = K.lerp(x0, x1, u)
  c.save()
  c.globalAlpha *= a
  K.poly(c, [x0 + 4, y - h / 2, x + 4, y - h / 2, x - 4, y + h / 2, x0 - 4, y + h / 2])
  fill(c, col)
  c.restore()
}

/** 对勾折线（中心 x,y，尺寸 k） */
function tick(x: number, y: number, k: number): Pt[] {
  return [[x - k * 0.5, y], [x - k * 0.15, y + k * 0.36], [x + k * 0.55, y - k * 0.42]]
}

/** 圆形 UI 徽章底（刀模边 + 渐变 + 高光） */
function disc(s: S, x: number, y: number, r: number, col: string): void {
  const c = s.c
  const p = (): void => K.circ(c, x, y, r)
  cut(s, p, { w: 4.5 })
  p()
  fill(c, K.rg(c, x - r * 0.3, y - r * 0.35, r * 0.1, r * 1.1, shade(col, 0.45), col, shade(col, -0.25)))
  K.gloss(s, p, y - r, y - r * 0.15, 0.35)
}

/** 手写标注字 */
function note(s: S, str: string, x: number, y: number, size: number, col: string, maxW = 180): void {
  const light = K.luma(col) > 0.7
  text(s, str, x, y, { size, font: F.hand, weight: 800, fill: col, st: [[light ? INK : '#FFFFFF', size * 0.28]], sh: ['rgba(0,0,0,0.3)', 5, 2], maxW })
}

add({
  id: 'pk-mark-check-circle',
  name: '勾选完成',
  box: [180, 200],
  at: [0.82, 0.3],
  kw: '勾 对勾 完成 正确 通过 OK 打勾 搞定 ✓',
  note: '薄荷绿圆环顺时针画满，圆面「啵」地充满，白色对勾一笔描出、末端甩一下，冲击环扩散，下方手写「搞定！」',
  params: [pText('text', '文字', '搞定！'), pColor('accent', '主色', MINT)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', MINT)
    const ru = s.still ? 1 : ease.io2(seg(t, 0.05, 0.45))
    const fu = s.still ? 1 : ease.back(seg(t, 0.4, 0.62), 2.6)
    const tu = s.still ? 1 : ease.out3(seg(t, 0.55, 0.85))
    c.save()
    c.translate(0, -16)
    if (fu <= 0) {
      c.beginPath()
      c.arc(0, 0, 58, -PI / 2, -PI / 2 + TAU * ru)
      stroke(c, col, 8)
    } else {
      c.save()
      K.scaleAt(c, 0, 0, Math.max(0.001, fu))
      disc(s, 0, 0, 60, col)
      c.restore()
    }
    marker(s, tick(0, 2, 62), tu, '#FFFFFF', 12, false)
    c.restore()
    K.ring(s, 0, -16, 0.62, 50, 100, col, 5, 0.45)
    K.sparks(s, { n: 8, y: -16, t0: 0.85, dur: 0.5, r0: 64, r1: 90, size: 3, colors: [col, HL, '#FFFFFF'], kind: 'star', seed: 2 })
    const te = s.still ? 1 : ease.back(seg(t, 0.8, 1.1), 2)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 0, 72, Math.max(0.001, te))
      note(s, s.str('text', '搞定！'), 0, 72, 28, INK, 160)
      c.restore()
    }
  }
})

add({
  id: 'pk-mark-cross-circle',
  name: '错误叉',
  box: [180, 200],
  at: [0.82, 0.3],
  kw: '叉 错 错误 不对 NO ✗ 不行 禁止 否定',
  note: '红色圆徽章弹出，两笔白叉先后「唰唰」划出，整个徽章左右猛摇两下（像摇头），下方手写「不对哦」',
  params: [pText('text', '文字', '不对哦'), pColor('accent', '主色', RED)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', RED)
    const e = s.still ? 1 : ease.back(s.in(0.3), 2.4)
    const u1 = s.still ? 1 : ease.out3(seg(t, 0.3, 0.5))
    const u2 = s.still ? 1 : ease.out3(seg(t, 0.5, 0.7))
    const shake = s.still ? 0 : Math.sin(seg(t, 0.75, 1.25) * PI * 4) * 0.18 * (1 - seg(t, 0.75, 1.25))
    c.save()
    c.translate(0, -16)
    K.rotAt(c, 0, 0, shake)
    K.scaleAt(c, 0, 0, Math.max(0.001, e))
    disc(s, 0, 0, 60, col)
    marker(s, [[-24, -24], [24, 24]], u1, '#FFFFFF', 13, false)
    marker(s, [[24, -24], [-24, 24]], u2, '#FFFFFF', 13, false)
    c.restore()
    const te = s.still ? 1 : ease.back(seg(t, 0.8, 1.1), 2)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 0, 72, Math.max(0.001, te))
      note(s, s.str('text', '不对哦'), 0, 72, 28, INK, 160)
      c.restore()
    }
  }
})

add({
  id: 'pk-mark-checklist',
  name: '清单打勾',
  box: [230, 200],
  at: [0.24, 0.4],
  kw: '清单 打勾 待办 checklist 已完成 步骤 任务 列表 勾选框',
  note: '白色清单卡上三行复选框，从上到下依次被勾上：框变绿、对勾一笔描出、该行文字被荧光笔扫过，全部勾完后右上弹出「3/3」',
  params: [pText('text', '第一项', '准备素材'), pText('text2', '第二项', '剪辑成片'), pText('text3', '第三项', '发布上线'), pColor('accent', '勾选色', MINT)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', MINT)
    const e = s.still ? 1 : ease.back(s.in(0.35), 1.6)
    c.save()
    K.scaleAt(c, 0, 0, Math.max(0.001, e))
    const card = (): void => rrc(c, 0, 0, 200, 170, 16)
    cut(s, card, { w: 5 })
    card()
    fill(c, lg(c, 0, -85, 0, 85, PAPER, '#F2F5FA'))
    rr(c, -100, -85, 200, 30, 0)
    c.save()
    card()
    c.clip()
    rr(c, -100, -85, 200, 30, 0)
    fill(c, INK)
    c.restore()
    text(s, 'TO DO', -54, -69, { size: 13, font: F.black, weight: 900, fill: '#FFFFFF', sp: 2 })
    const items = [s.str('text', '准备素材'), s.str('text2', '剪辑成片'), s.str('text3', '发布上线')]
    let done = 0
    items.forEach((str, i) => {
      const t0 = 0.45 + i * 0.4
      const u = s.still ? 1 : seg(t, t0, t0 + 0.3)
      if (u >= 1) done += 1
      const y = -26 + i * 40
      highlight(s, -48, -48 + Math.min(124, K.measure(s, str, 17, F.hei, 800) + 8), y, 18, s.still ? 1 : ease.out3(seg(t, t0 + 0.15, t0 + 0.4)), rgba(col, 0.45), 1)
      text(s, str, -44, y, { size: 17, font: F.hei, weight: 800, fill: u >= 1 ? rgba(INK, 0.55) : INK, align: 'left', maxW: 124 })
      const bp = u > 0 ? 1 + Math.sin(c01(u * 2) * PI) * 0.15 : 1
      c.save()
      K.scaleAt(c, -70, y, bp)
      rrc(c, -70, y, 24, 24, 6)
      fill(c, u > 0 ? col : '#FFFFFF')
      rrc(c, -70, y, 24, 24, 6)
      stroke(c, u > 0 ? shade(col, -0.25) : rgba(INK, 0.35), 2.2)
      c.restore()
      marker(s, tick(-70, y + 1, 18), ease.out3(c01(u * 1.4)), '#FFFFFF', 4, false)
    })
    c.restore()
    if (done === 3) {
      const be = s.still ? 1 : ease.back(seg(t, 1.65, 1.95), 2.6)
      c.save()
      c.translate(84, -78)
      c.rotate(0.15)
      c.scale(be, be)
      disc(s, 0, 0, 22, PINK)
      text(s, '3/3', 0, 1, { size: 14, font: F.black, weight: 900, fill: '#FFFFFF' })
      c.restore()
    }
  }
})

add({
  id: 'pk-mark-highlighter',
  name: '划重点',
  box: [260, 130],
  at: [0.5, 0.78],
  kw: '划重点 荧光笔 重点 标记 高亮 记笔记 考点 敲黑板',
  note: '一支黄色荧光笔从左往右划过，笔尖后面留下半透明荧光带把文字盖亮，划完笔一抬、笔帽弹回，左上冒出手写小标「重点！」',
  params: [pText('text', '文字', '这里是重点'), pColor('accent', '荧光色', HL)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', HL)
    const str = s.str('text', '这里是重点')
    const w = Math.min(210, K.measure(s, str, 30, F.hei, 900) + 24)
    const u = s.still ? 1 : ease.io2(seg(t, 0.2, 1.0))
    highlight(s, -w / 2, w / 2, 4, 36, u, col, 0.9)
    text(s, str, 0, 2, { size: 30, font: F.hei, weight: 900, fill: INK, maxW: 200 })
    if (!s.still) {
      const lift = seg(t, 1.0, 1.3)
      const px = K.lerp(-w / 2, w / 2, u)
      if (lift < 1) {
        c.save()
        c.globalAlpha *= 1 - lift
        c.translate(px + 8, -6 - lift * 30)
        c.rotate(0.65)
        const pen = (): void => rr(c, -9, -76, 18, 64, 5)
        cut(s, pen, { w: 3 })
        pen()
        fill(c, lg(c, -9, 0, 9, 0, shade(col, -0.25), shade(col, 0.4), col))
        rr(c, -9, -76, 18, 22, 5)
        fill(c, INK)
        K.poly(c, [-8, -12, 8, -12, 4, 2, -4, 2])
        fill(c, shade(col, -0.35))
        rr(c, -4, 2, 8, 6, 1)
        fill(c, col)
        c.restore()
      }
    }
    const te = s.still ? 1 : ease.back(seg(t, 1.0, 1.3), 2.4)
    if (te > 0) {
      c.save()
      c.translate(-w / 2 + 10, -34)
      c.rotate(-0.15)
      c.scale(te, te)
      note(s, '重点！', 0, 0, 22, RED, 80)
      c.restore()
    }
  }
})

add({
  id: 'pk-mark-scribble-ring',
  name: '圈重点',
  box: [260, 160],
  at: [0.5, 0.5],
  kw: '圈 圈重点 圈出来 注意这里 标记 画圈 手绘圈 看这',
  note: '红色马克笔绕着文字手绘一圈（起笔收笔不闭合、略微交叠），圈完旁边甩出三道强调短线，文字跟着轻轻一跳',
  params: [pText('text', '文字', '看这里'), pColor('accent', '笔色', RED)],
  draw: (s) => {
    const t = s.t
    const col = s.col('accent', RED)
    const ring = K.scribbleRing(0, 0, 104, 52, 5, 1.15, 72)
    const u = s.still ? 1 : ease.io2(seg(t, 0.15, 0.9))
    const hop = s.still ? 0 : Math.sin(seg(t, 0.9, 1.15) * PI) * -6
    text(s, s.str('text', '看这里'), 0, 2 + hop, { size: 40, font: F.hei, weight: 900, fill: '#FFFFFF', st: [[INK, 7]], sh: ['rgba(0,0,0,0.3)', 6, 3], maxW: 170 })
    marker(s, ring, u, col, 6)
    const lu = s.still ? 1 : ease.out3(seg(t, 0.9, 1.15))
    for (let i = 0; i < 3; i += 1) {
      const a = -0.9 + i * 0.35
      const r0 = 112
      marker(s, [[Math.cos(a) * r0, Math.sin(a) * r0 * 0.6 - 4], [Math.cos(a) * (r0 + 18), Math.sin(a) * (r0 + 18) * 0.6 - 8]], lu, col, 5)
    }
  }
})

add({
  id: 'pk-mark-wave-underline',
  name: '波浪线',
  box: [260, 120],
  at: [0.5, 0.8],
  kw: '波浪线 下划线 强调 标注 划线 注意 重点句 批注',
  note: '文字下方一条蓝色波浪线从左往右描出来，描完后波浪像水流一样持续缓缓流动，句尾补一个手写感叹号',
  params: [pText('text', '文字', '这句话很关键'), pColor('accent', '线色', BLUE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', BLUE)
    const str = s.str('text', '这句话很关键')
    const w = Math.min(220, K.measure(s, str, 30, F.hei, 900))
    text(s, str, 0, -10, { size: 30, font: F.hei, weight: 900, fill: '#FFFFFF', st: [[INK, 6]], sh: ['rgba(0,0,0,0.3)', 6, 3], maxW: 220 })
    const ph = s.still ? 0 : t * 5
    const pts: Pt[] = []
    for (let i = 0; i <= 48; i += 1) {
      const x = -w / 2 + (w * i) / 48
      pts.push([x, 22 + Math.sin(i * 0.75 - ph) * 5])
    }
    marker(s, pts, s.still ? 1 : ease.io2(seg(t, 0.2, 0.9)), col, 5)
    const ee = s.still ? 1 : ease.back(seg(t, 0.9, 1.15), 2.6)
    if (ee > 0) {
      c.save()
      K.scaleAt(c, w / 2 + 16, -10, Math.max(0.001, ee))
      note(s, '!', w / 2 + 16, -12, 38, col, 30)
      c.restore()
    }
  }
})

add({
  id: 'pk-mark-strike',
  name: '删除线',
  box: [250, 130],
  at: [0.5, 0.5],
  kw: '删除线 划掉 错误 不是 否定 改正 纠正 重写',
  note: '原文被一道红笔「唰」地横着划掉、文字随之变灰下沉，上方用手写体蹦出改正后的新词，带一个小插入符 ^',
  params: [pText('text', '划掉的', '原来的说法'), pText('text2', '改正', '正确说法'), pColor('accent', '笔色', RED)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', RED)
    const str = s.str('text', '原来的说法')
    const w = Math.min(210, K.measure(s, str, 30, F.hei, 900) + 12)
    const u = s.still ? 1 : ease.out3(seg(t, 0.3, 0.6))
    text(s, str, 0, 22 + u * 3, { size: 30, font: F.hei, weight: 900, fill: u >= 1 ? '#8A93A3' : '#FFFFFF', st: [[u >= 1 ? '#FFFFFF' : INK, 6]], maxW: 210 })
    marker(s, [[-w / 2, 26], [-w / 6, 22], [w / 6, 25], [w / 2, 20]], u, col, 6)
    const te = s.still ? 1 : ease.back(seg(t, 0.65, 0.95), 2.2)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 10, -26, Math.max(0.001, te))
      c.rotate(-0.04)
      note(s, s.str('text2', '正确说法'), 10, -28, 30, col, 200)
      c.restore()
      marker(s, [[-14, 6], [-6, -6], [2, 6]], s.still ? 1 : seg(t, 0.6, 0.75), col, 3.5)
    }
  }
})

add({
  id: 'pk-mark-star-rating',
  name: '五星评分',
  box: [250, 120],
  at: [0.5, 0.82],
  kw: '五星 评分 好评 打分 星级 满分 推荐 评价 ★',
  note: '五颗空心星一字排开，从左到右依次被点亮——每颗先放大再回弹、迸一点星屑，最后右侧分数从 0.0 跳到 5.0',
  params: [pText('text', '分数', '5.0'), pColor('accent', '星色', '#FFC21A')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', '#FFC21A')
    const plate = (): void => rrc(c, 0, 0, 236, 66, 33)
    cut(s, plate, { w: 4 })
    plate()
    fill(c, lg(c, 0, -33, 0, 33, '#2A3142', INK))
    for (let i = 0; i < 5; i += 1) {
      const x = -92 + i * 34
      const t0 = 0.25 + i * 0.16
      const u = s.still ? 1 : seg(t, t0, t0 + 0.22)
      const sc = u > 0 ? K.popScale(u, 0.6, 2.4) : 1
      c.save()
      K.scaleAt(c, x, 0, sc)
      K.star(c, x, 0, 15, 6.6)
      if (u > 0) {
        fill(c, K.rg(c, x - 3, -4, 1, 16, '#FFFFFF', col, shade(col, -0.25)))
        K.star(c, x, 0, 15, 6.6)
        stroke(c, shade(col, -0.35), 1.4)
      } else stroke(c, rgba('#FFFFFF', 0.35), 2)
      c.restore()
      if (!s.still) K.sparks(s, { n: 5, x, t0: t0 + 0.05, dur: 0.35, r0: 12, r1: 28, size: 2, colors: [col, '#FFFFFF'], kind: 'star', seed: i + 3 })
    }
    const nu = s.still ? 1 : seg(t, 1.05, 1.5)
    text(s, K.countUp(s.str('text', '5.0'), nu), 90, 1, { size: 26, font: F.cond, weight: 800, fill: nu >= 1 ? col : '#FFFFFF', maxW: 44 })
  }
})

add({
  id: 'pk-mark-toggle',
  name: '开关打开',
  box: [220, 130],
  at: [0.5, 0.8],
  kw: '开关 打开 开启 ON 启用 切换 设置 开 toggle',
  note: '灰色拨动开关的圆钮「嗒」地滑到右边，轨道由灰变绿、亮起，圆钮滑动时被拉成胶囊再弹回，旁边文字从 OFF 翻成 ON',
  params: [pText('text', '标签', '已开启'), pColor('accent', '开启色', MINT)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', MINT)
    const u = s.still ? 1 : ease.io3(seg(t, 0.4, 0.7))
    const stretch = s.still ? 0 : Math.sin(u * PI) * 14
    c.save()
    c.translate(-36, 0)
    const track = (): void => rrc(c, 0, 0, 110, 58, 29)
    cut(s, track, { w: 4.5 })
    track()
    fill(c, K.mix('#C9CED8', col, u))
    K.rim(s, track, 'rgba(0,0,0,0.25)', 3, 6)
    const kx = K.lerp(-26, 26, u)
    c.save()
    K.drop(s, 0.35, 6, 3)
    rrc(c, kx, 0, 48 + stretch, 48, 24)
    fill(c, lg(c, 0, -24, 0, 24, '#FFFFFF', '#E6EAF0'))
    c.restore()
    c.restore()
    const on = u >= 0.5
    c.save()
    c.translate(64, 0)
    const flip = s.still ? 1 : Math.abs(Math.cos(seg(t, 0.45, 0.75) * PI))
    c.scale(1, Math.max(0.05, flip))
    text(s, on ? 'ON' : 'OFF', 0, -10, { size: 22, font: F.black, weight: 900, fill: on ? col : '#9AA3B2', st: [['#FFFFFF', 6]] })
    c.restore()
    note(s, s.str('text', '已开启'), 64, 18, 16, INK, 80)
  }
})

add({
  id: 'pk-mark-radio',
  name: '单选',
  box: [230, 180],
  at: [0.24, 0.5],
  kw: '单选 选择 选项 A B C 投票 答案 选中 问卷',
  note: '三个选项卡竖排，选中圆点从 A 跳到 B 再跳到 C 最后落在 B 上（带残影），选中那行变成蓝底、圆点放大实心，右边打勾',
  params: [pText('text', '选项A', '选项 A'), pText('text2', '选项B', '选项 B'), pText('text3', '选项C', '选项 C'), pColor('accent', '选中色', BLUE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', BLUE)
    const opts = [s.str('text', '选项 A'), s.str('text2', '选项 B'), s.str('text3', '选项 C')]
    const path = [0, 1, 2, 1]
    const k = s.still ? 3 : Math.min(3, Math.floor(seg(t, 0.3, 1.5) * 4))
    const sel = path[k]
    const final = s.still || t > 1.5
    opts.forEach((str, i) => {
      const e = s.still ? 1 : ease.back(seg(t, i * 0.08, 0.3 + i * 0.08), 1.6)
      const y = -50 + i * 50
      const on = i === sel
      c.save()
      c.translate((1 - e) * -60, 0)
      c.globalAlpha *= c01(e * 2)
      const row = (): void => rrc(c, 0, y, 200, 40, 12)
      cut(s, row, { w: 3.5 })
      row()
      fill(c, on ? lg(c, 0, y - 20, 0, y + 20, shade(col, 0.25), col) : '#FFFFFF')
      K.circ(c, -76, y, 10)
      stroke(c, on ? '#FFFFFF' : rgba(INK, 0.4), 2.4)
      if (on) {
        K.circ(c, -76, y, on && final ? 6 : 4.5)
        fill(c, '#FFFFFF')
      }
      text(s, str, -56, y + 0.5, { size: 16, font: F.hei, weight: 800, fill: on ? '#FFFFFF' : INK, align: 'left', maxW: 110 })
      if (on && final) marker(s, tick(74, y, 20), s.still ? 1 : ease.out3(seg(t, 1.5, 1.75)), '#FFFFFF', 4, false)
      c.restore()
    })
  }
})

add({
  id: 'pk-mark-progress-done',
  name: '完成度 100%',
  box: [190, 200],
  at: [0.8, 0.3],
  kw: '完成度 进度 100% 加载完成 达成 进度环 完成 搞定',
  note: '环形进度条从 0 跑到 100%，颜色从粉渐变到绿，中间数字同步跳动，满格瞬间数字换成大对勾并弹一下，外圈迸出彩点',
  params: [pText('text', '文字', '完成'), pColor('accent', '完成色', MINT)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', MINT)
    const u = s.still ? 1 : ease.io2(seg(t, 0.2, 1.3))
    const done = u >= 1
    c.save()
    c.translate(0, -12)
    const bg = (): void => K.circ(c, 0, 0, 66)
    cut(s, bg, { w: 4.5 })
    bg()
    fill(c, lg(c, 0, -66, 0, 66, '#2A3142', INK))
    K.circ(c, 0, 0, 50)
    stroke(c, rgba('#FFFFFF', 0.12), 12)
    c.beginPath()
    c.arc(0, 0, 50, -PI / 2, -PI / 2 + TAU * u)
    stroke(c, K.mix(PINK, col, u), 12)
    if (!done) text(s, `${Math.round(u * 100)}%`, 0, 2, { size: 28, font: F.cond, weight: 800, fill: '#FFFFFF' })
    else {
      const pe = s.still ? 1 : ease.back(seg(t, 1.3, 1.55), 3)
      c.save()
      K.scaleAt(c, 0, 0, Math.max(0.001, pe))
      marker(s, tick(0, 2, 48), 1, col, 10, false)
      c.restore()
    }
    c.restore()
    K.sparks(s, { n: 12, y: -12, t0: 1.3, dur: 0.6, r0: 66, r1: 96, size: 3.2, colors: [col, HL, PINK, BLUE], seed: 6 })
    note(s, s.str('text', '完成'), 0, 80, 24, done ? col : '#FFFFFF', 150)
  }
})

add({
  id: 'pk-mark-right-wrong',
  name: '正误对比',
  box: [260, 170],
  at: [0.5, 0.5],
  kw: '正误 对比 对错 正确错误 ✓✗ 正确示范 错误示范 比较',
  note: '左右两张卡片翻转出现，左卡盖上红色「✗ 错误」、右卡盖上绿色「✓ 正确」，正确卡最后微微放大并上浮，错误卡变暗',
  params: [pText('text', '错误', '错误示范'), pText('text2', '正确', '正确示范')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const sides: Array<[number, string, string, boolean]> = [[-1, RED, s.str('text', '错误示范'), false], [1, MINT, s.str('text2', '正确示范'), true]]
    for (const [d, col, str, ok] of sides) {
      const t0 = d < 0 ? 0.1 : 0.3
      const fu = s.still ? 1 : ease.out3(seg(t, t0, t0 + 0.4))
      const focus = s.still ? 1 : ease.out3(seg(t, 1.2, 1.5))
      c.save()
      c.translate(d * 64, ok ? -focus * 6 : 0)
      K.scaleAt(c, 0, 0, ok ? 1 + focus * 0.06 : 1)
      c.scale(Math.max(0.02, Math.abs(Math.cos((1 - fu) * PI / 2))), 1)
      const card = (): void => rrc(c, 0, 0, 112, 140, 14)
      cut(s, card, { w: 4 })
      card()
      fill(c, '#FFFFFF')
      rr(c, -48, -62, 96, 72, 8)
      fill(c, lg(c, 0, -62, 0, 10, rgba(col, 0.25), rgba(col, 0.1)))
      text(s, str, 0, 34, { size: 15, font: F.hei, weight: 900, fill: INK, maxW: 96 })
      const su = s.still ? 1 : ease.back(seg(t, t0 + 0.45, t0 + 0.7), 2.6)
      if (su > 0) {
        c.save()
        K.scaleAt(c, 0, -26, Math.max(0.001, su))
        disc(s, 0, -26, 24, col)
        if (ok) marker(s, tick(0, -25, 24), 1, '#FFFFFF', 5, false)
        else {
          marker(s, [[-9, -35], [9, -17]], 1, '#FFFFFF', 5, false)
          marker(s, [[9, -35], [-9, -17]], 1, '#FFFFFF', 5, false)
        }
        c.restore()
      }
      if (!ok && focus > 0) {
        card()
        fill(c, rgba(INK, 0.25 * focus))
      }
      c.restore()
    }
  }
})

add({
  id: 'pk-mark-tick-stamp',
  name: '对勾盖章',
  box: [190, 190],
  at: [0.76, 0.36],
  kw: '对勾 盖章 通过 合格 审核通过 认证 已确认 OK 章',
  note: '绿色方章从上方「咚」地盖下，画面一震，章面大对勾和「PASS」字带缺墨质感，盖完章轻轻抬起一点并留下淡淡印痕',
  params: [pText('text', '文字', 'PASS'), pColor('accent', '印章色', MINT)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', MINT)
    const u = s.still ? 1 : seg(t, 0.2, 0.42)
    if (u <= 0) return
    const sc = s.still ? 1 : u < 1 ? K.lerp(2.4, 1, ease.in3(u)) : 1 + Math.sin(seg(t, 0.42, 0.7) * PI) * 0.05
    const amp = s.still ? 0 : 4 * (1 - seg(t, 0.42, 0.8))
    c.save()
    c.translate(K.noise(t * 30, 1) * amp, K.noise(t * 30, 2) * amp)
    c.rotate(-0.14)
    c.scale(sc, sc)
    c.globalAlpha *= c01(u * 3)
    const outer = (): void => rrc(c, 0, 0, 140, 140, 22)
    cut(s, outer, { w: 3, a: 0.18 })
    c.beginPath()
    K.rrSub(c, -70, -70, 140, 140, 22)
    K.rrSub(c, -60, -60, 120, 120, 14)
    c.fillStyle = col
    c.fill('evenodd')
    rrc(c, 0, 0, 120, 120, 14)
    fill(c, rgba(col, 0.1))
    K.trim(c, tick(0, -10, 70), 1)
    stroke(c, col, 13)
    text(s, s.str('text', 'PASS'), 0, 42, { size: 22, font: F.black, weight: 900, fill: col, sp: 4, maxW: 100 })
    c.save()
    c.globalCompositeOperation = 'destination-out'
    for (let i = 0; i < 46; i += 1) {
      K.circ(c, (K.rnd(i, 51) - 0.5) * 140, (K.rnd(i, 52) - 0.5) * 140, 0.6 + K.rnd(i, 53) * 2.2)
      fill(c, rgba('#000000', 0.55))
    }
    c.restore()
    c.restore()
    K.ring(s, 0, 0, 0.42, 60, 120, rgba(col, 0.8), 6, 0.4)
  }
})

add({
  id: 'pk-mark-curve-arrow',
  name: '箭头标注',
  box: [250, 190],
  at: [0.6, 0.5],
  kw: '箭头 标注 指向 看这里 批注 手绘箭头 说明 注释',
  note: '粉色马克笔从左上手写标注字开始，一条弯弯的手绘箭头一笔画向右下，箭头尖「唰唰」两笔补上，终点处一个小圆圈闪一下',
  params: [pText('text', '标注', '注意这个'), pColor('accent', '笔色', PINK)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', PINK)
    const te = s.still ? 1 : ease.back(s.in(0.3), 2)
    c.save()
    c.translate(-60, -60)
    c.rotate(-0.08)
    c.scale(te, te)
    note(s, s.str('text', '注意这个'), 0, 0, 28, col, 150)
    c.restore()
    const pts = K.bez([-40, -36], [-10, 40], [40, 20], [84, 56], 36)
    const u = s.still ? 1 : ease.io2(seg(t, 0.3, 0.9))
    marker(s, pts, u, col, 5.5)
    const hu = s.still ? 1 : ease.out3(seg(t, 0.9, 1.1))
    const end = pts[pts.length - 1]
    const a = Math.atan2(end[1] - pts[pts.length - 4][1], end[0] - pts[pts.length - 4][0])
    for (const d of [-1, 1]) {
      const b = a + PI + d * 0.55
      marker(s, [end, [end[0] + Math.cos(b) * 22, end[1] + Math.sin(b) * 22]], hu, col, 5.5)
    }
    if (hu >= 1) K.ring(s, end[0], end[1], 1.1, 6, 34, col, 4, 0.5)
  }
})

add({
  id: 'pk-mark-steps',
  name: '步骤 123',
  box: [250, 110],
  at: [0.5, 0.86],
  kw: '步骤 第一步 123 流程 教程 顺序 编号 序号 step',
  note: '三个编号圆徽章由虚线连起来，1、2、3 依次弹出，连接虚线随之流动描出，当前步骤（最后一个）外圈脉冲呼吸',
  params: [pText('text', '步骤1', '准备'), pText('text2', '步骤2', '操作'), pText('text3', '步骤3', '完成'), pColor('accent', '主色', BLUE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', BLUE)
    const labels = [s.str('text', '准备'), s.str('text2', '操作'), s.str('text3', '完成')]
    const cols = [shade(col, 0.2), col, MINT]
    for (let i = 0; i < 2; i += 1) {
      const u = s.still ? 1 : seg(t, 0.25 + i * 0.3, 0.5 + i * 0.3)
      if (u <= 0) continue
      c.save()
      c.setLineDash([5, 6])
      c.lineDashOffset = s.still ? 0 : -t * 20
      c.beginPath()
      c.moveTo(-80 + i * 80 + 24, -10)
      c.lineTo(-80 + i * 80 + 24 + 32 * u, -10)
      stroke(c, '#FFFFFF', 3)
      c.restore()
    }
    labels.forEach((str, i) => {
      const x = -80 + i * 80
      const e = s.still ? 1 : ease.back(seg(t, 0.1 + i * 0.3, 0.4 + i * 0.3), 2.4)
      if (e <= 0) return
      if (i === 2 && !s.still && t > 1.1) {
        const p = (t - 1.1) % 1.2 / 1.2
        c.save()
        c.globalAlpha *= 1 - p
        K.circ(c, x, -10, 24 + p * 16)
        stroke(c, cols[i], 3)
        c.restore()
      }
      c.save()
      K.scaleAt(c, x, -10, Math.max(0.001, e))
      disc(s, x, -10, 22, cols[i])
      text(s, String(i + 1), x, -9, { size: 22, font: F.black, weight: 900, fill: '#FFFFFF' })
      c.restore()
      note(s, str, x, 30, 16, '#FFFFFF', 70)
    })
  }
})

add({
  id: 'pk-mark-brackets',
  name: '重点括号',
  box: [260, 130],
  at: [0.5, 0.5],
  kw: '括号 重点 框起来 强调 引用 标记 这句 关键句',
  note: '一对粗方括号从两侧向中间合拢夹住文字，「咔」地卡位并弹一下，括号角上各蹦出两道强调短线，文字底色轻轻闪黄',
  params: [pText('text', '文字', '关键在这里'), pColor('accent', '括号色', BLUE)],
  draw: (s) => {
    const t = s.t
    const col = s.col('accent', BLUE)
    const str = s.str('text', '关键在这里')
    const w = Math.min(200, K.measure(s, str, 30, F.hei, 900)) / 2 + 18
    const u = s.still ? 1 : ease.back(seg(t, 0.15, 0.5), 2)
    const x = K.lerp(w + 50, w, u)
    const fl = s.still ? 0.5 : Math.max(0, Math.sin(seg(t, 0.5, 0.9) * PI))
    if (fl > 0) highlight(s, -w + 10, w - 10, 0, 40, 1, HL, 0.5 * fl)
    text(s, str, 0, 0, { size: 30, font: F.hei, weight: 900, fill: '#FFFFFF', st: [[INK, 6]], sh: ['rgba(0,0,0,0.3)', 6, 3], maxW: 200 })
    for (const d of [-1, 1]) {
      marker(s, [[d * (x - 14), -32], [d * x, -32], [d * x, 32], [d * (x - 14), 32]], 1, col, 7)
    }
    const lu = s.still ? 1 : ease.out3(seg(t, 0.5, 0.7))
    if (lu > 0) {
      for (const d of [-1, 1]) {
        for (const k of [-1, 1]) {
          marker(s, [[d * (w + 8), k * 40], [d * (w + 8 + 10 * lu), k * (40 + 10 * lu)]], 1, col, 4)
        }
      }
    }
  }
})

add({
  id: 'pk-mark-exclaim',
  name: '注意感叹号',
  box: [170, 200],
  at: [0.84, 0.24],
  kw: '感叹号 注意 警告 重要 提醒 小心 ! 当心',
  note: '黄色圆角三角警示牌弹出，黑色感叹号从上往下「笃」地落进牌里，整块牌像被敲一样上下颤两下，旁边甩出强调线',
  params: [pText('text', '文字', '注意'), pColor('accent', '牌色', HL)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', HL)
    const e = s.still ? 1 : ease.back(s.in(0.3), 2)
    const du = s.still ? 1 : ease.in2(seg(t, 0.35, 0.55))
    const wob = s.still ? 0 : Math.sin(seg(t, 0.55, 1) * PI * 4) * 0.06 * (1 - seg(t, 0.55, 1))
    c.save()
    c.translate(0, -10)
    K.scaleAt(c, 0, 50, Math.max(0.001, e), Math.max(0.001, e) * (1 + wob))
    const tri = (): void => K.roundPoly(c, [[0, -70], [70, 50], [-70, 50]], 14)
    cut(s, tri, { w: 5 })
    tri()
    fill(c, lg(c, 0, -70, 0, 50, shade(col, 0.4), col, shade(col, -0.2)))
    K.roundPoly(c, [[0, -54], [56, 40], [-56, 40]], 9)
    stroke(c, INK, 3)
    K.gloss(s, tri, -70, -10, 0.35)
    if (du > 0) {
      const y = K.lerp(-110, 0, du)
      c.save()
      c.beginPath()
      c.rect(-80, -60, 160, 120)
      c.clip()
      rr(c, -7, y - 34, 14, 40, 7)
      fill(c, INK)
      K.circ(c, 0, y + 20, 7.5)
      fill(c, INK)
      c.restore()
    }
    c.restore()
    const lu = s.still ? 1 : ease.out3(seg(t, 0.55, 0.75))
    for (const d of [-1, 1]) {
      for (let i = 0; i < 2; i += 1) {
        const a = -PI / 2 + d * (0.7 + i * 0.4)
        marker(s, [[Math.cos(a) * 84, -20 + Math.sin(a) * 84], [Math.cos(a) * (84 + 14 * lu), -20 + Math.sin(a) * (84 + 14 * lu)]], lu, INK, 4, false)
      }
    }
    note(s, s.str('text', '注意'), 0, 76, 24, INK, 120)
  }
})

add({
  id: 'pk-mark-doubt',
  name: '存疑问号',
  box: [190, 200],
  at: [0.8, 0.26],
  kw: '问号 存疑 疑问 待确认 不确定 质疑 ? 打问号 求证',
  note: '马克笔一笔写出一个大问号（先弯钩、再点），写完问号左右歪头晃，旁边冒出两个小问号一高一低，下方手写「待确认」',
  params: [pText('text', '文字', '待确认'), pColor('accent', '笔色', '#FF8A1F')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', '#FF8A1F')
    const hook: Pt[] = [...K.arcPts(0, -36, 30, 30, PI * 1.05, PI * 2.25, 30), [8, -6], [0, 10], [0, 22]]
    const u = s.still ? 1 : ease.io2(seg(t, 0.15, 0.75))
    const tilt = s.still ? 0.08 : t > 0.9 ? Math.sin((t - 0.9) * 3) * 0.14 : 0
    c.save()
    K.rotAt(c, 0, 40, tilt)
    marker(s, hook, u, col, 13)
    const du = s.still ? 1 : ease.back(seg(t, 0.75, 0.95), 3)
    if (du > 0) {
      c.save()
      K.scaleAt(c, 0, 46, Math.max(0.001, du))
      c.save()
      K.shadow(s, 'rgba(0,0,0,0.3)', 6, 2)
      K.circ(c, 0, 46, 11)
      fill(c, '#FFFFFF')
      c.restore()
      K.circ(c, 0, 46, 7.5)
      fill(c, col)
      c.restore()
    }
    c.restore()
    const qs: Array<[number, number, number, number]> = [[-58, -50, 26, 1.0], [60, -16, 20, 1.2]]
    for (const [x, y, sz, t0] of qs) {
      const e = s.still ? 1 : ease.back(seg(t, t0, t0 + 0.3), 2.4)
      if (e <= 0) continue
      c.save()
      K.scaleAt(c, x, y, Math.max(0.001, e))
      c.translate(0, s.still ? 0 : Math.sin(t * 3 + x) * 3)
      note(s, '?', x, y, sz, col, 30)
      c.restore()
    }
    note(s, s.str('text', '待确认'), 0, 84, 22, '#FFFFFF', 140)
  }
})

add({
  id: 'pk-mark-pin-drop',
  name: '图钉标记',
  box: [180, 200],
  at: [0.5, 0.4],
  kw: '图钉 钉住 标记 置顶 记住 收藏 便签 pin',
  note: '红色图钉从上方掉下「噔」地扎进便签纸，便签被钉得一抖、卷角回弹，纸面上手写「记下来」，图钉投下小阴影',
  params: [pText('text', '文字', '记下来'), pColor('accent', '图钉色', RED)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', RED)
    const pe = s.still ? 1 : ease.back(s.in(0.3), 1.6)
    const hit = 0.6
    const du = s.still ? 1 : ease.in2(seg(t, 0.25, hit))
    const jolt = s.still ? 0 : Math.sin(seg(t, hit, hit + 0.4) * PI * 3) * 0.06 * (1 - seg(t, hit, hit + 0.4))
    c.save()
    c.translate(0, 16)
    K.rotAt(c, 0, -56, jolt - 0.04)
    K.scaleAt(c, 0, 0, Math.max(0.001, pe))
    const paper = (): void => {
      c.beginPath()
      c.moveTo(-64, -64)
      c.lineTo(64, -64)
      c.lineTo(64, 40)
      c.quadraticCurveTo(60, 64, 36, 64)
      c.lineTo(-64, 64)
      c.closePath()
    }
    cut(s, paper, { w: 3.5 })
    paper()
    fill(c, lg(c, 0, -64, 0, 64, '#FFF6A8', HL))
    K.poly(c, [64, 40, 36, 64, 40, 44])
    fill(c, shade(HL, -0.2))
    for (let i = 0; i < 3; i += 1) {
      c.beginPath()
      c.moveTo(-50, -20 + i * 26)
      c.lineTo(50, -20 + i * 26)
      stroke(c, rgba(INK, 0.12), 1.2)
    }
    note(s, s.str('text', '记下来'), 0, 10, 28, INK, 110)
    c.restore()
    if (du > 0) {
      const y = K.lerp(-150, -46, du)
      c.save()
      c.globalAlpha *= 0.3 * du
      K.ell(c, 6, -36, 12 * du, 4 * du)
      fill(c, '#000000')
      c.restore()
      c.save()
      c.translate(0, y)
      c.rotate(0.2)
      rr(c, -1.5, 0, 3, 16, 1.5)
      fill(c, K.chrome(c, 0, 16))
      K.ell(c, 0, -2, 16, 6)
      fill(c, shade(col, -0.3))
      rr(c, -8, -18, 16, 16, 4)
      fill(c, lg(c, -8, 0, 8, 0, shade(col, -0.2), shade(col, 0.35), col))
      K.ell(c, 0, -20, 15, 7)
      fill(c, K.rg(c, -4, -22, 1, 15, shade(col, 0.6), col))
      c.restore()
    }
  }
})

add({
  id: 'pk-mark-bookmark',
  name: '收藏书签',
  box: [170, 200],
  at: [0.86, 0.2],
  kw: '收藏 书签 马克 保存 稍后看 码住 mark 星标',
  note: '书签丝带从顶部往下展开，展开到底燕尾一弹，中间空心星被「填满」变金并闪光，下方手写「码住」',
  params: [pText('text', '文字', '码住'), pColor('accent', '书签色', PINK)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', PINK)
    const u = s.still ? 1 : ease.out3(seg(t, 0.1, 0.6))
    const bounce = s.still ? 0 : Math.sin(seg(t, 0.6, 0.9) * PI) * 6
    const h = 130 * u + bounce
    const top = -86
    c.save()
    const bm = (): void => K.poly(c, [-36, top, 36, top, 36, top + h, 0, top + h - 26 * u, -36, top + h])
    cut(s, bm, { w: 4 })
    bm()
    fill(c, lg(c, -36, 0, 36, 0, shade(col, -0.25), shade(col, 0.3), col, shade(col, -0.3)))
    rr(c, -36, top, 72, 8, 0)
    fill(c, shade(col, -0.4))
    c.restore()
    const su = s.still ? 1 : seg(t, 0.65, 0.95)
    if (u > 0.6) {
      const sc = su > 0 ? K.popScale(su, 0.7, 2.2) : 1
      c.save()
      K.scaleAt(c, 0, -20, sc)
      K.star(c, 0, -20, 22, 9.5)
      if (su > 0) {
        fill(c, K.rg(c, -4, -24, 1, 24, '#FFFFFF', '#FFD23A', '#E0A01A'))
        K.star(c, 0, -20, 22, 9.5)
        stroke(c, '#FFFFFF', 2.4)
      } else stroke(c, '#FFFFFF', 3)
      c.restore()
      if (!s.still) K.sparks(s, { n: 8, y: -20, t0: 0.7, dur: 0.5, r0: 20, r1: 52, size: 3, colors: ['#FFD23A', '#FFFFFF'], kind: 'star', seed: 9 })
    }
    const te = s.still ? 1 : ease.back(seg(t, 0.9, 1.2), 2)
    if (te > 0) {
      c.save()
      K.scaleAt(c, 0, 76, Math.max(0.001, te))
      note(s, s.str('text', '码住'), 0, 76, 26, INK, 120)
      c.restore()
    }
  }
})

// ── 静态 ─────────────────────────────────────────────────────────────

/** 胶囊徽标：左侧圆标 + 文字 */
function badgePill(s: S, icon: 'ok' | 'no', str: string, col: string, w = 170): void {
  const c = s.c
  const p = (): void => rrc(c, 0, 0, w, 56, 28)
  cut(s, p, { w: 4.5 })
  p()
  fill(c, lg(c, 0, -28, 0, 28, shade(col, 0.3), col, shade(col, -0.2)))
  K.gloss(s, p, -28, -2, 0.35)
  K.circ(c, -w / 2 + 28, 0, 20)
  fill(c, '#FFFFFF')
  if (icon === 'ok') marker(s, tick(-w / 2 + 28, 1, 22), 1, col, 5, false)
  else {
    marker(s, [[-w / 2 + 20, -8], [-w / 2 + 36, 8]], 1, col, 5, false)
    marker(s, [[-w / 2 + 36, -8], [-w / 2 + 20, 8]], 1, col, 5, false)
  }
  text(s, str, 18, 1, { size: 22, font: F.hei, weight: 900, fill: '#FFFFFF', st: [[shade(col, -0.4), 3]], sp: 2, maxW: w - 70 })
}

add({
  id: 'pk-mark-ok-pill',
  name: '✓ 正确',
  still: true,
  box: [190, 90],
  at: [0.8, 0.14],
  kw: '正确 对 ✓ 通过 正确答案 OK 绿勾',
  note: '薄荷绿胶囊徽标，左侧白圆里绿色对勾，右侧白字「正确」，顶部高光',
  params: [pText('text', '文字', '正确'), pColor('accent', '底色', MINT)],
  draw: (s) => badgePill(s, 'ok', s.str('text', '正确'), s.col('accent', MINT))
})

add({
  id: 'pk-mark-no-pill',
  name: '✗ 错误',
  still: true,
  box: [190, 90],
  at: [0.8, 0.14],
  kw: '错误 错 ✗ 不对 错误答案 NO 红叉',
  note: '红色胶囊徽标，左侧白圆里红叉，右侧白字「错误」，顶部高光',
  params: [pText('text', '文字', '错误'), pColor('accent', '底色', RED)],
  draw: (s) => badgePill(s, 'no', s.str('text', '错误'), s.col('accent', RED))
})

add({
  id: 'pk-mark-tip',
  name: '小贴士',
  still: true,
  box: [220, 130],
  at: [0.24, 0.8],
  kw: '小贴士 tips 提示 小技巧 建议 温馨提示 灯泡',
  note: '白底圆角卡左侧黄色竖条，灯泡小图标 + 粗体「小贴士」标题，下面两行灰色占位线，卡角一点荧光黄胶带',
  params: [pText('text', '标题', '小贴士'), pText('text2', '内容', '记得先备份哦'), pColor('accent', '强调色', HL)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', HL)
    const card = (): void => rrc(c, 0, 0, 200, 100, 14)
    cut(s, card, { w: 4.5 })
    card()
    fill(c, '#FFFFFF')
    c.save()
    card()
    c.clip()
    rr(c, -100, -50, 10, 100, 0)
    fill(c, col)
    c.restore()
    K.circ(c, -62, -18, 14)
    fill(c, K.rg(c, -66, -22, 1, 15, '#FFFFFF', col, shade(col, -0.2)))
    rr(c, -68, -6, 12, 8, 2)
    fill(c, '#9AA3B2')
    text(s, s.str('text', '小贴士'), -38, -18, { size: 20, font: F.hei, weight: 900, fill: INK, align: 'left', maxW: 120 })
    text(s, s.str('text2', '记得先备份哦'), -76, 18, { size: 15, font: F.hei, weight: 700, fill: rgba(INK, 0.7), align: 'left', maxW: 160 })
    c.save()
    c.translate(84, -46)
    c.rotate(0.6)
    rrc(c, 0, 0, 44, 16, 2)
    fill(c, rgba(col, 0.8))
    c.restore()
  }
})

add({
  id: 'pk-mark-key-point',
  name: '重点',
  still: true,
  box: [180, 110],
  at: [0.16, 0.2],
  kw: '重点 要点 关键 考点 敲黑板 核心 key',
  note: '樱桃粉斜切标签，白色描边，左边一颗五角星，右边粗字「重点」，标签下方荧光黄手绘双下划线',
  params: [pText('text', '文字', '重点'), pColor('accent', '标签色', PINK)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', PINK)
    c.save()
    c.rotate(-0.06)
    const p = (): void => K.poly(c, [-74, -30, 80, -30, 66, 26, -80, 26])
    cut(s, p, { w: 4.5 })
    p()
    fill(c, lg(c, 0, -30, 0, 26, shade(col, 0.3), col, shade(col, -0.2)))
    K.star(c, -46, -2, 16, 7)
    fill(c, '#FFFFFF')
    text(s, s.str('text', '重点'), 18, -1, { size: 32, font: F.hei, weight: 900, fill: '#FFFFFF', sp: 6, maxW: 110 })
    c.restore()
    marker(s, [[-70, 40], [0, 37], [72, 40]], 1, HL, 5)
    marker(s, [[-56, 49], [10, 46], [60, 49]], 1, HL, 4)
  }
})

add({
  id: 'pk-mark-pushpin-note',
  name: '注意便签',
  still: true,
  box: [170, 180],
  at: [0.84, 0.3],
  kw: '便签 注意 备忘 提醒 note 记住 图钉 待办',
  note: '略微倾斜的薄荷绿便签，顶端蓝色图钉，纸面手写「注意！」与两行波浪线，右下角卷起',
  params: [pText('text', '文字', '注意！'), pColor('accent', '便签色', '#B8F2D8')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#B8F2D8')
    c.save()
    c.rotate(0.06)
    const p = (): void => {
      c.beginPath()
      c.moveTo(-66, -66)
      c.lineTo(66, -66)
      c.lineTo(66, 44)
      c.quadraticCurveTo(62, 66, 40, 66)
      c.lineTo(-66, 66)
      c.closePath()
    }
    cut(s, p, { w: 3.5 })
    p()
    fill(c, lg(c, 0, -66, 0, 66, shade(col, 0.3), col))
    K.poly(c, [66, 44, 40, 66, 44, 46])
    fill(c, shade(col, -0.2))
    note(s, s.str('text', '注意！'), 0, -12, 32, INK, 120)
    for (let r = 0; r < 2; r += 1) {
      const pts: Pt[] = []
      for (let i = 0; i <= 20; i += 1) pts.push([-46 + i * 4.6, 24 + r * 18 + Math.sin(i * 0.9) * 2.4])
      K.smoothOpen(c, pts)
      stroke(c, rgba(INK, 0.4), 2)
    }
    K.ell(c, 4, -62, 10, 4)
    fill(c, 'rgba(0,0,0,0.2)')
    K.circ(c, 0, -68, 10)
    fill(c, K.rg(c, -3, -71, 1, 11, '#BFD6FF', BLUE, shade(BLUE, -0.3)))
    c.restore()
  }
})

add({
  id: 'pk-mark-full-score',
  name: '满分 100',
  still: true,
  box: [180, 170],
  at: [0.8, 0.22],
  kw: '满分 100分 一百分 优秀 A+ 完美 批改 红笔',
  note: '红笔手写的「100」带两道下划线，外面套一个不规则红圈，右上角一枚小红花，像老师批改的满分',
  params: [pText('text', '分数', '100'), pColor('accent', '红笔色', RED)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', RED)
    marker(s, K.scribbleRing(0, -6, 70, 52, 9, 1.1, 60), 1, col, 5)
    text(s, s.str('text', '100'), 0, -10, { size: 58, font: F.hand, weight: 900, fill: col, st: [['#FFFFFF', 10]], sh: ['rgba(0,0,0,0.3)', 6, 2], maxW: 120 })
    marker(s, [[-46, 26], [46, 22]], 1, col, 4.5)
    marker(s, [[-36, 36], [40, 33]], 1, col, 4)
    c.save()
    c.translate(62, -54)
    for (let i = 0; i < 6; i += 1) {
      c.save()
      c.rotate((i / 6) * TAU)
      K.ell(c, 0, -10, 6.5, 10)
      fill(c, i % 2 ? '#FF6B7A' : col)
      c.restore()
    }
    K.circ(c, 0, 0, 6)
    fill(c, HL)
    c.restore()
  }
})

add({
  id: 'pk-mark-done-tag',
  name: 'DONE 完成',
  still: true,
  box: [200, 100],
  at: [0.8, 0.86],
  kw: 'DONE 完成 已完成 搞定 结束 收工 完结',
  note: '深墨色圆角标签，左侧绿色对勾圆点，右侧粗体「DONE」和小字「已完成」，边缘一圈细白描线',
  params: [pText('text', '英文', 'DONE'), pText('text2', '中文', '已完成'), pColor('accent', '勾色', MINT)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', MINT)
    const p = (): void => rrc(c, 0, 0, 180, 62, 14)
    cut(s, p, { w: 4.5 })
    p()
    fill(c, lg(c, 0, -31, 0, 31, '#2E3546', INK))
    rrc(c, 0, 0, 170, 52, 10)
    stroke(c, rgba('#FFFFFF', 0.25), 1.2)
    disc(s, -58, 0, 18, col)
    marker(s, tick(-58, 1, 20), 1, '#FFFFFF', 4, false)
    text(s, s.str('text', 'DONE'), 18, -7, { size: 26, font: F.black, weight: 900, fill: '#FFFFFF', sp: 3, maxW: 110 })
    text(s, s.str('text2', '已完成'), 18, 17, { size: 11, font: F.hei, weight: 800, fill: col, sp: 4, maxW: 110 })
  }
})

add({
  id: 'pk-mark-confirm-box',
  name: '已确认',
  still: true,
  box: [200, 100],
  at: [0.2, 0.86],
  kw: '已确认 确认 勾选框 同意 已阅 ☑ 选中 已核实',
  note: '大号蓝色复选框里一枚白勾、勾尾越出框外，右边手写体「已确认」，下面荧光黄扫一笔',
  params: [pText('text', '文字', '已确认'), pColor('accent', '框色', BLUE)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', BLUE)
    highlight(s, -10, 86, 14, 22, 1, HL, 0.8)
    const b = (): void => rrc(c, -52, 0, 52, 52, 12)
    cut(s, b, { w: 4.5 })
    b()
    fill(c, K.rg(c, -60, -10, 2, 40, shade(col, 0.4), col, shade(col, -0.2)))
    marker(s, [[-68, -2], [-56, 12], [-30, -26]], 1, '#FFFFFF', 7, true)
    note(s, s.str('text', '已确认'), 36, 0, 28, INK, 110)
  }
})

add({
  id: 'pk-mark-circled-number',
  name: '圈号 ①',
  still: true,
  box: [120, 120],
  at: [0.12, 0.3],
  kw: '序号 圈号 ① 第一 编号 要点一 列表 第一点',
  note: '手绘蓝圈里一个粗体数字，圈有起笔收笔交叠的手绘感，外侧一圈淡荧光底，适合做要点序号',
  params: [pText('text', '数字', '1'), pColor('accent', '圈色', BLUE)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', BLUE)
    K.circ(c, 0, 0, 40)
    fill(c, rgba('#FFFFFF', 0.92))
    marker(s, K.scribbleRing(0, 0, 44, 42, 4, 1.12, 50), 1, col, 6)
    text(s, s.str('text', '1'), 0, 2, { size: 50, font: F.black, weight: 900, fill: col, st: [['#FFFFFF', 8]], maxW: 60 })
  }
})

add({
  id: 'pk-mark-caution',
  name: '慎重',
  still: true,
  box: [210, 110],
  at: [0.5, 0.16],
  kw: '慎重 谨慎 慎选 避雷 注意 三思 小心 不推荐',
  note: '橙色警示条：左侧黑底三角感叹号，右侧粗字「慎重」，两端黑黄斜纹，像施工警示牌',
  params: [pText('text', '文字', '慎重'), pColor('accent', '底色', '#FF8A1F')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#FF8A1F')
    const p = (): void => rrc(c, 0, 0, 190, 70, 12)
    cut(s, p, { w: 4.5 })
    p()
    fill(c, lg(c, 0, -35, 0, 35, shade(col, 0.3), col, shade(col, -0.2)))
    for (const d of [-1, 1]) {
      const st = (): void => rr(c, d > 0 ? 70 : -95, -35, 25, 70, 0)
      c.save()
      p()
      c.clip()
      K.stripes(s, st, INK, HL, 10, -0.8)
      c.restore()
    }
    K.roundPoly(c, [[-38, -24], [-12, 20], [-64, 20]], 4)
    fill(c, INK)
    text(s, '!', -38, 6, { size: 22, font: F.black, weight: 900, fill: HL })
    text(s, s.str('text', '慎重'), 22, 1, { size: 30, font: F.hei, weight: 900, fill: INK, sp: 6, maxW: 80 })
  }
})
