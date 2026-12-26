import {
  audioSoloActive,
  trackPlaysAudio,
  clipDurationFrames,
  clipEndFrame,
  clipIsPreviewHidden,
  isEffectChainAsset,
  trackGroup,
  type Asset,
  type Clip,
  type Timeline,
  type Track,
  type TrackRole
} from './schema'
import { clipConflictsLane, inferAudioRole } from './timelineEdit'
import { schemaLog } from './log'

const CAT = 'schema:gaps'

/**
 * 时间线空隙的检查。
 *
 * ## 为什么需要它
 *
 * 这套 schema 里**没有 gap 类型**：空隙是纯隐式的（`next.startFrame > clipEndFrame(prev)`），
 * 没有校验、没有告警、没有闭合原语。结果是任何一处落点算错都会静默变成一个洞：
 * 画面那边是黑场，音频那边是一段绝对静音，而用户只有在导出成片之后才听得出来。
 *
 * [OpenTimelineIO](https://opentimelineio.readthedocs.io/en/stable/tutorials/otio-timeline-structure.html)
 * 把 Gap 做成和 Clip、Transition 并列的一等公民就是为了这个：空隙必须是显式的、
 * 可检查的、可断言的。这个文件不改 schema（那样要动持久化格式），
 * 而是补上「随时能把空隙算出来」的能力，让空隙从隐式变成可断言。
 *
 * ## 核心不变量
 *
 * **音频轨在「有内容的区间」内不允许有空隙。**
 *
 * 口播的声音是主线、画面是变量：画面空隙可以接受（补 B-roll、补字幕卡、补底图），
 * 音频空隙永远不可接受。违反就说明上游算错了，应该在那一刻炸出来。
 */

export type Gap = {
  trackId: string
  trackName: string
  /** 空隙在时间线上的范围（帧），`[fromFrame, toFrame)` */
  fromFrame: number
  toFrame: number
  lengthFrames: number
  /** 空隙前后那两条片段的 id。前面没有片段（轨道开头的空隙）时 `before` 为 null */
  before: string | null
  after: string
}

export type GapScanOptions = {
  /** 只查这些轨道组。默认查全部 */
  groups?: Array<'video' | 'audio' | 'subtitle'>
  /**
   * 忽略短于这么多帧的空隙。
   *
   * 默认 1 = 一帧都不放过。放宽到 2 可以跳过「相邻两段之间差一帧」这类
   * 由取整产生的、听不出来的缝，用于只想抓真问题的场景。
   */
  minFrames?: number
  /**
   * 轨道开头（第一条片段之前）的空白算不算空隙。
   *
   * 默认不算：片头留空是常规操作（等 BGM 起、等标题动画），不是错误。
   * 音频连续性检查会单独开启它 —— 配音轨从第 3 秒才开始发声通常确实是问题。
   */
  includeLeading?: boolean
}

/** 这条片段占不占轨道空间。挂载型（效果/贴纸/动效/转场）不占位，不参与空隙判定 */
function occupies(clip: Clip, asset: Asset | undefined): boolean {
  if (clip.hasVideo && clip.hasAudio) return clipConflictsLane(clip, asset, undefined)
  return clipConflictsLane(clip, asset, clip.hasAudio ? 'audio' : 'video')
}

/**
 * 找出时间线上所有的空隙。
 *
 * 逐轨扫描：把该轨占位的片段按起点排序，相邻两条之间 `startFrame > 上一条末尾` 就是空隙。
 * 重叠（`startFrame < 上一条末尾`）不算空隙，那是另一类问题，由 `findOverlaps` 管。
 */
export function findGaps(
  timeline: Timeline,
  assets: Asset[],
  options: GapScanOptions = {}
): Gap[] {
  const minFrames = Math.max(1, Math.round(options.minFrames ?? 1))
  const byId = new Map(assets.map((asset) => [asset.id, asset]))
  const gaps: Gap[] = []

  for (const track of timeline.tracks) {
    if (options.groups && !options.groups.includes(trackGroup(track.kind))) continue
    const clips = timeline.clips
      .filter((clip) => clip.trackId === track.id && occupies(clip, byId.get(clip.assetId)))
      .filter((clip) => clipDurationFrames(clip) > 0)
      .sort((a, b) => a.startFrame - b.startFrame)
    if (!clips.length) continue

    let cursor = 0
    let previous: string | null = null
    for (const clip of clips) {
      if (previous === null && !options.includeLeading) {
        cursor = clipEndFrame(clip)
        previous = clip.id
        continue
      }
      const length = clip.startFrame - cursor
      if (length >= minFrames) {
        gaps.push({
          trackId: track.id,
          trackName: track.name,
          fromFrame: cursor,
          toFrame: clip.startFrame,
          lengthFrames: length,
          before: previous,
          after: clip.id
        })
      }
      cursor = Math.max(cursor, clipEndFrame(clip))
      previous = clip.id
    }
  }
  return gaps
}

/** 时间线界面上一段能选中、能删除的空隙，`[fromFrame, toFrame)` */
export type TrackGapSpan = { fromFrame: number; toFrame: number }

/**
 * 一条轨道上用户能点选、能删除的空隙（时间线界面的「删除空隙」用）。
 *
 * 和 `findGaps` 的口径不同，因为这里要和**眼睛看到的**一致：
 * - 轨道上所有片段都算占位，效果 / 贴纸 / 动效这类挂载型也算 —— 它们在轨道上就是一个看得见的块，
 *   块底下不能被当成空隙（否则点在块的缝里选中了一段「空隙」，删掉后后面的片段压到块上去）；
 * - 轨道开头（0 帧到第一条片段）的空白算空隙；
 * - 最后一条片段之后的空白**不算**：那是时间线尾巴，不是空隙。
 *
 * 重叠的片段先合并成连续区间再找缝，按起点从左到右返回。
 */
export function trackGapSpans(timeline: Timeline, trackId: string): TrackGapSpan[] {
  const spans = timeline.clips
    .filter((clip) => clip.trackId === trackId && clipDurationFrames(clip) > 0)
    .map((clip) => [clip.startFrame, clipEndFrame(clip)] as const)
    .sort((a, b) => a[0] - b[0])
  const out: TrackGapSpan[] = []
  let cursor = 0
  for (const [from, to] of spans) {
    if (from > cursor) out.push({ fromFrame: cursor, toFrame: from })
    cursor = Math.max(cursor, to)
  }
  return out
}

export type Overlap = {
  trackId: string
  trackName: string
  /** 重叠区间（帧） */
  fromFrame: number
  toFrame: number
  earlier: string
  later: string
}

/**
 * 找出同轨片段的重叠。
 *
 * 涟漪、滚动、滑动这三个工具的全部意义都建立在「同轨片段首尾相接、不能重叠」之上，
 * 所以重叠不只是显示问题 —— 它会让后续的编辑操作算出莫名其妙的结果。
 */
export function findOverlaps(timeline: Timeline, assets: Asset[]): Overlap[] {
  const byId = new Map(assets.map((asset) => [asset.id, asset]))
  const out: Overlap[] = []
  for (const track of timeline.tracks) {
    const clips = timeline.clips
      .filter((clip) => clip.trackId === track.id && occupies(clip, byId.get(clip.assetId)))
      .filter((clip) => clipDurationFrames(clip) > 0)
      .sort((a, b) => a.startFrame - b.startFrame)
    for (let index = 1; index < clips.length; index += 1) {
      const previous = clips[index - 1] as Clip
      const current = clips[index] as Clip
      const previousEnd = clipEndFrame(previous)
      if (current.startFrame < previousEnd) {
        out.push({
          trackId: track.id,
          trackName: track.name,
          fromFrame: current.startFrame,
          toFrame: Math.min(previousEnd, clipEndFrame(current)),
          earlier: previous.id,
          later: current.id
        })
      }
    }
  }
  return out
}

/**
 * 找出过短的片段（碎片）。
 *
 * 粗剪之后留下的 1–2 帧片段在导出时就是一声咔嗒。schema 层没有最短片段约束
 * （`splitClipAt` 只要求切点在片段内部），所以只能事后查。
 */
export function findSlivers(
  timeline: Timeline,
  assets: Asset[],
  minFrames = 5
): Array<{ clipId: string; trackId: string; trackName: string; frames: number }> {
  const byId = new Map(assets.map((asset) => [asset.id, asset]))
  const out: Array<{ clipId: string; trackId: string; trackName: string; frames: number }> = []
  for (const clip of timeline.clips) {
    if (!occupies(clip, byId.get(clip.assetId))) continue
    const frames = clipDurationFrames(clip)
    if (frames > 0 && frames < minFrames) {
      const track = timeline.tracks.find((item) => item.id === clip.trackId)
      // A whole short sound on a designated SFX track is intentional. Still warn on
      // cuts from longer sounds, voice, music, and clips carrying any picture.
      const sound = byId.get(clip.assetId)
      if (track?.role === 'sfx' && clip.hasAudio && !clip.hasVideo && sound?.kind === 'audio'
        && clip.inFrame === 0 && clip.outFrame === sound.durationFrames && frames === sound.durationFrames) continue
      out.push({
        clipId: clip.id,
        trackId: clip.trackId,
        trackName: track?.name ?? clip.trackId,
        frames
      })
    }
  }
  return out
}

/**
 * 这条片段出不出「画面」。
 *
 * 算：视频、图片、动效、贴纸、出画面的复合片段（含 MG 场景渲出来的视频）。
 * 不算：字幕（压在黑场上的字幕还是黑场）、效果 / 转场 / 效果链（它们只加工下层画面）、隐藏的片段、音频。
 */
export function clipProducesPicture(clip: Clip, asset: Asset | undefined, track?: Track): boolean {
  if (!clip.hasVideo || clipDurationFrames(clip) <= 0 || !asset) return false
  if (clipIsPreviewHidden(clip, track, asset)) return false
  if (track && trackGroup(track.kind) === 'subtitle') return false
  if (asset.kind === 'audio' || asset.kind === 'subtitle' || asset.kind === 'effect' || asset.kind === 'transition') return false
  return !isEffectChainAsset(asset)
}

/** 能把黑场盖住的「画面底」：出画面的片段里去掉贴纸（贴纸只是压在上面的小元素） */
function clipCoversFrame(clip: Clip, asset: Asset | undefined, track?: Track): boolean {
  return clipProducesPicture(clip, asset, track) && asset?.kind !== 'sticker'
}

/** 轨道发不发声：和预览、导出混音同一口径（schema.ts trackPlaysAudio） */
function trackAudible(timeline: Timeline, track: Track | undefined): boolean {
  return trackPlaysAudio(track, audioSoloActive(timeline.tracks, timeline.clips))
}

/** 这条片段出不出声：有音频流（或挂着动效自带的声音）、没隐藏、轨道发声、音量不是 0 */
export function clipProducesSound(timeline: Timeline, clip: Clip): boolean {
  if (clip.hidden || clipDurationFrames(clip) <= 0) return false
  if (!clip.hasAudio && !clip.sound?.path) return false
  if (!trackAudible(timeline, timeline.tracks.find((item) => item.id === clip.trackId))) return false
  const keys = clip.volumeKeyframes
  if (keys?.length) return keys.some((key) => key.value > 0.001)
  return (clip.volume ?? 1) > 0.001
}

/** 画面到哪一帧结束：最后一个出画面的片段的末尾。一个画面都没有时是 0 */
export function pictureEndFrame(timeline: Timeline, assets: Asset[]): number {
  const byId = new Map(assets.map((asset) => [asset.id, asset]))
  const tracks = new Map(timeline.tracks.map((track) => [track.id, track]))
  let end = 0
  for (const clip of timeline.clips) {
    if (clipProducesPicture(clip, byId.get(clip.assetId), tracks.get(clip.trackId))) end = Math.max(end, clipEndFrame(clip))
  }
  return end
}

/** 声音到哪一帧结束：最后一个出声的片段的末尾 */
export function soundEndFrame(timeline: Timeline): number {
  let end = 0
  for (const clip of timeline.clips) {
    if (clipProducesSound(timeline, clip)) end = Math.max(end, clipEndFrame(clip))
  }
  return end
}

export type AudioTailClip = {
  clipId: string
  trackId: string
  trackName: string
  /** 这段声音的用途（轨道标的用途，没标就按素材猜） */
  role?: TrackRole
  name?: string
  endFrame: number
  /** 伸出画面结尾多少帧 */
  overFrames: number
}

export type AudioTail = {
  /** 画面到哪一帧结束 */
  pictureEndFrame: number
  /** 声音到哪一帧结束 */
  soundEndFrame: number
  /** 画面结束后还响多少帧。0 = 没有尾巴（或整条时间线没有画面，无从比较） */
  frames: number
  /** 伸出画面结尾的发声片段，伸得最远的在前 */
  clips: AudioTailClip[]
}

/**
 * 画面结束之后还在响的声音 —— 导出后就是「末尾一段黑屏、只有声音」。
 *
 * 最常见的来源是配乐：生成 / 导入的整首歌比片子长，默认从第 0 帧铺满整首，
 * 而导出长度按「所有片段里最晚结束的那个」算，于是画面停了、歌还在唱。
 * 这里只报事实（谁伸出去多少帧），怎么修由调用方决定：配乐适配（fit_music）、
 * 裁掉 + 淡出、或者导出时截到画面结束。
 */
export function findAudioTail(timeline: Timeline, assets: Asset[]): AudioTail {
  const picture = pictureEndFrame(timeline, assets)
  const byId = new Map(assets.map((asset) => [asset.id, asset]))
  const clips: AudioTailClip[] = []
  let soundEnd = 0
  for (const clip of timeline.clips) {
    if (!clipProducesSound(timeline, clip)) continue
    const end = clipEndFrame(clip)
    soundEnd = Math.max(soundEnd, end)
    if (picture > 0 && end > picture) {
      const track = timeline.tracks.find((item) => item.id === clip.trackId)
      const asset = byId.get(clip.assetId)
      clips.push({
        clipId: clip.id,
        trackId: clip.trackId,
        trackName: track?.name ?? clip.trackId,
        role: track?.role ?? (clip.hasAudio ? inferAudioRole(asset) : 'sfx'),
        name: asset?.name,
        endFrame: end,
        overFrames: end - picture
      })
    }
  }
  clips.sort((a, b) => b.overFrames - a.overFrames)
  return {
    pictureEndFrame: picture,
    soundEndFrame: soundEnd,
    frames: picture > 0 ? Math.max(0, soundEnd - picture) : 0,
    clips
  }
}

export type BlackRange = {
  /** `[fromFrame, toFrame)` */
  fromFrame: number
  toFrame: number
  lengthFrames: number
}

/**
 * 成片里整帧黑场的区间：`[0, 画面结束)` 里没有任何「画面底」盖住的地方。
 *
 * 和 `findGaps` 的画面轨空隙不同：那是逐轨算的，V1 空着但 V2 有画面并不是黑场；
 * 这里把所有画面轨合起来看，算的是观众真正会看到的黑屏。
 * 画面结束之后的部分不在这里报（那是 `findAudioTail` 的事）。
 */
export function findBlackRanges(
  timeline: Timeline,
  assets: Asset[],
  options: { minFrames?: number; endFrame?: number } = {}
): BlackRange[] {
  const minFrames = Math.max(1, Math.round(options.minFrames ?? 1))
  const byId = new Map(assets.map((asset) => [asset.id, asset]))
  const tracks = new Map(timeline.tracks.map((track) => [track.id, track]))
  const end = Math.max(0, Math.round(options.endFrame ?? pictureEndFrame(timeline, assets)))
  const spans = timeline.clips
    .filter((clip) => clipCoversFrame(clip, byId.get(clip.assetId), tracks.get(clip.trackId)))
    .map((clip) => [clip.startFrame, clipEndFrame(clip)] as const)
    .sort((a, b) => a[0] - b[0])
  const out: BlackRange[] = []
  const push = (from: number, to: number): void => {
    const clipped = Math.min(to, end)
    if (clipped - from >= minFrames) out.push({ fromFrame: from, toFrame: clipped, lengthFrames: clipped - from })
  }
  let cursor = 0
  for (const [from, to] of spans) {
    if (cursor >= end) break
    if (from > cursor) push(cursor, from)
    cursor = Math.max(cursor, to)
  }
  if (cursor < end) push(cursor, end)
  return out
}

/**
 * 哪些音频轨要求「有内容的区间内不许断」：人声（配音 / 口播分离出来的原声）。
 *
 * 音效轨、配乐轨、底噪轨不算：音效本来就是一下一下的，中间当然空着；配乐晚一拍进、
 * 两段配乐之间留一口气都是正常编排。把它们也按人声的标准查，体检会一直报「必须修」，
 * 模型就会去把配乐拖回第 0 帧、把音效挤成一串 —— 修出新的错。
 * 没标用途的老轨道按内容猜：里面全是音效 / 配乐素材就不查，否则按人声查（旧行为）。
 */
function continuityTrackIds(timeline: Timeline, assets: Asset[]): Set<string> {
  const byId = new Map(assets.map((asset) => [asset.id, asset]))
  const ids = new Set<string>()
  for (const track of timeline.tracks) {
    if (track.kind !== 'audio') continue
    if (track.role) {
      if (track.role === 'voice') ids.add(track.id)
      continue
    }
    const roles = timeline.clips
      .filter((clip) => clip.trackId === track.id && clip.hasAudio)
      .map((clip) => inferAudioRole(byId.get(clip.assetId)))
    if (!roles.length || roles.some((role) => role === undefined || role === 'voice')) ids.add(track.id)
  }
  return ids
}

function continuityGaps(timeline: Timeline, assets: Asset[]): Gap[] {
  const ids = continuityTrackIds(timeline, assets)
  return findGaps(timeline, assets, {
    groups: ['audio'],
    includeLeading: true,
    // 1 帧的缝在音频上听不出来（33ms 静音），不值得报
    minFrames: 2
  }).filter((gap) => ids.has(gap.trackId))
}

/**
 * 音频连续性检查 —— 这是**不变量**，不是建议。
 *
 * 返回非空数组就意味着成品里会有一段绝对静音。口播的声音是主线，
 * 人声之间突然掉到数字静音，听感上比留一点气口更像「机器剪的」。
 *
 * 注意 `includeLeading: true`：音频轨从第 3 秒才开始发声通常确实是错的
 * （画面轨片头留空是常规操作，音频轨不是）。
 */
export function assertAudioContinuity(timeline: Timeline, assets: Asset[]): Gap[] {
  const gaps = continuityGaps(timeline, assets)
  if (gaps.length) {
    schemaLog('warn', CAT, '音频轨有空隙：成品里这些位置会是绝对静音', {
      段数: gaps.length,
      前几处: gaps.slice(0, 6).map((gap) => `${gap.trackName} ${gap.fromFrame}–${gap.toFrame}帧`)
    })
  }
  return gaps
}

export type TimelineHealth = {
  gaps: Gap[]
  audioGaps: Gap[]
  overlaps: Overlap[]
  slivers: Array<{ clipId: string; trackId: string; trackName: string; frames: number }>
  /** 引用不到素材的片段：渲染时会被整条丢掉 */
  orphans: Array<{ clipId: string; assetId: string }>
  /** 起点为负或时长为 0 的片段 */
  degenerate: Array<{ clipId: string; reason: string }>
  /** 画面结束后还在响的声音（导出后末尾黑屏有声） */
  audioTail: AudioTail
  /** 尾巴超过容忍值（默认半秒）就算问题 */
  audioTailProblem: boolean
  /** 画面结束之前整帧黑场的区间（只报 ≥0.2 秒的） */
  blackRanges: BlackRange[]
  ok: boolean
}

/**
 * 一次把时间线的结构性问题全查出来。
 *
 * 给「剪完自检」和 `check_timeline_health` 工具共用 —— AI 改完时间线之后
 * 必须能自己看见自己造成的空隙，否则它只会不断报告「已完成」。
 */
export function checkTimelineHealth(
  timeline: Timeline,
  assets: Asset[],
  options: {
    minClipFrames?: number
    /** 工程帧率：换算「半秒」「0.2 秒」这类容忍值。不给按 30 */
    fps?: number
    /** 画面结束后声音最多还能响多少帧不算问题。默认半秒（最后一个和弦的余音） */
    tailToleranceFrames?: number
  } = {}
): TimelineHealth {
  const fps = Math.max(1, options.fps ?? 30)
  const byId = new Map(assets.map((asset) => [asset.id, asset]))
  const gaps = findGaps(timeline, assets)
  const audioGaps = continuityGaps(timeline, assets)
  const orphans = timeline.clips
    .filter((clip) => !byId.has(clip.assetId))
    .map((clip) => ({ clipId: clip.id, assetId: clip.assetId }))
  const degenerate: Array<{ clipId: string; reason: string }> = []
  for (const clip of timeline.clips) {
    if (clip.startFrame < 0) degenerate.push({ clipId: clip.id, reason: `起点为负（${clip.startFrame}）` })
    if (clipDurationFrames(clip) <= 0) {
      degenerate.push({ clipId: clip.id, reason: `时长为 0（in=${clip.inFrame} out=${clip.outFrame}）` })
    }
  }
  const slivers = findSlivers(timeline, assets, options.minClipFrames ?? 5)
  const overlaps = findOverlaps(timeline, assets)
  const audioTail = findAudioTail(timeline, assets)
  const audioTailProblem = audioTail.frames > Math.max(0, Math.round(options.tailToleranceFrames ?? fps * 0.5))
  const blackRanges = findBlackRanges(timeline, assets, { minFrames: Math.max(2, Math.round(fps * 0.2)) })
  return {
    gaps,
    audioGaps,
    overlaps,
    slivers,
    orphans,
    degenerate,
    audioTail,
    audioTailProblem,
    blackRanges,
    ok: !audioGaps.length && !overlaps.length && !orphans.length && !degenerate.length && !audioTailProblem
  }
}
