/**
 * 排版 · 口播出镜 P31（「排版参考1/排版/Tnhrq.jpg」：12 种竖版口播视频模板，深藏青底 + 圆形人像）。
 * 每张卡上方的「1. 大圆形人像中心 + 四个浮动关键词气泡」这类编号 + 说明是图集自己的标注，不做进画面；
 * 卡片外面那圈亮边圆角框是图集的格子，也不画。
 *
 * 版面：每张卡放大 2 倍（_tmp_pb/p31/cNN.png），去掉外框（x0 / y0），量法见 talkKit.ts。这几张卡接近正方形，
 * 9:16 下多出来的高大半放在上下（平台顶栏 / 字幕区），格子之间只插一点；横屏多出来的宽放在两边和人像旁边那道缝。
 * 人物格 = 口播主画面（role face 按人脸取景，ring false 框自己画）；素材格 = 上层轨道，没放素材时露出底层的占位。
 * 参考图里偏一点的地方（生成图的误差：圆画成略扁的椭圆、两张并排的卡一宽一窄）一律按正圆 / 等宽做。
 * 11 号原图没有人像（两张并排素材）：左边那张做人像格。
 */
import { TAU, clamp, rgba, rrSub } from '../stickerPack/kit'
import { line, noShadow, textW } from './els'
import {
  HEI,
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
  iconBar,
  listOf,
  mod,
  navyBg,
  outside,
  pairsOf,
  pcol,
  pop,
  rise,
  rule,
  slideIn,
  slot,
  talk
} from './talkKit'

/** 深藏青底（参考取色：左上 #0F2E5C、中间 #08264E、右下 #02224A） */
const BG1 = '#0B2C59'
const BG2 = '#03214A'
const GLOW = '#1C4D90'
/** 浅色胶囊 / 卡片上的字（近黑藏青）、胶囊底（淡紫白 #D3DCEC）、卡片底（#E1E6F2）、人像粗白边 */
const INK = '#0A1430'
const PILL = '#D6DEED'
const CARD = '#E3E8F2'
const RING = '#DDE3EB'
/** 人像后面那块浅灰蓝（参考人像底色 #A9AEBA；抠好的透明人像时露出来） */
const BACK: [string, string] = ['#BCC3CF', '#9EA8B7']
/** 点阵 */
const DOT = '#C9D9F2'

const face = (x: Partial<RefCell> = {}): Partial<RefCell> => ({ role: 'face', ring: false, anim: 'none', ...x })

/** 深藏青底：上下渐变 + 几团蓝光（glows：[参考 x, 参考 y, 半径, 浓度]） */
function bg(o: O, B: BM, glows: Array<[number, number, number, number]>, top = BG1, bottom = BG2, glow = GLOW): void {
  navyBg(o, B, glows, top, bottom, glow)
}

/** 人像圈：浅色粗边 + 一层淡蓝外发光（跟着人物格走） */
function ring(o: O, g: G, B: BM, i = 0, lw = 5, glow = 0.35, avoid: number[] = []): void {
  cellRing(o, g, i, pcol(o, 'ringCol', '人像描边', RING), B.k(lw), ap(o, 0, 0.5), glow > 0 ? rgba('#86AEEE', glow) : '', B.k(16), 0, avoid)
}

/** 浅色胶囊 / 卡片：淡紫白底、白细边、深色落影 */
function lite(o: O, B: BM, key = 'pillCol', label = '胶囊颜色', fill = PILL): CardLook {
  return { fill: pcol(o, key, label, fill), sheen: 0.16, edge: 'rgba(255,255,255,0.85)', edgeW: B.k(2), shadow: 'rgba(0,0,0,0.38)', blur: B.k(16), oy: B.k(4) }
}

/** 深色玻璃托板（半透明藏青 + 浅蓝细边） */
function glassLook(B: BM, fill = 'rgba(14,40,86,0.55)'): CardLook {
  return { dark: true, fill, sheen: 0.06, edge: 'rgba(150,180,232,0.38)', edgeW: B.k(2), shadow: 'rgba(0,0,0,0.35)', blur: B.k(18), oy: B.k(4) }
}

/** 素材格外面一圈细亮边（跟着格子走） */
function assetEdge(o: O, g: G, B: BM, idx: number[], col = 'rgba(225,234,250,0.75)', lw = 2, k = 1): void {
  for (const i of idx) cellRing(o, g, i, col, B.k(lw), k)
}

/** 底部暗色山形剪影（01）：画面底边往上 h（参考像素）两层起伏 */
function hills(o: O, B: BM, h: number): void {
  const c = o.c
  const H = B.d(h)
  const layers: Array<[string, number, number, number]> = [
    ['rgba(48,92,160,0.20)', 0.95, 0.3, 1.6],
    ['rgba(20,52,108,0.45)', 0.6, 1.9, 1.15]
  ]
  for (const [col, amp, ph, fr] of layers) {
    c.beginPath()
    c.moveTo(0, o.h)
    const n = 32
    for (let j = 0; j <= n; j += 1) {
      const x = (o.w * j) / n
      const y = o.h - H * amp * (0.55 + 0.45 * Math.sin((j / n) * TAU * fr + ph)) * (0.6 + 0.4 * Math.sin((j / n) * TAU * 0.5 + ph * 2))
      c.lineTo(x, y)
    }
    c.lineTo(o.w, o.h)
    c.closePath()
    c.fillStyle = col
    c.fill()
  }
}

/** 一团圆形点阵（01 左下）：中心 cx, cy、半径 R（像素），点距 gap、点半径 r（像素），边上渐隐 */
function blobDots(g: G, cx: number, cy: number, R: number, gap: number, r: number, col: string, k: number): void {
  if (k <= 0) return
  const c = g.c
  c.save()
  // 乘在原有透明度上（元件不透明度 / 整体淡入淡出），不能直接覆盖
  const a0 = c.globalAlpha
  c.fillStyle = col
  const n = Math.ceil(R / gap)
  for (let i = -n; i <= n; i += 1) {
    for (let j = -n; j <= n; j += 1) {
      const x = cx + i * gap
      const y = cy + j * gap
      const d = Math.hypot(i * gap, j * gap * 1.15) / R
      if (d > 1) continue
      const kk = clamp(k * 2.2 - d * 1.2, 0, 1)
      if (kk <= 0) continue
      c.globalAlpha = a0 * kk * (1 - d * d * 0.55)
      c.beginPath()
      c.arc(x, y, r, 0, TAU)
      c.fill()
    }
  }
  c.restore()
}

/** 阶梯点阵（09 / 11 右下）：每排点数 rows（右对齐到 xr），第一排中线 y0（像素） */
function stairDots(g: G, xr: number, y0: number, rows: number[], gap: number, r: number, col: string, k: number): void {
  if (k <= 0) return
  const c = g.c
  c.save()
  const a0 = c.globalAlpha
  c.fillStyle = col
  rows.forEach((n, j) => {
    const kk = clamp(k * 2 - j * 0.18, 0, 1)
    if (kk <= 0) return
    c.globalAlpha = a0 * kk * 0.85
    c.beginPath()
    for (let i = 0; i < n; i += 1) {
      const x = xr - i * gap
      c.moveTo(x + r, y0 + j * gap)
      c.arc(x, y0 + j * gap, r, 0, TAU)
    }
    c.fill()
  })
  c.restore()
}

/** 「——●——」分隔（05 / 07）：cx 中心、y 中线、半宽 hw、圆点半径 r（像素） */
function dotRule(g: G, cx: number, y: number, hw: number, r: number, col: string, k: number): void {
  if (k <= 0) return
  const gap = r * 3.2
  rule(g, cx - gap, y, cx - gap - (hw - gap) * k, y, col, 0.16 * (r / g.u) * 0.9, 1)
  rule(g, cx + gap, y, cx + gap + (hw - gap) * k, y, col, 0.16 * (r / g.u) * 0.9, 1)
  const c = g.c
  c.save()
  c.globalAlpha *= clamp(k * 2, 0, 1)
  c.beginPath()
  c.arc(cx, y, r, 0, TAU)
  c.fillStyle = col
  c.fill()
  c.restore()
}

/** 圆人像外面一圈白色柔光（10，画在人物格下面：圈里被人像盖住，圈外露出平滑渐隐的白光）：width 像素 */
function softHalo(o: O, i: number, col: string, width: number, k: number): void {
  const q = o.cells[i]
  if (!q || k <= 0) return
  const c = o.c
  const cx = q.x + q.w / 2
  const cy = q.y + q.h / 2
  const R = Math.min(q.w, q.h) / 2
  const gr = c.createRadialGradient(cx, cy, R * 0.96, cx, cy, R + width)
  gr.addColorStop(0, rgba(col, 0.92))
  gr.addColorStop(0.3, rgba(col, 0.55))
  gr.addColorStop(0.65, rgba(col, 0.18))
  gr.addColorStop(1, rgba(col, 0))
  c.save()
  c.globalAlpha *= clamp(k * 1.5, 0, 1)
  c.beginPath()
  c.arc(cx, cy, R + width, 0, TAU)
  c.fillStyle = gr
  c.fill()
  c.restore()
}

/** 圆环线稿图标（04 胶囊、10 底栏）：细圆环 + 里面一个小线稿 */
function ringIco(g: G, kind: Glyph, x: number, y: number, r: number, col: string, lw: number): void {
  const c = g.c
  c.save()
  c.beginPath()
  c.arc(x, y, r, 0, TAU)
  c.strokeStyle = col
  c.lineWidth = Math.max(1, lw)
  c.stroke()
  c.restore()
  glyph(g, kind, x, y, (r / g.u) * 0.56, col, { lw: (lw / g.u) * 0.95 })
}

// ═══════════════════════════════════════════════════════════════════
// 01 大圆形人像中心 + 四个浮动关键词气泡（c01，490 × 538，外框到 x 8 / y 10）
// 中间一个大圆人像（浅色粗边），四角各一个淡紫白气泡（线稿图标 + 粗字，小尾巴指着人像），左下一团点阵，底下暗色山形
// ═══════════════════════════════════════════════════════════════════
/** 气泡：x = 外沿（左边的写左沿、右边的写右沿），y 中线、h 高；tail 尾巴在下沿 b / 上沿 t（靠人像那一头） */
const BUB: Array<{ x: number; y: number; h: number; left: boolean; tail: 't' | 'b'; icon: Glyph }> = [
  { x: 24, y: 91, h: 54, left: true, tail: 'b', icon: 'star' },
  { x: 476, y: 133, h: 51, left: false, tail: 'b', icon: 'bars' },
  { x: 16, y: 296, h: 52, left: true, tail: 'b', icon: 'checkRing' },
  { x: 470, y: 394, h: 53, left: false, tail: 't', icon: 'bulb' }
]

/**
 * 气泡胶囊：胶囊 + 一个小尾巴（尖朝外斜）+ 左边线稿图标 + 粗字，宽按字算。x 外沿、cy 中线、h 高（像素）；
 * left = 气泡在人像左边（x 是左沿、尾巴在右头），否则 x 是右沿、尾巴在左头
 */
function bubble(g: G, s: string, icon: Glyph, x: number, cy: number, h: number, left: boolean, tail: 't' | 'b', ink: string, look: CardLook): void {
  const c = g.c
  const S = h * 0.44
  const t = HEI(S / g.u, ink, 800, { align: 'left' })
  const w = h * 1.08 + textW(g, s, t) + h * 0.38
  const x0 = left ? x : x - w
  const y0 = cy - h / 2
  const L = h * 0.34
  const bx = left ? x0 + w - h * 0.6 : x0 + h * 0.6
  const dir = left ? 1 : -1
  const bot = tail === 'b'
  const by = bot ? y0 + h - 0.5 : y0 + 0.5
  const ty = bot ? by + L : by - L
  const a: [number, number] = [bx - L * (dir > 0 ? 0.75 : 0.25), by]
  const b: [number, number] = [bx + L * (dir > 0 ? 0.25 : 0.75), by]
  const tip: [number, number] = [bx + dir * L * 0.42, ty]
  // 胶囊和尾巴同为顺时针，nonzero 填成一块
  const path = (): void => {
    c.beginPath()
    rrSub(c, x0, y0, w, h, h / 2)
    const [p, q] = bot ? [a, b] : [b, a]
    c.moveTo(p[0], p[1])
    c.lineTo(q[0], q[1])
    c.lineTo(tip[0], tip[1])
    c.closePath()
  }
  const fill = look.fill ?? PILL
  c.save()
  if (look.shadow) {
    c.shadowColor = look.shadow
    c.shadowBlur = (look.blur ?? 2) * g.u
    c.shadowOffsetY = (look.oy ?? 0.6) * g.u
  }
  path()
  c.fillStyle = fill
  c.fill()
  noShadow(c)
  // 描边描两倍宽再盖一遍底色：只留下外轮廓那半圈（胶囊和尾巴接缝不露线）
  if (look.edge) {
    path()
    c.strokeStyle = look.edge
    c.lineWidth = Math.max(1, (look.edgeW ?? 0.12) * g.u * 2)
    c.lineJoin = 'round'
    c.stroke()
    path()
    c.fillStyle = fill
    c.fill()
  }
  if (look.sheen) {
    const gr = c.createLinearGradient(0, y0, 0, y0 + h)
    gr.addColorStop(0, `rgba(255,255,255,${look.sheen})`)
    gr.addColorStop(0.55, 'rgba(255,255,255,0)')
    c.beginPath()
    rrSub(c, x0, y0, w, h, h / 2)
    c.fillStyle = gr
    c.fill()
  }
  c.restore()
  glyph(g, icon, x0 + h * 0.56, cy, (h * 0.24) / g.u, ink, { lw: (h * 0.05) / g.u })
  line(g, s, x0 + h * 1.08, cy + S * 0.04, { ...t, maxW: Math.max(S, w - h * 1.3) })
}

talk({
  id: 'p31-bubbles',
  name: '圆人像·四气泡关键词',
  board: {
    x0: 8,
    y0: 10,
    W: 474,
    H: 518,
    // 9:16 多出来的高：上下各一大份，人像中线一小份（上下两排气泡跟着往外让一点）
    gy: [
      [10, 1.1],
      [250, 0.5],
      [528, 1.0]
    ],
    // 横屏 / 方屏多出来的宽：两边各一份，人像中线一小份（左右两列气泡往外让）
    gx: [
      [8, 1],
      [247, 0.6],
      [482, 1]
    ]
  },
  texts: [['kw', '气泡关键词（/ 分隔：左上 / 右上 / 左下 / 右下）', '干货分享/提升自己/实用技巧/成长思维']],
  cells: [bcircle(247, 250, 268, face())],
  under: (o, B) => {
    bg(o, B, [
      [247, 250, 300, 0.5],
      [40, 30, 240, 0.4]
    ])
    hills(o, B, 95)
    cellFill(o, 0, BACK[0], BACK[1])
  },
  over: (o, t, g, B) => {
    ring(o, g, B)
    mod(o, 'dots', '点阵', () => blobDots(g, B.x(90), B.y(430), B.d(62), B.d(12.8), B.d(2.3), pcol(o, 'dotCol', '点阵颜色', DOT), ap(o, 0.1, 0.8)))

    mod(o, 'kw', '气泡关键词', () => {
      const kw = listOf(t('kw')).slice(0, BUB.length)
      const ink = pcol(o, 'ink', '字色', INK)
      const look = lite(o, B)
      kw.forEach((s, i) => {
        const b = BUB[i]
        const k = ap(o, 0.15 + i * 0.12, 0.5)
        const x = B.x(b.x)
        const y = B.y(b.y) + bob(o, 3.6 + i * 0.4, i * 0.27, B.d(4))
        pop(g, k, x + (b.left ? B.d(80) : -B.d(80)), y, () => bubble(g, s, b.icon, x, y, B.d(b.h), b.left, b.tail, ink, look))
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 02 圆形人像左侧 + 右侧竖向素材堆叠（c02，488 × 538）
// 左边一个椭圆人像（浅色粗边），右边三张浅色按键卡（浅蓝描边）：左边一张素材图、右边粗标题 + 两行说明
// ═══════════════════════════════════════════════════════════════════
const STK = [45, 188, 334]
const STK_H = [127, 130, 131]

/** 浅色按键卡（02）：浅灰白渐变 + 浅蓝粗描边 + 里面一圈白高光 */
function keyCard(o: O, g: G, B: BM, x: number, y: number, w: number, h: number): void {
  const c = o.c
  const gr = c.createLinearGradient(0, y, 0, y + h)
  gr.addColorStop(0, '#EEF2F8')
  gr.addColorStop(1, pcol(o, 'cardCol', '卡片颜色', '#DCE3EF'))
  card(g, x, y, w, h, B.k(14), { fill: gr, edge: 'rgba(170,190,228,0.95)', edgeW: B.k(3.5), shadow: 'rgba(0,0,0,0.42)', blur: B.k(18), oy: B.k(5) }, 1)
  card(g, x + B.d(3.5), y + B.d(3.5), w - B.d(7), h - B.d(7), B.k(11), { fill: 'rgba(0,0,0,0)', edge: 'rgba(255,255,255,0.8)', edgeW: B.k(1.4) }, 1)
}

talk({
  id: 'p31-oval-stack',
  name: '椭圆人像·右侧素材堆叠',
  board: {
    x0: 8,
    y0: 10,
    W: 472,
    H: 518,
    // 9:16：上下各一大份，三张卡之间各一小份（卡片往上下散开，人像不拉伸）
    gy: [
      [10, 1.1],
      [180, 0.22],
      [326, 0.22],
      [528, 1.0]
    ],
    gx: [
      [8, 1],
      [245, 0.7],
      [480, 1]
    ]
  },
  texts: [['cards', '素材卡（标题 说明一 说明二|…）', '思维导图 结构清晰 逻辑拆解|数据图表 直观呈现 说服力强|案例拆解 真实场景 落地应用']],
  rounds: [['roundSub', '素材圆角', 1.4]],
  cells: [
    bc(17, 88, 226, 274, face({ clip: 'circle' }), 'y'),
    ...STK.map((y, i) => bc(262, y + 13, 78, STK_H[i] - 26, { roundKey: 'roundSub' }))
  ],
  under: (o, B, g) => {
    bg(o, B, [
      [130, 225, 260, 0.45],
      [360, 250, 240, 0.3]
    ])
      // 按键卡托着素材（跟着素材格走）
      ;[1, 2, 3].forEach((i, j) => {
        const q = o.cells[i]
        if (!q) return
        const y = q.y - B.d(13)
        keyCard(o, g, B, q.x - B.d(14), y, B.d(218), B.d(STK_H[j]))
      })
    slot(o, g, 1, false, 'mindmap')
    slot(o, g, 2, false, 'chart')
    slot(o, g, 3, false, 'image')
    cellFill(o, 0, BACK[0], BACK[1])
  },
  over: (o, t, g, B) => {
    ring(o, g, B, 0, 4.5)
    mod(o, 'cards', '素材卡文字', () => {
      const rows = listOf(t('cards')).slice(0, 3)
      const ink = pcol(o, 'ink', '字色', INK)
      rows.forEach((row, j) => {
        const q = o.cells[j + 1]
        if (!q) return
        const [h, ...rest] = row.split(/\s+/)
        const k = ap(o, 0.12 + j * 0.13, 0.5)
        const top = q.y - B.d(13)
        const x = q.x + q.w + B.d(12)
        const mw = q.x - B.d(14) + B.d(218) - x - B.d(10)
        slideIn(g, k, B.d(36), () => {
          line(g, h, x, top + B.d(34), HEI(B.k(25), ink, 800, { align: 'left', maxW: mw }))
          rest.slice(0, 2).forEach((s, r) => line(g, s, x, top + B.d(69 + r * 32), HEI(B.k(20.5), ink, 600, { align: 'left', maxW: mw })))
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 03 圆形人像上方 + 底部三个素材卡片（c03，486 × 538）
// 上面一个圆人像（浅色粗边），下面一块深色玻璃托板托着三张浅色卡：上半素材（参考是视频 / 手机 / 喇叭插画）、粗标题、说明
// ═══════════════════════════════════════════════════════════════════
const C03 = [24, 175, 326]

talk({
  id: 'p31-top-cards',
  name: '圆人像居上·底部三素材卡',
  board: {
    x0: 8,
    y0: 10,
    W: 470,
    H: 518,
    // 9:16：上下各一大份，人像和托板之间一份
    gy: [
      [10, 1.1],
      [296, 0.6],
      [528, 0.9]
    ],
    // 横屏：两边各一份，三张卡之间各一小份（托板跟着变宽）
    gx: [
      [8, 1],
      [170, 0.25],
      [320, 0.25],
      [478, 1]
    ]
  },
  texts: [['cards', '三张卡（标题 说明/…）', '短视频脚本 5步法/涨粉策略 高增长技巧/内容选题 热门角度']],
  rounds: [['roundSub', '素材圆角', 1.2]],
  cells: [bcircle(244, 156, 254, face()), ...C03.map((x) => bc(x + 12, 324, 116, 96, { roundKey: 'roundSub' }))],
  under: (o, B, g) => {
    bg(o, B, [
      [244, 156, 240, 0.5],
      [244, 420, 300, 0.3]
    ])
    mod(o, 'panel', '玻璃托板', () => card(g, B.x(12), B.y(300), B.x(476) - B.x(12), B.y(520) - B.y(300), B.k(16), glassLook(B, pcol(o, 'panelCol', '托板颜色', 'rgba(14,40,86,0.55)')), ap(o, 0, 0.5)))
      // 浅色卡托着素材（跟着素材格走：卡比素材四周各大 12、下面多出标题 / 说明）
      ;[1, 2, 3].forEach((i) => {
        const q = o.cells[i]
        if (q) card(g, q.x - B.d(12), q.y - B.d(12), q.w + B.d(24), B.d(200), B.k(12), lite(o, B, 'cardCol', '卡片颜色', CARD), 1)
      })
    slot(o, g, 1, false, 'video')
    slot(o, g, 2, false, 'phone')
    slot(o, g, 3, false, 'megaphone')
    cellFill(o, 0, BACK[0], BACK[1])
  },
  over: (o, t, g, B) => {
    ring(o, g, B)
    mod(o, 'labels', '卡片文字', () => {
      const rows = pairsOf(t('cards')).slice(0, 3)
      const ink = pcol(o, 'ink', '字色', INK)
      rows.forEach(([a, b], j) => {
        const q = o.cells[j + 1]
        if (!q) return
        const k = ap(o, 0.2 + j * 0.12, 0.5)
        const cx = q.x + q.w / 2
        rise(g, k, B.d(20), () => {
          line(g, a, cx, q.y - B.d(12) + B.d(132), HEI(B.k(24), ink, 800, { align: 'center', maxW: q.w + B.d(16) }))
          line(g, b, cx, q.y - B.d(12) + B.d(170), HEI(B.k(20), ink, 600, { align: 'center', maxW: q.w + B.d(16) }))
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 04 圆形人像中心 + 环绕关键词（c04，490 × 488）
// 中间圆人像（浅色粗边），外面三道同心白虚线圆（慢慢转）+ 几颗亮点，五个淡紫白胶囊（圆环线稿图标 + 粗字）贴着轨道
// ═══════════════════════════════════════════════════════════════════
/** 五个胶囊中心（参考像素）、图标 */
const ORB: Array<[number, number, Glyph]> = [
  [90, 95, 'target'],
  [377, 97, 'bolt'],
  [414, 240, 'bulb'],
  [90, 350, 'flag'],
  [377, 378, 'run']
]
const ORB_DOTS: Array<[number, number]> = [
  [270, 203],
  [180, 203],
  [90, 142],
  [315, 172],
  [140, 172]
]

talk({
  id: 'p31-orbit-five',
  name: '圆人像·环绕五关键词',
  // 横屏 / 方屏：横向拉开到 1.45 倍（关键词胶囊往两边走，三道轨道跟着变成扁椭圆、亮点跟着轨道走，人像不变）
  board: { x0: 8, y0: 8, W: 474, H: 472, wide: { fx: 1.45 } },
  texts: [['kw', '关键词（/ 分隔：左上 / 右上 / 右 / 左下 / 右下）', '专注/效率/复盘/坚持/行动']],
  cells: [bcircle(236, 238, 232, face())],
  under: (o, B) => {
    bg(o, B, [
      [236, 238, 280, 0.5],
      [60, 40, 200, 0.3]
    ])
    cellFill(o, 0, BACK[0], BACK[1])
  },
  over: (o, t, g, B) => {
    const c = o.c
    ring(o, g, B)
    mod(o, 'orbit', '虚线轨道', () => {
      const k = ap(o, 0, 1)
      if (k <= 0) return
      const col = pcol(o, 'orbitCol', '轨道颜色', 'rgba(200,218,245,0.75)')
      const [x, y] = B.p(236, 238)
      const rot = o.thumb ? 0 : o.t * 0.25
      outside(o, [0], () => {
        ;[203, 172, 142].forEach((r, i) => {
          const R = B.d(r)
          // 虚线一圈一圈画出来，转向错开
          c.save()
          c.setLineDash([B.d(i === 1 ? 4 : 7), B.d(i === 1 ? 5 : 6)])
          c.lineDashOffset = (i % 2 ? 1 : -1) * rot * R
          c.beginPath()
          const a1 = -Math.PI / 2 + TAU * clamp(k * 1.2 - i * 0.1, 0, 1)
          // 横屏 / 方屏：轨道横半径跟着拉开（变扁椭圆）
          if (B.land) c.ellipse(x, y, B.wd(236 - r, 236 + r) / 2, R, 0, -Math.PI / 2, a1)
          else c.arc(x, y, R, -Math.PI / 2, a1)
          c.strokeStyle = col
          c.lineWidth = Math.max(1, B.d(i === 1 ? 1.6 : 2.2))
          c.stroke()
          c.restore()
        })
        ORB_DOTS.forEach(([a, r], i) => {
          const kk = clamp((k - 0.4 - i * 0.08) / 0.3, 0, 1)
          if (kk <= 0) return
          const an = (a * Math.PI) / 180 + (i % 2 ? -rot : rot) * 0.4
          c.beginPath()
          c.arc(x + Math.cos(an) * (B.land ? B.wd(236 - r, 236 + r) / 2 : B.d(r)), y + Math.sin(an) * B.d(r), B.d(4.5) * kk, 0, TAU)
          c.fillStyle = '#A9C6EE'
          c.shadowColor = 'rgba(150,190,255,0.8)'
          c.shadowBlur = B.d(8)
          c.fill()
          noShadow(c)
        })
      })
    })

    mod(o, 'kw', '环绕关键词', () => {
      const kw = listOf(t('kw')).slice(0, ORB.length)
      const ink = pcol(o, 'ink', '字色', INK)
      const look = lite(o, B)
      kw.forEach((s, i) => {
        const [rx, ry, icon] = ORB[i]
        const k = ap(o, 0.2 + i * 0.1, 0.5)
        const [x, y0] = B.p(rx, ry)
        const y = y0 + bob(o, 3.8 + i * 0.35, i * 0.31, B.d(3.5))
        pop(g, k, x, y, () => {
          const S = B.k(23)
          const h = B.d(47)
          const tw = textW(g, s, HEI(S, ink, 800))
          const w = B.d(54) + tw + B.d(15)
          const x0 = x - w / 2
          card(g, x0, y - h / 2, w, h, h / 2 / g.u, look, 1)
          ringIco(g, icon, x0 + B.d(28), y, B.d(13.5), ink, B.d(2.2))
          line(g, s, x0 + B.d(53), y + S * g.u * 0.04, HEI(S, ink, 800, { align: 'left', maxW: tw + B.d(10) }))
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 05 标题 + 圆形人像居中 + 左右两张素材 + 副标题（c05，488 × 488）
// 上面一行白粗标题，中间圆人像压在左右两张竖素材卡上（浅色细边），下面一行副标题 + 「——●——」
// （参考的标题 / 副标题是生成乱码，换成通用文案）
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p31-title-twin',
  name: '标题·圆人像居中·左右素材',
  board: {
    x0: 8,
    y0: 8,
    W: 472,
    H: 472,
    gy: [
      [8, 1.1],
      [104, 0.35],
      [356, 0.35],
      [480, 1.0]
    ],
    gx: [
      [8, 1],
      [142, 0.3],
      [340, 0.3],
      [480, 1]
    ]
  },
  texts: [
    ['title', '标题', '核心观点分享'],
    ['sub', '副标题', '实用干货 · 建议收藏']
  ],
  rounds: [['roundSub', '素材圆角', 2.2]],
  cells: [bcircle(241, 230, 212, face()), bc(22, 135, 128, 187, { roundKey: 'roundSub' }), bc(332, 135, 128, 187, { roundKey: 'roundSub' })],
  under: (o, B, g) => {
    bg(o, B, [
      [241, 230, 260, 0.5],
      [241, 60, 200, 0.3]
    ])
    slot(o, g, 1, false, 'chart')
    slot(o, g, 2, false, 'image')
    cellFill(o, 0, BACK[0], BACK[1])
  },
  over: (o, t, g, B) => {
    assetEdge(o, g, B, [1, 2], 'rgba(220,232,250,0.7)', 2, ap(o, 0, 0.5))
    ring(o, g, B, 0, 5, 0.4)
    mod(o, 'title', '标题', () =>
      rise(g, ap(o, 0.1, 0.5), B.d(24), () => line(g, t('title'), B.x(241), B.y(72), HEI(B.k(31), pcol(o, 'titleInk', '标题字色', '#FFFFFF'), 800, { align: 'center', maxW: B.d(440), ls: 0.04 })))
    )
    mod(o, 'sub', '副标题', () => {
      const k = ap(o, 0.3, 0.5)
      const col = pcol(o, 'subInk', '副标题字色', '#FFFFFF')
      rise(g, k, B.d(20), () => line(g, t('sub'), B.x(241), B.y(387), HEI(B.k(22), col, 600, { align: 'center', maxW: B.d(440), ls: 0.06 })))
      dotRule(g, B.x(241), B.y(422), B.d(111), B.d(4.6), pcol(o, 'lineCol', '分隔线颜色', '#DCE6F6'), k)
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 06 圆形人像右侧 + 左侧大关键词列表（c06，486 × 488）
// 左上靶心图标 + 「核心关键词」白粗标题 + 一道灰细线，下面四条淡紫白圆角条（线稿图标 + 粗字），右边椭圆人像
// ═══════════════════════════════════════════════════════════════════
const LIST06 = [133, 214, 294, 374]

talk({
  id: 'p31-keyword-list',
  name: '核心关键词列表·右侧椭圆人像',
  // 参考整组偏右（椭圆贴着右框），版面左沿挪到 15，让左右留白一样
  board: {
    x0: 15,
    y0: 8,
    W: 470,
    H: 472,
    gy: [
      [8, 1.1],
      [120, 0.25],
      [206, 0.15],
      [287, 0.15],
      [367, 0.15],
      [480, 1.0]
    ],
    gx: [
      [15, 1],
      [237, 0.7],
      [485, 1]
    ],
    // 横屏 / 方屏：先横向拉开到 1.4 倍（关键词条跟着变宽，人像往右挪开），剩下的宽照上面的 gx 插
    wide: { fx: 1.4 }
  },
  texts: [
    ['title', '标题', '核心关键词'],
    ['kw', '关键词（/ 分隔）', '目标明确/方法得当/持续执行/复盘优化']
  ],
  cells: [bc(241, 109, 233, 271, face({ clip: 'circle' }), 'y')],
  under: (o, B) => {
    bg(o, B, [
      [358, 245, 240, 0.5],
      [130, 280, 240, 0.3]
    ])
    cellFill(o, 0, BACK[0], BACK[1])
  },
  over: (o, t, g, B) => {
    ring(o, g, B)
    mod(o, 'title', '标题', () => {
      const k = ap(o, 0.05, 0.5)
      const col = pcol(o, 'titleInk', '标题字色', '#FFFFFF')
      slideIn(g, k, -B.d(30), () => {
        glyph(g, 'target', B.x(55), B.y(72), B.k(19), col, { lw: B.k(3) })
        line(g, t('title'), B.x(98), B.y(72), HEI(B.k(30), col, 800, { align: 'left', maxW: B.d(150) }))
      })
      rule(g, B.x(33), B.y(108), B.x(33) + (B.x(253) - B.x(33)) * k, B.y(108), pcol(o, 'lineCol', '细线颜色', '#4C5B78'), B.k(2.4), 1)
    })
    mod(o, 'kw', '关键词列表', () => {
      const kw = listOf(t('kw')).slice(0, LIST06.length)
      const ink = pcol(o, 'ink', '字色', INK)
      const icons: Glyph[] = ['target', 'gear', 'smile', 'calendar']
      const look = lite(o, B, 'pillCol', '条目颜色', '#E1E6F1')
      kw.forEach((s, i) => {
        const k = ap(o, 0.15 + i * 0.12, 0.5)
        const y0 = B.y(LIST06[i])
        const y1 = B.y(LIST06[i] + 66)
        const cy = (y0 + y1) / 2
        slideIn(g, k, -B.d(40), () => {
          card(g, B.x(27), cy - B.d(33), B.wd(27, 233), B.d(66), B.k(14), look, 1)
          glyph(g, icons[i], B.x(62), cy, B.k(14), ink, { lw: B.k(2.4) })
          line(g, s, B.x(103), cy + B.d(1), HEI(B.k(25), ink, 800, { align: 'left', maxW: B.d(122) }))
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 07 圆形人像下方 + 顶部素材展示（c07，490 × 464）
// 左上「素材展示」白粗字，下面一排四张圆角素材，圆人像压在素材行下沿，底下一行白粗关键词 + 「——●——」
// ═══════════════════════════════════════════════════════════════════
const T07 = [0, 1, 2, 3].map((i) => 24 + i * 113.5)

talk({
  id: 'p31-asset-strip',
  name: '顶部四素材·圆人像居下',
  board: {
    x0: 8,
    y0: 8,
    W: 474,
    H: 448,
    // 9:16：上下各一大份，素材行中间一份（素材变高），素材和人像、人像和关键词之间各一小份
    gy: [
      [8, 1.0],
      [122, 0.55],
      [372, 0.3],
      [456, 1.0]
    ],
    gx: [
      [8, 1],
      [135, 0.2],
      [248.5, 0.2],
      [362, 0.2],
      [482, 1]
    ]
  },
  texts: [
    ['title', '标题', '素材展示'],
    ['kw', '底部关键词', '干货分享 · 提升认知 · 落地实践']
  ],
  rounds: [['roundSub', '素材圆角', 1.6]],
  cells: [bcircle(245, 270, 204, face()), ...T07.map((x) => bc(x, 66, 105.5, 112, { roundKey: 'roundSub' }, 'y'))],
  under: (o, B, g) => {
    bg(o, B, [
      [245, 270, 240, 0.5],
      [245, 120, 300, 0.3]
    ])
    const icons: Glyph[] = ['book', 'chart', 'bulb', 'leaf']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
    cellFill(o, 0, BACK[0], BACK[1])
  },
  over: (o, t, g, B) => {
    assetEdge(o, g, B, [1, 2, 3, 4], 'rgba(220,232,250,0.65)', 1.6, ap(o, 0, 0.5))
    ring(o, g, B, 0, 5, 0.4)
    mod(o, 'title', '标题', () =>
      slideIn(g, ap(o, 0.05, 0.5), -B.d(24), () => line(g, t('title'), B.x(28), B.y(42), HEI(B.k(28), pcol(o, 'titleInk', '标题字色', '#FFFFFF'), 800, { align: 'left', maxW: B.d(300) })))
    )
    mod(o, 'kw', '底部关键词', () => {
      const k = ap(o, 0.3, 0.5)
      rise(g, k, B.d(20), () => line(g, t('kw'), B.x(245), B.y(407), HEI(B.k(26), pcol(o, 'kwInk', '关键词字色', '#FFFFFF'), 800, { align: 'center', maxW: B.d(450) })))
      dotRule(g, B.x(244), B.y(438), B.d(101), B.d(4.6), pcol(o, 'lineCol', '分隔线颜色', '#DCE6F6'), k)
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 08 双圆形蒙版（人像 + 小素材）（c08，488 × 464）
// 左上大圆人像、右下小圆素材（都是浅色粗边），两道白虚线从大圆绕到小圆，小圆右边白粗标题 + 两行白字
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p31-dual-circle',
  name: '双圆·人像 + 小圆素材',
  board: {
    x0: 8,
    y0: 8,
    W: 472,
    H: 448,
    // 9:16：上下各一大份，两圆之间一小份（小圆往下让）
    gy: [
      [8, 1.1],
      [262, 0.25],
      [456, 1.0]
    ],
    gx: [
      [8, 1],
      [250, 0.4],
      [480, 1]
    ]
  },
  texts: [
    ['title', '标题', '灵感来源'],
    ['lines', '说明（/ 分隔）', '记录想法/捕捉灵感']
  ],
  cells: [bcircle(138, 160, 240, face()), bcircle(277, 297, 146)],
  under: (o, B, g) => {
    bg(o, B, [
      [138, 160, 240, 0.5],
      [300, 300, 200, 0.3]
    ])
    slot(o, g, 1, false, 'notebook')
    cellFill(o, 0, BACK[0], BACK[1])
  },
  over: (o, t, g, B) => {
    const a = o.cells[0]
    const b = o.cells[1]
    ring(o, g, B, 1, 4.5, 0.3)
    ring(o, g, B, 0)
    mod(o, 'links', '虚线连线', () => {
      if (!a || !b) return
      const k = ap(o, 0.1, 0.8)
      if (k <= 0) return
      const c = o.c
      const col = pcol(o, 'linkCol', '连线颜色', 'rgba(220,232,250,0.85)')
      const ra = a.w / 2
      const ax = a.x + ra
      const ay = a.y + ra
      const rb = b.w / 2
      const bx = b.x + rb
      const by = b.y + rb
      outside(o, [0, 1], () => {
        c.save()
        c.setLineDash([B.d(7), B.d(6)])
        c.lineDashOffset = o.thumb ? 0 : -o.t * B.d(10)
        c.strokeStyle = col
        c.lineWidth = Math.max(1, B.d(2.4))
        c.globalAlpha *= clamp(k * 1.5, 0, 1)
        // 一道：大圆右边往右，弯下来落到小圆顶上
        const x1 = bx + rb * 0.32
        c.beginPath()
        c.moveTo(ax + ra * 0.92, ay - ra * 0.08)
        c.bezierCurveTo(x1 + B.d(8), ay - ra * 0.12, x1 + B.d(4), ay + ra * 0.15, x1, by - rb * 0.95)
        c.stroke()
        // 一道：大圆底下往下，弯过来落到小圆左边
        c.beginPath()
        c.moveTo(ax + ra * 0.18, ay + ra * 0.98)
        c.bezierCurveTo(ax + ra * 0.15, by + rb * 0.25, ax + ra * 0.3, by + rb * 0.32, bx - rb * 0.95, by + rb * 0.25)
        c.stroke()
        c.restore()
      })
    })
    mod(o, 'text', '右侧文字', () => {
      if (!b) return
      const k = ap(o, 0.3, 0.5)
      const x = b.x + b.w + B.d(14)
      const cy = b.y + b.h / 2
      const mw = Math.max(B.d(60), o.w - x - B.d(10))
      const col = pcol(o, 'textInk', '字色', '#FFFFFF')
      slideIn(g, k, B.d(30), () => {
        line(g, t('title'), x, cy - B.d(42), HEI(B.k(23.5), col, 800, { align: 'left', maxW: mw }))
        listOf(t('lines'))
          .slice(0, 3)
          .forEach((s, r) => line(g, s, x, cy + B.d(1 + r * 40), HEI(B.k(21), col, 600, { align: 'left', maxW: mw })))
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 09 圆形人像 + 斜向关键词标签（c09，486 × 464）
// 左边三条往右上斜的飘带标签（第一条蓝渐变白字、后两条白底深字，左边线稿图标、右头燕尾），右边椭圆人像，右下阶梯点阵
// ═══════════════════════════════════════════════════════════════════
/** 标签中心、长、高（参考像素） */
const TAG09: Array<[number, number, number, number, Glyph]> = [
  [127, 85, 205, 48, 'home'],
  [122, 163, 200, 48, 'mail'],
  [116, 247, 190, 50, 'checkRing']
]

/** 斜飘带标签：中心 cx, cy、长 w、高 h（像素），转 rot 弧度；右头燕尾。fill 底色、ink 字 / 图标色 */
function ribbon(g: G, s: string, icon: Glyph, cx: number, cy: number, w: number, h: number, rot: number, fill: string | CanvasGradient, ink: string, edge: string): void {
  const c = g.c
  c.save()
  c.translate(cx, cy)
  c.rotate(rot)
  const x0 = -w / 2
  const y0 = -h / 2
  const r = h * 0.12
  const notch = h * 0.24
  const path = (): void => {
    c.beginPath()
    c.moveTo(x0 + r, y0)
    c.lineTo(x0 + w, y0)
    c.lineTo(x0 + w - notch, 0)
    c.lineTo(x0 + w, y0 + h)
    c.lineTo(x0 + r, y0 + h)
    c.arcTo(x0, y0 + h, x0, y0 + h - r, r)
    c.lineTo(x0, y0 + r)
    c.arcTo(x0, y0, x0 + r, y0, r)
    c.closePath()
  }
  c.shadowColor = 'rgba(0,0,0,0.4)'
  c.shadowBlur = h * 0.3
  c.shadowOffsetY = h * 0.08
  path()
  c.fillStyle = fill
  c.fill()
  noShadow(c)
  path()
  c.strokeStyle = edge
  c.lineWidth = Math.max(1, h * 0.03)
  c.stroke()
  // 右头一道折痕（飘带折过去那一下）
  c.beginPath()
  c.moveTo(x0 + w - notch * 2.2, y0 + h * 0.08)
  c.lineTo(x0 + w - notch * 2.2, y0 + h * 0.92)
  c.strokeStyle = 'rgba(0,0,0,0.08)'
  c.lineWidth = Math.max(1, h * 0.04)
  c.stroke()
  const S = h * 0.5
  glyph(g, icon, x0 + h * 0.6, 0, (h * 0.24) / g.u, ink, { lw: (h * 0.05) / g.u })
  line(g, s, x0 + h * 1.12, S * 0.04, HEI(S / g.u, ink, 800, { align: 'left', maxW: w - h * 1.12 - notch * 2.4 }))
  c.restore()
}

talk({
  id: 'p31-slant-tags',
  name: '斜向飘带标签·椭圆人像',
  board: {
    x0: 8,
    y0: 8,
    W: 470,
    H: 448,
    gy: [
      [8, 1.1],
      [124, 0.12],
      [205, 0.12],
      [456, 1.0]
    ],
    gx: [
      [8, 1],
      [205, 0.6],
      [478, 1]
    ],
    // 横屏 / 方屏：先横向拉开到 1.3 倍（飘带标签和人像、点阵一起往两边走，标签不变长），剩下的宽照上面的 gx 插
    wide: { fx: 1.3 }
  },
  texts: [['tags', '斜标签（/ 分隔，第一条蓝底）', '高能观点/干货满满/立即行动']],
  cells: [bc(190, 114, 238, 264, face({ clip: 'circle' }), 'y')],
  under: (o, B) => {
    bg(o, B, [
      [308, 246, 250, 0.5],
      [120, 160, 220, 0.3]
    ])
    cellFill(o, 0, BACK[0], BACK[1])
  },
  over: (o, t, g, B) => {
    ring(o, g, B)
    mod(o, 'dots', '点阵', () => stairDots(g, B.x(455), B.y(369), [3, 4, 5, 6, 7], B.d(13.6), B.d(2.5), pcol(o, 'dotCol', '点阵颜色', DOT), ap(o, 0.2, 0.8)))
    mod(o, 'tags', '斜标签', () => {
      const tags = listOf(t('tags')).slice(0, TAG09.length)
      const ink = pcol(o, 'ink', '字色', INK)
      const blue = pcol(o, 'tagBlue', '首条颜色', '#4F86D6')
      const white = pcol(o, 'tagCol', '标签颜色', '#E8ECF4')
      tags.forEach((s, i) => {
        const [rx, ry, w, h, icon] = TAG09[i]
        const k = ap(o, 0.12 + i * 0.13, 0.5)
        const [x, y] = B.p(rx, ry)
        slideIn(g, k, -B.d(50), () => {
          const H = B.d(h)
          let fill: string | CanvasGradient = white
          if (i === 0) {
            const gr = g.c.createLinearGradient(x - B.d(w / 2), y, x + B.d(w / 2), y)
            gr.addColorStop(0, rgba(blue, 1))
            gr.addColorStop(1, '#3E6FC6')
            fill = gr
          }
          ribbon(g, s, icon, x, y, B.d(w), H, -0.15, fill, i === 0 ? '#FFFFFF' : ink, i === 0 ? 'rgba(150,190,250,0.7)' : 'rgba(255,255,255,0.9)')
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 10 柔光大圆人像 + 右侧两张素材卡 + 底部关键词栏（c10，490 × 438）
// 钢蓝底，左边一个大圆人像外面一圈白色柔光；右边两张浅色卡（粗标题 + 说明 + 下半一张素材）；
// 最下面一条半透明浅色栏：四个白线稿图标 + 白字（压在人像下沿上）
// ═══════════════════════════════════════════════════════════════════
const C10 = [44, 190]

talk({
  id: 'p31-halo-cards',
  name: '柔光大圆人像·右侧素材卡·底栏',
  board: {
    x0: 8,
    y0: 8,
    W: 474,
    H: 422,
    gy: [
      [8, 1.1],
      [183, 0.35],
      [326, 0.35],
      [430, 1.0]
    ],
    gx: [
      [8, 1],
      [350, 0.6],
      [482, 1]
    ]
  },
  texts: [
    ['cards', '素材卡（标题 说明/…）', '工具推荐 效率神器/书单推荐 进阶阅读'],
    ['kw', '底栏关键词（/ 分隔）', '学习/成长/思考/分享']
  ],
  rounds: [['roundSub', '素材圆角', 1.2]],
  cells: [bcircle(190, 183, 318, face()), ...C10.map((y) => bc(353, y + 78, 107, 47, { roundKey: 'roundSub' }))],
  under: (o, B, g) => {
    bg(o, B, [
      [190, 183, 330, 0.85],
      [40, 30, 260, 0.6]
    ], '#3D5C88', '#0B2A50', '#9DB4D4')
    // 柔光圈画在人物格下面：人像盖住圈里，圈外的白柔光露出来；两张卡再压在柔光上
    softHalo(o, 0, pcol(o, 'haloCol', '人像柔光', '#FFFFFF'), B.d(48), ap(o, 0, 0.6))
      ;[1, 2].forEach((i) => {
        const q = o.cells[i]
        if (q) card(g, q.x - B.d(8), q.y - B.d(78), B.d(123), B.d(132), B.k(12), lite(o, B, 'cardCol', '卡片颜色', '#EEF0F5'), 1)
      })
    slot(o, g, 1, false, 'pen')
    slot(o, g, 2, false, 'book')
    cellFill(o, 0, '#D2D6DE', '#B9C0CC')
  },
  over: (o, t, g, B) => {
    cellRing(o, g, 0, 'rgba(255,255,255,0.75)', B.k(2.5), ap(o, 0, 0.5))
    mod(o, 'cards', '素材卡文字', () => {
      const rows = pairsOf(t('cards')).slice(0, 2)
      const ink = pcol(o, 'ink', '字色', INK)
      rows.forEach(([a, b], j) => {
        const q = o.cells[j + 1]
        if (!q) return
        const k = ap(o, 0.15 + j * 0.12, 0.5)
        const x = q.x + q.w / 2
        const top = q.y - B.d(78)
        rise(g, k, B.d(16), () => {
          line(g, a, x, top + B.d(29), HEI(B.k(23), ink, 800, { align: 'center', maxW: B.d(112) }))
          line(g, b, x, top + B.d(61), HEI(B.k(20), '#3A4560', 600, { align: 'center', maxW: B.d(112) }))
        })
      })
    })
    mod(o, 'kw', '底栏关键词', () => {
      const kw = listOf(t('kw')).slice(0, 5)
      const icons: Glyph[] = ['heart', 'sprout', 'face', 'share', 'star']
      iconBar(g, kw.map((s, i) => [icons[i], s]), B.x(25), B.x(468), B.y(364), {
        size: B.k(24),
        h: B.k(72),
        ink: pcol(o, 'kwInk', '底栏字色', '#FFFFFF'),
        iconR: B.k(15),
        weight: 700,
        radius: B.k(16),
        look: { fill: pcol(o, 'barCol', '底栏颜色', 'rgba(214,226,244,0.24)'), edge: 'rgba(255,255,255,0.5)', edgeW: B.k(1.6), shadow: 'rgba(0,0,0,0.25)', blur: B.k(14), oy: B.k(3) }
      }, ap(o, 0.3, 0.8))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 11 两张并排圆角方块（c11，488 × 438；原图两张都是素材、没有人像 → 左边那张做人像格）
// 两张等大的圆角方块（白细边），右下阶梯点阵；9:16 下两张一起拉高成竖条
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p31-twin-tiles',
  name: '双圆角方块·人像 + 素材',
  board: {
    x0: 8,
    y0: 8,
    W: 472,
    H: 422,
    // 9:16：方块中间插一大份（两张一起拉高），上下各一份
    gy: [
      [8, 0.9],
      [188, 1.3],
      [430, 0.9]
    ],
    gx: [
      [8, 1],
      [243, 0.3],
      [480, 1]
    ]
  },
  rounds: [
    ['roundMain', '人像圆角', 2.4],
    ['roundSub', '素材圆角', 2.4]
  ],
  // 人像跟着拉高（9:16 下是竖条）不按人脸推近，第 0 格按顺序配最下层轨道
  cells: [bc(24, 76, 209, 224, { anim: 'none', roundKey: 'roundMain' }, 'y'), bc(253, 76, 209, 224, { roundKey: 'roundSub' }, 'y')],
  under: (o, B, g) => {
    bg(o, B, [
      [128, 188, 240, 0.4],
      [357, 188, 240, 0.4]
    ])
    slot(o, g, 1, false, 'image')
    cellFill(o, 0, BACK[0], BACK[1])
  },
  over: (o, _t, g, B) => {
    assetEdge(o, g, B, [0, 1], pcol(o, 'edgeCol', '描边颜色', 'rgba(235,242,252,0.9)'), 2.4, ap(o, 0, 0.5))
    mod(o, 'dots', '点阵', () => stairDots(g, B.x(449), B.y(337), [3, 4, 5, 6, 6], B.d(13.6), B.d(2.5), pcol(o, 'dotCol', '点阵颜色', DOT), ap(o, 0.2, 0.8)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 12 柔和大椭圆人像 + 右侧两张素材卡（c12，486 × 438）
// 左边大椭圆人像（浅色粗边），右边两张浅色卡：上面一张粗标题 + 下面素材，下面一张整张素材
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p31-oval-cards',
  name: '柔和椭圆人像·右侧两素材卡',
  board: {
    x0: 8,
    y0: 8,
    W: 470,
    H: 422,
    gy: [
      [8, 1.1],
      [225, 0.3],
      [430, 1.0]
    ],
    gx: [
      [8, 1],
      [279, 0.6],
      [478, 1]
    ]
  },
  texts: [['title', '上卡标题', '工具推荐']],
  rounds: [['roundSub', '素材圆角', 1.3]],
  cells: [bc(30, 52, 242, 282, face({ clip: 'circle' }), 'y'), bc(296, 122, 152, 88, { roundKey: 'roundSub' }), bc(294, 240, 156, 120, { roundKey: 'roundSub' })],
  under: (o, B, g) => {
    bg(o, B, [
      [150, 192, 260, 0.5],
      [372, 220, 200, 0.3]
    ])
    const look = lite(o, B, 'cardCol', '卡片颜色', '#ECEEF5')
    const a = o.cells[1]
    const b = o.cells[2]
    if (a) card(g, a.x - B.d(10), a.y - B.d(48), a.w + B.d(20), a.h + B.d(56), B.k(14), look, 1)
    if (b) card(g, b.x - B.d(8), b.y - B.d(8), b.w + B.d(16), b.h + B.d(16), B.k(14), look, 1)
    slot(o, g, 1, false, 'chart')
    slot(o, g, 2, false, 'book')
    cellFill(o, 0, BACK[0], BACK[1])
  },
  over: (o, t, g, B) => {
    ring(o, g, B)
    mod(o, 'title', '上卡标题', () => {
      const q = o.cells[1]
      if (!q) return
      rise(g, ap(o, 0.15, 0.5), B.d(16), () => line(g, t('title'), q.x + q.w / 2, q.y - B.d(19), HEI(B.k(25), pcol(o, 'ink', '字色', INK), 800, { align: 'center', maxW: q.w + B.d(10) })))
    })
  }
})
