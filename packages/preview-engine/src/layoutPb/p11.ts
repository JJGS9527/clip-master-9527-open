/**
 * 排版 · 美妆时尚社媒卡（「美妆时尚社交媒体模板拼贴合集」16 款，P11）。
 *
 * 干净的浅色 UI 卡片风：白 / 奶油 / 浅粉 / 浅蓝 / 薰衣草 / 鼠尾草色卡底；照片是规整的圆角格、外沿一圈白细边，
 * 细节格（右列 / 下排）后面衬一块淡白底板；左上一条彩色短条（带刷痕的胶囊 / 描边胶囊 / 直角色条 / 淡出浅条）；
 * 页脚 = 色卡圆点 / 小圆点 + 一两行小字。原图没有真字：页脚的灰色占位条换成可改的小字，01 右上那块灰色占位块也写一行小字；
 * 左上色条默认不写字（原图是纯色条），面板里填了「色条文字」才写在条上。第 0 格是主图（人像 / 穿搭 / 平铺，人像款是口播位），
 * 细节小格依次往后排。
 *
 * 和 P5（p05.ts「16款美妆时尚生活模板拼贴板」）同族、不是一套：P5 是莫兰迪纸卡 + 白色撕边相纸 + 和纸胶带 + 手绘涂鸦（心 / 箭头 /
 * 签名 / 叶枝）的手账风；这里只有原图确实撕边 / 贴胶带的三张用撕纸 / 胶带（02 主图上下撕纸边、03 主图顶边斜撕、10 胶带 + 白边斜照），
 * 其余是圆角格 + 白细边；页脚是 UI 式的圆点 + 小字，没有手绘涂鸦（只有 07 / 12 页脚那颗实心小心、11 冒出照片的叶子是原图里有的）。
 *
 * 量法：坐标写参考卡放大 2 倍后的像素（_tmp_pb/p11/cNN.png；列宽 468 / 472 / 474 / 468，排高 772 / 712 / 708 / 712），卡宽 = 100 单位。
 * 参考卡比 9:16 矮（165 / 152 / 149 单位，9:16 是 178）：格子按单位保持参考里的宽高比，整张卡在 9:16 里竖向居中（上下各多一截卡底色）。
 * 方屏用同一套比例格子（横向拉宽 16/9 倍）。
 * 横屏（宽 > 高 × 1.15）另排一套横版构图（cellsWide）：画在 1280 × 720 的横版参考卡上（同一套参考像素，卡宽 W 仍是 100 单位，
 * 横版卡等比铺满 16:9 画面）——主图在左（横向的大图），细节格在右边排成一列或两列，色条留在左上、页脚在左下；
 * 撕边 / 斜顶 / 斜照的多边形按横版参考卡重新画，不拉伸。
 * 装饰全走同一套映射：r.p = 当前构图（竖版 / 横版参考卡）的比例落点，r.q 一次写竖版 / 横版两个点，r.o / r.d 按单位；
 * 单位 = min(横向, 竖向) 每单位像素，一组件（页脚圆点 + 小字、色条）组内按单位排，任何画幅里都不压格子、不出框。
 *
 * 圆角：大图 / 小格分开调（分组圆角 roundMain / roundSub，画面短边 %，见 split.ts 的 splitCellRadius）。参考卡里大图、小格圆角都 ≈ 7 px
 * （卡宽 468 → 1.5%）。多边形主图（02 / 03 / 10 撕边、04 斜顶）的角是形状自己的（03 / 04 按参考倒 8–9 px），这四款只有「小格圆角」。
 * 白边 / 衬板 / 占位卡都按 cellRad（这一格这一帧实际的圆角）画，跟着两个圆角参数走。
 *
 * 元件：左上色条、页脚圆点、页脚文字（页脚只有一颗圆点的 03 / 11 / 16 圆点和字合成一个「页脚」），外加各款自己的
 * （01 右上标签、04 装饰圆、10 胶带、11 叶子；胶带 / 叶子跟着主图挪）。白边 / 衬板 / 撕纸白边 / 12 第 4 格的占位跟着格子走，不做元件。
 */
import { numParam } from '../motionParams'
import { TAU, heart, luma, mix, rgba, rrSub, shade } from '../stickerPack/kit'
import { type G, type Pt, type TS, FONT, WHITE, eb, eo, fillIt, hash, line, noShadow, strokeIt, textW } from './els'
import { ap, cc, cell, cellRad, cellSub, mod, pb, pcol, pnum, polyCell, wide, withK, type O, type RefCell } from './kit'

// ═══════════════════════════════════════════════════════════════════
// 量法
// ═══════════════════════════════════════════════════════════════════

/** 9:16 画面高（卡宽 100 单位） */
const FH = 1600 / 9
/** 横版参考卡（参考像素）：横屏的那套构图画在这上面，等比铺满 16:9 */
const WW = 1280
const HW = 720
/** 分组圆角默认值（画面短边 %）：参考卡大图 / 小格圆角都 ≈ 7 px，卡宽 468 → 1.5% */
const RAD = 1.5

/** 参考像素框 x0, y0, x1, y1 */
type Bx = [number, number, number, number]
/** 一格：矩形框或多边形（参考像素） */
type Shape = Bx | Pt[]
type Ex = Partial<RefCell> | undefined

type Deck = {
  W: number
  H: number
  /** 参考 x → 画面横向比例（wd = 横版参考卡） */
  fx: (x: number, wd: boolean) => number
  /** 参考 y → 画面竖向比例（竖版：整张卡竖向居中；横版：横版参考卡铺满） */
  fy: (y: number, wd: boolean) => number
  cells: (list: Shape[], ex: Ex[], wd: boolean) => RefCell[]
}

/** 一张参考卡（放大 2 倍后 W × H）→ 画面比例的映射 */
function deck(W: number, H: number): Deck {
  const FP = (FH * W) / 100
  const oy = (FP - H) / 2
  const fx = (x: number, wd: boolean): number => (wd ? x / WW : x / W)
  const fy = (y: number, wd: boolean): number => (wd ? y / HW : (y + oy) / FP)
  const one = (s: Shape, ex: Ex, wd: boolean): RefCell => {
    if (typeof s[0] === 'number') {
      const [x0, y0, x1, y1] = s as Bx
      return cell(fx(x0, wd), fy(y0, wd), fx(x1, wd) - fx(x0, wd), fy(y1, wd) - fy(y0, wd), ex)
    }
    return polyCell((s as Pt[]).map(([x, y]) => [fx(x, wd), fy(y, wd)] as Pt), ex)
  }
  return { W, H, fx, fy, cells: (list, ex, wd) => list.map((s, i) => one(s, ex[i], wd)) }
}

type R = {
  /** 横屏：用横版参考卡那套构图 */
  wd: boolean
  /** 当前构图的参考像素点 → 画面像素（和格子同一套映射） */
  p: (x: number, y: number) => Pt
  /** 竖版点 / 横版点二选一 → 画面像素 */
  q: (pt: Pt, wt: Pt) => Pt
  /** 两套构图里同一个参考点（贴左上的件） */
  t: (x: number, y: number) => Pt
  x: (x: number) => number
  /** 竖版 x / 横版 x 二选一 */
  qx: (xp: number, xw: number) => number
  y: (y: number) => number
  /** 参考像素 → 单位 */
  s: (px: number) => number
  /** 参考像素 → 画面像素（按单位：组内间距、尺寸） */
  d: (px: number) => number
  /** 参考像素 → 画面像素（按格子那套比例：横 / 竖，衬板外扩用） */
  dx: (px: number) => number
  dy: (px: number) => number
  /** 锚点按参考像素挪（按单位） */
  o: (a: Pt, dx: number, dy: number) => Pt
}

function setup(o: O, D: Deck): { g: G; r: R } {
  const wd = wide(o)
  const k = 100 / D.W
  const u = (wd ? Math.min(o.w / (WW * k), o.h / (HW * k)) : Math.min(o.w / 100, o.h / FH)) * numParam(o.p, 'decoScale', 1)
  const g: G = { c: o.c, u, t: o.t, still: o.thumb }
  const X = (x: number): number => D.fx(x, wd) * o.w
  const Y = (y: number): number => D.fy(y, wd) * o.h
  const r: R = {
    wd,
    p: (x, y) => [X(x), Y(y)],
    q: (pt, wt) => (wd ? [X(wt[0]), Y(wt[1])] : [X(pt[0]), Y(pt[1])]),
    t: (x, y) => [X(x), Y(y)],
    x: X,
    qx: (xp, xw) => X(wd ? xw : xp),
    y: Y,
    s: (px) => px * k,
    d: (px) => px * k * g.u,
    dx: (px) => (D.fx(px, wd) - D.fx(0, wd)) * o.w,
    dy: (px) => (D.fy(px, wd) - D.fy(0, wd)) * o.h,
    o: (a, dx, dy) => [a[0] + dx * k * g.u, a[1] + dy * k * g.u]
  }
  return { g, r }
}

type T = (key: string) => string
type Draw = (o: O, g: G, r: R, t: T) => void

type Spec = {
  id: string
  name: string
  D: Deck
  shapes: Shape[]
  /** 横屏那套格子（横版参考卡 1280 × 720 上的参考像素，数量 / 顺序同 shapes） */
  wideShapes: Shape[]
  ex?: Ex[]
  /** 大图（吃「大图圆角」）是哪几格，默认第 0 格；其余矩形格吃「小格圆角」，多边形格的角是形状自己的 */
  main?: number[]
  anim?: string
  a?: string
  texts?: Array<[string, string, string]>
  /** 卡底色；top 给了就从上往下渐变 */
  bg: string
  top?: string
  under?: Draw
  over?: Draw
}

/** 登记一款：cells / cellsWide 从两套参考像素算，底层先铺卡底色 */
function card(s: Spec): void {
  const main = s.main ?? [0]
  const rect = (sh: Shape): boolean => typeof sh[0] === 'number'
  // 矩形格挂分组圆角（不吃通用「圆角」）；roundDef 兜底（缩略图 / 参数没填时）
  const exOf = (list: Shape[]): Ex[] =>
    list.map((sh, i) => ({ ...(rect(sh) ? { roundKey: main.includes(i) ? 'roundMain' : 'roundSub', roundDef: RAD } : {}), ...(s.ex?.[i] ?? {}) }))
  // 大图是矩形格、或倒圆角的多边形格（04 斜顶：ex 里 roundPoly + roundKey）时才有「大图圆角」
  const rounds: Array<[string, string, number]> = [
    ...(main.some((i) => rect(s.shapes[i]) || s.ex?.[i]?.roundKey === 'roundMain') ? [['roundMain', '大图圆角', RAD] as [string, string, number]] : []),
    ['roundSub', '小格圆角', RAD]
  ]
  const back = (o: O): void => {
    const c = o.c
    const bg = pcol(o, 'bg', '卡片底色', s.bg)
    if (s.top) {
      const gr = c.createLinearGradient(0, 0, 0, o.h)
      gr.addColorStop(0, pcol(o, 'bgTop', '顶部颜色', s.top))
      gr.addColorStop(0.45, bg)
      gr.addColorStop(1, bg)
      c.fillStyle = gr
    } else c.fillStyle = bg
    c.fillRect(0, 0, o.w, o.h)
    if (s.under) {
      const { g, r } = setup(o, s.D)
      s.under(o, g, r, () => '')
    }
  }
  const over = s.over
  pb({
    id: s.id,
    name: s.name,
    anim: s.anim ?? 'fadeup',
    a: s.a,
    texts: s.texts,
    cells: s.D.cells(s.shapes, exOf(s.shapes), false),
    cellsWide: s.D.cells(s.wideShapes, exOf(s.wideShapes), true),
    rounds,
    under: back,
    over: over
      ? (o, t) => {
        const { g, r } = setup(o, s.D)
        over(o, g, r, t)
      }
      : undefined
  })
}

/** 一块区域均分成 cols × rows 格（参考像素，按行排），gx / gy 格间距 */
function grid(x0: number, y0: number, x1: number, y1: number, cols: number, rows: number, gx: number, gy = gx): Bx[] {
  const w = (x1 - x0 - gx * (cols - 1)) / cols
  const h = (y1 - y0 - gy * (rows - 1)) / rows
  const out: Bx[] = []
  for (let j = 0; j < rows; j += 1) {
    for (let i = 0; i < cols; i += 1) {
      const x = x0 + i * (w + gx)
      const y = y0 + j * (h + gy)
      out.push([x, y, x + w, y + h])
    }
  }
  return out
}

// ═══════════════════════════════════════════════════════════════════
// 件
// ═══════════════════════════════════════════════════════════════════

/** 底层件的出现进度：格子一开始入场就跟着出来（衬板、相纸），缩略图恒 1 */
function early(o: O, delay = 0, dur = 0.45): number {
  if (o.thumb) return 1
  return eo((o.t - delay) / Math.max(0.05, dur)) * o.out
}

/** 挂在第 i 格上的件（撕纸白边、胶带、叶子）跟着「图片格」的位移 / 缩放走：静态像素点 → 挪过以后的点，s = 缩放 */
type Follow = { at: (p: Pt) => Pt; s: number }
function follow(o: O, i: number): Follow {
  const cl = o.cells[i]
  const dx = numParam(o.p, `cell${i}_x`, 0) * o.w
  const dy = numParam(o.p, `cell${i}_y`, 0) * o.h
  const s = Math.max(0.05, numParam(o.p, `cell${i}_s`, 1))
  if (!cl || (!dx && !dy && Math.abs(s - 1) < 1e-6)) return { at: (p) => p, s: 1 }
  // 同 splitRef 的 moveCell：中心挪 (dx, dy)、绕中心等比缩放
  const cx = cl.x + cl.w / 2
  const cy = cl.y + cl.h / 2
  const x0 = cx - dx
  const y0 = cy - dy
  return { at: ([x, y]) => [cx + (x - x0) * s, cy + (y - y0) * s], s }
}

/**
 * 细节格后面的淡白衬板（参考里右列 / 下排一圈比卡底亮几级，边缘柔开）：idx 这几格（当前位置，跟着「图片格」走）的外接框
 * 各边外扩 pad（参考像素：左 上 右 下）；圆角 = 小格这一帧的圆角 + rad 参考像素。lift > 0 = 实心白条带一点灰影（02 / 15）
 */
function slab(o: O, r: R, idx: number[], pad: Bx, k: number, a = 0.55, rad = 3, lift = 0, col = WHITE): void {
  if (k <= 0) return
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const i of idx) {
    const q = o.cells[i]
    if (!q) continue
    x0 = Math.min(x0, q.x)
    y0 = Math.min(y0, q.y)
    x1 = Math.max(x1, q.x + q.w)
    y1 = Math.max(y1, q.y + q.h)
  }
  if (!(x1 > x0) || !(y1 > y0)) return
  const c = o.c
  const bx = x0 - r.dx(pad[0])
  const by = y0 - r.dy(pad[1])
  c.save()
  c.globalAlpha *= k
  c.beginPath()
  rrSub(c, bx, by, x1 + r.dx(pad[2]) - bx, y1 + r.dy(pad[3]) - by, Math.max(0, cellRad(o, idx[0]) + r.d(rad)))
  if (lift > 0) {
    c.shadowColor = `rgba(110,96,84,${lift})`
    c.shadowBlur = r.d(9)
    c.shadowOffsetY = r.d(2)
  } else {
    c.shadowColor = 'rgba(255,255,255,0.95)'
    c.shadowBlur = r.d(16)
  }
  fillIt(c, rgba(col, a))
  c.restore()
}

/** 格子外沿一圈白细边（多边形格跟着形状走；圆角 = 这一格的 cellRad） */
function rim(o: O, g: G, idx: number[], lw: number, k: number, col = 'rgba(255,255,255,0.96)'): void {
  if (k <= 0 || lw <= 0) return
  const c = o.c
  c.save()
  c.globalAlpha *= Math.min(1, k * 1.5)
  for (const i of idx) {
    c.beginPath()
    cellSub(o, i)
    strokeIt(c, col, lw * g.u)
  }
  c.restore()
}

/** 「白边粗细」（单位）：def = 这一款原来的宽 */
const rimW = (o: O, def: number): number => pnum(o, 'rimW', '白边粗细', def, 0, 2, 0.05)

/** 撕纸边：折线加密，沿法线轻轻抖（参考像素） */
function torn(pts: Pt[], step: number, amp: number, seed: number): Pt[] {
  const out: Pt[] = []
  for (let i = 0; i + 1 < pts.length; i += 1) {
    const [x0, y0] = pts[i]
    const [x1, y1] = pts[i + 1]
    const L = Math.hypot(x1 - x0, y1 - y0) || 1
    const m = Math.max(1, Math.round(L / step))
    const nx = -(y1 - y0) / L
    const ny = (x1 - x0) / L
    for (let j = 0; j < m; j += 1) {
      const t = j / m
      const jit = j === 0 ? 0 : (hash(i * 41 + j, seed) - 0.5) * 2 * amp
      out.push([x0 + (x1 - x0) * t + nx * jit, y0 + (y1 - y0) * t + ny * jit])
    }
  }
  out.push(pts[pts.length - 1])
  return out
}

/** 多边形倒圆角（which 里的角换成 n 段小弧；参考像素） */
function roundPts(pts: Pt[], rad: number, which: number[], n = 4): Pt[] {
  const out: Pt[] = []
  pts.forEach((p, i) => {
    if (!which.includes(i)) {
      out.push(p)
      return
    }
    const a = pts[(i + pts.length - 1) % pts.length]
    const b = pts[(i + 1) % pts.length]
    const da = Math.hypot(a[0] - p[0], a[1] - p[1]) || 1
    const db = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1
    const ra = Math.min(rad, da / 2)
    const rb = Math.min(rad, db / 2)
    const p1: Pt = [p[0] + ((a[0] - p[0]) / da) * ra, p[1] + ((a[1] - p[1]) / da) * ra]
    const p2: Pt = [p[0] + ((b[0] - p[0]) / db) * rb, p[1] + ((b[1] - p[1]) / db) * rb]
    for (let j = 0; j <= n; j += 1) {
      const t = j / n
      const q = 1 - t
      out.push([q * q * p1[0] + 2 * q * t * p[0] + t * t * p2[0], q * q * p1[1] + 2 * q * t * p[1] + t * t * p2[1]])
    }
  })
  return out
}

/** 一张白纸（多边形，参考像素），带一点落影：垫在撕边照片下面；f = 跟着主图挪 */
function sheet(o: O, r: R, pts: Pt[], k: number, shadow = 0.12, col = '#FFFFFF', f?: Follow): void {
  if (k <= 0) return
  const c = o.c
  const at = f ? f.at : (p: Pt): Pt => p
  c.save()
  c.globalAlpha *= k
  c.beginPath()
  pts.forEach(([x, y], i) => (i ? c.lineTo(...at(r.p(x, y))) : c.moveTo(...at(r.p(x, y)))))
  c.closePath()
  c.shadowColor = `rgba(80,90,100,${shadow})`
  c.shadowBlur = r.d(8)
  c.shadowOffsetY = r.d(3)
  fillIt(c, col)
  c.restore()
}

/** 刷痕：两头淡、中间实的一道（像素） */
function streak(c: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, lw: number, col: string, a: number): void {
  const gr = c.createLinearGradient(x0, 0, x1, 0)
  gr.addColorStop(0, rgba(col, 0))
  gr.addColorStop(0.22, rgba(col, a))
  gr.addColorStop(0.7, rgba(col, a * 0.85))
  gr.addColorStop(1, rgba(col, 0))
  c.beginPath()
  c.moveTo(x0, y0)
  c.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + lw * 0.25, x1, y1)
  c.strokeStyle = gr
  c.lineWidth = Math.max(0.6, lw)
  c.lineCap = 'round'
  c.stroke()
}

type BarKind = 'brush' | 'pill' | 'strip' | 'fade'

/**
 * 左上彩色短条。x,y = 左端 / 中线（像素），w,h 像素。
 * brush = 胶囊 + 两道深色刷痕 + 一道高光 + 往右淡出的尾巴（07 / 12 / 14 / 16）；pill = 描边胶囊（08 / 15）；
 * strip = 直角色条、上下沿深一线（11）；fade = 往右淡出的浅色条（05 白、10 浅蓝）。
 * text 非空时条子按字加高、加长，字写在条上（默认不写，原图是纯色条）。lift = 条下一层淡落影的浓度（05 白条压在浅灰卡上）
 */
function topBar(g: G, x: number, y: number, w0: number, h0: number, col: string, kind: BarKind, k: number, text = '', ink = '', opt: { streak?: string; edge?: string; lift?: number } = {}): void {
  if (k <= 0) return
  const c = g.c
  const size = text ? Math.max(2.8, (h0 / g.u) * 0.7) : 0
  // 字色：浅色条上写同色系深字，深色条上写白字
  const st: TS = { size, family: FONT.hei, weight: 600, color: ink || (luma(col) > 0.62 ? shade(col, -0.58) : WHITE), align: 'left', ls: 0.06 }
  const h = text ? Math.max(h0, size * 1.6 * g.u) : h0
  const w = text ? Math.max(w0, textW(g, text, st) + h * 1.3) : w0
  const R = kind === 'strip' ? 0 : kind === 'fade' ? h * 0.25 : h / 2
  const p = eo(k)
  c.save()
  c.beginPath()
  c.rect(x - h, y - h * 2, h + (w + h * 3) * p, h * 4)
  c.clip()
  if (kind === 'brush') {
    const tail = Math.max(h * 1.4, w * 0.2)
    const tg = c.createLinearGradient(x + w - h, 0, x + w + tail, 0)
    tg.addColorStop(0, rgba(col, 0.55))
    tg.addColorStop(1, rgba(col, 0))
    c.beginPath()
    rrSub(c, x + w - h, y - h * 0.38, tail + h, h * 0.76, h * 0.38)
    fillIt(c, tg)
  }
  c.beginPath()
  rrSub(c, x, y - h / 2, w, h, R)
  if (opt.lift) {
    c.shadowColor = `rgba(80,86,94,${opt.lift})`
    c.shadowBlur = h * 0.5
    c.shadowOffsetY = h * 0.15
  }
  if (kind === 'fade') {
    const fg = c.createLinearGradient(x, 0, x + w, 0)
    fg.addColorStop(0, col)
    fg.addColorStop(0.65, rgba(col, 0.9))
    fg.addColorStop(1, rgba(col, 0))
    fillIt(c, fg)
  } else fillIt(c, col)
  if (opt.lift) noShadow(c)
  if (kind === 'pill' || kind === 'brush') strokeIt(c, opt.edge ?? shade(col, kind === 'pill' ? -0.08 : -0.1), Math.max(0.8, h * (kind === 'pill' ? 0.1 : 0.07)))
  if (kind === 'strip') {
    c.beginPath()
    c.moveTo(x, y - h * 0.44)
    c.lineTo(x + w, y - h * 0.44)
    c.moveTo(x, y + h * 0.44)
    c.lineTo(x + w, y + h * 0.44)
    c.strokeStyle = shade(col, -0.07)
    c.lineWidth = Math.max(0.6, h * 0.1)
    c.stroke()
  }
  if (kind === 'brush') {
    c.save()
    c.beginPath()
    rrSub(c, x, y - h / 2, w, h, R)
    c.clip()
    // 参考的刷痕贴着上沿（从 1/5 到 4/5）和下沿（左半段），中间一道浅高光
    // 有字时刷痕淡一些，不跟字抢
    const dark = opt.streak ?? shade(col, -0.25)
    const ka = text ? 0.4 : 1
    streak(c, x + w * 0.16, y - h * 0.33, x + w * 0.86, y - h * 0.36, h * 0.2, dark, 0.9 * ka)
    streak(c, x + w * 0.2, y + h * 0.34, x + w * 0.6, y + h * 0.31, h * 0.17, dark, 0.8 * ka)
    streak(c, x + w * 0.24, y - h * 0.02, x + w * 0.94, y - h * 0.04, h * 0.2, '#FFFFFF', 0.38 * ka)
    c.restore()
  }
  if (text) line(g, text, x + h * 0.65, y + h * 0.03, { ...st, maxW: w - h * 1.3 })
  c.restore()
}

/** 实心圆（色卡圆点 / 小圆点）：弹出，外沿压一道略深的细边 */
function disc(g: G, x: number, y: number, rad: number, col: string, k: number, edge = 0.05): void {
  if (k <= 0) return
  const c = g.c
  c.beginPath()
  c.arc(x, y, Math.max(0.1, rad * eb(k)), 0, TAU)
  fillIt(c, col)
  if (edge > 0) strokeIt(c, shade(col, -edge), Math.max(0.6, rad * 0.07))
}

/** 装饰圆（04 右上）：实心圆 + 左上一道淡白高光（正圆转了看不出来，高光让「旋转」有着落） */
function ball(g: G, x: number, y: number, rad: number, col: string, k: number): void {
  if (k <= 0) return
  disc(g, x, y, rad, col, k, 0.04)
  const c = g.c
  const R = Math.max(0.1, rad * eb(k))
  c.beginPath()
  c.arc(x, y, R * 0.8, Math.PI * 1.08, Math.PI * 1.42)
  strokeIt(c, 'rgba(255,255,255,0.32)', R * 0.12)
}

/** 实心小心（07 / 12 页脚）：s = 半宽（像素） */
function heartAt(g: G, x: number, y: number, s: number, col: string, k: number, edge = 0.14): void {
  if (k <= 0) return
  const c = g.c
  const kk = eb(k)
  c.save()
  c.translate(x, y + s * 0.04)
  c.scale(kk, kk * 0.9)
  heart(c, 0, 0, s)
  fillIt(c, col)
  strokeIt(c, shade(col, -edge), Math.max(0.6, s * 0.1))
  c.restore()
}

/** 半透明胶带（两头锯齿）：x,y 中心，w,h 像素，rot 度 */
function tapeAt(g: G, x: number, y: number, w: number, h: number, rot: number, col: string, k: number): void {
  if (k <= 0) return
  const c = g.c
  const ww = w * eo(k)
  c.save()
  c.translate(x, y)
  c.rotate((rot * Math.PI) / 180)
  c.beginPath()
  c.moveTo(-ww / 2, -h / 2)
  c.lineTo(ww / 2, -h / 2)
  for (let i = 1; i <= 5; i += 1) c.lineTo(ww / 2 - (i % 2) * h * 0.1, -h / 2 + (h * i) / 5)
  c.lineTo(-ww / 2, h / 2)
  for (let i = 4; i >= 0; i -= 1) c.lineTo(-ww / 2 + (i % 2) * h * 0.1, -h / 2 + (h * i) / 5)
  c.closePath()
  c.shadowColor = 'rgba(60,80,100,0.12)'
  c.shadowBlur = h * 0.25
  c.shadowOffsetY = h * 0.06
  fillIt(c, col)
  noShadow(c)
  c.restore()
}

/**
 * 口红 / 腮红刷痕（12 色卡、07 页脚）：一层底色 + 十几根深浅不一的笔丝叠出来，两头参差。
 * p0→p1 像素，th 像素粗；w0 / w1 = 起笔 / 收笔处的粗细倍数；k 从起笔往收笔刷出来
 */
function smear(c: CanvasRenderingContext2D, p0: Pt, p1: Pt, th: number, col: string, k: number, seed: number, w0 = 1, w1 = 0.8): void {
  if (k <= 0) return
  const dx = p1[0] - p0[0]
  const dy = p1[1] - p0[1]
  const L = Math.hypot(dx, dy) || 1
  const ux = dx / L
  const uy = dy / L
  const P = (s: number, f: number): Pt => {
    const w = th * (w0 + (w1 - w0) * (s / L))
    return [p0[0] + ux * s - uy * f * w, p0[1] + uy * s + ux * f * w]
  }
  const e = L * eo(k)
  const body = Math.min(e, L * 0.8)
  c.save()
  // 实心底：起笔一头圆钝，到 8 成长度为止（后面只剩笔丝，收笔毛糙）
  c.beginPath()
  const m = 10
  for (let i = 0; i <= m; i += 1) c.lineTo(...P((body * i) / m, -0.44))
  for (let i = m; i >= 0; i -= 1) c.lineTo(...P((body * i) / m, 0.44))
  const r0 = th * w0 * 0.44
  c.arc(p0[0], p0[1], r0, Math.atan2(uy, ux) + Math.PI / 2, Math.atan2(uy, ux) + (Math.PI * 3) / 2)
  c.closePath()
  fillIt(c, rgba(col, 0.78))
  const n = 18
  for (let i = 0; i < n; i += 1) {
    const f = ((i + 0.5) / n - 0.5) * 0.92
    const s0 = hash(i, seed) * 0.1 * L
    const s1 = Math.min(e, L * (0.72 + hash(i + 20, seed) * 0.28))
    if (s1 <= s0) continue
    const tone = hash(i + 40, seed)
    c.beginPath()
    c.moveTo(...P(s0, f))
    c.lineTo(...P(s1, f * 0.9))
    c.strokeStyle = tone > 0.6 ? rgba(shade(col, 0.25), 0.5) : rgba(shade(col, -0.16 * tone), 0.55 + tone * 0.4)
    c.lineWidth = Math.max(0.6, (th / n) * 1.6)
    c.lineCap = 'round'
    c.stroke()
  }
  c.restore()
}

/** 11 照片右上角那枝叶子（参考像素，相对锚点 (360,110)）：茎 + 九片叶（叶尖、叶根、叶宽） */
const STEM11: Pt[] = [[318, 100], [340, 118], [360, 128], [382, 140], [412, 180]]
const LEAF11: Array<[Pt, Pt, number]> = [
  [[289, 77], [319, 101], 10],
  [[335, 86], [340, 118], 9],
  [[360, 88], [361, 126], 9],
  [[386, 103], [382, 138], 9],
  [[402, 116], [385, 138], 8],
  [[308, 120], [338, 118], 8],
  [[313, 150], [342, 124], 9],
  [[337, 148], [361, 132], 8],
  [[365, 145], [378, 142], 6]
]
/** 叶子一枝：a 锚点（像素），sc = 跟着主图缩放的倍数 */
function branch(g: G, r: R, a: Pt, k: number, sc = 1): void {
  if (k <= 0) return
  const c = g.c
  const P = ([x, y]: Pt): Pt => r.o(a, (x - 360) * sc, (y - 110) * sc)
  c.save()
  c.beginPath()
  STEM11.forEach((p, i) => (i ? c.lineTo(...P(p)) : c.moveTo(...P(p))))
  c.globalAlpha *= Math.min(1, k * 2)
  strokeIt(c, '#5B5A3A', r.d(2.2) * sc)
  LEAF11.forEach(([tip, base, w], i) => {
    const kk = eb(Math.min(1, Math.max(0, k * 1.6 - i * 0.07)))
    if (kk <= 0) return
    const b = P(base)
    const t0 = P(tip)
    const t: Pt = [b[0] + (t0[0] - b[0]) * kk, b[1] + (t0[1] - b[1]) * kk]
    const L = Math.hypot(t[0] - b[0], t[1] - b[1]) || 1
    const nx = (-(t[1] - b[1]) / L) * r.d(w) * sc * 1.05
    const ny = ((t[0] - b[0]) / L) * r.d(w) * sc * 1.05
    const mx = (b[0] + t[0]) / 2
    const my = (b[1] + t[1]) / 2
    c.beginPath()
    c.moveTo(...b)
    c.quadraticCurveTo(mx + nx, my + ny, ...t)
    c.quadraticCurveTo(mx - nx, my - ny, ...b)
    c.closePath()
    fillIt(c, i % 3 === 1 ? '#5E7D46' : '#4B6837')
    c.beginPath()
    c.moveTo(...b)
    c.lineTo(mx + (t[0] - mx) * 0.7, my + (t[1] - my) * 0.7)
    strokeIt(c, 'rgba(225,235,200,0.28)', r.d(0.9) * sc)
  })
  c.restore()
}

/** 页脚小字 */
const CAP = (size: number, color: string, weight = 500, x: Partial<TS> = {}): TS => ({ size, family: FONT.hei, weight, color, align: 'left', ls: 0.05, ...x })

/** 页脚一行字：x,y 起点 / 中线（像素），right = 最右能写到哪（像素） */
function cap(g: G, text: string, p: Pt, right: number, st: TS, k: number): number {
  return line(g, text, p[0], p[1], { ...st, maxW: Math.max(g.u * 6, right - p[0]) }, k)
}

/** 一串圆点（页脚）：a 第一颗圆心，dots = [相对第一颗的 dx（参考像素）, 半径（参考像素）, 颜色] */
function dotRow(o: O, g: G, r: R, a: Pt, dots: Array<[number, number, string]>, delay: number): void {
  dots.forEach(([dx, rad, col], i) => disc(g, ...r.o(a, dx, 0), r.d(rad), col, ap(o, delay + i * 0.08, 0.45)))
}

/** 左上色条上的字：默认空（原图是纯色条），填了才写 */
const STD_TAG: [string, string, string] = ['tag', '色条文字（选填）', '']

// ═══════════════════════════════════════════════════════════════════
// 01 白卡 · 上妆人像 + 右列四格（468 × 772）：左边大幅人像（口播），右列眼 / 腮红 / 唇 / 眼影盘四格，
// 右上一块浅灰占位块（写一行小字）；页脚三颗裸粉色卡 + 一行小字
// 横版：主图 11–800，右边 2 × 2 四格，灰块压在四格上方
// ═══════════════════════════════════════════════════════════════════

const D01 = deck(468, 772)
card({
  id: 'p11-makeup-col4',
  name: '白卡上妆·右列四格',
  D: D01,
  bg: '#F8F8F8',
  texts: [
    ['tag', '右上标签', 'Makeup Look'],
    ['c1', '页脚', '今日妆容 · 细节分享']
  ],
  shapes: [
    [11, 28, 324, 651],
    [328, 90, 443, 221],
    [328, 238, 443, 365],
    [328, 380, 443, 507],
    [328, 522, 443, 651]
  ],
  wideShapes: [[11, 28, 800, 600], ...grid(804, 90, 1255, 600, 2, 2, 15)],
  ex: [{ anim: 'fade' }],
  under: (o, _g, r) => slab(o, r, [1, 2, 3, 4], [8, 6, 17, 7], early(o, 0.1)),
  over: (o, g, r, t) => {
    // 右上灰块 + 一行小字。参考里灰块左端垫在主图后面：只画主图右沿往右露出来的那段（左端贴着主图、不倒圆；
    // 主图挪开了就画整块）。不用挖洞：元件挪动时挖的洞会跟着灰块一起走，对不上主图
    mod(o, 'tag', '右上标签', () => {
      const bg = pcol(o, 'tagBg', '底色', '#ECECEC')
      withK(g, early(o, 0.05), () => {
        const c = o.c
        const b: Bx = r.wd ? [776, 29, 1266, 79] : [300, 29, 454, 79]
        const [x0, y0] = r.p(b[0], b[1])
        const [x1, y1] = r.p(b[2], b[3])
        const R = Math.min(r.d(8), (y1 - y0) / 2)
        const m = cc(o, 0)
        const cut = m.y < y1 && m.b > y0 && m.r > x0 + R && m.x < x0 + R ? Math.min(m.r, x1 - R * 2) : 0
        c.beginPath()
        if (!cut) rrSub(c, x0, y0, x1 - x0, y1 - y0, R)
        else {
          c.moveTo(cut, y0)
          c.lineTo(x1 - R, y0)
          c.arcTo(x1, y0, x1, y0 + R, R)
          c.lineTo(x1, y1 - R)
          c.arcTo(x1, y1, x1 - R, y1, R)
          c.lineTo(cut, y1)
          c.closePath()
        }
        fillIt(c, bg)
      })
      const [x0, y0] = r.q([324, 54], [800, 54])
      const x1 = r.qx(454, 1266)
      line(g, t('tag'), (x0 + x1) / 2, y0, { size: r.s(15), family: FONT.en, weight: 600, color: pcol(o, 'tagInk', '字色', '#A4A4A8'), ls: 0.12, maxW: (x1 - x0) * 0.86 }, ap(o, 0.3, 0.5))
    })
    rim(o, g, [0, 1, 2, 3, 4], rimW(o, 0.5), ap(o, 0, 0.4))
    const a = r.q([49.5, 701.5], [49.5, 650])
    mod(o, 'dots', '色卡圆点', () =>
      dotRow(o, g, r, a, [
        [0, 23.5, pcol(o, 'dot1', '色卡 1', '#DEB6B0')],
        [63, 22.5, pcol(o, 'dot2', '色卡 2', '#E6CAC2')],
        [124, 23.5, pcol(o, 'dot3', '色卡 3', '#E0BEAE')]
      ], 0.35)
    )
    mod(o, 'c1', '页脚文字', () => cap(g, t('c1'), r.o(a, 173, 5), r.qx(452, 800), CAP(r.s(16), pcol(o, 'c1Ink', '字色', '#A89D9B')), ap(o, 0.6, 0.6)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 02 奶油 · 撕边街拍 + 白条五件（472 × 772）：主图上下两条撕纸边（白纸垫底），右边一条白纸条竖排五格单品；
// 页脚三颗渐小的奶茶色圆点 + 一行小字
// 横版：撕边主图 18–820（顶边同样从左往右抬高，坡缓一些），右边白板两列：上两排四件、第五件占一整排
// ═══════════════════════════════════════════════════════════════════

const D02 = deck(472, 772)
const TOP02: Pt[] = [[18, 144], [40, 131], [80, 108], [120, 89], [160, 84], [200, 73], [240, 71], [270, 68], [280, 74]]
const BOT02: Pt[] = [[280, 612], [270, 617], [240, 635], [200, 643], [160, 646], [120, 649], [80, 651], [40, 652], [18, 652]]
const MAIN02: Pt[] = [...torn(TOP02, 7, 1.4, 3), ...torn(BOT02, 7, 1.4, 5)]
const PTOP02: Pt[] = [[15, 124], [40, 116], [80, 96], [120, 78], [160, 73], [200, 67], [240, 61], [270, 45], [284, 40]]
const PBOT02: Pt[] = [[284, 627], [270, 630], [240, 646], [200, 650], [160, 652], [120, 654], [80, 656], [40, 658], [15, 661]]
const PAPER02: Pt[] = [...torn(PTOP02, 6, 2.4, 7), ...torn(PBOT02, 6, 2.2, 9)]
/** 横版：照片 x 18–280 → 18–820（白纸两头只多出原来那 3–4 px），y 74–652 → 60–600 */
const W02 = ([x, y]: Pt): Pt => [x < 18 ? x : x > 280 ? 820 + (x - 280) : 18 + ((x - 18) * 802) / 262, 60 + ((y - 74) * 540) / 578]
const MAIN02W: Pt[] = [...torn(TOP02.map(W02), 7, 1.4, 3), ...torn(BOT02.map(W02), 7, 1.4, 5)]
const PAPER02W: Pt[] = [...torn(PTOP02.map(W02), 6, 2.4, 7), ...torn(PBOT02.map(W02), 6, 2.2, 9)]
const G02 = grid(840, 76, 1251, 604, 2, 3, 7)
card({
  id: 'p11-street-torn5',
  name: '奶油街拍·撕边五件',
  D: D02,
  bg: '#F9F4F0',
  texts: [['c1', '页脚', '通勤穿搭 · 一周不重样']],
  shapes: [MAIN02, [300, 102, 443, 215], [300, 222, 443, 313], [300, 322, 443, 429], [300, 438, 443, 537], [300, 546, 443, 639]],
  wideShapes: [MAIN02W, G02[0], G02[1], G02[2], G02[3], [G02[4][0], G02[4][1], G02[5][2], G02[4][3]]],
  ex: [{ anim: 'fade' }],
  under: (o, _g, r) => {
    sheet(o, r, r.wd ? PAPER02W : PAPER02, early(o, 0, 0.4), 0.1, pcol(o, 'paper', '撕纸颜色', WHITE), follow(o, 0))
    slab(o, r, [1, 2, 3, 4, 5], [6, 6, 6, 6], early(o, 0.1), 1, -1, 0.1, pcol(o, 'strip', '白条颜色', WHITE))
  },
  over: (o, g, r, t) => {
    rim(o, g, [1, 2, 3, 4, 5], rimW(o, 0.35), ap(o, 0, 0.4))
    const a = r.q([47, 703.5], [47, 651.5])
    mod(o, 'dots', '页脚圆点', () =>
      dotRow(o, g, r, a, [
        [0, 13.5, '#E6D7CA'],
        [37.5, 9.5, '#E6D5C8'],
        [71.5, 7, '#ECE1D7']
      ], 0.35)
    )
    mod(o, 'c1', '页脚文字', () => cap(g, t('c1'), r.o(a, 99, -6), r.qx(410, 820), CAP(r.s(16), pcol(o, 'c1Ink', '字色', '#B09F90')), ap(o, 0.6, 0.6)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 03 浅卡 · 彩妆平铺 + 下排三格（474 × 772）：上面一大张平铺（顶边斜着撕掉一角、一道白撕纸），下排唇 / 眼 / 粉底三格；
// 页脚一颗灰圆 + 两行小字
// 横版：斜撕顶边的主图 20–950，三格竖排在右边
// ═══════════════════════════════════════════════════════════════════

const D03 = deck(474, 772)
const TOP03 = torn([[20, 107], [60, 102], [120, 92], [200, 82], [280, 70], [343, 61], [350, 47], [448, 44]], 7, 1.2, 11)
const MAIN03: Pt[] = roundPts([...TOP03, [448, 500], [20, 500]], 9, [TOP03.length - 1, TOP03.length, TOP03.length + 1])
const PAPER03: Pt[] = [
  ...torn([[18, 104], [60, 91], [120, 81], [200, 71], [280, 59], [343, 50], [349, 43], [450, 41]], 6, 2, 13),
  // 两侧收回到照片边上：白纸只露在顶边的撕口上（参考两侧没有白边）
  [449, 60],
  [448, 130],
  [20, 130],
  [19, 112]
]
const TOP03W = torn([[20, 107], [107, 102], [237, 92], [411, 82], [585, 70], [722, 61], [729, 47], [950, 44]], 7, 1.2, 11)
const MAIN03W: Pt[] = roundPts([...TOP03W, [950, 590], [20, 590]], 9, [TOP03W.length - 1, TOP03W.length, TOP03W.length + 1])
const PAPER03W: Pt[] = [
  ...torn([[18, 104], [107, 91], [237, 81], [411, 71], [585, 59], [722, 50], [728, 43], [952, 41]], 6, 2, 13),
  [951, 60],
  [950, 130],
  [20, 130],
  [19, 112]
]
card({
  id: 'p11-cosmetics-row3',
  name: '彩妆合集·上图下三格',
  D: D03,
  bg: '#F7F7F7',
  top: '#F6F0EF',
  texts: [
    ['c1', '页脚第一行', '平铺彩妆 · 日常必备'],
    ['c2', '页脚第二行', '眼影盘 / 口红 / 粉底液']
  ],
  shapes: [MAIN03, [20, 509, 155, 641], [164, 509, 301, 641], [312, 509, 447, 641]],
  wideShapes: [MAIN03W, ...grid(962, 44, 1254, 590, 1, 3, 9)],
  ex: [{ anim: 'fade' }],
  under: (o, _g, r) => {
    sheet(o, r, r.wd ? PAPER03W : PAPER03, early(o, 0, 0.4), 0.06, pcol(o, 'paper', '撕纸颜色', WHITE), follow(o, 0))
    slab(o, r, [1, 2, 3], [12, 6, 19, 7], early(o, 0.1))
  },
  over: (o, g, r, t) => {
    rim(o, g, [1, 2, 3], rimW(o, 0.45), ap(o, 0, 0.4))
    // 一颗灰圆 + 两行字（像头像 + 名字）：一个元件
    const a = r.q([48.5, 690.5], [48.5, 638.5])
    mod(o, 'c1', '页脚', () => {
      disc(g, ...a, r.d(24.5), pcol(o, 'dotCol', '圆点颜色', '#C2BEC0'), ap(o, 0.35, 0.45))
      const right = r.qx(440, 950)
      cap(g, t('c1'), r.o(a, 49.5, -12), right, CAP(r.s(16), pcol(o, 'c1Ink', '第一行字色', '#9D989A'), 600), ap(o, 0.55, 0.6))
      cap(g, t('c2'), r.o(a, 49.5, 12), right, CAP(r.s(14), pcol(o, 'c2Ink', '第二行字色', '#ADA9AB')), ap(o, 0.7, 0.6))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 04 浅卡 · 灰墙穿搭 + 右列三格 + 角圆（468 × 772）：主图顶边微斜，右上一颗灰蓝装饰圆（主色），右列三格；
// 页脚一大一小两颗灰点 + 一行小字
// 横版：斜顶主图 19–987，三格竖排在右边，装饰圆在三格上方
// ═══════════════════════════════════════════════════════════════════

const D04 = deck(468, 772)
card({
  id: 'p11-wall-col3',
  name: '灰墙穿搭·角圆三格',
  D: D04,
  bg: '#F9F9F9',
  a: '#C5CFDA',
  texts: [['c1', '页脚', '简约通勤 · 黑白配色']],
  // 斜顶主图是四点多边形：四个角交给 split 按「大图圆角」倒圆（roundPoly），不再在形状里写死
  shapes: [[[19, 90], [286, 71], [286, 671], [19, 671]], [300, 136, 449, 285], [300, 300, 449, 451], [300, 464, 449, 637]],
  wideShapes: [[[19, 100], [987, 52], [987, 615], [19, 615]], ...grid(1001, 136, 1261, 615, 1, 3, 14)],
  ex: [{ anim: 'fade', roundPoly: true, roundKey: 'roundMain', roundDef: RAD }],
  under: (o, _g, r) => slab(o, r, [1, 2, 3], [8, 8, 13, 9], early(o, 0.1)),
  over: (o, g, r, t) => {
    rim(o, g, [0, 1, 2, 3], rimW(o, 0.45), ap(o, 0, 0.4))
    mod(o, 'circle', '装饰圆', () => ball(g, ...r.q([376.5, 70.5], [1131, 70.5]), r.d(40.5), o.a, ap(o, 0.2, 0.5)))
    const a = r.q([47.5, 710.5], [47.5, 658.5])
    mod(o, 'dots', '页脚圆点', () =>
      dotRow(o, g, r, a, [
        [0, 13.5, '#BFBFBE'],
        [41, 8.5, '#CDCECE']
      ], 0.35)
    )
    mod(o, 'c1', '页脚文字', () => cap(g, t('c1'), r.o(a, 72.5, 0), r.qx(440, 987), CAP(r.s(16), pcol(o, 'c1Ink', '字色', '#A0A0A0')), ap(o, 0.6, 0.6)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 05 浅灰 · 毛巾护肤 + 右列三格（468 × 712）：左上一道往右淡出的白条，左边护肤人像（口播），右列面霜 / 精华 / 面膜三格；
// 页脚两行（圆点 + 一长一短两段字 / 圆点 + 一段字）
// 横版：主图 22–988，三格竖排在右边
// ═══════════════════════════════════════════════════════════════════

const D05 = deck(468, 712)
card({
  id: 'p11-towel-col3',
  name: '毛巾护肤·右列三格',
  D: D05,
  bg: '#F7F7F7',
  texts: [
    STD_TAG,
    ['c1', '页脚第一行', '温和洁面 · 泡沫按摩'],
    ['c1b', '第一行补充', 'Step 1'],
    ['c2', '页脚第二行', '补水保湿 · 修护屏障']
  ],
  shapes: [
    [22, 61, 281, 549],
    [287, 61, 442, 219],
    [287, 226, 442, 379],
    [287, 384, 442, 531]
  ],
  wideShapes: [[22, 61, 988, 557], ...grid(994, 61, 1254, 557, 1, 3, 7)],
  ex: [{ anim: 'fade' }],
  under: (o, _g, r) => slab(o, r, [1, 2, 3], [7, 7, 14, 8], early(o, 0.1)),
  over: (o, g, r, t) => {
    rim(o, g, [0, 1, 2, 3], rimW(o, 0.45), ap(o, 0, 0.4))
    // 白条压在浅灰卡上只亮几级：垫一层很淡的落影，看得出是一条
    mod(o, 'tag', '色条', () => topBar(g, ...r.t(26, 36), r.d(102), r.d(14), pcol(o, 'tagCol', '颜色', WHITE), 'fade', ap(o, 0.15, 0.5), t('tag'), '#9EA2A6', { lift: 0.16 }))
    const a = r.q([50.5, 604], [50.5, 612])
    const b = r.o(a, 0, 50)
    mod(o, 'dots', '页脚圆点', () => {
      const col = pcol(o, 'dotCol', '颜色', '#C2C4C4')
      disc(g, ...a, r.d(16), col, ap(o, 0.35, 0.45))
      disc(g, ...b, r.d(16), col, ap(o, 0.45, 0.45))
    })
    mod(o, 'c1', '页脚文字', () => {
      const p1 = r.o(a, 37.5, 0.5)
      const w1 = cap(g, t('c1'), p1, r.qx(380, 800), CAP(r.s(16), pcol(o, 'c1Ink', '字色', '#999EA2'), 600), ap(o, 0.55, 0.6))
      cap(g, t('c1b'), [p1[0] + w1 + r.d(14), p1[1]], r.qx(452, 988), CAP(r.s(14), '#B4B8BC', 500, { family: FONT.en }), ap(o, 0.7, 0.5))
      cap(g, t('c2'), r.o(b, 37.5, 0.5), r.qx(440, 988), CAP(r.s(15), '#A9ADB1'), ap(o, 0.75, 0.6))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 06 白卡 · 街拍 + 错落单品卡（472 × 712）：左边街拍（口播），右边四张浅灰单品卡上下错落（开衫 / 背心 / 长裙 / 包鞋墨镜）；
// 页脚三颗渐小的灰点 + 一行小字
// 横版：主图 26–820，四张单品卡 2 × 2 错落
// ═══════════════════════════════════════════════════════════════════

const D06 = deck(472, 712)
card({
  id: 'p11-street-stagger',
  name: '街拍穿搭·错落单品',
  D: D06,
  bg: '#F8F7F6',
  texts: [['c1', '页脚', '街拍穿搭 · 单品清单']],
  shapes: [
    [26, 44, 260, 632],
    [290, 48, 435, 181],
    [287, 187, 432, 297],
    [283, 303, 430, 460],
    [283, 465, 425, 633]
  ],
  wideShapes: [
    [26, 44, 820, 640],
    [850, 48, 1042, 322],
    [1052, 56, 1243, 300],
    [842, 332, 1036, 640],
    [1046, 310, 1236, 633]
  ],
  ex: [{ anim: 'fade' }, { anim: 'slideright' }, { anim: 'slideright' }, { anim: 'slideright' }, { anim: 'slideright' }],
  under: (o, _g, r) => slab(o, r, [1, 2, 3, 4], [9, 8, 15, 7], early(o, 0.1), 0.6),
  over: (o, g, r, t) => {
    rim(o, g, [0, 1, 2, 3, 4], rimW(o, 0.4), ap(o, 0, 0.4))
    const a = r.q([41.5, 662.5], [41.5, 670.5])
    mod(o, 'dots', '页脚圆点', () =>
      dotRow(o, g, r, a, [
        [0, 14, '#C0BEBC'],
        [40, 11.5, '#D4D3D2'],
        [78, 9.5, '#DBD8D9']
      ], 0.35)
    )
    mod(o, 'c1', '页脚文字', () => cap(g, t('c1'), r.o(a, 110.5, 0), r.qx(440, 820), CAP(r.s(16), pcol(o, 'c1Ink', '字色', '#A3A09D')), ap(o, 0.6, 0.6)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 07 浅粉 · 托腮人像 + 右列四格（474 × 712）：左上粉色刷痕胶囊，左边人像（口播），右列唇 / 眼 / 腮红 / 亮片四格；
// 页脚粉圆 + 实心小心 + 一行字（字下垫一道粉笔刷）
// 横版：主图 28–830，右边 2 × 2 四格
// ═══════════════════════════════════════════════════════════════════

const D07 = deck(474, 712)
card({
  id: 'p11-blush-col4',
  name: '粉调唇颊·右列四格',
  D: D07,
  bg: '#FCF5F6',
  a: '#F0C3C9',
  texts: [STD_TAG, ['c1', '页脚', '约会粉嫩妆']],
  shapes: [
    [28, 62, 313, 594],
    [321, 64, 448, 198],
    [321, 206, 448, 346],
    [321, 356, 448, 490],
    [321, 500, 448, 594]
  ],
  wideShapes: [[28, 62, 830, 602], ...grid(838, 64, 1254, 602, 2, 2, 8)],
  ex: [{ anim: 'fade' }],
  under: (o, _g, r) => slab(o, r, [1, 2, 3, 4], [7, 8, 14, 8], early(o, 0.1), 0.5),
  over: (o, g, r, t) => {
    rim(o, g, [0, 1, 2, 3, 4], rimW(o, 0.45), ap(o, 0, 0.4))
    mod(o, 'tag', '色条', () => topBar(g, ...r.t(28, 34.5), r.d(134), r.d(15), o.a, 'brush', ap(o, 0.15, 0.6), t('tag'), '', { streak: mix(o.a, '#B8505E', 0.6) }))
    const a = r.q([52.5, 643.5], [52.5, 651.5])
    mod(o, 'dots', '页脚圆点', () => {
      disc(g, ...a, r.d(22), shade(o.a, -0.08), ap(o, 0.35, 0.45))
      heartAt(g, ...r.o(a, 57.5, 1.5), r.d(10), shade(o.a, 0.08), ap(o, 0.45, 0.4), 0.2)
    })
    // 粉色笔刷（参考 120→256：左端细、往右粗，下沿深一道）上写一行字，字长了笔刷跟着加长
    mod(o, 'c1', '页脚文字', () => {
      const p = r.o(a, 75.5, -1)
      const st = CAP(r.s(15), shade(o.a, -0.38), 600)
      const right = r.qx(455, 830)
      const tw = Math.min(textW(g, t('c1'), st), right - p[0])
      const x0 = r.o(a, 67.5, 0)[0]
      const x1 = Math.min(right, Math.max(r.o(a, 203.5, 0)[0], p[0] + tw + r.d(26)))
      const kS = ap(o, 0.5, 0.6)
      smear(g.c, [x0, p[1] + r.d(4)], [x1, p[1] - r.d(3)], r.d(19), shade(o.a, 0.35), kS, 7, 0.2, 1)
      smear(g.c, [x0 + r.d(28), p[1] + r.d(9)], [x1 - r.d(10), p[1] + r.d(5)], r.d(4.5), shade(o.a, -0.15), kS, 9, 0.4, 1)
      cap(g, t('c1'), p, right, st, ap(o, 0.65, 0.6))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 08 浅蓝灰 · 牛仔街拍 + 右列四格（468 × 712）：左上浅灰蓝描边胶囊，左边街拍（口播），右列 T 恤 / 牛仔裤 / 包 / 鞋四格；
// 页脚一浅一深两颗蓝点（深的读主色）+ 一行小字
// 横版：主图 23–819，右边 2 × 2 四格
// ═══════════════════════════════════════════════════════════════════

const D08 = deck(468, 712)
card({
  id: 'p11-denim-col4',
  name: '牛仔街拍·右列四格',
  D: D08,
  bg: '#F4F6F8',
  a: '#9DB6D1',
  texts: [STD_TAG, ['c1', '页脚', '牛仔阔腿 · 基础百搭']],
  shapes: [
    [23, 62, 271, 614],
    [301, 66, 441, 201],
    [301, 213, 441, 346],
    [301, 358, 441, 485],
    [301, 494, 441, 598]
  ],
  wideShapes: [[23, 62, 819, 622], ...grid(849, 66, 1253, 606, 2, 2, 12)],
  ex: [{ anim: 'fade' }],
  under: (o, _g, r) => slab(o, r, [1, 2, 3, 4], [23, 10, 17, 8], early(o, 0.1), 0.65),
  over: (o, g, r, t) => {
    rim(o, g, [0, 1, 2, 3, 4], rimW(o, 0.45), ap(o, 0, 0.4))
    mod(o, 'tag', '色条', () => topBar(g, ...r.t(26, 38), r.d(125), r.d(14), pcol(o, 'tagCol', '颜色', '#DCE2E9'), 'pill', ap(o, 0.15, 0.5), t('tag'), '#7D90A6'))
    const a = r.q([45.5, 657.5], [45.5, 665.5])
    mod(o, 'dots', '页脚圆点', () =>
      dotRow(o, g, r, a, [
        [0, 13.5, '#D0DBE6'],
        [40, 11.5, o.a]
      ], 0.35)
    )
    mod(o, 'c1', '页脚文字', () => cap(g, t('c1'), r.o(a, 74.5, -1), r.qx(440, 819), CAP(r.s(16), shade(o.a, -0.3)), ap(o, 0.6, 0.6)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 09 白卡 · 口红平铺 + 下排四格试色（468 × 708）：上面一大张口红平铺，下排四格唇色；页脚深红 / 豆沙 / 裸粉三颗色卡 + 一行小字
// 横版：主图 34–778，四格试色 2 × 2 排在右边
// ═══════════════════════════════════════════════════════════════════

const D09 = deck(468, 708)
card({
  id: 'p11-lipstick-row4',
  name: '口红试色·下排四格',
  D: D09,
  bg: '#F6F6F6',
  texts: [['c1', '页脚', '热门色号 · 四色试色']],
  shapes: [
    [34, 48, 425, 476],
    [34, 495, 131, 591],
    [136, 495, 233, 591],
    [237, 495, 331, 591],
    [336, 495, 425, 591]
  ],
  wideShapes: [[34, 48, 778, 603], ...grid(797, 48, 1237, 603, 2, 2, 10)],
  ex: [{ anim: 'fade' }],
  under: (o, _g, r) => slab(o, r, [1, 2, 3, 4], [8, 7, 9, 7], early(o, 0.1), 0.65),
  over: (o, g, r, t) => {
    rim(o, g, [0, 1, 2, 3, 4], rimW(o, 0.45), ap(o, 0, 0.4))
    const a = r.q([47.5, 645.5], [47.5, 657.5])
    mod(o, 'dots', '色卡圆点', () =>
      dotRow(o, g, r, a, [
        [0, 17.5, pcol(o, 'dot1', '色卡 1', '#98534A')],
        [48, 17.5, pcol(o, 'dot2', '色卡 2', '#CA9F93')],
        [96, 17.5, pcol(o, 'dot3', '色卡 3', '#F0DAD3')]
      ], 0.35)
    )
    mod(o, 'c1', '页脚文字', () => cap(g, t('c1'), r.o(a, 136.5, 1), r.qx(440, 778), CAP(r.s(16), pcol(o, 'c1Ink', '字色', '#A89997')), ap(o, 0.6, 0.6)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 10 浅蓝 · 海边度假 · 胶带斜照 + 右列四格（472 × 708）：左上一道浅蓝淡出条，主图是一张白边撕纸斜照（顶边斜撕、顶上一截蓝胶带，
// 口播位），右列草帽 / 白裙 / 草编包 / 凉鞋四格；页脚蓝圆（主色）+ 小点 + 一行小字
// 横版：横向的斜照 24–796（顶边照样斜撕、胶带贴在顶边左三分之一），右边 2 × 2 四格
// ═══════════════════════════════════════════════════════════════════

const D10 = deck(472, 708)
const MAIN10: Pt[] = [...torn([[24, 139], [292, 91]], 9, 0.6, 17), [297, 577], [38, 587]]
const PAPER10: Pt[] = [...torn([[17, 119], [290, 64], [302, 68], [304, 600], [27, 604], [17, 119]], 7, 1.4, 19)]
const MAIN10W: Pt[] = [...torn([[24, 150], [790, 82]], 9, 0.6, 17), [796, 590], [38, 600]]
const PAPER10W: Pt[] = [...torn([[17, 130], [788, 55], [800, 59], [803, 613], [27, 617], [17, 130]], 7, 1.4, 19)]
card({
  id: 'p11-beach-tape',
  name: '海边度假·胶带斜照',
  D: D10,
  bg: '#F1F6F8',
  a: '#BBC7D2',
  texts: [STD_TAG, ['c1', '页脚', '海边度假 · 穿搭灵感']],
  shapes: [MAIN10, [313, 91, 434, 201], [313, 214, 434, 334], [313, 343, 434, 461], [313, 471, 434, 590]],
  wideShapes: [MAIN10W, ...grid(829, 91, 1242, 598, 2, 2, 13)],
  ex: [{ anim: 'fade' }],
  under: (o, _g, r) => {
    sheet(o, r, r.wd ? PAPER10W : PAPER10, early(o, 0, 0.4), 0.16, pcol(o, 'paper', '相纸颜色', WHITE), follow(o, 0))
    slab(o, r, [1, 2, 3, 4], [7, 7, 12, 8], early(o, 0.1), 0.6)
  },
  over: (o, g, r, t) => {
    rim(o, g, [1, 2, 3, 4], rimW(o, 0.45), ap(o, 0, 0.4))
    mod(o, 'tag', '色条', () => topBar(g, ...r.t(24, 39.5), r.d(133), r.d(27), pcol(o, 'tagCol', '颜色', '#D5E3EE'), 'fade', ap(o, 0.1, 0.5), t('tag'), '#6F8BA6'))
    // 胶带贴在斜照顶边上：跟着主图挪
    mod(o, 'tape', '胶带', () => {
      const f = follow(o, 0)
      tapeAt(g, ...f.at(r.q([140, 84], [353, 87])), r.d(124) * f.s, r.d(30) * f.s, r.wd ? -9 : -14.6, rgba(pcol(o, 'tapeCol', '颜色', '#C0D2DE'), 0.86), ap(o, 0.3, 0.45))
    })
    const a = r.q([50.5, 649.5], [50.5, 661.5])
    mod(o, 'dots', '页脚圆点', () => {
      disc(g, ...a, r.d(22), o.a, ap(o, 0.35, 0.45))
      disc(g, ...r.o(a, 52, -1.5), r.d(10.5), '#BCCEDD', ap(o, 0.45, 0.45))
    })
    mod(o, 'c1', '页脚文字', () => cap(g, t('c1'), r.o(a, 83.5, -1), r.qx(440, 796), CAP(r.s(16), shade(o.a, -0.38)), ap(o, 0.6, 0.6)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 11 浅卡 · 鼠尾草护肤 · 上图下三格（474 × 708）：顶上一条鼠尾草直角色条（主色），上面一大张护肤静物（几片叶子冒出照片顶边），
// 下排面霜 / 素颜 / 手部三格；页脚灰绿圆 + 两行小字
// 横版：主图 34–968（叶子还在主图右上角），三格竖排在右边
// ═══════════════════════════════════════════════════════════════════

const D11 = deck(474, 708)
card({
  id: 'p11-sage-row3',
  name: '鼠尾草护肤·上图下三格',
  D: D11,
  bg: '#F7F8F7',
  a: '#C1CBC3',
  texts: [STD_TAG, ['c1', '页脚第一行', '护肤好物 · 温和不刺激'], ['c2', '页脚第二行', '精华 · 面霜 · 化妆镜']],
  shapes: [
    [34, 104, 436, 428],
    [36, 441, 171, 574],
    [178, 441, 305, 574],
    [311, 441, 439, 574]
  ],
  wideShapes: [[34, 104, 968, 590], ...grid(975, 104, 1245, 590, 1, 3, 7)],
  ex: [{ anim: 'fade' }],
  under: (o, _g, r) => slab(o, r, [1, 2, 3], [10, 7, 9, 7], early(o, 0.1), 0.6),
  over: (o, g, r, t) => {
    rim(o, g, [0, 1, 2, 3], rimW(o, 0.45), ap(o, 0, 0.4))
    mod(o, 'tag', '色条', () => topBar(g, ...r.t(26, 52.5), r.d(229), r.d(25), o.a, 'strip', ap(o, 0.1, 0.6), t('tag'), '#5E6D62'))
    // 照片右上角那枝叶子（参考里一半冒出照片顶边）：组内按单位排，换画幅不变形；跟着主图挪
    mod(o, 'leaf', '叶子', () => {
      const f = follow(o, 0)
      branch(g, r, f.at(r.q([360, 110], [892, 110])), ap(o, 0.35, 0.9), f.s)
    })
    const a = r.q([55.5, 624.5], [55.5, 636.5])
    mod(o, 'c1', '页脚', () => {
      disc(g, ...a, r.d(22.5), shade(o.a, 0.25), ap(o, 0.35, 0.45))
      const right = r.qx(445, 968)
      cap(g, t('c1'), r.o(a, 46.5, -12), right, CAP(r.s(16), shade(o.a, -0.42), 600), ap(o, 0.55, 0.6))
      cap(g, t('c2'), r.o(a, 46.5, 12), right, CAP(r.s(14), shade(o.a, -0.25)), ap(o, 0.7, 0.6))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 12 薰衣草 · 眼妆人像 + 右列四格（468 × 708）：左上紫色刷痕胶囊（主色），左边人像（口播），右列三格眼妆 + 第四格；
// 第四格是一格真的素材格，没放素材时露出原图那张白卡上三道口红刷痕（画在底层、格子下面）；页脚紫心 + 小点 + 两行紫字
// 横版：主图 26–832，右边 2 × 2 四格
// ═══════════════════════════════════════════════════════════════════

/** 12 第 4 格的占位刷痕（参考卡里这一格是 311,466 – 437,590）：裸 / 豆沙 / 红三道斜刷 */
const SW12: Array<[Pt, Pt, number, string]> = [
  [[330, 500], [404, 470], 36, '#DDAA90'],
  [[330, 540], [440, 488], 36, '#A9827C'],
  [[346, 578], [428, 532], 34, '#C45F57']
]
/** 第 i 格没放素材时露出来的占位：白卡 + 三道刷痕，跟着这一格的位置 / 大小（刷痕按格子比例落位，粗细按格子比参考格大了多少） */
function swatchSlot(o: O, g: G, r: R, i: number): void {
  const q = cc(o, i)
  const c = o.c
  const rad = cellRad(o, i)
  const P = ([x, y]: Pt): Pt => [q.x + ((x - 311) / 126) * q.w, q.y + ((y - 466) / 124) * q.h]
  const sk = Math.min(q.w / Math.max(1e-6, r.dx(126)), q.h / Math.max(1e-6, r.dy(124)))
  withK(g, early(o, 0.2), () => {
    c.save()
    c.beginPath()
    rrSub(c, q.x, q.y, q.w, q.h, rad)
    c.shadowColor = 'rgba(120,100,150,0.08)'
    c.shadowBlur = r.d(6)
    c.shadowOffsetY = r.d(1.5)
    fillIt(c, '#FFFFFF')
    c.restore()
  })
  c.save()
  c.beginPath()
  rrSub(c, q.x, q.y, q.w, q.h, rad)
  c.clip()
  SW12.forEach(([p0, p1, th, col], j) => smear(c, P(p0), P(p1), r.d(th) * sk, col, ap(o, 0.3 + j * 0.12, 0.5), 5 + j * 3, 1, 0.72))
  c.restore()
}

const D12 = deck(468, 708)
card({
  id: 'p11-lavender-eyes',
  name: '薰衣草眼妆·右列四格',
  D: D12,
  bg: '#FAF6FC',
  a: '#BFB4E2',
  texts: [STD_TAG, ['c1', '页脚第一行', '电眼妆教程'], ['c2', '页脚第二行', '三步画出深邃眼妆']],
  shapes: [
    [26, 92, 301, 590],
    [311, 87, 437, 206],
    [311, 213, 437, 331],
    [311, 338, 437, 456],
    [311, 466, 437, 590]
  ],
  wideShapes: [[26, 92, 832, 602], ...grid(842, 87, 1249, 602, 2, 2, 7)],
  ex: [{ anim: 'fade' }],
  under: (o, g, r) => {
    slab(o, r, [1, 2, 3, 4], [7, 7, 13, 8], early(o, 0.1), 0.55)
    swatchSlot(o, g, r, 4)
  },
  over: (o, g, r, t) => {
    rim(o, g, [0, 1, 2, 3, 4], rimW(o, 0.45), ap(o, 0, 0.4))
    mod(o, 'tag', '色条', () =>
      topBar(g, ...r.t(28, 68.5), r.d(130), r.d(15), o.a, 'brush', ap(o, 0.15, 0.6), t('tag'), '', { streak: mix(o.a, '#2A1F8F', 0.62), edge: mix(o.a, '#4A3FB0', 0.35) })
    )
    const a = r.q([48.75, 636], [48.75, 648])
    mod(o, 'dots', '页脚心形', () => {
      heartAt(g, ...a, r.d(16), shade(o.a, 0.12), ap(o, 0.35, 0.45))
      disc(g, ...r.o(a, 41.25, 0), r.d(9), o.a, ap(o, 0.45, 0.45), 0.12)
    })
    mod(o, 'c1', '页脚文字', () => {
      const right = r.qx(440, 832)
      cap(g, t('c1'), r.o(a, 70.25, -14), right, CAP(r.s(16), shade(o.a, -0.38), 600), ap(o, 0.55, 0.6))
      cap(g, t('c2'), r.o(a, 70.25, 9), right, CAP(r.s(14), shade(o.a, -0.22)), ap(o, 0.7, 0.6))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 13 白卡 · 对镜自拍 + 右列四格（468 × 712）：左边对镜自拍（口播），右列卫衣 / 牛仔裤 / 包 / 鞋四格；页脚灰圆 + 小点 + 一行小字
// 横版：主图 30–816，右边 2 × 2 四格
// ═══════════════════════════════════════════════════════════════════

const D13 = deck(468, 712)
card({
  id: 'p11-mirror-col4',
  name: '对镜自拍·右列四格',
  D: D13,
  bg: '#F8F8F8',
  texts: [['c1', '页脚', '对镜穿搭 · OOTD']],
  shapes: [
    [30, 48, 278, 577],
    [304, 46, 438, 166],
    [304, 174, 438, 318],
    [304, 326, 438, 439],
    [304, 447, 438, 560]
  ],
  wideShapes: [[30, 48, 816, 585], ...grid(842, 46, 1250, 568, 2, 2, 8)],
  ex: [{ anim: 'fade' }],
  under: (o, _g, r) => slab(o, r, [1, 2, 3, 4], [8, 6, 14, 8], early(o, 0.1), 0.6),
  over: (o, g, r, t) => {
    rim(o, g, [0, 1, 2, 3, 4], rimW(o, 0.45), ap(o, 0, 0.4))
    const a = r.q([52.5, 629.5], [52.5, 637.5])
    mod(o, 'dots', '页脚圆点', () =>
      dotRow(o, g, r, a, [
        [0, 21, pcol(o, 'dotCol', '颜色', '#9F9E9D')],
        [48, 8, '#CECECE']
      ], 0.35)
    )
    mod(o, 'c1', '页脚文字', () => cap(g, t('c1'), r.o(a, 75.5, 0), r.qx(430, 816), CAP(r.s(16), pcol(o, 'c1Ink', '字色', '#9A9A9A')), ap(o, 0.6, 0.6)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 14 浅粉 · 护肤 L 形七格（472 × 712）：左上粉胶囊（主色），左上大图（敷面膜人像，口播）+ 右列三格 + 下排三格；
// 页脚粉圆 + 两颗小点 + 一行小字
// 横版：主图 27–747，六格 2 列 × 3 排在右边
// ═══════════════════════════════════════════════════════════════════

const D14 = deck(472, 712)
card({
  id: 'p11-skincare-l7',
  name: '粉调护肤·L形七格',
  D: D14,
  bg: '#FAF3F3',
  a: '#E9BCBD',
  texts: [STD_TAG, ['c1', '页脚', '早晚护肤 · 敷出水光肌']],
  shapes: [
    [27, 69, 292, 468],
    [305, 69, 440, 199],
    [305, 208, 440, 333],
    [305, 338, 440, 468],
    [27, 481, 161, 594],
    [168, 481, 293, 594],
    [306, 481, 441, 594]
  ],
  wideShapes: [[27, 69, 747, 602], ...grid(760, 69, 1249, 602, 2, 3, 9)],
  ex: [{ anim: 'fade' }],
  under: (o, _g, r) => slab(o, r, [0, 1, 2, 3, 4, 5, 6], [7, 7, 13, 8], early(o, 0.1), 0.45),
  over: (o, g, r, t) => {
    rim(o, g, [0, 1, 2, 3, 4, 5, 6], rimW(o, 0.45), ap(o, 0, 0.4))
    mod(o, 'tag', '色条', () => topBar(g, ...r.t(28, 44.5), r.d(124), r.d(15), o.a, 'brush', ap(o, 0.15, 0.6), t('tag'), '', { streak: mix(o.a, '#B8505E', 0.5) }))
    const a = r.q([47.5, 644.5], [47.5, 652.5])
    mod(o, 'dots', '页脚圆点', () =>
      dotRow(o, g, r, a, [
        [0, 17, shade(o.a, -0.03)],
        [42, 11.5, shade(o.a, 0.38)],
        [77, 8.5, shade(o.a, 0.42)]
      ], 0.35)
    )
    mod(o, 'c1', '页脚文字', () => cap(g, t('c1'), r.o(a, 110.5, 0), r.qx(445, 747), CAP(r.s(16), shade(o.a, -0.38)), ap(o, 0.6, 0.6)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 15 浅蓝 · 蓝白穿搭 + 白底板右列四格（474 × 712）：左上浅蓝描边胶囊，左边穿搭（口播），右边一块白底板上四格单品；
// 页脚蓝圆（主色）+ 小点 + 一行小字
// 横版：主图 29–821，白底板上 2 × 2 四格
// ═══════════════════════════════════════════════════════════════════

const D15 = deck(474, 712)
card({
  id: 'p11-blue-col4',
  name: '浅蓝穿搭·右列四格',
  D: D15,
  bg: '#F3F7FB',
  a: '#AEC5E2',
  texts: [STD_TAG, ['c1', '页脚', '蓝白配色 · 清爽一夏']],
  shapes: [
    [29, 52, 270, 571],
    [293, 63, 438, 180],
    [293, 188, 438, 305],
    [293, 313, 438, 425],
    [293, 433, 438, 555]
  ],
  wideShapes: [[29, 52, 821, 579], ...grid(844, 63, 1244, 563, 2, 2, 8)],
  ex: [{ anim: 'fade' }],
  under: (o, _g, r) => slab(o, r, [1, 2, 3, 4], [14, 9, 9, 7], early(o, 0.1), 0.95, 1, 0.05, pcol(o, 'board', '底板颜色', WHITE)),
  over: (o, g, r, t) => {
    rim(o, g, [0, 1, 2, 3, 4], rimW(o, 0.45), ap(o, 0, 0.4))
    mod(o, 'tag', '色条', () =>
      topBar(g, ...r.t(28, 29.5), r.d(89), r.d(15), shade(o.a, 0.45), 'pill', ap(o, 0.15, 0.5), t('tag'), shade(o.a, -0.4), { edge: shade(o.a, -0.06) })
    )
    const a = r.q([56.5, 622.5], [56.5, 630.5])
    mod(o, 'dots', '页脚圆点', () => {
      disc(g, ...a, r.d(24.5), o.a, ap(o, 0.35, 0.45))
      disc(g, ...r.o(a, 54, 1), r.d(10.5), shade(o.a, 0.3), ap(o, 0.45, 0.45))
    })
    mod(o, 'c1', '页脚文字', () => cap(g, t('c1'), r.o(a, 83.5, 2), r.qx(445, 821), CAP(r.s(16), shade(o.a, -0.38)), ap(o, 0.6, 0.6)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 16 浅粉 · 梳妆台 · 上图下三格（468 × 712）：左上粉胶囊（主色），上面一大张梳妆台（主图，第 0 格），下排唇 / 肌肤 / 眼妆三格；
// 页脚粉圆 + 一行小字
// 横版：主图 27–968，三格竖排在右边
// ═══════════════════════════════════════════════════════════════════

const D16 = deck(468, 712)
card({
  id: 'p11-vanity-row3',
  name: '粉调梳妆台·上图下三格',
  D: D16,
  bg: '#FBF3F3',
  a: '#EBBFC3',
  texts: [STD_TAG, ['c1', '页脚', '我的梳妆台 · 日常好物']],
  shapes: [
    [27, 64, 436, 472],
    [28, 484, 157, 599],
    [163, 484, 292, 599],
    [299, 484, 435, 599]
  ],
  wideShapes: [[27, 64, 968, 607], ...grid(977, 64, 1247, 607, 1, 3, 8)],
  ex: [{ anim: 'fade' }],
  under: (o, _g, r) => slab(o, r, [1, 2, 3], [8, 7, 9, 7], early(o, 0.1), 0.55),
  over: (o, g, r, t) => {
    rim(o, g, [0, 1, 2, 3], rimW(o, 0.45), ap(o, 0, 0.4))
    mod(o, 'tag', '色条', () => topBar(g, ...r.t(31, 40.5), r.d(110), r.d(15), o.a, 'brush', ap(o, 0.15, 0.6), t('tag'), '', { streak: mix(o.a, '#C9606E', 0.35) }))
    const a = r.q([54.5, 649.5], [54.5, 657.5])
    mod(o, 'c1', '页脚', () => {
      disc(g, ...a, r.d(22), shade(o.a, -0.1), ap(o, 0.35, 0.45))
      cap(g, t('c1'), r.o(a, 45.5, 0), r.qx(440, 968), CAP(r.s(16), shade(o.a, -0.4)), ap(o, 0.6, 0.6))
    })
  }
})
