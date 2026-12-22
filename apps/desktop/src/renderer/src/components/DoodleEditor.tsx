import { paintDoodle, previewLog } from '@kb/preview-engine'
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { ColorInput } from './ColorInput'

type Stroke = { color: string; brush?: string; points: Array<[number, number]> }

const BRUSH_OPTIONS = [
  { value: 'round', label: '圆笔' },
  { value: 'marker', label: '马克笔' },
  { value: 'neon', label: '霓虹' },
  { value: 'spray', label: '喷枪' },
  { value: 'dashed', label: '虚线' },
  { value: 'calligraphy', label: '书法' },
  { value: 'stamp', label: '印章' }
]

function parseStrokes(value: string): Stroke[] {
  if (!value) return []
  try {
    const parsed = JSON.parse(value) as Stroke[]
    if (!Array.isArray(parsed)) {
      previewLog.warn('ui:doodle', '涂鸦数据不是数组，已按空处理', { 长度: value.length })
      return []
    }
    return parsed.filter((stroke) => stroke && Array.isArray(stroke.points) && stroke.points.length >= 2)
  } catch (error) {
    // 笔画解析失败 → 编辑器里画好的内容凭空消失
    previewLog.error('ui:doodle', '涂鸦数据解析失败，已画的笔画会丢失', error, {
      长度: value.length,
      开头: value.slice(0, 60)
    })
    return []
  }
}

/** 编辑画布的短边像素。长边按工程比例算出来，见 `canvasSize`。 */
const EDITOR_SHORT_SIDE = 270

/**
 * 按工程画幅算编辑画布的尺寸。
 *
 * 原来这里是写死的 480×270（16:9）。笔迹坐标是归一化的 0..1，绘制时又按 `x*width, y*height`
 * 还原 —— 所以画布**比例**和工程不一致时，画出来的形状到成片上就会被拉伸：
 * 9:16 工程里画的圆会变成竖椭圆，画的正方形会变成竖长方形。
 * 现在按工程比例摆，短边固定 270（属性面板里的可用宽度有限，短边定死最稳）。
 */
function canvasSize(projectWidth: number, projectHeight: number): { width: number; height: number } {
  const w = Math.max(1, projectWidth)
  const h = Math.max(1, projectHeight)
  const portrait = h >= w
  const short = EDITOR_SHORT_SIDE
  const long = Math.round((short * Math.max(w, h)) / Math.min(w, h))
  return portrait ? { width: short, height: long } : { width: long, height: short }
}

export function DoodleEditor({
  value,
  onChange,
  defaultColor,
  defaultBrush,
  defaultSize,
  onSizeChange,
  projectWidth,
  projectHeight
}: {
  value: string
  onChange: (json: string) => void
  defaultColor: string
  defaultBrush?: string
  defaultSize?: number
  onSizeChange?: (size: number) => void
  /** 工程画幅。编辑画布必须跟它同比例，否则画的形状到成片上会被拉伸。 */
  projectWidth: number
  projectHeight: number
}) {
  const [strokes, setStrokes] = useState<Stroke[]>(() => parseStrokes(value))
  const [color, setColor] = useState(defaultColor || '#ffe14a')
  const [brush, setBrush] = useState(defaultBrush || 'round')
  const [size, setSize] = useState(defaultSize && defaultSize > 0 ? defaultSize : 6)
  const box = canvasSize(projectWidth, projectHeight)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const drawingRef = useRef<Stroke | null>(null)
  const strokesRef = useRef<Stroke[]>(strokes)
  strokesRef.current = strokes

  const repaint = (extra?: Stroke | null): void => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.fillStyle = '#0f172a'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.strokeStyle = 'rgba(255,255,255,0.12)'
    ctx.lineWidth = 1
    ctx.strokeRect(0.5, 0.5, canvas.width - 1, canvas.height - 1)
    const all = extra ? [...strokesRef.current, extra] : strokesRef.current
    if (!all.length) return
    paintDoodle(
      ctx,
      canvas.width,
      canvas.height,
      {
        id: 'fx-doodle',
        params: {
          strokes: JSON.stringify(all),
          brush,
          color,
          brushSize: size,
          bg: false,
          mode: 'fade',
          glow: 0.35,
          opacity: 1
        } as never,
        progress: 1,
        time: 0,
        duration: 0
      },
      0
    )
  }

  useEffect(() => {
    if (value !== JSON.stringify(strokesRef.current)) {
      setStrokes(parseStrokes(value))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])

  useEffect(() => {
    repaint()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [strokes, brush, color, size])

  const toNorm = (event: ReactPointerEvent<HTMLCanvasElement>): [number, number] => {
    const canvas = canvasRef.current as HTMLCanvasElement
    const rect = canvas.getBoundingClientRect()
    const w = canvas.clientWidth || rect.width || 1
    const h = canvas.clientHeight || rect.height || 1
    return [
      Math.min(1, Math.max(0, (event.clientX - rect.left - canvas.clientLeft) / w)),
      Math.min(1, Math.max(0, (event.clientY - rect.top - canvas.clientTop) / h))
    ]
  }

  const onDown = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    event.currentTarget.setPointerCapture(event.pointerId)
    drawingRef.current = { color, brush, points: [toNorm(event)] }
    repaint(drawingRef.current)
  }

  const onMove = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    const drawing = drawingRef.current
    if (!drawing) return
    drawing.points.push(toNorm(event))
    repaint(drawing)
  }

  const onUp = (): void => {
    const drawing = drawingRef.current
    drawingRef.current = null
    if (!drawing || drawing.points.length < 2) {
      repaint()
      return
    }
    const next = [...strokesRef.current, drawing]
    setStrokes(next)
    onChange(JSON.stringify(next))
    repaint()
  }

  const commit = (next: Stroke[]): void => {
    setStrokes(next)
    onChange(JSON.stringify(next))
  }

  return (
    <div className="doodle-editor">
      <canvas
        ref={canvasRef}
        className="doodle-canvas"
        width={box.width}
        height={box.height}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      />
      <div className="doodle-tools">
        <label className="doodle-tool">
          <span>颜色</span>
          <ColorInput value={color} onChange={setColor} />
        </label>
        <label className="doodle-tool">
          <span>笔刷</span>
          <select value={brush} onChange={(event) => setBrush(event.target.value)}>
            {BRUSH_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="doodle-tool">
          <span>粗细</span>
          <input
            type="number"
            min={1}
            max={40}
            value={size}
            onChange={(event) => {
              const next = Math.max(1, Math.min(40, Number(event.target.value) || 6))
              setSize(next)
              onSizeChange?.(next)
            }}
          />
        </label>
        <button type="button" className="btn" onClick={() => commit(strokes.slice(0, -1))} disabled={!strokes.length}>
          撤销
        </button>
        <button type="button" className="btn" onClick={() => commit([])} disabled={!strokes.length}>
          清空
        </button>
        <span className="doodle-count">{strokes.length} 笔</span>
      </div>
      <p className="hint">
        在此画涂鸦，笔迹自动存入效果；笔刷与粗细在预览窗口绘制时同样生效。画布已按工程画幅（
        {projectWidth}×{projectHeight}）摆好比例，笔宽也按成片等比显示 —— 这里看到的粗细就是成片里的粗细。
      </p>
    </div>
  )
}
