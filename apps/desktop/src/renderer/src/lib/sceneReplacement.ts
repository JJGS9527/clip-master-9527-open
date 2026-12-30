import { type Asset,type Project } from '@kb/project-schema'
import { registerGsDesigns } from '@kb/preview-engine'
import { useEditor } from '../store'
import { markHistory } from './history'
import { readNativeSpec } from './inspectElements'

type Spec=NonNullable<Asset['nativeScene']>

export function sceneGroups(project:Project,id:string){
  const origin=new Set(project.assets.filter(a=>a.mgScene?.id===id).map(a=>a.id))
  const matching=new Map<string,Spec>()
  for(const a of project.assets){
    const spec=a.nativeScene
    if(!spec)continue
    const source=spec.sourceAssetId??spec.inputs[0]?.id
    if(source&&origin.has(source))matching.set(a.id,spec)
  }
  const groups=new Map<string,{assetId:string,timelineId:string,clipIds:string[],locked:boolean}>()
  for(const tl of project.timelines){
    const locked=new Set(tl.tracks.filter(t=>t.locked).map(t=>t.id))
    for(const c of tl.clips){
      const key=c.element?.node?.group
      if(!key||!matching.has(c.assetId))continue
      const group=groups.get(key)??{assetId:c.assetId,timelineId:tl.id,clipIds:[],locked:false}
      group.clipIds.push(c.id)
      group.locked ||= locked.has(c.trackId)
      groups.set(key,group)
    }
  }
  return [...groups.values()]
}

/** Refresh the backing scene as one undoable edit. Never replace or renumber
 * timeline objects: their trims, keyframes, duplicates and deletions are user data. */
export async function prepareSceneReplacement(id:string,asset:Asset){
  const project=useEditor.getState().project
  const groups=sceneGroups(project,id)
  if(!groups.length)return
  if(groups.some(g=>g.locked))throw Error('展开的场景包含锁定轨道')
  const ids=new Set(groups.map(g=>g.assetId))
  const sources=project.assets.filter(a=>ids.has(a.id))
  if(sources.some(a=>a.durationFrames!==asset.durationFrames))throw Error('场景时长已改变，无法保留原剪点')
  const incoming=await readNativeSpec(project,asset)
  if(!incoming)throw Error('新版场景不再提供对应对象')
  const next={...incoming,sourceAssetId:asset.id}
  const byKey=new Map(next.nodes.map(n=>[n.key,n]))
  for(const source of sources){
    const old=source.nativeScene!
    if(old.nodes.length!==next.nodes.length||old.nodes.some(n=>byKey.get(n.key)?.kind!==n.kind))
      throw Error('场景对象的类型或层级已经改变')
  }
  if(project!==useEditor.getState().project)throw Error('核对对象期间工程已改变')
  const updated=new Map(sources.map(a=>[a.id,{...a,name:asset.name,nativeScene:next}]))
  const original=new Map(sources.map(a=>[a.id,new Map(a.nativeScene!.nodes.map(n=>[n.key,n]))]))
  const refreshed:Project={...project,assets:project.assets.map(a=>updated.get(a.id)??a),
    timelines:project.timelines.map(tl=>({...tl,clips:tl.clips.map(c=>{
      const e=c.element,n=e?.node
      if(!n||!updated.has(c.assetId))return c
      const item=byKey.get(n.key)
      if(!item)return c // Batch labels and their expanded child order are retained.
      const old=original.get(c.assetId)?.get(n.key)
      return {...c,element:{...e,label:e.label===old?.name?item.name:e.label,
        node:{...n,text:item.kind==='title'?item.name:item.text,color:item.color}}}
    })}))}
  return ()=>{
    markHistory('更新 MG 场景对象')
    registerGsDesigns(refreshed)
    useEditor.setState({project:refreshed})
    return groups.map(g=>({时间线:g.timelineId,保留对象:g.clipIds.length}))
  }
}
