import { shiftParamTracks } from '@kb/composition-graph'
import { clipDurationFrames, getTimeline, mapTimeline, type Clip, type Project } from '@kb/project-schema'
import { reflowElements } from './elementReflow'
import { applyBookParameters } from './bookTiming'

/** objX, objText, etc. belong to the chosen instance. The painter is shared
 * by the live members, including after a cut, reorder, or a hidden first layer.
 * Keep changes to its recipe on the same timeline, never on a source asset. */
const own = (key:string) => /^obj[A-Z]/.test(key)
type Update = { project:Project } | { status:string }

function changedKeys<T>(a:Record<string,T>|undefined,b:Record<string,T>|undefined) {
  return [...new Set([...Object.keys(a??{}),...Object.keys(b??{})])]
    .filter(key=>!own(key) && a?.[key]!==b?.[key])
}

export function applyElementParameterEdit(project:Project, timelineId:string, source:Clip, patch:Partial<Clip>):Update {
  const timeline=getTimeline(project,timelineId)
  const group=source.element?.node?.group
  const kind=source.motion?'motion':source.effect?'effect':source.sticker?'sticker':undefined
  const target={...source,...patch}
  const keys=kind && patch[kind] ? changedKeys(source[kind]?.params,target[kind]?.params):[]
  const tracks='paramTracks' in patch ? changedKeys(source.paramTracks,patch.paramTracks):[]
  if (source.effect?.id==='fx-book-open' && tracks.some(k=>(k==='lead'||k==='flips')&&target.paramTracks?.[k]?.length)) {
    return {status:'开播接点和翻页数量决定时间线片段，直接改数值即可调整'}
  }
  const shared=Boolean(group && kind && (keys.length||tracks.length))
  const locked=new Set(timeline.tracks.filter(t=>t.locked).map(t=>t.id))
  const same=(c:Clip)=>shared && kind && c.element?.node?.group===group && c[kind]?.id===source[kind]?.id
  if(locked.has(source.trackId))return {status:'轨道已锁定'}
  if (shared && timeline.clips.some(c=>same(c)&&locked.has(c.trackId))) {
    return {status:'同一画面有锁定的对象，解锁后才能修改共用参数'}
  }
  const clips=timeline.clips.map(c=>{
    if(c.id===source.id)return target
    if(!same(c)||!kind)return c
    const next={...c}
    if(keys.length){
      const content=c[kind]!
      const values={...content.params}
      for(const k of keys){
        const value=target[kind]?.params?.[k]
        if(value===undefined)delete values[k]
        else values[k]=value
      }
      next[kind]={...content,params:values}
    }
    if(tracks.length){
      const paramTracks={...c.paramTracks}
      for(const key of tracks){
        const points=target.paramTracks?.[key]
        if(!points?.length){delete paramTracks[key];continue}
        if(c.startFrame===source.startFrame&&clipDurationFrames(c)===clipDurationFrames(source)){
          paramTracks[key]=points
        }else{
          const shifted=shiftParamTracks({[key]:points},c.startFrame-source.startFrame,clipDurationFrames(c))
          if(shifted?.[key])paramTracks[key]=shifted[key]
          else delete paramTracks[key]
        }
      }
      next.paramTracks=Object.keys(paramTracks).length?paramTracks:undefined
    }
    return next
  })
  if(source.effect?.id==='fx-book-open' && keys.length){
    return applyBookParameters(project,timeline,source,target,clips,keys)
  }
  if(group&&kind&&keys.length){
    const refreshed=reflowElements(project,timeline,source,target,clips,kind,keys)
    if(refreshed)return refreshed
  }
  return {project:mapTimeline(project,timeline.id,tl=>({...tl,clips}))}
}

/** Keep editing the same group after shortening text or a dynamic list. */
export function survivingElement(clips:Clip[], previous:Clip):Clip|undefined {
  const node=previous.element?.node
  let survivor:Clip|undefined
  let distance=Infinity
  for(const c of clips) {
    if(c.id===previous.id)return c
    const n=c.element?.node
    if(!node||n?.group!==node.group)continue
    const d=Math.abs(n.order-node.order)
    if(d<distance){distance=d;survivor=c}
  }
  return survivor
}
