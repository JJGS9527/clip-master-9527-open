import { useShallow } from 'zustand/react/shallow'
import { ANIM_BRUSHES, ANIM_BRUSH_LABEL, animCelItems, animPart, type AnimBrush, type AnimInstance } from '@kb/preview-engine'
import { useAnimStudio, type AnimTool } from '../../store/animStudioStore'
import { requestAnimView } from './AnimCanvas'
import { ColorInput } from '../ColorInput'

type Store = ReturnType<typeof useAnimStudio.getState>

/** 动作函数是稳定的，直接从 getState 拿，不参与订阅 */
function pickActions(a: Store) {
  return {
    setPrefs: a.setPrefs,
    setOnion: a.setOnion,
    recolorSelection: a.recolorSelection,
    deleteSelection: a.deleteSelection,
    setSelection: a.setSelection,
    undo: a.undo,
    redo: a.redo
  }
}

const TOOLS: Array<{ id: AnimTool; label: string; key: string; tip: string }> = [
  { id: 'brush', label: '笔', key: 'B', tip: '画笔（B）：数位板有压感；鼠标按速度模拟粗细' },
  { id: 'eraser', label: '擦', key: 'E', tip: '橡皮（E）：整笔擦 / 局部擦' },
  { id: 'fill', label: '桶', key: 'G', tip: '填色桶（G）：点封闭区域填平涂色，边缘自动藏到线稿下面' },
  { id: 'select', label: '选', key: 'V', tip: '选择（V）：点选 / 框选（Shift 加选），拖动移动，四角缩放，顶上圆点旋转，Delete 删除' },
  { id: 'eyedrop', label: '吸', key: 'I', tip: '吸管（I）：从画面上取色' },
  { id: 'pan', label: '手', key: 'H', tip: '抓手（H）：拖动画面；任何工具下按住空格拖也行，滚轮缩放' }
]

export function AnimToolColumn() {
  const tool = useAnimStudio((s) => s.tool)
  const setPrefs = useAnimStudio((s) => s.setPrefs)
  const color = useAnimStudio((s) => s.color)
  return (
    <div className="ans-tools">
      {TOOLS.map((item) => (
        <button
          key={item.id}
          type="button"
          className={`ans-tool${tool === item.id ? ' is-on' : ''}`}
          title={item.tip}
          onClick={() => setPrefs({ tool: item.id })}
        >
          {item.label}
          <em>{item.key}</em>
        </button>
      ))}
      <label className="ans-tool ans-tool--color" title="颜色">
        <span style={{ background: color }} />
        <ColorInput value={/^#[0-9a-f]{6}$/i.test(color) ? color : '#111111'} onChange={(next) => setPrefs({ color: next })} />
      </label>
    </div>
  )
}

/** 选中的里面有部件实例：换变体（嘴型 / 眼睛 / 手势）、拆回笔迹 */
function AnimInstanceOptions() {
  const doc = useAnimStudio((st) => st.doc)
  const sel = useAnimStudio((st) => st.selection)
  if (!sel) return null
  const layer = doc.layers.find((l) => l.id === sel.layerId)
  if (!layer) return null
  const ids = new Set(sel.ids)
  const insts = animCelItems(doc, sel.frame, layer).filter((i): i is AnimInstance => i.t === 'i' && ids.has(i.id))
  if (!insts.length) return null
  const partIds = [...new Set(insts.map((i) => i.part))]
  const part = partIds.length === 1 ? animPart(doc, partIds[0]) : undefined
  const current = insts.length === 1 ? (insts[0].v ?? part?.variants[0]?.name ?? '') : ''
  return (
    <>
      {part && part.variants.length > 1 ? (
        <label title="部件实例换变体">
          {part.name}
          <select
            value={current}
            onChange={(e) => {
              const name = e.target.value
              if (!name) return
              useAnimStudio.getState().editCel(
                (items) =>
                  items.map((item) => {
                    if (item.t !== 'i' || !ids.has(item.id)) return item
                    const { v: _v, ...rest } = item
                    return name === part.variants[0].name ? rest : { ...rest, v: name }
                  }),
                { frame: sel.frame, layerId: sel.layerId },
                '换变体'
              )
            }}
          >
            {current ? null : <option value="">换变体…</option>}
            {part.variants.map((v) => (
              <option key={v.id} value={v.name}>
                {v.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <button
        type="button"
        className="btn btn--mini"
        title="把部件实例拆回普通笔迹（这一帧单独改形状用）"
        onClick={() => {
          const st = useAnimStudio.getState()
          const n = st.explodeInstances(
            insts.map((i) => i.id),
            { frame: sel.frame, layerId: sel.layerId }
          )
          st.setSelection(null)
          st.setStatus(`拆开了 ${n} 个部件`)
        }}
      >
        拆开
      </button>
    </>
  )
}

export function AnimOptionsBar() {
  // 只订阅这一栏用到的字段：播放时每拍都在变的 playTick 不该让工具栏跟着重渲染
  const v = useAnimStudio(
    useShallow((st) => ({
      tool: st.tool,
      brush: st.brush,
      color: st.color,
      size: st.size,
      alpha: st.alpha,
      pressure: st.pressure,
      stabilize: st.stabilize,
      eraserMode: st.eraserMode,
      eraserSize: st.eraserSize,
      fillGap: st.fillGap,
      fillAllLayers: st.fillAllLayers,
      swatches: st.swatches,
      onion: st.onion,
      selection: st.selection,
      frame: st.frame,
      canUndo: st.past.length > 0,
      canRedo: st.future.length > 0
    }))
  )
  const a = useAnimStudio.getState()
  const s = { ...v, ...pickActions(a), past: v.canUndo ? [0] : [], future: v.canRedo ? [0] : [] }
  const sel = s.selection && s.selection.frame === s.frame ? s.selection : null
  return (
    <div className="ans-options">
      {s.tool === 'brush' ? (
        <>
          <select value={s.brush} onChange={(e) => s.setPrefs({ brush: e.target.value as AnimBrush })} title="笔刷">
            {ANIM_BRUSHES.map((b) => (
              <option key={b} value={b}>
                {ANIM_BRUSH_LABEL[b]}
              </option>
            ))}
          </select>
          <label title="笔宽（画布像素），[ ] 键也能调">
            粗细 <input type="range" min={1} max={120} step={0.5} value={s.size} onChange={(e) => s.setPrefs({ size: Number(e.target.value) })} />
            <b>{s.size}</b>
          </label>
          <label title="不透明度">
            透明 <input type="range" min={0.05} max={1} step={0.05} value={s.alpha} onChange={(e) => s.setPrefs({ alpha: Number(e.target.value) })} />
          </label>
          <label title="数位板压感；鼠标按速度模拟">
            <input type="checkbox" checked={s.pressure} onChange={(e) => s.setPrefs({ pressure: e.target.checked })} /> 压感
          </label>
          <label title="防抖：越大线越顺，但笔会「拖」在光标后面">
            防抖 <input type="range" min={0} max={0.9} step={0.05} value={s.stabilize} onChange={(e) => s.setPrefs({ stabilize: Number(e.target.value) })} />
          </label>
        </>
      ) : null}
      {s.tool === 'eraser' ? (
        <>
          <select value={s.eraserMode} onChange={(e) => s.setPrefs({ eraserMode: e.target.value === 'area' ? 'area' : 'stroke' })}>
            <option value="stroke">整笔擦（碰到的笔整笔删）</option>
            <option value="area">局部擦（像真橡皮）</option>
          </select>
          <label>
            大小 <input type="range" min={4} max={200} step={1} value={s.eraserSize} onChange={(e) => s.setPrefs({ eraserSize: Number(e.target.value) })} />
            <b>{s.eraserSize}</b>
          </label>
        </>
      ) : null}
      {s.tool === 'fill' ? (
        <>
          <label title="线稿上没接上的小口子按这么宽先堵上（画布像素）">
            堵缺口 <input type="range" min={0} max={12} step={1} value={s.fillGap} onChange={(e) => s.setPrefs({ fillGap: Number(e.target.value) })} />
            <b>{s.fillGap}</b>
          </label>
          <label title="按所有可见层的线找边界（线稿和上色分层时要开着）">
            <input type="checkbox" checked={s.fillAllLayers} onChange={(e) => s.setPrefs({ fillAllLayers: e.target.checked })} /> 参考所有层
          </label>
        </>
      ) : null}
      {s.tool === 'select' ? (
        sel ? (
          <>
            <span className="ans-options__hint">已选 {sel.ids.length} 项</span>
            <AnimInstanceOptions />
            <button type="button" className="btn btn--mini" onClick={() => s.recolorSelection(s.color)} title="换成当前颜色">
              换成当前色
            </button>
            <button type="button" className="btn btn--mini" onClick={() => s.deleteSelection()}>
              删除
            </button>
            <button type="button" className="btn btn--mini" onClick={() => s.setSelection(null)}>
              取消选择
            </button>
          </>
        ) : (
          <span className="ans-options__hint">点选或框选当前层的笔迹；Shift 加选</span>
        )
      ) : null}
      <span className="icv-gap" />
      <div className="ans-swatches">
        {s.swatches.map((c) => (
          <button key={c} type="button" className={`ans-swatch${c.toLowerCase() === s.color.toLowerCase() ? ' is-on' : ''}`} style={{ background: c }} title={c} onClick={() => s.setPrefs({ color: c })} />
        ))}
      </div>
      <span className="icv-sep" />
      <label title="洋葱皮：前一帧红色、后一帧蓝色淡淡地垫在底下">
        <input type="checkbox" checked={s.onion.on} onChange={(e) => s.setOnion({ on: e.target.checked })} /> 洋葱皮
      </label>
      {s.onion.on ? (
        <>
          <label title="往前看几帧">
            前 <input type="number" min={0} max={5} value={s.onion.prev} onChange={(e) => s.setOnion({ prev: Math.min(5, Math.max(0, Number(e.target.value) || 0)) })} />
          </label>
          <label title="往后看几帧">
            后 <input type="number" min={0} max={5} value={s.onion.next} onChange={(e) => s.setOnion({ next: Math.min(5, Math.max(0, Number(e.target.value) || 0)) })} />
          </label>
        </>
      ) : null}
      <span className="icv-sep" />
      <button type="button" className="btn btn--mini" disabled={!s.past.length} onClick={() => s.undo()} title="撤销（Ctrl+Z）">
        撤销
      </button>
      <button type="button" className="btn btn--mini" disabled={!s.future.length} onClick={() => s.redo()} title="重做（Ctrl+Y）">
        重做
      </button>
      <button type="button" className="btn btn--mini" onClick={() => requestAnimView('fit')} title="整张画放进窗口">
        适应
      </button>
      <button type="button" className="btn btn--mini" onClick={() => requestAnimView('actual')} title="按 1:1 显示">
        100%
      </button>
    </div>
  )
}
