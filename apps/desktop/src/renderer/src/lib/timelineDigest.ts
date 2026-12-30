/**
 * 每轮附在消息末尾的时间线状态（`<editor_state>`）的紧凑写法。
 *
 * ## 为什么不直接用 timelineSnapshot()
 *
 * timelineSnapshot() 是缩进两格的 JSON，每个片段十个字段（起止时间码和帧号各写一遍）。
 * 2026-10-12 那支 197 个片段的历史片：一份快照 6.5 万字符、约 1.9 万 token，**每一轮都发一次**，
 * 而且它在消息末尾、每轮都变，**永远命中不了前缀缓存**。MiMo 的价格表里命中缓存的输入 ¥0.025 / 百万 token，
 * 没命中的 ¥3 —— 差 120 倍；没命中的部分还要现算，首字节延迟跟着涨（那次运行中位 6.6 秒）。
 * 111 次请求光快照就是两百多万 token 的未命中输入。
 *
 * 这里每个片段一行：id、名字、类型、起止帧（附秒），轨道一行表头 —— 信息一样，体积约四分之一。
 * 要每个片段的完整字段（时间码、帧数、转写状态）时模型调 read_timeline，它仍然返回完整 JSON。
 */
import { clipEndFrame, getTimeline, isDefaultTimelineName } from '@kb/project-schema'
import { editorStateFor, playheadOf, visibleEditorState } from '../store'
import type { ToolSession } from './toolSession'
import type { Project as EditorProject } from '@kb/project-schema'

const KIND_LABEL: Record<string, string> = {
  video: '视频',
  audio: '音频',
  image: '图片',
  subtitle: '字幕',
  motion: '动效',
  effect: '特效',
  sticker: '贴纸',
  transition: '转场',
  compound: '复合',
  mg: 'MG'
}

/** 名字按「视觉宽度」截：中文算 1，字母数字算 0.55（英文文件名按字数截会截得太短） */
function shortName(text: string, maxUnits = 22): string {
  let units = 0
  let out = ''
  for (const ch of text) {
    units += /[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef]/.test(ch) ? 1 : 0.55
    if (units > maxUnits) return `${out.trimEnd()}…`
    out += ch
  }
  return out
}

const sec = (frames: number, fps: number): string => (frames / Math.max(1, fps)).toFixed(2)

export function compactTimelineSnapshot(session?: ToolSession, staged?: EditorProject): string {
  const visible = visibleEditorState()
  const state = editorStateFor(session, staged ? { ...visible, project: staged } : visible)
  const { project, selectedClipId, selectedTrackId } = state
  const timeline = getTimeline(project)
  const fps = project.fps
  const playhead = playheadOf(state)
  const assetById = new Map(project.assets.map((asset) => [asset.id, asset]))
  const lines: string[] = [
    // 导出文件名 = 时间线名：还是默认名就顺手提醒一句，模型不读 read_timeline 也知道导出前要起名
    '目标时间线 ID=' + timeline.id + '，本轮默认写到此时间线。\n' +
    `时间线「${timeline.name}」${isDefaultTimelineName(timeline.name) ? '（默认名，导出前要 rename_timeline 起名）' : ''}` +
    `${fps}fps ${project.width}x${project.height}｜播放头 ${playhead} 帧（${sec(playhead, fps)}s）` +
    `${selectedClipId ? `｜选中片段 ${selectedClipId}` : ''}${selectedTrackId ? `｜选中轨道 ${selectedTrackId}` : ''}`,
    '每个片段一行：clipId 名字 [类型] 起始帧–结束帧（秒）。要完整字段（时间码、时长、转写状态）调 read_timeline。'
  ]
  timeline.tracks.forEach((track, index) => {
    const clips = timeline.clips.filter((clip) => clip.trackId === track.id).sort((a, b) => a.startFrame - b.startFrame)
    lines.push(`#${index} ${track.name}（trackId ${track.id}，${track.kind}${track.locked ? '，已锁定' : ''}）${clips.length} 段${clips.length ? '：' : ''}`)
    for (const clip of clips) {
      const asset = assetById.get(clip.assetId)
      const kind = KIND_LABEL[asset?.kind ?? 'video'] ?? asset?.kind ?? '视频'
      const words = asset?.transcript?.words.length ?? 0
      const end = clipEndFrame(clip)
      lines.push(
        `  ${clip.id} ${shortName(asset?.name ?? clip.id)} [${kind}${words ? `·转写${words}词` : ''}${clip.hidden ? '·隐藏' : ''}] ` +
        `${clip.startFrame}–${end}（${sec(clip.startFrame, fps)}–${sec(end, fps)}s）`
      )
    }
  })
  return lines.join('\n')
}
