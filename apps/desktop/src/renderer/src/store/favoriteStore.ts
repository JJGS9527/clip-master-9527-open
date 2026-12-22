import { create } from 'zustand'
import { migrateExternalRel } from '../../../shared/externalAssets'
import { persistRead, persistWrite, storeAction } from '../lib/storeLog'

/**
 * 素材面板的「收藏」。
 *
 * 动效 / 音效 / 视频效果 / 转场 / 贴纸动画 / 字幕效果 / 外部资产七个面板各一份，只存 id（最近收藏的排最前）。
 * 跨工程、跨会话都在：收藏的是「我常用的那几个」，和具体工程无关，所以放 localStorage 而不是工程文件。
 *
 * 字幕效果里样式和动画是两套 id，用 `style:<id>` / `anim:<id>` 区分。
 * 外部资产的 id 是相对外部资产文件夹的路径（`视频/一级/二级/a.mp4`），开头那一段就是切换项。
 * 切换项改过名的（老版本的「音频」现在叫「音效」）读进来时换成新名字，文件夹也在启动时跟着改了名。
 */
export type FavoriteScope = 'motion' | 'sfx' | 'effect' | 'transition' | 'sticker' | 'subtitle' | 'external' | 'cover'

/**
 * 封面模板的收藏 id（项目窗口「封面预设」页的「收藏」）：内置预设记 `preset:<预设 id>`，
 * 自己存的 / 导入的封面模板记 `tpl:<模板 id>`。AI 自动设计封面时先从这里挑。
 */
export function coverFavoriteId(kind: 'preset' | 'template', id: string): string {
  return `${kind === 'preset' ? 'preset' : 'tpl'}:${id}`
}

export function parseCoverFavoriteId(fav: string): { kind: 'preset' | 'template'; id: string } | null {
  const m = /^(preset|tpl):(.+)$/.exec(fav)
  if (!m) return null
  return { kind: m[1] === 'preset' ? 'preset' : 'template', id: m[2] }
}

type Lists = Record<FavoriteScope, string[]>

const STORAGE_KEY = 'kb.favorites.v1'
/** 每个面板最多收藏多少个：收藏是「常用的几个」，几千个就失去意义了，也不该无限撑大存储 */
const MAX_PER_SCOPE = 500
const SCOPES: FavoriteScope[] = ['motion', 'sfx', 'effect', 'transition', 'sticker', 'subtitle', 'external', 'cover']

function emptyLists(): Lists {
  return { motion: [], sfx: [], effect: [], transition: [], sticker: [], subtitle: [], external: [], cover: [] }
}

function loadLists(): Lists {
  const saved = persistRead<Partial<Record<string, unknown>> | null>('favorites', STORAGE_KEY, null)
  const lists = emptyLists()
  if (!saved || typeof saved !== 'object') return lists
  for (const scope of SCOPES) {
    const raw = saved[scope]
    if (!Array.isArray(raw)) continue
    const ids = raw.filter((id): id is string => typeof id === 'string' && id.length > 0)
    lists[scope] = [...new Set(scope === 'external' ? ids.map(migrateExternalRel) : ids)].slice(0, MAX_PER_SCOPE)
  }
  return lists
}

type FavoriteState = {
  lists: Lists
  /** 收藏 / 取消收藏，返回操作之后是否处于收藏状态 */
  toggle: (scope: FavoriteScope, id: string) => boolean
  /** 取消收藏（素材被删了之类） */
  remove: (scope: FavoriteScope, id: string) => void
}

export const useFavorites = create<FavoriteState>((set, get) => {
  const commit = (lists: Lists): void => {
    set({ lists })
    persistWrite('favorites', STORAGE_KEY, JSON.stringify(lists))
  }
  return {
    lists: loadLists(),
    toggle: (scope, id) => {
      const list = get().lists[scope]
      const on = list.includes(id)
      const next = on ? list.filter((item) => item !== id) : [id, ...list].slice(0, MAX_PER_SCOPE)
      storeAction('favorites', on ? 'remove' : 'add', { scope, id, 数量: next.length })
      commit({ ...get().lists, [scope]: next })
      return !on
    },
    remove: (scope, id) => {
      const list = get().lists[scope]
      if (!list.includes(id)) return
      commit({ ...get().lists, [scope]: list.filter((item) => item !== id) })
    }
  }
})

/** 按收藏顺序（最近收藏的在前）从一份清单里挑出收藏的条目；清单里已经没有的 id 跳过 */
export function pickFavorites<T>(ids: string[], items: T[], idOf: (item: T) => string): T[] {
  const byId = new Map(items.map((item) => [idOf(item), item] as const))
  const out: T[] = []
  for (const id of ids) {
    const item = byId.get(id)
    if (item) out.push(item)
  }
  return out
}
