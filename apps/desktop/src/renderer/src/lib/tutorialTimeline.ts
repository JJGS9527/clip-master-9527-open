/**
 * 软件教程后期的时间线小工具（宣传展示 风格47、实验功能「教程录屏」的后期模式共用）：
 * 放「画框与光标 / 整屏卡片」动效片段、加轨道、把录好的文件导进素材库某个文件夹。
 */
import { motionAssetById, motionPath } from '@kb/preview-engine'
import { createId, getTimeline, insertTrackOfKind, mapTimeline, syncTimelineTracks, type Clip, type Track } from '@kb/project-schema'
import { useEditor } from '../store'
import { captureImportTarget, ingestImported } from './ingestMedia'

type Raw = Record<string, unknown>

const MOTION_SEC: Record<string, number> = { 'eb6t-fruit-pop': 4, 'eb6t-fruit-title': 4, 'eb6t-frame': 20, 'eb6t-card': 3.5 }
const MOTION_NAME: Record<string, string> = { 'eb6t-fruit-pop': '水果助手·漫画快剪', 'eb6t-fruit-title': '水果助手·剪辑标题', 'eb6t-frame': '软件教程·画框与光标', 'eb6t-card': '软件教程·整屏卡片' }

/** 在某条轨上放一段教程动效（eb6t-frame / eb6t-card），返回片段 id */
export function placeTutMotion(timelineId: string, trackId: string, motionId: string, startSec: number, durSec: number, params: Raw): string {
  const st = useEditor.getState()
  const fps = Math.max(1, st.project.fps)
  const path = motionPath(motionId)
  let project = st.project
  let asset = project.assets.find((a) => a.path === path)
  const baseFrames = MOTION_SEC[motionId] ? Math.round(MOTION_SEC[motionId] * 30) : motionAssetById(motionId)?.durationFrames ?? 150
  if (!asset) {
    asset = { id: createId('asset'), path, name: MOTION_NAME[motionId] ?? motionAssetById(motionId)?.name ?? motionId, kind: 'motion', durationSec: baseFrames / fps, durationFrames: baseFrames, hasAudio: false }
    project = { ...project, assets: [...project.assets, asset] }
  }
  const frames = Math.max(1, Math.round(durSec * fps))
  const clip: Clip = {
    id: createId('clip'),
    assetId: asset.id,
    trackId,
    startFrame: Math.max(0, Math.round(startSec * fps)),
    inFrame: 0,
    outFrame: frames,
    volume: 1,
    opacity: 1,
    hasVideo: true,
    hasAudio: false,
    motion: { id: motionId, durationFrames: baseFrames, params: params as Record<string, string | number | boolean> }
  }
  useEditor.setState({ project: mapTimeline(project, timelineId, (tl) => syncTimelineTracks({ ...tl, clips: [...tl.clips, clip] })) })
  return clip.id
}

/** 在时间线最上面加一条轨 */
export function addTutTrack(timelineId: string, kind: 'video' | 'audio'): Track {
  const project = useEditor.getState().project
  const ins = insertTrackOfKind(getTimeline(project, timelineId).tracks, kind)
  useEditor.setState({ project: mapTimeline(project, timelineId, (item) => syncTimelineTracks({ ...item, tracks: ins.tracks })) })
  return ins.track
}

/**
 * 录好的 WebM 转成固定 30 帧的 H.264 MP4 再用：MediaRecorder 出来的是可变帧率（帧间隔 29–140 毫秒不等）、
 * VP9、关键帧隔三秒多，时间线预览要软解、按 30 帧网格对帧时一会儿重复一会儿跳；MP4 能硬解，帧间隔整齐。
 * 转不成（机器上没有 H.264 编码器之类）就照旧用 WebM，note 里写原因。WebM 留在原处。
 */
export async function playableRecording(path: string, fps = 30): Promise<{ path: string; note?: string }> {
  try {
    const r = await window.desktop.tutorialToMp4(path, fps)
    if (r.ok && r.path) return { path: r.path }
    return { path, note: `录屏没转成 MP4，用的是 WebM（预览可能不够顺）：${r.message}` }
  } catch (error) {
    return { path, note: `录屏没转成 MP4，用的是 WebM（预览可能不够顺）：${error instanceof Error ? error.message : String(error)}` }
  }
}

/** 文件导进素材库某个文件夹，返回素材 id */
export async function importTutFile(path: string, folderId: string | null): Promise<string> {
  const st = useEditor.getState()
  const fps = st.project.fps
  const current = captureImportTarget(undefined, undefined, folderId)
  const raw = await window.desktop.importMediaPaths([path], fps)
  let msg = ''
  const added = await ingestImported(raw, fps, st.addAssets, (s) => (msg = s), {
    get folders() {
      return useEditor.getState().project.folders ?? []
    },
    addAssetFolder: st.addAssetFolder,
    assignAssetsToFolder: st.assignAssetsToFolder,
    ensureAssetFolderPath: st.ensureAssetFolderPath,
    targetFolderId: folderId
  }, current)
  if (!current()) throw new Error('导入期间工程或目标文件夹已变更')
  if (!added[0]) throw new Error(`导入 ${path} 没成：${msg || raw.errors[0] || ''}`)
  return added[0].id
}
