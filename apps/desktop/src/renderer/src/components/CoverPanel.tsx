import { motionAssetById, motionControls, stickerAssetById, stickerControls } from '@kb/preview-engine'
import type { MotionValues } from '@kb/preview-engine'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactElement
} from 'react'
import { exportCoverAs } from '../lib/coverExport'
import {
  COVER_ASPECTS,
  COVER_KIND_LABEL,
  coverHasAnimation,
  coverLayerBox,
  coverLayerRotation,
  coverMovePatch,
  coverRotatePatch,
  coverScalePatch,
  coverSize,
  drawCoverSpec,
  hitTestCover,
  subscribeCoverImages,
  type CoverShapeLayer,
  type CoverSpec
} from '../lib/coverDraw'
import {
  COVER_FRAME_SOURCES,
  coverSourceFromPath,
  fitImageBox,
  grabCoverFrame,
  type CoverFrameResult,
  type CoverFrameSource
} from '../lib/coverFrames'
import { openCoverMatte } from '../lib/coverMatte'
import {
  coverLayerCutoutable,
  replaceCoverImage,
  replaceCoverImageFromAsset,
  replaceCoverImageFromFile,
  replaceCoverImageFromFrame,
  saveCoverTemplate
} from '../lib/coverTemplates'
import {
  coverGaps,
  coverLayerRect,
  coverOtherRects,
  coverScalePivot,
  coverSnapMove,
  coverSnapScale,
  coverSnapTargets,
  drawCoverOverlay,
  type CoverGuide,
  type CoverOverlay
} from '../lib/coverSnap'
import { droppedFilePaths, readAssetId, readMotionId, readStickerId } from '../lib/dnd'
import { grantMedia } from '../lib/mediaGrant'
import { uiAction, uiFail } from '../lib/uiLog'
import { useEditor } from '../store'
import { useCover, type CoverMatteTarget } from '../store/coverStore'
import { usePresets } from '../store/presetStore'
import { ColorInput } from './ColorInput'
import { ContextMenu, type ContextMenuItem } from './ContextMenu'
import { CoverLayersPanel } from './CoverLayersPanel'
import { CoverTemplateFill } from './CoverTemplateFill'
import { CoverVariantChips } from './CoverVariantChips'
import { MonitorStage } from './MonitorStage'

/** 元素参数默认值（贴纸/动效各自的默认） */
function paramsOf(kind: 'sticker' | 'motion', id: string): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  if (kind === 'sticker') {
    const def = stickerAssetById(id)
    if (!def) return out
    for (const spec of stickerControls(def)) out[spec.key] = spec.default
    return out
  }
  const def = motionAssetById(id)
  if (!def) return out
  for (const spec of motionControls(def)) out[spec.key] = spec.default
  return out
}

type CoverTool = 'select' | 'brush' | 'text' | 'rect' | 'ellipse' | 'line' | 'arrow' | 'eyedropper' | 'measure'

const TOOLS: Array<{ id: CoverTool; label: string; icon: string; key: string; hint: string }> = [
  { id: 'select', label: '选择', icon: '↖', key: 'V', hint: '点选、拖动；角点缩放、上方手柄旋转（Shift 锁方向 / 15°）' },
  { id: 'brush', label: '画笔', icon: '✎', key: 'B', hint: '按住拖动画笔迹' },
  { id: 'text', label: '文字', icon: 'T', key: 'T', hint: '在画布上点一下放一段文字，右侧改内容和样式' },
  { id: 'rect', label: '矩形', icon: '▭', key: 'R', hint: '拖出矩形（Shift = 正方形）' },
  { id: 'ellipse', label: '椭圆', icon: '◯', key: 'E', hint: '拖出椭圆（Shift = 正圆）' },
  { id: 'line', label: '直线', icon: '╱', key: 'L', hint: '拖出直线（Shift 锁 45°）' },
  { id: 'arrow', label: '箭头', icon: '➚', key: 'A', hint: '拖出箭头（Shift 锁 45°）' },
  { id: 'eyedropper', label: '吸管', icon: '◉', key: 'I', hint: '点画布取色，作为画笔 / 文字 / 形状的颜色' },
  {
    id: 'measure',
    label: '量尺',
    icon: '⟷',
    key: 'M',
    hint: '拖一条线量长度、角度和 Δx / Δy（像素 = 导出像素；端点吸附到边和中线，Shift 锁 45°，Esc 清掉）'
  }
]

/** 吸附距离（屏幕像素）：画布缩放显示时按比例折成画布像素，手感不随窗口大小变 */
const SNAP_SCREEN_PX = 6

const TOOL_BY_KEY = new Map(TOOLS.map((tool) => [tool.key.toLowerCase(), tool.id] as const))

function toHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((value) => value.toString(16).padStart(2, '0')).join('')}`
}

/** 底栏比例下拉的短名（底栏限定一行，完整说明放在 title 里） */
function aspectShortLabel(id: string): string {
  return id === 'auto' ? '自动比例' : id
}

/** 画布播放动画时的最短帧间隔：封面画布满分辨率，30 帧/秒足够看清动作，不必跟满刷新率 */
const ANIM_FRAME_MS = 33

/**
 * 封面窗口。
 *
 * 两种形态，由底栏的「图像编辑」开关切换：
 * - **关**（默认）：原来的简洁窗口 —— 画布 + 底栏，拖贴纸 / 动效 / 素材上来，画布上直接拖、缩放、旋转；
 * - **开**：图像编辑窗口 —— 画布左边是工具（选择、画笔、文字、形状、吸管），右边是图层列表和属性。
 *
 * 底图和图层的数据都在 coverStore 里，AI 对话里的封面工具改的也是同一份，两边实时同步。
 */
export function CoverPanel(): ReactElement {
  const project = useEditor((state) => state.project)
  const setStatus = useEditor((state) => state.setStatus)

  const aspect = useCover((state) => state.aspect)
  const bgColor = useCover((state) => state.bgColor)
  const bgSrc = useCover((state) => state.bgSrc)
  const bgDataUrl = useCover((state) => state.bgDataUrl)
  const bgFit = useCover((state) => state.bgFit)
  const layers = useCover((state) => state.layers)
  const selectedKey = useCover((state) => state.selectedKey)
  const editMode = useCover((state) => state.editMode)
  const canUndo = useCover((state) => state.past.length > 0)
  const canRedo = useCover((state) => state.future.length > 0)
  const add = useCover((state) => state.add)
  const addLayer = useCover((state) => state.addLayer)
  const remove = useCover((state) => state.remove)
  const select = useCover((state) => state.select)
  const updateLayer = useCover((state) => state.updateLayer)
  const patchLayerLive = useCover((state) => state.patchLayerLive)
  const reorder = useCover((state) => state.reorder)
  const duplicate = useCover((state) => state.duplicate)
  const setAspect = useCover((state) => state.setAspect)
  const setBackground = useCover((state) => state.setBackground)
  const setEditMode = useCover((state) => state.setEditMode)
  const setFocusTextKey = useCover((state) => state.setFocusTextKey)
  const loadSpec = useCover((state) => state.loadSpec)
  const clearCanvas = useCover((state) => state.clearCanvas)
  const animPreview = useCover((state) => state.animPreview)
  const setAnimPreview = useCover((state) => state.setAnimPreview)
  const checkpoint = useCover((state) => state.checkpoint)
  const undo = useCover((state) => state.undo)
  const redo = useCover((state) => state.redo)
  const applyRequest = usePresets((state) => state.applyRequest)
  const consumeApply = usePresets((state) => state.consumeApply)
  const templateFill = useCover((state) => state.templateFill)
  const setTemplateFill = useCover((state) => state.setTemplateFill)

  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [dragOver, setDragOver] = useState(false)
  const [busy, setBusy] = useState(false)
  const [tool, setTool] = useState<CoverTool>('select')
  const [color, setColor] = useState('#ffffff')
  const [brushWidth, setBrushWidth] = useState(12)
  const [frameSource, setFrameSource] = useState<CoverFrameSource>('composite')
  /** key = 图层；kind=library = 「从素材库换图」的第二层菜单 */
  const [menu, setMenu] = useState<{ x: number; y: number; key: string; kind?: 'library' } | null>(null)
  /** 「存模板」时底栏里的名字输入框；null = 没在起名 */
  const [naming, setNaming] = useState<string | null>(null)
  const frameLabel = COVER_FRAME_SOURCES.find((item) => item.id === frameSource)?.label ?? '合成帧'

  const size = coverSize(aspect, project.width, project.height)
  const W = size.W
  const H = size.H

  const spec = useMemo<CoverSpec>(
    () => ({
      aspect,
      bgColor,
      ...(bgSrc ? { bgSrc } : {}),
      ...(bgDataUrl ? { bgDataUrl } : {}),
      bgFit,
      layers
    }),
    [aspect, bgColor, bgSrc, bgDataUrl, bgFit, layers]
  )
  const specRef = useRef(spec)
  specRef.current = spec
  /** 画布播放动画时的当前时刻（秒）；undefined = 定格（画各层的静帧时刻） */
  const animTimeRef = useRef<number | undefined>(undefined)
  /** 正在拖动 / 缩放 / 旋转的图层和这一刻贴上的参考线；null = 没在变换 */
  const dragRef = useRef<{ key: string; guides: CoverGuide[] } | null>(null)
  /** 量尺工具画出来的线（画布像素）；null = 没有 */
  const rulerRef = useRef<{ x1: number; y1: number; x2: number; y2: number; guides: CoverGuide[] } | null>(null)
  const snapOn = useCover((state) => state.snapOn)
  const setSnapOn = useCover((state) => state.setSnapOn)
  const measureOn = useCover((state) => state.measureOn)
  const setMeasureOn = useCover((state) => state.setMeasureOn)

  /** 一个屏幕像素合多少画布像素（画布按 CSS 缩放显示） */
  const screenScale = (): number => {
    const rect = canvasRef.current?.getBoundingClientRect()
    return rect && rect.width > 0 ? W / rect.width : 1
  }

  const draw = useCallback((): void => {
    const canvas = canvasRef.current
    if (!canvas) return
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W
      canvas.height = H
    }
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const state = useCover.getState()
    const current = specRef.current
    drawCoverSpec(ctx, current, W, H, {
      withSelection: state.selectedKey,
      time: animTimeRef.current
    })
    /**
     * 吸附参考线 / 间距 / 宽高 / 量尺：只画在这张编辑画布上（导出、取色都是另起一张干净画布重画，不带这些）。
     * 拖动中总是显示间距；没在拖时只有开着「测距」才显示选中图层的间距。
     */
    const drag = dragRef.current
    const ruler = rulerRef.current
    const measureKey = drag?.key ?? (state.measureOn ? state.selectedKey : null)
    const layer = measureKey ? current.layers.find((item) => item.key === measureKey) : undefined
    if (!drag && !ruler && !(layer && layer.visible !== false)) return
    const overlay: CoverOverlay = { guides: [...(drag?.guides ?? []), ...(ruler?.guides ?? [])], ruler }
    if (layer && layer.visible !== false) {
      const rect = coverLayerRect(layer, W, H)
      overlay.sizeBox = rect
      overlay.gaps = coverGaps(rect, coverOtherRects(current, W, H, layer.key), W, H)
    }
    const box = canvas.getBoundingClientRect()
    drawCoverOverlay(ctx, overlay, W, H, box.width > 0 ? W / box.width : 1)
  }, [W, H])

  // customRev：封面上的自制贴纸 / 动效图层画的是模块级注册表，自制资产晚装载完、覆盖保存、插件重载后要补画
  const customRev = useEditor((s) => s.customAssetsRev)
  useEffect(() => {
    draw()
  }, [draw, spec, selectedKey, customRev, measureOn])

  // 量尺只在量尺工具下显示：换工具、退出图像编辑就清掉
  useEffect(() => {
    if (editMode && tool === 'measure') return
    if (!rulerRef.current) return
    rulerRef.current = null
    draw()
  }, [draw, editMode, tool])

  // 图片（底图 / 图片图层）异步加载完要补画，否则要等下一次操作才出现
  useEffect(() => subscribeCoverImages(draw), [draw])

  const animated = useMemo(() => coverHasAnimation({ layers }), [layers])
  const playing = animPreview && animated
  // 切换布局会把 canvas 移到不同的父节点或位置。新画布需要重绘，动画也要重新监听它的可见性。
  const canvasLayout = editMode ? 'edit' : templateFill ? 'fill' : 'simple'

  /**
   * 播放贴纸动画 / 动效的动作。
   *
   * 只在有会动的图层、且开着「播放」时跑；面板不可见（被别的页签盖住、窗口最小化）就停，
   * 不在看不见的地方每秒重画几十次满分辨率画布。
   */
  useEffect(() => {
    if (!playing) {
      animTimeRef.current = undefined
      draw()
      return
    }
    const canvas = canvasRef.current
    let visible = true
    const observer =
      canvas && typeof IntersectionObserver === 'function'
        ? new IntersectionObserver((entries) => {
          visible = entries.some((entry) => entry.isIntersecting)
        })
        : null
    if (canvas && observer) observer.observe(canvas)
    const started = performance.now()
    let last = 0
    let raf = requestAnimationFrame(function tick(now: number) {
      raf = requestAnimationFrame(tick)
      if (!visible || document.hidden || now - last < ANIM_FRAME_MS) return
      last = now
      animTimeRef.current = (now - started) / 1000
      draw()
    })
    return () => {
      cancelAnimationFrame(raf)
      observer?.disconnect()
      animTimeRef.current = undefined
      draw()
    }
  }, [draw, playing, canvasLayout])

  // 其它地方请求套用一份封面配方（旧入口，封面模板现在直接 loadSpec）→ 应用到当前封面
  useEffect(() => {
    if (!applyRequest) return
    loadSpec(applyRequest)
    consumeApply()
    setStatus('已套用封面')
  }, [applyRequest, consumeApply, loadSpec, setStatus])

  /** 客户区坐标 → 画布像素坐标 */
  const toCanvas = (clientX: number, clientY: number): { px: number; py: number } => {
    const rect = canvasRef.current?.getBoundingClientRect()
    if (!rect || rect.width <= 0 || rect.height <= 0) return { px: 0, py: 0 }
    return { px: ((clientX - rect.left) / rect.width) * W, py: ((clientY - rect.top) / rect.height) * H }
  }

  /** 取帧 / 导入的图 → 底图或新图层 */
  const placeImage = (result: CoverFrameResult, as: 'background' | 'layer', at?: { x: number; y: number }): void => {
    if (!result.ok) {
      setStatus(result.message)
      return
    }
    if (as === 'background') {
      setBackground({ src: result.src })
      setStatus(`已把${result.label}设为封面底图`)
      return
    }
    const box = fitImageBox(result.width, result.height, W, H)
    addLayer({ kind: 'image', src: result.src, x: at?.x ?? 0.5, y: at?.y ?? 0.5, w: box.w, h: box.h, name: result.label })
    setStatus(`已把${result.label}叠为新图层：可以拖动、缩放，右侧调不透明度和混合模式`)
  }

  const runBusy = async (job: () => Promise<void>): Promise<void> => {
    if (busy) return
    setBusy(true)
    try {
      await job()
    } catch (error) {
      setStatus(uiFail('cover', '封面操作失败', error))
    } finally {
      setBusy(false)
    }
  }

  const grab = (as: 'background' | 'layer'): void => {
    uiAction('cover', '封面取帧', { 来源: frameSource, 用作: as })
    void runBusy(async () => {
      setStatus('正在取帧…')
      placeImage(await grabCoverFrame(frameSource), as)
    })
  }

  const importImage = (as: 'background' | 'layer'): void => {
    void runBusy(async () => {
      const path = await window.desktop.pickPath({
        type: 'file',
        title: as === 'background' ? '选择封面底图' : '选择要叠加的图片',
        filters: [{ name: '图片和视频', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif', 'mp4', 'mov', 'mkv', 'webm'] }]
      })
      if (!path) return
      uiAction('cover', '导入封面图片', { 用作: as })
      placeImage(await coverSourceFromPath(path), as)
    })
  }

  // ── 画布交互 ──

  const pickColor = (p: { px: number; py: number }): void => {
    const temp = document.createElement('canvas')
    temp.width = W
    temp.height = H
    const ctx = temp.getContext('2d', { willReadFrequently: true })
    if (!ctx) return
    // 在一张不带选中框的干净画面上取色
    drawCoverSpec(ctx, specRef.current, W, H)
    try {
      const data = ctx.getImageData(Math.max(0, Math.min(W - 1, Math.floor(p.px))), Math.max(0, Math.min(H - 1, Math.floor(p.py))), 1, 1).data
      const hex = toHex(data[0] ?? 0, data[1] ?? 0, data[2] ?? 0)
      setColor(hex)
      setStatus(`已取色 ${hex}：画笔、文字、形状会用这个颜色`)
    } catch (error) {
      setStatus(uiFail('cover', '取色失败', error))
    }
  }

  const beginBrush = (start: { px: number; py: number }): void => {
    const points: Array<[number, number]> = [[start.px / W, start.py / H]]
    const key = addLayer({ kind: 'brush', points: [...points], color, width: brushWidth }, { select: false })
    const move = (event: globalThis.PointerEvent): void => {
      const p = toCanvas(event.clientX, event.clientY)
      const last = points[points.length - 1] as [number, number]
      if (Math.hypot(p.px - last[0] * W, p.py - last[1] * H) < 1.5) return
      points.push([p.px / W, p.py / H])
      patchLayerLive(key, { points: [...points] })
    }
    const up = (): void => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const beginShape = (shape: CoverShapeLayer['shape'], start: { px: number; py: number }): void => {
    const isLine = shape === 'line' || shape === 'arrow'
    /**
     * 拖开了才建图层。
     *
     * 按下就建的话，只点一下没拖也会先记一步撤销、清掉重做栈，事后再撤回也救不回重做 ——
     * 撤销了几步想重做，手滑在画布上点了一下形状工具，重做就没了。
     */
    let key: string | null = null
    const move = (event: globalThis.PointerEvent): void => {
      const p = toCanvas(event.clientX, event.clientY)
      let dx = p.px - start.px
      let dy = p.py - start.py
      if (!key) {
        if (Math.hypot(dx, dy) <= 3) return
        key = addLayer({
          kind: 'shape',
          shape,
          x: start.px / W,
          y: start.py / H,
          w: 0.001,
          h: 0.001,
          rotate: 0,
          ...(isLine ? { stroke: color, strokeWidth: 10 } : { fill: color, strokeWidth: 0 })
        })
      }
      if (isLine) {
        if (event.shiftKey) {
          const step = Math.PI / 4
          const angle = Math.round(Math.atan2(dy, dx) / step) * step
          const length = Math.hypot(dx, dy)
          dx = Math.cos(angle) * length
          dy = Math.sin(angle) * length
        }
        patchLayerLive(key, {
          x: (start.px + dx / 2) / W,
          y: (start.py + dy / 2) / H,
          w: Math.hypot(dx, dy) / W,
          h: 0.01,
          rotate: (Math.atan2(dy, dx) * 180) / Math.PI
        })
        return
      }
      if (event.shiftKey) {
        const side = Math.max(Math.abs(dx), Math.abs(dy))
        dx = Math.sign(dx || 1) * side
        dy = Math.sign(dy || 1) * side
      }
      patchLayerLive(key, {
        x: (start.px + dx / 2) / W,
        y: (start.py + dy / 2) / H,
        w: Math.abs(dx) / W,
        h: Math.abs(dy) / H
      })
    }
    const up = (): void => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const beginTransform = (hit: { key: string; mode: 'move' | 'scale' | 'rotate' }, start: { px: number; py: number }): void => {
    const origin = useCover.getState().layers.find((layer) => layer.key === hit.key)
    if (!origin) return
    const box = coverLayerBox(origin, W, H)
    const startDist = Math.max(4, Math.hypot(start.px - box.cx, start.py - box.cy))
    const startAngle = Math.atan2(start.py - box.cy, start.px - box.cx)
    const startRot = coverLayerRotation(origin)
    // 吸附目标按拖动起点算一次：拖动过程中别的图层不动
    const originRect = coverLayerRect(origin, W, H)
    const pivot = coverScalePivot(origin, W, H)
    const targets = coverSnapTargets(coverOtherRects(specRef.current, W, H, hit.key), W, H)
    const threshold = SNAP_SCREEN_PX * screenScale()
    let moved = false
    const move = (event: globalThis.PointerEvent): void => {
      const p = toCanvas(event.clientX, event.clientY)
      if (!moved) {
        if (Math.hypot(p.px - start.px, p.py - start.py) < 2) return
        // 真的动了才记撤销点：只是点一下选中不该多出一步撤销
        checkpoint()
        moved = true
      }
      // 吸附开着、且没按住 Ctrl（临时不吸）
      const snapping = useCover.getState().snapOn && !(event.ctrlKey || event.metaKey)
      if (hit.mode === 'move') {
        let dx = p.px - start.px
        let dy = p.py - start.py
        let lockX = false
        let lockY = false
        if (event.shiftKey) {
          if (Math.abs(dx) > Math.abs(dy)) {
            dy = 0
            lockY = true
          } else {
            dx = 0
            lockX = true
          }
        }
        let guides: CoverGuide[] = []
        if (snapping) {
          const snapped = coverSnapMove(originRect, dx, dy, targets, threshold, { x: lockX, y: lockY })
          dx = snapped.dx
          dy = snapped.dy
          guides = snapped.guides
        }
        dragRef.current = { key: hit.key, guides }
        patchLayerLive(hit.key, coverMovePatch(origin, dx / W, dy / H))
        return
      }
      if (hit.mode === 'scale') {
        const dist = Math.max(4, Math.hypot(p.px - box.cx, p.py - box.cy))
        let factor = dist / startDist
        let guides: CoverGuide[] = []
        if (snapping) {
          const snapped = coverSnapScale(originRect, pivot, factor, targets, threshold)
          factor = snapped.factor
          guides = snapped.guides
        }
        dragRef.current = { key: hit.key, guides }
        patchLayerLive(hit.key, coverScalePatch(origin, factor))
        return
      }
      let deg = startRot + ((Math.atan2(p.py - box.cy, p.px - box.cx) - startAngle) * 180) / Math.PI
      if (event.shiftKey) deg = Math.round(deg / 15) * 15
      // 旋转吸附到 0 / ±90 / 180°（3° 以内），摆正不用按 Shift
      else if (snapping) {
        const right = Math.round(deg / 90) * 90
        if (Math.abs(deg - right) <= 3) deg = right
      }
      dragRef.current = { key: hit.key, guides: [] }
      patchLayerLive(hit.key, coverRotatePatch(origin, deg))
    }
    const up = (): void => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      if (dragRef.current) {
        dragRef.current = null
        draw()
      }
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  /** 量尺：按下的点是起点，拖到哪量到哪；松手后线留着，下次按下重新量 */
  const beginMeasure = (start: { px: number; py: number }): void => {
    const targets = coverSnapTargets(coverOtherRects(specRef.current, W, H, null), W, H)
    const threshold = SNAP_SCREEN_PX * screenScale()
    /** 端点吸到画布边 / 中线、图层的边和中线（吸附关着或按住 Ctrl 不吸） */
    const snapPoint = (x: number, y: number, ctrl: boolean): { x: number; y: number; guides: CoverGuide[] } => {
      if (!useCover.getState().snapOn || ctrl) return { x, y, guides: [] }
      const snapped = coverSnapMove({ left: x, right: x, top: y, bottom: y }, 0, 0, targets, threshold)
      return { x: x + snapped.dx, y: y + snapped.dy, guides: snapped.guides }
    }
    const a = snapPoint(start.px, start.py, false)
    rulerRef.current = { x1: a.x, y1: a.y, x2: a.x, y2: a.y, guides: a.guides }
    draw()
    const move = (event: globalThis.PointerEvent): void => {
      const p = toCanvas(event.clientX, event.clientY)
      let x = p.px
      let y = p.py
      if (event.shiftKey) {
        const step = Math.PI / 4
        const angle = Math.round(Math.atan2(y - a.y, x - a.x) / step) * step
        const length = Math.hypot(x - a.x, y - a.y)
        x = a.x + Math.cos(angle) * length
        y = a.y + Math.sin(angle) * length
      }
      const b = event.shiftKey ? { x, y, guides: [] } : snapPoint(x, y, event.ctrlKey || event.metaKey)
      rulerRef.current = { x1: a.x, y1: a.y, x2: b.x, y2: b.y, guides: [...a.guides, ...b.guides] }
      draw()
    }
    const up = (): void => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      const ruler = rulerRef.current
      if (!ruler) return
      // 松手后只留量尺本身，参考线去掉
      rulerRef.current = { ...ruler, guides: [] }
      draw()
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const onPointerDown = (event: PointerEvent<HTMLCanvasElement>): void => {
    if (event.button !== 0) return
    const start = toCanvas(event.clientX, event.clientY)
    // 简洁模式只有「选择」；工具只在图像编辑模式里生效
    const active: CoverTool = editMode ? tool : 'select'
    if (active === 'text') {
      /**
       * 必须拦住默认行为：否则紧跟着的 mousedown 会把焦点抢回面板根节点，
       * 右侧刚聚焦的文字输入框立刻失焦，用户打字没反应。
       */
      event.preventDefault()
    } else {
      // 让快捷键（Delete / Ctrl+Z / 方向键）落在封面面板上
      rootRef.current?.focus({ preventScroll: true })
    }
    if (active === 'eyedropper') {
      pickColor(start)
      return
    }
    if (active === 'text') {
      const key = addLayer({
        kind: 'text',
        text: '双击或在右侧改文字',
        x: start.px / W,
        y: start.py / H,
        size: 110,
        color,
        weight: 900,
        stroke: '#000000',
        strokeWidth: 6,
        font: 'sans'
      })
      setFocusTextKey(key)
      setTool('select')
      return
    }
    event.preventDefault()
    if (active === 'measure') {
      beginMeasure(start)
      return
    }
    if (active === 'brush') {
      beginBrush(start)
      return
    }
    if (active === 'rect' || active === 'ellipse' || active === 'line' || active === 'arrow') {
      beginShape(active, start)
      return
    }
    const hit = hitTestCover(specRef.current, W, H, start.px, start.py, useCover.getState().selectedKey)
    if (!hit) {
      select(null)
      return
    }
    select(hit.key)
    beginTransform(hit, start)
  }

  /** 打开 AI 抠像窗口（components/CoverMatteDialog.tsx）；打不开就在状态栏说原因 */
  const openMatte = (target: CoverMatteTarget): void => {
    const message = openCoverMatte(target)
    if (message) setStatus(message)
  }

  /** 左侧工具栏的「AI 抠像」：选中的图片图层优先，没选图片就抠底图 */
  const openMatteForSelection = (): void => {
    const state = useCover.getState()
    const selected = state.layers.find((layer) => layer.key === state.selectedKey)
    if (selected?.kind === 'image') {
      openMatte({ kind: 'layer', key: selected.key })
      return
    }
    if (state.bgSrc) {
      openMatte({ kind: 'bg' })
      return
    }
    setStatus('先在画布上选中一张图片（或者给封面设一张底图），再点「抠像」')
  }

  /** 换图（选文件 / 素材库 / 当前画面）：框不动，见 lib/coverTemplates.replaceCoverImage */
  const runReplace = (job: () => Promise<string>): void => {
    void runBusy(async () => {
      const message = await job()
      if (message) setStatus(message)
    })
  }

  const onDoubleClick = (event: MouseEvent<HTMLCanvasElement>): void => {
    const p = toCanvas(event.clientX, event.clientY)
    const hit = hitTestCover(specRef.current, W, H, p.px, p.py, useCover.getState().selectedKey)
    const layer = hit ? useCover.getState().layers.find((item) => item.key === hit.key) : undefined
    if (layer?.kind === 'text') {
      select(layer.key)
      setFocusTextKey(layer.key)
      if (!editMode) setStatus(templateFill ? '在右侧「模板填空」里改文字' : '在右侧「属性」面板里改文字内容')
      return
    }
    // 双击图片：换一张（框不动）
    if (layer?.kind === 'image') {
      select(layer.key)
      runReplace(() => replaceCoverImageFromFile(layer.key))
    }
  }

  const onContextMenu = (event: MouseEvent<HTMLCanvasElement>): void => {
    event.preventDefault()
    const p = toCanvas(event.clientX, event.clientY)
    // 锁定的图层左键点不中，但右键要能点中 —— 否则简洁模式下（没有图层列表）永远解不了锁
    const hit = hitTestCover(specRef.current, W, H, p.px, p.py, useCover.getState().selectedKey, { includeLocked: true })
    if (!hit) {
      setMenu(null)
      return
    }
    select(hit.key)
    setMenu({ x: event.clientX, y: event.clientY, key: hit.key })
  }

  const menuLayer = menu ? layers.find((layer) => layer.key === menu.key) : undefined
  const libraryPictures = project.assets.filter((asset) => asset.kind === 'image' || asset.kind === 'video')
  const libraryMenu: ContextMenuItem[] =
    menu?.kind === 'library' && menuLayer
      ? [
        { kind: 'title', label: `从素材库换「${menuLayer.name || '图片'}」` },
        ...(libraryPictures.length
          ? libraryPictures.slice(0, 60).map((asset) => ({
            label: `${asset.kind === 'video' ? '🎞' : '🖼'} ${asset.name}`,
            onClick: () => runReplace(() => replaceCoverImageFromAsset(menuLayer.key, asset.id))
          }))
          : [{ label: '素材库里还没有图片或视频', disabled: true, onClick: () => undefined }])
      ]
      : []
  const menuItems: ContextMenuItem[] = menu?.kind === 'library' ? libraryMenu : menuLayer
    ? [
      { kind: 'title', label: menuLayer.name || COVER_KIND_LABEL[menuLayer.kind] },
      ...(menuLayer.kind === 'image'
        ? [
          { label: '换图（选文件）…', onClick: () => runReplace(() => replaceCoverImageFromFile(menuLayer.key)) },
          {
            label: `用当前画面替换（${frameLabel}）`,
            onClick: () => runReplace(() => replaceCoverImageFromFrame(menuLayer.key, frameSource))
          },
          {
            label: '从素材库换…',
            onClick: () => {
              const at = menu
              // 先让这一层菜单关掉，再在同一位置打开素材列表
              if (at) setTimeout(() => setMenu({ ...at, kind: 'library' }), 0)
            }
          },
          {
            label: '抠像…（AI / 手动）',
            disabled: !coverLayerCutoutable(menuLayer),
            onClick: () => openMatte({ kind: 'layer', key: menuLayer.key })
          },
          { kind: 'sep' as const }
        ]
        : []),
      { label: '上移一层', onClick: () => reorder(menuLayer.key, 'up') },
      { label: '下移一层', onClick: () => reorder(menuLayer.key, 'down') },
      { label: '置顶', onClick: () => reorder(menuLayer.key, 'top') },
      { label: '置底', onClick: () => reorder(menuLayer.key, 'bottom') },
      { kind: 'sep' },
      { label: '复制（Ctrl+D）', onClick: () => void duplicate(menuLayer.key) },
      { label: menuLayer.locked ? '解锁' : '锁定', onClick: () => updateLayer(menuLayer.key, { locked: !menuLayer.locked }) },
      { label: '隐藏', onClick: () => updateLayer(menuLayer.key, { visible: false }) },
      ...(menuLayer.kind === 'image'
        ? [
          {
            label: '设为底图',
            onClick: () => {
              setBackground({ src: menuLayer.src })
              remove(menuLayer.key)
            }
          }
        ]
        : []),
      { kind: 'sep' },
      { label: '删除（Delete）', onClick: () => remove(menuLayer.key) }
    ]
    : []

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const target = event.target as HTMLElement
    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable) {
      /**
       * 表单控件里的按键交给控件自己（不 preventDefault），也不冒泡到全局快捷键。
       * 全局分发器现在自己也跳过输入框 / 下拉框（lib/shortcuts/resolve.ts），这里是双保险：
       * 以前它不跳过 <select>，焦点停在「混合模式」下拉上按 Delete 会删掉时间线上选中的片段。
       */
      event.stopPropagation()
      return
    }
    const ctrl = event.ctrlKey || event.metaKey
    const key = event.key.toLowerCase()
    const selected = useCover.getState().layers.find((layer) => layer.key === useCover.getState().selectedKey)
    let handled = true
    if (ctrl && key === 'z') {
      const ok = event.shiftKey ? redo() : undo()
      setStatus(ok ? (event.shiftKey ? '封面：已重做' : '封面：已撤销') : event.shiftKey ? '封面：没有可重做的' : '封面：没有可撤销的')
    } else if (ctrl && key === 'y') {
      setStatus(redo() ? '封面：已重做' : '封面：没有可重做的')
    } else if (ctrl && key === 'd' && selected) {
      duplicate(selected.key)
    } else if ((event.key === 'Delete' || event.key === 'Backspace') && selected) {
      remove(selected.key)
    } else if (event.key.startsWith('Arrow') && selected && !selected.locked) {
      const step = event.shiftKey ? 10 : 1
      const dx = event.key === 'ArrowLeft' ? -step / W : event.key === 'ArrowRight' ? step / W : 0
      const dy = event.key === 'ArrowUp' ? -step / H : event.key === 'ArrowDown' ? step / H : 0
      updateLayer(selected.key, coverMovePatch(selected, dx, dy))
    } else if (event.key === 'Escape') {
      select(null)
      setTool('select')
    } else if (editMode && !ctrl && !event.altKey && TOOL_BY_KEY.has(key)) {
      setTool(TOOL_BY_KEY.get(key) as CoverTool)
    } else {
      handled = false
    }
    if (handled) {
      // 不让全局快捷键再处理一遍：封面里按 Delete 不该顺手删掉时间线上选中的片段
      event.preventDefault()
      event.stopPropagation()
    }
  }

  const onDrop = (event: DragEvent<HTMLElement>): void => {
    event.preventDefault()
    setDragOver(false)
    const p = toCanvas(event.clientX, event.clientY)
    const nx = p.px / W
    const ny = p.py / H
    // 贴纸 / 动效的位置参数是「相对画面中心的偏移」，和图片图层的 0..1 坐标不是一套；
    // 和拖动、AI 摆放同一个换算（1:1），松手的位置就是它落下的位置
    const px = Math.max(-0.46, Math.min(0.46, nx - 0.5))
    const py = Math.max(-0.46, Math.min(0.46, ny - 0.5))
    const stickerId = readStickerId(event.dataTransfer)
    if (stickerId) {
      if (!stickerAssetById(stickerId)) {
        // 以前这里静默落到下面的「素材 / 文件」分支，什么都不发生
        setStatus('这张贴纸的定义没找到（自制贴纸可能还没装载完），稍后再拖一次')
        return
      }
      add({ kind: 'sticker', id: stickerId, params: { ...(paramsOf('sticker', stickerId) as MotionValues), x: px, y: py } })
      setStatus('已叠到封面上：属性面板可调参数，画布上可拖动 / 缩放 / 旋转；带动画的贴纸导出 GIF 会动，PNG / JPG 取「静帧时刻」那一刻')
      return
    }
    const motionId = readMotionId(event.dataTransfer)
    if (motionId) {
      add({ kind: 'motion', id: motionId, params: { ...(paramsOf('motion', motionId) as MotionValues), x: px, y: py } })
      setStatus('已叠到封面上：属性面板可调参数；动效在画布上按循环播放，导出 PNG / JPG 取「静帧时刻」那一刻')
      return
    }
    // 素材库里的素材 / 资源管理器里的文件：
    // 落在一张图片图层上 = 换掉那张图（框不动，按住 Alt 松手则照旧叠成新图层）；
    // 否则简洁模式换底图，图像编辑模式叠成新图层
    const as: 'background' | 'layer' = editMode ? 'layer' : 'background'
    const assetId = readAssetId(event.dataTransfer)
    const paths: string[] = []
    let fromExplorer = false
    if (assetId) {
      const asset = project.assets.find((item) => item.id === assetId)
      if (!asset || (asset.kind !== 'image' && asset.kind !== 'video')) {
        setStatus('只能把图片或视频素材拖到封面上')
        return
      }
      paths.push(asset.path)
    } else {
      paths.push(...droppedFilePaths(event.dataTransfer))
      fromExplorer = true
    }
    if (!paths.length) return
    const hit = event.altKey ? null : hitTestCover(specRef.current, W, H, p.px, p.py, null)
    const target = hit ? useCover.getState().layers.find((item) => item.key === hit.key) : undefined
    void runBusy(async () => {
      // 资源管理器里拖进来的文件不在 kb-media 的白名单目录里，先放行（素材库里的导入时已登记过）
      if (fromExplorer) await grantMedia(paths.slice(0, 6))
      if (target?.kind === 'image') {
        setStatus(replaceCoverImage(target.key, await coverSourceFromPath(paths[0] as string)))
        return
      }
      for (const path of paths.slice(0, 6)) placeImage(await coverSourceFromPath(path), as, { x: nx, y: ny })
    })
  }

  /**
   * 存成封面模板（底栏先起名）：底图和图片图层的图片复制进模板（模板库在资产目录「模板\封面模板」），
   * 换工程、清缓存、换电脑都不丢图。之后在项目窗口的「封面预设」页套用 / 导出 / 导入。
   */
  const saveAsTemplate = (name: string): void => {
    setNaming(null)
    void runBusy(async () => {
      setStatus('正在保存封面模板（复制图片）…')
      const result = await saveCoverTemplate(name, useCover.getState().spec())
      setStatus(result.ok ? `${result.message}：项目窗口「封面预设」页可以套用、导出` : result.message)
    })
  }

  /**
   * 导出封面：先弹保存对话框选位置和格式（PNG / JPG；有动画贴纸时还能选 GIF 动图），
   * 再离屏按原尺寸重画一遍（等图片、字体、贴纸素材都就绪，不带选中框）写到那里。
   */
  const sendCoverToTimeline = (): void => {
    void runBusy(async () => {
      const { placeCoverLayers } = await import('../lib/coverTimeline')
      const result = await placeCoverLayers()
      setStatus(result.message)
    })
  }

  const exportCover = (): void => {
    void runBusy(async () => {
      setStatus('导出封面：选择保存位置…')
      const result = await exportCoverAs()
      setStatus(result.message)
    })
  }

  const hasContent = layers.length > 0 || Boolean(bgSrc) || Boolean(bgDataUrl)

  const canvasCursor = !editMode || tool === 'select' ? 'default' : tool === 'eyedropper' ? 'copy' : tool === 'text' ? 'text' : 'crosshair'

  const canvasArea = (
    <div className={dragOver ? 'cover-drop cover-drop--over' : 'cover-drop'}>
      <MonitorStage aspect={W / H}>
        <canvas
          ref={canvasRef}
          className="cover-canvas"
          style={{ cursor: canvasCursor }}
          onPointerDown={onPointerDown}
          onDoubleClick={onDoubleClick}
          onContextMenu={onContextMenu}
          onDragOver={(event) => {
            event.preventDefault()
            setDragOver(true)
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
        />
        {layers.length === 0 && !bgSrc && !bgDataUrl ? (
          <span className="cover-hint">
            {editMode
              ? '左边选工具在画布上画；下方「底图」「叠加」取帧，「导入」放图片；贴纸 / 动效直接拖进来'
              : '把「贴纸动画」「动效」拖到这里叠加，下方选合成帧或片段帧，点「底图」当封面底图'}
          </span>
        ) : null}
        {animated ? (
          <button
            type="button"
            className={`cover-anim-toggle${animPreview ? ' is-on' : ''}`}
            aria-pressed={animPreview}
            title={
              animPreview
                ? '正在播放贴纸 / 动效的动作（导出 GIF 动图就是这样动）。点一下定格：看导出 PNG / JPG 时的样子'
                : '已定格在各图层的「静帧时刻」（导出 PNG / JPG 就是这一刻，图层属性里可调）。点一下播放动作'
            }
            onClick={() => setAnimPreview(!animPreview)}
          >
            {animPreview ? '❚❚ 定格' : '▶ 播放'}
          </button>
        ) : null}
      </MonitorStage>
    </div>
  )

  return (
    <div
      ref={rootRef}
      className={`cover-panel${editMode ? ' cover-panel--edit' : ''}`}
      tabIndex={-1}
      onKeyDown={onKeyDown}
    >
      {editMode ? (
        <div className="cover-work">
          <aside className="cover-tools" aria-label="绘图工具">
            {TOOLS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`cover-tool${tool === item.id ? ' is-on' : ''}`}
                title={`${item.label}（${item.key}）：${item.hint}`}
                aria-label={item.label}
                aria-pressed={tool === item.id}
                onClick={() => setTool(item.id)}
              >
                <i>{item.icon}</i>
                <span>{item.label}</span>
              </button>
            ))}
            <span className="cover-tools__sep" />
            <label className="cover-tools__color" title="当前颜色（画笔 / 文字 / 形状）">
              <ColorInput value={color} onChange={setColor} />
            </label>
            {tool === 'brush' ? (
              <label className="cover-tools__width" title="笔宽（以短边 1080 为基准）">
                <input
                  type="range"
                  min={2}
                  max={120}
                  value={brushWidth}
                  onChange={(event) => setBrushWidth(Number(event.target.value))}
                />
                <em>{brushWidth}</em>
              </label>
            ) : null}
            <span className="cover-tools__sep" />
            <button type="button" className="cover-tool" disabled={busy} title="导入一张图片叠为新图层" onClick={() => importImage('layer')}>
              <i>＋</i>
              <span>图片</span>
            </button>
            <button
              type="button"
              className="cover-tool"
              disabled={busy}
              title="抠像：AI 点选 / 框选主体，或者用套索、矩形、椭圆、魔棒、画笔手动圈（抠选中的图片；没选图片就抠底图）"
              onClick={openMatteForSelection}
            >
              <i>✂</i>
              <span>抠像</span>
            </button>
            <button type="button" className="cover-tool" disabled={!canUndo} title="撤销（Ctrl+Z）" onClick={() => undo()}>
              <i>↶</i>
              <span>撤销</span>
            </button>
            <button type="button" className="cover-tool" disabled={!canRedo} title="重做（Ctrl+Y）" onClick={() => redo()}>
              <i>↷</i>
              <span>重做</span>
            </button>
          </aside>
          {canvasArea}
          <CoverLayersPanel canvasW={W} canvasH={H} />
        </div>
      ) : templateFill ? (
        <div className="cover-work">
          {canvasArea}
          <CoverTemplateFill frameSource={frameSource} frameLabel={frameLabel} />
        </div>
      ) : (
        canvasArea
      )}

      {/* 底栏限定一行（样式里禁止换行，窄了横向滚动）：按钮只写动词，完整说明放在 title 里 */}
      <div className="cover-bar" role="toolbar" aria-label="封面工具栏">
        <button
          type="button"
          className={`sub-mini${editMode ? ' sub-mini--primary' : ''}`}
          aria-pressed={editMode}
          title={editMode ? '图像编辑已打开：点一下回到简洁的封面窗口' : '打开图像编辑：左侧工具（画笔、文字、形状、吸管）、右侧图层'}
          onClick={() => {
            setEditMode(!editMode)
            setTool('select')
          }}
        >
          ✎ 编辑
        </button>
        <button
          type="button"
          className={`sub-mini${snapOn ? ' sub-mini--primary' : ''}`}
          aria-pressed={snapOn}
          title={
            snapOn
              ? '吸附已开：拖动 / 缩放时贴到画布边缘、中线和其它图层的边与中线，旋转贴到 0° / 90°（按住 Ctrl 临时不吸）。点一下关掉'
              : '吸附已关：点一下打开'
          }
          onClick={() => setSnapOn(!snapOn)}
        >
          吸附
        </button>
        <button
          type="button"
          className={`sub-mini${measureOn ? ' sub-mini--primary' : ''}`}
          aria-pressed={measureOn}
          title={
            measureOn
              ? '测距已开：选中图层时一直显示它到四周图层 / 画布边的间距和宽高（像素 = 导出像素）。点一下关掉'
              : '测距：选中图层时显示它到四周图层 / 画布边的间距和宽高（拖动时总会显示）；图像编辑里还有「量尺」工具（M）'
          }
          onClick={() => setMeasureOn(!measureOn)}
        >
          测距
        </button>
        <select
          className="sub-select"
          value={aspect}
          onChange={(event) => setAspect(event.target.value)}
          title={`画布比例：${COVER_ASPECTS.find((item) => item.id === aspect)?.label ?? aspect}`}
        >
          {COVER_ASPECTS.map((item) => (
            <option key={item.id} value={item.id} title={item.label}>
              {aspectShortLabel(item.id)}
            </option>
          ))}
        </select>
        <select
          className="sub-select"
          value={frameSource}
          onChange={(event) => setFrameSource(event.target.value as CoverFrameSource)}
          title={`取帧来源：${COVER_FRAME_SOURCES.find((item) => item.id === frameSource)?.hint ?? ''}`}
        >
          {COVER_FRAME_SOURCES.map((item) => (
            <option key={item.id} value={item.id} title={item.hint}>
              {item.label}
            </option>
          ))}
        </select>
        <button type="button" className="sub-mini" disabled={busy} onClick={() => grab('background')} title="按左边选的来源取一帧，当封面底图">
          底图
        </button>
        <button type="button" className="sub-mini" disabled={busy} onClick={() => grab('layer')} title="按左边选的来源取一帧，叠为新图层（多张画面叠加）">
          叠加
        </button>
        <button
          type="button"
          className="sub-mini"
          disabled={busy}
          onClick={() => importImage(editMode ? 'layer' : 'background')}
          title={editMode ? '导入一张图片 / 视频帧，叠为新图层' : '导入一张图片 / 视频帧，当封面底图'}
        >
          导入
        </button>
        <ColorInput
          className="sub-select cover-bar__color"
          value={bgColor}
          title="纯色底（会清掉底图）"
          onChange={(color) => setBackground({ color, src: '' })}
        />
        <button
          type="button"
          className={`sub-mini${templateFill && !editMode ? ' sub-mini--primary' : ''}`}
          aria-pressed={Boolean(templateFill) && !editMode}
          disabled={!hasContent}
          title="模板填空：右侧列出这张封面里能换的图、能改的字（套用封面模板后会自动打开）"
          onClick={() => {
            if (templateFill && !editMode) {
              setTemplateFill(null)
              return
            }
            if (editMode) setEditMode(false)
            setTemplateFill({ name: '' })
          }}
        >
          填空
        </button>
        <CoverVariantChips busy={busy} hasContent={hasContent} />
        {naming !== null ? (
          <span className="cover-bar__naming">
            <input
              className="sub-select cover-bar__name"
              value={naming}
              autoFocus
              maxLength={80}
              placeholder="模板名字"
              aria-label="封面模板名字"
              onChange={(event) => setNaming(event.target.value)}
              onKeyDown={(event) => {
                event.stopPropagation()
                if (event.key === 'Enter') saveAsTemplate(naming)
                if (event.key === 'Escape') setNaming(null)
              }}
            />
            <button type="button" className="sub-mini sub-mini--primary" disabled={busy} onClick={() => saveAsTemplate(naming)}>
              保存
            </button>
            <button type="button" className="sub-mini" onClick={() => setNaming(null)}>
              取消
            </button>
          </span>
        ) : (
          <button
            type="button"
            className="sub-mini"
            disabled={busy || !hasContent}
            onClick={() => setNaming(templateFill?.name || '')}
            title="把当前封面存成模板（图片一起存进模板）：项目窗口的「封面预设」页可以套用、导出给别的电脑"
          >
            存模板
          </button>
        )}
        <button type="button" className="sub-mini" disabled={busy || !hasContent} onClick={sendCoverToTimeline}
          title="新建封面时间线，逐层调整图片、文字、图形和贴纸。保留原封面与正片">
          分层入轨
        </button>
        <button
          type="button"
          className="sub-mini sub-mini--primary"
          disabled={busy || !hasContent}
          onClick={exportCover}
          title={
            hasContent
              ? `导出封面：选择保存位置和格式（PNG / JPG${animated ? ' / GIF 动图' : ''}）。导出视频时也可以在导出窗口里勾选「同时导出封面」`
              : '封面还是空的：先放底图或图层再导出'
          }
        >
          {busy ? '处理中…' : '导出'}
        </button>
        <button
          type="button"
          className="sub-mini"
          onClick={() => {
            clearCanvas()
            setStatus('已清空封面画布（图层和底图，Ctrl+Z 可撤销）')
          }}
          disabled={!hasContent}
          title="清空画布：去掉全部图层和底图（Ctrl+Z 可撤销）"
        >
          清空
        </button>
      </div>
      <ContextMenu
        anchor={menu ? { x: menu.x, y: menu.y, key: `${menu.kind ?? 'layer'}:${menu.key}` } : null}
        items={menuItems}
        onClose={() => setMenu(null)}
      />
    </div>
  )
}
