import { schemaLog, schemaWarnOnce } from './log'
import {
  clipEndFrame,
  createTrack,
  isEffectChainAsset,
  isOverlayAssetKind,
  normalizeTrackLayout,
  syncTimelineTracks,
  trackGroup,
  type Asset,
  type Clip,
  type Timeline,
  type Track,
  type TrackKind,
  type TrackRole
} from './schema'

const CAT = 'schema:timeline'

export function insertTrackRelative(
  tracks: Track[],
  trackId: string,
  where: 'above' | 'below'
): { tracks: Track[]; track: Track } | null {
  const index = tracks.findIndex((track) => track.id === trackId)
  if (index < 0) {
    // 界面上点了「上方/下方插入轨道」却什么都没发生，就是走到这里
    schemaLog('warn', CAT, '插入轨道失败：参照轨道不在当前时间线里', {
      trackId,
      where,
      现有轨道: tracks.map((track) => `${track.id}/${track.name}`)
    })
    return null
  }
  const group = trackGroup(tracks[index].kind)
  const kind: TrackKind = group === 'audio' ? 'audio' : group === 'subtitle' ? 'subtitle' : 'video'
  const track = createTrack(kind, '')
  const next = [...tracks]
  next.splice(where === 'above' ? index : index + 1, 0, track)
  const tracksOut = normalizeTrackLayout(next)
  const created = tracksOut.find((item) => item.id === track.id) ?? track
  schemaLog('info', CAT, '插入轨道', {
    参照: `${tracks[index].id}/${tracks[index].name}`,
    where,
    新轨道: `${created.id}/${created.name}`,
    kind,
    轨道数: `${tracks.length} → ${tracksOut.length}`,
    // normalizeTrackLayout 会重排名字，界面上「V1 变成了 V2」就是这里
    重命名: tracksOut
      .filter((item) => {
        const prev = tracks.find((old) => old.id === item.id)
        return prev && prev.name !== item.name
      })
      .map((item) => `${tracks.find((old) => old.id === item.id)?.name} → ${item.name}`)
  })
  return { tracks: tracksOut, track: created }
}

export function canRemoveTrack(tracks: Track[], trackId: string): boolean {
  const current = tracks.find((track) => track.id === trackId)
  if (!current) return false
  const group = trackGroup(current.kind)
  return tracks.filter((track) => trackGroup(track.kind) === group).length > 1
}

export function removeTrackFromTimeline(timeline: Timeline, trackId: string): Timeline | null {
  const current = timeline.tracks.find((track) => track.id === trackId)
  if (!canRemoveTrack(timeline.tracks, trackId)) {
    // 「删除轨道」点了没反应的唯一原因：这一组（字幕/视频/音频）只剩最后一条
    schemaLog('warn', CAT, '删除轨道被拒绝', {
      trackId,
      轨道: current ? `${current.kind}/${current.name}` : '(不存在)',
      原因: current ? '这一组只剩这一条轨道，至少要留一条' : '轨道不在当前时间线里',
      同组轨道数: current
        ? timeline.tracks.filter((track) => trackGroup(track.kind) === trackGroup(current.kind)).length
        : 0
    })
    return null
  }
  const dropped = timeline.clips.filter((clip) => clip.trackId === trackId)
  schemaLog('info', CAT, '删除轨道', {
    时间线: timeline.name,
    轨道: `${trackId}/${current?.name ?? '?'}`,
    kind: current?.kind,
    连带删除片段: dropped.length,
    片段: dropped.slice(0, 12).map((clip) => clip.id)
  })
  return syncTimelineTracks({
    ...timeline,
    tracks: timeline.tracks.filter((track) => track.id !== trackId),
    clips: timeline.clips.filter((clip) => clip.trackId !== trackId)
  })
}

export function clearTrackClips(timeline: Timeline, trackId: string): Timeline {
  const dropped = timeline.clips.filter((clip) => clip.trackId === trackId)
  schemaLog(dropped.length ? 'info' : 'warn', CAT, '清空轨道片段', {
    时间线: timeline.name,
    trackId,
    删除片段: dropped.length,
    片段: dropped.slice(0, 12).map((clip) => clip.id),
    ...(dropped.length ? {} : { 说明: '这条轨道本来就是空的，界面上不会有变化' })
  })
  return syncTimelineTracks({
    ...timeline,
    clips: timeline.clips.filter((clip) => clip.trackId !== trackId)
  })
}

/** 不占轨道空间的「挂在别人身上」的片段：效果 / 贴纸 / 转场 / 动效 / 效果链复合片段。 */
export function isPassthroughAsset(asset?: Asset | null): boolean {
  if (!asset) return false
  return isOverlayAssetKind(asset.kind) || asset.kind === 'motion' || isEffectChainAsset(asset)
}

export function clipBlocksLane(clip: Clip, asset?: Asset | null): boolean {
  if (isPassthroughAsset(asset)) return false
  if (!asset && (clip.effect || clip.sticker || clip.transition || clip.motion)) return false
  return true
}

/**
 * 片段能不能放到这条轨道上。返回拒绝理由（能放就返回 null）。
 * 拆出来单独存在，是为了让「拖过去放不下」在日志里有个明确的说法。
 */
function trackRejectReason(track: Track, clip: Clip, asset?: Asset | null): string | null {
  if (track.kind === 'subtitle') {
    if (asset?.kind === 'subtitle' || asset?.kind === 'image') return null
    return `字幕轨只收字幕和图片，这个是 ${asset ? asset.kind : '未知素材'}`
  }
  if (track.kind === 'audio') {
    // 分离的原声仍引用原视频文件。只看当前片段使用的流，允许单独放到音频轨。
    if (clip.hasVideo) return '音频轨放不了带画面的片段'
    if (!clip.hasAudio) return '音频轨要求片段有音频流，这个片段没有'
    if (
      asset &&
      (asset.kind === 'image' ||
        asset.kind === 'subtitle' ||
        asset.kind === 'motion' ||
        isOverlayAssetKind(asset.kind))
    ) {
      return `音频轨放不了带画面的素材（${asset.kind}）`
    }
    return null
  }
  if (track.kind === 'video' || track.kind === 'mixed') return null
  return `未知轨道类型 ${String(track.kind)}`
}

export function clipFitsTrack(track: Track, clip: Clip, asset?: Asset | null): boolean {
  const reason = trackRejectReason(track, clip, asset)
  if (reason) {
    // 拖拽悬停会逐帧调这个判断，同一种组合只记一次就够说明问题了
    schemaWarnOnce(
      `fit:${track.kind}:${asset?.kind ?? 'none'}:${clip.hasAudio ? 'a' : ''}${clip.hasVideo ? 'v' : ''}`,
      CAT,
      `片段放不进这条轨道：${reason}`,
      {
        轨道类型: track.kind,
        素材类型: asset?.kind ?? '(没有素材)',
        素材: asset?.name,
        片段流: `${clip.hasVideo ? 'video' : ''}${clip.hasAudio ? '+audio' : ''}` || '(无)',
        说明: '同一种组合只记一次；界面表现是拖过去落不下 / 右键菜单项灰掉'
      }
    )
    return false
  }
  return true
}

/**
 * 混合轨道里视频层与音频层相互独立：
 * lane='video' 只和占视频层的片段冲突；lane='audio' 只和占音频层的片段冲突；
 * lane 省略时按整条轨道判断（旧行为）。
 */
export function clipConflictsLane(
  clip: Clip,
  asset: Asset | undefined,
  lane?: 'video' | 'audio'
): boolean {
  if (isPassthroughAsset(asset)) return false
  if (!asset && (clip.effect || clip.sticker || clip.transition || clip.motion)) return false
  if (lane === 'audio') return clip.hasAudio
  if (lane === 'video') return clip.hasVideo
  return true
}

/**
 * 给「包装」片段（效果 / 动效 / 贴纸）挑一条**叠加轨**：宿主画面轨之上、在这个时间区间空闲的那条。
 *
 * ## 为什么需要它
 *
 * 效果、动效、贴纸在 `clipConflictsLane` 里是「不占轨道空间」的（`isPassthroughAsset`）——
 * 这对渲染是对的（它们本来就该压在画面上），但对**编辑**是灾难：
 * 因为不占位，`resolveUnoccupiedStart` 永远不会把它们推开，于是 N 个效果全部
 * 重叠堆在同一条轨道的同一行上。时间线上看是一团糊，点不中、拖不动，
 * 也没法通过上下位置调整叠加顺序。
 *
 * 所以落点策略必须和冲突判定分开：**冲突判定说「能叠」，落点策略说「别叠」。**
 *
 * ## 为什么必须在宿主轨「之上」
 *
 * 效果只向下找它作用的画面层（见预览引擎的 `effectTargetIndex`）。
 * 轨道数组里**越靠前越靠上**，图层栈里上层轨在后 —— 所以效果放在宿主轨之前（上方），
 * 才能在栈里排到宿主画面之后，往下找时命中宿主。放到下面就找不到目标，效果直接失效。
 *
 * ## 挑选顺序：从贴着宿主的那条开始往上找
 *
 * 优先用离宿主最近的空闲轨，而不是最上面那条。这样轨道栈保持紧凑 ——
 * 否则加几个效果就会在中间留下一堆空轨。
 *
 * @param fromFrame 效果要占的时间区间（时间线帧），左闭右开
 * @returns 找到的轨道；宿主轨之上没有空闲画面轨时返回 `null`（调用方应当新建一条）
 */
export function findOverlayTrackWithRoom(
  timeline: Timeline,
  hostTrackId: string,
  fromFrame: number,
  toFrame: number
): Track | null {
  const hostIndex = timeline.tracks.findIndex((track) => track.id === hostTrackId)
  if (hostIndex < 0) {
    schemaLog('warn', CAT, '找叠加轨失败：宿主轨不在这条时间线上', { hostTrackId })
    return null
  }
  const from = Math.min(fromFrame, toFrame)
  const to = Math.max(fromFrame, toFrame)
  /**
   * 重叠判定要算上**所有**片段，包括其它效果。
   *
   * 这里刻意不用 `clipConflictsLane` —— 那个函数的语义是「渲染上能不能共存」，
   * 效果之间当然能共存。而这里问的是「视觉上会不会糊成一行」，答案是会。
   */
  const free = (trackId: string): boolean =>
    !timeline.clips.some((clip) => {
      if (clip.trackId !== trackId) return false
      const end = clip.startFrame + Math.max(0, clip.outFrame - clip.inFrame)
      return clip.startFrame < to && from < end
    })

  // 从 hostIndex - 1 往 0 走 = 从贴着宿主的那条往上找
  for (let index = hostIndex - 1; index >= 0; index -= 1) {
    const track = timeline.tracks[index] as Track
    if (trackGroup(track.kind) !== 'video') continue
    if (track.locked || track.muted || track.solo || track.fxHidden) continue
    if (free(track.id)) return track
  }
  return null
}

/**
 * 给「作用在某一段画面上的效果」（调色、变换、滤镜）挑落点。
 *
 * ## 为什么不能直接用 `findOverlayTrackWithRoom`
 *
 * 那个函数只找「宿主之上、这段时间空着的第一条画面轨」，**中间隔着什么它不管**。
 * 而效果在渲染时是往下找「最近的那层画面」作用的（预览引擎的 `effectTargetIndex`）。
 * 于是只要宿主上方已经有一条动效标题 / B-roll 占着 V2，效果就被放到 V3，
 * 往下找时先碰到的是 V2 上的标题 —— 调色调到了字上、`变换`（等比缩放填满）
 * 把标题放大挪出画面，而真正的视频一帧没动。
 *
 * 日志里实测到的就是这种层栈：
 * `0:video/…  1:motion/章节小标 +1轮效果  2:effect/变换` ——
 * 「时间线上有包装片段、画面上却没有」和「调色只调了一部分、段与段分两条轨」都是它。
 *
 * ## 规则
 *
 * 从贴着宿主的那条轨往上找，**只允许越过「这段时间里只有效果」的轨**：
 * - 碰到一条这段时间空着的轨 → 就用它（和宿主之间只隔着效果，目标一定是宿主）
 * - 碰到这段时间里有画面 / 动效 / 贴纸的轨 → 停，不能再往上
 * - 停下时在「最后一条可越过的轨」上方新建一条（没有可越过的就是宿主正上方）
 *
 * 这样调色、变换永远紧贴宿主，动效和贴纸始终压在它们上面、不会被效果改到。
 *
 * @returns `{ trackId }` 现成可用的轨；`{ insertAbove }` 需要在这条轨上方新建；宿主不存在时 null
 */
export function findEffectLaneForHost(
  timeline: Timeline,
  hostTrackId: string,
  fromFrame: number,
  toFrame: number,
  assetOf?: (clip: Clip) => Asset | undefined
): { trackId: string } | { insertAbove: string } | null {
  const hostIndex = timeline.tracks.findIndex((track) => track.id === hostTrackId)
  if (hostIndex < 0) return null
  const from = Math.min(fromFrame, toFrame)
  const to = Math.max(fromFrame, toFrame)
  const overlapping = (trackId: string): Clip[] =>
    timeline.clips.filter((clip) => {
      if (clip.trackId !== trackId) return false
      const end = clip.startFrame + Math.max(0, clip.outFrame - clip.inFrame)
      return clip.startFrame < to && from < end
    })
  const isEffectOnly = (clip: Clip): boolean => {
    const asset = assetOf?.(clip)
    if (asset) return asset.kind === 'effect' || isEffectChainAsset(asset)
    return Boolean(clip.effect)
  }
  let anchor = hostTrackId
  for (let index = hostIndex - 1; index >= 0; index -= 1) {
    const track = timeline.tracks[index] as Track
    if (trackGroup(track.kind) !== 'video') break
    const hits = overlapping(track.id)
    if (!hits.length && !track.locked && !track.muted && !track.solo && !track.fxHidden) return { trackId: track.id }
    if (!hits.every(isEffectOnly)) break
    anchor = track.id
  }
  return { insertAbove: anchor }
}

/**
 * 给一段音频按**用途**挑一条音频轨。
 *
 * ## 为什么需要它
 *
 * 之前挑音频轨的写法全是 `tracks.find((t) => t.kind === 'audio')` —— 永远命中 A1。
 * 配音先占了 A1，之后音效、配乐都往 A1 挤；挤不进去就被 `resolveUnoccupiedStart`
 * 横向推到配音末尾，于是 9 个音效串成一条紧密的链、全堆在片子最后。
 * 这不是避让算法的错，是**根本没人告诉它「音效该有自己的轨」**。
 *
 * ## 挑选顺序
 *
 * 1. **已标记同 role 且该区间空闲的轨** —— 正常情况走这里，音效反复落在同一条音效轨上
 * 2. **已标记同 role 但被占** —— 说明这个用途的音频在这个时间点重叠了（两个音效叠在一起是
 *    合理需求），继续往下找同 role 的其它轨，都满了就新建一条同 role 的
 * 3. **没有任何 role 标记的音频轨** —— 存量工程的轨都是这样。按「先到先得」收养一条：
 *    第一个来的用途把它标记成自己的。这样老工程打开后不会凭空多出一堆空轨，
 *    而新落的素材又能开始分轨
 * 4. 都没有 → 返回 null，调用方新建
 *
 * ## 为什么不写死 A1=配音 / A2=音效 / A3=配乐
 *
 * 那样没有配乐的片子会留一条空的 A3；而有两条配乐、三组音效时又不够用。
 * 按 role 动态分配意味着轨道数量始终等于实际用到的音频种类数。
 *
 * @param role 这段音频的用途
 * @param fromFrame 要占的时间区间（时间线帧），左闭右开。用来判断同 role 的轨是否已被占用
 * @param assetOf 按片段查素材。给了才能推断「没标记的旧轨里装的是什么」（见 ③）
 * @returns 该用的轨；需要新建时返回 null
 */
export function resolveAudioLane(
  timeline: Timeline,
  role: TrackRole,
  fromFrame: number,
  toFrame: number,
  assetOf?: (clip: Clip) => Asset | undefined
): Track | null {
  const from = Math.min(fromFrame, toFrame)
  const to = Math.max(fromFrame, toFrame)
  const free = (trackId: string): boolean =>
    !timeline.clips.some((clip) => {
      if (clip.trackId !== trackId) return false
      const end = clip.startFrame + Math.max(0, clip.outFrame - clip.inFrame)
      return clip.startFrame < to && from < end
    })
  const audioTracks = timeline.tracks.filter((track) => track.kind === 'audio' && !track.locked && !track.muted && !track.solo)

  // ① 同 role 且空闲 —— 绝大多数调用走这条
  const sameRoleFree = audioTracks.find((track) => track.role === role && free(track.id))
  if (sameRoleFree) return sameRoleFree

  // ② 同 role 全被占 → 交给调用方新建一条同 role 的（两个音效要叠在同一时刻是合理的）
  if (audioTracks.some((track) => track.role === role)) return null

  /**
   * ③ 收养一条还没有用途标记的轨 —— **只收养空轨，或装的本来就是同一种声音的轨**。
   *
   * 存量工程的音频轨全都没有 role。直接新建的话老工程一落素材就会在空着的 A1 旁边
   * 长出 A2、A3，所以先收养。
   *
   * 旧实现是「空闲的优先，没有空闲的就取第一条没标记的」（`?? unmarked[0]`）。
   * 这正是「音效全堆在配音末尾」没修掉的那一半：配音落在没标记的 A1 上，
   * 第一个音效来了发现没有 sfx 轨，于是把**装着配音、此刻正被占着**的 A1 收养成音效轨，
   * 音效落上去又被横向避让推到配音末尾 —— 之后所有音效都跟着这条「音效轨」走。
   * 还顺手把配音那条轨标成了 sfx，后面配乐也分不开了。
   *
   * 现在：轨上有片段时先按内容推断它装的是什么（`inferAudioRole`），
   * 推断不出或与要落的用途不同就不碰；并且必须在这个区间空闲。
   */
  const unmarked = audioTracks.filter((track) => track.role === undefined)
  const contentRole = (trackId: string): TrackRole | 'empty' | 'mixed' => {
    const clips = timeline.clips.filter((clip) => clip.trackId === trackId)
    if (!clips.length) return 'empty'
    const roles = new Set(clips.map((clip) => inferAudioRole(assetOf?.(clip)) ?? 'unknown'))
    if (roles.size !== 1) return 'mixed'
    const only = [...roles][0]
    return only === 'unknown' ? 'mixed' : (only as TrackRole)
  }
  const adoptable = unmarked.filter((track) => {
    const content = contentRole(track.id)
    return content === 'empty' || content === role
  })
  const adopted = adoptable.find((track) => free(track.id))
  if (adopted) return adopted

  // ④ 全是别的用途的轨，且都占着 → 新建
  return null
}

/**
 * 按素材推断一段音频的用途。给「没标记 role 的旧轨」和「素材库里拖进来的音频」用。
 *
 * 只根据**确定的**信息判断：生成来源（`synthesized`）和实拍视频的同期声。
 * 用户自己导入的普通音频文件推断不出来（可能是配乐，也可能是一段旁白），返回 undefined，
 * 调用方按「不确定」处理 —— 猜错的代价是把配乐和配音塞进同一条轨。
 */
export function inferAudioRole(
  asset: Pick<Asset, 'kind' | 'synthesized' | 'path' | 'name'> | undefined
): TrackRole | undefined {
  if (!asset) return undefined
  if (asset.synthesized === 'tts') return 'voice'
  if (asset.synthesized === 'music') return 'music'
  if (asset.synthesized === 'sfx') return 'sfx'
  const file = (asset.path || asset.name || '').replace(/\\/g, '/').split('/').pop() ?? ''
  // 内置音效落盘时的文件名是 sfx-<id>-v<音量>，自定义音效是 csfx-
  if (/^c?sfx-/i.test(file)) return 'sfx'
  // YuE 配乐产物（yue2-<时间戳>.wav）
  if (/^yue2?-\d+/i.test(file)) return 'music'
  // 实拍视频拆出来的同期声就是人声
  if (asset.kind === 'video') return 'voice'
  return undefined
}

export function resolveUnoccupiedStart(
  clips: Clip[],
  trackId: string,
  startFrame: number,
  durationFrames: number,
  ignoreClipId?: string,
  assetOf?: (clip: Clip) => Asset | undefined,
  lane?: 'video' | 'audio'
): number {
  const span = Math.max(1, Math.floor(durationFrames))
  const occupied = clips
    .filter(
      (clip) =>
        clip.trackId === trackId &&
        clip.id !== ignoreClipId &&
        clipConflictsLane(clip, assetOf?.(clip), lane)
    )
    .map((clip) => ({ start: clip.startFrame, end: clipEndFrame(clip) }))
    .sort((a, b) => a.start - b.start || a.end - b.end)

  const overlaps = (start: number): boolean => {
    const end = start + span
    return occupied.some((range) => start < range.end && end > range.start)
  }

  const wanted = Math.max(0, Math.floor(startFrame))
  if (!overlaps(wanted)) return wanted

  const blockers = occupied.filter((range) => wanted < range.end && wanted + span > range.start)
  const candidates = [0]
  for (const range of occupied) {
    candidates.push(range.end)
    candidates.push(Math.max(0, range.start - span))
  }
  let best = wanted
  let bestDist = Number.POSITIVE_INFINITY
  for (const candidate of candidates) {
    const start = Math.max(0, Math.floor(candidate))
    if (overlaps(start)) continue
    const dist = Math.abs(start - wanted)
    if (dist < bestDist) {
      bestDist = dist
      best = start
    }
  }
  if (bestDist === Number.POSITIVE_INFINITY) {
    const last = occupied[occupied.length - 1]
    const fallback = last ? last.end : 0
    // 轨道被占满，没有任何位置能塞下 span 帧，只能扔到最后一个片段后面
    schemaLog('warn', CAT, '轨道上找不到容得下片段的空位，落到轨道末尾', {
      trackId,
      lane: lane ?? '(整条轨道)',
      想放在: wanted,
      实际落点: fallback,
      偏移帧: fallback - wanted,
      片段长度帧: span,
      占用区间数: occupied.length,
      挡路的: blockers.slice(0, 6).map((range) => `${range.start}~${range.end}`)
    })
    return fallback
  }
  // 「我明明拖到了这个位置，片段却跑到别处」的唯一原因就是这里的避让
  schemaLog('info', CAT, '目标位置被占，片段自动避让', {
    trackId,
    lane: lane ?? '(整条轨道)',
    想放在: wanted,
    实际落点: best,
    偏移帧: best - wanted,
    片段长度帧: span,
    占用区间数: occupied.length,
    挡路的: blockers.slice(0, 6).map((range) => `${range.start}~${range.end}`),
    ...(ignoreClipId ? { 忽略片段: ignoreClipId } : {})
  })
  return best
}

export function neighborBounds(clip: Clip, clips: Clip[], assetOf?: (clip: Clip) => Asset | undefined): {
  prevEnd: number
  nextStart: number
} {
  const others = clips.filter(
    (item) => item.trackId === clip.trackId && item.id !== clip.id && clipBlocksLane(item, assetOf?.(item))
  )
  let prevEnd = 0
  let nextStart = Number.POSITIVE_INFINITY
  for (const other of others) {
    const end = clipEndFrame(other)
    if (end <= clip.startFrame) prevEnd = Math.max(prevEnd, end)
    if (other.startFrame >= clipEndFrame(clip)) nextStart = Math.min(nextStart, other.startFrame)
  }
  return { prevEnd, nextStart }
}
