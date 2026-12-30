/**
 * 排版 P56（「排版参考1/排版-开发2/极简 pastel 手机模板拼贴板.png」：16 款浅蓝灰底的手机模板——
 * 人像 + 右列三图 + 头像署名、三张斜切照片 + 左上色块 + 色卡圆点、01–04 编号步骤 + 右列四图、左右两图前后对比滑块、
 * 人像 + 右列三图 + 引号金句 + 爱心、大图 + 三张小图 + 三个圆圈图标、引号圆 + 竖线 + 竖长图、聊天界面（头像气泡 + 图片消息 + 输入栏）、
 * 三张斜放拍立得 + 胶带 + 手绘心 / 弯箭头、播放器（大图 + 进度条 + 控件 + 三张缩略图）、色点清单 + 右列四张横图、
 * 三条斜切照片（人像在上）+ 右下斜角色块、六格图标、时间轴 + 四张横图、编号清单 + 右列四图、竖排三图 + 色点 + 小枝叶）。
 * 参考里的灰色占位条换成可改的小字（默认文案用泛称），原图没有占位条的地方不加字；卡外那道浅色卡边 / 落影是图集的，不画。
 *
 * 版面：每格放大 2 倍（_tmp_pb/p56/cNN.png，kb54/boxes-p56.json 量的框），版面 = 卡片里面（裁图 x 3..481、y 4..H + 4），量法见 talkKit.ts。
 * 这 16 张都比 9:16 宽：9:16 下按宽撑满，多出来的高按 gy 插缝（插在照片中间让照片跟着变高，或插在行与行之间）；横屏 / 方屏是居中一栏，两边铺底色。
 * 斜切 / 斜放的照片是多边形格（顶点各自落位），gy 只插在不跨斜边的高度上，斜边任何画幅里都不变形。
 * 第 0 格 = 最下层轨道（口播 / 主图）；其余素材格没放素材时露出底层画的占位（衬板 + 淡图标 / 人形 / 图标圆）。
 */
import { numParam } from '../motionParams'
import { roundedPolySub } from '../split'
import { TAU, clamp, heart, rgba, shade as tone } from '../stickerPack/kit'
import { type TS, dCurl, eb, eo, line, strokeIt, trimPath } from './els'
import {
  HEI,
  type BM,
  type Board,
  type G,
  type Glyph,
  type O,
  type Pt,
  ap,
  bc,
  bcircle,
  bpoly,
  cellPath,
  cellRing,
  glyph,
  lightBg,
  listOf,
  mod,
  outside,
  pcol,
  pop,
  rise,
  rowsFill,
  slideIn,
  slot,
  talk,
  withK
} from './talkKit'
import { type Tail, block, bubble, disc, face, heartO, playTri, quoteMk, shade, tall, tape, widest } from './talkB2'

/** 卡片底色（取色：裁图空白处 #F8F9FA–#FBFCFD） */
const BG1 = '#FAFBFD'

const BG2 = '#F6F8FB'

/** 占位条换成的小字：主字 / 副字 */
const INK = '#4E5D78'

const SUB = '#98A4B7'

/** 编号 / 线稿图标的深色 */
const NAVY = '#1E2A44'

/** 四个编号圆（取色：蓝 / 绿 / 桃 / 薰衣草） */
const DOT4 = ['#AACEFB', '#ADD2C7', '#FBC7AB', '#C9C4F3']

const DOT_KEYS: Array<[string, string]> = [
  ['dot1', '第一个圆颜色'],
  ['dot2', '第二个圆颜色'],
  ['dot3', '第三个圆颜色'],
  ['dot4', '第四个圆颜色']
]

/** 版面 = 卡片里面（裁图 x 3..481、y 4..H + 4）；9:16 多的高按 gy 插缝，横屏 / 方屏居中一栏、横向最多拉开 fx 倍 */
const bd = (H: number, gy?: Array<[number, number]>, fx = 1.12): Board => ({ x0: 3, y0: 4, W: 478, H, gy, fx })

/** 参考坐标点 → 画面像素 */
const P = (B: BM, pts: Array<[number, number]>): Pt[] => pts.map(([x, y]): Pt => [B.x(x), B.y(y)])

/** 整屏卡片底色（浅蓝灰，上下微渐变；颜色是「背景色（上 / 下）」参数） */
function pastel(o: O, B: BM): void {
  lightBg(o, B, [], BG1, BG2)
}

/** 格子底下一层淡落影（under 里画：按格子形状铺一块底色带影子，格子盖上去只露出影子）；跟着格子入场淡进来 */
function lift(o: O, B: BM, idx: number[], a = 0.13, blur = 12, oy = 4): void {
  const k = o.thumb ? 1 : clamp(o.t / Math.max(0.2, o.intro), 0, 1)
  if (k <= 0) return
  const c = o.c
  c.save()
  c.shadowColor = `rgba(40,60,100,${(a * k).toFixed(3)})`
  c.shadowBlur = B.d(blur)
  c.shadowOffsetY = B.d(oy)
  c.fillStyle = pcol(o, 'bg1', '背景色（上）', BG1)
  for (const i of idx) {
    if (!o.cells[i]) continue
    c.beginPath()
    cellPath(o, i)
    c.fill()
  }
  c.restore()
}

/** 人形（实心头 + 肩，肩膀伸到圆底被裁掉）：圆心 x, y、圆半径 r（像素） */
function personSolid(c: CanvasRenderingContext2D, x: number, y: number, r: number, ink: string): void {
  c.fillStyle = ink
  c.beginPath()
  c.arc(x, y - r * 0.18, r * 0.34, 0, TAU)
  c.fill()
  c.beginPath()
  c.ellipse(x, y + r * 0.86, r * 0.66, r * 0.56, 0, 0, TAU)
  c.fill()
}

/** 圆头像格的人形占位（没放素材时露出来）：底色圆 + 浅色人形 */
function avatarSlot(o: O, i: number, fill: string, ink: string): void {
  const cl = o.cells[i]
  if (!cl) return
  const c = o.c
  c.save()
  c.beginPath()
  cellPath(o, i)
  c.clip()
  c.fillStyle = fill
  c.fillRect(cl.x - 1, cl.y - 1, cl.w + 2, cl.h + 2)
  personSolid(c, cl.x + cl.w / 2, cl.y + cl.h / 2, Math.min(cl.w, cl.h) / 2, ink)
  c.restore()
}

/** 聊天里的人形头像（蓝圆 + 深一点的细边 + 白色空心头 + 平底肩膀）：圆心 x, y、半径 r（像素） */
function personDisc(g: G, x: number, y: number, r: number, fill: string, ink: string): void {
  disc(g, x, y, r, fill, '', undefined, tone(fill, -0.1), Math.max(1, r * 0.07))
  const c = g.c
  c.save()
  c.beginPath()
  c.arc(x, y - r * 0.3, r * 0.27, 0, TAU)
  c.strokeStyle = ink
  c.lineWidth = r * 0.13
  c.stroke()
  c.beginPath()
  c.ellipse(x, y + r * 0.56, r * 0.6, r * 0.46, 0, Math.PI, TAU)
  c.closePath()
  c.fillStyle = ink
  c.fill()
  c.restore()
}

/** 编号圆（浅色圆 + 深一点的细边 + 编号）：r 像素 */
function numDot(g: G, x: number, y: number, r: number, col: string, label: string, ts: TS): void {
  disc(g, x, y, r, col, label, ts, tone(col, -0.07), Math.max(1, r * 0.05))
}

/** 圆头横线（x0 → x1，按 k 从左往右画出来），像素 */
function hline(g: G, x0: number, x1: number, y: number, lw: number, col: string, k: number): void {
  if (k <= 0 || x1 <= x0) return
  const c = g.c
  c.save()
  c.lineCap = 'round'
  c.strokeStyle = col
  c.lineWidth = lw
  c.beginPath()
  c.moveTo(x0, y)
  c.lineTo(x0 + (x1 - x0) * eo(k), y)
  c.stroke()
  c.restore()
}

/** 圆头竖线（y0 → y1，按 k 从上往下画出来），像素 */
function vline(g: G, x: number, y0: number, y1: number, lw: number, col: string, k: number): void {
  if (k <= 0 || y1 <= y0) return
  const c = g.c
  c.save()
  c.lineCap = 'round'
  c.strokeStyle = col
  c.lineWidth = lw
  c.beginPath()
  c.moveTo(x, y0)
  c.lineTo(x, y0 + (y1 - y0) * eo(k))
  c.stroke()
  c.restore()
}

/** 翻页圆点：xs 圆心 x、y、亮点直径 d0 / 其余 d1（参考像素）；亮的那颗每 1.6 秒往后挪一颗（缩略图停在第一颗） */
function pageDots(o: O, g: G, B: BM, xs: number[], y: number, d0: number, d1: number, hot: string, dim: string, k: number): void {
  if (k <= 0) return
  const on = g.still ? 0 : Math.floor(o.t / 1.6) % xs.length
  withK(g, k, () => xs.forEach((x, i) => disc(g, B.x(x), B.y(y), B.d((i === on ? d0 : d1) / 2), i === on ? hot : dim)))
}

/** 以 (cx, cy) 为中心、转 deg 度的矩形四个角（参考像素；左上、右上、右下、左下） */
function rotRect(cx: number, cy: number, w: number, h: number, deg: number): Pt[] {
  const a = (deg * Math.PI) / 180
  const cs = Math.cos(a)
  const sn = Math.sin(a)
  const pts: Pt[] = [
    [-w / 2, -h / 2],
    [w / 2, -h / 2],
    [w / 2, h / 2],
    [-w / 2, h / 2]
  ]
  return pts.map(([x, y]): Pt => [cx + x * cs - y * sn, cy + x * sn + y * cs])
}

/**
 * 拍立得白框：按第 i 格（四边形格）这一帧的四个角往外扩（格子挪 / 缩放 / 斜放都对得上），pad 三边、foot 下边留白（参考像素）。
 * avoid = 不许盖到的格子（自己那张 + 压在它上面的几张），从下往上依次画；落影压在下面那张上
 */
function polaFrame(o: O, B: BM, i: number, pad: number, foot: number, avoid: number[], fill: string, k: number): void {
  const q = o.cells[i]?.poly
  if (!q || q.length !== 4 || k <= 0) return
  const [a, b, , d] = q
  const ul = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  const vl = Math.hypot(d[0] - a[0], d[1] - a[1]) || 1
  const u: Pt = [(b[0] - a[0]) / ul, (b[1] - a[1]) / ul]
  const v: Pt = [(d[0] - a[0]) / vl, (d[1] - a[1]) / vl]
  const p = B.d(pad)
  const f = B.d(foot)
  const off = (pt: readonly [number, number], su: number, sv: number): Pt => [pt[0] + u[0] * su + v[0] * sv, pt[1] + u[1] * su + v[1] * sv]
  const pts = [off(q[0], -p, -p), off(q[1], p, -p), off(q[2], p, f), off(q[3], -p, f)]
  const c = o.c
  outside(o, avoid, () => {
    c.save()
    c.globalAlpha *= clamp(k * 1.5, 0, 1)
    c.shadowColor = 'rgba(30,45,80,0.2)'
    c.shadowBlur = B.d(14)
    c.shadowOffsetY = B.d(4)
    c.beginPath()
    roundedPolySub(c, pts, B.d(3))
    c.fillStyle = fill
    c.fill()
    c.restore()
  })
}

/**
 * 聊天气泡（最多两行字）：x = 左边（right = 右边，往左长）、上沿 y0、最小宽 w0、高 h（参考像素）；
 * 尾巴在靠头像那一侧的上角；字按 ys 两行中线写（一行时写在两行中间）。按 k 从头像那边滑进来
 */
function chatMsg(g: G, B: BM, s: string, x: number, y0: number, w0: number, h: number, fill: string, right: boolean, ys: [number, number], ts: TS, k: number): void {
  const rows = rowsFill(g, s, ts, B.d(300), 2)
  if (!rows.length || k <= 0) return
  const w = Math.max(B.d(w0), widest(g, rows, { ...ts, maxW: B.d(300) }) + B.d(44))
  const top = B.y(y0)
  const hh = B.y(y0 + h) - top
  const x0 = right ? B.x(x) - w : B.x(x)
  const x1 = x0 + w
  const tail: Tail = right
    ? [x1 - 1, top + B.d(18), x1 - 1, top + B.d(38), x1 + B.d(11), top + B.d(25)]
    : [x0 + 1, top + B.d(9), x0 + 1, top + B.d(29), x0 - B.d(10), top + B.d(4)]
  const yy = rows.length > 1 ? ys : [(ys[0] + ys[1]) / 2]
  slideIn(g, k, (right ? 1 : -1) * B.d(18), () => {
    bubble(g, x0, top, w, hh, B.d(16), fill, tail)
    rows.forEach((r, j) => line(g, r, x0 + B.d(22), B.y(yy[j] ?? yy[0]), { ...ts, maxW: B.d(300) }, clamp(k * 1.6 - j * 0.4, 0, 1)))
  })
}

// ═══════════════════════════════════════════════════════════════════
// 01 人像 + 右列三图：左大人像（口播）+ 右列三张竖图 + 底部灰头像 + 署名两行（参考是灰色占位条）+ 三颗页点（c01，478 × 792）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p56-portrait-side-three',
  name: '人像出镜·右列三图·头像署名·页点',
  board: bd(792, [[142, 1], [334, 1], [530, 1], [660, 0.6]]),
  texts: [
    ['name', '署名', '周末的小确幸'],
    ['sub', '署名下小字', '记录生活里的美好']
  ],
  rounds: [['roundSub', '照片圆角', 2]],
  // 第 1–3 格 = 右列配图，第 4 格 = 小头像（素材格，没放素材是灰色人形）
  cells: [
    bc(25, 43, 275, 588, tall({ roundKey: 'roundSub' }), 'y'),
    bc(315, 43, 144, 198, { roundKey: 'roundSub' }, 'y'),
    bc(315, 255, 144, 158, { roundKey: 'roundSub' }, 'y'),
    bc(315, 427, 144, 204, { roundKey: 'roundSub' }, 'y'),
    bcircle(54.5, 688.5, 46, { anim: 'fade' })
  ],
  under: (o, B, g) => {
    pastel(o, B)
    lift(o, B, [0, 1, 2, 3])
    const icons: Glyph[] = ['mountain', 'cup', 'waves']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
    avatarSlot(o, 4, '#CAD2DD', '#EEF1F5')
  },
  over: (o, t, g, B) => {
    cellRing(o, g, 4, '#FFFFFF', B.k(2.5), ap(o, 0.1, 0.4), 'rgba(40,60,100,0.16)', B.k(5))
    mod(o, 'sign', '署名', () => {
      const k = ap(o, 0.2, 0.5)
      rise(g, k, B.d(10), () => {
        line(g, t('name'), B.x(96), B.y(679), HEI(B.k(25), pcol(o, 'ink', '字色', INK), 700, { align: 'left', maxW: B.d(360) }), k)
        line(g, t('sub'), B.x(96), B.y(712), HEI(B.k(17), pcol(o, 'subInk', '小字颜色', SUB), 500, { align: 'left', maxW: B.d(360) }), ap(o, 0.35, 0.5))
      })
    })
    mod(o, 'dots', '页点', () =>
      pageDots(o, g, B, [204, 237.5, 271], 751, 19, 17, pcol(o, 'dotCol', '页点颜色', '#798DA6'), '#D7DDE7', ap(o, 0.5, 0.4))
    )
  }
})

// ═══════════════════════════════════════════════════════════════════
// 02 三张斜切照片：三张同宽照片之间斜着留白缝（第一张左上缺一角，放两块半透明色块）+ 底部三颗色卡圆点 + 一道细线（c02，478 × 792）
// ═══════════════════════════════════════════════════════════════════

/** c02 三张照片（斜边斜率 -0.154：左边比右边低 64） */
const SLANT02: Pt[][] = [
  [
    [36, 144.4],
    [152, 126.6],
    [152, 77],
    [452, 77],
    [452, 270],
    [36, 334.4]
  ],
  [
    [36, 344.4],
    [452, 281],
    [452, 478],
    [36, 542.4]
  ],
  [
    [36, 552.4],
    [452, 488],
    [452, 677],
    [36, 677]
  ]
]

/** c02 三颗色卡圆点的圆心 x */
const SW02 = [65, 119, 173.5]

talk({
  id: 'p56-slant-three',
  name: '斜切三图拼贴·左上色块·色卡圆点',
  // 缝都插在不跨斜边的高度上（照片中间），斜边不变形
  board: bd(792, [[20, 0.4], [200, 1], [412, 1], [600, 1], [690, 0.4]]),
  rounds: [['roundSub', '照片圆角', 1.8]],
  cells: SLANT02.map((pts, i) => bpoly(pts, { roundKey: 'roundSub', roundPoly: true, anim: i ? 'fade' : 'none' })),
  under: (o, B, g) => {
    pastel(o, B)
    lift(o, B, [0, 1, 2], 0.1)
    slot(o, g, 1, false, 'home')
    slot(o, g, 2, false, 'pine')
  },
  over: (o, _t, g, B) => {
    artMod(o, 'notes', '左上色块', () => {
      const k = ap(o, 0.1, 0.5)
      if (k <= 0) return
      const [x, y] = B.p(73, 87)
      pop(g, k, x, y, () => {
        block(g, B.x(99), B.y(63), B.d(50), B.d(55), B.d(6), rgba(pcol(o, 'noteCol2', '后面色块颜色', '#E2ECE7'), 0.92))
        shade(g, 'rgba(60,110,190,0.18)', B.d(8), B.d(2), () =>
          block(g, B.x(37), B.y(44), B.d(72), B.d(86), B.d(7), rgba(pcol(o, 'noteCol', '前面色块颜色', '#ACD2FD'), 0.88))
        )
      })
    })
    artMod(o, 'swatch', '色卡圆点', () => {
      const cols = [pcol(o, 'sw1', '第一颗颜色', '#B4D6FB'), pcol(o, 'sw2', '第二颗颜色', '#B4D5CA'), pcol(o, 'sw3', '第三颗颜色', '#F1E2D0')]
      SW02.forEach((x, i) => {
        const [cx, cy] = B.p(x, 723.5)
        pop(g, ap(o, 0.3 + i * 0.1, 0.4), cx, cy, () => disc(g, cx, cy, B.d(22.5), cols[i]))
      })
    })
    artMod(o, 'rule', '细线', () => hline(g, B.x(223), B.x(435), B.y(727.5), B.d(4), pcol(o, 'ruleCol', '细线颜色', '#B2BDCC'), ap(o, 0.5, 0.6)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 03 编号步骤：左列四个 pastel 编号圆「01–04」（竖线连起来）+ 每个圆右边一行字（参考是灰色占位条）+ 右列四张图（c03，478 × 792）
// ═══════════════════════════════════════════════════════════════════

const DISC03 = [117.5, 303, 486, 669]

const LINK03: Array<[number, number]> = [
  [166, 255],
  [351, 439],
  [533, 621]
]

talk({
  id: 'p56-steps-four',
  name: '编号步骤·01–04·右列四图',
  board: bd(792, [[4, 0.4], [231, 1], [408, 1], [591, 1], [796, 0.4]]),
  texts: [['items', '四步（| 分隔）', '整理桌面|做顿好饭|城市漫步|拍照记录']],
  rounds: [['roundSub', '照片圆角', 1.8]],
  cells: [
    bc(282, 74, 171, 147, { roundKey: 'roundSub', anim: 'none' }),
    bc(282, 242, 171, 155, { roundKey: 'roundSub' }),
    bc(282, 420, 171, 161, { roundKey: 'roundSub' }),
    bc(282, 602, 171, 151, { roundKey: 'roundSub' })
  ],
  under: (o, B, g) => {
    pastel(o, B)
    lift(o, B, [0, 1, 2, 3], 0.1)
    const icons: Glyph[] = ['food', 'home', 'camera']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
  },
  over: (o, t, g, B) => {
    mod(o, 'steps', '编号步骤', () => {
      const cols = DOT_KEYS.map(([key, label], i) => pcol(o, key, label, DOT4[i]))
      const link = pcol(o, 'linkCol', '连线颜色', '#A3B0C3')
      const nts = HEI(B.k(24), pcol(o, 'numInk', '编号颜色', NAVY), 700)
      const ts = HEI(B.k(22), pcol(o, 'ink', '字色', INK), 600, { align: 'left', maxW: B.d(150) })
      const items = listOf(t('items'))
      LINK03.forEach(([a, b], i) => vline(g, B.x(69), B.y(a), B.y(b), B.d(4.5), link, ap(o, 0.25 + i * 0.16, 0.4)))
      DISC03.forEach((y, i) => {
        const [x, cy] = B.p(71, y)
        const k = ap(o, 0.1 + i * 0.16, 0.45)
        pop(g, k, x, cy, () => numDot(g, x, cy, B.d(37.5), cols[i], String(i + 1).padStart(2, '0'), nts))
        const s = items[i]
        if (s) slideIn(g, ap(o, 0.2 + i * 0.16, 0.45), -B.d(14), () => line(g, s, B.x(126), B.y([115, 300, 483.5, 665.5][i]), ts))
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 04 前后对比：左右两张竖图 + 中间竖线 + 白色圆滑块（◀ ▶）+ 下面一蓝一灰两颗标签 + 各一行说明 + 三颗页点（c04，478 × 792）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p56-slider-compare',
  name: '前后对比·滑块·左右两图',
  board: bd(792, [[60, 0.4], [346, 1.6], [720, 0.4]]),
  texts: [
    ['l', '左标签', '之前'],
    ['r', '右标签', '之后'],
    ['ls', '左说明', '原来的样子'],
    ['rs', '右说明', '现在的样子']
  ],
  rounds: [['roundSub', '照片圆角', 1.8]],
  cells: [bc(23, 97, 210, 500, tall({ roundKey: 'roundSub' }), 'y'), bc(255, 97, 210, 500, { roundKey: 'roundSub' }, 'y')],
  under: (o, B, g) => {
    pastel(o, B)
    lift(o, B, [0, 1], 0.1)
    slot(o, g, 1, false, 'image')
  },
  over: (o, t, g, B) => {
    mod(o, 'slider', '对比滑块', () => {
      const k = ap(o, 0.05, 0.5)
      if (k <= 0) return
      const x = B.x(243.5)
      const y = B.y(355.5)
      const r = B.d(46.5)
      const lineCol = pcol(o, 'lineCol', '竖线颜色', '#C3CDD8')
      // 竖线从滑块往上下两头长出去
      const top = B.y(97)
      const bot = B.y(596)
      const e = eo(k)
      const c = o.c
      c.save()
      c.lineCap = 'round'
      c.strokeStyle = lineCol
      c.lineWidth = B.d(4.5)
      c.beginPath()
      c.moveTo(x, y - (y - top) * e)
      c.lineTo(x, y + (bot - y) * e)
      c.stroke()
      c.restore()
      const arrow = pcol(o, 'arrowCol', '箭头颜色', '#3F5979')
      // 两个三角轮流往外推一下（提示可以左右拖）
      const nudge = g.still ? 0 : Math.max(0, Math.sin((o.t * TAU) / 1.6)) * B.d(4)
      pop(g, ap(o, 0.2, 0.45), x, y, () => {
        shade(g, 'rgba(30,50,90,0.22)', B.d(12), B.d(3), () => disc(g, x, y, r, pcol(o, 'knobCol', '滑块颜色', '#FFFFFF')))
        const tri = (dir: number): void => {
          const tip = x + dir * (B.d(24.5) + nudge)
          const base = x + dir * (B.d(7.5) + nudge)
          c.beginPath()
          c.moveTo(tip, y)
          c.lineTo(base, y - B.d(12.5))
          c.lineTo(base, y + B.d(12.5))
          c.closePath()
          c.fillStyle = arrow
          c.lineJoin = 'round'
          c.lineWidth = B.d(2.5)
          c.strokeStyle = arrow
          c.fill()
          c.stroke()
        }
        tri(-1)
        tri(1)
      })
    })
    mod(o, 'labels', '对比标签', () => {
      const ink = pcol(o, 'pillInk', '标签字色', '#34496B')
      const sub = pcol(o, 'subInk', '说明字色', SUB)
      const pill = (x0: number, w0: number, s: string, sb: string, col: string, k: number): void => {
        if (k <= 0) return
        const ts = HEI(B.k(21), ink, 700, { align: 'center', maxW: B.d(200) })
        const w = Math.max(B.d(w0), widest(g, [s], ts) + B.d(40))
        const x = B.x(x0)
        const y = B.y(625)
        rise(g, k, B.d(10), () => {
          if (s) {
            block(g, x, y, w, B.d(36), B.d(18), col)
            line(g, s, x + w / 2, y + B.d(18.5), ts)
          }
          line(g, sb, x + B.d(2), B.y(686), HEI(B.k(17), sub, 500, { align: 'left', maxW: B.d(200) }))
        })
      }
      pill(28, 183, t('l'), t('ls'), pcol(o, 'lCol', '左标签颜色', '#ACC7E5'), ap(o, 0.3, 0.45))
      pill(259, 172, t('r'), t('rs'), pcol(o, 'rCol', '右标签颜色', '#C6D0DD'), ap(o, 0.42, 0.45))
    })
    mod(o, 'dots', '页点', () =>
      pageDots(o, g, B, [209, 242.5, 276], 747.5, 19, 18, pcol(o, 'dotCol', '页点颜色', '#5F7898'), '#DCE1EA', ap(o, 0.55, 0.4))
    )
  }
})

// ═══════════════════════════════════════════════════════════════════
// 05 人像 + 引号金句：左大人像（口播）+ 右列三张图 + 底部引号、一行金句、两行小字（参考是灰色占位条）+ 右边实心爱心（c05，478 × 700）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p56-portrait-quote',
  name: '金句引号·人像右列三图·爱心',
  board: bd(700, [[109, 0.7], [285, 0.7], [460, 0.7], [556, 0.8], [704, 0.5]]),
  texts: [
    ['q', '金句', '生活明朗，万物可爱'],
    ['s1', '小字第一行', '把日子过成喜欢的样子'],
    ['s2', '小字第二行', '周末随手记']
  ],
  rounds: [['roundSub', '照片圆角', 1.8]],
  cells: [
    bc(28, 27, 278, 514, tall({ roundKey: 'roundSub' }), 'y'),
    bc(319, 27, 140, 164, { roundKey: 'roundSub' }, 'y'),
    bc(319, 204, 140, 163, { roundKey: 'roundSub' }, 'y'),
    bc(319, 379, 140, 163, { roundKey: 'roundSub' }, 'y')
  ],
  under: (o, B, g) => {
    pastel(o, B)
    lift(o, B, [0, 1, 2, 3], 0.1)
    const icons: Glyph[] = ['mountain', 'pine', 'flower']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
  },
  over: (o, t, g, B) => {
    const slate = pcol(o, 'markCol', '引号 / 爱心颜色', '#6F86A2')
    mod(o, 'quote', '引号金句', () => {
      quoteMk(g, B.x(54), B.y(586), B.d(23), slate, true, ap(o, 0.15, 0.45))
      const k = ap(o, 0.25, 0.6)
      rise(g, k, B.d(10), () => {
        line(g, t('q'), B.x(97), B.y(600.5), HEI(B.k(24), pcol(o, 'ink', '字色', INK), 700, { align: 'left', maxW: B.d(290) }), k)
        const ts = HEI(B.k(17), pcol(o, 'subInk', '小字颜色', SUB), 500, { align: 'left', maxW: B.d(290) })
        line(g, t('s1'), B.x(97), B.y(632), ts, ap(o, 0.4, 0.5))
        line(g, t('s2'), B.x(97), B.y(657.5), ts, ap(o, 0.5, 0.5))
      })
    })
    mod(o, 'heart', '爱心', () => {
      const k = ap(o, 0.45, 0.45)
      if (k <= 0) return
      const [x, y] = B.p(417.5, 586)
      // 一下一下轻轻跳
      const beat = g.still ? 0 : Math.pow(Math.max(0, Math.sin((o.t * TAU) / 1.3)), 6)
      const s = B.d(17) * eb(k) * (1 + beat * 0.12)
      const c = o.c
      c.save()
      c.translate(x, y)
      c.scale(1, 0.98)
      heart(c, 0, 0, s)
      c.fillStyle = slate
      c.fill()
      c.restore()
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 06 大图 + 三张小图：上方大图（第 0 格）+ 一排三张方图 + 三个圆圈图标（相机 / 相册 / 收藏，绿 / 蓝 / 桃色细圈）+ 下面一行字（c06，478 × 700）
// ═══════════════════════════════════════════════════════════════════

const BTN06: Array<[number, number, Glyph, string, string]> = [
  [94, 586, 'camera', 'ring1', '#A8CEC7'],
  [240.5, 585.5, 'image', 'ring2', '#BCD6EF'],
  [387, 586, 'heart', 'ring3', '#F1D2BE']
]

talk({
  id: 'p56-big-three-icons',
  name: '大图三小图拼贴·相机相册收藏图标',
  board: bd(700, [[195, 1.6], [372, 0.5], [530, 0.5], [668, 0.5], [704, 0.3]]),
  texts: [['items', '图标说明（| 分隔）', '拍照|相册|收藏']],
  rounds: [['roundSub', '照片圆角', 1.8]],
  cells: [
    bc(30, 27, 423, 335, tall({ roundKey: 'roundSub' }), 'y'),
    bc(30, 385, 132, 132, { roundKey: 'roundSub' }),
    bc(177, 385, 130, 132, { roundKey: 'roundSub' }),
    bc(321, 385, 132, 132, { roundKey: 'roundSub' })
  ],
  under: (o, B, g) => {
    pastel(o, B)
    lift(o, B, [0, 1, 2, 3], 0.1)
    const icons: Glyph[] = ['camera', 'laptop', 'cup']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
  },
  over: (o, t, g, B) => {
    mod(o, 'btns', '圆圈图标', () => {
      const ink = pcol(o, 'iconInk', '图标颜色', '#1F2B36')
      BTN06.forEach(([x, y, kind, key, col], i) => {
        const ring = pcol(o, key, `第${i + 1}个圈颜色`, col)
        const [cx, cy] = B.p(x, y)
        const r = B.d(35.5)
        pop(g, ap(o, 0.2 + i * 0.12, 0.45), cx, cy, () => {
          const c = o.c
          // 圈里一层由外往里淡下去的同色柔光
          const gr = c.createRadialGradient(cx, cy, r * 0.35, cx, cy, r)
          gr.addColorStop(0, 'rgba(255,255,255,0.9)')
          gr.addColorStop(0.75, rgba(ring, 0.16))
          gr.addColorStop(1, rgba(ring, 0.3))
          c.save()
          c.beginPath()
          c.arc(cx, cy, r, 0, TAU)
          c.fillStyle = gr
          c.fill()
          c.strokeStyle = ring
          c.lineWidth = Math.max(1, B.d(2.6))
          c.stroke()
          c.restore()
          glyph(g, kind, cx, cy, B.k(17), ink, { lw: B.k(4.2) })
        })
      })
    })
    mod(o, 'labels', '图标说明', () => {
      const ts = HEI(B.k(19), pcol(o, 'ink', '字色', '#6B7890'), 600, { align: 'center', maxW: B.d(120) })
      listOf(t('items'))
        .slice(0, 3)
        .forEach((s, i) => line(g, s, B.x([93.5, 240.5, 386.5][i]), B.y(647), ts, ap(o, 0.35 + i * 0.12, 0.45)))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 07 引号竖条 + 竖长图：左上深灰蓝圆（白色引号）+ 下面一道竖线（两段）+ 右边竖长图（第 0 格）+ 左下三颗页点 + 底部一道细线（c07，478 × 700）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p56-quote-tall',
  name: '引号竖条·竖长图·页点',
  // 横屏 / 方屏：横向拉开到 1.7 倍，竖长图跟着变宽（宽高比封顶 0.75），引号圆 / 竖线 / 页点往左走，底部细线跟着变长
  board: { ...bd(700, [[4, 0.4], [320, 1.4], [650, 0.6], [704, 0.4]]), wide: { fx: 1.7 } },
  rounds: [['roundSub', '照片圆角', 1.8]],
  cells: [{ ...bc(161, 26, 298, 589, tall({ roundKey: 'roundSub' }), 'y'), wide: { stretch: 'xy', maxA: 0.75 } }],
  under: (o, B) => {
    pastel(o, B)
    lift(o, B, [0], 0.1)
  },
  over: (o, _t, g, B) => {
    const slate = pcol(o, 'markCol', '引号圆 / 竖线颜色', '#788CA5')
    artMod(o, 'quote', '引号圆', () => {
      const [x, y] = B.p(80, 80.5)
      pop(g, ap(o, 0.05, 0.45), x, y, () => {
        disc(g, x, y, B.d(32.5), slate, '', undefined, 'rgba(255,255,255,0.45)', Math.max(1, B.d(1.5)))
        quoteMk(g, x - B.d(1), y + B.d(1), B.d(12.5), '#FFFFFF', true)
      })
    })
    artMod(o, 'bar', '竖线', () => {
      const lw = B.d(4)
      vline(g, B.x(78.5), B.y(144), B.y(264), lw, rgba(slate, 0.82), ap(o, 0.2, 0.45))
      vline(g, B.x(78.5), B.y(294), B.y(578), lw, slate, ap(o, 0.35, 0.7))
    })
    artMod(o, 'dots', '页点', () => pageDots(o, g, B, [77.5, 106.5, 135.5], 636.5, 18, 16, pcol(o, 'dotCol', '页点颜色', '#556F8E'), '#DAE1EA', ap(o, 0.5, 0.4)))
    artMod(o, 'rule', '底部细线', () => hline(g, B.x(69), B.x(398), B.y(664), B.d(5), pcol(o, 'ruleCol', '细线颜色', '#A9B8CA'), ap(o, 0.6, 0.7)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 08 聊天界面：左上圆头像（口播）+ 灰气泡、蓝人形头像 + 浅蓝气泡、灰气泡 + 右圆头像（第 1 格）、蓝人形头像 + 浅蓝气泡 + 图片消息（第 2 格）、
// 底部输入栏（加号 + 输入框 + 纸飞机）；每个气泡两行字（参考是灰色占位条）（c08，478 × 700）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p56-chat-phone',
  name: '聊天界面·头像气泡·图片消息·输入栏',
  board: bd(700, [[20, 0.5], [150, 1], [283, 1], [397, 1], [615, 1.2], [704, 0.4]]),
  texts: [
    ['m1', '消息一（左）', '今天天气真好呀\n要不要出去走走？'],
    ['m2', '消息二（左）', '好呀，一起去海边吧\n顺便拍点照片'],
    ['m3', '消息三（右）', '我已经出发啦\n海边见～'],
    ['m4', '消息四（左）', '看我拍的这张\n是不是很治愈？']
  ],
  rounds: [['roundSub', '图片消息圆角', 1.8]],
  // 第 0 格 = 左上头像（口播），第 1 格 = 右边头像（没放素材是蓝色人形），第 2 格 = 图片消息
  cells: [bcircle(69.5, 83.5, 73, face()), bcircle(415, 331, 69, { anim: 'fade' }), bc(153, 493, 298, 108, { roundKey: 'roundSub', anim: 'fadeup' })],
  under: (o, B, g) => {
    pastel(o, B)
    lift(o, B, [2], 0.12)
    avatarSlot(o, 1, '#A9C4E4', '#F4F8FD')
    slot(o, g, 2, false, 'waves')
  },
  over: (o, t, g, B) => {
    const k0 = ap(o, 0, 0.4)
    cellRing(o, g, 0, '#FFFFFF', B.k(3), k0, 'rgba(40,60,100,0.16)', B.k(6))
    cellRing(o, g, 1, '#FFFFFF', B.k(3), ap(o, 0.5, 0.4), 'rgba(40,60,100,0.16)', B.k(6))
    const ts = HEI(B.k(19), pcol(o, 'ink', '字色', INK), 500, { align: 'left' })
    const grey = pcol(o, 'greyCol', '灰气泡颜色', '#EDF0F4')
    const blue = pcol(o, 'blueCol', '蓝气泡颜色', '#DCEBFD')
    const avatar = pcol(o, 'avatarCol', '人形头像颜色', '#A2BFE1')
    mod(o, 'm1', '消息一', () => chatMsg(g, B, t('m1'), 130, 50, 257, 81, grey, false, [79.5, 101.5], ts, ap(o, 0.1, 0.45)))
    mod(o, 'm2', '消息二', () => {
      const k = ap(o, 0.35, 0.45)
      const [x, y] = B.p(65.5, 195.5)
      pop(g, k, x, y, () => personDisc(g, x, y, B.d(29.5), avatar, '#FFFFFF'))
      chatMsg(g, B, t('m2'), 128, 168, 310, 96, blue, false, [205, 228], ts, k)
    })
    mod(o, 'm3', '消息三', () => chatMsg(g, B, t('m3'), 360, 301, 230, 79, grey, true, [329.5, 351.5], ts, ap(o, 0.6, 0.45)))
    mod(o, 'm4', '消息四', () => {
      const k = ap(o, 0.85, 0.45)
      const [x, y] = B.p(65.5, 440)
      pop(g, k, x, y, () => personDisc(g, x, y, B.d(29.5), avatar, '#FFFFFF'))
      outside(o, [2], () => chatMsg(g, B, t('m4'), 129, 413, 310, 87, blue, false, [440, 462], ts, k))
    })
    mod(o, 'input', '输入栏', () => {
      const k = ap(o, 1.05, 0.45)
      if (k <= 0) return
      const col = pcol(o, 'iconCol', '加号 / 发送颜色', '#8396AE')
      const y = B.y(651)
      rise(g, k, B.d(12), () => {
        const c = o.c
        // 加号圆
        const px = B.x(59)
        disc(g, px, y, B.d(19.5), col)
        c.save()
        c.strokeStyle = '#FFFFFF'
        c.lineWidth = B.d(4.2)
        c.lineCap = 'round'
        c.beginPath()
        c.moveTo(px - B.d(9), y)
        c.lineTo(px + B.d(9), y)
        c.moveTo(px, y - B.d(9))
        c.lineTo(px, y + B.d(9))
        c.stroke()
        c.restore()
        // 输入框（光标一闪一闪）
        const x0 = B.x(92)
        const w = B.x(395) - x0
        block(g, x0, y - B.d(22), w, B.d(44), B.d(22), pcol(o, 'fieldCol', '输入框颜色', '#EEF1F4'))
        if (!g.still && Math.floor(o.t * 1.8) % 2 === 0) block(g, x0 + B.d(22), y - B.d(11), Math.max(1, B.d(2.2)), B.d(22), 0, 'rgba(120,140,170,0.7)')
        // 纸飞机（两片翼，下面那片深一点）
        const P2 = (x: number, yy: number): Pt => [B.x(x), y + B.d(yy - 651)]
        const tip = P2(446, 633)
        const tail = P2(410, 652)
        const fold = P2(426, 656)
        const foot = P2(431, 668)
        c.save()
        c.lineJoin = 'round'
        c.beginPath()
        c.moveTo(...tip)
        c.lineTo(...tail)
        c.lineTo(...fold)
        c.closePath()
        c.fillStyle = col
        c.strokeStyle = col
        c.lineWidth = B.d(1.5)
        c.fill()
        c.stroke()
        c.beginPath()
        c.moveTo(...tip)
        c.lineTo(...fold)
        c.lineTo(...foot)
        c.closePath()
        c.fillStyle = tone(col, -0.12)
        c.fill()
        c.restore()
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 09 拍立得拼贴：三张斜放的拍立得（左上 -8°、中右 9.5°、左下 -7°，后面的压在下面）+ 两条半透明胶带 + 深蓝手绘心 + 打圈弯箭头（c09，478 × 772）
// ═══════════════════════════════════════════════════════════════════

/** c09 三张相片 [cx, cy, w, h, deg]（参考像素；从下往上） */
const POLA09: Array<[number, number, number, number, number]> = [
  [184.5, 162.3, 229, 213, -8],
  [307.5, 332, 241, 224, 9.5],
  [187, 562, 239, 216, -7.2]
]

talk({
  id: 'p56-polaroid-three',
  name: '拍立得拼贴·胶带·手绘心箭头',
  // 斜放的相片顶点各自落位：缝只插在上下两头（不插进相片里，免得相片被拉歪）
  board: bd(772),
  cells: POLA09.map(([cx, cy, w, h, deg], i) => bpoly(rotRect(cx, cy, w, h, deg), { anim: i ? 'pop' : 'fade' })),
  under: (o, B, g) => {
    pastel(o, B)
    for (const i of [1, 2]) slot(o, g, i, false, 'image')
  },
  over: (o, _t, g, B) => {
    // 相纸白框跟着格子走（不做元件）：从下往上，每张只压住下面那几张
    const paperCol = pcol(o, 'polaCol', '相纸颜色', '#FFFFFF')
    polaFrame(o, B, 0, 13, 48, [0, 1, 2], paperCol, ap(o, 0, 0.4))
    polaFrame(o, B, 1, 14, 50, [1, 2], paperCol, ap(o, 0.05, 0.4))
    polaFrame(o, B, 2, 14, 50, [2], paperCol, ap(o, 0.1, 0.4))
    mod(o, 'tape', '胶带', () => {
      const col = rgba(pcol(o, 'tapeCol', '胶带颜色', '#BED4E2'), 0.72)
      tape(g, B.x(378), B.y(222), B.d(88), B.d(30), 8, col, ap(o, 0.3, 0.4))
      tape(g, B.x(95), B.y(418), B.d(104), B.d(32), -22, col, ap(o, 0.4, 0.4))
    })
    const ink = pcol(o, 'ink', '涂鸦颜色', '#1B2850')
    mod(o, 'heart', '手绘心', () => heartO(g, B.x(367.5), B.y(146), B.d(17), ink, B.d(3.9), -4, ap(o, 0.55, 0.45), 1.32))
    mod(o, 'arrow', '弯箭头', () => dCurl(g, B.x(351), B.y(648), B.x(420), B.y(563), ink, ap(o, 0.7, 0.8), true, B.k(3.2)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 10 播放器：大图（第 0 格）+ 进度条（深蓝已播段 + 圆钮，跟着播放走）+ 上一首 / 播放 / 下一首 + 一排三张缩略图（c10，478 × 772）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p56-player-thumbs',
  name: '播放器·进度条·三张缩略图',
  board: bd(772, [[231, 1.2], [430, 0.3], [485, 0.3], [585, 0.4], [776, 0.4]]),
  rounds: [['roundSub', '照片圆角', 1.8]],
  cells: [
    bc(39, 40, 407, 383, tall({ roundKey: 'roundSub' }), 'y'),
    bc(39, 599, 126, 115, { roundKey: 'roundSub' }),
    bc(180, 599, 125, 115, { roundKey: 'roundSub' }),
    bc(321, 599, 125, 115, { roundKey: 'roundSub' })
  ],
  under: (o, B, g) => {
    pastel(o, B)
    lift(o, B, [0, 1, 2, 3], 0.1)
    const icons: Glyph[] = ['mountain', 'home', 'waves']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
  },
  over: (o, _t, g, B) => {
    artMod(o, 'bar', '进度条', () => {
      const k = ap(o, 0.15, 0.5)
      if (k <= 0) return
      const x0 = B.x(41)
      const x1 = B.x(443)
      const y = B.y(452)
      // 缩略图停在参考的位置（44%），播放时跟着走
      const p = o.thumb ? 0.44 : clamp(o.t / Math.max(0.5, o.d), 0, 1)
      const xp = x0 + (x1 - x0) * p * eo(k)
      const c = o.c
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      c.lineCap = 'round'
      c.lineWidth = B.d(5)
      c.strokeStyle = pcol(o, 'trackCol', '进度条底色', '#DCE1E7')
      c.beginPath()
      c.moveTo(x0, y)
      c.lineTo(x1, y)
      c.stroke()
      const fill = pcol(o, 'barCol', '已播颜色', '#264F80')
      c.strokeStyle = fill
      c.beginPath()
      c.moveTo(x0, y)
      c.lineTo(xp, y)
      c.stroke()
      c.restore()
      disc(g, xp, y, B.d(10), pcol(o, 'knobCol', '圆钮颜色', '#4A6A8E'), '', undefined, 'rgba(255,255,255,0.7)', Math.max(1, B.d(1.5)))
    })
    artMod(o, 'ctrl', '播放控件', () => {
      const col = pcol(o, 'ctrlCol', '控件颜色', '#7186A0')
      const y = B.y(527)
      const c = o.c
      const skip = (cx: number, dir: number, k: number): void => {
        const x = B.x(cx)
        pop(g, k, x, y, () => {
          // 竖杠 + 三角（dir = -1 上一首：杠在左、尖朝左）
          block(g, x + dir * B.d(11.5) - B.d(2.8), y - B.d(14), B.d(5.6), B.d(28), B.d(1.5), col)
          c.save()
          c.beginPath()
          c.moveTo(x + dir * B.d(7.5), y)
          c.lineTo(x - dir * B.d(13.5), y - B.d(14))
          c.lineTo(x - dir * B.d(13.5), y + B.d(14))
          c.closePath()
          c.fillStyle = col
          c.strokeStyle = col
          c.lineJoin = 'round'
          c.lineWidth = B.d(2)
          c.fill()
          c.stroke()
          c.restore()
        })
      }
      skip(138, -1, ap(o, 0.35, 0.4))
      skip(346, 1, ap(o, 0.45, 0.4))
      const [x, yy] = B.p(242, 528)
      const r = B.d(41.5)
      const k = ap(o, 0.3, 0.45)
      // 播放钮外一圈往外散开的淡光（缩略图不画）
      if (!g.still && k >= 1) {
        const ph = (o.t % 1.8) / 1.8
        c.save()
        c.beginPath()
        c.arc(x, yy, r * (1 + ph * 0.32), 0, TAU)
        c.strokeStyle = rgba(col, 0.32 * (1 - ph))
        c.lineWidth = B.d(3)
        c.stroke()
        c.restore()
      }
      pop(g, k, x, yy, () => {
        shade(g, 'rgba(40,60,100,0.18)', B.d(10), B.d(3), () => disc(g, x, yy, r, col))
        playTri(g, x + B.d(4), yy, B.d(15), '#FFFFFF')
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 11 色点清单：左列四颗 pastel 圆点（第一颗外面一道转着的深蓝弧 + 淡蓝小尾巴）+ 每颗下面一行字（参考是灰色占位条）+ 右列四张横图（c11，478 × 772）
// ═══════════════════════════════════════════════════════════════════

const DOT11 = [113.5, 288.5, 463, 636]

const LAB11 = [161.5, 340.5, 514, 688]

const COL11 = ['#BCD8D1', '#FDC9AE', '#B0D4C8', '#C6C2EF']

talk({
  id: 'p56-dot-list-four',
  name: '色点清单·右列四张横图',
  board: bd(772, [[4, 0.5], [222, 1], [400, 1], [570, 1], [776, 0.5]]),
  texts: [['items', '四条（| 分隔）', '海边日落|山野徒步|居家办公|城市夜色']],
  rounds: [['roundSub', '照片圆角', 1.8]],
  cells: [
    bc(153, 54, 297, 162, { roundKey: 'roundSub', anim: 'none' }),
    bc(153, 230, 298, 165, { roundKey: 'roundSub' }),
    bc(153, 407, 298, 156, { roundKey: 'roundSub' }),
    bc(153, 577, 298, 160, { roundKey: 'roundSub' })
  ],
  under: (o, B, g) => {
    pastel(o, B)
    lift(o, B, [0, 1, 2, 3], 0.1)
    const icons: Glyph[] = ['mountain', 'laptop', 'home']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
  },
  over: (o, t, g, B) => {
    mod(o, 'items', '色点清单', () => {
      const cols = DOT_KEYS.map(([key, label], i) => pcol(o, key, label, COL11[i]))
      const ts = HEI(B.k(19), pcol(o, 'ink', '字色', INK), 600, { align: 'left', maxW: B.d(112) })
      const items = listOf(t('items'))
      DOT11.forEach((y, i) => {
        const [x, cy] = B.p(58.5, y)
        pop(g, ap(o, 0.1 + i * 0.15, 0.45), x, cy, () => disc(g, x, cy, B.d(24), cols[i]))
        const s = items[i]
        if (s) rise(g, ap(o, 0.2 + i * 0.15, 0.45), B.d(8), () => line(g, s, B.x(36), B.y(LAB11[i]), ts))
      })
    })
    mod(o, 'spin', '转圈弧', () => {
      const k = ap(o, 0.3, 0.5)
      if (k <= 0) return
      const c = o.c
      const [x, y] = B.p(57.5, 112)
      // 淡蓝小尾巴（像气泡尖，指向右下）
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      c.beginPath()
      c.moveTo(B.x(64), B.y(129))
      c.quadraticCurveTo(B.x(76), B.y(127), B.x(84), B.y(121))
      c.quadraticCurveTo(B.x(85), B.y(136), B.x(79), B.y(147))
      c.quadraticCurveTo(B.x(73), B.y(137), B.x(64), B.y(129))
      c.fillStyle = rgba(pcol(o, 'tailCol', '小尾巴颜色', '#A9CAF0'), 0.85)
      c.fill()
      // 深蓝弧（转着）
      const rot = g.still ? 0 : o.t * 2.4
      const a0 = Math.PI * 1.08 + rot
      c.beginPath()
      c.arc(x, y, B.d(27), a0, a0 + Math.PI * 0.52 * eo(k))
      c.lineCap = 'round'
      c.strokeStyle = pcol(o, 'arcCol', '弧线颜色', '#2F4B78')
      c.lineWidth = B.d(4.5)
      c.stroke()
      c.restore()
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 12 斜切三图：三条斜着切开的照片（最上一条是人像 = 第 0 格，下两条越往下越斜）+ 右下角一块浅青斜角色块（c12，478 × 772）
// ═══════════════════════════════════════════════════════════════════

const BAND12: Pt[][] = [
  [
    [32, 25],
    [456, 25],
    [456, 253.7],
    [32, 320.3]
  ],
  [
    [32, 332.3],
    [456, 263.6],
    [456, 422.6],
    [32, 540]
  ],
  [
    [32, 552],
    [456, 434],
    [456, 653],
    [147.5, 744],
    [32, 744]
  ]
]

talk({
  id: 'p56-slant-portrait',
  name: '斜切人像·两张配图·斜角色块',
  // 缝插在每条照片中间（不跨斜边的高度），斜边不变形
  board: bd(772, [[4, 0.3], [140, 1.2], [378, 1], [600, 1], [776, 0.3]]),
  rounds: [['roundBand', '照片圆角', 1.6]],
  cells: BAND12.map((pts, i) => bpoly(pts, i ? { roundKey: 'roundBand', roundPoly: true } : tall({ roundKey: 'roundBand', roundPoly: true }))),
  under: (o, B, g) => {
    pastel(o, B)
    slot(o, g, 1, false, 'food')
    slot(o, g, 2, false, 'mountain')
  },
  over: (o, _t, g, B) => {
    artMod(o, 'wedge', '斜角色块', () => {
      const k = ap(o, 0.2, 0.55)
      if (k <= 0) return
      const c = o.c
      const pts = P(B, [
        [196, 745],
        [456, 668],
        [456, 745]
      ])
      slideIn(g, k, B.d(30), () => {
        const gr = c.createLinearGradient(pts[0][0], pts[1][1], pts[2][0], pts[2][1])
        gr.addColorStop(0, pcol(o, 'wedgeCol', '色块颜色', '#E4EEEC'))
        gr.addColorStop(0.6, '#DCE9EA')
        gr.addColorStop(1, pcol(o, 'wedgeCol2', '色块深处颜色', '#BCD5DF'))
        c.save()
        c.beginPath()
        roundedPolySub(c, pts, B.d(5))
        c.fillStyle = gr
        c.fill()
        c.restore()
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 13 六格图标：2 × 3 淡边小卡，每格一个 pastel 圆（素材格：没放素材时是图标——飞机 / 相机 / 定位 / 餐具 / 购物袋 / 咖啡）+ 下面一行字（c13，478 × 638）
// ═══════════════════════════════════════════════════════════════════

const CARD13: Array<[number, number, number, number]> = [
  [31, 27, 205, 176],
  [252, 27, 204, 176],
  [31, 212, 205, 177],
  [252, 212, 204, 177],
  [31, 399, 205, 193],
  [252, 399, 204, 193]
]

const ICON13: Array<[number, number, Glyph, string]> = [
  [132.5, 96, 'plane', '#CFE5FD'],
  [354, 96, 'camera', '#C7E1D8'],
  [133, 280.5, 'pin', '#FBDBC7'],
  [354.5, 281, 'cutlery', '#D3D0F5'],
  [132.5, 469, 'bag', '#D2E5DF'],
  [354.5, 469, 'cup', '#F2E1CF']
]

const LAB13: Array<[number, number]> = [
  [133, 166],
  [354, 166],
  [133, 351],
  [354, 351],
  [133, 540.5],
  [354, 540.5]
]

talk({
  id: 'p56-icon-menu',
  name: '图标界面·六格生活分类',
  board: bd(638, [[20, 0.8], [207.5, 1], [394, 1], [625, 0.8]]),
  texts: [['items', '六格名称（| 分隔）', '旅行|拍照|打卡|美食|购物|咖啡']],
  // 六个圆都是素材格（第 0 格 = 主画面）：没放素材时露出 pastel 圆 + 线稿图标
  cells: ICON13.map(([x, y]) => bcircle(x, y, 97, { anim: 'pop' })),
  under: (o, B, g) => {
    pastel(o, B)
    const c = o.c
    // 垫在圆后面的淡边小卡（跟着版面走）
    const edge = pcol(o, 'cardEdge', '小卡边颜色', '#E8ECF1')
    CARD13.forEach(([x, y, w, h]) => block(g, B.x(x), B.y(y), B.x(x + w) - B.x(x), B.y(y + h) - B.y(y), B.d(14), 'rgba(255,255,255,0.4)', edge, Math.max(1, B.d(2.5))))
    // 图标是空格子的占位（放了素材就盖住），颜色不做参数
    ICON13.forEach(([, , kind, col], i) => {
      const cl = o.cells[i]
      if (!cl) return
      c.save()
      c.beginPath()
      cellPath(o, i)
      c.fillStyle = col
      c.fill()
      c.restore()
      glyph(g, kind, cl.x + cl.w / 2, cl.y + cl.h / 2, B.k(24), NAVY, { lw: B.k(3.8) })
    })
  },
  over: (o, t, g, B) => {
    mod(o, 'labels', '分类名', () => {
      const ts = HEI(B.k(21), pcol(o, 'ink', '字色', INK), 600, { align: 'center', maxW: B.d(170) })
      listOf(t('items'))
        .slice(0, 6)
        .forEach((s, i) => rise(g, ap(o, 0.2 + i * 0.08, 0.4), B.d(8), () => line(g, s, B.x(LAB13[i][0]), B.y(LAB13[i][1]), ts)))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 14 时间轴 + 四张横图：左边一道竖线 + 四颗灰蓝圆点（轮流亮一圈）+ 右边四张横图（c14，478 × 638）
// ═══════════════════════════════════════════════════════════════════

const DOT14 = [81.5, 226.5, 370, 518]

talk({
  id: 'p56-timeline-four',
  name: '时间轴·四张横图',
  board: bd(638, [[4, 0.5], [81.5, 1], [226.5, 1], [370, 1], [518, 1], [642, 0.5]]),
  rounds: [['roundSub', '照片圆角', 1.6]],
  cells: [
    bc(97, 27, 360, 130, { roundKey: 'roundSub', anim: 'none' }, 'y'),
    bc(97, 171, 360, 130, { roundKey: 'roundSub', anim: 'fadeup' }, 'y'),
    bc(97, 315, 359, 128, { roundKey: 'roundSub', anim: 'fadeup' }, 'y'),
    bc(97, 457, 359, 140, { roundKey: 'roundSub', anim: 'fadeup' }, 'y')
  ],
  under: (o, B, g) => {
    pastel(o, B)
    lift(o, B, [0, 1, 2, 3], 0.1)
    const icons: Glyph[] = ['home', 'pine', 'waves']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
  },
  over: (o, _t, g, B) => {
    artMod(o, 'axis', '时间轴', () => {
      const dotCol = pcol(o, 'dotCol', '圆点颜色', '#7389A5')
      const lineCol = pcol(o, 'lineCol', '竖线颜色', '#A5B2C3')
      const x = B.x(57)
      const r = B.d(13)
      const gap = B.d(5)
      const ys = DOT14.map((y) => B.y(y))
      const ends = [...ys.slice(1), B.y(594) + r + gap]
      ys.forEach((y, i) => vline(g, x, y + r + gap, ends[i] - r - gap, B.d(4), lineCol, ap(o, 0.2 + i * 0.15, 0.4)))
      const on = g.still ? -1 : Math.floor(o.t / 1.4) % ys.length
      ys.forEach((y, i) => {
        const k = ap(o, 0.1 + i * 0.15, 0.4)
        pop(g, k, x, y, () => {
          if (i === on) disc(g, x, y, r * 1.6, rgba(dotCol, 0.18))
          disc(g, x, y, r, dotCol)
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 15 编号清单：左列四个 pastel 编号圆「01–04」（短竖线连起来）+ 每个圆右边一行字（参考是灰色占位条）+ 右列四张横图（c15，478 × 638）
// ═══════════════════════════════════════════════════════════════════

const DISC15 = [85.5, 231.5, 377.5, 526]

const LINK15: Array<[number, number]> = [
  [131, 186],
  [277, 331],
  [424, 480]
]

talk({
  id: 'p56-num-four',
  name: '编号清单·01–04·右列四图',
  board: bd(638, [[4, 0.4], [100, 0.6], [168, 0.6], [244, 0.6], [312, 0.6], [392, 0.6], [462, 0.6], [540, 0.6], [642, 0.4]]),
  texts: [['items', '四条（| 分隔）', '打开电脑|专注工作|出门放空|城市夜景']],
  rounds: [['roundSub', '照片圆角', 1.8]],
  cells: [
    bc(277, 32, 173, 129, { roundKey: 'roundSub', anim: 'none' }, 'y'),
    bc(277, 176, 174, 129, { roundKey: 'roundSub' }, 'y'),
    bc(277, 319, 173, 136, { roundKey: 'roundSub' }, 'y'),
    bc(278, 469, 172, 134, { roundKey: 'roundSub' }, 'y')
  ],
  under: (o, B, g) => {
    pastel(o, B)
    lift(o, B, [0, 1, 2, 3], 0.1)
    const icons: Glyph[] = ['laptop', 'mountain', 'home']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
  },
  over: (o, t, g, B) => {
    mod(o, 'steps', '编号清单', () => {
      const cols = DOT_KEYS.map(([key, label], i) => pcol(o, key, label, DOT4[i]))
      const link = pcol(o, 'linkCol', '连线颜色', '#A9B5C6')
      const nts = HEI(B.k(22.5), pcol(o, 'numInk', '编号颜色', NAVY), 700)
      const ts = HEI(B.k(21), pcol(o, 'ink', '字色', INK), 600, { align: 'left', maxW: B.d(150) })
      const items = listOf(t('items'))
      LINK15.forEach(([a, b], i) => vline(g, B.x(66.5), B.y(a), B.y(b), B.d(4), link, ap(o, 0.25 + i * 0.16, 0.4)))
      DISC15.forEach((y, i) => {
        const [x, cy] = B.p(67.5, y)
        pop(g, ap(o, 0.1 + i * 0.16, 0.45), x, cy, () => numDot(g, x, cy, B.d(34), cols[i], String(i + 1).padStart(2, '0'), nts))
        const s = items[i]
        if (s) slideIn(g, ap(o, 0.2 + i * 0.16, 0.45), -B.d(14), () => line(g, s, B.x(121), B.y([84, 229, 375, 526][i]), ts))
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 16 竖排三图：三张略微歪着的竖图（带淡影）+ 左下三颗半透明叠色圆点 + 一道细线 + 右下一枝手绘小枝叶（轻轻摆）（c16，478 × 638）
// ═══════════════════════════════════════════════════════════════════

/** c16 小枝叶：主干（参考像素，从下往上）+ 叶子 [主干上的位置 0..1, 朝哪边 ±1, 长, 宽] */
const STEM16: Array<[number, number]> = [
  [338, 591],
  [362, 562],
  [389, 528],
  [412, 490],
  [427, 460],
  [436, 432]
]

const LEAF16: Array<[number, number, number, number]> = [
  [0.22, 1, 30, 8],
  [0.36, -1, 30, 8],
  [0.5, 1, 28, 7.5],
  [0.62, -1, 28, 7],
  [0.74, 1, 26, 7],
  [0.84, -1, 24, 6.5],
  [1, 0, 22, 6]
]

/** 手绘小枝叶：k 长出来（主干先画、叶子跟着冒出来），sway = 绕根部摆的角度（度） */
function sprig(g: G, B: BM, col: string, k: number, sway: number): void {
  if (k <= 0) return
  const c = g.c
  // 根部按版面落位，其余点按根部等比放（插缝不把枝叶拉长）
  const [bx, by] = B.p(STEM16[0][0], STEM16[0][1])
  const pts: Pt[] = STEM16.map(([x, y]): Pt => [bx + B.d(x - STEM16[0][0]), by + B.d(y - STEM16[0][1])])
  c.save()
  c.translate(bx, by)
  c.rotate((sway * Math.PI) / 180)
  c.translate(-bx, -by)
  c.save()
  trimPath(c, pts, clamp(k * 1.6, 0, 1))
  strokeIt(c, col, Math.max(1, B.d(2.2)))
  c.restore()
  // 主干上第 f 处的点和走向
  const at = (f: number): [number, number, number] => {
    const n = pts.length - 1
    const s = clamp(f, 0, 1) * n
    const i = Math.min(n - 1, Math.floor(s))
    const u = s - i
    const [ax, ay] = pts[i]
    const [qx, qy] = pts[i + 1]
    return [ax + (qx - ax) * u, ay + (qy - ay) * u, Math.atan2(qy - ay, qx - ax)]
  }
  LEAF16.forEach(([f, side, L, W], j) => {
    const kk = eb(clamp(k * 2 - 0.5 - j * 0.12, 0, 1))
    if (kk <= 0) return
    const [x, y, a] = at(f)
    c.save()
    c.translate(x, y)
    c.rotate(a + side * 0.75)
    c.scale(kk, kk)
    const l = B.d(L)
    const w = B.d(W)
    c.beginPath()
    c.moveTo(0, 0)
    c.quadraticCurveTo(l * 0.45, -w, l, 0)
    c.quadraticCurveTo(l * 0.45, w, 0, 0)
    c.closePath()
    c.fillStyle = rgba(col, 0.28)
    c.fill()
    c.strokeStyle = col
    c.lineWidth = Math.max(1, B.d(1.8))
    c.stroke()
    c.beginPath()
    c.moveTo(l * 0.1, 0)
    c.lineTo(l * 0.75, 0)
    c.lineWidth = Math.max(1, B.d(1))
    c.stroke()
    c.restore()
  })
  c.restore()
}

talk({
  id: 'p56-three-tall',
  name: '竖排三图拼贴·叠色圆点·小枝叶',
  board: bd(638, [[4, 1.2], [236, 0.6], [450, 0.7], [530, 0.3], [642, 1.2]]),
  rounds: [['roundSub', '照片圆角', 1.4]],
  cells: [
    bc(100.5 - 64.5, 236 - 180.5, 129, 361, tall({ roundKey: 'roundSub', rotate: -1.4 }), 'y'),
    bc(244 - 62, 249 - 177.5, 124, 355, { roundKey: 'roundSub', rotate: -1.5 }, 'y'),
    bc(386.5 - 63.5, 223.5 - 173, 127, 346, { roundKey: 'roundSub', rotate: 1.4 }, 'y')
  ],
  under: (o, B, g) => {
    pastel(o, B)
    lift(o, B, [0, 1, 2], 0.16, 14, 5)
    slot(o, g, 1, false, 'flower')
    slot(o, g, 2, false, 'waves')
  },
  over: (o, _t, g, B) => {
    artMod(o, 'swatch', '叠色圆点', () => {
      const cols: Array<[number, number, string, number]> = [
        [75, 26, pcol(o, 'sw1', '第一颗颜色', '#D4E6FD'), 0.9],
        [118, 27, pcol(o, 'sw2', '第二颗颜色', '#AFCBEA'), 0.82],
        [162, 26, pcol(o, 'sw3', '第三颗颜色', '#F3E7DA'), 0.86]
      ]
      cols.forEach(([x, r, col, a], i) => {
        const [cx, cy] = B.p(x, 487)
        pop(g, ap(o, 0.2 + i * 0.1, 0.4), cx, cy, () => disc(g, cx, cy, B.d(r), rgba(col, a)))
      })
    })
    artMod(o, 'rule', '细线', () => hline(g, B.x(45), B.x(283), B.y(547), B.d(4.5), pcol(o, 'ruleCol', '细线颜色', '#C7D2DB'), ap(o, 0.45, 0.6)))
    artMod(o, 'sprig', '小枝叶', () => {
      const sway = g.still ? 0 : Math.sin((o.t * TAU) / 3.2) * 2.2
      sprig(g, B, pcol(o, 'leafCol', '枝叶颜色', '#6F9C97'), ap(o, 0.4, 1), sway)
    })
  }
})


// These boards have vector decorations only. Scale around each decoration's
// own bounds, keeping its position anchored to the corresponding photo.
function artMod<T>(o: O, key: string, label: string, draw: () => T) {
  return mod(o, key, label, draw, numParam(o.p, 'decoScale', 1))
}
