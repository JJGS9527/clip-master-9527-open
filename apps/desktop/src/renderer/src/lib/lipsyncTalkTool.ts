/**
 * 一键 AI 对口型：make_lipsync_talk（给一篇稿子 + 一段人物视频，出一条对着稿子说话的口播视频）。
 *
 * 新建一条时间线 → 整篇配音（generate_voiceover，顺手铺字幕）→ 人物底片铺满配音长度（短了来回放 / 循环，去掉原声）
 * → AI 对口型（默认 MuseTalk，可选 LatentSync / TBDub；第一次用自动下模型）→ 对口型画面换上时间线
 * → 再合成一条「画面 + 配音」的 MP4 进素材库（带逐字时间，三维动效 风格21 的 hostVideo 直接能用，不用再转写）。
 *
 * 底层和快捷工作流「配音 → 人物画面铺满配音 → AI 对口型」是同一套接口，这里串成一个能单独调的工具。
 */
import { getTimeline, type Asset } from '@kb/project-schema'
import { previewLog } from '@kb/preview-engine'
import type { LipSyncEngine, LipSyncRegion } from '../../../shared/lipSync'
import { toolEditor as useEditor } from '../store'
import type { AgentToolResult } from './agentTools'
import { completeAssets } from './completeAsset'
import { importPath } from './mediaPlacement'

type Raw = Record<string, unknown>
export const LIPSYNC_TALK_TOOL = 'make_lipsync_talk'
export type LipsyncDeps = { runTool: (name: string, rawArgs: string) => Promise<AgentToolResult> }
const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value) })
const fail = (message: string, extra?: Raw): AgentToolResult => json({ ok: false, message, ...(extra ?? {}) })
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const parse = (r: AgentToolResult): Raw => {
  try {
    return JSON.parse(r.content) as Raw
  } catch {
    return { ok: false, message: r.content.slice(0, 300) }
  }
}

function assetByRef(ref: string): Asset | undefined {
  return useEditor.getState().project.assets.find((a) => a.id === ref || a.name === ref || a.path === ref)
}

export async function runLipsyncTalk(args: Raw, deps: LipsyncDeps): Promise<AgentToolResult> {
  const script = str(args.script).replace(/【[^】]*】/g, '').replace(/[（(][^）)]*(?:原声|静音|不配音)[^）)]*[）)]/g, '').trim()
  if (script.length < 4) return fail('script 要给稿子全文（【分镜 x】这类标记会去掉不念）')
  const ref = str(args.person)
  if (!ref) return fail('person 要给人物视频（正脸、嘴部清楚；素材 id 或文件路径），不说话的也行')
  let person = assetByRef(ref)
  if (!person && /[\\/]/.test(ref)) {
    const r = await importPath(ref)
    if (typeof r === 'string') return fail(`人物视频没导进来：${r}`)
    person = r
  }
  if (!person || person.kind !== 'video') return fail(`没有人物视频「${ref}」`)
  const engine = (['musetalk', 'latentsync', 'tbdub'].includes(str(args.engine)) ? str(args.engine) : 'musetalk') as LipSyncEngine
  const region = (str(args.region) || 'lips') as LipSyncRegion
  if (args.dryRun === true)
    return json({ ok: true, dryRun: true, message: '只是方案，工程没动', 稿子: `${script.length} 字，估计 ${Math.round(script.length / 4.6)} 秒`, 人物: person.name, 引擎: engine })

  const name = str(args.name) || `AI 对口型-${person.name.replace(/\.[^.]+$/, '')}`
  const created = useEditor.getState().createTimeline(name)
  useEditor.getState().setActiveTimeline(created.id)
  const fps = Math.max(1, useEditor.getState().project.fps)
  // ① 配音
  const tts = parse(
    await deps.runTool(
      'generate_voiceover',
      JSON.stringify({ text: script, trackId: 'auto', startFrame: 0, subtitles: args.subtitles !== false, ...(str(args.voice) ? { voice: str(args.voice) } : {}), ...(str(args.engine2) ? { engine: str(args.engine2) } : {}), ...(num(args.speed) ? { speed: num(args.speed) } : {}) })
    )
  )
  if (tts.ok === false) return fail(`配音没做成：${str(tts.message)}`, { 时间线: created.id })
  const tl = getTimeline(useEditor.getState().project, created.id)
  const voiceClip = tl.clips.find((c) => c.id === str(tts.clipId))
  const voice = voiceClip ? useEditor.getState().project.assets.find((a) => a.id === voiceClip.assetId) : undefined
  if (!voiceClip || !voice) return fail('配音没落上时间线', { 时间线: created.id })
  const D = (voiceClip.outFrame - voiceClip.inFrame) / fps
  const voiceIn = voiceClip.inFrame / fps
  // ② 人物底片铺满
  useEditor.getState().setStatus(`一键对口型：人物视频铺满 ${Math.round(D)} 秒的配音…`)
  const ext = await window.desktop.aiEvalExtend({ input: person.path, durationSec: D, mode: str(args.extend) === 'loop' ? 'loop' : 'pingpong' })
  if (!ext.ok || !ext.path) return fail(`人物视频没铺出来：${ext.message}`, { 时间线: created.id })
  const base = await importPath(ext.path)
  if (typeof base === 'string') return fail(`铺好的人物视频没导进来：${base}`)
  // ③ 对口型
  const status = await window.desktop.lipSyncStatus()
  if (engine === 'musetalk' && !status.musetalk.installed) {
    useEditor.getState().setStatus('一键对口型：第一次用，正在下载 MuseTalk 模型（约 1 GB）…')
    const dl = await window.desktop.lipSyncDownload()
    if (!dl.status.musetalk.installed) return fail(`对口型模型没下载好：${dl.message}`, { 时间线: created.id })
  }
  useEditor.getState().setStatus(`一键对口型：${engine} 正在对口型（${Math.round(D)} 秒，几分钟）…`)
  const lip = await window.desktop.lipSyncRun({
    jobId: `lipsync-talk-${Date.now().toString(36)}`,
    engine,
    videoPath: base.path,
    assetId: base.id,
    startSec: 0,
    durationSec: D,
    fps,
    audio: [{ path: voice.path, startSec: voiceIn, offsetSec: 0, durationSec: D }],
    region: engine === 'tbdub' && region === 'lips' ? 'mouth' : region,
    texture: args.texture !== false,
    colorMatch: true
  })
  if (!lip.ok) return fail(`对口型没做成：${lip.message}`, { 时间线: created.id, 引擎: engine })
  const raw = await window.desktop.importMediaPaths([lip.path], fps)
  const made = (await completeAssets(raw.assets, fps))[0]
  if (!made) return fail(`对口型出好了但导入失败：${raw.errors[0] ?? lip.path}`)
  const store = useEditor.getState()
  store.addAssets([{ ...made, name: `${name}-画面.mp4`, synthesized: 'video' }])
  // 对口型画面放上时间线（声音用配音那条）
  const vTrack = [...getTimeline(store.project, created.id).tracks].reverse().find((t) => t.kind === 'video' || t.kind === 'mixed')
  if (vTrack) store.addAssetToTrack(made.id, vTrack.id, 0, created.id)
  // ④ 画面 + 配音合成一条（带逐字时间）
  const muxed = await window.desktop.aiEvalMux({ video: lip.path, audio: voice.path, audioStartSec: voiceIn, durationSec: D })
  let talkId = ''
  let talkPath = ''
  if (muxed.ok && muxed.path) {
    const talk = await importPath(muxed.path)
    if (typeof talk !== 'string') {
      talkId = talk.id
      talkPath = talk.path
      const words = (voice.transcript?.words ?? [])
        .map((w) => ({ ...w, startMs: (Number(w.startMs) || 0) - voiceIn * 1000, endMs: (Number(w.endMs) || 0) - voiceIn * 1000 }))
        .filter((w) => w.endMs > 0 && w.startMs < D * 1000)
      if (voice.transcript && words.length) useEditor.getState().patchAssetTranscript(talk.id, { ...voice.transcript, words })
    }
  }
  previewLog.info('agent', '一键 AI 对口型', { 秒: Math.round(D), 引擎: engine, 人物: person.name })
  return json({
    ok: true,
    message: `对口型口播做好了：时间线「${name}」（${Math.round(D * 10) / 10} 秒，${engine}）${talkId ? `，带声音的成品已进素材库（${talkId}）` : ''}`,
    timelineId: created.id,
    ...(talkId ? { assetId: talkId, path: talkPath } : {}),
    画面: made.id,
    配音: { 用的模型: tts.用的模型, 秒: Math.round(D * 10) / 10 },
    下一步: talkId ? `做 AI 剪辑大测评时 make_glasses_ball_style2({ hostVideo: "${talkId}", … })；单独用就 capture_preview 看嘴型，再 export_video` : 'capture_preview 看嘴型，再 export_video'
  })
}
