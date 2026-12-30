import {
  clipEndFrame, createId, createTrack, getTimeline, mapTimeline, objectKeys, syncTimelineTracks,
  type Asset, type Clip, type Project, type Timeline
} from '@kb/project-schema'
import { expandTimeline } from './elementExpansion'
import { packGeneratedLayers } from './elementLanes'

type Intro = NonNullable<Clip['matchIntro']>
type Picture = Clip & { motion: NonNullable<Clip['motion']> }

export function introOwner(c: Clip): Intro | undefined {
  const ref = c.matchIntro
  return ref && (!ref.memberId || ref.memberId === c.id) ? ref : undefined
}

/** A copy belongs to the user. Never remove it while updating its source. */
export function prepareMatchEdit(source: Timeline, pick: Clip) {
  const ref = introOwner(pick)
  if (!ref) throw Error('这个片段是独立副本，请选原片头中的任意元素，或单独修改副本的参数')
  const owned = source.clips.filter(c => introOwner(c)?.id === ref.id)
  const locked = new Set(source.tracks.filter(t => t.locked).map(t => t.id))
  if (owned.some(c => locked.has(c.trackId))) throw Error('有片头元素或音效所在的轨道已锁定，请解锁后再调整整组')
  const visuals = owned.filter(c => c.matchIntro?.role === 'picture' && c.motion) as Picture[]
  const sound = owned.find(c => c.matchIntro?.role === 'sound')
  const root = visuals.find(c => c.id === ref.id) ?? visuals[0]
  if (!root) throw Error('没有找到这条片头的画面片段')
  const starts = visuals.map(c => c.startFrame - c.inFrame).sort((a,b) => a-b)
  const startFrame = Math.max(0, starts[Math.floor(starts.length / 2)])
  const frames = root.element?.totalFrames ?? root.motion.durationFrames ?? root.outFrame - root.inFrame
  const originalLane = source.tracks.find(t => t.id === ref.trackId)
  const trackId = originalLane?.id ?? root.trackId
  if (locked.has(trackId)) throw Error('片头起始轨道已锁定')
  const params = Object.fromEntries(Object.entries(root.motion.params ?? {}).filter(([k]) => !k.startsWith('obj')))
  const base: Clip = {
    id: ref.id, matchIntro: { ...ref, memberId:ref.id, role:'picture', trackId }, trackId,
    assetId:root.assetId, hasAudio:false, hasVideo:true, opacity:1, volume:1,
    startFrame, inFrame:0, outFrame:frames, motion:{ ...root.motion, durationFrames:frames, params }
  }
  const removed = new Set(owned.map(c => c.id))
  const clips = source.clips.filter(c => !removed.has(c.id))
  const ids = (items: string[]) => [...new Set(items.map(id => removed.has(id) ? base.id : id))]
  const timeline: Timeline = {
    ...source, clips:[...clips, base],
    styleRuns: source.styleRuns?.map(run => ({ ...run, clips:ids(run.clips) })),
    filmSources: source.filmSources?.map(row => ({
      ...row, clips:row.clips.filter(c => !removed.has(c.id) || c.id === root.id)
        .map(c => c.id === root.id ? {...c,id:base.id} : c)
    })),
    filmEdits: source.filmEdits?.map(edit => ({
      ...edit, items:edit.items.filter(c => !removed.has(c.id) || c.id === root.id)
        .map(c => c.id === root.id ? {...c,id:base.id,startFrame,endFrame:startFrame+frames} : c)
    }))
  }
  return { base, visuals, sound, timeline }
}
export type MatchEdit = ReturnType<typeof prepareMatchEdit>

/** Sound used to stop when the very first drawing ended. It is now a separate
 * full-length audio clip on a free lane, using the same edit id as the intro. */
export function layIntroSound(project: Project, timelineId: string, intro: Clip,
  sound: NonNullable<Clip['sound']>, previous?: Clip): { project:Project, id:string } {
  const timeline = getTimeline(project,timelineId)
  const end = clipEndFrame(intro)
  const free = (id: string) => !timeline.clips.some(c =>
    c.trackId === id && c.startFrame < end && clipEndFrame(c) > intro.startFrame)
  const lanes = timeline.tracks.filter(t => t.kind === 'audio' && !t.locked && !t.muted && !t.solo && !t.role && free(t.id))
  const lane = lanes.find(t => t.id === previous?.trackId) ?? lanes[0] ?? createTrack('audio','')
  const tracks = lanes.length ? timeline.tracks : [...timeline.tracks,lane]
  const frames = end - intro.startFrame
  const asset: Asset = project.assets.find(a => a.path === sound.path && a.kind === 'audio') ?? {
    id:createId('asset'), path:sound.path, name:'同词快切 · 切换声', kind:'audio', hasAudio:true,
    durationSec:sound.durationSec, durationFrames:frames
  }
  const id = previous?.id ?? createId('clip')
  const clip: Clip = {
    volume:1, opacity:1, ...previous, id, assetId:asset.id, trackId:lane.id, hasVideo:false, hasAudio:true,
    startFrame:intro.startFrame, inFrame:0, outFrame:frames,
    matchIntro:{ ...intro.matchIntro!, role:'sound', memberId:id }
  }
  const assets = project.assets.includes(asset) ? project.assets : [...project.assets,asset]
  const result = mapTimeline({...project,assets},timelineId,t =>
    syncTimelineTracks({...t,tracks,clips:[...t.clips,clip]}))
  return {project:result,id}
}

function keyOf(c: Clip) { return (c.element?.part ?? '') + '/' + (c.element?.node?.key ?? '') }

/** Rebuild the requested page layout in memory. Restore individual edits using
 * the page and drawing identity, so re-timing does not reset a caption, its
 * keyframes, a hidden shape or a user's position change. */
export function rebuildMatchEdit(project: Project, edit: MatchEdit) {
  const { base, visuals } = edit
  const tid = edit.timeline.id
  const timeline = getTimeline(project, tid)
  const pages = expandTimeline(project, timeline, new Set([base.id]))
  const ids = new Set(pages.changes.flatMap(c => c.elements))
  if (!ids.size) throw Error(pages.skipped[0] ?? '没有生成片头分镜')
  const result = expandTimeline(pages.project, getTimeline(pages.project, tid), ids, true)
  if (result.skipped.length) throw Error(result.skipped[0])
  const prior = { ...timeline, clips:timeline.clips.filter(c => c.id !== base.id) }
  const fresh = packGeneratedLayers(getTimeline(result.project, tid), prior)
  const old = new Map(visuals.map(c => [keyOf(c), c]))
  const pagesBefore = new Map<string, Set<string>>()
  for (const c of visuals) {
    const el = c.element
    if (el?.part && el.node && !pagesBefore.has(el.part)) pagesBefore.set(el.part, new Set(objectKeys(el.node.keys)))
  }
  const remaps = new Map<string, string>()
  const removed = new Set<string>()
  const clips: Clip[] = []
  const updated = new Set<string>()
  for (const clip of fresh.clips) {
    const ref = introOwner(clip)
    if (ref?.id !== base.id || ref.role !== 'picture') { clips.push(clip); continue }
    const prev = old.get(keyOf(clip))
    const el = clip.element
    if (!prev || !el || !clip.motion) {
      if (!prev && el?.part && el.node && pagesBefore.get(el.part)?.has(el.node.key) && clip.id !== base.id) {
        removed.add(clip.id) // This drawing had been deleted by the user.
      } else clips.push(clip)
      continue
    }
    const params = { ...clip.motion.params }
    const defaults = base.motion?.params ?? {}
    for (const [key, value] of Object.entries(prev.motion.params ?? {})) {
      if (key.startsWith('obj') || defaults[key] !== value) params[key] = value
    }
    const id = prev.id === base.id || clip.id === base.id ? clip.id : prev.id
    if (clip.id !== id) remaps.set(clip.id, id)
    const range = prev.element?.sampleRange
    const shifted = prev.startFrame - prev.inFrame - base.startFrame
    const head = range ? prev.inFrame - range[0] : 0
    const tail = range ? prev.outFrame - range[1] : 0
    const inFrame = Math.max(0, clip.inFrame + head)
    const outFrame = Math.max(inFrame + 1, clip.outFrame + tail)
    const moved = prev.element?.layoutTrackId && prev.trackId !== prev.element.layoutTrackId
    const trackId = moved && fresh.tracks.some(t => t.id === prev.trackId) ? prev.trackId : clip.trackId
    const next: Clip = {
      ...prev, ...clip, id, trackId, inFrame, outFrame, matchIntro:{ ...ref, memberId:id },
      startFrame:Math.max(0, clip.startFrame + shifted + inFrame - clip.inFrame),
      opacity:prev.opacity, volume:prev.volume, markers:prev.markers,
      paramTracks:prev.paramTracks, motion:{ ...clip.motion, params }
    }
    if (moved || shifted || head || tail) updated.add(id)
    clips.push(next)
  }
  for (const c of clips) if (updated.has(c.id) && clips.some(other => c !== other &&
    other.trackId === c.trackId && other.hasVideo && other.startFrame < clipEndFrame(c) && c.startFrame < clipEndFrame(other))) {
    throw Error('保留手动调整后有两个片段会重叠，未修改。请先移开「' + (c.element?.label ?? c.id) + '」')
  }
  const idOf = (id:string) => remaps.get(id) ?? id
  const lookup = new Map(clips.map(c => [c.id,c]))
  const keep = (row:{id:string}) => !removed.has(row.id)
  const after = syncTimelineTracks({
    ...fresh, clips,
    styleRuns:fresh.styleRuns?.map(row => ({...row,clips:row.clips.filter(id => !removed.has(id)).map(idOf)})),
    filmSources:fresh.filmSources?.map(row => ({
      ...row, clips:row.clips.filter(keep).map(e => ({...e,id:idOf(e.id)}))
    })),
    filmEdits:fresh.filmEdits?.map(row => ({
      ...row, items:row.items.filter(keep).map(e => {
        const c = lookup.get(idOf(e.id))
        return c ? {...e,id:c.id,startFrame:c.startFrame,endFrame:clipEndFrame(c)} : e
      })
    }))
  })
  return mapTimeline(result.project,tid,() => after)
}
