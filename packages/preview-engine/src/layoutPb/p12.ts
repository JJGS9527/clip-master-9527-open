/**
 * 排版 · 莫兰迪故事卡（「莫兰迪风社交媒体故事模板拼贴板」20 款，P12）：浅灰白卡片底 + 柔和投影的 UI 线框风（社交 App 故事页）——
 * 故事进度条 + •••、莫兰迪色编号圆串在细竖线上、VS 白圆、彩色胶囊、色卡圆点、手写卷线、圆环节点时间线、聊天气泡 + 输入栏、
 * 圆环图标按钮（购物袋 / 盾牌 / 货车）、白引号、滑块指示、播放器（进度条 + 快退 / 暂停 / 快进）、圆环图标清单、声波、feed 行卡、
 * 磨砂玻璃底栏、左上「• ——」小页眉。
 * 原图没有真字：灰色占位条全部换成可改的小字（字号 ≈ 占位条高、左端 = 占位条左端），小页眉那根短条也是字；
 * 没有占位条的地方不加字（只有 04 两颗彩色胶囊写了短标签）。
 *
 * 量法：坐标写参考卡放大 2 倍后的像素（列宽 488 / 492 / 492 / 490，排高 740 / 652 / 632 / 490 / 436，裁图 _tmp_pb/p12/cNN.png），
 * 卡宽 = 100 单位，颜色是在原图上取的色（编号圆 / VS 胶囊 / 色卡比说明里的五个莫兰迪色略亮，按取色）。
 * 矮卡怎么放：参考卡都比 9:16 矮（第 1–3 排宽高比 0.66–0.78，第 4、5 排接近方形 / 横长），照片格不按画面比例拉高，
 * 整张卡（照片格 + 元件）当成一组等比缩放、放在画面正中：
 * - 照片格全是 iso 格、锚点都是画面中心（splitRef adaptCells 对 iso 格只挪中心、形状按「参考框」量），9:16 卡宽 = 画面宽、
 *   上下多出来的高度平分留空（第 4、5 排上下各空 ≈ 1/4）；方屏整组 ≈ 0.87 倍；
 * - 元件走同一套映射（mapOf：参考像素 → 画面像素），照片都是参考的宽高比，字和元件跟着照片走，不压字、不出框。
 * 横屏（宽 > 高 × 1.15）每款另有一套横向构图（wide：画面 = 宽 W·16/9 × 高 W 参考像素，参考像素和竖屏一样大），铺满画面：
 * 上大下三 → 左大图 + 右侧三格一列、三层拼 → 左宽图 + 右两格、编号清单 → 横排、VS → 两张大图并排、照片墙 → 横向错落、
 * 聊天 / 图标清单 → 左边一扇口播窗 + 右边对话 / 清单（hostWide）、播放器 → 宽屏播放器……
 * - 照片格用 cellsWide（普通比例格；斜放的照片格 split 一律按参考框量形状，wideCells 换算好）；
 * - 元件走 mapWide：位置按画面比例（x 按宽、y 按高），尺寸按 S = min(画面宽 / 构图宽, 画面高 / 构图高)；16:9 正好等比，
 *   4:3 之类的横屏一组元件用 r.at(锚点) 排（锚点按比例落位、组内等比），字和它的底块不会散开。
 * 照片圆角：分组圆角（rounds：「大图圆角」「小格圆角」，只有一种格子的款只有「图片圆角」），值是画面短边 %，默认按参考量
 * （参考像素 / 卡宽）；参考里那道 1.5 像素白边、没放素材时的浅灰占位块都按 cellRad 跟着圆角走。
 * 原图没有照片的两款（10 聊天、16 图标清单）：整屏口播垫底 + 一层半透明卡片色（frost），口播淡淡透出来，气泡 / 图标压在上面。
 * 人物照（01 托腮、05 侧脸、08 仰望、14 背影、18 耳机）是第 0 格 = 口播位；20 全屏日落是整屏口播 host()，元件按画面上 / 中 / 下贴。
 * 元件（mod）：页眉、页脚、故事进度条、编号清单、VS、胶囊、播放器控件、气泡组……各自一个；照片白边 / 白底 / 内卡跟着图片格，不做元件。
 * 每款都有「卡片底色」（没照片的款是半透明罩层的颜色），另有几个这一款自己的小参数（字色、线色、控件色……）。
 */
import { numParam } from '../motionParams'
import { TAU, clamp, heart, rgba, rrSub } from '../stickerPack/kit'
import { type G, type Ico, type Pt, type TS, FONT, WHITE, eb, ico, line, noShadow, quote, strokeIt, textW, trimPath } from './els'
import { type O, type RefCell, type T, ap, cell, cellRad, host, listOf, mod, pairsOf, pb, pcol, pnum, withK } from './kit'

type C = CanvasRenderingContext2D

// ═══════════════════════════════════════════════════════════════════
// 颜色
// ═══════════════════════════════════════════════════════════════════

/** 卡片底（取色 #F4F7F8–#F6F8FA） */
const BG = '#F5F7F9'
/** 没放素材的照片格 */
const PH = '#E6EAEF'
/** 深色线稿 / 数字 / 图标 */
const NAVY = '#22304A'
/** 占位条换成的字：主 / 次 / 小页眉 */
const TXT = '#738398'
const TXT2 = '#9AA7B6'
const HD = '#8F9FB2'
/** 照片外那道白边 */
const EDGE = 'rgba(255,255,255,0.95)'

// ═══════════════════════════════════════════════════════════════════
// 量法：参考像素 → 画面像素（和 adaptCells 对 iso 格的算法一致）
// ═══════════════════════════════════════════════════════════════════

const AS = 9 / 16
/** 通用「圆角」默认值（照片格都带 roundKey，按分组圆角倒圆，不吃它；留着是为了老工程的参数默认不变） */
const ROUND = 0.01
/** 横屏口播窗的圆角（画面短边 %） */
const HOST_ROUND = 2.4

/** adaptCells 给 pb 族 iso 格量形状用的「参考框」宽：9:16 = 画面宽，方屏 ≈ 0.65 画面宽，16:9 ≈ 0.42 画面宽 */
function refW(w: number, h: number): number {
  const wd = Math.sqrt(w * h * AS)
  const hd = Math.sqrt((w * h) / AS)
  const hc = Math.min(h, w / AS)
  return wd * Math.sqrt(Math.min(1, hc / Math.max(1, hd)))
}
/** 横屏（用 cellsWide 那套格子 + 横向构图） */
const wideOf = (o: O): boolean => o.w > o.h * 1.15
/** 横向构图的宽（参考像素）：高 = 卡宽 W（参考像素和竖屏一样大），宽 = W·16/9 */
const wideW = (W: number): number => (W * 16) / 9

type R = {
  /** 参考像素 → 画面像素的倍数 */
  S: number
  p: (x: number, y: number) => Pt
  x: (x: number) => number
  y: (y: number) => number
  /** 参考长度 → 画面像素（排版距离，不乘「装饰字号」） */
  d: (px: number) => number
  /** 参考长度 → 画面像素（元件尺寸，乘「装饰字号」） */
  z: (px: number) => number
  /** 参考长度 → 单位（字号 / 线稿尺寸；g.u 已乘「装饰字号」） */
  s: (px: number) => number
  /** 横向构图（坐标是 wide 那套） */
  wide: boolean
  /**
   * 一组元件的映射：锚点 (x, y) 按画面比例落位，组内按 S 等比排（4:3 这类横屏里字和底块不散开）。
   * 竖屏 / 方屏整张卡本来就等比，就是自己；16:9 和顶层映射一样。
   */
  at: (x: number, y: number) => R
}

/** 竖屏取 a、横向构图取 b */
const lay = <V>(r: R, a: V, b: V): V => (r.wide ? b : a)

/** 参考卡（W × H 参考像素）整组等比缩放、放在画面正中（竖屏 / 方屏） */
function mapOf(o: O, W: number, H: number, ds = 1): R {
  const S = refW(o.w, o.h) / W
  const ox = o.w / 2 - (W / 2) * S
  const oy = o.h / 2 - (H / 2) * S
  const r: R = {
    S,
    p: (x, y) => [ox + x * S, oy + y * S],
    x: (x) => ox + x * S,
    y: (y) => oy + y * S,
    d: (px) => px * S,
    z: (px) => px * S * ds,
    s: (px) => (px * 100) / W,
    wide: false,
    at: () => r
  }
  return r
}

/** 横向构图（wideW(W) × W 参考像素）：位置按画面比例，尺寸按 S（16:9 正好等比） */
function mapWide(o: O, W: number, ds = 1): R {
  const kx = o.w / wideW(W)
  const ky = o.h / W
  const S = Math.min(kx, ky)
  const base = { S, d: (px: number) => px * S, z: (px: number) => px * S * ds, s: (px: number) => (px * 100) / W, wide: true }
  const at = (ax: number, ay: number): R => {
    const X0 = ax * kx
    const Y0 = ay * ky
    return { ...base, p: (x, y) => [X0 + (x - ax) * S, Y0 + (y - ay) * S], x: (x) => X0 + (x - ax) * S, y: (y) => Y0 + (y - ay) * S, at }
  }
  return { ...base, p: (x, y) => [x * kx, y * ky], x: (x) => x * kx, y: (y) => y * ky, at }
}

/** 这一帧用哪套映射（横屏走横向构图） */
const mapFor = (o: O, W: number, H: number, ds = 1): R => (wideOf(o) ? mapWide(o, W, ds) : mapOf(o, W, H, ds))

function setup(o: O, g0: G, W: number, H: number): { g: G; r: R } {
  const ds = numParam(o.p, 'decoScale', 1)
  const r = mapFor(o, W, H, ds)
  return { g: { ...g0, u: (r.S * W * ds) / 100 }, r }
}

type Rect = [number, number, number, number]
type Ex = Partial<RefCell> | undefined

/** 参考像素矩形 → iso 格（锚点 = 画面中心；k = 横屏预先缩放） */
function isoCells(W: number, H: number, rects: Rect[], ex: Ex[], k: number): RefCell[] {
  const FH = (W * 16) / 9
  return rects.map(([x, y, w, h], i) =>
    cell(0.5 + ((x - W / 2) * k) / W, 0.5 + ((y - H / 2) * k) / FH, (w * k) / W, (h * k) / FH, { iso: true, anchor: [0.5, 0.5], ...(ex[i] ?? {}) })
  )
}

/**
 * 横向构图的参考像素矩形 → 普通比例格（cellsWide）。斜放的格子 split 一律按「参考框」量形状
 * （16:9 参考框 810 × 1440、画面 1920 × 1080），尺寸换算成那套口径、中心仍按比例，16:9 里和构图一模一样。
 */
function wideCells(W: number, rects: Rect[], ex: Ex[]): RefCell[] {
  const WW = wideW(W)
  return rects.map(([x, y, w, h], i) => {
    const e = ex[i] ?? {}
    if (!e.rotate) return cell(x / WW, y / W, w / WW, h / W, e)
    const fw = (w * 1080) / W / 810
    const fh = (h * 1080) / W / 1440
    return cell((x + w / 2) / WW - fw / 2, (y + h / 2) / W - fh / 2, fw, fh, e)
  })
}

/** 缓出（同 split.ts easeOut） */
const easeOut = (x: number): number => 1 - Math.pow(1 - clamp(x, 0, 1), 3)
/** 出场系数：split.ts 格子出场按 easeOut(剩余 / 出场时长) 淡，o.out 是线性的，这里换成同一条曲线 */
const outK = (o: O): number => (o.thumb ? 1 : easeOut(o.out))

/** 第 i 格入场到哪了（0..1，和 split.ts 逐格的 raw 同一套；出场跟格子一起淡） */
function cellIn(o: O, i: number): number {
  if (o.thumb || o.cells[i]?.anim === 'none') return 1
  const inSec = Math.max(0.05, numParam(o.p, 'inSec', 0.6))
  const stagger = numParam(o.p, 'stagger', 0.12)
  return easeOut((o.t - i * stagger) / inSec) * outK(o)
}

/** 照片外描一圈参考里那道白边（跟着格子淡入，圆角 = 这一格这一帧的圆角；斜放的格子不描） */
function edges(o: O, r: R, from: number, n: number): void {
  const c = o.c
  for (let i = from; i < from + n; i += 1) {
    const cl = o.cells[i]
    if (!cl || cl.rotate) continue
    const k = cellIn(o, i)
    if (k <= 0.002) continue
    const lw = Math.max(1, 1.5 * r.S)
    c.save()
    c.globalAlpha *= k
    c.beginPath()
    rrSub(c, cl.x - lw / 2, cl.y - lw / 2, cl.w + lw, cl.h + lw, cellRad(o, i) + lw / 2)
    strokeIt(c, EDGE, lw)
    c.restore()
  }
}

/** 照片位占位（没放素材的格子露出浅灰块，圆角同格子） */
function holders(o: O, from: number, n: number): void {
  const c = o.c
  for (let i = from; i < from + n; i += 1) {
    const cl = o.cells[i]
    if (!cl || cl.rotate) continue
    c.beginPath()
    rrSub(c, cl.x, cl.y, cl.w, cl.h, cellRad(o, i))
    c.fillStyle = PH
    c.fill()
  }
}

/** 卡片底色（卡片底 / 没照片的款半透明罩层的颜色） */
const bgOf = (o: O): string => pcol(o, 'cardBg', '卡片底色', BG)

type Spec = {
  id: string
  name: string
  /** 参考卡宽高（放大 2 倍后的像素） */
  W: number
  H: number
  /** 第 0 格是整屏口播（host），照片格从第 1 格起 */
  host?: boolean
  photos?: Rect[]
  ex?: Ex[]
  /** 横向构图（wideW(W) × W 参考像素）里的照片格，数量和 photos 一样（斜放的照片沿用 ex 的角度） */
  wide?: Rect[]
  /**
   * 分组圆角默认值（画面短边 %，按参考量 = 参考像素圆角 / 卡宽）：[大图, 小格] →「大图圆角」「小格圆角」；
   * 只写一个数 = 全部照片一组「图片圆角」
   */
  round?: [number] | [number, number]
  /** 每张照片归哪组（0 = 大图，1 = 小格）；不写 = 第一张是大图、其余是小格 */
  grp?: number[]
  /**
   * 整屏口播的款（host）横屏改成左边一扇口播窗（横向构图的参考像素矩形），右边放面板：
   * 整屏口播放进 16:9，人脸在正中，会被右边的面板挡住半张脸
   */
  hostWide?: Rect
  edge?: boolean
  anim?: string
  a?: string
  b?: string
  texts?: Array<[string, string, string]>
  /** 卡片底之上、照片格之下的一层（白面板、彩纸、照片白底） */
  back?: (o: O, r: R) => void
  over?: (o: O, t: T, g: G, r: R) => void
}

function card12(s: Spec): void {
  const photos = s.photos ?? []
  const n = photos.length
  const base = s.host ? 1 : 0
  const rk = s.round ?? [2]
  const rounds: Array<[string, string, number]> = rk.length > 1 ? [['roundMain', '大图圆角', rk[0]], ['roundSub', '小格圆角', rk[1] ?? rk[0]]] : [['roundMain', '图片圆角', rk[0]]]
  // 每张照片挂上它那组圆角（roundDef = 参数没写进工程时的默认）
  const ex = photos.map((_, j): Partial<RefCell> => {
    const [roundKey, , roundDef] = rounds[rk.length > 1 ? (s.grp?.[j] ?? (j ? 1 : 0)) : 0]
    return { ...(s.ex?.[j] ?? {}), roundKey, roundDef }
  })
  const lead = s.host ? [host()] : []
  // 横屏口播窗：不做入场（同 host），圆角固定（没有面板参数：竖屏里它是整屏格，圆角调了也看不到）
  const hw = s.hostWide
  const leadWide = hw ? wideCells(s.W, [hw], [{ anim: 'none', roundKey: 'roundHost', roundDef: HOST_ROUND }]) : lead
  pb({
    id: s.id,
    name: s.name,
    anim: s.anim ?? 'fade',
    a: s.a,
    b: s.b,
    texts: s.texts,
    cells: [...lead, ...isoCells(s.W, s.H, photos, ex, 1)],
    cellsWide: [...leadWide, ...wideCells(s.W, s.wide ?? [], ex)],
    defaults: { round: ROUND },
    rounds: n ? rounds : undefined,
    under: s.host
      ? hw
        ? (o) => {
          // 横屏口播窗外面铺卡片底（竖屏整屏口播，不铺）
          if (!wideOf(o)) return
          o.c.save()
          o.c.globalAlpha *= outK(o)
          o.c.fillStyle = bgOf(o)
          o.c.fillRect(0, 0, o.w, o.h)
          o.c.restore()
        }
        : undefined
      : (o) => {
        const r = mapFor(o, s.W, s.H)
        const c = o.c
        c.save()
        // 出场时卡片底跟着格子一起淡掉，露出垫底的原画面
        c.globalAlpha *= outK(o)
        c.fillStyle = bgOf(o)
        c.fillRect(0, 0, o.w, o.h)
        s.back?.(o, r)
        holders(o, base, n)
        c.restore()
      },
    over: (o, t, g0) => {
      const { g, r } = setup(o, g0, s.W, s.H)
      if (s.edge !== false) edges(o, r, base, n)
      s.over?.(o, t, g, r)
    }
  })
}

// ═══════════════════════════════════════════════════════════════════
// 小件
// ═══════════════════════════════════════════════════════════════════

/** 黑体小字（左对齐） */
const HEI = (size: number, color: string, weight = 500, x: Partial<TS> = {}): TS => ({ size, family: FONT.hei, weight, color, align: 'left', ...x })

/** 一行小字（参考像素：左端 x、中线 y、字号 size、最宽 maxW） */
function say(g: G, r: R, s: string, x: number, y: number, size: number, col: string, maxW: number, k: number, x2: Partial<TS> = {}): void {
  line(g, s, r.x(x), r.y(y), HEI(r.s(size), col, 500, { maxW: r.d(maxW), ...x2 }), k)
}

/** 实心圆点（参考像素：圆心、直径），k 弹出 */
function disc(g: G, r: R, x: number, y: number, d: number, col: string, k = 1): void {
  if (k <= 0) return
  const c = g.c
  c.save()
  c.globalAlpha *= clamp(k * 1.6, 0, 1)
  c.beginPath()
  c.arc(r.x(x), r.y(y), Math.max(0, (r.z(d) / 2) * eb(k)), 0, TAU)
  c.fillStyle = col
  c.fill()
  c.restore()
}

/** 实心圆点（像素：圆心、半径），k 弹出（钉在照片格角上的小点用，跟着格子走） */
function dotPx(g: G, x: number, y: number, R: number, col: string, k = 1): void {
  if (k <= 0) return
  const c = g.c
  c.save()
  c.globalAlpha *= clamp(k * 1.6, 0, 1)
  c.beginPath()
  c.arc(x, y, Math.max(0, R * eb(k)), 0, TAU)
  c.fillStyle = col
  c.fill()
  c.restore()
}

/** 圆环（参考像素：圆心、外径、线宽），fill = 环里填色，glow = 同色外发光（参考像素） */
function ring(g: G, r: R, x: number, y: number, d: number, lw: number, col: string, fill: string | null, k = 1, glow = 0): void {
  if (k <= 0) return
  const c = g.c
  const L = r.z(lw)
  c.save()
  c.globalAlpha *= clamp(k * 1.6, 0, 1)
  c.translate(r.x(x), r.y(y))
  c.scale(eb(k), eb(k))
  c.beginPath()
  c.arc(0, 0, Math.max(0, r.z(d) / 2 - L / 2), 0, TAU)
  if (fill) {
    c.fillStyle = fill
    c.fill()
  }
  if (glow > 0) {
    c.shadowColor = col
    c.shadowBlur = r.z(glow)
  }
  strokeIt(c, col, L)
  c.restore()
}

/** 左上「• ——」小页眉：圆点 + 一行小字（参考是一条渐隐的短灰条） */
function head(g: G, r: R, s: string, x: number, y: number, d: number, col: string, k: number, maxW = 110, size = 12, ink = HD): void {
  disc(g, r, x, y, d, col, k)
  if (s) say(g, r, s, x + d / 2 + 8, y, size, ink, maxW, k, { weight: 600, ls: 0.04 })
}

/** 一排圆点（页码点 / 色卡）：[x, y, 直径, 颜色] */
function pdots(g: G, r: R, pts: Array<[number, number, number, string]>, k: number): void {
  pts.forEach(([x, y, d, col], i) => disc(g, r, x, y, d, col, clamp(k * 1.5 - i * 0.18, 0, 1)))
}

/**
 * 圆角块（参考像素），sh = [投影浓度, 模糊, 下移]（参考像素）。横向构图里宽高按两角的映射量
 * （垫在照片格后面的内卡跟着比例格伸缩；r.at 的一组里就是等比）
 */
function block(c: C, r: R, x: number, y: number, w: number, h: number, rad: number, col: string, sh?: [number, number, number]): void {
  c.save()
  c.beginPath()
  if (r.wide) rrSub(c, r.x(x), r.y(y), r.x(x + w) - r.x(x), r.y(y + h) - r.y(y), r.d(rad))
  else rrSub(c, r.x(x), r.y(y), r.d(w), r.d(h), r.d(rad))
  if (sh) {
    c.shadowColor = `rgba(40,56,80,${sh[0]})`
    c.shadowBlur = r.d(sh[1])
    c.shadowOffsetY = r.d(sh[2])
  }
  c.fillStyle = col
  c.fill()
  c.restore()
}

/** 白色内卡（12 / 14 / 15 / 16）：白圆角块 + 很淡的投影 */
function panel(c: C, r: R, x: number, y: number, w: number, h: number, rad: number, col = WHITE, a = 0.09): void {
  block(c, r, x, y, w, h, rad, col, [a, 16, 4])
}

/** 竖细线（参考像素），k 从上往下画出来 */
function vline(g: G, r: R, x: number, y0: number, y1: number, lw: number, col: string, k: number): void {
  if (k <= 0) return
  const c = g.c
  c.save()
  c.beginPath()
  c.moveTo(r.x(x), r.y(y0))
  c.lineTo(r.x(x), r.y(y0) + (r.y(y1) - r.y(y0)) * clamp(k, 0, 1))
  strokeIt(c, col, r.z(lw))
  c.restore()
}

/**
 * 整屏压一层半透明卡片色（原图没有照片的款：口播垫底淡淡透出来）。浓度「卡片色罩层」、颜色跟「卡片底色」。
 * 横向构图里口播在左边自己的窗里（hostWide）、外面是卡片底，不压
 */
function frost(o: O, a: number, r: R): void {
  const al = pnum(o, 'frost', '卡片色罩层', a, 0, 1, 0.01)
  const col = rgba(bgOf(o), al)
  if (r.wide) return
  const k = o.thumb ? 1 : clamp(o.t / 0.4, 0, 1) * o.out
  if (k <= 0) return
  o.c.save()
  o.c.globalAlpha *= k
  o.c.fillStyle = col
  o.c.fillRect(0, 0, o.w, o.h)
  o.c.restore()
}

/** 横细线（参考像素），k 从左往右画出来 */
function hline(g: G, r: R, y: number, x0: number, x1: number, lw: number, col: string, k: number): void {
  if (k <= 0) return
  const c = g.c
  c.save()
  c.beginPath()
  c.moveTo(r.x(x0), r.y(y))
  c.lineTo(r.x(x0) + (r.x(x1) - r.x(x0)) * clamp(k, 0, 1), r.y(y))
  strokeIt(c, col, r.z(lw))
  c.restore()
}

/** Catmull-Rom 过关键点 */
function spline(key: Pt[], n = 8): Pt[] {
  const pts: Pt[] = []
  for (let i = 0; i < key.length - 1; i += 1) {
    const p0 = key[Math.max(0, i - 1)]
    const p1 = key[i]
    const p2 = key[i + 1]
    const p3 = key[Math.min(key.length - 1, i + 2)]
    for (let j = 0; j < n; j += 1) {
      const t = j / n
      const t2 = t * t
      const t3 = t2 * t
      const f = (a: number, b: number, c: number, d: number): number => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3)
      pts.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])])
    }
  }
  pts.push(key[key.length - 1])
  return pts
}

/** 一笔手写线：key 是已经换成画面像素的关键点，lw 像素，k 写到哪 */
function pen(c: C, key: Pt[], lw: number, col: string, k: number, shadow = ''): void {
  if (k <= 0 || key.length < 2) return
  c.save()
  if (shadow) {
    c.shadowColor = shadow
    c.shadowBlur = lw * 2
  }
  trimPath(c, spline(key), k)
  strokeIt(c, col, lw)
  c.restore()
}

// ═══════════════════════════════════════════════════════════════════
// 第 1 排（卡高 740）
// ═══════════════════════════════════════════════════════════════════

/**
 * 故事页顶（01）：深色小头像点（白边）+ 分段进度线（第一段白色 = 看完，第二段半透明、白色跟着时间走 = 正在看）+ 右侧 •••。
 * segs = [起, 止]（参考像素）
 */
function storyTop(g: G, r: R, ax: number, y: number, segs: Array<[number, number]>, menu: number[], k: number, col = WHITE): void {
  if (k <= 0) return
  const c = g.c
  const Y = r.y(y)
  const T = r.z(6)
  c.save()
  c.globalAlpha *= clamp(k * 1.6, 0, 1)
  segs.forEach(([a, b], i) => {
    const kk = clamp(k * 1.4 - i * 0.3, 0, 1)
    if (kk <= 0) return
    const x0 = r.x(a)
    const w = (r.x(b) - x0) * kk
    c.beginPath()
    rrSub(c, x0, Y - T / 2, w, T, T / 2)
    c.fillStyle = i ? rgba(col, 0.45) : col
    c.shadowColor = 'rgba(0,0,0,0.18)'
    c.shadowBlur = r.z(3)
    c.fill()
    noShadow(c)
    if (i === 1) {
      const p = g.still ? 0.4 : (g.t % 6) / 6
      c.beginPath()
      rrSub(c, x0, Y - T / 2, w * p, T, T / 2)
      c.fillStyle = col
      c.fill()
    }
  })
  const pts: Array<[number, number]> = [[ax, 9], ...menu.map((m): [number, number] => [m, 7])]
  for (const [x, d] of pts) {
    c.beginPath()
    c.arc(r.x(x), Y, r.z(d / 2 + 1.2), 0, TAU)
    c.fillStyle = 'rgba(255,255,255,0.9)'
    c.fill()
    c.beginPath()
    c.arc(r.x(x), Y, r.z(d / 2), 0, TAU)
    c.fillStyle = NAVY
    c.fill()
  }
  c.restore()
}

// 01 故事·上大下3（488 × 740）：大图（托腮，口播）+ 下排三小图；大图顶上压故事条（深色头像点 + 两段进度线 + 右侧 •••）；
// 页脚两颗灰蓝圆点 + 一行小字
card12({
  id: 'p12-story-grid',
  name: '故事进度条·上大下三',
  W: 488,
  H: 740,
  photos: [[26, 18, 430, 466], [28, 496, 136, 118], [176, 496, 136, 118], [322, 496, 134, 118]],
  // 横屏：左大图 + 右侧三格一列，页脚一行压在底下
  wide: [[26, 18, 570, 400], [608, 18, 234, 125], [608, 155.5, 234, 125], [608, 293, 234, 125]],
  round: [2.5, 1.8],
  texts: [['t', '底部小字', '记录今天的小美好']],
  over: (o, t, g, r) => {
    mod(o, 'story', '故事进度条', () =>
      storyTop(g, r, 46, 41, lay(r, [[54, 108], [140, 218]], [[54, 126], [168, 272]]), lay(r, [418, 426, 440], [558, 566, 580]), ap(o, 0.1, 0.7), pcol(o, 'barCol', '进度条颜色', WHITE))
    )
    mod(o, 'foot', '页脚', () => {
      const y = lay(r, 672, 453)
      const q = r.at(51, y)
      disc(g, q, 51, y, 33, '#A4B4C4', ap(o, 0.4, 0.5))
      disc(g, q, 94, y + 1, 23, '#93A7BA', ap(o, 0.5, 0.5))
      say(g, q, t('t'), 116, y, 17, pcol(o, 'ink', '字色', TXT), lay(r, 330, 720), ap(o, 0.6, 0.6))
    })
  }
})

// 02 风景·三层拼（492 × 740）：顶宽图 + 中排两格（窄左、宽右）+ 底宽图；左上「•• ——」页眉；底下三颗页码点（第一颗深蓝）
card12({
  id: 'p12-scenery-stack',
  name: '风景拼图·三层',
  W: 492,
  H: 740,
  photos: [[36, 62, 416, 252], [36, 324, 158, 182], [206, 324, 246, 182], [36, 518, 416, 150]],
  // 横屏：左宽图 + 右边上排两格、下面一条宽格；页码点在底边正中
  wide: [[36, 62, 430, 382], [478, 62, 140, 220], [630, 62, 208.67, 220], [478, 294, 360.67, 150]],
  round: [2, 2],
  a: '#4A739B',
  texts: [['head', '页眉', '旅行日记']],
  over: (o, t, g, r) => {
    mod(o, 'head', '页眉', () => {
      const k = ap(o, 0.1, 0.5)
      const q = r.at(29, 37)
      disc(g, q, 29, 37, 8, '#5F7C9E', k)
      head(g, q, t('head'), 44, 37, 11, '#6D86A6', k, 110, 12, pcol(o, 'headInk', '字色', HD))
    })
    mod(o, 'dots', '页码点', () => {
      const [x, y] = lay(r, [244, 698], [437.33, 468])
      pdots(g, r.at(x, y), [[x - 30, y, 16, o.a], [x, y, 15, '#C5D3E0'], [x + 31, y, 14, '#D1DBE4']], ap(o, 0.4, 0.6))
    })
  }
})

/** 一段细线（03）：(x0, y0) → (x1, y1)，竖线或横线；solid = 哪头是实的（a 起点 / b 终点 / ab 两头实、中间淡） */
function fadeSeg(g: G, r: R, x0: number, y0: number, x1: number, y1: number, lw: number, col: string, solid: 'a' | 'b' | 'ab', k: number): void {
  if (k <= 0 || (y1 <= y0 && x1 <= x0)) return
  const c = g.c
  const X0 = r.x(x0)
  const Y0 = r.y(y0)
  const X1 = r.x(x1)
  const Y1 = r.y(y1)
  const gr = x1 > x0 ? c.createLinearGradient(X0, 0, X1, 0) : c.createLinearGradient(0, Y0, 0, Y1)
  const on = rgba(col, 1)
  const off = rgba(col, 0.12)
  gr.addColorStop(0, solid === 'b' ? off : on)
  if (solid === 'ab') gr.addColorStop(0.5, off)
  gr.addColorStop(1, solid === 'a' ? off : on)
  c.save()
  c.globalAlpha *= clamp(k * 1.5, 0, 1)
  c.beginPath()
  c.moveTo(X0, Y0)
  c.lineTo(X1, Y1)
  c.lineCap = 'round'
  c.strokeStyle = gr
  c.lineWidth = r.z(lw)
  c.stroke()
  c.restore()
}

// 03 编号清单（492 × 740）：左列四颗莫兰迪色编号圆（雾蓝 / 鼠尾草 / 珊瑚 / 薰衣草）串在一根细竖线上（靠圆实、两圆中间淡）
// + 每行一行字；右列四张小图
const Y03 = [130, 284, 437, 590]
/** 03 横屏：四张图一排（左端 x），编号圆串在图下一根横线上、字在圆下面 */
const X03 = [40, 242.67, 445.33, 648]
const COL03 = ['#99CAF6', '#9ACDBB', '#FABAA3', '#B1B0E0']
card12({
  id: 'p12-number-list',
  name: '编号清单·右图四行',
  W: 492,
  H: 740,
  photos: [[274, 82, 170, 126], [274, 238, 170, 126], [274, 392, 170, 126], [274, 546, 170, 120]],
  wide: X03.map((x): Rect => [x, 66, 186.67, 270]),
  round: [2],
  texts: [
    ['head', '页眉', '我的清单'],
    ['rows', '四行（/分隔）', '早起读书/健康早餐/城市漫步/整理书桌']
  ],
  over: (o, t, g, r) => {
    mod(o, 'head', '页眉', () => head(g, r.at(47, 38), t('head'), 47, 38, 13, '#A8B5C5', ap(o, 0.1, 0.5)))
    mod(o, 'rows', '编号清单', () => {
      const kL = ap(o, 0.2, 0.9)
      const lc = pcol(o, 'lineCol', '连线颜色', '#DEE3E9')
      const cols = COL03.map((c, i) => pcol(o, `num${i + 1}`, `编号 ${i + 1} 颜色`, c))
      const ink = pcol(o, 'ink', '字色', TXT)
      const rows = listOf(t('rows')).slice(0, 4)
      // 圆心：竖屏一列（x 69），横屏一排（各图正下方）
      const C: Pt[] = r.wide ? X03.map((x): Pt => [x + 93.33, 380]) : Y03.map((y): Pt => [69, y])
      const ends = r.wide ? [40, ...C.flatMap(([x]) => [x - 29, x + 29]), 834.67] : [95, ...Y03.flatMap((y) => [y - 29, y + 29]), 668]
      for (let j = 0; j + 1 < ends.length; j += 2) {
        const solid = j === 0 ? 'b' : j + 2 >= ends.length ? 'a' : 'ab'
        if (r.wide) fadeSeg(g, r, ends[j], 380, ends[j + 1], 380, 3, lc, solid, kL)
        else fadeSeg(g, r, 69, ends[j], 69, ends[j + 1], 3, lc, solid, kL)
      }
      C.forEach(([x, y], i) => {
        const k = ap(o, 0.3 + i * 0.12, 0.5)
        const q = r.at(x, y)
        disc(g, q, x, y, 58, cols[i], k)
        line(g, String(i + 1), q.x(x), q.y(y + 1), { size: r.s(24), family: FONT.en, weight: 700, color: NAVY }, k)
        if (rows[i]) say(g, q, rows[i], lay(r, 114, x), lay(r, y - 7, y + 57), 23, ink, lay(r, 150, 180), k, lay<Partial<TS>>(r, {}, { align: 'center' }))
      })
    })
  }
})

/** VS 白圆（04）：白圆 + 柔和投影 + 深蓝粗体 VS */
function vsBadge(g: G, r: R, s: string, x: number, y: number, d: number, k: number, ink = NAVY): void {
  if (k <= 0) return
  const c = g.c
  const e = eb(k)
  c.save()
  c.globalAlpha *= clamp(k * 1.6, 0, 1)
  c.translate(r.x(x), r.y(y))
  c.scale(e, e)
  c.beginPath()
  c.arc(0, 0, r.z(d / 2), 0, TAU)
  c.shadowColor = 'rgba(30,45,70,0.16)'
  c.shadowBlur = r.z(12)
  c.shadowOffsetY = r.z(3)
  c.fillStyle = WHITE
  c.fill()
  noShadow(c)
  line(g, s, 0, r.z(1), { size: r.s(38), family: FONT.en, weight: 800, color: ink, ls: 0.02, maxW: r.z(d * 0.8) })
  c.restore()
}

/** 彩色胶囊（04）：圆角满的色块 + 居中白字 */
function pillTag(g: G, r: R, s: string, x: number, y: number, w: number, h: number, col: string, k: number, ink = WHITE): void {
  if (k <= 0) return
  withK(g, k, () => block(g.c, r, x, y, w, h, h / 2, col))
  if (s) line(g, s, r.x(x + w / 2), r.y(y + h / 2 + 0.5), HEI(r.s(18), ink, 600, { align: 'center', maxW: r.d(w - 24), ls: 0.08 }), k)
}

// 04 对比 VS（490 × 740）：左右两张高图，中间白圆深蓝「VS」；图下各一颗彩色胶囊（雾蓝 / 鼠尾草，主色 / 副色）；左上页眉 + 右上两点；页码点
card12({
  id: 'p12-vs-compare',
  name: '对比·VS双图',
  W: 490,
  H: 740,
  photos: [[36, 88, 196, 454], [264, 88, 196, 454]],
  // 横屏：两张大图并排，VS 压在中缝，胶囊在各自图下居中
  wide: [[36, 70, 383.5, 326], [451.61, 70, 383.5, 326]],
  round: [2.65],
  a: '#82B5EA',
  b: '#9FCDBD',
  texts: [
    ['head', '页眉', '今日对比'],
    ['l', '左胶囊', '城市'],
    ['r', '右胶囊', '山野'],
    ['vs', '中间圆', 'VS']
  ],
  over: (o, t, g, r) => {
    mod(o, 'head', '页眉', () => head(g, r.at(46, 38), t('head'), 46, 38, 12, '#B9C4D2', ap(o, 0.1, 0.5)))
    mod(o, 'menu', '右上圆点', () => {
      const x = lay(r, 428, 803.11)
      pdots(g, r.at(x, 38), [[x, 38, 12, '#D8E1E8'], [x + 18, 38, 12, '#D3DCE4']], ap(o, 0.15, 0.5))
    })
    mod(o, 'vs', 'VS 圆', () => {
      const [x, y] = lay(r, [247, 330], [435.56, 233])
      vsBadge(g, r.at(x, y), t('vs'), x, y, 104, ap(o, 0.35, 0.5), pcol(o, 'vsInk', '字色', NAVY))
    })
    // 两颗胶囊的字色共用（「外观」里）
    const ink = pcol(o, 'pillInk', '胶囊字色', WHITE)
    const pill = (key: string, x: number, y: number, w: number, col: string, k: number): void => pillTag(g, r.at(x + w / 2, y + 17), t(key), x, y, w, 34, col, k, ink)
    mod(o, 'l', '左胶囊', () => pill('l', lay(r, 38, 135.75), lay(r, 566, 414), 184, o.a, ap(o, 0.5, 0.5)))
    mod(o, 'r', '右胶囊', () => pill('r', lay(r, 268, 552.36), lay(r, 566, 414), 182, o.b, ap(o, 0.6, 0.5)))
    mod(o, 'dots', '页码点', () => {
      const y = lay(r, 649, 466)
      pdots(g, r.at(49, y), [[49, y, 18, '#C1CEDB'], [77, y, 14, '#CFD7E1'], [99, y, 14, '#DCE3EA']], ap(o, 0.7, 0.5))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 第 2 排（卡高 652）
// ═══════════════════════════════════════════════════════════════════

// 05 生活·上大下3（488 × 652）：大图（侧脸，口播；上沿两角两颗小钉点）+ 下排三小图；页脚两行字（长 + 短）
card12({
  id: 'p12-life-grid',
  name: '生活碎片·上大下三',
  W: 488,
  H: 652,
  photos: [[20, 28, 440, 362], [28, 406, 132, 120], [170, 406, 132, 120], [310, 406, 140, 120]],
  // 横屏：左大图 + 右侧三格一列，两行字在右列底下
  wide: [[20, 28, 572, 432], [606, 28, 241.56, 112], [606, 150, 241.56, 112], [606, 272, 241.56, 112]],
  round: [2.5, 2],
  texts: [
    ['t1', '标题', '慢慢生活，好好感受'],
    ['t2', '说明', '生活碎片 · 第5天']
  ],
  over: (o, t, g, r) => {
    // 大图上沿两角两颗小钉点：钉在大图上（跟着图片格走，不做元件）
    const cl = o.cells[0]
    const kp = ap(o, 0.1, 0.4)
    if (cl) [cl.x + r.d(4), cl.x + cl.w - r.d(4)].forEach((x, i) => dotPx(g, x, cl.y + r.d(4), r.z(6) / 2, '#7E8C9C', clamp(kp * 1.5 - i * 0.18, 0, 1)))
    mod(o, 'foot', '页脚', () => {
      const [x, y] = lay(r, [30, 568], [608, 418])
      const q = r.at(x, y)
      say(g, q, t('t1'), x, y, 23, pcol(o, 'ink', '字色', TXT), lay(r, 420, 238), ap(o, 0.4, 0.6), { weight: 600 })
      say(g, q, t('t2'), x + 2, y + 29, 13, pcol(o, 'ink2', '小字颜色', TXT2), lay(r, 300, 236), ap(o, 0.55, 0.6))
    })
  }
})

/** 斜放格外扩 grow 像素的圆角矩形子路径（不 beginPath） */
function rotSub(c: C, cl: { x: number; y: number; w: number; h: number; rotate?: number }, grow: number, rad: number): void {
  c.save()
  c.translate(cl.x + cl.w / 2, cl.y + cl.h / 2)
  c.rotate(((cl.rotate ?? 0) * Math.PI) / 180)
  rrSub(c, -cl.w / 2 - grow, -cl.h / 2 - grow, cl.w + grow * 2, cl.h + grow * 2, rad + grow)
  c.restore()
}

// 06 倾斜照片墙（492 × 652）：四张白边斜照 2×2 错落（后一张压前一张），背后几片淡彩纸；页脚三颗色卡圆（雾蓝 / 石板 / 鼠尾草）+ 手写卷线
const P06: Rect[] = [[56, 74, 206, 189], [239, 138, 196, 172], [67, 306, 202, 193], [265, 357, 150, 140]]
const ROT06 = [-8, 5, -8.4, 10]
/** 白边宽（参考像素） */
const F06 = 6
/** 淡彩纸片：[中心 x, 中心 y, 宽, 高, 角度, 颜色] */
const PAPER06: Array<[number, number, number, number, number, string]> = [
  [140, 190, 214, 262, -4, '#DCEAF2'],
  [352, 222, 196, 292, 3, '#DFECF4'],
  [421, 102, 40, 82, 4, '#F7E4DA'],
  [56, 426, 44, 170, -2, '#F3E6DF'],
  [423, 446, 42, 142, 3, '#F1E6DE'],
  [240, 507, 322, 36, -1, '#E2EEF6']
]
/** 06 横屏：四张斜照横向错落（一高一低），彩纸片跟着铺开 */
const P06W: Rect[] = [[57, 110.5, 206, 189], [250, 182, 196, 172], [444, 103.5, 202, 193], [646, 184, 168, 156]]
/** 06 页脚三颗色卡圆（雾蓝 / 石板 / 鼠尾草） */
const SW06 = ['#CFDDEB', '#A1B7C1', '#B0D3C8']
const PAPER06W: Array<[number, number, number, number, number, string]> = [
  [250, 226, 400, 250, -3, '#DCEAF2'],
  [640, 232, 400, 262, 2, '#DFECF4'],
  [826, 96, 40, 82, 4, '#F7E4DA'],
  [44, 330, 44, 170, -2, '#F3E6DF'],
  [838, 360, 42, 142, 3, '#F1E6DE'],
  [437, 372, 560, 36, -1, '#E2EEF6']
]
/** 06 手写卷线：左下起笔往右上扫、中间打一个小圈、尾巴上扬 */
const CURL06: Pt[] = [[302, 585.6], [320, 581], [336, 573], [344, 565], [339, 557], [347, 548], [354.4, 555], [350, 563], [356, 565.6], [368, 567], [380, 566.6], [394, 562], [405, 555.6], [409, 552]]
/** 相纸白边颜色（白底、叠放重画的白边共用） */
const mat06 = (o: O): string => pcol(o, 'matCol', '相纸白边', WHITE)
card12({
  id: 'p12-photo-wall',
  name: '照片墙·四张斜放',
  W: 492,
  H: 652,
  photos: P06,
  ex: ROT06.map((rotate) => ({ rotate })),
  wide: P06W,
  round: [0.6],
  edge: false,
  texts: [['head', '页眉', '夏日相册']],
  back: (o, r) => {
    const c = o.c
    const mat = mat06(o)
    for (const [x, y, w, h, rot, col] of lay(r, PAPER06, PAPER06W)) {
      c.save()
      c.translate(r.x(x), r.y(y))
      c.rotate((rot * Math.PI) / 180)
      c.fillStyle = col
      c.fillRect(-r.d(w) / 2, -r.d(h) / 2, r.d(w), r.d(h))
      c.restore()
    }
    // 每张照片下面垫白底（白边）+ 柔和投影，跟着照片淡入
    P06.forEach((_, i) => {
      const cl = o.cells[i]
      if (!cl) return
      c.save()
      c.globalAlpha *= cellIn(o, i)
      c.beginPath()
      // 白边外沿圆角 = 照片圆角 + 白边宽
      rotSub(c, cl, r.d(F06), cellRad(o, i))
      c.shadowColor = 'rgba(40,60,90,0.18)'
      c.shadowBlur = r.d(16)
      c.shadowOffsetY = r.d(5)
      c.fillStyle = mat
      c.fill()
      c.restore()
    })
  },
  over: (o, t, g, r) => {
    const c = o.c
    const mat = mat06(o)
    // 白边按叠放次序重画：后面的照片（连白边）压住前面的白边（跟着图片格走，不是元件）
    P06.forEach((_, i) => {
      const cl = o.cells[i]
      if (!cl) return
      c.save()
      c.globalAlpha *= cellIn(o, i)
      for (let j = i + 1; j < P06.length; j += 1) {
        const cj = o.cells[j]
        if (!cj) continue
        c.beginPath()
        c.rect(-2, -2, o.w + 4, o.h + 4)
        rotSub(c, cj, r.d(F06), cellRad(o, j))
        c.clip('evenodd')
      }
      c.beginPath()
      rotSub(c, cl, r.d(F06), cellRad(o, i))
      rotSub(c, cl, 0, cellRad(o, i))
      c.fillStyle = mat
      c.fill('evenodd')
      c.restore()
    })
    mod(o, 'head', '页眉', () => head(g, r.at(45, 36), t('head'), 45, 36, 14, '#37597D', ap(o, 0.1, 0.5)))
    mod(o, 'swatch', '色卡圆点', () => {
      const y = lay(r, 585, 430)
      const cols = SW06.map((col, i) => pcol(o, `sw${i + 1}`, `色卡 ${i + 1}`, col))
      pdots(g, r.at(59, y), [[59, y, 34, cols[0]], [105, y, 34, cols[1]], [149, y, 34, cols[2]]], ap(o, 0.4, 0.6))
    })
    mod(o, 'curl', '手写卷线', () => {
      const k = ap(o, 0.6, 0.9)
      // 横屏整根挪到右下角
      const [dx, dy] = lay(r, [0, 0], [382.67, -155])
      const q = r.at(355 + dx, 569 + dy)
      const col = pcol(o, 'curlCol', '颜色', '#34435C')
      pen(c, CURL06.map(([x, y]) => q.p(x + dx, y + dy)), r.z(3), col, k)
      pen(c, [q.p(416 + dx, 545 + dy), q.p(422 + dx, 537 + dy)], r.z(3), col, clamp(k * 6 - 5, 0, 1))
    })
  }
})

// 07 竖时间线·左大右4（492 × 652）：左一张高图 + 中间细竖线三颗粗圆环节点（中间一道小短竖）+ 右列四小图；左上页眉
const Y07 = [110, 313, 520]
const Y07W = [110, 257, 404]
card12({
  id: 'p12-timeline-side',
  name: '时间线·左大右四',
  W: 492,
  H: 652,
  photos: [[30, 54, 176, 536], [274, 54, 174, 120], [274, 184, 174, 120], [274, 314, 174, 122], [274, 446, 174, 144]],
  // 横屏：左大图 + 竖时间线 + 右边 2×2 四格
  wide: [[30, 54, 330, 404], [428, 54, 203, 197], [641.67, 54, 203, 197], [428, 261, 203, 197], [641.67, 261, 203, 197]],
  round: [2.4, 2],
  texts: [['head', '页眉', '一日行程']],
  over: (o, t, g, r) => {
    mod(o, 'head', '页眉', () => head(g, r.at(36, 36), t('head'), 36, 36, 12, '#5D799A', ap(o, 0.1, 0.5)))
    mod(o, 'line', '时间线', () => {
      const x = lay(r, 239, 394)
      vline(g, r, x, 58, lay(r, 588, 456), 2.5, pcol(o, 'lineCol', '竖线颜色', '#B9C4D0'), ap(o, 0.25, 0.9))
      withK(g, ap(o, 0.5, 0.4), () => block(g.c, r, x - 2, lay(r, 237, 200), 4, 10, 2, '#6F7D92'))
      const nc = pcol(o, 'nodeCol', '节点颜色', '#3E5B7E')
      lay(r, Y07, Y07W).forEach((y, i) => ring(g, r, x, y, 21, 6, nc, WHITE, ap(o, 0.4 + i * 0.12, 0.5)))
    })
  }
})

/** 简化相机线稿（08 页脚）：圆角机身 + 镜头圈 + 顶上小凸块，x,y 中心（参考像素） */
function camera12(g: G, r: R, x: number, y: number, col: string): void {
  const c = g.c
  const z = r.z(1)
  c.save()
  c.translate(r.x(x), r.y(y))
  c.beginPath()
  rrSub(c, -8.5 * z, -5 * z, 17 * z, 12.5 * z, 3.5 * z)
  c.moveTo(-3 * z, -5 * z)
  c.lineTo(-2 * z, -7.5 * z)
  c.lineTo(2 * z, -7.5 * z)
  c.lineTo(3 * z, -5 * z)
  strokeIt(c, col, 2.8 * z)
  c.beginPath()
  c.arc(0, 1.3 * z, 3 * z, 0, TAU)
  strokeIt(c, col, 2.4 * z)
  c.restore()
}

// 08 旅行·上大下3（490 × 652）：大图（仰望，口播）+ 下排三小图；页脚相机圆环图标 + 两行字
card12({
  id: 'p12-travel-grid',
  name: '旅行相机·上大下三',
  W: 490,
  H: 652,
  photos: [[24, 30, 440, 342], [24, 388, 138, 150], [174, 388, 138, 150], [326, 388, 136, 150]],
  // 横屏：左大图 + 右侧三格一列，相机页脚在大图下面
  wide: [[24, 24, 560, 380], [598, 24, 249.11, 138.67], [598, 174.67, 249.11, 138.67], [598, 325.33, 249.11, 138.67]],
  round: [2.4, 2],
  texts: [
    ['t1', '标题', '去山里走走'],
    ['t2', '说明', '风很温柔，天空很蓝']
  ],
  over: (o, t, g, r) => {
    mod(o, 'foot', '页脚', () => {
      const y = lay(r, 586, 438)
      const q = r.at(49, y)
      const k = ap(o, 0.35, 0.5)
      const ic = pcol(o, 'iconCol', '图标颜色', '#33435E')
      ring(g, q, 49, y, 46, 3.4, ic, null, k)
      withK(g, k, () => camera12(g, q, 50, y - 1, ic))
      say(g, q, t('t1'), 92, y - 11, 19, pcol(o, 'ink', '字色', TXT), lay(r, 330, 480), ap(o, 0.45, 0.6), { weight: 600 })
      say(g, q, t('t2'), 92, y + 11, 12, pcol(o, 'ink2', '小字颜色', TXT2), lay(r, 330, 480), ap(o, 0.55, 0.6))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 第 3 排（卡高 632）
// ═══════════════════════════════════════════════════════════════════

// 09 竖时间线·3 横带（488 × 632）：左一根深色竖线三颗圆环节点 + 右三条宽横图；页脚圆点 + 一行字
const Y09 = [96, 260, 425]
card12({
  id: 'p12-timeline-bands',
  name: '时间线·三条横图',
  W: 488,
  H: 632,
  photos: [[84, 44, 362, 152], [84, 208, 362, 154], [84, 370, 362, 158]],
  // 横屏：竖时间线转成顶上一根横线，三条横图转成三张竖图并排，节点在各图正上方
  wide: [[40, 76, 254.5, 334], [306.5, 76, 254.5, 334], [573, 76, 254.5, 334]],
  round: [2.5],
  texts: [['t', '底部小字', '旅途中的三个瞬间']],
  over: (o, t, g, r) => {
    mod(o, 'line', '时间线', () => {
      const k = ap(o, 0.2, 0.9)
      const lc = pcol(o, 'lineCol', '线颜色', '#323F58')
      if (r.wide) {
        hline(g, r, 44, 30, 64, 2.5, '#CDD3DC', k)
        hline(g, r, 44, 64, 838, 3, lc, k)
      } else {
        vline(g, r, 48, 50, 84, 2.5, '#CDD3DC', k)
        vline(g, r, 48, 84, 526, 3, lc, k)
      }
      const nc = pcol(o, 'nodeCol', '节点颜色', '#1F2D4A')
      const P: Pt[] = r.wide ? [167.25, 433.75, 700.25].map((x): Pt => [x, 44]) : Y09.map((y): Pt => [48, y])
      P.forEach(([x, y], i) => ring(g, r, x, y, 25, 3.7, nc, WHITE, ap(o, 0.35 + i * 0.12, 0.5)))
    })
    mod(o, 'foot', '页脚', () => {
      const y = lay(r, 567, 446)
      const q = r.at(51, y)
      disc(g, q, 51, y, 30, '#C1CDDA', ap(o, 0.6, 0.5))
      say(g, q, t('t'), 84, y + 1, 21, pcol(o, 'ink', '字色', TXT), lay(r, 360, 700), ap(o, 0.65, 0.6), { weight: 600 })
    })
  }
})

/** 聊天气泡（10）：圆角块 + 底角一个小尾巴（left 在左下，否则右下），像素坐标，u = 参考像素的倍数 */
function bubble12(c: C, x: number, y: number, w: number, h: number, u: number, col: string, left: boolean): void {
  c.save()
  c.beginPath()
  rrSub(c, x, y, w, h, h * 0.38)
  // 尾巴和气泡同一个绕向（顺时针），非零填充时并在一起
  if (left) {
    c.moveTo(x + 4 * u, y + h - 14 * u)
    c.lineTo(x + 18 * u, y + h - 4 * u)
    c.quadraticCurveTo(x + 2 * u, y + h + 1 * u, x - 13 * u, y + h)
    c.quadraticCurveTo(x - 1 * u, y + h - 6 * u, x + 4 * u, y + h - 14 * u)
  } else {
    const x1 = x + w
    c.moveTo(x1 - 4 * u, y + h - 14 * u)
    c.quadraticCurveTo(x1 + 1 * u, y + h - 6 * u, x1 + 13 * u, y + h)
    c.quadraticCurveTo(x1 - 2 * u, y + h + 1 * u, x1 - 18 * u, y + h - 4 * u)
    c.lineTo(x1 - 4 * u, y + h - 14 * u)
  }
  c.closePath()
  c.shadowColor = 'rgba(40,56,80,0.10)'
  c.shadowBlur = 6 * u
  c.shadowOffsetY = 2 * u
  c.fillStyle = col
  c.fill()
  c.restore()
}

/** 小头像圆（10）：浅色圆 + 粗线人像（圆头 + 肩膀弧） */
function avatar12(g: G, r: R, x: number, y: number, col: string, k: number): void {
  if (k <= 0) return
  disc(g, r, x, y, 54, col, k)
  withK(g, k, () => {
    const c = g.c
    const z = r.z(1)
    const X = r.x(x)
    const Y = r.y(y)
    c.beginPath()
    c.arc(X, Y - 6 * z, 6.2 * z, 0, TAU)
    c.moveTo(X - 12 * z, Y + 12 * z)
    c.ellipse(X, Y + 12 * z, 12 * z, 10 * z, 0, Math.PI, 0)
    strokeIt(c, NAVY, 3.6 * z)
  })
}

// 10 聊天对话（492 × 632，原图没有照片）：整屏口播压一层半透明卡片色；五个气泡左右交替（左灰 + 左头像 / 右浅蓝 + 右头像），
// 底部输入栏（左小图标 + 输入框 + 右纸飞机发送）。气泡宽取参考宽，字长了跟着伸（左气泡左端、右气泡右端对齐参考）
const ROW10: Array<[number, boolean, number, string, number]> = [
  [99, true, 68, '#D3DEEA', 193],
  [186, false, 421, '#DCD5D6', 162],
  [280, true, 69, '#B3C7DE', 180],
  [358, false, 421, '#DCD5D6', 162],
  [464, true, 69, '#B3C7DE', 154]
]
card12({
  id: 'p12-chat',
  name: '聊天对话·气泡输入栏',
  W: 492,
  H: 632,
  host: true,
  texts: [
    ['head', '页眉', '好友聊天'],
    ['msgs', '对话（/分隔，左右交替）', '周末去哪儿玩？/去海边看日落吧/好呀，几点出发/下午四点见～/不见不散'],
    ['input', '输入框提示', '说点什么…']
  ],
  // 横屏：左边一扇口播窗，右边是对话（竖屏这一套整体右移 DX、行距收紧）
  hostWide: [24, 22, 364, 448],
  over: (o, t, g, r) => {
    frost(o, 0.86, r)
    const c = o.c
    const DX = lay(r, 0, 383.5)
    const YS = lay(r, ROW10.map(([y]) => y), [72, 140, 208, 276, 344])
    mod(o, 'head', '页眉', () => head(g, r.at(47 + DX, 40), t('head'), 47 + DX, 40, 13, '#BDC7D4', ap(o, 0.1, 0.5)))
    const msgs = listOf(t('msgs')).slice(0, ROW10.length)
    mod(o, 'msgs', '对话气泡', () => {
      const bgL = pcol(o, 'leftBg', '左气泡颜色', '#E6E9EE')
      const bgR = pcol(o, 'rightBg', '右气泡颜色', '#CFE3F8')
      msgs.forEach((m, i) => {
        const [, left, ax, acol, w0] = ROW10[i]
        const y = YS[i]
        const k = ap(o, 0.25 + i * 0.16, 0.45)
        if (k <= 0) return
        const q = r.at((left ? 122 : 374) + DX, y + 26)
        const st = HEI(r.s(17), left ? '#66768A' : '#56789F', 500)
        const w = Math.min(r.d(236), Math.max(r.d(w0), textW(g, m, st) + r.z(36)))
        const x = left ? q.x(122 + DX) : q.x(374 + DX) - w
        const s = 0.7 + 0.3 * eb(k)
        c.save()
        c.globalAlpha *= clamp(k * 1.6, 0, 1)
        const px = left ? x : x + w
        const py = q.y(y + 26)
        c.translate(px, py)
        c.scale(s, s)
        c.translate(-px, -py)
        bubble12(c, x, q.y(y), w, r.d(52), r.S, left ? bgL : bgR, left)
        line(g, m, x + r.z(18), q.y(y + 26.5), { ...st, maxW: w - r.z(30) })
        c.restore()
        avatar12(g, r, ax + DX, y + 23, acol, k)
      })
    })
    // 输入栏：左小图标（四个点）+ 输入框（提示字）+ 右纸飞机发送
    mod(o, 'input', '输入栏', () => {
      const kI = ap(o, 0.25 + msgs.length * 0.16, 0.5)
      const yI = lay(r, 568, 447)
      const q = r.at(65 + DX, yI)
      withK(g, kI, () => {
        disc(g, q, 65 + DX, yI, 44, '#E8ECF1')
        for (const [dx, dy] of [[-7, 0], [7, 0], [0, -7], [0, 7]]) disc(g, q, 65 + DX + dx, yI + dy, 5, NAVY)
        block(c, q, 102 + DX, yI - 23, 268, 46, 23, '#EBEEF2')
        disc(g, q, 417 + DX, yI - 1, 60, pcol(o, 'sendCol', '发送键颜色', '#D6E4F5'))
        ico(g, 'send', q.x(416 + DX), q.y(yI), r.s(12), NAVY, r.s(2.6))
      })
      say(g, q, t('input'), 122 + DX, yI, 15, '#A6B1BE', 230, kI)
    })
  }
})

// 11 好物·图标三按钮（492 × 632）：顶宽图 + 中排三颗发光圆环图标按钮（购物袋 / 盾牌 / 货车）+ 下方小字 + 下排三小格；页脚两行
const X11 = [115, 247, 379]
card12({
  id: 'p12-goods-icons',
  name: '好物·三图标按钮',
  W: 492,
  H: 632,
  photos: [[40, 70, 410, 194], [56, 406, 118, 104], [188, 406, 118, 104], [320, 406, 116, 104]],
  // 横屏：左大图；右边从上到下：三颗图标按钮、三小格、页脚
  wide: [[40, 66, 420, 380], [486, 206, 108, 150], [608, 206, 108, 150], [730, 206, 104.67, 150]],
  round: [2.4, 1.8],
  texts: [
    ['head', '页眉', '好物推荐'],
    ['labels', '图标说明（/分隔）', '精选好物/品质保障/极速发货'],
    ['t1', '标题', '桌面好物清单'],
    ['t2', '说明', '3 件 · 已收藏']
  ],
  over: (o, t, g, r) => {
    mod(o, 'head', '页眉', () => head(g, r.at(47, 40), t('head'), 47, 40, 13, '#8B9AAF', ap(o, 0.1, 0.5)))
    // 图标说明 / 页脚说明共用小字颜色（「外观」里）
    const ink2 = pcol(o, 'ink2', '小字颜色', TXT2)
    mod(o, 'icons', '图标按钮', () => {
      const labels = listOf(t('labels'))
      const kinds: Ico[] = ['bag', 'shield', 'truck']
      const cols = ['#93B3F7', '#A6BBF0', '#B4BAEA']
      const ic = pcol(o, 'iconCol', '图标颜色', NAVY)
      const y = lay(r, 335, 120)
      lay(r, X11, [540, 662, 782.33]).forEach((x, i) => {
        const k = ap(o, 0.3 + i * 0.12, 0.5)
        const q = r.at(x, y)
        ring(g, q, x, y, 72, 3, cols[i], 'rgba(255,255,255,0.7)', k, 7)
        withK(g, k, () => ico(g, kinds[i], q.x(x), q.y(y + 1), r.s(16), ic, r.s(2.7)))
        if (labels[i]) line(g, labels[i], q.x(x), q.y(y + 52), HEI(r.s(11), ink2, 500, { align: 'center', maxW: r.d(116) }), k)
      })
    })
    mod(o, 'foot', '页脚', () => {
      const [x, y] = lay(r, [71, 553], [503, 408])
      const q = r.at(x, y)
      disc(g, q, x, y, 26, '#CAD4DE', ap(o, 0.6, 0.5))
      say(g, q, t('t1'), x + 21, y - 1, 17, pcol(o, 'ink', '字色', TXT), 300, ap(o, 0.65, 0.6), { weight: 600 })
      say(g, q, t('t2'), x + 21, y + 22, 10, ink2, 300, ap(o, 0.75, 0.6))
    })
  }
})

// 12 引言卡（490 × 632）：白色内卡 + 日落大图（口播）上白色「“ ”」+ 两行白字；图下「• 小字」、三颗页码点、底边小横条
card12({
  id: 'p12-quote-card',
  name: '引言卡·日落双引号',
  W: 490,
  H: 632,
  photos: [[66, 64, 358, 438]],
  // 横屏：白内卡铺满，日落大图变宽屏，引号 / 两行字照样压在图上
  wide: [[64, 60, 743.11, 316]],
  round: [2.4],
  texts: [
    ['head', '页眉', '每日一句'],
    ['q', '引言（两行）', '愿你被这个世界温柔以待\n— 日落手记'],
    ['by', '图下小字', '@晚风']
  ],
  back: (o, r) => {
    const bg = pcol(o, 'panelBg', '内卡颜色', WHITE)
    if (r.wide) panel(o.c, r, 36, 20, 799.11, 436, 20, bg)
    else panel(o.c, r, 38, 36, 414, 552, 20, bg)
    block(o.c, r, lay(r, 214, 412.56), lay(r, 589, 457), 46, 4, 2, '#D8DEE5')
  },
  over: (o, t, g, r) => {
    mod(o, 'head', '页眉', () => head(g, r.at(lay(r, 45, 70), 40), t('head'), lay(r, 45, 70), 40, 13, '#BFC9D5', ap(o, 0.1, 0.5)))
    mod(o, 'quote', '引言', () => {
      const ink = pcol(o, 'qInk', '字色', WHITE)
      // [开引号 x, y, 两行左端 x, 第一行 y, 第二行 y, 闭引号 x, y, 引号大小, 第一 / 二行字号, 第一 / 二行最宽]；
      // 横屏大图宽了一倍，整组放大 1.6 倍、挂在大图左上 / 右下角
      const L = lay(r, [105, 96, 134, 151, 183, 384, 470, 18, 16, 13, 260, 240], [126, 111, 173, 199, 250, 743, 325, 28.8, 25.6, 20.8, 560, 520])
      const q = r.at(L[0], L[1])
      quote(g, q.x(L[0]), q.y(L[1]), r.s(L[7]), ink, true, ap(o, 0.3, 0.5))
      const [q1, q2] = t('q').split('\n')
      const sh = 'rgba(0,0,0,0.28)'
      const qt = r.at(L[2], L[3])
      if (q1) line(g, q1, qt.x(L[2]), qt.y(L[3]), HEI(r.s(L[8]), ink, 600, { maxW: r.d(L[10]), shadow: sh }), ap(o, 0.45, 0.7))
      if (q2) line(g, q2, qt.x(L[2]), qt.y(L[4]), HEI(r.s(L[9]), ink, 500, { maxW: r.d(L[11]), shadow: sh }), ap(o, 0.6, 0.7))
      const qc = r.at(L[5], L[6])
      quote(g, qc.x(L[5]), qc.y(L[6]), r.s(L[7]), ink, false, ap(o, 0.8, 0.5))
    })
    mod(o, 'by', '图下小字', () => {
      const [x, y] = lay(r, [75, 523], [73, 400])
      head(g, r.at(x, y), t('by'), x, y, 10, '#8E9CAE', ap(o, 0.7, 0.5), 200, 10, TXT2)
    })
    mod(o, 'dots', '页码点', () => {
      const [x, y] = lay(r, [243, 556], [433.56, 430])
      pdots(g, r.at(x, y), [[x - 28, y, 14, '#C5CFD9'], [x, y, 14, '#C6D0DA'], [x + 28, y, 14, '#DBE1E8']], ap(o, 0.8, 0.5))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 第 4 排（卡高 490，接近方形）
// ═══════════════════════════════════════════════════════════════════

// 13 三竖格 + 滑块（488 × 490）：三张竖图并排 + 下面滑块指示（左小点 / 中蓝大圆 / 右灰圆）；页脚圆点 + 两行字
card12({
  id: 'p12-three-slider',
  name: '三竖图·滑块指示',
  W: 488,
  H: 490,
  photos: [[34, 72, 140, 254], [184, 72, 136, 254], [328, 74, 134, 252]],
  // 横屏：三张竖图拉宽并排铺满，滑块点仍落在图缝下面
  wide: [[34, 66, 258.5, 290], [304.5, 66, 258.5, 290], [575, 66, 258.5, 290]],
  round: [2.5],
  a: '#76AEF5',
  texts: [
    ['head', '页眉', '三连拍'],
    ['t1', '标题', '同一天的三种风景'],
    ['t2', '说明', '左右滑动查看']
  ],
  over: (o, t, g, r) => {
    mod(o, 'head', '页眉', () => head(g, r.at(43, lay(r, 43, 40)), t('head'), 43, lay(r, 43, 40), 14, '#97A6B8', ap(o, 0.1, 0.5)))
    mod(o, 'slider', '滑块指示', () => {
      const y = lay(r, 359, 384)
      disc(g, r, 59, y, 6, '#C3CBD5', ap(o, 0.35, 0.5))
      disc(g, r, lay(r, 179, 298.5), y, 38, o.a, ap(o, 0.42, 0.5))
      disc(g, r, lay(r, 323, 569), y + 1, 35, pcol(o, 'knobCol', '右侧圆颜色', '#D6E4EA'), ap(o, 0.5, 0.5))
    })
    mod(o, 'foot', '页脚', () => {
      const y = lay(r, 416, 428)
      const q = r.at(49, y)
      disc(g, q, 49, y, 26, '#D7DEE5', ap(o, 0.6, 0.5))
      say(g, q, t('t1'), 74, y - 1, 19, pcol(o, 'ink', '字色', TXT), lay(r, 380, 700), ap(o, 0.65, 0.6), { weight: 600 })
      say(g, q, t('t2'), 76, y + 22, 10, pcol(o, 'ink2', '小字颜色', TXT2), lay(r, 300, 600), ap(o, 0.75, 0.6))
    })
  }
})

// 14 内卡·左大右3（492 × 490）：白色内卡；左大图（背影草帽，口播）+ 右列三小格；页眉；页脚两行（圆点 + 字）
card12({
  id: 'p12-inner-card',
  name: '内卡·背影左大右三',
  W: 492,
  H: 490,
  photos: [[40, 74, 272, 302], [324, 74, 126, 82], [324, 166, 126, 94], [324, 270, 126, 106]],
  // 横屏：白内卡铺满；左大图 + 一张竖格 + 右边上下两小格
  wide: [[40, 74, 470, 318], [524, 74, 150, 318], [686, 74, 148.67, 153], [686, 239, 148.67, 153]],
  round: [2.4, 2],
  texts: [
    ['head', '页眉', '周末出逃'],
    ['t1', '标题', '在山与湖之间放空自己'],
    ['t2', '说明', '#旅行 #自然 #周末']
  ],
  back: (o, r) => {
    const bg = pcol(o, 'panelBg', '内卡颜色', WHITE)
    if (r.wide) panel(o.c, r, 22, 20, 830.67, 452, 22, bg)
    else panel(o.c, r, 22, 20, 446, 456, 22, bg)
  },
  over: (o, t, g, r) => {
    mod(o, 'head', '页眉', () => head(g, r.at(47, 43), t('head'), 47, 43, 13, '#9FB3C9', ap(o, 0.1, 0.5), 130, 13))
    mod(o, 'foot', '页脚', () => {
      const y = lay(r, 414, 420)
      const q = r.at(54, y)
      disc(g, q, 54, y, 28, '#C4D4E6', ap(o, 0.5, 0.5))
      say(g, q, t('t1'), 76, y - 1, 21, pcol(o, 'ink', '字色', TXT), lay(r, 370, 760), ap(o, 0.55, 0.6), { weight: 600 })
      disc(g, q, 52, y + 24, 12, '#E1E9F2', ap(o, 0.6, 0.5))
      say(g, q, t('t2'), 78, y + 23, 10, pcol(o, 'ink2', '小字颜色', TXT2), lay(r, 300, 700), ap(o, 0.65, 0.6))
    })
  }
})

/** 播放器控件（15）：rw 快退 / ff 快进（两个描边三角）/ pause（两竖条），x,y 中心（参考像素） */
function ctl(g: G, r: R, kind: 'rw' | 'ff' | 'pause', x: number, y: number, col: string): void {
  const c = g.c
  const z = r.z(1)
  c.save()
  c.translate(r.x(x), r.y(y))
  c.beginPath()
  if (kind === 'pause') {
    rrSub(c, -8.5 * z, -10.5 * z, 6.5 * z, 21 * z, 1.5 * z)
    rrSub(c, 2 * z, -10.5 * z, 6.5 * z, 21 * z, 1.5 * z)
    c.fillStyle = col
    c.fill()
  } else {
    if (kind === 'rw') c.scale(-1, 1)
    for (const ox of [-8.5, 0.5]) {
      c.moveTo(ox * z, -6 * z)
      c.lineTo((ox + 8) * z, 0)
      c.lineTo(ox * z, 6 * z)
      c.closePath()
    }
    strokeIt(c, col, 2.6 * z)
  }
  c.restore()
}

/** 白圆 ▶（15）：白圆 + 深蓝三角，x,y 中心、d 直径（参考像素） */
function playDisc(g: G, r: R, x: number, y: number, d: number, k: number): void {
  if (k <= 0) return
  const c = g.c
  const s = eb(k)
  const R0 = r.z(d / 2)
  c.save()
  c.globalAlpha *= clamp(k * 1.6, 0, 1)
  c.translate(r.x(x), r.y(y))
  c.scale(s, s)
  c.beginPath()
  c.arc(0, 0, R0, 0, TAU)
  c.shadowColor = 'rgba(0,0,0,0.18)'
  c.shadowBlur = r.z(10)
  c.fillStyle = 'rgba(255,255,255,0.96)'
  c.fill()
  noShadow(c)
  c.beginPath()
  c.moveTo(-R0 * 0.26, -R0 * 0.42)
  c.lineTo(R0 * 0.46, 0)
  c.lineTo(-R0 * 0.26, R0 * 0.42)
  c.closePath()
  c.lineJoin = 'round'
  c.lineWidth = R0 * 0.08
  c.strokeStyle = '#1D3F6E'
  c.stroke()
  c.fillStyle = '#1D3F6E'
  c.fill()
  c.restore()
}

// 15 播放器（492 × 490）：白色内卡；宽图（口播）+ 中央白圆 ▶；蓝色进度条 + 圆钮；快退 / 暂停 / 快进；页脚圆点 + 一行字
card12({
  id: 'p12-player',
  name: '播放器·进度控件',
  W: 492,
  H: 490,
  photos: [[40, 76, 408, 234]],
  // 横屏：白内卡铺满，宽屏播放器（进度条 / 控件 / 分隔线都拉满宽）
  wide: [[40, 58, 794.67, 282]],
  round: [2.8],
  a: '#599AD9',
  texts: [
    ['head', '页眉', '正在播放'],
    ['t', '标题', '山间晨雾 · Vlog']
  ],
  back: (o, r) => {
    const bg = pcol(o, 'panelBg', '内卡颜色', WHITE)
    if (r.wide) panel(o.c, r, 22, 16, 830.67, 460, 22, bg)
    else panel(o.c, r, 22, 22, 446, 448, 22, bg)
  },
  over: (o, t, g, r) => {
    const c = o.c
    // 横屏各行的 y：页眉 / 播放键 / 进度条 / 控件 / 分隔线 / 页脚；进度条左右端、圆钮停的位置
    const [yH, yP, yB, yC, yS, yF] = lay(r, [43, 206, 333, 370, 403, 433], [38, 199, 364, 399, 428, 453])
    const [x0b, x1b, xkb, xm] = lay(r, [40, 448, 118, 245], [40, 834.67, 192, 437.33])
    mod(o, 'head', '页眉', () => head(g, r.at(47, yH), t('head'), 47, yH, 14, '#8B9BB2', ap(o, 0.1, 0.5)))
    mod(o, 'play', '播放键', () => playDisc(g, r, xm - 1, yP, 76, ap(o, 0.3, 0.5)))
    mod(o, 'bar', '进度条', () => {
      const kP = ap(o, 0.45, 0.7)
      const track = pcol(o, 'trackCol', '进度条底色', '#E4E9EF')
      withK(g, kP, () => {
        const y = r.y(yB)
        const x0 = r.x(x0b)
        const xk = r.x(x0b) + (r.x(xkb) - r.x(x0b)) * kP
        c.beginPath()
        c.moveTo(x0, y)
        c.lineTo(r.x(x1b), y)
        strokeIt(c, track, r.z(4))
        c.beginPath()
        c.moveTo(x0, y)
        c.lineTo(xk, y)
        strokeIt(c, o.a, r.z(5))
        c.beginPath()
        c.arc(xk, y, r.z(8), 0, TAU)
        c.shadowColor = 'rgba(40,80,140,0.25)'
        c.shadowBlur = r.z(4)
        c.fillStyle = o.a
        c.fill()
      })
    })
    mod(o, 'ctl', '播放控件', () => {
      // 快退 / 快进是 #2E4466、暂停是更深的 NAVY；改了颜色三个一起变
      const cc = pcol(o, 'ctlCol', '控件颜色', '#2E4466')
      const pc = cc.toUpperCase() === '#2E4466' ? NAVY : cc
      withK(g, ap(o, 0.6, 0.5), () => {
        ctl(g, r, 'rw', xm - 94, yC, cc)
        ctl(g, r, 'pause', xm, yC, pc)
        ctl(g, r, 'ff', xm + 93, yC, cc)
        c.beginPath()
        c.moveTo(r.x(x0b), r.y(yS))
        c.lineTo(r.x(x1b), r.y(yS))
        strokeIt(c, '#EDF0F3', r.z(1.5))
      })
    })
    mod(o, 'foot', '页脚', () => {
      const q = r.at(54, yF)
      disc(g, q, 54, yF, 24, '#DEE4EA', ap(o, 0.7, 0.5))
      say(g, q, t('t'), 76, yF + 1, 17, pcol(o, 'ink', '字色', TXT), lay(r, 360, 700), ap(o, 0.75, 0.6), { weight: 600 })
    })
  }
})

// 16 图标清单（490 × 490，原图没有照片）：整屏口播压一层半透明卡片色 + 淡白内卡；五行深色圆环图标（♡ ☆ 纸飞机 铃铛 对话）+ 一行字；页码点
const Y16 = [95, 165, 235, 305, 375]
card12({
  id: 'p12-icon-list',
  name: '图标清单·五行圆环',
  W: 490,
  H: 490,
  host: true,
  texts: [['rows', '五行（/分隔）', '我的收藏/精选推荐/分享好友/开启提醒/留言互动']],
  // 横屏：左边一扇口播窗，右边一张清单面板（竖屏这一套整体挪 DX / DY）
  hostWide: [30, 28, 370, 434],
  over: (o, t, g, r) => {
    const [DX, DY] = lay(r, [0, 0], [386, -8])
    frost(o, 0.86, r)
    const pb16 = rgba(pcol(o, 'panelBg', '内卡颜色', WHITE), 0.6)
    withK(g, ap(o, 0, 0.4), () => panel(o.c, r, 30 + DX, 36 + DY, 425, 434, 22, pb16, 0.06))
    // 内卡左上角的小圆点（内卡的一部分，不单独做元件）
    disc(g, r, 44 + DX, 41 + DY, 12, '#B2BECE', ap(o, 0.1, 0.5))
    mod(o, 'rows', '图标清单', () => {
      const kinds: Ico[] = ['heart', 'star', 'send', 'bell', 'chat']
      const rows = listOf(t('rows')).slice(0, 5)
      const ic = pcol(o, 'iconCol', '图标颜色', NAVY)
      const ink = pcol(o, 'ink', '字色', TXT)
      Y16.forEach((y0, i) => {
        const y = y0 + DY
        const k = ap(o, 0.25 + i * 0.1, 0.5)
        const q = r.at(101 + DX, y)
        ring(g, q, 101 + DX, y, 52, 3.4, ic, WHITE, k)
        withK(g, k, () => ico(g, kinds[i], q.x(101 + DX), q.y(y + (i === 3 ? 1 : 0)), r.s(12.5), ic, r.s(2.6)))
        if (rows[i]) say(g, q, rows[i], 164 + DX, y, 23, ink, 260, k)
      })
    })
    mod(o, 'dots', '页码点', () => {
      const [x, y] = [244 + DX, 446 + DY]
      pdots(g, r.at(x, y), [[x - 30, y, 16, '#C7D2DD'], [x, y, 15, '#D7DEE6'], [x + 29, y, 14, '#DCE3E9']], ap(o, 0.8, 0.5))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 第 5 排（卡高 436，横长）
// ═══════════════════════════════════════════════════════════════════

// 17 马赛克 3+2（488 × 436）：上排三格（宽 / 窄 / 窄）+ 下排两格；页脚两行字
card12({
  id: 'p12-mosaic',
  name: '马赛克·上三下二',
  W: 488,
  H: 436,
  photos: [[36, 38, 176, 132], [224, 40, 110, 130], [346, 38, 108, 132], [36, 182, 220, 134], [268, 182, 186, 134]],
  // 横屏：马赛克拉宽铺满（上三下二），两行字在下面
  wide: [[36, 36, 330, 170], [378, 36, 220, 170], [610, 36, 221.56, 170], [36, 218, 440, 170], [488, 218, 343.56, 170]],
  // 宽格（第 1、4、5 张）一组，两张窄格一组
  round: [2.5, 2],
  grp: [0, 1, 1, 0, 0],
  texts: [
    ['t1', '标题', '这一周的生活碎片'],
    ['t2', '说明', '2024 · 春天']
  ],
  over: (o, t, g, r) => {
    mod(o, 'foot', '页脚', () => {
      const y = lay(r, 356, 424)
      const q = r.at(38, y)
      say(g, q, t('t1'), 38, y, 25, pcol(o, 'ink', '字色', TXT), lay(r, 410, 790), ap(o, 0.5, 0.6), { weight: 600 })
      say(g, q, t('t2'), 38, y + 29, 13, pcol(o, 'ink2', '小字颜色', TXT2), lay(r, 300, 600), ap(o, 0.6, 0.6))
    })
  }
})

/** 声波（18 页脚）：一道细中线 + 前面几颗小点 + 一串细竖条（跟着时间跳），x0..x1 / y 参考像素 */
const BARS18 = [5, 8, 4, 11, 17, 8, 23, 30, 13, 26, 31, 18, 10, 24, 14, 7, 19, 11, 6]
function wave18(g: G, r: R, x0: number, x1: number, y: number, col: string, k: number): void {
  if (k <= 0) return
  const c = g.c
  const z = r.z(1)
  const Y = r.y(y)
  c.save()
  c.globalAlpha *= clamp(k * 1.5, 0, 1)
  c.beginPath()
  c.moveTo(r.x(x0), Y)
  c.lineTo(r.x(x0) + (r.x(x1) - r.x(x0)) * clamp(k, 0, 1), Y)
  strokeIt(c, col, 1.4 * z)
  for (const dx of [6, 13]) {
    c.beginPath()
    c.arc(r.x(x0 + dx), Y, 2 * z, 0, TAU)
    c.fillStyle = col
    c.fill()
  }
  const a = x0 + 24
  const step = (x1 - 6 - a) / (BARS18.length - 1)
  c.beginPath()
  BARS18.forEach((h, i) => {
    const live = g.still ? 1 : 0.55 + 0.45 * Math.abs(Math.sin(g.t * 5.2 + i * 1.7))
    const hh = (h * live * clamp(k * 1.4 - (i / BARS18.length) * 0.4, 0, 1) * z) / 2
    const X = r.x(a + i * step)
    c.moveTo(X, Y - hh)
    c.lineTo(X, Y + hh)
  })
  strokeIt(c, col, 2 * z)
  c.restore()
}

// 18 音乐·左大右3（492 × 436）：左大图（耳机，口播）+ 右列三小格；图下「— 小字」；页脚圆头像 + 一行字 + 跳动声波
card12({
  id: 'p12-music',
  name: '音乐·耳机左大右三',
  W: 492,
  H: 436,
  photos: [[42, 32, 264, 270], [328, 32, 122, 80], [328, 122, 122, 84], [326, 216, 124, 86]],
  // 横屏：左大图 + 右侧三格一列；页脚一行，声波挪到右列下面
  wide: [[42, 32, 520, 360], [576, 32, 256.67, 113.33], [576, 155.33, 256.67, 113.33], [576, 278.67, 256.67, 113.33]],
  round: [2.4, 2],
  texts: [
    ['now', '图下小字', '正在收听'],
    ['t', '标题', '耳机里的夏天']
  ],
  over: (o, t, g, r) => {
    // 大图左上角的小圆点：钉在大图上（跟着图片格走，不做元件）
    const cl = o.cells[0]
    if (cl) dotPx(g, cl.x - r.d(5), cl.y + r.d(2), r.z(10) / 2, '#8D9FB2', ap(o, 0.1, 0.4))
    mod(o, 'now', '图下小字', () => {
      const y = lay(r, 321, 412)
      const q = r.at(44, y)
      const k = ap(o, 0.3, 0.5)
      withK(g, k, () => block(g.c, q, 44, y - 1.5, 13, 3, 1.5, '#A9B5C3'))
      say(g, q, t('now'), 62, y, 9, pcol(o, 'ink2', '字色', TXT2), lay(r, 200, 400), k)
    })
    const yF = lay(r, 357, 452)
    mod(o, 'foot', '页脚', () => {
      const q = r.at(61, yF)
      disc(g, q, 61, yF, 38, '#9FAEC0', ap(o, 0.4, 0.5))
      say(g, q, t('t'), 98, yF - 1, 15, pcol(o, 'ink', '字色', TXT), lay(r, 124, 400), ap(o, 0.5, 0.6), { weight: 600 })
    })
    mod(o, 'wave', '声波', () => {
      const [x0, x1] = lay(r, [226, 318], [576, 832.67])
      wave18(g, r.at(x0, yF), x0, x1, yF, pcol(o, 'waveCol', '颜色', '#66768E'), ap(o, 0.6, 0.8))
    })
  }
})

// 19 列表 feed（492 × 436）：四行（左小图 + 右边一张淡白行卡两行字）
const Y19 = [36, 124, 216, 306]
/** 19 横屏四列的左端 */
const X19 = [40, 242.67, 445.33, 648]
card12({
  id: 'p12-feed',
  name: '列表·四行feed',
  W: 492,
  H: 436,
  photos: Y19.map((y, i): Rect => [40, y, 132, i ? 80 : 76]),
  // 横屏：四条 feed 横排成四列（上图下卡）
  wide: X19.map((x): Rect => [x, 52, 186.67, 286]),
  round: [2],
  texts: [['rows', '四行（标题 说明/…）', '雪山下的清晨 3分钟前/城市日落时分 12分钟前/海边小镇漫步 1小时前/森林徒步记录 昨天']],
  back: (o, r) => {
    const bg = rgba(pcol(o, 'rowBg', '行卡颜色', WHITE), 0.78)
    if (r.wide) for (const x of X19) block(o.c, r, x, 346, 186.67, 100, 14, bg, [0.05, 10, 2])
    else for (const y of Y19) block(o.c, r, 176, y, 276, 82, 14, bg, [0.05, 10, 2])
  },
  over: (o, t, g, r) => {
    // 第一张小图左上角的小圆点：钉在图上（跟着图片格走，不做元件）
    const cl = o.cells[0]
    if (cl) dotPx(g, cl.x - r.d(6), cl.y - r.d(5), r.z(8) / 2, '#A7B3C1', ap(o, 0.1, 0.4))
    mod(o, 'rows', '列表文字', () => {
      const ink = pcol(o, 'ink', '字色', TXT)
      const ink2 = pcol(o, 'ink2', '小字颜色', TXT2)
      pairsOf(t('rows'))
        .slice(0, 4)
        .forEach(([h, s], i) => {
          const k = ap(o, 0.3 + i * 0.12, 0.5)
          // 竖屏行卡里两行字的起点；横屏是每列卡片的左上
          const [x, y] = lay(r, [190, Y19[i] + 24], [X19[i] + 14, 378])
          const q = r.at(x, y)
          say(g, q, h, x, y, 17, ink, lay(r, 250, 160), k, { weight: 600 })
          if (s) say(g, q, s, x + 2, lay(r, Y19[i] + 48, 405), 13, ink2, lay(r, 250, 160), k)
        })
    })
  }
})

/** 磨砂玻璃块（20）：把已经画好的画面在这块里模糊重画一遍 + 一层白，像素坐标 */
function glass(o: O, x: number, y: number, w: number, h: number, rad: number, blur: number, k: number): void {
  if (k <= 0) return
  const c = o.c
  const m = c.getTransform()
  c.save()
  c.globalAlpha *= clamp(k * 1.4, 0, 1)
  c.beginPath()
  rrSub(c, x, y, w, h, rad)
  c.save()
  c.clip()
  if (Math.abs(m.b) < 1e-6 && Math.abs(m.c) < 1e-6 && blur > 0.5) {
    const pad = blur * 2
    try {
      c.filter = `blur(${blur.toFixed(1)}px)`
      c.drawImage(c.canvas as CanvasImageSource, m.a * (x - pad) + m.e, m.d * (y - pad) + m.f, m.a * (w + pad * 2), m.d * (h + pad * 2), x - pad, y - pad, w + pad * 2, h + pad * 2)
    } catch {
      // 拿不到画布像素（极少数离屏环境）就只铺白
    }
    c.filter = 'none'
  }
  c.fillStyle = 'rgba(255,255,255,0.24)'
  c.fillRect(x, y, w, h)
  c.restore()
  strokeIt(c, 'rgba(255,255,255,0.4)', Math.max(1, h * 0.015))
  c.restore()
}

// 20 故事·全屏手写（490 × 436）：整屏日落（口播）；左上「• 小字」+ 右上 •••；中间白色手写卷线 + 空心小心 + 两道短撇 + 长白箭头；
// 底部磨砂玻璃条（白圆头像 + 两行白字）。元件按参考照片（440 × 376）落位：上面的贴顶、底栏贴底、手写跟画面中线
const SCRIB20: Pt[] = [
  [126, 180], [115, 189], [113, 197], [118, 201], [130, 197], [140, 191], [152, 185], [158, 182], [165, 190], [170, 198], [178, 197],
  [190, 190], [202, 182], [212, 174], [217, 170], [222, 171], [227, 176], [230, 178], [237, 173], [245, 163], [253, 156], [258, 157],
  [261, 163], [263, 168], [270, 165], [277, 163], [287, 161], [297, 157], [307, 153], [313, 149], [320, 152], [325, 155], [332, 151], [340, 145]
]
/** 20 左上小点 + 右上 •••：[x, 直径] */
const DOTS20: Array<[number, number]> = [[50, 8], [416, 4], [429, 7.5], [439, 7.5]]
card12({
  id: 'p12-story-hand',
  name: '故事页·全屏手写',
  W: 490,
  H: 436,
  host: true,
  texts: [
    ['head', '页眉', '我的故事'],
    ['name', '名字', '晚风小记'],
    ['sub', '说明', '日落时分 · 海边']
  ],
  over: (o, t, g0) => {
    const c = o.c
    const ds = numParam(o.p, 'decoScale', 1)
    // 参考照片 (22,22)-(462,398) 等比放进画面（contain），横向居中；上面的件贴顶、底栏贴底、手写跟画面中线
    const S = Math.min(o.w / 440, o.h / 376)
    const g: G = { ...g0, u: (S * 490 * ds) / 100 }
    const X = (x: number): number => o.w / 2 + (x - 242) * S
    // 横屏：左边的件贴左边、右边的件贴右边、底栏拉满宽（竖屏 / 方屏参考照片本来就是满宽，就是 X）
    const wd = wideOf(o)
    const XL = wd ? (x: number): number => (x - 22) * S : X
    const XR = wd ? (x: number): number => o.w - (462 - x) * S : X
    const Tp = (y: number): number => (y - 22) * S
    const Bt = (y: number): number => o.h - (398 - y) * S
    const Md = (y: number): number => o.h / 2 + (y - 210) * S
    const z = (px: number): number => px * S * ds
    const u = (px: number): number => (px * 100) / 490
    const sh = 'rgba(0,0,0,0.3)'
    // 顶 / 底各压一道很淡的暗渐层，白字压得住画面（浓度 ×「画面压暗」）
    const shade = pnum(o, 'shade', '画面压暗', 1, 0, 2, 0.01)
    const kS = o.thumb ? 1 : clamp(o.t / 0.5, 0, 1) * o.out
    c.save()
    c.globalAlpha *= kS
    const gt = c.createLinearGradient(0, 0, 0, Tp(110))
    gt.addColorStop(0, `rgba(0,0,0,${0.22 * shade})`)
    gt.addColorStop(1, 'rgba(0,0,0,0)')
    c.fillStyle = gt
    c.fillRect(0, 0, o.w, Tp(110))
    const gb = c.createLinearGradient(0, Bt(290), 0, o.h)
    gb.addColorStop(0, 'rgba(0,0,0,0)')
    gb.addColorStop(1, `rgba(0,0,0,${0.25 * shade})`)
    c.fillStyle = gb
    c.fillRect(0, Bt(290), o.w, o.h - Bt(290))
    c.restore()
    // 左上「• 小字」+ 右上 •••
    const kT = ap(o, 0.1, 0.5)
    const dot = (x: number, d: number): void => {
      c.beginPath()
      c.arc(x, Tp(48), z(d / 2), 0, TAU)
      c.shadowColor = sh
      c.shadowBlur = z(3)
      c.fillStyle = WHITE
      c.fill()
    }
    mod(o, 'head', '页眉', () => {
      withK(g, kT, () => dot(XL(DOTS20[0][0]), DOTS20[0][1]))
      line(g, t('head'), XL(62), Tp(48), HEI(u(10), WHITE, 600, { maxW: wd ? XR(400) - XL(62) : (300 - 62) * S, shadow: sh }), kT)
    })
    mod(o, 'menu', '右上圆点', () => withK(g, kT, () => DOTS20.slice(1).forEach(([x, d]) => dot(XR(x), d))))
    // 手写卷线 + 心 + 短撇 + 箭头（共用「涂鸦颜色」）
    const pc = pcol(o, 'penCol', '涂鸦颜色', WHITE)
    const lw = z(3.6)
    mod(o, 'scrib', '手写卷线', () => pen(c, SCRIB20.map(([x, y]): Pt => [X(x), Md(y)]), lw, pc, ap(o, 0.3, 1.2), sh))
    mod(o, 'heart', '空心小心', () => {
      const kH = ap(o, 1.2, 0.5)
      if (kH <= 0) return
      c.save()
      c.globalAlpha *= clamp(kH * 1.6, 0, 1)
      c.translate(X(373), Md(127))
      c.rotate((10 * Math.PI) / 180)
      c.scale(eb(kH), eb(kH))
      heart(c, 0, 0, z(12))
      c.shadowColor = sh
      c.shadowBlur = lw * 2
      strokeIt(c, pc, z(3))
      c.restore()
    })
    mod(o, 'arrow', '箭头 + 短撇', () => {
      const kD = ap(o, 1.4, 0.3)
      pen(c, [[X(350), Md(184)], [X(359), Md(180)]], z(2.6), pc, kD, sh)
      pen(c, [[X(343), Md(193)], [X(351), Md(190)]], z(2.6), pc, kD, sh)
      const kA = ap(o, 1.1, 0.8)
      pen(c, [[X(355), Md(204)], [X(298), Md(217)], [X(240), Md(232)], [X(180), Md(247)], [X(123), Md(260)]], z(4.2), pc, kA, sh)
      if (kA >= 0.97) {
        pen(c, [[X(134), Md(251)], [X(123), Md(260)]], z(4.2), pc, 1)
        pen(c, [[X(123), Md(260)], [X(138), Md(263)]], z(4.2), pc, 1)
      }
    })
    // 底部磨砂玻璃条：白圆头像 + 两行白字（横屏拉满宽）
    mod(o, 'bar', '底栏', () => {
      const kB = ap(o, 0.5, 0.6)
      glass(o, XL(43), Bt(321), wd ? XR(448) - XL(43) : (448 - 43) * S, (382 - 321) * S, 14 * S, 10 * S, kB)
      withK(g, kB, () => {
        c.beginPath()
        c.arc(XL(74), Bt(354), z(17), 0, TAU)
        c.fillStyle = WHITE
        c.fill()
      })
      const nw = wd ? XR(430) - XL(111) : (430 - 111) * S
      line(g, t('name'), XL(111), Bt(346), HEI(u(12), WHITE, 700, { maxW: nw, shadow: sh }), ap(o, 0.6, 0.6))
      line(g, t('sub'), XL(111), Bt(365), HEI(u(9), 'rgba(255,255,255,0.86)', 500, { maxW: nw, shadow: sh }), ap(o, 0.7, 0.6))
    })
  }
})
