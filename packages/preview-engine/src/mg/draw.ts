/**
 * 绘制辅助：盒内渐变 paint、箭头、变宽描边、描边对齐、手绘描边（roughjs 模型，带种子）、
 * 口播关键词标注（下划线 / 圈出 / 方框 / 马克笔 / 删除线 / 打叉 / 括号 / 波浪线，带绘制进度）、多行圆角字幕底板。
 *
 * 为什么：口播视频里最常见的强调就是「给关键词画个圈、划条线、马克笔涂一下」。手绘感来自 roughjs 的
 * 抖动贝塞尔模型；这里按其数学重写并带种子（同一 seed 预览与导出逐像素一致），roughjs 的像素常量统一乘
 * unit = S/1080，720p / 1080p / 4K 下手绘感一样。
 *
 * 决策：
 * - 渐变定义在图层自己的盒子里（0..1 比例），随图层缩放 / 旋转；OKLab / 线性空间靠 color.ts densifyStops
 *   加密停靠点实现（Canvas 只会在 sRGB 里插值）。linear 角度按 CSS（0 = 向上、90 = 向右），conic / 焦点角度
 *   0 = 12 点、顺时针。椭圆径向渐变需要变换路径，这里退化为取较大半径（已知限制）。
 * - 手绘随机数用 roughjs 的 Park–Miller 序列：每次调用内新建、不跨帧（与 random.ts 的 stream(seed) 同类），
 *   弓形偏移同 roughjs 也随机化。标注每一笔用 seed + i，笔数变了前面几笔形状不变。
 * - 标注进度：N 笔依次画出 p_i = clamp(p·N − i)，奇数笔方向反转（像来回涂）；u 是线性时间进度，
 *   默认在这里套 easeOutCubic（已缓动过就传 ease:'linear'）。
 * - 不依赖 path.ts / shapes.ts（并行开发中）：扁平化、描路径写成私有小函数。
 * - 所有绘制都 save/restore，不泄漏 ctx 状态。
 *
 * 来源：99b-geometry §31–37；Lottie 渐变停靠点合并（12）、Konva 箭头 / 描边顺序（07）、Motion Canvas 箭头长度保护（05）、
 * roughjs / rough-notation（MIT，04b）、Remotion rounded-text-box（04b）、manim 变宽描边（06）。
 */

import type { Box, PathData, Pt, SubPath } from './types'
import { densifyStops, parseColor, sampleStops, toCss, type ColorSpace, type ColorStop } from './color'
import { clamp01, easeFn, smoothstep, type EaseFn, type EaseSpec } from './ease'

type Sink = CanvasRenderingContext2D | Path2D
type Fill = string | CanvasGradient | CanvasPattern

const TAU = Math.PI * 2
const rad = (deg: number): number => (deg * Math.PI) / 180
const num = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : d)
const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v)
const easeOutCubic: EaseFn = (p) => 1 - Math.pow(1 - p, 3)

// ── §31 渐变（盒子空间）────────────────────────────────────────────

export interface PaintSpec {
  type: 'linear' | 'radial' | 'conic'
  /** [{at,color}] | ['#f0f','#0ff'] | [[0,'#f0f'],[1,'#0ff']]；单色会复制成两端 */
  stops: Array<{ at: number; color: string }> | string[] | Array<[number, string]>
  /** 度。linear：CSS 约定 0 = 向上、90 = 向右（默认 180 = 向下）；conic：起始角 0 = 12 点、顺时针 */
  angle?: number
  /** linear 另一种写法：起止点（盒子比例） */
  from?: [number, number]
  to?: [number, number]
  /** radial / conic 中心（盒子比例，默认 [0.5,0.5]） */
  center?: [number, number]
  /** radial 半径 = max(w,h) 的比例（默认 0.5）；[rx,ry] 取较大者 */
  radius?: number | [number, number]
  /** radial 焦点偏移：length −0.99..0.99（半径比例），angle 度（0 = 上） */
  highlight?: { length?: number; angle?: number }
  /** 插值空间（默认 oklab） */
  space?: 'oklab' | 'linear' | 'srgb' | 'oklch'
  /** 透明度停靠点 [[pos, alpha]]，与颜色停靠点合并 */
  alphaStops?: Array<[number, number]>
  /** conic 放射条纹：rays 个扇区轮流用 stops 里的颜色（Remotion starburst），smoothness 0..1 边缘柔化 */
  rays?: number
  smoothness?: number
}

const SPACES = ['oklab', 'linear', 'srgb', 'oklch']

function normStops(stops: unknown): ColorStop[] {
  if (!Array.isArray(stops) || !stops.length) return []
  const n = stops.length
  const out: ColorStop[] = []
  stops.forEach((s, i) => {
    const def = n === 1 ? 0 : i / (n - 1)
    if (typeof s === 'string') out.push({ at: def, color: s })
    else if (Array.isArray(s) && s.length >= 2) out.push({ at: num(s[0], def), color: String(s[1]) })
    else if (s && typeof s === 'object') {
      const o = s as { at?: unknown; color?: unknown }
      out.push({ at: num(o.at, def), color: String(o.color ?? '#000') })
    }
  })
  out.forEach((s) => (s.at = clamp01(s.at)))
  out.sort((a, b) => a.at - b.at)
  if (out.length === 1) return [{ at: 0, color: out[0].color }, { at: 1, color: out[0].color }]
  return out
}

/** 合并透明度停靠点：位置取并集；颜色在纯 alpha 位置插值，alpha 在颜色位置线性插值（Lottie gf） */
function mergeAlpha(stops: ColorStop[], alpha: Array<[number, number]>, space: ColorSpace): ColorStop[] {
  const a = alpha
    .filter((s) => Array.isArray(s) && Number.isFinite(s[0]) && Number.isFinite(s[1]))
    .map((s) => [clamp01(s[0]), clamp01(s[1])] as [number, number])
    .sort((x, y) => x[0] - y[0])
  if (!a.length) return stops
  const alphaAt = (u: number): number => {
    if (u <= a[0][0]) return a[0][1]
    for (let i = 0; i < a.length - 1; i += 1) {
      if (u <= a[i + 1][0]) {
        const span = a[i + 1][0] - a[i][0]
        return span > 1e-9 ? a[i][1] + ((u - a[i][0]) / span) * (a[i + 1][1] - a[i][1]) : a[i + 1][1]
      }
    }
    return a[a.length - 1][1]
  }
  const pos = [...new Set([...stops.map((s) => s.at), ...a.map((s) => s[0])])].sort((x, y) => x - y)
  return pos.map((at) => {
    const c = parseColor(sampleStops(stops, at, space))
    return { at, color: c ? toCss({ ...c, a: c.a * alphaAt(at) }) : 'rgba(0,0,0,0)' }
  })
}

/** conic 放射条纹停靠点：扇区 i 用第 i mod n 个颜色，边缘 ±smoothness/2 个扇区宽度过渡 */
function rayStops(colors: string[], rays: number, smooth: number): ColorStop[] {
  const n = Math.max(1, Math.round(rays))
  const e = (clamp01(smooth) / 2) / n
  const out: ColorStop[] = []
  for (let i = 0; i < n; i += 1) {
    const c = colors[i % colors.length]
    out.push({ at: i / n + e, color: c }, { at: (i + 1) / n - e, color: c })
  }
  if (e > 0) {
    // 0/1 接缝处也要柔化：两端补上首尾色的中间色
    const seam = sampleStops([{ at: 0, color: colors[(n - 1) % colors.length] }, { at: 1, color: colors[0] }], 0.5, 'oklab')
    out.unshift({ at: 0, color: seam })
    out.push({ at: 1, color: seam })
  }
  return out
}

function createGradient(ctx: CanvasRenderingContext2D, spec: PaintSpec, box: Box): CanvasGradient | null {
  const { x, y, w, h } = box
  const c = Array.isArray(spec.center) ? spec.center : [0.5, 0.5]
  const cx = x + num(c[0], 0.5) * w
  const cy = y + num(c[1], 0.5) * h
  if (spec.type === 'radial') {
    const rr = Array.isArray(spec.radius) ? Math.max(num(spec.radius[0], 0.5), num(spec.radius[1], 0.5)) : num(spec.radius, 0.5)
    const r = Math.max(0.5, rr * Math.max(w, h))
    let fx = cx
    let fy = cy
    if (spec.highlight) {
      const L = clamp(num(spec.highlight.length, 0), -0.99, 0.99)
      const a = rad(num(spec.highlight.angle, 0))
      fx = cx + r * L * Math.sin(a)
      fy = cy - r * L * Math.cos(a)
    }
    return ctx.createRadialGradient(fx, fy, 0, cx, cy, r)
  }
  if (spec.type === 'conic' && typeof ctx.createConicGradient === 'function') {
    return ctx.createConicGradient(rad(num(spec.angle, 0)) - Math.PI / 2, cx, cy)
  }
  if (Array.isArray(spec.from) && Array.isArray(spec.to)) {
    return ctx.createLinearGradient(x + spec.from[0] * w, y + spec.from[1] * h, x + spec.to[0] * w, y + spec.to[1] * h)
  }
  // CSS 规则：渐变线过盒心，长度 |w·sinθ| + |h·cosθ|
  const th = rad(num(spec.angle, 180))
  const dx = Math.sin(th)
  const dy = -Math.cos(th)
  const L = Math.abs(w * Math.sin(th)) + Math.abs(h * Math.cos(th))
  const bx = x + w / 2
  const by = y + h / 2
  return ctx.createLinearGradient(bx - (dx * L) / 2, by - (dy * L) / 2, bx + (dx * L) / 2, by + (dy * L) / 2)
}

/**
 * 颜色或 paint 对象 → fillStyle / strokeStyle。box = 图层自身盒子（px，当前用户坐标）。每帧调用，不缓存 CanvasGradient。
 */
export function makePaint(ctx: CanvasRenderingContext2D, spec: PaintSpec | string, box: Box): string | CanvasGradient {
  if (typeof spec === 'string') return spec
  if (!spec || typeof spec !== 'object') return '#000000'
  const space = (SPACES.includes(String(spec.space)) ? spec.space : 'oklab') as ColorSpace
  let stops = normStops(spec.stops)
  if (!stops.length) return '#000000'
  if (spec.type === 'conic' && num(spec.rays, 0) > 0) {
    stops = rayStops(stops.map((s) => s.color), num(spec.rays, 0), num(spec.smoothness, 0))
  }
  if (Array.isArray(spec.alphaStops) && spec.alphaStops.length) stops = mergeAlpha(stops, spec.alphaStops, space)
  const dense = densifyStops(stops, space, 8)
  const g = createGradient(ctx, spec, box)
  const safe = (col: string): string => {
    const p = parseColor(col)
    return p ? toCss(p) : 'rgba(0,0,0,0)'
  }
  if (!g) return safe(dense[0].color)
  for (const s of dense) g.addColorStop(clamp01(s.at), safe(s.color))
  return g
}

/** 校验 paint 对象（中文提示，AI 可照着改）；字符串颜色也校验 */
export function paintIssues(spec: unknown): string[] {
  const out: string[] = []
  if (typeof spec === 'string') {
    if (!parseColor(spec)) out.push(`颜色「${spec}」认不出，用 #RRGGBB / rgb() / 颜色名`)
    return out
  }
  if (!spec || typeof spec !== 'object') return ['paint 要是颜色字符串或 {type, stops} 对象']
  const s = spec as Record<string, unknown>
  if (!['linear', 'radial', 'conic'].includes(String(s.type))) out.push(`paint.type 只能是 linear / radial / conic，收到「${String(s.type)}」`)
  if (!Array.isArray(s.stops) || s.stops.length < 1) out.push('paint.stops 至少要 1 个颜色，例：["#ff0080","#00d4ff"] 或 [[0,"#f0f"],[1,"#0ff"]]')
  else {
    normStops(s.stops).forEach((st, i) => {
      if (!parseColor(st.color)) out.push(`paint.stops[${i}] 的颜色「${st.color}」认不出`)
    })
  }
  if (s.angle !== undefined && !Number.isFinite(s.angle as number)) out.push('paint.angle 要是数字（度）')
  if (s.center !== undefined && !(Array.isArray(s.center) && s.center.length === 2 && s.center.every((v) => Number.isFinite(v)))) {
    out.push('paint.center 要是 [x, y]（盒子比例 0..1）')
  }
  if (s.radius !== undefined) {
    const r = Array.isArray(s.radius) ? s.radius : [s.radius]
    if (!r.every((v) => typeof v === 'number' && v > 0)) out.push('paint.radius 要是正数（max(w,h) 的比例，默认 0.5）')
  }
  if (s.space !== undefined && !SPACES.includes(String(s.space))) out.push(`paint.space 只能是 ${SPACES.join(' / ')}`)
  return out
}

// ── §34 箭头 ─────────────────────────────────────────────────────────

export type ArrowStyle = 'triangle' | 'open' | 'bar' | 'dot' | 'diamond'

/** 箭头默认尺寸 max(0.022·S, 3·描边宽)，并受可见长度保护 min(visibleLen/2, ·)（px） */
export function arrowSize(S: number, strokeWidth: number, visibleLen = Infinity): number {
  return Math.max(0, Math.min(visibleLen / 2, Math.max(0.022 * S, 3 * strokeWidth)))
}

/**
 * 在 tip 处画箭头。angle = 箭头指向（canvas 弧度，atan2(dy,dx)，取裁剪后末端的弦方向）。size = 箭头长 a（px）。
 * triangle：底边 = tip − fwd·a ± nrm·a·ratio（ratio 1 → 90° 顶角），用描边颜色填充；open = 折线；箭头从不虚线。
 */
export function drawArrowHead(
  ctx: CanvasRenderingContext2D,
  tip: Pt,
  angle: number,
  size: number,
  o: { style?: ArrowStyle | string; color?: Fill; lineWidth?: number; ratio?: number } = {}
): void {
  if (!(size > 0.01) || !Number.isFinite(angle)) return
  const fx = Math.cos(angle)
  const fy = Math.sin(angle)
  const nx = -fy
  const ny = fx
  const a = size
  const hw = a * num(o.ratio, 1)
  const style = o.style ?? 'triangle'
  ctx.save()
  ctx.setLineDash([])
  const color = o.color ?? ctx.strokeStyle
  ctx.fillStyle = color
  ctx.strokeStyle = color
  ctx.lineWidth = num(o.lineWidth, Math.max(1, a / 5))
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.beginPath()
  const bx = tip.x - fx * a
  const by = tip.y - fy * a
  if (style === 'open') {
    ctx.moveTo(bx + nx * hw, by + ny * hw)
    ctx.lineTo(tip.x, tip.y)
    ctx.lineTo(bx - nx * hw, by - ny * hw)
    ctx.stroke()
  } else if (style === 'bar') {
    ctx.moveTo(tip.x + nx * hw * 0.6, tip.y + ny * hw * 0.6)
    ctx.lineTo(tip.x - nx * hw * 0.6, tip.y - ny * hw * 0.6)
    ctx.stroke()
  } else if (style === 'dot') {
    ctx.arc(tip.x, tip.y, a * 0.45, 0, TAU)
    ctx.fill()
  } else if (style === 'diamond') {
    const mx = tip.x - fx * a * 0.5
    const my = tip.y - fy * a * 0.5
    ctx.moveTo(tip.x, tip.y)
    ctx.lineTo(mx + nx * hw * 0.5, my + ny * hw * 0.5)
    ctx.lineTo(bx, by)
    ctx.lineTo(mx - nx * hw * 0.5, my - ny * hw * 0.5)
    ctx.closePath()
    ctx.fill()
  } else {
    ctx.moveTo(tip.x, tip.y)
    ctx.lineTo(bx + nx * hw, by + ny * hw)
    ctx.lineTo(bx - nx * hw, by - ny * hw)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
}

// ── §33 变宽 / 渐细描边 ───────────────────────────────────────────────

/** 两端渐细的宽度曲线：width = ease(min(1, u/start, (1−u)/end))（start/end 为长度比例） */
export function taperProfile(start = 0.15, end = 0.15, ease: EaseFn = smoothstep): (u: number) => number {
  return (u) => {
    let m = 1
    if (start > 0) m = Math.min(m, u / start)
    if (end > 0) m = Math.min(m, (1 - u) / end)
    return ease(clamp01(m))
  }
}

/** 预设宽度曲线：pen 两端尖、brush 起笔尖收笔拖长、marker 等宽 */
export const TAPER_PRESETS: Record<string, { label: string; doc: string; profile: (u: number) => number }> = {
  pen: { label: '钢笔', doc: 'Both ends taper (15 %).', profile: taperProfile(0.15, 0.15) },
  brush: { label: '毛笔', doc: 'Sharp start, long tail taper (5 % / 40 %).', profile: taperProfile(0.05, 0.4) },
  marker: { label: '马克笔', doc: 'Constant width.', profile: () => 1 }
}

/**
 * 变宽描边：沿折线做一条填充带（左侧正向 + 右侧反向 = 一个多边形，自交处不会双重透明），两端圆头。
 * pts = px 折线（足够密，2–4 px 一个点最佳）；width = 最大宽度 px；profile(u) = 宽度倍数（u = 弧长比例）。
 */
export function strokeTapered(
  ctx: CanvasRenderingContext2D,
  pts: Pt[],
  width: number,
  profile: (u: number) => number = taperProfile(),
  color?: Fill
): void {
  const n = pts.length
  if (n < 2 || !(width > 0)) return
  const s = new Float64Array(n)
  for (let i = 1; i < n; i += 1) s[i] = s[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
  const L = s[n - 1]
  if (L < 1e-6) return
  const left: Pt[] = []
  const right: Pt[] = []
  const hws: number[] = []
  for (let i = 0; i < n; i += 1) {
    const a = pts[Math.max(0, i - 1)]
    const b = pts[Math.min(n - 1, i + 1)]
    let tx = b.x - a.x
    let ty = b.y - a.y
    const tl = Math.hypot(tx, ty) || 1
    tx /= tl
    ty /= tl
    let miter = 1
    if (i > 0 && i < n - 1) {
      const dx = pts[i].x - pts[i - 1].x
      const dy = pts[i].y - pts[i - 1].y
      const dl = Math.hypot(dx, dy) || 1
      miter = 1 / Math.max(0.5, (tx * dx + ty * dy) / dl)
    }
    const hw = 0.5 * width * Math.max(0, num(profile(s[i] / L), 1))
    hws.push(hw)
    left.push({ x: pts[i].x - ty * hw * miter, y: pts[i].y + tx * hw * miter })
    right.push({ x: pts[i].x + ty * hw * miter, y: pts[i].y - tx * hw * miter })
  }
  ctx.save()
  ctx.fillStyle = color ?? ctx.strokeStyle
  ctx.beginPath()
  ctx.moveTo(left[0].x, left[0].y)
  for (let i = 1; i < n; i += 1) ctx.lineTo(left[i].x, left[i].y)
  let area = 0
  const poly = [...left, ...right.slice().reverse()]
  for (let i = n - 1; i >= 0; i -= 1) ctx.lineTo(right[i].x, right[i].y)
  ctx.closePath()
  for (let i = 0; i < poly.length; i += 1) {
    const p = poly[i]
    const q = poly[(i + 1) % poly.length]
    area += p.x * q.y - q.x * p.y
  }
  // 圆头与带子同向绕行，nonzero 下是并集
  const ccw = area < 0
  for (const i of [0, n - 1]) {
    if (hws[i] > 0.3) {
      ctx.moveTo(pts[i].x + hws[i], pts[i].y)
      ctx.arc(pts[i].x, pts[i].y, hws[i], 0, ccw ? -TAU : TAU, ccw)
    }
  }
  ctx.fill('nonzero')
  ctx.restore()
}

// ── §32 描边对齐 ─────────────────────────────────────────────────────

/**
 * 描边对齐（闭合路径）：inside = 裁剪到路径内描 2w；outside = 裁剪到路径外（大矩形 + 路径 evenodd）描 2w；center = 普通描边。
 * 不需要离屏面。path 在当前用户坐标。
 */
export function strokeAligned(
  ctx: CanvasRenderingContext2D,
  path: Path2D,
  o: { align?: 'center' | 'inside' | 'outside'; width: number; color?: Fill; join?: CanvasLineJoin }
): void {
  if (!(o.width > 0)) return
  ctx.save()
  ctx.strokeStyle = o.color ?? ctx.strokeStyle
  ctx.lineJoin = o.join ?? 'round'
  const align = o.align ?? 'center'
  if (align === 'inside') {
    ctx.clip(path)
    ctx.lineWidth = 2 * o.width
  } else if (align === 'outside') {
    const outer = new Path2D()
    outer.rect(-1e6, -1e6, 2e6, 2e6)
    outer.addPath(path)
    ctx.clip(outer, 'evenodd')
    ctx.lineWidth = 2 * o.width
  } else ctx.lineWidth = o.width
  ctx.stroke(path)
  ctx.restore()
}

// ── 私有：PathData 扁平化 / 描路径 ─────────────────────────────────────

function cubicAt(p0: Pt, c1: Pt, c2: Pt, p1: Pt, t: number): Pt {
  const m = 1 - t
  const a = m * m * m
  const b = 3 * m * m * t
  const c = 3 * m * t * t
  const d = t * t * t
  return { x: a * p0.x + b * c1.x + c * c2.x + d * p1.x, y: a * p0.y + b * c1.y + c * c2.y + d * p1.y }
}

/** 子路径 → 折线（三次段按控制多边形长度自适应细分，step px 一个点） */
function flattenSub(sub: SubPath, step = 4): Pt[] {
  const out: Pt[] = []
  for (const seg of sub.segs) {
    if (!out.length) out.push({ x: seg.p0.x, y: seg.p0.y })
    if (seg.k === 'L') out.push({ x: seg.p1.x, y: seg.p1.y })
    else {
      const len = Math.hypot(seg.c1.x - seg.p0.x, seg.c1.y - seg.p0.y) + Math.hypot(seg.c2.x - seg.c1.x, seg.c2.y - seg.c1.y) +
        Math.hypot(seg.p1.x - seg.c2.x, seg.p1.y - seg.c2.y)
      const n = clamp(Math.ceil(len / step), 2, 96)
      for (let i = 1; i <= n; i += 1) out.push(cubicAt(seg.p0, seg.c1, seg.c2, seg.p1, i / n))
    }
  }
  if (sub.closed && out.length > 1) {
    const a = out[0]
    const b = out[out.length - 1]
    if (Math.hypot(a.x - b.x, a.y - b.y) > 1e-6) out.push({ x: a.x, y: a.y })
  }
  return out
}

function tracePathData(t: Sink, path: PathData): void {
  for (const sub of path.subs) {
    if (!sub.segs.length) continue
    t.moveTo(sub.segs[0].p0.x, sub.segs[0].p0.y)
    for (const s of sub.segs) {
      if (s.k === 'L') t.lineTo(s.p1.x, s.p1.y)
      else t.bezierCurveTo(s.c1.x, s.c1.y, s.c2.x, s.c2.y, s.p1.x, s.p1.y)
    }
    if (sub.closed) t.closePath()
  }
}

function pathBox(path: PathData): Box {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const sub of path.subs) {
    for (const p of flattenSub(sub, 16)) {
      x0 = Math.min(x0, p.x)
      y0 = Math.min(y0, p.y)
      x1 = Math.max(x1, p.x)
      y1 = Math.max(y1, p.y)
    }
  }
  return Number.isFinite(x0) ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : { x: 0, y: 0, w: 0, h: 0 }
}

/** 按弧长比例 frac 画出一组折线的前缀（一次 stroke，自交不双重透明） */
function strokePrefix(ctx: CanvasRenderingContext2D, strokes: Pt[][], frac: number): void {
  let total = 0
  const lens = strokes.map((pts) => {
    let l = 0
    for (let i = 1; i < pts.length; i += 1) l += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
    total += l
    return l
  })
  let budget = total * clamp01(frac)
  if (budget <= 1e-6) return
  ctx.beginPath()
  for (let k = 0; k < strokes.length && budget > 1e-6; k += 1) {
    const pts = strokes[k]
    if (pts.length < 2) continue
    ctx.moveTo(pts[0].x, pts[0].y)
    if (lens[k] <= budget) {
      for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y)
      budget -= lens[k]
      continue
    }
    for (let i = 1; i < pts.length; i += 1) {
      const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
      if (d >= budget) {
        const u = d > 1e-9 ? budget / d : 1
        ctx.lineTo(pts[i - 1].x + (pts[i].x - pts[i - 1].x) * u, pts[i - 1].y + (pts[i].y - pts[i - 1].y) * u)
        budget = 0
        break
      }
      ctx.lineTo(pts[i].x, pts[i].y)
      budget -= d
    }
  }
  ctx.stroke()
}

// ── §35 手绘（roughjs 模型）──────────────────────────────────────────

export interface RoughOptions {
  /** 粗糙度（默认 1.5；0 = 规整） */
  roughness?: number
  /** 弓形弯曲（默认 1） */
  bowing?: number
  /** 种子（默认 1） */
  seed?: number
  /** 尺度 = S/1080：roughjs 的像素常量都乘它（默认 1） */
  unit?: number
  /** 最大抖动偏移（设计像素，默认 5） */
  maxOffset?: number
  curveFitting?: number
  curveTightness?: number
  curveStepCount?: number
  /** 画两遍（roughjs 默认 true）；标注类只画一遍 */
  multiStroke?: boolean
}

interface RoughCfg {
  roughness: number
  bowing: number
  maxOffset: number
  fit: number
  tight: number
  steps: number
  k: number
  multi: boolean
}

function roughCfg(o: RoughOptions = {}): RoughCfg {
  return {
    roughness: Math.max(0, num(o.roughness, 1.5)),
    bowing: num(o.bowing, 1),
    maxOffset: Math.max(0, num(o.maxOffset, 5)),
    fit: clamp01(num(o.curveFitting, 0.95)),
    tight: num(o.curveTightness, 0),
    steps: Math.max(3, num(o.curveStepCount, 9)),
    k: num(o.unit, 1) > 0 ? num(o.unit, 1) : 1,
    multi: o.multiStroke !== false
  }
}

/** roughjs 的 Park–Miller 序列：seed = imul(48271, seed)；rnd = (seed & 0x7fffffff)/2^31（每次调用内新建，不跨帧） */
function parkMiller(seed: number): () => number {
  let s = Math.round(num(seed, 1)) | 0 || 1
  return () => {
    s = Math.imul(48271, s)
    return ((2 ** 31 - 1) & s) / 2 ** 31
  }
}

type Rnd = () => number
type P2 = [number, number]

/** roughjs _offsetOpt：roughness·gain·(rnd·2x − x) */
const jit = (c: RoughCfg, rnd: Rnd, x: number, gain = 1): number => c.roughness * gain * (rnd() * 2 * x - x)

function cubicSub(p0: P2, c1: P2, c2: P2, p1: P2, k: number): SubPath {
  const P = (p: P2): Pt => ({ x: p[0] * k, y: p[1] * k })
  return { segs: [{ k: 'C', p0: P(p0), c1: P(c1), c2: P(c2), p1: P(p1) }], closed: false }
}

/** 一笔 roughjs 直线（设计像素 → ×k 输出）；overlay = 第二遍（半偏移） */
function roughLineSub(a: Pt, b: Pt, c: RoughCfg, rnd: Rnd, overlay: boolean): SubPath {
  const k = c.k
  const x1 = a.x / k
  const y1 = a.y / k
  const x2 = b.x / k
  const y2 = b.y / k
  const lenSq = (x1 - x2) ** 2 + (y1 - y2) ** 2
  const len = Math.sqrt(lenSq)
  const gain = len < 200 ? 1 : len > 500 ? 0.4 : -0.0016668 * len + 1.233334
  let off = c.maxOffset
  if (off * off * 100 > lenSq) off = len / 10
  const half = off / 2
  const diverge = 0.2 + rnd() * 0.2
  const bx = jit(c, rnd, (c.bowing * c.maxOffset * (y2 - y1)) / 200, gain)
  const by = jit(c, rnd, (c.bowing * c.maxOffset * (x1 - x2)) / 200, gain)
  const o = overlay ? half : off
  const J = (): number => jit(c, rnd, o, gain)
  const p0: P2 = [x1 + J(), y1 + J()]
  const c1: P2 = [bx + x1 + (x2 - x1) * diverge + J(), by + y1 + (y2 - y1) * diverge + J()]
  const c2: P2 = [bx + x1 + 2 * (x2 - x1) * diverge + J(), by + y1 + 2 * (y2 - y1) * diverge + J()]
  const p1: P2 = [x2 + J(), y2 + J()]
  return cubicSub(p0, c1, c2, p1, k)
}

function roughLinePasses(a: Pt, b: Pt, c: RoughCfg, rnd: Rnd): SubPath[] {
  const out = [roughLineSub(a, b, c, rnd, false)]
  if (c.multi) out.push(roughLineSub(a, b, c, rnd, true))
  return out
}

function roughPolylineSubs(pts: Pt[], closed: boolean, c: RoughCfg, rnd: Rnd): SubPath[] {
  const out: SubPath[] = []
  for (let i = 0; i < pts.length - 1; i += 1) out.push(...roughLinePasses(pts[i], pts[i + 1], c, rnd))
  if (closed && pts.length > 2) out.push(...roughLinePasses(pts[pts.length - 1], pts[0], c, rnd))
  return out
}

/** roughjs _curve：点列 → 基数样条 → 三次段（s = 1 − curveTightness），一个子路径 */
function curveThrough(ps: P2[], c: RoughCfg): SubPath {
  const k = c.k
  const s = 1 - c.tight
  const segs: SubPath['segs'] = []
  const P = (p: P2): Pt => ({ x: p[0] * k, y: p[1] * k })
  for (let i = 1; i + 2 < ps.length; i += 1) {
    const b1: P2 = [ps[i][0] + (s * ps[i + 1][0] - s * ps[i - 1][0]) / 6, ps[i][1] + (s * ps[i + 1][1] - s * ps[i - 1][1]) / 6]
    const b2: P2 = [ps[i + 1][0] + (s * ps[i][0] - s * ps[i + 2][0]) / 6, ps[i + 1][1] + (s * ps[i][1] - s * ps[i + 2][1]) / 6]
    segs.push({ k: 'C', p0: P(ps[i]), c1: P(b1), c2: P(b2), p1: P(ps[i + 1]) })
  }
  return { segs, closed: false }
}

/** roughjs 椭圆：cx,cy 中心，w,h 直径（px）；第一遍带重叠，multi 时第二遍偏移 1.5 */
function roughEllipseSubs(cx: number, cy: number, w: number, h: number, c: RoughCfg, rnd: Rnd): SubPath[] {
  const k = c.k
  const X = cx / k
  const Y = cy / k
  const W = w / k
  const H = h / k
  const psq = Math.sqrt(TAU * Math.sqrt(((W / 2) ** 2 + (H / 2) ** 2) / 2))
  const stepCount = Math.ceil(Math.max(c.steps, (c.steps / Math.sqrt(200)) * psq))
  const inc = TAU / stepCount
  let rx = Math.abs(W / 2)
  let ry = Math.abs(H / 2)
  const fitR = 1 - c.fit
  rx += jit(c, rnd, rx * fitR)
  ry += jit(c, rnd, ry * fitR)
  const offsetOf = (a: number, b: number): number => c.roughness * (rnd() * (b - a) + a)
  const points = (offset: number, overlap: number): P2[] => {
    const all: P2[] = []
    if (c.roughness === 0) {
      for (let a = -inc; a <= TAU + inc + 1e-9; a += inc / 4) all.push([X + rx * Math.cos(a - Math.PI / 2), Y + ry * Math.sin(a - Math.PI / 2)])
      return all
    }
    const radOffset = jit(c, rnd, 0.5) - Math.PI / 2
    const J = (): number => jit(c, rnd, offset)
    all.push([J() + X + 0.9 * rx * Math.cos(radOffset - inc), J() + Y + 0.9 * ry * Math.sin(radOffset - inc)])
    const end = TAU + radOffset - 0.01
    for (let a = radOffset; a < end; a += inc) all.push([J() + X + rx * Math.cos(a), J() + Y + ry * Math.sin(a)])
    all.push([J() + X + rx * Math.cos(radOffset + TAU + overlap * 0.5), J() + Y + ry * Math.sin(radOffset + TAU + overlap * 0.5)])
    all.push([J() + X + 0.98 * rx * Math.cos(radOffset + overlap), J() + Y + 0.98 * ry * Math.sin(radOffset + overlap)])
    all.push([J() + X + 0.9 * rx * Math.cos(radOffset + overlap * 0.5), J() + Y + 0.9 * ry * Math.sin(radOffset + overlap * 0.5)])
    return all
  }
  const out = [curveThrough(points(1, inc * offsetOf(0.1, offsetOf(0.4, 1))), c)]
  if (c.multi && c.roughness !== 0) out.push(curveThrough(points(1.5, 0), c))
  return out
}

/** roughjs curve：任意曲线点列（px）抖动后样条化；multi 时第二遍 */
function roughCurveSubs(pts: Pt[], closed: boolean, c: RoughCfg, rnd: Rnd): SubPath[] {
  const k = c.k
  const base: P2[] = pts.map((p) => [p.x / k, p.y / k])
  if (closed && base.length > 2) base.push([base[0][0], base[0][1]])
  const withOffset = (offset: number): SubPath => {
    const ps: P2[] = []
    const J = (): number => jit(c, rnd, offset)
    ps.push([base[0][0] + J(), base[0][1] + J()])
    ps.push([base[0][0] + J(), base[0][1] + J()])
    for (let i = 1; i < base.length; i += 1) {
      ps.push([base[i][0] + J(), base[i][1] + J()])
      if (i === base.length - 1) ps.push([base[i][0] + J(), base[i][1] + J()])
    }
    return curveThrough(ps, c)
  }
  const out = [withOffset(1 + c.roughness * 0.2)]
  if (c.multi) out.push(withOffset(1.5 * (1 + c.roughness * 0.22)))
  return out
}

/** 曲线子路径按 ~30 设计像素取点（roughjs 对曲线逐点抖动，点太密会糊） */
function resampleForRough(sub: SubPath, k: number): Pt[] {
  const flat = flattenSub(sub, 3 * k)
  let L = 0
  for (let i = 1; i < flat.length; i += 1) L += Math.hypot(flat[i].x - flat[i - 1].x, flat[i].y - flat[i - 1].y)
  const n = clamp(Math.round(L / (30 * k)), 3, 64)
  const out: Pt[] = [flat[0]]
  let acc = 0
  let next = L / n
  for (let i = 1; i < flat.length; i += 1) {
    const d = Math.hypot(flat[i].x - flat[i - 1].x, flat[i].y - flat[i - 1].y)
    while (acc + d >= next && out.length < n) {
      const u = d > 1e-9 ? (next - acc) / d : 0
      out.push({ x: flat[i - 1].x + (flat[i].x - flat[i - 1].x) * u, y: flat[i - 1].y + (flat[i].y - flat[i - 1].y) * u })
      next += L / n
    }
    acc += d
  }
  const last = flat[flat.length - 1]
  if (!sub.closed) out.push(last)
  return out
}

/**
 * 把任意 PathData 变成手绘版（cubic PathData，每笔一个子路径，所以 trim / drawSchedule 可直接用）：
 * 纯直线子路径按边逐条 rough line（保留拐角）；含曲线的子路径按点抖动再样条化。
 */
export function roughPaths(path: PathData, o: RoughOptions = {}): PathData {
  const c = roughCfg(o)
  const rnd = parkMiller(num(o.seed, 1))
  const subs: SubPath[] = []
  for (const sub of path.subs) {
    if (!sub.segs.length) continue
    if (sub.segs.every((s) => s.k === 'L')) {
      const pts = [sub.segs[0].p0, ...sub.segs.map((s) => s.p1)]
      const closed = sub.closed || (pts.length > 2 && Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].y - pts[pts.length - 1].y) < 1e-6)
      if (closed && pts.length > 2 && Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].y - pts[pts.length - 1].y) < 1e-6) pts.pop()
      subs.push(...roughPolylineSubs(pts, closed, c, rnd))
    } else subs.push(...roughCurveSubs(resampleForRough(sub, c.k), sub.closed, c, rnd))
  }
  return { subs }
}

/** 手绘填充样式 */
export type RoughFill = 'hachure' | 'solid' | 'zigzag' | 'cross-hatch' | 'dots'

function hachureLines(b: Box, angleDeg: number, gap: number): Array<[Pt, Pt]> {
  const cx = b.x + b.w / 2
  const cy = b.y + b.h / 2
  const D = Math.hypot(b.w, b.h) / 2 + gap
  const th = rad(angleDeg)
  const tx = Math.cos(th)
  const ty = Math.sin(th)
  const out: Array<[Pt, Pt]> = []
  for (let d = -D; d <= D; d += gap) {
    const px = cx - ty * d
    const py = cy + tx * d
    out.push([{ x: px - tx * D, y: py - ty * D }, { x: px + tx * D, y: py + ty * D }])
  }
  return out
}

/**
 * 手绘描边 + 填充（hachure 斜线 / solid / zigzag / cross-hatch / dots）。path = px；填充线裁剪在原路径内。
 * strokeWidth 默认 3·unit；hachure 间距 = 4·描边宽（roughjs），角度 −41°。
 */
export function drawRough(
  ctx: CanvasRenderingContext2D,
  path: PathData,
  o: {
    stroke?: Fill
    strokeWidth?: number
    fill?: Fill
    fillStyle?: RoughFill
    fillWeight?: number
    hachureGap?: number
    hachureAngle?: number
    roughness?: number
    bowing?: number
    seed?: number
    unit?: number
  }
): void {
  const unit = num(o.unit, 1) > 0 ? num(o.unit, 1) : 1
  const sw = num(o.strokeWidth, 3 * unit)
  const seed = num(o.seed, 1)
  ctx.save()
  ctx.setLineDash([])
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  if (o.fill) {
    const style = o.fillStyle ?? 'hachure'
    const clipPath = new Path2D()
    tracePathData(clipPath, path)
    if (style === 'solid') {
      ctx.fillStyle = o.fill
      ctx.fill(clipPath, path.fillRule ?? 'nonzero')
    } else {
      ctx.save()
      ctx.clip(clipPath, path.fillRule ?? 'nonzero')
      const b = pathBox(path)
      const fw = num(o.fillWeight, sw / 2)
      const gap = Math.max(2 * unit, num(o.hachureGap, 4 * sw))
      const ang = num(o.hachureAngle, -41)
      const cfg = roughCfg({ roughness: num(o.roughness, 1.5) * 0.8, bowing: o.bowing, unit, multiStroke: false })
      const rnd = parkMiller(seed + 7919)
      ctx.strokeStyle = o.fill
      ctx.fillStyle = o.fill
      ctx.lineWidth = fw
      if (style === 'dots') {
        ctx.beginPath()
        const r = Math.max(0.5, fw)
        for (let y = b.y + gap / 2; y < b.y + b.h; y += gap) {
          for (let x = b.x + gap / 2; x < b.x + b.w; x += gap) {
            const jx = (rnd() - 0.5) * gap * 0.3
            const jy = (rnd() - 0.5) * gap * 0.3
            ctx.moveTo(x + jx + r, y + jy)
            ctx.arc(x + jx, y + jy, r, 0, TAU)
          }
        }
        ctx.fill()
      } else {
        const sets = style === 'cross-hatch' ? [ang, ang + 90] : [ang]
        for (const a of sets) {
          const lines = hachureLines(b, a, gap)
          const subs: SubPath[] = []
          if (style === 'zigzag') {
            const pts: Pt[] = []
            lines.forEach(([p, q], i) => pts.push(...(i % 2 ? [q, p] : [p, q])))
            subs.push(...roughPolylineSubs(pts, false, cfg, rnd))
          } else for (const [p, q] of lines) subs.push(roughLineSub(p, q, cfg, rnd, false))
          ctx.beginPath()
          tracePathData(ctx, { subs })
          ctx.stroke()
        }
      }
      ctx.restore()
    }
  }
  if (o.stroke !== undefined && o.stroke !== 'none') {
    ctx.strokeStyle = o.stroke
    ctx.lineWidth = sw
    ctx.beginPath()
    tracePathData(ctx, roughPaths(path, { roughness: o.roughness, bowing: o.bowing, seed, unit }))
    ctx.stroke()
  }
  ctx.restore()
}

// ── §36 标注（口播关键词强调）─────────────────────────────────────────

export interface AnnotationKind {
  label: string
  doc: string
  /** below = 画在文字下面（马克笔），above = 盖在文字上 */
  z: 'below' | 'above'
  /** 默认描边宽（短边 S 的比例）；highlight 为 0 = 取框高 */
  strokeWidth: number
  /** 默认笔数 */
  iterations: number
}

export const ANNOTATION_KINDS: Record<string, AnnotationKind> = {
  underline: { label: '下划线', doc: 'Hand-drawn underline below the word (2 back-and-forth strokes). Default for key claims.', z: 'above', strokeWidth: 0.0185, iterations: 2 },
  strike: { label: '删除线', doc: 'Rough line through the middle: "not this" / old price.', z: 'above', strokeWidth: 0.0185, iterations: 1 },
  crossedOff: { label: '打叉', doc: 'Both diagonals across the box: wrong / rejected.', z: 'above', strokeWidth: 0.0185, iterations: 1 },
  box: { label: '方框', doc: 'Rough rectangle around the word (thin pen, 2 passes).', z: 'above', strokeWidth: 0.0065, iterations: 2 },
  circle: { label: '圈出', doc: 'Hand-drawn ellipse around the word/number; box:"around" (default) passes through the corners, "inside" hugs the box.', z: 'above', strokeWidth: 0.0185, iterations: 2 },
  highlight: { label: '马克笔', doc: 'Highlighter marker BEHIND the text (default #FFE066, 85 %, multiply on light backgrounds).', z: 'below', strokeWidth: 0, iterations: 2 },
  // 括号线宽 0.01 S、臂长 ≥ 0.22·框高（ours，目测调整：0.0185 S + 2·padding 的臂长会糊成一团）
  bracket: { label: '括号', doc: 'Square bracket on one or more sides: brackets:["right"] (left/top/bottom).', z: 'above', strokeWidth: 0.01, iterations: 1 },
  wavyUnderline: { label: '波浪线', doc: 'Thin wavy underline (softer emphasis).', z: 'above', strokeWidth: 0.008, iterations: 1 }
}

const ANNOTATION_ALIASES: Record<string, string> = {
  'strike-through': 'strike',
  strikeThrough: 'strike',
  strikethrough: 'strike',
  'crossed-off': 'crossedOff',
  cross: 'crossedOff',
  marker: 'highlight',
  highlighter: 'highlight',
  ellipse: 'circle',
  rect: 'box',
  wavy: 'wavyUnderline'
}

/** 标注种类名归一（含别名），认不出返回 null */
export function annotationKind(kind: string): string | null {
  if (ANNOTATION_KINDS[kind]) return kind
  return ANNOTATION_ALIASES[kind] ?? null
}

/** 校验标注参数（中文） */
export function annotationIssues(kind: unknown, o: unknown = {}): string[] {
  const out: string[] = []
  if (typeof kind !== 'string' || !annotationKind(kind)) {
    out.push(`annotation.kind「${String(kind)}」不存在；可用：${Object.keys(ANNOTATION_KINDS).join(' / ')}`)
  }
  if (o && typeof o === 'object') {
    const r = o as Record<string, unknown>
    for (const key of ['strokeWidth', 'padding', 'iterations', 'roughness', 'opacity']) {
      if (r[key] !== undefined && !(typeof r[key] === 'number' && (r[key] as number) >= 0)) out.push(`annotation.${key} 要是 ≥ 0 的数字`)
    }
    if (r.brackets !== undefined) {
      const b = Array.isArray(r.brackets) ? r.brackets : [r.brackets]
      if (!b.every((s) => ['left', 'right', 'top', 'bottom'].includes(String(s)))) out.push('annotation.brackets 只能取 left / right / top / bottom')
    }
  }
  return out
}

export interface AnnotationOptions {
  color?: Fill
  /** 描边宽 px（默认按种类 × S） */
  strokeWidth?: number
  /** 外扩 px（默认 0.005·S） */
  padding?: number
  iterations?: number
  seed?: number
  roughness?: number
  /** bracket 的边：['right'] 默认 */
  brackets?: string[]
  /** 尺度 unit = S/1080；或直接给 S（px）。都不给时按画布短边 / 当前缩放估算 */
  unit?: number
  S?: number
  /** 对 u 的缓动（默认 cubic.out；已缓动过传 'linear'） */
  ease?: EaseSpec
  opacity?: number
  blend?: GlobalCompositeOperation
  /** circle：around（过四角，默认）/ inside（内切） */
  box?: 'around' | 'inside'
  /** 从右往左画（奇偶笔方向互换） */
  rtl?: boolean
}

function unitOf(ctx: CanvasRenderingContext2D, o: { unit?: number; S?: number }): number {
  if (num(o.unit, 0) > 0) return num(o.unit, 1)
  if (num(o.S, 0) > 0) return num(o.S, 1080) / 1080
  let sc = 1
  if (typeof ctx.getTransform === 'function') {
    const m = ctx.getTransform()
    sc = Math.hypot(m.a, m.b) || 1
  }
  return Math.min(ctx.canvas.width, ctx.canvas.height) / sc / 1080
}

/** 一笔 = 若干条折线；一个标注 = 若干笔（依次画出） */
type Pass = Pt[][]

function annotationPasses(kind: string, b: Box, o: AnnotationOptions, unit: number): Pass[] {
  const S = unit * 1080
  const pad = num(o.padding, 0.005 * S)
  const it = Math.max(1, Math.round(num(o.iterations, ANNOTATION_KINDS[kind].iterations)))
  const seed = num(o.seed, 1)
  const rtl = o.rtl ? 1 : 0
  const cfg = roughCfg({ roughness: num(o.roughness, kind === 'highlight' ? 3 : 1.5), unit, multiStroke: false })
  const out: Pass[] = []
  const pass = (i: number, gen: (rnd: Rnd) => SubPath[]): void => {
    out.push(gen(parkMiller(seed + i)).map((s) => flattenSub(s, 3 * unit)))
  }
  const line = (i: number, a: Pt, z: Pt): void => pass(i, (rnd) => [i % 2 ? roughLineSub(z, a, cfg, rnd, false) : roughLineSub(a, z, cfg, rnd, false)])
  const x0 = b.x
  const x1 = b.x + b.w
  switch (kind) {
    case 'underline':
    case 'strike': {
      const y = kind === 'underline' ? b.y + b.h + pad : b.y + b.h / 2
      for (let i = rtl; i < it + rtl; i += 1) line(i, { x: x0, y }, { x: x1, y })
      break
    }
    case 'crossedOff': {
      for (let i = rtl; i < it + rtl; i += 1) line(i, { x: x0, y: b.y }, { x: x1, y: b.y + b.h })
      for (let i = rtl; i < it + rtl; i += 1) line(i + it, { x: x1, y: b.y }, { x: x0, y: b.y + b.h })
      break
    }
    case 'box': {
      const pts = [
        { x: x0 - pad, y: b.y - pad },
        { x: x1 + pad, y: b.y - pad },
        { x: x1 + pad, y: b.y + b.h + pad },
        { x: x0 - pad, y: b.y + b.h + pad }
      ]
      for (let i = 0; i < it; i += 1) pass(i, (rnd) => roughPolylineSubs(pts, true, cfg, rnd))
      break
    }
    case 'circle': {
      const k = o.box === 'inside' ? 1 : Math.SQRT2
      const w = (b.w + 2 * pad) * k
      const h = (b.h + 2 * pad) * k
      for (let i = 0; i < it; i += 1) pass(i, (rnd) => roughEllipseSubs(b.x + b.w / 2, b.y + b.h / 2, w, h, cfg, rnd))
      break
    }
    case 'highlight': {
      const y = b.y + b.h / 2
      for (let i = rtl; i < it + rtl; i += 1) line(i, { x: x0 - pad, y }, { x: x1 + pad, y })
      break
    }
    case 'bracket': {
      const sides = (o.brackets && o.brackets.length ? o.brackets : ['right']).filter((s) => ['left', 'right', 'top', 'bottom'].includes(s))
      const arm = Math.max(pad * 2, 0.22 * b.h)
      const lx = x0 - arm
      const rx = x1 + arm
      const ty = b.y - pad * 2
      const by = b.y + b.h + pad * 2
      sides.forEach((side, i) => {
        const pts: Pt[] =
          side === 'bottom' ? [{ x: lx, y: b.y + b.h }, { x: lx, y: by }, { x: rx, y: by }, { x: rx, y: b.y + b.h }]
            : side === 'top' ? [{ x: lx, y: b.y }, { x: lx, y: ty }, { x: rx, y: ty }, { x: rx, y: b.y }]
              : side === 'left' ? [{ x: x0, y: ty }, { x: lx, y: ty }, { x: lx, y: by }, { x: x0, y: by }]
                : [{ x: x1, y: ty }, { x: rx, y: ty }, { x: rx, y: by }, { x: x1, y: by }]
        pass(i, (rnd) => roughPolylineSubs(pts, false, cfg, rnd))
      })
      break
    }
    case 'wavyUnderline': {
      // 下划线 + 锯齿平滑：波长 0.03·S、振幅 0.004·S，点位带少量种子抖动
      const y = b.y + b.h + pad
      const lam = 0.03 * S
      const amp = 0.004 * S
      for (let i = 0; i < it; i += 1) {
        const rnd = parkMiller(seed + i)
        const pts: Pt[] = []
        const n = Math.max(8, Math.ceil((b.w / lam) * 12))
        const ph = rnd() * TAU
        for (let j = 0; j <= n; j += 1) {
          const u = j / n
          const x = i % 2 ? x1 - u * b.w : x0 + u * b.w
          pts.push({ x, y: y + amp * Math.sin((TAU * (x - x0)) / lam + ph) + (rnd() - 0.5) * amp * 0.3 * cfg.roughness })
        }
        out.push([pts])
      }
      break
    }
  }
  return out
}

/**
 * 画一个手绘标注。box = 目标文字 / 图层的框（px，当前用户坐标）；u = 绘制进度 0..1（线性时间，内部套 ease）。
 * N 笔依次画出：p_i = clamp(p·N − i)。highlight 应画在文字下面（ANNOTATION_KINDS[kind].z === 'below'）。
 */
export function drawAnnotation(ctx: CanvasRenderingContext2D, kind: string, box: Box, u: number, o: AnnotationOptions = {}): void {
  const k = annotationKind(kind)
  if (!k || !(box.w >= 0 && box.h >= 0)) return
  const p = easeFn(o.ease ?? 'cubic.out', easeOutCubic)(clamp01(num(u, 1)))
  if (p <= 0) return
  const unit = unitOf(ctx, o)
  const S = unit * 1080
  const info = ANNOTATION_KINDS[k]
  const pad = num(o.padding, 0.005 * S)
  const sw = num(o.strokeWidth, k === 'highlight' ? box.h + 2 * pad : info.strokeWidth * S)
  const passes = annotationPasses(k, box, o, unit)
  const N = passes.length
  if (!N) return
  ctx.save()
  ctx.setLineDash([])
  ctx.strokeStyle = o.color ?? (k === 'highlight' ? '#FFE066' : '#FF3B30')
  ctx.lineWidth = Math.max(0.5, sw)
  ctx.lineCap = k === 'highlight' ? 'butt' : 'round'
  ctx.lineJoin = 'round'
  const opacity = num(o.opacity, k === 'highlight' ? 0.85 : 1)
  if (opacity < 1) ctx.globalAlpha *= clamp01(opacity)
  if (o.blend) ctx.globalCompositeOperation = o.blend
  for (let i = 0; i < N; i += 1) {
    const pi = clamp01(p * N - i)
    if (pi > 0) strokePrefix(ctx, passes[i], pi)
  }
  ctx.restore()
}

// ── 多行圆角字幕底板（Remotion rounded-text-box 合并轮廓）──────────────

interface PlateLine {
  L: number
  R: number
  T: number
  B: number
}

function plateGroups(lines: Box[], padX: number, padY: number): PlateLine[][] {
  const ls = lines
    .filter((b) => b && b.w > 0 && b.h > 0)
    .map((b) => ({ L: b.x - padX, R: b.x + b.w + padX, T: b.y - padY, B: b.y + b.h + padY }))
    .sort((a, b) => a.T - b.T)
  const groups: PlateLine[][] = []
  for (const l of ls) {
    const g = groups[groups.length - 1]
    const prev = g ? g[g.length - 1] : undefined
    if (prev) {
      const ph = prev.B - prev.T
      const gap = l.T - prev.B
      const tol = Math.max(1, 0.35 * Math.min(ph, l.B - l.T))
      if (gap <= tol && l.T > prev.T + 0.3 * ph && l.L < prev.R && l.R > prev.L) {
        g.push(l)
        continue
      }
    }
    groups.push([l])
  }
  return groups
}

/** 一组相邻行 → 直角多边形顶点（顺时针）+ 每个角的圆角半径（台阶处凸 / 凹圆角各取台阶的一半） */
function plateVertices(g: PlateLine[], radius: number): Array<{ x: number; y: number; r: number }> {
  const n = g.length
  const top = (i: number): number => (i === 0 ? g[0].T : (g[i - 1].B + g[i].T) / 2)
  const bot = (i: number): number => (i === n - 1 ? g[n - 1].B : (g[i].B + g[i + 1].T) / 2)
  const R = (i: number): number => Math.max(0, Math.min(radius, (bot(i) - top(i)) / 2))
  const v: Array<{ x: number; y: number; r: number }> = []
  v.push({ x: g[0].L, y: top(0), r: R(0) }, { x: g[0].R, y: top(0), r: R(0) })
  for (let i = 0; i < n - 1; i += 1) {
    const d = g[i + 1].R - g[i].R
    if (Math.abs(d) < 0.5) continue
    const r = Math.min(Math.abs(d) / 2, R(i), R(i + 1))
    v.push({ x: g[i].R, y: bot(i), r }, { x: g[i + 1].R, y: bot(i), r })
  }
  v.push({ x: g[n - 1].R, y: bot(n - 1), r: R(n - 1) }, { x: g[n - 1].L, y: bot(n - 1), r: R(n - 1) })
  for (let i = n - 1; i > 0; i -= 1) {
    const d = g[i - 1].L - g[i].L
    if (Math.abs(d) < 0.5) continue
    const r = Math.min(Math.abs(d) / 2, R(i), R(i - 1))
    v.push({ x: g[i].L, y: top(i), r }, { x: g[i - 1].L, y: top(i), r })
  }
  return v
}

/**
 * 描出多行底板轮廓（一行一个框 px → 贴合所有行的一条闭合轮廓；行宽不同处是凸 + 凹圆角台阶）。
 * 竖直方向相邻（间隙 ≤ 0.35 行高）且水平有重叠的行合并；其余各自成块。target 可以是 ctx 或 Path2D。
 */
export function traceTextPlate(target: Sink, lines: Box[], o: { radius: number; padX?: number; padY?: number }): void {
  const radius = Math.max(0, num(o.radius, 0))
  for (const g of plateGroups(lines, num(o.padX, 0), num(o.padY, 0))) {
    const v = plateVertices(g, radius)
    const m = v.length
    if (m < 4) continue
    const rr = v.map((p, i) => {
      const a = v[(i + m - 1) % m]
      const b = v[(i + 1) % m]
      return Math.min(p.r, Math.hypot(p.x - a.x, p.y - a.y) / 2, Math.hypot(p.x - b.x, p.y - b.y) / 2)
    })
    const last = v[m - 1]
    target.moveTo((last.x + v[0].x) / 2, (last.y + v[0].y) / 2)
    for (let i = 0; i < m; i += 1) {
      const p = v[i]
      const q = v[(i + 1) % m]
      if (rr[i] > 0.05) target.arcTo(p.x, p.y, q.x, q.y, rr[i])
      else target.lineTo(p.x, p.y)
    }
    target.closePath()
  }
}

/** 画多行圆角底板（口播字幕、当前词底板、下三分之一条）。lines = 每行文字框 px */
export function drawTextPlate(
  ctx: CanvasRenderingContext2D,
  lines: Box[],
  o: { radius: number; padX?: number; padY?: number; fill: Fill; opacity?: number }
): void {
  if (!lines.length) return
  ctx.save()
  ctx.fillStyle = o.fill
  if (o.opacity !== undefined) ctx.globalAlpha *= clamp01(o.opacity)
  ctx.beginPath()
  traceTextPlate(ctx, lines, o)
  ctx.fill('nonzero')
  ctx.restore()
}
