/**
 * 排版 · 口播出镜 P24（「排版参考1/排版/3Io3Q.jpg」：9 种竖版口播视频模板（全新设计），浅色学习主题）。
 * 整张图顶上的「9 种竖版口播视频模板（全新设计）」和每张卡左上的蓝底编号 + 两行说明（「1 圆形人物遮罩 + 顶部关键词横幅
 * + 底部素材条」）是图集自己的标注，不做进画面。
 *
 * 版面：每张卡放大 2 倍（_tmp_pb/p24/cNN.png，卡宽 494 / 500 / 496）去掉顶上的编号说明（y0），量法见 talkKit.ts。
 * 人物格 = 口播主画面（role face 按人脸取景，ring false 框自己画）；素材格 = 上层轨道，没放素材时露出底层的占位。
 */
import { TAU, clamp, rgba } from '../stickerPack/kit'
import { line } from './els'
import {
  FROST,
  HEI,
  LT,
  type BM,
  type CardLook,
  type G,
  type Glyph,
  type O,
  ap,
  bc,
  bcircle,
  bob,
  card,
  cellFill,
  cellHalo,
  cellRing,
  dotGrid,
  glyph,
  holeFill,
  holePanel,
  iconBar,
  labelsUnder,
  lightBg,
  listOf,
  mod,
  pairsOf,
  pcol,
  pop,
  quoteLines,
  rise,
  rule,
  scallopSub,
  slideIn,
  slot,
  talk,
  waves
} from './talkKit'

/** 浅色卡底（参考取色：上 #EAF3FD → 下 #EFF2F9）+ 两团白光 */
const BG1 = '#EAF3FD'
const BG2 = '#EFF2F9'
/** 字（参考近黑，略带藏青）/ 线稿图标（深蓝）/ 人像后面那块浅蓝（抠好的透明人像时露出来） */
const INK = '#0E1428'
const BLUE = '#0B3AA8'
const SKY: [string, string] = ['#CCDAEE', '#B5C9E5']

/** 浅色学习底：上下渐变 + 两团白光（glows 同 lightBg） */
function bg(o: O, B: BM, glows: Array<[number, number, number, number]> = [
  [80, 330, 260, 0.55],
  [430, 260, 240, 0.45]
]): void {
  lightBg(o, B, glows, BG1, BG2)
}

/** 底部三道淡蓝柔波（参考 y = ry 一带起伏到画面底）：后面一道白亮边，前面两道浅蓝 */
function softWaves(o: O, B: BM, ry: number): void {
  waves(o, B, ry, ['rgba(255,255,255,0.75)', 'rgba(184,209,245,0.5)', 'rgba(212,228,250,0.88)'], 22)
}

/** 白色浮卡（素材卡 / 金句卡）：白底、白细边、淡蓝落影 */
function cardLook(B: BM, fill: string): CardLook {
  return { ...FROST, fill, edge: 'rgba(255,255,255,1)', edgeW: B.k(1.5), shadow: 'rgba(40,80,150,0.13)', blur: B.k(24), oy: B.k(5) }
}

/** 托着素材格 i 的浮卡（跟着格子走）：左右各比格子宽 px、上面多 top（放标题）、下面多 bottom（参考像素），r 单位 */
function cardAround(o: O, g: G, B: BM, i: number, px: number, top: number, bottom: number, look: CardLook, r: number): void {
  const q = o.cells[i]
  if (!q) return
  card(g, q.x - B.d(px), q.y - B.d(top), q.w + B.d(px * 2), q.h + B.d(top + bottom), r, look, 1)
}

/** 素材格 i 上方居中的一行标题（中线离格子上沿 dy 参考像素） */
function titleAbove(o: O, g: G, B: BM, i: number, s: string, dy: number, size: number, ink: string, k = 1): void {
  const q = o.cells[i]
  if (!q || !s || k <= 0) return
  g.c.save()
  g.c.globalAlpha *= clamp(k * 1.5, 0, 1)
  line(g, s, q.x + q.w / 2, q.y - B.d(dy), HEI(size, ink, 700, { align: 'center', maxW: q.w * 1.12 }))
  g.c.restore()
}

/** 实心小圆点（右下角那颗蓝球）：参考坐标 + 半径 */
function ball(o: O, g: G, B: BM, rx: number, ry: number, rr: number, k: number): void {
  const [x, y] = B.p(rx, ry)
  const R = B.d(rr)
  pop(g, k, x, y, () => {
    const c = o.c
    const gr = c.createLinearGradient(x - R, y - R, x + R, y + R)
    gr.addColorStop(0, '#9CC3FA')
    gr.addColorStop(1, '#5C92EE')
    c.beginPath()
    c.arc(x, y, R, 0, TAU)
    c.fillStyle = gr
    c.fill()
  })
}

// ═══════════════════════════════════════════════════════════════════
// 01 圆形人物遮罩 + 顶部关键词横幅 + 底部素材条（c01，494 × 714，编号说明到 y 120）
// 顶上一条白色胶囊横幅（三个蓝色线稿图标 + 关键词），中间大圆人像（白细边），底下一块白板托着三张素材 + 名字；
// 左边一小块淡蓝点阵。白板压住人像圆的下沿（素材格从白板上挖出来）
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p24-top-banner',
  name: '学习·关键词横幅',
  board: {
    y0: 120,
    W: 494,
    H: 594,
    // 9:16 多出来的高：顶上最多（平台顶栏），横幅和人像之间一些，底下留给字幕区；人像和白板之间不插（白板压着人像下沿）
    gy: [
      [120, 1.4],
      [200, 0.8],
      [714, 1.2]
    ]
  },
  a: '#2F6BE0',
  texts: [
    ['kw', '顶部关键词（/ 分隔）', '高效学习/时间管理/专注成长'],
    ['names', '素材名（/ 分隔）', '思维导图/时间规划表/学习笔记']
  ],
  rounds: [['roundSub', '素材圆角', 1.9]],
  // 人像圆下沿刚好挨着素材格上沿（人物格最后画，压到素材格上会从白板的洞里露出来）
  cells: [
    bcircle(251, 366, 318, { role: 'face', ring: false, anim: 'none' }),
    bc(30, 526, 136, 124, { roundKey: 'roundSub' }),
    bc(180, 526, 138, 124, { roundKey: 'roundSub' }),
    bc(332, 526, 136, 124, { roundKey: 'roundSub' })
  ],
  under: (o, B, g) => {
    lightBg(o, B, [
      [80, 330, 260, 0.55],
      [430, 260, 240, 0.45]
    ], BG1, BG2)
    // 人像圆后面一圈淡蓝底（人像是抠好的透明人像时露出来，参考图里圆里是浅蓝）
    const q = o.cells[0]
    if (q) {
      const c = o.c
      c.save()
      c.beginPath()
      c.ellipse(q.x + q.w / 2, q.y + q.h / 2, q.w / 2, q.h / 2, 0, 0, Math.PI * 2)
      const gr = c.createLinearGradient(0, q.y, 0, q.y + q.h)
      gr.addColorStop(0, '#D5E3F6')
      gr.addColorStop(1, '#B9CFEC')
      c.fillStyle = gr
      c.fill()
      c.restore()
    }
    slot(o, g, 1, false, 'mindmap')
    slot(o, g, 2, false, 'calendar')
    slot(o, g, 3, false, 'notebook')
  },
  over: (o, t, g, B) => {
    // 人像圆的白细边（跟着人物格走，不做元件）
    cellRing(o, g, 0, pcol(o, 'ringCol', '人像描边', '#FFFFFF'), B.k(5), ap(o, 0, 0.5), 'rgba(80,120,200,0.25)', B.k(14), 0, [1, 2, 3])
    // 底部白板（托着三张素材 + 名字）：压在人像下沿上，素材格挖出来；跟着三张素材走
    const tiles = [1, 2, 3].map((i) => o.cells[i]).filter(Boolean)
    if (tiles.length) {
      const x0 = Math.min(...tiles.map((q) => q.x)) - B.d(12)
      const x1 = Math.max(...tiles.map((q) => q.x + q.w)) + B.d(12)
      const y0 = Math.min(...tiles.map((q) => q.y)) - B.d(14)
      const y1 = Math.max(...tiles.map((q) => q.y + q.h)) + B.d(50)
      const look: CardLook = { ...FROST, fill: pcol(o, 'panelCol', '底板颜色', '#FFFFFF'), shadow: 'rgba(40,80,150,0.14)', blur: B.k(26), oy: B.k(6) }
      holePanel(o, g, x0, y0, x1 - x0, y1 - y0, B.k(16), look, [1, 2, 3], ap(o, 0.1, 0.5))
      const names = listOf(t('names'))
      labelsUnder(o, g, [1, 2, 3], names.map((s) => [s, ''] as [string, string]), HEI(B.k(22.5), pcol(o, 'nameInk', '素材名字色', LT.ink), 700), null, B.k(23), 0, ap(o, 0.35, 0.8))
    }

    mod(o, 'kw', '顶部关键词横幅', () => {
      const kw = listOf(t('kw')).slice(0, 4)
      const icons = ['book', 'calendar', 'target', 'star'] as const
      iconBar(g, kw.map((s, i) => [icons[i], s]), B.x(22), B.x(475), B.y(160), {
        size: B.k(22),
        h: B.k(60),
        ink: pcol(o, 'kwInk', '字色', LT.ink),
        iconInk: o.a,
        iconR: B.k(12),
        weight: 700,
        look: { ...FROST, fill: 'rgba(255,255,255,0.92)', shadow: 'rgba(40,80,150,0.12)', blur: B.k(20), oy: B.k(4) }
      }, ap(o, 0.15, 0.8))
    })

    mod(o, 'dots', '点阵', () => dotGrid(g, B.x(28), B.y(270), 4, 6, B.k(15), B.k(2.6), 'rgba(140,175,230,0.55)', ap(o, 0.4, 0.5)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 02 圆角矩形人物左中 + 右侧浮动素材卡片（c02，500 × 714，编号说明到 y 118）
// 左边一张竖长的圆角人像（浅蓝底），右边三张白色浮卡：一行标题 + 下面放素材（参考是饼图 / 番茄钟 / 清单）；
// 左下一小块点阵、右下一颗蓝色小圆
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p24-float-cards',
  name: '学习·右侧浮动素材卡',
  board: {
    y0: 118,
    W: 500,
    H: 596,
    // 9:16 多出来的高：上下各一些，三张卡之间各一些（人像竖条跟着拉长）
    gy: [
      [118, 1.2],
      [308, 0.6],
      [489, 0.6],
      [714, 1.0]
    ],
    // 横屏 / 方屏多出来的宽：人像和浮卡之间分一份（左右分开），两边各一份
    gx: [
      [0, 1],
      [266, 0.9],
      [500, 1]
    ]
  },
  texts: [['names', '素材标题（/ 分隔）', '时间管理四象限/番茄钟计时器/专注力技巧清单']],
  rounds: [
    ['roundMain', '人像圆角', 6],
    ['roundSub', '素材圆角', 1.6]
  ],
  // 人像竖条不按人脸推近（9:16 下拉得很长，按脸推近就只剩一张大脸），放第 0 格按顺序配最下层轨道
  cells: [
    bc(20, 147, 237, 465, { anim: 'none', roundKey: 'roundMain' }, 'y'),
    bc(289, 186, 174, 104, { roundKey: 'roundSub' }),
    bc(289, 367, 174, 104, { roundKey: 'roundSub' }),
    bc(289, 546, 174, 96, { roundKey: 'roundSub' })
  ],
  under: (o, B, g) => {
    bg(o, B)
    cellFill(o, 0, SKY[0], SKY[1])
    // 白色浮卡（跟着素材格走）+ 素材占位
    const look = cardLook(B, pcol(o, 'cardCol', '卡片颜色', '#FFFFFF'))
    for (const i of [1, 2, 3]) cardAround(o, g, B, i, 14, 50, 10, look, B.k(16))
    slot(o, g, 1, false, 'pie')
    slot(o, g, 2, false, 'tomato')
    slot(o, g, 3, false, 'clip')
  },
  over: (o, t, g, B) => {
    const names = listOf(t('names'))
    const ink = pcol(o, 'nameInk', '标题字色', INK)
      ;[1, 2, 3].forEach((i, j) => titleAbove(o, g, B, i, names[j] ?? '', 23, B.k(22), ink, ap(o, 0.1 + j * 0.12, 0.5)))

    mod(o, 'deco', '点缀', () => {
      const k = ap(o, 0.4, 0.5)
      dotGrid(g, B.x(30), B.y(660), 6, 3, B.k(14), B.k(2.4), 'rgba(140,175,230,0.6)', k)
      ball(o, g, B, 460, 688, 17, k)
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 03 柔和圆形人物右上 + 左侧图标关键词列表（c03，496 × 714，编号说明到 y 118）
// 右上一个大圆人像（一圈白色柔光，右边出画），左边四行「深蓝线稿图标 + 黑粗字」，底下三道淡蓝柔波
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p24-icon-list',
  name: '学习·左侧图标关键词',
  board: {
    y0: 118,
    W: 496,
    H: 596,
    // 9:16 多出来的高：上下各一些，四行关键词之间各一点
    gy: [
      [118, 1.2],
      [296, 0.45],
      [400, 0.45],
      [504, 0.45],
      [714, 1.0]
    ],
    // 横屏 / 方屏多出来的宽：关键词列和人像之间分一份，两边各一份
    gx: [
      [0, 1],
      [251, 0.9],
      [496, 1]
    ]
  },
  a: BLUE,
  texts: [['kw', '关键词（/ 分隔）', '目标清晰/计划先行/专注执行/复盘优化']],
  // 人像圆右边伸出版面（参考里被卡片右边切掉一块）：9:16 出画，横屏 / 方屏整圆露出来
  cells: [bcircle(392, 264, 280, { role: 'face', ring: false, anim: 'none' })],
  under: (o, B) => {
    bg(o, B, [
      [90, 420, 280, 0.6],
      [400, 240, 260, 0.4]
    ])
    cellFill(o, 0, SKY[0], SKY[1])
    softWaves(o, B, 600)
  },
  over: (o, t, g, B) => {
    // 人像圆：一圈白色柔光 + 白细边（跟着人物格走）
    const k0 = ap(o, 0, 0.6)
    cellHalo(o, g, 0, pcol(o, 'haloCol', '人像柔光', '#FFFFFF'), B.k(26), k0)
    cellRing(o, g, 0, 'rgba(255,255,255,0.85)', B.k(3), k0)

    mod(o, 'list', '图标关键词', () => {
      const kw = listOf(t('kw')).slice(0, 6)
      const n = kw.length
      if (!n) return
      const icons: Glyph[] = ['target', 'calendar', 'clock', 'growth', 'star', 'check']
      const step = n <= 4 ? 104 : (556 - 244) / (n - 1)
      const ink = pcol(o, 'ink', '字色', INK)
      kw.forEach((s, i) => {
        const k = ap(o, 0.12 + i * 0.12, 0.5)
        const y = B.y(244 + i * step)
        slideIn(g, k, -B.d(40), () => {
          glyph(g, icons[i], B.x(62), y, B.k(26), o.a, { lw: B.k(5) })
          line(g, s, B.x(112), y, HEI(B.k(28), ink, 700, { align: 'left', maxW: B.d(140) }))
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 04 圆角矩形人物底部 + 顶部双素材并列（c04，494 × 688，编号说明到 y 112）
// 上面并排两张白卡：左卡「标题 + 一张素材」，右卡「标题 + 两行金句（大引号）」；下面一张横向大圆角人像，底下柔波
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p24-dual-top',
  name: '学习·顶部双卡',
  board: {
    y0: 112,
    W: 494,
    H: 576,
    // 9:16 多出来的高：顶上、双卡和人像之间各一些，人像中间插一道（人像跟着拉高），底下留给字幕区
    gy: [
      [112, 1.0],
      [328, 0.45],
      [478, 0.8],
      [688, 0.9]
    ]
  },
  texts: [
    ['title1', '左卡标题', '学习资料包'],
    ['title2', '右卡标题', '励志语录卡'],
    ['quote', '右卡金句（/ 换行）', '自律是/自由的开始']
  ],
  rounds: [
    ['roundMain', '人像圆角', 4.5],
    ['roundSub', '素材圆角', 2]
  ],
  cells: [
    bc(21, 335, 451, 287, { role: 'face', ring: false, anim: 'none', roundKey: 'roundMain' }, 'y'),
    bc(29, 184, 198, 127, { roundKey: 'roundSub' })
  ],
  under: (o, B, g) => {
    bg(o, B)
    softWaves(o, B, 640)
    cellFill(o, 0, SKY[0], SKY[1])
    cardAround(o, g, B, 1, 7, 59, 9, cardLook(B, pcol(o, 'cardCol', '卡片颜色', '#FFFFFF')), B.k(16))
    slot(o, g, 1, false, 'book')
  },
  over: (o, t, g, B) => {
    const ink = pcol(o, 'ink', '字色', INK)
    titleAbove(o, g, B, 1, t('title1'), 26, B.k(24), ink, ap(o, 0.1, 0.5))

    mod(o, 'quote', '金句卡', () => {
      const k = ap(o, 0.2, 0.6)
      rise(g, k, B.d(30), () => {
        card(g, B.x(246), B.y(125), B.x(473) - B.x(246), B.y(320) - B.y(125), B.k(16), cardLook(B, pcol(o, 'cardCol', '卡片颜色', '#FFFFFF')), 1)
        line(g, t('title2'), B.x(360), B.y(158), HEI(B.k(24), ink, 700, { align: 'center', maxW: B.d(200) }))
        const rows = listOf(t('quote')).slice(0, 3)
        quoteLines(g, rows, B.x(356), B.y(rows.length > 2 ? 212 : 226), HEI(B.k(29), ink, 500, { maxW: B.d(168) }), B.d(rows.length > 2 ? 38 : 44), '', k)
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 05 圆形人物居中 + 六角关键词环绕（c05，500 × 688，编号说明到 y 112）
// 中间一个椭圆人像（浅蓝底、白色柔边），外面一圈虚点轨道，七枚白色花边圆章错落绕着：
// 有的「图标 + 一行字」、有的两行大字；左下一颗蓝色小圆
// ═══════════════════════════════════════════════════════════════════
/** 七枚圆章：圆心（参考像素）、图标；top = 字在上图标在下，没图标 = 两行大字 */
const BADGES: Array<{ x: number; y: number; icon?: Glyph; top?: boolean }> = [
  { x: 245, y: 180, icon: 'clock', top: true },
  { x: 88, y: 236 },
  { x: 401, y: 237 },
  { x: 70, y: 398, icon: 'target' },
  { x: 427, y: 398, icon: 'pen' },
  { x: 133, y: 548, icon: 'growth' },
  { x: 359, y: 560, icon: 'sprout' }
]

talk({
  id: 'p24-badge-ring',
  name: '学习·花边关键词环绕',
  board: {
    y0: 112,
    W: 500,
    H: 576,
    // 9:16 多出来的高：上下各一些，圆章上中下三层之间各一点（轨道跟着变成竖椭圆）
    gy: [
      [112, 1.0],
      [300, 0.35],
      [470, 0.35],
      [688, 0.9]
    ],
    // 横屏 / 方屏：圆章环横向拉开到 1.6 倍（圆章跟着往两边走，虚点轨道跟着变扁宽，人像不变）
    wide: { fx: 1.6 }
  },
  texts: [['kw', '关键词（/ 分隔，最多 7 个）', '时间规划/学习方法/高效专注/目标管理/笔记整理/持续成长/习惯养成']],
  cells: [bc(124.5, 247.5, 243, 265, { clip: 'circle', role: 'face', ring: false, anim: 'none' })],
  under: (o, B) => {
    bg(o, B, [
      [246, 380, 300, 0.5],
      [60, 640, 200, 0.4]
    ])
    cellFill(o, 0, SKY[0], SKY[1])
  },
  over: (o, t, g, B) => {
    const c = o.c
    cellHalo(o, g, 0, '#FFFFFF', B.k(16), ap(o, 0, 0.5))

    mod(o, 'orbit', '虚点轨道', () => {
      const k = ap(o, 0, 1)
      if (k <= 0) return
      const cx = B.x(246)
      const y0 = B.y(178)
      const y1 = B.y(578)
      c.save()
      c.setLineDash([0.01, B.d(11)])
      c.lineDashOffset = o.thumb ? 0 : -o.t * B.d(6)
      c.lineCap = 'round'
      c.strokeStyle = pcol(o, 'orbitCol', '轨道颜色', 'rgba(110,145,210,0.75)')
      c.lineWidth = Math.max(1.5, B.d(4))
      c.beginPath()
      c.ellipse(cx, (y0 + y1) / 2, B.wd(46, 446) / 2, (y1 - y0) / 2, 0, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(k, 0, 1))
      c.stroke()
      c.restore()
    })

    mod(o, 'kw', '花边关键词', () => {
      const kw = listOf(t('kw')).slice(0, BADGES.length)
      const ink = pcol(o, 'ink', '字色', INK)
      const look = { fill: pcol(o, 'badgeCol', '圆章颜色', '#FFFFFF'), shadow: 'rgba(40,80,150,0.16)' }
      const R = B.d(60)
      kw.forEach((s, i) => {
        const p = BADGES[i]
        const k = ap(o, 0.1 + i * 0.1, 0.5)
        const [x, y0] = B.p(p.x, p.y)
        const y = y0 + bob(o, 3.4 + i * 0.37, i * 0.19, B.d(5))
        pop(g, k, x, y, () => {
          c.save()
          c.shadowColor = look.shadow
          c.shadowBlur = B.d(18)
          c.shadowOffsetY = B.d(4)
          c.beginPath()
          scallopSub(c, x, y, R, 10, 0.06)
          c.fillStyle = look.fill
          c.fill()
          c.restore()
          const mw = R * 1.62
          if (p.icon && p.top) {
            line(g, s, x, y - R * 0.38, HEI(B.k(22), ink, 700, { align: 'center', maxW: mw }))
            glyph(g, p.icon, x, y + R * 0.3, B.k(20), ink, { lw: B.k(3.8) })
          } else if (p.icon) {
            glyph(g, p.icon, x, y - R * 0.27, B.k(22), ink, { lw: B.k(4) })
            line(g, s, x, y + R * 0.43, HEI(B.k(23), ink, 700, { align: 'center', maxW: mw }))
          } else {
            const ch = [...s]
            const half = Math.ceil(ch.length / 2)
            const rows = ch.length > 3 ? [ch.slice(0, half).join(''), ch.slice(half).join('')] : [s]
            rows.forEach((r, j) => line(g, r, x, y + (j - (rows.length - 1) / 2) * B.d(36), HEI(B.k(30), ink, 700, { align: 'center', maxW: mw })))
          }
        })
      })
    })

    mod(o, 'deco', '点缀', () => ball(o, g, B, 42, 650, 16, ap(o, 0.6, 0.5)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 06 柔和圆角矩形人物右侧 + 左侧垂直素材时间线（c06，496 × 688，编号说明到 y 112）
// 右边一张竖长圆角人像，左边一条细竖线串起四个深蓝图标（旗 / 清单 / 时钟 / 柱状），每个右边两行黑粗字；底下柔波
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p24-left-steps',
  name: '学习·左侧竖向时间线',
  board: {
    y0: 112,
    W: 496,
    H: 576,
    // 9:16 多出来的高：上下各一些，四步之间各一些（人像竖条跟着拉长）
    gy: [
      [112, 1.0],
      [258, 0.45],
      [375, 0.45],
      [494, 0.45],
      [688, 0.9]
    ],
    // 横屏 / 方屏多出来的宽：时间线和人像之间分一份，两边各一份
    gx: [
      [0, 1],
      [246, 0.9],
      [496, 1]
    ]
  },
  a: BLUE,
  texts: [['steps', '步骤（第一行 第二行/…）', '设定目标 明确方向/分解任务 逐步推进/专注执行 避免干扰/复盘总结 持续提升']],
  rounds: [['roundMain', '人像圆角', 5]],
  // 人像竖条不按人脸推近（同 02），第 0 格按顺序配最下层轨道
  cells: [bc(253, 160, 221, 419, { anim: 'none', roundKey: 'roundMain' }, 'y')],
  under: (o, B) => {
    bg(o, B)
    softWaves(o, B, 620)
    cellFill(o, 0, SKY[0], SKY[1])
  },
  over: (o, t, g, B) => {
    mod(o, 'steps', '时间线', () => {
      const rows = pairsOf(t('steps')).slice(0, 6)
      const n = rows.length
      if (!n) return
      const step = n <= 4 ? 117 : (551 - 201) / (n - 1)
      const ys = rows.map((_, i) => 201 + i * step)
      const ax = B.x(52)
      const c = o.c
      const ink = pcol(o, 'ink', '字色', INK)
      const lineCol = pcol(o, 'lineCol', '线条颜色', '#9CB4E4')
      // 细竖线：相邻两个图标之间一段（图标上下各让开一点），一段段往下画出来；每段中间一个小圆点
      const kl = ap(o, 0, 1.2)
      const gapR = B.d(30)
      for (let i = 0; i < n - 1; i += 1) {
        const kk = clamp(kl * (n - 1) - i, 0, 1)
        if (kk <= 0) break
        const ya = B.y(ys[i]) + gapR
        const yb = B.y(ys[i + 1]) - gapR
        if (yb <= ya) continue
        rule(g, ax, ya, ax, ya + (yb - ya) * kk, lineCol, B.k(2.6), 1)
        if (kk >= 0.5) {
          c.beginPath()
          c.arc(ax, (ya + yb) / 2, B.d(5), 0, TAU)
          c.fillStyle = lineCol
          c.fill()
        }
      }
      const icons: Glyph[] = ['flag', 'clip', 'clock', 'growth', 'star', 'check']
      rows.forEach(([a, b], i) => {
        const k = ap(o, 0.15 + i * 0.15, 0.5)
        const y = B.y(ys[i])
        pop(g, k, ax, y, () => glyph(g, icons[i], ax, y, B.k(21), o.a, { lw: B.k(4.4) }))
        slideIn(g, ap(o, 0.22 + i * 0.15, 0.5), -B.d(30), () => {
          const tx = B.x(97)
          const mw = B.x(240) - tx
          line(g, a, tx, y - B.d(19), HEI(B.k(25), ink, 700, { align: 'left', maxW: mw }))
          if (b) line(g, b, tx, y + B.d(19), HEI(B.k(25), ink, 700, { align: 'left', maxW: mw }))
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 07 圆形人物左下 + 顶部关键词云 + 小素材区（c07，494 × 700，编号说明到 y 112）
// 上面五朵淡蓝柔光云托着关键词（中间那个最大），左下一个椭圆人像，右边两张白卡：素材卡（标题 + 素材）、金句卡
// ═══════════════════════════════════════════════════════════════════
/** 五朵关键词云：中心（参考像素）、半宽 / 半高、字号（参考像素） */
const CLOUD: Array<[number, number, number, number, number]> = [
  [96, 176, 68, 44, 30],
  // 中间这朵正好放在横屏插空的那道竖缝上：宽画面里两边散开，它留在正中
  [244, 184, 82, 58, 42],
  [386, 180, 68, 44, 30],
  [140, 260, 68, 44, 30],
  [338, 260, 68, 44, 30]
]

talk({
  id: 'p24-word-cloud',
  name: '学习·顶部关键词云',
  board: {
    y0: 112,
    W: 494,
    H: 588,
    // 9:16 多出来的高：上下各一些，关键词云和下半部分之间、两张卡之间各一些
    gy: [
      [112, 1.0],
      [298, 0.6],
      [478, 0.35],
      [700, 0.9]
    ],
    // 横屏 / 方屏多出来的宽：人像和右边两张卡之间分一份（关键词云跟着散开），两边各一份
    gx: [
      [0, 1],
      [244, 0.9],
      [494, 1]
    ]
  },
  texts: [
    ['kw', '关键词云（/ 分隔，第 2 个最大）', '学习/成长/方法/习惯/坚持'],
    ['title1', '素材卡标题', '工具推荐'],
    ['title2', '金句卡标题', '金句分享'],
    ['quote', '金句（/ 换行）', '你今天的努力/是明天的底气']
  ],
  rounds: [['roundSub', '素材圆角', 1.6]],
  cells: [
    bc(12, 315, 226, 280, { clip: 'circle', role: 'face', ring: false, anim: 'none' }),
    bc(260, 356, 198, 106, { roundKey: 'roundSub' })
  ],
  under: (o, B, g) => {
    bg(o, B)
    softWaves(o, B, 645)
    cellFill(o, 0, SKY[0], SKY[1])
    cardAround(o, g, B, 1, 10, 54, 9, cardLook(B, pcol(o, 'cardCol', '卡片颜色', '#FFFFFF')), B.k(16))
    slot(o, g, 1, false, 'laptop')
  },
  over: (o, t, g, B) => {
    const c = o.c
    const ink = pcol(o, 'ink', '字色', INK)
    cellHalo(o, g, 0, '#FFFFFF', B.k(14), ap(o, 0, 0.5))
    titleAbove(o, g, B, 1, t('title1'), 26, B.k(24), ink, ap(o, 0.15, 0.5))

    mod(o, 'cloud', '关键词云', () => {
      const kw = listOf(t('kw')).slice(0, CLOUD.length)
      const cloudCol = pcol(o, 'cloudCol', '云朵颜色', '#CFE3FB')
      const cloudInk = pcol(o, 'cloudInk', '云朵字色', '#0A1450')
      kw.forEach((s, i) => {
        const [rx, ry, hw, hh, fs] = CLOUD[i]
        const k = ap(o, 0.05 + i * 0.1, 0.55)
        const [x, y0] = B.p(rx, ry)
        const y = y0 + bob(o, 4 + i * 0.4, i * 0.23, B.d(4))
        pop(g, k, x, y, () => {
          c.save()
          c.translate(x, y)
          c.scale(1, hh / hw)
          const R = B.d(hw)
          const gr = c.createRadialGradient(0, 0, 0, 0, 0, R)
          gr.addColorStop(0, cloudCol)
          gr.addColorStop(0.78, cloudCol)
          gr.addColorStop(1, rgba(cloudCol, 0))
          c.fillStyle = gr
          c.beginPath()
          c.arc(0, 0, R, 0, TAU)
          c.fill()
          c.restore()
          line(g, s, x, y, HEI(B.k(fs), cloudInk, i === 1 ? 900 : 800, { align: 'center', maxW: B.d(hw * 1.9) }))
        })
      })
    })

    mod(o, 'quote', '金句卡', () => {
      const k = ap(o, 0.3, 0.6)
      rise(g, k, B.d(30), () => {
        card(g, B.x(250), B.y(485), B.x(468) - B.x(250), B.y(640) - B.y(485), B.k(16), cardLook(B, pcol(o, 'cardCol', '卡片颜色', '#FFFFFF')), 1)
        line(g, t('title2'), B.x(359), B.y(513), HEI(B.k(24), ink, 700, { align: 'center', maxW: B.d(190) }))
        const rows = listOf(t('quote')).slice(0, 2)
        quoteLines(g, rows, B.x(362), B.y(rows.length > 1 ? 554 : 574), HEI(B.k(25), ink, 700, { maxW: B.d(160) }), B.d(43), '', k)
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 08 圆角矩形人物居中 + 两侧透明信息面板（c08，500 × 700，编号说明到 y 118）
// 中间圆角人像套一圈半透明浅蓝框，左右两块磨砂半透明面板压在人像两侧：左「图标 + 观点标题 + 两行说明」，
// 右「标题 + 三行打勾清单」；右下点阵、左下几道细线
// ═══════════════════════════════════════════════════════════════════
/** 两侧磨砂面板 */
function glassPanel(B: BM, fill: string): CardLook {
  return { fill, sheen: 0.18, edge: 'rgba(255,255,255,0.95)', edgeW: B.k(2), shadow: 'rgba(40,80,150,0.14)', blur: B.k(26), oy: B.k(6) }
}

talk({
  id: 'p24-side-panels',
  name: '学习·两侧信息面板',
  board: {
    y0: 118,
    W: 500,
    H: 582,
    // 9:16 多出来的高：上下各一些；人像上沿和面板之间、面板和人像下沿之间各插一道（人像拉高，面板不变形）
    gy: [
      [118, 1.0],
      [215, 0.4],
      [565, 0.4],
      [700, 1.0]
    ],
    // 横屏 / 方屏：横向拉开到 1.5 倍（两块面板跟着变宽、往两边走，人像跟着变宽到宽高 0.9，面板照旧压着人像两侧）
    wide: { fx: 1.5 }
  },
  texts: [
    ['viewT', '左面板标题', '核心观点'],
    ['view', '左面板说明（/ 换行）', '好的方法/让学习事半功倍'],
    ['todoT', '右面板标题', '今日行动'],
    ['todo', '右面板清单（/ 分隔）', '制定计划/专注学习/复盘总结']
  ],
  rounds: [['roundMain', '人像圆角', 4]],
  cells: [{ ...bc(92, 161, 314, 431, { role: 'face', ring: false, anim: 'none', roundKey: 'roundMain' }, 'y'), wide: { stretch: 'xy', maxA: 0.9 } }],
  under: (o, B, g) => {
    bg(o, B, [
      [250, 380, 300, 0.45],
      [60, 640, 160, 0.35]
    ])
    // 人像外面一圈半透明浅蓝框（跟着人物格走）
    const q = o.cells[0]
    if (q) {
      card(g, q.x - B.d(23), q.y - B.d(13), q.w + B.d(46), q.h + B.d(27), B.k(28), {
        fill: 'rgba(206,222,246,0.5)',
        sheen: 0.2,
        edge: 'rgba(255,255,255,0.9)',
        edgeW: B.k(2),
        shadow: 'rgba(40,80,150,0.1)',
        blur: B.k(30),
        oy: B.k(6)
      }, ap(o, 0, 0.5))
    }
    cellFill(o, 0, SKY[0], SKY[1])
  },
  over: (o, t, g, B) => {
    const ink = pcol(o, 'ink', '字色', INK)
    const panel = pcol(o, 'panelCol', '面板颜色', 'rgba(240,246,253,0.82)')

    mod(o, 'view', '左侧观点面板', () => {
      const k = ap(o, 0.15, 0.6)
      slideIn(g, k, -B.d(40), () => {
        card(g, B.x(13), B.y(253), B.x(156) - B.x(13), B.y(529) - B.y(253), B.k(20), glassPanel(B, panel), 1)
        glyph(g, 'face', B.x(80), B.y(300), B.k(19), pcol(o, 'iconCol', '图标颜色', BLUE), { lw: B.k(3.4) })
        line(g, t('viewT'), B.x(84), B.y(358), HEI(B.k(26), ink, 800, { align: 'center', maxW: B.d(130) }))
        const rows = listOf(t('view')).slice(0, 3)
        rows.forEach((s, i) => line(g, s, B.x(30), B.y(428) + i * B.d(34), HEI(B.k(i ? 19 : 22), ink, i ? 600 : 800, { align: 'left', maxW: B.d(118) })))
      })
    })

    mod(o, 'todo', '右侧清单面板', () => {
      const k = ap(o, 0.3, 0.6)
      slideIn(g, k, B.d(40), () => {
        card(g, B.x(331), B.y(281), B.x(481) - B.x(331), B.y(530) - B.y(281), B.k(20), glassPanel(B, panel), 1)
        line(g, t('todoT'), B.x(406), B.y(330), HEI(B.k(26), ink, 800, { align: 'center', maxW: B.d(130) }))
        const items = listOf(t('todo')).slice(0, 4)
        const gap = items.length > 3 ? 40 : 47
        items.forEach((s, i) => {
          const y = B.y(385) + i * B.d(gap)
          glyph(g, 'check', B.x(359), y, B.k(10), ink, { lw: B.k(4) })
          line(g, s, B.x(377), y, HEI(B.k(22), ink, 700, { align: 'left', maxW: B.d(96) }))
        })
      })
    })

    mod(o, 'deco', '点缀', () => {
      const k = ap(o, 0.5, 0.5)
      dotGrid(g, B.x(412), B.y(612), 5, 4, B.k(14), B.k(2.4), 'rgba(140,175,230,0.55)', k)
      // 左下几道细斜线
      for (let i = 0; i < 3; i += 1) {
        const y = B.y(628 + i * 9)
        rule(g, B.x(26), y + B.d(4), B.x(70 + i * 9), y - B.d(4), 'rgba(150,180,225,0.6)', B.k(1.6), k)
      }
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 09 柔和整圆人物占满 + 多层素材与关键词叠加（c09，496 × 700，编号说明到 y 118）
// 中间一个大圆人像，外面两三层淡蓝同心圆；四个磨砂半透明气泡压在人像四角：左上关键词、右上「资料卡」+ 素材、
// 左下「学习笔记」+ 素材、右下三行口号。两张素材压在人像上（人物格按素材格挖洞）
// ═══════════════════════════════════════════════════════════════════
/** 磨砂气泡（白半透明 + 白边 + 淡蓝落影） */
function bubbleLook(B: BM, fill: string): CardLook {
  return { fill, edge: 'rgba(255,255,255,0.95)', edgeW: B.k(2), shadow: 'rgba(40,80,150,0.16)', blur: B.k(24), oy: B.k(5) }
}

talk({
  id: 'p24-layer-bubbles',
  name: '学习·多层叠加气泡',
  board: {
    y0: 118,
    W: 496,
    H: 582,
    // 9:16 多出来的高：上下各一半（同心圆不拉伸）
    gy: [
      [118, 1.1],
      [700, 1.0]
    ]
  },
  texts: [
    ['kwT', '左上气泡标题', '关键词'],
    ['kw', '左上关键词（/ 分隔）', '专注/效率/成长'],
    ['title1', '右上素材标题', '资料卡'],
    ['title2', '左下素材标题', '学习笔记'],
    ['slogan', '右下口号（/ 换行）', '行动口号/现在开始/未来可期']
  ],
  rounds: [['roundSub', '素材圆角', 1.6]],
  cells: [
    { ...bcircle(250, 425, 390, { role: 'face', ring: false, anim: 'none' }), front: [1, 2] },
    bc(342, 205, 112, 96, { roundKey: 'roundSub' }),
    bc(24, 480, 144, 106, { roundKey: 'roundSub' })
  ],
  under: (o, B, g) => {
    bg(o, B)
    // 人像外面几层同心圆（跟着人物格走：半径按人像圆的比例）
    const q = o.cells[0]
    if (q) {
      const c = o.c
      const cx = q.x + q.w / 2
      const cy = q.y + q.h / 2
      const R = q.w / 2
      const k = ap(o, 0, 0.8)
      const rings: Array<[number, string]> = [
        [1.39, 'rgba(226,238,252,0.9)'],
        [1.28, pcol(o, 'ringCol', '同心圆颜色', '#CCE0F9')],
        [1.1, '#EAF4FE']
      ]
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      for (const [f, col] of rings) {
        c.beginPath()
        c.arc(cx, cy, R * (0.9 + 0.1 * k) * f, 0, TAU)
        c.fillStyle = col
        c.fill()
      }
      c.restore()
    }
    cellFill(o, 0, '#C3D8F0', '#AEC7E6')
    slot(o, g, 1, false, 'notebook')
    slot(o, g, 2, false, 'book')
  },
  over: (o, t, g, B) => {
    const c = o.c
    const ink = pcol(o, 'ink', '字色', INK)
    const fill = pcol(o, 'bubbleCol', '气泡颜色', 'rgba(240,246,254,0.72)')
    const look = bubbleLook(B, fill)
    cellHalo(o, g, 0, '#FFFFFF', B.k(10), ap(o, 0, 0.5), [1, 2])

    // 素材气泡（跟着素材格走）：圆气泡挖掉素材格，标题写在素材上方
    const around = (i: number, fx: number, fy: number, fr: number, title: string, dy: number, k: number): void => {
      const q = o.cells[i]
      if (!q || k <= 0) return
      const x = q.x + q.w / 2 + q.w * fx
      const y = q.y + q.h / 2 + q.h * fy
      const r = q.w * fr
      pop(g, k, x, y, () => {
        holeFill(o, g, () => {
          c.moveTo(x + r, y)
          c.arc(x, y, r, 0, TAU)
        }, look, [i], 1)
        line(g, title, q.x + q.w / 2, q.y - B.d(dy), HEI(B.k(26), ink, 800, { align: 'center', maxW: r * 1.6 }))
      })
    }
    around(1, -0.04, -0.26, 0.72, t('title1'), 22, ap(o, 0.2, 0.55))
    around(2, -0.01, -0.22, 0.62, t('title2'), 22, ap(o, 0.35, 0.55))

    mod(o, 'kw', '左上关键词气泡', () => {
      const k = ap(o, 0.1, 0.55)
      const [x, y] = B.p(100, 215)
      const r = B.d(80)
      pop(g, k, x, y, () => {
        card(g, x - r, y - r, r * 2, r * 2, B.k(80), look, 1)
        line(g, t('kwT'), x, y - B.d(37), HEI(B.k(27), ink, 800, { align: 'center', maxW: r * 1.5 }))
        const items = listOf(t('kw')).slice(0, 4)
        const rows: string[] = []
        for (let i = 0; i < items.length; i += 2) rows.push(items.slice(i, i + 2).join(' / ') + (i + 2 < items.length ? ' /' : ''))
        rows.forEach((s, i) => line(g, s, x, y + B.d(3 + i * 37), HEI(B.k(22), ink, 700, { align: 'center', maxW: r * 1.7 })))
      })
    })

    mod(o, 'slogan', '右下口号', () => {
      const k = ap(o, 0.5, 0.55)
      rise(g, k, B.d(30), () => {
        card(g, B.x(308), B.y(450), B.x(478) - B.x(308), B.y(612) - B.y(450), B.k(22), look, 1)
        const rows = listOf(t('slogan')).slice(0, 4)
        const gap = rows.length > 3 ? 33 : 41
        const y0 = 531 - ((rows.length - 1) * gap) / 2
        rows.forEach((s, i) => line(g, s, B.x(393), B.y(y0 + i * gap), HEI(B.k(27), ink, 800, { align: 'center', maxW: B.d(150) })))
      })
    })
  }
})
