import {
  MASK_DEFAULTS,
  PLANE_SPLIT_DEFAULTS,
  boolOf,
  decodeMaskPath,
  encodeMaskPath,
  flattenSegment,
  imageToMask,
  imageVectorToMask,
  insertMaskVertex,
  maskDefaultSize,
  maskShapeAt,
  maskShapeKindOf,
  maskToImage,
  maskVectorToImage,
  maskVertex,
  numAt,
  segmentCount,
  segmentOf,
  strOf,
  type MaskContour,
  type MaskPlacement
} from '@kb/preview-engine'
import type { Scene3d, Scene3dNode } from '@kb/project-schema'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { beginDraft, cancelDraft, commitDraft, editGraph, updateDraft } from '../../lib/scene3dActions'
import { clampParam, linkInto, nodeLabel, numberParamOf, setParam, writeNumber } from '../../lib/scene3dGraph'
import { useEditor } from '../../store'
import { useScene3d } from '../../store/scene3dStore'
import { useScene3dCtx } from './context'

/**
 * 画遮罩形状（2D 遮罩、平面分割）：视口换成正对那张图的 2D 画面。
 *
 * 钢笔（形状 = 自定义）：和 PS 一样 —— 点一下加尖角点，按住拖拉出两边对称的控制柄（拖的时候按住 Alt 只动出去的那一边），
 * Shift 按 45° 方向；点回第一个点闭合（闭合了才开始遮）。闭合以后拖点、拖控制柄改（Alt 拖柄 = 两边断开），点在线上加点，
 * Alt+点一个点在尖角 / 平滑之间换（Alt+拖一个点 = 重新拉出控制柄），选中点按 Delete 删；空白处点一下再画一条（几条合在一起算）。
 * 拖形状里面 = 整体挪。预设形状：拖里面挪、拖四角 / 四边改大小（Shift 等比）、拖顶上的圆点转（Shift 每 15°）。
 * 滚轮缩放、按住空格或中键拖动平移、Home 适配；Enter 完成（没闭合的那条先闭合），Esc 放弃没闭合的那条 / 退出。
 *
 * 每一下都是一步撤销：拖动走草稿（scene3dActions），松手写进工程。垫在底下的图是输出引擎这一帧画好的那张（session.images），
 * 坐标：local = 形状自己的点（MaskVertex）；image = 相对图正中间的像素（Y 往下）；screen = 这一块自己的像素（左上角为原点）
 */

type Pt = [number, number]
type View = { zoom: number; x: number; y: number }
type Hit =
  | { kind: 'handle'; c: number; i: number; side: 'in' | 'out' }
  | { kind: 'anchor'; c: number; i: number }
  | { kind: 'segment'; c: number; seg: number; t: number }
  | { kind: 'corner'; sx: number; sy: number }
  | { kind: 'rotate' }
  | { kind: 'inside' }
type Drag =
  | { type: 'pan'; sx: number; sy: number; view: View }
  /**
   * 拉控制柄：新加的点 / 闭合时的第一个点 / Alt+拖一个点。keep = 没拖动也记一步（加点、闭合本身就是改动）；
   * toggle = 没拖动就松手时尖角 ↔ 平滑互换；frozenIn = 按下 Alt 以后进来的柄停在哪
   */
  | {
    type: 'pull'
    c: number
    i: number
    base: MaskContour[]
    label: string
    moved: boolean
    keep: boolean
    toggle: boolean
    frozenIn: Pt | null
    lastIn: Pt
    sx: number
    sy: number
  }
  | { type: 'points'; keys: Array<[number, number]>; start: Pt; base: MaskContour[]; label: string; moved: boolean; keep: boolean; sx: number; sy: number }
  | { type: 'handle'; c: number; i: number; side: 'in' | 'out'; base: MaskContour[]; moved: boolean }
  | { type: 'move'; start: Pt; center: Pt; moved: boolean; sx: number; sy: number }
  | { type: 'resize'; ax: number; ay: number; size: Pt; moved: boolean }
  | { type: 'rotate'; start: number; rotation: number; moved: boolean }

const HIT_ANCHOR = 7
const HIT_HANDLE = 6
const HIT_LINE = 6
/** 拖动多远（屏幕像素）才算拖了（不然算点了一下） */
const DRAG_SLOP = 3
const KNOB_GAP = 26

const keyOf = (c: number, i: number): string => `${c}:${i}`
const parseKey = (key: string): [number, number] => key.split(':').map(Number) as [number, number]
const cloneContours = (contours: readonly MaskContour[]): MaskContour[] =>
  contours.map((contour) => ({ closed: contour.closed, points: contour.points.map((p) => ({ ...p })) }))

/** 写一组数字参数（打了关键帧的在当前帧记关键帧，见 writeNumber），按各参数的精度取整 */
function writeMany(graph: Scene3d, nodeId: string, values: Record<string, number>, frame: number, autoKey: boolean): Scene3d {
  let next = graph
  const node = graph.nodes.find((item) => item.id === nodeId)
  for (const [key, value] of Object.entries(values)) {
    const def = numberParamOf(node, key)
    next = writeNumber(next, nodeId, key, def ? clampParam(def, value) : value, frame, autoKey)
  }
  return next
}

/** 多输入口（in、in1、in2…）按号排好的上游节点 id */
function multiFrom(graph: Scene3d, nodeId: string): string[] {
  return graph.links
    .map((link) => ({ link, match: link.to[0] === nodeId ? /^in(\d*)$/.exec(link.to[1]) : null }))
    .filter((item) => item.match)
    .sort((a, b) => Number(a.match?.[1] || 0) - Number(b.match?.[1] || 0))
    .map((item) => item.link.from[0])
}

/** 画形状时垫在底下的图是哪个节点出的：遮罩 = 接在它图像口上的；平面分割 = 顺着场景口往上找到的第一张平面（复制器的第一张图） */
export function maskSourceImageId(graph: Scene3d, nodeId: string): string | null {
  const node = graph.nodes.find((item) => item.id === nodeId)
  if (!node) return null
  if (node.type === 'mask') return linkInto(graph, nodeId, 'image')?.from[0] ?? null
  const seen = new Set<string>()
  const queue: Array<string | undefined> = [linkInto(graph, nodeId, 'scene')?.from[0]]
  while (queue.length) {
    const id = queue.shift()
    if (!id || seen.has(id)) continue
    seen.add(id)
    const up = graph.nodes.find((item) => item.id === id)
    if (!up) continue
    if (up.type === 'plane') return linkInto(graph, id, 'image')?.from[0] ?? null
    if (up.type === 'replicator') return multiFrom(graph, id)[0] ?? null
    if (up.type === 'planeSplit') queue.push(linkInto(graph, id, 'scene')?.from[0])
    else queue.push(...multiFrom(graph, id))
  }
  return null
}

/** 两点距离 */
const dist = (a: Pt, b: Pt): number => Math.hypot(a[0] - b[0], a[1] - b[1])

/** 点到线段的距离和落在线段上的位置（0..1） */
function toSegment(p: Pt, a: Pt, b: Pt): { d: number; t: number } {
  const vx = b[0] - a[0]
  const vy = b[1] - a[1]
  const l2 = vx * vx + vy * vy
  const t = l2 > 0 ? Math.min(1, Math.max(0, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / l2)) : 0
  return { d: Math.hypot(a[0] + t * vx - p[0], a[1] + t * vy - p[1]), t }
}

/** 折线围成的多边形里有没有这个点（奇偶规则） */
function insidePolygon(p: Pt, poly: Pt[]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i] as Pt
    const b = poly[j] as Pt
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1] || 1e-12) + a[0]) inside = !inside
  }
  return inside
}

/** 方向按 45° 吸附（长度不变） */
function snap45(v: Pt): Pt {
  const len = Math.hypot(v[0], v[1])
  if (len < 1e-9) return v
  const a = Math.round(Math.atan2(v[1], v[0]) / (Math.PI / 4)) * (Math.PI / 4)
  return [Math.cos(a) * len, Math.sin(a) * len]
}

let checker: CanvasPattern | null = null
function checkerPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (checker) return checker
  const tile = document.createElement('canvas')
  tile.width = 16
  tile.height = 16
  const t = tile.getContext('2d')
  if (!t) return null
  t.fillStyle = '#3a3c42'
  t.fillRect(0, 0, 16, 16)
  t.fillStyle = '#2c2e33'
  t.fillRect(0, 0, 8, 8)
  t.fillRect(8, 8, 8, 8)
  checker = ctx.createPattern(tile, 'repeat')
  return checker
}

export function MaskEditor({ nodeId }: { nodeId: string }) {
  const { graph, timelineId, size, session } = useScene3dCtx()
  const frame = useScene3d((s) => s.frame)
  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const dragRef = useRef<Drag | null>(null)
  const spaceRef = useRef(false)
  const [box, setBox] = useState({ w: 0, h: 0 })
  const [view, setView] = useState<View | null>(null)
  const [selected, setSelected] = useState<string[]>([])
  const [hover, setHover] = useState<Hit | null | 'empty'>(null)
  const [cursor, setCursor] = useState<Pt | null>(null)
  const [, setTick] = useState(0)
  const maskId = `s3d-mask-dim-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const setStatus = (text: string): void => useEditor.getState().setStatus(text)

  const node = graph.nodes.find((item) => item.id === nodeId) as Scene3dNode | undefined
  const kind = maskShapeKindOf(node)
  const isPath = kind === 'path'
  const label = node ? nodeLabel(node) : '遮罩'
  const place: MaskPlacement = {
    center: [numAt(node, 'centerX', frame, 0), numAt(node, 'centerY', frame, 0)],
    rotation: numAt(node, 'rotation', frame, 0),
    scale: isPath ? Math.max(0, numAt(node, 'scale', frame, 100) / 100) : 1
  }
  const contours: MaskContour[] = isPath ? decodeMaskPath(strOf(node, 'path', '')) : (maskShapeAt(node, frame, size)?.contours ?? [])
  const openIndex = isPath ? contours.findIndex((contour) => !contour.closed) : -1
  // 选中的点（撤销、别处改了以后已经不在的去掉）
  const selectedNow = selected.filter((key) => {
    const [c, i] = parseKey(key)
    return Boolean(contours[c]?.points[i])
  })
  const presetSize: Pt = [
    Math.max(0, numAt(node, 'width', frame, maskDefaultSize(size))),
    Math.max(0, numAt(node, 'height', frame, maskDefaultSize(size)))
  ]
  // 遮掉的是哪一边（压暗它）：反转 / 只留外面 = 里面；两块都要 = 都不压
  const keep = node?.type === 'planeSplit' ? strOf(node, 'keep', PLANE_SPLIT_DEFAULTS.keep) : boolOf(node, 'invert', MASK_DEFAULTS.invert) ? 'outside' : 'inside'

  // ── 垫在底下的图 ──
  const sourceId = maskSourceImageId(graph, nodeId)
  const sourceOf = (): HTMLCanvasElement | null => {
    const image = sourceId ? session?.images().get(sourceId) : undefined
    return image && image.width > 0 && image.height > 0 ? image : null
  }
  const source = sourceOf()
  const imgW = source?.width ?? size.width
  const imgH = source?.height ?? size.height

  const fitView = (w = box.w, h = box.h): View => {
    const zoom = w > 0 && h > 0 ? Math.max(0.02, Math.min((w - 48) / imgW, (h - 96) / imgH)) : 1
    return { zoom, x: 0, y: 12 }
  }
  const v: View = view ?? fitView()
  const toScreen = (x: number, y: number): Pt => [box.w / 2 + v.x + x * v.zoom, box.h / 2 + v.y + y * v.zoom]
  const toImage = (sx: number, sy: number): Pt => [(sx - box.w / 2 - v.x) / v.zoom, (sy - box.h / 2 - v.y) / v.zoom]
  const localToScreen = (x: number, y: number): Pt => {
    const p = maskToImage(place, x, y)
    return toScreen(p[0], p[1])
  }
  const screenToLocal = (sx: number, sy: number): Pt => {
    const p = toImage(sx, sy)
    return imageToMask(place, p[0], p[1])
  }

  // 量这一块的大小；第一次量到就适配
  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const measure = (): void => {
      const rect = root.getBoundingClientRect()
      setBox((old) => (old.w === rect.width && old.h === rect.height ? old : { w: rect.width, h: rect.height }))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(root)
    root.focus({ preventScroll: true })
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (!view && box.w > 0 && box.h > 0) setView(fitView(box.w, box.h))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [box.w, box.h, view])

  // 底图：输出引擎每画完一帧就重画（播放、换帧、上游改了参数）
  const paintRef = useRef<() => void>(() => { })
  paintRef.current = () => {
    const canvas = canvasRef.current
    if (!canvas || box.w <= 0 || box.h <= 0) return
    const dpr = window.devicePixelRatio || 1
    const cw = Math.max(1, Math.round(box.w * dpr))
    const ch = Math.max(1, Math.round(box.h * dpr))
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw
      canvas.height = ch
    }
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, cw, ch)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    const [x0, y0] = toScreen(-imgW / 2, -imgH / 2)
    const w = imgW * v.zoom
    const h = imgH * v.zoom
    const pattern = checkerPattern(ctx)
    if (pattern) {
      ctx.fillStyle = pattern
      ctx.fillRect(x0, y0, w, h)
    }
    const image = sourceOf()
    if (image) {
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(image, x0, y0, w, h)
    }
  }
  useEffect(() => paintRef.current())
  useEffect(() => {
    if (!session) return
    return session.onPaint(() => {
      paintRef.current()
      // 图的大小可能变了（文字改了长短）：叠加层跟着重算
      setTick((n) => (n + 1) % 1_000_000)
    })
  }, [session])

  // 节点没了 / 不再是遮罩（删掉、撤销）：退出
  useEffect(() => {
    if (!node || (node.type !== 'mask' && node.type !== 'planeSplit')) useScene3d.getState().setMaskEdit(null)
  }, [node])
  // 卸载时还在拖：草稿扔掉
  useEffect(
    () => () => {
      if (dragRef.current && dragRef.current.type !== 'pan') cancelDraft()
      dragRef.current = null
    },
    []
  )

  // ── 改工程 ──
  const writePath =
    (next: MaskContour[]) =>
      (g: Scene3d): Scene3d =>
        setParam(g, nodeId, 'path', encodeMaskPath(next))
  const writeNumbers =
    (values: Record<string, number>) =>
      (g: Scene3d): Scene3d =>
        writeMany(g, nodeId, values, useScene3d.getState().frame, useScene3d.getState().autoKey)
  const exit = (): void => {
    if (dragRef.current && dragRef.current.type !== 'pan') cancelDraft()
    dragRef.current = null
    useScene3d.getState().setMaskEdit(null)
    setStatus(`「${label}」的形状画完了`)
  }

  /** Enter：没闭合的那条先闭合（不到两个点就扔掉），然后退出 */
  const finish = (): void => {
    if (openIndex >= 0) {
      const open = contours[openIndex] as MaskContour
      const next = cloneContours(contours)
      if (open.points.length >= 2) (next[openIndex] as MaskContour).closed = true
      else next.splice(openIndex, 1)
      editGraph(timelineId, open.points.length >= 2 ? `${label}闭合路径` : `${label}放弃没画完的路径`, writePath(next))
    }
    exit()
  }

  /** Esc：有没闭合的那条就扔掉它，不然退出 */
  const escape = (): void => {
    if (openIndex >= 0) {
      const next = cloneContours(contours)
      next.splice(openIndex, 1)
      editGraph(timelineId, `${label}放弃没画完的路径`, writePath(next))
      setSelected([])
      setStatus('没闭合的那条路径扔掉了（再按 Esc 退出）')
      return
    }
    exit()
  }

  /** Delete：删选中的点；没选中、正在画时删最后一个点 */
  const removePoints = (): void => {
    let keys = selectedNow.map(parseKey)
    if (!keys.length && openIndex >= 0) {
      const open = contours[openIndex] as MaskContour
      keys = [[openIndex, open.points.length - 1]]
    }
    if (!keys.length) return
    const drop = new Set(keys.map(([c, i]) => keyOf(c, i)))
    const next = cloneContours(contours)
      .map((contour, c) => ({ ...contour, points: contour.points.filter((_, i) => !drop.has(keyOf(c, i))) }))
      .filter((contour) => contour.points.length >= (contour.closed ? 2 : 1))
    editGraph(timelineId, `${label}删掉 ${keys.length} 个点`, writePath(next))
    setSelected([])
  }

  /** 尖角 ↔ 平滑：有柄的去掉柄（尖角）；没柄的按前后两个点的方向拉出一对柄（平滑） */
  const toggledAt = (base: MaskContour[], c: number, i: number): MaskContour[] => {
    const next = cloneContours(base)
    const contour = next[c] as MaskContour
    const p = contour.points[i]
    if (!p) return next
    const has = p.smooth || p.ix || p.iy || p.ox || p.oy
    if (has) {
      Object.assign(p, { ix: 0, iy: 0, ox: 0, oy: 0, smooth: false })
      return next
    }
    const n = contour.points.length
    const prev = contour.points[(i - 1 + n) % n] as (typeof contour.points)[number]
    const after = contour.points[(i + 1) % n] as (typeof contour.points)[number]
    const usePrev = contour.closed || i > 0
    const useNext = contour.closed || i < n - 1
    const a: Pt = usePrev ? [prev.x, prev.y] : [p.x, p.y]
    const b: Pt = useNext ? [after.x, after.y] : [p.x, p.y]
    let dx = b[0] - a[0]
    let dy = b[1] - a[1]
    const len = Math.hypot(dx, dy)
    if (len < 1e-9) return next
    dx /= len
    dy /= len
    const lin = usePrev ? Math.hypot(p.x - prev.x, p.y - prev.y) / 3 : 0
    const lout = useNext ? Math.hypot(after.x - p.x, after.y - p.y) / 3 : 0
    Object.assign(p, { ix: -dx * lin, iy: -dy * lin, ox: dx * lout, oy: dy * lout, smooth: true })
    return next
  }

  // ── 屏幕上的东西 ──
  const anchors: Pt[][] = contours.map((contour) => contour.points.map((p) => localToScreen(p.x, p.y)))
  const selectedSet = new Set(selectedNow)
  /** 露出控制柄的点：选中的、正在画的最后一个点 */
  const handleShown = (c: number, i: number): boolean =>
    isPath && (selectedSet.has(keyOf(c, i)) || (c === openIndex && i === (contours[c]?.points.length ?? 0) - 1))
  /** 每条路径的折线（屏幕坐标）：碰线、判断在不在里面 */
  const polylines: Pt[][] = contours.map((contour) => {
    const out: Pt[] = []
    for (let s = 0; s < segmentCount(contour); s += 1) {
      const pts = flattenSegment(segmentOf(contour, s), 24)
      pts.forEach((p, k) => {
        if (s > 0 && k === 0) return
        out.push(localToScreen(p[0], p[1]))
      })
    }
    if (contour.points.length === 1) out.push(anchors[contours.indexOf(contour)]?.[0] ?? [0, 0])
    return out
  })
  /** 预设形状的框：四个角（左上、右上、右下、左下）、顶上转的圆点 */
  const hw = presetSize[0] / 2
  const hh = presetSize[1] / 2
  const boxCorners: Pt[] = [
    localToScreen(-hw, -hh),
    localToScreen(hw, -hh),
    localToScreen(hw, hh),
    localToScreen(-hw, hh)
  ]
  const topMid = localToScreen(0, -hh)
  const centerScreen = localToScreen(0, 0)
  const up: Pt = (() => {
    const dx = topMid[0] - centerScreen[0]
    const dy = topMid[1] - centerScreen[1]
    const len = Math.hypot(dx, dy)
    if (len > 1e-6) return [dx / len, dy / len]
    const a = (place.rotation * Math.PI) / 180
    return [Math.sin(a), -Math.cos(a)]
  })()
  const knob: Pt = [topMid[0] + up[0] * KNOB_GAP, topMid[1] + up[1] * KNOB_GAP]

  const hitAt = (sx: number, sy: number): Hit | null => {
    const p: Pt = [sx, sy]
    if (!isPath) {
      if (dist(p, knob) <= 8) return { kind: 'rotate' }
      const signs: Pt[] = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1]
      ]
      for (let k = 0; k < 4; k += 1) {
        if (dist(p, boxCorners[k] as Pt) <= 8) return { kind: 'corner', sx: (signs[k] as Pt)[0], sy: (signs[k] as Pt)[1] }
      }
      for (let k = 0; k < 4; k += 1) {
        const a = boxCorners[k] as Pt
        const b = boxCorners[(k + 1) % 4] as Pt
        const mid: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
        if (dist(p, mid) <= 8) {
          const s1 = signs[k] as Pt
          const s2 = signs[(k + 1) % 4] as Pt
          return { kind: 'corner', sx: s1[0] === s2[0] ? s1[0] : 0, sy: s1[1] === s2[1] ? s1[1] : 0 }
        }
      }
      if (insidePolygon(p, boxCorners) || polylines.some((poly) => insidePolygon(p, poly))) return { kind: 'inside' }
      return null
    }
    // 钢笔：控制柄 → 点 → 线 → 形状里面
    for (let c = 0; c < contours.length; c += 1) {
      const contour = contours[c] as MaskContour
      for (let i = 0; i < contour.points.length; i += 1) {
        if (!handleShown(c, i)) continue
        const q = contour.points[i] as (typeof contour.points)[number]
        if ((q.ox || q.oy) && dist(p, localToScreen(q.x + q.ox, q.y + q.oy)) <= HIT_HANDLE) return { kind: 'handle', c, i, side: 'out' }
        if ((q.ix || q.iy) && dist(p, localToScreen(q.x + q.ix, q.y + q.iy)) <= HIT_HANDLE) return { kind: 'handle', c, i, side: 'in' }
      }
    }
    let best: Hit | null = null
    let bestD = HIT_ANCHOR
    anchors.forEach((list, c) =>
      list.forEach((q, i) => {
        const d = dist(p, q)
        if (d <= bestD) {
          bestD = d
          best = { kind: 'anchor', c, i }
        }
      })
    )
    if (best) return best
    let lineD = HIT_LINE
    contours.forEach((contour, c) => {
      for (let s = 0; s < segmentCount(contour); s += 1) {
        const pts = flattenSegment(segmentOf(contour, s), 24).map((q) => localToScreen(q[0], q[1]))
        for (let k = 1; k < pts.length; k += 1) {
          const hit = toSegment(p, pts[k - 1] as Pt, pts[k] as Pt)
          if (hit.d < lineD) {
            lineD = hit.d
            best = { kind: 'segment', c, seg: s, t: pts.length > 2 ? (k - 1 + hit.t) / (pts.length - 1) : hit.t }
          }
        }
      }
    })
    if (best) return best
    if (contours.some((contour, c) => contour.closed && insidePolygon(p, polylines[c] as Pt[]))) return { kind: 'inside' }
    return null
  }

  const localOf = (event: { clientX: number; clientY: number }): Pt => {
    const rect = rootRef.current?.getBoundingClientRect()
    return [event.clientX - (rect?.left ?? 0), event.clientY - (rect?.top ?? 0)]
  }

  // ── 按下 ──
  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
    event.stopPropagation()
    rootRef.current?.focus({ preventScroll: true })
    if (dragRef.current) return
    const [sx, sy] = localOf(event)
    if (event.button === 1 || (event.button === 0 && spaceRef.current)) {
      event.preventDefault()
      event.currentTarget.setPointerCapture(event.pointerId)
      dragRef.current = { type: 'pan', sx, sy, view: v }
      return
    }
    if (event.button !== 0 || !node) return
    const hit = hitAt(sx, sy)
    const startDraft = (): boolean => Boolean(beginDraft(timelineId))
    const capture = (): void => event.currentTarget.setPointerCapture(event.pointerId)

    if (!isPath) {
      if (!hit) return
      if (!startDraft()) return
      capture()
      if (hit.kind === 'rotate') {
        const c = centerScreen
        dragRef.current = { type: 'rotate', start: Math.atan2(sy - c[1], sx - c[0]), rotation: place.rotation, moved: false }
      } else if (hit.kind === 'corner') {
        dragRef.current = { type: 'resize', ax: hit.sx, ay: hit.sy, size: presetSize, moved: false }
      } else {
        dragRef.current = { type: 'move', start: toImage(sx, sy), center: place.center, moved: false, sx, sy }
      }
      return
    }

    const base = cloneContours(contours)
    // 正在画一条：点第一个点闭合，点这条上的别的点选中它，别处都是加点
    if (openIndex >= 0) {
      const open = base[openIndex] as MaskContour
      if (hit?.kind === 'anchor' && hit.c === openIndex && hit.i === 0 && open.points.length >= 2) {
        if (!startDraft()) return
        capture()
        open.closed = true
        updateDraft(writePath(base))
        dragRef.current = { type: 'pull', c: openIndex, i: 0, base, label: `${label}闭合路径`, moved: false, keep: true, toggle: false, frozenIn: null, lastIn: [0, 0], sx, sy }
        setSelected([keyOf(openIndex, 0)])
        return
      }
      if (hit?.kind === 'handle' && hit.c === openIndex) {
        if (!startDraft()) return
        capture()
        dragRef.current = { type: 'handle', c: hit.c, i: hit.i, side: hit.side, base, moved: false }
        return
      }
      if (hit?.kind === 'anchor' && hit.c === openIndex) {
        if (!startDraft()) return
        capture()
        setSelected([keyOf(hit.c, hit.i)])
        dragRef.current = { type: 'points', keys: [[hit.c, hit.i]], start: toImage(sx, sy), base, label: `挪${label}的点`, moved: false, keep: false, sx, sy }
        return
      }
      // 加点（Shift：从上一个点出发按 45° 方向）
      let at = screenToLocal(sx, sy)
      const last = open.points[open.points.length - 1]
      if (event.shiftKey && last) {
        const img = maskToImage(place, last.x, last.y)
        const cur = toImage(sx, sy)
        const d = snap45([cur[0] - img[0], cur[1] - img[1]])
        at = imageToMask(place, img[0] + d[0], img[1] + d[1])
      }
      if (!startDraft()) return
      capture()
      open.points.push(maskVertex(at[0], at[1]))
      updateDraft(writePath(base))
      const i = open.points.length - 1
      setSelected([keyOf(openIndex, i)])
      dragRef.current = { type: 'pull', c: openIndex, i, base, label: `${label}加一个点`, moved: false, keep: true, toggle: false, frozenIn: null, lastIn: [0, 0], sx, sy }
      return
    }

    if (hit?.kind === 'handle') {
      if (!startDraft()) return
      capture()
      dragRef.current = { type: 'handle', c: hit.c, i: hit.i, side: hit.side, base, moved: false }
      return
    }
    if (hit?.kind === 'anchor') {
      if (!startDraft()) return
      capture()
      if (event.altKey) {
        // Alt：拖 = 重新拉出一对控制柄；没拖动就松手 = 尖角 ↔ 平滑
        setSelected([keyOf(hit.c, hit.i)])
        dragRef.current = { type: 'pull', c: hit.c, i: hit.i, base, label: `${label}拉出控制柄`, moved: false, keep: false, toggle: true, frozenIn: null, lastIn: [0, 0], sx, sy }
        return
      }
      const key = keyOf(hit.c, hit.i)
      let keys = selectedNow
      if (event.shiftKey) keys = selectedSet.has(key) ? selectedNow.filter((item) => item !== key) : [...selectedNow, key]
      else if (!selectedSet.has(key)) keys = [key]
      setSelected(keys)
      dragRef.current = { type: 'points', keys: keys.map(parseKey), start: toImage(sx, sy), base, label: `挪${label}的点`, moved: false, keep: false, sx, sy }
      return
    }
    if (hit?.kind === 'segment') {
      // 点在线上：加一个点（形状不变），接着能拖它
      if (!startDraft()) return
      capture()
      const inserted = insertMaskVertex(base[hit.c] as MaskContour, hit.seg, hit.t)
      base[hit.c] = inserted.contour
      updateDraft(writePath(base))
      setSelected([keyOf(hit.c, inserted.index)])
      dragRef.current = {
        type: 'points',
        keys: [[hit.c, inserted.index]],
        start: toImage(sx, sy),
        base,
        label: `${label}加一个点`,
        moved: false,
        keep: true,
        sx,
        sy
      }
      return
    }
    if (hit?.kind === 'inside' && !event.ctrlKey) {
      if (!startDraft()) return
      capture()
      dragRef.current = { type: 'move', start: toImage(sx, sy), center: place.center, moved: false, sx, sy }
      return
    }
    if (event.ctrlKey || event.metaKey) {
      setSelected([])
      return
    }
    // 空白处：开始画新的一条
    if (!startDraft()) return
    capture()
    const at = screenToLocal(sx, sy)
    base.push({ closed: false, points: [maskVertex(at[0], at[1])] })
    updateDraft(writePath(base))
    const c = base.length - 1
    setSelected([keyOf(c, 0)])
    dragRef.current = { type: 'pull', c, i: 0, base, label: `${label}开始画一条路径`, moved: false, keep: true, toggle: false, frozenIn: null, lastIn: [0, 0], sx, sy }
  }

  // ── 拖 ──
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>): void => {
    // 视口自己的悬停、拖动都不该响应盖在上面的这一层
    event.stopPropagation()
    const [sx, sy] = localOf(event)
    setCursor([sx, sy])
    const drag = dragRef.current
    if (!drag) {
      setHover(hitAt(sx, sy) ?? 'empty')
      return
    }
    if (drag.type === 'pan') {
      setView({ ...drag.view, x: drag.view.x + sx - drag.sx, y: drag.view.y + sy - drag.sy })
      return
    }
    if (drag.type === 'pull') {
      if (!drag.moved && Math.hypot(sx - drag.sx, sy - drag.sy) < DRAG_SLOP) return
      const first = !drag.moved
      drag.moved = true
      const next = cloneContours(drag.base)
      const p = (next[drag.c] as MaskContour).points[drag.i]
      if (!p) return
      const cur = screenToLocal(sx, sy)
      let out: Pt = [cur[0] - p.x, cur[1] - p.y]
      if (event.shiftKey) {
        const snapped = snap45(maskVectorToImage(place, out[0], out[1]))
        out = imageVectorToMask(place, snapped[0], snapped[1])
      }
      // Alt：出去的柄跟着鼠标，进来的柄停在按下 Alt 那一刻（变成尖角；一开始就按着 Alt = 只有出去的柄）
      if (event.altKey && !drag.frozenIn) drag.frozenIn = first ? [0, 0] : drag.lastIn
      const inn: Pt = drag.frozenIn ?? [-out[0], -out[1]]
      drag.lastIn = inn
      Object.assign(p, { ox: out[0], oy: out[1], ix: inn[0], iy: inn[1], smooth: !drag.frozenIn })
      updateDraft(writePath(next))
      return
    }
    if (drag.type === 'points') {
      if (!drag.moved && Math.hypot(sx - drag.sx, sy - drag.sy) < DRAG_SLOP) return
      drag.moved = true
      const cur = toImage(sx, sy)
      let d: Pt = [cur[0] - drag.start[0], cur[1] - drag.start[1]]
      if (event.shiftKey) d = Math.abs(d[0]) >= Math.abs(d[1]) ? [d[0], 0] : [0, d[1]]
      const local = imageVectorToMask(place, d[0], d[1])
      const next = cloneContours(drag.base)
      for (const [c, i] of drag.keys) {
        const p = next[c]?.points[i]
        if (!p) continue
        p.x += local[0]
        p.y += local[1]
      }
      updateDraft(writePath(next))
      return
    }
    if (drag.type === 'handle') {
      drag.moved = true
      const next = cloneContours(drag.base)
      const p = (next[drag.c] as MaskContour).points[drag.i]
      if (!p) return
      const cur = screenToLocal(sx, sy)
      let h: Pt = [cur[0] - p.x, cur[1] - p.y]
      if (event.shiftKey) {
        const snapped = snap45(maskVectorToImage(place, h[0], h[1]))
        h = imageVectorToMask(place, snapped[0], snapped[1])
      }
      if (drag.side === 'out') {
        p.ox = h[0]
        p.oy = h[1]
      } else {
        p.ix = h[0]
        p.iy = h[1]
      }
      if (event.altKey) p.smooth = false
      else if (p.smooth) {
        // 平滑点：另一边的柄转到正对面，长度不变（原来没有柄就对称拉出来）
        const len = Math.hypot(h[0], h[1])
        const other = drag.side === 'out' ? Math.hypot(p.ix, p.iy) : Math.hypot(p.ox, p.oy)
        const k = len > 1e-9 ? (other > 1e-9 ? other / len : 1) : 0
        if (drag.side === 'out') {
          p.ix = -h[0] * k
          p.iy = -h[1] * k
        } else {
          p.ox = -h[0] * k
          p.oy = -h[1] * k
        }
      }
      updateDraft(writePath(next))
      return
    }
    if (drag.type === 'move') {
      if (!drag.moved && Math.hypot(sx - drag.sx, sy - drag.sy) < DRAG_SLOP) return
      drag.moved = true
      const cur = toImage(sx, sy)
      let d: Pt = [cur[0] - drag.start[0], cur[1] - drag.start[1]]
      if (event.shiftKey) d = Math.abs(d[0]) >= Math.abs(d[1]) ? [d[0], 0] : [0, d[1]]
      updateDraft(writeNumbers({ centerX: drag.center[0] + d[0], centerY: drag.center[1] + d[1] }))
      return
    }
    if (drag.type === 'resize') {
      drag.moved = true
      const cur = toImage(sx, sy)
      const local = imageToMask({ center: place.center, rotation: place.rotation, scale: 1 }, cur[0], cur[1])
      let w = drag.ax ? Math.abs(local[0]) * 2 : drag.size[0]
      let h = drag.ay ? Math.abs(local[1]) * 2 : drag.size[1]
      if (event.shiftKey && drag.size[0] > 0 && drag.size[1] > 0) {
        const s = drag.ax && drag.ay ? Math.max(w / drag.size[0], h / drag.size[1]) : drag.ax ? w / drag.size[0] : h / drag.size[1]
        w = drag.size[0] * s
        h = drag.size[1] * s
      }
      updateDraft(writeNumbers({ width: w, height: h }))
      return
    }
    if (drag.type === 'rotate') {
      drag.moved = true
      const c = centerScreen
      let deg = drag.rotation + ((Math.atan2(sy - c[1], sx - c[0]) - drag.start) * 180) / Math.PI
      deg = ((((deg + 180) % 360) + 360) % 360) - 180
      if (event.shiftKey) deg = Math.round(deg / 15) * 15
      updateDraft(writeNumbers({ rotation: deg }))
    }
  }

  // ── 松手 ──
  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>): void => {
    event.stopPropagation()
    const drag = dragRef.current
    if (!drag) return
    dragRef.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
    if (drag.type === 'pan') return
    if (drag.type === 'pull') {
      if (!drag.moved && drag.toggle) {
        updateDraft(writePath(toggledAt(drag.base, drag.c, drag.i)))
        commitDraft(`${label}尖角 ↔ 平滑`)
        return
      }
      if (drag.moved || drag.keep) commitDraft(drag.label)
      else cancelDraft()
      return
    }
    if (drag.type === 'points') {
      if (drag.moved || drag.keep) commitDraft(drag.label)
      else cancelDraft()
      return
    }
    if (drag.type === 'handle') {
      if (drag.moved) commitDraft(`改${label}的控制柄`)
      else cancelDraft()
      return
    }
    if (!drag.moved) {
      cancelDraft()
      return
    }
    commitDraft(drag.type === 'move' ? `挪${label}` : drag.type === 'resize' ? `改${label}的大小` : `转${label}`)
  }

  const onPointerCancel = (): void => {
    const drag = dragRef.current
    dragRef.current = null
    if (drag && drag.type !== 'pan') cancelDraft()
  }

  // 滚轮：以鼠标为中心缩放
  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const onWheel = (event: WheelEvent): void => {
      event.preventDefault()
      event.stopPropagation()
      const rect = root.getBoundingClientRect()
      const sx = event.clientX - rect.left
      const sy = event.clientY - rect.top
      setView((old) => {
        const cur = old ?? fitView(rect.width, rect.height)
        const zoom = Math.min(64, Math.max(0.02, cur.zoom * Math.exp(-event.deltaY * 0.0015)))
        const ix = (sx - rect.width / 2 - cur.x) / cur.zoom
        const iy = (sy - rect.height / 2 - cur.y) / cur.zoom
        return { zoom, x: sx - rect.width / 2 - ix * zoom, y: sy - rect.height / 2 - iy * zoom }
      })
    }
    root.addEventListener('wheel', onWheel, { passive: false })
    return () => root.removeEventListener('wheel', onWheel)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imgW, imgH])

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === ' ') {
      spaceRef.current = true
      event.preventDefault()
      event.stopPropagation()
      return
    }
    // 正拖着：Esc 取消这一下（草稿扔掉），别的键先不响应
    const drag = dragRef.current
    if (drag && drag.type !== 'pan') {
      if (event.key === 'Escape') {
        dragRef.current = null
        cancelDraft()
        event.preventDefault()
        event.stopPropagation()
      }
      return
    }
    if (event.ctrlKey || event.metaKey) return
    if (event.key === 'Escape') escape()
    else if (event.key === 'Enter') finish()
    else if ((event.key === 'Delete' || event.key === 'Backspace') && isPath) removePoints()
    else if (event.key === 'Home' || event.key.toLowerCase() === 'f') setView(fitView())
    else return
    event.preventDefault()
    event.stopPropagation()
  }
  useEffect(() => {
    const onUp = (event: globalThis.KeyboardEvent): void => {
      if (event.key === ' ') spaceRef.current = false
    }
    const onBlur = (): void => {
      spaceRef.current = false
    }
    window.addEventListener('keyup', onUp, true)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keyup', onUp, true)
      window.removeEventListener('blur', onBlur)
    }
  }, [])

  // ── 画 ──
  const pathData = (contour: MaskContour): string => {
    const pts = contour.points
    if (!pts.length) return ''
    const first = pts[0] as (typeof pts)[number]
    const p0 = localToScreen(first.x, first.y)
    let d = `M${p0[0].toFixed(2)},${p0[1].toFixed(2)}`
    for (let s = 0; s < segmentCount(contour); s += 1) {
      const b = segmentOf(contour, s)
      const c1 = localToScreen(b[2], b[3])
      const c2 = localToScreen(b[4], b[5])
      const e = localToScreen(b[6], b[7])
      d += ` C${c1[0].toFixed(2)},${c1[1].toFixed(2)} ${c2[0].toFixed(2)},${c2[1].toFixed(2)} ${e[0].toFixed(2)},${e[1].toFixed(2)}`
    }
    return contour.closed ? `${d} Z` : d
  }
  const closedPaths = contours.filter((contour) => contour.closed && contour.points.length >= 2).map(pathData)
  const frameTL = toScreen(-imgW / 2, -imgH / 2)
  const frameW = imgW * v.zoom
  const frameH = imgH * v.zoom
  // 正在画的那条：最后一个点到鼠标的预览线
  const open = openIndex >= 0 ? (contours[openIndex] as MaskContour) : null
  const rubber = (() => {
    if (!open || !cursor || dragRef.current) return ''
    const last = open.points[open.points.length - 1]
    if (!last) return ''
    const a = localToScreen(last.x, last.y)
    const c1 = localToScreen(last.x + last.ox, last.y + last.oy)
    return `M${a[0]},${a[1]} C${c1[0]},${c1[1]} ${cursor[0]},${cursor[1]} ${cursor[0]},${cursor[1]}`
  })()
  const pointCount = contours.reduce((n, contour) => n + contour.points.length, 0)
  const closedCount = contours.filter((contour) => contour.closed).length

  const hoverKind = hover && hover !== 'empty' ? hover.kind : hover
  const cursorClass = spaceRef.current
    ? 'pan'
    : !isPath
      ? hoverKind === 'inside'
        ? 'move'
        : hoverKind === 'corner'
          ? 'resize'
          : hoverKind === 'rotate'
            ? 'rotate'
            : 'idle'
      : hoverKind === 'anchor' || hoverKind === 'handle'
        ? 'point'
        : hoverKind === 'segment'
          ? 'add'
          : hoverKind === 'inside' && openIndex < 0
            ? 'move'
            : 'pen'

  const shapeName = kind === 'rect' ? '矩形' : kind === 'ellipse' ? '椭圆' : kind === 'polygon' ? '多边形' : kind === 'star' ? '星形' : '心形'
  // 遮罩节点的名字里已经带着形状（「遮罩 · 星形」），平面分割的没有
  const title = node?.type === 'mask' ? `「${label}」` : `「${label}」（${shapeName}）`
  const hud = !isPath
    ? `${title}：拖里面挪 · 拖四角 / 四边改大小（Shift 等比）· 拖顶上的圆点转（Shift 每 15°）· 要自己画：属性面板「转成自定义路径」· Enter / Esc 完成`
    : open
      ? `钢笔「${label}」：点一下加尖角点 · 按住拖拉出曲线（拖时按 Alt 只动一边）· Shift 按 45° · 点回第一个点闭合 · Backspace 删上一个点 · Enter 闭合并完成 · Esc 放弃这条`
      : closedCount
        ? `钢笔「${label}」：拖点 / 控制柄改（Alt 拖柄两边断开）· 点线上加点 · Alt+点一个点：尖角 ↔ 平滑 · 选中点按 Delete 删 · 拖里面整体挪 · 空白处点一下再画一条 · Enter / Esc 完成`
        : `钢笔「${label}」：在图上点一下开始画（点出尖角、按住拖出曲线），点回第一个点闭合 · Esc 退出`

  return (
    <div
      ref={rootRef}
      className={`s3d-mask-editor s3d-mask-cursor-${cursorClass}`}
      tabIndex={0}
      data-mask-edit={nodeId}
      data-mask-kind={kind}
      data-mask-points={pointCount}
      data-mask-contours={contours.length}
      data-mask-closed={closedCount}
      data-mask-open={openIndex >= 0 ? openIndex : undefined}
      data-mask-selected={selectedNow.join(' ') || undefined}
      data-mask-frame={`${frameTL[0].toFixed(2)},${frameTL[1].toFixed(2)},${frameW.toFixed(2)},${frameH.toFixed(2)}`}
      data-mask-image={`${imgW}x${imgH}`}
      data-mask-source={source ? sourceId ?? '' : undefined}
      onPointerEnter={() => rootRef.current?.focus({ preventScroll: true })}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onPointerLeave={() => {
        setCursor(null)
        setHover(null)
      }}
      onContextMenu={(event) => {
        event.preventDefault()
        event.stopPropagation()
      }}
      onDoubleClick={(event) => event.stopPropagation()}
      onKeyDown={onKeyDown}
    >
      <canvas ref={canvasRef} className="s3d-mask-canvas" />
      <svg className="s3d-mask-layer" width="100%" height="100%">
        <defs>
          <mask id={maskId}>
            <rect x="0" y="0" width={box.w} height={box.h} fill={keep === 'outside' ? 'black' : 'white'} />
            {closedPaths.map((d, k) => (
              <path key={k} d={d} fill={keep === 'outside' ? 'white' : 'black'} />
            ))}
          </mask>
        </defs>
        <rect className="s3d-mask-frame" x={frameTL[0]} y={frameTL[1]} width={Math.max(0, frameW)} height={Math.max(0, frameH)} />
        {closedPaths.length && keep !== 'both' ? (
          <rect className="s3d-mask-dim" x="0" y="0" width={box.w} height={box.h} mask={`url(#${maskId})`} />
        ) : null}
        {!isPath ? (
          <>
            <polygon className="s3d-mask-box" points={boxCorners.map((p) => p.join(',')).join(' ')} />
            <line className="s3d-mask-box" x1={topMid[0]} y1={topMid[1]} x2={knob[0]} y2={knob[1]} />
          </>
        ) : null}
        {contours.map((contour, c) => (
          <path key={c} className={`s3d-mask-outline${contour.closed ? '' : ' open'}`} d={pathData(contour)} />
        ))}
        {rubber ? <path className="s3d-mask-rubber" d={rubber} /> : null}
        {isPath
          ? contours.map((contour, c) =>
            contour.points.map((p, i) => {
              if (!handleShown(c, i)) return null
              const a = anchors[c]?.[i] as Pt
              const parts: Array<{ side: 'in' | 'out'; at: Pt }> = []
              if (p.ix || p.iy) parts.push({ side: 'in', at: localToScreen(p.x + p.ix, p.y + p.iy) })
              if (p.ox || p.oy) parts.push({ side: 'out', at: localToScreen(p.x + p.ox, p.y + p.oy) })
              return parts.map((part) => (
                <g key={`${c}:${i}:${part.side}`} className="s3d-mask-handle" data-handle={`${c}:${i}:${part.side}`}>
                  <line x1={a[0]} y1={a[1]} x2={part.at[0]} y2={part.at[1]} />
                  <circle cx={part.at[0]} cy={part.at[1]} r="4" />
                </g>
              ))
            })
          )
          : null}
        {isPath
          ? anchors.map((list, c) =>
            list.map((a, i) => (
              <rect
                key={`${c}:${i}`}
                className={`s3d-mask-anchor${selectedSet.has(keyOf(c, i)) ? ' on' : ''}${c === openIndex && i === 0 ? ' first' : ''}`}
                data-anchor={`${c}:${i}`}
                x={a[0] - 4}
                y={a[1] - 4}
                width="8"
                height="8"
              />
            ))
          )
          : boxCorners.map((p, k) => <rect key={k} className="s3d-mask-grip" x={p[0] - 4.5} y={p[1] - 4.5} width="9" height="9" />)}
        {!isPath
          ? boxCorners.map((p, k) => {
            const q = boxCorners[(k + 1) % 4] as Pt
            return <rect key={`e${k}`} className="s3d-mask-grip edge" x={(p[0] + q[0]) / 2 - 3.5} y={(p[1] + q[1]) / 2 - 3.5} width="7" height="7" />
          })
          : null}
        {!isPath ? <circle className="s3d-mask-knob" cx={knob[0]} cy={knob[1]} r="5.5" /> : null}
      </svg>
      <div className="s3d-modal-hud s3d-mask-hud">{hud}</div>
      <div className="s3d-mask-bar" onPointerDown={(event) => event.stopPropagation()}>
        <span className="s3d-mask-info">
          {source ? `图 ${imgW}×${imgH}` : '还看不到这张图（还没接到输出上，照样能画）'} · {Math.round(v.zoom * 100)}%
          {isPath ? ` · ${closedCount} 条闭合路径、${pointCount} 个点` : ''} · 滚轮缩放 · 空格 / 中键拖动平移 · Home 适配
        </span>
        <button type="button" className="s3d-head-btn" title="适配窗口（Home）" onClick={() => setView(fitView())}>
          适配
        </button>
        <button type="button" className="s3d-head-btn on" title="画完了（Enter：没闭合的那条先闭合）" onClick={finish}>
          完成
        </button>
      </div>
    </div>
  )
}
