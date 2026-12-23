import { PARAM_EASES } from '@kb/composition-graph'

type Point = { frame: number; value: number; ease?: string }
type Result = { ok: true; points: Point[] } | { ok: false; message: string }

function numberOf(raw: unknown): number {
  if (typeof raw === 'number') return raw
  return typeof raw === 'string' && raw.trim() ? Number(raw) : NaN
}

/** Reject the whole write before touching history. In particular, an invalid edit is never a clear. */
export function validatedParamPoints(args: Record<string, unknown>, fps: number, length: number): Result {
  const fail = (message: string): Result => ({ ok: false, message: message + '。原有关键帧未修改' })
  const seconds = args.pointsSec !== undefined
  if (args.clear === true) {
    if ([args.points, args.pointsSec].some(v => v !== undefined && (!Array.isArray(v) || v.length))) {
      return fail('清空和写入不能同时进行')
    }
    return { ok: true, points: [] }
  }
  if (seconds && args.points !== undefined) return fail('points 和 pointsSec 只能传一种')
  const raw = seconds ? args.pointsSec : args.points
  if (!Array.isArray(raw) || !raw.length) return fail('需要非空的关键帧数组，清空请明确传 clear=true')
  if (raw.length > 120) return fail('最多一次写入 120 个关键帧')
  const seen = new Set<number>()
  const points: Point[] = []
  for (const [i, it] of raw.entries()) {
    const prefix = '第 ' + (i + 1) + ' 个点'
    if (!it || typeof it !== 'object' || (Array.isArray(it) && (it.length < 2 || it.length > 3))) {
      return fail(prefix + '需要 [时间, 值, 可选缓动] 或对象')
    }
    const [t, v, ease] = Array.isArray(it) ? it : [seconds ? it.sec : it.frame, it.value, it.ease]
    const time = numberOf(t)
    const value = numberOf(v)
    const frame = Math.round(time * (seconds ? fps : 1))
    if (![frame, value].every(Number.isFinite)) return fail(prefix + '的时间和值必须为数字')
    // The endpoint at length is useful as an interpolation target for the last visible frame.
    if (time < 0 || frame > length) return fail(prefix + '超出片段内相对时间范围 0–' + length + ' 帧')
    if (seen.has(frame)) return fail(prefix + '与前面的点重合在第 ' + frame + ' 帧')
    if (ease !== undefined && (typeof ease !== 'string' || !PARAM_EASES.includes(ease))) {
      return fail(prefix + '的缓动无效，可用 ' + PARAM_EASES.join('、'))
    }
    seen.add(frame)
    points.push({ frame, value, ...(ease ? { ease } : {}) })
  }
  return { ok: true, points: points.sort((a, b) => a.frame - b.frame) }
}

export function pointsMatch(actual: readonly Point[] | undefined, expected: readonly Point[]): boolean {
  return (actual?.length ?? 0) === expected.length && expected.every((p, i) => {
    const a = actual?.[i]
    return a?.frame === p.frame && a.value === p.value && a.ease === p.ease
  })
}
