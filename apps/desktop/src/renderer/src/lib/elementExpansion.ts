import { reuseElementLanes } from './elementLanes'
import { expandedStyleRuns } from './styleMembership'
import { shiftParamTracks } from '@kb/composition-graph'
import { batchPaintNodes, inspectClip } from './inspectElements'
import { animationNodes, animDocById, hasMvFinish, talkDecor, TALK_BG_PATTERNS, TALK_BORDER_STYLES, type ObjectDescriptor } from '@kb/preview-engine'
import { MAX_OBJECT_KEYS, objectKeys, packObjectKeys, clipDurationFrames, clipEndFrame, createId, createTrack, gsSnapshot, mapTimeline,
  normalizeTrackLayout, syncTimelineTracks, type Asset, type Clip, type Project, type Timeline } from '@kb/project-schema'
import { matchCutParts } from './matchCutParts'
import { MATCH_CUT_ID, episodeParts, tutorialParts, mergeMotionParams, motionAssetById, motionSourceOf, parseMotionDoc } from '@kb/preview-engine'
import { motionDocumentParts } from './motionDocumentParts'
import { shotSlices, sliceElement } from './elementPlans'

type Piece = { clip: Clip; asset?: Asset; lane: number }
const compactLabel = (text:string) => text.replace(/\s+/g,' ').trim().slice(0,100)
function motionPieces(clip:Clip, asset:Asset, fps:number):Piece[] {
  const motion = clip.motion!
  if (motion.id === MATCH_CUT_ID) return matchCutParts(clip, fps).map(page => ({lane:0, clip:page}))
  const def = motionAssetById(motion.id)
  const length = clipDurationFrames(clip)
  const parts:Piece[]=[]
  const add = (label:string, extra:Partial<Asset>, params=motion.params, paramTracks=clip.paramTracks) => {
    const name = compactLabel(label)
    const id = (extra.gsDesign ? 'gs1-' : 'layer1-') + crypto.randomUUID()
    const copy = { ...asset, name, id:createId('asset'), path:'kb-motion:'+id, ...extra }
    parts.push({ asset:copy, lane:parts.length, clip:{...sliceElement(clip,0,length,name),assetId:copy.id,paramTracks,
      motion:{...motion,id,params} } })
  }
  if (motion.id==='eb7o-episode' || motion.id==='eb6t-frame' || motion.id==='eb6t-card') {
    const params=motion.params ?? {}
    if (Number(params.speed ?? 1)!==1 || clip.paramTracks?.speed) return []
    const plan=motion.id==='eb7o-episode'?episodeParts(String(params.plan ?? ''),params.hud!==false,params.lyrics!==false)
      :tutorialParts(motion.id,def?mergeMotionParams(def,params):params,length/fps)
    const lanes=new Map<string,number[]>()
    const seconds=length/fps
    // A lane can recur after another family has started. Resolve offsets only
    // once we know the peak overlap for each family, including earlier ones.
    const rows:{lane:string;index:number;clip:Clip}[]=[]
    for (const part of plan) {
      const from=Math.max(0,Math.ceil(part.start*fps-.00001))
      const to=Math.min(length,Math.ceil(Math.min(seconds,part.end)*fps-.00001))
      if (!(to>from)) continue
      const ends=lanes.get(part.lane) ?? []
      let index=ends.findIndex(t=>t<=from)
      if (index<0) index=ends.length
      ends[index]=to
      lanes.set(part.lane,ends)
      const piece=sliceElement(clip,from,to,compactLabel(part.label),{part:part.part,field:motion.id==='eb7o-episode'?'plan':motion.id==='eb6t-frame'?'track':'items',row:part.row})
      rows.push({lane:part.lane,index,clip:piece})
    }
    const offsets=new Map<string,number>()
    let first=0
    for(const [name,ends] of lanes){
      offsets.set(name,first)
      first+=ends.length
    }
    for(const row of rows)parts.push({lane:offsets.get(row.lane)!+row.index,clip:row.clip})
    return parts
  }
  if (asset.gsDesign) {
    const snapshot=gsSnapshot.parse(JSON.parse(asset.gsDesign))
    if (snapshot.layers) {
      for (const [index,layer] of snapshot.layers.entries()) {
        add(layer.id,{gsDesign:JSON.stringify({layers:[layer],sounds:index===0?snapshot.sounds:undefined})},
          Object.fromEntries(Object.entries(motion.params??{}).filter(([k])=>!k.startsWith('m_')||k.startsWith('m_'+layer.id+'_'))))
      }
    } else if (snapshot.stage && snapshot.bindings) {
      const {stage,bindings}=snapshot
      // Animated depth crossings require per-frame ordering. Keep these spatial scenes intact.
      if (stage.objects.some(o=>o.keys.some(k=>k.depth) || clip.paramTracks?.['o_'+o.id+'_z'])) return []
      const z=(o:typeof stage.objects[number])=>Number(motion.params?.['o_'+o.id+'_z']??o.z)
      function layer(part:Asset['stagePart'], name:string, obj=stage.objects[0]) {
        const prefix='o_'+obj.id+'_'
        // Every drawing operation retains the object's pose, but only its own local controls.
        // The extracted operation is now at index 0 in its portable stage.
        const ops=part==='object' ? obj.draw : [obj.draw[0]]
        for(const [index,op] of ops.entries()){
          function own<T>(values: Record<string,T>) {
            const out:Record<string,T>={}
            for(const [key,value] of Object.entries(values)){
              if(!key.startsWith('o_')) { if(!key.startsWith('mask') || part==='matte') out[key]=value; continue }
              if(part!=='object' || !key.startsWith(prefix))continue
              const suffix=key.slice(prefix.length)
              if(/^(x|y|z|size|alpha|angle|delay)$/.test(suffix))out[key]=value
              else if(suffix.startsWith(index+'_'))out[prefix+'0_'+suffix.slice(String(index).length+1)]=value
            }
            return out
          }
          const label=ops.length===1 ? name : name+' · '+(op.op==='text'?op.text:op.op==='media'?op.slot:op.op+' '+(index+1))
          const snapshot={stage:{...stage,objects:[{...obj,draw:[op]}]},bindings}
          add(label,{stagePart:part,gsDesign:JSON.stringify(snapshot)},own(motion.params??{}),
            clip.paramTracks?own(clip.paramTracks):undefined)
        }
      }
      if (bindings.source) layer('source','镜头底片')
      const objects=[...stage.objects].sort((a,b)=>z(a)-z(b))
      for(const o of objects.filter(o=>z(o)<0)) layer('object',o.name,o)
      if(bindings.matte) layer('matte','人物遮挡')
      for(const o of objects.filter(o=>z(o)>=0)) layer('object',o.name,o)
    }
    return parts
  }
  if (!def || asset.graphic || asset.layerDoc || def.ownParams?.some(p=>p.type==='image' && p.material!==false)) return []
  const source=motionSourceOf(def)
  if (!source) return []
  const layers = motionDocumentParts(source, motion.params ?? {})
  if (layers.length < 2 || layers.length > MAX_OBJECT_KEYS) return []
  for(const {doc,label,index} of layers) {
    if (!parseMotionDoc(doc).ok) return []
    const layerDoc=JSON.stringify({doc,index,ownsText:def.ownsText})
    if (layerDoc.length>524288) return []
    add(label,{layerDoc})
  }
  return parts
}

function piecesFor(clip:Clip,asset:Asset,fps:number,manual=false):Piece[] {
  if (clip.element || clip.hasAudio || !clip.hasVideo || clip.transitionIn || clip.transitionOut) return []
  // The frenzy clock already splits the subject, flashes and individual title lines.
  if (clip.effect?.id==='fx-eb5-frenzy') return []
  // Card sections already have cue-accurate bounds. A global shot split
  // would cut a single cue twice when it crosses a layout change.
  if (!manual&&clip.effect?.id==='fx-split-talk-card')return []
  if (clip.effect) return shotSlices(clip,fps).map(item=>({clip:item,lane:0}))
  if (clip.motion) return motionPieces(clip,asset,fps)
  return []
}

// Wildcard clips are compact until the user needs individual objects. Exact
// keys always win over the wildcard, even after the new clip is removed.
// Surface keys in projects created before individual decoration and pass tracks.
export function surfacePrefix(clip:Clip): string|undefined {
  const key=clip.element?.node?.key
  if (!key || !clip.effect) return
  const { id,params }=clip.effect
  if(id==='fx-split-talk-card'){
    if(key==='drawImage/0')return 'card-bg-'
    if(key==='drawImage/1'){
      const decor=talkDecor(params?.decor)
      const bg=TALK_BG_PATTERNS.find(x=>x===params?.bgPattern)??decor.bg
      const border=TALK_BORDER_STYLES.find(x=>x===params?.borderStyle)??decor.border
      if(bg!=='none'||border!=='none')return 'card-edge-'
    }
  }else if(id.startsWith('fx-e18-')){
    if(key==='mv_art')return 'mv-art-'
    if(key==='mv_overlay')return 'mv-front-'
    if(key==='mv_finish'&&hasMvFinish(id,params))return 'mv-post-'
  }
}

export function objectMembers(clip:Clip,asset:Asset,project:Project,timelineId:string,spec?:Asset['nativeScene']):ObjectDescriptor[] {
  if(!clip.hasVideo||clip.transitionIn||clip.transitionOut||asset.graphic||asset.gsDesign)return []
  const parent=clip.element?.node
  const scene=asset.nativeScene??spec
  let nodes:ObjectDescriptor[]
  const doc=clip.motion&&animDocById(clip.motion.id)
  if(doc){
    const play=clip.motion!.params?.animLoop
    nodes=animationNodes(doc,clip.inFrame,clip.outFrame,project.fps,play==='loop'||play!=='hold'&&doc.loop,parent?.key)
  }else if(scene){
    const children=scene.nodes.find(n=>n.key===parent?.key)?.children
    if(parent?.kind==='batch')nodes=scene.nodes.filter(n=>n.key.split('/')[0]===parent.key.split('/')[0])
    else {
      nodes=scene.nodes.filter(n=>parent?children?.includes(n.key):!n.key.includes('.'))
      if(!parent&&nodes.some(n=>n.key.includes('/')))nodes=batchPaintNodes(nodes)
    }
  }else if(parent&&surfacePrefix(clip)){
    const prefix=surfacePrefix(clip)!
    nodes=inspectClip(clip,project,undefined,timelineId).filter(n=>n.key.startsWith(prefix))
  }else{
    if(clip.hasAudio||parent&&parent.kind!=='batch')return []
    nodes=inspectClip(clip,project,parent?.key,timelineId)
  }
  if(parent?.kind==='batch'){
    const taken=new Set(objectKeys(parent.keys))
    return nodes.filter(n=>!taken.has(n.key))
  }
  return nodes
}
type ExpandOptions={member?:string;manual?:boolean;prepared?:Map<string,ObjectDescriptor[]>}
function objectPieces(clip:Clip,asset:Asset,project:Project,timelineId:string,spec:Asset['nativeScene'],options:ExpandOptions):Piece[]{
  const parent=clip.element?.node
  // A document created during this command registers its drawing program on
  // commit. Keep its authored controls until the user asks for internal objects.
  if (asset.layerDoc && !options.manual) return []
  const scene=asset.nativeScene??spec
  let nodes=options.prepared?.get(clip.id)??objectMembers(clip,asset,project,timelineId,spec)
  if(!nodes.length||(!options.manual&&!parent&&!clip.element&&nodes.length===1&&!scene))return []
  if(options.member){
    if(parent?.kind!=='batch')throw Error('请指定集合片段')
    const selected=nodes.find(n=>n.key===options.member)
    if(!selected)throw Error('集合里没有这个对象')
    // Keep the remainder alive. The wildcard also handles items which
    // only appear on a later animation frame.
    if(nodes.length>1)nodes=[{key:parent.key,kind:'batch',name:'集合余下 '+(nodes.length-1)+' 项',children:[]},selected]
    else nodes=[selected]
  }
  const parts:Piece[]=[]
  const group=parent?.group??createId('parts')
  const totalFrames=clip.element?.totalFrames??(scene?asset.durationFrames:clipDurationFrames(clip))
  if(nodes.length+(parent?objectKeys(parent.keys).length-1:0)>MAX_OBJECT_KEYS)throw Error('单组对象超过 20000 项，请按分镜拆分')
  const keys=packObjectKeys([...new Set(nodes.map(n=>n.key))])
  const paperLanes=new Map<string,number>()
  const laneEnds:number[]=[]
  let added:Asset|undefined
  let source=clip
  if(spec){
    const id='obj3d-'+crypto.randomUUID()
    added={kind:'motion',id:createId('asset'),path:'kb-motion:'+id,name:asset.name,hasAudio:false,
      durationFrames:totalFrames,durationSec:totalFrames/project.fps,nativeScene:{...spec,sourceAssetId:asset.id}}
    if(clip.hasAudio)parts.push({clip:{...clip,hasVideo:false},lane:0})
    source={...clip,assetId:added.id,hasAudio:false,motion:{id,durationFrames:totalFrames,params:{}}}
  }
  let pendingAsset=added
  for(const [i,n] of nodes.entries()){
    const node={key:n.key,group,kind:n.kind,order:i,keys,text:n.kind==='title'?n.name:n.text,color:n.color}
    const label=compactLabel(clip.element?.part?.startsWith('matchpage-')&&!parent ? clip.element.label+' · '+n.name : n.name)
    const begin=Math.max(source.inFrame,n.startFrame??source.inFrame)
    const end=Math.min(source.outFrame,n.endFrame??source.outFrame)
    if(end<=begin)continue
    const offset = begin - source.inFrame
    const timed=begin===source.inFrame&&end===source.outFrame?source:
      {...source,inFrame:begin,outFrame:end,startFrame:source.startFrame+offset,
        paramTracks:shiftParamTracks(source.paramTracks,offset,end-begin),
        markers:source.markers?.filter(m=>m.frame>=offset&&m.frame<offset+end-begin).map(m=>({...m,frame:m.frame-offset}))}
    let lane=parts.length
    if (!parent && /^(ar-|fb-|cs-|fz-|tc-|card-)/.test(n.key)) {
      // Consecutive scenes share lanes. Simultaneous items always keep their
      // original stacking order, including overlays crossing scene boundaries.
      lane = laneEnds.length
      while (lane > 0 && laneEnds[lane - 1] <= begin) lane--
      laneEnds[lane] = end
    }
    if(!parent&&n.key.startsWith('ink-')){
      const name=/^ink-(\d+)-/.exec(n.key)?.[1]??n.key
      lane=paperLanes.get(name)??paperLanes.size
      paperLanes.set(name,lane)
    }
    parts.push({lane,asset:pendingAsset,clip:{...timed,element:{...clip.element,label,totalFrames,node,sampleRange:[begin,end]}}})
    pendingAsset=undefined
  }
  return pendingAsset?[]:parts
}
export type Expansion = {clipId:string; elements:string[]}
export function expandTimeline(project:Project,tl:Timeline,ids:Set<string>,objects=false,specs=new Map<string,NonNullable<Asset['nativeScene']>>(),options:ExpandOptions={}) {
  const assets=new Map(project.assets.map(a=>[a.id,a]))
  const added:Asset[]=[]
  const tracksById=new Map(tl.tracks.map(t=>[t.id,t]))
  const clips:Clip[]=[]
  const changes:Expansion[]=[]
  const skipped:string[]=[]
  const lanes=new Map<string,string[]>()
  const updates=new Map<string,string[]>()
  const newTracks=new Set<string>()
  // All copies share the mask defining which keys belong to a family.
  // Expand its split/duplicated siblings in the same transaction, preserving
  // each clip's timing and overrides. Never partially rewrite a locked set.
  const wanted=new Set(ids)
  const siblings=new Set<string>()
  const frozen=new Set(tl.tracks.filter(t=>t.locked).map(t=>t.id))
  const family=(clip:Clip)=>{const n=clip.element?.node;return n?n.group+'|'+n.key:''}
  if(objects){
    for(const c of tl.clips)if(ids.has(c.id)&&family(c))siblings.add(family(c))
    for(const c of tl.clips)if(frozen.has(c.trackId)&&siblings.has(family(c))){
      siblings.delete(family(c))
      skipped.push('同一集合有锁定片段，请先解锁')
    }
    for(const c of tl.clips)if(family(c)){
      if(siblings.has(family(c)))wanted.add(c.id)
      else wanted.delete(c.id)
    }
  }
  for(const clip of tl.clips) {
    const asset=assets.get(clip.assetId)
    const host=tracksById.get(clip.trackId)
    if (!asset || !host || host.locked || !wanted.has(clip.id)) { clips.push(clip); continue }
    let pieces:Piece[]
    try { pieces=objects?objectPieces(clip,asset,project,tl.id,specs.get(clip.id)??specs.get(clip.assetId),options):piecesFor(clip,asset,project.fps,options.manual) }
    catch (error) { skipped.push(asset.name+' '+String(error).slice(0,140)); clips.push(clip); continue }
    if (!pieces.length || pieces.length<2&&!clip.element&&!options.manual&&clip.motion?.id!==MATCH_CUT_ID) { clips.push(clip); continue }
    const parent=clip.element?.node
    if(parent){
      const keys=updates.get(parent.group)??objectKeys(parent.keys)
      const changed=[...new Set(keys.flatMap(k=>k===parent.key?pieces.map(p=>p.clip.element!.node!.key):[k]))]
      if(changed.length>MAX_OBJECT_KEYS){
        skipped.push(asset.name+' 展开后超出 20000 个对象，请先提取单项')
        clips.push(clip)
        continue
      }
      updates.set(parent.group,changed)
    }
    const slots=lanes.get(host.id) ?? [host.id]
    const elements:string[]=[]
    for (const [i,piece] of pieces.entries()) {
      // A new lane stays immediately above its source, below any pre-existing foreground.
      while(slots.length<=piece.lane) {
        const track=createTrack('video','')
        tracksById.set(track.id,track)
        slots.push(track.id)
        newTracks.add(track.id)
      }
      const id=i===0?clip.id:createId('clip')
      if (piece.asset) added.push(piece.asset)
      const membership = piece.clip.matchIntro
      clips.push({...piece.clip,id,trackId:slots[piece.lane],sound:i===0?clip.sound:undefined,
        ...(membership ? { matchIntro:{ ...membership, memberId:id } } : {}),
        markers:piece.lane===0?piece.clip.markers:undefined})
      elements.push(id)
    }
    lanes.set(host.id,slots)
    changes.push({clipId:clip.id,elements})
  }
  if (!changes.length) return {project,changes,skipped}
  const draftTracks=tl.tracks.flatMap(t=>(lanes.get(t.id)??[t.id]).slice().reverse().map(id=>tracksById.get(id)!))
  const tracks=reuseElementLanes(draftTracks,clips,newTracks)
  const tables=new Map([...updates].map(([group,keys])=>[group,{keys:packObjectKeys(keys),index:new Map(keys.map((k,i)=>[k,i]))}]))
  for(const [index,c] of clips.entries()){
    const n=c.element?.node
    const table=n&&tables.get(n.group)
    if(n&&table){
      const {keys}=table
      const order=table.index.get(n.key)??-1
      if(order<0)return {project,changes:[],skipped:[...skipped,'无法同步对象集合的副本，未更改工程']}
      clips[index]={...c,element:{...c.element!,node:{...n,keys,order}}}
    }
  }
  const lookup=new Map(clips.map(c=>[c.id,c]))
  const replaced=new Map(changes.map(ch=>[ch.clipId,ch.elements.map(id=>lookup.get(id)!)]))
  const addedIds=new Set(added.map(a=>a.id))
  const filmSources=tl.filmSources?.map(row=>({...row,clips:row.clips.flatMap(entry=>
    replaced.get(entry.id)?.map(({id,assetId})=>({id,assetId}))??[entry])}))
  const filmEdits=tl.filmEdits?.map(edit=>{
    const tracks=new Set(edit.tracks), assets=new Set(edit.assets)
    const items=edit.items.flatMap(entry=>replaced.get(entry.id)?.map(c=>{
      if(newTracks.has(c.trackId))tracks.add(c.trackId)
      if(addedIds.has(c.assetId))assets.add(c.assetId)
      return {...entry,id:c.id,assetId:c.assetId,startFrame:c.startFrame,endFrame:clipEndFrame(c)}
    })??[entry])
    return {...edit,items,tracks:[...tracks],assets:[...assets]}
  })
  const after=mapTimeline({...project,assets:[...project.assets,...added]},tl.id,t=>
    syncTimelineTracks({...t,clips,styleRuns:expandedStyleRuns(tl,replaced),filmEdits,filmSources,tracks:normalizeTrackLayout(tracks)}))
  return {project:after,changes,skipped}
}

