/**
 * B-roll 编排的实现。设计动机见 `shared/brollPlan.ts` 头部。
 *
 * 分工：
 * - `buildBrollBrief` 纯函数，把工程算成一份「第几秒在说什么 / 主画面是什么 / 哪里空着」
 * - 模型只在算好的空位里挑位置、写要什么画面
 * - `normalizeBroll` 再把模型的输出夹回合法范围（它照样会排到被占住的地方去）
 */

import { previewLog } from '@kb/preview-engine'
import {
  clipEndFrame,
  getTimeline,
  isOverlayAssetKind,
  trackGroup,
  type Asset,
  type Clip,
  type Project,
  type Track
} from '@kb/project-schema'
import type { AgentChatMessage } from '../../../shared/agentChat'
import type { ApiSettings } from '../../../shared/apiSettings'
import {
  BROLL_DEFAULTS,
  BROLL_MIN_OPEN_SEC,
  BROLL_PHRASE_CHARS,
  briefToPrompt,
  brollPromptFor,
  normalizeBrollProfile,
  normalizeMaterial,
  normalizeMotive,
  profileDefaults,
  resolveBrollOptions,
  type BrollBrief,
  type BrollPlanOptions,
  type BrollPlanResult,
  type BrollProfile,
  type BrollSuggestion,
  type CoveredSpan,
  type PictureSpan,
  type SpokenSpan
} from '../../../shared/brollPlan'
import { preferredFor } from './capabilityPick'
import { pickModel } from './modelPick'
import { groupTranscriptPhrases } from './packaging'

/** 把一串区间按时间合并（重叠或紧挨着的并成一段）。 */
export function mergeSpans<T extends { startSec: number; endSec: number }>(
  spans: T[],
  joinGapSec = 0.04
): Array<{ startSec: number; endSec: number; parts: T[] }> {
  const sorted = [...spans].sort((a, b) => a.startSec - b.startSec)
  const out: Array<{ startSec: number; endSec: number; parts: T[] }> = []
  for (const span of sorted) {
    const last = out[out.length - 1]
    if (last && span.startSec <= last.endSec + joinGapSec) {
      last.endSec = Math.max(last.endSec, span.endSec)
      last.parts.push(span)
      continue
    }
    out.push({ startSec: span.startSec, endSec: span.endSec, parts: [span] })
  }
  return out
}

/** 在 [start, end] 里挖掉 covered，剩下够长的就是能排 B-roll 的空位。 */
export function openSpans(
  startSec: number,
  endSec: number,
  covered: Array<{ startSec: number; endSec: number }>,
  minLenSec = BROLL_MIN_OPEN_SEC
): Array<{ startSec: number; endSec: number }> {
  const blocks = mergeSpans(covered)
  const out: Array<{ startSec: number; endSec: number }> = []
  let cursor = startSec
  for (const block of blocks) {
    if (block.endSec <= cursor) continue
    if (block.startSec > cursor) out.push({ startSec: cursor, endSec: Math.min(block.startSec, endSec) })
    cursor = Math.max(cursor, block.endSec)
    if (cursor >= endSec) break
  }
  if (cursor < endSec) out.push({ startSec: cursor, endSec })
  return out
    .filter((span) => span.endSec - span.startSec >= minLenSec)
    .map((span) => ({ startSec: round1(span.startSec), endSec: round1(span.endSec) }))
}

function round1(value: number): number {
  return Math.round(value * 10) / 10
}

/**
 * 主画面轨 = 轨道数组里**最后**那条 video/mixed。
 *
 * 轨道布局被规范化成 S 在上、V 在中、A 在下，V 组倒序编号（V1 在最后、也就是最底层），
 * 渲染时数组越靠前越盖在上面。所以最后那条 V 是底图，也就是口播主画面。
 * 见 `normalizeTrackLayout` 与预览引擎里「轨道数组里越靠后越靠下，先画下面的」。
 */
export function findMainPictureTrack(tracks: Track[]): Track | undefined {
  return [...tracks].reverse().find((track) => trackGroup(track.kind) === 'video')
}

/** 盖在主画面之上的那些画面轨（数组里排在主画面轨之前的 V 轨）。 */
export function overlayPictureTracks(tracks: Track[], mainTrackId: string): Track[] {
  const mainIndex = tracks.findIndex((track) => track.id === mainTrackId)
  if (mainIndex < 0) return []
  return tracks.filter((track, index) => index < mainIndex && trackGroup(track.kind) === 'video')
}

/** 素材内毫秒 → 时间线秒（要经过片段的入点与起点）。 */
function sourceMsToTimelineSec(ms: number, clip: Clip, fps: number): number {
  const frame = clip.startFrame + Math.max(0, (ms / 1000) * fps - clip.inFrame)
  return frame / Math.max(1, fps)
}

/**
 * 把工程算成一份编排简报。
 *
 * 纯函数（只读 project），方便离线验证时间换算 —— 这套换算是这个工具最容易出错的地方。
 */
export function buildBrollBrief(project: Project, timelineId?: string): BrollBrief | { error: string } {
  const timeline = getTimeline(project, timelineId)
  const fps = Math.max(1, project.fps)
  const main = findMainPictureTrack(timeline.tracks)
  if (!main) return { error: `时间线「${timeline.name}」上没有画面轨` }

  const assetOf = (clip: Clip): Asset | undefined => project.assets.find((item) => item.id === clip.assetId)
  const mainClips = timeline.clips
    .filter((clip) => clip.trackId === main.id)
    .filter((clip) => {
      // 效果/贴纸/转场这些挂在画面轨上的附加层不是主画面本身
      const asset = assetOf(clip)
      return !asset || !isOverlayAssetKind(asset.kind)
    })
    .sort((a, b) => a.startFrame - b.startFrame)
  if (!mainClips.length) return { error: `时间线「${timeline.name}」的主画面轨「${main.name}」上没有片段` }

  const spanStartSec = mainClips[0].startFrame / fps
  const spanEndSec = Math.max(...mainClips.map((clip) => clipEndFrame(clip))) / fps

  // ── 台词：逐段，时间换算到时间线 ────────────────────────────────
  const spoken: SpokenSpan[] = []
  let hasTranscript = false
  for (const clip of mainClips) {
    const asset = assetOf(clip)
    const words = asset?.transcript?.words ?? []
    if (!words.length) continue
    hasTranscript = true
    const inRange = words.filter((word) => {
      const frame = (word.startMs / 1000) * fps
      return frame >= clip.inFrame && frame < clip.outFrame
    })
    for (const phrase of groupTranscriptPhrases(inRange, BROLL_PHRASE_CHARS)) {
      spoken.push({
        startSec: round1(sourceMsToTimelineSec(phrase.startMs, clip, fps)),
        endSec: round1(sourceMsToTimelineSec(phrase.endMs, clip, fps)),
        text: phrase.text
      })
    }
  }
  spoken.sort((a, b) => a.startSec - b.startSec)

  // ── 主画面拍的是什么：素材的镜头切分结果，按片段裁剪后换算到时间线 ──
  const picture: PictureSpan[] = []
  let hasScenes = false
  for (const clip of mainClips) {
    const scenes = assetOf(clip)?.scenes?.scenes ?? []
    if (!scenes.length) continue
    hasScenes = true
    const clipInMs = (clip.inFrame / fps) * 1000
    const clipOutMs = (clip.outFrame / fps) * 1000
    for (const scene of scenes) {
      // 只要和这个片段用到的那一段素材有交集
      const fromMs = Math.max(scene.startMs, clipInMs)
      const toMs = Math.min(scene.endMs, clipOutMs)
      if (toMs - fromMs < 100) continue
      picture.push({
        startSec: round1(sourceMsToTimelineSec(fromMs, clip, fps)),
        endSec: round1(sourceMsToTimelineSec(toMs, clip, fps)),
        summary: scene.summary,
        shot: scene.shot
      })
    }
  }
  picture.sort((a, b) => a.startSec - b.startSec)

  // ── 上层已经占住的位置 ──────────────────────────────────────────
  const overlays = overlayPictureTracks(timeline.tracks, main.id)
  const covered: CoveredSpan[] = []
  for (const track of overlays) {
    for (const clip of timeline.clips.filter((item) => item.trackId === track.id)) {
      const asset = assetOf(clip)
      // 贴纸/效果只是叠加装饰，不算「画面被换掉了」，这些位置仍可以插 B-roll
      if (asset && isOverlayAssetKind(asset.kind)) continue
      covered.push({
        startSec: round1(clip.startFrame / fps),
        endSec: round1(clipEndFrame(clip) / fps),
        by: `${track.name} 上的「${asset?.name ?? clip.id}」`
      })
    }
  }
  covered.sort((a, b) => a.startSec - b.startSec)

  const overlayTrack = overlays[overlays.length - 1]
  return {
    timelineName: timeline.name,
    fps,
    width: project.width,
    height: project.height,
    mainTrackId: main.id,
    mainTrackName: main.name,
    spanStartSec: round1(spanStartSec),
    spanEndSec: round1(spanEndSec),
    spoken,
    picture,
    covered,
    open: openSpans(round1(spanStartSec), round1(spanEndSec), covered),
    overlayTrackId: overlayTrack?.id,
    overlayTrackName: overlayTrack?.name,
    hasScenes,
    hasTranscript
  }
}

/** 从模型回复里抠出 broll 数组。可能带代码块围栏或前后废话。 */
export function parseBroll(content: string): BrollSuggestion[] {
  const text = content.trim()
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end <= start) return []
  let parsed: unknown
  try {
    parsed = JSON.parse(text.slice(start, end + 1))
  } catch {
    return []
  }
  const raw = (parsed as { broll?: unknown }).broll
  if (!Array.isArray(raw)) return []
  const out: BrollSuggestion[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const record = item as Record<string, unknown>
    const startSec = Number(record.startSec)
    const endSec = Number(record.endSec)
    const str = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')
    const query = str(record.query)
    // explainer 口径里大多数素材是去找的真实画面，不是生成的：没写生成提示词时用搜索词 / 需求描述兜底
    const prompt = str(record.prompt) || query || str(record.need)
    if (!Number.isFinite(startSec) || !Number.isFinite(endSec) || endSec <= startSec) continue
    if (!prompt) continue
    const keywords = Array.isArray(record.keywords)
      ? record.keywords.map((entry) => String(entry).trim()).filter(Boolean)
      : undefined
    const material = normalizeMaterial(record.material)
    const shots = Number(record.shots)
    out.push({
      startSec: Math.max(0, startSec),
      endSec,
      // 认不出来的动机一律归到最保守的那一类，不因为一个字段拼错就丢掉整条建议
      motive: normalizeMotive(record.motive),
      why: typeof record.why === 'string' ? record.why.trim() : '',
      need: typeof record.need === 'string' ? record.need.trim() : prompt,
      prompt,
      negative:
        typeof record.negative === 'string' && record.negative.trim() ? record.negative.trim() : undefined,
      keywords: keywords?.length ? keywords : undefined,
      kind: record.kind === 'video' ? 'video' : 'image',
      ...(material ? { material } : {}),
      ...(Number.isFinite(shots) && shots >= 1 ? { shots: Math.min(12, Math.round(shots)) } : {}),
      ...(typeof record.pip === 'boolean' ? { pip: record.pip } : {}),
      ...(query ? { query } : {})
    })
  }
  return out.sort((a, b) => a.startSec - b.startSec)
}

/**
 * 只排 [fromSec, toSec] 这一段：台词、镜头、已占区间、空位都裁到这一段。
 *
 * 长视频（20 分钟上下）一次排完要模型一口气写近百条建议，写到后面容易乱；
 * 一章一章排（每次 3–6 分钟）稳得多。主画面的起止不动 —— 钩子窗口仍按全片开头算。
 */
export function clipBriefToRange(brief: BrollBrief, fromSec?: number, toSec?: number): BrollBrief {
  const from = typeof fromSec === 'number' && Number.isFinite(fromSec) ? Math.max(brief.spanStartSec, fromSec) : brief.spanStartSec
  const to = typeof toSec === 'number' && Number.isFinite(toSec) ? Math.min(brief.spanEndSec, toSec) : brief.spanEndSec
  if (from <= brief.spanStartSec && to >= brief.spanEndSec) return brief
  const inside = <T extends { startSec: number; endSec: number }>(span: T): boolean => span.endSec > from && span.startSec < to
  return {
    ...brief,
    spoken: brief.spoken.filter(inside),
    picture: brief.picture.filter(inside),
    covered: brief.covered.filter(inside),
    open: brief.open
      .filter(inside)
      .map((span) => ({ startSec: round1(Math.max(span.startSec, from)), endSec: round1(Math.min(span.endSec, to)) }))
      .filter((span) => span.endSec - span.startSec >= BROLL_MIN_OPEN_SEC),
    rangeStartSec: round1(from),
    rangeEndSec: round1(to)
  }
}

/**
 * 把模型的建议夹回合法范围。
 *
 * 必须做：模型即使被明确告知了空位，也照样会排到被占住的地方、排得过长、
 * 或者连着排三条挤在两秒里。这里一条条对着空位夹，夹不进去的丢掉 ——
 * 与其给一条落点错误的建议，不如少给一条。
 */
export function normalizeBroll(
  list: BrollSuggestion[],
  brief: BrollBrief,
  options: BrollPlanOptions = BROLL_DEFAULTS
): { kept: BrollSuggestion[]; dropped: Array<{ startSec: number; endSec: number; reason: string }> } {
  const kept: BrollSuggestion[] = []
  const dropped: Array<{ startSec: number; endSec: number; reason: string }> = []
  /**
   * 钩子窗口：主画面开头这几秒一条都不许盖。
   *
   * 提示词里已经说了，但模型照样会往那儿排 —— 开场那句往往正是信息量最大的一句，
   * 它看着就想配图。这里硬挡：能往后挪就挪，挪不动就丢。
   */
  const hookEnd = brief.spanStartSec + Math.max(0, options.hookGuardSec)
  for (const incoming of [...list].sort((a, b) => a.startSec - b.startSec)) {
    if (kept.length >= options.maxSuggestions) {
      dropped.push({
        startSec: incoming.startSec,
        endSec: incoming.endSec,
        reason: `超出 ${options.maxSuggestions} 条上限`
      })
      continue
    }
    let item = incoming
    if (item.startSec < hookEnd) {
      // 整条都在窗口里 → 丢；只有前半在窗口里 → 把起点推到窗口外
      if (item.endSec - hookEnd < options.minSlotSec) {
        dropped.push({
          startSec: item.startSec,
          endSec: item.endSec,
          reason: `落在开场 ${options.hookGuardSec}s 的钩子窗口里（那几秒要看到人）`
        })
        continue
      }
      item = { ...item, startSec: round1(hookEnd) }
    }
    // 找一个能容下它的空位：取和它交集最大的那个
    const slot = brief.open
      .map((span) => ({
        span,
        overlap: Math.min(span.endSec, item.endSec) - Math.max(span.startSec, item.startSec)
      }))
      .sort((a, b) => b.overlap - a.overlap)[0]
    if (!slot || slot.overlap < options.minSlotSec) {
      dropped.push({ startSec: item.startSec, endSec: item.endSec, reason: '落在已占用区间或没有够长的空位' })
      continue
    }
    let startSec = Math.max(item.startSec, slot.span.startSec)
    let endSec = Math.min(item.endSec, slot.span.endSec)
    // 太长就从起点往后截；太短（被空位夹掉了）就丢
    if (endSec - startSec > options.maxSlotSec) endSec = startSec + options.maxSlotSec
    if (endSec - startSec < options.minSlotSec) {
      dropped.push({ startSec: item.startSec, endSec: item.endSec, reason: `夹进空位后不足 ${options.minSlotSec}s` })
      continue
    }
    const previous = kept[kept.length - 1]
    if (previous && startSec - previous.endSec < options.minGapSec) {
      // 往后挪到满足间隔；挪不动（会挪出空位）就丢
      const shifted = previous.endSec + options.minGapSec
      if (shifted + options.minSlotSec > slot.span.endSec) {
        dropped.push({
          startSec: item.startSec,
          endSec: item.endSec,
          reason: `和上一条间隔不足 ${options.minGapSec}s，且挪不开`
        })
        continue
      }
      endSec = Math.min(slot.span.endSec, shifted + (endSec - startSec))
      startSec = shifted
    }
    kept.push({ ...item, startSec: round1(startSec), endSec: round1(endSec) })
  }
  return { kept, dropped }
}

export type BrollPlanInput = {
  project: Project
  timelineId?: string
  categoryHint?: string
  style?: string
  options?: Partial<BrollPlanOptions>
  /** 编排口径，默认 koubo（短口播）。见 shared/brollPlan 的 BrollProfile */
  profile?: BrollProfile
  /** 只排这一段（时间线秒） */
  fromSec?: number
  toSec?: number
  /** 偏好的厂商与模型。不传就读 `currentAgentModel()`（用户此刻在对话里选的那个） */
  prefer?: { providerId?: string; modelId?: string } | null
}

export async function planBroll(input: BrollPlanInput): Promise<BrollPlanResult> {
  const profile: BrollProfile = normalizeBrollProfile(input.profile)
  const built = buildBrollBrief(input.project, input.timelineId)
  if ('error' in built) return { ok: false, message: built.error, suggestions: [] }
  const brief = clipBriefToRange(built, input.fromSec, input.toSec)
  // 不能直接展开：工具参数里没填的那些是显式 undefined，会盖掉默认值。见 resolveBrollOptions。
  // explainer / commentary 的条数按这次要排的时长给，所以要等 brief（和区间）算出来再定
  const span = (brief.rangeEndSec ?? brief.spanEndSec) - (brief.rangeStartSec ?? brief.spanStartSec)
  const options = resolveBrollOptions(input.options, profileDefaults(profile, span))

  if (!brief.hasTranscript) {
    return {
      ok: false,
      message: `主画面轨「${brief.mainTrackName}」上的素材还没有转写，读不到台词就没法判断哪句该配画面。先 transcribe_media。`,
      brief,
      suggestions: []
    }
  }
  if (!brief.open.length) {
    const from = brief.rangeStartSec ?? brief.spanStartSec
    const to = brief.rangeEndSec ?? brief.spanEndSec
    return {
      ok: false,
      message: `主画面 ${from}s–${to}s 已经被上层画面占满了，没有能插 B-roll 的空位。`,
      brief,
      suggestions: []
    }
  }

  let settings: ApiSettings | null = null
  try {
    settings = await window.desktop.getApiSettings()
  } catch (error) {
    previewLog.error('agent', 'B-roll 编排：读不到 API 配置', error)
  }
  // 纯文本推理，不需要看图；优先用设置里钉的对话模型，没钉就用对话窗口选的那个
  const pick = pickModel(settings, { prefer: input.prefer ?? preferredFor('chat') })
  if (!pick) {
    return {
      ok: false,
      message: '没有可用的对话模型。去「菜单栏 → API 配置」开一家并填好密钥。',
      brief,
      suggestions: []
    }
  }

  const messages: AgentChatMessage[] = [
    { role: 'system', content: brollPromptFor(profile) },
    {
      role: 'user',
      content: briefToPrompt(brief, options, { categoryHint: input.categoryHint, style: input.style, profile })
    }
  ]
  previewLog.log('agent', 'info', 'B-roll 编排：开始', {
    口径: profile,
    区间: brief.rangeStartSec !== undefined ? `${brief.rangeStartSec}s–${brief.rangeEndSec}s` : '全片',
    时间线: brief.timelineName,
    主画面轨: brief.mainTrackName,
    台词段: brief.spoken.length,
    镜头段: brief.picture.length,
    已占段: brief.covered.length,
    空位: brief.open.length,
    provider: pick.providerId,
    model: pick.modelId
  })

  const reply = await window.desktop.agentChat({
    providerId: pick.providerId,
    modelId: pick.modelId,
    messages,
    // BROLL_PROMPT 里已经写明「只输出一个 JSON 对象，不要任何解释文字、不要代码块围栏」，
    // 这是官方要求的配套条件，开上它能少一类解析失败
    jsonOutput: true,
    /**
     * 编排要结论不要过程：提示词已经把规则写死，输出就是一个 JSON。MiMo / DeepSeek 不传就默认开思考，
     * 一次性请求整包返回、没有进度，想得久了还会撞上超时。别家不认这个开关，传了无害。
     */
    thinking: false
  })
  if (!reply.ok) {
    return { ok: false, message: `模型请求失败：${reply.message}`, brief, suggestions: [] }
  }
  const raw = parseBroll(reply.content ?? '')
  if (!raw.length) {
    previewLog.log('agent', 'warn', 'B-roll 编排：没解析出建议', {
      回复前300字: (reply.content ?? '').slice(0, 300)
    })
    return {
      ok: false,
      message: '模型没给出可解析的 B-roll 建议（详情见日志）。可以换个模型再试，或者直接根据返回里的 brief 自己排。',
      brief,
      suggestions: [],
      usedProvider: pick.providerId,
      usedModel: pick.modelId
    }
  }
  const { kept, dropped } = normalizeBroll(raw, brief, options)
  previewLog.log('agent', 'info', 'B-roll 编排：完成', {
    模型给出: raw.length,
    采纳: kept.length,
    丢弃: dropped.map((item) => `${item.startSec}s：${item.reason}`)
  })
  if (!kept.length) {
    return {
      ok: false,
      message: `模型给了 ${raw.length} 条建议，但都排在已占用区间或长度不合法（${dropped
        .map((item) => item.reason)
        .join('；')}）。可以按返回里的 brief 自己排。`,
      brief,
      suggestions: [],
      usedProvider: pick.providerId,
      usedModel: pick.modelId
    }
  }
  const skipped = dropped.length ? `，另有 ${dropped.length} 条因落点不合法被丢掉` : ''
  return {
    ok: true,
    message: `给出 ${kept.length} 处 B-roll 建议${skipped}（用的是 ${pick.modelName}）`,
    brief,
    suggestions: kept,
    usedProvider: pick.providerId,
    usedModel: pick.modelId
  }
}
