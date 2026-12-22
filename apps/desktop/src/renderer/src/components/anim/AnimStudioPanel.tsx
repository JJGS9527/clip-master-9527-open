import { useEffect, useMemo, useState } from 'react'
import { registeredAnimDocs } from '@kb/preview-engine'
import { useAnimStudio } from '../../store/animStudioStore'
import { useEditor } from '../../store'
import { animDocPlace } from '../../lib/animDocs'
import { AnimCanvas, spaceState } from './AnimCanvas'
import { AnimChat } from './AnimChat'
import { AnimFrames } from './AnimFrames'
import { AnimLayers } from './AnimLayers'
import { AnimParts } from './AnimParts'
import { AnimOptionsBar, AnimToolColumn } from './AnimToolbar'
import { AnimSettings } from './AnimSettings'

const TOOL_KEYS: Record<string, 'brush' | 'eraser' | 'fill' | 'select' | 'pan' | 'eyedrop'> = {
  b: 'brush',
  e: 'eraser',
  g: 'fill',
  v: 'select',
  h: 'pan',
  i: 'eyedrop'
}

/**
 * 「手绘动画」窗口：左边工具 + 画布 + 帧条，右边图层 + AI 对话。
 * 快捷键只在窗口里生效（按键不往外冒，免得 S / Delete / 空格去动剪辑时间线）。
 */
export function AnimStudioPanel({ mode, onDock, onFloat, onClose }: { mode: 'float' | 'docked'; onDock?: () => void; onFloat?: () => void; onClose?: () => void }) {
  const doc = useAnimStudio((s) => s.doc)
  const dirty = useAnimStudio((s) => s.dirty)
  const savedId = useAnimStudio((s) => s.savedId)
  const status = useAnimStudio((s) => s.status)
  const customRev = useEditor((s) => s.customAssetsRev)
  const [name, setName] = useState(doc.name)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [working, setWorking] = useState('')

  useEffect(() => setName(doc.name), [doc.name, doc.id])

  const openable = useMemo(() => {
    void customRev
    return registeredAnimDocs().sort((a, b) => a.name.localeCompare(b.name, 'zh'))
  }, [customRev, savedId])

  const confirmDiscard = (): boolean => {
    const st = useAnimStudio.getState()
    if (!st.dirty || st.savedId === st.doc.id) return true
    return window.confirm('当前这份动画还没保存过，换掉它的话画的东西会丢。继续吗？')
  }

  const run = (label: string, task: () => Promise<{ ok: boolean; message: string }>): void => {
    setWorking(label)
    void task()
      .then((r) => useAnimStudio.getState().setStatus(r.message))
      .finally(() => setWorking(''))
  }

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>): void => {
    const target = e.target as HTMLElement
    const tag = target.tagName
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) {
      // 输入框里打字照常，但别冒出去触发剪辑窗口的快捷键
      e.stopPropagation()
      return
    }
    const st = useAnimStudio.getState()
    const k = e.key.toLowerCase()
    const ctrl = e.ctrlKey || e.metaKey
    let handled = true
    if (ctrl && k === 'z') {
      if (e.shiftKey) st.redo()
      else st.undo()
    } else if (ctrl && k === 'y') st.redo()
    else if (ctrl && k === 's') run('保存中…', () => st.save())
    else if (ctrl) handled = false
    else if (e.code === 'Space') {
      if (!e.repeat) {
        spaceState.down = true
        spaceState.panned = false
      }
    } else if (TOOL_KEYS[k]) st.setPrefs({ tool: TOOL_KEYS[k] })
    else if (k === '[') st.setPrefs(st.tool === 'eraser' ? { eraserSize: Math.max(4, st.eraserSize - 4) } : { size: Math.max(1, Math.round((st.size - (st.size > 10 ? 2 : 1)) * 2) / 2) })
    else if (k === ']') st.setPrefs(st.tool === 'eraser' ? { eraserSize: Math.min(200, st.eraserSize + 4) } : { size: Math.min(120, st.size + (st.size >= 10 ? 2 : 1)) })
    else if (k === ',') st.setFrame(st.frame - 1)
    else if (k === '.') st.setFrame(st.frame + 1)
    else if (k === 'delete' || k === 'backspace') st.deleteSelection()
    else if (k === 'escape') st.setSelection(null)
    else if (k === 'o') st.setOnion({ on: !st.onion.on })
    else handled = false
    if (handled) e.preventDefault()
    // 单键一律不往外冒（S 分割、Delete 删片段、V/C/B 换时间线工具…）；Ctrl 组合里没处理的放行（Ctrl+O 打开工程等）
    if (handled || !ctrl) e.stopPropagation()
  }

  const onKeyUp = (e: React.KeyboardEvent<HTMLDivElement>): void => {
    if (e.code !== 'Space') return
    const target = e.target as HTMLElement
    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') return
    e.stopPropagation()
    const panned = spaceState.panned
    spaceState.down = false
    if (!panned) {
      const st = useAnimStudio.getState()
      st.setPlaying(!st.playing)
    }
  }

  const place = animDocPlace(doc.id)
  const saveState = savedId !== doc.id ? '未保存' : dirty ? '有改动（自动保存中）' : place?.scope === 'asset' ? '已存为资产' : '已保存'

  return (
    <div className="ans" onKeyDown={onKeyDown} onKeyUp={onKeyUp}>
      <div className="icv-toolbar ans-top">
        <input
          className="ans-top__name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => {
            if (name.trim() && name.trim() !== doc.name) useAnimStudio.getState().patchDoc({ name })
            else setName(doc.name)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
          }}
          title="动画名字（动效面板「手绘动画」里显示这个名字）"
        />
        <button
          type="button"
          className="btn"
          onClick={() => {
            if (confirmDiscard()) useAnimStudio.getState().newDoc()
          }}
          title="新建一份空白动画（画布跟工程画幅走）"
        >
          新建
        </button>
        <select
          className="ans-top__open"
          value=""
          onChange={(e) => {
            const target = openable.find((d) => d.id === e.target.value)
            if (target && confirmDiscard()) useAnimStudio.getState().openDoc(target)
          }}
          title="打开已经存过的手绘动画接着改"
        >
          <option value="">打开…</option>
          {openable.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}（{d.frames.length} 张）
            </option>
          ))}
        </select>
        <button type="button" className="btn btn--primary" disabled={Boolean(working)} onClick={() => run('保存中…', () => useAnimStudio.getState().save())} title="保存（Ctrl+S）：存进当前工程缓存，之后的改动自动保存">
          保存
        </button>
        <button type="button" className="btn" disabled={Boolean(working)} onClick={() => run('保存中…', () => useAnimStudio.getState().save({ asNew: true }))} title="另存一份新的（不动原来那份）">
          另存为新的
        </button>
        <button type="button" className="btn" disabled={Boolean(working) || place?.scope === 'asset'} onClick={() => run('保存中…', () => useAnimStudio.getState().promoteToAsset())} title="存成资产：所有工程都能用（软件里删不掉）">
          存为资产
        </button>
        <button type="button" className="btn" disabled={Boolean(working)} onClick={() => run('放置中…', () => useAnimStudio.getState().placeOnTimeline())} title="放到剪辑时间线的播放头处（自动找一条叠加轨）">
          放到时间线
        </button>
        <button type="button" className={`btn${settingsOpen ? ' is-on' : ''}`} onClick={() => setSettingsOpen((v) => !v)} title="画布尺寸、帧率、底色、循环、活线">
          设置
        </button>
        <span className="icv-gap" />
        <span className="ans-top__status" title={status}>
          {working || status || ''}
        </span>
        <em className={`ans-top__saved${savedId === doc.id && !dirty ? ' is-ok' : ''}`}>{saveState}</em>
        <span className="icv-sep" />
        {mode === 'float' ? (
          <button type="button" className="btn" onClick={onDock}>
            停靠
          </button>
        ) : (
          <button type="button" className="btn" onClick={onFloat}>
            弹出
          </button>
        )}
        <button type="button" className="btn" onClick={onClose}>
          关闭
        </button>
      </div>
      <AnimOptionsBar />
      <div className="ans-body">
        <AnimToolColumn />
        <div className="ans-stage">
          <AnimCanvas />
          {settingsOpen ? <AnimSettings onClose={() => setSettingsOpen(false)} /> : null}
        </div>
        <aside className="ans-side">
          <AnimLayers />
          <AnimParts />
          <AnimChat />
        </aside>
      </div>
      <AnimFrames />
    </div>
  )
}
