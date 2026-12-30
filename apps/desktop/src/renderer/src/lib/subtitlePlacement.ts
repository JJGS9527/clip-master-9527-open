import {
  clipEndFrame, createId, insertTrackOfKind, mapTimeline, syncTimelineTracks,
  type Asset, type Clip, type Project, type Timeline, type Track
} from '@kb/project-schema'

export type SubtitleCue = { sourceClipId?: string; text: string; startFrame: number; durationFrames: number }
export type SubtitleDestination = {
  timelineId?: string
  trackId?: string
  newTrackIfBusy?: boolean
  label?: string
  /** Only the matching, unlocked subtitle clips are replaced, in the same commit. */
  replaceClipIds?: string[]
  params?: NonNullable<Clip['subtitle']>['params']
}
type Lane = { track: Track; end: number; existing: Clip[]; cursor: number }
type Plan =
  | { error: string }
  | { project: Project; timeline: Timeline; clips: Clip[]; newTracks: number }

function fits(lane: Lane, cue: SubtitleCue): boolean {
  if (lane.end > cue.startFrame) return false
  while (lane.cursor < lane.existing.length && clipEndFrame(lane.existing[lane.cursor]) <= cue.startFrame) lane.cursor++
  const next = lane.existing[lane.cursor]
  return !next || next.startFrame >= cue.startFrame + cue.durationFrames
}

/** A transcription is already synchronized to speech. Never shift cues to dodge other text.
 * Work on a snapshot so a failed destination check cannot leave a track or half a transcript.
 */
export function planSubtitlePlacement(project: Project, input: SubtitleCue[], options: SubtitleDestination = {}): Plan {
  const timeline = project.timelines.find(t => t.id === (options.timelineId ?? project.activeTimelineId))
  if (!timeline) return { error: '目标时间线不存在或已被删除，未写入字幕' }
  const track = timeline.tracks.find(t => t.id === options.trackId)
  if (options.trackId !== undefined && track?.kind !== 'subtitle') return { error: '目标字幕轨不属于这条时间线或已被删除' }
  if (track?.locked) return { error: '字幕轨已锁定' }
  const cues = input.map(c => ({
    text: c.text.trim(), sourceClipId: c.sourceClipId,
    startFrame: Math.max(0, Math.round(c.startFrame)),
    durationFrames: Math.max(1, Math.floor(c.durationFrames))
  })).sort((a,b) => a.startFrame - b.startFrame)
  if (!cues.length) return { error: '没有可以放的字幕' }
  if (cues.some(c => !c.text || !Number.isSafeInteger(c.startFrame + c.durationFrames))) {
    return { error: '字幕文案为空或时间无效，未写入字幕' }
  }
  const toRemove = new Set(options.replaceClipIds ?? [])
  const existing = timeline.clips.filter(c => !toRemove.has(c.id))
  if (toRemove.size && (!track || !timeline.clips.every(c => !toRemove.has(c.id) || c.trackId === track.id) ||
    timeline.clips.length - existing.length !== toRemove.size)) {
    return { error: '待替换的字幕已移除或不在目标字幕轨上，未改动原字幕' }
  }
  const candidates = timeline.tracks.filter(t => t.kind === 'subtitle' && !t.locked && !t.muted && t !== track)
  if (track && !options.newTrackIfBusy) candidates.length = 0
  if (track) candidates.unshift(track)
  const groups = new Map<string,Clip[]>(candidates.map(t => [t.id, []]))
  for (const c of existing) groups.get(c.trackId)?.push(c)
  const lanes: Lane[] = candidates.map(track => ({
    track, existing: groups.get(track.id)!.sort((a,b) => a.startFrame - b.startFrame), cursor: 0, end: 0
  }))
  // Prefer a single lane for a whole batch even when there is other text between cues.
  const free = lanes.find(l => {
    const probe = { ...l }
    return cues.every(c => fits(probe, c))
  })
  if (free) lanes.unshift(...lanes.splice(lanes.indexOf(free), 1))
  let tracks = timeline.tracks
  const clips: Clip[] = [], assets: Asset[] = []
  for (const cue of cues) {
    let lane = lanes.find(l => fits(l,cue))
    if (!lane) {
      if (track && !options.newTrackIfBusy) return { error: '指定字幕轨在该时间已有内容，请另选轨道或允许自动分轨' }
      const inserted = insertTrackOfKind(tracks,'subtitle')
      tracks = inserted.tracks
      lane = { track: inserted.track, end: 0, existing: [], cursor: 0 }
      lanes.push(lane)
    }
    lane.end = cue.startFrame + cue.durationFrames
    const asset: Asset = {
      id: createId('asset'), path: 'kb-caption:' + createId('cap'), name: cue.text,
      kind: 'subtitle', durationFrames: cue.durationFrames, durationSec: cue.durationFrames / project.fps, hasAudio: false
    }
    assets.push(asset)
    clips.push({
      id: createId('clip'), assetId: asset.id, trackId: lane.track.id, startFrame: cue.startFrame,
      inFrame: 0, outFrame: cue.durationFrames, volume: 1, opacity: 1, hasVideo: true, hasAudio: false,
      ...(cue.sourceClipId ? { subtitleSourceClipId: cue.sourceClipId } : {}),
      ...(options.params ? { subtitle: { id: 'caption', params: { ...options.params } } } : {})
    })
  }
  return {
    project: mapTimeline({ ...project, assets: [...project.assets, ...assets] }, timeline.id, item =>
      syncTimelineTracks({ ...item, tracks, clips: [...existing, ...clips] })),
    timeline, clips, newTracks: tracks.length - timeline.tracks.length
  }
}

/** Fill holes on repeat runs. Edited caption text and unrelated title tracks
 * are independent of transcription coverage. Group by the source clip. */
export function missingSubtitleCues(timeline:Timeline,cues:SubtitleCue[]):SubtitleCue[] {
  const ends=new Map<string, {start:number; end:number}[]>()
  for(const clip of timeline.clips) {
    if(!clip.subtitleSourceClipId) continue
    const list=ends.get(clip.subtitleSourceClipId) ?? []
    list.push({start:clip.startFrame,end:clipEndFrame(clip)})
    ends.set(clip.subtitleSourceClipId,list)
  }
  if(!ends.size)return cues
  for(const list of ends.values()) {
    list.sort((a,b)=>a.start-b.start)
    for(let i=1;i<list.length;i++)list[i].end=Math.max(list[i].end,list[i-1].end)
  }
  return cues.filter(c=>{
    const list=ends.get(c.sourceClipId??'')
    if(!list)return true
    const middle=c.startFrame+Math.floor(c.durationFrames/2)
    let lo=0,hi=list.length
    while(lo<hi){
      const m=(lo+hi)>>>1
      if(list[m].start<=middle)lo=m+1
      else hi=m
    }
    return !lo || list[lo-1].end<=middle
  })
}
