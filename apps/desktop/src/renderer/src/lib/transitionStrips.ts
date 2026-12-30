import { expandedStyleRuns } from './styleMembership'
import {
  clipEndFrame, createId, createTrack, mapTimeline, normalizeTrackLayout, syncTimelineTracks,
  type Asset, type Clip, type Project, type Timeline
} from '@kb/project-schema'
import { listAttachedTransitions, transitionAssetById, type TransitionSlot } from '@kb/preview-engine'
import type { Expansion } from './elementExpansion'

/** Resolve the actual junction after dragging. The active strip highest in the track list wins. */
export function stripAt(project:Project,tl:Timeline,slot:TransitionSlot){
  const order=new Map(tl.tracks.map((track,i)=>[track.id,i]))
  return listAttachedTransitions(tl.clips,project.assets,project.fps)
    .filter(item=>item.strip&&item.junction.clipId===slot.clipId&&item.junction.edge===slot.edge)
    .map(item=>item.strip!)
    .sort((a,b)=>(order.get(a.trackId)??Infinity)-(order.get(b.trackId)??Infinity))[0]
}

function controlAsset(assets:Asset[],preset:string,fps:number){
  const label='转场 · '+(transitionAssetById(preset)?.name??preset)
  const id='fx-transition-strip-'+preset
  const path='kb-effect:'+id
  let asset=assets.find(a=>a.path===path&&a.kind==='effect')
  if(!asset){
    asset={id:createId('asset'),name:label,kind:'effect',path,durationFrames:Math.round(3600*fps),durationSec:3600,hasAudio:false}
    assets.push(asset)
  }
  return {asset,id,label}
}

/** Preserve the edited window, layer order, identity, animation and film ownership on preset switches. */
export function replaceStrip(project:Project,tl:Timeline,clip:Clip,preset:string){
  if(!clip.transitionStrip||!clip.effect)throw Error('此片段不是转场')
  const assets=[...project.assets]
  const {id,asset,label}=controlAsset(assets,preset,project.fps)
  const same=preset===clip.transitionStrip.id
  const next:Clip={...clip,assetId:asset.id,
    transitionStrip:{...clip.transitionStrip,id:preset},
    element:{...clip.element,label:label.slice(0,128),totalFrames:clip.element?.totalFrames??clip.outFrame},
    effect:{...clip.effect,id,params:same?clip.effect.params:{}},
    paramTracks:same?clip.paramTracks:clip.paramTracks?.blendBias?{blendBias:clip.paramTracks.blendBias}:undefined}
  return mapTimeline({...project,assets},tl.id,t=>({...t,
    clips:t.clips.map(c=>c.id===clip.id?next:c),
    filmEdits:t.filmEdits?.map(edit=>!edit.items.some(it=>it.id===clip.id)?edit:({...edit,
      assets:[...new Set([...edit.assets,asset.id])],
      items:edit.items.map(it=>it.id===clip.id?{...it,assetId:asset.id}:it)
    }))
  }))
}

// Freeze the window the existing solver actually rendered, not the requested
// duration: it may have moved to stay within available source handles.
export function separateTransitions(project:Project,tl:Timeline,pick:(slot:TransitionSlot)=>boolean){
  const changes:Expansion[]=[],skipped:string[]=[]
  const clips=new Map(tl.clips.map(c=>[c.id,c]))
  const tracks=[...tl.tracks]
  const assets=[...project.assets]
  const lanes=new Map<string,string[]>()
  const added=new Map<string,Clip[]>()
  for(const item of listAttachedTransitions(tl.clips,project.assets,project.fps)){
    if(item.strip||!pick(item.slot))continue
    const source=clips.get(item.slot.clipId)
    const track=tracks.find(t=>t.id===source?.trackId)
    if(!source||!track||track.locked||!item.plan){
      skipped.push(item.slot.clipId+' 转场没有有效窗口或轨道已锁定')
      continue
    }
    const {startFrame,endFrame}=item.plan.window
    const frames=endFrame-startFrame
    let slots=lanes.get(track.id)
    if(!slots){
      slots=[]
      for(const prev of tl.tracks){
        if(prev.kind!=='video'||prev.locked||prev.fxHidden)continue
        const existing=tl.clips.filter(c=>c.trackId===prev.id)
        if(!existing.length||!existing.every(c=>c.transitionStrip?.targetTrackId===track.id))continue
        added.set(prev.id,existing)
        slots.push(prev.id)
      }
      lanes.set(track.id,slots)
    }
    let trackId=slots.find(id=>!added.get(id)?.some(c=>c.startFrame<endFrame&&clipEndFrame(c)>startFrame))
    if(!trackId){
      const lane=createTrack('video','转场')
      tracks.splice(tracks.findIndex(t=>t.id===track.id),0,lane)
      slots.push(lane.id)
      trackId=lane.id
      added.set(trackId,[])
    }
    const {asset,id,label}=controlAsset(assets,item.transition.id,project.fps)
    const control:Clip={
      id:createId('clip'),assetId:asset.id,trackId,startFrame,inFrame:0,outFrame:frames,
      volume:1,opacity:1,hasVideo:true,hasAudio:false,
      transitionStrip:{id:item.transition.id,anchorId:source.id,targetTrackId:track.id,edge:item.slot.edge,
        paired:!!(item.junction.out&&item.junction.inn),offset:item.junction.cutFrame-startFrame},
      effect:{id,durationFrames:frames,params:item.transition.params},
      element:{label:label.slice(0,128),totalFrames:frames}
    }
    clips.set(control.id,control)
    added.get(trackId)!.push(control)
    clips.set(source.id,{...source,[item.slot.edge==='in'?'transitionIn':'transitionOut']:undefined})
    changes.push({clipId:source.id,elements:[control.id]})
  }
  if(!changes.length)return {project,changes,skipped}
  const children=new Map<string,Clip[]>()
  for(const {clipId,elements} of changes){
    children.set(clipId,[...(children.get(clipId)??[]),...elements.map(id=>clips.get(id)!)])
  }
  const styleRuns=expandedStyleRuns(tl,children)
  const filmEdits=tl.filmEdits?.map(edit=>{
    const items=[...edit.items],assets=new Set(edit.assets),tracks=new Set(edit.tracks)
    for(const change of changes){
      const parent=edit.items.find(e=>e.id===change.clipId)
      if(!parent)continue
      const c=clips.get(change.elements[0])!
      items.push({...parent,id:c.id,assetId:c.assetId,startFrame:c.startFrame,endFrame:clipEndFrame(c)})
      assets.add(c.assetId)
      tracks.add(c.trackId)
    }
    return {...edit,items,assets:[...assets],tracks:[...tracks]}
  })
  return {project:mapTimeline({...project,assets},tl.id,t=>syncTimelineTracks({
    ...t,clips:[...clips.values()],tracks:normalizeTrackLayout(tracks),styleRuns,filmEdits
  })),changes,skipped}
}
