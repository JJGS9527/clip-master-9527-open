/**
 * 排版 · 口播出镜 P23（「排版参考1/排版/2ZKSP.jpg」：9 种竖版口播视频模板，浅色美妆主题）。
 * 每张卡上方的「1. 圆形人物遮罩左侧 + 右侧垂直素材时间轴」这类编号 + 说明是图集自己的标注，不做进画面。
 *
 * 版面：每张卡放大 2 倍（_tmp_pb/p23/ng/cNN.png，网格顺序：c06 = 第 7 款、c07 = 第 6 款），量法见 talkKit.ts。
 * 人物格 = 口播主画面（role face 按人脸取景，ring false 框自己画）；素材格 = 上层轨道，没放素材时露出底层的占位。
 * 参考图里人像格偏左一点、标题偏左一点的地方（生成图的误差）一律按居中做。
 */
import { TAU, clamp, rgba } from '../stickerPack/kit'
import { line, textW } from './els'
import {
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
  cellPath,
  cellRing,
  divider,
  glyph,
  kwPill,
  labelsUnder,
  lightBg,
  listOf,
  mod,
  outside,
  pairsOf,
  pcol,
  pillSize,
  pop,
  rise,
  rowsFill,
  rule,
  slideIn,
  slot,
  stars,
  talk
} from './talkKit'

/** 浅色卡底（参考取色：上 #E8F0F7 → 下 #DDE7F2） */
const BG1 = '#E9F1F8'
const BG2 = '#DCE6F2'
/** 标题（参考近黑略带藏青）/ 正文 / 线稿图标（藏青） */
const INK = '#121935'
const TXT = '#1E2233'
const NAVY = '#1C2A58'
/** 人像后面那块浅蓝（抠好的透明人像时露出来） */
const SKY: [string, string] = ['#C9D7EA', '#AEC2DC']
/** 竖线 / 分隔线 / 虚线圆 */
const LINE = '#7383A0'
const DASH = '#8D9BB5'

/** 浅色美妆底：上下渐变 + 两团白光（glows 同 lightBg） */
function bg(o: O, B: BM, glows: Array<[number, number, number, number]> = [
  [90, 170, 260, 0.55],
  [430, 520, 280, 0.4]
]): void {
  lightBg(o, B, glows, BG1, BG2)
}

/** 白色浮卡 / 胶囊：白底、白细边、淡蓝落影 */
function white(B: BM, fill: string, a = 0.94): CardLook {
  return { fill: rgba(fill, a), sheen: 0, edge: 'rgba(255,255,255,1)', edgeW: B.k(1.5), shadow: 'rgba(52,84,140,0.14)', blur: B.k(22), oy: B.k(5) }
}

/** 圆素材格外面的白圆托（白边 + 淡蓝落影，跟着格子走）：pad = 比格子半径大多少（参考像素） */
function disc(o: O, B: BM, i: number, pad: number): void {
  const q = o.cells[i]
  if (!q) return
  const c = o.c
  c.save()
  c.shadowColor = 'rgba(52,84,140,0.2)'
  c.shadowBlur = B.d(14)
  c.shadowOffsetY = B.d(3)
  c.beginPath()
  c.arc(q.x + q.w / 2, q.y + q.h / 2, Math.max(q.w, q.h) / 2 + B.d(pad), 0, TAU)
  c.fillStyle = '#FFFFFF'
  c.fill()
  c.restore()
}

/** 素材格的线稿占位（小方块素材格：没放素材时就是参考图里卡片上那个藏青线稿图标；放了素材就被盖住） */
function icoSlot(o: O, g: G, i: number, icon: Glyph, r: number, col: string): void {
  const q = o.cells[i]
  if (!q) return
  glyph(g, icon, q.x + q.w / 2, q.y + q.h / 2, r, col, { lw: r * 0.15 })
}

type PillO = {
  /** 字号 / 图标半径（单位） */
  size: number
  iconR: number
  /** 图标中心、字的起点离胶囊左边，字后面留白（参考像素） */
  iconX: number
  textX: number
  padR: number
  /** 固定宽（像素，不写 = 按字宽） */
  w?: number
  ink: string
  iconInk: string
  look: CardLook
  weight?: number
}

/** 白胶囊 + 左边线稿图标 + 一行字：x0 左边、y 中线、h 高（像素）。返回宽（像素） */
function iconPill(g: G, B: BM, x0: number, y: number, h: number, icon: Glyph, s: string, p: PillO): number {
  const t = HEI(p.size, p.ink, p.weight ?? 600, { align: 'left' })
  const w = p.w ?? B.d(p.textX + p.padR) + textW(g, s, t)
  card(g, x0, y - h / 2, w, h, h / 2 / g.u, p.look, 1)
  glyph(g, icon, x0 + B.d(p.iconX), y, p.iconR, p.iconInk, { lw: p.iconR * 0.17 })
  line(g, s, x0 + B.d(p.textX), y + p.size * g.u * 0.04, { ...t, maxW: Math.max(B.d(20), w - B.d(p.textX) - B.d(p.padR) * 0.6) })
  return w
}

/** 居中的标题 + 副标题 + 「——◆——」（02 / 08 共用）：cx 中心，y 三行的中线（参考像素） */
function titleBlock(o: O, t: (k: string) => string, g: G, B: BM, cx: number, ys: [number, number, number], size: [number, number], k: number): void {
  rise(g, k, B.d(30), () => {
    const x = B.x(cx)
    line(g, t('title'), x, B.y(ys[0]), HEI(B.k(size[0]), pcol(o, 'ink', '标题字色', INK), 900, { align: 'center', maxW: B.d(460) }))
    line(g, t('sub'), x, B.y(ys[1]), HEI(B.k(size[1]), pcol(o, 'subInk', '副标题字色', TXT), 500, { align: 'center', maxW: B.d(440) }))
    divider(g, x, B.y(ys[2]), B.k(135), pcol(o, 'lineCol', '分隔线颜色', '#3A4670'), k)
  })
}

// ═══════════════════════════════════════════════════════════════════
// 01 圆形人物遮罩左侧 + 右侧垂直素材时间轴（c01，497 × 718）
// 左边一个大椭圆人像（左半边出画），右边一条竖线串起四个白圆托着的小圆素材，每个右边一行粗标题 + 一两行说明
// ═══════════════════════════════════════════════════════════════════
const T01 = [103, 254, 405, 556]

talk({
  id: 'p23-oval-timeline',
  name: '美妆·左侧椭圆人像时间轴',
  board: {
    x0: 2,
    y0: 4,
    W: 497,
    H: 718,
    // 9:16 多出来的高：上面多一些（平台顶栏），下面留给字幕
    gy: [
      [4, 1.2],
      [722, 1.0]
    ],
    // 横屏 / 方屏多出来的宽：椭圆贴着画面左边出画不动，人像和时间轴之间分一份、右边一份
    gx: [
      [2, 0],
      [258, 1],
      [499, 1]
    ]
  },
  texts: [['steps', '时间轴（标题 说明/…）', '材料准备 基础护肤品、化妆刷、保湿喷雾/步骤演示 详细展示每个上妆步骤/上妆技巧 实用技巧让妆效更服帖/成品展示 自然清透的妆容效果']],
  // 人物格框 = 椭圆露在画里的那块（人脸按它居中取景），椭圆左半边伸出画外
  cells: [
    { ...bc(2, 26, 248, 560, { role: 'face', ring: false, anim: 'none' }), oval: [38, 311, 199, 270] },
    ...T01.map((y) => bcircle(270, y, 62))
  ],
  under: (o, B, g) => {
    bg(o, B)
    cellFill(o, 0, SKY[0], SKY[1])
    const icons: Glyph[] = ['bottle', 'brush', 'compact', 'face']
    icons.forEach((icon, j) => {
      disc(o, B, j + 1, 5)
      slot(o, g, j + 1, false, icon)
    })
  },
  over: (o, t, g, B) => {
    // 竖线：一段一段连在白圆托之间（跟着素材格走）
    mod(o, 'line', '竖线', () => {
      const k = ap(o, 0.05, 0.9)
      if (k <= 0) return
      const col = pcol(o, 'lineCol', '竖线颜色', LINE)
      for (let i = 1; i < 4; i += 1) {
        const a = o.cells[i]
        const b = o.cells[i + 1]
        if (!a || !b) continue
        const x0 = a.x + a.w / 2
        const x1 = b.x + b.w / 2
        const y0 = a.y + a.h + B.d(5)
        const y1 = b.y - B.d(5)
        if (y1 > y0) rule(g, x0, y0, x1, y1, col, B.k(4), clamp(k * 3 - (i - 1), 0, 1))
      }
    })

    mod(o, 'steps', '标题说明', () => {
      const rows = pairsOf(t('steps')).slice(0, 4)
      const ink = pcol(o, 'ink', '标题字色', INK)
      const sub = pcol(o, 'subInk', '说明字色', TXT)
      rows.forEach(([h, d], j) => {
        const q = o.cells[j + 1]
        if (!q) return
        const k = ap(o, 0.15 + j * 0.12, 0.5)
        const cy = q.y + q.h / 2
        const x = q.x + q.w / 2 + B.d(46)
        const maxW = Math.max(B.d(60), B.x(492) - x)
        slideIn(g, k, B.d(30), () => {
          line(g, h, x, cy - B.d(17), HEI(B.k(23), ink, 800, { align: 'left', maxW }))
          const t2 = HEI(B.k(17), sub, 500, { align: 'left', maxW })
          rowsFill(g, d, t2, maxW, 2).forEach((s, r) => line(g, s, x, cy + B.d(17) + r * B.d(30), t2))
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 02 圆角矩形人物遮罩居中 + 四角素材缩略图（c02，493 × 716）
// 中间一张竖长圆角人像，左右各两张圆角素材（上短下长），下面大标题 + 副标题 + 「——◆——」
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p23-corner-grid',
  name: '美妆·人像居中四角素材',
  board: {
    x0: 5,
    y0: 5,
    W: 493,
    H: 716,
    // 9:16 多出来的高：上下各一些，两排素材里各插一道（人像和素材一起拉高、上下排缝不变），标题上面一点
    gy: [
      [5, 1.1],
      [160, 0.5],
      [385, 0.5],
      [525, 0.3],
      [721, 1.0]
    ]
  },
  texts: [
    ['title', '标题', '日常妆容教程'],
    ['sub', '副标题', '5分钟快速上妆']
  ],
  rounds: [
    ['roundMain', '人像圆角', 2.6],
    ['roundSub', '素材圆角', 2.2]
  ],
  cells: [
    bc(135, 62, 234, 435, { role: 'face', ring: false, anim: 'none', roundKey: 'roundMain' }, 'y'),
    bc(17, 62, 112, 199, { roundKey: 'roundSub' }, 'y'),
    bc(17, 275, 112, 222, { roundKey: 'roundSub' }, 'y'),
    bc(375, 62, 111, 199, { roundKey: 'roundSub' }, 'y'),
    bc(375, 275, 111, 222, { roundKey: 'roundSub' }, 'y')
  ],
  under: (o, B, g) => {
    bg(o, B)
    cellFill(o, 0, SKY[0], SKY[1])
    slot(o, g, 1, false, 'bottle')
    slot(o, g, 2, false, 'jar')
    slot(o, g, 3, false, 'brush')
    slot(o, g, 4, false, 'image')
  },
  over: (o, t, g, B) => {
    mod(o, 'title', '标题', () => titleBlock(o, t, g, B, 251.5, [576, 634, 680], [44, 28], ap(o, 0.2, 0.6)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 03 顶部柔和圆形人物 + 底部关键词胶囊标签（c03，500 × 716）
// 上面一个大圆人像（一圈白色柔光），下面粗标题、2 × 2 白胶囊（线稿图标 + 字），最底下淡白底板上三栏「图标 / 标题 / 说明」
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p23-keyword-pills',
  name: '美妆·圆人像关键词胶囊',
  board: {
    y0: 5,
    W: 500,
    H: 716,
    // 9:16 多出来的高：上下各一些，标题前、三栏前各一点（圆不拉伸）
    gy: [
      [5, 1.2],
      [325, 0.4],
      [540, 0.4],
      [721, 1.0]
    ]
  },
  a: NAVY,
  texts: [
    ['title', '标题', '今天分享的关键词'],
    ['kw', '关键词胶囊（/ 分隔）', '清透底妆/自然提亮/持久服帖/新手友好'],
    ['info', '底部三栏（标题 说明/…）', '适合肤质 混合肤、油皮/妆效特点 清透不假面/推荐指数 ★★★★☆']
  ],
  cells: [bcircle(250, 167, 292, { role: 'face', ring: false, anim: 'none' })],
  under: (o, B) => {
    bg(o, B)
    cellFill(o, 0, SKY[0], SKY[1])
  },
  over: (o, t, g, B) => {
    const k0 = ap(o, 0, 0.6)
    cellHalo(o, g, 0, pcol(o, 'haloCol', '人像柔光', '#FFFFFF'), B.k(22), k0)
    cellRing(o, g, 0, 'rgba(255,255,255,0.9)', B.k(3), k0)
    const ink = pcol(o, 'ink', '字色', INK)

    mod(o, 'title', '标题', () =>
      rise(g, ap(o, 0.1, 0.5), B.d(24), () => line(g, t('title'), B.x(250), B.y(356), HEI(B.k(36), ink, 900, { align: 'center', maxW: B.d(460) })))
    )

    mod(o, 'kw', '关键词胶囊', () => {
      const kw = listOf(t('kw')).slice(0, 4)
      const icons: Glyph[] = ['drop', 'spark', 'clock', 'smile']
      const look = white(B, pcol(o, 'pillCol', '胶囊颜色', '#FFFFFF'))
      kw.forEach((s, i) => {
        const x0 = B.x(i % 2 ? 256 : 44)
        const y = B.y(i < 2 ? 428 : 494)
        const k = ap(o, 0.2 + i * 0.1, 0.45)
        pop(g, k, x0 + B.d(100), y, () =>
          iconPill(g, B, x0, y, B.d(54), icons[i], s, { size: B.k(24.5), iconR: B.k(14), iconX: 37, textX: 70, padR: 24, w: B.d(200), ink, iconInk: o.a, look })
        )
      })
    })

    mod(o, 'info', '底部三栏', () => {
      const rows = pairsOf(t('info')).slice(0, 3)
      const n = rows.length
      if (!n) return
      const k = ap(o, 0.35, 0.6)
      if (k <= 0) return
      const sub = pcol(o, 'subInk', '说明字色', TXT)
      const icons: Glyph[] = ['face', 'magic', 'thumb']
      card(g, B.x(18), B.y(548), B.x(482) - B.x(18), B.y(712) - B.y(548), B.k(16), { fill: 'rgba(255,255,255,0.38)', edge: 'rgba(255,255,255,0.75)', edgeW: B.k(1.2) }, k)
      const xs = [[250], [170, 330], [91, 250, 409]][n - 1]
      for (let i = 0; i + 1 < n; i += 1) {
        const x = B.x((xs[i] + xs[i + 1]) / 2)
        rule(g, x, B.y(570), x, B.y(690), 'rgba(140,160,195,0.28)', B.k(1.6), k)
      }
      rows.forEach(([h, d], i) => {
        const kk = clamp((k - i * 0.12) / 0.6, 0, 1)
        rise(g, kk, B.d(20), () => {
          const x = B.x(xs[i])
          glyph(g, icons[i], x, B.y(586), B.k(21), o.a, { lw: B.k(3) })
          line(g, h, x, B.y(640), HEI(B.k(22), ink, 700, { align: 'center', maxW: B.d(150) }))
          // 说明全是 ★☆ 就画星星（推荐指数）
          if (/^[★☆]+$/.test(d)) {
            const all = [...d]
            const R = B.k(10.6)
            const span = (all.length - 1) * R * 2.3 * g.u
            stars(g, x - span / 2, B.y(676), R, all.filter((ch) => ch === '★').length, all.length, ink, 'rgba(0,0,0,0)', ink)
          } else line(g, d, x, B.y(676), HEI(B.k(21), sub, 600, { align: 'center', maxW: B.d(150) }))
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 04 圆角矩形人物右侧 + 左侧大字文案 + 小素材卡片（c04，497 × 662）
// 右边一张拱门形人像（左上一个大圆角，右上贴着画面出画），左边三行大粗字 + 两行副标题，
// 下面三张白卡：左边一小块素材（参考是线稿图标）+ 标题 / 说明
// ═══════════════════════════════════════════════════════════════════
const C04 = [378, 477.5, 576.5]

talk({
  id: 'p23-arch-side',
  name: '美妆·右侧拱门人像大字文案',
  board: {
    x0: 2,
    y0: 3,
    W: 497,
    H: 662,
    // 9:16 多出来的高：上面一些、底下留给字幕，副标题前、三张卡之间各一点（人像竖条跟着拉长）
    gy: [
      [3, 0.8],
      [240, 0.4],
      [330, 0.3],
      [428, 0.25],
      [527, 0.25],
      [665, 1.0]
    ],
    // 横屏 / 方屏多出来的宽：人像贴着画面右边出画不动，左边一份、文案和人像之间一份
    gx: [
      [2, 1],
      [238, 1],
      [499, 0]
    ]
  },
  a: NAVY,
  texts: [
    ['title', '大字标题（可换行）', '熬夜后\n救急妆容\n这样做！'],
    ['sub', '副标题', '快速提亮、遮瑕、元气出门'],
    ['cards', '小卡（标题 说明/…）', '遮瑕膏 遮瑕+提亮/粉底液 轻薄服帖/定妆喷雾 持久不脱妆']
  ],
  rounds: [['roundSub', '素材圆角', 1.6]],
  // 人像框贴画面上边、右边（参考里被卡片右上角切掉），左上大圆角、左下小圆角
  cells: [
    { ...bc(248, 3, 251, 600, { role: 'face', ring: false, anim: 'none' }, 'y', 'tr'), corners: [140, 0, 0, 20] },
    ...C04.map((y) => bc(32, y - 28, 56, 56, { roundKey: 'roundSub' }))
  ],
  under: (o, B, g) => {
    bg(o, B, [
      [110, 300, 260, 0.55],
      [380, 600, 220, 0.35]
    ])
    cellFill(o, 0, SKY[0], SKY[1])
    // 白卡（跟着小素材格走）+ 线稿占位
    const look = white(B, pcol(o, 'cardCol', '卡片颜色', '#FFFFFF'))
    const icons: Glyph[] = ['face', 'compact', 'drop']
    icons.forEach((icon, j) => {
      const q = o.cells[j + 1]
      if (!q) return
      const cy = q.y + q.h / 2
      card(g, q.x - B.d(12), cy - B.d(44), B.d(208), B.d(88), B.k(16), look, 1)
      icoSlot(o, g, j + 1, icon, B.k(21), o.a)
    })
  },
  over: (o, t, g, B) => {
    const ink = pcol(o, 'ink', '标题字色', INK)
    const sub = pcol(o, 'subInk', '正文字色', TXT)

    mod(o, 'title', '大字标题', () => {
      const t1 = HEI(B.k(46), ink, 900, { align: 'left', maxW: B.d(212) })
      const rows = rowsFill(g, t('title'), t1, B.d(212), 3)
      rows.forEach((s, i) => slideIn(g, ap(o, 0.1 + i * 0.1, 0.5), -B.d(40), () => line(g, s, B.x(30), B.y(76) + i * B.d(62), t1)))
    })

    mod(o, 'sub', '副标题', () => {
      const t2 = HEI(B.k(23), sub, 600, { align: 'left', maxW: B.d(206) })
      const k = ap(o, 0.4, 0.5)
      rise(g, k, B.d(20), () => rowsFill(g, t('sub'), t2, B.d(200), 2).forEach((s, i) => line(g, s, B.x(30), B.y(259) + i * B.d(37), t2)))
    })

    mod(o, 'cards', '小卡文字', () => {
      const rows = pairsOf(t('cards')).slice(0, 3)
      rows.forEach(([h, d], j) => {
        const q = o.cells[j + 1]
        if (!q) return
        const x = q.x + q.w + B.d(14)
        const cy = q.y + q.h / 2
        const mw = q.x - B.d(12) + B.d(208) - x - B.d(8)
        slideIn(g, ap(o, 0.3 + j * 0.12, 0.5), -B.d(30), () => {
          line(g, h, x, cy - B.d(16), HEI(B.k(22), ink, 700, { align: 'left', maxW: mw }))
          line(g, d, x, cy + B.d(16), HEI(B.k(20), sub, 600, { align: 'left', maxW: mw }))
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 05 圆形人物居中 + 周围关键词圆环（c05，496 × 662）
// 中间一个椭圆人像（下半截一层白色渐隐托着「makeup / 关键词 / 打造自然高级感」），
// 外面一圈虚线大椭圆，上面骑着六个虚线圆（两行关键词）
// ═══════════════════════════════════════════════════════════════════
/** 六个关键词圆的圆心（参考像素，从正上方顺时针） */
const BUB: Array<[number, number]> = [
  [248, 87],
  [418, 198],
  [420, 426],
  [248, 555],
  [77, 426],
  [78, 198]
]
const BUB_R = 66

talk({
  id: 'p23-bubble-ring',
  name: '美妆·人像居中关键词圆环',
  board: {
    y0: 4,
    W: 496,
    H: 662,
    // 9:16 多出来的高：上面多一些、下面留给字幕（圆环不拉伸）
    gy: [
      [4, 1.2],
      [666, 1.0]
    ],
    // 横屏 / 方屏：圆环横向拉开到 1.6 倍（关键词圆跟着往两边走，大虚线椭圆跟着变扁宽，人像不变）
    wide: { fx: 1.6 }
  },
  texts: [
    ['title', '中间标题（可换行）', 'makeup\n关键词'],
    ['sub', '中间小字', '打造自然高级感'],
    ['kw', '关键词圆（标题 说明/…，从正上方顺时针）', '底妆清透 水润不卡粉/修容自然 立体小V脸/眼妆放大 有神有亮点/整体协调 自然不突兀/唇色显气色 元气好气色/遮瑕自然 肤色更均匀']
  ],
  // 人物格框比椭圆高出一截（按框取景，脸落在椭圆上半部，下半截让给白色渐隐和字），露出来的只有椭圆
  cells: [{ ...bc(129, 103, 238, 350, { role: 'face', ring: false, anim: 'none' }), oval: [248, 311, 118.5, 141] }],
  under: (o, B) => {
    bg(o, B, [
      [248, 320, 300, 0.5],
      [80, 120, 200, 0.4]
    ])
    cellFill(o, 0, SKY[0], SKY[1])
  },
  over: (o, t, g, B) => {
    const c = o.c
    cellHalo(o, g, 0, '#FFFFFF', B.k(12), ap(o, 0, 0.6))
    const ink = pcol(o, 'ink', '字色', INK)

    mod(o, 'ring', '关键词圆环', () => {
      const k = ap(o, 0.05, 1)
      if (k <= 0) return
      const col = pcol(o, 'ringCol', '虚线颜色', DASH)
      const fill = pcol(o, 'bubbleCol', '圆底颜色', '#FFFFFF')
      const kw = pairsOf(t('kw')).slice(0, BUB.length)
      const at = BUB.map(([rx, ry], i): [number, number] => [B.x(rx), B.y(ry) + bob(o, 4 + i * 0.3, i * 0.5, B.d(3))])
      const R = B.d(BUB_R)
      // 大虚线椭圆：人像后面、关键词圆里面那几段挖掉
      outside(o, [0], () => {
        c.save()
        c.beginPath()
        c.rect(-1, -1, o.w + 2, o.h + 2)
        at.slice(0, kw.length).forEach(([x, y]) => {
          c.moveTo(x + R, y)
          c.arc(x, y, R, 0, TAU)
        })
        c.clip('evenodd')
        c.setLineDash([B.d(9), B.d(7)])
        c.lineDashOffset = o.thumb ? 0 : -o.t * B.d(6)
        c.strokeStyle = col
        c.lineWidth = Math.max(1, B.d(2.4))
        c.beginPath()
        c.ellipse(B.x(248), B.y(320), B.wd(48, 448) / 2, B.d(235), 0, -Math.PI / 2, -Math.PI / 2 + TAU * k)
        c.stroke()
        c.restore()
      })
      kw.forEach(([a, b], i) => {
        const [x, y] = at[i]
        pop(g, ap(o, 0.25 + i * 0.1, 0.45), x, y, () => {
          c.beginPath()
          c.arc(x, y, R, 0, TAU)
          c.fillStyle = rgba(fill, 0.5)
          c.fill()
          c.save()
          c.setLineDash([B.d(8), B.d(6)])
          c.strokeStyle = col
          c.lineWidth = Math.max(1, B.d(2.2))
          c.stroke()
          c.restore()
          line(g, a, x, y - B.d(17), HEI(B.k(22), ink, 700, { align: 'center', maxW: B.d(112) }))
          line(g, b, x, y + B.d(17), HEI(B.k(21), ink, 600, { align: 'center', maxW: B.d(112) }))
        })
      })
    })

    // 中间文字：人像下半截一层白色渐隐托底（只在椭圆里）+ 两行粗标题 + 一行小字（跟着人物格走）
    mod(o, 'center', '中间文字', () => {
      const q = o.cells[0]
      if (!q) return
      const k = ap(o, 0.2, 0.6)
      if (k <= 0) return
      const yAt = (ry: number): number => q.y + (q.h * (ry - 103)) / 350
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      c.beginPath()
      cellPath(o, 0)
      c.clip()
      const gr = c.createLinearGradient(0, yAt(316), 0, yAt(352))
      const fc = pcol(o, 'fadeCol', '托底颜色', '#FFFFFF')
      gr.addColorStop(0, rgba(fc, 0))
      gr.addColorStop(1, rgba(fc, 0.9))
      c.fillStyle = gr
      c.fillRect(q.x - 2, yAt(316), q.w + 4, yAt(470) - yAt(316))
      c.restore()
      const cx = q.x + q.w / 2
      rise(g, k, B.d(20), () => {
        const t1 = HEI(B.k(34), ink, 900, { align: 'center', maxW: B.d(220) })
        t('title')
          .split('\n')
          .slice(0, 2)
          .forEach((s, i) => line(g, s.trim(), cx, yAt(356) + i * B.d(39), t1))
        line(g, t('sub'), cx, yAt(434), HEI(B.k(20.5), pcol(o, 'subInk', '小字颜色', TXT), 600, { align: 'center', maxW: B.d(200) }))
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 06 圆角矩形人物左上 + 右上素材网格（参考图第 6 款，ng/c07，494 × 644）
// 左上一张竖长圆角人像，右边 2 × 2 圆角素材，下面左对齐大标题 + 副标题 + 一道短线
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p23-asset-grid',
  name: '美妆·左上人像素材网格',
  board: {
    W: 494,
    H: 644,
    // 9:16 多出来的高：上下各一些，两排素材里各插一道（人像和素材一起拉高），标题前一点
    gy: [
      [0, 1.1],
      [130, 0.5],
      [290, 0.5],
      [440, 0.35],
      [644, 1.0]
    ]
  },
  texts: [
    ['title', '标题', '进阶妆容进阶'],
    ['sub', '副标题', '让你的妆容更精致']
  ],
  rounds: [
    ['roundMain', '人像圆角', 3.6],
    ['roundSub', '素材圆角', 2.8]
  ],
  cells: [
    bc(9, 45, 213, 369, { role: 'face', ring: false, anim: 'none', roundKey: 'roundMain' }, 'y'),
    bc(232, 45, 122, 151, { roundKey: 'roundSub' }, 'y'),
    bc(364, 45, 121, 151, { roundKey: 'roundSub' }, 'y'),
    bc(232, 208, 122, 151, { roundKey: 'roundSub' }, 'y'),
    bc(364, 208, 121, 151, { roundKey: 'roundSub' }, 'y')
  ],
  under: (o, B, g) => {
    bg(o, B)
    cellFill(o, 0, SKY[0], SKY[1])
    slot(o, g, 1, false, 'bottle')
    slot(o, g, 2, false, 'brush')
    slot(o, g, 3, false, 'palette')
    slot(o, g, 4, false, 'lipstick')
  },
  over: (o, t, g, B) => {
    mod(o, 'title', '标题', () => {
      const k = ap(o, 0.2, 0.6)
      slideIn(g, k, -B.d(40), () => {
        line(g, t('title'), B.x(35), B.y(486), HEI(B.k(40), pcol(o, 'ink', '标题字色', INK), 900, { align: 'left', maxW: B.d(430) }))
        line(g, t('sub'), B.x(35), B.y(538), HEI(B.k(24), pcol(o, 'subInk', '副标题字色', TXT), 500, { align: 'left', maxW: B.d(420), ls: 0.04 }))
        rule(g, B.x(36), B.y(588), B.x(112), B.y(588), pcol(o, 'lineCol', '短线颜色', LINE), B.k(3), k)
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 07 圆形人物右上 + 左侧关键词瀑布流（参考图第 7 款，ng/c06，498 × 660）
// 右上一个椭圆人像（贴着画面右边），左边两行大粗字，下面六个白胶囊（藏青线稿图标 + 字）一路往下排
// ═══════════════════════════════════════════════════════════════════
const C07 = [261, 330.5, 400, 470, 540, 609]

talk({
  id: 'p23-waterfall',
  name: '美妆·关键词瀑布流',
  board: {
    x0: 3,
    y0: 4,
    W: 498,
    H: 660,
    // 9:16 多出来的高：上下各一些，标题和胶囊之间、胶囊之间各一点
    gy: [
      [4, 1.0],
      [205, 0.45],
      [296, 0.2],
      [366, 0.2],
      [435, 0.2],
      [505, 0.2],
      [574, 0.2],
      [664, 1.0]
    ],
    // 横屏 / 方屏多出来的宽：左边留一点，大半插在文案和人像之间（左文案、右人像各占一边），人像右边也留一点不贴边
    wide: {
      gx: [
        [3, 0.6],
        [215, 1],
        [501, 0.4]
      ]
    }
  },
  a: NAVY,
  texts: [
    ['title', '标题（可换行）', '关键词\n瀑布流'],
    ['kw', '关键词（/ 分隔）', '保湿/轻薄/提亮/自然/持久/新手友好']
  ],
  cells: [bc(221, 17, 280, 301, { clip: 'circle', role: 'face', ring: false, anim: 'none' })],
  under: (o, B) => {
    bg(o, B, [
      [100, 380, 260, 0.5],
      [380, 180, 240, 0.4]
    ])
    cellFill(o, 0, SKY[0], SKY[1])
  },
  over: (o, t, g, B) => {
    const k0 = ap(o, 0, 0.6)
    cellHalo(o, g, 0, '#FFFFFF', B.k(14), k0)
    cellRing(o, g, 0, 'rgba(255,255,255,0.8)', B.k(2.5), k0)
    const ink = pcol(o, 'ink', '字色', INK)

    mod(o, 'title', '标题', () => {
      const t1 = HEI(B.k(41), ink, 900, { align: 'left', maxW: B.d(180) })
      rowsFill(g, t('title'), t1, B.d(180), 2).forEach((s, i) => slideIn(g, ap(o, 0.1 + i * 0.1, 0.5), -B.d(40), () => line(g, s, B.x(34), B.y(108) + i * B.d(59), t1)))
    })

    mod(o, 'kw', '关键词胶囊', () => {
      const kw = listOf(t('kw')).slice(0, C07.length)
      const icons: Glyph[] = ['drop', 'compact', 'bottle', 'leaf', 'clock', 'smile']
      const look = white(B, pcol(o, 'pillCol', '胶囊颜色', '#FFFFFF'))
      kw.forEach((s, i) => {
        const y = B.y(C07[i])
        // 瀑布流：一个接一个从上面落下来
        rise(g, ap(o, 0.2 + i * 0.09, 0.45), -B.d(26), () =>
          iconPill(g, B, B.x(35), y, B.d(56), icons[i], s, { size: B.k(25.5), iconR: B.k(14.5), iconX: 42, textX: 83, padR: 43, ink, iconInk: o.a, look })
        )
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 08 圆角矩形人物全居中 + 侧边浮动素材卡（c08，497 × 644）
// 中间一张竖长圆角人像，左右各一张白色浮卡（上面一张素材 + 名字 / 说明 / 价格），下面大标题 + 副标题 + 「——◆——」
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p23-side-cards',
  name: '美妆·两侧好物卡',
  board: {
    W: 497,
    H: 644,
    // 9:16 多出来的高：上下各一些，浮卡上下各插一道（人像拉高、浮卡跟着人像居中），标题前一点
    gy: [
      [0, 1.1],
      [123, 0.4],
      [407, 0.4],
      [470, 0.3],
      [644, 1.0]
    ]
  },
  texts: [
    ['cards', '好物卡（名字 说明 价格/…，先左后右）', '粉底液 轻薄服帖 ¥99/散粉 定妆控油 ¥89'],
    ['title', '标题', '平价好物分享'],
    ['sub', '副标题', '高性价比彩妆推荐']
  ],
  rounds: [
    ['roundMain', '人像圆角', 3.4],
    ['roundSub', '素材圆角', 1.6]
  ],
  cells: [
    bc(121, 24, 252, 424, { role: 'face', ring: false, anim: 'none', roundKey: 'roundMain' }, 'y'),
    bc(24, 138, 82, 126, { roundKey: 'roundSub' }),
    bc(390, 138, 82, 126, { roundKey: 'roundSub' })
  ],
  under: (o, B, g) => {
    bg(o, B)
    cellFill(o, 0, SKY[0], SKY[1])
    // 白色浮卡（跟着素材格走）+ 占位
    const look = white(B, pcol(o, 'cardCol', '卡片颜色', '#FFFFFF'))
    for (const i of [1, 2]) {
      const q = o.cells[i]
      if (q) card(g, q.x - B.d(10), q.y - B.d(15), q.w + B.d(20), B.d(284), B.k(16), look, 1)
    }
    slot(o, g, 1, false, 'bottle')
    slot(o, g, 2, false, 'lipstick')
  },
  over: (o, t, g, B) => {
    const ink = pcol(o, 'ink', '标题字色', INK)
    mod(o, 'cards', '好物信息', () => {
      const rows = listOf(t('cards')).slice(0, 2).map((s) => s.split(/\s+/))
      const sub = pcol(o, 'subInk', '说明字色', TXT)
      rows.forEach(([name = '', desc = '', price = ''], j) => {
        const q = o.cells[j + 1]
        if (!q) return
        const cx = q.x + q.w / 2
        const y0 = q.y + q.h
        const mw = q.w + B.d(14)
        rise(g, ap(o, 0.2 + j * 0.12, 0.5), B.d(20), () => {
          line(g, name, cx, y0 + B.d(28), HEI(B.k(23), ink, 700, { align: 'center', maxW: mw }))
          line(g, desc, cx, y0 + B.d(64), HEI(B.k(20), sub, 600, { align: 'center', maxW: mw }))
          line(g, price, cx, y0 + B.d(105), HEI(B.k(26), pcol(o, 'priceInk', '价格颜色', INK), 700, { align: 'center', maxW: mw }))
        })
      })
    })

    mod(o, 'title', '标题', () => titleBlock(o, t, g, B, 248.5, [506, 560, 606], [42, 26], ap(o, 0.35, 0.6)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 09 柔和圆形人物 + 底部素材条 + 顶部关键词云（c09，494 × 644）
// 顶上一排五个白色话题胶囊，中间一个圆人像（白色柔光），下面一块白板托着四张素材 + 两行名字
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p23-tag-cloud',
  name: '美妆·顶部话题标签素材条',
  board: {
    x0: 8,
    W: 494,
    H: 644,
    // 9:16 多出来的高：上下各一些，标签和人像、人像和白板之间各一点
    gy: [
      [0, 1.0],
      [92, 0.45],
      [385, 0.45],
      [644, 1.0]
    ]
  },
  texts: [
    ['tags', '顶部话题（/ 分隔）', '#底妆/#遮瑕/#眼妆/#唇妆/#定妆'],
    ['names', '素材名（名字 说明/…）', '粉底液 均匀服帖/遮瑕膏 精准遮瑕/腮红 自然气色/唇釉 水润显色']
  ],
  rounds: [['roundSub', '素材圆角', 2.6]],
  cells: [
    bc(123, 102, 264, 279, { clip: 'circle', role: 'face', ring: false, anim: 'none' }),
    ...[28, 144, 260, 376].map((x) => bc(x, 401, 106, 132, { roundKey: 'roundSub' }))
  ],
  under: (o, B, g) => {
    bg(o, B)
    cellFill(o, 0, SKY[0], SKY[1])
    // 白板托着四张素材（跟着素材格走）
    const tiles = [1, 2, 3, 4].map((i) => o.cells[i]).filter(Boolean)
    if (tiles.length) {
      const x0 = Math.min(...tiles.map((q) => q.x)) - B.d(11)
      const x1 = Math.max(...tiles.map((q) => q.x + q.w)) + B.d(11)
      const y0 = Math.min(...tiles.map((q) => q.y)) - B.d(13)
      const y1 = Math.max(...tiles.map((q) => q.y + q.h)) + B.d(91)
      card(g, x0, y0, x1 - x0, y1 - y0, B.k(20), white(B, pcol(o, 'panelCol', '底板颜色', '#FFFFFF'), 0.85), 1)
    }
    slot(o, g, 1, false, 'bottle')
    slot(o, g, 2, false, 'compact')
    slot(o, g, 3, false, 'palette')
    slot(o, g, 4, false, 'lipstick')
  },
  over: (o, t, g, B) => {
    const k0 = ap(o, 0, 0.6)
    cellHalo(o, g, 0, pcol(o, 'haloCol', '人像柔光', '#FFFFFF'), B.k(20), k0)
    cellRing(o, g, 0, 'rgba(255,255,255,0.9)', B.k(3), k0)
    const ink = pcol(o, 'ink', '字色', INK)

    mod(o, 'tags', '顶部话题', () => {
      const tags = listOf(t('tags')).slice(0, 6)
      const n = tags.length
      if (!n) return
      const look = white(B, pcol(o, 'pillCol', '胶囊颜色', '#FFFFFF'))
      // 一排居中；放不下就一起缩字号
      const base = { size: B.k(22), h: B.k(46), padX: B.k(14), weight: 700, ink, align: 'center' as const, look }
      const gap = B.d(9)
      const ws = tags.map((s) => pillSize(g, s, base).w)
      const total = ws.reduce((a, b) => a + b, 0) + gap * (n - 1)
      const f = Math.min(1, B.d(478) / Math.max(1, total))
      const pill = { ...base, size: base.size * f, h: base.h * f, padX: base.padX * f }
      let x = B.x(255) - (total * f) / 2
      tags.forEach((s, i) => {
        const w = ws[i] * f
        const cx = x + w / 2
        const y = B.y(60)
        pop(g, ap(o, 0.15 + i * 0.08, 0.4), cx, y, () => kwPill(g, s, cx, y, pill))
        x += w + gap * f
      })
    })

    mod(o, 'names', '素材名', () =>
      labelsUnder(o, g, [1, 2, 3, 4], pairsOf(t('names')), HEI(B.k(21.5), ink, 700), HEI(B.k(19.5), pcol(o, 'subInk', '说明字色', TXT), 600), B.k(26), B.k(32), ap(o, 0.3, 0.8))
    )
  }
})
