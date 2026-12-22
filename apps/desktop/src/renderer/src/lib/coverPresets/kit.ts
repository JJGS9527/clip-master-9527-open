/**
 * 封面预设的脚手架：版面坐标换算、图层构造、笔刷路径。
 *
 * ## 版面
 *
 * 宽 100 单位。竖版参考卡是 2:3（高 150 单位），横版参考是 16:9（高 56.25）。
 * 每款都出 9:16 / 3:4 / 4:3 / 16:9 四种比例（版面高 177.8 / 133.3 / 75 / 56.25），同一份写法：
 * - 版面比参考卡高（竖版参考出 9:16）：贴顶的元素照参考的 y（锚点 t），贴底的照「离底边多远」（锚点 b），
 *   居中的按比例拉开（锚点 c）—— 多出来的高度留在中间，照片多露一截；
 * - 版面比参考卡矮（竖版参考出 3:4 / 4:3 / 16:9）：整张参考按 版面高 / 参考高 等比缩小、左右居中，
 *   照片和满版的底色 / 遮罩照样铺满，正好贴着左 / 右边的框（半屏照片、侧栏）也贴边铺满；
 * - 横版参考出更高的版面（4:3 / 3:4 / 9:16）：整张参考原样平移到竖直正中（锚点不起作用），
 *   正好贴着参考卡上 / 下边的框（半屏照片、侧栏、压暗、底栏）把多出来的高度铺满，满版的底色 / 底图本来就铺满。
 *
 * 字号、描边、圆角、投影都按版面单位写，换成封面的「短边 1080 基准像素」。
 * 文字的 x：钉左（pin left）= 字的左边，钉右 = 右边，不钉 = 中心；有底板时是底板的外沿。y 都是文字框的竖直中心。
 */
import { fontString, motionAssetById, motionControls, stickerAssetById, stickerControls, type MotionValues } from '@kb/preview-engine'
import {
  brushStroke,
  type CoverBlend,
  type CoverImageLayer,
  type CoverMotionLayer,
  type CoverShapeLayer,
  type CoverSpec,
  type CoverSpecLayer,
  type CoverStickerLayer,
  type CoverTextLayer
} from '../coverDraw'
import { ICONS, type IconDef, type IconName } from './icons'

/** 预设出哪种比例（每款四种都能出） */
export type CoverPresetRatio = '9:16' | '3:4' | '4:3' | '16:9'
export type BoardAspect = CoverPresetRatio

/** 面板上比例按钮的顺序 */
export const COVER_PRESET_RATIOS: readonly CoverPresetRatio[] = ['9:16', '3:4', '4:3', '16:9']

export type Board = {
  aspect: BoardAspect
  /** 版面高（单位） */
  H: number
  /** 参考卡的高（单位） */
  ref: number
  /** 版面元素整体缩放（版面比参考卡矮时小于 1） */
  s: number
  /** 短边多少单位（字号换算：短边 = 1080 像素） */
  short: number
  /** 横版参考放进更高的版面：整张参考往下平移多少（单位）。只有这种情况才有 */
  mid?: number
}

/** 竖版参考卡的高（宽 100） */
export const TALL = 150
/** 横版参考卡的高（宽 100，16:9） */
export const WIDE_REF = 56.25

const BOARD_H: Record<BoardAspect, number> = { '9:16': 1600 / 9, '3:4': 400 / 3, '4:3': 75, '16:9': 56.25 }

/**
 * ref = 这一款参考卡的高（单位；合集图里每张卡高矮不一，量的时候按自己那张）；wide = 横版参考（ref 不看，按 56.25）。
 * 老的调用 board('16:9') 不带 ref 就是横版参考出 16:9 原样
 */
export function board(aspect: BoardAspect, ref?: number, wide = false): Board {
  const isWide = wide || (aspect === '16:9' && ref === undefined)
  const r = isWide ? WIDE_REF : (ref ?? TALL)
  const H = BOARD_H[aspect]
  const short = Math.min(100, H)
  if (H < r - 1e-6) return { aspect, H, ref: r, s: H / r, short }
  if (isWide && H > r + 1e-6) return { aspect, H, ref: r, s: 1, short, mid: (H - r) / 2 }
  return { aspect, H, ref: r, s: 1, short }
}

/** 竖直方向的锚点：t 贴顶、b 贴底、c 按比例 */
export type Anchor = 't' | 'b' | 'c'

/** 参考卡上的 y（单位）→ 版面上的 y（单位） */
export function yAt(b: Board, y: number, a: Anchor = 't'): number {
  if (b.s < 1) return y * b.s
  if (b.mid !== undefined) return y + b.mid
  if (a === 'b') return y + (b.H - b.ref)
  if (a === 'c') return (y * b.H) / b.ref
  return y
}

/** 参考卡上的 x（单位）→ 版面上的 x（3:4 绕中线缩） */
export function xAt(b: Board, x: number): number {
  return 50 + (x - 50) * b.s
}

/** 版面单位 → 封面的 1080 基准像素（字号、描边、圆角、投影、字距） */
export function px(b: Board, v: number): number {
  return (v * b.s * 1080) / b.short
}

const round4 = (v: number): number => Math.round(v * 10000) / 10000

/** 去掉值为 undefined 的键（配方存进工程、模板，别带一堆空字段） */
function clean<T extends Record<string, unknown>>(obj: T): T {
  for (const key of Object.keys(obj)) if (obj[key] === undefined) delete obj[key]
  return obj
}

type Common = {
  name?: string
  opacity?: number
  blend?: CoverBlend
  locked?: boolean
  /** 旋转（度，顺时针） */
  rot?: number
}

/** 框：x / y 是左上角（参考卡单位），y2 给了就是「上边按 a、下边按 a2」拉伸的框 */
export type BoxOpt = Common & {
  x: number
  y: number
  w: number
  h?: number
  y2?: number
  a?: Anchor
  a2?: Anchor
  /**
   * 正好贴着边也不铺满（默认贴边的框在换比例时铺满到版面边上）：
   * 和别的元素对位的路径（路线连着打卡点）用，铺满了就和那些元素错开了
   */
  keep?: boolean
}

export type PaintOpt = {
  fill?: string
  fill2?: string
  /** 渐变方向（度）：0 = 从上到下，90 = 从左到右 */
  angle?: number
  radial?: boolean
  stroke?: string
  /** 描边宽（单位） */
  sw?: number
  shadow?: number
  shadowColor?: string
  sx?: number
  sy?: number
}

/**
 * 横版参考放进更高的版面时：正好贴着参考卡上边 / 下边的框（参考卡上的 y 是 0 / 参考高）把上 / 下边拉到版面边上，
 * 半屏照片、侧栏、压暗、底栏就铺满整个高度，不会在上下露出一截底色。伸出参考卡的（半个圆）不拉，保持原来的形状。
 * refTop / refBottom 是参考卡上的上下边（单位），top / bottom 是已经换到版面上的
 */
function bleedY(b: Board, top: number, bottom: number, refTop: number, refBottom: number): [number, number] {
  if (b.mid === undefined) return [top, bottom]
  return [Math.abs(refTop) <= 0.01 ? 0 : top, Math.abs(refBottom - b.ref) <= 0.01 ? b.H : bottom]
}

/** 框换成画布比例的中心与宽高 */
function boxOf(b: Board, o: BoxOpt): { x: number; y: number; w: number; h: number } {
  const a = o.a ?? 't'
  let top: number
  let bottom: number
  if (o.y2 !== undefined) {
    top = yAt(b, o.y, a)
    bottom = yAt(b, o.y2, o.a2 ?? a)
  } else {
    const h = (o.h ?? o.w) * (b.s < 1 ? b.s : 1)
    const mid = yAt(b, o.y + (o.h ?? o.w) / 2, a)
    top = mid - h / 2
    bottom = mid + h / 2
  }
  if (!o.keep) [top, bottom] = bleedY(b, top, bottom, o.y, o.y2 ?? o.y + (o.h ?? o.w))
  // 正好贴着左 / 右边的框（半屏照片、侧栏）在版面缩小时也要贴边，不然边上会露出一条底色；
  // 伸出画面的（半个圆）不贴，保持原来的形状
  const left = !o.keep && Math.abs(o.x) <= 0.01 ? 0 : xAt(b, o.x)
  const right = !o.keep && Math.abs(o.x + o.w - 100) <= 0.01 ? 100 : xAt(b, o.x + o.w)
  return {
    x: round4((left + right) / 2 / 100),
    y: round4((top + bottom) / 2 / b.H),
    w: round4((right - left) / 100),
    h: round4((bottom - top) / b.H)
  }
}

type CommonFields = { name?: string; opacity?: number; blend?: CoverBlend; locked?: boolean }

function commonOf(o: Common): CommonFields {
  return clean({ name: o.name, opacity: o.opacity, blend: o.blend, locked: o.locked })
}

function paintOf(b: Board, o: PaintOpt): Partial<CoverShapeLayer> {
  return clean({
    fill: o.fill,
    fill2: o.fill2,
    gradAngle: o.fill2 && !o.radial ? o.angle : undefined,
    gradRadial: o.fill2 && o.radial ? true : undefined,
    stroke: o.stroke,
    strokeWidth: o.stroke ? px(b, o.sw ?? 0.3) : undefined,
    shadow: o.shadow !== undefined ? px(b, o.shadow) : undefined,
    shadowColor: o.shadowColor,
    shadowX: o.sx !== undefined ? px(b, o.sx) : undefined,
    shadowY: o.sy !== undefined ? px(b, o.sy) : undefined
  })
}

// ---------------------------------------------------------------------------
// 形状
// ---------------------------------------------------------------------------

export function rect(b: Board, o: BoxOpt & PaintOpt & { r?: number }): CoverShapeLayer {
  const box = boxOf(b, o)
  return clean({
    key: '',
    kind: 'shape' as const,
    shape: 'rect' as const,
    ...box,
    rotate: o.rot,
    radius: o.r !== undefined ? px(b, o.r) : undefined,
    ...paintOf(b, o),
    ...commonOf({ name: '色块', locked: true, ...o })
  })
}

export function ellipse(b: Board, o: BoxOpt & PaintOpt): CoverShapeLayer {
  return clean({
    key: '',
    kind: 'shape' as const,
    shape: 'ellipse' as const,
    ...boxOf(b, o),
    rotate: o.rot,
    ...paintOf(b, o),
    ...commonOf({ name: '圆', locked: true, ...o })
  })
}

/** 满版色块（底色渐变、遮罩）：任何比例都铺满整张，默认锁定 */
export function full(b: Board, o: PaintOpt & Common): CoverShapeLayer {
  return clean({
    key: '',
    kind: 'shape' as const,
    shape: 'rect' as const,
    x: 0.5,
    y: 0.5,
    w: 1,
    h: 1,
    ...paintOf(b, o),
    ...commonOf({ name: '底色', locked: true, ...o })
  })
}

/** 横贯整张的一条（上下压暗的遮罩、底栏）：左右铺满，上下按锚点 */
export function band(b: Board, o: PaintOpt & Common & { y: number; y2: number; a?: Anchor; a2?: Anchor }): CoverShapeLayer {
  const [top, bottom] = bleedY(b, yAt(b, o.y, o.a ?? 't'), yAt(b, o.y2, o.a2 ?? o.a ?? 't'), o.y, o.y2)
  return clean({
    key: '',
    kind: 'shape' as const,
    shape: 'rect' as const,
    x: 0.5,
    y: round4((top + bottom) / 2 / b.H),
    w: 1,
    h: round4((bottom - top) / b.H),
    ...paintOf(b, o),
    ...commonOf({ name: '遮罩', locked: true, ...o })
  })
}

/** 直线（x1,y1 → x2,y2，单位；锚点对两头一样） */
export function line(
  b: Board,
  o: Common & { x1: number; y1: number; x2: number; y2: number; a?: Anchor; color: string; sw: number; shadow?: number; shadowColor?: string; sy?: number }
): CoverShapeLayer {
  const a = o.a ?? 't'
  const X1 = xAt(b, o.x1)
  const X2 = xAt(b, o.x2)
  const Y1 = yAt(b, o.y1, a)
  const Y2 = yAt(b, o.y2, a)
  // 竖直方向的单位和水平方向的一样长（都按宽 100 算）：角度、长度直接用单位算
  const len = Math.hypot(X2 - X1, Y2 - Y1)
  return clean({
    key: '',
    kind: 'shape' as const,
    shape: 'line' as const,
    x: round4((X1 + X2) / 2 / 100),
    y: round4((Y1 + Y2) / 2 / b.H),
    w: round4(len / 100),
    h: 0.001,
    rotate: Math.round(((Math.atan2(Y2 - Y1, X2 - X1) * 180) / Math.PI) * 100) / 100,
    stroke: o.color,
    strokeWidth: px(b, o.sw),
    shadow: o.shadow !== undefined ? px(b, o.shadow) : undefined,
    shadowColor: o.shadowColor,
    shadowY: o.sy !== undefined ? px(b, o.sy) : undefined,
    ...commonOf({ name: '线', locked: true, ...o })
  })
}

/**
 * 预设图形：SVG 路径（d）画在 vb 视框里，拉伸到框里。
 * 视框宽高比要和框（单位）一致，不然图形会被拉扁。
 */
export function path(b: Board, d: string, o: BoxOpt & PaintOpt & { vb?: [number, number]; rule?: 'evenodd' }): CoverShapeLayer {
  return clean({
    key: '',
    kind: 'shape' as const,
    shape: 'path' as const,
    ...boxOf(b, o),
    rotate: o.rot,
    path: d,
    vb: o.vb,
    rule: o.rule,
    ...paintOf(b, o),
    ...commonOf({ name: '图形', ...o })
  })
}

/** 图标（见 icons.ts）：中心 cx / cy、边长 size（单位）。线稿图标的线宽默认是边长的 6.5% */
export function icon(
  b: Board,
  name: IconName,
  o: Common & { cx: number; cy: number; size: number; a?: Anchor; color: string; color2?: string; angle?: number; sw?: number; shadow?: number; shadowColor?: string; sx?: number; sy?: number }
): CoverShapeLayer {
  const def: IconDef = ICONS[name]
  const box = { x: o.cx - o.size / 2, y: o.cy - o.size / 2, w: o.size, h: o.size, a: o.a }
  const paint: PaintOpt =
    def.mode === 'fill'
      ? { fill: o.color, fill2: o.color2, angle: o.angle }
      : { stroke: o.color, sw: o.sw ?? o.size * 0.065 }
  return path(b, def.d, {
    ...box,
    ...paint,
    rule: def.rule,
    shadow: o.shadow,
    shadowColor: o.shadowColor,
    sx: o.sx,
    sy: o.sy,
    rot: o.rot,
    opacity: o.opacity,
    blend: o.blend,
    locked: o.locked,
    name: o.name ?? '图标'
  })
}

/**
 * 铺满整张的预设图形（光条、星点、纹路）：路径坐标直接用「版面单位」（宽 100、高 b.H），
 * 3:4 不跟着版面元素缩小，默认锁定
 */
export function fullPath(b: Board, d: string, o: PaintOpt & Common & { rule?: 'evenodd' }): CoverShapeLayer {
  // 横版参考放进更高的版面：横版预设的路径坐标是照参考卡（高 56.25）写的，整条跟着参考平移到竖直正中，
  // 和文字、照片对得上（路线连着定位针、折线连着圆点）
  const block = b.mid !== undefined
  return clean({
    key: '',
    kind: 'shape' as const,
    shape: 'path' as const,
    x: 0.5,
    y: block ? round4(((b.mid ?? 0) + b.ref / 2) / b.H) : 0.5,
    w: 1,
    h: block ? round4(b.ref / b.H) : 1,
    rotate: o.rot,
    path: d,
    vb: [100, Math.round((block ? b.ref : b.H) * 100) / 100] as [number, number],
    rule: o.rule,
    ...paintOf({ ...b, s: 1 }, o),
    ...commonOf({ name: '纹样', locked: true, ...o })
  })
}

/**
 * 横贯整张的预设图形（远山、波浪）：左右铺满，上下按锚点放在 [y, y2]。
 * 路径坐标是局部的：x 0..100，y 0..(y2 - y)（参考卡单位）
 */
export function bandPath(
  b: Board,
  d: string,
  o: PaintOpt & Common & { y: number; y2: number; a?: Anchor; a2?: Anchor; rule?: 'evenodd' }
): CoverShapeLayer {
  const [top, bottom] = bleedY(b, yAt(b, o.y, o.a ?? 't'), yAt(b, o.y2, o.a2 ?? o.a ?? 't'), o.y, o.y2)
  return clean({
    key: '',
    kind: 'shape' as const,
    shape: 'path' as const,
    x: 0.5,
    y: round4((top + bottom) / 2 / b.H),
    w: 1,
    h: round4((bottom - top) / b.H),
    path: d,
    vb: [100, Math.round((o.y2 - o.y) * 100) / 100] as [number, number],
    rule: o.rule,
    ...paintOf(b, o),
    ...commonOf({ name: '纹样', locked: true, ...o })
  })
}

/** 同一个种子出同一串 0..1 的数（装饰路径用） */
export function rand(seed: number): () => number {
  let a = (Math.floor(seed * 7907) ^ 0x51ed27) >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const n2 = (v: number): string => String(Math.round(v * 100) / 100)

/**
 * 一道山脊（给 bandPath 用的局部路径：x 0..100、y 0..h）：山脊在 top 附近起伏（amp），往下填到底。
 * peaks = 主峰个数；soft 越大越圆缓
 */
export function ridgeD(o: { h: number; top: number; amp: number; seed: number; peaks?: number; soft?: number }): string {
  const r = rand(o.seed)
  const n = o.peaks ?? 4
  const pts: Array<[number, number]> = []
  for (let k = 0; k <= n * 2; k += 1) {
    const x = -6 + (112 * k) / (n * 2) + (r() - 0.5) * (40 / n)
    // 偶数点是峰、奇数点是谷
    const y = o.top + (k % 2 === 0 ? -o.amp * (0.4 + 0.6 * r()) : o.amp * (0.1 + 0.4 * r()))
    pts.push([x, y])
  }
  let d = `M-6 ${n2(o.h)}L${n2(pts[0]?.[0] ?? -6)} ${n2(pts[0]?.[1] ?? o.top)}`
  const soft = o.soft ?? 0.5
  for (let k = 1; k < pts.length; k += 1) {
    const [x0, y0] = pts[k - 1] as [number, number]
    const [x1, y1] = pts[k] as [number, number]
    const cx = (x0 + x1) / 2
    const cy = Math.min(y0, y1) + Math.abs(y1 - y0) * (0.5 - soft * 0.4)
    d += `Q${n2(cx)} ${n2(cy)} ${n2(x1)} ${n2(y1)}`
  }
  return `${d}L106 ${n2(o.h)}Z`
}

/** 大理石纹 / 金线裂纹：n 道曲曲折折的细线（fullPath 用，版面单位） */
export function veinsD(seed: number, n: number, H: number): string {
  const r = rand(seed)
  const parts: string[] = []
  for (let i = 0; i < n; i += 1) {
    let x = r() * 100
    let y = r() * H
    let ang = r() * Math.PI * 2
    let d = `M${n2(x)} ${n2(y)}`
    const steps = 5 + Math.floor(r() * 6)
    for (let k = 0; k < steps; k += 1) {
      ang += (r() - 0.5) * 1.2
      const len = 4 + r() * 10
      x += Math.cos(ang) * len
      y += Math.sin(ang) * len
      d += `L${n2(x)} ${n2(y)}`
      // 偶尔分个叉
      if (r() < 0.25) {
        const a2 = ang + (r() < 0.5 ? 0.9 : -0.9)
        d += `M${n2(x)} ${n2(y)}L${n2(x + Math.cos(a2) * len * 0.8)} ${n2(y + Math.sin(a2) * len * 0.8)}M${n2(x)} ${n2(y)}`
      }
    }
    parts.push(d)
  }
  return parts.join('')
}

/** 星点 / 火星 / 光斑：n 个小圆（fullPath 用，版面单位）。area = [x0, y0, x1, y1] */
export function dotsD(seed: number, n: number, area: [number, number, number, number], rMin: number, rMax: number): string {
  const r = rand(seed)
  const [x0, y0, x1, y1] = area
  const parts: string[] = []
  for (let i = 0; i < n; i += 1) {
    const x = x0 + (x1 - x0) * r()
    const y = y0 + (y1 - y0) * r()
    const rr = rMin + (rMax - rMin) * r() * r()
    parts.push(`M${n2(x + rr)} ${n2(y)}A${n2(rr)} ${n2(rr)} 0 1 1 ${n2(x + rr - 0.01)} ${n2(y)}Z`)
  }
  return parts.join('')
}

/** 漫画集中线：从 (cx, cy) 往外放射的一圈细长三角（fullPath 用，版面单位）。r0 里面留白 */
export function burstD(seed: number, cx: number, cy: number, n: number, r0: number, r1: number): string {
  const r = rand(seed)
  const parts: string[] = []
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2 + (r() - 0.5) * (Math.PI / n)
    const w = (0.004 + r() * 0.012) * Math.PI
    const inner = r0 * (0.85 + r() * 0.5)
    const p = (ang: number, rad: number): string => `${n2(cx + Math.cos(ang) * rad)} ${n2(cy + Math.sin(ang) * rad)}`
    parts.push(`M${p(a, inner)}L${p(a - w, r1)}L${p(a + w, r1)}Z`)
  }
  return parts.join('')
}

/** 斜向光轨：一束平行的细线（fullPath 用，版面单位），angle 度、在 area 里随机分布 */
export function streaksD(seed: number, n: number, area: [number, number, number, number], angle: number, len: [number, number]): string {
  const r = rand(seed)
  const [x0, y0, x1, y1] = area
  const a = (angle * Math.PI) / 180
  const parts: string[] = []
  for (let i = 0; i < n; i += 1) {
    const x = x0 + (x1 - x0) * r()
    const y = y0 + (y1 - y0) * r()
    const l = len[0] + (len[1] - len[0]) * r()
    parts.push(`M${n2(x)} ${n2(y)}L${n2(x + Math.cos(a) * l)} ${n2(y + Math.sin(a) * l)}`)
  }
  return parts.join('')
}

/** 一串小灯（fullPath 用，版面单位）：points 是挂绳经过的点，灯泡画在这些点上 */
export function lightsD(points: Array<[number, number]>, bulb: number): { wire: string; bulbs: string } {
  let wire = ''
  points.forEach(([x, y], i) => {
    if (!i) wire += `M${n2(x)} ${n2(y)}`
    else {
      const [px, py] = points[i - 1] as [number, number]
      wire += `Q${n2((px + x) / 2)} ${n2(Math.max(py, y) + 2.5)} ${n2(x)} ${n2(y)}`
    }
  })
  const bulbs = points.map(([x, y]) => `M${n2(x + bulb)} ${n2(y + bulb * 1.2)}A${n2(bulb)} ${n2(bulb)} 0 1 1 ${n2(x + bulb - 0.01)} ${n2(y + bulb * 1.2)}Z`).join('')
  return { wire, bulbs }
}

/** 胶片条（局部路径，视框 w × h）：外框 + 上下两排齿孔 + 中间几格画面，按 evenodd 挖空 */
export function filmD(w: number, h: number, frames: number): string {
  const holes: string[] = [`M0 0H${n2(w)}V${n2(h)}H0Z`]
  const hw = h * 0.09
  const hh = h * 0.11
  const step = h * 0.2
  for (let x = step * 0.3; x + hw < w; x += step) {
    holes.push(`M${n2(x)} ${n2(h * 0.06)}h${n2(hw)}v${n2(hh)}h${n2(-hw)}Z`)
    holes.push(`M${n2(x)} ${n2(h * 0.83)}h${n2(hw)}v${n2(hh)}h${n2(-hw)}Z`)
  }
  const fw = (w - h * 0.12 * (frames + 1)) / frames
  for (let i = 0; i < frames; i += 1) {
    const x = h * 0.12 + i * (fw + h * 0.12)
    holes.push(`M${n2(x)} ${n2(h * 0.24)}h${n2(fw)}v${n2(h * 0.52)}h${n2(-fw)}Z`)
  }
  return holes.join('')
}

/** 点阵（装饰角落的小圆点方阵，fullPath 用，版面单位）：左上角 (x, y)，cols × rows 个、间距 gap、半径 r */
export function gridDotsD(x: number, y: number, cols: number, rows: number, gap: number, r: number): string {
  const parts: string[] = []
  for (let i = 0; i < rows; i += 1) {
    for (let j = 0; j < cols; j += 1) {
      const cx = x + j * gap
      const cy = y + i * gap
      parts.push(`M${n2(cx + r)} ${n2(cy)}A${n2(r)} ${n2(r)} 0 1 1 ${n2(cx + r - 0.01)} ${n2(cy)}Z`)
    }
  }
  return parts.join('')
}

/** 彩纸碎片 / 玻璃碎片：n 个随机朝向的小三角（fullPath 用，版面单位），size = 边长范围 */
export function shardsD(seed: number, n: number, area: [number, number, number, number], size: [number, number]): string {
  const r = rand(seed)
  const [x0, y0, x1, y1] = area
  const parts: string[] = []
  for (let i = 0; i < n; i += 1) {
    const x = x0 + (x1 - x0) * r()
    const y = y0 + (y1 - y0) * r()
    const s = size[0] + (size[1] - size[0]) * r()
    const a = r() * Math.PI * 2
    const p = (k: number, l: number): string => `${n2(x + Math.cos(a + k) * l)} ${n2(y + Math.sin(a + k) * l)}`
    parts.push(`M${p(0, s)}L${p(2.3 + r() * 0.5, s * (0.4 + r() * 0.3))}L${p(3.9 + r() * 0.5, s * (0.5 + r() * 0.3))}Z`)
  }
  return parts.join('')
}

/** K 线图（fullPath 用，版面单位）：n 根蜡烛在 area 里整体往右上走。up / down 分两条路径（两种颜色），wick 是上下影线 */
export function candlesD(seed: number, n: number, area: [number, number, number, number]): { up: string; down: string; wick: string } {
  const r = rand(seed)
  const [x0, y0, x1, y1] = area
  const step = (x1 - x0) / n
  const bw = step * 0.55
  let level = y1 - (y1 - y0) * 0.15
  let up = ''
  let down = ''
  let wick = ''
  for (let i = 0; i < n; i += 1) {
    const x = x0 + i * step + step / 2
    const drift = ((y1 - y0) * 0.7) / n
    const rise = r() < 0.68
    const body = (y1 - y0) * (0.05 + r() * 0.12)
    const open = level
    const close = rise ? open - body : open + body * 0.7
    level = close - drift * (rise ? 0.4 : -0.1)
    const top = Math.max(y0, Math.min(open, close))
    const bottom = Math.min(y1, Math.max(open, close))
    const rect = `M${n2(x - bw / 2)} ${n2(top)}H${n2(x + bw / 2)}V${n2(bottom)}H${n2(x - bw / 2)}Z`
    if (rise) up += rect
    else down += rect
    wick += `M${n2(x)} ${n2(Math.max(y0, top - body * (0.3 + r() * 0.5)))}V${n2(Math.min(y1, bottom + body * (0.2 + r() * 0.5)))}`
  }
  return { up, down, wick }
}

/**
 * 一根藤蔓（线稿装饰，path 用的局部路径，视框 w × h）：顺着 points（局部坐标）画一笔，沿路两边长叶子（leafD 梭形）。
 * 给描边就是线稿，给填色就是剪影
 */
export function vineD(points: Array<[number, number]>, o: { leaves: number; len: number; seed?: number }): string {
  const r = rand(o.seed ?? 1)
  let d = `M${n2(points[0]?.[0] ?? 0)} ${n2(points[0]?.[1] ?? 0)}`
  for (let k = 1; k < points.length - 1; k += 1) {
    const [x, y] = points[k] as [number, number]
    const [nx, ny] = points[k + 1] as [number, number]
    d += `Q${n2(x)} ${n2(y)} ${n2((x + nx) / 2)} ${n2((y + ny) / 2)}`
  }
  const last = points[points.length - 1]
  if (last && points.length > 1) d += `L${n2(last[0])} ${n2(last[1])}`
  // 叶子长在折线的各段上（足够近似那条曲线）
  const segs: Array<[number, number, number, number]> = []
  for (let k = 1; k < points.length; k += 1) {
    const [ax, ay] = points[k - 1] as [number, number]
    const [bx, by] = points[k] as [number, number]
    segs.push([ax, ay, bx, by])
  }
  for (let i = 0; i < o.leaves; i += 1) {
    const t = (i + 0.5) / o.leaves
    const seg = segs[Math.min(segs.length - 1, Math.floor(t * segs.length))]
    if (!seg) continue
    const [ax, ay, bx, by] = seg
    const u = t * segs.length - Math.floor(t * segs.length)
    const px = ax + (bx - ax) * u
    const py = ay + (by - ay) * u
    const dir = (Math.atan2(by - ay, bx - ax) * 180) / Math.PI
    const side = i % 2 ? 1 : -1
    const len = o.len * (0.7 + r() * 0.5) * (1 - t * 0.3)
    d += leafD(px, py, len, len * 0.32, dir + side * (40 + r() * 25))
  }
  return d
}

/** 闪电（fullPath 用，版面单位）：从 (x, y) 朝 angle 度劈下去的一道折线，带几根分叉 */
export function boltD(seed: number, x: number, y: number, len: number, angle: number): string {
  const r = rand(seed)
  const a = (angle * Math.PI) / 180
  let cx = x
  let cy = y
  let d = `M${n2(cx)} ${n2(cy)}`
  const branches: string[] = []
  const steps = 9
  for (let k = 0; k < steps; k += 1) {
    const l = len / steps
    const off = (r() - 0.5) * 1.3
    cx += Math.cos(a + off) * l
    cy += Math.sin(a + off) * l
    d += `L${n2(cx)} ${n2(cy)}`
    if (r() < 0.35) {
      const ba = a + (r() < 0.5 ? 0.7 : -0.7)
      const bl = l * (1.2 + r() * 1.5)
      branches.push(`M${n2(cx)} ${n2(cy)}L${n2(cx + Math.cos(ba) * bl * 0.5 + (r() - 0.5))} ${n2(cy + Math.sin(ba) * bl * 0.5)}L${n2(cx + Math.cos(ba) * bl)} ${n2(cy + Math.sin(ba) * bl)}`)
    }
  }
  return d + branches.join('')
}

/** 电路板走线（fullPath 用，版面单位）：n 条横平竖直、拐 45° 的细线，线头一个小圆点 */
export function circuitD(seed: number, n: number, area: [number, number, number, number]): { lines: string; pads: string } {
  const r = rand(seed)
  const [x0, y0, x1, y1] = area
  let lines = ''
  let pads = ''
  for (let i = 0; i < n; i += 1) {
    let x = x0 + (x1 - x0) * r()
    let y = y0 + (y1 - y0) * r()
    lines += `M${n2(x)} ${n2(y)}`
    const segs = 2 + Math.floor(r() * 3)
    for (let k = 0; k < segs; k += 1) {
      const l = 3 + r() * 9
      if (k % 2 === 0) y += (r() < 0.5 ? -1 : 1) * l
      else {
        const dx = (r() < 0.5 ? -1 : 1) * l * 0.6
        x += dx
        y += Math.abs(dx) * (r() < 0.5 ? -1 : 1)
      }
      lines += `L${n2(x)} ${n2(y)}`
    }
    pads += `M${n2(x + 0.6)} ${n2(y)}A0.6 0.6 0 1 1 ${n2(x + 0.59)} ${n2(y)}Z`
  }
  return { lines, pads }
}

/** 3:4 版面的参考高（宽 100）：照 3:4 排的预设写 ref: NOTE，3:4 原样出、9:16 按锚点拉开 */
export const NOTE = 400 / 3

/**
 * 锚点 c 的反算：一个高 h（参考卡单位）的框要让中心落在版面上的 y（版面单位），它的 y 该写多少（锚点 c）。
 * 一圈围着某个固定大小的圆排开的小东西（镜子边的灯泡）用：先算圆心在版面上的位置，再按偏移反算回来
 */
export function yForC(b: Board, boardY: number, h = 0): number {
  if (b.s >= 1 && b.mid !== undefined) return boardY - b.mid - h / 2
  const k = b.s < 1 ? b.s : b.H / b.ref
  return boardY / k - h / 2
}

/**
 * 印刷网点（波普 / 漫画，fullPath 用，版面单位）：area 里错位排的一格格小圆点，
 * 离 focus 越近越大（最大 rMax），超过 reach 就没有了。网点数量按 reach 和 gap 控制，别铺太满（配方会很大）
 */
export function halftoneD(area: [number, number, number, number], gap: number, rMax: number, focus: [number, number], reach: number): string {
  const [x0, y0, x1, y1] = area
  const parts: string[] = []
  let row = 0
  for (let y = y0; y <= y1; y += gap * 0.87, row += 1) {
    for (let x = x0 + (row % 2 ? gap / 2 : 0); x <= x1; x += gap) {
      const d = Math.hypot(x - focus[0], y - focus[1])
      const r = rMax * (1 - d / reach)
      if (r < 0.08) continue
      parts.push(`M${n2(x + r)} ${n2(y)}A${n2(r)} ${n2(r)} 0 1 1 ${n2(x + r - 0.01)} ${n2(y)}Z`)
    }
  }
  return parts.join('')
}

/** 爆炸星（漫画的「砰」底板，path 用的局部路径，视框 2r1 × 2r1）：n 个尖角，内外半径 r0 / r1，尖角长短略有起伏 */
export function starburstD(n: number, r0: number, r1: number, seed = 1): string {
  const r = rand(seed)
  const pts: string[] = []
  for (let i = 0; i < n * 2; i += 1) {
    const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2
    const rad = i % 2 ? r0 * (0.9 + r() * 0.15) : r1 * (0.86 + r() * 0.14)
    pts.push(`${n2(r1 + Math.cos(a) * rad)} ${n2(r1 + Math.sin(a) * rad)}`)
  }
  return `M${pts.join('L')}Z`
}

/** 音频波形（fullPath 用，版面单位）：x0..x1 之间 n 根竖条，以 y 为中线上下对称，中间高两头低 */
export function waveBarsD(seed: number, n: number, x0: number, x1: number, y: number, hMax: number, w = 0.5): string {
  const r = rand(seed)
  const step = (x1 - x0) / Math.max(1, n - 1)
  const parts: string[] = []
  for (let i = 0; i < n; i += 1) {
    const t = i / Math.max(1, n - 1)
    const env = 0.25 + 0.75 * Math.sin(t * Math.PI)
    const h = Math.max(w, hMax * env * (0.25 + 0.75 * r()))
    const x = x0 + i * step - w / 2
    parts.push(`M${n2(x)} ${n2(y - h / 2)}h${n2(w)}v${n2(h)}h${n2(-w)}Z`)
  }
  return parts.join('')
}

/** 方格线（坐标纸、图表网格，fullPath 用，版面单位）：area 里横竖每 gap 一条 */
export function gridLinesD(area: [number, number, number, number], gap: number, only?: 'h' | 'v'): string {
  const [x0, y0, x1, y1] = area
  let d = ''
  if (only !== 'v') for (let y = y0; y <= y1 + 0.001; y += gap) d += `M${n2(x0)} ${n2(y)}H${n2(x1)}`
  if (only !== 'h') for (let x = x0; x <= x1 + 0.001; x += gap) d += `M${n2(x)} ${n2(y0)}V${n2(y1)}`
  return d
}

/** 沿一串点（折线）每隔 gap 放一个小圆点：虚线路线、针脚（fullPath 用，版面单位） */
export function dottedD(points: Array<[number, number]>, gap: number, r: number): string {
  const parts: string[] = []
  let carry = 0
  for (let k = 1; k < points.length; k += 1) {
    const [ax, ay] = points[k - 1] as [number, number]
    const [bx, by] = points[k] as [number, number]
    const len = Math.hypot(bx - ax, by - ay)
    for (let s = carry; s < len; s += gap) {
      const x = ax + ((bx - ax) * s) / len
      const y = ay + ((by - ay) * s) / len
      parts.push(`M${n2(x + r)} ${n2(y)}A${n2(r)} ${n2(r)} 0 1 1 ${n2(x + r - 0.01)} ${n2(y)}Z`)
      carry = s + gap - len
    }
  }
  return parts.join('')
}

/** 条形码（path 用的局部路径，视框 w × h）：一根根粗细不一的竖条 */
export function barcodeD(w: number, h: number, seed = 1): string {
  const r = rand(seed)
  let d = ''
  for (let x = 0; x < w;) {
    const bw = [0.25, 0.25, 0.5, 0.75][Math.floor(r() * 4)] ?? 0.25
    if (x + bw > w) break
    d += `M${n2(x)} 0h${n2(bw)}v${n2(h)}h${n2(-bw)}Z`
    x += bw + ([0.25, 0.5][Math.floor(r() * 2)] ?? 0.25)
  }
  return d
}

/**
 * 假装的正文排版（fullPath 用，版面单位）：从 (x, y) 起 rows 行灰线，长短不一，段尾短一截。
 * 只给占位插画里的字用（截图、书页上的字，换图时一起换掉）。封面上要让人改的字一律用 text() 写真字：
 * 画出来的「字」在模板填空里改不了，用户一换字整张就对不上了（报纸正文、手写便签都改成了真文字层）
 */
export function textLinesD(seed: number, x: number, y: number, w: number, rows: number, gap: number): string {
  const r = rand(seed)
  let d = ''
  for (let i = 0; i < rows; i += 1) {
    const end = (i + 1) % 5 === 0 ? 0.35 + r() * 0.3 : 0.88 + r() * 0.12
    d += `M${n2(x)} ${n2(y + i * gap)}H${n2(x + w * end)}`
  }
  return d
}

/**
 * 像素画（fullPath 用，版面单位）：rows 每行一个字符串，每个字符一格（'.' = 空），左上角 (x, y)、格子边长 cell。
 * 返回「字符 → 路径」：同一个字符的格子拼成一条路径，调用方按字符各给一个颜色
 */
export function pixelArt(rows: string[], x: number, y: number, cell: number): Record<string, string> {
  const out: Record<string, string> = {}
  rows.forEach((line, i) => {
    ;[...line].forEach((ch, j) => {
      if (ch === '.' || ch === ' ') return
      out[ch] = (out[ch] ?? '') + `M${n2(x + j * cell)} ${n2(y + i * cell)}h${n2(cell)}v${n2(cell)}h${n2(-cell)}Z`
    })
  })
  return out
}

/** 一道裂纹 / 金线（fullPath 用，版面单位）：顺着 points 走，每段再抖几下 */
export function crackD(points: Array<[number, number]>, seed: number, jitter = 2.2): string {
  const r = rand(seed)
  let d = `M${n2(points[0]?.[0] ?? 0)} ${n2(points[0]?.[1] ?? 0)}`
  for (let k = 1; k < points.length; k += 1) {
    const [ax, ay] = points[k - 1] as [number, number]
    const [bx, by] = points[k] as [number, number]
    for (let s = 1; s <= 3; s += 1) {
      const t = s / 3
      const j = s === 3 ? 0 : jitter
      d += `L${n2(ax + (bx - ax) * t + (r() - 0.5) * j)} ${n2(ay + (by - ay) * t + (r() - 0.5) * j)}`
    }
  }
  return d
}

/** 笔刷带的 SVG 路径（视框 w × h，单位） */
export function brushD(w: number, h: number, seed = 1): string {
  const f = (v: number): string => String(Math.round(v * 100) / 100)
  return brushStroke(w / 2, h / 2, seed)
    .map((poly) => `M${poly.map(([x, y]) => `${f(x + w / 2)} ${f(y + h / 2)}`).join('L')}Z`)
    .join('')
}

/** 一笔笔刷（装饰用；写字的笔刷底板用文字的 plate: 'brush'） */
export function brush(b: Board, o: BoxOpt & PaintOpt & { seed?: number }): CoverShapeLayer {
  const h = o.h ?? o.w * 0.2
  return path(b, brushD(o.w, h, o.seed ?? 1), { name: '笔刷', ...o, h, vb: [o.w, h] })
}

// ---------------------------------------------------------------------------
// 文字
// ---------------------------------------------------------------------------

export type TextOpt = Common & {
  x: number
  y: number
  a?: Anchor
  /** 字号（单位）。给了 fitW 时只是量不了宽（没有画布）时的后备 */
  size: number
  /** 按最宽那一行的宽（单位）反推字号：各字体的字面宽窄不一，照参考量出来的是宽 */
  fitW?: number
  font?: string
  weight?: number
  color: string
  color2?: string
  italic?: boolean
  pin?: 'left' | 'right'
  align?: 'left' | 'center' | 'right'
  /** 行高（倍） */
  lh?: number
  /** 字距（单位） */
  ls?: number
  stroke?: string
  sw?: number
  stroke2?: string
  sw2?: number
  shadow?: number
  shadowColor?: string
  sx?: number
  sy?: number
  bg?: string
  /** 底板边距（单位） */
  pad?: number
  /** 底板圆角（单位） */
  r?: number
  plate?: 'brush' | 'hex'
  skew?: number
  bgStroke?: string
  bgSw?: number
  seed?: number
  /** 弧形字：整行占的圆心角（度），正 = 拱起来 */
  arc?: number
}

/** 字号：给了 fitW 就按最宽那一行量出来（字距按单位算，不随字号变） */
function sizeOf(t: string, o: TextOpt): number {
  if (!o.fitW) return o.size
  const ls = o.ls ?? 0
  let best = Infinity
  for (const lineText of t.split('\n')) {
    const unit = textWidth(lineText, 1, o.font ?? 'sans', o.weight ?? 800, 0)
    if (unit <= 0) continue
    best = Math.min(best, (o.fitW - [...lineText].length * ls) / unit)
  }
  return Number.isFinite(best) && best > 0 ? Math.round(best * 100) / 100 : o.size
}

export function text(b: Board, t: string, o: TextOpt): CoverTextLayer {
  const size = sizeOf(t, o)
  // 没底板时文字框比字多出一圈边距（描边宽或字号的 8%）：钉边的 x 要让出这一圈，字的边才落在给的 x 上
  const outline = (o.stroke ? (o.sw ?? 0) : 0) + (o.stroke2 ? (o.sw2 ?? 0) : 0)
  const pad = o.bg ? 0 : Math.max(outline, size * 0.08)
  // 画布的字距在最后一个字后面也留一份：居中的字整体偏左半个字距、右对齐的字离右边一个字距，这里补回来
  const ls = o.ls ?? 0
  const x = o.pin === 'left' ? o.x - pad : o.pin === 'right' ? o.x + pad + ls : o.x + ls / 2
  return clean({
    key: '',
    kind: 'text' as const,
    text: t,
    x: round4(xAt(b, x) / 100),
    y: round4(yAt(b, o.y, o.a) / b.H),
    size: Math.round(px(b, size) * 10) / 10,
    color: o.color,
    color2: o.color2,
    font: o.font ?? 'sans',
    weight: o.weight ?? 800,
    italic: o.italic,
    align: o.align ?? (o.pin === 'left' ? 'left' : o.pin === 'right' ? 'right' : undefined),
    pin: o.pin,
    lineHeight: o.lh,
    letterSpacing: o.ls !== undefined ? px(b, o.ls) : undefined,
    stroke: o.stroke,
    strokeWidth: o.stroke ? px(b, o.sw ?? 0.4) : undefined,
    stroke2: o.stroke2,
    strokeWidth2: o.stroke2 ? px(b, o.sw2 ?? 0.4) : undefined,
    shadow: o.shadow !== undefined ? px(b, o.shadow) : undefined,
    shadowColor: o.shadowColor,
    shadowX: o.sx !== undefined ? px(b, o.sx) : undefined,
    shadowY: o.sy !== undefined ? px(b, o.sy) : undefined,
    bg: o.bg,
    bgPad: o.bg ? px(b, o.pad ?? 2) : undefined,
    bgRadius: o.bg && o.r !== undefined ? px(b, o.r) : undefined,
    bgShape: o.bg ? o.plate : undefined,
    bgSkew: o.bg ? o.skew : undefined,
    bgStroke: o.bg ? o.bgStroke : undefined,
    bgStrokeWidth: o.bg && o.bgStroke ? px(b, o.bgSw ?? 0.3) : undefined,
    bgSeed: o.bg && o.plate === 'brush' ? (o.seed ?? 1) : undefined,
    rotate: o.rot,
    arc: o.arc,
    ...commonOf({ name: '文字', ...o })
  })
}

/**
 * 钉左（pin left）的一行字，字的最右边在哪（参考卡单位）：字后面跟一个图标时用（胶囊里的小花、字条后的爱心）。
 * 有底板时算上底板的边距和两头多出去的那截
 */
export function textEnd(t: string, o: TextOpt): number {
  const size = sizeOf(t, o)
  const w = textWidth(t, size, o.font ?? 'sans', o.weight ?? 800, o.ls ?? 0)
  if (!o.bg) return o.x + w
  const pad = o.pad ?? 2
  const hh = (size * (o.lh ?? 1.2)) / 2 + pad
  const ex = o.plate === 'hex' ? hh * 0.6 : o.plate === 'brush' ? hh * 0.35 : o.skew ? Math.abs(Math.tan((o.skew * Math.PI) / 180) * hh) : 0
  return o.x + ex + pad + w
}

let measureCtx: CanvasRenderingContext2D | null = null

/**
 * 一段字在版面上有多宽（单位）：一行字分两种颜色时（两个文字图层），后一段接在前一段后面。
 * 字体没加载完量出来的是回退字体的宽 —— 调用方先等 fontsReady。
 */
export function textWidth(t: string, size: number, font = 'sans', weight = 800, ls = 0): number {
  measureCtx ??= document.createElement('canvas').getContext('2d')
  if (!measureCtx) return t.length * size
  measureCtx.font = fontString({ family: font, size: 1000, weight })
  const target = measureCtx as CanvasRenderingContext2D & { letterSpacing?: string }
  if ('letterSpacing' in target) target.letterSpacing = `${(ls / Math.max(1e-6, size)) * 1000}px`
  const width = measureCtx.measureText(t).width
  if ('letterSpacing' in target) target.letterSpacing = '0px'
  return (width / 1000) * size
}

// ---------------------------------------------------------------------------
// 图片
// ---------------------------------------------------------------------------

export type PhotoOpt = BoxOpt & {
  /** 圆角（单位）；circle = 正圆（框要是正方形） */
  r?: number
  circle?: boolean
  stroke?: string
  sw?: number
  shadow?: number
  fit?: 'cover' | 'contain'
  /** 取景中心（0..1）和放大 */
  fx?: number
  fy?: number
  zoom?: number
  flip?: boolean
  deco?: boolean
  /** 贴纸白边（颜色）和宽（单位）：抠图人像 / 物件的一圈白边 */
  edge?: string
  ew?: number
}

/** 图片格（换图格）：src 是占位插画（data URL），用户在「模板填空」里换成自己的图 */
export function photo(b: Board, src: string, o: PhotoOpt): CoverImageLayer {
  return clean({
    key: '',
    kind: 'image' as const,
    src,
    ...boxOf(b, o),
    rotate: o.rot,
    fit: o.fit ?? 'cover',
    focusX: o.fx,
    focusY: o.fy,
    zoom: o.zoom,
    radius: o.circle ? 9999 : o.r !== undefined ? px(b, o.r) : undefined,
    stroke: o.stroke,
    strokeWidth: o.stroke ? px(b, o.sw ?? 0.5) : undefined,
    shadow: o.shadow !== undefined ? px(b, o.shadow) : undefined,
    flipX: o.flip,
    deco: o.deco,
    edge: o.edge,
    edgeWidth: o.edge ? px(b, o.ew ?? 0.8) : undefined,
    ...commonOf({ name: '照片', ...o })
  })
}

/** 铺满整张的装饰图（纸纹、颗粒）：不算换图格、默认锁定 */
export function fullImage(src: string, o: Common = {}): CoverImageLayer {
  return clean({
    key: '',
    kind: 'image' as const,
    src,
    x: 0.5,
    y: 0.5,
    w: 1,
    h: 1,
    fit: 'stretch' as const,
    deco: true,
    ...commonOf({ name: '纹理', locked: true, ...o })
  })
}

/** 照片格的像素尺寸（占位插画按它出图，比例和格子一致）：w / h 是参考卡单位 */
export function photoPx(b: Board, w: number, h: number): [number, number] {
  return [Math.max(64, Math.round(px(b, w))), Math.max(64, Math.round(px(b, h)))]
}

/** 一个框在这块版面上实际的像素尺寸（上下按锚点拉伸过的）：占位插画按它出图，比例才和格子对得上 */
export function slotPx(b: Board, o: BoxOpt): [number, number] {
  const box = boxOf(b, o)
  const [W, H] = boardPx(b)
  return [Math.max(64, Math.round(box.w * W)), Math.max(64, Math.round(box.h * H))]
}

/** 满版照片占位图的像素尺寸（和版面同比例） */
export function boardPx(b: Board): [number, number] {
  return [Math.round((1080 * 100) / b.short), Math.round((1080 * b.H) / b.short)]
}

/**
 * 满版占位插画里放人 / 物件：参考卡上的 (x, y) 和高 h（单位）→ 插画的画面比例（art.ts 的 x / y / h）。
 * y 默认是脚底（底边）；k = y 对着人物自上而下的哪一处（0.4 ≈ 脸），大特写按脸对位置。
 * 3:4 跟着版面元素一起缩，9:16 照参考的大小（多出来的高度按锚点 a 分）
 */
export function spot(
  b: Board,
  x: number,
  y: number,
  h: number,
  o: { a?: Anchor; k?: number; grow?: boolean } = {}
): { x: number; y: number; h: number } {
  // grow：9:16 多出来的高度也分给人（人跟着画面一起拉高），不然人照参考的大小、上下空出一截
  const s = Math.min(1, b.s) * (o.grow && b.s >= 1 && b.mid === undefined ? b.H / b.ref : 1)
  const bottom = yAt(b, y, o.a ?? 'c') + (1 - (o.k ?? 1)) * h * s
  return { x: round4(xAt(b, x) / 100), y: round4(bottom / b.H), h: round4((h * s) / b.H) }
}

/** 一片叶子（梭形，局部坐标）：叶柄在 (x, y)，朝 deg 方向长 len、最宽处约 w */
export function leafD(x: number, y: number, len: number, w: number, deg: number): string {
  const a = (deg * Math.PI) / 180
  const dx = Math.cos(a)
  const dy = Math.sin(a)
  const mx = x + dx * len * 0.5
  const my = y + dy * len * 0.5
  const tx = x + dx * len
  const ty = y + dy * len
  return `M${n2(x)} ${n2(y)}Q${n2(mx - dy * w)} ${n2(my + dx * w)} ${n2(tx)} ${n2(ty)}Q${n2(mx + dy * w)} ${n2(my - dx * w)} ${n2(x)} ${n2(y)}Z`
}

// ---------------------------------------------------------------------------
// 程序自带的素材：贴纸包（pk-*）、动效（背景 bgd-* / 光效 lx-* / 装饰 dec-*），和视频里同一套
// ---------------------------------------------------------------------------

function defaultsOf(kind: 'sticker' | 'motion', id: string): MotionValues {
  const out: MotionValues = {}
  const def = kind === 'sticker' ? stickerAssetById(id) : motionAssetById(id)
  if (!def) return out
  const controls = kind === 'sticker' ? stickerControls(def as Parameters<typeof stickerControls>[0]) : motionControls(def as Parameters<typeof motionControls>[0])
  for (const spec of controls) out[spec.key] = spec.default
  return out
}

/**
 * 内置贴纸：中心 (cx, cy)，size = 缩放（参考卡单位：贴纸「大小 100%」时短边 30% 那一截在版面上有多长）。
 * 各张贴纸自带的默认大小不一样（贴纸包的一般是整张贴纸宽约 1.4 × size），照渲染结果调。
 * 位置存成「相对画面中心的偏移」（和拖进封面的贴纸一样，画布上照样拖、缩放、旋转，属性面板改颜色 / 文字）
 */
export function sticker(
  b: Board,
  id: string,
  o: Common & { cx: number; cy: number; size: number; a?: Anchor; params?: MotionValues; freeze?: number }
): CoverStickerLayer {
  const s = Math.min(1, b.s)
  return clean({
    key: '',
    kind: 'sticker' as const,
    id,
    params: {
      ...defaultsOf('sticker', id),
      ...o.params,
      x: round4(xAt(b, o.cx) / 100 - 0.5),
      y: round4(yAt(b, o.cy, o.a ?? 't') / b.H - 0.5),
      scale: round4((o.size * s) / (0.3 * b.short)),
      rotate: o.rot ?? 0
    },
    freeze: o.freeze,
    ...commonOf({ name: '贴纸', ...o })
  })
}

/** 内置动效铺满整张（背景 / 光效 / 装饰）：静帧时刻默认 0.5（入场做完、还没出场），默认锁定 */
export function motion(id: string, o: Common & { params?: MotionValues; freeze?: number } = {}): CoverMotionLayer {
  return clean({
    key: '',
    kind: 'motion' as const,
    id,
    params: { ...defaultsOf('motion', id), ...o.params, x: 0, y: 0, scale: 1 },
    freeze: o.freeze ?? 0.5,
    ...commonOf({ name: '动效', locked: true, ...o })
  })
}

/** 组一份配方。photo = 满版照片（当底图，模板填空里第一格「底图」） */
export function makeSpec(b: Board, o: { bg: string; photo?: string; layers: Array<CoverSpecLayer | CoverSpecLayer[] | null | false | undefined> }): CoverSpec {
  const layers: CoverSpecLayer[] = []
  for (const item of o.layers) {
    if (!item) continue
    if (Array.isArray(item)) layers.push(...item)
    else layers.push(item)
  }
  return clean({ aspect: b.aspect, bgColor: o.bg, bgSrc: o.photo, bgFit: 'cover' as const, layers })
}

/** 「▶ 100万+次观看」：播放键 + 一行字（x 是播放键的中心，字接在右边） */
export function playCount(
  b: Board,
  t: string,
  o: { x: number; y: number; size: number; a?: Anchor; color?: string }
): [CoverShapeLayer, CoverTextLayer] {
  const color = o.color ?? '#ffffff'
  return [
    icon(b, 'play', { name: '播放键', cx: o.x, cy: o.y, a: o.a, size: o.size, color, shadow: 0.8, shadowColor: 'rgba(0,0,0,0.5)' }),
    text(b, t, { name: '播放量', x: o.x + o.size * 0.8, y: o.y, a: o.a, pin: 'left', size: o.size * 0.92, weight: 800, color, shadow: 0.8, shadowColor: 'rgba(0,0,0,0.6)' })
  ]
}

/** 横排几项（图标格、标签）的中心 x：n 项均匀分布在 [x0, x1] 之间 */
export function spread(n: number, x0: number, x1: number): number[] {
  if (n <= 1) return [(x0 + x1) / 2]
  return Array.from({ length: n }, (_, i) => x0 + ((x1 - x0) * i) / (n - 1))
}

// ---------------------------------------------------------------------------
// 预设登记
// ---------------------------------------------------------------------------

/** 封面预设的风格分组（面板上的筛选） */
export type CoverPresetTag = 'vlog' | 'travel' | 'daily' | 'beauty' | 'dark' | 'warm' | 'fire' | 'lux' | 'know' | 'vs' | 'story' | 'zen' | 'note' | 'wide'

export const COVER_PRESET_TAGS: Array<{ id: CoverPresetTag; label: string }> = [
  { id: 'vlog', label: 'Vlog 拼贴' },
  // 按题材分的两组（其余是按风格分）：一款可以同时在题材组和风格组里
  { id: 'travel', label: '旅行出游' },
  { id: 'daily', label: '上班 · 日常' },
  { id: 'beauty', label: '美妆 · 穿搭' },
  { id: 'dark', label: '暗调情绪' },
  { id: 'warm', label: '温柔治愈' },
  { id: 'fire', label: '燃系励志' },
  { id: 'lux', label: '黑金高级' },
  { id: 'know', label: '知识干货' },
  { id: 'vs', label: '前后对比' },
  { id: 'story', label: '日落故事' },
  { id: 'zen', label: '极简复古' },
  /** 照 3:4 版面排的竖版（图文笔记的封面）：3:4 是原样，9:16 中间多出一截 */
  { id: 'note', label: '3:4 笔记' },
  /** 照 16:9 排的横版：16:9 是原样，4:3 / 3:4 / 9:16 上下多出来的地方铺底色 / 底图 */
  { id: 'wide', label: '横版 16:9' }
]

/** 宽 / 高 最接近哪种预设比例（按宽高比的对数距离比，横竖一视同仁；一样近时取竖的） */
export function nearestPresetRatio(width: number, height: number): CoverPresetRatio {
  const r = Math.log(Math.max(1, width) / Math.max(1, height))
  let best: CoverPresetRatio = '9:16'
  for (const item of COVER_PRESET_RATIOS) {
    if (Math.abs(Math.log(100 / BOARD_H[item]) - r) < Math.abs(Math.log(100 / BOARD_H[best]) - r) - 1e-9) best = item
  }
  return best
}

/** 这一款是照哪个比例排的（这个比例下就是原样，别的比例按 kit.ts 开头的版面规则换算） */
export function nativeRatio(def: Pick<CoverPresetDef, 'wide' | 'ref'>): CoverPresetRatio {
  if (def.wide) return '16:9'
  return Math.abs((def.ref ?? TALL) - NOTE) < 0.5 ? '3:4' : '9:16'
}

export type CoverPresetDef = {
  /** 预设 id（只用在界面和日志里：套用后就是一份普通的封面配方，不存这个 id） */
  id: string
  /** 卡片上的名字（一般就是主标题） */
  name: string
  /** 卡片第二行：风格 */
  style: string
  tags: CoverPresetTag[]
  /** 照横版 16:9 排的（不写就是竖版）。四种比例都能出，怎么换算见文件开头的版面说明 */
  wide?: boolean
  /** 参考卡的高（单位，宽 100），默认 150 */
  ref?: number
  build: (b: Board) => CoverSpec
}
