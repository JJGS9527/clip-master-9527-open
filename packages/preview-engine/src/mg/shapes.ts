/**
 * 参数化形状生成器：矩形（逐角圆角 / 倒角 / 凹角 / 平滑角）、胶囊、超椭圆、圆、多边形、星形（Lottie 圆度 / 真圆角 /
 * 边圆度）、心形、箭头、对话气泡、放射线、徽章、齿轮、十字、对勾、叉、圆环、扇形 / 环形扇区、螺旋、波浪线、三角、
 * 四角星光、云朵、有机团块、锯齿、闪电、水滴、月牙、定位针。
 *
 * 约定：
 * - 全部返回以 (0,0) 为中心的 PathData（像素），尺寸取自图层框 box（w×h）；参数里标了 len:true 的长度乘 unit
 *   （DSL 里是短边 S 的比例，解释器传 unit = S；代码里直接用像素就传 1）。
 * - 起点与方向照顾描边动画：圆类从 12 点钟、矩形从左上角，屏幕上顺时针（与 trim / draw-on 配合）。
 * - 圆角一律用真圆角（fillet，切点距 r/tan(θ/2)，把手 4/3·tan(φ/4)·r）；四分之一圆用统一的 κ = 0.5519150245。
 *
 * 来源：Remotion shapes（makeHeart / makeArrow / makeCallout / makeSpark / joinPoints）、Lottie Polystar、Konva、
 * d3-shape arc（经 data.ts arcSector）、Graphite spiral、Skycons 云朵（报告 04、07、10、12、17、28）。
 */

import type { PathData, Pt, Seg, SubPath } from './types'
import { KAPPA, catmullRom, fitPath, paramIssues, nearestNames } from './path'
import { arcSector } from './data'
import { rand } from './random'
import { simplex2 } from './noise'

type ParamMeta = { def: number | string | boolean; len?: boolean; min?: number; max?: number; doc: string }
type Params = Record<string, unknown>

// ── 路径构建器（canvas 风格的 API → 规范 L/C 段） ─────────────────────

class Builder {
  subs: SubPath[] = []
  private cur: SubPath | null = null
  private x = 0
  private y = 0
  private sx = 0
  private sy = 0

  moveTo(x: number, y: number): void {
    this.cur = { segs: [], closed: false }
    this.subs.push(this.cur)
    this.x = this.sx = x
    this.y = this.sy = y
  }

  private ensure(): SubPath {
    if (!this.cur) this.moveTo(this.x, this.y)
    return this.cur as SubPath
  }

  lineTo(x: number, y: number): void {
    const sub = this.ensure()
    if (Math.abs(x - this.x) > 1e-9 || Math.abs(y - this.y) > 1e-9) {
      sub.segs.push({ k: 'L', p0: { x: this.x, y: this.y }, p1: { x, y } })
    }
    this.x = x
    this.y = y
  }

  bezierCurveTo(c1x: number, c1y: number, c2x: number, c2y: number, x: number, y: number): void {
    const sub = this.ensure()
    sub.segs.push({ k: 'C', p0: { x: this.x, y: this.y }, c1: { x: c1x, y: c1y }, c2: { x: c2x, y: c2y }, p1: { x, y } })
    this.x = x
    this.y = y
  }

  quadraticCurveTo(qx: number, qy: number, x: number, y: number): void {
    const x0 = this.x
    const y0 = this.y
    this.bezierCurveTo(x0 + (2 / 3) * (qx - x0), y0 + (2 / 3) * (qy - y0), x + (2 / 3) * (qx - x), y + (2 / 3) * (qy - y), x, y)
  }

  /** canvas arc 语义（角度为 canvas 角，弧度；ccw = 逆时针） */
  arc(cx: number, cy: number, r: number, a0: number, a1: number, ccw = false): void {
    const TAU = Math.PI * 2
    let sweep: number
    if (!ccw) {
      const d = a1 - a0
      sweep = d >= TAU ? TAU : ((d % TAU) + TAU) % TAU
    } else {
      const d = a0 - a1
      sweep = -(d >= TAU ? TAU : ((d % TAU) + TAU) % TAU)
    }
    const sx = cx + r * Math.cos(a0)
    const sy = cy + r * Math.sin(a0)
    if (this.cur) this.lineTo(sx, sy)
    else this.moveTo(sx, sy)
    if (Math.abs(sweep) < 1e-12 || r <= 0) return
    const n = Math.max(1, Math.ceil(Math.abs(sweep) / (Math.PI / 2) - 1e-9))
    const step = sweep / n
    const k = Math.abs(Math.abs(step) - Math.PI / 2) < 1e-9 ? KAPPA * Math.sign(step) : (4 / 3) * Math.tan(step / 4)
    let a = a0
    for (let i = 0; i < n; i += 1) {
      const b = a + step
      const ca = Math.cos(a)
      const sa = Math.sin(a)
      const cb = Math.cos(b)
      const sb = Math.sin(b)
      this.bezierCurveTo(cx + r * (ca - k * sa), cy + r * (sa + k * ca), cx + r * (cb + k * sb), cy + r * (sb - k * cb), cx + r * cb, cy + r * sb)
      a = b
    }
  }

  /** canvas arcTo 语义：从当前点到切点直线，再圆弧到第二切点 */
  arcTo(x1: number, y1: number, x2: number, y2: number, r: number): void {
    const p0 = { x: this.x, y: this.y }
    const v = { x: x1, y: y1 }
    const d1 = unit(sub(p0, v))
    const d2 = unit(sub({ x: x2, y: y2 }, v))
    const cos = d1.x * d2.x + d1.y * d2.y
    if (r <= 0 || Math.abs(cos) > 1 - 1e-9) {
      this.lineTo(x1, y1)
      return
    }
    const theta = Math.acos(Math.max(-1, Math.min(1, cos)))
    const lt = r / Math.tan(theta / 2)
    const t1 = add(v, mul(d1, lt))
    const t2 = add(v, mul(d2, lt))
    const phi = Math.PI - theta
    const h = handleLen(phi, r)
    this.lineTo(t1.x, t1.y)
    this.bezierCurveTo(t1.x - d1.x * h, t1.y - d1.y * h, t2.x - d2.x * h, t2.y - d2.y * h, t2.x, t2.y)
  }

  closePath(): void {
    if (!this.cur) return
    if (Math.abs(this.x - this.sx) > 1e-9 || Math.abs(this.y - this.sy) > 1e-9) this.lineTo(this.sx, this.sy)
    this.cur.closed = true
    this.cur = null
    this.x = this.sx
    this.y = this.sy
  }

  build(fillRule?: 'nonzero' | 'evenodd'): PathData {
    const subs = this.subs.filter((s) => s.segs.length > 0)
    return fillRule ? { subs, fillRule } : { subs }
  }
}

const add = (a: Pt, b: Pt): Pt => ({ x: a.x + b.x, y: a.y + b.y })
const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y })
const mul = (a: Pt, k: number): Pt => ({ x: a.x * k, y: a.y * k })
const unit = (a: Pt): Pt => {
  const l = Math.hypot(a.x, a.y)
  return l > 1e-12 ? { x: a.x / l, y: a.y / l } : { x: 0, y: 0 }
}
/** 圆心角 φ 的圆弧用一段三次贝塞尔近似的把手长；四分之一圆用统一 κ */
const handleLen = (phi: number, r: number): number => (Math.abs(phi - Math.PI / 2) < 1e-6 ? KAPPA * r : (4 / 3) * Math.tan(phi / 4) * r)
/** 0° = 12 点钟、顺时针的极坐标 */
const polar = (deg: number, r: number): Pt => {
  const a = (deg * Math.PI) / 180
  return { x: r * Math.sin(a), y: -r * Math.cos(a) }
}

/**
 * 带逐顶点真圆角的多边形。radius：统一 / 数组 / 函数；roundness 0 = 倒角、1 = 圆弧；
 * 每个角的切点距离最多吃掉相邻边的一半（edgeLimit），所以相邻圆角不会重叠。
 * 起点 = 第 0 个顶点圆角之后的切点（矩形即左上角之后，顶点朝上的多边形即顶点右侧）。
 */
function roundedPolygon(
  b: Builder,
  raw: Pt[],
  radius: number | readonly number[] | ((i: number) => number) = 0,
  o: { closed?: boolean; roundness?: number; edgeLimit?: number; notch?: boolean; sharpness?: number } = {}
): void {
  const closed = o.closed ?? true
  const pts: Pt[] = []
  for (const p of raw) {
    const last = pts[pts.length - 1]
    if (!last || Math.hypot(p.x - last.x, p.y - last.y) > 1e-7) pts.push(p)
  }
  if (closed && pts.length > 2 && Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].y - pts[pts.length - 1].y) <= 1e-7) pts.pop()
  const n = pts.length
  if (n < 2) return
  const rAt = (i: number): number =>
    Math.max(0, typeof radius === 'number' ? radius : typeof radius === 'function' ? radius(i) : (radius[i % Math.max(1, radius.length)] ?? 0))
  const limit = o.edgeLimit ?? 0.5
  const roundness = o.roundness ?? 1
  type Corner = { t1: Pt; t2: Pt; c1: Pt; c2: Pt; round: boolean }
  const corners: Corner[] = []
  for (let i = 0; i < n; i += 1) {
    const v = pts[i]
    const hasPrev = closed || i > 0
    const hasNext = closed || i < n - 1
    const r = hasPrev && hasNext ? rAt(i) : 0
    if (r <= 0) {
      corners.push({ t1: v, t2: v, c1: v, c2: v, round: false })
      continue
    }
    const pp = pts[(i - 1 + n) % n]
    const nn = pts[(i + 1) % n]
    const l1 = Math.hypot(pp.x - v.x, pp.y - v.y)
    const l2 = Math.hypot(nn.x - v.x, nn.y - v.y)
    const d1 = unit(sub(pp, v))
    const d2 = unit(sub(nn, v))
    const cos = d1.x * d2.x + d1.y * d2.y
    if (cos < -1 + 1e-6 || cos > 1 - 1e-6) {
      corners.push({ t1: v, t2: v, c1: v, c2: v, round: false })
      continue
    }
    const theta = Math.acos(cos)
    let lt = o.notch ? r : r / Math.tan(theta / 2)
    lt = Math.min(lt, l1 * limit, l2 * limit)
    const rr = o.notch ? lt : lt * Math.tan(theta / 2)
    const t1 = add(v, mul(d1, lt))
    const t2 = add(v, mul(d2, lt))
    let c1: Pt
    let c2: Pt
    if (o.notch) {
      // 凹角：以顶点为圆心的四分之一圆，弧朝内
      const h = KAPPA * rr
      c1 = add(t1, mul(d2, h))
      c2 = add(t2, mul(d1, h))
    } else {
      const h = o.sharpness !== undefined ? o.sharpness * lt : handleLen(Math.PI - theta, rr) * roundness
      c1 = sub(t1, mul(d1, h))
      c2 = sub(t2, mul(d2, h))
    }
    corners.push({ t1, t2, c1, c2, round: true })
  }
  const first = corners[0]
  b.moveTo(first.t2.x, first.t2.y)
  for (let k = 1; k <= (closed ? n : n - 1); k += 1) {
    const c = corners[k % n]
    b.lineTo(c.t1.x, c.t1.y)
    if (c.round) b.bezierCurveTo(c.c1.x, c.c1.y, c.c2.x, c.c2.y, c.t2.x, c.t2.y)
  }
  if (closed) b.closePath()
}

/** Remotion joinPoints 的「边圆度」：从第一条边中点出发，每个顶点换成一段三次曲线 */
function edgeRounded(b: Builder, pts: Pt[], e: number): void {
  const n = pts.length
  if (n < 3) return
  const mid = (a: Pt, c: Pt): Pt => ({ x: (a.x + c.x) / 2, y: (a.y + c.y) / 2 })
  const start = mid(pts[n - 1], pts[0])
  b.moveTo(start.x, start.y)
  for (let i = 0; i < n; i += 1) {
    const prev = pts[(i - 1 + n) % n]
    const v = pts[i]
    const next = pts[(i + 1) % n]
    const mp = mid(prev, v)
    const mn = mid(v, next)
    const c1 = add(mp, mul(sub(v, prev), e / 2))
    const c2 = sub(mn, mul(sub(next, v), e / 2))
    if (i === 0) b.lineTo(mp.x, mp.y)
    b.bezierCurveTo(c1.x, c1.y, c2.x, c2.y, mn.x, mn.y)
  }
  b.closePath()
}

function circleSub(b: Builder, cx: number, cy: number, r: number, ccw = false): void {
  // 从 12 点钟出发；ccw = 反向（挖洞用）
  const top = -Math.PI / 2
  b.moveTo(cx, cy - r)
  b.arc(cx, cy, r, top, ccw ? top - Math.PI * 2 : top + Math.PI * 2, ccw)
  b.closePath()
}

function ellipseSub(b: Builder, rx: number, ry: number): void {
  const kx = KAPPA * rx
  const ky = KAPPA * ry
  b.moveTo(0, -ry)
  b.bezierCurveTo(kx, -ry, rx, -ky, rx, 0)
  b.bezierCurveTo(rx, ky, kx, ry, 0, ry)
  b.bezierCurveTo(-kx, ry, -rx, ky, -rx, 0)
  b.bezierCurveTo(-rx, -ky, -kx, -ry, 0, -ry)
  b.closePath()
}

function rotatePts(pts: Pt[], deg: number): Pt[] {
  if (!deg) return pts
  const a = (deg * Math.PI) / 180
  const c = Math.cos(a)
  const s = Math.sin(a)
  return pts.map((p) => ({ x: p.x * c - p.y * s, y: p.x * s + p.y * c }))
}

function rotatePath(path: PathData, deg: number): PathData {
  if (!deg) return path
  const a = (deg * Math.PI) / 180
  const c = Math.cos(a)
  const s = Math.sin(a)
  const r = (p: Pt): Pt => ({ x: p.x * c - p.y * s, y: p.x * s + p.y * c })
  return {
    ...path,
    subs: path.subs.map((sp) => ({
      closed: sp.closed,
      segs: sp.segs.map((g): Seg => (g.k === 'L' ? { k: 'L', p0: r(g.p0), p1: r(g.p1) } : { k: 'C', p0: r(g.p0), c1: r(g.c1), c2: r(g.c2), p1: r(g.p1) }))
    }))
  }
}

const dirDeg = (d: unknown, fallback: number): number => {
  if (typeof d === 'number' && Number.isFinite(d)) return d
  switch (String(d ?? '').toLowerCase()) {
    case 'up':
      return 0
    case 'right':
      return 90
    case 'down':
      return 180
    case 'left':
      return 270
    default:
      return fallback
  }
}

// ── 参数读取 ────────────────────────────────────────────────────────

interface Reader {
  num(key: string, fallback: number): number
  len(key: string, fallback: number): number
  str(key: string, fallback: string): string
  bool(key: string, fallback: boolean): boolean
}

function reader(params: Params, unitLen: number): Reader {
  const get = (k: string): unknown => params[k]
  return {
    num: (k, f) => {
      const v = get(k)
      const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN
      return Number.isFinite(n) ? n : f
    },
    len: (k, f) => {
      const v = get(k)
      const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN
      return Number.isFinite(n) ? n * unitLen : f
    },
    str: (k, f) => {
      const v = get(k)
      return typeof v === 'string' && v ? v : f
    },
    bool: (k, f) => {
      const v = get(k)
      return typeof v === 'boolean' ? v : typeof v === 'number' ? v > 0.5 : f
    }
  }
}

// ── 各形状 ──────────────────────────────────────────────────────────

type Gen = (r: Reader, w: number, h: number, env: { t: number; raw: Params }) => PathData

function rectGen(r: Reader, w: number, h: number, env: { raw: Params }): PathData {
  const b = new Builder()
  const W = Math.abs(w)
  const H = Math.abs(h)
  const rawRadius = env.raw.radius
  let radii: number[]
  if (Array.isArray(rawRadius)) radii = [0, 1, 2, 3].map((i) => Math.max(0, Number(rawRadius[i % rawRadius.length]) || 0) * r.len('__unit', 1))
  else {
    const all = r.len('radius', 0)
    radii = [r.len('radiusTL', all), r.len('radiusTR', all), r.len('radiusBR', all), r.len('radiusBL', all)]
  }
  // CSS 比例缩放：两个相邻圆角之和超过边长时整体按比例缩小
  const f = Math.min(1, W / Math.max(1e-9, radii[0] + radii[1]), W / Math.max(1e-9, radii[3] + radii[2]), H / Math.max(1e-9, radii[0] + radii[3]), H / Math.max(1e-9, radii[1] + radii[2]))
  radii = radii.map((v) => v * f)
  const shape = r.str('cornerShape', 'round')
  const smoothing = r.bool('smoothing', false)
  const sharp = r.num('sharpness', smoothing ? 0.6 : NaN)
  const pts = [
    { x: -W / 2, y: -H / 2 },
    { x: W / 2, y: -H / 2 },
    { x: W / 2, y: H / 2 },
    { x: -W / 2, y: H / 2 }
  ]
  roundedPolygon(b, pts, radii, {
    roundness: shape === 'chamfer' ? 0 : 1,
    notch: shape === 'notch',
    sharpness: Number.isFinite(sharp) && shape === 'round' ? sharp : undefined,
    edgeLimit: 0.5
  })
  return b.build()
}

function polyVerts(n: number, R: number, rotation: number): Pt[] {
  return Array.from({ length: n }, (_, i) => polar(rotation + (360 * i) / n, R))
}

function polygonGen(r: Reader, w: number, h: number): PathData {
  const n = Math.max(3, Math.round(r.num('sides', 6)))
  const R = r.len('radius', Math.min(Math.abs(w), Math.abs(h)) / 2)
  const rot = r.num('rotation', 0)
  const pts = polyVerts(n, R, rot)
  const b = new Builder()
  const edge = r.num('edgeRoundness', 0)
  const roundness = r.num('roundness', 0)
  if (edge) edgeRounded(b, pts, edge)
  else if (roundness) lottieRound(b, pts.map((p) => ({ p, round: roundness })), n)
  else roundedPolygon(b, pts, r.len('cornerRadius', 0))
  return b.build()
}

/** Lottie Polystar 圆度：把手沿切向，长度 = roundness · 2πr/(4k)（k = 星的角数 / 多边形边数，lottie-web perimSegment） */
function lottieRound(b: Builder, verts: Array<{ p: Pt; round: number }>, k: number): void {
  const m = verts.length
  const tan = (p: Pt): Pt => unit({ x: -p.y, y: p.x })
  const hl = (p: Pt, rd: number): number => (rd * Math.PI * Math.hypot(p.x, p.y)) / (2 * k)
  b.moveTo(verts[0].p.x, verts[0].p.y)
  for (let i = 1; i <= m; i += 1) {
    const P = verts[i - 1].p
    const C = verts[i % m].p
    const hp = hl(P, verts[i - 1].round)
    const hc = hl(C, verts[i % m].round)
    const tp = tan(P)
    const tc = tan(C)
    b.bezierCurveTo(P.x + tp.x * hp, P.y + tp.y * hp, C.x - tc.x * hc, C.y - tc.y * hc, C.x, C.y)
  }
  b.closePath()
}

function starGen(r: Reader, w: number, h: number, env: { raw: Params }): PathData {
  const n = Math.max(2, Math.round(r.num('points', 5)))
  const outer = r.len('outerRadius', Math.min(Math.abs(w), Math.abs(h)) / 2)
  const inner = r.len('innerRadius', outer * Math.max(0, Math.min(1, r.num('innerRatio', r.num('inner', 0.5)))))
  const rot = r.num('rotation', 0)
  const pts: Pt[] = []
  for (let i = 0; i < n * 2; i += 1) pts.push(polar(rot + (180 * i) / n, i % 2 === 0 ? outer : inner))
  const b = new Builder()
  const edge = r.num('edgeRoundness', 0)
  const or = r.num('outerRoundness', 0)
  const ir = r.num('innerRoundness', 0)
  if (edge) edgeRounded(b, pts, edge)
  else if (or || ir) lottieRound(b, pts.map((p, i) => ({ p, round: i % 2 === 0 ? or : ir })), n)
  else {
    const raw = env.raw.cornerRadius
    const unitLen = r.len('__unit', 1)
    const tip = Array.isArray(raw) ? (Number(raw[0]) || 0) * unitLen : r.len('cornerRadius', 0)
    const valley = Array.isArray(raw) ? (Number(raw[1]) || 0) * unitLen : r.len('valleyRadius', tip)
    roundedPolygon(b, pts, (i) => (i % 2 === 0 ? tip : valley))
  }
  return b.build()
}

function heartGen(r: Reader, w: number, h: number): PathData {
  const aspect = r.num('aspect', 1.1)
  let H = Math.abs(h)
  let W = H * aspect
  if (W > Math.abs(w)) {
    W = Math.abs(w)
    H = W / aspect
  }
  const bottom = r.num('bottom', 0)
  const depth = r.num('depth', 0)
  const b = new Builder()
  const X = (x: number): number => x - W / 2
  const Y = (y: number): number => y - H / 2
  b.moveTo(X(W / 2), Y(H))
  b.bezierCurveTo(X((23 / 110) * W + bottom * W), Y(0.69 * H), X(0), Y(0.6 * H), X(0), Y(H / 4))
  b.bezierCurveTo(X(0), Y(0.13 * H), X(W / 4 - (29 / 220) * W), Y(0), X(W / 4), Y(0))
  b.bezierCurveTo(X(W / 4 + (29 / 220) * W), Y(0), X(W / 2 - (5 / 110) * W), Y(0.07 * H), X(W / 2), Y(0.17 * H + depth * H))
  b.bezierCurveTo(X(W / 2 + (5 / 110) * W), Y(0.07 * H), X((3 * W) / 4 - (29 / 220) * W), Y(0), X((3 * W) / 4), Y(0))
  b.bezierCurveTo(X((3 * W) / 4 + (29 / 220) * W), Y(0), X(W), Y(0.13 * H), X(W), Y(H / 4))
  b.bezierCurveTo(X(W), Y(0.6 * H), X(W - (23 / 110) * W - bottom * W), Y(0.69 * H), X(W / 2), Y(H))
  b.closePath()
  return b.build()
}

function arrowGen(r: Reader, w: number, h: number): PathData {
  const dir = dirDeg(r.str('direction', ''), r.num('direction', 90))
  const vertical = Math.abs(Math.cos((dir * Math.PI) / 180)) > 0.5
  const L = vertical ? Math.abs(h) : Math.abs(w)
  const HW = vertical ? Math.abs(w) : Math.abs(h)
  const SW = HW * Math.max(0.05, Math.min(1, r.num('shaftWidth', 0.43)))
  const HL = L * Math.max(0.05, Math.min(1, r.num('headLength', 0.4)))
  const sT = (HW - SW) / 2
  const sB = sT + SW
  const sE = L - HL
  const pts = [
    { x: 0, y: sT },
    { x: sE, y: sT },
    { x: sE, y: 0 },
    { x: L, y: HW / 2 },
    { x: sE, y: HW },
    { x: sE, y: sB },
    { x: 0, y: sB }
  ].map((p) => ({ x: p.x - L / 2, y: p.y - HW / 2 }))
  const cr = r.len('cornerRadius', 0)
  const b = new Builder()
  // 杆与箭头的两个交接处不倒圆
  roundedPolygon(b, rotatePts(pts, dir - 90), (i) => (i === 1 || i === 5 ? 0 : cr))
  return b.build()
}

function bubbleGen(r: Reader, w: number, h: number): PathData {
  const pointer = r.str('pointer', 'down')
  const rot = pointer === 'up' ? 180 : pointer === 'left' ? 90 : pointer === 'right' ? -90 : 0
  const swap = pointer === 'left' || pointer === 'right'
  const W = swap ? Math.abs(h) : Math.abs(w)
  const H = swap ? Math.abs(w) : Math.abs(h)
  const radius = r.len('radius', Math.min(W, H) * 0.18)
  const pl = pointer === 'none' ? 0 : Math.min(H * 0.6, r.len('pointerLength', H * 0.22))
  const pb = Math.min(W * 0.9, r.len('pointerBase', W * 0.14))
  // 先按「尖角朝下」造，再整体旋转；朝上 / 朝右时旋转会把位置镜像，这里预先翻回来
  const flip = pointer === 'up' || pointer === 'right'
  const pos0 = Math.max(0, Math.min(1, r.num('pointerPos', 0.5)))
  const skew0 = Math.max(-1, Math.min(1, r.num('pointerSkew', 0)))
  const pos = flip ? 1 - pos0 : pos0
  const skew = flip ? -skew0 : skew0
  const bodyH = H - pl
  const top = -H / 2
  const bottom = top + bodyH
  const left = -W / 2
  const right = W / 2
  const b = new Builder()
  const pts: Pt[] = [
    { x: left, y: top },
    { x: right, y: top },
    { x: right, y: bottom }
  ]
  const radii: number[] = [radius, radius, radius]
  if (pl > 0) {
    const cx = left + W * pos
    const x0 = Math.max(left, Math.min(right - pb, cx - pb / 2))
    const x1 = x0 + pb
    const tipX = Math.max(left, Math.min(right, (x0 + x1) / 2 + skew * pb))
    pts.push({ x: x1, y: bottom }, { x: tipX, y: H / 2 }, { x: x0, y: bottom })
    radii.push(0, Math.min(pb, pl) * 0.08, 0)
  }
  pts.push({ x: left, y: bottom })
  radii.push(radius)
  roundedPolygon(b, pts, radii)
  return rotatePath(b.build(), rot)
}

function burstGen(r: Reader, w: number, h: number): PathData {
  const n = Math.max(2, Math.round(r.num('rays', 12)))
  const outer = r.len('outerRadius', Math.min(Math.abs(w), Math.abs(h)) / 2)
  const inner = r.len('innerRadius', outer * Math.max(0, Math.min(0.95, r.num('innerRatio', 0.3))))
  const duty = Math.max(0.02, Math.min(1, r.num('duty', 0.5)))
  const rot = r.num('rotation', 0)
  const aOut = (duty * 180) / n
  const aIn = inner > 0 ? (aOut * inner) / outer : aOut
  const b = new Builder()
  for (let i = 0; i < n; i += 1) {
    const th = rot + (360 * i) / n
    const pts = [polar(th - aIn, inner), polar(th - aOut, outer), polar(th + aOut, outer), polar(th + aIn, inner)]
    b.moveTo(pts[0].x, pts[0].y)
    for (let k = 1; k < 4; k += 1) b.lineTo(pts[k].x, pts[k].y)
    b.closePath()
  }
  return b.build()
}

function gearGen(r: Reader, w: number, h: number): PathData {
  const n = Math.max(3, Math.round(r.num('teeth', 12)))
  const R = r.len('outerRadius', Math.min(Math.abs(w), Math.abs(h)) / 2)
  const root = R * Math.max(0.3, Math.min(0.98, r.num('rootRatio', 0.8)))
  const topDuty = Math.max(0.05, Math.min(0.95, r.num('topDuty', 0.35)))
  const rootDuty = Math.max(topDuty, Math.min(0.98, r.num('rootDuty', 0.55)))
  const rot = r.num('rotation', 0)
  const pts: Pt[] = []
  for (let k = 0; k < n; k += 1) {
    const th = rot + (360 * k) / n
    const at = (180 * topDuty) / n
    const ar = (180 * rootDuty) / n
    pts.push(polar(th - ar, root), polar(th - at, R), polar(th + at, R), polar(th + ar, root))
  }
  const b = new Builder()
  roundedPolygon(b, pts, r.len('cornerRadius', R * 0.03))
  const hole = R * Math.max(0, Math.min(0.9, r.num('hole', 0.3)))
  if (hole > 0) circleSub(b, 0, 0, hole, true)
  return b.build()
}

function crossGen(r: Reader, w: number, h: number): PathData {
  const sx = Math.abs(w) / 2
  const sy = Math.abs(h) / 2
  const t = (Math.min(Math.abs(w), Math.abs(h)) * Math.max(0.02, Math.min(0.98, r.num('thickness', 0.3)))) / 2
  const pts = [
    { x: -t, y: -sy },
    { x: t, y: -sy },
    { x: t, y: -t },
    { x: sx, y: -t },
    { x: sx, y: t },
    { x: t, y: t },
    { x: t, y: sy },
    { x: -t, y: sy },
    { x: -t, y: t },
    { x: -sx, y: t },
    { x: -sx, y: -t },
    { x: -t, y: -t }
  ]
  const cr = r.len('cornerRadius', 0)
  const b = new Builder()
  // 只给外端的 8 个角倒圆，内凹的 4 个交点保持尖
  roundedPolygon(b, rotatePts(pts, r.num('rotation', 0)), (i) => (i % 3 === 2 ? 0 : cr))
  return b.build()
}

function checkGen(_r: Reader, w: number, h: number): PathData {
  const s = Math.min(Math.abs(w), Math.abs(h))
  const P = (x: number, y: number): Pt => ({ x: (x - 0.5) * s, y: (y - 0.5) * s })
  const b = new Builder()
  const a = P(0.12, 0.55)
  const c = P(0.4, 0.82)
  const d = P(0.9, 0.22)
  b.moveTo(a.x, a.y)
  b.lineTo(c.x, c.y)
  b.lineTo(d.x, d.y)
  return b.build()
}

function xMarkGen(_r: Reader, w: number, h: number): PathData {
  const s = Math.min(Math.abs(w), Math.abs(h)) * 0.36
  const b = new Builder()
  b.moveTo(-s, -s)
  b.lineTo(s, s)
  b.moveTo(s, -s)
  b.lineTo(-s, s)
  return b.build()
}

function ringGen(r: Reader, w: number, h: number): PathData {
  const R = r.len('outerRadius', Math.min(Math.abs(w), Math.abs(h)) / 2)
  const ri = r.len('innerRadius', R * Math.max(0, Math.min(0.99, r.num('innerRatio', 0.6))))
  const b = new Builder()
  circleSub(b, 0, 0, R)
  if (ri > 0) circleSub(b, 0, 0, ri, true)
  return b.build()
}

function sectorGen(r: Reader, w: number, h: number): PathData {
  const R = r.len('outerRadius', Math.min(Math.abs(w), Math.abs(h)) / 2)
  const r0 = r.len('innerRadius', R * Math.max(0, Math.min(0.99, r.num('innerRatio', 0))))
  const a0 = (r.num('startAngle', 0) * Math.PI) / 180
  const a1 = (r.num('endAngle', r.num('startAngle', 0) + r.num('sweep', 90)) * Math.PI) / 180
  const b = new Builder()
  arcSector(b as unknown as Path2D, 0, 0, r0, R, a0, a1, { cornerRadius: r.len('cornerRadius', 0), padAngle: (r.num('padAngle', 0) * Math.PI) / 180 })
  return b.build()
}

function spiralGen(r: Reader, w: number, h: number): PathData {
  const R = r.len('outerRadius', Math.min(Math.abs(w), Math.abs(h)) / 2)
  const turns = Math.max(0.1, r.num('turns', 3))
  const log = r.str('type', 'archimedean') === 'log'
  const a = log ? Math.max(1e-3, r.len('innerRadius', R * 0.04)) : r.len('innerRadius', 0)
  const th0 = (r.num('startAngle', 0) * Math.PI) / 180
  const ccw = r.str('direction', 'cw') === 'ccw'
  const total = 2 * Math.PI * turns
  const bb = log ? Math.log(R / a) / total : (R - a) / total
  const rad = (t: number): number => (log ? a * Math.exp(bb * t) : a + bb * t)
  const drad = (t: number): number => (log ? bb * rad(t) : bb)
  const P = (t: number): Pt => {
    const rr = rad(t)
    return { x: (ccw ? -1 : 1) * rr * Math.sin(t + th0), y: -rr * Math.cos(t + th0) }
  }
  const D = (t: number): Pt => {
    const rr = rad(t)
    const dr = drad(t)
    return { x: (ccw ? -1 : 1) * (dr * Math.sin(t + th0) + rr * Math.cos(t + th0)), y: -dr * Math.cos(t + th0) + rr * Math.sin(t + th0) }
  }
  const segs = Math.max(2, Math.ceil(total / (Math.PI / 4)))
  const dt = total / segs
  const b = new Builder()
  const p0 = P(0)
  b.moveTo(p0.x, p0.y)
  for (let i = 0; i < segs; i += 1) {
    const t0 = i * dt
    const t1 = t0 + dt
    const A = P(t0)
    const B = P(t1)
    const dA = D(t0)
    const dB = D(t1)
    b.bezierCurveTo(A.x + (dA.x * dt) / 3, A.y + (dA.y * dt) / 3, B.x - (dB.x * dt) / 3, B.y - (dB.y * dt) / 3, B.x, B.y)
  }
  return b.build()
}

function waveGen(r: Reader, w: number, h: number): PathData {
  const L = Math.abs(w)
  const A = r.len('amplitude', Math.abs(h) / 2)
  const cycles = Math.max(0.25, r.num('cycles', 3))
  const lambda = L / cycles
  const phase = r.num('phase', 0)
  const taper = Math.max(0, Math.min(0.5, r.num('taper', 0)))
  const shape = r.str('shape', 'sine')
  const env = (x: number): number => {
    if (taper <= 0) return 1
    const u = x / L
    const k = (v: number): number => {
      const q = Math.max(0, Math.min(1, v / taper))
      return q * q * (3 - 2 * q)
    }
    return k(u) * k(1 - u)
  }
  const wave = (x: number): number => {
    const ph = x / lambda + phase
    const f = ph - Math.floor(ph)
    switch (shape) {
      case 'triangle':
        return 1 - 4 * Math.abs(f - 0.5)
      case 'square':
        return f < 0.5 ? 1 : -1
      case 'saw':
        return 2 * f - 1
      default:
        return Math.sin(2 * Math.PI * ph)
    }
  }
  const y = (x: number): number => -A * env(x) * wave(x)
  const b = new Builder()
  if (shape === 'sine') {
    const n = Math.max(4, Math.ceil(cycles * 8))
    const dx = L / n
    const slope = (x: number): number => (y(Math.min(L, x + 1e-3)) - y(Math.max(0, x - 1e-3))) / (Math.min(L, x + 1e-3) - Math.max(0, x - 1e-3))
    b.moveTo(-L / 2, y(0))
    for (let i = 0; i < n; i += 1) {
      const x0 = i * dx
      const x1 = x0 + dx
      const s0 = slope(x0)
      const s1 = slope(x1)
      b.bezierCurveTo(x0 + dx / 3 - L / 2, y(x0) + (s0 * dx) / 3, x1 - dx / 3 - L / 2, y(x1) - (s1 * dx) / 3, x1 - L / 2, y(x1))
    }
  } else {
    const n = Math.max(2, Math.ceil(cycles * (shape === 'triangle' ? 2 : 64)))
    b.moveTo(-L / 2, y(0))
    for (let i = 1; i <= n; i += 1) {
      const x = (L * i) / n
      b.lineTo(x - L / 2, y(x))
    }
  }
  return b.build()
}

function triangleGen(r: Reader, w: number, h: number): PathData {
  const dir = dirDeg(r.str('direction', ''), r.num('direction', 0))
  const L = Math.min(Math.abs(w), Math.abs(h) / Math.sqrt(0.75))
  const th = L * Math.sqrt(0.75)
  const pts = [
    { x: 0, y: -th / 2 },
    { x: L / 2, y: th / 2 },
    { x: -L / 2, y: th / 2 }
  ]
  const b = new Builder()
  roundedPolygon(b, rotatePts(pts, dir), r.len('cornerRadius', 0))
  return b.build()
}

function sparkGen(r: Reader, w: number, h: number): PathData {
  const e = r.num('edgeRoundness', 1)
  const hw = Math.abs(w) / 2
  const hh = Math.abs(h) / 2
  const kx = hw * KAPPA * e
  const ky = hh * KAPPA * e
  const b = new Builder()
  b.moveTo(0, -hh)
  b.bezierCurveTo(0, -hh + ky, hw - kx, 0, hw, 0)
  b.bezierCurveTo(hw - kx, 0, 0, hh - ky, 0, hh)
  b.bezierCurveTo(0, hh - ky, -hw + kx, 0, -hw, 0)
  b.bezierCurveTo(-hw + kx, 0, 0, -hh + ky, 0, -hh)
  b.closePath()
  return b.build()
}

function fitInto(path: PathData, w: number, h: number): PathData {
  return fitPath(path, { x: -Math.abs(w) / 2, y: -Math.abs(h) / 2, w: Math.abs(w), h: Math.abs(h) }, 'contain')
}

function cloudGen(r: Reader, w: number, h: number): PathData {
  const puffs = Math.max(3, Math.round(r.num('puffs', 5)))
  const phase = r.num('phase', 0)
  const b = new Builder()
  const rx = 0.21
  const ry = 0.12
  const rMin = 0.24
  const rMax = 0.28
  for (let i = 0; i < puffs; i += 1) {
    const f = phase + i / puffs
    const cx = -Math.sin(2 * Math.PI * f) * rx
    const cy = Math.cos(2 * Math.PI * f) * ry + (rMax - rMin) / 2
    const rr = rMin + (1 - 0.5 * Math.cos(2 * Math.PI * f)) * (rMax - rMin)
    circleSub(b, cx, cy, rr)
  }
  return fitInto(b.build('nonzero'), w, h)
}

function blobGen(r: Reader, w: number, h: number, env: { t: number }): PathData {
  const n = Math.max(3, Math.round(r.num('points', 7)))
  const R = Math.min(Math.abs(w), Math.abs(h)) / 2
  const variance = Math.max(0, Math.min(0.9, r.num('variance', 0.18)))
  const seed = Math.round(r.num('seed', 1))
  const freq = r.num('wobbleFreq', 0.3)
  const amp = r.num('wobbleAmp', 0.05)
  const pts: Pt[] = []
  for (let i = 0; i < n; i += 1) {
    const rr = R * (1 + variance * (2 * rand(seed, i, 3) - 1) + amp * simplex2(seed, i * 7.13, env.t * freq))
    pts.push(polar((360 * i) / n, rr * (1 - variance * 0.5)))
  }
  return catmullRom(pts, true, 0.5)
}

function zigzagGen(r: Reader, w: number, h: number): PathData {
  const n = Math.max(2, Math.round(r.num('points', 7)))
  const b = new Builder()
  for (let i = 0; i < n; i += 1) {
    const x = -Math.abs(w) / 2 + (i * Math.abs(w)) / (n - 1)
    const y = (i % 2 === 0 ? 1 : -1) * (Math.abs(h) / 2)
    if (i === 0) b.moveTo(x, y)
    else b.lineTo(x, y)
  }
  return b.build()
}

function lightningGen(r: Reader, w: number, h: number): PathData {
  const T: Array<[number, number]> = [
    [0.6, 0],
    [0.14, 0.58],
    [0.46, 0.58],
    [0.34, 1],
    [0.86, 0.38],
    [0.54, 0.38],
    [0.72, 0]
  ]
  const pts = T.map(([x, y]) => ({ x: (x - 0.5) * Math.abs(w), y: (y - 0.5) * Math.abs(h) }))
  const b = new Builder()
  roundedPolygon(b, pts, r.len('cornerRadius', 0))
  return b.build()
}

function dropletGen(w: number, h: number, flip: boolean, hole: number): PathData {
  const W = Math.abs(w)
  const H = Math.abs(h)
  const rr = Math.min(W / 2, H * 0.42)
  const cy = H / 2 - rr
  const d = cy + H / 2
  const b = new Builder()
  if (d <= rr + 1e-6) circleSub(b, 0, 0, rr)
  else {
    const beta = Math.acos(rr / d)
    const pr = { x: rr * Math.sin(beta), y: cy - rr * Math.cos(beta) }
    b.moveTo(0, -H / 2)
    b.lineTo(pr.x, pr.y)
    b.arc(0, cy, rr, Math.atan2(pr.y - cy, pr.x), Math.atan2(pr.y - cy, -pr.x), false)
    b.lineTo(0, -H / 2)
    b.closePath()
  }
  if (hole > 0) circleSub(b, 0, cy, rr * hole, true)
  const path = b.build()
  return flip ? rotatePath(path, 180) : path
}

function crescentGen(r: Reader, w: number, h: number): PathData {
  const R = Math.min(Math.abs(w), Math.abs(h)) / 2
  const d = 2 * R * Math.max(0.05, Math.min(0.95, r.num('thickness', 0.35)))
  const hh = Math.sqrt(Math.max(0, R * R - (d * d) / 4))
  const b = new Builder()
  b.moveTo(d / 2, -hh)
  b.arc(0, 0, R, Math.atan2(-hh, d / 2), Math.atan2(hh, d / 2), true)
  b.arc(d, 0, R, Math.atan2(hh, -d / 2), Math.atan2(-hh, -d / 2), false)
  b.closePath()
  return rotatePath(b.build(), r.num('rotation', -20))
}

function squircleGen(r: Reader, w: number, h: number): PathData {
  const n = Math.max(1, r.num('n', 4))
  const a = Math.abs(w) / 2
  const bb = Math.abs(h) / 2
  const pts: Pt[] = []
  for (let i = 0; i < 64; i += 1) {
    const t = (i / 64) * Math.PI * 2 - Math.PI / 2
    const c = Math.cos(t)
    const s = Math.sin(t)
    pts.push({ x: a * Math.sign(c) * Math.pow(Math.abs(c), 2 / n), y: bb * Math.sign(s) * Math.pow(Math.abs(s), 2 / n) })
  }
  return catmullRom(pts, true, 0.5)
}

// ── 目录 ────────────────────────────────────────────────────────────

interface ShapeKind {
  label: string
  doc: string
  params: Record<string, ParamMeta>
  gen: Gen
}

const P = (def: number | string | boolean, doc: string, extra: Partial<ParamMeta> = {}): ParamMeta => ({ def, doc, ...extra })

const KINDS: Record<string, ShapeKind> = {
  rect: {
    label: '矩形',
    doc: 'Rectangle filling the layer box; radius (S) or radiusTL/TR/BR/BL per corner; cornerShape round|chamfer|notch; smoothing:true = iOS-like smooth corners.',
    params: {
      radius: P(0, '圆角（S 比例）', { len: true, min: 0 }),
      radiusTL: P(0, '左上圆角', { len: true, min: 0 }),
      radiusTR: P(0, '右上圆角', { len: true, min: 0 }),
      radiusBR: P(0, '右下圆角', { len: true, min: 0 }),
      radiusBL: P(0, '左下圆角', { len: true, min: 0 }),
      cornerShape: P('round', 'round 圆 / chamfer 倒角 / notch 内凹'),
      smoothing: P(false, 'true = 平滑角（sharpness 0.6）'),
      sharpness: P(0.55, '平滑角把手系数 0..1', { min: 0, max: 1 })
    },
    gen: (r, w, h, env) => rectGen(r, w, h, env)
  },
  capsule: {
    label: '胶囊',
    doc: 'Pill / capsule: rect with fully rounded ends (tags, buttons, progress tracks).',
    params: {},
    gen: (r, w, h) => rectGen(withRadius(r, Math.min(Math.abs(w), Math.abs(h)) / 2), w, h, { raw: {} })
  },
  squircle: {
    label: '超椭圆',
    doc: 'Superellipse (n=2 ellipse, 4 ≈ iOS app icon, larger → rectangle).',
    params: { n: P(4, '指数', { min: 1, max: 20 }) },
    gen: (r, w, h) => squircleGen(r, w, h)
  },
  ellipse: {
    label: '椭圆',
    doc: 'Ellipse filling the box, starting at 12 o\'clock clockwise (good for draw-on circles).',
    params: {},
    gen: (_r, w, h) => {
      const b = new Builder()
      ellipseSub(b, Math.abs(w) / 2, Math.abs(h) / 2)
      return b.build()
    }
  },
  circle: {
    label: '圆',
    doc: 'Circle with diameter = min(box w,h).',
    params: {},
    gen: (_r, w, h) => {
      const b = new Builder()
      const rr = Math.min(Math.abs(w), Math.abs(h)) / 2
      ellipseSub(b, rr, rr)
      return b.build()
    }
  },
  polygon: {
    label: '正多边形',
    doc: 'Regular polygon, first vertex up; cornerRadius (true fillet), roundness (Lottie), or edgeRoundness (blob-like, 0.55 ≈ circle).',
    params: {
      sides: P(6, '边数', { min: 3, max: 64 }),
      rotation: P(0, '旋转（度）'),
      cornerRadius: P(0, '圆角（S）', { len: true, min: 0 }),
      roundness: P(0, 'Lottie 圆度 0..1（负数 = 内凹花瓣）', { min: -2, max: 2 }),
      edgeRoundness: P(0, '边圆度（0 倒角 · 0.55 ≈ 圆 · >1 鼓起）', { min: -2, max: 3 })
    },
    gen: (r, w, h) => polygonGen(r, w, h)
  },
  star: {
    label: '星形',
    doc: 'Star with points and innerRatio (0.382 = regular pentagram, 0.88 with 20 points = seal badge); outer/innerRoundness for soft stars, cornerRadius [tip, valley].',
    params: {
      points: P(5, '角数', { min: 2, max: 64 }),
      innerRatio: P(0.5, '内径 / 外径', { min: 0, max: 1 }),
      rotation: P(0, '旋转（度）'),
      outerRoundness: P(0, '尖角圆度 0..1', { min: -2, max: 2 }),
      innerRoundness: P(0, '凹角圆度 0..1', { min: -2, max: 2 }),
      cornerRadius: P(0, '尖角圆角（S）', { len: true, min: 0 }),
      valleyRadius: P(0, '凹角圆角（S）', { len: true, min: 0 }),
      edgeRoundness: P(0, '边圆度', { min: -2, max: 3 })
    },
    gen: (r, w, h, env) => starGen(r, w, h, env)
  },
  seal: {
    label: '徽章',
    doc: 'Seal / badge outline (many-pointed star, innerRatio 0.86) for price tags and 爆款 stickers.',
    params: { points: P(18, '齿数', { min: 6, max: 60 }), innerRatio: P(0.86, '内径比', { min: 0.5, max: 0.98 }), cornerRadius: P(0.004, '圆角（S）', { len: true, min: 0 }) },
    gen: (r, w, h, env) => starGen(withDefaults(r, { points: 18, innerRatio: 0.86 }, { cornerRadius: 0.004 * r.len('__unit', 1) }), w, h, env)
  },
  heart: {
    label: '心形',
    doc: 'Heart (Remotion construction) starting at the bottom tip; bottom sharpens/rounds the tip, depth deepens the top dip.',
    params: { aspect: P(1.1, '宽高比', { min: 0.5, max: 2 }), bottom: P(0, '尖端圆润度', { min: -0.3, max: 0.3 }), depth: P(0, '顶部凹陷', { min: -0.2, max: 0.3 }) },
    gen: (r, w, h) => heartGen(r, w, h)
  },
  arrow: {
    label: '箭头',
    doc: 'Filled block arrow fitted to the box; direction right|left|up|down or degrees (0 = up); shaftWidth (fraction of head width), headLength (fraction of length).',
    params: {
      direction: P('right', '方向'),
      shaftWidth: P(0.43, '杆宽 / 箭头宽', { min: 0.05, max: 1 }),
      headLength: P(0.4, '箭头长 / 总长', { min: 0.05, max: 1 }),
      cornerRadius: P(0, '圆角（S）', { len: true, min: 0 })
    },
    gen: (r, w, h) => arrowGen(r, w, h)
  },
  bubble: {
    label: '对话气泡',
    doc: 'Speech bubble / callout: rounded body plus a pointer (down|up|left|right|none) at pointerPos 0..1, pointerSkew leans the tail; the box includes the pointer.',
    params: {
      radius: P(0.03, '圆角（S）', { len: true, min: 0 }),
      pointer: P('down', '尖角方向'),
      pointerLength: P(0.04, '尖角长（S）', { len: true, min: 0 }),
      pointerBase: P(0.06, '尖角底宽（S）', { len: true, min: 0 }),
      pointerPos: P(0.5, '尖角位置 0..1', { min: 0, max: 1 }),
      pointerSkew: P(0, '尖角倾斜 −1..1', { min: -1, max: 1 })
    },
    gen: (r, w, h) => bubbleGen(r, w, h)
  },
  burst: {
    label: '放射线',
    doc: 'Burst of wedge rays (comic impact / sunburst); rays, innerRatio, duty (ray width 0..1), rotation.',
    params: { rays: P(12, '条数', { min: 2, max: 100 }), innerRatio: P(0.3, '内径比', { min: 0, max: 0.95 }), duty: P(0.5, '射线占比', { min: 0.02, max: 1 }), rotation: P(0, '旋转（度）') },
    gen: (r, w, h) => burstGen(r, w, h)
  },
  gear: {
    label: '齿轮',
    doc: 'Gear with teeth, rootRatio, topDuty/rootDuty and a centre hole; spin it with rotate keys.',
    params: {
      teeth: P(12, '齿数', { min: 3, max: 60 }),
      rootRatio: P(0.8, '齿根半径比', { min: 0.3, max: 0.98 }),
      topDuty: P(0.35, '齿顶占比', { min: 0.05, max: 0.95 }),
      rootDuty: P(0.55, '齿根占比', { min: 0.05, max: 0.98 }),
      hole: P(0.3, '中心孔半径比', { min: 0, max: 0.9 }),
      cornerRadius: P(0.004, '圆角（S）', { len: true, min: 0 }),
      rotation: P(0, '旋转（度）')
    },
    gen: (r, w, h) => gearGen(r, w, h)
  },
  cross: {
    label: '十字',
    doc: 'Plus / cross; thickness (fraction of size), rotation 45 = ×, cornerRadius rounds the arm ends.',
    params: { thickness: P(0.3, '粗细比', { min: 0.02, max: 0.98 }), rotation: P(0, '旋转（度）'), cornerRadius: P(0, '圆角（S）', { len: true, min: 0 }) },
    gen: (r, w, h) => crossGen(r, w, h)
  },
  check: {
    label: '对勾',
    doc: 'Open check-mark stroke (✓): give stroke + strokeWidth, draw it on with trimEnd keys (≈0.35 s cubic.out).',
    params: {},
    gen: (r, w, h) => checkGen(r, w, h)
  },
  xMark: {
    label: '叉号',
    doc: 'Two open strokes (✗); draw on with trimEnd (mode sequential draws them one after another).',
    params: {},
    gen: (r, w, h) => xMarkGen(r, w, h)
  },
  ring: {
    label: '圆环',
    doc: 'Annulus (donut) as one fill with a hole; innerRatio sets the hole.',
    params: { innerRatio: P(0.6, '内径比', { min: 0, max: 0.99 }) },
    gen: (r, w, h) => ringGen(r, w, h)
  },
  sector: {
    label: '扇形',
    doc: 'Pie / donut slice (d3 arc): startAngle/endAngle degrees (0 = 12 o\'clock, clockwise), innerRatio for donut, cornerRadius, padAngle.',
    params: {
      startAngle: P(0, '起始角（度，0 = 12 点）'),
      endAngle: P(90, '结束角（度）'),
      innerRatio: P(0, '内径比（环形）', { min: 0, max: 0.99 }),
      cornerRadius: P(0, '圆角（S）', { len: true, min: 0 }),
      padAngle: P(0, '间隙角（度）', { min: 0, max: 30 })
    },
    gen: (r, w, h) => sectorGen(r, w, h)
  },
  spiral: {
    label: '螺旋',
    doc: 'Open spiral (archimedean or log) from the centre out; turns, startAngle, direction cw|ccw. Stroke it and trim for a drawing spiral.',
    params: { turns: P(3, '圈数', { min: 0.1, max: 30 }), type: P('archimedean', 'archimedean / log'), startAngle: P(0, '起始角（度）'), direction: P('cw', 'cw / ccw') },
    gen: (r, w, h) => spiralGen(r, w, h)
  },
  wave: {
    label: '波浪线',
    doc: 'Open wave line across the box width: cycles, amplitude (S, default half the box height), phase (animate for flow), shape sine|triangle|square|saw, taper 0..0.5.',
    params: {
      cycles: P(3, '周期数', { min: 0.25, max: 60 }),
      amplitude: P(0.03, '振幅（S）', { len: true, min: 0 }),
      phase: P(0, '相位（周期）'),
      shape: P('sine', 'sine / triangle / square / saw'),
      taper: P(0, '两端收尖 0..0.5', { min: 0, max: 0.5 })
    },
    gen: (r, w, h) => waveGen(r, w, h)
  },
  triangle: {
    label: '三角形',
    doc: 'Equilateral triangle pointing direction (up|down|left|right|degrees), cornerRadius.',
    params: { direction: P('up', '朝向'), cornerRadius: P(0, '圆角（S）', { len: true, min: 0 }) },
    gen: (r, w, h) => triangleGen(r, w, h)
  },
  spark: {
    label: '四角星光',
    doc: 'Four-point sparkle ✦ with concave edges; edgeRoundness 1 = classic, 0 = straight diamond.',
    params: { edgeRoundness: P(1, '凹边圆度', { min: 0, max: 1.5 }) },
    gen: (r, w, h) => sparkGen(r, w, h)
  },
  cloud: {
    label: '云朵',
    doc: 'Cloud made of puffs (union of circles); animate phase slowly for churning (Skycons).',
    params: { puffs: P(5, '云团数', { min: 3, max: 12 }), phase: P(0, '翻滚相位（周期）') },
    gen: (r, w, h) => cloudGen(r, w, h)
  },
  blob: {
    label: '有机团块',
    doc: 'Organic blob (seeded radii + time wobble, smooth Catmull-Rom); great morph target and sticker base.',
    params: {
      points: P(7, '控制点数', { min: 3, max: 24 }),
      variance: P(0.18, '起伏 0..0.9', { min: 0, max: 0.9 }),
      seed: P(1, '种子'),
      wobbleFreq: P(0.3, '蠕动频率（Hz）', { min: 0, max: 5 }),
      wobbleAmp: P(0.05, '蠕动幅度', { min: 0, max: 0.5 })
    },
    gen: (r, w, h, env) => blobGen(r, w, h, env)
  },
  zigzag: {
    label: '锯齿线',
    doc: 'Open zigzag polyline across the box (points vertices); stroke it.',
    params: { points: P(7, '顶点数', { min: 2, max: 200 }) },
    gen: (r, w, h) => zigzagGen(r, w, h)
  },
  lightning: {
    label: '闪电',
    doc: 'Lightning bolt ⚡ fitted to the box.',
    params: { cornerRadius: P(0, '圆角（S）', { len: true, min: 0 }) },
    gen: (r, w, h) => lightningGen(r, w, h)
  },
  droplet: {
    label: '水滴',
    doc: 'Tear drop with the tip up.',
    params: {},
    gen: (_r, w, h) => dropletGen(w, h, false, 0)
  },
  pin: {
    label: '定位针',
    doc: 'Map location pin (tip down) with a hole; hole = hole radius ratio.',
    params: { hole: P(0.42, '孔半径比', { min: 0, max: 0.9 }) },
    gen: (r, w, h) => dropletGen(w, h, true, Math.max(0, Math.min(0.9, r.num('hole', 0.42))))
  },
  crescent: {
    label: '月牙',
    doc: 'Crescent moon; thickness 0..1 (smaller = thinner), rotation.',
    params: { thickness: P(0.35, '月牙厚度', { min: 0.05, max: 0.95 }), rotation: P(-20, '旋转（度）') },
    gen: (r, w, h) => crescentGen(r, w, h)
  }
}

/** capsule 需要一个按框算出来的半径 —— 包一层 reader 覆盖 radius */
function withRadius(base: Reader, radiusPx: number): Reader {
  return {
    ...base,
    len: (k, f) => (k === 'radius' ? radiusPx : k.startsWith('radius') ? radiusPx : base.len(k, f)),
    str: (k, f) => (k === 'cornerShape' ? 'round' : base.str(k, f)),
    bool: (k, f) => (k === 'smoothing' ? false : base.bool(k, f)),
    num: (k, f) => (k === 'sharpness' ? NaN : base.num(k, f))
  }
}

/** 覆盖默认值：nums 是普通数值默认，lensPx 是长度默认（已换算成像素） */
function withDefaults(base: Reader, nums: Record<string, number>, lensPx: Record<string, number> = {}): Reader {
  return { ...base, num: (k, f) => base.num(k, nums[k] ?? f), len: (k, f) => base.len(k, lensPx[k] ?? f) }
}

/** 给 AI / 面板看的形状目录 */
export const SHAPE_KINDS: Record<string, { label: string; doc: string; params: Record<string, ParamMeta> }> = Object.fromEntries(
  Object.entries(KINDS).map(([k, v]) => [k, { label: v.label, doc: v.doc, params: v.params }])
)

const ALIASES: Record<string, string> = {
  rectangle: 'rect',
  roundrect: 'rect',
  pill: 'capsule',
  oval: 'ellipse',
  hexagon: 'polygon',
  badge: 'seal',
  callout: 'bubble',
  speech: 'bubble',
  tag: 'bubble',
  sunburst: 'burst',
  rays: 'burst',
  cog: 'gear',
  plus: 'cross',
  tick: 'check',
  x: 'xMark',
  donut: 'ring',
  pie: 'sector',
  sparkle: 'spark',
  bolt: 'lightning',
  drop: 'droplet',
  moon: 'crescent',
  location: 'pin',
  superellipse: 'squircle'
}

export function resolveShapeKind(kind: string): string | null {
  if (KINDS[kind]) return kind
  const k = String(kind ?? '')
  const hit = Object.keys(KINDS).find((n) => n.toLowerCase() === k.toLowerCase())
  if (hit) return hit
  return ALIASES[k.toLowerCase()] ?? null
}

const cache = new Map<string, PathData>()

/**
 * 生成形状路径（以 0,0 为中心，像素）。
 * box = 图层框（px）；len:true 的参数乘 unit；env.t = 片段秒数（blob 蠕动用）。认不出的 kind 返回空路径。
 */
export function shapePath(kind: string, params: Params, box: { w: number; h: number }, unitLen = 1, env: { t?: number } = {}): PathData {
  const name = resolveShapeKind(kind)
  if (!name) return { subs: [] }
  const def = KINDS[name]
  const usesTime = name === 'blob' && (Number(params.wobbleAmp ?? 0.05) !== 0)
  const key = `${name}|${box.w.toFixed(3)}|${box.h.toFixed(3)}|${unitLen}|${usesTime ? (env.t ?? 0).toFixed(4) : ''}|${JSON.stringify(params)}`
  const hit = cache.get(key)
  if (hit) return hit
  const r = reader({ ...params, __unit: 1 }, unitLen)
  const tag = name === 'bubble' && String(kind).toLowerCase() === 'tag' && params.pointer === undefined
  const path = def.gen(tag ? reader({ ...params, pointer: 'left', __unit: 1 }, unitLen) : r, box.w, box.h, { t: env.t ?? 0, raw: params })
  if (cache.size > 512) cache.clear()
  cache.set(key, path)
  return path
}

/** 参数校验（中文，AI 照着改） */
export function shapeIssues(kind: string, params: unknown): string[] {
  const name = resolveShapeKind(kind)
  if (!name) {
    const near = nearestNames(String(kind), Object.keys(KINDS), 5)
    return [`形状「${String(kind)}」不存在；最接近：${near.join(' / ')}。全部：${Object.keys(KINDS).join(' ')}`]
  }
  if (params === undefined || params === null) return []
  if (typeof params !== 'object' || Array.isArray(params)) return [`形状 ${name} 的参数要是对象`]
  const meta = KINDS[name].params
  const clean: Params = {}
  for (const [k, v] of Object.entries(params as Params)) if (!(k === 'radius' && Array.isArray(v)) && !(k === 'cornerRadius' && Array.isArray(v))) clean[k] = v
  return paramIssues(`shape ${name}`, clean, meta)
}

// ── 代码里直接用的像素级小工具 ───────────────────────────────────────

export function rectPath(w: number, h: number, r: number | readonly [number, number, number, number] = 0): PathData {
  return shapePath('rect', typeof r === 'number' ? { radius: r } : { radiusTL: r[0], radiusTR: r[1], radiusBR: r[2], radiusBL: r[3] }, { w, h }, 1)
}

export function ellipsePath(rx: number, ry: number): PathData {
  const b = new Builder()
  ellipseSub(b, rx, ry)
  return b.build()
}

export function polygonPath(n: number, r: number, cornerRadius = 0): PathData {
  return shapePath('polygon', { sides: n, cornerRadius }, { w: r * 2, h: r * 2 }, 1)
}

export function starPath(n: number, r: number, ratio = 0.5, cornerRadius = 0): PathData {
  return shapePath('star', { points: n, innerRatio: ratio, cornerRadius }, { w: r * 2, h: r * 2 }, 1)
}
