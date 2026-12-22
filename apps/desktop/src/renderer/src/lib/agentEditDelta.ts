import { clipEndFrame, type Clip, type Project } from '@kb/project-schema'

/** Capture project changes caused by a tool, including edits made inside a composite tool. */
export function agentEditDelta(before: Project, after: Project): string[] {
  if (before === after) return []
  const lines: string[] = []
  const format = (p: Project): string => `${p.width}×${p.height} · ${p.fps} fps`
  if (format(before) !== format(after)) lines.push(`工程格式 ${format(before)} → ${format(after)}`)
  if (before.name !== after.name) lines.push(`工程名称「${before.name}」→「${after.name}」`)
  const assets = new Map([...before.assets, ...after.assets].map((asset) => [asset.id, asset]))
  const oldAssets = new Map(before.assets.map((asset) => [asset.id, asset]))
  const newAssets = new Map(after.assets.map((asset) => [asset.id, asset]))
  for (const [id, asset] of assets) {
    const old = oldAssets.get(id)
    const next = newAssets.get(id)
    if (!old || !next) lines.push(`${old ? '移除' : '导入'}素材「${asset.name}」 [${id}]`)
    else if (old.name !== next.name || old.path !== next.path) lines.push(`更新素材「${old.name}」→「${next.name}」 [${id}]`)
    else if (old.transcript !== next.transcript && next.transcript) lines.push(`更新素材转写「${asset.name}」（${next.transcript.words.length} 词）[${id}]`)
  }
  const oldTimelines = new Map(before.timelines.map((t) => [t.id, t]))
  const newTimelines = new Map(after.timelines.map((t) => [t.id, t]))
  for (const id of new Set([...oldTimelines.keys(), ...newTimelines.keys()])) {
    const old = oldTimelines.get(id)
    const next = newTimelines.get(id)
    if (old === next) continue
    const title = `「${next?.name ?? old?.name ?? id}」`
    if (!old || !next) lines.push(`${old ? '移除' : '新建'}时间线${title} [${id}]`)
    else if (old.name !== next.name) lines.push(`时间线「${old.name}」→${title} [${id}]`)
    if (old && next && old.tracks.length === next.tracks.length && old.tracks.some((t, i) => t.id !== next.tracks[i]?.id)) {
      lines.push(`${title} 轨道顺序：${next.tracks.map((t) => t.name).join(' → ')}`)
    }
    const oldTracks = new Map(old?.tracks.map((t) => [t.id, t]))
    const newTracks = new Map(next?.tracks.map((t) => [t.id, t]))
    for (const tid of new Set([...oldTracks.keys(), ...newTracks.keys()])) {
      const a = oldTracks.get(tid)
      const b = newTracks.get(tid)
      if (a !== b && JSON.stringify(a) !== JSON.stringify(b)) {
        lines.push(`${title} ${!a ? '新建' : !b ? '移除' : '调整'}轨道「${b?.name ?? a?.name}」 [${tid}]`)
      }
    }
    const oldClips = new Map(old?.clips.map((c) => [c.id, c]))
    const newClips = new Map(next?.clips.map((c) => [c.id, c]))
    const position = (c: Clip, fps: number, track?: string): string =>
      `${track ?? c.trackId} ${(c.startFrame / fps).toFixed(2)}–${(clipEndFrame(c) / fps).toFixed(2)}s`
    for (const cid of new Set([...oldClips.keys(), ...newClips.keys()])) {
      const a = oldClips.get(cid)
      const b = newClips.get(cid)
      if (a === b || JSON.stringify(a) === JSON.stringify(b)) continue
      const c = b ?? a
      if (!c) continue
      const name = assets.get(c.assetId)?.name ?? c.assetId
      const positions = [a && position(a, before.fps, oldTracks.get(a.trackId)?.name), b && position(b, after.fps, newTracks.get(b.trackId)?.name)]
      const changed = a && b ? Object.keys(b).concat(Object.keys(a)).filter((key, i, all) =>
        all.indexOf(key) === i && JSON.stringify(a[key as keyof Clip]) !== JSON.stringify(b[key as keyof Clip])
      ) : []
      lines.push(`${title} ${!a ? '添加' : !b ? '移除' : '调整'}片段「${name.replace(/\s+/g, ' ')}」 [${cid}] · ${[...new Set(positions.filter(Boolean))].join(' → ')}${changed.length ? ` · ${changed.join('、')}` : ''}`)
    }
  }
  return lines
}
