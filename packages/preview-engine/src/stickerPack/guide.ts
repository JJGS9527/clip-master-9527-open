/**
 * 指引：箭头、手势、点这里、看这里、聚焦框、路线、下一步这类「引导视线 / 操作」的贴纸。
 *
 * 统一调性：导航指示风——亮青 / 亮橙 / 柠檬黄配墨色描边，几何干净、带运动拖影，
 * 动作有明确方向感：推、指、滑、点、脉冲。坐标与时间约定见 kit.ts。
 */

import type { StickerAssetDef } from '../stickers'
import * as K from './kit'
import { F, PI, TAU, c01, cut, ease, fill, lg, pColor, pText, pack, rgba, rr, rrc, seg, shade, stroke, text, type PackSpec, type Pt, type S } from './kit'

export const GUIDE_STICKERS: StickerAssetDef[] = []
const add = (spec: Omit<PackSpec, 'cat'>): void => {
  GUIDE_STICKERS.push(pack({ ...spec, cat: 'guide' }))
}

const INK = '#0F1720'
const WHITE = '#FFFFFF'
const CYAN = '#19E3FF'
const ORANGE = '#FF8A1F'
const YEL = '#FFE14A'
const GREEN = '#2BE08A'
const RED = '#FF4A4A'

/** 粗箭头（朝 +x，长 len，杆宽 w），中心在杆中点 */
function arrowPath(c: CanvasRenderingContext2D, len: number, w: number, head = 1.9): void {
  const hl = w * 1.5
  const hw = w * head
  K.poly(c, [-len / 2, -w / 2, len / 2 - hl, -w / 2, len / 2 - hl, -hw / 2, len / 2, 0, len / 2 - hl, hw / 2, len / 2 - hl, w / 2, -len / 2, w / 2])
}

/** 立体粗箭头（白刀模 + 渐变 + 厚度） */
function bigArrow(s: S, len: number, w: number, col: string): void {
  const c = s.c
  c.save()
  c.translate(3, 4)
  arrowPath(c, len, w)
  fill(c, shade(col, -0.45))
  c.restore()
  const p = (): void => arrowPath(c, len, w)
  cut(s, p, { w: 4.5 })
  p()
  fill(c, lg(c, 0, -w, 0, w, shade(col, 0.4), col, shade(col, -0.15)))
  K.gloss(s, p, -w, 0, 0.35)
}

/** V 形箭头（朝 +x） */
function chevron(c: CanvasRenderingContext2D, x: number, y: number, k: number): void {
  K.poly(c, [x - k * 0.5, y - k, x + k * 0.5, y, x - k * 0.5, y + k, x - k * 0.05, y + k, x + k * 0.95, y, x - k * 0.05, y - k])
}

/** 标签（墨底亮字胶囊） */
function tag(s: S, str: string, x: number, y: number, col: string, size = 16, maxW = 160): void {
  const c = s.c
  const w = Math.min(maxW, K.measure(s, str, size, F.hei, 900) + size * 1.6)
  const h = size * 2
  const p = (): void => rrc(c, x, y, w, h, h / 2)
  cut(s, p, { w: 3.5 })
  p()
  fill(c, INK)
  text(s, str, x, y + 0.5, { size, font: F.hei, weight: 900, fill: col, maxW: w - 14 })
}

/** 脉冲环（循环） */
function pulse(s: S, x: number, y: number, r0: number, r1: number, col: string, period = 1.2, n = 2): void {
  const c = s.c
  for (let i = 0; i < n; i += 1) {
    const u = s.still ? (i + 0.4) / n : ((s.t / period + i / n) % 1)
    c.save()
    c.globalAlpha *= (1 - u) * 0.9
    K.circ(c, x, y, K.lerp(r0, r1, u))
    stroke(c, col, 4 * (1 - u) + 1)
    c.restore()
  }
}

add({
  id: 'pk-guide-down-bounce',
  name: '往下看',
  box: [170, 200],
  at: [0.5, 0.72],
  kw: '往下看 下方 向下 箭头 看下面 评论区 下滑 下箭头',
  note: '粗壮的亮青色下箭头一下下往下「戳」、带残影拖尾，落点下方圆形光圈随每一戳扩散，上方标签「往下看」',
  params: [pText('text', '文字', '往下看'), pColor('accent', '箭头色', CYAN)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', CYAN)
    const ph = s.still ? 0.6 : (t * 1.5) % 1
    const dy = s.still ? 8 : ph < 0.35 ? ease.in2(ph / 0.35) * 18 : 18 * (1 - ease.out3((ph - 0.35) / 0.65))
    tag(s, s.str('text', '往下看'), 0, -76, col, 15)
    if (!s.still) {
      for (let i = 1; i <= 2; i += 1) {
        c.save()
        c.globalAlpha *= 0.18 * (3 - i)
        c.translate(0, dy - i * 10)
        c.rotate(PI / 2)
        arrowPath(c, 96, 30)
        fill(c, col)
        c.restore()
      }
    }
    c.save()
    c.translate(0, dy)
    c.rotate(PI / 2)
    bigArrow(s, 96, 30, col)
    c.restore()
    const ru = s.still ? 0.4 : seg(ph, 0.3, 0.9)
    if (ru > 0 && ru < 1) {
      c.save()
      c.globalAlpha *= 1 - ru
      K.ell(c, 0, 80, 20 + ru * 30, 6 + ru * 8)
      stroke(c, col, 3)
      c.restore()
    }
  }
})

add({
  id: 'pk-guide-chevrons',
  name: '流动箭头',
  box: [240, 100],
  at: [0.5, 0.5],
  kw: '流动箭头 >>> 箭头 方向 前进 引导 往右 指示 下一步',
  note: '一排五个 V 形箭头从左到右依次亮起、像跑马灯一样循环流动，亮的那个最亮并略微放大，其余渐暗',
  params: [pColor('accent', '箭头色', ORANGE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', ORANGE)
    const n = 5
    for (let i = 0; i < n; i += 1) {
      const x = -84 + i * 42
      const ph = s.still ? i / n : (t * 1.4 - i / n) % 1
      const lit = s.still ? 0.3 + (i / n) * 0.7 : Math.max(0, 1 - Math.abs(((ph + 1) % 1) - 0) * 3)
      const k = 22 * (1 + lit * 0.15)
      c.save()
      K.shadow(s, 'rgba(0,0,0,0.35)', 6, 2)
      chevron(c, x, 0, k + 3)
      fill(c, WHITE)
      c.restore()
      chevron(c, x, 0, k)
      fill(c, K.mix(shade(col, -0.55), col, 0.25 + lit * 0.75))
      if (lit > 0.6) {
        c.save()
        K.glow(s, rgba(col, 0.9), 12)
        chevron(c, x, 0, k)
        fill(c, rgba(shade(col, 0.4), lit))
        c.restore()
      }
    }
  }
})

/** 手（朝上指），点在 (x, y)，借用 kit.hand */
function finger(s: S, x: number, y: number, sc = 1, rot = 0): void {
  K.hand(s, x, y, sc, rot)
}

add({
  id: 'pk-guide-swipe-up',
  name: '上滑',
  box: [180, 230],
  at: [0.5, 0.72],
  kw: '上滑 向上滑 滑动 手势 上划 看更多 下一个 swipe up',
  note: '小手按住屏幕往上滑，指尖后面拖出一道渐隐的亮青光轨，上方三个 ^ 箭头依次亮起，循环；底部标签「上滑看更多」',
  params: [pText('text', '文字', '上滑看更多'), pColor('accent', '光轨色', CYAN)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', CYAN)
    const ph = s.still ? 0.6 : (t * 0.8) % 1
    const u = ease.io2(seg(ph, 0.1, 0.7))
    const a = s.still ? 1 : Math.min(c01(ph / 0.1), 1 - seg(ph, 0.8, 1))
    const y = K.lerp(40, -50, u)
    c.save()
    c.globalAlpha *= a
    rr(c, -7, y, 14, 90 * u + 4, 7)
    fill(c, lg(c, 0, y, 0, y + 90 * u, rgba(col, 0.9), rgba(col, 0)))
    finger(s, 0, y, 1.1, 0)
    c.restore()
    for (let i = 0; i < 3; i += 1) {
      const lit = s.still ? 1 - i * 0.25 : Math.max(0, 1 - Math.abs(((t * 1.6 - (2 - i) / 3) % 1)) * 3)
      c.save()
      c.translate(0, -78 - i * 0)
      c.rotate(-PI / 2)
      chevron(c, i * 14 - 14, 0, 12)
      fill(c, K.mix('#3A4250', col, 0.3 + lit * 0.7))
      c.restore()
    }
    tag(s, s.str('text', '上滑看更多'), 0, 96, col, 14)
  }
})

add({
  id: 'pk-guide-swipe-left',
  name: '左滑',
  box: [250, 150],
  at: [0.5, 0.7],
  kw: '左滑 向左滑 滑动 翻页 下一张 手势 左划 切换',
  note: '小手横向从右往左划过，两张卡片跟着手势一张滑走、一张滑进，底下三个分页圆点跟着切换，循环',
  params: [pText('text', '文字', '左滑查看'), pColor('accent', '强调色', ORANGE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', ORANGE)
    const ph = s.still ? 0.3 : (t * 0.6) % 1
    const u = ease.io3(seg(ph, 0.15, 0.6))
    const page = s.still ? 0 : Math.floor(t * 0.6) % 3
    c.save()
    c.beginPath()
    c.rect(-125, -70, 250, 110)
    c.clip()
    for (const k of [0, 1]) {
      const x = (k - u) * 140
      c.save()
      c.translate(x, -14)
      const cd = (): void => rrc(c, 0, 0, 120, 92, 14)
      cut(s, cd, { w: 3.5 })
      cd()
      fill(c, k === 0 ? lg(c, 0, -46, 0, 46, '#2A3442', INK) : lg(c, 0, -46, 0, 46, shade(col, 0.3), col))
      rr(c, -46, -32, 60, 8, 4)
      fill(c, rgba(WHITE, 0.7))
      rr(c, -46, -16, 80, 6, 3)
      fill(c, rgba(WHITE, 0.35))
      c.restore()
    }
    c.restore()
    const a = s.still ? 1 : Math.min(c01(ph / 0.12), 1 - seg(ph, 0.7, 0.85))
    if (a > 0) {
      const hx = K.lerp(70, -60, u)
      c.save()
      c.globalAlpha *= a
      rr(c, hx, -26, 130 * u * 0.5, 10, 5)
      fill(c, lg(c, hx, 0, hx + 65 * u, 0, rgba(col, 0.9), rgba(col, 0)))
      finger(s, hx, -22, 1, -0.4)
      c.restore()
    }
    for (let i = 0; i < 3; i += 1) {
      const on = i === (page + (u > 0.5 ? 1 : 0)) % 3
      rrc(c, -16 + i * 16, 50, on ? 18 : 8, 8, 4)
      fill(c, on ? col : rgba(WHITE, 0.4))
    }
    text(s, s.str('text', '左滑查看'), 0, 70, { size: 13, font: F.hei, weight: 900, fill: WHITE, st: [[INK, 3]] })
  }
})

add({
  id: 'pk-guide-tap-here',
  name: '点这里',
  box: [200, 200],
  at: [0.5, 0.5],
  kw: '点这里 点击 点我 按这里 触摸 点按 click here tap',
  note: '圆形目标点外两圈脉冲光环不断扩散，小手一下一下点在中心，每点一下中心缩一下并闪白，旁边标签「点这里」',
  params: [pText('text', '文字', '点这里'), pColor('accent', '光环色', YEL)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', YEL)
    const ph = s.still ? 0.5 : (t * 1.2) % 1
    const tapping = !s.still && ph > 0.4 && ph < 0.55
    pulse(s, 0, 0, 14, 70, col, 1.2, 3)
    const p = (): void => K.circ(c, 0, 0, tapping ? 16 : 20)
    cut(s, p, { w: 4 })
    p()
    fill(c, tapping ? WHITE : K.rg(c, -5, -5, 2, 22, shade(col, 0.5), col, shade(col, -0.3)))
    const lift = s.still ? 6 : ph < 0.4 ? (1 - ph / 0.4) * 22 : ph < 0.55 ? 0 : seg(ph, 0.55, 1) * 22
    finger(s, 6, 10 + lift, 1.1, -0.35)
    tag(s, s.str('text', '点这里'), 0, -76, col, 15)
  }
})

add({
  id: 'pk-guide-look-here',
  name: '看这里',
  box: [260, 200],
  at: [0.55, 0.45],
  kw: '看这里 注意看 这里 重点 指向 箭头指向 看 关注这个',
  note: '一条弯弯的粗箭头从左上手写标签处甩出、沿弧线画向右下目标，目标处一个虚线圆圈旋转并脉冲，箭头尖微微往前点',
  params: [pText('text', '文字', '看这里！'), pColor('accent', '箭头色', ORANGE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', ORANGE)
    tag(s, s.str('text', '看这里！'), -66, -70, col, 16)
    const pts = K.bez([-60, -46], [-60, 20], [10, 40], [64, 34], 40)
    const u = s.still ? 1 : ease.io2(seg(t, 0.2, 0.8))
    c.save()
    K.shadow(s, 'rgba(0,0,0,0.35)', 6, 2)
    K.trim(c, pts, u)
    stroke(c, WHITE, 14)
    c.restore()
    K.trim(c, pts, u)
    stroke(c, col, 8)
    if (u > 0.05) {
      const p = K.along(pts, u)
      const nud = s.still ? 0 : u >= 1 ? Math.max(0, Math.sin(t * 5)) * 4 : 0
      c.save()
      c.translate(p.x + Math.cos(p.a) * nud, p.y + Math.sin(p.a) * nud)
      c.rotate(p.a)
      const hd = (): void => K.poly(c, [16, 0, -6, -14, -2, 0, -6, 14])
      cut(s, hd, { w: 3 })
      hd()
      fill(c, col)
      c.restore()
    }
    if (u >= 1 || s.still) {
      c.save()
      c.translate(96, 30)
      c.rotate(s.still ? 0 : t * 1.2)
      c.setLineDash([8, 6])
      K.circ(c, 0, 0, 26)
      stroke(c, WHITE, 3)
      c.restore()
      pulse(s, 96, 30, 20, 44, col, 1.1, 2)
    }
  }
})

add({
  id: 'pk-guide-focus-frame',
  name: '聚焦框',
  box: [240, 180],
  at: [0.5, 0.5],
  kw: '聚焦框 对焦 框选 重点区域 锁定 目标 取景 关注区域',
  note: '四个亮青色直角框角从外围收拢到目标区域，锁定后整框呼吸般微微缩放，中心小十字闪烁，角上小字「FOCUS」',
  params: [pText('text', '标签', 'FOCUS'), pColor('accent', '框色', CYAN)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', CYAN)
    const u = s.still ? 1 : ease.out3(seg(t, 0, 0.5))
    const br = s.still ? 0 : u >= 1 ? Math.sin(t * 4) * 3 : 0
    const W = K.lerp(118, 90, u) + br
    const H = K.lerp(88, 60, u) + br
    const L = 22
    for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      const pts: Pt[] = [[dx * W, dy * (H - L)], [dx * W, dy * H], [dx * (W - L), dy * H]]
      c.save()
      K.shadow(s, 'rgba(0,0,0,0.4)', 5, 1)
      K.trim(c, pts, 1)
      stroke(c, INK, 9, 'square')
      c.restore()
      K.trim(c, pts, 1)
      stroke(c, col, 5, 'square')
    }
    const blink = s.still || Math.floor(t * 3) % 2 === 0
    if (u >= 1 && blink) {
      c.beginPath()
      c.moveTo(-10, 0)
      c.lineTo(10, 0)
      c.moveTo(0, -10)
      c.lineTo(0, 10)
      stroke(c, col, 2.4)
    }
    text(s, s.str('text', 'FOCUS'), -W + 22, -H - 12, { size: 12, font: F.black, weight: 900, fill: col, st: [[INK, 3]], sp: 2 })
  }
})

add({
  id: 'pk-guide-spotlight',
  name: '聚光提示',
  box: [230, 200],
  at: [0.5, 0.5],
  kw: '聚光 高亮 圈出 提示 重点 注意 新功能 引导',
  note: '暗色遮罩中间挖出一个圆形亮区，亮区边缘一圈柔光不断脉冲，右下方引导气泡「新功能在这里」从亮区边上弹出',
  params: [pText('text', '文字', '新功能在这里'), pColor('accent', '光圈色', YEL)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', YEL)
    const e = s.still ? 1 : ease.out3(s.in(0.5))
    const r = 46 * e + (s.still ? 0 : Math.sin(t * 3) * 2)
    c.save()
    c.beginPath()
    K.rrSub(c, -110, -90, 220, 180, 20)
    c.moveTo(-30 + r, -20)
    c.arc(-30, -20, r, 0, TAU, true)
    fill(c, rgba(INK, 0.72))
    c.restore()
    c.save()
    K.glow(s, rgba(col, 0.9), 14)
    K.circ(c, -30, -20, r)
    stroke(c, col, 3)
    c.restore()
    pulse(s, -30, -20, r, r + 26, col, 1.3, 2)
    const be = s.still ? 1 : ease.back(seg(t, 0.5, 0.8), 2)
    if (be > 0) {
      c.save()
      K.scaleAt(c, 20, 50, Math.max(0.001, be))
      const b = (): void => K.bubble(c, -10, 34, 116, 40, 12, 0, 22, 12)
      cut(s, b, { w: 3 })
      b()
      fill(c, WHITE)
      text(s, s.str('text', '新功能在这里'), 48, 54.5, { size: 14, font: F.hei, weight: 900, fill: INK, maxW: 104 })
      c.restore()
    }
  }
})

add({
  id: 'pk-guide-scroll-mouse',
  name: '向下滚动',
  box: [140, 200],
  // 原来默认在 0.86：横屏里下面的「SCROLL」整个掉到画面外
  at: [0.5, 0.72],
  kw: '向下滚动 滚动 鼠标 下滑 scroll 继续看 往下翻 浏览',
  note: '线框鼠标里的滚轮小点一下下往下滑落并淡出，鼠标下方两个 V 箭头交替闪烁，小字「SCROLL」',
  params: [pText('text', '文字', 'SCROLL'), pColor('accent', '滚轮色', CYAN)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', CYAN)
    const m = (): void => rrc(c, 0, -26, 56, 86, 28)
    c.save()
    K.shadow(s, 'rgba(0,0,0,0.4)', 6, 2)
    m()
    stroke(c, INK, 9)
    c.restore()
    m()
    stroke(c, WHITE, 4.5)
    const ph = s.still ? 0.3 : (t * 1.3) % 1
    c.save()
    c.globalAlpha *= 1 - seg(ph, 0.6, 1)
    rrc(c, 0, -50 + ease.io2(ph) * 22, 8, 14, 4)
    fill(c, col)
    c.restore()
    for (let i = 0; i < 2; i += 1) {
      const lit = s.still ? 1 - i * 0.4 : Math.max(0.25, Math.sin((t * 2.6 - i * 0.5) * PI))
      c.save()
      c.translate(0, 34 + i * 16)
      c.rotate(PI / 2)
      chevron(c, 0, 0, 10)
      fill(c, rgba(col, lit))
      c.restore()
    }
    text(s, s.str('text', 'SCROLL'), 0, 84, { size: 12, font: F.black, weight: 900, fill: WHITE, sp: 4, st: [[INK, 3]] })
  }
})

add({
  id: 'pk-guide-route',
  name: '路线导航',
  box: [260, 190],
  at: [0.5, 0.5],
  kw: '路线 导航 路径 从这到那 目的地 地图 前往 指路',
  note: '虚线路径从起点圆点蜿蜒伸向终点，一个发光小点沿路线走动，到终点时红色定位针「啪」地落下并弹一下，起终点各带小标签',
  params: [pText('text', '起点', '起点'), pText('text2', '终点', '目的地'), pColor('accent', '路线色', CYAN)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', CYAN)
    const pts: Pt[] = catmull([[-100, 50], [-50, 10], [-10, 50], [40, 0], [90, -30]])
    const u = s.still ? 1 : ease.io2(seg(t, 0.1, 1.2))
    c.save()
    c.setLineDash([2, 10])
    K.trim(c, pts, u)
    stroke(c, INK, 9)
    K.trim(c, pts, u)
    stroke(c, col, 5)
    c.restore()
    K.circ(c, -100, 50, 9)
    fill(c, WHITE)
    stroke(c, INK, 3)
    text(s, s.str('text', '起点'), -100, 76, { size: 12, font: F.hei, weight: 900, fill: WHITE, st: [[INK, 3]] })
    if (u > 0 && u < 1) {
      const p = K.along(pts, u)
      c.save()
      K.glow(s, rgba(col, 1), 12)
      K.circ(c, p.x, p.y, 7)
      fill(c, WHITE)
      c.restore()
    }
    const pe = s.still ? 1 : seg(t, 1.15, 1.45)
    if (pe > 0) {
      const y = (1 - ease.in2(c01(pe * 1.6))) * -60
      const sq = pe > 0.6 ? Math.sin(seg(pe, 0.6, 1) * PI) * 0.15 : 0
      c.save()
      c.translate(90, -36 + y)
      c.scale(1 + sq, 1 - sq)
      const pin = (): void => K.pin(c, 0, -10, 16)
      cut(s, pin, { w: 3.5 })
      pin()
      fill(c, lg(c, 0, -26, 0, 14, '#FF8A8A', RED))
      K.circ(c, 0, -10, 6)
      fill(c, WHITE)
      c.restore()
      tag(s, s.str('text2', '目的地'), 70, -76, col, 12)
    }
  }
})

/** Catmull-Rom 平滑折线采样 */
function catmull(pts: Pt[], n = 12): Pt[] {
  const out: Pt[] = []
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[Math.max(0, i - 1)]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[Math.min(pts.length - 1, i + 2)]
    for (let k = 0; k < n; k += 1) {
      const u = k / n
      const u2 = u * u
      const u3 = u2 * u
      const f = (a: number, b: number, cc: number, d: number): number => 0.5 * (2 * b + (-a + cc) * u + (2 * a - 5 * b + 4 * cc - d) * u2 + (-a + 3 * b - 3 * cc + d) * u3)
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])])
    }
  }
  out.push(pts[pts.length - 1])
  return out
}
add({
  id: 'pk-guide-compass',
  name: '方向罗盘',
  box: [190, 200],
  at: [0.84, 0.24],
  kw: '罗盘 指南针 方向 导航 北 定位 探索 寻路',
  note: '金属外圈罗盘，红白指针先左右乱晃、阻尼摆动后稳定指向目标方向，刻度圈缓缓反向转动，下方标签「这个方向」',
  params: [pText('text', '文字', '这个方向'), pColor('accent', '指针色', RED)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', RED)
    const target = 0.6
    const a = s.still ? target : target + Math.sin(t * 7) * 1.4 * Math.exp(-t * 1.8)
    c.save()
    c.translate(0, -14)
    const body = (): void => K.circ(c, 0, 0, 66)
    cut(s, body, { w: 4.5 })
    body()
    fill(c, K.chrome(c, -66, 66))
    K.circ(c, 0, 0, 56)
    fill(c, K.rg(c, -10, -10, 4, 60, '#1E2A38', INK))
    c.save()
    c.rotate(s.still ? 0 : -t * 0.15)
    for (let i = 0; i < 36; i += 1) {
      const aa = (i / 36) * TAU
      c.beginPath()
      c.moveTo(Math.cos(aa) * 52, Math.sin(aa) * 52)
      c.lineTo(Math.cos(aa) * (i % 9 === 0 ? 42 : 47), Math.sin(aa) * (i % 9 === 0 ? 42 : 47))
      stroke(c, rgba(WHITE, i % 9 === 0 ? 0.9 : 0.4), i % 9 === 0 ? 2.4 : 1.2)
    }
    ;['N', 'E', 'S', 'W'].forEach((d, i) => {
      const aa = -PI / 2 + i * (PI / 2)
      text(s, d, Math.cos(aa) * 32, Math.sin(aa) * 32 + 1, { size: 12, font: F.black, weight: 900, fill: i === 0 ? col : WHITE })
    })
    c.restore()
    c.save()
    c.rotate(a)
    K.poly(c, [0, -46, 9, 0, -9, 0])
    fill(c, lg(c, -9, 0, 9, 0, shade(col, 0.3), col))
    K.poly(c, [0, 46, 9, 0, -9, 0])
    fill(c, lg(c, -9, 0, 9, 0, '#FFFFFF', '#C9CED8'))
    c.restore()
    K.circ(c, 0, 0, 6)
    fill(c, K.chrome(c, -6, 6))
    c.restore()
    tag(s, s.str('text', '这个方向'), 0, 80, CYAN, 13)
  }
})

add({
  id: 'pk-guide-point-finger',
  name: '手指指向',
  box: [220, 130],
  at: [0.3, 0.5],
  kw: '手指 指向 这边 那边 指 看右边 👉 指示',
  note: '卡通小手横向指向右方，一伸一缩地「点」，指尖前方甩出三道短动感线，手后面跟着标签「看右边」',
  params: [pText('text', '文字', '看右边'), pColor('accent', '强调色', YEL)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', YEL)
    const ph = s.still ? 0.5 : (t * 1.6) % 1
    const dx = Math.sin(ph * TAU) * 8
    tag(s, s.str('text', '看右边'), -74, 0, col, 15, 70)
    finger(s, 64 + dx, 0, 1.2, PI / 2)
    const a = s.still ? 1 : c01(Math.sin(ph * TAU))
    for (let i = -1; i <= 1; i += 1) {
      c.save()
      c.globalAlpha *= a
      c.beginPath()
      c.moveTo(80 + dx, i * 12)
      c.lineTo(94 + dx + 6 * a, i * 18)
      stroke(c, col, 4)
      c.restore()
    }
  }
})

add({
  id: 'pk-guide-zoom',
  name: '放大细节',
  box: [230, 200],
  at: [0.5, 0.5],
  kw: '放大 放大镜 细节 局部 看清楚 特写 zoom 仔细看',
  note: '放大镜从左下滑到目标处，镜片里的网格和小圆点被放大两倍并带轻微畸变，镜框高光一闪，旁边标签「放大看」',
  params: [pText('text', '文字', '放大看'), pColor('accent', '镜框色', ORANGE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', ORANGE)
    const u = s.still ? 1 : ease.out3(seg(t, 0.1, 0.7))
    const x = K.lerp(-70, 10, u)
    const y = K.lerp(60, -10, u)
    const R = 50
    const grid = (k: number): void => {
      for (let i = -6; i <= 6; i += 1) {
        c.beginPath()
        c.moveTo(i * 16 * k, -100)
        c.lineTo(i * 16 * k, 100)
        c.moveTo(-100, i * 16 * k)
        c.lineTo(100, i * 16 * k)
        stroke(c, rgba(WHITE, 0.15), 1)
      }
      K.circ(c, 18 * k, -6 * k, 6 * k)
      fill(c, CYAN)
      K.circ(c, -10 * k, 8 * k, 4 * k)
      fill(c, YEL)
    }
    c.save()
    c.translate(10, -10)
    c.save()
    c.beginPath()
    c.rect(-110, -90, 220, 180)
    c.clip()
    grid(1)
    c.restore()
    c.restore()
    c.save()
    c.translate(x, y)
    c.save()
    c.rotate(0.8)
    rr(c, R - 4, -10, 64, 20, 9)
    fill(c, lg(c, 0, -10, 0, 10, shade(col, 0.3), col, shade(col, -0.3)))
    c.restore()
    K.circ(c, 0, 0, R)
    fill(c, rgba('#0B1A2A', 0.9))
    c.save()
    K.circ(c, 0, 0, R)
    c.clip()
    c.scale(2, 2)
    c.translate(10 - x, -10 - y)
    grid(1)
    c.restore()
    K.circ(c, 0, 0, R)
    stroke(c, WHITE, 9)
    K.circ(c, 0, 0, R)
    stroke(c, col, 5)
    c.beginPath()
    c.arc(0, 0, R - 9, PI * 1.1, PI * 1.45)
    stroke(c, rgba(WHITE, 0.6), 4)
    c.restore()
    if (u >= 1) tag(s, s.str('text', '放大看'), 80, -70, col, 13)
  }
})

add({
  id: 'pk-guide-next-step',
  name: '下一步',
  box: [230, 110],
  at: [0.75, 0.85],
  kw: '下一步 继续 next 前进 进入 开始 按钮 跳转',
  note: '亮橙胶囊按钮「下一步」，右端圆形箭头槽里的箭头不断往右冲出又从左边回来，按钮表面周期扫光，底边一道进度细线循环填满',
  params: [pText('text', '文字', '下一步'), pColor('accent', '按钮色', ORANGE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', ORANGE)
    const e = s.still ? 1 : ease.back(s.in(0.35), 1.6)
    c.save()
    K.scaleAt(c, 0, 0, Math.max(0.001, e))
    const b = (): void => rrc(c, 0, 0, 200, 58, 29)
    cut(s, b, { w: 4.5 })
    b()
    fill(c, lg(c, 0, -29, 0, 29, shade(col, 0.3), col, shade(col, -0.2)))
    K.glint(s, b, s.still ? -1 : seg(s.ph(2, 0.2), 0, 0.4), 110, 12, 0.7)
    text(s, s.str('text', '下一步'), -20, 1, { size: 22, font: F.hei, weight: 900, fill: WHITE, sp: 4, maxW: 120 })
    K.circ(c, 70, 0, 21)
    fill(c, WHITE)
    c.save()
    K.circ(c, 70, 0, 21)
    c.clip()
    const ph = s.still ? 0.5 : (t * 1.2) % 1
    const ax = K.lerp(-30, 30, ease.io2(ph))
    c.translate(70 + ax, 0)
    bigArrowFlat(c, col)
    c.translate(-60, 0)
    bigArrowFlat(c, col)
    c.restore()
    const pu = s.still ? 0.7 : (t * 0.4) % 1
    rr(c, -80, 22, 140 * pu, 3, 1.5)
    fill(c, rgba(WHITE, 0.8))
    c.restore()
  }
})

function bigArrowFlat(c: CanvasRenderingContext2D, col: string): void {
  chevron(c, -3, 0, 9)
  fill(c, col)
}

add({
  id: 'pk-guide-skip',
  name: '跳过',
  box: [180, 90],
  at: [0.88, 0.1],
  kw: '跳过 skip 跳过片头 跳过广告 倒计时 继续 略过',
  note: '右上角半透明胶囊「跳过 5」，左侧圆环倒计时一秒一秒走完，数字递减到 0 时变成「跳过 ›」并亮起',
  params: [pText('text', '文字', '跳过'), pText('text2', '秒数', '5'), pColor('accent', '环色', WHITE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', WHITE)
    const total = Math.max(1, Number(s.str('text2', '5')) || 5)
    const el = s.still ? total * 0.4 : Math.max(0, t - 0.2)
    const left = Math.max(0, Math.ceil(total - el))
    const done = left <= 0
    const b = (): void => rrc(c, 0, 0, 150, 46, 23)
    cut(s, b, { w: 3, a: 0.2 })
    b()
    fill(c, rgba(INK, done ? 0.9 : 0.7))
    K.circ(c, -50, 0, 14)
    stroke(c, rgba(col, 0.25), 3.5)
    c.beginPath()
    c.arc(-50, 0, 14, -PI / 2, -PI / 2 + TAU * c01(el / total))
    stroke(c, done ? GREEN : col, 3.5)
    text(s, done ? '›' : String(left), -50, done ? -1 : 1, { size: done ? 20 : 13, font: F.black, weight: 900, fill: done ? GREEN : col })
    text(s, s.str('text', '跳过'), 14, 1, { size: 17, font: F.hei, weight: 900, fill: done ? WHITE : rgba(WHITE, 0.75), sp: 4, maxW: 80 })
  }
})

add({
  id: 'pk-guide-drag',
  name: '拖动滑块',
  box: [240, 120],
  at: [0.5, 0.8],
  kw: '拖动 滑块 拖拽 滑动解锁 拉动 调节 进度条 drag',
  note: '小手按住滑块向右拖到底，轨道随之被亮青色填满，滑块到终点「咔」地变成对勾，松手后复位循环',
  params: [pText('text', '文字', '向右拖动'), pColor('accent', '填充色', CYAN)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', CYAN)
    const ph = s.still ? 0.6 : (t * 0.55) % 1
    const u = ease.io2(seg(ph, 0.15, 0.6))
    const done = u >= 1 && ph < 0.9
    const tr = (): void => rrc(c, 0, 0, 220, 52, 26)
    cut(s, tr, { w: 4 })
    tr()
    fill(c, rgba(INK, 0.85))
    rr(c, -110, -26, 52 + 168 * u, 52, 26)
    fill(c, lg(c, -110, 0, 110, 0, rgba(col, 0.4), col))
    c.save()
    c.globalAlpha *= 1 - u
    text(s, s.str('text', '向右拖动'), 20, 1, { size: 15, font: F.hei, weight: 900, fill: rgba(WHITE, 0.7), maxW: 140 })
    c.restore()
    const kx = -84 + 168 * u
    const k = (): void => K.circ(c, kx, 0, 22)
    cut(s, k, { w: 2, blur: 5, oy: 2, edge: WHITE })
    k()
    fill(c, WHITE)
    if (done) {
      K.trim(c, [[kx - 9, 0], [kx - 3, 7], [kx + 10, -8]], 1)
      stroke(c, GREEN, 4)
    } else {
      chevron(c, kx - 4, 0, 7)
      fill(c, col)
      chevron(c, kx + 6, 0, 7)
      fill(c, rgba(col, 0.5))
    }
    if (ph > 0.05 && ph < 0.7) finger(s, kx + 4, 6, 1, -0.2)
  }
})

add({
  id: 'pk-guide-turn-sign',
  name: '转弯指示',
  box: [180, 200],
  at: [0.82, 0.4],
  kw: '转弯 路牌 方向 右转 左转 指示牌 导航 前方',
  note: '蓝色方形路牌立在杆上，牌面白色转弯箭头一节节描出来并在尖端闪烁，路牌轻轻摇晃，下方「前方右转」',
  params: [pText('text', '文字', '前方右转'), pColor('accent', '牌面色', '#2F6BFF')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', '#2F6BFF')
    const sw = s.still ? 0 : Math.sin(t * 2) * 0.03
    c.save()
    K.rotAt(c, 0, 90, sw)
    rr(c, -5, -10, 10, 100, 3)
    fill(c, K.chrome(c, -10, 90))
    const b = (): void => rrc(c, 0, -40, 110, 110, 16)
    cut(s, b, { w: 4.5 })
    b()
    fill(c, lg(c, 0, -95, 0, 15, shade(col, 0.3), col, shade(col, -0.2)))
    rrc(c, 0, -40, 98, 98, 10)
    stroke(c, WHITE, 2.5)
    const pts: Pt[] = [[-12, 0], [-12, -40], ...K.arcPts(8, -40, 20, 20, PI, PI * 1.5, 10), [24, -60]]
    const u = s.still ? 1 : ease.io2(seg(t, 0.2, 0.9))
    K.trim(c, pts, u)
    stroke(c, WHITE, 11, 'butt')
    if (u >= 1) {
      const bl = s.still ? 1 : 0.6 + 0.4 * Math.sin(t * 6)
      c.save()
      c.globalAlpha *= bl
      K.poly(c, [42, -60, 22, -76, 22, -44])
      fill(c, WHITE)
      c.restore()
    }
    c.restore()
    text(s, s.str('text', '前方右转'), 0, 90, { size: 14, font: F.hei, weight: 900, fill: WHITE, st: [[INK, 4]] })
  }
})

add({
  id: 'pk-guide-cursor-click',
  name: '光标点击',
  box: [200, 170],
  at: [0.6, 0.55],
  kw: '光标 鼠标 点击 click 操作演示 教程 点这 指针',
  note: '白色箭头光标从左下滑到目标位置，「咔」地点击：光标缩一下、尖端迸出八道亮橙短线，点击处留下一圈扩散的波纹',
  params: [pColor('accent', '点击色', ORANGE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', ORANGE)
    const u = s.still ? 1 : ease.io3(seg(t, 0.1, 0.65))
    const x = K.lerp(-70, 0, u)
    const y = K.lerp(60, -10, u)
    const P = 1.4
    const cl = s.still ? 0.1 : t < 0.7 ? -1 : ((t - 0.7) % P)
    const down = cl >= 0 && cl < 0.12
    // 整体放大一圈：原来在画面里只有一个小角标大
    c.scale(1.3, 1.3)
    if (cl >= 0) {
      const ru = c01(cl / 0.6)
      if (ru < 1) {
        c.save()
        c.globalAlpha *= 1 - ru
        K.circ(c, 0, -10, 8 + ru * 40)
        stroke(c, col, 3)
        for (let i = 0; i < 8; i += 1) {
          const a = (i / 8) * TAU
          c.beginPath()
          c.moveTo(Math.cos(a) * (14 + ru * 10), -10 + Math.sin(a) * (14 + ru * 10))
          c.lineTo(Math.cos(a) * (24 + ru * 18), -10 + Math.sin(a) * (24 + ru * 18))
          stroke(c, col, 3.4)
        }
        c.restore()
      }
    }
    c.save()
    c.translate(x, y)
    if (down) c.scale(0.86, 0.86)
    c.rotate(-0.15)
    const cur = (): void => K.poly(c, [0, 0, 0, 46, 12, 35, 21, 54, 30, 50, 21, 32, 37, 32])
    cut(s, cur, { w: 3, blur: 6, oy: 3, edge: INK })
    cur()
    fill(c, WHITE)
    c.restore()
  }
})

add({
  id: 'pk-guide-pin-bounce',
  name: '地点标记',
  box: [180, 200],
  at: [0.5, 0.5],
  kw: '定位 地点 标记 位置 在这 地图 打卡 坐标',
  note: '亮橙定位针一跳一跳地落地，每次落地压扁并在地面扩散一圈椭圆波纹，针头内圈白点，上方标签「在这里」',
  params: [pText('text', '文字', '在这里'), pColor('accent', '定位色', ORANGE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', ORANGE)
    const ph = s.still ? 0.98 : (t * 1.1) % 1
    const h = Math.sin(ph * PI) * 40
    const sq = ph > 0.88 || ph < 0.06 ? 0.18 : 0
    const gy = 60
    for (let i = 0; i < 2; i += 1) {
      const u = s.still ? 0.4 + i * 0.3 : ((t * 1.1 + i * 0.5) % 1)
      c.save()
      c.globalAlpha *= 1 - u
      K.ell(c, 0, gy, 14 + u * 44, 4 + u * 12)
      stroke(c, col, 3)
      c.restore()
    }
    c.save()
    c.globalAlpha *= 0.35 * (1 - h / 60)
    K.ell(c, 0, gy, 18 * (1 - h / 80), 5)
    fill(c, '#000000')
    c.restore()
    c.save()
    c.translate(0, gy - h)
    c.scale(1 + sq, 1 - sq)
    const pin = (): void => K.pin(c, 0, -46, 30)
    cut(s, pin, { w: 4.5 })
    pin()
    fill(c, K.rg(c, -8, -54, 3, 36, shade(col, 0.5), col, shade(col, -0.25)))
    K.circ(c, 0, -46, 11)
    fill(c, WHITE)
    c.restore()
    tag(s, s.str('text', '在这里'), 0, -84, col, 14)
  }
})

add({
  id: 'pk-guide-refresh',
  name: '刷新循环',
  box: [170, 190],
  at: [0.5, 0.5],
  kw: '刷新 循环 重来 再看一遍 replay 重新 回放 更新',
  note: '两段弧形箭头首尾相追持续旋转（带加速减速），中心播放三角轻轻呼吸，下方「再看一遍」',
  params: [pText('text', '文字', '再看一遍'), pColor('accent', '箭头色', GREEN)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', GREEN)
    const rot = s.still ? 0.3 : t * TAU * 0.6 + Math.sin(t * TAU * 0.6) * 0.5
    c.save()
    c.translate(0, -12)
    const bg = (): void => K.circ(c, 0, 0, 62)
    cut(s, bg, { w: 4 })
    bg()
    fill(c, rgba(INK, 0.9))
    c.save()
    c.rotate(rot)
    for (let k = 0; k < 2; k += 1) {
      c.save()
      c.rotate(k * PI)
      c.beginPath()
      c.arc(0, 0, 44, 0.2, PI - 0.5)
      stroke(c, col, 9, 'butt')
      const a = PI - 0.5
      c.save()
      c.translate(Math.cos(a) * 44, Math.sin(a) * 44)
      c.rotate(a + PI / 2)
      K.poly(c, [12, 0, -4, -11, -4, 11])
      fill(c, col)
      c.restore()
      c.restore()
    }
    c.restore()
    const br = s.still ? 1 : 1 + Math.sin(t * 4) * 0.06
    c.save()
    c.scale(br, br)
    K.roundPoly(c, [[-9, -14], [-9, 14], [15, 0]], 3)
    fill(c, WHITE)
    c.restore()
    c.restore()
    text(s, s.str('text', '再看一遍'), 0, 76, { size: 16, font: F.hei, weight: 900, fill: WHITE, st: [[INK, 4]] })
  }
})

// ── 静态 ─────────────────────────────────────────────────────────────

add({
  id: 'pk-guide-arrow-right',
  name: '粗箭头 →',
  still: true,
  box: [200, 100],
  at: [0.3, 0.5],
  kw: '箭头 右箭头 → 指向 方向 粗箭头 往右',
  note: '亮橙立体粗箭头指向右，白色刀模边、深色厚度和顶部高光',
  params: [pColor('accent', '箭头色', ORANGE)],
  draw: (s) => bigArrow(s, 170, 40, s.col('accent', ORANGE))
})

add({
  id: 'pk-guide-arrow-curve',
  name: '弯箭头',
  still: true,
  box: [200, 170],
  at: [0.3, 0.5],
  kw: '弯箭头 曲线箭头 回旋 指向 手绘箭头 拐弯',
  note: '亮青色粗弧形箭头从左下绕向右上，末端三角箭头，白边描线',
  params: [pColor('accent', '箭头色', CYAN)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', CYAN)
    const pts = K.arcPts(10, 30, 70, 56, PI * 0.95, PI * 1.85, 30)
    c.save()
    K.shadow(s, 'rgba(0,0,0,0.4)', 6, 2)
    K.trim(c, pts, 1)
    stroke(c, WHITE, 24, 'butt')
    c.restore()
    K.trim(c, pts, 1)
    stroke(c, col, 15, 'butt')
    const e = pts[pts.length - 1]
    const p2 = pts[pts.length - 3]
    const a = Math.atan2(e[1] - p2[1], e[0] - p2[0])
    c.save()
    c.translate(e[0], e[1])
    c.rotate(a)
    const hd = (): void => K.poly(c, [26, 0, -4, -22, -4, 22])
    cut(s, hd, { w: 4 })
    hd()
    fill(c, col)
    c.restore()
  }
})

add({
  id: 'pk-guide-see-below',
  name: '评论区见',
  still: true,
  box: [220, 150],
  at: [0.5, 0.82],
  kw: '评论区见 看评论 往下 置顶评论 评论区 下方 详情见',
  note: '墨色圆角标签「答案在评论区」，下方连着三个由大到小的亮黄下箭头，像在往下指',
  params: [pText('text', '文字', '答案在评论区'), pColor('accent', '箭头色', YEL)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', YEL)
    tag(s, s.str('text', '答案在评论区'), 0, -40, col, 18, 210)
    for (let i = 0; i < 3; i += 1) {
      c.save()
      c.translate(0, 6 + i * 22)
      c.rotate(PI / 2)
      c.save()
      K.shadow(s, 'rgba(0,0,0,0.35)', 5, 2)
      chevron(c, 0, 0, 16 - i * 2 + 3)
      fill(c, WHITE)
      c.restore()
      chevron(c, 0, 0, 16 - i * 2)
      fill(c, rgba(col, 1 - i * 0.25))
      c.restore()
    }
  }
})

add({
  id: 'pk-guide-signpost',
  name: '路标',
  still: true,
  box: [200, 220],
  at: [0.82, 0.5],
  kw: '路标 指示牌 方向牌 岔路 选择 这边 那边 木牌',
  note: '原木立杆上两块箭头木牌一左一右，分别写着两个方向（可改字），木纹和钉子细节',
  params: [pText('text', '左牌', '新手'), pText('text2', '右牌', '进阶'), pColor('accent', '木色', '#C98A4A')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#C98A4A')
    rr(c, -7, -90, 14, 190, 4)
    fill(c, lg(c, -7, 0, 7, 0, shade(col, -0.35), col, shade(col, -0.25)))
    const boards: Array<[number, number, string]> = [[1, -56, s.str('text2', '进阶')], [-1, 4, s.str('text', '新手')]]
    for (const [d, y, str] of boards) {
      c.save()
      c.translate(d * 30, y)
      c.rotate(d * -0.05)
      const b = (): void => K.poly(c, [-d * 56, -20, d * 40, -20, d * 60, 0, d * 40, 20, -d * 56, 20])
      cut(s, b, { w: 4 })
      b()
      fill(c, lg(c, 0, -20, 0, 20, shade(col, 0.25), col, shade(col, -0.2)))
      for (let i = 0; i < 3; i += 1) {
        c.beginPath()
        c.moveTo(-d * 50, -10 + i * 10)
        c.quadraticCurveTo(0, -12 + i * 10, d * 40, -9 + i * 10)
        stroke(c, rgba(shade(col, -0.5), 0.25), 1.2)
      }
      K.circ(c, -d * 44, 0, 3)
      fill(c, '#5A3A1A')
      text(s, str, d * 4, 1, { size: 18, font: F.hei, weight: 900, fill: WHITE, st: [[shade(col, -0.55), 4]], maxW: 80 })
      c.restore()
    }
  }
})

add({
  id: 'pk-guide-step-label',
  name: 'STEP 1',
  still: true,
  box: [200, 90],
  at: [0.18, 0.15],
  kw: 'STEP 步骤 第一步 流程 序号 教程 第几步',
  note: '左边亮青圆角方块写「STEP」与大号数字，右边墨色长条写步骤名，两块拼接成一个步骤标签',
  params: [pText('text', '数字', '1'), pText('text2', '步骤名', '打开设置'), pColor('accent', '方块色', CYAN)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', CYAN)
    const all = (): void => rr(c, -90, -28, 180, 56, 12)
    cut(s, all, { w: 4 })
    all()
    fill(c, INK)
    rr(c, -90, -28, 62, 56, 12)
    fill(c, lg(c, 0, -28, 0, 28, shade(col, 0.3), col))
    rr(c, -40, -28, 12, 56, 0)
    fill(c, col)
    text(s, 'STEP', -59, -12, { size: 9, font: F.black, weight: 900, fill: INK, sp: 2 })
    text(s, s.str('text', '1'), -59, 8, { size: 26, font: F.black, weight: 900, fill: INK })
    text(s, s.str('text2', '打开设置'), 30, 1, { size: 18, font: F.hei, weight: 900, fill: WHITE, maxW: 104 })
  }
})

add({
  id: 'pk-guide-hand-label',
  name: '👉 指示',
  still: true,
  box: [230, 100],
  at: [0.3, 0.5],
  kw: '手指 指示 👉 这边 看这 指向 标注',
  note: '卡通小手横向指向右，手前面一块亮黄标签「重点在右边」，手后带两道动感线',
  params: [pText('text', '文字', '重点在右边'), pColor('accent', '标签色', YEL)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', YEL)
    for (let i = 0; i < 2; i += 1) {
      c.beginPath()
      c.moveTo(-116, -8 + i * 16)
      c.lineTo(-102, -8 + i * 16)
      stroke(c, WHITE, 3.5)
    }
    finger(s, -24, 0, 1.15, PI / 2)
    const str = s.str('text', '重点在右边')
    const w = Math.min(140, K.measure(s, str, 17, F.hei, 900) + 26)
    const p = (): void => rrc(c, 0 + w / 2, 0, w, 40, 10)
    cut(s, p, { w: 4 })
    p()
    fill(c, col)
    text(s, str, w / 2, 1, { size: 17, font: F.hei, weight: 900, fill: INK, maxW: w - 16 })
  }
})

add({
  id: 'pk-guide-corner-arrow',
  name: '角落箭头',
  still: true,
  box: [180, 180],
  at: [0.86, 0.86],
  kw: '角落 右下角 点这里 箭头 按钮在这 购物车 链接 右下',
  note: '一支斜向右下的亮橙粗箭头，箭尾带手写小字「点这里」，适合指向画面角落的按钮',
  params: [pText('text', '文字', '点这里'), pColor('accent', '箭头色', ORANGE)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', ORANGE)
    c.save()
    c.translate(16, 16)
    c.rotate(PI / 4)
    bigArrow(s, 120, 30, col)
    c.restore()
    c.save()
    c.translate(-46, -54)
    c.rotate(-0.12)
    text(s, s.str('text', '点这里'), 0, 0, { size: 24, font: F.hand, weight: 900, fill: WHITE, st: [[INK, 6]], maxW: 110 })
    c.restore()
  }
})

add({
  id: 'pk-guide-dashed-ring',
  name: '虚线圈',
  still: true,
  box: [180, 180],
  at: [0.5, 0.5],
  kw: '虚线圈 圈出 范围 目标 关注区域 框选 标记圆',
  note: '亮青色粗虚线圆圈外再套一圈细实线，右上角一个小加号标记，用来圈出画面里的目标',
  params: [pColor('accent', '圈色', CYAN)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', CYAN)
    c.save()
    K.shadow(s, 'rgba(0,0,0,0.4)', 6, 2)
    c.setLineDash([16, 10])
    K.circ(c, 0, 0, 68)
    stroke(c, col, 7, 'butt')
    c.restore()
    K.circ(c, 0, 0, 78)
    stroke(c, rgba(col, 0.6), 1.6)
    c.save()
    c.translate(58, -58)
    K.circ(c, 0, 0, 14)
    fill(c, INK)
    c.beginPath()
    c.moveTo(-7, 0)
    c.lineTo(7, 0)
    c.moveTo(0, -7)
    c.lineTo(0, 7)
    stroke(c, col, 3)
    c.restore()
  }
})

add({
  id: 'pk-guide-exit-sign',
  name: '出口指示',
  still: true,
  box: [220, 100],
  at: [0.82, 0.12],
  kw: '出口 EXIT 安全出口 离开 结束 下集 指示牌 逃跑',
  note: '绿色安全出口指示牌：奔跑小人 + 门框 + 箭头，右侧「出口 EXIT」双语字',
  params: [pText('text', '中文', '出口'), pText('text2', '英文', 'EXIT'), pColor('accent', '牌面色', '#16A35A')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#16A35A')
    const p = (): void => rrc(c, 0, 0, 200, 74, 8)
    cut(s, p, { w: 4 })
    p()
    fill(c, lg(c, 0, -37, 0, 37, shade(col, 0.25), col))
    rr(c, -86, -26, 30, 52, 2)
    stroke(c, WHITE, 3)
    c.save()
    c.translate(-46, 2)
    K.circ(c, 4, -18, 6)
    fill(c, WHITE)
    c.beginPath()
    c.moveTo(2, -10)
    c.lineTo(-4, 8)
    c.moveTo(-1, -2)
    c.lineTo(-14, -6)
    c.moveTo(0, -4)
    c.lineTo(12, 2)
    c.moveTo(-4, 8)
    c.lineTo(-14, 22)
    c.moveTo(-4, 8)
    c.lineTo(8, 20)
    stroke(c, WHITE, 5)
    c.restore()
    c.save()
    c.translate(-10, 0)
    arrowPath(c, 22, 6, 2.4)
    fill(c, WHITE)
    c.restore()
    text(s, s.str('text', '出口'), 40, -11, { size: 22, font: F.hei, weight: 900, fill: WHITE, maxW: 80 })
    text(s, s.str('text2', 'EXIT'), 40, 16, { size: 15, font: F.black, weight: 900, fill: WHITE, sp: 3, maxW: 80 })
  }
})

add({
  id: 'pk-guide-start-flag',
  name: '起点旗',
  still: true,
  box: [180, 200],
  at: [0.18, 0.7],
  kw: '起点 开始 出发 旗子 START 第一步 起跑 开局',
  note: '金属旗杆上一面黑白格子旗被风吹出波浪，杆底座上方标签「START」',
  params: [pText('text', '文字', 'START'), pColor('accent', '标签色', GREEN)],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', GREEN)
    rr(c, -54, -86, 7, 170, 3)
    fill(c, K.chrome(c, -86, 84))
    K.circ(c, -50.5, -88, 6)
    fill(c, K.gold(c, -94, -82))
    const W = 110
    const H = 72
    const wv = (x: number): number => Math.sin(x * 0.05) * 7
    const flag = (): void => {
      c.beginPath()
      c.moveTo(-47, -80)
      for (let x = 0; x <= W; x += 6) c.lineTo(-47 + x, -80 + wv(x) * (x / W))
      for (let x = W; x >= 0; x -= 6) c.lineTo(-47 + x, -80 + H + wv(x) * (x / W))
      c.closePath()
    }
    cut(s, flag, { w: 3.5 })
    flag()
    fill(c, WHITE)
    c.save()
    flag()
    c.clip()
    const cell = 12
    for (let r = 0; r < 6; r += 1) {
      for (let q = 0; q < 10; q += 1) {
        if ((r + q) % 2) continue
        const x = q * cell
        c.fillStyle = INK
        c.fillRect(-47 + x, -80 + r * cell + wv(x) * (x / W), cell, cell)
      }
    }
    c.restore()
    rrc(c, -50, 84, 40, 10, 4)
    fill(c, '#3A4250')
    tag(s, s.str('text', 'START'), 10, 50, col, 15)
  }
})
