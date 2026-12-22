import { useEffect, useState } from 'react'
import { createProjectIntro, fleetSummary } from '../lib/projectIntro'

export function CursorFleetDialog({ onClose }: { onClose: () => void }) {
  const [summary, setSummary] = useState(fleetSummary)
  useEffect(() => {
    const tick = window.setInterval(() => setSummary(fleetSummary()), 500)
    const key = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', key)
    return () => {
      window.clearInterval(tick)
      window.removeEventListener('keydown', key)
    }
  }, [onClose])
  const create = (onlyTimeline: boolean): void => {
    onClose()
    void createProjectIntro(onlyTimeline)
  }
  return (
    <div className="export-dialog-backdrop" onPointerDown={onClose}>
      <div className="export-dialog" role="dialog" aria-modal="true" aria-labelledby="fleet-title"
        style={{ width: 456 }} onPointerDown={e => e.stopPropagation()}>
        <div className="export-dialog__title" id="fleet-title">从当前工程生成鼠标片头</div>
        <p>可见片段 {summary.visible} / {summary.total}　　已载入缩略图 {summary.ready} / {summary.media}</p>
        {summary.issue ? <p className="asset-note ext-warn" role="alert">{summary.issue}</p> : null}
        <p className="export-dialog__hint">
          只取当前可见范围。要展示整条片子，请先缩小时间线并展开轨道。两张快照会保存到本机，6 秒动画单独放在新时间线上。原剪辑保持不变。
        </p>
        <p className="export-dialog__hint">完整窗口会包含素材名、预览及其他可见面板。只想展示轨道时选「仅时间线」。</p>
        <div className="export-dialog__actions">
          <button type="button" className="btn" onClick={onClose}>取消</button>
          <button type="button" className="btn" disabled={!!summary.issue} onClick={() => create(false)}>完整窗口</button>
          <button type="button" className="btn btn--primary" disabled={!!summary.issue} onClick={() => create(true)}>仅时间线</button>
        </div>
      </div>
    </div>
  )
}
