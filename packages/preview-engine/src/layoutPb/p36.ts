/**
 * 排版 · 口播出镜 1:1 方形九款（「排版参考1/排版/WGg72.jpg」9 款 1:1 口播视频方形模板：浅蓝白底 + 深蓝粗标题 + 蓝色短横线 + 白色胶囊，
 * 讲解 / 分享主题）：圆形遮罩知识讲解、横向圆角横幅观点输出、竖向胶囊经验分享、双圆形对比、圆角框步骤流程、圆形下沉热点解读、
 * 多圆形清单、横幅数据说话、竖向椭圆总结。
 * 图集大标题（「9 款 1:1 口播视频方形模板 / 适用于中文口播…」）和每张卡上方的「1. 圆形遮罩 · 知识讲解」是标注，不做进画面。
 *
 * 版面是 1:1 方形（talk 的 board = SQ，100 × 100 单位）：1:1 正好铺满，16:9 左右、9:16 上下露出底色。
 * 量法：参考卡放大 2 倍裁图（_tmp_pb/p36/cNN.png，卡宽 ≈ 716 像素 = 100 单位）。参考卡是宽卡（高 49–53 单位），
 * 横向位置照参考，竖向按方形重新排开：左边标题块、下面胶囊 / 卡片一排，右边人像框拉高；字号比参考大一成。版面坐标见 elsTalk.ts。
 */
import { rrSub } from '../stickerPack/kit'
import { type G, FONT, line, textW } from './els'
import {
  type D,
  type O,
  type T,
  type TIco,
  HEI,
  SQ,
  block,
  card,
  cellIn,
  dot,
  dotGrid,
  edge,
  icosOf,
  items,
  kAt,
  mod,
  oval,
  path,
  pcol,
  personEdge,
  plus,
  popAt,
  rect,
  rise,
  slide,
  talk,
  tico,
  vsBadge,
  who
} from './elsTalk'

const INK = '#0F1B3D'
const SUB = '#2B3655'
const BLUE = '#2F6BEA'
/** 浅色款人像描边：白边 + 淡落影 */
const RING = { col: '#FFFFFF', w: 1, shadow: 'rgba(40,70,130,0.22)', blur: 3 }

/** 一行（或用 \n 折的几行）字元件；ink 写 null = 跟主色（直接读 o.a，元件自己的「主色」才调得动） */
function heading(
  o: O,
  t: T,
  d: D,
  key: string,
  label: string,
  x: number,
  y: number,
  size: number,
  weight: number,
  delay: number,
  ink: string | null,
  maxW = 44,
  lh = 1.4
): void {
  mod(o, key, label, () => {
    const col = ink === null ? o.a : pcol(o, `${key}Ink`, '字色', ink)
    rise(d.g, kAt(o, delay, 0, 0, 0.55), () => block(d.g, t(key), d.x(x), d.y(y), HEI(size, col, weight, { align: 'left', maxW: d.S * maxW }), lh))
  })
}

/** 标题块：两行粗标题 + 主色短横线 + 一行（或两行）小字，三个元件；subW = 小字的最大宽（默认同标题） */
function titleBlock(o: O, t: T, d: D, x: number, maxW: number, size = 6.8, subY = 40, subW = maxW): void {
  heading(o, t, d, 't', '标题', x, 19.5, size, 900, 0.15, INK, maxW)
  mod(o, 'rule', '短横线', () => {
    const k = kAt(o, 0.3, 0, 0, 0.5)
    if (k <= 0) return
    const c = o.c
    c.save()
    c.beginPath()
    rrSub(c, d.x(x), d.y(32.5), d.S * 7 * k, d.s(0.9), d.s(0.45))
    c.fillStyle = o.a
    c.fill()
    c.restore()
  })
  heading(o, t, d, 'sub', '小字', x, subY, 4.3, 600, 0.35, SUB, subW, 1.5)
}

/** 白色胶囊（左边一个主色线稿图标 + 字）；line = 只描边 */
function pill(g: G, d: D, x: number, y: number, w: number, h: number, text: string, ico: TIco | null, ink: string, icoCol: string, outline = false): void {
  card(g, d.x(x), d.y(y - h / 2), d.S * w, d.S * h, h / 2, outline ? 'line' : 'white', outline ? '' : '#FFFFFF', outline ? 'rgba(47,107,234,0.55)' : '')
  if (ico) {
    tico(g, ico, d.x(x + h * 0.5), d.y(y), h * 0.24, icoCol, { lw: 0.13 })
    line(g, text, d.x(x + h * 0.9), d.y(y + 0.2), HEI(4.4, ink, 700, { align: 'left', maxW: d.S * (w - h * 1.25) }))
  } else line(g, text, d.x(x + w / 2), d.y(y + 0.2), HEI(4.4, ink, 700, { align: 'center', maxW: d.S * (w - h * 0.6) }))
}

/** 「35%」「2.6倍」这类数字：末尾的单位缩小一号、和数字底边对齐 */
function numText(g: G, s: string, x: number, y: number, size: number, col: string): void {
  const m = /^(.*\d)(\D+)$/.exec(s)
  const ta = { size, family: FONT.en, weight: 800, color: col, align: 'left' as const }
  if (!m) {
    line(g, s, x, y, { ...ta, align: 'center' })
    return
  }
  const tb = { ...ta, size: size * 0.62, family: /[%％]/.test(m[2]) ? FONT.en : FONT.hei }
  const wa = textW(g, m[1], ta)
  const wb = textW(g, m[2], tb)
  const gap = 0.06 * size * g.u
  const x0 = x - (wa + gap + wb) / 2
  line(g, m[1], x0, y, ta)
  line(g, m[2], x0 + wa + gap, y + 0.3 * (size - tb.size) * g.u, tb)
}

// ═══════════════════════════════════════════════════════════════════
// 01 圆形遮罩 · 知识讲解：右边一个大圆人像（右边出画），左上蓝点 + 细线，两行深蓝粗标题 + 短横线 + 一行小字，下面三颗白胶囊
// ═══════════════════════════════════════════════════════════════════
const X01: Array<[number, number]> = [
  [3.5, 21],
  [26, 20],
  [47.5, 20]
]
talk({
  id: 'p36-circle-knowledge',
  name: '知识点·圆形遮罩知识讲解（方形）',
  theme: 'mist',
  board: SQ,
  a: BLUE,
  texts: [
    ['t', '标题（\\n 换行）', '知识点\n3分钟讲明白'],
    ['sub', '小字', '干货总结 · 轻松理解'],
    ['pills', '三颗胶囊（/ 分隔）', '定义/要点/案例'],
    ['icons', '胶囊图标', '盾牌/剪贴板/迭代']
  ],
  cells: [who(oval(73, 46, 64))],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, { ...RING, w: 0.5 })
    mod(o, 'mark', '蓝点细线', () => {
      const k = kAt(o, 0.05, 0, 0, 0.5)
      if (k <= 0) return
      dot(g, d.x(6.5), d.y(9), 1.2, o.a)
      path(g, [d.p(9.5, 9), d.p(9.5 + 10 * k, 9)], o.a, 0.5, 1)
    })
    titleBlock(o, t, d, 5.5, 40, 7)
    mod(o, 'pills', '三颗胶囊', () => {
      const ic = icosOf(t('icons'), ['shield', 'clip', 'refresh'])
      items(t('pills'), 3).forEach((s, i) => {
        const [x, w] = X01[i]
        rise(g, kAt(o, 0.45, i, 0.1, 0.5), () => pill(g, d, x, 87, w, 10, s, ic[i] ?? 'star', INK, o.a))
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 02 横向圆角横幅 · 观点输出：上面一条浅蓝渐变的圆角横幅，人像在横幅右半（左边淡进横幅），横幅左边写粗标题 + 短横线 + 一行字；
// 下面一条白色长条（三个圆圈勾 + 字，竖线隔开）
// ═══════════════════════════════════════════════════════════════════
const X02 = [19.5, 50, 80.5]
talk({
  id: 'p36-banner-view',
  name: '我的观点是·横向圆角横幅（方形）',
  theme: 'mist',
  board: SQ,
  a: BLUE,
  round: 0.08,
  texts: [
    ['t', '标题', '我的观点是'],
    ['sub', '小字', '3点看清本质'],
    ['bar', '下面三项（/ 分隔）', '现象/分析/结论'],
    ['icons', '三项图标', '勾/勾/增长']
  ],
  cells: [who(rect(46, 5, 51, 65, { fade: 'left' }))],
  // 横屏：两边各留三成，标题和人像之间插四成（人像连同横幅右边一起往右走），横幅和下面的白条跟着变宽，条里三项按比例铺开
  gx: [
    [0, 0.3],
    [45, 0.4],
    [100, 0.3]
  ],
  back: (o, d) => {
    mod(o, 'banner', '浅蓝横幅', () => {
      const c = o.c
      const k = kAt(o, 0, 0, 0, 0.5)
      if (k <= 0) return
      c.save()
      c.globalAlpha *= Math.min(1, k * 1.5)
      c.beginPath()
      rrSub(c, d.x(3), d.y(5), d.x(97) - d.x(3), d.S * 65, d.s(4))
      const lg = c.createLinearGradient(d.x(3), 0, d.x(97), 0)
      lg.addColorStop(0, pcol(o, 'bannerA', '横幅颜色（左）', '#EEF3FB'))
      lg.addColorStop(1, pcol(o, 'bannerB', '横幅颜色（右）', '#C7D8F2'))
      c.fillStyle = lg
      c.fill()
      c.restore()
    })
  },
  over: (o, t, d) => {
    const { g } = d
    heading(o, t, d, 't', '标题', 6.5, 22, 7.6, 900, 0.2, INK, 42)
    mod(o, 'rule', '短横线', () => {
      const k = kAt(o, 0.3, 0, 0, 0.5)
      if (k <= 0) return
      const c = o.c
      c.save()
      c.beginPath()
      rrSub(c, d.x(6.5), d.y(31.5), d.S * 7 * k, d.s(0.9), d.s(0.45))
      c.fillStyle = o.a
      c.fill()
      c.restore()
    })
    heading(o, t, d, 'sub', '小字', 6.5, 40, 4.8, 600, 0.35, SUB, 40)
    mod(o, 'bar', '白色长条', () => {
      const ic = icosOf(t('icons'), ['check', 'check', 'chartUp'])
      rise(g, kAt(o, 0.45, 0, 0, 0.5), () => {
        // 白条跟着插缝变宽；竖线和三项按白条实际的左右边比例落位（每项图标 + 字整体平移）
        const x0 = d.x(3)
        const bw = d.x(97) - x0
        const bx = (u: number): number => x0 + ((u - 3) / 94) * bw
        card(g, x0, d.y(77), bw, d.S * 18, 4, 'white', '#FFFFFF')
        const c = g.c
        c.save()
        c.fillStyle = 'rgba(160,175,205,0.6)'
          ;[34.7, 65.3].forEach((x) => c.fillRect(bx(x), d.y(81), Math.max(1, d.s(0.2)), d.S * 10))
        c.restore()
        items(t('bar'), 3).forEach((s, i) => {
          const x = bx(X02[i])
          tico(g, ic[i] ?? 'check', x - d.S * 6.5, d.y(86), 2.8, INK, { lw: 0.15 })
          line(g, s, x - d.S * 2.4, d.y(86.2), HEI(5, INK, 800, { align: 'left', maxW: d.S * 18 }))
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 03 竖向圆角胶囊 · 经验分享：右边一个白边竖胶囊人像，左边粗标题 + 短横线 + 一行字，下面三颗竖排白胶囊（蓝色图标 + 字）
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p36-capsule-tips',
  name: '工作3年·竖向圆角胶囊（方形）',
  theme: 'mist',
  board: SQ,
  a: BLUE,
  texts: [
    ['t', '标题（\\n 换行）', '工作3年\n总结的经验'],
    ['sub', '小字', '少走弯路 · 直接干货'],
    ['pills', '三颗胶囊（/ 分隔）', '避坑/方法/心得'],
    ['icons', '胶囊图标', '盾牌/灵感/笔']
  ],
  // 竖胶囊是整屏高的大人像：不加 face（按人脸推近会推得太近）
  cells: [who({ x: 56, y: 4, w: 36, h: 92, shape: 'capsule', face: false })],
  // 横屏：两边各留三成多，左边一列字和竖胶囊人像之间插三成（胶囊不变宽）
  gx: [
    [0, 0.35],
    [53, 0.3],
    [100, 0.35]
  ],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, { ...RING, w: 1.3 })
    titleBlock(o, t, d, 5, 46)
    mod(o, 'pills', '三颗胶囊', () => {
      const ic = icosOf(t('icons'), ['shield', 'bulb', 'pen'])
      items(t('pills'), 4).forEach((s, i) => {
        slide(g, kAt(o, 0.45, i, 0.1, 0.5), -d.s(6), 0, () => pill(g, d, 4, 54 + i * 12, 23, 9.6, s, ic[i] ?? 'star', INK, o.a))
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 04 双圆形组合 · 对比讲解：右边两个白边圆（左大圆 = 口播人物，右小圆 = 素材），中间一个白色 VS 圆章；
// 左边粗标题 + 短横线 + 一行字，下面两颗描边胶囊
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p36-vs-circles',
  name: 'A方案vsB方案·双圆形对比（方形）',
  theme: 'mist',
  board: SQ,
  a: BLUE,
  texts: [
    ['t', '标题（\\n 换行）', 'A方案 vs B方案\n如何选择？'],
    ['sub', '小字', '优缺点对比 · 帮你决策'],
    ['pills', '两颗胶囊（/ 分隔）', 'A方案 特点/B方案 优势'],
    ['vs', '圆章里的字', 'VS']
  ],
  cells: [who(oval(56, 50, 40)), oval(85.5, 53, 30, 30, { hold: 'user' })],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, { ...RING, w: 1 })
    edge(o, d, 1, '#FFFFFF', 1, cellIn(o, 1), 'rgba(40,70,130,0.22)', 3)
    mod(o, 'vs', 'VS 圆章', () => vsBadge(g, d.x(72.5), d.y(47), 5.2, '#FFFFFF', INK, kAt(o, 0.5, 0, 0, 0.5), t('vs')))
    titleBlock(o, t, d, 4, 60, 6.4, 40, 33)
    mod(o, 'pills', '两颗胶囊', () => {
      items(t('pills'), 2).forEach((s, i) => {
        rise(g, kAt(o, 0.5, i, 0.1, 0.5), () => pill(g, d, 3 + i * 23, 86, 21, 9.5, s, null, o.a, o.a, true))
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 05 圆角矩形框 · 步骤流程：整张一圈浅蓝圆角框，人像在右半（左边淡进底色），左上粗标题 + 短横线 + 一行字，
// 下面四张白色小卡（蓝色图标 + 「1 选题」）用箭头连起来
// ═══════════════════════════════════════════════════════════════════
const X05 = [5.5, 28.5, 51.5, 74.5]
talk({
  id: 'p36-steps-frame',
  name: '4步搞定·圆角框步骤流程（方形）',
  theme: 'mist',
  board: SQ,
  a: BLUE,
  round: 0.06,
  texts: [
    ['t', '标题（\\n 换行）', '4步搞定\n内容创作流程'],
    ['sub', '小字', '从0到1 · 超详细'],
    ['steps', '四步（/ 分隔）', '选题/策划/执行/优化'],
    ['icons', '四步图标', '目标/文档/播放/勾']
  ],
  cells: [who(rect(44, 3, 53, 94, { fade: 'left', face: false }))],
  // 横屏：两边各留三成，标题和人像之间插四成（人像连同框的右边一起往右走），圆角框跟着变宽，
  // 下面四张卡和箭头按框实际的左右边比例横向铺开（卡片跟着变宽）
  gx: [
    [0, 0.3],
    [42, 0.4],
    [100, 0.3]
  ],
  over: (o, t, d) => {
    const { g } = d
    const fx0 = d.x(1.6)
    const fw = d.x(98.4) - fx0
    const fx = (u: number): number => fx0 + ((u - 1.6) / 96.8) * fw
    mod(o, 'frame', '浅蓝圆角框', () => {
      const k = kAt(o, 0, 0, 0, 0.6)
      if (k <= 0) return
      const c = g.c
      c.save()
      c.globalAlpha *= Math.min(1, k * 1.5)
      c.beginPath()
      rrSub(c, fx0, d.y(1.6), fw, d.S * 96.8, d.s(4))
      c.lineWidth = Math.max(1, d.s(0.8))
      c.strokeStyle = pcol(o, 'frameCol', '框颜色', 'rgba(150,182,236,0.9)')
      c.shadowColor = 'rgba(80,120,200,0.25)'
      c.shadowBlur = d.s(2)
      c.stroke()
      c.restore()
    })
    titleBlock(o, t, d, 5.6, 40)
    mod(o, 'steps', '四步卡片', () => {
      const ic = icosOf(t('icons'), ['target', 'doc', 'play', 'check'])
      const list = items(t('steps'), 4)
      list.forEach((s, i) => {
        const x = X05[i]
        const cx = fx(x + 8)
        rise(g, kAt(o, 0.4, i, 0.1, 0.5), () => {
          card(g, fx(x), d.y(70), fx(x + 16) - fx(x), d.S * 20, 2.4, 'white', '#FFFFFF')
          tico(g, ic[i] ?? 'star', cx, d.y(77), 3.4, o.a, { lw: 0.15 })
          line(g, `${i + 1} ${s}`, cx, d.y(85.6), HEI(4.2, INK, 800, { align: 'center', maxW: d.S * 15 }))
        })
        if (i < list.length - 1) path(g, [[fx(x + 17.6), d.y(80)], [fx(x + 21.4), d.y(80)]], INK, 0.5, kAt(o, 0.5, i, 0.1, 0.4), null, 1.4)
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 06 圆形下沉 · 热点解读：右下一个往下沉的大圆人像（底边、右边出画），左上粗标题 + 短横线 + 一行字，
// 下面三颗深蓝实心圆（白色图标）+ 字
// ═══════════════════════════════════════════════════════════════════
const X06 = [10, 28.5, 47]
talk({
  id: 'p36-circle-sink',
  name: '热点事件·圆形下沉热点解读（方形）',
  theme: 'mist',
  board: SQ,
  a: '#13234F',
  texts: [
    ['t', '标题（\\n 换行）', '热点事件\n深度解读'],
    ['sub', '小字', '真相 · 影响 · 启示'],
    ['items', '三项（/ 分隔）', '事件回顾/核心分析/我的启示'],
    ['icons', '三项图标', '指南针/盾牌/灵感']
  ],
  // 大圆下沉、半身取景：不加 face（按人脸推近只剩一张脸）
  cells: [who(oval(72, 64, 70, 70, { face: false }))],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, { ...RING, w: 0.5 })
    titleBlock(o, t, d, 4.5, 40)
    mod(o, 'items', '三颗深蓝圆', () => {
      const ic = icosOf(t('icons'), ['compass', 'shield', 'bulb'])
      items(t('items'), 3).forEach((s, i) => {
        const x = X06[i]
        popAt(g, kAt(o, 0.45, i, 0.1, 0.5), d.x(x), d.y(63), () => {
          dot(g, d.x(x), d.y(63), 6.8, o.a, 1.5)
          tico(g, ic[i] ?? 'star', d.x(x), d.y(63), 3.4, '#FFFFFF', { solid: true, hole: o.a })
          line(g, s, d.x(x), d.y(76.5), HEI(3.9, INK, 800, { align: 'center', maxW: d.S * 17.5 }))
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 07 多圆形点缀 · 清单模板：右边一个白边大圆人像 + 两个白边小圆素材，左上粗标题 + 短横线 + 一行字，
// 下面一颗白胶囊（蓝色勾圆 + 一行粗字），几处淡蓝点阵 / 小十字
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p36-multi-circles',
  name: '今日清单·多圆形点缀（方形）',
  theme: 'mist',
  board: SQ,
  a: BLUE,
  texts: [
    ['t', '标题（\\n 换行）', '今日清单\n5件事提升效率'],
    ['sub', '小字', '打卡践行 · 立即行动'],
    ['pill', '底部胶囊', '5个高价值习惯 / 建议收藏']
  ],
  cells: [who(oval(78, 47, 42)), oval(54, 24, 23, 23, { hold: 'user' }), oval(42, 64, 26, 26, { hold: 'user' })],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, { ...RING, w: 1.1 })
    edge(o, d, 1, '#FFFFFF', 1, cellIn(o, 1), 'rgba(40,70,130,0.22)', 3)
    edge(o, d, 2, '#FFFFFF', 1, cellIn(o, 2), 'rgba(40,70,130,0.22)', 3)
    titleBlock(o, t, d, 4.5, 37, 6.4)
    mod(o, 'pill', '底部胶囊', () => {
      rise(g, kAt(o, 0.55, 0, 0, 0.5), () => {
        card(g, d.x(4), d.y(81.5), d.S * 62, d.S * 11, 5.5, 'white', '#FFFFFF')
        dot(g, d.x(10), d.y(87), 3, o.a)
        tico(g, 'check', d.x(10), d.y(87), 1.9, '#FFFFFF', { lw: 0.22 })
        line(g, t('pill'), d.x(15.5), d.y(87.2), HEI(4.6, INK, 800, { align: 'left', maxW: d.S * 48 }))
      })
    })
    const dotsCol = 'rgba(110,150,225,0.55)'
    mod(o, 'dotsL', '点阵（左）', () => dotGrid(g, d.x(5), d.y(60), 4, 3, 2.6, 0.45, dotsCol, kAt(o, 0.6, 0, 0, 0.5)))
    mod(o, 'dotsR', '点阵（右）', () => {
      const k = kAt(o, 0.65, 0, 0, 0.5)
      dotGrid(g, d.x(84), d.y(86), 4, 3, 2.6, 0.45, dotsCol, k)
      plus(g, d.x(69), d.y(10), 1.2, dotsCol, 0.3, k)
      plus(g, d.x(62), d.y(70), 1, dotsCol, 0.3, k)
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 08 横向圆角横幅 · 数据说话：右上一个圆人像，左上粗标题 + 短横线；下面一条深蓝圆角横幅，三组浅蓝大数字 + 白字，竖线隔开
// ═══════════════════════════════════════════════════════════════════
const X08 = [18, 50, 82]
talk({
  id: 'p36-data-banner',
  name: '数据说话·横幅数据（方形）',
  theme: 'mist',
  board: SQ,
  a: '#8FB8FF',
  texts: [
    ['t', '标题（\\n 换行）', '数据说话\n背后真相'],
    ['nums', '三个数字（/ 分隔）', '↑35%/78%/2.6倍'],
    ['labels', '数字下面的字（/ 分隔）', '增长率/占比/提升']
  ],
  // 圆里取半身：不加 face（按人脸推近只剩一张脸）
  cells: [who(oval(66, 32, 50, 50, { face: false }))],
  // 横屏：两边各留三成，标题和圆人像之间插四成，下面的深蓝横幅跟着变宽，三组数字和竖线按比例铺开
  gx: [
    [0, 0.3],
    [37, 0.4],
    [100, 0.3]
  ],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, { ...RING, w: 0.5 })
    heading(o, t, d, 't', '标题', 5.5, 19.5, 7, 900, 0.15, INK, 34)
    mod(o, 'rule', '短横线', () => {
      const k = kAt(o, 0.3, 0, 0, 0.5)
      if (k <= 0) return
      const c = o.c
      c.save()
      c.beginPath()
      rrSub(c, d.x(5.5), d.y(33), d.S * 7 * k, d.s(0.9), d.s(0.45))
      c.fillStyle = BLUE
      c.fill()
      c.restore()
    })
    mod(o, 'banner', '深蓝数据横幅', () => {
      const nums = items(t('nums'), 3)
      const labels = items(t('labels'), 3)
      const ink = pcol(o, 'labelInk', '字色', '#FFFFFF')
      // 横幅跟着插缝变宽；竖线和三组数字按横幅实际的左右边比例落位
      const x0 = d.x(2)
      const bw = d.x(98) - x0
      const bx = (u: number): number => x0 + ((u - 2) / 96) * bw
      rise(g, kAt(o, 0.35, 0, 0, 0.55), () => {
        card(g, x0, d.y(60), bw, d.S * 37, 4, 'white', pcol(o, 'bannerCol', '横幅颜色', '#0B1E44'))
        const c = g.c
        c.save()
        c.fillStyle = 'rgba(255,255,255,0.25)'
          ;[34, 66].forEach((x) => c.fillRect(bx(x), d.y(66), Math.max(1, d.s(0.2)), d.S * 25))
        c.restore()
      })
      nums.forEach((s, i) => {
        const x = bx(X08[i])
        popAt(g, kAt(o, 0.5, i, 0.1, 0.5), x, d.y(78), () => {
          numText(g, s, x, d.y(72.5), 9.6, o.a)
          line(g, labels[i] ?? '', x, d.y(87), HEI(4.8, ink, 700, { align: 'center', maxW: d.S * 28 }))
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 09 竖向椭圆遮罩 · 总结陈述：右边一个白边竖椭圆人像，左边粗标题 + 短横线 + 两行小字，下面三颗白胶囊（深蓝图标 + 字）
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p36-oval-summary',
  name: '总结陈述·竖向椭圆遮罩（方形）',
  theme: 'mist',
  board: SQ,
  a: BLUE,
  texts: [
    ['t', '标题（\\n 换行）', '总结陈述\n3点核心 takeaway'],
    ['sub', '小字（\\n 换行）', '记住这3点\n足以应对大多数场景'],
    ['pills', '三颗胶囊（/ 分隔）', '核心1 认知/核心2 方法/核心3 行动'],
    ['icons', '胶囊图标', '文档/指南针/盾牌']
  ],
  // 竖椭圆是整屏高的大人像：不加 face
  cells: [who(oval(71, 52, 40, 92, { face: false }))],
  // 横屏：两边各留三成多，左边一列字和竖椭圆人像之间插三成（椭圆不变宽）
  gx: [
    [0, 0.35],
    [49.5, 0.3],
    [100, 0.35]
  ],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, { ...RING, w: 1.3 })
    titleBlock(o, t, d, 4.5, 44, 6.6, 43)
    mod(o, 'pills', '三颗胶囊', () => {
      const ic = icosOf(t('icons'), ['doc', 'compass', 'shield'])
      items(t('pills'), 4).forEach((s, i) => {
        slide(g, kAt(o, 0.45, i, 0.1, 0.5), -d.s(6), 0, () => pill(g, d, 4, 60 + i * 12, 34, 9.6, s, ic[i] ?? 'star', INK, INK))
      })
    })
  }
})
