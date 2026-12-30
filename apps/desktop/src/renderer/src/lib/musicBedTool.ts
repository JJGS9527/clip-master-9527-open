/**
 * 对话工具 add_music_bed：用钢琴卷帘的引擎按风格给整条片子编一段配乐，铺到配乐轨。
 *
 * 和 generate_music（AI 音乐模型，要本地模型、要等几分钟）互补：这里不花钱、几秒出结果、长度正好，
 * 风格表和 MG 场景里的 MG.music 是同一张（shared/mgMusicStyles.ts）。
 * 编出来的曲子同时存进钢琴卷帘的曲子列表——用户打开「AI 音乐 → 钢琴卷帘」就能接着改、重新渲染。
 *
 * 放轨沿用 agentTools 的 importAndPlaceAudio（通过 deps 传进来，不反向 import，避免两个模块互相引用）。
 */
import { getTimeline, pictureEndFrame } from '@kb/project-schema'
import type { MgMusicSpec } from '../../../shared/mgScene'
import { matchMusicStyle } from '../../../shared/mgMusicStyles'
import { toolEditor as useEditor } from '../store'
import { useMusic } from '../store/musicStore'
import { usePianoRoll } from '../store/pianoRollStore'
import { useSettings } from '../store/settingsStore'
import type { AgentToolResult } from './agentTools'
import { currentAgentModel } from './agentModelRef'
import { renderMusic } from './mgMusic'
import { isFavoriteMusic, musicIdChannel, placeChannelMusic, placeFavoriteMusic } from './musicChannel'
import { composeRollSong } from './rollCompose'
import type { RollSong } from './music/song'
import { renderVersionTag } from './music/sfRender'
import { songAudioKey } from './music/song'
import { encodeWav } from './sfx/engine'
import { hashString } from './sfx/rng'

export type MusicBedDeps = {
  importAndPlaceAudio: (
    path: string,
    fps: number,
    args: Record<string, unknown>,
    what: string,
    origin: 'music',
    placeOptions?: { fit?: 'full' | 'shrink' | 'none' }
  ) => Promise<Record<string, unknown>>
}

type Raw = Record<string, unknown>

const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value) })
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined)
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')

/**
 * 配乐该铺到哪一帧：画面结束处。
 *
 * 以前按「除配乐轨外所有片段的末尾」算 —— 音效、字幕伸出画面一点，配乐就跟着多编一截，
 * 导出后末尾就是黑屏配乐。没有画面（纯音频工程）时才退回到内容结束。
 */
function contentEndFrame(): number {
  const state = useEditor.getState()
  const tl = getTimeline(state.project)
  const picture = pictureEndFrame(tl, state.project.assets)
  if (picture > 0) return picture
  const musicTracks = new Set(tl.tracks.filter((t) => t.role === 'music').map((t) => t.id))
  return tl.clips.filter((c) => !musicTracks.has(c.trackId)).reduce((end, c) => Math.max(end, c.startFrame + (c.outFrame - c.inFrame)), 0)
}

/** 时间线上有没有旁白（配音轨上有片段 / TTS 配音） */
function hasNarration(): boolean {
  const state = useEditor.getState()
  const tl = getTimeline(state.project)
  const voiceTracks = new Set(tl.tracks.filter((t) => t.role === 'voice').map((t) => t.id))
  return tl.clips.some((c) => {
    if (!c.hasAudio) return false
    if (voiceTracks.has(c.trackId)) return true
    return state.project.assets.find((a) => a.id === c.assetId)?.synthesized === 'tts'
  })
}

export async function runMusicBedTool(args: Raw, deps: MusicBedDeps): Promise<AgentToolResult> {
  const state = useEditor.getState()
  const fps = Math.max(1, state.project.fps)
  const ai = useSettings.getState().ai
  const startSec = Math.max(0, num(args.startSec) ?? 0)
  const endFrame = contentEndFrame()
  const duration = num(args.durationSec) ?? (endFrame > 0 ? endFrame / fps - startSec : 0)
  if (!(duration >= 1)) return json({ ok: false, message: '时间线上还没有内容，给 durationSec（配乐多长，秒）' })
  if (duration > 600) return json({ ok: false, message: '配乐最长 600 秒' })
  /** 风格：对话里给的优先，没给用设置里的默认（设置是 auto 就让编曲自己定） */
  const style = str(args.style) || (ai.musicStyle !== 'auto' ? ai.musicStyle : '')
  /**
   * 配乐渠道（设置 → AI 剪辑 → 配乐，shared/musicChannel.ts）：选的是外部资产音乐 / 无版权音乐时不编曲，
   * 从那个渠道里挑一首现成的曲子铺上去（各剪辑风格自动配乐也走这里，所以都跟着渠道走）；没有曲子就报缺口，不退回编曲。
   */
  if (ai.musicChannel !== 'ai') {
    const narrationNow = hasNarration()
    const volumeNow = Math.min(1, Math.max(0.05, num(args.volume) ?? (narrationNow ? ai.musicVolumeVoice : ai.musicVolumeSolo)))
    return json(await placeChannelMusic(ai.musicChannel, args, { startSec, durationSec: duration, volume: volumeNow, narration: narrationNow, style }, deps))
  }
  /**
   * 要用收藏（对话里要求了，或设置里开了「AI 剪辑偏好 · 优先用收藏的内容」）：先从收藏的曲子里挑一首铺上，
   * 收藏里没有曲子才编曲。调用方已经把编曲定下来了（给了和弦 / 速度 / 鼓 / 乐器，或 method）就照编曲走。
   */
  const arrangementGiven = ['chords', 'bpm', 'drums', 'instruments', 'method'].some((key) => args[key] !== undefined)
  const trackArg = str(args.track)
  if (!arrangementGiven || trackArg) {
    const narrationNow = hasNarration()
    const volumeNow = Math.min(1, Math.max(0.05, num(args.volume) ?? (narrationNow ? ai.musicVolumeVoice : ai.musicVolumeSolo)))
    const bedCtx = { startSec, durationSec: duration, volume: volumeNow, narration: narrationNow, style }
    if (trackArg && isFavoriteMusic(trackArg)) {
      // 点名收藏的那首：不受配乐渠道限制（收藏的曲子是用户自己挑的）
      const owner = musicIdChannel(trackArg)
      if (owner === 'free' || owner === 'external') return json(await placeChannelMusic(owner, args, bedCtx, deps))
    }
    if (!trackArg) {
      const favorite = await placeFavoriteMusic(args, bedCtx, deps)
      if (favorite) return json(favorite)
    }
  }
  if (trackArg) {
    return json({
      ok: false,
      message: `当前配乐渠道是「AI 生成」：没有现成曲子，track 用不上（去掉 track 就按风格编曲；收藏的曲子可以直接点名）。用户要用现成曲子时，先 configure_settings 把 musicChannel 改成 free 或 external。`
    })
  }
  if (style && !matchMusicStyle(style) && !str(args.chords)) {
    return json({ ok: false, message: `风格「${style}」不认识。可选：tech 科技 / pop 流行 / warm 温暖治愈 / lofi / cinematic 电影感 / corporate 商务 / playful 俏皮 / 8bit / chinese 中国风 / ambient 空灵 / suspense 悬疑 / jazz / news 资讯（mg_reference topic=sound 有每种的说明）` })
  }
  const spec: MgMusicSpec = {
    style: style || undefined,
    bpm: num(args.bpm),
    key: str(args.key) || undefined,
    chords: str(args.chords) || undefined,
    drums: typeof args.drums === 'string' ? args.drums : args.drums && typeof args.drums === 'object' ? (args.drums as Record<string, string>) : undefined,
    ending: args.ending === 'fade' || args.ending === 'ring' || args.ending === 'hit' ? args.ending : undefined,
    intensity: num(args.intensity),
    instruments: args.instruments && typeof args.instruments === 'object' ? (args.instruments as Record<string, string>) : undefined,
    // 音色库：对话里给的优先，没给用设置里的
    bank: str(args.bank) || ai.musicBank,
    fadeIn: num(args.fadeInSec),
    fadeOut: num(args.fadeOutSec)
  }
  const narration = hasNarration()
  // 音量：对话里给的优先，没给用设置里的（有旁白 / 没旁白两档）
  const volume = Math.min(1, Math.max(0.05, num(args.volume) ?? (narration ? ai.musicVolumeVoice : ai.musicVolumeSolo)))
  /**
   * 怎么编：对话里显式给了 method 就听它，否则按「设置 → AI 剪辑 → 配乐」里的「钢琴卷帘设计方式」。
   * 和弦 / 速度 / 鼓这些参数被显式指定时走模板 —— 那说明调用方已经把编曲定下来了，再让 AI 重编一遍是浪费。
   */
  const explicitArrangement = Boolean(str(args.chords) || args.drums !== undefined || args.instruments !== undefined || num(args.bpm))
  const method =
    args.method === 'compose' || args.method === 'template'
      ? args.method
      : explicitArrangement
        ? 'template'
        : ai.musicRollMethod
  const notes: string[] = []
  /** AI 逐音编曲编好的那首（编不成是 null，下面退回风格模板） */
  let composed: RollSong | null = null
  if (method === 'compose') {
    const ref = currentAgentModel()
    const outcome = await composeRollSong({
      durationSec: duration,
      topic: str(args.topic) || str(args.title) || undefined,
      style: style || undefined,
      narration,
      title: str(args.title) || undefined,
      providerId: ref?.providerId ?? '',
      modelId: ref?.modelId ?? '',
      onProgress: (text) => useEditor.getState().setStatus(text)
    })
    if (outcome.ok) {
      composed = outcome.song
      notes.push(...outcome.notes)
    } else {
      notes.push(`AI 逐音编曲没成（${outcome.message}），改用风格模板编`)
    }
  }
  state.setStatus(`正在编配乐（${Math.round(duration)} 秒）…`)
  let rendered
  try {
    rendered = await renderMusic(
      composed
        ? // AI 编的那首已经按画面长度调过速度了：这里只渲染 + 归一响度，收尾不要长淡出（最后一小节本来就收住了）
        { ...spec, song: composed.id, ending: spec.ending ?? 'hit' }
        : spec,
      duration,
      (text) => useEditor.getState().setStatus(`编配乐：${text}`)
    )
  } catch (error) {
    useEditor.getState().setStatus('配乐没做出来')
    if (composed) usePianoRoll.getState().deleteSong(composed.id)
    return json({ ok: false, message: `配乐没做出来：${error instanceof Error ? error.message : String(error)}` })
  }
  // 曲子存进钢琴卷帘（用户能打开接着改）；AI 编的那首在编的时候就进去了，这里只改名
  const title = str(args.title) || (composed ? composed.title : `${rendered.song.title} · ${Math.round(duration)} 秒`)
  const song = { ...rendered.song, title }
  if (composed) usePianoRoll.getState().applyTo(composed.id, '配乐改名', song)
  else usePianoRoll.getState().addSong(song)
  // 文件名 = 引擎版本 + 曲子内容 + 长度和淡入淡出：同样的一段只写一个文件
  const stem = `mgbed-${renderVersionTag()}-${hashString(JSON.stringify({ k: songAudioKey(song), d: Math.round(duration * 1000), fi: spec.fadeIn, fo: spec.fadeOut, e: spec.ending })).toString(36)}`
  const written = await window.desktop.writeGeneratedAudio(stem, encodeWav(rendered.l, rendered.r, 48000), 'pianoRoll')
  if (!written.ok || !written.path) return json({ ok: false, message: `配乐落盘失败：${written.message}` })
  const info = rendered.info
  await useMusic.getState().addGeneratedTrack({
    path: written.path,
    lyrics: '',
    style: `钢琴卷帘${composed ? ' · AI 逐音编曲' : ''} · ${info.风格 ?? ''} · ${info.BPM} BPM`,
    title,
    durationSec: duration,
    modelId: composed ? 'piano-roll-ai' : 'piano-roll',
    origin: 'agent'
  })
  // 编出来就是这么长；只在伸出画面时收一下（给了比画面长的 durationSec）
  const placed = await deps.importAndPlaceAudio(written.path, fps, { startFrame: Math.round(startSec * fps), volume, ...(str(args.trackId) ? { trackId: str(args.trackId) } : {}) }, '配乐', 'music', { fit: 'shrink' })
  const tl = getTimeline(useEditor.getState().project)
  const musicTracks = new Set(tl.tracks.filter((t) => t.role === 'music').map((t) => t.id))
  const others = tl.clips.filter(
    (c) => musicTracks.has(c.trackId) && c.id !== placed.clipId && c.startFrame < Math.round((startSec + duration) * fps) && c.startFrame + (c.outFrame - c.inFrame) > Math.round(startSec * fps)
  ).length
  const hints = [
    ...(info.需要署名?.length ? [`用到的音色库要求署名，发布时写上：${info.需要署名.join('；')}`] : []),
    ...(others ? [`配乐轨上这段时间里还有 ${others} 段别的配乐，会叠在一起——不要的删掉（read_timeline 看 clipId）`] : []),
    ...(narration ? [`有旁白：音量给了 ${volume}（压在人声下面，可在「设置 → AI 剪辑 → 配乐」里改）`] : [])
  ]
  useEditor.getState().setStatus(`配乐「${title}」已铺到配乐轨`)
  return json({
    ok: placed.ok !== false,
    message:
      placed.ok === false
        ? String(placed.message ?? '放上时间线失败')
        : `已${composed ? '让 AI 逐音编好' : '按风格编好'}配乐「${title}」（${duration.toFixed(1)} 秒）并铺到配乐轨，曲子也存进了钢琴卷帘（AI 音乐 → 钢琴卷帘可以接着改）`,
    编法: composed ? 'AI 逐音编曲（钢琴卷帘）' : '风格模板（钢琴卷帘）',
    配乐: info,
    时间线: placed,
    音量: volume,
    钢琴卷帘曲子: { id: song.id, 曲名: title },
    提醒: [...notes, ...hints].length ? [...notes, ...hints] : undefined
  })
}
