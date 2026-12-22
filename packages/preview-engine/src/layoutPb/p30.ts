/**
 * 排版 · 口播出镜 十二款深蓝布局（「排版参考1/排版/IzfyE.jpg」12 款口播布局：深蓝底 + 半透明玻璃卡 + 白字，效率主题）：
 * 居中人物 + 浮动气泡、人物左侧 + 竖向时间轴、全身出镜 + 底部标题卡、人物 + 大段引用、对角线分割人物与素材、
 * 人物 + 三张横向卡、大数字 + 要点、人物 + 右侧进度环、小圆人物 + 整屏背景素材、人物 + 评论气泡、
 * 极简粗体大字 + 小头像底栏、结尾点赞评论关注。
 * 每张卡上方的「1. 居中人物 + 浮动关键词气泡」这类是图集标注，不做进画面。
 *
 * 量法：参考卡放大 2 倍裁图（_tmp_pb/p30/cNN.png，卡宽 476–484 像素 = 100 单位）。这张图里的卡接近方形，
 * 人物多半就是口播画面本身（人物身后的深蓝就是画面背景）：整屏人物用 host()，左半屏人物用不加 face 的竖条格（右边淡进底色），
 * 装饰按 9:16 画面重新排开（人物的头大约在画面 1/3 高处，装饰跟着人物的位置走）。版面坐标见 elsTalk.ts。
 */
import { rgba, rrSub } from '../stickerPack/kit'
import { type Pt, FONT, line, textW } from './els'
import {
  type D,
  type O,
  type T,
  type TCell,
  type Tail,
  DH,
  HEI,
  arcPts,
  block,
  bubble,
  card,
  dot,
  fullMat,
  host,
  icosOf,
  items,
  kAt,
  mod,
  oval,
  path,
  pcol,
  personEdge,
  popAt,
  rad,
  rect,
  ringPct,
  rise,
  slide,
  talk,
  tico,
  veil,
  who
} from './elsTalk'

const W = '#FFFFFF'
const BLUE = '#3E7BE6'
const SH = 'rgba(0,0,0,0.4)'
/** 玻璃卡：半透明深蓝 + 淡蓝细边 */
const GLASS = 'rgba(34,60,104,0.62)'
const GLASS_EDGE = 'rgba(165,190,235,0.45)'
/** 人像描边：白细边 + 淡蓝光 */
const RING = { col: '#EEF2F8', w: 0.8, shadow: 'rgba(120,160,230,0.4)', blur: 2.8 }

/** 一块整体乘透明度 */
function withA(o: O, a: number, fn: () => void): void {
  if (a <= 0) return
  o.c.save()
  o.c.globalAlpha *= Math.min(1, a)
  fn()
  o.c.restore()
}

/** 一行字元件（字色可调） */
function heading(o: O, t: T, d: D, key: string, label: string, x: number, y: number, size: number, weight: number, delay: number, ink: string, align: 'left' | 'center' | 'right' = 'center', maxW = 90): void {
  mod(o, key, label, () => {
    const col = pcol(o, `${key}Ink`, '字色', ink)
    rise(d.g, kAt(o, delay, 0, 0, 0.55), () => line(d.g, t(key), d.x(x), d.y(y), HEI(size, col, weight, { align, maxW: d.S * maxW, shadow: SH })))
  })
}

/** 一条文案「标题 说明」按第一个空格拆开 */
function split2(s: string): [string, string] {
  const i = s.search(/\s/)
  return i > 0 ? [s.slice(0, i), s.slice(i + 1).trim()] : [s, '']
}

/**
 * 左半屏人物格：上下贴画面边、右边淡进底色，不加 face（格子是整屏高，按人脸推近会推得太近）。
 * 横屏 / 方屏里左边贴住画面左边、跟着 gx 插的缝撑宽（最宽到高的 0.75，不然只剩胸口），右边的装饰挪到人物右边的空里
 */
const halfLeft = (w: number): TCell => who(rect(0, 0, w, DH, { fade: 'right', face: false, snap: 'l', maxA: 0.75 }))

// ═══════════════════════════════════════════════════════════════════
// 01 居中人物 + 浮动关键词气泡：整屏口播，四角四个玻璃气泡（白图标 + 词，尾巴指向人物），胸前一道虚线弧 + 一颗蓝点
// ═══════════════════════════════════════════════════════════════════
type Bub = { x: number; y: number; w: number; tail: Tail; at: number }
const B01: Bub[] = [
  { x: 4.6, y: 24.4, w: 37, tail: 'br', at: 0.78 },
  { x: 60.6, y: 36.2, w: 35.4, tail: 'bl', at: 0.18 },
  { x: 2.8, y: 101.5, w: 36.1, tail: 'br', at: 0.79 },
  { x: 61.3, y: 113.6, w: 35.9, tail: 'bl', at: 0.23 }
]
talk({
  id: 'p30-host-bubbles',
  name: '效率提升·居中人物浮动气泡',
  theme: 'abyss',
  a: BLUE,
  texts: [
    ['words', '四个气泡（/ 分隔，左上 / 右上 / 左下 / 右下）', '效率提升/专注方法/时间管理/知识分享'],
    ['icons', '气泡图标', '闪电/目标/时钟/书']
  ],
  cells: [host()],
  over: (o, t, d) => {
    const { g } = d
    mod(o, 'bubbles', '玻璃气泡', () => {
      const ic = icosOf(t('icons'), ['bolt', 'target', 'clock', 'book'])
      const ink = pcol(o, 'bubbleInk', '字色', W)
      const fill = pcol(o, 'bubbleCol', '气泡颜色', GLASS)
      items(t('words'), 4).forEach((s, i) => {
        const b = B01[i]
        const h = 13.2
        const bob = o.thumb ? 0 : Math.sin(o.t * 1.3 + i * 1.7) * 0.8
        popAt(g, kAt(o, 0.15, i, 0.12, 0.5), d.x(b.x + b.w / 2), d.y(b.y + bob), () => {
          bubble(g, d.x(b.x), d.y(b.y - h / 2 + bob), d.S * b.w, d.S * h, 4.4, fill, { edge: GLASS_EDGE, edgeW: 0.22, tail: b.tail, at: b.at, tw: 3.6, th: 3.4, shadow: 'rgba(0,0,0,0.35)' })
          tico(g, ic[i] ?? 'star', d.x(b.x + 6.8), d.y(b.y + bob), 3.1, ink, { solid: i === 0, hole: '#26406A', lw: 0.13 })
          line(g, s, d.x(b.x + 11.8), d.y(b.y + bob + 0.2), HEI(5.1, ink, 700, { align: 'left', maxW: d.S * (b.w - 14) }))
        })
      })
    })
    mod(o, 'arc', '胸前虚线弧 + 蓝点', () => {
      const k = kAt(o, 0.5, 0, 0, 0.8)
      const pts = arcPts(d.x(50), d.y(111.5), d.S * 39, d.S * 21, rad(172), rad(8), 40)
      path(g, pts, pcol(o, 'arcCol', '虚线颜色', 'rgba(120,165,245,0.85)'), 0.32, k, [1.2, 1])
      if (k > 0.5) dot(g, d.x(51.4), d.y(132.5), 2.2, o.a, 2.4)
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 02 人物左侧 + 右侧垂直时间轴：左半屏人物（右边淡进深蓝），中间一根细竖线（四颗蓝点），蓝色编号圆 + 白色粗标题 + 小字
// ═══════════════════════════════════════════════════════════════════
const Y02 = [30, 66, 102, 138]
talk({
  id: 'p30-left-timeline',
  name: '明确目标·人物左侧竖向时间轴',
  theme: 'abyss',
  round: 0,
  a: '#3E6FD0',
  texts: [['steps', '四步（标题 说明 / …）', '明确目标 设定清晰可执行的目标/拆解任务 将大任务拆解为小步骤/专注执行 专注当下，避免多任务/复盘优化 总结复盘，持续精进']],
  cells: [halfLeft(60)],
  // 横屏 / 方屏多出来的宽：大半插在人物和时间轴之间（时间轴落在人物右边那块空的正中），右边留一点
  gx: [
    [40, 2.5],
    [100, 1]
  ],
  over: (o, t, d) => {
    const { g } = d
    mod(o, 'timeline', '竖向时间轴', () => {
      const list = items(t('steps'), 5)
      const ink = pcol(o, 'stepInk', '字色', W)
      const ys = list.map((_, i) => Y02[i] ?? Y02[3] + (i - 3) * 36)
      path(g, [d.p(45.3, ys[0] - 4), d.p(45.3, ys[ys.length - 1] + 4)], 'rgba(170,190,225,0.6)', 0.28, kAt(o, 0.1, 0, 0, 0.9))
      list.forEach((s, i) => {
        const y = ys[i]
        const [head, desc] = split2(s)
        slide(g, kAt(o, 0.25, i, 0.12, 0.5), d.s(8), 0, () => {
          dot(g, d.x(45.3), d.y(y), 1.2, '#5B95F5', 1.6)
          const c = g.c
          c.save()
          c.shadowColor = rgba(o.a, 0.6)
          c.shadowBlur = d.s(2.4)
          c.beginPath()
          c.arc(d.x(54), d.y(y), d.s(4.7), 0, Math.PI * 2)
          c.fillStyle = o.a
          c.fill()
          c.restore()
          line(g, String(i + 1).padStart(2, '0'), d.x(54), d.y(y + 0.2), { size: 4.6, family: FONT.en, weight: 800, color: W, align: 'center' })
          line(g, head, d.x(61.4), d.y(y - 1.9), HEI(5.4, ink, 800, { align: 'left', maxW: d.S * 36, shadow: SH }))
          line(g, desc, d.x(61.4), d.y(y + 5.6), HEI(3.6, rgba(ink, 0.82), 500, { align: 'left', maxW: d.S * 36 }))
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 03 全身出镜 + 底部大标题卡：整屏口播（全身），下面一张深蓝玻璃卡（白色大字 + 一行小字）
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p30-fullbody-card',
  name: '高效执行者·全身出镜底部标题卡',
  theme: 'abyss',
  a: '#0A1A3E',
  texts: [
    ['t', '标题', '如何成为高效的执行者'],
    ['sub', '小字', '3个核心方法，让行动力翻倍']
  ],
  cells: [host()],
  over: (o, t, d) => {
    const { g } = d
    mod(o, 'card', '底部标题卡', () => {
      rise(g, kAt(o, 0.1, 0, 0, 0.55), () => card(g, d.x(3.9), d.y(142.9), d.S * 92.4, d.S * 30.3, 3.2, 'glass', rgba(o.a, 0.8), 'rgba(255,255,255,0.14)'), 6)
    })
    heading(o, t, d, 't', '标题', 50, 153.2, 8.3, 900, 0.3, W, 'center', 86)
    heading(o, t, d, 'sub', '小字', 50, 164.8, 6.3, 600, 0.42, 'rgba(255,255,255,0.92)', 'center', 86)
  }
})

// ═══════════════════════════════════════════════════════════════════
// 04 人物 + 大段引用文案叠加：左半屏人物，右边大引号 + 三行白色粗字 + 反引号 + 署名
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p30-quote',
  name: '真正的自律·人物大段引用',
  theme: 'abyss',
  round: 0,
  a: '#FFFFFF',
  texts: [
    ['q', '引用（\\n 换行）', '真正的自律，\n是把应该做的事，\n变成每天的习惯。'],
    ['by', '署名', '— 詹姆斯·克利尔']
  ],
  cells: [halfLeft(52)],
  gx: [
    [38, 2.7],
    [100, 1]
  ],
  over: (o, t, d) => {
    const { g } = d
    mod(o, 'quote', '引用文案', () => {
      const ink = o.a
      const k = kAt(o, 0.2, 0, 0, 0.7)
      withA(o, k, () => line(g, '“', d.x(40), d.y(56), { size: 16, family: FONT.black, weight: 900, color: ink, align: 'left' }))
      rise(g, kAt(o, 0.3, 0, 0, 0.6), () => block(g, t('q'), d.x(40.5), d.y(86), HEI(7, ink, 900, { align: 'left', maxW: d.S * 57, shadow: SH }), 1.8, Math.min(1, kAt(o, 0.3, 0, 0, 1.1) * 1.3)))
      withA(o, kAt(o, 0.9, 0, 0, 0.5), () => line(g, '”', d.x(93), d.y(120), { size: 16, family: FONT.black, weight: 900, color: ink, align: 'right' }))
    })
    heading(o, t, d, 'by', '署名', 92.6, 134, 5, 600, 1, 'rgba(255,255,255,0.9)', 'right', 54)
  }
})

// ═══════════════════════════════════════════════════════════════════
// 05 对角线分割人物与素材：左上人物、右上素材照，两道白色斜线分开；右下一块深蓝三角写大字 + 小字
// ═══════════════════════════════════════════════════════════════════
const D05: { long: [Pt, Pt]; cut: [Pt, Pt] } = {
  long: [[0, 174], [100, 66]],
  cut: [[31, 0], [57.8, 111.6]]
}
/** 长斜线中间要折的点（像素）：横屏 / 方屏插缝以后两块的交点不在直线上了，过这个点折一下；9:16 里在直线上，不折 */
function bend05(d: D): Pt[] {
  const a = d.p(...D05.long[0])
  const b = d.p(...D05.long[1])
  const m = d.p(...D05.cut[1])
  const off = Math.abs((b[0] - a[0]) * (m[1] - a[1]) - (b[1] - a[1]) * (m[0] - a[0])) / Math.max(1e-6, Math.hypot(b[0] - a[0], b[1] - a[1]))
  return off > 0.5 ? [m] : []
}
talk({
  id: 'p30-diagonal-split',
  name: '今日计划·对角线分割人物与素材',
  theme: 'abyss',
  a: '#FFFFFF',
  round: 0,
  texts: [
    ['t', '大字', '今日计划'],
    ['sub', '小字', '写下3件最重要的事']
  ],
  cells: [
    who({ x: 0, y: 0, w: 57.8, h: 174, shape: 'poly', poly: [[0, 0], [31, 0], [57.8, 111.6], [0, 174]], face: false }),
    { x: 31, y: 0, w: 69, h: 111.6, shape: 'poly', poly: [[31, 0], [100, 0], [100, 66], [57.8, 111.6]], hold: 'image' }
  ],
  // 横屏 / 方屏：人物里插四成不到（人物格最宽到高的 0.8）、素材里插六成多，人物贴左边、素材铺到右边。
  // 插缝以后长斜线在两块的交点（D05.cut[1]，正好在长斜线上）折一下，三角和斜线都过这个点（见 bend05）
  gx: [
    [20, 0.375],
    [70, 0.625]
  ],
  back: (o, d) => {
    // 右下深蓝三角（宽画面里往右铺到画面边）
    const c = o.c
    const xr = 100 + d.ox / d.S + 2
    const [p0, p1] = D05.long
    const yr = p0[1] + ((p1[1] - p0[1]) * (xr - p0[0])) / (p1[0] - p0[0])
    c.save()
    c.beginPath()
    c.moveTo(d.x(p0[0]), d.y(p0[1]))
    for (const m of bend05(d)) c.lineTo(...m)
    c.lineTo(d.x(xr), d.y(yr))
    c.lineTo(d.x(xr), o.h + 2)
    c.lineTo(d.x(p0[0]), o.h + 2)
    c.closePath()
    const lg = c.createLinearGradient(0, d.y(80), 0, d.y(178))
    lg.addColorStop(0, pcol(o, 'triCol', '三角颜色', '#0E2550'))
    lg.addColorStop(1, '#061535')
    c.fillStyle = lg
    c.fill()
    c.restore()
  },
  over: (o, t, d) => {
    const { g } = d
    mod(o, 'cuts', '白色斜线', () => {
      const k = kAt(o, 0.15, 0, 0, 0.7)
      const col = pcol(o, 'cutCol', '颜色', 'rgba(255,255,255,0.92)')
      path(g, [d.p(...D05.cut[0]), d.p(...D05.cut[1])], col, 0.5, k)
      path(g, [d.p(...D05.long[0]), ...bend05(d), d.p(...D05.long[1])], col, 0.5, k)
    })
    heading(o, t, d, 't', '大字', 92.4, 140, 9, 900, 0.35, o.a, 'right', 44)
    heading(o, t, d, 'sub', '小字', 92.4, 153, 5.5, 600, 0.45, 'rgba(255,255,255,0.92)', 'right', 54)
  }
})

// ═══════════════════════════════════════════════════════════════════
// 06 人物 + 3个横向卡片：左半屏人物，右边三张玻璃卡（浅蓝大编号 + 下划线、白色粗标题 + 小字）
// ═══════════════════════════════════════════════════════════════════
const Y06 = [41, 77, 113]
talk({
  id: 'p30-three-cards',
  name: '设定优先级·人物右侧三张卡',
  theme: 'abyss',
  round: 0,
  a: '#8DB4F5',
  texts: [['cards', '三张卡（标题 说明 / …）', '设定优先级 聚焦高价值任务/时间块法 专注时段深耕/复盘机制 每日回顾优化']],
  cells: [halfLeft(52)],
  gx: [
    [38, 2.6],
    [100, 1]
  ],
  over: (o, t, d) => {
    const { g } = d
    mod(o, 'cards', '三张玻璃卡', () => {
      const ink = pcol(o, 'cardInk', '字色', W)
      const fill = pcol(o, 'cardCol', '卡片颜色', GLASS)
      items(t('cards'), 4).forEach((s, i) => {
        const y = Y06[i] ?? Y06[2] + (i - 2) * 36
        const cy = y + 14
        const [head, desc] = split2(s)
        slide(g, kAt(o, 0.2, i, 0.12, 0.5), d.s(10), 0, () => {
          card(g, d.x(40), d.y(y), d.S * 55.9, d.S * 28, 2.8, 'glass', fill, GLASS_EDGE)
          line(g, String(i + 1).padStart(2, '0'), d.x(44.7), d.y(cy - 0.8), { size: 7.3, family: FONT.en, weight: 700, color: o.a, align: 'left' })
          const c = g.c
          c.save()
          c.fillStyle = o.a
          c.fillRect(d.x(44.7), d.y(cy + 4.6), d.S * 9.2, Math.max(1, d.s(0.45)))
          c.restore()
          line(g, head, d.x(58.5), d.y(cy - 3), HEI(5.1, ink, 800, { align: 'left', maxW: d.S * 35 }))
          line(g, desc, d.x(58.5), d.y(cy + 4.2), HEI(4.4, rgba(ink, 0.85), 500, { align: 'left', maxW: d.S * 35 }))
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 07 大数字浮动 + 要点文案：左上一个特大渐变数字「3」+「个」，右边三行勾选 + 一行小字，左下人物（贴画面左下角；人物抠过像时就像参考图那样从角上冒出来）
// ═══════════════════════════════════════════════════════════════════
const Y07 = [62, 76, 90]
talk({
  id: 'p30-big-number',
  name: '3个要点·大数字浮动要点文案',
  theme: 'abyss',
  round: 0,
  a: '#5B8FE8',
  texts: [
    ['num', '大数字', '3'],
    ['unit', '数字后面的字', '个'],
    ['checks', '勾选三行（/ 分隔）', '明确目标/分解行动/立即执行'],
    ['sub', '小字', '让每一分钟都有价值']
  ],
  // 人物贴画面左下角（横屏 / 方屏里左边贴住画面左边、撑宽到高的 0.75）；大数字和勾选整块挪到人物右边那块空的正中
  cells: [who(rect(0, 84, 50, DH - 84, { snap: 'l', maxA: 0.75 }))],
  gx: [
    [5, 1.9],
    [100, 1]
  ],
  over: (o, t, d) => {
    const { g } = d
    mod(o, 'num', '大数字', () => {
      const k = kAt(o, 0.1, 0, 0, 0.6)
      if (k <= 0) return
      const c = g.c
      const s = 1 - 0.25 * (1 - Math.min(1, k * 1.2))
      c.save()
      c.globalAlpha *= Math.min(1, k * 1.5)
      c.translate(d.x(9), d.y(60))
      c.scale(s, s)
      c.textBaseline = 'alphabetic'
      c.textAlign = 'left'
      const size = d.s(44)
      c.font = `900 ${size}px ${FONT.black}`
      const lg = c.createLinearGradient(0, -size * 0.75, 0, 0)
      lg.addColorStop(0, pcol(o, 'numTop', '数字颜色（上）', '#D4E4FD'))
      lg.addColorStop(1, o.a)
      c.shadowColor = rgba(o.a, 0.5)
      c.shadowBlur = d.s(3)
      c.fillStyle = lg
      const num = t('num')
      c.fillText(num, 0, 0)
      const nw = c.measureText(num).width
      c.font = `900 ${d.s(16)}px ${FONT.hei}`
      c.fillText(t('unit'), nw + d.s(1.5), -d.s(4))
      c.restore()
    })
    mod(o, 'checks', '勾选三行', () => {
      const ink = pcol(o, 'checkInk', '字色', W)
      items(t('checks'), 4).forEach((s, i) => {
        const y = Y07[i] ?? Y07[2] + (i - 2) * 14
        slide(g, kAt(o, 0.35, i, 0.1, 0.5), d.s(8), 0, () => {
          tico(g, 'check', d.x(55.6), d.y(y), 3.3, ink, { lw: 0.15 })
          line(g, s, d.x(62), d.y(y + 0.2), HEI(5.2, ink, 800, { align: 'left', maxW: d.S * 34, shadow: SH }))
        })
      })
    })
    heading(o, t, d, 'sub', '小字', 52.8, 106, 4.4, 600, 0.7, 'rgba(255,255,255,0.88)', 'left', 44)
  }
})

// ═══════════════════════════════════════════════════════════════════
// 08 人物居中 + 右侧进度清单：左半屏人物，右边四行（白字 + 进度环，最后一环 100% 发蓝光）
// ═══════════════════════════════════════════════════════════════════
const Y08 = [40, 70, 100, 130]
talk({
  id: 'p30-progress-rings',
  name: '目标设定·人物右侧进度清单',
  theme: 'abyss',
  round: 0,
  a: '#4D8BF0',
  texts: [
    ['rows', '四行（/ 分隔）', '目标设定/任务拆解/专注执行/复盘优化'],
    ['pcts', '进度（/ 分隔，0–100）', '30/60/90/100']
  ],
  cells: [halfLeft(60)],
  gx: [
    [45, 2.3],
    [100, 1]
  ],
  over: (o, t, d) => {
    const { g } = d
    mod(o, 'rings', '进度清单', () => {
      const ink = pcol(o, 'rowInk', '字色', W)
      const pcts = items(t('pcts'), 6).map((v) => Math.max(0, Math.min(100, Number(v) || 0)))
      items(t('rows'), 4).forEach((s, i) => {
        const y = Y08[i]
        const p = pcts[i] ?? 0
        const full = p >= 100
        const k = kAt(o, 0.25, i, 0.15, 0.9)
        withA(o, Math.min(1, k * 2), () => {
          line(g, s, d.x(55), d.y(y - (full ? 3 : 1)), HEI(4.9, ink, 800, { align: 'left', maxW: d.S * 20, shadow: SH }))
          if (full) line(g, '100%', d.x(55), d.y(y + 5), HEI(4.4, rgba(ink, 0.85), 600, { align: 'left' }))
          const c = g.c
          if (full) {
            c.save()
            c.shadowColor = rgba(o.a, 0.8)
            c.shadowBlur = d.s(3)
            ringPct(g, d.x(86.2), d.y(y), 8.2, p / 100, o.a, rgba(o.a, 0.35), 1.5, k)
            c.restore()
          } else ringPct(g, d.x(86.2), d.y(y), 8.2, p / 100, 'rgba(255,255,255,0.95)', 'rgba(255,255,255,0.22)', 1.4, k)
          line(g, `${Math.round(p * Math.min(1, k * 1.2))}%`, d.x(86.2), d.y(y + 0.2), HEI(4.6, full ? '#BFD6FF' : ink, 800, { align: 'center', maxW: d.S * 12 }))
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 09 小圆形人物 + 全背景素材：整屏素材照当背景，上方一个白边小圆人像压在上面；下面一截深色渐层 + 大白字 + 一行小字
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p30-small-circle-bg',
  name: '工具推荐·小圆人物整屏背景素材',
  theme: 'abyss',
  a: '#061535',
  texts: [
    ['t', '大字', '工具推荐'],
    ['sub', '小字', '提升效率的5款神器']
  ],
  // 人像小圆压在整屏素材上（人物格不从整屏缩进来，最后画）
  cells: [who(oval(50, 40, 40, 40, { travel: false })), fullMat({ hold: 'laptop' })],
  over: (o, t, d) => {
    const { g } = d
    mod(o, 'shade', '底部渐层', () => {
      const k = kAt(o, 0.2, 0, 0, 0.6)
      withA(o, k, () => {
        const c = g.c
        const y0 = d.y(124)
        const lg = c.createLinearGradient(0, y0, 0, o.h)
        lg.addColorStop(0, rgba(o.a, 0))
        lg.addColorStop(0.45, rgba(o.a, 0.72))
        lg.addColorStop(1, rgba(o.a, 0.92))
        c.fillStyle = lg
        c.fillRect(0, y0, o.w, o.h - y0)
      })
    })
    personEdge(o, d, { col: '#FFFFFF', w: 1.1, shadow: 'rgba(0,0,0,0.35)', blur: 3 })
    heading(o, t, d, 't', '大字', 50, 151, 7.8, 900, 0.35, W, 'center', 80)
    heading(o, t, d, 'sub', '小字', 50, 164, 5, 600, 0.45, 'rgba(255,255,255,0.92)', 'center', 80)
  }
})

// ═══════════════════════════════════════════════════════════════════
// 10 人物 + 聊天评论气泡：左半屏人物，右边四条玻璃评论（气泡左边一个深色圆头像，气泡里用户名 + 评论），最下一条输入框（发送箭头）
// ═══════════════════════════════════════════════════════════════════
const Y10 = [22, 49, 76, 103]
talk({
  id: 'p30-comments',
  name: '评论区·人物聊天评论气泡',
  theme: 'abyss',
  round: 0,
  a: '#4D8BF0',
  texts: [
    ['comments', '四条评论（用户名 评论 / …）', '用户A 非常实用，收藏了！/用户B 第三点太关键了👍/用户C 已经开始实践啦～/用户D 期待下一期内容！'],
    ['input', '输入框提示', '欢迎评论区交流你的方法...']
  ],
  cells: [halfLeft(50)],
  gx: [
    [35, 2.8],
    [100, 1]
  ],
  over: (o, t, d) => {
    const { g } = d
    mod(o, 'comments', '评论气泡', () => {
      const ink = pcol(o, 'commentInk', '字色', W)
      const fill = pcol(o, 'commentCol', '气泡颜色', GLASS)
      const av = pcol(o, 'avatarCol', '头像底色', 'rgba(46,70,114,0.92)')
      items(t('comments'), 5).forEach((s, i) => {
        const y = Y10[i] ?? Y10[3] + (i - 3) * 27
        const [name, msg] = split2(s)
        const tName = HEI(4.3, ink, 800, { align: 'left' })
        const tMsg = HEI(4.3, rgba(ink, 0.92), 500, { align: 'left' })
        const tw = Math.max(textW(g, name, tName), textW(g, msg, tMsg)) / d.S
        const w = Math.min(48, Math.max(26, 7.5 + tw))
        slide(g, kAt(o, 0.2, i, 0.14, 0.5), d.s(10), 0, () => {
          // 头像在气泡左边外面（深色圆 + 白色实心人像）
          const c = g.c
          c.save()
          c.beginPath()
          c.arc(d.x(41.6), d.y(y + 8.5), d.s(4.6), 0, Math.PI * 2)
          c.fillStyle = av
          c.fill()
          c.lineWidth = Math.max(1, d.s(0.22))
          c.strokeStyle = GLASS_EDGE
          c.stroke()
          c.restore()
          tico(g, 'user', d.x(41.6), d.y(y + 8.7), 2.6, ink, { solid: true, hole: av })
          card(g, d.x(47.6), d.y(y), d.S * w, d.S * 17, 3.2, 'glass', fill, GLASS_EDGE)
          line(g, name, d.x(51), d.y(y + 5.4), { ...tName, maxW: d.S * (w - 6) })
          line(g, msg, d.x(51), d.y(y + 12), { ...tMsg, maxW: d.S * (w - 6) })
        })
      })
    })
    mod(o, 'input', '输入框', () => {
      const ink = pcol(o, 'inputInk', '字色', W)
      rise(g, kAt(o, 0.8, 0, 0, 0.5), () => {
        // 两头各自落位（横屏里跨过插缝跟着拉长）
        bubble(g, d.x(5.1), d.y(140 - 5.8), d.x(93.7) - d.x(5.1), d.S * 11.6, 5.8, pcol(o, 'inputCol', '输入框颜色', 'rgba(30,52,92,0.7)'), { edge: GLASS_EDGE, edgeW: 0.22, shadow: 'rgba(0,0,0,0.3)' })
        line(g, t('input'), d.x(9.5), d.y(140.2), HEI(4.3, rgba(ink, 0.82), 500, { align: 'left', maxW: d.S * 68 }))
        tico(g, 'send', d.x(86.5), d.y(140), 2.8, o.a, { solid: true, hole: '#1E3460' })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 11 极简粗体文字 + 小头像底栏：左边三行特大白色粗字 + 一根蓝色短条，最下一个白边小圆头像 + 一行字
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p30-bold-avatar',
  name: '行动改变未来·粗体大字小头像底栏',
  theme: 'abyss',
  a: '#3B82F6',
  texts: [
    ['t', '大字（\\n 换行）', '行动\n改变\n未来'],
    ['foot', '底栏一句话', '每天进步1%，终将复利一生。']
  ],
  cells: [who(oval(14, 158, 16))],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, { ...RING, w: 0.6 })
    mod(o, 't', '大字', () => {
      const ink = pcol(o, 'tInk', '字色', W)
      const rows = t('t').split('\n')
      rows.forEach((r, i) =>
        slide(g, kAt(o, 0.1, i, 0.12, 0.5), -d.s(8), 0, () => line(g, r, d.x(22.4), d.y(46 + i * 24.5), HEI(19.3, ink, 900, { align: 'left', maxW: d.S * 74, ls: 0.02 })))
      )
      const k = kAt(o, 0.5, 0, 0, 0.5)
      if (k > 0) {
        const c = g.c
        c.save()
        c.beginPath()
        rrSub(c, d.x(22.4), d.y(46 + rows.length * 24.5 - 6.5), d.S * 19.9 * k, d.s(1.4), d.s(0.7))
        c.fillStyle = o.a
        c.fill()
        c.restore()
      }
    })
    heading(o, t, d, 'foot', '底栏一句话', 25, 158.2, 4.7, 600, 0.6, W, 'left', 72)
  }
})

// ═══════════════════════════════════════════════════════════════════
// 12 动态结束 CTA 布局：整屏口播压暗，大标题「点赞 · 评论 · 关注」+ 副标，三块玻璃方块（白色实心图标 + 字），
// 一条玻璃长胶囊（礼物图标 + 一句话），四周几片蓝 / 白小碎片
// ═══════════════════════════════════════════════════════════════════
const X12: Array<[number, number]> = [
  [6.9, 25.7],
  [37.1, 25.7],
  [67.3, 25.7]
]
/** 碎片：x, y, 大小, 0 = 圆点 / 1 = 三角 / 2 = 方块，白色否 */
const F12: Array<[number, number, number, number, boolean]> = [
  [8, 40, 1, 0, false],
  [16, 34, 0.9, 2, true],
  [64, 35, 0.7, 2, true],
  [92, 40, 1.4, 1, false],
  [7.6, 66, 1.4, 1, false],
  [93, 66, 1.4, 1, false],
  [94, 124, 1, 0, false]
]
talk({
  id: 'p30-cta-end',
  name: '点赞评论关注·结尾 CTA',
  theme: 'abyss',
  a: '#4D8BF0',
  texts: [
    ['t', '大标题', '点赞 · 评论 · 关注'],
    ['sub', '副标题', '一起成为更好的自己！'],
    ['tiles', '三块（/ 分隔）', '点赞支持/评论交流/关注不迷路'],
    ['icons', '三块图标', '心/留言/关注'],
    ['pill', '底部胶囊', '点关注，领取高效日程表模板']
  ],
  cells: [host()],
  over: (o, t, d) => {
    const { g } = d
    veil(o, '#06152F', 0.62, 0.8)
    // 碎片左右各一组、各一个元件（缩放 / 旋转绕着这一边的碎片，不会把另一边的碎片甩出画面）
    const bits = (left: boolean): void =>
      F12.forEach(([x, y, r, kind, white], i) => {
        if (x < 50 !== left) return
        const k = kAt(o, 0.3, i, 0.05, 0.5)
        const fall = o.thumb ? 0 : Math.sin(o.t * 1.2 + i * 1.3) * 1.2
        withA(o, k, () => {
          const c = g.c
          const px = d.x(x)
          const py = d.y(y + fall)
          const R = d.s(r)
          c.save()
          c.fillStyle = white ? 'rgba(255,255,255,0.85)' : o.a
          c.translate(px, py)
          c.rotate(rad(i * 37 + (o.thumb ? 0 : o.t * 20)))
          c.beginPath()
          if (kind === 0) c.arc(0, 0, R, 0, Math.PI * 2)
          else if (kind === 1) {
            c.moveTo(0, -R)
            c.lineTo(R * 0.9, R * 0.7)
            c.lineTo(-R * 0.9, R * 0.7)
            c.closePath()
          } else c.rect(-R * 0.6, -R * 0.6, R * 1.2, R * 1.2)
          c.fill()
          c.restore()
        })
      })
    mod(o, 'bitsL', '左边碎片', () => bits(true))
    mod(o, 'bitsR', '右边碎片', () => bits(false))
    heading(o, t, d, 't', '大标题', 50, 50, 9.4, 900, 0.1, W, 'center', 92)
    heading(o, t, d, 'sub', '副标题', 50, 64, 6.2, 700, 0.22, W, 'center', 90)
    mod(o, 'tiles', '三块玻璃方块', () => {
      const ic = icosOf(t('icons'), ['heart', 'speech', 'userPlus'])
      const ink = pcol(o, 'tileInk', '字色', W)
      items(t('tiles'), 3).forEach((s, i) => {
        const [x, w] = X12[i]
        popAt(g, kAt(o, 0.35, i, 0.1, 0.5), d.x(x + w / 2), d.y(96), () => {
          card(g, d.x(x), d.y(80), d.S * w, d.S * 32, 3.2, 'glass', GLASS, GLASS_EDGE)
          tico(g, ic[i] ?? 'star', d.x(x + w / 2), d.y(91.5), 5, ink, { solid: true, hole: '#2A4672' })
          line(g, s, d.x(x + w / 2), d.y(104.5), HEI(4.4, ink, 700, { align: 'center', maxW: d.S * (w - 3) }))
        })
      })
    })
    mod(o, 'pill', '底部胶囊', () => {
      const ink = pcol(o, 'pillInk', '字色', W)
      rise(g, kAt(o, 0.65, 0, 0, 0.5), () => {
        bubble(g, d.x(5.7), d.y(132 - 6.9), d.S * 87.6, d.S * 13.8, 6.9, GLASS, { edge: GLASS_EDGE, edgeW: 0.24, shadow: 'rgba(0,0,0,0.3)' })
        tico(g, 'gift', d.x(14.9), d.y(132), 3, ink, { solid: true, hole: '#2A4672' })
        line(g, t('pill'), d.x(21.8), d.y(132.2), HEI(4.7, ink, 700, { align: 'left', maxW: d.S * 68 }))
      })
    })
  }
})

