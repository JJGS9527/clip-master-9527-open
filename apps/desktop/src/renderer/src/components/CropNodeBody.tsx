import { useEffect, useRef, useState } from 'react'
import { CANVAS_PARAM_DEFAULTS, cropBoxOf, useCanvas, type CanvasNode } from '../store/canvasStore'

/**
 * 裁剪节点还没裁过时的画面：上游那张图 + 要裁的框（框外压暗）。
 * 框和真正下发给 ffmpeg 的是同一个函数算的（cropBoxOf），所见即所得。裁过之后节点显示结果图，这里就不画了。
 * 图按 contain 摆在节点里，框要落在图实际占的那块上：量一下节点内框尺寸再算图的位置。
 */
export function CropNodeBody({ node }: { node: CanvasNode }): React.JSX.Element {
  const source = useCanvas((s) => (node.inputs?.source ? s.nodes.find((item) => item.id === node.inputs?.source) : undefined))
  const [size, setSize] = useState<{ w: number; h: number } | null>(null)
  const [frame, setFrame] = useState<{ w: number; h: number } | null>(null)
  const ref = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const observer = new ResizeObserver(() => setFrame({ w: el.clientWidth, h: el.clientHeight }))
    observer.observe(el)
    setFrame({ w: el.clientWidth, h: el.clientHeight })
    return () => observer.disconnect()
  }, [source?.imageUrl])
  if (!source?.imageUrl) {
    return (
      <div className="icv-node__image">
        <span className="icv-node__empty">裁剪节点 · 把一张图接到左边的「源图」口，再在节点下方选比例、大小、位置后点「裁剪」</span>
      </div>
    )
  }
  const params = { ...CANVAS_PARAM_DEFAULTS, ...(node.params ?? {}) }
  const box = size ? cropBoxOf(params, size.w, size.h) : null
  // 图在节点里按 contain 摆放后实际占的矩形
  let shown: { left: number; top: number; w: number; h: number } | null = null
  if (size && frame && frame.w > 0 && frame.h > 0) {
    const k = Math.min(frame.w / size.w, frame.h / size.h)
    const w = size.w * k
    const h = size.h * k
    shown = { left: (frame.w - w) / 2, top: (frame.h - h) / 2, w, h }
  }
  return (
    <div ref={ref} className="icv-node__image" style={{ position: 'relative', overflow: 'hidden' }}>
      <img
        src={source.imageUrl}
        alt=""
        draggable={false}
        style={{ width: '100%', height: '100%', objectFit: 'contain' }}
        onLoad={(event) => setSize({ w: event.currentTarget.naturalWidth, h: event.currentTarget.naturalHeight })}
      />
      {box && shown ? (
        <div
          title="要裁下来的部分（框外会被裁掉）"
          style={{
            position: 'absolute',
            left: shown.left + box.x * shown.w,
            top: shown.top + box.y * shown.h,
            width: box.w * shown.w,
            height: box.h * shown.h,
            border: '2px solid #ffd34d',
            boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.5)',
            pointerEvents: 'none'
          }}
        />
      ) : null}
    </div>
  )
}
