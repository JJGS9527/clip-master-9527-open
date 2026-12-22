/**
 * 3D合成的遮罩形状（2D「遮罩」节点、「平面分割」节点共用）：预设形状和钢笔画的路径都是一串贝塞尔点。
 *
 * 坐标：图的像素，Y 往下（和 2D 画面一样），原点在图的正中间。形状自己的点相对形状中心、没转、没缩放；
 * 摆到图上 = 中心 + 旋转（顺时针为正）·（缩放 × 点）。
 *
 * 预设形状（矩形、椭圆、多边形、星形、心形）也先换成贝塞尔点再画：「转成自定义路径」出来的点画出来一模一样。
 * 这里全是纯函数（不碰画布）：求值、合成、视口里的钢笔工具都用它。
 */

export type MaskVertex = {
  x: number
  y: number
  /** 进来那一侧的控制柄（相对这个点；0, 0 = 没有柄，这一段在这头是直的） */
  ix: number
  iy: number
  /** 出去那一侧的控制柄（相对这个点） */
  ox: number
  oy: number
  /** 平滑点：两个柄连着（拖一个，另一个跟着转到正对面）；false = 尖角（两个柄各管各的） */
  smooth: boolean
}

/** 一条路径：closed = 闭合（只有闭合的才围出形状；没闭合的是还在画的那条） */
export type MaskContour = { closed: boolean; points: MaskVertex[] }

export const MASK_SHAPE_IDS = ['rect', 'ellipse', 'polygon', 'star', 'heart', 'path'] as const
export type MaskShapeKind = (typeof MASK_SHAPE_IDS)[number]

/** 求值给合成的形状（这一帧的） */
export type MaskShape = {
  kind: MaskShapeKind
  /** 形状的点（相对中心、没转、没缩放）；画的时候只画闭合的 */
  contours: MaskContour[]
  /** 中心：相对图正中间的像素，Y 往下 */
  center: [number, number]
  /** 旋转（度，顺时针为正） */
  rotation: number
  /** 缩放（1 = 原大；预设形状的宽高已经算进点里了，这里是 1） */
  scale: number
  /** 羽化（像素）：边缘往里、往外各软大约这么多 */
  feather: number
  /** 扩展（像素）：正数往外长，负数往里缩 */
  expand: number
}

/** 形状摆在图上的那部分（中心、旋转、缩放） */
export type MaskPlacement = Pick<MaskShape, 'center' | 'rotation' | 'scale'>

/** 一段三次贝塞尔：x0, y0, x1, y1, x2, y2, x3, y3 */
export type Bezier = [number, number, number, number, number, number, number, number]

const DEG = Math.PI / 180
/** 四段三次贝塞尔拼圆：控制柄长 = 半径 × 这个数（半径误差万分之三） */
export const MASK_KAPPA = 0.5522847498307936

const clamp = (value: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, value))

export function maskVertex(x: number, y: number, ix = 0, iy = 0, ox = 0, oy = 0, smooth = false): MaskVertex {
  return { x, y, ix, iy, ox, oy, smooth }
}

/** 闭合、至少两个点的路径（画遮罩时只画这些） */
export function closedContours(contours: readonly MaskContour[]): MaskContour[] {
  return contours.filter((contour) => contour.closed && contour.points.length >= 2)
}

// ── 预设形状 ──

export type MaskPresetOptions = {
  /** 矩形的圆角（像素） */
  round: number
  /** 多边形的边数 */
  sides: number
  /** 星形的角数 */
  corners: number
  /** 星形的内径（0..1，相对外径） */
  inner: number
}

/** 相邻的两个点重合（圆角大到边长为 0、首尾接上）：并成一个平滑点，柄各取一边 */
function mergeCoincident(points: MaskVertex[]): MaskVertex[] {
  const out: MaskVertex[] = []
  for (const p of points) {
    const last = out[out.length - 1]
    if (last && Math.hypot(p.x - last.x, p.y - last.y) < 1e-6) out[out.length - 1] = { ...last, ox: p.ox, oy: p.oy, smooth: true }
    else out.push({ ...p })
  }
  if (out.length > 1) {
    const first = out[0] as MaskVertex
    const last = out[out.length - 1] as MaskVertex
    if (Math.hypot(first.x - last.x, first.y - last.y) < 1e-6) {
      out[0] = { ...first, ix: last.ix, iy: last.iy, smooth: true }
      out.pop()
    }
  }
  return out
}

/** 矩形 / 圆角矩形（圆角最大到短边一半：胶囊、圆） */
function rectContour(rx: number, ry: number, round: number): MaskContour {
  const r = Math.max(0, Math.min(round, rx, ry))
  if (r < 1e-6) return { closed: true, points: [maskVertex(-rx, -ry), maskVertex(rx, -ry), maskVertex(rx, ry), maskVertex(-rx, ry)] }
  const k = MASK_KAPPA * r
  // 从上边的起点开始顺时针（Y 往下看）：每个圆角两头各一个点，柄沿着边
  const points = [
    maskVertex(-rx + r, -ry, -k, 0, 0, 0),
    maskVertex(rx - r, -ry, 0, 0, k, 0),
    maskVertex(rx, -ry + r, 0, -k, 0, 0),
    maskVertex(rx, ry - r, 0, 0, 0, k),
    maskVertex(rx - r, ry, k, 0, 0, 0),
    maskVertex(-rx + r, ry, 0, 0, -k, 0),
    maskVertex(-rx, ry - r, 0, k, 0, 0),
    maskVertex(-rx, -ry + r, 0, 0, 0, -k)
  ]
  return { closed: true, points: mergeCoincident(points) }
}

function ellipseContour(rx: number, ry: number): MaskContour {
  const kx = MASK_KAPPA * rx
  const ky = MASK_KAPPA * ry
  return {
    closed: true,
    points: [
      maskVertex(0, -ry, -kx, 0, kx, 0, true),
      maskVertex(rx, 0, 0, -ky, 0, ky, true),
      maskVertex(0, ry, kx, 0, -kx, 0, true),
      maskVertex(-rx, 0, 0, ky, 0, -ky, true)
    ]
  }
}

/** 正多边形 / 星形：内接在宽高定的椭圆里（宽高一样时是正的），第一个角朝上 */
function ringContour(count: number, rx: number, ry: number, inner: number | null): MaskContour {
  const n = inner === null ? count : count * 2
  const points: MaskVertex[] = []
  for (let i = 0; i < n; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / n
    const s = inner !== null && i % 2 === 1 ? inner : 1
    points.push(maskVertex(Math.cos(a) * rx * s, Math.sin(a) * ry * s))
  }
  return { closed: true, points }
}

/** 心形：和剪辑页「遮罩」效果同一个样子（两段贝塞尔），拉满到宽高围成的框里 */
function heartContour(rx: number, ry: number): MaskContour {
  const base: MaskContour = {
    closed: true,
    points: [maskVertex(0, 0.7, -1, -0.6, 1, -0.6), maskVertex(0, -0.25, 0.6, -0.6, -0.6, -0.6)]
  }
  const box = contourBounds(base, 64)
  const hw = (box.maxX - box.minX) / 2
  const hh = (box.maxY - box.minY) / 2
  const cx = (box.minX + box.maxX) / 2
  const cy = (box.minY + box.maxY) / 2
  const sx = hw > 1e-9 ? rx / hw : 0
  const sy = hh > 1e-9 ? ry / hh : 0
  return {
    closed: true,
    points: base.points.map((p) => ({ ...p, x: (p.x - cx) * sx, y: (p.y - cy) * sy, ix: p.ix * sx, iy: p.iy * sy, ox: p.ox * sx, oy: p.oy * sy }))
  }
}

/** 预设形状的点（相对中心，宽 width、高 height）；path 返回空 */
export function presetContours(kind: MaskShapeKind, width: number, height: number, options: MaskPresetOptions): MaskContour[] {
  const rx = Math.max(0, width) / 2
  const ry = Math.max(0, height) / 2
  switch (kind) {
    case 'rect':
      return [rectContour(rx, ry, options.round)]
    case 'ellipse':
      return [ellipseContour(rx, ry)]
    case 'polygon':
      return [ringContour(Math.round(clamp(options.sides, 3, 64)), rx, ry, null)]
    case 'star':
      return [ringContour(Math.round(clamp(options.corners, 3, 64)), rx, ry, clamp(options.inner, 0.01, 1))]
    case 'heart':
      return [heartContour(rx, ry)]
    default:
      return []
  }
}

// ── 存进工程 ──

/**
 * 钢笔路径存成 JSON：[{ c: 1 = 闭合, p: [[x, y], [x, y, 进柄 x, 进柄 y, 出柄 x, 出柄 y, 1 = 平滑], …] }, …]（形状坐标，像素）。
 * 没有柄的尖角点只存 x, y。坏了 / 空的返回 []
 */
export function decodeMaskPath(text: string): MaskContour[] {
  if (!text) return []
  try {
    const raw = JSON.parse(text) as unknown
    if (!Array.isArray(raw)) return []
    const out: MaskContour[] = []
    for (const item of raw) {
      if (!item || typeof item !== 'object') continue
      const rec = item as { c?: unknown; p?: unknown }
      if (!Array.isArray(rec.p)) continue
      const points: MaskVertex[] = []
      for (const entry of rec.p) {
        if (!Array.isArray(entry) || entry.length < 2) continue
        const n = entry.map((value) => Number(value))
        const at = (i: number): number => {
          const value = n[i]
          return value !== undefined && Number.isFinite(value) ? value : 0
        }
        if (!Number.isFinite(n[0]) || !Number.isFinite(n[1])) continue
        points.push({ x: at(0), y: at(1), ix: at(2), iy: at(3), ox: at(4), oy: at(5), smooth: n[6] === 1 })
      }
      if (points.length) out.push({ closed: rec.c === 1 || rec.c === true, points })
    }
    return out
  } catch {
    return []
  }
}

export function encodeMaskPath(contours: readonly MaskContour[]): string {
  const r = (value: number): number => Math.round(value * 100) / 100 || 0
  return JSON.stringify(
    contours
      .filter((contour) => contour.points.length)
      .map((contour) => ({
        c: contour.closed ? 1 : 0,
        p: contour.points.map((v) => {
          const plain = !v.smooth && r(v.ix) === 0 && r(v.iy) === 0 && r(v.ox) === 0 && r(v.oy) === 0
          return plain ? [r(v.x), r(v.y)] : [r(v.x), r(v.y), r(v.ix), r(v.iy), r(v.ox), r(v.oy), v.smooth ? 1 : 0]
        })
      }))
  )
}

// ── 形状坐标 ↔ 图上 ──

/** 形状的点 → 图上（相对图正中间，Y 往下） */
export function maskToImage(place: MaskPlacement, x: number, y: number): [number, number] {
  const a = place.rotation * DEG
  const c = Math.cos(a)
  const s = Math.sin(a)
  const px = x * place.scale
  const py = y * place.scale
  return [place.center[0] + px * c - py * s, place.center[1] + px * s + py * c]
}

/** 图上 → 形状的点（上面反过来；缩放为 0 时都落在中心） */
export function imageToMask(place: MaskPlacement, x: number, y: number): [number, number] {
  const a = place.rotation * DEG
  const c = Math.cos(a)
  const s = Math.sin(a)
  const dx = x - place.center[0]
  const dy = y - place.center[1]
  const k = place.scale > 1e-9 ? 1 / place.scale : 0
  return [(dx * c + dy * s) * k, (-dx * s + dy * c) * k]
}

/** 相对量（控制柄、拖动的位移）：只转、只缩放，不加中心 */
export function maskVectorToImage(place: MaskPlacement, x: number, y: number): [number, number] {
  return maskToImage({ center: [0, 0], rotation: place.rotation, scale: place.scale }, x, y)
}

export function imageVectorToMask(place: MaskPlacement, x: number, y: number): [number, number] {
  return imageToMask({ center: [0, 0], rotation: place.rotation, scale: place.scale }, x, y)
}

// ── 段、拆段、包围盒 ──

/** 路径有几段（闭合的最后一个点连回第一个点） */
export function segmentCount(contour: MaskContour): number {
  const n = contour.points.length
  if (n < 2) return 0
  return contour.closed ? n : n - 1
}

/** 第 i 段（从第 i 个点到下一个点） */
export function segmentOf(contour: MaskContour, i: number): Bezier {
  const n = contour.points.length
  const a = contour.points[i] as MaskVertex
  const b = contour.points[(i + 1) % n] as MaskVertex
  return [a.x, a.y, a.x + a.ox, a.y + a.oy, b.x + b.ix, b.y + b.iy, b.x, b.y]
}

export function bezierAt(b: Bezier, t: number): [number, number] {
  const u = 1 - t
  const w0 = u * u * u
  const w1 = 3 * u * u * t
  const w2 = 3 * u * t * t
  const w3 = t * t * t
  return [w0 * b[0] + w1 * b[2] + w2 * b[4] + w3 * b[6], w0 * b[1] + w1 * b[3] + w2 * b[5] + w3 * b[7]]
}

/** 这一段两头都没有柄（直线） */
function straight(b: Bezier): boolean {
  return b[0] === b[2] && b[1] === b[3] && b[4] === b[6] && b[5] === b[7]
}

/**
 * 在第 seg 段的 t 处加一个点（de Casteljau 拆开：形状一点不变）。直线段加的是没有柄的尖角点。
 * 返回新的路径和新点的序号
 */
export function insertMaskVertex(contour: MaskContour, seg: number, t: number): { contour: MaskContour; index: number } {
  const n = contour.points.length
  const b = segmentOf(contour, seg)
  const at = clamp(t, 0, 1)
  const lerp = (p: number, q: number): number => p + (q - p) * at
  const next = (seg + 1) % n
  const points = contour.points.map((p) => ({ ...p }))
  let added: MaskVertex
  if (straight(b)) {
    added = maskVertex(lerp(b[0], b[6]), lerp(b[1], b[7]))
  } else {
    const ax = lerp(b[0], b[2])
    const ay = lerp(b[1], b[3])
    const bx = lerp(b[2], b[4])
    const by = lerp(b[3], b[5])
    const cx = lerp(b[4], b[6])
    const cy = lerp(b[5], b[7])
    const dx = ax + (bx - ax) * at
    const dy = ay + (by - ay) * at
    const ex = bx + (cx - bx) * at
    const ey = by + (cy - by) * at
    const mx = dx + (ex - dx) * at
    const my = dy + (ey - dy) * at
    const head = points[seg] as MaskVertex
    const tail = points[next] as MaskVertex
    head.ox = ax - b[0]
    head.oy = ay - b[1]
    tail.ix = cx - b[6]
    tail.iy = cy - b[7]
    added = maskVertex(mx, my, dx - mx, dy - my, ex - mx, ey - my, true)
  }
  points.splice(seg + 1, 0, added)
  return { contour: { ...contour, points }, index: seg + 1 }
}

/** 一段切成 steps 份的折线（含两头） */
export function flattenSegment(b: Bezier, steps: number): Array<[number, number]> {
  if (straight(b)) {
    return [
      [b[0], b[1]],
      [b[6], b[7]]
    ]
  }
  const out: Array<[number, number]> = []
  for (let i = 0; i <= steps; i += 1) out.push(bezierAt(b, i / steps))
  return out
}

/** 路径的包围盒（按曲线本身，每段切 steps 份量；只有一个点时就是那个点） */
export function contourBounds(contour: MaskContour, steps = 24): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  const add = (x: number, y: number): void => {
    minX = Math.min(minX, x)
    minY = Math.min(minY, y)
    maxX = Math.max(maxX, x)
    maxY = Math.max(maxY, y)
  }
  for (const p of contour.points) add(p.x, p.y)
  for (let i = 0; i < segmentCount(contour); i += 1) for (const p of flattenSegment(segmentOf(contour, i), steps)) add(p[0], p[1])
  if (!Number.isFinite(minX)) return { minX: 0, minY: 0, maxX: 0, maxY: 0 }
  return { minX, minY, maxX, maxY }
}

/**
 * 形状在图上的中心（平面分割切出来的那块绕它转、缩放）：预设形状就是「中心」参数；
 * 钢笔路径是画出来的那几条闭合路径摆到图上之后的包围盒中心
 */
export function maskShapeCenter(shape: MaskShape): [number, number] {
  if (shape.kind !== 'path') return [shape.center[0], shape.center[1]]
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const contour of closedContours(shape.contours)) {
    for (let i = 0; i < segmentCount(contour); i += 1) {
      for (const p of flattenSegment(segmentOf(contour, i), 16)) {
        const q = maskToImage(shape, p[0], p[1])
        minX = Math.min(minX, q[0])
        minY = Math.min(minY, q[1])
        maxX = Math.max(maxX, q[0])
        maxY = Math.max(maxY, q[1])
      }
    }
  }
  if (!Number.isFinite(minX)) return [shape.center[0], shape.center[1]]
  return [(minX + maxX) / 2, (minY + maxY) / 2]
}
