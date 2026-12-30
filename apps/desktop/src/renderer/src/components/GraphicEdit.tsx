import { useState } from 'react'
import { createPortal } from 'react-dom'
import type { Asset, Clip } from '@kb/project-schema'
import { editGraphic } from '../lib/graphicTools'

export function GraphicEdit({ asset, clip }: { asset: Asset; clip: Clip }) {
  const spec = asset.graphic!
  const [open, setOpen] = useState(false)
  const [source, setSource] = useState(spec.source)
  const [controls, setControls] = useState(JSON.stringify(spec.controls, null, 2))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function save() {
    setBusy(true)
    try {
      await editGraphic({ action: 'replace', clipId: clip.id, source, controls: JSON.parse(controls) })
      setOpen(false)
    } catch (e) { setError(String(e).slice(0, 700)) }
    finally { setBusy(false) }
  }
  const style = { flex: 2, minHeight: 130, font: '14px/1.5 Consolas,monospace', background: '#10151c', color: '#dbe9f6', padding: 12 }
  return <>
    <button type="button" className="btn" onClick={() => {
      setSource(spec.source); setControls(JSON.stringify(spec.controls, null, 2)); setError(''); setOpen(true)
    }}>编辑 {spec.mode} 源码与参数</button>
    {open && createPortal(<div className="music-dialog__backdrop" onKeyDown={e => {
      e.stopPropagation()
      if (e.key === 'Escape' && !busy) setOpen(false)
    }}>
      <section className="music-dialog gs-dialog" role="dialog" aria-label="图形程序">
        <strong>{asset.name} · {spec.mode}</strong>
        <textarea aria-label="绘图源码" spellCheck={false} style={style} value={source} onChange={e => setSource(e.target.value)}/>
        <label htmlFor="graphic-params">参数定义 JSON · 删除参数或更改类型会一并移除该参数的关键帧</label>
        <textarea id="graphic-params" spellCheck={false} style={{ ...style, flex: 1 }} value={controls} onChange={e => setControls(e.target.value)}/>
        <div role="alert" className="gs-note">{error}</div>
        <footer><button className="btn" disabled={busy} onClick={() => setOpen(false)}>取消</button>
          <button className="btn btn--primary" disabled={busy} onClick={save}>{busy ? '正在试绘…' : '试绘并应用到本片段'}</button></footer>
      </section>
    </div>, document.body)}
  </>
}
