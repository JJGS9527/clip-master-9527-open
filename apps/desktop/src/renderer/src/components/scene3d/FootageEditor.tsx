import { formatQuad, numAt, quadValid, strOf, type FootageInfo, type PlanarState, type Quad } from '@kb/preview-engine'
import type { Scene3dNode } from '@kb/project-schema'
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { beginDraft, cancelDraft, commitDraft, editGraph, updateDraft } from '../../lib/scene3dActions'
import {
  clearMattePrompt,
  footageClipOf,
  footageJobKey,
  mattePromptOf,
  planarQuadAt,
  setPlanarRegion,
  useCustomMatteSync,
  useFootageJobs,
  writeMattePrompt,
  type MattePrompt
} from '../../lib/scene3dFootage'
import { linkInto, nodeLabel } from '../../lib/scene3dGraph'
import { useEditor } from '../../store'
import { useScene3d } from '../../store/scene3dStore'
import { useScene3dCtx } from './context'

/**
 * 「自定义抠像」选主体、「平面跟踪」框平面：视口换成正对被处理那张图（节点图像口接进来的）的 2D 画面。
 *
 * 自定义抠像：在主体上拖一个框（换掉原来的框）、点一下 = 要这里、Alt+点 / 右键 = 不要这里；点已有的点删掉它、拖它挪；
 * 拖框的四个角改框；Backspace 删最后一个点（没有点就删框）。每改一下停一停就按 SAM 重新识别参考帧，结果叠在上面（主体亮、别的压暗）。
 * 提示画在哪一帧就是参考帧：换到别的帧再点 = 从这一帧重新选（原来的提示清掉，一步撤销）。
 *
 * 平面跟踪：拖四个角对到平面的四个角上，拖里面整体挪，空白处拖 = 重新框一个（跟踪数据清掉）。
 * 跟踪过的帧上改：改的是贴在平面上的「表面」，按这一帧的单应换回参考帧存，跟踪留着（和剪辑页平面跟踪一样）。
 * 框的颜色 = 这一帧的跟踪状态：蓝 = 还没跟踪、绿 = 跟上了、橙 = 跟丢了（沿用相邻帧）、灰 = 超出跟踪过的范围、红 = 素材换了。
 *
 * 坐标：提示、区域按「素材画面」归一化存（0..1），素材画面框在这张图里的位置（FootageInfo.rect）由输出引擎这一帧算好；
 * 中间隔着模糊（四周多出透明边）、「只要素材本身」都对得上。image = 这张图的像素（左上角为原点）；screen = 这一块自己的像素
 */

type Pt = [number, number]
type View = { zoom: number; x: number; y: number }
type Here = { srcTime: number; assetId: string | null }
type Drag =
  | { type: 'pan'; sx: number; sy: number; view: View }
  /** 自定义抠像：空白处按下（拖 = 框，没拖 = 加点） */
  | { type: 'newBox'; start: Pt; sx: number; sy: number; base: MattePrompt; negative: boolean; moved: boolean }
  | { type: 'point'; index: number; base: MattePrompt; sx: number; sy: number; moved: boolean }
  | { type: 'boxCorner'; corner: number; base: MattePrompt; moved: boolean }
  /** 平面跟踪 */
  | { type: 'quadCorner'; corner: number; base: Quad; here: Here; moved: boolean }
  | { type: 'quadMove'; start: Pt; base: Quad; here: Here; sx: number; sy: number; moved: boolean }
  | { type: 'quadNew'; start: Pt; here: Here; sx: number; sy: number; moved: boolean }

/** 拖动多远（屏幕像素）才算拖了（不然算点了一下） */
const DRAG_SLOP = 3
const HIT_POINT = 8
const HIT_CORNER = 9

const dist = (a: Pt, b: Pt): number => Math.hypot(a[0] - b[0], a[1] - b[1])
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v))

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

const STATE_TEXT: Record<PlanarState, string> = {
  none: '还没跟踪（区域不动）',
  tracked: '这一帧跟上了',
  lost: '这一帧没跟上（沿用相邻帧）',
  outside: '超出跟踪过的范围（停在最近一帧）',
  mismatch: '素材换了：跟踪数据对不上，要重新跟踪'
}

export function FootageEditor({ nodeId }: { nodeId: string }) {
  const { graph, timelineId, size, session } = useScene3dCtx()
  const frame = useScene3d((s) => s.frame)
  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const dragRef = useRef<Drag | null>(null)
  const spaceRef = useRef(false)
  const [box, setBox] = useState({ w: 0, h: 0 })
  const [view, setView] = useState<View | null>(null)
  const [hover, setHover] = useState<string | null>(null)
  const [showResult, setShowResult] = useState(false)
  const [, setTick] = useState(0)
  const setStatus = (text: string): void => useEditor.getState().setStatus(text)

  const node = graph.nodes.find((item) => item.id === nodeId) as Scene3dNode | undefined
  const mode: 'matte' | 'planar' | null = node?.type === 'customMatte' ? 'matte' : node?.type === 'planarTrack' ? 'planar' : null
  const label = node ? nodeLabel(node) : mode === 'planar' ? '平面跟踪' : '自定义抠像'
  const job = useFootageJobs((s) => s.jobs[footageJobKey(timelineId, nodeId)])
  useCustomMatteSync(timelineId, mode === 'matte' ? node : null)

  // ── 垫在底下的图：节点图像口接进来的那张（输出引擎这一帧画好的） ──
  const sourceId = linkInto(graph, nodeId, 'image')?.from[0] ?? null
  const imageOf = (id: string | null): HTMLCanvasElement | null => {
    const image = id ? session?.images().get(id) : undefined
    return image && image.width > 0 && image.height > 0 ? image : null
  }
  const source = imageOf(sourceId)
  const info: FootageInfo | undefined = session?.footage().get(nodeId)
  const imgW = info?.width ?? source?.width ?? size.width
  const imgH = info?.height ?? source?.height ?? size.height
  const rect = info?.rect ?? { x: 0, y: 0, w: imgW, h: imgH }

  const fitView = (w = box.w, h = box.h): View => {
    const zoom = w > 0 && h > 0 ? Math.max(0.02, Math.min((w - 48) / imgW, (h - 96) / imgH)) : 1
    return { zoom, x: 0, y: 12 }
  }
  const v: View = view ?? fitView()
  const toScreen = (x: number, y: number): Pt => [box.w / 2 + v.x + (x - imgW / 2) * v.zoom, box.h / 2 + v.y + (y - imgH / 2) * v.zoom]
  const toImage = (sx: number, sy: number): Pt => [(sx - box.w / 2 - v.x) / v.zoom + imgW / 2, (sy - box.h / 2 - v.y) / v.zoom + imgH / 2]
  /** 素材画面归一化 ↔ 屏幕 */
  const normToScreen = (nx: number, ny: number): Pt => toScreen(rect.x + nx * rect.w, rect.y + ny * rect.h)
  const screenToNorm = (sx: number, sy: number): Pt => {
    const p = toImage(sx, sy)
    return [(p[0] - rect.x) / Math.max(1e-6, rect.w), (p[1] - rect.y) / Math.max(1e-6, rect.h)]
  }

  // ── 自定义抠像的提示 ──
  const prompt = mode === 'matte' ? mattePromptOf(node) : null
  const prompted = Boolean(prompt && (prompt.box || prompt.points.length))
  /** 提示画在别的帧上：这一帧上点 = 从这一帧重新选 */
  const otherFrame = Boolean(prompt && prompted && prompt.refFrame >= 0 && prompt.refFrame !== frame)

  // ── 平面跟踪这一帧的区域 ──
  const motion = mode === 'planar' ? planarQuadAt(node, info?.srcTime ?? null, info?.assetId ?? null) : null
  const quadNorm = motion?.quad ?? null
  const quadScreen: Pt[] | null = quadNorm ? [0, 1, 2, 3].map((k) => normToScreen(quadNorm[k * 2] as number, quadNorm[k * 2 + 1] as number)) : null
  const planarState: PlanarState = motion?.state ?? 'none'
  // 放大过的区域（合成里真正贴图 / 打码的那块），和框的不一样时虚线画出来
  const expanded: Pt[] | null =
    mode === 'planar' && info?.quad && info.quad.length === 8 && Math.abs(numAt(node, 'expand', frame, 100) - 100) > 0.01
      ? [0, 1, 2, 3].map((k) => toScreen(info.quad?.[k * 2] as number, info.quad?.[k * 2 + 1] as number))
      : null

  // 量这一块的大小；第一次量到就适配
  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const measure = (): void => {
      const r = root.getBoundingClientRect()
      setBox((old) => (old.w === r.width && old.h === r.height ? old : { w: r.width, h: r.height }))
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

  // 进来时：提示画在别的帧上 → 跳到那一帧（在参考帧上接着改）
  useEffect(() => {
    if (mode !== 'matte' || !prompt || !prompted || prompt.refFrame < 0) return
    if (useScene3d.getState().frame !== prompt.refFrame) {
      useScene3d.getState().setFrame(prompt.refFrame)
      setStatus(`跳到画提示的那一帧（第 ${prompt.refFrame + 1} 帧）`)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 底图：输出引擎每画完一帧就重画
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
    const [x0, y0] = toScreen(0, 0)
    const w = imgW * v.zoom
    const h = imgH * v.zoom
    const pattern = checkerPattern(ctx)
    if (pattern) {
      ctx.fillStyle = pattern
      ctx.fillRect(x0, y0, w, h)
    }
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    const base = imageOf(sourceId)
    const result = imageOf(nodeId)
    if (mode === 'matte') {
      // 抠出来的主体叠在压暗的原图上：一眼看出抠到了哪里
      if (base) ctx.drawImage(base, x0, y0, w, h)
      if (result && result !== base && node && (strOf(node, 'smartMask', '') || strOf(node, 'roto', ''))) {
        ctx.fillStyle = 'rgba(12, 13, 15, 0.62)'
        ctx.fillRect(x0, y0, w, h)
        ctx.drawImage(result, x0, y0, w, h)
      }
      return
    }
    const shown = showResult ? (result ?? base) : base
    if (shown) ctx.drawImage(shown, x0, y0, w, h)
  }
  useEffect(() => paintRef.current())
  useEffect(() => {
    if (!session) return
    return session.onPaint(() => {
      paintRef.current()
      setTick((n) => (n + 1) % 1_000_000)
    })
  }, [session])

  // 节点没了 / 换了类型（删掉、撤销）：退出
  useEffect(() => {
    if (!mode) useScene3d.getState().setMaskEdit(null)
  }, [mode])
  useEffect(
    () => () => {
      if (dragRef.current && dragRef.current.type !== 'pan') cancelDraft()
      dragRef.current = null
    },
    []
  )

  const exit = (): void => {
    if (dragRef.current && dragRef.current.type !== 'pan') cancelDraft()
    dragRef.current = null
    useScene3d.getState().setMaskEdit(null)
    setStatus(mode === 'planar' ? `「${label}」的区域框好了` : `「${label}」的主体选好了`)
  }

  /** 播放头这一帧的素材时间、资产（直接按时间线算：引擎画好的那一帧可能还差一帧） */
  const hereNow = (): Here | null => {
    const target = footageClipOf(useEditor.getState().project, timelineId, nodeId, useScene3d.getState().frame)
    if ('error' in target) {
      setStatus(target.error)
      return null
    }
    return { srcTime: target.asset.kind === 'image' ? 0 : target.srcTime, assetId: target.asset.id }
  }

  const writePrompt = (next: MattePrompt) => (g: typeof graph) => writeMattePrompt(g, nodeId, next)
  /** 这次改动从哪组提示出发：提示画在别的帧上 → 从这一帧重新开始 */
  const promptBase = (here: Here): MattePrompt => {
    const f = useScene3d.getState().frame
    if (prompt && prompted && prompt.refFrame === f) return { ...prompt, points: [...prompt.points] }
    return { box: null, points: [], refTime: here.srcTime, refFrame: f }
  }

  // ── 碰到了什么 ──
  const boxCorners = (b: [number, number, number, number]): Pt[] => [
    normToScreen(b[0], b[1]),
    normToScreen(b[2], b[1]),
    normToScreen(b[2], b[3]),
    normToScreen(b[0], b[3])
  ]
  type Hit = { kind: 'point'; index: number } | { kind: 'boxCorner'; corner: number } | { kind: 'quadCorner'; corner: number } | { kind: 'inside' }
  const hitAt = (sx: number, sy: number): Hit | null => {
    const p: Pt = [sx, sy]
    if (mode === 'matte') {
      if (!prompt || otherFrame) return null
      let best = -1
      let bestD = HIT_POINT
      prompt.points.forEach((q, i) => {
        const d = dist(p, normToScreen(q.x, q.y))
        if (d <= bestD) {
          bestD = d
          best = i
        }
      })
      if (best >= 0) return { kind: 'point', index: best }
      if (prompt.box) {
        const corners = boxCorners(prompt.box)
        for (let k = 0; k < 4; k += 1) if (dist(p, corners[k] as Pt) <= HIT_CORNER) return { kind: 'boxCorner', corner: k }
      }
      return null
    }
    if (!quadScreen) return null
    for (let k = 0; k < 4; k += 1) if (dist(p, quadScreen[k] as Pt) <= HIT_CORNER) return { kind: 'quadCorner', corner: k }
    if (insidePolygon(p, quadScreen)) return { kind: 'inside' }
    return null
  }

  const localOf = (event: { clientX: number; clientY: number }): Pt => {
    const r = rootRef.current?.getBoundingClientRect()
    return [event.clientX - (r?.left ?? 0), event.clientY - (r?.top ?? 0)]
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
    if ((event.button !== 0 && event.button !== 2) || !node || !mode) return
    const capture = (): void => event.currentTarget.setPointerCapture(event.pointerId)
    const hit = hitAt(sx, sy)

    if (mode === 'matte') {
      const here = hereNow()
      if (!here) return
      const base = promptBase(here)
      const at = screenToNorm(sx, sy)
      if (event.button === 2) {
        // 右键：不要这里（马上加，一步撤销）
        base.points.push({ x: clamp01(at[0]), y: clamp01(at[1]), label: 0 })
        editGraph(timelineId, `${label}：不要这里`, writePrompt(base))
        return
      }
      capture()
      if (hit?.kind === 'point') {
        dragRef.current = { type: 'point', index: hit.index, base, sx, sy, moved: false }
        return
      }
      if (hit?.kind === 'boxCorner') {
        if (!beginDraft(timelineId)) return
        dragRef.current = { type: 'boxCorner', corner: hit.corner, base, moved: false }
        return
      }
      dragRef.current = { type: 'newBox', start: at, sx, sy, base, negative: event.altKey, moved: false }
      return
    }

    if (event.button !== 0) return
    const here = hereNow()
    if (!here) return
    capture()
    if (hit?.kind === 'quadCorner' && quadNorm) {
      if (!beginDraft(timelineId)) return
      dragRef.current = { type: 'quadCorner', corner: hit.corner, base: [...quadNorm] as Quad, here, moved: false }
      return
    }
    if (hit?.kind === 'inside' && quadNorm) {
      if (!beginDraft(timelineId)) return
      dragRef.current = { type: 'quadMove', start: screenToNorm(sx, sy), base: [...quadNorm] as Quad, here, sx, sy, moved: false }
      return
    }
    dragRef.current = { type: 'quadNew', start: screenToNorm(sx, sy), here, sx, sy, moved: false }
  }

  // ── 拖 ──
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>): void => {
    event.stopPropagation()
    const [sx, sy] = localOf(event)
    const drag = dragRef.current
    if (!drag) {
      setHover(hitAt(sx, sy)?.kind ?? null)
      return
    }
    if (drag.type === 'pan') {
      setView({ ...drag.view, x: drag.view.x + sx - drag.sx, y: drag.view.y + sy - drag.sy })
      return
    }
    const at = screenToNorm(sx, sy)
    if (drag.type === 'newBox') {
      if (!drag.moved && Math.hypot(sx - drag.sx, sy - drag.sy) < DRAG_SLOP) return
      if (!drag.moved && !beginDraft(timelineId)) return
      drag.moved = true
      const b: [number, number, number, number] = [
        clamp01(Math.min(drag.start[0], at[0])),
        clamp01(Math.min(drag.start[1], at[1])),
        clamp01(Math.max(drag.start[0], at[0])),
        clamp01(Math.max(drag.start[1], at[1]))
      ]
      updateDraft(writePrompt({ ...drag.base, box: b }))
      return
    }
    if (drag.type === 'point') {
      if (!drag.moved && Math.hypot(sx - drag.sx, sy - drag.sy) < DRAG_SLOP) return
      if (!drag.moved && !beginDraft(timelineId)) return
      drag.moved = true
      const points = drag.base.points.map((q, i) => (i === drag.index ? { ...q, x: clamp01(at[0]), y: clamp01(at[1]) } : q))
      updateDraft(writePrompt({ ...drag.base, points }))
      return
    }
    if (drag.type === 'boxCorner') {
      const b = drag.base.box
      if (!b) return
      drag.moved = true
      // 角：0 左上、1 右上、2 右下、3 左下 —— 对角那个不动
      const fixed: Pt = [drag.corner === 0 || drag.corner === 3 ? b[2] : b[0], drag.corner === 0 || drag.corner === 1 ? b[3] : b[1]]
      const next: [number, number, number, number] = [
        clamp01(Math.min(fixed[0], at[0])),
        clamp01(Math.min(fixed[1], at[1])),
        clamp01(Math.max(fixed[0], at[0])),
        clamp01(Math.max(fixed[1], at[1]))
      ]
      updateDraft(writePrompt({ ...drag.base, box: next }))
      return
    }
    if (drag.type === 'quadCorner') {
      drag.moved = true
      const q = [...drag.base] as Quad
      q[drag.corner * 2] = at[0]
      q[drag.corner * 2 + 1] = at[1]
      if (quadValid(q)) updateDraft((g) => setPlanarRegion(g, nodeId, q, drag.here.srcTime, drag.here.assetId))
      return
    }
    if (drag.type === 'quadMove') {
      if (!drag.moved && Math.hypot(sx - drag.sx, sy - drag.sy) < DRAG_SLOP) return
      drag.moved = true
      let dx = at[0] - drag.start[0]
      let dy = at[1] - drag.start[1]
      if (event.shiftKey) {
        // 按住 Shift：只沿一个方向（按屏幕上挪得多的那边）
        if (Math.abs(dx * rect.w) >= Math.abs(dy * rect.h)) dy = 0
        else dx = 0
      }
      const q = drag.base.map((value, i) => value + (i % 2 === 0 ? dx : dy)) as Quad
      updateDraft((g) => setPlanarRegion(g, nodeId, q, drag.here.srcTime, drag.here.assetId))
      return
    }
    if (drag.type === 'quadNew') {
      if (!drag.moved && Math.hypot(sx - drag.sx, sy - drag.sy) < DRAG_SLOP) return
      if (!drag.moved && !beginDraft(timelineId)) return
      drag.moved = true
      const x0 = Math.min(drag.start[0], at[0])
      const y0 = Math.min(drag.start[1], at[1])
      const x1 = Math.max(drag.start[0], at[0])
      const y1 = Math.max(drag.start[1], at[1])
      const q: Quad = [x0, y0, x1, y0, x1, y1, x0, y1]
      if (quadValid(q)) updateDraft((g) => setPlanarRegion(g, nodeId, q, drag.here.srcTime, drag.here.assetId, { fresh: true }))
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
    if (drag.type === 'newBox') {
      if (drag.moved) {
        commitDraft(`${label}：框选主体`)
        return
      }
      // 没拖：点一下加一个点（Alt = 不要这里）
      const points = [...drag.base.points, { x: clamp01(drag.start[0]), y: clamp01(drag.start[1]), label: drag.negative ? (0 as const) : (1 as const) }]
      editGraph(timelineId, drag.negative ? `${label}：不要这里` : `${label}：要这里`, writePrompt({ ...drag.base, points }))
      return
    }
    if (drag.type === 'point') {
      if (drag.moved) {
        commitDraft(`${label}：挪提示点`)
        return
      }
      // 点一下已有的点：删掉它
      const points = drag.base.points.filter((_, i) => i !== drag.index)
      editGraph(timelineId, `${label}：删掉一个提示点`, writePrompt({ ...drag.base, points }))
      return
    }
    if (drag.type === 'boxCorner') {
      if (drag.moved) commitDraft(`${label}：改框`)
      else cancelDraft()
      return
    }
    if (drag.type === 'quadNew') {
      if (drag.moved) commitDraft(`${label}：框平面`)
      return
    }
    if (!drag.moved) {
      cancelDraft()
      return
    }
    commitDraft(drag.type === 'quadCorner' ? `${label}：拖区域的角` : `${label}：挪区域`)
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
      const r = root.getBoundingClientRect()
      const sx = event.clientX - r.left
      const sy = event.clientY - r.top
      setView((old) => {
        const cur = old ?? fitView(r.width, r.height)
        const zoom = Math.min(64, Math.max(0.02, cur.zoom * Math.exp(-event.deltaY * 0.0015)))
        const ix = (sx - r.width / 2 - cur.x) / cur.zoom
        const iy = (sy - r.height / 2 - cur.y) / cur.zoom
        return { zoom, x: sx - r.width / 2 - ix * zoom, y: sy - r.height / 2 - iy * zoom }
      })
    }
    root.addEventListener('wheel', onWheel, { passive: false })
    return () => root.removeEventListener('wheel', onWheel)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imgW, imgH])

  /** Backspace：删最后一个点，没有点就删框 */
  const removeLast = (): void => {
    if (!prompt || otherFrame) return
    if (prompt.points.length) editGraph(timelineId, `${label}：删掉一个提示点`, writePrompt({ ...prompt, points: prompt.points.slice(0, -1) }))
    else if (prompt.box) editGraph(timelineId, `${label}：删掉框`, writePrompt({ ...prompt, box: null }))
  }
  const restart = (): void => {
    editGraph(timelineId, `${label}：重新选主体`, (g) => clearMattePrompt(g, nodeId))
    setStatus('提示清掉了：重新框一下或者在主体上点一下')
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === ' ') {
      spaceRef.current = true
      event.preventDefault()
      event.stopPropagation()
      return
    }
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
    if (event.key === 'Escape' || event.key === 'Enter') exit()
    else if ((event.key === 'Delete' || event.key === 'Backspace') && mode === 'matte') removeLast()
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
  const frameTL = toScreen(0, 0)
  const frameW = imgW * v.zoom
  const frameH = imgH * v.zoom
  const mediaTL = toScreen(rect.x, rect.y)
  const cursorClass = spaceRef.current
    ? 'pan'
    : hover === 'point'
      ? 'point'
      : hover === 'boxCorner' || hover === 'quadCorner'
        ? 'resize'
        : hover === 'inside'
          ? 'move'
          : 'pen'
  const negatives = prompt?.points.filter((p) => p.label === 0).length ?? 0
  const positives = (prompt?.points.length ?? 0) - negatives
  const hud =
    mode === 'matte'
      ? otherFrame
        ? `「${label}」的提示画在第 ${(prompt?.refFrame ?? 0) + 1} 帧：在这一帧上框 / 点 = 从这一帧重新选（原来的提示清掉）· Enter / Esc 完成`
        : `选主体「${label}」：拖一个框框住主体 · 点一下 = 要这里 · Alt+点 / 右键 = 不要这里 · 点已有的点删掉、拖它挪 · 拖框的角改框 · Backspace 删上一个 · Enter / Esc 完成`
      : quadNorm
        ? `框平面「${label}」：拖四个角对到平面的四个角上 · 拖里面整体挪（Shift 只沿一个方向）· 空白处拖 = 重新框（跟踪数据清掉）· Enter / Esc 完成`
        : `框平面「${label}」：在要跟踪的平面上拖一个框，再把四个角拖到平面的四个角上 · Enter / Esc 完成`
  const jobText = job?.busy ? `${job.message ?? '处理中…'}${job.progress > 0 && job.progress < 1 ? ` ${Math.round(job.progress * 100)}%` : ''}` : job?.message
  const sourceText = source ? `图 ${imgW}×${imgH}` : '还看不到这张图（节点还没接到输出上，或者这一帧没有画面）'
  const alignText = info ? '' : source ? ' · 中间隔着合并等节点：按整张图对齐' : ''

  return (
    <div
      ref={rootRef}
      className={`s3d-mask-editor s3d-footage-editor s3d-mask-cursor-${cursorClass}`}
      tabIndex={0}
      data-footage-edit={nodeId}
      data-footage-mode={mode ?? ''}
      data-footage-frame={`${frameTL[0].toFixed(2)},${frameTL[1].toFixed(2)},${frameW.toFixed(2)},${frameH.toFixed(2)}`}
      data-footage-image={`${imgW}x${imgH}`}
      data-footage-rect={`${rect.x},${rect.y},${rect.w},${rect.h}`}
      data-footage-aligned={info ? '1' : '0'}
      data-footage-source={source ? (sourceId ?? '') : undefined}
      data-footage-time={typeof info?.srcTime === 'number' ? info.srcTime.toFixed(4) : undefined}
      data-matte-points={mode === 'matte' ? (prompt?.points.length ?? 0) : undefined}
      data-matte-neg={mode === 'matte' ? negatives : undefined}
      data-matte-box={mode === 'matte' ? (prompt?.box ? '1' : '0') : undefined}
      data-matte-ref={mode === 'matte' && prompt && prompt.refFrame >= 0 ? prompt.refFrame : undefined}
      data-matte-mask={mode === 'matte' && node && strOf(node, 'smartMask', '') ? '1' : undefined}
      data-planar-state={mode === 'planar' ? planarState : undefined}
      data-planar-region={mode === 'planar' && quadNorm ? formatQuad(quadNorm) : undefined}
      data-planar-quad={quadScreen ? quadScreen.map((p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(' ') : undefined}
      data-job={job?.busy ?? undefined}
      onPointerEnter={() => rootRef.current?.focus({ preventScroll: true })}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onPointerLeave={() => setHover(null)}
      onContextMenu={(event) => {
        event.preventDefault()
        event.stopPropagation()
      }}
      onDoubleClick={(event) => event.stopPropagation()}
      onKeyDown={onKeyDown}
    >
      <canvas ref={canvasRef} className="s3d-mask-canvas" />
      <svg className="s3d-mask-layer" width="100%" height="100%">
        <rect className="s3d-mask-frame" x={frameTL[0]} y={frameTL[1]} width={Math.max(0, frameW)} height={Math.max(0, frameH)} />
        {info && (rect.x !== 0 || rect.y !== 0 || rect.w !== imgW || rect.h !== imgH) ? (
          <rect className="s3d-footage-media" x={mediaTL[0]} y={mediaTL[1]} width={Math.max(0, rect.w * v.zoom)} height={Math.max(0, rect.h * v.zoom)} />
        ) : null}
        {mode === 'matte' && prompt?.box ? (
          <>
            <polygon className={`s3d-footage-box${otherFrame ? ' stale' : ''}`} points={boxCorners(prompt.box).map((p) => p.join(',')).join(' ')} />
            {!otherFrame
              ? boxCorners(prompt.box).map((p, k) => <rect key={k} className="s3d-mask-grip" x={p[0] - 4.5} y={p[1] - 4.5} width="9" height="9" />)
              : null}
          </>
        ) : null}
        {mode === 'matte'
          ? prompt?.points.map((q, i) => {
            const p = normToScreen(q.x, q.y)
            return (
              <g key={i} className={`s3d-footage-point ${q.label ? 'pos' : 'neg'}${otherFrame ? ' stale' : ''}`} data-point={i}>
                <circle cx={p[0]} cy={p[1]} r="6" />
                <line x1={p[0] - 3} y1={p[1]} x2={p[0] + 3} y2={p[1]} />
                {q.label ? <line x1={p[0]} y1={p[1] - 3} x2={p[0]} y2={p[1] + 3} /> : null}
              </g>
            )
          })
          : null}
        {expanded ? <polygon className="s3d-footage-quad expanded" points={expanded.map((p) => p.join(',')).join(' ')} /> : null}
        {quadScreen ? (
          <>
            <polygon className={`s3d-footage-quad state-${planarState}`} points={quadScreen.map((p) => p.join(',')).join(' ')} />
            <line className={`s3d-footage-diag state-${planarState}`} x1={quadScreen[0]?.[0]} y1={quadScreen[0]?.[1]} x2={quadScreen[2]?.[0]} y2={quadScreen[2]?.[1]} />
            <line className={`s3d-footage-diag state-${planarState}`} x1={quadScreen[1]?.[0]} y1={quadScreen[1]?.[1]} x2={quadScreen[3]?.[0]} y2={quadScreen[3]?.[1]} />
            {quadScreen.map((p, k) => (
              <rect key={k} className={`s3d-footage-corner state-${planarState}`} data-corner={k} x={p[0] - 5} y={p[1] - 5} width="10" height="10" />
            ))}
          </>
        ) : null}
      </svg>
      <div className="s3d-modal-hud s3d-mask-hud">{hud}</div>
      <div className="s3d-mask-bar" onPointerDown={(event) => event.stopPropagation()}>
        <span className={`s3d-mask-info${job?.error ? ' s3d-footage-error' : ''}`} title={jobText ?? undefined}>
          {jobText ? `${jobText} · ` : ''}
          {sourceText}
          {alignText} · {Math.round(v.zoom * 100)}%
          {mode === 'matte' ? ` · ${prompt?.box ? '有框' : '没框'}、要 ${positives} 个点、不要 ${negatives} 个点` : ''}
          {mode === 'planar' ? ` · ${quadNorm ? STATE_TEXT[planarState] : '还没框'}` : ''}
          {typeof info?.srcTime === 'number' ? ` · 素材 ${info.srcTime.toFixed(2)} 秒` : ''} · 滚轮缩放 · 空格 / 中键拖动平移 · Home 适配
        </span>
        {mode === 'matte' ? (
          <button type="button" className="s3d-head-btn" title="提示、识别结果、跟踪过的遮罩一起清掉（能撤销）" disabled={!prompted} onClick={restart}>
            重新选
          </button>
        ) : (
          <button
            type="button"
            className={`s3d-head-btn${showResult ? ' on' : ''}`}
            title="底下垫的图换成这个节点出的（贴好图 / 打好码的）"
            onClick={() => setShowResult((on) => !on)}
          >
            看结果
          </button>
        )}
        <button type="button" className="s3d-head-btn" title="适配窗口（Home）" onClick={() => setView(fitView())}>
          适配
        </button>
        <button type="button" className="s3d-head-btn on" title="完成（Enter / Esc）" onClick={exit}>
          完成
        </button>
      </div>
    </div>
  )
}
