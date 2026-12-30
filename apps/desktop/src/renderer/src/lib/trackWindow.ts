/** Vertical track geometry. The final offset is the full scrollable height. */
export function trackOffsets(heights: readonly number[]): number[] {
  const offsets = [0]
  for (const height of heights) offsets.push(offsets[offsets.length - 1] + height)
  return offsets
}

/** Clamp above/below like dragging past the outermost lane in the editor. */
export function trackAtOffset(offsets: readonly number[], y: number): number {
  if (offsets.length < 2) return -1
  let lo = 0
  let hi = offsets.length - 1
  while (lo + 1 < hi) {
    const mid = (lo + hi) >>> 1
    if (offsets[mid] <= y) lo = mid
    else hi = mid
  }
  return lo
}

export const TRACK_SCROLL_STEP = 384
export const MIN_WINDOWED_TRACKS = 80

export function trackWindow(offsets: readonly number[], scrollBucket: number, height: number) {
  const count = offsets.length - 1
  if (count < MIN_WINDOWED_TRACKS) return { start: 0, end: count, top: 0 }
  const limit = offsets[count]
  const y = Math.min(Math.max(0, limit - height), scrollBucket * TRACK_SCROLL_STEP)
  const extra = Math.max(height, 2 * TRACK_SCROLL_STEP)
  const start = trackAtOffset(offsets, y - extra)
  const end = trackAtOffset(offsets, y + height + extra + TRACK_SCROLL_STEP) + 1
  return { start, end, top: offsets[start] }
}
