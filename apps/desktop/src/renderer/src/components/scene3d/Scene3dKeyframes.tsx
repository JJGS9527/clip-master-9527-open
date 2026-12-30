import { inputTrackOf, inputTracks } from '@kb/preview-engine'
import { clipEndFrame, type Scene3d, type Scene3dNode } from '@kb/project-schema'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { duplicateSceneSpan, mixingSlots, sceneReorder, setSceneHidden, setSceneSpan } from '../../lib/scene3dSpans'
import { useFloatingMenu } from '../../lib/floatingMenu'
import { beginDraft, cancelDraft, commitDraft, editGraph, updateDraft } from '../../lib/scene3dActions'
import {
  TIMED_TYPES,
  animatedKeys,
  deleteKeys,
  keyRefId,
  keysOf,
  moveKeys,
  nodeColor,
  nodeLabel,
  numberParamOf,
  setKeysEase,
  removeNodes,
  ungroup,
  shownNumber,
  timeSpanOf,
  type KeyRef
} from '../../lib/scene3dGraph'
import { useEditor } from '../../store'
import { useScene3d } from '../../store/scene3dStore'
import { focusArea, typingInField, useScene3dCtx } from './context'

/**
 * 一根片段条：素材输入的是子时间线上的片段（拖它改的就是那个片段，和剪辑页里拖一样，只是不能从中间切开），
 * 别的节点是它的出现时间段（timeIn / timeOut）。都是 [start, end)
 */
type Bar = { id: string; kind: 'clip' | 'span'; start: number; end: number; clipId?: string; title: string }

type Edge = 'in' | 'out' | 'move'

/** 缓动和剪辑页的关键帧一样五种（KeyframeCurvePanel 的 EASE_ITEMS），记在前一个关键帧上 */
const EASES: ReadonlyArray<{ id: string; label: string }> = [
  { id: 'ease', label: '平滑（默认）' },
  { id: 'linear', label: '线性' },
  { id: 'easeIn', label: '缓入（慢起）' },
  { id: 'easeOut', label: '缓出（慢停）' },
  { id: 'hold', label: '定格（到下一个关键帧才跳）' }
]

const ROW = 24
const PAD = 12

type Row = { kind: 'node'; node: Scene3dNode; keys: number[]; bars: Bar[]; params: string[] } | { kind: 'param'; node: Scene3dNode; param: string }

type Drag =
  | { kind: 'seek' }
  | { kind: 'keys'; x: number; base: Scene3d; picks: KeyRef[]; delta: number; moved: KeyRef[] }
  | { kind: 'box'; x0: number; y0: number; x1: number; y1: number; additive: boolean }
  /** 拖出现时间段（草稿：松手写进工程一步撤销）；整段挪时节点自己的关键帧跟着挪 */
  | { kind: 'span'; node: string; edge: Edge; x: number; base: Scene3d; start: number; end: number; delta: number; label: string }
  /** 拖子时间线上的片段：直接改工程（和剪辑页一样，连着拖算一步撤销）；applied = 整段挪已经挪了多少帧 */
  | { kind: 'clip'; clipId: string; edge: Edge; x: number; start: number; end: number; delta: number; applied: number; carry: string[] }

/** 刻度间隔：至少隔 56 像素，取 1 / 2 / 5 的倍数秒（不到一秒按帧） */
function tickStep(pxPerFrame: number, fps: number): number {
  const candidates = [1, 2, 5, 10, 15, fps / 2, fps, fps * 2, fps * 5, fps * 10, fps * 30, fps * 60].filter((item) => item >= 1)
  return candidates.find((item) => item * pxPerFrame >= 56) ?? fps * 60
}

/**
 * 关键帧时间线：按节点分组列出打了关键帧的参数，横轴 = 片段长度。
 * 拖关键帧改时间（可以框选几个一起拖），右键改缓动，Delete 删；播放头和传输条联动。
 */
export function Scene3dKeyframes() {
  const { graph, timelineId, length, fps, child } = useScene3dCtx()
  const assets = useEditor((s) => s.project.assets)
  const frame = useScene3d((s) => s.frame)
  const selected = useScene3d((s) => s.selected)
  const filter = useScene3d((s) => s.keyframesFilter)
  const autoKey = useScene3d((s) => s.autoKey)
  const level = useScene3d((s) => s.groupLevel)
  const [folded, setFolded] = useState<Set<string>>(new Set())
  const [picked, setPicked] = useState<KeyRef[]>([])
  const [drag, setDrag] = useState<Drag | null>(null)
  const dragRef = useRef<Drag | null>(null)
  dragRef.current = drag
  const [menu, setMenu] = useState<{ x: number; y: number; nodeId?: string } | null>(null)
  const lanesRef = useRef<HTMLDivElement>(null)
  const rowsRef = useRef<HTMLDivElement>(null)
  const [laneWidth, setLaneWidth] = useState(400)
  const pickedIds = useMemo(() => new Set(picked.map(keyRefId)), [picked])

  useEffect(() => {
    const el = lanesRef.current
    if (!el) return
    const measure = (): void => setLaneWidth(Math.max(80, el.clientWidth))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const last = Math.max(1, length - 1)
  const pxPerFrame = (laneWidth - PAD * 2) / last
  const xOf = (f: number): number => PAD + f * pxPerFrame
  const frameAt = (x: number): number => Math.max(0, Math.min(last, Math.round((x - PAD) / pxPerFrame)))

  /** 这个节点的片段条：素材输入 = 它那一层轨上的片段；有出现时间段的节点 = 那一段 */
  const barsOf = (node: Scene3dNode): Bar[] => {
    if (node.type === 'input') {
      const trackId = inputTrackOf(node)
      if (!trackId) return []
      return child.clips
        .filter((clip) => clip.trackId === trackId)
        .sort((a, b) => a.startFrame - b.startFrame)
        .map((clip) => {
          const name = assets.find((asset) => asset.id === clip.assetId)?.name ?? '片段'
          return { id: `clip:${clip.id}`, kind: 'clip' as const, clipId: clip.id, start: clip.startFrame, end: clipEndFrame(clip), title: name }
        })
    }
    if (!TIMED_TYPES.has(node.type)) return []
    const span = timeSpanOf(node, length)
    return [{ id: `span:${node.id}`, kind: 'span', start: span.start, end: span.end, title: nodeLabel(node) }]
  }

  const rows = useMemo(() => {
    const out: Row[] = []
    // 只列节点区当前这一层的（进了组就列组里的）
    const here = graph.nodes.filter((node) => (node.group ?? null) === level)
    const pool = filter === 'selected' ? here.filter((node) => selected.includes(node.id)) : here
    for (const node of pool) {
      const params = animatedKeys(node)
      const bars = barsOf(node)
      if (!params.length && !bars.length) continue
      const frames = new Set<number>()
      for (const param of params) for (const key of keysOf(node, param)) frames.add(key.frame)
      out.push({ kind: 'node', node, keys: [...frames].sort((a, b) => a - b), bars, params })
      if (!folded.has(node.id)) for (const param of params) out.push({ kind: 'param', node, param })
    }
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graph, selected, filter, folded, level, child, assets, length])

  // 关键帧被别处删掉 / 换了节点图：选中里不存在的去掉
  useEffect(() => {
    setPicked((prev) => {
      const next = prev.filter((ref) => keysOf(graph.nodes.find((node) => node.id === ref.node), ref.param).some((key) => key.frame === ref.frame))
      return next.length === prev.length ? prev : next
    })
  }, [graph])

  // 横坐标按标尺那一列算（每一行的关键帧那一列和它左边对齐），纵坐标按行区算
  const laneX = (clientX: number): number => clientX - (lanesRef.current?.getBoundingClientRect().left ?? 0)
  const laneY = (clientY: number): number => clientY - (rowsRef.current?.getBoundingClientRect().top ?? 0)
  const seek = (clientX: number): void => useScene3d.getState().setFrame(frameAt(laneX(clientX)))

  /** 按在片段条上：拖头尾改长短，拖中间整段挪（不能从中间切开） */
  const onBarDown = (event: ReactPointerEvent<HTMLElement>, node: Scene3dNode, bar: Bar, edge: Edge): void => {
    if (event.button !== 0) return
    event.stopPropagation()
    setMenu(null)
    useScene3d.getState().select([node.id], node.id)
    if (bar.kind === 'span') {
      const base = beginDraft(timelineId)
      if (!base) return
      const label = edge === 'in' ? `改「${nodeLabel(node)}」出现的时间` : edge === 'out' ? `改「${nodeLabel(node)}」消失的时间` : `挪动「${nodeLabel(node)}」的时间段`
      setDrag({ kind: 'span', node: node.id, edge, x: event.clientX, base, start: bar.start, end: bar.end, delta: 0, label })
      return
    }
    const clip = child.clips.find((item) => item.id === bar.clipId)
    if (!clip) return
    // 整段挪的时候，压在这一层上面、和它重叠的效果片段一起挪（不然效果留在原地，套到别的时间上去了）
    const tracks = inputTracks(child, assets, clip.trackId) ?? new Set([clip.trackId])
    const end = clipEndFrame(clip)
    const carry = child.clips
      .filter((item) => item.id !== clip.id && item.trackId !== clip.trackId && tracks.has(item.trackId) && item.startFrame < end && clipEndFrame(item) > clip.startFrame)
      .map((item) => item.id)
    setDrag({ kind: 'clip', clipId: clip.id, edge, x: event.clientX, start: clip.startFrame, end, delta: 0, applied: 0, carry })
  }

  const onDiamondDown = (event: ReactPointerEvent<HTMLElement>, ref: KeyRef): void => {
    if (event.button !== 0) return
    event.stopPropagation()
    setMenu(null)
    let picks = picked
    const id = keyRefId(ref)
    if (event.shiftKey || event.ctrlKey) {
      picks = pickedIds.has(id) ? picked.filter((item) => keyRefId(item) !== id) : [...picked, ref]
      setPicked(picks)
      if (!picks.some((item) => keyRefId(item) === id)) return
    } else if (!pickedIds.has(id)) {
      picks = [ref]
      setPicked(picks)
    }
    const base = beginDraft(timelineId)
    if (!base) return
    setDrag({ kind: 'keys', x: event.clientX, base, picks, delta: 0, moved: picks })
  }

  useEffect(() => {
    if (!drag) return
    const onMove = (event: PointerEvent): void => {
      const d = dragRef.current
      if (!d) return
      if (d.kind === 'seek') seek(event.clientX)
      else if (d.kind === 'box') setDrag({ ...d, x1: laneX(event.clientX), y1: laneY(event.clientY) })
      else if (d.kind === 'span') {
        const delta = Math.round((event.clientX - d.x) / pxPerFrame)
        if (delta === d.delta) return
        const clamp = (value: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, value))
        let start = d.start
        let end = d.end
        if (d.edge === 'in') start = clamp(d.start + delta, 0, d.end - 1)
        else if (d.edge === 'out') end = clamp(d.end + delta, d.start + 1, length)
        else {
          const shift = clamp(delta, -d.start, length - d.end)
          start = d.start + shift
          end = d.end + shift
        }
        const node = d.base.nodes.find(item => item.id === d.node)
        if (!node) return
        const g = setSceneSpan(d.base, node, start, end, length, d.edge === 'move')
        setDrag({ ...d, delta })
        updateDraft(() => g)
      } else if (d.kind === 'clip') {
        const delta = Math.round((event.clientX - d.x) / pxPerFrame)
        if (delta === d.delta) return
        const editor = useEditor.getState()
        let applied = d.applied
        if (d.edge === 'in') editor.trimClip(d.clipId, 'in', Math.max(0, Math.min(d.end - 1, d.start + delta)), timelineId)
        else if (d.edge === 'out') editor.trimClip(d.clipId, 'out', Math.max(d.start + 1, Math.min(length, d.end + delta)), timelineId)
        else {
          // 整段挪：夹在 3D合成的长度里；每次只挪和上一次的差（moveClips 是相对挪）
          const want = Math.max(-d.start, Math.min(length - d.end, delta))
          const step = want - d.applied
          if (step) {
            const result = editor.moveClips([d.clipId, ...d.carry], step, 0, timelineId, '挪动 3D合成里的片段')
            if (result.ok) applied = want
            else if (result.message) editor.setStatus(result.message)
          }
        }
        setDrag({ ...d, delta, applied })
      } else {
        const delta = Math.round((event.clientX - d.x) / pxPerFrame)
        if (delta === d.delta) return
        // 每次都从拖动开始时的节点图算（不累加），夹在片段范围里、组内间距不变
        const result = moveKeys(d.base, d.picks, delta, last)
        setDrag({ ...d, delta, moved: result.moved })
        updateDraft(() => result.graph)
      }
    }
    const onUp = (): void => {
      const d = dragRef.current
      setDrag(null)
      if (!d) return
      if (d.kind === 'keys') {
        if (d.delta === 0) {
          cancelDraft()
          return
        }
        commitDraft(d.picks.length > 1 ? `移动 ${d.picks.length} 个关键帧` : '移动关键帧')
        setPicked(d.moved)
      } else if (d.kind === 'span') {
        if (d.delta === 0) cancelDraft()
        else commitDraft(d.label)
      } else if (d.kind === 'box') {
        finishBox(d)
      }
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drag !== null])

  const finishBox = (d: Extract<Drag, { kind: 'box' }>): void => {
    const x0 = Math.min(d.x0, d.x1)
    const x1 = Math.max(d.x0, d.x1)
    const y0 = Math.min(d.y0, d.y1)
    const y1 = Math.max(d.y0, d.y1)
    if (x1 - x0 < 3 && y1 - y0 < 3) {
      if (!d.additive) setPicked([])
      return
    }
    const hits: KeyRef[] = []
    rows.forEach((row, index) => {
      if (row.kind !== 'param') return
      const cy = index * ROW + ROW / 2
      if (cy < y0 || cy > y1) return
      for (const key of keysOf(row.node, row.param)) {
        const x = xOf(key.frame)
        if (x >= x0 && x <= x1) hits.push({ node: row.node.id, param: row.param, frame: key.frame })
      }
    })
    const merged = d.additive ? [...picked, ...hits.filter((hit) => !pickedIds.has(keyRefId(hit)))] : hits
    setPicked(merged)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (typingInField(event)) return
    if (event.key === 'Escape') setMenu(null)
    if ((event.key === 'Delete' || event.key === 'Backspace') && picked.length) {
      editGraph(timelineId, picked.length > 1 ? `删除 ${picked.length} 个关键帧` : '删除关键帧', (g) => deleteKeys(g, picked))
      setPicked([])
    } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') {
      const all: KeyRef[] = []
      for (const row of rows) if (row.kind === 'param') for (const key of keysOf(row.node, row.param)) all.push({ node: row.node.id, param: row.param, frame: key.frame })
      setPicked(all)
    } else if (event.key === 'Escape') setPicked([])
    else return
    event.preventDefault()
    event.stopPropagation()
  }

  const menuNode = menu?.nodeId ? graph.nodes.find(n=>n.id===menu.nodeId) : undefined
  const mixers = menuNode ? mixingSlots(graph,menuNode.id) : []
  const contextMenu = useFloatingMenu<HTMLDivElement>(menu ? { x: menu.x, y: menu.y, key: 'kf' } : null)
  const applyEase = (ease: string): void => {
    setMenu(null)
    if (!picked.length) return
    editGraph(timelineId, '改关键帧缓动', (g) => setKeysEase(g, picked, ease))
  }
  const firstPicked = picked[0]
  const pickedEase = firstPicked
    ? keysOf(graph.nodes.find((node) => node.id === firstPicked.node), firstPicked.param).find((key) => key.frame === firstPicked.frame)?.ease ?? 'ease'
    : null

  const step = tickStep(pxPerFrame, fps)
  const ticks: number[] = []
  for (let f = 0; f <= last; f += step) ticks.push(f)
  const box = drag?.kind === 'box' ? drag : null
  // 拖动中节点图已经是草稿（关键帧挪到了新位置），选中按挪过去的位置认
  const shownPicked = drag?.kind === 'keys' ? new Set(drag.moved.map(keyRefId)) : pickedIds

  const setPrefs = useScene3d.getState().setPrefs
  return (
    <section
      className="s3d-keys"
      tabIndex={-1}
      onPointerEnter={(event) => focusArea(event.currentTarget)}
      onPointerDown={(event) => focusArea(event.currentTarget)}
      onKeyDown={onKeyDown}
    >
      <header className="s3d-keys-head">
        <b>时间线</b>
        <span className="s3d-keys-sub">片段条拖两头改长短、拖中间挪位置</span>
        <div className="s3d-seg">
          <button type="button" className={filter === 'selected' ? 'on' : ''} onClick={() => setPrefs({ keyframesFilter: 'selected' })}>
            只看选中节点
          </button>
          <button type="button" className={filter === 'all' ? 'on' : ''} onClick={() => setPrefs({ keyframesFilter: 'all' })}>
            全部
          </button>
        </div>
        <span className="s3d-head-spacer" />
        <button
          type="button"
          className={`s3d-autokey${autoKey ? ' on' : ''}`}
          title="开着时，在视口或节点属性里改参数会在当前帧自动记一个关键帧"
          onClick={() => setPrefs({ autoKey: !autoKey })}
        >
          <i />
          自动关键帧
        </button>
      </header>
      <div className="s3d-keys-body">
        <div className="s3d-krow s3d-krow-ruler">
          <div className="s3d-kname" />
          <div
            ref={lanesRef}
            className="s3d-klane s3d-ruler"
            onPointerDown={(event) => {
              if (event.button !== 0) return
              event.stopPropagation()
              seek(event.clientX)
              setDrag({ kind: 'seek' })
            }}
          >
            {ticks.map((f) => (
              <span key={f} className="s3d-tick" style={{ left: xOf(f) }}>
                {step < fps / 2 ? `${f}f` : `${Math.round((f / fps) * 10) / 10}s`}
              </span>
            ))}
            <span className="s3d-ruler-head" style={{ left: xOf(Math.min(frame, last)) }} />
          </div>
        </div>
        <div
          ref={rowsRef}
          className="s3d-krows"
          onPointerDown={(event) => {
            if (event.button !== 0) return
            const x = laneX(event.clientX)
            if (x < 0) return
            setMenu(null)
            setDrag({ kind: 'box', x0: x, y0: laneY(event.clientY), x1: x, y1: laneY(event.clientY), additive: event.shiftKey || event.ctrlKey })
          }}
        >
          {rows.map((row) =>
            row.kind === 'node' ? (
              <div key={`n:${row.node.id}`} className="s3d-krow s3d-krow-node">
                <button
                  type="button"
                  className="s3d-kname"
                  onPointerDown={(event) => event.stopPropagation()}
                  onClick={() => {
                    const next = new Set(folded)
                    if (next.has(row.node.id)) next.delete(row.node.id)
                    else next.add(row.node.id)
                    setFolded(next)
                    useScene3d.getState().select([row.node.id], row.node.id)
                  }}
                >
                  <i style={{ background: nodeColor(row.node) }} />
                  {row.params.length ? (folded.has(row.node.id) ? '▸' : '▾') : '·'} {nodeLabel(row.node)}
                </button>
                <div className="s3d-klane">
                  {row.bars.map((bar) => {
                    const left = xOf(bar.start)
                    const right = Math.min(laneWidth, xOf(bar.end))
                    const on = selected.includes(row.node.id)
                    const time = `${(bar.start / fps).toFixed(2)}s – ${(bar.end / fps).toFixed(2)}s（${bar.end - bar.start} 帧）`
                    return (
                      <span
                        key={bar.id}
                        className={`s3d-kclip ${bar.kind}${on ? ' on' : ''}`}
                        onContextMenu={(event) => {
                          event.preventDefault()
                          event.stopPropagation()
                          useScene3d.getState().select([row.node.id], row.node.id)
                          setMenu({nodeId:row.node.id, x:event.clientX, y:event.clientY})
                        }}
                        style={{ left, opacity:row.node.hidden ? .42 : undefined, width: Math.max(4, right - left), ['--clip-color' as string]: nodeColor(row.node) }}
                        title={`${bar.title} · ${time}\n拖两头改长短，拖中间整段挪${bar.kind === 'clip' ? '（改的是内部时间线上的片段）' : '（节点的关键帧跟着挪）'}`}
                        onPointerDown={(event) => onBarDown(event, row.node, bar, 'move')}
                      >
                        <i className="s3d-kclip-edge in" onPointerDown={(event) => onBarDown(event, row.node, bar, 'in')} />
                        <b className="s3d-kclip-name">{row.node.hidden ? '已隐藏 · ' : ''}{bar.title}</b>
                        <i className="s3d-kclip-edge out" onPointerDown={(event) => onBarDown(event, row.node, bar, 'out')} />
                      </span>
                    )
                  })}
                  {row.keys.map((f) => (
                    <span key={f} className="s3d-kdot summary" style={{ left: xOf(f) }} />
                  ))}
                </div>
              </div>
            ) : (
              <div key={`p:${row.node.id}:${row.param}`} className="s3d-krow">
                <div className="s3d-kname s3d-kname-param">{numberParamOf(row.node, row.param)?.label ?? row.param}</div>
                <div className="s3d-klane">
                  {(() => {
                    const keys = keysOf(row.node, row.param)
                    const def = numberParamOf(row.node, row.param)
                    const first = keys[0]
                    const lastKey = keys[keys.length - 1]
                    return (
                      <>
                        {first && lastKey && lastKey.frame > first.frame ? (
                          <span className="s3d-kbar" style={{ left: xOf(first.frame), width: xOf(lastKey.frame) - xOf(first.frame) }} />
                        ) : null}
                        {keys.map((key) => {
                          const ref = { node: row.node.id, param: row.param, frame: key.frame }
                          const on = shownPicked.has(keyRefId(ref))
                          return (
                            <span
                              key={key.frame}
                              className={`s3d-kdot${on ? ' on' : ''}${key.ease && key.ease !== 'ease' ? ` ease-${key.ease}` : ''}`}
                              style={{ left: xOf(key.frame) }}
                              title={`第 ${key.frame} 帧：${def ? shownNumber(def, key.value) : key.value}`}
                              onPointerDown={(event) => onDiamondDown(event, ref)}
                              onContextMenu={(event) => {
                                event.preventDefault()
                                event.stopPropagation()
                                if (!pickedIds.has(keyRefId(ref))) setPicked([ref])
                                setMenu({ x: event.clientX, y: event.clientY })
                              }}
                            />
                          )
                        })}
                      </>
                    )
                  })()}
                </div>
              </div>
            )
          )}
          {rows.length ? <span className="s3d-kplayhead" style={{ left: `calc(var(--s3d-kname-w) + ${xOf(Math.min(frame, last))}px)` }} /> : null}
          {box ? (
            <span
              className="s3d-box"
              style={{
                left: `calc(var(--s3d-kname-w) + ${Math.min(box.x0, box.x1)}px)`,
                top: Math.min(box.y0, box.y1),
                width: Math.abs(box.x1 - box.x0),
                height: Math.abs(box.y1 - box.y0)
              }}
            />
          ) : null}
          {rows.length ? null : (
            <div className="s3d-empty-hint">
              {filter === 'selected' && !selected.length
                ? '先在节点区选中节点，或者切到「全部」'
                : '这一层还没有片段和关键帧：素材、文字、模型、灯光…都会在这里出一根片段条；打关键帧点参数旁的菱形，或者在视口里选中物体按 I'}
            </div>
          )}
        </div>
      </div>
      {menu ? (
        <div ref={contextMenu.ref} className="tl-menu" style={contextMenu.style} onPointerDown={(event) => event.stopPropagation()}>
          {menuNode ? <>
            <button type="button" className="tl-menu-item" onClick={()=>{
              setMenu(null)
              editGraph(timelineId, '切换节点显隐', g=>setSceneHidden(g,menuNode.id,!menuNode.hidden))
            }}>{menuNode.hidden ? '显示' : '隐藏'}</button>
            <button type="button" className="tl-menu-item" onClick={()=>{
              setMenu(null)
              const copy = duplicateSceneSpan(graph,menuNode)
              editGraph(timelineId, '复制节点片段', ()=>copy.graph)
              useScene3d.getState().select([copy.id],copy.id)
              if (!copy.connected) useEditor.getState().setStatus('已复制节点与输入，在节点区连接副本的输出')
            }}>复制节点片段</button>
            {mixers.length===1 && [-1,1].map(delta=>{
              const slot=mixers[0], target=slot.at+delta
              return <button key={delta} type="button" className="tl-menu-item"
                disabled={target<0 || target>=slot.count}
                onClick={()=>{
                  setMenu(null)
                  editGraph(timelineId, '调整节点层级', g=>sceneReorder(g,menuNode.id,target,slot.mixer))
                }}>{delta<0?'上移一层':'下移一层'}</button>
            })}
            {menuNode.type==='group' && <>
              <button type="button" className="tl-menu-item" onClick={()=>{
                setMenu(null)
                useScene3d.getState().setGroupLevel(menuNode.id)
              }}>进入组</button>
              <button type="button" className="tl-menu-item" onClick={()=>{
                setMenu(null)
                editGraph(timelineId,'解组',g=>ungroup(g,menuNode.id))
              }}>解组</button>
            </>}
            <span className="tl-menu-sep" />
            <button type="button" className="tl-menu-item" onClick={()=>{
              setMenu(null)
              editGraph(timelineId,'删除节点片段',g=>removeNodes(g,[menuNode.id]))
              useScene3d.getState().select([],null)
            }}>{menuNode.type==='group'?'删除组和组内节点':'删除节点'}</button>
          </> : <>
          {EASES.map((item) => (
            <button key={item.id} type="button" className="tl-menu-item" onClick={() => applyEase(item.id)}>
              {pickedEase === item.id ? '✓ ' : ''}
              {item.label}
            </button>
          ))}
          <span className="tl-menu-sep" />
          <button
            type="button"
            className="tl-menu-item"
            onClick={() => {
              setMenu(null)
              editGraph(timelineId, '删除关键帧', (g) => deleteKeys(g, picked))
              setPicked([])
            }}
          >
            删除（Delete）
          </button>
          </>}
        </div>
      ) : null}
    </section>
  )
}
