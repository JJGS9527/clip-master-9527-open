import { clipDurationFrames, type Clip } from '@kb/project-schema'
import { paramTrackAt } from './paramTracks'
import {
  clampSpeedV, resolveSpeedCurve, speedAt, speedExtraFrames, SPEED_AMOUNT_MIN, SPEED_AMOUNT_MAX,
  REVERSE_RATE_MIN, REVERSE_RATE_MAX
} from './speedCurve'

/** A mapping of *local* elapsed frames to the offset from ordinary 1x
 * playback. It lives only in the graph, never in a serialized project. */
export type RetimeMapping = {
  offset: number
  extra: (elapsed: number) => number
  rate: (elapsed: number) => number
}

const cache = new WeakMap<Clip, RetimeMapping>()
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))

/** Integrate the instantaneous rate at frame centres. This is important
 * at keyframes: multiplying all elapsed time by the latest rate jumps the
 * source cursor every time a control changes. */
function accumulated(rate: (elapsed: number) => number, length: number): (elapsed: number) => number {
  // Prefix sums at block boundaries bound memory even for long captures.
  const block = 64
  const prefix = [0]
  let last = -1
  const values = new Float64Array(block + 1)
  const fill = (index: number): void => {
    if (index === last) return
    last = index
    const start = index * block
    values[0] = prefix[index]
    for (let i = 1; i <= block && start + i <= length; i++) {
      values[i] = values[i - 1] + rate(start + i - 0.5)
    }
  }
  return (elapsed: number) => {
    if (elapsed < 0) return elapsed * rate(0)
    if (elapsed > length) return sum(length) + (elapsed - length) * rate(length)
    return sum(elapsed)
  }

  function sum(elapsed: number): number {
    const index = Math.floor(elapsed / block)
    while (prefix.length <= index) {
      fill(prefix.length - 1)
      prefix.push(values[block])
    }
    fill(index)
    const inBlock = elapsed - index * block
    const left = Math.floor(inBlock)
    const part = inBlock - left
    return part ? values[left] + part * (values[left + 1] - values[left]) : values[left]
  }
}

function buildMapping(clip: Clip): RetimeMapping {
  const duration = Math.max(1, clipDurationFrames(clip))
  const slice = clip.retimeSource
  const offset = slice?.offsetFrames ?? 0
  const total = Math.max(offset + duration, slice?.totalFrames ?? duration)
  const params = clip.effect?.params ?? {}
  const tracks = clip.paramTracks
  if (clip.effect?.id === 'fx-reverse') {
    const base = Number(params.rate)
    const fallback = Number.isFinite(base) && base > 0 ? base : 1
    const rate = (elapsed: number) => clamp(paramTrackAt(tracks?.rate, elapsed) ?? fallback, REVERSE_RATE_MIN, REVERSE_RATE_MAX)
    const integral = tracks?.rate?.length ? accumulated(rate, duration) : (f: number) => f * rate(0)
    const head = slice?.sourceDelta ?? integral(duration - 1)
    return { offset, rate, extra: f => head - integral(f) - f }
  }
  const curve = resolveSpeedCurve(params)
  const head = slice?.sourceDelta ?? 0
  if (!tracks?.amount?.length && !tracks?.smooth?.length) {
    const prefix = (f: number) => speedExtraFrames(curve.points, f, total, curve.smooth)
    const prior = offset ? prefix(offset) : 0
    return {
      offset,
      rate: f => speedAt(curve.points, clamp((offset + f) / total, 0, 1), curve.smooth),
      extra: f => head + prefix(offset + f) - prior
    }
  }
  const base = resolveSpeedCurve({ ...params, amount: 1 })
  const amount = Number(params.amount)
  const points = base.points.map(point => ({ ...point }))
  const rate = (elapsed: number) => {
    const power = clamp(paramTrackAt(tracks.amount, elapsed) ?? (Number.isFinite(amount) ? amount : 1),
      SPEED_AMOUNT_MIN, SPEED_AMOUNT_MAX)
    const smooth = clamp(paramTrackAt(tracks.smooth, elapsed) ?? curve.smooth, 0, 1)
    for (let i = 0; i < points.length; i++) points[i].v = clampSpeedV(Math.pow(base.points[i].v, power))
    return speedAt(points, clamp((offset + elapsed) / total, 0, 1), smooth)
  }
  const integral = accumulated(rate, duration)
  return { offset, rate, extra: f => head + integral(f) - f }
}

export function retimeMapping(clip: Clip): RetimeMapping | undefined {
  const id = clip.effect?.id
  if (id !== 'fx-speed' && id !== 'fx-reverse') return undefined
  let result = cache.get(clip)
  if (!result) {
    result = buildMapping(clip)
    cache.set(clip, result)
  }
  return result
}

/** Capture the original curve's phase and the source cursor before cutting
 * the local keyframe tracks. New segments may subsequently be edited alone. */
export function sliceRetimeSource(clip: Clip, first: number, length: number): Pick<Clip, 'retimeSource'> {
  const mapping = retimeMapping(clip)
  if (!mapping) return {}
  const oldLength = clipDurationFrames(clip)
  if (!clip.retimeSource && first <= 0 && first + length >= oldLength) return {}
  const offsetFrames = Math.max(0, mapping.offset + first)
  return {
    retimeSource: {
      totalFrames: Math.max(clip.retimeSource?.totalFrames ?? oldLength, offsetFrames + length),
      offsetFrames,
      sourceDelta: mapping.extra(Math.max(-mapping.offset, first))
    }
  }
}
