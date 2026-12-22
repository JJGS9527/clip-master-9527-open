import { schemaLog, schemaWarnOnce } from './log'
import {
  clipDurationFrames,
  clipEndFrame,
  compoundRoleFor,
  compoundTimelineIdFromPath,
  type Asset,
  type Clip,
  type Project,
  type Timeline
} from './schema'

const CAT = 'schema:compound'

/** 复合片段素材 → 它代表的子时间线 id。 */
export function compoundChildIdOfAsset(asset: Asset | undefined | null): string | null {
  if (!asset || asset.kind !== 'compound') return null
  return compoundTimelineIdFromPath(asset.path)
}

/** 片段引用的复合素材（不是复合片段就返回 null）。 */
export function compoundAssetOfClip(project: Project, clip: Clip): Asset | null {
  const asset = project.assets.find((item) => item.id === clip.assetId)
  return asset && asset.kind === 'compound' ? asset : null
}

export function isCompoundClip(project: Project, clip: Clip): boolean {
  return Boolean(compoundAssetOfClip(project, clip))
}

/** 片段打开的子时间线。 */
export function compoundChildOfClip(project: Project, clip: Clip): Timeline | null {
  const asset = compoundAssetOfClip(project, clip)
  const childId = compoundChildIdOfAsset(asset)
  if (!childId) {
    if (asset) {
      // 是复合素材但 path 解不出子时间线 id：双击进不去，右键「进入」也没反应
      schemaWarnOnce(`child-path:${asset.id}`, CAT, '复合素材的 path 解不出子时间线 id', {
        asset: asset.name,
        assetId: asset.id,
        path: asset.path
      })
    }
    return null
  }
  const child = project.timelines.find((item) => item.id === childId)
  if (!child) {
    schemaWarnOnce(`child-miss:${childId}`, CAT, '复合片段的子时间线已丢失', {
      clipId: clip.id,
      asset: asset?.name,
      子时间线id: childId,
      后果: '双击进不去，预览为空，导出会中断',
      现有时间线: project.timelines.map((item) => item.id)
    })
    return null
  }
  return child
}

/** 某条子时间线对应的复合素材。 */
export function compoundAssetOfTimeline(project: Project, timelineId: string): Asset | null {
  return (
    project.assets.find(
      (asset) => asset.kind === 'compound' && compoundTimelineIdFromPath(asset.path) === timelineId
    ) ?? null
  )
}

/** 子时间线的内容长度：最后一个片段的结束帧（至少 1 帧）。 */
export function compoundContentFrames(timeline: Timeline): number {
  let end = 0
  for (const clip of timeline.clips) end = Math.max(end, clipEndFrame(clip))
  return Math.max(1, end)
}

/** 工程里所有引用该子时间线的宿主片段。 */
export function compoundHostClips(
  project: Project,
  timelineId: string
): Array<{ timelineId: string; clip: Clip }> {
  const asset = compoundAssetOfTimeline(project, timelineId)
  if (!asset) return []
  const hosts: Array<{ timelineId: string; clip: Clip }> = []
  for (const timeline of project.timelines) {
    for (const clip of timeline.clips) {
      if (clip.assetId === asset.id) hosts.push({ timelineId: timeline.id, clip })
    }
  }
  return hosts
}

/**
 * 子时间线的上级：优先用 parentClipId 记录的宿主片段，
 * 记录失效时退回任意一个引用它的片段（复合片段被复用时也能返回）。
 */
export function compoundParentOf(
  project: Project,
  timelineId: string
): { timeline: Timeline; clip: Clip } | null {
  const child = project.timelines.find((item) => item.id === timelineId)
  if (!child) {
    // 「返回上级」按钮点了没反应，都会落到这个函数的某个 null 出口
    schemaWarnOnce(`parent-miss:${timelineId}`, CAT, '找上级失败：子时间线不存在', { timelineId })
    return null
  }
  const hosts = compoundHostClips(project, timelineId)
  const preferred = child.parentClipId
    ? hosts.find((host) => host.clip.id === child.parentClipId)
    : undefined
  if (child.parentClipId && !preferred) {
    schemaLog('info', CAT, 'parentClipId 记录的宿主片段已不存在，改用任意一个引用它的片段', {
      时间线: child.name,
      timelineId,
      parentClipId: child.parentClipId,
      可用宿主数: hosts.length
    })
  }
  const host = preferred ?? hosts[0]
  if (!host) {
    schemaWarnOnce(`parent-nohost:${timelineId}`, CAT, '找上级失败：没有任何片段引用这条子时间线', {
      时间线: child.name,
      timelineId,
      parentClipId: child.parentClipId,
      后果: '「返回上级」无处可去，这条子时间线已经是孤儿'
    })
    return null
  }
  const timeline = project.timelines.find((item) => item.id === host.timelineId)
  if (!timeline) {
    schemaWarnOnce(`parent-tl:${host.timelineId}`, CAT, '找上级失败：宿主片段所在的时间线不存在', {
      timelineId,
      宿主时间线id: host.timelineId,
      宿主片段: host.clip.id
    })
    return null
  }
  return { timeline, clip: host.clip }
}

/** 从 timelineId 出发能到达的全部子时间线（含自身）。 */
export function compoundDescendants(project: Project, timelineId: string): Set<string> {
  const seen = new Set<string>()
  const queue = [timelineId]
  while (queue.length) {
    const current = queue.shift() as string
    if (seen.has(current)) continue
    seen.add(current)
    const timeline = project.timelines.find((item) => item.id === current)
    if (!timeline) continue
    for (const clip of timeline.clips) {
      const childId = compoundChildIdOfAsset(project.assets.find((item) => item.id === clip.assetId))
      if (childId && !seen.has(childId)) queue.push(childId)
    }
  }
  return seen
}

/**
 * hostId 这条时间线（含它内部所有复合片段）是否已经用到了 targetId。
 * 用来阻止把复合片段放回它自己里面（会造成无限递归）。
 */
export function timelineReferences(project: Project, hostId: string, targetId: string): boolean {
  return compoundDescendants(project, hostId).has(targetId)
}

/** 把某个复合素材放进 hostTimelineId 会不会形成环。 */
export function compoundPlacementWouldRecurse(
  project: Project,
  hostTimelineId: string,
  asset: Asset
): boolean {
  const childId = compoundChildIdOfAsset(asset)
  if (!childId) return false
  const recurse = timelineReferences(project, childId, hostTimelineId)
  if (recurse) {
    // 拖复合片段进去「怎么都放不下」的正解：会套成环
    schemaLog('warn', CAT, '复合片段放进来会形成循环嵌套，已拒绝', {
      asset: asset.name,
      assetId: asset.id,
      目标时间线: hostTimelineId,
      子时间线: childId,
      说明: '这个复合片段（或它内部）已经用到了目标时间线，再放进去会无限递归'
    })
  }
  return recurse
}

/** 同轨右侧最近一个片段的起点（没有就是无穷远），用来限制自动伸长。 */
function roomOnTrack(clip: Clip, siblings: Clip[]): number {
  let next = Number.POSITIVE_INFINITY
  for (const other of siblings) {
    if (other.id === clip.id || other.trackId !== clip.trackId) continue
    if (other.startFrame >= clipEndFrame(clip)) next = Math.min(next, other.startFrame)
  }
  return next
}

function clampClipToAsset(clip: Clip, length: number, previousLength: number, siblings: Clip[]): Clip {
  // 完整使用整段的宿主片段跟着子时间线一起伸缩，但不能压到右边的邻居身上
  if (clip.inFrame === 0 && clip.outFrame === previousLength) {
    const limit = roomOnTrack(clip, siblings)
    const room = Number.isFinite(limit) ? Math.max(1, limit - clip.startFrame) : length
    const outFrame = Math.min(length, Math.max(1, room))
    if (outFrame < length) {
      // 「在复合片段里加长了内容，外面的片段却没跟着变长」= 右边有邻居挡着
      schemaLog('warn', CAT, '宿主片段被右侧邻居挡住，跟不上子时间线的新长度', {
        clipId: clip.id,
        trackId: clip.trackId,
        子时间线长度: length,
        实际能到: outFrame,
        少了帧: length - outFrame,
        右邻起点: Number.isFinite(limit) ? limit : '(无)',
        提示: '把右边的片段往后挪开，宿主片段才能完整显示'
      })
    }
    return outFrame === clip.outFrame ? clip : { ...clip, outFrame }
  }
  const inFrame = Math.min(clip.inFrame, Math.max(0, length - 1))
  const outFrame = Math.min(Math.max(inFrame + 1, clip.outFrame), length)
  if (inFrame === clip.inFrame && outFrame === clip.outFrame) return clip
  // 裁剪过的宿主片段：子时间线变短后裁剪范围要收进去，会看起来「自己缩短了」
  schemaLog('info', CAT, '裁剪过的宿主片段按子时间线新长度收敛', {
    clipId: clip.id,
    子时间线长度: length,
    in: `${clip.inFrame} → ${inFrame}`,
    out: `${clip.outFrame} → ${outFrame}`
  })
  return { ...clip, inFrame, outFrame }
}

/**
 * 子时间线内容变化后回写复合素材：刷新时长 / 是否有音频，
 * 并把没裁剪过的宿主片段一起伸缩（裁剪过的只做边界收敛）。
 */
export function syncCompoundAsset(project: Project, timelineId: string): Project {
  const child = project.timelines.find((item) => item.id === timelineId)
  if (!child) {
    // 在子时间线里改了东西，外面的复合片段却没更新，都从这两个出口开始查
    schemaWarnOnce(`sync-nochild:${timelineId}`, CAT, '回写复合素材失败：子时间线不存在', { timelineId })
    return project
  }
  const asset = compoundAssetOfTimeline(project, timelineId)
  if (!asset) {
    schemaWarnOnce(`sync-noasset:${timelineId}`, CAT, '回写复合素材失败：找不到指向这条子时间线的复合素材', {
      时间线: child.name,
      timelineId,
      后果: '子时间线里的改动不会反映到外层片段的长度 / 声音上'
    })
    return project
  }
  const fps = Math.max(1, project.fps)
  const previousLength = Math.max(1, asset.durationFrames)
  /**
   * 3D合成的长度是它自己的属性，不跟着内容缩：空白新建的 5 秒里可能一个片段都没有（或者只有摄像机动画），
   * 按内容算就成了 1 帧 —— 进一次「打开内部时间线」再返回，整个 3D合成就只剩 1 帧，宿主片段也被收成 1 帧。
   * 内容比它长时照样跟着变长。
   */
  const content = compoundContentFrames(child)
  const length = child.scene3d ? Math.max(previousLength, content) : content
  // 角色随内容变：往效果链里拖一段视频，它就自动变回独立画面层；
  // 效果链没有画面也就没有声音。
  const role = compoundRoleFor(project.assets, project.timelines, timelineId)
  // 动效 / 贴纸自带的声音（clip.sound）也算：不然只装着一段带声音动效的复合片段，预览和导出都收不到它的声音
  const hasAudio = role === 'effect' ? false : child.clips.some((clip) => clip.hasAudio || Boolean(clip.sound?.path))
  const assetChanged =
    previousLength !== length ||
    asset.hasAudio !== hasAudio ||
    asset.name !== child.name ||
    asset.compoundRole !== role
  const nextAsset: Asset = assetChanged
    ? {
      ...asset,
      name: child.name,
      durationFrames: length,
      durationSec: length / fps,
      hasAudio,
      compoundRole: role
    }
    : asset
  let hostsTouched = 0
  const timelines = project.timelines.map((timeline) => {
    let touched = false
    const clips = timeline.clips.map((clip) => {
      if (clip.assetId !== asset.id) return clip
      const next = clampClipToAsset(clip, length, previousLength, timeline.clips)
      const withAudio = next.hasAudio === hasAudio ? next : { ...next, hasAudio }
      if (withAudio !== clip) {
        touched = true
        hostsTouched += 1
      }
      return withAudio
    })
    return touched ? { ...timeline, clips } : timeline
  })
  if (!assetChanged && timelines.every((timeline, index) => timeline === project.timelines[index])) {
    return project
  }
  schemaLog('info', CAT, '回写复合素材', {
    子时间线: child.name,
    timelineId,
    asset: asset.name,
    assetId: asset.id,
    长度帧: previousLength === length ? length : `${previousLength} → ${length}`,
    时长秒: (length / fps).toFixed(3),
    有音频: asset.hasAudio === hasAudio ? hasAudio : `${asset.hasAudio} → ${hasAudio}`,
    角色: asset.compoundRole === role ? role : `${asset.compoundRole ?? '(未标记)'} → ${role}`,
    素材改动: assetChanged,
    宿主片段跟随: hostsTouched,
    ...(role === 'effect' && asset.hasAudio
      ? { 注意: '变成效果链后声音会被丢掉（效果链没有独立画面也没有声音）' }
      : {})
  })
  return {
    ...project,
    assets: assetChanged ? project.assets.map((item) => (item.id === asset.id ? nextAsset : item)) : project.assets,
    timelines
  }
}

/** 一次刷新全部复合素材（打开工程 / 批量编辑后用）。 */
export function syncAllCompoundAssets(project: Project): Project {
  let next = project
  let count = 0
  for (const timeline of project.timelines) {
    if (!timeline.isCompound) continue
    count += 1
    next = syncCompoundAsset(next, timeline.id)
  }
  if (count) {
    schemaLog('debug', CAT, `批量刷新 ${count} 个复合素材`, {
      有改动: next !== project,
      子时间线数: count
    })
  }
  return next
}

/**
 * 复合片段在某一帧对应的子时间线帧。
 * 宿主片段可以被裁剪 / 移动，子时间线始终从 0 开始，所以要做一次线性映射。
 */
export function compoundLocalFrame(clip: Clip, frame: number): number {
  const local = clip.inFrame + (frame - clip.startFrame)
  const max = clip.inFrame + Math.max(0, clipDurationFrames(clip) - 1)
  return Math.max(0, Math.min(max, local))
}

/**
 * 同上，但**允许越过宿主片段的范围**，一直取到子时间线的内容尽头。
 *
 * 专门给转场用。转场的过渡帧靠两侧片段没用到的源帧（handles）支撑：出场侧要取 out 点之后的帧、
 * 入场侧要取 in 点之前的帧，这些帧本来就在片段范围之外。`compoundLocalFrame` 夹的是**片段**范围，
 * 于是复合片段那一侧在过渡里会定格 —— 而视频素材那一侧夹的是**素材**范围，有余量就真的往下取。
 * 两把尺子不一样，表现就是「复合片段参与转场时总有一边是静帧」，而属性面板还会说不定格
 * （复合素材的 durationFrames 记的是子时间线长度，算出来余量是够的）。
 *
 * 这里改成夹到子时间线的内容长度，两者行为就对齐了：有余量就真过渡，没余量才定格。
 */
export function compoundHandleFrame(clip: Clip, frame: number, contentFrames: number): number {
  const local = clip.inFrame + (frame - clip.startFrame)
  return Math.max(0, Math.min(Math.max(0, contentFrames - 1), local))
}
