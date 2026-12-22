/**
 * 封面画布的吸附和测量（纯几何，不碰 store）。
 *
 * 全部用画布像素（= 导出像素）算，图层一律取轴对齐包围框（旋转过的取外接框）：
 * - 吸附：拖动 / 缩放时，图层的左 · 中 · 右、上 · 中 · 下贴到画布边缘 / 中线、其它图层的边和中线；
 * - 测量：选中图层到四周最近的图层（或画布边）的间距，量尺工具的长度和角度。
 *
 * 画到屏幕上的叠加层（参考线、间距线、标签）见 {@link drawCoverOverlay}，只画在编辑画布上，不进导出。
 */

import { coverLayerBox, type CoverSpec, type CoverSpecLayer } from './coverDraw'

export type CoverRect = { left: number; top: number; right: number; bottom: number }

/** 一条吸附参考线：axis=x 是竖线（x = pos，从 from 画到 to），axis=y 是横线 */
export type CoverGuide = { axis: 'x' | 'y'; pos: number; from: number; to: number }

/** 一段间距标注：从 (x1,y1) 到 (x2,y2)，标签写 label */
export type CoverGap = { x1: number; y1: number; x2: number; y2: number; label: string }

/** 叠加层要画的东西 */
export type CoverOverlay = {
  guides?: CoverGuide[]
  gaps?: CoverGap[]
  /** 正在变换 / 测量的图层框：旁边标宽高 */
  sizeBox?: CoverRect | null
  /** 量尺工具画出来的线 */
  ruler?: { x1: number; y1: number; x2: number; y2: number } | null
}

/** 图层的轴对齐包围框（画布像素；旋转过的取外接框） */
export function coverLayerRect(layer: CoverSpecLayer, W: number, H: number): CoverRect {
  const box = coverLayerBox(layer, W, H)
  const r = (box.rot * Math.PI) / 180
  const cos = Math.abs(Math.cos(r))
  const sin = Math.abs(Math.sin(r))
  const ex = box.hw * cos + box.hh * sin
  const ey = box.hw * sin + box.hh * cos
  return { left: box.cx - ex, top: box.cy - ey, right: box.cx + ex, bottom: box.cy + ey }
}

function shiftRect(rect: CoverRect, dx: number, dy: number): CoverRect {
  return { left: rect.left + dx, top: rect.top + dy, right: rect.right + dx, bottom: rect.bottom + dy }
}

/** 吸附目标线：pos = 坐标，span = 这条线在另一个方向上的范围（画参考线用） */
type SnapLine = { pos: number; from: number; to: number }
export type CoverSnapTargets = { xs: SnapLine[]; ys: SnapLine[] }

/** 除了 skipKey 以外所有看得见的图层的框 */
export function coverOtherRects(spec: CoverSpec, W: number, H: number, skipKey: string | null): CoverRect[] {
  const out: CoverRect[] = []
  for (const layer of spec.layers) {
    if (layer.key === skipKey || layer.visible === false) continue
    const rect = coverLayerRect(layer, W, H)
    if (!Number.isFinite(rect.left) || rect.right - rect.left < 1 || rect.bottom - rect.top < 1) continue
    out.push(rect)
  }
  return out
}

/** 吸附目标：画布四边 + 中线，其它图层的边和中线 */
export function coverSnapTargets(others: CoverRect[], W: number, H: number): CoverSnapTargets {
  const xs: SnapLine[] = [
    { pos: 0, from: 0, to: H },
    { pos: W / 2, from: 0, to: H },
    { pos: W, from: 0, to: H }
  ]
  const ys: SnapLine[] = [
    { pos: 0, from: 0, to: W },
    { pos: H / 2, from: 0, to: W },
    { pos: H, from: 0, to: W }
  ]
  for (const rect of others) {
    for (const pos of [rect.left, (rect.left + rect.right) / 2, rect.right]) xs.push({ pos, from: rect.top, to: rect.bottom })
    for (const pos of [rect.top, (rect.top + rect.bottom) / 2, rect.bottom]) ys.push({ pos, from: rect.left, to: rect.right })
  }
  return { xs, ys }
}

/** 落在 rect 上、对得上目标线的参考线（容差 0.5 像素） */
function guidesFor(rect: CoverRect, targets: CoverSnapTargets, edgesOnly = false): CoverGuide[] {
  const guides: CoverGuide[] = []
  const xPoints = edgesOnly ? [rect.left, rect.right] : [rect.left, (rect.left + rect.right) / 2, rect.right]
  const yPoints = edgesOnly ? [rect.top, rect.bottom] : [rect.top, (rect.top + rect.bottom) / 2, rect.bottom]
  for (const line of targets.xs) {
    if (!xPoints.some((p) => Math.abs(p - line.pos) < 0.5)) continue
    guides.push({ axis: 'x', pos: line.pos, from: Math.min(line.from, rect.top), to: Math.max(line.to, rect.bottom) })
  }
  for (const line of targets.ys) {
    if (!yPoints.some((p) => Math.abs(p - line.pos) < 0.5)) continue
    guides.push({ axis: 'y', pos: line.pos, from: Math.min(line.from, rect.left), to: Math.max(line.to, rect.right) })
  }
  return guides
}

/** 一个方向上离目标线最近的偏移（超过 threshold 返回 null） */
function nearestOffset(points: number[], lines: SnapLine[], threshold: number): number | null {
  let best: number | null = null
  for (const p of points) {
    for (const line of lines) {
      const off = line.pos - p
      if (Math.abs(off) <= threshold && (best === null || Math.abs(off) < Math.abs(best))) best = off
    }
  }
  return best
}

/**
 * 平移吸附：原始框 origin 按 (dx, dy) 挪过去以后，左 · 中 · 右 / 上 · 中 · 下哪条离目标线最近就贴过去。
 * lockX / lockY = 这个方向被 Shift 锁住了（不动，也不吸）。
 */
export function coverSnapMove(
  origin: CoverRect,
  dx: number,
  dy: number,
  targets: CoverSnapTargets,
  threshold: number,
  lock: { x?: boolean; y?: boolean } = {}
): { dx: number; dy: number; guides: CoverGuide[] } {
  const moved = shiftRect(origin, dx, dy)
  const offX = lock.x ? null : nearestOffset([moved.left, (moved.left + moved.right) / 2, moved.right], targets.xs, threshold)
  const offY = lock.y ? null : nearestOffset([moved.top, (moved.top + moved.bottom) / 2, moved.bottom], targets.ys, threshold)
  const nx = dx + (offX ?? 0)
  const ny = dy + (offY ?? 0)
  const final = shiftRect(origin, nx, ny)
  const guides = guidesFor(final, targets).filter((guide) => (guide.axis === 'x' ? offX !== null : offY !== null))
  return { dx: nx, dy: ny, guides }
}

/**
 * 缩放时不动的那个点（和 coverScalePatch 的口径一致）：
 * 图片 / 形状是框中心，文字是 x / y（左 / 右对齐时钉住的那条边），贴纸 / 动效是锚点，画笔是笔迹点的平均位置。
 */
export function coverScalePivot(layer: CoverSpecLayer, W: number, H: number): { x: number; y: number } {
  switch (layer.kind) {
    case 'sticker':
    case 'motion': {
      const x = Number(layer.params.x ?? 0)
      const y = Number(layer.params.y ?? 0)
      return { x: W / 2 + (Number.isFinite(x) ? x : 0) * W, y: H / 2 + (Number.isFinite(y) ? y : 0) * H }
    }
    case 'brush': {
      const n = Math.max(1, layer.points.length)
      let sx = 0
      let sy = 0
      for (const [x, y] of layer.points) {
        sx += x
        sy += y
      }
      return { x: (sx / n) * W, y: (sy / n) * H }
    }
    default:
      return { x: layer.x * W, y: layer.y * H }
  }
}

/** 绕 pivot 缩放 f 倍以后的框 */
function scaleRect(rect: CoverRect, pivot: { x: number; y: number }, f: number): CoverRect {
  return {
    left: pivot.x - (pivot.x - rect.left) * f,
    right: pivot.x + (rect.right - pivot.x) * f,
    top: pivot.y - (pivot.y - rect.top) * f,
    bottom: pivot.y + (rect.bottom - pivot.y) * f
  }
}

/**
 * 等比缩放吸附（绕 pivot）：缩放后哪条边离目标线最近，就把倍数调到正好贴上。只吸边。
 */
export function coverSnapScale(
  origin: CoverRect,
  pivot: { x: number; y: number },
  factor: number,
  targets: CoverSnapTargets,
  threshold: number
): { factor: number; guides: CoverGuide[] } {
  let chosen = factor
  let bestDiff = Infinity
  /** [边到 pivot 的距离（带方向：+1 = 在 pivot 的正方向那边）, pivot 坐标, 目标线] */
  const edges: Array<[number, number, number, SnapLine[]]> = [
    [pivot.x - origin.left, -1, pivot.x, targets.xs],
    [origin.right - pivot.x, 1, pivot.x, targets.xs],
    [pivot.y - origin.top, -1, pivot.y, targets.ys],
    [origin.bottom - pivot.y, 1, pivot.y, targets.ys]
  ]
  for (const [reach, dir, center, lines] of edges) {
    if (reach < 1) continue
    for (const line of lines) {
      const toLine = (line.pos - center) * dir
      if (toLine < 1) continue
      const f = toLine / reach
      const diff = Math.abs(f - factor) * reach
      if (diff <= threshold && diff < bestDiff) {
        bestDiff = diff
        chosen = f
      }
    }
  }
  if (!Number.isFinite(bestDiff)) return { factor, guides: [] }
  return { factor: chosen, guides: guidesFor(scaleRect(origin, pivot, chosen), targets, true) }
}

function px(value: number): string {
  return `${Math.round(value)}`
}

/**
 * 选中框到四周的间距：每个方向找最近的、在另一个方向上有重叠的图层；没有就量到画布边。
 * 和选中框重叠的图层不算（量不出正的间距）。
 */
export function coverGaps(rect: CoverRect, others: CoverRect[], W: number, H: number): CoverGap[] {
  const gaps: CoverGap[] = []
  const overlapY = (o: CoverRect): boolean => o.top < rect.bottom && o.bottom > rect.top
  const overlapX = (o: CoverRect): boolean => o.left < rect.right && o.right > rect.left
  const midY = (o: CoverRect | null): number =>
    o ? (Math.max(o.top, rect.top) + Math.min(o.bottom, rect.bottom)) / 2 : (rect.top + rect.bottom) / 2
  const midX = (o: CoverRect | null): number =>
    o ? (Math.max(o.left, rect.left) + Math.min(o.right, rect.right)) / 2 : (rect.left + rect.right) / 2

  let left: CoverRect | null = null
  let right: CoverRect | null = null
  let up: CoverRect | null = null
  let down: CoverRect | null = null
  for (const o of others) {
    if (overlapY(o)) {
      if (o.right <= rect.left + 0.5 && (!left || o.right > left.right)) left = o
      if (o.left >= rect.right - 0.5 && (!right || o.left < right.left)) right = o
    }
    if (overlapX(o)) {
      if (o.bottom <= rect.top + 0.5 && (!up || o.bottom > up.bottom)) up = o
      if (o.top >= rect.bottom - 0.5 && (!down || o.top < down.top)) down = o
    }
  }
  const push = (gap: CoverGap, length: number): void => {
    if (length >= 1) gaps.push({ ...gap, label: px(length) })
  }
  const lx = left ? left.right : 0
  push({ x1: lx, y1: midY(left), x2: rect.left, y2: midY(left), label: '' }, rect.left - lx)
  const rx = right ? right.left : W
  push({ x1: rect.right, y1: midY(right), x2: rx, y2: midY(right), label: '' }, rx - rect.right)
  const uy = up ? up.bottom : 0
  push({ x1: midX(up), y1: uy, x2: midX(up), y2: rect.top, label: '' }, rect.top - uy)
  const dy = down ? down.top : H
  push({ x1: midX(down), y1: rect.bottom, x2: midX(down), y2: dy, label: '' }, dy - rect.bottom)
  return gaps
}

/** 量尺读数：长度 · 角度 · Δx Δy */
export function coverRulerLabel(ruler: { x1: number; y1: number; x2: number; y2: number }): string {
  const dx = ruler.x2 - ruler.x1
  const dy = ruler.y2 - ruler.y1
  const length = Math.hypot(dx, dy)
  const angle = (Math.atan2(-dy, dx) * 180) / Math.PI
  return `${px(length)} px · ${angle.toFixed(1)}° · Δx ${px(dx)} Δy ${px(dy)}`
}

const GUIDE_COLOR = '#ff2bd6'
const GAP_COLOR = '#ff6a3d'
const RULER_COLOR = '#2bd9ff'

/** 带底色的小标签，(x, y) 是标签中心 */
function drawTag(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, s: number, color: string, W: number, H: number): void {
  ctx.font = `600 ${11 * s}px system-ui, sans-serif`
  const w = ctx.measureText(text).width + 8 * s
  const h = 16 * s
  const left = Math.max(1, Math.min(W - w - 1, x - w / 2))
  const top = Math.max(1, Math.min(H - h - 1, y - h / 2))
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.roundRect(left, top, w, h, 3 * s)
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, left + w / 2, top + h / 2 + 0.5 * s)
}

/** 线段两头的短竖杠（工字形），表示量的是这一段 */
function drawSpan(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, s: number): void {
  const len = Math.hypot(x2 - x1, y2 - y1) || 1
  const nx = (-(y2 - y1) / len) * 4 * s
  const ny = ((x2 - x1) / len) * 4 * s
  ctx.beginPath()
  ctx.moveTo(x1, y1)
  ctx.lineTo(x2, y2)
  ctx.moveTo(x1 - nx, y1 - ny)
  ctx.lineTo(x1 + nx, y1 + ny)
  ctx.moveTo(x2 - nx, y2 - ny)
  ctx.lineTo(x2 + nx, y2 + ny)
  ctx.stroke()
}

/**
 * 把参考线 / 间距 / 宽高 / 量尺画到编辑画布上。
 * s = 一个屏幕像素合多少画布像素（画布按 CSS 缩放显示，线宽、字号按它折算，缩放后看起来一样粗）。
 */
export function drawCoverOverlay(ctx: CanvasRenderingContext2D, overlay: CoverOverlay, W: number, H: number, s: number): void {
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.lineWidth = Math.max(1, s)
  ctx.setLineDash([])

  ctx.strokeStyle = GUIDE_COLOR
  for (const guide of overlay.guides ?? []) {
    ctx.beginPath()
    if (guide.axis === 'x') {
      const x = Math.max(ctx.lineWidth / 2, Math.min(W - ctx.lineWidth / 2, guide.pos))
      ctx.moveTo(x, guide.from)
      ctx.lineTo(x, guide.to)
    } else {
      const y = Math.max(ctx.lineWidth / 2, Math.min(H - ctx.lineWidth / 2, guide.pos))
      ctx.moveTo(guide.from, y)
      ctx.lineTo(guide.to, y)
    }
    ctx.stroke()
  }

  ctx.strokeStyle = GAP_COLOR
  for (const gap of overlay.gaps ?? []) {
    ctx.setLineDash([4 * s, 3 * s])
    ctx.beginPath()
    ctx.moveTo(gap.x1, gap.y1)
    ctx.lineTo(gap.x2, gap.y2)
    ctx.stroke()
    ctx.setLineDash([])
    drawSpan(ctx, gap.x1, gap.y1, gap.x2, gap.y2, s)
    drawTag(ctx, gap.label, (gap.x1 + gap.x2) / 2, (gap.y1 + gap.y2) / 2, s, GAP_COLOR, W, H)
  }

  const box = overlay.sizeBox
  if (box) {
    const label = `${px(box.right - box.left)} × ${px(box.bottom - box.top)}`
    drawTag(ctx, label, (box.left + box.right) / 2, box.bottom + 14 * s, s, GUIDE_COLOR, W, H)
  }

  const ruler = overlay.ruler
  if (ruler && Math.hypot(ruler.x2 - ruler.x1, ruler.y2 - ruler.y1) >= 1) {
    ctx.strokeStyle = RULER_COLOR
    ctx.lineWidth = Math.max(1, 1.5 * s)
    drawSpan(ctx, ruler.x1, ruler.y1, ruler.x2, ruler.y2, s * 1.5)
    drawTag(ctx, coverRulerLabel(ruler), (ruler.x1 + ruler.x2) / 2, (ruler.y1 + ruler.y2) / 2 - 14 * s, s, '#167f99', W, H)
  }
  ctx.restore()
}
