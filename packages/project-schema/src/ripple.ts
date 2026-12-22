import { clipEndFrame, type Clip, type Timeline } from './schema'

/**
 * 粗剪的连带位移（ripple）。
 *
 * ## 要解决的问题
 *
 * 粗剪剪掉一段时间之后，**其它轨道上的东西必须跟着往前挪**，否则从剪点开始
 * 全部错位。改造之前这件事没人做：位移条件写的是
 * `item.trackId === clip.trackId && item.startFrame >= oldEnd`，也就是
 * 只搬「同一条轨道上、且整段在被剪片段之后」的片段。B-roll、BGM、音效、字幕、
 * 分离出去的音频，一帧都不动。
 *
 * ## 为什么不是一个常数位移
 *
 * 粗剪不是一次连续删除，而是**散布在片段内部的 N 段删除**（每个气口一段）。
 * 一条压在片段中段的 B-roll 该往前移多少，取决于它**之前**一共剪掉了多少 ——
 * 这是一个阶梯函数，不是常数。所以这里的做法是先算出「时间线上被剪掉了哪些区间」
 * （`removedSpansOf`），再用它做时间重映射（`remapFrame`）。
 */

/** 时间线上被剪掉的一段（帧，`[from, to)`）。升序且互不重叠 */
export type RemovedSpan = { from: number; to: number }

/**
 * 把「保留的源帧区间」翻成「时间线上被剪掉的区间」。
 *
 * `keeps` 是源素材帧区间（`inFrame`/`outFrame` 口径），要先换算到时间线帧：
 * 源帧 `s` 落在时间线的 `clip.startFrame + (s - clip.inFrame)`。
 */
export function removedSpansOf(
  clip: Pick<Clip, 'startFrame' | 'inFrame' | 'outFrame'>,
  keeps: Array<{ inFrame: number; outFrame: number }>
): RemovedSpan[] {
  const toTimeline = (sourceFrame: number): number => clip.startFrame + (sourceFrame - clip.inFrame)
  const spans: RemovedSpan[] = []
  let cursor = clip.inFrame
  for (const keep of keeps) {
    if (keep.inFrame > cursor) spans.push({ from: toTimeline(cursor), to: toTimeline(keep.inFrame) })
    cursor = Math.max(cursor, keep.outFrame)
  }
  if (clip.outFrame > cursor) spans.push({ from: toTimeline(cursor), to: toTimeline(clip.outFrame) })
  return spans
}

/**
 * 时间重映射：老时间线上的第 `frame` 帧，剪完之后落到第几帧。
 *
 * 落在被剪区间**内部**的时间点会塌到该区间的起点 —— 那一刻的内容被删掉了，
 * 它在新时间线上只剩「区间开始的那个位置」这一个合理答案。
 */
export function remapFrame(frame: number, spans: RemovedSpan[]): number {
  let shift = 0
  for (const span of spans) {
    if (span.to <= frame) shift += span.to - span.from
    else if (span.from < frame) shift += frame - span.from
  }
  return Math.max(0, frame - shift)
}

/** 这个时间区间和任何一段被剪区间相交吗 */
export function intersectsRemoved(startFrame: number, endFrame: number, spans: RemovedSpan[]): boolean {
  return spans.some((span) => span.from < endFrame && startFrame < span.to)
}

export type RippleResult = {
  clips: Clip[]
  /** 位移 / 收短 / 删除掉的片段数 */
  rippled: number
  /** 因为轨道锁定而没能跟随的片段数。它们现在和人声错位了 */
  lockedOut: number
  /** 被整段删掉的片段 id（它们原来完全落在被剪区间里） */
  dropped: string[]
}

/**
 * 把**除了被剪那条轨道之外**的片段按时间重映射搬好。
 *
 * ## 三种处理方式，按片段与被剪区间的关系分
 *
 * | 关系 | 处理 | 理由 |
 * | --- | --- | --- |
 * | 完全落在被剪区间里 | 删掉 | 那段时间没了，片段没有存在的位置 |
 * | 与被剪区间不相交 | **纯位移**，in/out 不变 | 最常见也最安全：摆在后面的 B-roll、片尾包装跟着往前挪 |
 * | 跨在被剪区间上 | 位移 + **收 out 点** | 见下 |
 *
 * ## 跨在剪点上的为什么是「收 out 点」而不是「切成几段」
 *
 * 切开在技术上更「精确」，但没人想要：压在人声上的一条空镜被切成三段，
 * 中间两个接缝毫无意义；BGM 更不能在气口处被切开 —— 音乐的连续性比逐帧对齐重要。
 *
 * 收 out 点的效果是：它下面的语音短了多少，这个空镜就跟着短多少。
 * 这正是人工剪辑会做的事。`inFrame` 保持不动，所以画面还是从原来那个位置开始。
 *
 * ## 锁定的轨道
 *
 * 锁定轨道上的片段不动，但数量要报上去。静默跳过等于制造一个用户查不出原因的错位。
 */
export function rippleTracks(
  timeline: Timeline,
  clips: Clip[],
  /** 被剪片段所在的轨道 id。那一轨已由调用方摆好，这里不碰 */
  cutTrackId: string,
  spans: RemovedSpan[]
): RippleResult {
  if (!spans.length) return { clips, rippled: 0, lockedOut: 0, dropped: [] }
  const firstCut = (spans[0] as RemovedSpan).from
  const locked = new Set(timeline.tracks.filter((track) => track.locked).map((track) => track.id))
  const out: Clip[] = []
  const dropped: string[] = []
  let rippled = 0
  let lockedOut = 0

  for (const clip of clips) {
    if (clip.trackId === cutTrackId) {
      out.push(clip)
      continue
    }
    const startFrame = clip.startFrame
    const endFrame = clipEndFrame(clip)
    // 整段在第一个剪点之前：什么都不用做（绝大多数片段走这条）
    if (endFrame <= firstCut) {
      out.push(clip)
      continue
    }
    if (locked.has(clip.trackId)) {
      lockedOut += 1
      out.push(clip)
      continue
    }

    const newStart = remapFrame(startFrame, spans)
    const newEnd = remapFrame(endFrame, spans)
    if (newEnd - newStart < 1) {
      dropped.push(clip.id)
      rippled += 1
      continue
    }
    if (!intersectsRemoved(startFrame, endFrame, spans)) {
      if (newStart !== startFrame) rippled += 1
      out.push(newStart === startFrame ? clip : { ...clip, startFrame: newStart })
      continue
    }
    const wanted = newEnd - newStart
    rippled += 1
    out.push({ ...clip, startFrame: newStart, outFrame: Math.max(clip.inFrame + 1, clip.inFrame + wanted) })
  }
  return { clips: out, rippled, lockedOut, dropped }
}
