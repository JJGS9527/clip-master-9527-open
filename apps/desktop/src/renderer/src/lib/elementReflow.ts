import { shiftParamTracks } from '@kb/composition-graph'
import {
  MAX_OBJECT_KEYS, clipEndFrame, createId, createTrack, mapTimeline, normalizeTrackLayout, objectKeys, packObjectKeys,
  syncTimelineTracks, type Clip, type Project, type Timeline, type Track
} from '@kb/project-schema'
import { type ObjectDescriptor } from '@kb/preview-engine'
import { inspectClip } from './inspectElements'

type Kind = 'effect' | 'sticker' | 'motion'
type Node = NonNullable<NonNullable<Clip['element']>['node']>
const own = (key:string) => /^obj[A-Z]/.test(key)
const recipe = <V>(values?: Record<string,V>) =>
  Object.fromEntries(Object.entries(values??{}).filter(([k])=>!own(k))) as Record<string,V>

function structural(key:string, before:unknown, after:unknown) {
  // A text, data list, switch, image slot or option can change the emitted
  // drawing commands. Do not run canvas discovery for position/scale sliders.
  if ([before,after].some(v=>typeof v==='boolean'||typeof v==='string')) return true
  return /count|number|amount|copies|quantity|^num|^n$|lines|cols|columns|rows|steps|layers|particles|sides|bars|segments|density|^total$|^repeat$|^stagger$|^delay$/i.test(key)
}

function groupOrigin(peers:Clip[]) {
  // A single moved member must not drag any new siblings with it.
  const counts=new Map<number,number>()
  for(const c of peers){
    const start=c.startFrame-c.inFrame
    counts.set(start,(counts.get(start)??0)+1)
  }
  return [...counts].sort((a,b)=>b[1]-a[1])[0][0]
}

function describe(project:Project, timeline:Timeline, probe:Clip, kind:Kind, mask:Set<string>, live:Map<string,Clip>) {
  const result:ObjectDescriptor[]=[]
  const families=new Map<string,string[]>()
  for(const key of mask) {
    const slash=key.indexOf('/')
    if(slash<0||key.endsWith('/*'))continue
    const prefix=key.slice(0,slash+1)
    const family=families.get(prefix)??[]
    family.push(key)
    families.set(prefix,family)
  }
  const processed=new Set<string>()
  const nodes=inspectClip(probe,project,undefined,timeline.id)
  for(const item of nodes){
    const slash=item.key.indexOf('/')
    if(slash<0){result.push(item);continue}
    const prefix=item.key.slice(0,slash+1), wildcard=prefix+'*'
    const expanded=families.get(prefix)
    if(!expanded && (item.key===wildcard||!mask.has(wildcard))){result.push(item);continue}
    if(item.key!==wildcard&&!mask.has(wildcard)){result.push(item);continue}
    if(processed.has(prefix))continue
    processed.add(prefix)
    // A partially opened collection keeps its remaining wildcard, while a
    // fully opened one stays fully editable even across the batching limit.
    // The first stroke can be intentionally removed. Find the letter's
    // override on a surviving stroke, preserving the deleted member's slot.
    const sample=live.get(wildcard)??expanded?.map(key=>live.get(key))
      .find(c=>c?.sticker?.params?.objText!=null)
    let raw=probe
    if(sample?.sticker?.id.startsWith('pk-art-') && sample.sticker.params?.objText!=null){
      const cfg=probe[kind]!
      raw={...probe,[kind]:{...cfg,params:{...cfg.params,objText:sample.sticker.params.objText}}}
    }
    const all=item.key===wildcard?inspectClip(raw,project,wildcard,timeline.id):nodes.filter(n=>n.key.startsWith(prefix))
    if(!mask.has(wildcard)){
      result.push(...all)
      continue
    }
    const rest=all.filter(n=>!mask.has(n.key))
    if(rest.length){
      result.push({key:wildcard,kind:'batch',name:'集合余下 '+rest.length+' 项',children:rest.map(n=>n.key),
        text:item.key===wildcard?item.text:undefined,startFrame:item.startFrame,endFrame:item.endFrame})
    }
    result.push(...all.filter(n=>mask.has(n.key)))
  }
  return result
}

function syncReceipts(timeline:Timeline, ids:Set<string>, tracks:Track[], clips:Clip[], added:Clip[]) {
  const byId=new Map(clips.map(c=>[c.id,c]))
  const used=new Set(tracks.map(t=>t.id))
  const keep=(entry:{id:string})=>!ids.has(entry.id)||byId.has(entry.id)
  const filmEdits=timeline.filmEdits?.map(edit=>{
    const owner=edit.items.find(e=>ids.has(e.id))
    if(!owner)return edit
    const items=edit.items.filter(keep).map(item=>{
      const c=ids.has(item.id)&&byId.get(item.id)
      return c?{...item,startFrame:c.startFrame,endFrame:clipEndFrame(c)}:item
    })
    for(const c of added)items.push({...owner,id:c.id,assetId:c.assetId,startFrame:c.startFrame,endFrame:clipEndFrame(c)})
    return {...edit,items,tracks:[...new Set([...edit.tracks.filter(id=>used.has(id)),...added.map(c=>c.trackId)])]}
  })
  const filmSources=timeline.filmSources?.map(entry=>entry.clips.some(c=>ids.has(c.id))?
    {...entry,clips:[...entry.clips.filter(keep),...added.map(({id,assetId})=>({id,assetId}))]}:entry)
  return syncTimelineTracks({...timeline,clips,filmEdits,filmSources,tracks:normalizeTrackLayout(tracks)})
}

/** Synchronize a changed painter with its existing timeline objects. Object
 * membership is keyed by the authored drawing slot, never the current text.
 * This also preserves split clips, reordered layers, manual trims and overrides. */
export function reflowElements(project:Project,timeline:Timeline,source:Clip,target:Clip,
  edited:Clip[],kind:Kind,changed:string[]): {project:Project}|{status:string}|undefined {
  const group=source.element?.node?.group
  const total=source.element?.totalFrames
  if(!group||!total||!changed.some(k=>structural(k,source[kind]?.params?.[k],target[kind]?.params?.[k])))return
  const asset=project.assets.find(a=>a.id===source.assetId)
  if(!asset||asset.graphic||asset.nativeScene||asset.gsDesign||asset.embeddedDoc?.type==='animation'||source.transitionStrip)return
  const peers=edited.filter(c=>c.element?.node?.group===group)
  if(peers.some(c=>c[kind]?.id!==source[kind]?.id||c.assetId!==source.assetId))return
  const origin=groupOrigin(peers)
  const mask=new Set(objectKeys(source.element!.node!.keys))
  const live=new Map(peers.map(c=>[c.element!.node!.key,c]))
  const ids=new Set(peers.map(c=>c.id))
  const orbit=source.effect?.id==='fx-orbit-text'
  const lo=Math.max(-origin,orbit?0:Math.min(...peers.map(c=>c.inFrame)))
  const hi=Math.max(...peers.map(c=>c.outFrame))
  if(hi<=lo)return
  const probe=(c:Clip):Clip=>({...c,[kind]:{...c[kind]!,params:recipe(c[kind]?.params)},
    startFrame:origin+lo,inFrame:lo,outFrame:hi})
  let before:ObjectDescriptor[],after:ObjectDescriptor[]
  try{
    before=describe(project,timeline,probe(source),kind,mask,live)
    after=describe(project,timeline,probe(target),kind,mask,live)
  }catch(e){
    return {status:'无法更新画面对象，未修改工程。'+String(e).slice(0,140)}
  }
  // Custom documents and legacy surface clips can have their own key space.
  // Leave that space alone unless we can describe the previous membership.
  const prior=new Map(before.map(n=>[n.key,n]))
  const emptyKey='empty-recipe'
  if(!mask.has(emptyKey)&&![...live.keys()].some(key=>prior.has(key)))return
  const upcoming=new Map(after.map(n=>[n.key,n]))
  for(const [key,c] of live){
    if(prior.has(key)||upcoming.has(key)||key===emptyKey)continue
    const n=c.element!.node!
    upcoming.set(key,{key,name:c.element!.label,kind:n.kind,children:[],text:n.text,color:n.color})
  }
  const windowOf=(n:ObjectDescriptor)=>({first:Math.max(lo,n.startFrame??lo),last:Math.min(hi,n.endFrame??hi)})
  const fits=(n:ObjectDescriptor)=>{const {first,last}=windowOf(n);return last>first}
  const suppressed=new Set([...mask].filter(k=>!live.has(k)&&k!==emptyKey&&(!prior.has(k)||fits(prior.get(k)!))))
  if(![...upcoming.values()].some(n=>fits(n)&&!suppressed.has(n.key))){
    // Keep one editable handle if the text becomes empty, all remaining keys
    // were deleted manually, or stagger places every letter outside the shot.
    upcoming.set(emptyKey,{key:emptyKey,kind:'empty',name:'编辑画面内容',children:[]})
  }
  const manifest=[...new Set([...upcoming.keys(),...suppressed])]
  if(manifest.length>MAX_OBJECT_KEYS)return {status:'单组对象超过 20000 项，请分段设置内容'}
  const keys=packObjectKeys(manifest)
  const rank=new Map(manifest.map((key,i)=>[key,i]))
  const meta=(n:ObjectDescriptor):Node=>({
    group,key:n.key,kind:n.kind,order:rank.get(n.key)!,keys,
    text:n.kind==='title'?n.name:n.text,color:n.color
  })
  const element=(c:Clip,n:ObjectDescriptor)=>({...c.element!,label:n.name.replace(/\s+/g,' ').trim().slice(0,100),node:meta(n)})
  const removed=new Set<string>()
  const clips:Clip[]=[]
  const anchored=new Map<string,string>()
  for(const c of edited){
    if(!ids.has(c.id)){clips.push(c);continue}
    const node=c.element!.node!
    const next=upcoming.get(node.key),old=prior.get(node.key)
    if(!next||!fits(next)){removed.add(c.id);continue}
    const changed={...c,element:element(c,next)}
    if(old){
      const previous=windowOf(old)
      const updated=windowOf(next)
      // Keep explicit copies/cuts and individually trimmed bounds. Only the
      // natural (uncut) span follows a new stagger or plan.
      if((previous.first!==updated.first||previous.last!==updated.last)&&
        c.inFrame===previous.first&&c.outFrame===previous.last&&c.startFrame===origin+c.inFrame){
        const offset=updated.first-c.inFrame
        const length=updated.last-updated.first
        changed.startFrame+=offset
        changed.inFrame=updated.first
        changed.outFrame=updated.last
        changed.element.sampleRange=[updated.first,updated.last]
        changed.paramTracks=shiftParamTracks(c.paramTracks,offset,length)
        changed.markers=c.markers?.filter(m=>m.frame>=offset&&m.frame<offset+length).map(m=>({...m,frame:m.frame-offset}))
      }
    }
    // An explicit reset to the displayed value follows the next authored
    // sample. A real per-object replacement continues to override it.
    const params=c[kind]?.params
    if(params&&(params.objText!==undefined&&params.objText===node.text||params.objTint!==undefined&&params.objTint===node.color)){
      const local={...params}
      if(local.objText===node.text)delete local.objText
      if(local.objTint===node.color)delete local.objTint
      changed[kind]={...c[kind]!,params:local}
    }
    clips.push(changed)
    if(!anchored.has(node.key))anchored.set(node.key,c.trackId)
  }
  const added:Clip[]=[]
  const insert=new Map<string,Track[]>()
  const related=peers.find(c=>c.inFrame===lo&&c.startFrame===origin+lo)??peers[0]
  const shared={...target[kind]!,params:recipe(target[kind]?.params)}
  const sharedTracks=recipe(related.paramTracks)
  const firstHost=anchored.size?[...upcoming.keys()].find(k=>anchored.has(k)):undefined
  const below:Track[]=[]
  let anchor:string|undefined
  for(const [key,n] of upcoming){
    if(anchored.has(key)){anchor=anchored.get(key);continue}
    if(suppressed.has(key)||!fits(n))continue
    const lane=createTrack('video','')
    const {first,last}=windowOf(n)
    const c:Clip={
      id:createId('clip'),assetId:target.assetId,trackId:lane.id,hasVideo:true,hasAudio:false,
      inFrame:first,outFrame:last,startFrame:origin+first,volume:1,opacity:1,
      element:{...element(target,n),sampleRange:[first,last]},[kind]:shared,
      paramTracks:shiftParamTracks(sharedTracks,origin+first-related.startFrame,last-first)
    }
    added.push(c)
    const host=anchor??(firstHost?undefined:related.trackId)
    if(!host)below.push(lane)
    else{
      const list=insert.get(host)??[]
      list.push(lane)
      insert.set(host,list)
    }
  }
  if(!removed.size&&!added.length){
    return {project:mapTimeline(project,timeline.id,tl=>({...tl,clips}))}
  }
  clips.push(...added)
  const firstLane=firstHost&&anchored.get(firstHost)
  const oldTracks=new Set(peers.filter(c=>removed.has(c.id)).map(c=>c.trackId))
  for(const c of clips)oldTracks.delete(c.trackId)
  const tracks:Track[]=[]
  for(const track of timeline.tracks){
    const upper=insert.get(track.id)
    if(upper)tracks.push(...upper.reverse())
    if(!oldTracks.has(track.id)||track.locked||track.muted||track.solo||track.fxHidden||track.role||!/^V\d+$/.test(track.name))tracks.push(track)
    if(track.id===firstLane)tracks.push(...below.reverse())
  }
  // Sound/markers on an original host belong to the group even when that
  // slot disappears because the corresponding word or graphic was removed.
  const heir=clips.find(c=>c.element?.node?.group===group&&c.startFrame===origin+lo)
  if(heir){
    for(const c of peers){
      if(!removed.has(c.id)||c.startFrame!==heir.startFrame)continue
      if(c.sound&&!heir.sound)heir.sound=c.sound
      if(c.markers?.length&&!heir.markers?.length)heir.markers=c.markers
    }
  }
  return {project:mapTimeline(project,timeline.id,tl=>syncReceipts(tl,ids,tracks,clips,added))}
}
