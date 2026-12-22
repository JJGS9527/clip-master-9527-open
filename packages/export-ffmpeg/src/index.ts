import {
  clipDurationFrames,
  clipEndFrame,
  compoundChildIdOfAsset,
  getTimeline,
  isEffectChainAsset,
  schemaLog,
  type Clip,
  type Project,
  type Timeline
} from '@kb/project-schema'
import { sortedTrackClips } from '@kb/composition-graph'
import { buildColorMetadataArgs } from './args'

export * from './settings'
export * from './args'
export * from './audioMix'
export * from './compositePlan'

export type EncoderMode = 'nvenc' | 'software'

export type ExportPlanClip = {
  clip: Clip
  inputPath: string
  startSec: number
  durationSec: number
}

export type ExportPlan = {
  mode: 'auto' | 'ffmpeg' | 'frame'
  encoder: EncoderMode
  fps: number
  width: number
  height: number
  videoBitrate: string
  clips: ExportPlanClip[]
}

/** 复合片段展平时最多下钻几层，防止异常工程数据把导出卡死。 */
const MAX_COMPOUND_DEPTH = 6

/** 不参与快路径导出的叠加类素材（效果/贴纸/转场/动效靠预览合成，FFmpeg 快路径拼不出来）。 */
function isOverlayKind(kind: string | undefined): boolean {
  return kind === 'motion' || kind === 'effect' || kind === 'sticker' || kind === 'transition'
}

/** 一条时间线里当作导出主轨的那条视频轨上的片段（自下而上找最上面有画面的一条）。 */
function mainVideoClips(project: Project, timeline: Timeline): Clip[] {
  const videoTrack = [...timeline.tracks]
    .reverse()
    .find(
      (track) =>
        (track.kind === 'video' || track.kind === 'mixed') &&
        timeline.clips.some((clip) => clip.trackId === track.id && clip.hasVideo)
    )
  if (!videoTrack) {
    schemaLog('error', 'export:plan', '时间线没有可用视频轨，无法导出', {
      时间线: timeline.name,
      轨道数: timeline.tracks.length,
      轨道类型: timeline.tracks.map((track) => track.kind),
      片段数: timeline.clips.length,
      有画面的片段数: timeline.clips.filter((clip) => clip.hasVideo).length
    })
    throw new Error(`「${timeline.name}」没有视频轨`)
  }
  const all = sortedTrackClips(project, videoTrack.id, timeline.id)
  const excluded: Array<{ id: string; 原因: string }> = []
  const kept = all.filter((clip) => {
    if (!clip.hasVideo) {
      excluded.push({ id: clip.id, 原因: '没有画面' })
      return false
    }
    const asset = project.assets.find((item) => item.id === clip.assetId)
    // 效果链复合片段和其它叠加层一样，快路径导出不参与拼接
    if (isEffectChainAsset(asset)) {
      excluded.push({ id: clip.id, 原因: '效果链复合片段（快路径不拼接）' })
      return false
    }
    if (isOverlayKind(asset?.kind)) {
      excluded.push({ id: clip.id, 原因: `叠加层 ${asset?.kind}（快路径不拼接）` })
      return false
    }
    return true
  })
  // 「导出的成品少了东西」几乎都是被这里筛掉的。哪些片段没进导出、为什么，必须可见。
  schemaLog('info', 'export:plan', '主视频轨已选定', {
    时间线: timeline.name,
    主轨: videoTrack.id,
    主轨类型: videoTrack.kind,
    该轨片段数: all.length,
    进入导出: kept.length,
    被排除: excluded.length,
    排除明细: excluded.slice(0, 12)
  })
  if (excluded.length) {
    schemaLog('warn', 'export:plan', `有 ${excluded.length} 个片段不参与快路径导出（成品里不会出现）`, {
      时间线: timeline.name,
      明细: excluded.slice(0, 12)
    })
  }
  return kept
}

/** 把片段按 [fromFrame, toFrame) 裁一刀（用于复合片段被裁剪/移动过的情况）。 */
function sliceClip(clip: Clip, fromFrame: number, toFrame: number): Clip | null {
  const start = Math.max(clip.startFrame, fromFrame)
  const end = Math.min(clipEndFrame(clip), toFrame)
  if (end <= start) return null
  const head = start - clip.startFrame
  return {
    ...clip,
    startFrame: start,
    inFrame: clip.inFrame + head,
    outFrame: clip.inFrame + head + (end - start)
  }
}

/**
 * 展平成 FFmpeg 能直接读的片段序列。
 * 复合片段没有对应的媒体文件（path 是 kb-compound:…），必须递归换成它子时间线里的真实素材。
 */
function flattenClip(project: Project, clip: Clip, depth: number): ExportPlanClip[] {
  const asset = project.assets.find((item) => item.id === clip.assetId)
  if (!asset) {
    // 工程里片段引用了不存在的素材 —— 数据不一致，导出会直接中断
    schemaLog('error', 'export:plan', '片段引用的素材不存在，导出中断', {
      clipId: clip.id,
      assetId: clip.assetId,
      工程素材数: project.assets.length,
      depth
    })
    throw new Error(`找不到素材 ${clip.assetId}`)
  }
  if (asset.kind !== 'compound') {
    const duration = clipDurationFrames(clip)
    return [
      {
        clip,
        inputPath: asset.path,
        startSec: clip.inFrame / project.fps,
        durationSec: duration / project.fps
      }
    ]
  }
  if (depth >= MAX_COMPOUND_DEPTH) {
    schemaLog('error', 'export:plan', '复合片段嵌套超过上限，导出中断', {
      asset: asset.name,
      assetId: asset.id,
      depth,
      上限: MAX_COMPOUND_DEPTH,
      提示: '可能是复合片段互相引用形成了环'
    })
    throw new Error(`「${asset.name}」嵌套太深，无法导出`)
  }
  const childId = compoundChildIdOfAsset(asset)
  const child = childId ? project.timelines.find((item) => item.id === childId) : undefined
  if (!child) {
    // 子时间线被删了但复合片段还在：工程数据不一致
    schemaLog('error', 'export:plan', '复合片段的子时间线已丢失，导出中断', {
      asset: asset.name,
      assetId: asset.id,
      期望子时间线: childId,
      现有时间线: project.timelines.map((item) => item.id).slice(0, 12)
    })
    throw new Error(`「${asset.name}」的子时间线已丢失，先解散这个复合片段再导出`)
  }
  schemaLog('debug', 'export:plan', '展开复合片段', {
    asset: asset.name,
    子时间线: child.name,
    depth,
    宿主可见范围: `${clip.inFrame}-${clip.outFrame}`
  })
  // 宿主片段的 in/out 就是子时间线里的可见范围（子时间线始终从 0 帧开始）
  const out: ExportPlanClip[] = []
  for (const childClip of mainVideoClips(project, child)) {
    const sliced = sliceClip(childClip, clip.inFrame, clip.outFrame)
    if (!sliced) continue
    out.push(...flattenClip(project, sliced, depth + 1))
  }
  if (out.length === 0) {
    // 子时间线里有内容但都被裁剪范围切掉了，或者里面全是叠加层
    schemaLog('error', 'export:plan', '复合片段里没有可导出的视频片段', {
      asset: asset.name,
      子时间线: child.name,
      子时间线片段数: child.clips.length,
      宿主可见范围: `${clip.inFrame}-${clip.outFrame}`,
      提示: '子时间线里的片段可能全被宿主的入出点切掉了，或者里面只有叠加层'
    })
    throw new Error(`「${asset.name}」里没有可导出的视频片段`)
  }
  return out
}

export function planFfmpegExport(
  project: Project,
  encoder: EncoderMode,
  videoBitrate = '8M',
  timelineId?: string
): ExportPlan {
  const timeline = getTimeline(project, timelineId)
  schemaLog('info', 'export:plan', '开始生成导出计划', {
    时间线: timeline.name,
    timelineId: timeline.id,
    encoder,
    videoBitrate,
    fps: project.fps,
    尺寸: `${project.width}x${project.height}`
  })
  const clips = mainVideoClips(project, timeline)
  if (clips.length === 0) {
    schemaLog('error', 'export:plan', '主视频轨上没有可导出的片段', { 时间线: timeline.name })
    throw new Error(`「${timeline.name}」没有视频片段`)
  }

  const planned = clips.flatMap((clip) => flattenClip(project, clip, 0))
  if (planned.length === 0) {
    schemaLog('error', 'export:plan', '展平后没有任何片段', {
      时间线: timeline.name,
      展平前片段数: clips.length
    })
    throw new Error(`「${timeline.name}」没有可导出的视频片段`)
  }
  const totalSec = planned.reduce((sum, item) => sum + item.durationSec, 0)
  schemaLog('info', 'export:plan', '导出计划已生成', {
    时间线: timeline.name,
    主轨片段: clips.length,
    展平后分段: planned.length,
    总时长秒: Number(totalSec.toFixed(3)),
    // 分段数远多于主轨片段数说明复合片段被展开了，多段会走「分段编码 + concat」路径
    含复合展开: planned.length > clips.length
  })

  return {
    mode: 'ffmpeg',
    encoder,
    fps: project.fps,
    width: project.width,
    height: project.height,
    videoBitrate,
    clips: planned
  }
}

/**
 * 软件编码用哪个 H.264 编码器。
 *
 * 不能写死 libx264：那是 GPL 组件，**LGPL 构建里没有**。
 * 本项目用的 FFmpeg 是 LGPL 构建（`ffmpeg -encoders` 实测只有 libopenh264，
 * 没有 libx264），写死 libx264 会让软件编码导出直接报
 * "Unknown encoder 'libx264'" —— 而这条路正是硬件编码不可用时的唯一退路，
 * 等于「没有 N 卡就完全导不出」。
 *
 * 所以由调用方按 `ffmpeg -encoders` 的实际清单挑一个传进来。
 */
export type SoftwareCodec = 'libx264' | 'libopenh264'

export function buildEncoderArgs(
  encoder: EncoderMode,
  bitrate: string,
  softwareCodec: SoftwareCodec = 'libopenh264'
): string[] {
  // 色彩标签和 buildVideoArgs 那条新路保持一致，否则走到这条兜底路上的导出又会发灰
  const color = buildColorMetadataArgs()
  if (encoder === 'nvenc') {
    return ['-c:v', 'h264_nvenc', '-preset', 'p4', '-b:v', bitrate, '-pix_fmt', 'yuv420p', ...color]
  }
  if (softwareCodec === 'libx264') {
    return ['-c:v', 'libx264', '-preset', 'veryfast', '-b:v', bitrate, '-pix_fmt', 'yuv420p', ...color]
  }
  // OpenH264 只支持 Constrained Baseline，不显式写会有一条 "change to UNSPECIFIC profile" 警告；
  // 这个 profile 没有 B 帧，随机 seek 反而更友好。它也不认 -preset/-crf，只吃码率。
  return [
    '-c:v',
    'libopenh264',
    '-profile:v',
    'constrained_baseline',
    '-b:v',
    bitrate,
    '-pix_fmt',
    'yuv420p',
    ...color
  ]
}
