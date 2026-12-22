/**
 * 「口播出镜」排版（layoutPb P21–P25：照「排版参考1/排版」里五张口播视频模板图复刻）的版面换算 + 共用元件。
 *
 * 版面（Board）：参考卡上模板内容那一块 —— 图集自己的「1. 圆形人像遮罩居中 + …」编号说明行、整张图的大标题
 * （「人物左侧 + 右侧时间轴」「9 种竖版口播视频模板」）都不算进来，也不画。坐标一律写参考卡放大 2 倍后的像素
 * （_tmp_pb/p2N/cNN.png 上量）。任何画幅都把版面等比放进画面（装得下为止）：
 * - 9:16：版面宽 = 画面宽（这几张参考卡都比 9:16 矮），多出来的高按 gy 插进指定的几道横缝（默认上下各一半）；
 * - 横屏 / 方屏：版面高 = 画面高，多出来的宽按 gx 插进指定的竖缝（默认左右各一半）；
 * - 画面比版面宽很多（16:9）时分栏：版面沿空着的横缝切成几段并排（见 Board.cuts），元件放大、铺满画面宽，不再只占中间一栏。
 * 格子（人物 / 素材）和装饰走同一套换算（splitRef 的 cellsAt），任何画幅里都对得齐、圆不变椭圆。
 * 1 单位 = 版面宽 / 100（9:16 下 = 画面宽 1%，和别的排版一样）；字号 / 图标半径写单位（B.k(参考像素) 换算）。
 *
 * 人物格 = 口播主画面（最下层轨道）。圆头像 / 圆角人像卡用 role 'face'（按人脸取景：脸放在格子 40%〜48% 高处、
 * 按格子大小推近）+ ring: false（框自己画，cellRing / cellHalo）；人物格总是最后画（压在素材格上面），
 * 所以人物格别和素材格叠在一起 —— 要叠（素材压在人物上）就给人物格写 front：按那几格的形状从人物格挖洞。
 * 出画的大椭圆人像、拱门形人像（四角不一样圆）写 oval / corners：格子框 = 露在画里的那块（人脸按它居中），
 * 形状走遮罩，cellPath / cellRing / cellFill 都按形状画。
 * 半屏 / 整屏高的大人像、9:16 下跟着拉长的竖条人像不加 face（face 格按格高推近，格子一高就推得太近），
 * 放第 0 格（没有 face 格时按顺序配：第 0 格 = 最下层轨道），给 maxA（宽高比上限）免得横屏里格子太扁、只剩胸口。
 * 整屏口播用 kit 的 host()。
 * 素材格 = 上层轨道按顺序填；没放素材时露出底层画的占位（slot：衬板 + 一个淡图标）。
 *
 * id 会存进工程，发布后不能改名。
 */
import { numParam } from '../motionParams'
import type { SplitCell, SplitMask } from '../split'
import { type O, type RefCell, cellKey, defPb, osc, pcol, txt } from '../splitRef'
import { TAU, clamp, rgba, rrSub } from '../stickerPack/kit'
import { type G, type Ico, type Pt, type TS, FONT, eb, eo, fillIt, ico, line, noShadow, strokeIt, textW } from './els'
import { cellRad } from './kit'

export type { G, O, Pt, RefCell }
// 各款常用的几样从 kit 转出去（少写一行 import）
export { ap, host, listOf, mod, pairsOf, pcol, pnum, psel, ptog, withK, wrapN } from './kit'
/** 文案读取器 */
export type T = (key: string) => string

// ═══════════════════════════════════════════════════════════════════
// 版面换算
// ═══════════════════════════════════════════════════════════════════

export type Board = {
  /** 版面在参考卡里的左上角（参考卡放大 2 倍后的像素，默认 0, 0） */
  x0?: number
  y0?: number
  W: number
  H: number
  /** 画面比版面高时，多出来的高插在哪几道横缝：[参考 y, 权重]（默认上下各一半 = 竖向居中） */
  gy?: Array<[number, number]>
  /** 画面比版面宽时（横屏 / 方屏），多出来的宽插在哪几道竖缝：[参考 x, 权重]（默认左右各一半） */
  gx?: Array<[number, number]>
  /**
   * 画面比版面宽时，先把版面横向按比例拉开，最多拉到 fx 倍（只拉位置，字号 / 尺寸照旧；stretch 'x' 的格子两条边各自落位、跟着变宽），
   * 还多出来的宽再按 gx 插缝。参考卡比 9:16 瘦的版面用：9:16 里元件按比例铺满（贴近参考），横屏 / 方屏仍是居中一栏，只松 fx 倍。默认 1（不拉）
   */
  fx?: number
  /**
   * 分栏的切口（参考 y）：画面比版面宽很多时（16:9），版面沿其中几道横缝切开、从左到右并排成几栏（每栏照旧按 gy 竖向插缝，gx 不用），
   * 栏数按「元件放得最大」挑，比原来的居中一栏大不到一成就不分。缺省 = 自动找：按默认文案空画一遍版面，
   * 什么都没画到的横条才能切（取中线）；false = 不分栏。有铺满整屏的格子（host）或贴画面边的格子（snap）的款不分栏
   */
  cuts?: number[] | false
  /**
   * 横屏 / 方屏（画面比 9:16 宽）专用的插缝：写了的项替掉上面的 gx / fx（9:16 照旧用上面那两项：比 9:16 还高的版面
   * 9:16 里本来也有横向空余，这样改横屏不会动到 9:16）。写了就不分栏，这一款横屏 / 方屏按插缝摆。
   * 元件要跟着插缝变宽的长度用 BM.wd，格子跟着变宽 / 贴边用 BCell.wide
   */
  wide?: { gx?: Array<[number, number]>; fx?: number }
}

/** 这一帧的版面换算 */
export type BM = {
  w: number
  h: number
  /** 参考像素 → 画面像素（等比） */
  s: number
  /** 1 单位（版面宽 / 100）的像素 */
  u: number
  /** 画面比版面宽（横屏 / 方屏）：版面竖向撑满，两边有空 */
  wide: boolean
  /** 画面比 9:16 宽（横屏 / 方屏）：Board.wide / BCell.wide 生效 */
  land: boolean
  x: (rx: number) => number
  y: (ry: number) => number
  p: (rx: number, ry: number) => Pt
  /**
   * 二维换算（分栏时按 ry 落在哪一栏算，不管这一遍画的是哪一栏）：铺满画面的柔光 / 波浪这类「底」用它，
   * 每栏各画一遍也落在同一个地方，栏缝两边接得上。不分栏时 = p
   */
  at: (rx: number, ry: number) => Pt
  /** 参考像素长度 → 画面像素（不含插进去的空余） */
  d: (len: number) => number
  /** 参考 x 从 l 到 r 那一段的宽（像素）：横屏 / 方屏里跟着插缝 / 拉开变宽（卡片、底条这类要跟着变宽的元件用），9:16 照旧 = d(r - l) */
  wd: (l: number, r: number) => number
  /** 参考像素长度 → 单位（字号 / 图标半径 / 线宽） */
  k: (len: number) => number
}

/** 画面比 9:16 宽（横屏 / 方屏）：Board.wide / BCell.wide 只在这种画面里生效 */
const landOf = (w: number, h: number): boolean => w / h > 9 / 16 + 1e-3

/** v 之前那几道缝分到的空余比例（正好落在缝上的分一半；elsTalk 的 gx 也用） */
export function share(gaps: Array<[number, number]>, v: number): number {
  let tot = 0
  let acc = 0
  for (const [p, w] of gaps) {
    tot += w
    if (p < v - 1e-6) acc += w
    else if (Math.abs(p - v) <= 1e-6) acc += w / 2
  }
  return tot > 0 ? acc / tot : 0.5
}

export function boardMap(b: Board, w: number, h: number): BM {
  const x0 = b.x0 ?? 0
  const y0 = b.y0 ?? 0
  const s = Math.min(w / b.W, h / b.H)
  const land = landOf(w, h)
  const wb = land ? b.wide : undefined
  // 横向先按比例拉开（最多 fx 倍），剩下的再插缝
  const f = clamp(w / (b.W * s), 1, Math.max(1, wb?.fx ?? b.fx ?? 1))
  const ex = Math.max(0, w - b.W * s * f)
  const ey = Math.max(0, h - b.H * s)
  const gx = wb?.gx ?? b.gx ?? [[x0, 1], [x0 + b.W, 1]]
  const gy = b.gy ?? [[y0, 1], [y0 + b.H, 1]]
  const X = (rx: number): number => (rx - x0) * s * f + ex * share(gx, rx)
  const Y = (ry: number): number => (ry - y0) * s + ey * share(gy, ry)
  return {
    w,
    h,
    s,
    u: (b.W / 100) * s,
    wide: w - b.W * s > 1,
    land,
    x: X,
    y: Y,
    p: (rx, ry) => [X(rx), Y(ry)],
    at: (rx, ry) => [X(rx), Y(ry)],
    d: (len) => len * s,
    wd: (l, r) => (land ? X(r) - X(l) : (r - l) * s),
    k: (len) => (len * 100) / b.W
  }
}

/**
 * 版面上的一格（参考像素）。默认整格按中心落位、等比缩放（圆 / 圆角卡任何画幅都不变形）；
 * stretch 'x' / 'y' / 'xy' = 那个方向两条边各自落位（插进格子中间的空余把格子撑长）；
 * snap 里写了 l / r / t / b 的边直接贴画面边（半屏人物格：上下左三边贴边）。
 */
export type BCell = {
  b: true
  x: number
  y: number
  w: number
  h: number
  stretch?: 'x' | 'y' | 'xy'
  snap?: string
  /**
   * 宽高比上限（宽 / 高）：撑长 / 贴边以后格子太扁就收窄（贴左边的从右边收，贴右边的从左边收，否则两边收）。
   * 竖屏口播塞进太扁的格子会只剩胸口，人物格一般给 0.75
   */
  maxA?: number
  /**
   * 横屏 / 方屏（画面比 9:16 宽）里替掉上面的 stretch / snap / maxA（配合 Board.wide：格子跟着插缝变宽、半屏人物贴画面边）。
   * 9:16 照旧按上面那几项
   */
  wide?: { stretch?: 'x' | 'y' | 'xy'; snap?: string; maxA?: number }
  /** 压在这一格上面的格子序号（人物格用：按它们的形状从人物格里挖洞，素材从洞里露出来）；和 oval / corners 不同时用 */
  front?: number[]
  /**
   * 椭圆形状（参考像素：圆心 x, y、半径 rx, ry）：格子框只管取景，画面只露出椭圆和格子框相交的那块。
   * 出画的大椭圆人像用：格子框 = 露在画里的那块（人脸按它居中），椭圆伸出画外的部分本来就看不见
   */
  oval?: [number, number, number, number]
  /** 四个角各自的圆角（参考像素：左上、右上、右下、左下）：拱门形人像这类四角不一样圆的格子 */
  corners?: [number, number, number, number]
  /**
   * 多边形格（参考像素，点可以伸出版面）：每个顶点各自按版面落位，格子框 = 外接框（裁进画面）。
   * 斜切分屏用：顶点给在版面上下边外面一截，任何画幅里斜边都通到画面边上。x / y / w / h 不用
   */
  poly?: Pt[]
  cell: Partial<RefCell>
}

export function bc(x: number, y: number, w: number, h: number, cell: Partial<RefCell> = {}, stretch?: 'x' | 'y' | 'xy', snap?: string, maxA?: number): BCell {
  return { b: true, x, y, w, h, stretch, snap, maxA, cell }
}

/** 圆格：圆心 + 直径（参考像素） */
export function bcircle(cx: number, cy: number, dia: number, cell: Partial<RefCell> = {}): BCell {
  return bc(cx - dia / 2, cy - dia / 2, dia, dia, { clip: 'circle', ...cell })
}

/** 多边形格：顶点（参考像素，可以伸出版面），见 BCell.poly */
export function bpoly(pts: Pt[], cell: Partial<RefCell> = {}): BCell {
  return { b: true, x: 0, y: 0, w: 0, h: 0, poly: pts, cell }
}

const isB = (c: BCell | RefCell): c is BCell => (c as BCell).b === true

function cellAt(m: BM, c0: BCell, w: number, h: number): RefCell {
  const c = m.land && c0.wide ? { ...c0, ...c0.wide } : c0
  if (c.poly?.length) {
    // 多边形格：顶点各自落位（画面比例），格子框 = 外接框裁进画面
    const pts = c.poly.map(([px, py]): Pt => [m.x(px) / w, m.y(py) / h])
    const xs = pts.map((p) => p[0])
    const ys = pts.map((p) => p[1])
    const x0 = clamp(Math.min(...xs), 0, 1)
    const y0 = clamp(Math.min(...ys), 0, 1)
    const x1 = clamp(Math.max(...xs), 0, 1)
    const y1 = clamp(Math.max(...ys), 0, 1)
    return { ...c.cell, clip: 'poly', poly: pts, x: x0, y: y0, w: Math.max(0.01, x1 - x0), h: Math.max(0.01, y1 - y0) }
  }
  const span = (a: number, len: number, f: (v: number) => number, stretch: boolean): [number, number] => {
    if (stretch) return [f(a), f(a + len)]
    const mid = f(a + len / 2)
    return [mid - (len * m.s) / 2, mid + (len * m.s) / 2]
  }
  const st = c.stretch ?? ''
  let [x0, x1] = span(c.x, c.w, m.x, st.includes('x'))
  let [y0, y1] = span(c.y, c.h, m.y, st.includes('y'))
  const snap = c.snap ?? ''
  if (snap.includes('l')) x0 = 0
  if (snap.includes('r')) x1 = w
  if (snap.includes('t')) y0 = 0
  if (snap.includes('b')) y1 = h
  if (c.maxA && x1 - x0 > (y1 - y0) * c.maxA) {
    const nw = (y1 - y0) * c.maxA
    if (snap.includes('l') && !snap.includes('r')) x1 = x0 + nw
    else if (snap.includes('r') && !snap.includes('l')) x0 = x1 - nw
    else {
      const mid = (x0 + x1) / 2
      x0 = mid - nw / 2
      x1 = mid + nw / 2
    }
  }
  return { ...c.cell, x: x0 / w, y: y0 / h, w: Math.max(1, x1 - x0) / w, h: Math.max(1, y1 - y0) / h }
}

// ═══════════════════════════════════════════════════════════════════
// 横屏分栏（elsTalk 的 P17–P20 / P26–P30 / P35–P37 也用这一套）
// ═══════════════════════════════════════════════════════════════════

/**
 * 分栏里的一栏：版面 ya..yb 这一段（参考 y）。B = 这一栏的换算；F = 同一套换算但版面内容挪到画外（只剩铺满画面的底），
 * 画这一栏上下空出来的那块用。tile = 这一栏管的画面横向范围（像素，和相邻一栏在缝中间分界），
 * top..bot = 这一段占的竖向范围（像素：切口那条空横条两边的沿落在画面上的位置，切口穿过的细竖线不进这一栏；第一栏从画面顶、最后一栏到画面底）
 */
export type Col<M> = { ya: number; yb: number; B: M; F: M; tile: [number, number]; top: number; bot: number }

/**
 * 找切口的结果（都是参考 y）：能切的横缝 [切在哪, 空横条上沿, 下沿]、有内容的横条、
 * 字和格子各占的竖向范围（meat：分出来的每一栏都得有字或格子，只剩点阵 / 细线这类装饰的一段不单独成栏）
 */
export type Probe = { cuts: Array<[number, number, number]>; ink: Array<[number, number]>; meat: Array<[number, number]> }

/** 分栏（或按内容收紧的一栏）比原来的居中一栏至少大这么多倍才换（差不多大就保持原样） */
const COL_GAIN = 1.06
/** 分栏时每栏的内容最多占画面高的几成（上下留边） */
const COL_FILL = 0.9
/** 最矮的一栏内容至少是最高那栏的几成（只剩一排小圆点的一栏不单独成栏；一两行标题 / 说明字可以） */
const COL_MIN = 0.08
/** 最多分几栏 */
const COL_MAX = 4
/** 一栏里 gy 缝最多插这一段高的几成（再多就整段上下居中：矮的一栏不会被拉散） */
const COL_STRETCH = 0.3
/** 版面内容挪到画外时挪多远（画面长边的倍数） */
export const COL_FAR = 8

/** 自测用：版式名 → 能不能分栏、找到的切口、16:9 下分成的段（tmp-audit/talk-wide 的换画幅总览读它） */
export const TALK_COLS = new Map<string, () => { can: boolean; H: number; probe: Probe | null; plan: Plan | null }>()

/**
 * 在 cuts（参考 y，升序）里挑 k - 1 道切口，让内容最高的一段最矮（一样高时挑各段更匀的）：返回各段 [ya, yb]。
 * cost = 这一段内容的高（版面上下留的空不算；Infinity = 这一段不能单独成栏）
 */
function balance(y0: number, y1: number, cuts: number[], k: number, cost: (ya: number, yb: number) => number): Array<[number, number]> | null {
  if (cuts.length < k - 1) return null
  let best: number[] | null = null
  let bestH = Infinity
  let bestV = Infinity
  const pick: number[] = []
  const walk = (from: number): void => {
    if (pick.length === k - 1) {
      const ys = [y0, ...pick, y1]
      const ds = ys.slice(0, -1).map((a, i) => cost(a, ys[i + 1]))
      const mean = ds.reduce((t, d) => t + d, 0) / k
      let hi = 0
      let v = 0
      for (const d of ds) {
        hi = Math.max(hi, d)
        v += (d - mean) ** 2
      }
      if (hi === Infinity) return
      if (hi < bestH - 1e-6 || (hi <= bestH + 1e-6 && v < bestV)) {
        bestH = hi
        bestV = v
        best = [...pick]
      }
      return
    }
    for (let i = from; i <= cuts.length - (k - 1 - pick.length); i += 1) {
      pick.push(cuts[i])
      walk(i + 1)
      pick.pop()
    }
  }
  walk(0)
  if (!best) return null
  const ys = [y0, ...(best as number[]), y1]
  return ys.slice(0, -1).map((a, i): [number, number] => [a, ys[i + 1]])
}

/** ya..yb 这一段里画了东西的那一截 [上, 下]（ink = 有内容的横条，参考 y；不知道就按整段，这一段什么都没有返回 null） */
export function inkSpan(ink: Array<[number, number]>, ya: number, yb: number): [number, number] | null {
  if (!ink.length) return [ya, yb]
  const runs = ink.filter(([a, z]) => z > ya && a < yb)
  if (!runs.length) return null
  return [Math.max(ya, Math.min(...runs.map((r) => r[0]))), Math.min(yb, Math.max(...runs.map((r) => r[1])))]
}

/** 分栏方案：各段 [ya, yb]、每段内容那一截 [上, 下]（参考 y）、比例（参考像素 → 画面像素） */
export type Plan = { segs: Array<[number, number]>; spans: Array<[number, number]>; s: number }

/**
 * 这个画幅怎么排（版面宽 W、高 H、上沿 y0，参考像素）：一栏按内容收紧（版面上下留的空不算）或分成 2–COL_MAX 栏，
 * 按「元件放得最大」挑：每栏宽 = 版面宽，内容最多占画面高的 COL_FILL；比原来的居中一栏大不到 COL_GAIN 倍、
 * 有一栏内容太少（< 最高那栏的 COL_MIN）或没有字 / 格子（meat）的不要。都不要返回 null（照旧居中一栏）。
 * pr（找切口的结果）用到才算（9:16 一般用不到）；cuts 缺省 = pr 找到的切口
 */
export function pickSegs(W: number, H: number, y0: number, pr: () => Probe, w: number, h: number, cuts: () => number[] = () => pr().cuts.map((q) => q[0])): Plan | null {
  let bestS = Math.min(w / W, h / H) * COL_GAIN
  let best: Plan | null = null
  // 竖屏（9:16 及更窄）照旧：版面比 9:16 还高的款 9:16 里本来就上下留边，不能因为「按内容收紧能放大」就变样
  if (w / h <= 9 / 16 + 1e-3) return null
  // 一栏都放不大（画面比版面窄：宽度先到顶）就不用量了
  if (w / W <= bestS) return null
  const ink = (): Array<[number, number]> => pr().ink
  const cost = (a: number, z: number): number => {
    const sp = inkSpan(ink(), a, z)
    if (!pr().meat.some(([p, q]) => Math.min(q, z) - Math.max(p, a) >= 0.5 * (q - p))) return Infinity
    return sp ? sp[1] - sp[0] : 0
  }
  for (let k = 1; k <= COL_MAX; k += 1) {
    if (w / (k * W) <= bestS) break
    const segs = k === 1 ? ([[y0, y0 + H]] as Array<[number, number]>) : balance(y0, y0 + H, cuts(), k, cost)
    if (!segs) break
    const spans = segs.map(([a, z]) => inkSpan(ink(), a, z))
    if (spans.some((v) => !v)) continue
    const hs = (spans as Array<[number, number]>).map(([a, z]) => Math.max(1, z - a))
    if (Math.min(...hs) < COL_MIN * Math.max(...hs)) continue
    const s = Math.min(w / (k * W), (h * COL_FILL) / Math.max(...hs))
    if (s > bestS) {
      bestS = s
      best = { segs, spans: spans as Array<[number, number]>, s }
    }
  }
  return best
}

/**
 * 分栏的换算：各栏同一个比例（最高那段竖向放满 / 栏宽横向放满，取小的），横向照旧最多拉开 fx 倍，
 * 剩下的宽均分到两边和栏缝里。每栏竖向多出来的高：先按落在这一段中间的 gy 缝分（最多这段高的 COL_STRETCH），
 * 其余放到这一段上下两头 —— 知道这一段哪里画了东西（ink：找切口时量的有内容的横条，参考 y）就让内容竖向居中，
 * 不知道就按份数（版面原来的上下两头按 gy 里两头的份数，切口那头按两头份数的平均）
 */
function colsOf(b: Board, plan: Plan, w: number, h: number, edge: (y: number) => [number, number] = (y) => [y, y]): Array<Col<BM>> {
  const { segs, spans, s } = plan
  const x0 = b.x0 ?? 0
  const y0 = b.y0 ?? 0
  const n = segs.length
  const f = clamp(w / (n * b.W * s), 1, Math.max(1, b.fx ?? 1))
  const cw = b.W * s * f
  const gap = Math.max(0, w - n * cw) / (n + 1)
  const gy = b.gy ?? [[y0, 1], [y0 + b.H, 1]]
  const endW = (top: boolean): number => gy.reduce((t, [p, v]) => t + ((top ? p <= y0 + 8 : p >= y0 + b.H - 8) ? v : 0), 0)
  const cutW = (endW(true) + endW(false)) / 2
  const far = COL_FAR * Math.max(w, h)
  const maps = segs.map(([ya, yb], i) => {
    const left = gap + i * (cw + gap)
    const inner = gy.filter(([p]) => p > ya + 1e-6 && p < yb - 1e-6)
    const wi = inner.reduce((t, [, v]) => t + v, 0)
    const wt = i === 0 ? endW(true) : cutW
    const wb = i === n - 1 ? endW(false) : cutW
    // 竖向多出来的高（按内容那一截算）：中间的 gy 缝先分一点，其余让内容上下居中
    const [ca, cb] = spans[i]
    const ey = Math.max(0, h - (cb - ca) * s)
    const ei = wi > 0 ? Math.min(wt + wb > 0 ? (ey * wi) / (wi + wt + wb) : ey, COL_STRETCH * (cb - ca) * s) : 0
    const lift = (ry: number): number => (ry <= ya ? 0 : ry >= yb ? ei : ei * share(inner, ry))
    const et = h / 2 - ((ca + cb) / 2 - ya) * s - (lift(ca) + lift(cb)) / 2
    const Y = (ry: number): number => (ry - ya) * s + et + lift(ry)
    return { left, X: (rx: number): number => left + (rx - x0) * s * f, Y }
  })
  const at = (rx: number, ry: number): Pt => {
    const q = maps[Math.max(0, segs.findIndex(([, yb], i) => ry < yb || i === n - 1))]
    return [q.X(rx), q.Y(ry)]
  }
  const base = {
    w,
    h,
    s,
    u: (b.W / 100) * s,
    wide: gap > 0.5,
    land: landOf(w, h),
    at,
    d: (len: number) => len * s,
    wd: (l: number, r: number) => (r - l) * s * f,
    k: (len: number) => (len * 100) / b.W
  }
  return segs.map(([ya, yb], i): Col<BM> => {
    const { left, X, Y } = maps[i]
    const FX = (rx: number): number => X(rx) + far
    return {
      ya,
      yb,
      B: { ...base, x: X, y: Y, p: (rx, ry) => [X(rx), Y(ry)] },
      F: { ...base, x: FX, y: Y, p: (rx, ry) => [FX(rx), Y(ry)] },
      tile: [i === 0 ? 0 : (maps[i - 1].left + cw + left) / 2, i === n - 1 ? w : (left + cw + maps[i + 1].left) / 2],
      top: i === 0 ? 0 : Y(edge(ya)[1]),
      bot: i === n - 1 ? h : Y(edge(yb)[0])
    }
  })
}

/** 竖向中线在 mid（参考 y）的东西落在哪一栏 */
export function colAt<M>(cols: Array<Col<M>>, mid: number): Col<M> {
  return cols.find((q) => mid < q.yb) ?? cols[cols.length - 1]
}

/** 格子落在哪一栏（按格子竖向中线） */
function colOfCell(cols: Array<Col<BM>>, c: BCell): Col<BM> {
  let mid = c.y + c.h / 2
  if (c.poly?.length) {
    const ys = c.poly.map((p) => p[1])
    mid = (Math.min(...ys) + Math.max(...ys)) / 2
  }
  return colAt(cols, mid)
}

/**
 * 分栏画一层装饰：每栏在自己那块（tile × top..bot）里按这一栏的换算画一遍，tile 里上下空出来的那块再按 F 画一遍
 * （版面内容在画外，只剩铺满画面的底 / 挂在格子上的影子）。每个像素只画一次，边界对齐到设备像素，接缝不露底、不叠两层
 */
export function paintCols<M>(o: O, cols: Array<Col<M>>, draw: (m: M) => void): void {
  const c = o.c
  const m = c.getTransform()
  const flat = Math.abs(m.b) < 1e-9 && Math.abs(m.c) < 1e-9 && Math.abs(m.a) > 1e-9 && Math.abs(m.d) > 1e-9
  const sx = (x: number): number => (flat ? (Math.round(m.a * x + m.e) - m.e) / m.a : Math.round(x))
  const sy = (y: number): number => (flat ? (Math.round(m.d * y + m.f) - m.f) / m.d : Math.round(y))
  const big = 4 * Math.max(o.w, o.h)
  const last = cols.length - 1
  cols.forEach((q, i) => {
    const L = i === 0 ? -big : sx(q.tile[0])
    const R = i === last ? big : sx(q.tile[1])
    const T = i === 0 ? -big : sy(q.top)
    const D = i === last ? big : sy(q.bot)
    c.save()
    c.beginPath()
    c.rect(L, T, R - L, D - T)
    c.clip()
    draw(q.B)
    c.restore()
    if (i === 0 && i === last) return
    c.save()
    c.beginPath()
    if (i > 0) c.rect(L, -big, R - L, T + big)
    if (i < last) c.rect(L, D, R - L, big - D)
    c.clip()
    draw(q.F)
    c.restore()
  })
}

/** 小画布（找切口用；拿不到就 null = 不分栏） */
function scratch(w: number, h: number): CanvasRenderingContext2D | null {
  try {
    if (typeof document !== 'undefined') {
      const el = document.createElement('canvas')
      el.width = w
      el.height = h
      return el.getContext('2d', { willReadFrequently: true })
    }
    if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true }) as unknown as CanvasRenderingContext2D
  } catch {
    // 拿不到画布就不分栏
  }
  return null
}

/** 比例格子 → 像素格子（找切口用） */
export function toPx(q: RefCell, w: number, h: number): SplitCell {
  return { ...q, x: q.x * w, y: q.y * h, w: q.w * w, h: q.h * h, poly: q.poly?.map(([x, y]): [number, number] => [x * w, y * h]) }
}

/** 格子连拍立得 / 卡片白边的框（像素，没转角；白边宽见 split 的 paintMat，卡片白边按 1080 宽画面的 6 像素折算） */
function matRect(q: SplitCell, pw: number): [number, number, number, number] {
  if (!q.mat) return [q.x, q.y, q.w, q.h]
  const pad = q.mat === 'polaroid' ? Math.min(q.w, q.h) * (q.matPad ?? 0.06) : (6 * pw) / 1080
  const foot = q.mat === 'polaroid' ? pad * (q.matFoot ?? 1.6) : pad
  return [q.x - pad, q.y - pad, q.w + pad * 2, q.h + pad + foot]
}

/** 格子画出来占的框（像素：连白边、按转角转过以后的外接框） */
function pxBox(q: SplitCell, pw: number): [number, number, number, number] {
  if (q.poly?.length) {
    const xs = q.poly.map((p) => p[0])
    const ys = q.poly.map((p) => p[1])
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
  }
  const [x, y, w, h] = matRect(q, pw)
  const cx = q.x + q.w / 2
  const cy = q.y + q.h / 2
  const a = ((q.rotate ?? 0) * Math.PI) / 180
  const co = Math.cos(a)
  const si = Math.sin(a)
  const xs: number[] = []
  const ys: number[] = []
  for (const [px, py] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) {
    xs.push(cx + (px - cx) * co - (py - cy) * si)
    ys.push(cy + (px - cx) * si + (py - cy) * co)
  }
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}

/** 找切口时把格子涂成实色（格子算内容，不能切开；连拍立得白边、按转角转） */
export function fillCells(c: CanvasRenderingContext2D, cells: SplitCell[]): void {
  c.save()
  c.fillStyle = '#FF00FF'
  for (const q of cells) {
    c.save()
    if (q.rotate && !q.poly?.length) {
      const cx = q.x + q.w / 2
      const cy = q.y + q.h / 2
      c.translate(cx, cy)
      c.rotate((q.rotate * Math.PI) / 180)
      c.translate(-cx, -cy)
    }
    c.beginPath()
    if (q.poly?.length) q.poly.forEach(([x, y], j) => (j ? c.lineTo(x, y) : c.moveTo(x, y)))
    else c.rect(...matRect(q, c.canvas.width))
    c.fill()
    c.restore()
  }
  c.restore()
}

/**
 * 自动找切口：版面原比例的小画布（pw × ph）上空画两遍 —— draw(c, true) 正常画（格子涂成实色），draw(c, false) 把版面内容挪到画外
 * （只剩铺满画面的底、挂在格子上的影子 / 描边：分栏时它们跟着格子走），两遍一样的横条就是空的。只穿过一道细竖线的也算空
 * （步骤 / 时间轴的连线切开没关系；斜着的细线、小枝叶不算）。比 minRun（像素）高、不贴版面上下边的空条取中线
 * （条里有完全空的一段就取那一段的中线）；ref 把画布 y 换成参考 y。
 * 正常画那一遍记下每段字的框：字框算画到了（挂在格子上的说明字两遍画在同一处，比不出来），字和上下紧挨着它的东西
 * （TEXT_GAP 个字高以内、横向落在字框里的：上一行字、配的图标）之间的空也算（一段字不会切在两行中间，图标和它的说明字不会分进两栏）。
 * 两遍都画在同一处的字是挂在格子上的说明字（跟着格子走）：它和上下最近的那一格之间也算画到了，不会和格子分进两栏。
 * 完全空的条，切口两边的沿都取中线（挂在格子上的影子 / 描边比不出来，栏从中线分界，少切掉一点）；
 * 字和格子（cells，像素）的竖向范围算 meat。拿不到画布 / 画的时候出错 → 不分栏
 */
export function scanRows(pw: number, ph: number, minRun: number, ref: (py: number) => number, cells: SplitCell[], draw: (c: CanvasRenderingContext2D, real: boolean) => void): Probe {
  const c = scratch(pw, ph)
  if (!c) return { cuts: [], ink: [], meat: [] }
  const own = c as unknown as Record<string, unknown>
  const texts: Array<[number, number, number, number]> = []
  const stay: Array<[number, number, number, number]> = []
  try {
    const shot = (real: boolean): Uint8ClampedArray => {
      c.setTransform(1, 0, 0, 1, 0, 0)
      c.clearRect(0, 0, pw, ph)
      for (const name of ['fillText', 'strokeText'] as const) {
        const fn = c[name].bind(c)
        own[name] = (s: string, x: number, y: number, mw?: number): void => {
          textBox(c, s, x, y, real ? texts : stay)
          if (mw === undefined) fn(s, x, y)
          else fn(s, x, y, mw)
        }
      }
      c.save()
      try {
        draw(c, real)
      } finally {
        delete own.fillText
        delete own.strokeText
      }
      c.restore()
      return c.getImageData(0, 0, pw, ph).data
    }
    const a = shot(true)
    const z = shot(false)
    // 画到了的像素（两遍差 > 4 就算画到了；底是同一份，差的只有版面内容）
    const hit = new Uint8Array(pw * ph)
    for (let j = 0, i = 0; j < pw * ph; j += 1, i += 4) {
      if (Math.abs(a[i] - z[i]) > 4 || Math.abs(a[i + 1] - z[i + 1]) > 4 || Math.abs(a[i + 2] - z[i + 2]) > 4 || Math.abs(a[i + 3] - z[i + 3]) > 4) hit[j] = 1
    }
    for (const [l, t, r, b] of texts) {
      const x0 = clamp(Math.floor(l), 0, pw)
      const x1 = clamp(Math.ceil(r), 0, pw)
      for (let y = clamp(Math.floor(t), 0, ph); y < clamp(Math.ceil(b), 0, ph); y += 1) hit.fill(1, y * pw + x0, y * pw + x1)
    }
    for (const box of texts) glue(hit, pw, ph, box)
    const boxes = cells.map((q) => pxBox(q, pw))
    for (const box of stay) glueCell(hit, pw, ph, box, boxes)
    // 每行画到了几个像素、最左 / 最右在哪
    const ink: number[] = []
    const lo: number[] = []
    const hi: number[] = []
    for (let y = 0; y < ph; y += 1) {
      let n = 0
      let l = pw
      let r = -1
      for (let x = 0; x < pw; x += 1) {
        if (hit[y * pw + x]) {
          n += 1
          l = Math.min(l, x)
          r = x
        }
      }
      ink.push(n)
      lo.push(l)
      hi.push(r)
    }
    const thin = Math.max(2, Math.round(pw * 0.012))
    const out: Array<[number, number, number]> = []
    for (let y = 0; y < ph;) {
      if (ink[y] > thin) {
        y += 1
        continue
      }
      let e = y
      while (e < ph && ink[e] <= thin) e += 1
      // 整条里画到的像素得在同一道竖线上（横向跨度不超过 thin + 2）
      let l = pw
      let r = -1
      for (let j = y; j < e; j += 1) {
        if (!ink[j]) continue
        l = Math.min(l, lo[j])
        r = Math.max(r, hi[j])
      }
      if (r >= 0 && r - l > thin + 2) {
        // 不是一道竖线：只认里面完全空的那几段
        for (let j = y; j < e;) {
          let q = j
          while (q < e && ink[q] === 0) q += 1
          if (j > 0 && q < ph && q - j >= minRun) out.push([ref((j + q) / 2), ref((j + q) / 2), ref((j + q) / 2)])
          j = q + 1
        }
        y = e
        continue
      }
      if (y > 0 && e < ph && e - y >= minRun) {
        // 条里最长的一段完全空的（没有就整条）取中线；整条完全空的，两边的沿也取中线
        let mid = (y + e) / 2
        let run = 0
        for (let j = y; j < e;) {
          let q = j
          while (q < e && ink[q] === 0) q += 1
          if (q - j > run && q - j >= 2) {
            run = q - j
            mid = (j + q) / 2
          }
          j = q + 1
        }
        out.push(r < 0 ? [ref(mid), ref(mid), ref(mid)] : [ref(mid), ref(y), ref(e)])
      }
      y = e
    }
    // 有内容的横条（参考 y）：分栏时每栏按它竖向居中
    const runs: Array<[number, number]> = []
    for (let y = 0; y < ph;) {
      if (!ink[y]) {
        y += 1
        continue
      }
      let e = y
      while (e < ph && ink[e]) e += 1
      runs.push([ref(y), ref(e)])
      y = e
    }
    const meat: Array<[number, number]> = [
      ...texts.map(([, t, , b]): [number, number] => [ref(t), ref(b)]),
      ...cells.map((q): [number, number] => {
        const bx = pxBox(q, pw)
        return [ref(bx[1]), ref(bx[3])]
      })
    ]
    return { cuts: out, ink: runs, meat }
  } catch {
    return { cuts: [], ink: [], meat: [] }
  }
}

/** 字和上下紧挨着的东西隔着不到几个字高算一组（找切口时合上，不切开）：行距、图标和说明字一般在这以内，标题 / 说明行和上面一块之间一般隔得更开 */
const TEXT_GAP = 0.8

/**
 * 挂在格子上的字（像素框；版面内容挪到画外那一遍还画在画里的）和上下最近、横向有重叠的那一格之间涂成画到了
 * （分栏时这类字跟着格子走，切口不能落在它们中间）
 */
function glueCell(hit: Uint8Array, pw: number, ph: number, [l, t, r, b]: [number, number, number, number], boxes: Array<[number, number, number, number]>): void {
  let best: [number, number, number, number] | null = null
  let gap = Infinity
  for (const q of boxes) {
    if (Math.min(r, q[2]) <= Math.max(l, q[0])) continue
    const g = Math.max(t - q[3], q[1] - b)
    if (g < gap) {
      gap = g
      best = q
    }
  }
  if (!best || gap <= 0) return
  const x0 = clamp(Math.floor(l), 0, pw)
  const x1 = clamp(Math.ceil(r), 0, pw)
  const ya = clamp(Math.floor(t > best[3] ? best[3] : b), 0, ph)
  const yb = clamp(Math.ceil(t > best[3] ? t : best[1]), 0, ph)
  for (let y = ya; y < yb; y += 1) hit.fill(1, y * pw + x0, y * pw + x1)
}

/**
 * 字框（像素 [左, 上, 右, 下]）往上 / 往下 TEXT_GAP 个字高以内、横向落在字框里的第一处画到的东西：中间的空涂成画到了。
 * 贴着字框的一两行（字自己的毛边）跳过
 */
function glue(hit: Uint8Array, pw: number, ph: number, [l, t, r, b]: [number, number, number, number]): void {
  const x0 = clamp(Math.floor(l), 0, pw - 1)
  const x1 = clamp(Math.ceil(r), 0, pw - 1)
  if (x1 < x0) return
  const reach = TEXT_GAP * (b - t)
  const row = (y: number): boolean => {
    for (let x = x0; x <= x1; x += 1) if (hit[y * pw + x]) return true
    return false
  }
  const walk = (from: number, step: 1 | -1, lim: number): void => {
    let y = from
    for (let k = 0; k < 2 && y >= 0 && y < ph && row(y); k += 1) y += step
    let e = y
    while (e >= 0 && e < ph && (e - lim) * step <= 0 && !row(e)) e += step
    if (e < 0 || e >= ph || (e - lim) * step > 0 || e === y) return
    for (let q = y; q !== e; q += step) hit.fill(1, q * pw + x0, q * pw + x1 + 1)
  }
  walk(Math.floor(t) - 1, -1, t - reach)
  walk(Math.ceil(b), 1, b + reach)
}

/** 记下一段字在画布上的框（像素，按当前变换；空字 / 画在画布外的不记） */
function textBox(c: CanvasRenderingContext2D, s: string, x: number, y: number, out: Array<[number, number, number, number]>): void {
  if (!s.trim()) return
  const m = c.measureText(s)
  const l = x - m.actualBoundingBoxLeft
  const r = x + m.actualBoundingBoxRight
  const t = y - m.actualBoundingBoxAscent
  const b = y + m.actualBoundingBoxDescent
  if (!(r > l) || !(b > t)) return
  const tf = c.getTransform()
  const xs: number[] = []
  const ys: number[] = []
  for (const [px, py] of [[l, t], [r, t], [l, b], [r, b]]) {
    xs.push(tf.a * px + tf.c * py + tf.e)
    ys.push(tf.b * px + tf.d * py + tf.f)
  }
  const box: [number, number, number, number] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
  if (box[2] < 0 || box[3] < 0 || box[0] > c.canvas.width || box[1] > c.canvas.height) return
  out.push(box)
}

/** 找切口时用的装饰上下文（默认文案、静止帧、格子是 cells） */
export function probeO(c: CanvasRenderingContext2D, w: number, h: number, cells: SplitCell[], a = '#FF6FB5', b = '#FFFFFF'): O {
  return { c, w, h, u: Math.min(w, h) / 100, t: 30, d: 60, p: {}, thumb: true, intro: 1, out: 1, cells, a, b, flip: false } as unknown as O
}

/** talk 款找切口：版面原比例画在 240 像素宽的小画布上（≥ 4 参考像素高的空条才能切） */
function probeCuts(s: TalkSpec, cellsAt: (w: number, h: number) => RefCell[], dict: Record<string, string>): Probe {
  const b = s.board
  const pw = 240
  const ph = Math.max(16, Math.round((b.H * pw) / b.W))
  const B = boardMap(b, pw, ph)
  const far = COL_FAR * Math.max(pw, ph)
  const px = cellsAt(pw, ph).map((q) => toPx(q, pw, ph))
  const FX = (rx: number): number => B.x(rx) + far
  const off: BM = { ...B, x: FX, p: (rx, ry) => [FX(rx), B.y(ry)] }
  return scanRows(pw, ph, Math.max(2, 4 * B.s), (py) => (b.y0 ?? 0) + py / B.s, px, (c, real) => {
    const o = probeO(c, pw, ph, px, s.a, s.b)
    const M = real ? B : off
    const g: G = { c, u: M.u, t: o.t, still: true }
    c.save()
    s.under?.(o, M, g)
    c.restore()
    if (real) fillCells(c, px)
    c.save()
    s.over?.(o, (key) => txt(o, key, dict[key] ?? ''), g, M)
    c.restore()
  })
}

// ═══════════════════════════════════════════════════════════════════
// 登记
// ═══════════════════════════════════════════════════════════════════

export type TalkSpec = {
  /** 版式名（效果 id = fx-split-pb-<id>） */
  id: string
  name: string
  board: Board
  /** 版面格（bc / bcircle）或现成的比例格（kit 的 host() 整屏口播） */
  cells: Array<BCell | RefCell>
  /** 素材格默认入场动画 */
  anim?: string
  a?: string
  b?: string
  /** 文案参数：[key, 面板标签, 默认值] */
  texts?: Array<[string, string, string]>
  under?: (o: O, B: BM, g: G) => void
  over?: (o: O, t: T, g: G, B: BM) => void
  defaults?: Record<string, number | string | boolean>
  rounds?: Array<[string, string, number]>
}

/** 元件画笔环境（u 乘「装饰字号」） */
function penOf(B: BM, o: O): G {
  return { c: o.c, u: B.u * numParam(o.p, 'decoScale', 1), t: o.t, still: o.thumb }
}

/** 第 j 格按「图片格」位移 / 缩放挪过以后的框（像素：x, y, w, h；和 splitRef 的 moveCell 一个算法） */
function liveBox(q: RefCell, values: Parameters<SplitMask>[3], j: number, width: number, height: number): [number, number, number, number] {
  const sc = Math.max(0.05, numParam(values, cellKey(j, 's'), 1))
  const w = q.w * sc * width
  const h = q.h * sc * height
  const x = (q.x + q.w / 2 + numParam(values, cellKey(j, 'x'), 0)) * width - w / 2
  const y = (q.y + q.h / 2 + numParam(values, cellKey(j, 'y'), 0)) * height - h / 2
  return [x, y, w, h]
}

/** 格子形状：往格子框（像素）里加子路径，grow = 往外扩几像素 */
type ShapeFn = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, grow: number) => void
/** 形状格的遮罩 → 形状（cellPath 认它：描边 / 柔光 / 底色 / 挖洞都跟着形状走，不按格子框） */
const SHAPES = new WeakMap<SplitMask, ShapeFn>()

/** 四角各自圆角的圆角矩形子路径（r = 左上、右上、右下、左下，像素；相邻两角加起来超过边长就一起按比例收小） */
export function rrCorners(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number[]): void {
  const [a, b, d, e] = r.map((v) => Math.max(0, v))
  const f = Math.min(1, w / Math.max(1e-6, a + b), w / Math.max(1e-6, e + d), h / Math.max(1e-6, a + e), h / Math.max(1e-6, b + d))
  const [tl, tr, br, bl] = [a * f, b * f, d * f, e * f]
  c.moveTo(x + tl, y)
  c.lineTo(x + w - tr, y)
  if (tr > 0) c.arcTo(x + w, y, x + w, y + tr, tr)
  c.lineTo(x + w, y + h - br)
  if (br > 0) c.arcTo(x + w, y + h, x + w - br, y + h, br)
  c.lineTo(x + bl, y + h)
  if (bl > 0) c.arcTo(x, y + h, x, y + h - bl, bl)
  c.lineTo(x, y + tl)
  if (tl > 0) c.arcTo(x, y, x + tl, y, tl)
  c.closePath()
}

/** BCell 的 oval / corners → 相对格子框的形状（格子任何画幅里都等比缩放，比例不变，圆不会变扁） */
function shapeOf(c: BCell): ShapeFn | null {
  if (c.oval) {
    const [ex, ey, rx, ry] = c.oval
    const ox = (ex - c.x) / c.w
    const oy = (ey - c.y) / c.h
    const kx = rx / c.w
    const ky = ry / c.h
    return (ctx, x, y, w, h, grow) => {
      const cx = x + ox * w
      const cy = y + oy * h
      const a = Math.max(0.5, kx * w + grow)
      const b = Math.max(0.5, ky * h + grow)
      ctx.moveTo(cx + a, cy)
      ctx.ellipse(cx, cy, a, b, 0, 0, TAU)
    }
  }
  if (c.corners) {
    const ks = c.corners.map((r) => r / c.w)
    return (ctx, x, y, w, h, grow) =>
      rrCorners(ctx, x - grow, y - grow, w + grow * 2, h + grow * 2, ks.map((k) => (k > 0 ? k * w + grow : 0)))
  }
  return null
}

/** 形状格遮罩：只露出形状里面（跟着这一格的「图片格」位移 / 缩放走） */
function shapeMask(at: (w: number, h: number) => RefCell[], i: number, shape: ShapeFn): SplitMask {
  const m: SplitMask = (ctx, width, height, values) => {
    const q = at(width, height)[i]
    if (!q) return
    const [x, y, w, h] = liveBox(q, values, i, width, height)
    ctx.beginPath()
    shape(ctx, x, y, w, h, 0)
    ctx.fill()
  }
  SHAPES.set(m, shape)
  return m
}

/**
 * 人物格遮罩：整屏减掉 front 那几格（按「图片格」位移 / 缩放挪过以后的位置、同一套圆角，和 splitRef 的 moveCell /
 * split 的 splitCellRadius 一个算法），素材格从洞里露出来
 */
function frontMask(at: (w: number, h: number) => RefCell[], front: number[], roundDefs: Map<string, number>): SplitMask {
  return (ctx, width, height, values) => {
    const cs = at(width, height)
    ctx.beginPath()
    ctx.rect(-2, -2, width + 4, height + 4)
    for (const j of front) {
      const q = cs[j]
      if (!q) continue
      const [x, y, w, h] = liveBox(q, values, j, width, height)
      if (q.clip === 'circle') {
        ctx.moveTo(x + w, y + h / 2)
        ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, TAU)
      } else if (q.clip === 'poly' && q.poly?.length) {
        // 多边形格：点跟着格子框挪 / 缩放（和 splitRef 的 moveCell 一个算法）
        const sc = w / Math.max(1e-6, q.w * width)
        const mx = (q.x + q.w / 2) * width
        const my = (q.y + q.h / 2) * height
        q.poly.forEach(([px, py], k) => {
          const X = x + w / 2 + (px * width - mx) * sc
          const Y = y + h / 2 + (py * height - my) * sc
          if (k) ctx.lineTo(X, Y)
          else ctx.moveTo(X, Y)
        })
        ctx.closePath()
      } else {
        const r = q.roundKey
          ? (Math.max(0, numParam(values, q.roundKey, q.roundDef ?? roundDefs.get(q.roundKey) ?? 0)) / 100) * Math.min(width, height)
          : Math.min(w, h) * numParam(values, 'round', 0.06)
        rrSub(ctx, x, y, w, h, r)
      }
    }
    ctx.fill('evenodd')
  }
}

export function talk(s: TalkSpec): void {
  const dict: Record<string, string> = Object.fromEntries((s.texts ?? []).map(([k, , v]) => [k, v]))
  const shapes = s.cells.map((c) => (isB(c) ? shapeOf(c) : null))
  // 形状格的格子框不切圆角（roundKey 没登记 = 0），形状全交给遮罩
  const rawIn = (w: number, h: number, cols: Array<Col<BM>> | null): RefCell[] =>
    s.cells.map((c, i) => {
      if (!isB(c)) return c
      const q = cellAt(cols ? colOfCell(cols, c).B : boardMap(s.board, w, h), c, w, h)
      return shapes[i] && !q.roundKey ? { ...q, roundKey: 'shapeBox' } : q
    })
  // 分栏（见 Board.cuts）：整屏口播 / 贴画面边的格子按画面落位，不分栏；写了 Board.wide 的款横屏 / 方屏按插缝摆，也不分栏
  const canCols = s.board.cuts !== false && !s.board.wide && s.cells.every((c) => isB(c) && !c.snap)
  let auto: Probe | undefined
  const probe = (): Probe => (auto ??= probeCuts(s, (w, h) => rawIn(w, h, null), dict))
  const cuts = (): number[] => {
    const own = s.board.cuts
    return Array.isArray(own) ? [...own].sort((a, b) => a - b) : probe().cuts.map((q) => q[0])
  }
  /** 切口那条空横条的上下沿（自己写的切口就是那一条线） */
  const edge = (y: number): [number, number] => {
    const q = Array.isArray(s.board.cuts) ? undefined : probe().cuts.find((v) => Math.abs(v[0] - y) < 1e-6)
    return q ? [q[1], q[2]] : [y, y]
  }
  const colCache = new Map<string, Array<Col<BM>> | null>()
  const colsAt = (w: number, h: number): Array<Col<BM>> | null => {
    if (!canCols) return null
    const key = `${w}x${h}`
    let v = colCache.get(key)
    if (v === undefined) {
      const plan = pickSegs(s.board.W, s.board.H, s.board.y0 ?? 0, probe, w, h, cuts)
      v = plan ? colsOf(s.board, plan, w, h, edge) : null
      if (colCache.size > 32) colCache.clear()
      colCache.set(key, v)
    }
    return v
  }
  const raw = (w: number, h: number): RefCell[] => rawIn(w, h, colsAt(w, h))
  TALK_COLS.set(s.id, () => ({ can: canCols, H: s.board.H, probe: canCols ? probe() : null, plan: canCols ? pickSegs(s.board.W, s.board.H, s.board.y0 ?? 0, probe, 1920, 1080, cuts) : null }))
  /** 画一层装饰：不分栏就整层画一遍，分栏就每栏各画（见 paintCols） */
  const layer = (o: O, draw: (B: BM) => void): void => {
    const cols = colsAt(o.w, o.h)
    if (cols) paintCols(o, cols, draw)
    else draw(boardMap(s.board, o.w, o.h))
  }
  const roundDefs = new Map((s.rounds ?? []).map(([k, , v]) => [k, v] as [string, number]))
  const masks = s.cells.map((c, i) => {
    if (!isB(c)) return undefined
    if (c.front?.length) return frontMask(raw, c.front, roundDefs)
    const sh = shapes[i]
    return sh ? shapeMask(raw, i, sh) : undefined
  })
  const at = (w: number, h: number): RefCell[] => raw(w, h).map((c, i) => (masks[i] ? { ...c, mask: masks[i] } : c))
  const under = s.under
  const over = s.over
  defPb({
    layout: s.id,
    name: s.name,
    cells: at(1080, 1920),
    cellsAt: at,
    orient: 'keep',
    anim: s.anim ?? 'fade',
    a: s.a,
    b: s.b,
    texts: s.texts,
    under: under ? (o) => layer(o, (B) => under(o, B, penOf(B, o))) : undefined,
    over: over
      ? (o) => {
        const t: T = (key) => txt(o, key, dict[key] ?? '')
        layer(o, (B) => over(o, t, penOf(B, o), B))
      }
      : undefined,
    defaults: { gap: 0, ...(s.defaults ?? {}) },
    rounds: s.rounds
  })
}

// ═══════════════════════════════════════════════════════════════════
// 配色 / 字样
// ═══════════════════════════════════════════════════════════════════

/** 深色（藏青玻璃）一套 */
export const DK = {
  bg1: '#000F26',
  bg2: '#00091F',
  glow: '#0D2D5E',
  ink: '#FFFFFF',
  sub: '#C9D5EA',
  mute: '#8C9FC2',
  line: '#7F96BE',
  blue: '#4D8DFF',
  sky: '#6CB4F8'
}
/** 浅色（雾蓝白卡）一套 */
export const LT = {
  bg1: '#F5F8FD',
  bg2: '#E2EBF7',
  ink: '#15234A',
  sub: '#4A5A7A',
  mute: '#8A98B3',
  line: '#C9D6EA',
  blue: '#2F6BFF',
  sky: '#8DB8F2'
}

/** 黑体字样 */
export const HEI = (size: number, color: string, weight: number = 700, x: Partial<TS> = {}): TS => ({ size, family: FONT.hei, weight, color, ...x })
/** 数字（窄体工业字，「01」这种） */
export const NUM = (size: number, color: string, weight: number = 700, x: Partial<TS> = {}): TS => ({ size, family: FONT.cond, weight, color, ...x })

// ═══════════════════════════════════════════════════════════════════
// 动画小件
// ═══════════════════════════════════════════════════════════════════

/** 按 k 弹出：以 (x, y) 为中心从 0.6 倍回弹到 1，同时淡入 */
export function pop(g: G, k: number, x: number, y: number, fn: () => void): void {
  if (k <= 0) return
  const c = g.c
  const s = 0.6 + 0.4 * eb(k)
  c.save()
  c.globalAlpha *= clamp(k * 1.6, 0, 1)
  c.translate(x, y)
  c.scale(s, s)
  c.translate(-x, -y)
  fn()
  c.restore()
}

/** 按 k 从下往上浮出来（dy 像素）+ 淡入 */
export function rise(g: G, k: number, dy: number, fn: () => void): void {
  if (k <= 0) return
  const c = g.c
  c.save()
  c.globalAlpha *= clamp(k * 1.4, 0, 1)
  c.translate(0, (1 - eo(k)) * dy)
  fn()
  c.restore()
}

/** 按 k 从左 / 右滑进来（dx 像素，正 = 从右边来）+ 淡入 */
export function slideIn(g: G, k: number, dx: number, fn: () => void): void {
  if (k <= 0) return
  const c = g.c
  c.save()
  c.globalAlpha *= clamp(k * 1.4, 0, 1)
  c.translate((1 - eo(k)) * dx, 0)
  fn()
  c.restore()
}

/** 漂浮：周期 period 秒、振幅 amp 像素的上下浮动（缩略图静止） */
export const bob = (o: O, period: number, off: number, amp: number): number => (o.thumb ? 0 : osc(o, period, off) * amp)

// ═══════════════════════════════════════════════════════════════════
// 底
// ═══════════════════════════════════════════════════════════════════

/** 一团柔光：参考坐标 (rx, ry)、半径 rr（参考像素） */
function glowAt(o: O, B: BM, rx: number, ry: number, rr: number, col: string, a: number): void {
  const c = o.c
  const [x, y] = B.at(rx, ry)
  const R = Math.max(1, B.d(rr))
  const gr = c.createRadialGradient(x, y, 0, x, y, R)
  gr.addColorStop(0, rgba(col, a))
  gr.addColorStop(0.55, rgba(col, a * 0.45))
  gr.addColorStop(1, rgba(col, 0))
  c.fillStyle = gr
  c.fillRect(0, 0, o.w, o.h)
}

/**
 * 深蓝底：上下渐变 + 几团柔光（glows：[参考 x, 参考 y, 半径（参考像素）, 浓度]）。
 * 颜色是这一款的「背景色（上 / 下）」「光晕色」参数（外观组）
 */
export function navyBg(o: O, B: BM, glows: Array<[number, number, number, number]> = [], top = DK.bg1, bottom = DK.bg2, glow = DK.glow): void {
  const c = o.c
  const t = pcol(o, 'bg1', '背景色（上）', top)
  const b = pcol(o, 'bg2', '背景色（下）', bottom)
  const gl = glows.length ? pcol(o, 'glowCol', '光晕色', glow) : glow
  const gr = c.createLinearGradient(0, 0, 0, o.h)
  gr.addColorStop(0, t)
  gr.addColorStop(1, b)
  c.fillStyle = gr
  c.fillRect(0, 0, o.w, o.h)
  for (const [x, y, r, a] of glows) glowAt(o, B, x, y, r, gl, a)
}

/** 浅色底：上下渐变 + 几团白 / 淡蓝柔光 */
export function lightBg(o: O, B: BM, glows: Array<[number, number, number, number]> = [], top = LT.bg1, bottom = LT.bg2, glow = '#FFFFFF'): void {
  const c = o.c
  const t = pcol(o, 'bg1', '背景色（上）', top)
  const b = pcol(o, 'bg2', '背景色（下）', bottom)
  const gr = c.createLinearGradient(0, 0, 0, o.h)
  gr.addColorStop(0, t)
  gr.addColorStop(1, b)
  c.fillStyle = gr
  c.fillRect(0, 0, o.w, o.h)
  for (const [x, y, r, a] of glows) glowAt(o, B, x, y, r, glow, a)
}

/**
 * 底部柔波（浅色模板底下那两三道淡蓝波浪）：从参考 y = ry 一带起伏到画面底，铺满画面宽，慢慢流动。
 * cols 从后往前画；amp = 起伏（参考像素）
 */
export function waves(o: O, B: BM, ry: number, cols: string[] = ['rgba(190,212,245,0.55)', 'rgba(160,192,240,0.45)', 'rgba(255,255,255,0.75)'], amp = 26): void {
  const c = o.c
  const y0 = B.at(0, ry)[1]
  const A = B.d(amp)
  const t = o.thumb ? 0 : o.t
  cols.forEach((col, i) => {
    const base = y0 + i * A * 0.9
    const ph = i * 1.7 + t * (0.25 + i * 0.07)
    c.beginPath()
    c.moveTo(0, o.h)
    const n = 24
    for (let j = 0; j <= n; j += 1) {
      const x = (o.w * j) / n
      const y = base + Math.sin((j / n) * TAU * (0.8 + i * 0.25) + ph) * A * (0.8 - i * 0.15)
      c.lineTo(x, y)
    }
    c.lineTo(o.w, o.h)
    c.closePath()
    c.fillStyle = col
    c.fill()
  })
}

/** 点阵（浅色模板角落那几块小圆点方阵）：x,y 左上点心（像素），gap / r 单位 */
export function dotGrid(g: G, x: number, y: number, nx: number, ny: number, gap: number, r: number, col: string, k = 1): void {
  if (k <= 0) return
  const c = g.c
  c.save()
  c.globalAlpha *= clamp(k * 1.5, 0, 1)
  c.fillStyle = col
  c.beginPath()
  for (let i = 0; i < nx; i += 1) {
    for (let j = 0; j < ny; j += 1) {
      const px = x + i * gap * g.u
      const py = y + j * gap * g.u
      c.moveTo(px + r * g.u, py)
      c.arc(px, py, r * g.u, 0, TAU)
    }
  }
  c.fill()
  c.restore()
}

// ═══════════════════════════════════════════════════════════════════
// 卡片 / 胶囊
// ═══════════════════════════════════════════════════════════════════

/** 卡片样子 */
export type CardLook = {
  /** 底色（不写 = 按 dark 取玻璃色；可以是渐变） */
  fill?: string | CanvasGradient
  /** 顶上那层亮光（0 = 不要） */
  sheen?: number
  /** 描边色 / 宽（单位） */
  edge?: string
  edgeW?: number
  /** 落影 / 外发光 */
  shadow?: string
  blur?: number
  oy?: number
  dark?: boolean
}

/** 深色玻璃卡（藏青半透明 + 浅蓝细边 + 顶上一层亮光） */
export const GLASS: CardLook = { dark: true, fill: 'rgba(16,38,84,0.62)', sheen: 0.1, edge: 'rgba(150,182,245,0.42)', edgeW: 0.14, shadow: 'rgba(0,0,0,0.45)', blur: 2.4, oy: 0.8 }
/** 浅色磨砂白卡（白半透明 + 白边 + 淡蓝落影） */
export const FROST: CardLook = { fill: 'rgba(255,255,255,0.86)', sheen: 0, edge: 'rgba(255,255,255,0.95)', edgeW: 0.16, shadow: 'rgba(38,72,140,0.16)', blur: 2.6, oy: 0.8 }

/** 圆角卡：x,y,w,h 像素，r 单位 */
export function card(g: G, x: number, y: number, w: number, h: number, r: number, look: CardLook = FROST, k = 1): void {
  if (k <= 0 || w <= 0 || h <= 0) return
  const c = g.c
  const R = Math.min(r * g.u, w / 2, h / 2)
  c.save()
  c.globalAlpha *= clamp(k * 1.5, 0, 1)
  if (look.shadow) {
    c.shadowColor = look.shadow
    c.shadowBlur = (look.blur ?? 2) * g.u
    c.shadowOffsetY = (look.oy ?? 0.6) * g.u
  }
  c.beginPath()
  rrSub(c, x, y, w, h, R)
  fillIt(c, look.fill ?? (look.dark ? 'rgba(16,38,84,0.62)' : 'rgba(255,255,255,0.86)'))
  noShadow(c)
  if (look.sheen) {
    const gr = c.createLinearGradient(0, y, 0, y + h)
    gr.addColorStop(0, `rgba(255,255,255,${look.sheen})`)
    gr.addColorStop(0.5, `rgba(255,255,255,${look.sheen * 0.25})`)
    gr.addColorStop(1, 'rgba(255,255,255,0)')
    c.beginPath()
    rrSub(c, x, y, w, h, R)
    fillIt(c, gr)
  }
  if (look.edge) {
    c.beginPath()
    rrSub(c, x, y, w, h, R)
    strokeIt(c, look.edge, Math.max(1, (look.edgeW ?? 0.12) * g.u))
  }
  c.restore()
}

/** 关键词胶囊 */
export type PillLook = {
  /** 字号（单位） */
  size: number
  /** 高（单位，默认字号 × 2.3） */
  h?: number
  /** 左右留白（单位，默认字号 × 0.9） */
  padX?: number
  /** 固定宽（单位） */
  w?: number
  ink?: string
  weight?: number
  /** 卡片样子（默认浅色白胶囊；深色传 GLASS） */
  look?: CardLook
  /** 圆角（单位，默认全圆） */
  radius?: number
  /** 左边的图标 */
  icon?: Glyph
  /** disc = 渐变圆底白图标；line = 线稿图标；ring = 细圆环里线稿图标 */
  iconStyle?: 'disc' | 'line' | 'ring'
  /** 图标圆半径（单位，默认 h × 0.36） */
  iconR?: number
  iconInk?: string
  /** 图标圆渐变（disc） */
  disc?: [string, string]
  /** 图标和字的间距（字号倍数，默认 0.55） */
  gap?: number
  /** 字距（em） */
  ls?: number
  align?: 'left' | 'center' | 'right'
}

/** 胶囊各段（像素）：h 高、padX 右（无图标时左右）留白、ir 图标圆半径、icx 图标圆心离左边、lead 字的起点离左边、gap 图标和字的间距 */
function pillParts(g: G, o: PillLook): { h: number; padX: number; ir: number; icx: number; lead: number } {
  const S = o.size * g.u
  const h = (o.h ?? o.size * 2.3) * g.u
  const padX = (o.padX ?? o.size * 0.9) * g.u
  if (!o.icon) return { h, padX, ir: 0, icx: 0, lead: padX }
  const ir = (o.iconR ?? (o.h ?? o.size * 2.3) * 0.36) * g.u
  // disc：图标圆贴左边（圆心离左边 = 半高，圆比胶囊矮一圈）；线稿 / 圆环：左边先留 padX
  const icx = (o.iconStyle ?? 'line') === 'disc' ? Math.max(h / 2, ir + h * 0.12) : padX + ir
  return { h, padX, ir, icx, lead: icx + ir + S * (o.gap ?? 0.55) }
}

/** 胶囊宽高（像素），不画 */
export function pillSize(g: G, text: string, o: PillLook): { w: number; h: number } {
  const { h, padX, lead } = pillParts(g, o)
  const tw = textW(g, text, HEI(o.size, '#000', o.weight ?? 700, { ls: o.ls }))
  return { w: o.w ? o.w * g.u : lead + tw + padX, h }
}

/** 胶囊标签（可带左侧图标）：x,y 按 align（默认 left）定位到胶囊左边 / 中心 / 右边的竖向中线。返回宽高（像素） */
export function kwPill(g: G, text: string, x: number, y: number, o: PillLook, k = 1): { w: number; h: number } {
  const { w, h } = pillSize(g, text, o)
  if (k <= 0) return { w, h }
  const c = g.c
  const S = o.size * g.u
  const { padX, ir, icx, lead } = pillParts(g, o)
  const x0 = o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x
  const look = o.look ?? FROST
  const r = o.radius === undefined ? h / 2 / g.u : o.radius
  card(g, x0, y - h / 2, w, h, r, look, 1)
  const ink = o.ink ?? (look.dark ? '#FFFFFF' : LT.ink)
  if (o.icon) {
    const style = o.iconStyle ?? 'line'
    const ix = x0 + icx
    if (style === 'disc') iconDisc(g, o.icon, ix, y, ir / g.u, o.disc, o.iconInk ?? '#FFFFFF')
    else if (style === 'ring') {
      c.save()
      c.beginPath()
      c.arc(ix, y, ir, 0, TAU)
      strokeIt(c, o.iconInk ?? ink, Math.max(1, ir * 0.1))
      c.restore()
      glyph(g, o.icon, ix, y, (ir / g.u) * 0.55, o.iconInk ?? ink)
    } else glyph(g, o.icon, ix, y, ir / g.u, o.iconInk ?? ink)
    const tx = x0 + lead
    line(g, text, tx, y + S * 0.04, HEI(o.size, ink, o.weight ?? 700, { align: 'left', ls: o.ls, maxW: Math.max(S, x0 + w - padX - tx) }))
  } else line(g, text, x0 + w / 2, y + S * 0.04, HEI(o.size, ink, o.weight ?? 700, { align: 'center', ls: o.ls, maxW: Math.max(S, w - padX * 2) }))
  return { w, h }
}

/** 渐变圆底 + 白图标（「高效率」前面那颗蓝球）：r 单位 */
export function iconDisc(g: G, kind: Glyph, x: number, y: number, r: number, cols: [string, string] = ['#5B9BFF', '#1C4FD0'], ink = '#FFFFFF', k = 1): void {
  if (k <= 0) return
  const c = g.c
  const R = r * g.u
  c.save()
  c.globalAlpha *= clamp(k * 1.6, 0, 1)
  const gr = c.createLinearGradient(x - R, y - R, x + R, y + R)
  gr.addColorStop(0, cols[0])
  gr.addColorStop(1, cols[1])
  c.shadowColor = 'rgba(20,60,160,0.45)'
  c.shadowBlur = R * 0.5
  c.beginPath()
  c.arc(x, y, R, 0, TAU)
  fillIt(c, gr)
  noShadow(c)
  // 左上一层高光 + 细亮边
  const hi = c.createRadialGradient(x - R * 0.35, y - R * 0.45, 0, x - R * 0.35, y - R * 0.45, R * 1.1)
  hi.addColorStop(0, 'rgba(255,255,255,0.32)')
  hi.addColorStop(1, 'rgba(255,255,255,0)')
  c.beginPath()
  c.arc(x, y, R, 0, TAU)
  fillIt(c, hi)
  c.beginPath()
  c.arc(x, y, R - 0.5, 0, TAU)
  strokeIt(c, 'rgba(255,255,255,0.35)', Math.max(1, R * 0.05))
  c.restore()
  glyph(g, kind, x, y, r * 0.6, ink, { fill: true, lw: r * 0.075 })
}

/** 发光编号圆（「01」）：r 单位 */
export function numDisc(g: G, label: string, x: number, y: number, r: number, cols: [string, string] = ['#7FC0FB', '#4A8EE6'], ink = '#FFFFFF', k = 1): void {
  if (k <= 0) return
  const c = g.c
  const s = 0.55 + 0.45 * eb(k)
  const R = r * g.u
  c.save()
  c.globalAlpha *= clamp(k * 1.8, 0, 1)
  c.translate(x, y)
  c.scale(s, s)
  // 外发光
  c.shadowColor = rgba(cols[1], 0.75)
  c.shadowBlur = R * 0.55
  const gr = c.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.1, 0, 0, R)
  gr.addColorStop(0, cols[0])
  gr.addColorStop(1, cols[1])
  c.beginPath()
  c.arc(0, 0, R, 0, TAU)
  fillIt(c, gr)
  noShadow(c)
  c.beginPath()
  c.arc(0, 0, R * 0.96, 0, TAU)
  strokeIt(c, 'rgba(220,238,255,0.85)', Math.max(1, R * 0.07))
  line(g, label, 0, R * 0.04, NUM(r * 1.02, ink, 700, { align: 'center', maxW: R * 1.6 }))
  c.restore()
}

/** 五角星评分：x 左边第一颗中心，size 单位（星半径），n 颗亮、共 of 颗 */
export function stars(g: G, x: number, y: number, size: number, n: number, of: number, col: string, dim = 'rgba(0,0,0,0)', outline = col): void {
  const c = g.c
  const R = size * g.u
  for (let i = 0; i < of; i += 1) {
    const cx = x + i * R * 2.3
    c.save()
    c.beginPath()
    for (let j = 0; j < 10; j += 1) {
      const a = -Math.PI / 2 + (j * Math.PI) / 5
      const rr = j % 2 ? R * 0.45 : R
      const px = cx + Math.cos(a) * rr
      const py = y + Math.sin(a) * rr
      if (j) c.lineTo(px, py)
      else c.moveTo(px, py)
    }
    c.closePath()
    if (i < n) fillIt(c, col)
    else {
      fillIt(c, dim)
      strokeIt(c, outline, Math.max(1, R * 0.16))
    }
    c.restore()
  }
}

/** 虚线：(x0,y0)→(x1,y1) 像素，按 k 画出来；lw / dash / gap 单位 */
export function dash(g: G, x0: number, y0: number, x1: number, y1: number, col: string, lw = 0.15, dashU = 0.5, gapU = 0.4, k = 1): void {
  if (k <= 0) return
  const c = g.c
  c.save()
  c.setLineDash([dashU * g.u, gapU * g.u])
  c.beginPath()
  c.moveTo(x0, y0)
  c.lineTo(x0 + (x1 - x0) * clamp(k, 0, 1), y0 + (y1 - y0) * clamp(k, 0, 1))
  c.lineCap = 'butt'
  c.strokeStyle = col
  c.lineWidth = Math.max(1, lw * g.u)
  c.stroke()
  c.restore()
}

/** 实线（两端可淡出）：fade = 两头渐隐 */
export function rule(g: G, x0: number, y0: number, x1: number, y1: number, col: string, lw = 0.15, k = 1, fade = false): void {
  if (k <= 0) return
  const c = g.c
  const xe = x0 + (x1 - x0) * clamp(k, 0, 1)
  const ye = y0 + (y1 - y0) * clamp(k, 0, 1)
  c.save()
  if (fade) {
    const gr = c.createLinearGradient(x0, y0, x1, y1)
    gr.addColorStop(0, rgba(col, 0))
    gr.addColorStop(0.2, col)
    gr.addColorStop(0.8, col)
    gr.addColorStop(1, rgba(col, 0))
    c.strokeStyle = gr
  } else c.strokeStyle = col
  c.lineCap = 'round'
  c.lineWidth = Math.max(1, lw * g.u)
  c.beginPath()
  c.moveTo(x0, y0)
  c.lineTo(xe, ye)
  c.stroke()
  c.restore()
}

/** 虚线圆轨道（关键词环 / 轨道）：中心 x,y、半径 r 像素；rot = 虚线转动（弧度），k 画出来的比例 */
export function orbit(g: G, x: number, y: number, r: number, col: string, lw = 0.16, dashU = 0.6, gapU = 0.55, rot = 0, k = 1): void {
  if (k <= 0) return
  const c = g.c
  c.save()
  c.setLineDash([dashU * g.u, gapU * g.u])
  c.lineDashOffset = -rot * r
  c.beginPath()
  c.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(k, 0, 1))
  c.strokeStyle = col
  c.lineWidth = Math.max(1, lw * g.u)
  c.stroke()
  c.restore()
}

/** 「——◆——」小分隔（标题下面那道）：cx 中心，w 单位总宽 */
export function divider(g: G, cx: number, y: number, w: number, col: string, k = 1): void {
  if (k <= 0) return
  const c = g.c
  const W = w * g.u * eo(k)
  const d = 0.55 * g.u
  c.save()
  c.strokeStyle = col
  c.lineWidth = Math.max(1, 0.12 * g.u)
  c.beginPath()
  c.moveTo(cx - W / 2, y)
  c.lineTo(cx - d * 2, y)
  c.moveTo(cx + d * 2, y)
  c.lineTo(cx + W / 2, y)
  c.stroke()
  c.beginPath()
  c.moveTo(cx, y - d)
  c.lineTo(cx + d, y)
  c.lineTo(cx, y + d)
  c.lineTo(cx - d, y)
  c.closePath()
  fillIt(c, col)
  c.restore()
}

/** 图标栏的样子 */
export type BarLook = {
  /** 字号（单位） */
  size: number
  /** 栏高（单位） */
  h: number
  ink?: string
  iconInk?: string
  weight?: number
  /** 图标半径（单位，默认字号 × 0.55） */
  iconR?: number
  /** line = 线稿图标；ring = 细圆环里线稿图标 */
  iconStyle?: 'line' | 'ring'
  /** 段间竖分隔线颜色（空 = 不画） */
  divider?: string
  /** 底板样子（null = 不画底板，只排一行图标字） */
  look?: CardLook | null
  /** 底板圆角（单位，默认全圆） */
  radius?: number
  /** 图标在字左边（默认）还是字上面 */
  stack?: boolean
}

/**
 * 一行「图标 + 字」平均分段（顶部关键词横幅 / 底部关键词栏）：x0..x1 像素宽、y 中线，每段居中。
 * stack = 图标在上、字在下（三列图标关键词）。按 k 依次出现
 */
export function iconBar(g: G, items: Array<[Glyph, string]>, x0: number, x1: number, y: number, o: BarLook, k = 1): void {
  if (k <= 0 || !items.length) return
  const c = g.c
  const S = o.size * g.u
  const H = o.h * g.u
  const n = items.length
  const seg = (x1 - x0) / n
  if (o.look !== null) card(g, x0, y - H / 2, x1 - x0, H, o.radius ?? o.h / 2, o.look ?? FROST, clamp(k * 1.6, 0, 1))
  const ink = o.ink ?? (o.look?.dark ? '#FFFFFF' : LT.ink)
  const iconInk = o.iconInk ?? ink
  const ir = (o.iconR ?? o.size * 0.55) * g.u
  items.forEach(([icon, text], i) => {
    const kk = clamp((k - 0.15 - i * 0.12) / 0.45, 0, 1)
    if (kk <= 0) return
    const cx = x0 + seg * (i + 0.5)
    c.save()
    c.globalAlpha *= clamp(kk * 1.5, 0, 1)
    const drawIcon = (ix: number, iy: number): void => {
      if (o.iconStyle === 'ring') {
        c.beginPath()
        c.arc(ix, iy, ir, 0, TAU)
        strokeIt(c, iconInk, Math.max(1, ir * 0.1))
        glyph(g, icon, ix, iy, (ir / g.u) * 0.55, iconInk)
      } else glyph(g, icon, ix, iy, ir / g.u, iconInk)
    }
    if (o.stack) {
      drawIcon(cx, y - S * 0.95)
      line(g, text, cx, y + S * 0.85, HEI(o.size, ink, o.weight ?? 600, { align: 'center', maxW: seg * 0.92 }))
    } else {
      const tw = Math.min(textW(g, text, HEI(o.size, ink, o.weight ?? 600)), seg - ir * 2 - S * 0.9)
      const total = ir * 2 + S * 0.4 + tw
      const left = cx - total / 2
      drawIcon(left + ir, y)
      line(g, text, left + ir * 2 + S * 0.4, y + S * 0.04, HEI(o.size, ink, o.weight ?? 600, { align: 'left', maxW: Math.max(S, tw) }))
    }
    c.restore()
    if (o.divider && i < n - 1) {
      const dx = x0 + seg * (i + 1)
      rule(g, dx, y - H * 0.28, dx, y + H * 0.28, o.divider, 0.12, 1)
    }
  })
}

/** 任意形状的卡挖洞：path 只加子路径（像素），把 holes 这几格的位置挖空（压在人物格上的底板 / 气泡，素材格从洞里露出来） */
export function holeFill(o: O, g: G, path: () => void, look: CardLook, holes: number[], k = 1): void {
  if (k <= 0) return
  const c = o.c
  c.save()
  c.globalAlpha *= clamp(k * 1.5, 0, 1)
  clipOut(o, holes)
  if (look.shadow) {
    c.shadowColor = look.shadow
    c.shadowBlur = (look.blur ?? 2) * g.u
    c.shadowOffsetY = (look.oy ?? 0.6) * g.u
  }
  c.beginPath()
  path()
  fillIt(c, look.fill ?? (look.dark ? 'rgba(16,38,84,0.62)' : 'rgba(255,255,255,0.86)'))
  noShadow(c)
  if (look.edge) {
    c.beginPath()
    path()
    strokeIt(c, look.edge, Math.max(1, (look.edgeW ?? 0.12) * g.u))
  }
  c.restore()
}

/** 圆角卡挖洞：x,y,w,h 像素、r 单位（见 holeFill） */
export function holePanel(o: O, g: G, x: number, y: number, w: number, h: number, r: number, look: CardLook, holes: number[], k = 1): void {
  if (w <= 0 || h <= 0) return
  const R = Math.min(r * g.u, w / 2, h / 2)
  holeFill(o, g, () => rrSub(o.c, x, y, w, h, R), look, holes, k)
}

/** 花边圆（一圈波浪边的圆章）：中心 x,y、半径 r 像素，n 个波、amp 波深（半径比例）；只加子路径 */
export function scallopSub(c: CanvasRenderingContext2D, x: number, y: number, r: number, n = 9, amp = 0.05): void {
  const N = n * 16
  for (let i = 0; i <= N; i += 1) {
    const a = (i / N) * TAU - Math.PI / 2
    const rr = r * (1 - amp + amp * Math.cos(a * n))
    const px = x + Math.cos(a) * rr
    const py = y + Math.sin(a) * rr
    if (i) c.lineTo(px, py)
    else c.moveTo(px, py)
  }
  c.closePath()
}

/**
 * 金句（几行居中的字 + 左上「“」右下「”」两个大引号）：cx 中心、y 第一行中线（像素），lh 行距（像素），
 * mark = 引号颜色（空 = 跟字一个色）。返回最后一行的中线 y
 */
export function quoteLines(g: G, rows: string[], cx: number, y: number, t: TS, lh: number, mark = '', k = 1): number {
  if (k <= 0 || !rows.length) return y
  const c = g.c
  const S = t.size * g.u
  const n = rows.length
  const ws = rows.map((r) => Math.min(textW(g, r, t), t.maxW ?? Infinity))
  c.save()
  c.globalAlpha *= clamp(k * 1.5, 0, 1)
  rows.forEach((r, i) => line(g, r, cx, y + i * lh, { ...t, align: 'center' }, clamp(k * (n + 0.4) - i * 0.8, 0, 1)))
  const mt = { ...t, size: t.size * 1.7, weight: 600, family: FONT.serif, color: mark || t.color, maxW: undefined, align: 'center' as const }
  line(g, '\u201C', cx - ws[0] / 2 - S * 0.55, y - S * 0.32, mt)
  line(g, '\u201D', cx + ws[n - 1] / 2 + S * 0.55, y + (n - 1) * lh + S * 0.42, mt)
  c.restore()
  return y + (n - 1) * lh
}

/** 第 i 格的底色（竖向渐变，人像格后面那块浅蓝：素材是抠好的透明人像时露出来） */
export function cellFill(o: O, i: number, top: string, bottom: string): void {
  const q = o.cells[i]
  if (!q) return
  const c = o.c
  c.save()
  c.beginPath()
  cellPath(o, i)
  const gr = c.createLinearGradient(0, q.y, 0, q.y + q.h)
  gr.addColorStop(0, top)
  gr.addColorStop(1, bottom)
  c.fillStyle = gr
  c.fill()
  c.restore()
}

/** 素材格下面的说明（一到两行居中小字，跟着格子走）：rows[i] = [第一行, 第二行]，dy = 第一行离格子下沿（单位） */
export function labelsUnder(o: O, g: G, idx: number[], rows: Array<[string, string]>, t1: TS, t2: TS | null, dy: number, gap2: number, k = 1): void {
  idx.forEach((ci, j) => {
    const cl = o.cells[ci]
    const r = rows[j]
    if (!cl || !r) return
    const kk = clamp((k - j * 0.12) / 0.6, 0, 1)
    if (kk <= 0) return
    const cx = cl.x + cl.w / 2
    const y = cl.y + cl.h + dy * g.u
    g.c.save()
    g.c.globalAlpha *= clamp(kk * 1.5, 0, 1)
    line(g, r[0], cx, y, { ...t1, align: 'center', maxW: t1.maxW ?? cl.w * 1.15 })
    if (t2 && r[1]) line(g, r[1], cx, y + gap2 * g.u, { ...t2, align: 'center', maxW: t2.maxW ?? cl.w * 1.15 })
    g.c.restore()
  })
}

// ═══════════════════════════════════════════════════════════════════
// 格子（人物 / 素材）上的件：跟着「图片格」走，不做元件
// ═══════════════════════════════════════════════════════════════════

/** 第 i 格轮廓（圆 / 圆角矩形，含旋转；grow = 往外扩几像素），只加子路径 */
export function cellPath(o: O, i: number, grow = 0): void {
  const cl = o.cells[i]
  if (!cl) return
  const c = o.c
  if (cl.clip === 'poly' && cl.poly?.length) {
    // 多边形格：点已经是画面像素（不扩）
    cl.poly.forEach(([px, py], k) => {
      if (k) c.lineTo(px, py)
      else c.moveTo(px, py)
    })
    c.closePath()
    return
  }
  const w = cl.w + grow * 2
  const h = cl.h + grow * 2
  const shape = cl.mask ? SHAPES.get(cl.mask) : undefined
  c.save()
  c.translate(cl.x + cl.w / 2, cl.y + cl.h / 2)
  c.rotate(((cl.rotate ?? 0) * Math.PI) / 180)
  if (shape) shape(c, -cl.w / 2, -cl.h / 2, cl.w, cl.h, grow)
  else if (cl.clip === 'circle') {
    c.moveTo(w / 2, 0)
    c.ellipse(0, 0, w / 2, h / 2, 0, 0, TAU)
  } else rrSub(c, -w / 2, -h / 2, w, h, cellRad(o, i) + grow)
  c.restore()
}

/** 画 fn 的时候不许画到 avoid 这几格上（轨道 / 连线从人像后面绕过去） */
export function outside(o: O, avoid: number[], fn: () => void): void {
  o.c.save()
  clipOut(o, avoid)
  fn()
  o.c.restore()
}

/**
 * 一段字拆成放得下 maxW 的几行（最多 max 行）：放得下就一行；有空格就在最靠中间的空格断开，
 * 没空格按字数均分；还放不下交给 line 的 maxW 缩字号
 */
export function rowsFit(g: G, s: string, t: TS, maxW: number, max = 2): string[] {
  if (!s) return []
  // 只超一点（一成以内）不折行，交给 line 的 maxW 略收字号
  if (max <= 1 || textW(g, s, t) <= maxW * 1.1) return [s]
  const sp: number[] = []
  for (let i = 1; i < s.length; i += 1) if (/\s/.test(s[i]) && !/\s/.test(s[i - 1])) sp.push(i)
  if (sp.length) {
    const mid = s.length / 2
    const at = sp.reduce((a, b) => (Math.abs(b - mid) < Math.abs(a - mid) ? b : a))
    return [s.slice(0, at).trim(), ...rowsFit(g, s.slice(at).trim(), t, maxW, max - 1)]
  }
  const ch = [...s]
  const per = Math.ceil(ch.length / Math.min(max, Math.ceil(textW(g, s, t) / Math.max(1, maxW))))
  const out: string[] = []
  for (let i = 0; i < ch.length && out.length < max; i += per) out.push(ch.slice(i, out.length === max - 1 ? ch.length : i + per).join(''))
  return out
}

/** 行首不许出现的标点（跟着上一行走，宁可略超一点） */
const NO_HEAD = '、，。！？；：,.!?;:)）」』”’》】'

/**
 * 一段字从前往后塞满 maxW 再换行（最多 max 行，最后一行装不下交给 line 的 maxW 略收字号）；
 * 自己带了换行就按自带的拆。参考图里两行说明都是这么断的（「基础护肤品、化妆刷、/ 保湿喷雾」）
 */
export function rowsFill(g: G, s: string, t: TS, maxW: number, max = 2): string[] {
  if (!s) return []
  if (s.includes('\n')) return s.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, max)
  const out: string[] = []
  let cur = ''
  for (const ch of [...s]) {
    if (cur && out.length < max - 1 && !NO_HEAD.includes(ch) && textW(g, cur + ch, t) > maxW) {
      out.push(cur)
      cur = ch.trim()
    } else cur += ch
  }
  if (cur.trim()) out.push(cur.trim())
  return out
}

/** 把 avoid 这几格的位置从后面的绘制里挖掉（描边 / 光晕压到旁边的素材格上时用） */
function clipOut(o: O, avoid: number[]): void {
  const c = o.c
  for (const j of avoid) {
    if (!o.cells[j]) continue
    c.beginPath()
    c.rect(-1, -1, o.w + 2, o.h + 2)
    cellPath(o, j)
    c.clip('evenodd')
  }
}

/** 第 i 格描边：col 色、lw 单位；glow = 外发光颜色（空 = 不发光），blur 单位；avoid = 不许描到这几格上 */
export function cellRing(o: O, g: G, i: number, col: string, lw: number, k = 1, glow = '', blur = 2, grow = 0, avoid: number[] = []): void {
  if (k <= 0 || !o.cells[i] || lw <= 0) return
  const c = o.c
  c.save()
  clipOut(o, avoid)
  c.globalAlpha *= clamp(k * 1.5, 0, 1)
  if (glow) {
    c.shadowColor = glow
    c.shadowBlur = blur * g.u
  }
  c.beginPath()
  cellPath(o, i, grow + (lw * g.u) / 2)
  c.strokeStyle = col
  c.lineWidth = Math.max(1, lw * g.u)
  c.stroke()
  c.restore()
}

/** 第 i 格外面一圈柔光（「柔和圆形人物」那圈虚边）：col 色、width 单位宽；avoid = 不许压到这几格上 */
export function cellHalo(o: O, g: G, i: number, col: string, width: number, k = 1, avoid: number[] = []): void {
  if (k <= 0 || !o.cells[i] || width <= 0) return
  const c = o.c
  const W = width * g.u
  c.save()
  clipOut(o, avoid)
  c.globalAlpha *= clamp(k * 1.5, 0, 1)
  // 由宽到窄几层半透明描边叠出柔边（不用 blur 滤镜，导出 / 预览一致）
  const n = 6
  for (let j = n; j >= 1; j -= 1) {
    c.beginPath()
    cellPath(o, i, (W * j) / n / 2)
    c.strokeStyle = rgba(col, 0.11)
    c.lineWidth = (W * j) / n
    c.stroke()
  }
  c.restore()
}

/** 第 i 格的占位（底层画：素材格没放素材时露出来的衬板 + 一个淡图标；放了素材就被盖住） */
export function slot(o: O, g: G, i: number, dark: boolean, icon?: Glyph, k = 1): void {
  const cl = o.cells[i]
  if (!cl || k <= 0) return
  const c = o.c
  c.save()
  c.beginPath()
  cellPath(o, i)
  const gr = c.createLinearGradient(cl.x, cl.y, cl.x + cl.w, cl.y + cl.h)
  if (dark) {
    gr.addColorStop(0, 'rgba(48,82,150,0.55)')
    gr.addColorStop(1, 'rgba(20,40,90,0.55)')
  } else {
    gr.addColorStop(0, '#F3F7FD')
    gr.addColorStop(1, '#DCE6F5')
  }
  fillIt(c, gr)
  c.restore()
  if (icon) {
    const r = (Math.min(cl.w, cl.h) * 0.2) / g.u
    glyph(g, icon, cl.x + cl.w / 2, cl.y + cl.h / 2, r, dark ? 'rgba(200,220,255,0.55)' : 'rgba(110,140,190,0.55)')
  }
}

// ═══════════════════════════════════════════════════════════════════
// 图标（els 的线稿图标 + 这几张图里多出来的几样）
// ═══════════════════════════════════════════════════════════════════

/**
 * 新增的图标：文档 / 文档放大镜 / 双人 / 柱状 + 折线 / 勾选框 / 剪贴板勾 / 嫩芽 / 闪光 / 饼图 / 上升箭头柱状 / 笑脸圆 / 引号 / 表格 / 演示……
 * 美妆（P23）：瓶子（粉底 / 精华）、粉饼、口红、面霜罐、眼影盘
 * P31–P34：圆圈对勾、钻石、立方体、信封、实心人 / 三人、三颗闪光、流程图、时间线、盾牌对勾
 */
export type Extra =
  | 'doc' | 'docSearch' | 'users' | 'bars' | 'checkbox' | 'clip' | 'sprout' | 'spark' | 'pie' | 'growth' | 'face' | 'quoteMark' | 'sheet'
  | 'slides' | 'tomato' | 'mindmap' | 'notebook' | 'sun2' | 'trophy' | 'rocket' | 'megaphone' | 'puzzle' | 'hexIcon' | 'magic'
  | 'bottle' | 'compact' | 'lipstick' | 'jar' | 'palette'
  | 'checkRing' | 'gem' | 'cube' | 'mail' | 'person' | 'group' | 'sparkles' | 'flow' | 'timeline' | 'shieldOk'
export type Glyph = Ico | Extra

const EXTRA = new Set<string>([
  'doc', 'docSearch', 'users', 'bars', 'checkbox', 'clip', 'sprout', 'spark', 'pie', 'growth', 'face', 'quoteMark', 'sheet',
  'slides', 'tomato', 'mindmap', 'notebook', 'sun2', 'trophy', 'rocket', 'megaphone', 'puzzle', 'hexIcon', 'magic',
  'bottle', 'compact', 'lipstick', 'jar', 'palette',
  'checkRing', 'gem', 'cube', 'mail', 'person', 'group', 'sparkles', 'flow', 'timeline', 'shieldOk'
])

/** 图标：r 单位半径；fill = 实心（disc 里的白图标；线稿类照样描边） */
export function glyph(g: G, kind: Glyph, x: number, y: number, r: number, col: string, o: { fill?: boolean; lw?: number } = {}): void {
  if (!EXTRA.has(kind)) {
    if (o.fill && (kind === 'bolt' || kind === 'gear' || kind === 'star' || kind === 'heart')) return solidIco(g, kind, x, y, r, col)
    ico(g, kind as Ico, x, y, r, col, o.lw ?? 0)
    return
  }
  const c = g.c
  const R = r * g.u
  const lw = o.lw ? o.lw * g.u : Math.max(1, R * 0.15)
  c.save()
  c.translate(x, y)
  c.lineJoin = 'round'
  c.lineCap = 'round'
  c.strokeStyle = col
  c.fillStyle = col
  c.lineWidth = lw
  const stroke = (): void => c.stroke()
  switch (kind as Extra) {
    case 'doc': {
      c.beginPath()
      c.moveTo(-R * 0.62, -R * 0.9)
      c.lineTo(R * 0.25, -R * 0.9)
      c.lineTo(R * 0.65, -R * 0.5)
      c.lineTo(R * 0.65, R * 0.9)
      c.lineTo(-R * 0.62, R * 0.9)
      c.closePath()
      c.moveTo(R * 0.25, -R * 0.9)
      c.lineTo(R * 0.25, -R * 0.5)
      c.lineTo(R * 0.65, -R * 0.5)
      for (let i = 0; i < 3; i += 1) {
        c.moveTo(-R * 0.32, -R * 0.12 + i * R * 0.34)
        c.lineTo(R * 0.36, -R * 0.12 + i * R * 0.34)
      }
      stroke()
      break
    }
    case 'docSearch': {
      c.beginPath()
      c.moveTo(R * 0.2, R * 0.9)
      c.lineTo(-R * 0.7, R * 0.9)
      c.lineTo(-R * 0.7, -R * 0.9)
      c.lineTo(R * 0.15, -R * 0.9)
      c.lineTo(R * 0.55, -R * 0.5)
      c.lineTo(R * 0.55, -R * 0.15)
      c.moveTo(-R * 0.4, -R * 0.35)
      c.lineTo(R * 0.15, -R * 0.35)
      c.moveTo(-R * 0.4, -R * 0.02)
      c.lineTo(-R * 0.05, -R * 0.02)
      c.moveTo(-R * 0.4, R * 0.3)
      c.lineTo(-R * 0.15, R * 0.3)
      stroke()
      c.beginPath()
      c.arc(R * 0.32, R * 0.35, R * 0.32, 0, TAU)
      c.moveTo(R * 0.55, R * 0.58)
      c.lineTo(R * 0.9, R * 0.92)
      stroke()
      break
    }
    case 'users': {
      c.beginPath()
      c.arc(-R * 0.25, -R * 0.35, R * 0.34, 0, TAU)
      c.moveTo(-R * 0.95, R * 0.75)
      c.quadraticCurveTo(-R * 0.25, -R * 0.15, R * 0.45, R * 0.75)
      stroke()
      c.beginPath()
      c.arc(R * 0.45, -R * 0.45, R * 0.27, -Math.PI * 0.75, Math.PI * 0.6)
      c.moveTo(R * 0.55, R * 0.05)
      c.quadraticCurveTo(R * 0.92, R * 0.2, R * 0.98, R * 0.6)
      stroke()
      break
    }
    case 'bars': {
      // 三根柱子 + 一条往上的折线（「方法论」）
      const bw = R * 0.34
        ;[[-0.62, 0.35], [-0.05, 0.05], [0.52, -0.25]].forEach(([bx, top]) => {
          c.beginPath()
          rrSub(c, bx * R - bw / 2, top * R, bw, (0.9 - top) * R, bw * 0.15)
          o.fill ? c.fill() : stroke()
        })
      c.beginPath()
      c.moveTo(-R * 0.75, -R * 0.15)
      c.lineTo(-R * 0.2, -R * 0.5)
      c.lineTo(R * 0.15, -R * 0.3)
      c.lineTo(R * 0.75, -R * 0.85)
      c.lineWidth = lw * 0.9
      stroke()
        ;[[-0.75, -0.15], [-0.2, -0.5], [0.15, -0.3], [0.75, -0.85]].forEach(([px, py]) => {
          c.beginPath()
          c.arc(px * R, py * R, R * 0.11, 0, TAU)
          c.fill()
        })
      break
    }
    case 'checkbox': {
      c.beginPath()
      rrSub(c, -R * 0.8, -R * 0.8, R * 1.6, R * 1.6, R * 0.3)
      c.moveTo(-R * 0.4, 0)
      c.lineTo(-R * 0.08, R * 0.32)
      c.lineTo(R * 0.45, -R * 0.32)
      stroke()
      break
    }
    case 'clip': {
      c.beginPath()
      rrSub(c, -R * 0.7, -R * 0.75, R * 1.4, R * 1.65, R * 0.15)
      stroke()
      c.beginPath()
      rrSub(c, -R * 0.32, -R * 0.95, R * 0.64, R * 0.36, R * 0.1)
      o.fill ? c.fill() : stroke()
      for (let i = 0; i < 3; i += 1) {
        const yy = -R * 0.25 + i * R * 0.42
        c.beginPath()
        c.moveTo(-R * 0.45, yy)
        c.lineTo(-R * 0.32, yy + R * 0.12)
        c.lineTo(-R * 0.12, yy - R * 0.1)
        c.moveTo(R * 0.02, yy)
        c.lineTo(R * 0.45, yy)
        stroke()
      }
      break
    }
    case 'sprout': {
      c.beginPath()
      c.moveTo(0, R * 0.9)
      c.lineTo(0, -R * 0.1)
      c.moveTo(0, R * 0.05)
      c.bezierCurveTo(-R * 0.2, -R * 0.5, -R * 0.7, -R * 0.55, -R * 0.85, -R * 0.4)
      c.bezierCurveTo(-R * 0.7, -R * 0.05, -R * 0.3, R * 0.1, 0, R * 0.05)
      c.moveTo(0, -R * 0.1)
      c.bezierCurveTo(R * 0.15, -R * 0.75, R * 0.6, -R * 0.9, R * 0.85, -R * 0.75)
      c.bezierCurveTo(R * 0.75, -R * 0.35, R * 0.35, -R * 0.1, 0, -R * 0.1)
      c.moveTo(-R * 0.55, R * 0.9)
      c.lineTo(R * 0.55, R * 0.9)
      stroke()
      break
    }
    case 'spark': {
      c.beginPath()
      c.moveTo(0, -R)
      c.quadraticCurveTo(R * 0.12, -R * 0.12, R, 0)
      c.quadraticCurveTo(R * 0.12, R * 0.12, 0, R)
      c.quadraticCurveTo(-R * 0.12, R * 0.12, -R, 0)
      c.quadraticCurveTo(-R * 0.12, -R * 0.12, 0, -R)
      c.closePath()
      c.fill()
      break
    }
    case 'pie': {
      c.beginPath()
      c.moveTo(0, 0)
      c.arc(0, 0, R, -Math.PI / 2, Math.PI * 0.75)
      c.closePath()
      c.globalAlpha *= 0.55
      c.fill()
      c.globalAlpha /= 0.55
      c.beginPath()
      c.moveTo(R * 0.08, -R * 0.08)
      c.arc(R * 0.08, -R * 0.08, R, Math.PI * 0.75, Math.PI * 1.5)
      c.closePath()
      c.fill()
      break
    }
    case 'growth': {
      // 柱状 + 斜上箭头（「复盘优化 / 持续成长」）
      const bw = R * 0.3
        ;[[-0.6, 0.35], [-0.1, 0.05], [0.4, -0.2]].forEach(([bx, top]) => {
          c.beginPath()
          rrSub(c, bx * R - bw / 2, top * R, bw, (0.9 - top) * R, bw * 0.12)
          c.fill()
        })
      c.beginPath()
      c.moveTo(-R * 0.85, -R * 0.05)
      c.lineTo(-R * 0.25, -R * 0.45)
      c.lineTo(R * 0.1, -R * 0.25)
      c.lineTo(R * 0.8, -R * 0.85)
      stroke()
      c.beginPath()
      c.moveTo(R * 0.85, -R * 0.9)
      c.lineTo(R * 0.4, -R * 0.88)
      c.moveTo(R * 0.85, -R * 0.9)
      c.lineTo(R * 0.83, -R * 0.45)
      stroke()
      break
    }
    case 'face': {
      c.beginPath()
      c.arc(0, 0, R * 0.9, 0, TAU)
      stroke()
      c.beginPath()
      c.moveTo(-R * 0.45, -R * 0.2)
      c.quadraticCurveTo(-R * 0.3, -R * 0.38, -R * 0.15, -R * 0.2)
      c.moveTo(R * 0.15, -R * 0.2)
      c.quadraticCurveTo(R * 0.3, -R * 0.38, R * 0.45, -R * 0.2)
      c.moveTo(-R * 0.4, R * 0.22)
      c.quadraticCurveTo(0, R * 0.55, R * 0.4, R * 0.22)
      stroke()
      break
    }
    case 'quoteMark': {
      ;[-0.42, 0.42].forEach((dx) => {
        c.beginPath()
        c.arc(dx * R, -R * 0.12, R * 0.3, 0, TAU)
        c.fill()
        c.beginPath()
        c.moveTo(dx * R + R * 0.28, -R * 0.05)
        c.quadraticCurveTo(dx * R + R * 0.25, R * 0.55, dx * R - R * 0.25, R * 0.7)
        c.lineWidth = R * 0.18
        stroke()
      })
      break
    }
    case 'sheet': {
      c.beginPath()
      rrSub(c, -R * 0.8, -R * 0.8, R * 1.6, R * 1.6, R * 0.15)
      c.moveTo(-R * 0.8, -R * 0.27)
      c.lineTo(R * 0.8, -R * 0.27)
      c.moveTo(-R * 0.8, R * 0.27)
      c.lineTo(R * 0.8, R * 0.27)
      c.moveTo(-R * 0.25, -R * 0.8)
      c.lineTo(-R * 0.25, R * 0.8)
      stroke()
      break
    }
    case 'slides': {
      c.beginPath()
      rrSub(c, -R * 0.9, -R * 0.75, R * 1.8, R * 1.15, R * 0.12)
      c.moveTo(0, R * 0.4)
      c.lineTo(0, R * 0.65)
      c.moveTo(-R * 0.35, R * 0.92)
      c.lineTo(0, R * 0.65)
      c.lineTo(R * 0.35, R * 0.92)
      stroke()
      c.beginPath()
      c.moveTo(-R * 0.15, -R * 0.15)
      c.arc(-R * 0.15, -R * 0.15, R * 0.35, -Math.PI / 2, Math.PI)
      c.closePath()
      c.fill()
      break
    }
    case 'tomato': {
      c.beginPath()
      c.ellipse(0, R * 0.12, R * 0.92, R * 0.8, 0, 0, TAU)
      c.fill()
      c.beginPath()
      c.moveTo(0, -R * 0.62)
      c.lineTo(0, -R * 0.95)
      c.moveTo(-R * 0.4, -R * 0.62)
      c.quadraticCurveTo(0, -R * 0.45, R * 0.4, -R * 0.62)
      stroke()
      break
    }
    case 'mindmap': {
      c.beginPath()
      c.arc(0, 0, R * 0.25, 0, TAU)
      c.fill()
        ;[[-0.75, -0.6], [0.75, -0.6], [-0.75, 0.6], [0.75, 0.6]].forEach(([px, py]) => {
          c.beginPath()
          c.moveTo(0, 0)
          c.quadraticCurveTo(px * R * 0.6, 0, px * R, py * R)
          stroke()
          c.beginPath()
          c.arc(px * R, py * R, R * 0.16, 0, TAU)
          c.fill()
        })
      break
    }
    case 'notebook': {
      c.beginPath()
      rrSub(c, -R * 0.65, -R * 0.85, R * 1.4, R * 1.7, R * 0.12)
      for (let i = 0; i < 4; i += 1) {
        c.moveTo(-R * 0.85, -R * 0.55 + i * R * 0.36)
        c.lineTo(-R * 0.48, -R * 0.55 + i * R * 0.36)
      }
      c.moveTo(-R * 0.2, -R * 0.4)
      c.lineTo(R * 0.45, -R * 0.4)
      c.moveTo(-R * 0.2, -R * 0.05)
      c.lineTo(R * 0.45, -R * 0.05)
      stroke()
      break
    }
    case 'sun2': {
      c.beginPath()
      c.arc(0, 0, R * 0.42, 0, TAU)
      stroke()
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * TAU
        c.beginPath()
        c.moveTo(Math.cos(a) * R * 0.65, Math.sin(a) * R * 0.65)
        c.lineTo(Math.cos(a) * R * 0.92, Math.sin(a) * R * 0.92)
        stroke()
      }
      break
    }
    case 'trophy': {
      c.beginPath()
      c.moveTo(-R * 0.55, -R * 0.8)
      c.lineTo(R * 0.55, -R * 0.8)
      c.quadraticCurveTo(R * 0.55, R * 0.15, 0, R * 0.25)
      c.quadraticCurveTo(-R * 0.55, R * 0.15, -R * 0.55, -R * 0.8)
      c.moveTo(-R * 0.55, -R * 0.6)
      c.quadraticCurveTo(-R * 0.95, -R * 0.55, -R * 0.75, -R * 0.15)
      c.moveTo(R * 0.55, -R * 0.6)
      c.quadraticCurveTo(R * 0.95, -R * 0.55, R * 0.75, -R * 0.15)
      c.moveTo(0, R * 0.25)
      c.lineTo(0, R * 0.65)
      c.moveTo(-R * 0.4, R * 0.85)
      c.lineTo(R * 0.4, R * 0.85)
      stroke()
      break
    }
    case 'rocket': {
      c.beginPath()
      c.moveTo(0, -R * 0.95)
      c.quadraticCurveTo(R * 0.5, -R * 0.4, R * 0.32, R * 0.45)
      c.lineTo(-R * 0.32, R * 0.45)
      c.quadraticCurveTo(-R * 0.5, -R * 0.4, 0, -R * 0.95)
      c.closePath()
      c.moveTo(-R * 0.32, R * 0.15)
      c.lineTo(-R * 0.65, R * 0.6)
      c.lineTo(-R * 0.3, R * 0.45)
      c.moveTo(R * 0.32, R * 0.15)
      c.lineTo(R * 0.65, R * 0.6)
      c.lineTo(R * 0.3, R * 0.45)
      c.moveTo(-R * 0.12, R * 0.6)
      c.lineTo(0, R * 0.95)
      c.lineTo(R * 0.12, R * 0.6)
      stroke()
      c.beginPath()
      c.arc(0, -R * 0.3, R * 0.15, 0, TAU)
      stroke()
      break
    }
    case 'megaphone': {
      c.beginPath()
      c.moveTo(-R * 0.75, -R * 0.25)
      c.lineTo(R * 0.45, -R * 0.75)
      c.lineTo(R * 0.45, R * 0.55)
      c.lineTo(-R * 0.75, R * 0.15)
      c.closePath()
      c.moveTo(-R * 0.45, R * 0.2)
      c.lineTo(-R * 0.3, R * 0.75)
      c.moveTo(R * 0.7, -R * 0.35)
      c.quadraticCurveTo(R * 0.95, -R * 0.1, R * 0.7, R * 0.15)
      stroke()
      break
    }
    case 'puzzle': {
      c.beginPath()
      c.moveTo(-R * 0.75, -R * 0.75)
      c.lineTo(-R * 0.2, -R * 0.75)
      c.arc(0, -R * 0.75, R * 0.2, Math.PI, 0)
      c.lineTo(R * 0.75, -R * 0.75)
      c.lineTo(R * 0.75, -R * 0.2)
      c.arc(R * 0.75, 0, R * 0.2, -Math.PI / 2, Math.PI / 2)
      c.lineTo(R * 0.75, R * 0.75)
      c.lineTo(-R * 0.75, R * 0.75)
      c.closePath()
      stroke()
      break
    }
    case 'hexIcon': {
      c.beginPath()
      for (let i = 0; i < 6; i += 1) {
        const a = -Math.PI / 2 + (i / 6) * TAU
        const px = Math.cos(a) * R * 0.9
        const py = Math.sin(a) * R * 0.9
        if (i) c.lineTo(px, py)
        else c.moveTo(px, py)
      }
      c.closePath()
      stroke()
      break
    }
    case 'bottle': {
      // 粉底 / 精华瓶：盖子 + 瓶身 + 一道标签
      c.beginPath()
      rrSub(c, -R * 0.26, -R * 0.95, R * 0.52, R * 0.42, R * 0.08)
      rrSub(c, -R * 0.55, -R * 0.42, R * 1.1, R * 1.36, R * 0.22)
      c.moveTo(-R * 0.28, R * 0.12)
      c.lineTo(R * 0.28, R * 0.12)
      c.moveTo(-R * 0.18, R * 0.4)
      c.lineTo(R * 0.18, R * 0.4)
      stroke()
      break
    }
    case 'compact': {
      // 粉饼：外圈 + 粉面 + 粉扑上的一道高光
      c.beginPath()
      c.arc(0, R * 0.05, R * 0.9, 0, TAU)
      stroke()
      c.beginPath()
      c.arc(0, R * 0.05, R * 0.55, 0, TAU)
      stroke()
      c.beginPath()
      c.arc(0, R * 0.05, R * 0.3, Math.PI * 1.1, Math.PI * 1.6)
      stroke()
      break
    }
    case 'lipstick': {
      // 口红：管座 + 收口 + 斜切的膏体
      c.beginPath()
      rrSub(c, -R * 0.42, R * 0.1, R * 0.84, R * 0.85, R * 0.1)
      c.moveTo(-R * 0.3, R * 0.1)
      c.lineTo(-R * 0.3, -R * 0.18)
      c.lineTo(R * 0.3, -R * 0.18)
      c.lineTo(R * 0.3, R * 0.1)
      c.moveTo(-R * 0.2, -R * 0.18)
      c.lineTo(-R * 0.2, -R * 0.62)
      c.lineTo(R * 0.2, -R * 0.95)
      c.lineTo(R * 0.2, -R * 0.18)
      stroke()
      break
    }
    case 'jar': {
      // 面霜罐：盖子 + 罐身
      c.beginPath()
      rrSub(c, -R * 0.85, -R * 0.62, R * 1.7, R * 0.42, R * 0.12)
      rrSub(c, -R * 0.72, -R * 0.2, R * 1.44, R * 1.0, R * 0.28)
      c.moveTo(-R * 0.35, R * 0.3)
      c.lineTo(R * 0.35, R * 0.3)
      stroke()
      break
    }
    case 'palette': {
      // 眼影盘：外框 + 2 × 2 色块
      c.beginPath()
      rrSub(c, -R * 0.92, -R * 0.72, R * 1.84, R * 1.44, R * 0.2)
      stroke()
      c.beginPath()
      for (const [px, py] of [[-0.62, -0.45], [0.06, -0.45], [-0.62, 0.05], [0.06, 0.05]]) rrSub(c, px * R, py * R, R * 0.56, R * 0.4, R * 0.08)
      o.fill ? c.fill() : stroke()
      break
    }
    case 'checkRing': {
      // 圆圈里一个对勾（「实用技巧」「解决方案」）
      c.beginPath()
      c.arc(0, 0, R * 0.9, 0, TAU)
      stroke()
      c.beginPath()
      c.moveTo(-R * 0.42, R * 0.02)
      c.lineTo(-R * 0.1, R * 0.32)
      c.lineTo(R * 0.44, -R * 0.3)
      stroke()
      break
    }
    case 'shieldOk': {
      // 盾牌里一个对勾（「修护屏障」；els 的 shield 里是叉）
      c.beginPath()
      c.moveTo(0, -R * 0.95)
      c.lineTo(R * 0.8, -R * 0.62)
      c.quadraticCurveTo(R * 0.82, R * 0.5, 0, R * 0.95)
      c.quadraticCurveTo(-R * 0.82, R * 0.5, -R * 0.8, -R * 0.62)
      c.closePath()
      stroke()
      c.beginPath()
      c.moveTo(-R * 0.36, -R * 0.02)
      c.lineTo(-R * 0.08, R * 0.26)
      c.lineTo(R * 0.4, -R * 0.28)
      stroke()
      break
    }
    case 'gem': {
      // 钻石：上沿梯形 + 下尖，一道腰线、几道刻面（「品牌升级」「舒适」）
      c.beginPath()
      c.moveTo(-R * 0.5, -R * 0.62)
      c.lineTo(R * 0.5, -R * 0.62)
      c.lineTo(R * 0.92, -R * 0.14)
      c.lineTo(0, R * 0.86)
      c.lineTo(-R * 0.92, -R * 0.14)
      c.closePath()
      c.moveTo(-R * 0.92, -R * 0.14)
      c.lineTo(R * 0.92, -R * 0.14)
      c.moveTo(-R * 0.16, -R * 0.62)
      c.lineTo(-R * 0.36, -R * 0.14)
      c.lineTo(0, R * 0.86)
      c.lineTo(R * 0.36, -R * 0.14)
      c.lineTo(R * 0.16, -R * 0.62)
      stroke()
      break
    }
    case 'cube': {
      // 立方体线稿：尖朝上的六边形 + 中心 Y 字（「美观」「包装」）；fill = 实心六边形 + 白色 Y 字缝（「创新」）
      const v = (i: number): [number, number] => [Math.cos(-Math.PI / 2 + (i / 6) * TAU) * R * 0.92, Math.sin(-Math.PI / 2 + (i / 6) * TAU) * R * 0.92]
      c.beginPath()
      for (let i = 0; i < 6; i += 1) {
        const [px, py] = v(i)
        if (i) c.lineTo(px, py)
        else c.moveTo(px, py)
      }
      c.closePath()
      if (o.fill) {
        c.fill()
        stroke()
        c.beginPath()
        c.strokeStyle = 'rgba(255,255,255,0.92)'
        c.lineWidth = lw * 0.75
      }
      for (const i of [1, 3, 5]) {
        const [px, py] = v(i)
        c.moveTo(0, 0)
        c.lineTo(px, py)
      }
      stroke()
      break
    }
    case 'mail': {
      // 信封（「干货满满」）
      c.beginPath()
      rrSub(c, -R * 0.9, -R * 0.62, R * 1.8, R * 1.24, R * 0.14)
      c.moveTo(-R * 0.8, -R * 0.5)
      c.lineTo(0, R * 0.1)
      c.lineTo(R * 0.8, -R * 0.5)
      stroke()
      break
    }
    case 'person': {
      // 实心人：头 + 肩（「用户体验」）
      c.beginPath()
      c.arc(0, -R * 0.42, R * 0.4, 0, TAU)
      c.fill()
      c.beginPath()
      c.moveTo(-R * 0.84, R * 0.9)
      c.quadraticCurveTo(-R * 0.84, R * 0.1, 0, R * 0.1)
      c.quadraticCurveTo(R * 0.84, R * 0.1, R * 0.84, R * 0.9)
      c.closePath()
      c.fill()
      break
    }
    case 'group': {
      // 实心三人：中间大、两边小（「适用人群」）
      const one = (px: number, py: number, s: number): void => {
        c.beginPath()
        c.arc(px, py - s * 0.52, s * 0.36, 0, TAU)
        c.fill()
        c.beginPath()
        c.moveTo(px - s * 0.72, py + s * 0.62)
        c.quadraticCurveTo(px - s * 0.72, py - s * 0.04, px, py - s * 0.04)
        c.quadraticCurveTo(px + s * 0.72, py - s * 0.04, px + s * 0.72, py + s * 0.62)
        c.closePath()
        c.fill()
      }
      one(-R * 0.62, R * 0.22, R * 0.6)
      one(R * 0.62, R * 0.22, R * 0.6)
      one(0, R * 0.08, R * 0.82)
      break
    }
    case 'sparkles': {
      // 三颗实心四角星（「提亮肤色」）
      const sp = (px: number, py: number, s: number): void => {
        c.beginPath()
        c.moveTo(px, py - s)
        c.quadraticCurveTo(px + s * 0.14, py - s * 0.14, px + s, py)
        c.quadraticCurveTo(px + s * 0.14, py + s * 0.14, px, py + s)
        c.quadraticCurveTo(px - s * 0.14, py + s * 0.14, px - s, py)
        c.quadraticCurveTo(px - s * 0.14, py - s * 0.14, px, py - s)
        c.closePath()
        c.fill()
      }
      sp(-R * 0.28, R * 0.16, R * 0.74)
      sp(R * 0.55, -R * 0.52, R * 0.42)
      sp(R * 0.6, R * 0.62, R * 0.3)
      break
    }
    case 'flow': {
      // 流程图：上一个方块 → 分两路 → 下面两个方块
      c.beginPath()
      rrSub(c, -R * 0.36, -R * 0.92, R * 0.72, R * 0.5, R * 0.1)
      rrSub(c, -R * 0.95, R * 0.38, R * 0.72, R * 0.5, R * 0.1)
      rrSub(c, R * 0.23, R * 0.38, R * 0.72, R * 0.5, R * 0.1)
      c.moveTo(0, -R * 0.42)
      c.lineTo(0, -R * 0.02)
      c.moveTo(-R * 0.59, R * 0.38)
      c.lineTo(-R * 0.59, -R * 0.02)
      c.lineTo(R * 0.59, -R * 0.02)
      c.lineTo(R * 0.59, R * 0.38)
      stroke()
      break
    }
    case 'timeline': {
      // 时间线：一条横线串三个圆点，上下交错两段短竖线
      c.beginPath()
      c.moveTo(-R * 0.95, 0)
      c.lineTo(R * 0.95, 0)
      c.moveTo(-R * 0.55, 0)
      c.lineTo(-R * 0.55, -R * 0.62)
      c.moveTo(R * 0.55, 0)
      c.lineTo(R * 0.55, -R * 0.62)
      c.moveTo(0, 0)
      c.lineTo(0, R * 0.62)
      stroke()
      for (const px of [-0.55, 0, 0.55]) {
        c.beginPath()
        c.arc(px * R, 0, R * 0.17, 0, TAU)
        c.fill()
      }
      break
    }
    case 'magic': {
      c.beginPath()
      c.moveTo(-R * 0.8, R * 0.8)
      c.lineTo(R * 0.25, -R * 0.25)
      stroke()
      c.translate(R * 0.45, -R * 0.45)
      c.beginPath()
      c.moveTo(0, -R * 0.45)
      c.quadraticCurveTo(R * 0.06, -R * 0.06, R * 0.45, 0)
      c.quadraticCurveTo(R * 0.06, R * 0.06, 0, R * 0.45)
      c.quadraticCurveTo(-R * 0.06, R * 0.06, -R * 0.45, 0)
      c.quadraticCurveTo(-R * 0.06, -R * 0.06, 0, -R * 0.45)
      c.fill()
      break
    }
  }
  c.restore()
}

/** 实心闪电 / 齿轮 / 星 / 心（disc 里的白图标） */
function solidIco(g: G, kind: 'bolt' | 'gear' | 'star' | 'heart', x: number, y: number, r: number, col: string): void {
  const c = g.c
  const R = r * g.u
  c.save()
  c.translate(x, y)
  c.fillStyle = col
  c.beginPath()
  if (kind === 'bolt') {
    c.moveTo(R * 0.25, -R * 1.0)
    c.lineTo(-R * 0.62, R * 0.12)
    c.lineTo(-R * 0.02, R * 0.12)
    c.lineTo(-R * 0.28, R * 1.0)
    c.lineTo(R * 0.62, -R * 0.18)
    c.lineTo(R * 0.02, -R * 0.18)
    c.closePath()
    c.fill()
  } else if (kind === 'gear') {
    const n = 8
    for (let i = 0; i < n * 2; i += 1) {
      const a0 = (i / (n * 2)) * TAU - Math.PI / 2
      const a1 = ((i + 1) / (n * 2)) * TAU - Math.PI / 2
      const rr = i % 2 ? R * 0.72 : R * 0.98
      if (i === 0) c.moveTo(Math.cos(a0) * rr, Math.sin(a0) * rr)
      else c.lineTo(Math.cos(a0) * rr, Math.sin(a0) * rr)
      c.lineTo(Math.cos(a1) * rr, Math.sin(a1) * rr)
    }
    c.closePath()
    c.moveTo(R * 0.32, 0)
    c.arc(0, 0, R * 0.32, 0, TAU, true)
    c.fill('evenodd')
  } else if (kind === 'star') {
    for (let j = 0; j < 10; j += 1) {
      const a = -Math.PI / 2 + (j * Math.PI) / 5
      const rr = j % 2 ? R * 0.45 : R
      if (j) c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr)
      else c.moveTo(Math.cos(a) * rr, Math.sin(a) * rr)
    }
    c.closePath()
    c.fill()
  } else {
    c.moveTo(0, R * 0.85)
    c.bezierCurveTo(-R * 1.2, 0, -R * 0.6, -R * 1.0, 0, -R * 0.35)
    c.bezierCurveTo(R * 0.6, -R * 1.0, R * 1.2, 0, 0, R * 0.85)
    c.fill()
  }
  c.restore()
}

// ═══════════════════════════════════════════════════════════════════
// P38–P41（「排版参考1/口播」四张）：虚化铺底、闪光短线
// ═══════════════════════════════════════════════════════════════════

/** 离屏画布（按名字各一张，尺寸变了才重建） */
const plates = new Map<string, HTMLCanvasElement>()
function plate(name: string, w: number, h: number): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null
  let cv = plates.get(name)
  if (!cv) {
    cv = document.createElement('canvas')
    plates.set(name, cv)
  }
  const W = Math.max(2, Math.ceil(w))
  const H = Math.max(2, Math.ceil(h))
  if (cv.width !== W || cv.height !== H) {
    cv.width = W
    cv.height = H
  }
  const x = cv.getContext('2d')
  if (!x) return null
  x.setTransform(1, 0, 0, 1, 0, 0)
  x.globalCompositeOperation = 'source-over'
  x.globalAlpha = 1
  x.filter = 'none'
  x.clearRect(0, 0, W, H)
  return x
}

/**
 * 虚化铺底（参考图里人像后面那层糊掉的房间）：over 里调（格子都画好以后）。
 * 把画面上 src 那块（像素框，默认整个画面）等比放大到盖满画面、缩到 1/4 模糊一遍贴回来，
 * keep = 留着不动的格子序号，或者往路径里加子路径的函数（不 beginPath）；dim 再压一层 col 色（0..1）。
 * amt = 模糊半径（画面短边 %）。拿不到画布像素（极少数离屏环境）就只压暗，底下 under 画的底色照样露着
 */
export function blurBack(o: O, keep: number[] | ((c: CanvasRenderingContext2D) => void), amt: number, dim = 0, col = '#000000', src?: [number, number, number, number]): void {
  const c = o.c
  const m = c.getTransform()
  c.save()
  if (typeof keep === 'function') {
    c.beginPath()
    c.rect(-1, -1, o.w + 2, o.h + 2)
    keep(c)
    c.clip('evenodd')
  } else clipOut(o, keep)
  const [sx, sy, sw, sh] = src ?? [0, 0, o.w, o.h]
  const flat = Math.abs(m.b) < 1e-6 && Math.abs(m.c) < 1e-6
  if (amt > 0.01 && flat && sw > 1 && sh > 1) {
    const q = 4
    const W = o.w / q
    const H = o.h / q
    const b = plate('blurBack', W, H)
    if (b) {
      const px = (amt * Math.min(W, H)) / 100
      // 盖满：src 等比放大到盖住整个画面，四周再多出两倍模糊半径（模糊会把边缘吃成半透明）
      const f = Math.max(W / sw, H / sh)
      const dw = sw * f + px * 4
      const dh = sh * f + px * 4
      b.filter = `blur(${px.toFixed(2)}px)`
      try {
        b.drawImage(c.canvas as CanvasImageSource, m.a * sx + m.e, m.d * sy + m.f, m.a * sw, m.d * sh, (W - dw) / 2, (H - dh) / 2, dw, dh)
        b.filter = 'none'
        c.imageSmoothingEnabled = true
        c.drawImage(b.canvas, 0, 0, b.canvas.width, b.canvas.height, 0, 0, o.w, o.h)
      } catch {
        // 拿不到画布像素就只压暗
      }
      b.filter = 'none'
    }
  }
  if (dim > 0) {
    c.fillStyle = rgba(col, clamp(dim, 0, 1))
    c.fillRect(-1, -1, o.w + 2, o.h + 2)
  }
  c.restore()
}

/** 第 i 格的像素框（blurBack 的 src 用） */
export function cellBox(o: O, i: number): [number, number, number, number] | undefined {
  const q = o.cells[i]
  return q ? [q.x, q.y, q.w, q.h] : undefined
}

/**
 * 一簇放射短线（字角上「三道闪光」）：(x, y) 放射中心（像素），rays = [角度°, 里端, 外端]（像素），
 * w 外端粗（像素，里端收尖）；按 k 一笔一笔扫出来
 */
export function burst(g: G, x: number, y: number, rays: Array<[number, number, number]>, col: string | string[], w: number, k = 1): void {
  if (k <= 0 || w <= 0) return
  const c = g.c
  c.save()
  rays.forEach(([deg, r0, r1], i) => {
    const kk = eo(clamp((k - i * 0.15) / 0.55, 0, 1))
    if (kk <= 0) return
    const a = (deg * Math.PI) / 180
    const cs = Math.cos(a)
    const sn = Math.sin(a)
    const re = r0 + (r1 - r0) * kk
    const x0 = x + cs * r0
    const y0 = y + sn * r0
    const x1 = x + cs * re
    const y1 = y + sn * re
    c.beginPath()
    c.moveTo(x0 - sn * w * 0.16, y0 + cs * w * 0.16)
    c.lineTo(x1 - sn * w * 0.5, y1 + cs * w * 0.5)
    c.arc(x1, y1, w / 2, a + Math.PI / 2, a - Math.PI / 2, true)
    c.lineTo(x0 + sn * w * 0.16, y0 - cs * w * 0.16)
    c.closePath()
    fillIt(c, Array.isArray(col) ? col[i % col.length] : col)
  })
  c.restore()
}

/** 实心图标（els 的 ico 只描边）：点赞手 / 分享箭头 / 定位针（挖圆孔）/ 对话气泡（ink 色三个点）/ 右上箭头；心、星走 solidIco。r 单位 */
export type Solid = 'thumb' | 'share' | 'pin' | 'chat' | 'arrowUR' | 'heart' | 'star'
export function fillIco(g: G, kind: Solid, x: number, y: number, r: number, col: string, ink = '#FFFFFF'): void {
  if (kind === 'heart' || kind === 'star') return solidIco(g, kind, x, y, r, col)
  const c = g.c
  const R = r * g.u
  c.save()
  c.translate(x, y)
  c.fillStyle = col
  c.beginPath()
  if (kind === 'thumb') {
    rrSub(c, -R * 0.95, -R * 0.12, R * 0.36, R * 0.98, R * 0.08)
    c.moveTo(-R * 0.5, -R * 0.12)
    c.lineTo(-R * 0.08, -R * 0.92)
    c.quadraticCurveTo(R * 0.26, -R * 0.98, R * 0.14, -R * 0.42)
    c.lineTo(R * 0.06, -R * 0.2)
    c.lineTo(R * 0.74, -R * 0.2)
    c.quadraticCurveTo(R * 1.04, -R * 0.14, R * 0.92, R * 0.16)
    c.lineTo(R * 0.72, R * 0.74)
    c.quadraticCurveTo(R * 0.64, R * 0.86, R * 0.46, R * 0.86)
    c.lineTo(-R * 0.5, R * 0.86)
    c.closePath()
    c.fill()
  } else if (kind === 'share') {
    c.moveTo(R * 0.95, -R * 0.1)
    c.lineTo(R * 0.12, -R * 0.85)
    c.lineTo(R * 0.12, -R * 0.42)
    c.quadraticCurveTo(-R * 0.95, -R * 0.3, -R * 0.95, R * 0.82)
    c.quadraticCurveTo(-R * 0.42, R * 0.12, R * 0.12, R * 0.22)
    c.lineTo(R * 0.12, R * 0.65)
    c.closePath()
    c.fill()
  } else if (kind === 'pin') {
    c.moveTo(0, R)
    c.bezierCurveTo(-R * 1.1, -R * 0.1, -R * 0.7, -R, 0, -R)
    c.bezierCurveTo(R * 0.7, -R, R * 1.1, -R * 0.1, 0, R)
    c.closePath()
    c.moveTo(R * 0.32, -R * 0.3)
    c.arc(0, -R * 0.3, R * 0.32, 0, TAU)
    c.fill('evenodd')
  } else if (kind === 'chat') {
    c.ellipse(0, -R * 0.1, R, R * 0.8, 0, 0, TAU)
    c.moveTo(-R * 0.62, R * 0.42)
    c.lineTo(-R * 0.82, R * 0.95)
    c.lineTo(-R * 0.18, R * 0.62)
    c.closePath()
    c.fill()
    c.fillStyle = ink
    for (let i = -1; i <= 1; i += 1) {
      c.beginPath()
      c.arc(i * R * 0.42, -R * 0.1, R * 0.12, 0, TAU)
      c.fill()
    }
  } else {
    // 右上箭头 ↗：一道粗斜杆 + 箭头三角
    c.lineCap = 'round'
    c.lineJoin = 'round'
    c.strokeStyle = col
    c.lineWidth = R * 0.26
    c.moveTo(-R * 0.62, R * 0.62)
    c.lineTo(R * 0.3, -R * 0.3)
    c.stroke()
    c.beginPath()
    c.moveTo(R * 0.72, -R * 0.72)
    c.lineTo(R * 0.62, R * 0.1)
    c.lineTo(-R * 0.1, -R * 0.62)
    c.closePath()
    c.fill()
  }
  c.restore()
}
