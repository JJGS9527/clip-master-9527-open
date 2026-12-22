/**
 * 排版 · 口播出镜 深蓝护肤（「排版参考1/排版/oUQy5.jpg」9 款竖版口播模板：深海蓝底 + 浅色玻璃卡 + 白边人像，护肤 / 成分主题）：
 * 左上圆 + 右侧拱形大图、居中人像 + 四角彩色徽章、顶部素材轮播 + 下圆人像、右人像 + 左步骤卡、居中圆 + 环绕图标球、
 * 左上人像 + 右下素材网格、居中圆 + 对角丝带、左人像 + 右堆叠预览卡、圆人像 + 侧边素材 + 底部胶囊。
 * 每张卡左上的蓝底编号 + 两行说明（「1 圆形人像遮罩左上 + 大尺寸右侧素材展示」）是图集标注，不做进画面。
 *
 * 量法：参考卡放大 2 倍裁图（_tmp_pb/p26/cNN.png，卡宽 470–480 像素 = 100 单位），竖向按 9:16 重新排开
 * （参考卡比 9:16 矮）：人像框 / 卡片的高按比例拉开，字号、图标、圆的大小不拉。版面坐标见 elsTalk.ts。
 */
import { rgba, rrSub } from '../stickerPack/kit'
import { type Pt, line } from './els'
import {
  type D,
  type O,
  type T,
  type TIco,
  HEI,
  block,
  capsule,
  card,
  cellIn,
  dot,
  edge,
  icosOf,
  items,
  kAt,
  landK,
  mod,
  oval,
  pcol,
  personEdge,
  pnum,
  popAt,
  rad,
  rect,
  rise,
  roundRectPts,
  slide,
  swoosh,
  talk,
  tico,
  txt,
  who
} from './elsTalk'
import { cc, cellSub } from './kit'

const W = '#FFFFFF'
const INK = '#1C2A48'
const SH = 'rgba(0,0,0,0.35)'
/** 深色款人像描边：浅蓝白细边 + 一圈蓝色柔光 */
const RING = { col: '#C9D5EA', w: 0.8, shadow: 'rgba(120,160,230,0.45)', blur: 3 }
/** 浅色款人像描边：白边 + 淡落影 */
const RING_L = { col: '#FFFFFF', w: 0.9, shadow: 'rgba(60,90,150,0.25)', blur: 3 }

/** 一块整体乘透明度 */
function withA(o: O, a: number, fn: () => void): void {
  if (a <= 0) return
  o.c.save()
  o.c.globalAlpha *= Math.min(1, a)
  fn()
  o.c.restore()
}

/** 标题 / 副标题元件（字色可调）：align 左 / 中 */
function heading(o: O, t: T, d: D, key: string, label: string, x: number, y: number, size: number, weight: number, delay: number, ink: string, align: 'left' | 'center' = 'center', maxW = 90, shadow = ''): void {
  mod(o, key, label, () => {
    const col = pcol(o, `${key}Ink`, '字色', ink)
    rise(d.g, kAt(o, delay, 0, 0, 0.55), () => line(d.g, t(key), d.x(x), d.y(y), HEI(size, col, weight, { align, maxW: d.S * maxW, shadow: shadow || undefined })))
  })
}

/** 素材格白细边 + 落影（跟着格子淡入，不做元件） */
function matEdges(o: O, d: D, from: number, n: number, col = 'rgba(255,255,255,0.85)', lw = 0.45): void {
  for (let i = from; i < from + n; i += 1) edge(o, d, i, col, lw, cellIn(o, i), 'rgba(0,10,40,0.35)', 2.4)
}

/** 圆环里一个线稿图标（白色），r 环半径（单位） */
function ringIcon(d: D, kind: TIco, x: number, y: number, r: number, col: string, lw = 0.24): void {
  const c = d.g.c
  c.save()
  c.beginPath()
  c.arc(x, y, r * d.g.u, 0, Math.PI * 2)
  c.strokeStyle = col
  c.lineWidth = Math.max(1, lw * d.g.u)
  c.stroke()
  c.restore()
  tico(d.g, kind, x, y, r * 0.55, col, { lw: 0.13 })
}

// ═══════════════════════════════════════════════════════════════════
// 01 圆形人像遮罩左上 + 大尺寸右侧素材展示：左上白边圆人像，右边一张左上角大圆角的拱形大图（产品照）；
// 左边中段大标题 + 副标，最下一条深色底栏三格（圆环线稿图标 + 字），格间细竖线
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p26-arch-product',
  name: '新品灵感·左上圆右侧大图',
  theme: 'abyss',
  // 底栏贴着画面下边、大图压在底栏上，横屏分栏会把底栏切成半截；
  // 横屏 / 方屏改成插缝：左边一成半、圆人像和大图之间两成半、大图里六成（大图拉成横版、贴住画面右边），底栏三格按画面宽均分
  cuts: false,
  gx: [
    [0, 0.15],
    [50, 0.25],
    [75, 0.6]
  ],
  a: '#8FB2EA',
  texts: [
    ['t', '大标题', '新品灵感'],
    ['sub', '副标题', '让创意更有型'],
    ['feats', '底栏三格（/ 分隔）', '植物萃取/保湿舒缓/温和配方'],
    ['icons', '底栏图标', '叶子/水滴/星']
  ],
  cells: [
    who(oval(28.3, 37, 46)),
    // 下沿伸进底栏底下（底栏压着，不露一道缝）
    { x: 50.6, y: 37.8, w: 49.4, h: 109.2, shape: 'poly', poly: roundRectPts(50.6, 37.8, 49.4, 109.2, [16, 0, 0, 0]), hold: 'bottle' }
  ],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, RING)
    edge(o, d, 1, 'rgba(255,255,255,0.16)', 0.3, cellIn(o, 1), 'rgba(0,8,30,0.45)', 3)
    heading(o, t, d, 't', '大标题', 4.7, 88, 10.6, 900, 0.25, W, 'left', 46, SH)
    heading(o, t, d, 'sub', '副标题', 4.7, 101.5, 6.2, 500, 0.4, 'rgba(255,255,255,0.92)', 'left', 46, SH)
    mod(o, 'bar', '底栏三格', () => {
      const ic = icosOf(t('icons'), ['leaf', 'drop', 'star'])
      const ink = pcol(o, 'barInk', '字色', W)
      const k = kAt(o, 0.2, 0, 0, 0.5)
      slide(g, k, 0, d.s(6), () => {
        const c = g.c
        c.save()
        const y0 = d.y(145)
        // 底栏从画面左边铺到右边（宽画面里也连成一条）
        const lg = c.createLinearGradient(0, y0, 0, d.y(177.8))
        lg.addColorStop(0, pcol(o, 'barCol', '底栏颜色', '#071C3E'))
        lg.addColorStop(1, '#04122B')
        c.fillStyle = lg
        c.fillRect(0, y0, o.w, o.h - y0)
        c.fillStyle = 'rgba(255,255,255,0.12)'
        c.fillRect(0, y0, o.w, Math.max(1, d.s(0.18)))
        c.restore()
      })
      const list = items(t('feats'), 4)
      const n = Math.max(1, list.length)
      const cw = 100 / n
      // 三格按画面宽均分（9:16 里画面宽 = 版面宽，和 d.x 一样；横屏 / 方屏不跟着插缝挪）
      const bx = (u: number): number => (o.w * u) / 100
      list.forEach((s, i) => {
        const cx = cw * (i + 0.5)
        popAt(g, kAt(o, 0.35, i, 0.1, 0.5), bx(cx), d.y(156), () => {
          ringIcon(d, ic[i] ?? 'star', bx(cx), d.y(155.5), 4.8, ink)
          line(g, s, bx(cx), d.y(167), HEI(5.2, ink, 700, { align: 'center', maxW: d.S * (cw - 4) }))
        })
        if (i > 0) withA(o, k, () => {
          const c = g.c
          c.fillStyle = 'rgba(255,255,255,0.14)'
          c.fillRect(bx(cw * i), d.y(149), Math.max(1, d.s(0.16)), d.S * 25)
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 02 圆角矩形人像居中 + 四角关键词徽章：浅灰蓝底，中间一张白边圆角人像，四角四颗彩色胶囊（白图标 + 白字）半压在人像上；
// 下面两行深蓝字
// ═══════════════════════════════════════════════════════════════════
type Badge = { x: number; y: number; w: number; col: string }
const B02: Badge[] = [
  { x: 4.2, y: 22.6, w: 29.7, col: '#5A8ADE' },
  { x: 67.2, y: 22.6, w: 29.6, col: '#46B2B8' },
  { x: 4.2, y: 109.6, w: 30.1, col: '#937ED6' },
  { x: 66, y: 109.6, w: 30.8, col: '#4E92E6' }
]
talk({
  id: 'p26-badge-frame',
  name: '专注效果·居中人像四角徽章',
  theme: 'pale',
  a: '#5A8ADE',
  round: 0.06,
  texts: [
    ['tags', '四颗徽章（/ 分隔，左上 / 右上 / 左下 / 右下）', '高效/天然/安全/专业'],
    ['icons', '徽章图标', '闪电/叶子/盾牌/星'],
    ['t', '标题', '专注效果，科学配方'],
    ['sub', '副标题', '给肌肤最好的呵护']
  ],
  cells: [who(rect(17, 28, 71.3, 104))],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, RING_L)
    mod(o, 'badges', '四角徽章', () => {
      const ic = icosOf(t('icons'), ['bolt', 'leaf', 'shield', 'star'])
      items(t('tags'), 4).forEach((s, i) => {
        const b = B02[i]
        const cx = b.x + b.w / 2
        popAt(g, kAt(o, 0.2, i, 0.1, 0.5), d.x(cx), d.y(b.y), () => {
          const col = i === 0 ? o.a : b.col
          const c = g.c
          c.save()
          c.shadowColor = rgba(col, 0.45)
          c.shadowBlur = d.s(2.2)
          c.shadowOffsetY = d.s(0.5)
          c.beginPath()
          rrSub(c, d.x(b.x), d.y(b.y - 6.4), d.S * b.w, d.S * 12.8, d.S * 6.4)
          const lg = c.createLinearGradient(d.x(b.x), 0, d.x(b.x + b.w), 0)
          lg.addColorStop(0, col)
          lg.addColorStop(1, rgba(col, 0.86))
          c.fillStyle = lg
          c.fill()
          c.restore()
          tico(g, ic[i] ?? 'star', d.x(b.x + 7.6), d.y(b.y), 3.3, W, { solid: true, hole: col })
          line(g, s, d.x(b.x + 12.6), d.y(b.y + 0.2), HEI(6.3, W, 800, { align: 'left', maxW: d.S * (b.w - 14) }))
        })
      })
    })
    heading(o, t, d, 't', '标题', 50, 147, 7.6, 900, 0.45, INK)
    heading(o, t, d, 'sub', '副标题', 50, 160, 6.2, 600, 0.55, '#33405E')
  }
})

// ═══════════════════════════════════════════════════════════════════
// 03 柔和圆形人像底部 + 顶部横向素材轮播：最上一排三张圆角素材，下面一排小圆点（轮播指示），白色标题 + 副标；
// 下半一个带柔光的圆人像，左下 / 右下各一个圆环图标 + 字，人像正下方一行字
// ═══════════════════════════════════════════════════════════════════
const X03: Array<[number, number]> = [
  [2.5, 31.3],
  [35.4, 30],
  [67, 30.7]
]
talk({
  id: 'p26-carousel-circle',
  name: '从成分开始·顶部轮播下圆人像',
  theme: 'abyss',
  a: '#FFFFFF',
  round: 0.08,
  texts: [
    ['t', '标题', '从成分开始'],
    ['sub', '副标题', '看见更好的肌肤'],
    ['feats', '下方三个词（/ 分隔，左 / 中 / 右）', '精选成分/科学配方/可见效果'],
    ['icons', '左右两个图标', '购物袋/星']
  ],
  cells: [who(oval(50, 121, 58)), ...X03.map(([x, w], i) => rect(x, 5, w, 46, { hold: (['bottle', 'leaf', 'smile'] as TIco[])[i] }))],
  over: (o, t, d) => {
    const { g } = d
    // 人像身后一圈柔光，跟着人物格走（圆对称，转了看不出来，所以不做元件：只给颜色和强弱，强弱拉到 0 = 不要）
    const halo = pnum(o, 'halo', '人像柔光', 1, 0, 2, 0.01)
    const haloCol = pcol(o, 'haloCol', '柔光颜色', '#7FA6E6')
    const hk = landK(o)
    if (halo > 0 && hk > 0) {
      const c = g.c
      const b = cc(o, 0)
      const R = Math.min(b.w, b.h) / 2
      const rg = c.createRadialGradient(b.cx, b.cy, R * 0.9, b.cx, b.cy, R * 1.31)
      rg.addColorStop(0, rgba(haloCol, Math.min(1, 0.42 * halo) * hk))
      rg.addColorStop(1, rgba(haloCol, 0))
      c.save()
      c.fillStyle = rg
      c.beginPath()
      c.arc(b.cx, b.cy, R * 1.31, 0, Math.PI * 2)
      c.fill()
      c.restore()
    }
    personEdge(o, d, { ...RING, w: 0.6 })
    matEdges(o, d, 1, 3, 'rgba(255,255,255,0.5)', 0.3)
    mod(o, 'dots', '轮播圆点', () => {
      const k = kAt(o, 0.35, 0, 0, 0.5)
      withA(o, k, () => {
        for (let i = 0; i < 5; i += 1) dot(g, ...d.p(39.6 + i * 5.2, 56.5), i === 0 ? 1.05 : 0.9, i === 0 ? o.a : 'rgba(255,255,255,0.38)')
      })
    })
    heading(o, t, d, 't', '标题', 50, 68, 8.5, 900, 0.35, W, 'center', 90, SH)
    heading(o, t, d, 'sub', '副标题', 50, 79.5, 6.3, 600, 0.45, 'rgba(255,255,255,0.92)', 'center', 90, SH)
    mod(o, 'feats', '下方三个词', () => {
      const ic = icosOf(t('icons'), ['bag', 'star'])
      const ink = pcol(o, 'featInk', '字色', W)
      const list = items(t('feats'), 3)
      // 三个词同一行（中间那个没有图标，正好在人像下沿）
      const P: Array<[number, number, number]> = [
        [15.6, 141, 156],
        [50, 0, 156],
        [84.4, 141, 156]
      ]
      list.forEach((s, i) => {
        const [x, iy, ly] = P[i]
        popAt(g, kAt(o, 0.5, i, 0.1, 0.5), d.x(x), d.y(ly), () => {
          if (iy > 0) {
            const kind = ic[i === 0 ? 0 : 1] ?? 'star'
            if (i === 0) tico(g, kind, d.x(x), d.y(iy), 4.4, ink, { lw: 0.12 })
            else ringIcon(d, kind, d.x(x), d.y(iy), 4.4, ink)
          }
          line(g, s, d.x(x), d.y(ly), HEI(5.2, ink, 700, { align: 'center', maxW: d.S * 30, shadow: SH }))
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 04 圆角矩形人像右侧 + 左侧竖向步骤卡片：右边高高的圆角人像，左边三张浅色卡（圆环线稿图标 + STEP N + 粗标题 + 小字）；
// 最下一行左对齐白字
// ═══════════════════════════════════════════════════════════════════
const Y04 = [4, 54, 104]
const H04 = 38
talk({
  id: 'p26-step-cards',
  name: '3步焕亮·右人像左步骤卡',
  theme: 'abyss',
  a: '#2C4A86',
  round: 0.05,
  texts: [
    ['steps', '三步（标题 说明 / …）', '深层清洁 去除多余油脂/温和调理 平衡肌肤状态/强韧修护 提升肌肤屏障'],
    ['icons', '步骤图标', '水滴/叶子/盾牌'],
    ['label', '步骤前缀', 'STEP'],
    ['t', '底部一行', '3步焕亮 肌肤状态']
  ],
  cells: [who(rect(52.6, 3, 44.8, 140, { face: false, stretch: true, maxA: 0.75 }))],
  // 横屏 / 方屏：两边各留一份；卡片里（字右边）、卡片和人像之间、人像里各插一份，卡片和人像一起变宽
  gx: [
    [0, 0.1],
    [49, 0.36],
    [51.5, 0.16],
    [75, 0.28],
    [100, 0.1]
  ],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, { ...RING_L, w: 0.5, col: 'rgba(255,255,255,0.7)' })
    mod(o, 'steps', '步骤卡片', () => {
      const ic = icosOf(t('icons'), ['drop', 'leaf', 'shield'])
      const ink = pcol(o, 'stepInk', '字色', INK)
      const fill = pcol(o, 'stepCol', '卡片颜色', '#E3EAF3')
      items(t('steps'), 3).forEach((s, i) => {
        const y = Y04[i]
        const cy = y + H04 / 2
        const sp = s.search(/\s/)
        const head = sp > 0 ? s.slice(0, sp) : s
        const desc = sp > 0 ? s.slice(sp + 1).trim() : ''
        slide(g, kAt(o, 0.15, i, 0.12, 0.5), -d.s(8), 0, () => {
          card(g, d.x(2.6), d.y(y), d.x(50) - d.x(2.6), d.S * H04, 2.6, 'soft', rgba(fill, 0.96), 'rgba(255,255,255,0.9)')
          ringIcon(d, ic[i] ?? 'star', d.x(9.6), d.y(cy), 3.9, o.a, 0.22)
          line(g, `${t('label')} ${i + 1}`, d.x(17.6), d.y(cy - 8), HEI(4.3, ink, 800, { align: 'left', maxW: d.S * 30 }))
          line(g, head, d.x(17.6), d.y(cy + 0.4), HEI(5.6, ink, 900, { align: 'left', maxW: d.S * 30 }))
          line(g, desc, d.x(17.6), d.y(cy + 8.2), HEI(4.4, '#3A4766', 500, { align: 'left', maxW: d.S * 30 }))
        })
      })
    })
    heading(o, t, d, 't', '底部一行', 6.8, 157, 6.8, 900, 0.5, W, 'left', 88, SH)
  }
})

// ═══════════════════════════════════════════════════════════════════
// 05 圆形人像居中 + 环绕关键词图标：中间白边圆人像，外一圈细光环，再外一圈细轨道（几颗亮点），
// 轨道上七颗玻璃球（白图标 + 两字）；最下一行白字
// ═══════════════════════════════════════════════════════════════════
const C05: Pt = [48.5, 76]
/** 七颗球相对圆心的位置（单位，照参考量） */
const O05: Pt[] = [
  [0, -42.5],
  [30.1, -31],
  [41.7, 1],
  [30.7, 30.6],
  [-4.9, 39],
  [-37.7, 11.6],
  [-33.5, -28.7]
]
talk({
  id: 'p26-orb-ring',
  name: '多维呵护·居中圆环绕图标',
  theme: 'abyss',
  a: '#9DBBEE',
  texts: [
    ['words', '七颗球（/ 分隔，从正上方顺时针）', '修护/抗氧/舒缓/紧致/焕亮/滋养/保湿'],
    ['icons', '球里的图标', '盾牌/闪光/叶子/目标/太阳/瓶子/水滴'],
    ['t', '底部一行', '多维呵护，全效升级']
  ],
  cells: [who(oval(C05[0], C05[1], 44))],
  over: (o, t, d) => {
    const { g } = d
    const [cx, cy] = d.p(...C05)
    mod(o, 'orbit', '光环 + 轨道', () => {
      const k = kAt(o, 0.1, 0, 0, 0.8)
      withA(o, k, () => {
        const c = g.c
        c.save()
        c.beginPath()
        c.arc(cx, cy, d.S * 26, 0, Math.PI * 2)
        c.strokeStyle = 'rgba(200,215,245,0.55)'
        c.lineWidth = Math.max(1, d.s(0.3))
        c.stroke()
        c.beginPath()
        c.arc(cx, cy, d.S * 37, 0, Math.PI * 2)
        c.strokeStyle = rgba(o.a, 0.4)
        c.lineWidth = Math.max(1, d.s(0.22))
        c.stroke()
        c.restore()
          ;[200, 330, 25, 150].forEach((a, i) => dot(g, cx + Math.cos(rad(a)) * d.S * 37, cy + Math.sin(rad(a)) * d.S * 37, i % 2 ? 0.75 : 1, '#EAF1FF', 1.4))
      })
    })
    personEdge(o, d, { ...RING, col: '#F4F7FC', w: 1 })
    mod(o, 'orbs', '环绕图标球', () => {
      const ic = icosOf(t('icons'), ['shield', 'sparkle', 'leaf', 'target', 'sun', 'bottle', 'drop'])
      const ink = pcol(o, 'orbInk', '字色', W)
      items(t('words'), 7).forEach((s, i) => {
        const [dx, dy] = O05[i]
        const x = cx + dx * d.S
        const y = cy + dy * d.S
        const bob = o.thumb ? 0 : Math.sin(o.t * 1.3 + i * 0.9) * 0.6 * d.S
        popAt(g, kAt(o, 0.3, i, 0.07, 0.5), x, y, () => {
          const c = g.c
          const R = d.s(10.4)
          c.save()
          c.shadowColor = 'rgba(120,160,240,0.4)'
          c.shadowBlur = d.s(3)
          const rg = c.createRadialGradient(x - R * 0.3, y + bob - R * 0.4, R * 0.1, x, y + bob, R)
          rg.addColorStop(0, 'rgba(255,255,255,0.3)')
          rg.addColorStop(0.7, 'rgba(150,175,225,0.16)')
          rg.addColorStop(1, 'rgba(170,195,240,0.24)')
          c.beginPath()
          c.arc(x, y + bob, R, 0, Math.PI * 2)
          c.fillStyle = rg
          c.fill()
          c.shadowColor = 'transparent'
          c.strokeStyle = 'rgba(255,255,255,0.62)'
          c.lineWidth = Math.max(1, d.s(0.24))
          c.stroke()
          c.restore()
          tico(g, ic[i] ?? 'star', x, y + bob - d.s(3), 3.5, ink, { lw: 0.14 })
          line(g, s, x, y + bob + d.s(4.6), HEI(5.4, ink, 800, { align: 'center', maxW: R * 1.7 }))
        })
      })
    })
    heading(o, t, d, 't', '底部一行', 50, 141, 7.5, 900, 0.6, W, 'center', 90, SH)
  }
})

// ═══════════════════════════════════════════════════════════════════
// 06 柔和圆角矩形人像左上 + 右下素材网格：浅灰蓝底，左上一张圆角人像，右上两行深蓝大字 + 一行小字；
// 下面 2 × 2 四张白边玻璃素材，最下一排三个词
// ═══════════════════════════════════════════════════════════════════
const G06: Array<[number, number, number, number]> = [
  [4.2, 77, 44.1, 40],
  [50.8, 77, 45, 40],
  [4.2, 120, 44.1, 40],
  [50.8, 120, 45, 40]
]
talk({
  id: 'p26-grid-corner',
  name: '成分透明·左上人像右下网格',
  theme: 'pale',
  a: '#1C2A48',
  round: 0.05,
  texts: [
    ['t', '大标题（两行）', '成分透明\n看得见的效果'],
    ['sub', '小字', '科学配比，效果可见'],
    ['labels', '底部三个词（/ 分隔）', '核心成分/临床验证/效果可见']
  ],
  cells: [who(rect(2.5, 4, 45.5, 68)), ...G06.map(([x, y, w, h], i) => rect(x, y, w, h, { hold: (['bottle', 'leaf', 'mind', 'drop'] as TIco[])[i] }))],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, RING_L)
    matEdges(o, d, 1, 4, 'rgba(255,255,255,0.95)', 0.5)
    mod(o, 't', '大标题', () => {
      const ink = o.a
      rise(g, kAt(o, 0.2, 0, 0, 0.55), () => block(g, t('t'), d.x(71), d.y(35.5), HEI(7.6, ink, 900, { align: 'center', maxW: d.S * 46 }), 1.95))
    })
    heading(o, t, d, 'sub', '小字', 71, 57, 5.2, 600, 0.35, '#2E3B5A', 'center', 46)
    mod(o, 'labels', '底部三个词', () => {
      const ink = o.a
      const list = items(t('labels'), 4)
      const n = Math.max(1, list.length)
      list.forEach((s, i) => {
        const x = 4.2 + (91.6 / n) * (i + 0.5)
        rise(g, kAt(o, 0.5, i, 0.08, 0.5), () => line(g, s, d.x(x), d.y(168), HEI(5, ink, 700, { align: 'center', maxW: d.S * (91.6 / n - 3) })))
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 07 圆形人像居中 + 对角关键词丝带：圆人像压在几条斜向丝带上（蓝 → 紫、淡紫、青绿），丝带上斜着写关键词；
// 下面一行大白字 + 一笔手写下划线
// ═══════════════════════════════════════════════════════════════════
/** 一条丝带：两条边各给两个点（版面单位，左端 → 右端），两头按画幅延长到画面边；颜色左 → 右 */
type Band = { top: [Pt, Pt]; bot: [Pt, Pt]; a: string; b: string; left: boolean; right: boolean }
// 参考点竖向按 y' = 7 + 1.25y 拉开；伸进圆里的那一头往里多伸一截，被人像盖住、不露断口
const C07: Pt = [52.8, 51]
const B07: Band[] = [
  { top: [[0, 11.75], [51, 28.8]], bot: [[0, 36.75], [44, 49]], a: '#6B97E6', b: '#8C98E2', left: true, right: false },
  { top: [[64, 34.7], [100, 19.8]], bot: [[64, 49.3], [100, 35.7]], a: '#8F86D2', b: '#A693DC', left: false, right: true },
  { top: [[0, 47], [46, 64.2]], bot: [[0, 72], [40.4, 81.5]], a: '#B0A3DF', b: '#8F80CF', left: true, right: false },
  { top: [[0, 94.75], [100, 70]], bot: [[0, 117.4], [100, 95.2]], a: '#4F9FAD', b: '#5DB1B6', left: true, right: true }
]
/** 丝带上的字：在哪条丝带、中心、转角 */
const T07: Array<[number, number, number, number]> = [
  [0, 18, 26.5, 18],
  [2, 17, 62.5, 17],
  [3, 20.5, 98.5, -13],
  [3, 76.5, 86.5, -13]
]
talk({
  id: 'p26-ribbons',
  name: '注入源动力·居中圆对角丝带',
  theme: 'night',
  a: '#6B97E6',
  texts: [
    ['words', '丝带上四个词（/ 分隔）', '高效吸收/温和不刺激/长效保湿/持续焕亮'],
    ['t', '底部一行', '为肌肤 注入源动力']
  ],
  cells: [who(oval(C07[0], C07[1], 46))],
  back: (o, d) => {
    const { g } = d
    // 丝带在人像下面（人像压着丝带）：两头延长到画面边
    mod(o, 'bands', '斜向丝带', () => {
      const xl = -d.ox / d.S - 2
      const xr = 100 + d.ox / d.S + 2
      const ext = (p: Pt, q: Pt, x: number): Pt => [x, p[1] + ((q[1] - p[1]) * (x - p[0])) / Math.max(1e-6, q[0] - p[0])]
      // 底层（back）拿不到 t()，直接按参数读文案
      const words = items(txt(o, 'words', '高效吸收/温和不刺激/长效保湿/持续焕亮'), 4)
      B07.forEach((b, i) => {
        const k = kAt(o, 0.05, i, 0.1, 0.6)
        if (k <= 0) return
        const [t0, t1] = b.top
        const [b0, b1] = b.bot
        const T0 = b.left ? ext(t0, t1, xl) : t0
        const T1 = b.right ? ext(t0, t1, xr) : t1
        const B0 = b.left ? ext(b0, b1, xl) : b0
        const B1 = b.right ? ext(b0, b1, xr) : b1
        const dir = b.left ? -1 : 1
        slide(g, k, dir * d.s(14), 0, () => {
          const c = g.c
          c.save()
          c.shadowColor = 'rgba(0,0,0,0.35)'
          c.shadowBlur = d.s(2.4)
          c.shadowOffsetY = d.s(0.6)
          c.beginPath()
            ;[T0, T1, B1, B0].forEach(([x, y], j) => (j ? c.lineTo(d.x(x), d.y(y)) : c.moveTo(d.x(x), d.y(y))))
          c.closePath()
          const lg = c.createLinearGradient(d.x(T0[0]), 0, d.x(T1[0]), 0)
          lg.addColorStop(0, i === 0 ? o.a : b.a)
          lg.addColorStop(1, b.b)
          c.fillStyle = lg
          c.fill()
          c.restore()
          // 青绿那条中段一道折痕
          if (i === 3) {
            c.save()
            c.beginPath()
            c.moveTo(d.x(45), d.y(96.5))
            c.lineTo(d.x(53), d.y(94.5))
            c.lineTo(d.x(49.5), d.y(105))
            c.closePath()
            c.fillStyle = 'rgba(10,40,60,0.16)'
            c.fill()
            c.restore()
          }
        })
        T07.forEach(([bi, x, y, deg], j) => {
          if (bi !== i) return
          const s = words[j]
          if (!s) return
          withA(o, k, () => {
            const c = g.c
            c.save()
            c.translate(d.x(x), d.y(y))
            c.rotate(rad(deg))
            line(g, s, 0, 0, HEI(6.6, W, 800, { align: 'center', maxW: d.S * 40, shadow: 'rgba(0,0,0,0.25)' }))
            c.restore()
          })
        })
      })
    })
  },
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, { ...RING, col: '#E6ECF7', w: 0.9 })
    heading(o, t, d, 't', '底部一行', 48, 132.5, 8, 900, 0.55, W, 'center', 90, SH)
    mod(o, 'swoosh', '手写下划线', () => {
      const k = kAt(o, 0.75, 0, 0, 0.7)
      const col = pcol(o, 'swooshCol', '颜色', 'rgba(255,255,255,0.85)')
      swoosh(g, d.x(19), d.y(150.5), d.x(52), d.y(146), col, 0.9, k, -1.2)
      swoosh(g, d.x(40), d.y(147.5), d.x(74), d.y(144.5), col, 0.7, kAt(o, 0.9, 0, 0, 0.6), 1.4)
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 08 圆角矩形人像全左 + 右侧堆叠素材预览：左边一条高高的圆角人像，右边三张浅色卡（左半粗标题 + 小字，右半素材图淡进卡里）；
// 最下一行白字
// ═══════════════════════════════════════════════════════════════════
const Y08 = [3, 50.3, 97.6]
const H08 = 42.4
talk({
  id: 'p26-stack-preview',
  name: '轻薄水润·左人像右堆叠预览',
  theme: 'night',
  a: '#1C2A48',
  round: 0.06,
  texts: [
    ['cards', '三张卡（标题 说明 / …）', '质地轻盈 快速吸收不黏腻/清爽保湿 水分充盈一整天/修护屏障 强韧不敏感'],
    ['t', '底部一行', '轻薄水润，层层呵护']
  ],
  cells: [
    who(rect(2.5, 3, 40.8, 137, { face: false, stretch: true, maxA: 0.75 })),
    ...Y08.map((y, i) => rect(73.5, y + 2, 23, H08 - 4, { fade: 'left', stretch: true, hold: (['bottle', 'drop', 'leaf'] as TIco[])[i] }))
  ],
  // 横屏 / 方屏：两边各留一份；人像里、人像和卡片之间、卡片的字和素材之间、素材里各插一份，人像、卡片、素材一起变宽
  gx: [
    [0, 0.1],
    [22, 0.28],
    [44.5, 0.16],
    [73, 0.18],
    [85, 0.18],
    [100, 0.1]
  ],
  back: (o, d) => {
    // 三张浅色卡垫在素材格下面（右半的素材淡进卡里）
    Y08.forEach((y, i) => withA(o, cellIn(o, i + 1), () => card(d.g, d.x(45.4), d.y(y), d.x(97.5) - d.x(45.4), d.S * H08, 3, 'white', pcol(o, 'cardCol', '卡片颜色', '#E6ECF6'))))
  },
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, { ...RING_L, w: 0.5, col: 'rgba(255,255,255,0.75)' })
    const ink = pcol(o, 'cardInk', '卡片字色', o.a)
    items(t('cards'), 3).forEach((s, i) => {
      const cy = Y08[i] + H08 / 2
      const sp = s.search(/\s/)
      const head = sp > 0 ? s.slice(0, sp) : s
      const desc = sp > 0 ? s.slice(sp + 1).trim() : ''
      withA(o, cellIn(o, i + 1), () => {
        line(g, head, d.x(49), d.y(cy - 3.6), HEI(6.3, ink, 900, { align: 'left', maxW: d.S * 25 }))
        line(g, desc, d.x(49), d.y(cy + 5), HEI(4.1, '#3A4766', 500, { align: 'left', maxW: d.S * 25 }))
      })
    })
    heading(o, t, d, 't', '底部一行', 48, 157, 7.1, 900, 0.55, W, 'center', 90, SH)
  }
})

// ═══════════════════════════════════════════════════════════════════
// 09 柔和圆形人像 + 底部关键词胶囊 + 侧边素材：上中一个白边椭圆人像，左右各一张竖长圆角素材（顶上一截浅色写两行字），
// 下面三颗彩色胶囊，最下一行白字
// ═══════════════════════════════════════════════════════════════════
const S09: Array<[number, number, string]> = [
  [0.6, 31.4, '#C9DCF2'],
  [71.9, 27.5, '#DCEBDD']
]
const P09: Array<[number, number, string]> = [
  [0.8, 29.8, '#5A8ADE'],
  [34, 30, '#42A2BA'],
  [67.5, 30.2, '#36A2A2']
]
talk({
  id: 'p26-side-capsules',
  name: '内外兼修·圆人像侧边素材胶囊',
  theme: 'abyss',
  a: '#5A8ADE',
  round: 0.1,
  texts: [
    ['sides', '两张侧边卡（/ 分隔，\\n 换行）', '保湿\n玻尿酸/修护\n神经酰胺'],
    ['tags', '三颗胶囊（/ 分隔）', '深层保湿/屏障修护/舒缓安定'],
    ['t', '底部一行', '内外兼修，水润稳定肌']
  ],
  // 椭圆人像压在左边那张素材上面（同参考）：人物格不从整屏缩进来，按配对顺序最后画
  cells: [who(oval(48.5, 44, 42, 56, { travel: false })), ...S09.map(([x, w], i) => rect(x, 18, w, 82, { hold: i ? 'leaf' : 'drop' }))],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, { ...RING, col: '#EEF3FB', w: 1 })
    matEdges(o, d, 1, 2, 'rgba(255,255,255,0.55)', 0.35)
    // 侧边卡顶上一截浅色渐层 + 两行字（跟着格子走）
    const ink = pcol(o, 'sideInk', '侧边字色', '#1E2E52')
    items(t('sides'), 2).forEach((s, i) => {
      const q = cc(o, i + 1)
      withA(o, cellIn(o, i + 1), () => {
        const c = g.c
        c.save()
        c.beginPath()
        cellSub(o, i + 1)
        c.clip()
        const lg = c.createLinearGradient(0, q.y, 0, q.y + d.S * 34)
        lg.addColorStop(0, rgba(S09[i][2], 0.96))
        lg.addColorStop(0.55, rgba(S09[i][2], 0.82))
        lg.addColorStop(1, rgba(S09[i][2], 0))
        c.fillStyle = lg
        c.fillRect(q.x, q.y, q.w, d.S * 34)
        c.restore()
        block(g, s, q.cx, q.y + d.S * 13.5, HEI(6.3, ink, 900, { align: 'center', maxW: q.w - d.S * 3 }), 1.4)
      })
    })
    mod(o, 'tags', '底部胶囊', () => {
      items(t('tags'), 3).forEach((s, i) => {
        const [x, w, col] = P09[i]
        popAt(g, kAt(o, 0.45, i, 0.1, 0.5), d.x(x + w / 2), d.y(113), () =>
          capsule(g, s, d.x(x + w / 2), d.y(113), 10.8, 'white', HEI(6, W, 800), d.S * w, i === 0 ? o.a : col)
        )
      })
    })
    heading(o, t, d, 't', '底部一行', 48, 131, 7, 900, 0.6, W, 'center', 90, SH)
  }
})
