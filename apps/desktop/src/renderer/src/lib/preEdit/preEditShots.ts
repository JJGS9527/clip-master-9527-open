import { clipEndFrame, getTimeline, type Clip, type Project } from '@kb/project-schema'
import type { PreEditShot } from '../../../../shared/preEdit'
import { isCaption } from '../editContext'
import { formatTimecode } from '../time'
/**
 * 剪辑前先出效果图：从试剪工程里挑出图点。
 *
 * 只看「这次试剪新加或改过的画面片段」：音频、字幕、隐藏画面的片段都不出图
 * （字幕会出现在每一张效果图里，单独为它出图没有意义）。一个片段取它中点那一帧，
 * 相邻太近（不到半秒）的几个改动合成一张，免得一段口播里十几张几乎一样的图。
 */
/** AI 计划里的一步：一次改了试剪工程的工具调用 */
export type PreEditStep = {
  /** 第几步（从 1 起） */
  index: number
  tool: string
  /** 原样的参数 JSON（确认时如果要重跑就用它） */
  args: string
  /** 给人看的改动列表（agentEditDelta） */
  edits: string[]
  /** 这一步新加或改过的片段 id */
  clipIds: string[]
}
/** 一次最多出这么多张图；多出来的数量放进 skipped，窗口里会说明 */
const MAX_SHOTS = 60
/** 原话最多这么多字 */
const MAX_QUOTE = 40
/** 去掉 face（人脸检测回写的缓存）再比：它变了不算这一步改了画面 */
function captions(project: Project): Map<string, string> {
  return new Map(project.assets.filter(a => a.kind === 'subtitle').map(a => [a.id, a.name]))
}

function clipKey(clip: Clip, labels: Map<string, string>): string {
  const { face: _face, ...rest } = clip as Clip & { face?: unknown }
  return JSON.stringify([rest, labels.get(clip.assetId)])
}
function clipMap(project: Project): Map<string, string> {
  const map = new Map<string, string>()
  const labels = captions(project)
  for (const timeline of project.timelines) {
    for (const clip of timeline.clips) map.set(clip.id, clipKey(clip, labels))
  }
  return map
}
/** 所有时间线上新加或改过的片段 id（按 after 里的顺序） */
export function changedClipIds(before: Project, after: Project): string[] {
  if (before === after) return []
  const old = clipMap(before)
  const labels = captions(after)
  const ids: string[] = []
  for (const timeline of after.timelines) {
    const prev = before.timelines.find((item) => item.id === timeline.id)
    // 同一个时间线引用没变，里面的片段一定都没变
    if (prev === timeline && before.assets === after.assets) continue
    for (const clip of timeline.clips) {
      const was = old.get(clip.id)
      if (was === undefined || was !== clipKey(clip, labels)) ids.push(clip.id)
    }
  }
  return ids
}
function assetOf(project: Project, clip: Clip): Project['assets'][number] | undefined {
  return project.assets.find((asset) => asset.id === clip.assetId)
}
function covers(clip: Clip, frame: number): boolean {
  return clip.startFrame <= frame && frame < clipEndFrame(clip)
}
function clip40(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length > MAX_QUOTE ? `${flat.slice(0, MAX_QUOTE)}…` : flat
}
/** 这一帧对应的那句字幕；没有字幕就取口播素材在这一帧前后 1.5 秒的原话 */
function quoteAt(project: Project, clips: Clip[], frame: number): string {
  const fps = Math.max(1, project.fps)
  for (const clip of clips) {
    if (!covers(clip, frame) || !isCaption(project, clip)) continue
    // kb-caption: 素材的名字就是这条字幕的文字
    const name = assetOf(project, clip)?.name ?? ''
    if (name.trim()) return clip40(name)
  }
  for (const clip of clips) {
    if (!covers(clip, frame) || clip.hasVideo === false) continue
    const words = assetOf(project, clip)?.transcript?.words
    if (!words?.length) continue
    const srcMs = ((frame - clip.startFrame + clip.inFrame) / fps) * 1000
    const text = words
      .filter((word) => Math.abs(word.startMs - srcMs) <= 1500)
      .map((word) => word.word)
      .join('')
    if (text.trim()) return clip40(text)
  }
  return ''
}
function effectName(project: Project, clip: Clip): string {
  const name = assetOf(project, clip)?.name ?? clip.id
  const ids = [clip.motion?.id, clip.effect?.id, clip.sticker?.id].filter((id): id is string => Boolean(id))
  return ids.length ? `${name}（${ids.join(' / ')}）` : name
}
export function buildShots(
  base: Project,
  staged: Project,
  steps: PreEditStep[]
): { shots: PreEditShot[]; skipped: number } {
  const timeline = getTimeline(staged, staged.activeTimelineId)
  const prev = base.timelines.find((item) => item.id === timeline.id)
  const old = new Map<string, string>()
  const beforeText = captions(base)
  const afterText = captions(staged)
  for (const clip of prev?.clips ?? []) old.set(clip.id, clipKey(clip, beforeText))
  const fps = Math.max(1, staged.fps)
  const all: Array<{ clip: Clip; frame: number; plain: boolean }> = []
  for (const clip of timeline.clips) {
    const was = old.get(clip.id)
    if (was !== undefined && was === clipKey(clip, afterText)) continue
    const kind = assetOf(staged, clip)?.kind
    const caption = kind === 'subtitle' || isCaption(staged, clip)
    if (kind === 'audio' || (!caption && clip.hasVideo === false)) continue
    const span = Math.max(0, clipEndFrame(clip) - clip.startFrame)
    // 「光秃秃的口播片段」：视频素材本身，没挂动效 / 视频效果 / 贴纸 / 转场（铺主画面、换段、改人脸框这类）
    const plain = kind === 'video' && !clip.motion && !clip.effect && !clip.sticker && !clip.transition && !clip.transitionIn && !clip.transitionOut
    all.push({ clip, frame: clip.startFrame + Math.floor(span * 0.5), plain })
  }
  // 方案里有带效果的片段时，光秃秃的口播片段不单独出图（12-01：ai18 第 8 张只有主画面、没有效果）；
  // 整个方案都是纯剪辑（粗剪、换段）时照旧按这些片段出图
  const anyFx = all.some((item) => !item.plain)
  const candidates = anyFx ? all.filter((item) => !item.plain) : all
  candidates.sort((a, b) => a.frame - b.frame)
  const gap = Math.round(0.5 * fps)
  const groups: Array<{ frame: number; clips: Clip[] }> = []
  for (const item of candidates) {
    const last = groups[groups.length - 1]
    // 和前一张差不到半秒：合进前一张（取前一个帧号）
    if (last && item.frame - last.frame < gap && covers(item.clip, last.frame)) last.clips.push(item.clip)
    else groups.push({ frame: item.frame, clips: [item.clip] })
  }
  const stepOf = (clipId: string): PreEditStep | undefined => {
    for (let i = steps.length - 1; i >= 0; i -= 1) if (steps[i].clipIds.includes(clipId)) return steps[i]
    return undefined
  }
  const kept = groups.length <= MAX_SHOTS ? groups :
    Array.from({ length: MAX_SHOTS }, (_, i) => groups[Math.round(i * (groups.length - 1) / (MAX_SHOTS - 1))]!)
  const shots: PreEditShot[] = kept.map((group, i) => ({
    id: `shot-${group.frame}-${i + 1}`,
    index: i + 1,
    frame: group.frame,
    timeSec: group.frame / fps,
    timecode: formatTimecode(group.frame, fps),
    effects: group.clips.map((clip) => effectName(staged, clip)),
    steps: group.clips.flatMap((clip) => {
      const step = stepOf(clip.id)
      return step ? [{ step: step.index, tool: step.tool, clipId: clip.id }] : []
    }),
    quote: quoteAt(staged, timeline.clips, group.frame)
  }))
  return { shots, skipped: groups.length - kept.length }
}
