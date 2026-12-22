/**
 * 排版 · 口播出镜 P34（「排版参考1/排版/SqV6N.jpg」：9 款深蓝 / 浅蓝产品展示口播模板，口罩模特）。
 * 编号说明在每格外面（图集自己的标注，裁切框里没有，不用切）；每格那道圆角细框是图集的格子，不画。
 *
 * 版面：每格放大 2 倍（_tmp_pb/p34/cNN.png，504 宽），量法见 talkKit.ts。深蓝款（01 / 02 / 04 / 07 / 09）铺藏青底，
 * 浅色款（03 / 05 / 06）铺灰蓝 / 近白底；9:16 下多出来的高大半放在上下，分区之间各插一点；横屏 / 方屏卡片居中，两边接着铺底。
 * 人物格 = 口播主画面（role face 按人脸取景，ring false 框自己画；竖长人像条不加 face）；素材格 = 上层轨道。
 * 01 / 06 参考图里是抠像人物：人物格不垫底色，抠好的透明人像直接站在底上（01 拱门形、06 上两角圆的方框贴底）。
 * 08 参考图是抠像人物铺满整格 → 整屏口播（host()），左边压一层浅蓝柔光，斜向标签浮在上面。
 */
import { TAU, clamp, rgba } from '../stickerPack/kit'
import { line } from './els'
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
  bob,
  card,
  cellFill,
  cellPath,
  glyph,
  host,
  lightBg,
  listOf,
  mod,
  navyBg,
  orbit,
  pairsOf,
  pcol,
  pnum,
  pop,
  rise,
  rule,
  slideIn,
  slot,
  talk
} from './talkKit'

/** 藏青底（参考取色：上 #183659 → 下 #0A2446）、柔光 */
const BG1 = '#19375D'
const BG2 = '#0B2547'
const GLOW = '#2F5D99'
/** 浅色底：灰蓝（03 / 06 参考 #D3DDEB）、近白（05） */
const GRAY: [string, string] = ['#D9E2EF', '#CFDAEA']
const PALE: [string, string] = ['#FBFCFE', '#ECF1F8']
/** 白卡（01 微微发蓝 #ECF0FA；其余 #F7F9FC） */
const CARD = '#F7F9FC'
const CARD01 = '#ECF0FA'
/** 字：标题近黑 / 说明深灰；藏青（05 标题 / 编号）、图标深蓝 */
const INK = '#121A2B'
const TXT = '#2B3445'
const NAVY = '#173C8A'
const ICO = '#1D4B9B'
/** 人像后面那块浅灰蓝（参考人像底色 #D3DAE6；抠好的透明人像时露出来） */
const SKY: [string, string] = ['#DDE4EE', '#C7D2E2']

const face = (x: Partial<RefCell> = {}): Partial<RefCell> => ({ role: 'face', ring: false, anim: 'none', ...x })

function bg(o: O, B: BM, glows: Array<[number, number, number, number]> = []): void {
  navyBg(o, B, glows, BG1, BG2, GLOW)
}

function paleBg(o: O, B: BM, cols: [string, string], glows: Array<[number, number, number, number]> = []): void {
  lightBg(o, B, glows, cols[0], cols[1])
}

/** 白卡：dark = 放在藏青底上（落影深）；否则浅色底上（淡蓝落影） */
function whiteLook(o: O, B: BM, dark: boolean, fill = CARD, key = 'cardCol', label = '卡片颜色'): CardLook {
  return {
    fill: pcol(o, key, label, fill),
    sheen: 0,
    edge: 'rgba(255,255,255,0.95)',
    edgeW: B.k(1.5),
    shadow: dark ? 'rgba(0,8,30,0.4)' : 'rgba(40,80,150,0.14)',
    blur: B.k(16),
    oy: B.k(4)
  }
}

/** 人像底下一层淡落影（浅色底上把人像托起来一点；cellFill 之前画，格子里面被人像盖住） */
function lift(o: O, B: BM, i = 0, a = 0.16): void {
  if (!o.cells[i]) return
  const c = o.c
  c.save()
  c.shadowColor = `rgba(40,80,150,${a})`
  c.shadowBlur = B.d(22)
  c.shadowOffsetY = B.d(6)
  c.beginPath()
  cellPath(o, i)
  c.fillStyle = SKY[0]
  c.fill()
  c.restore()
}

/** 四角闪光（01 那几颗白星）：中心 x, y、半径 r（像素）、透明度 a */
function sparkle(g: G, x: number, y: number, r: number, col: string, a: number): void {
  if (a <= 0 || r <= 0) return
  const c = g.c
  c.save()
  c.globalAlpha *= a
  c.shadowColor = 'rgba(160,200,255,0.9)'
  c.shadowBlur = r * 1.4
  c.beginPath()
  c.moveTo(x, y - r)
  c.quadraticCurveTo(x + r * 0.13, y - r * 0.13, x + r, y)
  c.quadraticCurveTo(x + r * 0.13, y + r * 0.13, x, y + r)
  c.quadraticCurveTo(x - r * 0.13, y + r * 0.13, x - r, y)
  c.quadraticCurveTo(x - r * 0.13, y - r * 0.13, x, y - r)
  c.closePath()
  c.fillStyle = col
  c.fill()
  c.restore()
}

/** 藏青编号圆（05）：实心圆 + 白色窄体数字（像素） */
function numBadge(g: G, s: string, x: number, y: number, r: number, col: string): void {
  const c = g.c
  c.save()
  c.beginPath()
  c.arc(x, y, r, 0, TAU)
  c.fillStyle = col
  c.fill()
  c.restore()
  line(g, s, x, y + r * 0.05, NUM((r * 1.05) / g.u, '#FFFFFF', 700, { align: 'center', maxW: r * 1.7 }))
}

/** 细波纹线（06 底下左右两团）：从参考 y = ry 起 n 道细线横穿画面、慢慢流动（中间被人物挡住，只露出左右两团） */
function lineWaves(o: O, B: BM, ry: number, n: number, col: string): void {
  const c = o.c
  const t = o.thumb ? 0 : o.t
  const y0 = B.y(ry)
  const A = B.d(20)
  const N = 40
  c.save()
  c.lineWidth = Math.max(1, B.d(1.4))
  for (let i = 0; i < n; i += 1) {
    c.beginPath()
    for (let j = 0; j <= N; j += 1) {
      const f = j / N
      const y = y0 + B.d(11) * i + Math.sin(f * TAU * 1.15 + i * 0.32 + t * 0.35) * A * (1 - i * 0.05) + Math.sin(f * TAU * 0.5 + 1.3) * A * 0.7
      if (j) c.lineTo(o.w * f, y)
      else c.moveTo(0, y)
    }
    c.strokeStyle = rgba(col, Math.max(0.12, 0.62 - i * 0.06))
    c.stroke()
  }
  c.restore()
}

/** 04 图标补笔（像素中心；r、lw 单位同 glyph）：靶心斜插一支箭（箭尾三角羽跨在外圈上）、灯泡外五道光芒；别的图标不动 */
function accent(g: G, kind: Glyph, x: number, y: number, r: number, col: string, lw: number): void {
  if (kind !== 'target' && kind !== 'bulb') return
  const c = g.c
  const R = r * g.u
  c.save()
  c.translate(x, y)
  c.strokeStyle = col
  c.fillStyle = col
  c.lineWidth = lw * g.u
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.beginPath()
  if (kind === 'target') {
    c.moveTo(0, 0)
    c.lineTo(R * 0.61, -R * 0.61)
    c.stroke()
    c.beginPath()
    c.moveTo(R * 0.95, -R * 0.95)
    c.lineTo(R * 0.82, -R * 0.4)
    c.lineTo(R * 0.4, -R * 0.82)
    c.closePath()
    c.fill()
    c.stroke()
  } else {
    // 围着玻璃球（圆心 (0, -0.2R)、半径 0.62R）：正上、左上、右上、正左、正右
    for (const a of [-90, -138, -42, 180, 0]) {
      const t = (a * Math.PI) / 180
      c.moveTo(Math.cos(t) * R * 0.86, -R * 0.2 + Math.sin(t) * R * 0.86)
      c.lineTo(Math.cos(t) * R * 1.08, -R * 0.2 + Math.sin(t) * R * 1.08)
    }
    c.stroke()
  }
  c.restore()
}

// ═══════════════════════════════════════════════════════════════════
// 01 大圆人物中心 + 浮动关键词卡片（c01，504 × 636，深蓝）
// 人物站在一道淡蓝虚线大圆前面（人物格 = 拱门：上半圆 + 直边到底）；四张白卡（蓝色外发光，左图标 + 两行粗字）
// 错落浮在四角，几颗白色四角闪光一闪一闪
// ═══════════════════════════════════════════════════════════════════
/** 四张卡：左上 / 右下角（参考像素）、图标（实心？）、图标圆心离卡左边、字左边离卡左边、图标半径 */
const CARDS01: Array<{ x0: number; y0: number; x1: number; y1: number; icon: Glyph; solid: boolean; ix: number; tx: number; ir: number }> = [
  { x0: 26, y0: 42, x1: 195, y1: 158, icon: 'gem', solid: false, ix: 48, tx: 91, ir: 29 },
  { x0: 330, y0: 98, x1: 490, y1: 213, icon: 'star', solid: true, ix: 45, tx: 82, ir: 25 },
  { x0: 22, y0: 370, x1: 182, y1: 488, icon: 'bolt', solid: true, ix: 44, tx: 83, ir: 27 },
  { x0: 332, y0: 390, x1: 490, y1: 505, icon: 'person', solid: true, ix: 43, tx: 81, ir: 27 }
]
/** 闪光：中心、半径（参考像素） */
const SPARK01: Array<[number, number, number]> = [
  [425, 58, 11],
  [395, 325, 9],
  [52, 540, 9]
]

talk({
  id: 'p34-arch-float',
  name: '拱门人像居中·四角浮动关键词卡',
  board: {
    W: 504,
    H: 636,
    // 9:16：上面一大份，上下两排卡之间一份（拱门跟着拉高），底下一点
    gy: [
      [0, 1],
      [300, 0.6],
      [636, 0.5]
    ]
  },
  texts: [['cards', '四张卡（上行 下行/…：左上 / 右上 / 左下 / 右下）', '品牌 升级/潮流 设计/高效 沟通/用户 体验']],
  // 拱门：上两角半径 = 半宽（顶上正好半圆），直边贴到画面底
  cells: [{ ...bc(70, 100, 370, 536, face(), 'y', 'b'), corners: [185, 185, 0, 0] }],
  under: (o, B, g) => {
    bg(o, B, [
      [255, 300, 300, 0.5],
      [255, 90, 200, 0.25]
    ])
    // 虚线大圆画在人物格下面：拱门里面被人像盖住，只露出头顶和两肩外面那圈（像在人后面）
    mod(o, 'ring', '虚线大圆', () => {
      const [cx, cy] = B.p(255, 295)
      orbit(g, cx, cy, B.d(205), pcol(o, 'ringCol', '虚线颜色', '#7FA6E6'), B.k(2.6), B.k(9), B.k(9), o.thumb ? 0 : o.t * 0.06, ap(o, 0, 0.8))
    })
  },
  over: (o, t, g, B) => {
    mod(o, 'cards', '浮动卡片', () => {
      const rows = pairsOf(t('cards')).slice(0, CARDS01.length)
      const ink = pcol(o, 'ink', '字色', INK)
      const icoCol = pcol(o, 'icoCol', '图标颜色', ICO)
      const look: CardLook = {
        fill: pcol(o, 'cardCol', '卡片颜色', CARD01),
        sheen: 0,
        edge: 'rgba(255,255,255,0.9)',
        edgeW: B.k(1.5),
        shadow: 'rgba(110,165,255,0.6)',
        blur: B.k(22),
        oy: 0
      }
      const amp = B.d(pnum(o, 'float', '漂浮幅度', 5, 0, 20, 1))
      rows.forEach(([a, b], i) => {
        const p = CARDS01[i]
        const X0 = B.x(p.x0)
        const W = B.d(p.x1 - p.x0)
        const H = B.d(p.y1 - p.y0)
        const Y0 = B.y(p.y0) + bob(o, 3.6 + i * 0.4, i * 0.27, amp)
        const cy = Y0 + H / 2
        pop(g, ap(o, 0.15 + i * 0.1, 0.5), X0 + W / 2, cy, () => {
          card(g, X0, Y0, W, H, B.k(14), look, 1)
          glyph(g, p.icon, X0 + B.d(p.ix), cy - B.d(1), B.k(p.ir), icoCol, { fill: p.solid, lw: B.k(3.2) })
          const T = HEI(B.k(27), ink, 800, { align: 'left', maxW: W - B.d(p.tx + 8) })
          line(g, a, X0 + B.d(p.tx), cy - B.d(18), T)
          if (b) line(g, b, X0 + B.d(p.tx), cy + B.d(21), T)
        })
      })
    })
    mod(o, 'sparks', '闪光', () => {
      const k = ap(o, 0.3, 0.6)
      if (k <= 0) return
      const col = pcol(o, 'sparkCol', '闪光颜色', '#FFFFFF')
      SPARK01.forEach(([sx, sy, r], i) => {
        const [x, y] = B.p(sx, sy)
        const tw = 1 + bob(o, 1.8 + i * 0.5, i * 0.33, 0.3)
        sparkle(g, x, y, B.d(r) * tw * clamp(k * 1.5, 0, 1), col, clamp(k * 2, 0, 1) * (0.75 + 0.25 * tw))
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 02 圆角矩形人物左侧 + 右侧竖向素材堆叠（c02，504 × 636，深蓝）
// 左边竖长圆角人像，右边三张白卡（左边一张素材图 + 粗标题 + 一行说明）
// ═══════════════════════════════════════════════════════════════════
const ROW02 = [52, 230, 408]

talk({
  id: 'p34-side-stack',
  name: '左侧竖长人像·右侧三张素材卡',
  board: {
    W: 504,
    H: 636,
    gy: [
      [0, 1],
      [221, 0.35],
      [399, 0.35],
      [636, 0.8]
    ]
  },
  texts: [['cards', '三张卡（标题 说明/…）', '灵感板 2024春夏色彩趋势/材质参考 天然棉麻质感/数据支持 用户调研报告摘要']],
  rounds: [
    ['roundMain', '人像圆角', 3.2],
    ['roundSub', '素材圆角', 2]
  ],
  // 竖长人像条跟着 9:16 拉高，不按人脸推近（第 0 格按顺序配最下层轨道）；三张素材图各在白卡左边
  cells: [bc(22, 48, 200, 525, { anim: 'none', roundKey: 'roundMain' }, 'y', undefined, 0.75), ...ROW02.map((y) => bc(247, y + 22, 86, 116, { roundKey: 'roundSub' }))],
  under: (o, B, g) => {
    bg(o, B, [
      [120, 300, 260, 0.35],
      [380, 320, 260, 0.25]
    ])
    mod(o, 'cards', '白卡', () => {
      const look = whiteLook(o, B, true)
      ROW02.forEach((y, i) => card(g, B.x(235), B.y(y), B.x(488) - B.x(235), B.d(160), B.k(12), look, ap(o, 0.1 + i * 0.1, 0.5)))
    })
    const icons: Glyph[] = ['image', 'shirt', 'chart']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
    cellFill(o, 0, SKY[0], SKY[1])
  },
  over: (o, t, g, B) => {
    mod(o, 'text', '卡片文字', () => {
      const rows = pairsOf(t('cards')).slice(0, ROW02.length)
      const ink = pcol(o, 'ink', '标题字色', INK)
      const sub = pcol(o, 'ink2', '说明字色', TXT)
      const x = B.x(347)
      const mw = B.x(482) - x
      rows.forEach(([a, b], i) => {
        const y0 = B.y(ROW02[i])
        slideIn(g, ap(o, 0.2 + i * 0.1, 0.5), B.d(30), () => {
          line(g, a, x, y0 + B.d(56), HEI(B.k(23.5), ink, 800, { align: 'left', maxW: mw }))
          if (b) line(g, b, x, y0 + B.d(100), HEI(B.k(17), sub, 600, { align: 'left', maxW: mw }))
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 03 柔和方形人物上置 + 底部三素材卡片（c03，504 × 636，浅色）
// 人像铺满上半（贴顶、两边到格边），下面灰蓝底上三张白卡（藏青线稿图标 + 粗标题 + 说明）
// ═══════════════════════════════════════════════════════════════════
const CARD03: Array<[number, number]> = [
  [22, 165],
  [178, 320],
  [333, 482]
]

talk({
  id: 'p34-top-cards',
  name: '人像通栏置顶·底部三张图标卡',
  board: {
    W: 504,
    H: 636,
    // 9:16：多出来的高几乎都插在人像中间（人像跟着拉高），卡片底下留一点
    gy: [
      [190, 1],
      [636, 0.12]
    ]
  },
  texts: [['cards', '三张卡（标题 说明/…）', '产品实拍 多角度展示/细节特写 工艺与质感/场景应用 生活方式场景']],
  rounds: [['roundMain', '人像圆角', 0]],
  cells: [bc(0, 0, 504, 384, face({ roundKey: 'roundMain' }), 'y', 't')],
  under: (o, B) => {
    paleBg(o, B, GRAY, [[252, 500, 260, 0.35]])
    lift(o, B, 0, 0.12)
    cellFill(o, 0, SKY[0], SKY[1])
  },
  over: (o, t, g, B) => {
    mod(o, 'cards', '图标卡', () => {
      const rows = pairsOf(t('cards')).slice(0, CARD03.length)
      const icons: Glyph[] = ['camera', 'search', 'image']
      const ink = pcol(o, 'ink', '标题字色', INK)
      const sub = pcol(o, 'ink2', '说明字色', TXT)
      const icoCol = pcol(o, 'icoCol', '图标颜色', ICO)
      const look = whiteLook(o, B, false)
      rows.forEach(([a, b], i) => {
        const [x0, x1] = CARD03[i]
        const X0 = B.x(x0)
        const W = B.d(x1 - x0)
        const Y0 = B.y(400)
        const cx = X0 + W / 2
        rise(g, ap(o, 0.15 + i * 0.1, 0.5), B.d(30), () => {
          card(g, X0, Y0, W, B.d(210), B.k(14), look, 1)
          glyph(g, icons[i], cx, Y0 + B.d(59), B.k(27.5), icoCol, { lw: B.k(3.2) })
          line(g, a, cx, Y0 + B.d(124), HEI(B.k(24), ink, 800, { align: 'center', maxW: W - B.d(14) }))
          if (b) line(g, b, cx, Y0 + B.d(164), HEI(B.k(21.5), sub, 700, { align: 'center', maxW: W - B.d(12) }))
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 04 圆角矩形人物中心 + 侧边关键词面板（c04，504 × 618，深蓝）
// 中间竖长大圆角人像，左右各两块深色玻璃面板（细亮边 + 白线稿图标 + 两行白粗字）
// ═══════════════════════════════════════════════════════════════════
/** 四块面板：左上角（参考像素）、图标；顺序 左上 / 右上 / 左下 / 右下 */
const PANEL04: Array<[number, number, Glyph]> = [
  [15, 90, 'target'],
  [392, 90, 'group'],
  [15, 315, 'bulb'],
  [392, 315, 'checkRing']
]

talk({
  id: 'p34-glass-sides',
  name: '居中圆角人像·两侧玻璃关键词面板',
  board: {
    W: 504,
    H: 618,
    gy: [
      [0, 1],
      [302, 0.45],
      [618, 1]
    ],
    // 横屏 / 方屏：整体横向拉开到 1.5 倍（人像条和四块面板一起变宽，面板照旧贴着人像两侧）
    wide: { fx: 1.5 }
  },
  texts: [['kw', '四块面板（上行 下行/…：左上 / 右上 / 左下 / 右下）', '核心 卖点/适用 人群/创新 科技/解决 方案']],
  rounds: [['roundMain', '人像圆角', 8]],
  // 竖长人像条跟着 9:16 拉高，不按人脸推近；横屏 / 方屏跟着拉开变宽（宽高最多 0.75）
  cells: [{ ...bc(120, 25, 270, 552, { anim: 'none', roundKey: 'roundMain' }, 'y', undefined, 0.75), wide: { stretch: 'xy', maxA: 0.75 } }],
  under: (o, B) => {
    bg(o, B, [[255, 300, 300, 0.4]])
    cellFill(o, 0, SKY[0], SKY[1])
  },
  over: (o, t, g, B) => {
    mod(o, 'kw', '玻璃面板', () => {
      const rows = pairsOf(t('kw')).slice(0, PANEL04.length)
      const ink = pcol(o, 'ink', '字色', '#FFFFFF')
      const look: CardLook = {
        dark: true,
        fill: rgba(pcol(o, 'panelCol', '面板颜色', '#1E3D68'), pnum(o, 'panelA', '面板不透明度', 0.72, 0, 1, 0.01)),
        sheen: 0.06,
        edge: 'rgba(170,198,240,0.5)',
        edgeW: B.k(1.6),
        shadow: 'rgba(0,8,28,0.35)',
        blur: B.k(14),
        oy: B.k(3)
      }
      rows.forEach(([a, b], i) => {
        const [px, py, icon] = PANEL04[i]
        const X0 = B.x(px)
        const W = B.wd(px, px + 102)
        const Y0 = B.y(py)
        const cx = X0 + W / 2
        slideIn(g, ap(o, 0.12 + i * 0.1, 0.5), (px < 200 ? -1 : 1) * B.d(30), () => {
          card(g, X0, Y0, W, B.d(200), B.k(8), look, 1)
          glyph(g, icon, cx, Y0 + B.d(55), B.k(26), ink, { lw: B.k(3.4) })
          accent(g, icon, cx, Y0 + B.d(55), B.k(26), ink, B.k(3.4))
          const T = HEI(B.k(27), ink, 800, { align: 'center', maxW: W - B.d(12) })
          line(g, a, cx, Y0 + B.d(118), T)
          if (b) line(g, b, cx, Y0 + B.d(160), T)
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 05 方形人物右侧 + 左侧大关键词列表（c05，504 × 618，浅色）
// 右边一条直角人像（贴右边、上下到底），左边藏青大标题 + 一道短粗下划线 + 五行（藏青编号圆 + 线稿图标 + 粗字）
// ═══════════════════════════════════════════════════════════════════
const ROW05 = [200, 285, 368, 452, 537]

talk({
  id: 'p34-five-list',
  name: '右侧人像条·左侧五大优势列表',
  board: {
    W: 504,
    H: 618,
    // 9:16：上下各一大份，标题和列表之间一份，五行之间各一点
    gy: [
      [0, 1],
      [165, 0.45],
      [242, 0.15],
      [326, 0.15],
      [410, 0.15],
      [494, 0.15],
      [618, 1]
    ]
  },
  texts: [
    ['title', '标题', '5大核心 优势'],
    ['items', '五行（/ 分隔）', '高颜值设计/舒适体验/智能科技/品质保障/贴心服务']
  ],
  rounds: [['roundMain', '人像圆角', 0]],
  // 人像条贴右边、上下到底（横屏太扁就从左边收窄），不按人脸推近
  cells: [bc(298, 0, 206, 618, { anim: 'none', roundKey: 'roundMain' }, 'y', 'trb', 0.75)],
  under: (o, B, g) => {
    paleBg(o, B, PALE, [[150, 300, 260, 0.5]])
    mod(o, 'strips', '行底条', () => {
      const k = ap(o, 0.1, 0.5)
      const look: CardLook = { fill: 'rgba(255,255,255,0.8)', sheen: 0, shadow: 'rgba(40,80,150,0.08)', blur: B.k(10), oy: B.k(2) }
      // 小圆角白条，从编号圆中间起（编号圆压在左端）
      ROW05.forEach((y) => card(g, B.x(52), B.y(y) - B.d(32), B.x(280) - B.x(52), B.d(64), B.k(10), look, k))
    })
    cellFill(o, 0, SKY[0], SKY[1])
  },
  over: (o, t, g, B) => {
    const navy = pcol(o, 'navy', '藏青色', NAVY)
    mod(o, 'title', '标题', () => {
      const k = ap(o, 0.05, 0.5)
      rise(g, k, B.d(18), () => line(g, t('title'), B.x(35), B.y(80), HEI(B.k(40.5), navy, 900, { align: 'left', maxW: B.x(290) - B.x(35) })))
      rule(g, B.x(35), B.y(132), B.x(95), B.y(132), navy, B.k(5), clamp((k - 0.3) * 2, 0, 1))
    })
    mod(o, 'items', '五行', () => {
      const items = listOf(t('items')).slice(0, ROW05.length)
      const icons: Glyph[] = ['gem', 'smile', 'chip', 'shieldOk', 'heart']
      const ink = pcol(o, 'ink', '字色', INK)
      items.forEach((s, i) => {
        const y = B.y(ROW05[i])
        slideIn(g, ap(o, 0.2 + i * 0.08, 0.5), -B.d(30), () => {
          numBadge(g, String(i + 1).padStart(2, '0'), B.x(52), y, B.d(21), navy)
          glyph(g, icons[i], B.x(106), y, B.k(16), navy, { lw: B.k(2.8) })
          line(g, s, B.x(140), y + B.d(1), HEI(B.k(25), ink, 700, { align: 'left', maxW: B.x(276) - B.x(140) }))
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 06 圆角矩形人物下置 + 顶部素材展示（c06，504 × 618，浅色）
// 灰蓝底，顶上三张白卡（两行粗字 + 一张素材图），人物在下面居中贴底（上两角圆），底下左右两团细蓝波纹线
// ═══════════════════════════════════════════════════════════════════
const CARD06: Array<[number, number]> = [
  [22, 165],
  [178, 320],
  [335, 482]
]

talk({
  id: 'p34-top-assets',
  name: '顶部三张素材卡·人像置底',
  board: {
    W: 504,
    H: 618,
    // 9:16：卡片上面一点、卡片和人物之间一点，大半插在人物中间（人物跟着拉高）
    gy: [
      [0, 0.4],
      [296, 0.3],
      [460, 1]
    ]
  },
  texts: [['cards', '三张卡（上行 下行/…）', '面料展示 柔软亲肤/色彩展示 高级灰蓝/工艺展示 精致车缝']],
  rounds: [['roundSub', '素材圆角', 2]],
  // 人物框上两角圆、贴画面底（抠好的透明人像直接站在底上，不垫底色）；三张素材图各在白卡下半
  cells: [
    { ...bc(100, 300, 304, 318, face(), 'y', 'b'), corners: [28, 28, 0, 0] },
    ...CARD06.map(([x0, x1]) => bc(x0 + 8, 145, x1 - x0 - 15, 135, { roundKey: 'roundSub' }))
  ],
  under: (o, B, g) => {
    paleBg(o, B, GRAY, [[252, 420, 260, 0.45]])
    mod(o, 'waves', '波纹线', () => lineWaves(o, B, 486, 8, pcol(o, 'waveCol', '波纹颜色', '#8FB0DE')))
    mod(o, 'cards', '白卡', () => {
      const look = whiteLook(o, B, false)
      CARD06.forEach(([x0, x1], i) => card(g, B.x(x0), B.y(32), B.d(x1 - x0), B.d(260), B.k(14), look, ap(o, 0.05 + i * 0.1, 0.5)))
    })
    const icons: Glyph[] = ['shirt', 'palette', 'pen']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
  },
  over: (o, t, g, B) => {
    mod(o, 'text', '卡片文字', () => {
      const rows = pairsOf(t('cards')).slice(0, CARD06.length)
      const ink = pcol(o, 'ink', '字色', INK)
      rows.forEach(([a, b], i) => {
        const [x0, x1] = CARD06[i]
        const cx = B.x((x0 + x1) / 2)
        const T = HEI(B.k(24), ink, 800, { align: 'center', maxW: B.d(x1 - x0 - 16) })
        rise(g, ap(o, 0.15 + i * 0.1, 0.5), B.d(16), () => {
          line(g, a, cx, B.y(70), T)
          if (b) line(g, b, cx, B.y(108), T)
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 07 双圆角模板（人物 + 小素材框）（c07，504 × 626，深蓝）
// 左边竖长大圆角人像，右边一块浅蓝半透明圆角框（亮边 + 一圈蓝光）：粗标题 + 两行说明 + 一张素材图
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p34-glass-frame',
  name: '左侧圆角人像·右侧浅蓝素材框',
  board: {
    W: 504,
    H: 626,
    // 9:16：上下各一大份，框里文字和素材图之间一份（框和人像一起拉高）
    gy: [
      [0, 1],
      [295, 0.6],
      [626, 1]
    ]
  },
  texts: [
    ['title', '框标题', '材质 & 工艺'],
    ['items', '说明（/ 分隔）', '精选面料/匠心工艺']
  ],
  rounds: [
    ['roundMain', '人像圆角', 6],
    ['roundSub', '素材圆角', 2.8]
  ],
  cells: [bc(18, 30, 274, 538, { anim: 'none', roundKey: 'roundMain' }, 'y', undefined, 0.75), bc(302, 318, 176, 204, { roundKey: 'roundSub' })],
  under: (o, B, g) => {
    bg(o, B, [
      [150, 300, 260, 0.35],
      [390, 320, 220, 0.3]
    ])
    mod(o, 'frame', '浅蓝框', () => {
      const X0 = B.x(290)
      const Y0 = B.y(88)
      const W = B.x(490) - X0
      const H = B.y(545) - Y0
      const gr = o.c.createLinearGradient(0, Y0, 0, Y0 + H)
      gr.addColorStop(0, rgba(pcol(o, 'frameCol', '框颜色（上）', '#D6E3F3'), 0.96))
      gr.addColorStop(1, rgba(pcol(o, 'frameCol2', '框颜色（下）', '#B7CBE7'), 0.92))
      card(g, X0, Y0, W, H, B.k(24), { fill: gr, sheen: 0.2, edge: 'rgba(240,246,255,0.95)', edgeW: B.k(2.6), shadow: 'rgba(120,170,240,0.45)', blur: B.k(20), oy: 0 }, ap(o, 0.05, 0.5))
    })
    slot(o, g, 1, false, 'image')
    cellFill(o, 0, SKY[0], SKY[1])
  },
  over: (o, t, g, B) => {
    const ink = pcol(o, 'ink', '字色', INK)
    const mw = B.x(478) - B.x(320)
    mod(o, 'title', '框标题', () =>
      rise(g, ap(o, 0.15, 0.5), B.d(16), () => line(g, t('title'), B.x(320), B.y(145), HEI(B.k(27.5), ink, 800, { align: 'left', maxW: mw })))
    )
    mod(o, 'items', '说明', () => {
      const items = listOf(t('items')).slice(0, 2)
      items.forEach((s, i) =>
        rise(g, ap(o, 0.25 + i * 0.08, 0.5), B.d(16), () => line(g, s, B.x(320), B.y(226 + i * 42), HEI(B.k(27), ink, 700, { align: 'left', maxW: mw })))
      )
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 08 柔和方形人物 + 斜向关键词标签（c08，504 × 626，浅色）
// 参考图是抠像人物铺满整格 → 整屏口播；左边压一层浅蓝柔光，四条斜白标签（藏青图标 + 粗字）错落浮在左边
// ═══════════════════════════════════════════════════════════════════
/** 四条标签：中心（参考像素）、图标 */
const TAG08: Array<[number, number, Glyph]> = [
  [115, 115, 'clock'],
  [110, 240, 'bulb'],
  [110, 365, 'group'],
  [118, 490, 'cube']
]

talk({
  id: 'p34-slant-tags',
  name: '整屏口播·左侧斜向关键词标签',
  board: {
    W: 504,
    H: 626,
    // 9:16：上下各一大份，四条标签之间各一小份（间距保持均匀）
    gy: [
      [0, 1],
      [178, 0.2],
      [302, 0.2],
      [428, 0.2],
      [626, 1]
    ],
    // 横屏 / 方屏：多出来的宽大半插在标签右边（标签留在左边，不压人脸）
    gx: [
      [0, 0.15],
      [240, 1],
      [504, 0.15]
    ]
  },
  texts: [['kw', '四条标签（/ 分隔）', '高效/专业/可靠/创新']],
  cells: [host()],
  over: (o, t, g, B) => {
    const c = o.c
    // 左边浅蓝柔光：参考图左边是浅蓝底，标签底下压一层，越往右越淡（0 = 不压）
    const veil = pnum(o, 'veil', '左侧柔光', 0.8, 0, 1, 0.01)
    if (veil > 0) {
      const col = pcol(o, 'veilCol', '柔光颜色', '#E6EEF9')
      const x1 = Math.min(B.x(330), o.w * 0.5)
      const gr = c.createLinearGradient(0, 0, x1, 0)
      gr.addColorStop(0, rgba(col, 0.92 * veil))
      gr.addColorStop(0.55, rgba(col, 0.55 * veil))
      gr.addColorStop(1, rgba(col, 0))
      c.fillStyle = gr
      c.fillRect(0, 0, x1, o.h)
    }
    mod(o, 'kw', '斜向标签', () => {
      const kw = listOf(t('kw')).slice(0, TAG08.length)
      const ink = pcol(o, 'ink', '字色', INK)
      const icoCol = pcol(o, 'icoCol', '图标颜色', ICO)
      const look: CardLook = {
        fill: pcol(o, 'tagCol', '标签颜色', '#FFFFFF'),
        sheen: 0,
        edge: 'rgba(255,255,255,0.9)',
        edgeW: B.k(1),
        shadow: 'rgba(40,80,150,0.2)',
        blur: B.k(16),
        oy: B.k(5)
      }
      const ang = (pnum(o, 'tilt', '倾斜角度', -12, -30, 30, 1) * Math.PI) / 180
      const amp = B.d(4)
      kw.forEach((s, i) => {
        const [px, py, icon] = TAG08[i]
        const [x, y0] = B.p(px, py)
        const y = y0 + bob(o, 3.8 + i * 0.4, i * 0.29, amp)
        slideIn(g, ap(o, 0.12 + i * 0.1, 0.5), -B.d(60), () => {
          c.save()
          c.translate(x, y)
          c.rotate(ang)
          card(g, -B.d(86), -B.d(36), B.d(172), B.d(72), B.k(4), look, 1)
          glyph(g, icon, -B.d(44), 0, B.k(19), icoCol, { lw: B.k(3), fill: icon === 'cube' })
          line(g, s, -B.d(8), B.d(1), HEI(B.k(30), ink, 800, { align: 'left', maxW: B.d(88) }))
          c.restore()
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 09 大圆角人物 + 底部关键词栏 + 侧边素材（c09，504 × 626，深蓝）
// 左上圆角人像，右边两张白卡（两行粗字居中 + 一张素材图），最下面一条白栏（四项：藏青线稿图标在上 + 粗字）
// ═══════════════════════════════════════════════════════════════════
const CARD09 = [25, 252]

talk({
  id: 'p34-bottom-bar',
  name: '圆角人像·右侧素材卡·底部图标栏',
  board: {
    W: 504,
    H: 626,
    // 9:16：上下各一大份，两张卡之间一份（人像跟着拉高），人像和底栏之间一点
    gy: [
      [0, 1],
      [245, 0.4],
      [472, 0.3],
      [626, 1]
    ]
  },
  texts: [
    ['cards', '两张卡（上行 下行/…）', '尺寸参考 人体工学设计/包装展示 环保包装盒'],
    ['kw', '底栏四项（/ 分隔）', '舒适/智能/安全/美观']
  ],
  rounds: [
    ['roundMain', '人像圆角', 3.2],
    ['roundSub', '素材圆角', 2]
  ],
  cells: [bc(18, 22, 292, 443, face({ roundKey: 'roundMain' }), 'y', undefined, 0.8), ...CARD09.map((y) => bc(340, y + 105, 130, 95, { roundKey: 'roundSub' }))],
  under: (o, B, g) => {
    bg(o, B, [
      [160, 250, 260, 0.35],
      [400, 250, 200, 0.25]
    ])
    mod(o, 'cards', '白卡', () => {
      const look = whiteLook(o, B, true)
      CARD09.forEach((y, i) => card(g, B.x(322), B.y(y), B.x(488) - B.x(322), B.d(213), B.k(14), look, ap(o, 0.1 + i * 0.1, 0.5)))
    })
    const icons: Glyph[] = ['image', 'gift']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
    cellFill(o, 0, SKY[0], SKY[1])
  },
  over: (o, t, g, B) => {
    const ink = pcol(o, 'ink', '字色', INK)
    mod(o, 'text', '卡片文字', () => {
      const rows = pairsOf(t('cards')).slice(0, CARD09.length)
      const cx = B.x(405)
      const T = HEI(B.k(22.5), ink, 800, { align: 'center', maxW: B.d(152) })
      rows.forEach(([a, b], i) => {
        const y0 = B.y(CARD09[i])
        rise(g, ap(o, 0.2 + i * 0.1, 0.5), B.d(16), () => {
          line(g, a, cx, y0 + B.d(40), T)
          if (b) line(g, b, cx, y0 + B.d(78), T)
        })
      })
    })
    mod(o, 'bar', '底栏', () => {
      const kw = listOf(t('kw')).slice(0, 4)
      const n = kw.length
      if (!n) return
      const icons: Glyph[] = ['gem', 'chip', 'shieldOk', 'cube']
      const icoCol = pcol(o, 'icoCol', '图标颜色', ICO)
      const X0 = B.x(18)
      const W = B.x(488) - X0
      const Y0 = B.y(480)
      const k = ap(o, 0.4, 0.5)
      rise(g, k, B.d(24), () => {
        card(g, X0, Y0, W, B.d(132), B.k(14), whiteLook(o, B, true, CARD, 'barCol', '底栏颜色'), 1)
        kw.forEach((s, i) => {
          const cx = X0 + (W * (i + 0.5)) / n
          pop(g, clamp((k - 0.2 - i * 0.12) / 0.4, 0, 1), cx, Y0 + B.d(66), () => {
            glyph(g, icons[i], cx, Y0 + B.d(47), B.k(23.5), icoCol, { lw: B.k(3) })
            line(g, s, cx, Y0 + B.d(100), HEI(B.k(25), ink, 800, { align: 'center', maxW: W / n - B.d(10) }))
          })
        })
      })
    })
  }
})
