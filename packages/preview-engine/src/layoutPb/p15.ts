/**
 * 排版 · 元气 Vlog 手账（「元气生活Vlog模板拼贴集」16 款）：米白纸底 + 黑色粗手写两行标题（整块斜 -6～-12°）+ 黄色双笔刷，
 * 取景框、VS、观点列表、对比卡、对话气泡、拍立得、话题气泡、金句、时间线、问答、片尾按钮……
 * 每格顶上「01 | VLOG · 开场标题」是图集自己的标注（编号 + 栏目 + 类型），不做进画面，类型名拿来当效果名。
 * 原图没有照片的四款（观点列表、话题引入、进度/时间线、结束总结）用整屏口播垫底，上面压一层半透明纸色。
 *
 * 量法同 P13：坐标写参考格放大 2 倍后的像素（setup / ref），格宽 = 100 单位；一组件锚点按比例落位、组内按单位排，
 * 方屏 / 横屏 fitG 收小单位。
 * 元件（mod）：标题（连同笔刷 / 小心）、涂鸦、清单、气泡、按钮……各自一个；贴着照片的白边 / 斜切纸角 / 垫底白卡跟着图片格走，不做元件。
 * 每款都有「纸色」（纸底 / 半透明纸色罩层共用），没照片的四款另有「纸色罩层」浓度。
 */
import { TAU, clamp, rgba, rrSub } from '../stickerPack/kit'
import {
  type G,
  type Pt,
  type TS,
  type TitleOpt,
  FONT,
  INK,
  WHITE,
  band,
  brushBlock,
  bubble,
  dArrow,
  dCrown,
  dHeart,
  dPlane,
  dScribble,
  dSmile,
  dSun,
  dSwirl,
  eo,
  fillIt,
  ico,
  line,
  noShadow,
  onRow,
  rowsAt,
  softShadow,
  solid,
  strokeIt,
  swash,
  swash2,
  type Box,
  type Row
} from './els'
import { battery, card, corners, vs } from './elsUi'
import { markRows } from './elsList'
import { SH, ap, bgPaper, cc, cell, circleCell, fitG, gOf, grayRegion, host, listOf, mod, P, pairsOf, pb, pcol, photoEdge, pnum, polyCell, ptog, ts, withK, type O } from './kit'

// ═══════════════════════════════════════════════════════════════════
// 量法 / 字样（同 P13）
// ═══════════════════════════════════════════════════════════════════

type R = {
  p: (x: number, y: number) => Pt
  s: (px: number) => number
  d: (px: number) => number
  o: (a: Pt, dx: number, dy: number) => Pt
  b: (y: number) => number
  x: (x: number) => number
  y: (y: number) => number
  cx: (x: number) => number
}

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

const PAPER = '#F7F6F2'
const YEL = '#F5C518'
/** 纸色（纸底、半透明纸色罩层、压在图角上的纸色三角共用一个参数） */
const paperOf = (o: O): string => pcol(o, 'paper', '纸色', PAPER)
/** 米白纸底 */
const paper = (o: O): void => bgPaper(paperOf(o), 'rgba(120,110,90,0.045)')(o)
/** 原图没有照片的款：整屏口播上压一层半透明纸色（画面淡淡透出来，字照样压得住） */
function frost(o: O, a = 0.84): void {
  const al = pnum(o, 'frost', '纸色罩层', a, 0, 1, 0.01)
  o.c.save()
  o.c.fillStyle = rgba(paperOf(o), al)
  o.c.fillRect(0, 0, o.w, o.h)
  o.c.restore()
}

/** 粗手写标题（马克笔感：楷体粗字重 + 同色描边） */
const KT = (size: number, color = INK, x: Partial<TitleOpt> = {}): TitleOpt => ts.kai(size, color, { weight: 700, bold: 0.035, ...x })
/** 黑体小字 */
const HEI = (size: number, color: string, weight = 500, x: Partial<TS> = {}): TS => ({ size, family: FONT.hei, weight, color, ...x })
/** 英文手写 */
const SC = (size: number, color: string, x: Partial<TitleOpt> = {}): TitleOpt => ts.script(size, color, { weight: 400, ...x })

/** 斜排多行字：lefts = 每行左端（行中线上，像素），sizes / rots 每行字号（单位）/ 角度 */
function rowsL(g: G, text: string, lefts: Pt[], sizes: number[], rots: number[], o: TitleOpt, k: number): { rows: Row[]; box: Box } {
  const c = lefts.map((p, i): Pt => {
    const S = sizes[Math.min(i, sizes.length - 1)] * g.u
    const a = (rots[Math.min(i, rots.length - 1)] * Math.PI) / 180
    return [p[0] + (S / 2) * Math.cos(a), p[1] + (S / 2) * Math.sin(a)]
  })
  return rowsAt(g, text, c, sizes, rots, o, k)
}

/** 两行标题 + 黄色双笔刷：第一行左端 p0，第二行左端再挪 (dx, dy) 参考像素，笔刷两端也按参考像素挂在 p0 上 */
function head2(g: G, r: R, text: string, p0: Pt, d2: [number, number], sizes: [number, number], rot: number, sw: [number, number, number, number] | null, k: number, maxW: number, col = YEL, ink = INK): { rows: Row[]; box: Box } {
  if (sw) swash2(g, r.o(p0, sw[0], sw[1]), r.o(p0, sw[2], sw[3]), col, sub2(k, 0.75, 1), r.s(7), 1.1, 0.2)
  return rowsL(g, text, [p0, r.o(p0, d2[0], d2[1])], [r.s(sizes[0]), r.s(sizes[1])], [rot], KT(r.s(sizes[0]), ink, { maxW }), clamp(k / 0.8, 0, 1))
}
/** k 在 [a, b] 段里走到哪了 */
const sub2 = (k: number, a: number, b: number): number => clamp((k - a) / Math.max(1e-4, b - a), 0, 1)

/** 标题字色 / 笔刷颜色（每款标题元件里的两个小参数） */
const tInk = (o: O): string => pcol(o, 'tInk', '字色', INK)
const swCol = (o: O): string => pcol(o, 'swashCol', '笔刷颜色', YEL)

/** 斜放的一块干笔色块：cx,cy 中心，w,h 像素，rot 度 */
function brushRot(g: G, cx: number, cy: number, w: number, h: number, rot: number, col: string, k: number, seed = 3): void {
  if (k <= 0) return
  const c = g.c
  c.save()
  c.translate(cx, cy)
  c.rotate((rot * Math.PI) / 180)
  brushBlock(g, -w / 2, -h / 2, w, h, col, eo(k), seed)
  c.restore()
}

/** 一只 L 形取景角（白色）：x,y 拐角，dx / dy = ±1 朝向，len / lw 像素 */
function lCorner(g: G, x: number, y: number, dx: number, dy: number, len: number, lw: number, col: string): void {
  const c = g.c
  c.beginPath()
  c.moveTo(x + dx * len, y)
  c.lineTo(x, y)
  c.lineTo(x, y + dy * len)
  strokeIt(c, col, lw)
}

/** 几道放射短线（强调符号「ミ」/ 小火花）：x,y 中心，r0..r1 像素，angs 度 */
function rays(g: G, x: number, y: number, r0: number, r1: number, angs: number[], col: string, lw: number, k: number): void {
  withK(g, k, () => {
    const c = g.c
    c.beginPath()
    angs.forEach((a) => {
      const t = (a * Math.PI) / 180
      c.moveTo(x + Math.cos(t) * r0, y + Math.sin(t) * r0)
      c.lineTo(x + Math.cos(t) * r1, y + Math.sin(t) * r1)
    })
    strokeIt(c, col, lw)
  })
}

// ═══════════════════════════════════════════════════════════════════

// 01 开场标题（476 × 850）：纸底 + 两行粗手写标题 + 黄双笔刷 + 黄太阳；左边一张上沿斜切的大图（主画面），
// 图上英文手写「Daily Vlog ♡」+ 白线；右边竖排四个词 + 一道短竖线
pb({
  id: 'p15-opening-title',
  name: '开场标题·元气满满',
  anim: 'fade',
  texts: [
    ['t', '标题', '今天也\n是元气满满的一天'],
    ['en', '图上英文', 'Daily Vlog'],
    ['tags', '右侧竖排（/分隔）', '生活/旅行/美食/日常']
  ],
  cells: [cell(5 / 476, 282 / 850, 352 / 476, 541 / 850)],
  defaults: { round: 0.04 },
  under: paper,
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 476, 850)
    const q = cc(o, 0)
    // 图的上沿斜切：左上角压一块纸色三角（贴着图片格，跟格子走，不做元件）
    o.c.save()
    o.c.beginPath()
    o.c.moveTo(q.x - 2, q.y - 2)
    o.c.lineTo(q.r + 2, q.y - 2)
    o.c.lineTo(q.r + 2, q.y)
    o.c.lineTo(q.x - 2, q.y + r.d(43))
    o.c.closePath()
    o.c.fillStyle = paperOf(o)
    o.c.fill()
    o.c.restore()
    const p0 = r.p(25, 170)
    mod(o, 't', '标题', () => head2(g, r, t('t'), p0, [5, 58], [58, 51], -7.5, [15, 115, 415, 45], ap(o, 0.1, 1.2), o.w * 0.9, swCol(o), tInk(o)))
    mod(o, 'sun', '太阳', () => {
      const kS = ap(o, 0.8, 0.5)
      const [sx, sy] = r.p(370, 112)
      dSun(g, sx, sy, r.s(36), pcol(o, 'sunCol', '颜色', '#F7C52B'), kS, true)
      withK(g, kS, () => {
        g.c.beginPath()
        g.c.arc(sx, sy, r.d(15), 0, TAU)
        strokeIt(g.c, '#3A3320', r.d(2.4))
      })
    })
    mod(o, 'en', '图上英文', () => {
      const ink = pcol(o, 'enInk', '字色', WHITE)
      const en = rowsL(g, t('en'), [[q.x + r.d(35), q.b - r.d(63)]], [r.s(38)], [-12], SC(r.s(38), ink, { shadow: SH, maxW: q.w * 0.75 }), ap(o, 0.6, 0.7))
      const last = en.rows[0]
      if (last) {
        dHeart(g, ...onRow(g, last, r.s(14), r.s(-6), true), r.s(11), ink, ap(o, 1.1, 0.4), false, 'hand')
        swash(g, ...onRow(g, last, r.s(5), r.s(26)), ...onRow(g, last, r.s(-5), r.s(20), true), ink, ap(o, 1.2, 0.4), r.s(4), 0.15)
      }
    })
    mod(o, 'tags', '右侧竖排', () => {
      const tags = listOf(t('tags')).slice(0, 6)
      const gap = pnum(o, 'tagsGap', '行距', 37.5, 25, 60, 0.5)
      const ink = pcol(o, 'tagsInk', '字色', '#4A4A4A')
      const tx = Math.min(q.r + r.d(54), o.w - r.d(24))
      const ty = q.y + r.d(55)
      tags.forEach((s, i) => line(g, s, tx, ty + i * r.d(gap), HEI(r.s(21), ink, 500, { maxW: r.d(46) }), ap(o, 0.5 + i * 0.08, 0.4)))
      withK(g, ap(o, 0.9, 0.4), () => {
        const c = g.c
        const y0 = ty + tags.length * r.d(gap) + r.d(12)
        c.beginPath()
        c.moveTo(tx, y0)
        c.lineTo(tx, y0 + r.d(62))
        strokeIt(c, '#6A6A6A', Math.max(1, r.d(2.5)))
      })
    })
  }
})

// 02 记录生活（484 × 850）：纸底 + 左上红点 REC、右上电池 + 两行粗手写标题 + 手绘心 + 黄双笔刷；
// 一张圆角大图（主画面）带四角白色取景框，图下左边时间码、右边 4K 60FPS
pb({
  id: 'p15-record-life',
  name: '记录生活·取景框',
  anim: 'fade',
  texts: [
    ['t', '标题', '记录\n我的日常'],
    ['q', '右下画质', '4K   60FPS']
  ],
  cells: [cell(41 / 484, 367 / 850, 401 / 484, 378 / 850)],
  defaults: { round: 0.04 },
  under: paper,
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 484, 850)
    const kU = ap(o, 0, 0.5)
    mod(o, 'rec', 'REC 录制标', () =>
      withK(g, kU, () => {
        const c = g.c
        const [x, y] = r.p(64, 118)
        const blink = g.still || Math.floor(o.t * 1.6) % 2 === 0 ? 1 : 0.35
        c.beginPath()
        c.arc(x, y, r.d(9), 0, TAU)
        fillIt(c, rgba(pcol(o, 'recCol', '红点颜色', '#F03434'), blink))
        line(g, 'REC', x + r.d(18), y + r.d(1), { ...HEI(r.s(22), INK, 600), family: FONT.en, align: 'left' })
      })
    )
    mod(o, 'battery', '电池', () => battery(g, ...r.p(377, 118), r.s(25), INK, kU))
    const p0 = r.p(89, 200)
    mod(o, 't', '标题 + 小心', () => {
      const ink = tInk(o)
      const { rows } = head2(g, r, t('t'), p0, [35, 65], [60, 58], -8, [40, 130, 290, 85], ap(o, 0.1, 1.2), o.w * 0.8, swCol(o), ink)
      const last = rows[rows.length - 1]
      if (last) dHeart(g, ...onRow(g, last, r.s(30), r.s(-2), true), r.s(13), ink, ap(o, 1.1, 0.4), false, 'hand')
    })
    const q = cc(o, 0)
    mod(o, 'frame', '取景框', () => corners(g, q.x + r.d(25), q.y + r.d(25), q.w - r.d(50), q.h - r.d(50), r.s(40), pcol(o, 'frameCol', '颜色', WHITE), r.s(3), ap(o, 0.3, 0.6)))
    // 图下两行小字共用一个颜色
    const ink2 = pcol(o, 'metaInk', '图下小字颜色', '#2A2F3A')
    mod(o, 'tc', '时间码', () => {
      const sec = 12 + (g.still ? 0 : Math.floor(o.t))
      const tc = `00:00:${String(sec % 60).padStart(2, '0')}`
      line(g, tc, q.x, q.b + r.d(45), { ...HEI(r.s(22), ink2, 500), family: FONT.en, align: 'left', ls: 0.04 }, ap(o, 0.6, 0.4))
    })
    mod(o, 'q', '右下画质', () => line(g, t('q'), q.r, q.b + r.d(45), { ...HEI(r.s(22), ink2, 500), family: FONT.en, align: 'right' }, ap(o, 0.7, 0.4)))
  }
})

// 03 并列素材（486 × 850）：纸底 + 两行粗手写标题；上下两张斜切图（城市 / 自然），各带一块彩色笔刷标签，
// 中间白圆 VS，图角白色取景角
const TOP03: Pt[] = [[45 / 486, 300 / 850], [438 / 486, 272 / 850], [438 / 486, 495 / 850], [45 / 486, 525 / 850]]
const BOT03: Pt[] = [[45 / 486, 548 / 850], [438 / 486, 520 / 850], [438 / 486, 780 / 850], [45 / 486, 780 / 850]]
pb({
  id: 'p15-side-by-side',
  name: '并列素材·上下VS',
  anim: 'slide',
  a: '#7DB5F2',
  b: '#8DD07A',
  texts: [
    ['t', '标题', '两种生活方式\n你更喜欢哪一个？'],
    ['tags', '两个标签（/分隔）', '城市/自然']
  ],
  cells: [polyCell(TOP03), polyCell(BOT03)],
  under: paper,
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 486, 850)
    const p0 = r.p(55, 168)
    mod(o, 't', '标题', () => head2(g, r, t('t'), p0, [20, 54], [46, 43], -7, null, ap(o, 0.1, 1.1), o.w * 0.86, YEL, tInk(o)))
    const a = cc(o, 0)
    const b = cc(o, 1)
    mod(o, 'tags', '彩色标签', () => {
      const tags = listOf(t('tags'))
      const ink = pcol(o, 'tagInk', '字色', INK)
      const kT = ap(o, 0.6, 0.5)
      if (tags[0]) band(g, tags[0], a.r - r.d(67), a.y + r.d(35), { ...HEI(r.s(25), ink, 600), bg: o.a, padX: 0.9, padY: 0.35, rot: -3, seed: 4 }, kT)
      if (tags[1]) band(g, tags[1], b.r - r.d(67), b.y + r.d(55), { ...HEI(r.s(25), ink, 600), bg: o.b, padX: 0.9, padY: 0.35, rot: -3, seed: 9 }, ap(o, 0.75, 0.5))
    })
    mod(o, 'frame', '取景角', () =>
      withK(g, ap(o, 0.4, 0.5), () => {
        const col = pcol(o, 'frameCol', '颜色', WHITE)
        const lw = r.d(3.5)
        const L = r.d(22)
        lCorner(g, a.x + r.d(20), a.b - r.d(25), 1, -1, L, lw, col)
        lCorner(g, b.x + r.d(20), b.b - r.d(25), 1, -1, L, lw, col)
        lCorner(g, b.r - r.d(20), b.b - r.d(25), -1, -1, L, lw, col)
      })
    )
    mod(o, 'vs', 'VS', () => vs(g, (a.cx + b.cx) / 2, (a.b + b.y) / 2 + r.d(8), r.s(47), 'circle', pcol(o, 'vsInk', '字色', INK), ap(o, 0.5, 0.5)))
  }
})

// 04 观点列表（496 × 850）：整屏口播压半透明纸色 + 两行粗手写标题 + 黄双笔刷 + 强调短线；
// 三张淡白卡：彩色编号圆（黄 / 蓝 / 粉）+ 线稿图标 + 两行字
const NUM04 = ['#FFE27A', '#BFDDFB', '#F9C2CF']
pb({
  id: 'p15-point-list',
  name: '观点列表·三点很重要',
  anim: 'fade',
  texts: [
    ['t', '标题', '我觉得\n这三点很重要'],
    ['rows', '三点（标题 说明/…）', '保持好心态 心态决定状态/持续学习 让自己更有价值/享受生活 生活不只是工作']
  ],
  cells: [host()],
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 496, 850)
    frost(o)
    const p0 = r.p(51, 162)
    const { box } = mod(o, 't', '标题', () => head2(g, r, t('t'), p0, [0, 53], [50, 51], -8, [25, 108, 313, 66], ap(o, 0.1, 1.1), o.w * 0.78, swCol(o), tInk(o)))
    mod(o, 'rays', '强调短线', () => rays(g, Math.min(box.x1 + r.d(55), o.w - r.d(30)), box.y0 + r.d(45), r.d(10), r.d(26), [200, 235, 270], INK, r.d(3.5), ap(o, 1, 0.4)))
    mod(o, 'rows', '三点清单', () => {
      const rows = pairsOf(t('rows')).slice(0, 4)
      const gap = pnum(o, 'rowGap', '行距', 174, 120, 240, 1)
      // 编号圆前三个颜色可改（第四行默认没有，用固定的浅绿）
      const cols = [...NUM04.map((c, i) => pcol(o, `num${i + 1}`, `编号 ${i + 1} 颜色`, c)), '#C9EBC4']
      markRows(g, rows, r.x(71), r.y(380), {
        gap: r.d(gap),
        mark: 'num',
        r: r.s(31),
        col: cols[0],
        cols,
        fg: INK,
        numSize: r.s(21),
        numWt: 500,
        markDy: r.s(-23),
        tx: r.s(132),
        head: HEI(r.s(26.6), INK, 500, { maxW: r.d(250) }),
        headDy: r.s(-18),
        sub: HEI(r.s(21), '#7A7F8A', 500, { maxW: r.d(250) }),
        subDy: r.s(25),
        card: { x: r.s(-11), w: r.s(395), h: r.s(140), r: r.s(14), bg: 'rgba(255,255,255,0.72)', lift: false }
      }, ap(o, 0.4, 1))
      // 每行中间的线稿图标
      rows.forEach((_, i) => {
        const kinds = ['bulb', 'book', 'heart', 'star'] as const
        withK(g, ap(o, 0.55 + i * 0.12, 0.4), () => ico(g, kinds[i], r.x(71) + r.d(80), r.y(380) + i * r.d(gap) - r.d(3), r.s(24), INK, r.s(2.6)))
      })
    })
  }
})

/** 两段式开关标签（05「以前 | 现在」）：x,y 左上，w,h 像素；active 那半边填色、字变白 */
function segTag(g: G, x: number, y: number, w: number, h: number, left: string, right: string, active: 0 | 1, col: string, size: number, k: number): void {
  withK(g, k, () => {
    const c = g.c
    c.save()
    c.beginPath()
    rrSub(c, x, y, w, h, h * 0.3)
    c.clip()
    c.fillStyle = '#E3E5E9'
    c.fillRect(x, y, w, h)
    c.fillStyle = col
    c.fillRect(active ? x + w / 2 : x, y, w / 2, h)
    c.restore()
    line(g, left, x + w / 4, y + h / 2, HEI(size, active ? '#3A3F4B' : WHITE, 700, { maxW: w * 0.46 }))
    line(g, right, x + (w * 3) / 4, y + h / 2, HEI(size, active ? WHITE : '#3A3F4B', 700, { maxW: w * 0.46 }))
  })
}

// 05 对比排版（476 × 764）：纸底 + 两行粗手写标题 + 黄双笔刷；左右两张图（左图去色 = 以前、右图原色 = 现在），
// 图上两段式开关标签，中间淡蓝「»」，图下各三行勾
pb({
  id: 'p15-contrast-cards',
  name: '对比排版·以前现在',
  anim: 'slide',
  a: '#8EC3F5',
  texts: [
    ['t', '标题', '同样的努力\n不同的结果'],
    ['tags', '两个标签（/分隔）', '以前/现在'],
    ['la', '左边清单（/分隔）', '熬夜加班/效率低/压力大'],
    ['lb', '右边清单（/分隔）', '合理规划/高效工作/生活平衡']
  ],
  cells: [cell(18 / 476, 345 / 764, 172 / 476, 182 / 764), cell(265 / 476, 345 / 764, 170 / 476, 182 / 764)],
  defaults: { round: 0.07 },
  // 两列各垫一张淡白卡（标签上沿到清单下沿，跟着图片格走）
  under: (o) => {
    paper(o)
    const g = fitG(o, gOf(o), 160.5)
    const k = 100 / 476
    const bg = rgba(pcol(o, 'cardBg', '底卡颜色', WHITE), 0.6)
      ;[0, 1].forEach((i) => {
        const q = cc(o, i)
        card(g, q.x - 12 * k * g.u, q.y - 86 * k * g.u, q.w + 24 * k * g.u, q.h + (86 + 220) * k * g.u, 14 * k, bg, false)
      })
  },
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 476, 764)
    const a = cc(o, 0)
    // 左图去色（跟着图片格走）
    if (ptog(o, 'gray', '左图去色', true)) grayRegion(o, a.x, a.y, a.w, a.h)
    const p0 = r.p(15, 128)
    mod(o, 't', '标题', () => head2(g, r, t('t'), p0, [55, 50], [42, 46], -8, [60, 97, 295, 60], ap(o, 0.1, 1.1), o.w * 0.86, swCol(o), tInk(o)))
    mod(o, 'tags', '开关标签', () => {
      const [l0, l1] = listOf(t('tags'))
      const off = pcol(o, 'tagOff', '「以前」颜色', '#7D848E')
        ;[0, 1].forEach((i) => {
          const q = cc(o, i)
          segTag(g, q.x, q.y - r.d(70), q.w, r.d(45), l0 ?? '', l1 ?? '', i as 0 | 1, i ? o.a : off, r.s(21), ap(o, 0.4 + i * 0.15, 0.5))
        })
    })
    mod(o, 'lists', '两列清单', () => {
      const gap = pnum(o, 'listGap', '行距', 49, 35, 80, 0.5)
      const ink = pcol(o, 'listInk', '字色', INK)
        ;[0, 1].forEach((i) => {
          const q = cc(o, i)
          const items = listOf(t(i ? 'lb' : 'la')).slice(0, 4).map((s) => [s, ''] as [string, string])
          markRows(g, items, q.x + r.d(17), q.b + r.d(50), { gap: r.d(gap), mark: 'tick', r: r.s(17), col: ink, lw: r.s(3), tx: r.s(30), head: HEI(r.s(23), ink, 500, { maxW: q.w - r.d(40) }) }, ap(o, 0.6 + i * 0.15, 0.7))
        })
    })
    const b = cc(o, 1)
    mod(o, 'arrow', '中间箭头', () =>
      withK(g, ap(o, 0.8, 0.4), () => {
        const c = g.c
        const x = (a.r + b.x) / 2
        const y = a.cy
        c.beginPath()
        for (const dx of [-r.d(7), r.d(5)]) {
          c.moveTo(x + dx - r.d(5), y - r.d(9))
          c.lineTo(x + dx + r.d(4), y)
          c.lineTo(x + dx - r.d(5), y + r.d(9))
        }
        strokeIt(c, '#A9B4C2', r.d(3.6))
      })
    )
  }
})

// 06 情绪表达（484 × 764）：纸底 + 两行粗手写标题 + 卷线涂鸦；一张微斜大图（主画面），右上白色对话气泡 + 笑脸；
// 底部一行粗手写 + 黑笔刷
pb({
  id: 'p15-emotion-bubble',
  name: '情绪表达·对话气泡',
  anim: 'fade',
  texts: [
    ['t', '标题', '有时候\n我也会焦虑'],
    ['say', '气泡', '但我会\n慢慢调整'],
    ['end', '底部手写', '生活总会慢慢变好']
  ],
  cells: [cell(29 / 484, 255 / 764, 352 / 484, 345 / 764, { rotate: -4 })],
  defaults: { round: 0.04 },
  under: paper,
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 484, 764)
    const p0 = r.p(44, 138)
    const { box } = mod(o, 't', '标题', () => head2(g, r, t('t'), p0, [5, 55], [47, 47], -8, null, ap(o, 0.1, 1.1), o.w * 0.7, YEL, tInk(o)))
    mod(o, 'swirl', '卷线涂鸦', () => dSwirl(g, Math.min(Math.max(box.x1 + r.d(60), r.x(342)), o.w - r.d(50)), box.y1 - r.d(38), r.s(90), INK, ap(o, 0.9, 0.6), r.s(2.6)))
    mod(o, 'say', '对话气泡', () =>
      bubble(g, t('say'), ...r.p(389, 312), { ...HEI(r.s(26), pcol(o, 'sayInk', '字色', INK), 600), bg: pcol(o, 'sayBg', '气泡颜色', WHITE), tail: 'bl', radius: r.s(60), padX: 1.25, padY: 0.95, lh: 1.42, align: 'left' }, ap(o, 0.5, 0.6))
    )
    mod(o, 'smile', '笑脸', () => dSmile(g, ...r.p(444, 410), r.s(21), INK, ap(o, 0.9, 0.4)))
    mod(o, 'end', '底部手写', () => {
      // 方屏 / 横屏斜图相对变大：结语放到图下面（放不下就挪到图右边）
      const q = cc(o, 0)
      const tall = o.h > o.w * 1.4
      const below = q.b + r.d(95)
      const e0: Pt = tall ? [r.x(84), r.b(675)] : below < o.h - r.d(20) ? [r.x(84), below] : [Math.min(q.r + r.d(25), o.w - r.d(300)), o.h - r.d(70)]
      const ink = pcol(o, 'endInk', '字色', INK)
      rowsL(g, t('end'), [e0], [r.s(35)], [-9], KT(r.s(35), ink, { maxW: o.w * 0.84 }), ap(o, 1, 0.8))
      swash(g, ...r.o(e0, 55, 37), ...r.o(e0, 285, -10), ink, ap(o, 1.5, 0.4), r.s(4), 0.15)
    })
  }
})

// 07 旅拍打卡（486 × 764）：纸底 + 两行粗手写标题（第二行垫淡蓝笔刷）+ 虚线 + 心；一张微斜拍立得（主画面），
// 照片里四角取景框，相纸下沿「📍上海 · 陆家嘴」+ 纸飞机虚线
pb({
  id: 'p15-checkin-polaroid',
  name: '旅拍打卡·拍立得',
  anim: 'drop',
  texts: [
    ['t', '标题', '打卡城市\n新地标'],
    ['place', '地点', '上海 · 陆家嘴']
  ],
  cells: [cell(55 / 486, 252 / 764, 385 / 486, 365 / 764, { rotate: -3, mat: 'polaroid', matPad: 0.042, matFoot: 5.6 })],
  // 横屏：拍立得按形状缩放会顶出画面下沿，收小到 0.72、往上挪一点
  cellsWide: [cell(0.509 - 0.285, 0.28, 0.57, 0.344, { rotate: -3, mat: 'polaroid', matPad: 0.042, matFoot: 5.6 })],
  defaults: { round: 0.03 },
  under: paper,
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 486, 764)
    const p0 = r.p(38, 132)
    mod(o, 't', '标题', () => {
      const ink = tInk(o)
      brushRot(g, ...r.o(p0, 88, 72), r.d(178), r.d(44), -6, rgba(pcol(o, 'hiCol', '笔刷颜色', '#8CC3F5'), 0.6), ap(o, 0.6, 0.5), 7)
      const { rows } = head2(g, r, t('t'), p0, [7, 65], [49, 52], -6, null, ap(o, 0.1, 1.1), o.w * 0.75, YEL, ink)
      const last = rows[rows.length - 1]
      if (last) {
        withK(g, ap(o, 1, 0.4), () => {
          const c = g.c
          const [x0, y0] = onRow(g, last, r.s(14), r.s(3), true)
          const [x1, y1] = onRow(g, last, r.s(150), r.s(-2), true)
          c.save()
          c.setLineDash([r.d(14), r.d(16)])
          c.beginPath()
          c.moveTo(x0, y0)
          c.lineTo(x1, y1)
          strokeIt(c, ink, r.d(2.6))
          c.restore()
        })
        dHeart(g, ...onRow(g, last, r.s(175), r.s(-4), true), r.s(11), ink, ap(o, 1.2, 0.4), false, 'hand')
      }
    })
    // 拍立得上的三样（取景框 / 地点 / 纸飞机）都在相纸自己的坐标里画（跟着图片格挪、转）
    const cl = o.cells[0]
    const inCell = (fn: (q: NonNullable<typeof cl>) => void): void => {
      if (!cl) return
      const c = g.c
      c.save()
      c.translate(cl.x + cl.w / 2, cl.y + cl.h / 2)
      c.rotate(((cl.rotate ?? 0) * Math.PI) / 180)
      fn(cl)
      c.restore()
    }
    mod(o, 'frame', '取景框', () =>
      inCell((q) => corners(g, -q.w / 2 + r.d(16), -q.h / 2 + r.d(16), q.w - r.d(32), q.h - r.d(32), r.s(32), pcol(o, 'frameCol', '颜色', WHITE), r.s(3), ap(o, 0.3, 0.6)))
    )
    mod(o, 'place', '地点', () =>
      inCell((q) => {
        const y = q.h / 2 + r.d(38)
        const k = ap(o, 0.6, 0.5)
        const ink = pcol(o, 'placeInk', '字色', INK)
        withK(g, k, () => ico(g, 'pin', -q.w / 2 + r.d(20), y, r.s(11), ink, r.s(3)))
        line(g, t('place'), -q.w / 2 + r.d(55), y, HEI(r.s(23), ink, 500, { align: 'left', maxW: q.w * 0.6 }), k)
      })
    )
    mod(o, 'plane', '纸飞机', () => inCell((q) => dPlane(g, q.w / 2 - r.d(30), q.h / 2 + r.d(38) - r.d(6), r.s(20), INK, ap(o, 0.8, 0.6), -14, r.s(55), true)))
  }
})

// 08 话题引入（496 × 764）：整屏口播压半透明纸色 + 两行粗手写标题；三个白色描边对话气泡错落排，底部黑色笔刷条白字 + 小箭头
pb({
  id: 'p15-topic-bubbles',
  name: '话题引入·三个气泡',
  anim: 'fade',
  texts: [
    ['t', '标题', '你也有\n这样的时刻吗？'],
    ['q1', '气泡一', '工作很忙\n但总觉得不够好？'],
    ['q2', '气泡二', '想改变却不知道\n从哪里开始？'],
    ['q3', '气泡三', '生活很平淡\n但又不想将就？'],
    ['end', '底部笔刷条', '今天我们一起来聊聊…']
  ],
  cells: [host()],
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 496, 764)
    frost(o)
    mod(o, 't', '标题', () => head2(g, r, t('t'), r.p(44, 132), [0, 50], [44, 43], -6, null, ap(o, 0.1, 1), o.w * 0.86, YEL, tInk(o)))
    const B: Array<[string, string, number, number, number]> = [
      ['q1', '气泡一', 213, 295, 305],
      ['q2', '气泡二', 279, 423, 323],
      ['q3', '气泡三', 206, 550, 304]
    ]
    // 三个气泡共用底色 / 字色（「外观」里）；每个气泡单独一个元件，能各自挪
    const bg = rgba(pcol(o, 'bubbleBg', '气泡颜色', WHITE), 0.96)
    const ink = pcol(o, 'bubbleInk', '气泡字色', '#2A2F3A')
    B.forEach(([key, label, x, y, w], i) =>
      mod(o, key, label, () =>
        bubble(g, t(key), r.cx(x), r.y(y), { ...HEI(r.s(23), ink, 500), bg, w: r.s(w), tail: 'bl', radius: r.s(55), padX: 2.4, padY: 1.05, lh: 1.6, align: 'left', outline: '#4A4A4A', outlineW: r.s(2.2), lift: false }, ap(o, 0.4 + i * 0.18, 0.6))
      )
    )
    mod(o, 'end', '底部笔刷条', () =>
      band(g, t('end'), ...r.p(236, 675), { ...HEI(r.s(28), pcol(o, 'endInk', '字色', WHITE), 600), bg: pcol(o, 'endBg', '条颜色', INK), rot: -5, padX: 0.9, padY: 0.55, seed: 6 }, ap(o, 1, 0.6))
    )
    mod(o, 'arrow', '小箭头', () => dArrow(g, ...r.p(393, 714), ...r.p(448, 680), INK, ap(o, 1.3, 0.4), 0.3, r.s(3)))
  }
})

// 09 金句文案（476 × 708）：纸底 + 一张大图（主画面），图上三行黑色粗手写金句（带引号）+ 卷线 + 短笔刷；
// 右上一块白色云朵贴纸（线稿太阳）；图下「— 分享」
pb({
  id: 'p15-quote-photo',
  name: '金句文案·图上手写',
  anim: 'fade',
  texts: [
    ['t', '金句', '“生活不是为了\n赶路，而是为了\n感受沿途的风景”'],
    ['end', '署名', '分享']
  ],
  cells: [cell(10 / 476, 108 / 708, 437 / 476, 482 / 708)],
  defaults: { round: 0.04 },
  under: paper,
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 476, 708)
    const q = cc(o, 0)
    mod(o, 'cloud', '云朵贴纸', () =>
      withK(g, ap(o, 0.3, 0.5), () => {
        const c = g.c
        const [x, y] = [Math.min(q.r - r.d(45), r.x(400)), q.y + r.d(4)]
        c.beginPath()
        for (let i = 0; i < 7; i += 1) {
          const a = (i / 7) * TAU
          c.moveTo(x + Math.cos(a) * r.d(22) + r.d(14), y + Math.sin(a) * r.d(18))
          c.arc(x + Math.cos(a) * r.d(22), y + Math.sin(a) * r.d(18), r.d(14), 0, TAU)
        }
        c.arc(x, y, r.d(26), 0, TAU)
        softShadow(g, 0.12, 1.2, 0.3)
        fillIt(c, pcol(o, 'cloudBg', '云朵颜色', WHITE))
        noShadow(c)
        dSun(g, x, y, r.s(17), INK, 1)
      })
    )
    mod(o, 'scribble', '卷线', () => dScribble(g, q.x + r.d(112), q.y + r.d(70), r.s(125), INK, ap(o, 0.5, 0.6), r.s(2.4), 5))
    const p0 = r.p(55, 268)
    mod(o, 't', '金句', () => {
      const ink = tInk(o)
      rowsL(g, t('t'), [p0, r.o(p0, 25, 57), r.o(p0, 60, 112)], [r.s(38), r.s(42), r.s(40)], [-8], KT(r.s(40), ink, { shadow: 'rgba(255,255,255,0.55)', maxW: q.w * 0.9 }), ap(o, 0.3, 1.2))
      swash(g, ...r.o(p0, 100, 187), ...r.o(p0, 175, 167), ink, ap(o, 1.3, 0.4), r.s(3.5), 0.1)
    })
    mod(o, 'end', '署名', () => {
      const e0: Pt = [r.x(78), Math.min(o.h - r.d(25), q.b + r.d(38))]
      const ink = pcol(o, 'endInk', '字色', INK)
      withK(g, ap(o, 1.2, 0.4), () => {
        const c = g.c
        c.beginPath()
        c.moveTo(e0[0], e0[1])
        c.lineTo(e0[0] + r.d(22), e0[1])
        strokeIt(c, ink, r.d(3))
      })
      line(g, t('end'), e0[0] + r.d(45), e0[1], { size: r.s(28), family: FONT.kai, weight: 700, bold: 0.03, color: ink, align: 'left' }, ap(o, 1.3, 0.4))
    })
  }
})

// 10 产品/推荐（484 × 708）：纸底 + 两行粗手写标题 + 线稿皇冠 + 黄双笔刷；左边一张竖图（主画面），右列四行线稿图标 + 字
pb({
  id: 'p15-product-picks',
  name: '产品推荐·好物分享',
  anim: 'fade',
  texts: [
    ['t', '标题', '我最近在用的\n好物分享'],
    ['list', '卖点（/分隔）', '轻便好携/颜值在线/实用性强/性价比高']
  ],
  cells: [cell(34 / 484, 272 / 708, 210 / 484, 388 / 708)],
  defaults: { round: 0.06 },
  under: paper,
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 484, 708)
    const p0 = r.p(39, 132)
    const { box } = mod(o, 't', '标题', () => head2(g, r, t('t'), p0, [45, 60], [42, 50], -7, [45, 108, 255, 76], ap(o, 0.1, 1.1), o.w * 0.75, swCol(o), tInk(o)))
    mod(o, 'crown', '皇冠', () => dCrown(g, Math.min(Math.max(box.x1 + r.d(60), r.x(374)), o.w - r.d(35)), r.o(p0, 0, 26)[1], r.s(26), INK, ap(o, 0.9, 0.4)))
    mod(o, 'list', '卖点清单', () => {
      const x0 = Math.max(r.x(306), cc(o, 0).r + r.d(62))
      const items = listOf(t('list')).slice(0, 5)
      const gap = pnum(o, 'listGap', '行距', 86, 60, 130, 1)
      const ink = pcol(o, 'listInk', '字色', INK)
      withK(g, ap(o, 0.3, 0.5), () => card(g, x0 - r.d(22), r.y(325) - r.d(48), Math.min(r.d(180), o.w - x0 + r.d(14)), (items.length - 1) * r.d(gap) + r.d(96), r.s(14), rgba(pcol(o, 'cardBg', '卡片颜色', WHITE), 0.7), false))
      markRows(g, items.map((s) => [s, ''] as [string, string]), x0, r.y(325), {
        gap: r.d(gap),
        mark: 'icon',
        r: r.s(13),
        col: ink,
        lw: r.s(2.6),
        icons: ['bag', 'star', 'check', 'shield', 'heart'],
        tx: r.s(33),
        head: HEI(r.s(22.5), ink, 500, { maxW: o.w - x0 - r.d(40) }),
        from: 'right'
      }, ap(o, 0.4, 0.9))
    })
  }
})

// 11 嘉宾对话（486 × 708）：纸底 + 两行粗手写标题 + 黄双笔刷 + 心形卷线；左列三个圆头像（三路素材），
// 右边黄 / 蓝 / 绿三个对话框「A: / B: / C:」；底部一道卷线
const BG11 = ['#FFE27A', '#CBE1FA', '#CDEDC5']
pb({
  id: 'p15-guest-talk',
  name: '嘉宾对话·三方观点',
  anim: 'pop',
  texts: [
    ['t', '标题', '大家的观点\n都好有道理！'],
    ['a', '观点 A', 'A：我觉得…'],
    ['b', '观点 B', 'B：我更倾向…'],
    ['c', '观点 C', 'C：我认为…']
  ],
  cells: [323, 445, 573].map((y) => circleCell(93 / 486, y / 708, 84 / 486)),
  under: paper,
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 486, 708)
    // 头像白边跟着图片格走
    photoEdge(o, g, [0, 1, 2], r.s(pnum(o, 'edgeW', '头像白边', 5, 0, 12, 0.5)), WHITE, ap(o, 0, 0.4))
    const p0 = r.p(38, 145)
    mod(o, 't', '标题 + 小心', () => {
      const ink = tInk(o)
      const { rows } = head2(g, r, t('t'), p0, [22, 52], [46, 42], -8, [112, 85, 267, 60], ap(o, 0.1, 1.1), o.w * 0.78, swCol(o), ink)
      const last = rows[rows.length - 1]
      if (last) dHeart(g, ...onRow(g, last, r.s(30), r.s(-4), true), r.s(10), ink, ap(o, 1, 0.4), false, 'tail')
    })
    const ws = [200, 275, 230]
      ; (['a', 'b', 'c'] as const).forEach((key, i) =>
        mod(o, key, `观点 ${key.toUpperCase()}`, () => {
          const q = cc(o, i)
          const w = Math.min(r.d(ws[i]), o.w - q.r - r.d(30))
          bubble(g, t(key), q.r + r.d(25) + w / 2, q.cy, { ...HEI(r.s(23), INK, 500), bg: pcol(o, `${key}Bg`, '气泡颜色', BG11[i]), w: w / g.u, tail: 'left', radius: r.s(14), padX: 1, padY: 1.2, align: 'left', lift: false }, ap(o, 0.4 + i * 0.15, 0.5))
        })
      )
    mod(o, 'scribble', '底部卷线', () => dScribble(g, ...r.p(220, 642), r.s(175), INK, ap(o, 1.2, 0.6), r.s(2.4), 7))
  }
})

// 12 进度 / 时间线（496 × 708）：整屏口播压半透明纸色 + 粗手写标题 + 黄双笔刷 + 线稿日历；
// 左边一根虚线竖轴、五个圆圈节点，每行灰蓝时间胶囊 + 事项
pb({
  id: 'p15-day-timeline',
  name: '进度时间线·今天的行程',
  anim: 'fade',
  texts: [
    ['t', '标题', '今天的行程'],
    ['rows', '行程（时间 事项/…）', '08:00 起床、吃早餐/10:00 逛街、买买买/13:00 吃午餐/15:00 看电影/18:00 回家、休息']
  ],
  cells: [host()],
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 496, 708)
    frost(o)
    const p0 = r.p(39, 145)
    const { box } = mod(o, 't', '标题', () => {
      swash2(g, r.o(p0, 25, 47), r.o(p0, 255, 5), swCol(o), ap(o, 0.8, 0.4), r.s(7), 1.1, 0.2)
      return rowsL(g, t('t'), [p0], [r.s(49)], [-9], KT(r.s(49), tInk(o), { maxW: o.w * 0.66 }), ap(o, 0.1, 0.9))
    })
    mod(o, 'cal', '日历', () => {
      const cx = Math.min(Math.max(box.x1 + r.d(80), r.x(409)), o.w - r.d(35))
      withK(g, ap(o, 0.8, 0.4), () => {
        ico(g, 'calendar', cx, box.y0 + r.d(18), r.s(25), INK, r.s(3))
        const c = g.c
        c.beginPath()
        c.moveTo(cx - r.d(57), box.y0 + r.d(24))
        c.lineTo(cx - r.d(43), box.y0 + r.d(23))
        strokeIt(c, INK, r.d(3))
      })
    })
    mod(o, 'rows', '行程', () => {
      const rows = pairsOf(t('rows')).slice(0, 7)
      const x = r.x(69)
      const y0 = r.y(256)
      const gap = r.d(pnum(o, 'rowGap', '行距', 82.3, 60, 120, 0.1))
      const kL = ap(o, 0.3, 0.8)
      withK(g, kL, () => {
        const c = g.c
        c.save()
        c.setLineDash([r.d(16), r.d(10)])
        c.beginPath()
        c.moveTo(x, y0 - r.d(40))
        c.lineTo(x, y0 - r.d(40) + ((rows.length - 1) * gap + r.d(80)) * eo(kL))
        strokeIt(c, pcol(o, 'lineCol', '轴线颜色', '#5A7FA0'), r.d(2.4))
        c.restore()
      })
      const dot = paperOf(o)
      const pill = rgba(pcol(o, 'pillBg', '时间胶囊颜色', '#E2E9F2'), 0.95)
      rows.forEach(([tm, ev], i) => {
        const k = ap(o, 0.4 + i * 0.1, 0.45)
        const y = y0 + i * gap
        withK(g, k, () => {
          const c = g.c
          c.beginPath()
          c.arc(x, y, r.d(11), 0, TAU)
          fillIt(c, dot)
          strokeIt(c, i < 3 ? '#4A7BA0' : INK, r.d(3))
          c.beginPath()
          rrSub(c, x + r.d(35), y - r.d(18), r.d(95), r.d(36), r.d(18))
          fillIt(c, pill)
        })
        line(g, tm, x + r.d(82), y, { ...HEI(r.s(22), '#3A3F4B', 500), family: FONT.en }, k)
        line(g, ev, x + r.d(165), y, HEI(r.s(23), '#3A3F4B', 500, { align: 'left', maxW: o.w - x - r.d(175) }), k)
      })
    })
  }
})

// 13 场景切换（476 × 644）：纸底 + 两行粗手写标题 + 卷线；三张微斜白边照片并排（三路素材），下面「城市 → 山野 → 海边」
pb({
  id: 'p15-scene-switch',
  name: '场景切换·城市到山野',
  anim: 'drop',
  texts: [
    ['t', '标题', '从城市到山野\n给自己放个假'],
    ['labels', '三个地点（/分隔）', '城市/山野/海边']
  ],
  cells: [
    cell(7 / 476, 243 / 644, 130 / 476, 228 / 644, { rotate: -5 }),
    cell(149 / 476, 231 / 644, 149 / 476, 233 / 644, { rotate: -1 }),
    cell(300 / 476, 240 / 644, 152 / 476, 232 / 644, { rotate: 3 })
  ],
  defaults: { round: 0.05 },
  under: paper,
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 476, 644)
    // 照片白边跟着图片格走
    photoEdge(o, g, [0, 1, 2], r.s(pnum(o, 'edgeW', '照片白边', 10, 0, 20, 0.5)), WHITE, ap(o, 0, 0.4))
    const p0 = r.p(15, 118)
    const { box } = mod(o, 't', '标题', () => head2(g, r, t('t'), p0, [40, 45], [41, 41], -9, null, ap(o, 0.1, 1.1), o.w * 0.66, YEL, tInk(o)))
    mod(o, 'swirl', '卷线涂鸦', () => dSwirl(g, Math.min(Math.max(box.x1 + r.d(50), r.x(400)), o.w - r.d(45)), box.y1 + r.d(18), r.s(85), INK, ap(o, 0.9, 0.5), r.s(2.6)))
    mod(o, 'labels', '地点', () => {
      const labels = listOf(t('labels'))
      const LS: TS = { size: r.s(28), family: FONT.kai, weight: 700, bold: 0.03, color: pcol(o, 'labelInk', '字色', INK) }
        ;[0, 1, 2].forEach((i) => {
          const q = cc(o, i)
          const y = q.b + r.d(i === 1 ? 37 : 47)
          if (labels[i]) line(g, labels[i], q.cx, y, { ...LS, maxW: q.w }, ap(o, 0.6 + i * 0.15, 0.4))
        })
    })
    mod(o, 'arrows', '箭头', () =>
      [0, 1].forEach((i) => {
        const q = cc(o, i)
        const n = cc(o, i + 1)
        const ya = (q.b + n.b) / 2 + r.d(45)
        dArrow(g, q.cx + r.d(48), ya, n.cx - r.d(48), ya, INK, ap(o, 0.75 + i * 0.15, 0.4), 0, r.s(2.6))
      })
    )
  }
})

/** 问答徽标（14 左边那个圆角方块 + 左下小尾巴）：x,y 中心，s 边长（像素） */
function qaBadge(g: G, x: number, y: number, s: number, top: string, bot: string, letter: string, k: number): void {
  withK(g, k, () => {
    const c = g.c
    const gr = c.createLinearGradient(x, y - s / 2, x, y + s / 2)
    gr.addColorStop(0, top)
    gr.addColorStop(1, bot)
    c.beginPath()
    rrSub(c, x - s / 2, y - s / 2, s, s * 0.88, s * 0.24)
    c.moveTo(x - s * 0.16, y + s * 0.37)
    c.lineTo(x - s * 0.05, y + s * 0.56)
    c.lineTo(x + s * 0.08, y + s * 0.37)
    softShadow(g, 0.18, 1.2, 0.4)
    fillIt(c, gr)
    noShadow(c)
    line(g, letter, x, y - s * 0.05, { size: (s * 0.42) / g.u, family: FONT.en, weight: 700, color: WHITE })
  })
}

// 14 问答互动（484 × 644）：纸底 + 深蓝 Q / 蓝色 A 两个圆角徽标 + 淡白卡问答；下面一张图（主画面），右边「你呢？」+ 黄笔刷 + 笑脸
pb({
  id: 'p15-qa-talk',
  name: '问答互动·你呢',
  anim: 'fade',
  texts: [
    ['q', '问题', '你最想去的地方是哪里？'],
    ['a', '回答', '我想去看海，\n吹吹海风，发发呆。'],
    ['ask', '右边手写', '你呢？']
  ],
  cells: [cell(42 / 484, 375 / 644, 247 / 484, 213 / 644)],
  defaults: { round: 0.06 },
  under: paper,
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 484, 644)
    const kQ = ap(o, 0.1, 0.5)
    const kA = ap(o, 0.4, 0.5)
    const x0 = r.x(114)
    const w = Math.min(r.d(330), o.w - x0 - r.d(10))
    // 问 / 答两张卡共用卡片颜色、字色（「外观」里）
    const bg = rgba(pcol(o, 'cardBg', '卡片颜色', WHITE), 0.8)
    const ink = pcol(o, 'qaInk', '问答字色', INK)
    mod(o, 'q', '问题', () => {
      withK(g, kQ, () => card(g, x0, r.y(100), w, r.d(80), r.s(14), bg, false))
      qaBadge(g, r.x(79), r.y(135), r.d(68), '#2C3E60', '#141F33', 'Q', kQ)
      line(g, t('q'), x0 + r.d(33), r.y(140), HEI(r.s(24), ink, 500, { align: 'left', maxW: w - r.d(45) }), kQ)
    })
    mod(o, 'a', '回答', () => {
      const aRows = t('a').split('\n').slice(0, 3)
      const ya = r.y(215)
      withK(g, kA, () => card(g, x0, ya, w, r.d(40) + aRows.length * r.d(40), r.s(14), bg, false))
      qaBadge(g, r.x(79), r.y(250), r.d(68), '#6DB0FF', '#3A86F0', 'A', kA)
      aRows.forEach((s, i) => line(g, s, x0 + r.d(33), ya + r.d(43) + i * r.d(40), HEI(r.s(23), ink, 500, { align: 'left', maxW: w - r.d(45) }), sub2(kA, i * 0.2, 0.8 + i * 0.2)))
    })
    const q = cc(o, 0)
    const e0: Pt = [Math.max(r.x(322), q.r + r.d(30)), r.y(455)]
    mod(o, 'ask', '右边手写', () => {
      rowsL(g, t('ask'), [e0], [r.s(36)], [-8], KT(r.s(36), pcol(o, 'askInk', '字色', INK), { maxW: o.w - e0[0] - r.d(10) }), ap(o, 0.7, 0.6))
      swash(g, ...r.o(e0, 7, 45), ...r.o(e0, 72, 30), pcol(o, 'askCol', '笔刷颜色', YEL), ap(o, 1.1, 0.4), r.s(6), 0.15)
    })
    mod(o, 'smile', '笑脸', () => dSmile(g, ...r.o(e0, 82, 85), r.s(21), INK, ap(o, 1.2, 0.4)))
  }
})

// 15 结束总结（486 × 644）：整屏口播压半透明纸色 + 粗手写标题 + 黄双笔刷；淡白卡四行勾（右边对应线稿图标）；
// 底部粗手写「谢谢你的观看」+ 心 + 黑笔刷
pb({
  id: 'p15-ending-summary',
  name: '结束总结·谢谢观看',
  anim: 'fade',
  texts: [
    ['t', '标题', '好了，今天就到这里'],
    ['list', '清单（/分隔）', '点赞/收藏/关注/下期见'],
    ['end', '底部手写', '谢谢你的观看']
  ],
  cells: [host()],
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 486, 644)
    frost(o)
    const p0 = r.p(55, 140)
    mod(o, 't', '标题', () => {
      swash2(g, r.o(p0, 130, 25), r.o(p0, 380, 0), swCol(o), ap(o, 0.8, 0.4), r.s(7), 1.1, 0.2)
      swash(g, ...r.o(p0, 40, 37), ...r.o(p0, 115, 30), INK, ap(o, 0.9, 0.3), r.s(3), 0.1)
      rowsL(g, t('t'), [p0], [r.s(41)], [-7], KT(r.s(41), tInk(o), { maxW: o.w * 0.86 }), ap(o, 0.1, 0.9))
    })
    mod(o, 'list', '打勾清单', () => {
      const items = listOf(t('list')).slice(0, 6)
      const x = r.x(130)
      const y0 = r.y(243)
      const gap = r.d(pnum(o, 'listGap', '行距', 56.3, 40, 90, 0.1))
      withK(g, ap(o, 0.3, 0.5), () => card(g, r.x(95), y0 - r.d(38), r.d(310), gap * (items.length - 1) + r.d(76), r.s(14), rgba(pcol(o, 'cardBg', '卡片颜色', WHITE), 0.7), false))
      markRows(g, items.map((s) => [s, ''] as [string, string]), x, y0, { gap, mark: 'tick', r: r.s(19), col: pcol(o, 'tickCol', '勾颜色', '#2E5B36'), lw: r.s(3.2), tx: r.s(42), head: HEI(r.s(25), INK, 500, { maxW: r.d(110) }), from: 'none' }, ap(o, 0.4, 0.9))
      items.forEach((s, i) => {
        const k = ap(o, 0.5 + i * 0.1, 0.4)
        const ix = x + r.d(170)
        const iy = y0 + i * gap
        withK(g, k, () => {
          const c = g.c
          if (s.includes('赞')) ico(g, 'thumb', ix, iy, r.s(11), INK, r.s(2.4))
          else if (s.includes('藏')) {
            solid(g, 'star', ix, iy, r.s(11), '#F7C52B')
            c.beginPath()
            ico(g, 'star', ix, iy, r.s(11), INK, r.s(2))
          } else if (s.includes('关注')) {
            c.beginPath()
            c.moveTo(ix - r.d(11), iy)
            c.lineTo(ix + r.d(11), iy)
            c.moveTo(ix, iy - r.d(11))
            c.lineTo(ix, iy + r.d(11))
            strokeIt(c, INK, r.d(2.6))
          } else {
            c.beginPath()
            c.moveTo(ix - r.d(7), iy - r.d(10))
            c.lineTo(ix + r.d(9), iy)
            c.lineTo(ix - r.d(7), iy + r.d(10))
            c.closePath()
            strokeIt(c, INK, r.d(2.6))
          }
        })
      })
    })
    mod(o, 'end', '底部手写', () => {
      const e0: Pt = [r.x(125), r.b(540)]
      const ink = pcol(o, 'endInk', '字色', INK)
      const { rows } = rowsL(g, t('end'), [e0], [r.s(37)], [-12], KT(r.s(37), ink, { maxW: o.w * 0.7 }), ap(o, 1, 0.8))
      const last = rows[rows.length - 1]
      if (last) dHeart(g, ...onRow(g, last, r.s(22), r.s(-10), true), r.s(11), ink, ap(o, 1.4, 0.4), false, 'hand')
      swash(g, ...r.o(e0, 20, 48), ...r.o(e0, 240, -5), ink, ap(o, 1.5, 0.4), r.s(4), 0.15)
    })
  }
})

// 16 片尾（496 × 644）：纸底 + 一张微斜大图（主画面），图上黑色英文手写两行「See you / next time ♡」+ 黑笔刷；
// 下面一颗黑色胶囊「▶ 下期见」，两边几道黄色小火花
pb({
  id: 'p15-see-you',
  name: '片尾·下期见',
  anim: 'fade',
  texts: [
    ['en', '英文手写', 'See you\nnext time'],
    ['btn', '按钮', '下期见']
  ],
  cells: [cell(29 / 496, 82 / 644, 435 / 496, 538 / 644, { rotate: -1 })],
  // 横屏：竖长大图按形状缩放会上下出画，收小到 0.75
  cellsWide: [cell(0.168, 0.232, 0.658, 0.627, { rotate: -1 })],
  defaults: { round: 0.04 },
  under: paper,
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 496, 644)
    // 字和按钮都挂在图上（按图里的相对位置），横屏图收小了也跟着走
    const q = cc(o, 0)
    const p0: Pt = [q.x + r.d(110), q.y + q.h * (258 / 538)]
    mod(o, 'en', '英文手写', () => {
      const ink = pcol(o, 'enInk', '字色', INK)
      const { rows } = rowsL(g, t('en'), [p0, r.o(p0, 45, 42)], [r.s(46)], [-12], SC(r.s(46), ink, { shadow: 'rgba(255,255,255,0.6)', maxW: q.w * 0.8 }), ap(o, 0.2, 1))
      const first = rows[0]
      if (first) dHeart(g, ...onRow(g, first, r.s(30), r.s(-6), true), r.s(11), ink, ap(o, 1, 0.4), false, 'hand')
      swash(g, ...r.o(p0, 45, 90), ...r.o(p0, 230, 40), ink, ap(o, 1.1, 0.4), r.s(5), 0.15)
    })
    const [bx, by] = [q.x + q.w * (208 / 435), Math.min(q.y + q.h * (456 / 538), o.h - r.d(50))]
    mod(o, 'btn', '按钮', () => {
      const kB = ap(o, 0.8, 0.5)
      withK(g, kB, () => {
        const c = g.c
        c.save()
        c.translate(bx, by)
        c.rotate((-3 * Math.PI) / 180)
        const s = 0.85 + 0.15 * eo(kB)
        c.scale(s, s)
        c.beginPath()
        rrSub(c, -r.d(115), -r.d(40), r.d(230), r.d(80), r.d(40))
        softShadow(g, 0.25, 1.6, 0.5)
        fillIt(c, pcol(o, 'btnBg', '按钮颜色', '#17191E'))
        noShadow(c)
        const ink = pcol(o, 'btnInk', '字色', WHITE)
        c.beginPath()
        c.moveTo(-r.d(76), -r.d(14))
        c.lineTo(-r.d(54), 0)
        c.lineTo(-r.d(76), r.d(14))
        c.closePath()
        strokeIt(c, ink, r.d(3.4))
        line(g, t('btn'), -r.d(26), r.d(1), HEI(r.s(30), ink, 700, { align: 'left', maxW: r.d(125) }))
        c.restore()
      })
    })
    mod(o, 'spark', '小火花', () => {
      const col = pcol(o, 'sparkCol', '颜色', YEL)
      rays(g, bx - r.d(135), by + r.d(10), r.d(14), r.d(30), [150, 180, 210], col, r.d(4), ap(o, 1.1, 0.4))
      rays(g, bx + r.d(122), by - r.d(42), r.d(12), r.d(28), [-60, -25, 10], col, r.d(4), ap(o, 1.2, 0.4))
    })
  }
})
