/**
 * 排版 · 口播出镜 P47（「排版参考1/排版2/16款中式Vlog缩略图模板合集.png」：16 款 Vlog 封面式口播版面，整屏画面 / 纸感底 + 手写大标题 + 黄色笔刷线）。
 * 每格右上的「01/16」是图集的页码（每格都一样），不画；左上的英文类别（TRAVEL VLOG 等）是设计，照画（文案可改）。
 *
 * 版面：每格放大 2 倍（_tmp_pb/p47/cNN.png，kb/boxes.json 量的框），量法见 talkKit.ts。
 * 这 16 张约 3:4，比 9:16 宽：9:16 里版面宽 = 画面宽，多出来的高插在版面上下；横屏 / 方屏版面高 = 画面高，横向按 fx 拉开位置，
 * 还多的宽插在版面两边（整屏口播铺满画面，元件收在居中一栏）。
 * 整屏画面的几款第 0 格 = 整屏口播（压着的小图从它上面挖洞，见 hostUnder）；纸感底的几款最大那张图 = 主画面。
 * 斜放的拍立得压在整屏口播上时用多边形格（四个角各自落位），挖的洞跟着斜过去。
 */
import { TAU, clamp, rgba, rrSub } from '../stickerPack/kit'
import { type Pt, FONT, dHeart, line, tape } from './els'
import { HEI, type BM, type G, type O, ap, bc, bpoly, cellRing, fillIco, glyph, host, listOf, mod, outside, pcol, pnum, pop, rise, slideIn, slot, talk } from './talkKit'
import { block, dot, face, flick, hand, handArrow, handRows, hostUnder, inkLine, paperBg, paperMat, penPath, playTri, quotes, roughPoly, sheet, taper, tick, tilt } from './talk6'

const WHITE = '#FFFFFF'
/** 纸感底上的字：深藏青 */
const NAVY = '#1F2A44'
/** 标题下的黄色笔刷 */
const YEL = '#F2C230'
/** 压在照片上的白字落影 */
const SHD = 'rgba(0,0,0,0.42)'
/** 大标题：楷体常规字重 + 一圈同色描边（参考是偏粗的马克笔手写） */
const MARK = { bold: 0.03, weight: 400 }
/** 小字手写：细笔 */
const THIN = { bold: 0.01, weight: 400 }

/** 文案按行拆（最多 n 行） */
const rowsOf = (s: string, n = 3): string[] =>
  s
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, n)

/** 左上英文类别（TRAVEL VLOG 等）：x 左边、y 中线（参考像素） */
function kind(o: O, g: G, B: BM, s: string, x: number, y: number, col: string): void {
  line(g, s, B.x(x), B.y(y), { size: B.k(21), family: FONT.en, weight: 600, color: pcol(o, 'kindInk', '类别字色', col), align: 'left', ls: 0.08, maxW: B.d(260) }, ap(o, 0, 0.4))
}

/** 两头尖的笔刷下划线：a → b（参考像素），bend = 中点往下弯多少，w 最粗处（参考像素） */
function brush(g: G, B: BM, a: Pt, b: Pt, col: string, w: number, k: number, bend = 0): void {
  const m: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + bend]
  taper(g, [B.p(...a), B.p(...m), B.p(...b)], col, B.d(w), k, 0.55, 0.12)
}

/**
 * 横屏 / 方屏里整体平移的一组：锚点 ax（参考 x）照旧按 B.x 落位，别的点相对锚点按 B.d 偏移（fx 拉开时这一组不散开）。
 * 这几款版面比 9:16 矮，9:16 里 B.x 是纯比例换算，和直接写 B.x 一样
 */
function near(B: BM, ax: number): BM {
  const x = (rx: number): number => B.x(ax) + B.d(rx - ax)
  return { ...B, x, p: (rx, ry) => [x(rx), B.y(ry)] }
}

/** 小图白边（带一点落影）：lw 参考像素 */
function rims(o: O, g: G, B: BM, idx: number[], k: number, lw = 4): void {
  const col = pcol(o, 'rimCol', '小图白边颜色', WHITE)
  idx.forEach((i) => cellRing(o, g, i, col, B.k(lw), k, 'rgba(0,0,0,0.28)', B.k(10)))
}

/** 左下定位：实心定位针（中心 x, y）+ 一行字（n 字号，参考像素） */
function pinRow(o: O, g: G, B: BM, s: string, x: number, y: number, n: number, k: number): void {
  if (!s) return
  slideIn(g, k, -B.d(20), () => {
    const ink = pcol(o, 'pinInk', '定位字色', WHITE)
    const c = g.c
    c.save()
    c.shadowColor = SHD
    c.shadowBlur = B.d(6)
    fillIco(g, 'pin', B.x(x), B.y(y), B.k(15), ink)
    c.restore()
    line(g, s, B.x(x + 30), B.y(y + 1), HEI(B.k(n), ink, 600, { align: 'left', shadow: SHD, maxW: B.d(300) }))
  })
}

/** 以 (cx, cy) 为中心、转 deg 度的矩形四个角（参考像素） */
function rotRect(cx: number, cy: number, w: number, h: number, deg: number): Pt[] {
  const a = (deg * Math.PI) / 180
  const cs = Math.cos(a)
  const sn = Math.sin(a)
  const P: Pt[] = [
    [-w / 2, -h / 2],
    [w / 2, -h / 2],
    [w / 2, h / 2],
    [-w / 2, h / 2]
  ]
  return P.map(([x, y]): Pt => [cx + x * cs - y * sn, cy + x * sn + y * cs])
}

/**
 * 拍立得白框（跟着相片斜）：p = 相片 [cx, cy, w, h, deg]（参考像素），pad 三边、foot 下边留白。
 * avoid = 不许盖到的格子（自己那张 + 压在它上面的几张），按从下往上的顺序画
 */
function polaroid(o: O, B: BM, avoid: number[], p: [number, number, number, number, number], pad: number, foot: number, seed: number, k: number): void {
  if (k <= 0) return
  const [cx, cy, w, h, deg] = p
  const a = (deg * Math.PI) / 180
  const d = (foot - pad) / 2
  const pts = rotRect(cx - Math.sin(a) * d, cy + Math.cos(a) * d, w + pad * 2, h + pad + foot, deg)
  const c = o.c
  c.save()
  c.globalAlpha *= clamp(k * 1.5, 0, 1)
  outside(o, avoid, () => {
    c.shadowColor = 'rgba(60,40,20,0.22)'
    c.shadowBlur = B.d(10)
    c.shadowOffsetY = B.d(3)
    c.beginPath()
    roughPoly(
      c,
      pts.map(([x, y]) => B.p(x, y)),
      B.d(0.8),
      B.d(6),
      seed
    )
    c.fillStyle = pcol(o, 'polaCol', '相框颜色', '#FCFBF8')
    c.fill()
  })
  c.restore()
}

/** 化妆刷线稿（在 0, 0 两边各 L / 2：-x 是刷柄、+x 是扇形刷头），lw 线宽像素 */
function makeupBrush(g: G, L: number, col: string, lw: number): void {
  const c = g.c
  const h = L / 2
  c.save()
  c.strokeStyle = col
  c.lineWidth = lw
  c.lineJoin = 'round'
  c.lineCap = 'round'
  // 刷柄（一头圆、往刷头方向变细）
  c.beginPath()
  c.moveTo(-h, -L * 0.035)
  c.lineTo(L * 0.08, -L * 0.022)
  c.lineTo(L * 0.08, L * 0.022)
  c.lineTo(-h, L * 0.035)
  c.arc(-h, 0, L * 0.035, Math.PI * 0.5, Math.PI * 1.5)
  c.stroke()
  // 金属箍
  c.beginPath()
  rrSub(c, L * 0.08, -L * 0.045, L * 0.12, L * 0.09, L * 0.015)
  c.stroke()
  // 扇形刷头 + 几道刷毛线
  c.beginPath()
  c.moveTo(L * 0.2, -L * 0.04)
  c.quadraticCurveTo(L * 0.34, -L * 0.15, h, -L * 0.13)
  c.quadraticCurveTo(h + L * 0.04, 0, h, L * 0.13)
  c.quadraticCurveTo(L * 0.34, L * 0.15, L * 0.2, L * 0.04)
  c.closePath()
  c.stroke()
  for (const f of [-0.6, -0.2, 0.2, 0.6]) {
    c.beginPath()
    c.moveTo(L * 0.27, f * L * 0.05)
    c.lineTo(h - L * 0.02, f * L * 0.11)
    c.stroke()
  }
  c.restore()
}

/** 勾选框（空心方框 + 勾）：中心 x, y，s = 半边长（像素） */
function boxTick(g: G, x: number, y: number, s: number, col: string, lw: number): void {
  block(g, x - s, y - s, s * 2, s * 2, s * 0.25, 'rgba(0,0,0,0)', col, lw)
  tick(g, x + s * 0.15, y - s * 0.1, s * 0.75, col, lw * 1.2)
}

/** 几根竖条（声波）：x0..x1、中线 y（像素），hs = 各条高（参考像素） */
function bars(o: O, g: G, B: BM, x0: number, y: number, step: number, hs: number[], col: string, k: number): void {
  if (k <= 0) return
  const c = g.c
  c.save()
  c.globalAlpha *= clamp(k * 1.5, 0, 1)
  hs.forEach((h, j) => {
    const hh = B.d(h) * (o.thumb ? 1 : 0.6 + 0.4 * Math.abs(Math.sin(o.t * 4 + j * 1.7))) * k
    block(g, B.x(x0 + step * j) - B.d(1.3), B.y(y) - hh / 2, B.d(2.6), hh, B.d(1.3), col)
  })
  c.restore()
}

// ═══════════════════════════════════════════════════════════════════
// 01 TRAVEL VLOG：整屏口播 + 白色手写「去看更大的世界」+ 黄色长笔刷 + 小字 + 右列三张白边图 + 左下定位（c01，534 × 742）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p47-travel-vlog',
  name: '旅行 Vlog·手写去看更大的世界·右列三图·定位',
  board: { W: 534, H: 742, fx: 1.25, gx: [[-1, 1], [535, 1]], gy: [[-1, 1], [743, 1]] },
  texts: [
    ['kind', '英文类别', 'TRAVEL VLOG'],
    ['title', '手写标题', '去看更大的世界'],
    ['sub', '小字', '把生活过成一场旅行'],
    ['pin', '定位', '川西 · 泸沽湖']
  ],
  rounds: [['roundSub', '小图圆角', 2.4]],
  cells: [hostUnder(534, 742, [1, 2, 3]), bc(358, 222, 157, 143, { roundKey: 'roundSub' }), bc(358, 372, 157, 145, { roundKey: 'roundSub' }), bc(358, 525, 157, 143, { roundKey: 'roundSub' })],
  under: (o, _B, g) => {
    for (const i of [1, 2, 3]) slot(o, g, i, false, 'image')
  },
  over: (o, t, g, B) => {
    const ink = pcol(o, 'ink', '标题字色', WHITE)
    mod(o, 'kind', '英文类别', () => kind(o, g, B, t('kind'), 45, 43, WHITE))
    mod(o, 'title', '手写标题', () => handRows(g, B, t('title'), [[245, 126]], 55, -11, ink, ap(o, 0, 0.8), { ...MARK, shadow: SHD }))
    mod(o, 'brush', '黄色笔刷线', () => brush(g, B, [52, 222], [447, 122], pcol(o, 'brushCol', '笔刷颜色', YEL), 6, ap(o, 0.6, 0.6)))
    mod(o, 'sub', '小字', () => handRows(g, B, t('sub'), [[343, 193]], 24, -11, ink, ap(o, 0.5, 0.6), { ...THIN, shadow: SHD }))
    mod(o, 'frames', '小图白边', () => rims(o, g, B, [1, 2, 3], ap(o, 0.1, 0.4)))
    mod(o, 'pin', '定位', () => pinRow(o, g, B, t('pin'), 62, 688, 24, ap(o, 0.5, 0.5)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 02 FOOD VLOG：整屏口播（暗色）+ 白色手写「一碗治愈的美食」+ 碗 / 筷子线稿 + 金色笔刷 + 两行小字 + 底排三张白边图 + 三个图标标签（c02，522 × 742）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p47-food-vlog',
  name: '美食 Vlog·手写一碗治愈的美食·底排三图·图标标签',
  board: { W: 522, H: 742, fx: 1.25, gx: [[-1, 1], [523, 1]], gy: [[-1, 1], [743, 1]] },
  texts: [
    ['kind', '英文类别', 'FOOD VLOG'],
    ['title', '手写标题', '一碗治愈的美食'],
    ['sub', '小字两行', '简单的食材\n也能做出幸福的味道'],
    ['tags', '标签（用 / 分隔）', '美食/探店/生活']
  ],
  rounds: [['roundSub', '小图圆角', 2.4]],
  cells: [hostUnder(522, 742, [1, 2, 3]), bc(32, 548, 143, 112, { roundKey: 'roundSub' }), bc(188, 548, 142, 112, { roundKey: 'roundSub' }), bc(345, 548, 143, 112, { roundKey: 'roundSub' })],
  under: (o, _B, g) => {
    for (const i of [1, 2, 3]) slot(o, g, i, true, 'food')
  },
  over: (o, t, g, B) => {
    const ink = pcol(o, 'ink', '标题字色', WHITE)
    const gold = pcol(o, 'brushCol', '笔刷颜色', '#D9A43A')
    mod(o, 'kind', '英文类别', () => kind(o, g, B, t('kind'), 37, 43, WHITE))
    mod(o, 'title', '手写标题', () => handRows(g, B, t('title'), [[222, 122]], 52, -10, ink, ap(o, 0, 0.8), { ...MARK, shadow: SHD }))
    mod(o, 'bowl', '碗 + 筷子', () => {
      const k = ap(o, 0.5, 0.5)
      pop(g, k, B.x(458), B.y(140), () => {
        glyph(g, 'bowl', B.x(458), B.y(145), B.k(24), ink, { lw: B.k(2.6) })
        penPath(g, [B.p(448, 112), B.p(452, 102), B.p(448, 92)], ink, 1, B.d(2.2))
        penPath(g, [B.p(462, 110), B.p(466, 100), B.p(462, 90)], ink, 1, B.d(2.2))
      })
      penPath(g, [B.p(320, 146), B.p(388, 160)], gold, k, B.d(3))
      penPath(g, [B.p(318, 156), B.p(386, 170)], gold, k, B.d(3))
      flick(g, B.x(372), B.y(52), B.d(8), -60, ink, B.d(2), k)
    })
    mod(o, 'brush', '金色笔刷线', () => brush(g, B, [52, 213], [245, 152], gold, 4.5, ap(o, 0.6, 0.6)))
    mod(o, 'sub', '小字两行', () => handRows(g, B, t('sub'), [[272, 193], [347, 225]], 24, -8, ink, ap(o, 0.5, 0.7), { ...THIN, shadow: SHD }))
    mod(o, 'frames', '小图白边', () => rims(o, g, B, [1, 2, 3], ap(o, 0.1, 0.4), 3))
    mod(o, 'tags', '图标标签', () => {
      const icons = ['cutlery', 'pin', 'heart'] as const
      const xs = [78, 230, 381]
      listOf(t('tags'))
        .slice(0, 3)
        .forEach((s, i) => {
          const k = ap(o, 0.4 + i * 0.1, 0.4)
          const x = B.x(xs[i])
          const y = B.y(696)
          pop(g, k, x, y, () => {
            if (icons[i] === 'cutlery') glyph(g, 'cutlery', x, y, B.k(11), ink, { lw: B.k(2.4) })
            else fillIco(g, icons[i] === 'pin' ? 'pin' : 'heart', x, y, B.k(12), ink)
          })
          line(g, s, x + B.d(27), y + B.d(1), HEI(B.k(23), ink, 500, { align: 'left', maxW: B.d(80) }), k)
          if (i < 2 && k > 0) dot(g, B.x([180, 333][i]), y + B.d(1), B.d(2.4), rgba(ink, 0.85))
        })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 03 CITY VLOG：整屏口播（城市黄昏）+ 白色手写两行「城市的 / 浪漫日常」+ 黄色笔刷 + 两行小字 + 右列三张白边图 + 左下定位（c03，526 × 742）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p47-city-vlog',
  name: '城市 Vlog·手写浪漫日常·右列三图·定位',
  board: { W: 526, H: 742, fx: 1.25, gx: [[-1, 1], [527, 1]], gy: [[-1, 1], [743, 1]] },
  texts: [
    ['kind', '英文类别', 'CITY VLOG'],
    ['title', '手写标题', '城市的\n浪漫日常'],
    ['sub', '小字两行', '在熟悉的城市\n发现不一样的风景'],
    ['pin', '定位', '上海 · 外滩']
  ],
  rounds: [['roundSub', '小图圆角', 2.4]],
  cells: [hostUnder(526, 742, [1, 2, 3]), bc(360, 125, 148, 172, { roundKey: 'roundSub' }), bc(360, 305, 148, 163, { roundKey: 'roundSub' }), bc(360, 475, 148, 168, { roundKey: 'roundSub' })],
  under: (o, _B, g) => {
    for (const i of [1, 2, 3]) slot(o, g, i, true, 'image')
  },
  over: (o, t, g, B) => {
    const ink = pcol(o, 'ink', '标题字色', WHITE)
    mod(o, 'kind', '英文类别', () => kind(o, g, B, t('kind'), 37, 43, WHITE))
    mod(o, 'title', '手写标题', () => {
      const k = ap(o, 0, 0.8)
      handRows(g, B, t('title'), [[128, 113], [176, 172]], [55, 60], [-8, -10], ink, k, { ...MARK, shadow: SHD })
      flick(g, B.x(32), B.y(82), B.d(8), -120, ink, B.d(2), clamp(k * 2 - 1, 0, 1))
    })
    mod(o, 'brush', '黄色笔刷线', () => brush(g, B, [28, 272], [300, 205], pcol(o, 'brushCol', '笔刷颜色', YEL), 6, ap(o, 0.6, 0.6)))
    mod(o, 'sub', '小字两行', () => handRows(g, B, t('sub'), [[135, 284], [167, 311]], 22, -10, ink, ap(o, 0.5, 0.7), { ...THIN, shadow: SHD }))
    mod(o, 'frames', '小图白边', () => rims(o, g, B, [1, 2, 3], ap(o, 0.1, 0.4)))
    mod(o, 'pin', '定位', () => pinRow(o, g, B, t('pin'), 57, 685, 26, ap(o, 0.5, 0.5)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 04 LIFE VLOG：米白纸 + 深色手写两行「把日子 / 过成喜欢的样子」+ 小房子线稿 + 黄色笔刷 + 两行小字 + 撕边大图（主画面）+ 底排三张白边图 + 三个标签（c04，532 × 742）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p47-life-vlog',
  name: '生活 Vlog·手写过成喜欢的样子·撕边大图·三图三标签',
  board: { W: 532, H: 742, fx: 1.25, gx: [[-1, 1], [533, 1]], gy: [[-1, 1], [743, 1]] },
  texts: [
    ['kind', '英文类别', 'LIFE VLOG'],
    ['title', '手写标题', '把日子\n过成喜欢的样子'],
    ['sub', '小字两行', '生活不只是生存\n还有诗和远方'],
    ['tags', '标签（用 / 分隔）', '家居/生活/治愈']
  ],
  rounds: [
    ['roundBig', '大图圆角', 0],
    ['roundSub', '小图圆角', 2.8]
  ],
  // 大图压着底排三张小图的上半截 → 从大图挖洞
  cells: [
    { ...bc(0, 208, 532, 392, face({ roundKey: 'roundBig' }), 'x'), front: [1, 2, 3] },
    bc(30, 527, 140, 138, { roundKey: 'roundSub' }),
    bc(185, 527, 155, 138, { roundKey: 'roundSub' }),
    bc(355, 525, 140, 140, { roundKey: 'roundSub' })
  ],
  under: (o, _B, g) => {
    paperBg(o, '#F4F1EC', '#F2EEE7')
    for (const i of [1, 2, 3]) slot(o, g, i, false, 'home')
  },
  over: (o, t, g, B) => {
    const c = o.c
    const ink = pcol(o, 'ink', '字色', NAVY)
    // 大图上沿一道撕纸边（和底色同色）
    mod(o, 'torn', '撕纸上沿', () => {
      const k = ap(o, 0, 0.4)
      if (k <= 0) return
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      c.shadowColor = 'rgba(60,50,40,0.16)'
      c.shadowBlur = B.d(6)
      c.shadowOffsetY = B.d(2)
      c.beginPath()
      roughPoly(c, [[B.x(0) - B.d(4), B.y(190)], [B.x(532) + B.d(4), B.y(190)], [B.x(532) + B.d(4), B.y(216)], [B.x(0) - B.d(4), B.y(222)]], B.d(3), B.d(9), 5)
      c.fillStyle = pcol(o, 'bgTop', '底色（上）', '#F4F1EC')
      c.fill()
      // 大图上沿往下渐隐成纸色（参考上半是亮白的墙，压在上面的两行小字才看得清）
      const gr = c.createLinearGradient(0, B.y(212), 0, B.y(285))
      gr.addColorStop(0, rgba(pcol(o, 'bgTop', '底色（上）', '#F4F1EC'), 0.9))
      gr.addColorStop(1, rgba(pcol(o, 'bgTop', '底色（上）', '#F4F1EC'), 0))
      c.shadowColor = 'rgba(0,0,0,0)'
      c.fillStyle = gr
      c.fillRect(0, B.y(212), o.w, B.y(285) - B.y(212))
      c.restore()
    })
    mod(o, 'kind', '英文类别', () => kind(o, g, B, t('kind'), 37, 42, '#3A3E46'))
    mod(o, 'title', '手写标题', () => handRows(g, B, t('title'), [[115, 103], [222, 147]], [46, 48], [-8, -12], ink, ap(o, 0, 0.8), MARK))
    mod(o, 'house', '小房子', () =>
      pop(g, ap(o, 0.5, 0.4), B.x(455), B.y(108), () => {
        glyph(g, 'home', B.x(455), B.y(110), B.k(30), ink, { lw: B.k(2.8) })
        penPath(g, [B.p(430, 72), B.p(438, 62)], ink, 1, B.d(2.2))
        penPath(g, [B.p(474, 66), B.p(480, 76)], ink, 1, B.d(2.2))
      })
    )
    mod(o, 'brush', '黄色笔刷线', () => brush(g, B, [55, 220], [330, 158], pcol(o, 'brushCol', '笔刷颜色', YEL), 5.5, ap(o, 0.6, 0.6)))
    mod(o, 'sub', '小字两行', () => handRows(g, B, t('sub'), [[345, 213], [340, 250]], 24, -4, ink, ap(o, 0.5, 0.7), THIN))
    mod(o, 'frames', '小图白边', () => rims(o, g, B, [1, 2, 3], ap(o, 0.1, 0.4), 5))
    mod(o, 'tags', '三个标签', () => {
      const ts = { ...hand(ink, THIN), size: B.k(24), align: 'center' as const, maxW: B.d(110) }
      const k = ap(o, 0.5, 0.5)
      listOf(t('tags'))
        .slice(0, 3)
        .forEach((s, i) => inkLine(g, s, B.x([98, 258, 422][i]), B.y(702), ts, clamp(k * 2 - i * 0.3, 0, 1)))
      if (k > 0.3) for (const x of [178, 342]) dot(g, B.x(x), B.y(702), B.d(2.2), ink)
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 05 BEAUTY VLOG：粉色 + 左上人像（细白框线）+ 深色手写「3步打造 / 精致妆容」+ 粉色笔刷 + 右列三张特写 + 勾选三项 + 刷子线稿 + 手写一句（c05，534 × 728）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p47-beauty-vlog',
  name: '美妆 Vlog·手写精致妆容·三张特写·勾选三步',
  board: { W: 534, H: 728, fx: 1.25, gx: [[-1, 1], [535, 1]], gy: [[-1, 1], [729, 1]] },
  texts: [
    ['kind', '英文类别', 'BEAUTY VLOG'],
    ['title', '手写标题', '3步打造\n精致妆容'],
    ['items', '三步（用 / 分隔）', '底妆/眼妆/唇妆'],
    ['hand', '手写一句', '变美\n其实很简单！']
  ],
  rounds: [
    ['roundBig', '人像圆角', 0],
    ['roundSub', '特写圆角', 1.6]
  ],
  cells: [
    // 人像右边渐隐进粉色底（参考人像右半是浅粉的墙，标题压在上面）
    bc(0, 62, 375, 436, face({ roundKey: 'roundBig', fade: 'right' })),
    bc(402, 218, 110, 100, { roundKey: 'roundSub' }),
    bc(402, 332, 110, 103, { roundKey: 'roundSub' }),
    bc(402, 447, 110, 103, { roundKey: 'roundSub' })
  ],
  under: (o, _B, g) => {
    paperBg(o, '#FBEFF1', '#F8DCE2')
    for (const i of [1, 2, 3]) slot(o, g, i, false, 'lip')
  },
  over: (o, t, g, B) => {
    const c = o.c
    const ink = pcol(o, 'ink', '字色', NAVY)
    const pink = pcol(o, 'pinkCol', '粉色', '#F09AB0')
    mod(o, 'line', '细白框线', () => {
      const k = ap(o, 0.1, 0.4)
      if (k <= 0) return
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      c.strokeStyle = 'rgba(255,255,255,0.9)'
      c.lineWidth = B.d(2.4)
      c.strokeRect(B.x(40), B.y(210), B.x(378) - B.x(40), B.d(290))
      c.restore()
    })
    mod(o, 'kind', '英文类别', () => kind(o, g, B, t('kind'), 45, 37, '#55545C'))
    mod(o, 'title', '手写标题', () => handRows(g, B, t('title'), [[378, 98], [398, 150]], [44, 46], -6, ink, ap(o, 0, 0.8), MARK))
    mod(o, 'brush', '粉色笔刷线', () => brush(g, B, [300, 220], [497, 178], pink, 5, ap(o, 0.6, 0.6)))
    mod(o, 'frames', '特写白边', () => rims(o, g, B, [1, 2, 3], ap(o, 0.1, 0.4)))
    mod(o, 'items', '勾选三步', () =>
      listOf(t('items'))
        .slice(0, 3)
        .forEach((s, i) => {
          const k = ap(o, 0.3 + i * 0.12, 0.4)
          if (k <= 0) return
          const y = B.y(543 + 54.5 * i)
          slideIn(g, k, -B.d(16), () => {
            boxTick(g, B.x(87), y, B.d(11), ink, B.d(2.6))
            line(g, s, B.x(118), y, { ...hand(ink, THIN), size: B.k(28), align: 'left', maxW: B.d(80) })
            tick(g, B.x(208), y + B.d(1), B.d(9), pink, B.d(2.2))
          })
        })
    )
    mod(o, 'brushIcon', '化妆刷', () => pop(g, ap(o, 0.6, 0.4), B.x(287), B.y(550), () => tilt(g, B.x(287), B.y(550), -58, () => makeupBrush(g, B.d(130), ink, B.d(2.8)))))
    mod(o, 'hand', '手写一句', () => {
      const k = ap(o, 0.6, 0.8)
      handRows(g, B, t('hand'), [[338, 610], [395, 640]], 25, -8, ink, k, THIN)
      brush(g, B, [315, 690], [468, 655], pink, 4, clamp(k * 2 - 1, 0, 1))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 06 STUDY VLOG：浅灰纸 + 深色手写「高效学习 / 从合理规划开始」+ 灯泡 + 下划线 + 小字 + 书桌大图（主画面）+ 左下便签三项 + 手写每天进步（c06，522 × 728）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p47-study-vlog',
  name: '学习 Vlog·手写高效学习·书桌大图·便签三项',
  board: { W: 522, H: 728, fx: 1.25, gx: [[-1, 1], [523, 1]], gy: [[-1, 1], [729, 1]] },
  texts: [
    ['kind', '英文类别', 'STUDY VLOG'],
    ['title', '手写标题', '高效学习\n从合理规划开始'],
    ['tag', '小字', '专注 · 计划 · 成长'],
    ['items', '便签三项（用 / 分隔）', '制定计划/集中注意力/保持好习惯'],
    ['hand', '手写一句', '每天进步\n一点点']
  ],
  rounds: [['roundBig', '大图圆角', 2.8]],
  cells: [bc(38, 230, 452, 300, face({ roundKey: 'roundBig' }))],
  under: (o) => paperBg(o, '#F1F0EC', '#EEEDE8'),
  over: (o, t, g, B) => {
    const c = o.c
    const ink = pcol(o, 'ink', '字色', '#1F2433')
    mod(o, 'kind', '英文类别', () => kind(o, g, B, t('kind'), 37, 37, '#3A3E46'))
    mod(o, 'title', '手写标题', () => handRows(g, B, t('title'), [[148, 92], [212, 133]], 44, -5, ink, ap(o, 0, 0.8), MARK))
    mod(o, 'bulb', '灯泡', () =>
      pop(g, ap(o, 0.5, 0.4), B.x(410), B.y(98), () => {
        glyph(g, 'bulb', B.x(410), B.y(100), B.k(22), ink, { lw: B.k(2.6) })
        c.save()
        c.strokeStyle = ink
        c.lineWidth = B.d(2.4)
        c.lineCap = 'round'
        for (const a of [-150, -115, -65, -30]) {
          const r = (a * Math.PI) / 180
          c.beginPath()
          c.moveTo(B.x(410) + Math.cos(r) * B.d(30), B.y(92) + Math.sin(r) * B.d(30))
          c.lineTo(B.x(410) + Math.cos(r) * B.d(38), B.y(92) + Math.sin(r) * B.d(38))
          c.stroke()
        }
        c.restore()
      })
    )
    mod(o, 'brush', '下划线', () => brush(g, B, [55, 210], [272, 168], ink, 4, ap(o, 0.6, 0.6)))
    mod(o, 'tag', '小字', () => inkLine(g, t('tag'), B.x(385), B.y(205), HEI(B.k(21), ink, 500, { align: 'center', maxW: B.d(200) }), ap(o, 0.5, 0.5)))
    mod(o, 'frame', '大图白边', () => cellRing(o, g, 0, 'rgba(255,255,255,0.9)', B.k(3), ap(o, 0, 0.4), 'rgba(40,40,50,0.18)', B.k(10)))
    mod(o, 'note', '便签三项', () =>
      rise(g, ap(o, 0.3, 0.5), B.d(20), () => {
        sheet(g, ...B.p(152, 627), B.d(225), B.d(157), -2, pcol(o, 'noteCol', '便签颜色', '#F8F7F3'), B.d(1), 4)
        tape(g, ...B.p(262, 552), B.k(36), 40, 'rgba(225,225,220,0.85)')
        listOf(t('items'))
          .slice(0, 3)
          .forEach((s, i) => {
            const y = B.y(578 + 46 * i)
            dot(g, B.x(83), y, B.d(11), 'rgba(0,0,0,0)', ink, B.d(2.4))
            tick(g, B.x(83), y + B.d(0.5), B.d(5.5), ink, B.d(2.4))
            line(g, s, B.x(112), y, HEI(B.k(23), ink, 500, { align: 'left', maxW: B.d(145) }))
          })
      })
    )
    mod(o, 'hand', '手写一句', () => {
      const k = ap(o, 0.6, 0.8)
      handRows(g, B, t('hand'), [[378, 605], [390, 640]], 24, -12, ink, k, THIN)
      const k2 = clamp(k * 2 - 1, 0, 1)
      handArrow(g, [B.p(432, 652), B.p(450, 640), B.p(468, 618)], ink, B.d(2.4), k2)
      brush(g, B, [355, 672], [450, 650], ink, 3, k2)
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 07 MUSIC VLOG：整屏口播（暗色）+ 白色手写「好音乐 / 治愈生活」+ 音符 + 黄色笔刷 + 两行小字 + 歌单三行 + 声波 + 播放控制（c07，526 × 728）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p47-music-vlog',
  name: '音乐 Vlog·手写治愈生活·歌单·声波·播放键',
  board: { W: 526, H: 728, fx: 1.25, gx: [[-1, 1], [527, 1]], gy: [[-1, 1], [729, 1]] },
  texts: [
    ['kind', '英文类别', 'MUSIC VLOG'],
    ['title', '手写标题', '好音乐\n治愈生活'],
    ['sub', '小字两行', '让旋律陪你\n走过每一个平凡的日子'],
    ['songs', '歌单（用 / 分隔）', '01. 梦开始的地方/02. 晚风/03. 无人的海']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const c = o.c
    const ink = pcol(o, 'ink', '字色', WHITE)
    mod(o, 'kind', '英文类别', () => kind(o, g, B, t('kind'), 37, 37, WHITE))
    mod(o, 'title', '手写标题', () => {
      const k = ap(o, 0, 0.8)
      handRows(g, B, t('title'), [[138, 115], [205, 170]], [52, 56], [-6, -8], ink, k, { ...MARK, shadow: SHD })
      pop(g, clamp(k * 2 - 1, 0, 1), B.x(383), B.y(126), () => glyph(g, 'music', B.x(383), B.y(126), B.k(22), ink, { lw: B.k(2.6) }))
    })
    mod(o, 'brush', '黄色笔刷线', () => brush(g, B, [38, 275], [330, 190], pcol(o, 'brushCol', '笔刷颜色', YEL), 6, ap(o, 0.6, 0.6)))
    mod(o, 'sub', '小字两行', () => handRows(g, B, t('sub'), [[140, 297], [205, 323]], 22, -6, ink, ap(o, 0.5, 0.7), { ...THIN, shadow: SHD }))
    mod(o, 'songs', '歌单', () =>
      rise(g, ap(o, 0.35, 0.5), B.d(18), () => {
        // 歌单 + 下面的声波一起框在一块深色半透明底里
        block(g, B.x(35), B.y(475), B.x(310) - B.x(35), B.d(247), B.d(16), rgba(pcol(o, 'panelCol', '歌单底色', '#0A0A0E'), 0.5), 'rgba(255,255,255,0.22)', B.d(1.5))
        listOf(t('songs'))
          .slice(0, 3)
          .forEach((s, i) => {
            const y = B.y(508 + 37.5 * i)
            dot(g, B.x(68), y, B.d(9.5), ink)
            playTri(g, B.x(69), y, B.d(4.5), '#1A1A1E')
            line(g, s, B.x(92), y, HEI(B.k(21), ink, 500, { align: 'left', maxW: B.d(195), shadow: SHD }))
          })
      })
    )
    mod(o, 'wave', '声波', () => bars(o, g, B, 42, 667, 6.6, [8, 14, 22, 10, 28, 18, 34, 12, 20, 9, 6, 4, 6, 16, 26, 14, 30, 20, 12, 24, 10, 16, 8, 12, 6, 10, 18, 8, 5, 4, 3, 4, 6], ink, ap(o, 0.5, 0.5)))
    mod(o, 'controls', '播放控制', () => {
      const k = ap(o, 0.55, 0.5)
      if (k <= 0) return
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      c.strokeStyle = 'rgba(255,255,255,0.55)'
      c.lineWidth = B.d(2)
      c.beginPath()
      c.moveTo(B.x(338), B.y(632))
      c.lineTo(B.x(490), B.y(632))
      c.stroke()
      const y = B.y(678)
      dot(g, B.x(408), y, B.d(19), ink)
      block(g, B.x(408) - B.d(6.5), y - B.d(7.5), B.d(4.5), B.d(15), B.d(1.2), '#1A1A1E')
      block(g, B.x(408) + B.d(2), y - B.d(7.5), B.d(4.5), B.d(15), B.d(1.2), '#1A1A1E')
      for (const [x, dir] of [
        [352, -1],
        [463, 1]
      ] as Array<[number, number]>) {
        const cx = B.x(x)
        block(g, cx + dir * B.d(7) - B.d(1.5), y - B.d(8), B.d(3), B.d(16), B.d(1), ink)
        c.beginPath()
        c.moveTo(cx + dir * B.d(5), y)
        c.lineTo(cx - dir * B.d(7), y - B.d(8))
        c.lineTo(cx - dir * B.d(7), y + B.d(8))
        c.closePath()
        c.fillStyle = ink
        c.fill()
      }
      c.restore()
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 08 FITNESS：整屏口播 + 白色手写「自律 / 让你更好」+ 黄色笔刷 + 四项白色勾选 + 哑铃线稿 + 手写一句（c08，532 × 728）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p47-fitness-vlog',
  name: '健身 Vlog·手写自律让你更好·四项勾选',
  board: { W: 532, H: 728, fx: 1.25, gx: [[-1, 1], [533, 1]], gy: [[-1, 1], [729, 1]] },
  texts: [
    ['kind', '英文类别', 'FITNESS'],
    ['title', '手写标题', '自律\n让你更好'],
    ['items', '勾选（用 / 分隔）', '运动/饮食/作息/坚持'],
    ['hand', '手写一句', '更好的自己\n正在路上！']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const ink = pcol(o, 'ink', '字色', WHITE)
    mod(o, 'kind', '英文类别', () => kind(o, g, B, t('kind'), 37, 37, WHITE))
    mod(o, 'title', '手写标题', () => handRows(g, B, t('title'), [[92, 118], [160, 182]], [58, 55], [-6, -10], ink, ap(o, 0, 0.8), { ...MARK, shadow: SHD }))
    mod(o, 'brush', '黄色笔刷线', () => brush(g, B, [28, 272], [288, 198], pcol(o, 'brushCol', '笔刷颜色', YEL), 7, ap(o, 0.6, 0.6)))
    mod(o, 'items', '四项勾选', () =>
      listOf(t('items'))
        .slice(0, 4)
        .forEach((s, i) => {
          const k = ap(o, 0.3 + i * 0.1, 0.4)
          if (k <= 0) return
          const y = B.y(350 + 60 * i)
          slideIn(g, k, -B.d(16), () => {
            const c = g.c
            c.save()
            c.shadowColor = SHD
            c.shadowBlur = B.d(6)
            boxTick(g, B.x(58), y, B.d(13), ink, B.d(3))
            c.restore()
            line(g, s, B.x(92), y, { ...hand(ink, MARK), size: B.k(30), align: 'left', maxW: B.d(110), shadow: SHD })
          })
        })
    )
    mod(o, 'dumbbell', '哑铃', () => pop(g, ap(o, 0.6, 0.4), B.x(78), B.y(662), () => tilt(g, B.x(78), B.y(662), 35, () => glyph(g, 'dumbbell', 0, 0, B.k(42), ink, { lw: B.k(3.4) }))))
    mod(o, 'hand', '手写一句', () => {
      const k = ap(o, 0.6, 0.8)
      handRows(g, B, t('hand'), [[245, 638], [262, 668]], 25, -10, ink, k, { ...THIN, shadow: SHD })
      const k2 = clamp(k * 2 - 1, 0, 1)
      brush(g, B, [190, 700], [330, 672], ink, 3, k2)
      penPath(g, [B.p(352, 628), B.p(346, 648)], ink, k2, B.d(2.6))
      penPath(g, [B.p(362, 624), B.p(356, 644)], ink, k2, B.d(2.6))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 09 PET VLOG：整屏口播（上方压一层奶白）+ 深色手写「和猫咪的 / 日常」+ 猫爪 + 两行小字 + 心 + 三张斜放拍立得 + 小涂鸦（c09，534 × 706）
// ═══════════════════════════════════════════════════════════════════

/** c09 三张拍立得的相片 [cx, cy, w, h, deg]（参考像素） */
const POLA09: Array<[number, number, number, number, number]> = [
  [135, 565, 170, 150, -4],
  [301, 539, 138, 142, 3],
  [448, 511, 133, 142, -3]
]

talk({
  id: 'p47-pet-vlog',
  name: '萌宠 Vlog·手写和猫咪的日常·三张拍立得',
  board: { W: 534, H: 706, fx: 1.25, gx: [[-1, 1], [535, 1]], gy: [[-1, 1], [707, 1]] },
  texts: [
    ['kind', '英文类别', 'PET VLOG'],
    ['title', '手写标题', '和猫咪的\n日常'],
    ['sub', '小字两行', '有猫的日子\n就是幸福']
  ],
  // 拍立得斜放 → 多边形格（整屏口播从它们挖洞，洞也是斜的）
  cells: [hostUnder(534, 706, [1, 2, 3]), ...POLA09.map(([cx, cy, w, h, deg]) => bpoly(rotRect(cx, cy, w, h, deg), {}))],
  under: (o, _B, g) => {
    for (const i of [1, 2, 3]) slot(o, g, i, false, 'image')
  },
  over: (o, t, g, B) => {
    const c = o.c
    const ink = pcol(o, 'ink', '字色', '#24242A')
    mod(o, 'veil', '上方奶白', () => {
      // 参考是一整张奶白色调的照片：上半标题区压一层奶白（标题看得清），往下渐隐，下面整体再压一层淡奶白
      const a = pnum(o, 'creamA', '上方奶白', 0.86, 0, 1, 0.01)
      const col = pcol(o, 'creamCol', '奶白颜色', '#F6EFE6')
      const gr = c.createLinearGradient(0, B.y(0), 0, B.y(360))
      gr.addColorStop(0, rgba(col, a))
      gr.addColorStop(0.6, rgba(col, a * 0.75))
      gr.addColorStop(1, rgba(col, a * 0.2))
      c.save()
      c.fillStyle = gr
      c.fillRect(0, 0, o.w, B.y(360))
      c.fillStyle = rgba(col, a * 0.2)
      c.fillRect(0, B.y(360), o.w, o.h - B.y(360))
      c.restore()
    })
    mod(o, 'kind', '英文类别', () => kind(o, g, B, t('kind'), 45, 37, '#45444C'))
    mod(o, 'title', '手写标题', () => handRows(g, B, t('title'), [[155, 100], [300, 128]], [46, 56], [-8, -4], ink, ap(o, 0, 0.8), MARK))
    mod(o, 'paw', '猫爪', () =>
      pop(g, ap(o, 0.5, 0.4), B.x(397), B.y(87), () => {
        const [x, y] = B.p(397, 92)
        c.save()
        c.fillStyle = ink
        c.beginPath()
        c.ellipse(x, y + B.d(6), B.d(13), B.d(11), 0, 0, TAU)
        c.fill()
        for (const [dx, dy, r] of [
          [-15, -8, 5.5],
          [-6, -16, 6],
          [6, -16, 6],
          [15, -8, 5.5]
        ]) {
          c.beginPath()
          c.ellipse(x + B.d(dx), y + B.d(dy), B.d(r * 0.85), B.d(r), dx * 0.03, 0, TAU)
          c.fill()
        }
        c.restore()
      })
    )
    mod(o, 'sub', '小字两行', () => {
      const k = ap(o, 0.5, 0.7)
      handRows(g, B, t('sub'), [[385, 193], [405, 222]], 25, -8, ink, k, THIN)
      dHeart(g, ...B.p(487, 210), B.k(13), ink, clamp(k * 2 - 1, 0, 1), false, 'hand')
    })
    mod(o, 'polaroids', '拍立得白框', () => POLA09.forEach((p, i) => polaroid(o, B, [1, 2, 3].slice(i), p, 10, 28, 3 + i * 3, ap(o, 0.1 + i * 0.1, 0.4))))
    mod(o, 'doodle', '小涂鸦', () => {
      const k = ap(o, 0.8, 0.5)
      dHeart(g, ...B.p(480, 345), B.k(12), pcol(o, 'heartCol', '小心颜色', '#F0A060'), k, false, 'hand')
      handArrow(g, [B.p(420, 395), B.p(440, 392), B.p(455, 375), B.p(470, 358)], ink, B.d(2.2), k)
      handArrow(g, [B.p(412, 662), B.p(432, 660), B.p(448, 648), B.p(468, 630)], ink, B.d(2.2), k)
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 10 VLOG（城市轨道）：整屏口播 + 白色手写「一座城 / 一条轨道」+ 黄色笔刷 + 两行小字 + 右列三张白边图 + 左下定位（c10，522 × 706）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p47-rail-vlog',
  name: '城市 Vlog·手写一座城一条轨道·右列三图·定位',
  board: { W: 522, H: 706, fx: 1.25, gx: [[-1, 1], [523, 1]], gy: [[-1, 1], [707, 1]] },
  texts: [
    ['kind', '英文类别', 'VLOG'],
    ['title', '手写标题', '一座城\n一条轨道'],
    ['sub', '小字两行', '在前行的路上\n遇见更好的自己'],
    ['pin', '定位', '重庆']
  ],
  rounds: [['roundSub', '小图圆角', 2.4]],
  cells: [hostUnder(522, 706, [1, 2, 3]), bc(355, 160, 145, 128, { roundKey: 'roundSub' }), bc(355, 295, 145, 123, { roundKey: 'roundSub' }), bc(355, 428, 145, 122, { roundKey: 'roundSub' })],
  under: (o, _B, g) => {
    for (const i of [1, 2, 3]) slot(o, g, i, true, 'image')
  },
  over: (o, t, g, B) => {
    const ink = pcol(o, 'ink', '标题字色', WHITE)
    mod(o, 'kind', '英文类别', () => kind(o, g, B, t('kind'), 37, 37, WHITE))
    mod(o, 'title', '手写标题', () => handRows(g, B, t('title'), [[165, 103], [200, 165]], [52, 55], -6, ink, ap(o, 0, 0.8), { ...MARK, shadow: SHD }))
    // 左上一处小闪光（太小，不做元件）
    flick(g, B.x(45), B.y(100), B.d(8), -130, ink, B.d(2), ap(o, 0.4, 0.4))
    mod(o, 'brush', '黄色笔刷线', () => brush(g, B, [45, 282], [325, 205], pcol(o, 'brushCol', '笔刷颜色', YEL), 6, ap(o, 0.6, 0.6)))
    mod(o, 'sub', '小字两行', () => handRows(g, B, t('sub'), [[138, 318], [178, 350]], 24, -8, ink, ap(o, 0.5, 0.7), { ...THIN, shadow: SHD }))
    mod(o, 'frames', '小图白边', () => rims(o, g, B, [1, 2, 3], ap(o, 0.1, 0.4)))
    mod(o, 'pin', '定位', () => pinRow(o, g, B, t('pin'), 58, 658, 26, ap(o, 0.5, 0.5)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 11 COOKING VLOG：整屏口播 + 白色手写「在家也能做出 / 餐厅级美味」+ 厨师帽线稿 + 黄色笔刷 + 右列三张白边图 + 左下斜贴便签手写三行（c11，526 × 706）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p47-cooking-vlog',
  name: '厨房 Vlog·手写餐厅级美味·三张菜图·便签',
  board: { W: 526, H: 706, fx: 1.25, gx: [[-1, 1], [527, 1]], gy: [[-1, 1], [707, 1]] },
  texts: [
    ['kind', '英文类别', 'COOKING VLOG'],
    ['title', '手写标题', '在家也能做出\n餐厅级美味'],
    ['note', '便签三行', '简单食材\n轻松上手\n味道超赞！']
  ],
  rounds: [['roundSub', '小图圆角', 2]],
  cells: [hostUnder(526, 706, [1, 2, 3]), bc(358, 402, 127, 93, { roundKey: 'roundSub' }), bc(358, 500, 127, 85, { roundKey: 'roundSub' }), bc(358, 590, 127, 90, { roundKey: 'roundSub' })],
  under: (o, _B, g) => {
    for (const i of [1, 2, 3]) slot(o, g, i, true, 'food')
  },
  over: (o, t, g, B) => {
    const c = o.c
    const ink = pcol(o, 'ink', '标题字色', WHITE)
    mod(o, 'kind', '英文类别', () => kind(o, g, B, t('kind'), 37, 37, WHITE))
    mod(o, 'title', '手写标题', () => handRows(g, B, t('title'), [[230, 100], [230, 152]], [46, 48], -8, ink, ap(o, 0, 0.8), { ...MARK, shadow: SHD }))
    mod(o, 'hat', '厨师帽', () =>
      pop(g, ap(o, 0.5, 0.4), B.x(432), B.y(122), () => {
        const [x, y] = B.p(432, 118)
        const r = B.d(13)
        c.save()
        c.strokeStyle = ink
        c.lineWidth = B.d(2.8)
        c.lineJoin = 'round'
        c.lineCap = 'round'
        c.beginPath()
        c.moveTo(x - r * 1.35, y + r * 0.7)
        c.arc(x - r * 1.2, y - r * 0.15, r * 0.85, Math.PI * 0.6, Math.PI * 1.45)
        c.arc(x, y - r * 0.75, r * 1.05, Math.PI * 1.15, Math.PI * 1.85)
        c.arc(x + r * 1.2, y - r * 0.15, r * 0.85, Math.PI * 1.55, Math.PI * 0.4)
        c.lineTo(x + r * 1.35, y + r * 0.7)
        c.stroke()
        c.beginPath()
        rrSub(c, x - r * 1.35, y + r * 0.7, r * 2.7, r * 0.75, r * 0.15)
        c.stroke()
        c.beginPath()
        c.moveTo(x - r * 0.45, y + r * 0.2)
        c.lineTo(x - r * 0.45, y + r * 0.7)
        c.moveTo(x + r * 0.45, y + r * 0.2)
        c.lineTo(x + r * 0.45, y + r * 0.7)
        c.stroke()
        c.restore()
      })
    )
    mod(o, 'brush', '黄色笔刷线', () => brush(g, B, [85, 250], [380, 175], pcol(o, 'brushCol', '笔刷颜色', YEL), 6, ap(o, 0.6, 0.6)))
    mod(o, 'frames', '小图白边', () => rims(o, g, B, [1, 2, 3], ap(o, 0.1, 0.4)))
    mod(o, 'note', '便签', () =>
      rise(g, ap(o, 0.3, 0.5), B.d(20), () => {
        sheet(g, ...B.p(197, 610), B.d(272), B.d(185), -8, pcol(o, 'noteCol', '便签颜色', '#F7F1E6'), B.d(1.2), 6)
        tape(g, ...B.p(300, 522), B.k(40), 32, 'rgba(235,228,212,0.85)')
        handRows(g, B, t('note'), [[178, 565], [198, 610], [205, 655]], 26, -8, pcol(o, 'noteInk', '便签字色', NAVY), 1, THIN)
      })
    )
  }
})

// ═══════════════════════════════════════════════════════════════════
// 12 QUOTES：整屏口播（黄昏）+ 白色手写「生活很难 / 但你可以很棒」+ 黄色长笔刷 + 一行署名 + 引号 + 两行白字 + 细下划线（c12，532 × 706）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p47-quotes-vlog',
  name: '语录 Vlog·手写生活很难但你可以很棒·引号两行',
  board: { W: 532, H: 706, fx: 1.25, gx: [[-1, 1], [533, 1]], gy: [[-1, 1], [707, 1]] },
  texts: [
    ['kind', '英文类别', 'QUOTES'],
    ['title', '手写标题', '生活很难\n但你可以很棒'],
    ['to', '署名', '— 送给正在努力的你'],
    ['quote', '引语两行', '愿你在平凡的日子里\n也能拥有闪闪发光的瞬间']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const c = o.c
    const ink = pcol(o, 'ink', '字色', WHITE)
    mod(o, 'kind', '英文类别', () => kind(o, g, B, t('kind'), 37, 37, WHITE))
    mod(o, 'title', '手写标题', () => {
      const k = ap(o, 0, 0.8)
      handRows(g, B, t('title'), [[175, 128], [258, 188]], 55, -8, ink, k, { ...MARK, shadow: SHD })
      const k2 = clamp(k * 2 - 1, 0, 1)
      flick(g, B.x(45), B.y(100), B.d(8), -130, ink, B.d(2), k2)
      flick(g, B.x(462), B.y(140), B.d(8), -60, ink, B.d(2), k2)
    })
    mod(o, 'brush', '黄色笔刷线', () => brush(g, B, [100, 285], [470, 180], pcol(o, 'brushCol', '笔刷颜色', YEL), 6, ap(o, 0.6, 0.6)))
    mod(o, 'to', '署名', () => tilt(g, B.x(375), B.y(268), -3, () => inkLine(g, t('to'), 0, 0, HEI(B.k(23), ink, 500, { align: 'center', maxW: B.d(260), shadow: SHD }), ap(o, 0.5, 0.5))))
    mod(o, 'quote', '引号 + 两行', () => {
      const k = ap(o, 0.55, 0.7)
      if (k <= 0) return
      c.save()
      c.globalAlpha *= clamp(k * 2, 0, 1)
      quotes(g, B.x(80), B.y(572), B.d(7.5), ink, true)
      c.restore()
      const rows = rowsOf(t('quote'), 2)
      const ts = HEI(B.k(24), ink, 500, { align: 'left', maxW: B.d(400), shadow: SHD })
      rows.forEach((s, i) => line(g, s, B.x(70), B.y(612 + 40 * i), ts, clamp(k * 2.2 - i * 0.6, 0, 1)))
      c.save()
      c.globalAlpha *= clamp(k * 2 - 1, 0, 1)
      c.strokeStyle = rgba(ink, 0.85)
      c.lineWidth = B.d(2)
      c.lineCap = 'round'
      c.beginPath()
      c.moveTo(B.x(70), B.y(669))
      c.lineTo(B.x(340), B.y(669))
      c.stroke()
      c.restore()
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 13 FASHION：浅灰绿纸 + 深色手写「今日穿搭 / 分享」+ 心 + 三个小字 + 衣架线稿 + 斜放白框竖长人像（主画面）+ 右列三张单品图（c13，534 × 668）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p47-fashion-vlog',
  name: '穿搭 Vlog·手写今日穿搭·竖长人像·三张单品',
  board: {
    W: 534,
    H: 668,
    fx: 1.25,
    gx: [[-1, 1], [535, 1]],
    gy: [[-1, 1], [669, 1]],
    // 横屏 / 方屏：拉开到 1.4 倍，人像和三张单品跟着变宽；还多的宽插在左列手写和人像之间、人像和单品列之间（各分一点）、两边
    wide: { fx: 1.4, gx: [[-1, 1], [198, 0.6], [399, 0.4], [535, 1]] }
  },
  texts: [
    ['kind', '英文类别', 'FASHION'],
    ['title', '手写标题', '今日穿搭\n分享'],
    ['words', '三个小字（用 / 分隔）', '简单/舒适/有气质']
  ],
  rounds: [
    ['roundPic', '人像圆角', 0],
    ['roundSub', '单品圆角', 2]
  ],
  cells: [
    { ...bc(210, 78, 176, 528, { anim: 'none', rotate: 2, roundKey: 'roundPic' }), wide: { stretch: 'x' } },
    { ...bc(412, 70, 93, 152, { roundKey: 'roundSub' }), wide: { stretch: 'x' } },
    { ...bc(412, 240, 93, 150, { roundKey: 'roundSub' }), wide: { stretch: 'x' } },
    { ...bc(412, 405, 93, 150, { roundKey: 'roundSub' }), wide: { stretch: 'x' } }
  ],
  under: (o, B, g) => {
    paperBg(o, '#EEF0EA', '#E8ECE3')
    mod(o, 'wash', '绿色水彩', () => {
      const c = o.c
      for (const [x, y, r, a] of [
        [150, 430, 150, 0.28],
        [60, 610, 130, 0.22],
        [300, 640, 120, 0.16]
      ]) {
        const [px, py] = B.p(x, y)
        const gr = c.createRadialGradient(px, py, 0, px, py, B.d(r))
        gr.addColorStop(0, rgba('#9DBB8A', a))
        gr.addColorStop(1, rgba('#9DBB8A', 0))
        c.save()
        c.fillStyle = gr
        c.fillRect(0, 0, o.w, o.h)
        c.restore()
      }
    })
    paperMat(o, B, 0, 9, 9, 3, '#FCFCFA', 0.8)
    for (const i of [1, 2, 3]) slot(o, g, i, false, 'shirt')
  },
  over: (o, t, g, B) => {
    const c = o.c
    const ink = pcol(o, 'ink', '字色', NAVY)
    mod(o, 'kind', '英文类别', () => kind(o, g, B, t('kind'), 45, 37, '#45484E'))
    mod(o, 'title', '手写标题', () => {
      const k = ap(o, 0, 0.8)
      // 两行 + 心 + 下划线是一组（横屏拉开时整体平移，不散开）
      const T = near(B, 110)
      handRows(g, T, t('title'), [[138, 100], [88, 162]], 45, -10, ink, k, MARK)
      dHeart(g, ...T.p(178, 145), B.k(13), ink, clamp(k * 2 - 1, 0, 1), false, 'hand')
      brush(g, T, [45, 215], [190, 200], pcol(o, 'lineCol', '下划线颜色', '#8DB08A'), 3, clamp(k * 2 - 1, 0, 1))
    })
    mod(o, 'words', '三个小字', () => {
      const k = ap(o, 0.4, 0.6)
      listOf(t('words'))
        .slice(0, 3)
        .forEach((s, i) => line(g, s, B.x(50), B.y(290 + 46 * i), { ...hand(ink, THIN), size: B.k(24), align: 'left', maxW: B.d(120) }, clamp(k * 2.4 - i * 0.6, 0, 1)))
    })
    mod(o, 'hanger', '衣架', () =>
      pop(g, ap(o, 0.6, 0.4), B.x(70), B.y(495), () => {
        const [x, y] = B.p(70, 478)
        c.save()
        c.strokeStyle = ink
        c.lineWidth = B.d(2.8)
        c.lineJoin = 'round'
        c.lineCap = 'round'
        c.beginPath()
        c.arc(x, y, B.d(7), Math.PI * 1.1, Math.PI * 2.4)
        c.lineTo(x, y + B.d(12))
        c.lineTo(x - B.d(34), y + B.d(36))
        c.lineTo(x + B.d(34), y + B.d(36))
        c.closePath()
        c.stroke()
        c.restore()
      })
    )
    mod(o, 'frames', '单品白边', () => rims(o, g, B, [1, 2, 3], ap(o, 0.1, 0.4), 5))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 14 TECH：浅蓝 + 深色手写「手机拍照 / 小技巧」+ 相机线稿 + 三项蓝勾 + 斜放白框手持手机大图（主画面）+ 两张小图 + 蓝色手写一句 + 箭头（c14，522 × 668）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p47-tech-vlog',
  name: '数码 Vlog·手写手机拍照小技巧·三项·两张小图',
  board: { W: 522, H: 668, fx: 1.25, gx: [[-1, 1], [523, 1]], gy: [[-1, 1], [669, 1]] },
  texts: [
    ['kind', '英文类别', 'TECH'],
    ['title', '手写标题', '手机拍照\n小技巧'],
    ['items', '三项（用 / 分隔）', '构图技巧/光线运用/后期调色'],
    ['hand', '手写一句', '拍出更美的\n生活瞬间']
  ],
  rounds: [
    ['roundBig', '大图圆角', 1.6],
    ['roundSub', '小图圆角', 2]
  ],
  cells: [
    bc(48, 213, 246, 364, { anim: 'none', rotate: 3, roundKey: 'roundBig' }),
    bc(320, 327, 85, 103, { roundKey: 'roundSub' }),
    bc(416, 327, 82, 105, { roundKey: 'roundSub' })
  ],
  under: (o, B, g) => {
    paperBg(o, '#DCEBFA', '#E6F1FC')
    paperMat(o, B, 0, 8, 8, 4, '#F7FAFD', 0.6)
    for (const i of [1, 2]) slot(o, g, i, false, 'image')
  },
  over: (o, t, g, B) => {
    const ink = pcol(o, 'ink', '字色', '#1A2240')
    const blue = pcol(o, 'blueCol', '蓝色', '#2E5FD0')
    mod(o, 'kind', '英文类别', () => kind(o, g, B, t('kind'), 40, 37, '#3A4050'))
    mod(o, 'title', '手写标题', () => handRows(g, B, t('title'), [[140, 105], [165, 158]], 46, -10, ink, ap(o, 0, 0.8), MARK))
    mod(o, 'camera', '相机', () => pop(g, ap(o, 0.5, 0.4), B.x(300), B.y(123), () => glyph(g, 'camera', B.x(300), B.y(123), B.k(25), ink, { lw: B.k(2.8) })))
    mod(o, 'items', '三项蓝勾', () =>
      listOf(t('items'))
        .slice(0, 3)
        .forEach((s, i) => {
          const k = ap(o, 0.3 + i * 0.1, 0.4)
          if (k <= 0) return
          const y = B.y(186 + 47 * i)
          dot(g, B.x(348), y, B.d(10.5) * clamp(k * 1.6, 0, 1), 'rgba(0,0,0,0)', blue, B.d(2.4))
          tick(g, B.x(349), y, B.d(5.5) * clamp(k * 1.6, 0, 1), blue, B.d(2.6))
          line(g, s, B.x(372), y, HEI(B.k(25), ink, 500, { align: 'left', maxW: B.d(140) }), k)
        })
    )
    mod(o, 'frames', '小图白边', () => rims(o, g, B, [1, 2], ap(o, 0.1, 0.4), 4))
    mod(o, 'hand', '手写一句', () => {
      const k = ap(o, 0.6, 0.8)
      handRows(g, B, t('hand'), [[410, 515], [405, 565]], 25, -10, blue, k, THIN)
      const k2 = clamp(k * 2 - 1, 0, 1)
      dHeart(g, ...B.p(487, 530), B.k(12), blue, k2, false, 'hand')
      handArrow(g, [B.p(355, 622), B.p(430, 610), B.p(497, 588)], blue, B.d(2.4), k2)
      flick(g, B.x(338), B.y(482), B.d(7), -110, blue, B.d(1.8), k2)
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 15 MOVIE：整屏口播（海边黄昏）+ 白色手写「这部电影 / 值得一看」+ 场记板 + 黄色笔刷 + 一行小字 + 底部五格胶片小图 + 中间播放键（c15，526 × 668）
// ═══════════════════════════════════════════════════════════════════

/** c15 五格小图的左右边（参考像素） */
const FILM15: Array<[number, number]> = [
  [25, 108],
  [111, 198],
  [202, 298],
  [301, 390],
  [393, 490]
]

talk({
  id: 'p47-movie-vlog',
  name: '电影 Vlog·手写这部电影值得一看·五格胶片·播放键',
  board: { W: 526, H: 668, fx: 1.25, gx: [[-1, 1], [527, 1]], gy: [[-1, 1], [669, 1]] },
  texts: [
    ['kind', '英文类别', 'MOVIE'],
    ['title', '手写标题', '这部电影\n值得一看'],
    ['sub', '小字', '关于成长 · 关于爱 · 关于我们']
  ],
  rounds: [['roundSub', '小图圆角', 1.6]],
  cells: [hostUnder(526, 668, [1, 2, 3, 4, 5]), ...FILM15.map(([a, b]) => bc(a, 482, b - a, 110, { roundKey: 'roundSub' }))],
  under: (o, _B, g) => {
    for (const i of [1, 2, 3, 4, 5]) slot(o, g, i, true, 'video')
  },
  over: (o, t, g, B) => {
    const c = o.c
    const ink = pcol(o, 'ink', '字色', WHITE)
    mod(o, 'kind', '英文类别', () => kind(o, g, B, t('kind'), 37, 37, WHITE))
    mod(o, 'title', '手写标题', () => handRows(g, B, t('title'), [[138, 100], [162, 158]], [48, 52], -8, ink, ap(o, 0, 0.8), { ...MARK, shadow: SHD }))
    mod(o, 'clap', '场记板', () =>
      pop(g, ap(o, 0.5, 0.4), B.x(350), B.y(128), () =>
        tilt(g, B.x(350), B.y(128), -8, () => {
          const s = B.d(25)
          block(g, -s, -s * 0.15, s * 2, s * 1.15, s * 0.16, ink)
          c.save()
          c.translate(-s, -s * 0.25)
          c.rotate(-0.22)
          block(g, 0, -s * 0.42, s * 2, s * 0.42, s * 0.08, ink)
          c.fillStyle = '#1E2230'
          for (let j = 0; j < 4; j += 1) {
            c.beginPath()
            c.moveTo(s * (0.2 + j * 0.48), -s * 0.42)
            c.lineTo(s * (0.44 + j * 0.48), -s * 0.42)
            c.lineTo(s * (0.24 + j * 0.48), 0)
            c.lineTo(s * (0.0 + j * 0.48), 0)
            c.closePath()
            c.fill()
          }
          c.restore()
        })
      )
    )
    mod(o, 'brush', '黄色笔刷线', () => brush(g, B, [40, 245], [235, 195], pcol(o, 'brushCol', '笔刷颜色', YEL), 6, ap(o, 0.6, 0.6)))
    mod(o, 'sub', '小字', () => handRows(g, B, t('sub'), [[305, 218]], 22, -10, ink, ap(o, 0.5, 0.6), { ...THIN, shadow: SHD }))
    mod(o, 'frames', '小图白边', () => rims(o, g, B, [1, 2, 3, 4, 5], ap(o, 0.1, 0.4), 3))
    mod(o, 'play', '播放键', () =>
      pop(g, ap(o, 0.4, 0.45), B.x(273), B.y(480), () => {
        c.save()
        c.shadowColor = 'rgba(0,0,0,0.4)'
        c.shadowBlur = B.d(10)
        dot(g, B.x(273), B.y(480), B.d(27), rgba(pcol(o, 'playCol', '播放键颜色', WHITE), 0.95))
        c.restore()
        playTri(g, B.x(276), B.y(480), B.d(11), '#1E2230')
      })
    )
  }
})

// ═══════════════════════════════════════════════════════════════════
// 16 VLOG（定格美好）：整屏口播 + 白色手写「定格生活里的 / 小美好」+ 心 + 淡黄笔刷 + 右侧四项点列 + 右下白色笔刷块手写两行 + 心（c16，532 × 668）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p47-moments-vlog',
  name: '生活 Vlog·手写定格小美好·四项点列·白色笔刷块',
  board: { W: 532, H: 668, fx: 1.25, gx: [[-1, 1], [533, 1]], gy: [[-1, 1], [669, 1]] },
  texts: [
    ['kind', '英文类别', 'VLOG'],
    ['title', '手写标题', '定格生活里的\n小美好'],
    ['items', '点列（用 / 分隔）', '旅行/美食/生活/日常'],
    ['hand', '笔刷块手写', '用镜头\n收藏每一份温柔']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const ink = pcol(o, 'ink', '标题字色', WHITE)
    const navy = pcol(o, 'navyCol', '深色字', NAVY)
    mod(o, 'kind', '英文类别', () => kind(o, g, B, t('kind'), 40, 37, WHITE))
    mod(o, 'title', '手写标题', () => {
      const k = ap(o, 0, 0.8)
      handRows(g, B, t('title'), [[205, 108], [238, 175]], [47, 50], [-10, -8], ink, k, { ...MARK, shadow: SHD })
      dHeart(g, ...B.p(343, 132), B.k(14), ink, clamp(k * 2 - 1, 0, 1), false, 'hand')
      flick(g, B.x(42), B.y(112), B.d(8), -130, ink, B.d(2), clamp(k * 2 - 1, 0, 1))
    })
    mod(o, 'brush', '淡黄笔刷线', () => brush(g, B, [140, 245], [365, 175], pcol(o, 'brushCol', '笔刷颜色', '#F6E7A0'), 5, ap(o, 0.6, 0.6)))
    mod(o, 'items', '点列', () =>
      listOf(t('items'))
        .slice(0, 4)
        .forEach((s, i) => {
          const k = ap(o, 0.35 + i * 0.1, 0.4)
          if (k <= 0) return
          const y = B.y(218 + 40.7 * i)
          // 深色字带一圈淡白描边：压在亮天空、暗画面上都看得清
          dot(g, B.x(414), y, B.d(2.6) * clamp(k * 1.6, 0, 1), navy, 'rgba(255,255,255,0.75)', B.d(1.6))
          line(g, s, B.x(432), y, HEI(B.k(24), navy, 600, { align: 'left', maxW: B.d(90), stroke: 'rgba(255,255,255,0.75)', strokeW: B.k(24) * 0.16 }), k)
        })
    )
    mod(o, 'card', '白色笔刷块', () =>
      rise(g, ap(o, 0.45, 0.5), B.d(20), () => {
        sheet(g, ...B.p(378, 543), B.d(250), B.d(160), -10, rgba(pcol(o, 'cardCol', '笔刷块颜色', WHITE), 0.92), B.d(5), 7, 0, 'rgba(0,0,0,0.12)')
        handRows(g, B, t('hand'), [[335, 515], [380, 563]], 24, -12, navy, 1, THIN)
        dHeart(g, ...B.p(475, 512), B.k(11), navy, 1, false, 'hand')
        dHeart(g, ...B.p(462, 560), B.k(7), pcol(o, 'heartCol', '小红心颜色', '#E4505A'), 1, true)
      })
    )
  }
})
