import {
  clipEndFrame, createId, findDetachedAudioClips, findSourceVideoClip,
  remapFrame, removedSpansOf, rippleTracks, sliceAudioFades,
  type Asset, type Clip, type Timeline
} from '@kb/project-schema'
import type { FrameRange } from './talkingCuts'

type Slice = (clip: Clip, from: number, to: number, asset?: Asset) => Clip
type Edit = { ok: true; timeline: Timeline; ids: string[]; rippled: number; lockedOut: number; head: number }
  | { ok: false; message: string }

/** Rebuild a source and its detached tracks in the same time domain. A
 * detached voice spanning a cut must skip the deleted samples, even when it
 * was previously trimmed to a different length than the picture. */
export function talkingRipple(
  timeline: Timeline, clip: Clip, keeps: FrameRange[], assets: Asset[], slice: Slice,
  ripple: 'track' | 'timeline', head: number, strictSync = false
): Edit {
  const spans = removedSpansOf(clip, keeps)
  const shift = (frame: number) => remapFrame(frame, spans)
  const parent = findSourceVideoClip(clip, timeline.clips)
  const original = parent ?? clip
  const group = new Set([clip.id])
  if (ripple === 'timeline') {
    group.add(original.id)
    for (const partner of findDetachedAudioClips(original, timeline.clips)) {
      if (partner.detachedFromClipId || !original.hasAudio) group.add(partner.id)
    }
  }
  const locked = new Set(timeline.tracks.filter(t => t.locked).map(t => t.id))
  const mapped = new Map<string, Clip[]>()
  const other: Clip[] = []
  const assetOf = new Map(assets.map(a => [a.id, a]))
  for (const item of timeline.clips) {
    const end = clipEndFrame(item)
    if (locked.has(item.trackId) && (group.has(item.id) ||
        (ripple === 'timeline' && strictSync && end > spans[0].from && item.subtitleSourceClipId && group.has(item.subtitleSourceClipId)))) {
      return { ok: false, message: '关联的音画或字幕轨道已锁定，请解锁后重试' }
    }
    if (!group.has(item.id)) {
      if (item.trackId === clip.trackId && item.startFrame >= clipEndFrame(clip)) {
        other.push({ ...item, startFrame: shift(item.startFrame) })
      } else other.push(item)
      continue
    }
    const pieces: Clip[] = []
    let cursor = item.startFrame
    function add(from: number, to: number) {
      if (to <= from) return
      const first = item.inFrame + from - item.startFrame
      const last = first + to - from
      const part = slice(item, first, last, assetOf.get(item.assetId))
      pieces.push({
        ...part, startFrame: shift(from), id: pieces.length ? createId('clip') : item.id,
        splitOrigin: item.splitOrigin ?? item.id, audio: sliceAudioFades(item, first - item.inFrame, last - first),
        transitionIn: pieces.length ? undefined : item.transitionIn, transitionOut: undefined
      })
    }
    for (const span of spans) {
      if (span.to <= cursor) continue
      if (span.from >= end) break
      add(cursor, Math.min(end, span.from))
      cursor = Math.max(cursor, span.to)
    }
    add(cursor, end)
    if (pieces.length) pieces[pieces.length-1].transitionOut = item.transitionOut
    mapped.set(item.id, pieces)
  }
  function sourceFor(sourceId: string, item: Clip): string | undefined {
    const sources = mapped.get(sourceId)
    if (!sources) return sourceId
    let best: Clip | undefined, max = 0
    for (const p of sources) {
      const overlap = Math.min(clipEndFrame(p), clipEndFrame(item)) - Math.max(p.startFrame, item.startFrame)
      if (overlap > max) { best = p; max = overlap }
    }
    return best?.id
  }
  const follow = rippleTracks(timeline, other, clip.trackId, ripple === 'timeline' ? spans : [])
  const byId = new Map(follow.clips.map(c => [c.id,c]))
  const clips: Clip[] = []
  for (const prev of timeline.clips) {
    const shifted = byId.get(prev.id)
    const pieces = mapped.get(prev.id) ?? (shifted ? [shifted] : [])
    for (const item of pieces) {
      if (locked.has(item.trackId)) { clips.push(item); continue }
      if (item.detachedFromClipId && mapped.has(item.detachedFromClipId)) {
        clips.push({ ...item, detachedFromClipId: sourceFor(item.detachedFromClipId,item) })
      } else if (item.subtitleSourceClipId && mapped.has(item.subtitleSourceClipId)) {
        clips.push({ ...item, subtitleSourceClipId: sourceFor(item.subtitleSourceClipId,item) })
      } else clips.push(item)
    }
  }
  const surviving = new Set(clips.map(c=>c.id))
  const idsFor = (id: string): string[] => mapped.get(id)?.map(p=>p.id) ?? (surviving.has(id) ? [id] : [])
  const remap = ripple === 'timeline' ? shift : (f:number) => f
  const styleRuns = timeline.styleRuns?.map(run => ({
    ...run, from: remap(run.from), to: remap(run.to), clips: run.clips.flatMap(idsFor)
  })).filter(run=>run.to>run.from && run.clips.length)
  const filmSources = timeline.filmSources?.map(s=>({
    ...s, clips: s.clips.flatMap(c=>idsFor(c.id).map(id=>({...c,id})))
  })).filter(s=>s.clips.length)
  const all = new Map(clips.map(c=>[c.id,c]))
  const filmEdits = timeline.filmEdits?.map(e=>({
    ...e, startFrame:remap(e.startFrame), endFrame:remap(e.endFrame),
    anchors:e.anchors.flatMap(idsFor), sources:e.sources.flatMap(idsFor),
    bindings:e.bindings?.flatMap(b=>idsFor(b.id).map(id=>{
      const c=all.get(id)!
      return {...b,id, inFrame:c.inFrame, outFrame:c.outFrame, startFrame:c.startFrame}
    })),
    items:e.items.flatMap(i=>idsFor(i.id).map(id=>{
      const c=all.get(id)!
      return {...i,id,startFrame:c.startFrame,endFrame:clipEndFrame(c)}
    })),
    shots:e.shots.map(s=>({...s,frame:remap(s.frame)}))
  })).filter(e=>e.endFrame>e.startFrame)
  return {
    ok: true, timeline: { ...timeline, clips, styleRuns, filmSources, filmEdits },
    ids: idsFor(clip.id), rippled: follow.rippled + group.size-1, lockedOut:follow.lockedOut, head:shift(head)
  }
}
