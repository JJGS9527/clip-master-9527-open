/**
 * 画面设计的两个工具：plan_visual_edit（逐句排手法，只出方案）+ apply_visual_edit（一次落地）。
 *
 * 规划逻辑在 visualEditPlan.ts（纯计算，离线可测）；这里负责读工程、拼素材库、把每一种手法翻译成
 * 现有的落地动作 —— 都走已经验证过的路子（place 素材 / add_effect / apply_matting / plan_packaging + batch_edit），
 * 不另起一套写工程的代码：
 *
 * | 手法 | 落地 |
 * | --- | --- |
 * | broll 切素材 | 素材放到口播上层轨、按台词收长短、取中段、静音、放大填满（图片加缓推） |
 * | pip 圆头像 | 素材上层轨（不填满）+ fx-split-head-bl/br：素材满屏，口播缩成角落圆头像（头像按人脸取景） |
 * | split 半屏 | 素材上层轨（不填满）+ fx-split-head-half-*：一半素材一半人物，人物格按人脸取景 |
 * | window 小窗 | 素材上层轨（不填满）+ fx-split-pip：人物满屏，素材小窗避开人头和字幕区（人脸旁 / 头顶留白 / 下巴下方） |
 * | punch 推近 | 口播上叠 fx-transform（焦点对人脸） |
 * | text_behind 字在人后 | 这一段口播复制到上层轨（只要画面）→ 复制品抠像 → 叠 fx-matte-text（behind）+ 原画面稍压暗 |
 * | spotlight 描边压暗 | 复制 → 抠像 → 复制品描一圈光（fx-outline）+ 原画面虚化压暗 |
 * | backdrop 站在素材前 | 素材垫在口播上一层当背景 → 复制 → 抠像：人站在素材前面 |
 * | card 包装卡片 | plan_packaging（角色 → kb- 组件、读得完的时长、题材配色、音效）→ batch_edit |
 *
 * 抠像为什么要先复制：抠像会把被抠的那一段整个换成透明素材，直接抠原片段原背景就没了，声音也跟着走。
 * 复制一份（静音）去抠，原片段原样留在下面 —— 背景、原声都在，人物那一层叠在上面。
 */

import { clipDurationFrames, clipEndFrame, folderPathLabel, getTimeline, type Asset, type Clip, type Project, type Timeline } from '@kb/project-schema'
import { toolEditor as useEditor } from '../store'
import type { AgentToolResult, AutoFillOutcome } from './agentTools'
import { anchorContext, anchorQuotes, isPackagingRole, planPackaging, type PackagingItemInput, type PackagingRole } from './agentPlanTools'
import { genrePreset } from './genrePresets'
import { formatTimecode } from './time'
import {
  MATERIAL_TECHNIQUES,
  MATTING_TECHNIQUES,
  VISUAL_RHYTHM,
  VISUAL_TECHNIQUES,
  faceFocus,
  focusOffset,
  hookWord,
  isVisualTechnique,
  layoutFor,
  planVisualEdit,
  quoteAt,
  windowPlace,
  windowSize,
  type MaterialInfo,
  type VisualIntensity,
  type VisualTechnique
} from './visualEditPlan'
import { brollTrack, topUpFill, type WebMediaToolDeps } from './webMediaTools'

export const VISUAL_EDIT_TOOL_NAMES: ReadonlySet<string> = new Set(['plan_visual_edit', 'apply_visual_edit'])

export type VisualEditToolDeps = WebMediaToolDeps & {
  /** inspect_assets 看过的素材画面描述（assetId → 描述） */
  inspectedDescriptions: () => Map<string, string>
  /** 本机能用的抠像效果（装了哪个模型就用哪个），一个都没装返回 null */
  mattingEffect: () => Promise<import('../../../shared/matting').AiMattingEffectId | null>
}

type Raw = Record<string, unknown>

const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value, null, 2) })
const num = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))
const round2 = (v: number): number => Math.round(v * 100) / 100
const cut = (text: string, max: number): string => (text.length > max ? `${text.slice(0, max - 1)}…` : text)

function parse(result: AgentToolResult): Raw {
  try {
    return JSON.parse(result.content) as Raw
  } catch {
    return { ok: false, message: result.content.slice(0, 200) }
  }
}

function intensityOf(value: unknown): VisualIntensity {
  return value === 'calm' || value === 'punchy' ? value : 'normal'
}

function techniqueList(value: unknown): VisualTechnique[] {
  return Array.isArray(value) ? value.map((item) => String(item).trim()).filter(isVisualTechnique) : []
}

/** 口播主画面：带转写的视频片段（人在说话的那条轨） */
function isPersonClip(project: Project, clip: Clip): boolean {
  if (!clip.hasVideo || clip.hidden || clip.effect || clip.motion || clip.sticker || clip.subtitle) return false
  const asset = project.assets.find((item) => item.id === clip.assetId)
  return Boolean(asset && asset.kind === 'video' && asset.transcript?.words.length)
}

/** 这一帧的口播主画面（多条时取最下面那条轨上的） */
function personClipAt(project: Project, timeline: Timeline, frame: number): Clip | undefined {
  const order = new Map(timeline.tracks.map((track, index) => [track.id, index]))
  return timeline.clips
    .filter((clip) => isPersonClip(project, clip) && clip.startFrame <= frame && frame < clipEndFrame(clip))
    .sort((a, b) => (order.get(b.trackId) ?? 0) - (order.get(a.trackId) ?? 0))[0]
}

/**
 * 素材库里能当 B-roll 的：不在这条时间线上的视频 / 图片（口播主素材、抠像产物、已经用过的不算）。
 * 画面描述取 inspect_assets 看过的结论，没有就取 detect_scenes 的镜头摘要。
 */
export function libraryMaterials(project: Project, timeline: Timeline, described: Map<string, string>): MaterialInfo[] {
  const onTimeline = new Set(timeline.clips.map((clip) => clip.assetId))
  // 文件夹名也是线索（「美妆」「咖啡空镜」）：素材名常是图库编号，看不出画的是什么。
  // 文件夹可以嵌套，给完整路径（「美妆/口红」），上级的名字也是线索
  const folderName = new Map((project.folders ?? []).map((folder) => [folder.id, folderPathLabel(project.folders, folder.id)]))
  return project.assets
    .filter((asset) => (asset.kind === 'video' || asset.kind === 'image') && !onTimeline.has(asset.id))
    .filter((asset) => !asset.transcript?.words.length && !/抠像|matting|matte/i.test(asset.path))
    .map((asset) => {
      const scenes = asset.scenes?.scenes.map((scene) => scene.summary).filter(Boolean).join('；')
      const description = described.get(asset.id) || scenes || undefined
      const folder = asset.folderId ? folderName.get(asset.folderId) : undefined
      return {
        assetId: asset.id,
        name: asset.name,
        kind: asset.kind as 'video' | 'image',
        width: asset.width,
        height: asset.height,
        durationSec: asset.durationSec,
        ...(description ? { description } : {}),
        ...(folder ? { folder } : {})
      }
    })
}

/** 同一条口播素材，有一段标过人脸框，其余没标的就照抄（固定机位的口播，人脸位置基本不变） */
function propagateFaces(project: Project, timeline: Timeline): number {
  const byAsset = new Map<string, NonNullable<Clip['face']>>()
  for (const clip of timeline.clips) if (clip.face && isPersonClip(project, clip)) byAsset.set(clip.assetId, clip.face)
  let filled = 0
  for (const clip of timeline.clips) {
    if (clip.face || !isPersonClip(project, clip)) continue
    const face = byAsset.get(clip.assetId)
    if (!face) continue
    useEditor.getState().patchClip(clip.id, { face: { ...face } }, timeline.id)
    filled += 1
  }
  return filled
}

// ── plan_visual_edit ──

async function planTool(args: Raw, deps: VisualEditToolDeps): Promise<AgentToolResult> {
  const state = useEditor.getState()
  const project = state.project
  const timeline = getTimeline(project)
  const ctx = anchorContext(project)
  const intensity = intensityOf(args.intensity)
  const mattingFx = args.matting === false ? null : await deps.mattingEffect()
  const materials = libraryMaterials(project, timeline, deps.inspectedDescriptions())
  const plan = planVisualEdit(ctx, {
    intensity,
    matting: Boolean(mattingFx),
    materials,
    allow: techniqueList(args.techniques),
    avoid: techniqueList(args.avoid),
    fromSec: num(args.fromSec),
    toSec: num(args.toSec)
  })
  if (!plan.ok) return json({ ok: false, message: plan.message, notes: plan.notes })
  const portrait = project.height > project.width
  const usedTechs = [...new Set(plan.items.map((item) => item.technique))]
  return json({
    ok: true,
    message: `画面设计草案：${plan.items.length} 处画面事件，素材类占 ${plan.stats.mediaSharePct}%，最长 ${plan.stats.longestQuietSec} 秒只有人脸`,
    节奏档: `${intensity} · ${VISUAL_RHYTHM[intensity].label}（约 ${VISUAL_RHYTHM[intensity].gap} 秒一次画面变化，素材类最多 ${Math.round(VISUAL_RHYTHM[intensity].share * 100)}%）`,
    画幅: `${project.width}×${project.height}${portrait ? '（竖屏：圆头像放左下，半屏上素材下人物）' : '（横屏：圆头像放右下，半屏左人物右素材）'}`,
    抠像: mattingFx ? `可用（${mattingFx}）` : args.matting === false ? '按要求不用' : '本机没装抠像模型（install_model 装 modnet-preview 后可用）',
    手法: Object.fromEntries(usedTechs.map((id) => [id, `${VISUAL_TECHNIQUES[id].label}：${VISUAL_TECHNIQUES[id].use}`])),
    方案: plan.items.map((item) => ({
      n: item.n,
      technique: item.technique,
      时间: `${item.startSec}–${item.endSec}s`,
      startSec: item.startSec,
      endSec: item.endSec,
      quote: cut(item.quote, 28),
      why: item.why,
      ...(item.text ? { text: item.text } : {}),
      ...(item.role ? { role: item.role } : {}),
      ...(item.layout ? { layout: item.layout } : {}),
      ...(item.scale ? { scale: item.scale } : {}),
      ...(item.assetId
        ? {
          assetId: item.assetId,
          自动配的素材: `${project.assets.find((asset) => asset.id === item.assetId)?.name ?? ''}（像不像 ${item.match ?? '?'}${item.assoc ? `，联想：${item.assoc}` : ''}）`
        }
        : {}),
      ...(item.need ? { need: item.need } : {}),
      ...(item.candidates?.length ? { candidates: item.candidates } : {})
    })),
    逐句: plan.beats,
    统计: plan.stats,
    reframe: plan.reframe,
    ...(plan.notes.length ? { 注意: plan.notes } : {}),
    素材库: materials.length
      ? `${materials.length} 条可用（${materials.filter((m) => m.description).length} 条看过画面）`
      : '空（没有不在时间线上的视频 / 图片）',
    下一步:
      '这是草案，按「这句话说的是什么」审一遍：手法不对题就换（technique 可改成 broll / pip / split / window / backdrop / text_behind / spotlight / punch / card），' +
      'text 写成画面上真正要出现的字（text_behind 2–6 个字、split 标题 ≤10 字）；need 的条目给 assetId（素材库里挑：candidates 按字面 + 联想排过；' +
      '没有就联网找真实的：find_footage 一次找完几处、fetch_web_media present=none 只入库；真实的搜不到或都被水印挡住，才 generate_asset 出图后拿 assetId），写着「联想：口红 → 唇釉」的是靠联想配上的，看一眼对不对题；' +
      '实在没有合适素材就删掉那条或改成 punch / card。方案先给用户看（B 级：会加轨道、改画面），点头后把 方案 数组原样（改过的）交给 apply_visual_edit({ items, reframe })。'
  })
}

// ── apply_visual_edit ──

type ApplyItem = {
  n: number
  technique: VisualTechnique
  quote: string
  startFrame: number
  endFrame: number
  text?: string
  role?: PackagingRole
  component?: string
  assetId?: string
  layout?: string
  scale?: number
  sourceInSec?: number
  color?: string
  params?: Raw
  sfx?: string | false
}

type Outcome = { n: number; technique: VisualTechnique; 时间: string; 原话?: string; 结果: string; ok: boolean; clipIds?: string[] }

/** 抠像那几种手法占着的窗口里，主画面不能再叠推近 / 换景别（复制品对不齐） */
const EXCLUSIVE: ReadonlySet<VisualTechnique> = new Set(['broll', 'pip', 'split', 'window', 'backdrop', 'text_behind', 'spotlight'])

const ENTRY_SFX: Partial<Record<VisualTechnique, string>> = {
  pip: 'whoosh-soft',
  split: 'whoosh-soft',
  window: 'pop',
  backdrop: 'whoosh-soft',
  text_behind: 'title-hit',
  spotlight: 'light-sweep'
}

async function applyTool(args: Raw, deps: VisualEditToolDeps): Promise<AgentToolResult> {
  const raw = Array.isArray(args.items) ? (args.items as unknown[]) : []
  if (!raw.length) return json({ ok: false, message: '要给 items（plan_visual_edit 返回的 方案 数组，改过的也行）' })
  const state = useEditor.getState()
  const timelineId = state.project.activeTimelineId
  const fps = Math.max(1, state.project.fps)
  const W = state.project.width
  const H = state.project.height
  const portrait = H > W
  const read = (): { project: Project; timeline: Timeline } => {
    const project = useEditor.getState().project
    return { project, timeline: getTimeline(project, timelineId) }
  }
  const outcomes: Outcome[] = []
  const rejected: string[] = []

  // 1. 整理条目：时间以 startSec / endSec 为准，没给就按 quote 对原话
  const ctx = anchorContext(read().project)
  const items: ApplyItem[] = []
  let after = 0
  raw.forEach((entry, index) => {
    const item = (entry && typeof entry === 'object' ? entry : {}) as Raw
    const technique = str(item.technique)
    if (!isVisualTechnique(technique)) {
      rejected.push(`第 ${index + 1} 条：不认识的手法「${technique}」（可用：${Object.keys(VISUAL_TECHNIQUES).join(' / ')}）`)
      return
    }
    const info = VISUAL_TECHNIQUES[technique]
    let start = num(item.startSec)
    let end = num(item.endSec)
    let quote = str(item.quote)
    if (start === undefined || end === undefined) {
      if (!quote) {
        rejected.push(`第 ${index + 1} 条（${technique}）：没有时间也没有原话`)
        return
      }
      const hit = anchorQuotes(ctx, [quote], { afterSec: after })[0]
      if (!hit || 'error' in hit) {
        rejected.push(`第 ${index + 1} 条（${technique}）：${hit && 'error' in hit ? hit.error : '原话对不上'}`)
        return
      }
      start = hit.startFrame / fps - (technique === 'card' || technique === 'punch' ? 0 : 0.1)
      end = hit.endFrame / fps
      quote = hit.matched
    }
    start = Math.max(0, start)
    end = Math.max(end, start + info.min)
    end = Math.min(end, start + info.max)
    after = start
    const role = isPackagingRole(item.role) ? item.role : undefined
    items.push({
      n: num(item.n) ?? index + 1,
      technique,
      quote: quote || quoteAt(ctx, start, end),
      startFrame: Math.round(start * fps),
      endFrame: Math.round(end * fps),
      ...(str(item.text) ? { text: str(item.text) } : {}),
      ...(role ? { role } : {}),
      ...(technique === 'card' && str(item.component) ? { component: str(item.component) } : {}),
      ...(str(item.assetId) ? { assetId: str(item.assetId) } : {}),
      ...(str(item.layout) ? { layout: str(item.layout) } : {}),
      ...(num(item.scale) !== undefined ? { scale: num(item.scale) } : {}),
      ...(num(item.sourceInSec) !== undefined ? { sourceInSec: num(item.sourceInSec) } : {}),
      ...(str(item.color) ? { color: str(item.color) } : {}),
      ...(item.params && typeof item.params === 'object' ? { params: item.params as Raw } : {}),
      ...(item.sfx === false ? { sfx: false as const } : str(item.sfx) ? { sfx: str(item.sfx) } : {})
    })
  })
  items.sort((a, b) => a.startFrame - b.startFrame)

  // 2. 冲突：同一时间只放一种「整屏级」手法；卡片不压在素材 / 分屏 / 抠像上（分屏会把动效吃进格子里）
  const windows: Array<{ from: number; to: number; n: number; technique: VisualTechnique }> = []
  const kept: ApplyItem[] = []
  const at = (frame: number): string => formatTimecode(frame, fps)
  const skip = (item: ApplyItem, why: string): void => {
    outcomes.push({ n: item.n, technique: item.technique, 时间: `${at(item.startFrame)}–${at(item.endFrame)}`, 原话: cut(item.quote, 20), 结果: `跳过：${why}`, ok: false })
  }
  for (const item of items) {
    if (!EXCLUSIVE.has(item.technique)) continue
    const clash = windows.find((w) => w.from < item.endFrame && item.startFrame < w.to)
    if (clash) {
      // 能往后挪就挪（前一处结束后再开始），挪完太短就跳过
      const minFrames = Math.round(VISUAL_TECHNIQUES[item.technique].min * fps)
      if (clash.to + Math.round(0.2 * fps) + minFrames <= item.endFrame && clash.from <= item.startFrame) {
        item.startFrame = clash.to + Math.round(0.2 * fps)
      } else {
        skip(item, `和第 ${clash.n} 条（${VISUAL_TECHNIQUES[clash.technique].label}）时间重叠`)
        continue
      }
    }
    windows.push({ from: item.startFrame, to: item.endFrame, n: item.n, technique: item.technique })
    kept.push(item)
  }
  const inWindow = (from: number, to: number): (typeof windows)[number] | undefined => windows.find((w) => w.from < to && from < w.to)
  for (const item of items) {
    if (EXCLUSIVE.has(item.technique)) continue
    const clash = inWindow(item.startFrame, item.endFrame)
    if (clash) {
      skip(item, `落在第 ${clash.n} 条（${VISUAL_TECHNIQUES[clash.technique].label}）里面，同一屏只放一个主角`)
      continue
    }
    kept.push(item)
  }
  kept.sort((a, b) => a.startFrame - b.startFrame)

  const mattingFx = kept.some((item) => MATTING_TECHNIQUES.has(item.technique)) ? await deps.mattingEffect() : null
  if (args.dryRun === true) {
    return json({
      ok: true,
      dryRun: true,
      message: `会落地 ${kept.length} 处（跳过 ${outcomes.length}${rejected.length ? `，${rejected.length} 条参数不对` : ''}）`,
      会落地: kept.map((item) => ({ n: item.n, technique: item.technique, 时间: `${at(item.startFrame)}–${at(item.endFrame)}`, 原话: cut(item.quote, 20), ...(item.assetId ? { assetId: item.assetId } : {}) })),
      ...(outcomes.length ? { 跳过: outcomes } : {}),
      ...(rejected.length ? { 参数不对: rejected } : {}),
      ...(kept.some((item) => MATTING_TECHNIQUES.has(item.technique)) && !mattingFx ? { 抠像: '本机没装抠像模型，抠像类的几条会失败（install_model 装 modnet-preview）' } : {})
    })
  }

  const faces = propagateFaces(read().project, read().timeline)
  const preset = genrePreset(str(args.genre) || undefined)
  const sfxOn = args.sfx !== false
  const report = (item: ApplyItem, ok: boolean, text: string, clipIds?: string[]): void => {
    outcomes.push({ n: item.n, technique: item.technique, 时间: `${at(item.startFrame)}–${at(item.endFrame)}`, 原话: cut(item.quote, 20), 结果: text, ok, ...(clipIds?.length ? { clipIds } : {}) })
  }
  const addSfx = async (item: ApplyItem, fallback: string | undefined, volume = 0.3): Promise<void> => {
    if (!sfxOn || item.sfx === false) return
    const id = typeof item.sfx === 'string' ? item.sfx : fallback
    if (!id) return
    await deps.runTool('add_sfx', JSON.stringify({ sfxId: id, startSec: round2(item.startFrame / fps), volume }))
  }
  /** 参数被效果拒收的（key 写错）：汇报里列出来，模型下一轮能改对 */
  const paramIssues: string[] = []
  const addEffect = async (effectId: string, host: Clip, from: number, to: number, params?: Raw): Promise<{ ok: true; id: string } | { ok: false; message: string }> => {
    const out = parse(
      await deps.runTool(
        'add_effect',
        JSON.stringify({
          effectId,
          clipId: host.id,
          startOffsetSeconds: round2((from - host.startFrame) / fps),
          durationSeconds: round2((to - from) / fps),
          ...(params ? { params } : {})
        })
      )
    )
    const id = typeof out.overlayId === 'string' ? out.overlayId : ''
    if (out.ok === false || !id) return { ok: false, message: str(out.message) || `${effectId} 没加上` }
    if (Array.isArray(out.参数被拒) && out.参数被拒.length) paramIssues.push(`${effectId}：${JSON.stringify(out.参数被拒).slice(0, 160)}`)
    return { ok: true, id }
  }
  const findClip = (id: string): Clip | undefined => read().timeline.clips.find((clip) => clip.id === id)

  /**
   * 把素材放到口播上层轨的 [from, to)：取素材中段（视频开头常是空镜头 / 黑场）、静音；
   * fill = 放大填满整幅（切素材 / 当背景）。分屏 / 头像 / 小窗**不能填满**：
   * 分屏格子会把素材上方的效果一起画进格子里，填满用的放大会在格子里再放大一次。
   */
  const placeMaterial = async (
    asset: Asset,
    from: number,
    to: number,
    opts: { fill: boolean; sourceInSec?: number; trackId?: string }
  ): Promise<{ ok: true; clipId: string; to: number } | { ok: false; message: string }> => {
    const frames = Math.max(1, to - from)
    const natural = asset.kind === 'video' ? Math.max(1, asset.durationFrames) : Math.round(5 * fps)
    let lane: { trackId: string } | { error: string } = opts.trackId ? { trackId: opts.trackId } : brollTrack(deps, timelineId, asset, from, from + Math.max(frames, natural))
    if ('error' in lane) return { ok: false, message: lane.error }
    let placed = deps.placeAssetOnTrack(asset.id, lane.trackId, from, timelineId)
    if (placed.ok && Math.abs(placed.startFrame - from) > 1) {
      useEditor.getState().deleteClip(placed.clipId)
      const fresh = deps.resolveTargetTrack(timelineId, asset, { trackId: 'new' })
      if ('error' in fresh) return { ok: false, message: fresh.error }
      lane = fresh
      placed = deps.placeAssetOnTrack(asset.id, lane.trackId, from, timelineId)
      if (placed.ok && Math.abs(placed.startFrame - from) > 1) {
        useEditor.getState().deleteClip(placed.clipId)
        return { ok: false, message: `放不到 ${round2(from / fps)} 秒（那里的轨道都被占着）` }
      }
    }
    if (!placed.ok) return { ok: false, message: placed.message }
    let end = from + frames
    if (asset.kind === 'video') {
      const total = Math.max(1, asset.durationFrames)
      // 素材比要的短：整条用上，这一处跟着缩短（分屏 / 头像的效果长度按实际的来，不然后半截格子是空的）
      const len = Math.min(frames, total)
      const wanted = opts.sourceInSec !== undefined ? Math.round(opts.sourceInSec * fps) : Math.round(Math.min(total * 0.15, Math.max(0, total - len) / 2))
      const inFrame = clamp(wanted, 0, Math.max(0, total - len))
      useEditor.getState().patchClip(placed.clipId, { startFrame: from, inFrame, outFrame: inFrame + len }, timelineId)
      useEditor.getState().setClipVolume(placed.clipId, 0, timelineId)
      end = from + len
    } else {
      useEditor.getState().trimClip(placed.clipId, 'out', from + frames, timelineId)
    }
    if (opts.fill) {
      const fill: AutoFillOutcome = deps.autoFillClip(placed.clipId, timelineId, { maxCropPercent: 100 })
      await topUpFill(deps, fill, asset, W, H)
    }
    if (asset.kind === 'image' && frames >= Math.round(2.5 * fps)) {
      const clip = findClip(placed.clipId)
      if (clip) {
        await addEffect('fx-kenburns', clip, clip.startFrame, clipEndFrame(clip), {
          amount: round2(clamp(0.03 + (frames / fps) * 0.006, 0.04, 0.08)),
          speed: 0.35,
          inSec: 0.05,
          outSec: 0,
          holdSec: round2(frames / fps)
        })
      }
    }
    return { ok: true, clipId: placed.clipId, to: end }
  }

  /** 抠像三明治：复制这一段口播（只要画面）到上层 → 复制品抠像。失败时把加的东西都收回去 */
  const cutout = async (
    host: Clip,
    from: number,
    to: number,
    aboveTrackId?: string
  ): Promise<{ ok: true; dupId: string } | { ok: false; message: string }> => {
    if (!mattingFx) return { ok: false, message: '本机没装抠像模型（install_model 装 modnet-preview，约 25 MB）' }
    const dup = useEditor.getState().duplicateClipRange(host.id, from, to, { aboveTrackId, timelineId })
    if (!dup.ok) return { ok: false, message: dup.message }
    const dupClip = findClip(dup.clipId)
    if (!dupClip) return { ok: false, message: '复制的画面读不回来' }
    const fx = await addEffect(mattingFx, dupClip, dup.startFrame, dup.endFrame)
    const rollback = (message: string): { ok: false; message: string } => {
      if (fx.ok) useEditor.getState().deleteClip(fx.id)
      useEditor.getState().deleteClip(dup.clipId)
      const track = read().timeline.tracks.find((item) => item.id === dup.trackId)
      if (track && !read().timeline.clips.some((clip) => clip.trackId === track.id)) useEditor.getState().deleteTrack(track.id, timelineId)
      return { ok: false, message }
    }
    if (!fx.ok) return rollback(`抠像效果没加上：${fx.message}`)
    const matted = parse(await deps.runTool('apply_matting', JSON.stringify({ frame: dup.startFrame + Math.min(2, dup.endFrame - dup.startFrame - 1) })))
    if (matted.ok === false) return rollback(`抠像失败：${str(matted.message)}`)
    return { ok: true, dupId: dup.clipId }
  }

  // 分屏标题：竖屏 1080 宽约 54 px（字幕 60–80 px，标题比字幕小一档但要一眼读得出）
  const titleSize = Math.round(Math.min(W, H) * 0.05)
  const faceOf = (clip: Clip | undefined): Clip['face'] => clip?.face

  // 3. 逐条落地：先素材和抠像（会加轨道），再推近，最后卡片
  const punchWindows: Array<{ from: number; to: number }> = []
  for (const item of kept) {
    const { project, timeline } = read()
    const host = personClipAt(project, timeline, item.startFrame + 1)
    const tech = item.technique
    if (VISUAL_TECHNIQUES[tech].person && !host) {
      report(item, false, '这里没有出镜的口播画面（这一手法要人在画面里）')
      continue
    }
    if (tech === 'card') continue
    if (MATERIAL_TECHNIQUES.has(tech)) {
      const asset = item.assetId ? project.assets.find((entry) => entry.id === item.assetId) : undefined
      if (!asset) {
        report(item, false, item.assetId ? `素材库里没有「${item.assetId}」` : '没给素材（assetId）：先配素材，或者把这条改成 punch / card')
        continue
      }
      if (asset.kind !== 'video' && asset.kind !== 'image') {
        report(item, false, `「${asset.name}」不是视频 / 图片`)
        continue
      }
      if (tech === 'broll') {
        const placed = await placeMaterial(asset, item.startFrame, item.endFrame, { fill: true, sourceInSec: item.sourceInSec })
        if (!placed.ok) report(item, false, placed.message)
        else report(item, true, `切到「${cut(asset.name, 20)}」${round2((item.endFrame - item.startFrame) / fps)} 秒（放大填满、静音）`, [placed.clipId])
        continue
      }
      if (tech === 'backdrop') {
        if (!host) continue
        // 背景垫在口播正上方的新轨上，复制品再叠在背景上面
        const before = new Set(read().timeline.tracks.map((track) => track.id))
        useEditor.getState().insertTrackBeside(host.trackId, 'above', timelineId)
        const bgTrack = read().timeline.tracks.find((track) => !before.has(track.id))
        if (!bgTrack) {
          report(item, false, '垫背景的轨道建不出来')
          continue
        }
        const to = Math.min(item.endFrame, clipEndFrame(host))
        const bg = await placeMaterial(asset, item.startFrame, to, { fill: false, sourceInSec: item.sourceInSec, trackId: bgTrack.id })
        if (!bg.ok) {
          if (!read().timeline.clips.some((clip) => clip.trackId === bgTrack.id)) useEditor.getState().deleteTrack(bgTrack.id, timelineId)
          report(item, false, bg.message)
          continue
        }
        const cutoutDone = await cutout(host, item.startFrame, Math.min(to, bg.to), bgTrack.id)
        if (!cutoutDone.ok) {
          useEditor.getState().deleteClip(bg.clipId)
          if (!read().timeline.clips.some((clip) => clip.trackId === bgTrack.id)) useEditor.getState().deleteTrack(bgTrack.id, timelineId)
          report(item, false, cutoutDone.message)
          continue
        }
        // 背景要在人物抠好之后再填满：这样填满用的变换才会紧贴着背景（落在背景和人物之间）
        const fill = deps.autoFillClip(bg.clipId, timelineId, { maxCropPercent: 100 })
        await topUpFill(deps, fill, asset, W, H)
        const dupClip = findClip(cutoutDone.dupId)
        if (dupClip) await addEffect('fx-outline', dupClip, dupClip.startFrame, clipEndFrame(dupClip), { color: '#ffffff', width: 3, softness: 2, opacity: 0.85 })
        await addSfx(item, ENTRY_SFX.backdrop)
        report(item, true, `人物抠出来站在「${cut(asset.name, 16)}」前面`, [bg.clipId, cutoutDone.dupId])
        continue
      }
      // pip / split / window：素材不填满，交给分屏效果排版
      const placed = await placeMaterial(asset, item.startFrame, item.endFrame, { fill: false, sourceInSec: item.sourceInSec })
      if (!placed.ok) {
        report(item, false, placed.message)
        continue
      }
      if (!host) continue
      const layout = item.layout && item.layout.startsWith('fx-split-') ? item.layout : (layoutFor(tech, portrait) ?? 'fx-split-pip')
      const face = faceOf(host)
      let params: Raw
      if (tech === 'pip') {
        const left = layout.endsWith('-bl') || layout.endsWith('-tl')
        const top = layout.endsWith('-tl') || layout.endsWith('-tr')
        const size = portrait ? 0.32 : 0.26
        /**
         * 进出场用短叠化：整屏素材叠化盖住口播（分屏进出场时底下垫着原画面，不会闪黑），头像晚一拍淡进来。
         * 「弹出」会让整屏素材从 35% 弹到满屏，像 PPT 切页；口播插素材要的是「画面换了」，不是「一张卡飞进来」。
         */
        params = {
          x: left ? 0.05 : round2(1 - size * (Math.min(W, H) / W) - 0.05),
          y: top ? 0.08 : portrait ? 0.56 : 0.5,
          width: size,
          anim: 'fade',
          inSec: 0.25,
          outSec: 0.2,
          faceLane: 'bottom'
        }
      } else if (tech === 'split') {
        // 半屏进出场是格子自己推（人物让出半边、素材推进来），不要淡：淡入淡出会让整屏先黑一下
        params = {
          anim: 'none',
          inSec: 0.35,
          outSec: 0.3,
          faceLane: 'bottom',
          /**
           * 接缝柔一点：素材靠人物那条边渐隐过去（边缘淡化，见 split.ts 的 featherHalfSeam）。
           * 一刀切的硬边像两张图拼在一起；效果本身的默认值还是 0，手动加的、存量工程里的半屏不变。
           * 要硬边就在 items 的 params 里给 feather: 0。只有半屏版式有这个参数（layout 换成别的分屏时不带）。
           */
          ...(layout.startsWith('fx-split-head-half-') ? { feather: 0.12 } : {}),
          ...(item.text ? { showTitle: true, kw1: cut(item.text, 12), titleSize, titlePlace: 'overlay', titleMotion: 'rise', titleStroke: 3 } : {})
        }
      } else {
        // 小窗不开标题：fx-split-pip 是普通版式，开了标题没写字的格子（人物满屏那格）会把素材文件名印上去
        const size = windowSize(asset.width ?? 16, asset.height ?? 9, W, H, portrait)
        const spot = windowPlace(size, face, portrait)
        params = {
          x: spot.x,
          y: spot.y,
          width: size.w,
          height: size.h,
          gap: 0,
          round: 0.05,
          anim: 'pop',
          inSec: 0.3,
          outSec: 0.25
        }
      }
      if (placed.to - item.startFrame < Math.round(VISUAL_TECHNIQUES[tech].min * 0.6 * fps)) {
        useEditor.getState().deleteClip(placed.clipId)
        report(item, false, `「${cut(asset.name, 16)}」太短（${round2((placed.to - item.startFrame) / fps)} 秒），撑不起这一处`)
        continue
      }
      const fx = await addEffect(layout, host, item.startFrame, placed.to, { ...params, ...(item.params ?? {}) })
      if (!fx.ok) {
        useEditor.getState().deleteClip(placed.clipId)
        report(item, false, fx.message)
        continue
      }
      await addSfx(item, ENTRY_SFX[tech])
      report(item, true, `${VISUAL_TECHNIQUES[tech].label}：「${cut(asset.name, 16)}」${round2((placed.to - item.startFrame) / fps)} 秒（${layout}）`, [placed.clipId, fx.id])
      continue
    }
    if (tech === 'punch') {
      if (!host) continue
      const scale = clamp(item.scale ?? 1.22, 1.08, 1.4)
      const offset = focusOffset(scale, faceFocus(faceOf(host)))
      const to = Math.min(item.endFrame, item.startFrame + Math.round(3.5 * fps))
      const fx = await addEffect('fx-transform', host, item.startFrame, to, { scale, ...offset, ...(item.params ?? {}) })
      if (!fx.ok) report(item, false, fx.message)
      else {
        punchWindows.push({ from: item.startFrame, to })
        report(item, true, `推近到 ${scale} 倍（焦点对人脸）`, [fx.id])
      }
      continue
    }
    // 抠像类
    if (!host) continue
    const to = Math.min(item.endFrame, clipEndFrame(host))
    if (to - item.startFrame < Math.round(1.2 * fps)) {
      report(item, false, '这一段跨了剪切点、留在同一段画面里的不到 1.2 秒（抠像只能在一段画面里做）')
      continue
    }
    const done = await cutout(host, item.startFrame, to)
    if (!done.ok) {
      report(item, false, done.message)
      continue
    }
    const dupClip = findClip(done.dupId)
    const hostNow = findClip(host.id) ?? host
    if (!dupClip) {
      report(item, false, '抠好的人物层读不回来')
      continue
    }
    if (tech === 'text_behind') {
      const words = item.text || hookWord(item.quote)
      const chars = [...words.replace(/\s+/g, '')].length || 2
      const face = faceOf(hostNow)
      const size = round2(clamp((portrait ? 0.92 : 0.78 * (W / Math.min(W, H))) / chars, 0.1, 0.3))
      /**
       * 字的竖直位置：字的中线放在额头上方、下沿压进头顶 —— 头挡住字的下半截一点点，「字在人后」才看得出来，又读得出是什么字。
       * 放在脸的高度（实测第一版）近景口播的头发占了七成宽，字几乎全被挡住，只剩两边各露一个字。
       */
      const y = round2(clamp(face ? face.y - face.h * 0.5 : 0.2, 0.1, 0.55))
      const color = item.color || (preset ? preset.palette.accent : '#FFFFFF')
      const fx = await addEffect('fx-matte-text', dupClip, dupClip.startFrame, clipEndFrame(dupClip), {
        text: words,
        mode: 'behind',
        size,
        font: preset?.fontKey.title ?? 'sans',
        weight: 900,
        color,
        tile: false,
        spacing: 0.02,
        x: 0.5,
        y,
        opacity: 0.96,
        ...(item.params ?? {})
      })
      if (!fx.ok) {
        report(item, false, `字没加上：${fx.message}`)
        continue
      }
      // 入场：字从 1.15 倍砸下来、淡入；出场淡出（关键帧，片段内相对帧）
      const len = clipEndFrame(dupClip) - dupClip.startFrame
      const inF = Math.min(Math.round(0.22 * fps), Math.floor(len / 3))
      const outF = Math.max(inF + 1, len - Math.round(0.2 * fps))
      await deps.runTool('set_param_keyframes', JSON.stringify({ clipId: fx.id, key: 'opacity', points: [{ frame: 0, value: 0, ease: 'easeOut' }, { frame: inF, value: 0.96 }, { frame: outF, value: 0.96, ease: 'easeIn' }, { frame: len, value: 0 }] }))
      await deps.runTool('set_param_keyframes', JSON.stringify({ clipId: fx.id, key: 'size', points: [{ frame: 0, value: round2(size * 1.15), ease: 'easeOut' }, { frame: inF, value: size }] }))
      // 原画面稍压暗一点，字才跳得出来
      await addEffect('fx-color', hostNow, item.startFrame, to, { exposure: -0.25, contrast: 1.05 })
      await addSfx(item, ENTRY_SFX.text_behind, 0.35)
      report(item, true, `「${words}」压在人物身后（${round2((to - item.startFrame) / fps)} 秒）`, [done.dupId, fx.id])
      continue
    }
    if (tech === 'spotlight') {
      const color = item.color || '#ffffff'
      await addEffect('fx-outline', dupClip, dupClip.startFrame, clipEndFrame(dupClip), { color, width: 6, softness: 3, opacity: 0.95, glow: 0.8, glowSize: 18, ...(item.params ?? {}) })
      await addEffect('fx-blur', hostNow, item.startFrame, to, { amount: 8 })
      await addEffect('fx-color', hostNow, item.startFrame, to, { exposure: -0.45, saturation: 0.75 })
      await addSfx(item, ENTRY_SFX.spotlight)
      report(item, true, `人物描光、背景虚化压暗（${round2((to - item.startFrame) / fps)} 秒）`, [done.dupId])
      continue
    }
  }

  // 4. 剪切点之间交替景别（像双机位）：避开素材 / 抠像 / 推近窗口，已经有推拉的不叠
  let reframed = 0
  const wantReframe = args.reframe !== false
  if (wantReframe) {
    const { project, timeline } = read()
    const order = new Map(timeline.tracks.map((track, index) => [track.id, index]))
    const people = timeline.clips.filter((clip) => isPersonClip(project, clip)).sort((a, b) => a.startFrame - b.startFrame)
    const lowest = Math.max(...people.map((clip) => order.get(clip.trackId) ?? 0))
    const mainClips = people.filter((clip) => (order.get(clip.trackId) ?? 0) === lowest)
    if (mainClips.length >= 4) {
      const blocked = [...windows, ...punchWindows]
      const zoomed = (clip: Clip, from: number, to: number): boolean =>
        timeline.clips.some((other) => {
          const id = other.effect?.id ?? ''
          if (!/^fx-(transform|kenburns|zoom|punch|dyna|snap|crash|nudge|beat|hit|focus|breathe|slowpush)/.test(id)) return false
          if ((order.get(other.trackId) ?? 0) >= (order.get(clip.trackId) ?? 0)) return false
          return other.startFrame < to && from < clipEndFrame(other) && Math.abs(clipDurationFrames(other) - clipDurationFrames(clip)) > 2
        })
      let tight = false
      for (const clip of mainClips) {
        const len = clipDurationFrames(clip)
        if (len >= Math.round(1.2 * fps)) tight = !tight
        if (!tight) continue
        // 去掉被占的窗口，剩下的每一截 ≥ 1 秒才加
        let pieces: Array<[number, number]> = [[clip.startFrame, clipEndFrame(clip)]]
        for (const w of blocked) {
          pieces = pieces.flatMap(([a, b]): Array<[number, number]> => {
            if (w.to <= a || w.from >= b) return [[a, b]]
            const out: Array<[number, number]> = []
            if (w.from > a) out.push([a, w.from])
            if (w.to < b) out.push([w.to, b])
            return out
          })
        }
        for (const [a, b] of pieces) {
          if (b - a < fps || zoomed(clip, a, b)) continue
          const scale = 1.14
          const fx = await addEffect('fx-transform', clip, a, b, { scale, ...focusOffset(scale, faceFocus(clip.face)) })
          if (fx.ok) reframed += 1
        }
      }
    }
  }

  // 5. 卡片：交给 plan_packaging（组件、时长、题材配色、音效都按它的规则），再一次 batch_edit 落地
  const cards = kept.filter((item) => item.technique === 'card')
  let cardNote = ''
  if (cards.length) {
    /**
     * 卡片输入：副文案没给就清空（组件自带的示例副文案会原样印出来，实测数据卡下面冒出一行「成本直降」）；
     * 自我介绍用人物身份条（kb-lower-third，压在画面下方），副文案取名字后面那半句 —— 题材推荐的标签胶囊会贴在脸上。
     */
    const inputs: PackagingItemInput[] = cards.map((item) => {
      const role = item.role ?? 'tag'
      const params = item.params ?? {}
      const given = (key: string): boolean => key in params
      let text2: string | undefined = given('text2') ? undefined : ''
      let component = item.component
      // 警告默认用风险提示条：印章是圆形排字，装一整句「千万别买号称不沾杯的」会绕成一圈读不出来
      if (!component && role === 'warning' && [...(item.text ?? '')].length > 6) component = 'kb-risk-bar'
      if (role === 'person') {
        component ??= 'kb-lower-third'
        const name = item.text ?? ''
        const at = name ? item.quote.indexOf(name) : -1
        const rest = at >= 0 ? item.quote.slice(at + name.length).replace(/^[，,、\s]+|[，,。！？!?\s]+$/g, '') : ''
        if (!given('text2')) text2 = rest.length >= 2 && rest.length <= 18 ? rest : ''
      }
      return {
        quote: item.quote,
        role,
        ...(item.text ? { text: item.text } : {}),
        ...(text2 !== undefined ? { text2 } : {}),
        ...(component ? { component } : {}),
        ...(item.params ? { params: item.params } : {})
      }
    })
    /**
     * 卡片的疏密画面设计已经排过（节奏档 + 冲突处理），这里只留 2.5 s 的底线（rich）：
     * 用默认 3.5 s 会把相邻两句的卡片（「五次」数据卡 → 下一句的风险提示）砍掉一张。前一张会在后一张出来前收掉。
     */
    const packaged = planPackaging(anchorContext(read().project), { items: inputs, genre: str(args.genre) || undefined, density: 'rich', withSfx: sfxOn, auto: false })
    const ops: Raw[] = []
    /** packaged.plan 里哪几条真的放了（第 j 个组件操作对应 plan[j]，后面可能跟一个音效操作） */
    const keptPlan = new Map<number, number>()
    const { timeline } = read()
    let entryIndex = -1
    for (let k = 0; k < packaged.ops.length; k += 1) {
      const op = packaged.ops[k]!
      if (op.op !== 'add_motion' && op.op !== 'add_sticker') continue
      entryIndex += 1
      const host = timeline.clips.find((clip) => clip.id === op.clipId)
      const from = (host?.startFrame ?? 0) + Math.round((num(op.startOffsetSeconds) ?? 0) * fps)
      let dur = num(op.durationSeconds) ?? 2
      const clash = inWindow(from, from + Math.round(dur * fps))
      if (clash) {
        // 卡片拖进了后面的分屏 / 素材里：收到它开始之前，太短就不放
        const room = (clash.from - from) / fps - 0.15
        if (clash.from <= from || room < 1.2) continue
        dur = round2(room)
      }
      ops.push({ ...op, durationSeconds: dur })
      keptPlan.set(entryIndex, from)
      const next = packaged.ops[k + 1]
      if (next?.op === 'add_sfx') ops.push(next)
    }
    let landed = false
    if (ops.length) {
      const done = parse(await deps.runTool('batch_edit', JSON.stringify({ ops })))
      landed = done.ok !== false
      cardNote = landed ? `卡片 ${ops.filter((op) => op.op !== 'add_sfx').length} 个` : `卡片没落地：${str(done.message)}`
    }
    const priorIds = new Set(timeline.clips.map(c => c.id))
    const newCards = read().timeline.clips.filter(c => !priorIds.has(c.id) && (c.motion || c.sticker))
    const reserved = new Set<number>()
    for (const item of cards) {
      const index = packaged.plan.findIndex((p, i) => p.quote === item.quote && !reserved.has(i))
      if (index >= 0) reserved.add(index)
      const entry = index >= 0 ? packaged.plan[index] : undefined
      const at = keptPlan.get(index)
      const placed = entry && at !== undefined && newCards.find(c => Math.abs(c.startFrame - at) <= 1 &&
        (c.motion?.id === entry.component || c.sticker?.id === entry.component))
      if (entry && landed && placed) report(item, true, `包装卡片 ${entry.component}`, [placed.id])
      else report(item, false, packaged.skipped.find((s) => s.quote === item.quote)?.reason ?? (entry ? '和分屏 / 素材撞了，没放' : '没放上'))
    }
  }

  const done = outcomes.filter((item) => item.ok)
  const failed = outcomes.filter((item) => !item.ok)
  const checkAt = done.map((item) => item.时间.split('–')[0] ?? '').filter(Boolean).slice(0, 8)
  return json({
    ok: done.length > 0 || reframed > 0,
    message: `画面设计落地：成功 ${done.length} 处${failed.length ? `，没做成 ${failed.length} 处` : ''}${reframed ? `，${reframed} 段换了近景（景别交替）` : ''}${cardNote ? `，${cardNote}` : ''}`,
    结果: outcomes.sort((a, b) => a.n - b.n),
    ...(rejected.length ? { 参数不对: rejected } : {}),
    ...(paramIssues.length ? { 参数被拒: paramIssues } : {}),
    ...(faces ? { 人脸框: `${faces} 段口播没标人脸，照同一素材标过的那段补上了（头像 / 半屏按它取景）` } : {}),
    下一步:
      `capture_preview 抓这几处看合成效果：${checkAt.join('、') || '开头'}（每处入场后 0.5 秒）。看三件事：素材对不对题、人脸在不在格子 / 圆头像中间、字幕有没有被挡。` +
      '不对就 set_packaging_params 改那一层的参数（头像 x / y / width、半屏 ratio / feather（接缝淡化）、小窗位置、抠像文字 size / y），或者 delete_clip 删掉重排；没做成的按原因补素材或换手法再 apply 一次（只传那几条）。'
  })
}

export async function runVisualEditTool(name: string, args: Raw, deps: VisualEditToolDeps): Promise<AgentToolResult | null> {
  if (name === 'plan_visual_edit') return planTool(args, deps)
  if (name === 'apply_visual_edit') return applyTool(args, deps)
  return null
}
