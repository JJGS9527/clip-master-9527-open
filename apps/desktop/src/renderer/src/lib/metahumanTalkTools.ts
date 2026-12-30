/**
 * MetaHuman 主播（make_metahuman_talk）：用虚幻引擎里的 MetaHuman 写实数字人代替真人出镜。
 * 流程和角色主播（characterHostTools.ts）一样，只是表演和渲染交给 UE「数字人演播室」插件：
 *
 * 1. 配音：本软件的 TTS（generate_voiceover，顺手出逐字时间和字幕）；或 audioAssetId 用现成的配音；
 * 2. 出片：配音文件交给 UE 本机出片接口 —— MetaHuman Animator 从声音生成口型和表情 → Movie Render Queue 渲染
 *    → 带背景版 H.264 MP4 + 透明版 VP9 WebM（见 main/metahumanService.ts）；
 * 3. 入库、落轨：成片搬进工程缓存，带背景版当口播主画面、透明版挂在它的 matte 上；放在配音原来的位置，
 *    原来那条配音片段删掉（成片里带着同一段配音，逐字时间抄到成片上）。
 */
import { getTimeline, type Asset, type AssetTranscript } from '@kb/project-schema'
import { toolEditor as useEditor, playheadOf } from '../store'
import type { AgentToolResult } from './agentTools'
import { completeAssets } from './completeAsset'
import { toolSignal } from './toolSignal'
import {
  METAHUMAN_BODY_MOTIONS,
  METAHUMAN_SHOTS,
  type MetahumanBodyMotion,
  type MetahumanCharacter,
  type MetahumanJob,
  type MetahumanShot
} from '../../../shared/metahuman'

type Raw = Record<string, unknown>
export const METAHUMAN_TOOL_NAMES: ReadonlySet<string> = new Set(['make_metahuman_talk'])
export type MetahumanDeps = { runTool: (name: string, rawArgs: string) => Promise<AgentToolResult> }

const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value) })
const fail = (message: string, extra?: Raw): AgentToolResult => json({ ok: false, message, ...(extra ?? {}) })
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const num = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined
const parse = (r: AgentToolResult): Raw => {
  try {
    return JSON.parse(r.content) as Raw
  } catch {
    return { ok: false, message: r.content }
  }
}
const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))
const MAX_SEC = 10 * 60
const MOODS: Record<string, string> = {
  auto: 'auto', neutral: 'neutral', cheerful: 'happiness', happy: 'happiness', calm: 'neutral',
  serious: 'neutral', excited: 'excitement', sad: 'sadness', angry: 'anger', surprised: 'surprise'
}
const SHOT_LABEL: Record<MetahumanShot, string> = { close: '特写', upper: '半身', full: '全身' }

/**
 * UE 出片机位（插件 dhs_talk/stage.py）下脸大概在画面的哪里：机位离人多远、焦距、看向的高度都是定的，
 * 按 175 cm 左右身高算，风格工具按人脸取景时用。人比例差得多时会偏一点。
 */
function estimateFace(shot: MetahumanShot, W: number, H: number): { x: number; y: number; w: number; h: number } {
  const rig = { close: { dist: 165, focal: 50, center: 162 }, upper: { dist: 210, focal: 35, center: 150 }, full: { dist: 520, focal: 35, center: 92 } }[shot]
  const spanV = (rig.dist * 13.5) / rig.focal
  const spanH = spanV * (W / H)
  const top = rig.center + spanV / 2
  const faceTop = 174
  const faceBottom = 150
  const faceW = 17
  const y = Math.max(0, (top - faceTop) / spanV)
  const h = Math.min(1 - y, (faceTop - faceBottom) / spanV)
  const w = Math.min(1, faceW / spanH)
  return { x: Number((0.5 - w / 2).toFixed(3)), y: Number(y.toFixed(3)), w: Number(w.toFixed(3)), h: Number(h.toFixed(3)) }
}

function pickCharacter(list: MetahumanCharacter[], wanted: string): MetahumanCharacter | null {
  if (!wanted) return list.length === 1 ? list[0] : null
  const w = wanted.toLowerCase().replace(/^bp_/, '')
  return list.find((c) => c.path === wanted || c.name.toLowerCase() === w) ?? list.find((c) => c.name.toLowerCase().includes(w)) ?? null
}

async function waitJob(jobId: string): Promise<MetahumanJob> {
  const signal = toolSignal()
  let lastMessage = ''
  for (;;) {
    if (signal?.aborted) {
      await window.desktop.metahumanCancel(jobId)
      throw new Error('已停止')
    }
    await sleep(1500)
    const job = await window.desktop.metahumanJob(jobId)
    if ('jobId' in job) {
      if (job.message !== lastMessage) {
        lastMessage = job.message
        useEditor.getState().setStatus(`MetaHuman 主播：${Math.round(job.progress * 100)}% ${job.message}`)
      }
      if (job.finished) return job
    } else if (!job.message.includes('超时')) {
      throw new Error(job.message)
    }
  }
}

async function makeTalk(args: Raw, deps: MetahumanDeps): Promise<AgentToolResult> {
  const status = await window.desktop.metahumanStatus()
  if (!status.ok) return fail(status.message)
  const listed = await window.desktop.metahumanCharacters()
  if (!listed.ok) return fail(listed.message)
  if (args.listCharacters === true) {
    return json({ ok: true, message: `UE 里有 ${listed.characters.length} 个可用的 MetaHuman`, 角色: listed.characters.map((c) => c.name), 引擎: status.engineVersion, 工程: status.project })
  }
  if (!listed.characters.length) {
    return fail('UE 工程里没有组装好的 MetaHuman（Content/MetaHumans 下的 BP_ 蓝图）：先在 MetaHuman Creator 里做好并组装（Assemble）')
  }
  const character = pickCharacter(listed.characters, str(args.character))
  if (!character) {
    return fail(`${str(args.character) ? `没有叫「${str(args.character)}」的 MetaHuman` : 'UE 里有好几个 MetaHuman，用 character 指定一个'}`, { 可用角色: listed.characters.map((c) => c.name) })
  }
  const shot: MetahumanShot = METAHUMAN_SHOTS.includes(args.shot as MetahumanShot) ? (args.shot as MetahumanShot) : 'upper'
  const bodyMotion: MetahumanBodyMotion = METAHUMAN_BODY_MOTIONS.includes(args.bodyMotion as MetahumanBodyMotion)
    ? (args.bodyMotion as MetahumanBodyMotion)
    : 'talk'
  const mood = MOODS[str(args.mood).toLowerCase()] ?? 'auto'
  const transparent = args.transparent === true
  const state0 = useEditor.getState()
  const fps = Math.max(1, Math.round(state0.project.fps))
  const W = Math.round(state0.project.width / 2) * 2
  const H = Math.round(state0.project.height / 2) * 2
  if (W < 64 || H < 64) return fail(`工程画幅不对（${W}×${H}）：先 set_project_format`)

  // 1. 配音（顺手出逐字时间和字幕）
  const text = str(args.text)
  let audioAssetId = str(args.audioAssetId)
  let voiceClipId = ''
  let voiceReport: unknown
  if (!audioAssetId) {
    if (!text) return fail('给 text（口播文案），或者 audioAssetId（素材库里现成的配音）')
    const vo = parse(
      await deps.runTool(
        'generate_voiceover',
        JSON.stringify({
          text,
          ...(str(args.engine) ? { engine: str(args.engine) } : {}),
          ...(str(args.model) ? { model: str(args.model) } : {}),
          ...(str(args.voice) ? { voice: str(args.voice) } : {}),
          ...(num(args.speed) !== undefined ? { speed: num(args.speed) } : {}),
          ...(str(args.emotion) ? { emotion: str(args.emotion) } : {}),
          ...(str(args.instruct) ? { instruct: str(args.instruct) } : {}),
          align: true,
          subtitles: args.subtitles !== false,
          trackId: 'auto',
          ...(num(args.startSec) !== undefined ? { startFrame: Math.round((num(args.startSec) as number) * fps) } : {})
        })
      )
    )
    if (vo.ok === false) return fail(`配音没做成：${String(vo.message ?? '')}`, { 配音: vo })
    audioAssetId = str(vo.assetId)
    voiceClipId = str(vo.clipId)
    voiceReport = vo.音色
  }
  const audio = useEditor.getState().project.assets.find((a) => a.id === audioAssetId)
  if (!audio?.path) return fail(`素材库里没有音频「${audioAssetId}」`)
  if (audio.kind !== 'audio' && audio.kind !== 'video') return fail(`「${audio.name}」不是声音素材`)
  if ((audio.durationSec ?? 0) > MAX_SEC) return fail(`配音太长（${Math.round(audio.durationSec ?? 0)} 秒）：一条最多 ${MAX_SEC / 60} 分钟，分几段做`)
  let transcript: AssetTranscript | undefined = audio.transcript?.words?.length ? audio.transcript : undefined
  if (!transcript) {
    useEditor.getState().setStatus('MetaHuman 主播：转写配音（字幕和风格工具要逐字时间）…')
    const tr = await window.desktop.transcribeAsset({ assetId: audio.id, filePath: audio.path, force: false })
    if (tr.ok && tr.transcript?.words?.length) {
      useEditor.getState().patchAssetTranscript(audio.id, tr.transcript)
      transcript = tr.transcript
    }
  }

  // 2. 交给 UE 出片
  const name = (str(args.name) || `${character.name}口播-${new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '')}`).slice(0, 50)
  const bgAsset = str(args.bgAssetId) ? useEditor.getState().project.assets.find((a) => a.id === str(args.bgAssetId)) : undefined
  useEditor.getState().setStatus(`MetaHuman 主播：交给虚幻引擎出片（${character.name}，${SHOT_LABEL[shot]}）…`)
  const started = performance.now()
  const submitted = await window.desktop.metahumanSubmit({
    audioPath: audio.path,
    character: character.path,
    shot,
    width: W,
    height: H,
    fps,
    outputName: name,
    ...(/^#?[0-9a-f]{6}$/i.test(str(args.bgColor)) ? { backgroundColor: str(args.bgColor).replace(/^#?/, '#') } : {}),
    ...(bgAsset?.path && bgAsset.kind === 'image' ? { backgroundImage: bgAsset.path } : {}),
    mood,
    moodIntensity: Math.max(0, Math.min(1, num(args.moodIntensity) ?? 1)),
    bodyMotion
  })
  if (!submitted.ok) return fail(`UE 没接这个任务：${submitted.message}`)
  let job: MetahumanJob
  try {
    job = await waitJob(submitted.job.jobId)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return fail(message === '已停止' ? '已停止，UE 那边的出片也取消了' : `出片中断：${message}`)
  }
  if (job.state !== 'done') return fail(`UE 出片失败：${job.message}`)
  if (!job.alphaVideoPath || !job.videoPath) return fail(`UE 出片完成，但少了成片文件：${job.message}`)
  const renderSec = Math.round((performance.now() - started) / 1000)

  // 3. 入库、落轨
  const [opaquePath, alphaPath] = await window.desktop.metahumanAdopt([job.videoPath, job.alphaVideoPath])
  const raw = await window.desktop.importMediaPaths(transparent ? [alphaPath] : [opaquePath, alphaPath], fps)
  const imported = await completeAssets(raw.assets, fps)
  const byPath = (p: string): Asset | undefined => imported.find((a) => a.path === p)
  const alphaAsset0 = byPath(alphaPath) ?? (transparent ? imported[0] : imported[1])
  const opaqueAsset0 = transparent ? undefined : (byPath(opaquePath) ?? imported[0])
  if (!alphaAsset0 || (!transparent && !opaqueAsset0)) return fail(`成片出好了但导入失败：${raw.errors[0] ?? alphaPath}`, { 成片: transparent ? alphaPath : opaquePath })

  const st = useEditor.getState()
  const tl = getTimeline(st.project)
  const voiceClip = voiceClipId ? tl.clips.find((c) => c.id === voiceClipId) : tl.clips.find((c) => c.assetId === audio.id)
  const startSec = voiceClip ? voiceClip.startFrame / fps : (num(args.startSec) ?? playheadOf(st) / fps)
  let voiceRemoved = false
  if (voiceClip) voiceRemoved = useEditor.getState().deleteClip(voiceClip.id).ok
  const carriesTranscript = !voiceClip || voiceRemoved
  const alphaAsset: Asset = { ...alphaAsset0, alpha: true, synthesized: 'video', ...(transparent && carriesTranscript && transcript ? { transcript } : {}) }
  const hostAsset: Asset = transparent
    ? alphaAsset
    : { ...(opaqueAsset0 as Asset), synthesized: 'video', matte: { assetId: alphaAsset.id }, ...(carriesTranscript && transcript ? { transcript } : {}) }
  useEditor.getState().addAssets(transparent ? [alphaAsset] : [alphaAsset, hostAsset])
  const placed = parse(
    await deps.runTool('place_asset', JSON.stringify({ assetId: hostAsset.id, mode: 'at', startSec, ...(str(args.trackId) ? { trackId: str(args.trackId) } : {}) }))
  )
  const clipId = str(placed.clipId)
  const face = estimateFace(shot, W, H)
  if (clipId) {
    const patch: Record<string, unknown> = { face }
    if (voiceClip && (voiceClip.inFrame > 0 || voiceClip.outFrame < (hostAsset.durationFrames ?? Number.MAX_SAFE_INTEGER))) {
      patch.inFrame = voiceClip.inFrame
      patch.outFrame = Math.min(hostAsset.durationFrames ?? voiceClip.outFrame, voiceClip.outFrame)
    }
    useEditor.getState().patchClip(clipId, patch)
  }
  if (voiceClip && !voiceRemoved) useEditor.getState().setClipVolume(voiceClip.id, 0)
  const dur = job.durationSeconds || audio.durationSec || 0
  useEditor.getState().setStatus(`MetaHuman 主播出好了：${character.name}，${dur.toFixed(1)} 秒`)
  return json({
    ok: placed.ok !== false,
    message:
      `${character.name}（MetaHuman）口播出好了（${dur.toFixed(1)} 秒，UE 出片 ${renderSec} 秒）` +
      (placed.ok === false ? `，但放上时间线失败：${String(placed.message ?? '')}` : '，已放上时间线'),
    片段: clipId,
    素材: hostAsset.id,
    ...(transparent ? {} : { 透明版素材: alphaAsset.id }),
    角色: character.name,
    画面: `${W}×${H}，${fps} fps，${SHOT_LABEL[shot]}，${transparent ? '透明背景（VP9 WebM，叠在下面的画面上）' : bgAsset ? '背景图' : '纯色背景'}`,
    人脸框: { ...face, 说明: '按 UE 出片机位估算（约 175 cm 身高），已写进片段（clip.face）；人比例差得多时会偏一点' },
    配音: {
      素材: audio.id,
      ...(voiceReport ? { 音色: voiceReport } : {}),
      说明: voiceClip
        ? voiceRemoved
          ? '原来那条配音片段换成了这条 MetaHuman 视频（视频里带着同一段配音，逐字时间也在它身上），字幕照常对齐'
          : '原配音那条静音了（删不掉：轨道锁着？），逐字时间留在配音上'
        : '用的是现成音频（时间线上原来没有它）'
    },
    抓帧: { timesSec: [0.6, dur / 2, Math.max(0.6, dur - 0.6)].map((x) => Number((startSec + x).toFixed(2))), 看什么: '人在画面里、嘴跟着说话、声音和口型对得上' },
    下一步: transparent
      ? '透明背景：下面要垫画面。要包装就把「片段」当 clipId 传给剪辑风格工具'
      : '这条片段就是口播主画面（和真人口播素材一样用）：要包装就把「片段」当 clipId 传给剪辑风格工具（例如 make_talk_cards）；它自带逐字时间和现成透明版（抠像直接用，不跑人像模型）。别对它跑 auto_rough_cut（合成配音没有气口可剪）',
    怎么改: '再调一次 make_metahuman_talk：换 character / shot / mood / bodyMotion / bgColor / bgAssetId / transparent；同一段配音重出传 audioAssetId（不用再配一遍）'
  })
}

/** agentTools 分派进来：不是这组工具返回 null */
export async function runMetahumanTool(name: string, args: Raw, deps: MetahumanDeps): Promise<AgentToolResult | null> {
  if (!METAHUMAN_TOOL_NAMES.has(name)) return null
  try {
    return await makeTalk(args, deps)
  } catch (error) {
    return fail(`MetaHuman 主播出错：${error instanceof Error ? error.message : String(error)}`)
  }
}
