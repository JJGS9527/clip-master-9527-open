/**
 * AI 精修工具：界面上早就有、但 AI 一直调不到的那些剪辑动作。
 *
 * 排查「编辑失败」时发现的覆盖缺口（工具里没有，模型只能绕路或者回「请手动」）：
 * - 轨道开关：锁定的轨上 add_effect / trim 一律「轨道已锁定」，AI 却没有办法解锁；静音 / 独奏 / 隐藏本轨包装也改不了；
 * - 撤销：add_* 的返回里写着「不满意 undo 撤掉」，但根本没有 undo 工具；
 * - 改字幕字：只能删了重加（样式、动画、关键词强调全丢）；
 * - 音量包络（ducking、渐强）：只有固定音量；
 * - 转场：只能加，不能删、不能改时长 / 对齐；
 * - 滚动剪辑 / 滑移 / 滑动 / 把切开的两段连回去 / 全轨剃刀：store 里都有，工具里没有。
 *
 * 每个工具只是把 store 里现成的 action 接出来，校验参数、回报真实结果（没改动就 ok:false 说清原因）。
 */
import { clipDurationFrames, clipEndFrame, getTimeline, type Clip, type Timeline, type TrackRole } from '@kb/project-schema'
import { toolEditor as useEditor } from '../store'
import { listAttachedTransitions, resolveJunctionPlan } from '@kb/preview-engine'
import { stripAt } from './transitionStrips'
import type { AgentToolResult } from './agentTools'
import { redo as redoHistory, undo as undoHistory, useHistory } from './history'

export const EDIT_TOOL_NAMES: ReadonlySet<string> = new Set([
  'undo_edit',
  'edit_track',
  'edit_subtitle_text',
  'set_volume_keyframes',
  'edit_transition',
  'edit_cut'
])

type Raw = Record<string, unknown>

const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value) })
const fail = (message: string, extra?: Raw): AgentToolResult => json({ ok: false, message, ...(extra ?? {}) })
const num = (value: unknown): number | undefined => {
  const n = typeof value === 'string' && value.trim() ? Number(value) : value
  return typeof n === 'number' && Number.isFinite(n) ? n : undefined
}
const r2 = (value: number): number => Math.round(value * 100) / 100

/** 在所有时间线里找片段（片段不一定在当前时间线上） */
function findClip(clipId: string): { clip: Clip; timeline: Timeline } | null {
  for (const timeline of useEditor.getState().project.timelines) {
    const clip = timeline.clips.find((item) => item.id === clipId)
    if (clip) return { clip, timeline }
  }
  return null
}

const missingClip = (clipId: string): AgentToolResult =>
  fail(clipId ? `找不到片段 ${clipId}（可能已被删掉，或切分后换了 id，先 read_timeline 查最新 id）` : '缺少 clipId（read_timeline 查）')

// ── 撤销 / 重做 ─────────────────────────────────────────────────────

function undoEdit(args: Raw): AgentToolResult {
  const redo = args.redo === true
  const steps = Math.max(1, Math.min(10, Math.round(num(args.steps) ?? 1)))
  const includeUser = args.includeUserEdits === true
  const done: string[] = []
  let stopped = ''
  for (let i = 0; i < steps; i += 1) {
    const state = useHistory.getState()
    const label = redo ? state.redoLabel : state.undoLabel
    if (!(redo ? state.canRedo : state.canUndo)) {
      stopped = redo ? '已经没有可重做的了' : '已经撤到最早了'
      break
    }
    /**
     * 只撤 AI 自己做的（历史标签是「AI · 工具名」）。用户手动拖的、调的不该被 AI 顺手撤掉 ——
     * 那是用户的劳动成果，撤掉了他还不一定发现。确实要撤（用户说「把我刚才那步也撤了」）传 includeUserEdits。
     */
    if (!redo && !includeUser && !label.startsWith('AI')) {
      stopped = `下一步是用户自己的操作「${label}」，没撤（用户明确要撤才传 includeUserEdits=true）`
      break
    }
    const result = redo ? redoHistory() : undoHistory()
    if (!result.ok) {
      stopped = result.message
      break
    }
    done.push(label)
  }
  const after = useHistory.getState()
  return json({
    ok: done.length > 0,
    ...(done.length ? {} : { visualEdit: false }),
    message: done.length
      ? `已${redo ? '重做' : '撤销'} ${done.length} 步：${done.join('、')}${stopped ? `；${stopped}` : ''}`
      : stopped || `没有${redo ? '重做' : '撤销'}任何操作`,
    [redo ? '重做了' : '撤销了']: done,
    下一步可撤销: after.undoLabel || undefined,
    可重做: after.redoLabel || undefined,
    提示: done.length ? '撤销后片段 id 可能变回旧的，接着操作前先 read_timeline' : undefined
  })
}

// ── 轨道 ───────────────────────────────────────────────────────────

const TRACK_FLAGS = ['locked', 'muted', 'solo', 'fxHidden'] as const
const FLAG_LABEL: Record<(typeof TRACK_FLAGS)[number], [string, string]> = {
  locked: ['锁定', '解锁'],
  muted: ['静音', '取消静音'],
  solo: ['独奏', '取消独奏'],
  fxHidden: ['隐藏本轨效果 / 贴纸 / 动效', '显示本轨效果 / 贴纸 / 动效']
}
/** 字幕轨上的「隐」藏的是整轨字幕（见 project-schema 的 clipHiddenByTrackFx） */
const SUBTITLE_HIDE_LABEL: [string, string] = ['隐藏这条轨的字幕', '显示这条轨的字幕']

function findTrack(args: Raw): { timeline: Timeline; trackId: string } | { error: string } {
  const project = useEditor.getState().project
  const trackId = typeof args.trackId === 'string' ? args.trackId.trim() : ''
  if (trackId) {
    const timeline = project.timelines.find((item) => item.tracks.some((track) => track.id === trackId))
    if (!timeline) return { error: `没有轨道「${trackId}」（read_timeline 查轨道 id）` }
    return { timeline, trackId }
  }
  const index = num(args.trackIndex)
  if (index !== undefined) {
    const timeline = getTimeline(project)
    const track = timeline.tracks[Math.floor(index)]
    if (!track) return { error: `trackIndex ${index} 超出范围（当前时间线有 ${timeline.tracks.length} 条轨，从 0 数）` }
    return { timeline, trackId: track.id }
  }
  return { error: '要给 trackId 或 trackIndex（read_timeline 查）' }
}

function editTrack(args: Raw): AgentToolResult {
  const action = args.action === 'add' || args.action === 'delete' ? args.action : 'set'
  const store = useEditor.getState()
  if (action === 'add') {
    const kind = args.kind === 'audio' || args.kind === 'subtitle' ? args.kind : 'video'
    const role =
      kind === 'audio' && typeof args.role === 'string' && ['voice', 'sfx', 'music', 'ambience'].includes(args.role)
        ? (args.role as TrackRole)
        : undefined
    const timelineId = store.project.activeTimelineId
    const id = store.addTrack(kind, timelineId, role)
    const track = getTimeline(useEditor.getState().project, timelineId).tracks.find((item) => item.id === id)
    return json({ ok: Boolean(track), message: track ? `已加一条${kind === 'audio' ? '音频' : kind === 'subtitle' ? '字幕' : '画面'}轨 ${track.name}` : '没加上轨道', trackId: id, visualEdit: false })
  }
  const found = findTrack(args)
  if ('error' in found) return fail(found.error)
  const { timeline, trackId } = found
  const track = timeline.tracks.find((item) => item.id === trackId)
  if (!track) return fail(`没有轨道「${trackId}」`)
  if (action === 'delete') {
    const clips = timeline.clips.filter((clip) => clip.trackId === trackId)
    if (clips.length && args.force !== true) {
      return fail(`轨道 ${track.name} 上还有 ${clips.length} 个片段，删轨会把它们一起删掉。确认要删就传 force=true（或者先把片段挪走）`)
    }
    store.deleteTrack(trackId, timeline.id)
    const still = getTimeline(useEditor.getState().project, timeline.id).tracks.some((item) => item.id === trackId)
    return still
      ? fail(`没删掉：${useEditor.getState().status || '轨道锁定或这是最后一条同类型轨道'}`)
      : json({ ok: true, message: `已删除轨道 ${track.name}${clips.length ? `（连同 ${clips.length} 个片段）` : ''}` })
  }
  // set：只改传了的开关，和现状一样的跳过
  const changed: string[] = []
  for (const key of TRACK_FLAGS) {
    if (typeof args[key] !== 'boolean') continue
    const want = args[key] === true
    if (Boolean(track[key]) === want) continue
    useEditor.getState().toggleTrack(trackId, key, timeline.id)
    changed.push((key === 'fxHidden' && track.kind === 'subtitle' ? SUBTITLE_HIDE_LABEL : FLAG_LABEL[key])[want ? 0 : 1])
  }
  if (typeof args.role === 'string' && track.kind === 'audio' && ['voice', 'sfx', 'music', 'ambience'].includes(args.role) && track.role !== args.role) {
    useEditor.getState().setTrackRole(trackId, args.role as TrackRole, timeline.id)
    changed.push(`用途改成 ${args.role}`)
  }
  const after = getTimeline(useEditor.getState().project, timeline.id).tracks.find((item) => item.id === trackId)
  const visual = typeof args.fxHidden === 'boolean' && changed.some((item) => item.includes('本轨效果') || item.includes('轨的字幕'))
  return json({
    ok: true,
    ...(visual ? {} : { visualEdit: false }),
    message: changed.length ? `轨道 ${track.name}：${changed.join('、')}` : `轨道 ${track.name} 本来就是这个状态，没改`,
    trackId,
    现在: after
      ? {
        锁定: Boolean(after.locked),
        静音: Boolean(after.muted),
        独奏: Boolean(after.solo),
        ...(after.kind === 'subtitle' ? { 隐藏字幕: Boolean(after.fxHidden) } : { 隐藏包装: Boolean(after.fxHidden) }),
        用途: after.role
      }
      : undefined
  })
}

// ── 字幕文字 ───────────────────────────────────────────────────────

function editSubtitleText(args: Raw): AgentToolResult {
  const items: Array<{ clipId: string; text: string }> = Array.isArray(args.items)
    ? args.items
      .map((item) => (item && typeof item === 'object' ? (item as Raw) : {}))
      .map((item) => ({ clipId: String(item.clipId ?? ''), text: String(item.text ?? '') }))
    : [{ clipId: String(args.clipId ?? ''), text: String(args.text ?? '') }]
  if (!items.length || items.every((item) => !item.clipId)) return fail('要给 clipId + text，或者 items: [{clipId, text}]')
  if (items.length > 200) return fail('一次最多改 200 条')
  const done: string[] = []
  const problems: string[] = []
  const long: string[] = []
  for (const item of items) {
    const text = item.text.trim()
    if (!text) {
      problems.push(`${item.clipId}：文字为空（要删字幕用 delete_clip）`)
      continue
    }
    const found = findClip(item.clipId)
    if (!found) {
      problems.push(`${item.clipId}：找不到`)
      continue
    }
    const asset = useEditor.getState().project.assets.find((entry) => entry.id === found.clip.assetId)
    if (asset?.kind !== 'subtitle') {
      problems.push(`${item.clipId}：不是字幕片段`)
      continue
    }
    if (found.timeline.tracks.find(t => t.id === found.clip.trackId)?.locked) {
      problems.push(`${item.clipId}：字幕轨已锁定`)
      continue
    }
    const st = useEditor.getState()
    if (st.project.assets.find(a => a.id === found.clip.assetId)?.name === text) continue
    st.setSubtitleText(found.clip.id, text)
    const edited = findClip(item.clipId)?.clip
    if (useEditor.getState().project.assets.find(a => a.id === edited?.assetId)?.name !== text) {
      problems.push(`${item.clipId}：字幕文字未修改`)
      continue
    }
    done.push(item.clipId)
    if ([...text].length > 11) long.push(item.clipId)
  }
  return json({
    ok: done.length > 0 || (!problems.length && items.length > 0),
    ...(done.length ? {} : { visualEdit: false }),
    message: done.length
      ? `已改 ${done.length} 条字幕的文字（样式、动画、关键词强调都保留）${problems.length ? `；${problems.length} 条没改` : ''}`
      : problems.length
        ? `一条都没改：${problems.slice(0, 3).join('；')}`
        : '文字和原来一样，没改',
    ...(problems.length ? { 没改的: problems.slice(0, 20) } : {}),
    ...(long.length ? { 提示: `${long.length} 条超过 11 字，渲染时会折成两行（${long.slice(0, 5).join('、')}）` } : {})
  })
}

// ── 音量包络 ───────────────────────────────────────────────────────

function setVolumeKeyframes(args: Raw): AgentToolResult {
  const clipId = String(args.clipId ?? '')
  const found = findClip(clipId)
  if (!found) return missingClip(clipId)
  const { clip, timeline } = found
  if (!clip.hasAudio && !clip.sound?.path) return fail(`片段 ${clipId} 没有声音，没法做音量包络`)
  const track = timeline.tracks.find((item) => item.id === clip.trackId)
  if (track?.locked) return fail(`轨道「${track.name}」已锁定（先 edit_track locked=false）`)
  if (args.clear === true) {
    useEditor.getState().clearVolumeKeyframes(clip.id)
    return json({ ok: true, message: `已清空 ${clipId} 的音量关键帧，回到固定音量 ${r2(clip.volume)}`, visualEdit: false })
  }
  const fps = Math.max(1, useEditor.getState().project.fps)
  const length = clipDurationFrames(clip)
  const raw = Array.isArray(args.points) ? args.points : []
  const parsed = raw
    .map((item) => {
      if (Array.isArray(item)) return { sec: Number(item[0]), value: Number(item[1]) }
      const record = item && typeof item === 'object' ? (item as Raw) : {}
      return { sec: Number(record.sec ?? record.atSec ?? record.time), value: Number(record.value ?? record.volume) }
    })
    .filter((point) => Number.isFinite(point.sec) && Number.isFinite(point.value))
  if (!parsed.length) {
    return fail(raw.length ? `给了 ${raw.length} 个点，但格式都不对（原有关键帧没动）` : '没给关键帧点（要清空传 clear=true）', {
      格式: 'points: [[片段内秒, 音量 0–2], …]，例如 [[0,1],[3.2,1],[3.5,0.2],[9,0.2],[9.4,1]] 是 3.2–9.4 秒压低配乐'
    })
  }
  const outside = parsed.filter((point) => point.sec < 0 || point.sec * fps > length)
  if (outside.length === parsed.length) {
    return fail(`这些点全在片段外：片段只有 ${r2(length / fps)} 秒，sec 是**片段内**秒数（时间线第 T 秒 = T − ${r2(clip.startFrame / fps)}）`)
  }
  const byFrame = new Map<number, number>()
  for (const point of parsed) {
    const frame = Math.min(length, Math.max(0, Math.round(point.sec * fps)))
    byFrame.set(frame, Math.min(2, Math.max(0, point.value)))
  }
  const keys = [...byFrame.entries()].sort((a, b) => a[0] - b[0]).map(([frame, value]) => ({ frame, value }))
  if (keys.length > 200) return fail('关键帧太多（>200），请精简')
  useEditor.getState().patchClip(clip.id, { volumeKeyframes: keys }, timeline.id)
  return json({
    ok: true,
    visualEdit: false,
    message: `已给 ${clipId} 写 ${keys.length} 个音量关键帧（固定音量 ${r2(clip.volume)} 不再生效，按包络走）`,
    关键帧: keys.map((key) => ({ sec: r2(key.frame / fps), value: r2(key.value) })),
    ...(outside.length ? { 警告: `${outside.length} 个点落在片段外，已夹到片段两端` } : {})
  })
}

// ── 转场 ───────────────────────────────────────────────────────────

function editStrip(clip:Clip,timeline:Timeline,args:Raw):AgentToolResult {
  const strip=clip.transitionStrip!
  const st=useEditor.getState()
  if(timeline.tracks.find(t=>t.id===clip.trackId)?.locked)return fail('转场轨道已锁定')
  if(args.action==='remove'){
    st.deleteClip(clip.id)
    return findClip(clip.id) ? fail('未删除转场') : json({ok:true,clipId:clip.id,message:'已删除转场片段'})
  }
  const sec=num(args.durationSec)
  const alignment=args.align==='center'||args.align==='start'||args.align==='end'?args.align:null
  if(!alignment&&sec===undefined)return fail('请传 durationSec 或 align，删除时用 action=remove')
  if(sec!==undefined&&sec<=0)return fail('转场时长必须大于零')
  const {fps,assets}=st.project
  const junction=listAttachedTransitions(timeline.clips,assets,fps).find(x=>x.strip?.id===clip.id)?.junction
  if(!junction)return fail('转场已隐藏或已移出目标交接点，请先显示并将片段移回交接处')
  const oldLength=clipDurationFrames(clip)
  const cut=junction.cutFrame
  const align=alignment??(clip.startFrame>=cut?'start':clipEndFrame(clip)<=cut?'end':'center')
  const durationFrames=sec===undefined?oldLength:Math.max(1,Math.round(sec*fps))
  const plan=resolveJunctionPlan(junction,{id:strip.id,align,durationFrames,paired:strip.paired},fps)
  if(!plan)return fail('交接点两侧没有足够的画面')
  const {startFrame,endFrame}=plan.window
  if(timeline.clips.some(c=>c.id!==clip.id&&c.trackId===clip.trackId&&c.startFrame<endFrame&&clipEndFrame(c)>startFrame))
    return fail('变更后的转场会与同轨片段重叠，请先调整时长或轨道')
  const length=endFrame-startFrame
  st.patchClip(clip.id,{startFrame,outFrame:clip.inFrame+length,
    transitionStrip:{...strip,anchorId:junction.clipId,offset:cut-startFrame+clip.inFrame},
    effect:clip.effect?{...clip.effect,durationFrames:length}:undefined,
    element:clip.element?{...clip.element,totalFrames:Math.max(clip.element.totalFrames??0,clip.inFrame+length)}:undefined
  },timeline.id)
  const now=findClip(clip.id)?.clip
  if(!now||now.startFrame!==startFrame||clipEndFrame(now)!==endFrame)return fail('变更未生效')
  return json({ok:true,clipId:clip.id,message:'已调整独立转场',现在:{时长秒:r2(length/fps),开始帧:startFrame,结束帧:endFrame,
    对齐:startFrame>=cut?'start':endFrame<=cut?'end':'center'},实际偏移帧:plan.shift,请求帧数:durationFrames})
}

function editTransition(args: Raw): AgentToolResult {
  const clipId = String(args.clipId ?? '')
  const found = findClip(clipId)
  if (!found) return missingClip(clipId)
  const { clip, timeline } = found
  if(clip.transitionStrip)return editStrip(clip,timeline,args)
  const target=(edge:'in'|'out')=>stripAt(useEditor.getState().project,timeline,{clipId:clip.id,edge})
  const edge: 'in' | 'out' =
    args.edge === 'in' ? 'in' : args.edge === 'out' ? 'out' : clip.transitionOut || target('out') ? 'out' : 'in'
  const strip=target(edge)
  if(strip)return editStrip(strip,timeline,args)
  const current = edge === 'out' ? clip.transitionOut : clip.transitionIn
  if (!current) {
    return fail(`片段 ${clipId} 的${edge === 'out' ? '出' : '入'}点没有挂转场${clip.transitionIn || clip.transitionOut ? `（${clip.transitionIn ? '入' : '出'}点有一个，传 edge="${clip.transitionIn ? 'in' : 'out'}"）` : ''}`)
  }
  const track = timeline.tracks.find((item) => item.id === clip.trackId)
  if (track?.locked) return fail(`轨道「${track.name}」已锁定（先 edit_track locked=false）`)
  const slot = { clipId: clip.id, edge }
  const fps = Math.max(1, useEditor.getState().project.fps)
  const store = useEditor.getState()
  if (args.action === 'remove') {
    store.removeTransition(slot, timeline.id)
    const after = findClip(clip.id)?.clip
    const gone = !(edge === 'out' ? after?.transitionOut : after?.transitionIn)
    return gone
      ? json({ ok: true, message: `已删掉 ${clipId} ${edge === 'out' ? '出' : '入'}点的转场「${current.id}」${current.consumed ? '（之前为它让出的帧已还回去，时间线恢复原长）' : ''}` })
      : fail(`没删掉：${useEditor.getState().status || '未知原因'}`)
  }
  const notes: string[] = []
  const durationSec = num(args.durationSec)
  if (durationSec !== undefined) {
    const frames = Math.max(1, Math.round(durationSec * fps))
    store.setTransitionDuration(slot, frames, timeline.id)
    notes.push(`时长 ${r2(current.durationFrames / fps)} → ${r2(frames / fps)} 秒`)
  }
  if (args.align === 'center' || args.align === 'start' || args.align === 'end') {
    store.setTransitionAlign(slot, args.align, timeline.id)
    notes.push(`对齐 → ${args.align === 'center' ? '横跨剪切点' : args.align === 'start' ? '剪切点之后' : '剪切点之前'}`)
  }
  if (!notes.length) {
    return fail('要么 action=remove 删掉，要么给 durationSec / align 改（参数用 set_packaging_params edge=… 改）', {
      现在: { 转场: current.id, 时长秒: r2(current.durationFrames / fps), 对齐: current.align ?? 'center' }
    })
  }
  const after = findClip(clip.id)?.clip
  const now = edge === 'out' ? after?.transitionOut : after?.transitionIn
  return json({
    ok: true,
    message: `已改 ${clipId} ${edge === 'out' ? '出' : '入'}点的转场「${current.id}」：${notes.join('，')}`,
    现在: now ? { 时长秒: r2(now.durationFrames / fps), 对齐: now.align ?? 'center' } : undefined,
    提示: '素材余量不够时引擎会自动缩短实际过渡长度（存的值不变）'
  })
}

// ── 精细剪切：滚动 / 滑移 / 滑动 / 连回 / 全轨剃刀 ─────────────────

function editCut(args: Raw): AgentToolResult {
  const op = typeof args.op === 'string' ? args.op : ''
  const store = useEditor.getState()
  const fps = Math.max(1, store.project.fps)
  if (op === 'split_all') {
    const at = num(args.atSec)
    if (at === undefined) return fail('split_all 要给 atSec（时间线秒）')
    const result = store.splitAllAtFrame(Math.round(at * fps), store.project.activeTimelineId)
    return json({ ...result, ok: result.ok && result.count > 0 })
  }
  const clipId = String(args.clipId ?? '')
  const found = findClip(clipId)
  if (!found) return missingClip(clipId)
  const { clip, timeline } = found
  const before = { start: clip.startFrame, end: clipEndFrame(clip), in: clip.inFrame }
  let result: { ok: boolean; message: string; clipId?: string }
  if (op === 'roll') {
    const edge = args.edge === 'in' ? 'in' : 'out'
    const to = num(args.toSec)
    if (to === undefined) return fail('roll 要给 edge 和 toSec（剪切点要挪到的时间线秒）')
    result = store.rollEditAt(clip.id, edge, Math.round(to * fps), timeline.id)
  } else if (op === 'slip' || op === 'slide') {
    const delta = num(args.deltaSec)
    if (delta === undefined || delta === 0) return fail(`${op} 要给 deltaSec（正数往后、负数往前）`)
    const frames = Math.round(delta * fps)
    result = op === 'slip' ? store.slipClip(clip.id, frames, timeline.id) : store.slideClip(clip.id, frames, timeline.id)
  } else if (op === 'join') {
    const side = args.side === 'prev' || args.side === 'next' ? args.side : 'all'
    result = store.joinSplitClips(clip.id, side, timeline.id)
  } else {
    return fail('op 要是 roll（滚动剪辑）/ slip（滑移）/ slide（滑动）/ join（连回切开的片段）/ split_all（全轨剃刀）之一')
  }
  const after = findClip(result.clipId ?? clip.id)?.clip
  return json({
    ...result,
    ...(after
      ? {
        clipId: after.id,
        startSec: r2(after.startFrame / fps),
        endSec: r2(clipEndFrame(after) / fps),
        素材入点秒: r2(after.inFrame / fps),
        变化: `起 ${r2(before.start / fps)}→${r2(after.startFrame / fps)}，止 ${r2(before.end / fps)}→${r2(clipEndFrame(after) / fps)}，素材入点 ${r2(before.in / fps)}→${r2(after.inFrame / fps)}`
      }
      : {})
  })
}

export async function runEditTool(name: string, args: Raw): Promise<AgentToolResult | null> {
  switch (name) {
    case 'undo_edit':
      return undoEdit(args)
    case 'edit_track':
      return editTrack(args)
    case 'edit_subtitle_text':
      return editSubtitleText(args)
    case 'set_volume_keyframes':
      return setVolumeKeyframes(args)
    case 'edit_transition':
      return editTransition(args)
    case 'edit_cut':
      return editCut(args)
    default:
      return null
  }
}
