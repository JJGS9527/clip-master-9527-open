import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react'
import { useEditor } from '../store'

/** 四角顺序：[左上, 右上, 右下, 左下]，每个角为归一化偏移。 */
const CORNER_LABELS = ['左上', '右上', '右下', '左下']

/**
 * 网格变形编辑层：只显示并拖拽四个角，拖动即改变四边形（画面随之变形）。
 * 偏移写入效果参数 corners（归一化，[tl,tr,br,bl] 各 2 个数）。
 */
export function CornerWarpOverlay({ clipId, raw }: { clipId: string; raw: string }): ReactElement {
  const setEffectParam = useEditor((s) => s.setEffectParam)
  const hostRef = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<number | null>(null)

  const offsets = useMemo(() => {
    const out = new Float32Array(8)
    if (!raw) return out
    try {
      const data = JSON.parse(raw) as unknown
      if (!Array.isArray(data)) return out
      for (let i = 0; i < 8; i += 1) {
        const value = Number(data[i])
        if (Number.isFinite(value)) out[i] = value
      }
    } catch {
      /* 非法参数按未变形处理 */
    }
    return out
  }, [raw])

  const corners = useMemo(
    () => [
      { x: 0 + offsets[0], y: 0 + offsets[1] },
      { x: 1 + offsets[2], y: 0 + offsets[3] },
      { x: 1 + offsets[4], y: 1 + offsets[5] },
      { x: 0 + offsets[6], y: 1 + offsets[7] }
    ],
    [offsets]
  )

  const write = (next: Float32Array): void => {
    setEffectParam(clipId, 'corners', JSON.stringify(Array.from(next, (v) => Number(v.toFixed(5)))))
  }

  useEffect(() => {
    if (drag === null) return
    const el = hostRef.current
    if (!el) return
    const move = (event: PointerEvent): void => {
      const rect = el.getBoundingClientRect()
      const nx = (event.clientX - rect.left) / Math.max(1, rect.width)
      const ny = (event.clientY - rect.top) / Math.max(1, rect.height)
      const baseX = drag === 0 || drag === 3 ? 0 : 1
      const baseY = drag === 0 || drag === 1 ? 0 : 1
      const next = Float32Array.from(offsets)
      next[drag * 2] = nx - baseX
      next[drag * 2 + 1] = ny - baseY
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

  return (
    <div className="mesh-overlay" ref={hostRef}>
      <svg className="mesh-svg" viewBox="0 0 1 1" preserveAspectRatio="none">
        <polygon
          points={corners.map((p) => `${p.x},${p.y}`).join(' ')}
          fill="none"
          stroke="rgba(56,189,248,0.85)"
          strokeWidth={1.5}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      {corners.map((p, index) => (
        <span
          key={CORNER_LABELS[index]}
          className={`mesh-handle mesh-handle--corner${drag === index ? ' is-drag' : ''}`}
          style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
          title={`${CORNER_LABELS[index]}（拖动改变画面变形）`}
          onPointerDown={(event) => {
            event.preventDefault()
            setDrag(index)
          }}
        />
      ))}
      <button
        type="button"
        className="mesh-reset"
        onClick={() => write(new Float32Array(8))}
        title="四角回到原位"
      >
        重置网格
      </button>
    </div>
  )
}
