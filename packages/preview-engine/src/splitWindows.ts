import { boolParam, numParam, strParam, type MotionValues } from './motionParams'
import { effectFont } from './effectFonts'
import type { SplitBox, SplitPaintSource } from './split'

/**
 * 小窗类卡点的共用渲染：一组画面片段按方案摆成小窗 / 横条 / 整屏 / 套娃缩小 / 擦入 / 中间竖条展开，
 * 再叠底色、标题、标题卡、片尾字、黑场、漏光。两个效果共用这一份：
 *
 * - 蒙版快切片头（fx-split-vlog-cut，参考片 tmp-audit/beat-refs/D「Travel Vlog」，123 BPM，逐帧量）：
 *   蓝底上的小方窗半拍一跳（左 → 右 → 左右一对 → 中间大窗 → 对角三连 → 中间 → 三联排），标题字一直压在正中；
 *   白底蓝字 / 蓝底白字的大标题卡（字从 1.4 倍缩回原大、0.17 秒到位）；整屏快切；虚化底上的小方窗 + 中间竖条线性展开到整屏（0.43 秒）；
 *   左右擦入（0.15–0.2 秒）；一帧黑场；片尾大字（深蓝大字上压一行白色小字）。
 * - 小窗卡点（fx-split-pip-beat，参考片 tmp-audit/beat-refs/E「用渺小感受辽阔」，95.7 BPM，逐帧量）：
 *   整屏画面上四个小窗每 1/4 拍弹出一个、再按出场顺序一个个收掉；整屏画面一级级缩成 0.8 / 0.6 / 0.4 的居中小窗、
 *   后面一层层换成下一段（套娃）；下一段先从画面中间一块「蒙版」小窗露出来，下一拍拉成整条横带，再一拍铺满；
 *   三个竖窗从右到左排成一排；半秒黑场；漏光闪三帧。
 *
 * 画面全在这里画（预览 = 导出）。时间线上每段画面是一条片段（工具摆在效果条下面那几条轨上），
 * 方案（plan 参数）按片段 id 记着每段怎么摆、什么时候变；对不上 id 的按开始时间认。
 */

export const VLOG_CUT_ID = 'fx-split-vlog-cut'
export const PIP_BEAT_ID = 'fx-split-pip-beat'

/** 两段参考片都是 1280×720：小窗坐标按横屏 16:9 记，别的画幅按短边等比换算（竖屏横竖对调） */
const REF_ASPECT = 16 / 9

/** 参考横屏里的一个框：x / w 是画面宽的比例，y / h 是画面高的比例 */
export type WinBox = { x: number; y: number; w: number; h: number }

/** 方窗（按画面高算边长）：cx / cy 是中心 */
function sq(cx: number, cy: number, side: number): WinBox {
  const w = side / REF_ASPECT
  return { x: cx - w / 2, y: cy - side / 2, w, h: side }
}

/**
 * 蒙版快切片头的小方窗（参考片 D 逐帧量的内容框，不含阴影）：
 * 左 / 右单窗边长 0.548 H、中间大窗 0.62 H、对角三连 0.49 / 0.48 / 0.45 H、三联排 0.52 H（中间那个略宽，缝 20–25 像素）、虚化段左右窗 0.52 H。
 */
export const VLOG_BOXES = {
  left: sq(0.2324, 0.5, 0.548),
  right: sq(0.7652, 0.5, 0.548),
  center: sq(0.5008, 0.5007, 0.62),
  diagTL: sq(0.1973, 0.2868, 0.493),
  diagC: sq(0.5078, 0.509, 0.481),
  diagBR: sq(0.8121, 0.7389, 0.449),
  tri1: sq(0.1871, 0.5, 0.521),
  // 三联排中间那个比两边宽 6 像素（参考片 52–57 帧：381 × 375 @1280），右边缘和右窗的缝窄一点
  tri2: { x: 0.3535, y: 0.2396, w: 0.2984, h: 0.5208 },
  tri3: sq(0.8129, 0.5, 0.521),
  blurL: sq(0.232, 0.4986, 0.52),
  blurR: sq(0.7684, 0.5, 0.524)
} as const

/**
 * 小窗卡点的框（参考片 E 逐帧量）：
 * pop = 整屏上弹出的四个小窗（左上 → 下 → 上 → 右下，一个压一个的角）；
 * win = 下一段先露出来的那块蒙版小窗（宽 0.352 W × 高 0.571 H，居中）；band 是它拉成的整条横带；
 * row = 一排三个竖窗（从右到左出场，缝 6 像素）；tele = 套娃缩小的三级。
 */
export const PIP_BOXES = {
  pop: [
    { x: 0.143, y: 0.215, w: 0.166, h: 0.243 },
    { x: 0.234, y: 0.461, w: 0.32, h: 0.321 },
    { x: 0.505, y: 0.231, w: 0.16, h: 0.321 },
    { x: 0.648, y: 0.414, w: 0.174, h: 0.347 }
  ],
  win: { x: 0.3234, y: 0.2139, w: 0.3523, h: 0.5708 },
  row: [
    { x: 0.655, y: 0.2, w: 0.3, h: 0.6 },
    { x: 0.35, y: 0.2, w: 0.302, h: 0.6 },
    { x: 0.042, y: 0.2, w: 0.303, h: 0.6 }
  ]
} as const
export const PIP_BAND = { y: 0.2139, h: 0.5708 } as const
export const PIP_TELE: readonly number[] = [0.8, 0.6, 0.4]

/**
 * 一段画面某一刻的摆法（a = 从这段开始算第几秒起是这个样子；排在后面的接替前面的）：
 * full 整屏；scale 整屏按 s 居中缩小（套娃，保持画幅）；band 横带（长边铺满，短边 y..y+h，蒙版：画面不缩放）；
 * box 小窗（m=1 是蒙版：画面按整屏放、只露这一块；不写是把画面缩进小窗）；
 * wipe 整屏从左 / 右 / 上 / 下（l / r / t / b）擦进来（d 秒，画面不动）；strip 中间竖条（o = 'h' 横条）线性展开到整屏（d 秒，画面不动）。
 *
 * 下面几种是参考片以外加的蒙版手法（都是蒙版：画面按整屏放、只露这一块）：
 * poly 多边形蒙版（p = 几片多边形，每片 [x0, y0, x1, y1, …]，画面比例坐标；竖屏横竖对调，左右分屏变上下分屏）——分屏 / 斜切 / 菱形 / 六边形 / 格子；
 * iris 圆形蒙版（半径按短边量，d 秒里从 r0 变到 r1；r1 ≥ 9 = 盖满整屏；d = 0 就是定住的圆窗；x / y 圆心，默认画面中心）；
 * bars 百叶窗（n 条竖条（o = 'h' 横条）各自从中线往两边张开，一条接一条，d 秒铺满）；
 * door 开门（这段画面从中间（o = 'h' 横着）劈成两半往两边滑出去，d 秒滑完，露出下面一段）；
 * text 文字蒙版（画面只在标题字里露出来；d > 0 时 d 秒里往字的一笔里推近、推到画面铺满）。
 */
export type WinView =
  | { a: number; k: 'full' }
  | { a: number; k: 'scale'; s: number }
  | { a: number; k: 'band'; y: number; h: number }
  | { a: number; k: 'box'; x: number; y: number; w: number; h: number; m?: 1 }
  | { a: number; k: 'wipe'; dir: 'l' | 'r' | 't' | 'b'; d: number }
  | { a: number; k: 'strip'; d: number; o?: 'h' }
  | { a: number; k: 'poly'; p: number[][] }
  | { a: number; k: 'iris'; r0: number; r1: number; d: number; x?: number; y?: number }
  | { a: number; k: 'bars'; n: number; d: number; o?: 'h' }
  | { a: number; k: 'door'; d: number; o?: 'h' }
  | { a: number; k: 'text'; d: number }

/**
 * 一段画面：t = 片段从效果条第几秒开始（对不上 id 时按它认）；id = 片段 id；l = 同一刻开始的几段里排第几（从下往上）；
 * z = 层序（大的在上）；v = 摆法（按 a 排好）；sh = 小窗带阴影；bl = 虚化铺底。
 */
export type WinShot = { t: number; id?: string; l?: number; z: number; v: WinView[]; sh?: 1; bl?: 1 }

/**
 * 不跟着片段走的层（时间相对效果条起点，d 秒）：
 * bg 底色（蓝底渐变）；title 正中的小标题（压在画面上）；card 大标题卡（c = light 白底蓝字 / dark 蓝底白字，盖住画面）；
 * end 片尾字卡（黑底深蓝大字 + 白字）；black 黑场；leak 漏光闪一下。
 */
export type WinOverlay = { k: 'bg' | 'title' | 'card' | 'end' | 'black' | 'leak'; t: number; d: number; c?: 'light' | 'dark' }

/** c = 这一次落地放的全部画面片段 id（重做时按它删掉旧的） */
export type WinPlan = { v: 1; s: WinShot[]; o?: WinOverlay[]; c?: string[] }

const r4 = (v: number): number => Math.round(v * 10000) / 10000

function encodeView(v: WinView): Record<string, unknown> {
  switch (v.k) {
    case 'full':
      return { a: r4(v.a), k: 'full' }
    case 'scale':
      return { a: r4(v.a), k: 'scale', s: r4(v.s) }
    case 'band':
      return { a: r4(v.a), k: 'band', y: r4(v.y), h: r4(v.h) }
    case 'box':
      return { a: r4(v.a), k: 'box', x: r4(v.x), y: r4(v.y), w: r4(v.w), h: r4(v.h), ...(v.m ? { m: 1 } : {}) }
    case 'wipe':
      return { a: r4(v.a), k: 'wipe', dir: v.dir, d: r4(v.d) }
    case 'strip':
      return { a: r4(v.a), k: 'strip', d: r4(v.d), ...(v.o === 'h' ? { o: 'h' } : {}) }
    case 'poly':
      return { a: r4(v.a), k: 'poly', p: v.p.map((pts) => pts.map(r4)) }
    case 'iris':
      return {
        a: r4(v.a),
        k: 'iris',
        r0: r4(v.r0),
        r1: r4(v.r1),
        d: r4(v.d),
        ...(v.x !== undefined ? { x: r4(v.x) } : {}),
        ...(v.y !== undefined ? { y: r4(v.y) } : {})
      }
    case 'bars':
      return { a: r4(v.a), k: 'bars', n: v.n, d: r4(v.d), ...(v.o === 'h' ? { o: 'h' } : {}) }
    case 'door':
      return { a: r4(v.a), k: 'door', d: r4(v.d), ...(v.o === 'h' ? { o: 'h' } : {}) }
    case 'text':
      return { a: r4(v.a), k: 'text', d: r4(v.d) }
  }
}

export function encodeWinPlan(plan: WinPlan): string {
  return JSON.stringify({
    v: 1,
    s: plan.s.map((s) => ({
      t: r4(s.t),
      ...(s.id ? { id: s.id } : {}),
      ...(s.l ? { l: s.l } : {}),
      z: s.z,
      v: s.v.map(encodeView),
      ...(s.sh ? { sh: 1 } : {}),
      ...(s.bl ? { bl: 1 } : {})
    })),
    ...(plan.o?.length ? { o: plan.o.map((o) => ({ k: o.k, t: r4(o.t), d: r4(o.d), ...(o.c ? { c: o.c } : {}) })) } : {}),
    ...(plan.c?.length ? { c: plan.c } : {})
  })
}

const fin = (v: unknown): number | null => {
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

function decodeView(raw: unknown): WinView | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const a = fin(o.a) ?? 0
  switch (o.k) {
    case 'full':
      return { a, k: 'full' }
    case 'scale': {
      const s = fin(o.s)
      return s !== null && s > 0 ? { a, k: 'scale', s } : null
    }
    case 'band': {
      const y = fin(o.y)
      const h = fin(o.h)
      return y !== null && h !== null && h > 0 ? { a, k: 'band', y, h } : null
    }
    case 'box': {
      const x = fin(o.x)
      const y = fin(o.y)
      const w = fin(o.w)
      const h = fin(o.h)
      if (x === null || y === null || w === null || h === null || w <= 0 || h <= 0) return null
      return { a, k: 'box', x, y, w, h, ...(o.m ? { m: 1 as const } : {}) }
    }
    case 'wipe':
      return { a, k: 'wipe', dir: o.dir === 'r' || o.dir === 't' || o.dir === 'b' ? o.dir : 'l', d: Math.max(0.01, fin(o.d) ?? 0.15) }
    case 'strip':
      return { a, k: 'strip', d: Math.max(0.01, fin(o.d) ?? 0.4), ...(o.o === 'h' ? { o: 'h' as const } : {}) }
    case 'poly': {
      if (!Array.isArray(o.p)) return null
      const p = o.p
        .filter((pts): pts is unknown[] => Array.isArray(pts))
        .map((pts) => pts.map(Number))
        .filter((pts) => pts.length >= 6 && pts.length % 2 === 0 && pts.every(Number.isFinite))
      return p.length ? { a, k: 'poly', p } : null
    }
    case 'iris': {
      const r1 = fin(o.r1)
      if (r1 === null || r1 <= 0) return null
      const x = fin(o.x)
      const y = fin(o.y)
      return {
        a,
        k: 'iris',
        r0: Math.max(0, fin(o.r0) ?? 0),
        r1,
        d: Math.max(0, fin(o.d) ?? 0),
        ...(x !== null ? { x } : {}),
        ...(y !== null ? { y } : {})
      }
    }
    case 'bars':
      return {
        a,
        k: 'bars',
        n: clamp(Math.round(fin(o.n) ?? 6), 1, 40),
        d: Math.max(0.01, fin(o.d) ?? 0.3),
        ...(o.o === 'h' ? { o: 'h' as const } : {})
      }
    case 'door':
      return { a, k: 'door', d: Math.max(0.01, fin(o.d) ?? 0.3), ...(o.o === 'h' ? { o: 'h' as const } : {}) }
    case 'text':
      return { a, k: 'text', d: Math.max(0, fin(o.d) ?? 0) }
    default:
      return null
  }
}

const OVERLAY_KINDS = new Set(['bg', 'title', 'card', 'end', 'black', 'leak'])

let planCacheRaw = ''
let planCache: WinPlan | null = null

export function decodeWinPlan(raw: unknown): WinPlan | null {
  if (typeof raw !== 'string' || !raw.trim()) return null
  if (raw === planCacheRaw) return planCache
  let out: WinPlan | null = null
  try {
    const parsed = JSON.parse(raw) as { s?: unknown; o?: unknown; c?: unknown }
    if (parsed && Array.isArray(parsed.s)) {
      const shots: WinShot[] = []
      for (const item of parsed.s) {
        if (!item || typeof item !== 'object') continue
        const o = item as Record<string, unknown>
        const t = fin(o.t)
        if (t === null || !Array.isArray(o.v)) continue
        const v = o.v.map(decodeView).filter((x): x is WinView => Boolean(x))
        if (!v.length) continue
        v.sort((p, q) => p.a - q.a)
        shots.push({
          t,
          ...(typeof o.id === 'string' && o.id ? { id: o.id } : {}),
          ...(fin(o.l) ? { l: fin(o.l) as number } : {}),
          z: fin(o.z) ?? 0,
          v,
          ...(o.sh ? { sh: 1 as const } : {}),
          ...(o.bl ? { bl: 1 as const } : {})
        })
      }
      const overlays: WinOverlay[] = []
      if (Array.isArray(parsed.o)) {
        for (const item of parsed.o) {
          if (!item || typeof item !== 'object') continue
          const o = item as Record<string, unknown>
          const t = fin(o.t)
          const d = fin(o.d)
          if (typeof o.k !== 'string' || !OVERLAY_KINDS.has(o.k) || t === null || d === null || d <= 0) continue
          overlays.push({ k: o.k as WinOverlay['k'], t, d, ...(o.c === 'dark' || o.c === 'light' ? { c: o.c } : {}) })
        }
      }
      out = { v: 1, s: shots, ...(overlays.length ? { o: overlays } : {}), ...(Array.isArray(parsed.c) ? { c: parsed.c.filter((x): x is string => typeof x === 'string') } : {}) }
    }
  } catch {
    out = null
  }
  planCacheRaw = raw
  planCache = out
  return out
}

// ── 几何 ─────────────────────────────────────────────────────────────

type Rect = { x: number; y: number; w: number; h: number }

/**
 * 参考横屏坐标 → 这块画布：按短边 S 换算（小窗的形状不变）；画面比 16:9 方（1:1、4:3）时整体按比例缩小，免得出画；
 * 竖屏横竖对调（左右排的变成上下排）。
 */
function frameMap(W: number, H: number): { land: boolean; S: number; k: number } {
  const land = W >= H
  const L = land ? W : H
  const S = Math.max(1, land ? H : W)
  return { land, S, k: Math.min(1, L / S / REF_ASPECT) }
}

export function winBoxRect(b: WinBox, W: number, H: number): Rect {
  const { land, S, k } = frameMap(W, H)
  const cx = (b.x + b.w / 2 - 0.5) * REF_ASPECT * k * S
  const cy = (b.y + b.h / 2 - 0.5) * k * S
  const w = b.w * REF_ASPECT * k * S
  const h = b.h * k * S
  return land ? { x: W / 2 + cx - w / 2, y: H / 2 + cy - h / 2, w, h } : { x: W / 2 + cy - h / 2, y: H / 2 + cx - w / 2, w: h, h: w }
}

function bandRect(y0: number, h0: number, W: number, H: number): Rect {
  const { land, S, k } = frameMap(W, H)
  const c = (y0 + h0 / 2 - 0.5) * k * S
  const h = h0 * k * S
  return land ? { x: 0, y: H / 2 + c - h / 2, w: W, h } : { x: W / 2 + c - h / 2, y: 0, w: h, h: H }
}

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v))

/**
 * 时间比较的容差（秒）：方案里的时间存成 4 位小数，往上入的会比真实的帧时刻晚一点点；
 * 不放宽的话「这一帧该换样子」会晚一帧。1 毫秒远小于半帧。
 */
const EPS = 1e-3

/** 这一刻用哪个摆法（还没到第一个 = 不画） */
function viewAt(shot: WinShot, age: number): WinView | null {
  let cur: WinView | null = null
  for (const v of shot.v) {
    if (v.a <= age + EPS) cur = v
    else break
  }
  return cur
}

/**
 * 一段画面这一刻怎么画：rect = 露出来的范围（形状不是矩形时是外框）；mask = 画面按整屏放（不缩进框里）；full = 盖满整屏；
 * path = 不是矩形的蒙版（多边形 / 圆 / 百叶窗）；door = 开门（p = 两半滑出去的进度）；text = 文字蒙版（u = 推近的进度）。
 */
type Placed = {
  rect: Rect
  mask: boolean
  full: boolean
  path?: (ctx: CanvasRenderingContext2D) => void
  door?: { p: number; h: boolean }
  text?: { u: number }
}

/** 先慢后快再慢（蒙版张开、开门） */
const easeInOut = (u: number): number => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2)
/** 越来越快（文字蒙版推近：先看清字，再一下冲进去） */
const easeIn = (u: number): number => u * u * u

/** 画面比例坐标的点 → 像素（竖屏横竖对调：左右分屏变上下分屏，和小方窗一样） */
function polyPx(pts: number[], W: number, H: number): Array<[number, number]> {
  const land = W >= H
  const out: Array<[number, number]> = []
  for (let i = 0; i + 1 < pts.length; i += 2) out.push(land ? [pts[i] * W, pts[i + 1] * H] : [pts[i + 1] * W, pts[i] * H])
  return out
}

function boundsOf(polys: Array<Array<[number, number]>>, W: number, H: number): Rect {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const poly of polys) {
    for (const [x, y] of poly) {
      x0 = Math.min(x0, x)
      y0 = Math.min(y0, y)
      x1 = Math.max(x1, x)
      y1 = Math.max(y1, y)
    }
  }
  x0 = clamp(x0, 0, W)
  y0 = clamp(y0, 0, H)
  x1 = clamp(x1, 0, W)
  y1 = clamp(y1, 0, H)
  return { x: x0, y: y0, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0) }
}

function place(v: WinView, age: number, W: number, H: number): Placed {
  const whole: Rect = { x: 0, y: 0, w: W, h: H }
  const prog = (d: number): number => (d > 0 ? clamp((age - v.a + EPS) / d, 0, 1) : 1)
  switch (v.k) {
    case 'full':
      return { rect: whole, mask: false, full: true }
    case 'scale': {
      const s = clamp(v.s, 0.01, 1)
      return { rect: { x: (W * (1 - s)) / 2, y: (H * (1 - s)) / 2, w: W * s, h: H * s }, mask: false, full: s >= 0.999 }
    }
    case 'band':
      return { rect: bandRect(v.y, v.h, W, H), mask: true, full: false }
    case 'box':
      return { rect: winBoxRect(v, W, H), mask: v.m === 1, full: false }
    case 'wipe': {
      const p = clamp((age - v.a + EPS) / v.d, 0, 1)
      if (v.dir === 't' || v.dir === 'b') {
        const h = H * p
        return { rect: v.dir === 'b' ? { x: 0, y: H - h, w: W, h } : { x: 0, y: 0, w: W, h }, mask: true, full: p >= 1 }
      }
      const w = W * p
      return { rect: v.dir === 'r' ? { x: W - w, y: 0, w, h: H } : { x: 0, y: 0, w, h: H }, mask: true, full: p >= 1 }
    }
    case 'strip': {
      const p = clamp((age - v.a + EPS) / v.d, 0, 1)
      if (v.o === 'h') {
        const h = H * p
        return { rect: { x: 0, y: (H - h) / 2, w: W, h }, mask: true, full: p >= 1 }
      }
      const w = W * p
      return { rect: { x: (W - w) / 2, y: 0, w, h: H }, mask: true, full: p >= 1 }
    }
    case 'poly': {
      const polys = v.p.map((pts) => polyPx(pts, W, H))
      return {
        rect: boundsOf(polys, W, H),
        mask: true,
        full: false,
        path: (ctx) => {
          for (const poly of polys) {
            ctx.moveTo(poly[0][0], poly[0][1])
            for (let i = 1; i < poly.length; i += 1) ctx.lineTo(poly[i][0], poly[i][1])
            ctx.closePath()
          }
        }
      }
    }
    case 'iris': {
      const S = Math.min(W, H)
      const land = W >= H
      const nx = v.x ?? 0.5
      const ny = v.y ?? 0.5
      const cx = (land ? nx : ny) * W
      const cy = (land ? ny : nx) * H
      const r = (v.r0 + (v.r1 - v.r0) * easeInOut(prog(v.d))) * S
      // 圆盖住四个角就是整屏
      const reach = Math.max(Math.hypot(cx, cy), Math.hypot(W - cx, cy), Math.hypot(cx, H - cy), Math.hypot(W - cx, H - cy))
      if (r >= reach) return { rect: whole, mask: true, full: true }
      return {
        rect: boundsOf([[[cx - r, cy - r], [cx + r, cy + r]]], W, H),
        mask: true,
        full: false,
        path: (ctx) => {
          ctx.moveTo(cx + r, cy)
          ctx.arc(cx, cy, Math.max(0, r), 0, Math.PI * 2)
          ctx.closePath()
        }
      }
    }
    case 'bars': {
      // 每条张开用总时长的六成，一条比一条晚一点（错开用剩下的四成）
      const n = Math.max(1, v.n)
      const t = clamp((age - v.a + EPS) / v.d, 0, 1)
      const dur = 0.6
      const lag = n > 1 ? (1 - dur) / (n - 1) : 0
      const opens = Array.from({ length: n }, (_, i) => easeInOut(clamp((t - i * lag) / dur, 0, 1)))
      if (opens.every((o) => o >= 1)) return { rect: whole, mask: true, full: true }
      const horiz = v.o === 'h'
      const span = (horiz ? H : W) / n
      return {
        rect: whole,
        mask: true,
        full: false,
        path: (ctx) => {
          opens.forEach((o, i) => {
            if (o <= 0) return
            const c = span * (i + 0.5)
            const half = (span * o) / 2 + (o >= 1 ? 0.5 : 0)
            if (horiz) ctx.rect(0, c - half, W, half * 2)
            else ctx.rect(c - half, 0, half * 2, H)
          })
        }
      }
    }
    case 'door': {
      const p = easeInOut(prog(v.d))
      return { rect: whole, mask: true, full: p <= 0, door: { p, h: v.o === 'h' } }
    }
    case 'text': {
      // d 秒里往字最粗的一笔里推近，推完那一刻这一笔已经盖满整屏，按整屏算（推多少倍画的时候按字形量，见 textFocus）
      const u = v.d > 0 ? prog(v.d) : 0
      return { rect: whole, mask: true, full: v.d > 0 && u >= 1, text: { u } }
    }
  }
}

/** 铺满 rect 的取景框（cover）；有人脸框时左右 / 上下往脸那边挪，不让脸被方窗切掉 */
function coverBox(src: SplitPaintSource, rect: Rect): SplitBox {
  const srcW = Math.max(1, src.srcW ?? rect.w)
  const srcH = Math.max(1, src.srcH ?? rect.h)
  const s = Math.max(rect.w / srcW, rect.h / srcH)
  const w = srcW * s
  const h = srcH * s
  let x = rect.x + (rect.w - w) / 2
  let y = rect.y + (rect.h - h) / 2
  if (src.face && src.face.w > 0) {
    const fx = (src.face.x + src.face.w / 2) * w
    const fy = (src.face.y + src.face.h / 2) * h
    x = clamp(rect.x + rect.w / 2 - fx, rect.x + rect.w - w, rect.x)
    y = clamp(rect.y + rect.h * 0.42 - fy, rect.y + rect.h - h, rect.y)
  }
  return { x, y, w, h }
}

// ── 画 ───────────────────────────────────────────────────────────────

type Style = {
  id: string
  S: number
  font: string
  title: string
  endText: string
  bgColor: string
  titleColor: string
  endColor: string
  smallTitle: boolean
  shadow: number
  blur: number
  leak: number
}

/** 虚化铺底用的离屏画布（一张复用；导出离屏引擎也在渲染进程里，有 document） */
let blurCanvas: HTMLCanvasElement | null = null

function blurLayer(w: number, h: number): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null
  if (!blurCanvas) blurCanvas = document.createElement('canvas')
  if (blurCanvas.width !== w || blurCanvas.height !== h) {
    blurCanvas.width = w
    blurCanvas.height = h
  }
  // 这张小画布只有成片宽高的 1/4。固定滤镜的栅格路径，避免连续抓帧中途切换后景深变化。
  const ctx = blurCanvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalCompositeOperation = 'source-over'
  ctx.globalAlpha = 1
  ctx.filter = 'none'
  ctx.clearRect(0, 0, w, h)
  return ctx
}

/**
 * 虚化铺底（参考片 D 第二段的底：同一条街的画面糊成一片）：缩到 1/4 画、模糊、再放大回来（便宜，看着一样）。
 * 四周多画一圈（3σ），模糊不会把画外的透明吸进来、边上不发黑。
 */
function paintBlurred(dest: CanvasRenderingContext2D, W: number, H: number, src: SplitPaintSource, rect: Rect, st: Style): void {
  const f = 4
  const sigma = Math.max(1, st.blur * 0.016 * st.S)
  const m = Math.ceil((sigma * 3) / f)
  const w = Math.max(2, Math.ceil(W / f)) + m * 2
  const h = Math.max(2, Math.ceil(H / f)) + m * 2
  const layer = blurLayer(w, h)
  if (!layer) {
    src.paint(dest, coverBox(src, { x: 0, y: 0, w: W, h: H }))
    return
  }
  layer.filter = `blur(${(sigma / f).toFixed(2)}px)`
  src.paint(layer, coverBox(src, { x: 0, y: 0, w, h }))
  layer.filter = 'none'
  dest.save()
  dest.beginPath()
  dest.rect(rect.x, rect.y, rect.w, rect.h)
  dest.clip()
  dest.globalAlpha = clamp(src.opacity, 0, 1)
  dest.drawImage(layer.canvas, m, m, w - m * 2, h - m * 2, 0, 0, W, H)
  dest.restore()
}

function paintShot(dest: CanvasRenderingContext2D, W: number, H: number, src: SplitPaintSource, shot: WinShot, placed: Placed, st: Style): void {
  const { rect } = placed
  if (rect.w < 0.5 || rect.h < 0.5) return
  if (shot.bl && st.blur > 0) {
    paintBlurred(dest, W, H, src, rect, st)
    return
  }
  if (placed.door && !placed.full) {
    paintDoor(dest, W, H, src, placed.door, st)
    return
  }
  if (placed.text && !placed.full && st.title) {
    paintTextMask(dest, W, H, src, placed.text.u, st)
    return
  }
  if (shot.sh && st.shadow > 0 && !placed.full) {
    /**
     * 小窗四周一圈柔和的暗边（参考片 D 逐像素量：贴边处是底色的 0.55，外 3 像素 0.71，外 6 像素 0.9，外 9 像素回到底色）：
     * 把矩形挪到画外、只留影子。shadowBlur = 2σ，σ ≈ 0.0058 个短边（720 高时 4 像素）。
     * 不是矩形的蒙版（多边形、圆）按同一条路径投影。
     */
    const off = W * 4 + rect.w
    dest.save()
    dest.shadowColor = `rgba(0, 0, 0, ${clamp(st.shadow, 0, 1)})`
    dest.shadowBlur = 0.0115 * st.S
    dest.shadowOffsetX = off
    dest.fillStyle = '#000'
    if (placed.path) {
      dest.translate(-off, 0)
      dest.beginPath()
      placed.path(dest)
      dest.fill()
    } else dest.fillRect(rect.x - off, rect.y, rect.w, rect.h)
    dest.restore()
  }
  const box = placed.mask ? coverBox(src, { x: 0, y: 0, w: W, h: H }) : coverBox(src, rect)
  dest.save()
  if (!placed.full) {
    dest.beginPath()
    if (placed.path) placed.path(dest)
    else dest.rect(rect.x, rect.y, rect.w, rect.h)
    dest.clip()
  }
  dest.globalAlpha = clamp(src.opacity, 0, 1)
  src.paint(dest, box)
  dest.restore()
}

/**
 * 开门：这段画面从正中劈成两半，往两边（h = 上下）滑出去，露出下面一段；两半各自的内侧边压一道暗影，看着像两扇门。
 */
function paintDoor(dest: CanvasRenderingContext2D, W: number, H: number, src: SplitPaintSource, door: { p: number; h: boolean }, st: Style): void {
  const box = coverBox(src, { x: 0, y: 0, w: W, h: H })
  const halves: Array<[number, number, number, number, number, number]> = door.h
    ? [
      [0, 0, W, H / 2, 0, (-door.p * H) / 2],
      [0, H / 2, W, H / 2, 0, (door.p * H) / 2]
    ]
    : [
      [0, 0, W / 2, H, (-door.p * W) / 2, 0],
      [W / 2, 0, W / 2, H, (door.p * W) / 2, 0]
    ]
  for (const [x, y, w, h, dx, dy] of halves) {
    dest.save()
    dest.translate(dx, dy)
    if (st.shadow > 0 && door.p > 0) {
      dest.save()
      dest.shadowColor = `rgba(0, 0, 0, ${clamp(st.shadow * 0.8, 0, 1)})`
      dest.shadowBlur = 0.03 * st.S
      dest.fillStyle = '#000'
      dest.fillRect(x, y, w, h)
      dest.restore()
    }
    dest.beginPath()
    dest.rect(x, y, w, h)
    dest.clip()
    dest.globalAlpha = clamp(src.opacity, 0, 1)
    src.paint(dest, box)
    dest.restore()
  }
}

/** 文字蒙版用的离屏画布（一张复用） */
let textCanvas: HTMLCanvasElement | null = null

function textLayer(w: number, h: number): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null
  if (!textCanvas) textCanvas = document.createElement('canvas')
  if (textCanvas.width !== w || textCanvas.height !== h) {
    textCanvas.width = w
    textCanvas.height = h
  }
  const ctx = textCanvas.getContext('2d')
  if (!ctx) return null
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalCompositeOperation = 'source-over'
  ctx.globalAlpha = 1
  ctx.filter = 'none'
  ctx.clearRect(0, 0, w, h)
  return ctx
}

type TextFocus = { px: number; fx: number; fy: number; r: number }
const focusCache = new Map<string, TextFocus>()

/**
 * 文字蒙版的字号和推近的落点：字号同标题卡（Travel Vlog 宽 0.69 个画面）；
 * 落点 = 字里最粗的那一笔的中心（离笔画边最远的点，靠近画面中心的优先），r = 它到笔画边的距离（像素）。
 * 缩到 360 宽量一次，按字 / 字体 / 画面尺寸缓存。
 */
function textFocus(ctx: CanvasRenderingContext2D, st: Style, W: number, H: number): TextFocus {
  // 字体还在加载时量的是后备字体：加载完要重量一次（键里带上「加载好了没有」）
  const ready = typeof document !== 'undefined' && document.fonts?.check?.(effectFont(st.font, 40), st.title) ? 1 : 0
  const key = `${st.font}|${st.title}|${W}|${H}|${ready}`
  const hit = focusCache.get(key)
  if (hit) return hit
  const basis = Math.min(W, H * REF_ASPECT)
  ctx.save()
  const px = textPx(ctx, st, st.title, 'Travel Vlog', 0.6914, basis, W * 0.9)
  ctx.restore()
  let out: TextFocus = { px, fx: W / 2, fy: H * 0.517, r: Math.max(2, px * 0.06) }
  const k = Math.min(1, 360 / Math.max(1, W))
  const w = Math.max(8, Math.round(W * k))
  const h = Math.max(8, Math.round(H * k))
  const probe = typeof document !== 'undefined' ? document.createElement('canvas') : null
  const pc = probe?.getContext('2d', { willReadFrequently: true }) ?? null
  if (probe && pc) {
    probe.width = w
    probe.height = h
    pc.font = effectFont(st.font, px * k)
    pc.fillStyle = '#fff'
    drawCentered(pc, st.title, w / 2, h * 0.517)
    const a = pc.getImageData(0, 0, w, h).data
    const on = new Uint8Array(w * h)
    for (let i = 0; i < w * h; i += 1) on[i] = a[i * 4 + 3] > 127 ? 1 : 0
    // 四个方向到笔画边的距离，取最小的当「这一点离边多远」
    const L = new Uint16Array(w * h)
    const R = new Uint16Array(w * h)
    const U = new Uint16Array(w * h)
    const D = new Uint16Array(w * h)
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const i = y * w + x
        L[i] = on[i] ? (x ? L[i - 1] : 0) + 1 : 0
        U[i] = on[i] ? (y ? U[i - w] : 0) + 1 : 0
      }
    }
    for (let y = h - 1; y >= 0; y -= 1) {
      for (let x = w - 1; x >= 0; x -= 1) {
        const i = y * w + x
        R[i] = on[i] ? (x < w - 1 ? R[i + 1] : 0) + 1 : 0
        D[i] = on[i] ? (y < h - 1 ? D[i + w] : 0) + 1 : 0
      }
    }
    let best = -Infinity
    for (let i = 0; i < w * h; i += 1) {
      if (!on[i]) continue
      const r = Math.min(L[i], R[i], U[i], D[i])
      const x = i % w
      const y = (i - x) / w
      const score = r - 0.01 * Math.hypot(x - w / 2, y - h / 2)
      if (score > best) {
        best = score
        out = { px, fx: (x + 0.5) / k, fy: (y + 0.5) / k, r: Math.max(1, r) / k }
      }
    }
  }
  focusCache.set(key, out)
  while (focusCache.size > 24) focusCache.delete(focusCache.keys().next().value as string)
  return out
}

/**
 * 文字蒙版：画面只在标题字里露出来（字外面是下面那一层：蓝底或上一段）。u > 0 时往字最粗的一笔里推近：
 * 这一笔一边放大一边挪到画面正中，推完那一刻（u = 1）正好盖满整屏；画面本身不动，只是字变大。
 */
function paintTextMask(dest: CanvasRenderingContext2D, W: number, H: number, src: SplitPaintSource, u: number, st: Style): void {
  const layer = textLayer(W, H)
  if (!layer) {
    src.paint(dest, coverBox(src, { x: 0, y: 0, w: W, h: H }))
    return
  }
  const f = textFocus(layer, st, W, H)
  const e = easeIn(clamp(u, 0, 1))
  // 推完时这一笔（半径 r）要盖住半条对角线：倍数按字形算，多留一成半
  const zEnd = Math.max(1, (Math.hypot(W, H) / 2 / Math.max(1, f.r)) * 1.15)
  const z = 1 + (zEnd - 1) * e
  const px = f.fx + (W / 2 - f.fx) * e
  const py = f.fy + (H / 2 - f.fy) * e
  // 先整幅画上画面，再用字形 destination-in 抠（画面的 paint 可能不止画一笔，不能用 source-in：它会把前面画的清掉）
  src.paint(layer, coverBox(src, { x: 0, y: 0, w: W, h: H }))
  layer.save()
  layer.globalCompositeOperation = 'destination-in'
  layer.translate(px, py)
  layer.scale(z, z)
  layer.translate(-f.fx, -f.fy)
  layer.font = effectFont(st.font, f.px)
  layer.fillStyle = '#ffffff'
  drawCentered(layer, st.title, W / 2, H * 0.517)
  layer.restore()
  dest.save()
  dest.globalAlpha = clamp(src.opacity, 0, 1)
  if (st.shadow > 0 && z < 3) {
    // 字刚出来时压一层淡淡的投影，从底上浮起来；推近以后就不要了
    dest.shadowColor = `rgba(0, 0, 0, ${clamp(st.shadow * 0.55 * (1 - (z - 1) / 2), 0, 1)})`
    dest.shadowBlur = 0.02 * st.S
    dest.shadowOffsetY = 0.004 * st.S
  }
  dest.drawImage(layer.canvas, 0, 0)
  dest.restore()
}

function shade(hex: string, f: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return hex
  const n = parseInt(m[1], 16)
  const ch = (v: number): string => Math.round(clamp(v * f, 0, 255)).toString(16).padStart(2, '0')
  return `#${ch((n >> 16) & 255)}${ch((n >> 8) & 255)}${ch(n & 255)}`
}

/** 蓝底：参考片 D 中间一大片 #1B406D，上下两头略暗（顶 ×0.88、底 ×0.84） */
function paintNavy(dest: CanvasRenderingContext2D, W: number, H: number, color: string): void {
  const g = dest.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, shade(color, 0.88))
  g.addColorStop(0.25, color)
  g.addColorStop(0.75, color)
  g.addColorStop(1, shade(color, 0.84))
  dest.fillStyle = g
  dest.fillRect(0, 0, W, H)
}

/** 白底标题卡：参考片 D 中间一条近白（#FCFCFC），往上下两头渐渐灰下去（顶 #DCDBDD、底 #CFCECD） */
function paintLightCard(dest: CanvasRenderingContext2D, W: number, H: number): void {
  const g = dest.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, '#DCDBDD')
  g.addColorStop(0.14, '#EEEEEE')
  g.addColorStop(0.28, '#FCFCFC')
  g.addColorStop(0.72, '#F8F8F8')
  g.addColorStop(0.86, '#E1E0DF')
  g.addColorStop(1, '#CFCECD')
  dest.fillStyle = g
  dest.fillRect(0, 0, W, H)
}

/**
 * 字号：参考片里那句字（Travel Vlog / Keep the passion）在 1280 宽上有多宽，就按这个字体量出同样宽的字号；
 * 换成别的字，字号不变（高矮和参考片一样），只在太宽时缩到 maxW 以内。basis = 横屏取画面宽、竖屏 / 方屏取短边。
 */
function textPx(ctx: CanvasRenderingContext2D, st: Style, text: string, refText: string, refFrac: number, basis: number, maxW: number): number {
  ctx.font = effectFont(st.font, 100)
  const refW = Math.max(1, ctx.measureText(refText).width)
  let px = (refFrac * basis * 100) / refW
  ctx.font = effectFont(st.font, px)
  const w = ctx.measureText(text).width
  if (w > maxW) px *= maxW / w
  return px
}

/** 把一行字的墨迹框（含下伸部）中心放在 (cx, cy) */
function drawCentered(ctx: CanvasRenderingContext2D, text: string, cx: number, cy: number): void {
  const m = ctx.measureText(text)
  const asc = m.actualBoundingBoxAscent || 0
  const desc = m.actualBoundingBoxDescent || 0
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(text, cx, cy + (asc - desc) / 2)
}

/** 参考片 D 的小标题：白字、一层淡淡的暗影，墨迹框中心在 0.504 H（Travel Vlog 宽 0.13 W） */
function paintSmallTitle(dest: CanvasRenderingContext2D, W: number, H: number, st: Style): void {
  if (!st.title) return
  const basis = Math.min(W, H * REF_ASPECT)
  dest.save()
  const px = textPx(dest, st, st.title, 'Travel Vlog', 0.1297, basis, W * 0.6)
  dest.font = effectFont(st.font, px)
  dest.fillStyle = '#FFFFFF'
  dest.shadowColor = 'rgba(0, 0, 0, 0.45)'
  dest.shadowBlur = 0.006 * st.S
  dest.shadowOffsetY = 0.0015 * st.S
  drawCentered(dest, st.title, W / 2, H * 0.504)
  dest.restore()
}

/**
 * 标题卡（参考片 D 两张，逐帧量字的左边缘）：字从约 1.38 倍缩回原大、透明度从一成多到满，都是二次缓出、0.167 秒到位
 * （白底卡 1.34 → 1.27 → 1.13 → 1.04 → 1.0，蓝底卡 1.39 → 1.21 → 1.08 → 1.01 → 1.0），之后定住。
 * 定住时 Travel Vlog 宽 0.691 W，墨迹框中心 0.517 H。light = 白底 #1B669C 字，dark = 蓝底白字。
 */
function paintCard(dest: CanvasRenderingContext2D, W: number, H: number, st: Style, age: number, dark: boolean): void {
  if (dark) paintNavy(dest, W, H, st.bgColor)
  else paintLightCard(dest, W, H)
  if (!st.title) return
  const basis = Math.min(W, H * REF_ASPECT)
  const u = clamp(age / 0.167, 0, 1)
  const out = 1 - (1 - u) ** 2
  const scale = 1 + 0.38 * (1 - out)
  const alpha = 0.15 + 0.85 * out
  dest.save()
  const px = textPx(dest, st, st.title, 'Travel Vlog', 0.6914, basis, W * 0.9)
  dest.font = effectFont(st.font, px)
  dest.fillStyle = dark ? '#FFFFFF' : st.titleColor
  dest.globalAlpha = alpha
  const cy = H * 0.517
  dest.translate(W / 2, cy)
  dest.scale(scale, scale)
  drawCentered(dest, st.title, 0, 0)
  dest.restore()
}

/**
 * 片尾字卡（参考片 D 最后半秒）：黑底，深蓝大字（Keep the passion 宽 0.877 W，墨迹中心 0.511 H）上压一行同样的白色小字
 * （宽 0.40 W，墨迹中心 0.505 H）。endText 用「|」分开时前一句是大字、后一句是白字。
 */
function paintEnd(dest: CanvasRenderingContext2D, W: number, H: number, st: Style): void {
  dest.fillStyle = '#000000'
  dest.fillRect(0, 0, W, H)
  const [bigRaw, smallRaw] = st.endText.split('|')
  const big = (bigRaw ?? '').trim()
  const small = (smallRaw ?? bigRaw ?? '').trim()
  if (!big && !small) return
  const basis = Math.min(W, H * REF_ASPECT)
  dest.save()
  if (big) {
    const px = textPx(dest, st, big, 'Keep the passion', 0.8773, basis, W * 0.94)
    dest.font = effectFont(st.font, px)
    dest.fillStyle = st.endColor
    drawCentered(dest, big, W / 2, H * 0.511)
  }
  if (small) {
    const px = textPx(dest, st, small, 'Keep the passion', 0.4, basis, W * 0.8)
    dest.font = effectFont(st.font, px)
    dest.fillStyle = '#FFFFFF'
    drawCentered(dest, small, W / 2, H * 0.505)
  }
  dest.restore()
}

/**
 * 漏光（参考片 E 0.5 秒处三帧）：第一帧整屏红橙（上面一圈偏粉），后两帧黄橙、左边和四角偏橙，滤色叠在画面上（山的剪影还透得出来），
 * 第四帧撤掉。按时间分两档：第一帧红橙，后面黄。
 */
function paintLeak(dest: CanvasRenderingContext2D, W: number, H: number, age: number, d: number, strength: number): void {
  if (strength <= 0) return
  const u = clamp(age / Math.max(0.01, d), 0, 1)
  dest.save()
  dest.globalCompositeOperation = 'screen'
  dest.globalAlpha = clamp(strength, 0, 1)
  // 参考片 15 帧红橙、16 / 17 帧黄：三帧里只有第一帧是红的
  if (u < 0.3) {
    const g = dest.createLinearGradient(0, 0, W, H * 0.3)
    g.addColorStop(0, 'rgba(176, 18, 24, 0.95)')
    g.addColorStop(0.5, 'rgba(206, 46, 22, 0.92)')
    g.addColorStop(1, 'rgba(196, 64, 24, 0.88)')
    dest.fillStyle = g
    dest.fillRect(0, 0, W, H)
    const r = dest.createRadialGradient(W * 0.45, 0, 0, W * 0.45, 0, H * 0.7)
    r.addColorStop(0, 'rgba(255, 120, 150, 0.55)')
    r.addColorStop(1, 'rgba(255, 120, 150, 0)')
    dest.fillStyle = r
    dest.fillRect(0, 0, W, H)
  } else {
    const r = dest.createRadialGradient(W * 0.62, H * 0.58, 0, W * 0.62, H * 0.58, Math.max(W, H) * 0.75)
    r.addColorStop(0, 'rgba(236, 196, 30, 0.95)')
    r.addColorStop(0.62, 'rgba(232, 170, 28, 0.92)')
    r.addColorStop(1, 'rgba(208, 96, 20, 0.9)')
    dest.fillStyle = r
    dest.fillRect(0, 0, W, H)
  }
  dest.restore()
}

/** 这一刻在场的层 */
function activeOverlays(plan: WinPlan, time: number): WinOverlay[] {
  return (plan.o ?? []).filter((o) => time >= o.t - EPS && time < o.t + o.d - EPS)
}

type Matched = { src: SplitPaintSource; shot: WinShot }

/**
 * 画面片段 → 方案里的哪一段：先按片段 id；对不上（片段被换过、复制过）的按开始时间认，
 * 同一刻开始的几段按轨道从下往上和方案里的 l 对上。
 */
function matchShots(plan: WinPlan, sources: SplitPaintSource[], time: number, frameSec: number): Matched[] {
  const byId = new Map<string, WinShot>()
  for (const s of plan.s) if (s.id) byId.set(s.id, s)
  const out: Matched[] = []
  const used = new Set<WinShot>()
  const rest: SplitPaintSource[] = []
  for (const src of sources) {
    const shot = src.clipId ? byId.get(src.clipId) : undefined
    if (shot && !used.has(shot)) {
      used.add(shot)
      out.push({ src, shot })
    } else rest.push(src)
  }
  if (rest.length) {
    const tol = Math.max(0.02, frameSec * 0.5)
    rest.sort((a, b) => (a.lane ?? 1) - (b.lane ?? 1))
    for (const src of rest) {
      const t = time - (src.localSec ?? time)
      let best: WinShot | null = null
      for (const s of plan.s) {
        if (used.has(s) || Math.abs(s.t - t) > tol) continue
        if (!best || (s.l ?? 0) < (best.l ?? 0)) best = s
      }
      if (best) {
        used.add(best)
        out.push({ src, shot: best })
      }
    }
  }
  return out
}

/** 有方案：底层 → 画面（按层序）→ 小标题 → 标题卡 / 片尾 / 黑场 / 漏光 */
function paintPlan(dest: CanvasRenderingContext2D, W: number, H: number, plan: WinPlan, sources: SplitPaintSource[], time: number, frameSec: number, st: Style): void {
  const overlays = activeOverlays(plan, time)
  const cover = overlays.find((o) => o.k === 'card' || o.k === 'end' || o.k === 'black')
  if (cover) {
    if (cover.k === 'card') paintCard(dest, W, H, st, time - cover.t, cover.c === 'dark')
    else if (cover.k === 'end') paintEnd(dest, W, H, st)
    else {
      dest.fillStyle = '#000000'
      dest.fillRect(0, 0, W, H)
    }
    return
  }
  if (overlays.some((o) => o.k === 'bg')) paintNavy(dest, W, H, st.bgColor)
  else {
    // 蒙版快切片头的底色参数是「蓝底」那一层用的；别处（整屏快切的缝里）垫黑
    dest.fillStyle = st.id === PIP_BEAT_ID ? st.bgColor : '#000000'
    dest.fillRect(0, 0, W, H)
  }
  type Layer = { src: SplitPaintSource; shot: WinShot; placed: Placed }
  const layers: Layer[] = []
  for (const { src, shot } of matchShots(plan, sources, time, frameSec)) {
    const age = src.localSec ?? time - shot.t
    const v = viewAt(shot, age)
    if (!v) continue
    layers.push({ src, shot, placed: place(v, age, W, H) })
  }
  layers.sort((a, b) => a.shot.z - b.shot.z || a.shot.t - b.shot.t)
  // 从上往下找第一层整屏不透明的：它下面的都被盖住了，不画
  let from = 0
  for (let n = layers.length - 1; n >= 0; n -= 1) {
    if (layers[n].placed.full && layers[n].src.opacity >= 0.999) {
      from = n
      break
    }
  }
  for (let n = from; n < layers.length; n += 1) paintShot(dest, W, H, layers[n].src, layers[n].shot, layers[n].placed, st)
  if (st.smallTitle && overlays.some((o) => o.k === 'title')) paintSmallTitle(dest, W, H, st)
  for (const o of overlays) if (o.k === 'leak') paintLeak(dest, W, H, time - o.t, o.d, st.leak)
}

// ── 没有方案（手动加的效果条 / 效果面板缩略图）：按时间轮着演示 ─────────────

const VLOG_DEMO: ReadonlyArray<readonly WinBox[]> = [
  [VLOG_BOXES.left],
  [VLOG_BOXES.right, VLOG_BOXES.left],
  [VLOG_BOXES.center],
  [VLOG_BOXES.diagTL, VLOG_BOXES.diagC, VLOG_BOXES.diagBR],
  [VLOG_BOXES.tri1, VLOG_BOXES.tri2, VLOG_BOXES.tri3]
]

function paintDemo(dest: CanvasRenderingContext2D, W: number, H: number, sources: SplitPaintSource[], time: number, st: Style): void {
  const ring = [...sources].sort((a, b) => (a.startSec ?? 0) - (b.startSec ?? 0) || (a.lane ?? 1) - (b.lane ?? 1))
  if (st.id === VLOG_CUT_ID) {
    // 蓝底小方窗：0.3 秒换一组，一组里的窗依次轮着用几路素材
    paintNavy(dest, W, H, st.bgColor)
    const step = 0.3
    const g = Math.max(0, Math.floor(time / step))
    const boxes = VLOG_DEMO[g % VLOG_DEMO.length]
    boxes.forEach((b, j) => {
      const src = ring[(g + j) % ring.length]
      const shot: WinShot = { t: 0, z: j, v: [{ a: 0, k: 'box', ...b }], sh: 1 }
      paintShot(dest, W, H, src, shot, place(shot.v[0], 0, W, H), st)
    })
    paintSmallTitle(dest, W, H, st)
    return
  }
  // 小窗卡点：底下一路整屏，上面下一路「中间小窗 → 横带 → 铺满」，每档 0.25 秒，铺满停一档再接下一路
  const step = 0.25
  const cycle = 4 * step
  const idx = Math.max(0, Math.floor(time / cycle))
  const base = ring[idx % ring.length]
  const top = ring[(idx + 1) % ring.length]
  const phase = Math.floor((time - idx * cycle) / step)
  const full: WinShot = { t: 0, z: 0, v: [{ a: 0, k: 'full' }] }
  paintShot(dest, W, H, base, full, place(full.v[0], 0, W, H), st)
  const v: WinView = phase <= 0 ? { a: 0, k: 'box', ...PIP_BOXES.win, m: 1 } : phase === 1 ? { a: 0, k: 'band', ...PIP_BAND } : { a: 0, k: 'full' }
  paintShot(dest, W, H, top, { t: 0, z: 1, v: [v] }, place(v, 0, W, H), st)
}

export function paintWindowPlan(
  dest: CanvasRenderingContext2D,
  width: number,
  height: number,
  effectId: string,
  sources: SplitPaintSource[],
  values: MotionValues,
  time: number,
  frameSec = 0
): void {
  const st: Style = {
    id: effectId,
    S: Math.max(1, Math.min(width, height)),
    font: strParam(values, 'font', 'anton'),
    title: strParam(values, 'title', 'Travel Vlog').trim(),
    endText: strParam(values, 'endText', 'Keep the passion').trim(),
    bgColor: strParam(values, 'bgColor', effectId === VLOG_CUT_ID ? '#1B406D' : '#000000'),
    titleColor: strParam(values, 'titleColor', '#1B669C'),
    endColor: strParam(values, 'endColor', '#0A3E7D'),
    smallTitle: boolParam(values, 'smallTitle', true),
    shadow: clamp(numParam(values, 'shadow', 0.85), 0, 1),
    blur: clamp(numParam(values, 'blur', 1), 0, 3),
    leak: clamp(numParam(values, 'leak', 1), 0, 1)
  }
  dest.save()
  dest.globalCompositeOperation = 'source-over'
  dest.filter = 'none'
  try {
    const plan = decodeWinPlan(values.plan)
    /**
     * 效果面板缩略图：几路演示素材是同一刻开始的（localSec 一样），也不是时间线上的片段（没有 clipId），按时间轮着演示。
     * 时间线上同一刻开始的几段（三联排、连环展开的底和第一个小窗）带着 clipId，照方案画。
     */
    const demo =
      sources.length > 1 &&
      !sources.some((s) => s.clipId) &&
      sources.every((s) => Math.abs((s.localSec ?? time) - (sources[0].localSec ?? time)) < 1e-3)
    if (plan && plan.s.length && !demo) {
      paintPlan(dest, width, height, plan, sources, time, frameSec, st)
      return
    }
    if (!sources.length) {
      if (effectId === VLOG_CUT_ID) {
        paintNavy(dest, width, height, st.bgColor)
        paintSmallTitle(dest, width, height, st)
      } else {
        dest.fillStyle = st.bgColor
        dest.fillRect(0, 0, width, height)
      }
      return
    }
    paintDemo(dest, width, height, sources, time, st)
  } finally {
    dest.restore()
  }
}

/** 自检 / 工具用：这一段在某一刻（相对片段起点）的像素框和是不是蒙版 */
export function winShotRectAt(shot: WinShot, age: number, width: number, height: number): { x: number; y: number; w: number; h: number; mask: boolean; full: boolean } | null {
  const v = viewAt(shot, age)
  if (!v) return null
  const p = place(v, age, width, height)
  return { ...p.rect, mask: p.mask, full: p.full }
}
