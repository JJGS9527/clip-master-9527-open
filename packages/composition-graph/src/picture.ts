import { pictureFields, type Clip } from '@kb/project-schema'
import { paramTrackAt } from './paramTracks'

export function clipOpacityAt(clip: Clip, frame: number): number {
  const value = paramTrackAt(clip.paramTracks?.clipOpacity, frame - clip.startFrame)
  return value == null ? clip.opacity ?? 1 : Math.min(1, Math.max(0, value))
}

/** Feed the existing media transform pass. Neutral geometry leaves the original fast path untouched. */
export function pictureAt(clip: Clip, frame: number): Record<string, number> | undefined {
  if (!clip.picture && !clip.paramTracks) return
  const local = frame - clip.startFrame
  let result: Record<string, number> | undefined
  for (const spec of pictureFields) {
    const key = spec.key
    const value = paramTrackAt(clip.paramTracks?.[key], local) ?? clip.picture?.[key]
    if (value == null || value === spec.default) continue
    result ??= {}
    result[spec.effect] = Math.min(spec.max, Math.max(spec.min, value))
  }
  return result
}
