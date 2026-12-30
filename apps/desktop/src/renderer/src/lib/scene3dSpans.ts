import type { Scene3d, Scene3dNode } from '@kb/project-schema'
import {
  TIMED_TYPES, nodeDef, animatedKeys, copyNodes, descendantsOf, keysOf, layersOf, moveKeys, moveLayer, pasteNodes,
  setTimeSpan, timeSpanOf, withNode, layerParamDefs, type KeyRef
} from './scene3dGraph'

export function setSceneHidden(graph: Scene3d, id: string, hidden: boolean) {
  return withNode(graph, id, node => Boolean(node.hidden) === hidden ? node : { ...node, hidden: hidden || undefined })
}

// Moving a group must carry animations and explicitly limited spans in its
// descendants. Full-length children still fill the group after a move.
export function setSceneSpan(graph: Scene3d, node: Scene3dNode, start: number, end: number, length: number, move: boolean) {
  if (!TIMED_TYPES.has(node.type)) throw Error('此节点的时间由输入素材决定')
  const prior = timeSpanOf(node, length)
  if (![start, end].every(Number.isInteger) || start < 0 || end > length || end <= start) throw Error('节点区间超出合成范围')
  const offset = move ? start - prior.start : 0
  let next = graph
  if (offset) {
    const members = node.type === 'group' ? descendantsOf(graph, node.id) : new Set<string>()
    members.add(node.id)
    const refs: KeyRef[] = []
    for (const child of graph.nodes) {
      if (!members.has(child.id)) continue
      for (const param of animatedKeys(child)) {
        for (const key of keysOf(child, param)) refs.push({ node: child.id, param, frame: key.frame })
      }
      if (child.id === node.id || !TIMED_TYPES.has(child.type)) continue
      const span = timeSpanOf(child, length)
      if (!span.start && span.end === length) continue
      const shift = Math.max(-span.start, Math.min(length - span.end, offset))
      if (shift) next = setTimeSpan(next, child.id, span.start + shift, span.end + shift, length)
    }
    if (refs.length) next = moveKeys(next, refs, offset, length - 1).graph
  }
  return setTimeSpan(next, node.id, start, end, length)
}

export function mixingSlots(graph: Scene3d, id: string) {
  return graph.links.filter(link => link.from[0] === id && /^in\d+$/.test(link.to[1]) &&
    graph.nodes.some(n => n.id === link.to[0] && nodeDef(n.type)?.multiInput))
    .map(link => {
      const entries = layersOf(graph, link.to[0])
      return { mixer: link.to[0], at: entries.findIndex(item => item.link === link), count: entries.length }
    })
}

export function sceneReorder(graph: Scene3d, id: string, position: number, mixer?: string) {
  const slots = mixingSlots(graph, id).filter(item => !mixer || item.mixer === mixer)
  if (slots.length !== 1 || slots[0].at < 0) throw Error('请选择这个元素连接的合并节点')
  const slot = slots[0]
  if (!Number.isInteger(position) || position < 0 || position >= slot.count) throw Error('目标层号超出范围')
  return moveLayer(graph, slot.mixer, slot.at, position)
}

/** Like copy/paste in the node panel, but keep incoming media / material
 * connections and add outputs on parallel mixer inputs. A single-input
 * connection must never be replaced implicitly by a copy. */
export function duplicateSceneSpan(graph: Scene3d, node: Scene3dNode) {
  const fragment = copyNodes(graph, new Set([node.id]))
  if (!fragment) throw Error('该节点不能复制')
  const pasted = pasteNodes(graph, fragment, 30, 80, node.group ?? null)
  let next = pasted.graph
  const id = pasted.ids[0]
  const remap = new Map(fragment.nodes.map((n,i) => [n.id, next.nodes[graph.nodes.length + i].id]))
  let connected = 0
  for (const wire of graph.links) {
    const from = remap.get(wire.from[0]), to = remap.get(wire.to[0])
    if (to && !from) {
      next = { ...next, links: [...next.links, { from: wire.from, to: [to, wire.to[1]] }] }
      continue
    }
    if (!from || to || !/^in\d+$/.test(wire.to[1])) continue
    const mixer = next.nodes.find(n => n.id === wire.to[0])
    if (!mixer || !nodeDef(mixer.type)?.multiInput) continue
    const slots = layersOf(next, mixer.id)
    const at = slots.findIndex(entry => entry.link.from[0] === wire.from[0] && entry.link.from[1] === wire.from[1])
    if (at < 0) continue
    const slot = (slots.at(-1)?.slot ?? 0) + 1
    next = { ...next, links: [...next.links, { from: [from,wire.from[1]], to: [mixer.id,'in'+slot] }] }
    if (mixer.type === 'layers2d') {
      const original = layerParamDefs(slots[at].slot)
      const params = { ...mixer.params }
      layerParamDefs(slot).forEach((p,i) => {
        const value = mixer.params?.[original[i].key]
        if (value !== undefined) params[p.key] = value
      })
      next = withNode(next, mixer.id, n => ({ ...n, params }))
    }
    next = moveLayer(next, mixer.id, slots.length, at)
    connected++
  }
  return { graph:next, id, connected }
}
