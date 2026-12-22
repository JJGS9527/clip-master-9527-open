/**
 * 交接点转场的「让出余量」——让两段画面**真正重叠**，而不是靠重复边界帧过渡。
 *
 * 为什么需要这一层：
 * 转场是标在剪切点上的过渡方式，不占时间线长度，过渡帧只能来自余量（handles）——
 * in/out 点之外、平时不显示的源帧。但最常见的摆法是片段一直用到素材末尾
 * （`outFrame === asset.durationFrames`），此时尾部余量恰好是 0，
 * 求解器只能把源时间 clamp 到最后一帧，于是过渡里出现重复帧：
 * 画面定格、而且播放中解码器会被反复拉回定格点，看起来是抽搐。
 *
 * 真正的解法是让两段重叠：把出场侧的尾巴、入场侧的开头各让出一点变成余量，
 * 后面的内容整体左移。重叠的那段时间里两段各播自己的真实帧，一帧都不重复。
 * 代价是时间线总长缩短（重叠的时间本来被两段各占一次，现在只占一次）——
 * 这正是剪映 / CapCut 加转场会让总时长变短的原因。
 *
 * 实现上归结为一个标准操作：**对时间线区间 `[cut - need.out, cut + need.inn)`
 * 做一次全轨 ripple 删除**。这个区间恰好就是「出场侧要让出的尾巴」+
 * 「入场侧要让出的开头」，而通用的区间删除规则作用在这两段身上得到的正是
 * `outFrame -= need.out` 与 `inFrame += need.inn, startFrame = 区间起点` ——
 * 不需要为它们写任何特例。删转场时做一次等长的区间插入即可还原。
 */

import { schemaLog } from './log'
import {
  clipDurationFrames,
  clipEndFrame,
  getTimeline,
  type Asset,
  type Clip,
  type Project,
  type Timeline,
  type TransitionAlign
} from './schema'

const CAT = 'schema:transition'

/** 一条交接点转场为了拿到真实过渡帧，两侧各让出（被裁掉）了多少帧。 */
export type TransitionConsumed = { out: number; inn: number }

/** 定位一条交接点转场的两侧片段与剪切点。 */
export type TransitionEdgeRef = {
  /** 出场侧（剪切点**之前**那段）片段 id；null = 这一侧没有画面（淡入） */
  outClipId: string | null
  /** 入场侧（剪切点**之后**那段）片段 id；null = 这一侧没有画面（淡出） */
  innClipId: string | null
  cutFrame: number
}

/** 素材一共有多少帧（和预览引擎的 mediaLastFrame 同一套算法，差一帧的口径要一致）。 */
function mediaFrames(asset: Asset | undefined, fps: number): number {
  if (!asset) return 0
  if (asset.durationFrames > 0) return asset.durationFrames
  return Math.max(0, Math.floor(asset.durationSec * Math.max(1, fps)))
}

/** 过渡窗口按对齐方式落在剪切点前后各多少帧。 */
export function transitionSplit(
  wanted: number,
  align: TransitionAlign = 'center'
): { before: number; after: number } {
  const span = Math.max(1, Math.round(wanted))
  if (align === 'start') return { before: 0, after: span }
  if (align === 'end') return { before: span, after: 0 }
  return { before: Math.floor(span / 2), after: Math.ceil(span / 2) }
}

/**
 * 这条转场为了「两侧都用真实帧」还需要两侧各**再**让出多少帧。
 *
 * 已经有的余量先用掉：`inFrame` 本来就大于 0 的入场侧、或者尾巴本来就没用满的出场侧，
 * 不需要再让。所以反复调用是收敛的 —— 改时长时只会补上差量，不会每次再吃一口。
 *
 * 让出的帧来自片段的**可见部分**，所以有上限：让完之后这一段仍然要能撑住
 * 窗口落在它那一侧的部分（出场侧要留 before 帧、入场侧要留 after 帧），且至少剩 1 帧。
 */
export function transitionShortfall(args: {
  wanted: number
  align?: TransitionAlign
  fps: number
  out: { clip: Clip; asset: Asset } | null
  inn: { clip: Clip; asset: Asset } | null
}): TransitionConsumed {
  const { wanted, fps, out, inn } = args
  // 只有一侧时用的是这一段自己的真实帧，不需要余量，也就没什么可让
  if (!out || !inn) return { out: 0, inn: 0 }
  const { before, after } = transitionSplit(wanted, args.align ?? 'center')
  // 出场侧要往剪切点**之后**伸 after 帧，靠的是 out 点之后没用到的源帧
  const tailRoom = Math.max(0, mediaFrames(out.asset, fps) - out.clip.outFrame)
  // 入场侧要往剪切点**之前**伸 before 帧，靠的是 in 点之前没用到的源帧
  const headRoom = Math.max(0, inn.clip.inFrame)
  const outSpare = Math.max(0, clipDurationFrames(out.clip) - Math.max(1, before))
  const innSpare = Math.max(0, clipDurationFrames(inn.clip) - Math.max(1, after))
  return {
    out: Math.min(Math.max(0, after - tailRoom), outSpare),
    inn: Math.min(Math.max(0, before - headRoom), innSpare)
  }
}

/**
 * 全轨 ripple 删除：抽掉时间线区间 `[start, start + length)`，后面的内容整体左移。
 *
 * 规则（对所有轨道一视同仁，出/入场侧也走同一套，不开特例）：
 * - 完全在区间之前 → 不动
 * - 完全在区间之后 → `startFrame -= length`
 * - 尾巴（或中段）落在区间里 → 起点不动，`outFrame` 往回收掉被吃掉的帧数
 * - 开头落在区间里 → `inFrame` 往后推掉被吃掉的帧数，落位到区间起点
 * - 整段都在区间里 → **不删用户的片段**：压成 1 帧留在区间起点，并在返回值里点名
 */
function rippleDeleteRange(
  timeline: Timeline,
  start: number,
  length: number
): { timeline: Timeline; squeezed: string[] } {
  if (length <= 0) return { timeline, squeezed: [] }
  const r0 = start
  const r1 = start + length
  const squeezed: string[] = []
  const clips: Clip[] = []
  for (const clip of timeline.clips) {
    const s = clip.startFrame
    const e = clipEndFrame(clip)
    if (e <= r0) {
      clips.push(clip)
      continue
    }
    if (s >= r1) {
      clips.push({ ...clip, startFrame: s - length })
      continue
    }
    if (s >= r0 && e <= r1) {
      // 整段被抽掉的区间盖住。删掉是标准 ripple 语义，但这里是「加转场」的副作用，
      // 悄悄删掉用户的贴纸 / 字幕太狠 —— 压成 1 帧并点名，让调用方能提示。
      squeezed.push(clip.id)
      clips.push({ ...clip, startFrame: r0, outFrame: Math.min(clip.outFrame, clip.inFrame + 1) })
      continue
    }
    if (s >= r0) {
      clips.push({ ...clip, startFrame: r0, inFrame: clip.inFrame + (Math.min(r1, e) - s) })
      continue
    }
    clips.push({ ...clip, outFrame: clip.outFrame - (Math.min(e, r1) - r0) })
  }
  return { timeline: { ...timeline, clips }, squeezed }
}

/**
 * 全轨 ripple 插入：在 `at` 处插回 `length` 帧，是上面那个删除的逆操作。
 *
 * 规则按「哪些片段当初被删除改过」反推（见文件头）：
 * - 结束正好贴着 `at` → 当初被裁掉的正是 `giveBackOut` 帧尾巴，还回去
 * - 起点正好贴着 `at` → 当初被裁掉的是 `giveBackInn` 帧开头，还回去并落位回原起点
 * - 起点在 `at` 之后 → `startFrame += length`
 * - 横跨 `at` → 当初被抽掉的是中段 `length` 帧，`outFrame` 还回去
 *
 * 出场侧 / 入场侧不需要特例：它们分别正好命中前两条规则。
 */
function rippleInsertRange(
  timeline: Timeline,
  assets: Asset[],
  fps: number,
  at: number,
  giveBack: TransitionConsumed
): Timeline {
  const length = giveBack.out + giveBack.inn
  if (length <= 0) return timeline
  const assetById = new Map(assets.map((asset) => [asset.id, asset]))
  const roomOf = (clip: Clip): number => mediaFrames(assetById.get(clip.assetId), fps)
  const clips = timeline.clips.map((clip) => {
    const s = clip.startFrame
    const e = clipEndFrame(clip)
    if (s > at) return { ...clip, startFrame: s + length }
    if (s === at) {
      return {
        ...clip,
        startFrame: at + giveBack.out,
        inFrame: Math.max(0, clip.inFrame - giveBack.inn)
      }
    }
    if (e === at) {
      const room = roomOf(clip)
      return { ...clip, outFrame: room > 0 ? Math.min(room, clip.outFrame + giveBack.out) : clip.outFrame + giveBack.out }
    }
    if (e > at) {
      const room = roomOf(clip)
      return { ...clip, outFrame: room > 0 ? Math.min(room, clip.outFrame + length) : clip.outFrame + length }
    }
    return clip
  })
  return { ...timeline, clips }
}

/** 时间线上最后一帧（用于日志里报总长变化）。 */
function timelineEnd(timeline: Timeline): number {
  return timeline.clips.reduce((max, clip) => Math.max(max, clipEndFrame(clip)), 0)
}

function replaceTimeline(project: Project, next: Timeline): Project {
  return {
    ...project,
    timelines: project.timelines.map((item) => (item.id === next.id ? next : item))
  }
}

/**
 * 让出余量：两段真正重叠，时间线总长缩短 `need.out + need.inn` 帧。
 *
 * 纯函数。`need` 全为 0 时原样返回同一个 project 引用，调用方可以据此判断「什么都没变」。
 */
export function concedeTransitionHandles(
  project: Project,
  timelineId: string,
  ref: TransitionEdgeRef,
  need: TransitionConsumed
): { project: Project; total: number; squeezed: string[] } {
  const total = Math.max(0, need.out) + Math.max(0, need.inn)
  if (total <= 0) return { project, total: 0, squeezed: [] }
  const timeline = getTimeline(project, timelineId)
  const before = timelineEnd(timeline)
  const start = ref.cutFrame - Math.max(0, need.out)
  const { timeline: next, squeezed } = rippleDeleteRange(timeline, start, total)
  schemaLog(squeezed.length ? 'warn' : 'info', CAT, '转场让出余量：两段真正重叠', {
    剪切点: ref.cutFrame,
    出场侧让出帧: need.out,
    入场侧让出帧: need.inn,
    抽掉区间: `[${start}, ${start + total})`,
    时间线总长: `${before} → ${timelineEnd(next)} 帧`,
    ...(squeezed.length
      ? { 被压成1帧的片段: squeezed, 说明: '这些片段整段落在被抽掉的区间里，没有删除，但已经被压到最短' }
      : {})
  })
  return { project: replaceTimeline(project, next), total, squeezed }
}

/**
 * 还原余量：把之前让出的帧还回去，时间线恢复原长（删转场时调用）。
 *
 * 对出场侧 / 入场侧以及剪切点之后的所有内容是精确逆操作。
 * 其它轨道上「起点或终点落在让出区间**内部**」的片段（区间最长也就转场那点长度）
 * 只能按边界反推，可能差几帧 —— 要完全精确请用撤销。
 */
export function restoreTransitionHandles(
  project: Project,
  timelineId: string,
  ref: TransitionEdgeRef,
  consumed: TransitionConsumed
): { project: Project; total: number } {
  const giveBack = { out: Math.max(0, consumed.out), inn: Math.max(0, consumed.inn) }
  const total = giveBack.out + giveBack.inn
  if (total <= 0) return { project, total: 0 }
  const timeline = getTimeline(project, timelineId)
  const before = timelineEnd(timeline)
  const next = rippleInsertRange(timeline, project.assets, project.fps, ref.cutFrame, giveBack)
  schemaLog('info', CAT, '转场还原余量：把让出的帧还回去', {
    剪切点: ref.cutFrame,
    还给出场侧: giveBack.out,
    还给入场侧: giveBack.inn,
    时间线总长: `${before} → ${timelineEnd(next)} 帧`
  })
  return { project: replaceTimeline(project, next), total }
}
