/**
 * 对话里的「用收藏的内容剪辑 / 包装」。
 *
 * 什么时候附 <favorites>（收藏清单 + 怎么用）：
 * - 用户在要求里提到「收藏」（用收藏的动效、按我收藏的效果包装…），以最近一次提到收藏的那条为准（「这次别用收藏」就关掉）；
 * - 对话里没提，但「设置 → AI 剪辑 → AI 剪辑偏好 · 优先用收藏的内容」开着（ai.preferFavorites）。
 * 附在每轮消息末尾，不进 system 段：收藏一变不会让整段历史的前缀缓存失效；没开也没提时一个字都不附（大多数对话和收藏无关）。
 *
 * 清单分八类：动效、视频效果、转场、贴纸动画、字幕效果、音效、配乐、外部素材（外部资产里的视频 / 图像 / GIF…）。
 * 音效标上类别（转场嗖声、弹出出现…）：剪辑风格放的音效会由 add_sfx 自动换成收藏里同类的（favoritePicks.ts），模型知道每个收藏是哪一类，
 * 自己配音效时也好挑。比例：大约六成来自收藏、四成按需补别的，不是硬指标 —— 收藏常常不够做完整的一条片子，不够就照常补，不留空。
 * 另有 list_favorites 工具：拿完整清单（外部资产带上能直接 import_media 的绝对路径）。
 */
import {
  TRANSITION_ASSETS,
  allEffectAssets,
  allStickerAssets
} from '@kb/preview-engine'
import type { AgentChatMessage } from '../../../shared/agentChat'
import { enabledMotionAssets } from './motionAccess'
import { EXTERNAL_ASSET_TABS, EXTERNAL_AUDIO_ROLE, externalTabOfRel, type ExternalAssetTab } from '../../../shared/externalAssets'
import { FREE_MUSIC_PREFIX } from '../../../shared/freeMusic'
import { FREE_SFX_PREFIX } from '../../../shared/freeSfx'
import { useFavorites } from '../store/favoriteStore'
import { useSfx } from '../store/sfxStore'
import { useSfxPresets } from '../store/sfxPresetStore'
import type { AgentToolResult } from './agentTools'
import { favoriteSfxList, favoriteSfxRoleLabels, favoritesReason, favoritesSettingOn, setChatFavoritesVerdict } from './favoritePicks'
import { freeMusicName, freeMusicNow } from './freeMusic'
import { freeSfxName, freeSfxNow } from './freeSfx'
import { favoriteMusicTracks } from './musicChannel'
import { SFX_ASSETS } from './sfxCatalog'
import { sfxRoleLabel } from '../../../shared/sfxChannel'

export const FAVORITE_TOOL_NAMES: ReadonlySet<string> = new Set(['list_favorites'])

/** 提示词里每类最多列多少个（再多就让模型用 list_favorites 去取） */
const PROMPT_PER_SCOPE = 40

/** 提示词 / list_favorites 里分的类（音效、配乐从「音效」收藏和外部资产收藏里拆出来，剩下的外部资产算「外部素材」） */
type FavoriteKind = 'motion' | 'effect' | 'transition' | 'sticker' | 'subtitle' | 'sfx' | 'music' | 'external'

const KIND_LABEL: Record<FavoriteKind, string> = {
  motion: '动效',
  effect: '视频效果',
  transition: '转场',
  sticker: '贴纸动画',
  subtitle: '字幕效果',
  sfx: '音效',
  music: '配乐',
  external: '外部素材'
}
/**
 * 列的顺序：包装用得最多的在前。
 * 封面模板的收藏不在这里列：它只在做封面时有用，由自动封面（auto_cover 的 plan）按比例给出，见 coverAuto.ts
 */
const KIND_ORDER: FavoriteKind[] = ['motion', 'effect', 'transition', 'sticker', 'subtitle', 'sfx', 'music', 'external']
/** 每类用哪个工具落地 */
const KIND_TOOL: Record<FavoriteKind, string> = {
  motion: 'add_motion',
  effect: 'add_effect / add_color',
  transition: 'add_transition',
  sticker: 'add_sticker',
  subtitle: 'style_subtitles',
  sfx: 'add_sfx 直接传 id（不受音效渠道限制）',
  music: 'add_music_bed 的 track 传 id（不受配乐渠道限制）',
  external: 'import_media（路径用 list_favorites 拿）→ place_asset'
}

/** 一条消息里是不是要求用收藏（「不用收藏」「别用收藏的」这类否定算 false；没提收藏是 null） */
function mentionsFavorites(text: string): boolean | null {
  if (!/收藏/.test(text)) return null
  if (/(不要|不用|别|无需|不必|不需要|先别)[^，。,.！!？?\n]{0,6}收藏/.test(text)) return false
  return true
}

/** 对话里用户最近一次对「用收藏」的明确说法（null = 没提过收藏） */
export function favoritesVerdict(messages: readonly AgentChatMessage[]): boolean | null {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const message = messages[i]
    if (message.role !== 'user' || typeof message.content !== 'string') continue
    const verdict = mentionsFavorites(message.content)
    if (verdict !== null) return verdict
  }
  return null
}

/** 这次对话要不要用收藏：对话里说了听对话（后面说了「不用收藏了」就关掉），没说看设置里的 AI 剪辑偏好 */
export function wantsFavorites(messages: readonly AgentChatMessage[]): boolean {
  return favoritesVerdict(messages) ?? favoritesSettingOn()
}

type FavoriteItem = { id: string; name: string; /** 音效的类别 */ role?: string }

const stem = (rel: string): string => (rel.split('/').pop() ?? rel).replace(/\.[^.]+$/, '')

/** 外部资产收藏按切换项拆：音效 / 音乐 归到音效 / 配乐，其余算外部素材 */
function externalRels(kind: 'sfx' | 'music' | 'external'): string[] {
  return useFavorites.getState().lists.external.filter((rel) => {
    const tab = externalTabOfRel(rel)
    if (kind === 'sfx') return tab === '音效'
    if (kind === 'music') return tab === '音乐'
    return tab !== '音效' && tab !== '音乐'
  })
}

/** 收藏的 id → 名字（清单里已经没有的跳过；音效、配乐、外部素材读不到清单时用文件名，不丢） */
function favoriteItems(kind: FavoriteKind): FavoriteItem[] {
  const lists = useFavorites.getState().lists
  if (kind === 'external') return externalRels('external').map((rel) => ({ id: rel, name: stem(rel) }))
  if (kind === 'music') {
    const free = freeMusicNow()
    const freeIds = lists.sfx.filter((id) => id.startsWith(FREE_MUSIC_PREFIX))
    const items: FavoriteItem[] = freeIds.map((id) => {
      const rel = id.slice(FREE_MUSIC_PREFIX.length)
      const file = free?.files.find((item) => item.rel === rel)
      return { id, name: file ? freeMusicName(file) : stem(rel) }
    })
    for (const rel of externalRels('music')) items.push({ id: `ext:${rel}`, name: stem(rel) })
    return items
  }
  if (kind === 'sfx') {
    const names = new Map<string, string>()
    for (const item of SFX_ASSETS) names.set(item.id, item.name)
    for (const preset of useSfxPresets.getState().presets) names.set(preset.id, preset.name)
    for (const item of useSfx.getState().items) names.set(item.id, item.name)
    const free = freeSfxNow()
    const items: FavoriteItem[] = []
    for (const id of lists.sfx) {
      if (id.startsWith(FREE_MUSIC_PREFIX)) continue
      if (id.startsWith(FREE_SFX_PREFIX)) {
        const rel = id.slice(FREE_SFX_PREFIX.length)
        const file = free?.files.find((item) => item.rel === rel)
        items.push({ id, name: file ? freeSfxName(file) : stem(rel) })
        continue
      }
      const name = names.get(id)
      if (name) items.push({ id, name })
    }
    for (const rel of externalRels('sfx')) items.push({ id: `ext:${rel}`, name: stem(rel) })
    const roles = favoriteSfxRoleLabels(items.map((item) => item.id))
    return items.map((item) => (roles.has(item.id) ? { ...item, role: roles.get(item.id) } : item))
  }
  const ids = lists[kind] ?? []
  if (!ids.length) return []
  if (kind === 'subtitle') {
    // 字幕效果：style:<id> / anim:<id>
    return ids.map((id) => ({ id, name: id.replace(/^style:/, '字幕样式 ').replace(/^anim:/, '字幕动画 ') }))
  }
  const names = new Map<string, string>()
  if (kind === 'motion') for (const item of enabledMotionAssets()) names.set(item.id, item.name)
  else if (kind === 'effect') for (const item of allEffectAssets()) names.set(item.id, item.name)
  else if (kind === 'transition') for (const item of TRANSITION_ASSETS) names.set(item.id, item.name)
  else for (const item of allStickerAssets()) names.set(item.id, item.name)
  return ids.filter((id) => names.has(id)).map((id) => ({ id, name: names.get(id) as string }))
}

/** 附在消息末尾的 <favorites> 段；不用收藏就是空串。顺带把对话里的说法交给工具层（favoritePicks） */
export function favoritesTailPrompt(messages: readonly AgentChatMessage[]): string {
  const verdict = favoritesVerdict(messages)
  setChatFavoritesVerdict(verdict)
  if (!(verdict ?? favoritesSettingOn())) return ''
  const lines: string[] = []
  let total = 0
  for (const kind of KIND_ORDER) {
    const items = favoriteItems(kind)
    total += items.length
    if (!items.length) {
      lines.push(`- ${KIND_LABEL[kind]}：（没有收藏，按平常的方式挑）`)
      continue
    }
    const shown = items.slice(0, PROMPT_PER_SCOPE).map((item) =>
      kind === 'external' ? item.id : `${item.id} ${item.name}${item.role ? `（${item.role}）` : ''}`
    )
    lines.push(
      `- ${KIND_LABEL[kind]}（${items.length}，用 ${KIND_TOOL[kind]}）：${shown.join('；')}${items.length > shown.length ? `；…还有 ${items.length - shown.length} 个（list_favorites 看全部）` : ''}`
    )
  }
  return [
    '<favorites>',
    `${verdict === true ? '用户要求' : '用户在设置里开了「AI 剪辑偏好 · 优先用收藏的内容」：'}用「收藏」里的内容来剪辑 / 包装这条片子。` +
    '挑动效、视频效果、转场、贴纸动画、字幕效果、音效、配乐、外部素材时**优先从下面的收藏里选**，',
    '整体大约六成来自收藏、四成按片子需要补别的（比例不是硬指标：收藏不够、有的不对题就照常补，不要为了凑比例硬塞不合适的，也不要因为收藏少就不做包装、不配音效）。',
    '用剪辑风格时：风格自己的卡片、版式、字幕照风格来（那就是这个风格的样子，不拿收藏去换）；' +
    '风格放的音效会自动先换成收藏里同一类的，收藏里没有这一类就照常用音效渠道补（add_sfx 结果里「收藏」一项写明了）；配乐也先从收藏的曲子里挑。' +
    '风格之外另加的包装、贴纸、转场再从收藏里挑。',
    '同一个收藏可以在不同段落重复用，但别让整条片子只剩一两种花样。汇报时说一句用了哪些收藏、哪些是另外补的。',
    total ? '' : '（用户一个收藏都还没有：照常包装，并在汇报里提醒可以在各面板卡片上点星标收藏常用的。）',
    ...lines,
    '</favorites>'
  ]
    .filter(Boolean)
    .join('\n')
}

/** list_favorites：完整清单；外部资产带上绝对路径（import_media 直接用），音效带上类别，配乐带上风格 */
async function listFavorites(args: Record<string, unknown>): Promise<AgentToolResult> {
  const askedKind = typeof args.kind === 'string' ? args.kind : ''
  const only = (KIND_ORDER as string[]).includes(askedKind) ? (askedKind as FavoriteKind) : null
  const out: Record<string, unknown> = { ok: true }
  for (const kind of only ? [only] : KIND_ORDER) {
    if (kind === 'sfx') {
      const list = await favoriteSfxList()
      out.sfx = {
        名称: KIND_LABEL.sfx,
        数量: list.length,
        用: KIND_TOOL.sfx,
        items: list.map((item) => ({
          id: item.id,
          name: item.name,
          类别: item.roles.length ? item.roles.map(sfxRoleLabel).join(' / ') : '判不出',
          来源: item.source,
          ...(item.durationSec ? { 时长: Number(item.durationSec.toFixed(2)) } : {})
        }))
      }
      continue
    }
    if (kind === 'music') {
      const tracks = await favoriteMusicTracks()
      out.music = {
        名称: KIND_LABEL.music,
        数量: tracks.length,
        用: KIND_TOOL.music,
        items: tracks.map((track) => ({ id: track.id, name: track.name, 风格: track.styles, ...(track.durationSec ? { 时长: Math.round(track.durationSec) } : {}) }))
      }
      continue
    }
    const items = favoriteItems(kind)
    if (kind !== 'external') {
      out[kind] = { 名称: KIND_LABEL[kind], 数量: items.length, 用: KIND_TOOL[kind], items }
      continue
    }
    // 外部素材：按切换项（视频 / 图像 / 表情包 / GIF / 动画）读一遍目录，换成绝对路径；文件不在了的跳过
    const tabs = new Set<ExternalAssetTab>()
    for (const item of items) {
      const tab = externalTabOfRel(item.id)
      if (tab) tabs.add(tab)
    }
    const byRel = new Map<string, string>()
    for (const tab of EXTERNAL_ASSET_TABS.filter((item) => tabs.has(item))) {
      try {
        const listing = await window.desktop.externalAssetsList(tab)
        const files = [...listing.loose, ...listing.groups.flatMap((group) => [...group.files, ...group.subs.flatMap((sub) => sub.files)])]
        for (const file of files) byRel.set(file.rel, file.path)
      } catch {
        // 读不了这个文件夹：这一类的收藏就拿不到路径，下面会标出来
      }
    }
    out.external = {
      名称: KIND_LABEL.external,
      数量: items.length,
      用: '先 import_media（paths 传这里的 path）导入素材库，再 place_asset 放上时间线',
      items: items.map((item) => {
        const tab = externalTabOfRel(item.id)
        const audioRole = tab ? EXTERNAL_AUDIO_ROLE[tab] : undefined
        return {
          rel: item.id,
          name: item.name,
          path: byRel.get(item.id) ?? null,
          ...(audioRole ? { audioRole } : {}),
          ...(byRel.has(item.id) ? {} : { 说明: '文件不在了' })
        }
      })
    }
  }
  out.规则 =
    `${favoritesReason()}时：包装元素优先从这里挑，大约六成收藏、四成按需补别的（不是硬指标）；` +
    '剪辑风格放的音效 / 配乐会自动先用收藏里同类的，收藏里没有的照常从渠道补，别因为收藏缺某类就不配'
  return { content: JSON.stringify(out) }
}

export async function runFavoriteTool(name: string, args: Record<string, unknown>): Promise<AgentToolResult | null> {
  if (name !== 'list_favorites') return null
  return listFavorites(args)
}
