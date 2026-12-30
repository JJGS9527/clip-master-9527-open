import { compoundChildOfClip, getTimeline, type Scene3d, type Scene3dNode } from '@kb/project-schema'
import { toolEditor as useEditor } from '../store'
import { commitGraph, createEmptyScene3d, scene3dLength } from './scene3dActions'
import {
  NODE_DEFS, TIMED_TYPES, addNode, attachToScene, boolValue, canConnect, clampParam, colorDefault,
  connect, createGroup, disconnect, inputPorts, keysOf, layerParamDefs, layersOf, nodeDef, nodeLabel,
  numberValue, outputPorts, removeNodes, renameNode, selectValue, setParam, shownNumber, storedNumber,
  timeSpanOf, ungroup, writeNumber, type ParamDef, type PortRef
} from './scene3dGraph'
import { duplicateSceneSpan, mixingSlots, sceneReorder, setSceneHidden, setSceneSpan } from './scene3dSpans'

type Raw = Record<string, unknown>
function parameters(graph: Scene3d,node: Scene3dNode) {
  const params = nodeDef(node.type)?.params ?? []
  return node.type === 'layers2d' ? [...params,...layersOf(graph,node.id).flatMap(l=>layerParamDefs(l.slot,true))] : params
}
function describe(def: ParamDef, n: Scene3dNode, frame: number, size: {width:number;height:number}) {
  const {key, label, kind, group} = def
  const item = { key, label, kind, group, visible:def.visible?.(n) ?? true }
  if (def.kind === 'number') {
    return { ...item, value:shownNumber(def,numberValue(def,n,size,frame)), min:def.min, max:def.max, unit:def.unit,
      step:def.step, animated:!def.noKeys, keys:keysOf(n,key).map(k=>({...k,value:shownNumber(def,k.value)})) }
  }
  if (def.kind === 'select') return {...item,value:selectValue(def,n),options:def.options}
  if (def.kind === 'bool') return {...item,value:boolValue(def,n)}
  if (def.kind === 'color') return {...item,value:n.params?.[key]??colorDefault(def,n)}
  return {...item,value:n.params?.[key]??('default' in def?def.default:'')}
}

function change(graph: Scene3d, node: Scene3dNode, key: string, value: unknown, frame: number, keyframe: boolean) {
  const def = parameters(graph,node).find(d=>d.key===key)
  if (!def) throw Error('节点没有该参数 '+key)
  if (keyframe && (def.kind !== 'number'||def.noKeys)) throw Error('此参数不能打关键帧')
  if (def.kind === 'number') {
    if (typeof value !== 'number'||!Number.isFinite(value)||(def.max!==undefined&&value>def.max)||(def.min!==undefined&&value<def.min))
      throw Error('数值超出参数范围 '+key)
    return writeNumber(graph,node.id,key,storedNumber(def,clampParam(def,value)),frame,keyframe)
  }
  if (def.kind === 'bool' && typeof value === 'boolean') return setParam(graph,node.id,key,value)
  if (def.kind === 'modelTexture' && typeof value === 'number' && Number.isInteger(value) && value>=0)
    return setParam(graph,node.id,key,value)
  if (typeof value !== 'string' || value.length>65536) throw Error('需要有效的文字或选项 '+key)
  if (def.kind === 'bool' || def.kind === 'modelTexture') throw Error('参数类型不符 '+key)
  if (def.kind === 'color' && !/^#[\da-f]{6}$/i.test(value)) throw Error('颜色使用 #rrggbb')
  if (def.kind === 'select' && !def.options.some(o=>o.value===value)) throw Error('未知选项 '+value)
  if (def.kind === 'file' && value && !value.startsWith('builtin:') && !/^(?:[a-z]:[\\/]|\/)/i.test(value))
    throw Error('图像或模型使用本地文件路径或内置模型 ID')
  return setParam(graph,node.id,key,value)
}

function integer(v: unknown, label: string) {
  if (typeof v !== 'number' || !Number.isInteger(v) || v<0) throw Error(label+'需要非负整数')
  return v
}
function port(v: unknown): PortRef {
  if (!Array.isArray(v)||v.length!==2||v.some(s=>typeof s!=='string'||!s)) throw Error('插口用 [节点 ID, 插口 ID]')
  return [v[0],v[1]]
}

export function editSceneElements(args: Raw) {
  const state = useEditor.getState()
  const project = state.project
  const timeline = getTimeline(project)
  const action = String(args.action)
  if (action==='catalog') return {ok:true,types:NODE_DEFS.filter(n=>!n.hidden).map(n=>({type:n.type,label:n.label,group:n.category}))}
  if (action==='create') return createEmptyScene3d(args.startFrame===undefined?undefined:integer(args.startFrame,'开始帧'))
  const candidates = timeline.clips.filter(c=>compoundChildOfClip(project,c)?.scene3d)
  const host = args.clipId ? candidates.find(c=>c.id===args.clipId) : candidates.find(c=>c.id===state.selectedClipId) ?? (candidates.length===1?candidates[0]:undefined)
  const child = host ? compoundChildOfClip(project,host) : !args.clipId && timeline.scene3d ? timeline : undefined
  if (!child?.scene3d) return {ok:false,message:'请指定当前时间线上的 3D合成片段 clipId',candidates:candidates.map(c=>c.id)}
  const length = scene3dLength(project,child.id)
  const graph = child.scene3d
  const head = {ok:true,clipId:host?.id,timelineId:child.id,length,fps:project.fps}
  const nodes = graph.nodes
  const read = (id: unknown) => {
    const item = nodes.find(n=>n.id===id)
    if (!item) throw Error('找不到节点 '+String(id))
    return item
  }
  const frame = integer(args.frame??0,'帧号')
  if (frame>=length) throw Error('帧号超出合成范围')
  if (action==='list') {
    const items = nodes.filter(n=>args.parent===undefined||(n.group??'')===args.parent).map(n=>({
      id:n.id, name:nodeLabel(n), type:n.type, parent:n.group, hidden:n.hidden??false,
      ...(TIMED_TYPES.has(n.type) ? timeSpanOf(n,length) : {}), ...((n.type==='input')?{trackId:n.params?.trackId}:{})
    }))
    return {...head,total:items.length,nodes:items}
  }
  const locked = host && timeline.tracks.find(t=>t.id===host.trackId)?.locked
  function commit(g: Scene3d, extras: Raw={}) {
    if (locked) throw Error('合成所在的轨道已锁定')
    const changed = commitGraph(child!.id,g,'编辑 3D 时间线元素')
    return {...head,changed,...extras}
  }
  if (action==='connect'||action==='disconnect') {
    const from=port(args.from),to=port(args.to)
    if (action==='disconnect') return commit(disconnect(graph,{from,to}))
    const valid=canConnect(graph,from,to)
    if (!valid.ok) throw Error(valid.reason)
    return commit(connect(graph,from,to))
  }
  if (action==='add') {
    const type=String(args.type), def=nodeDef(type)
    if(!def||def.hidden||def.unique)throw Error('请用 catalog 中的普通节点类型')
    const parent=args.parent?read(args.parent):undefined
    if(parent && parent.type!=='group')throw Error('parent 应是节点组')
    const added=addNode(graph,type,120+nodes.length%5*150,80+Math.floor(nodes.length/5)*75,
      {group:parent?.id,name:typeof args.name==='string'?args.name.slice(0,150):undefined})
    let next=added.graph
    if(args.attach===true){
      if(!def.outputs.some(p=>p.id==='scene'))throw Error('该类型需要通过 connect 指定输出位置')
      next=attachToScene(next,added.id)
    }
    return commit(next,{nodeId:added.id})
  }
  if (action==='group') {
    if (!Array.isArray(args.nodeIds)||!args.nodeIds.length)throw Error('请指定 nodeIds')
    const members=args.nodeIds.map(read)
    if (members.some(n=>n.group!==members[0].group||nodeDef(n.type)?.unique))throw Error('请指定同一层级的普通节点')
    const result=createGroup(graph,members.map(n=>n.id),members[0].group??null,typeof args.name==='string'?args.name:undefined)
    if(!result)throw Error('不能组合这些节点')
    return commit(result.graph,{nodeId:result.id})
  }
  const node = read(args.nodeId)
  if (action==='controls') return {
    ...head, nodeId:node.id, type:node.type, hidden:node.hidden??false,
    params:parameters(graph,node).map(p=>describe(p,node,frame,project)), inputs:inputPorts(graph,node),
    outputs:outputPorts(node,graph), links:graph.links.filter(l=>l.from[0]===node.id||l.to[0]===node.id),
    mixers:mixingSlots(graph,node.id)
  }
  if (action==='set'||action==='key') {
    const key=String(args.key)
    if (parameters(graph,node).some(p=>p.key===key&&p.kind==='track')&&!child.tracks.some(t=>t.id===args.value))
      throw Error('输入轨道不在这个合成里')
    return commit(change(graph,node,key,args.value,frame,action==='key'))
  }
  if (action==='span') {
    const start=integer(args.startFrame,'开始帧')
    const current=timeSpanOf(node,length)
    const end=args.endFrame===undefined?start+current.end-current.start:integer(args.endFrame,'结束帧')
    return commit(setSceneSpan(graph,node,start,end,length,args.moveKeys===true||args.endFrame===undefined))
  }
  if (action==='rename'&&typeof args.name==='string') return commit(renameNode(graph,node.id,args.name.slice(0,150)))
  if (nodeDef(node.type)?.unique) throw Error('输出节点不能复制、隐藏或删除')
  if (action==='hide'&&typeof args.hidden==='boolean') return commit(setSceneHidden(graph,node.id,args.hidden))
  if (action==='ungroup'&&node.type==='group') return commit(ungroup(graph,node.id))
  if (action==='order') return commit(sceneReorder(graph,node.id,integer(args.position,'层号'),args.mixer?String(args.mixer):undefined))
  if (action==='duplicate') {
    const copy=duplicateSceneSpan(graph,node)
    return commit(copy.graph,{nodeId:copy.id,connected:copy.connected,message:copy.connected?'副本已接入合并节点':'副本保留输入，输出可用 connect 接入'})
  }
  if (action==='delete')return commit(removeNodes(graph,[node.id]))
  throw Error('请检查 3D 时间线元素操作或参数')
}
