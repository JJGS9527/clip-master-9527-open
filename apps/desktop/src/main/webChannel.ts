/**
 * 按频道 / 博主找素材（browse_web_channel 的主进程这半边）：频道里搜、列最新 / 最热投稿、按题材找频道。
 * 类型见 shared/webMedia.ts 的 WebChannelRequest / WebChannelResult；候选进 webMedia 的缓存，之后照常 inspect / fetch。
 *
 * ## 为什么要它
 *
 * 用户的原话：「只能获取直接搜索到的，YouTube 上很多作品、博主的作品都没有去找」。
 * 搜索只给第一页、而且是全站混在一起排：一支二战纪录片要的画面，British Pathé、AP Archive、
 * 帝国战争博物馆这类频道里各有几百条，搜一次只碰到其中一两条。找到一个好来源就该进它的频道里接着翻 ——
 * 剪辑师也是这么找素材的。
 *
 * ## 入口（都不要 key、不开 Chrome）
 *
 * | 做什么 | YouTube | B 站 |
 * |---|---|---|
 * | 频道里搜 | `/@handle/search?query=`（匿名读页面） | 空间投稿接口 `x/space/wbi/arc/search`（WBI 签名，带 keyword） |
 * | 列投稿 | `/@handle/videos`；读不到用 yt-dlp `--flat-playlist` | 同一个接口，order = pubdate / click |
 * | 找频道 | 搜索页 + 「类型 = 频道」筛选 | `search_type=bili_user` |
 */
import {
  RESTRICTED,
  attachThumbs,
  biliCandidateOf,
  biliSearchRaw,
  biliWbiKey,
  clockSec,
  collectByKey,
  extractJsonAfter,
  fetchInPage,
  findYtDlp,
  httpGet,
  rememberCandidates,
  scoreCandidates,
  stripTags,
  wbiQuery,
  youtubeCandidateOf,
  youtubeReachable,
  ytText,
  type Rec
} from './webMedia'
import { mainLog } from './fileLog'
import { runLogged } from './runLog'
import type { WebChannelInfo, WebChannelRequest, WebChannelResult, WebMediaCandidate } from '../shared/webMedia'

const rec = (value: unknown): Rec => (value && typeof value === 'object' ? (value as Rec) : {})
const arr = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])
const str = (value: unknown): string => (typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '')
const numOr = (value: unknown): number | undefined => (typeof value === 'number' && Number.isFinite(value) ? value : undefined)
const cut = (text: string, max: number): string => (text.length > max ? `${text.slice(0, max)}…` : text)

const YT = 'https://www.youtube.com'

// ---------------------------------------------------------------------------
// YouTube
// ---------------------------------------------------------------------------

async function ytData(url: string): Promise<{ data: Rec | null; html: string; error: string }> {
  const res = await httpGet(url, { timeoutMs: 20_000 })
  if (!res.ok) return { data: null, html: '', error: res.error.slice(0, 100) }
  const data = extractJsonAfter(res.text, 'var ytInitialData') ?? extractJsonAfter(res.text, 'ytInitialData')
  return { data, html: res.text, error: data ? '' : '页面里没有 ytInitialData（可能被同意页 / 风控页拦了）' }
}

/** 「1.2M subscribers」「120万位订阅者」这类原文；数字本身不重要，给模型判断频道规模 */
function channelOf(renderer: Rec): WebChannelInfo | null {
  const id = str(renderer.channelId)
  const browse = rec(rec(renderer.navigationEndpoint).browseEndpoint)
  const base = str(browse.canonicalBaseUrl) || (id ? `/channel/${id}` : '')
  const name = ytText(renderer.title)
  if (!base || !name) return null
  // 新版搜索页：subscriberCountText 放的是 @handle，videoCountText 才是订阅数
  const a = ytText(renderer.subscriberCountText)
  const b = ytText(renderer.videoCountText)
  const followers = [a, b].find((text) => /订阅|subscriber|粉丝/i.test(text)) ?? (b || undefined)
  return {
    platform: 'youtube',
    name,
    url: `${YT}${base}`,
    ...(followers ? { followers } : {}),
    ...(ytText(renderer.descriptionSnippet) ? { description: cut(ytText(renderer.descriptionSnippet), 160) } : {})
  }
}

async function findYouTubeChannels(query: string, count: number): Promise<WebChannelInfo[]> {
  // sp=EgIQAg%3D%3D：搜索页「类型 = 频道」筛选
  const page = await ytData(`${YT}/results?search_query=${encodeURIComponent(query)}&sp=EgIQAg%3D%3D&hl=en`)
  if (!page.data) throw new Error(`YouTube 频道搜索读不到：${page.error}`)
  return collectByKey(page.data, 'channelRenderer', count * 2)
    .map(channelOf)
    .filter((item): item is WebChannelInfo => Boolean(item))
    .slice(0, count)
}

/** 频道主页的规范地址：@handle / 频道链接 / 视频链接 / UC 开头的频道 id / 频道名（按名字搜一个） */
async function resolveYouTubeChannel(input: string): Promise<{ base: string; name: string } | null> {
  const text = input.trim()
  if (/^@[^\s/?#]+$/u.test(text)) return { base: `${YT}/${text}`, name: '' }
  if (/^UC[\w-]{22}$/.test(text)) return { base: `${YT}/channel/${text}`, name: '' }
  const url = /^https?:\/\//i.test(text) ? text : /youtube\.com|youtu\.be/i.test(text) ? `https://${text}` : ''
  if (url) {
    const path = /youtube\.com(\/(?:@[^/?#]+|channel\/UC[\w-]{22}|c\/[^/?#]+|user\/[^/?#]+))/i.exec(url)?.[1]
    if (path) return { base: `${YT}${decodeURIComponent(path).replace(/\/$/, '')}`, name: '' }
    const vid = /[?&]v=([\w-]{11})/.exec(url)?.[1] ?? /youtu\.be\/([\w-]{11})/.exec(url)?.[1] ?? /\/shorts\/([\w-]{11})/.exec(url)?.[1]
    if (vid) {
      const res = await httpGet(`${YT}/watch?v=${vid}&hl=en`, { timeoutMs: 15_000 })
      const player = res.ok ? extractJsonAfter(res.text, 'ytInitialPlayerResponse') : null
      const details = rec(rec(player ?? {}).videoDetails)
      const channelId = str(details.channelId)
      if (channelId) return { base: `${YT}/channel/${channelId}`, name: str(details.author) }
    }
    return null
  }
  // 频道名：按名字搜一个最像的
  const found = await findYouTubeChannels(text, 3)
  const exact = found.find((item) => item.name.toLowerCase() === text.toLowerCase()) ?? found[0]
  return exact ? { base: exact.url, name: exact.name } : null
}

/** 新版频道页的视频条目是 lockupViewModel（没有 videoRenderer）：尽量认出 id、标题、时长、缩略图 */
function lockupCandidate(lockup: Rec): WebMediaCandidate | null {
  const id = str(lockup.contentId)
  if (!/^[\w-]{11}$/.test(id) || !/VIDEO/i.test(str(lockup.contentType) || 'VIDEO')) return null
  const meta = rec(rec(lockup.metadata).lockupMetadataViewModel)
  const title = str(rec(meta.title).content)
  const badges = collectByKey(lockup, 'thumbnailBadgeViewModel', 4).map((badge) => str(badge.text))
  const durationSec = badges.map((text) => clockSec(text)).find((value): value is number => Boolean(value))
  if (!title || !durationSec) return null
  const sources = collectByKey(lockup, 'image', 4).flatMap((image) => arr(image.sources).map(rec))
  const pageUrl = `${YT}/watch?v=${id}`
  return {
    id: `youtube:${id}`,
    source: 'youtube',
    kind: 'video',
    title,
    url: pageUrl,
    pageUrl,
    thumb: str(sources[sources.length - 1]?.url) || `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,
    durationSec,
    license: RESTRICTED,
    rights: 'restricted'
  }
}

/** 播放量原文 →（大约的）数字：只用来在「最热」时排序 */
function viewsOf(text: string): number {
  const raw = text.replace(/,/g, '').toLowerCase()
  const hit = /([\d.]+)\s*(k|m|b|万|亿)?/.exec(raw)
  if (!hit) return 0
  const n = Number(hit[1])
  const unit = hit[2]
  return n * (unit === 'k' ? 1e3 : unit === 'm' ? 1e6 : unit === 'b' ? 1e9 : unit === '万' ? 1e4 : unit === '亿' ? 1e8 : 1)
}

function ytListFrom(data: Rec, base: string, name: string): Array<WebMediaCandidate & { views: number }> {
  const out: Array<WebMediaCandidate & { views: number }> = []
  const seen = new Set<string>()
  for (const renderer of collectByKey(data, 'videoRenderer', 120)) {
    const candidate = youtubeCandidateOf(renderer)
    if (!candidate || seen.has(candidate.id)) continue
    seen.add(candidate.id)
    out.push({ ...candidate, channelUrl: candidate.channelUrl ?? base, author: candidate.author ?? (name || undefined), views: viewsOf(ytText(renderer.viewCountText)) })
  }
  for (const lockup of collectByKey(data, 'lockupViewModel', 120)) {
    const candidate = lockupCandidate(lockup)
    if (!candidate || seen.has(candidate.id)) continue
    seen.add(candidate.id)
    const rows = collectByKey(lockup, 'metadataParts', 4).map((part) => JSON.stringify(part))
    out.push({ ...candidate, channelUrl: base, ...(name ? { author: name } : {}), views: viewsOf(rows.find((row) => /view|次观看|播放/i.test(row)) ?? '') })
  }
  return out
}

/** yt-dlp 兜底：页面结构变了 / 读不到时，--flat-playlist 只列条目不下载 */
async function ytDlpChannelList(url: string, count: number, name: string, base: string): Promise<Array<WebMediaCandidate & { views: number }>> {
  const bin = await findYtDlp()
  if (!bin) return []
  const run = await runLogged('ytdlp', bin.path, ['--ignore-config', '--no-warnings', '--encoding', 'utf-8', '--flat-playlist', '-J', '--playlist-end', String(Math.min(60, count * 3)), url], {
    timeoutMs: 60_000,
    failOnNonZero: false,
    data: { url, 用途: '列频道视频' }
  })
  if (!run.ok) return []
  try {
    const info = rec(JSON.parse(run.stdout))
    return arr(info.entries)
      .map(rec)
      .filter((entry) => /^[\w-]{11}$/.test(str(entry.id)) && numOr(entry.duration))
      .map((entry) => {
        const id = str(entry.id)
        const pageUrl = `${YT}/watch?v=${id}`
        return {
          id: `youtube:${id}`,
          source: 'youtube' as const,
          kind: 'video' as const,
          title: str(entry.title) || id,
          url: pageUrl,
          pageUrl,
          thumb: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,
          durationSec: numOr(entry.duration),
          author: str(info.channel) || str(info.uploader) || name || undefined,
          channelUrl: base,
          license: RESTRICTED,
          rights: 'restricted' as const,
          views: numOr(entry.view_count) ?? 0
        }
      })
  } catch {
    return []
  }
}

async function youtubeChannelVideos(
  input: string,
  query: string,
  sort: 'newest' | 'popular',
  count: number
): Promise<{ channel: WebChannelInfo; list: WebMediaCandidate[]; notes: string[] }> {
  const net = await youtubeReachable()
  if (!net.ok) throw new Error(`当前网络连不上 YouTube（${net.message.slice(0, 60)}）：B 站的 UP 主用 platform:"bilibili"`)
  const resolved = await resolveYouTubeChannel(input)
  if (!resolved) throw new Error(`认不出这个频道「${cut(input, 40)}」：给 @handle、频道链接，或者这个频道里任意一条视频的链接`)
  const notes: string[] = []
  const url = query ? `${resolved.base}/search?query=${encodeURIComponent(query)}&hl=en` : `${resolved.base}/videos?hl=en`
  const page = await ytData(url)
  const meta = rec(rec(rec(page.data ?? {}).metadata).channelMetadataRenderer)
  const name = str(meta.title) || resolved.name
  const header = collectByKey(page.data ?? {}, 'pageHeaderViewModel', 1)[0] ?? collectByKey(page.data ?? {}, 'c4TabbedHeaderRenderer', 1)[0]
  const headerText = header ? JSON.stringify(header) : ''
  const followers = /"content":"([^"]*(?:subscribers|订阅者|位订阅)[^"]*)"/i.exec(headerText)?.[1] ?? ytText(rec(header ?? {}).subscriberCountText)
  let list = page.data ? ytListFrom(page.data, resolved.base, name) : []
  if (!list.length) {
    notes.push(page.data ? '频道页里没认出视频条目，改用 yt-dlp 列表' : `频道页读不到（${page.error}），改用 yt-dlp 列表`)
    list = await ytDlpChannelList(url, count, name, resolved.base)
  }
  if (sort === 'popular' && !query) {
    // 频道页默认按最新排；匿名拿不到「最热」那一档的排序，在已经列出来的这些里按播放量排
    list.sort((a, b) => b.views - a.views)
    notes.push('「最热」是在最近这几十条里按播放量排的（YouTube 匿名访问拿不到全频道的热门排序）')
  }
  return {
    channel: {
      platform: 'youtube',
      name: name || cut(input, 40),
      url: resolved.base,
      ...(followers ? { followers } : {}),
      ...(str(meta.description) ? { description: cut(str(meta.description), 200) } : {})
    },
    list: list.map(({ views: _views, ...item }) => item),
    notes
  }
}

// ---------------------------------------------------------------------------
// B 站
// ---------------------------------------------------------------------------

let biliWarm = false

/**
 * 先打开一次 B 站首页拿到 buvid3 / buvid4 这些指纹 cookie（会话里记着）：没有它们，空间投稿接口直接回 412 / -352。
 * 搜索那边（webMedia.biliSearchRaw）也是这么做的。
 */
async function warmBili(): Promise<void> {
  if (biliWarm) return
  const home = await httpGet('https://www.bilibili.com/', { timeoutMs: 10_000, credentials: true })
  biliWarm = home.ok
}

/** 最近一次 B 站接口失败是不是被风控（412「request was banned」/ -352「风控校验失败」/ -412） */
let lastBiliRisk = false

async function biliJson(url: string, referer: string, extra: Record<string, string> = {}): Promise<Rec | null> {
  lastBiliRisk = false
  const res = await httpGet(url, { timeoutMs: 12_000, credentials: true, headers: { Accept: 'application/json', Referer: referer, ...extra } })
  if (!res.ok) {
    lastBiliRisk = res.status === 412
    mainLog('webMedia', 'debug', 'B 站接口没回', { url: url.split('?')[0], status: res.status, error: res.error.slice(0, 80) })
    return null
  }
  try {
    const json = rec(JSON.parse(res.text))
    if (numOr(json.code) === 0) return json
    lastBiliRisk = numOr(json.code) === -352 || numOr(json.code) === -412
    mainLog('webMedia', 'debug', 'B 站接口回了错误码', { url: url.split('?')[0], code: json.code, message: str(json.message).slice(0, 80) })
    return null
  } catch {
    return null
  }
}

/**
 * 空间投稿接口被风控以后先别再碰它：B 站对同一个 IP 短时间内的反复请求会把封禁时间往后延
 * （实测几分钟里连着十来次就从 -352 变成 412「request was banned」）。冷却期内直接走全站搜索兜底。
 * 这里封的是**本软件匿名发的接口请求**（没有登录任何账号），不影响用户自己浏览器里刷 B 站。
 */
const BILI_SPACE_COOLDOWN_MS = 15 * 60_000
let biliSpaceBlockedUntil = 0

/**
 * 空间投稿接口要的「浏览器指纹」参数（不带就回 -352 风控）。做法参考 yt-dlp 的 B 站提取器（公有领域许可）：
 * dm_img_list 是鼠标轨迹（留空）、dm_img_str / dm_cover_img_str 是 WebGL 厂商 / 渲染器串的 base64（随机串即可）、
 * dm_img_inter 是窗口尺寸算出来的一组数（紧凑 JSON，不能有空格）。
 */
function biliDmParams(): Record<string, string> {
  const printable = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 ._-'
  const randomText = (min: number, max: number): string =>
    Array.from({ length: min + Math.floor(Math.random() * (max - min + 1)) }, () => printable[Math.floor(Math.random() * printable.length)]).join('')
  const b64 = (text: string): string => Buffer.from(text).toString('base64').slice(0, -2)
  const [w, h] = [[1920, 1080], [1366, 768], [1536, 864], [2560, 1440]][Math.floor(Math.random() * 4)] as [number, number]
  const rnd = Math.floor(114 * Math.random())
  const scroll = Math.floor(Math.random() * 100)
  const rnd2 = Math.floor(514 * Math.random())
  return {
    dm_img_list: '[]',
    dm_img_str: b64(randomText(16, 64)),
    dm_cover_img_str: b64(randomText(32, 128)),
    dm_img_inter: JSON.stringify({ ds: [], wh: [2 * w + 2 * h + 3 * rnd, 4 * w - h + rnd, rnd], of: [3 * scroll + rnd2, 4 * scroll + 2 * rnd2, rnd2] })
  }
}

/**
 * 按题材找 UP 主：先按视频搜、按 UP 主归拢（谁的投稿在结果里反复出现、播放多）。
 *
 * B 站的用户搜索只匹配昵称：实测搜「二战 纪录片」，按粉丝排序也只回来四个名字就叫这个、个位数粉丝的空号 ——
 * 真正常做这个题材的 UP 主名字里不带这些词。视频搜索里反复出现的才是。归拢不出几个时再退回昵称搜索。
 */
async function findBiliUsers(query: string, count: number): Promise<WebChannelInfo[]> {
  const videos = await biliSearchRaw(query).catch(() => [] as Rec[])
  const byMid = new Map<string, { name: string; hits: number; plays: number; titles: string[] }>()
  for (const item of videos) {
    const mid = str(item.mid)
    if (!/^\d+$/.test(mid)) continue
    const entry = byMid.get(mid) ?? { name: stripTags(str(item.author)), hits: 0, plays: 0, titles: [] }
    entry.hits += 1
    entry.plays += numOr(item.play) ?? 0
    if (entry.titles.length < 2) entry.titles.push(cut(stripTags(str(item.title)), 28))
    byMid.set(mid, entry)
  }
  const ranked = [...byMid.entries()]
    .filter(([, entry]) => entry.name)
    .sort((a, b) => b[1].hits - a[1].hits || b[1].plays - a[1].plays)
    .slice(0, count)
    .map(([mid, entry]) => ({
      platform: 'bilibili' as const,
      name: entry.name,
      url: `https://space.bilibili.com/${mid}`,
      videos: `这次搜到 ${entry.hits} 条相关投稿${entry.plays ? `（共 ${entry.plays >= 10_000 ? `${Math.round(entry.plays / 10_000)} 万` : entry.plays} 播放）` : ''}`,
      description: `例：${entry.titles.join(' / ')}`
    }))
  if (ranked.length >= Math.min(3, count)) return ranked
  const byName = await findBiliUsersByName(query, count).catch(() => [] as WebChannelInfo[])
  const seen = new Set(ranked.map((item) => item.url))
  const merged = [...ranked, ...byName.filter((item) => !seen.has(item.url))].slice(0, count)
  if (!merged.length) throw new Error('B 站没找到做这个题材的 UP 主（或被风控），换个说法再找')
  return merged
}

/** 昵称搜索（按粉丝从多到少）：知道 UP 主名字、或者视频搜索归拢不出来时用 */
async function findBiliUsersByName(query: string, count: number): Promise<WebChannelInfo[]> {
  const key = await biliWbiKey()
  // 按粉丝数从多到少：默认排序是「名字最像」，搜「二战 纪录片」排在前面的是名字就叫这个、只有几个粉丝的空号
  const params = { search_type: 'bili_user', page: 1, keyword: query, order: 'fans', order_sort: 0 }
  const urls = [
    `https://api.bilibili.com/x/web-interface/search/type?${new URLSearchParams(Object.entries(params).map(([k, v]): [string, string] => [k, String(v)])).toString()}`,
    ...(key ? [`https://api.bilibili.com/x/web-interface/wbi/search/type?${wbiQuery(params, key)}`] : [])
  ]
  for (const url of urls) {
    const json = await biliJson(url, 'https://search.bilibili.com/')
    const result = arr(rec(json?.data).result).map(rec)
    if (!result.length) continue
    return result.slice(0, count).map((user) => ({
      platform: 'bilibili' as const,
      name: stripTags(str(user.uname)),
      url: `https://space.bilibili.com/${str(user.mid)}`,
      ...(numOr(user.fans) !== undefined ? { followers: `${numOr(user.fans)} 粉丝` } : {}),
      ...(numOr(user.videos) !== undefined ? { videos: `${numOr(user.videos)} 个投稿` } : {}),
      ...(str(user.usign) ? { description: cut(stripTags(str(user.usign)), 120) } : {})
    }))
  }
  throw new Error('B 站用户搜索没结果（或被风控），换个说法再找')
}

async function resolveBiliSpace(input: string): Promise<{ mid: string; name: string } | null> {
  const text = input.trim()
  const fromSpace = /space\.bilibili\.com\/(\d+)/.exec(text)?.[1] ?? (/^\d{3,}$/.test(text) ? text : '')
  if (fromSpace) return { mid: fromSpace, name: '' }
  let url = text
  if (/b23\.tv\//i.test(url)) url = (await httpGet(url, { timeoutMs: 10_000 })).finalUrl || url
  const bvid = /(BV[0-9A-Za-z]{10})/.exec(url)?.[1]
  if (bvid) {
    const json = await biliJson(`https://api.bilibili.com/x/web-interface/view?bvid=${bvid}`, 'https://www.bilibili.com/')
    const owner = rec(rec(json?.data).owner)
    if (str(owner.mid)) return { mid: str(owner.mid), name: str(owner.name) }
    return null
  }
  // 给的是 UP 主名字：按昵称找（不是按题材归拢）
  const users = await findBiliUsersByName(text, 3)
  const exact = users.find((user) => user.name === text) ?? users[0]
  const mid = exact ? /space\.bilibili\.com\/(\d+)/.exec(exact.url)?.[1] : ''
  return mid ? { mid, name: exact?.name ?? '' } : null
}

async function biliSpaceVideos(
  input: string,
  query: string,
  sort: 'newest' | 'popular',
  count: number
): Promise<{ channel: WebChannelInfo; list: WebMediaCandidate[]; notes: string[] }> {
  const resolved = await resolveBiliSpace(input)
  if (!resolved) throw new Error(`认不出这个 UP 主「${cut(input, 40)}」：给空间链接、UID，或者他的任意一条视频链接`)
  const notes: string[] = []
  await warmBili()
  const key = await biliWbiKey()
  // 参数和请求头照网页版空间页发的来（web_location / order_avoided / Origin），再加上指纹参数，否则回 -352
  const params = {
    mid: resolved.mid,
    // 网页版一页 30 条；要的多就多拿一点（关键词过滤之后还要够数）
    ps: Math.min(40, Math.max(30, count * 2)),
    pn: 1,
    tid: 0,
    order: sort === 'popular' ? 'click' : 'pubdate',
    order_avoided: 'true',
    keyword: query,
    platform: 'web',
    web_location: '333.1387',
    special_type: '',
    index: 0
  }
  const referer = `https://space.bilibili.com/${resolved.mid}/video`
  const api = (): string => `https://api.bilibili.com/x/space/wbi/arc/search?${wbiQuery({ ...params, ...biliDmParams() }, key)}`
  const vlistOf = (json: Rec | null): Rec[] => arr(rec(rec(rec(json?.data).list)).vlist).map(rec)
  let vlist: Rec[] = []
  const cooling = Date.now() < biliSpaceBlockedUntil
  if (cooling) notes.push(`B 站空间接口刚被风控过，${Math.ceil((biliSpaceBlockedUntil - Date.now()) / 60_000)} 分钟内先不碰它`)
  if (key && !cooling) {
    vlist = vlistOf(await biliJson(api(), referer, { Origin: 'https://space.bilibili.com' }))
    let risk = lastBiliRisk
    if (!vlist.length) {
      // 直接请求被风控（-352 / 412）：在隐藏窗口里打开他的空间页，从页面里发同一个请求（页面脚本种的指纹 cookie 都在）
      const text = await fetchInPage(`https://space.bilibili.com/${resolved.mid}/upload/video`, api)
      try {
        const json = rec(JSON.parse(text || '{}'))
        vlist = numOr(json.code) === 0 ? vlistOf(json) : []
        if (numOr(json.code) === -352 || numOr(json.code) === -412) risk = true
        if (!vlist.length) mainLog('webMedia', 'debug', 'B 站空间页里发请求也没拿到投稿', { mid: resolved.mid, code: json.code, message: str(json.message).slice(0, 60) })
      } catch {
        vlist = []
      }
      if (vlist.length) notes.push('空间投稿接口直接请求被风控，改在隐藏的空间页里取的')
      else if (risk) {
        biliSpaceBlockedUntil = Date.now() + BILI_SPACE_COOLDOWN_MS
        mainLog('webMedia', 'warn', 'B 站空间接口被风控，冷却一阵再用', { 分钟: BILI_SPACE_COOLDOWN_MS / 60_000 })
      }
    }
  }
  let name = resolved.name || str(vlist[0]?.author)
  if (!vlist.length) {
    notes.push('空间投稿接口没回结果（多半是风控），改用全站搜索「UP 主名 + 关键词」再按 UP 主筛')
    if (!name) {
      const info = await biliJson(`https://api.bilibili.com/x/web-interface/card?mid=${resolved.mid}`, 'https://www.bilibili.com/')
      name = str(rec(rec(info?.data).card).name)
    }
    if (name) {
      vlist = (await biliSearchRaw(`${name} ${query}`.trim()).catch(() => [] as Rec[])).filter((item) => str(item.mid) === resolved.mid)
      // 全站搜索没有「最新 / 最热」的排序：在拿到的这些里按发布时间 / 播放量排
      vlist.sort((a, b) => (sort === 'popular' ? (numOr(b.play) ?? 0) - (numOr(a.play) ?? 0) : (numOr(b.pubdate) ?? 0) - (numOr(a.pubdate) ?? 0)))
    }
  }
  const list = vlist.map((item) => biliCandidateOf({ ...item, mid: numOr(item.mid) ?? Number(resolved.mid) }, query))
  return {
    channel: { platform: 'bilibili', name: name || `UID ${resolved.mid}`, url: `https://space.bilibili.com/${resolved.mid}` },
    list,
    notes
  }
}

// ---------------------------------------------------------------------------
// 入口
// ---------------------------------------------------------------------------

export async function browseWebChannel(req: WebChannelRequest): Promise<WebChannelResult> {
  const count = Math.max(1, Math.min(30, Math.round(req.count ?? 12)))
  const query = String(req.query ?? '').trim()
  const input = String(req.channel ?? '').trim()
  const platform: 'youtube' | 'bilibili' =
    req.platform === 'bilibili' || req.platform === 'youtube'
      ? req.platform
      : /bilibili\.com|b23\.tv|^\d{3,}$|BV[0-9A-Za-z]{10}/.test(input)
        ? 'bilibili'
        : 'youtube'
  const started = Date.now()
  try {
    if (!input) {
      if (!query) return { ok: false, message: '要给 channel（频道 / UP 主）或 query（找什么题材的频道）', mode: 'channels', candidates: [] }
      const channels = platform === 'bilibili' ? await findBiliUsers(query, count) : await findYouTubeChannels(query, count)
      mainLog('webMedia', 'info', '按题材找频道', { query, platform, 条: channels.length, ms: Date.now() - started })
      return {
        ok: channels.length > 0,
        message: channels.length ? `找到 ${channels.length} 个${platform === 'bilibili' ? ' UP 主' : '频道'}` : '一个频道都没找到：换英文 / 更短的题材词',
        mode: 'channels',
        channels,
        candidates: []
      }
    }
    const sort = req.sort === 'popular' ? 'popular' : 'newest'
    const out = platform === 'bilibili' ? await biliSpaceVideos(input, query, sort, count) : await youtubeChannelVideos(input, query, sort, count)
    // 有关键词时按「关键词 + 出处」排；只是列投稿就保留频道自己的顺序（最新 / 最热），只补上选材分
    const ranked = query ? scoreCandidates(out.list, query) : scoreCandidates(out.list, '')
    let ordered = query ? ranked : out.list
    if (query) {
      // 标题里一个关键词都没有的：频道内搜索会按简介 / 字幕匹配，B 站兜底的「UP 主名 + 关键词」全站搜索常常只匹配到 UP 主名。
      // 有对得上的就把这些去掉；全都对不上就留着，但说一声
      const hit = ordered.filter((item) => (item.relevance?.score ?? 0) > 0)
      if (hit.length) ordered = hit
      else if (ordered.length) out.notes.push('标题里都没出现关键词（可能是按简介匹配的），挑之前先看缩略图和标题')
    }
    const list = ordered.slice(0, count)
    rememberCandidates(list)
    if (req.withThumbs) await attachThumbs(list)
    mainLog('webMedia', 'info', '频道内找素材', { channel: out.channel.name, platform, query, sort, 条: list.length, ms: Date.now() - started, 说明: out.notes })
    return {
      ok: list.length > 0,
      message: list.length
        ? `「${out.channel.name}」里${query ? `和「${query}」有关的` : sort === 'popular' ? '最热的' : '最新的'} ${list.length} 条${out.notes.length ? `（${out.notes.join('；')}）` : ''}`
        : `「${out.channel.name}」里没找到${query ? `和「${query}」有关的视频：换英文 / 更短的关键词，或者不给 query 先看看它都发了什么` : '视频'}${out.notes.length ? `（${out.notes.join('；')}）` : ''}`,
      mode: 'videos',
      channel: out.channel,
      candidates: list
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    mainLog('webMedia', 'warn', '频道浏览失败', { input, query, platform, message: message.slice(0, 200) })
    return { ok: false, message, mode: input ? 'videos' : 'channels', candidates: [] }
  }
}
