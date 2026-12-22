/**
 * 「画面结束了，声音还在响」—— 导出后末尾一段黑屏配声音。怎么裁、裁到哪、要不要淡出，统一在这里算。
 *
 * 导出弹窗、对话里的 export_video、成片体检共用这一份口径：
 * - 裁到「画面结束」和「旁白结束」里晚的那个：旁白比画面长时不能把话裁掉（那是画面不够长，得补画面）；
 * - 配乐、音效、字幕伸出去的部分都裁掉；
 * - 声音在末尾淡出：旁白离结尾还远就淡 1 秒，旁白贴着结尾就只淡 0.2 秒（不吃掉最后一个字）。
 */
import { clipEndFrame, findAudioTail, type Asset, type AudioTail, type Timeline } from '@kb/project-schema'

export type TailTrimPlan = {
  /** 该不该裁（尾巴超过容忍值） */
  trim: boolean
  /** 导出到这一帧为止 */
  endFrame: number
  /** 时间线内容本来到哪一帧 */
  contentEndFrame: number
  /** 末尾整体淡出秒数 */
  endFadeSec: number
  tail: AudioTail
  /** 旁白伸出画面多少帧（>0 说明画面不够长，裁不掉） */
  voiceOverFrames: number
  /** 一句话说明，给界面和模型看 */
  summary: string
}

const sec = (frames: number, fps: number): string => (frames / Math.max(1, fps)).toFixed(1)

export function planTailTrim(timeline: Timeline, assets: Asset[], fps: number, toleranceSec = 0.5): TailTrimPlan {
  const tail = findAudioTail(timeline, assets)
  const contentEnd = timeline.clips.reduce((end, clip) => Math.max(end, clipEndFrame(clip)), 0)
  const picture = tail.pictureEndFrame
  const voiceEnd = tail.clips.filter((clip) => clip.role === 'voice').reduce((end, clip) => Math.max(end, clip.endFrame), 0)
  const endFrame = Math.max(picture, voiceEnd)
  const tolerance = Math.round(Math.max(0, toleranceSec) * Math.max(1, fps))
  const trim = picture > 0 && contentEnd - endFrame > tolerance
  /**
   * 结尾之前最后一句人声在哪结束：离结尾越近，淡出越短。
   * 人声 = 配音轨上的片段、TTS 配音、以及带原声的实拍画面（口播主轨的声音就在视频片段里）。
   */
  const byId = new Map(assets.map((asset) => [asset.id, asset]))
  const lastVoice = timeline.clips
    .filter((clip) => {
      if (!clip.hasAudio || clip.hidden) return false
      const track = timeline.tracks.find((item) => item.id === clip.trackId)
      if (track?.muted) return false
      return track?.role === 'voice' || clip.hasVideo || byId.get(clip.assetId)?.synthesized === 'tts'
    })
    .reduce((end, clip) => Math.max(end, Math.min(endFrame, clipEndFrame(clip))), 0)
  const quietSec = (endFrame - lastVoice) / Math.max(1, fps)
  const endFadeSec = lastVoice > 0 ? Math.max(0.2, Math.min(1, quietSec)) : 1
  const voiceOverFrames = Math.max(0, voiceEnd - picture)
  const parts: string[] = []
  if (tail.frames > tolerance) {
    const who = [...new Set(tail.clips.slice(0, 4).map((clip) => (clip.role === 'music' ? '配乐' : clip.role === 'voice' ? '旁白' : clip.role === 'sfx' ? '音效' : clip.role === 'ambience' ? '底噪' : clip.name ?? '声音')))]
    parts.push(`画面在 ${sec(picture, fps)} 秒结束，${who.join('、')}还响到 ${sec(tail.soundEndFrame, fps)} 秒（多 ${sec(tail.frames, fps)} 秒）`)
  }
  if (voiceOverFrames > tolerance) parts.push(`旁白比画面长 ${sec(voiceOverFrames, fps)} 秒：这段不能裁（会把话裁掉），要把最后一个镜头拉长或补一张片尾卡`)
  if (trim) parts.push(`导出会截到 ${sec(endFrame, fps)} 秒，声音在最后 ${endFadeSec.toFixed(1)} 秒淡出`)
  return {
    trim,
    endFrame: trim ? endFrame : contentEnd,
    contentEndFrame: contentEnd,
    endFadeSec,
    tail,
    voiceOverFrames,
    summary: parts.join('；')
  }
}
