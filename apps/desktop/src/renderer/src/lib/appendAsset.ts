import { getTimeline, inferAudioRole, type Asset, type TrackRole } from '@kb/project-schema'
import { playheadOf, useEditor } from '../store'
import { livePlayhead } from './playheadBus'
import { isSubtitleFileAsset, placeSubtitleFile } from './subtitleFile'

/**
 * 素材「双击放到时间线」：接在当前时间线的末尾（项目素材页、外部资产窗口共用）。
 * - 音频按用途分轨：配音 / 音效 / 配乐各一条，接在同用途那条轨的末尾（opts.audioRole 指定用途，不给就推断）；
 * - 画面接在最上面那条画面轨（混合轨 / 视频轨）的末尾；
 * - 字幕文件（.srt / .ass…）按时间码展开到字幕轨上，从 0 帧开始。
 * 返回是否放进去了。
 */
export function appendAssetToTimeline(assetId: string, opts: { audioRole?: TrackRole; timelineId?: string } = {}): boolean {
  const state = useEditor.getState()
  const asset = state.project.assets.find((item) => item.id === assetId)
  const timelineId = opts.timelineId ?? state.project.activeTimelineId
  const timeline = state.project.timelines.find(t => t.id === timelineId)
  if (!asset || !timeline) return false
  /**
   * 字幕文件：按文件里的时间码展开成一条条字幕，从 0 帧开始（字幕文件的时间码本来就是对着整条视频的）。
   * 读文件是异步的，结果写在状态栏；这里返回 false，调用方就不会再报一句「已接到时间线末尾」。
   */
  if (isSubtitleFileAsset(asset)) {
    void placeSubtitleFile(asset.id, { startFrame: 0, timelineId })
    return false
  }
  const before = timeline.clips.length
  place(state, asset, timelineId, opts.audioRole)
  const after = useEditor.getState().project.timelines.find(t => t.id === timelineId)
  return !!after && after.clips.length > before
}

/**
 * 把素材的**一段**（素材预览里的标记片段）放到当前时间线的播放头处。
 * - 音频：按用途找 / 建一条音频轨；
 * - 画面：选中的轨道是画面轨就放它上面，否则放最上面那条画面轨。
 * 播放头处被占着时 addAssetToTrack 会就近横向避让（和拖进来一样的规则）。返回是否放进去了。
 */
export function insertAssetRangeAtPlayhead(assetId: string, inFrame: number, durationFrames: number): boolean {
  const state = useEditor.getState()
  const asset = state.project.assets.find((item) => item.id === assetId)
  if (!asset) return false
  const timeline = getTimeline(state.project)
  const at = Math.max(0, Math.round(livePlayhead(timeline.id, playheadOf(state, timeline.id))))
  const frames = Math.max(1, Math.round(durationFrames))
  const before = state.selectedClipId
  let trackId: string | undefined
  if (asset.kind === 'audio') {
    const role = inferAudioRole(asset) ?? (asset.durationSec >= 15 ? 'music' : 'sfx')
    trackId = state.ensureAudioTrack(role, at, at + frames, timeline.id)
  } else {
    const selected = timeline.tracks.find((item) => item.id === state.selectedTrackId)
    const picture = selected && (selected.kind === 'mixed' || selected.kind === 'video') && !selected.locked ? selected : null
    trackId = (picture ?? [...timeline.tracks].reverse().find((item) => (item.kind === 'mixed' || item.kind === 'video') && !item.locked))?.id
  }
  if (!trackId) {
    state.setStatus('时间线上没有能放这段素材的轨道')
    return false
  }
  state.addAssetToTrack(asset.id, trackId, at, timeline.id, { inFrame, durationFrames: frames })
  const after = useEditor.getState().selectedClipId
  return Boolean(after) && after !== before
}

function place(state: ReturnType<typeof useEditor.getState>, asset: Asset, timelineId: string, audioRole?: TrackRole): void {
  const timeline = getTimeline(state.project, timelineId)
  if (asset.kind === 'audio') {
    // 音频按用途分轨：配音 / 音效 / 配乐各一条，接在同用途那条轨的末尾。
    // 调用方知道用途（外部资产的「音效」「音乐」）就用它，否则从来源推断、推断不出按时长猜
    const role = audioRole ?? inferAudioRole(asset) ?? (asset.durationSec >= 15 ? 'music' : 'sfx')
    const roleTrack = timeline.tracks.find((item) => item.kind === 'audio' && item.role === role)
    const at = roleTrack
      ? timeline.clips
        .filter((clip) => clip.trackId === roleTrack.id)
        .reduce((max, clip) => Math.max(max, clip.startFrame + (clip.outFrame - clip.inFrame)), 0)
      : 0
    const frames = Math.max(1, asset.durationFrames)
    const laneId = state.ensureAudioTrack(role, at, at + frames, timeline.id)
    state.addAssetToTrack(asset.id, laneId, at, timeline.id)
    return
  }
  const track = [...timeline.tracks].reverse().find((item) => !item.locked && (item.kind === 'mixed' || item.kind === 'video'))
  if (!track) return
  const last = timeline.clips
    .filter((clip) => clip.trackId === track.id)
    .reduce((max, clip) => Math.max(max, clip.startFrame + (clip.outFrame - clip.inFrame)), 0)
  state.addAssetToTrack(asset.id, track.id, last, timeline.id)
}
