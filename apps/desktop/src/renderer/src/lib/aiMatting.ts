import { clipEndFrame, getTimeline, type Clip, type Project } from '@kb/project-schema'
import { isAiMattingEffect } from '@kb/preview-engine'
import type { AiMattingEffectId } from '../../../shared/matting'

const MATTE_LABELS: Record<AiMattingEffectId, string> = {
  'fx-auto-matte': '自动抠像（跟随 AI 剪辑设置）',
  'fx-algorithm-matte': '纯算法抠像（无需模型）',
  'fx-modnet': 'MODNet 抠像（预览档）',
  'fx-birefnet': 'BiRefNet 抠像（成片档）'
}

export type PendingMatting = {
  timelineId: string
  frame: number
  fps: number
  effectId: AiMattingEffectId
  effectName: string
  effectClip: Clip
  targetClip: Clip
  sourcePath: string
  sourceName: string
  startSec: number
  durationSec: number
  hasAudio: boolean
  /** 效果条与被抠片段的重叠范围（时间线帧），用于应用时自动分段 */
  overlapStartFrame: number
  overlapEndFrame: number
}

export function projectDirFromFile(filePath: string | null | undefined): string | undefined {
  if (!filePath) return undefined
  const cut = Math.max(filePath.lastIndexOf('\\'), filePath.lastIndexOf('/'))
  if (cut <= 0) return undefined
  return filePath.slice(0, cut)
}

function isPictureAsset(kind: string): boolean {
  return kind === 'video' || kind === 'image'
}

export function isMattingApplied(clip: Clip): boolean {
  const flag = clip.effect?.params?.applied
  return flag === true || flag === 'true'
}

function isFxLayer(kind: string): boolean {
  return kind === 'effect' || kind === 'sticker' || kind === 'transition' || kind === 'motion'
}

export function pendingMattingAt(
  project: Project,
  timelineId: string,
  frame: number
): PendingMatting | null {
  const timeline = getTimeline(project, timelineId)
  const trackIndex = new Map(timeline.tracks.map((track, index) => [track.id, index]))
  const stack = timeline.clips
    .filter((clip) => clip.startFrame <= frame && frame < clipEndFrame(clip) && !clip.hidden)
    .map((clip) => ({ clip, asset: project.assets.find((item) => item.id === clip.assetId) }))
    .filter((item): item is { clip: Clip; asset: NonNullable<(typeof project.assets)[number]> } => Boolean(item.asset))
    .sort((a, b) => {
      const trackDiff = (trackIndex.get(b.clip.trackId) ?? 0) - (trackIndex.get(a.clip.trackId) ?? 0)
      if (trackDiff !== 0) return trackDiff
      return Number(isFxLayer(a.asset.kind)) - Number(isFxLayer(b.asset.kind))
    })

  for (let index = 0; index < stack.length; index += 1) {
    const effectClip = stack[index].clip
    if (!effectClip.effect || !isAiMattingEffect(effectClip.effect.id) || isMattingApplied(effectClip)) continue
    let target = -1
    for (let prev = index - 1; prev >= 0; prev -= 1) {
      if (isFxLayer(stack[prev].asset.kind) || !stack[prev].clip.hasVideo) continue
      if (!isPictureAsset(stack[prev].asset.kind)) continue
      target = prev
      break
    }
    if (target < 0) {
      for (let next = index + 1; next < stack.length; next += 1) {
        if (isFxLayer(stack[next].asset.kind) || !stack[next].clip.hasVideo) continue
        if (!isPictureAsset(stack[next].asset.kind)) continue
        target = next
        break
      }
    }
    if (target < 0) continue
    const targetClip = stack[target].clip
    const source = stack[target].asset
    if (!source.path) continue
    // 只抠「效果条覆盖到的那一段」：取效果条与目标片段的重叠区间
    const overlapStartFrame = Math.max(targetClip.startFrame, effectClip.startFrame)
    const overlapEndFrame = Math.min(clipEndFrame(targetClip), clipEndFrame(effectClip))
    if (overlapEndFrame <= overlapStartFrame) continue
    const fps = Math.max(1, project.fps)
    const offsetIn = overlapStartFrame - targetClip.startFrame
    const startSec = (targetClip.inFrame + offsetIn) / fps
    const durationSec = Math.max(1 / fps, (overlapEndFrame - overlapStartFrame) / fps)
    return {
      timelineId: timeline.id, frame, fps,
      effectId: effectClip.effect.id as AiMattingEffectId,
      effectName: MATTE_LABELS[effectClip.effect.id as AiMattingEffectId],
      effectClip,
      targetClip,
      /**
       * 抠像一律读原始文件,不能用代理。
       *
       * 三个理由,任何一个都足够:
       * 1. 产出是烧死的。抠像会生成一个透明 webm 作为新素材替代原片段,
       *    它的分辨率就是成品分辨率 —— 不像预览取源那样可以在导出时切回原文件。
       *    拿 540p 代理抠出来的素材,导出 4K 也救不回来,只能重抠一遍。
       * 2. 拆帧滤镜是 `scale=min(iw,cap)`(MODNet 960 / BiRefNet 1280),只缩不放。
       *    喂 540p 的代理进去,产出就是 540p;而 BiRefNet 在界面上标的是「成片档」。
       * 3. 代理是可以被清理的(设置 → 代理素材 → 清除)。指向已删代理时
       *    主进程会直接报「找不到源素材」,而原始文件一直都在。
       *
       * 代价可以接受:推理尺寸是固定的(512/1024,与源尺寸无关),抠像的主要开销
       * 不受影响;只有拆帧和 VP9 编码会因为分辨率提高而变慢。
       */
      sourcePath: source.path,
      sourceName: source.name,
      startSec,
      durationSec,
      hasAudio: Boolean(source.hasAudio && targetClip.hasAudio),
      overlapStartFrame,
      overlapEndFrame
    }
  }
  return null
}

// Recheck at the frame where the job was requested. Scrubbing is allowed,
// but a later edit must not receive a result computed for a different cut.
export function mattingConflict(project:Project, pending:PendingMatting):string | null {
  const tl=project.timelines.find(t=>t.id===pending.timelineId)
  if(!tl || project.fps!==pending.fps)return '时间线或帧率已改变，请重新选择抠像范围'
  const now=pendingMattingAt(project,tl.id,pending.frame)
  const same=(a:Clip,b:Clip)=>a.id===b.id && a.trackId===b.trackId && a.assetId===b.assetId &&
    a.startFrame===b.startFrame && a.inFrame===b.inFrame && a.outFrame===b.outFrame
  if(!now || !same(now.targetClip,pending.targetClip) || !same(now.effectClip,pending.effectClip) ||
    now.sourcePath!==pending.sourcePath || now.hasAudio!==pending.hasAudio || now.effectId!==pending.effectId ||
    now.targetClip.audio?.speed!==pending.targetClip.audio?.speed ||
    JSON.stringify(now.effectClip.effect?.params)!==JSON.stringify(pending.effectClip.effect?.params)){
    return '抠像范围、来源或参数已改变，未替换片段，请重新计算'
  }
  if(tl.tracks.some(t=>t.locked && (t.id===now.targetClip.trackId||t.id===now.effectClip.trackId))) {
    return '抠像效果或原片所在轨道已锁定，请先解锁'
  }
  return null
}
