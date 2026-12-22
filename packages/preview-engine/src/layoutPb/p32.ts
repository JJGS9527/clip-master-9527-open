/**
 * 排版 · 口播出镜 P32（「排版参考1/排版/UzgmJ.jpg」：9 款深藏青底 + 浅色卡片的口播模板）。
 * 每格顶上那条「1. 圆形人像遮罩中左 + 右侧大引言 + 小物料」编号说明胶囊是图集自己的标注，不做进画面（y0 切掉）。
 *
 * 版面：每格放大 2 倍（_tmp_pb/p32/cNN.png，网格顺序：c06 = 第 7 款、c07 = 第 6 款），量法见 talkKit.ts。
 * 01 / 02 / 08 是一整张浅色圆角大卡放在藏青底上：9:16 下多出来的高大半插在卡里（卡跟着拉高、四边留一圈藏青），
 * 横屏卡片居中、两边露藏青。其余几款直接排在藏青底上。
 * 人物格 = 口播主画面（role face 按人脸取景，ring false 框自己画；竖长人像条不加 face）；素材格 = 上层轨道。
 */
import { TAU, clamp, rgba, rrSub } from '../stickerPack/kit'
import { line, noShadow, textW } from './els'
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
  cellRing,
  glyph,
  iconDisc,
  listOf,
  mod,
  navyBg,
  pairsOf,
  pcol,
  pop,
  rise,
  rule,
  slideIn,
  talk
} from './talkKit'

/** 藏青底（参考取色：上 #03142E → 下 #00162F） */
const BG1 = '#03152F'
const BG2 = '#00142C'
const GLOW = '#0E2C5C'
/** 浅色大卡（白 → 淡蓝 #E8EFF8 / #DDE9F7）、白卡（#F6F9FC） */
const PAPER: [string, string] = ['#EEF4FB', '#DCE7F5']
const WHITE = '#F6F9FC'
/** 字：标题近黑藏青 / 正文 / 蓝色重点（「3」「01」）/ 实心图标藏青 / 图标方块淡蓝 */
const INK = '#0B1430'
const TXT = '#1A2233'
const BLUE = '#1E4FB0'
const NAVY = '#163F8C'
const TILE = '#D6E4F0'
/** 人像后面那块淡蓝（参考人像底色；抠好的透明人像时露出来） */
const SKY: [string, string] = ['#C8D7EA', '#AFC3DD']

const face = (x: Partial<RefCell> = {}): Partial<RefCell> => ({ role: 'face', ring: false, anim: 'none', ...x })

function bg(o: O, B: BM, glows: Array<[number, number, number, number]> = []): void {
  navyBg(o, B, glows, BG1, BG2, GLOW)
}

/** 浅色大卡（01 / 02 / 08）：x0..x1、y0..y1 参考像素（跟着版面插进去的空余一起拉长），r 参考像素 */
function paper(o: O, g: G, B: BM, x0: number, y0: number, x1: number, y1: number, r: number): [number, number, number, number] {
  const X0 = B.x(x0)
  const Y0 = B.y(y0)
  const W = B.x(x1) - X0
  const H = B.y(y1) - Y0
  const gr = o.c.createLinearGradient(0, Y0, 0, Y0 + H)
  gr.addColorStop(0, pcol(o, 'paperCol', '卡片颜色（上）', PAPER[0]))
  gr.addColorStop(1, pcol(o, 'paperCol2', '卡片颜色（下）', PAPER[1]))
  card(g, X0, Y0, W, H, B.k(r), { fill: gr, edge: 'rgba(255,255,255,0.7)', edgeW: B.k(1.5), shadow: 'rgba(0,0,0,0.45)', blur: B.k(26), oy: B.k(6) }, 1)
  return [X0, Y0, W, H]
}

/** 大卡外面重新铺一遍藏青底（人像格贴着大卡圆角出画时，把圆角外露出来的那点人像盖掉） */
function outsidePaper(o: O, B: BM, x0: number, y0: number, x1: number, y1: number, r: number): void {
  const c = o.c
  const gr = c.createLinearGradient(0, 0, 0, o.h)
  gr.addColorStop(0, pcol(o, 'bg1', '背景色（上）', BG1))
  gr.addColorStop(1, pcol(o, 'bg2', '背景色（下）', BG2))
  c.save()
  c.beginPath()
  c.rect(-2, -2, o.w + 4, o.h + 4)
  rrSub(c, B.x(x0), B.y(y0), B.x(x1) - B.x(x0), B.y(y1) - B.y(y0), B.d(r))
  c.fillStyle = gr
  c.fill('evenodd')
  c.restore()
}

/** 白卡 / 白胶囊：白底、白细边、深色落影（藏青底上） */
function whiteLook(o: O, B: BM, key = 'cardCol', label = '卡片颜色', shadow = 'rgba(0,0,0,0.35)'): CardLook {
  return { fill: pcol(o, key, label, WHITE), sheen: 0, edge: 'rgba(255,255,255,0.95)', edgeW: B.k(1.5), shadow, blur: B.k(18), oy: B.k(5) }
}

/** 浅色卡上的白卡（落影淡一些、偏蓝） */
function softLook(o: O, B: BM, key = 'cardCol', label = '卡片颜色'): CardLook {
  return whiteLook(o, B, key, label, 'rgba(40,80,150,0.16)')
}

/** 人像白细边 */
function edge(o: O, g: G, B: BM, i = 0, lw = 3, glow = 0.25): void {
  cellRing(o, g, i, pcol(o, 'ringCol', '人像描边', 'rgba(240,246,255,0.95)'), B.k(lw), ap(o, 0, 0.5), glow > 0 ? rgba('#7FA8EE', glow) : '', B.k(14))
}

/** 藏青实心图标块（03 / 05）：淡蓝圆角方块 + 藏青实心图标（elsArt 线稿图标描粗） */
function tileIco(g: G, kind: Glyph, x: number, y: number, s: number, tile: string, ink: string): void {
  if (tile) card(g, x - s / 2, y - s / 2, s, s, (s * 0.2) / g.u, { fill: tile }, 1)
  glyph(g, kind, x, y, (s * 0.3) / g.u, ink, { fill: true, lw: (s * 0.075) / g.u })
}

/** 藏青圆底白图标的白胶囊（04 / 09）：x0 左沿、y 中线、h 高（像素），宽按字算；返回宽 */
function discPill(g: G, s: string, icon: Glyph, x0: number, y: number, h: number, ink: string, look: CardLook, disc: [string, string], k = 1): number {
  const S = h * 0.36
  const t = HEI(S / g.u, ink, 700, { align: 'left' })
  const w = h * 1.02 + textW(g, s, t) + h * 0.4
  card(g, x0, y - h / 2, w, h, h / 2 / g.u, look, k)
  iconDisc(g, icon, x0 + h * 0.5, y, (h * 0.27) / g.u, disc, '#FFFFFF', k)
  if (k > 0) line(g, s, x0 + h * 0.98, y + S * 0.04, { ...t, maxW: w - h * 1.2 })
  return w
}

/** 「标题{重点}后半」一行：花括号里的字换蓝色、放大 hl 倍，整行居中 */
function richLine(g: G, s: string, cx: number, y: number, size: number, ink: string, blue: string, hl = 1.3): void {
  const parts = s.split(/(\{[^}]*\})/).filter(Boolean)
  const seg = parts.map((p) => {
    const on = p.startsWith('{') && p.endsWith('}')
    const tx = on ? p.slice(1, -1) : p
    const t = HEI(on ? size * hl : size, on ? blue : ink, 900, { align: 'left' })
    return { tx, t, w: textW(g, tx, t) }
  })
  const total = seg.reduce((a, b) => a + b.w, 0)
  const maxW = (size * g.u) * 13
  const k = total > maxW ? maxW / total : 1
  let x = cx - (total * k) / 2
  for (const p of seg) {
    line(g, p.tx, x, y + size * g.u * 0.04, { ...p.t, size: p.t.size * k })
    x += p.w * k
  }
}

/** 粗引号（参考那种两颗水滴）：x, y 中心像素，r 单位半径；open = 开引号（闭引号转半圈） */
function qmark(g: G, x: number, y: number, r: number, col: string, open: boolean): void {
  const c = g.c
  c.save()
  c.translate(x, y)
  if (open) c.rotate(Math.PI)
  glyph(g, 'quoteMark', 0, 0, r, col, { fill: true })
  c.restore()
}

/** 小圆点阵（01 右下 / 03 右下）：左上点心 x, y，nx × ny，点距 gap、半径 r（像素）；fade = 往左上渐隐 */
function dotGrid2(g: G, x: number, y: number, nx: number, ny: number, gap: number, r: number, col: string, k: number, fade = 0): void {
  if (k <= 0) return
  const c = g.c
  c.save()
  // 乘在原有透明度上（元件不透明度 / 整体淡入淡出），不能直接覆盖
  const a0 = c.globalAlpha
  c.fillStyle = col
  for (let i = 0; i < nx; i += 1) {
    for (let j = 0; j < ny; j += 1) {
      const f = fade ? clamp(1 - fade * (1 - (i / Math.max(1, nx - 1) + j / Math.max(1, ny - 1)) / 2), 0, 1) : 1
      c.globalAlpha = a0 * clamp(k * 1.6, 0, 1) * f
      c.beginPath()
      c.arc(x + i * gap, y + j * gap, r, 0, TAU)
      c.fill()
    }
  }
  c.restore()
}

// ═══════════════════════════════════════════════════════════════════
// 01 圆形人像遮罩中左 + 右侧大引言 + 小物料（c01，522 × 758，说明到 y 130）
// 一张浅色圆角大卡：左上一个大椭圆人像（左边 / 上边出卡），右边蓝引号包着两行大粗金句 + 两行说明，
// 右下淡蓝点阵，底下一排三张白小卡（图标 + 字）
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p32-quote-card',
  name: '浅卡·椭圆人像大引言',
  board: {
    y0: 130,
    W: 522,
    H: 600,
    // 9:16：卡外上下各一点，卡里顶上一份（椭圆人像跟着拉高）、金句和小卡之间一大份、卡里底下一点
    gy: [
      [131, 0.15],
      [143, 0.6],
      [500, 0.8],
      [716, 0.2],
      [729, 0.15]
    ],
    gx: [
      [0, 1],
      [280, 0.3],
      [522, 1]
    ],
    // 横屏 / 方屏：大卡跟着变宽，空余多插在椭圆人像和金句之间（人像贴着卡左边不动，金句 / 点阵往右走，底下三张小卡跟着变宽）
    wide: {
      gx: [
        [0, 1],
        [280, 1.2],
        [522, 1]
      ]
    }
  },
  texts: [
    ['quote', '金句（/ 分行）', '好的内容，/值得被看见。'],
    ['sub', '说明（/ 分行）', '用真诚打动人心，/用价值提供帮助。'],
    ['items', '小卡（/ 分隔；带空格 = 图标在左两行字）', 'PPT 课件/数据报告/行业案例']
  ],
  // 人物格框 = 椭圆露在卡里的那块（人脸按它居中），椭圆左边 / 上边伸出卡外
  cells: [{ ...bc(14, 142, 252, 386, face(), 'y'), oval: [75, 322, 190, 205] }],
  under: (o, B, g) => {
    // 不加柔光：大卡外面在 over 里整片重铺纯藏青（outsidePaper），柔光反正看不见，留着只多一个不起作用的「光晕色」
    bg(o, B)
    paper(o, g, B, 14, 142, 514, 717, 40)
    cellFill(o, 0, SKY[0], SKY[1])
  },
  over: (o, t, g, B) => {
    outsidePaper(o, B, 14, 142, 514, 717, 40)
    mod(o, 'dots', '点阵', () => dotGrid2(g, B.x(404), B.y(524), 10, 16, B.d(11), B.d(2.4), pcol(o, 'dotCol', '点阵颜色', 'rgba(150,186,236,0.55)'), ap(o, 0.1, 0.8), 0.95))
    mod(o, 'quote', '金句', () => {
      const k = ap(o, 0.15, 0.6)
      const ink = pcol(o, 'ink', '金句字色', INK)
      const rows = listOf(t('quote')).slice(0, 3)
      const n = rows.length
      if (!n) return
      const x = B.x(294)
      const mw = B.x(512) - x
      const mark = pcol(o, 'markCol', '引号颜色', '#6A8FD0')
      slideIn(g, k, B.d(30), () => {
        const T = HEI(B.k(36.5), ink, 900, { align: 'left', maxW: mw })
        rows.forEach((s, i) => line(g, s, x, B.y(263) + i * B.d(56), T))
        const last = Math.min(textW(g, rows[n - 1], T), mw)
        // 开引号压在第一行左上（往左出头一点），闭引号右边对齐最后一行行尾、落在它下面
        qmark(g, x - B.d(9), B.y(263) - B.d(49), B.k(25), mark, true)
        qmark(g, Math.min(x + last - B.d(37), B.x(486)), B.y(263) + (n - 1) * B.d(56) + B.d(46), B.k(25), mark, false)
      })
    })
    mod(o, 'sub', '说明', () => {
      const rows = listOf(t('sub')).slice(0, 3)
      const col = pcol(o, 'subInk', '说明字色', TXT)
      rise(g, ap(o, 0.3, 0.5), B.d(18), () => rows.forEach((s, i) => line(g, s, B.x(294), B.y(414) + i * B.d(39), HEI(B.k(21), col, 600, { align: 'left', maxW: B.x(505) - B.x(294) }))))
    })
    mod(o, 'items', '小卡', () => {
      const items = listOf(t('items')).slice(0, 4)
      const n = items.length
      if (!n) return
      const icons: Glyph[] = ['slides', 'doc', 'face', 'chart']
      const ink = pcol(o, 'ink2', '小卡字色', INK)
      const x0 = B.x(35)
      const x1 = B.x(465)
      const gap = B.d(12)
      const w = (x1 - x0 - gap * (n - 1)) / n
      const y0 = B.y(551)
      const h = B.y(668) - y0
      items.forEach((s, i) => {
        const k = ap(o, 0.35 + i * 0.1, 0.5)
        const x = x0 + i * (w + gap)
        rise(g, k, B.d(24), () => {
          card(g, x, y0, w, h, B.k(14), softLook(o, B), 1)
          const cy = y0 + h / 2
          const sp = s.split(/\s+/)
          if (sp.length > 1) {
            // 实心蓝图标在左 + 两行字（「PPT / 课件」）
            const ix = x + w * 0.3
            card(g, ix - B.d(19), cy - B.d(21), B.d(38), B.d(42), B.k(8), { fill: '#2A62C9', shadow: 'rgba(30,80,180,0.35)', blur: B.k(8), oy: B.k(2) }, 1)
            glyph(g, icons[i], ix, cy, B.k(11), '#FFFFFF', { lw: B.k(2.4) })
            const tx = ix + B.d(32)
            line(g, sp[0], tx, cy - B.d(19), HEI(B.k(23), ink, 800, { align: 'left', maxW: x + w - tx - B.d(6) }))
            line(g, sp.slice(1).join(' '), tx, cy + B.d(20), HEI(B.k(21), ink, 700, { align: 'left', maxW: x + w - tx - B.d(6) }))
          } else {
            glyph(g, icons[i], x + w / 2, cy - B.d(18), B.k(15), NAVY, { lw: B.k(2.8) })
            line(g, s, x + w / 2, cy + B.d(25), HEI(B.k(21), ink, 700, { align: 'center', maxW: w - B.d(10) }))
          }
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 02 圆角矩形人像在上 + 底部关键词胶囊行（c02，514 × 758，说明到 y 130）
// 一张浅色圆角大卡：上面一张横向圆角人像，中间一行大粗标题（「3」蓝色放大），底下三颗白胶囊（圆环线稿图标 + 字）
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p32-photo-pills',
  name: '浅卡·人像在上关键词胶囊',
  board: {
    y0: 130,
    W: 514,
    H: 600,
    // 9:16：人像中间插一大份（人像跟着拉高），卡外上下各一点、卡里上下各一点，人像和标题之间一点
    gy: [
      [131, 0.15],
      [144, 0.03],
      [312, 1.2],
      [500, 0.25],
      [716, 0.2],
      [729, 0.15]
    ],
    gx: [
      [0, 1],
      [257, 0.25],
      [514, 1]
    ]
  },
  texts: [
    ['title', '标题（{ } 里的字蓝色放大）', '今天分享的 {3} 个关键点'],
    ['kw', '胶囊（/ 分隔）', '观点清晰/案例实用/可落地方法']
  ],
  rounds: [['roundMain', '人像圆角', 2.8]],
  cells: [bc(38, 160, 440, 305, face({ roundKey: 'roundMain' }), 'xy')],
  under: (o, B, g) => {
    bg(o, B, [[257, 420, 360, 0.3]])
    paper(o, g, B, 20, 143, 493, 717, 24)
    cellFill(o, 0, SKY[0], SKY[1])
  },
  over: (o, t, g, B) => {
    mod(o, 'title', '标题', () =>
      rise(g, ap(o, 0.15, 0.5), B.d(24), () => richLine(g, t('title'), B.x(252), B.y(536), B.k(38.5), pcol(o, 'ink', '标题字色', INK), pcol(o, 'hlCol', '重点字色', BLUE), 1.32))
    )
    mod(o, 'kw', '关键词胶囊', () => {
      const kw = listOf(t('kw')).slice(0, 4)
      const n = kw.length
      if (!n) return
      const icons: Glyph[] = ['bulb', 'face', 'checkRing', 'star']
      const ink = pcol(o, 'ink2', '胶囊字色', INK)
      const look = softLook(o, B, 'pillCol', '胶囊颜色')
      const x0 = B.x(34)
      const x1 = B.x(482)
      const gap = B.d(9)
      const w = (x1 - x0 - gap * (n - 1)) / n
      const y = B.y(636)
      const h = B.d(62)
      kw.forEach((s, i) => {
        const k = ap(o, 0.3 + i * 0.1, 0.5)
        const x = x0 + i * (w + gap)
        pop(g, k, x + w / 2, y, () => {
          card(g, x, y - h / 2, w, h, h / 2 / g.u, look, 1)
          const S = B.k(20.5)
          const tw = Math.min(textW(g, s, HEI(S, ink, 700)), w - B.d(62))
          const left = x + w / 2 - (B.d(34) + tw) / 2
          const c = g.c
          c.beginPath()
          c.arc(left + B.d(13), y, B.d(13), 0, TAU)
          c.strokeStyle = NAVY
          c.lineWidth = Math.max(1, B.d(2))
          c.stroke()
          glyph(g, icons[i], left + B.d(13), y, B.k(7.5), NAVY, { lw: B.k(1.8) })
          line(g, s, left + B.d(34), y + S * g.u * 0.04, HEI(S, ink, 700, { align: 'left', maxW: tw }))
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 03 柔和圆形人像在右 + 左侧 3 层物料卡片（c03，528 × 758，说明到 y 130）
// 左边三张白卡（淡蓝方块里藏青实心图标 + 粗标题 + 说明），右边椭圆人像（白细边），右下点阵
// ═══════════════════════════════════════════════════════════════════
const C03 = [188, 351, 513]

talk({
  id: 'p32-stack-oval',
  name: '左侧三层物料卡·右侧椭圆人像',
  board: {
    y0: 130,
    W: 528,
    H: 600,
    gy: [
      [130, 1.1],
      [337, 0.22],
      [500, 0.22],
      [730, 1.0]
    ],
    gx: [
      [0, 1],
      [263, 0.6],
      [528, 1]
    ],
    // 横屏 / 方屏：左边三张物料卡、右边椭圆人像各自成块，空余多插在两块之间
    wide: {
      gx: [
        [0, 1],
        [263, 1.1],
        [528, 1]
      ]
    }
  },
  texts: [['cards', '物料卡（标题 说明/…）', '核心观点 干货总结/真实案例 来自一线实践/工具模板 可直接套用']],
  cells: [bc(269, 207, 245, 326, face({ clip: 'circle' }), 'y')],
  under: (o, B) => {
    bg(o, B, [
      [391, 370, 260, 0.45],
      [140, 420, 260, 0.25]
    ])
    cellFill(o, 0, SKY[0], SKY[1])
  },
  over: (o, t, g, B) => {
    edge(o, g, B, 0, 3, 0.3)
    mod(o, 'dots', '点阵', () => dotGrid2(g, B.x(420), B.y(650), 5, 4, B.d(16), B.d(2.6), pcol(o, 'dotCol', '点阵颜色', 'rgba(220,232,250,0.85)'), ap(o, 0.2, 0.8)))
    mod(o, 'cards', '物料卡', () => {
      const rows = pairsOf(t('cards')).slice(0, C03.length)
      const ink = pcol(o, 'ink', '字色', INK)
      const icons: Glyph[] = ['person', 'doc', 'clip']
      const look = whiteLook(o, B)
      rows.forEach(([a, b], i) => {
        const k = ap(o, 0.12 + i * 0.13, 0.5)
        const y0 = B.y(C03[i])
        const h = B.d(135)
        slideIn(g, k, -B.d(40), () => {
          card(g, B.x(23), y0, B.d(234), h, B.k(16), look, 1)
          tileIco(g, icons[i], B.x(70), y0 + h / 2, B.d(60), pcol(o, 'tileCol', '图标底色', TILE), NAVY)
          const x = B.x(118)
          const mw = B.x(250) - x
          line(g, a, x, y0 + B.d(48), HEI(B.k(25.5), ink, 800, { align: 'left', maxW: mw }))
          line(g, b, x, y0 + B.d(90), HEI(B.k(20.5), TXT, 600, { align: 'left', maxW: mw }))
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 04 圆角矩形人像居中 + 顶部和侧边关键词标签（c04，522 × 778，说明到 y 135）
// 中间竖长圆角人像（白细边）；顶上左右各一颗、左边一列三颗白胶囊（藏青圆底白图标 + 字）；
// 右下一张白卡「提升 / 表达力」+ 小字；几道藏青灰虚线 + 蓝点把胶囊、人像、白卡串起来
// ═══════════════════════════════════════════════════════════════════
/** 胶囊：左沿 x / 右沿 x（right = true 时）、中线 y（参考像素） */
const PILL04: Array<{ x: number; y: number; right?: boolean; icon: Glyph }> = [
  { x: 18, y: 191.5, icon: 'chat' },
  { x: 496, y: 191.5, right: true, icon: 'mindmap' },
  { x: 15, y: 355.5, icon: 'target' },
  { x: 15, y: 467.5, icon: 'star' },
  { x: 15, y: 581.5, icon: 'bulb' }
]

talk({
  id: 'p32-center-tags',
  name: '人像居中·上侧关键词标签串线',
  board: {
    y0: 135,
    W: 522,
    H: 520,
    // 9:16：人像里插三道等份（人像拉高，左边三颗胶囊照样等距往下散，右下白卡跟着往下挪）
    gy: [
      [135, 1.0],
      [300, 0.25],
      [412, 0.25],
      [525, 0.25],
      [655, 1.0]
    ],
    gx: [
      [0, 1],
      [162, 0.35],
      [370, 0.35],
      [522, 1]
    ],
    // 横屏 / 方屏：整圈胶囊 / 白卡 / 串线横向拉开到 1.3 倍，人像格跟着变宽（串线的圆点照样贴着人像边），剩下的左右各一半
    wide: {
      fx: 1.3,
      gx: [
        [0, 1],
        [522, 1]
      ]
    }
  },
  texts: [
    ['kw', '胶囊（/ 分隔：左上 / 右上 / 左一 / 左二 / 左三）', '高效沟通/结构化表达/逻辑清晰/重点突出/易懂易记'],
    ['title', '白卡标题（/ 分行）', '提升/表达力'],
    ['sub', '白卡小字', '让沟通更有力量']
  ],
  rounds: [['roundMain', '人像圆角', 2.4]],
  cells: [{ ...bc(166, 230, 198, 327, face({ roundKey: 'roundMain' }), 'y'), wide: { stretch: 'xy' } }],
  under: (o, B) => {
    bg(o, B, [
      [265, 393, 280, 0.45],
      [90, 420, 200, 0.2]
    ])
    cellFill(o, 0, SKY[0], SKY[1])
  },
  over: (o, t, g, B) => {
    edge(o, g, B)
    const c = o.c
    mod(o, 'links', '虚线串线', () => {
      const k = ap(o, 0.05, 0.9)
      if (k <= 0) return
      const col = pcol(o, 'linkCol', '虚线颜色', 'rgba(130,150,190,0.75)')
      const dot = pcol(o, 'dotCol', '圆点颜色', '#4F7FD6')
      const seg = (pts: Array<[number, number]>, kk: number): void => {
        if (kk <= 0) return
        c.save()
        c.setLineDash([B.d(6), B.d(5)])
        c.lineDashOffset = o.thumb ? 0 : -o.t * B.d(8)
        c.strokeStyle = col
        c.lineWidth = Math.max(1, B.d(2))
        c.globalAlpha *= clamp(kk * 1.6, 0, 1)
        c.beginPath()
        pts.forEach(([x, y], i) => (i ? c.lineTo(B.x(x), B.y(y)) : c.moveTo(B.x(x), B.y(y))))
        c.stroke()
        c.restore()
      }
      const dotAt = (x: number, y: number, r: number, kk: number): void => {
        if (kk <= 0) return
        c.beginPath()
        c.arc(B.x(x), B.y(y), B.d(r) * clamp(kk * 1.5, 0, 1), 0, TAU)
        c.fillStyle = dot
        c.fill()
      }
      seg([[88, 326], [88, 288], [98, 278], [150, 278]], k)
      dotAt(154, 278, 5.5, k - 0.2)
      dotAt(380, 326, 5.5, k - 0.1)
      seg([[386, 326], [437, 326], [447, 336], [447, 414]], k)
      dotAt(447, 414, 3.2, k - 0.4)
      seg([[255, 562], [255, 627], [420, 627]], k)
      dotAt(255, 627, 5.5, k - 0.3)
      dotAt(360, 628, 5.5, k - 0.45)
    })
    mod(o, 'kw', '关键词胶囊', () => {
      const kw = listOf(t('kw')).slice(0, PILL04.length)
      const ink = pcol(o, 'ink', '字色', INK)
      const look = whiteLook(o, B, 'pillCol', '胶囊颜色')
      const disc: [string, string] = [pcol(o, 'discCol', '图标圆底色', '#2C5FC0'), NAVY]
      kw.forEach((s, i) => {
        const p = PILL04[i]
        const k = ap(o, 0.15 + i * 0.1, 0.5)
        const h = B.d(55)
        const y = B.y(p.y) + bob(o, 3.7 + i * 0.3, i * 0.29, B.d(3))
        const S = h * 0.36
        const w = h * 1.02 + textW(g, s, HEI(S / g.u, ink, 700)) + h * 0.4
        const x0 = p.right ? B.x(p.x) - w : B.x(p.x)
        pop(g, k, x0 + w / 2, y, () => discPill(g, s, p.icon, x0, y, h, ink, look, disc))
      })
    })
    mod(o, 'card', '右下白卡', () => {
      const k = ap(o, 0.4, 0.5)
      const ink = pcol(o, 'ink', '字色', INK)
      const x0 = B.x(374)
      const y0 = B.y(427)
      const w = B.x(504) - x0
      // 卡高不跟着 9:16 插进来的空余拉长（字都是按卡顶排的）
      const h = B.d(185)
      rise(g, k, B.d(24), () => {
        card(g, x0, y0, w, h, B.k(16), whiteLook(o, B), 1)
        listOf(t('title'))
          .slice(0, 2)
          .forEach((s, i) => line(g, s, x0 + B.d(20), y0 + B.d(45 + i * 41), HEI(B.k(29), ink, 800, { align: 'left', maxW: w - B.d(26) })))
        line(g, t('sub'), x0 + w / 2, y0 + B.d(133), HEI(B.k(15.5), TXT, 600, { align: 'center', maxW: w - B.d(14) }))
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 05 圆形人像在底部中 + 顶部物料展示网格（c05，514 × 778，说明到 y 135）
// 上面 2 × 3 白方块（藏青实心图标 + 字），下面一个浅色大拱顶（椭圆顶，到画面底），圆人像压在拱顶上，拱里两行粗字
// ═══════════════════════════════════════════════════════════════════
const COL05 = [31, 184, 336]
const ROW05 = [150, 290]

talk({
  id: 'p32-grid-dome',
  name: '顶部六宫格·圆人像拱顶',
  board: {
    y0: 135,
    W: 514,
    H: 643,
    gy: [
      [135, 1.0],
      [282, 0.25],
      [417, 0.45],
      [778, 0.6]
    ],
    gx: [
      [0, 1],
      [177, 0.2],
      [329, 0.2],
      [514, 1]
    ],
    // 横屏 / 方屏：横向拉开到 1.5 倍，六宫格白方块跟着变宽（格缝不变大），拱顶变宽，圆人像不变，剩下的左右各一半
    wide: {
      fx: 1.5,
      gx: [
        [0, 1],
        [514, 1]
      ]
    }
  },
  texts: [
    ['grid', '宫格（/ 分隔）', '思维导图/流程图/图表模板/清单模板/时间线/对比表格'],
    ['title', '拱顶标题', '工具赋能，让效率倍增'],
    ['sub', '拱顶小字', '从整理到表达，系统化提升']
  ],
  cells: [bcircle(255, 540, 240, face())],
  under: (o, B) => {
    bg(o, B, [
      [255, 300, 320, 0.35],
      [255, 640, 300, 0.3]
    ])
    // 拱顶：椭圆顶（圆心 255, 701、半径 240 × 204）+ 直边到画面底
    mod(o, 'dome', '拱顶', () => {
      const k = ap(o, 0, 0.6)
      if (k <= 0) return
      const c = o.c
      const x0 = B.x(15)
      const x1 = B.x(495)
      const cy = B.y(701)
      const ry = B.d(204)
      const gr = c.createLinearGradient(0, cy - ry, 0, o.h)
      gr.addColorStop(0, pcol(o, 'domeCol', '拱顶颜色', '#F1F5FB'))
      gr.addColorStop(1, '#D9E3F1')
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      c.shadowColor = 'rgba(0,0,0,0.45)'
      c.shadowBlur = B.d(26)
      c.beginPath()
      c.moveTo(x0, o.h + 4)
      c.lineTo(x0, cy)
      c.ellipse((x0 + x1) / 2, cy, (x1 - x0) / 2, ry, 0, Math.PI, TAU)
      c.lineTo(x1, o.h + 4)
      c.closePath()
      c.fillStyle = gr
      c.fill()
      noShadow(c)
      c.restore()
    })
    cellFill(o, 0, SKY[0], SKY[1])
  },
  over: (o, t, g, B) => {
    edge(o, g, B, 0, 4, 0.3)
    mod(o, 'grid', '物料宫格', () => {
      const items = listOf(t('grid')).slice(0, 6)
      const ink = pcol(o, 'ink', '字色', INK)
      const icons: Glyph[] = ['mindmap', 'flow', 'chart', 'list', 'timeline', 'sheet']
      const look = whiteLook(o, B)
      const tileCol = pcol(o, 'tileCol', '图标底色', '#2C4470')
      items.forEach((s, i) => {
        const col = i % 3
        const row = Math.floor(i / 3)
        const k = ap(o, 0.1 + i * 0.07, 0.45)
        const cx = B.x(COL05[col] + 70)
        const y0 = B.y(ROW05[row])
        // 方块宽横屏里跟着拉开变宽（9:16 = 140）
        const w = B.wd(COL05[col], COL05[col] + 140)
        pop(g, k, cx, y0 + B.d(62), () => {
          card(g, cx - w / 2, y0, w, B.d(125), B.k(14), look, 1)
          // 藏青圆角方块 + 白图标（参考那种 App 图标）
          const sz = B.d(44)
          const iy = y0 + B.d(45)
          card(g, cx - sz / 2, iy - sz / 2, sz, sz, (sz * 0.24) / g.u, { fill: tileCol }, 1)
          glyph(g, icons[i], cx, iy, (sz * 0.3) / g.u, '#FFFFFF', { fill: true, lw: (sz * 0.065) / g.u })
          line(g, s, cx, y0 + B.d(95), HEI(B.k(21.5), ink, 700, { align: 'center', maxW: B.d(128) }))
        })
      })
    })
    mod(o, 'title', '拱顶文字', () => {
      const ink = pcol(o, 'ink2', '拱顶字色', INK)
      rise(g, ap(o, 0.35, 0.5), B.d(20), () => {
        line(g, t('title'), B.x(255), B.y(684), HEI(B.k(31), ink, 900, { align: 'center', maxW: B.d(440) }))
        line(g, t('sub'), B.x(255), B.y(728), HEI(B.k(23), TXT, 600, { align: 'center', maxW: B.d(420) }))
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 07 圆形人像在上左 + 斜向物料与关键词混排（c06，528 × 778，说明到 y 135）
// 右下一大块斜切的淡蓝面板（左下到右上一条斜边，几道斜光纹），左上椭圆人像（白边），
// 人像右边一条斜白标签，面板上三张白卡（粗标题 + 说明，最后一张带藏青圆图标），几道白虚线弧 + 小白点 + 一颗十字闪光
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p32-diagonal',
  name: '斜切面板·人像左上物料混排',
  board: {
    y0: 135,
    W: 528,
    H: 630,
    gy: [
      [135, 1.0],
      [470, 0.3],
      [765, 0.8]
    ],
    gx: [
      [0, 1],
      [270, 0.4],
      [528, 1]
    ],
    // 横屏 / 方屏：横向拉开到 1.5 倍（斜切面板跟着变宽、斜边放缓，三张白卡跟着变宽，人像 / 斜标签大小不变），剩下的左右各一半
    wide: {
      fx: 1.5,
      gx: [
        [0, 1],
        [528, 1]
      ]
    }
  },
  texts: [
    ['tag', '斜标签', '选题技巧'],
    ['c1', '右卡（标题 / 标题 / 说明）', '内容/结构/金字塔原理'],
    ['c2', '左卡（标题 / 说明）', '表达方式/故事化呈现'],
    ['c3', '图标卡（标题 / 说明）', '受众思维/以终为始']
  ],
  cells: [bc(18, 150, 240, 282, face({ clip: 'circle' }))],
  under: (o, B) => {
    bg(o, B, [
      [140, 290, 240, 0.4],
      [380, 520, 300, 0.25]
    ])
    mod(o, 'panel', '斜切面板', () => {
      const k = ap(o, 0, 0.6)
      if (k <= 0) return
      const c = o.c
      const pts: Array<[number, number]> = [
        [22, 609],
        [492, 160],
        [505, 172],
        [505, 755],
        [22, 755]
      ]
      const P = pts.map(([x, y]) => B.p(x, y))
      const gr = c.createLinearGradient(P[0][0], P[1][1], P[3][0], P[3][1])
      gr.addColorStop(0, pcol(o, 'panelCol', '面板颜色', '#E3EBF8'))
      gr.addColorStop(1, '#B7CBEC')
      const path = (): void => {
        c.beginPath()
        // 四个角都倒一点圆（arcTo），斜边是直线
        const r = B.d(16)
        const n = P.length
        const mid = (a: [number, number], b: [number, number]): [number, number] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
        const s0 = mid(P[n - 1], P[0])
        c.moveTo(s0[0], s0[1])
        for (let i = 0; i < n; i += 1) {
          const a = P[i]
          const b = P[(i + 1) % n]
          c.arcTo(a[0], a[1], b[0], b[1], r)
        }
        c.closePath()
      }
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      c.shadowColor = 'rgba(0,0,0,0.4)'
      c.shadowBlur = B.d(24)
      path()
      c.fillStyle = gr
      c.fill()
      noShadow(c)
      // 斜光纹：几道平行于斜边的白色半透明宽带
      path()
      c.clip()
      const dx = P[1][0] - P[0][0]
      const dy = P[1][1] - P[0][1]
      const L = Math.hypot(dx, dy)
      const ux = dx / L
      const uy = dy / L
      for (const [off, wd, a] of [
        [0.22, 0.05, 0.28],
        [0.42, 0.09, 0.18],
        [0.66, 0.04, 0.22]
      ]) {
        const ox = P[0][0] + -uy * L * off
        const oy = P[0][1] + ux * L * off
        c.beginPath()
        c.moveTo(ox - ux * L, oy - uy * L)
        c.lineTo(ox + ux * L * 2, oy + uy * L * 2)
        c.strokeStyle = `rgba(255,255,255,${a})`
        c.lineWidth = L * wd
        c.stroke()
      }
      c.restore()
    })
    cellFill(o, 0, SKY[0], SKY[1])
  },
  over: (o, t, g, B) => {
    const c = o.c
    edge(o, g, B, 0, 4, 0.3)
    mod(o, 'arcs', '虚线弧', () => {
      const k = ap(o, 0.1, 0.8)
      if (k <= 0) return
      const col = pcol(o, 'arcCol', '虚线颜色', 'rgba(255,255,255,0.8)')
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      c.setLineDash([B.d(6), B.d(5)])
      c.lineDashOffset = o.thumb ? 0 : -o.t * B.d(8)
      c.strokeStyle = col
      c.lineWidth = Math.max(1, B.d(2))
      const [a0, a1] = B.p(66, 458)
      const [b0, b1] = B.p(30, 520)
      const [b2, b3] = B.p(36, 486)
      c.beginPath()
      c.moveTo(a0, a1)
      c.quadraticCurveTo(b2 - B.d(20), b3 - B.d(10), b0, b1)
      c.stroke()
      const [d0, d1] = B.p(212, 560)
      // 收在右卡左下角（右卡固定卡高）
      const e0 = B.x(300)
      const e1 = B.y(318) + B.d(180)
      c.beginPath()
      c.moveTo(d0, d1)
      c.quadraticCurveTo(B.x(262), B.y(552), e0, e1)
      c.stroke()
      const [f0, f1] = B.p(130, 628)
      const [h0, h1] = B.p(262, 640)
      c.beginPath()
      c.moveTo(f0, f1)
      c.quadraticCurveTo(B.x(180), B.y(700), h0, h1)
      c.stroke()
      const [m0, m1] = B.p(312, 290)
      const [n0, n1] = B.p(420, 268)
      c.beginPath()
      c.moveTo(m0, m1)
      c.quadraticCurveTo(B.x(370), B.y(262), n0, n1)
      c.stroke()
      c.restore()
      for (const [x, y] of [
        [66, 458],
        [262, 552],
        [420, 268]
      ]) {
        c.beginPath()
        c.arc(B.x(x), B.y(y), B.d(4.5), 0, TAU)
        c.fillStyle = '#FFFFFF'
        c.fill()
      }
      // 十字闪光
      const [sx, sy] = B.p(236, 480)
      const R = B.d(11)
      c.save()
      c.strokeStyle = 'rgba(255,255,255,0.9)'
      c.lineWidth = Math.max(1, B.d(2))
      c.beginPath()
      c.moveTo(sx - R, sy)
      c.lineTo(sx + R, sy)
      c.moveTo(sx, sy - R)
      c.lineTo(sx, sy + R)
      c.stroke()
      c.restore()
    })
    mod(o, 'tag', '斜标签', () => {
      const k = ap(o, 0.2, 0.5)
      const [x, y] = B.p(318, 211)
      const ink = pcol(o, 'ink', '字色', INK)
      pop(g, k, x, y, () => {
        c.save()
        c.translate(x, y)
        c.rotate(-0.13)
        const S = B.k(25)
        const w = textW(g, t('tag'), HEI(S, ink, 800)) + B.d(40)
        const h = B.d(50)
        card(g, -w / 2, -h / 2, w, h, B.k(8), whiteLook(o, B, 'tagCol', '标签颜色'), 1)
        line(g, t('tag'), 0, S * g.u * 0.04, HEI(S, ink, 800, { align: 'center', maxW: w - B.d(16) }))
        c.restore()
      })
    })
    mod(o, 'cards', '白卡', () => {
      const ink = pcol(o, 'ink', '字色', INK)
      const look = whiteLook(o, B, 'cardCol', '卡片颜色', 'rgba(30,60,120,0.28)')
      // 右卡：两行大粗字 + 说明
      const r1 = listOf(t('c1'))
      // 三张卡都按卡顶 + 固定卡高画（9:16 插进来的空余只把下面两张往下挪，不把卡拉长）
      rise(g, ap(o, 0.25, 0.5), B.d(24), () => {
        const x0 = B.x(294)
        const y0 = B.y(318)
        card(g, x0, y0, B.x(477) - x0, B.d(180), B.k(16), look, 1)
        r1.slice(0, 2).forEach((s, i) => line(g, s, x0 + B.d(26), y0 + B.d(42 + i * 45), HEI(B.k(29), ink, 800, { align: 'left', maxW: B.d(150) })))
        if (r1[2]) line(g, r1[2], x0 + B.d(26), y0 + B.d(132), HEI(B.k(20), TXT, 600, { align: 'left', maxW: B.d(150) }))
      })
      const r2 = listOf(t('c2'))
      rise(g, ap(o, 0.35, 0.5), B.d(24), () => {
        const x0 = B.x(40)
        const y0 = B.y(488)
        card(g, x0, y0, B.x(212) - x0, B.d(139), B.k(16), look, 1)
        if (r2[0]) line(g, r2[0], x0 + B.d(22), y0 + B.d(50), HEI(B.k(27), ink, 800, { align: 'left', maxW: B.d(150) }))
        if (r2[1]) line(g, r2[1], x0 + B.d(22), y0 + B.d(92), HEI(B.k(20), TXT, 600, { align: 'left', maxW: B.d(150) }))
      })
      const r3 = listOf(t('c3'))
      rise(g, ap(o, 0.45, 0.5), B.d(24), () => {
        const x0 = B.x(262)
        const y0 = B.y(585)
        card(g, x0, y0, B.x(470) - x0, B.d(103), B.k(16), look, 1)
        iconDisc(g, 'users', x0 + B.d(38), y0 + B.d(36), B.k(17), ['#2C5FC0', NAVY])
        if (r3[0]) line(g, r3[0], x0 + B.d(70), y0 + B.d(34), HEI(B.k(26), ink, 800, { align: 'left', maxW: B.d(130) }))
        if (r3[1]) line(g, r3[1], x0 + B.d(70), y0 + B.d(74), HEI(B.k(20), TXT, 600, { align: 'left', maxW: B.d(130) }))
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 06 柔和圆角人像在左 + 右侧圆形关键词轨道（c07，522 × 794，说明到 y 135，下面 y 600 以后空着不要）
// 左边竖长圆角人像；右边一圈白虚线轨道 + 里面一圈细实线，中间两行白粗字，五颗白圆（字 / 图标）围着轨道，轨道上三颗蓝点
// ═══════════════════════════════════════════════════════════════════
/** 五颗白圆（参考像素中心）：上、右上、右下、左下、左上 */
const ORB06: Array<[number, number]> = [
  [362.5, 217.5],
  [467, 293.5],
  [452.5, 489.5],
  [277.5, 489],
  [265.5, 293]
]

talk({
  id: 'p32-orbit-rect',
  name: '左侧圆角人像·右侧圆形关键词轨道',
  board: {
    y0: 135,
    W: 522,
    H: 480,
    // 9:16：人像条中间插一份（竖长人像跟着拉高），轨道跟着人像条竖向居中
    gy: [
      [135, 1.0],
      [380, 0.7],
      [615, 1.0]
    ],
    gx: [
      [0, 1],
      [232, 0.5],
      [522, 1]
    ],
    // 横屏 / 方屏：人像条中间插一份（人像条变宽，宽高比封顶 0.75），人像和轨道之间插半份，剩下的左右各一份
    wide: {
      gx: [
        [0, 1],
        [121, 1],
        [232, 0.5],
        [522, 1]
      ]
    }
  },
  texts: [
    ['center', '中心字（/ 分行）', '打造/个人影响力'],
    ['kw', '白圆（/ 分隔：上 / 右上 / 右下 / 左下 / 左上；空 = 图标）', '专业度/亲和力/信任感/感染力/']
  ],
  rounds: [['roundMain', '人像圆角', 2.6]],
  // 竖长人像条不按人脸推近，第 0 格按顺序配最下层轨道
  cells: [{ ...bc(14, 165, 214, 429, { anim: 'none', roundKey: 'roundMain' }, 'y', undefined, 0.75), wide: { stretch: 'xy' } }],
  under: (o, B) => {
    bg(o, B, [
      [121, 380, 240, 0.35],
      [364, 375, 220, 0.4]
    ])
    cellFill(o, 0, SKY[0], SKY[1])
  },
  over: (o, t, g, B) => {
    const c = o.c
    edge(o, g, B, 0, 2.5, 0.2)
    // 轨道圆心 = 人像条竖向中点；五颗白圆按圆心等比摆（不跟着版面插的空余走，免得离开轨道）
    const cx = B.x(364)
    const cy = (B.y(165) + B.y(594)) / 2 - B.d(1.5)
    mod(o, 'orbit', '轨道', () => {
      const k = ap(o, 0, 0.9)
      if (k <= 0) return
      const col = pcol(o, 'orbitCol', '轨道颜色', 'rgba(225,235,252,0.8)')
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      c.setLineDash([B.d(5), B.d(5)])
      c.lineDashOffset = o.thumb ? 0 : -o.t * B.d(6)
      c.strokeStyle = col
      c.lineWidth = Math.max(1, B.d(2))
      c.beginPath()
      c.arc(cx, cy, B.d(128), -Math.PI / 2, -Math.PI / 2 + TAU * clamp(k * 1.2, 0, 1))
      c.stroke()
      c.setLineDash([])
      c.strokeStyle = 'rgba(225,235,252,0.55)'
      c.lineWidth = Math.max(1, B.d(1.6))
      c.beginPath()
      c.arc(cx, cy, B.d(86), 0, TAU)
      c.stroke()
      c.restore()
      for (const a of [Math.PI, 0, Math.PI / 2]) {
        c.beginPath()
        c.arc(cx + Math.cos(a) * B.d(128), cy + Math.sin(a) * B.d(128), B.d(6) * clamp(k * 2 - 0.6, 0, 1), 0, TAU)
        c.fillStyle = pcol(o, 'dotCol', '圆点颜色', '#4F7FD6')
        c.fill()
      }
    })
    mod(o, 'center', '中心字', () => {
      const rows = listOf(t('center')).slice(0, 2)
      const col = pcol(o, 'centerInk', '中心字色', '#FFFFFF')
      pop(g, ap(o, 0.2, 0.5), cx, cy, () => rows.forEach((s, i) => line(g, s, cx, cy + B.d((i - (rows.length - 1) / 2) * 43), HEI(B.k(i ? 26 : 29), col, 800, { align: 'center', maxW: B.d(160) }))))
    })
    mod(o, 'kw', '白圆关键词', () => {
      const raw = t('kw').split('/').map((s) => s.trim())
      const ink = pcol(o, 'ink', '字色', INK)
      ORB06.forEach(([x, y], i) => {
        if (i >= raw.length) return
        const s = raw[i]
        const k = ap(o, 0.25 + i * 0.1, 0.5)
        const px = cx + B.d(x - 364)
        const py = cy + B.d(y - 378) + bob(o, 3.6 + i * 0.3, i * 0.37, B.d(3))
        const R = B.d(37)
        pop(g, k, px, py, () => {
          c.save()
          c.shadowColor = 'rgba(0,0,0,0.4)'
          c.shadowBlur = B.d(14)
          c.shadowOffsetY = B.d(3)
          c.beginPath()
          c.arc(px, py, R, 0, TAU)
          c.fillStyle = pcol(o, 'discCol', '白圆颜色', '#EEF2F8')
          c.fill()
          c.restore()
          if (s) line(g, s, px, py + B.d(1), HEI(B.k(19), ink, 800, { align: 'center', maxW: R * 1.75 }))
          else {
            card(g, px - B.d(14), py - B.d(14), B.d(28), B.d(28), B.k(6), { fill: 'rgba(0,0,0,0)', edge: NAVY, edgeW: B.k(2.6) }, 1)
            glyph(g, 'smile', px, py + B.d(1), B.k(8), NAVY, { lw: B.k(2.2) })
          }
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 08 圆角矩形人像全右 + 左侧大数字要点（c08，514 × 794，说明到 y 135）
// 一张浅色圆角大卡：右半边整条人像（右边两角跟卡一样圆），左边三条「01 粗标题 / 说明」，中间两道淡线隔开
// ═══════════════════════════════════════════════════════════════════
const NUM08 = [222, 384, 548]

talk({
  id: 'p32-number-card',
  name: '浅卡·右侧人像大数字要点',
  board: {
    y0: 135,
    W: 514,
    H: 600,
    gy: [
      [136, 0.15],
      [151, 0.35],
      [325, 0.3],
      [490, 0.3],
      [690, 0.35],
      [734, 0.15]
    ],
    gx: [
      [0, 1],
      [245, 0.35],
      [514, 1]
    ],
    // 横屏 / 方屏：大卡跟着变宽，人像条中间插一份（人像条变宽）、要点和人像之间插半份，剩下的左右各一份
    wide: {
      gx: [
        [0, 1.1],
        [245, 0.5],
        [372, 1],
        [514, 1.1]
      ]
    }
  },
  texts: [['items', '要点（标题 说明/…）', '明确目标 知道为什么而说/聚焦重点 只讲最有价值的/提供价值 让对方有所收获']],
  // 人像条跟着卡拉高，不按人脸推近（第 0 格按顺序配最下层轨道）；右边两角跟卡一样圆
  cells: [{ ...bc(250, 150, 244, 542, { anim: 'none' }, 'y', undefined, 0.8), corners: [16, 22, 22, 16], wide: { stretch: 'xy' } }],
  under: (o, B, g) => {
    bg(o, B, [[257, 420, 360, 0.3]])
    paper(o, g, B, 16, 150, 494, 692, 22)
    cellFill(o, 0, SKY[0], SKY[1])
  },
  over: (o, t, g, B) => {
    mod(o, 'items', '数字要点', () => {
      const rows = pairsOf(t('items')).slice(0, NUM08.length)
      const ink = pcol(o, 'ink', '标题字色', INK)
      const num = pcol(o, 'numCol', '数字颜色', BLUE)
      const x = B.x(39)
      const mw = B.x(232) - x
      rows.forEach(([a, b], i) => {
        const k = ap(o, 0.12 + i * 0.14, 0.5)
        const y = B.y(NUM08[i])
        slideIn(g, k, -B.d(30), () => {
          const T = NUM(B.k(44), num, 700, { align: 'left' })
          const label = String(i + 1).padStart(2, '0')
          line(g, label, x, y + B.d(1), T)
          const nx = x + textW(g, label, T) + B.d(14)
          line(g, a, nx, y, HEI(B.k(28), ink, 800, { align: 'left', maxW: Math.max(B.d(40), B.x(240) - nx) }))
          line(g, b, x, y + B.d(49), HEI(B.k(19.5), TXT, 600, { align: 'left', maxW: mw }))
        })
        if (i < rows.length - 1) {
          const ly = (B.y(NUM08[i]) + B.d(49) + B.y(NUM08[i + 1])) / 2 + B.d(4)
          rule(g, x, ly, x + (B.x(225) - x) * ap(o, 0.2 + i * 0.14, 0.5), ly, pcol(o, 'lineCol', '分隔线颜色', 'rgba(120,140,180,0.35)'), B.k(1.6), 1)
        }
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 09 柔和圆形人像 + 底部层叠物料栏 + 浮动关键词（c09，528 × 794，说明到 y 135）
// 上面椭圆人像（白边），三颗白胶囊（藏青圆底白图标 + 字）浮在两边，左边一小段白虚线；
// 下面三层往右下错开的浅色面板，最前面一层上 2 × 2 白胶囊 + 一颗「•••」白圆
// ═══════════════════════════════════════════════════════════════════
const FLOAT09: Array<{ x: number; y: number; right?: boolean; icon: Glyph }> = [
  { x: 500, y: 260, right: true, icon: 'checkRing' },
  { x: 15, y: 308.5, icon: 'plus' },
  { x: 490, y: 412.5, right: true, icon: 'bookmark' }
]
const BAR09: Array<[number, number, number, Glyph]> = [
  [35, 527, 165, 'notebook'],
  [212, 527, 173, 'mindmap'],
  [52, 608, 148, 'gift'],
  [230, 608, 180, 'doc']
]

talk({
  id: 'p32-oval-layers',
  name: '椭圆人像浮动胶囊·底部层叠物料栏',
  board: {
    y0: 135,
    W: 528,
    H: 560,
    gy: [
      [135, 1.0],
      [468, 0.4],
      [695, 1.0]
    ],
    gx: [
      [0, 1],
      [528, 1]
    ],
    // 横屏 / 方屏：横向拉开到 1.4 倍（浮动胶囊往两边走，底下层叠面板和里面的四颗胶囊跟着变宽，人像不变）
    wide: { fx: 1.4 }
  },
  texts: [
    ['kw', '浮动胶囊（/ 分隔：右上 / 左 / 右下）', '实用落地/干货满满/值得收藏'],
    ['bar', '面板胶囊（/ 分隔）', '精华笔记/思维导图/工具包/拓展资源']
  ],
  cells: [bc(118, 152, 260, 306, face({ clip: 'circle' }))],
  under: (o, B) => {
    bg(o, B, [
      [248, 305, 260, 0.45],
      [260, 580, 300, 0.25]
    ])
    cellFill(o, 0, SKY[0], SKY[1])
  },
  over: (o, t, g, B) => {
    const c = o.c
    edge(o, g, B, 0, 3.5, 0.3)
    mod(o, 'curl', '小虚线', () => {
      const k = ap(o, 0.1, 0.6)
      if (k <= 0) return
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      c.setLineDash([B.d(4), B.d(5)])
      c.strokeStyle = 'rgba(220,232,250,0.8)'
      c.lineWidth = Math.max(1, B.d(2))
      c.beginPath()
      c.moveTo(B.x(70), B.y(350))
      c.quadraticCurveTo(B.x(72), B.y(388), B.x(102), B.y(406))
      c.stroke()
      c.restore()
    })
    mod(o, 'kw', '浮动胶囊', () => {
      const kw = listOf(t('kw')).slice(0, FLOAT09.length)
      const ink = pcol(o, 'ink', '字色', INK)
      const look = whiteLook(o, B, 'pillCol', '胶囊颜色')
      const disc: [string, string] = ['#2C5FC0', NAVY]
      kw.forEach((s, i) => {
        const p = FLOAT09[i]
        const k = ap(o, 0.15 + i * 0.12, 0.5)
        const h = B.d(55)
        const y = B.y(p.y) + bob(o, 3.5 + i * 0.4, i * 0.33, B.d(4))
        const w = h * 1.02 + textW(g, s, HEI((h * 0.36) / g.u, ink, 700)) + h * 0.4
        const x0 = p.right ? B.x(p.x) - w : B.x(p.x)
        pop(g, k, x0 + w / 2, y, () => discPill(g, s, p.icon, x0, y, h, ink, look, disc))
      })
    })
    mod(o, 'bar', '层叠物料栏', () => {
      const k = ap(o, 0.3, 0.6)
      if (k <= 0) return
      const layers: Array<[number, number, number, number, string]> = [
        [50, 500, 504, 670, '#BDD0EA'],
        [35, 488, 488, 662, '#D3E0F2'],
        [19, 477, 470, 655, pcol(o, 'barCol', '面板颜色', '#EAF0F9')]
      ]
      layers.forEach(([x0, y0, x1, y1, col], j) => {
        const kk = clamp(k * 1.6 - (2 - j) * 0.15, 0, 1)
        rise(g, kk, B.d(30), () => card(g, B.x(x0), B.y(y0), B.x(x1) - B.x(x0), B.y(y1) - B.y(y0), B.k(18), { fill: col, sheen: 0.2, edge: 'rgba(255,255,255,0.85)', edgeW: B.k(1.6), shadow: 'rgba(0,0,0,0.35)', blur: B.k(16), oy: B.k(4) }, 1))
      })
      const items = listOf(t('bar')).slice(0, BAR09.length)
      const ink = pcol(o, 'ink', '字色', INK)
      const look = softLook(o, B, 'pillCol', '胶囊颜色')
      items.forEach((s, i) => {
        const [x0, cy, w, icon] = BAR09[i]
        const kk = clamp((k - 0.3 - i * 0.1) / 0.5, 0, 1)
        if (kk <= 0) return
        const y = B.y(cy)
        const h = B.d(60)
        // 胶囊宽横屏里跟着拉开变宽（9:16 = w）
        const pw = B.wd(x0, x0 + w)
        pop(g, kk, B.x(x0) + pw / 2, y, () => {
          card(g, B.x(x0), y - h / 2, pw, h, B.k(12), look, 1)
          tileIco(g, icon, B.x(x0) + B.d(34), y, B.d(32), '', NAVY)
          line(g, s, B.x(x0) + B.d(62), y + B.d(1), HEI(B.k(21), ink, 700, { align: 'left', maxW: pw - B.d(70) }))
        })
      })
      // 「•••」白圆
      const kk = clamp((k - 0.7) / 0.3, 0, 1)
      pop(g, kk, B.x(462), B.y(607), () => {
        c.save()
        c.shadowColor = 'rgba(30,60,120,0.25)'
        c.shadowBlur = B.d(10)
        c.beginPath()
        c.arc(B.x(462), B.y(607), B.d(26), 0, TAU)
        c.fillStyle = '#FFFFFF'
        c.fill()
        c.restore()
        for (const dx of [-9, 0, 9]) {
          c.beginPath()
          c.arc(B.x(462 + dx), B.y(607), B.d(3.2), 0, TAU)
          c.fillStyle = INK
          c.fill()
        }
      })
    })
  }
})

