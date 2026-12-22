import { useEffect, useRef, useState } from 'react'
import {
  animCelItems,
  animFloodFill,
  animFrameAtTick,
  animFrameStarts,
  animTotalTicks,
  animUid,
  animUnionBounds,
  buildAnimStrokePath,
  compactPts,
  paintAnimFrame,
  transformAnimItem,
  type AnimBounds,
  type AnimDoc,
  type AnimItem,
  type AnimMatrix,
  type AnimStroke
} from '@kb/preview-engine'
import { currentCel, useAnimStudio } from '../../store/animStudioStore'
import { animBoxIds, animHitIds } from '../../lib/animHit'
import { startVoicePreview } from '../../lib/animPerform'

/**
 * 手绘动画的画布：画笔 / 橡皮 / 填色桶 / 选择变换 / 吸管 / 抓手，滚轮缩放，空格拖动平移（单按空格 = 播放）。
 *
 * 两层画布：底层是整张画（paintAnimFrame，和成片同一个函数）+ 洋葱皮；上层只画正在画的那一笔、
 * 笔刷光标、选框，画笔移动时只重画上层，几百笔的画也不卡。
 * 数位板走 Pointer Events 的 pressure；鼠标没有压感时按速度模拟（快 = 细），可在工具栏关掉。
 */

type View = { zoom: number; panX: number; panY: number }

type Drag =
  | { kind: 'stroke'; pts: number[]; smooth: [number, number]; last: [number, number, number]; erase: boolean }
  | { kind: 'pan'; sx: number; sy: number; panX: number; panY: number }
  | { kind: 'wipe'; ids: Set<string>; last: [number, number] }
  | { kind: 'marquee'; x0: number; y0: number; x1: number; y1: number; add: boolean }
  | { kind: 'move'; x0: number; y0: number; dx: number; dy: number }
  | { kind: 'scale'; ax: number; ay: number; d0: number; k: number }
  | { kind: 'rotate'; cx: number; cy: number; a0: number; a: number }

const viewListeners = new Set<(cmd: 'fit' | 'actual') => void>()

/**
 * 空格键状态（窗口根节点的按键处理写它）：按住空格拖 = 平移；按下松开没拖过 = 播放 / 暂停。
 */
export const spaceState = { down: false, panned: false }

/** 工具栏「适应窗口 / 100%」按钮用 */
export function requestAnimView(cmd: 'fit' | 'actual'): void {
  for (const fn of viewListeners) fn(cmd)
}

function translateM(dx: number, dy: number): AnimMatrix {
  return [1, 0, 0, 1, dx, dy]
}

function scaleM(k: number, ax: number, ay: number): AnimMatrix {
  return [k, 0, 0, k, ax - k * ax, ay - k * ay]
}

function rotateM(a: number, cx: number, cy: number): AnimMatrix {
  const cos = Math.cos(a)
  const sin = Math.sin(a)
  return [cos, sin, -sin, cos, cx - cos * cx + sin * cy, cy - sin * cx - cos * cy]
}

let tintCanvas: HTMLCanvasElement | null = null

/** 洋葱皮：把某一帧染成单色、半透明叠在底下 */
function drawTinted(ctx: CanvasRenderingContext2D, doc: AnimDoc, index: number, color: string, alpha: number): void {
  const { width, height } = ctx.canvas
  tintCanvas = tintCanvas ?? document.createElement('canvas')
  if (tintCanvas.width !== width || tintCanvas.height !== height) {
    tintCanvas.width = width
    tintCanvas.height = height
  }
  const g = tintCanvas.getContext('2d')
  if (!g) return
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.clearRect(0, 0, width, height)
  g.setTransform(ctx.getTransform())
  paintAnimFrame(g, doc, index, { noBg: true })
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalCompositeOperation = 'source-in'
  g.fillStyle = color
  g.fillRect(0, 0, width, height)
  g.globalCompositeOperation = 'source-over'
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = alpha
  ctx.drawImage(tintCanvas, 0, 0)
  ctx.restore()
}

let checker: HTMLCanvasElement | null = null
function checkerPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (!checker) {
    checker = document.createElement('canvas')
    checker.width = 32
    checker.height = 32
    const g = checker.getContext('2d')
    if (g) {
      g.fillStyle = '#f2f2f2'
      g.fillRect(0, 0, 32, 32)
      g.fillStyle = '#dcdcdc'
      g.fillRect(0, 0, 16, 16)
      g.fillRect(16, 16, 16, 16)
    }
  }
  return ctx.createPattern(checker, 'repeat')
}

type Handle = 'nw' | 'ne' | 'sw' | 'se' | 'rot' | 'inside'

export function AnimCanvas() {
  const hostRef = useRef<HTMLDivElement>(null)
  const baseRef = useRef<HTMLCanvasElement>(null)
  const overRef = useRef<HTMLCanvasElement>(null)
  const viewRef = useRef<View>({ zoom: 0.4, panX: 20, panY: 20 })
  const sizeRef = useRef({ w: 0, h: 0, dpr: 1 })
  const dragRef = useRef<Drag | null>(null)
  const hoverRef = useRef<[number, number] | null>(null)
  const mouseRef = useRef<{ x: number; y: number; t: number; p: number } | null>(null)
  const fittedRef = useRef('')
  const [busy, setBusy] = useState('')

  const doc = useAnimStudio((s) => s.doc)
  const frame = useAnimStudio((s) => s.frame)
  const layerId = useAnimStudio((s) => s.layerId)
  const tool = useAnimStudio((s) => s.tool)
  const onion = useAnimStudio((s) => s.onion)
  const playing = useAnimStudio((s) => s.playing)
  const playTick = useAnimStudio((s) => s.playTick)
  const selection = useAnimStudio((s) => s.selection)

  const matrix = (): [number, number, number, number, number, number] => {
    const { dpr } = sizeRef.current
    const v = viewRef.current
    return [dpr * v.zoom, 0, 0, dpr * v.zoom, dpr * v.panX, dpr * v.panY]
  }

  const toDoc = (e: { clientX: number; clientY: number }): [number, number] => {
    const rect = hostRef.current?.getBoundingClientRect()
    const v = viewRef.current
    return [((e.clientX - (rect?.left ?? 0)) - v.panX) / v.zoom, ((e.clientY - (rect?.top ?? 0)) - v.panY) / v.zoom]
  }

  /** 选中项（拖动中的话是变换后的预览）和它们的包围盒 */
  const selectionPreview = (): { items: AnimItem[]; bounds: AnimBounds | null; m: AnimMatrix | null } | null => {
    const st = useAnimStudio.getState()
    const sel = st.selection
    if (!sel || sel.frame !== st.frame) return null
    const layer = st.doc.layers.find((l) => l.id === sel.layerId)
    if (!layer) return null
    const ids = new Set(sel.ids)
    const drag = dragRef.current
    const m =
      drag?.kind === 'move'
        ? translateM(drag.dx, drag.dy)
        : drag?.kind === 'scale'
          ? scaleM(drag.k, drag.ax, drag.ay)
          : drag?.kind === 'rotate'
            ? rotateM(drag.a, drag.cx, drag.cy)
            : null
    const items = animCelItems(st.doc, sel.frame, layer).map((item) => (m && ids.has(item.id) ? transformAnimItem(item, m) : item))
    return { items, bounds: animUnionBounds(st.doc, items.filter((item) => ids.has(item.id))), m }
  }

  const drawBase = (): void => {
    const canvas = baseRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const st = useAnimStudio.getState()
    const d = st.doc
    const { dpr } = sizeRef.current
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    const m = matrix()
    ctx.setTransform(m[0], m[1], m[2], m[3], m[4], m[5])
    // 纸面：投影 + 底色（透明底画棋盘格）
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,0.45)'
    ctx.shadowBlur = 18 * dpr
    ctx.fillStyle = d.bg || '#ffffff'
    ctx.fillRect(0, 0, d.width, d.height)
    ctx.restore()
    if (!d.bg) {
      const pattern = checkerPattern(ctx)
      if (pattern) {
        ctx.fillStyle = pattern
        ctx.fillRect(0, 0, d.width, d.height)
      }
    }
    const show = st.playing ? animFrameAtTick(d, st.playTick) : st.frame
    if (st.onion.on && !st.playing) {
      for (let k = st.onion.prev; k >= 1; k -= 1) {
        if (show - k >= 0) drawTinted(ctx, d, show - k, '#e5484d', st.onion.opacity * (1 - (k - 1) / (st.onion.prev + 1)))
      }
      for (let k = st.onion.next; k >= 1; k -= 1) {
        if (show + k < d.frames.length) drawTinted(ctx, d, show + k, '#3b82f6', st.onion.opacity * (1 - (k - 1) / (st.onion.next + 1)))
      }
    }
    const drag = dragRef.current
    let override: { layerId: string; items: AnimItem[] } | undefined
    if (drag?.kind === 'wipe') {
      const layer = d.layers.find((l) => l.id === st.layerId)
      if (layer) override = { layerId: layer.id, items: animCelItems(d, st.frame, layer).filter((item) => !drag.ids.has(item.id)) }
    } else if (drag && (drag.kind === 'move' || drag.kind === 'scale' || drag.kind === 'rotate')) {
      const preview = selectionPreview()
      if (preview && st.selection) override = { layerId: st.selection.layerId, items: preview.items }
    }
    // 播放时看成片效果（镜头 + 活线）；停下来编辑时是静态画面
    paintAnimFrame(ctx, d, show, { noBg: true, tick: st.playing ? st.playTick : undefined, boil: st.playing, camera: st.playing, override })
  }

  /** 选框的控制点（文档坐标）。旋转点在顶边中点上方 */
  const handlesOf = (b: AnimBounds): Record<Exclude<Handle, 'inside'>, [number, number]> => {
    const z = viewRef.current.zoom
    return {
      nw: [b[0], b[1]],
      ne: [b[2], b[1]],
      sw: [b[0], b[3]],
      se: [b[2], b[3]],
      rot: [(b[0] + b[2]) / 2, b[1] - 26 / z]
    }
  }

  const handleAt = (x: number, y: number): Handle | null => {
    const preview = selectionPreview()
    if (!preview?.bounds) return null
    const z = viewRef.current.zoom
    const tol = 9 / z
    for (const [name, [hx, hy]] of Object.entries(handlesOf(preview.bounds))) {
      if (Math.abs(x - hx) <= tol && Math.abs(y - hy) <= tol) return name as Handle
    }
    const b = preview.bounds
    return x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3] ? 'inside' : null
  }

  const drawOverlay = (): void => {
    const canvas = overRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    const m = matrix()
    ctx.setTransform(m[0], m[1], m[2], m[3], m[4], m[5])
    const st = useAnimStudio.getState()
    const z = viewRef.current.zoom
    const drag = dragRef.current
    if (drag?.kind === 'stroke' && drag.pts.length >= 3) {
      const path = buildAnimStrokePath({ pts: drag.pts, w: drag.erase ? st.eraserSize : st.size, b: drag.erase ? undefined : st.brush }, drag.erase)
      ctx.globalAlpha = drag.erase ? 0.35 : st.alpha
      ctx.fillStyle = drag.erase ? '#ff5050' : st.color
      ctx.fill(path)
      ctx.globalAlpha = 1
    }
    if (drag?.kind === 'marquee') {
      ctx.save()
      ctx.setLineDash([6 / z, 4 / z])
      ctx.lineWidth = 1 / z
      ctx.strokeStyle = '#3b82f6'
      ctx.fillStyle = 'rgba(59,130,246,0.08)'
      const x = Math.min(drag.x0, drag.x1)
      const y = Math.min(drag.y0, drag.y1)
      ctx.fillRect(x, y, Math.abs(drag.x1 - drag.x0), Math.abs(drag.y1 - drag.y0))
      ctx.strokeRect(x, y, Math.abs(drag.x1 - drag.x0), Math.abs(drag.y1 - drag.y0))
      ctx.restore()
    }
    if (!st.playing) {
      const preview = selectionPreview()
      if (preview?.bounds) {
        const b = preview.bounds
        ctx.save()
        ctx.lineWidth = 1.2 / z
        ctx.strokeStyle = '#3b82f6'
        ctx.setLineDash([5 / z, 4 / z])
        ctx.strokeRect(b[0], b[1], b[2] - b[0], b[3] - b[1])
        ctx.setLineDash([])
        const hs = handlesOf(b)
        ctx.beginPath()
        ctx.moveTo((b[0] + b[2]) / 2, b[1])
        ctx.lineTo(hs.rot[0], hs.rot[1])
        ctx.stroke()
        ctx.fillStyle = '#ffffff'
        for (const [name, [hx, hy]] of Object.entries(hs)) {
          ctx.beginPath()
          if (name === 'rot') ctx.arc(hx, hy, 5 / z, 0, Math.PI * 2)
          else ctx.rect(hx - 4.5 / z, hy - 4.5 / z, 9 / z, 9 / z)
          ctx.fill()
          ctx.stroke()
        }
        ctx.restore()
      }
      const hover = hoverRef.current
      if (hover && (st.tool === 'brush' || st.tool === 'eraser') && (!drag || drag.kind === 'stroke' || drag.kind === 'wipe')) {
        const r = (st.tool === 'brush' ? st.size : st.eraserSize) / 2
        ctx.beginPath()
        ctx.arc(hover[0], hover[1], Math.max(r, 1.5 / z), 0, Math.PI * 2)
        ctx.lineWidth = 1 / z
        ctx.strokeStyle = 'rgba(0,0,0,0.65)'
        ctx.stroke()
        ctx.beginPath()
        ctx.arc(hover[0], hover[1], Math.max(r, 1.5 / z) + 1 / z, 0, Math.PI * 2)
        ctx.strokeStyle = 'rgba(255,255,255,0.8)'
        ctx.stroke()
      }
    }
  }

  const redraw = (): void => {
    drawBase()
    drawOverlay()
  }

  const fit = (): void => {
    const { w, h } = sizeRef.current
    const d = useAnimStudio.getState().doc
    if (!w || !h) return
    const zoom = Math.max(0.05, Math.min((w - 48) / d.width, (h - 48) / d.height))
    viewRef.current = { zoom, panX: (w - d.width * zoom) / 2, panY: (h - d.height * zoom) / 2 }
    redraw()
  }

  // 画布跟着容器尺寸走（浮窗可以任意缩放），按设备像素比出清晰的线
  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const update = (): void => {
      const rect = host.getBoundingClientRect()
      const dpr = Math.min(3, window.devicePixelRatio || 1)
      const w = Math.max(40, Math.floor(rect.width))
      const h = Math.max(40, Math.floor(rect.height))
      sizeRef.current = { w, h, dpr }
      for (const canvas of [baseRef.current, overRef.current]) {
        if (!canvas) continue
        canvas.width = Math.round(w * dpr)
        canvas.height = Math.round(h * dpr)
        canvas.style.width = `${w}px`
        canvas.style.height = `${h}px`
      }
      const key = `${useAnimStudio.getState().doc.id}:${useAnimStudio.getState().doc.width}x${useAnimStudio.getState().doc.height}`
      if (fittedRef.current !== key) {
        fittedRef.current = key
        fit()
      } else redraw()
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(host)
    const onCmd = (cmd: 'fit' | 'actual'): void => {
      if (cmd === 'fit') fit()
      else {
        const { w, h } = sizeRef.current
        const d = useAnimStudio.getState().doc
        viewRef.current = { zoom: 1, panX: (w - d.width) / 2, panY: (h - d.height) / 2 }
        redraw()
      }
    }
    viewListeners.add(onCmd)
    return () => {
      observer.disconnect()
      viewListeners.delete(onCmd)
    }
    // 只在挂载时装一次；之后的重画靠下面那个 effect
  }, [])

  // 换了一份文档 / 改了画布尺寸：重新适应窗口
  useEffect(() => {
    const key = `${doc.id}:${doc.width}x${doc.height}`
    if (fittedRef.current !== key) {
      fittedRef.current = key
      fit()
    }
  }, [doc.id, doc.width, doc.height])

  useEffect(() => {
    redraw()
  }, [doc, frame, layerId, onion, playing, playTick, selection, tool])

  // 播放：按文档 fps 走拍，从当前帧开始；停下时停在播到的那一帧。对过口型的把那段配音一起放出来（绕回开头时重新起）
  useEffect(() => {
    if (!playing) return
    const st0 = useAnimStudio.getState()
    const d = st0.doc
    const total = animTotalTicks(d)
    const startTick = animFrameStarts(d)[st0.frame] ?? 0
    const t0 = performance.now()
    let raf = 0
    let lastTick = -1
    let stopVoice = startVoicePreview(d, startTick)
    const step = (): void => {
      const tick = (startTick + Math.floor(((performance.now() - t0) / 1000) * d.fps)) % total
      if (tick < lastTick) {
        stopVoice()
        stopVoice = startVoicePreview(useAnimStudio.getState().doc, tick)
      }
      lastTick = tick
      useAnimStudio.getState().setPlayTick(tick)
      raf = requestAnimationFrame(step)
    }
    step()
    return () => {
      cancelAnimationFrame(raf)
      stopVoice()
      const st = useAnimStudio.getState()
      st.setFrame(animFrameAtTick(st.doc, st.playTick))
    }
  }, [playing])

  const pressureOf = (e: PointerEvent): number => {
    const st = useAnimStudio.getState()
    if (!st.pressure) return 1
    if (e.pointerType === 'pen') return e.pressure > 0 ? Math.min(1, e.pressure) : 0.5
    // 鼠标没有压感：按速度模拟（屏幕像素 / 毫秒，快 = 细），再和上一个值平滑一下
    const last = mouseRef.current
    const now = { x: e.clientX, y: e.clientY, t: e.timeStamp, p: 0.85 }
    if (last) {
      const speed = Math.hypot(now.x - last.x, now.y - last.y) / Math.max(1, now.t - last.t)
      const target = Math.min(1, Math.max(0.45, 1.05 - speed * 0.22))
      now.p = last.p * 0.7 + target * 0.3
    }
    mouseRef.current = now
    return now.p
  }

  const runFill = (x: number, y: number): void => {
    const st = useAnimStudio.getState()
    setBusy('填色中…')
    window.setTimeout(() => {
      try {
        const result = animFloodFill(st.doc, st.frame, x, y, st.color, { gap: st.fillGap, layerIds: st.fillAllLayers ? undefined : [st.layerId] })
        if (!result.ok) st.setStatus(result.message)
        else {
          const item = st.alpha < 1 ? { ...result.item, a: st.alpha } : result.item
          const added = useAnimStudio.getState().addItems([item], undefined, '填色')
          st.setStatus(added.ok ? result.message : added.message)
        }
      } finally {
        setBusy('')
      }
    }, 10)
  }

  const pickColor = (e: React.PointerEvent): void => {
    const canvas = baseRef.current
    const rect = hostRef.current?.getBoundingClientRect()
    const ctx = canvas?.getContext('2d', { willReadFrequently: true })
    if (!canvas || !rect || !ctx) return
    const { dpr } = sizeRef.current
    const px = ctx.getImageData(Math.round((e.clientX - rect.left) * dpr), Math.round((e.clientY - rect.top) * dpr), 1, 1).data
    if (px[3] < 10) return
    const hex = `#${[px[0], px[1], px[2]].map((v) => v.toString(16).padStart(2, '0')).join('')}`
    useAnimStudio.getState().setPrefs({ color: hex, tool: 'brush' })
    useAnimStudio.getState().addSwatch(hex)
  }

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>): void => {
    const host = hostRef.current
    if (!host) return
    host.focus()
    const st = useAnimStudio.getState()
    const [x, y] = toDoc(e)
    const v = viewRef.current
    if (e.button === 1 || (e.button === 0 && (spaceState.down || st.tool === 'pan'))) {
      spaceState.panned = true
      dragRef.current = { kind: 'pan', sx: e.clientX, sy: e.clientY, panX: v.panX, panY: v.panY }
      host.setPointerCapture(e.pointerId)
      return
    }
    if (e.button !== 0) return
    if (st.playing) st.setPlaying(false)
    if (st.tool === 'eyedrop') {
      pickColor(e)
      return
    }
    const layer = st.doc.layers.find((l) => l.id === st.layerId)
    if (!layer) return
    if (st.tool !== 'select' && (layer.locked || !layer.visible)) {
      st.setStatus(layer.locked ? `图层「${layer.name}」锁定了` : `图层「${layer.name}」隐藏着，先显示出来再画`)
      return
    }
    if (st.tool === 'fill') {
      runFill(x, y)
      return
    }
    if (st.tool === 'brush' || (st.tool === 'eraser' && st.eraserMode === 'area')) {
      mouseRef.current = null
      const p = pressureOf(e.nativeEvent)
      dragRef.current = { kind: 'stroke', pts: [x, y, p], smooth: [x, y], last: [x, y, p], erase: st.tool === 'eraser' }
    } else if (st.tool === 'eraser') {
      dragRef.current = { kind: 'wipe', ids: new Set(animHitIds(st.doc, currentCel(st), x, y, st.eraserSize / 2)), last: [x, y] }
      drawBase()
    } else if (st.tool === 'select') {
      const hit = handleAt(x, y)
      const preview = selectionPreview()
      const b = preview?.bounds
      if (hit && b && hit !== 'inside' && hit !== 'rot') {
        const anchor: [number, number] = hit === 'nw' ? [b[2], b[3]] : hit === 'ne' ? [b[0], b[3]] : hit === 'sw' ? [b[2], b[1]] : [b[0], b[1]]
        dragRef.current = { kind: 'scale', ax: anchor[0], ay: anchor[1], d0: Math.max(1, Math.hypot(x - anchor[0], y - anchor[1])), k: 1 }
      } else if (hit === 'rot' && b) {
        const cx = (b[0] + b[2]) / 2
        const cy = (b[1] + b[3]) / 2
        dragRef.current = { kind: 'rotate', cx, cy, a0: Math.atan2(y - cy, x - cx), a: 0 }
      } else if (hit === 'inside' && !e.shiftKey) {
        dragRef.current = { kind: 'move', x0: x, y0: y, dx: 0, dy: 0 }
      } else {
        dragRef.current = { kind: 'marquee', x0: x, y0: y, x1: x, y1: y, add: e.shiftKey }
      }
    }
    host.setPointerCapture(e.pointerId)
    drawOverlay()
  }

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>): void => {
    const [x, y] = toDoc(e)
    hoverRef.current = [x, y]
    const drag = dragRef.current
    if (!drag) {
      drawOverlay()
      return
    }
    const st = useAnimStudio.getState()
    const v = viewRef.current
    if (drag.kind === 'pan') {
      v.panX = drag.panX + (e.clientX - drag.sx)
      v.panY = drag.panY + (e.clientY - drag.sy)
      redraw()
      return
    }
    if (drag.kind === 'stroke') {
      const events = typeof e.nativeEvent.getCoalescedEvents === 'function' ? e.nativeEvent.getCoalescedEvents() : [e.nativeEvent]
      // 防抖：画笔追着光标走（拉线手感），越大越稳、越「拖」
      const follow = 1 - Math.min(0.9, st.stabilize) * 0.85
      for (const ev of events.length ? events : [e.nativeEvent]) {
        const [cx, cy] = toDoc(ev)
        const p = pressureOf(ev)
        drag.smooth[0] += (cx - drag.smooth[0]) * follow
        drag.smooth[1] += (cy - drag.smooth[1]) * follow
        drag.last = [cx, cy, p]
        const n = drag.pts.length
        if (Math.hypot(drag.smooth[0] - drag.pts[n - 3], drag.smooth[1] - drag.pts[n - 2]) >= 1.2 / v.zoom) drag.pts.push(drag.smooth[0], drag.smooth[1], p)
      }
      drawOverlay()
      return
    }
    if (drag.kind === 'wipe') {
      const before = drag.ids.size
      // 沿上一个位置到这一个位置一路检查（鼠标甩得快时两次事件之间能差几十像素，只查落点会漏掉细线）
      const r = st.eraserSize / 2
      const [lx, ly] = drag.last
      const steps = Math.max(1, Math.ceil(Math.hypot(x - lx, y - ly) / Math.max(1, r * 0.6)))
      const cel = currentCel(st)
      for (let k = 1; k <= steps; k += 1) {
        for (const id of animHitIds(st.doc, cel, lx + ((x - lx) * k) / steps, ly + ((y - ly) * k) / steps, r)) drag.ids.add(id)
      }
      drag.last = [x, y]
      if (drag.ids.size !== before) drawBase()
      drawOverlay()
      return
    }
    if (drag.kind === 'marquee') {
      drag.x1 = x
      drag.y1 = y
    } else if (drag.kind === 'move') {
      drag.dx = x - drag.x0
      drag.dy = y - drag.y0
    } else if (drag.kind === 'scale') {
      drag.k = Math.max(0.05, Math.hypot(x - drag.ax, y - drag.ay) / drag.d0)
    } else if (drag.kind === 'rotate') {
      drag.a = Math.atan2(y - drag.cy, x - drag.cx) - drag.a0
    }
    if (drag.kind === 'marquee') drawOverlay()
    else redraw()
  }

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>): void => {
    const drag = dragRef.current
    dragRef.current = null
    try {
      hostRef.current?.releasePointerCapture(e.pointerId)
    } catch {
      // 没捕获过就算了
    }
    if (!drag) return
    const st = useAnimStudio.getState()
    if (drag.kind === 'stroke') {
      const n = drag.pts.length
      const [lx, ly, lp] = drag.last
      if (Math.hypot(lx - drag.pts[n - 3], ly - drag.pts[n - 2]) > 0.3) drag.pts.push(lx, ly, lp)
      const pts = compactPts(drag.pts)
      if (drag.erase) st.addItems([{ t: 'e', id: animUid('e'), pts, w: st.eraserSize }], undefined, '擦除')
      else {
        const stroke: AnimStroke = { t: 's', id: animUid('s'), pts, c: st.color, w: st.size, ...(st.brush !== 'pen' ? { b: st.brush } : {}), ...(st.alpha < 1 ? { a: st.alpha } : {}) }
        st.addItems([stroke])
      }
    } else if (drag.kind === 'wipe') {
      if (drag.ids.size) st.removeItems([...drag.ids])
    } else if (drag.kind === 'marquee') {
      const z = viewRef.current.zoom
      const tiny = Math.hypot(drag.x1 - drag.x0, drag.y1 - drag.y0) < 4 / z
      const cel = currentCel(st)
      const ids = tiny ? animHitIds(st.doc, cel, drag.x0, drag.y0, 6 / z).slice(0, 1) : animBoxIds(st.doc, cel, [drag.x0, drag.y0, drag.x1, drag.y1])
      const prev = drag.add && st.selection?.frame === st.frame && st.selection.layerId === st.layerId ? st.selection.ids : []
      const merged = [...new Set([...prev, ...ids])]
      st.setSelection(merged.length ? { frame: st.frame, layerId: st.layerId, ids: merged } : null)
    } else if (drag.kind === 'move') {
      if (Math.hypot(drag.dx, drag.dy) > 0.2) st.transformSelection(translateM(drag.dx, drag.dy), '移动')
    } else if (drag.kind === 'scale') {
      if (Math.abs(drag.k - 1) > 0.002) st.transformSelection(scaleM(drag.k, drag.ax, drag.ay), '缩放')
    } else if (drag.kind === 'rotate') {
      if (Math.abs(drag.a) > 0.002) st.transformSelection(rotateM(drag.a, drag.cx, drag.cy), '旋转')
    }
    redraw()
  }

  const onWheel = (e: React.WheelEvent<HTMLDivElement>): void => {
    const rect = hostRef.current?.getBoundingClientRect()
    if (!rect) return
    const v = viewRef.current
    const sx = e.clientX - rect.left
    const sy = e.clientY - rect.top
    const zoom = Math.min(16, Math.max(0.05, v.zoom * Math.exp(-e.deltaY * 0.0015)))
    // 光标下的那个点不动
    viewRef.current = { zoom, panX: sx - ((sx - v.panX) / v.zoom) * zoom, panY: sy - ((sy - v.panY) / v.zoom) * zoom }
    redraw()
  }

  const cursor =
    tool === 'pan' ? 'grab' : tool === 'fill' ? 'cell' : tool === 'eyedrop' ? 'copy' : tool === 'select' ? 'default' : 'none'

  return (
    <div
      ref={hostRef}
      className="ans-canvas"
      tabIndex={0}
      style={{ cursor }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onPointerLeave={() => {
        hoverRef.current = null
        if (!dragRef.current) drawOverlay()
      }}
      onWheel={onWheel}
      onContextMenu={(e) => e.preventDefault()}
    >
      <canvas ref={baseRef} className="ans-canvas__layer" />
      <canvas ref={overRef} className="ans-canvas__layer" />
      {busy ? <div className="ans-canvas__busy">{busy}</div> : null}
    </div>
  )
}
