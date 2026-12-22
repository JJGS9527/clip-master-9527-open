import { clipStreamsForAsset, createId, getTimeline, insertTrackOfKind, mapTimeline, syncTimelineTracks, type Asset, type Clip, type Track } from '@kb/project-schema'
import { useEditor } from '../store'
import { useSettings } from '../store/settingsStore'
import { MUSIC_CHANNEL_SHORT, musicStyleIdOf, musicStylesOfText } from '../../../shared/musicChannel'
import type { AgentToolResult } from './agentTools'
import { ingestImported } from './ingestMedia'
import { runMusicBedTool } from './musicBedTool'

type Raw = Record<string, unknown>

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')

const r2 = (v: number): number => Math.round(v * 100) / 100

function parse(result: AgentToolResult): Raw {
  try {
    return JSON.parse(result.content) as Raw
  } catch {
    return { ok: false, message: result.content.slice(0, 300) }
  }
}

export async function findMusic(want: string): Promise<{ path: string; name: string } | string> {
  if (/^[a-zA-Z]:[\\/]/.test(want) || want.startsWith('\\\\')) return { path: want, name: want.split(/[\\/]/).pop() ?? want }
  const listing = await window.desktop.externalAssetsList('音乐').catch(() => null)
  if (!listing) return '外部资产的音乐文件夹读不了'
  const files = [...listing.loose, ...listing.groups.flatMap((g) => [...g.files, ...g.subs.flatMap((s) => s.files)])]
  const key = want.toLowerCase()
  const hit =
    files.find((f) => f.name.replace(/\.[^.]+$/, '').toLowerCase() === key) ??
    files.find((f) => f.name.toLowerCase().includes(key)) ??
    files.find((f) => f.rel.toLowerCase().includes(key))
  if (hit) return { path: hit.path, name: hit.name }
  const pure = files.filter((f) => /纯音乐/.test(f.rel)).slice(0, 12).map((f) => f.name)
  return `外部资产 → 音乐里没找到「${want}」${pure.length ? `（纯音乐里有：${pure.join('、')}）` : `（音乐文件夹：${listing.dir}）`}`
}

export async function importPath(path: string): Promise<Asset | string> {
  const had = useEditor.getState().project.assets.find((a) => a.path === path)
  if (had) return had
  const fps = useEditor.getState().project.fps
  const raw = await window.desktop.importMediaPaths([path], fps)
  let msg = ''
  const added = await ingestImported(raw, fps, useEditor.getState().addAssets, (t) => {
    msg = t
  })
  return added[0] ?? `「${path}」没导进素材库：${msg || raw.errors.join('；')}`
}

async function placeMusicBedByChannel(D: number, want: string, vol: number, fadeIn: number, fadeOut: number, notes: string[]): Promise<Raw | string> {
  const channel = useSettings.getState().ai.musicChannel
  const { importAndPlaceAudio } = await import('./agentTools')
  const styleId = musicStyleIdOf(want) || musicStylesOfText(want)[0] || ''
  const res = parse(
    await runMusicBedTool(
      {
        // 无版权音乐：原话交给渠道挑曲（认得出风格按风格，认不出当关键词）；AI 生成：只给认得出的风格 id，认不出按设置里的默认风格编
        ...(channel === 'free' ? { style: want } : styleId ? { style: styleId } : {}),
        method: 'template',
        startSec: 0,
        durationSec: D,
        volume: vol,
        fadeInSec: fadeIn,
        fadeOutSec: fadeOut,
        title: want
      },
      { importAndPlaceAudio }
    )
  )
  const label = MUSIC_CHANNEL_SHORT[channel]
  if (res.ok === false) {
    const why = `配乐没铺上（配乐渠道「${label}」）：${str(res.message)}`
    notes.push(why)
    return why
  }
  notes.push(`配乐渠道是「${label}」：「${want}」没从外部资产里找，${channel === 'free' ? '改从无版权音乐里挑了一首' : '改成按风格编曲'}`)
  const piece = (res.曲子 ?? res.钢琴卷帘曲子) as Raw | undefined
  return { 渠道: label, 曲子: str(piece?.名称) || str(piece?.曲名) || want, 音量: vol, 长度: `${r2(D)} 秒` }
}

export async function placeMusicBed(timelineId: string, D: number, want: string, vol: number, fadeIn: number, fadeOut: number, notes: string[]): Promise<Raw | string> {
  // 直接给了绝对路径 = 用户点名的文件，照用；按名字找外部资产要看配乐渠道
  const isPath = /^[a-zA-Z]:[\\/]/.test(want) || want.startsWith('\\\\')
  if (!isPath && useSettings.getState().ai.musicChannel !== 'external') return placeMusicBedByChannel(D, want, vol, fadeIn, fadeOut, notes)
  const found = await findMusic(want)
  if (typeof found === 'string') {
    notes.push(found)
    return found
  }
  const asset = await importPath(found.path)
  if (typeof asset === 'string') {
    notes.push(asset)
    return asset
  }
  const project = useEditor.getState().project
  const fps = Math.max(1, project.fps)
  const tl = getTimeline(project, timelineId)
  const ins = insertTrackOfKind(tl.tracks, 'audio')
  const tracks: Track[] = ins.tracks
  const T = Math.round(D * fps)
  const mFrames = Math.max(1, asset.durationFrames || Math.round((asset.durationSec || 0) * fps))
  const clip: Clip = {
    id: createId('clip'),
    assetId: asset.id,
    trackId: ins.track.id,
    startFrame: 0,
    inFrame: 0,
    outFrame: Math.min(mFrames, T),
    volume: vol,
    opacity: 1,
    ...clipStreamsForAsset(asset),
    hasVideo: false,
    hasAudio: true,
    audio: { speed: 1, pitch: 0, pan: 0, fadeInFrames: Math.round(fadeIn * fps), fadeOutFrames: Math.round(fadeOut * fps) }
  }
  useEditor.setState({ project: mapTimeline(project, tl.id, (item) => syncTimelineTracks({ ...item, tracks, clips: [...item.clips, clip] })) })
  if (mFrames < T) notes.push(`配乐「${found.name}」只有 ${r2(mFrames / fps)} 秒，比片子短：后面没有配乐（换一首长的，或者 fit_music）`)
  return { 文件: found.name, 音量: vol, 淡入: `${fadeIn} 秒`, 淡出: `${fadeOut} 秒`, 长度: `${r2(Math.min(mFrames, T) / fps)} 秒`, assetId: asset.id }
}
