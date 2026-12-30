import { applyParamTracks } from '@kb/composition-graph'
import { clipDurationFrames, type Clip } from '@kb/project-schema'
import {
  MATCH_CUT_KINDS, MATCH_CUT_MIXES, matchCutPageAt, matchCutSequence, matchCutTimeline,
  mergeMotionParams, motionAssetById, motionProgress, type MotionValues
} from '@kb/preview-engine'
import { sliceElement } from './elementPlans'

// Evaluate the same clock as drawMotionAsset, including the last held page.
// A page shorter than a video frame is editable only if it is actually shown.
export function matchCutParts(clip: Clip, fps: number): Clip[] {
  const motion = clip.motion!
  const def = motionAssetById(motion.id)
  const length = clipDurationFrames(clip)
  const seconds = length / fps
  const values = def ? mergeMotionParams(def, motion.params ?? {}) : motion.params ?? {}
  const keyed = Object.keys(clip.paramTracks ?? {}).some(key =>
    ['speed','offset','pose','follow','endSec','first','fastest','rhythm','ending'].includes(key))
  const fixed = matchCutTimeline(values, seconds)
  const seq = matchCutSequence(values, fixed.starts.length)
  const mix = !values.kinds && ['press','proof','index','browser'].includes(String(values.mix))
    ? MATCH_CUT_MIXES.find(([id]) => id === values.mix)?.[1] : undefined
  function at(frame: number) {
    const params = keyed ? applyParamTracks(values, clip.paramTracks, frame) as MotionValues : values
    const tl = keyed ? matchCutTimeline(params, seconds) : fixed
    const time = motionProgress(frame / length, params) * seconds
    const page = matchCutPageAt(tl, time)
    const zoom = tl.ending === 'zoom' && time >= tl.cutEnd
    return { page, zoom, part: page < 0 ? 'matchpage-end' : 'matchpage-' + (zoom ? 'zoom-' : '') + page }
  }
  const pieces: Clip[] = []
  for (let start = 0; start < length;) {
    const { page, part, zoom } = at(start)
    let end = start + 1
    if (keyed) {
      while (end < length && at(end).part === part) end++
    } else {
      // The unkeyed clock is monotone. Avoid walking hours of held frames.
      let high = length
      while (end < high) {
        const mid = Math.floor((end + high) / 2)
        if (at(mid).part === part) end = mid + 1
        else high = mid
      }
    }
    const kind = mix || MATCH_CUT_KINDS.find(([id]) => id === seq[page])?.[1] || '页面'
    const label = page < 0 ? '收尾 · 定字' : (zoom ? '收尾 · 推近' : kind) + ' · 第 ' + (page + 1) + ' 页'
    pieces.push(sliceElement(clip, start, end, label, { part, row: page < 0 ? fixed.starts.length : page }))
    start = end
  }
  return pieces
}
