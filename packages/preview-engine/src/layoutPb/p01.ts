/**
 * 排版 · 生活方式社媒（「16格中文生活方式社媒模板拼贴」16 款）：两行毛笔标题（第二行错位）+ 笔刷下划线、
 * 角落手绘涂鸦、底部两行手写结语 + ♡。
 *
 * 尺寸按参考图量过（一格宽 = 100 单位）：标题 9–12、行内标题 4.4–5.3、说明 4.1–4.4、结语 5–7、涂鸦半径 4–6。
 * 方屏 / 横屏画面矮：列表按剩余高度收小（fitK），贴底的结语换位置（tall()）。
 *
 * 元件（mod）：标题（连同笔刷 / 回折 / 行尾的小心、笑脸）、清单、结语、独立的大涂鸦（太阳、纸飞机、皇冠、相机……）各一个；
 * 贴着图片格的白边、格子旁的说明字、垫在格子后面的卡片跟着「图片格」走，不做元件（08 / 13 的底卡按格子的位移 / 缩放跟着变换）。
 */
import { numParam } from '../motionParams'
import { cellKey } from '../splitRef'
import { rgba, rrSub } from '../stickerPack/kit'
import { type G, type Ico, type TitleOpt, FONT, INK, WHITE, YELLOW, dArrow, dBush, dCamera, dCrown, dFork, dHeart, dMoon, dPlane, dScale, dSmile, dSparkle, dSprig, dSun, dSwoop, fitSize, line, lines, pinMark, quote, sticky, swash, tape, textW, title, tornNote, tornPaper } from './els'
import { sub } from './elsArt'
import { card, checks, featureCard, numRows, schedule, socialBar } from './elsUi'
import { SH, Y, ap, bgGrad, bgPaper, bgSky, cc, cell, dimHole, gOf, grayRegion, holeCard, host, layered, listOf, lw, mod, P, pairsOf, pb, pcol, photoEdge, pnum, polyCell, scrim, tornPts, ts, wide, withK, wrapN, yb, type O } from './kit'

const NAVY = '#1E3A6E'

/** 竖长画面（9:16）；方屏 / 横屏时贴底的结语换位置、列表按剩余高度收小 */
const tall = (o: O): boolean => o.h > o.w * 1.4
/** 标题第一行中线（参考图标题整体斜 -9～-13°，右端翘得高；方屏 / 横屏至少留 20 单位，往上翘的右端不贴顶） */
const TY = (o: O): number => Math.max(Y(o, 0.142), 20 * gOf(o).u)
/** 一段内容（跨度 span 单位）塞进 [y0, y1] 像素区间要缩多少（0.6–1） */
const fitK = (g: G, y0: number, y1: number, span: number): number => (span <= 0 ? 1 : Math.max(0.6, Math.min(1, (y1 - y0) / (span * g.u))))
/** 标题块里的一点：锚点 (x,y) 按 rot 度旋转后的局部偏移 (dx,dy)（单位） */
const at = (g: G, x: number, y: number, rot: number, dx: number, dy: number): [number, number] => {
  const a = (rot * Math.PI) / 180
  return [x + (dx * Math.cos(a) - dy * Math.sin(a)) * g.u, y + (dx * Math.sin(a) + dy * Math.cos(a)) * g.u]
}
/** 左对齐标题块第 i 行（默认最后一行）右端在块里的局部坐标（单位，旋转前）；配合 at() 把涂鸦挂在行尾 */
const tail = (g: G, text: string, o: TitleOpt, i = -1): [number, number] => {
  const rows = text.split('\n')
  const j = i < 0 ? rows.length - 1 : Math.min(i, rows.length - 1)
  const lh = o.lh ?? 1.2
  let y = 0
  for (let q = 1; q <= j; q += 1) y += (((o.sizes?.[q] ?? o.size) + (o.sizes?.[q - 1] ?? o.size)) / 2) * lh
  const size = fitSize(g, rows[j], { ...o, size: o.sizes?.[j] ?? o.size })
  return [(o.step ?? 0) * j + textW(g, rows[j], { ...o, size }) / g.u, y]
}
/** 挂在标题块第 i 行行尾外 (dx, dy) 单位处的点（画面像素） */
const atTail = (g: G, x: number, y: number, text: string, o: TitleOpt, dx: number, dy = 0, i = -1): [number, number] => {
  const [tx, ty] = tail(g, text, o, i)
  return at(g, x, y, o.rot ?? 0, tx + dx, ty + dy)
}
/** title() 画在第 i 行（默认最后一行）下面那笔笔刷的两端（含 swashOff），画面像素 [x0, y0, x1, y1] */
const swEnds = (g: G, x: number, y: number, text: string, o: TitleOpt, i = -1): [number, number, number, number] => {
  const rows = text.split('\n')
  const j = i < 0 ? rows.length - 1 : Math.min(i, rows.length - 1)
  const [ex, ey] = tail(g, text, o, j)
  const size = fitSize(g, rows[j], { ...o, size: o.sizes?.[j] ?? o.size })
  const w = textW(g, rows[j], { ...o, size }) / g.u
  const [a, b, c, d] = o.swashOff ?? [0, 0, 0, 0]
  const rot = o.rot ?? 0
  return [...at(g, x, y, rot, ex - w - size * 0.1 + a, ey + size * 0.66 + b), ...at(g, x, y, rot, ex + size * 0.25 + c, ey + size * 0.42 + d)]
}
/** 笔刷收笔处往回折一笔（参考图笔刷尾巴上那个「＜」）：从 (x1,y1) 往回 len、往下 drop 单位 */
const zig = (g: G, x1: number, y1: number, rot: number, col: string, k: number, len = 12, drop = 2, w = 0.55): void => {
  swash(g, x1, y1, ...at(g, x1, y1, rot, -len, drop), col, k, w, 0.15)
}
/** 几股细线叠成的一笔（参考图 05 / 11 那种钢笔扫出来的白线，尾巴回折） */
const pen = (g: G, x0: number, y0: number, x1: number, y1: number, col: string, k: number, rot: number, w = 0.45): void => {
  const L = Math.hypot(x1 - x0, y1 - y0) || 1
  const nx = -(y1 - y0) / L
  const ny = (x1 - x0) / L
  const strands: Array<[number, number, number]> = [[0, 0, 1], [0.6, 0.07, 0.93], [-0.55, 0.14, 0.86]]
  strands.forEach(([d, s0, s1], i) => {
    const o = d * g.u
    const ax = x0 + (x1 - x0) * s0 + nx * o
    const ay = y0 + (y1 - y0) * s0 + ny * o
    const bx = x0 + (x1 - x0) * s1 + nx * o * 0.3
    const by = y0 + (y1 - y0) * s1 + ny * o * 0.3
    swash(g, ax, ay, bx, by, col, sub(k, i * 0.08, 1), w * (1 - i * 0.18), 0.4)
  })
  zig(g, x1, y1, rot, col, sub(k, 0.7, 1), 13, 2.4, w * 0.9)
}
/** 参考图的毛笔标题 / 手写结语笔画比默认细：默认那圈同色描边（bold）去掉大半 */
const BR = (size: number, color: string, x: Partial<TitleOpt> = {}): TitleOpt => ts.brush(size, color, { bold: 0.01, ...x })
/** 结语是细手写（参考图放大看笔画比楷体加粗细得多）：常规字重 + 一点点描边 */
const HW = (size: number, color: string, x: Partial<TitleOpt> = {}): TitleOpt => ts.kai(size, color, { weight: 500, bold: 0.016, ...x })
/** 笔刷收笔外再点一短横 + 一个点（参考图 10 结语下划线后面那串「— ·」） */
const dashDot = (g: G, x0: number, y0: number, x1: number, y1: number, col: string, k: number): void => {
  if (k <= 0) return
  const L = Math.hypot(x1 - x0, y1 - y0) || 1
  const ux = (x1 - x0) / L
  const uy = (y1 - y0) / L
  const p = (d: number): [number, number] => [x1 + ux * d * g.u, y1 + uy * d * g.u]
  withK(g, k, () => {
    const c = g.c
    c.beginPath()
    c.moveTo(...p(5))
    c.lineTo(...p(8.2))
    c.strokeStyle = col
    c.lineCap = 'round'
    c.lineWidth = Math.max(1, 0.4 * g.u)
    c.stroke()
    c.beginPath()
    c.arc(...p(12), 0.3 * g.u, 0, Math.PI * 2)
    c.fillStyle = col
    c.fill()
  })
}

/** 「画面压暗」：这一款所有压暗 / 托底渐层的浓度倍数（0 = 不压暗） */
const shade = (o: O): number => pnum(o, 'shade', '画面压暗', 1, 0, 2, 0.01)

/** 第 i 格在「图片格」里挪 / 缩放了多少（像素位移、缩放、默认位置的中心）；没动 → null */
function cellMove(o: O, i: number): { dx: number; dy: number; s: number; cx: number; cy: number } | null {
  const dx = numParam(o.p, cellKey(i, 'x'), 0) * o.w
  const dy = numParam(o.p, cellKey(i, 'y'), 0) * o.h
  const s = Math.max(0.05, numParam(o.p, cellKey(i, 's'), 1))
  if (!dx && !dy && Math.abs(s - 1) < 1e-6) return null
  const q = cc(o, i)
  return { dx, dy, s, cx: q.cx - dx, cy: q.cy - dy }
}

/** 默认画面里的一点 → 跟着第 i 格挪 / 缩放以后的位置（格子没动就原样返回） */
function onCell(o: O, i: number, p: [number, number]): [number, number] {
  const m = cellMove(o, i)
  return m ? [m.cx + m.dx + (p[0] - m.cx) * m.s, m.cy + m.dy + (p[1] - m.cy) * m.s] : p
}

/** 按默认画面的坐标画一块垫在第 i 格后面的东西（底卡）：格子挪 / 缩放了就整块跟着变换 */
function withCell(o: O, i: number, fn: () => void): void {
  const m = cellMove(o, i)
  if (!m) {
    fn()
    return
  }
  const c = o.c
  c.save()
  c.translate(m.cx + m.dx, m.cy + m.dy)
  c.scale(m.s, m.s)
  c.translate(-m.cx, -m.cy)
  fn()
  c.restore()
}

// 01 VLOG：整屏口播 + 右列五个白色日程胶囊（描边圆图标）+ 左下两张拍立得 + 右下手写结语
pb({
  id: 'p01-vlog-schedule',
  name: '我的日常·日程胶囊',
  anim: 'pop',
  a: YELLOW,
  texts: [
    ['t', '标题', '我的日常\n这样安排'],
    ['list', '日程（名称 时间/…）', '早起运动 7:00-8:00/工作学习 9:00-12:00/美食放松 13:00-15:00/阅读提升 16:00-18:00/自由时间 19:00-22:00'],
    ['end', '结语', '把生活过成\n自己喜欢的样子']
  ],
  // 右边那张在后面，左边那张压在上面（参考图的叠法）；白边上 / 左右 1.5 单位、下边 5.5～6 单位，直角
  cells: [
    host(),
    cell(0.315, 0.758, 0.205, 0.14, { rotate: 5, mat: 'polaroid', matPad: 0.073, matFoot: 4 }),
    cell(0.062, 0.732, 0.283, 0.181, { rotate: -2.3, mat: 'polaroid', matPad: 0.053, matFoot: 3.7 })
  ],
  defaults: { round: 0.012 },
  over: (o, t, g) => {
    const sh = shade(o)
    scrim(o, 0, 0.4, 0.55 * sh)
    // 底部压暗只给结语托底，两张拍立得挖出来保持原亮度（参考图相纸是纯白的）
    scrim(o, 1, 0.62, 0.55 * sh, '0,0,0', [1, 2])
    const tx = P(o, lw(o, 0.178, 0.08), 0)[0]
    const ty = TY(o)
    const box = mod(o, 't', '标题', () => {
      const ink = pcol(o, 'tInk', '字色', WHITE)
      // 白笔刷比默认低、起笔靠左；黄笔刷只压在白笔刷右边三分之一上，收笔回折一下
      const tT = BR(11.2, ink, { align: 'left', sizes: [11.2, 12], step: 13.5, rot: -10, shadow: SH, swash: ink, swashW: 1.4, swashOff: [-3.4, 3.2, -3.2, 4.8], maxW: o.w * 0.66 })
      const b = title(g, t('t'), tx, ty, tT, ap(o, 0.1, 1))
      swash(g, ...atTail(g, tx, ty, t('t'), tT, -20, 8.9), ...atTail(g, tx, ty, t('t'), tT, -1.1, 9.8), o.a, ap(o, 1, 0.3), 0.9, 0.2)
      zig(g, ...atTail(g, tx, ty, t('t'), tT, -1.1, 9.9), -10, o.a, ap(o, 1.25, 0.25), 11, 1.5, 0.5)
      dHeart(g, ...atTail(g, tx, ty, t('t'), tT, 11.7, -0.3, 0), 3.8, ink, ap(o, 0.8, 0.4), false, 'hand')
      const [sx, sy] = atTail(g, tx, ty, t('t'), tT, 7.5, 7.9)
      dSmile(g, Math.min(sx, o.w - 5.5 * g.u), sy, 4.3, ink, ap(o, 0.9, 0.4))
      return b
    })
    mod(o, 'list', '日程胶囊', () => {
      const ink = pcol(o, 'listInk', '字色', INK)
      const bg = rgba(pcol(o, 'listBg', '胶囊颜色', WHITE), 0.95)
      const timeInk = pcol(o, 'timeInk', '时间字色', '#6B7280')
      const gap = pnum(o, 'listGap', '行距', 16.9, 14, 22, 0.1)
      const icons: Ico[] = ['run', 'laptop', 'bowl', 'book', 'moon', 'heart']
      const rows = pairsOf(t('list'))
        .slice(0, 6)
        .map(([a, b], i) => [a, b, icons[i % icons.length]] as [string, string, Ico])
      const y0 = Math.max(Y(o, 0.37), box.y1 + 9 * g.u)
      const s = fitK(g, y0, tall(o) ? yb(o, g, 36) : o.h - 10 * g.u, (rows.length - 1) * gap)
      schedule(g, rows, P(o, lw(o, 0.58, 0.66), 0)[0], y0, 38 * s, { size: 4.4 * s, color: ink, weight: 500, h: 3.25, iconR: 3.5 * s, ring: ink, gap: gap * s, radius: 2.2, bg, timeInk }, ap(o, 0.5, 1))
    })
    mod(o, 'end', '结语', () => {
      const ink = pcol(o, 'endInk', '字色', WHITE)
      const [ex, ey] = tall(o) ? [P(o, 0.565, 0)[0], yb(o, g, 17)] : [P(o, 0.07, 0)[0], Y(o, 0.6)]
      const eT = HW(4.7, ink, { align: 'left', sizes: [4.7, 4.3], rot: -8, lh: 1.35, step: 2.8, shadow: SH, swash: ink, swashW: 0.45, maxW: 36 * g.u })
      title(g, t('end'), ex, ey, eT, ap(o, 1, 0.6))
      const [hx, hy] = atTail(g, ex, ey, t('end'), eT, 2.6, -0.4)
      dHeart(g, Math.min(hx, o.w - 3 * g.u), hy, 2.3, ink, ap(o, 1.4, 0.3), false, 'hand')
    })
  }
})

// 02 TRAVEL：浅蓝天空 + 三行（左图右字，半透明白卡）+ 纸飞机 + 📍下一站
const ROWS2 = [0.33, 0.515, 0.7]
pb({
  id: 'p01-travel-rows',
  name: '去旅行·三行图文',
  anim: 'slide',
  a: YELLOW,
  b: NAVY,
  texts: [
    ['t', '标题', '去旅行\n是为了遇见更好的自己'],
    ['rows', '三行（标题 说明/…）', '看山 看更大的世界/看海 看更广阔的心/看日落 看更温柔的自己'],
    ['end', '结语', '下一站，去哪里？']
  ],
  cells: ROWS2.map((y) => cell(0.05, y, 0.5, 0.165)),
  // 横屏：整行宽的图会被压成扁条 → 图文行收窄、挪到右半边（标题和结语留在左边）
  cellsWide: ROWS2.map((y) => cell(0.58, y, 0.16, 0.165)),
  under: layered(
    (o) => bgSky(pcol(o, 'skyTop', '天空上方', '#86BDEE'), pcol(o, 'skyBot', '天空下方', '#DDEEFB'))(o),
    (o) => {
      const g = gOf(o)
      // 每行图文后面那张半透明白卡跟着图片格走（按格子量）
      const bg = rgba(pcol(o, 'cardBg', '卡片颜色', WHITE), 0.42)
      ROWS2.forEach((_, i) => {
        const q = cc(o, i)
        const x0 = q.x - 1 * g.u
        const x1 = Math.min(o.w * 0.955, q.r + 55.5 * g.u)
        card(g, x0, q.y - o.h * 0.009, x1 - x0, q.h + o.h * 0.018, 2.4, bg, false)
      })
    }
  ),
  over: (o, t, g) => {
    const tx = P(o, 0.06, 0)[0]
    const ty = TY(o)
    // 第二行比第一行低一大截、字也大一点；笔刷粗、比默认低 4 单位
    const box = mod(o, 't', '标题', () =>
      title(g, t('t'), tx, ty, BR(10.9, o.b, { align: 'left', sizes: [10.9, 7.1], step: 5.5, lh: tall(o) ? 1.4 : 1.1, rot: -11, swash: o.a, swashW: 2, swashOff: [1.4, 4, -1.9, 3.8], maxW: o.w * 0.86 }), ap(o, 0.1, 1))
    )
    mod(o, 'plane', '纸飞机', () => dPlane(g, Math.min(box.x1 + 4.5 * g.u, o.w - 7 * g.u), Math.max(box.y0, 8 * g.u), 5.5, o.b, ap(o, 0.6, 0.8), -20, 9))
    photoEdge(o, g, [0, 1, 2], 0.5, WHITE, ap(o, 0.3, 0.4))
    // 图右边的两行字挂在格子上（跟着图片格走）
    const subInk = rgba(pcol(o, 'rowSub', '说明字色', '#1E3A6E'), 0.85)
    pairsOf(t('rows'))
      .slice(0, 3)
      .forEach(([h, s], i) => {
        const q = cc(o, i)
        const k = ap(o, 0.4 + i * 0.15, 0.5)
        const x = q.r + 5.5 * g.u
        const mw = o.w * 0.94 - x
        line(g, h, x, q.cy - 4.4 * g.u, ts.hei(5.4, o.b, { weight: 500, align: 'left', maxW: mw }), k)
        line(g, s, x, q.cy + 3 * g.u, ts.body(4.5, subInk, { weight: 400, align: 'left', maxW: mw }), k)
      })
    mod(o, 'end', '结语（定位）', () => {
      const px = P(o, 0.12, 0)[0]
      const py = yb(o, g, 10)
      pinMark(g, px, py, 2.7, o.b, ap(o, 1, 0.4))
      const w = line(g, t('end'), px + 5.4 * g.u, py, HW(4.6, o.b, { align: 'left', weight: 500 }), ap(o, 1, 0.5))
      // 句尾一笔「Z 折」手写线：比字低一点起笔、扫到右上（右边放不下就收短）
      const sx = px + 5.4 * g.u + w + 2 * g.u
      const sw = Math.min(18.7, (o.w - 3 * g.u - sx) / g.u)
      if (sw > 6) dSwoop(g, sx, py + 1.3 * g.u, sw, o.b, ap(o, 1.3, 0.5), 0.42)
    })
  }
})

// 03 FOOD：深色底 + 三行（左图白边 + 右米白卡）+ 黄太阳 + 叉子涂鸦
const ROWS3 = [0.32, 0.5, 0.68]
pb({
  id: 'p01-food-cards',
  name: '一餐一饭·三餐卡片',
  anim: 'slide',
  a: YELLOW,
  texts: [
    ['t', '标题', '一餐一饭\n都是生活的热爱'],
    ['rows', '三行（标题 说明/…）', '早餐 开启元气一天/午餐 补充能量/晚餐 享受美味时光'],
    ['end', '结语', '好好吃饭\n就是好好生活']
  ],
  cells: ROWS3.map((y) => cell(0.06, y, 0.5, 0.15)),
  cellsWide: ROWS3.map((y) => cell(0.6, y, 0.158, 0.15)),
  under: (o) => bgGrad(pcol(o, 'bgTop', '底色（上）', '#2A2522'), pcol(o, 'bgBot', '底色（下）', '#121110'))(o),
  over: (o, t, g) => {
    const tx = P(o, 0.12, 0)[0]
    // 参考图这张标题比别的高 3 单位；笔刷粗、低、比字长，尾巴回折
    const ty = Math.max(TY(o) - 3 * g.u, 20 * g.u)
    const box = mod(o, 't', '标题', () => {
      const tT = BR(10, pcol(o, 'tInk', '字色', WHITE), { align: 'left', sizes: [10, 8.2], step: 5.4, lh: 1.25, rot: -9, shadow: SH, swash: o.a, swashW: 2, swashOff: [-0.8, 4.9, 1.2, 5.3], maxW: o.w * 0.82 })
      const b = title(g, t('t'), tx, ty, tT, ap(o, 0.1, 1))
      const sw = swEnds(g, tx, ty, t('t'), tT)
      zig(g, sw[2], sw[3], -9, o.a, ap(o, 1.05, 0.25), 13, 2.4, 0.8)
      return b
    })
    mod(o, 'sun', '太阳', () => dSun(g, Math.min(box.x1 + 9 * g.u, o.w - 8 * g.u), box.y0 + 8.5 * g.u, 6.5, o.a, ap(o, 0.8, 0.5)))
    // 米白卡接在图右边，竖屏到 94%，横屏（图挪到右半边）卡宽和竖屏一样；卡片 / 白边 / 两行字挂在格子上（跟着图片格走）
    const x1 = Math.min(P(o, 0.94, 0)[0], cc(o, 0).r + 38 * g.u)
    const paper = pcol(o, 'cardBg', '卡片颜色', '#F7F4EE')
    const head = pcol(o, 'rowInk', '卡片标题字色', INK)
    const subInk = pcol(o, 'rowSub', '卡片说明字色', '#5A5F6B')
    pairsOf(t('rows'))
      .slice(0, 3)
      .forEach(([h, s], i) => {
        const q = cc(o, i)
        const k = ap(o, 0.35 + i * 0.15, 0.5)
        photoEdge(o, g, [i], 0.9, paper, k)
        withK(g, k, () => card(g, q.r, q.y - 0.45 * g.u, x1 - q.r, q.h + 0.9 * g.u, 1.4, paper))
        const x0 = q.r + 5 * g.u
        const mw = x1 - x0 - 2 * g.u
        line(g, h, x0, q.cy - 3.6 * g.u, ts.hei(5.3, head, { weight: 700, align: 'left', maxW: mw }), k)
        line(g, s, x0, q.cy + 3.6 * g.u, ts.body(4.4, subInk, { weight: 400, align: 'left', maxW: mw }), k)
      })
    // 参考图是一把单独的空心线稿叉子（向右斜），顶端和结语首行齐平；结语比别的平（约 -7°），下划线从第二行第一个字后面起笔
    const fx = P(o, 0.235, 0)[0]
    const fy = yb(o, g, 11)
    mod(o, 'fork', '叉子', () => dFork(g, fx, fy, 6.8, WHITE, ap(o, 1, 0.4), 'outline'))
    mod(o, 'end', '结语', () => {
      const ink = pcol(o, 'endInk', '字色', WHITE)
      const ex = fx + 9 * g.u
      const ey = fy - 2.2 * g.u
      const eT = HW(5.1, ink, { align: 'left', lh: 1.05, step: 8.2, rot: -7, shadow: SH, swash: ink, swashW: 0.45, swashOff: [4, -0.3, 1.2, 0.3] })
      title(g, t('end'), ex, ey, eT, ap(o, 1, 0.6))
      dHeart(g, ...atTail(g, ex, ey, t('end'), eT, 4.2, -1.2), 3.1, ink, ap(o, 1.4, 0.3), false, 'hand')
    })
  }
})

// 04 WORK：上大半是画面（下沿淡出到纸面）+ 深色标题 + 左下白撕纸方框勾清单 + 右下撕纸结语 + 笑脸
pb({
  id: 'p01-work-checks',
  name: '工作仪式感·打勾清单',
  a: YELLOW,
  texts: [
    ['t', '标题', '工作也可以\n很有仪式感'],
    ['list', '清单（要点 说明/…）', '整理清单 明确目标/专注当下 提升效率/适当休息 保持状态'],
    ['end', '结语', '认真工作\n也要开心呀']
  ],
  cells: [cell(0, 0, 1, 0.76, { anim: 'none', fade: 'bottom' })],
  under: (o) => bgPaper(pcol(o, 'paper', '纸色', '#F1ECE4'), 'rgba(110,90,60,0.05)')(o),
  over: (o, t, g) => {
    scrim(o, 0, 0.34, 0.75 * shade(o), '250,247,242')
    const tx = P(o, 0.12, 0)[0]
    const ty = TY(o)
    const box = mod(o, 't', '标题', () => {
      const tT = BR(10.2, pcol(o, 'tInk', '字色', INK), { align: 'left', sizes: [10.2, 9.6], step: 6.6, lh: 1.2, rot: -15, swash: o.a, swashW: 1.9, swashOff: [-2.7, 4.4, 1.5, 5.9], maxW: o.w * 0.8 })
      const b = title(g, t('t'), tx, ty, tT, ap(o, 0.1, 1))
      const sw = swEnds(g, tx, ty, t('t'), tT)
      zig(g, sw[2], sw[3], -15, o.a, ap(o, 1.05, 0.25), 12, 2.2, 0.8)
      return b
    })
    // 左下：白撕纸 + 两行式方框勾（要点 / 说明一样大）
    mod(o, 'list', '打勾清单', () => {
      const ink = pcol(o, 'listInk', '字色', INK)
      const paper = pcol(o, 'listBg', '纸条颜色', '#FFFFFF')
      const rows = pairsOf(t('list')).slice(0, 4)
      const n = Math.max(1, rows.length)
      const need = 23 + (n - 1) * 16.3
      const py1 = o.h - 12 * g.u
      const s = fitK(g, box.y1 + 6 * g.u, py1, need)
      const px0 = P(o, 0.04, 0)[0]
      const pw = 43 * s * g.u
      const ph = need * s * g.u
      withK(g, ap(o, 0.4, 0.5), () => tornPaper(g, px0 + pw / 2, py1 - ph / 2, pw, ph, paper, 4, -1.5))
      checks(g, rows.map((r) => r[0]), px0 + 8.5 * s * g.u, py1 - ph + 12 * s * g.u, { size: 4.6 * s, color: ink, weight: 500, mark: 'box', tick: ink, gap: 16.3 / 4.6, subs: rows.map((r) => r[1]), subInk: '#3A3F4B', subK: 1, subWt: 400 }, ap(o, 0.5, 0.9))
    })
    // 右下：浅灰撕纸垫底的结语（第二行下面一道细墨线）
    mod(o, 'end', '结语', () => {
      const ink = pcol(o, 'endInk', '字色', INK)
      const paper = pcol(o, 'endBg', '纸条颜色', '#F4F2EE')
      withK(g, ap(o, 0.8, 0.5), () => tornPaper(g, o.w - 25 * g.u, o.h - 14 * g.u, 54 * g.u, 32 * g.u, paper, 7, -2))
      const ex = o.w - 50 * g.u
      const ey = yb(o, g, 19.5)
      const eT = HW(6.5, ink, { align: 'left', lh: 1.2, step: 0.8, rot: -12, swash: ink, swashW: 0.4 })
      title(g, t('end'), ex, ey, eT, ap(o, 1, 0.6))
      const [sx, sy] = atTail(g, ex, ey, t('end'), eT, 5.5, -1.5)
      dSmile(g, Math.min(sx, o.w - 4.5 * g.u), sy, 3.8, ink, ap(o, 1.3, 0.4))
    })
  }
})

// 05 CITY：整屏夜景 + 右列三张小图（白卡挖洞，图左字右）+ 左下两行结语 + 月亮
const SIDE5 = [0.33, 0.48, 0.63]
pb({
  id: 'p01-city-side',
  name: '城市夜晚·图文侧栏',
  anim: 'slide',
  texts: [
    ['t', '标题', '城市的夜晚\n也有温柔'],
    ['rows', '侧栏（/分隔）', '霓虹灯下的街道/路边的咖啡店/晚风吹过的街角'],
    ['end', '结语', '生活不只有白天\n还有浪漫的夜晚']
  ],
  cells: [host(), ...SIDE5.map((y) => cell(0.497, y, 0.225, 0.122))],
  over: (o, t, g) => {
    const sh = shade(o)
    scrim(o, 0, 0.38, 0.5 * sh)
    scrim(o, 1, 0.66, 0.6 * sh)
    const tx = P(o, 0.066, 0)[0]
    const ty = TY(o) + 1.3 * g.u
    mod(o, 't', '标题', () => {
      const ink = pcol(o, 'tInk', '字色', WHITE)
      // 参考图这笔是几股细白线：起笔在第二行左边外、比默认低 5 单位，一直扫到字尾外 8 单位
      const tT = BR(11.2, ink, { align: 'left', sizes: [11.2, 11], step: 12.2, lh: 1.12, rot: -12, shadow: SH, swashOff: [-6.7, 5.2, 3.7, 2.8], maxW: o.w * 0.84 })
      title(g, t('t'), tx, ty, tT, ap(o, 0.1, 1))
      const [p0x, p0y, p1x, p1y] = swEnds(g, tx, ty, t('t'), tT)
      pen(g, p0x, p0y, p1x, p1y, ink, ap(o, 0.95, 0.45), -12, 0.55)
    })
    // 侧栏白卡 + 字挂在三张小图上（跟着图片格走）
    const sideBg = rgba(pcol(o, 'sideBg', '侧栏卡片颜色', WHITE), 0.95)
    const sideInk = pcol(o, 'sideInk', '侧栏字色', '#2A2F3A')
    listOf(t('rows'))
      .slice(0, 3)
      .forEach((s, i) => {
        const q = cc(o, i + 1)
        const k = ap(o, 0.4 + i * 0.15, 0.5)
        const pad = 0.9 * g.u
        // 右边留 4.5 单位（参考图侧栏不贴边）
        const x1 = Math.min(q.r + 23.3 * g.u, o.w - 4.5 * g.u)
        holeCard(o, g, q.x - pad, q.y - pad, x1 - q.x + pad, q.h + pad * 2, 1.4, sideBg, [i + 1], k)
        lines(g, wrapN(s, 4), q.r + 2.6 * g.u, q.cy - 2.6 * g.u, { size: 3.8, color: sideInk, weight: 500, align: 'left', lh: 1.32, maxW: x1 - q.r - 3.6 * g.u }, k)
      })
    const ex = P(o, 0.09, 0)[0]
    const ey = yb(o, g, 22)
    const eT = HW(5, WHITE, { align: 'left', sizes: [5, 5.3], lh: 1.25, step: 6.4, rot: -9, shadow: SH, swash: WHITE, swashW: 0.4 })
    mod(o, 'end', '结语', () => {
      const ink = pcol(o, 'endInk', '字色', WHITE)
      title(g, t('end'), ex, ey, { ...eT, color: ink, swash: ink }, ap(o, 1, 0.6))
    })
    mod(o, 'moon', '月亮', () => {
      const [mx, my] = atTail(g, ex, ey, t('end'), eT, 7, -4.5)
      dMoon(g, Math.min(mx, o.w - 6 * g.u), my, 4.6, pcol(o, 'moonCol', '颜色', WHITE), ap(o, 1.3, 0.4), false)
    })
  }
})

// 06 TIPS：米纸 + 左竖人像（白卡边微斜）+ 右列 01–05 编号白卡 + 皇冠
pb({
  id: 'p01-tips-numbered',
  name: '提升气质·编号清单',
  anim: 'fadeup',
  a: '#F5B700',
  texts: [
    ['t', '标题（*黄字*）', '提升气质的\n*5*个小习惯'],
    ['list', '要点（标题 说明/…）', '规律作息 保持好状态/运动健身 增强体能/健康饮食 从内而外/多读书 丰富自己/保持微笑 好运常在'],
    ['end', '结语', '更好的自己\n从现在开始']
  ],
  cells: [cell(0.025, 0.335, 0.475, 0.465, { rotate: -2, mat: 'card' })],
  under: (o) => bgPaper(pcol(o, 'paper', '纸色', '#EFE9E1'), 'rgba(110,90,60,0.05)')(o),
  over: (o, t, g) => {
    const tx = P(o, 0.082, 0)[0]
    const ty = TY(o)
    const box = mod(o, 't', '标题', () => {
      // 第二行字比第一行大、「5」再大一圈；笔刷扫到字尾外 7 单位、收笔回折，第一行「气质的」下面还有一小笔
      const tT = BR(9.6, pcol(o, 'tInk', '字色', INK), { align: 'left', sizes: [9.6, 10.5], step: 13.8, lh: 1.25, rot: -11.5, accent: o.a, hiK: 1.35, swash: o.a, swashW: 1.4, swashOff: [0.5, 1, 7.2, 1], maxW: o.w * 0.8 })
      const b = title(g, t('t'), tx, ty, tT, ap(o, 0.1, 1))
      const sw = swEnds(g, tx, ty, t('t'), tT)
      zig(g, sw[2], sw[3], -11.5, o.a, ap(o, 1.05, 0.25), 9, 1.6, 0.6)
      swash(g, ...at(g, tx, ty, -11.5, 24, 4.8), ...at(g, tx, ty, -11.5, 46, 4.8), o.a, ap(o, 0.85, 0.3), 1.1, 0.2)
      return b
    })
    // 参考图是竖高的手绘皇冠：尖上带圆点、里面淡黄
    mod(o, 'crown', '皇冠', () => dCrown(g, Math.min(box.x1 + 7 * g.u, o.w - 6 * g.u), box.y0 + 4 * g.u, 4.3, INK, ap(o, 0.8, 0.4), false, 'rgba(255,226,130,0.6)'))
    mod(o, 'list', '编号清单', () => {
      const ink = pcol(o, 'listInk', '字色', INK)
      const numBg = pcol(o, 'numBg', '编号底色', INK)
      const cardBg = pcol(o, 'cardBg', '卡片颜色', WHITE)
      const rows = pairsOf(t('list')).slice(0, 6)
      const y0 = Math.max(Y(o, 0.335), box.y1 + 10 * g.u)
      const s = fitK(g, y0, o.h - 12 * g.u, (rows.length - 1) * 17.7)
      numRows(g, rows, P(o, lw(o, 0.569, 0.6), 0)[0], y0, { size: 4.4 * s, color: ink, weight: 500, subInk: '#6B7280', subWt: 400, numBg, gap: 17.7 * s, card: 43 * s, cardH: 16 * s, cardPad: 3.9 * s, cardBg, subK: 0.93, lineGap: 5.9 * s }, ap(o, 0.4, 1))
    })
    mod(o, 'end', '结语', () => {
      const ink = pcol(o, 'endInk', '字色', INK)
      const ex = P(o, lw(o, 0.082, 0.4), 0)[0]
      const ey = yb(o, g, tall(o) ? 27 : 15)
      // 下划线离第二行远（低 3 单位）、收在最后一字前面；行尾是带拖尾的手绘心「♡∠」
      const eT = HW(5.2, ink, { align: 'left', sizes: [5.2, 5.4], lh: 1.45, step: 2.2, rot: -13, swash: ink, swashW: 0.45, swashOff: [0.4, 3, -6.5, 3.5] })
      title(g, t('end'), ex, ey, eT, ap(o, 1, 0.6))
      dHeart(g, ...atTail(g, ex, ey, t('end'), eT, 5, -1.5), 3.3, ink, ap(o, 1.4, 0.3), false, 'tail')
    })
  }
})

// 07 LIFE：米纸 + 2×2 拍立得拼贴（花 / 猫 / 日落 + 左边一张小图）+ 左下白撕纸手写勾清单 + 牛皮纸小卡 + 绿植 + 相机
pb({
  id: 'p01-life-polaroids',
  name: '记录小美好·拍立得拼贴',
  anim: 'drop',
  a: YELLOW,
  texts: [
    ['t', '标题', '记录生活的\n小美好'],
    ['list', '清单（/分隔）', '一束花/一只猫/一杯咖啡/一个晴天'],
    ['end', '结语', '这些小确幸\n让平凡的日子发光']
  ],
  cells: [
    cell(0.1, 0.335, 0.41, 0.225, { rotate: -2, mat: 'polaroid' }),
    cell(0.47, 0.32, 0.38, 0.215, { rotate: 3, mat: 'polaroid' }),
    cell(0.52, 0.545, 0.39, 0.19, { rotate: 3, mat: 'polaroid' }),
    cell(0.05, 0.49, 0.205, 0.12, { rotate: -6, mat: 'polaroid' })
  ],
  // 横屏：斜放的格子按中心比例落位、形状按参考框量，竖版的四张会被拉开成左右两团 →
  // 按竖版的相对位置（×0.75）收成一簇放到右半边；手写清单改放在标题和结语中间
  cellsWide: [
    cell(0.355, 0.3425, 0.41, 0.225, { rotate: -2, mat: 'polaroid' }),
    cell(0.52, 0.3215, 0.38, 0.215, { rotate: 3, mat: 'polaroid' }),
    cell(0.538, 0.617, 0.39, 0.19, { rotate: 3, mat: 'polaroid' }),
    cell(0.3935, 0.532, 0.205, 0.12, { rotate: -6, mat: 'polaroid' })
  ],
  under: (o) => bgPaper(pcol(o, 'paper', '纸色', '#F2EDE4'), 'rgba(110,90,60,0.06)')(o),
  over: (o, t, g) => {
    const tx = P(o, 0.082, 0)[0]
    // 第二行「小美好」比第一行大四成；笔刷细、从「小」后面才起笔，扫到「好」外 4 单位
    const box = mod(o, 't', '标题', () =>
      title(g, t('t'), tx, TY(o), BR(10.2, pcol(o, 'tInk', '字色', INK), { align: 'left', sizes: [10.2, 14], step: 17.6, lh: 1.08, rot: -13, swash: o.a, swashW: 0.9, swashOff: [13, 3.3, -0.5, 4] }), ap(o, 0.1, 1))
    )
    mod(o, 'camera', '相机', () => dCamera(g, Math.min(box.x1 + 11.5 * g.u, o.w - 8 * g.u), box.y0 + 10 * g.u, 5.5, INK, ap(o, 0.8, 0.4)))
    const leaf = pcol(o, 'leafCol', '绿叶颜色', '#5E8C4A')
    mod(o, 'leaf1', '左上绿叶', () => dSprig(g, ...P(o, 0.05, 0.31), 6, leaf, ap(o, 0.5, 0.6), -20))
    mod(o, 'leaf2', '右侧绿叶', () => dSprig(g, ...P(o, 0.92, 0.45), 6, leaf, ap(o, 0.7, 0.6), 160))
    // 左下白撕纸手写勾清单：接在左边小图下面，放不下就按剩余高度收小
    const eyU = tall(o) ? 19 : 13
    mod(o, 'list', '手写清单', () => {
      const ink = pcol(o, 'listInk', '字色', INK)
      const paper = pcol(o, 'listBg', '纸条颜色', '#FFFFFF')
      const items = listOf(t('list')).slice(0, 5)
      const n = Math.max(1, items.length)
      const need = 17 + (n - 1) * 6.9
      const nTop = wide(o) ? Math.max(box.y1 + 6 * g.u, (box.y1 + yb(o, g, eyU + 6) - need * g.u) / 2) : cc(o, 3).b - 2 * g.u
      const s = fitK(g, nTop, o.h - (eyU + 5.5) * g.u, need)
      const nx = P(o, lw(o, 0.025, 0.06), 0)[0]
      // 参考图里这张手写清单整体是斜的（字斜 -7°，纸斜 -4°）
      const pcx = nx + 22 * s * g.u
      const pcy = nTop + (need * s * g.u) / 2
      o.c.save()
      o.c.translate(pcx, pcy)
      o.c.rotate((-7 * Math.PI) / 180)
      o.c.translate(-pcx, -pcy)
      withK(g, ap(o, 0.5, 0.5), () => tornPaper(g, pcx, pcy, 44 * s * g.u, need * s * g.u, paper, 6, 3))
      checks(g, items, nx + 7.5 * s * g.u, nTop + 10 * s * g.u, { size: 4.5 * s, family: FONT.kai, color: ink, weight: 700, tick: ink, gap: 6.9 / 4.5 }, ap(o, 0.6, 1))
      o.c.restore()
    })
    // 右下牛皮纸小卡 + 一枝叶子 + 一截胶带：贴在第 3 张图下沿（跟着图片格走）
    const kq = cc(o, 2)
    withK(g, ap(o, 0.8, 0.5), () => tornPaper(g, kq.cx + 9 * g.u, kq.b + 9 * g.u, 29 * g.u, 22 * g.u, '#E8DCC4', 9, 4))
    dSprig(g, kq.cx + 6 * g.u, kq.b + 15 * g.u, 5, leaf, ap(o, 1, 0.6), -55)
    tape(g, kq.x - 3 * g.u, kq.b + 3 * g.u, 15, -6, 'rgba(222,200,160,0.85)', ap(o, 0.9, 0.3))
    mod(o, 'end', '结语', () => {
      const ink = pcol(o, 'endInk', '字色', INK)
      const ex = P(o, 0.163, 0)[0]
      const ey = yb(o, g, eyU)
      const eT = HW(5.5, ink, { align: 'left', sizes: [5.5, 4.7], lh: 1.27, step: 8.2, rot: -13, swash: ink, swashW: 0.4 })
      title(g, t('end'), ex, ey, eT, ap(o, 1, 0.6))
      dHeart(g, ...atTail(g, ex, ey, t('end'), eT, 4.2, -0.6), 3.2, ink, ap(o, 1.4, 0.3), false, 'tail')
    })
  }
})

// 08 THINK：藏青 + 左右两张深色卡（卡头「A 选择安稳」+ 图 + 三个圆点要点）+ 黄箭头
const AB_Y = 0.32
const AB_H = 0.5
pb({
  id: 'p01-ab-choice',
  name: '不一样的选择·AB卡',
  anim: 'reveal',
  a: YELLOW,
  texts: [
    ['t', '标题', '不一样的选择\n不同的人生'],
    ['l', 'A 卡标题', 'A  选择安稳'],
    ['lp', 'A 要点（/分隔）', '稳定的生活/可预见的未来/减少焦虑'],
    ['r', 'B 卡标题', 'B  选择挑战'],
    ['rp', 'B 要点（/分隔）', '更多的可能/更大的成长/更好的自己'],
    ['end', '结语', '人生没有标准答案\n只有适合自己的选择']
  ],
  cells: [cell(0.046, AB_Y + 0.075, 0.429, 0.23), cell(0.521, AB_Y + 0.075, 0.434, 0.23)],
  under: layered(
    (o) => bgGrad(pcol(o, 'bgTop', '底色（上）', '#2A3A5E'), pcol(o, 'bgBot', '底色（下）', '#141D33'))(o),
    (o) => {
      const g = gOf(o)
      const bg = pcol(o, 'cardBg', '卡片颜色', '#1B2742')
      const edge = pcol(o, 'cardEdge', '卡边颜色', WHITE)
        // 两张深色卡垫在图片格后面：格子挪 / 缩放了整张卡跟着变换（卡头 / 要点也按卡的位置排）
        ; ([[0.04, 0.441], [0.515, 0.446]] as const).forEach(([fx, fw], i) =>
          withCell(o, i, () => {
            const [x, y] = P(o, fx, AB_Y)
            const W = o.w * fw
            const H = o.h * AB_H
            card(g, x, y, W, H, 1.4, bg, true)
            // 参考图卡边是白色手绘线描了两遍：一道粗白线 + 一道略歪、略往外的细线
            o.c.save()
            o.c.beginPath()
            rrSub(o.c, x, y, W, H, 1.4 * g.u)
            o.c.strokeStyle = rgba(edge, 0.92)
            o.c.lineWidth = Math.max(1, 0.38 * g.u)
            o.c.stroke()
            o.c.translate(x + W / 2, y + H / 2)
            o.c.rotate(0.006)
            o.c.beginPath()
            rrSub(o.c, -W / 2 + 0.45 * g.u, -H / 2 - 0.45 * g.u, W - 0.1 * g.u, H + 0.35 * g.u, 1.7 * g.u)
            o.c.strokeStyle = rgba(edge, 0.6)
            o.c.lineWidth = Math.max(1, 0.18 * g.u)
            o.c.stroke()
            o.c.restore()
          })
        )
    }
  ),
  over: (o, t, g) => {
    const tx = P(o, 0.112, 0)[0]
    const ty = TY(o)
    mod(o, 't', '标题', () => {
      // 长笔刷只垫在第二行右半「的人生」下面、离字远一点，收笔回折；左下另有一小笔
      const tT = BR(8.3, WHITE, { align: 'left', sizes: [8.3, 9.8], step: 18.3, lh: 1.02, rot: -12, shadow: SH, swash: o.a, swashW: 1.8, swashOff: [19.8, 5.1, -3.3, 6], maxW: o.w * 0.86 })
      title(g, t('t'), tx, ty, tT, ap(o, 0.1, 1))
      const sw = swEnds(g, tx, ty, t('t'), tT)
      zig(g, sw[2], sw[3], -12, o.a, ap(o, 1.05, 0.25), 11, 2, 0.7)
      swash(g, ...at(g, tx, ty, -12, -1, 10.5), ...at(g, tx, ty, -12, 15.1, 9), o.a, ap(o, 0.9, 0.3), 0.9, 0.2)
    })
    // 卡头 / 要点挂在图片格上（跟着图片格走）
    const head = pcol(o, 'headInk', '卡头字色', WHITE)
    const ink = pcol(o, 'listInk', '要点字色', WHITE)
      ; (['l', 'r'] as const).forEach((side, i) => {
        const q = cc(o, i)
        const k = ap(o, 0.35 + i * 0.2, 0.6)
        // 「A  选择安稳」：字母和标题之间参考图空得开（≈4.4 单位），拆成两段画
        const hy = (onCell(o, i, [0, Y(o, AB_Y)])[1] + q.y) / 2
        const hT = ts.hei(5.1, head, { weight: 800, align: 'left', maxW: q.w - 6 * g.u })
        const lab = /^(\S{1,2})\s+(.+)$/.exec(t(side).trim())
        if (lab) {
          const w0 = line(g, lab[1], q.x + 4.6 * g.u, hy, hT, k)
          line(g, lab[2], q.x + 4.6 * g.u + w0 + 4.4 * g.u, hy, { ...hT, maxW: q.w - 10.5 * g.u - w0 }, k)
        } else line(g, t(side), q.x + 4.6 * g.u, hy, hT, k)
        const items = listOf(t(`${side}p`)).slice(0, 4)
        const top = q.b + 8.5 * g.u
        const lim = onCell(o, i, [0, Y(o, AB_Y + AB_H)])[1] - 5 * g.u
        // 行距至少 2 单位（格子缩得很小时卡里放不下，也不会算出负的字号）
        const pitch = Math.max(2 * g.u, Math.min(7.8 * g.u, items.length > 1 ? (lim - top) / (items.length - 1) : 7.8 * g.u))
        const sz = Math.min(4.6, (pitch / g.u) * 0.62)
        checks(g, items, q.x + 4.6 * g.u, top, { size: sz, color: ink, weight: 500, mark: 'dot', tick: ink, gap: pitch / (sz * g.u), maxW: q.w - 8 * g.u }, k)
      })
    const ex = P(o, 0.173, 0)[0]
    const ey = yb(o, g, 17)
    const eT = HW(5, WHITE, { align: 'left', sizes: [5, 4.8], lh: 1.22, step: 8.6, rot: -9, shadow: SH })
    mod(o, 'end', '结语', () => title(g, t('end'), ex, ey, { ...eT, color: pcol(o, 'endInk', '字色', WHITE) }, ap(o, 1, 0.6)))
    mod(o, 'arrow', '箭头', () => {
      const [ax0, ay] = atTail(g, ex, ey, t('end'), eT, 3, 0.5)
      const ax = Math.min(ax0, o.w - 14 * g.u)
      dArrow(g, ax, ay, ax + 11 * g.u, ay - 6.5 * g.u, o.a, ap(o, 1.3, 0.5), -0.25, 0.5)
    })
  }
})

// 09 PRODUCT：整屏压暗当背景 + 倾斜白边产品图 + 右侧白色卖点卡（黑色方底图标 4 行）
pb({
  id: 'p01-product-features',
  name: '好物推荐·卖点卡',
  anim: 'pop',
  a: YELLOW,
  texts: [
    ['t', '标题', '这款产品\n真的值得入手'],
    ['list', '卖点（标题 说明/…）', '高清大屏 显示清晰/多种运动 专业监测/超长续航 告别频繁充电/IP68防水 日常无忧'],
    ['end', '结语', '让科技\n更懂你的生活']
  ],
  cells: [host(), cell(0.06, 0.345, 0.46, 0.41, { rotate: -2, mat: 'card' })],
  over: (o, t, g) => {
    const sh = shade(o)
    dimHole(o, 0.5 * sh * ap(o, 0, 0.6), [1])
    scrim(o, 0, 0.32, 0.4 * sh)
    photoEdge(o, g, [1], 1.2, WHITE, ap(o, 0, 0.4))
    const tx = P(o, 0.071, 0)[0]
    mod(o, 't', '标题', () => {
      const tT = BR(9.7, pcol(o, 'tInk', '字色', WHITE), { align: 'left', sizes: [9.7, 9.9], step: 2.8, lh: 1.15, rot: -11, shadow: SH, swash: o.a, swashW: 2.2, swashOff: [-2.5, 4, -3, 4.7], maxW: o.w * 0.8 })
      title(g, t('t'), tx, TY(o), tT, ap(o, 0.1, 1))
      const sw = swEnds(g, tx, TY(o), t('t'), tT)
      zig(g, sw[2], sw[3], -11, o.a, ap(o, 1.05, 0.25), 14.5, 2.6, 0.8)
    })
    const eyU = tall(o) ? 22 : 15
    mod(o, 'list', '卖点卡', () => {
      const ink = pcol(o, 'listInk', '字色', INK)
      const badge = pcol(o, 'badgeCol', '图标底色', INK)
      const bg = rgba(pcol(o, 'cardBg', '卡片颜色', WHITE), 0.96)
      const icons: Ico[] = ['phone', 'run', 'battery', 'drop', 'star']
      const rows = pairsOf(t('list'))
        .slice(0, 5)
        .map(([a, b], i) => [icons[i % icons.length], a, b] as [Ico, string, string])
      const top = Y(o, 0.315)
      const s = fitK(g, top, yb(o, g, eyU + 7), 7.2 + rows.length * 16.7)
      // 卡片右边留 3 单位（参考图不贴边）
      const fx = P(o, lw(o, 0.485, 0.58), 0)[0]
      const c = o.c
      c.save()
      c.translate(fx + 24 * s * g.u, top)
      c.rotate((-1.5 * Math.PI) / 180)
      featureCard(g, rows, -24 * s * g.u, 0, 48 * s, { size: 4.8 * s, color: ink, weight: 600, iconCol: WHITE, badge, iconR: 2.7 * s, iconX: 8.2 * s, textX: 18 * s, rowH: 16.7 / 4.8, lineGap: 5.7 * s, pad: 3.6 * s, subK: 0.875, subInk: '#5A5F6B', subWt: 400, bg }, ap(o, 0.4, 1))
      c.restore()
    })
    mod(o, 'end', '结语', () => {
      const ink = pcol(o, 'endInk', '字色', WHITE)
      const ex = P(o, 0.286, 0)[0]
      const ey = yb(o, g, eyU)
      const eT = HW(7.4, ink, { align: 'left', sizes: [7.4, 7.2], lh: 1.12, step: 7.8, rot: -11, shadow: SH, swash: ink, swashW: 0.5 })
      title(g, t('end'), ex, ey, eT, ap(o, 1, 0.6))
      const [hx, hy] = atTail(g, ex, ey, t('end'), eT, 5, -3.5)
      dHeart(g, Math.min(hx, o.w - 4 * g.u), hy, 3.3, ink, ap(o, 1.4, 0.3), false, 'hand')
    })
  }
})

// 10 TUTORIAL：藏青 + 三张白色步骤卡（黑圆编号 + STEP）+ 右侧露出的录屏画面 + 描边播放钮
pb({
  id: 'p01-tutorial-steps',
  name: '三步搞定·步骤卡',
  anim: 'slide',
  a: YELLOW,
  texts: [
    ['t', '标题（*黄字*）', '3步轻松搞定\n视频剪辑'],
    ['list', '步骤（标题 说明｜…）', '导入素材 把视频/图片拖入时间线|简单剪辑 分割/删除/调整顺序|添加效果 字幕/音乐/转场'],
    ['end', '结语', '新手也能轻松上手']
  ],
  cells: [cell(0.765, 0.245, 0.3, 0.5, { rotate: -3 })],
  under: (o) => bgGrad(pcol(o, 'bgTop', '底色（上）', '#213559'), pcol(o, 'bgBot', '底色（下）', '#121E37'))(o),
  over: (o, t, g) => {
    const tx = P(o, 0.108, 0)[0]
    const ty = TY(o)
    const box = mod(o, 't', '标题', () => {
      // 参考图标题更斜、更大；主笔刷离字远、只到「剪」下面，收笔回折
      const tT = BR(11.2, pcol(o, 'tInk', '字色', WHITE), { align: 'left', sizes: [11.2, 11.1], step: 28.5, lh: 1.1, rot: -12.5, accent: o.a, shadow: SH, swash: o.a, swashW: 1.6, swashOff: [2.9, 2.4, -12.7, 5], maxW: o.w * 0.86 })
      const b = title(g, t('t'), tx, ty, tT, ap(o, 0.1, 1))
      const sw = swEnds(g, tx, ty, t('t'), tT)
      zig(g, sw[2], sw[3], -12.5, o.a, ap(o, 1.05, 0.25), 9, 1.8, 0.6)
      swash(g, ...at(g, tx, ty, -12.5, 0, 11.3), ...at(g, tx, ty, -12.5, 26.1, 8.9), o.a, ap(o, 0.9, 0.3), 1, 0.2)
      return b
    })
    const E = tall(o) ? 17 : 12
    mod(o, 'list', '步骤卡', () => {
      const ink = pcol(o, 'listInk', '字色', INK)
      const numBg = pcol(o, 'numBg', '编号底色', INK)
      const cardBg = pcol(o, 'cardBg', '卡片颜色', WHITE)
      const rows = pairsOf(t('list')).slice(0, 4)
      const y0 = Math.max(Y(o, 0.37), box.y1 + 16 * g.u)
      const s = fitK(g, y0, yb(o, g, E + 23), (rows.length - 1) * 27.1)
      numRows(g, rows, P(o, 0.047, 0)[0] + 5.1 * s * g.u, y0, { size: 5.2 * s, color: ink, weight: 700, subInk: '#5A6070', numBg, gap: 27.1 * s, card: 69 * s, cardH: 24 * s, cardPad: 5.1 * s, cardBg, subK: 0.83, lineGap: 7.8 * s, numSub: 'STEP' }, ap(o, 0.4, 1))
    })
    const ex = P(o, 0.122, 0)[0]
    const ey = yb(o, g, E)
    // 结语下面是一道白色细线（起笔一小段黄），从第三个字底下起、到「上」底下收，后面再点「— ·」
    const eT = HW(7.1, WHITE, { align: 'left', rot: -6.5, shadow: SH, swash: WHITE, swashW: 0.4, swashOff: [11.2, 1.6, -9.2, 2.2], maxW: o.w * 0.66 })
    const ink = mod(o, 'end', '结语', () => {
      const col = pcol(o, 'endInk', '字色', WHITE)
      title(g, t('end'), ex, ey, { ...eT, color: col, swash: col }, ap(o, 1, 0.6))
      const [lx0, ly0, lx1, ly1] = swEnds(g, ex, ey, t('end'), eT)
      swash(g, lx0, ly0, lx0 + (lx1 - lx0) * 0.16, ly0 + (ly1 - ly0) * 0.16, o.a, ap(o, 1.35, 0.25), 0.45, 0.1)
      dashDot(g, lx0, ly0, lx1, ly1, col, ap(o, 1.5, 0.3))
      return col
    })
    // 行尾的描边播放钮（颜色跟着结语字色）
    mod(o, 'play', '播放钮', () => {
      const [px0, py0] = atTail(g, ex, ey, t('end'), eT, 14.5, 3)
      withK(g, ap(o, 1.3, 0.4), () => {
        const cx = Math.min(px0, o.w - 8 * g.u)
        const cy = py0
        const c = o.c
        c.beginPath()
        c.arc(cx, cy, 5.3 * g.u, 0, Math.PI * 2)
        c.strokeStyle = ink
        c.lineWidth = Math.max(1, 0.5 * g.u)
        c.stroke()
        // 参考图里是空心描边三角 ▷
        c.beginPath()
        c.moveTo(cx - 1.6 * g.u, cy - 2.2 * g.u)
        c.lineTo(cx + 2.1 * g.u, cy)
        c.lineTo(cx - 1.6 * g.u, cy + 2.2 * g.u)
        c.closePath()
        c.lineJoin = 'round'
        c.lineWidth = Math.max(1, 0.45 * g.u)
        c.stroke()
      })
    })
  }
})

// 11 QUOTE：整屏日落 + 大引号两行手写 + 底部两行小结语（下沉渐层托底）
pb({
  id: 'p01-quote-sunset',
  name: '诗和远方·引号金句',
  texts: [
    ['t', '金句', '生活不止眼前的苟且\n还有诗和远方'],
    ['end', '结语', '愿你在忙碌的生活中\n依然能找到热爱的方向']
  ],
  cells: [host()],
  over: (o, t, g) => {
    const sh = shade(o)
    scrim(o, 0, 0.42, 0.45 * sh)
    scrim(o, 1, 0.68, 0.55 * sh)
    mod(o, 't', '金句（连引号）', () => {
      const ink = pcol(o, 'tInk', '字色', WHITE)
      const tx = P(o, 0.149, 0)[0]
      // 前引号不动，金句整体比引号再低 3 单位
      const qy = Y(o, 0.16)
      const ty = qy + 3 * g.u
      quote(g, tx - 4.9 * g.u, qy - 9 * g.u, 3.6, ink, true, ap(o, 0.1, 0.4))
      // 参考图这句是细手写（不是毛笔），两行拉得开；下面那笔是几股细钢笔线，比默认低一大截，扫到后引号底下
      const tT = ts.kai(7.8, ink, { weight: 500, bold: 0.014, align: 'left', sizes: [7.8, 8.7], step: -3.7, lh: 1.75, rot: -13, shadow: SH, swashOff: [7.1, 6.6, 6.5, 5.5], maxW: o.w * 0.8 })
      const box = title(g, t('t'), tx, ty, tT, ap(o, 0.2, 1.1))
      const [p0x, p0y, p1x, p1y] = swEnds(g, tx, ty, t('t'), tT)
      pen(g, p0x, p0y, p1x, p1y, ink, ap(o, 1.1, 0.5), -13, 0.5)
      quote(g, Math.min(box.x1 + 1.6 * g.u, o.w - 5 * g.u), box.y1 - 9.8 * g.u, 3.6, ink, false, ap(o, 1.2, 0.4))
    })
    mod(o, 'end', '结语', () => {
      const ink = pcol(o, 'endInk', '字色', WHITE)
      const ex = P(o, 0.102, 0)[0]
      const ey = yb(o, g, 21)
      const eT = HW(4.8, ink, { align: 'left', lh: 1.25, step: 3.7, rot: -9, shadow: SH, maxW: o.w * 0.62 })
      title(g, t('end'), ex, ey, eT, ap(o, 1, 0.6))
      // 行尾一截虚线 + 手绘心（参考图「…的方向 - - - ♡」：虚线贴着第二行字底，心的下尖落在虚线末端上方）
      const [hx, hy] = atTail(g, ex, ey, t('end'), eT, 17.7, 2.8)
      const lim = o.w - 4 * g.u
      withK(g, ap(o, 1.2, 0.4), () => {
        const [ax, ay] = atTail(g, ex, ey, t('end'), eT, 4.5, 5.2)
        const [bx, by] = atTail(g, ex, ey, t('end'), eT, 13.5, 5.2)
        if (bx > lim - 4 * g.u) return
        o.c.beginPath()
        o.c.moveTo(ax, ay)
        o.c.lineTo(bx, by)
        o.c.setLineDash([1.3 * g.u, 1 * g.u])
        o.c.strokeStyle = rgba(ink, 0.8)
        o.c.lineWidth = Math.max(1, 0.28 * g.u)
        o.c.stroke()
      })
      dHeart(g, Math.min(hx, lim), hy, 3, ink, ap(o, 1.4, 0.3), false, 'hand')
    })
  }
})

// 12 OUTFIT：浅色 + 左撕边人像大图 + 右列分格白卡 5 个单品（线描图标 + 竖分隔线）+ 右下结语
pb({
  id: 'p01-outfit-list',
  name: '今日穿搭·单品清单',
  anim: 'fade',
  a: YELLOW,
  texts: [
    ['t', '标题', '今日穿搭分享'],
    ['list', '单品（名称 说明/…）', '外套 简约百搭/内搭 舒适透气/下装 显瘦显高/鞋子 舒适休闲/包包 精致有型'],
    ['end', '结语', '喜欢\n今天的自己']
  ],
  cells: [polyCell(tornPts(0, 0.215, 0.56, 0.585, 5, 0.006))],
  under: (o) => bgPaper(pcol(o, 'paper', '纸色', '#F3F0EB'), 'rgba(0,0,0,0.04)')(o),
  over: (o, t, g) => {
    const tx = P(o, 0.092, 0)[0]
    const ty = TY(o)
    const box = mod(o, 't', '标题', () => {
      const ink = pcol(o, 'tInk', '字色', INK)
      // 笔刷比字斜、两头都压低，收笔回折；行尾的心比字低、离得开一点
      const tT = BR(9.7, ink, { align: 'left', rot: -9, swash: o.a, swashW: 1.5, swashOff: [1.3, 4.5, -3.8, 5], maxW: o.w * 0.66 })
      const b = title(g, t('t'), tx, ty, tT, ap(o, 0.1, 0.9))
      const sw = swEnds(g, tx, ty, t('t'), tT)
      zig(g, sw[2], sw[3], -9, o.a, ap(o, 1.05, 0.25), 9, 2, 0.6)
      const [hx, hy] = atTail(g, tx, ty, t('t'), tT, 7.2, 3.3)
      dHeart(g, Math.min(hx, o.w - 5 * g.u), hy, 3.6, ink, ap(o, 0.8, 0.4), false, 'hand')
      return b
    })
    const eyU = tall(o) ? 32 : 17
    const fx = P(o, lw(o, 0.55, 0.62), 0)[0]
    mod(o, 'list', '单品清单', () => {
      const ink = pcol(o, 'listInk', '字色', INK)
      const bg = rgba(pcol(o, 'cardBg', '卡片颜色', WHITE), 0.96)
      const icons: Ico[] = ['coat', 'shirt', 'pants', 'shoe', 'bag', 'glasses', 'watch']
      const rows = pairsOf(t('list'))
        .slice(0, 7)
        .map(([a, b], i) => [icons[i % icons.length], a, b] as [Ico, string, string])
      const top = Math.max(Y(o, 0.205), box.y1 + 2 * g.u)
      const s = fitK(g, top, yb(o, g, eyU + 8), rows.length * 17.5 + 1)
      featureCard(g, rows, fx, top, 42.5 * s, { size: 4.6 * s, color: ink, weight: 500, iconCol: ink, iconR: 4.1 * s, iconX: 8.2 * s, textX: 17.3 * s, divX: 15.3 * s, rowH: 17.5 / 4.6, lineGap: 5.7 * s, pad: 0.5 * s, subK: 0.89, subInk: '#5A5F6B', subWt: 400, grid: true, radius: 1, bg }, ap(o, 0.4, 1))
    })
    mod(o, 'end', '结语', () => {
      const ink = pcol(o, 'endInk', '字色', INK)
      const ex = fx
      const ey = yb(o, g, eyU)
      const eT = HW(6.5, ink, { align: 'left', sizes: [6.5, 6.3], lh: 1.25, step: 1.4, rot: -10.5, swash: ink, swashW: 0.4 })
      title(g, t('end'), ex, ey, eT, ap(o, 1, 0.6))
      const [hx2, hy2] = atTail(g, ex, ey, t('end'), eT, 1, -9)
      dHeart(g, Math.min(hx2, o.w - 4 * g.u), hy2, 3.1, ink, ap(o, 1.4, 0.3), false, 'hand')
    })
  }
})

// 13 CONTRAST：藏青 + 左右两张卡（左图去饱和 + 深色「忙碌时」色带 / 右图 + 绿色「放松时」色带）+ 圆点要点 + 天平
const ST_Y = 0.235
const ST_H = 0.5
pb({
  id: 'p01-two-states',
  name: '两种状态·灰彩对比',
  anim: 'reveal',
  a: YELLOW,
  b: '#2E6B3A',
  texts: [
    ['t', '标题', '生活的两种状态'],
    ['l', '左标签', '忙碌时'],
    ['lp', '左要点（/分隔）', '压力大/节奏快/容易焦虑'],
    ['r', '右标签', '放松时'],
    ['rp', '右要点（/分隔）', '心情好/更有活力/享受当下'],
    ['end', '结语', '学会平衡\n才是长久的幸福']
  ],
  cells: [cell(0.078, ST_Y + 0.006, 0.404, 0.255), cell(0.543, ST_Y + 0.006, 0.404, 0.255)],
  // 参考图底色是偏青的板岩深色（取样上 #26363F → 下 #12222B），不是藏青；两张卡后面各垫一张错开微斜的相纸
  under: layered(
    (o) => bgGrad(pcol(o, 'bgTop', '底色（上）', '#25353F'), pcol(o, 'bgBot', '底色（下）', '#12212A'))(o),
    (o) => {
      const g = gOf(o)
      const w = o.w * 0.44
      const h = o.h * ST_H
      const cols = [pcol(o, 'lCard', '左卡颜色', '#F6F4F0'), pcol(o, 'rCard', '右卡颜色', '#E3F1DC')]
        // 两张卡（连后面错开的那张相纸）垫在图片格后面：格子挪 / 缩放了整张卡跟着变换
        ; ([0.06, 0.525] as const).forEach((fx, i) =>
          withCell(o, i, () => {
            const [x, y] = P(o, fx, ST_Y)
            o.c.save()
            o.c.translate(x + w / 2, y + h / 2)
            o.c.rotate(-0.022)
            card(g, -w / 2 - 1.3 * g.u, -h / 2 - 0.9 * g.u, w, h, 1.2, '#E2E2DE')
            o.c.restore()
            card(g, x, y, w, h, 1.2, cols[i])
          })
        )
    }
  ),
  over: (o, t, g) => {
    const l = cc(o, 0)
    grayRegion(o, l.x, l.y, l.w, l.h)
    // 参考图这格标题比别的高 3 单位；笔刷两头都收进字里（只在「活的两种状」下面），收笔回折
    const tx = P(o, 0.102, 0)[0]
    const ty = Math.max(TY(o) - 3 * g.u, 20 * g.u)
    mod(o, 't', '标题', () => {
      const tT = BR(9.9, WHITE, { align: 'left', rot: -9, shadow: SH, swash: o.a, swashW: 1.8, swashOff: [9.5, 1, -11.7, 2.5], maxW: o.w * 0.78 })
      const box = title(g, t('t'), tx, ty, tT, ap(o, 0.1, 0.9))
      const sw = swEnds(g, tx, ty, t('t'), tT)
      zig(g, sw[2], sw[3], -9, o.a, ap(o, 1.05, 0.25), 10, 1.6, 0.7)
      dSparkle(g, Math.min(box.x1, o.w - 3 * g.u), box.y0 + 9 * g.u, 1.5, WHITE, ap(o, 0.8, 0.4))
    })
    // 参考图右卡右上角压着一丛黄绿枝叶（约 24×18 单位，团心在卡上沿上方 2.6 单位、离卡右边 8 单位）：按右图的位置放
    const r1 = cc(o, 1)
    mod(o, 'bush', '枝叶', () => dBush(g, r1.r - 6.5 * g.u, r1.y - 3.7 * g.u, 10.5, ap(o, 0.6, 0.6)))
    // 色带 / 标签 / 要点挂在图片格下面（跟着图片格走）
    const band0 = pcol(o, 'lBand', '左色带颜色', '#26282E')
    const ink = pcol(o, 'listInk', '要点字色', INK)
      ; (['l', 'r'] as const).forEach((side, i) => {
        const q = cc(o, i)
        const k = ap(o, 0.35 + i * 0.2, 0.6)
        const bottom = onCell(o, i, [0, Y(o, ST_Y + ST_H)])[1]
        const bh = Math.min(11 * g.u, (bottom - q.b) * 0.3)
        withK(g, k, () => {
          o.c.fillStyle = i ? o.b : band0
          o.c.fillRect(q.x, q.b, q.w, bh)
        })
        line(g, t(side), q.x + 6.4 * g.u, q.b + bh / 2, ts.hei(Math.min(5.8, (bh / g.u) * 0.56), WHITE, { weight: 900, align: 'left', maxW: q.w - 8 * g.u }), k)
        const items = listOf(t(`${side}p`)).slice(0, 4)
        const top = q.b + bh + 6 * g.u
        // 行距至少 2 单位（格子缩得很小时卡里放不下，也不会算出负的字号）
        const pitch = Math.max(2 * g.u, Math.min(7 * g.u, items.length > 1 ? (bottom - 5 * g.u - top) / (items.length - 1) : 7 * g.u))
        const sz = Math.min(4.3, (pitch / g.u) * 0.62)
        checks(g, items, q.x + 4.6 * g.u, top, { size: sz, color: ink, weight: 500, mark: 'dot', tick: ink, gap: pitch / (sz * g.u), maxW: q.w - 9 * g.u }, k)
      })
    const ex = P(o, 0.153, 0)[0]
    const ey = yb(o, g, tall(o) ? 26 : 19)
    // 结语下面那道细线比字长出去一截（左边起得早、低），收笔回折
    const eT = HW(6.8, WHITE, { align: 'left', sizes: [6.8, 6.2], lh: 1.25, step: 8.8, rot: -12, shadow: SH, swash: WHITE, swashW: 0.45, swashOff: [-4.5, 2.3, -0.5, 4.1] })
    mod(o, 'end', '结语', () => {
      const col = pcol(o, 'endInk', '字色', WHITE)
      title(g, t('end'), ex, ey, { ...eT, color: col, swash: col }, ap(o, 1, 0.6))
      const se = swEnds(g, ex, ey, t('end'), eT)
      zig(g, se[2], se[3], -12, col, ap(o, 1.3, 0.3), 8.5, 1.8, 0.4)
    })
    // 天平挂在两行结语中间高度、第二行行尾右边
    mod(o, 'scale', '天平', () => {
      const [sx, sy] = atTail(g, ex, ey, t('end'), eT, 13.5, 6)
      dScale(g, Math.min(sx, o.w - 7.5 * g.u), sy, 5.2, WHITE, ap(o, 1.3, 0.5))
    })
  }
})

// 14 PLAN：米纸 + 2×2 彩色便签（编号 + 标题 + 说明）+ 纸飞机 + 便签下的结语 + 底部书桌照片（上沿淡出）
const NOTE_BG = ['#FCE79A', '#BFE0F7', '#CDEBC3', '#F9CFD8']
pb({
  id: 'p01-year-plan',
  name: '年度计划·彩色便签',
  anim: 'rise',
  a: YELLOW,
  texts: [
    ['t', '标题', '我的年度计划'],
    ['notes', '便签（编号 标题 说明/…）', '01 旅行 去看更多风景/02 学习 提升自己的能力/03 存钱 为未来做准备/04 生活 做更快乐的人'],
    ['end', '结语', '一步一步\n遇见更好的自己']
  ],
  cells: [cell(0, 0.8, 1, 0.2, { fade: 'top' })],
  under: (o) => bgPaper(pcol(o, 'paper', '纸色', '#F2ECE2'), 'rgba(110,90,60,0.06)')(o),
  over: (o, t, g) => {
    // 笔刷粗、比默认低，收在「划」底下、回折一笔；纸飞机大一号、尾迹短
    const tx = P(o, 0.112, 0)[0]
    const box = mod(o, 't', '标题', () => {
      const tT = BR(10.3, pcol(o, 'tInk', '字色', INK), { align: 'left', rot: -10.5, swash: o.a, swashW: 1.9, swashOff: [1.6, 2.3, -3.9, 3.4], maxW: o.w * 0.7 })
      const b = title(g, t('t'), tx, TY(o), tT, ap(o, 0.1, 0.9))
      const sw = swEnds(g, tx, TY(o), t('t'), tT)
      zig(g, sw[2], sw[3], -10.5, o.a, ap(o, 1.05, 0.25), 9, 2, 0.7)
      return b
    })
    // 虚线尾迹参考图是从机尾往左下垂的一小段（≈7.5 单位），不是兜一大圈
    mod(o, 'plane', '纸飞机', () => dPlane(g, Math.min(box.x1 + 12 * g.u, o.w - 7.5 * g.u), Math.max(box.y0 + 3.7 * g.u, 7 * g.u), 6.3, INK, ap(o, 0.6, 0.8), -20, 7.5, true))
    // 便签块放在标题和结语之间（结语贴着底部照片上沿），放不下按剩余高度收小
    const photoTop = cc(o, 0).y
    const e1y = photoTop - 14.4 * g.u
    mod(o, 'notes', '彩色便签', () => {
      const bgs = NOTE_BG.map((c, i) => pcol(o, `note${i + 1}`, `便签 ${i + 1} 颜色`, c))
      const ink = pcol(o, 'noteInk', '字色', INK)
      const y0 = box.y1 + 5 * g.u
      const avail = e1y - 7 * g.u - y0
      const s = Math.max(0.6, Math.min(1, avail / (58.5 * g.u)))
      const top = y0 + Math.max(0, (avail - 58.5 * s * g.u) / 2)
      listOf(t('notes'))
        .slice(0, 4)
        .forEach((str, i) => {
          const [num, head = '', ...rest] = str.split(/\s+/)
          const x = o.w / 2 + (i % 2 ? 22.4 : -22.4) * s * g.u
          const y = top + (13.75 + (i < 2 ? 0 : 31) - (i % 2 ? 2 : 0)) * s * g.u
          const k = ap(o, 0.35 + i * 0.12, 0.5)
          const rot = [-2, -1, 1.5, -1][i]
          sticky(g, '', x, y, { size: 3, bg: bgs[i], w: 42 * s, h: 27.5 * s, rot, tape: false }, k)
          withK(g, k, () => {
            o.c.save()
            o.c.translate(x, y)
            // 参考图里便签上的字比便签再斜一点
            o.c.rotate(((rot - 2.5) * Math.PI) / 180)
            // 参考图便签上的字全是手写体
            line(g, num, -16.3 * s * g.u, -4.7 * s * g.u, HW(5.6 * s, ink, { weight: 700, align: 'left' }), 1)
            line(g, head, -4 * s * g.u, -4.7 * s * g.u, HW(5.4 * s, ink, { weight: 700, align: 'left', maxW: 19 * s * g.u }), 1)
            line(g, rest.join(' '), -13.2 * s * g.u, 4 * s * g.u, HW(4.9 * s, '#3A3F4B', { weight: 500, bold: 0.02, align: 'left', maxW: 34 * s * g.u }), 1)
            o.c.restore()
          })
        })
    })
    // 绿叶压在底部照片左上角（按照片上沿放）
    mod(o, 'sprig', '绿叶', () => dSprig(g, P(o, 0.03, 0)[0], photoTop + 5 * g.u, 7, '#5E8C4A', ap(o, 0.9, 0.6), -70))
    mod(o, 'end', '结语', () => {
      const ink = pcol(o, 'endInk', '字色', INK)
      const ex = P(o, 0.275, 0)[0]
      const eT = HW(5.8, ink, { align: 'left', sizes: [5.8, 5.8], lh: 1.45, step: 4, rot: -11, swash: ink, swashW: 0.4 })
      title(g, t('end'), ex, e1y, eT, ap(o, 1, 0.6))
      const [sx, sy] = atTail(g, ex, e1y, t('end'), eT, 7.5, -4.5)
      dSmile(g, Math.min(sx, o.w - 5 * g.u), sy, 3.7, ink, ap(o, 1.3, 0.4))
    })
  }
})

// 15 MOTIVATION：浅蓝天空 + 左白边大图（微斜）+ 右半透明白面板方框勾清单 + 太阳
pb({
  id: 'p01-believe-checks',
  name: '相信自己·打勾面板',
  anim: 'slide',
  a: YELLOW,
  b: NAVY,
  texts: [
    ['t', '标题', '相信自己\n你可以做得更好'],
    ['list', '清单（/分隔）', '保持积极/勇敢尝试/不断学习/坚持到底'],
    ['end', '结语', '所有的努力\n都不会白费']
  ],
  cells: [cell(0.01, 0.33, 0.55, 0.39, { rotate: -1.5, mat: 'card' })],
  under: (o) => bgSky(pcol(o, 'skyTop', '天空上方', '#8EC3F0'), pcol(o, 'skyBot', '天空下方', '#E3F0FB'))(o),
  over: (o, t, g) => {
    // 笔刷起笔靠右、整笔比默认低，收笔回折；太阳大一号、离字近一点
    const tx = P(o, 0.108, 0)[0]
    const box = mod(o, 't', '标题', () => {
      const tT = BR(9.3, o.b, { align: 'left', step: 2.4, lh: 1.15, rot: -12, swash: o.a, swashW: 1.6, swashOff: [4.4, 3.4, -0.3, 3.4], maxW: o.w * 0.84 })
      const b = title(g, t('t'), tx, TY(o), tT, ap(o, 0.1, 1))
      const sw = swEnds(g, tx, TY(o), t('t'), tT)
      zig(g, sw[2], sw[3], -12, o.a, ap(o, 1.05, 0.25), 9, 1.8, 0.6)
      return b
    })
    mod(o, 'sun', '太阳', () => dSun(g, Math.min(box.x1 + 6.5 * g.u, o.w - 8 * g.u), Math.max(box.y0 + 0.3 * g.u, 8 * g.u), 6.3, pcol(o, 'sunCol', '颜色', '#F5B700'), ap(o, 0.8, 0.5)))
    const eyU = tall(o) ? 30 : 17
    mod(o, 'list', '打勾面板', () => {
      const bg = rgba(pcol(o, 'panelBg', '面板颜色', WHITE), 0.72)
      const ink = pcol(o, 'listInk', '字色', '#22304D')
      const tick = pcol(o, 'tickCol', '勾 / 框颜色', '#1F2D4D')
      const items = listOf(t('list')).slice(0, 6)
      const pTop = Y(o, 0.335)
      const need = 18.4 + (items.length - 1) * 12.2
      const s = fitK(g, pTop, yb(o, g, eyU + 6), need)
      const px = P(o, lw(o, 0.565, 0.6), 0)[0]
      withK(g, ap(o, 0.4, 0.5), () => card(g, px, pTop, 39 * s * g.u, need * s * g.u, 1.8, bg, false))
      // 参考图是粗框手写勾（勾的长笔甩出框右上角）+ 粗体字，字离框更开
      checks(g, items, px + 6.5 * s * g.u, pTop + 9.5 * s * g.u, { size: 4.9 * s, color: ink, weight: 700, mark: 'box', tick, markInk: tick, boxW: 0.12, boxR: 0.1, tickOut: true, textX: 1.78, gap: 12.2 / 4.9, maxW: 26 * s * g.u }, ap(o, 0.5, 0.9))
    })
    // 结语是近黑的马克笔手写（比别的结语粗、行距开），下划线粗、从第二行第一个字后起笔、甩出行尾一大截
    mod(o, 'end', '结语', () => {
      const ink = pcol(o, 'endInk', '字色', INK)
      const ex = P(o, 0.14, 0)[0]
      const ey = yb(o, g, eyU + (tall(o) ? 0 : 2))
      const eT = HW(6.9, ink, { align: 'left', lh: 1.5, step: 10.3, rot: -10, swash: ink, swashW: 0.75, swashOff: [6, 1, 11, -1], weight: 700, bold: 0.03 })
      title(g, t('end'), ex, ey, eT, ap(o, 1, 0.6))
      const [hx, hy] = atTail(g, ex, ey, t('end'), eT, 7, -2.4)
      dHeart(g, Math.min(hx, o.w - 4 * g.u), hy, 3.4, ink, ap(o, 1.4, 0.3), false, 'hand')
    })
  }
})

// 16 SUMMARY：整屏口播 + 右侧白撕纸气泡 + 底部藏青互动栏（点赞 / 收藏 / 关注）+ 下期再见
pb({
  id: 'p01-summary-follow',
  name: '今天的分享·评论互动',
  a: YELLOW,
  b: '#1F2D4D',
  texts: [
    ['t', '标题', '今天的分享\n就到这里啦'],
    ['say', '气泡', '如果你也有\n好的想法\n欢迎在评论区\n和我分享！'],
    ['bar', '互动栏（/分隔）', '点赞/收藏/关注'],
    ['end', '结语', '我们下期再见~']
  ],
  cells: [host()],
  over: (o, t, g) => {
    scrim(o, 0, 0.36, 0.5 * shade(o))
    const tx = P(o, 0.102, 0)[0]
    const ty = TY(o)
    const box = mod(o, 't', '标题', () => {
      const ink = pcol(o, 'tInk', '字色', WHITE)
      // 笔刷起笔比字早、整笔压低（比字平），收笔回折
      const tT = BR(9, ink, { align: 'left', sizes: [9, 10.8], step: 5.1, lh: 1.23, rot: -12, shadow: SH, swash: o.a, swashW: 1.8, swashOff: [-3.7, 2.8, -5, 5.2], maxW: o.w * 0.8 })
      const b = title(g, t('t'), tx, ty, tT, ap(o, 0.1, 1))
      const sw = swEnds(g, tx, ty, t('t'), tT)
      zig(g, sw[2], sw[3], -12, o.a, ap(o, 1.05, 0.25), 11.5, 1.2, 0.7)
      const [sx, sy] = atTail(g, tx, ty, t('t'), tT, 8.1, 6)
      dSmile(g, Math.min(sx, o.w - 5.5 * g.u), sy, 4.3, ink, ap(o, 0.9, 0.4))
      dSparkle(g, ...atTail(g, tx, ty, t('t'), tT, 4.5, -3, 0), 1.8, ink, ap(o, 0.8, 0.4))
      return b
    })
    const panelTop = Y(o, 0.7)
    mod(o, 'say', '撕纸气泡', () => {
      const ns = tall(o) ? 1 : 0.82
      const ny = Math.min(Math.max(Y(o, 0.42), box.y1 + (4 + 22 * ns) * g.u), panelTop - 24 * ns * g.u)
      // 参考图撕纸气泡上是手写体
      tornNote(g, t('say'), P(o, lw(o, 0.72, 0.8), 0)[0], ny, { size: 5.3 * ns, family: FONT.kai, color: pcol(o, 'sayInk', '字色', INK), bg: pcol(o, 'sayBg', '纸色', '#FFFFFF'), weight: 700, bold: 0.01, align: 'left', rot: -4, lh: 1.36, padX: 1.4, padY: 1.6 }, ap(o, 0.6, 0.6))
    })
    // 底栏（副色）+ 点赞 / 收藏 / 关注
    mod(o, 'bar', '互动栏', () => {
      const icon = pcol(o, 'iconCol', '图标颜色', WHITE)
      withK(g, ap(o, 0.8, 0.5), () => {
        o.c.fillStyle = o.b
        o.c.globalAlpha *= 0.95
        o.c.fillRect(0, panelTop, o.w, o.h - panelTop)
      })
      const labels = listOf(t('bar'))
      const by = panelTop + Math.min(13 * g.u, (o.h - panelTop) * 0.3)
      // 「关注」圆里的加号是底栏的深蓝（参考图），小字中等粗细
      socialBar(g, [['heart', labels[0] ?? ''], ['star', labels[1] ?? ''], ['plus', labels[2] ?? '']], o.w / 2 - 3 * g.u, by, 77.4, { dividers: true, size: 5.6, labelK: 0.79, labelWt: 500, hole: o.b, iconCol: icon }, ap(o, 1, 0.7))
    })
    mod(o, 'end', '结语', () => {
      const ink = pcol(o, 'endInk', '字色', WHITE)
      const ey = Math.min(panelTop + 33.7 * g.u, o.h - 7 * g.u)
      // 左对齐按字宽算回居中（中线略偏右 3 单位），心形挂在行尾
      const eT = HW(6.8, ink, { align: 'left', rot: -9 })
      const ex = o.w / 2 + 3 * g.u - textW(g, t('end'), eT) / 2
      title(g, t('end'), ex, ey, eT, ap(o, 1.3, 0.5))
      dHeart(g, ...atTail(g, ex, ey, t('end'), eT, 5, 1.5), 3.1, ink, ap(o, 1.6, 0.3), false, 'hand')
    })
  }
})
