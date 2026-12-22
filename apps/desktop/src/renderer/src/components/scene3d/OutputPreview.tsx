import { useEffect, useRef } from 'react'
import { useScene3d } from '../../store/scene3dStore'
import { useScene3dCtx } from './context'

/** 输出画面：最终画面，和剪辑页、导出一样（同一个引擎、同一条渲染路径，开着景深） */
export function OutputPreview({ onHide }: { onHide: () => void }) {
  const { session, size, fps } = useScene3dCtx()
  const frame = useScene3d((s) => s.frame)
  const stageRef = useRef<HTMLDivElement>(null)

  // 输出引擎的画布是 session 建的（隐藏时也照样在画，视口要用它按层出的图）；这里只负责把它挂出来
  useEffect(() => {
    const stage = stageRef.current
    if (!stage || !session) return
    stage.appendChild(session.canvas)
    return () => {
      if (session.canvas.parentNode === stage) stage.removeChild(session.canvas)
    }
  }, [session])

  return (
    <section className="s3d-panel s3d-output">
      <header className="s3d-panel-head">
        <span className="s3d-panel-title">输出画面</span>
        <span className="s3d-head-spacer" />
        <button type="button" className="s3d-head-btn" title="收起输出画面（视口顶上的「输出画面」再打开）" onClick={onHide}>
          隐藏 ✕
        </button>
      </header>
      <div className="s3d-output-stage" ref={stageRef} />
      <footer className="s3d-output-foot">
        {size.width}×{size.height} · 第 {(frame / Math.max(1, fps)).toFixed(1)} 秒
      </footer>
    </section>
  )
}
