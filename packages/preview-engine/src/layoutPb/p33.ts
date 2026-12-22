/**
 * 排版 · 口播出镜 P33（「排版参考1/排版/Qdgt8.jpg」：9 款浅蓝白护肤口播模板）。
 * 每张卡顶上那条藏青「1. 圆形人像置顶 + 底部分区物料」编号说明胶囊是图集自己的标注，不做进画面（y0 切掉）。
 *
 * 版面：每张卡放大 2 倍（_tmp_pb/p33/cNN.png），量法见 talkKit.ts。整张卡就是浅色底（白 → 淡蓝），任何画幅都铺满；
 * 9:16 下多出来的高大半放在上下，分区之间各插一点；横屏 / 方屏卡片居中，两边接着铺浅色底。
 * 人物格 = 口播主画面（role face 按人脸取景，ring false 框自己画；竖长人像条不加 face）；素材格 = 上层轨道（产品图）。
 * 参考图里的错字（06「使用效示展示」、07「核心分 / 精缓」「肌可用」、08 两颗「弹嫩」）换成通顺的护肤词。
 * 09 原图没有人像（标题写的是「软圆形人像 + 左右分层物料面板」）：顶上补一个软圆形人像，两块面板压短一点排在下面。
 */
import { TAU, clamp } from '../stickerPack/kit'
import { line, noShadow } from './els'
import {
  HEI,
  NUM,
  type BM,
  type CardLook,
  type G,
  type Glyph,
  type O,
  type RefCell,
  ap,
  bc,
  bcircle,
  bob,
  card,
  cellFill,
  cellPath,
  glyph,
  iconDisc,
  kwPill,
  lightBg,
  listOf,
  mod,
  orbit,
  pairsOf,
  pcol,
  pillSize,
  pop,
  rise,
  rowsFit,
  rule,
  slideIn,
  slot,
  talk
} from './talkKit'

/** 浅色底（参考取色：白 #F8FBFF → 淡蓝 #EDF3FB） */
const BG1 = '#F9FBFF'
const BG2 = '#EAF1FA'
/** 藏青（02 数字块 / 底栏 #04326A）、蓝胶囊（03 #2D66B8）、亮蓝胶囊（08 #5893E3）、淡蓝胶囊（#DAE8FA）、面板淡蓝白（05 #F1F6FE） */
const NAVY = '#06336B'
const BLUE = '#2D66B8'
const BLUE2 = '#5A93E0'
const PALE = '#DAE8FA'
const PANEL = '#F2F7FE'
/** 字：标题近黑 / 正文；线稿图标深蓝；徽章描边蓝（04 #4A70B8） */
const INK = '#14171E'
const TXT = '#262B35'
const ICO = '#1F4E9C'
const RINGC = '#4A70B8'
/** 人像后面那块浅灰蓝（参考 #D8DFE9；抠好的透明人像时露出来） */
const SKY: [string, string] = ['#E2E8F0', '#CCD5E1']
/** 图标圆底（蓝 → 藏青蓝） */
const DISC: [string, string] = ['#5B8FDB', '#1F4F9E']

const face = (x: Partial<RefCell> = {}): Partial<RefCell> => ({ role: 'face', ring: false, anim: 'none', ...x })

function bg(o: O, B: BM, glows: Array<[number, number, number, number]> = []): void {
  lightBg(o, B, glows, BG1, BG2)
}

/** 白面板 / 白卡：白底、白细边、淡蓝落影（a = 落影浓度） */
function whiteLook(o: O, B: BM, key = 'panelCol', label = '面板颜色', fill = '#FFFFFF', a = 0.13): CardLook {
  return { fill: pcol(o, key, label, fill), sheen: 0, edge: 'rgba(255,255,255,0.95)', edgeW: B.k(1.5), shadow: `rgba(40,80,150,${a})`, blur: B.k(18), oy: B.k(4) }
}

/** 藏青色块（02 数字块） */
function navyLook(o: O, B: BM): CardLook {
  return { fill: pcol(o, 'blockCol', '色块颜色', NAVY), sheen: 0.08, edge: 'rgba(255,255,255,0.12)', edgeW: B.k(1), shadow: 'rgba(6,40,100,0.3)', blur: B.k(14), oy: B.k(4) }
}

/** 人像底下一层淡落影（cellFill 之前画：浅色底上把人像托起来一点；格子里面被人像盖住，只露出外面那圈影子） */
function lift(o: O, B: BM, i = 0, a = 0.16): void {
  if (!o.cells[i]) return
  const c = o.c
  c.save()
  c.shadowColor = `rgba(40,80,150,${a})`
  c.shadowBlur = B.d(24)
  c.shadowOffsetY = B.d(6)
  c.beginPath()
  cellPath(o, i)
  c.fillStyle = SKY[0]
  c.fill()
  c.restore()
}

/** 小标题（粗黑）：x 按 align，y 中线（参考像素），size / maxW 参考像素 */
function head(o: O, g: G, B: BM, s: string, x: number, y: number, size: number, align: 'left' | 'center', k: number, maxW = 300): void {
  const ink = pcol(o, 'ink', '标题字色', INK)
  rise(g, k, B.d(16), () => line(g, s, B.x(x), B.y(y), HEI(B.k(size), ink, 800, { align, maxW: B.d(maxW) })))
}

/**
 * 通栏胶囊（底下那条）：dark = 藏青底白字（01 / 04 / 08），否则淡蓝底深字；
 * x0..x1、y0..y1 参考像素（高不跟着 9:16 插进来的空余拉长），size 参考像素字号
 */
function strip(o: O, g: G, B: BM, s: string, x0: number, x1: number, y0: number, y1: number, size: number, dark: boolean, k: number): void {
  if (!s || k <= 0) return
  const X0 = B.x(x0)
  const W = B.x(x1) - X0
  const Y0 = B.y(y0)
  const H = B.d(y1 - y0)
  const fill = pcol(o, 'stripCol', '底栏颜色', dark ? NAVY : PALE)
  const ink = pcol(o, 'stripInk', '底栏字色', dark ? '#FFFFFF' : INK)
  const look: CardLook = dark
    ? { fill, sheen: 0.1, edge: 'rgba(255,255,255,0.1)', edgeW: B.k(1), shadow: 'rgba(6,40,100,0.3)', blur: B.k(14), oy: B.k(4) }
    : { fill, sheen: 0, edge: 'rgba(255,255,255,0.9)', edgeW: B.k(1.5), shadow: 'rgba(40,80,150,0.12)', blur: B.k(12), oy: B.k(3) }
  rise(g, k, B.d(20), () => {
    card(g, X0, Y0, W, H, H / 2 / g.u, look, 1)
    line(g, s, X0 + W / 2, Y0 + H / 2 + B.d(1), HEI(B.k(size), ink, 800, { align: 'center', maxW: W - H * 0.8 }))
  })
}

/** 白圆（徽章 / 成分圆 / 环绕圆）：中心 x, y、半径 r（像素）；ring = 描边色、lw 像素（空 = 一道极淡的边） */
function disc(g: G, x: number, y: number, r: number, fill: string, ring = '', lw = 0, a = 0.14): void {
  const c = g.c
  c.save()
  c.shadowColor = `rgba(40,80,150,${a})`
  c.shadowBlur = r * 0.35
  c.shadowOffsetY = r * 0.06
  c.beginPath()
  c.arc(x, y, r, 0, TAU)
  c.fillStyle = fill
  c.fill()
  noShadow(c)
  const w = Math.max(1, lw || r * 0.025)
  c.beginPath()
  c.arc(x, y, r - w / 2, 0, TAU)
  c.strokeStyle = ring || 'rgba(200,216,238,0.9)'
  c.lineWidth = w
  c.stroke()
  c.restore()
}

/**
 * 虚线圆轨道（同 talkKit 的 orbit）：圆心 rx, ry、半径 r（参考像素），其余同 orbit。
 * 横屏 / 方屏里横半径跟着拉开（= 参考 x 从 rx - r 到 rx + r 那一段的宽的一半），变成扁宽椭圆、照旧串着两边的圆；9:16 照旧画圆
 */
function ringAt(g: G, B: BM, rx: number, ry: number, r: number, col: string, lw: number, dashU: number, gapU: number, rot: number, k: number): void {
  const [x, y] = B.p(rx, ry)
  const R = B.d(r)
  if (!B.land) {
    orbit(g, x, y, R, col, lw, dashU, gapU, rot, k)
    return
  }
  if (k <= 0) return
  const c = g.c
  c.save()
  c.setLineDash([dashU * g.u, gapU * g.u])
  c.lineDashOffset = -rot * R
  c.beginPath()
  c.ellipse(x, y, B.wd(rx - r, rx + r) / 2, R, 0, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(k, 0, 1))
  c.strokeStyle = col
  c.lineWidth = Math.max(1, lw * g.u)
  c.stroke()
  c.restore()
}

/** 玻璃泡泡（07）：半透明淡蓝球 + 左上高光 + 白细边 + 右下一道反光弧（像素） */
function bubble(g: G, x: number, y: number, r: number): void {
  const c = g.c
  c.save()
  const gr = c.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r)
  gr.addColorStop(0, 'rgba(255,255,255,0.88)')
  gr.addColorStop(0.45, 'rgba(206,224,250,0.45)')
  gr.addColorStop(1, 'rgba(150,186,238,0.6)')
  c.beginPath()
  c.arc(x, y, r, 0, TAU)
  c.fillStyle = gr
  c.fill()
  c.strokeStyle = 'rgba(255,255,255,0.9)'
  c.lineWidth = Math.max(1, r * 0.06)
  c.stroke()
  c.beginPath()
  c.arc(x, y, r * 0.72, Math.PI * 0.15, Math.PI * 0.55)
  c.strokeStyle = 'rgba(255,255,255,0.75)'
  c.lineWidth = Math.max(1, r * 0.1)
  c.lineCap = 'round'
  c.stroke()
  c.restore()
}

/** 箭头 →（03 关键词之间）：x0 → x1、y 中线、lw 线宽（像素） */
function arrow(g: G, x0: number, x1: number, y: number, col: string, lw: number): void {
  const c = g.c
  const hd = Math.min(lw * 2.6, (x1 - x0) * 0.6)
  c.save()
  c.strokeStyle = col
  c.lineWidth = lw
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.beginPath()
  c.moveTo(x0, y)
  c.lineTo(x1, y)
  c.moveTo(x1 - hd, y - hd * 0.85)
  c.lineTo(x1, y)
  c.lineTo(x1 - hd, y + hd * 0.85)
  c.stroke()
  c.restore()
}

/** 固定的伪随机数 0..1（同一个 n 每帧一样） */
function hash(n: number): number {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453
  return s - Math.floor(s)
}

/** 质地圆（06）：颜色圆，左上亮一点、边上暗一点，再撒一层固定的细颗粒（像素；每帧一样，不闪，也不排成圈） */
function swatch(g: G, x: number, y: number, r: number, col: string): void {
  const c = g.c
  c.save()
  c.shadowColor = 'rgba(40,70,120,0.18)'
  c.shadowBlur = r * 0.3
  c.shadowOffsetY = r * 0.06
  c.beginPath()
  c.arc(x, y, r, 0, TAU)
  c.fillStyle = col
  c.fill()
  noShadow(c)
  const gr = c.createRadialGradient(x - r * 0.3, y - r * 0.35, 0, x, y, r)
  gr.addColorStop(0, 'rgba(255,255,255,0.28)')
  gr.addColorStop(0.6, 'rgba(255,255,255,0.06)')
  gr.addColorStop(1, 'rgba(0,0,0,0.1)')
  c.fillStyle = gr
  c.fill()
  c.clip()
  const dot = Math.max(0.5, r * 0.014)
  for (let i = 0; i < 180; i += 1) {
    const a = hash(i) * TAU
    const d = Math.sqrt(hash(i + 500)) * r
    c.beginPath()
    c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, dot * (0.7 + hash(i + 900) * 0.8), 0, TAU)
    c.fillStyle = i % 2 ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.06)'
    c.fill()
  }
  c.restore()
}

type Tint = 'drop' | 'leaf' | 'heart'

/**
 * 上色实心图标（07）：水滴 / 叶子 / 心，左上 → 右下渐变填充 + 深一点的描边（叶子中间一道白叶脉）；
 * r 像素半径，外形和 els 的同名线稿图标一样
 */
function tint(g: G, kind: Tint, x: number, y: number, r: number, cols: [string, string], edge: string): void {
  const c = g.c
  c.save()
  c.translate(x, y)
  c.beginPath()
  if (kind === 'drop') {
    c.moveTo(0, -r)
    c.bezierCurveTo(r * 0.3, -r * 0.4, r * 0.8, 0, r * 0.8, r * 0.3)
    c.arc(0, r * 0.3, r * 0.8, 0, Math.PI)
    c.bezierCurveTo(-r * 0.8, 0, -r * 0.3, -r * 0.4, 0, -r)
  } else if (kind === 'leaf') {
    c.moveTo(-r * 0.8, r * 0.8)
    c.quadraticCurveTo(-r, -r, r * 0.9, -r * 0.9)
    c.quadraticCurveTo(r, r * 0.9, -r * 0.8, r * 0.8)
  } else {
    c.moveTo(0, r * 0.85)
    c.bezierCurveTo(-r * 1.2, 0, -r * 0.6, -r * 1.0, 0, -r * 0.35)
    c.bezierCurveTo(r * 0.6, -r * 1.0, r * 1.2, 0, 0, r * 0.85)
  }
  c.closePath()
  const gr = c.createLinearGradient(-r * 0.7, -r * 0.8, r * 0.7, r * 0.9)
  gr.addColorStop(0, cols[0])
  gr.addColorStop(1, cols[1])
  c.fillStyle = gr
  c.fill()
  c.lineJoin = 'round'
  c.strokeStyle = edge
  c.lineWidth = Math.max(1, r * 0.09)
  c.stroke()
  if (kind === 'leaf') {
    c.beginPath()
    c.moveTo(-r * 0.62, r * 0.62)
    c.quadraticCurveTo(-r * 0.05, r * 0.05, r * 0.55, -r * 0.55)
    c.strokeStyle = 'rgba(255,255,255,0.88)'
    c.lineWidth = Math.max(1, r * 0.08)
    c.lineCap = 'round'
    c.stroke()
  }
  c.restore()
}

// ═══════════════════════════════════════════════════════════════════
// 01 圆形人像置顶 + 底部分区物料（c01，494 × 684，说明到 y 72）
// 上面一个大圆人像，下面一块白面板分两栏：左「产品实拍」+ 一张产品图，右「成分展示」+ 四行（蓝圆白图标 + 成分名）；
// 最下面一条藏青通栏胶囊
// ═══════════════════════════════════════════════════════════════════
const ROW01 = [415, 465, 513, 562]

talk({
  id: 'p33-top-split',
  name: '圆人像置顶·底部分区物料',
  board: {
    y0: 76,
    W: 494,
    H: 608,
    gy: [
      [76, 1],
      [331, 0.3],
      [605, 0.15],
      [684, 0.8]
    ],
    // 横屏 / 方屏：横向拉开到 1.5 倍（白面板、底栏跟着变宽，产品图格跟着变宽，右栏成分列表整块跟着栏标题走，人像不变）
    wide: { fx: 1.5 }
  },
  texts: [
    ['h1', '左栏标题', '产品实拍'],
    ['h2', '右栏标题', '成分展示'],
    ['items', '成分（/ 分隔）', '核心成分/透明质酸钠/积雪草提取物/维生素B5'],
    ['strip', '底栏', '保湿修护 · 温和舒缓 · 敏感肌可用']
  ],
  rounds: [['roundSub', '素材圆角', 3.2]],
  cells: [bcircle(250, 206, 250, face()), { ...bc(28, 395, 200, 190, { roundKey: 'roundSub' }), wide: { stretch: 'x' } }],
  under: (o, B, g) => {
    bg(o, B, [
      [250, 206, 280, 0.7],
      [247, 470, 300, 0.4]
    ])
    mod(o, 'panel', '白面板', () => {
      const k = ap(o, 0, 0.5)
      card(g, B.x(17), B.y(332), B.x(477) - B.x(17), B.d(266), B.k(18), whiteLook(o, B), k)
      // 两栏中间一道极淡的竖线（两头淡出）
      rule(g, B.x(240), B.y(348), B.x(240), B.y(348) + B.d(234), 'rgba(170,190,220,0.5)', B.k(1.4), k, true)
    })
    slot(o, g, 1, false, 'bottle')
    lift(o, B)
    cellFill(o, 0, SKY[0], SKY[1])
  },
  over: (o, t, g, B) => {
    mod(o, 'h1', '左栏标题', () => head(o, g, B, t('h1'), 128, 365, 26, 'center', ap(o, 0.15, 0.5), 200))
    mod(o, 'h2', '右栏标题', () => head(o, g, B, t('h2'), 358, 365, 26, 'center', ap(o, 0.2, 0.5), 200))
    mod(o, 'items', '成分列表', () => {
      const rows = listOf(t('items')).slice(0, ROW01.length)
      const icons: Glyph[] = ['flower', 'drop', 'leaf', 'sprout']
      const col = pcol(o, 'ink2', '列表字色', TXT)
      // 横屏 / 方屏：图标和字整块跟着右栏标题（参考 x 358）平移，图标和字的间距不跟着拉开
      const ix = B.land ? B.x(358) - B.d(78) : B.x(280)
      const tx = B.land ? B.x(358) - B.d(53) : B.x(305)
      rows.forEach((s, i) => {
        const y = B.y(ROW01[i])
        slideIn(g, ap(o, 0.25 + i * 0.08, 0.5), B.d(24), () => {
          iconDisc(g, icons[i], ix, y, B.k(14.5), DISC)
          line(g, s, tx, y + B.d(1), HEI(B.k(24.5), col, 600, { align: 'left', maxW: B.x(474) - tx }))
        })
      })
    })
    mod(o, 'strip', '底栏', () => strip(o, g, B, t('strip'), 21, 469, 612, 668, 24, true, ap(o, 0.45, 0.5)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 02 右圆角人像 + 左侧大关键词数字（c02，503 × 684，说明到 y 72）
// 左边三块藏青圆角块（白色大数字 01–03 + 两行白粗字），右边竖长圆角人像，最下面一条淡蓝通栏胶囊
// ═══════════════════════════════════════════════════════════════════
const ROW02 = [124, 266, 409]

talk({
  id: 'p33-number-blocks',
  name: '右圆角人像·左侧大数字关键词',
  board: {
    y0: 80,
    W: 503,
    H: 604,
    // 9:16：三块之间各插一点（人像条跟着拉高），人像和底栏之间一点，上下各一大份
    gy: [
      [80, 1],
      [254.5, 0.3],
      [397, 0.3],
      [557, 0.2],
      [684, 0.8]
    ]
  },
  texts: [
    ['items', '数字块（上行 下行/…）', '深层补水 直达肌底/修护屏障 强韧肌肤/温和不刺激 敏感肌安心用'],
    ['strip', '底栏', '水润弹嫩 · 屏障修护 · 敏感肌友好']
  ],
  rounds: [['roundMain', '人像圆角', 3.2]],
  // 竖长人像条跟着 9:16 拉高，不按人脸推近（第 0 格按顺序配最下层轨道）
  cells: [bc(260, 116, 231, 420, { anim: 'none', roundKey: 'roundMain' }, 'y', undefined, 0.75)],
  under: (o, B) => {
    bg(o, B, [[375, 320, 260, 0.5]])
    lift(o, B)
    cellFill(o, 0, SKY[0], SKY[1])
  },
  over: (o, t, g, B) => {
    mod(o, 'items', '数字块', () => {
      const rows = pairsOf(t('items')).slice(0, ROW02.length)
      const ink = pcol(o, 'blockInk', '色块字色', '#FFFFFF')
      rows.forEach(([a, b], i) => {
        const y0 = B.y(ROW02[i])
        const h = B.d(120)
        slideIn(g, ap(o, 0.1 + i * 0.13, 0.5), -B.d(36), () => {
          card(g, B.x(18), y0, B.x(252) - B.x(18), h, B.k(14), navyLook(o, B), 1)
          // 数字和字中间一道淡白竖线（两头淡出）
          rule(g, B.x(95), y0 + B.d(14), B.x(95), y0 + h - B.d(14), 'rgba(255,255,255,0.2)', B.k(2.2), 1, true)
          line(g, String(i + 1).padStart(2, '0'), B.x(58), y0 + h / 2 + B.d(2), NUM(B.k(46), ink, 700, { align: 'center' }))
          const x = B.x(106)
          const mw = B.x(244) - x
          line(g, a, x, y0 + B.d(41), HEI(B.k(26), ink, 800, { align: 'left', maxW: mw }))
          if (b) line(g, b, x, y0 + B.d(84), HEI(B.k(26), ink, 800, { align: 'left', maxW: mw }))
        })
      })
    })
    mod(o, 'strip', '底栏', () => strip(o, g, B, t('strip'), 18, 485, 580, 641, 24, false, ap(o, 0.5, 0.5)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 03 左侧软圆形人像 + 右侧物料 + 关键词瀑布（c03，500 × 684，说明两行到 y 103）
// 左上圆人像、右上「产品质感」+ 一张产品图；中间「核心成分」+ 三颗白圆（蓝圆白图标 + 成分名）；
// 下面「关键词」+ 三颗蓝胶囊用藏青箭头串起来
// ═══════════════════════════════════════════════════════════════════
const DISC03 = [102, 250, 397]

talk({
  id: 'p33-jar-chain',
  name: '软圆人像·右侧物料·关键词瀑布',
  board: {
    y0: 106,
    W: 500,
    H: 578,
    gy: [
      [106, 1],
      [338, 0.3],
      [520, 0.25],
      [684, 0.8]
    ]
  },
  texts: [
    ['h1', '物料标题', '产品质感'],
    ['h2', '成分标题', '核心成分'],
    ['items', '成分（/ 分隔）', '玻尿酸/积雪草/泛醇'],
    ['h3', '关键词标题', '关键词'],
    ['kw', '关键词（/ 分隔，箭头串起来）', '保湿/修护/舒缓']
  ],
  rounds: [['roundSub', '素材圆角', 2.4]],
  cells: [bcircle(140, 243, 238, face()), bc(292, 182, 142, 130, { roundKey: 'roundSub' })],
  under: (o, B, g) => {
    bg(o, B, [[140, 243, 230, 0.6]])
    slot(o, g, 1, false, 'jar')
    lift(o, B)
    cellFill(o, 0, SKY[0], SKY[1])
  },
  over: (o, t, g, B) => {
    mod(o, 'h1', '物料标题', () => head(o, g, B, t('h1'), 352, 152, 26, 'center', ap(o, 0.1, 0.5), 200))
    mod(o, 'h2', '成分标题', () => head(o, g, B, t('h2'), 352, 355, 26, 'center', ap(o, 0.2, 0.5), 200))
    mod(o, 'items', '成分圆', () => {
      const items = listOf(t('items')).slice(0, DISC03.length)
      const icons: Glyph[] = ['shieldOk', 'jar', 'sprout']
      const ink = pcol(o, 'ink2', '成分字色', INK)
      const fill = pcol(o, 'discCol', '白圆颜色', '#FFFFFF')
      items.forEach((s, i) => {
        const [x, y] = B.p(DISC03[i], 450)
        pop(g, ap(o, 0.25 + i * 0.1, 0.5), x, y, () => {
          disc(g, x, y, B.d(61), fill)
          iconDisc(g, icons[i], x, y - B.d(22), B.k(20), DISC)
          line(g, s, x, y + B.d(33), HEI(B.k(24.5), ink, 800, { align: 'center', maxW: B.d(108) }))
        })
      })
    })
    mod(o, 'h3', '关键词标题', () => head(o, g, B, t('h3'), 35, 553, 24, 'left', ap(o, 0.4, 0.5), 200))
    mod(o, 'kw', '关键词串', () => {
      const kw = listOf(t('kw')).slice(0, 4)
      const n = kw.length
      if (!n) return
      // 胶囊等宽排满 32..468，中间留出箭头的位置
      const x0 = B.x(32)
      const x1 = B.x(468)
      const gap = B.d(56)
      const w = (x1 - x0 - gap * (n - 1)) / n
      const y = B.y(612.5)
      const fill = pcol(o, 'pillCol', '胶囊颜色', BLUE)
      const arrowCol = pcol(o, 'arrowCol', '箭头颜色', NAVY)
      const look: CardLook = { fill, sheen: 0.12, shadow: 'rgba(30,80,170,0.3)', blur: B.k(10), oy: B.k(3) }
      kw.forEach((s, i) => {
        const k = ap(o, 0.45 + i * 0.12, 0.45)
        const x = x0 + i * (w + gap)
        pop(g, k, x + w / 2, y, () => kwPill(g, s, x + w / 2, y, { size: B.k(26), h: B.k(53), w: w / g.u, ink: '#FFFFFF', weight: 800, look, align: 'center' }))
        const ka = clamp((k - 0.5) * 2, 0, 1)
        if (i < n - 1 && ka > 0) arrow(g, x + w + gap * 0.2, x + w + gap * (0.2 + 0.6 * ka), y, arrowCol, Math.max(1, B.d(3.2)))
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 04 居中圆角人像 + 四侧关键词徽章（c04，494 × 684，说明到 y 72）
// 中间圆角方人像，一圈蓝虚线圆串起上下左右四颗白徽章（蓝描边 + 线稿图标 + 字），最下面一条藏青通栏胶囊
// ═══════════════════════════════════════════════════════════════════
const BADGE04: Array<[number, number, Glyph]> = [
  [247, 153, 'drop'],
  [77, 325, 'shieldOk'],
  [418, 325, 'leaf'],
  [247, 502, 'sparkles']
]

talk({
  id: 'p33-badge-ring',
  name: '居中圆角人像·四侧关键词徽章',
  board: {
    y0: 76,
    W: 494,
    H: 608,
    gy: [
      [76, 1],
      [585, 0.2],
      [684, 0.8]
    ],
    // 横屏 / 方屏：横向拉开到 1.6 倍（左右两颗徽章往两边走，虚线圆跟着变扁宽椭圆，底栏跟着变宽，人像不变）
    wide: { fx: 1.6 }
  },
  texts: [
    ['kw', '徽章（/ 分隔：上 / 左 / 右 / 下）', '深层补水/修护屏障/温和低敏/提亮肤色'],
    ['strip', '底栏', '由内到外 · 水润修护 · 焕亮肌肤']
  ],
  rounds: [['roundMain', '人像圆角', 6]],
  cells: [bc(152, 221, 193, 219, face({ roundKey: 'roundMain' }))],
  under: (o, B, g) => {
    bg(o, B, [[247, 327, 260, 0.6]])
    mod(o, 'ring', '虚线圆', () =>
      ringAt(g, B, 247, 327, 175, pcol(o, 'ringCol', '虚线颜色', '#5B7DBA'), B.k(2.4), B.k(9), B.k(8), o.thumb ? 0 : o.t * 0.08, ap(o, 0, 0.8))
    )
    lift(o, B)
    cellFill(o, 0, SKY[0], SKY[1])
  },
  over: (o, t, g, B) => {
    mod(o, 'kw', '关键词徽章', () => {
      const kw = listOf(t('kw')).slice(0, BADGE04.length)
      const ink = pcol(o, 'ink', '字色', INK)
      const ring = pcol(o, 'badgeRing', '徽章描边', RINGC)
      const icoCol = pcol(o, 'icoCol', '图标颜色', ICO)
      const fill = pcol(o, 'badgeCol', '徽章颜色', '#FFFFFF')
      kw.forEach((s, i) => {
        const [bx, by, icon] = BADGE04[i]
        const [x, y0] = B.p(bx, by)
        const y = y0 + bob(o, 3.8 + i * 0.3, i * 0.27, B.d(3))
        pop(g, ap(o, 0.15 + i * 0.1, 0.5), x, y, () => {
          disc(g, x, y, B.d(69), fill, ring, B.d(3))
          glyph(g, icon, x, y - B.d(26), B.k(23), icoCol, { lw: B.k(3.2) })
          line(g, s, x, y + B.d(28), HEI(B.k(24.5), ink, 800, { align: 'center', maxW: B.d(122) }))
        })
      })
    })
    mod(o, 'strip', '底栏', () => strip(o, g, B, t('strip'), 22, 468, 596, 655, 25, true, ap(o, 0.5, 0.5)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 05 圆形人像靠下 + 上方通栏物料 + 关键词条（c05，503 × 684，说明两行到 y 100）
// 上面一块淡蓝白面板：「产品&成分展示」+ 四项（两张产品图 + 两颗白圆图标）+ 成分名；中间圆人像；最下面一条淡蓝关键词胶囊
// ═══════════════════════════════════════════════════════════════════
const ITEM05 = [85, 210, 322, 428]
/** 成分名最宽（参考像素）：第二项夹在两张图中间最窄，「积雪草提取物」按字数对半折成「积雪草 / 提取物」 */
const ITEM05W = [124, 96, 120, 120]

talk({
  id: 'p33-shelf-top',
  name: '上方通栏物料·圆人像靠下',
  board: {
    y0: 104,
    W: 503,
    H: 580,
    gy: [
      [104, 1],
      [401, 0.3],
      [596, 0.2],
      [684, 0.8]
    ],
    // 横屏 / 方屏：横向拉开到 1.6 倍（物料面板、底栏跟着变宽，四项物料在面板里跟着散开，人像不变）
    wide: { fx: 1.6 }
  },
  texts: [
    ['title', '面板标题', '产品&成分展示'],
    ['items', '四项名称（/ 分隔）', '透明质酸钠/积雪草提取物/维生素B5/神经酰胺'],
    ['strip', '底栏', '关键词：保湿 + 修护 + 舒缓 + 敏感肌可用']
  ],
  rounds: [['roundSub', '素材圆角', 2]],
  cells: [bcircle(248, 492, 225, face()), bc(40, 212, 90, 92, { roundKey: 'roundSub' }), bc(180, 188, 62, 124, { roundKey: 'roundSub' })],
  under: (o, B, g) => {
    bg(o, B, [[248, 492, 240, 0.6]])
    // 面板跟底色几乎一样（参考 #F1F6FE 对 #F8FBFF），靠落影和白边分出来：落影比别的白卡稍浓一点
    mod(o, 'panel', '物料面板', () => card(g, B.x(18), B.y(122), B.x(488) - B.x(18), B.d(276), B.k(20), whiteLook(o, B, 'panelCol', '面板颜色', PANEL, 0.16), ap(o, 0, 0.5)))
    slot(o, g, 1, false, 'jar')
    slot(o, g, 2, false, 'bottle')
    lift(o, B)
    cellFill(o, 0, SKY[0], SKY[1])
  },
  over: (o, t, g, B) => {
    mod(o, 'title', '面板标题', () => head(o, g, B, t('title'), 251, 156, 28, 'center', ap(o, 0.1, 0.5), 420))
    mod(o, 'icons', '成分图标', () => {
      const icons: Glyph[] = ['flower', 'leaf']
      const col = pcol(o, 'icoCol', '图标颜色', ICO)
      icons.forEach((ic, i) => {
        const [x, y] = B.p(ITEM05[i + 2], 258)
        pop(g, ap(o, 0.25 + i * 0.1, 0.5), x, y, () => {
          disc(g, x, y, B.d(42), '#FFFFFF')
          glyph(g, ic, x, y, B.k(20), col, { lw: B.k(3) })
        })
      })
    })
    mod(o, 'items', '成分名', () => {
      const items = listOf(t('items')).slice(0, ITEM05.length)
      const ink = pcol(o, 'ink2', '成分字色', INK)
      items.forEach((s, i) => {
        const T = HEI(B.k(21.5), ink, 700, { align: 'center' })
        const rows = rowsFit(g, s, T, B.d(ITEM05W[i]), 2)
        rise(g, ap(o, 0.3 + i * 0.08, 0.5), B.d(14), () => rows.forEach((r, j) => line(g, r, B.x(ITEM05[i]), B.y(331) + j * B.d(31), { ...T, maxW: B.d(ITEM05W[i] + 8) })))
      })
    })
    mod(o, 'strip', '底栏', () => strip(o, g, B, t('strip'), 18, 488, 600, 660, 24, false, ap(o, 0.5, 0.5)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 06 软圆角人像右上 + 左下物料区（c06，502 × 684，说明到 y 72）
// 右上圆角人像、左边大标题；中间两张对比图（使用前 / 使用后）+ 说明；下面「质地展示」+ 三颗质地色圆 + 说明
// ═══════════════════════════════════════════════════════════════════
const TEX06 = [98, 233, 368]

talk({
  id: 'p33-before-after',
  name: '软圆角人像右上·使用前后·质地展示',
  board: {
    y0: 76,
    W: 502,
    H: 608,
    gy: [
      [76, 1],
      [278, 0.3],
      [497, 0.25],
      [684, 0.8]
    ]
  },
  texts: [
    ['title', '标题', '使用效果展示'],
    ['labels', '对比图说明（/ 分隔）', '使用前/使用后'],
    ['h2', '质地标题', '质地展示'],
    ['tex', '质地说明（/ 分隔）', '清爽水润/乳霜细腻/精华轻薄']
  ],
  rounds: [
    ['roundMain', '人像圆角', 5.6],
    ['roundSub', '素材圆角', 4]
  ],
  cells: [
    bc(258, 88, 230, 184, face({ roundKey: 'roundMain' })),
    bc(38, 283, 180, 169, { roundKey: 'roundSub' }),
    bc(244, 283, 180, 169, { roundKey: 'roundSub' })
  ],
  under: (o, B, g) => {
    bg(o, B, [[373, 180, 220, 0.6]])
    slot(o, g, 1, false, 'user')
    slot(o, g, 2, false, 'user')
    lift(o, B)
    cellFill(o, 0, SKY[0], SKY[1])
  },
  over: (o, t, g, B) => {
    mod(o, 'title', '标题', () => head(o, g, B, t('title'), 38, 166, 28, 'left', ap(o, 0.1, 0.5), 210))
    mod(o, 'labels', '对比图说明', () => {
      const ls = listOf(t('labels')).slice(0, 2)
      const ink = pcol(o, 'ink2', '说明字色', INK)
      ls.forEach((s, i) => {
        const q = o.cells[i + 1]
        if (!q) return
        rise(g, ap(o, 0.25 + i * 0.1, 0.5), B.d(14), () => line(g, s, q.x + q.w / 2, q.y + q.h + B.d(21), HEI(B.k(22), ink, 700, { align: 'center', maxW: q.w })))
      })
    })
    mod(o, 'h2', '质地标题', () => head(o, g, B, t('h2'), 38, 524, 28, 'left', ap(o, 0.35, 0.5), 210))
    mod(o, 'tex', '质地色圆', () => {
      const ls = listOf(t('tex')).slice(0, TEX06.length)
      const cols = [pcol(o, 'tex1', '质地色 1', '#E8E0D6'), pcol(o, 'tex2', '质地色 2', '#A8BCD0'), pcol(o, 'tex3', '质地色 3', '#5F676F')]
      const ink = pcol(o, 'ink2', '说明字色', INK)
      ls.forEach((s, i) => {
        const [x, y] = B.p(TEX06[i], 590)
        pop(g, ap(o, 0.4 + i * 0.1, 0.5), x, y, () => {
          swatch(g, x, y, B.d(43), cols[i])
          line(g, s, x, y + B.d(65), HEI(B.k(22), ink, 700, { align: 'center', maxW: B.d(130) }))
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 07 圆形人像居中 + 环绕物料图标（c07，493 × 648，说明到 y 72）
// 中间圆人像，外面两道蓝虚线圆（一正一反慢慢转），四角四颗白圆（上色图标 / 产品图 + 字），几颗玻璃泡泡漂着，
// 最下面一条淡蓝通栏胶囊
// ═══════════════════════════════════════════════════════════════════
/** 四颗白圆：圆心、半径（参考像素）、上色图标（左下那颗没图标，上沿立着产品图） */
const ORB07: Array<{ x: number; y: number; r: number; icon?: Tint }> = [
  { x: 80, y: 169, r: 64, icon: 'drop' },
  { x: 414, y: 181, r: 64, icon: 'leaf' },
  { x: 81, y: 428, r: 68 },
  { x: 409, y: 418, r: 64, icon: 'heart' }
]
/** 上色图标：外形高 = 半径倍数、外形中心偏离圆心（半径倍数）、渐变两色 */
const TINT07: Record<Tint, { m: number; off: number; cols: [string, string] }> = {
  drop: { m: 2.1, off: 0.05, cols: ['#DDEBFC', '#8DB6EA'] },
  leaf: { m: 1.7, off: -0.05, cols: ['#5A97DA', '#2361AE'] },
  heart: { m: 1.41, off: 0.145, cols: ['#A6C8F0', '#5A8ED6'] }
}
/** 玻璃泡泡：中心、半径（参考像素） */
const BUB07: Array<[number, number, number]> = [
  [334, 131, 24],
  [283, 440, 25],
  [42, 290, 12],
  [452, 308, 9]
]

talk({
  id: 'p33-orbit-icons',
  name: '圆人像居中·环绕物料图标',
  board: {
    y0: 76,
    W: 493,
    H: 572,
    gy: [
      [76, 1],
      [532, 0.2],
      [648, 0.8]
    ],
    // 横屏 / 方屏：横向拉开到 1.6 倍（四颗白圆、玻璃泡泡往两边走，两道虚线圆跟着变扁宽椭圆，底栏跟着变宽，人像不变）
    wide: { fx: 1.6 }
  },
  texts: [
    ['kw', '四颗圆（/ 分隔，空格换行：左上 / 右上 / 左下 / 右下）', '保湿/植萃 舒缓/核心成分 精华液/敏感肌 可用'],
    ['strip', '底栏', '温和配方 · 多重呵护 · 健康肌肤']
  ],
  rounds: [['roundSub', '素材圆角', 2]],
  // 左下那颗白圆上沿立着一张产品图（素材格）
  cells: [bcircle(244, 271, 222, face()), bc(52, 304, 60, 94, { roundKey: 'roundSub' })],
  under: (o, B, g) => {
    bg(o, B, [[245, 290, 300, 0.6]])
    mod(o, 'orbits', '虚线圆', () => {
      const k = ap(o, 0, 0.8)
      const col = pcol(o, 'ringCol', '虚线颜色', '#7FA2DA')
      const rot = o.thumb ? 0 : o.t * 0.06
      ringAt(g, B, 245, 290, 187, col, B.k(2.4), B.k(9), B.k(8), rot, k)
      ringAt(g, B, 245, 290, 150, col, B.k(2.2), B.k(8), B.k(8), -rot, k)
    })
    mod(o, 'discs', '白圆', () => {
      const fill = pcol(o, 'discCol', '白圆颜色', 'rgba(255,255,255,0.92)')
      ORB07.forEach((p, i) => {
        const [x, y] = B.p(p.x, p.y)
        pop(g, ap(o, 0.1 + i * 0.08, 0.5), x, y, () => disc(g, x, y, B.d(p.r), fill, 'rgba(190,210,240,0.9)', B.d(1.6)))
      })
    })
    slot(o, g, 1, false, 'bottle')
    lift(o, B)
    cellFill(o, 0, SKY[0], SKY[1])
  },
  over: (o, t, g, B) => {
    mod(o, 'kw', '圆里文字', () => {
      const raw = listOf(t('kw'))
      const ink = pcol(o, 'ink', '字色', INK)
      const edge = pcol(o, 'icoCol', '图标描边', '#2B5FA9')
      const T = HEI(B.k(24), ink, 800, { align: 'center', maxW: B.d(112) })
      ORB07.forEach((p, i) => {
        const rows = (raw[i] ?? '').split(/\s+/).filter(Boolean).slice(0, 2)
        if (!rows.length && !p.icon) return
        const [x, y] = B.p(p.x, p.y)
        pop(g, ap(o, 0.1 + i * 0.08, 0.5), x, y, () => {
          if (p.icon) {
            // 一行字：图标大（外形高 54，中心在圆心上 16）；两行字：图标小（高 34，中心在圆心上 24）
            const two = rows.length > 1
            const sh = TINT07[p.icon]
            const r = B.d(two ? 34 : 54) / sh.m
            tint(g, p.icon, x, y - B.d(two ? 24 : 16) - sh.off * r, r, sh.cols, edge)
            rows.forEach((s, j) => line(g, s, x, y + B.d(two ? 13 + j * 31 : 36), T))
          } else rows.forEach((s, j) => line(g, s, x, y + B.d((j - (rows.length - 1) / 2) * 33 + 14), T))
        })
      })
    })
    mod(o, 'bubbles', '玻璃泡泡', () => {
      const k = ap(o, 0.3, 0.6)
      if (k <= 0) return
      BUB07.forEach(([bx, by, r], i) => {
        const [x, y0] = B.p(bx, by)
        const y = y0 + bob(o, 3.2 + i * 0.5, i * 0.31, B.d(5))
        pop(g, clamp(k * 1.4 - i * 0.12, 0, 1), x, y, () => bubble(g, x, y, B.d(r)))
      })
    })
    mod(o, 'strip', '底栏', () => strip(o, g, B, t('strip'), 20, 473, 550, 614, 24, false, ap(o, 0.5, 0.5)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 08 圆人像置底 + 顶部关键词云（c08，490 × 648，说明到 y 72）
// 顶上一行粗标题，下面三排错落的关键词胶囊（淡蓝底深字 / 亮蓝底白字），圆人像在下面，第三排两颗夹在人像两边；
// 最下面一条藏青通栏胶囊
// ═══════════════════════════════════════════════════════════════════
/** 九颗胶囊：中心（参考像素）、亮蓝 */
const CLOUD08: Array<[number, number, boolean]> = [
  [87, 174, false],
  [212, 183, true],
  [360, 175, true],
  [70, 263, false],
  [177, 258, false],
  [293, 255, true],
  [409, 252, false],
  [71, 348, false],
  [414, 335, true]
]

talk({
  id: 'p33-word-cloud',
  name: '顶部关键词云·圆人像置底',
  board: {
    y0: 76,
    W: 490,
    H: 572,
    gy: [
      [76, 1],
      [138, 0.15],
      [552, 0.2],
      [648, 0.8]
    ],
    // 横屏 / 方屏：横向拉开到 1.5 倍（关键词云往两边散开，第三排两颗跟着离人像远一点，底栏跟着变宽，人像不变）
    wide: { fx: 1.5 }
  },
  texts: [
    ['title', '标题', '今天聊的关键词'],
    ['kw', '关键词（/ 分隔，三排从左到右）', '保湿/修护/敏感肌/屏障/水润/舒缓/成分温和/弹嫩/提亮'],
    ['strip', '底栏', '干货满满 · 收藏起来慢慢用']
  ],
  cells: [bcircle(250, 425, 245, face())],
  under: (o, B) => {
    bg(o, B, [[250, 425, 260, 0.6]])
    lift(o, B)
    cellFill(o, 0, SKY[0], SKY[1])
  },
  over: (o, t, g, B) => {
    mod(o, 'title', '标题', () => head(o, g, B, t('title'), 245, 112, 28, 'center', ap(o, 0.05, 0.5), 400))
    mod(o, 'kw', '关键词云', () => {
      const kw = listOf(t('kw')).slice(0, CLOUD08.length)
      const ink = pcol(o, 'ink2', '淡胶囊字色', INK)
      // 淡胶囊参考取色 #CEE1F6（比底栏那种淡蓝深一点，浅色底上才看得出来）
      const paleCol = pcol(o, 'paleCol', '淡胶囊颜色', '#CEE1F6')
      const blueCol = pcol(o, 'blueCol', '亮胶囊颜色', BLUE2)
      const paleLook: CardLook = { fill: paleCol, sheen: 0.1, edge: 'rgba(255,255,255,0.7)', edgeW: B.k(1.2), shadow: 'rgba(40,80,150,0.14)', blur: B.k(10), oy: B.k(3) }
      const blueLook: CardLook = { fill: blueCol, sheen: 0.14, shadow: 'rgba(40,100,200,0.3)', blur: B.k(10), oy: B.k(3) }
      kw.forEach((s, i) => {
        const [px, py, blue] = CLOUD08[i]
        const [x, y0] = B.p(px, py)
        const y = y0 + bob(o, 3.4 + (i % 4) * 0.35, i * 0.23, B.d(3))
        const pl = { size: B.k(25), h: B.k(56), ink: blue ? '#FFFFFF' : ink, weight: blue ? 800 : 700, look: blue ? blueLook : paleLook, align: 'center' as const }
        // 两三个字左右各留 22；字多的胶囊收窄留白，整颗不超过 130（参考「成分温和」那颗）
        const tw = pillSize(g, s, { ...pl, padX: 0 }).w
        const padX = clamp((B.d(130) - tw) / 2 / g.u, B.k(13), B.k(22))
        pop(g, ap(o, 0.12 + i * 0.05, 0.45), x, y, () => kwPill(g, s, x, y, { ...pl, padX }))
      })
    })
    mod(o, 'strip', '底栏', () => strip(o, g, B, t('strip'), 29, 458, 558, 620, 25, true, ap(o, 0.5, 0.5)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 09 软圆形人像 + 左右分层物料面板（c09，503 × 690）
// 参考图里没有人像（标题写着「软圆形人像」）：顶上补一个软圆形人像，两块淡蓝白面板压短一点排在下面 ——
// 左「精选物料」三行（名字 + 产品图，细线隔开），右「关键词」五颗淡蓝胶囊
// ═══════════════════════════════════════════════════════════════════
const ROW09 = [399, 507, 615]
const KW09 = [372, 439, 506, 573, 640]

talk({
  id: 'p33-two-panels',
  name: '软圆人像·左右分层物料面板',
  board: {
    y0: 76,
    W: 503,
    H: 614,
    gy: [
      [76, 1],
      [277, 0.3],
      [690, 0.8]
    ]
  },
  texts: [
    ['h1', '左面板标题', '精选物料'],
    ['items', '物料名（/ 分隔）', '保湿精华水/修护霜/舒缓面膜'],
    ['h2', '右面板标题', '关键词'],
    ['kw', '关键词（/ 分隔）', '深层补水/屏障修护/温和低敏/提亮肤色/长效保湿']
  ],
  rounds: [['roundSub', '素材圆角', 2]],
  cells: [bcircle(251, 178, 182, face()), ...ROW09.map((y) => bc(148, y - 46, 76, 92, { roundKey: 'roundSub' }))],
  under: (o, B, g) => {
    bg(o, B, [[251, 178, 220, 0.7]])
    mod(o, 'panels', '面板', () => {
      const k = ap(o, 0, 0.5)
      const look = whiteLook(o, B, 'panelCol', '面板颜色', PANEL, 0.1)
      card(g, B.x(18), B.y(286), B.x(246) - B.x(18), B.d(390), B.k(20), look, k)
      card(g, B.x(257), B.y(286), B.x(486) - B.x(257), B.d(390), B.k(20), look, k)
      // 左面板三行之间的细线
      for (const y of [453, 561]) rule(g, B.x(34), B.y(y), B.x(230), B.y(y), 'rgba(170,190,220,0.6)', B.k(1.4), k)
    })
    const icons: Glyph[] = ['bottle', 'jar', 'bag']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
    lift(o, B)
    cellFill(o, 0, SKY[0], SKY[1])
  },
  over: (o, t, g, B) => {
    mod(o, 'h1', '左面板标题', () => head(o, g, B, t('h1'), 132, 320, 26, 'center', ap(o, 0.1, 0.5), 200))
    mod(o, 'h2', '右面板标题', () => head(o, g, B, t('h2'), 371.5, 320, 26, 'center', ap(o, 0.15, 0.5), 200))
    mod(o, 'items', '物料名', () => {
      const items = listOf(t('items')).slice(0, ROW09.length)
      const ink = pcol(o, 'ink2', '物料字色', INK)
      items.forEach((s, i) =>
        slideIn(g, ap(o, 0.2 + i * 0.1, 0.5), -B.d(20), () => line(g, s, B.x(34), B.y(ROW09[i]) - B.d(16), HEI(B.k(21), ink, 700, { align: 'left', maxW: B.d(110) })))
      )
    })
    mod(o, 'kw', '关键词胶囊', () => {
      const kw = listOf(t('kw')).slice(0, KW09.length)
      const ink = pcol(o, 'ink3', '胶囊字色', INK)
      const look: CardLook = {
        fill: pcol(o, 'pillCol', '胶囊颜色', '#CFE2F8'),
        sheen: 0.2,
        edge: 'rgba(255,255,255,0.85)',
        edgeW: B.k(1.2),
        shadow: 'rgba(40,80,150,0.12)',
        blur: B.k(8),
        oy: B.k(2)
      }
      kw.forEach((s, i) => {
        const [x, y] = B.p(371.5, KW09[i])
        pop(g, ap(o, 0.25 + i * 0.07, 0.45), x, y, () => kwPill(g, s, x, y, { size: B.k(24), h: B.k(52), w: B.k(172), ink, weight: 700, look, align: 'center' }))
      })
    })
  }
})
