import { createId, getTimeline, graphicSchema, insertTrackOfKind, mapTimeline, syncTimelineTracks,
  type Asset, type Clip } from '@kb/project-schema'
import { graphicRequest, registerGsDesigns, testGraphic } from '@kb/preview-engine'
import { topLayerGap } from './elementLanes'
import { playheadOf, toolEditor as useEditor } from '../store'
import { markHistory } from './history'

function frameArg(v: unknown, fallback: number, min: number): number {
  if (v === undefined) return fallback
  if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < min || v > 100000000) throw Error('帧号或时长无效')
  return v
}

export async function editGraphic(args: Record<string,unknown>) {
  const before = useEditor.getState()
  const { project } = before
  const { fps, width, height } = project
  const tl = getTimeline(project)
  const op = args.action ?? 'add'
  if (!['read', 'add', 'replace', 'test'].includes(String(op))) throw Error('请选择 add / read / replace / test')
  const prev = op === 'replace' || op === 'read' ? tl.clips.find(c => c.id === args.clipId) : undefined
  const old = prev && project.assets.find(a => a.id === prev.assetId)
  if ((op === 'replace' || op === 'read') && (!prev?.motion || !old?.graphic)) throw Error('请选择当前时间线上的程序图层')
  if (op === 'read') return { ok: true, clip: prev, name: old!.name, ...old!.graphic }
  if (prev && tl.tracks.find(t => t.id === prev.trackId)?.locked) throw Error('轨道已锁定')
  const spec = graphicSchema.parse({ ...old?.graphic, ...args })
  if (spec.inputAssetId && !project.assets.some(a=>a.id===spec.inputAssetId && (a.kind==='image'||a.kind==='video')))
    throw Error('输入必须是工程内的图片或视频素材')
  const startFrame = prev?.startFrame ?? frameArg(args.startFrame, playheadOf(before), 0)
  const durationFrames = prev?.motion?.durationFrames ?? frameArg(args.durationFrames, Math.round(3 * fps), 1)
  const name = String(args.name ?? old?.name ?? spec.mode).trim().slice(0, 90) || spec.mode
  // Replacing source never mutates a sibling copy. Retain compatible values and keyframes.
  const keep = (key: string, numeric: boolean) => {
    const type = old?.graphic?.controls.find(c => c.key === key)?.type
    return !type || ((!numeric || type === 'range') && spec.controls.some(c => c.key === key && c.type === type))
  }
  const params = Object.fromEntries(Object.entries(prev?.motion?.params ?? {}).filter(([k]) => keep(k, false)))
  const paramTracks = prev?.paramTracks && Object.fromEntries(Object.entries(prev.paramTracks).filter(([k]) => keep(k, true)))
  const request = graphicRequest(spec, params, width, height, fps, prev?.inFrame ?? 0, durationFrames)
  await testGraphic(spec, request)
  if (op === 'test') return { ok: true, width, height, mode: spec.mode }
  if (project !== useEditor.getState().project) throw Error('试绘期间工程已改变，请重新执行')
  const id = 'gpu1-' + crypto.randomUUID()
  const asset: Asset = { id: createId('asset'), name, kind: 'motion', path: 'kb-motion:' + id,
    durationFrames, durationSec: durationFrames / fps, hasAudio: false, graphic: spec }
  const gap = prev ? undefined : topLayerGap(tl, startFrame, startFrame + durationFrames)
  const lane = prev || gap ? null : insertTrackOfKind(tl.tracks, 'video')
  const clip: Clip = {
    ...(prev ?? { id: createId('clip'), startFrame, inFrame: 0, outFrame: durationFrames,
      trackId: gap?.id ?? lane!.track.id, hasVideo: true, hasAudio: false, volume: 1, opacity: 1 }),
    assetId: asset.id, motion: { id, durationFrames, params }, paramTracks
  }
  const copy = mapTimeline(project, tl.id, t => syncTimelineTracks({
    ...t, tracks: lane?.tracks ?? t.tracks,
    clips: prev ? t.clips.map(c => c.id === prev.id ? clip : c) : [...t.clips, clip]
  }))
  const unused = old && !copy.timelines.some(t => t.clips.some(c => c.assetId === old.id))
  const next = { ...copy, assets: [...project.assets.filter(a => !unused || a.id !== old?.id), asset] }
  registerGsDesigns(next)
  markHistory(prev ? '更新程序图层' : '新建程序图层')
  useEditor.setState({ project: next, selectedClipId: clip.id, selectedClipIds: [clip.id],
    selectedTrackId: clip.trackId, status: '已试绘并应用 · ' + name })
  return { ok: true, clipId: clip.id, trackId: clip.trackId, motionId: id, startFrame, durationFrames,
    controls: spec.controls.map(c => c.key) }
}
