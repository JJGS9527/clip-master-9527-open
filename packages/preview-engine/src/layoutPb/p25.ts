/**
 * 排版 · 口播出镜 P25（「排版参考1/排版/9TnqE.jpg」：九款深蓝商务口播模板）。
 * 每格左上的「1. 圆形人像遮罩居中 + 顶部素材行 + 底部关键词栏」（蓝圆编号 + 两行说明）是图集自己的标注，不做进画面。
 *
 * 版面：每格放大 2 倍（_tmp_pb/p25/cNN.png，格宽 506 / 516 / 524，格高 776 / 756 / 780）去掉顶上的编号说明（y0），
 * 量法见 talkKit.ts。人物格 = 口播主画面（role face 按人脸取景，ring false 框自己画）；素材格 = 上层轨道，
 * 没放素材时露出底层的占位（深色玻璃衬板 + 淡图标）。
 */
import { TAU, clamp, rgba } from '../stickerPack/kit'
import { line } from './els'
import {
  DK,
  GLASS,
  HEI,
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
  dash,
  glyph,
  iconBar,
  kwPill,
  labelsUnder,
  listOf,
  mod,
  navyBg,
  outside,
  pairsOf,
  pcol,
  pop,
  rise,
  rowsFit,
  rule,
  slideIn,
  slot,
  talk
} from './talkKit'

/** 深蓝底（参考取色：上 #011127 → 下 #03152D） */
const BG1 = '#011127'
const BG2 = '#03152D'
/** 浅色卡上的字（参考近黑，略带藏青）/ 人像细边（浅蓝灰）/ 人像后面那块深灰蓝（抠好的透明人像时露出来） */
const DINK = '#0B1426'
const EDGE = 'rgba(200,214,238,0.85)'
const BACK: [string, string] = ['#5A6477', '#3D4658']

/** 深蓝商务底：上下渐变 + 几团蓝光 */
function bg(o: O, B: BM, glows: Array<[number, number, number, number]>): void {
  navyBg(o, B, glows, BG1, BG2, '#12366E')
}

/** 人像格：深灰蓝衬底（under 里画）；over 里画浅色细边 + 一圈淡蓝外发光 */
function edge(o: O, g: G, B: BM, i: number, glow = 0.45, avoid: number[] = []): void {
  cellRing(o, g, i, pcol(o, 'ringCol', '人像描边', EDGE), B.k(3), ap(o, 0, 0.5), glow > 0 ? rgba('#6FA3F0', glow) : '', B.k(14), 0, avoid)
}

/** 深色玻璃卡（素材卡 / 胶囊）：半透明藏青 + 浅蓝细边 */
function glass(B: BM, fill = 'rgba(22,44,82,0.62)'): CardLook {
  return { ...GLASS, fill, sheen: 0.06, edge: 'rgba(150,178,230,0.42)', edgeW: B.k(2), shadow: 'rgba(0,0,0,0.4)', blur: B.k(20), oy: B.k(5) }
}

/** 浅色卡（参考里的浅蓝灰卡）：竖向渐变 */
function lightCard(o: O, B: BM, y0: number, y1: number, top: string, bottom: string): CardLook {
  const gr = o.c.createLinearGradient(0, y0, 0, y1)
  gr.addColorStop(0, top)
  gr.addColorStop(1, bottom)
  return { fill: gr, sheen: 0.12, edge: 'rgba(255,255,255,0.55)', edgeW: B.k(1.5), shadow: 'rgba(0,0,0,0.35)', blur: B.k(18), oy: B.k(5) }
}

/** 文件小图标（素材格的占位：PDF 蓝文档 / XLSX 白底绿字表格 / PPT 紫演示），画在素材格中间 */
function fileIcon(o: O, i: number, kind: 'pdf' | 'xlsx' | 'ppt'): void {
  const q = o.cells[i]
  if (!q) return
  const c = o.c
  const w = Math.min(q.w, q.h) * 0.46
  const h = w * 1.22
  const x = q.x + q.w / 2 - w / 2
  const y = q.y + q.h / 2 - h / 2
  const col = kind === 'pdf' ? ['#7DB1FF', '#3E7BEA'] : kind === 'xlsx' ? ['#FFFFFF', '#E9F3EC'] : ['#C9B2FF', '#8F6AF0']
  c.save()
  const gr = c.createLinearGradient(x, y, x + w, y + h)
  gr.addColorStop(0, col[0])
  gr.addColorStop(1, col[1])
  c.beginPath()
  const f = w * 0.3
  c.moveTo(x + w * 0.12, y)
  c.lineTo(x + w - f, y)
  c.lineTo(x + w, y + f)
  c.lineTo(x + w, y + h - w * 0.12)
  c.quadraticCurveTo(x + w, y + h, x + w - w * 0.12, y + h)
  c.lineTo(x + w * 0.12, y + h)
  c.quadraticCurveTo(x, y + h, x, y + h - w * 0.12)
  c.lineTo(x, y + w * 0.12)
  c.quadraticCurveTo(x, y, x + w * 0.12, y)
  c.closePath()
  c.fillStyle = gr
  c.fill()
  // 折角
  c.beginPath()
  c.moveTo(x + w - f, y)
  c.lineTo(x + w - f, y + f)
  c.lineTo(x + w, y + f)
  c.closePath()
  c.fillStyle = 'rgba(255,255,255,0.45)'
  c.fill()
  c.strokeStyle = kind === 'xlsx' ? '#2E8B57' : 'rgba(255,255,255,0.9)'
  c.lineWidth = Math.max(1, w * 0.06)
  c.lineCap = 'round'
  if (kind === 'xlsx') {
    c.font = `800 ${Math.round(w * 0.32)}px "Segoe UI",Arial,sans-serif`
    c.fillStyle = '#2E8B57'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText('XLS', x + w / 2, y + h * 0.56)
  } else {
    for (let j = 0; j < 3; j += 1) {
      const ly = y + h * (0.45 + j * 0.15)
      c.beginPath()
      c.moveTo(x + w * 0.22, ly)
      c.lineTo(x + w * (j === 2 ? 0.55 : 0.78), ly)
      c.stroke()
    }
  }
  c.restore()
}

// ═══════════════════════════════════════════════════════════════════
// 01 圆形人像遮罩居中 + 顶部素材行 + 底部关键词栏（c01，506 × 776，编号说明到 y 115）
// 顶上一排三张深色玻璃方块素材（参考是 PDF / XLSX / PPT 文件图标）+ 两行名字，中间圆人像（浅蓝细边 + 外发光），
// 底下一条玻璃胶囊：三个线稿图标关键词，中间竖线隔开
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p25-asset-row',
  name: '商务·素材行关键词栏',
  board: {
    y0: 115,
    W: 506,
    H: 661,
    // 9:16 多出来的高：顶上最多（平台顶栏），素材行和人像、人像和关键词栏之间各一些，底下留给字幕区
    gy: [
      [115, 1.3],
      [292, 0.7],
      [620, 0.6],
      [776, 1.1]
    ]
  },
  a: '#9CC2F2',
  texts: [
    ['names', '素材名（名字 说明/…）', '调研报告 PDF/行业数据 XLSX/竞品分析 PPT'],
    ['kw', '底部关键词（/ 分隔）', '用户洞察/增长策略/品牌升级']
  ],
  rounds: [['roundSub', '素材圆角', 1.6]],
  cells: [
    bcircle(250, 454, 300, { role: 'face', ring: false, anim: 'none' }),
    bc(48, 135, 102, 90, { roundKey: 'roundSub' }),
    bc(200, 135, 102, 90, { roundKey: 'roundSub' }),
    bc(354, 135, 102, 90, { roundKey: 'roundSub' })
  ],
  under: (o, B, g) => {
    navyBg(o, B, [
      [250, 454, 330, 0.55],
      [60, 200, 200, 0.25]
    ], BG1, BG2, '#12366E')
      // 素材格占位：深色玻璃衬板 + 文件图标
      ; ([1, 2, 3] as const).forEach((i) => {
        const q = o.cells[i]
        if (!q) return
        card(g, q.x, q.y, q.w, q.h, (q.w / g.u) * 0.16, { ...GLASS, fill: 'rgba(30,52,96,0.85)', shadow: '', blur: 0 }, 1)
      })
    fileIcon(o, 1, 'pdf')
    fileIcon(o, 2, 'xlsx')
    fileIcon(o, 3, 'ppt')
  },
  over: (o, t, g, B) => {
    // 人像圆：浅蓝细边 + 外发光（跟着人物格走，不做元件）
    cellRing(o, g, 0, pcol(o, 'ringCol', '人像描边', '#A8C8F5'), B.k(4.5), ap(o, 0, 0.5), rgba('#5E9BF0', 0.7), B.k(16))
    // 素材名两行（跟着素材格走）
    const rows = pairsOf(t('names'))
    labelsUnder(o, g, [1, 2, 3], rows, HEI(B.k(23), pcol(o, 'nameInk', '素材名字色', '#FFFFFF'), 600), HEI(B.k(21), DK.sub, 500), B.k(20), B.k(29), ap(o, 0.2, 0.8))

    mod(o, 'kw', '底部关键词栏', () => {
      const kw = listOf(t('kw')).slice(0, 4)
      const icons: Glyph[] = ['users', 'clock', 'growth', 'star']
      const look: CardLook = { ...GLASS, fill: 'rgba(20,40,80,0.55)', edge: 'rgba(150,178,230,0.38)', edgeW: B.k(2) }
      iconBar(g, kw.map((s, i) => [icons[i], s]), B.x(18), B.x(493), B.y(671), {
        size: B.k(22),
        h: B.k(78),
        ink: pcol(o, 'kwInk', '字色', '#FFFFFF'),
        iconInk: '#DCE7FA',
        iconR: B.k(15),
        iconStyle: 'ring',
        weight: 600,
        divider: 'rgba(180,200,240,0.45)',
        look
      }, ap(o, 0.3, 0.8))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 02 圆角矩形人像左侧 + 右侧层叠关键词卡（c02，516 × 776，编号说明到 y 128）
// 左边竖长圆角人像（浅色细边），中间一道竖虚线，右边三张浅色渐变卡（白灰 / 浅蓝 / 淡紫）：线稿图标 + 粗标题 + 说明
// ═══════════════════════════════════════════════════════════════════
/** 三张卡：上下沿（参考像素）、渐变色、图标 */
const STACK: Array<{ y0: number; y1: number; fill: [string, string]; icon: Glyph }> = [
  { y0: 160, y1: 296, fill: ['#F7F8FB', '#E4E9F2'], icon: 'doc' },
  { y0: 322, y1: 458, fill: ['#CFE7F9', '#B0D3F0'], icon: 'sun2' },
  { y0: 484, y1: 646, fill: ['#D8D5F3', '#BBB7E6'], icon: 'chat' }
]

talk({
  id: 'p25-stack-cards',
  name: '商务·右侧层叠关键词卡',
  board: {
    y0: 128,
    W: 516,
    H: 648,
    // 9:16 多出来的高：上下各一些，三张卡之间各一些（人像竖条跟着拉长）
    gy: [
      [128, 1.1],
      [309, 0.5],
      [471, 0.5],
      [776, 1.0]
    ],
    // 横屏 / 方屏多出来的宽：竖虚线那里分一份（人像和卡片左右分开），两边各一份
    gx: [
      [0, 1],
      [235, 0.9],
      [516, 1]
    ]
  },
  // 说明里自己带「/」，条目之间用「|」隔开
  texts: [['cards', '关键词卡（标题 说明|…）', '目标用户 25-35岁都市女性|核心诉求 高效 / 美妆 / 品质|投放策略 短视频种草 + KOL合作']],
  rounds: [['roundMain', '人像圆角', 4.3]],
  // 人像竖条不按人脸推近（9:16 下拉得很长），第 0 格按顺序配最下层轨道
  cells: [bc(19, 150, 200, 507, { anim: 'none', roundKey: 'roundMain' }, 'y')],
  under: (o, B) => {
    bg(o, B, [
      [380, 400, 300, 0.35],
      [120, 300, 240, 0.3]
    ])
    cellFill(o, 0, BACK[0], BACK[1])
  },
  over: (o, t, g, B) => {
    edge(o, g, B, 0, 0.3)
    mod(o, 'line', '竖虚线', () => dash(g, B.x(235), B.y(180), B.x(235), B.y(640), 'rgba(160,182,220,0.55)', B.k(2.4), B.k(8), B.k(7), ap(o, 0.05, 1)))

    mod(o, 'cards', '层叠关键词卡', () => {
      const rows = pairsOf(t('cards')).slice(0, STACK.length)
      const ink = pcol(o, 'ink', '字色', DINK)
      rows.forEach(([a, b], i) => {
        const s = STACK[i]
        const k = ap(o, 0.1 + i * 0.15, 0.55)
        slideIn(g, k, B.d(60), () => {
          const x0 = B.x(251)
          const x1 = B.x(497)
          const y0 = B.y(s.y0)
          const y1 = B.y(s.y1)
          card(g, x0, y0, x1 - x0, y1 - y0, B.k(18), lightCard(o, B, y0, y1, s.fill[0], s.fill[1]), 1)
          const sub = HEI(B.k(19), ink, 600, { align: 'left' })
          const subRows = rowsFit(g, b, sub, x1 - B.x(333) - B.d(10), 2)
          // 标题 + 说明整块在卡里竖向居中
          const block = B.d(38) + (subRows.length - 1) * B.d(34)
          const ty = (y0 + y1) / 2 - block / 2
          glyph(g, s.icon, B.x(295), (y0 + y1) / 2, B.k(20), ink, { lw: B.k(3.2) })
          line(g, a, B.x(333), ty, HEI(B.k(27), ink, 800, { align: 'left', maxW: x1 - B.x(333) - B.d(14) }))
          subRows.forEach((r, j) => line(g, r, B.x(333), ty + B.d(38) + j * B.d(34), { ...sub, maxW: x1 - B.x(333) - B.d(10) }))
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 03 柔和圆形人像右侧 + 左侧大素材 + 小关键词（c03，524 × 776，编号说明到 y 118）
// 左边一个大椭圆素材（柔光边，上面压三行产品文案），右上一个椭圆人像压在素材右边（浅色细边 + 外发光），
// 底下一排三个圆环线稿图标 + 小字，中间竖虚线隔开
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p25-big-asset',
  name: '商务·左侧大素材',
  board: {
    y0: 118,
    W: 524,
    H: 658,
    // 9:16 多出来的高：上下各一些，大素材和底下一排图标之间一些
    gy: [
      [118, 1.0],
      [628, 0.5],
      [776, 1.0]
    ]
  },
  texts: [
    ['h1', '素材上第一行', '新品上市'],
    ['h2', '素材上第二行', '水光焕亮精华液'],
    ['h3', '素材上小字', '深层补水 · 提亮肤色'],
    ['kw', '底部关键词（/ 分隔）', '补水保湿/提亮肤色/温和配方']
  ],
  cells: [
    bc(270, 169, 244, 310, { clip: 'circle', role: 'face', ring: false, anim: 'none' }),
    bc(12, 162, 406, 449, { clip: 'circle' })
  ],
  under: (o, B, g) => {
    bg(o, B, [
      [215, 386, 320, 0.45],
      [400, 320, 200, 0.3]
    ])
    // 大素材占位：浅蓝灰渐变椭圆（放了素材就被盖住）
    cellFill(o, 1, '#CDD6E4', '#8FAACB')
    slot(o, g, 1, false)
    cellFill(o, 0, BACK[0], BACK[1])
  },
  over: (o, t, g, B) => {
    // 大素材一圈柔光边、人像浅色细边 + 外发光（跟着格子走）
    cellHalo(o, g, 1, '#BFD3F2', B.k(22), ap(o, 0, 0.6), [0])
    edge(o, g, B, 0, 0.55)

    mod(o, 'copy', '素材文案', () => {
      const q = o.cells[1]
      if (!q) return
      const k = ap(o, 0.2, 0.6)
      const ink = pcol(o, 'copyInk', '文案字色', DINK)
      // 文案贴着大素材左边，跟着格子走（参考像素换算到格子：左边距 33、行 110 / 166 / 221）
      const sx = q.w / B.d(406)
      const x = q.x + B.d(33) * sx
      const mw = B.d(240) * sx
      slideIn(g, k, -B.d(30), () => {
        line(g, t('h1'), x, q.y + B.d(110) * sx, HEI(B.k(30), ink, 800, { align: 'left', maxW: mw }))
        line(g, t('h2'), x, q.y + B.d(166) * sx, HEI(B.k(30), ink, 800, { align: 'left', maxW: mw }))
        line(g, t('h3'), x, q.y + B.d(221) * sx, HEI(B.k(19), ink, 600, { align: 'left', maxW: mw }))
      })
    })

    mod(o, 'kw', '底部图标关键词', () => {
      const kw = listOf(t('kw')).slice(0, 4)
      const n = kw.length
      if (!n) return
      const icons: Glyph[] = ['drop', 'sun2', 'leaf', 'star']
      const ink = pcol(o, 'kwInk', '字色', '#FFFFFF')
      const x0 = B.x(17)
      const x1 = B.x(467)
      const seg = (x1 - x0) / n
      kw.forEach((s, i) => {
        const k = ap(o, 0.35 + i * 0.12, 0.5)
        const cx = x0 + seg * (i + 0.5)
        rise(g, k, B.d(24), () => {
          const y = B.y(668)
          const c = o.c
          c.beginPath()
          c.arc(cx, y, B.d(23), 0, TAU)
          c.strokeStyle = ink
          c.lineWidth = Math.max(1, B.d(2.6))
          c.stroke()
          glyph(g, icons[i], cx, y, B.k(12), ink, { lw: B.k(2.6) })
          line(g, s, cx, B.y(718), HEI(B.k(21), ink, 600, { align: 'center', maxW: seg * 0.92 }))
        })
        if (i < n - 1) dash(g, x0 + seg * (i + 1), B.y(650), x0 + seg * (i + 1), B.y(735), 'rgba(170,190,225,0.5)', B.k(2), B.k(6), B.k(6), k)
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 04 圆角矩形人像居上 + 底部三素材卡（c04，506 × 756，编号说明到 y 125）
// 上面一张横向圆角人像（浅色细边），下面三张深色玻璃卡：上半放素材（参考是文档 / 参数卡 / 对话气泡图标）、标题、说明
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p25-three-cards',
  name: '商务·底部三素材卡',
  board: {
    y0: 125,
    W: 506,
    H: 631,
    // 9:16 多出来的高：上下各一些，人像中间插一道（人像跟着拉高），人像和三张卡之间一些
    gy: [
      [125, 1.0],
      [300, 0.7],
      [482, 0.45],
      [756, 1.0]
    ]
  },
  // 说明里自己带「/」，条目之间用「|」隔开
  texts: [['cards', '三张卡（标题 说明|…）', '品牌故事 品牌介绍与理念|产品参数 成分 / 规格 / 功效|用户评价 真实口碑展示']],
  rounds: [
    ['roundMain', '人像圆角', 3.6],
    ['roundSub', '素材圆角', 1.8]
  ],
  cells: [
    bc(31, 141, 434, 327, { role: 'face', ring: false, anim: 'none', roundKey: 'roundMain' }, 'y'),
    bc(28, 506, 124, 84, { roundKey: 'roundSub' }),
    bc(187, 506, 125, 84, { roundKey: 'roundSub' }),
    bc(347, 506, 123, 84, { roundKey: 'roundSub' })
  ],
  under: (o, B, g) => {
    bg(o, B, [
      [250, 300, 330, 0.4],
      [250, 600, 260, 0.3]
    ])
    cellFill(o, 0, BACK[0], BACK[1])
    // 玻璃卡托着素材（跟着素材格走）+ 占位图标
    const look = glass(B, pcol(o, 'cardCol', '卡片颜色', 'rgba(24,46,84,0.66)'))
      ; ([1, 2, 3] as const).forEach((i) => {
        const q = o.cells[i]
        if (q) card(g, q.x - B.d(12), q.y - B.d(12), q.w + B.d(24), q.h + B.d(122), B.k(18), look, 1)
      })
    slot(o, g, 1, true, 'doc')
    slot(o, g, 2, true, 'sheet')
    slot(o, g, 3, true, 'chat')
  },
  over: (o, t, g, B) => {
    edge(o, g, B, 0, 0.3)
    mod(o, 'labels', '卡片文字', () => {
      const rows = pairsOf(t('cards'))
      labelsUnder(o, g, [1, 2, 3], rows, HEI(B.k(25), pcol(o, 'nameInk', '标题字色', '#FFFFFF'), 700), HEI(B.k(19), DK.sub, 500), B.k(30), B.k(42), ap(o, 0.2, 0.8))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 05 圆形人像居下中 + 上方关键词轨道（c05，516 × 756，编号说明到 y 125）
// 下面一个椭圆人像（浅蓝细边 + 外发光），上面两道同心虚线轨道（从人像后面绕上去）带几颗白点，
// 三个浅色胶囊关键词骑在外圈轨道上（上 / 左 / 右）
// ═══════════════════════════════════════════════════════════════════
/** 轨道上的白点（参考像素） */
const DOTS: Array<[number, number, number]> = [
  [92, 255, 6],
  [253, 243, 6],
  [392, 230, 6],
  [422, 268, 5],
  [77, 455, 5],
  [103, 500, 5],
  [435, 442, 6],
  [402, 502, 5]
]
const ORBIT_KW: Array<[number, number]> = [
  [253, 186],
  [86, 352],
  [420, 352]
]

talk({
  id: 'p25-orbit-top',
  name: '商务·上方关键词轨道',
  board: {
    y0: 125,
    W: 516,
    H: 631,
    // 9:16 多出来的高：上面多一些、下面留给字幕（轨道不拉伸）
    gy: [
      [125, 1.2],
      [756, 1.0]
    ]
  },
  texts: [['kw', '关键词（/ 分隔，上 / 左 / 右）', '精准定位/内容创意/数据增长']],
  cells: [bc(130, 371, 241, 279, { clip: 'circle', role: 'face', ring: false, anim: 'none' })],
  under: (o, B) => {
    bg(o, B, [
      [253, 420, 300, 0.4],
      [253, 560, 200, 0.35]
    ])
    cellFill(o, 0, BACK[0], BACK[1])
  },
  over: (o, t, g, B) => {
    const c = o.c
    cellRing(o, g, 0, pcol(o, 'ringCol', '人像描边', '#8AB4EE'), B.k(4.5), ap(o, 0, 0.5), rgba('#5E9BF0', 0.75), B.k(18))

    mod(o, 'orbit', '虚线轨道', () => {
      const k = ap(o, 0, 1)
      if (k <= 0) return
      const col = pcol(o, 'orbitCol', '轨道颜色', 'rgba(205,220,245,0.75)')
      // 两道虚线圆（人像后面那段挖掉）+ 白点
      outside(o, [0], () => {
        c.save()
        c.setLineDash([B.d(9), B.d(7)])
        c.lineDashOffset = o.thumb ? 0 : -o.t * B.d(8)
        c.strokeStyle = col
        c.lineWidth = Math.max(1, B.d(2.4))
        for (const [cx, cy, r] of [
          [254, 372, 198],
          [254, 370, 127]
        ]) {
          c.beginPath()
          c.arc(B.x(cx), B.y(cy), B.d(r), Math.PI / 2 - Math.PI * k, Math.PI / 2 + Math.PI * k)
          c.stroke()
        }
        c.restore()
        DOTS.forEach(([x, y, r], i) => {
          const kk = clamp((k - 0.3 - i * 0.05) / 0.3, 0, 1)
          if (kk <= 0) return
          c.beginPath()
          c.arc(B.x(x), B.y(y), B.d(r) * kk, 0, TAU)
          c.fillStyle = '#DDE8F8'
          c.fill()
        })
      })
    })

    mod(o, 'kw', '轨道关键词', () => {
      const kw = listOf(t('kw')).slice(0, ORBIT_KW.length)
      const ink = pcol(o, 'ink', '字色', DINK)
      const fill = pcol(o, 'pillCol', '胶囊颜色', '#D3DEEF')
      kw.forEach((s, i) => {
        const [rx, ry] = ORBIT_KW[i]
        const k = ap(o, 0.2 + i * 0.14, 0.5)
        const [x, y0] = B.p(rx, ry)
        const y = y0 + bob(o, 3.8 + i * 0.4, i * 0.3, B.d(4))
        pop(g, k, x, y, () =>
          kwPill(g, s, x, y, {
            size: B.k(26),
            h: B.k(62),
            w: B.k(152),
            weight: 800,
            ink,
            align: 'center',
            look: { fill, sheen: 0.15, edge: 'rgba(255,255,255,0.7)', edgeW: B.k(1.5), shadow: 'rgba(0,0,0,0.35)', blur: B.k(16), oy: B.k(4) }
          })
        )
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 06 柔和圆角矩形人像居中左 + 右侧素材堆叠（c06，524 × 756，编号说明到 y 125）
// 左边竖长圆角人像，右边三张浅蓝灰卡：左边一张小素材图、右边粗标题 + 说明
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p25-asset-stack',
  name: '商务·右侧素材堆叠',
  board: {
    y0: 125,
    W: 524,
    H: 631,
    // 9:16 多出来的高：上下各一些，三张卡之间各一些（人像竖条跟着拉长）
    gy: [
      [125, 1.1],
      [318, 0.5],
      [478, 0.5],
      [756, 1.0]
    ],
    // 横屏 / 方屏多出来的宽：人像和卡片之间分一份，两边各一份
    gx: [
      [0, 1],
      [240, 0.9],
      [524, 1]
    ]
  },
  texts: [['cards', '素材卡（标题 说明/…）', '灵感图片 视觉参考与风格/色彩搭配 主色调与品牌色/视频脚本 分镜脚本示例']],
  rounds: [
    ['roundMain', '人像圆角', 4.2],
    ['roundSub', '素材圆角', 1.8]
  ],
  // 人像竖条不按人脸推近（同 02），第 0 格按顺序配最下层轨道
  cells: [
    bc(16, 165, 216, 463, { anim: 'none', roundKey: 'roundMain' }, 'y'),
    bc(260, 183, 90, 109, { roundKey: 'roundSub' }),
    bc(260, 344, 90, 109, { roundKey: 'roundSub' }),
    bc(260, 505, 90, 107, { roundKey: 'roundSub' })
  ],
  under: (o, B, g) => {
    bg(o, B, [
      [380, 400, 300, 0.35],
      [120, 300, 240, 0.3]
    ])
    cellFill(o, 0, BACK[0], BACK[1])
      // 浅色卡托着素材（跟着素材格走）
      ; ([1, 2, 3] as const).forEach((i) => {
        const q = o.cells[i]
        if (!q) return
        const y0 = q.y - B.d(17)
        const y1 = q.y + q.h + B.d(16)
        card(g, q.x - B.d(12), y0, B.d(253), y1 - y0, B.k(16), lightCard(o, B, y0, y1, pcol(o, 'cardCol', '卡片颜色', '#DCE4F0'), '#C9D3E3'), 1)
      })
    slot(o, g, 1, false, 'image')
    slot(o, g, 2, false, 'brush')
    slot(o, g, 3, false, 'video')
  },
  over: (o, t, g, B) => {
    edge(o, g, B, 0, 0.3)
    mod(o, 'text', '卡片文字', () => {
      const rows = pairsOf(t('cards'))
      const ink = pcol(o, 'ink', '字色', DINK)
        ; ([1, 2, 3] as const).forEach((i, j) => {
          const q = o.cells[i]
          const r = rows[j]
          if (!q || !r) return
          const k = ap(o, 0.15 + j * 0.13, 0.5)
          slideIn(g, k, B.d(40), () => {
            const tx = q.x + q.w + B.d(15)
            const mw = q.x - B.d(12) + B.d(253) - tx - B.d(10)
            line(g, r[0], tx, q.y + q.h / 2 - B.d(17), HEI(B.k(27), ink, 800, { align: 'left', maxW: mw }))
            line(g, r[1], tx, q.y + q.h / 2 + B.d(21), HEI(B.k(19), ink, 600, { align: 'left', maxW: mw }))
          })
        })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 07 圆形人像居左上 + 右下素材与关键词混合（c07，506 × 780，编号说明到 y 120）
// 左上一个圆人像（浅色细边），下面一张通栏玻璃卡（左边标题 + 说明、右边一张素材），最下面两个玻璃胶囊（图标 + 字）
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p25-report-card',
  name: '商务·素材报告卡',
  board: {
    y0: 120,
    W: 506,
    H: 660,
    // 9:16 多出来的高：上下各一些，人像和报告卡、报告卡和胶囊之间各一些
    gy: [
      [120, 1.1],
      [407, 0.5],
      [572, 0.4],
      [780, 1.0]
    ]
  },
  texts: [
    ['title', '报告卡标题', '市场调研报告'],
    ['sub', '报告卡说明', '行业趋势 · 用户分析'],
    ['tags', '底部胶囊（/ 分隔）', '目标用户/市场机会']
  ],
  rounds: [['roundSub', '素材圆角', 1.6]],
  cells: [
    bc(39, 137, 243, 263, { clip: 'circle', role: 'face', ring: false, anim: 'none' }),
    bc(289, 433, 158, 109, { roundKey: 'roundSub' })
  ],
  under: (o, B, g) => {
    bg(o, B, [
      [160, 268, 260, 0.45],
      [380, 500, 260, 0.3]
    ])
    cellFill(o, 0, BACK[0], BACK[1])
    // 通栏玻璃卡（跟着素材格走：素材在卡的右边）
    const q = o.cells[1]
    if (q) card(g, q.x - B.d(272), q.y - B.d(20), q.w + B.d(291), q.h + B.d(38), B.k(20), glass(B, pcol(o, 'cardCol', '卡片颜色', 'rgba(22,44,82,0.62)')), 1)
    slot(o, g, 1, false, 'doc')
  },
  over: (o, t, g, B) => {
    edge(o, g, B, 0, 0.4)
    const q = o.cells[1]
    if (q) {
      const k = ap(o, 0.15, 0.55)
      const ink = pcol(o, 'ink', '字色', '#FFFFFF')
      slideIn(g, k, -B.d(30), () => {
        const x = q.x - B.d(244)
        const mw = B.d(226)
        line(g, t('title'), x, q.y + B.d(32), HEI(B.k(26), ink, 800, { align: 'left', maxW: mw }))
        line(g, t('sub'), x, q.y + B.d(79), HEI(B.k(21), DK.sub, 500, { align: 'left', maxW: mw }))
      })
    }

    mod(o, 'tags', '底部胶囊', () => {
      const tags = listOf(t('tags')).slice(0, 2)
      const icons: Glyph[] = ['doc', 'chat']
      const ink = pcol(o, 'tagInk', '胶囊字色', '#FFFFFF')
      tags.forEach((s, i) => {
        const k = ap(o, 0.35 + i * 0.12, 0.5)
        const x0 = B.x(i ? 249 : 16)
        const x1 = B.x(i ? 468 : 233)
        const y = B.y(621)
        rise(g, k, B.d(24), () =>
          kwPill(g, s, x0, y, {
            size: B.k(28),
            h: B.k(70),
            w: (x1 - x0) / g.u,
            weight: 700,
            ink,
            icon: icons[i],
            iconStyle: 'line',
            iconR: B.k(16),
            gap: 0.7,
            look: glass(B, 'rgba(14,32,62,0.7)')
          })
        )
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 08 圆角矩形人像居底 + 顶部悬浮关键词标签（c08，516 × 780，编号说明到 y 125）
// 上面一排三个浅色胶囊（线稿图标 + 粗字），下面一张横向大圆角人像（浅色细边）
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p25-top-tags',
  name: '商务·顶部悬浮标签',
  board: {
    y0: 125,
    W: 516,
    H: 655,
    // 9:16 多出来的高：上下各一些，标签和人像之间一些，人像中间插一道（人像跟着拉高）
    gy: [
      [125, 1.1],
      [250, 0.5],
      [460, 0.6],
      [780, 1.0]
    ]
  },
  texts: [['tags', '顶部标签（/ 分隔）', '痛点分析/解决方案/预期效果']],
  rounds: [['roundMain', '人像圆角', 3.9]],
  cells: [bc(20, 268, 470, 380, { role: 'face', ring: false, anim: 'none', roundKey: 'roundMain' }, 'y')],
  under: (o, B) => {
    bg(o, B, [
      [253, 450, 330, 0.4],
      [253, 200, 220, 0.3]
    ])
    cellFill(o, 0, BACK[0], BACK[1])
  },
  over: (o, t, g, B) => {
    edge(o, g, B, 0, 0.3)
    mod(o, 'tags', '悬浮标签', () => {
      const tags = listOf(t('tags')).slice(0, 4)
      const n = tags.length
      if (!n) return
      const icons: Glyph[] = ['search', 'bulb', 'target', 'star']
      const ink = pcol(o, 'ink', '字色', DINK)
      const fill = pcol(o, 'pillCol', '标签颜色', '#D3DCEC')
      // 三个时按参考的位置；别的个数在 20..498 里均分
      const gap = B.d(10)
      const w = (B.x(498) - B.x(20) - gap * (n - 1)) / n
      tags.forEach((s, i) => {
        const k = ap(o, 0.1 + i * 0.12, 0.5)
        const x0 = B.x(20) + i * (w + gap)
        const y = B.y(200) + bob(o, 3.6 + i * 0.4, i * 0.27, B.d(4))
        pop(g, k, x0 + w / 2, y, () =>
          kwPill(g, s, x0, y, {
            size: B.k(24),
            h: B.k(64),
            w: w / g.u,
            weight: 800,
            ink,
            icon: icons[i],
            iconStyle: 'line',
            iconR: B.k(13),
            gap: 0.5,
            look: { fill, sheen: 0.15, edge: 'rgba(255,255,255,0.7)', edgeW: B.k(1.5), shadow: 'rgba(0,0,0,0.35)', blur: B.k(16), oy: B.k(4) }
          })
        )
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 09 柔和圆形人像 + 左右并列素材面板 + 中心关键词（c09，524 × 780，编号说明到 y 125）
// 上面一个椭圆人像（浅色细边），下面左右两块玻璃面板（标题 + 一张竖素材），中间三行关键词，细线隔开
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p25-dual-panels',
  name: '商务·左右素材面板',
  board: {
    y0: 125,
    W: 524,
    H: 655,
    // 9:16 多出来的高：上下各一些，人像和下面两块面板之间一些
    gy: [
      [125, 1.1],
      [365, 0.6],
      [780, 1.0]
    ]
  },
  texts: [
    ['title1', '左面板标题', '产品实拍'],
    ['title2', '右面板标题', '使用场景'],
    ['kw', '中间关键词（/ 分隔）', '深层补水/快速吸收/持久水润']
  ],
  rounds: [['roundSub', '素材圆角', 1.8]],
  cells: [
    bc(120, 147, 247, 275, { clip: 'circle', role: 'face', ring: false, anim: 'none' }),
    bc(21, 461, 120, 184, { roundKey: 'roundSub' }),
    bc(349, 451, 139, 195, { roundKey: 'roundSub' })
  ],
  under: (o, B, g) => {
    bg(o, B, [
      [243, 285, 260, 0.45],
      [243, 560, 240, 0.3]
    ])
    cellFill(o, 0, BACK[0], BACK[1])
    // 两块玻璃面板（跟着素材格走：标题在素材上方）
    const look = glass(B, pcol(o, 'cardCol', '面板颜色', 'rgba(22,44,82,0.62)'))
      ; ([1, 2] as const).forEach((i) => {
        const q = o.cells[i]
        if (!q) return
        const top = i === 1 ? 80 : 70
        card(g, q.x - B.d(11), q.y - B.d(top), q.w + B.d(22), q.h + B.d(top + 15), B.k(18), look, 1)
      })
    slot(o, g, 1, true, 'image')
    slot(o, g, 2, true, 'home')
  },
  over: (o, t, g, B) => {
    edge(o, g, B, 0, 0.4)
    const ink = pcol(o, 'nameInk', '标题字色', '#FFFFFF')
      ; ([1, 2] as const).forEach((i, j) => {
        const q = o.cells[i]
        const s = t(j ? 'title2' : 'title1')
        if (!q || !s) return
        const k = ap(o, 0.15 + j * 0.12, 0.5)
        g.c.save()
        g.c.globalAlpha *= clamp(k * 1.5, 0, 1)
        line(g, s, q.x + q.w / 2, q.y - B.d(i === 1 ? 41 : 31), HEI(B.k(24), ink, 700, { align: 'center', maxW: q.w + B.d(10) }))
        g.c.restore()
      })

    mod(o, 'kw', '中间关键词', () => {
      const kw = listOf(t('kw')).slice(0, 4)
      const n = kw.length
      if (!n) return
      const ink2 = pcol(o, 'kwInk', '关键词字色', '#FFFFFF')
      const step = n > 3 ? 52 : 66
      const y0 = 545 - ((n - 1) * step) / 2
      kw.forEach((s, i) => {
        const k = ap(o, 0.3 + i * 0.12, 0.5)
        const y = B.y(y0 + i * step)
        rise(g, k, B.d(20), () => line(g, s, B.x(245), y, HEI(B.k(23), ink2, 600, { align: 'center', maxW: B.d(150) })))
        if (i < n - 1) {
          const ly = B.y(y0 + (i + 0.5) * step)
          const kl = ap(o, 0.36 + i * 0.12, 0.5)
          rule(g, B.x(172), ly, B.x(318), ly, 'rgba(170,192,228,0.55)', B.k(1.6), kl, true)
        }
      })
    })
  }
})
