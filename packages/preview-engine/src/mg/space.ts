/**
 * 2.5D：透视卡片（rotateX / rotateY / rotateZ / z，真透视）、四角透视、网格变形（波浪 / 旗帜 / 鼓起 / 收缩 / 扭转 / 拱形 / 涟漪）。
 *
 * 做法一致：内容先画进离屏面（与 ctx 同一用户坐标系，alpha=1），再把面上的一块区域（box，设备像素）切成网格，
 * 每个格点算出目标位置，用 mesh.ts 的仿射三角形贴回去，最后以单位变换整体合成。
 * - 单轴旋转（只有 rotateX 或只有 rotateY）用「条带」：N×1 网格，每条在透视下是精确的梯形近似，最省。
 * - 双轴 / 带 z 用 8×8（可调）网格。镜头在 +z 方向，焦距缺省 1.389 × 画布宽（AE 50mm），z 为正靠近镜头。
 * - 背面：旋转后平面法线背离镜头即背面；backface:'hidden' 时不画（翻牌换面用）。
 *
 * 来源：99b §21–24（three 2.5D 相机 / 卡片翻转、Gemini 条带伪 3D、Pixi 网格与透视、Remotion warpPath，报告 04、08、23、25）。
 */

import type { Box, Pt } from './types'
import { canUseSurfaces, acquireSurface, releaseSurface, type Surface } from './surface'
import { drawMesh, cornerPinMap, quadIsConvex } from './mesh'

export interface Card3D {
  /** 度 */
  rotateX?: number
  rotateY?: number
  rotateZ?: number
  /** 设备像素，正 = 靠近镜头 */
  z?: number
  /** 焦距（设备像素），缺省 1.389 × 画布宽 */
  perspective?: number
  /** 旋转轴心（设备像素） */
  cx: number
  cy: number
  backface?: 'visible' | 'hidden'
  /** 侧向时压暗（0..1，缺省 0.35） */
  shade?: number
}

/** 透视投影：相机在 +z 的焦距 f 处，z=0 平面 1:1 */
export function project(x: number, y: number, z: number, f: number, cx: number, cy: number): { x: number; y: number; s: number } | null {
  const den = f - z
  if (den <= 0.05 * f) return null
  const s = f / den
  return { x: cx + x * s, y: cy + y * s, s }
}

/**
 * 按 CSS 的约定旋转一个点（y 向下、z 朝向观众；等价于 `rotateY() rotateX() rotateZ()`，即 three 的 'YXZ'）：
 * rotateZ 正 = 顺时针；rotateX 正 = 上边向后倒；rotateY 正 = 右边向后转。
 */
export function rotate3(x: number, y: number, z: number, rxDeg: number, ryDeg: number, rzDeg: number): [number, number, number] {
  const rx = (rxDeg * Math.PI) / 180
  const ry = (ryDeg * Math.PI) / 180
  const rz = (rzDeg * Math.PI) / 180
  const x1 = x * Math.cos(rz) - y * Math.sin(rz)
  const y1 = x * Math.sin(rz) + y * Math.cos(rz)
  const y2 = y1 * Math.cos(rx) - z * Math.sin(rx)
  const z2 = y1 * Math.sin(rx) + z * Math.cos(rx)
  const x3 = x1 * Math.cos(ry) + z2 * Math.sin(ry)
  const z3 = -x1 * Math.sin(ry) + z2 * Math.cos(ry)
  return [x3, y2, z3]
}

/** 旋转后平面法线的 z 分量（>0 朝向镜头 = 正面） */
export function facing(rxDeg: number, ryDeg: number): number {
  return Math.cos((rxDeg * Math.PI) / 180) * Math.cos((ryDeg * Math.PI) / 180)
}

/** 在 ctx 当前变换前面（设备空间）再乘一个仿射：M' = A · M */
function preTransform(ctx: CanvasRenderingContext2D, a: number, b: number, c: number, d: number, e: number, f: number): void {
  const m = ctx.getTransform()
  ctx.setTransform(a * m.a + c * m.b, b * m.a + d * m.b, a * m.c + c * m.d, b * m.c + d * m.d, a * m.e + c * m.f + e, b * m.e + d * m.f + f)
}

function clampBox(b: Box, W: number, H: number): Box {
  const x = Math.max(0, Math.floor(b.x))
  const y = Math.max(0, Math.floor(b.y))
  return { x, y, w: Math.max(0, Math.min(W, Math.ceil(b.x + b.w)) - x), h: Math.max(0, Math.min(H, Math.ceil(b.y + b.h)) - y) }
}

/**
 * 把一块离屏内容按网格映射贴回 ctx（单位变换、先画进中间面再合成，避免三角形接缝半透明叠加）。
 * shade = 整体压暗量：画完网格后一次性 source-atop 盖一层（逐格盖会在格子边缘留下亮线）。
 */
function meshComposite(ctx: CanvasRenderingContext2D, src: Surface, box: Box, cols: number, rows: number, map: (u: number, v: number) => Pt | null, shade = 0): void {
  const W = ctx.canvas.width
  const H = ctx.canvas.height
  const out = acquireSurface(W, H)
  try {
    drawMesh(out.ctx, src.canvas, box, cols, rows, map)
    if (shade > 0.004) {
      out.ctx.globalCompositeOperation = 'source-atop'
      out.ctx.fillStyle = `rgba(0,0,0,${Math.min(0.9, shade).toFixed(3)})`
      out.ctx.fillRect(0, 0, W, H)
      out.ctx.globalCompositeOperation = 'source-over'
    }
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.drawImage(out.canvas, 0, 0, W, H, 0, 0, W, H)
    ctx.restore()
  } finally {
    releaseSurface(out)
  }
}

/**
 * 透视卡片：draw 在 ctx 当前坐标系里画内容，整体绕 (cx, cy)（设备像素）做 3D 旋转后投影回画面。
 * o.box = 内容所在的设备像素区域（缺省整张画布；给小一点更快、网格更密）。
 */
export function draw3D(
  ctx: CanvasRenderingContext2D,
  draw: (c: CanvasRenderingContext2D) => void,
  card: Card3D,
  o: { box?: Box; detail?: number; mode?: 'auto' | 'fake' | 'strips' | 'mesh' } = {}
): void {
  const rx = card.rotateX ?? 0
  const ry = card.rotateY ?? 0
  const rz = card.rotateZ ?? 0
  const z = card.z ?? 0
  const rzr = (rz * Math.PI) / 180
  const nz = facing(rx, ry)
  if (card.backface === 'hidden' && nz < 0) return
  const flat = Math.abs(rx) < 0.01 && Math.abs(ry) < 0.01 && Math.abs(z) < 0.01
  const W = ctx.canvas.width
  const H = ctx.canvas.height
  const f = card.perspective && card.perspective > 0 ? card.perspective : 1.389 * W
  if (flat || o.mode === 'fake' || !canUseSurfaces()) {
    // 平面（或退化模式）：绕轴心的 2D 旋转 + 余弦压缩 + z 缩放
    const zs = f / Math.max(0.05 * f, f - z)
    const sx = Math.cos((ry * Math.PI) / 180) * zs
    const sy = Math.cos((rx * Math.PI) / 180) * zs
    const c = Math.cos(rzr)
    const s = Math.sin(rzr)
    ctx.save()
    preTransform(ctx, c * sx, s * sx, -s * sy, c * sy, card.cx - (c * sx * card.cx - s * sy * card.cy), card.cy - (s * sx * card.cx + c * sy * card.cy))
    draw(ctx)
    ctx.restore()
    return
  }
  const src = acquireSurface(W, H)
  try {
    src.ctx.setTransform(ctx.getTransform())
    draw(src.ctx)
    src.ctx.setTransform(1, 0, 0, 1, 0, 0)
    const box = clampBox(o.box ?? { x: 0, y: 0, w: W, h: H }, W, H)
    if (box.w <= 0 || box.h <= 0) return
    const onlyY = Math.abs(rx) < 0.01 && Math.abs(rz) < 0.01
    const onlyX = Math.abs(ry) < 0.01 && Math.abs(rz) < 0.01
    const detail = Math.max(2, Math.min(48, Math.round(o.detail ?? 10)))
    let cols = detail
    let rows = detail
    if (o.mode !== 'mesh' && (onlyY || onlyX)) {
      // 条带：单轴旋转时每条竖（横）带在透视下是梯形，N×1 网格已足够精确
      const extent = onlyY ? box.w * Math.abs(Math.sin((ry * Math.PI) / 180)) : box.h * Math.abs(Math.sin((rx * Math.PI) / 180))
      const n = Math.max(8, Math.min(96, Math.ceil(extent / 6)))
      cols = onlyY ? n : 1
      rows = onlyY ? 1 : n
    }
    const map = (u: number, v: number): Pt | null => {
      const [X, Y, Z] = rotate3(box.x + u * box.w - card.cx, box.y + v * box.h - card.cy, 0, rx, ry, rz)
      const p = project(X, Y, Z + z, f, card.cx, card.cy)
      return p ? { x: p.x, y: p.y } : null
    }
    meshComposite(ctx, src, box, cols, rows, map, (card.shade ?? 0.35) * (1 - Math.abs(nz)))
  } finally {
    releaseSurface(src)
  }
}

/** 四角透视：把 box（设备像素）里的内容贴到四边形 corners（TL TR BR BL，设备像素）上 */
export function drawCornerPin(ctx: CanvasRenderingContext2D, draw: (c: CanvasRenderingContext2D) => void, corners: readonly [Pt, Pt, Pt, Pt], box: Box, detail = 12): boolean {
  if (!quadIsConvex(corners) || !canUseSurfaces()) {
    draw(ctx)
    return false
  }
  const W = ctx.canvas.width
  const H = ctx.canvas.height
  const src = acquireSurface(W, H)
  try {
    src.ctx.setTransform(ctx.getTransform())
    draw(src.ctx)
    src.ctx.setTransform(1, 0, 0, 1, 0, 0)
    const b = clampBox(box, W, H)
    if (b.w <= 0 || b.h <= 0) return false
    const map = cornerPinMap(corners)
    // 平行四边形时仿射就精确，一格即可
    const para = Math.abs(corners[0].x + corners[2].x - corners[1].x - corners[3].x) < 0.5 && Math.abs(corners[0].y + corners[2].y - corners[1].y - corners[3].y) < 0.5
    const n = para ? 1 : Math.max(2, Math.min(32, Math.round(detail)))
    // box 被裁到画布内时，映射也要按原 box 的比例换算
    const u0 = (b.x - box.x) / box.w
    const v0 = (b.y - box.y) / box.h
    const du = b.w / box.w
    const dv = b.h / box.h
    meshComposite(ctx, src, b, n, n, (u, v) => map(u0 + u * du, v0 + v * dv))
    return true
  } finally {
    releaseSurface(src)
  }
}

// ── 网格变形 ────────────────────────────────────────────────────────

export interface WarpSpec {
  kind: 'wave' | 'flag' | 'bulge' | 'pinch' | 'twist' | 'arc' | 'ripple'
  /** 幅度：wave / flag / ripple = 框高的比例；bulge / pinch = −1..1；twist = 度；arc = 弯曲量（1 = 半圆） */
  amount?: number
  /** 波长（框宽的比例） */
  wavelength?: number
  /** 每秒几个周期（流动速度） */
  speed?: number
  phase?: number
  axis?: 'x' | 'y'
  /** 旗帜固定的一边 */
  pole?: 'left' | 'right'
  /** 作用半径（框短边的比例） */
  radius?: number
  /** 中心（框内比例 [0..1, 0..1]） */
  center?: readonly [number, number]
  /** 网格密度（缺省 16） */
  detail?: number
}

type WP = { def: unknown; min?: number; max?: number; doc: string }
const wp = (def: unknown, doc: string, min?: number, max?: number): WP => ({ def, doc, min, max })

/** 变形目录（中文名 + 给 AI 的说明 + 参数） */
export const WARP_KINDS: Record<WarpSpec['kind'], { label: string; doc: string; params: Record<string, WP> }> = {
  wave: { label: '波浪', doc: 'Travelling sine wave across the layer (water / heat / flowing ribbon). amount = fraction of height.', params: { amount: wp(0.06, '振幅（框高比例）', 0, 1), wavelength: wp(0.5, '波长（框宽比例）', 0.02, 5), speed: wp(1, '流速（周期/秒）', -10, 10), axis: wp('x', '沿 x 传播 / y') } },
  flag: { label: '旗帜飘动', doc: 'Waving banner fixed at one side (pole left|right); amplitude grows away from the pole.', params: { amount: wp(0.08, '振幅（框高比例）', 0, 1), wavelength: wp(0.6, '波长（框宽比例）', 0.05, 5), speed: wp(1.2, '速度', -10, 10), pole: wp('left', 'left / right') } },
  bulge: { label: '鼓起', doc: 'Magnifies the centre (amount 0..1); animate amount for a punch/zoom accent.', params: { amount: wp(0.4, '强度 −1..1', -1, 1), radius: wp(0.5, '半径（框短边比例）', 0.05, 2), center: wp([0.5, 0.5], '中心（框内比例）') } },
  pinch: { label: '收缩', doc: 'Pinches toward the centre (inverse of bulge).', params: { amount: wp(0.4, '强度 0..1', 0, 1), radius: wp(0.5, '半径（框短边比例）', 0.05, 2), center: wp([0.5, 0.5], '中心') } },
  twist: { label: '扭转', doc: 'Swirls around the centre by amount degrees (falls off with radius).', params: { amount: wp(60, '角度（度）', -720, 720), radius: wp(0.6, '半径（框短边比例）', 0.05, 3), center: wp([0.5, 0.5], '中心') } },
  arc: { label: '拱形', doc: 'Bends the layer along an arc (titles / banners); amount 0.3–0.8; negative bends down.', params: { amount: wp(0.5, '弯曲（1 = 半圆）', -1.5, 1.5) } },
  ripple: { label: '涟漪', doc: 'Radial water ripple moving outward from the centre.', params: { amount: wp(0.03, '振幅（框高比例）', 0, 0.5), wavelength: wp(0.15, '波长（框宽比例）', 0.02, 2), speed: wp(1.5, '速度', -10, 10), center: wp([0.5, 0.5], '中心') } }
}

export function warpIssues(w: unknown): string[] {
  if (w === undefined || w === null) return []
  if (typeof w !== 'object' || Array.isArray(w)) return ['warp 要是 { kind, ...参数 } 对象，例如 { "kind": "flag", "amount": 0.08 }']
  const spec = w as Record<string, unknown>
  const kind = String(spec.kind ?? spec.type ?? '')
  const def = (WARP_KINDS as Record<string, { params: Record<string, WP> }>)[kind]
  if (!def) return [`warp.kind「${kind}」不存在；可用：${Object.keys(WARP_KINDS).join(' / ')}`]
  const out: string[] = []
  for (const [k, v] of Object.entries(spec)) {
    if (k === 'kind' || k === 'type' || k === 'detail' || k === 'phase') continue
    const m = def.params[k]
    if (!m) out.push(`warp（${kind}）没有参数「${k}」；可用：${Object.keys(def.params).join(', ')}, detail`)
    else if (typeof v === 'number' && ((m.min !== undefined && v < m.min) || (m.max !== undefined && v > m.max))) out.push(`warp.${k}=${v} 超出范围 ${m.min}..${m.max}`)
  }
  return out
}

const n0 = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : d)

/** 变形映射：框 box 内的点 (x, y)（像素）→ 变形后的位置；t = 秒（流动类效果用） */
export function warpPoint(w: WarpSpec, x: number, y: number, box: Box, t: number): Pt {
  const kind = w.kind
  const d = WARP_KINDS[kind]?.params ?? {}
  const amount = n0(w.amount, n0(d.amount?.def, 0))
  const lambda = Math.max(0.01, n0(w.wavelength, n0(d.wavelength?.def, 0.5)))
  const speed = n0(w.speed, n0(d.speed?.def, 1))
  const phase = n0(w.phase, 0)
  const xn = (x - box.x) / (box.w || 1)
  const yn = (y - box.y) / (box.h || 1)
  const cx = box.x + (w.center ? n0(w.center[0], 0.5) : 0.5) * box.w
  const cy = box.y + (w.center ? n0(w.center[1], 0.5) : 0.5) * box.h
  const R = Math.max(1, n0(w.radius, n0(d.radius?.def, 0.5)) * Math.min(box.w, box.h))
  switch (kind) {
    case 'wave': {
      if (w.axis === 'y') return { x: x + amount * box.w * Math.sin(2 * Math.PI * (yn / lambda - speed * t + phase)), y }
      return { x, y: y + amount * box.h * Math.sin(2 * Math.PI * (xn / lambda - speed * t + phase)) }
    }
    case 'flag': {
      const k = w.pole === 'right' ? 1 - xn : xn
      return { x, y: y + amount * box.h * k * Math.sin(2 * Math.PI * (xn / lambda - speed * t + phase)) }
    }
    case 'bulge':
    case 'pinch': {
      const a = kind === 'pinch' ? -Math.abs(amount) : amount
      const dx = x - cx
      const dy = y - cy
      const r = Math.hypot(dx, dy)
      if (r >= R || r < 1e-9) return { x, y }
      const s = 1 + a * (1 - (r / R) * (r / R))
      return { x: cx + dx * s, y: cy + dy * s }
    }
    case 'twist': {
      const dx = x - cx
      const dy = y - cy
      const r = Math.hypot(dx, dy)
      if (r >= R) return { x, y }
      const ang = ((amount * Math.PI) / 180) * (1 - r / R) * (1 - r / R)
      return { x: cx + dx * Math.cos(ang) - dy * Math.sin(ang), y: cy + dx * Math.sin(ang) + dy * Math.cos(ang) }
    }
    case 'arc': {
      if (Math.abs(amount) < 1e-4) return { x, y }
      const Ra = box.w / (amount * Math.PI)
      const th = (xn - 0.5) * amount * Math.PI
      const r = Ra - (y - cy)
      return { x: cx + r * Math.sin(th), y: cy + Ra - r * Math.cos(th) }
    }
    case 'ripple': {
      const dx = x - cx
      const dy = y - cy
      const r = Math.hypot(dx, dy)
      if (r < 1e-6) return { x, y }
      const fall = Math.max(0, 1 - r / Math.hypot(box.w, box.h))
      const off = amount * box.h * fall * Math.sin(2 * Math.PI * (r / (lambda * box.w) - speed * t + phase))
      return { x: x + (dx / r) * off, y: y + (dy / r) * off }
    }
    default:
      return { x, y }
  }
}

/** 网格变形：把 box（设备像素）里的内容按 warp 变形后贴回（t = 秒） */
export function drawWarped(ctx: CanvasRenderingContext2D, draw: (c: CanvasRenderingContext2D) => void, w: WarpSpec, box: Box, t: number): void {
  if (!canUseSurfaces() || !WARP_KINDS[w.kind]) {
    draw(ctx)
    return
  }
  const W = ctx.canvas.width
  const H = ctx.canvas.height
  const src = acquireSurface(W, H)
  try {
    src.ctx.setTransform(ctx.getTransform())
    draw(src.ctx)
    src.ctx.setTransform(1, 0, 0, 1, 0, 0)
    const b = clampBox(box, W, H)
    if (b.w <= 0 || b.h <= 0) return
    const n = Math.max(2, Math.min(48, Math.round(w.detail ?? 16)))
    meshComposite(ctx, src, b, n, n, (u, v) => warpPoint(w, b.x + u * b.w, b.y + v * b.h, box, t))
  } finally {
    releaseSurface(src)
  }
}
