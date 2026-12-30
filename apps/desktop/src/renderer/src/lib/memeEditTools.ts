/**
 * 表情包剪辑（list_external_assets / make_meme_edit）：无人出镜的口播 —— 时间线上只有一条录音 / 配音，
 * 画面全是表情包、GIF 和配图，跟着说的话一张张换。
 *
 * 分工和其它「原话锚定」工具一样：模型读稿、从外部资产里挑素材、决定在哪句话换图（shots：原话 + 文件）；
 * 这里按词级转写算时间、把素材导进来、铺满整段口播：
 *
 * 1. 底色：一张和画幅一样大的纯色图，铺满口播全程（最下面一条新的画面轨）。表情包大多是小图、比例各不相同，
 *    四周露的是底色而不是黑边；
 * 2. 画面：每个镜头从「原话第一个字前 lead 秒」开始，一直停到下一个镜头开始 —— 不是一句一张，模型只在该换的地方给镜头，
 *    中间几句话都停在同一张上；最后一个停到口播结束。视频 / 动画比镜头短就接着循环；
 * 3. 大小和位置：每段画面上面一条 fx-transform（完整放进画面后再缩放，往上挪一点给字幕让位），换图时一条 fx-pop 弹一下。
 *
 * 归属：工具放的变换 / 弹出效果条参数里带 memeRun（这次的编号）、memeClip（它管的那段画面）、memeBg（底色片段）。
 * 再调一次 = 整段重做（上次放的全部删掉，空出来的轨道一起删），mode:"remove" = 撤掉。一次调用一步撤销（见 runAgentTool）。
 */
import {
  clipEndFrame,
  createId,
  getTimeline,
  insertTrackOfKind,
  mapTimeline,
  normalizeTrackLayout,
  syncTimelineTracks,
  type Asset,
  type Clip,
  type Project,
  type Timeline,
  type Track
} from '@kb/project-schema'
import { compactEffectParams, effectAssetById, previewLog } from '@kb/preview-engine'
import {
  EXTERNAL_ASSET_RENAMED,
  EXTERNAL_ASSET_TABS,
  externalTabOfRel,
  isExternalAssetTab,
  migrateExternalRel,
  type ExternalAssetFile,
  type ExternalAssetGroup,
  type ExternalAssetListing,
  type ExternalAssetTab
} from '../../../shared/externalAssets'
import { toolEditor as useEditor } from '../store'
import { anchorContext, anchorQuotes, sentencesOf } from './agentPlanTools'
import type { AgentToolResult } from './agentTools'
import { ensureEffectAsset } from './colorSplitTools'
import { completeAssets } from './completeAsset'
import { ensureExternalAssets } from './externalAssets'

type Raw = Record<string, unknown>

export const MEME_TOOL_NAMES: ReadonlySet<string> = new Set(['list_external_assets', 'make_meme_edit'])

const TRANSFORM_ID = 'fx-transform'
const POP_ID = 'fx-pop'
/** 底色图的文件名前缀（同一个颜色、同一个画幅只生成一次） */
const BG_PREFIX = '表情包底色-'
/** 一次最多多少个镜头（10 分钟口播每 2 秒一换也才 300 个） */
const MAX_SHOTS = 400

const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value) })
const fail = (message: string, extra?: Raw): AgentToolResult => json({ ok: false, message, ...(extra ?? {}) })
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : typeof v === 'number' && Number.isFinite(v) ? String(v) : '')
const num = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined
const r2 = (v: number): number => Math.round(v * 100) / 100
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))
const errText = (error: unknown): string => (error instanceof Error ? error.message : String(error))

// ── 外部资产：切换项、目录 ──────────────────────────────────────────

const TAB_ALIASES: Record<string, ExternalAssetTab> = {
  meme: '表情包',
  memes: '表情包',
  emoji: '表情包',
  sticker: '表情包',
  表情: '表情包',
  gif: 'GIF',
  gifs: 'GIF',
  image: '图像',
  images: '图像',
  picture: '图像',
  photo: '图像',
  图片: '图像',
  配图: '图像',
  video: '视频',
  sfx: '音效',
  sound: '音效',
  music: '音乐',
  bgm: '音乐',
  配乐: '音乐',
  animation: '动画',
  anim: '动画'
}

function tabArg(value: unknown): ExternalAssetTab | null {
  const text = str(value)
  if (!text) return null
  if (isExternalAssetTab(text)) return text
  return EXTERNAL_ASSET_RENAMED[text] ?? TAB_ALIASES[text.toLowerCase()] ?? null
}

function groupFiles(group: ExternalAssetGroup): ExternalAssetFile[] {
  return [...group.files, ...group.subs.flatMap((sub) => sub.files)]
}

function listingFiles(listing: ExternalAssetListing): ExternalAssetFile[] {
  return [...listing.loose, ...listing.groups.flatMap(groupFiles)]
}

/** 一次调用里同一个切换项只读一遍目录 */
function listingCache(): (tab: ExternalAssetTab) => Promise<ExternalAssetListing> {
  const cache = new Map<ExternalAssetTab, Promise<ExternalAssetListing>>()
  return (tab) => {
    let hit = cache.get(tab)
    if (!hit) {
      hit = window.desktop.externalAssetsList(tab)
      cache.set(tab, hit)
    }
    return hit
  }
}

// ── list_external_assets ────────────────────────────────────────────

async function listTool(args: Raw): Promise<AgentToolResult> {
  const tab = args.tab === undefined || args.tab === '' ? '表情包' : tabArg(args.tab)
  if (!tab) return fail(`tab="${str(args.tab)}" 不认识：${EXTERNAL_ASSET_TABS.join(' / ')}`)
  let listing: ExternalAssetListing
  try {
    listing = await window.desktop.externalAssetsList(tab)
  } catch (error) {
    return fail(`读不了外部资产「${tab}」：${errText(error)}`)
  }
  const groupName = str(args.group)
  const subName = str(args.sub)
  const sameName = (a: string, b: string): boolean => a === b || a.toLowerCase() === b.toLowerCase()
  let pool: ExternalAssetFile[]
  if (groupName) {
    if (/^(未分类|unsorted)$/i.test(groupName)) pool = listing.loose
    else {
      const group = listing.groups.find((g) => sameName(g.name, groupName))
      if (!group) return fail(`「${tab}」里没有一级分类「${groupName}」`, { 一级分类: listing.groups.map((g) => g.name) })
      if (subName) {
        const sub = group.subs.find((s) => sameName(s.name, subName))
        if (!sub) return fail(`「${tab} › ${group.name}」里没有二级分类「${subName}」`, { 二级分类: group.subs.map((s) => s.name) })
        pool = sub.files
      } else pool = groupFiles(group)
    }
  } else if (subName) {
    const subs = listing.groups.flatMap((g) => g.subs.filter((s) => sameName(s.name, subName)))
    if (!subs.length) return fail(`「${tab}」里没有叫「${subName}」的二级分类（不确定就先不带 group / sub 看分类表）`)
    pool = subs.flatMap((s) => s.files)
  } else pool = listingFiles(listing)

  // 搜索：空格隔开的几个词都要出现在相对路径里（文件夹名也算）；一个全中的都没有就退到「中几个算几个」
  const terms = str(args.query).toLowerCase().split(/\s+/).filter(Boolean)
  let picked = terms.length ? pool.filter((f) => terms.every((t) => f.rel.toLowerCase().includes(t))) : pool
  let partial = false
  if (terms.length > 1 && !picked.length) {
    picked = pool
      .map((f) => ({ f, n: terms.filter((t) => f.rel.toLowerCase().includes(t)).length }))
      .filter((x) => x.n > 0)
      .sort((a, b) => b.n - a.n)
      .map((x) => x.f)
    partial = picked.length > 0
  }
  const limit = clamp(Math.round(num(args.limit) ?? 200), 1, 800)
  const offset = Math.max(0, Math.round(num(args.offset) ?? 0))
  const page = picked.slice(offset, offset + limit)
  const categories = [
    ...listing.groups.map((g) => ({
      一级: g.name,
      数量: groupFiles(g).length,
      ...(g.subs.length ? { 二级: g.subs.map((s) => `${s.name}（${s.files.length}）`) } : {})
    })),
    ...(listing.loose.length ? [{ 一级: '未分类', 数量: listing.loose.length }] : [])
  ]
  return json({
    ok: true,
    tab,
    文件夹: listing.dir,
    共: listing.total,
    ...(listing.truncated ? { 截断: '文件太多，只扫了前 20000 个' } : {}),
    ...(listing.error ? { 问题: listing.error } : {}),
    分类: categories,
    匹配: picked.length,
    ...(partial ? { 说明: '没有同时包含所有词的文件，下面是包含其中一部分词的（中得多的在前）' } : {}),
    files: args.withPath === true ? page.map((f) => ({ rel: f.rel, path: f.path })) : page.map((f) => f.rel),
    ...(offset + limit < picked.length ? { nextOffset: offset + limit } : {}),
    用法:
      '文件名和文件夹名就是素材的意思，按它们挑（名字看不出意思的别盲选）。make_meme_edit 的 shots[].file 直接填这里的 rel；' +
      '别的工具（import_media）要绝对路径时带 withPath:true 再查',
    ...(listing.total === 0
      ? { 提示: `「${tab}」文件夹里还没有素材：请用户在外部资产窗口点「打开文件夹」，按「一级文件夹\\二级文件夹\\文件」放进 ${listing.dir}` }
      : {})
  })
}

// ── make_meme_edit：口播、镜头、素材 ─────────────────────────────────

const assetOf = (project: Project, clip: Clip): Asset | undefined => project.assets.find((a) => a.id === clip.assetId)

/** 口播：带词级转写的声音片段，或者配音轨 / TTS 上的声音（没转写就只能用 at 秒数定镜头） */
function voiceClips(project: Project, timeline: Timeline): Clip[] {
  return timeline.clips.filter((clip) => {
    if (clip.hidden) return false
    const track = timeline.tracks.find((t) => t.id === clip.trackId)
    const asset = assetOf(project, clip)
    if (!track || !asset || (asset.kind !== 'audio' && asset.kind !== 'video')) return false
    if (asset.transcript?.words.length) return clip.hasAudio || track.kind === 'audio'
    return track.kind === 'audio' && (track.role === 'voice' || asset.synthesized === 'tts')
  })
}

/** 上一次放的：效果条参数里带 memeRun 的，加上它们管的画面和底色 */
function ownedIds(timeline: Timeline): { ids: Set<string>; runs: number } {
  const ids = new Set<string>()
  const runs = new Set<string>()
  for (const clip of timeline.clips) {
    const params = clip.effect?.params
    if (!params || typeof params.memeRun !== 'string') continue
    runs.add(params.memeRun)
    ids.add(clip.id)
    if (typeof params.memeClip === 'string') ids.add(params.memeClip)
    if (typeof params.memeBg === 'string') ids.add(params.memeBg)
  }
  return { ids, runs: runs.size }
}

/** 删掉这些片段，因此空出来的轨道一起删（别人的东西还在上面的轨道留着） */
function stripOwned(timeline: Timeline, ids: ReadonlySet<string>): { tracks: Track[]; clips: Clip[] } {
  if (!ids.size) return { tracks: timeline.tracks, clips: timeline.clips }
  const clips = timeline.clips.filter((c) => !ids.has(c.id))
  const touched = new Set(timeline.clips.filter((c) => ids.has(c.id)).map((c) => c.trackId))
  const tracks = timeline.tracks.filter((t) => !touched.has(t.id) || clips.some((c) => c.trackId === t.id))
  return { tracks: tracks.length === timeline.tracks.length ? timeline.tracks : normalizeTrackLayout(tracks), clips }
}

const IMAGE_EXT = /\.(png|jpe?g|webp|gif|bmp|tiff?)$/i
const VIDEO_EXT = /\.(mp4|mov|mkv|webm|m4v|avi)$/i
const AUDIO_EXT = /\.(mp3|wav|m4a|aac|flac|ogg)$/i
const ABSOLUTE = /^([a-zA-Z]:[\\/]|\\\\)/

/** meme = 表情包 / GIF / 动画（小图，缩小居中）；picture = 图像 / 视频（配图，放大一些） */
type Role = 'meme' | 'picture'

type Media = {
  /** 外部资产 / 本地文件的绝对路径（落地时导入）；素材库里的素材没有 */
  path?: string
  asset?: Asset
  name: string
  tab: ExternalAssetTab | null
  role: Role
  video: boolean
}

const baseName = (path: string): string => path.replace(/\\/g, '/').split('/').pop() ?? path

function roleOf(tab: ExternalAssetTab | null, name: string): Role {
  if (tab === '图像' || tab === '视频') return 'picture'
  if (tab) return 'meme'
  return /\.gif$/i.test(name) ? 'meme' : 'picture'
}

type MediaError = { error: string; near?: string[] }

/** shots[].file / assetId → 素材；找不到给出原因和相近的文件 */
async function resolveMedia(
  shot: Raw,
  project: Project,
  listingOf: (tab: ExternalAssetTab) => Promise<ExternalAssetListing>
): Promise<Media | MediaError> {
  const assetId = str(shot.assetId)
  if (assetId) {
    const asset = project.assets.find((a) => a.id === assetId)
    if (!asset) return { error: `素材库里没有 id「${assetId}」` }
    if (asset.kind !== 'image' && asset.kind !== 'video') return { error: `素材「${asset.name}」不是图片 / 视频` }
    return { asset, name: asset.name, tab: null, role: roleOf(null, asset.path), video: asset.kind === 'video' }
  }
  const file = str(shot.file).replace(/^["']|["']$/g, '')
  if (!file) return { error: '没给 file（外部资产里的相对路径，list_external_assets 查）也没给 assetId' }
  const name = baseName(file)
  if (AUDIO_EXT.test(name)) return { error: `「${name}」是音频，当不了画面（音效用 add_sfx / place_asset）` }
  if (!IMAGE_EXT.test(name) && !VIDEO_EXT.test(name)) return { error: `「${name}」不是图片 / GIF / 视频` }
  if (ABSOLUTE.test(file)) {
    const rel = file.replace(/\\/g, '/').split('/外部资产/')[1]
    const tab = rel ? externalTabOfRel(rel) : null
    return { path: file, name, tab, role: roleOf(tab, name), video: VIDEO_EXT.test(name) }
  }
  const rel = migrateExternalRel(file.replace(/\\/g, '/').replace(/^\/+/, '').replace(/^外部资产\//, ''))
  const tab = externalTabOfRel(rel)
  if (!tab) return { error: `「${file}」要写外部资产里的相对路径，以切换项开头（${EXTERNAL_ASSET_TABS.join(' / ')}，比如「表情包/情绪/震惊.gif」）` }
  let listing: ExternalAssetListing
  try {
    listing = await listingOf(tab)
  } catch (error) {
    return { error: `读不了外部资产「${tab}」：${errText(error)}` }
  }
  const files = listingFiles(listing)
  const key = rel.toLowerCase()
  const exact = files.find((f) => f.rel.toLowerCase() === key)
  if (exact) return { path: exact.path, name: exact.name, tab, role: roleOf(tab, exact.name), video: VIDEO_EXT.test(exact.name) }
  // 路径写错了但文件名对：同名的只有一个就用它
  const sameName = files.filter((f) => f.name.toLowerCase() === name.toLowerCase())
  if (sameName.length === 1) {
    const hit = sameName[0] as ExternalAssetFile
    return { path: hit.path, name: hit.name, tab, role: roleOf(tab, hit.name), video: VIDEO_EXT.test(hit.name) }
  }
  const stem = name.replace(/\.[^.]+$/, '').toLowerCase()
  const near = files
    .filter((f) => {
      const s = f.name.replace(/\.[^.]+$/, '').toLowerCase()
      return s.includes(stem) || (s.length >= 2 && stem.includes(s))
    })
    .slice(0, 6)
    .map((f) => f.rel)
  return {
    error: `外部资产里没有「${rel}」${sameName.length > 1 ? `（同名文件有 ${sameName.length} 个，写全路径）` : '（list_external_assets 查准文件名）'}`,
    near
  }
}

const COLOR_NAMES: Record<string, string> = {
  白: '#ffffff',
  白色: '#ffffff',
  white: '#ffffff',
  黑: '#111111',
  黑色: '#111111',
  black: '#111111',
  灰: '#f0f0f0',
  浅灰: '#f0f0f0',
  米: '#f6efe2',
  米色: '#f6efe2',
  奶油: '#f6efe2',
  黄: '#fff3c4',
  浅黄: '#fff3c4',
  粉: '#ffe3ec',
  浅粉: '#ffe3ec',
  蓝: '#e3eeff',
  浅蓝: '#e3eeff',
  绿: '#e5f5e5',
  浅绿: '#e5f5e5'
}

/** 底色参数：#rgb / #rrggbb / 颜色名；none = 不要底色；认不出 = null */
function backgroundArg(value: unknown): string | 'none' | null {
  const text = str(value)
  if (!text) return '#ffffff'
  if (/^(none|无|不要|透明|黑边)$/i.test(text)) return 'none'
  const named = COLOR_NAMES[text.toLowerCase()]
  if (named) return named
  const hex = text.startsWith('#') ? text : `#${text}`
  if (/^#[0-9a-f]{6}$/i.test(hex)) return hex.toLowerCase()
  if (/^#[0-9a-f]{3}$/i.test(hex)) return `#${[...hex.slice(1)].map((c) => c + c).join('')}`.toLowerCase()
  return null
}

/** 和画幅一样大的纯色图（同一个颜色、同一个画幅只生成一次），进素材库 */
async function backgroundImage(color: string, W: number, H: number, fps: number): Promise<{ asset?: Asset; error?: string }> {
  const stem = `${BG_PREFIX}${color.slice(1)}-${W}x${H}`
  const have = useEditor.getState().project.assets.find((a) => a.kind === 'image' && baseName(a.path).startsWith(stem))
  if (have) return { asset: have }
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) return { error: '画布不可用' }
  ctx.fillStyle = color
  ctx.fillRect(0, 0, W, H)
  const dataBase64 = canvas.toDataURL('image/png').split(',')[1] ?? ''
  const written = await window.desktop.storageWriteFile({ category: 'aiImage', name: `${stem}.png`, dataBase64 })
  if (!written.ok || !written.path) return { error: `底色图落盘失败：${written.message}` }
  const raw = await window.desktop.importMediaPaths([written.path], fps)
  const assets = await completeAssets(raw.assets, fps)
  const image = assets.find((a) => a.kind === 'image')
  if (!image) return { error: `底色图导入失败：${raw.errors[0] ?? written.path}` }
  useEditor.getState().addAssets([image])
  return { asset: image }
}

type Shot = {
  /** 第几个（从 1 开始，按传进来的顺序） */
  no: number
  start: number
  end: number
  media: Media
  quote?: string
  matched?: string
  size: number
  x: number
  y: number
  pop: boolean
  sound: boolean
}

function kindLabel(media: Media): string {
  if (media.tab) return media.tab
  return media.video ? '视频' : /\.gif$/i.test(media.name) ? 'GIF' : '图片'
}

// ── mode:"sentences" / "remove" ─────────────────────────────────────

function sentencesTool(project: Project, F0: number, F1: number): AgentToolResult {
  const fps = Math.max(1, project.fps)
  const all = sentencesOf(anchorContext(project)).filter((s) => s.endFrame > F0 && s.startFrame < F1)
  const sec = (F1 - F0) / fps
  const lo = Math.max(1, Math.round(sec / 7))
  const hi = Math.max(lo, Math.round(sec / 3.5))
  return json({
    ok: true,
    visualEdit: false,
    口播: `${r2(F0 / fps)}–${r2(F1 / fps)} 秒（${r2(sec)} 秒，${all.length} 句）`,
    建议镜头数: `${lo}–${hi} 个（平均 3.5–7 秒换一次；一张表情包停 1–3 句，情绪变了 / 讲到具体东西 / 包袱抖出来才换）`,
    句子: all.map((s, i) => `${i + 1}. ${r2(s.startFrame / fps)}s ${s.text}`),
    下一步: '挑好素材后 make_meme_edit({ shots:[{ quote:"换图那一刻的原话", file:"表情包/…" }, …], dryRun:true }) 看方案'
  })
}

function removeTool(): AgentToolResult {
  const project = useEditor.getState().project
  const timeline = getTimeline(project)
  const { ids, runs } = ownedIds(timeline)
  if (!ids.size) return fail('时间线上没有表情包剪辑（make_meme_edit 放的画面）')
  const { tracks, clips } = stripOwned(timeline, ids)
  const removed = timeline.clips.length - clips.length
  useEditor.setState({ project: mapTimeline(project, timeline.id, (item) => syncTimelineTracks({ ...item, tracks, clips })) })
  useEditor.getState().selectClip(null)
  previewLog.info('agent', '表情包剪辑撤掉', { runs, removed, tracks: timeline.tracks.length - tracks.length })
  return json({ ok: true, message: `表情包剪辑撤掉了：删掉 ${removed} 段（画面、底色、变换 / 弹出效果条），空出来的 ${timeline.tracks.length - tracks.length} 条轨道一起删了` })
}

// ── make_meme_edit ──────────────────────────────────────────────────

async function makeTool(args: Raw): Promise<AgentToolResult> {
  const mode = str(args.mode)
  if (mode === 'remove') return removeTool()
  const project0 = useEditor.getState().project
  const tl0 = getTimeline(project0)
  const fps = Math.max(1, project0.fps)
  const W = Math.max(16, project0.width)
  const H = Math.max(16, project0.height)

  // ① 口播：整段画面从口播开头铺到口播结束（多 0.3 秒收尾）
  const voices = voiceClips(project0, tl0)
  if (!voices.length) {
    const audio = tl0.clips.some((c) => tl0.tracks.find((t) => t.id === c.trackId)?.kind === 'audio')
    return fail(
      audio
        ? '时间线上的声音还没转写：先 transcribe_media（表情包剪辑要按原话定换图的时间）'
        : '时间线上没有口播录音 / 配音：先把录音放上时间线（import_media → place_asset audioRole:"voice"）再 transcribe_media，或者 generate_voiceover 配音'
    )
  }
  const F0 = Math.min(...voices.map((c) => c.startFrame))
  const F1 = Math.max(...voices.map(clipEndFrame)) + Math.round(0.3 * fps)
  if (mode === 'sentences') return sentencesTool(project0, F0, F1)
  const hasTranscript = voices.some((c) => Boolean(assetOf(project0, c)?.transcript?.words.length))

  // ② 参数
  const rawShots = Array.isArray(args.shots) ? (args.shots as unknown[]).filter((s): s is Raw => Boolean(s) && typeof s === 'object') : []
  if (!rawShots.length) return fail('shots 至少要一个镜头：先 mode:"sentences" 读句子、list_external_assets 挑素材，再按「在哪句话换成哪张图」写 shots')
  if (rawShots.length > MAX_SHOTS) return fail(`镜头太多（${rawShots.length} 个，上限 ${MAX_SHOTS}）：表情包剪辑不是一句一张，几句话停在同一张上`)
  const dryRun = args.dryRun === true
  const notes: string[] = []
  const errors: string[] = []
  const lead = clamp(num(args.lead) ?? 0.05, 0, 0.5)
  const leadF = Math.round(lead * fps)
  const memeSize = clamp(num(args.size) ?? 0.62, 0.2, 1.5)
  const pictureSize = clamp(num(args.imageSize) ?? 0.82, 0.2, 1.5)
  const baseY = clamp(num(args.y) ?? -0.05, -0.5, 0.5)
  const popAll = args.pop !== false
  const background = backgroundArg(args.background)
  if (!background) return fail(`background="${str(args.background)}" 不认识：写 #ffffff 这样的颜色、颜色名（白 / 米色 / 浅黄 / 浅粉 / 浅蓝 / 黑），或 "none" 不要底色`)

  // ③ 每个镜头：原话 → 起点；素材
  const ctx = anchorContext(project0)
  const listingOf = listingCache()
  type Draft = { no: number; start: number; media: Media; quote?: string; matched?: string; raw: Raw }
  const drafts: Draft[] = []
  let after: number | undefined
  for (let i = 0; i < rawShots.length; i += 1) {
    const raw = rawShots[i] as Raw
    const no = i + 1
    const quote = str(raw.quote ?? raw.say)
    const at = num(raw.at ?? raw.startSec)
    let start: number | null = null
    let matched: string | undefined
    if (quote) {
      if (!hasTranscript) {
        errors.push(`第 ${no} 个镜头：口播没有转写，原话定不了位（先 transcribe_media，或改用 at 秒数）`)
      } else {
        const hit = anchorQuotes(ctx, [quote], after !== undefined ? { afterSec: after } : {})[0]
        if (!hit || 'error' in hit) errors.push(`第 ${no} 个镜头「${quote}」：${hit && 'error' in hit ? hit.error : '找不到'}`)
        else {
          start = hit.startFrame - leadF
          matched = hit.matched
          after = (hit.startFrame + 1) / fps
          if (hit.score < 0.75) notes.push(`第 ${no} 个镜头「${quote}」是近似对上的（转写里是「${hit.matched}」），确认一下位置`)
        }
      }
    } else if (at !== undefined) {
      start = Math.round(at * fps)
      after = at
    } else if (i === 0) start = F0
    else errors.push(`第 ${no} 个镜头既没给 quote（换图那一刻的原话）也没给 at（秒）`)
    const media = await resolveMedia(raw, project0, listingOf)
    if ('error' in media) {
      errors.push(`第 ${no} 个镜头：${media.error}${media.near?.length ? `（相近的：${media.near.join('、')}）` : ''}`)
      continue
    }
    if (start !== null) drafts.push({ no, start, media, quote: quote || undefined, matched, raw })
  }
  if (errors.length) return fail(`${errors.length} 处有问题，工程没动：改好再调`, { 问题: errors.slice(0, 30) })

  // ④ 时间：按口播范围夹住、按顺序、太近的并掉（后一个盖前一个）
  if (!drafts.length) return fail('没有能用的镜头')
  for (const d of drafts) d.start = clamp(d.start, F0, F1 - 1)
  // 顺序按模型给的位置判（第一个挪到开头之前）：同一处的按「太近」并掉，倒着排的报错
  for (let k = 1; k < drafts.length; k += 1) {
    const prev = drafts[k - 1] as Draft
    const cur = drafts[k] as Draft
    if (cur.start < prev.start) {
      errors.push(`第 ${cur.no} 个镜头（${r2(cur.start / fps)} 秒）在第 ${prev.no} 个（${r2(prev.start / fps)} 秒）前面：镜头要按口播的先后顺序排`)
    }
  }
  if (errors.length) return fail(`${errors.length} 处顺序不对，工程没动`, { 问题: errors.slice(0, 30) })
  const first = drafts[0] as Draft
  if (first.start - F0 > Math.round(1.5 * fps)) notes.push(`第 1 个镜头从 ${r2(first.start / fps)} 秒提前到口播开头 ${r2(F0 / fps)} 秒（开头不能空着）`)
  first.start = F0
  const minF = Math.max(1, Math.round(0.35 * fps))
  const kept: Draft[] = []
  for (let k = 0; k < drafts.length; k += 1) {
    const cur = drafts[k] as Draft
    const next = drafts[k + 1]
    if (next && next.start - cur.start < minF) {
      if (kept.length) notes.push(`第 ${cur.no} 个镜头只有 ${r2((next.start - cur.start) / fps)} 秒就被第 ${next.no} 个换掉，看不清，并掉了`)
      else {
        // 开头那个太短：让下一个从口播开头起（开头不能空着）
        notes.push(`第 ${cur.no} 个镜头只有 ${r2((next.start - cur.start) / fps)} 秒，并掉了（第 ${next.no} 个从口播开头起）`)
        next.start = F0
      }
      continue
    }
    kept.push(cur)
  }
  const shots: Shot[] = kept.map((d, k) => {
    const raw = d.raw
    const size = clamp(num(raw.size) ?? (d.media.role === 'picture' ? pictureSize : memeSize), 0.2, 1.5)
    return {
      no: d.no,
      start: d.start,
      end: (kept[k + 1]?.start ?? F1) as number,
      media: d.media,
      quote: d.quote,
      matched: d.matched,
      size,
      x: clamp(num(raw.x) ?? 0, -0.5, 0.5),
      y: clamp(num(raw.y) ?? baseY, -0.5, 0.5),
      pop: typeof raw.pop === 'boolean' ? raw.pop : popAll,
      sound: raw.sound === true
    }
  })

  // ⑤ 体检：密度、停太久、一句一张、重复
  const totalSec = (F1 - F0) / fps
  const holds = shots.map((s) => (s.end - s.start) / fps)
  const sentenceCount = hasTranscript ? sentencesOf(ctx).filter((s) => s.endFrame > F0 && s.startFrame < F1).length : 0
  const perMin = shots.length / Math.max(1 / 60, totalSec / 60)
  const pictures = shots.filter((s) => s.media.role === 'picture').length
  shots.forEach((s, k) => {
    const hold = holds[k] as number
    if (hold > 10 && totalSec > 15) notes.push(`第 ${s.no} 个镜头（${s.media.name}）停了 ${r2(hold)} 秒：中间讲到别的意思 / 具体的东西时加一个镜头`)
  })
  if (sentenceCount >= 6 && shots.length >= sentenceCount * 0.9) {
    notes.push(`${shots.length} 个镜头、${sentenceCount} 句话，差不多一句一张：表情包剪辑要几句话停在同一张上，只在情绪变了 / 讲到具体东西 / 抖包袱时换`)
  }
  const fast = holds.filter((h) => h < 1).length
  if (fast >= 3 && fast > shots.length * 0.25) notes.push(`${fast} 个镜头不到 1 秒就换掉：快切只留给连着抖包袱的地方，别处让观众看清表情`)
  const keyOf = (m: Media): string => (m.path ?? m.asset?.id ?? m.name).toLowerCase()
  const lastSeen = new Map<string, number>()
  const uses = new Map<string, number>()
  for (const s of shots) {
    const key = keyOf(s.media)
    const prev = lastSeen.get(key)
    if (prev !== undefined && (s.start - prev) / fps < 20) notes.push(`「${s.media.name}」20 秒内用了两次（第 ${s.no} 个镜头）：换一张同情绪的`)
    lastSeen.set(key, s.start)
    uses.set(key, (uses.get(key) ?? 0) + 1)
  }
  for (const [key, n] of uses) if (n > 3) notes.push(`「${baseName(key)}」用了 ${n} 次，太多了`)

  const timeOf = (f: number): number => r2(f / fps)
  const plan = shots.map((s) => ({
    镜头: s.no,
    时间: `${timeOf(s.start)}–${timeOf(s.end)}s（${r2((s.end - s.start) / fps)} 秒）`,
    ...(s.matched ? { 原话: s.matched } : {}),
    素材: `${kindLabel(s.media)}：${s.media.name}`,
    ...(Math.abs(s.size - (s.media.role === 'picture' ? pictureSize : memeSize)) > 1e-3 ? { 大小: s.size } : {})
  }))
  const summary = {
    范围: `${timeOf(F0)}–${timeOf(F1)}s（${r2(totalSec)} 秒${sentenceCount ? `，${sentenceCount} 句话` : ''}）`,
    镜头: `${shots.length} 个，平均 ${r2(totalSec / Math.max(1, shots.length))} 秒换一次（每分钟 ${r2(perMin)} 个），表情包 ${shots.length - pictures} 个、配图 ${pictures} 个`,
    画面: `${background === 'none' ? '不要底色（四周黑）' : `底色 ${background}`}；表情包 ${memeSize} 倍、配图 ${pictureSize} 倍（完整放进画面后再缩放），往${baseY < 0 ? '上' : '下'}挪 ${Math.abs(baseY)}${popAll ? '；换图时弹一下' : ''}`
  }
  if (dryRun) {
    return json({
      ok: true,
      dryRun: true,
      message: '只是方案，工程没动：确认后去掉 dryRun 再调一次',
      ...summary,
      方案: plan.slice(0, 120),
      ...(plan.length > 120 ? { 省略: `后面还有 ${plan.length - 120} 个镜头` } : {}),
      ...(notes.length ? { 提醒: notes.slice(0, 20) } : {})
    })
  }

  // ⑥ 导素材（外部资产原地引用、不复制）、做底色图
  const paths = [...new Set(shots.map((s) => s.media.path).filter((p): p is string => Boolean(p)))]
  const imported = paths.length ? await ensureExternalAssets(paths) : []
  const byPath = new Map(imported.map((a) => [a.path.replace(/\//g, '\\').toLowerCase(), a] as const))
  for (const s of shots) {
    if (s.media.asset || !s.media.path) continue
    const asset = byPath.get(s.media.path.replace(/\//g, '\\').toLowerCase())
    if (!asset) errors.push(`第 ${s.no} 个镜头的「${s.media.name}」导入失败（${useEditor.getState().status || '文件读不了'}）`)
    else if (asset.kind !== 'image' && asset.kind !== 'video') errors.push(`第 ${s.no} 个镜头的「${s.media.name}」不是图片 / 视频`)
    else s.media.asset = asset
  }
  if (errors.length) return fail(`${errors.length} 个素材没导进来，时间线没动`, { 问题: errors.slice(0, 30) })
  let bgAsset: Asset | undefined
  if (background !== 'none') {
    const made = await backgroundImage(background, W, H, fps)
    if (!made.asset) return fail(`底色没做出来：${made.error ?? '未知原因'}（可以传 background:"none" 先不要底色）`)
    bgAsset = made.asset
  }

  // ⑦ 改时间线：先删上一次的，再建 底色 → 画面 → 变换 → 弹出 四条轨（新建的轨在画面组最上面，后建的在上）
  const project = useEditor.getState().project
  const timeline = getTimeline(project, tl0.id)
  const prev = ownedIds(timeline)
  const stripped = stripOwned(timeline, prev.ids)
  let tracks = stripped.tracks
  let clips = stripped.clips
  let assets = project.assets
  const transformAsset = ensureEffectAsset(assets, TRANSFORM_ID, fps)
  if (transformAsset) assets = transformAsset.assets
  const popAsset = ensureEffectAsset(assets, POP_ID, fps)
  if (popAsset) assets = popAsset.assets
  const transformDef = effectAssetById(TRANSFORM_ID)
  const popDef = effectAssetById(POP_ID)
  if (!transformAsset || !transformDef) return fail('预览引擎里没有「变换」效果（fx-transform）：程序版本不对，重装一下')
  const runId = createId('meme')
  const newTrack = (): string => {
    const made = insertTrackOfKind(tracks, 'video')
    tracks = made.tracks
    return made.track.id
  }
  const bgTrack = bgAsset ? newTrack() : ''
  const picTrack = newTrack()
  const fxTrack = newTrack()
  const anyPop = Boolean(popAsset && popDef) && shots.some((s) => s.pop)
  const popTrack = anyPop ? newTrack() : ''
  const added: Clip[] = []
  let bgClipId = ''
  if (bgAsset) {
    const bg: Clip = {
      id: createId('clip'),
      assetId: bgAsset.id,
      trackId: bgTrack,
      startFrame: F0,
      inFrame: 0,
      outFrame: F1 - F0,
      volume: 1,
      opacity: 1,
      hasVideo: true,
      hasAudio: false
    }
    added.push(bg)
    bgClipId = bg.id
  }
  const fxClip = (asset: Asset, def: NonNullable<ReturnType<typeof effectAssetById>>, trackId: string, start: number, len: number, values: Record<string, string | number | boolean>): Clip => ({
    id: createId('clip'),
    assetId: asset.id,
    trackId,
    startFrame: start,
    inFrame: 0,
    outFrame: len,
    volume: 1,
    opacity: 1,
    hasVideo: true,
    hasAudio: false,
    effect: { id: def.id, durationFrames: len, params: compactEffectParams(def, values) }
  })
  let loops = 0
  const firstClipOf: string[] = []
  for (const s of shots) {
    const asset = s.media.asset as Asset
    const span = s.end - s.start
    // 视频 / 动画比镜头短：接着循环（每一遍是一段，各自一条变换，只有第一遍弹）
    const media = asset.kind === 'video' ? Math.max(1, asset.durationFrames || Math.round(asset.durationSec * fps)) : span
    let pos = s.start
    let piece = 0
    while (pos < s.end) {
      const len = Math.min(media, s.end - pos)
      const pic: Clip = {
        id: createId('clip'),
        assetId: asset.id,
        trackId: picTrack,
        startFrame: pos,
        inFrame: 0,
        outFrame: len,
        volume: 1,
        opacity: 1,
        hasVideo: true,
        hasAudio: s.sound && asset.hasAudio
      }
      added.push(pic)
      if (piece === 0) firstClipOf.push(pic.id)
      const marks = { memeRun: runId, memeClip: pic.id, ...(bgClipId ? { memeBg: bgClipId } : {}) }
      added.push(fxClip(transformAsset.asset, transformDef, fxTrack, pos, len, { scale: r2(s.size), x: r2(s.x), y: r2(s.y), ...marks }))
      if (piece === 0 && s.pop && popAsset && popDef && len >= Math.round(0.3 * fps)) {
        added.push(fxClip(popAsset.asset, popDef, popTrack, pos, len, { amount: 0.55, inSec: 0.22, outSec: 0, ...marks }))
      }
      pos += len
      piece += 1
    }
    if (piece > 1) {
      loops += 1
      notes.push(`第 ${s.no} 个镜头的「${asset.name}」只有 ${r2(media / fps)} 秒，比镜头短，循环了 ${piece} 遍`)
    }
  }
  clips = [...clips, ...added]
  useEditor.setState({ project: { ...mapTimeline(project, timeline.id, (item) => syncTimelineTracks({ ...item, tracks, clips })), assets } })
  useEditor.getState().selectClip(firstClipOf[0] ?? null)

  // ⑧ 报告：被盖住的画面、字幕、抓帧时间点
  const finalTl = getTimeline(useEditor.getState().project, timeline.id)
  const mine = new Set(added.map((c) => c.id))
  const covered = finalTl.clips.filter((c) => {
    if (mine.has(c.id) || c.hidden || !c.hasVideo || c.effect) return false
    const track = finalTl.tracks.find((t) => t.id === c.trackId)
    const asset = assetOf(useEditor.getState().project, c)
    return Boolean(track && (track.kind === 'video' || track.kind === 'mixed') && asset && (asset.kind === 'video' || asset.kind === 'image') && c.startFrame < F1 && F0 < clipEndFrame(c))
  })
  if (covered.length && bgAsset) notes.push(`时间线上原来还有 ${covered.length} 段画面压在底色下面，看不到了（不要的话删掉）`)
  const subtitleTracks = new Set(finalTl.tracks.filter((t) => t.kind === 'subtitle').map((t) => t.id))
  const hasSubs = finalTl.clips.some((c) => subtitleTracks.has(c.trackId) && !c.hidden)
  const voiceWithWords = voices.find((c) => Boolean(assetOf(project0, c)?.transcript?.words.length))
  const capture = shots
    .slice(0, 6)
    .map((s) => r2(Math.min(s.end - 1, s.start + Math.min(Math.round(0.5 * fps), Math.round((s.end - s.start) / 2))) / fps))
  previewLog.info('agent', '表情包剪辑落地', { shots: shots.length, clips: added.length, loops, replaced: prev.runs, bg: background, sec: r2(totalSec) })
  return json({
    ok: true,
    message: `${prev.runs ? '表情包剪辑重做了（上一次放的已删掉）' : '表情包剪辑做好了'}：${shots.length} 个镜头铺满 ${r2(totalSec)} 秒口播`,
    ...summary,
    方案: plan.slice(0, 120),
    ...(plan.length > 120 ? { 省略: `后面还有 ${plan.length - 120} 个镜头` } : {}),
    轨道: `底色 / 画面 / 变换 / 弹出各一条新的画面轨（在原有画面轨上面）`,
    ...(hasSubs
      ? {}
      : { 字幕: `还没有字幕：add_subtitles_from_transcript${voiceWithWords ? `({ clipId:"${voiceWithWords.id}" })` : ''} 落字幕（字幕在画面下方，表情包已经往上让了一点）` }),
    抓帧: { timesSec: [...new Set(capture)], 看什么: '表情包是不是完整、居中偏上、没被字幕压住；配图清不清楚；底色和素材的白边接得自然不自然' },
    改法: '整段重做：再调 make_meme_edit（传完整的 shots，上一次放的会先删掉）；撤掉：mode:"remove"',
    ...(notes.length ? { 提醒: notes.slice(0, 20) } : {})
  })
}

/** agentTools 分派进来：不是这组工具返回 null */
export async function runMemeTool(name: string, args: Raw): Promise<AgentToolResult | null> {
  if (!MEME_TOOL_NAMES.has(name)) return null
  try {
    return name === 'list_external_assets' ? await listTool(args) : await makeTool(args)
  } catch (error) {
    previewLog.warn('agent', name === 'list_external_assets' ? '列外部资产失败' : '表情包剪辑失败', { message: errText(error) })
    return fail(`${name === 'list_external_assets' ? '外部资产没列出来' : '表情包剪辑没做成'}：${errText(error)}`)
  }
}
