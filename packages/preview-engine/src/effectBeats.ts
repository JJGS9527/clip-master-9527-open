import { clipDurationFrames, type Clip, type Timeline } from '@kb/project-schema'

// The inspector, AI description and renderer must use the same list.
const beatEffects = new Set([
  'fx-mask-beats', 'fx-split-beat-layer-flash', 'fx-split-angular-sweep', 'fx-split-circle-open',
  'fx-split-pull-cards', 'fx-split-doc-stack', 'fx-split-card-scale', 'fx-split-cursor-click',
  'fx-split-slide-cards', 'fx-split-strip-slide', 'fx-split-diag-mask'
])

export function usesBeatTrack(effectId: string | null | undefined): boolean {
  return !!effectId && beatEffects.has(effectId)
}

export function effectBeats(timeline: Timeline, clip: Clip, trackId: string, fps: number): number[] {
  if (!trackId || !Number.isFinite(fps) || fps <= 0) return []
  // The effect clock stays anchored to its original start after a shot split
  // or left trim. Include the beat immediately preceding the new in-point.
  const origin = clip.startFrame - (clip.element ? clip.inFrame : 0)
  const end = origin + (clip.element?.totalFrames ?? clipDurationFrames(clip))
  const frames = new Set<number>()
  for (const other of timeline.clips) {
    if (other.trackId !== trackId || !other.markers?.length) continue
    const duration = clipDurationFrames(other)
    for (const marker of other.markers) {
      if (marker.frame < 0 || marker.frame >= duration) continue
      const absolute = other.startFrame + marker.frame
      if (absolute >= origin && absolute < end) frames.add(absolute - origin)
    }
  }
  return [...frames].sort((a,b) => a-b).map(frame => frame / fps)
}
