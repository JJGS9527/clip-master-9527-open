import { packGeneratedLayers } from './elementLanes'
import { getTimeline, clipEndFrame, type Project, type Timeline, type Asset } from '@kb/project-schema'
import { MATCH_CUT_ID, type ObjectDescriptor, motionAssetById, objectControls, objectValues, registerGsDesigns } from '@kb/preview-engine'
import { revealTimeline } from '../layout/flexLayout'
import { toolEditor as useEditor,playheadOf } from '../store'
import { markHistory } from './history'
import { shotFields } from './elementPlans'
import { ballLayerSpecs,legacyBallTitle } from './ballLayers'
import { separateTransitions } from './transitionStrips'
import { readNativeSpec } from './inspectElements'
import { expandTimeline, objectMembers, type Expansion } from './elementExpansion'
export { expandTimeline }

function commitExpansion(project:Project, changes:Expansion[]) {
  if (!changes.length) return
  registerGsDesigns(project)
  markHistory('展开时间线元素')
  useEditor.setState({project,status:'已展开 '+changes.length+' 段，共 '+changes.reduce((n,c)=>n+c.elements.length,0)+' 个片段'})
}

async function specsFor(project:Project,tl:Timeline,ids:Set<string>,skipped:string[]){
  const specs=new Map<string,NonNullable<Asset['nativeScene']>>()
  const prepared = new Map<string,ObjectDescriptor[]>()
  for (const clip of tl.clips) {
    if (!ids.has(clip.id) || clip.effect?.id!=='fx-split-grow' || clip.element?.node) continue
    try {
      const {growElements} = await import('./growTools')
      const elements = await growElements(clip, project.fps)
      if (elements) prepared.set(clip.id,elements)
    } catch (e) {
      prepared.set(clip.id,[])
      skipped.push(String(e).slice(0,180))
    }
  }
  const wanted=new Set(tl.clips.filter(c=>ids.has(c.id)&&c.hasVideo).map(c=>c.assetId))
  for(const asset of project.assets){
    if(!wanted.has(asset.id))continue
    try{
      if(asset.ballRig){
        const {blenderSpec}=await import('./ballBlender')
        specs.set(asset.id,await blenderSpec(asset))
        continue
      }
      if(legacyBallTitle(asset)){
        const matching=tl.clips.filter(c=>ids.has(c.id)&&c.assetId===asset.id&&c.hasVideo)
        for(const [id,spec] of await ballLayerSpecs(project,asset,matching))specs.set(id,spec)
        continue
      }
      if(!asset.mgScene)continue
      const spec=await readNativeSpec(project,asset)
      if(spec)specs.set(asset.id,spec)
    }catch(e){skipped.push(asset.name+' '+String(e).slice(0,180))}
  }
  return {specs, prepared}
}
// A draw key can be reused by different shots. Partition timed programs before
// sampling draw calls so that changing one title never rewrites the following one.
// Both manual and AI expansion commit the entire operation as one history step.
async function expandWithObjects(project:Project,tl:Timeline,ids:Set<string>,manual:boolean) {
  // “展开” preserves authored documents. “内部对象” must also reach glyphs,
  // outlines and shapes when the motion has an authored layer definition.
  // Episode schedules still need their local shot clocks before inspection.
  const designs = manual ? new Set(project.assets.filter(a=>a.gsDesign).map(a=>a.id)) : null
  const shotIds = manual ? new Set(tl.clips.filter(c => ids.has(c.id) && (
    !c.motion || [MATCH_CUT_ID,'eb7o-episode','eb6t-frame','eb6t-card'].includes(c.motion.id) ||
    designs?.has(c.assetId)
  )).map(c => c.id)) : ids
  const shots=expandTimeline(project,tl,shotIds)
  const next=getTimeline(shots.project,tl.id)
  const fresh=new Set([...ids,...shots.changes.flatMap(c=>c.elements)])
  const skipped=[...shots.skipped]
  const specs=await specsFor(shots.project,next,fresh,skipped)
  const objects=expandTimeline(shots.project,next,fresh,true,specs.specs,{manual,prepared:specs.prepared})
  const byId=new Map(objects.changes.map(c=>[c.clipId,c.elements]))
  const changes=shots.changes.map(({clipId,elements})=>({
    clipId,elements:elements.flatMap(key=>byId.get(key)??[key])
  }))
  // Keep any expanded copies of an existing collection, including siblings
  // selected implicitly by expandTimeline. Return each original id just once.
  const splitIds=new Set(shots.changes.flatMap(c=>c.elements))
  for(const change of objects.changes)if(!splitIds.has(change.clipId))changes.push(change)
  return {project:objects.project,changes,skipped:[...skipped,...objects.skipped]}
}

export async function expandNewElements(before:Project,limit?:Set<string>) {
  let project=useEditor.getState().project
  if(project===before) return []
  const initial=project
  const known=new Map(before.timelines.flatMap(t=>t.clips.map(c=>[c.id,c] as const)))
  const changes:Expansion[]=[]
  const mgIds=new Set(project.assets.filter(a=>a.mgScene||a.ballTemplate||a.ballRig).map(a=>a.id))
  for(const original of project.timelines) {
    let tl=original
    if(tl.clips.some(c=>c.transitionIn||c.transitionOut)){
      const transitions=separateTransitions(project,tl,slot=>{
        if(limit&&!limit.has(slot.clipId))return false
        const field=slot.edge==='out'?'transitionOut':'transitionIn'
        const clip=original.clips.find(c=>c.id===slot.clipId)
        return clip?.[field]!==known.get(slot.clipId)?.[field]
      })
      project=transitions.project
      changes.push(...transitions.changes)
      tl=getTimeline(project,tl.id)
    }
    const ids=new Set(tl.clips.filter(c=>!c.transitionStrip&&!(c.matchIntro&&c.element)&&!known.has(c.id) && (!limit||limit.has(c.id)) && (c.effect || c.motion || c.sticker || mgIds.has(c.assetId))).map(c=>c.id))
    if (!ids.size) continue
    const result=await expandWithObjects(project,tl,ids,false)
    const live = useEditor.getState().project
    if(live !== initial && (live.timelines !== initial.timelines || live.assets !== initial.assets ||
      live.width !== initial.width || live.height !== initial.height || live.fps !== initial.fps)) return []
    changes.push(...result.changes)
    project=result.project
  }
  const generated = limit ? new Set([...limit, ...changes.flatMap((c) => c.elements)]) : undefined
  const timelines = project.timelines.map((timeline) => {
    const prior = before.timelines.find((t) => t.id === timeline.id)
    if (prior === timeline || !timeline.clips.some((c) => !known.has(c.id))) return timeline
    return packGeneratedLayers(timeline, prior, generated)
  })
  const packed = timelines.some((t, i) => t !== project.timelines[i])
  if (packed) project = { ...project, timelines }
  if (changes.length) commitExpansion(project, changes)
  else if (packed) {
    markHistory('复用空闲轨道')
    useEditor.setState({ project })
  }
  if (packed) {
    const state = useEditor.getState()
    const tl = getTimeline(state.project)
    const selected = tl.clips.find((c) => c.id === state.selectedClipId)
    if (state.selectedTrackId && !tl.tracks.some((t) => t.id === state.selectedTrackId)) {
      useEditor.setState({ selectedTrackId: selected?.trackId ?? null })
    }
  }
  return changes
}

export async function timelineElements(args:Record<string,unknown>) {
  const state=useEditor.getState()
  const project=state.project
  const tl=getTimeline(project)
  const ids=new Set(Array.isArray(args.clipIds)?args.clipIds.map(String):args.clipId?[String(args.clipId)]:state.selectedClipIds)
  const selected=tl.clips.filter(c=>ids.has(c.id))
  const first=selected[0]
  if(args.action==='transitions'){
    if(ids.size!==selected.length)throw Error('请指定当前时间线的片段')
    if(args.edge!==undefined&&!['in','out'].includes(String(args.edge)))throw Error('请指定入点或出点')
    const result=separateTransitions(project,tl,slot=>(!ids.size||ids.has(slot.clipId))&&(!args.edge||args.edge===slot.edge))
    if(!result.changes.length)return {ok:false,message:result.skipped[0]??'没有可拆分的转场'}
    commitExpansion(result.project,result.changes)
    useEditor.getState().selectClips(result.changes.flatMap(r=>r.elements))
    return {ok:true,changes:result.changes,skipped:result.skipped}
  }
  const search=typeof args.query==='string'?args.query.trim().toLocaleLowerCase():''
  const offset=Number.isSafeInteger(args.offset)?Math.max(0,Number(args.offset)):0
  const limit=Number.isSafeInteger(args.limit)?Math.max(1,Number(args.limit)):undefined
  const slice=<T>(list:T[])=>list.slice(offset,limit===undefined?undefined:offset+limit)
  if(args.action==='list') {
    const assets=new Map(project.assets.map(a=>[a.id,a]))
    const elements=tl.clips.filter(c=>args.includeAll===true || c.element || c.motion?.id.startsWith('gpu1-'))
      .map(c=>({clipId:c.id,trackId:c.trackId,label:c.element?.label??assets.get(c.assetId)?.name,
        startFrame:c.startFrame,endFrame:clipEndFrame(c),hidden:c.hidden,part:c.element?.part,field:c.element?.field,
        object:c.element?.node?.key,kind:c.transitionStrip?'transition':c.element?.node?.kind??assets.get(c.assetId)?.kind,
        transition:c.transitionStrip,group:c.element?.node?.group}))
      .filter(item=>!search || [item.clipId,item.object,item.label,item.kind].join(' ').toLocaleLowerCase().includes(search))
    return {ok:true,timelineId:tl.id,total:elements.length,offset,elements:slice(elements)}
  }
  if(args.action!=='exit' && (!first || selected.length!==ids.size)) throw Error('请指定当前时间线的片段')
  if(args.action==='members'){
    const asset=project.assets.find(a=>a.id===first.assetId)
    if(first.element?.node?.kind!=='batch'||!asset)throw Error('请先指定集合片段')
    const members=objectMembers(first,asset,project,tl.id).filter(m=>!search||[m.key,m.name,m.kind].join(' ').toLocaleLowerCase().includes(search))
    return {ok:true,clipId:first.id,total:members.length,offset,members:slice(members).map(({key,name,kind})=>({key,name,kind}))}
  }
  if(args.action==='objects'||args.action==='expand'||args.action==='extract'){
    const objects=args.action!=='expand'
    const member=args.action==='extract'?String(args.key??''):undefined
    if(member!==undefined&&(!member||ids.size!==1))throw Error('提取单项需要指定一个 clipId 和成员 key')
    const skipped:string[]=[]
    const specs=member!==undefined?await specsFor(project,tl,ids,skipped):undefined
    const result=args.action==='objects'
      ?await expandWithObjects(project,tl,ids,true)
      :expandTimeline(project,tl,ids,objects,specs?.specs,{member,manual:true,prepared:specs?.prepared})
    if(useEditor.getState().project!==project)throw Error('读取场景时工程已改变，请重试')
    result.skipped.push(...skipped)
    commitExpansion(result.project,result.changes)
    return {ok:!!result.changes.length,changes:result.changes,skipped:result.skipped,
      message:result.changes.length?'已展开':result.skipped[0]??'当前片段没有可继续拆分的对象，请检查轨道锁和片段类型'}
  }
  if(args.action==='controls'||args.action==='set_object'){
    const asset = project.assets.find(a => a.id === first.assetId)
    const layer = first.motion && !first.element?.node && (asset?.layerDoc || asset?.gsDesign || asset?.graphic)
      ? motionAssetById(first.motion.id) : undefined
    const specs = layer?.ownParams?.filter(s => ['text','range','select','toggle','color'].includes(s.type)) ?? objectControls(first)
    const values=objectValues(first,Math.max(0,playheadOf(state)-first.startFrame))
    if(args.action==='controls')return {ok:true,controls:specs.map(s=>({...s,value:values[s.key]??s.default}))}
    const spec=specs.find(s=>s.key===args.key)
    if(!spec)throw Error('未知对象参数')
    if(tl.tracks.find(t=>t.id===first.trackId)?.locked)throw Error('轨道已锁定')
    if(spec.type==='toggle'&&typeof args.value!=='boolean')throw Error('开关需要布尔值')
    if(spec.type==='select'&&!spec.options?.some(o=>o.value===args.value))throw Error('选项不存在')
    const v=spec.type==='toggle'?Boolean(args.value):spec.type==='range'?Number(args.value):String(args.value)
    if(typeof v==='number'? !Number.isFinite(v)||v<spec.min!||v>spec.max! :
      typeof v==='string'&&(spec.type==='color'?!/^#[0-9a-f]{6}$/i.test(v):v.length>4096))throw Error('对象参数超出范围')
    const set=first.motion?state.setMotionParam:first.effect?state.setEffectParam:state.setStickerParam
    set(first.id,spec.key,v)
    const after=useEditor.getState()
    if(after.project===project)throw Error(after.status||'未修改对象参数')
    return {ok:true,clipId:first.id}
  }
  if(args.action==='fields' || args.action==='set_field') {
    const fields=shotFields(first)
    if(args.action==='fields')return {ok:true,fields:fields.map(({key,value})=>({key,value}))}
    const entry=fields.find(f=>f.key===args.key)
    if (!entry || typeof args.value!=='string' || /[|\r\n]/.test(args.value)) throw Error('请指定当前镜头的单行字段')
    if(tl.tracks.find(t=>t.id===first.trackId)?.locked)throw Error('轨道已锁定')
    if (first.motion) state.setMotionParam(first.id,entry.field,entry.write(args.value))
    else if(first.sticker)state.setStickerParam(first.id,entry.field,entry.write(args.value))
    else state.setEffectParam(first.id,entry.field,entry.write(args.value))
    const after=useEditor.getState()
    if(after.project===project)throw Error(after.status||'未修改镜头字段')
    return {ok:true,clipId:first.id}
  }
  if(args.action==='ungroup') return state.dissolveCompound(first.id)
  if(args.action==='group') state.selectClips([...ids])
  const result=args.action==='group'?state.createCompoundFromSelection(false):args.action==='enter'?state.enterCompound(first.id)
    :args.action==='exit'?state.exitCompound():null
  if(!result) throw Error('不支持的元素操作')
  if(result.ok && result.timelineId) {
    const target=getTimeline(useEditor.getState().project,result.timelineId)
    revealTimeline({id:target.id,name:target.name})
  }
  return result
}
