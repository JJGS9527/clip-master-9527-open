import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react'
import { useEditor } from '../store'

type Point = { i: number; j: number; x: number; y: number }

/**
 * 网格变形编辑层：在预览上叠加可见的控制点网格，拖动格点即可推挤画面。
 * 偏移以归一化坐标写入效果的 gridPoints 参数（与引擎的逆映射网格一致）。
 */
export function MeshWarpOverlay({
  clipId,
  gx,
  gy,
  raw
}: {
  clipId: string
  gx: number
  gy: number
  raw: string
}): ReactElement {
  const setEffectParam = useEditor((s) => s.setEffectParam)
  const hostRef = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<{ i: number; j: number } | null>(null)
  const [hover, setHover] = useState<{ i: number; j: number } | null>(null)

  const count = (gx + 1) * (gy + 1)
  const offsets = useMemo(() => {
    const out = new Float32Array(count * 2)
    if (!raw) return out
    try {
      const data = JSON.parse(raw) as unknown
      if (!Array.isArray(data)) return out
      for (let i = 0; i < Math.min(out.length, data.length); i += 1) {
        const value = Number(data[i])
        if (Number.isFinite(value)) out[i] = value
      }
    } catch {
      /* 参数非法时按未变形处理 */
    }
    return out
  }, [count, raw])

  const points: Point[] = useMemo(() => {
    const list: Point[] = []
    for (let j = 0; j <= gy; j += 1) {
      for (let i = 0; i <= gx; i += 1) {
        const k = j * (gx + 1) + i
        list.push({
          i,
          j,
          x: i / gx + (offsets[k * 2] ?? 0),
          y: j / gy + (offsets[k * 2 + 1] ?? 0)
        })
      }
    }
    return list
  }, [gx, gy, offsets])

  const write = (next: Float32Array): void => {
    setEffectParam(clipId, 'gridPoints', JSON.stringify(Array.from(next, (v) => Number(v.toFixed(5)))))
  }

  useEffect(() => {
    if (!drag) return
    const el = hostRef.current
    if (!el) return
    const move = (event: PointerEvent): void => {
      const rect = el.getBoundingClientRect()
      const k = drag.j * (gx + 1) + drag.i
      const next = Float32Array.from(offsets)
      next[k * 2] = (event.clientX - rect.left) / Math.max(1, rect.width) - drag.i / gx
      next[k * 2 + 1] = (event.clientY - rect.top) / Math.max(1, rect.height) - drag.j / gy
      write(next)
    }
    const up = (): void => setDrag(null)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
  })

  const resetAll = (): void => write(new Float32Array(count * 2))

  return (
    <div className="mesh-overlay" ref={hostRef}>
      <svg className="mesh-svg" viewBox="0 0 1 1" preserveAspectRatio="none">
        {Array.from({ length: gy + 1 }, (_, j) => (
          <polyline
            key={`r${j}`}
            points={points
              .filter((p) => p.j === j)
              .map((p) => `${p.x},${p.y}`)
              .join(' ')}
            fill="none"
            stroke="rgba(56,189,248,0.75)"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {Array.from({ length: gx + 1 }, (_, i) => (
          <polyline
            key={`c${i}`}
            points={points
              .filter((p) => p.i === i)
              .map((p) => `${p.x},${p.y}`)
              .join(' ')}
            fill="none"
            stroke="rgba(56,189,248,0.75)"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
      {points.map((p) => {
        const active = drag && drag.i === p.i && drag.j === p.j
        const on = hover && hover.i === p.i && hover.j === p.j
        return (
          <span
            key={`${p.i}-${p.j}`}
            className={`mesh-handle${active ? ' is-drag' : ''}${on ? ' is-hover' : ''}`}
            style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
            onPointerDown={(event) => {
              event.preventDefault()
              setDrag({ i: p.i, j: p.j })
            }}
            onPointerEnter={() => setHover({ i: p.i, j: p.j })}
            onPointerLeave={() => setHover(null)}
            title={`格点 ${p.i + 1},${p.j + 1}（拖动变形）`}
          />
        )
      })}
      <button type="button" className="mesh-reset" onClick={resetAll}>
        重置网格
      </button>
    </div>
  )
}
