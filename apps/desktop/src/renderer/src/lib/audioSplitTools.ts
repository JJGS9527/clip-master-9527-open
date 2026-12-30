/**
 * AI 工具 separate_audio：视频的音画分离。
 *
 * 两种对象：
 * - 素材（asset）：mode=extract_audio 把音轨导出成一条音频素材（卡点音乐 / 配乐 / 歌词对齐只认音频素材）；
 *   mode=video_only 生成一份去掉声音的视频素材；mode=both 两样都要。实现见 lib/audioSplit.ts。
 * - 时间线片段（clipIds）：keep=both 和右键「分离音频」一样，画面、声音拆成两条片段各自剪；
 *   keep=video 只要画面（声音去掉，已经分离出去的音频片段一起删）；keep=audio 只要声音（画面删掉）。
 */
import { getTimeline } from '@kb/project-schema'
import { toolEditor as useEditor } from '../store'
import type { AgentToolResult } from './agentTools'
import { splitVideoAsset } from './audioSplit'

export const AUDIO_SPLIT_TOOL_NAMES: ReadonlySet<string> = new Set(['separate_audio'])

type Raw = Record<string, unknown>

const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value) })
const fail = (message: string, extra?: Raw): AgentToolResult => json({ ok: false, message, ...(extra ?? {}) })

function findAsset(ref: string) {
  const assets = useEditor.getState().project.assets
  return (
    assets.find((item) => item.id === ref) ??
    assets.find((item) => item.name === ref) ??
    assets.find((item) => item.kind === 'video' && item.name.includes(ref)) ??
    null
  )
}

async function splitAsset(args: Raw): Promise<AgentToolResult> {
  const ref = typeof args.asset === 'string' ? args.asset.trim() : ''
  if (!ref) return fail('asset 要给视频素材的 id 或名字（list_assets kind=video 能查到）')
  const asset = findAsset(ref)
  if (!asset) {
    const videos = useEditor
      .getState()
      .project.assets.filter((item) => item.kind === 'video')
      .map((item) => `${item.id} ${item.name}`)
      .slice(0, 12)
    return fail(`素材库里没有「${ref}」`, { 有这些视频: videos })
  }
  if (asset.kind !== 'video') return fail(`「${asset.name}」是${asset.kind}，只有视频才有音画可分`)
  const mode = args.mode === 'video_only' || args.mode === 'both' ? args.mode : 'extract_audio'
  const out: Raw = { ok: true, source: { id: asset.id, name: asset.name } }
  const notes: string[] = []
  if (mode === 'extract_audio' || mode === 'both') {
    const result = await splitVideoAsset(asset.id, 'audio')
    if (!result.ok) return fail(result.message)
    out.audio = { id: result.asset.id, name: result.asset.name, durationSec: Math.round(result.asset.durationSec * 100) / 100, 复用: result.reused }
    notes.push(result.message)
  }
  if (mode === 'video_only' || mode === 'both') {
    const result = await splitVideoAsset(asset.id, 'silent')
    if (!result.ok) return fail(result.message, out.audio ? { audio: out.audio } : undefined)
    out.video = { id: result.asset.id, name: result.asset.name, 复用: result.reused }
    notes.push(result.message)
  }
  out.message = notes.join('；')
  out.next =
    mode === 'video_only'
      ? '无声视频已在素材库里：place_asset 放上时间线，或在卡点工具里点名它'
      : '音频素材已在素材库里：当卡点音乐就在 make_*_beats 的 music 里传它的 id；当配乐用 add_music_bed / place_asset（audioRole=music）'
  return json(out)
}

function splitClips(args: Raw): AgentToolResult {
  const ids = Array.isArray(args.clipIds) ? args.clipIds.filter((id): id is string => typeof id === 'string' && Boolean(id)) : []
  if (!ids.length) return fail('clipIds 要给时间线上片段的 id（read_timeline 能查到）')
  const keep = args.keep === 'video' || args.keep === 'audio' ? args.keep : 'both'
  const editor = useEditor.getState()
  const timeline = getTimeline(editor.project)
  const known = ids.filter((id) => timeline.clips.some((clip) => clip.id === id))
  const missing = ids.filter((id) => !known.includes(id))
  if (!known.length) return fail('这些片段都不在当前时间线上', { 找不到: missing.slice(0, 12) })
  if (keep !== 'both') {
    const result = editor.keepClipStreams(known, keep, timeline.id)
    return json({
      ok: result.ok,
      message: result.message,
      changed: result.changed,
      ...(keep === 'audio' ? { audioClipIds: result.audioClipIds } : {}),
      ...(missing.length ? { 找不到: missing } : {})
    })
  }
  // keep=both：逐条走右键「分离音频」（声音挪到一条音频轨，画面留在原处）
  const done: Array<{ clipId: string; audioClipId: string }> = []
  const skipped: string[] = []
  for (const id of known) {
    const before = getTimeline(useEditor.getState().project, timeline.id).clips.map((clip) => clip.id)
    useEditor.getState().selectClip(id)
    useEditor.getState().unlinkSelectedAudio()
    const after = getTimeline(useEditor.getState().project, timeline.id).clips
    const created = after.find((clip) => !before.includes(clip.id) && clip.detachedFromClipId === id)
    if (created) done.push({ clipId: id, audioClipId: created.id })
    else skipped.push(id)
  }
  return json({
    ok: done.length > 0,
    message: done.length
      ? `已分离 ${done.length} 个片段的音频（声音在单独的音频轨上，画面和声音可以各自剪）${skipped.length ? `；${skipped.length} 个没有可分离的音频或轨道锁定，跳过` : ''}`
      : '这些片段都没有可分离的音频（或者轨道锁定）',
    detached: done,
    ...(skipped.length ? { 跳过: skipped } : {}),
    ...(missing.length ? { 找不到: missing } : {})
  })
}

export async function runAudioSplitTool(name: string, args: Raw): Promise<AgentToolResult | null> {
  if (name !== 'separate_audio') return null
  if (Array.isArray(args.clipIds) && args.clipIds.length) return splitClips(args)
  return splitAsset(args)
}
