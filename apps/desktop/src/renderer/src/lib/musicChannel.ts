/**
 * AI 配乐渠道（设置 → AI 剪辑 → 配乐「AI 用哪个配乐渠道」，纯函数和常量见 shared/musicChannel.ts）。
 *
 * - `ai`：照旧（add_music_bed 编曲、generate_music 走 AI 音乐模型），这里不管；
 * - `external` / `free`：现成的曲子。list_music 列出来；add_music_bed 从本渠道里按风格挑一首（或用 track 指定的那首），
 *   铺到配乐轨，按小节适配到要的长度（lib/musicFit.ts）。本渠道没有曲子就报出来，不去别的渠道拿。
 *
 * 曲子的 id：无版权音乐 `freemusic:<rel>`，外部资产 `ext:音乐/<rel>`（和外部资产窗口、收藏同一个相对路径）。
 */
import { getTimeline } from '@kb/project-schema'
import { externalTabOfRel, migrateExternalRel, type ExternalAssetFile, type ExternalAssetListing } from '../../../shared/externalAssets'
import { FREE_MUSIC_PREFIX } from '../../../shared/freeMusic'
import {
  MUSIC_CHANNEL_SHORT,
  musicStyleIdOf,
  musicStyleLabel,
  musicStylesOfText,
  pickChannelTrack, recentMusic,
  type ChannelTrack,
  type MusicChannel
} from '../../../shared/musicChannel'
import { useEditor } from '../store'
import { useFavorites } from '../store/favoriteStore'
import { useSettings, type AiEditSettings } from '../store/settingsStore'
import { favoritesPreferred, favoritesReason } from './favoritePrefs'
import { freeMusicName, formatMusicDuration, loadFreeMusic } from './freeMusic'
import { fitMusicClip } from './musicFit'

export const EXTERNAL_MUSIC_PREFIX = 'ext:'

export function currentMusicChannel(): MusicChannel {
  return useSettings.getState().ai.musicChannel
}

/** 报给模型的「当前配乐渠道」一句话（环境探测、能力清单、系统提示词共用） */
export function musicChannelText(ai: Pick<AiEditSettings, 'musicChannel' | 'musicSource' | 'musicRollMethod'>): string {
  if (ai.musicChannel === 'free') return '无版权音乐（随包 CC0 曲库）：add_music_bed 从里面按风格挑曲子，list_music 可先看；不要用 generate_music'
  if (ai.musicChannel === 'external') return '外部资产音乐（外部资产\\音乐 里用户放的曲子）：add_music_bed 从里面按风格挑曲子，list_music 可先看；不要用 generate_music'
  return ai.musicSource === 'model'
    ? 'AI 生成 · AI 音乐模型（generate_music，要装模型、要显存）'
    : `AI 生成 · 钢琴卷帘编曲（add_music_bed，${ai.musicRollMethod === 'compose' ? 'AI 逐音编曲' : '风格模板'}；不要用 generate_music）`
}

export type ChannelMusic = ChannelTrack & {
  path: string
  description?: string
  category: string
  /** 风格是从文件名 / 文件夹名猜的（外部资产），不是曲库标好的 */
  guessed?: boolean
}

export type ChannelMusicListing = { channel: MusicChannel; dir: string; tracks: ChannelMusic[]; error?: string }

function stemOf(name: string): string {
  return name.replace(/\.[^.]+$/, '')
}

function externalFiles(listing: ExternalAssetListing): ExternalAssetFile[] {
  return [...listing.loose, ...listing.groups.flatMap((group) => [...group.files, ...group.subs.flatMap((sub) => sub.files)])]
}

/**
 * 一个渠道里的全部曲子。外部资产每次都重读（用户随时往 外部资产\音乐 里放曲子），无版权音乐读缓存。
 * 读不了不抛：原因放进 error。
 */
export async function channelMusic(channel: MusicChannel): Promise<ChannelMusicListing> {
  if (channel === 'free') {
    try {
      const listing = await loadFreeMusic()
      return {
        channel,
        dir: listing.dir,
        tracks: listing.files.map((file) => {
          const name = freeMusicName(file)
          const styles = file.styles?.length ? file.styles : musicStylesOfText(`${file.category} ${name} ${file.description ?? ''}`)
          return {
            id: file.id,
            name,
            path: file.path,
            category: file.category,
            styles,
            ...(file.durationSec ? { durationSec: file.durationSec } : {}),
            ...(file.description ? { description: file.description } : {}),
            ...(file.styles?.length ? {} : { guessed: true })
          }
        }),
        ...(listing.error ? { error: listing.error } : {})
      }
    } catch (error) {
      return { channel, dir: '', tracks: [], error: error instanceof Error ? error.message : String(error) }
    }
  }
  if (channel === 'external') {
    try {
      const listing = await window.desktop.externalAssetsList('音乐')
      return {
        channel,
        dir: listing.dir,
        tracks: externalFiles(listing).map((file) => {
          const name = file.title || stemOf(file.name)
          const category = file.rel.split('/').slice(1, -1).join(' › ') || '未分类'
          return {
            id: `${EXTERNAL_MUSIC_PREFIX}${file.rel}`,
            name,
            path: file.path,
            category,
            styles: musicStylesOfText(`${file.rel} ${file.title ?? ''} ${file.description ?? ''}`),
            ...(file.description ? { description: file.description } : {}),
            guessed: true
          }
        }),
        ...(listing.error ? { error: listing.error } : {})
      }
    } catch (error) {
      return { channel, dir: '', tracks: [], error: error instanceof Error ? error.message : String(error) }
    }
  }
  return { channel, dir: '', tracks: [] }
}

/** 这首曲子的 id 属于哪个渠道（认不出返回 null） */
export function musicIdChannel(id: string): MusicChannel | null {
  if (id.startsWith(FREE_MUSIC_PREFIX)) return 'free'
  if (id.startsWith(EXTERNAL_MUSIC_PREFIX)) return 'external'
  return null
}

function normId(id: string): string {
  if (id.startsWith(EXTERNAL_MUSIC_PREFIX)) return `${EXTERNAL_MUSIC_PREFIX}${migrateExternalRel(id.slice(EXTERNAL_MUSIC_PREFIX.length).replace(/\\/g, '/'))}`.toLowerCase()
  return id.replace(/\\/g, '/').toLowerCase()
}

/** 文字检索：空格隔开的词都要出现在名称 / 描述 / 分类 / 相对路径里 */
function textMatch(track: ChannelMusic, query: string): boolean {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!terms.length) return true
  const hay = `${track.name} ${track.description ?? ''} ${track.category} ${track.id} ${track.styles.map(musicStyleLabel).join(' ')}`.toLowerCase()
  return terms.every((term) => hay.includes(term))
}

/** 给模型看的一行 */
function brief(track: ChannelMusic): Record<string, unknown> {
  return {
    id: track.id,
    名称: track.name,
    ...(track.description ? { 描述: track.description } : {}),
    分类: track.category,
    风格: track.styles.length ? track.styles.map((id) => `${id} ${musicStyleLabel(id)}`).join(' / ') : '看不出（文件名里没有风格词）',
    ...(track.durationSec ? { 时长: formatMusicDuration(track.durationSec) } : {})
  }
}

type Raw = Record<string, unknown>
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')

/** 对话工具 list_music：列当前配乐渠道里的现成曲子 */
export async function listMusicTool(args: Raw): Promise<Record<string, unknown>> {
  const channel = currentMusicChannel()
  if (channel === 'ai') {
    return {
      ok: true,
      渠道: MUSIC_CHANNEL_SHORT.ai,
      曲子: [],
      message:
        '当前配乐渠道是「AI 生成」：没有现成曲子，配乐用 add_music_bed（钢琴卷帘编曲）或 generate_music（AI 音乐模型，要人声时）。' +
        '用户要用无版权音乐 / 外部资产音乐时，先 configure_settings 把 musicChannel 改过去（只在用户要求时改）。'
    }
  }
  const listing = await channelMusic(channel)
  const query = str(args.query)
  const styleText = str(args.style)
  const style = musicStyleIdOf(styleText)
  const category = str(args.category)
  const limit = Math.min(200, Math.max(1, Math.round(Number(args.limit) || 30)))
  let hit = listing.tracks.filter((track) => textMatch(track, query))
  if (category) hit = hit.filter((track) => track.category.includes(category))
  if (style) hit = hit.filter((track) => track.styles.includes(style))
  else if (styleText) hit = hit.filter((track) => textMatch(track, styleText))
  const categories = [...new Set(listing.tracks.map((track) => track.category))]
  return {
    ok: listing.tracks.length > 0,
    渠道: MUSIC_CHANNEL_SHORT[channel],
    共: listing.tracks.length,
    命中: hit.length,
    分类: categories,
    曲子: hit.slice(0, limit).map(brief),
    ...(hit.length > limit ? { 提示: `只列了前 ${limit} 首，给 query / style / category 缩小范围，或加大 limit` } : {}),
    ...(listing.error ? { 读取问题: listing.error } : {}),
    message: listing.tracks.length
      ? `用哪首就把 id 传给 add_music_bed 的 track；不传 track 时 add_music_bed 按 style 在这个渠道里自己挑。${channel === 'external' ? '外部资产的风格是从文件名和文件夹名猜的，拿不准就看名称。' : ''}`
      : channel === 'external'
        ? `外部资产「音乐」文件夹（${listing.dir || '外部资产\\音乐'}）里还没有曲子：请用户放进去，或在设置里换配乐渠道。不会去别的渠道拿。`
        : `无版权音乐曲库读不到${listing.error ? `（${listing.error}）` : ''}。不会去别的渠道拿。`
  }
}

/** 这条时间线上配乐轨已经用了哪些文件（分段配乐时每段换一首） */
function usedMusicPaths(): Set<string> {
  const state = useEditor.getState()
  const tl = getTimeline(state.project)
  const musicTracks = new Set(tl.tracks.filter((t) => t.role === 'music').map((t) => t.id))
  const out = new Set<string>()
  for (const clip of tl.clips) {
    if (!musicTracks.has(clip.trackId)) continue
    const asset = state.project.assets.find((a) => a.id === clip.assetId)
    const path = asset?.musicFit?.sourcePath ?? asset?.path
    if (path) out.add(path.replace(/\//g, '\\').toLowerCase())
  }
  return out
}


export type ChannelBedDeps = {
  importAndPlaceAudio: (
    path: string,
    fps: number,
    args: Record<string, unknown>,
    what: string,
    origin: 'music',
    placeOptions?: { fit?: 'full' | 'shrink' | 'none' }
  ) => Promise<Record<string, unknown>>
}

type BedCtx = { startSec: number; durationSec: number; volume: number; narration: boolean; style: string }

// ── 收藏的曲子（AI 剪辑偏好「优先用收藏的内容」，见 favoritePicks.ts） ──

/** 这首曲子是不是用户收藏的（无版权音乐页的星标 `freemusic:<rel>`，外部资产「音乐」页的星标 `<rel>`） */
export function isFavoriteMusic(id: string): boolean {
  const lists = useFavorites.getState().lists
  if (id.startsWith(EXTERNAL_MUSIC_PREFIX)) {
    const key = normId(id)
    return lists.external.some((rel) => normId(`${EXTERNAL_MUSIC_PREFIX}${rel}`) === key)
  }
  const key = normId(id)
  return lists.sfx.some((item) => item.startsWith(FREE_MUSIC_PREFIX) && normId(item) === key)
}

/** 收藏的曲子（最近收藏的在前），两个渠道的都算；清单里已经没有的跳过 */
export async function favoriteMusicTracks(): Promise<ChannelMusic[]> {
  const lists = useFavorites.getState().lists
  const free = lists.sfx.filter((id) => id.startsWith(FREE_MUSIC_PREFIX))
  const external = lists.external.filter((rel) => externalTabOfRel(rel) === '音乐').map((rel) => `${EXTERNAL_MUSIC_PREFIX}${rel}`)
  const out: ChannelMusic[] = []
  for (const [channel, ids] of [
    ['free', free],
    ['external', external]
  ] as const) {
    if (!ids.length) continue
    const listing = await channelMusic(channel)
    const byId = new Map(listing.tracks.map((track) => [normId(track.id), track] as const))
    for (const id of ids) {
      const track = byId.get(normId(id))
      if (track) out.push(track)
    }
  }
  return out
}

/**
 * 从收藏的曲子里挑一首铺上去（没给 track、要用收藏时；三个配乐渠道下都先走这里）。
 * 收藏里一首曲子都没有返回 null，调用方照渠道原来的做法配；挑中了就不再看渠道（收藏的曲子是用户自己挑的）。
 */
export async function placeFavoriteMusic(args: Raw, ctx: BedCtx, deps: ChannelBedDeps): Promise<Record<string, unknown> | null> {
  if (!favoritesPreferred() || str(args.track)) return null
  const favorites = await favoriteMusicTracks()
  if (!favorites.length) return null
  const styleId = musicStyleIdOf(ctx.style)
  const used = usedMusicPaths()
  const pick = pickChannelTrack(favorites, {
    style: styleId || undefined,
    durationSec: ctx.durationSec,
    seed: `${str(args.title) || str(args.topic)}|${ctx.startSec.toFixed(1)}|${ctx.durationSec.toFixed(1)}`,
    avoid: favorites.filter((track) => used.has(track.path.replace(/\//g, '\\').toLowerCase())).map((track) => track.id)
  })
  if (!pick) return null
  const channel = musicIdChannel(pick.track.id) === 'external' ? 'external' : 'free'
  const notes = [
    `${favoritesReason()}：从收藏的 ${favorites.length} 首曲子里挑了「${pick.track.name}」` +
    (styleId && !pick.styleMatched ? `（收藏里没有标成「${musicStyleLabel(styleId)}」风格的，挑了最接近的一首）` : '')
  ]
  return placeTrack(channel, pick.track, notes, ctx, deps, args, '收藏')
}

/**
 * add_music_bed 在「外部资产音乐」「无版权音乐」渠道下的做法：挑一首现成的曲子铺到 [startSec, startSec + durationSec]，
 * 按小节适配到这段长度。编曲参数（method / chords / bpm / drums / instruments / bank）用不上，写进提醒。
 * 要用收藏时先从收藏的曲子里挑（placeFavoriteMusic），收藏里没有曲子再按渠道挑。
 */
export async function placeChannelMusic(
  channel: Exclude<MusicChannel, 'ai'>,
  args: Raw,
  ctx: BedCtx,
  deps: ChannelBedDeps
): Promise<Record<string, unknown>> {
  const label = MUSIC_CHANNEL_SHORT[channel]
  const notes: string[] = []
  const ignored = ['method', 'chords', 'bpm', 'key', 'drums', 'instruments', 'bank', 'intensity', 'ending'].filter((key) => args[key] !== undefined)
  if (ignored.length) notes.push(`配乐渠道是「${label}」：用的是现成曲子，编曲参数 ${ignored.join(' / ')} 不起作用`)
  const favorite = await placeFavoriteMusic(args, ctx, deps)
  if (favorite) {
    if (ignored.length) favorite.提醒 = [...notes, ...((favorite.提醒 as string[] | undefined) ?? [])]
    return favorite
  }
  if (favoritesPreferred() && !str(args.track)) notes.push(`${favoritesReason()}，但收藏里没有曲子：按「${label}」渠道挑了一首`)
  const listing = await channelMusic(channel)
  const gap = (what: string): Record<string, unknown> => ({
    ok: false,
    渠道: label,
    配乐渠道缺口: { 渠道: label, 缺: what, 说明: '没有从别的渠道补：用户在设置里选了只用这个渠道' },
    message: `配乐渠道「${label}」${what}，这段没配乐。${channel === 'external' ? '请用户往 外部资产\\音乐 里放曲子，' : ''}或在「设置 → AI 剪辑 → 配乐」换渠道（不会自动去别的渠道拿）。`
  })

  let chosen: ChannelMusic | null = null
  let styleNote = ''
  const wanted = str(args.track)
  if (wanted) {
    const owner = musicIdChannel(wanted)
    if (owner && owner !== channel) {
      // 收藏的曲子是用户自己挑的：点名收藏的那首时不受渠道限制
      if (isFavoriteMusic(wanted)) {
        const other = await channelMusic(owner)
        const key = normId(wanted)
        const hit = other.tracks.find((track) => normId(track.id) === key)
        if (hit) return placeTrack(owner === 'external' ? 'external' : 'free', hit, [...notes, `「${hit.name}」是收藏的曲子，不受配乐渠道限制`], ctx, deps, args, '收藏')
      }
      return {
        ok: false,
        渠道: label,
        message: `「${wanted}」是${MUSIC_CHANNEL_SHORT[owner]}渠道的曲子，当前配乐渠道是「${label}」，一条片子只用一个渠道。用 list_music 看这个渠道的曲子；用户要换渠道时先 configure_settings 改 musicChannel。`
      }
    }
    if (!listing.tracks.length) return gap(channel === 'external' ? `里还没有曲子（${listing.dir || '外部资产\\音乐'}）` : `读不到曲子${listing.error ? `（${listing.error}）` : ''}`)
    const key = normId(wanted)
    chosen = listing.tracks.find((track) => normId(track.id) === key) ?? listing.tracks.find((track) => track.name === wanted) ?? null
    if (!chosen) return { ok: false, 渠道: label, message: `「${label}」里找不到「${wanted}」：用 list_music 查 id（id 原样传）` }
  } else {
    if (!listing.tracks.length) return gap(channel === 'external' ? `里还没有曲子（${listing.dir || '外部资产\\音乐'}）` : `读不到曲子${listing.error ? `（${listing.error}）` : ''}`)
    const styleId = musicStyleIdOf(ctx.style)
    // 认不出的风格词当关键词在名称 / 描述里找
    const pool = !styleId && ctx.style ? listing.tracks.filter((track) => textMatch(track, ctx.style)) : listing.tracks
    if (!styleId && ctx.style && !pool.length) styleNote = `「${label}」里没有和「${ctx.style}」对得上的曲子，按片长挑了一首`
    const used = usedMusicPaths()
    const avoid = listing.tracks.filter((track) => used.has(track.path.replace(/\//g, '\\').toLowerCase())).map((track) => track.id)
    const pick = pickChannelTrack(pool.length ? pool : listing.tracks, {
      style: styleId || undefined,
      durationSec: ctx.durationSec,
      seed: `${str(args.title) || str(args.topic)}|${ctx.startSec.toFixed(1)}|${ctx.durationSec.toFixed(1)}`,
      avoid, recent: args.editor2Rotate === true ? recentMusic(channel) : undefined
    })
    if (!pick) return gap('没有能用的曲子')
    chosen = pick.track
    if (styleId && !pick.styleMatched) styleNote = `「${label}」里没有标成「${musicStyleLabel(styleId)}」风格的曲子，挑了风格最接近的一首（不会去别的渠道拿）`
  }
  if (styleNote) notes.push(styleNote)
  const result = await placeTrack(channel, chosen, notes, ctx, deps, args)
  if (result.ok === true && !wanted && args.editor2Rotate === true) recentMusic(channel, chosen)
  return result
}

/** 把挑好的一首铺到配乐轨，按小节适配到这段长度（渠道挑的、收藏挑的都走这里） */
async function placeTrack(
  channel: Exclude<MusicChannel, 'ai'>,
  chosen: ChannelMusic,
  notes: string[],
  ctx: BedCtx,
  deps: ChannelBedDeps,
  args: Raw,
  source?: '收藏'
): Promise<Record<string, unknown>> {
  const label = source ? `收藏 · ${MUSIC_CHANNEL_SHORT[channel]}` : MUSIC_CHANNEL_SHORT[channel]
  const state = useEditor.getState()
  const fps = Math.max(1, state.project.fps)
  const startFrame = Math.round(ctx.startSec * fps)
  const endFrame = Math.round((ctx.startSec + ctx.durationSec) * fps)
  state.setStatus(`正在铺配乐「${chosen.name}」（${label}）…`)
  const placed = await deps.importAndPlaceAudio(chosen.path, fps, { startFrame, volume: ctx.volume, ...(str(args.trackId) ? { trackId: str(args.trackId) } : {}) }, '配乐', 'music', { fit: 'none' })
  if (placed.ok === false || typeof placed.clipId !== 'string') {
    return { ok: false, 渠道: label, 曲子: brief(chosen), message: String(placed.message ?? '放上时间线失败') }
  }
  const fitted = await fitMusicClip(placed.clipId, { startFrame, endFrame, allowExtend: true })
  if (!fitted.ok) notes.push(`没适配到这段长度：${fitted.message}`)
  const tl = getTimeline(useEditor.getState().project)
  const clipId = fitted.clipId ?? placed.clipId
  const musicTracks = new Set(tl.tracks.filter((t) => t.role === 'music').map((t) => t.id))
  const others = tl.clips.filter(
    (c) => musicTracks.has(c.trackId) && c.id !== clipId && c.startFrame < endFrame && c.startFrame + (c.outFrame - c.inFrame) > startFrame
  ).length
  if (others) notes.push(`配乐轨上这段时间里还有 ${others} 段别的配乐，会叠在一起——不要的删掉（read_timeline 看 clipId）`)
  if (ctx.narration) notes.push(`有旁白：音量给了 ${ctx.volume}（压在人声下面，可在「设置 → AI 剪辑 → 配乐」里改）`)
  if (channel === 'external') notes.push('外部资产里的曲子版权由用户自己负责，商用前要确认授权')
  useEditor.getState().setStatus(`配乐「${chosen.name}」已铺到配乐轨（${label}）`)
  return {
    ok: true,
    渠道: label,
    ...(source ? { 收藏: `用的是收藏的曲子「${chosen.name}」` } : {}),
    message: `已从「${label}」挑了「${chosen.name}」铺到配乐轨（${ctx.startSec.toFixed(1)}–${(ctx.startSec + ctx.durationSec).toFixed(1)} 秒）${fitted.ok && fitted.changed ? '，已按小节适配到这段长度' : ''}`,
    曲子: { ...brief(chosen), 来源路径: chosen.path },
    时间线: { ...placed, clipId },
    ...(fitted.ok ? { 配乐适配: fitted.changed ? fitted.report : fitted.message } : {}),
    音量: ctx.volume,
    ...(notes.length ? { 提醒: notes } : {})
  }
}
