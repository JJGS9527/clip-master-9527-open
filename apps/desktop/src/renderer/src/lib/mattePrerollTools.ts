/**
 * 抠像入场的三个原子工具（技能「抠像入场」koubo-matte-preroll，参考片 30 条逐帧拆解见技能正文）：
 *
 * - matte_preroll「抠像入场 / 离场残影」：剪切点前，下一段（B）里的主体先被抠出来叠在上一段（A）上，
 *   位置、大小和 B 完全一致；到剪切点整幅切到 B，主体不跳。side:"out" 反过来：A 的主体在切到 B 之后多留几帧（默认纯白剪影）。
 *   做法：B 的同一个素材放到上层一条新轨，起点提前 lead 帧、入点也提前 lead 帧（B 提前开始播、只露主体）；
 *   素材前面余量不够时退成「时间错位」（主体是静物看不出来）或缩短提前量。
 *   人像通过全局抠像设置生成透明视频（apply_matting），车 / 杯子 / 招牌 / 山脊这类物体走 SAM 2.1（fx-brush-matte + track_effect）。
 * - matte_layer「抠出一层」：同一段画面原地复制一份到上层、只留主体（三明治），返回抠好的那层；
 *   上面可以再叠闪白（fx-silhouette-flash）、入场动画（fx-matte-enter）、白描边（fx-outline）——
 *   参考片里「米奇脸卡点爆白」「两个行人闪一帧白」「主体先变白再全屏白」都是它。
 * - matte_lock_swap「人物锁定换背景」：人不动，背后按拍换景（参考片 6 条在用）。原画面在最下面，
 *   中间一条背景轨按切换点铺素材，最上面是抠好的人。
 *
 * 三者共用 buildMatteLayer：新轨插在「作用在宿主身上的最上面那条效果轨」上方（不抢走原画面的调色 / 变换），
 * 宿主（取素材的那一段）身上的变换 / 裁切 / 调色 / 滤镜照抄一份到新层上（抠出来的主体和整幅切过去时对得齐、颜色一致）。
 * 任何一步失败都把这次加的片段和空轨收回去。
 */

import { clipEndFrame, getTimeline, type Asset, type Clip, type Project, type Timeline } from '@kb/project-schema'
import { MATTE_CLONES_ID, MATTE_ENTER_ID, SILHOUETTE_FLASH_ID, effectAssetById, previewLog } from '@kb/preview-engine'
import { toolEditor as useEditor } from '../store'
import type { AgentToolResult, AutoFillOutcome } from './agentTools'
import { musicBeats, pickMusic } from './colorSplitTools'

export const MATTE_PREROLL_TOOL_NAMES: ReadonlySet<string> = new Set(['matte_preroll', 'matte_layer', 'matte_lock_swap', 'matte_fill'])

export type MattePrerollDeps = {
  runTool: (name: string, rawArgs: string) => Promise<AgentToolResult>
  /** 本机能用的人像抠像效果，一个都没装返回 null */
  mattingEffect: () => Promise<import('../../../shared/matting').AiMattingEffectId | null>
  placeAssetOnTrack: (
    assetId: string,
    trackId: string,
    startFrame: number,
    timelineId: string,
    durationFrames?: number
  ) => { ok: true; clipId: string; startFrame: number; durationFrames: number } | { ok: false; message: string }
  autoFillClip: (clipId: string, timelineId: string, options?: { maxCropPercent?: number }) => AutoFillOutcome
}

type Raw = Record<string, unknown>

const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value, null, 2) })
const fail = (message: string, extra?: Raw): AgentToolResult => json({ ok: false, message, ...(extra ?? {}) })
const num = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))
const r2 = (v: number): number => Math.round(v * 100) / 100
const r4 = (v: number): number => Math.round(v * 10000) / 10000

function parse(result: AgentToolResult): Raw {
  try {
    return JSON.parse(result.content) as Raw
  } catch {
    return { ok: false, message: result.content.slice(0, 240) }
  }
}

function read(timelineId: string): { project: Project; timeline: Timeline } {
  const project = useEditor.getState().project
  return { project, timeline: getTimeline(project, timelineId) }
}

const assetOf = (project: Project, clip: Clip): Asset | undefined => project.assets.find((item) => item.id === clip.assetId)

/** 实拍画面层（视频 / 图片），不是效果 / 动效 / 贴纸 / 字幕 / 转场 */
export function isPicture(project: Project, clip: Clip): boolean {
  if (!clip.hasVideo || clip.hidden || clip.effect || clip.motion || clip.sticker || clip.subtitle || clip.transition) return false
  const kind = assetOf(project, clip)?.kind
  return kind === 'video' || kind === 'image'
}

const overlaps = (clip: Clip, from: number, to: number): boolean => clip.startFrame < to && from < clipEndFrame(clip)

/**
 * 新层插在哪条轨上方：从宿主那条轨往上数，最上面一条在这段时间里有效果的轨（中间碰到别的实拍画面就停）。
 * 插在宿主正上方的话，原来压在宿主上的调色 / 变换就隔着新层了 —— 效果只往下找最近的画面，会改去作用在新层上。
 */
export function anchorTrack(project: Project, timeline: Timeline, hostTrackId: string, from: number, to: number): string {
  const tracks = timeline.tracks
  const hostIndex = tracks.findIndex((track) => track.id === hostTrackId)
  if (hostIndex < 0) return hostTrackId
  let anchor = hostIndex
  for (let i = hostIndex - 1; i >= 0; i -= 1) {
    const track = tracks[i]
    if (track.kind !== 'video') continue
    const here = timeline.clips.filter((clip) => clip.trackId === track.id && !clip.hidden && overlaps(clip, from, to))
    if (here.some((clip) => isPicture(project, clip))) break
    if (here.some((clip) => clip.effect && !clip.effect.id.startsWith('fx-split-'))) anchor = i
  }
  return tracks[anchor].id
}

/** 宿主在这一帧吃着的「静态」效果：变换 / 裁切 / 调色 / 滤镜（抄到新层上，主体才和整幅画面对得齐、颜色一致） */
const MIRROR_CATEGORIES = new Set(['crop', 'color', 'filter'])
const MIRROR_SKIP = new Set(['fx-auto-matte', 'fx-algorithm-matte', 'fx-modnet', 'fx-birefnet', 'fx-brush-matte', 'fx-image-mask', 'fx-roto-mask', MATTE_ENTER_ID, SILHOUETTE_FLASH_ID, MATTE_CLONES_ID])

export function staticEffectsOf(project: Project, timeline: Timeline, host: Clip, frame: number): Clip[] {
  const tracks = timeline.tracks
  const hostIndex = tracks.findIndex((track) => track.id === host.trackId)
  const out: Clip[] = []
  for (let i = hostIndex - 1; i >= 0; i -= 1) {
    const here = timeline.clips.filter((clip) => clip.trackId === tracks[i].id && !clip.hidden && clip.startFrame <= frame && frame < clipEndFrame(clip))
    if (here.some((clip) => isPicture(project, clip))) break
    for (const clip of here) {
      const id = clip.effect?.id
      if (!id || id.startsWith('fx-split-') || MIRROR_SKIP.has(id)) continue
      const def = effectAssetById(id)
      if (def && MIRROR_CATEGORIES.has(def.category)) out.push(clip)
    }
  }
  return out
}

/** 效果参数里能原样抄的（数字 / 字符串 / 开关） */
export function plainParams(params: unknown): Raw {
  const out: Raw = {}
  if (!params || typeof params !== 'object') return out
  for (const [key, value] of Object.entries(params as Raw)) {
    if (typeof value === 'number' || typeof value === 'string' || typeof value === 'boolean') out[key] = value
  }
  return out
}

type Prompt = { points?: number[][]; bgPoints?: number[][]; box?: number[]; face?: number; shape?: string }

/** 几何窗（subject:"window"）的形状：fx-mask 的形状选项 */
const WINDOW_SHAPES = new Set(['rect', 'roundrect', 'ellipse', 'circle', 'capsule', 'diamond', 'hexagon', 'star', 'heart', 'triangle'])

function pointList(value: unknown): number[][] | undefined {
  if (!Array.isArray(value)) return undefined
  const list = value
    .filter((item): item is unknown[] => Array.isArray(item) && item.length >= 2)
    .map((item) => [clamp(Number(item[0]), 0, 1), clamp(Number(item[1]), 0, 1)])
    .filter((item) => item.every(Number.isFinite))
  return list.length ? list : undefined
}

function promptOf(raw: Raw): Prompt {
  const box = Array.isArray(raw.box) && raw.box.length === 4 && raw.box.every((v) => Number.isFinite(Number(v))) ? raw.box.map((v) => clamp(Number(v), 0, 1)) : undefined
  const face = num(raw.face)
  const shape = str(raw.shape)
  return {
    ...(pointList(raw.points) ? { points: pointList(raw.points) } : {}),
    ...(pointList(raw.bgPoints) ? { bgPoints: pointList(raw.bgPoints) } : {}),
    ...(box ? { box } : {}),
    ...(face !== undefined ? { face: Math.max(0, Math.round(face)) } : {}),
    ...(WINDOW_SHAPES.has(shape) ? { shape } : {})
  }
}

const hasPrompt = (p: Prompt): boolean => Boolean(p.points?.length || p.box || p.face !== undefined)

/** person 人像抠像 / object SAM 物体 / window 不抠像、按几何窗露出（矩形窗、圆窗、竖条预显） */
type Subject = 'person' | 'object' | 'window'

function subjectOf(raw: Raw, prompt: Prompt, fallback: Subject): Subject {
  const s = str(raw.subject)
  if (s === 'person' || s === 'object' || s === 'window') return s
  if (prompt.shape && prompt.box) return 'window'
  return hasPrompt(prompt) ? 'object' : fallback
}

/** 几何窗 → fx-mask 参数（box 是画面坐标 0–1） */
function windowMask(prompt: Prompt): Raw {
  const [x0, y0, x1, y1] = prompt.box ?? [0.3, 0.2, 0.7, 0.8]
  const shape = prompt.shape ?? 'rect'
  return {
    shape,
    mode: 'reveal',
    cx: r4((x0 + x1) / 2),
    cy: r4((y0 + y1) / 2),
    width: r4(clamp(Math.abs(x1 - x0), 0.04, 1.4)),
    height: r4(clamp(Math.abs(y1 - y0), 0.04, 1.4)),
    round: shape === 'capsule' ? 0.5 : shape === 'roundrect' ? 0.18 : 0,
    feather: 0
  }
}

/** 外观：入场动画 / 纯色剪影 / 闪色 / 描边 */
type Look = {
  enter?: Raw
  fill?: string
  flash?: { times: number[]; frames: number; color: string }
  stroke?: { width: number; color: string }
  glow?: number
  /** 克隆阵列（fx-matte-clones 的参数） */
  clones?: Raw
}

const CLONE_LAYOUTS = new Set(['row', 'stair', 'ring', 'scatter'])
const CLONE_BUILDS = new Set(['growShrink', 'grow', 'all'])

/** clones:4 / clones:{count, layout…} + cloneLayout / cloneSide / cloneSpacing / cloneBuild / cloneStepSec / cloneTimes → fx-matte-clones 参数 */
function clonesOf(merged: Raw): Raw | undefined {
  const raw = merged.clones
  const obj = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Raw) : {}
  const count = num(obj.count) ?? num(raw)
  if (!count || count < 1) return undefined
  const layout = str(obj.layout ?? merged.cloneLayout)
  const build = str(obj.build ?? merged.cloneBuild)
  const side = str(obj.side ?? merged.cloneSide)
  const out: Raw = { count: clamp(Math.round(count), 1, 12) }
  if (CLONE_LAYOUTS.has(layout)) out.layout = layout
  if (CLONE_BUILDS.has(build)) out.build = build
  if (side === 'left' || side === 'right' || side === 'both') out.side = side
  for (const [key, src] of [['spacing', 'cloneSpacing'], ['rise', 'cloneRise'], ['scaleStep', 'cloneScale'], ['fade', 'cloneFade'], ['radius', 'cloneRadius'], ['spin', 'cloneSpin'], ['stepSec', 'cloneStepSec']] as const) {
    const value = num(obj[key] ?? merged[src])
    if (value !== undefined) out[key] = value
  }
  const times = obj.times ?? merged.cloneTimes
  if (Array.isArray(times)) out.times = times.map((t) => r4(Number(t))).filter((t) => Number.isFinite(t) && t >= 0).join(',')
  else if (typeof times === 'string' && times.trim()) out.times = times.trim()
  return out
}

const ENTER_KEYS = ['enter', 'from', 'enterSec', 'peek', 'steps', 'flashIn', 'flashOut', 'flashColor', 'exit', 'exitSec'] as const

function colorOf(value: unknown, fallback: string): string {
  const s = str(value)
  return /^#[0-9a-f]{6}$/i.test(s) ? s : fallback
}

function lookOf(raw: Raw, defaults: Raw = {}): Look {
  const merged: Raw = { ...defaults, ...raw }
  const enter: Raw = {}
  for (const key of ENTER_KEYS) if (merged[key] !== undefined && merged[key] !== null) enter[key] = merged[key]
  const touched = Object.keys(enter).some((key) => key !== 'from') && !(enter.enter === 'pop' && !enter.flashIn && !enter.flashOut && (!enter.exit || enter.exit === 'cut'))
  const fillRaw = merged.fill
  const fill = fillRaw === true ? '#FFFFFF' : typeof fillRaw === 'string' && fillRaw ? colorOf(fillRaw, '#FFFFFF') : undefined
  const strokeRaw = merged.stroke
  const strokeWidth = strokeRaw === true ? 8 : num(strokeRaw)
  return {
    ...(touched ? { enter } : {}),
    ...(fill ? { fill } : {}),
    ...(strokeWidth && strokeWidth > 0 ? { stroke: { width: clamp(Math.round(strokeWidth), 1, 40), color: colorOf(merged.strokeColor, '#FFFFFF') } } : {}),
    ...(merged.glow === true ? { glow: 16 } : num(merged.glow) && (num(merged.glow) as number) > 0 ? { glow: clamp(num(merged.glow) as number, 2, 48) } : {}),
    ...(clonesOf(merged) ? { clones: clonesOf(merged) } : {})
  }
}

type LayerSpec = {
  depthOcclusion?: boolean
  timelineId: string
  /** 新层在时间线上的起点 / 长度（帧） */
  startFrame: number
  frames: number
  /** 取哪段素材：素材 id + 入点（素材帧） */
  assetId: string
  sourceIn: number
  face?: Clip['face']
  speedFrom?: Clip
  /** 新轨插在哪条轨上方：给了就用它，没给按 anchorTrack 从 hostTrackId 往上找 */
  aboveTrackId?: string
  hostTrackId: string
  /** 抄谁身上的静态效果（宿主 + 哪一帧） */
  mirror?: { clip: Clip; frame: number }
  subject: Subject
  prompt: Prompt
  /** 物体抠像的参考帧：新层里第几帧（默认最后一帧，也就是挨着剪切点、和 B 第一帧最像的那帧） */
  refLocal?: number
  look: Look
  label: string
}

type LayerResult = { ok: true; layerId: string; trackId: string; created: string[]; notes: string[] } | { ok: false; message: string }

async function addEffectOn(
  deps: MattePrerollDeps,
  host: Clip,
  effectId: string,
  from: number,
  to: number,
  fps: number,
  params?: Raw
): Promise<{ ok: true; id: string; rejected?: unknown } | { ok: false; message: string }> {
  const out = parse(
    await deps.runTool(
      'add_effect',
      JSON.stringify({
        effectId,
        clipId: host.id,
        startOffsetSeconds: r4((from - host.startFrame) / fps),
        durationSeconds: r4((to - from) / fps),
        ...(params && Object.keys(params).length ? { params } : {})
      })
    )
  )
  const id = typeof out.overlayId === 'string' ? out.overlayId : ''
  if (out.ok === false || !id) return { ok: false, message: str(out.message) || `${effectId} 没加上` }
  return { ok: true, id, ...(Array.isArray(out.参数被拒) && out.参数被拒.length ? { rejected: out.参数被拒 } : {}) }
}

/** 收回这次加的东西：新片段全删，新轨里空了的删掉 */
function rollback(timelineId: string, clipsBefore: Set<string>, tracksBefore: Set<string>): void {
  const st = useEditor.getState()
  for (const clip of read(timelineId).timeline.clips) if (!clipsBefore.has(clip.id)) st.deleteClip(clip.id)
  for (const track of read(timelineId).timeline.tracks) {
    if (tracksBefore.has(track.id)) continue
    if (!read(timelineId).timeline.clips.some((clip) => clip.trackId === track.id)) st.deleteTrack(track.id, timelineId)
  }
}

async function buildMatteLayer(spec: LayerSpec, deps: MattePrerollDeps, mattingFx: import('../../../shared/matting').AiMattingEffectId | null): Promise<LayerResult> {
  const { timelineId } = spec
  const fps = Math.max(1, read(timelineId).project.fps)
  const notes: string[] = []
  if (spec.frames < 1) return { ok: false, message: `${spec.label}：长度不到 1 帧` }
  if (spec.subject === 'person' && !mattingFx) return { ok: false, message: '本机没装人像抠像模型（install_model 装 modnet-preview，约 25 MB）；物体可以改用 subject:"object" + points / box 走 SAM' }
  if (spec.subject === 'window' && !spec.prompt.box) return { ok: false, message: `${spec.label}：几何窗要给 box [x0,y0,x1,y1]（画面坐标 0–1）` }
  if (spec.subject === 'object' && !hasPrompt(spec.prompt)) {
    return { ok: false, message: `${spec.label}：物体抠像要告诉它抠哪个 —— points（在主体上点几下，源画面 0–1）、box（框住主体）或 face:0（抠最大那张脸的人）` }
  }
  const before = read(timelineId)
  const clipsBefore = new Set(before.timeline.clips.map((clip) => clip.id))
  const tracksBefore = new Set(before.timeline.tracks.map((track) => track.id))
  const undo = (message: string): LayerResult => {
    rollback(timelineId, clipsBefore, tracksBefore)
    return { ok: false, message }
  }
  const from = spec.startFrame
  const to = spec.startFrame + spec.frames
  const anchor = spec.aboveTrackId ?? anchorTrack(before.project, before.timeline, spec.hostTrackId, from, to)
  /**
   * 参照轨正上方那条画面轨这段时间空着就直接用它，不再每次都新建。
   * 放在这条空轨上和「在参照轨上方插一条新轨」叠放顺序完全一样；
   * 以前一律新建，同一条片子分屏抠几段，新轨每次都插在宿主上方、把前面几段往上顶，时间线就成了一级级的台阶。
   */
  const tracks = before.timeline.tracks
  const anchorIndex = tracks.findIndex((track) => track.id === anchor)
  const above = anchorIndex > 0 ? tracks[anchorIndex - 1] : undefined
  const reusable =
    above && above.kind === 'video' && !above.locked && !before.timeline.clips.some((clip) => clip.trackId === above.id && overlaps(clip, from, to))
  let trackId: string | null
  if (reusable) trackId = above.id
  else {
    useEditor.getState().insertTrackBeside(anchor, 'above', timelineId)
    trackId = useEditor.getState().selectedTrackId
    if (!trackId || tracksBefore.has(trackId)) return undo('新轨道建不出来（参照轨可能锁着）')
  }

  // ① 画面：同一个素材、指定入点，静音、不带声音
  const placed = deps.placeAssetOnTrack(spec.assetId, trackId, from, timelineId, spec.frames)
  if (!placed.ok) return undo(`素材放不上去：${placed.message}`)
  useEditor.getState().patchClip(
    placed.clipId,
    {
      startFrame: from,
      inFrame: spec.sourceIn,
      outFrame: spec.sourceIn + spec.frames,
      volume: 0,
      hasAudio: false,
      ...(spec.face ? { face: { ...spec.face } } : {}),
      ...(spec.speedFrom?.audio?.speed && spec.speedFrom.audio.speed !== 1 ? { audio: { ...spec.speedFrom.audio } } : {})
    },
    timelineId
  )
  const copy = read(timelineId).timeline.clips.find((clip) => clip.id === placed.clipId)
  if (!copy || copy.startFrame !== from || clipEndFrame(copy) !== to) return undo('新层的位置没对上（轨道被占或素材长度不够）')

  // ② 宿主身上的变换 / 裁切 / 调色抄一份（不抄关键帧，取静态值）
  if (spec.mirror) {
    const now = read(timelineId)
    const mirrored = staticEffectsOf(now.project, now.timeline, spec.mirror.clip, spec.mirror.frame)
    for (const effectClip of mirrored) {
      const id = effectClip.effect?.id as string
      const done = await addEffectOn(deps, copy, id, from, to, fps, plainParams(effectClip.effect?.params))
      if (!done.ok) notes.push(`宿主身上的「${id}」没抄过来：${done.message}`)
    }
    if (mirrored.length) notes.push(`抄了宿主身上的 ${mirrored.length} 个效果（${mirrored.map((c) => c.effect?.id).join('、')}），主体和整幅画面对得齐`)
  }

  // ③ 抠像（几何窗不抠，按形状露出）
  let layerId = copy.id
  if (spec.subject === 'window') {
    const fx = await addEffectOn(deps, copy, 'fx-mask', from, to, fps, windowMask(spec.prompt))
    if (!fx.ok) return undo(`几何窗没加上：${fx.message}`)
  } else if (spec.subject === 'person') {
    const fx = await addEffectOn(deps, copy, mattingFx as string, from, to, fps)
    if (!fx.ok) return undo(`抠像效果没加上：${fx.message}`)
    const matted = parse(await deps.runTool('apply_matting', JSON.stringify({ frame: from + Math.min(2, spec.frames - 1), ...(spec.depthOcclusion?{__depthOcclusion:true}:{}) })))
    if (matted.ok === false) return undo(`抠像失败：${str(matted.message)}`)
    const now = read(timelineId)
    const layer = now.timeline.clips.find((clip) => clip.trackId === trackId && isPicture(now.project, clip) && overlaps(clip, from, to))
    if (!layer) return undo('抠好的那层读不回来')
    layerId = layer.id
  } else {
    const fx = await addEffectOn(deps, copy, 'fx-brush-matte', from, to, fps, { mode: 'smart', show: false })
    if (!fx.ok) return undo(`物体抠像效果没加上：${fx.message}`)
    const ref = clamp(Math.round(spec.refLocal ?? spec.frames - 1), 0, spec.frames - 1)
    const tracked = parse(
      await deps.runTool(
        'track_effect',
        JSON.stringify({
          clipId: fx.id,
          atSec: r4(ref / fps),
          ...(spec.prompt.points ? { points: spec.prompt.points } : {}),
          ...(spec.prompt.bgPoints ? { bgPoints: spec.prompt.bgPoints } : {}),
          ...(spec.prompt.box ? { box: spec.prompt.box } : {}),
          ...(spec.prompt.face !== undefined ? { face: spec.prompt.face } : {})
        })
      )
    )
    if (tracked.ok === false) return undo(`物体没抠出来：${str(tracked.message)}`)
    const how = tracked.跟踪 && typeof tracked.跟踪 === 'object' ? str((tracked.跟踪 as Raw).方式) : ''
    if (!how.includes('SAM')) {
      notes.push(`${spec.label}没走智能抠像（SAM 2.1 模型没装时退回按颜色分割），边缘可能不干净：请用户在效果「自定义抠像」的面板里下载智能抠像模型（约 190 MB），装好后重做这一步`)
    }
  }
  const layer = read(timelineId).timeline.clips.find((clip) => clip.id === layerId)
  if (!layer) return undo('抠好的那层读不回来')

  // ④ 外观：入场动画 → 纯色剪影 / 闪色 → 描边 → 发光
  const look = spec.look
  if (look.enter) {
    const done = await addEffectOn(deps, layer, MATTE_ENTER_ID, from, to, fps, look.enter)
    if (!done.ok) notes.push(`入场动画没加上：${done.message}`)
    else if (done.rejected) notes.push(`入场动画有参数被拒：${JSON.stringify(done.rejected).slice(0, 160)}`)
  }
  if (look.clones) {
    const done = await addEffectOn(deps, layer, MATTE_CLONES_ID, from, to, fps, look.clones)
    if (!done.ok) notes.push(`克隆阵列没加上：${done.message}`)
    else if (done.rejected) notes.push(`克隆阵列有参数被拒：${JSON.stringify(done.rejected).slice(0, 160)}`)
  }
  if (look.fill) {
    const done = await addEffectOn(deps, layer, SILHOUETTE_FLASH_ID, from, to, fps, { mode: 'hold', color: look.fill })
    if (!done.ok) notes.push(`纯色剪影没加上：${done.message}`)
  } else if (look.flash && look.flash.times.length) {
    const done = await addEffectOn(deps, layer, SILHOUETTE_FLASH_ID, from, to, fps, {
      mode: 'times',
      times: look.flash.times.map((t) => r4(t)).join(','),
      frames: look.flash.frames,
      color: look.flash.color
    })
    if (!done.ok) notes.push(`闪色没加上：${done.message}`)
  }
  if (look.stroke) {
    const done = await addEffectOn(deps, layer, 'fx-outline', from, to, fps, { color: look.stroke.color, width: look.stroke.width, softness: 1, opacity: 1 })
    if (!done.ok) notes.push(`描边没加上：${done.message}`)
  }
  if (look.glow) {
    const done = await addEffectOn(deps, layer, 'fx-glow', from, to, fps, { size: look.glow, color: look.stroke?.color ?? look.fill ?? '#FFFFFF', opacity: 0.85 })
    if (!done.ok) notes.push(`发光没加上：${done.message}`)
  }
  const created = read(timelineId).timeline.clips.filter((clip) => !clipsBefore.has(clip.id)).map((clip) => clip.id)
  return { ok: true, layerId, trackId, created, notes }
}

// ── 拍点（时间线上的配乐） ─────────────────────────────────────────────

export type Grid = { beats: number[]; beatSec: number; source: string }

/** 时间线上配乐的拍点（时间线秒）；没有配乐 / 测不出返回 null，工具按秒数默认值走 */
export async function timelineBeats(args: Raw, project: Project, timeline: Timeline): Promise<Grid | null> {
  if (args.beats === false) return null
  const music = pickMusic(args, project, timeline)
  if ('error' in music || !music.clip) return null
  const beats = await musicBeats(music.asset, num(args.bpm))
  if ('error' in beats) return null
  const fps = Math.max(1, project.fps)
  const clip = music.clip
  const t0 = clip.startFrame / fps
  const in0 = clip.inFrame / fps
  const end = clipEndFrame(clip) / fps
  const list = beats.beats.map((b) => t0 + (b - in0)).filter((t) => t >= t0 - 1e-3 && t <= end + 1e-3)
  if (list.length < 2) return null
  return { beats: list, beatSec: beats.beatSec, source: `${music.asset.name}（${beats.source}）` }
}

/** 拍子 + 半拍 */
export function halfGrid(beats: number[]): number[] {
  const out: number[] = []
  for (let i = 0; i < beats.length; i += 1) {
    out.push(beats[i])
    if (i + 1 < beats.length) out.push((beats[i] + beats[i + 1]) / 2)
  }
  return out
}

const nearest = (list: number[], t: number): number => list.reduce((best, v) => (Math.abs(v - t) < Math.abs(best - t) ? v : best), list[0] ?? t)

// ── matte_preroll ─────────────────────────────────────────────────────

type Sync = 'live' | 'shift' | 'short'

/** 剪切点：clipId 指 B（side:"in"）或 A（side:"out"）；或者 atSec 指剪切点 */
function locateCut(project: Project, timeline: Timeline, args: Raw, side: 'in' | 'out'): { a?: Clip; b?: Clip; cut: number } | { error: string } {
  const fps = Math.max(1, project.fps)
  const order = new Map(timeline.tracks.map((track, index) => [track.id, index]))
  const pics = timeline.clips.filter((clip) => isPicture(project, clip))
  const lowestFirst = (list: Clip[]): Clip[] => [...list].sort((x, y) => (order.get(y.trackId) ?? 0) - (order.get(x.trackId) ?? 0))
  const id = str(args.clipId)
  let cut: number
  let pivot: Clip | undefined
  if (id) {
    pivot = timeline.clips.find((clip) => clip.id === id)
    if (!pivot) return { error: `找不到片段 ${id}` }
    if (!isPicture(project, pivot)) return { error: '这条不是实拍画面（视频 / 图片）片段' }
    cut = side === 'in' ? pivot.startFrame : clipEndFrame(pivot)
  } else {
    const at = num(args.atSec ?? args.cutSec)
    if (at === undefined) return { error: '要给 clipId（下一段画面）或 atSec（剪切点在第几秒）' }
    const wanted = Math.round(at * fps)
    const near = lowestFirst(pics.filter((clip) => Math.abs((side === 'in' ? clip.startFrame : clipEndFrame(clip)) - wanted) <= 2))
    pivot = near[0]
    if (!pivot) {
      const cuts = [...new Set(pics.map((clip) => clip.startFrame))].filter((f) => f > 0).sort((x, y) => Math.abs(x - wanted) - Math.abs(y - wanted)).slice(0, 4)
      return { error: `${r2(at)} 秒附近没有剪切点${cuts.length ? `（最近的几个：${cuts.map((f) => `${r2(f / fps)}s`).join('、')}）` : ''}` }
    }
    cut = side === 'in' ? pivot.startFrame : clipEndFrame(pivot)
  }
  const other = side === 'in'
    ? lowestFirst(pics.filter((clip) => clip.id !== pivot?.id && clipEndFrame(clip) >= cut - 1 && clipEndFrame(clip) <= cut + 1))[0]
    : lowestFirst(pics.filter((clip) => clip.id !== pivot?.id && Math.abs(clip.startFrame - cut) <= 1))[0]
  return side === 'in' ? { a: other, b: pivot, cut } : { a: pivot, b: other, cut }
}

type TargetPlan = {
  n: number
  prompt: Prompt
  subject: Subject
  lead: number
  sourceIn: number
  sync: Sync
  look: Look
  notes: string[]
}

async function prerollTool(args: Raw, deps: MattePrerollDeps): Promise<AgentToolResult> {
  const project = useEditor.getState().project
  const timelineId = project.activeTimelineId
  const timeline = getTimeline(project, timelineId)
  const fps = Math.max(1, project.fps)
  const side: 'in' | 'out' = str(args.side) === 'out' ? 'out' : 'in'
  const located = locateCut(project, timeline, args, side)
  if ('error' in located) return fail(located.error)
  const { a, b, cut } = located
  const source = side === 'in' ? b : a
  if (!source) return fail(side === 'in' ? '剪切点后面没有画面' : '剪切点前面没有画面')
  const asset = assetOf(project, source)
  if (!asset || (asset.kind !== 'video' && asset.kind !== 'image')) return fail('取主体的那段不是视频 / 图片素材')

  // 提前量：给了就用；有配乐就按一拍（快歌两拍、慢歌半拍）并让出现那一下落在拍 / 半拍上；都没有 0.5 秒
  const grid = await timelineBeats(args, project, timeline)
  const notes: string[] = []
  const leadArg = num(args.leadFrames) ?? (num(args.leadSec) !== undefined ? Math.round((num(args.leadSec) as number) * fps) : undefined)
  let lead: number
  if (leadArg !== undefined) lead = Math.round(leadArg)
  else if (side === 'out') lead = 2
  else if (grid) {
    const beat = grid.beatSec
    const want = beat < 0.3 ? beat * 2 : beat > 0.75 ? beat / 2 : beat
    const start = nearest(halfGrid(grid.beats), cut / fps - want)
    lead = Math.round((cut / fps - start) * fps)
    if (lead < 3) lead = Math.round(want * fps)
    notes.push(`提前量按配乐一拍算（${grid.source}，一拍 ${r2(beat)} 秒），主体出现那一下落在拍点上`)
  } else lead = Math.round(0.5 * fps)
  lead = clamp(lead, side === 'out' ? 1 : 2, Math.round(3 * fps))
  if (side === 'in') lead = Math.min(lead, cut)
  if (lead < 1) return fail('剪切点就在时间线开头，前面没地方提前')
  if (grid && side === 'in') {
    const off = Math.abs(nearest(grid.beats, cut / fps) - cut / fps)
    if (off > 0.08) notes.push(`剪切点离最近的拍点差 ${r2(off)} 秒：参考片的整幅切换都卡在拍 / 起音上，必要时先把剪切点挪到拍上再做`)
  }

  // 几个目标（多元素逐个累加）
  const rawTargets = Array.isArray(args.targets) && args.targets.length ? (args.targets as unknown[]).slice(0, 6) : [{}]
  const baseLook: Raw = {}
  for (const key of [...ENTER_KEYS, 'fill', 'stroke', 'strokeColor', 'glow']) if (args[key] !== undefined) baseLook[key] = args[key]
  // 离场残影默认是纯白剪影
  if (side === 'out' && baseLook.fill === undefined && args.live !== true) baseLook.fill = '#FFFFFF'
  const step = rawTargets.length > 1 ? Math.max(2, Math.round((grid ? grid.beatSec / 2 : 0.28) * fps)) : 0
  const sourceFrames = asset.kind === 'video' ? Math.max(1, asset.durationFrames) : Number.POSITIVE_INFINITY
  const syncArg = str(args.sync)
  const plans: TargetPlan[] = []
  const skipped: string[] = []
  rawTargets.forEach((entry, index) => {
    const raw = (entry && typeof entry === 'object' ? entry : {}) as Raw
    const prompt = { ...promptOf(args), ...promptOf(raw) }
    const subject = subjectOf({ ...args, ...raw }, prompt, 'person')
    const own = num(raw.leadFrames) ?? (num(raw.leadSec) !== undefined ? Math.round((num(raw.leadSec) as number) * fps) : undefined)
    let n = own !== undefined ? Math.round(own) : rawTargets.length > 1 ? Math.min(lead + step * (rawTargets.length - 1) - step * index, side === 'in' ? cut : Number.POSITIVE_INFINITY) : lead
    n = Math.max(1, n)
    const tnotes: string[] = []
    let sync: Sync = 'live'
    let sourceIn: number
    if (asset.kind === 'image') {
      sourceIn = 0
    } else if (side === 'in') {
      const head = source.inFrame
      const wantShift = syncArg === 'shift'
      // 人在动：宁可提前量短一点也要「活的」（错位会让人往回跳）；live 强制要活的
      const shorten = !wantShift && (syncArg === 'live' || (subject === 'person' && head >= Math.max(3, Math.round(n / 2))))
      if (!wantShift && head >= n) sourceIn = source.inFrame - n
      else if (shorten) {
        if (head < 2) {
          skipped.push(`${rawTargets.length > 1 ? `第 ${index + 1} 个目标：` : ''}B 是从素材第 ${head} 帧用起的，前面没有余量做「活的」提前预显（sync:"shift" 用时间错位，或者先把 B 的入点往后挪几帧）`)
          return
        }
        sync = 'short'
        tnotes.push(`素材前面只有 ${head} 帧余量，提前量从 ${n} 帧缩到 ${head} 帧`)
        n = head
        sourceIn = 0
      } else {
        sync = 'shift'
        sourceIn = source.inFrame
        if (sourceIn + n > sourceFrames) n = Math.max(1, sourceFrames - sourceIn)
        if (!wantShift) tnotes.push(`素材前面余量不够（${head} 帧），改成时间错位：提前出现的主体用的是 B 开头那 ${n} 帧，切过去时会往回跳 ${n} 帧（静物看不出来；人在动就把 B 的入点往后挪一点再做）`)
      }
    } else {
      const tail = sourceFrames - source.outFrame
      if (syncArg !== 'shift' && tail >= n) sourceIn = source.outFrame
      else {
        sync = 'shift'
        sourceIn = Math.max(0, source.outFrame - n)
        if (syncArg !== 'shift') tnotes.push(`素材后面余量不够（${tail} 帧），残影用的是 A 最后 ${n} 帧（纯色剪影看不出来）`)
      }
    }
    plans.push({ n: index + 1, prompt, subject, lead: n, sourceIn, sync, look: lookOf(raw, baseLook), notes: tnotes })
  })
  if (!plans.length) return fail(skipped.join('；') || '一个目标都排不出来')
  if (skipped.length) notes.push(...skipped)

  for (const p of plans) {
    if (p.subject !== 'window') continue
    const box = p.prompt.box
    if (!box || box[2] <= box[0] || box[3] <= box[1]) {
      return fail('第 ' + p.n + ' 个几何窗需要有效的 box [左,上,右,下]，坐标范围 0–1，右下角要大于左上角')
    }
  }

  const winOf = (p: TargetPlan): { from: number; to: number } => (side === 'in' ? { from: cut - p.lead, to: cut } : { from: cut, to: cut + p.lead })
  const describe = plans.map((p) => {
    const w = winOf(p)
    return {
      目标: p.n,
      主体:
        p.subject === 'person'
          ? '人像（按 AI 剪辑抠像设置）'
          : p.subject === 'window'
            ? `几何窗（${p.prompt.shape ?? 'rect'}）`
            : `物体（SAM：${p.prompt.points ? `${p.prompt.points.length} 个点` : p.prompt.box ? '框选' : '人脸'}）`,
      时间: `${r2(w.from / fps)}–${r2(w.to / fps)} 秒（${p.lead} 帧）`,
      同步: p.sync === 'live' ? (side === 'out' ? '活的（A 延续到切点之后）' : '活的（B 提前开始播）') : p.sync === 'short' ? '活的（提前量缩短）' : '时间错位',
      入场: p.look.enter ? str(p.look.enter.enter) || 'pop' : 'pop 硬出现',
      ...(p.look.fill ? { 剪影: p.look.fill } : {}),
      ...(p.look.stroke ? { 描边: `${p.look.stroke.width}px ${p.look.stroke.color}` } : {}),
      ...(p.notes.length ? { 说明: p.notes } : {})
    }
  })
  if (args.dryRun === true) return json({ ok: true, dryRun: true, 剪切点: `${r2(cut / fps)} 秒`, 方向: side === 'in' ? '抠像入场（B 的主体提前出现）' : '离场残影（A 的主体多留几帧）', 会做: describe, ...(notes.length ? { 说明: notes } : {}) })

  const mattingFx = plans.some((p) => p.subject === 'person') ? await deps.mattingEffect() : null
  const done: Array<{ n: number; layerId: string; notes: string[] }> = []
  const failed: string[] = []
  for (const p of plans) {
    const w = winOf(p)
    const res = await buildMatteLayer(
      {
        timelineId,
        startFrame: w.from,
        frames: w.to - w.from,
        assetId: source.assetId,
        sourceIn: p.sourceIn,
        face: source.face,
        speedFrom: source,
        hostTrackId: side === 'in' ? (a?.trackId ?? source.trackId) : (b?.trackId ?? source.trackId),
        mirror: { clip: source, frame: side === 'in' ? source.startFrame : Math.max(source.startFrame, clipEndFrame(source) - 1) },
        subject: p.subject,
        prompt: p.prompt,
        refLocal: side === 'in' ? w.to - w.from - 1 : 0,
        look: p.look,
        label: plans.length > 1 ? `第 ${p.n} 个目标` : '主体'
      },
      deps,
      mattingFx
    )
    if (!res.ok) failed.push(`${plans.length > 1 ? `第 ${p.n} 个目标：` : ''}${res.message}`)
    else done.push({ n: p.n, layerId: res.layerId, notes: [...p.notes, ...res.notes] })
  }
  previewLog.info('agent', '抠像入场', { side, cut, targets: plans.length, ok: done.length, failed: failed.length })
  if (!done.length) return fail(failed.join('；'), { 计划: describe })
  const earliest = Math.min(...plans.map((p) => winOf(p).from))
  const capture = side === 'in' ? [earliest + Math.floor((cut - earliest) / 2), cut - 1, cut] : [cut, cut + Math.max(0, Math.min(...plans.map((p) => p.lead)) - 1), cut + Math.max(...plans.map((p) => p.lead))]
  return json({
    ok: true,
    message:
      side === 'in'
        ? `抠像入场做好了：剪切点 ${r2(cut / fps)} 秒前，下一段的${plans.length > 1 ? ` ${done.length} 个主体逐个` : '主体'}先叠在上一段上，到剪切点整幅切过去`
        : `离场残影做好了：${r2(cut / fps)} 秒切过去之后，上一段的主体${plans[0].look.fill ? '以纯色剪影' : ''}多留 ${plans[0].lead} 帧`,
    剪切点: `${r2(cut / fps)} 秒`,
    做了: describe.filter((d) => done.some((x) => x.n === d.目标)),
    抠好的层: done.map((d) => d.layerId),
    ...(failed.length ? { 没做成: failed } : {}),
    ...(notes.length || done.some((d) => d.notes.length) ? { 说明: [...notes, ...done.flatMap((d) => d.notes)] } : {}),
    抓帧: capture.map((f) => r2(f / fps)),
    检查:
      side === 'in'
        ? '抓帧看：提前出现的主体位置 / 大小和剪切后那一帧是不是一模一样（不一样多半是 B 上的变换没对上）、边缘干不干净（人像漏背景就换 fx-birefnet 重抠，物体多抠少抠就用 bgPoints / points 重做）、出现那一下是不是卡在拍上'
        : '抓帧看：切过去之后那几帧上一段的主体剪影是不是还在原位、剪影边缘干不干净',
    怎么改:
      '重做：先撤销（或删掉返回的层），再调 matte_preroll；只改出场方式 / 剪影颜色 / 描边：set_packaging_params 改那层上面的 fx-matte-enter / fx-silhouette-flash / fx-outline'
  })
}

// ── matte_layer ───────────────────────────────────────────────────────

function timesOf(value: unknown): number[] {
  const raw = Array.isArray(value) ? value : typeof value === 'string' ? value.split(/[\s,，;；、]+/) : typeof value === 'number' ? [value] : []
  return raw.map((v) => Number(v)).filter((v) => Number.isFinite(v) && v >= 0).sort((x, y) => x - y)
}

async function layerTool(args: Raw, deps: MattePrerollDeps): Promise<AgentToolResult> {
  const project = useEditor.getState().project
  const timelineId = project.activeTimelineId
  const timeline = getTimeline(project, timelineId)
  const fps = Math.max(1, project.fps)
  const order = new Map(timeline.tracks.map((track, index) => [track.id, index]))
  const id = str(args.clipId)
  const startArg = num(args.startSec)
  let host = id ? timeline.clips.find((clip) => clip.id === id) : undefined
  if (!host && !id && startArg !== undefined) {
    const f = Math.round(startArg * fps) + 1
    host = timeline.clips
      .filter((clip) => isPicture(project, clip) && clip.startFrame <= f && f < clipEndFrame(clip))
      .sort((x, y) => (order.get(x.trackId) ?? 0) - (order.get(y.trackId) ?? 0))[0]
  }
  if (!host) return fail(id ? `找不到片段 ${id}` : '要给 clipId（要抠的那段画面），或者 startSec（取那一刻最上面的实拍画面）')
  if (!isPicture(project, host)) return fail('这条不是实拍画面（视频 / 图片）片段')
  const from = Math.max(host.startFrame, startArg !== undefined ? Math.round(startArg * fps) : host.startFrame)
  const endArg = num(args.endSec)
  const to = Math.min(clipEndFrame(host), endArg !== undefined ? Math.round(endArg * fps) : clipEndFrame(host))
  if (to - from < 1) return fail('这段时间不在这条片段里')
  const prompt = promptOf(args)
  const subject = subjectOf(args, prompt, 'person')
  const look = lookOf(args)
  const flashTimes = timesOf(args.flashAtSec)
    .map((t) => t - from / fps)
    .filter((t) => t >= -1e-3 && t < (to - from) / fps)
  if (flashTimes.length && !look.fill) {
    look.flash = { times: flashTimes.map((t) => Math.max(0, t)), frames: Math.round(clamp(num(args.flashFrames) ?? 2, 1, 12)), color: colorOf(args.flashColor, '#FFFFFF') }
  } else if (timesOf(args.flashAtSec).length && !flashTimes.length) {
    return fail('flashAtSec 里的时间都不在这一段里（用时间线上的绝对秒数）')
  }
  const refAbs = num(args.atSec)
  const refLocal = refAbs !== undefined ? Math.round(refAbs * fps) - from : Math.floor((to - from) / 2)
  if (args.dryRun === true) {
    return json({
      ok: true,
      dryRun: true,
      会做: {
        画面: `${r2(from / fps)}–${r2(to / fps)} 秒`,
        主体: subject === 'person' ? '人像' : subject === 'window' ? `几何窗（${prompt.shape ?? 'rect'}）` : '物体（SAM）',
        ...(look.enter ? { 入场: look.enter } : {}),
        ...(look.fill ? { 剪影: look.fill } : {}),
        ...(look.flash ? { 闪色: `${look.flash.times.length} 次，每次 ${look.flash.frames} 帧` } : {}),
        ...(look.stroke ? { 描边: look.stroke } : {})
      }
    })
  }
  // 素材本身就是透明背景（预先抠好的人像、Blender 导出的透明角色）：不用再抠，这条片段本身就是抠好的层
  const hostAsset = project.assets.find((a) => a.id === host.assetId)
  const plainLook = !look.enter && !look.fill && !look.flash && !look.stroke && !look.glow && !look.clones
  if (subject === 'person' && hostAsset?.alpha && plainLook) {
    return json({
      ok: true,
      message: `这条素材本身就是透明背景，不用抠：直接把它当抠好的层（下面没有原背景，需要背景的话自己在下面垫一层）`,
      抠好的层: host.id,
      抓帧: [r2((from + Math.min(to - from - 1, 2)) / fps), r2((from + to) / 2 / fps)]
    })
  }
  const mattingFx = subject === 'person' ? await deps.mattingEffect() : null
  const res = await buildMatteLayer(
    {
      timelineId,
      startFrame: from,
      frames: to - from,
      assetId: host.assetId,
      sourceIn: host.inFrame + (from - host.startFrame),
      face: host.face,
      speedFrom: host,
      hostTrackId: host.trackId,
      mirror: { clip: host, frame: from },
      subject,
      prompt,
      refLocal,
      depthOcclusion: subject==='person' && args.__depthOcclusion===true,
      look,
      label: '主体'
    },
    deps,
    mattingFx
  )
  if (!res.ok) return fail(res.message)
  previewLog.info('agent', '抠出一层', { subject, from, to, flashes: look.flash?.times.length ?? 0 })
  return json({
    ok: true,
    message: `抠好了：${r2(from / fps)}–${r2(to / fps)} 秒的${subject === 'person' ? '人物' : subject === 'window' ? '几何窗那一块' : '主体'}复制到上层、只留${subject === 'window' ? '窗里那块' : '主体'}（原画面原样在下面）`,
    抠好的层: res.layerId,
    ...(res.notes.length ? { 说明: res.notes } : {}),
    抓帧: [r2((from + Math.min(to - from - 1, 2)) / fps), ...(look.flash ? look.flash.times.slice(0, 2).map((t) => r2(from / fps + t + 0.5 / fps)) : [r2((from + to) / 2 / fps)])],
    下一步:
      '这层上面可以接着叠：add_effect fx-silhouette-flash（卡点闪白 / 纯色剪影）、fx-matte-enter（入场动画）、fx-outline（白描边）、fx-glow（发光）、fx-matte-text（字在主体后）；clipId 用「抠好的层」'
  })
}

// ── matte_lock_swap ───────────────────────────────────────────────────

async function lockSwapTool(args: Raw, deps: MattePrerollDeps): Promise<AgentToolResult> {
  const project = useEditor.getState().project
  const timelineId = project.activeTimelineId
  const timeline = getTimeline(project, timelineId)
  const fps = Math.max(1, project.fps)
  const order = new Map(timeline.tracks.map((track, index) => [track.id, index]))
  const id = str(args.clipId)
  const startArg = num(args.startSec)
  let host = id ? timeline.clips.find((clip) => clip.id === id) : undefined
  if (!host && !id && startArg !== undefined) {
    const f = Math.round(startArg * fps) + 1
    host = timeline.clips
      .filter((clip) => isPicture(project, clip) && clip.startFrame <= f && f < clipEndFrame(clip))
      .sort((x, y) => (order.get(y.trackId) ?? 0) - (order.get(x.trackId) ?? 0))[0]
  }
  if (!host) return fail(id ? `找不到片段 ${id}` : '要给 clipId（人物那段画面），或者 startSec')
  if (!isPicture(project, host)) return fail('这条不是实拍画面（视频 / 图片）片段')
  const from = Math.max(host.startFrame, startArg !== undefined ? Math.round(startArg * fps) : host.startFrame)
  const endArg = num(args.endSec)
  const to = Math.min(clipEndFrame(host), endArg !== undefined ? Math.round(endArg * fps) : clipEndFrame(host))
  if (to - from < Math.round(0.3 * fps)) return fail('这段太短（不到 0.3 秒）')

  // 背景素材
  const rawBg = Array.isArray(args.backgrounds) ? (args.backgrounds as unknown[]) : []
  const bgs: Array<{ asset: Asset; inSec?: number }> = []
  for (const entry of rawBg) {
    const ref = typeof entry === 'string' ? entry : entry && typeof entry === 'object' ? str((entry as Raw).assetId ?? (entry as Raw).asset) : ''
    const asset = project.assets.find((item) => item.id === ref) ?? project.assets.find((item) => item.name === ref)
    if (!asset) return fail(`素材库里没有「${ref}」`)
    if (asset.kind !== 'video' && asset.kind !== 'image') return fail(`「${asset.name}」不是视频 / 图片`)
    bgs.push({ asset, ...(entry && typeof entry === 'object' && num((entry as Raw).inSec) !== undefined ? { inSec: num((entry as Raw).inSec) } : {}) })
  }
  if (!bgs.length) return fail('要给 backgrounds（换上去的背景素材 id 列表，按出场顺序）')

  // 切换点：switchSec 点名 > every（拍 / 半拍 / 两拍 / 秒数）按配乐拍点 > 每 0.5 秒
  let switches = timesOf(args.switchSec).map((t) => Math.round(t * fps)).filter((f) => f > from && f < to)
  const notes: string[] = []
  if (!switches.length) {
    const every = args.every
    const grid = await timelineBeats(args, project, timeline)
    let marks: number[] = []
    if (grid && num(every) === undefined) {
      const base = every === 'half' ? halfGrid(grid.beats) : every === '2beats' ? grid.beats.filter((_, i) => i % 2 === 0) : grid.beats
      marks = base.map((t) => Math.round(t * fps))
      notes.push(`切换点踩配乐的${every === 'half' ? '半拍' : every === '2beats' ? '每两拍' : '拍'}（${grid.source}）`)
    } else {
      const stepSec = (num(every) ?? 0) > 0 ? (num(every) as number) : 0.5
      const step = Math.max(2, Math.round(stepSec * fps))
      for (let f = from + step; f < to; f += step) marks.push(f)
      notes.push(grid ? `按每 ${r2(step / fps)} 秒换一次` : `时间线上没有配乐（或测不出拍点），按每 ${r2(step / fps)} 秒换一次；要踩拍就先铺配乐，或者 switchSec 点名`)
    }
    switches = marks.filter((f) => f > from + 1 && f < to - 1)
  }
  if (args.fromStart === true) switches = [from, ...switches.filter((f) => f > from)]
  if (!switches.length) return fail('这段时间里排不出切换点（switchSec 给的时间要落在这段里）')
  const minLen = 2
  const segs: Array<{ from: number; to: number; bg: (typeof bgs)[number] }> = []
  switches.forEach((s, i) => {
    const e = i + 1 < switches.length ? switches[i + 1] : to
    if (e - s >= minLen) segs.push({ from: s, to: e, bg: bgs[segs.length % bgs.length] })
  })
  if (!segs.length) return fail('切换点太密，每段不到 2 帧')
  const first = segs[0].from
  const prompt = promptOf(args)
  const subject = subjectOf(args, prompt, 'person')
  const look = lookOf(args)
  const plan = segs.map((s, i) => ({ 段: i + 1, 时间: `${r2(s.from / fps)}–${r2(s.to / fps)} 秒`, 背景: s.bg.asset.name }))
  if (args.dryRun === true) return json({ ok: true, dryRun: true, 人物段: `${r2(from / fps)}–${r2(to / fps)} 秒`, 原背景到: `${r2(first / fps)} 秒`, 换景: plan, 说明: notes })

  const mattingFx = subject === 'person' ? await deps.mattingEffect() : null
  if (subject === 'person' && !mattingFx) return fail('本机没装人像抠像模型（install_model 装 modnet-preview，约 25 MB）')
  const before = read(timelineId)
  const clipsBefore = new Set(before.timeline.clips.map((clip) => clip.id))
  const tracksBefore = new Set(before.timeline.tracks.map((track) => track.id))
  const undo = (message: string): AgentToolResult => {
    rollback(timelineId, clipsBefore, tracksBefore)
    return fail(message)
  }
  // 背景轨插在宿主的效果轨上方，人物层再插在背景轨上方
  const anchor = anchorTrack(before.project, before.timeline, host.trackId, first, to)
  useEditor.getState().insertTrackBeside(anchor, 'above', timelineId)
  const bgTrack = useEditor.getState().selectedTrackId
  if (!bgTrack || tracksBefore.has(bgTrack)) return undo('背景轨建不出来')
  const bgClips: string[] = []
  for (const s of segs) {
    const len = s.to - s.from
    const placed = deps.placeAssetOnTrack(s.bg.asset.id, bgTrack, s.from, timelineId, s.bg.asset.kind === 'video' ? Math.min(len, Math.max(1, s.bg.asset.durationFrames)) : len)
    if (!placed.ok) return undo(`背景「${s.bg.asset.name}」放不上去：${placed.message}`)
    if (s.bg.asset.kind === 'video') {
      const total = Math.max(1, s.bg.asset.durationFrames)
      const use = Math.min(len, total)
      const wanted = s.bg.inSec !== undefined ? Math.round(s.bg.inSec * fps) : Math.round(Math.max(0, total - use) * 0.3)
      const inFrame = clamp(wanted, 0, Math.max(0, total - use))
      useEditor.getState().patchClip(placed.clipId, { startFrame: s.from, inFrame, outFrame: inFrame + use, volume: 0, hasAudio: false }, timelineId)
      if (use < len) notes.push(`背景「${s.bg.asset.name}」只有 ${r2(total / fps)} 秒，那一段后半截露出原背景`)
    } else {
      useEditor.getState().patchClip(placed.clipId, { startFrame: s.from, inFrame: 0, outFrame: len }, timelineId)
    }
    bgClips.push(placed.clipId)
  }
  const res = await buildMatteLayer(
    {
      timelineId,
      startFrame: first,
      frames: to - first,
      assetId: host.assetId,
      sourceIn: host.inFrame + (first - host.startFrame),
      face: host.face,
      speedFrom: host,
      aboveTrackId: bgTrack,
      hostTrackId: host.trackId,
      mirror: { clip: host, frame: first },
      subject,
      prompt,
      refLocal: 0,
      look,
      label: '人物'
    },
    deps,
    mattingFx
  )
  if (!res.ok) return undo(res.message)
  // 背景在人物抠好之后再填满：填满用的变换才会紧贴着背景（落在背景和人物之间）
  let filled = 0
  for (const clipId of bgClips) {
    const out = deps.autoFillClip(clipId, timelineId, { maxCropPercent: 100 })
    if (out.filled) filled += 1
  }
  previewLog.info('agent', '人物锁定换背景', { segments: segs.length, subject, filled })
  return json({
    ok: true,
    message: `人物锁定换背景做好了：${r2(first / fps)} 秒起人物不动，背后换了 ${segs.length} 次景`,
    换景: plan,
    抠好的层: res.layerId,
    ...(notes.length || res.notes.length ? { 说明: [...notes, ...res.notes] } : {}),
    抓帧: segs.slice(0, 3).map((s) => r2((s.from + 1) / fps)),
    检查: '抓帧看：人物边缘有没有原背景的残边（有就换 fx-birefnet 重抠）、背景有没有黑边、人物和新背景的光线色调差得多不多（差太多给人物层加一点 fx-color 压一压）'
  })
}

// ── matte_fill ────────────────────────────────────────────────────────

/**
 * 剪影当窗口（参考片 Moments that shaped me / 39.does any spot / 44.take me）：人物轮廓里换成别的素材，背景不变。
 *
 * 叠法（从下往上）：原画面 → 「填进剪影的素材」轨（每段 everyFrames 帧，轮着用）→ 每一串连着的素材上一条 fx-image-mask
 * （channel=alpha、reveal，素材位收上方的人物层）→ 抠好的人物层（被素材位收走，不单独画）。
 * 留原人物的那几段不放素材也不放遮罩：人物层照常画，看到的就是原来的人。
 */
async function fillTool(args: Raw, deps: MattePrerollDeps): Promise<AgentToolResult> {
  const project = useEditor.getState().project
  const timelineId = project.activeTimelineId
  const timeline = getTimeline(project, timelineId)
  const fps = Math.max(1, project.fps)
  const order = new Map(timeline.tracks.map((track, index) => [track.id, index]))
  const id = str(args.clipId)
  const startArg = num(args.startSec)
  let host = id ? timeline.clips.find((clip) => clip.id === id) : undefined
  if (!host && !id && startArg !== undefined) {
    const f = Math.round(startArg * fps) + 1
    host = timeline.clips
      .filter((clip) => isPicture(project, clip) && clip.startFrame <= f && f < clipEndFrame(clip))
      .sort((x, y) => (order.get(y.trackId) ?? 0) - (order.get(x.trackId) ?? 0))[0]
  }
  if (!host) return fail(id ? `找不到片段 ${id}` : '要给 clipId（人物那段画面），或者 startSec')
  if (!isPicture(project, host)) return fail('这条不是实拍画面（视频 / 图片）片段')
  const from = Math.max(host.startFrame, startArg !== undefined ? Math.round(startArg * fps) : host.startFrame)
  const endArg = num(args.endSec)
  const to = Math.min(clipEndFrame(host), endArg !== undefined ? Math.round(endArg * fps) : clipEndFrame(host))
  if (to - from < Math.round(0.3 * fps)) return fail('这段太短（不到 0.3 秒）')

  const rawFills = Array.isArray(args.fills) ? (args.fills as unknown[]) : []
  const fills: Array<{ asset: Asset; inSec?: number }> = []
  for (const entry of rawFills) {
    const ref = typeof entry === 'string' ? entry : entry && typeof entry === 'object' ? str((entry as Raw).assetId ?? (entry as Raw).asset) : ''
    const asset = project.assets.find((item) => item.id === ref) ?? project.assets.find((item) => item.name === ref)
    if (!asset) return fail(`素材库里没有「${ref}」`)
    if (asset.kind !== 'video' && asset.kind !== 'image') return fail(`「${asset.name}」不是视频 / 图片`)
    fills.push({ asset, ...(entry && typeof entry === 'object' && num((entry as Raw).inSec) !== undefined ? { inSec: num((entry as Raw).inSec) } : {}) })
  }
  if (!fills.length) return fail('要给 fills（填进人物轮廓的素材 id 列表，按出场顺序轮着用）')

  // 每段多长：everyFrames（参考片 3 帧）> every 秒数 / 拍点 > 3 帧
  const notes: string[] = []
  let marks: number[] = []
  const everyFrames = num(args.everyFrames)
  const every = args.every
  if (everyFrames === undefined && every !== undefined && num(every) === undefined) {
    const grid = await timelineBeats(args, project, timeline)
    if (grid) {
      const base = every === 'half' ? halfGrid(grid.beats) : every === '2beats' ? grid.beats.filter((_, i) => i % 2 === 0) : grid.beats
      marks = base.map((t) => Math.round(t * fps)).filter((f) => f > from && f < to)
      notes.push(`按配乐的${every === 'half' ? '半拍' : every === '2beats' ? '每两拍' : '拍'}换（${grid.source}）`)
    } else notes.push('时间线上没有配乐（或测不出拍点），按每 3 帧换')
  }
  if (!marks.length) {
    const step = Math.max(1, Math.round(everyFrames ?? (num(every) !== undefined ? (num(every) as number) * fps : 3)))
    for (let f = from + step; f < to; f += step) marks.push(f)
  }
  const bounds = [from, ...marks, to]
  const keepEvery = Math.max(0, Math.round(num(args.keepOriginal) ?? 0))
  type Seg = { from: number; to: number; fill: (typeof fills)[number] | null }
  const segs: Seg[] = []
  let used = 0
  for (let i = 0; i + 1 < bounds.length; i += 1) {
    if (bounds[i + 1] - bounds[i] < 1) continue
    const original = keepEvery > 0 && (i + 1) % (keepEvery + 1) === 0
    segs.push({ from: bounds[i], to: bounds[i + 1], fill: original ? null : fills[used++ % fills.length] })
  }
  const prompt = promptOf(args)
  const subject = subjectOf(args, prompt, 'person')
  if (subject === 'window') return fail('剪影窗口要抠人或物体：subject 用 person / object')
  const opacity = clamp(num(args.opacity) ?? 1, 0.1, 1)
  const plan = { 段数: segs.length, 每段: `${r2((segs[0].to - segs[0].from) / fps)} 秒左右`, 留原人物: segs.filter((s) => !s.fill).length, 素材: fills.map((f) => f.asset.name) }
  if (args.dryRun === true) return json({ ok: true, dryRun: true, 人物段: `${r2(from / fps)}–${r2(to / fps)} 秒`, ...plan, ...(notes.length ? { 说明: notes } : {}) })

  const mattingFx = subject === 'person' ? await deps.mattingEffect() : null
  const before = read(timelineId)
  const clipsBefore = new Set(before.timeline.clips.map((clip) => clip.id))
  const tracksBefore = new Set(before.timeline.tracks.map((track) => track.id))
  const undo = (message: string): AgentToolResult => {
    rollback(timelineId, clipsBefore, tracksBefore)
    return fail(message)
  }
  // ① 先抠人物层（新轨插在宿主的效果轨上方）
  const res = await buildMatteLayer(
    {
      timelineId,
      startFrame: from,
      frames: to - from,
      assetId: host.assetId,
      sourceIn: host.inFrame + (from - host.startFrame),
      face: host.face,
      speedFrom: host,
      hostTrackId: host.trackId,
      mirror: { clip: host, frame: from },
      subject,
      prompt,
      refLocal: Math.floor((to - from) / 2),
      look: {},
      label: '人物'
    },
    deps,
    mattingFx
  )
  if (!res.ok) return undo(res.message)
  // ② 素材轨插在宿主效果轨上方、人物层下方
  const now = read(timelineId)
  const anchor = anchorTrack(now.project, now.timeline, host.trackId, from, to)
  useEditor.getState().insertTrackBeside(anchor, 'above', timelineId)
  const fillTrack = useEditor.getState().selectedTrackId
  if (!fillTrack || read(timelineId).timeline.tracks.every((t) => t.id !== fillTrack) || fillTrack === anchor) return undo('素材轨建不出来')
  const usedIn = new Map<string, number>()
  const runs: Array<{ first: string; from: number; to: number }> = []
  for (const s of segs) {
    if (!s.fill) continue
    const len = s.to - s.from
    const asset = s.fill.asset
    const placed = deps.placeAssetOnTrack(asset.id, fillTrack, s.from, timelineId, len)
    if (!placed.ok) return undo(`素材「${asset.name}」放不上去：${placed.message}`)
    if (asset.kind === 'video') {
      const total = Math.max(1, asset.durationFrames)
      // 同一条素材每次接着往后取（参考片里剪影里的画面是在动的）
      const start = usedIn.get(asset.id) ?? (s.fill.inSec !== undefined ? Math.round(s.fill.inSec * fps) : Math.round(total * 0.2))
      const inFrame = start + len <= total ? start : 0
      usedIn.set(asset.id, inFrame + len)
      useEditor.getState().patchClip(placed.clipId, { startFrame: s.from, inFrame, outFrame: inFrame + Math.min(len, total), volume: 0, hasAudio: false }, timelineId)
    } else {
      useEditor.getState().patchClip(placed.clipId, { startFrame: s.from, inFrame: 0, outFrame: len }, timelineId)
    }
    const last = runs[runs.length - 1]
    if (last && last.to === s.from) last.to = s.to
    else runs.push({ first: placed.clipId, from: s.from, to: s.to })
  }
  // ③ 每一串连着的素材上一条图像遮罩：素材位收上方的人物层，素材只在轮廓里露出来
  let masks = 0
  for (const run of runs) {
    const first = read(timelineId).timeline.clips.find((clip) => clip.id === run.first)
    if (!first) continue
    const done = await addEffectOn(deps, first, 'fx-image-mask', run.from, run.to, fps, { channel: 'alpha', mode: 'reveal', fit: 'cover' })
    if (!done.ok) return undo(`图像遮罩没加上：${done.message}`)
    masks += 1
    if (opacity < 0.999) {
      const op = await addEffectOn(deps, first, 'fx-opacity', run.from, run.to, fps, { amount: r2(opacity) })
      if (!op.ok) notes.push(`半透明没加上：${op.message}`)
    }
  }
  previewLog.info('agent', '剪影窗口', { segments: segs.length, runs: runs.length, subject })
  return json({
    ok: true,
    message: `剪影窗口做好了：${r2(from / fps)}–${r2(to / fps)} 秒人物轮廓里换了 ${segs.filter((s) => s.fill).length} 次画面${opacity < 0.999 ? `（${Math.round(opacity * 100)}% 不透明，双重曝光的感觉）` : ''}，背景不变`,
    ...plan,
    抠好的层: res.layerId,
    遮罩条: masks,
    ...(notes.length || res.notes.length ? { 说明: [...notes, ...res.notes] } : {}),
    抓帧: segs.filter((s) => s.fill).slice(0, 3).map((s) => r2((s.from + 0.5) / fps)),
    检查:
      '抓帧看：素材是不是只在人物轮廓里、轮廓外是不是原背景（轮廓外也被换了 = 遮罩收错了素材，看上方轨道有没有别的画面和它重叠）、轮廓和人对不对得齐（填的素材和人物画面比例不一样时会偏，换同比例的素材）'
  })
}

/** agentTools 分派进来：不是这组工具返回 null */
export async function runMattePrerollTool(name: string, args: Raw, deps: MattePrerollDeps): Promise<AgentToolResult | null> {
  if (!MATTE_PREROLL_TOOL_NAMES.has(name)) return null
  try {
    if (name === 'matte_preroll') return await prerollTool(args, deps)
    if (name === 'matte_layer') return await layerTool(args, deps)
    if (name === 'matte_fill') return await fillTool(args, deps)
    return await lockSwapTool(args, deps)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    previewLog.warn('agent', '抠像入场工具失败', { tool: name, message })
    return fail(`没做成：${message}`)
  }
}
