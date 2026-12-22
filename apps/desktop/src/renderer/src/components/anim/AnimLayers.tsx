import { useState } from 'react'
import { animCelItems } from '@kb/preview-engine'
import { useAnimStudio } from '../../store/animStudioStore'

/**
 * 图层面板：上面的层盖住下面的层（列表从上往下 = 画面从前往后）。
 * 「共用」层（背景、固定道具）所有帧共用一份内容；其余层每帧各画各的。
 */
export function AnimLayers() {
  const doc = useAnimStudio((s) => s.doc)
  const frame = useAnimStudio((s) => s.frame)
  const layerId = useAnimStudio((s) => s.layerId)
  const setLayer = useAnimStudio((s) => s.setLayer)
  const addLayer = useAnimStudio((s) => s.addLayer)
  const deleteLayer = useAnimStudio((s) => s.deleteLayer)
  const patchLayer = useAnimStudio((s) => s.patchLayer)
  const moveLayer = useAnimStudio((s) => s.moveLayer)
  const setLayerShared = useAnimStudio((s) => s.setLayerShared)
  const setStatus = useAnimStudio((s) => s.setStatus)
  const [renaming, setRenaming] = useState<string | null>(null)
  const current = doc.layers.find((l) => l.id === layerId)

  return (
    <section className="ans-layers">
      <div className="ans-side__head">
        <span>图层</span>
        <span className="icv-gap" />
        <button type="button" className="btn btn--mini" onClick={() => addLayer()} title="在当前层上面加一层（每帧各画各的）">
          ＋层
        </button>
        <button type="button" className="btn btn--mini" onClick={() => addLayer('背景', true)} title="加一个所有帧共用的层（背景 / 固定道具）">
          ＋共用层
        </button>
      </div>
      <div className="ans-layers__list">
        {[...doc.layers].reverse().map((layer) => {
          const count = animCelItems(doc, frame, layer).length
          return (
            <div key={layer.id} className={`ans-layer${layer.id === layerId ? ' is-current' : ''}`} onClick={() => setLayer(layer.id)}>
              <button
                type="button"
                className={`ans-layer__icon${layer.visible ? '' : ' is-off'}`}
                title={layer.visible ? '隐藏这层' : '显示这层'}
                onClick={(e) => {
                  e.stopPropagation()
                  patchLayer(layer.id, { visible: !layer.visible })
                }}
              >
                {layer.visible ? '👁' : '—'}
              </button>
              <button
                type="button"
                className={`ans-layer__icon${layer.locked ? ' is-on' : ''}`}
                title={layer.locked ? '解锁' : '锁定（防止误画）'}
                onClick={(e) => {
                  e.stopPropagation()
                  patchLayer(layer.id, { locked: !layer.locked })
                }}
              >
                {layer.locked ? '🔒' : '🔓'}
              </button>
              {renaming === layer.id ? (
                <input
                  className="ans-layer__name-input"
                  autoFocus
                  defaultValue={layer.name}
                  onClick={(e) => e.stopPropagation()}
                  onBlur={(e) => {
                    patchLayer(layer.id, { name: e.target.value.trim() || layer.name })
                    setRenaming(null)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
                    if (e.key === 'Escape') setRenaming(null)
                  }}
                />
              ) : (
                <span className="ans-layer__name" onDoubleClick={() => setRenaming(layer.id)} title="双击改名">
                  {layer.name}
                </span>
              )}
              <em className="ans-layer__count">{count}</em>
              <button
                type="button"
                className={`ans-layer__tag${layer.shared ? ' is-on' : ''}`}
                title={layer.shared ? '共用层：所有帧共用这一份。点一下改成逐帧层（内容复制进每一帧）' : '逐帧层。点一下改成共用层（拿当前帧的内容当共用内容）'}
                onClick={(e) => {
                  e.stopPropagation()
                  if (!layer.shared) {
                    const others = doc.frames.filter((f, i) => i !== frame && f.cels[layer.id]?.length).length
                    if (others && !window.confirm(`改成共用层后，只保留第 ${frame} 帧这一层的内容，另外 ${others} 帧里这一层的内容会被删掉。继续吗？`)) return
                  }
                  setLayerShared(layer.id, !layer.shared)
                }}
              >
                {layer.shared ? '共用' : '逐帧'}
              </button>
            </div>
          )
        })}
      </div>
      {current ? (
        <div className="ans-layers__foot">
          <label title="这一层的不透明度">
            不透明
            <input type="range" min={0} max={1} step={0.05} value={current.opacity} onChange={(e) => patchLayer(current.id, { opacity: Number(e.target.value) })} />
          </label>
          <button type="button" className="btn btn--mini" title="上移" onClick={() => moveLayer(current.id, 1)}>
            ↑
          </button>
          <button type="button" className="btn btn--mini" title="下移" onClick={() => moveLayer(current.id, -1)}>
            ↓
          </button>
          <button
            type="button"
            className="btn btn--mini"
            title="删除这一层（所有帧里这一层的内容都删掉）"
            onClick={() => {
              if (!window.confirm(`删除图层「${current.name}」？所有帧里这一层的内容都会删掉（可以撤销）。`)) return
              setStatus(deleteLayer(current.id).message)
            }}
          >
            删除
          </button>
        </div>
      ) : null}
    </section>
  )
}
