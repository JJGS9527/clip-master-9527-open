/**
 * 参数关键帧求值。
 * 关键帧的 frame 是**相对片段起点**的帧，这样片段被移动/裁剪时关键帧跟着走。
 */

import { schemaWarnOnce } from '@kb/project-schema'

const CAT = 'graph:params'

export type ParamKeyframe = {
  frame: number
  value: number
  /**
   * 这个关键帧**到下一个关键帧之间**的插值：
   * ease（默认，平滑）/ linear（线性）/ hold（阶跃）/ easeIn（缓入）/ easeOut（缓出）
   */
  ease?: string
  /** Normalized portion of the original easing curve retained after a cut. */
  easeRange?: [number, number]
}

export type ParamTracks = Record<string, ParamKeyframe[]>

function clamp01(t: number): number {
  return Math.min(1, Math.max(0, t))
}

const EASES = ['ease', 'linear', 'hold', 'easeIn', 'easeOut']

/** 两帧之间怎么过渡 */
function applyEase(ease: string | undefined, t: number): number {
  const p = clamp01(t)
  if (ease === 'linear') return p
  if (ease === 'hold') return 0
  if (ease === 'easeIn') return p * p
  if (ease === 'easeOut') return 1 - (1 - p) * (1 - p)
  if (ease !== undefined && ease !== 'ease') {
    // 关键帧的插值类型写错时会静默变成默认平滑，用户只看到「阶跃/线性没生效」。
    // 这个函数逐帧跑，同一个错值只记一次。
    schemaWarnOnce(`ease:${ease}`, CAT, '关键帧插值类型不认识，按默认平滑处理', {
      ease,
      可用: EASES
    })
  }
  // 默认平滑（smoothstep），关键帧多的时候观感比线性自然
  return p * p * (3 - 2 * p)
}

/** 求某个参数在 localFrame 处的值；没有关键帧返回 null（表示用静态值） */
export function paramTrackAt(track: ParamKeyframe[] | undefined, localFrame: number): number | null {
  if (!track || track.length === 0) return null
  const sorted = [...track].sort((a, b) => a.frame - b.frame)
  // In imported projects the last key at a duplicate timestamp wins.
  for (let i = sorted.length - 1; i > 0; i--) if (sorted[i].frame === sorted[i-1].frame) sorted.splice(i-1, 1)
  const first = sorted[0] as ParamKeyframe
  const last = sorted[sorted.length - 1] as ParamKeyframe
  if (localFrame <= first.frame) return first.value
  if (localFrame >= last.frame) return last.value
  for (let i = 0; i < sorted.length - 1; i += 1) {
    const a = sorted[i] as ParamKeyframe
    const b = sorted[i + 1] as ParamKeyframe
    if (localFrame >= a.frame && localFrame <= b.frame) {
      const span = b.frame - a.frame
      if (span <= 0) {
        // 同一帧上有两个关键帧：前一个永远取不到，改了它看起来没反应
        schemaWarnOnce(`dupkey:${a.frame}:${a.value}:${b.value}`, CAT, '同一帧上有重复关键帧，前一个不生效', {
          帧: a.frame,
          被忽略的值: a.value,
          实际取值: b.value,
          关键帧数: sorted.length
        })
        return b.value
      }
      // 插值类型记在**前一个**关键帧上，控制它到下一个关键帧之间的过渡
      if (localFrame === b.frame) return b.value
      const [lo, hi] = a.easeRange ?? [0, 1]
      const from = applyEase(a.ease, lo)
      const delta = applyEase(a.ease, hi) - from
      const k = !delta ? 0 : (applyEase(a.ease, lo + (hi-lo)*(localFrame-a.frame)/span) - from) / delta
      return a.value + (b.value - a.value) * k
    }
  }
  return last.value
}

/**
 * 把关键帧求值结果叠加到参数对象上（有关键帧的参数覆盖静态值）。
 * 没有关键帧时原样返回入参对象，避免多创建对象。
 */
export function applyParamTracks<T extends Record<string, unknown>>(
  params: T,
  tracks: ParamTracks | undefined,
  localFrame: number
): T {
  if (!tracks) return params
  const keys = Object.keys(tracks)
  if (keys.length === 0) return params
  let out: T | null = null
  for (const key of keys) {
    const value = paramTrackAt(tracks[key], localFrame)
    if (value === null) continue
    if (!out) out = { ...params }
      ; (out as Record<string, unknown>)[key] = value
  }
  return out ?? params
}

/** 这个参数的某个关键帧是否正落在 localFrame 上（属性页用来显示秒表状态） */
export function hasParamKeyframeAt(track: ParamKeyframe[] | undefined, localFrame: number): boolean {
  if (!track) return false
  return track.some((key) => key.frame === localFrame)
}

/** 合法的插值类型清单（界面与校验共用，避免两处各写一份）。 */
export const PARAM_EASES = EASES as readonly string[]

/**
 * 片段被裁剪时同步平移 / 裁掉关键帧。
 *
 * 为什么必须有：`paramTracks` 的 frame 是**相对片段起点**的，左裁改变了起点，
 * 不平移的话整条参数曲线会相对内容漂移 `shiftFrames` 帧 —— 一个本来在第 10 帧
 * 开始缩放的动画，左裁 10 帧之后就变成一进片段就在缩放中途了。
 * markers 和 volumeKeyframes 一直有这套处理，paramTracks 之前漏了。
 *
 * @param shiftFrames 新起点相对老起点的偏移（左裁为正）
 * @param newLength 裁剪后的片段长度（帧）。落在这之外的关键帧永远取不到，直接丢掉
 */
export function shiftParamTracks(
  tracks: ParamTracks | undefined,
  shiftFrames: number,
  newLength: number
): ParamTracks | undefined {
  if (!tracks) return undefined
  const out: ParamTracks = {}
  const end = shiftFrames + newLength
  for (const [key, track] of Object.entries(tracks)) {
    if (!track.length) continue
    const sorted = [...track].sort((a,b) => a.frame - b.frame)
    const kept = sorted.filter(point => point.frame >= shiftFrames && point.frame <= end).map(point => ({...point}))
    // Cropping away all keys must keep the interpolated value, including a constant tail.
    if (sorted[0].frame < shiftFrames && kept[0]?.frame !== shiftFrames) {
      const a = [...sorted].reverse().find(point => point.frame < shiftFrames)!
      kept.unshift({frame:shiftFrames, value:paramTrackAt(sorted, shiftFrames)!, ease:a.ease})
    }
    if (sorted[sorted.length-1].frame > end && kept.at(-1)?.frame !== end) {
      kept.push({frame:end, value:paramTrackAt(sorted, end)!})
    }
    for (let i = 0; i < kept.length; i++) {
      const k = kept[i]
      const next = kept[i+1]
      if (!next || (i > 0 && i < kept.length-2)) continue
      const a = [...sorted].reverse().find(p => p.frame <= k.frame)
      const b = sorted.find(p => p.frame > k.frame)
      if (!a || !b || next.frame > b.frame || (a.frame === k.frame && b.frame === next.frame)) continue
      const [lo,hi] = a.easeRange ?? [0,1]
      const at = (frame:number) => lo+(hi-lo)*((frame-a.frame)/(b.frame-a.frame))
      k.easeRange = [at(k.frame), at(next.frame)]
    }
    out[key] = kept.map(point => ({...point, frame:point.frame-shiftFrames}))
  }
  return Object.keys(out).length ? out : undefined
}

/**
 * 片段被分割时把关键帧拆成两份。
 *
 * 左半段保留 `[0, cut]`，右半段取 `[cut, 长度]` 并把 frame 平移回以新起点为基准。
 * 不拆的后果很直观：两半各带一份完整且未平移的轨道，右半段的动画会从头再播一遍。
 *
 * 切点上的值要在两边都保留（各自补一个点），否则左段的结尾和右段的开头会跳变。
 */
export function splitParamTracks(
  tracks: ParamTracks | undefined,
  cutLocalFrame: number,
  leftLength: number,
  rightLength: number
): { left: ParamTracks | undefined; right: ParamTracks | undefined } {
  if (!tracks) return { left: undefined, right: undefined }
  return {
    left: shiftParamTracks(tracks, 0, leftLength),
    right: shiftParamTracks(tracks, cutLocalFrame, rightLength)
  }
}

/** 关键帧轨道的概览，给日志与诊断用（不要把整条轨道塞进日志）。 */
export function describeParamTracks(tracks: ParamTracks | undefined): Record<string, unknown> | undefined {
  if (!tracks) return undefined
  const keys = Object.keys(tracks)
  if (!keys.length) return undefined
  return {
    参数数: keys.length,
    参数: keys.slice(0, 8),
    关键帧总数: keys.reduce((sum, key) => sum + (tracks[key]?.length ?? 0), 0),
    插值类型: [
      ...new Set(keys.flatMap((key) => (tracks[key] ?? []).map((point) => point.ease ?? 'ease')))
    ]
  }
}
