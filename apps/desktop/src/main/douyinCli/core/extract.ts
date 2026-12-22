/**
 * 从官方 CLI 的返回里取字段（不依赖 electron）。
 *
 * - **大整数**：抖音的作品 ID、评论 ID 是 19 位整数，超过 JS 能精确表示的 2^53。按普通 JSON.parse 读会被改掉末几位，
 *   拿去回复评论就回错了对象。safeJsonParse 把超出安全范围的整数原样保留成字符串（官方 Skill 也要求「不要用浮点数解析大 ID」）。
 * - **字段名不固定**：官方文档只给了请求字段，没写完整的返回结构，而且接口一律标着「实验」。这里按几种常见写法
 *   （snake_case / PascalCase / 嵌套 statistics）挑，取不到就留空，不编造。
 */

import type { DouyinComment, DouyinUserItem, DouyinVideoItem } from '../../../shared/douyinCli'

type Raw = Record<string, unknown>

type ReviverContext = { source?: string }

/** JSON.parse，超出安全范围的整数保留成字符串 */
export function safeJsonParse(text: string): unknown {
  let sourceAccess = false
  const value = JSON.parse(text, function (this: unknown, _key: string, v: unknown, context?: ReviverContext) {
    if (context && typeof context.source === 'string') sourceAccess = true
    if (typeof v === 'number' && !Number.isSafeInteger(v) && Number.isInteger(v) && context?.source && /^-?\d+$/.test(context.source)) return context.source
    return v
  } as (key: string, value: unknown) => unknown)
  if (sourceAccess || !/\d{16,}/.test(text)) return value
  // 运行环境的 JSON.parse 不给原文（老版本）：先把 16 位以上的裸整数加上引号再解析
  return JSON.parse(text.replace(/([:[,]\s*)(-?\d{16,})(?=\s*[,\]}])/g, '$1"$2"'))
}

const lowerMap = (obj: Raw): Map<string, unknown> => {
  const m = new Map<string, unknown>()
  for (const [k, v] of Object.entries(obj)) m.set(k.toLowerCase().replace(/_/g, ''), v)
  return m
}

/** 在一层对象里按候选名取值（不区分大小写和下划线） */
export function pick(obj: unknown, keys: readonly string[]): unknown {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return undefined
  const m = lowerMap(obj as Raw)
  for (const key of keys) {
    const v = m.get(key.toLowerCase().replace(/_/g, ''))
    if (v !== undefined && v !== null && v !== '') return v
  }
  return undefined
}

/** 深找第一个候选名对应的值（广度优先，最多 7 层） */
export function deepPick(obj: unknown, keys: readonly string[], maxDepth = 7): unknown {
  const queue: Array<{ v: unknown; d: number }> = [{ v: obj, d: 0 }]
  while (queue.length) {
    const { v, d } = queue.shift() as { v: unknown; d: number }
    if (!v || typeof v !== 'object') continue
    if (!Array.isArray(v)) {
      const hit = pick(v, keys)
      if (hit !== undefined) return hit
    }
    if (d >= maxDepth) continue
    for (const child of Array.isArray(v) ? v : Object.values(v as Raw)) if (child && typeof child === 'object') queue.push({ v: child, d: d + 1 })
  }
  return undefined
}

export function str(v: unknown): string {
  if (typeof v === 'string') return v
  if (typeof v === 'number' && Number.isFinite(v)) return String(v)
  if (typeof v === 'bigint') return v.toString()
  return ''
}

export function num(v: unknown): number | undefined {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v.trim())) return Number(v)
  return undefined
}

/** 数字 ID（作品、评论）：只认纯数字，字符串原样 */
export function idOf(v: unknown): string {
  const s = str(v).trim()
  return /^\d{1,30}$/.test(s) ? s : ''
}

export function deepString(obj: unknown, keys: readonly string[]): string {
  return str(deepPick(obj, keys)).trim()
}

/** 图片地址：字符串，或 { url_list: [...] } / { url: '' } */
export function imageUrl(v: unknown): string {
  if (typeof v === 'string') return /^https?:\/\//.test(v) ? v : ''
  if (Array.isArray(v)) return imageUrl(v[0])
  if (v && typeof v === 'object') {
    const list = pick(v, ['url_list', 'urlList', 'urls'])
    if (Array.isArray(list)) return imageUrl(list[0])
    return imageUrl(pick(v, ['url', 'uri_url', 'src']))
  }
  return ''
}

/** 返回里最像「结果列表」的数组：优先看候选名，否则取对象元素最多的那个数组 */
export function findList(obj: unknown, preferred: readonly string[], maxDepth = 6): Raw[] {
  const named = deepPick(obj, preferred, maxDepth)
  if (Array.isArray(named)) return named.filter((x): x is Raw => Boolean(x) && typeof x === 'object' && !Array.isArray(x))
  let best: Raw[] = []
  const walk = (v: unknown, d: number): void => {
    if (!v || typeof v !== 'object' || d > maxDepth) return
    if (Array.isArray(v)) {
      const objs = v.filter((x): x is Raw => Boolean(x) && typeof x === 'object' && !Array.isArray(x))
      if (objs.length > best.length) best = objs
      for (const x of v) walk(x, d + 1)
      return
    }
    for (const x of Object.values(v as Raw)) walk(x, d + 1)
  }
  walk(obj, 0)
  return best
}

const STAT_KEYS = {
  likes: ['digg_count', 'like_count', 'DiggCount', 'LikeCount'],
  comments: ['comment_count', 'CommentCount'],
  shares: ['share_count', 'ShareCount', 'forward_count'],
  plays: ['play_count', 'PlayCount', 'view_count', 'vv'],
  collects: ['collect_count', 'CollectCount', 'favorite_count']
} as const

export type { DouyinComment, DouyinUserItem, DouyinVideoItem }

/** 秒或毫秒的时间戳 → 毫秒 */
function msOf(v: unknown): number | undefined {
  const n = num(v)
  if (!n || n <= 0) return undefined
  return n < 1e12 ? n * 1000 : n
}

function statOf(item: Raw, keys: readonly string[]): number | undefined {
  return num(pick(item, keys)) ?? num(pick(pick(item, ['statistics', 'Statistics', 'stats', 'Stats']), keys))
}

export function toVideoItem(raw: Raw): DouyinVideoItem | null {
  // 搜索结果有时把作品包在 aweme_info / item 里
  const item = (pick(raw, ['aweme_info', 'AwemeInfo', 'item', 'video_info', 'VideoInfo']) as Raw | undefined) ?? raw
  const id = idOf(pick(item, ['item_id', 'ItemId', 'aweme_id', 'AwemeId', 'group_id', 'id', 'Id']))
  if (!id) return null
  const title = str(pick(item, ['desc', 'Desc', 'title', 'Title', 'text', 'caption', 'item_title'])).trim()
  const author = pick(item, ['author', 'Author', 'user', 'User', 'user_info', 'UserInfo'])
  const out: DouyinVideoItem = { id, title }
  const createdAt = msOf(pick(item, ['create_time', 'CreateTime', 'publish_time', 'PublishTime', 'create_time_ms']))
  if (createdAt) out.createdAt = createdAt
  const cover = imageUrl(pick(item, ['cover', 'Cover', 'cover_url', 'CoverUrl', 'origin_cover', 'poster'])) || imageUrl(pick(pick(item, ['video', 'Video']), ['cover', 'origin_cover']))
  if (cover) out.cover = cover
  const nick = str(pick(author, ['nickname', 'Nickname', 'nick_name', 'NickName'])).trim()
  if (nick) out.author = nick
  const share = str(pick(item, ['share_url', 'ShareUrl', 'item_url'])).trim()
  out.url = /^https?:\/\//.test(share) ? share : `https://www.douyin.com/video/${id}`
  for (const [field, keys] of Object.entries(STAT_KEYS) as Array<[keyof typeof STAT_KEYS, readonly string[]]>) {
    const n = statOf(item, keys)
    if (n !== undefined) out[field] = n
  }
  const text = str(pick(item, ['high_quality_text', 'HighQualityText'])).trim()
  if (text) out.text = text.slice(0, 20_000)
  const status = str(pick(item, ['status', 'Status', 'private_status', 'is_private'])).trim()
  if (status) out.status = status
  return out
}

export function videoItemsOf(data: unknown): DouyinVideoItem[] {
  const list = findList(data, ['video_list', 'VideoList', 'item_list', 'ItemList', 'aweme_list', 'AwemeList', 'VideoInfo', 'video_info', 'list', 'List', 'result', 'data'])
  const out: DouyinVideoItem[] = []
  for (const raw of list) {
    const item = toVideoItem(raw)
    if (item && !out.some((x) => x.id === item.id)) out.push(item)
  }
  return out
}

export function toComment(raw: Raw, parentId?: string): DouyinComment | null {
  const id = idOf(pick(raw, ['comment_id', 'CommentId', 'cid', 'Cid', 'reply_id', 'ReplyId', 'id', 'Id']))
  if (!id) return null
  const text = str(pick(raw, ['text', 'Text', 'content', 'Content', 'comment'])).trim()
  const user = pick(raw, ['user', 'User', 'user_info', 'UserInfo', 'author'])
  const out: DouyinComment = { id, text }
  const nick = str(pick(user, ['nickname', 'Nickname', 'nick_name', 'NickName'])).trim() || str(pick(raw, ['nick_name', 'nickname', 'NickName'])).trim()
  if (nick) out.user = nick
  const createdAt = msOf(pick(raw, ['create_time', 'CreateTime']))
  if (createdAt) out.createdAt = createdAt
  const likes = num(pick(raw, ['digg_count', 'DiggCount', 'like_count']))
  if (likes !== undefined) out.likes = likes
  const replies = num(pick(raw, ['reply_comment_total', 'ReplyCommentTotal', 'reply_count', 'ReplyCount', 'reply_total']))
  if (replies !== undefined) out.replies = replies
  if (parentId) out.parentId = parentId
  const top = pick(raw, ['top', 'is_top', 'IsTop', 'stick_position'])
  if (top === true || top === 1) out.top = true
  return out
}

export function commentsOf(data: unknown, parentId?: string): DouyinComment[] {
  const list = findList(data, ['comments', 'Comments', 'comment_list', 'CommentList', 'reply_list', 'ReplyList', 'list', 'List', 'data'])
  const out: DouyinComment[] = []
  for (const raw of list) {
    const c = toComment(raw, parentId)
    if (c && !out.some((x) => x.id === c.id)) out.push(c)
  }
  return out
}

export function usersOf(data: unknown): DouyinUserItem[] {
  const list = findList(data, ['user_list', 'UserList', 'users', 'result', 'data', 'list'])
  const out: DouyinUserItem[] = []
  for (const raw of list) {
    const u = (pick(raw, ['user_info', 'UserInfo', 'user', 'User']) as Raw | undefined) ?? raw
    const name = str(pick(u, ['nickname', 'Nickname', 'nick_name', 'NickName'])).trim()
    if (!name) continue
    const item: DouyinUserItem = { name }
    const avatar = imageUrl(pick(u, ['avatar', 'avatar_thumb', 'avatar_url', 'AvatarUrl', 'avatar_larger']))
    if (avatar) item.avatar = avatar
    const followers = num(pick(u, ['follower_count', 'FollowerCount', 'fans_count', 'mplatform_followers_count']))
    if (followers !== undefined) item.followers = followers
    const sig = str(pick(u, ['signature', 'Signature', 'desc'])).trim()
    if (sig) item.signature = sig.slice(0, 200)
    const unique = str(pick(u, ['unique_id', 'UniqueId', 'short_id'])).trim()
    if (unique) item.uniqueId = unique
    out.push(item)
  }
  return out
}

/** 分页：下一页游标、搜索编号、还有没有 */
export function pageOf(data: unknown): { cursor?: string; searchId?: string; hasMore?: boolean } {
  const out: { cursor?: string; searchId?: string; hasMore?: boolean } = {}
  const cursor = str(deepPick(data, ['cursor', 'Cursor', 'next_cursor', 'NextCursor', 'max_cursor', 'page_token'], 3)).trim()
  if (cursor) out.cursor = cursor
  const searchId = str(deepPick(data, ['search_id', 'SearchId'], 4)).trim()
  if (searchId) out.searchId = searchId
  const more = deepPick(data, ['has_more', 'HasMore'], 3)
  if (more !== undefined) out.hasMore = more === true || more === 1 || more === '1' || more === 'true'
  return out
}

/** 当前账号的昵称 / 头像（user profile 的返回） */
export function profileOf(data: unknown): { nickname?: string; avatar?: string } {
  const u = deepPick(data, ['user_info', 'UserInfo', 'user', 'User']) ?? data
  const nickname = str(pick(u, ['nickname', 'Nickname', 'nick_name', 'NickName'])).trim() || deepString(data, ['nickname', 'Nickname', 'nick_name'])
  const avatar = imageUrl(pick(u, ['avatar', 'avatar_url', 'AvatarUrl', 'avatar_thumb', 'avatar_larger'])) || imageUrl(deepPick(data, ['avatar', 'avatar_url', 'AvatarUrl', 'avatar_thumb']))
  return { ...(nickname ? { nickname: nickname.slice(0, 60) } : {}), ...(avatar ? { avatar } : {}) }
}

/** 返回数据里的个人信息太多时给模型的精简版：去掉头像地址、长链接、空字段，字符串截短 */
export function compactForModel(value: unknown, maxString = 600, depth = 0): unknown {
  if (depth > 8) return undefined
  if (typeof value === 'string') return value.length > maxString ? `${value.slice(0, maxString)}…` : value
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => compactForModel(v, maxString, depth + 1))
  if (value && typeof value === 'object') {
    const out: Raw = {}
    for (const [k, v] of Object.entries(value as Raw)) {
      if (v === null || v === undefined || v === '') continue
      if (/avatar|url_list|uri|play_addr|download_addr|bit_rate|cover_hd|dynamic_cover/i.test(k)) continue
      const c = compactForModel(v, maxString, depth + 1)
      if (c !== undefined) out[k] = c
    }
    return out
  }
  return value
}
