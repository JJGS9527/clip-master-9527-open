/**
 * 封面编辑器的「抠像」窗口，AI 和手动两套工具都在这里：
 * - AI：点选 / 框选要保留的主体（SAM 2.1：第一次分析整张图几秒，之后每点一下几十毫秒），或者一键自动人像 / 主体；
 * - 手动（不用任何模型）：套索（按住拖 = 自由圈，一下一下点 = 多边形）、矩形 / 椭圆选区、魔棒（按颜色选，连续 / 全图）、
 *   保留笔 / 擦除笔，每个选区都能选「保留 / 去掉」；反选主体（整张保留 ↔ 从空白开始）；
 * 再收缩 / 扩展、羽化，应用成同样大小的透明 PNG（一步撤销，框和取景不动）。
 *
 * 打开的地方：图片属性「抠像…」、画布右键、编辑模式左侧工具栏、模板填空的每一格（都走 lib/coverMatte.openCoverMatte）。
 * 遮罩运算在 lib/matteMask.ts；放大到原图尺寸、贴合边缘、写 PNG 在主进程（main/coverMatte.ts）。
 * 窗口里的撤销 / 重做（Ctrl+Z / Ctrl+Shift+Z）只管窗口里的操作；应用之后在封面上 Ctrl+Z 撤回整次抠像。
 */
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactElement } from 'react'
import { createPortal } from 'react-dom'
import type { CoverCutoutMode, CoverMaskSourceResult } from '../../../shared/coverCutout'
import type { SamPrompt } from '../../../shared/samModel'
import { applyCoverMatte, coverMatteLabel, coverMatteSrc, loadImageAlpha } from '../lib/coverMatte'
import { colorSelect, composeMatte, lockMask, maskShare, matteMaskSize, resampleMask } from '../lib/matteMask'
import { SAM_DOWNLOAD_MB, downloadSamModel, refreshSamStatus, useSamModel } from '../lib/cv/samClient'
import { uiAction, uiFail } from '../lib/uiLog'
import { useEditor } from '../store'
import { useCover, type CoverMatteTarget } from '../store/coverStore'

type Tool = 'point' | 'box' | 'lasso' | 'rect' | 'ellipse' | 'wand' | 'keep' | 'erase'
type View = 'tint' | 'alpha' | 'mask'
type Box = [number, number, number, number]
type Pt = { x: number; y: number; label: 0 | 1 }
/** 保留 = 选中的地方一定留下；去掉 = 选中的地方一定去掉 */
type Mode = 'keep' | 'erase'
/** 一笔：坐标是图片比例（0..1），粗细是遮罩像素（长边 1024） */
type Stroke = { kind: 'stroke'; mode: Mode; size: number; pts: Array<[number, number]> }
/**
 * 手动的一步：画笔一笔 / 套索或多边形 / 矩形 / 椭圆 / 魔棒（坐标都是图片比例）。
 * 按顺序画进「保留」「去掉」两张画布（后画的说了算），撤销时整份重画
 */
type Op =
  | Stroke
  | { kind: 'poly'; mode: Mode; pts: Array<[number, number]> }
  | { kind: 'rect' | 'ellipse'; mode: Mode; box: Box }
  | { kind: 'wand'; mode: Mode; x: number; y: number; tol: number; contiguous: boolean }
/**
 * 窗口里一步操作之后的完整状态（撤销栈里存的就是它）。base = 没点选时用哪张底稿；
 * invert = 主体反过来（没底稿时 = 从空白开始，只留下圈出来的部分）
 */
type Edit = { points: Pt[]; box: Box | null; base: string; invert: boolean; strokes: Op[] }
type Doc = { edit: Edit; past: Edit[]; future: Edit[] }
type Source = Extract<CoverMaskSourceResult, { ok: true }>
type Layers = { keep: HTMLCanvasElement; remove: HTMLCanvasElement; view: HTMLCanvasElement; cut: HTMLCanvasElement }
type Drag =
  | { kind: 'pan'; id: number; x: number; y: number; panX: number; panY: number }
  | { kind: 'box'; id: number; from: [number, number]; to: [number, number] }
  | { kind: 'stroke'; id: number; last: [number, number] }
  | { kind: 'shape'; id: number; shape: 'rect' | 'ellipse'; mode: Mode; from: [number, number]; to: [number, number] }
  /** 套索按下：拖开了 = 自由圈（松手闭合），没拖开 = 多边形的一个点 */
  | { kind: 'lasso'; id: number; x: number; y: number; moved: boolean }
/** 正在圈的套索 / 多边形（还没闭合） */
type Lasso = { mode: Mode; pts: Array<[number, number]>; free: boolean }

const TOOLS: Array<{ id: Tool; label: string; icon: string; key: string; hint: string; ai?: boolean }> = [
  { id: 'point', label: '点选', icon: '◎', key: 'W', ai: true, hint: 'AI：左键点要保留的主体，右键（或 Alt+左键）点要去掉的地方；点在已有的点上删掉它' },
  { id: 'box', label: '框选', icon: '⬚', key: 'M', ai: true, hint: 'AI：拖一个框把主体框住（再拖一次换掉），框里再点几下更准' },
  {
    id: 'lasso',
    label: '套索',
    icon: '➰',
    key: 'L',
    hint: '按住拖 = 自由圈，松手闭合；一下一下点 = 多边形，点回起点 / 双击 / 回车闭合，Backspace 删上一个点，Esc 取消。右键 = 反着来'
  },
  { id: 'rect', label: '矩形', icon: '▭', key: 'R', hint: '拖一个矩形选区（按住 Shift 是正方形）。右键 = 反着来' },
  { id: 'ellipse', label: '椭圆', icon: '◯', key: 'O', hint: '拖一个椭圆选区（按住 Shift 是正圆）。右键 = 反着来' },
  { id: 'wand', label: '魔棒', icon: '✦', key: 'K', hint: '点一下按颜色选：颜色接近的一片（白底、绿幕、纯色背景）一下选中。容差在右边调。右键 = 反着来' },
  { id: 'keep', label: '保留笔', icon: '✚', key: 'B', hint: '涂到的地方一定保留（右键拖 = 擦除笔）' },
  { id: 'erase', label: '擦除笔', icon: '✖', key: 'E', hint: '涂到的地方一定去掉（右键拖 = 保留笔）' }
]

/** 选区类工具（套索 / 矩形 / 椭圆 / 魔棒）：左键按「选区模式」，右键 / Alt 反过来 */
const REGION_TOOLS = new Set<Tool>(['lasso', 'rect', 'ellipse', 'wand'])

const VIEWS: Array<{ id: View; label: string; hint: string }> = [
  { id: 'tint', label: '叠色', hint: '去掉的部分盖一层红色' },
  { id: 'alpha', label: '透明', hint: '去掉的部分显示成透明格子（应用后的样子）' },
  { id: 'mask', label: '黑白', hint: '白 = 保留，黑 = 去掉' }
]

const BASE_LABEL: Record<string, string> = {
  none: '整张图',
  source: '上次抠的结果',
  'auto:person': '自动人像',
  'auto:object': '自动主体'
}

const FG = '#34d399'
const BG = '#f87171'
const BOX = '#38bdf8'
/** 框选拖动小于这个（图片比例）算点一下 */
const CLICK_MOVE = 0.006
const HISTORY_MAX = 100
/** 保留不到这么多算「全抠掉了」，不让应用 */
const EMPTY_SHARE = 0.002
const MAX_POINTS = 48
const BRUSH_MIN = 4
const BRUSH_MAX = 240
const ZOOM_MAX = 8

const EMPTY_EDIT: Edit = { points: [], box: null, base: 'none', invert: false, strokes: [] }
/** 魔棒容差（滑块 0..100 → 颜色差 0..160） */
const WAND_SCALE = 1.6
/** 多边形：点到离起点这么近（设备像素）算闭合 */
const CLOSE_PX = 10

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v))
}

function boxOf(a: [number, number], b: [number, number]): Box {
  return [clamp01(Math.min(a[0], b[0])), clamp01(Math.min(a[1], b[1])), clamp01(Math.max(a[0], b[0])), clamp01(Math.max(a[1], b[1]))]
}

function makeCanvas(w: number, h: number, read: boolean): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, w)
  canvas.height = Math.max(1, h)
  // 笔迹画布每次合成都要读回：第一次取上下文时就声明，浏览器把它放在内存里（不走显卡来回拷）
  canvas.getContext('2d', read ? { willReadFrequently: true } : undefined)
  return canvas
}

/** 画一段笔迹：自己这张画布画上，另一张擦掉（后画的说了算） */
function paintStroke(layers: Layers, size: { w: number; h: number }, stroke: Stroke, from: [number, number] | null, to: [number, number]): void {
  const pairs: Array<[HTMLCanvasElement, GlobalCompositeOperation]> =
    stroke.mode === 'keep'
      ? [
        [layers.keep, 'source-over'],
        [layers.remove, 'destination-out']
      ]
      : [
        [layers.remove, 'source-over'],
        [layers.keep, 'destination-out']
      ]
  for (const [canvas, op] of pairs) {
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) continue
    ctx.globalCompositeOperation = op
    ctx.fillStyle = '#fff'
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = stroke.size
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    if (from) {
      ctx.moveTo(from[0] * size.w, from[1] * size.h)
      ctx.lineTo(to[0] * size.w, to[1] * size.h)
      ctx.stroke()
    } else {
      ctx.arc(to[0] * size.w, to[1] * size.h, stroke.size / 2, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalCompositeOperation = 'source-over'
  }
}

/** 魔棒算出来的选区（按遮罩尺寸的一张白色透明度图）：撤销重画时不用再泛洪一遍 */
const wandCache = new WeakMap<Op, HTMLCanvasElement>()

function wandCanvas(op: Extract<Op, { kind: 'wand' }>, size: { w: number; h: number }, pixels: Uint8ClampedArray | null): HTMLCanvasElement | null {
  const hit = wandCache.get(op)
  if (hit) return hit
  if (!pixels) return null
  const mask = colorSelect(pixels, size.w, size.h, op.x * size.w, op.y * size.h, op.tol * WAND_SCALE, op.contiguous)
  const canvas = makeCanvas(size.w, size.h, false)
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const img = ctx.createImageData(size.w, size.h)
  for (let i = 0, j = 0; i < mask.length; i += 1, j += 4) {
    img.data[j] = 255
    img.data[j + 1] = 255
    img.data[j + 2] = 255
    img.data[j + 3] = mask[i] as number
  }
  ctx.putImageData(img, 0, 0)
  wandCache.set(op, canvas)
  return canvas
}

/** 画一个选区（套索 / 多边形 / 矩形 / 椭圆 / 魔棒）：自己这张画布画上，另一张擦掉（后画的说了算） */
function paintRegion(layers: Layers, size: { w: number; h: number }, op: Exclude<Op, Stroke>, pixels: Uint8ClampedArray | null): void {
  const wand = op.kind === 'wand' ? wandCanvas(op, size, pixels) : null
  if (op.kind === 'wand' && !wand) return
  const pairs: Array<[HTMLCanvasElement, GlobalCompositeOperation]> =
    op.mode === 'keep'
      ? [
        [layers.keep, 'source-over'],
        [layers.remove, 'destination-out']
      ]
      : [
        [layers.remove, 'source-over'],
        [layers.keep, 'destination-out']
      ]
  for (const [canvas, composite] of pairs) {
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) continue
    ctx.save()
    ctx.globalCompositeOperation = composite
    ctx.fillStyle = '#fff'
    if (op.kind === 'wand' && wand) {
      ctx.drawImage(wand, 0, 0)
    } else if (op.kind === 'poly') {
      ctx.beginPath()
      op.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x * size.w, y * size.h) : ctx.moveTo(x * size.w, y * size.h)))
      ctx.closePath()
      ctx.fill('nonzero')
    } else if (op.kind === 'rect') {
      const [x0, y0, x1, y1] = op.box
      ctx.fillRect(x0 * size.w, y0 * size.h, (x1 - x0) * size.w, (y1 - y0) * size.h)
    } else if (op.kind === 'ellipse') {
      const [x0, y0, x1, y1] = op.box
      ctx.beginPath()
      ctx.ellipse(((x0 + x1) / 2) * size.w, ((y0 + y1) / 2) * size.h, ((x1 - x0) / 2) * size.w, ((y1 - y0) / 2) * size.h, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }
}

/** 一步手动操作整个画上去（画笔一笔从头画到尾） */
function paintOp(layers: Layers, size: { w: number; h: number }, op: Op, pixels: Uint8ClampedArray | null): void {
  if (op.kind !== 'stroke') {
    paintRegion(layers, size, op, pixels)
    return
  }
  let prev: [number, number] | null = null
  for (const p of op.pts) {
    paintStroke(layers, size, op, prev, p)
    prev = p
  }
}

/** 撤销 / 清空之后按操作列表重画两张画布 */
function replayStrokes(layers: Layers, size: { w: number; h: number }, ops: Op[], pixels: Uint8ClampedArray | null): void {
  for (const canvas of [layers.keep, layers.remove]) canvas.getContext('2d', { willReadFrequently: true })?.clearRect(0, 0, canvas.width, canvas.height)
  for (const op of ops) paintOp(layers, size, op, pixels)
}

/** 两个矩形角点 → 框；square = 按住 Shift 拖成正方形 / 正圆（按图片像素算） */
function shapeBox(from: [number, number], to: [number, number], square: boolean, aspect: number): Box {
  if (!square) return [Math.min(from[0], to[0]), Math.min(from[1], to[1]), Math.max(from[0], to[0]), Math.max(from[1], to[1])]
  const dx = to[0] - from[0]
  const dy = (to[1] - from[1]) / aspect
  const s = Math.max(Math.abs(dx), Math.abs(dy))
  const x1 = from[0] + Math.sign(dx || 1) * s
  const y1 = from[1] + Math.sign(dy || 1) * s * aspect
  return [Math.min(from[0], x1), Math.min(from[1], y1), Math.max(from[0], x1), Math.max(from[1], y1)]
}

/** 图片在画布上的位置（设备像素）：适应窗口，再按缩放 / 平移 */
function fitRect(canvas: HTMLCanvasElement, source: Source, view: { zoom: number; panX: number; panY: number }): { x: number; y: number; w: number; h: number } {
  const dpr = window.devicePixelRatio || 1
  const pad = 16 * dpr
  const aspect = source.width / Math.max(1, source.height)
  let fw = Math.max(1, canvas.width - pad * 2)
  let fh = fw / aspect
  const maxH = Math.max(1, canvas.height - pad * 2)
  if (fh > maxH) {
    fh = maxH
    fw = fh * aspect
  }
  const w = fw * view.zoom
  const h = fh * view.zoom
  return { x: (canvas.width - w) / 2 + view.panX, y: (canvas.height - h) / 2 + view.panY, w, h }
}

function canvasPoint(canvas: HTMLCanvasElement, event: { clientX: number; clientY: number }): { x: number; y: number } {
  const box = canvas.getBoundingClientRect()
  return {
    x: (event.clientX - box.left) * (canvas.width / Math.max(1, box.width)),
    y: (event.clientY - box.top) * (canvas.height / Math.max(1, box.height))
  }
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('预览图读不出来'))
    image.src = url
  })
}

/** 封面窗口的 AI 抠像弹窗：App 里常驻，useCover.matteTarget 有值时打开 */
export function CoverMatteDialog(): ReactElement | null {
  const target = useCover((state) => state.matteTarget)
  if (!target) return null
  return <MatteWindow key={target.kind === 'bg' ? 'bg' : `layer:${target.key}`} target={target} />
}

function MatteWindow({ target }: { target: CoverMatteTarget }): ReactElement {
  const setMatteTarget = useCover((state) => state.setMatteTarget)
  const setStatus = useEditor((state) => state.setStatus)
  const samStatus = useSamModel((state) => state.status)
  const samDownload = useSamModel((state) => state.download)
  const samDownloadError = useSamModel((state) => state.error)

  // 打开时的图：应用时比对，期间被换掉了就不动它
  const [src] = useState(() => coverMatteSrc(target))
  const [label] = useState(() => coverMatteLabel(target))
  const [source, setSource] = useState<Source | null>(null)
  const [image, setImage] = useState<HTMLImageElement | null>(null)
  const [loadError, setLoadError] = useState('')
  const [tool, setToolState] = useState<Tool>('point')
  /** 选区工具左键是「保留」还是「去掉」 */
  const [regionMode, setRegionMode] = useState<Mode>('keep')
  const [wandTol, setWandTol] = useState(28)
  const [wandContiguous, setWandContiguous] = useState(true)
  const [brush, setBrush] = useState(40)
  const [grow, setGrow] = useState(0)
  const [feather, setFeather] = useState(0)
  const [snap, setSnap] = useState(true)
  const [view, setView] = useState<View>('tint')
  const [doc, setDoc] = useState<Doc>({ edit: EMPTY_EDIT, past: [], future: [] })
  const [busy, setBusy] = useState<'' | CoverCutoutMode | 'apply'>('')
  const [samBusy, setSamBusy] = useState(false)
  const [samNote, setSamNote] = useState('')
  const [message, setMessage] = useState('')
  const [share, setShare] = useState(1)
  const [zoom, setZoom] = useState(1)
  const edit = doc.edit

  const dialogRef = useRef<HTMLDivElement | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const sizeRef = useRef({ w: 1024, h: 576 })
  const basesRef = useRef(new Map<string, Uint8Array>())
  const initialBaseRef = useRef('none')
  /** 别人做的透明 PNG 自带的透明度：窗口里乘上显示，应用时主进程也乘 */
  const lockRef = useRef<Uint8Array | null>(null)
  const layersRef = useRef<Layers | null>(null)
  const paintedRef = useRef<Op[]>(EMPTY_EDIT.strokes)
  const strokeRef = useRef<Stroke | null>(null)
  /** 预览图按遮罩尺寸的像素（魔棒按颜色选用） */
  const pixelsRef = useRef<Uint8ClampedArray | null>(null)
  /** 正在圈的套索 / 多边形 */
  const lassoRef = useRef<Lasso | null>(null)
  /** 用户自己挑过工具了（没挑过、又没装 SAM 时默认换成套索） */
  const toolPickedRef = useRef(false)
  const samRef = useRef<{ sig: string; mask: Uint8Array } | null>(null)
  const samWantRef = useRef<{ sig: string; prompt: SamPrompt } | null>(null)
  const samRunningRef = useRef(false)
  /** 最近一次合成的遮罩（发给主进程的就是它；还没乘原图透明度） */
  const finalRef = useRef<Uint8Array | null>(null)
  /** 窗口里显示的遮罩（乘过原图透明度） */
  const shownRef = useRef<Uint8Array | null>(null)
  const viewRef = useRef({ zoom: 1, panX: 0, panY: 0 })
  const hoverRef = useRef<{ x: number; y: number } | null>(null)
  const dragRef = useRef<Drag | null>(null)
  const spaceRef = useRef(false)
  /** 按着 Shift：矩形 / 椭圆拖成正方形 / 正圆 */
  const shiftRef = useRef(false)
  const aliveRef = useRef(true)
  const rafRef = useRef(0)
  const composeDirtyRef = useRef(true)
  const checkerRef = useRef<CanvasPattern | null>(null)
  const docRef = useRef(doc)
  docRef.current = doc
  // rAF、原生事件里读最新的状态
  const stRef = useRef({ edit, view, grow, feather, tool, brush, source, image, regionMode, wandTol, wandContiguous })
  stRef.current = { edit, view, grow, feather, tool, brush, source, image, regionMode, wandTol, wandContiguous }

  /** 换工具：没圈完的套索作废 */
  const setTool = useCallback((next: Tool): void => {
    toolPickedRef.current = true
    lassoRef.current = null
    setToolState(next)
  }, [])

  const samInstalled = samStatus?.installed
  const dirty = doc.past.length > 0 || grow !== 0 || feather !== 0
  const hasPrompts = edit.points.length > 0 || edit.box !== null
  const promptSig = hasPrompts ? JSON.stringify([edit.points, edit.box]) : ''

  // ── 合成 + 绘制（攒到下一帧做一次） ──

  const compose = (): void => {
    const layers = layersRef.current
    const st = stRef.current
    if (!layers || !st.source) return
    const { w, h } = sizeRef.current
    const base = basesRef.current.get(st.edit.base) ?? null
    const prompted = st.edit.points.length > 0 || st.edit.box !== null
    // 点选的结果还没回来时先显示底稿
    const subject = prompted ? (samRef.current?.mask ?? base) : base
    const painted = st.edit.strokes.length > 0 || strokeRef.current !== null
    const read = (canvas: HTMLCanvasElement): Uint8ClampedArray | null =>
      painted ? (canvas.getContext('2d', { willReadFrequently: true })?.getImageData(0, 0, w, h).data ?? null) : null
    const final = composeMatte({ w, h, subject, invert: st.edit.invert, keep: read(layers.keep), remove: read(layers.remove), grow: st.grow, feather: st.feather })
    finalRef.current = final
    const shown = lockMask(final, lockRef.current)
    shownRef.current = shown
    const vctx = layers.view.getContext('2d')
    if (vctx) {
      const pixels = vctx.createImageData(w, h)
      const d = pixels.data
      for (let i = 0, j = 0; i < shown.length; i += 1, j += 4) {
        const m = shown[i] as number
        if (st.view === 'tint') {
          d[j] = 239
          d[j + 1] = 68
          d[j + 2] = 68
          d[j + 3] = Math.round((255 - m) * 0.55)
        } else if (st.view === 'alpha') {
          d[j + 3] = m
        } else {
          d[j] = m
          d[j + 1] = m
          d[j + 2] = m
          d[j + 3] = 255
        }
      }
      vctx.putImageData(pixels, 0, 0)
    }
    if (st.view === 'alpha' && st.image) {
      const cctx = layers.cut.getContext('2d')
      if (cctx) {
        cctx.globalCompositeOperation = 'source-over'
        cctx.clearRect(0, 0, layers.cut.width, layers.cut.height)
        cctx.drawImage(st.image, 0, 0, layers.cut.width, layers.cut.height)
        cctx.globalCompositeOperation = 'destination-in'
        cctx.imageSmoothingEnabled = true
        cctx.drawImage(layers.view, 0, 0, layers.cut.width, layers.cut.height)
        cctx.globalCompositeOperation = 'source-over'
      }
    }
    const s = maskShare(shown)
    setShare((prev) => (Math.abs(prev - s) > 0.0005 ? s : prev))
  }

  const draw = (): void => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const st = stRef.current
    const layers = layersRef.current
    const dpr = window.devicePixelRatio || 1
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalCompositeOperation = 'source-over'
    ctx.fillStyle = '#0d0e11'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    if (!st.source || !st.image || !layers) return
    const r = fitRect(canvas, st.source, viewRef.current)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    if (st.view === 'alpha') {
      if (!checkerRef.current) {
        const s = Math.max(4, Math.round(8 * dpr))
        const tile = makeCanvas(s * 2, s * 2, false)
        const tctx = tile.getContext('2d')
        if (tctx) {
          tctx.fillStyle = '#3a3d44'
          tctx.fillRect(0, 0, s * 2, s * 2)
          tctx.fillStyle = '#26282d'
          tctx.fillRect(0, 0, s, s)
          tctx.fillRect(s, s, s, s)
        }
        checkerRef.current = ctx.createPattern(tile, 'repeat')
      }
      ctx.fillStyle = checkerRef.current ?? '#333'
      ctx.fillRect(r.x, r.y, r.w, r.h)
      ctx.drawImage(layers.cut, r.x, r.y, r.w, r.h)
    } else if (st.view === 'mask') {
      ctx.drawImage(layers.view, r.x, r.y, r.w, r.h)
    } else {
      ctx.drawImage(st.image, r.x, r.y, r.w, r.h)
      ctx.drawImage(layers.view, r.x, r.y, r.w, r.h)
    }
    // 框（拖动中的框优先）
    const drag = dragRef.current
    const box = drag?.kind === 'box' ? boxOf(drag.from, drag.to) : st.edit.box
    if (box) {
      ctx.save()
      ctx.setLineDash([6 * dpr, 4 * dpr])
      ctx.lineWidth = 2 * dpr
      ctx.strokeStyle = BOX
      ctx.strokeRect(r.x + box[0] * r.w, r.y + box[1] * r.h, (box[2] - box[0]) * r.w, (box[3] - box[1]) * r.h)
      ctx.restore()
    }
    // 点：绿 = 保留，红 = 去掉
    for (const p of st.edit.points) {
      const x = r.x + p.x * r.w
      const y = r.y + p.y * r.h
      ctx.beginPath()
      ctx.arc(x, y, 6 * dpr, 0, Math.PI * 2)
      ctx.fillStyle = p.label ? FG : BG
      ctx.fill()
      ctx.lineWidth = 2 * dpr
      ctx.strokeStyle = '#fff'
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(x - 3 * dpr, y)
      ctx.lineTo(x + 3 * dpr, y)
      if (p.label) {
        ctx.moveTo(x, y - 3 * dpr)
        ctx.lineTo(x, y + 3 * dpr)
      }
      ctx.lineWidth = 1.5 * dpr
      ctx.strokeStyle = '#0b0c0f'
      ctx.stroke()
    }
    const hover = hoverRef.current
    const tone = (mode: Mode, alpha: number): string => (mode === 'keep' ? `rgba(52, 211, 153, ${alpha})` : `rgba(248, 113, 113, ${alpha})`)
    // 正在拖的矩形 / 椭圆选区
    if (drag?.kind === 'shape') {
      const [x0, y0, x1, y1] = shapeBox(drag.from, drag.to, shiftRef.current, st.source.width / Math.max(1, st.source.height))
      ctx.save()
      ctx.beginPath()
      if (drag.shape === 'rect') ctx.rect(r.x + x0 * r.w, r.y + y0 * r.h, (x1 - x0) * r.w, (y1 - y0) * r.h)
      else ctx.ellipse(r.x + ((x0 + x1) / 2) * r.w, r.y + ((y0 + y1) / 2) * r.h, ((x1 - x0) / 2) * r.w, ((y1 - y0) / 2) * r.h, 0, 0, Math.PI * 2)
      ctx.fillStyle = tone(drag.mode, 0.18)
      ctx.fill()
      ctx.setLineDash([6 * dpr, 4 * dpr])
      ctx.lineWidth = 2 * dpr
      ctx.strokeStyle = tone(drag.mode, 1)
      ctx.stroke()
      ctx.restore()
    }
    // 正在圈的套索 / 多边形：已经圈过的线 + 最后一个点到光标的橡皮筋 + 起点（靠近了高亮，点上去就闭合）
    const lasso = lassoRef.current
    if (lasso && lasso.pts.length) {
      ctx.save()
      ctx.beginPath()
      lasso.pts.forEach(([x, y], i) => (i ? ctx.lineTo(r.x + x * r.w, r.y + y * r.h) : ctx.moveTo(r.x + x * r.w, r.y + y * r.h)))
      if (!lasso.free && hover) ctx.lineTo(hover.x, hover.y)
      if (lasso.pts.length > 2) {
        ctx.fillStyle = tone(lasso.mode, 0.14)
        ctx.fill()
      }
      ctx.setLineDash([6 * dpr, 4 * dpr])
      ctx.lineWidth = 2 * dpr
      ctx.strokeStyle = tone(lasso.mode, 1)
      ctx.stroke()
      ctx.setLineDash([])
      const [sx, sy] = lasso.pts[0] as [number, number]
      const near = Boolean(hover) && !lasso.free && lasso.pts.length > 2 && Math.hypot(r.x + sx * r.w - (hover?.x ?? 0), r.y + sy * r.h - (hover?.y ?? 0)) <= CLOSE_PX * dpr
      ctx.beginPath()
      ctx.arc(r.x + sx * r.w, r.y + sy * r.h, (near ? 7 : 4.5) * dpr, 0, Math.PI * 2)
      ctx.fillStyle = near ? '#ffffff' : tone(lasso.mode, 1)
      ctx.fill()
      if (!lasso.free) {
        for (const [x, y] of lasso.pts.slice(1)) {
          ctx.beginPath()
          ctx.arc(r.x + x * r.w, r.y + y * r.h, 3 * dpr, 0, Math.PI * 2)
          ctx.fillStyle = tone(lasso.mode, 1)
          ctx.fill()
        }
      }
      ctx.restore()
    }
    // 笔刷大小的光标
    if (hover && (st.tool === 'keep' || st.tool === 'erase') && drag?.kind !== 'pan') {
      const radius = Math.max(1, ((st.brush / sizeRef.current.w) * r.w) / 2)
      ctx.beginPath()
      ctx.arc(hover.x, hover.y, radius, 0, Math.PI * 2)
      ctx.lineWidth = 3 * dpr
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)'
      ctx.stroke()
      ctx.lineWidth = 1.5 * dpr
      ctx.strokeStyle = st.tool === 'keep' ? FG : BG
      ctx.stroke()
    }
  }

  const frameRef = useRef<() => void>(() => undefined)
  frameRef.current = () => {
    if (composeDirtyRef.current) {
      composeDirtyRef.current = false
      compose()
    }
    draw()
  }
  const invalidate = useCallback((recompose = false): void => {
    if (recompose) composeDirtyRef.current = true
    if (rafRef.current) return
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0
      if (aliveRef.current) frameRef.current()
    })
  }, [])

  useEffect(() => {
    aliveRef.current = true
    // 焦点拿进窗口：不然焦点还停在封面窗口的按钮上，按 Ctrl+Z / Delete 会被封面窗口自己的按键处理接走
    dialogRef.current?.focus()
    return () => {
      aliveRef.current = false
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
      rafRef.current = 0
    }
  }, [])

  // ── 读图：预览图、输出尺寸、底稿 / 原图透明度 ──

  useEffect(() => {
    if (!src) {
      setLoadError('这张图已经不在了（或者不是本机图片），关掉窗口重新打开')
      return
    }
    let alive = true
    void refreshSamStatus()
    void (async () => {
      try {
        const res = await window.desktop.coverMaskSource({ path: src })
        if (!alive) return
        if (!res.ok) {
          setLoadError(res.message)
          return
        }
        const size = matteMaskSize(res.width / Math.max(1, res.height))
        const img = await loadImage(window.desktop.toMediaUrl(res.preview))
        let alpha: Uint8Array | null = null
        if (res.hasAlpha) alpha = await loadImageAlpha(window.desktop.toMediaUrl(src), size.w, size.h)
        if (!alive) return
        sizeRef.current = size
        layersRef.current = {
          keep: makeCanvas(size.w, size.h, true),
          remove: makeCanvas(size.w, size.h, true),
          view: makeCanvas(size.w, size.h, false),
          cut: makeCanvas(img.naturalWidth, img.naturalHeight, false)
        }
        // 魔棒按颜色选：预览图按遮罩尺寸的像素读一份
        const px = makeCanvas(size.w, size.h, true)
        const pctx = px.getContext('2d', { willReadFrequently: true })
        if (pctx) {
          pctx.imageSmoothingQuality = 'high'
          pctx.drawImage(img, 0, 0, size.w, size.h)
          pixelsRef.current = pctx.getImageData(0, 0, size.w, size.h).data
        }
        // 这里抠过的图：它的透明度是底稿（抠掉的部分还能用保留笔找回来）；别人的透明图：透明度锁住（透明处本来就没东西）
        let base = 'none'
        if (alpha && res.ours) {
          basesRef.current.set('source', alpha)
          base = 'source'
        } else if (alpha) {
          lockRef.current = alpha
        }
        initialBaseRef.current = base
        const first: Edit = { ...EMPTY_EDIT, base }
        docRef.current = { edit: first, past: [], future: [] }
        setDoc(docRef.current)
        setImage(img)
        setSource(res)
      } catch (error) {
        if (alive) setLoadError(uiFail('cover', 'AI 抠像窗口读图失败', error))
      }
    })()
    return () => {
      alive = false
    }
  }, [src])

  // ── 画布尺寸跟着窗口 ──

  useEffect(() => {
    const stage = stageRef.current
    const canvas = canvasRef.current
    if (!stage || !canvas) return
    const fit = (): void => {
      const dpr = window.devicePixelRatio || 1
      const w = Math.max(1, Math.round(stage.clientWidth * dpr))
      const h = Math.max(1, Math.round(stage.clientHeight * dpr))
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
      }
      invalidate(false)
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(stage)
    return () => observer.disconnect()
  }, [invalidate])

  // 滚轮缩放（原生监听：React 的 wheel 是被动的，拦不住外层滚动）
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const onWheel = (event: WheelEvent): void => {
      event.preventDefault()
      const st = stRef.current
      if (!st.source) return
      const v = viewRef.current
      const r = fitRect(canvas, st.source, v)
      const p = canvasPoint(canvas, event)
      const z = Math.min(ZOOM_MAX, Math.max(1, v.zoom * Math.exp(-event.deltaY * 0.0015)))
      if (z === v.zoom) return
      // 光标下的那个像素不动
      const u = (p.x - r.x) / r.w
      const t = (p.y - r.y) / r.h
      const w2 = (r.w / v.zoom) * z
      const h2 = (r.h / v.zoom) * z
      v.zoom = z
      v.panX = z === 1 ? 0 : p.x - u * w2 - (canvas.width - w2) / 2
      v.panY = z === 1 ? 0 : p.y - t * h2 - (canvas.height - h2) / 2
      setZoom(z)
      invalidate(false)
    }
    canvas.addEventListener('wheel', onWheel, { passive: false })
    return () => canvas.removeEventListener('wheel', onWheel)
  }, [invalidate])

  // ── 状态变了：撤销 / 清空要重画笔迹；其余都是重新合成 ──

  useEffect(() => {
    const layers = layersRef.current
    if (layers && edit.strokes !== paintedRef.current) {
      replayStrokes(layers, sizeRef.current, edit.strokes, pixelsRef.current)
      paintedRef.current = edit.strokes
    }
    invalidate(true)
  }, [edit, grow, feather, view, image, invalidate])

  // ── 点选 / 框选 → SAM（停手 120ms 再发；一次只跑一个，跑的时候又改了就跑完接着跑最新的） ──

  const pumpRef = useRef<() => Promise<void>>(async () => undefined)
  pumpRef.current = async () => {
    const st = stRef.current.source
    if (samRunningRef.current || !src || !st) return
    const job = samWantRef.current
    if (!job) return
    samWantRef.current = null
    samRunningRef.current = true
    setSamBusy(true)
    try {
      const { w, h } = sizeRef.current
      const res = await window.desktop.samSegment({ path: src, time: 0, fps: 30, aspect: st.width / Math.max(1, st.height), prompt: job.prompt, maskLong: 1024 })
      if (!aliveRef.current) return
      if (res.ok) {
        samRef.current = { sig: job.sig, mask: resampleMask(res.alpha, res.w, res.h, w, h) }
        setSamNote(
          res.score > 0
            ? `SAM ${res.provider === 'dml' ? '显卡' : 'CPU'} · ${res.ms} ms${res.cached ? '' : '（含分析整张图）'}`
            : '这里没认出主体：换个位置点，或者拖一个框把它框住'
        )
        invalidate(true)
      } else {
        if (res.missingModel) void refreshSamStatus()
        setSamNote(res.message)
      }
    } catch (error) {
      if (aliveRef.current) setSamNote(uiFail('cover', 'AI 抠像点选识别失败', error))
    } finally {
      samRunningRef.current = false
      if (aliveRef.current) {
        if (samWantRef.current) void pumpRef.current()
        else setSamBusy(false)
      }
    }
  }

  useEffect(() => {
    if (!promptSig || !source || samInstalled === false) {
      samWantRef.current = null
      // 点都撤掉了：旧结果作废（不然下次点选、新结果回来之前会闪一下上回的）
      if (!promptSig) samRef.current = null
      return
    }
    const [points, box] = JSON.parse(promptSig) as [Pt[], Box | null]
    const timer = setTimeout(() => {
      samWantRef.current = { sig: promptSig, prompt: { box, points } }
      void pumpRef.current()
    }, 120)
    return () => clearTimeout(timer)
  }, [promptSig, source, samInstalled])

  // ── 操作 ──

  const commit = (make: (prev: Edit) => Edit): Edit => {
    const d = docRef.current
    const next: Doc = { edit: make(d.edit), past: [...d.past, d.edit].slice(-HISTORY_MAX), future: [] }
    docRef.current = next
    setDoc(next)
    return next.edit
  }

  const undo = (): void => {
    if (dragRef.current) return
    if (lassoRef.current) {
      // 圈到一半先撤掉这一圈
      lassoRef.current = null
      invalidate(false)
      return
    }
    const d = docRef.current
    const prev = d.past[d.past.length - 1]
    if (!prev) {
      setMessage('窗口里没有可撤销的了')
      return
    }
    docRef.current = { edit: prev, past: d.past.slice(0, -1), future: [d.edit, ...d.future].slice(0, HISTORY_MAX) }
    setDoc(docRef.current)
  }

  const redo = (): void => {
    if (dragRef.current) return
    const d = docRef.current
    const next = d.future[0]
    if (!next) {
      setMessage('窗口里没有可重做的了')
      return
    }
    docRef.current = { edit: next, past: [...d.past, d.edit].slice(-HISTORY_MAX), future: d.future.slice(1) }
    setDoc(docRef.current)
  }

  const clearAll = (): void => {
    const e = docRef.current.edit
    lassoRef.current = null
    if (!e.points.length && !e.box && !e.strokes.length && !e.invert && e.base === initialBaseRef.current) return
    commit(() => ({ ...EMPTY_EDIT, base: initialBaseRef.current }))
    setMessage('已清空点、框、选区和笔迹（Ctrl+Z 可撤销）')
  }

  /** 反选主体：整张保留 ↔ 整张去掉（有底稿 / 点选结果时把它反过来）；选区和笔迹不动 */
  const toggleInvert = (): void => {
    const next = commit((prev) => ({ ...prev, invert: !prev.invert }))
    setMessage(next.invert ? '已反选：原来保留的变成去掉（没底稿时 = 从空白开始，只留下圈出来 / 涂出来的部分）' : '已取消反选')
  }

  /**
   * 加一步手动操作（画笔一笔 / 选区）。马上画到画布上（不等撤销重画）。
   * 主体还是「整张保留」时第一次圈「保留」：自动反选成从空白开始 —— 不然圈了等于没圈（本来就全保留）
   */
  const addOp = (op: Op, painted = false): void => {
    const layers = layersRef.current
    if (!layers) return
    if (!painted) paintOp(layers, sizeRef.current, op, pixelsRef.current)
    let auto = false
    const next = commit((prev) => {
      const whole = prev.base === 'none' && !prev.points.length && !prev.box && !prev.invert
      auto = op.mode === 'keep' && whole && !prev.strokes.some((item) => item.mode === 'keep')
      return { ...prev, invert: auto ? true : prev.invert, strokes: [...prev.strokes, op] }
    })
    // 画布上已经画好了，别再重画一遍
    paintedRef.current = next.strokes
    if (auto) setMessage('整张图原来都是保留的：已改成「只留下圈出来的部分」（工具栏「反选」可以切回来）')
    invalidate(true)
  }

  /** 套索 / 多边形闭合：至少三个点才算一个区域 */
  const finishLasso = (): void => {
    const lasso = lassoRef.current
    lassoRef.current = null
    if (lasso && lasso.pts.length >= 3) addOp({ kind: 'poly', mode: lasso.mode, pts: lasso.pts })
    else if (lasso) setMessage('套索至少要三个点才圈得出一块')
    invalidate(false)
  }

  const runAuto = async (mode: CoverCutoutMode): Promise<void> => {
    if (busy || !src || !source) return
    setBusy(mode)
    setMessage(mode === 'person' ? '正在自动识别人像…（第一次要加载模型，几秒到十几秒）' : '正在自动识别主体…（第一次要加载模型，几秒到十几秒）')
    uiAction('cover', 'AI 抠像：自动', { mode })
    try {
      const res = await window.desktop.cutoutCoverImage({ path: src, mode, raw: true })
      if (!aliveRef.current) return
      if (!res.ok) {
        setMessage(res.message)
        return
      }
      const { w, h } = sizeRef.current
      const alpha = await loadImageAlpha(window.desktop.toMediaUrl(res.path), w, h)
      if (!aliveRef.current) return
      basesRef.current.set(`auto:${mode}`, alpha)
      // 自动结果当新的底稿：点选清掉（点选优先于底稿），笔迹留着接着修
      commit((prev) => ({ ...prev, points: [], box: null, base: `auto:${mode}` }))
      setMessage(`已自动抠出${mode === 'person' ? '人像' : '主体'}（${res.modelName}）：边角不对用保留笔 / 擦除笔修`)
    } catch (error) {
      if (aliveRef.current) setMessage(uiFail('cover', 'AI 抠像自动抠图失败', error))
    } finally {
      if (aliveRef.current) setBusy('')
    }
  }

  const apply = async (): Promise<void> => {
    if (busy || !src || !source) return
    if (composeDirtyRef.current) {
      composeDirtyRef.current = false
      compose()
    }
    const mask = finalRef.current
    const shown = shownRef.current
    if (!mask || !shown) return
    if (maskShare(shown) < EMPTY_SHARE) {
      setMessage('整张图都被抠掉了：先点一下要保留的主体，或者用套索 / 保留笔把要留的圈出来')
      return
    }
    setBusy('apply')
    setMessage('正在按原图尺寸合成透明图…')
    const { w, h } = sizeRef.current
    const ops = docRef.current.edit.strokes
    uiAction('cover', '抠像：应用', {
      目标: target.kind === 'bg' ? '底图' : target.key,
      点: docRef.current.edit.points.length,
      框: Boolean(docRef.current.edit.box),
      笔迹: ops.filter((op) => op.kind === 'stroke').length,
      选区: ops.filter((op) => op.kind === 'poly' || op.kind === 'rect' || op.kind === 'ellipse').length,
      魔棒: ops.filter((op) => op.kind === 'wand').length,
      反选: docRef.current.edit.invert,
      底稿: docRef.current.edit.base,
      收缩扩展: grow,
      羽化: feather,
      贴合: snap && feather === 0
    })
    try {
      const res = await window.desktop.coverMaskApply({ path: src, mask, w, h, snap: snap && feather === 0 })
      if (!aliveRef.current) return
      if (!res.ok) {
        setMessage(res.message)
        return
      }
      setStatus(applyCoverMatte(target, src, res.path))
      setMatteTarget(null)
    } catch (error) {
      if (aliveRef.current) setMessage(uiFail('cover', 'AI 抠像应用失败', error))
    } finally {
      if (aliveRef.current) setBusy('')
    }
  }

  const requestClose = async (): Promise<void> => {
    if (busy === 'apply') return
    if (dirty) {
      const choice = await window.desktop.confirmDialog({
        title: '放弃这次抠像？',
        message: '窗口里的点选、选区、笔迹还没应用到封面上，关掉就丢了。',
        buttons: ['继续抠像', '放弃'],
        defaultId: 0,
        cancelId: 0,
        type: 'question'
      })
      if (choice !== 1) return
    }
    uiAction('cover', '关闭抠像窗口', { 改过: dirty })
    setMatteTarget(null)
  }

  const fitView = (): void => {
    viewRef.current = { zoom: 1, panX: 0, panY: 0 }
    setZoom(1)
    invalidate(false)
  }

  // 键盘：Esc 关、Ctrl+Z 撤销、W / M / B / E 换工具、[ ] 笔刷大小、空格按住拖动平移
  const keyRef = useRef({ requestClose, undo, redo, toggleInvert, finishLasso, setTool })
  keyRef.current = { requestClose, undo, redo, toggleInvert, finishLasso, setTool }
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Shift') shiftRef.current = true
      const el = event.target instanceof HTMLElement ? event.target : null
      const typing =
        !!el &&
        (el.tagName === 'TEXTAREA' ||
          el.isContentEditable ||
          (el.tagName === 'INPUT' && !['range', 'checkbox', 'radio', 'button'].includes((el as HTMLInputElement).type)))
      if (event.key === 'Escape') {
        event.preventDefault()
        // 正在圈套索：Esc 只取消这一圈，不关窗口
        if (lassoRef.current) {
          lassoRef.current = null
          invalidate(false)
          return
        }
        void keyRef.current.requestClose()
        return
      }
      if (typing) return
      const ctrl = event.ctrlKey || event.metaKey
      const key = event.key.toLowerCase()
      if (ctrl && ((key === 'z' && event.shiftKey) || key === 'y')) {
        event.preventDefault()
        keyRef.current.redo()
        return
      }
      if (ctrl && key === 'z') {
        event.preventDefault()
        keyRef.current.undo()
        return
      }
      if (ctrl && event.shiftKey && key === 'i') {
        event.preventDefault()
        keyRef.current.toggleInvert()
        return
      }
      if (lassoRef.current && !lassoRef.current.free) {
        if (event.key === 'Enter') {
          event.preventDefault()
          keyRef.current.finishLasso()
          return
        }
        if (event.key === 'Backspace' || event.key === 'Delete') {
          event.preventDefault()
          const lasso = lassoRef.current
          lasso.pts.pop()
          if (!lasso.pts.length) lassoRef.current = null
          invalidate(false)
          return
        }
      }
      if (ctrl || event.altKey) return
      if (event.key === ' ') {
        spaceRef.current = true
        event.preventDefault()
        return
      }
      const pick = TOOLS.find((item) => item.key.toLowerCase() === key)
      if (pick) {
        event.preventDefault()
        keyRef.current.setTool(pick.id)
      } else if (key === 'x') {
        // X：选区模式「保留 ↔ 去掉」
        setRegionMode((m) => (m === 'keep' ? 'erase' : 'keep'))
      } else if (key === '[') {
        setBrush((b) => Math.max(BRUSH_MIN, Math.round(b / 1.2)))
      } else if (key === ']') {
        setBrush((b) => Math.min(BRUSH_MAX, Math.round(b * 1.2)))
      }
    }
    const onKeyUp = (event: KeyboardEvent): void => {
      if (event.key === ' ') spaceRef.current = false
      if (event.key === 'Shift') {
        shiftRef.current = false
        invalidate(false)
      }
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [invalidate])

  // 工具 / 笔刷大小变了：光标重画
  useEffect(() => invalidate(false), [tool, brush, invalidate])

  // 没装 SAM（点选 / 框选用不了）、用户也还没挑过工具：默认换成套索，打开就能手动圈
  useEffect(() => {
    if (samStatus && !samStatus.installed && !toolPickedRef.current) setToolState((t) => (t === 'point' || t === 'box' ? 'lasso' : t))
  }, [samStatus])

  // ── 画布上的鼠标 ──

  const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    const canvas = canvasRef.current
    const st = stRef.current
    const layers = layersRef.current
    if (!canvas || !st.source || !layers || busy === 'apply') return
    const p = canvasPoint(canvas, event)
    if (event.button === 1 || (event.button === 0 && spaceRef.current)) {
      event.preventDefault()
      canvas.setPointerCapture(event.pointerId)
      dragRef.current = { kind: 'pan', id: event.pointerId, x: p.x, y: p.y, panX: viewRef.current.panX, panY: viewRef.current.panY }
      return
    }
    if (event.button !== 0 && event.button !== 2) return
    const r = fitRect(canvas, st.source, viewRef.current)
    const n: [number, number] = [(p.x - r.x) / r.w, (p.y - r.y) / r.h]
    const inside = n[0] >= 0 && n[0] <= 1 && n[1] >= 0 && n[1] <= 1
    if (st.tool === 'keep' || st.tool === 'erase') {
      canvas.setPointerCapture(event.pointerId)
      const mode: Mode = (st.tool === 'keep') === (event.button === 0) ? 'keep' : 'erase'
      const stroke: Stroke = { kind: 'stroke', mode, size: st.brush, pts: [n] }
      strokeRef.current = stroke
      paintStroke(layers, sizeRef.current, stroke, null, n)
      dragRef.current = { kind: 'stroke', id: event.pointerId, last: n }
      invalidate(true)
      return
    }
    if (REGION_TOOLS.has(st.tool)) {
      // 左键按「选区模式」，右键 / Alt 反过来
      const flip = event.button === 2 || event.altKey
      const mode: Mode = flip === (st.regionMode === 'keep') ? 'erase' : 'keep'
      // 选区可以从图外面拖进来（贴边圈），坐标夹到图边上
      const c: [number, number] = [clamp01(n[0]), clamp01(n[1])]
      if (st.tool === 'wand') {
        if (!inside) return
        addOp({ kind: 'wand', mode, x: c[0], y: c[1], tol: st.wandTol, contiguous: st.wandContiguous })
        return
      }
      if (st.tool === 'rect' || st.tool === 'ellipse') {
        canvas.setPointerCapture(event.pointerId)
        dragRef.current = { kind: 'shape', id: event.pointerId, shape: st.tool, mode, from: c, to: c }
        invalidate(false)
        return
      }
      // 套索：正在点多边形 → 点回起点闭合，否则加一个点；没在圈 → 开始一圈（拖开了就是自由圈）
      const dpr = window.devicePixelRatio || 1
      const lasso = lassoRef.current
      if (lasso && !lasso.free) {
        const [sx, sy] = lasso.pts[0] as [number, number]
        if (lasso.pts.length > 2 && Math.hypot(r.x + sx * r.w - p.x, r.y + sy * r.h - p.y) <= CLOSE_PX * dpr) {
          finishLasso()
          return
        }
        const [lx, ly] = lasso.pts[lasso.pts.length - 1] as [number, number]
        // 双击会连着点两下：和上一个点重合的不加
        if (Math.hypot((c[0] - lx) * r.w, (c[1] - ly) * r.h) > 3 * dpr) lasso.pts.push(c)
        invalidate(false)
        return
      }
      canvas.setPointerCapture(event.pointerId)
      lassoRef.current = { mode, pts: [c], free: false }
      dragRef.current = { kind: 'lasso', id: event.pointerId, x: p.x, y: p.y, moved: false }
      invalidate(false)
      return
    }
    if (!inside) return
    if (samInstalled === false) {
      setMessage(`点选 / 框选要先下载 SAM 2.1 模型（右侧，约 ${SAM_DOWNLOAD_MB} MB）；不想下载可以用「自动人像 / 自动主体」+ 画笔`)
      return
    }
    if (st.tool === 'box' && event.button === 0 && !event.altKey) {
      canvas.setPointerCapture(event.pointerId)
      dragRef.current = { kind: 'box', id: event.pointerId, from: n, to: n }
      invalidate(false)
      return
    }
    // 点选（框选工具下的右键 / Alt 也是加「去掉」点）；点在已有的点上 = 删掉它
    const dpr = window.devicePixelRatio || 1
    const hit = st.edit.points.findIndex((q) => Math.hypot(r.x + q.x * r.w - p.x, r.y + q.y * r.h - p.y) <= 9 * dpr)
    if (hit >= 0) {
      commit((prev) => ({ ...prev, points: prev.points.filter((_, i) => i !== hit) }))
      return
    }
    if (st.edit.points.length >= MAX_POINTS) {
      setMessage(`点太多了（最多 ${MAX_POINTS} 个）：删掉几个，或者用画笔修`)
      return
    }
    const label: 0 | 1 = event.button === 2 || event.altKey ? 0 : 1
    commit((prev) => ({ ...prev, points: [...prev.points, { x: clamp01(n[0]), y: clamp01(n[1]), label }] }))
  }

  const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    const canvas = canvasRef.current
    const st = stRef.current
    if (!canvas || !st.source) return
    const p = canvasPoint(canvas, event)
    hoverRef.current = p
    const drag = dragRef.current
    if (!drag || drag.id !== event.pointerId) {
      // 画笔光标、多边形的橡皮筋跟着鼠标走
      if (st.tool === 'keep' || st.tool === 'erase' || lassoRef.current) invalidate(false)
      return
    }
    if (drag.kind === 'pan') {
      viewRef.current.panX = drag.panX + p.x - drag.x
      viewRef.current.panY = drag.panY + p.y - drag.y
      invalidate(false)
      return
    }
    const r = fitRect(canvas, st.source, viewRef.current)
    const n: [number, number] = [(p.x - r.x) / r.w, (p.y - r.y) / r.h]
    if (drag.kind === 'box' || drag.kind === 'shape') {
      drag.to = [clamp01(n[0]), clamp01(n[1])]
      invalidate(false)
      return
    }
    if (drag.kind === 'lasso') {
      const lasso = lassoRef.current
      if (!lasso) return
      const dpr = window.devicePixelRatio || 1
      if (!drag.moved && Math.hypot(p.x - drag.x, p.y - drag.y) > 4 * dpr) {
        drag.moved = true
        lasso.free = true
      }
      if (lasso.free) {
        const c: [number, number] = [clamp01(n[0]), clamp01(n[1])]
        const [lx, ly] = lasso.pts[lasso.pts.length - 1] as [number, number]
        const { w, h } = sizeRef.current
        // 一圈几千个点没意义：挪了两个遮罩像素以上才记
        if (Math.hypot((c[0] - lx) * w, (c[1] - ly) * h) >= 2) lasso.pts.push(c)
      }
      invalidate(false)
      return
    }
    const stroke = strokeRef.current
    const layers = layersRef.current
    if (!stroke || !layers) return
    const { w, h } = sizeRef.current
    // 挪得太少不记点（一笔几百个点没意义，撤销重画也慢）
    if (Math.hypot((n[0] - drag.last[0]) * w, (n[1] - drag.last[1]) * h) < Math.max(1, stroke.size * 0.12)) return
    stroke.pts.push(n)
    paintStroke(layers, sizeRef.current, stroke, drag.last, n)
    drag.last = n
    invalidate(true)
  }

  const onPointerUp = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    const drag = dragRef.current
    if (!drag || drag.id !== event.pointerId) return
    dragRef.current = null
    if (drag.kind === 'box') {
      const box = boxOf(drag.from, drag.to)
      if (box[2] - box[0] < CLICK_MOVE && box[3] - box[1] < CLICK_MOVE) {
        // 没拖开：当成点了一个「保留」点
        if (stRef.current.edit.points.length < MAX_POINTS) {
          commit((prev) => ({ ...prev, points: [...prev.points, { x: clamp01(drag.from[0]), y: clamp01(drag.from[1]), label: 1 }] }))
        }
      } else {
        commit((prev) => ({ ...prev, box }))
      }
    } else if (drag.kind === 'shape') {
      const st = stRef.current
      const box = shapeBox(drag.from, drag.to, shiftRef.current, (st.source?.width ?? 1) / Math.max(1, st.source?.height ?? 1)).map(clamp01) as Box
      if (box[2] - box[0] < CLICK_MOVE || box[3] - box[1] < CLICK_MOVE) setMessage('拖开一点才是一个选区')
      else addOp({ kind: drag.shape, mode: drag.mode, box })
    } else if (drag.kind === 'lasso') {
      // 拖开了 = 自由圈，松手就闭合；没拖开 = 多边形的第一个点，接着一下一下点
      if (drag.moved) finishLasso()
    } else if (drag.kind === 'stroke') {
      const stroke = strokeRef.current
      strokeRef.current = null
      // 画布上已经一段段画好了
      if (stroke) addOp(stroke, true)
    }
    invalidate(false)
  }

  // ── 界面 ──

  const ready = Boolean(source && image)
  const baseLabel = lockRef.current && edit.base === 'none' ? '原图（自带透明）' : (BASE_LABEL[edit.base] ?? edit.base)
  const regionCount = edit.strokes.filter((op) => op.kind !== 'stroke').length
  const subjectLabel =
    (hasPrompts
      ? `点选：${edit.points.filter((p) => p.label === 1).length} 保留 · ${edit.points.filter((p) => p.label === 0).length} 去掉${edit.box ? ' · 框' : ''}`
      : edit.invert && edit.base === 'none' && !lockRef.current
        ? '从空白开始（只留圈出来的）'
        : `底稿：${baseLabel}`) +
    (edit.invert && (hasPrompts || edit.base !== 'none' || lockRef.current) ? ' · 已反选' : '') +
    (regionCount ? ` · 选区 ${regionCount}` : '')
  const toolHint = TOOLS.find((item) => item.id === tool)?.hint ?? ''
  const footNote =
    loadError ||
    message ||
    (samBusy ? (samRef.current ? '识别中…' : '正在分析整张图（第一次要加载模型，几秒）…') : '') ||
    (hasPrompts ? samNote : '') ||
    toolHint
  const samActive = samDownload && samDownload.phase !== 'error'
  const canApply = ready && dirty && !busy && share >= EMPTY_SHARE
  const title = `抠像 · ${label}`

  return createPortal(
    <div className="music-dialog__backdrop">
      <div ref={dialogRef} className="music-dialog cover-matte" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
        <header className="music-dialog__head">
          <strong>{title}</strong>
          <span className="cover-matte__hint">AI 点选 / 自动，或者用套索、矩形、椭圆、魔棒、画笔手动圈（手动不用下载模型）；应用后换成同样大小的透明 PNG，框和取景不动</span>
          <button type="button" className="sub-mini" title="关闭（Esc）" onClick={() => void requestClose()}>
            ✕
          </button>
        </header>
        <div className="cover-matte__body">
          <aside className="cover-matte__tools" aria-label="抠像工具">
            {TOOLS.map((item, index) => (
              <span key={item.id} style={{ display: 'contents' }}>
                {/* AI 两个 / 手动选区四个 / 画笔两个之间隔开 */}
                {index === 2 || index === 6 ? <span className="cover-tools__sep" /> : null}
                <button
                  type="button"
                  className={`cover-tool${tool === item.id ? ' is-on' : ''}`}
                  title={`${item.label}${item.ai ? '（AI · SAM 2.1）' : ''}（${item.key}）：${item.hint}`}
                  aria-pressed={tool === item.id}
                  onClick={() => setTool(item.id)}
                >
                  <i>{item.icon}</i>
                  <span>{item.ai ? `AI ${item.label}` : item.label}</span>
                </button>
              </span>
            ))}
            <span className="cover-tools__sep" />
            <button
              type="button"
              className={`cover-tool${edit.invert ? ' is-on' : ''}`}
              disabled={!ready || Boolean(busy)}
              title="反选主体（Ctrl+Shift+I）：整张保留 ↔ 从空白开始；有底稿 / 点选结果时把它反过来（抠掉主体、留下背景）。选区和笔迹不变"
              aria-pressed={edit.invert}
              onClick={toggleInvert}
            >
              <i>◑</i>
              <span>反选</span>
            </button>
            <button type="button" className="cover-tool" disabled={!doc.past.length || Boolean(busy)} title="撤销窗口里的上一步（Ctrl+Z）" onClick={undo}>
              <i>↶</i>
              <span>撤销</span>
            </button>
            <button type="button" className="cover-tool" disabled={!doc.future.length || Boolean(busy)} title="重做（Ctrl+Shift+Z / Ctrl+Y）" onClick={redo}>
              <i>↷</i>
              <span>重做</span>
            </button>
            <button type="button" className="cover-tool" disabled={!ready || Boolean(busy)} title="清掉所有点、框、选区和笔迹，回到打开时的样子" onClick={clearAll}>
              <i>⟲</i>
              <span>清空</span>
            </button>
          </aside>
          <div ref={stageRef} className={`cover-matte__stage cover-matte__stage--${tool}`}>
            <canvas
              ref={canvasRef}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              onPointerLeave={() => {
                hoverRef.current = null
                invalidate(false)
              }}
              onContextMenu={(event) => event.preventDefault()}
              // 多边形套索：双击闭合
              onDoubleClick={() => {
                if (lassoRef.current && !lassoRef.current.free) finishLasso()
              }}
              // 中键是平移：别让浏览器进自动滚动
              onMouseDown={(event) => {
                if (event.button === 1) event.preventDefault()
              }}
              onAuxClick={(event) => event.preventDefault()}
            />
            {!ready ? <div className="cover-matte__loading">{loadError || '正在读图…'}</div> : null}
            {ready ? <span className="cover-matte__badge">{subjectLabel}</span> : null}
            {ready ? (
              <div className="cover-matte__zoom">
                <span>{Math.round(zoom * 100)}%</span>
                <button type="button" className="sub-mini" disabled={zoom === 1} title="缩放复位（滚轮缩放，空格 / 中键拖动平移）" onClick={fitView}>
                  适应
                </button>
              </div>
            ) : null}
          </div>
          <div className="cover-matte__side">
            <section className="cover-matte__group">
              <h4>手动选区（不用模型）</h4>
              <div className="cover-matte__btns" role="group" aria-label="选区模式">
                <button
                  type="button"
                  className={`sub-mini${regionMode === 'keep' ? ' sub-mini--primary' : ''}`}
                  aria-pressed={regionMode === 'keep'}
                  title="套索 / 矩形 / 椭圆 / 魔棒圈到的地方保留（X 键切换；右键圈 = 去掉）"
                  onClick={() => setRegionMode('keep')}
                >
                  ✚ 保留
                </button>
                <button
                  type="button"
                  className={`sub-mini${regionMode === 'erase' ? ' sub-mini--primary' : ''}`}
                  aria-pressed={regionMode === 'erase'}
                  title="套索 / 矩形 / 椭圆 / 魔棒圈到的地方去掉（X 键切换；右键圈 = 保留）"
                  onClick={() => setRegionMode('erase')}
                >
                  ✖ 去掉
                </button>
              </div>
              <label className="cover-matte__row" title="魔棒：颜色差多少以内算一片（白底、纯色背景 15–30；渐变背景调大）">
                <span>魔棒容差</span>
                <input type="range" min={1} max={100} value={wandTol} onChange={(event) => setWandTol(Number(event.target.value))} />
                <em>{wandTol}</em>
              </label>
              <label className="cover-matte__check" title="开 = 只选和点到的地方连在一起的那一片；关 = 整张图里颜色接近的全选（白底产品图一下去掉整片背景）">
                <input type="checkbox" checked={wandContiguous} onChange={(event) => setWandContiguous(event.target.checked)} />
                魔棒只选相连的一片
              </label>
              <p className="cover-matte__note">
                套索按住拖 = 自由圈；一下一下点 = 多边形（点回起点 / 双击 / 回车闭合）。整张图都保留时第一次圈「保留」，会自动改成只留圈出来的部分；
                白底产品图：魔棒选「去掉」点一下背景。
              </p>
            </section>
            <section className="cover-matte__group">
              <h4>AI 自动</h4>
              <div className="cover-matte__btns">
                <button type="button" className="sub-mini" disabled={!ready || Boolean(busy)} title="一键抠出人像当底稿（模型在 设置 → AI 抠像 下载）" onClick={() => void runAuto('person')}>
                  {busy === 'person' ? '识别中…' : '自动人像'}
                </button>
                <button type="button" className="sub-mini" disabled={!ready || Boolean(busy)} title="一键抠出画面主体（物件、美食、宠物）当底稿" onClick={() => void runAuto('object')}>
                  {busy === 'object' ? '识别中…' : '自动主体'}
                </button>
              </div>
              <p className="cover-matte__note">自动的结果当底稿，再用画笔修；点选会重新识别、盖过底稿。</p>
            </section>
            <section className="cover-matte__group">
              <h4>AI 点选 / 框选（SAM 2.1）</h4>
              {samStatus && !samStatus.installed ? (
                <div className="sam-model-bar">
                  <p className="hint hint--warn" style={{ marginTop: 0 }}>
                    点一下就分出主体要用 SAM 2.1 分割模型（约 {SAM_DOWNLOAD_MB} MB，和视频「自定义抠像」共用，下一次就够）。
                  </p>
                  {samActive ? (
                    <>
                      <div className="track-progress" title={samDownload.message}>
                        <span style={{ width: `${samDownload.percent}%` }} />
                      </div>
                      <p className="hint">{samDownload.message}</p>
                    </>
                  ) : (
                    <button type="button" className="btn btn--primary" onClick={() => void downloadSamModel()}>
                      下载智能抠像模型
                    </button>
                  )}
                  {samDownloadError ? <p className="hint hint--warn">{samDownloadError}</p> : null}
                </div>
              ) : (
                <p className="cover-matte__note">
                  左键点主体（绿点）、右键点不要的地方（红点）；或者拖个框。{samStatus?.provider ? `推理：${samStatus.provider === 'dml' ? '显卡' : 'CPU'}` : ''}
                </p>
              )}
            </section>
            <section className="cover-matte__group">
              <h4>画笔</h4>
              <label className="cover-matte__row" title="笔刷直径（按图片长边 1024 算；[ ] 键调）">
                <span>大小</span>
                <input type="range" min={BRUSH_MIN} max={BRUSH_MAX} value={brush} onChange={(event) => setBrush(Number(event.target.value))} />
                <em>{brush}</em>
              </label>
            </section>
            <section className="cover-matte__group">
              <h4>边缘</h4>
              <label className="cover-matte__row" title="负数 = 往里收（去掉边上的杂色），正数 = 往外扩">
                <span>收缩 / 扩展</span>
                <input type="range" min={-24} max={24} value={grow} onChange={(event) => setGrow(Number(event.target.value))} />
                <em>{grow}</em>
              </label>
              <label className="cover-matte__row" title="边缘过渡的宽度（0 = 不羽化）">
                <span>羽化</span>
                <input type="range" min={0} max={40} value={feather} onChange={(event) => setFeather(Number(event.target.value))} />
                <em>{feather}</em>
              </label>
              <label className="cover-matte__check" title={feather > 0 ? '羽化时不做边缘贴合（贴合会把羽化又收紧）' : '应用时按原图的明暗边缘把遮罩边贴上去（头发丝、衣服轮廓更自然）'}>
                <input type="checkbox" checked={snap && feather === 0} disabled={feather > 0} onChange={(event) => setSnap(event.target.checked)} />
                应用时贴合边缘
              </label>
            </section>
            <section className="cover-matte__group">
              <h4>显示</h4>
              <div className="cover-matte__btns">
                {VIEWS.map((item) => (
                  <button key={item.id} type="button" className={`sub-mini${view === item.id ? ' sub-mini--primary' : ''}`} title={item.hint} aria-pressed={view === item.id} onClick={() => setView(item.id)}>
                    {item.label}
                  </button>
                ))}
              </div>
              <p className="cover-matte__note">滚轮缩放，空格或中键拖动平移；Ctrl+Z 撤销、Ctrl+Shift+Z 重做窗口里的操作。</p>
            </section>
          </div>
        </div>
        <footer className="music-dialog__foot">
          <span className="music-dialog__msg" title={footNote}>
            {footNote}
          </span>
          <div className="cover-matte__actions">
            {ready ? <span className="cover-matte__share">保留 {Math.round(share * 1000) / 10}%</span> : null}
            <button type="button" className="btn" disabled={busy === 'apply'} onClick={() => void requestClose()}>
              取消
            </button>
            <button
              type="button"
              className="btn btn--primary"
              disabled={!canApply}
              title={!dirty ? '先点选主体、自动抠图，或者用套索 / 魔棒 / 画笔圈一下' : share < EMPTY_SHARE ? '整张都被抠掉了' : '换成抠好的透明图（封面上 Ctrl+Z 可撤销）'}
              onClick={() => void apply()}
            >
              {busy === 'apply' ? '应用中…' : '应用'}
            </button>
          </div>
        </footer>
      </div>
    </div>,
    document.body
  )
}
