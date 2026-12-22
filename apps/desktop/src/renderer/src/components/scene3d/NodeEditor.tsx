import type { Scene3d, Scene3dLink, Scene3dNode } from '@kb/project-schema'
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent as ReactDragEvent,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent
} from 'react'
import { dropIntoScene3d, editGraph, isScene3dDrag } from '../../lib/scene3dActions'
import { dropModelFiles } from '../../lib/scene3dModel'
import {
  NODE_W,
  PORT_COLOR,
  PORT_LABEL,
  PORT_TYPES,
  ancestorsOf,
  canConnect,
  connect,
  copyNodes,
  createGroup,
  disconnect,
  exposePort,
  groupPortId,
  groupPorts,
  inputPorts,
  linkInto,
  moveNodes,
  nodeColor,
  nodeDef,
  nodeHeight,
  nodeLabel,
  outputPorts,
  parseGroupPort,
  pasteNodes,
  portOffsetY,
  portTypeOf,
  removeNodes,
  representativeAt,
  resolvePort,
  sameLink,
  ungroup,
  unexposePort,
  type GroupPortDef,
  type NodeClipboard,
  type PortDef,
  type PortType
} from '../../lib/scene3dGraph'
import { useFloatingMenu } from '../../lib/floatingMenu'
import { useEditor } from '../../store'
import { useScene3d, type NodeView } from '../../store/scene3dStore'
import { focusArea, typingInField, useScene3dCtx } from './context'

/** 节点区的剪贴板（只在这一次运行里有效，和时间线的片段剪贴板分开） */
let clipboard: NodeClipboard | null = null

/** 组里面左右两边的「组输入 / 组输出」（不是真的节点，只是组露出来的插口） */
const PSEUDO_IN = '@group-in'
const PSEUDO_OUT = '@group-out'
/** 组输入 / 组输出上那个「+」：往上拖一个插口就多露一个 */
const ADD_PORT = '@add'

type PortHit = { node: string; port: string; dir: 'in' | 'out'; type: PortType | 'any' }

type Drag =
  | { kind: 'pan'; x: number; y: number; view: NodeView }
  | { kind: 'move'; x: number; y: number; ids: Set<string>; dx: number; dy: number; moved: boolean }
  | { kind: 'box'; x0: number; y0: number; x1: number; y1: number; additive: boolean; base: string[] }
  | { kind: 'link'; from: PortHit; ox: number; oy: number; gx: number; gy: number; detached: Scene3dLink | null }

const MIN_ZOOM = 0.2
const MAX_ZOOM = 2.5
const PSEUDO_W = 150

type Rect = { x: number; y: number; w: number; h: number }

/** 这一层显示的一个方块：真的节点，或者组里面的组输入 / 组输出 */
type ViewNode = {
  id: string
  node: Scene3dNode | null
  pseudo: 'in' | 'out' | null
  x: number
  y: number
  w: number
  h: number
  ins: PortDef[]
  outs: PortDef[]
}

/** 这一层画的一条线：两头在这一层的哪个方块的哪个插口；real = 真的连线（能点中、能删） */
type ViewLink = { key: string; from: [string, string]; to: [string, string]; type: PortType; real: Scene3dLink | null }

function boundsOf(rects: Rect[]): Rect | null {
  if (!rects.length) return null
  const x0 = Math.min(...rects.map((r) => r.x))
  const y0 = Math.min(...rects.map((r) => r.y))
  const x1 = Math.max(...rects.map((r) => r.x + r.w))
  const y1 = Math.max(...rects.map((r) => r.y + r.h))
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

/** 让一组矩形落在节点区中间 */
function fitView(rect: Rect | null, width: number, height: number): NodeView {
  if (!rect) return { x: width / 2, y: height / 2, zoom: 1 }
  const zoom = Math.max(0.3, Math.min(1.2, Math.min((width - 120) / Math.max(1, rect.w), (height - 110) / Math.max(1, rect.h))))
  return { x: width / 2 - (rect.x + rect.w / 2) * zoom, y: height / 2 + 6 - (rect.y + rect.h / 2) * zoom, zoom }
}

function linkPath(x1: number, y1: number, x2: number, y2: number): string {
  const dx = Math.max(36, Math.abs(x2 - x1) * 0.5)
  return `M${x1} ${y1} C${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`
}

function portFromElement(el: Element | null): PortHit | null {
  const port = el?.closest('[data-port]') as HTMLElement | null
  if (!port) return null
  const { node, port: id, dir, type } = port.dataset
  if (!node || !id || (dir !== 'in' && dir !== 'out') || !type) return null
  return { node, port: id, dir, type: type as PortType | 'any' }
}

/** 这一层：显示哪些方块、画哪些线（组里面多出组输入 / 组输出） */
function levelView(graph: Scene3d, level: string | null): { nodes: ViewNode[]; links: ViewLink[]; groupNode: Scene3dNode | null } {
  const byId = new Map(graph.nodes.map((node) => [node.id, node]))
  const groupNode = level ? (byId.get(level) ?? null) : null
  const nodes: ViewNode[] = graph.nodes
    .filter((node) => (node.group ?? null) === level)
    .map((node) => ({
      id: node.id,
      node,
      pseudo: null,
      x: node.x ?? 0,
      y: node.y ?? 0,
      w: NODE_W,
      h: nodeHeight(graph, node),
      ins: inputPorts(graph, node),
      outs: outputPorts(node, graph)
    }))
  const links: ViewLink[] = []
  const endpoint = (nodeId: string, port: string): [string, string] | null => {
    const rep = representativeAt(graph, nodeId, level, byId)
    if (!rep) return null
    return rep === nodeId ? [nodeId, port] : [rep, groupPortId(nodeId, port)]
  }
  for (const link of graph.links) {
    const a = endpoint(link.from[0], link.from[1])
    const b = endpoint(link.to[0], link.to[1])
    if (!a || !b || a[0] === b[0]) continue
    const type = portTypeOf(graph, link.from[0], link.from[1], 'out')
    if (!type) continue
    links.push({ key: `${link.from.join('.')}>${link.to.join('.')}`, from: a, to: b, type, real: link })
  }
  if (groupNode) {
    const { ins, outs } = groupPorts(graph, groupNode)
    const bounds = boundsOf(nodes.map((item) => ({ x: item.x, y: item.y, w: item.w, h: item.h }))) ?? { x: 0, y: 0, w: NODE_W, h: 40 }
    const cy = bounds.y + bounds.h / 2
    const plus = (dir: 'in' | 'out'): PortDef => ({ id: ADD_PORT, label: dir === 'in' ? '拖一个输入口到这里：露到组外面' : '拖一个输出口到这里：露到组外面', type: 'scene' })
    const inOuts: PortDef[] = [...ins, plus('in')]
    const outIns: PortDef[] = [...outs, plus('out')]
    const hIn = Math.max(40, inOuts.length * 14 + 18)
    const hOut = Math.max(40, outIns.length * 14 + 18)
    nodes.push({ id: PSEUDO_IN, node: null, pseudo: 'in', x: bounds.x - PSEUDO_W - 90, y: cy - hIn / 2, w: PSEUDO_W, h: hIn, ins: [], outs: inOuts })
    nodes.push({ id: PSEUDO_OUT, node: null, pseudo: 'out', x: bounds.x + bounds.w + 90, y: cy - hOut / 2, w: PSEUDO_W, h: hOut, ins: outIns, outs: [] })
    for (const port of ins) {
      const b = endpoint(port.node, port.port)
      if (b) links.push({ key: `gi:${port.id}`, from: [PSEUDO_IN, port.id], to: b, type: port.type, real: null })
    }
    for (const port of outs) {
      const a = endpoint(port.node, port.port)
      if (a) links.push({ key: `go:${port.id}`, from: a, to: [PSEUDO_OUT, port.id], type: port.type, real: null })
    }
  }
  return { nodes, links, groupNode }
}

export function NodeEditor() {
  const ctx = useScene3dCtx()
  const { graph, timelineId } = ctx
  const selected = useScene3d((s) => s.selected)
  const active = useScene3d((s) => s.active)
  const keyframesOpen = useScene3d((s) => s.keyframesOpen)
  const rawLevel = useScene3d((s) => s.groupLevel)
  // 进着的组没了（撤销了打组、组被删）：回到最外层
  const level = rawLevel && graph.nodes.some((node) => node.id === rawLevel && node.type === 'group') ? rawLevel : null
  useEffect(() => {
    if (rawLevel && !level) useScene3d.getState().setGroupLevel(null)
  }, [rawLevel, level])
  const viewKey = level ? `${timelineId}#${level}` : timelineId
  const storedView = useScene3d((s) => s.views[viewKey])
  const hostRef = useRef<HTMLDivElement>(null)
  const [area, setArea] = useState({ w: 0, h: 0 })
  const [drag, setDrag] = useState<Drag | null>(null)
  const dragRef = useRef<Drag | null>(null)
  dragRef.current = drag
  const [selectedLink, setSelectedLink] = useState<Scene3dLink | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; nodeId: string | null; port?: GroupPortDef } | null>(null)
  const mouseRef = useRef({ x: 0, y: 0 })
  const selectedSet = useMemo(() => new Set(selected), [selected])
  const layer = useMemo(() => levelView(graph, level), [graph, level])
  const levelNodes = useMemo(() => layer.nodes.filter((item) => item.node).map((item) => item.node as Scene3dNode), [layer])

  const allRects = (): Rect[] => layer.nodes.map((item) => ({ x: item.x, y: item.y, w: item.w, h: item.h }))
  const view: NodeView = storedView ?? (level ? null : graph.view) ?? fitView(boundsOf(allRects()), area.w || 800, area.h || 300)
  const viewRef = useRef(view)
  viewRef.current = view
  const setView = (next: NodeView): void => useScene3d.getState().setView(viewKey, next)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const measure = (): void => {
      const rect = host.getBoundingClientRect()
      setArea((prev) => (prev.w === Math.round(rect.width) && prev.h === Math.round(rect.height) ? prev : { w: Math.round(rect.width), h: Math.round(rect.height) }))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(host)
    return () => observer.disconnect()
  }, [])

  // 第一次量到尺寸、又没有记着的视图：按这一层的节点摆好（之后平移缩放都记在 store 里）
  useEffect(() => {
    if (storedView || !area.w || !area.h) return
    setView((level ? null : graph.view) ?? fitView(boundsOf(allRects()), area.w, area.h))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [area.w, area.h, storedView, viewKey])

  const toGraph = (clientX: number, clientY: number): { x: number; y: number } => {
    const rect = hostRef.current?.getBoundingClientRect()
    const v = viewRef.current
    return { x: (clientX - (rect?.left ?? 0) - v.x) / v.zoom, y: (clientY - (rect?.top ?? 0) - v.y) / v.zoom }
  }

  const frame = (ids: ReadonlySet<string> | null): void => {
    const nodes = layer.nodes.filter((item) => !ids || ids.has(item.id))
    const rect = boundsOf((nodes.length ? nodes : layer.nodes).map((item) => ({ x: item.x, y: item.y, w: item.w, h: item.h })))
    if (area.w && area.h) setView(fitView(rect, area.w, area.h))
  }

  // 别处一下子加了节点（导入模型）：要看的那几个不在画面里就平移过去（缩放不动；整层放得下就整层摆好）
  const reveal = useScene3d((s) => s.reveal)
  const revealedRef = useRef(0)
  useEffect(() => {
    // 每次请求只处理一回（之后改节点图不再把视图拽回来）
    if (!reveal || reveal.nonce === revealedRef.current || !area.w || !area.h) return
    const want = layer.nodes.filter((item) => reveal.ids.includes(item.id))
    if (!want.length) return
    revealedRef.current = reveal.nonce
    const rect = boundsOf(want.map((item) => ({ x: item.x, y: item.y, w: item.w, h: item.h })))
    const all = boundsOf(allRects())
    if (!rect || !all) return
    const v = viewRef.current
    const margin = 24
    const inside =
      rect.x * v.zoom + v.x >= margin &&
      rect.y * v.zoom + v.y >= margin &&
      (rect.x + rect.w) * v.zoom + v.x <= area.w - margin &&
      (rect.y + rect.h) * v.zoom + v.y <= area.h - margin
    if (inside) return
    if (all.w * v.zoom <= area.w - margin * 2 && all.h * v.zoom <= area.h - margin * 2) {
      setView({ ...v, x: area.w / 2 - (all.x + all.w / 2) * v.zoom, y: area.h / 2 - (all.y + all.h / 2) * v.zoom })
    } else {
      setView({ ...v, x: area.w / 2 - (rect.x + rect.w / 2) * v.zoom, y: area.h / 2 - (rect.y + rect.h / 2) * v.zoom })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reveal?.nonce, layer, area.w, area.h])

  // 滚轮缩放（以鼠标为中心）。原生监听：React 的 wheel 是 passive，拦不住 Ctrl+滚轮的页面缩放
  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const onWheel = (event: WheelEvent): void => {
      event.preventDefault()
      const rect = host.getBoundingClientRect()
      const v = viewRef.current
      const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, v.zoom * Math.exp(-event.deltaY * 0.0015)))
      const sx = event.clientX - rect.left
      const sy = event.clientY - rect.top
      const gx = (sx - v.x) / v.zoom
      const gy = (sy - v.y) / v.zoom
      useScene3d.getState().setView(viewKey, { x: sx - gx * zoom, y: sy - gy * zoom, zoom })
    }
    host.addEventListener('wheel', onWheel, { passive: false })
    return () => host.removeEventListener('wheel', onWheel)
  }, [viewKey])

  const select = (ids: string[], activeId?: string | null): void => useScene3d.getState().select(ids, activeId)
  const status = (text: string): void => useEditor.getState().setStatus(text)

  // ── 进组 / 出组 ──
  const enterGroup = (groupId: string): void => {
    const group = graph.nodes.find((node) => node.id === groupId)
    if (group?.type !== 'group') return
    useScene3d.getState().setGroupLevel(groupId)
    status(`进到「${nodeLabel(group)}」里面：Tab / Esc 出来，视口里只能选组里的东西`)
  }
  const exitGroup = (): void => {
    if (!level) return
    const parent = graph.nodes.find((node) => node.id === level)?.group ?? null
    useScene3d.getState().setGroupLevel(parent, [level])
  }

  // ── 按下 ──
  const onHostDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
    focusArea(event.currentTarget)
    setMenu(null)
    const pan = event.button === 1 || (event.button === 0 && event.altKey)
    if (pan) {
      event.preventDefault()
      setDrag({ kind: 'pan', x: event.clientX, y: event.clientY, view: viewRef.current })
      return
    }
    if (event.button !== 0) return
    const rect = event.currentTarget.getBoundingClientRect()
    const additive = event.shiftKey || event.ctrlKey
    setSelectedLink(null)
    setDrag({
      kind: 'box',
      x0: event.clientX - rect.left,
      y0: event.clientY - rect.top,
      x1: event.clientX - rect.left,
      y1: event.clientY - rect.top,
      additive,
      base: additive ? selected : []
    })
  }

  const onNodeDown = (event: ReactPointerEvent<HTMLDivElement>, item: ViewNode): void => {
    if (event.button !== 0 || event.altKey) return
    event.stopPropagation()
    focusArea(hostRef.current as HTMLElement)
    setMenu(null)
    setSelectedLink(null)
    // 组输入 / 组输出不是节点：不能选、不能拖
    if (!item.node) return
    const node = item.node
    let ids = selected
    if (event.ctrlKey || event.shiftKey) {
      ids = selectedSet.has(node.id) ? selected.filter((id) => id !== node.id) : [...selected, node.id]
      select(ids, selectedSet.has(node.id) ? undefined : node.id)
    } else if (!selectedSet.has(node.id)) {
      ids = [node.id]
      select(ids, node.id)
    } else {
      select(selected, node.id)
    }
    if (!ids.includes(node.id)) return
    setDrag({ kind: 'move', x: event.clientX, y: event.clientY, ids: new Set(ids), dx: 0, dy: 0, moved: false })
  }

  const viewNodeById = useMemo(() => new Map(layer.nodes.map((item) => [item.id, item])), [layer])

  const onPortDown = (event: ReactPointerEvent<HTMLSpanElement>, item: ViewNode, port: PortDef, dir: 'in' | 'out'): void => {
    if (event.button !== 0) return
    event.stopPropagation()
    focusArea(hostRef.current as HTMLElement)
    const at = toGraph(event.clientX, event.clientY)
    const origin = portPoint(item.id, port.id, dir) ?? at
    if (item.pseudo) {
      // 组输入 / 组输出：只有「+」能往外拖（拖到组里的插口上 = 把那个插口露出去）
      if (port.id !== ADD_PORT) {
        status('这个插口已经露在组外面了；右键它可以取消露出')
        return
      }
      setDrag({ kind: 'link', from: { node: item.id, port: ADD_PORT, dir, type: 'any' }, ox: origin.x, oy: origin.y, gx: at.x, gy: at.y, detached: null })
      return
    }
    if (dir === 'in') {
      // 从接着线的输入口往外拖 = 把这条线拔下来（松手在别的插口上就是改接，落在空白处就是删掉）
      const existing = linkInto(graph, item.id, port.id)
      if (existing) {
        const type = portTypeOf(graph, existing.from[0], existing.from[1], 'out') ?? (port.type as PortType)
        const shown = layer.links.find((link) => link.real && sameLink(link.real, existing))
        const start = shown ? portPoint(shown.from[0], shown.from[1], 'out') : null
        setDrag({
          kind: 'link',
          from: { node: existing.from[0], port: existing.from[1], dir: 'out', type },
          ox: start?.x ?? origin.x - 60,
          oy: start?.y ?? origin.y,
          gx: at.x,
          gy: at.y,
          detached: existing
        })
        return
      }
    }
    setDrag({ kind: 'link', from: { node: item.id, port: port.id, dir, type: port.type }, ox: origin.x, oy: origin.y, gx: at.x, gy: at.y, detached: null })
  }

  // ── 拖动中 / 松手 ──
  useEffect(() => {
    if (!drag) return
    const onMove = (event: PointerEvent): void => {
      const d = dragRef.current
      if (!d) return
      const rect = hostRef.current?.getBoundingClientRect()
      if (rect) mouseRef.current = { x: event.clientX - rect.left, y: event.clientY - rect.top }
      if (d.kind === 'pan') {
        setView({ ...d.view, x: d.view.x + event.clientX - d.x, y: d.view.y + event.clientY - d.y })
      } else if (d.kind === 'move') {
        const zoom = viewRef.current.zoom
        const dx = (event.clientX - d.x) / zoom
        const dy = (event.clientY - d.y) / zoom
        setDrag({ ...d, dx, dy, moved: d.moved || Math.hypot(event.clientX - d.x, event.clientY - d.y) > 3 })
      } else if (d.kind === 'box') {
        setDrag({ ...d, x1: event.clientX - (rect?.left ?? 0), y1: event.clientY - (rect?.top ?? 0) })
      } else {
        const at = toGraph(event.clientX, event.clientY)
        setDrag({ ...d, gx: at.x, gy: at.y })
      }
    }
    const onUp = (event: PointerEvent): void => {
      const d = dragRef.current
      setDrag(null)
      if (!d) return
      if (d.kind === 'move') {
        if (d.moved) editGraph(timelineId, '移动节点', (g) => moveNodes(g, d.ids, d.dx, d.dy))
      } else if (d.kind === 'box') {
        finishBox(d)
      } else if (d.kind === 'link') {
        finishLink(d, event)
      }
    }
    const onKey = (event: globalThis.KeyboardEvent): void => {
      if (event.key === 'Escape') setDrag(null)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('keydown', onKey)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drag !== null])

  const finishBox = (d: Extract<Drag, { kind: 'box' }>): void => {
    const v = viewRef.current
    const x0 = (Math.min(d.x0, d.x1) - v.x) / v.zoom
    const x1 = (Math.max(d.x0, d.x1) - v.x) / v.zoom
    const y0 = (Math.min(d.y0, d.y1) - v.y) / v.zoom
    const y1 = (Math.max(d.y0, d.y1) - v.y) / v.zoom
    const tiny = Math.abs(d.x1 - d.x0) < 3 && Math.abs(d.y1 - d.y0) < 3
    if (tiny) {
      // 点在空白处：取消选择（按着 Shift / Ctrl 时保留）
      if (!d.additive) select([], null)
      return
    }
    const hit = layer.nodes
      .filter((item) => item.node && item.x < x1 && item.x + item.w > x0 && item.y < y1 && item.y + item.h > y0)
      .map((item) => item.id)
    select([...d.base, ...hit])
  }

  /** 组里面：把一个插口露到组外面（拖到组输入 / 组输出的「+」上） */
  const expose = (dir: 'in' | 'out', ref: [string, string]): void => {
    if (!level) return
    const [node, port] = resolvePort(graph, ref)
    const type = portTypeOf(graph, node, port, dir)
    if (!type) return
    editGraph(timelineId, '露出组的插口', (g) => exposePort(g, level, { dir, node, port }))
    status(`组外面多了一个${dir === 'in' ? '输入' : '输出'}口（${PORT_LABEL[type]}）`)
  }

  const finishLink = (d: Extract<Drag, { kind: 'link' }>, event: PointerEvent): void => {
    const target = portFromElement(document.elementFromPoint(event.clientX, event.clientY))
    // 「+」：从组里的插口拖到组输入 / 组输出上，或者从「+」拖到组里的插口上
    if (target && target.port === ADD_PORT && d.from.node !== PSEUDO_IN && d.from.node !== PSEUDO_OUT) {
      if (target.node === PSEUDO_OUT && d.from.dir === 'out' && !d.detached) expose('out', [d.from.node, d.from.port])
      else if (target.node === PSEUDO_IN && d.from.dir === 'in') expose('in', [d.from.node, d.from.port])
      else status('输入口拖到左边的「组输入」、输出口拖到右边的「组输出」上')
      return
    }
    if (d.from.port === ADD_PORT) {
      if (target && target.node !== PSEUDO_IN && target.node !== PSEUDO_OUT) {
        if (d.from.node === PSEUDO_IN && target.dir === 'in') expose('in', [target.node, target.port])
        else if (d.from.node === PSEUDO_OUT && target.dir === 'out') expose('out', [target.node, target.port])
        else status('组输入的「+」拖到组里节点的输入口上，组输出的「+」拖到输出口上')
      }
      return
    }
    if (target && (target.node === PSEUDO_IN || target.node === PSEUDO_OUT)) {
      status('要多露一个插口，拖到组输入 / 组输出最下面的「+」上')
      return
    }
    const base = d.detached ? disconnect(graph, d.detached) : graph
    if (target && target.dir !== d.from.dir) {
      const from: [string, string] = d.from.dir === 'out' ? [d.from.node, d.from.port] : [target.node, target.port]
      const to: [string, string] = d.from.dir === 'out' ? [target.node, target.port] : [d.from.node, d.from.port]
      const real = { from: resolvePort(base, from), to: resolvePort(base, to) }
      if (d.detached && sameLink(d.detached, real)) return
      const check = canConnect(base, from, to)
      if (!check.ok) {
        status(`连不上：${check.reason}`)
        return
      }
      editGraph(timelineId, d.detached ? '改接连线' : '连线', () => connect(base, from, to))
      return
    }
    if (target) return
    if (d.detached) {
      editGraph(timelineId, '断开连线', () => base)
      return
    }
    if (d.from.type === 'any') return
    // 落在空白处：弹出节点菜单，只列能接上的节点，选了就接上
    const at = toGraph(event.clientX, event.clientY)
    ctx.openAddMenu({
      clientX: event.clientX,
      clientY: event.clientY,
      from: 'nodes',
      at: d.from.dir === 'out' ? { x: at.x, y: at.y - 20 } : { x: at.x - NODE_W, y: at.y - 20 },
      port: { node: d.from.node, port: d.from.port, dir: d.from.dir, type: d.from.type }
    })
  }

  // ── 打组 / 解组 ──
  const groupSelection = (): void => {
    let created: string | null = null
    const ok = editGraph(timelineId, '打组', (g) => {
      const result = createGroup(g, selected, level)
      if (!result) return g
      created = result.id
      return result.graph
    })
    if (!ok || !created) {
      status('先在这一层选中几个节点再按 Ctrl+G（输出节点不能打组）')
      return
    }
    select([created], created)
    status('已打组：双击组（或按 Tab）进去改，Ctrl+Alt+G 解组')
  }
  const ungroupSelection = (): void => {
    const groups = selected.filter((id) => graph.nodes.find((node) => node.id === id)?.type === 'group')
    if (!groups.length) {
      status('选中一个节点组再按 Ctrl+Alt+G 解组')
      return
    }
    const children = graph.nodes.filter((node) => node.group && groups.includes(node.group)).map((node) => node.id)
    editGraph(timelineId, groups.length > 1 ? `解开 ${groups.length} 个组` : '解组', (g) => groups.reduce((acc, id) => ungroup(acc, id), g))
    select(children, children[0] ?? null)
  }

  // ── 删除 / 复制粘贴 ──
  const deleteSelection = (): void => {
    if (selectedLink) {
      editGraph(timelineId, '断开连线', (g) => disconnect(g, selectedLink))
      setSelectedLink(null)
      return
    }
    const ids = selected.filter((id) => !nodeDef(graph.nodes.find((node) => node.id === id)?.type ?? '')?.unique)
    if (selected.length && !ids.length) {
      status('输出节点不能删：时间线上的这个片段显示的就是接到它上面的画面')
      return
    }
    if (!ids.length) return
    editGraph(timelineId, ids.length > 1 ? `删除 ${ids.length} 个节点` : '删除节点', (g) => removeNodes(g, ids))
    select([], null)
  }

  const copySelection = (): boolean => {
    const copied = copyNodes(graph, selectedSet)
    if (!copied) return false
    clipboard = copied
    status(`已复制 ${copied.nodes.length} 个节点`)
    return true
  }

  const paste = (offset: { x: number; y: number } | null): void => {
    if (!clipboard) return
    const clip = clipboard
    const tops = clip.nodes.filter((node) => !node.group || !clip.nodes.some((other) => other.id === node.group))
    const bounds = boundsOf(tops.map((node) => ({ x: node.x ?? 0, y: node.y ?? 0, w: NODE_W, h: 40 })))
    const at = offset ?? toGraph((hostRef.current?.getBoundingClientRect().left ?? 0) + mouseRef.current.x, (hostRef.current?.getBoundingClientRect().top ?? 0) + mouseRef.current.y)
    const dx = offset ? offset.x : at.x - (bounds?.x ?? 0)
    const dy = offset ? offset.y : at.y - (bounds?.y ?? 0)
    let ids: string[] = []
    editGraph(timelineId, '粘贴节点', (g) => {
      const pasted = pasteNodes(g, clip, dx, dy, level)
      ids = pasted.ids
      return pasted.graph
    })
    if (ids.length) select(ids, ids[0])
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (typingInField(event)) return
    const key = event.key.toLowerCase()
    const ctrl = event.ctrlKey || event.metaKey
    if (event.key === 'Delete' || event.key === 'Backspace' || (key === 'x' && !ctrl && !event.shiftKey && !event.altKey)) deleteSelection()
    else if (ctrl && event.altKey && key === 'g') ungroupSelection()
    else if (ctrl && key === 'g') groupSelection()
    else if (event.key === 'Tab') {
      const target = active ? graph.nodes.find((node) => node.id === active) : undefined
      if (target?.type === 'group' && selectedSet.has(target.id) && !event.ctrlKey) enterGroup(target.id)
      else if (level) exitGroup()
      else return
    } else if (ctrl && key === 'c') {
      if (!copySelection()) return
    } else if (ctrl && key === 'v') paste(null)
    else if ((ctrl && key === 'd') || (event.shiftKey && key === 'd' && !ctrl)) {
      if (copySelection()) paste({ x: 40, y: 40 })
    } else if (ctrl && key === 'a') select(levelNodes.map((node) => node.id))
    else if (event.altKey && key === 'a') select([], null)
    else if (key === 'f' && !ctrl && !event.altKey) frame(selectedSet.size ? selectedSet : null)
    else if (event.key === 'Home') frame(null)
    else if (event.shiftKey && key === 'a' && !ctrl) {
      const rect = hostRef.current?.getBoundingClientRect()
      const clientX = (rect?.left ?? 0) + mouseRef.current.x
      const clientY = (rect?.top ?? 0) + mouseRef.current.y
      ctx.openAddMenu({ clientX, clientY, from: 'nodes', at: toGraph(clientX, clientY) })
    } else if (event.key === 'Escape') {
      if (menu || selectedLink) {
        setMenu(null)
        setSelectedLink(null)
      } else if (level) exitGroup()
      else return
    } else return
    event.preventDefault()
    event.stopPropagation()
  }

  // 从素材库拖进节点区：只加一个素材输入 / 文字节点（和视口不同，不自动摆平面），放进当前这一层
  const onDrop = (event: ReactDragEvent<HTMLDivElement>): void => {
    if (!isScene3dDrag(event.dataTransfer)) return
    event.preventDefault()
    const at = toGraph(event.clientX, event.clientY)
    // 从资源管理器拖进来的模型文件（glb / gltf / blend / fbx / obj）：导入成模型节点 / 节点组
    if (dropModelFiles(timelineId, event.dataTransfer, { x: at.x - NODE_W / 2, y: at.y - 20 })) return
    const result = dropIntoScene3d(timelineId, event.dataTransfer, { kind: 'input', x: at.x - NODE_W / 2, y: at.y - 20, group: level })
    if (result && !result.ok) status(result.message)
  }

  // ── 画 ──
  const moving = drag?.kind === 'move' && drag.moved ? drag : null
  const posOf = (item: ViewNode): { x: number; y: number } =>
    moving && moving.ids.has(item.id) ? { x: item.x + moving.dx, y: item.y + moving.dy } : { x: item.x, y: item.y }
  function portPoint(nodeId: string, port: string, dir: 'in' | 'out'): { x: number; y: number } | null {
    const item = viewNodeById.get(nodeId)
    if (!item) return null
    const ports = dir === 'in' ? item.ins : item.outs
    const index = ports.findIndex((entry) => entry.id === port)
    if (index < 0) return null
    const p = posOf(item)
    return { x: dir === 'in' ? p.x : p.x + item.w, y: p.y + portOffsetY(index, ports.length, item.h) }
  }
  const detached = drag?.kind === 'link' ? drag.detached : null
  const links = layer.links.filter((link) => !(detached && link.real && sameLink(link.real, detached)))
  const preview =
    drag?.kind === 'link'
      ? drag.from.dir === 'out'
        ? linkPath(drag.ox, drag.oy, drag.gx, drag.gy)
        : linkPath(drag.gx, drag.gy, drag.ox, drag.oy)
      : null
  const previewType: PortType = drag?.kind === 'link' && drag.from.type !== 'any' ? drag.from.type : 'image'
  const box = drag?.kind === 'box' && (Math.abs(drag.x1 - drag.x0) > 2 || Math.abs(drag.y1 - drag.y0) > 2) ? drag : null
  const contextMenu = useFloatingMenu<HTMLDivElement>(menu ? { x: menu.x, y: menu.y, key: `${menu.nodeId ?? ''}${menu.port?.id ?? ''}` } : null)
  const menuNode = menu?.nodeId ? graph.nodes.find((node) => node.id === menu.nodeId) : undefined
  const trail = level ? [...ancestorsOf(graph, level).reverse(), level] : []
  const portColor = (type: string): string => PORT_COLOR[type as PortType] ?? '#9aa0a8'

  return (
    <div
      ref={hostRef}
      className={`s3d-nodes${drag?.kind === 'pan' ? ' panning' : ''}${level ? ' in-group' : ''}`}
      tabIndex={-1}
      onPointerEnter={(event) => focusArea(event.currentTarget)}
      onPointerMove={(event) => {
        const rect = event.currentTarget.getBoundingClientRect()
        mouseRef.current = { x: event.clientX - rect.left, y: event.clientY - rect.top }
        // 焦点丢到 body 上了（弹出的菜单关掉、对话框关掉）：鼠标在这里一动就接回来，按键照样归鼠标下面这一块
        if (document.activeElement === document.body) focusArea(event.currentTarget)
      }}
      onPointerDown={onHostDown}
      onKeyDown={onKeyDown}
      onContextMenu={(event) => {
        event.preventDefault()
        const portEl = (event.target as HTMLElement).closest('[data-port]') as HTMLElement | null
        if (portEl && level && (portEl.dataset.node === PSEUDO_IN || portEl.dataset.node === PSEUDO_OUT) && portEl.dataset.port !== ADD_PORT) {
          const id = portEl.dataset.port ?? ''
          const group = graph.nodes.find((node) => node.id === level)
          const ports = group ? groupPorts(graph, group) : null
          const port = [...(ports?.ins ?? []), ...(ports?.outs ?? [])].find((item) => item.id === id)
          if (port) setMenu({ x: event.clientX, y: event.clientY, nodeId: null, port })
          return
        }
        const target = (event.target as HTMLElement).closest('[data-node-id]') as HTMLElement | null
        const nodeId = target?.dataset.nodeId ?? null
        if (nodeId && nodeId !== PSEUDO_IN && nodeId !== PSEUDO_OUT) {
          if (!selectedSet.has(nodeId)) select([nodeId], nodeId)
          setMenu({ x: event.clientX, y: event.clientY, nodeId })
        } else if (!nodeId) {
          // 空白处右键 = 在这里加节点
          ctx.openAddMenu({ clientX: event.clientX, clientY: event.clientY, from: 'nodes', at: toGraph(event.clientX, event.clientY) })
        }
      }}
      onDragOver={(event) => {
        if (!isScene3dDrag(event.dataTransfer)) return
        event.preventDefault()
        event.dataTransfer.dropEffect = 'copy'
      }}
      onDrop={onDrop}
    >
      <div
        className="s3d-nodes-dots"
        style={{
          backgroundSize: `${16 * view.zoom}px ${16 * view.zoom}px`,
          backgroundPosition: `${view.x}px ${view.y}px`
        }}
      />
      <div className="s3d-nodes-layer" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})` }}>
        <svg className="s3d-links" width="1" height="1">
          {links.map((link) => {
            const a = portPoint(link.from[0], link.from[1], 'out')
            const b = portPoint(link.to[0], link.to[1], 'in')
            if (!a || !b) return null
            const d = linkPath(a.x, a.y, b.x, b.y)
            const on = Boolean(selectedLink && link.real && sameLink(selectedLink, link.real))
            return (
              <g key={link.key}>
                {link.real ? (
                  <path
                    d={d}
                    className="s3d-link-hit"
                    onPointerDown={(event) => {
                      if (event.button !== 0 || !link.real) return
                      event.stopPropagation()
                      focusArea(hostRef.current as HTMLElement)
                      setSelectedLink(link.real)
                      select([], null)
                    }}
                  />
                ) : null}
                <path d={d} className={`s3d-link${on ? ' on' : ''}${link.real ? '' : ' s3d-link-port'}`} stroke={PORT_COLOR[link.type]} />
              </g>
            )
          })}
          {preview ? <path d={preview} className="s3d-link s3d-link-preview" stroke={PORT_COLOR[previewType]} /> : null}
        </svg>
        {layer.nodes.map((item) => {
          const p = posOf(item)
          const node = item.node
          const def = node ? nodeDef(node.type) : undefined
          const isSel = Boolean(node && selectedSet.has(node.id))
          const isGroup = node?.type === 'group'
          const kids = isGroup && node ? graph.nodes.filter((other) => other.group === node.id).length : 0
          const title = item.pseudo
            ? item.pseudo === 'in'
              ? '组输入：组外面接进来的线从这里进组'
              : '组输出：组里面的东西从这里接到组外面'
            : def
              ? isGroup
                ? `${nodeLabel(node as Scene3dNode)}：${kids} 个节点（双击进去改，Tab 进 / 出）`
                : `${def.label}：${def.desc}`
              : `不认识的节点「${node?.type}」（原样保留）`
          return (
            <div
              key={item.id}
              data-node-id={item.id}
              className={`s3d-node${isSel ? ' sel' : ''}${node && active === node.id ? ' act' : ''}${node && !def ? ' unknown' : ''}${isGroup ? ' group' : ''}${item.pseudo ? ' pseudo' : ''}`}
              style={{ left: p.x, top: p.y, width: item.w, height: item.h }}
              title={title}
              onPointerDown={(event) => onNodeDown(event, item)}
              onDoubleClick={(event) => {
                if (!isGroup || !node) return
                event.stopPropagation()
                enterGroup(node.id)
              }}
            >
              <div className="s3d-node-strip" style={{ background: node ? nodeColor(node) : '#4a5058' }} />
              <div className="s3d-node-name">
                {item.pseudo ? (item.pseudo === 'in' ? '组输入' : '组输出') : isGroup ? `▣ ${nodeLabel(node as Scene3dNode)}` : nodeLabel(node as Scene3dNode)}
              </div>
              {item.pseudo
                ? (item.pseudo === 'in' ? item.outs : item.ins).map((port, index, list) => (
                  <span
                    key={`lbl:${port.id}`}
                    className={`s3d-pseudo-label ${item.pseudo}`}
                    style={{ top: portOffsetY(index, list.length, item.h) - 7 }}
                  >
                    {port.id === ADD_PORT ? '+ 拖插口到这里' : port.label}
                  </span>
                ))
                : null}
              {item.ins.map((port, index) => (
                <span
                  key={`in:${port.id}`}
                  className={`s3d-port in${port.id === ADD_PORT ? ' add' : ''}`}
                  data-port={port.id}
                  data-node={item.id}
                  data-dir="in"
                  data-type={port.id === ADD_PORT ? 'any' : port.type}
                  style={{ top: portOffsetY(index, item.ins.length, item.h), background: port.id === ADD_PORT ? undefined : portColor(port.type) }}
                  title={port.id === ADD_PORT ? port.label : `${port.label}（${PORT_LABEL[port.type]}）`}
                  onPointerDown={(event) => onPortDown(event, item, port, 'in')}
                />
              ))}
              {item.outs.map((port, index) => (
                <span
                  key={`out:${port.id}`}
                  className={`s3d-port out${port.id === ADD_PORT ? ' add' : ''}`}
                  data-port={port.id}
                  data-node={item.id}
                  data-dir="out"
                  data-type={port.id === ADD_PORT ? 'any' : port.type}
                  style={{ top: portOffsetY(index, item.outs.length, item.h), background: port.id === ADD_PORT ? undefined : portColor(port.type) }}
                  title={port.id === ADD_PORT ? port.label : `${port.label}（${PORT_LABEL[port.type]}）`}
                  onPointerDown={(event) => onPortDown(event, item, port, 'out')}
                />
              ))}
            </div>
          )
        })}
      </div>
      {box ? (
        <div
          className="s3d-box"
          style={{
            left: Math.min(box.x0, box.x1),
            top: Math.min(box.y0, box.y1),
            width: Math.abs(box.x1 - box.x0),
            height: Math.abs(box.y1 - box.y0)
          }}
        />
      ) : null}
      <div className="s3d-nodes-head" onPointerDown={(event) => event.stopPropagation()}>
        <span className="s3d-nodes-icon" />
        <b>节点</b>
        {level ? (
          <span className="s3d-crumbs">
            <button type="button" onClick={() => useScene3d.getState().setGroupLevel(null)} title="回到最外层">
              最外层
            </button>
            {trail.map((id) => {
              const node = graph.nodes.find((item) => item.id === id)
              return (
                <span key={id}>
                  <i>›</i>
                  <button type="button" className={id === level ? 'on' : ''} onClick={() => useScene3d.getState().setGroupLevel(id)}>
                    {node ? nodeLabel(node) : id}
                  </button>
                </span>
              )
            })}
            <button type="button" className="s3d-crumb-exit" onClick={exitGroup} title="出组（Tab / Esc）">
              出组
            </button>
          </span>
        ) : (
          PORT_TYPES.map((type) => (
            <span key={type} className="s3d-legend">
              <i style={{ background: PORT_COLOR[type] }} />
              {PORT_LABEL[type]}
            </span>
          ))
        )}
      </div>
      <button
        type="button"
        className={`s3d-fab s3d-fab-keys${keyframesOpen ? ' on' : ''}`}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={() => useScene3d.getState().setKeyframesOpen(!keyframesOpen)}
        title="关键帧时间线（片段条、关键帧）"
      >
        <i className="s3d-diamonds" />
        时间线
      </button>
      <button
        type="button"
        className="s3d-fab s3d-fab-add"
        title="添加节点（节点区里也可以按 Shift+A）"
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          const rect = event.currentTarget.getBoundingClientRect()
          const center = toGraph(
            (hostRef.current?.getBoundingClientRect().left ?? 0) + area.w / 2,
            (hostRef.current?.getBoundingClientRect().top ?? 0) + area.h / 2
          )
          ctx.openAddMenu({ clientX: rect.left, clientY: rect.top - 6, from: 'button', at: { x: center.x - NODE_W / 2, y: center.y - 20 } })
        }}
      >
        +
      </button>
      <MiniMap
        nodes={layer.nodes}
        view={view}
        width={area.w}
        height={area.h}
        onCenter={(x, y) => setView({ ...view, x: area.w / 2 - x * view.zoom, y: area.h / 2 - y * view.zoom })}
      />
      {menu ? (
        <div ref={contextMenu.ref} className="tl-menu" style={contextMenu.style} onPointerDown={(event) => event.stopPropagation()}>
          {menu.port ? (
            <button
              type="button"
              className="tl-menu-item"
              onClick={() => {
                const port = menu.port as GroupPortDef
                setMenu(null)
                if (level) editGraph(timelineId, '取消露出组的插口', (g) => unexposePort(g, level, port.dir, port.node, port.port))
              }}
            >
              取消露出（组外面接着的线一起断开）
            </button>
          ) : (
            <>
              {menuNode?.type === 'group' ? (
                <>
                  <button
                    type="button"
                    className="tl-menu-item"
                    onClick={() => {
                      setMenu(null)
                      enterGroup(menuNode.id)
                    }}
                  >
                    进入组（Tab / 双击）
                  </button>
                  <button
                    type="button"
                    className="tl-menu-item"
                    onClick={() => {
                      setMenu(null)
                      ungroupSelection()
                    }}
                  >
                    解组（Ctrl+Alt+G）
                  </button>
                  <span className="tl-menu-sep" />
                </>
              ) : null}
              <button
                type="button"
                className="tl-menu-item"
                disabled={!selected.length}
                onClick={() => {
                  setMenu(null)
                  groupSelection()
                }}
              >
                打组（Ctrl+G）
              </button>
              <button
                type="button"
                className="tl-menu-item"
                onClick={() => {
                  setMenu(null)
                  if (copySelection()) paste({ x: 40, y: 40 })
                }}
              >
                复制一份（Shift+D）
              </button>
              {menuNode ? (
                <button
                  type="button"
                  className="tl-menu-item"
                  disabled={!graph.links.some((link) => link.from[0] === menuNode.id || link.to[0] === menuNode.id)}
                  onClick={() => {
                    setMenu(null)
                    editGraph(timelineId, '断开连线', (g) => ({ ...g, links: g.links.filter((link) => link.from[0] !== menuNode.id && link.to[0] !== menuNode.id) }))
                  }}
                >
                  断开它的所有连线
                </button>
              ) : null}
              <span className="tl-menu-sep" />
              <button
                type="button"
                className="tl-menu-item"
                onClick={() => {
                  setMenu(null)
                  deleteSelection()
                }}
              >
                {menuNode?.type === 'group' ? '删除（连组里的节点一起）' : '删除（Delete）'}
              </button>
            </>
          )}
        </div>
      ) : null}
    </div>
  )
}

const MAP_W = 160
const MAP_H = 96
const MAP_PAD = 6

/** 右下角迷你导航：这一层的节点 + 当前看的范围；点击或拖动就跳过去 */
function MiniMap({
  nodes,
  view,
  width,
  height,
  onCenter
}: {
  nodes: ViewNode[]
  view: NodeView
  width: number
  height: number
  onCenter: (x: number, y: number) => void
}) {
  const frozen = useRef<{ scale: number; ox: number; oy: number } | null>(null)
  const rects = nodes.map((item) => ({ x: item.x, y: item.y, w: item.w, h: item.h }))
  const viewRect: Rect = { x: -view.x / view.zoom, y: -view.y / view.zoom, w: width / view.zoom, h: height / view.zoom }
  const all = boundsOf([...rects, viewRect]) ?? viewRect
  const live = (() => {
    const scale = Math.min((MAP_W - MAP_PAD * 2) / Math.max(1, all.w), (MAP_H - MAP_PAD * 2) / Math.max(1, all.h))
    return {
      scale,
      ox: MAP_PAD + (MAP_W - MAP_PAD * 2 - all.w * scale) / 2 - all.x * scale,
      oy: MAP_PAD + (MAP_H - MAP_PAD * 2 - all.h * scale) / 2 - all.y * scale
    }
  })()
  // 拖着迷你导航的时候比例不跟着变，不然视图框一动整张图就缩放，拖不准
  const t = frozen.current ?? live
  const centerRef = useRef(onCenter)
  centerRef.current = onCenter
  if (!width || !height) return null
  return (
    <div
      className="s3d-minimap"
      title="迷你导航：点击或拖动跳到那里"
      onPointerDown={(event) => {
        if (event.button !== 0) return
        event.stopPropagation()
        event.preventDefault()
        const box = event.currentTarget.getBoundingClientRect()
        const fixed = live
        frozen.current = fixed
        const jump = (clientX: number, clientY: number): void =>
          centerRef.current((clientX - box.left - fixed.ox) / fixed.scale, (clientY - box.top - fixed.oy) / fixed.scale)
        jump(event.clientX, event.clientY)
        // 拖动在 window 上跟：拖出小地图也不断
        const move = (e: PointerEvent): void => jump(e.clientX, e.clientY)
        const up = (): void => {
          frozen.current = null
          window.removeEventListener('pointermove', move)
          window.removeEventListener('pointerup', up)
        }
        window.addEventListener('pointermove', move)
        window.addEventListener('pointerup', up)
      }}
    >
      <svg width={MAP_W} height={MAP_H}>
        {nodes.map((item, index) => {
          const r = rects[index] as Rect
          return (
            <rect
              key={item.id}
              x={r.x * t.scale + t.ox}
              y={r.y * t.scale + t.oy}
              width={Math.max(2, r.w * t.scale)}
              height={Math.max(2, r.h * t.scale)}
              fill={item.node ? nodeColor(item.node) : '#4a5058'}
              opacity={0.75}
            />
          )
        })}
        <rect
          className="s3d-minimap-view"
          x={viewRect.x * t.scale + t.ox}
          y={viewRect.y * t.scale + t.oy}
          width={viewRect.w * t.scale}
          height={viewRect.h * t.scale}
        />
      </svg>
    </div>
  )
}

/** 一个节点在这一层上显示的样子用到的插口（给别处判断「从插口拖出来的」是哪个真插口） */
export function realPortOf(graph: Scene3d, nodeId: string, port: string): [string, string] {
  return parseGroupPort(port) ? resolvePort(graph, [nodeId, port]) : [nodeId, port]
}
