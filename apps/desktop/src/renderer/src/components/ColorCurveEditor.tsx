import {
  CURVE_CHANNELS,
  CURVE_CHANNEL_LABEL,
  CURVE_XS,
  curveKey,
  curvePoints,
  evalCurve,
  isIdentityCurve,
  monotoneTangents,
  type CurveChannel,
  type MotionValues
} from '@kb/preview-engine'
import { useRef, useState, type PointerEvent, type ReactElement } from 'react'

const SIZE = 220
const PAD = 10
const PLOT = SIZE - PAD * 2

const STROKE: Record<CurveChannel, string> = {
  M: '#e5e7eb',
  R: '#f87171',
  G: '#4ade80',
  B: '#60a5fa'
}

const xOf = (value: number): number => PAD + value * PLOT
const yOf = (value: number): number => PAD + (1 - value) * PLOT

function pathOf(ys: number[]): string {
  const ms = monotoneTangents(ys)
  const steps = 64
  let d = ''
  for (let i = 0; i <= steps; i += 1) {
    const x = i / steps
    const y = Math.min(1, Math.max(0, evalCurve(x, ys, ms)))
    d += `${i === 0 ? 'M' : 'L'}${xOf(x).toFixed(1)},${yOf(y).toFixed(1)}`
  }
  return d
}

/**
 * RGB 曲线编辑器（fx-color「基础调色」专用）。
 *
 * 数据就是效果参数里的 20 个控制点（总/红/绿/蓝 × 输入 0/25/50/75/100%），
 * 编辑器只是它们的可视化和拖拽入口 —— 自动校色、AI 的 set_packaging_params、
 * 这里的拖拽改的是同一份参数，三方看到的永远一致。
 *
 * 横坐标固定（五个输入亮度），只拖纵向；插值是单调三次，拖不出打结的曲线。
 * 双击画布把当前通道恢复成直线。
 */
export function ColorCurveEditor({
  values,
  onChange
}: {
  values: MotionValues
  onChange: (key: string, value: number) => void
}): ReactElement {
  const [channel, setChannel] = useState<CurveChannel>('M')
  const svgRef = useRef<SVGSVGElement>(null)
  const dragRef = useRef<number | null>(null)
  const points = curvePoints(values, channel)

  const valueAt = (event: PointerEvent): number => {
    const rect = svgRef.current?.getBoundingClientRect()
    if (!rect) return 0
    const y = ((event.clientY - rect.top) / rect.height) * SIZE
    return Math.min(1, Math.max(0, 1 - (y - PAD) / PLOT))
  }

  const onDown = (event: PointerEvent<SVGSVGElement>): void => {
    const rect = svgRef.current?.getBoundingClientRect()
    if (!rect) return
    const x = ((event.clientX - rect.left) / rect.width) * SIZE
    const xn = (x - PAD) / PLOT
    // 离哪个控制点的横坐标最近就拖哪个
    let best = 0
    CURVE_XS.forEach((cx, index) => {
      if (Math.abs(cx - xn) < Math.abs((CURVE_XS[best] as number) - xn)) best = index
    })
    dragRef.current = best
    event.currentTarget.setPointerCapture(event.pointerId)
    onChange(curveKey(channel, best), Number(valueAt(event).toFixed(3)))
  }

  const onMove = (event: PointerEvent<SVGSVGElement>): void => {
    const index = dragRef.current
    if (index === null) return
    onChange(curveKey(channel, index), Number(valueAt(event).toFixed(3)))
  }

  const onUp = (event: PointerEvent<SVGSVGElement>): void => {
    dragRef.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  const resetChannel = (target: CurveChannel): void => {
    CURVE_XS.forEach((x, index) => onChange(curveKey(target, index), x))
  }

  return (
    <div className="prop-group">
      <div className="prop-group-title">RGB 曲线</div>
      <div style={{ display: 'flex', gap: 4, marginBottom: 6, flexWrap: 'wrap' }}>
        {CURVE_CHANNELS.map((item) => {
          const edited = !isIdentityCurve(curvePoints(values, item))
          return (
            <button
              key={item}
              type="button"
              className={`btn${channel === item ? ' btn--primary' : ''}`}
              style={{ color: channel === item ? undefined : STROKE[item] }}
              onClick={() => setChannel(item)}
              title={edited ? '已调整' : '未调整'}
            >
              {CURVE_CHANNEL_LABEL[item]}
              {edited ? ' •' : ''}
            </button>
          )
        })}
        <button type="button" className="btn" onClick={() => resetChannel(channel)}>
          重置当前
        </button>
      </div>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        style={{ width: '100%', maxWidth: 260, aspectRatio: '1 / 1', background: 'rgba(10,15,24,0.72)', borderRadius: 6, touchAction: 'none', cursor: 'ns-resize' }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onDoubleClick={() => resetChannel(channel)}
      >
        {CURVE_XS.map((value) => (
          <g key={value}>
            <line x1={xOf(value)} y1={PAD} x2={xOf(value)} y2={PAD + PLOT} stroke="rgba(255,255,255,0.1)" />
            <line x1={PAD} y1={yOf(value)} x2={PAD + PLOT} y2={yOf(value)} stroke="rgba(255,255,255,0.1)" />
          </g>
        ))}
        <line x1={xOf(0)} y1={yOf(0)} x2={xOf(1)} y2={yOf(1)} stroke="rgba(255,255,255,0.18)" strokeDasharray="3 3" />
        {/* 其它通道淡淡地画在后面，调一条时能看到它和别的通道的关系 */}
        {CURVE_CHANNELS.filter((item) => item !== channel).map((item) => {
          const ys = curvePoints(values, item)
          if (isIdentityCurve(ys)) return null
          return <path key={item} d={pathOf(ys)} fill="none" stroke={STROKE[item]} strokeOpacity={0.35} strokeWidth={1.2} />
        })}
        <path d={pathOf(points)} fill="none" stroke={STROKE[channel]} strokeWidth={2} />
        {points.map((y, index) => (
          <circle
            key={index}
            cx={xOf(CURVE_XS[index] as number)}
            cy={yOf(y)}
            r={5}
            fill="#0b1020"
            stroke={STROKE[channel]}
            strokeWidth={2}
          />
        ))}
      </svg>
      <p className="hint" style={{ marginTop: 4 }}>
        上下拖动控制点改曲线；双击恢复直线。往上拉 = 提亮该亮度区间，红/绿/蓝曲线单独调某个颜色通道。
      </p>
    </div>
  )
}
