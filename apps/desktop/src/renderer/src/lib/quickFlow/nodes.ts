/**
 * 快捷工作流每种节点怎么执行：程序步骤直接调现有工具（runAgentTool，和 AI 对话里同一个入口、一步撤销），
 * AI 步骤拼一段请求、带上技能，交给 AI 对话跑一轮（runScripted），AI 做完调 finish_flow_step 交回结果。
 */
import { clipEndFrame, getTimeline, type Asset, type Clip } from '@kb/project-schema'
import { NODE_SPECS, type QfBatch, type QfFlow, type QfNode, type QfTask } from '../../../../shared/quickFlow'
import { parseStyleRef, styleCap, QF_STYLE_SKILL_BY_SLUG } from '../../../../shared/quickFlowStyles'
import type { LipSyncAudioPart, LipSyncEngine, LipSyncRegion } from '../../../../shared/lipSync'
import { useEditor } from '../../store'
import { useAgent } from '../../store/agentStore'
import { revealTimeline } from '../../layout/flexLayout'
import { completeAssets } from '../completeAsset'
import { runAgentTool } from '../agentTools'
import { parse } from '../editContext'
import { isExperimentalOn } from '../experimental'
import { beginFlowStep, lastSavedArticle, resetArticleState, setFlowSource, takeFlowStepResult } from './quickFlowTools'
import { looksLikeScript } from './plan'

type Raw = Record<string, unknown>
export type NodeRun = { batch: QfBatch; flow: QfFlow; task: QfTask; node: QfNode; index: number; total: number; redo?: string }
export type NodeOut = { message: string; skipped?: boolean; review?: QfTask['ctx']['review'] }

export class FlowStopped extends Error {
  constructor() {
    super('已停止')
  }
}

const str = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '')
const num = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : d)
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

async function call(name: string, args: Raw): Promise<Raw> {
  const res = await runAgentTool(name, JSON.stringify(args), { channel: 'agent' })
  return parse(res)
}
function must(r: Raw, what: string): Raw {
  if (r.ok === false) throw new Error(`${what}：${str(r.message) || '没做成'}`)
  return r
}

const project = (): ReturnType<typeof useEditor.getState>['project'] => useEditor.getState().project
const assetOf = (id?: string): Asset | undefined => (id ? project().assets.find((a) => a.id === id) : undefined)
const fpsOf = (): number => Math.max(1, project().fps)

// ── 时间线 ───────────────────────────────────────────────────────────

/** 这条任务的时间线：第一次用时建（同名时间线已经有东西就加序号），之后都切回它 */
export function taskTimeline(task: QfTask): string {
  const st = useEditor.getState()
  let id = task.ctx.timelineId
  if (!id || !st.project.timelines.some((t) => t.id === id)) {
    let name = task.name
    for (let k = 2; k < 50; k += 1) {
      const same = st.project.timelines.find((t) => t.name === name)
      if (!same || same.clips.length === 0) break
      name = `${task.name}-${k}`
    }
    id = st.ensureTimelineByName(name).id
    task.ctx.timelineId = id
  }
  if (useEditor.getState().project.activeTimelineId !== id) {
    useEditor.getState().setActiveTimeline(id)
    const tl = useEditor.getState().project.timelines.find((t) => t.id === id)
    if (tl) revealTimeline({ id: tl.id, name: tl.name })
  }
  return id
}

const clipsOf = (timelineId: string): Clip[] => getTimeline(project(), timelineId).clips
const clipIds = (timelineId: string): Set<string> => new Set(clipsOf(timelineId).map((c) => c.id))
/** 调一个工具前后多出来的片段 */
function newClips(timelineId: string, before: Set<string>): Clip[] {
  return clipsOf(timelineId).filter((c) => !before.has(c.id))
}
const isCaptionClip = (c: Clip): boolean => Boolean(c.subtitle) || assetOf(c.assetId)?.kind === 'subtitle'

async function waitTranscript(assetId: string, maxMs = 45 * 60_000): Promise<boolean> {
  const t0 = Date.now()
  while (Date.now() - t0 < maxMs) {
    if (assetOf(assetId)?.transcript?.words?.length) return true
    await sleep(1500)
  }
  return false
}

function transcriptText(assetId: string): string {
  const t = assetOf(assetId)?.transcript
  if (!t) return ''
  const segs = (t.segments ?? []).map((s) => s.text.trim()).filter(Boolean)
  return segs.length ? segs.join('\n') : (t.words ?? []).map((w) => w.word).join('')
}

// ── AI 步骤 ──────────────────────────────────────────────────────────

let stylesCache: Map<string, { skill: string; styles: Map<string, string> }> | null = null
async function styleNames(): Promise<Map<string, { skill: string; styles: Map<string, string> }>> {
  if (stylesCache) return stylesCache
  const list = await window.desktop.skillPreviewList().catch(() => null)
  const map = new Map<string, { skill: string; styles: Map<string, string> }>()
  for (const item of list?.items ?? []) map.set(item.slug, { skill: item.slug, styles: new Map((item.styles ?? []).map((s) => [s.id, s.name])) })
  stylesCache = map
  return map
}

/**
 * 交给 AI 跑一轮：消息开头「【快捷工作流】」（agentToolSubset 据此带上 finish_flow_step），带上技能，
 * 每条任务用同一个会话（上下文接得上）。AI 没调 finish_flow_step 就按这一轮的收尾判断；轮数用完再催一次。
 */
async function ai(run: NodeRun, skillSlug: string | null, body: string, opts: { wantText?: boolean } = {}): Promise<{ ok: boolean; summary: string; text?: string }> {
  const spec = NODE_SPECS[run.node.kind]
  const tl = getTimeline(project(), taskTimeline(run.task))
  const head = `【快捷工作流】「${run.flow.name}」第 ${run.index + 1}/${run.total} 条「${run.task.name}」· ${spec.label}`
  const rules = [
    `只处理时间线「${tl.name}」，不要动别的时间线；不要导出（导出是工作流最后一步）；这一批已经批准过，不用停下来问我。`,
    `做完调 finish_flow_step 交回：ok、一句话 summary${opts.wantText ? '、text（定稿全文，纯文字）' : ''}。做不成就 ok:false 并写明原因。`
  ]
  const text = [head, body.trim(), run.redo ? `上次做完后用户的意见（照着改）：${run.redo}` : '', ...rules].filter(Boolean).join('\n\n')
  beginFlowStep()
  const agent = useAgent.getState()
  if (agent.run.running) throw new Error('AI 对话正在忙（有一轮还没结束），等它停了再继续')
  let out = await agent.runScripted({ text, title: `[${run.flow.name}] ${run.task.name}`, skillSlug, chatId: run.task.ctx.chatId })
  if (!out) throw new Error('AI 对话正在忙，没发出去')
  run.task.ctx.chatId = out.chatId
  if (out.aborted) throw new FlowStopped()
  let r = takeFlowStepResult()
  if (!r && out.exhausted) {
    beginFlowStep()
    out = (await useAgent.getState().runScripted({ text: `【快捷工作流】继续把「${spec.label}」这一步做完，做完调 finish_flow_step。`, title: '', chatId: out.chatId })) ?? out
    if (out.aborted) throw new FlowStopped()
    r = takeFlowStepResult()
  }
  if (r) {
    if (!r.ok) throw new Error(r.summary)
    return r
  }
  if (!out.ok) throw new Error(out.content.slice(0, 300) || 'AI 没做完这一步')
  return { ok: true, summary: out.content.replace(/\s+/g, ' ').slice(0, 200) || '做完了' }
}

const s = (run: NodeRun, key: string): unknown => run.node.settings[key]
const extraOf = (run: NodeRun): string => (str(s(run, 'extra')).trim() ? `补充要求：${str(s(run, 'extra')).trim()}` : '')
const enabledKinds = (run: NodeRun): Set<string> => new Set(run.flow.nodes.filter((n) => n.enabled).map((n) => n.kind))
const assetNames = (ids: string[]): string => ids.map((id) => assetOf(id)?.name).filter(Boolean).slice(0, 30).join('、')
const folderName = (run: NodeRun): string => (run.task.folderId ? project().folders?.find((f) => f.id === run.task.folderId)?.name ?? '' : '')

/** 工作流里选的风格（风格节点的设置） */
function chosenStyle(flow: QfFlow): { slug: string; styleId: string } | null {
  const node = flow.nodes.find((n) => n.kind === 'style' && n.enabled)
  return node ? parseStyleRef(str(node.settings.style)) : null
}
export function styleSelfVoices(flow: QfFlow): boolean {
  const ref = chosenStyle(flow)
  return Boolean(ref && styleCap(ref.slug, ref.styleId)?.selfVoice)
}

// ── 对口型 ───────────────────────────────────────────────────────────

async function lipSync(run: NodeRun): Promise<NodeOut> {
  const tlId = taskTimeline(run.task)
  const fps = fpsOf()
  const person = clipsOf(tlId).find((c) => c.id === run.task.ctx.personClipId) ?? clipsOf(tlId).find((c) => c.hasVideo && assetOf(c.assetId)?.kind === 'video')
  const asset = person ? assetOf(person.assetId) : undefined
  if (!person || !asset) throw new Error('时间线上没有人物画面')
  const voices = clipsOf(tlId).filter((c) => c.hasAudio && !c.hasVideo && assetOf(c.assetId)?.kind === 'audio' && (c.id === run.task.ctx.voiceClipId || assetOf(c.assetId)?.transcript?.words?.length))
  const engine = (str(s(run, 'engine')) || 'musetalk') as LipSyncEngine
  const region = (str(s(run, 'region')) || 'lips') as LipSyncRegion
  const status = await window.desktop.lipSyncStatus()
  if (engine === 'musetalk' && !status.musetalk.installed) {
    useEditor.getState().setStatus('快捷工作流：第一次用 AI 对口型，正在下载 MuseTalk 模型（约 1 GB）…')
    const dl = await window.desktop.lipSyncDownload()
    if (!dl.status.musetalk.installed) throw new Error(`对口型模型没下载好：${dl.message}`)
  }
  const lenFrames = person.outFrame - person.inFrame
  const vs = person.startFrame
  const ve = vs + lenFrames
  const audio: LipSyncAudioPart[] = []
  for (const v of voices) {
    const va = assetOf(v.assetId)
    if (!va) continue
    const as = v.startFrame
    const ae = as + (v.outFrame - v.inFrame)
    const ov0 = Math.max(vs, as)
    const ov1 = Math.min(ve, ae)
    if (ov1 <= ov0) continue
    audio.push({ path: va.path, startSec: (v.inFrame + (ov0 - as)) / fps, offsetSec: (ov0 - vs) / fps, durationSec: (ov1 - ov0) / fps })
  }
  if (!audio.length) throw new Error('人物画面那段时间里没有配音')
  const result = await window.desktop.lipSyncRun({
    jobId: `qf-lipsync-${Date.now().toString(36)}`,
    engine,
    videoPath: asset.path,
    assetId: asset.id,
    startSec: person.inFrame / fps,
    durationSec: lenFrames / fps,
    fps,
    audio,
    region: engine === 'tbdub' && region === 'lips' ? 'mouth' : region,
    texture: s(run, 'texture') !== false,
    colorMatch: true
  })
  if (!result.ok) throw new Error(result.message)
  const raw = await window.desktop.importMediaPaths([result.path], fps)
  const made = (await completeAssets(raw.assets, fps))[0]
  if (!made) throw new Error(`对口型出好了但导入失败：${raw.errors[0] ?? result.path}`)
  const store = useEditor.getState()
  store.addAssets([{ ...made, name: `${asset.name.replace(/\.[^.]+$/, '')}-对口型.mp4`, synthesized: 'video' }])
  store.patchClip(person.id, { assetId: made.id, inFrame: 0, outFrame: Math.min(lenFrames, made.durationFrames || lenFrames), hasAudio: false }, tlId)
  return { message: result.message }
}

// ── 程序步骤 ─────────────────────────────────────────────────────────

async function doImport(run: NodeRun): Promise<NodeOut> {
  const aspect = str(s(run, 'aspect'))
  if (aspect && aspect !== 'keep' && run.index === 0) must(await call('set_project_format', { preset: aspect }), '改画幅')
  const tlId = taskTimeline(run.task)
  const main = run.flow.scenario === 'talk' || (run.flow.scenario === 'remake' && run.flow.tail === 'lipsync') ? run.task.roles.main : undefined
  if (!main) return { message: `时间线「${getTimeline(project(), tlId).name}」准备好了` }
  const placed = clipsOf(tlId).find((c) => c.assetId === main)
  if (placed) {
    run.task.ctx.mainClipId = placed.id
    return { message: '主素材已经在时间线上' }
  }
  const before = clipIds(tlId)
  must(await call('place_asset', { assetId: main, mode: 'at', startSec: 0, timelineName: getTimeline(project(), tlId).name }), '主素材上轨')
  const added = newClips(tlId, before).find((c) => c.assetId === main && c.hasVideo) ?? newClips(tlId, before)[0]
  if (!added) throw new Error('主素材没放上时间线')
  run.task.ctx.mainClipId = added.id
  if (run.flow.scenario === 'remake') run.task.ctx.personClipId = added.id
  return { message: `「${assetOf(main)?.name ?? ''}」放上了时间线` }
}

async function doTranscribe(run: NodeRun): Promise<NodeOut> {
  const main = run.task.roles.main
  if (!main) throw new Error('这条任务没有主素材（任务表里给它指一个）')
  if (!assetOf(main)?.transcript?.words?.length || s(run, 'force') === true) {
    must(await call('transcribe_media', { assetId: main, force: s(run, 'force') === true }), '转写')
    if (!(await waitTranscript(main))) throw new Error('转写一直没出结果')
  }
  const chars = transcriptText(main).replace(/\s/g, '').length
  // 几乎没说话：后面剪口误、落字幕、写文章都没法做，早点停下来说清楚（不白花 AI 的 token）
  if (chars < 10) throw new Error(`主素材「${assetOf(main)?.name ?? ''}」里几乎没有人声（转写只有 ${chars} 个字）：换一段有人说话的视频，或者改用「真人无声口播」`)
  return { message: `转写好了：${chars} 字` }
}

async function doTerms(run: NodeRun): Promise<NodeOut> {
  const entries = str(s(run, 'entries'))
    .split(/\n+/)
    .map((line) => line.split('='))
    .filter((p) => p.length === 2 && p[0].trim() && p[1].trim())
    .map(([from, to]) => ({ from: from.split(/[,，]/).map((x) => x.trim()).filter(Boolean), to: to.trim() }))
  if (!entries.length) return { message: '词表是空的，跳过', skipped: true }
  must(await call('term_dictionary', { action: 'add', entries }), '加词表')
  must(await call('term_dictionary', { action: 'apply', dryRun: false, scope: 'all' }), '套用词表')
  return { message: `按词表改了专名（${entries.length} 条）` }
}

async function doSource(run: NodeRun): Promise<NodeOut> {
  const t = run.task
  if (t.link) {
    const r = must(await call('read_video', { url: t.link, maxMinutes: num(s(run, 'maxMinutes'), 30), maxChars: 40000 }), '读视频')
    const text = str(r['文字'])
    if (!text.trim()) throw new Error(`这条视频没读到文字：${str(r['文字来源']) || str(r.message)}`)
    t.ctx.sourceText = text
    if (str(r['标题']) && /^链接 \d+$/.test(t.name)) t.name = str(r['标题']).replace(/[\\/:*?"<>|#]+/g, ' ').trim().slice(0, 40) || t.name
    setFlowSource({ text, title: str(r['标题']), author: str(r['作者或频道']), url: str(r['链接']) || t.link })
    return { message: `读到 ${text.length} 字（${str(r['文字来源']) || '字幕'}）` }
  }
  const main = t.roles.main
  if (!main) throw new Error('这条任务没有要取文字的视频')
  if (!assetOf(main)?.transcript?.words?.length) {
    must(await call('transcribe_media', { assetId: main }), '转写')
    if (!(await waitTranscript(main))) throw new Error('转写一直没出结果')
  }
  const text = transcriptText(main)
  if (text.replace(/\s/g, '').length < 30) throw new Error(`「${assetOf(main)?.name ?? ''}」里说的话太少（转写只有 ${text.replace(/\s/g, '').length} 个字），写不成文章`)
  t.ctx.sourceText = text
  setFlowSource({ text, title: assetOf(main)?.name.replace(/\.[^.]+$/, '') ?? t.name, assetId: main })
  return { message: `转写好了：${text.length} 字` }
}

async function doSubtitles(run: NodeRun): Promise<NodeOut> {
  const tlId = taskTimeline(run.task)
  if (clipsOf(tlId).some(isCaptionClip)) return { message: '时间线上已经有字幕了', skipped: true }
  const main = clipsOf(tlId).find((c) => c.assetId === run.task.roles.main) ?? clipsOf(tlId).find((c) => c.id === run.task.ctx.voiceClipId)
  if (!main) throw new Error('时间线上找不到要落字幕的口播或配音')
  const r = must(await call('add_subtitles_from_transcript', { clipId: main.id, maxChars: num(s(run, 'maxChars'), 11) }), '落字幕')
  return { message: str(r.message) || '字幕落好了' }
}

async function doPresenterFit(run: NodeRun): Promise<NodeOut> {
  const tlId = taskTimeline(run.task)
  const fps = fpsOf()
  const voice = clipsOf(tlId).find((c) => c.id === run.task.ctx.voiceClipId)
  if (!voice) throw new Error('还没有配音：「人物画面铺满配音」要放在「配音」后面')
  const target = (clipEndFrame(voice) - voice.startFrame) / fps
  const existing = clipsOf(tlId).find((c) => c.id === run.task.ctx.personClipId)
  const src = existing ? assetOf(existing.assetId) : assetOf(run.task.roles.person ?? run.task.roles.main)
  if (!src || src.kind !== 'video') throw new Error('这条任务没有人物视频（任务表里给它指一个）')
  const startSec = existing ? existing.inFrame / fps : 0
  const durationSec = existing ? (existing.outFrame - existing.inFrame) / fps : src.durationSec ?? 0
  const fit = await window.desktop.quickFlowFitPresenter({ videoPath: src.path, startSec, durationSec, targetSec: target, mode: str(s(run, 'mode')) === 'loop' ? 'loop' : 'pingpong', fps })
  if (!fit.ok || !fit.path) throw new Error(fit.message)
  const raw = await window.desktop.importMediaPaths([fit.path], fps)
  const made = (await completeAssets(raw.assets, fps))[0]
  if (!made) throw new Error(`人物画面做好了但导入失败：${raw.errors[0] ?? fit.path}`)
  useEditor.getState().addAssets([{ ...made, name: `${src.name.replace(/\.[^.]+$/, '')}-铺满配音.mp4` }])
  if (existing) useEditor.getState().deleteClip(existing.id)
  const before = clipIds(tlId)
  must(await call('place_asset', { assetId: made.id, mode: 'at', startSec: voice.startFrame / fps, timelineName: getTimeline(project(), tlId).name }), '人物画面上轨')
  const added = newClips(tlId, before).find((c) => c.assetId === made.id && c.hasVideo)
  if (!added) throw new Error('人物画面没放上时间线')
  run.task.ctx.personClipId = added.id
  return { message: fit.message }
}

const VOICE_CODE_RE = /\b[vbcs]-[\w-]{3,}\b/

/** 克隆画面里这个人的声音：人物素材自带的声音，没有就用文件夹里第一段音频 */
async function cloneVoice(run: NodeRun): Promise<string> {
  const ids = [run.task.roles.person, run.task.roles.main, ...run.task.roles.broll].filter(Boolean) as string[]
  const src = ids.map(assetOf).find((a) => a && a.hasAudio) ?? (run.task.folderId ? project().assets.find((a) => a.kind === 'audio' && a.folderId === run.task.folderId) : undefined)
  if (!src) throw new Error('要克隆声音，但人物视频没有声音、文件夹里也没有录音')
  const r = must(await call('clone_voice', { assetId: src.id, name: `${run.task.name}的声音`, save: true }), '克隆音色')
  const code = JSON.stringify(r).match(VOICE_CODE_RE)?.[0]
  if (!code) throw new Error('克隆好了但没拿到音色编号')
  return code
}

async function doVoice(run: NodeRun): Promise<NodeOut> {
  if (styleSelfVoices(run.flow)) return { message: '选的风格自己会配音，这一步交给风格', skipped: true }
  const text = (run.task.ctx.scriptText ?? '').trim()
  if (!text) throw new Error('还没有定稿：「配音」前面要有「文稿」或「文章重制版」')
  const tlId = taskTimeline(run.task)
  const voice = s(run, 'clone') === true ? await cloneVoice(run) : str(s(run, 'voice'))
  const before = clipIds(tlId)
  const lang = str(s(run, 'language'))
  const r = must(
    await call('generate_voiceover', {
      text,
      ...(voice ? { voice } : {}),
      speed: num(s(run, 'speed'), 1),
      ...(num(s(run, 'pitch'), 0) ? { pitch: num(s(run, 'pitch'), 0) } : {}),
      ...(lang && lang !== 'auto' ? { language: lang } : {}),
      trackId: 'auto',
      startFrame: 0,
      subtitles: s(run, 'subtitles') !== false
    }),
    '配音'
  )
  const clip = newClips(tlId, before).find((c) => c.hasAudio && !c.hasVideo && assetOf(c.assetId)?.kind === 'audio')
  if (!clip) throw new Error('配音生成了但没放上这条时间线')
  run.task.ctx.voiceClipId = clip.id
  const sec = (clipEndFrame(clip) - clip.startFrame) / fpsOf()
  return { message: `配音 ${sec.toFixed(1)} 秒${str(r['音色']) ? `，${str((r['音色'] as Raw)?.['回复里写'] ?? '')}` : ''}`, review: { title: '配音', text } }
}

async function doCharacter(run: NodeRun): Promise<NodeOut> {
  const text = (run.task.ctx.scriptText ?? '').trim()
  if (!text) throw new Error('还没有定稿：「角色出镜」前面要有「文稿」')
  const tlId = taskTimeline(run.task)
  const who = str(s(run, 'character')) || 'orange'
  const voice = str(s(run, 'voice'))
  const speed = num(s(run, 'speed'), 1)
  const before = clipIds(tlId)
  if (who === 'icecube') {
    if (!isExperimentalOn('iceCube')) throw new Error('Blender 方块人要先在「设置 → 实验功能」里打开「方块人口播」')
    must(await call('make_icecube_talk', { text, ...(voice ? { voice } : {}), speed }), 'Blender 方块人出镜')
  } else if (who === 'metahuman') {
    must(await call('make_metahuman_talk', { text, ...(voice ? { voice } : {}), speed }), 'MetaHuman 出镜')
  } else if (who === 'avatar') {
    must(await call('make_avatar_host', { text, ...(voice ? { voice } : {}), speed }), '头像小窗主播')
  } else {
    must(
      await call('make_character_talk', {
        text,
        character: who,
        ...(voice ? { voice } : {}),
        speed,
        mood: str(s(run, 'mood')) || 'cheerful',
        ...(who.startsWith('block') ? { shot: str(s(run, 'shot')) || 'upper' } : {}),
        position: str(s(run, 'position')) || 'center',
        subtitles: true,
        startSec: 0
      }),
      '角色出镜'
    )
  }
  const added = newClips(tlId, before)
  const video = added.find((c) => c.hasVideo && assetOf(c.assetId)?.kind === 'video')
  if (!video) throw new Error('角色视频没放上这条时间线')
  run.task.ctx.personClipId = video.id
  const voiceClip = added.find((c) => c.hasAudio && !c.hasVideo)
  if (voiceClip) run.task.ctx.voiceClipId = voiceClip.id
  return { message: `${who} 出镜做好了（${((clipEndFrame(video) - video.startFrame) / fpsOf()).toFixed(1)} 秒）` }
}

async function doGrade(run: NodeRun): Promise<NodeOut> {
  const tlId = taskTimeline(run.task)
  if (!clipsOf(tlId).some((c) => c.hasVideo && assetOf(c.assetId)?.kind === 'video')) return { message: '时间线上没有视频画面，不用调色', skipped: true }
  const r = must(await call('auto_grade', { strength: num(s(run, 'strength'), 0.9) }), '调色')
  return { message: str(r.message) || '调好色了' }
}

async function doMusic(run: NodeRun): Promise<NodeOut> {
  const tlId = taskTimeline(run.task)
  const volume = num(s(run, 'volume'), 0.2)
  if (run.task.roles.music) {
    must(await call('place_asset', { assetId: run.task.roles.music, audioRole: 'music', volume, mode: 'at', startSec: 0, fit: true, timelineName: getTimeline(project(), tlId).name }), '配乐上轨')
    return { message: `用了文件夹里的配乐「${assetOf(run.task.roles.music)?.name ?? ''}」` }
  }
  const style = str(s(run, 'style'))
  const r = must(await call('add_music_bed', { ...(style && style !== 'auto' ? { style } : {}), volume, method: str(s(run, 'method')) || 'template', topic: run.task.name }), '配乐')
  return { message: str(r.message) || '配乐铺好了' }
}

async function doExport(run: NodeRun): Promise<NodeOut> {
  const tlId = taskTimeline(run.task)
  const stem = (str(s(run, 'naming')) === 'name' ? run.task.name : `${String(run.index + 1).padStart(2, '0')}-${run.task.name}`).replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 30)
  must(await call('rename_timeline', { name: stem, timelineId: tlId }), '改名')
  const kinds = enabledKinds(run)
  const r = must(
    await call('export_video', {
      timelineIds: [tlId],
      loudness: num(s(run, 'loudness'), -14),
      encoder: str(s(run, 'encoder')) || 'nvenc',
      skipVerify: true,
      ...(kinds.has('cover') ? {} : { skipCover: true })
    }),
    '导出'
  )
  const path = JSON.stringify(r).match(/[A-Za-z]:\\\\[^"]+?\.(mp4|mov|webm)/i)?.[0]?.replace(/\\\\/g, '\\')
  if (path) run.task.ctx.exportPath = path
  return { message: path ? `导出好了：${path}` : str(r.message) || '导出好了' }
}

// ── AI 节点 ──────────────────────────────────────────────────────────

// 气口：剪完一律留 10 帧（约 0.33 秒）；挡位只管多长的停顿才算拖沓（auto_rough_cut 的 pace），正常换气不剪
const LEVEL: Record<string, string> = {
  tight: '剪得紧（auto_rough_cut 用 pace:"tight"：句间停顿超过 0.45 秒才剪，剪完留 10 帧）',
  medium: '适中（pace:"natural"：句间停顿超过 0.7 秒才剪，剪完留 10 帧；正常换气不剪）',
  long: '只剪长停顿（pace:"relaxed"：句间停顿超过 0.9 秒才剪，剪完留 10 帧）'
}
const TONE: Record<string, string> = { talk: '口语、像聊天', pro: '专业、干练', fun: '轻松、有梗', serious: '严肃、克制' }
/**
 * 批量跑没人守着：web_search / read_article 会把网页原文带进对话，之后联网、导出类工具要弹框等用户点同意（agentTaint.ts 的确认闸门，防网页里藏指令），
 * 一批就卡在那个框上。查资料改用 research_topic / research_brief（同样能查到出处，不触发闸门）。闸门本身不绕过。
 */
const NO_WEB_READ = '查资料只用 research_topic / research_brief，不要用 web_search、read_article（批量跑没人守着，读网页原文之后的核对会弹框等用户确认，整批会卡住）。'
const GENRE: Record<string, string> = { longform: '深度长文（公众号、专栏）', script: '口播稿（直接拿去配音）', news: '资讯稿（新闻体，倒金字塔）', digest: '精华摘要（要点清单 + 一段总结）' }

async function doCleanup(run: NodeRun): Promise<NodeOut> {
  const main = assetOf(run.task.roles.main)
  const ref = (run.task.text ?? '').trim()
  const body = [
    `用技能「口播语音清理」把这条时间线上的口播（素材「${main?.name ?? ''}」）剪干净：${s(run, 'retakes') !== false ? '删口误、重说、残句；' : '口误重说不动；'}气口${LEVEL[str(s(run, 'level'))] ?? LEVEL.medium}。`,
    ref ? `参考文稿（转写里听错的专名、术语按它改，用 term_dictionary 改转写和字幕）：\n${ref.slice(0, 8000)}` : '',
    '只剪语音，不加字幕、不加包装。',
    extraOf(run)
  ].join('\n')
  const r = await ai(run, 'koubo-cleanup', body)
  return { message: r.summary }
}

async function doRestructure(run: NodeRun): Promise<NodeOut> {
  const target = num(s(run, 'targetSec'), 0)
  const body = [
    `用技能「结构重排与钩子前置」调整这条口播的顺序：${s(run, 'hook') !== false ? '把最抓人的一句提到开头三秒；' : ''}${target > 0 ? `压到 ${target} 秒左右；` : ''}按话题归组，结论先行。`,
    extraOf(run)
  ].join('\n')
  const r = await ai(run, 'koubo-restructure', body)
  return { message: r.summary }
}

async function doScript(run: NodeRun): Promise<NodeOut> {
  const given = (run.task.text ?? '').trim()
  let mode = str(s(run, 'mode')) || 'auto'
  if (mode === 'auto') mode = given && looksLikeScript(given) ? 'asis' : 'write'
  if (mode === 'asis') {
    if (!given) throw new Error('「原样用」但这条任务没有文稿：在任务表里把文稿贴进去')
    run.task.ctx.scriptText = given
    return { message: `原样用给的文稿（${given.length} 字）`, review: { title: '文稿', text: given } }
  }
  const target = num(s(run, 'targetSec'), 60)
  const tone = TONE[str(s(run, 'tone'))] ?? TONE.talk
  const body =
    mode === 'polish'
      ? [`用技能「口播文案与分镜」润色下面这篇口播稿：保留原意和说话人的语气，改得更顺口、信息更清楚，长句拆短；语气${tone}。不要加原文没有的承诺和数据。`, given ? `原稿：\n${given}` : `（没有原稿，按选题「${run.task.name}」写一篇）`, extraOf(run)].join('\n')
      : [
        `用技能「口播文案与分镜」写一篇口播稿。选题 / 要求：${given || run.task.name}`,
        `目标 ${target} 秒（按 3–4 字 / 秒算），语气${tone}，开头三秒要抓人，每句 15 字左右，用「你」不用「大家」。`,
        s(run, 'research') !== false ? `先 research_brief 查资料，写完 verify_facts 核对数字和引语、check_originality 查重。${NO_WEB_READ}` : '不用查资料，但不要编数字。',
        '不配音、不改时间线。',
        extraOf(run)
      ].join('\n')
  const r = await ai(run, 'koubo-copy', body, { wantText: true })
  const text = (r.text ?? '').trim()
  if (!text) throw new Error('AI 没交回定稿全文')
  run.task.ctx.scriptText = text.replace(/\s*\[S\d+(?:[,，]\s*S?\d+)*\]/g, '')
  return { message: `${r.summary}（${run.task.ctx.scriptText.length} 字）`, review: { title: '文稿', text: run.task.ctx.scriptText } }
}

async function doArticle(run: NodeRun): Promise<NodeOut> {
  const src = run.task.ctx.sourceText ?? ''
  if (!src.trim()) throw new Error('还没有原文：「文章重制版」前面要有「取文字」')
  const genre = str(s(run, 'genre')) || 'longform'
  const own = s(run, 'own') === true
  const body = [
    `用技能「文章重制版」把这条视频改写成一篇新文章，文体：${GENRE[genre] ?? GENRE.longform}${genre === 'script' ? `，${num(s(run, 'targetSec'), 90)} 秒左右（按 3–4 字 / 秒）` : ''}。`,
    `原文已经取好了（${src.length} 字）：tidy_transcript 不传 text / assetId 就用它。按技能的四步走：校对稿 → 核对事实 → 按文体重写 → 查重（check_originality 和原文比）。`,
    str(s(run, 'glossary')).trim() ? `tidy_transcript 的 glossary 传这张专名表（转写里同音的错字按它改）：\n${str(s(run, 'glossary')).trim()}` : '',
    NO_WEB_READ,
    run.task.link ? `原视频链接：${run.task.link}` : '',
    own ? '原视频是用户自己的，save_article 的 source 写 own:true（不写出处）。' : '原视频不是用户自己的：save_article 的 source 写全（标题、作者、链接），文末自动注明出处。',
    s(run, 'docx') === false ? 'save_article 传 docx:false。' : '',
    genre === 'script' ? 'save_article 要给 script（口播稿全文）；finish_flow_step 的 text 也交口播稿全文。' : 'finish_flow_step 的 text 交新文章正文。',
    extraOf(run)
  ].filter(Boolean).join('\n')
  // 上一条任务的校对稿 / 存下的文章不能串到这一条
  resetArticleState()
  const r = await ai(run, 'article-remake', body, { wantText: true })
  const saved = lastSavedArticle()
  if (!saved) throw new Error('AI 没把文章存下来（没调 save_article）')
  run.task.ctx.articleDir = saved.dir
  const text = ((genre === 'script' ? (saved.script ?? r.text) : (r.text ?? saved.body)) ?? '').trim()
  if (text) run.task.ctx.scriptText = text.replace(/\s*\[S\d+(?:[,，]\s*S?\d+)*\]/g, '')
  return { message: `${r.summary}；文件在 ${saved.dir}`, review: { title: '新文章', text: run.task.ctx.scriptText ?? text } }
}

async function doBroll(run: NodeRun): Promise<NodeOut> {
  const src = str(s(run, 'source'))
  const where = src === 'gen' ? '先用文件夹里的，不够就联网找（find_footage / fetch_web_media），还找不到再 generate_asset 生成' : src === 'web' ? '先用文件夹里的，不够就联网找（find_footage / fetch_web_media），不要 AI 生成' : '只用文件夹里的素材，不联网、不生成'
  const density = { few: '只配最需要的几句', normal: '适中', many: '多一些，每 5–8 秒一次' }[str(s(run, 'density'))] ?? '适中'
  const broll = run.task.roles.broll
  const body = [
    `用技能「画面设计」给这条时间线补素材：suggest_broll 判断哪几句要配画面（${density}），素材${where}。`,
    broll.length ? `文件夹「${folderName(run)}」里能用的素材：${assetNames(broll)}（素材 id：${broll.slice(0, 30).join('、')}）` : '文件夹里没有现成的 B-roll。',
    '只做补素材（切素材 / 小窗都行），不要加字幕样式、动效包装。',
    extraOf(run)
  ].join('\n')
  const r = await ai(run, 'koubo-visual-edit', body)
  return { message: r.summary }
}

async function doStyle(run: NodeRun): Promise<NodeOut> {
  const ref = parseStyleRef(str(s(run, 'style')))
  const kinds = enabledKinds(run)
  const tlBefore = new Set(project().timelines.map((t) => t.id))
  const shared = [
    kinds.has('music') ? '不要配乐（工作流后面会配）。' : '',
    '字幕已经铺好了：风格自带字幕的按风格的做法收走，不要再另加一套。',
    extraOf(run)
  ]
  let r: { ok: boolean; summary: string }
  if (!ref || !ref.slug) {
    r = await ai(run, 'koubo-visual-edit', ['用通用做法把这条剪成成片：先画面设计（plan_visual_edit → apply_visual_edit，切素材 / 分屏 / 小窗 / 推近），再按内容加包装（技能 koubo-packaging：动效、贴纸、转场，避开人脸）。', ...shared].join('\n'))
  } else {
    const names = await styleNames()
    const skill = QF_STYLE_SKILL_BY_SLUG.get(ref.slug)
    const styleName = names.get(ref.slug)?.styles.get(ref.styleId) ?? ref.styleId
    const cap = styleCap(ref.slug, ref.styleId)
    const script = (run.task.ctx.scriptText ?? '').trim()
    const voice = run.flow.nodes.find((n) => n.kind === 'voice' && n.enabled)?.settings.voice
    const body = [
      `用技能「${skill?.label ?? ref.slug}」的风格「${styleName}」（${ref.styleId || '默认'}）把这条剪成成片：照技能里这个风格的做法一次做完（要写 plan 的就按配方写 plan，再调对应的 make_ 工具落地）。`,
      cap?.selfVoice ? `这个风格自己会配音：文稿用下面这篇（不要改写${voice ? `，音色用 ${str(voice)}` : ''}）：\n${script}` : '',
      cap?.newTimeline ? `这个风格会自己新建一条时间线做完：新时间线起名「${run.task.name}」。` : '',
      ...shared
    ]
    r = await ai(run, ref.slug, body.filter(Boolean).join('\n'))
  }
  // 风格自己新建了时间线：之后的节点都在新时间线上做
  const created = project().timelines.filter((t) => !tlBefore.has(t.id) && !t.isCompound && t.clips.length)
  const adopt = created[created.length - 1]
  if (adopt) {
    run.task.ctx.timelineId = adopt.id
    taskTimeline(run.task)
  }
  return { message: r.summary }
}

async function doCover(run: NodeRun): Promise<NodeOut> {
  const r = await ai(run, 'koubo-cover', ['用 auto_cover 给这条片子做封面：plan 看推荐 → apply 套用 → save 存好（按设置里勾的比例各一张）。标题用这条片子的主题，简短有力。', extraOf(run)].join('\n'))
  return { message: r.summary }
}

async function doReview(run: NodeRun): Promise<NodeOut> {
  const rounds = str(s(run, 'rounds')) === '2' ? 2 : 1
  const body = [
    `用技能「自检与导出」的自检部分把这条片子过一遍：review_video 体检，P0（必须修）的问题修掉，最多 ${rounds} 轮；capture_preview 抓 3 个时间点看一眼（挡脸、遮字幕、出画）。`,
    s(run, 'publish') !== false ? 'scan_copy_risk 查发布风险，有问题按最小改动改字幕。' : '',
    '不要导出（导出是工作流下一步）。'
  ].filter(Boolean).join('\n')
  const r = await ai(run, 'koubo-verify-export', body)
  return { message: r.summary }
}

const EXEC: Record<QfNode['kind'], (run: NodeRun) => Promise<NodeOut>> = {
  input: async () => ({ message: '任务已拆好' }),
  import: doImport,
  transcribe: doTranscribe,
  terms: doTerms,
  cleanup: doCleanup,
  restructure: doRestructure,
  source: doSource,
  article: doArticle,
  script: doScript,
  voice: doVoice,
  presenterFit: doPresenterFit,
  lipsync: lipSync,
  character: doCharacter,
  subtitles: doSubtitles,
  broll: doBroll,
  style: doStyle,
  grade: doGrade,
  music: doMusic,
  cover: doCover,
  review: doReview,
  export: doExport
}

export function execNode(run: NodeRun): Promise<NodeOut> {
  return EXEC[run.node.kind](run)
}
