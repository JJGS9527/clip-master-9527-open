/**
 * 口播 · 参考成片贴纸（pk-sy-）：从一位口播剪辑博主的成片里看出来的小贴纸——
 * 蓝色数字键帽、白色加载转圈、手绘喇叭、冷汗滴、红问号、火焰、灵光短线、小雏菊、绿色对勾、笔记本电脑。
 * 都是手写 Canvas 2D（不依赖 emoji 字体），预览和导出一个样。坐标与时间约定见 kit.ts（100 单位 = 画面短边 30%）。
 */

import type { StickerAssetDef } from '../stickers'
import {
  F,
  PI,
  TAU,
  checkPts,
  circ,
  drop,
  ell,
  fill,
  glow,
  lerp,
  lg,
  noShadow,
  noise,
  pColor,
  pText,
  pack,
  popScale,
  rg,
  rgba,
  rrc,
  scaleAt,
  shade,
  stroke,
  text,
  trim,
  type PackSpec
} from './kit'

export const SHIYI_STICKERS: StickerAssetDef[] = []
const add = (spec: Omit<PackSpec, 'cat'>): void => {
  SHIYI_STICKERS.push(pack({ ...spec, cat: 'talk' }))
}

/** 白线条压在画面上：先描一道半透明深色宽线垫底，再描白线 */
function line2(c: CanvasRenderingContext2D, color: string, w: number): void {
  stroke(c, 'rgba(20,22,26,0.38)', w + 4)
  stroke(c, color, w)
}

add({
  id: 'pk-sy-keycap',
  name: '数字键帽',
  box: [100, 100],
  at: [0.5, 0.11],
  kw: '数字 序号 键帽 1 2 3 第一 第二 emoji 按键 方块',
  note: '浅蓝灰键帽 + 白色大数字（参考成片头顶那颗 1️⃣ 2️⃣），弹出后轻轻上下浮。讲第几点时放在头顶',
  params: [pText('text', '数字', '1'), pColor('color', '键帽颜色', '#86A9C6')],
  draw: (s) => {
    const c = s.c
    const col = s.col('color', '#86A9C6')
    const e = popScale(s.in(0.32), 0.2, 2.2)
    c.save()
    c.translate(0, s.osc(1.8) * 1.6)
    scaleAt(c, 0, 0, Math.max(0.001, e))
    drop(s, 0.3, 8, 4)
    rrc(c, 0, 0, 92, 92, 20)
    fill(c, lg(c, 0, -46, 0, 46, shade(col, 0.2), shade(col, -0.22)))
    noShadow(c)
    rrc(c, 0, -3, 76, 74, 16)
    fill(c, lg(c, 0, -40, 0, 34, shade(col, 0.42), shade(col, 0.04)))
    c.save()
    c.globalAlpha *= 0.32
    rrc(c, 0, -27, 58, 14, 7)
    fill(c, '#FFFFFF')
    c.restore()
    text(s, s.str('text', '1'), 0, -1, { size: 58, font: F.black, weight: 900, fill: '#FFFFFF', st: [[rgba(shade(col, -0.5), 0.55), 6]], maxW: 66 })
    c.restore()
  }
})

add({
  id: 'pk-sy-spinner',
  name: '加载转圈',
  box: [110, 110],
  at: [0.72, 0.24],
  kw: '加载 转圈 loading 思考 等待 卡住 脑子转不过来',
  note: '十二道白色短线围成一圈、亮的那道顺时针转（参考成片头侧那个「加载中」），表示在想、卡住了',
  params: [pColor('color', '颜色', '#FFFFFF')],
  draw: (s) => {
    const c = s.c
    const col = s.col('color', '#FFFFFF')
    const e = popScale(s.in(0.28), 0.3, 2)
    c.save()
    scaleAt(c, 0, 0, Math.max(0.001, e))
    const head = s.t * 12 * 1.15
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * TAU - PI / 2
      const age = (((head - i) % 12) + 12) % 12
      const alpha = s.still ? (i < 9 ? 1 - i * 0.08 : 0.25) : 0.22 + 0.78 * Math.max(0, 1 - age / 9)
      c.save()
      c.globalAlpha *= alpha
      c.beginPath()
      c.moveTo(Math.cos(a) * 24, Math.sin(a) * 24)
      c.lineTo(Math.cos(a) * 46, Math.sin(a) * 46)
      c.lineCap = 'round'
      line2(c, col, 8)
      c.restore()
    }
    c.restore()
  }
})

add({
  id: 'pk-sy-megaphone',
  name: '手绘喇叭',
  box: [150, 120],
  at: [0.8, 0.12],
  kw: '喇叭 大声 广播 注意 通知 划重点 线稿 手绘',
  note: '白色线稿小喇叭朝左喊、喇叭口前几道声波一闪一闪，喇叭本身微微抖（参考成片头顶右侧那个）',
  params: [pColor('color', '线条颜色', '#FFFFFF')],
  draw: (s) => {
    const c = s.c
    const col = s.col('color', '#FFFFFF')
    const e = popScale(s.in(0.3), 0.3, 2)
    c.save()
    scaleAt(c, 0, 0, Math.max(0.001, e))
    c.rotate((s.osc(0.22) * 4 * PI) / 180 - 0.18)
    c.lineJoin = 'round'
    c.lineCap = 'round'
    // 喇叭身：小口在右、喇叭口在左
    c.beginPath()
    c.moveTo(38, -13)
    c.lineTo(-24, -34)
    c.lineTo(-24, 34)
    c.lineTo(38, 13)
    c.closePath()
    line2(c, col, 5)
    ell(c, -24, 0, 9, 34)
    line2(c, col, 5)
    c.beginPath()
    c.moveTo(38, -13)
    c.lineTo(46, -13)
    c.lineTo(46, 13)
    c.lineTo(38, 13)
    line2(c, col, 5)
    // 手柄
    c.beginPath()
    c.moveTo(14, 20)
    c.lineTo(20, 40)
    c.lineTo(30, 38)
    c.lineTo(26, 17)
    line2(c, col, 5)
    // 声波
    const ph = s.still ? 0.5 : (s.t * 2.2) % 1
    for (let i = 0; i < 3; i += 1) {
      const a = ((i - 1) * 24 * PI) / 180
      const r0 = 44 + ((ph + i * 0.2) % 1) * 4
      c.save()
      c.globalAlpha *= 0.55 + 0.45 * Math.sin((ph + i / 3) * TAU)
      c.beginPath()
      c.moveTo(-Math.cos(a) * r0, Math.sin(a) * r0)
      c.lineTo(-Math.cos(a) * (r0 + 14), Math.sin(a) * (r0 + 14))
      line2(c, col, 4.5)
      c.restore()
    }
    // 小闪电
    c.beginPath()
    c.moveTo(-40, 44)
    c.lineTo(-30, 52)
    c.lineTo(-38, 56)
    c.lineTo(-27, 66)
    line2(c, col, 4)
    c.restore()
  }
})

add({
  id: 'pk-sy-sweat',
  name: '冷汗滴',
  box: [60, 90],
  at: [0.66, 0.29],
  kw: '汗 冷汗 尴尬 无语 紧张 汗滴 emoji',
  note: '一颗浅蓝色汗滴（带高光）贴在额头 / 嘴角，慢慢往下滑一点再回去（参考成片大嘴特效、记不住那几帧）',
  params: [pColor('color', '颜色', '#7FD8F6')],
  draw: (s) => {
    const c = s.c
    const col = s.col('color', '#7FD8F6')
    const e = popScale(s.in(0.3), 0.2, 2)
    const slide = s.still ? 0 : Math.sin(s.ph(1.6) * PI) * 6
    c.save()
    c.translate(0, slide)
    scaleAt(c, 0, 0, Math.max(0.001, e), Math.max(0.001, e) * (1 + slide * 0.006))
    c.beginPath()
    c.moveTo(0, -40)
    c.bezierCurveTo(6, -26, 26, -6, 26, 14)
    c.bezierCurveTo(26, 30, 14, 40, 0, 40)
    c.bezierCurveTo(-14, 40, -26, 30, -26, 14)
    c.bezierCurveTo(-26, -6, -6, -26, 0, -40)
    c.closePath()
    drop(s, 0.25, 6, 3)
    fill(c, lg(c, 0, -40, 0, 40, shade(col, 0.5), shade(col, -0.12)))
    noShadow(c)
    stroke(c, shade(col, -0.42), 3)
    ell(c, -9, 16, 6, 10, -0.4)
    fill(c, 'rgba(255,255,255,0.85)')
    circ(c, -4, 30, 3)
    fill(c, 'rgba(255,255,255,0.7)')
    c.restore()
  }
})

add({
  id: 'pk-sy-question',
  name: '红问号',
  box: [80, 120],
  at: [0.5, 0.62],
  kw: '问号 疑问 为什么 怎么办 红色 问题',
  note: '一个红色粗问号（白描边）弹出来、左右摇两下（参考成片「那我们该如何去报米」那一帧）',
  params: [pColor('color', '颜色', '#D3263A')],
  draw: (s) => {
    const c = s.c
    const col = s.col('color', '#D3263A')
    const e = popScale(s.in(0.3), 0.2, 2.4)
    c.save()
    scaleAt(c, 0, 0, Math.max(0.001, e))
    c.rotate(s.still ? 0.08 : Math.sin(s.t * 6) * 0.12 * Math.exp(-s.t * 0.8) + 0.06)
    text(s, '?', 0, 0, { size: 118, font: F.black, weight: 900, fill: lg(c, 0, -50, 0, 50, shade(col, 0.15), shade(col, -0.18)), st: [['#FFFFFF', 12]], sh: ['rgba(0,0,0,0.35)', 8, 4] })
    c.restore()
  }
})

/** 一层火苗（k = 大小，ph = 晃动相位） */
function flame(c: CanvasRenderingContext2D, k: number, dy: number, t: number, seed: number, paint: string | CanvasGradient): void {
  const tip = noise(t * 3 + seed, seed) * 9 * k
  const wl = noise(t * 2.4 + 9, seed + 1) * 5 * k
  const wr = noise(t * 2.1 + 3, seed + 2) * 5 * k
  c.beginPath()
  c.moveTo(0, 40 * k + dy)
  c.bezierCurveTo(-34 * k, 34 * k + dy, -36 * k, -4 * k + dy, -12 * k + wl, -22 * k + dy)
  c.bezierCurveTo(-8 * k + wl, -34 * k + dy, tip - 4 * k, -46 * k + dy, tip, -60 * k + dy)
  c.bezierCurveTo(tip + 6 * k, -40 * k + dy, 14 * k + wr, -36 * k + dy, 18 * k + wr, -18 * k + dy)
  c.bezierCurveTo(30 * k, -2 * k + dy, 34 * k, 30 * k + dy, 0, 40 * k + dy)
  c.closePath()
  fill(c, paint)
}

add({
  id: 'pk-sy-fire',
  name: '火焰',
  box: [80, 110],
  at: [0.42, 0.27],
  kw: '火 火焰 燃 生气 上火 斗志 眉毛 emoji',
  note: '三层火苗（红 / 橙 / 黄）一直跳动，外圈带一点光晕（参考成片贴在眉毛上的那团火）',
  params: [],
  draw: (s) => {
    const c = s.c
    const e = popScale(s.in(0.28), 0.2, 2)
    const t = s.still ? 0.6 : s.t
    c.save()
    scaleAt(c, 0, 20, Math.max(0.001, e))
    glow(s, 'rgba(255,110,30,0.7)', 16)
    flame(c, 1, 0, t, 1, lg(c, 0, -60, 0, 40, '#FF7A2A', '#F2361C'))
    noShadow(c)
    flame(c, 0.72, 8, t * 1.2, 4, lg(c, 0, -40, 0, 36, '#FFB43A', '#FF7A1F'))
    flame(c, 0.44, 17, t * 1.4, 7, lg(c, 0, -20, 0, 34, '#FFF4A0', '#FFD23A'))
    c.restore()
  }
})

add({
  id: 'pk-sy-idea',
  name: '灵光短线',
  box: [170, 90],
  at: [0.5, 0.13],
  kw: '灵光 想到了 顿悟 天才 闪光 头顶 线条',
  note: '头顶一圈黄色短线一伸一缩地闪（参考成片「天才」那一帧），表示突然想到 / 很得意',
  params: [pColor('color', '颜色', '#FFE600')],
  draw: (s) => {
    const c = s.c
    const col = s.col('color', '#FFE600')
    const e = popScale(s.in(0.28), 0.4, 2)
    c.save()
    scaleAt(c, 0, 30, Math.max(0.001, e))
    c.lineCap = 'round'
    const n = 7
    for (let i = 0; i < n; i += 1) {
      const a = PI * (1.12 + (0.76 * i) / (n - 1))
      const pulse = s.still ? 1 : 0.75 + 0.25 * Math.sin(s.t * 9 + i * 0.9)
      const r0 = 54
      const len = (16 + (i % 2) * 8) * pulse
      c.beginPath()
      c.moveTo(Math.cos(a) * r0, 40 + Math.sin(a) * r0)
      c.lineTo(Math.cos(a) * (r0 + len), 40 + Math.sin(a) * (r0 + len))
      line2(c, col, 7)
    }
    c.restore()
  }
})

add({
  id: 'pk-sy-daisy',
  name: '小雏菊',
  box: [80, 80],
  at: [0.28, 0.2],
  kw: '雏菊 小花 花 可爱 装饰 白花 vlog',
  note: '一朵白瓣黄心的小雏菊弹出来、慢慢转（参考成片头四周飘的那几朵）。多放几朵、大小错开更像原片；整片飘的用动效「小雏菊 + 星光 + 光斑漂浮」',
  params: [pColor('petal', '花瓣颜色', '#FFFFFF'), pColor('core', '花心颜色', '#FFC928')],
  draw: (s) => {
    const c = s.c
    const e = popScale(s.in(0.3), 0.2, 2.2)
    c.save()
    scaleAt(c, 0, 0, Math.max(0.001, e))
    c.rotate(s.t * 0.7)
    drop(s, 0.2, 5, 2)
    c.fillStyle = s.col('petal', '#FFFFFF')
    for (let i = 0; i < 12; i += 1) {
      c.save()
      c.rotate((i / 12) * TAU)
      ell(c, 0, -22, 6.5, 15)
      c.fill()
      c.restore()
    }
    noShadow(c)
    const core = s.col('core', '#FFC928')
    circ(c, 0, 0, 11)
    fill(c, rg(c, -3, -3, 0, 12, shade(core, 0.35), shade(core, -0.15)))
    c.fillStyle = rgba(shade(core, -0.35), 0.5)
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * TAU
      circ(c, Math.cos(a) * 5, Math.sin(a) * 5, 1.4)
      c.fill()
    }
    c.restore()
  }
})

add({
  id: 'pk-sy-check',
  name: '绿色对勾',
  box: [80, 80],
  at: [0.36, 0.62],
  kw: '对勾 勾 正确 选这个 确认 绿色 ✅',
  note: '绿色圆角方块，白勾一笔画出来（参考成片「✅ 抱班」），表示选这个 / 对的',
  params: [pColor('color', '底色', '#2DBE4E')],
  draw: (s) => {
    const c = s.c
    const col = s.col('color', '#2DBE4E')
    const e = popScale(s.in(0.28), 0.2, 2.2)
    c.save()
    scaleAt(c, 0, 0, Math.max(0.001, e))
    drop(s, 0.25, 6, 3)
    rrc(c, 0, 0, 72, 72, 16)
    fill(c, lg(c, 0, -36, 0, 36, shade(col, 0.18), shade(col, -0.15)))
    noShadow(c)
    trim(c, checkPts(0, 2, 42), s.still ? 1 : lerp(0, 1, Math.min(1, s.in(0.35, 0.18))))
    c.lineJoin = 'round'
    c.lineCap = 'round'
    stroke(c, '#FFFFFF', 9)
    c.restore()
  }
})

add({
  id: 'pk-sy-laptop',
  name: '笔记本电脑',
  box: [180, 140],
  at: [0.5, 0.3],
  kw: '电脑 笔记本 学习 网课 自学 线上 图标',
  note: '粗黑描边的扁平笔记本电脑（青色屏幕、灰色键盘），弹出来（参考成片「学剪辑的渠道」那张）。讲线上 / 自学 / 网课时用',
  params: [pColor('screen', '屏幕颜色', '#7DE9F0')],
  draw: (s) => {
    const c = s.c
    const scr = s.col('screen', '#7DE9F0')
    const e = popScale(s.in(0.32), 0.2, 2)
    const ink = '#1B1B1B'
    c.save()
    scaleAt(c, 0, 0, Math.max(0.001, e))
    c.lineJoin = 'round'
    drop(s, 0.25, 8, 4)
    rrc(c, 0, -18, 132, 88, 10)
    fill(c, ink)
    noShadow(c)
    rrc(c, 0, -18, 112, 68, 4)
    fill(c, lg(c, 0, -52, 0, 16, shade(scr, 0.2), shade(scr, -0.08)))
    c.save()
    c.globalAlpha *= 0.35
    c.beginPath()
    c.moveTo(-40, -52)
    c.lineTo(-10, -52)
    c.lineTo(-44, 16)
    c.lineTo(-56, 16)
    c.lineTo(-56, -30)
    c.closePath()
    fill(c, '#FFFFFF')
    c.restore()
    // 底座 + 键盘
    c.beginPath()
    c.moveTo(-74, 30)
    c.lineTo(74, 30)
    c.lineTo(88, 52)
    c.lineTo(-88, 52)
    c.closePath()
    fill(c, '#E9EDF1')
    stroke(c, ink, 5)
    c.fillStyle = '#9AA3AD'
    for (let r = 0; r < 2; r += 1) {
      for (let i = 0; i < 9; i += 1) {
        const x = -60 + i * 15 + r * 2
        rrc(c, x, 36 + r * 6, 11, 4, 1.5)
        c.fill()
      }
    }
    rrc(c, 0, 48, 30, 3, 1.5)
    fill(c, '#9AA3AD')
    c.restore()
  }
})
