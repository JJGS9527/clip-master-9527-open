import { clipStreamsForAsset, createId, getTimeline, mapTimeline, syncTimelineTracks, type Asset, type Clip } from '@kb/project-schema'
import { useEditor } from '../store'
import { aiEvalCancelled, useAiEvalProgress } from './aiEvalProgress'
import { EVAL_ASPECTS, loadEval } from './evalAssets'
import { beginHistoryGroup, endHistoryGroup } from './history'
import { importPath } from './mediaPlacement'
import { runAgentTool } from './agentTools'

type Pair = { model: string; time: string; video: Asset; recording?: Asset; voice?: Asset }

function checkActive(timelineId: string): void {
  if (aiEvalCancelled()) throw new Error('测评已停止，已经采集的素材仍保存在测评目录里')
  if (useEditor.getState().project.activeTimelineId !== timelineId) throw new Error('工程或时间线已切换，停止编排')
}

function length(asset: Asset, fps: number): number {
  return Math.max(1, asset.durationFrames || Math.round((asset.durationSec || 0) * fps))
}

/** 按采集顺序排列真实的录屏与完整成片，所有内容仍为普通可编辑片段。 */
export async function assembleComparison(evalDir: string, aspect: string, voice?: string): Promise<string> {
  const project = useEditor.getState().project
  const timeline = getTimeline(project)
  const videoTrack = timeline.tracks.find(t => t.kind === 'video')
  const audioTrack = timeline.tracks.find(t => t.kind === 'audio')
  if (!videoTrack || timeline.clips.length) throw new Error('需要空白的测评工程和视频轨道')
  const data = await loadEval({ evalDir })
  if (typeof data === 'string') throw new Error(data)
  const state = useAiEvalProgress.getState()
  const pairs: Pair[] = []
  const notes: string[] = []
  for (const c of data.contestants) {
    checkActive(timeline.id)
    const video = c.result ? await importPath(c.result) : '没有产生可用成片'
    if (typeof video === 'string' || video.kind !== 'video') {
      notes.push(c.model + ' 没有可用成片')
      continue
    }
    const pair: Pair = { model: c.model, time: c.time, video }
    for (const path of [c.editorRec, c.clientRec, c.timelineRec, data.source.path]) {
      if (!path) continue
      checkActive(timeline.id)
      const capture = await importPath(path)
      if (typeof capture !== 'string' && capture.kind === 'video') {
        pair.recording = capture
        break
      }
    }
    if (audioTrack && pair.recording && voice !== undefined) {
      checkActive(timeline.id)
      const r = await runAgentTool('generate_voiceover', JSON.stringify({
        text: '下面是' + c.model + '的剪辑结果。', voice, trackId: 'none', align: false
      }))
      const info = JSON.parse(r.content) as { ok: boolean; assetId?: string }
      const asset = useEditor.getState().project.assets.find(a => a.id === info.assetId)
      if (info.ok && asset && length(asset, project.fps) <= length(pair.recording, project.fps)) pair.voice = asset
      else notes.push(c.model + ' 的介绍使用字幕')
    }
    checkActive(timeline.id)
    pairs.push(pair)
  }
  if (!pairs.length) throw new Error('未找到可用的测评成片，请检查测评目录 ' + evalDir)
  checkActive(timeline.id)
  if (getTimeline(useEditor.getState().project).clips.length) throw new Error('时间线上已有其他内容，已停止编排并保留素材')
  const clips: Clip[] = []
  const captions: Array<{ text: string; startFrame: number; durationFrames: number }> = []
  function push(asset: Asset, at: number, frames: number, trackId: string, volume: number): void {
    clips.push({
      ...clipStreamsForAsset(asset), id: createId('clip'), trackId, assetId: asset.id,
      startFrame: at, inFrame: 0, outFrame: frames, volume, opacity: 1
    })
  }
  let frame = 0
  for (const pair of pairs) {
    const title = pair.time && pair.time !== '—' ? pair.model + ' · 用时 ' + pair.time : pair.model
    const intro = Math.round(3 * project.fps)
    if (pair.recording) {
      const n = Math.min(length(pair.recording, project.fps), Math.max(intro, pair.voice ? length(pair.voice, project.fps) : 0))
      push(pair.recording, frame, n, videoTrack.id, 0)
      if (pair.voice && audioTrack) push(pair.voice, frame, length(pair.voice, project.fps), audioTrack.id, 1)
      captions.push({ text: title, startFrame: frame, durationFrames: n })
      frame += n
    } else {
      captions.push({ text: title, startFrame: frame, durationFrames: Math.min(intro, length(pair.video, project.fps)) })
    }
    const n = length(pair.video, project.fps)
    push(pair.video, frame, n, videoTrack.id, 1)
    frame += n
  }
  beginHistoryGroup('AI 剪辑测评对比')
  try {
    const [width, height] = EVAL_ASPECTS[aspect] ?? [project.width, project.height]
    useEditor.getState().setProjectAspect(width, height)
    const live = useEditor.getState().project
    useEditor.setState({ project: mapTimeline(live, timeline.id, t => syncTimelineTracks({ ...t, clips })) })
    for (const item of captions) {
      const added = useEditor.getState().addSubtitleClip({ ...item, timelineId: timeline.id })
      if (!added.ok) throw new Error(added.message)
    }
    useEditor.getState().setPlayhead(0, timeline.id)
  } finally {
    endHistoryGroup()
  }
  for (const line of notes) state.note(line)
  return '已编排 ' + pairs.length + ' 条测评成片。素材目录 ' + evalDir + (notes.length ? '。' + notes.join('，') : '')
}

