import {
  clipConflictsLane, clipDurationFrames, clipEndFrame, createId, createTrack, isPassthroughAsset,
  mapTimeline, normalizeTrackLayout, objectKeys, packObjectKeys, syncTimelineTracks,
  type Asset, type Clip, type Project, type Timeline
} from '@kb/project-schema'
import { BOOK_EFFECT_ID, bookElements, bookTimeline, effectAssetById, mergeEffectParams, type MotionValues } from '@kb/preview-engine'
import { shiftFilmEdits } from './craft/insert'
import { shiftParamTracks } from '@kb/composition-graph'

export const STILL_PREFIX = '书本开场定格'

export const assetOf = (project: Project, clip: Clip): Asset | undefined => project.assets.find((a) => a.id === clip.assetId)
const nameOf = (project: Project, clip: Clip): string => assetOf(project, clip)?.name ?? clip.id

/** 一段画面（视频 / 图片，不是效果、动效、贴纸、字幕、纯音频） */
export function isPicture(project: Project, clip: Clip): boolean {
  const asset = assetOf(project, clip)
  return Boolean(asset && clip.hasVideo && !isPassthroughAsset(asset) && (asset.kind === 'video' || asset.kind === 'image'))
}

export function isStill(project: Project, clip: Clip): boolean {
  const asset = assetOf(project, clip)
  return asset?.kind === 'image' && asset.name.startsWith(STILL_PREFIX)
}

export function trackIndex(timeline: Timeline): Map<string, number> {
  return new Map(timeline.tracks.map((track, i) => [track.id, i]))
}

export type Intro = { bar: Clip; still: Clip | null }

/** 这段正片上已经做过的书本开场（效果条 + 前面那张定格） */
export function introOf(project: Project, timeline: Timeline, video: Clip): Intro | null {
  const idx = trackIndex(timeline)
  const still =
    timeline.clips.find((c) => c.trackId === video.trackId && clipEndFrame(c) === video.startFrame && isStill(project, c)) ?? null
  const start = still ? still.startFrame : video.startFrame
  const hostIdx = idx.get(video.trackId) ?? 0
  const bar = timeline.clips.find((c) => c.effect?.id === BOOK_EFFECT_ID && c.startFrame === start && (idx.get(c.trackId) ?? 0) <= hostIdx)
  return bar ? { bar, still } : null
}

/** 书本效果条压着的那段画面（从效果条起点开始、在它下面最近的一条轨上） */
export function pictureUnder(project: Project, timeline: Timeline, bar: Clip): Clip | null {
  const idx = trackIndex(timeline)
  const barIdx = idx.get(bar.trackId) ?? 0
  const hits = timeline.clips
    .filter((c) => c.startFrame === bar.startFrame && isPicture(project, c) && (idx.get(c.trackId) ?? 0) >= barIdx)
    .sort((a, b) => (idx.get(a.trackId) ?? 0) - (idx.get(b.trackId) ?? 0))
  return hits[0] ?? null
}

// ── 顺延（涟漪插入）────────────────────────────────────────────────

const hasKeyframes = (clip: Clip): boolean =>
  Boolean(clip.paramTracks && Object.values(clip.paramTracks).some((track) => Array.isArray(track) && track.length > 0))

function stretch(clip: Clip, delta: number): Clip {
  const len = Math.max(1, clipDurationFrames(clip) + delta)
  return { ...clip, outFrame: clip.inFrame + len, ...(clip.effect ? { effect: { ...clip.effect, durationFrames: len } } : {}) }
}

type Ripple = { clips: Clip[]; moved: Set<string>; extended: string[]; untouched: string[]; locked: string[] }

/**
 * 在 at 帧插入 / 抽掉 delta 帧：at 及以后开始的全部往后挪（所有轨：字幕、配音、B-roll、音效一起走）。
 * 作用在正片上的效果条（宿主轨或它上面、中间没有隔着别的画面、没有关键帧）：正好从 at 开始的、跨过 at 的都拉长 delta ——
 * 它们原来盖着正片开头，现在也要盖住定格（调色 / 填满没盖到定格的话，开播那一下画面会跳）。
 * 其它跨过 at 的片段（比如从更早就开始的配乐）不动，记下来告诉模型。
 */
export function rippleClips(project: Project, timeline: Timeline, at: number, delta: number, hostTrackId: string, skip: ReadonlySet<string>): Ripple {
  const idx = trackIndex(timeline)
  const hostIdx = idx.get(hostTrackId) ?? 0
  const moved = new Set<string>()
  const extended: string[] = []
  const untouched: string[] = []
  const locked = new Set<string>()
  const lockedTrack = (clip: Clip): boolean => Boolean(timeline.tracks.find((t) => t.id === clip.trackId)?.locked)
  /** 效果条在 frame 这一刻作用的是不是宿主轨上的画面（它和宿主轨之间没有别的画面挡着） */
  const actsOnHost = (fx: Clip, frame: number): boolean => {
    const fxIdx = idx.get(fx.trackId) ?? Number.POSITIVE_INFINITY
    if (fxIdx > hostIdx) return false
    return !timeline.clips.some((c) => {
      const i = idx.get(c.trackId) ?? 0
      return i > fxIdx && i < hostIdx && c.startFrame <= frame && clipEndFrame(c) > frame && isPicture(project, c)
    })
  }
  const clips = timeline.clips.map((clip) => {
    if (delta === 0 || skip.has(clip.id)) return clip
    const asset = assetOf(project, clip)
    const passthrough = isPassthroughAsset(asset) || (!asset && Boolean(clip.effect || clip.motion || clip.sticker))
    const end = clipEndFrame(clip)
    const hostFx = passthrough && Boolean(clip.effect) && !hasKeyframes(clip)
    if (clip.startFrame >= at) {
      if (lockedTrack(clip)) locked.add(timeline.tracks.find((t) => t.id === clip.trackId)?.name ?? clip.trackId)
      if (hostFx && delta > 0 && clip.startFrame === at && actsOnHost(clip, at)) {
        extended.push(nameOf(project, clip))
        moved.add(clip.id)
        return stretch(clip, delta)
      }
      moved.add(clip.id)
      return { ...clip, startFrame: Math.max(0, clip.startFrame + delta) }
    }
    if (end > at) {
      if (hostFx && actsOnHost(clip, at)) {
        if (lockedTrack(clip)) locked.add(timeline.tracks.find((t) => t.id === clip.trackId)?.name ?? clip.trackId)
        extended.push(nameOf(project, clip))
        moved.add(clip.id)
        return stretch(clip, delta)
      }
      untouched.push(nameOf(project, clip))
    }
    return clip
  })
  return { clips, moved, extended, untouched, locked: [...locked] }
}

/** 挪完之后有没有撞车（只看挪过的；效果 / 动效 / 贴纸不占轨道空间，不算） */
export function laneClash(project: Project, clips: Clip[], moved: ReadonlySet<string>): string | null {
  const byTrack = new Map<string, Clip[]>()
  for (const clip of clips) {
    if (isPassthroughAsset(assetOf(project, clip))) continue
    const list = byTrack.get(clip.trackId) ?? []
    list.push(clip)
    byTrack.set(clip.trackId, list)
  }
  for (const list of byTrack.values()) {
    list.sort((a, b) => a.startFrame - b.startFrame)
    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length && list[j].startFrame < clipEndFrame(list[i]); j += 1) {
        const a = list[i]
        const b = list[j]
        if (!moved.has(a.id) && !moved.has(b.id)) continue
        for (const lane of ['video', 'audio'] as const) {
          if (clipConflictsLane(a, assetOf(project, a), lane) && clipConflictsLane(b, assetOf(project, b), lane)) {
            return `「${nameOf(project, a)}」和「${nameOf(project, b)}」`
          }
        }
      }
    }
  }
  return null
}

// A book has a single playback boundary even when every printed mark, page
// and light is a separate clip. Never ripple the siblings as camera effects.
export function bookMembers(timeline:Timeline, bar:Clip) {
  const group=bar.element?.node?.group
  return group ? timeline.clips.filter(c=>c.effect?.id===BOOK_EFFECT_ID&&c.element?.node?.group===group) : [bar]
}
export function bookRoot(timeline:Timeline, clip:Clip) {
  const members=bookMembers(timeline,clip)
  return members.find(c=>c.element?.node?.key==='bk-desk' && !c.inFrame)
    ?? members.find(c=>c.sound) ?? members.find(c=>!c.inFrame) ?? clip
}
const isLocal=(k:string)=>/^obj[A-Z]/.test(k)
const sharedValues=(values:MotionValues)=>Object.fromEntries(Object.entries(values).filter(([k])=>!isLocal(k)))
const ownValues=(values:MotionValues)=>Object.fromEntries(Object.entries(values).filter(([k])=>isLocal(k)))
const textKeys=new Set(['flips','title','subtitle','author','chapter','caption','leftTitle','leftText','toc','font','material','foil','paper'])
const clockKeys=new Set(['flips','coverSec','openSec','pushSec','flipSec','lead'])

/** Keep edited instances, deleted parts, trims, track order and object keys.
 * A new flip has its own recto, verso and ink clips. Extra keys must not
 * silently fall back to uneditable drawings in EffectMembers. */
export function updateBookParts(timeline:Timeline,bar:Clip,parameters:MotionValues,
  frames:number,redraw:boolean,aspect:number,project:Project):Timeline {
  const peers=bookMembers(timeline,bar)
  const group=bar.element?.node?.group
  const ids=new Set(peers.map(c=>c.id))
  const shared=sharedValues(parameters)
  const before=bar.element?.totalFrames??clipDurationFrames(bar)
  const def=effectAssetById(BOOK_EFFECT_ID)!
  const values=mergeEffectParams(def,shared)
  const specs=group&&redraw?bookElements(values,frames/project.fps,project.width/project.height,aspect):[]
  const descriptors=new Map(specs.map((n,i)=>[n.key,{n,i}]))
  const oldKeys=new Set(group?objectKeys(bar.element!.node!.keys):[])
  const keys=packObjectKeys([...descriptors.keys()])
  const removed=new Set<string>()
  const newParts:Clip[]=[]
  const tracks=[...timeline.tracks]
  const baseParams=Object.fromEntries(Object.entries(bar.paramTracks??{}).filter(([k])=>!isLocal(k)))
  const rebuild=descriptors.size>0
  const clips:Clip[]=[]
  for(const c of timeline.clips){
    if(!ids.has(c.id)){clips.push(c);continue}
    const n=c.element?.node
    const spec=n?descriptors.get(n.key):undefined
    if(n&&rebuild&&!spec){removed.add(c.id);continue}
    // A user trim is a separate edit. Resize only tails which followed the
    // previous end, and leave a moved layer at the position chosen by the user.
    const end=c.outFrame===before ? Math.max(c.inFrame+1,frames) : c.outFrame
    const params={...shared,...ownValues(c.effect?.params??{})}
    const current:Clip={...c,outFrame:end,effect:{...c.effect!,durationFrames:frames,params}}
    if(end<c.outFrame)current.paramTracks=shiftParamTracks(c.paramTracks,0,end-c.inFrame)
    if(n&&c.element) {
      current.element={...c.element,totalFrames:frames}
      if(spec){
        const item=spec.n
        current.element.node={...n,keys,order:spec.i,text:item.text,color:item.color}
        current.element.label=item.name.slice(0,100)
      }
    }
    clips.push(current)
  }
  if(rebuild){
    for(const [key,{n,i}] of descriptors){
      if(oldKeys.has(key))continue // deleted by the user
      const track=createTrack('video','')
      const previous=clips.filter(c=>c.element?.node?.group===group&&(c.element?.node?.order??-1)<i)
        .sort((a,b)=>b.element!.node!.order-a.element!.node!.order)[0]
      const index=tracks.findIndex(t=>t.id===(previous??bar).trackId)
      tracks.splice(Math.max(0,index),0,track)
      const fresh:Clip={id:createId('clip'),assetId:bar.assetId,trackId:track.id,
        startFrame:Math.max(0,bar.startFrame-bar.inFrame),inFrame:0,outFrame:frames,volume:1,opacity:1,
        hasVideo:true,hasAudio:false,effect:{...bar.effect!,durationFrames:frames,params:{...shared}},
        ...(Object.keys(baseParams).length?{paramTracks:baseParams}:{}),
        element:{label:n.name.slice(0,100),totalFrames:frames,
          node:{key,kind:n.kind,group:group!,order:i,keys,text:n.text,color:n.color}}}
      newParts.push(fresh)
      clips.push(fresh)
    }
  }
  const byId=new Map(clips.map(c=>[c.id,c]))
  const unused=new Set(peers.filter(c=>removed.has(c.id)).map(c=>c.trackId))
  for(const c of clips)unused.delete(c.trackId)
  const keptTracks=tracks.filter(t=>!unused.has(t.id)||t.locked||t.fxHidden||t.muted||t.solo||t.role||!/^V\d+$/.test(t.name))
  const trackIds=new Set(keptTracks.map(t=>t.id))
  const filmEdits=timeline.filmEdits?.map(edit=>{
    const base=edit.items.find(e=>ids.has(e.id))
    if(!base)return edit
    const items=edit.items.filter(e=>!removed.has(e.id)).map(e=>{
      const c=byId.get(e.id)
      return c&&ids.has(c.id)?{...e,startFrame:c.startFrame,endFrame:clipEndFrame(c)}:e
    })
    return {...edit,tracks:[...edit.tracks.filter(id=>trackIds.has(id)),...newParts.map(c=>c.trackId)],
      items:[...items,...newParts.map(c=>({...base,id:c.id,assetId:c.assetId,startFrame:c.startFrame,endFrame:clipEndFrame(c)}))]}
  })
  const filmSources=timeline.filmSources?.map(row=>row.clips.some(e=>ids.has(e.id))?
    {...row,clips:[...row.clips.filter(e=>!removed.has(e.id)),...newParts.map(c=>({id:c.id,assetId:c.assetId}))]}:row)
  return syncTimelineTracks({...timeline,clips,filmSources,filmEdits,tracks:normalizeTrackLayout(keptTracks)})
}

export function bookHasStill(project:Project,timeline:Timeline,bar:Clip) {
  const clip=pictureUnder(project,timeline,bookRoot(timeline,bar))
  return Boolean(clip && isStill(project,clip))
}

export function applyBookParameters(project:Project,timeline:Timeline,source:Clip,target:Clip,clips:Clip[],keys:string[]){
  const clock=keys.some(k=>clockKeys.has(k)), redraw=keys.some(k=>textKeys.has(k))
  if(!clock&&!redraw)return {project:mapTimeline(project,timeline.id,t=>({...t,clips}))}
  const bar=bookRoot(timeline,source)
  const picture=pictureUnder(project,timeline,bar)
  const still=picture && isStill(project,picture) ? picture : undefined
  const asset=picture && assetOf(project,picture)
  const aspect=asset?.width&&asset?.height ? asset.width/asset.height : project.width/project.height
  const params=target.effect?.params??{}
  let assets=project.assets
  let frames=bar.element?.totalFrames??clipDurationFrames(bar)
  let filmEdits=timeline.filmEdits
  if(keys.includes('lead')&&!still&&params.lead!==undefined){
    return {status:'这段书本开场没有首帧定格，请在带定格的开场上调整提前开播'}
  }
  if(clock&&still){
    const at=clipEndFrame(still)
    const video=timeline.clips.find(c=>c.trackId===still.trackId&&c.startFrame===at&&isPicture(project,c)&&!isStill(project,c))
    if(!video)return {status:'定格与正片已分开，接好后再改开播时间'}
    const seconds=bookTimeline(params)
    const duration=Math.max(1,Math.round(seconds.playAt*project.fps))
    const delta=duration-clipDurationFrames(still)
    if(delta!==0){
      const skip=new Set([...bookMembers(timeline,bar).map(c=>c.id),still.id])
      const rip=rippleClips(project,{...timeline,clips},at,delta,video.trackId,skip)
      if(rip.locked.length||timeline.tracks.find(t=>t.id===video.trackId)?.locked){
        return {status:'开播时间会移动锁定轨道上的片段，解锁后再调'}
      }
      frames+=delta
      if(frames<Math.ceil(seconds.pushEnd*project.fps))return {status:'可用正片时长不足，请先延长书本片段'}
      clips=rip.clips.map(c=>c.id===still.id?{...c,outFrame:c.inFrame+duration}:c)
      if(delta<0&&laneClash(project,clips,rip.moved))return {status:'改短定格会与已有片段重叠，请先移开冲突片段'}
      assets=assets.map(a=>a.id===still.assetId?{...a,durationFrames:duration,durationSec:duration/project.fps}:a)
      filmEdits=shiftFilmEdits(timeline,at,delta,rip.moved)
    }
  }
  const updated=updateBookParts({...timeline,clips,filmEdits},bar,params,frames,redraw,aspect,project)
  return {project:mapTimeline({...project,assets},timeline.id,()=>updated)}
}
