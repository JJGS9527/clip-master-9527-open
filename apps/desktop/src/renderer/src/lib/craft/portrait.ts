import { clipEndFrame, type Asset, type Clip, type Project } from '@kb/project-schema'
import { detectFaceInSpan } from '../faceSpans'

// A measured span belongs to one exact source interval. Never reuse the nearest
// frame or a different crop. Keep cached results off disk and out of project JSON.
type Box = NonNullable<Awaited<ReturnType<typeof detectFaceInSpan>>>
const memo = new WeakMap<Asset, Map<string, Box>>()
export async function measuredPortrait(asset: Asset, clip: Clip, from: number, to: number, fps: number) {
  const a = Math.max(from, clip.startFrame), b = Math.min(to, clipEndFrame(clip))
  if (b <= a || fps <= 0 || asset.kind !== 'video') return null
  const lo = (clip.inFrame + a - clip.startFrame) / fps
  const hi = (clip.inFrame + b - clip.startFrame) / fps
  const saved = clip.faceSpans?.find(f => f.sampleMode === 'mean3' && f.headMeasured &&
    Math.abs(f.from - lo) < 0.0001 && Math.abs(f.to - hi) < 0.0001 && f.w > 0 && f.h > 0)
  if (saved) return { x: saved.x, y: saved.y, w: saved.w, h: saved.h }
  const cache = memo.get(asset) ?? new Map<string, Box>()
  const key = [asset.path, lo, hi, fps].join('|')
  const found = cache.get(key)
  if (found) return { ...found }
  const box = await detectFaceInSpan(asset, clip, a, b, fps)
  if (box) {
    if (cache.size >= 96) cache.clear()
    cache.set(key, { ...box })
    memo.set(asset, cache)
  }
  return box
}

export function sameHost(before: Project, after: Project, clips: Clip[]) {
  if (before.activeTimelineId !== after.activeTimelineId || before.fps !== after.fps ||
      before.width !== after.width || before.height !== after.height) return false
  const tl = after.timelines.find(t => t.id === before.activeTimelineId)
  if (!tl) return false
  const now = new Map(tl.clips.map(c => [c.id,c]))
  const paths = new Map(after.assets.map(a => [a.id,a.path]))
  return clips.every(c => {
    const v = now.get(c.id)
    return v && v.trackId === c.trackId && v.assetId === c.assetId && v.startFrame === c.startFrame &&
      v.inFrame === c.inFrame && v.outFrame === c.outFrame && !!v.hidden === !!c.hidden &&
      v.hasVideo === c.hasVideo && paths.has(c.assetId) && paths.get(c.assetId) === before.assets.find(a => a.id === c.assetId)?.path
  })
}
