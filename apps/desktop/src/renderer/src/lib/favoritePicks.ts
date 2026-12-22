/**
 * AI 剪辑「优先用收藏的内容」的工具层：音效和配乐（提示词那一层在 favoritesPrompt.ts，开没开 / 组件收藏在 favoritePrefs.ts）。
 *
 * 工具层做的事：
 * - add_sfx（所有剪辑风格、plan_packaging 都经它放音效）：要的是内置 id（whoosh / pop / ding…）时，
 *   先在收藏的音效里找同一类的（类别见 shared/sfxChannel.ts 的 SFX_ROLES），长短也按这个音效点该有的长度挑；
 *   收藏里没有这一类才照常走音效渠道。原来只按提示词「优先挑收藏」，风格工具自己放的音效根本不看收藏，
 *   而模型照提示词改传收藏的 id 时又常被「不是当前渠道的」拒掉，于是用了风格就缺音效（2026-12-11 用户反馈）。
 * - 收藏的音效 / 曲子是用户自己挑的：不受「只用一个音效渠道 / 配乐渠道」的限制，结果里写明「收藏」。
 * - 配乐（musicChannel.ts 的 placeFavoriteMusic）、包装组件（agentPlanTools.ts 的 pickComponent）同样先看收藏。
 */
import { FREE_MUSIC_PREFIX } from '../../../shared/freeMusic'
import { FREE_SFX_PREFIX } from '../../../shared/freeSfx'
import { externalTabOfRel, migrateExternalRel } from '../../../shared/externalAssets'
import {
  SFX_ROLES,
  builtinRoleOfId,
  builtinVariantWords,
  requiresSfxVariant,
  sfxLengthOf,
  sfxRoleLabel,
  type SfxRole
} from '../../../shared/sfxChannel'
import { useFavorites } from '../store/favoriteStore'
import { EXTERNAL_SFX_PREFIX } from './externalSfx'
import { hashString } from './sfx/rng'
import type { SfxEntry } from './sfxCatalog'
import { channelFilesNow, ensureChannelFiles } from './sfxChannel'
import { findSfxEntry } from './sfxPlace'

// 开没开 / 为什么 / 组件收藏：在 favoritePrefs.ts（规划工具引它不会拉进音效渠道）
export { favoriteIdSet, favoritesPreferred, favoritesReason, favoritesSettingOn, isFavoriteComponent, setChatFavoritesVerdict } from './favoritePrefs'

// ── 收藏的音效 ───────────────────────────────────────────────────────

export type FavoriteSfx = {
  id: string
  name: string
  /** 用途类别（和音效渠道同一套 22 类）；判不出是空数组 */
  roles: SfxRole[]
  /** 秒；不知道（合成音效、外部资产没探过）是 0 */
  durationSec: number
  /** 自研音效 / 我的音效 / AI 生成 / 无版权音效 / 外部资产音效 */
  source: string
  entry: SfxEntry
}

/** 收藏里的音效 id（不含无版权音乐的曲子）；外部资产「音效」页的收藏换成 `ext:<rel>` */
function favoriteSfxIds(): string[] {
  const lists = useFavorites.getState().lists
  const out = lists.sfx.filter((id) => !id.startsWith(FREE_MUSIC_PREFIX))
  for (const rel of lists.external) if (externalTabOfRel(rel) === '音效') out.push(`${EXTERNAL_SFX_PREFIX}${rel}`)
  return out
}

/** 这个音效 id 是不是用户收藏的（外部资产按相对路径比，不分大小写） */
export function isFavoriteSfx(id: string): boolean {
  if (!id) return false
  const lists = useFavorites.getState().lists
  if (id.startsWith(EXTERNAL_SFX_PREFIX)) {
    const rel = migrateExternalRel(id.slice(EXTERNAL_SFX_PREFIX.length).trim().replace(/\\/g, '/')).toLowerCase()
    return lists.external.some((item) => item.toLowerCase() === rel)
  }
  return lists.sfx.includes(id)
}

/** 名称 / 描述里的关键词 → 用途类别（AI 生成的文件型音效没有分类，只能这样判） */
function textRoles(text: string): SfxRole[] {
  const hay = text.toLowerCase()
  return SFX_ROLES.filter((role) =>
    role.words.some((word) => (/^[a-z0-9-]+$/.test(word) ? new RegExp(`(^|[^a-z])${word}(s|es)?([^a-z]|$)`).test(hay) : hay.includes(word)))
  ).map((role) => role.id)
}

/** 无版权音效的相对路径第一段就是分类文件夹（= 类别的中文名） */
function freeRelRole(id: string): SfxRole[] {
  const folder = id.slice(FREE_SFX_PREFIX.length).split('/')[0] ?? ''
  const role = SFX_ROLES.find((item) => item.label === folder)?.id
  return role ? [role] : []
}

/**
 * 收藏的音效（最近收藏的在前），每条带类别和时长。清单里已经没有的跳过。
 * 无版权音效 / 外部资产要先读清单（和音效渠道共用缓存，读过一次就快了）。
 */
export async function favoriteSfxList(): Promise<FavoriteSfx[]> {
  const ids = favoriteSfxIds()
  if (!ids.length) return []
  const needFree = ids.some((id) => id.startsWith(FREE_SFX_PREFIX))
  const needExternal = ids.some((id) => id.startsWith(EXTERNAL_SFX_PREFIX))
  const [free, external] = await Promise.all([
    needFree ? ensureChannelFiles('free').catch(() => []) : Promise.resolve([]),
    needExternal ? ensureChannelFiles('external').catch(() => []) : Promise.resolve([])
  ])
  const files = new Map([...free, ...external].map((file) => [file.id.toLowerCase(), file] as const))
  const out: FavoriteSfx[] = []
  for (const id of ids) {
    if (id.startsWith(FREE_SFX_PREFIX) || id.startsWith(EXTERNAL_SFX_PREFIX)) {
      const file = files.get(id.toLowerCase())
      if (!file) continue
      out.push({
        id: file.id,
        name: file.name,
        roles: file.roles,
        durationSec: file.entry.kind === 'file' ? Number(file.entry.item.durationSec) || 0 : 0,
        source: id.startsWith(FREE_SFX_PREFIX) ? '无版权音效' : '外部资产音效',
        entry: file.entry
      })
      continue
    }
    const entry = findSfxEntry(id)
    if (!entry) continue
    if (entry.kind === 'synth') {
      const role = builtinRoleOfId(entry.id, entry.item.category)
      out.push({ id, name: entry.name, roles: role ? [role] : [], durationSec: 0, source: entry.item.builtin ? '自研音效' : '我的音效', entry })
    } else {
      out.push({
        id,
        name: entry.name,
        roles: textRoles(`${entry.name} ${entry.item.prompt}`),
        durationSec: Number(entry.item.durationSec) || 0,
        source: entry.item.family === 'soundfont' ? 'SoundFont 音色' : 'AI 生成',
        entry
      })
    }
  }
  return out
}

/**
 * 同步版（提示词用）：只认已经读过清单的；无版权音效没读过时按相对路径的分类文件夹判类别。
 * 返回 id → 类别名（「转场嗖声」…），判不出的没有这一项。
 */
export function favoriteSfxRoleLabels(ids: readonly string[]): Map<string, string> {
  const known = new Map([...channelFilesNow('free'), ...channelFilesNow('external')].map((file) => [file.id.toLowerCase(), file.roles] as const))
  const out = new Map<string, string>()
  for (const id of ids) {
    let roles: SfxRole[] = known.get(id.toLowerCase()) ?? []
    if (!roles.length && id.startsWith(FREE_SFX_PREFIX)) roles = freeRelRole(id)
    if (!roles.length && !id.startsWith(FREE_SFX_PREFIX) && !id.startsWith(EXTERNAL_SFX_PREFIX)) {
      const entry = findSfxEntry(id)
      if (entry?.kind === 'synth') {
        const role = builtinRoleOfId(entry.id, entry.item.category)
        if (role) roles = [role]
      } else if (entry) roles = textRoles(`${entry.name} ${entry.item.prompt}`)
    }
    if (roles.length) out.set(id, roles.map(sfxRoleLabel).join(' / '))
  }
  return out
}

/**
 * 一个内置音效点（requestedId，如 whoosh-soft、pop、ding）在收藏里换成哪一个：同一类别里挑；
 * 点名具体声音的（雷声、盖章、掌声、狗叫…，有 builtinVariantWords）只认名称对得上的；长短按这个音效点该有的长度先筛。
 * 同一个 id 总换成同一个收藏（和音效渠道的换法一样，整条片子同一种音效点听起来一致）。没有就返回 null。
 */
export async function favoriteSfxFor(requestedId: string, role: SfxRole | null): Promise<FavoriteSfx | null> {
  if (!role) return null
  const all = (await favoriteSfxList()).filter((item) => item.roles.includes(role) && item.id !== requestedId)
  if (!all.length) return null
  let pool = all
  // 点名了具体声音的（雷声、盖章、剪刀、狗叫…）只认名称对得上的：同类但不相干的声音（要雷声给了雨声）宁可不换，照常走渠道
  const words = builtinVariantWords(requestedId)
  if (words.length || requiresSfxVariant(requestedId)) {
    const hits = all.filter((item) => words.some((word) => `${item.id} ${item.name}`.toLowerCase().includes(word)))
    if (!hits.length) return null
    pool = hits
  }
  const len = sfxLengthOf(requestedId, role)
  if (len && len.max > 0 && pool.length > 1) {
    const fit = pool.filter((item) => item.durationSec <= 0 || (item.durationSec >= len.min && item.durationSec <= len.max))
    if (fit.length) pool = fit
    else {
      const short = pool.filter((item) => item.durationSec <= len.cap)
      if (short.length) pool = short
    }
  }
  return pool[hashString(requestedId) % pool.length] ?? null
}
