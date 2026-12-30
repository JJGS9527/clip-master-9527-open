/**
 * 画面片段（视频 / 图片 / 透明 MG）落到时间线上的**落点规划**：给定「哪条轨、从第几帧起、多长」，
 * 决定实际放在哪 —— 只读、不改工程，所以能离线测（tmp-audit/placement-check.cjs）。
 *
 * ## 为什么要有它（2026-10-14 那次「AI 发展历程」图文片的日志）
 *
 * 编辑器的 `addAssetToTrack` / 拖拽落点会做**同轨横向避让**：目标位置被占，就把片段推到最近的空位。
 * 对手动拖拽这是对的（松手的地方放不下，往旁边挪一点），对 AI 是灾难：
 *
 * - 那次 39 分钟的会话里一共 276 次避让，149 次把片段推出去 **30 秒以上**（想放 4.2 秒，实际落在 78 秒）；
 * - 工具照样回「已把 X 放到 V1」，模型以为放对了，看快照发现不对就删掉重放，重放又被推走 —— 二十多轮死循环；
 * - 被推的原因有两个：素材按默认长度（视频 6 秒、图片 5 秒）落轨，盖住了下一句的位置；
 *   或者目标轨在那段时间被别的东西（MG 文字层）占着。
 *
 * 这里的规则：
 *
 * 1. **时间优先**：起点就是模型给的起点，不横向挪远。只容忍接缝处 ≤ {@link SEAM_FRAMES} 帧的重叠
 *    （秒数取两位小数带来的误差，一般是 1–2 帧）：头压着上一段的尾巴就从它结束处开始，尾巴压着下一段的头就收短。
 * 2. **被占就分层**：目标轨这段时间真被占着，就换到紧挨着它的那条画面轨（那条也被占就在旁边插一条新轨）。
 *    往上还是往下看层级：新放的是不透明画面、挡路的是透明叠加层（文字层 / 抠像）→ 放到**下面**，
 *    叠加层还压在画面上；其它情况放到**上面**（新画面盖住旧画面 —— 「先放新的再删旧的」这种换素材的做法
 *    删完之后重力整理会把它沉回原轨）。
 */
import {
  clipConflictsLane,
  clipEndFrame,
  type Asset,
  type Clip,
  type Timeline,
  type Track
} from '@kb/project-schema'

/** 接缝容忍：头尾各最多吃掉这么多帧（30fps 下 0.1 秒），超过就算真被占 */
export const SEAM_FRAMES = 3

export type PlacementInput = {
  timeline: Timeline
  assetOf: (clip: Clip) => Asset | undefined
  /** 想放的那条轨 */
  trackId: string
  startFrame: number
  durationFrames: number
  /** 要放的东西本身是透明叠加层（带 alpha 的 MG 渲染、抠像结果） */
  overlay: boolean
  /**
   * 占轨道的哪一层：混合轨里视频层和音频层互不冲突。
   * 纯画面（图片、静音视频）= 'video'；带声音的视频 = undefined（整条轨）。和 store 的 addAssetToTrack 同一口径。
   */
  lane?: 'video' | 'audio'
  /** 不算挡路的片段（移动已有片段时是它自己和一起走的分离音频） */
  ignore?: ReadonlySet<string>
}

export type SpanFit = { startFrame: number; durationFrames: number; seam?: string }

export type Blocker = { clipId: string; name: string; startFrame: number; endFrame: number; overlay: boolean }

export type PlacementPlan =
  /** 就放在想放的那条轨上（可能吃掉了接缝处的几帧） */
  | { kind: 'same'; trackId: string; startFrame: number; durationFrames: number; seam?: string }
  /** 换到旁边一条已有的画面轨 */
  | {
    kind: 'track'
    trackId: string
    where: 'above' | 'below'
    startFrame: number
    durationFrames: number
    seam?: string
    blockers: Blocker[]
  }
  /** 在想放的那条轨上方 / 下方插一条新画面轨再放 */
  | {
    kind: 'insert'
    refTrackId: string
    where: 'above' | 'below'
    startFrame: number
    durationFrames: number
    blockers: Blocker[]
  }

function isVisualTrack(track: Track | undefined): track is Track {
  return Boolean(track && !track.locked && !track.muted && !track.solo && !track.fxHidden && (track.kind === 'video' || track.kind === 'mixed'))
}

/** 透明叠加层：带 alpha 的视频（透明 MG 场景渲染、抠像结果）。效果 / 动效 / 贴纸本来就不占位，不在这里。 */
export function isOverlayAsset(asset: Asset | undefined): boolean {
  return Boolean(asset && asset.alpha === true && (asset.kind === 'video' || asset.kind === 'image'))
}

function occupiedOn(input: PlacementInput, trackId: string): Array<{ clip: Clip; start: number; end: number }> {
  return input.timeline.clips
    .filter(
      (clip) =>
        clip.trackId === trackId &&
        !input.ignore?.has(clip.id) &&
        clipConflictsLane(clip, input.assetOf(clip), input.lane)
    )
    .map((clip) => ({ clip, start: clip.startFrame, end: clipEndFrame(clip) }))
}

/**
 * 这条轨上 [start, start + frames) 放不放得下；接缝处 ≤ SEAM_FRAMES 帧的重叠吃掉（起点后移 / 尾巴收短）。
 * 放不下返回 null。
 */
export function fitSpan(input: PlacementInput, trackId: string, startFrame: number, durationFrames: number): SpanFit | null {
  const occupied = occupiedOn(input, trackId)
  let start = Math.max(0, Math.round(startFrame))
  let end = start + Math.max(1, Math.round(durationFrames))
  const overlapping = (s: number, e: number) => occupied.filter((range) => range.start < e && s < range.end)
  const first = overlapping(start, end)
  if (!first.length) return { startFrame: start, durationFrames: end - start }
  const wantedStart = start
  const wantedEnd = end
  // 头：上一段的尾巴伸进来几帧 → 从它结束处开始（终点不动）
  for (const range of first) {
    if (range.start <= start && range.end > start && range.end - start <= SEAM_FRAMES && range.end < end) {
      start = Math.max(start, range.end)
    }
  }
  // 尾：下一段的头提前了几帧 → 收短到它开始处
  for (const range of first) {
    if (range.start > start && range.start < end && end - range.start <= SEAM_FRAMES) end = Math.min(end, range.start)
  }
  if (end - start < 1 || overlapping(start, end).length) return null
  const parts: string[] = []
  if (start !== wantedStart) parts.push(`起点让开上一段的尾巴 ${start - wantedStart} 帧`)
  if (end !== wantedEnd) parts.push(`尾巴让开下一段的头 ${wantedEnd - end} 帧`)
  return { startFrame: start, durationFrames: end - start, seam: parts.join('，') }
}

/** 规划一个画面片段落在哪。只读。 */
export function planPicturePlacement(input: PlacementInput): PlacementPlan {
  const { timeline } = input
  const startFrame = Math.max(0, Math.round(input.startFrame))
  const durationFrames = Math.max(1, Math.round(input.durationFrames))
  const index = timeline.tracks.findIndex((track) => track.id === input.trackId)
  const target = timeline.tracks[index]

  const here = fitSpan(input, input.trackId, startFrame, durationFrames)
  if (here) return { kind: 'same', trackId: input.trackId, ...here }
  // 不是画面轨（字幕轨放图片、锁定的轨）不做分层：交给 store 照旧处理 / 报原因
  if (!isVisualTrack(target)) return { kind: 'same', trackId: input.trackId, startFrame, durationFrames }

  const end = startFrame + durationFrames
  const blockers: Blocker[] = occupiedOn(input, input.trackId)
    .filter((range) => range.start < end && startFrame < range.end)
    .map((range) => {
      const asset = input.assetOf(range.clip)
      return {
        clipId: range.clip.id,
        name: asset?.name ?? range.clip.id,
        startFrame: range.start,
        endFrame: range.end,
        overlay: isOverlayAsset(asset)
      }
    })
  // 新放的是不透明画面、挡路的里有透明叠加层 → 放到它下面，叠加层继续压在画面上
  const where: 'above' | 'below' = !input.overlay && blockers.some((item) => item.overlay) ? 'below' : 'above'
  const step = where === 'above' ? -1 : 1
  for (let i = index + step; i >= 0 && i < timeline.tracks.length; i += step) {
    const neighbor = timeline.tracks[i]
    if (!neighbor || (neighbor.kind !== 'video' && neighbor.kind !== 'mixed')) break
    if (isVisualTrack(neighbor)) {
      const there = fitSpan(input, neighbor.id, startFrame, durationFrames)
      if (there) return { kind: 'track', trackId: neighbor.id, where, ...there, blockers }
    }
    // Never jump across a foreground matte, caption picture or alpha overlay.
    // When the intervening lanes carry opaque footage, another lane above
    // it is still a valid place for a new shot covering the base.
    const hits = occupiedOn(input, neighbor.id).filter(c => c.start < end && startFrame < c.end)
    if (where === 'below' && hits.length) break
    if (hits.some(c => isOverlayAsset(input.assetOf(c.clip)) || c.clip.sticker || c.clip.motion || c.clip.effect)) break
  }
  return { kind: 'insert', refTrackId: input.trackId, where, startFrame, durationFrames, blockers }
}

/** 给模型看的一句话：哪条轨哪段时间被谁占着，最后放到了哪。 */
export function describeLayering(
  plan: Extract<PlacementPlan, { kind: 'track' | 'insert' }>,
  fps: number,
  wantedTrackName: string,
  landedTrackName: string
): string {
  const sec = (frames: number) => (frames / Math.max(1, fps)).toFixed(2)
  const who = plan.blockers
    .slice(0, 3)
    .map((item) => `「${item.name}」${sec(item.startFrame)}–${sec(item.endFrame)}s${item.overlay ? '（透明叠加层）' : ''}`)
    .join('、')
  const more = plan.blockers.length > 3 ? ` 等 ${plan.blockers.length} 段` : ''
  const where = plan.where === 'above' ? '上面' : '下面'
  const how = plan.kind === 'insert' ? `新建的 ${landedTrackName}（插在 ${wantedTrackName} ${where}）` : `${where}那条 ${landedTrackName}`
  const why =
    plan.where === 'below'
      ? '放在下面，叠加层继续压在画面上'
      : '新画面盖在上面；要替换旧的就把旧的删掉，删完会自动沉回原轨'
  return `${wantedTrackName} 在 ${sec(plan.startFrame)}–${sec(plan.startFrame + plan.durationFrames)}s 被${who}${more}占着，没有把它往后推（推了就和旁白对不上），改放到${how}，时间照你给的：${why}`
}
