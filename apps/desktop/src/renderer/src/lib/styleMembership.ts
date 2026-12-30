import type { Clip, Timeline } from '@kb/project-schema'

// Expansion replaces a generated clip with editable children. A user paste is
// independent and deliberately never passes through this function.
export function expandedStyleRuns(timeline: Timeline, children: Map<string, Clip[]>) {
  if (!timeline.styleRuns?.length || !children.size) return timeline.styleRuns
  const existing = new Set(timeline.tracks.map(t => t.id))
  return timeline.styleRuns.map(run => {
    if (!run.clips.some(id => children.has(id))) return run
    const clips = new Set(run.clips)
    const tracks = new Set(run.tracks)
    for (const id of run.clips) {
      for (const clip of children.get(id) ?? []) {
        clips.add(clip.id)
        if (!existing.has(clip.trackId)) tracks.add(clip.trackId)
      }
    }
    return { ...run, clips: [...clips], tracks: [...tracks] }
  })
}
