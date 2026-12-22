import { SPEED_V_MAX, SPEED_V_MIN, speedAt, type SpeedPoint } from '@kb/composition-graph'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { useEditor } from '../store'

/**
 * 纵轴范围（对数刻度）：和曲线解析 / 引擎夹紧用同一组常量（0.05× ~ 100×）。
 * 原来这里写死 0.1~4，而曲线本身能到 6×：4× 以上的点画在顶边上、也拖不上去。
 */
const V_MIN = SPEED_V_MIN
const V_MAX = SPEED_V_MAX
const W = 640
/**
 * 纵轴从 1.6 个数量级（0.1~4）变成 3.3 个（0.05~100），同样高度下每像素对应的倍率变化翻倍，
 * 拖 0.5~2 这种常用区间会变得很「滑」。所以画布加高一些（190 → 230），绘图区每个数量级约 59px。
 */
const H = 230
const PAD_LEFT = 40
const PAD_RIGHT = 14
const PAD_TOP = 14
const PAD_BOTTOM = 22
const PLOT_W = W - PAD_LEFT - PAD_RIGHT
const PLOT_H = H - PAD_TOP - PAD_BOTTOM
const HIT_RADIUS = 11

/**
 * 横向刻度按 1-2-5 取：对数轴上相邻两条至少隔 log10(2) 个数量级（约 18px），11px 的标签不会叠。
 * 两端的 0.05 / 100 就是绘图区的底边和顶边，100 标在顶边上，0.05 不标（贴着下面的进度刻度）。
 */
const V_GRID = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100].filter((v) => v >= V_MIN && v <= V_MAX)
const T_GRID = [0, 0.25, 0.5, 0.75, 1]

/** 只要拿得到坐标和 preventDefault，鼠标 / 指针事件都能用 */
type CanvasEventLike = { clientX: number; clientY: number; preventDefault: () => void }

function yOf(v: number): number {
  const clamped = Math.min(V_MAX, Math.max(V_MIN, v))
  const norm = (Math.log(clamped) - Math.log(V_MIN)) / (Math.log(V_MAX) - Math.log(V_MIN))
  return PAD_TOP + (1 - norm) * PLOT_H
}

function vOf(y: number): number {
  const norm = Math.min(1, Math.max(0, 1 - (y - PAD_TOP) / PLOT_H))
  return Math.exp(Math.log(V_MIN) + norm * (Math.log(V_MAX) - Math.log(V_MIN)))
}

function xOf(t: number): number {
  return PAD_LEFT + Math.min(1, Math.max(0, t)) * PLOT_W
}

function tOf(x: number): number {
  return Math.min(1, Math.max(0, (x - PAD_LEFT) / PLOT_W))
}

function clampV(v: number): number {
  return Math.min(V_MAX, Math.max(V_MIN, v))
}

function sortPoints(points: SpeedPoint[]): SpeedPoint[] {
  return [...points].sort((a, b) => a.t - b.t)
}

/**
 * 变速曲线编辑器（放在属性面板里）。
 * 左键拖动改点、空白处点击加点、右键删点；和「自定义曲线」参数共用同一份数据。
 */
export function SpeedCurveEditor({
  points,
  smooth,
  custom,
  clipStartFrame,
  clipFrames,
  timelineId,
  onChange,
  onReset
}: {
  points: SpeedPoint[]
  smooth: number
  /** 是否已经自定义过曲线（自定义优先于预设） */
  custom: boolean
  /** 效果片段在时间线上的起点，用来把播放头换算成曲线进度 */
  clipStartFrame: number
  clipFrames: number
  timelineId: string
  onChange: (points: SpeedPoint[]) => void
  onReset: () => void
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const dragRef = useRef<{ index: number; points: SpeedPoint[] } | null>(null)
  const [hoverIndex, setHoverIndex] = useState(-1)
  const [dragging, setDragging] = useState(false)
  // 只让这个组件跟着播放头重绘，不带着整个属性面板一起重渲染
  const playhead = useEditor((state) => state.playheads[timelineId] ?? 0)
  const progress =
    clipFrames > 0 && playhead >= clipStartFrame && playhead < clipStartFrame + clipFrames
      ? (playhead - clipStartFrame) / clipFrames
      : null

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const sorted = sortPoints(points)
    ctx.clearRect(0, 0, W, H)
    ctx.fillStyle = 'rgba(10, 15, 24, 0.72)'
    ctx.fillRect(0, 0, W, H)
    ctx.font = '11px system-ui, sans-serif'

    // 横向刻度（速度倍数）
    ctx.textBaseline = 'middle'
    for (const v of V_GRID) {
      const y = yOf(v)
      const isOne = Math.abs(v - 1) < 0.0001
      ctx.strokeStyle = isOne ? 'rgba(125, 211, 252, 0.42)' : 'rgba(255, 255, 255, 0.12)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(PAD_LEFT, y)
      ctx.lineTo(PAD_LEFT + PLOT_W, y)
      ctx.stroke()
      ctx.fillStyle = isOne ? '#7dd3fc' : 'rgba(255, 255, 255, 0.5)'
      ctx.fillText(`${v}×`, 4, y)
    }
    // 纵向刻度（片段内进度）
    for (const t of T_GRID) {
      const x = xOf(t)
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)'
      ctx.beginPath()
      ctx.moveTo(x, PAD_TOP)
      ctx.lineTo(x, PAD_TOP + PLOT_H)
      ctx.stroke()
    }
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)'
    ctx.textBaseline = 'alphabetic'
    for (const t of T_GRID) {
      ctx.fillText(`${Math.round(t * 100)}%`, xOf(t) - 11, H - 6)
    }

    if (sorted.length >= 2) {
      ctx.beginPath()
      ctx.moveTo(PAD_LEFT, yOf(1))
      for (let x = PAD_LEFT; x <= PAD_LEFT + PLOT_W; x += 2) {
        ctx.lineTo(x, yOf(speedAt(sorted, tOf(x), smooth)))
      }
      ctx.lineTo(PAD_LEFT + PLOT_W, yOf(1))
      ctx.closePath()
      ctx.fillStyle = 'rgba(125, 211, 252, 0.13)'
      ctx.fill()

      ctx.strokeStyle = '#7dd3fc'
      ctx.lineWidth = 2.4
      ctx.beginPath()
      for (let x = PAD_LEFT; x <= PAD_LEFT + PLOT_W; x += 2) {
        const y = yOf(speedAt(sorted, tOf(x), smooth))
        if (x === PAD_LEFT) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.stroke()
    }

    if (progress !== null && sorted.length >= 2) {
      const x = xOf(progress)
      ctx.strokeStyle = 'rgba(255, 225, 74, 0.85)'
      ctx.lineWidth = 1.4
      ctx.beginPath()
      ctx.moveTo(x, PAD_TOP)
      ctx.lineTo(x, PAD_TOP + PLOT_H)
      ctx.stroke()
      const speed = speedAt(sorted, progress, smooth)
      const py = yOf(speed)
      ctx.fillStyle = '#ffe14a'
      ctx.beginPath()
      ctx.arc(x, py, 4, 0, Math.PI * 2)
      ctx.fill()
      ctx.textBaseline = 'middle'
      ctx.fillText(`${speed.toFixed(2)}×`, Math.min(W - 46, Math.max(PAD_LEFT, x + 7)), Math.max(PAD_TOP + 8, py - 12))
    }

    for (let i = 0; i < sorted.length; i += 1) {
      const point = sorted[i] as SpeedPoint
      const active = i === hoverIndex || (dragging && dragRef.current?.index === i)
      ctx.beginPath()
      ctx.arc(xOf(point.t), yOf(point.v), active ? 7 : 5, 0, Math.PI * 2)
      ctx.fillStyle = active ? '#ffe14a' : '#f8fafc'
      ctx.fill()
      ctx.strokeStyle = 'rgba(10, 15, 24, 0.85)'
      ctx.lineWidth = 1.6
      ctx.stroke()
    }
  }, [points, smooth, progress, hoverIndex, dragging])

  const toCanvas = (event: { clientX: number; clientY: number }): { x: number; y: number } => {
    const canvas = canvasRef.current
    if (!canvas) return { x: 0, y: 0 }
    const rect = canvas.getBoundingClientRect()
    return {
      x: ((event.clientX - rect.left) / Math.max(1, rect.width)) * W,
      y: ((event.clientY - rect.top) / Math.max(1, rect.height)) * H
    }
  }

  const hitTest = (candidates: SpeedPoint[], x: number, y: number): number => {
    for (let i = 0; i < candidates.length; i += 1) {
      const point = candidates[i] as SpeedPoint
      if (Math.hypot(xOf(point.t) - x, yOf(point.v) - y) <= HIT_RADIUS) return i
    }
    return -1
  }

  const beginDrag = (event: PointerEvent<HTMLCanvasElement>): void => {
    if (event.button !== 0) return
    if (!canvasRef.current) return
    event.preventDefault()
    const { x, y } = toCanvas(event)
    const working = sortPoints(points)
    let index = hitTest(working, x, y)
    if (index < 0) {
      const inserted: SpeedPoint = { t: tOf(x), v: clampV(vOf(y)) }
      const next = [...working, inserted].sort((a, b) => a.t - b.t)
      working.splice(0, working.length, ...next)
      index = working.indexOf(inserted)
    }
    dragRef.current = { index, points: working }
    setDragging(true)
    onChange(sortPoints(working))

    const move = (moveEvent: globalThis.PointerEvent): void => {
      const drag = dragRef.current
      if (!drag) return
      const target = drag.points[drag.index]
      if (!target) return
      const pos = toCanvas(moveEvent)
      const updated: SpeedPoint = { t: tOf(pos.x), v: clampV(vOf(pos.y)) }
      const next = [...drag.points.map((point) => (point === target ? updated : point))].sort(
        (a, b) => a.t - b.t
      )
      dragRef.current = { index: next.indexOf(updated), points: next }
      onChange(next)
    }
    const up = (): void => {
      dragRef.current = null
      setDragging(false)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const removePoint = (event: CanvasEventLike): void => {
    event.preventDefault()
    const sorted = sortPoints(points)
    if (sorted.length <= 2) return
    const { x, y } = toCanvas(event)
    const index = hitTest(sorted, x, y)
    if (index < 0) return
    onChange(sorted.filter((_, i) => i !== index))
  }

  const current = progress !== null && points.length >= 2 ? speedAt(sortPoints(points), progress, smooth) : null

  return (
    <div className="prop-group speed-curve">
      <div className="prop-group-title">
        变速曲线
        <span className="speed-curve-state">
          {custom ? '自定义中（覆盖预设）' : '跟随预设'}
          {current !== null ? ` · 当前 ${current.toFixed(2)}×` : ''}
        </span>
      </div>
      <canvas
        ref={canvasRef}
        className="speed-curve-canvas"
        width={W}
        height={H}
        onPointerDown={beginDrag}
        onPointerMove={(event) => {
          if (dragging) return
          const { x, y } = toCanvas(event)
          setHoverIndex(hitTest(sortPoints(points), x, y))
        }}
        onPointerLeave={() => setHoverIndex(-1)}
        onContextMenu={removePoint}
        title="左键拖动改点 · 空白处点击加点 · 右键删点"
      />
      <div className="speed-curve-foot">
        <span>
          纵轴对数刻度（{V_MIN}×~{V_MAX}×），1× 是原速；拖动曲线即刻生效，至少保留 2 个点。
        </span>
        <button type="button" className="btn prop-clear" disabled={!custom} onClick={onReset}>
          回到预设曲线
        </button>
      </div>
    </div>
  )
}
