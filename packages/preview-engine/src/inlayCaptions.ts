import { clipEndFrame, clipIsPreviewHidden, type Asset, type Clip, type Track } from '@kb/project-schema'
import type { MotionValues } from './motionParams'

type Entry = { start: number; end: number; text: string; priority: number }
type Segment = { from: number; end: number; text: string }

/** Resolve overlapping captions once. Rendering a seek or an export never depends
 * on the order in which the player visited earlier frames. */
export function inlayCaptions(
  clips: Clip[],
  tracks: Track[],
  fps: number,
  assetOf: (id: string) => Asset | undefined,
  visible: (track: Track) => boolean
) {
  const layers = new Map(tracks.map((track, priority) => [track.id, { track, priority }]))
  const events = new Map<number, { open: Entry[]; close: Entry[] }>()
  function at(frame: number) {
    let e = events.get(frame)
    if (!e) {
      e = { open: [], close: [] }
      events.set(frame, e)
    }
    return e
  }
  for (const clip of clips) {
    if (!clip.hasVideo || clip.hidden) continue
    const layer = layers.get(clip.trackId)
    if (!layer || !visible(layer.track)) continue
    const asset = assetOf(clip.assetId)
    if (!asset?.path.startsWith('kb-caption:') || clipIsPreviewHidden(clip, layer.track, asset)) continue
    const end = clipEndFrame(clip)
    if (end <= clip.startFrame) continue
    const entry = { start: clip.startFrame, end, priority: layer.priority, text: asset.name.trim() }
    at(entry.start).open.push(entry)
    at(end).close.push(entry)
  }

  const segments: Segment[] = []
  const shown = new Set<Entry>()
  let top: Entry | undefined
  for (const frame of [...events.keys()].sort((a, b) => a - b)) {
    const event = events.get(frame)!
    for (const entry of event.close) shown.delete(entry)
    for (const entry of event.open) shown.add(entry)
    let active: Entry | undefined
    for (const entry of shown) {
      if (!active || entry.priority <= active.priority) active = entry
    }
    if (top === active) continue
    if (top) segments[segments.length - 1].end = frame
    if (active) segments.push({ from: frame, end: active.end, text: active.text })
    top = active
  }
  const hold = Math.round(6 * fps)
  return (frame: number, effectStart: number, active: string): MotionValues => {
    let lo = 0
    let hi = segments.length
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      if (segments[mid].from <= frame) lo = mid + 1
      else hi = mid
    }
    const cur = segments[lo - 1]
    if (!cur || cur.end <= effectStart) return {}
    // An upstream effect may already have consumed this subtitle.
    if (frame < cur.end && cur.text !== active) return {}
    if (frame >= cur.end + hold) {
      return { __inlayElapsed: (frame - cur.end - hold) / fps, __inlayPrev: cur.text, __inlayBlend: true }
    }
    const prev = segments[lo - 2]
    const previous = prev && prev.end > effectStart && cur.from < prev.end + hold ? prev.text : ''
    return {
      __inlayText: cur.text,
      __inlayElapsed: (frame - Math.max(effectStart, cur.from)) / fps,
      __inlayPrev: previous,
      __inlayBlend: cur.from > effectStart && cur.text !== previous
    }
  }
}
