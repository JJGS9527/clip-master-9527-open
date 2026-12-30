import { clipEndFrame, type Clip, type Project, type Timeline } from './schema'
import { schemaLog } from './log'

const CAT = 'fpsConform'

/**
 * 时间线帧率变更。
 *
 * 为什么必须整体重算：工程里**所有时间都存成整数帧号**，而帧号的含义完全依赖 project.fps。
 * 单独把 fps 从 30 改成 60，等于把每个帧号的实际时刻砍了一半 —— 整条时间线的内容
 * 会挤到前半段，字幕、关键帧、卡点全部错位。所以改 fps 必须同时把每个帧号乘上比例。
 *
 * 涉及的帧号字段（漏一个就是工程损坏，这里逐个列清）：
 * - Asset.durationFrames
 * - Clip.startFrame / inFrame / outFrame
 * - Clip.volumeKeyframes[].frame
 * - Clip.audio.fadeInFrames / fadeOutFrames
 * - Clip.markers[].frame          （相对片段起点）
 * - Clip.paramTracks[key][].frame （相对片段起点）
 * - Clip.motion/effect/sticker/transition/subtitle 各自的 durationFrames
 *
 * 效果参数里的时间量（inSec / holdSec / outSec / delaySec …）用的是**秒**，不受影响，
 * 所以这里刻意不动 params。
 */

/** 会被帧率变更影响到的东西的数量，用来在确认弹窗里跟用户讲清代价。 */
export type FpsConformImpact = {
  fromFps: number
  toFps: number
  ratio: number
  timelines: number
  clips: number
  /** 其中字幕片段有多少条（字幕最容易被用户注意到错位） */
  subtitleClips: number
  assets: number
  markers: number
  /** 关键帧点数（不是参数条数） */
  keyframes: number
  volumeKeyframes: number
  fades: number
  /** 重算后会产生非整数帧、必须四舍五入的位置数量 —— 这些点会有最多半帧的偏移 */
  rounded: number
  /** 有素材的原生帧率高于目标帧率（预览/导出会丢帧） */
  willDropFrames: Array<{ name: string; nativeFps: number }>
  /** 有素材的原生帧率低于目标帧率（预览/导出会重复帧） */
  willDuplicateFrames: Array<{ name: string; nativeFps: number }>
}

function isFractional(value: number): boolean {
  return Math.abs(value - Math.round(value)) > 1e-9
}

/** 预演一次帧率变更，只统计不修改。给确认弹窗用。 */
export function measureFpsConform(project: Project, toFps: number): FpsConformImpact {
  const fromFps = Math.max(1, project.fps)
  const target = Math.max(1, toFps)
  const ratio = target / fromFps
  let clips = 0
  let subtitleClips = 0
  let markers = 0
  let keyframes = 0
  let volumeKeyframes = 0
  let fades = 0
  let rounded = 0

  const countScaled = (value: number): void => {
    if (isFractional(value * ratio)) rounded += 1
  }

  const assetKind = new Map(project.assets.map((asset) => [asset.id, asset.kind]))
  for (const timeline of project.timelines) {
    for (const clip of timeline.clips) {
      clips += 1
      if (assetKind.get(clip.assetId) === 'subtitle') subtitleClips += 1
      countScaled(clip.startFrame)
      countScaled(clip.inFrame)
      countScaled(clip.outFrame)
      for (const marker of clip.markers ?? []) {
        markers += 1
        countScaled(marker.frame)
      }
      for (const points of Object.values(clip.paramTracks ?? {})) {
        for (const point of points) {
          keyframes += 1
          countScaled(point.frame)
        }
      }
      for (const point of clip.volumeKeyframes ?? []) {
        volumeKeyframes += 1
        countScaled(point.frame)
      }
      if ((clip.audio?.fadeInFrames ?? 0) > 0) {
        fades += 1
        countScaled(clip.audio?.fadeInFrames ?? 0)
      }
      if ((clip.audio?.fadeOutFrames ?? 0) > 0) {
        fades += 1
        countScaled(clip.audio?.fadeOutFrames ?? 0)
      }
    }
  }

  // 素材原生帧率与目标帧率的关系：高了会丢帧，低了会重复帧。
  // 这不是错误（所有剪辑软件都这么做），但用户有权知道。
  const willDropFrames: Array<{ name: string; nativeFps: number }> = []
  const willDuplicateFrames: Array<{ name: string; nativeFps: number }> = []
  for (const asset of project.assets) {
    const native = asset.nativeFps
    if (!native || asset.kind !== 'video') continue
    // 半帧以内当成同帧率（29.97 vs 30 这类不该报警）
    if (native > target + 0.5) willDropFrames.push({ name: asset.name, nativeFps: Number(native.toFixed(3)) })
    else if (native < target - 0.5) {
      willDuplicateFrames.push({ name: asset.name, nativeFps: Number(native.toFixed(3)) })
    }
  }

  return {
    fromFps,
    toFps: target,
    ratio,
    timelines: project.timelines.length,
    clips,
    subtitleClips,
    assets: project.assets.length,
    markers,
    keyframes,
    volumeKeyframes,
    fades,
    rounded,
    willDropFrames,
    willDuplicateFrames
  }
}

/**
 * 按比例缩放一个帧号。
 *
 * 统一用 Math.round：只要两个位置在旧帧率下相等，缩放后必然还相等 ——
 * 这是「相邻片段不会因为重算而裂开一条缝或叠在一起」的依据。
 * 不能对 start 和 end 用不同的取整方式（floor/ceil），那样一定会产生缝。
 */
function scaleFrame(frame: number, ratio: number): number {
  return Math.max(0, Math.round(frame * ratio))
}

function conformClip(clip: Clip, ratio: number): Clip {
  const oldEnd = clipEndFrame(clip)
  const newStart = scaleFrame(clip.startFrame, ratio)
  const newEnd = scaleFrame(oldEnd, ratio)
  const newIn = scaleFrame(clip.inFrame, ratio)
  // 长度由「缩放后的首尾」推出来，而不是单独缩放 outFrame：
  // 这样片段在时间线上的占位和相邻关系跟缩放后的 start/end 严格一致。
  const length = Math.max(1, newEnd - newStart)
  const next: Clip = {
    ...clip,
    startFrame: newStart,
    ...(clip.extendedOutFrame ? { extendedOutFrame: Math.max(1, scaleFrame(clip.extendedOutFrame, ratio)) } : {}),
    ...(clip.retimeSource ? { retimeSource: {
      totalFrames: Math.max(1, scaleFrame(clip.retimeSource.totalFrames, ratio)),
      offsetFrames: scaleFrame(clip.retimeSource.offsetFrames, ratio),
      sourceDelta: clip.retimeSource.sourceDelta * ratio
    } } : {}),
    ...(clip.element ? { element: { ...clip.element, totalFrames: Math.max(1, scaleFrame(clip.element.totalFrames, ratio)) } } : {}),
    inFrame: newIn,
    outFrame: newIn + length
  }

  if (clip.markers?.length) {
    // marker 是片段内相对帧，缩放后要夹在新长度内，否则会跑到片段外面（界面上看不见但仍存着）
    next.markers = clip.markers.map((marker) => ({
      ...marker,
      frame: Math.min(Math.max(0, length - 1), scaleFrame(marker.frame, ratio))
    }))
  }

  if (clip.paramTracks) {
    const tracks: NonNullable<Clip['paramTracks']> = {}
    for (const [key, points] of Object.entries(clip.paramTracks)) {
      const scaled = points
        .map((point) => ({ ...point, frame: Math.min(length, scaleFrame(point.frame, ratio)) }))
        .sort((a, b) => a.frame - b.frame)
      // 缩小帧率时多个关键帧可能落到同一帧上，去重保留后一个（值更新的那个）
      const deduped: typeof scaled = []
      for (const point of scaled) {
        if (deduped.length && deduped[deduped.length - 1].frame === point.frame) {
          deduped[deduped.length - 1] = point
          continue
        }
        deduped.push(point)
      }
      tracks[key] = deduped
    }
    next.paramTracks = tracks
  }

  if (clip.volumeKeyframes?.length) {
    const scaled = clip.volumeKeyframes
      .map((point) => ({ ...point, frame: Math.min(length, scaleFrame(point.frame, ratio)) }))
      .sort((a, b) => a.frame - b.frame)
    const deduped: typeof scaled = []
    for (const point of scaled) {
      if (deduped.length && deduped[deduped.length - 1].frame === point.frame) {
        deduped[deduped.length - 1] = point
        continue
      }
      deduped.push(point)
    }
    next.volumeKeyframes = deduped
  }

  if (clip.audio) {
    next.audio = {
      ...clip.audio,
      fadeInFrames: scaleFrame(clip.audio.fadeInFrames ?? 0, ratio),
      fadeOutFrames: scaleFrame(clip.audio.fadeOutFrames ?? 0, ratio),
      ...(clip.audio.fadeInOffsetFrames ? {fadeInOffsetFrames:scaleFrame(clip.audio.fadeInOffsetFrames,ratio)} : {}),
      ...(clip.audio.fadeOutOffsetFrames ? {fadeOutOffsetFrames:scaleFrame(clip.audio.fadeOutOffsetFrames,ratio)} : {})
    }
  }

  // 叠加物各自的默认时长也是帧
  for (const key of ['motion', 'effect', 'sticker', 'transition', 'subtitle'] as const) {
    const overlay = clip[key]
    if (overlay?.durationFrames && overlay.durationFrames > 0) {
      next[key] = { ...overlay, durationFrames: Math.max(1, scaleFrame(overlay.durationFrames, ratio)) }
    }
  }

  /**
   * 交接点转场的过渡长度也是帧：漏了这一步，换帧率之后 0.6 秒的转场会变成别的长度。
   * 下限取 2 而不是 1：求解器要求窗口至少两帧，缩到 1 帧的转场会变成「做不出过渡」。
   */
  for (const key of ['transitionIn', 'transitionOut'] as const) {
    const edge = clip[key]
    if (!edge) continue
    next[key] = {
      ...edge,
      durationFrames: Math.max(2, scaleFrame(edge.durationFrames, ratio)),
      /**
       * 已让出的余量帧数同样是帧，必须一起缩放 —— 不缩放的话换完帧率再删转场，
       * 还回去的帧数就和当初吃掉的对不上，时间线会多出/少掉一截。
       * 这里不设下限：让出 0 帧是合法状态（原本余量就够）。
       */
      ...(edge.consumed
        ? {
          consumed: {
            out: Math.max(0, scaleFrame(edge.consumed.out, ratio)),
            inn: Math.max(0, scaleFrame(edge.consumed.inn, ratio))
          }
        }
        : {})
    }
  }

  return next
}

/**
 * 把整个工程 conform 到新帧率。
 *
 * 返回新工程（纯函数，不改入参）。fps 相同时原样返回同一个引用，
 * 这样调用方可以用引用相等判断「什么都没发生」。
 */
export function conformProjectFps(project: Project, toFps: number): Project {
  const fromFps = Math.max(1, project.fps)
  const target = Math.max(1, toFps)
  if (Math.abs(target - fromFps) < 1e-9) return project
  const ratio = target / fromFps

  const assets = project.assets.map((asset) => {
    // 素材长度从**秒**重算，而不是缩放旧的帧数：秒是原始真值，
    // 旧帧数本身已经带着上一次换算的舍入误差，连乘会越飘越远。
    const durationFrames =
      asset.durationSec > 0
        ? Math.max(1, Math.round(asset.durationSec * target))
        : Math.max(1, scaleFrame(asset.durationFrames, ratio))
    return durationFrames === asset.durationFrames ? asset : { ...asset, durationFrames }
  })

  const timelines: Timeline[] = project.timelines.map((timeline) => ({
    ...timeline,
    clips: timeline.clips.map((clip) => conformClip(clip, ratio))
  }))

  const impact = measureFpsConform(project, target)
  schemaLog('info', CAT, '时间线帧率已变更，全部帧号按比例重算', {
    从: fromFps,
    到: target,
    比例: Number(ratio.toFixed(6)),
    时间线: impact.timelines,
    片段: impact.clips,
    字幕片段: impact.subtitleClips,
    素材: impact.assets,
    卡点: impact.markers,
    关键帧: impact.keyframes,
    音量关键帧: impact.volumeKeyframes,
    淡入淡出: impact.fades,
    需要取整的位置: impact.rounded
  })
  if (impact.willDropFrames.length) {
    schemaLog('info', CAT, '这些素材原生帧率高于时间线，预览与导出会丢帧（正常行为）', {
      数量: impact.willDropFrames.length,
      示例: impact.willDropFrames.slice(0, 5)
    })
  }
  if (impact.willDuplicateFrames.length) {
    schemaLog('info', CAT, '这些素材原生帧率低于时间线，预览与导出会重复帧（正常行为）', {
      数量: impact.willDuplicateFrames.length,
      示例: impact.willDuplicateFrames.slice(0, 5)
    })
  }

  return { ...project, fps: target, assets, timelines }
}

/** 常用时间线帧率。23.976/29.97/59.94 是广播标准的非整数帧率，必须留着。 */
export const TIMELINE_FPS_PRESETS: Array<{ value: number; label: string; note?: string }> = [
  { value: 23.976, label: '23.976', note: '电影（NTSC 胶转磁）' },
  { value: 24, label: '24', note: '电影' },
  { value: 25, label: '25', note: 'PAL / 欧洲广播' },
  { value: 29.97, label: '29.97', note: 'NTSC 广播' },
  { value: 30, label: '30', note: '常用默认' },
  { value: 50, label: '50', note: 'PAL 高帧率' },
  { value: 59.94, label: '59.94', note: 'NTSC 高帧率' },
  { value: 60, label: '60', note: '高帧率 / 游戏' }
]

/** 素材相对目标帧率会被怎么处理（素材面板上给用户看的一句话）。 */
export function conformNote(nativeFps: number | undefined, timelineFps: number): string {
  if (!nativeFps || !Number.isFinite(nativeFps)) return ''
  if (Math.abs(nativeFps - timelineFps) < 0.5) return '与时间线同帧率'
  if (nativeFps > timelineFps) {
    const kept = Math.round((timelineFps / nativeFps) * 100)
    return `${nativeFps.toFixed(nativeFps % 1 ? 3 : 0)}fps → 丢帧到 ${timelineFps}（保留约 ${kept}% 源帧）`
  }
  const repeat = (timelineFps / nativeFps).toFixed(2)
  return `${nativeFps.toFixed(nativeFps % 1 ? 3 : 0)}fps → 补帧到 ${timelineFps}（每帧约显示 ${repeat} 次）`
}
