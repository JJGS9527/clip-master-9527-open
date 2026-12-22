import { clipEndFrame, type Clip } from '@kb/project-schema'

export const SNAP_THRESHOLD_PX = 10

export function snapThresholdFrames(pixelsPerFrame: number, fps: number): number {
  const byPx = Math.max(1, Math.round(SNAP_THRESHOLD_PX / Math.max(0.05, pixelsPerFrame)))
  return Math.min(byPx, Math.max(1, Math.round(fps * 0.5)))
}

export function collectSnapFrames(clips: Clip[], extra: number[] = [], excludeClipId?: string): number[] {
  const frames = [0, ...extra]
  for (const clip of clips) {
    if (clip.id === excludeClipId) continue
    frames.push(clip.startFrame, clipEndFrame(clip))
  }
  return frames
}

export function snapFrame(frame: number, targets: number[], threshold: number): number {
  const hit = nearestCut(frame, targets, threshold)
  return hit === null ? Math.max(0, Math.floor(frame)) : Math.max(0, hit)
}

export function snapClipPlacement(
  start: number,
  duration: number,
  targets: number[],
  threshold: number
): number {
  const span = Math.max(1, duration)
  // 注意：这里必须区分「吸到了」和「没吸到」。以前用 snapFrame 的返回值反推距离，
  // 没吸到时它原样返回入参，距离算出来是 0，于是尾边永远赢过头边 —— 头边吸附形同失效。
  const startHit = nearestCut(start, targets, threshold)
  const endHit = nearestCut(start + span, targets, threshold)
  const dStart = startHit === null ? Number.POSITIVE_INFINITY : Math.abs(startHit - start)
  const dEnd = endHit === null ? Number.POSITIVE_INFINITY : Math.abs(endHit - (start + span))
  if (endHit !== null && dEnd < dStart) return Math.max(0, endHit - span)
  if (startHit !== null) return Math.max(0, startHit)
  return Math.max(0, Math.floor(start))
}

/** 离 frame 最近的剪切点（片段起点/终点），超出阈值返回 null。 */
export function nearestCut(frame: number, targets: number[], threshold: number): number | null {
  let best: number | null = null
  let dist = threshold + 1
  for (const target of targets) {
    const d = Math.abs(target - frame)
    if (d <= threshold && d < dist) {
      dist = d
      best = target
    }
  }
  return best
}
