/**
 * 排版 · 口播出镜 深蓝学习（「排版参考1/排版/PDryQ.jpg」9 款竖版口播模板：近黑深蓝底 + 白色 / 宝蓝气泡与卡片 + 白边人像，学习效率主题）：
 * 椭圆人像 + 浮动关键词气泡、左椭圆 + 右侧描边关键词行、上椭圆 + 下三张素材卡、居中人像 + 两侧圆底图标、
 * 左人像 + 右侧三张素材卡（含配色色块）、上椭圆 + 白色图标横条、大椭圆 + 叠放标签、左人像 + 右侧画中画素材、
 * 椭圆人像 + 虚线环绕四角图标 + 底部胶囊。
 * 每张卡顶上的「1. 圆形人物遮罩居中 + 浮动关键词气泡」这一行是图集标注，卡片外框也是图集的，都不做进画面。
 *
 * 量法：参考卡放大 2 倍裁图（_tmp_pb/p27/cNN.png，卡宽 498–514 像素 = 100 单位；顶上约 18 单位是标注），
 * 竖向按 9:16 重新排开：人像框 / 卡片的高按比例拉开，字号、图标、圆的大小不拉。版面坐标见 elsTalk.ts。
 */
import { rgba, rrSub } from '../stickerPack/kit'
import { type Pt, line } from './els'
import {
  type D,
  type O,
  type T,
  type TIco,
  type Tail,
  HEI,
  bubble,
  card,
  cellIn,
  dashArc,
  disc,
  dotGrid,
  icosOf,
  items,
  kAt,
  mod,
  oval,
  pcol,
  personEdge,
  popAt,
  rad,
  rect,
  rise,
  slide,
  swoosh,
  talk,
  tico,
  who
} from './elsTalk'

const W = '#FFFFFF'
const INK = '#16213E'
const BLUE = '#4A7ECB'
const PAPER = '#F4F5F8'
const SH = 'rgba(0,0,0,0.35)'
/** 人像描边：白细边 + 一圈淡蓝光 */
const RING = { col: '#EEF2F8', w: 0.75, shadow: 'rgba(130,165,230,0.35)', blur: 2.6 }

/** 一块整体乘透明度 */
function withA(o: O, a: number, fn: () => void): void {
  if (a <= 0) return
  o.c.save()
  o.c.globalAlpha *= Math.min(1, a)
  fn()
  o.c.restore()
}

/** 居中一行白字 + 下面一道短白线（手写感），做一个元件 */
function capLine(o: O, t: T, d: D, key: string, label: string, y: number, size: number, ly: number, lw: number, delay: number, x = 50, lineCol = 'rgba(150,180,240,0.95)'): void {
  mod(o, key, label, () => {
    const ink = pcol(o, `${key}Ink`, '字色', W)
    rise(d.g, kAt(o, delay, 0, 0, 0.55), () => line(d.g, t(key), d.x(x), d.y(y), HEI(size, ink, 800, { align: 'center', maxW: d.S * 90, shadow: SH })))
    if (lw > 0) swoosh(d.g, d.x(x - lw / 2), d.y(ly), d.x(x + lw / 2), d.y(ly - 0.4), pcol(o, `${key}Line`, '短线颜色', lineCol), 1.1, kAt(o, delay + 0.2, 0, 0, 0.6), -0.4)
  })
}

/** 底部一道浅蓝细横线（元件） */
function rule(o: O, d: D, y: number, x0: number, x1: number, delay: number): void {
  mod(o, 'rule', '底部细线', () => {
    const col = pcol(o, 'ruleCol', '颜色', 'rgba(150,180,240,0.85)')
    const k = kAt(o, delay, 0, 0, 0.6)
    withA(o, k, () => {
      const c = d.g.c
      const w = (x1 - x0) * Math.min(1, k * 1.2)
      c.save()
      c.fillStyle = col
      c.fillRect(d.x(50 - w / 2), d.y(y) - Math.max(1, d.s(0.32)) / 2, d.S * w, Math.max(1, d.s(0.32)))
      c.restore()
    })
  })
}

// ═══════════════════════════════════════════════════════════════════
// 01 圆形人物遮罩居中 + 浮动关键词气泡：中间白边椭圆人像，四角四个对话气泡（两个宝蓝、两个白色，图标 + 词，尾巴指向人像）；
// 下面一行白字 + 一笔短白线
// ═══════════════════════════════════════════════════════════════════
type Bub = { x: number; y: number; w: number; tail: Tail; at: number; blue: boolean }
const B01: Bub[] = [
  { x: 4.6, y: 40.7, w: 33.3, tail: 'br', at: 0.78, blue: true },
  { x: 66.7, y: 48.5, w: 31, tail: 'bl', at: 0.22, blue: false },
  { x: 5, y: 103, w: 34.5, tail: 'tr', at: 0.74, blue: false },
  { x: 61, y: 107.4, w: 35, tail: 'tl', at: 0.26, blue: true }
]
talk({
  id: 'p27-bubble-oval',
  name: '3分钟技巧·椭圆人像浮动气泡',
  theme: 'night',
  a: BLUE,
  texts: [
    ['words', '四个气泡（/ 分隔，左上 / 右上 / 左下 / 右下）', '干货分享/实用技巧/提升自己/高效方法'],
    ['icons', '气泡图标', '星/灵感/增长/勾'],
    ['t', '底部一行', '3分钟学会这个技巧']
  ],
  cells: [who(oval(51, 66, 58, 70))],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, RING)
    mod(o, 'bubbles', '关键词气泡', () => {
      const ic = icosOf(t('icons'), ['star', 'bulb', 'chartUp', 'check'])
      items(t('words'), 4).forEach((s, i) => {
        const b = B01[i]
        const h = 13
        const fill = b.blue ? o.a : pcol(o, 'bubbleCol', '白气泡颜色', PAPER)
        const ink = b.blue ? W : INK
        const bob = o.thumb ? 0 : Math.sin(o.t * 1.4 + i * 1.6) * 0.5
        popAt(g, kAt(o, 0.2, i, 0.1, 0.5), d.x(b.x + b.w / 2), d.y(b.y + bob), () => {
          bubble(g, d.x(b.x), d.y(b.y - h / 2 + bob), d.S * b.w, d.S * h, 4, fill, { tail: b.tail, at: b.at, tw: 3.4, th: 3.2, shadow: 'rgba(0,0,0,0.3)' })
          tico(g, ic[i] ?? 'star', d.x(b.x + 6.8), d.y(b.y + bob), 3.3, ink, { solid: b.blue && i === 0, hole: fill, lw: 0.13 })
          line(g, s, d.x(b.x + 11.6), d.y(b.y + bob + 0.2), HEI(5.2, ink, 800, { align: 'left', maxW: d.S * (b.w - 14) }))
        })
      })
    })
    capLine(o, t, d, 't', '底部一行', 136, 6.8, 145, 25, 0.55, 50, 'rgba(255,255,255,0.92)')
  }
})

// ═══════════════════════════════════════════════════════════════════
// 02 圆形人物遮罩左侧 + 竖向关键词列表：左边白边椭圆人像，右边四行深色描边卡（白色线稿图标 + 词）；最下一道浅蓝细线
// ═══════════════════════════════════════════════════════════════════
const Y02 = [42, 68, 94, 120]
talk({
  id: 'p27-oval-rows',
  name: '明确目标·左椭圆右描边列表',
  theme: 'night',
  a: '#9DB6E8',
  texts: [
    ['rows', '四行（/ 分隔）', '明确目标/分解步骤/立即行动/复盘优化'],
    ['icons', '图标', '目标/剪贴板/火箭/迭代']
  ],
  cells: [who(oval(27.2, 81, 49, 74))],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, RING)
    mod(o, 'rows', '右侧关键词行', () => {
      const ic = icosOf(t('icons'), ['target', 'clip', 'rocket', 'refresh'])
      const ink = pcol(o, 'rowInk', '字色', W)
      items(t('rows'), 5).forEach((s, i) => {
        const y = Y02[i] ?? Y02[3] + (i - 3) * 26
        slide(g, kAt(o, 0.2, i, 0.1, 0.5), d.s(8), 0, () => {
          card(g, d.x(53), d.y(y - 9.5), d.S * 43.5, d.S * 19, 2.6, 'glass', 'rgba(12,28,60,0.7)', rgba(o.a, 0.55))
          tico(g, ic[i] ?? 'star', d.x(61.5), d.y(y), 3.8, ink, { lw: 0.12 })
          line(g, s, d.x(69.6), d.y(y + 0.2), HEI(5.5, ink, 700, { align: 'left', maxW: d.S * 25 }))
        })
      })
    })
    rule(o, d, 165, 20.3, 75.7, 0.6)
  }
})

// ═══════════════════════════════════════════════════════════════════
// 03 圆形人物遮罩 + 底部素材卡片：上中白边椭圆人像，下面三张白卡（顶上一行字、下面素材照），最下一行白字 + 短白线
// ═══════════════════════════════════════════════════════════════════
const X03: Array<[number, number]> = [
  [3.9, 28.8],
  [35.5, 28.5],
  [66.8, 28.6]
]
const CY03 = 88
const CH03 = 52
talk({
  id: 'p27-oval-cards3',
  name: '做好规划·上椭圆下三张素材卡',
  theme: 'night',
  a: '#FFFFFF',
  round: 0.06,
  texts: [
    ['labels', '三张卡的标题（/ 分隔）', '笔记本/书籍/平板'],
    ['t', '底部一行', '做好规划 · 提升效率']
  ],
  cells: [who(oval(49.2, 50, 54, 58)), ...X03.map(([x, w], i) => rect(x + 1.8, CY03 + 13, w - 3.6, CH03 - 15, { hold: (['book', 'book', 'phone'] as TIco[])[i] }))],
  back: (o, d) => {
    X03.forEach(([x, w], i) => withA(o, cellIn(o, i + 1), () => card(d.g, d.x(x), d.y(CY03), d.S * w, d.S * CH03, 2.6, 'white', pcol(o, 'cardCol', '卡片颜色', PAPER))))
  },
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, RING)
    const ink = pcol(o, 'labelInk', '卡片字色', INK)
    items(t('labels'), 3).forEach((s, i) => {
      const [x, w] = X03[i]
      withA(o, cellIn(o, i + 1), () => line(g, s, d.x(x + w / 2), d.y(CY03 + 6.6), HEI(5, ink, 800, { align: 'center', maxW: d.S * (w - 4) })))
    })
    capLine(o, t, d, 't', '底部一行', 152, 6.2, 161, 25, 0.55)
  }
})

// ═══════════════════════════════════════════════════════════════════
// 04 圆角矩形人物遮罩居中 + 侧边关键词：中间一张白细边圆角人像，左右各三颗宝蓝圆底白图标 + 下面一行字；
// 左下一块点阵，最下一道浅蓝细线
// ═══════════════════════════════════════════════════════════════════
const Y04 = [40, 76, 112]
talk({
  id: 'p27-frame-sides',
  name: '知识点·居中人像两侧图标',
  theme: 'night',
  a: '#5A8AC6',
  round: 0.1,
  texts: [
    ['left', '左边三个（/ 分隔）', '知识点/案例分析/工具推荐'],
    ['right', '右边三个（/ 分隔）', '思维导图/避坑指南/进阶学习'],
    ['iconsL', '左边图标', '星/文档/工具'],
    ['iconsR', '右边图标', '增长/剪贴板/目标']
  ],
  cells: [who(rect(27, 20, 48.4, 110, { face: false }))],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, { ...RING, w: 0.5 })
    mod(o, 'sides', '两侧图标', () => {
      const ink = pcol(o, 'sideInk', '字色', W)
      const L = icosOf(t('iconsL'), ['star', 'doc', 'gear'])
      const R = icosOf(t('iconsR'), ['chartUp', 'clip', 'target'])
        ;[
          [13.8, items(t('left'), 3), L],
          [87.4, items(t('right'), 3), R]
        ].forEach(([x, list, ic], side) =>
          (list as string[]).forEach((s, i) => {
            const y = Y04[i]
            popAt(g, kAt(o, 0.2 + side * 0.06, i, 0.12, 0.5), d.x(x as number), d.y(y), () => {
              disc(g, (ic as TIco[])[i] ?? 'star', d.x(x as number), d.y(y), 6.6, o.a, W, '', 0, 0.55)
              line(g, s, d.x(x as number), d.y(y + 12.6), HEI(5, ink, 700, { align: 'center', maxW: d.S * 24 }))
            })
          })
        )
    })
    mod(o, 'dots', '点阵', () => dotGrid(g, ...d.p(6.9, 142), 6, 5, 3, 0.36, 'rgba(160,185,235,0.55)', kAt(o, 0.5, 0, 0, 0.5)))
    rule(o, d, 160, 34, 65.5, 0.6)
  }
})

// ═══════════════════════════════════════════════════════════════════
// 05 圆角矩形人物遮罩左侧 + 右侧素材图片：左边高高的圆角人像，右边三张白卡（标题 + 素材照 / 四块配色色块 / 素材照）；
// 最下一道浅蓝细线
// ═══════════════════════════════════════════════════════════════════
const C05: Array<[number, number]> = [
  [13.7, 43.5],
  [62, 37],
  [104, 43]
]
const SW05 = ['#A9C4EE', '#7FA3DE', '#1B2D5C', '#A4B3CF']
talk({
  id: 'p27-frame-refs',
  name: '灵感来源·左人像右三张素材卡',
  theme: 'night',
  a: '#1B2D5C',
  round: 0.07,
  texts: [
    ['labels', '三张卡的标题（/ 分隔）', '灵感来源/配色参考/材质样张'],
    ['swatches', '配色色块（/ 分隔，#RRGGBB）', SW05.join('/')]
  ],
  cells: [
    who(rect(3.8, 13.7, 47.7, 133, { face: false })),
    rect(58.3, C05[0][0] + 12, 35.7, C05[0][1] - 15, { hold: 'image' }),
    rect(58.3, C05[2][0] + 12, 35.7, C05[2][1] - 15, { hold: 'image' })
  ],
  back: (o, d) => {
    C05.forEach(([y, h], i) => withA(o, i === 1 ? kAt(o, 0.15, 0, 0, 0.5) : cellIn(o, i === 0 ? 1 : 2), () => card(d.g, d.x(55), d.y(y), d.S * 41.5, d.S * h, 2.6, 'white', pcol(o, 'cardCol', '卡片颜色', PAPER))))
  },
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, { ...RING, w: 0.5 })
    const ink = pcol(o, 'labelInk', '卡片字色', INK)
    const labels = items(t('labels'), 3)
      ;[0, 2].forEach((ci, j) => withA(o, cellIn(o, j + 1), () => line(g, labels[ci] ?? '', d.x(58.6), d.y(C05[ci][0] + 6), HEI(5.2, ink, 800, { align: 'left', maxW: d.S * 34 }))))
    mod(o, 'swatches', '配色色块', () => {
      const k = kAt(o, 0.2, 0, 0, 0.5)
      const [y, h] = C05[1]
      withA(o, k, () => line(g, labels[1] ?? '', d.x(58.6), d.y(y + 6), HEI(5.2, ink, 800, { align: 'left', maxW: d.S * 34 })))
      const cols = items(t('swatches'), 6).filter((s) => /^#[0-9a-fA-F]{6}$/.test(s))
      const n = Math.max(1, cols.length)
      const gap = 1.4
      const w = (35.7 - gap * (n - 1)) / n
      cols.forEach((col, i) => {
        slide(g, kAt(o, 0.3, i, 0.06, 0.4), 0, d.s(3), () => {
          const c = g.c
          c.save()
          c.beginPath()
          rrSub(c, d.x(58.3 + i * (w + gap)), d.y(y + 12 + (h - 16 - Math.min(12.5, h - 16)) / 2), d.S * w, d.S * Math.min(12.5, h - 16), d.S * 1.2)
          c.fillStyle = col
          c.fill()
          c.restore()
        })
      })
    })
    rule(o, d, 162, 26.7, 76.4, 0.6)
  }
})

// ═══════════════════════════════════════════════════════════════════
// 06 圆形人物遮罩上方 + 底部横向素材条：上中白边椭圆人像，下面一条白色横条（四格：深蓝线稿图标 + 字，格间细竖线）；
// 最下一行白字 + 短白线
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p27-oval-iconbar',
  name: '一站式资料包·上椭圆下图标条',
  theme: 'night',
  a: '#1B2D5C',
  texts: [
    ['items', '横条四格（/ 分隔）', '思维导图/PPT模板/数据图表/参考文献'],
    ['icons', '图标', '思维导图/PPT/柱状图/书'],
    ['t', '底部一行', '一站式资料包 · 拿来就能用']
  ],
  cells: [who(oval(49, 50, 54, 60))],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, RING)
    mod(o, 'bar', '图标横条', () => {
      const ic = icosOf(t('icons'), ['mind', 'ppt', 'bars', 'book'])
      const ink = o.a
      rise(g, kAt(o, 0.15, 0, 0, 0.55), () => card(g, d.x(3.4), d.y(94), d.S * 92.6, d.S * 44, 2.8, 'white', pcol(o, 'barCol', '横条颜色', PAPER)))
      const list = items(t('items'), 5)
      const n = Math.max(1, list.length)
      const cw = 92.6 / n
      list.forEach((s, i) => {
        const cx = 3.4 + cw * (i + 0.5)
        popAt(g, kAt(o, 0.3, i, 0.08, 0.5), d.x(cx), d.y(110), () => {
          tico(g, ic[i] ?? 'star', d.x(cx), d.y(109), 5.8, ink, { lw: 0.11 })
          line(g, s, d.x(cx), d.y(127), HEI(5, ink, 700, { align: 'center', maxW: d.S * (cw - 2) }))
        })
        if (i > 0) withA(o, kAt(o, 0.25, 0, 0, 0.5), () => {
          const c = g.c
          c.fillStyle = 'rgba(30,45,90,0.14)'
          c.fillRect(d.x(3.4 + cw * i), d.y(99), Math.max(1, d.s(0.16)), d.S * 34)
        })
      })
    })
    capLine(o, t, d, 't', '底部一行', 154, 5.8, 163, 26, 0.55)
  }
})

// ═══════════════════════════════════════════════════════════════════
// 07 大圆形人物遮罩 + 重叠关键词标签：左边一个大白边椭圆人像，右边四颗胶囊标签一颗压一颗（三白一蓝，图标 + 词），
// 最下一行白字 + 短白线
// ═══════════════════════════════════════════════════════════════════
type Pill = { x: number; y: number; w: number; blue: boolean }
const P07: Pill[] = [
  { x: 54, y: 40.7, w: 41.4, blue: false },
  { x: 54, y: 64.4, w: 41.4, blue: true },
  { x: 51.7, y: 86.1, w: 43, blue: false },
  { x: 44.8, y: 106.7, w: 43.7, blue: false }
]
talk({
  id: 'p27-big-oval-tags',
  name: '高频考点·大椭圆叠放标签',
  theme: 'night',
  a: '#4A7BD6',
  texts: [
    ['tags', '四颗标签（/ 分隔）', '高频考点/解题技巧/易错提醒/冲刺必备'],
    ['icons', '标签图标', '星/笔/警告/目标'],
    ['t', '底部一行', '掌握这些 · 考试不慌']
  ],
  cells: [who(oval(36.8, 66, 68, 90))],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, RING)
    mod(o, 'tags', '叠放标签', () => {
      const ic = icosOf(t('icons'), ['star', 'pen', 'warn', 'target'])
      items(t('tags'), 4).forEach((s, i) => {
        const p = P07[i]
        const fill = p.blue ? o.a : pcol(o, 'tagCol', '白标签颜色', PAPER)
        const ink = p.blue ? W : INK
        slide(g, kAt(o, 0.2, i, 0.1, 0.5), d.s(10), 0, () => {
          bubble(g, d.x(p.x), d.y(p.y - 7.25), d.S * p.w, d.S * 14.5, 7.25, fill, { shadow: 'rgba(0,0,0,0.35)' })
          tico(g, ic[i] ?? 'star', d.x(p.x + 7.2), d.y(p.y), 3.6, ink, { solid: i === 0, hole: fill, lw: 0.13 })
          line(g, s, d.x(p.x + 13), d.y(p.y + 0.2), HEI(5.6, ink, 800, { align: 'left', maxW: d.S * (p.w - 16) }))
        })
      })
    })
    capLine(o, t, d, 't', '底部一行', 136, 6.1, 145, 25, 0.55, 48)
  }
})

// ═══════════════════════════════════════════════════════════════════
// 08 圆角矩形人物遮罩 + 画中画小素材：左边高圆角人像，右边两张白卡（标题 + 素材照），最下一行白字 + 短白线
// ═══════════════════════════════════════════════════════════════════
const C08: Array<[number, number]> = [
  [14, 60],
  [80, 60]
]
talk({
  id: 'p27-frame-pip',
  name: '看得更清楚·左人像右画中画',
  theme: 'night',
  a: '#FFFFFF',
  round: 0.07,
  texts: [
    ['labels', '两张卡的标题（/ 分隔）', '实物展示/局部放大'],
    ['t', '底部一行', '看得更清楚 · 学得更明白']
  ],
  cells: [who(rect(3.8, 14, 47.7, 126, { face: false })), ...C08.map(([y, h]) => rect(58.3, y + 12.5, 35.7, h - 15.5, { hold: 'image' }))],
  back: (o, d) => {
    C08.forEach(([y, h], i) => withA(o, cellIn(o, i + 1), () => card(d.g, d.x(55), d.y(y), d.S * 41.5, d.S * h, 2.6, 'white', pcol(o, 'cardCol', '卡片颜色', PAPER))))
  },
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, { ...RING, w: 0.5 })
    const ink = pcol(o, 'labelInk', '卡片字色', INK)
    items(t('labels'), 2).forEach((s, i) => withA(o, cellIn(o, i + 1), () => line(g, s, d.x(58.6), d.y(C08[i][0] + 6.2), HEI(5.2, ink, 800, { align: 'left', maxW: d.S * 34 }))))
    capLine(o, t, d, 't', '底部一行', 155, 6.2, 164, 26, 0.55, 48)
  }
})

// ═══════════════════════════════════════════════════════════════════
// 09 圆形人物遮罩 + 环绕素材图标与关键词：中间白边椭圆人像，外面一圈白色虚线（四段，在图标处断开），
// 四角四个白色线稿图标 + 字；最下一颗白胶囊（叶子图标 + 一句话）
// ═══════════════════════════════════════════════════════════════════
const OC09: Pt = [47.6, 72]
const I09: Pt[] = [
  [14.9, 37.6],
  [81.2, 37.6],
  [14.9, 92.6],
  [80.1, 92.6]
]
talk({
  id: 'p27-orbit-corners',
  name: '持续成长·椭圆人像虚线环四角图标',
  theme: 'night',
  a: '#1B2D5C',
  texts: [
    ['words', '四角（/ 分隔，左上 / 右上 / 左下 / 右下）', '时间管理/学习方法/知识积累/输出分享'],
    ['icons', '四角图标', '时钟/书/文档/分享'],
    ['pill', '底部胶囊', '持续成长 · 复合提升']
  ],
  cells: [who(oval(47.5, 69, 50, 58))],
  over: (o, t, d) => {
    const { g } = d
    const [cx, cy] = d.p(...OC09)
    personEdge(o, d, RING)
    mod(o, 'orbit', '虚线环', () => {
      const k = kAt(o, 0.1, 0, 0, 0.9)
      const col = pcol(o, 'orbitCol', '虚线颜色', 'rgba(236,241,250,0.85)')
      const R = d.S * 37
        ;[
          [238, 302],
          [326, 394],
          [58, 122],
          [146, 214]
        ].forEach(([a0, a1]) => dashArc(g, cx, cy, R, rad(a0), rad(a1), col, 0.32, [1.4, 1.1], k))
    })
    mod(o, 'icons', '四角图标', () => {
      const ic = icosOf(t('icons'), ['clock', 'book', 'doc', 'share'])
      const ink = pcol(o, 'iconInk', '字色', W)
      items(t('words'), 4).forEach((s, i) => {
        const [x, y] = I09[i]
        popAt(g, kAt(o, 0.3, i, 0.1, 0.5), d.x(x), d.y(y), () => {
          tico(g, ic[i] ?? 'star', d.x(x), d.y(y), 4.9, ink, { lw: 0.12 })
          line(g, s, d.x(x), d.y(y + 12), HEI(5.4, ink, 700, { align: 'center', maxW: d.S * 27 }))
        })
      })
    })
    mod(o, 'pill', '底部胶囊', () => {
      const ink = o.a
      popAt(g, kAt(o, 0.6, 0, 0, 0.5), d.x(47.8), d.y(140), () => {
        bubble(g, d.x(16.5), d.y(140 - 6.65), d.S * 62.5, d.S * 13.3, 6.65, pcol(o, 'pillCol', '胶囊颜色', PAPER), { shadow: 'rgba(0,0,0,0.3)' })
        tico(g, 'leaf', d.x(23.6), d.y(140), 3, ink, { lw: 0.12 })
        line(g, t('pill'), d.x(50.5), d.y(140.2), HEI(5, ink, 800, { align: 'center', maxW: d.S * 46 }))
      })
    })
  }
})

