import {
  clipEndFrame, getTimeline, mapTimeline, removeTrackFromTimeline, syncTimelineTracks
} from '@kb/project-schema'
import { pruneOrphanTransitions, toolEditor as useEditor } from '../store'
import { markHistory } from './history'

export function overlappingRuns(timelineId: string, from: number, to: number) {
  const timeline = getTimeline(useEditor.getState().project, timelineId)
  return (timeline.styleRuns ?? []).filter(run => run.from < to && from < run.to)
}

export function rememberStyleRun(timelineId: string, from: number, to: number, clips: string[], tracks: string[]) {
  if (!clips.length && !tracks.length) return
  const project = useEditor.getState().project
  const run = { from, to, clips: [...new Set(clips)], tracks: [...new Set(tracks)] }
  // Commit alongside the edit. Undoing the last edit must not just erase its provenance.
  useEditor.setState({ project: mapTimeline(project, timelineId, t => ({
    ...t, styleRuns: [...(t.styleRuns ?? []), run]
  })) })
}

export function clearGeneratedRuns(timelineId: string, from: number, to: number, legacy?: ReadonlySet<string>, keepClipId?: string): number {
  if (to <= from) return 0
  const state = useEditor.getState()
  const timeline = getTimeline(state.project, timelineId)
  const runs = new Set(overlappingRuns(timelineId, from, to))
  const ids = new Set([...runs].flatMap(run => run.clips))
  // Old projects had no ownership list. Only the existing known base effects
  // can be recognized reliably. Never infer ownership from track or time alone.
  if (!timeline.styleRuns && legacy) {
    for (const c of timeline.clips) {
      if (c.effect && legacy.has(c.effect.id) && c.startFrame < to && from < clipEndFrame(c)) ids.add(c.id)
    }
  }
  // A generated cut selected as the host is now a source in its own right.
  if (keepClipId) ids.delete(keepClipId)
  if (!ids.size && !runs.size) return 0
  const locked = new Set(timeline.tracks.filter(t => t.locked).map(t => t.id))
  if (timeline.clips.some(c => ids.has(c.id) && locked.has(c.trackId))) {
    throw new Error('原风格包含锁定轨道上的片段，请先解锁再移除或换风格。已保留整组片段。')
  }

  const clips = timeline.clips.filter(c => !ids.has(c.id))
  const used = new Set(clips.map(c => c.trackId))
  const remaining = (timeline.styleRuns ?? []).filter(run => !runs.has(run))
  let next = syncTimelineTracks({ ...timeline, clips, styleRuns: timeline.styleRuns ? remaining : undefined })
  for (const track of new Set([...runs].flatMap(run => run.tracks))) {
    if (locked.has(track) || used.has(track) || !next.tracks.some(t => t.id === track)) continue
    next = removeTrackFromTimeline(next, track) ?? next
  }
  const result = pruneOrphanTransitions(mapTimeline(state.project, timelineId, () => next), timelineId)
  markHistory('移除整片风格')
  useEditor.setState({
    project: result.project,
    selectedClipId: state.selectedClipId && ids.has(state.selectedClipId) ? null : state.selectedClipId,
    selectedClipIds: state.selectedClipIds.filter(id => !ids.has(id)),
    selectedTransition: state.selectedTransition && ids.has(state.selectedTransition.clipId) ? null : state.selectedTransition,
    selectedTrackId: timeline.tracks.some(t => t.id === state.selectedTrackId) && !next.tracks.some(t => t.id === state.selectedTrackId)
      ? null : state.selectedTrackId
  })
  return timeline.clips.length - clips.length
}
