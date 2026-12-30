import type { Clip } from './schema'

/** Input is bottom to top, the same order as the compositor. A manual move
 * owns its physical slot. Only auto-assigned slots from the same scene sort. */
export function orderLayoutSlots<T extends { clip: Clip }>(members: T[]): void {
  if (!members.some(({ clip }) => clip.element?.layoutTrackId === clip.trackId)) return
  const slots = new Map<string, number[]>()
  members.forEach(({ clip }, i) => {
    const node = clip.element?.node
    if (!node || clip.element?.layoutTrackId !== clip.trackId) return
    const indices = slots.get(node.group)
    if (indices) indices.push(i)
    else slots.set(node.group, [i])
  })
  for (const indices of slots.values()) {
    if (indices.length < 2) continue
    const ordered = indices.map((i) => members[i]).sort((a, b) =>
      a.clip.element!.node!.order - b.clip.element!.node!.order)
    indices.forEach((slot, i) => { members[slot] = ordered[i] })
  }
}
