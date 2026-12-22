import { useEffect, useRef } from 'react'
import { CANVAS_PARAM_DEFAULTS, useCanvas, type CanvasNode, type MaskStroke } from '../store/canvasStore'

/**
 * 蒙版节点的画身：底图 + 可涂抹的遮罩层。
 *
 * 几个刻意的选择：
 *
 * - **笔画存归一化坐标**（0~1，相对源图），不是屏幕像素。节点可以随便缩放、
 *   画布可以随便平移缩放，笔画都不用重算；导出蒙版时按源图真实分辨率还原，
 *   和底图严格对齐。存像素的话一缩放就全错位。
 * - **抬笔才写 store**。拖动过程中直接画在 canvas 上给即时反馈，
 *   一笔画完再 addStroke 一次 —— 每个 pointermove 都进 store 会把整个画布 JSON
 *   反复写进 localStorage，几秒就卡住。
 * - **必须 stopPropagation**。这块区域和节点拖拽是同一块，不拦住的话
 *   一涂抹节点就跟着跑了。
 * - 显示成半透明红色，但导出时是白色 —— 红色只是为了在各种底图上都看得见，
 *   真正的极性（白=重绘）在导出那一步统一处理。
 */
export function MaskNodeBody({ node }: { node: CanvasNode }): React.JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const drawing = useRef<{ points: Array<{ x: number; y: number }>; radius: number; erase: boolean } | null>(null)
  const addStroke = useCanvas((s) => s.addStroke)
  const setSourceSize = useCanvas((s) => s.setSourceSize)

  const params = { ...CANVAS_PARAM_DEFAULTS, ...(node.params ?? {}) }
  const brush = params.brush ?? 0.08
  const erase = params.erase === true

  /** 按 store 里的笔画重画整层（含正在画的那一笔） */
  const repaint = (): void => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const w = canvas.width
    const h = canvas.height
    const short = Math.min(w, h)
    ctx.clearRect(0, 0, w, h)
    const all: MaskStroke[] = [...(node.strokes ?? [])]
    const live = drawing.current
    if (live?.points.length) all.push({ points: live.points, radius: live.radius, erase: live.erase })
    for (const stroke of all) {
      const radius = Math.max(1, stroke.radius * short)
      ctx.globalCompositeOperation = stroke.erase ? 'destination-out' : 'source-over'
      for (const point of stroke.points) {
        const cx = point.x * w
        const cy = point.y * h
        const grad = ctx.createRadialGradient(cx, cy, radius * 0.55, cx, cy, radius)
        // 半透明红：底图是亮的暗的都看得清涂到哪了
        grad.addColorStop(0, 'rgba(255,64,64,0.62)')
        grad.addColorStop(1, 'rgba(255,64,64,0)')
        ctx.fillStyle = grad
        ctx.beginPath()
        ctx.arc(cx, cy, radius, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    ctx.globalCompositeOperation = 'source-over'
  }

  // 节点尺寸变了要同步 canvas 的像素尺寸（否则涂抹会被拉伸）
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const w = Math.max(1, Math.round(node.w))
    const h = Math.max(1, Math.round(node.h))
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    repaint()
  })

  const toNorm = (event: React.PointerEvent): { x: number; y: number } => {
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
    return {
      x: Math.min(1, Math.max(0, (event.clientX - rect.left) / Math.max(1, rect.width))),
      y: Math.min(1, Math.max(0, (event.clientY - rect.top) / Math.max(1, rect.height)))
    }
  }

  return (
    <div className="icv-node__image icv-mask">
      {node.imageUrl ? (
        <img
          src={node.imageUrl}
          alt=""
          draggable={false}
          onLoad={(event) => {
            // 记下源图真实分辨率：导出蒙版要按它还原，否则和底图对不上
            const img = event.currentTarget
            if (img.naturalWidth && img.naturalHeight) {
              setSourceSize(node.id, img.naturalWidth, img.naturalHeight)
            }
          }}
        />
      ) : (
        <span className="icv-node__empty">蒙版节点没有底图</span>
      )}
      <canvas
        ref={canvasRef}
        className="icv-mask__paint"
        onPointerDown={(event) => {
          // 不拦住就会触发节点拖拽，涂一笔节点跑一段
          event.stopPropagation()
          event.preventDefault()
          ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
          drawing.current = { points: [toNorm(event)], radius: brush, erase }
          repaint()
        }}
        onPointerMove={(event) => {
          if (!drawing.current) return
          event.stopPropagation()
          drawing.current.points.push(toNorm(event))
          repaint()
        }}
        onPointerUp={(event) => {
          const live = drawing.current
          drawing.current = null
          if (!live?.points.length) return
          event.stopPropagation()
          // 一笔一次入 store（不是一个点一次）
          addStroke(node.id, { points: live.points, radius: live.radius, erase: live.erase })
        }}
        onPointerCancel={() => {
          drawing.current = null
          repaint()
        }}
      />
      <span className="icv-mask__tip">
        {erase ? '擦除模式' : '涂抹要重绘的区域'} · {node.strokes?.length ?? 0} 笔
      </span>
    </div>
  )
}
