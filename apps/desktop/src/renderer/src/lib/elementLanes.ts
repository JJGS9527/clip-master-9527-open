import { clipEndFrame, createTrack, normalizeTrackLayout, type Clip, type Track, type Timeline } from '@kb/project-schema'

/** A new layer drawn above the composited picture may descend through empty
 * intervals, but never below another layer visible at any point in the span. */
export function topLayerGap(timeline: Timeline, start: number, end: number): Track | undefined {
  const busy = new Set(timeline.clips.filter(c => start < clipEndFrame(c) && c.startFrame < end).map(c => c.trackId))
  let free: Track | undefined
  for (const track of timeline.tracks) {
    if (track.kind !== 'video' && track.kind !== 'mixed') continue
    if (busy.has(track.id)) break
    if (!track.locked && !track.muted && !track.solo && !track.fxHidden) free = track
  }
  return free
}

/**
 * Each expansion starts with a contiguous stack immediately above its host.
 * Pack only those provisional layers, never the user's tracks or the host.
 * Visiting from the top means that an already placed sibling is also a
 * boundary. A nonempty *time interval* is a barrier even on a locked,
 * muted or hidden lane, preserving the stack after unmuting. Half-open
 * intervals let two neighbouring clips use the same lane on the cut frame.
 */
export function reuseElementLanes(tracks: Track[], clips: Clip[], added: Set<string>) {
  if (!added.size) return tracks
  const byTrack = new Map<string, number[]>()
  for (let i=0; i<clips.length; i++) {
    const id = clips[i].trackId
    const list = byTrack.get(id)
    if (list) list.push(i)
    else byTrack.set(id, [i])
  }
  const redundant = new Set<string>()
  const result: Track[] = []
  for (let i=0; i<tracks.length; i++) {
    const track = tracks[i]
    const items = byTrack.get(track.id) ?? []
    if (!added.has(track.id)) {
      result.push(track)
      continue
    }
    // Prefer a compact block of pre-existing lanes next to the host. There
    // must be enough room for the rest of this stack below the chosen slot.
    let remaining = 1
    while (i+remaining<tracks.length && added.has(tracks[i+remaining].id)) remaining++
    const stay: number[] = []
    for (const index of items) {
      const clip = clips[index]
      const end = clipEndFrame(clip)
      let target: string | undefined
      let choices = 0
      for (let j=result.length-1; j>=0; j--) {
        const lane = result[j]
        if (lane.kind !== 'video' && lane.kind !== 'mixed') break
        const occupants = byTrack.get(lane.id)
        if (occupants?.some(k => clips[k].startFrame < end && clip.startFrame < clipEndFrame(clips[k]))) break
        if (lane.locked || lane.muted || lane.solo || lane.fxHidden) continue
        target = lane.id
        if (++choices === remaining) break
      }
      if (!target) {
        stay.push(index)
        continue
      }
      clips[index] = {...clip, trackId:target}
      const dest = byTrack.get(target)
      if (dest) dest.push(index)
      else byTrack.set(target, [index])
    }
    byTrack.set(track.id, stay)
    if (stay.length) result.push(track)
    else redundant.add(track.id)
  }
  for (const id of redundant) added.delete(id)
  return result
}

/**
 * 同一工具可能同时添加许多镜头，每个镜头有自己的宿主轨。全部展开后再统一排一次。
 * 从最底层往上处理，使相交区间之间原来的遮挡次序成为硬边界。
 * 原有片段和声音留在原轨，用户的空轨不删除。锁定、隐藏、独听和转场所在轨不跨越。
 */
function packFreeIntervals(
  timeline: Timeline, previous?: Timeline, generated?: ReadonlySet<string>
): Timeline {
  const oldClips = new Set(previous?.clips.map((c) => c.id))
  const oldTracks = new Set(previous?.tracks.map((t) => t.id))
  const locations = new Map(timeline.tracks.map((track) => [track.id, [] as Clip[]]))
  for (const c of timeline.clips) locations.get(c.trackId)?.push(c)
  const moved = new Map<string, string>()
  const removed = new Set<string>()
  const available: Array<{ id: string; clips: Clip[] }> = []

  function gap(clips: Clip[], start: number, end: number): number {
    let lo = 0, hi = clips.length
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      if (clips[mid].startFrame < start) lo = mid + 1
      else hi = mid
    }
    if ((lo && clipEndFrame(clips[lo - 1]) > start) || (lo < clips.length && clips[lo].startFrame < end)) return -1
    return lo
  }

  for (let i = timeline.tracks.length - 1; i >= 0; i--) {
    const track = timeline.tracks[i]
    const clips = locations.get(track.id)!
    clips.sort((a, b) => a.startFrame - b.startFrame)
    if ((track.kind !== 'video' && track.kind !== 'mixed') || track.muted || track.locked || track.solo ||
      track.fxHidden || track.role || clips.some((c, j) =>
        c.transitionIn || c.transitionOut || c.transitionStrip || c.element?.layoutTrackId || (j > 0 && clipEndFrame(clips[j - 1]) > c.startFrame))) {
      available.length = 0
      continue
    }
    const stay: Clip[] = []
    for (const clip of clips) {
      if (!clip.hasVideo || clip.hasAudio || oldClips.has(clip.id) || (generated && !generated.has(clip.id))) {
        stay.push(clip)
        continue
      }
      let choice = -1, slot = -1
      const end = clipEndFrame(clip)
      for (let j = available.length - 1; j >= 0; j--) {
        const index = gap(available[j].clips, clip.startFrame, end)
        if (index < 0) break
        choice = j
        slot = index
      }
      if (choice < 0) {
        stay.push(clip)
        continue
      }
      const destination = available[choice]
      destination.clips.splice(slot, 0, clip)
      moved.set(clip.id, destination.id)
    }
    if (stay.length === 0 && clips.length && !oldTracks.has(track.id)) removed.add(track.id)
    else available.push({ id: track.id, clips: stay })
  }
  // Moving a clip without freeing any lane can change the material numbers
  // used by a multi-image layout even though visible layer order is identical.
  // Leave already compact runs alone, including deliberately empty user lanes.
  if (!removed.size) return timeline
  const tracks = timeline.tracks.filter((track) => !removed.has(track.id))
  const clips = timeline.clips.map((clip) => {
    const id = moved.get(clip.id)
    return id ? { ...clip, trackId: id } : clip
  })
  function remap(trackIds: string[], owned: string[]): string[] {
    const ids = new Set(trackIds.filter((id) => !removed.has(id)))
    for (const clipId of owned) {
      const id = moved.get(clipId)
      if (id && !oldTracks.has(id)) ids.add(id)
    }
    return [...ids]
  }
  const styleRuns = timeline.styleRuns?.map((run) => ({ ...run, tracks: remap(run.tracks, run.clips) }))
  const filmEdits = timeline.filmEdits?.map((edit) => ({
    ...edit, tracks: remap(edit.tracks, edit.items.map((item) => item.id))
  }))
  return { ...timeline, tracks: normalizeTrackLayout(tracks), clips, styleRuns, filmEdits }
}

/**
 * 同一组内的镜头经常交叠几帧，机械地把每一段放到前一段上方会出现阶梯。
 * 对只含新对象、连续、同组的轨道做区间划分。复用轨道后仍按原对象绘制顺序合成。
 */
function layOutObjectRuns(timeline: Timeline, previous?: Timeline, generated?: ReadonlySet<string>): Timeline {
  const stable = new Set(previous?.clips.map((c) => c.id))
  const keep = new Set(previous?.tracks.map((t) => t.id))
  const tracks = new Map(timeline.tracks.map((t) => [t.id, [] as Clip[]]))
  for (const c of timeline.clips) tracks.get(c.trackId)?.push(c)
  const patches = new Map<string, Clip>()
  const removed = new Set<string>()

  function owner(t: Track): string | undefined {
    if (t.kind !== 'video' || t.muted || t.locked || t.solo || t.fxHidden || t.role) return
    const clips = tracks.get(t.id)!
    const group = clips[0]?.element?.node?.group
    if (!group || clips.some((c) => c.hasAudio || !c.hasVideo || c.element?.node?.group !== group ||
      c.transitionIn || c.transitionOut || c.transitionStrip || c.element?.layoutTrackId ||
      stable.has(c.id) || (generated && !generated.has(c.id)))) return
    return group
  }

  for (let i = 0; i < timeline.tracks.length;) {
    const group = owner(timeline.tracks[i])
    if (!group) { i++; continue }
    const start = i++
    while (i < timeline.tracks.length && owner(timeline.tracks[i]) === group) i++
    if (i - start < 2) continue
    const lanes = timeline.tracks.slice(start, i).reverse()
    const items = lanes.flatMap((t, rank) => tracks.get(t.id)!.map((c) => ({ c, rank, order: c.element!.node!.order })))
    if (items.length < 2) continue
    items.sort((a, b) => a.c.startFrame - b.c.startFrame || a.rank - b.rank)
    const ends: number[] = []
    const assigned: number[] = []
    // 只接管原顺序未被手工改变的组。按对象的实际占用区间判定，错开时间的对象不冲突。
    let eligible = true
    let active: typeof items = []
    for (const item of items) {
      active = active.filter(({ c }) => clipEndFrame(c) > item.c.startFrame)
      if (active.some((a) => (a.rank - item.rank) * (a.order - item.order) <= 0)) {
        eligible = false
        break
      }
      active.push(item)
      let slot = ends.findIndex((end) => end <= item.c.startFrame)
      if (slot < 0) slot = ends.length
      ends[slot] = clipEndFrame(item.c)
      assigned.push(slot)
      if (ends.length === lanes.length) { eligible = false; break }
    }
    if (!eligible) continue
    items.forEach(({ c }, j) => {
      const trackId = lanes[assigned[j]].id
      patches.set(c.id, { ...c, trackId, element: { ...c.element!, layoutTrackId: trackId } })
    })
    for (const t of lanes.slice(ends.length)) if (!keep.has(t.id)) removed.add(t.id)
  }
  if (!patches.size) return timeline
  const clips = timeline.clips.map((c) => patches.get(c.id) ?? c)
  function remap(ids: string[], owned: string[]): string[] {
    const remaining = new Set(ids.filter((id) => !removed.has(id)))
    for (const clipId of owned) {
      const changed = patches.get(clipId)
      if (changed && !keep.has(changed.trackId)) remaining.add(changed.trackId)
    }
    return [...remaining]
  }
  return {
    ...timeline, clips,
    tracks: normalizeTrackLayout(timeline.tracks.filter((t) => !removed.has(t.id))),
    styleRuns: timeline.styleRuns?.map((run) => ({ ...run, tracks: remap(run.tracks, run.clips) })),
    filmEdits: timeline.filmEdits?.map((edit) => ({
      ...edit, tracks: remap(edit.tracks, edit.items.map((item) => item.id))
    }))
  }
}

/** A generated effect and a host may share a track in the input. Once split,
 * each drawing must have its own hit target. The compositor puts effects and
 * stickers above the host, then breaks ties in clip-array order. For every overlapping pair preserve that order and pin
 * all user content to rank zero. Disjoint spans share the resulting lanes. */
function separateArtwork(timeline: Timeline, previous?: Timeline, generated?: ReadonlySet<string>): Timeline {
  const fixed = new Set(previous?.clips.map(c => c.id))
  const rows = new Map<string, Clip[]>()
  for (const clip of timeline.clips) {
    if (!clip.hasVideo) continue
    const row = rows.get(clip.trackId)
    if (row) row.push(clip)
    else rows.set(clip.trackId, [clip])
  }
  const placed = new Map<string, string>()
  const tracks: Track[] = []
  const movable = (c: Clip) => !!c.element?.node && !c.hasAudio && !c.transitionIn && !c.transitionOut &&
    !c.transitionStrip && !fixed.has(c.id) && (!generated || generated.has(c.id))
  for (const track of timeline.tracks) {
    const row = rows.get(track.id)
    if (!row || row.length < 2 || track.locked || track.muted || track.solo || track.role || track.fxHidden ||
        (track.kind !== 'video' && track.kind !== 'mixed') || !row.some(movable)) {
      tracks.push(track)
      continue
    }
    const overlay = (clip: Clip) => Number(Boolean(clip.effect || clip.sticker || clip.transitionStrip))
    row.sort((a,b) => overlay(a) - overlay(b))
    const order = row.map((_, i) => i).sort((i,j) => row[i].startFrame - row[j].startFrame)
    const below = new Map<number, number[]>()
    let active: number[] = []
    for (const i of order) {
      active = active.filter(j => clipEndFrame(row[j]) > row[i].startFrame)
      for (const j of active) {
        if (!movable(row[i]) && !movable(row[j])) continue
        const hi = Math.max(i,j), lo = Math.min(i,j)
        let list = below.get(hi)
        if (!list) below.set(hi, list = [])
        list.push(lo)
      }
      active.push(i)
    }
    if (!below.size) { tracks.push(track); continue }
    const rank = row.map(c => movable(c) ? Infinity : 0)
    for (let i = row.length - 1; i >= 0; i--) {
      for (const j of below.get(i) ?? []) rank[j] = Math.min(rank[j], rank[i] - 1)
    }
    let low = 0, high = 0, valid = true
    for (let i = 0; i < row.length; i++) {
      let slot = Math.min(0,rank[i])
      for (const j of below.get(i) ?? []) slot = Math.max(slot,rank[j] + 1)
      if (slot > rank[i] || (slot !== 0 && !movable(row[i]))) { valid = false; break }
      rank[i] = slot
      low = Math.min(low, slot)
      high = Math.max(high, slot)
    }
    if (!valid) { tracks.push(track); continue }
    const start = tracks.length
    for (let i = high; i >= low; i--) tracks.push(i === 0 ? track : createTrack('video',''))
    row.forEach((c,i) => {
      if (rank[i]) placed.set(c.id,tracks[start + high - rank[i]].id)
    })
  }
  if (!placed.size) return timeline
  const clips = timeline.clips.map(c => {
    const trackId = placed.get(c.id)
    return trackId ? {...c,trackId} : c
  })
  const owned = (ids:string[], members:string[]) => [...new Set([...ids,...members.flatMap(id => {
    const value = placed.get(id)
    return value ? [value] : []
  })])]
  return {
    ...timeline, clips, tracks:normalizeTrackLayout(tracks),
    styleRuns:timeline.styleRuns?.map(r => ({ ...r, tracks:owned(r.tracks,r.clips) })),
    filmEdits:timeline.filmEdits?.map(r => ({ ...r, tracks:owned(r.tracks,r.items.map(c => c.id)) }))
  }
}

export function packGeneratedLayers(timeline: Timeline, previous?: Timeline, generated?: ReadonlySet<string>): Timeline {
  const distinct = separateArtwork(timeline, previous, generated)
  const compact = packFreeIntervals(distinct, previous, generated)
  return layOutObjectRuns(compact, previous, generated)
}
