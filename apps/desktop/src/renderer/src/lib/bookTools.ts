/**
 * 书本开场（make_book_intro）：一本合着的书（封面烫着视频标题）翻开、镜头拉远，（可选）再翻几页，
 * 推近到目标页 —— 正片画面当纹理嵌在这一页的插图框里播，推近到位前 lead 秒开播。
 *
 * 画面是预览引擎的视频效果 fx-book-open（packages/preview-engine/src/fxBook.ts + book/）：WebGL2 真材质立体书，
 * 拿不到 WebGL2 就 Canvas2D 平面兜底，预览和导出走同一条管线。这个工具管时间线上的那一半：
 *
 * 1. 开头垫一张首帧定格（正片第一帧，用浏览器解码 = 和预览 / 导出同一套颜色，开播那一下不跳色），
 *    正片和它后面的所有内容（字幕、配音、B-roll、音效、效果条）一起顺延定格那么长 ——
 *    书翻开、推近的这几秒画面停在第一帧，口播一句没漏，推近快到位时正片正好开始播；
 * 2. 效果条从定格起点一直盖过正片（stay / close 默认盖到这一段起连续的整段正片；fill 只盖开场 + 停留 + 推满）；
 *    原来贴着正片开头、作用在它身上的调色 / 填满这类效果条往前拉长盖住定格（不然开播那一下画面会跳）；
 * 3. 翻页 / 落桌 / 合书的音效合成一段挂在效果条上（clip.sound：跟着效果条走，删掉效果条声音也没了）；
 * 4. 字：模型读过口播写的优先；没给的从口播原话里取（返回里标出来，建议重写）。
 *
 * 再调一次（同一个 clipId，或者效果条 / 定格的 id）= 修改：只传要改的，定格长度按新节奏重算、后面的内容跟着挪，不会叠第二层。
 */
import {
  clipConflictsLane,
  clipDurationFrames,
  clipEndFrame,
  createId,
  getTimeline,
  isPassthroughAsset,
  mapTimeline,
  syncTimelineTracks,
  type Asset,
  type Clip,
  type Project,
  type Timeline
} from '@kb/project-schema'
import {
  BOOK_DESKS,
  BOOK_EFFECT_ID,
  BOOK_FOILS,
  BOOK_MATERIALS,
  BOOK_OUTROS,
  BOOK_PACES,
  BOOK_PAPERS,
  bookTimeline,
  compactEffectParams,
  effectAssetById,
  fontOptions,
  mergeEffectParams,
  prewarmBook,
  previewLog,
  type BookTimeline,
  type MotionValues
} from '@kb/preview-engine'
import type { MgSoundCue } from '../../../shared/mgScene'
import { useEditor } from '../store'
import { shiftFilmEdits } from './craft/insert'
import type { AgentToolResult } from './agentTools'
import { projectDirFromFile } from './aiMatting'
import { renderSceneSound } from './mgSound'
import { hashString } from './sfx/rng'

type Raw = Record<string, unknown>
type ClipSound = NonNullable<Clip['sound']>

export const BOOK_TOOL_NAMES: ReadonlySet<string> = new Set(['make_book_intro'])

/** 定格素材的名字前缀：再调一次工具时靠它认出「上次垫的那张定格」 */
const STILL_PREFIX = '书本开场定格'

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
  return raw.map((s) => s.trim()).filter(Boolean)
}

/** id / 中文名 / 别名 → 选项 id；认不出 = null */
function pickId(raw: string, options: ReadonlyArray<readonly [string, string]>, aliases: Record<string, string> = {}): string | null {
  const text = raw.trim()
  if (!text) return null
  const low = text.toLowerCase()
  for (const [id, label] of options) if (id.toLowerCase() === low || label === text) return id
  // 长别名先比（「牛皮纸」不能被「皮」抢走）
  for (const [alias, id] of Object.entries(aliases).sort((a, b) => b[0].length - a[0].length)) if (low.includes(alias.toLowerCase())) return id
  for (const [id, label] of options) if (label.includes(text) || text.includes(label)) return id
  return null
}

const MATERIAL_OPTIONS = BOOK_MATERIALS.map((m) => [m.id, m.label] as const)
const MATERIAL_ALIASES: Record<string, string> = {
  牛皮纸: 'kraft',
  大理石: 'marble',
  水拓: 'marble',
  酒红: 'leather-red',
  红皮: 'leather-red',
  黑皮: 'leather-black',
  棕皮: 'leather-brown',
  皮革: 'leather-brown',
  真皮: 'leather-brown',
  藏青: 'cloth-navy',
  深蓝: 'cloth-navy',
  墨绿: 'cloth-green',
  绿色: 'cloth-green',
  布面: 'cloth-navy',
  亚麻: 'linen',
  麻布: 'linen',
  复古: 'vintage',
  旧书: 'vintage',
  古籍: 'vintage',
  精装: 'hardcover',
  白封: 'hardcover',
  leather: 'leather-brown',
  cloth: 'cloth-navy',
  皮: 'leather-brown',
  布: 'cloth-navy'
}
const FOIL_ALIASES: Record<string, string> = { 金: 'gold', 银: 'silver', 压印: 'emboss', 凹印: 'emboss', 白字: 'ink-light', 黑字: 'ink-dark', 印刷: 'ink-dark' }
const PAPER_OPTIONS = BOOK_PAPERS.map((p) => [p[0], p[1]] as const)
const PAPER_ALIASES: Record<string, string> = { 旧: 'aged', 黄: 'aged', 米: 'cream', 白: 'white' }
const DESK_OPTIONS = BOOK_DESKS.map((d) => [d[0], d[1]] as const)
const DESK_ALIASES: Record<string, string> = {
  胡桃: 'walnut',
  深木: 'walnut',
  橡木: 'oak',
  原木: 'oak',
  桌布: 'linen',
  大理石: 'marble',
  石: 'marble',
  深色: 'dark',
  黑: 'dark',
  木: 'oak',
  布: 'linen'
}
const PACE_OPTIONS = [
  ['quick', '快'],
  ['normal', '标准'],
  ['slow', '慢']
] as const
const PACE_ALIASES: Record<string, string> = { 快: 'quick', 紧凑: 'quick', 慢: 'slow', 舒缓: 'slow', 正常: 'normal', 默认: 'normal', 标准: 'normal' }
const OUTRO_ALIASES: Record<string, string> = { 推满: 'fill', 全屏: 'fill', 铺满: 'fill', 回到: 'fill', 合上: 'close', 合书: 'close', 一直: 'stay', 停在: 'stay', 书里: 'stay' }
const FONT_ALIASES: Record<string, string> = { 宋: 'serif', 衬线: 'serif', 黑体: 'sans', 无衬线: 'sans', 楷: 'kai', 手写: 'kai', 圆: 'round', 等宽: 'mono' }

/** 每种封面料配哪种字工艺 / 桌面（都在目测台上对过，字和书都看得清） */
const LOOK_OF: Record<string, { foil: string; desk: string; paper?: string }> = {
  'leather-brown': { foil: 'gold', desk: 'oak' },
  'leather-black': { foil: 'gold', desk: 'walnut' },
  'leather-red': { foil: 'gold', desk: 'marble' },
  'cloth-navy': { foil: 'silver', desk: 'walnut' },
  'cloth-green': { foil: 'gold', desk: 'oak' },
  linen: { foil: 'ink-dark', desk: 'walnut' },
  kraft: { foil: 'ink-dark', desk: 'dark' },
  marble: { foil: 'gold', desk: 'dark' },
  vintage: { foil: 'gold', desk: 'oak', paper: 'aged' },
  hardcover: { foil: 'ink-dark', desk: 'walnut' }
}

const labelOf = (options: ReadonlyArray<readonly [string, string]>, id: string): string => options.find((o) => o[0] === id)?.[1] ?? id

// ── 时间线上找东西 ──────────────────────────────────────────────────

const assetOf = (project: Project, clip: Clip): Asset | undefined => project.assets.find((a) => a.id === clip.assetId)
const nameOf = (project: Project, clip: Clip): string => assetOf(project, clip)?.name ?? clip.id

/** 一段画面（视频 / 图片，不是效果、动效、贴纸、字幕、纯音频） */
function isPicture(project: Project, clip: Clip): boolean {
  const asset = assetOf(project, clip)
  return Boolean(asset && clip.hasVideo && !isPassthroughAsset(asset) && (asset.kind === 'video' || asset.kind === 'image'))
}

function isStill(project: Project, clip: Clip): boolean {
  const asset = assetOf(project, clip)
  return asset?.kind === 'image' && asset.name.startsWith(STILL_PREFIX)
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
    if (!track || track.kind === 'audio' || track.kind === 'subtitle' || clip.hidden) continue
    if (!isPicture(project, clip) || isStill(project, clip)) continue
    if (!best || clip.startFrame < best.startFrame || (clip.startFrame === best.startFrame && (idx.get(clip.trackId) ?? 0) > (idx.get(best.trackId) ?? 0))) best = clip
  }
  return best
}

type Intro = { bar: Clip; still: Clip | null }

/** 这段正片上已经做过的书本开场（效果条 + 前面那张定格） */
function introOf(project: Project, timeline: Timeline, video: Clip): Intro | null {
  const idx = trackIndex(timeline)
  const still =
    timeline.clips.find((c) => c.trackId === video.trackId && clipEndFrame(c) === video.startFrame && isStill(project, c)) ?? null
  const start = still ? still.startFrame : video.startFrame
  const hostIdx = idx.get(video.trackId) ?? 0
  const bar = timeline.clips.find((c) => c.effect?.id === BOOK_EFFECT_ID && c.startFrame === start && (idx.get(c.trackId) ?? 0) <= hostIdx)
  return bar ? { bar, still } : null
}

/** 书本效果条压着的那段画面（从效果条起点开始、在它下面最近的一条轨上） */
function pictureUnder(project: Project, timeline: Timeline, bar: Clip): Clip | null {
  const idx = trackIndex(timeline)
  const barIdx = idx.get(bar.trackId) ?? 0
  const hits = timeline.clips
    .filter((c) => c.startFrame === bar.startFrame && isPicture(project, c) && (idx.get(c.trackId) ?? 0) >= barIdx)
    .sort((a, b) => (idx.get(a.trackId) ?? 0) - (idx.get(b.trackId) ?? 0))
  return hits[0] ?? null
}

type Target = { timeline: Timeline; video: Clip; asset: Asset; intro: Intro | null }

function resolveTarget(args: Raw): Target | { error: string } {
  const state = useEditor.getState()
  const project = state.project
  const id = str(args.clipId)
  let hit = id ? findClip(project, id) : null
  if (id && !hit) return { error: `找不到片段 ${id}（read_timeline 看一下现在的片段 id）` }
  if (!hit && state.selectedClipId) {
    const sel = findClip(project, state.selectedClipId)
    // 选中的是画面 / 书本效果条 / 定格就用它；选中字幕、音频这些不算
    if (sel && (isPicture(project, sel.clip) || sel.clip.effect?.id === BOOK_EFFECT_ID)) hit = sel
  }
  if (!hit) {
    const timeline = getTimeline(project)
    const first = earliestPicture(project, timeline)
    if (!first) return { error: '时间线上还没有画面：先把正片放上时间线' }
    hit = { timeline, clip: first }
  }
  const { timeline } = hit
  let clip = hit.clip
  if (clip.effect?.id === BOOK_EFFECT_ID) {
    const under = pictureUnder(project, timeline, clip)
    if (!under) return { error: '这条书本效果条下面没有画面' }
    clip = under
  }
  if (isStill(project, clip)) {
    const still = clip
    const next = timeline.clips.find((c) => c.trackId === still.trackId && c.startFrame === clipEndFrame(still) && isPicture(project, c) && !isStill(project, c))
    if (!next) return { error: '这张书本开场定格后面没有接着正片' }
    clip = next
  }
  const asset = assetOf(project, clip)
  if (!asset || !isPicture(project, clip)) return { error: '这个片段不是画面（视频 / 图片）：书本开场要做在正片上' }
  return { timeline, video: clip, asset, intro: introOf(project, timeline, clip) }
}

/** 从这段正片起、同一条轨上首尾相接的整段画面（粗剪后的口播是一串小段） */
function runFrom(project: Project, timeline: Timeline, video: Clip): Clip[] {
  const lane = timeline.clips.filter((c) => c.trackId === video.trackId && isPicture(project, c)).sort((a, b) => a.startFrame - b.startFrame)
  const out: Clip[] = []
  let end = 0
  for (const clip of lane) {
    if (!out.length) {
      if (clip.id === video.id) {
        out.push(clip)
        end = clipEndFrame(clip)
      }
      continue
    }
    if (clip.startFrame > end + 1) break
    if (clip.startFrame < end - 1) continue
    out.push(clip)
    end = clipEndFrame(clip)
  }
  return out
}

// ── 顺延（涟漪插入）────────────────────────────────────────────────

const hasKeyframes = (clip: Clip): boolean =>
  Boolean(clip.paramTracks && Object.values(clip.paramTracks).some((track) => Array.isArray(track) && track.length > 0))

function stretch(clip: Clip, delta: number): Clip {
  const len = Math.max(1, clipDurationFrames(clip) + delta)
  return { ...clip, outFrame: clip.inFrame + len, ...(clip.effect ? { effect: { ...clip.effect, durationFrames: len } } : {}) }
}

type Ripple = { clips: Clip[]; moved: Set<string>; extended: string[]; untouched: string[]; locked: string[] }

/**
 * 在 at 帧插入 / 抽掉 delta 帧：at 及以后开始的全部往后挪（所有轨：字幕、配音、B-roll、音效一起走）。
 * 作用在正片上的效果条（宿主轨或它上面、中间没有隔着别的画面、没有关键帧）：正好从 at 开始的、跨过 at 的都拉长 delta ——
 * 它们原来盖着正片开头，现在也要盖住定格（调色 / 填满没盖到定格的话，开播那一下画面会跳）。
 * 其它跨过 at 的片段（比如从更早就开始的配乐）不动，记下来告诉模型。
 */
function rippleClips(project: Project, timeline: Timeline, at: number, delta: number, hostTrackId: string, skip: ReadonlySet<string>): Ripple {
  const idx = trackIndex(timeline)
  const hostIdx = idx.get(hostTrackId) ?? 0
  const moved = new Set<string>()
  const extended: string[] = []
  const untouched: string[] = []
  const locked = new Set<string>()
  const lockedTrack = (clip: Clip): boolean => Boolean(timeline.tracks.find((t) => t.id === clip.trackId)?.locked)
  /** 效果条在 frame 这一刻作用的是不是宿主轨上的画面（它和宿主轨之间没有别的画面挡着） */
  const actsOnHost = (fx: Clip, frame: number): boolean => {
    const fxIdx = idx.get(fx.trackId) ?? Number.POSITIVE_INFINITY
    if (fxIdx > hostIdx) return false
    return !timeline.clips.some((c) => {
      const i = idx.get(c.trackId) ?? 0
      return i > fxIdx && i < hostIdx && c.startFrame <= frame && clipEndFrame(c) > frame && isPicture(project, c)
    })
  }
  const clips = timeline.clips.map((clip) => {
    if (delta === 0 || skip.has(clip.id)) return clip
    const asset = assetOf(project, clip)
    const passthrough = isPassthroughAsset(asset) || (!asset && Boolean(clip.effect || clip.motion || clip.sticker))
    const end = clipEndFrame(clip)
    const hostFx = passthrough && Boolean(clip.effect) && !hasKeyframes(clip)
    if (clip.startFrame >= at) {
      if (lockedTrack(clip)) locked.add(timeline.tracks.find((t) => t.id === clip.trackId)?.name ?? clip.trackId)
      if (hostFx && delta > 0 && clip.startFrame === at && actsOnHost(clip, at)) {
        extended.push(nameOf(project, clip))
        moved.add(clip.id)
        return stretch(clip, delta)
      }
      moved.add(clip.id)
      return { ...clip, startFrame: Math.max(0, clip.startFrame + delta) }
    }
    if (end > at) {
      if (hostFx && actsOnHost(clip, at)) {
        if (lockedTrack(clip)) locked.add(timeline.tracks.find((t) => t.id === clip.trackId)?.name ?? clip.trackId)
        extended.push(nameOf(project, clip))
        moved.add(clip.id)
        return stretch(clip, delta)
      }
      untouched.push(nameOf(project, clip))
    }
    return clip
  })
  return { clips, moved, extended, untouched, locked: [...locked] }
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
          if (clipConflictsLane(a, assetOf(project, a), lane) && clipConflictsLane(b, assetOf(project, b), lane)) {
            return `「${nameOf(project, a)}」和「${nameOf(project, b)}」`
          }
        }
      }
    }
  }
  return null
}

// ── 首帧定格 ────────────────────────────────────────────────────────

type Grab = { base64: string; width: number; height: number; ext: '.png' | '.jpg' }

/**
 * 用浏览器解这一帧（和预览 / 导出同一个解码器、同一套颜色转换：开播时定格换成视频，颜色一点不跳）。
 * 带透明通道的格式存 PNG，其它存高质量 JPEG（1080p 一张 1MB 上下，PNG 要三四倍）。
 */
async function grabViaVideo(path: string, sec: number, alpha: boolean): Promise<Grab | null> {
  const video = document.createElement('video')
  video.muted = true
  video.preload = 'auto'
  video.playsInline = true
  video.crossOrigin = 'anonymous'
  try {
    const ready = new Promise<boolean>((resolve) => {
      const timer = window.setTimeout(() => resolve(false), 15000)
      video.addEventListener('loadeddata', () => (window.clearTimeout(timer), resolve(true)), { once: true })
      video.addEventListener('error', () => (window.clearTimeout(timer), resolve(false)), { once: true })
    })
    video.src = window.desktop.toMediaUrl(path)
    if (!(await ready)) return null
    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : sec + 1
    const target = Math.min(Math.max(0, sec), Math.max(0, duration - 0.05))
    if (Math.abs(video.currentTime - target) > 1e-4) {
      await new Promise<void>((resolve) => {
        const timer = window.setTimeout(resolve, 10000)
        video.addEventListener('seeked', () => (window.clearTimeout(timer), resolve()), { once: true })
        video.currentTime = target
      })
    }
    for (let i = 0; i < 40 && video.readyState < 2; i += 1) await new Promise((r) => window.setTimeout(r, 25))
    const w = video.videoWidth
    const h = video.videoHeight
    if (w <= 0 || h <= 0 || video.readyState < 2) return null
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(video, 0, 0, w, h)
    const url = alpha ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.95)
    return { base64: url.slice(url.indexOf(',') + 1), width: w, height: h, ext: alpha ? '.png' : '.jpg' }
  } catch (error) {
    previewLog.warn('agent', '书本开场：浏览器取首帧失败', { path, error: error instanceof Error ? error.message : String(error) })
    return null
  } finally {
    video.removeAttribute('src')
    video.load()
  }
}

/** ffmpeg 取帧兜底（浏览器解不了的编码；720 宽的 JPEG） */
async function grabViaFfmpeg(asset: Asset, sec: number): Promise<Grab | null> {
  const res = await window.desktop.extractFrames({ assetId: asset.id, filePath: asset.path, timestampsSec: [sec] }).catch(() => null)
  const first = res?.ok ? res.frames[0] : undefined
  if (!first?.base64) return null
  const img = new Image()
  img.src = `data:${first.mime || 'image/jpeg'};base64,${first.base64}`
  try {
    await img.decode()
  } catch {
    return null
  }
  return { base64: first.base64, width: img.naturalWidth, height: img.naturalHeight, ext: '.jpg' }
}

async function grabFirstFrame(asset: Asset, sec: number): Promise<{ grab: Grab; how: string } | null> {
  const alpha = /\.(webm|mov)$/i.test(asset.path)
  const direct = await grabViaVideo(asset.path, sec, alpha)
  if (direct) return { grab: direct, how: '原片' }
  const ff = await grabViaFfmpeg(asset, sec)
  if (ff) return { grab: ff, how: 'ffmpeg 取帧（这个编码浏览器解不了，720 宽）' }
  if (asset.proxyPath) {
    const proxy = await grabViaVideo(asset.proxyPath, sec, alpha)
    if (proxy) return { grab: proxy, how: '代理文件' }
  }
  return null
}

// ── 音效（挂在效果条上）────────────────────────────────────────────

/** 合书的声音离效果条起点太远就不合成进同一段（一段几分钟的空 wav 不值得），单独提醒 */
const MAX_SOUND_SEC = 40

function bookSoundCues(tl: BookTimeline, gainDb: number): { cues: MgSoundCue[]; skipped: string | null } {
  const cues: MgSoundCue[] = []
  const open = tl.openEnd - tl.coverEnd
  // 硬封面翻开：翻页声压低几个半音（变速式：更低、更长 = 厚纸板），封面落到桌上一声轻的闷响
  cues.push({ id: 'page', at: r2(tl.coverEnd + open * 0.1), gain: gainDb - 1, pitch: -5, align: 'start', timed: true })
  cues.push({ id: 'thud', at: r2(Math.max(0, tl.openEnd - 0.03)), gain: gainDb - 14, pitch: -3, align: 'peak', timed: true })
  tl.flips.forEach((f, k) =>
    cues.push({ id: 'page', at: r2(f.start + (f.end - f.start) * 0.1), gain: gainDb - 3, pitch: k % 2 ? 1 : 0, variation: 0.35, seed: 11 + k, align: 'start', timed: true })
  )
  let skipped: string | null = null
  if (tl.outro === 'close' && Number.isFinite(tl.outroStart)) {
    const span = tl.end - tl.outroStart
    const closing = tl.outroStart + span * 0.45
    if (tl.end > MAX_SOUND_SEC) {
      skipped = `合书的声音没自动配（离开场 ${r2(tl.end)} 秒，太远了）：要的话 add_sfx sfxId:"page" 放在合书那一刻`
    } else {
      cues.push({ id: 'page', at: r2(closing + span * 0.55 * 0.15), gain: gainDb - 2, pitch: -5, align: 'start', timed: true })
      cues.push({ id: 'thud', at: r2(Math.max(0, tl.end - 0.08)), gain: gainDb - 9, pitch: -3, align: 'peak', timed: true })
    }
  }
  return { cues, skipped }
}

async function renderBookSound(cues: MgSoundCue[], barSec: number): Promise<{ sound: ClipSound | null; message?: string; heard?: string[] }> {
  if (!cues.length) return { sound: null, message: '没有音效点' }
  const last = Math.max(...cues.map((c) => c.at))
  const durationSec = r2(Math.min(barSec, last + 1.6))
  try {
    const { wav, report } = await renderSceneSound({ cues, music: null }, durationSec)
    if (!wav) return { sound: null, message: report.问题?.join('；') || '没有能响的音效' }
    const key = `book-intro-${hashString(JSON.stringify({ cues, durationSec })).toString(36)}`
    const written = await window.desktop.writeGeneratedAudio(key, wav, 'sfxRender')
    if (!written.ok || !written.path) return { sound: null, message: `声音落盘失败：${written.message}` }
    return { sound: { path: written.path, durationSec, key }, heard: report.音效点.map((p) => `${p.秒}s ${p.音效}`) }
  } catch (error) {
    return { sound: null, message: `音效合成出错：${error instanceof Error ? error.message : String(error)}` }
  }
}

// ── 字：没给的从口播里取 ────────────────────────────────────────────

/** 这一段正片讲了什么：转写的句子（优先）或字幕，按时间顺序 */
function contentLines(project: Project, timeline: Timeline, run: Clip[]): string[] {
  if (!run.length) return []
  const fps = Math.max(1, project.fps)
  const out: string[] = []
  for (const clip of run) {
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
    const from = run[0].startFrame
    const to = clipEndFrame(run[run.length - 1])
    lines = timeline.clips
      .filter((c) => c.startFrame < to && clipEndFrame(c) > from && assetOf(project, c)?.kind === 'subtitle')
      .sort((a, b) => a.startFrame - b.startFrame)
      .map((c) => assetOf(project, c)?.name ?? '')
  }
  const clean: string[] = []
  for (const line of lines) {
    const t = line.replace(/\s+/g, ' ').trim()
    if (chars(t).length < 2 || clean[clean.length - 1] === t) continue
    clean.push(t)
  }
  return clean.slice(0, 120)
}

const GREETING = /^(大家好|哈喽|hello|hi\b|嗨|欢迎|我是|今天(我们|给大家|来|想|要)?|这期|本期|那么|好的|好了|ok\b|嗯|呃|然后)/i

/** 一句口播 → 一个短语（按逗号切小句、取第一个够长的、去掉句末语气词） */
function phrase(line: string, max: number): string {
  const parts = line
    .split(/[，,、：:]/)
    .map((p) => p.trim())
    .filter(Boolean)
  let pick = parts.find((p) => chars(p).length >= 4) ?? parts[0] ?? line.trim()
  pick = pick.replace(/(了|吗|呢|吧|啊|呀|哦|嘛|的话)+$/, '')
  return cut(pick, max)
}

const CN_DIGIT: Record<string, number> = { 零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 }

/** 「第十二节」→ 12（认不出 = 1） */
function lessonNumber(title: string): number {
  const m = /第([一二两三四五六七八九十百零〇\d]+)[节章课讲期集篇回]/.exec(title)
  if (!m) return 1
  const raw = m[1]
  if (/^\d+$/.test(raw)) return Number(raw)
  if (raw === '十') return 10
  const ten = raw.indexOf('十')
  if (ten >= 0) return (ten === 0 ? 1 : CN_DIGIT[raw[0]] ?? 1) * 10 + (CN_DIGIT[raw[ten + 1]] ?? 0)
  return CN_DIGIT[raw[0]] ?? 1
}

type TextPlan = { values: Record<string, string>; auto: string[]; given: string[] }

/**
 * 封面 / 书页上的字。模型给了的照用；没给的（第一次做时）从口播里取：
 * 章节名 = 「第 X 节 · 」+ 第一句正经话的短语；图注 = 「图 X-1　」+ 下一句；左页导读 = 均匀挑几句的短语。
 */
function planText(args: Raw, base: MotionValues, firstRun: boolean, lines: string[], fallbackTitle: string, flips: number): TextPlan {
  const values: Record<string, string> = {}
  const auto: string[] = []
  const given: string[] = []
  const take = (key: string, max: number): boolean => {
    if (!(key in args) || args[key] === undefined || args[key] === null) return false
    // 副标题 / 署名 / 图注传空字符串 = 不要这一行；封面标题不能空
    if (key === 'title' && !str(args[key])) return false
    values[key] = cut(str(args[key]), max)
    given.push(key)
    return true
  }
  const takeList = (key: string, n: number, max: number): boolean => {
    const list = listOf(args[key])
    if (list === undefined) return false
    values[key] = list.slice(0, n).map((s) => cut(s, max)).join('|')
    given.push(key)
    return true
  }
  take('title', 24)
  take('subtitle', 30)
  take('author', 20)
  take('chapter', 24)
  take('caption', 40)
  take('leftTitle', 10)
  takeList('leftText', 6, 24)
  takeList('toc', 9, 24)
  if (!firstRun) return { values, auto, given }
  const pool = lines.filter((l) => !GREETING.test(l) && chars(l).length >= 4)
  const usable = pool.length ? pool : lines
  if (!('title' in values)) {
    values.title = cut(fallbackTitle || (usable[0] ? phrase(usable[0], 12) : '') || String(base.title || '我的视频'), 24)
    auto.push('title')
  }
  const title = values.title
  const lesson = /第[一二两三四五六七八九十百零〇\d]+[节章课讲期集篇回]/.exec(title)?.[0] ?? ''
  if (!('chapter' in values) && (usable.length || lesson)) {
    const topic = usable[0] ? phrase(usable[0], 11) : ''
    values.chapter = lesson && topic ? `${lesson} · ${topic}` : lesson || topic
    auto.push('chapter')
  }
  if (!('caption' in values) && usable.length) {
    const line = usable[1] ?? usable[0]
    values.caption = `图 ${lessonNumber(title)}-1　${phrase(line, 18)}`
    auto.push('caption')
  }
  if (flips > 0 && !('leftText' in values) && usable.length > 2) {
    const rest = usable.slice(2)
    const n = Math.min(4, rest.length)
    const picks = Array.from({ length: n }, (_, i) => rest[Math.floor((i * rest.length) / n)])
    values.leftText = [...new Set(picks.map((l) => phrase(l, 14)))].join('|')
    auto.push('leftText')
  }
  return { values, auto, given }
}

// ── 主流程 ──────────────────────────────────────────────────────────

const TIMING_KEYS = ['coverSec', 'openSec', 'flipSec', 'pushSec', 'lead', 'outroSec'] as const
const LOOK_NUM_KEYS = ['zoom', 'tilt', 'coverFill', 'clarity', 'sway'] as const

async function makeBookIntro(args: Raw): Promise<AgentToolResult> {
  const def = effectAssetById(BOOK_EFFECT_ID)
  if (!def) return fail('预览引擎里没有书本开场效果（fx-book-open）：程序版本不对，重装一下')
  const found = resolveTarget(args)
  if ('error' in found) return fail(found.error)
  const { video, asset, intro } = found
  const state = useEditor.getState()
  const project = state.project
  const timeline = getTimeline(project, found.timeline.id)
  const fps = Math.max(1, project.fps)
  const host = timeline.tracks.find((t) => t.id === video.trackId)
  if (!host || host.kind === 'audio' || host.kind === 'subtitle') return fail('这段画面不在画面轨上')
  if (host.locked) return fail(`轨道「${host.name}」锁着：先解锁再做书本开场`)
  const firstRun = !intro
  const dryRun = args.dryRun === true

  // ① 参数：第一次 = 默认 + 节奏 + 这次给的；修改 = 上次的 + 这次给的
  const values: MotionValues = mergeEffectParams(def, intro ? intro.bar.effect?.params : undefined)
  const notes: string[] = []
  const paceRaw = str(args.pace)
  const pace = paceRaw ? pickId(paceRaw, PACE_OPTIONS, PACE_ALIASES) : null
  if (paceRaw && !pace) return fail(`pace="${paceRaw}" 不认识：quick 快 / normal 标准 / slow 慢`)
  if (pace) Object.assign(values, BOOK_PACES[pace as keyof typeof BOOK_PACES])
  const clampKey = (key: string, v: number): number => {
    const spec = def.params.find((p) => p.key === key)
    const lo = spec?.min ?? Number.NEGATIVE_INFINITY
    const hi = spec?.max ?? Number.POSITIVE_INFINITY
    const out = Math.min(hi, Math.max(lo, v))
    if (out !== v) notes.push(`${key}=${v} 超出范围，按 ${out}`)
    return out
  }
  for (const key of [...TIMING_KEYS, ...LOOK_NUM_KEYS]) {
    const v = num(args[key])
    if (v !== undefined) values[key] = clampKey(key, v)
  }
  const flipsArg = num(args.flips)
  if (flipsArg !== undefined) values.flips = Math.round(clampKey('flips', flipsArg))
  const flips = Math.round(Number(values.flips) || 0)

  const materialRaw = str(args.material)
  if (materialRaw) {
    const id = pickId(materialRaw, MATERIAL_OPTIONS, MATERIAL_ALIASES)
    if (!id) return fail(`material="${materialRaw}" 不认识：${BOOK_MATERIALS.map((m) => `${m.id} ${m.label}`).join(' / ')}`)
    const changed = id !== values.material || firstRun
    values.material = id
    // 换了封面料：字工艺跟着换成配这种料的（浅色料上烫金看不清）；第一次做时桌面 / 纸也按料配
    if (changed && !str(args.foil)) values.foil = LOOK_OF[id]?.foil ?? 'gold'
    if (firstRun && !str(args.desk)) values.desk = LOOK_OF[id]?.desk ?? 'oak'
    if (firstRun && !str(args.paper) && LOOK_OF[id]?.paper) values.paper = LOOK_OF[id]?.paper ?? 'cream'
  }
  const pickInto = (key: string, options: ReadonlyArray<readonly [string, string]>, aliases: Record<string, string>, hint: string): string | null => {
    const raw = str(args[key])
    if (!raw) return null
    const id = pickId(raw, options, aliases)
    if (!id) return `${key}="${raw}" 不认识：${hint}`
    values[key] = id
    return null
  }
  const lookErr =
    pickInto('foil', BOOK_FOILS, FOIL_ALIASES, BOOK_FOILS.map((f) => `${f[0]} ${f[1]}`).join(' / ')) ??
    pickInto('paper', PAPER_OPTIONS, PAPER_ALIASES, PAPER_OPTIONS.map((p) => `${p[0]} ${p[1]}`).join(' / ')) ??
    pickInto('desk', DESK_OPTIONS, DESK_ALIASES, DESK_OPTIONS.map((d) => `${d[0]} ${d[1]}`).join(' / ')) ??
    pickInto(
      'font',
      fontOptions().map((o) => [o.value, o.label] as const),
      FONT_ALIASES,
      fontOptions()
        .map((o) => `${o.value} ${o.label}`)
        .join(' / ')
    ) ??
    pickInto('outro', BOOK_OUTROS, OUTRO_ALIASES, 'stay 一直在书页里播 / fill 停一会儿推满回全屏 / close 结尾合上书')
  if (lookErr) return fail(lookErr)
  const outro = String(values.outro || 'stay')

  // ② 字
  const run = runFrom(project, timeline, video)
  const lines = contentLines(project, timeline, run)
  const projName = project.name && !/^(未命名工程|untitled)$/i.test(project.name.trim()) ? project.name.trim() : ''
  const tlName = timeline.name && !/^时间线\s*\d*$/.test(timeline.name.trim()) ? timeline.name.trim() : ''
  const text = planText(args, values, firstRun, lines, projName || tlName, flips)
  Object.assign(values, text.values)

  // ③ 时间：定格多长、效果条多长（按不压缩的时间轴算 —— 效果条够长就不会压缩，开播点和定格长度对得上）
  const free = bookTimeline(values)
  const isVideo = asset.kind === 'video'
  const wantFreeze = isVideo && (firstRun ? args.freeze !== false : Boolean(intro?.still))
  if (!firstRun && args.freeze !== undefined && Boolean(args.freeze) !== Boolean(intro?.still)) {
    notes.push(`freeze 改不了：上次${intro?.still ? '垫了' : '没垫'}定格。要换的话先 undo_edit 撤掉上一次 make_book_intro 再重做`)
  }
  const stillFrames = wantFreeze ? Math.max(1, Math.round(free.playAt * fps)) : 0
  const oldStill = intro?.still ? clipDurationFrames(intro.still) : 0
  const runFrames = run.length ? clipEndFrame(run[run.length - 1]) - video.startFrame : clipDurationFrames(video)
  const span = str(args.span) === 'clip' ? 'clip' : 'run'
  const bodyFrames = span === 'clip' ? clipDurationFrames(video) : runFrames
  const holdSec = Math.max(0.3, num(args.holdSec) ?? 2)
  const outroSec = Number(values.outroSec) || 1.2
  const explicitSec = num(args.durationSec)
  let barFrames =
    explicitSec !== undefined
      ? Math.round(explicitSec * fps)
      : outro === 'fill'
        ? Math.round((free.pushEnd + holdSec + outroSec) * fps)
        : stillFrames + bodyFrames
  barFrames = Math.min(barFrames, stillFrames + bodyFrames)
  const minFrames = outro === 'stay' ? Math.ceil(free.pushEnd * fps) + 2 : Math.ceil((free.pushEnd + 0.3 + outroSec) * fps) + 2
  if (barFrames < minFrames) {
    return fail(
      `这一段正片只有 ${r2(bodyFrames / fps)} 秒，书本开场推近到位要 ${r2(free.pushEnd)} 秒${outro === 'stay' ? '' : `、再加结尾 ${r2(outroSec + 0.3)} 秒`}，放不下`,
      { 怎么改: '换 pace:"quick"、少翻几页（flips）、outro 换 stay，或者先把这一段和后面接上（span 默认盖到首尾相接的整段正片）' }
    )
  }
  const tl = bookTimeline(values, barFrames / fps)
  const F = intro ? intro.bar.startFrame : video.startFrame
  const abs = (t: number): number => r2(F / fps + t)

  const matLabel = labelOf(MATERIAL_OPTIONS, String(values.material))
  const plan = {
    目标: `「${asset.name}」（${r2(video.startFrame / fps)}s 起${run.length > 1 && span === 'run' ? `，连着后面 ${run.length - 1} 段一共 ${r2(runFrames / fps)} 秒` : ''}）`,
    封面: `「${values.title}」${values.subtitle ? ` / ${values.subtitle}` : ''}${values.author ? ` · ${values.author}` : ''}`,
    材质: `${matLabel} · ${labelOf(BOOK_FOILS, String(values.foil))} · ${labelOf(PAPER_OPTIONS, String(values.paper))}纸 · ${labelOf(DESK_OPTIONS, String(values.desk))}`,
    目标页: { 章节: values.chapter || '（没有）', 图注: values.caption || '（没有）' },
    ...(flips > 0 ? { 左页: { 标题: values.leftTitle || '本节导读', 要点: String(values.leftText || '').split('|').filter(Boolean) } } : {}),
    时间点: {
      封面: `${abs(0)}–${abs(tl.coverEnd)}s`,
      翻开: `${abs(tl.coverEnd)}–${abs(tl.openEnd)}s（镜头拉远）`,
      ...(tl.flips.length ? { 翻页: tl.flips.map((f) => `${abs(f.start)}–${abs(f.end)}s`) } : {}),
      推近: `${abs(tl.pushStart)}–${abs(tl.pushEnd)}s`,
      正片开播: `${wantFreeze ? abs(stillFrames / fps) : abs(0)}s（推近到位前 ${r2(Number(values.lead))} 秒）`,
      结尾:
        outro === 'stay'
          ? `一直嵌在书页里播到 ${abs(barFrames / fps)}s`
          : outro === 'fill'
            ? `${abs(tl.outroStart)}s 起推满画面，${abs(barFrames / fps)}s 接回全屏正片`
            : `${abs(tl.outroStart)}s 起拉远、合上书，${abs(barFrames / fps)}s 结束`
    },
    定格: wantFreeze
      ? `开头垫 ${r2(stillFrames / fps)} 秒正片第一帧定格，正片和它后面的所有内容（字幕、配音、B-roll、音效）一起往后顺延${firstRun ? ` ${r2(stillFrames / fps)} 秒` : stillFrames !== oldStill ? ` ${r2((stillFrames - oldStill) / fps)} 秒（按新节奏）` : '（长度没变）'}`
      : isVideo
        ? '没垫定格：正片从开场第一帧就开始播（书还合着时口播已经开始了）'
        : '图片：不用定格'
  }
  const captureTimes = [
    abs(Math.min(0.4, tl.coverEnd * 0.5)),
    abs((tl.coverEnd + tl.openEnd) / 2),
    tl.flips.length ? abs((tl.flips[0].start + tl.flips[0].end) / 2) : abs(tl.pushStart),
    abs((tl.pushStart + tl.pushEnd) / 2),
    abs(Math.min(tl.pushEnd + 0.6, barFrames / fps - 0.1)),
    ...(outro === 'stay' ? [] : [abs(Math.max(tl.outroStart + 0.1, barFrames / fps - 0.15))])
  ].slice(0, 6)
  const digest = lines.slice(0, 14).map((l) => cut(l, 40))
  if (dryRun) {
    return json({
      ok: true,
      dryRun: true,
      message: '只是方案，工程没动：确认后去掉 dryRun 再调一次',
      ...plan,
      ...(text.auto.length ? { 从口播里自动取的字: text.auto } : {}),
      ...(digest.length ? { 口播内容: digest } : { 口播内容: '这一段没有转写也没有字幕：字只能你来写（或先 transcribe_media）' }),
      ...(notes.length ? { 提醒: notes } : {})
    })
  }

  // ④ 定格（第一次做才取帧；取不到就什么都不改）
  let grabbed: { grab: Grab; how: string } | null = null
  let stillPath = ''
  if (firstRun && wantFreeze) {
    grabbed = await grabFirstFrame(asset, video.inFrame / fps)
    if (!grabbed) return fail(`取不到「${asset.name}」的第一帧（文件读不出来？），书本开场没做`, { 怎么改: '换一段素材，或者 freeze:false 不垫定格' })
    const saved = await window.desktop.saveFrame({
      dataBase64: grabbed.grab.base64,
      name: `${STILL_PREFIX}-${asset.name}`,
      projectDir: projectDirFromFile(useEditor.getState().projectFilePath),
      ext: grabbed.grab.ext
    })
    if (!saved.ok || !saved.path) return fail(`首帧定格存不下来：${saved.message}`)
    stillPath = saved.path
  }

  // ⑤ 改时间线：顺延 + 定格 +（修改时）效果条。取帧要等一会儿，先按现在的工程重新对一遍位置
  const before = useEditor.getState().project
  const tlNow = getTimeline(before, timeline.id)
  const videoNow = tlNow.clips.find((c) => c.id === video.id)
  if (!videoNow) return fail('取帧期间这段正片被删掉 / 换掉了，书本开场没做')
  const startNow = intro ? tlNow.clips.find((c) => c.id === intro.bar.id)?.startFrame : videoNow.startFrame
  if (startNow !== F || (intro?.still && tlNow.clips.find((c) => c.id === intro.still?.id)?.startFrame !== F)) {
    return fail('取帧期间时间线被挪动过，书本开场没做：再调一次')
  }
  const delta = firstRun ? stillFrames : stillFrames - oldStill
  const skip = new Set<string>([intro?.bar.id, intro?.still?.id].filter((id): id is string => Boolean(id)))
  const rip = rippleClips(before, tlNow, videoNow.startFrame, delta, videoNow.trackId, skip)
  if (rip.locked.length) return fail(`要顺延的片段在锁着的轨道上（${rip.locked.join('、')}）：先解锁再做`)
  let clips = rip.clips
  let assets = before.assets
  let stillId = intro?.still?.id ?? null
  if (firstRun && grabbed && stillPath) {
    const stillAsset: Asset = {
      id: createId('asset'),
      path: stillPath,
      name: `${STILL_PREFIX} ${asset.name}`,
      kind: 'image',
      durationSec: stillFrames / fps,
      durationFrames: stillFrames,
      width: grabbed.grab.width,
      height: grabbed.grab.height,
      hasAudio: false
    }
    const target = clips.find((c) => c.id === video.id)
    const stillClip: Clip = {
      id: createId('clip'),
      assetId: stillAsset.id,
      trackId: video.trackId,
      startFrame: F,
      inFrame: 0,
      outFrame: stillFrames,
      volume: 1,
      opacity: target?.opacity ?? 1,
      hasVideo: true,
      hasAudio: false,
      // 正片开头挂着的淡入（入点转场）交给定格：现在第一帧是定格
      ...(target?.transitionIn ? { transitionIn: target.transitionIn } : {}),
      ...(target?.face ? { face: target.face } : {})
    }
    clips = [...clips.map((c) => (c.id === video.id && c.transitionIn ? { ...c, transitionIn: undefined } : c)), stillClip]
    assets = [...assets, stillAsset]
    stillId = stillClip.id
  } else if (intro?.still && delta !== 0) {
    const stillAssetId = intro.still.assetId
    clips = clips.map((c) => (c.id === intro.still?.id ? { ...c, outFrame: c.inFrame + stillFrames } : c))
    assets = assets.map((a) => (a.id === stillAssetId ? { ...a, durationFrames: stillFrames, durationSec: stillFrames / fps } : a))
  }
  const params = compactEffectParams(def, values)
  if (intro) {
    clips = clips.map((c) =>
      c.id === intro.bar.id
        ? { ...c, outFrame: c.inFrame + barFrames, effect: { id: BOOK_EFFECT_ID, durationFrames: barFrames, params: { ...params } } }
        : c
    )
  }
  // 往前收（定格改短）才可能撞车：从开场之前就开始、跨过开场点的片段（比如配乐）不跟着挪，后面的往前挪会压上去。
  // 定格已经按新长度收好了再查（不然它自己会和挪过来的正片「撞」在一起）
  if (delta < 0) {
    const clash = laneClash(before, clips, rip.moved)
    if (clash) return fail(`改短定格会让 ${clash} 撞在一起：先挪开，或者 undo_edit 撤掉上一次 make_book_intro 再重做`)
  }
  useEditor.setState({
    project: { ...mapTimeline(before, timeline.id, item => syncTimelineTracks({
      ...item, clips, filmEdits: shiftFilmEdits(item, videoNow.startFrame, delta, rip.moved)
    })), assets }
  })

  // ⑥ 第一次：放效果条（落点由 store 按占用找叠加轨）
  let barId = intro?.bar.id ?? ''
  if (firstRun) {
    const had = new Set(getTimeline(useEditor.getState().project, timeline.id).clips.map((c) => c.id))
    useEditor.getState().addEffectToTrack(BOOK_EFFECT_ID, video.trackId, F, timeline.id, { durationFrames: barFrames, params })
    const added = getTimeline(useEditor.getState().project, timeline.id).clips.find((c) => !had.has(c.id) && c.effect?.id === BOOK_EFFECT_ID)
    if (!added) {
      useEditor.setState({ project: before })
      return fail(`效果条没放上去：${useEditor.getState().status || '画面轨被占满 / 锁着'}，时间线已还原`)
    }
    barId = added.id
  }

  // ⑦ 音效：合成一段挂在效果条上（关了就摘掉）
  let soundNote = '关（sfx:false）'
  let soundSkip: string | null = null
  if (args.sfx === false) {
    useEditor.getState().patchClip(barId, { sound: undefined }, timeline.id)
  } else {
    // 默认 -6：实测 -3 时开场翻页声的响度只比口播低 2 LU（翻页声成了主角），-6 让它比口播低 5 LU 左右，听得清又不抢
    const gain = num(args.sfxGain) ?? -6
    const { cues, skipped } = bookSoundCues(tl, gain)
    soundSkip = skipped
    const rendered = await renderBookSound(cues, barFrames / fps)
    if (rendered.sound) {
      useEditor.getState().patchClip(barId, { sound: rendered.sound }, timeline.id)
      soundNote = `挂在效果条上（跟着它走，不用再 add_sfx）：${(rendered.heard ?? []).join('、')}`
    } else {
      soundNote = `没配上：${rendered.message ?? '未知原因'}`
    }
  }

  // ⑧ 预热着色器（第一帧画出来之前多半已经编完），选中效果条
  const finalProject = useEditor.getState().project
  prewarmBook(params, finalProject.width, finalProject.height)
  useEditor.getState().selectClip(barId)
  const bar = getTimeline(finalProject, timeline.id).clips.find((c) => c.id === barId)
  const laneName = bar ? getTimeline(finalProject, timeline.id).tracks.find((t) => t.id === bar.trackId)?.name : undefined
  previewLog.info('agent', '书本开场落地', {
    clipId: video.id,
    barId,
    stillId,
    定格帧: stillFrames,
    效果条帧: barFrames,
    material: values.material,
    flips,
    outro,
    修改: !firstRun
  })
  return json({
    ok: true,
    message: firstRun
      ? `书本开场做好了：${abs(0)}s 封面「${values.title}」→ 翻开 → 推近，正片 ${plan.时间点.正片开播} 开始在书页里播`
      : `书本开场改好了（同一层，没有叠第二个）`,
    overlayId: barId,
    ...(stillId ? { stillClipId: stillId } : {}),
    ...(laneName ? { 叠加轨: laneName } : {}),
    ...plan,
    ...(grabbed ? { 定格来源: grabbed.how } : {}),
    ...(rip.extended.length ? { 跟着拉长盖住定格的效果: [...new Set(rip.extended)].slice(0, 8) } : {}),
    ...(rip.untouched.length ? { 跨在开场点上没动的: [...new Set(rip.untouched)].slice(0, 8), 说明: '这些从开场之前就开始了（多半是配乐），没跟着顺延；要它们和正片对齐就 move_clip' } : {}),
    音效: soundNote,
    ...(soundSkip ? { 音效提醒: soundSkip } : {}),
    ...(text.auto.length
      ? {
        从口播里自动取的字: text.auto,
        口播内容: digest,
        字要不要改: '自动取的是原话的片段，读起来不像书：看过口播后写成小标题，带同一个 clipId 再调一次 make_book_intro（只传 title / chapter / caption / leftText），或者 set_packaging_params 改这条效果条'
      }
      : {}),
    ...(notes.length ? { 提醒: notes } : {}),
    抓帧: { 工具: 'capture_preview', timesSec: captureTimes, 看什么: '封面字清不清楚；翻开时书页有没有穿帮；推近到位时视频框整个在画面里、章节名和图注没被画框切掉；开播那一下画面不跳' },
    下一步: '改材质 / 字 / 节奏：带同一个 clipId 再调 make_book_intro（只传要改的，定格和后面的内容会按新节奏重新对齐）'
  })
}

export async function runBookTool(name: string, args: Raw): Promise<AgentToolResult | null> {
  if (name === 'make_book_intro') return makeBookIntro(args)
  return null
}
