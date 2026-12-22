/**
 * 排版 · 清爽图文卡（「十六款中文社媒模板合集」16 款）：浅色纸卡底 + 深色黑体标题 / 灰色副标，
 * 图文行（左图右字 / 右图左字）、彩色编号、打勾清单、图标行、A/B 对比卡、互动按钮。
 * 每格左上「01 | VLOG」是图集自己的目录号 + 类目，不做进画面。原图没有照片的两款（08 选择卡、15 年度计划）
 * 用整屏口播垫底，卡片 / 本子压在上面。
 *
 * 量法同 P13：坐标写参考格放大 2 倍后的像素（setup / ref），格宽 = 100 单位；一组件锚点按比例落位、组内按单位排，
 * 方屏 / 横屏 fitG 收小单位。
 *
 * 元件（mod）：标题、副标题、清单卡、A/B 卡、按钮组、本子……；图文行里每行挨着图片的那几行字（行标题 + 说明 / 编号）
 * 和垫在图后面的卡片挂在格子上（跟着图片格走），不做元件，只给字色 / 卡片颜色。
 */
import { TAU, rgba, rrSub } from '../stickerPack/kit'
import { type G, type Ico, type Pt, type TS, type TitleOpt, FONT, INK, WHITE, dSmile, fillIt, ico, line, noShadow, softShadow, solid, strokeIt, sub, swash, title } from './els'
import { card } from './elsUi'
import { markAt, markRows } from './elsList'
import { SH, ap, bgGrad, cc, cell, fitG, gOf, host, layered, listOf, mod, P, pairsOf, pb, pcol, photoEdge, pnum, scrim, ts, wide, withK, type O, type RefCell } from './kit'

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

/** 底层用的单位（不在 over 里，没有 g 参数） */
function gUnder(o: O, W: number, H: number): { g: G; k: number } {
  return { g: fitG(o, gOf(o), (H * 100) / W), k: 100 / W }
}

const NAVY = '#1D2738'
/** 黑体字 */
const HEI = (size: number, color: string, weight = 500, x: Partial<TS> = {}): TS => ({ size, family: FONT.hei, weight, color, ...x })
/** 黑体标题（多行左对齐） */
const HT = (size: number, color: string, x: Partial<TitleOpt> = {}): TitleOpt => ({ size, family: FONT.hei, weight: 700, color, align: 'left', ...x })
/** 手写结语（参考图是细钢笔字：常规字重 + 一点点描边） */
const HW = (size: number, color: string, x: Partial<TitleOpt> = {}): TitleOpt => ts.kai(size, color, { weight: 500, bold: 0.014, align: 'left', ...x })
/** 英文数字 */
const NUM = (size: number, color: string, weight = 800): TS => ({ size, family: FONT.en, weight, color })

/** 「标题 说明」两段 */
const rowsOf = (s: string, n: number): Array<[string, string]> => pairsOf(s).slice(0, n)

/** 「画面压暗」：这一款压暗渐层的浓度倍数（0 = 不压暗） */
const shade = (o: O): number => pnum(o, 'shade', '画面压暗', 1, 0, 2, 0.01)
/** 「白雾浓度」：压在画面上的白色雾层的浓度倍数 */
const fog = (o: O): number => pnum(o, 'fog', '白雾浓度', 1, 0, 2, 0.01)
/** 上下渐变底，两头颜色可调 */
const grad = (top: string, bottom: string): ((o: O) => void) => (o) => bgGrad(pcol(o, 'bg1', '背景色（上）', top), pcol(o, 'bg2', '背景色（下）', bottom))(o)

/**
 * 横屏的图文行：竖版三行「左图右字」在宽画面里图被拉成扁条、字卡缩在左边，右边空出三成 ——
 * 横屏改成三列（图在上，字写在图下面那截卡里）。x0..x1 × y0..y1 = 三张图占的区域（画面比例）
 */
function cols3(x0: number, x1: number, y0: number, y1: number, gap = 0.035): RefCell[] {
  const w = (x1 - x0 - gap * 2) / 3
  return [0, 1, 2].map((i) => cell(x0 + i * (w + gap), y0, w, y1 - y0))
}
/** 横屏三列：图下面那截字卡的高（参考像素） */
const FOOT = 112

// ═══════════════════════════════════════════════════════════════════

// 01 生活就是这样（516 × 828）：暖灰底 + 两行黑体标题 + 「简单 · 真实 · 有趣」+ 一道青色短线；
// 左边贴边一张竖图（主画面），右边三行小图 + 两行字，行间细线
pb({
  id: 'p14-life-rows',
  name: '生活就是这样·右列三行',
  anim: 'slide',
  a: '#6FA08F',
  texts: [
    ['t', '标题', '生活\n就是这样'],
    ['sub', '副标题', '简单 · 真实 · 有趣'],
    ['rows', '三行（标题 说明/…）', '早晨的阳光 让人充满能量/一杯咖啡 开启新的一天/傍晚的晚霞 也很治愈']
  ],
  cells: [cell(0, 310 / 828, 237 / 516, 490 / 828, { anim: 'fade' }), ...[312, 462, 612].map((y) => cell(262 / 516, y / 828, 95 / 516, 116 / 828))],
  // 横屏：主图放大一点、三行小图往右挪，行字一直写到右边（原来右边空两成）
  cellsWide: [cell(0, 310 / 828, 0.52, 490 / 828, { anim: 'fade' }), ...[312, 462, 612].map((y) => cell(0.56, y / 828, 0.18, 116 / 828))],
  defaults: { round: 0.08 },
  under: grad('#F5F3F0', '#EEEBE6'),
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 516, 828)
    const p0 = r.p(38, 128)
    mod(o, 't', '标题', () => title(g, t('t'), ...p0, HT(r.s(52), pcol(o, 'tInk', '字色', INK), { weight: 500, lh: 1.17, maxW: o.w * 0.8 }), ap(o, 0.1, 0.9)))
    const s0 = r.o(p0, 0, 122)
    mod(o, 'sub', '副标题 + 短线', () => {
      line(g, t('sub'), ...s0, HEI(r.s(24), '#444A55', 500, { align: 'left', ls: 0.04, maxW: o.w * 0.8 }), ap(o, 0.5, 0.6))
      withK(g, ap(o, 0.8, 0.4), () => {
        const c = g.c
        const [x, y] = r.o(s0, 0, 25)
        c.beginPath()
        c.moveTo(x, y)
        c.lineTo(x + r.d(40), y)
        strokeIt(c, o.a, r.d(3))
      })
    })
    // 每行挨着小图的两行字 + 行间细线：挂在格子上，不做元件
    const ink = pcol(o, 'rowInk', '行标题字色', INK)
    rowsOf(t('rows'), 3).forEach(([h, s], i) => {
      const q = cc(o, i + 1)
      const k = ap(o, 0.4 + i * 0.12, 0.5)
      const x = q.r + r.d(18)
      const mw = o.w - x - r.d(10)
      line(g, h, x, q.cy - r.d(22), HEI(r.s(21), ink, 600, { align: 'left', maxW: mw }), k)
      line(g, s, x, q.cy + r.d(11), HEI(r.s(19), '#5A606B', 500, { align: 'left', maxW: mw }), k)
      if (i < 2) {
        const n = cc(o, i + 2)
        withK(g, k, () => {
          const c = g.c
          const y = (q.b + n.y) / 2
          c.beginPath()
          c.moveTo(q.x, y)
          c.lineTo(o.w - r.d(16), y)
          strokeIt(c, 'rgba(0,0,0,0.08)', 1)
        })
      }
    })
  }
})

// 02 去看更大的世界（476 × 828）：浅蓝底 + 一行黑体标题 + 副标；三条白卡，左边编号（淡蓝圆点垫底）+ 两行字，右边一张图
const IMG02 = [265, 448, 631]
pb({
  id: 'p14-travel-rows',
  name: '去看更大的世界·编号三行',
  anim: 'slide',
  a: '#BFDDF7',
  texts: [
    ['t', '标题', '去看更大的世界'],
    ['sub', '副标题', '不同的地方  遇见不同的自己'],
    ['rows', '三行（标题 说明/…）', '海边 感受海风/山间 拥抱自然/城市 体验人文']
  ],
  cells: IMG02.map((y) => cell(162 / 476, y / 828, 285 / 476, 153 / 828)),
  // 横屏：三列（图在上，编号 + 两行字写在图下面那截白卡里；原来左边空出两成多）
  cellsWide: cols3(0.076, 0.924, 0.32, 0.7),
  defaults: { round: 0.08 },
  under: layered(grad('#EEF4FB', '#E2ECF7'), (o) => {
    const { g, k } = gUnder(o, 476, 828)
    const bg = rgba(pcol(o, 'cardBg', '卡片颜色', WHITE), 0.75)
    IMG02.forEach((_, i) => {
      const q = cc(o, i)
      if (wide(o)) {
        card(g, q.x - 3 * k * g.u, q.y - 3 * k * g.u, q.w + 6 * k * g.u, q.h + (FOOT + 3) * k * g.u, 12 * k, bg, false)
        return
      }
      const x0 = Math.max(0, q.x - 148 * k * g.u)
      card(g, x0, q.y - 3 * k * g.u, q.r + 3 * k * g.u - x0, q.h + 6 * k * g.u, 12 * k, bg, false)
    })
  }),
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 476, 828)
    const p0 = r.p(36, 130)
    mod(o, 't', '标题', () => title(g, t('t'), ...p0, HT(r.s(45), pcol(o, 'tInk', '字色', NAVY), { maxW: o.w * 0.88 }), ap(o, 0.1, 0.8)))
    mod(o, 'sub', '副标题', () => line(g, t('sub'), ...r.o(p0, 0, 63), HEI(r.s(23), '#4A5568', 500, { align: 'left', maxW: o.w * 0.88 }), ap(o, 0.4, 0.6)))
    // 每行卡片里的编号 + 两行字：挂在格子上，不做元件（横屏：编号和标题一行，写在图下面）
    const ink = pcol(o, 'rowInk', '行标题字色', NAVY)
    const wd = wide(o)
    rowsOf(t('rows'), 3).forEach(([h, s], i) => {
      const q = cc(o, i)
      const k = ap(o, 0.4 + i * 0.12, 0.5)
      if (wd) {
        const x = q.x + r.d(22)
        const y = q.b + r.d(38)
        const mw = q.w - r.d(90)
        withK(g, k, () => {
          g.c.beginPath()
          g.c.arc(x + r.d(9), y + r.d(3), r.d(10), 0, TAU)
          fillIt(g.c, o.a)
        })
        line(g, String(i + 1).padStart(2, '0'), x, y, { ...NUM(r.s(22), NAVY), align: 'left' }, k)
        line(g, h, x + r.d(42), y, HEI(r.s(22.5), ink, 700, { align: 'left', maxW: mw }), k)
        line(g, s, x + r.d(42), y + r.d(33), HEI(r.s(20), '#5A6475', 500, { align: 'left', maxW: mw }), k)
        return
      }
      const x = Math.max(r.d(18), q.x - r.d(123))
      withK(g, k, () => {
        g.c.beginPath()
        g.c.arc(x + r.d(9), q.cy - r.d(28), r.d(10), 0, TAU)
        fillIt(g.c, o.a)
      })
      line(g, String(i + 1).padStart(2, '0'), x, q.cy - r.d(31), { ...NUM(r.s(22), NAVY), align: 'left' }, k)
      line(g, h, x, q.cy + r.d(7), HEI(r.s(22.5), ink, 700, { align: 'left', maxW: q.x - x - r.d(8) }), k)
      line(g, s, x, q.cy + r.d(39), HEI(r.s(20), '#5A6475', 500, { align: 'left', maxW: q.x - x - r.d(8) }), k)
    })
  }
})

// 03 美食治愈生活（486 × 828）：暖白底 + 一行黑体标题 + 副标；三行左图右字（黄色编号圆 + 两行字），右边一块淡白卡
const IMG03 = [260, 445, 628]
pb({
  id: 'p14-food-rows',
  name: '美食治愈生活·黄色编号',
  anim: 'slide',
  a: '#F7C52B',
  texts: [
    ['t', '标题', '美食治愈生活'],
    ['sub', '副标题', '好吃的东西  总能让人开心'],
    ['rows', '三行（标题 说明/…）', '早餐 开启元气/午餐 补充能量/晚餐 享受美味']
  ],
  cells: IMG03.map((y) => cell(25 / 486, y / 828, 247 / 486, 158 / 828)),
  // 横屏：三列（图在上，编号 + 两行字写在图下面那截卡里）
  cellsWide: cols3(0.078, 0.922, 0.3, 0.73),
  defaults: { round: 0.08 },
  under: layered(grad('#F7F2EB', '#F0EAE2'), (o) => {
    const { g, k } = gUnder(o, 486, 828)
    const bg = rgba(pcol(o, 'cardBg', '卡片颜色', WHITE), 0.6)
    IMG03.forEach((_, i) => {
      const q = cc(o, i)
      if (wide(o)) card(g, q.x - 8 * k * g.u, q.y - 8 * k * g.u, q.w + 16 * k * g.u, q.h + (FOOT + 8) * k * g.u, 12 * k, bg, false)
      else card(g, q.r - 10 * k * g.u, q.y + 6 * k * g.u, Math.min(206 * k * g.u, o.w - q.r - 4 * k * g.u), q.h - 12 * k * g.u, 12 * k, bg, false)
    })
  }),
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 486, 828)
    const p0 = r.p(38, 130)
    mod(o, 't', '标题', () => title(g, t('t'), ...p0, HT(r.s(45), pcol(o, 'tInk', '字色', INK), { maxW: o.w * 0.88 }), ap(o, 0.1, 0.8)))
    mod(o, 'sub', '副标题', () => line(g, t('sub'), ...r.o(p0, 0, 60), HEI(r.s(23), '#4A4F5A', 500, { align: 'left', maxW: o.w * 0.88 }), ap(o, 0.4, 0.6)))
    // 每行挨着图的编号 + 两行字（行距 = 图的行距）：挂在格子上，不做元件
    const q0 = cc(o, 0)
    const opt = {
      gap: cc(o, 1).cy - q0.cy,
      mark: 'num' as const,
      r: r.s(14),
      col: o.a,
      fg: INK,
      numSize: r.s(15.5),
      tx: r.s(29),
      head: HEI(r.s(23), pcol(o, 'rowInk', '行标题字色', INK), 700, { maxW: r.d(120) }),
      headDy: 0,
      sub: HEI(r.s(18.5), '#6B7280', 500, { maxW: r.d(120) }),
      subDy: r.s(35),
      from: 'right' as const
    }
    const rows = rowsOf(t('rows'), 3)
    if (!wide(o)) markRows(g, rows, q0.r + r.d(41), q0.cy - r.d(11), opt, ap(o, 0.4, 0.9))
    else {
      rows.forEach(([h, s], i) => {
        const q = cc(o, i)
        const k = ap(o, 0.4 + i * 0.12, 0.5)
        const x = q.x + r.d(22)
        const y = q.b + r.d(42)
        const mw = q.w - r.d(64)
        markAt(g, opt, i, x, y, sub(k, 0, 0.8))
        line(g, h, x + r.d(29), y, { ...opt.head, align: 'left', maxW: mw }, k)
        line(g, s, x + r.d(29), y + r.d(35), { ...opt.sub, align: 'left', maxW: mw }, k)
      })
    }
  }
})

// 04 工作也可以很有仪式感（502 × 828）：浅灰底 + 两行黑体标题 + 副标；一张大图（主画面），右下角压一块白卡四行深蓝方框勾
pb({
  id: 'p14-work-checks',
  name: '工作仪式感·图上清单',
  anim: 'fade',
  a: '#1E2A44',
  texts: [
    ['t', '标题', '工作也可以\n很有仪式感'],
    ['sub', '副标题', '找到节奏  提高效率'],
    ['list', '清单（/分隔）', '整理清单/规划时间/专注当下/享受过程']
  ],
  cells: [cell(36 / 502, 305 / 828, 440 / 502, 495 / 828)],
  defaults: { round: 0.03 },
  under: grad('#F3F3F1', '#EBEBE8'),
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 502, 828)
    const p0 = r.p(40, 135)
    mod(o, 't', '标题', () => title(g, t('t'), ...p0, HT(r.s(48), pcol(o, 'tInk', '字色', INK), { lh: 1.29, maxW: o.w * 0.86 }), ap(o, 0.1, 0.9)))
    mod(o, 'sub', '副标题', () => line(g, t('sub'), ...r.o(p0, 0, 125), HEI(r.s(24), '#3F4552', 500, { align: 'left', maxW: o.w * 0.86 }), ap(o, 0.5, 0.6)))
    // 图右下角那块磨砂白卡 + 四行方框勾：落位按图的右下角，自己是一个元件
    const q = cc(o, 0)
    mod(o, 'list', '图上清单', () => {
      const bg = pcol(o, 'listBg', '卡片颜色', WHITE)
      const items = listOf(t('list')).slice(0, 5)
      const gap = r.d(59)
      const h = r.d(70) + gap * Math.max(0, items.length - 1) + r.d(40)
      const x0 = q.r - r.d(202)
      withK(g, ap(o, 0.3, 0.5), () => {
        const c = g.c
        c.save()
        c.beginPath()
        rrSub(c, x0, q.b - h, r.d(202), h, r.d(14))
        c.clip()
        const gr = c.createLinearGradient(x0, 0, x0 + r.d(40), 0)
        gr.addColorStop(0, rgba(bg, 0.45))
        gr.addColorStop(1, rgba(bg, 0.93))
        c.fillStyle = gr
        c.fillRect(x0, q.b - h, r.d(202), h)
        c.restore()
      })
      markRows(g, items.map((s) => [s, ''] as [string, string]), x0 + r.d(37), q.b - h + r.d(37), {
        gap,
        mark: 'boxFill',
        r: r.s(11),
        col: o.a,
        lw: r.s(3),
        tx: r.s(33),
        head: HEI(r.s(25), INK, 500, { maxW: r.d(150) }),
        from: 'right'
      }, ap(o, 0.4, 0.9))
    })
  }
})

// 05 城市的夜有多美（516 × 780）：深海军蓝底 + 白色两行标题 + 副标；三条横卡（左夜景图、右浅灰卡两行字）
const IMG05 = [300, 450, 602]
pb({
  id: 'p14-city-rows',
  name: '城市的夜·夜景横卡',
  anim: 'slide',
  texts: [
    ['t', '标题', '城市的夜\n有多美'],
    ['sub', '副标题', '不同的角度  不一样的风景'],
    ['rows', '三条（两行，空格分开/…）', '高楼灯光 璀璨夺目/街头巷尾 烟火气十足/江边夜景 别有一番风味']
  ],
  cells: IMG05.map((y) => cell(37 / 516, y / 780, 263 / 516, 138 / 780)),
  // 横屏：三列（夜景图在上，两行字写在图下面那截浅灰卡里）
  cellsWide: cols3(0.072, 0.928, 0.38, 0.75),
  defaults: { round: 0.06 },
  under: layered(grad('#30476A', '#22385A'), (o) => {
    const { g, k } = gUnder(o, 516, 780)
    const bg = rgba(pcol(o, 'cardBg', '卡片颜色', '#E8ECF2'), 0.95)
    IMG05.forEach((_, i) => {
      const q = cc(o, i)
      if (wide(o)) {
        card(g, q.x - 2 * k * g.u, q.y - 2 * k * g.u, q.w + 4 * k * g.u, q.h + (FOOT - 8) * k * g.u, 10 * k, bg)
        return
      }
      // 卡比图宽出一截写字（至少 185 参考像素），方屏 / 横屏图按比例变宽了，卡跟着图的右边走
      const w = Math.min(Math.max(450 * k * g.u, q.w + 187 * k * g.u), o.w - q.x - 4 * k * g.u)
      card(g, q.x - 2 * k * g.u, q.y - 2 * k * g.u, w, q.h + 4 * k * g.u, 10 * k, bg)
    })
  }),
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 516, 780)
    photoEdge(o, g, [0, 1, 2], r.s(2), 'rgba(255,255,255,0.55)', ap(o, 0, 0.4))
    const p0 = r.p(38, 120)
    mod(o, 't', '标题', () => title(g, t('t'), ...p0, HT(r.s(47), pcol(o, 'tInk', '字色', WHITE), { lh: 1.38, rot: -2, maxW: o.w * 0.86 }), ap(o, 0.1, 0.9)))
    mod(o, 'sub', '副标题', () => title(g, t('sub'), ...r.o(p0, 0, 122), { ...HEI(r.s(24), WHITE, 500), align: 'left', rot: -3, maxW: o.w * 0.86 }, ap(o, 0.5, 0.6)))
    // 卡片里挨着图的两行字：挂在格子上，不做元件（横屏写在图下面）
    const ink = pcol(o, 'rowInk', '行字色', '#2A3140')
    const wd = wide(o)
    rowsOf(t('rows'), 3).forEach(([h, s], i) => {
      const q = cc(o, i)
      const k = ap(o, 0.4 + i * 0.12, 0.5)
      const x = wd ? q.x + r.d(24) : q.r + r.d(30)
      const cy = wd ? q.b + r.d(50) : q.cy
      const mw = wd ? q.w - r.d(48) : Math.min(r.d(150), o.w - x - r.d(8))
      line(g, h, x, cy - r.d(16), HEI(r.s(22), ink, 500, { align: 'left', maxW: mw }), k)
      line(g, s, x, cy + r.d(17), HEI(r.s(22), ink, 500, { align: 'left', maxW: mw }), k)
    })
  }
})

// 06 提升生活质感（476 × 780）：浅灰底 + 两行黑体标题（微斜）；三行左图 + 右白卡（大号编号 + 两行字）
const IMG06 = [240, 412, 588]
pb({
  id: 'p14-life-steps',
  name: '提升生活质感·编号图卡',
  anim: 'slide',
  texts: [
    ['t', '标题', '提升生活质感\n从这些小事开始'],
    ['rows', '三行（标题 说明/…）', '好好吃饭 健康的身体/阅读学习 丰富内心/坚持运动 遇见更好的自己']
  ],
  cells: IMG06.map((y) => cell(36 / 476, y / 780, 203 / 476, 145 / 780)),
  // 横屏：三列（图在上，大号编号 + 两行字写在图下面那张白卡里）
  cellsWide: cols3(0.076, 0.924, 0.31, 0.69),
  defaults: { round: 0.07 },
  under: layered(grad('#F3F3F3', '#EAEAEA'), (o) => {
    const { g, k } = gUnder(o, 476, 780)
    const bg = rgba(pcol(o, 'cardBg', '卡片颜色', WHITE), 0.9)
    IMG06.forEach((_, i) => {
      const q = cc(o, i)
      if (wide(o)) card(g, q.x - 4 * k * g.u, q.b - 12 * k * g.u, q.w + 8 * k * g.u, (FOOT + 22) * k * g.u, 12 * k, bg)
      else card(g, q.r + 3 * k * g.u, q.cy - 77 * k * g.u, Math.min(207 * k * g.u, o.w - q.r - 6 * k * g.u), 155 * k * g.u, 12 * k, bg)
    })
  }),
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 476, 780)
    const p0 = r.p(36, 120)
    mod(o, 't', '标题', () => title(g, t('t'), ...p0, HT(r.s(42), pcol(o, 'tInk', '字色', INK), { weight: 600, lh: 1.31, rot: -3, maxW: o.w * 0.86 }), ap(o, 0.1, 0.9)))
    // 卡片里挨着图的编号 + 两行字：挂在格子上，不做元件（横屏：编号和标题一行，写在图下面的白卡里）
    const ink = pcol(o, 'rowInk', '行标题字色', INK)
    const wd = wide(o)
    rowsOf(t('rows'), 3).forEach(([h, s], i) => {
      const q = cc(o, i)
      const k = ap(o, 0.4 + i * 0.12, 0.5)
      if (wd) {
        const x = q.x + r.d(26)
        const y = q.b + r.d(42)
        const mw = q.w - r.d(110)
        line(g, String(i + 1).padStart(2, '0'), x, y, { ...NUM(r.s(26), ink), align: 'left' }, k)
        line(g, h, x + r.d(52), y, HEI(r.s(24), ink, 700, { align: 'left', maxW: mw }), k)
        line(g, s, x + r.d(52), y + r.d(36), HEI(r.s(22), '#6B7280', 500, { align: 'left', maxW: mw }), k)
        return
      }
      const x = q.r + r.d(30)
      const mw = Math.min(r.d(170), o.w - x - r.d(8))
      line(g, String(i + 1).padStart(2, '0'), x, q.cy - r.d(44), { ...NUM(r.s(26), ink), align: 'left' }, k)
      line(g, h, x, q.cy - r.d(2), HEI(r.s(24), ink, 700, { align: 'left', maxW: mw }), k)
      line(g, s, x, q.cy + r.d(34), HEI(r.s(22), '#6B7280', 500, { align: 'left', maxW: mw }), k)
    })
  }
})

// 07 走进自然（486 × 780）：浅灰绿底 + 两行黑体标题（微斜）+ 灰色细笔刷；三张竖长图并排，下面白卡底写一个词
const IMG07 = [25, 173, 322]
pb({
  id: 'p14-nature-columns',
  name: '走进自然·三竖图',
  anim: 'rise',
  texts: [
    ['t', '标题', '走进自然\n感受生命的美好'],
    ['labels', '三个词（/分隔）', '山川/湖泊/森林']
  ],
  cells: IMG07.map((x) => cell(x / 486, 262 / 780, 127 / 486, 358 / 780)),
  defaults: { round: 0.08 },
  under: layered(grad('#F0F2F1', '#E7EAE9'), (o) => {
    const { g, k } = gUnder(o, 486, 780)
    const bg = rgba(pcol(o, 'cardBg', '卡片颜色', WHITE), 0.82)
    IMG07.forEach((_, i) => {
      const q = cc(o, i)
      card(g, q.x - 5 * k * g.u, q.y - 5 * k * g.u, q.w + 10 * k * g.u, q.h + 90 * k * g.u, 12 * k, bg)
    })
  }),
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 486, 780)
    const p0 = r.p(38, 130)
    mod(o, 't', '标题 + 笔刷', () => {
      const b = title(g, t('t'), ...p0, HT(r.s(42), pcol(o, 'tInk', '字色', INK), { weight: 600, sizes: [r.s(42), r.s(43)], lh: 1.33, rot: -4, maxW: o.w * 0.86 }), ap(o, 0.1, 0.9))
      swash(g, b.x1 - r.d(150), b.y1 + r.d(3), b.x1 + r.d(5), b.y1 - r.d(8), pcol(o, 'swashCol', '笔刷颜色', '#C3C9CE'), ap(o, 0.9, 0.4), r.s(3), 0.1)
    })
    // 三张竖图下面各一个词：挂在格子上，不做元件
    const labels = listOf(t('labels'))
    const ink = pcol(o, 'labelInk', '图下字色', INK)
    IMG07.forEach((_, i) => {
      const q = cc(o, i)
      if (labels[i]) line(g, labels[i], q.cx, q.b + r.d(47), HEI(r.s(24), ink, 600, { maxW: q.w }), ap(o, 0.5 + i * 0.1, 0.5))
    })
  }
})

// 08 不一样的选择（502 × 780）：整屏口播压一层浅雾 + 两行黑体标题（微斜）；A（白）/ B（淡蓝）两张卡：深蓝圆字母 + 标题 + 三条圆点；
// 底部两行手写 + 深蓝笔刷
pb({
  id: 'p14-think-ab',
  name: '不一样的选择·AB卡',
  anim: 'fade',
  a: '#1D2B4A',
  texts: [
    ['t', '标题', '不一样的选择\n不一样的人生'],
    ['a', 'A 卡（标题/要点/…）', '稳定的生活/朝九晚五/按部就班/安全感强'],
    ['b', 'B 卡（标题/要点/…）', '追寻的生活/自由的时间/更多的可能/活出自己'],
    ['end', '底部手写', '人生没有标准答案\n只有适合自己的选择']
  ],
  cells: [host()],
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 502, 780)
    o.c.save()
    o.c.fillStyle = rgba('#EEF1F5', 0.78 * fog(o))
    o.c.fillRect(0, 0, o.w, o.h)
    o.c.restore()
    const p0 = r.p(39, 125)
    mod(o, 't', '标题', () => title(g, t('t'), ...p0, HT(r.s(42), pcol(o, 'tInk', '字色', INK), { weight: 600, lh: 1.31, rot: -3, maxW: o.w * 0.86 }), ap(o, 0.1, 0.9)))
    const y0 = r.y(255)
      ; (['a', 'b'] as const).forEach((key, i) =>
        mod(o, key, i ? 'B 卡' : 'A 卡', () => {
          const [head, ...pts] = listOf(t(key))
          const k = ap(o, 0.35 + i * 0.15, 0.6)
          const x = r.cx(i ? 259 : 9)
          const bg = i ? rgba(pcol(o, 'bBg', '卡片颜色', '#DCE9F7'), 0.95) : rgba(pcol(o, 'aBg', '卡片颜色', WHITE), 0.9)
          withK(g, k, () => card(g, x, y0, r.d(230), r.d(i ? 355 : 345), r.s(12), bg))
          withK(g, k, () => {
            g.c.beginPath()
            g.c.arc(x + r.d(50), y0 + r.d(57), r.d(18), 0, TAU)
            fillIt(g.c, o.a)
            line(g, i ? 'B' : 'A', x + r.d(50), y0 + r.d(58), { ...NUM(r.s(19), WHITE, 700) })
          })
          line(g, head ?? '', x + r.d(30), y0 + r.d(115), HEI(r.s(28), INK, 700, { align: 'left', maxW: r.d(190) }), k)
          markRows(g, pts.slice(0, 4).map((s) => [s, ''] as [string, string]), x + r.d(40), y0 + r.d(185), { gap: r.d(47), mark: 'dot', r: r.s(3.5), col: o.a, tx: r.s(28), head: HEI(r.s(24), '#2A3140', 500, { maxW: r.d(160) }), from: 'none' }, k)
        })
      )
    const e0: Pt = [r.x(39), r.b(685)]
    mod(o, 'end', '底部手写', () => {
      const b = title(g, t('end'), ...e0, HW(r.s(29), INK, { lh: 1.15, step: r.s(60), rot: -6, maxW: o.w * 0.75 }), ap(o, 0.9, 0.8))
      swash(g, b.x1 - r.d(175), b.y1 + r.d(6), b.x1 - r.d(5), b.y1 - r.d(12), o.a, ap(o, 1.4, 0.4), r.s(5), 0.15)
    })
  }
})

// 09 好产品（516 × 702）：暖白底 + 两行黑体标题；左边一张竖图（主画面），右边三张淡白卡：白圆线稿图标 + 两行字
pb({
  id: 'p14-product-icons',
  name: '好产品·图标卖点',
  anim: 'fade',
  texts: [
    ['t', '标题', '好产品\n让生活更简单'],
    ['rows', '三行（标题 说明/…）', '高音质体验 沉浸享受/舒适佩戴 久戴不累/长续航 随时随地']
  ],
  cells: [cell(33 / 516, 252 / 702, 212 / 516, 416 / 702)],
  // 横屏：图放大一些，右边三张卖点卡一直铺到右边距（原来卡按单位宽、右边空出三成）
  cellsWide: [cell(0.064, 252 / 702, 0.49, 416 / 702)],
  defaults: { round: 0.05 },
  under: grad('#F4F0EB', '#ECE7E1'),
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 516, 702)
    const p0 = r.p(38, 120)
    mod(o, 't', '标题', () => title(g, t('t'), ...p0, HT(r.s(44), pcol(o, 'tInk', '字色', INK), { sizes: [r.s(44), r.s(46)], lh: 1.22, maxW: o.w * 0.86 }), ap(o, 0.1, 0.9)))
    const q = cc(o, 0)
    const x0 = Math.max(r.x(248), q.r + r.d(3))
    // 三张卡上下铺满图片的高（参考图卡和图一样高；9:16 图更高，卡跟着拉开）
    mod(o, 'rows', '图标卖点', () => {
      const rows = rowsOf(t('rows'), 4)
      const gap = Math.max(r.d(130), (q.h + r.d(-26)) / Math.max(1, rows.length))
      // 横屏卡宽 = 一直到右边距（和图左边距一样宽），字的最大宽跟着放开
      const wd = wide(o)
      const cw = wd ? Math.max(r.d(252), o.w - q.x - x0) / g.u : r.s(252)
      const mw = wd ? cw * g.u - r.d(120) : r.d(140)
      markRows(g, rows, x0 + r.d(49), q.y - r.d(7) + gap / 2, {
        gap,
        mark: 'iconDisc',
        r: r.s(22),
        col: WHITE,
        fg: INK,
        icons: ['headphone', 'leaf', 'battery', 'star'],
        iconR: r.s(12),
        markDy: r.s(-7),
        tx: r.s(53),
        head: HEI(r.s(22), INK, 700, { maxW: mw }),
        headDy: r.s(-5),
        sub: HEI(r.s(21.5), '#6B7280', 500, { maxW: mw }),
        subDy: r.s(28),
        card: { x: r.s(-49), w: cw, h: (gap - r.d(5)) / g.u, r: r.s(12), bg: rgba(pcol(o, 'rowsBg', '卡片颜色', WHITE), 0.7), lift: false },
        markLift: true,
        from: 'right'
      }, ap(o, 0.4, 0.9))
    })
  }
})

// 10 3个方法（476 × 702）：浅蓝底 + 两行黑体标题；三行左图 + 右白卡（编号 + 两行字）
const IMG10 = [240, 388, 537]
pb({
  id: 'p14-focus-rows',
  name: '3个方法·图文三行',
  anim: 'slide',
  texts: [
    ['t', '标题', '3个方法\n提升专注力'],
    ['rows', '三行（标题 说明/…）', '减少干扰 专注当下/设定目标 分步完成/规律作息 保持状态']
  ],
  cells: IMG10.map((y) => cell(41 / 476, y / 702, 213 / 476, 125 / 702)),
  // 横屏：三列（图在上，编号 + 两行字写在图下面那截白卡里）
  cellsWide: cols3(0.082, 0.918, 0.34, 0.72),
  defaults: { round: 0.07 },
  under: layered(grad('#EEF3FA', '#E4EBF5'), (o) => {
    const { g, k } = gUnder(o, 476, 702)
    const bg = rgba(pcol(o, 'cardBg', '卡片颜色', WHITE), 0.82)
    IMG10.forEach((_, i) => {
      const q = cc(o, i)
      if (wide(o)) card(g, q.x - 5 * k * g.u, q.y - 5 * k * g.u, q.w + 10 * k * g.u, q.h + (FOOT + 5) * k * g.u, 12 * k, bg, false)
      else card(g, q.r + 2 * k * g.u, q.y - 5 * k * g.u, Math.min(190 * k * g.u, o.w - q.r - 5 * k * g.u), q.h + 10 * k * g.u, 12 * k, bg, false)
    })
  }),
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 476, 702)
    const p0 = r.p(39, 118)
    mod(o, 't', '标题', () => title(g, t('t'), ...p0, HT(r.s(42), pcol(o, 'tInk', '字色', NAVY), { sizes: [r.s(42), r.s(43)], lh: 1.27, maxW: o.w * 0.86 }), ap(o, 0.1, 0.9)))
    // 卡片里挨着图的编号 + 两行字：挂在格子上，不做元件（横屏：编号和标题一行，写在图下面）
    const ink = pcol(o, 'rowInk', '行标题字色', NAVY)
    const wd = wide(o)
    rowsOf(t('rows'), 3).forEach(([h, s], i) => {
      const q = cc(o, i)
      const k = ap(o, 0.4 + i * 0.12, 0.5)
      if (wd) {
        const x = q.x + r.d(25)
        const y = q.b + r.d(42)
        const mw = q.w - r.d(100)
        line(g, String(i + 1).padStart(2, '0'), x, y, { ...NUM(r.s(23), ink), align: 'left' }, k)
        line(g, h, x + r.d(42), y, HEI(r.s(22), ink, 700, { align: 'left', maxW: mw }), k)
        line(g, s, x + r.d(42), y + r.d(34), HEI(r.s(21), '#6B7280', 500, { align: 'left', maxW: mw }), k)
        return
      }
      const mw = Math.min(r.d(120), o.w - q.r - r.d(75))
      line(g, String(i + 1).padStart(2, '0'), q.r + r.d(25), q.cy - r.d(34), { ...NUM(r.s(23), ink), align: 'left' }, k)
      line(g, h, q.r + r.d(67), q.cy - r.d(9), HEI(r.s(22), ink, 700, { align: 'left', maxW: mw }), k)
      line(g, s, q.r + r.d(67), q.cy + r.d(25), HEI(r.s(21), '#6B7280', 500, { align: 'left', maxW: mw }), k)
    })
  }
})

// 11 生活不止眼前的苟且（486 × 702）：整屏静物（口播）+ 居中两行白色细字 + 一道短白线
pb({
  id: 'p14-quote-center',
  name: '诗和远方·居中金句',
  anim: 'fade',
  texts: [['t', '金句（两行）', '生活不止眼前的苟且\n还有诗和远方']],
  cells: [host()],
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 486, 702)
    scrim(o, 0, 0.45, 0.3 * shade(o))
    const [x, y] = [o.w / 2, r.y(135)]
    mod(o, 't', '金句 + 短线', () => {
      const ink = pcol(o, 'tInk', '字色', WHITE)
      const rows = t('t').split('\n').slice(0, 3)
      rows.forEach((s, i) => line(g, s, x, y + i * r.d(55), HEI(r.s(35), ink, 400, { ls: 0.06, shadow: 'rgba(0,0,0,0.25)', maxW: o.w * 0.88 }), ap(o, 0.2 + i * 0.25, 0.7)))
      withK(g, ap(o, 0.8, 0.4), () => {
        const c = g.c
        const ly = y + (rows.length - 1) * r.d(55) + r.d(57)
        c.beginPath()
        c.moveTo(x - r.d(34), ly)
        c.lineTo(x + r.d(34), ly)
        strokeIt(c, 'rgba(255,255,255,0.85)', Math.max(1, r.d(2)))
      })
    })
  }
})

// 12 今日穿搭分享（502 × 702）：浅灰底 + 黑体标题（微斜）；左边一张微斜竖图（主画面），右列四行白圆线稿单品图标 + 两行字；
// 右下手写 + 细线
pb({
  id: 'p14-outfit-icons',
  name: '今日穿搭·单品图标',
  anim: 'fade',
  texts: [
    ['t', '标题', '今日穿搭分享'],
    ['rows', '四行（标题 说明/…）', '外套 简约风衣/上衣 白色T恤/裤子 直筒牛仔裤/鞋子 小白鞋'],
    ['end', '右下手写', '简单也很有型']
  ],
  cells: [cell(9 / 502, 165 / 702, 260 / 502, 400 / 702, { rotate: -2 })],
  // 横屏：斜放的竖图按形状缩放会顶到标题，收小一圈、往下挪
  cellsWide: [cell(30 / 502, 230 / 702, 200 / 502, 330 / 702, { rotate: -2 })],
  defaults: { round: 0.05 },
  under: grad('#F3F3F3', '#EAEAEA'),
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 502, 702)
    // 方屏斜图按形状缩放会往上长、贴住标题：标题中线至少比图上沿高 60 参考像素（9:16 / 横屏不变）
    mod(o, 't', '标题', () => title(g, t('t'), r.x(39), Math.min(r.y(108), cc(o, 0).y - r.d(60)), HT(r.s(46), pcol(o, 'tInk', '字色', INK), { rot: -3, maxW: o.w * 0.86 }), ap(o, 0.1, 0.8)))
    const x0 = Math.max(r.x(319), cc(o, 0).r + r.d(50))
    mod(o, 'rows', '单品图标', () =>
      markRows(g, rowsOf(t('rows'), 5), x0, r.y(213), {
        gap: r.d(96),
        mark: 'iconDisc',
        r: r.s(26),
        col: WHITE,
        fg: INK,
        icons: ['coat', 'shirt', 'pants', 'shoe', 'bag'],
        iconR: r.s(16),
        lw: r.s(3.2),
        markLift: true,
        tx: r.s(50),
        head: HEI(r.s(20), pcol(o, 'rowsInk', '字色', INK), 700, { maxW: r.d(120) }),
        headDy: r.s(-12),
        sub: HEI(r.s(20), '#6B7280', 500, { maxW: r.d(120) }),
        subDy: r.s(17),
        from: 'right'
      }, ap(o, 0.4, 0.9))
    )
    // 方屏 / 横屏斜图相对变大，结语挪到图右边，不压图
    const e0: Pt = [o.h > o.w * 1.4 ? r.x(214) : Math.max(r.x(214), cc(o, 0).r + r.d(20)), r.b(608)]
    mod(o, 'end', '右下手写', () => {
      const b = title(g, t('end'), ...e0, HW(r.s(30), INK, { rot: -8, maxW: o.w * 0.5 }), ap(o, 0.9, 0.7))
      swash(g, b.x0 + r.d(5), b.y1 + r.d(10), b.x1 + r.d(10), b.y1 - r.d(22), INK, ap(o, 1.3, 0.4), r.s(4), 0.15)
    })
  }
})

// 13 好书推荐（516 × 666）：浅灰底 + 黑体标题 + 副标；左边一张竖图（主画面），右边三张淡白卡：编号 +《书名》+ 作者
pb({
  id: 'p14-book-list',
  name: '好书推荐·书单三行',
  anim: 'fade',
  texts: [
    ['t', '标题', '好书推荐'],
    ['sub', '副标题', '阅读  让生活更有力量'],
    ['rows', '三本（书名 作者/…）', '《活着》 余华/《人类简史》 赫拉利/《被讨厌的勇气》 岸见一郎']
  ],
  cells: [cell(35 / 516, 202 / 666, 210 / 516, 396 / 666)],
  // 横屏：图放大一些，右边三张书单卡一直铺到右边距（原来卡按单位宽、右边空出三成）
  cellsWide: [cell(0.068, 202 / 666, 0.49, 396 / 666)],
  defaults: { round: 0.05 },
  under: grad('#F3F3F2', '#E9E9E7'),
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 516, 666)
    const p0 = r.p(40, 108)
    mod(o, 't', '标题', () => title(g, t('t'), ...p0, HT(r.s(45), pcol(o, 'tInk', '字色', INK), { maxW: o.w * 0.86 }), ap(o, 0.1, 0.8)))
    mod(o, 'sub', '副标题', () => line(g, t('sub'), ...r.o(p0, 0, 45), HEI(r.s(25), '#4A4F5A', 500, { align: 'left', maxW: o.w * 0.86 }), ap(o, 0.4, 0.6)))
    const q = cc(o, 0)
    const x0 = Math.max(r.x(248), q.r + r.d(3))
    mod(o, 'rows', '书单', () => {
      const bg = rgba(pcol(o, 'rowsBg', '卡片颜色', WHITE), 0.65)
      const rows = rowsOf(t('rows'), 4)
      // 三张卡上下铺满图片的高（同 09）
      const gap = Math.max(r.d(130), (q.h + r.d(-6)) / Math.max(1, rows.length))
      const y0 = q.y + r.d(3) + gap / 2 - r.d(2.5)
      // 横屏卡宽 = 一直到右边距（和图左边距一样宽），书名的最大宽跟着放开
      const wd = wide(o)
      const cw = wd ? Math.max(r.d(252), o.w - q.x - x0) : Math.min(r.d(252), o.w - x0 - r.d(4))
      rows.forEach(([h, s], i) => {
        const k = ap(o, 0.4 + i * 0.12, 0.5)
        const y = y0 + i * gap
        const mw = wd ? cw - r.d(90) : Math.min(r.d(185), o.w - x0 - r.d(70))
        withK(g, k, () => card(g, x0, y - (gap - r.d(5)) / 2, cw, gap - r.d(5), r.s(12), bg, false))
        line(g, String(i + 1).padStart(2, '0'), x0 + r.d(20), y - r.d(24), { ...NUM(r.s(21), INK, 600), align: 'left' }, k)
        line(g, h, x0 + r.d(67), y - r.d(24), HEI(r.s(21), INK, 500, { align: 'left', maxW: mw }), k)
        if (s) line(g, `— ${s}`, x0 + r.d(70), y + r.d(9), HEI(r.s(19), '#8A8F99', 500, { align: 'left', maxW: mw }), k)
      })
    })
  }
})

// 14 坚持运动（476 × 666）：浅蓝底 + 两行黑体标题；三行左图 + 右淡白卡（线稿图标 + 两行字）
const IMG14 = [202, 335, 470]
pb({
  id: 'p14-fitness-rows',
  name: '坚持运动·图标三行',
  anim: 'slide',
  texts: [
    ['t', '标题', '坚持运动\n遇见更好的自己'],
    ['rows', '三行（标题 说明/…）', '跑步 释放压力/瑜伽 放松身心/力量训练 增强体能']
  ],
  cells: IMG14.map((y) => cell(46 / 476, y / 666, 218 / 476, 122 / 666)),
  // 横屏：三列（图在上，图标 + 两行字写在图下面那截淡白卡里）
  cellsWide: cols3(0.086, 0.914, 0.3, 0.7),
  defaults: { round: 0.07 },
  under: layered(grad('#EBF1F8', '#E1E9F3'), (o) => {
    const { g, k } = gUnder(o, 476, 666)
    const bg = rgba(pcol(o, 'cardBg', '卡片颜色', WHITE), 0.6)
    IMG14.forEach((_, i) => {
      const q = cc(o, i)
      if (wide(o)) card(g, q.x, q.b - 8 * k * g.u, q.w, (FOOT + 8) * k * g.u, 12 * k, bg, false)
      else card(g, q.r, q.y + 4 * k * g.u, Math.min(185 * k * g.u, o.w - q.r - 4 * k * g.u), q.h - 8 * k * g.u, 12 * k, bg, false)
    })
  }),
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 476, 666)
    const p0 = r.p(41, 97)
    mod(o, 't', '标题', () => title(g, t('t'), ...p0, HT(r.s(37), pcol(o, 'tInk', '字色', NAVY), { sizes: [r.s(37), r.s(38)], lh: 1.23, maxW: o.w * 0.86 }), ap(o, 0.1, 0.9)))
    // 卡片里挨着图的图标 + 两行字：挂在格子上，不做元件（横屏：写在图下面）
    const kinds: Ico[] = ['run', 'yoga', 'dumbbell']
    const ink = pcol(o, 'rowInk', '行标题字色', NAVY)
    const wd = wide(o)
    rowsOf(t('rows'), 3).forEach(([h, s], i) => {
      const q = cc(o, i)
      const k = ap(o, 0.4 + i * 0.12, 0.5)
      if (wd) {
        const x = q.x + r.d(36)
        const y = q.b + r.d(40)
        const mw = q.w - r.d(100)
        withK(g, k, () => ico(g, kinds[i], x, y, r.s(11), ink, r.s(2.4)))
        line(g, h, x + r.d(33), y, HEI(r.s(21), ink, 700, { align: 'left', maxW: mw }), k)
        line(g, s, x + r.d(33), y + r.d(34), HEI(r.s(20), '#6B7280', 500, { align: 'left', maxW: mw }), k)
        return
      }
      const mw = Math.min(r.d(105), o.w - q.r - r.d(105))
      withK(g, k, () => ico(g, kinds[i], q.r + r.d(65), q.cy - r.d(14), r.s(11), ink, r.s(2.4)))
      line(g, h, q.r + r.d(100), q.cy - r.d(14), HEI(r.s(21), ink, 700, { align: 'left', maxW: mw }), k)
      line(g, s, q.r + r.d(78), q.cy + r.d(20), HEI(r.s(20), '#6B7280', 500, { align: 'left', maxW: mw + r.d(22) }), k)
    })
  }
})

// 15 我的年度计划（486 × 666）：整屏口播垫底，一页白纸本子斜压在上面（右上露出画面）；本子上标题 + 四行方框勾 + 手写两行 + 笑脸 + 细线
pb({
  id: 'p14-plan-notebook',
  name: '年度计划·本子清单',
  anim: 'fade',
  texts: [
    ['t', '标题', '我的年度计划'],
    ['list', '计划（/分隔）', '旅行3个城市/阅读12本书/学会一项新技能/存下这一年收入'],
    ['end', '手写', '一步一步\n遇见更好的自己']
  ],
  cells: [host()],
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 486, 666)
    const kP = ap(o, 0, 0.5)
    mod(o, 'page', '本子纸页', () =>
      withK(g, kP, () => {
        const c = g.c
        const pts: Pt[] = [[-r.d(20), -r.d(20)], [r.x(393), -r.d(20)], [Math.min(o.w + r.d(10), r.x(393) + r.d(95)), r.y(560)], [r.x(420), o.h - r.d(40)], [-r.d(20), o.h - r.d(66)]]
        c.save()
        c.beginPath()
        pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
        c.closePath()
        softShadow(g, 0.22, 3, 0.8)
        fillIt(c, pcol(o, 'pageCol', '纸色', '#FBFBF9'))
        noShadow(c)
        c.restore()
      })
    )
    mod(o, 't', '标题', () => title(g, t('t'), ...r.p(38, 100), HT(r.s(39), pcol(o, 'tInk', '字色', INK), { weight: 600, maxW: r.x(360) }), ap(o, 0.2, 0.8)))
    mod(o, 'list', '计划清单', () =>
      markRows(g, listOf(t('list')).slice(0, 6).map((s) => [s, ''] as [string, string]), r.x(68), r.y(182), {
        gap: r.d(52.5),
        mark: 'box',
        r: r.s(11),
        col: INK,
        lw: r.s(3.6),
        tx: r.s(35),
        head: HEI(r.s(23), '#2A2F3A', 500, { maxW: r.x(330) }),
        from: 'none'
      }, ap(o, 0.4, 0.9))
    )
    const e0: Pt = [r.x(72), r.b(470)]
    mod(o, 'end', '手写 + 笑脸', () => {
      const b = title(g, t('end'), ...e0, HW(r.s(27), INK, { lh: 1.35, step: r.s(33), rot: -12, maxW: r.x(300) }), ap(o, 0.9, 0.8))
      dSmile(g, Math.min(b.x1 + r.d(30), r.x(400)), b.y0 + r.d(35), r.s(16), INK, ap(o, 1.3, 0.4))
      swash(g, ...r.o(e0, 43, 80), ...r.o(e0, 228, 45), INK, ap(o, 1.4, 0.4), r.s(4.5), 0.15)
    })
  }
})

// 16 感谢观看（502 × 666）：整屏海边晚霞（口播）+ 两行黑体标题 + 副标（顶上一层白雾托住）；四颗深蓝半透明圆按钮（白色实心图标）+ 白字
pb({
  id: 'p14-thanks-buttons',
  name: '感谢观看·圆形按钮',
  anim: 'fade',
  texts: [
    ['t', '标题', '感谢观看\n我们下期再见'],
    ['sub', '副标题', '喜欢的话  记得关注我'],
    ['btns', '按钮（/分隔）', '点赞/收藏/关注/分享']
  ],
  cells: [host()],
  over: (o, t, g0) => {
    const { g, r } = setup(o, g0, 502, 666)
    scrim(o, 0, 0.48, 0.55 * fog(o), '255,255,255')
    const p0 = r.p(39, 135)
    mod(o, 't', '标题', () => title(g, t('t'), ...p0, HT(r.s(46), pcol(o, 'tInk', '字色', INK), { sizes: [r.s(46), r.s(51)], lh: 1.33, maxW: o.w * 0.86 }), ap(o, 0.1, 0.9)))
    mod(o, 'sub', '副标题', () => line(g, t('sub'), ...r.o(p0, 0, 125), HEI(r.s(24), '#3A3F4B', 500, { align: 'left', maxW: o.w * 0.86 }), ap(o, 0.5, 0.6)))
    mod(o, 'btns', '互动按钮', () => {
      const btn = rgba(pcol(o, 'btnCol', '按钮颜色', '#243454'), 0.86)
      const items = listOf(t('btns')).slice(0, 5)
      const n = Math.max(1, items.length)
      const step = r.d(115)
      const y = r.y(470)
      items.forEach((s, i) => {
        const k = ap(o, 0.6 + i * 0.1, 0.45)
        const x = o.w / 2 + (i - (n - 1) / 2) * step
        withK(g, k, () => {
          const c = g.c
          c.beginPath()
          c.arc(x, y, r.d(32), 0, TAU)
          fillIt(c, btn)
          const kind = s.includes('赞') || s.includes('喜欢') ? 'heart' : s.includes('收藏') ? 'star' : s.includes('关注') ? 'plus' : s.includes('分享') || s.includes('转发') ? 'share' : s.includes('评论') ? 'chat' : 'heart'
          if (kind === 'plus') {
            c.beginPath()
            c.moveTo(x - r.d(13), y)
            c.lineTo(x + r.d(13), y)
            c.moveTo(x, y - r.d(13))
            c.lineTo(x, y + r.d(13))
            strokeIt(c, WHITE, r.d(4))
          } else solid(g, kind, x, y, r.s(14), WHITE, btn)
        })
        line(g, s, x, y + r.d(62), HEI(r.s(22), WHITE, 600, { shadow: SH, maxW: step * 0.95 }), k)
      })
    })
  }
})

