/**
 * 同词快切片头（make_match_cut_intro）：聚焦一个词，代码模拟的书页 / 报纸 / 网页 / 搜索结果 / 聊天记录…一页页越切越快，
 * 每一页里的这个词都叠在画面同一个位置、同一个大小，最后只留下这个词（或停在最后一页 / 冲进这个词闪白）。
 *
 * 画面是预览引擎的内置动效 intro-match-cut（packages/preview-engine/src/motionLib/matchCut/）：整屏不透明，预览和导出同一条管线。
 * 这个工具管时间线上的那一半：
 *
 * 1. 默认「插在前面」：在正片开头（或指定的那一段前面）插入片头，正片和它后面的所有内容（字幕、配音、B-roll、音效、效果条）一起顺延 ——
 *    口播一句不丢；overlay = 直接盖在开头几秒上（口播照常走，适合第一句话就是这个词）；
 * 2. 页面上的字：模型写的带关键词的句子（lines）优先，其余的字用口播原话（filler，页面像在讲这条视频的事），再不够用内置的中性句子；
 * 3. 音效按同一份时间轴合成：每一刀一声（慢的几刀是纸声，快起来是越来越高的轻敲），快切收尾前一段上升铺垫，结尾一下重音，
 *    挂在片头片段上（clip.sound，跟着片段走）。
 *
 * 再调一次（同一个片头的 clipId，或者正片 id，或者什么都不传）= 修改：只传要改的，长度变了后面的内容跟着挪。
 */
import {
  clipConflictsLane,
  clipDurationFrames,
  clipEndFrame,
  createId,
  getTimeline,
  insertTrackRelative,
  isPassthroughAsset,
  mapTimeline,
  syncTimelineTracks,
  type Asset,
  type Clip,
  type Project,
  type Timeline,
  type Track
} from '@kb/project-schema'
import {
  MATCH_CUT_END_BGS,
  MATCH_CUT_ENDINGS,
  MATCH_CUT_ID,
  MATCH_CUT_KINDS,
  MATCH_CUT_LOOKS,
  MATCH_CUT_MARKS,
  MATCH_CUT_MIXES,
  MATCH_CUT_PRINT_KINDS,
  MATCH_CUT_RHYTHMS,
  compactMotionParams,
  matchCutPageAt,
  matchCutSequence,
  matchCutTimeline,
  matchCutWord,
  mergeMotionParams,
  motionAssetById,
  motionPath,
  previewLog,
  type MotionValues
} from '@kb/preview-engine'
import type { MgSoundCue } from '../../../shared/mgScene'
import { toolEditor as useEditor } from '../store'
import { shiftFilmEdits } from './craft/insert'
import { introOwner, layIntroSound, prepareMatchEdit, rebuildMatchEdit } from './matchCutEdit'
import type { AgentToolResult } from './agentTools'
import { renderSceneSound } from './mgSound'
import { currentSfxChannel, ensureChannelFiles } from './sfxChannel'
import { SFX_ENGINE_VERSION } from './sfx/engine'
import { hashString } from './sfx/rng'

type Raw = Record<string, unknown>
type ClipSound = NonNullable<Clip['sound']>

export const MATCH_CUT_TOOL_NAMES: ReadonlySet<string> = new Set(['make_match_cut_intro'])

/** 工具挂上去的声音的 key 前缀（motionSound 的自动配音只认它自己的 ms 前缀，不会把这段摘掉） */
export const MATCH_CUT_SOUND_PREFIX = 'matchcut-'

const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value) })
const fail = (message: string, extra?: Raw): AgentToolResult => json({ ok: false, message, ...(extra ?? {}) })
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : typeof v === 'number' && Number.isFinite(v) ? String(v) : '')
const num = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined
const r2 = (v: number): number => Math.round(v * 100) / 100
const chars = (s: string): string[] => Array.from(s)
const cut = (s: string, n: number): string => (chars(s).length > n ? chars(s).slice(0, n).join('') : s)

/** 数组或「| ；; 换行」分隔的字符串 → 条目（undefined = 没给） */
function listOf(v: unknown): string[] | undefined {
  if (v === undefined || v === null) return undefined
  const raw = Array.isArray(v) ? v.map(str) : str(v).split(/\s*(?:\||\n|；|;)\s*/)
  return raw.map((s) => s.replace(/\|/g, '｜').trim()).filter(Boolean)
}

/** id / 中文名 / 别名 → 选项 id；认不出 = null */
function pickId(raw: string, options: ReadonlyArray<readonly [string, string]>, aliases: Record<string, string> = {}): string | null {
  const text = raw.trim()
  if (!text) return null
  const low = text.toLowerCase()
  for (const [id, label] of options) if (id.toLowerCase() === low || label === text) return id
  for (const [alias, id] of Object.entries(aliases).sort((a, b) => b[0].length - a[0].length)) if (low.includes(alias.toLowerCase())) return id
  for (const [id, label] of options) if (label.includes(text) || text.includes(label)) return id
  return null
}

const MIX_ALIASES: Record<string, string> = { 报刊特写: 'press', 文章: 'press', 杂志批注: 'proof', 批注: 'proof', 暗房: 'index', 检索: 'index', 浏览器: 'browser', 浏览器文章: 'browser', 书: 'books', 书本: 'books', 书籍: 'books', 书报: 'print', 报纸: 'print', 杂志: 'print', 纸质: 'print', 网页: 'screen', 屏幕: 'screen', 手机: 'screen', 聊天: 'chat', 社交: 'chat', 微信: 'chat', 混合: 'all', 全部: 'all' }
const MARK_ALIASES: Record<string, string> = { 荧光: 'marker', 高亮: 'marker', 划线: 'underline', 下划线: 'underline', 框: 'box', 红框: 'box', 圈: 'circle', 变色: 'ink', 红字: 'ink', 不标: 'none', 自动: 'auto' }
const LOOK_ALIASES: Record<string, string> = { 黑白: 'mono', 单色: 'mono', 复古: 'warm', 暖: 'warm', 旧: 'warm', 原色: 'natural', 彩色: 'natural' }
const ENDING_ALIASES: Record<string, string> = { 留下: 'word', 只留: 'word', 这个词: 'word', 标题: 'word', 停: 'hold', 最后一页: 'hold', 冲进: 'zoom', 闪白: 'zoom', 推进: 'zoom' }
const RHYTHM_ALIASES: Record<string, string> = { 加速: 'accel', 越来越快: 'accel', 越切越快: 'accel', 落定: 'land', 慢下来: 'land', 匀速: 'steady', 均匀: 'steady' }
const BG_ALIASES: Record<string, string> = { 白: 'paper', 纸: 'paper', 黑: 'black', 强调: 'accent', 黄: 'accent' }
const FONT_OPTIONS = [
  ['serif', '宋体'],
  ['sans', '黑体'],
  ['kai', '楷体'],
  ['round', '圆体']
] as const
const FONT_ALIASES: Record<string, string> = { 宋: 'serif', 衬线: 'serif', 黑: 'sans', 无衬线: 'sans', 楷: 'kai', 手写: 'kai', 圆: 'round' }
const KIND_ALIASES: Record<string, string> = {
  书: 'book',
  小说: 'book',
  课本: 'textbook',
  教材: 'textbook',
  词典: 'dictionary',
  字典: 'dictionary',
  报纸: 'newspaper',
  杂志: 'magazine',
  论文: 'paper',
  pdf: 'paper',
  笔记: 'handwritten',
  手写: 'handwritten',
  网页: 'web',
  文章: 'web',
  搜索: 'search',
  百科: 'wiki',
  聊天: 'chat',
  微信: 'chat',
  消息: 'chat',
  动态: 'social',
  微博: 'social',
  朋友圈: 'social',
  评论: 'social',
  备忘录: 'notes',
  代码: 'code',
  电子书: 'ereader',
  阅读器: 'ereader'
}

const labelOf = (options: ReadonlyArray<readonly [string, string]>, id: string): string => options.find((o) => o[0] === id)?.[1] ?? id

// ── 时间线上找东西 ──────────────────────────────────────────────────

const assetOf = (project: Project, clip: Clip): Asset | undefined => project.assets.find((a) => a.id === clip.assetId)
const nameOf = (project: Project, clip: Clip): string => assetOf(project, clip)?.name ?? clip.id
const isIntro = (clip: Clip): boolean => clip.motion?.id === MATCH_CUT_ID && (!clip.matchIntro || !!introOwner(clip))

/** 一段画面（视频 / 图片，不是效果、动效、贴纸、字幕、纯音频） */
function isPicture(project: Project, clip: Clip): boolean {
  const asset = assetOf(project, clip)
  return Boolean(asset && clip.hasVideo && !isPassthroughAsset(asset) && (asset.kind === 'video' || asset.kind === 'image'))
}

function trackIndex(timeline: Timeline): Map<string, number> {
  return new Map(timeline.tracks.map((track, i) => [track.id, i]))
}

function findClip(project: Project, id: string): { timeline: Timeline; clip: Clip } | null {
  for (const timeline of project.timelines) {
    const clip = timeline.clips.find((item) => item.id === id)
    if (clip) return { timeline, clip }
  }
  return null
}

/** 时间线上最早出现的一段画面（同一时刻取靠下的轨，主轨在最下面） */
function earliestPicture(project: Project, timeline: Timeline): Clip | null {
  const idx = trackIndex(timeline)
  let best: Clip | null = null
  for (const clip of timeline.clips) {
    const track = timeline.tracks.find((t) => t.id === clip.trackId)
    if (!track || track.kind === 'audio' || track.kind === 'subtitle' || clip.hidden || !isPicture(project, clip)) continue
    if (!best || clip.startFrame < best.startFrame || (clip.startFrame === best.startFrame && (idx.get(clip.trackId) ?? 0) > (idx.get(best.trackId) ?? 0))) best = clip
  }
  return best
}

/** 最下面那条画面轨（时间线上还没有画面时片头放这里） */
function mainVideoTrack(timeline: Timeline): Track | null {
  for (let i = timeline.tracks.length - 1; i >= 0; i -= 1) {
    const track = timeline.tracks[i]
    if (track.kind !== 'audio' && track.kind !== 'subtitle') return track
  }
  return null
}

/** 紧贴在这段画面前面（同一条轨首尾相接）或者盖在它开头的片头 */
function introBefore(timeline: Timeline, picture: Clip): Clip | null {
  return (
    timeline.clips.find(c => isIntro(c) && c.matchIntro?.hostId === picture.id) ??
    timeline.clips.find((c) => isIntro(c) && c.trackId === picture.trackId && clipEndFrame(c) === picture.startFrame) ??
    timeline.clips.find((c) => isIntro(c) && c.startFrame === picture.startFrame) ??
    null
  )
}

type Target = { timeline: Timeline; intro: Clip | null; picture: Clip | null; F: number; hostTrackId: string }

function resolveTarget(args: Raw): Target | { error: string } {
  const state = useEditor.getState()
  const project = state.project
  const id = str(args.clipId)
  let hit = id ? findClip(project, id) : null
  if (id && !hit) return { error: `找不到片段 ${id}（read_timeline 看一下现在的片段 id）` }
  if (!hit && state.selectedClipId) {
    const sel = findClip(project, state.selectedClipId)
    if (sel && (isIntro(sel.clip) || isPicture(project, sel.clip))) hit = sel
  }
  const timeline = hit?.timeline ?? getTimeline(project)
  if (!hit) {
    // 什么都没指定：时间线上已经有片头就改它（不叠第二个），没有就做在最早的那段画面前面
    const existing = timeline.clips.filter(isIntro).sort((a, b) => a.startFrame - b.startFrame)[0]
    if (existing) return { timeline, intro: existing, picture: null, F: existing.startFrame, hostTrackId: existing.trackId }
    const first = earliestPicture(project, timeline)
    if (!first) {
      const main = mainVideoTrack(timeline)
      if (!main) return { error: '时间线上没有画面轨' }
      return { timeline, intro: null, picture: null, F: 0, hostTrackId: main.id }
    }
    hit = { timeline, clip: first }
  }
  const clip = hit.clip
  if (isIntro(clip)) return { timeline: hit.timeline, intro: clip, picture: null, F: clip.startFrame, hostTrackId: clip.trackId }
  if (!isPicture(project, clip)) return { error: '这个片段不是画面（视频 / 图片）：片头要做在某一段画面前面，或者传片头本身的 id' }
  const intro = introBefore(hit.timeline, clip)
  if (intro) return { timeline: hit.timeline, intro, picture: clip, F: intro.startFrame, hostTrackId: intro.trackId }
  return { timeline: hit.timeline, intro: null, picture: clip, F: clip.startFrame, hostTrackId: clip.trackId }
}

// ── 顺延（涟漪插入）────────────────────────────────────────────────

type Ripple = { clips: Clip[]; moved: Set<string>; untouched: string[]; locked: string[] }

/** 在 at 帧插入 / 抽掉 delta 帧：at 及以后开始的全部挪（所有轨）；跨过 at 的（比如更早开始的配乐）不动，记下来（片头 introTools.ts 也用它） */
export function rippleClips(project: Project, timeline: Timeline, at: number, delta: number, skip: ReadonlySet<string>): Ripple {
  const moved = new Set<string>()
  const untouched: string[] = []
  const locked = new Set<string>()
  const clips = timeline.clips.map((clip) => {
    if (delta === 0 || skip.has(clip.id)) return clip
    if (clip.startFrame >= at) {
      const track = timeline.tracks.find((t) => t.id === clip.trackId)
      if (track?.locked) locked.add(track.name)
      moved.add(clip.id)
      return { ...clip, startFrame: Math.max(0, clip.startFrame + delta) }
    }
    if (clipEndFrame(clip) > at) untouched.push(nameOf(project, clip))
    return clip
  })
  return { clips, moved, untouched, locked: [...locked] }
}

/** 挪完之后有没有撞车（只看挪过的；效果 / 动效 / 贴纸不占轨道空间，不算） */
function laneClash(project: Project, clips: Clip[], moved: ReadonlySet<string>): string | null {
  const byTrack = new Map<string, Clip[]>()
  for (const clip of clips) {
    if (isPassthroughAsset(assetOf(project, clip))) continue
    const list = byTrack.get(clip.trackId) ?? []
    list.push(clip)
    byTrack.set(clip.trackId, list)
  }
  for (const list of byTrack.values()) {
    list.sort((a, b) => a.startFrame - b.startFrame)
    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length && list[j].startFrame < clipEndFrame(list[i]); j += 1) {
        const a = list[i]
        const b = list[j]
        if (!moved.has(a.id) && !moved.has(b.id)) continue
        for (const lane of ['video', 'audio'] as const) {
          if (clipConflictsLane(a, assetOf(project, a), lane) && clipConflictsLane(b, assetOf(project, b), lane)) return `「${nameOf(project, a)}」和「${nameOf(project, b)}」`
        }
      }
    }
  }
  return null
}

/**
 * 叠加模式的落点：放在**最上面**的画面轨（这段时间空着就用它，否则在它上面新建一条）。
 * 不能像普通包装那样贴着宿主往上找空轨：中间那条轨上的调色 / 滤镜效果条会往下找最近的画面，片头在它下面就会被调色。
 */
function overlayLane(timeline: Timeline, hostTrackId: string, from: number, to: number): { trackId: string; tracks?: Track[] } {
  const free = (trackId: string): boolean => !timeline.clips.some((c) => c.trackId === trackId && c.startFrame < to && from < clipEndFrame(c))
  // 轨道数组越靠前越靠上：第一条画面轨就是最上面那条
  const top = timeline.tracks.find((t) => t.kind !== 'audio' && t.kind !== 'subtitle')
  if (!top) return { trackId: hostTrackId }
  if (!top.locked && free(top.id)) return { trackId: top.id }
  const inserted = insertTrackRelative(timeline.tracks, top.id, 'above')
  if (!inserted) return { trackId: hostTrackId }
  return { trackId: inserted.track.id, tracks: inserted.tracks }
}

// ── 页面上的字：口播原话 ────────────────────────────────────────────

/** 整条时间线讲了什么：转写的句子（优先）或字幕，按时间顺序、去重 */
function spokenLines(project: Project, timeline: Timeline): string[] {
  const fps = Math.max(1, project.fps)
  const out: string[] = []
  const clips = [...timeline.clips].sort((a, b) => a.startFrame - b.startFrame)
  for (const clip of clips) {
    const tr = assetOf(project, clip)?.transcript
    if (!tr?.words.length) continue
    const lo = (clip.inFrame / fps) * 1000
    const hi = (clip.outFrame / fps) * 1000
    if (tr.segments?.length) {
      for (const s of tr.segments) if (s.endMs > lo && s.startMs < hi) out.push(s.text)
    } else {
      const words = tr.words.filter((w) => w.startMs >= lo && w.startMs < hi).map((w) => w.word)
      const cjk = words.some((w) => /[\u4e00-\u9fff]/.test(w))
      out.push(words.join(cjk ? '' : ' '))
    }
  }
  let lines = out.flatMap((s) => s.split(/[。！？!?；;\n]+/))
  if (!lines.join('').trim()) {
    lines = clips.filter((c) => assetOf(project, c)?.kind === 'subtitle').map((c) => assetOf(project, c)?.name ?? '')
  }
  const seen = new Set<string>()
  const clean: string[] = []
  for (const line of lines) {
    const t = line.replace(/\s+/g, ' ').replace(/\|/g, '｜').trim()
    if (chars(t).length < 4 || seen.has(t)) continue
    seen.add(t)
    clean.push(cut(t, 60))
  }
  return clean.slice(0, 140)
}

const STOP = new Set(
  '我们 你们 他们 一个 这个 那个 就是 然后 因为 所以 可以 没有 什么 大家 今天 自己 时候 如果 但是 还是 已经 其实 这样 那么 觉得 知道 一下 不是 的话 现在 一些 这些 那些 怎么 为什么 这里 那里 而且 或者 应该 需要 时间 东西 问题 一样 非常 真的 开始 出来 起来 一点 我的 你的 他的 是不 不要 能够 视频'.split(
    ' '
  )
)

/** 没给关键词时的候选：口播里出现最多的两三个字的词（粗略的字频统计，排除虚词） */
function wordCandidates(lines: string[]): string[] {
  const count = new Map<string, number>()
  for (const line of lines) {
    const runs = line.match(/[\u4e00-\u9fff]+/g) ?? []
    for (const run of runs) {
      const cs = chars(run)
      for (let n = 2; n <= 3; n += 1) {
        for (let i = 0; i + n <= cs.length; i += 1) {
          const g = cs.slice(i, i + n).join('')
          if (STOP.has(g) || /^[的了是在和有也就都要会这那你我他她它]|[的了吗呢吧啊呀]$/.test(g)) continue
          count.set(g, (count.get(g) ?? 0) + 1)
        }
      }
    }
  }
  return [...count.entries()]
    .filter(([, n]) => n >= 2)
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .map(([g]) => g)
    .filter((g, i, all) => !all.slice(0, i).some((h) => h.includes(g) || g.includes(h)))
    .slice(0, 8)
}

// ── 音效（挂在片头片段上）──────────────────────────────────────────

type SoundPlan = { cues: MgSoundCue[]; cuts: number }

/**
 * 每一刀一声：按项目帧率逐帧走一遍时间轴，页码变了就是画面上真正切了一刀（比 fps 还快的页本来就看不见，不配声音）。
 * 停得久的纸质页用翻纸声，其余是轻敲，越往后音调越高、越轻（密起来像一阵越来越急的哒哒声）；
 * 快切收尾前一段上升铺垫，结尾一下重音（只留下这个词：标题砸入；停在最后一页：卡点打击；冲进这个词：气流 + 打击）。
 */
function soundPlan(values: MotionValues, D: number, fps: number, gainDb: number): SoundPlan {
  const tl = matchCutTimeline(values, D)
  const seq = matchCutSequence(values, tl.starts.length)
  const cues: MgSoundCue[] = []
  const frames = Math.max(1, Math.round(D * fps))
  let prev = -2
  let prevAt = -1
  let cuts = 0
  for (let f = 0; f < frames; f += 1) {
    const t = f / fps
    const idx = matchCutPageAt(tl, t)
    if (idx === prev) continue
    prev = idx
    if (idx < 0) break
    const gap = prevAt < 0 ? Number.POSITIVE_INFINITY : t - prevAt
    prevAt = t
    cuts += 1
    const k = Math.min(1, t / Math.max(0.1, tl.cutEnd))
    const at = Math.round(t * 1000) / 1000
    const mix = seq[idx]
    if (mix === 'press' || mix === 'proof' || mix === 'index' || mix === 'browser') {
      // 文章连切只在开头留一次完整纸响。短刀用干脆的单次触发，避免长尾叠成一团。
      const slow = gap >= 0.23
      const id = mix === 'browser' ? (slow ? 'mouse-click' : 'click')
        : mix === 'index' ? (idx % 2 ? 'kbb-key-1' : 'kbb-key-2')
        : mix === 'proof' ? (slow ? 'pen-click' : 'mouse-click')
        : idx === 0 ? 'page' : slow ? 'kbb-paper-1' : 'snap'
      const soft = id === 'page' ? 14 : id === 'kbb-paper-1' ? 13 : slow ? 6 : gap < 0.09 ? 11 : 8
      cues.push({ id, at, gain: gainDb - soft, pitch: Math.round(-3 + k * 5), align: 'start', variation: 0.11, seed: 713 + idx, timed: true })
    } else if (gap >= 0.18 && MATCH_CUT_PRINT_KINDS.has(seq[idx] ?? '')) {
      cues.push({ id: 'page', at, gain: gainDb - 7, pitch: 3, align: 'start', variation: 0.3, seed: 21 + idx, timed: true })
    } else {
      const soft = gap >= 0.1 ? 4 : gap >= 0.06 ? 8 : 12
      cues.push({ id: 'tap', at, gain: gainDb - soft, pitch: Math.round(-2 + 9 * k), align: 'start', variation: 0, timed: true })
    }
  }
  const end = Math.round(tl.cutEnd * 1000) / 1000
  if (tl.cutEnd >= 1.4) {
    const lift = seq[0] === 'press' ? 'whoosh-up' : seq[0] === 'proof' ? 'reverse' : seq[0] === 'browser' ? 'whoosh-soft' : 'riser'
    const span = lift === 'riser' ? 2.4 : 1.3
    cues.push({ id: lift, at: end, gain: gainDb - (seq[0] === 'index' ? 14 : 9), dur: Math.min(span, tl.cutEnd * 0.8), align: 'peak', timed: true })
  }
  if (tl.ending === 'word') cues.push({ id: 'title-hit', at: end, gain: gainDb - 1, timed: true })
  else if (tl.ending === 'hold') cues.push({ id: 'punch', at: end, gain: gainDb - 2, align: 'start', timed: true })
  else if (end < D - 0.15) {
    cues.push({ id: 'punch', at: end, gain: gainDb - 5, align: 'start', timed: true })
    cues.push({ id: 'whoosh', at: Math.round((D - 0.1) * 1000) / 1000, gain: gainDb - 2, align: 'peak', timed: true })
  }
  return { cues: cues.slice(0, 230), cuts }
}

async function renderIntroSound(cues: MgSoundCue[], D: number): Promise<{ sound: ClipSound | null; message?: string; report?: string }> {
  if (!cues.length) return { sound: null, message: '没有音效点' }
  // 刚启动时文件型音效可能仍在扫描，等所选渠道准备好再逐刀取声。
  await ensureChannelFiles(currentSfxChannel())
  const durationSec = D
  const { wav, report } = await renderSceneSound({ cues, music: null }, durationSec)
  if (!wav) return { sound: null, message: report.问题?.join('；') || '没有能响的音效' }
  // 文件按名字复用：名字里要包含全部输入（音效引擎版本、每个音效点、时长）
  const key = `${MATCH_CUT_SOUND_PREFIX}${hashString(JSON.stringify({ v: SFX_ENGINE_VERSION, channel: currentSfxChannel(), cues, durationSec })).toString(36)}`
  const written = await window.desktop.writeGeneratedAudio(key, wav, 'sfxRender')
  if (!written.ok || !written.path) return { sound: null, message: `声音落盘失败：${written.message}` }
  return { sound: { path: written.path, durationSec, key }, report: `${report.音效点.length} 个音效点，响度 ${report.响度LUFS} LUFS` }
}

// ── 主流程 ──────────────────────────────────────────────────────────

const NUM_KEYS: Array<[string, string]> = [
  ['fisheye', 'fisheye'],
  ['edgeBlur', 'edgeBlur'],
  ['clearRadius', 'clearRadius'],
  ['barSize', 'barSize'],
  ['density', 'density'],
  ['focus', 'focus'],
  ['pen', 'pen'],
  ['wordH', 'wordH'],
  ['wordSize', 'wordH'],
  ['wordY', 'wordY'],
  ['dim', 'dim'],
  ['grain', 'grain'],
  ['tilt', 'tilt'],
  ['seed', 'seed'],
  ['first', 'first'],
  ['fastest', 'fastest'],
  ['push', 'push'],
  ['endSec', 'endSec']
]

async function makeMatchCutIntro(args: Raw): Promise<AgentToolResult> {
  const def = motionAssetById(MATCH_CUT_ID)
  if (!def) return fail('预览引擎里没有同词快切片头（intro-match-cut）：程序版本不对，重装一下')
  const found = resolveTarget(args)
  if ('error' in found) return fail(found.error)
  const state = useEditor.getState()
  const project = state.project
  const previous = found.intro?.element ? prepareMatchEdit(found.timeline,found.intro) : undefined
  const timeline = previous?.timeline ?? getTimeline(project, found.timeline.id)
  const fps = Math.max(1, project.fps)
  const host = timeline.tracks.find((t) => t.id === (previous?.base.trackId ?? found.hostTrackId))
  if (!host || host.kind === 'audio' || host.kind === 'subtitle') return fail('片头要放在画面轨上')
  if (host.locked) return fail(`轨道「${host.name}」锁着：先解锁再做片头`)
  const intro = previous?.base ?? found.intro
  const firstRun = !intro
  const dryRun = args.dryRun === true
  const notes: string[] = []

  // ① 参数：第一次 = 默认 + 这次给的；修改 = 上次的 + 这次给的
  const values: MotionValues = mergeMotionParams(def, intro?.motion?.params)
  const spoken = spokenLines(project, timeline)
  const wordArg = str(args.word)
  if (firstRun && !wordArg) {
    const cands = wordCandidates(spoken)
    return fail('word 没给：片头聚焦哪个词？从口播里挑一个核心词（2–4 个字最好，例如视频讲剪辑就用「剪辑」）', cands.length ? { 口播里出现最多的词: cands } : undefined)
  }
  const oldWord = intro ? matchCutWord(values.word) : ''
  if (wordArg) values.word = matchCutWord(wordArg)
  const word = matchCutWord(values.word)
  if (wordArg && chars(wordArg).length > 16) notes.push(`关键词太长，只用前 16 个字「${word}」`)

  const linesArg = listOf(args.lines)
  const previousMix = values.mix
  if (!firstRun && word !== oldWord && linesArg === undefined && values.lines) {
    values.lines = ''
    notes.push(`换了关键词：上次的 lines 不带「${word}」，这次用的是口播原话和内置句式。要更像样就带上新的 lines 再调一次`)
  }
  if (linesArg !== undefined) {
    const keep = linesArg.filter((s) => s.includes(word)).map((s) => cut(s, 40))
    if (keep.length < linesArg.length) notes.push(`lines 里有 ${linesArg.length - keep.length} 句不带「${word}」，没用（每一句都要带这个词，页面上对齐的就是它）`)
    values.lines = keep.slice(0, 40).join('|')
  }
  for (const key of ['headlines', 'copy'] as const) {
    const list = listOf(args[key])
    if (list) values[key] = list.slice(0, 40).map((s) => cut(s, key === 'copy' ? 360 : 36)).join('|')
    else if (intro && word !== oldWord) values[key] = ''
  }
  for (const key of ['title', 'definition', 'pinyin', 'en', 'folio', 'browserHost'] as const) {
    if (key in args && args[key] !== undefined && args[key] !== null) values[key] = cut(str(args[key]), key === 'definition' ? 80 : 30)
  }
  // 页面上的其它字：口播原话（第一次做时取；之后口播改了也可以 refreshText:true 再取一次）
  if (firstRun || args.refreshText === true) {
    let total = 0
    const picked: string[] = []
    for (const line of spoken) {
      total += chars(line).length + 1
      if (total > 4000) break
      picked.push(line)
    }
    values.filler = picked.join('|')
  }
  const kindsArg = listOf(args.kinds)
  if (kindsArg !== undefined) {
    const ids = kindsArg.map((k) => pickId(k, MATCH_CUT_KINDS, KIND_ALIASES)).filter((k): k is string => Boolean(k))
    if (kindsArg.length && !ids.length) return fail(`kinds 一个都不认识：${MATCH_CUT_KINDS.map(([id, label]) => `${id} ${label}`).join(' / ')}`)
    values.kinds = [...new Set(ids)].join('|')
  }
  const pickInto = (key: string, options: ReadonlyArray<readonly [string, string]>, aliases: Record<string, string>): string | null => {
    const raw = str(args[key])
    if (!raw) return null
    const id = pickId(raw, options, aliases)
    if (!id) return `${key}="${raw}" 不认识：${options.map((o) => `${o[0]} ${o[1]}`).join(' / ')}`
    values[key] = id
    return null
  }
  const pickErr =
    pickInto('mix', MATCH_CUT_MIXES, MIX_ALIASES) ??
    pickInto('mark', MATCH_CUT_MARKS, MARK_ALIASES) ??
    pickInto('look', MATCH_CUT_LOOKS, LOOK_ALIASES) ??
    pickInto('ending', MATCH_CUT_ENDINGS, ENDING_ALIASES) ??
    pickInto('rhythm', MATCH_CUT_RHYTHMS, RHYTHM_ALIASES) ??
    pickInto('endBg', MATCH_CUT_END_BGS, BG_ALIASES) ??
    pickInto('endFont', FONT_OPTIONS, FONT_ALIASES)
  if (pickErr) return fail(pickErr)
  const article = ['press', 'proof', 'index', 'browser'].includes(String(values.mix))
  if (args.findBar !== undefined) {
    if (args.findBar !== 'show' && args.findBar !== 'hide') return fail('findBar 应为 show 或 hide')
    values.findBar = args.findBar
  }
  if (article && kindsArg?.length) return fail('纯文章片头请去掉 kinds，直接选 mix')
  if (article && linesArg && linesArg.some((s) => !cut(s, 40).includes(word))) return fail('纯文章的 lines 每句前 40 字须含关键词，避免标题和正文错页')
  if (article && (firstRun || previousMix !== values.mix)) {
    values.kinds = ''
    const preset = values.mix === 'browser' ? '#FFBD43' : values.mix === 'index' ? '#94FFD4' : values.mix === 'proof' ? '#F04625' : '#FFDB43'
    if (!str(args.accent)) values.accent = preset
    if (!str(args.endBg)) values.endBg = values.mix === 'index' ? 'black' : 'paper'
    if (!str(args.endFont)) values.endFont = values.mix === 'press' ? 'serif' : 'sans'
    if (firstRun && !str(args.ending) && !str(args.title)) values.ending = 'hold'
    if (firstRun) values.wordH = 0.082
  }
  if (str(args.mix) && kindsArg === undefined) values.kinds = ''
  const accent = str(args.accent)
  if (accent) {
    if (!/^#[0-9a-f]{6}$/i.test(accent)) return fail(`accent="${accent}" 要写成 #RRGGBB（例如荧光黄 #FFD84A）`)
    values.accent = accent
  }
  for (const [arg, key] of NUM_KEYS) {
    const v = num(args[arg])
    if (v === undefined) continue
    const spec = def.ownParams?.find((p) => p.key === key)
    const lo = spec?.min ?? Number.NEGATIVE_INFINITY
    const hi = spec?.max ?? Number.POSITIVE_INFINITY
    const out = Math.min(hi, Math.max(lo, key === 'seed' ? Math.round(v) : v))
    if (out !== v) notes.push(`${arg}=${v} 超出范围，按 ${out}`)
    values[key] = out
  }
  // 片头从开场第一帧起整屏盖住，外层的位移 / 缩放保持原样
  values.x = 0
  values.y = 0
  values.scale = 1

  // ② 时长
  const oldFrames = intro ? clipDurationFrames(intro) : 0
  const durArg = num(args.durationSec)
  let D = durArg ?? (intro ? oldFrames / fps : 3.6)
  if (D < 1.2 || D > 12) {
    notes.push(`durationSec=${r2(D)} 不合适（1.2–12 秒），按 ${r2(Math.min(12, Math.max(1.2, D)))}`)
    D = Math.min(12, Math.max(1.2, D))
  }
  const N = Math.max(1, Math.round(D * fps))
  D = N / fps
  const floorArg = num(args.minPageFrames)
  const minPageFrames = Math.min(30, Math.max(1, Math.round(floorArg ?? (Number(values.minPageSec) * fps || 2))))
  values.minPageSec = minPageFrames / fps
  if (values.ending === 'word' && Number(values.endSec) > 0 && Number(values.endSec) < values.minPageSec) {
    values.endSec = values.minPageSec
  }
  const tl = matchCutTimeline(values, D)
  const seq = matchCutSequence(values, tl.starts.length)
  const visible = new Set<number>()
  for (let f = 0; f < N; f += 1) {
    const idx = matchCutPageAt(tl, f / fps)
    if (idx >= 0) visible.add(idx)
  }
  const kindCount = new Map<string, number>()
  for (const idx of visible) kindCount.set(seq[idx], (kindCount.get(seq[idx]) ?? 0) + 1)
  const kindsText = [...kindCount.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([k, n]) => `${labelOf(article ? MATCH_CUT_MIXES : MATCH_CUT_KINDS, k)}×${n}`)
    .join('、')

  // ③ 放法：插在前面（顺延）还是盖在开头
  const modeArg = str(args.mode)
  if (modeArg && modeArg !== 'insert' && modeArg !== 'overlay') return fail(`mode="${modeArg}" 不认识：insert 插在前面、后面顺延（默认）/ overlay 直接盖在开头几秒上`)
  const nextAfterIntro = intro ? timeline.clips.find((c) => c.id !== intro.id && c.trackId === intro.trackId && c.startFrame === clipEndFrame(intro) && (isPicture(project, c) || c.motion?.id === 'eb6a-story')) : null
  const mode: 'insert' | 'overlay' = firstRun ? (modeArg === 'overlay' ? 'overlay' : 'insert') : intro?.matchIntro?.mode ?? (nextAfterIntro ? 'insert' : 'overlay')
  if (!firstRun && modeArg && modeArg !== mode) notes.push(`mode 改不了：上次是${mode === 'insert' ? '插在前面' : '盖在开头'}。要换的话先 undo_edit 撤掉上一次 make_match_cut_intro 再重做`)
  const F = intro?.startFrame ?? found.F
  const abs = (t: number): number => r2(F / fps + t)
  const lineCount = String(values.lines || '')
    .split('|')
    .filter(Boolean).length
  // 改短了是往前挪，不是「顺延 -0.6 秒」
  const shiftSec = r2((firstRun ? N : N - oldFrames) / fps)
  const shiftText = shiftSec > 0 ? `后面所有内容顺延 ${shiftSec} 秒` : shiftSec < 0 ? `后面所有内容往前挪 ${-shiftSec} 秒` : '时长没变，后面的内容不用挪'
  const plan = {
    关键词: `「${word}」`,
    位置: mode === 'insert' ? `插在 ${abs(0)}s（${found.picture ? `「${nameOf(project, found.picture)}」` : '正片'}前面），${shiftText}` : `盖在 ${abs(0)}–${abs(D)}s 上（口播照常走）`,
    时长: `${r2(D)} 秒：${abs(0)}–${abs(tl.cutEnd)}s 快切 ${visible.size} 页，${abs(tl.cutEnd)}–${abs(D)}s ${labelOf(MATCH_CUT_ENDINGS, tl.ending)}`,
    页面: kindsText, minPageFrames,
    ...(article ? { 文章: { 刊头: values.folio, 标题: String(values.headlines||'').split('|').filter(Boolean).length, 正文: String(values.copy||'').split('|').filter(Boolean).length, 内置短文: /^ai\s*剪辑$/i.test(word) && !values.copy ? 24 : 0 } } : {}),
    样子: `${labelOf(MATCH_CUT_MIXES, String(values.mix))}${values.kinds ? `（只用 ${String(values.kinds).split('|').map((k) => labelOf(MATCH_CUT_KINDS, k)).join('、')}）` : ''} · ${labelOf(MATCH_CUT_MARKS, String(values.mark))} · ${labelOf(MATCH_CUT_LOOKS, String(values.look))} · ${labelOf(MATCH_CUT_RHYTHMS, String(values.rhythm))}`,
    字: {
      带关键词的句子: lineCount ? `${lineCount} 句（你写的）` : article && /^ai\s*剪辑$/i.test(word) ? '使用内置 AI 剪辑摘句' : `没写 lines：用口播里带「${word}」的原话 + 内置句式`,
      口播原话: `${String(values.filler || '').split('|').filter(Boolean).length} 句当页面上的其它字`,
      ...(values.title ? { 结尾小标题: String(values.title) } : {})
    }
  }
  const captureTimes = [abs(0.15), abs(tl.cutEnd * 0.45), abs(Math.max(0, tl.cutEnd - 0.05)), abs(Math.min(D - 0.05, tl.cutEnd + (D - tl.cutEnd) * 0.6))]
  if (dryRun) {
    return json({ ok: true, dryRun: true, message: '只是方案，工程没动：确认后去掉 dryRun 再调一次', ...plan, ...(notes.length ? { 提醒: notes } : {}) })
  }

  // ④ 改时间线
  const before = useEditor.getState().project
  const tlNow = timeline
  let clips = tlNow.clips
  let tracks = tlNow.tracks
  let assets = before.assets
  const params = compactMotionParams(def, values)
  let introId = intro?.id ?? ''
  let ripple: Ripple | null = null
  if (mode === 'insert') {
    const delta = firstRun ? N : N - oldFrames
    const at = firstRun ? F : F + oldFrames
    ripple = rippleClips(before, tlNow, at, delta, new Set(intro ? [intro.id] : []))
    if (ripple.locked.length) return fail(`要顺延的片段在锁着的轨道上（${ripple.locked.join('、')}）：先解锁再做`)
    clips = ripple.clips
  }
  if (firstRun) {
    const path = motionPath(MATCH_CUT_ID)
    let asset = assets.find((a) => a.path === path)
    if (!asset) {
      asset = { id: createId('asset'), path, name: def.name, kind: 'motion', durationSec: def.durationFrames / fps, durationFrames: def.durationFrames, hasAudio: false }
      assets = [...assets, asset]
    }
    let trackId = found.hostTrackId
    if (mode === 'overlay') {
      const lane = overlayLane({ ...tlNow, clips }, found.hostTrackId, F, F + N)
      trackId = lane.trackId
      if (lane.tracks) tracks = lane.tracks
    } else if (clips.some((c) => c.trackId === trackId && c.startFrame < F + N && F < clipEndFrame(c) && !isPassthroughAsset(assetOf(before, c)))) {
      return fail('片头要插的位置被别的片段占着（跨过插入点的片段没跟着挪）：先把它挪开再做')
    }
    const clip: Clip = {
      id: createId('clip'),
      assetId: asset.id,
      trackId,
      startFrame: F,
      inFrame: 0,
      outFrame: N,
      volume: 1,
      opacity: 1,
      hasVideo: true,
      hasAudio: false,
      motion: { id: MATCH_CUT_ID, durationFrames: N, params }
    }
    clips = [...clips, clip]
    introId = clip.id
  } else if (intro) {
    clips = clips.map((c) => (c.id === intro.id ? { ...c, outFrame: c.inFrame + N, motion: { id: MATCH_CUT_ID, durationFrames: N, params: { ...params } } } : c))
    if (N > oldFrames) {
      const busy = clips.some((c) => c.id !== intro.id && c.trackId === intro.trackId && c.startFrame < F + N && F < clipEndFrame(c))
      if (busy) return fail('片头所在的轨道后面紧跟着别的片段，加长会压上去：先挪开它，或者 durationSec 别加这么多')
    }
  }
  if (ripple && (firstRun ? false : N < oldFrames)) {
    const clash = laneClash(before, clips, ripple.moved)
    if (clash) return fail(`改短片头会让 ${clash} 撞在一起：先挪开，或者 undo_edit 撤掉上一次 make_match_cut_intro 再重做`)
  }
  const membership: NonNullable<Clip['matchIntro']> = {
    id:introId, role:'picture', memberId:introId, mode,
    hostId:found.picture?.id ?? intro?.matchIntro?.hostId,
    trackId:clips.find(c => c.id === introId)!.trackId
  }
  clips = clips.map(c => c.id === introId ? {...c, matchIntro:membership, sound:undefined} : c)
  const anchor = clips.find(c => c.id === introId)!
  let next = { ...mapTimeline(before, timeline.id, () => syncTimelineTracks({
    ...tlNow, tracks, clips,
    filmEdits: ripple ? shiftFilmEdits(tlNow, firstRun ? F : F + oldFrames, firstRun ? N : N - oldFrames, ripple.moved) : tlNow.filmEdits
  })), assets }
  let soundNote = '关（sfx:false）'
  let audioClipId: string | undefined
  if (args.sfx !== false && (firstRun || args.sfx === true || previous?.sound || intro?.sound)) {
    const gain = num(args.sfxGain) ?? -4
    const sp = soundPlan(values, D, fps, Math.min(6, Math.max(-30, gain)))
    const rendered = await renderIntroSound(sp.cues, D)
    if (rendered.sound) {
      const audio = layIntroSound(next, timeline.id, anchor, rendered.sound, previous?.sound)
      next = audio.project
      audioClipId = audio.id
      soundNote = `独立音轨（可单独移动或调整音量）：${sp.cuts} 刀切换声 + ${tl.cutEnd >= 1.4 ? '上升铺垫 + ' : ''}结尾重音（${rendered.report ?? ''}）`
    } else {
      if (previous?.sound) return fail('未能更新片头音效，已保留原片头和声音。' + (rendered.message ?? ''))
      soundNote = `没配上：${rendered.message ?? '未知原因'}`
    }
  }
  if (previous) next = rebuildMatchEdit(next, previous)
  // Planning and sound rendering can run while another timeline is edited.
  // Publish the owned timeline in one operation, preserving unrelated work.
  const live = useEditor.getState().project
  if (live.fps !== before.fps || live.width !== before.width || live.height !== before.height ||
      live.timelines.find(t => t.id === timeline.id) !== before.timelines.find(t => t.id === timeline.id)) {
    return fail('制作期间目标时间线已变化，未覆盖当前内容。请根据最新时间线重试')
  }
  const known = new Set(before.assets.map(a => a.id))
  const additions = next.assets.filter(a => !known.has(a.id))
  const updated = getTimeline(next,timeline.id)
  useEditor.setState({project:mapTimeline({ ...live, assets:[...live.assets,...additions] },timeline.id,() => updated)})
  const finalProject = useEditor.getState().project
  useEditor.getState().selectClip(introId)
  const finalTl = getTimeline(finalProject, timeline.id)
  const placed = finalTl.clips.find((c) => c.id === introId)
  const laneName = placed ? finalTl.tracks.find((t) => t.id === placed.trackId)?.name : undefined
  previewLog.info('agent', '同词快切片头落地', { introId, word, frames: N, mode, pages: visible.size, firstRun })
  return json({
    ok: true,
    message: firstRun
      ? `同词快切片头做好了：「${word}」叠在画面正中，${visible.size} 页越切越快，${r2(tl.cutEnd)} 秒后${labelOf(MATCH_CUT_ENDINGS, tl.ending)}`
      : '已更新原片头的各页与独立对象',
    clipId: introId, audioClipId,
    ...(previous ? { timelineElements:[{ clipId:introId,elements:updated.clips.filter(c => introOwner(c)?.id === introId).map(c => c.id) }] } : {}),
    ...(laneName ? { 轨道: laneName } : {}),
    ...plan,
    ...(ripple && ripple.untouched.length ? { 没跟着挪: `${[...new Set(ripple.untouched)].slice(0, 6).join('、')}（跨过插入点，比如更早开始的配乐，没动）` } : {}),
    音效: soundNote,
    抓帧: { timesSec: captureTimes, 看什么: article ? '文章标题和正文是否变化，关键词位置、标记、字形是否稳定，最后一拍能否看清副标题' : '每一页里的关键词是不是叠在同一个位置、字读不读得清、页面像不像真的书 / 网页 / 聊天；结尾那个词和小标题' },
    ...(notes.length ? { 提醒: notes } : {})
  })
}

/** agentTools 分派进来：不是这组工具返回 null */
export async function runMatchCutTool(name: string, args: Raw): Promise<AgentToolResult | null> {
  if (name !== 'make_match_cut_intro') return null
  try {
    return await makeMatchCutIntro(args)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    previewLog.warn('agent', '同词快切片头失败', { message })
    return fail(`同词快切片头没做成：${message}`)
  }
}
