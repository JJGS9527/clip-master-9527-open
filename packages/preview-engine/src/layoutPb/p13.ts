/**
 * 排版 · 元气生活图文（「生活方式社交媒体模板拼贴合集」16 款）：照片压底 + 两行粗毛笔标题（整块斜 -7～-14°）+ 笔刷 / 细线下划线，
 * 白卡底栏三图 + 两行小字、编号 / 打勾 / 图标清单、底部手写结语 + 小涂鸦。
 * 每格左上「01 ▷」「02 TRAVEL」是图集自己的目录号 + 类目，不做进画面。
 *
 * 量法同 P7：坐标写参考格放大 2 倍后的像素（ref），格宽 = 100 单位。一组件（标题块、清单、底栏）只有锚点按比例落位，
 * 组内按单位排；贴底的结语按离底边的单位放。方屏 / 横屏画面矮，fitG 把单位整体收小（9:16 不变）。
 *
 * 元件（mod）：标题（连同下划线 / 标题旁的小涂鸦）、副标题、清单、底部手写、独立的涂鸦（太阳 / 飞鸟 / 天际线 / 纸飞机 / 爱心）、播放器……
 * 挂在格子上的白卡底板（holeCard / backCards）、白边、格子下面的两行小字（under3）、对比图上的小标签跟着图片格走，不做元件。
 * 整屏压暗 / 白雾统一一个「画面压暗」「白雾浓度」（各处浓度 × 它）。
 */
import { TAU, clamp, rgba, rrSub } from '../stickerPack/kit'
import {
  type Box,
  type G,
  type Ico,
  type Pt,
  type Row,
  type TS,
  type TitleOpt,
  FONT,
  INK,
  WHITE,
  brushBlock,
  dArrow,
  dBirds,
  dBulb,
  dHeart,
  dPlane,
  dScribble,
  dSmile,
  dStar,
  dSun,
  eo,
  fillIt,
  line,
  lines,
  onRow,
  rowsAt,
  strokeIt,
  sub,
  swash,
  swash2,
  textW,
  title
} from './els'
import { card, control, progress, soundBars } from './elsUi'
import { type CapsOpt, capsAt, markRows } from './elsList'
import { SH, ap, bgGrad, bgSky, bgWash, cc, cell, fitG, gOf, holeCard, host, icon, layered, listOf, mod, P, pairsOf, pb, pcol, photoEdge, pnum, polyHole, scrim, ts, wide, withK, type O } from './kit'

// ═══════════════════════════════════════════════════════════════════
// 量法 / 字样
// ═══════════════════════════════════════════════════════════════════

type R = {
  /** 参考点 → 画面像素（按比例） */
  p: (x: number, y: number) => Pt
  /** 参考长度 → 单位 */
  s: (px: number) => number
  /** 参考长度 → 像素（按单位） */
  d: (px: number) => number
  /** 锚点 a 再挪 (dx, dy) 参考像素（按单位） */
  o: (a: Pt, dx: number, dy: number) => Pt
  /** 参考 y → 画面 y，按离底边的单位（贴底的件） */
  b: (y: number) => number
  x: (x: number) => number
  y: (y: number) => number
  /** 参考 x → 画面 x，按离画面中线的单位（一排卡片 / 按钮整组居中） */
  cx: (x: number) => number
}

/** 参考格（放大 2 倍后宽 W、高 H 像素）的量法；g 先按参考格高收过单位（fitG） */
function setup(o: O, g0: G, W: number, H: number): { g: G; r: R } {
  const g = fitG(o, g0, (H * 100) / W)
  const k = 100 / W
  const r: R = {
    p: (x, y) => P(o, x / W, y / H),
    s: (px) => px * k,
    d: (px) => px * k * g.u,
    o: (a, dx, dy) => [a[0] + dx * k * g.u, a[1] + dy * k * g.u],
    b: (y) => o.h - (H - y) * k * g.u,
    x: (x) => (x / W) * o.w,
    y: (y) => (y / H) * o.h,
    cx: (x) => o.w / 2 + (x - W / 2) * k * g.u
  }
  return { g, r }
}

/** 粗毛笔标题（参考图是笔画很肥的毛笔字：毛笔体 + 一圈同色描边加粗） */
const BR = (size: number, color: string, x: Partial<TitleOpt> = {}): TitleOpt => ts.brush(size, color, { bold: 0.05, ...x })
/** 手写结语（楷体）：白字常规字重 + 一点点描边；浅底上的黑字参考图是马克笔那种粗手写 */
const HW = (size: number, color: string, x: Partial<TitleOpt> = {}): TitleOpt =>
  ts.kai(size, color, color === WHITE ? { weight: 500, bold: 0.018, ...x } : { weight: 700, bold: 0.03, ...x })
/** 英文手写 */
const SC = (size: number, color: string, x: Partial<TitleOpt> = {}): TitleOpt => ts.script(size, color, { weight: 400, shadow: color === WHITE ? SH : undefined, ...x })
/** 卡片里的黑体字 */
const HEI = (size: number, color: string, weight = 500, x: Partial<TS> = {}): TS => ({ size, family: FONT.hei, weight, color, ...x })

/** 斜排多行字：lefts = 每行左端（行中线上，像素），sizes / rots 每行字号（单位）/ 角度（度，不够用最后一个） */
function rowsL(g: G, text: string, lefts: Pt[], sizes: number[], rots: number[], o: TitleOpt, k: number): { rows: Row[]; box: Box } {
  const c = lefts.map((p, i): Pt => {
    const S = sizes[Math.min(i, sizes.length - 1)] * g.u
    const a = (rots[Math.min(i, rots.length - 1)] * Math.PI) / 180
    return [p[0] + (S / 2) * Math.cos(a), p[1] + (S / 2) * Math.sin(a)]
  })
  return rowsAt(g, text, c, sizes, rots, o, k)
}

type U3 = CapsOpt & { seps?: [number, number]; sepCol?: string }
/** 几格下面各写两行小字（idx 这几格），seps = 格与格之间一道竖线（离格子下沿的上 / 下端，单位） */
function under3(o: O, g: G, idx: number[], text: string, x: U3, k: number): void {
  const boxes = idx.map((i) => {
    const q = cc(o, i)
    return { cx: q.cx, b: q.b, w: q.w }
  })
  capsAt(g, boxes, pairsOf(text), x, k)
  const seps = x.seps
  if (!seps) return
  withK(g, k, () => {
    const c = g.c
    c.beginPath()
    for (let j = 0; j + 1 < idx.length; j += 1) {
      const a = cc(o, idx[j])
      const b = cc(o, idx[j + 1])
      const sx = (a.r + b.x) / 2
      c.moveTo(sx, a.b + seps[0] * g.u)
      c.lineTo(sx, a.b + seps[1] * g.u)
    }
    strokeIt(c, x.sepCol ?? 'rgba(0,0,0,0.13)', 1)
  })
}

/** 格子后面垫白卡（没有整屏口播的款，在底层画）：idx 这几格各外扩 pad、往下多出 foot（像素）；卡色 = 这一款的「卡片颜色」 */
function backCards(idx: number[], W: number, H: number, pad: number, top: number, foot: number, rad: number): (o: O) => void {
  return (o) => {
    const g = fitG(o, gOf(o), (H * 100) / W)
    const k = 100 / W
    const col = rgba(pcol(o, 'cardBg', '底卡颜色', WHITE), 0.94)
    idx.forEach((i) => {
      const q = cc(o, i)
      card(g, q.x - pad * k * g.u, q.y - top * k * g.u, q.w + pad * 2 * k * g.u, q.h + (top + foot) * k * g.u, rad * k, col)
    })
  }
}

/** 「画面压暗」：这一款所有压暗渐层的浓度倍数（0 = 不压暗） */
const shade = (o: O): number => pnum(o, 'shade', '画面压暗', 1, 0, 2, 0.01)
/** 「白雾浓度」：压在画面上的白色渐层（让黑字压得住）的浓度倍数 */
const fog = (o: O): number => pnum(o, 'fog', '白雾浓度', 1, 0, 2, 0.01)
/** 上下渐变底，两头颜色可调 */
const grad = (top: string, bottom: string): ((o: O) => void) => (o) => bgGrad(pcol(o, 'bg1', '背景色（上）', top), pcol(o, 'bg2', '背景色（下）', bottom))(o)
/** 蓝天白云底，天空两头颜色可调 */
const sky = (top: string, bottom: string): ((o: O) => void) => (o) => bgSky(pcol(o, 'sky1', '天空（上）', top), pcol(o, 'sky2', '天空（下）', bottom))(o)

/** 手写小勾 ✓（04 标题旁） */
function tickMark(g: G, x: number, y: number, s: number, col: string, k: number): void {
  withK(g, k, () => {
    const c = g.c
    const S = s * g.u
    c.beginPath()
    c.moveTo(x - S * 0.5, y - S * 0.05)
    c.lineTo(x - S * 0.12, y + S * 0.4)
    c.quadraticCurveTo(x + S * 0.2, y - S * 0.3, x + S * 0.75, y - S * 0.62)
    strokeIt(c, col, S * 0.13)
  })
}

/** 虚线弧（05 结语两边那对「( )」）：中心 x,y，半径 rx / ry 像素，从 a0 度扫到 a1 度 */
function dashArc(g: G, x: number, y: number, rx: number, ry: number, a0: number, a1: number, col: string, k: number): void {
  if (k <= 0) return
  const c = g.c
  c.save()
  c.globalAlpha *= clamp(k * 1.5, 0, 1)
  c.setLineDash([1.7 * g.u, 1.3 * g.u])
  c.beginPath()
  c.ellipse(x, y, rx, ry, 0, (a0 * Math.PI) / 180, ((a0 + (a1 - a0) * eo(k)) * Math.PI) / 180)
  strokeIt(c, col, 0.42 * g.u)
  c.restore()
}

/** 城市天际线线稿（08 右上）：中间一栋带尖顶天线的高楼，两边几栋矮楼，楼面几道窗线。x 底边中点，y 底边，w 宽、h 最高楼高（像素） */
function skyline(g: G, x: number, y: number, w: number, h: number, col: string, k: number): void {
  if (k <= 0) return
  const c = g.c
  // [左边（宽的比例，相对中点）, 宽, 高（h 的比例）]
  const B: Array<[number, number, number]> = [
    [-0.5, 0.16, 0.42],
    [-0.31, 0.15, 0.6],
    [-0.12, 0.2, 0.86],
    [0.13, 0.15, 0.55],
    [0.32, 0.17, 0.4]
  ]
  c.save()
  c.globalAlpha *= clamp(k * 1.5, 0, 1)
  c.beginPath()
  B.forEach(([l, bw, bh], i) => {
    const kk = eo(sub(k, i * 0.08, 0.55 + i * 0.08))
    if (kk <= 0) return
    const x0 = x + l * w
    const ww = bw * w
    const hh = bh * h * kk
    c.moveTo(x0, y)
    c.lineTo(x0, y - hh)
    if (i === 2) {
      // 高楼：尖顶 + 天线
      c.lineTo(x0 + ww * 0.5, y - hh - h * 0.1 * kk)
      c.lineTo(x0 + ww, y - hh)
      c.moveTo(x0 + ww * 0.5, y - hh - h * 0.1 * kk)
      c.lineTo(x0 + ww * 0.5, y - hh - h * 0.2 * kk)
      c.moveTo(x0 + ww, y - hh)
    } else c.lineTo(x0 + ww, y - hh)
    c.lineTo(x0 + ww, y)
    // 窗线
    for (let j = 1; j <= 3; j += 1) {
      const wy = y - hh + (hh * j) / 4.2
      c.moveTo(x0 + ww * 0.3, wy)
      c.lineTo(x0 + ww * 0.3, wy + hh * 0.08)
      c.moveTo(x0 + ww * 0.68, wy)
      c.lineTo(x0 + ww * 0.68, wy + hh * 0.08)
    }
  })
  strokeIt(c, col, 0.36 * g.u)
  c.restore()
}

/** 斜放的一块干笔色块（09 标题后面那道白笔刷）：cx,cy 中心，w,h 像素，rot 度 */
function brushRot(g: G, cx: number, cy: number, w: number, h: number, rot: number, col: string, k: number, seed = 3): void {
  if (k <= 0) return
  const c = g.c
  c.save()
  c.translate(cx, cy)
  c.rotate((rot * Math.PI) / 180)
  brushBlock(g, -w / 2, -h / 2, w, h, col, eo(k), seed)
  c.restore()
}

/** 「标题 说明/…」里只取标题（勾选清单这种一行一条的） */
const heads = (s: string, n: number): Array<[string, string]> => listOf(s).slice(0, n).map((x) => [x, ''] as [string, string])

// ═══════════════════════════════════════════════════════════════════

// 01 生活就该这样（502 × 790）：整屏口播 + 两行白色毛笔标题 + 蓝笔刷 + 英文手写「Daily Vlog」+ 右侧三行白字；
// 底部白板挖出三张小图，每张下面两行小字、格间竖线
pb({
  id: 'p13-life-vlog',
  name: '生活就该这样·底栏三图',
  anim: 'pop',
  a: '#3D8BF0',
  texts: [
    ['t', '标题', '生活\n就该这样'],
    ['en', '英文手写', 'Daily Vlog'],
    ['side', '右侧短句', '发现\n生活中的\n小美好'],
    ['rows', '三格小字（标题 说明/…）', '一杯咖啡 开启好心情/街头漫步 感受日常/看一场日落 致敬生活']
  ],
  cells: [host(), ...[38, 190, 343].map((x) => cell(x / 502, 570 / 790, 132 / 502, 130 / 790))],
  defaults: { round: 0.06 },
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 502, 790)
    scrim(o, 0, 0.38, 0.42 * shade(o))
    const q = cc(o, 1)
    const top = q.y - r.d(20)
    holeCard(o, g, 0, top, o.w, o.h - top + r.d(30), r.s(16), rgba(pcol(o, 'cardBg', '底板颜色', WHITE), 0.97), [1, 2, 3], ap(o, 0, 0.45), false)
    under3(o, g, [1, 2, 3], t('rows'), { dy: r.s(27), subDy: r.s(52), head: HEI(r.s(21), pcol(o, 'rowsInk', '格下字色', INK), 600), sub: HEI(r.s(19.5), '#3A3F4B', 500), seps: [r.s(14), r.s(64)] }, ap(o, 0.3, 0.8))
    const p0 = r.p(45, 107)
    mod(o, 't', '标题', () => {
      rowsL(g, t('t'), [p0, r.o(p0, -7, 87)], [r.s(74), r.s(69.5)], [-12, -13], BR(r.s(74), pcol(o, 'tInk', '字色', WHITE), { shadow: SH, maxW: o.w * 0.64 }), ap(o, 0.1, 1))
      swash(g, ...r.o(p0, -5, 150), ...r.o(p0, 273, 80), o.a, ap(o, 0.9, 0.45), r.s(13), 0.3)
      swash(g, ...r.o(p0, 22, 132), ...r.o(p0, 255, 76), WHITE, ap(o, 1.05, 0.4), r.s(3.6), 0.2)
    })
    mod(o, 'en', '英文手写', () => title(g, t('en'), ...r.p(345, 112), SC(r.s(30), WHITE, { align: 'left', rot: -15, maxW: o.w * 0.3 }), ap(o, 0.6, 0.6)))
    mod(o, 'side', '右侧短句', () => lines(g, t('side'), ...r.p(383, 283), { ...HEI(r.s(24), WHITE, 600), shadow: SH, align: 'left', lh: 1.65, maxW: o.w * 0.22 }, ap(o, 0.5, 0.8)))
  }
})

// 02 去看更大的世界（486 × 790）：蓝天白云底 + 深蓝毛笔一行标题 + 蓝笔刷 + 两行副标；中间一张白边大图（主画面），
// 下面三张白卡小图，卡里图标 + 两行小字
pb({
  id: 'p13-travel-cards',
  name: '去看更大的世界·大图三卡',
  anim: 'pop',
  a: '#2F86E8',
  b: '#1B2B4B',
  texts: [
    ['t', '标题', '去看更大的世界'],
    ['sub', '副标题', '旅行不只是看风景\n更是看见不同的自己'],
    ['rows', '三卡（标题 说明/…）', '海边 治愈心情/古城 感受历史/美食 品味当地']
  ],
  cells: [cell(33 / 486, 342 / 790, 428 / 486, 168 / 790, { anim: 'fade' }), ...[37, 180, 325].map((x) => cell(x / 486, 535 / 790, 127 / 486, 120 / 790))],
  defaults: { round: 0.06 },
  under: layered(sky('#86BEEE', '#EAF4FC'), backCards([1, 2, 3], 486, 790, 4, 8, 115, 12)),
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 486, 790)
    photoEdge(o, g, [0], r.s(4), 'rgba(255,255,255,0.95)', ap(o, 0, 0.4))
    const p0 = r.p(33, 172)
    mod(o, 't', '标题', () => {
      swash(g, ...r.o(p0, 8, 50), ...r.o(p0, 345, 0), o.a, ap(o, 0.9, 0.45), r.s(12), 0.3)
      rowsL(g, t('t'), [p0], [r.s(57.6)], [-8], BR(r.s(57.6), o.b, { maxW: o.w * 0.9 }), ap(o, 0.1, 1))
    })
    mod(o, 'sub', '副标题', () =>
      lines(g, t('sub'), ...r.o(p0, 3, 94), { ...HEI(r.s(24.6), pcol(o, 'subInk', '字色', '#22324F'), 500), align: 'left', lh: 1.5, maxW: o.w * 0.86 }, ap(o, 0.5, 0.7))
    )
    const kinds: Ico[] = ['pin', 'temple', 'cutlery']
    under3(o, g, [1, 2, 3], t('rows'), { icon: { kinds, dy: r.s(25), r: r.s(11), col: o.b }, dy: r.s(58), subDy: r.s(85), head: HEI(r.s(18.5), o.b, 700), sub: HEI(r.s(17.5), '#4F5F7C', 500) }, ap(o, 0.4, 0.8))
  }
})

// 03 美食治愈生活（486 × 790）：整屏美食（口播）+ 两行白色毛笔标题 + 白细线 + 右侧两行手写；底部白板挖出三张圆角小图 + 两行小字
pb({
  id: 'p13-food-bowl',
  name: '美食治愈生活·底栏三卡',
  anim: 'pop',
  texts: [
    ['t', '标题', '美食\n治愈生活'],
    ['side', '右侧手写', '一口美味\n一份幸福'],
    ['rows', '三卡（标题 说明/…）', '家常菜 简单即温暖/小吃 城市的味道/甜点 生活的仪式感']
  ],
  cells: [host(), ...[32, 180, 330].map((x) => cell(x / 486, 550 / 790, 124 / 486, 130 / 790))],
  defaults: { round: 0.1 },
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 486, 790)
    scrim(o, 0, 0.42, 0.5 * shade(o))
    const q = cc(o, 1)
    const top = q.y - r.d(20)
    const bot = Math.min(o.h - r.d(5), q.b + r.d(105))
    holeCard(o, g, r.x(15), top, r.x(471) - r.x(15), bot - top, r.s(14), rgba(pcol(o, 'cardBg', '底板颜色', WHITE), 0.96), [1, 2, 3], ap(o, 0, 0.45))
    under3(o, g, [1, 2, 3], t('rows'), { dy: r.s(32), subDy: r.s(62), head: HEI(r.s(22), pcol(o, 'rowsInk', '格下字色', INK), 700), sub: HEI(r.s(19), '#555B66', 500) }, ap(o, 0.3, 0.8))
    const p0 = r.p(45, 112)
    mod(o, 't', '标题', () => {
      rowsL(g, t('t'), [p0, r.o(p0, -5, 106)], [r.s(74), r.s(76)], [-12, -11], BR(r.s(74), pcol(o, 'tInk', '字色', WHITE), { shadow: SH, maxW: o.w * 0.74 }), ap(o, 0.1, 1))
      swash(g, ...r.o(p0, 15, 178), ...r.o(p0, 230, 116), WHITE, ap(o, 1, 0.4), r.s(4.5), 0.2)
    })
    const s0 = r.p(322, 237)
    mod(o, 'side', '右侧手写', () => rowsL(g, t('side'), [s0, r.o(s0, 0, 35)], [r.s(28)], [-10], HW(r.s(28), WHITE, { shadow: SH, maxW: o.w * 0.3 }), ap(o, 0.6, 0.7)))
  }
})

// 04 好物分享（498 × 790）：整屏口播 + 左上一张微斜白卡（黑色粗标题 + 副标 + 手写小勾）+ 三颗白色勾选胶囊；
// 右下两张拍立得压在深蓝斜边色带上，色带上两行白色手写 + 细线
pb({
  id: 'p13-share-camera',
  name: '好物分享·勾选胶囊',
  anim: 'drop',
  texts: [
    ['t', '标题', '好物分享'],
    ['sub', '副标题', '让生活更简单'],
    ['list', '勾选（/分隔）', '高颜值设计/轻便易携带/拍照超清晰'],
    ['end', '底部手写', '记录生活\n从一台好相机开始']
  ],
  cells: [
    host(),
    cell(250 / 498, 508 / 790, 134 / 498, 142 / 790, { rotate: -4, mat: 'polaroid', matPad: 0.06, matFoot: 3 }),
    cell(360 / 498, 553 / 790, 129 / 498, 159 / 790, { rotate: 4, mat: 'polaroid', matPad: 0.06, matFoot: 3 })
  ],
  defaults: { round: 0.01 },
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 498, 790)
    // 深蓝斜边色带给两张拍立得挖了洞：洞要跟着格子，色带自己挪了洞就对不上 —— 当底板，不做元件（颜色可调）
    polyHole(o, [[-2, r.y(620)], [o.w + 2, r.y(596)], [o.w + 2, o.h + 2], [-2, o.h + 2]], rgba(pcol(o, 'bandCol', '色带颜色', '#142038'), 0.86), [1, 2], ap(o, 0, 0.5))
    const p0 = r.p(37, 160)
    mod(o, 't', '标题卡', () => {
      const ink = pcol(o, 'tInk', '字色', '#141414')
      withK(g, ap(o, 0.1, 0.5), () => {
        const [cx, cy] = r.o(p0, 125, 14)
        g.c.save()
        g.c.translate(cx, cy)
        g.c.rotate((-4 * Math.PI) / 180)
        card(g, -r.d(146), -r.d(84), r.d(292), r.d(168), r.s(4), rgba(pcol(o, 'tBg', '卡片颜色', WHITE), 0.93))
        g.c.restore()
      })
      title(g, t('t'), ...p0, BR(r.s(62), ink, { align: 'left', rot: -5, maxW: r.d(255) }), ap(o, 0.2, 0.8))
      const sb = title(g, t('sub'), ...r.o(p0, 0, 68), { ...HEI(r.s(31), ink, 700), align: 'left', rot: -5, maxW: r.d(255) }, ap(o, 0.5, 0.6))
      tickMark(g, sb.x1 + r.d(18), sb.y1 - r.d(10), r.s(13), ink, ap(o, 0.9, 0.4))
    })
    mod(o, 'heart', '爱心', () => dHeart(g, ...r.p(430, 80), r.s(11), WHITE, ap(o, 0.8, 0.4), false, 'hand'))
    mod(o, 'list', '勾选胶囊', () =>
      markRows(g, heads(t('list'), 5), r.x(50), r.y(332), { gap: r.d(70), mark: 'box', r: r.s(9), col: INK, lw: r.s(3), tx: r.s(25), head: HEI(r.s(22.4), INK, 700, { maxW: r.d(140) }), card: { x: r.s(-30), w: r.s(187), h: r.s(55), r: r.s(10), bg: rgba(pcol(o, 'listBg', '胶囊颜色', WHITE), 0.95) } }, ap(o, 0.4, 0.9))
    )
    const e0: Pt = [r.x(32), r.b(664)]
    mod(o, 'end', '底部手写', () => {
      rowsL(g, t('end'), [e0, r.o(e0, 0, 31)], [r.s(25.5), r.s(26.3)], [-10], HW(r.s(26), WHITE, { shadow: SH, maxW: o.w * 0.48 }), ap(o, 0.9, 0.8))
      swash(g, ...r.o(e0, 5, 81), ...r.o(e0, 190, 48), WHITE, ap(o, 1.4, 0.4), r.s(3.5), 0.2)
    })
  }
})

// 05 3个方法（502 × 760）：浅灰底 + 右侧一张大图（主画面）+ 黑色粗标题（「3」大一号）压在黄色粗笔刷上；
// 左边白卡三行编号要点；底部手写两行 + 细线，两边一对虚线括号
pb({
  id: 'p13-focus-steps',
  name: '3个方法·编号要点',
  anim: 'fade',
  a: '#F6C431',
  texts: [
    ['t', '标题（*字* 放大）', '*3*个方法\n提升专注力'],
    ['rows', '要点（标题 说明/…）', '减少干扰 创造专注环境/设定目标 分解任务步骤/保持规律 养成良好习惯'],
    ['end', '底部手写', '专注\n让你更接近想要的生活']
  ],
  cells: [cell(300 / 502, 240 / 760, 202 / 502, 385 / 760)],
  defaults: { round: 0.07 },
  under: grad('#F5F6F7', '#E7E9EB'),
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 502, 760)
    const p0 = r.p(50, 128)
    mod(o, 't', '标题', () => {
      const ink = pcol(o, 'tInk', '字色', INK)
      swash(g, ...r.o(p0, 5, 137), ...r.o(p0, 315, 57), o.a, ap(o, 0.8, 0.45), r.s(16), 0.3)
      rowsL(g, t('t'), [p0, r.o(p0, 0, 82)], [r.s(62), r.s(61)], [-8.5], BR(r.s(62), ink, { accent: ink, hiK: 1.3, maxW: o.w * 0.66 }), ap(o, 0.1, 1))
    })
    mod(o, 'rows', '编号要点', () =>
      markRows(g, pairsOf(t('rows')).slice(0, 4), r.x(33) + r.d(42), r.y(345), {
        gap: r.d(110),
        mark: 'num',
        r: r.s(18),
        col: INK,
        numSize: r.s(17),
        tx: r.s(40),
        head: HEI(r.s(27.5), INK, 700, { maxW: r.d(175) }),
        headDy: r.s(-17),
        markDy: r.s(-17),
        sub: HEI(r.s(22.5), '#4A4F5A', 500, { maxW: r.d(175) }),
        subDy: r.s(21),
        card: { x: r.s(-42), w: r.s(247), h: r.s(100), r: r.s(12), bg: rgba(pcol(o, 'rowsBg', '卡片颜色', WHITE), 0.86) }
      }, ap(o, 0.4, 0.9))
    )
    const e0: Pt = [r.x(105), r.b(682)]
    mod(o, 'end', '底部手写', () => {
      rowsL(g, t('end'), [e0, r.o(e0, 30, 43)], [r.s(30), r.s(24.5)], [-8], HW(r.s(30), INK, { maxW: o.w * 0.62 }), ap(o, 0.9, 0.8))
      swash(g, ...r.o(e0, 25, 70), ...r.o(e0, 300, 24), INK, ap(o, 1.4, 0.4), r.s(2.6), 0.2)
      const kB = ap(o, 1.2, 0.5)
      dashArc(g, ...r.o(e0, -37, 30), r.d(14), r.d(26), 100, 260, INK, kB)
      dashArc(g, ...r.o(e0, 327, -17), r.d(14), r.d(26), -80, 80, INK, kB)
    })
  }
})

// 06 坚持运动（486 × 760）：蓝天白云底 + 黑色两行标题（第二行小一号、右移）+ 两道细线；左边大图（主画面）、
// 右边三张白卡（圆圈线稿图标 + 字），下面三张白卡小图 + 两行小字
pb({
  id: 'p13-fitness-pills',
  name: '坚持运动·图标三卡',
  anim: 'pop',
  texts: [
    ['t', '标题', '坚持运动\n遇见更好的自己'],
    ['pills', '右侧三卡（/分隔）', '增强体质/释放压力/保持好状态'],
    ['rows', '三格小字（标题 说明/…）', '热身 唤醒身体/训练 挑战自己/拉伸 放松肌肉']
  ],
  cells: [cell(0, 205 / 760, 223 / 486, 325 / 760, { anim: 'fade' }), ...([[30, 137], [180, 132], [325, 134]] as const).map(([x, w]) => cell(x / 486, 538 / 760, w / 486, 110 / 760))],
  defaults: { round: 0.07 },
  under: layered(sky('#9DC8EC', '#EDF5FB'), backCards([1, 2, 3], 486, 760, 4, 8, 82, 12)),
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 486, 760)
    const p0 = r.p(46, 118)
    mod(o, 't', '标题', () => {
      rowsL(g, t('t'), [p0, r.o(p0, 118, 40)], [r.s(53), r.s(40.3)], [-7], BR(r.s(53), pcol(o, 'tInk', '字色', INK), { maxW: o.w * 0.6 }), ap(o, 0.1, 1))
      swash(g, ...r.o(p0, 2, 47), ...r.o(p0, 122, 32), 'rgba(31,36,48,0.85)', ap(o, 0.9, 0.4), r.s(2.6), 0.2)
      swash(g, ...r.o(p0, 177, 67), ...r.o(p0, 372, 27), 'rgba(31,36,48,0.85)', ap(o, 1, 0.4), r.s(2.6), 0.2)
    })
    const x0 = Math.max(r.x(228), cc(o, 0).r + r.d(5))
    mod(o, 'pills', '右侧三卡', () =>
      markRows(g, heads(t('pills'), 4), x0 + r.d(50), r.y(255), {
        gap: r.d(107),
        mark: 'iconRing',
        r: r.s(27),
        col: INK,
        lw: r.s(2.5),
        icons: ['dumbbell', 'smile', 'heart', 'star'],
        iconR: r.s(14),
        tx: r.s(48),
        head: HEI(r.s(23), INK, 500, { maxW: r.d(150) }),
        card: { x: r.s(-50), w: r.s(235), h: r.s(90), r: r.s(15), bg: rgba(pcol(o, 'pillBg', '卡片颜色', WHITE), 0.93) },
        from: 'right'
      }, ap(o, 0.4, 0.9))
    )
    under3(o, g, [1, 2, 3], t('rows'), { dy: r.s(24), subDy: r.s(54), head: HEI(r.s(20), INK, 700), sub: HEI(r.s(18), '#4A4F5A', 500) }, ap(o, 0.5, 0.8))
  }
})

// 07 慢下来（486 × 760）：整屏窗边（口播）+ 黑色两行标题 + 黄太阳 + 黄细笔刷 + 两行小字；底部白板挖出三张小图 + 两行小字、格间竖线
pb({
  id: 'p13-slow-life',
  name: '慢下来·底栏三图',
  anim: 'pop',
  a: '#F2B630',
  texts: [
    ['t', '标题', '慢下来\n感受生活'],
    ['sub', '副标题', '有时候，慢一点\n才是更好的前进'],
    ['rows', '三格小字（标题 说明/…）', '阅读 丰富内心/旅行 看见世界/独处 与自己对话']
  ],
  cells: [host(), ...[28, 177, 326].map((x) => cell(x / 486, 538 / 760, 129 / 486, 117 / 760))],
  defaults: { round: 0.07 },
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 486, 760)
    scrim(o, 0, 0.46, 0.38 * fog(o), '255,255,255')
    const q = cc(o, 1)
    const top = q.y - r.d(18)
    holeCard(o, g, r.x(15), top, r.x(471) - r.x(15), Math.min(o.h - r.d(4), q.b + r.d(85)) - top, r.s(14), rgba(pcol(o, 'cardBg', '底板颜色', WHITE), 0.96), [1, 2, 3], ap(o, 0, 0.45))
    under3(o, g, [1, 2, 3], t('rows'), { dy: r.s(27), subDy: r.s(55), head: HEI(r.s(21.5), pcol(o, 'rowsInk', '格下字色', INK), 700), sub: HEI(r.s(19), '#4A4F5A', 500), seps: [r.s(15), r.s(66)] }, ap(o, 0.3, 0.8))
    const p0 = r.p(45, 120)
    const { box } = mod(o, 't', '标题', () => {
      const res = rowsL(g, t('t'), [p0, r.o(p0, 0, 65)], [r.s(57), r.s(57.5)], [-8], BR(r.s(57), pcol(o, 'tInk', '字色', INK), { maxW: o.w * 0.62 }), ap(o, 0.1, 1))
      swash(g, ...r.o(p0, 0, 125), ...r.o(p0, 225, 75), o.a, ap(o, 0.9, 0.4), r.s(5.5), 0.2)
      return res
    })
    mod(o, 'sun', '太阳', () => dSun(g, Math.min(Math.max(box.x1 + r.d(25), r.o(p0, 255, 0)[0]), o.w - r.d(40)), r.o(p0, 0, -45)[1], r.s(36), o.a, ap(o, 0.7, 0.5)))
    mod(o, 'sub', '副标题', () => rowsL(g, t('sub'), [r.o(p0, 0, 163), r.o(p0, 0, 195)], [r.s(26)], [-5], HW(r.s(26), INK, { weight: 600, bold: 0.02, maxW: o.w * 0.6 }), ap(o, 0.5, 0.7)))
  }
})

// 08 城市的夜（498 × 760）：整屏夜景（口播）+ 白色两行毛笔标题 + 白细线 + 两行白字 + 右上天际线线稿；
// 底部三张白卡小图（挖洞）+ 两行小字
pb({
  id: 'p13-city-night',
  name: '城市的夜·夜景三卡',
  anim: 'pop',
  texts: [
    ['t', '标题', '城市的夜\n有多美'],
    ['sub', '副标题', '霓虹灯下\n藏着无数浪漫'],
    ['rows', '三卡（标题 说明/…）', '街头 人间烟火/夜景 璀璨迷人/美食 治愈味蕾']
  ],
  cells: [host(), ...([[30, 132], [178, 132], [326, 134]] as const).map(([x, w]) => cell(x / 498, 523 / 760, w / 498, 129 / 760))],
  defaults: { round: 0.06 },
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 498, 760)
    scrim(o, 0, 0.5, 0.5 * shade(o))
    const kC = ap(o, 0, 0.45)
    const cardBg = rgba(pcol(o, 'cardBg', '卡片颜色', WHITE), 0.97)
      ;[1, 2, 3].forEach((i) => {
        const q = cc(o, i)
        const y0 = q.y - r.d(6)
        holeCard(o, g, q.x - r.d(3), y0, q.w + r.d(6), Math.min(o.h - r.d(4), q.b + r.d(88)) - y0, r.s(10), cardBg, [i], kC)
      })
    under3(o, g, [1, 2, 3], t('rows'), { dy: r.s(28), subDy: r.s(55), head: HEI(r.s(21), pcol(o, 'rowsInk', '格下字色', INK), 700), sub: HEI(r.s(19), '#4A4F5A', 500) }, ap(o, 0.3, 0.8))
    const p0 = r.p(37, 158)
    mod(o, 't', '标题', () => {
      rowsL(g, t('t'), [p0, r.o(p0, 0, 74)], [r.s(61), r.s(60)], [-8], BR(r.s(61), pcol(o, 'tInk', '字色', WHITE), { shadow: SH, maxW: o.w * 0.62 }), ap(o, 0.1, 1))
      swash(g, ...r.o(p0, 5, 137), ...r.o(p0, 250, 82), WHITE, ap(o, 0.9, 0.4), r.s(4), 0.2)
    })
    mod(o, 'sub', '副标题', () =>
      rowsL(g, t('sub'), [r.o(p0, 0, 172), r.o(p0, 0, 205)], [r.s(30)], [-7], HW(r.s(30), WHITE, { weight: 700, bold: 0.025, shadow: SH, maxW: o.w * 0.5 }), ap(o, 0.5, 0.7))
    )
    mod(o, 'city', '天际线', () => skyline(g, ...r.p(370, 185), r.d(110), r.d(120), WHITE, ap(o, 0.7, 0.8)))
  }
})

// 09 阅读（502 × 700）：浅底 + 一张宽图（主画面）+ 黑色两行标题压在一道斜白笔刷上；
// 图右半压一张白卡三行方框勾（行间细线）；底部手写两行 + 细线 + 线稿书本
pb({
  id: 'p13-reading-checks',
  name: '阅读·打勾卡片',
  anim: 'fade',
  texts: [
    ['t', '标题', '阅读\n让生活更有深度'],
    ['list', '勾选（/分隔）', '开阔视野/沉淀思考/遇见更好的自己'],
    ['end', '底部手写', '书中有光\n照亮前行的路']
  ],
  cells: [cell(35 / 502, 260 / 700, 455 / 502, 300 / 700)],
  defaults: { round: 0.04 },
  under: grad('#F2F0EC', '#E6E3DE'),
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 502, 700)
    const p0 = r.p(48, 122)
    mod(o, 't', '标题', () => {
      brushRot(g, ...r.o(p0, 187, 38), r.d(430), r.d(118), -8, rgba(pcol(o, 'brushCol', '笔刷颜色', WHITE), 0.96), ap(o, 0, 0.5), 5)
      rowsL(g, t('t'), [p0, r.o(p0, 0, 68)], [r.s(58), r.s(50)], [-9], BR(r.s(58), pcol(o, 'tInk', '字色', INK), { maxW: o.w * 0.78 }), ap(o, 0.2, 1))
    })
    const y0 = r.y(312)
    // 白卡右沿贴着图的右沿（参考图如此）；方屏 / 横屏图按比例变宽，卡按单位，不会再冒出图外
    const cx0 = cc(o, 0).r - r.d(245)
    mod(o, 'list', '打勾卡片', () => {
      withK(g, ap(o, 0.3, 0.5), () => card(g, cx0, y0 - r.d(50), r.d(245), r.d(258), r.s(12), rgba(pcol(o, 'listBg', '卡片颜色', WHITE), 0.96)))
      markRows(g, heads(t('list'), 4), cx0 + r.d(40), y0, {
        gap: r.d(77),
        mark: 'box',
        r: r.s(10),
        col: INK,
        lw: r.s(3.6),
        tx: r.s(35),
        head: HEI(r.s(23), INK, 600, { maxW: r.d(165) }),
        div: [r.s(-15), r.s(185), 'rgba(0,0,0,0.08)']
      }, ap(o, 0.4, 0.9))
    })
    const e0: Pt = [r.x(115), r.b(600)]
    mod(o, 'end', '底部手写', () => {
      rowsL(g, t('end'), [e0, r.o(e0, 45, 37)], [r.s(29), r.s(30)], [-8], HW(r.s(29), INK, { maxW: o.w * 0.5 }), ap(o, 0.9, 0.8))
      swash(g, ...r.o(e0, 50, 72), ...r.o(e0, 205, 50), INK, ap(o, 1.4, 0.4), r.s(2.6), 0.2)
      icon(g, 'book', ...r.o(e0, 285, 25), r.s(27), INK, ap(o, 1.2, 0.5))
    })
  }
})

// 10 创意（486 × 700）：浅底 + 黑色两行标题 + 细线；左边大图（主画面），右边三行描边编号圈 + 两行字；底部手写两行 + 细线 + 灯泡
pb({
  id: 'p13-idea-list',
  name: '创意·编号清单',
  anim: 'fade',
  texts: [
    ['t', '标题', '创意\n让平凡变不凡'],
    ['rows', '三行（标题 说明/…）', '灵感来源 生活细节/多尝试 不设限/持续输出 积累成长'],
    ['end', '底部手写', '创意\n来自于对生活的热爱']
  ],
  cells: [cell(0, 205 / 700, 266 / 486, 370 / 700)],
  defaults: { round: 0.05 },
  under: grad('#F3F2F0', '#E8E6E2'),
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 486, 700)
    const p0 = r.p(43, 112)
    mod(o, 't', '标题', () => {
      rowsL(g, t('t'), [p0, r.o(p0, 0, 76)], [r.s(62), r.s(51)], [-9], BR(r.s(62), pcol(o, 'tInk', '字色', INK), { maxW: o.w * 0.76 }), ap(o, 0.1, 1))
      swash(g, ...r.o(p0, 140, 88), ...r.o(p0, 295, 73), INK, ap(o, 0.9, 0.4), r.s(3), 0.2)
    })
    // 横屏：图右边空得多，清单（编号圈 + 字，宽 ≈ 168 参考像素）摆在图右边那块的正中，不贴着图、右边不空一大片
    const q0 = cc(o, 0)
    const x0 = wide(o) ? Math.max(q0.r + r.d(50), (q0.r + o.w) / 2 - r.d(64)) : Math.max(r.x(316), q0.r + r.d(50))
    mod(o, 'rows', '编号清单', () => {
      const num = pcol(o, 'numCol', '编号颜色', INK)
      markRows(g, pairsOf(t('rows')).slice(0, 4), x0, r.y(271), {
        gap: r.d(97),
        mark: 'ring',
        r: r.s(20),
        col: num,
        lw: r.s(3.4),
        numSize: r.s(17),
        fg: num,
        tx: r.s(38),
        head: HEI(r.s(22), INK, 700, { maxW: r.d(110) }),
        headDy: r.s(-6),
        sub: HEI(r.s(22), '#3A3F4B', 500, { maxW: r.d(110) }),
        subDy: r.s(27),
        from: 'right'
      }, ap(o, 0.4, 0.9))
    })
    const e0: Pt = [r.x(76), r.b(610)]
    mod(o, 'end', '底部手写', () => {
      rowsL(g, t('end'), [e0, r.o(e0, 37, 42)], [r.s(30), r.s(27)], [-8], HW(r.s(30), INK, { maxW: o.w * 0.6 }), ap(o, 0.9, 0.8))
      swash(g, ...r.o(e0, 32, 70), ...r.o(e0, 272, 40), INK, ap(o, 1.4, 0.4), r.s(2.6), 0.2)
      dBulb(g, ...r.o(e0, 332, 0), r.s(22), INK, ap(o, 1.2, 0.5))
    })
  }
})

// 11 大自然（486 × 700）：整屏山湖（口播）+ 黑色两行手写标题 + 两道细线 + 飞鸟；底部三张白卡（线稿图标 + 两行字）
pb({
  id: 'p13-nature-icons',
  name: '大自然·图标三卡',
  anim: 'fade',
  texts: [
    ['t', '标题', '大自然\n是最好的治愈师'],
    ['rows', '三卡（标题 说明/…）', '山川 洗涤心灵/湖泊 平静内心/森林 回归自然']
  ],
  cells: [host()],
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 486, 700)
    scrim(o, 0, 0.42, 0.45 * fog(o), '255,255,255')
    const p0 = r.p(60, 120)
    mod(o, 't', '标题', () => {
      rowsL(g, t('t'), [p0, r.o(p0, -15, 65)], [r.s(50), r.s(52)], [-9], HW(r.s(50), pcol(o, 'tInk', '字色', INK), { weight: 600, bold: 0.025, maxW: o.w * 0.84 }), ap(o, 0.1, 1))
      swash(g, ...r.o(p0, -5, 120), ...r.o(p0, 335, 55), INK, ap(o, 0.9, 0.4), r.s(2.6), 0.15)
      swash(g, ...r.o(p0, 272, 70), ...r.o(p0, 340, 59), INK, ap(o, 1.05, 0.3), r.s(2.2), 0.1)
    })
    mod(o, 'birds', '飞鸟', () => dBirds(g, ...r.p(365, 70), r.s(16), INK, ap(o, 0.8, 0.5)))
    const kinds: Ico[] = ['peaks', 'waves', 'pine']
    const rows = pairsOf(t('rows')).slice(0, 3)
    mod(o, 'rows', '图标三卡', () => {
      const bg = rgba(pcol(o, 'cardBg', '卡片颜色', WHITE), 0.95)
        ;[15, 167, 320].forEach((x0, i) => {
          const [h, s] = rows[i] ?? ['', '']
          const k = ap(o, 0.35 + i * 0.12, 0.5)
          const x = r.cx(x0)
          const y = r.b(470)
          const w = r.d(148)
          withK(g, k, () => card(g, x, y, w, r.d(198), r.s(12), bg))
          icon(g, kinds[i], x + w / 2, y + r.d(55), r.s(25), INK, k)
          line(g, h, x + w / 2, y + r.d(115), HEI(r.s(22), INK, 700, { maxW: w * 0.9 }), k)
          line(g, s, x + w / 2, y + r.d(148), HEI(r.s(21), '#3A3F4B', 500, { maxW: w * 0.9 }), k)
        })
    })
  }
})

// 12 把日子过成喜欢的样子（498 × 700）：整屏窗边（口播）+ 两张微斜白边照片（左小右大）+ 黑色两行标题 + 手绘心 + 细线；
// 左下白卡四行方框勾；右下手写两行 + 笑脸 + 细线
pb({
  id: 'p13-daily-checks',
  name: '过成喜欢的样子·勾选清单',
  anim: 'drop',
  texts: [
    ['t', '标题', '把日子过成\n喜欢的样子'],
    ['list', '勾选（/分隔）', '好好吃饭/保持运动/认真工作/享受生活'],
    ['end', '右下手写', '简单的日子\n也能很幸福']
  ],
  cells: [host(), cell(27 / 498, 220 / 700, 230 / 498, 180 / 700, { rotate: -3 }), cell(259 / 498, 228 / 700, 239 / 498, 272 / 700, { rotate: 2 })],
  defaults: { round: 0.025 },
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 498, 700)
    const fg = fog(o)
    scrim(o, 0, 0.36, 0.55 * fg, '255,255,255', [1, 2])
    scrim(o, 1, 0.62, 0.55 * fg, '255,255,255', [1, 2])
    photoEdge(o, g, [1, 2], r.s(5), WHITE, ap(o, 0, 0.4))
    const p0 = r.p(32, 118)
    mod(o, 't', '标题', () => {
      const { rows } = rowsL(g, t('t'), [p0, r.o(p0, 0, 64)], [r.s(48), r.s(57)], [-9], BR(r.s(57), pcol(o, 'tInk', '字色', INK), { maxW: o.w * 0.66 }), ap(o, 0.1, 1))
      const last = rows[rows.length - 1]
      if (last) dHeart(g, ...onRow(g, last, r.s(22), r.s(-6), true), r.s(15), INK, ap(o, 1, 0.4), false, 'hand')
      swash(g, ...r.o(p0, -5, 122), ...r.o(p0, 240, 82), INK, ap(o, 0.9, 0.4), r.s(2.6), 0.2)
    })
    const y0 = r.y(450)
    mod(o, 'list', '勾选清单', () => {
      withK(g, ap(o, 0.3, 0.5), () => card(g, r.x(22), y0 - r.d(45), r.d(215), r.d(250), r.s(10), rgba(pcol(o, 'listBg', '卡片颜色', WHITE), 0.95)))
      markRows(g, heads(t('list'), 4), r.x(22) + r.d(40), y0, { gap: r.d(54), mark: 'box', r: r.s(10.5), col: INK, lw: r.s(3.8), tx: r.s(32), head: HEI(r.s(24.5), INK, 600, { maxW: r.d(140) }) }, ap(o, 0.4, 0.9))
    })
    const e0: Pt = [r.x(262), r.b(585)]
    mod(o, 'end', '右下手写', () => {
      const { box } = rowsL(g, t('end'), [e0, r.o(e0, 10, 37)], [r.s(25)], [-10], HW(r.s(25), INK, { maxW: o.w * 0.3 }), ap(o, 0.9, 0.8))
      dSmile(g, Math.min(box.x1 + r.d(25), o.w - r.d(22)), box.y0 + r.d(18), r.s(17), INK, ap(o, 1.3, 0.4))
      swash(g, ...r.o(e0, 15, 83), ...r.o(e0, 150, 45), INK, ap(o, 1.4, 0.4), r.s(2.6), 0.2)
    })
  }
})

// 13 音乐（502 × 716）：黑底 + 白色两行毛笔标题 + 白细线 + 小卷线；左图（主画面）、右边深色描边卡三行（白圆图标 + 字）；
// 底部声波 + 进度条 + 一排播放控件，右下英文手写两行
pb({
  id: 'p13-music-player',
  name: '音乐·播放器',
  anim: 'fade',
  texts: [
    ['t', '标题', '音乐\n是生活的解药'],
    ['list', '右侧三行（/分隔）', '治愈情绪/放松身心/享受当下'],
    ['en', '英文手写', 'Good Music\nBetter Life']
  ],
  cells: [cell(25 / 502, 215 / 716, 233 / 502, 315 / 716)],
  defaults: { round: 0.05 },
  under: grad('#1C1D22', '#0D0E11'),
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 502, 716)
    const p0 = r.p(45, 108)
    mod(o, 't', '标题', () => {
      rowsL(g, t('t'), [p0, r.o(p0, 10, 60)], [r.s(60), r.s(50)], [-10], BR(r.s(60), pcol(o, 'tInk', '字色', WHITE), { maxW: o.w * 0.72 }), ap(o, 0.1, 1))
      swash(g, ...r.o(p0, 15, 120), ...r.o(p0, 255, 82), WHITE, ap(o, 0.9, 0.4), r.s(3.5), 0.2)
      dScribble(g, ...r.o(p0, 285, 67), r.s(30), WHITE, ap(o, 1.1, 0.4), r.s(2.2), 4)
    })
    // 横屏：图右边空得多，深色卡（宽 208 参考像素）摆在图右边那块的正中
    const q0 = cc(o, 0)
    const x0 = wide(o) ? Math.max(q0.r + r.d(14), (q0.r + o.w) / 2 - r.d(104)) : Math.max(r.x(272), q0.r + r.d(14))
    const y0 = r.y(215)
    mod(o, 'list', '右侧三行', () => {
      withK(g, ap(o, 0.3, 0.5), () => {
        card(g, x0, y0, r.d(208), r.d(250), r.s(12), rgba(pcol(o, 'listBg', '卡片颜色', '#202228'), 0.92), false)
        const c = g.c
        c.beginPath()
        rrSub(c, x0, y0, r.d(208), r.d(250), r.d(12))
        strokeIt(c, 'rgba(255,255,255,0.16)', 1)
      })
      markRows(g, heads(t('list'), 4), x0 + r.d(46), y0 + r.d(55), {
        gap: r.d(67),
        mark: 'iconDisc',
        r: r.s(13),
        col: WHITE,
        fg: '#1C1D22',
        icons: ['heart', 'leaf', 'sun', 'star'],
        iconR: r.s(7.5),
        tx: r.s(30),
        head: HEI(r.s(21.5), WHITE, 700, { maxW: r.d(125) }),
        div: [r.s(-20), r.s(145), 'rgba(255,255,255,0.12)'],
        from: 'right'
      }, ap(o, 0.4, 0.9))
    })
    const e0: Pt = [r.x(338), r.b(555)]
    mod(o, 'en', '英文手写', () => rowsL(g, t('en'), [e0, r.o(e0, 22, 43)], [r.s(33)], [-20], SC(r.s(33), WHITE, { maxW: o.w * 0.3 }), ap(o, 0.8, 0.8)))
    // 声波 + 进度条 + 一排播放控件：一整块播放器
    mod(o, 'player', '播放器', () => {
      const ink = pcol(o, 'playerInk', '颜色', WHITE)
      const kP = ap(o, 0.5, 0.8)
      soundBars(g, r.x(40), r.b(565), r.d(232), r.d(26), ink, 44, kP)
      withK(g, kP, () => progress(g, r.x(40), r.b(606), r.d(290), 0.59, ink, 'rgba(255,255,255,0.28)', ink, r.s(2.4)))
      withK(g, ap(o, 0.8, 0.5), () => {
        const y = r.b(655)
        control(g, 'prev', r.cx(125), y, r.s(15), ink)
        control(g, 'prev', r.cx(182), y, r.s(18), ink)
        const c = g.c
        c.beginPath()
        c.arc(r.cx(250), y, r.d(25), 0, TAU)
        strokeIt(c, ink, r.d(2.8))
        control(g, 'play', r.cx(253), y, r.s(17), ink)
        control(g, 'next', r.cx(318), y, r.s(18), ink)
        control(g, 'next', r.cx(372), y, r.s(15), ink)
      })
    })
  }
})

// 14 闪闪发光（486 × 716）：整屏晚霞（口播）+ 三行白色大手写（逐行斜）+ 空心星 + 白细线；底部两行白色手写 + 短线
pb({
  id: 'p13-quote-sunset',
  name: '闪闪发光·手写金句',
  anim: 'fade',
  texts: [
    ['t', '金句', '愿你在\n自己的节奏里\n闪闪发光'],
    ['end', '底部手写', '不必追赶别人\n你本来就很特别']
  ],
  cells: [host()],
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 486, 716)
    const sh = shade(o)
    scrim(o, 0, 0.62, 0.3 * sh)
    scrim(o, 1, 0.72, 0.45 * sh)
    const p0 = r.p(58, 200)
    mod(o, 't', '金句', () => {
      const { rows } = rowsL(g, t('t'), [p0, r.o(p0, 35, 75), r.o(p0, 40, 145)], [r.s(62), r.s(53), r.s(62)], [-14, -16, -13], HW(r.s(62), pcol(o, 'tInk', '字色', WHITE), { shadow: SH, maxW: o.w * 0.78 }), ap(o, 0.1, 1.3))
      const last = rows[rows.length - 1]
      if (last) dStar(g, ...onRow(g, last, r.s(30), r.s(-4), true), r.s(12), WHITE, ap(o, 1.3, 0.5))
      swash(g, ...r.o(p0, 95, 210), ...r.o(p0, 315, 125), WHITE, ap(o, 1.3, 0.45), r.s(3.5), 0.2)
    })
    const e0: Pt = [r.x(48), r.b(605)]
    mod(o, 'end', '底部手写', () => {
      rowsL(g, t('end'), [e0, r.o(e0, 0, 40)], [r.s(23), r.s(25.4)], [-8], HW(r.s(24), pcol(o, 'endInk', '字色', WHITE), { shadow: SH, maxW: o.w * 0.6 }), ap(o, 1.2, 0.8))
      swash(g, ...r.o(e0, 85, 57), ...r.o(e0, 185, 40), WHITE, ap(o, 1.7, 0.4), r.s(2.6), 0.15)
    })
  }
})

// 15 遇见更好的自己（486 × 716）：薄荷水彩底 + 深蓝两行标题 + 黄细笔刷；白卡里左右两张图（以前 / 现在，左下角暗色小标签）；
// 左下三行方框勾，右下手写两行 + 箭头
pb({
  id: 'p13-before-after',
  name: '遇见更好的自己·前后对比',
  anim: 'slide',
  a: '#F2C12E',
  b: '#1C2E4A',
  texts: [
    ['t', '标题', '从现在开始\n遇见更好的自己'],
    ['tags', '两张图标签（/分隔）', 'Before/After'],
    ['list', '勾选（/分隔）', '更自信/更健康/更快乐'],
    ['end', '右下手写', '改变\n从行动开始']
  ],
  cells: [cell(35 / 486, 225 / 716, 203 / 486, 253 / 716), cell(245 / 486, 215 / 716, 205 / 486, 263 / 716)],
  defaults: { round: 0.05 },
  under: layered(
    (o) => bgWash(pcol(o, 'bg', '底色', '#DDEFE7'), ['rgba(255,255,255,0.75)', 'rgba(170,215,200,0.55)', 'rgba(255,255,255,0.6)'])(o),
    (o) => {
      const g = fitG(o, gOf(o), 147)
      const k = 100 / 486
      const a = cc(o, 0)
      const b = cc(o, 1)
      const x0 = a.x - 5 * k * g.u
      const y0 = Math.min(a.y, b.y) - 10 * k * g.u
      card(g, x0, y0, b.r + 5 * k * g.u - x0, Math.max(a.b, b.b) + 7 * k * g.u - y0, 14 * k, rgba(pcol(o, 'cardBg', '底卡颜色', WHITE), 0.95))
    }
  ),
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 486, 716)
    const p0 = r.p(55, 125)
    mod(o, 't', '标题', () => {
      rowsL(g, t('t'), [p0, r.o(p0, 15, 50)], [r.s(46), r.s(44)], [-11], BR(r.s(46), o.b, { maxW: o.w * 0.8 }), ap(o, 0.1, 1))
      swash(g, ...r.o(p0, 60, 85), ...r.o(p0, 320, 25), o.a, ap(o, 0.9, 0.4), r.s(5), 0.2)
    })
    // 两张图左下角的小标签挂在格子上（跟着图片格走），不做元件
    const tags = listOf(t('tags'))
    const tagBg = rgba(pcol(o, 'tagBg', '标签底色', '#283448'), 0.55)
      ;[0, 1].forEach((i) => {
        const q = cc(o, i)
        const s = tags[i]
        if (!s) return
        const k = ap(o, 0.5 + i * 0.15, 0.4)
        const st: TS = { size: r.s(22), family: FONT.en, weight: 600, color: WHITE }
        const w = textW(g, s, st) + r.d(30)
        withK(g, k, () => {
          const c = g.c
          c.beginPath()
          rrSub(c, q.x + r.d(5), q.b - r.d(53), w, r.d(40), r.d(8))
          fillIt(c, tagBg)
          line(g, s, q.x + r.d(20), q.b - r.d(33), { ...st, align: 'left' })
        })
      })
    mod(o, 'list', '勾选清单', () =>
      markRows(g, heads(t('list'), 4), r.x(65), r.b(545), { gap: r.d(52), mark: 'box', r: r.s(11), col: INK, lw: r.s(4), tx: r.s(35), head: HEI(r.s(24), INK, 500, { maxW: r.d(120) }) }, ap(o, 0.5, 0.9))
    )
    const e0: Pt = [r.x(248), r.b(582)]
    mod(o, 'end', '右下手写', () => {
      rowsL(g, t('end'), [e0, r.o(e0, 14, 50)], [r.s(31), r.s(36)], [-15], HW(r.s(31), INK, { maxW: o.w * 0.4 }), ap(o, 0.9, 0.8))
      dArrow(g, ...r.o(e0, 17, 98), ...r.o(e0, 197, 28), INK, ap(o, 1.4, 0.5), -0.15, r.s(2.6))
    })
  }
})

// 16 下一站（498 × 716）：整屏山湖背影（口播）+ 深蓝两行毛笔标题 + 双股粗笔刷 + 纸飞机；三行白圆图标 + 白字；
// 底部压暗，两行白色手写 + 手绘心 + 双细线
pb({
  id: 'p13-next-stop',
  name: '下一站·图标三行',
  anim: 'fade',
  b: '#13254A',
  texts: [
    ['t', '标题', '下一站\n更好的风景'],
    ['list', '三行（/分隔）', '看风景/见自己/去远方'],
    ['end', '底部手写', '世界那么大\n我们一起去看看']
  ],
  cells: [host()],
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 498, 716)
    scrim(o, 0, 0.4, 0.3 * fog(o), '255,255,255')
    scrim(o, 1, 0.7, 0.8 * shade(o), '14,26,48')
    const p0 = r.p(44, 140)
    mod(o, 't', '标题', () => {
      rowsL(g, t('t'), [p0, r.o(p0, 15, 95)], [r.s(57)], [-12], BR(r.s(57), o.b, { maxW: o.w * 0.66 }), ap(o, 0.1, 1))
      swash2(g, r.o(p0, 25, 145), r.o(p0, 395, 35), o.b, ap(o, 0.9, 0.5), r.s(6), 1.2, 0.2)
    })
    mod(o, 'plane', '纸飞机', () => dPlane(g, ...r.o(p0, 360, -35), r.s(35), o.b, ap(o, 0.7, 0.5), -18))
    mod(o, 'list', '图标三行', () => {
      const ink = pcol(o, 'listInk', '字色', WHITE)
      markRows(g, heads(t('list'), 4), r.x(66), r.y(368), {
        gap: r.d(60),
        mark: 'iconDisc',
        r: r.s(15),
        col: WHITE,
        fg: o.b,
        icons: ['peaks', 'user', 'send', 'star'],
        iconR: r.s(8.5),
        tx: r.s(28),
        head: HEI(r.s(27), ink, 700, { shadow: SH, maxW: o.w * 0.4 })
      }, ap(o, 0.4, 0.9))
    })
    const e0: Pt = [r.x(39), r.b(600)]
    mod(o, 'end', '底部手写', () => {
      const { rows } = rowsL(g, t('end'), [e0, r.o(e0, 25, 42)], [r.s(29)], [-12], HW(r.s(29), WHITE, { shadow: SH, maxW: o.w * 0.62 }), ap(o, 0.9, 0.8))
      const last = rows[rows.length - 1]
      if (last) dHeart(g, ...onRow(g, last, r.s(25), r.s(-3), true), r.s(14), WHITE, ap(o, 1.4, 0.4), false, 'hand')
      swash2(g, r.o(e0, 30, 85), r.o(e0, 210, 55), WHITE, ap(o, 1.5, 0.45), r.s(3), 0.9, 0.15)
    })
  }
})
